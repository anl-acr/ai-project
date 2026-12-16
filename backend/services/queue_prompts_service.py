"""
Nornia PBX — Multi-Language ACD Queue Prompt Pack Synthesizer.

Ensures that Asterisk Queue() built-in announcements (position, hold time, thank you,
and spoken numbers 0..60) are spoken in the queue's configured language (default: Turkish `tr`)
instead of falling back to Asterisk's default English (`en`) sound pack.

Writes 8 kHz mono 16-bit PCM WAV files to:
  1. `/var/spool/asterisk/monitor/queue_lang/{lang}/queue-*.wav` (referenced directly by `queues_custom.conf`)
  2. `/usr/share/asterisk/sounds/{lang}/queue-*.wav` and `.../digits/{n}.wav` (used by `CHANNEL(language)` + `SayNumber`)
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import tempfile
from typing import Dict, List, Tuple

QUEUE_LANG_MONITOR_ROOT = "/var/spool/asterisk/monitor/queue_lang"
ASTERISK_SOUNDS_ROOT = "/usr/share/asterisk/sounds"
PROMPT_PACK_VERSION = "v2"
EDGE_TTS_SPEECH_RATE = "+15%"
GTTS_ATEMPO_FACTOR = "1.22"

SUPPORTED_QUEUE_LANGUAGES: Dict[str, Dict[str, str]] = {
    "tr": {
        "label": "Türkçe",
        "edge_voice": "tr-TR-EmelNeural",
        "gtts_lang": "tr",
    },
    "en": {
        "label": "İngilizce (English)",
        "edge_voice": "en-US-AriaNeural",
        "gtts_lang": "en",
    },
    "de": {
        "label": "Almanca (Deutsch)",
        "edge_voice": "de-DE-KatjaNeural",
        "gtts_lang": "de",
    },
    "fr": {
        "label": "Fransızca (Français)",
        "edge_voice": "fr-FR-DeniseNeural",
        "gtts_lang": "fr",
    },
    "ar": {
        "label": "Arapça (العربية)",
        "edge_voice": "ar-SA-ZariyahNeural",
        "gtts_lang": "ar",
    },
    "ru": {
        "label": "Rusça (Русский)",
        "edge_voice": "ru-RU-SvetlanaNeural",
        "gtts_lang": "ru",
    },
}

QUEUE_PROMPT_TEXTS: Dict[str, Dict[str, str]] = {
    "tr": {
        "queue-youarenext": "İlk sıradasınız, çağrınız en kısa sürede yanıtlanacaktır.",
        "queue-thereare": "Önünüzde",
        "queue-callswaiting": "çağrı beklemektedir.",
        "queue-holdtime": "Tahmini bekleme süreniz",
        "queue-minutes": "dakika",
        "queue-seconds": "saniyedir.",
        "queue-less-than": "yaklaşık",
        "queue-thankyou": "Beklediğiniz için teşekkürler.",
    },
    "en": {
        "queue-youarenext": "You are currently first in line. Your call will be answered shortly.",
        "queue-thereare": "There are currently",
        "queue-callswaiting": "calls waiting ahead of you.",
        "queue-holdtime": "Your estimated wait time is",
        "queue-minutes": "minutes",
        "queue-seconds": "seconds.",
        "queue-less-than": "less than",
        "queue-thankyou": "Thank you for your patience.",
    },
    "de": {
        "queue-youarenext": "Sie sind als Nächster an der Reihe. Ihr Anruf wird in Kürze entgegengenommen.",
        "queue-thereare": "Derzeit warten vor Ihnen",
        "queue-callswaiting": "Anrufe.",
        "queue-holdtime": "Ihre voraussichtliche Wartezeit beträgt",
        "queue-minutes": "Minuten",
        "queue-seconds": "Sekunden.",
        "queue-less-than": "weniger als",
        "queue-thankyou": "Vielen Dank für Ihre Geduld.",
    },
    "fr": {
        "queue-youarenext": "Vous êtes actuellement premier dans la file d'attente. Votre appel sera pris sous peu.",
        "queue-thereare": "Il y a actuellement",
        "queue-callswaiting": "appels en attente avant vous.",
        "queue-holdtime": "Votre temps d'attente estimé est de",
        "queue-minutes": "minutes",
        "queue-seconds": "secondes.",
        "queue-less-than": "moins de",
        "queue-thankyou": "Merci de votre patience.",
    },
    "ar": {
        "queue-youarenext": "أنت الآن الأول في قائمة الانتظار. سيتم الرد على مكالمتك قريباً.",
        "queue-thereare": "يوجد حالياً",
        "queue-callswaiting": "مكالمات في الانتظار قبلك.",
        "queue-holdtime": "وقت الانتظار المتوقع هو",
        "queue-minutes": "دقائق",
        "queue-seconds": "ثوانٍ.",
        "queue-less-than": "أقل من",
        "queue-thankyou": "شكراً لانتظاركم.",
    },
    "ru": {
        "queue-youarenext": "Вы первый в очереди. Оператор ответит вам в ближайшее время.",
        "queue-thereare": "Перед вами в очереди",
        "queue-callswaiting": "вызовов.",
        "queue-holdtime": "Ориентировочное время ожидания",
        "queue-minutes": "минут",
        "queue-seconds": "секунд.",
        "queue-less-than": "менее",
        "queue-thankyou": "Благодарим вас за ожидание.",
    },
}

DIGIT_NUMBERS_TO_SYNTH: List[int] = list(range(0, 21)) + [30, 40, 50, 60]

DIGIT_WORDS: Dict[str, Dict[int, str]] = {
    "tr": {
        0: "sıfır", 1: "bir", 2: "iki", 3: "üç", 4: "dört", 5: "beş",
        6: "altı", 7: "yedi", 8: "sekiz", 9: "dokuz", 10: "on",
        11: "on bir", 12: "on iki", 13: "on üç", 14: "on dört", 15: "on beş",
        16: "on altı", 17: "on yedi", 18: "on sekiz", 19: "on dokuz", 20: "yirmi",
        30: "otuz", 40: "kırk", 50: "elli", 60: "altmış",
    },
    "en": {n: str(n) for n in DIGIT_NUMBERS_TO_SYNTH},
    "de": {n: str(n) for n in DIGIT_NUMBERS_TO_SYNTH},
    "fr": {n: str(n) for n in DIGIT_NUMBERS_TO_SYNTH},
    "ar": {n: str(n) for n in DIGIT_NUMBERS_TO_SYNTH},
    "ru": {n: str(n) for n in DIGIT_NUMBERS_TO_SYNTH},
}

_SYNTH_IN_FLIGHT: set = set()


def normalize_queue_language(raw_lang: str | None) -> str:
    code = str(raw_lang or "tr").strip().lower()[:5]
    if "-" in code:
        code = code.split("-", 1)[0]
    if "_" in code:
        code = code.split("_", 1)[0]
    return code if code in SUPPORTED_QUEUE_LANGUAGES else "tr"


def get_queue_prompt_base_dir(lang: str = "tr") -> str:
    norm = normalize_queue_language(lang)
    return os.path.join(QUEUE_LANG_MONITOR_ROOT, norm)


def get_queue_prompt_conf_lines(lang: str = "tr") -> str:
    """
    Returns Asterisk `queues_custom.conf` sound override directives pointing to
    `/var/spool/asterisk/monitor/queue_lang/{lang}/queue-*` when available,
    so Asterisk always speaks queue announcements in the selected language.
    """
    norm = normalize_queue_language(lang)
    base_dir = get_queue_prompt_base_dir(norm)
    keys = [
        "queue-youarenext",
        "queue-thereare",
        "queue-callswaiting",
        "queue-holdtime",
        "queue-minutes",
        "queue-seconds",
        "queue-less-than",
        "queue-thankyou",
    ]
    lines: List[str] = []
    for k in keys:
        wav_path = os.path.join(base_dir, f"{k}.wav")
        if os.path.isfile(wav_path):
            lines.append(f"{k}={os.path.join(base_dir, k)}\n")
    return "".join(lines)


async def _synthesize_text_to_asterisk_wav(text: str, lang: str, target_wav_path: str) -> bool:
    """
    Synthesizes `text` using edge-tts (at brisk call-center speech rate, with gTTS fallback)
    and converts to 8 kHz mono 16-bit PCM WAV with leading/trailing silence trimmed.
    """
    meta = SUPPORTED_QUEUE_LANGUAGES.get(lang) or SUPPORTED_QUEUE_LANGUAGES["tr"]
    edge_voice = meta["edge_voice"]
    gtts_lang = meta["gtts_lang"]

    mp3_bytes = b""
    used_gtts = False
    try:
        import edge_tts  # type: ignore

        comm = edge_tts.Communicate(text, edge_voice, rate=EDGE_TTS_SPEECH_RATE)
        chunks: List[bytes] = []
        async for ch in comm.stream():
            if ch.get("type") == "audio" and ch.get("data"):
                chunks.append(ch["data"])
        mp3_bytes = b"".join(chunks)
    except Exception:
        mp3_bytes = b""

    if not mp3_bytes:
        try:
            from gtts import gTTS  # type: ignore
            import io

            def _gen_gtts() -> bytes:
                b_io = io.BytesIO()
                gTTS(text=text, lang=gtts_lang).write_to_fp(b_io)
                return b_io.getvalue()

            mp3_bytes = await asyncio.to_thread(_gen_gtts)
            used_gtts = bool(mp3_bytes)
        except Exception:
            mp3_bytes = b""

    if not mp3_bytes:
        return False

    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        return False

    os.makedirs(os.path.dirname(target_wav_path), exist_ok=True)
    tmp_mp3 = ""
    tmp_wav = f"{target_wav_path}.tmp.wav"
    try:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
            tf.write(mp3_bytes)
            tmp_mp3 = tf.name

        af_filters: List[str] = []
        if used_gtts:
            af_filters.append(f"atempo={GTTS_ATEMPO_FACTOR}")
        af_filters.append(
            "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,"
            "areverse,"
            "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,"
            "areverse"
        )
        af_chain = ",".join(af_filters)

        proc = await asyncio.to_thread(
            subprocess.run,
            [
                ffmpeg_bin, "-y", "-loglevel", "error",
                "-i", tmp_mp3,
                "-af", af_chain,
                "-acodec", "pcm_s16le", "-ar", "8000", "-ac", "1",
                tmp_wav,
            ],
            capture_output=True,
            timeout=15,
        )
        # Fallback without audio filters if silence trim produced an empty clip or failed
        if proc.returncode != 0 or not os.path.isfile(tmp_wav) or os.path.getsize(tmp_wav) <= 256:
            fallback_cmd = [
                ffmpeg_bin, "-y", "-loglevel", "error",
                "-i", tmp_mp3,
            ]
            if used_gtts:
                fallback_cmd += ["-af", f"atempo={GTTS_ATEMPO_FACTOR}"]
            fallback_cmd += ["-acodec", "pcm_s16le", "-ar", "8000", "-ac", "1", tmp_wav]
            proc = await asyncio.to_thread(
                subprocess.run,
                fallback_cmd,
                capture_output=True,
                timeout=15,
            )
        if proc.returncode == 0 and os.path.isfile(tmp_wav) and os.path.getsize(tmp_wav) > 256:
            os.replace(tmp_wav, target_wav_path)
            try:
                os.chmod(target_wav_path, 0o644)
            except Exception:
                pass
            return True
    except Exception as e_conv:
        print(f"[QueuePrompts] WAV convert error ({target_wav_path}): {e_conv}")
    finally:
        for p_rm in (tmp_mp3, tmp_wav):
            if p_rm and os.path.exists(p_rm):
                try:
                    os.remove(p_rm)
                except Exception:
                    pass
    return False


async def ensure_queue_language_prompts(lang: str = "tr", force: bool = False) -> Tuple[bool, int]:
    """
    Ensures all Asterisk queue announcement & digit WAV files exist for `lang`
    matching `PROMPT_PACK_VERSION`. Automatically regenerates stale/slower packs.
    Returns `(any_created, total_ready_count)`.
    """
    norm = normalize_queue_language(lang)
    if norm in _SYNTH_IN_FLIGHT:
        return False, 0

    monitor_dir = get_queue_prompt_base_dir(norm)
    ast_lang_dir = os.path.join(ASTERISK_SOUNDS_ROOT, norm)
    ast_digits_dir = os.path.join(ast_lang_dir, "digits")
    version_marker = os.path.join(monitor_dir, ".pack_version")

    prompts = QUEUE_PROMPT_TEXTS.get(norm) or QUEUE_PROMPT_TEXTS["tr"]
    digits_map = DIGIT_WORDS.get(norm) or DIGIT_WORDS["tr"]

    cur_ver = ""
    if os.path.isfile(version_marker):
        try:
            with open(version_marker, "r", encoding="utf-8") as vf:
                cur_ver = vf.read().strip()
        except Exception:
            cur_ver = ""
    needs_upgrade = force or (cur_ver != PROMPT_PACK_VERSION)

    # Fast check: if pack version matches and all queue prompts & digits already exist, return immediately
    all_exist = not needs_upgrade
    if all_exist:
        for k in prompts.keys():
            if not os.path.isfile(os.path.join(monitor_dir, f"{k}.wav")):
                all_exist = False
                break
    if all_exist and os.path.isdir(ASTERISK_SOUNDS_ROOT):
        for n in DIGIT_NUMBERS_TO_SYNTH:
            if not os.path.isfile(os.path.join(ast_digits_dir, f"{n}.wav")):
                all_exist = False
                break
    if all_exist:
        return False, len(prompts) + len(DIGIT_NUMBERS_TO_SYNTH)

    _SYNTH_IN_FLIGHT.add(norm)
    created_cnt = 0
    ready_cnt = 0
    try:
        try:
            os.makedirs(monitor_dir, exist_ok=True)
            os.chmod(monitor_dir, 0o755)
        except Exception:
            return False, 0

        can_write_ast = False
        if os.path.isdir(ASTERISK_SOUNDS_ROOT):
            try:
                os.makedirs(ast_digits_dir, exist_ok=True)
                can_write_ast = True
            except Exception:
                can_write_ast = False

        # 1. Queue phrases
        for k, text in prompts.items():
            mon_wav = os.path.join(monitor_dir, f"{k}.wav")
            if needs_upgrade or not os.path.isfile(mon_wav) or os.path.getsize(mon_wav) < 256:
                ok = await _synthesize_text_to_asterisk_wav(text, norm, mon_wav)
                if ok:
                    created_cnt += 1
                    ready_cnt += 1
            else:
                ready_cnt += 1
            if can_write_ast and os.path.isfile(mon_wav):
                ast_wav = os.path.join(ast_lang_dir, f"{k}.wav")
                if needs_upgrade or not os.path.isfile(ast_wav):
                    try:
                        shutil.copy2(mon_wav, ast_wav)
                        os.chmod(ast_wav, 0o644)
                    except Exception:
                        pass

        # 2. Spoken digits (0..20, 30..60) for Asterisk SayNumber() in queue position / hold time
        if can_write_ast:
            for n, word in digits_map.items():
                d_wav = os.path.join(ast_digits_dir, f"{n}.wav")
                if needs_upgrade or not os.path.isfile(d_wav) or os.path.getsize(d_wav) < 256:
                    ok = await _synthesize_text_to_asterisk_wav(word, norm, d_wav)
                    if ok:
                        created_cnt += 1
                        ready_cnt += 1
                else:
                    ready_cnt += 1

        if ready_cnt >= len(prompts):
            try:
                with open(version_marker, "w", encoding="utf-8") as vf:
                    vf.write(PROMPT_PACK_VERSION)
                os.chmod(version_marker, 0o644)
            except Exception:
                pass

        if created_cnt > 0:
            print(f"[QueuePrompts] '{norm}' dili ({PROMPT_PACK_VERSION}) için {created_cnt} adet akıcı kuyruk/rakam anonsu hazırlandı ({monitor_dir}).")
        return created_cnt > 0, ready_cnt
    finally:
        _SYNTH_IN_FLIGHT.discard(norm)
