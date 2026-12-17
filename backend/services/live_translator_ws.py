"""
Real-Time WebSocket Live Translation Engine (Word-by-Word Streaming Captions + Low-Latency Voice TTS).

Supports:
  - ElevenLabs Scribe v2 Realtime WebSocket (`scribe_v2_realtime`, 16kHz PCM16, server VAD)
  - Deepgram Nova-3 Streaming WebSocket (`nova-3`, 16kHz linear16, interim_results + endpointing)

Runs two independent streaming lanes per call (customer -> agent, agent -> customer) so
live partial captions stream word-by-word like Google Meet while finalized clauses are
immediately translated and synthesized into low-latency telephony MP3 audio.
"""

import asyncio
import base64
import json
import re
import time
from typing import Any, Optional

from fastapi import WebSocket, WebSocketDisconnect


_ISO3_TO_ISO1 = {
    "tur": "tr", "eng": "en", "deu": "de", "ger": "de", "rus": "ru",
    "ara": "ar", "fra": "fr", "fre": "fr", "spa": "es", "ita": "it",
    "nld": "nl", "dut": "nl",
}

_FAST_FORMAL_MAP = {
    ("en", "tr"): {
        "ok": "Tamam.",
        "okay": "Tamam.",
        "yes": "Evet.",
        "yeah": "Evet.",
        "yep": "Evet.",
        "no": "Hayır.",
        "nope": "Hayır.",
        "thanks": "Teşekkürler.",
        "thank you": "Teşekkür ederim.",
        "hello": "Merhaba.",
        "hi": "Merhaba.",
        "good morning": "Günaydın.",
        "good afternoon": "İyi günler.",
        "good evening": "İyi akşamlar.",
        "goodbye": "İyi günler, hoşça kalın.",
        "bye": "Hoşça kalın.",
        "me neither": "Ben de değil.",
        "you're welcome": "Rica ederim.",
        "one moment": "Bir saniye lütfen.",
        "sure": "Elbette.",
        "of course": "Elbette.",
    },
    ("tr", "en"): {
        "tamam": "Okay.",
        "tamamdır": "Understood.",
        "evet": "Yes.",
        "hayır": "No.",
        "teşekkürler": "Thank you.",
        "teşekkür ederim": "Thank you.",
        "merhaba": "Hello.",
        "günaydın": "Good morning.",
        "iyi günler": "Good day.",
        "iyi akşamlar": "Good evening.",
        "rica ederim": "You're welcome.",
        "tabii": "Of course.",
        "tabii ki": "Of course.",
        "anladım": "I understand.",
        "bir saniye": "One moment, please.",
    },
}

_HALLUCINATION_EXACT = {
    "you", "thank you", "thanks for watching", "altyazı m.k.", "subtitle", "mbc", "",
}


def _clean_stt_text(raw_t: str) -> str:
    t = re.sub(r"\([^)]{1,40}\)|\[[^\]]{1,40}\]", " ", str(raw_t or ""))
    return re.sub(r"\s+", " ", t).strip()


def _strip_fillers(raw_t: str) -> str:
    s = re.sub(r"(?i)(?:^|(?<=[\s,;:\-]))(?:e{2,}|ı{2,}|m{3,}|uh+|um+)(?:[,;:\.\s]+|$)", " ", str(raw_t or ""))
    s = re.sub(r"\s+([,.;!?])", r"\1", s)
    s = re.sub(r"^[,;\-\s]+", "", s)
    return re.sub(r"\s+", " ", s).strip() or str(raw_t or "").strip()


async def _connect_upstream_ws(url: str, headers: dict, timeout: float = 8.0):
    import websockets
    try:
        return await websockets.connect(url, additional_headers=headers, open_timeout=timeout, ping_interval=20)
    except TypeError:
        return await websockets.connect(url, extra_headers=headers, open_timeout=timeout, ping_interval=20)


