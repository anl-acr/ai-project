"""
Executive AI Concierge (Yönetici AI Sekreter — Giden Arama & Bağlama) Service.

Flow:
1. Authorized executive (`ai_concierge_enabled = True`) dials configurable feature code (default `*90`).
2. AudioSocket (`command` mode) asks who to connect, matches Sistem Rehberi (`contacts` + `system_users`)
   or spoken phone number, confirms, and hangs up so the executive doesn't wait.
3. Backend originates an outbound call on behalf of the executive (using their CallerID & ACL)
   and creates a full CDR Call record (`caller_number=exec_ext`, `callee_number=target_num`) so the
   traffic appears accurately in CDR, Abone Çağrı Özeti, Departman & Abone Grubu Raporu, and Ses Kayıtları.
4. When the callee answers, AudioSocket (`outbound` mode) introduces the company & executive and asks
   if they are available:
   - Available -> places callee into a ConfBridge room with hold music, originates a ring to the
     executive's active devices, plays a brief TTS whisper ("{target_name} hatta, bağlıyorum"),
     and bridges both into HD conversation.
   - Unavailable / Voicemail / No Answer -> captures note/callback time and delivers an instant report
     to the executive via Notification Center + Email/WhatsApp.
"""

from __future__ import annotations

import asyncio
import datetime
import html as _html
import json
import os
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

_CONCIERGE_COMMAND_SESSIONS: Dict[str, Dict[str, Any]] = {}
_CONCIERGE_OUTBOUND_SESSIONS: Dict[str, Dict[str, Any]] = {}
_ACTIVE_CONCIERGE_BY_EXEC: Dict[str, Dict[str, Any]] = {}
_EXEC_LOCK_TTL_SEC = 180


def _prune_dict(store: Dict[str, Dict[str, Any]], ttl_sec: int = 1200) -> None:
    now_ts = datetime.datetime.utcnow().timestamp()
    stale = [k for k, v in store.items() if now_ts - float(v.get("created_ts") or 0) > ttl_sec]
    for k in stale:
        store.pop(k, None)


def _prune_exec_locks() -> None:
    now_ts = datetime.datetime.utcnow().timestamp()
    stale = [
        k for k, v in _ACTIVE_CONCIERGE_BY_EXEC.items()
        if now_ts - float(v.get("started_ts") or 0) > _EXEC_LOCK_TTL_SEC
    ]
    for k in stale:
        _ACTIVE_CONCIERGE_BY_EXEC.pop(k, None)


def get_active_concierge_for_exec(exec_ext: str) -> Optional[Dict[str, Any]]:
    _prune_exec_locks()
    ext_s = str(exec_ext or "").strip()
    return _ACTIVE_CONCIERGE_BY_EXEC.get(ext_s) if ext_s else None


def acquire_exec_concierge_lock(
    exec_ext: str,
    call_id: str,
    stage: str = "command",
    target_name: str = "",
) -> Tuple[bool, Optional[Dict[str, Any]]]:
    """Enforces at most 1 active AI Concierge workflow per subscriber at a time."""
    _prune_exec_locks()
    ext_s = str(exec_ext or "").strip()
    cid = str(call_id or "").strip()
    if not ext_s or not cid:
        return True, None
    existing = _ACTIVE_CONCIERGE_BY_EXEC.get(ext_s)
    if existing and str(existing.get("call_id") or "") != cid:
        return False, existing
    entry = {
        "exec_ext": ext_s,
        "call_id": cid,
        "stage": stage,
        "target_name": target_name,
        "started_ts": datetime.datetime.utcnow().timestamp(),
    }
    _ACTIVE_CONCIERGE_BY_EXEC[ext_s] = entry
    return True, entry


def transfer_exec_concierge_lock(
    exec_ext: str,
    from_call_id: str,
    to_call_id: str,
    target_name: str = "",
) -> None:
    """Moves the executive's active lock cleanly from Phase 1 (command) to Phase 2 (outbound)."""
    _prune_exec_locks()
    ext_s = str(exec_ext or "").strip()
    to_cid = str(to_call_id or "").strip()
    if not ext_s or not to_cid:
        return
    _ACTIVE_CONCIERGE_BY_EXEC[ext_s] = {
        "exec_ext": ext_s,
        "call_id": to_cid,
        "command_call_id": str(from_call_id or "").strip(),
        "stage": "outbound",
        "target_name": str(target_name or "").strip(),
        "started_ts": datetime.datetime.utcnow().timestamp(),
    }


def release_exec_concierge_lock(exec_ext: str = "", call_id: str = "") -> None:
    """Releases an executive's AI Concierge lock if it matches exec_ext and/or call_id."""
    _prune_exec_locks()
    ext_s = str(exec_ext or "").strip()
    cid = str(call_id or "").strip()
    if ext_s:
        cur = _ACTIVE_CONCIERGE_BY_EXEC.get(ext_s)
        if cur and (not cid or str(cur.get("call_id") or "") == cid):
            _ACTIVE_CONCIERGE_BY_EXEC.pop(ext_s, None)
            return
    if cid:
        for k, v in list(_ACTIVE_CONCIERGE_BY_EXEC.items()):
            if str(v.get("call_id") or "") == cid:
                _ACTIVE_CONCIERGE_BY_EXEC.pop(k, None)