async def _translate_fast_formal(
    text: str,
    src_lang: str,
    tgt_lang: str,
    gemini_key: str,
    formal_guard: bool = True,
    strip_fillers: bool = True,
) -> str:
    from backend.main import (
        LANG_NAME_MAP,
        _fallback_google_text_translate,
        _get_translator_http_client,
        _GEMINI_MODEL_COOLDOWN_UNTIL,
    )

    clean_orig = _clean_stt_text(text)
    if not clean_orig:
        return ""
    sl = (src_lang or "auto").split("-")[0].lower()
    tl = (tgt_lang or "tr").split("-")[0].lower()
    if sl == tl:
        return clean_orig

    norm_short = re.sub(r"[^\w\s']", "", clean_orig.lower()).strip()
    fast_hit = _FAST_FORMAL_MAP.get((sl, tl), {}).get(norm_short)
    if fast_hit:
        return fast_hit

    tr_in = _strip_fillers(clean_orig) if strip_fillers else clean_orig
    now_mono = time.monotonic()

    if gemini_key and formal_guard and _GEMINI_MODEL_COOLDOWN_UNTIL.get("gemini_tr_text", 0.0) < now_mono:
        try:
            tgt_name = LANG_NAME_MAP.get(tl, tl)
            client = _get_translator_http_client()
            prompt = (
                f"Translate to {tgt_name} in formal corporate call-center register (formal 'Siz' in Turkish). "
                f"Literal meaning only; NEVER add slang or endearments (aşkım, canım, abla, sister, dear, love). "
                f"Drop fillers (eee, well, uh). Output ONLY translation.\n\n{tr_in}"
            )
            r = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "temperature": 0.02,
                        "maxOutputTokens": 180,
                        "thinkingConfig": {"thinkingBudget": 0},
                    },
                },
                timeout=1.9,
            )
            if r.status_code == 200:
                out_txt = (
                    r.json().get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                ).strip().strip('"')
                if out_txt:
                    return out_txt
            elif r.status_code in (401, 403, 429):
                _GEMINI_MODEL_COOLDOWN_UNTIL["gemini_tr_text"] = now_mono + 60.0
        except Exception:
            pass

    return await _fallback_google_text_translate(tr_in, sl, tl)


class _StreamingLane:
    """Manages one upstream Streaming STT WebSocket lane ('customer' or 'agent')."""

    def __init__(self, role: str, session_ctx: dict):
        self.role = role  # "customer" | "agent"
        self.ctx = session_ctx
        self.ws = None
        self.provider = ""
        self.reader_task: Optional[asyncio.Task] = None
        self.connecting = False
        self.closed = False
        self.last_partial_text = ""
        self.last_partial_sent_at = 0.0
        self.last_commit_text = ""
        self.last_commit_at = 0.0
        self.dg_buffer_parts: list[str] = []
        self.open_lock = asyncio.Lock()

    def _resolve_provider(self) -> str:
        pref = str(self.ctx.get("streaming_stt_provider") or "auto").strip().lower()
        keys = self.ctx.get("keys") or {}
        has_el = bool(keys.get("elevenlabs_key"))
        has_dg = bool(keys.get("deepgram_key"))
        if pref == "deepgram_realtime" and has_dg:
            return "deepgram_realtime"
        if pref == "elevenlabs_realtime" and has_el:
            return "elevenlabs_realtime"
        if has_dg and pref == "auto":
            # Deepgram Nova-3 is ultra-fast (~150ms) when configured; otherwise ElevenLabs Scribe v2 Realtime
            return "deepgram_realtime"
        if has_el:
            return "elevenlabs_realtime"
        if has_dg:
            return "deepgram_realtime"
        return ""

    async def ensure_connected(self) -> bool:
        if self.closed:
            return False
        if self.ws is not None:
            return True
        async with self.open_lock:
            if self.ws is not None or self.closed:
                return self.ws is not None
            prov = self._resolve_provider()
            if not prov:
                await self.ctx["send_client"]({
                    "type": "fallback_classic",
                    "reason": "Streaming STT için aktif ElevenLabs veya Deepgram API anahtarı bulunamadı.",
                })
                return False

            keys = self.ctx.get("keys") or {}
            vad_sec = max(0.4, min(2.0, float(self.ctx.get("vad_silence_sec") or 0.8)))
            src_lang = "tr" if self.role == "agent" else str(self.ctx.get("customer_lang") or "auto").lower()

            try:
                if prov == "elevenlabs_realtime":
                    params = [
                        "model_id=scribe_v2_realtime",
                        "audio_format=pcm_16000",
                        "commit_strategy=vad",
                        f"vad_silence_threshold_secs={vad_sec:.2f}",
                        "vad_threshold=0.45",
                        "include_language_detection=true",
                    ]
                    if src_lang and src_lang != "auto":
                        params.append(f"language_code={src_lang.split('-')[0]}")
                    url = "wss://api.elevenlabs.io/v1/speech-to-text/realtime?" + "&".join(params)
                    self.ws = await _connect_upstream_ws(url, {"xi-api-key": keys["elevenlabs_key"]})
                    self.provider = "elevenlabs_realtime"
                else:
                    vad_ms = int(vad_sec * 1000)
                    params = [
                        "model=nova-3",
                        "encoding=linear16",
                        "sample_rate=16000",
                        "channels=1",
                        "interim_results=true",
                        "punctuate=true",
                        "smart_format=true",
                        f"endpointing={vad_ms}",
                    ]
                    if src_lang and src_lang != "auto":
                        params.append(f"language={src_lang.split('-')[0]}")
                    else:
                        params.append("detect_language=true")
                    url = "wss://api.deepgram.com/v1/listen?" + "&".join(params)
                    self.ws = await _connect_upstream_ws(url, {"Authorization": f"Token {keys['deepgram_key']}"})
                    self.provider = "deepgram_realtime"

                self.reader_task = asyncio.create_task(self._read_loop())
                await self.ctx["send_client"]({
                    "type": "lane_ready",
                    "role": self.role,
                    "provider": self.provider,
                })
                return True
            except Exception as err:
                print(f"[LiveTranslator WS] Upstream {prov} ({self.role}) connect error: {err}")
                self.ws = None
                await self.ctx["send_client"]({
                    "type": "fallback_classic",
                    "reason": f"Streaming STT ({prov}) bağlanamadı: {str(err)[:120]}",
                })
                return False

    async def send_audio(self, pcm16_b64: str):
        if self.closed or not pcm16_b64:
            return
        if self.ws is None:
            ok = await self.ensure_connected()
            if not ok:
                return
        try:
            if self.provider == "elevenlabs_realtime":
                await self.ws.send(json.dumps({
                    "message_type": "input_audio_chunk",
                    "audio_base_64": pcm16_b64,
                    "commit": False,
                    "sample_rate": 16000,
                }))
            elif self.provider == "deepgram_realtime":
                raw_bytes = base64.b64decode(pcm16_b64)
                await self.ws.send(raw_bytes)
        except Exception as err:
            print(f"[LiveTranslator WS] Send audio warning ({self.role}): {err}")
            await self.reset_socket()

    async def commit_now(self):
        if self.closed or self.ws is None:
            return
        try:
            if self.provider == "elevenlabs_realtime":
                await self.ws.send(json.dumps({
                    "message_type": "input_audio_chunk",
                    "audio_base_64": "",
                    "commit": True,
                    "sample_rate": 16000,
                }))
            elif self.provider == "deepgram_realtime":
                await self.ws.send(json.dumps({"type": "Finalize"}))
        except Exception:
            pass

    async def _handle_partial(self, raw_text: str, det_lang: str = ""):
        if not self.ctx.get("show_interim_captions", True):
            return
        txt = _clean_stt_text(raw_text)
        if not txt or txt == self.last_partial_text:
            return
        now_m = time.monotonic()
        if (now_m - self.last_partial_sent_at) < 0.28:
            return
        self.last_partial_text = txt
        self.last_partial_sent_at = now_m

        direction = "customer_to_agent" if self.role == "customer" else "agent_to_customer"
        src_lang = self._effective_src_lang(det_lang)
        tgt_lang = self._effective_tgt_lang()

        # Fast non-blocking interim translation (~120ms via Google clients5)
        asyncio.create_task(self._emit_translated_partial(direction, txt, src_lang, tgt_lang))

    async def _emit_translated_partial(self, direction: str, orig_txt: str, src_lang: str, tgt_lang: str):
        try:
            from backend.main import _fallback_google_text_translate
            tr_txt = await _fallback_google_text_translate(orig_txt, src_lang, tgt_lang)
            await self.ctx["send_client"]({
                "type": "partial",
                "role": self.role,
                "direction": direction,
                "source_lang": src_lang,
                "target_lang": tgt_lang,
                "original_text": orig_txt,
                "translated_text": tr_txt or orig_txt,
                "provider_used": self.provider,
            })
        except Exception:
            pass

    def _effective_src_lang(self, det_lang: str = "") -> str:
        if self.role == "agent":
            return "tr"
        if det_lang:
            d = _ISO3_TO_ISO1.get(det_lang.lower(), det_lang.lower()[:2])
            if d and d != "au":
                return d
        cl = str(self.ctx.get("customer_lang") or "auto").lower()
        return cl if cl != "auto" else (self.ctx.get("detected_customer_lang") or "auto")

    def _effective_tgt_lang(self) -> str:
        if self.role == "customer":
            return "tr"
        cl = str(self.ctx.get("customer_lang") or "auto").lower()
        if cl and cl != "auto":
            return cl
        det = str(self.ctx.get("detected_customer_lang") or "").lower()
        return det if (det and det != "tr" and det != "auto") else "en"

    async def _handle_commit(self, raw_text: str, det_lang: str = ""):
        txt = _clean_stt_text(raw_text)
        if not txt or txt.lower().strip(".!?, ") in _HALLUCINATION_EXACT:
            return
        now_m = time.monotonic()
        # Only dedup twin events emitted milliseconds apart by ElevenLabs (committed_transcript + committed_transcript_with_timestamps).
        # Never block intentional human repeats (e.g. "Alo?" ... "Alo?", "Tamam" ... "Tamam").
        if txt.lower() == self.last_commit_text.lower() and (now_m - self.last_commit_at) < 0.35:
            return
        self.last_commit_text = txt
        self.last_commit_at = now_m
        self.last_partial_text = ""

        t0 = time.monotonic()
        direction = "customer_to_agent" if self.role == "customer" else "agent_to_customer"
        src_lang = self._effective_src_lang(det_lang)
        if self.role == "customer" and src_lang and src_lang not in ("auto", "tr"):
            self.ctx["detected_customer_lang"] = src_lang
        tgt_lang = self._effective_tgt_lang()

        keys = self.ctx.get("keys") or {}
        translated_text = await _translate_fast_formal(
            txt,
            src_lang,
            tgt_lang,
            gemini_key=keys.get("gemini_key") or "",
            formal_guard=bool(self.ctx.get("formal_corporate_guard", True)),
            strip_fillers=bool(self.ctx.get("strip_fillers", True)),
        )
        t_tr = time.monotonic()

        should_tts = bool(
            (self.role == "agent" and self.ctx.get("agent_tts"))
            or (self.role == "customer" and self.ctx.get("customer_tts"))
        )
        tts_b64 = ""
        tts_mime = "audio/mpeg"
        tts_provider = ""
        if should_tts and translated_text:
            from backend.main import _synthesize_translator_tts_base64
            tts_b64, tts_mime, tts_provider = await _synthesize_translator_tts_base64(
                translated_text, tgt_lang, user_info=self.ctx.get("user_info")
            )
        t_tts = time.monotonic()

        tr_ms = int((t_tr - t0) * 1000)
        tts_ms = int((t_tts - t_tr) * 1000)
        total_ms = int((t_tts - t0) * 1000)
        print(
            f"[LiveTranslator WS] dir={direction} ({src_lang}->{tgt_lang}, prov={self.provider}, "
            f"tts={tts_provider or 'off'}, tr={tr_ms}ms, tts_ms={tts_ms}ms, total={total_ms}ms) "
            f"Original='{txt}' | Translated='{translated_text}'"
        )

        await self.ctx["send_client"]({
            "type": "final",
            "role": self.role,
            "direction": direction,
            "source_lang": src_lang,
            "target_lang": tgt_lang,
            "detected_lang": src_lang if src_lang != "auto" else "en",
            "original_text": txt,
            "translated_text": translated_text or txt,
            "tts_audio_base64": tts_b64,
            "tts_mime_type": tts_mime,
            "provider_used": self.provider,
            "tts_provider": tts_provider,
            "latency_ms": total_ms,
            "timings": {
                "audio_sec": 0,
                "stt_ms": 0,
                "translate_ms": tr_ms,
                "tts_ms": tts_ms,
                "total_ms": total_ms,
            },
        })

        # Persist bilingual transcript in background
        try:
            from backend.main import _record_bilingual_transcript_turn
            asyncio.create_task(
                _record_bilingual_transcript_turn(
                    self.ctx.get("call_id"),
                    direction,
                    txt,
                    translated_text or txt,
                    src_lang,
                    tgt_lang,
                    user_info=self.ctx.get("user_info"),
                )
            )
        except Exception:
            pass

    async def _read_loop(self):
        try:
            async for raw_msg in self.ws:
                if self.closed:
                    break
                if not isinstance(raw_msg, str):
                    continue
                try:
                    data = json.loads(raw_msg)
                except Exception:
                    continue

                if self.provider == "elevenlabs_realtime":
                    mtype = str(data.get("message_type") or "")
                    if mtype == "partial_transcript":
                        await self._handle_partial(data.get("text") or "", str(data.get("language_code") or ""))
                    elif mtype in ("committed_transcript", "committed_transcript_with_timestamps"):
                        lc = str(data.get("language_code") or "")
                        asyncio.create_task(self._handle_commit(data.get("text") or "", lc))
                    elif mtype in ("error", "auth_error", "quota_exceeded", "rate_limited"):
                        err_msg = str(data.get("error") or data.get("message") or mtype)
                        print(f"[LiveTranslator WS ElevenLabs Error] ({self.role}): {err_msg}")
                        await self.ctx["send_client"]({
                            "type": "fallback_classic",
                            "reason": f"ElevenLabs Realtime: {err_msg[:120]}",
                        })
                        break
                elif self.provider == "deepgram_realtime":
                    if data.get("type") == "Results":
                        ch = data.get("channel") or {}
                        alt = (ch.get("alternatives") or [{}])[0]
                        transcript = (alt.get("transcript") or "").strip()
                        det_lang = str(ch.get("detected_language") or "")
                        is_final = bool(data.get("is_final"))
                        speech_final = bool(data.get("speech_final"))
                        if is_final and transcript:
                            self.dg_buffer_parts.append(transcript)
                            if speech_final:
                                full_t = " ".join(self.dg_buffer_parts).strip()
                                self.dg_buffer_parts = []
                                asyncio.create_task(self._handle_commit(full_t, det_lang))
                            else:
                                await self._handle_partial(" ".join(self.dg_buffer_parts), det_lang)
                        elif transcript:
                            preview = (" ".join(self.dg_buffer_parts) + " " + transcript).strip()
                            await self._handle_partial(preview, det_lang)
                        elif speech_final and self.dg_buffer_parts:
                            full_t = " ".join(self.dg_buffer_parts).strip()
                            self.dg_buffer_parts = []
                            asyncio.create_task(self._handle_commit(full_t, det_lang))
        except asyncio.CancelledError:
            pass
        except Exception as err:
            if not self.closed:
                print(f"[LiveTranslator WS Read Loop Ended] ({self.role}/{self.provider}): {err}")
        finally:
            self.ws = None

    async def reset_socket(self):
        old_ws = self.ws
        self.ws = None
        if self.reader_task and not self.reader_task.done():
            self.reader_task.cancel()
        self.reader_task = None
        if old_ws:
            try:
                await old_ws.close()
            except Exception:
                pass

    async def close(self):
        self.closed = True
        await self.reset_socket()