def extract_concierge_voice_profile(ai_agent: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Extracts voice, TTS provider (Google / ElevenLabs), barge-in, bg noise, and pronunciation settings from a chosen AI Agent."""
    if not isinstance(ai_agent, dict) or not ai_agent:
        return {}
    tts_prov = str(ai_agent.get("tts_provider") or ("elevenlabs" if ai_agent.get("elevenlabs_voice_id") else "google")).strip().lower()
    profile: Dict[str, Any] = {
        "agent_id": str(ai_agent.get("id") or "").strip(),
        "agent_name": str(ai_agent.get("name") or "").strip(),
        "tts_provider": tts_prov or "google",
        "voice": str(ai_agent.get("voice") or "Aoede").strip() or "Aoede",
        "model": str(ai_agent.get("model") or "models/gemini-2.5-flash-native-audio-latest").strip(),
        "temperature": float(ai_agent.get("temperature", 0.4) or 0.4),
        "barge_in_enabled": bool(ai_agent.get("barge_in_enabled", True)),
        "barge_in_threshold_amp": int(ai_agent.get("barge_in_threshold_amp", ai_agent.get("barge_in_threshold", 250)) or 250),
        "barge_in_min_duration_ms": int(ai_agent.get("barge_in_min_duration_ms", 200) or 200),
        "barge_in_min_words": max(1, int(ai_agent.get("barge_in_min_words", 1) or 1)),
        "vad_silence_timeout_ms": int(ai_agent.get("vad_silence_timeout_ms", 800) or 800),
        "bg_noise_enabled": bool(ai_agent.get("bg_noise_enabled", False)),
        "bg_noise_type": str(ai_agent.get("bg_noise_type") or "call_center").strip(),
        "bg_noise_volume": float(ai_agent.get("bg_noise_volume", 0.15) or 0.15),
        "bg_noise_mode": str(ai_agent.get("bg_noise_mode") or "always").strip(),
        "inbound_denoise_enabled": bool(ai_agent.get("inbound_denoise_enabled", False)),
        "pronunciation_enabled": bool(ai_agent.get("pronunciation_enabled", False)),
        "pronunciation_rules": list(ai_agent.get("pronunciation_rules") or []) if isinstance(ai_agent.get("pronunciation_rules"), list) else [],
    }
    if tts_prov == "elevenlabs" or ai_agent.get("elevenlabs_voice_id"):
        profile["elevenlabs_voice_id"] = str(ai_agent.get("elevenlabs_voice_id") or "").strip()
        profile["elevenlabs_stability"] = float(ai_agent.get("elevenlabs_stability", 0.5) or 0.5)
        profile["elevenlabs_similarity"] = float(ai_agent.get("elevenlabs_similarity", 0.75) or 0.75)
        profile["elevenlabs_style"] = float(ai_agent.get("elevenlabs_style", 0.0) or 0.0)
    return profile


def _apply_voice_profile_to_virtual_agent(virtual_agent: Dict[str, Any], voice_profile: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not isinstance(voice_profile, dict) or not voice_profile:
        return virtual_agent
    for k in (
        "tts_provider",
        "voice",
        "model",
        "temperature",
        "elevenlabs_voice_id",
        "elevenlabs_stability",
        "elevenlabs_similarity",
        "elevenlabs_style",
        "barge_in_enabled",
        "barge_in_threshold_amp",
        "barge_in_min_duration_ms",
        "barge_in_min_words",
        "vad_silence_timeout_ms",
        "bg_noise_enabled",
        "bg_noise_type",
        "bg_noise_volume",
        "bg_noise_mode",
        "inbound_denoise_enabled",
        "pronunciation_enabled",
        "pronunciation_rules",
    ):
        if k in voice_profile and voice_profile[k] is not None and voice_profile[k] != "":
            virtual_agent[k] = voice_profile[k]
    if "barge_in_threshold_amp" in virtual_agent:
        virtual_agent["barge_in_threshold"] = virtual_agent["barge_in_threshold_amp"]
    return virtual_agent


def is_executive_physically_busy(exec_ext: str, exclude_channel: str = "") -> bool:
    """
    Returns True if any real SIP/PJSIP device belonging to `exec_ext` is currently in an active
    (Up / Ring / Ringing / Dialing) call. Deliberately ignores `Local/` channels so AI Concierge's
    own outbound screening leg never causes a false busy.
    """
    ext_s = str(exec_ext or "").strip()
    excl_l = str(exclude_channel or "").strip().lower()
    if not ext_s:
        return False
    prefixes: Tuple[str, ...] = (f"pjsip/{ext_s.lower()}-", f"sip/{ext_s.lower()}-")
    try:
        from backend.services.ami_manager import (
            _get_ext_channel_prefixes,
            channel_states,
            active_channels,
        )
        raw_p = _get_ext_channel_prefixes(ext_s)
        if raw_p:
            prefixes = tuple(str(p).lower() for p in raw_p if str(p).strip())

        for _uid, info in list(channel_states.items()):
            ch_l = str(info.get("channel") or "").strip().lower()
            if not ch_l or ch_l == excl_l or ch_l.startswith("local/"):
                continue
            if ch_l.startswith(prefixes):
                return True

        for _uid, ch_val in list(active_channels.items()):
            ch_s = ch_val.get("channel") if isinstance(ch_val, dict) else ch_val
            ch_l = str(ch_s or "").strip().lower()
            if not ch_l or ch_l == excl_l or ch_l.startswith("local/"):
                continue
            if ch_l.startswith(prefixes):
                return True
    except Exception:
        pass

    # Fallback check directly against Asterisk core show channels concise
    try:
        import subprocess
        out_chs = subprocess.check_output(
            ["asterisk", "-rx", "core show channels concise"],
            text=True,
            timeout=1.5,
        )
        for line in out_chs.splitlines():
            parts = line.split("!")
            if len(parts) < 5:
                continue
            ch_l = parts[0].strip().lower()
            st_l = parts[4].strip().lower()
            if not ch_l or ch_l == excl_l or ch_l.startswith("local/"):
                continue
            if ch_l.startswith(prefixes) and st_l in ("up", "ring", "ringing", "dialing", "busy"):
                return True
    except Exception:
        pass
    return False


def register_concierge_command_session(call_id: str, ctx: Dict[str, Any]) -> None:
    _prune_dict(_CONCIERGE_COMMAND_SESSIONS)
    cid = str(call_id or "").strip()
    if not cid:
        return
    payload = dict(ctx or {})
    payload["call_id"] = cid
    payload["mode"] = "command"
    payload["created_ts"] = datetime.datetime.utcnow().timestamp()
    _CONCIERGE_COMMAND_SESSIONS[cid] = payload


def pop_concierge_command_session(call_id: str) -> Optional[Dict[str, Any]]:
    _prune_dict(_CONCIERGE_COMMAND_SESSIONS)
    return _CONCIERGE_COMMAND_SESSIONS.pop(str(call_id or "").strip(), None)


def register_concierge_outbound_session(call_id: str, ctx: Dict[str, Any]) -> None:
    _prune_dict(_CONCIERGE_OUTBOUND_SESSIONS)
    cid = str(call_id or "").strip()
    if not cid:
        return
    payload = dict(ctx or {})
    payload["call_id"] = cid
    payload["mode"] = "outbound"
    payload["created_ts"] = datetime.datetime.utcnow().timestamp()
    _CONCIERGE_OUTBOUND_SESSIONS[cid] = payload


def pop_concierge_outbound_session(call_id: str) -> Optional[Dict[str, Any]]:
    _prune_dict(_CONCIERGE_OUTBOUND_SESSIONS)
    return _CONCIERGE_OUTBOUND_SESSIONS.pop(str(call_id or "").strip(), None)


def get_concierge_outbound_session(call_id: str) -> Optional[Dict[str, Any]]:
    _prune_dict(_CONCIERGE_OUTBOUND_SESSIONS)
    return _CONCIERGE_OUTBOUND_SESSIONS.get(str(call_id or "").strip())


def update_concierge_outbound_channel(call_id: str, channel: str, uniqueid: str = "") -> Optional[Dict[str, Any]]:
    cid = str(call_id or "").strip()
    ch = str(channel or "").strip()
    uid = str(uniqueid or "").strip()
    if not cid:
        return None
    ctx = _CONCIERGE_OUTBOUND_SESSIONS.get(cid)
    if ctx is not None:
        if ch:
            ctx["callee_channel"] = ch
        if uid:
            ctx["asterisk_uniqueid"] = uid
    try:
        from backend.services.ami_manager import active_channels, call_id_to_asterisk_id
        if ch and uid:
            call_id_to_asterisk_id[cid] = uid
            if uid not in active_channels:
                active_channels[uid] = ch
        elif ch:
            active_channels[cid] = ch
    except Exception:
        pass
    return ctx


def clean_concierge_dial_number(raw_num: str) -> str:
    s = str(raw_num or "").strip()
    digits = re.sub(r"\D", "", s)
    if not digits:
        return ""
    # Internal extension (2-6 digits)
    if len(digits) <= 6:
        return digits
    # Turkish mobile/landline normalization -> 0XXXXXXXXXX for outbound_failover_dial_sub
    if digits.startswith("90") and len(digits) == 12:
        return "0" + digits[2:]
    if len(digits) == 10 and not digits.startswith("0"):
        return "0" + digits
    return digits


def build_concierge_command_agent_and_prompt(ctx: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
    exec_ext = str(ctx.get("exec_ext") or "").strip()
    exec_name = str(ctx.get("exec_name") or f"Dahili {exec_ext}").strip()
    company_name = str(ctx.get("company_name") or "Kurumumuz").strip()
    tenant_id = str(ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    contacts_list: List[Dict[str, Any]] = list(ctx.get("contacts") or [])
    internal_users: List[Dict[str, Any]] = list(ctx.get("internal_users") or [])

    contact_lines = []
    for c in contacts_list[:180]:
        nm = str(c.get("name") or "").strip()
        ph = str(c.get("phone") or "").strip()
        comp = str(c.get("company") or "").strip()
        if nm and ph:
            comp_s = f" ({comp})" if comp else ""
            contact_lines.append(f"• {nm}{comp_s} -> Tel: {ph}")

    internal_lines = []
    for u in internal_users[:120]:
        nm = str(u.get("full_name") or "").strip()
        ex = str(u.get("extension") or "").strip()
        dp = str(u.get("department") or "").strip()
        if nm and ex and ex != exec_ext:
            dp_s = f" ({dp})" if dp else ""
            internal_lines.append(f"• {nm}{dp_s} -> Dahili: {ex}")

    directory_block = ""
    if contact_lines:
        directory_block += "\n--- SİSTEM REHBERİ (DIŞ KİŞİLER / MÜŞTERİLER) ---\n" + "\n".join(contact_lines) + "\n"
    if internal_lines:
        directory_block += "\n--- ŞİRKET İÇİ DAHİLİ REHBERİ ---\n" + "\n".join(internal_lines) + "\n"

    greeting = f"Buyurun {exec_name}, kimi arayıp size bağlamamı istersiniz?"
    prompt = (
        f"Sen {company_name} bünyesindeki {exec_name} (Dahili {exec_ext}) için çalışan hızlı, net ve profesyonel Yönetici AI Sekreterisin.\n"
        f"{directory_block}\n"
        "GÖREV VE KURALLAR (KESİNLİKLE UY):\n"
        f"1. İlk cümlende kısaca şunu söyle: \"{greeting}\"\n"
        "2. Yönetici bir kişi adı, firma adı veya doğrudan telefon/dahili numarası söylediğinde yukarıdaki rehberden eşleştir:\n"
        "   - Aynı isimde 2 veya daha fazla kişi varsa kısaca firma/departman farkını sorup hangisini istediğini netleştir.\n"
        "   - Kişi rehberde hiç yoksa bunu kibarca bildir ve telefon numarasını ya da ismini tekrar iste.\n"
        "   - Yönetici doğrudan telefon numarası (ör. 0532...) söylerse o numarayı kullan.\n"
        "3. Kişi ve numara TEK VE NET olarak belirlendiğinde:\n"
        "   - Kısa ve net bir onay cümlesi kur: \"Anlaşıldı, [Kişi Adı] kişisini arayıp müsaitse size bağlayacağım. Telefonu kapatabilirsiniz.\"\n"
        "   - Aynı mesajın sonuna KESİNLİKLE şu iki etiketi ekle (sesli okuma, sadece metne yaz):\n"
        "     [ACTION: CONCIERGE_DIAL number=\"<NUMARA_VEYA_DAHILI>\" name=\"<KISI_ADI>\"] [ACTION: HANGUP]\n"
        "4. Yönetici vazgeçerse ('iptal', 'gerek yok') kibarca kapatıp sadece '[ACTION: HANGUP]' yaz.\n"
        "5. KESİNLİKLE '[ACTION: TRANSFER]' etiketini kullanma.\n"
    )

    virtual_agent = {
        "id": f"ai-concierge-cmd-{exec_ext}",
        "name": f"AI Concierge Komut ({exec_name})",
        "tenant_id": tenant_id,
        "llm_provider": "google",
        "tts_provider": "google",
        "model": "models/gemini-2.5-flash-native-audio-latest",
        "voice": "Aoede",
        "temperature": 0.4,
        "max_tokens": 2048,
        "greeting_prompt": greeting,
        "system_instruction": prompt,
        "use_rag_kb": False,
        "barge_in_enabled": True,
        "barge_in_threshold": 250,
        "bg_noise_enabled": False,
        "auto_emotion_transfer": False,
        "silence_reminder_enabled": True,
        "silence_timeout_sec": 7,
        "max_silence_retries": 1,
        "max_call_duration_sec": 60,
        "block_transfer_after_hours": False,
        "scenario_flow": {},
    }
    _apply_voice_profile_to_virtual_agent(virtual_agent, ctx.get("voice_profile"))
    return virtual_agent, prompt


def build_concierge_outbound_agent_and_prompt(ctx: Dict[str, Any]) -> Tuple[Dict[str, Any], str]:
    exec_ext = str(ctx.get("exec_ext") or "").strip()
    exec_name = str(ctx.get("exec_name") or f"Dahili {exec_ext}").strip()
    company_name = str(ctx.get("company_name") or "Kurumumuz").strip()
    target_name = str(ctx.get("target_name") or ctx.get("target_number") or "Sayın Yetkili").strip()
    tenant_id = str(ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"

    greeting = (
        f"Merhaba, {company_name} firmasından {exec_name} adına arıyorum. "
        f"{exec_name} sizinle görüşmek istiyor, şu an müsait misiniz?"
    )
    prompt = (
        f"Sen {company_name} firmasından {exec_name} adına {target_name} kişisini arayan profesyonel Yönetici AI Sekreterisin.\n\n"
        "GÖREV VE KURALLAR (KESİNLİKLE UY):\n"
        f"1. Karşı taraf telefonu açtığında doğrudan şu cümleyle başla: \"{greeting}\"\n"
        "2. Karşı taraf MÜSAİT olduğunu söylerse ('evet', 'müsaitim', 'buyursunlar', 'bağlayabilirsiniz', 'tabii', 'olur'):\n"
        f"   - Kısa ve kibar bir cümle kur: \"Harika, hemen {exec_name} kişisine bağlıyorum, lütfen birkaç saniye hatta kalın.\"\n"
        "   - Cümlenin sonuna KESİNLİKLE '[ACTION: CONCIERGE_BRIDGE]' yaz (sesli okuma, sadece metne ekle). '[ACTION: HANGUP]' YAZMA!\n"
        "3. Karşı taraf MÜSAİT OLMADIĞINI söylerse ('toplantıdayım', 'müsait değilim', 'sonra arasın', 'meşgulüm'):\n"
        "   - Eğer henüz uygun saat/not söylemediyse tek kısa soruyla 'Ne zaman uygun olursunuz, kendisine ileteyim?' diye sorabilirsin; zaten söylediyse hemen teşekkür edip kapat.\n"
        "   - Kapatırken cümlenin sonuna şu etiketleri yaz:\n"
        "     [ACTION: CONCIERGE_UNAVAILABLE note=\"<KISA_OZET>\"] [ACTION: HANGUP]\n"
        "4. TELEFON TELESEKRETERE / OPERATÖR ANONSUNA DÜŞERSE ('aradığınız kişiye ulaşılamıyor', 'bip sesinden sonra', 'sesli mesaj', 'meşgul'):\n"
        "   - Kesinlikle bağlamaya çalışma! Hemen sadece '[ACTION: CONCIERGE_VOICEMAIL] [ACTION: HANGUP]' yaz.\n"
        "5. Başka bir konu veya ürün hakkında uzun sohbete girme. Tek görevin müsaitlik teyidi alıp bağlamak veya notu iletmektir.\n"
    )

    virtual_agent = {
        "id": f"ai-concierge-out-{exec_ext}",
        "name": f"AI Concierge → {exec_name} ({exec_ext})",
        "tenant_id": tenant_id,
        "llm_provider": "google",
        "tts_provider": "google",
        "model": "models/gemini-2.5-flash-native-audio-latest",
        "voice": "Aoede",
        "temperature": 0.4,
        "max_tokens": 2048,
        "greeting_prompt": greeting,
        "system_instruction": prompt,
        "use_rag_kb": False,
        "barge_in_enabled": True,
        "barge_in_threshold": 250,
        "bg_noise_enabled": False,
        "auto_emotion_transfer": False,
        "silence_reminder_enabled": True,
        "silence_timeout_sec": 7,
        "max_silence_retries": 1,
        "max_call_duration_sec": 75,
        "block_transfer_after_hours": False,
        "scenario_flow": {},
    }
    _apply_voice_profile_to_virtual_agent(virtual_agent, ctx.get("voice_profile"))
    return virtual_agent, prompt


def _ensure_concierge_tts_wav(
    text_str: str,
    stem_prefix: str = "ai_concierge",
    voice_profile: Optional[Dict[str, Any]] = None,
) -> str:
    """
    Generates a cached 8kHz mono PCM WAV in /var/spool/asterisk/monitor for executive whisper / fallback announcements.
    Uses the chosen AI Agent's ElevenLabs voice when configured, falling back seamlessly to Turkish gTTS.
    """
    try:
        import hashlib
        import subprocess
        import tempfile
        clean_txt = " ".join(str(text_str or "").split()).strip()
        if not clean_txt:
            return ""
        vp = voice_profile if isinstance(voice_profile, dict) else {}
        el_vid = str(vp.get("elevenlabs_voice_id") or "").strip()
        use_el = bool(el_vid and str(vp.get("tts_provider") or "").lower() == "elevenlabs")
        hash_key = f"{clean_txt}|el:{el_vid}" if use_el else clean_txt
        h = hashlib.md5(hash_key.encode("utf-8")).hexdigest()[:12]
        stem = f"{stem_prefix}_{h}"
        mon_dir = "/var/spool/asterisk/monitor"
        os.makedirs(mon_dir, exist_ok=True)
        wav_path = os.path.join(mon_dir, f"{stem}.wav")
        if os.path.exists(wav_path) and os.path.getsize(wav_path) > 1000:
            return stem

        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
            mp3_path = tf.name
        synthesized = False
        try:
            if use_el:
                try:
                    import urllib.request
                    from backend.main import settings_db as _s_tts
                    el_key = str((_s_tts.get("ai_providers") or {}).get("elevenlabs_api_key") or os.getenv("ELEVENLABS_API_KEY", "")).strip()
                    if el_key:
                        req_body = json.dumps({
                            "text": clean_txt,
                            "model_id": "eleven_multilingual_v2",
                            "voice_settings": {
                                "stability": float(vp.get("elevenlabs_stability", 0.5) or 0.5),
                                "similarity_boost": float(vp.get("elevenlabs_similarity", 0.75) or 0.75),
                                "style": float(vp.get("elevenlabs_style", 0.0) or 0.0),
                            },
                        }).encode("utf-8")
                        req = urllib.request.Request(
                            f"https://api.elevenlabs.io/v1/text-to-speech/{el_vid}",
                            data=req_body,
                            headers={
                                "xi-api-key": el_key,
                                "Content-Type": "application/json",
                                "Accept": "audio/mpeg",
                            },
                            method="POST",
                        )
                        with urllib.request.urlopen(req, timeout=8) as r_el:
                            audio_bytes = r_el.read()
                            if audio_bytes and len(audio_bytes) > 500:
                                with open(mp3_path, "wb") as f_mp3:
                                    f_mp3.write(audio_bytes)
                                synthesized = True
                except Exception as e_el:
                    print(f"[AI Concierge ElevenLabs Whisper Fallback -> gTTS]: {e_el}")

            if not synthesized:
                from gtts import gTTS
                gTTS(text=clean_txt, lang="tr").save(mp3_path)

            subprocess.run(
                ["ffmpeg", "-y", "-i", mp3_path, "-ar", "8000", "-ac", "1", "-c:a", "pcm_s16le", wav_path],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
                check=False,
            )
        finally:
            if os.path.exists(mp3_path):
                os.unlink(mp3_path)
        if os.path.exists(wav_path) and os.path.getsize(wav_path) > 1000:
            return stem
    except Exception as e_tts:
        print(f"[AI Concierge TTS Warning]: {e_tts}")
    return ""


async def notify_executive_concierge_result(
    ctx: Dict[str, Any],
    out_call_id: str,
    outcome: str,
    note_text: str = "",
) -> None:
    """
    Updates the CDR Call row and delivers a status report to the executive via
    Notification Center (always) and Email / WhatsApp (if configured on subscriber).
    """
    exec_ext = str(ctx.get("exec_ext") or "").strip()
    exec_name = str(ctx.get("exec_name") or f"Dahili {exec_ext}").strip()
    tenant_id = str(ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    target_name = str(ctx.get("target_name") or ctx.get("target_number") or "Hedef").strip()
    target_num = str(ctx.get("target_number") or "").strip()

    outcome_labels = {
        "bridged": "Bağlantı Kuruldu",
        "unavailable": "Müsait Değil",
        "voicemail": "Telesekreter / Ulaşılamadı",
        "no_answer": "Yanıt Vermedi",
        "busy": "Hat Meşgul",
        "exec_busy": "Yönetici Başka Görüşmedeydi",
        "exec_no_answer": "Yönetici Telefonu Açmadı",
        "acl_denied": "Giden Arama Yetkisi Yok",
        "failed": "Arama Başarısız",
    }
    if outcome != "bridged":
        release_exec_concierge_lock(exec_ext=exec_ext, call_id=out_call_id)
    lbl = outcome_labels.get(outcome, outcome)
    summary_msg = f"{target_name} ({target_num}) — {lbl}" + (f": {note_text}" if note_text else "")
    now_utc = datetime.datetime.utcnow()
    now_tr = (now_utc + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M")

    # 1. Update Call row & save Notification Center item
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call, SystemSetting
        from sqlalchemy.orm.attributes import flag_modified

        async with AsyncSessionLocal() as db:
            db_call = await db.get(Call, out_call_id)
            if db_call:
                db_call.hangup_source = f"ai_concierge:{exec_ext}:{outcome}"
                db_call.summary = f"[AI Concierge] {summary_msg}"
                if outcome in ("no_answer", "voicemail", "failed", "acl_denied"):
                    db_call.status = "no_answer" if outcome != "acl_denied" else "blocked"
                elif outcome == "busy":
                    db_call.status = "busy"
                elif outcome in ("bridged", "unavailable", "exec_no_answer", "exec_busy"):
                    db_call.status = "completed"
                if outcome != "bridged" and not db_call.end_time:
                    db_call.end_time = now_utc
                td = dict(db_call.transfer_details) if isinstance(db_call.transfer_details, dict) else {}
                ac_td = dict(td.get("ai_concierge") or {})
                ac_td.update({
                    "exec_ext": exec_ext,
                    "exec_name": exec_name,
                    "target_name": target_name,
                    "target_number": target_num,
                    "outcome": outcome,
                    "outcome_label": lbl,
                    "note": note_text,
                    "bridged": outcome == "bridged",
                    "updated_at": now_utc.isoformat(),
                })
                td["ai_concierge"] = ac_td
                db_call.transfer_details = td
                try:
                    flag_modified(db_call, "transfer_details")
                except Exception:
                    pass

            # Only push panel notification for non-bridged outcomes (or exec missed) so exec knows what happened
            if outcome != "bridged":
                t_key = "default" if tenant_id in ("tenant-default", "default", "") else tenant_id
                store_key = f"personal_ai_notes::{t_key}"
                row_s = await db.get(SystemSetting, store_key)
                items: List[Dict[str, Any]] = []
                if row_s and row_s.value:
                    try:
                        parsed = json.loads(row_s.value)
                        if isinstance(parsed, list):
                            items = parsed
                    except Exception:
                        items = []
                items = [x for x in items if x.get("call_id") != out_call_id]
                items.insert(0, {
                    "id": f"ai-concierge-{out_call_id}",
                    "call_id": out_call_id,
                    "tenant_id": tenant_id,
                    "target_extension": exec_ext,
                    "target_name": exec_name,
                    "caller_number": target_num,
                    "caller_name": target_name,
                    "summary": f"[AI Concierge • {lbl}] {note_text or summary_msg}",
                    "urgency": "normal",
                    "callback_preference": note_text[:120] if note_text else lbl,
                    "has_note": True,
                    "created_at": now_utc.isoformat(),
                    "created_at_tr": now_tr,
                })
                items = items[:300]
                if row_s:
                    row_s.value = json.dumps(items, ensure_ascii=False)
                else:
                    db.add(SystemSetting(key=store_key, value=json.dumps(items, ensure_ascii=False)))

            await db.commit()
    except Exception as db_e:
        print(f"[AI Concierge DB Update Warning]: {db_e}")

    # 2. Email / WhatsApp follow-up on non-bridged outcomes (if configured)
    if outcome != "bridged":
        from backend.services.personal_ai_secretary_service import normalize_ai_secretary_config
        ai_sec = normalize_ai_secretary_config(ctx.get("ai_secretary"))
        wa_sent = False
        wa_tgt = ai_sec["whatsapp_number"] or str(ctx.get("exec_gsm") or "").strip()
        if ai_sec["notify_whatsapp"] and wa_tgt:
            try:
                from backend.services.whatsapp_service import send_whatsapp_message
                wa_msg = (
                    f"📞 *AI Concierge Arama Raporu*\n"
                    f"👤 *Aranan:* {target_name} ({target_num})\n"
                    f"📌 *Sonuç:* {lbl}\n"
                    + (f"📝 *Not:* {note_text}\n" if note_text else "")
                    + f"🕒 *Saat:* {now_tr}"
                )
                r_wa = await send_whatsapp_message(to_phone=wa_tgt, text=wa_msg)
                wa_sent = isinstance(r_wa, dict) and r_wa.get("status") == "success"
            except Exception as e_wa:
                print(f"[AI Concierge WA Notify Warning]: {e_wa}")

        em_tgt = ai_sec["email_address"] or str(ctx.get("exec_email") or "").strip()
        if em_tgt and (ai_sec["notify_email"] or (ai_sec["notify_whatsapp"] and not wa_sent)):
            try:
                from backend.services.email_service import send_email_message
                await send_email_message(
                    to_email=em_tgt,
                    subject=f"AI Concierge Raporu — {target_name} ({lbl})",
                    body_text=f"AI Concierge Arama Sonucu\nAranan: {target_name} ({target_num})\nSonuç: {lbl}\nNot: {note_text or '-'}\nTarih: {now_tr}",
                    html_body=(
                        f"<div style='font-family:Inter,Arial,sans-serif;max-width:540px;padding:20px;background:#f8fafc;border-radius:14px;border:1px solid #e2e8f0;'>"
                        f"<h3 style='margin:0 0 8px;color:#0f172a;'>AI Concierge Arama Raporu</h3>"
                        f"<p style='margin:0 0 6px;font-size:13px;'><strong>Aranan:</strong> {_html.escape(target_name)} ({_html.escape(target_num)})</p>"
                        f"<p style='margin:0 0 6px;font-size:13px;'><strong>Sonuç:</strong> {_html.escape(lbl)}</p>"
                        + (f"<p style='margin:8px 0 0;padding:10px;background:#fff;border-radius:8px;border:1px solid #e2e8f0;font-size:13px;'>{_html.escape(note_text)}</p>" if note_text else "")
                        + f"<p style='margin:12px 0 0;font-size:11px;color:#64748b;'>{_html.escape(now_tr)}</p></div>"
                    ),
                )
            except Exception as e_em:
                print(f"[AI Concierge Email Notify Warning]: {e_em}")


async def launch_concierge_outbound_call(
    command_ctx: Dict[str, Any],
    target_number: str,
    target_name: str,
) -> Dict[str, Any]:
    """
    Validates outbound ACL, creates a real CDR Call row attributed to the executive,
    registers the outbound AudioSocket screening session, and originates the call via Asterisk AMI.
    """
    exec_ext = str(command_ctx.get("exec_ext") or "").strip()
    exec_name = str(command_ctx.get("exec_name") or f"Dahili {exec_ext}").strip()
    tenant_id = str(command_ctx.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    clean_num = clean_concierge_dial_number(target_number)
    if not clean_num:
        release_exec_concierge_lock(exec_ext=exec_ext)
        return {"ok": False, "reason": "invalid_number"}

    out_call_id = str(uuid.uuid4())
    is_internal = len(clean_num) <= 6
    out_ctx = {
        **command_ctx,
        "command_call_id": command_ctx.get("call_id") or "",
        "out_call_id": out_call_id,
        "target_number": clean_num,
        "target_name": str(target_name or clean_num).strip(),
        "is_internal": is_internal,
        "room_name": f"concierge_{out_call_id[:8]}",
    }

    # 1. Enforce executive's Outbound ACL for external numbers
    if not is_internal:
        try:
            from backend.main import _match_and_transform_outbound_number, settings_db
            t_inf = _match_and_transform_outbound_number(clean_num, caller_ext=exec_ext, users_list=settings_db.get("users", []))
            if t_inf.get("has_defined_patterns") and not t_inf.get("pattern_matched_allowed_rule"):
                release_exec_concierge_lock(exec_ext=exec_ext)
                await notify_executive_concierge_result(out_ctx, out_call_id, "acl_denied", "Dış arama kuralı bu numaraya izin vermiyor.")
                return {"ok": False, "reason": "acl_denied"}
        except Exception as acl_e:
            print(f"[AI Concierge ACL Check Info]: {acl_e}")

    # 2. Persist real Call row attributed to executive (`caller_number=exec_ext`) so ALL reports capture it!
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call
        async with AsyncSessionLocal() as db:
            db.add(Call(
                id=out_call_id,
                tenant_id=tenant_id,
                caller_number=exec_ext,
                callee_number=clean_num,
                status="in_progress",
                start_time=datetime.datetime.utcnow(),
                agent_name=f"AI Concierge → {exec_name} ({exec_ext})",
                hangup_source=f"ai_concierge:{exec_ext}:dialing",
                summary=f"[AI Concierge] {exec_name} adına {out_ctx['target_name']} ({clean_num}) aranıyor...",
                transfer_details={
                    "ai_concierge": {
                        "exec_ext": exec_ext,
                        "exec_name": exec_name,
                        "target_name": out_ctx["target_name"],
                        "target_number": clean_num,
                        "outcome": "dialing",
                        "bridged": False,
                        "command_call_id": out_ctx["command_call_id"],
                    }
                },
            ))
            await db.commit()
    except Exception as db_e:
        print(f"[AI Concierge CDR Create Warning]: {db_e}")

    # 3. Transfer executive's concurrency lock from command call -> outbound call & register screening session
    transfer_exec_concierge_lock(exec_ext, out_ctx["command_call_id"], out_call_id, out_ctx["target_name"])
    register_concierge_outbound_session(out_call_id, out_ctx)

    # 4. Originate via Asterisk AMI (uses executive's CallerID & multi-trunk failover context)
    try:
        from backend.services.ami_manager import get_ami_manager
        ami = await get_ami_manager()
        if not ami:
            await notify_executive_concierge_result(out_ctx, out_call_id, "failed", "Asterisk AMI bağlantısı yok.")
            return {"ok": False, "reason": "ami_offline"}

        dial_channel = (
            f"Local/{clean_num}@ai_concierge_dial_internal/n"
            if is_internal
            else f"Local/{clean_num}@ai_concierge_dial_out/n"
        )
        caller_cid = f"{exec_name} <{exec_ext}>"
        var_str = f"__CALL_UUID={out_call_id},__CONCIERGE_EXEC={exec_ext},__CONCIERGE_TGT={clean_num}"
        resp = await ami.send_action({
            "Action": "Originate",
            "Channel": dial_channel,
            "Context": "ai_concierge_ai_screen",
            "Exten": "s",
            "Priority": "1",
            "CallerID": caller_cid,
            "Variable": var_str,
            "Timeout": "35000",
            "Async": "true",
        })
        print(f"[AI Concierge Originate] Exec={exec_ext} -> Target={clean_num} ({out_ctx['target_name']}), Call={out_call_id}, Resp={resp}")
        return {"ok": True, "call_id": out_call_id}
    except Exception as orig_err:
        print(f"[AI Concierge Originate Error]: {orig_err}")
        await notify_executive_concierge_result(out_ctx, out_call_id, "failed", str(orig_err)[:120])
        return {"ok": False, "reason": str(orig_err)}


async def bridge_concierge_callee_to_executive(out_call_id: str, ctx: Dict[str, Any]) -> bool:
    """
    Moves the callee's live channel into a dedicated ConfBridge room (with hold music),
    then originates a ring to the executive with a short Turkish TTS whisper before joining them together.
    """
    exec_ext = str(ctx.get("exec_ext") or "").strip()
    exec_name = str(ctx.get("exec_name") or f"Dahili {exec_ext}").strip()
    target_name = str(ctx.get("target_name") or ctx.get("target_number") or "Arayan").strip()
    target_num = str(ctx.get("target_number") or "").strip()
    room_name = str(ctx.get("room_name") or f"concierge_{out_call_id[:8]}").strip()
    voice_profile = ctx.get("voice_profile") if isinstance(ctx.get("voice_profile"), dict) else {}

    try:
        from backend.services.ami_manager import (
            get_ami_manager,
            active_channels,
            call_id_to_asterisk_id,
        )
        ami = await get_ami_manager()
        if not ami:
            return False

        callee_ch = str(ctx.get("callee_channel") or "").strip() or None
        if not callee_ch:
            ast_id = call_id_to_asterisk_id.get(out_call_id, out_call_id)
            callee_ch = active_channels.get(ast_id) or active_channels.get(out_call_id)
            if isinstance(callee_ch, dict):
                callee_ch = callee_ch.get("channel")

        # Fallback: find channel via CoreShowChannels if not in active_channels map
        if not callee_ch:
            try:
                import subprocess
                out_chs = subprocess.check_output(
                    ["asterisk", "-rx", "core show channels concise"],
                    text=True,
                    timeout=2.0,
                )
                for line in out_chs.splitlines():
                    if out_call_id in line or (target_num and target_num[-7:] in line and "ai_concierge" in line):
                        callee_ch = line.split("!", 1)[0].strip()
                        if callee_ch:
                            break
            except Exception:
                pass

        if not callee_ch:
            print(f"[AI Concierge Bridge Error] Callee channel not found for Call={out_call_id}")
            release_exec_concierge_lock(exec_ext=exec_ext, call_id=out_call_id)
            return False

        # Guard #2: If executive is currently on another active call, do NOT interrupt/double-ring!
        # Politely inform the callee and leave a report for the executive.
        if await asyncio.to_thread(is_executive_physically_busy, exec_ext, callee_ch):
            print(f"[AI Concierge Exec Busy Guard] Executive {exec_ext} is currently in another call -> politely informing callee ({target_name})")
            busy_stem = await asyncio.to_thread(
                _ensure_concierge_tts_wav,
                f"Kusura bakmayın, {exec_name} şu an başka bir görüşmede. Kısa süre içinde sizi geri arayacaktır. İyi günler.",
                "ai_concierge_exec_busy",
                voice_profile,
            )
            await ami.send_action({
                "Action": "Setvar",
                "Channel": callee_ch,
                "Variable": "CONCIERGE_MISS_AUDIO",
                "Value": busy_stem,
            })
            await ami.send_action({
                "Action": "Redirect",
                "Channel": callee_ch,
                "Context": "ai_concierge_exec_missed",
                "Exten": "s",
                "Priority": "1",
            })
            await notify_executive_concierge_result(
                ctx,
                out_call_id,
                "exec_busy",
                f"{target_name} müsaitti ancak başka bir görüşmede olduğunuz için bağlantı kurulmadı; kısa süre içinde geri dönüş yapacağınız bilgisi iletildi.",
            )
            return False

        # Generate whisper wav for executive ("{target_name} hatta, bağlıyorum")
        whisper_stem = await asyncio.to_thread(
            _ensure_concierge_tts_wav,
            f"{target_name} hatta, bağlıyorum.",
            "ai_concierge_whisper",
            voice_profile,
        )
        miss_stem = await asyncio.to_thread(
            _ensure_concierge_tts_wav,
            "Şu an bağlantı kuramadım, size tekrar dönüş yapılacaktır. İyi günler.",
            "ai_concierge_exec_miss",
            voice_profile,
        )

        # 1. Redirect callee into ConfBridge waiting room (plays hold music while executive rings)
        await ami.send_action({
            "Action": "Setvar",
            "Channel": callee_ch,
            "Variable": "CONCIERGE_ROOM",
            "Value": room_name,
        })
        await ami.send_action({
            "Action": "Redirect",
            "Channel": callee_ch,
            "Context": "ai_concierge_callee_hold",
            "Exten": "s",
            "Priority": "1",
        })

        # 2. Originate ring to Executive's active devices, play whisper on Answer, and enter same ConfBridge
        exec_vars = (
            f"__CALL_UUID={out_call_id},"
            f"CONCIERGE_ROOM={room_name},"
            f"CONCIERGE_WHISPER={whisper_stem},"
            f"CONCIERGE_EXEC={exec_ext}"
        )
        await ami.send_action({
            "Action": "Originate",
            "Channel": f"Local/{exec_ext}@ai_concierge_exec_ring/n",
            "Context": "ai_concierge_exec_join",
            "Exten": "s",
            "Priority": "1",
            "CallerID": f"{target_name} <{target_num}>",
            "Variable": exec_vars,
            "Timeout": "22000",
            "Async": "true",
        })

        # Mark CDR answered & bridged (will downgrade to exec_no_answer if exec fails to join within 24s)
        try:
            from backend.database.config import AsyncSessionLocal
            from backend.database.models import Call
            async with AsyncSessionLocal() as db:
                db_call = await db.get(Call, out_call_id)
                if db_call and not db_call.answered_at:
                    db_call.answered_at = datetime.datetime.utcnow()
                    await db.commit()
        except Exception:
            pass

        await notify_executive_concierge_result(ctx, out_call_id, "bridged", f"{target_name} ile bağlantı sağlandı.")

        # 3. Safety watchdog: if executive didn't join ConfBridge within 24s, release callee politely!
        async def _watch_exec_join():
            await asyncio.sleep(24.0)
            try:
                import subprocess
                res_cb = subprocess.check_output(
                    ["asterisk", "-rx", f"confbridge list {room_name}"],
                    text=True,
                    timeout=2.0,
                )
                lines = [ln for ln in res_cb.splitlines() if ln.strip() and not ln.lower().startswith(("channel", "=", "no conference"))]
                if len(lines) == 1:
                    lonely_ch = lines[0].split()[0].strip()
                    if lonely_ch:
                        print(f"[AI Concierge Watchdog] Executive {exec_ext} did not answer within 24s -> releasing {lonely_ch}")
                        _ami_w = await get_ami_manager()
                        if _ami_w:
                            await _ami_w.send_action({
                                "Action": "Setvar",
                                "Channel": lonely_ch,
                                "Variable": "CONCIERGE_MISS_AUDIO",
                                "Value": miss_stem,
                            })
                            await _ami_w.send_action({
                                "Action": "Redirect",
                                "Channel": lonely_ch,
                                "Context": "ai_concierge_exec_missed",
                                "Exten": "s",
                                "Priority": "1",
                            })
                        await notify_executive_concierge_result(
                            ctx, out_call_id, "exec_no_answer",
                            f"{target_name} müsaitti ancak telefonunuz açılmadığı için bağlantı kurulamadı.",
                        )
            except Exception:
                pass

        asyncio.create_task(_watch_exec_join())
        return True
    except Exception as br_err:
        print(f"[AI Concierge Bridge Exception]: {br_err}")
        return False