async def handle_live_translator_websocket(websocket: WebSocket, auth_user: Optional[dict] = None):
    """FastAPI WebSocket handler for real-time dual-lane live translation."""
    await websocket.accept()
    from backend.main import _resolve_translator_ai_keys, get_live_translator_settings_for_tenant, is_default_tenant

    qp = websocket.query_params
    req_tid = str(qp.get("tenant_id") or "").strip()
    if isinstance(auth_user, dict):
        auth_tid = str(auth_user.get("tid") or "tenant-default").strip() or "tenant-default"
        is_prov = str(auth_user.get("role") or "").lower() == "nornia_root" or (
            bool(auth_user.get("root")) and is_default_tenant(auth_tid)
        )
        tenant_id = (req_tid if (is_prov and req_tid) else auth_tid) or "tenant-default"
        user_id = str(auth_user.get("uid") or qp.get("user_id") or "admin").strip() or "admin"
    else:
        tenant_id = req_tid or "tenant-default"
        user_id = str(qp.get("user_id") or "admin").strip() or "admin"
    user_info = {"tenant_id": tenant_id, "user_id": user_id}

    lt_cfg = get_live_translator_settings_for_tenant(tenant_id)
    keys = _resolve_translator_ai_keys(user_info)
    send_lock = asyncio.Lock()

    async def _send_client(payload: dict):
        async with send_lock:
            try:
                await websocket.send_json(payload)
            except Exception:
                pass

    session_ctx: dict[str, Any] = {
        "user_info": user_info,
        "keys": keys,
        "call_id": qp.get("call_id") or None,
        "customer_lang": str(qp.get("customer_lang") or "auto").lower(),
        "detected_customer_lang": "",
        "agent_lang": "tr",
        "customer_tts": False,
        "agent_tts": False,
        "streaming_stt_provider": lt_cfg.get("streaming_stt_provider", "auto"),
        "show_interim_captions": bool(lt_cfg.get("show_interim_captions", True)),
        "vad_silence_sec": float(lt_cfg.get("vad_silence_sec", 0.8)),
        "strip_fillers": bool(lt_cfg.get("strip_fillers", True)),
        "formal_corporate_guard": bool(lt_cfg.get("formal_corporate_guard", True)),
        "send_client": _send_client,
    }

    lanes = {
        "customer": _StreamingLane("customer", session_ctx),
        "agent": _StreamingLane("agent", session_ctx),
    }

    await _send_client({
        "type": "connected",
        "streaming_stt_provider": session_ctx["streaming_stt_provider"],
        "show_interim_captions": session_ctx["show_interim_captions"],
        "vad_silence_sec": session_ctx["vad_silence_sec"],
    })

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            mtype = msg.get("type")
            if mtype == "ping":
                await _send_client({"type": "pong"})
            elif mtype == "config":
                if "call_id" in msg:
                    session_ctx["call_id"] = msg.get("call_id")
                if "customer_lang" in msg:
                    new_cl = str(msg.get("customer_lang") or "auto").lower()
                    if new_cl != session_ctx["customer_lang"]:
                        session_ctx["customer_lang"] = new_cl
                        await lanes["customer"].reset_socket()
                if "customer_tts" in msg:
                    session_ctx["customer_tts"] = bool(msg.get("customer_tts"))
                if "agent_tts" in msg:
                    session_ctx["agent_tts"] = bool(msg.get("agent_tts"))
                if "vad_silence_sec" in msg and msg.get("vad_silence_sec"):
                    session_ctx["vad_silence_sec"] = max(0.4, min(2.0, float(msg["vad_silence_sec"])))
            elif mtype == "audio":
                role = "agent" if msg.get("role") == "agent" else "customer"
                pcm_b64 = msg.get("pcm16_b64") or ""
                if pcm_b64:
                    await lanes[role].send_audio(pcm_b64)
            elif mtype == "commit":
                role = "agent" if msg.get("role") == "agent" else "customer"
                await lanes[role].commit_now()
    except WebSocketDisconnect:
        pass
    except Exception as err:
        print(f"[LiveTranslator WS Session Error]: {err}")
    finally:
        for lane in lanes.values():
            await lane.close()
