import asyncio
import datetime
import os
import re
import shutil
import subprocess
import time
from typing import Any, Dict, List, Optional

from sqlalchemy import select, desc

from backend.database.config import AsyncSessionLocal
from backend.database.models import (
    EmergencyAlertProfile,
    EmergencyAlertRun,
    EmergencyAlertAttempt,
)

# In-memory live coordinator registry: run_id -> {"task": Task, "wakeup": Event, "stop": bool}
_active_run_registry: Dict[int, Dict[str, Any]] = {}
# Per-profile lock to prevent race-condition double triggers within the same millisecond
_profile_trigger_locks: Dict[int, asyncio.Lock] = {}


class EmergencyAlertDuplicateTriggerError(ValueError):
    def __init__(self, message: str, reason: str = "already_running", active_run_id: Optional[int] = None, remaining_sec: int = 0):
        super().__init__(message)
        self.reason = reason
        self.active_run_id = active_run_id
        self.remaining_sec = remaining_sec

ASTERISK_MONITOR_DIR = "/var/spool/asterisk/monitor"
BASE_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_ROOT_DIR = os.path.dirname(BASE_BACKEND_DIR)
UPLOADS_ANNOUNCEMENTS_DIR = os.path.join(PROJECT_ROOT_DIR, "uploads", "announcements")
ANNOUNCEMENTS_DIR = os.path.join(BASE_BACKEND_DIR, "data", "announcements")

DEFAULT_DTMF_OPTIONS = {
    "1": "Onaylıyorum / Yoldayım",
    "2": "Müsait Değilim",
    "3": "Acil Destek Gerekiyor",
}

_run_external_refs: Dict[int, str] = {}


def _schedule_ea_webhook(tenant_id: str, event_name: str, payload_data: Dict[str, Any]) -> None:
    """Fire-and-forget HMAC-SHA256 signed webhook dispatch for emergency alert lifecycle events."""
    try:
        async def _send():
            try:
                from backend.main import settings_db
                from backend.services.external_api_service import dispatch_external_api_webhook_event
                await dispatch_external_api_webhook_event(
                    settings_db=settings_db,
                    event_name=event_name,
                    payload_data=payload_data,
                    tenant_id=tenant_id or "tenant-default",
                )
            except Exception as err:
                print(f"[EmergencyAlert Webhook Warning] {event_name}: {err}")

        asyncio.create_task(_send())
    except Exception:
        pass


def _to_iso_tr(dt: Optional[datetime.datetime]) -> str:
    if not dt:
        return ""
    return (dt + datetime.timedelta(hours=3)).strftime("%Y-%m-%d %H:%M:%S")


def normalize_phone_number(raw: Any) -> str:
    s = re.sub(r"[^\d+]", "", str(raw or "").strip())
    if s.startswith("+90") and len(s) == 13:
        return "0" + s[3:]
    if s.startswith("90") and len(s) == 12:
        return "0" + s[2:]
    if len(s) == 10 and s.startswith("5"):
        return "0" + s
    return s.lstrip("+")


def normalize_emergency_profile_dict(obj: Any) -> Dict[str, Any]:
    if isinstance(obj, dict):
        d = dict(obj)
    else:
        d = {c.name: getattr(obj, c.name) for c in EmergencyAlertProfile.__table__.columns}
    raw_targets = d.get("targets") if isinstance(d.get("targets"), list) else []
    clean_targets = []
    seen_nums = set()
    for t in raw_targets:
        if not isinstance(t, dict):
            continue
        t_type = str(t.get("type") or "gsm").strip().lower()
        if t_type not in ("internal", "gsm"):
            t_type = "gsm"
        num_raw = str(t.get("number") or "").strip()
        num_clean = re.sub(r"[^\d]", "", num_raw) if t_type == "internal" else normalize_phone_number(num_raw)
        if not num_clean:
            continue
        dedup_k = f"{t_type}:{num_clean}"
        if dedup_k in seen_nums:
            continue
        seen_nums.add(dedup_k)
        clean_targets.append({
            "type": t_type,
            "number": num_clean,
            "name": str(t.get("name") or num_clean).strip() or num_clean,
            "contact_id": t.get("contact_id"),
        })

    raw_dtmf = d.get("dtmf_options") if isinstance(d.get("dtmf_options"), dict) else {}
    clean_dtmf = {}
    for k, v in raw_dtmf.items():
        ks = str(k or "").strip()
        if ks in ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#"):
            clean_dtmf[ks] = str(v or f"Tuş {ks}").strip() or f"Tuş {ks}"

    raw_actions = d.get("dtmf_actions") if isinstance(d.get("dtmf_actions"), dict) else {}
    clean_actions: Dict[str, Dict[str, str]] = {}
    for k, act in raw_actions.items():
        ks = str(k or "").strip()
        if ks not in ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#"):
            continue
        if not isinstance(act, dict):
            continue
        c_type = str(act.get("confirm_type") or "none").strip().lower()
        if c_type not in ("none", "recorded", "tts"):
            c_type = "none"
        a_type = str(act.get("action_type") or "hangup").strip().lower()
        if a_type not in ("hangup", "extension", "queue", "ring_group"):
            a_type = "hangup"
        clean_actions[ks] = {
            "confirm_type": c_type,
            "confirm_file": str(act.get("confirm_file") or "").strip(),
            "confirm_text": str(act.get("confirm_text") or "").strip(),
            "action_type": a_type,
            "action_target": re.sub(r"[^\d]", "", str(act.get("action_target") or "").strip()),
        }

    trig_ann_type = str(d.get("trigger_announcement_type") or "none").strip().lower()
    if trig_ann_type not in ("none", "recorded", "tts"):
        trig_ann_type = "none"

    raw_allowed = d.get("allowed_callers") if isinstance(d.get("allowed_callers"), list) else []
    clean_allowed = []
    seen_allowed = set()
    for ac in raw_allowed:
        if isinstance(ac, str):
            ac_num_raw = ac.strip()
            ac_digits = re.sub(r"[^\d]", "", ac_num_raw)
            ac_type = "internal" if (ac_digits and len(ac_digits) <= 6 and not ac_digits.startswith("0")) else "external"
            ac_num = ac_digits if ac_type == "internal" else normalize_phone_number(ac_num_raw)
            ac_name = ac_num
            ac_cid = None
        elif isinstance(ac, dict):
            ac_type = str(ac.get("type") or "external").strip().lower()
            if ac_type not in ("internal", "external"):
                ac_type = "external"
            ac_num_raw = str(ac.get("number") or "").strip()
            ac_num = re.sub(r"[^\d]", "", ac_num_raw) if ac_type == "internal" else normalize_phone_number(ac_num_raw)
            ac_name = str(ac.get("name") or ac_num).strip() or ac_num
            ac_cid = ac.get("contact_id")
        else:
            continue
        if not ac_num:
            continue
        ac_k = f"{ac_type}:{ac_num}"
        if ac_k in seen_allowed:
            continue
        seen_allowed.add(ac_k)
        clean_allowed.append({
            "type": ac_type,
            "number": ac_num,
            "name": ac_name,
            "contact_id": ac_cid,
        })

    return {
        "id": d.get("id"),
        "tenant_id": str(d.get("tenant_id") or "tenant-default").strip() or "tenant-default",
        "extension": re.sub(r"[^\d]", "", str(d.get("extension") or "").strip()),
        "name": str(d.get("name") or "").strip(),
        "description": str(d.get("description") or "").strip(),
        "announcement_type": "tts" if str(d.get("announcement_type") or "").strip().lower() == "tts" else "recorded",
        "announcement_file": str(d.get("announcement_file") or "").strip(),
        "tts_text": str(d.get("tts_text") or "").strip(),
        "trigger_announcement_type": trig_ann_type,
        "trigger_announcement_file": str(d.get("trigger_announcement_file") or "").strip(),
        "trigger_tts_text": str(d.get("trigger_tts_text") or "").strip(),
        "targets": clean_targets,
        "dtmf_enabled": bool(d.get("dtmf_enabled", True)),
        "dtmf_options": clean_dtmf or dict(DEFAULT_DTMF_OPTIONS),
        "dtmf_actions": clean_actions,
        "dtmf_timeout_sec": max(3, min(30, int(d.get("dtmf_timeout_sec") or 8))),
        "announcement_repeat": max(1, min(5, int(d.get("announcement_repeat") or 2))),
        "ring_timeout_sec": max(10, min(90, int(d.get("ring_timeout_sec") or 30))),
        "max_retries": max(0, min(10, int(d.get("max_retries") if d.get("max_retries") is not None else 3))),
        "retry_interval_sec": max(10, min(600, int(d.get("retry_interval_sec") or 45))),
        "retry_on_no_dtmf": bool(d.get("retry_on_no_dtmf", False)),
        "pin_enabled": bool(d.get("pin_enabled", False)),
        "pin_code": re.sub(r"[^\d]", "", str(d.get("pin_code") or "").strip())[:10],
        "allowed_callers_enabled": bool(d.get("allowed_callers_enabled", False)),
        "allowed_callers": clean_allowed,
        "double_trigger_guard_enabled": True if d.get("double_trigger_guard_enabled") is None else bool(d.get("double_trigger_guard_enabled")),
        "cooldown_sec": max(0, min(3600, int(d.get("cooldown_sec") if d.get("cooldown_sec") is not None else 60))),
        "concurrency_limit_enabled": bool(d.get("concurrency_limit_enabled", False)),
        "max_concurrent_calls": max(1, min(100, int(d.get("max_concurrent_calls") or 10))),
        "outbound_trunk_id": str(d.get("outbound_trunk_id") or "auto").strip() or "auto",
        "is_active": d.get("is_active") is not False,
        "created_at": _to_iso_tr(d.get("created_at")) if isinstance(d.get("created_at"), datetime.datetime) else str(d.get("created_at") or ""),
        "updated_at": _to_iso_tr(d.get("updated_at")) if isinstance(d.get("updated_at"), datetime.datetime) else str(d.get("updated_at") or ""),
    }


def is_caller_authorized_for_profile(profile: Dict[str, Any], caller_number: Any) -> bool:
    """
    Validates whether `caller_number` is authorized to trigger an EmergencyAlertProfile.
    - When `allowed_callers_enabled` is False, every caller is permitted.
    - When True, matches internal extensions exactly and external/GSM numbers flexibly
      (exact digits, TR normalized, or last-10-digits match to handle +90/90/0 prefixes).
    """
    if not isinstance(profile, dict):
        return True
    if not bool(profile.get("allowed_callers_enabled", False)):
        return True

    allowed_list = profile.get("allowed_callers") if isinstance(profile.get("allowed_callers"), list) else []
    if not allowed_list:
        return False

    caller_raw = str(caller_number or "").strip()
    caller_digits = re.sub(r"[^\d]", "", caller_raw)
    if not caller_digits:
        return False
    caller_norm = normalize_phone_number(caller_digits)
    caller_last10 = caller_digits[-10:] if len(caller_digits) >= 10 else ""

    for item in allowed_list:
        if isinstance(item, str):
            e_raw = item.strip()
            e_digits = re.sub(r"[^\d]", "", e_raw)
            e_type = "internal" if (e_digits and len(e_digits) <= 6 and not e_digits.startswith("0")) else "external"
        elif isinstance(item, dict):
            e_raw = str(item.get("number") or "").strip()
            e_digits = re.sub(r"[^\d]", "", e_raw)
            e_type = str(item.get("type") or "external").strip().lower()
        else:
            continue

        if not e_digits:
            continue

        if e_type == "internal" or (len(e_digits) <= 6 and not e_digits.startswith("0")):
            if caller_digits == e_digits:
                return True
        else:
            if caller_digits == e_digits:
                return True
            e_norm = normalize_phone_number(e_digits)
            if caller_norm and e_norm and caller_norm == e_norm:
                return True
            if len(e_digits) >= 10 and caller_last10 and e_digits[-10:] == caller_last10:
                return True

    return False


def _convert_to_asterisk_wav(src_path: str, dst_wav_path: str) -> bool:
    """Converts any audio file (mp3/wav/ogg) to Asterisk-native 8kHz mono 16-bit PCM WAV."""
    try:
        os.makedirs(os.path.dirname(dst_wav_path), exist_ok=True)
        ffmpeg_bin = shutil.which("ffmpeg")
        if ffmpeg_bin:
            res = subprocess.run(
                [ffmpeg_bin, "-y", "-i", src_path, "-ar", "8000", "-ac", "1", "-acodec", "pcm_s16le", dst_wav_path],
                capture_output=True,
                timeout=15.0,
                check=False,
            )
            if res.returncode == 0 and os.path.isfile(dst_wav_path):
                try:
                    os.chmod(dst_wav_path, 0o644)
                except Exception:
                    pass
                return True
        sox_bin = shutil.which("sox")
        if sox_bin:
            res = subprocess.run(
                [sox_bin, src_path, "-r", "8000", "-c", "1", "-b", "16", dst_wav_path],
                capture_output=True,
                timeout=15.0,
                check=False,
            )
            if res.returncode == 0 and os.path.isfile(dst_wav_path):
                try:
                    os.chmod(dst_wav_path, 0o644)
                except Exception:
                    pass
                return True
        if src_path.lower().endswith(".wav"):
            shutil.copy2(src_path, dst_wav_path)
            try:
                os.chmod(dst_wav_path, 0o644)
            except Exception:
                pass
            return True
    except Exception as e:
        print(f"[EmergencyAlert Audio Convert Warning]: {e}")
    return False


def _synthesize_or_resolve_audio(
    dst_base: str,
    audio_type: str,
    audio_file: str,
    tts_text: str,
) -> str:
    """Resolves a recorded file or synthesizes Turkish TTS into an 8kHz mono PCM WAV at dst_base.wav."""
    dst_wav = f"{dst_base}.wav"
    a_type = str(audio_type or "recorded").strip().lower()
    if a_type == "recorded":
        ann_file = str(audio_file or "").strip()
        if ann_file:
            base_name = os.path.basename(ann_file)
            name_variants = [base_name]
            if "." not in base_name:
                name_variants.extend([f"{base_name}.wav", f"{base_name}.mp3"])
            search_dirs = [
                UPLOADS_ANNOUNCEMENTS_DIR,
                os.path.join(BASE_BACKEND_DIR, "uploads", "announcements"),
                os.path.join(os.getcwd(), "uploads", "announcements"),
                ASTERISK_MONITOR_DIR,
                "/var/lib/asterisk/sounds/custom",
                ANNOUNCEMENTS_DIR,
                os.path.join(BASE_BACKEND_DIR, "static", "announcements"),
                os.path.join(BASE_BACKEND_DIR, "announcements"),
            ]
            candidates = []
            for d_dir in search_dirs:
                for nv in name_variants:
                    candidates.append(os.path.join(d_dir, nv))
            candidates.append(ann_file)
            for c_path in candidates:
                if c_path and os.path.isfile(c_path):
                    if _convert_to_asterisk_wav(c_path, dst_wav):
                        return dst_base
                    if c_path.lower().endswith(".wav"):
                        return c_path[:-4]
            print(f"[EmergencyAlert Audio Not Found] ann_file={ann_file} checked_dirs={search_dirs[:4]}")
    elif a_type == "tts":
        tts_txt = str(tts_text or "").strip()
        if tts_txt:
            ts_tag = f"{int(time.time() * 1000)}"
            tmp_mp3 = os.path.join("/tmp", f"ea_tts_{ts_tag}.mp3")
            tmp_wav = os.path.join("/tmp", f"ea_tts_{ts_tag}.wav")
            generated = False
            try:
                from gtts import gTTS
                gTTS(text=tts_txt, lang="tr").save(tmp_mp3)
                if os.path.isfile(tmp_mp3):
                    generated = _convert_to_asterisk_wav(tmp_mp3, dst_wav)
            except Exception as e_gtts:
                print(f"[EmergencyAlert gTTS Notice]: {e_gtts}")
            if not generated:
                espeak_bin = shutil.which("espeak-ng") or shutil.which("espeak")
                if espeak_bin:
                    try:
                        subprocess.run(
                            [espeak_bin, "-v", "tr", "-w", tmp_wav, tts_txt],
                            capture_output=True,
                            timeout=10.0,
                            check=False,
                        )
                        if os.path.isfile(tmp_wav):
                            generated = _convert_to_asterisk_wav(tmp_wav, dst_wav)
                    except Exception:
                        pass
            for _tmp in (tmp_mp3, tmp_wav):
                try:
                    if os.path.isfile(_tmp):
                        os.remove(_tmp)
                except Exception:
                    pass
            if generated and os.path.isfile(dst_wav):
                return dst_base
    return ""


def prepare_dtmf_confirm_audio_wav(profile_id: Any, digit: str, action_cfg: Dict[str, Any], force_rebuild: bool = False) -> str:
    """Prepares optional per-DTMF-key confirmation announcement WAV (without .wav suffix)."""
    if not isinstance(action_cfg, dict):
        return ""
    c_type = str(action_cfg.get("confirm_type") or "none").strip().lower()
    if c_type not in ("recorded", "tts"):
        return ""
    safe_dig = {"*": "star", "#": "hash"}.get(str(digit), re.sub(r"[^0-9]", "", str(digit)))
    if not safe_dig:
        return ""
    out_dir = ASTERISK_MONITOR_DIR if os.path.isdir(ASTERISK_MONITOR_DIR) else ANNOUNCEMENTS_DIR
    try:
        os.makedirs(out_dir, exist_ok=True)
    except Exception:
        out_dir = ANNOUNCEMENTS_DIR
        os.makedirs(out_dir, exist_ok=True)
    dst_base = os.path.join(out_dir, f"ea_profile_{profile_id or 'tmp'}_dtmf_{safe_dig}")
    dst_wav = f"{dst_base}.wav"
    if not force_rebuild and os.path.isfile(dst_wav) and os.path.getsize(dst_wav) > 64:
        return dst_base
    return _synthesize_or_resolve_audio(
        dst_base=dst_base,
        audio_type=c_type,
        audio_file=str(action_cfg.get("confirm_file") or ""),
        tts_text=str(action_cfg.get("confirm_text") or ""),
    )


def ensure_duplicate_trigger_audio_wav() -> str:
    """
    Ensures the Turkish informational WAV played when a double-trigger is blocked
    exists in Asterisk's sound directory. Returns path without .wav suffix (or '' on fallback).
    """
    out_dir = ASTERISK_MONITOR_DIR if os.path.isdir(ASTERISK_MONITOR_DIR) else ANNOUNCEMENTS_DIR
    try:
        os.makedirs(out_dir, exist_ok=True)
    except Exception:
        out_dir = ANNOUNCEMENTS_DIR
        os.makedirs(out_dir, exist_ok=True)
    dst_base = os.path.join(out_dir, "tr_acil_zaten_aktif")
    dst_wav = f"{dst_base}.wav"
    if os.path.isfile(dst_wav) and os.path.getsize(dst_wav) > 64:
        return dst_base
    return _synthesize_or_resolve_audio(
        dst_base=dst_base,
        audio_type="tts",
        audio_file="",
        tts_text="Bu acil durum bildirimi zaten aktiftir. Tekrar başlatılmadı.",
    )


def prepare_trigger_announcement_wav(profile: Dict[str, Any], force_rebuild: bool = False) -> str:
    """
    Prepares the optional confirmation announcement WAV (without .wav suffix)
    played back to the caller who dialed the emergency alert prefix (e.g. 9000).
    Returns '' if trigger announcement is disabled ('none') or unavailable.
    """
    if not isinstance(profile, dict):
        return ""
    t_type = str(profile.get("trigger_announcement_type") or "none").strip().lower()
    if t_type not in ("recorded", "tts"):
        return ""
    pid = profile.get("id") or "tmp"
    out_dir = ASTERISK_MONITOR_DIR if os.path.isdir(ASTERISK_MONITOR_DIR) else ANNOUNCEMENTS_DIR
    try:
        os.makedirs(out_dir, exist_ok=True)
    except Exception:
        out_dir = ANNOUNCEMENTS_DIR
        os.makedirs(out_dir, exist_ok=True)
    dst_base = os.path.join(out_dir, f"ea_profile_{pid}_trigger")
    dst_wav = f"{dst_base}.wav"
    if not force_rebuild and os.path.isfile(dst_wav) and os.path.getsize(dst_wav) > 64:
        return dst_base
    return _synthesize_or_resolve_audio(
        dst_base=dst_base,
        audio_type=t_type,
        audio_file=str(profile.get("trigger_announcement_file") or ""),
        tts_text=str(profile.get("trigger_tts_text") or ""),
    )


def prepare_profile_audio_wav(profile: Dict[str, Any]) -> str:
    """
    Prepares the Asterisk playback path (without .wav suffix) for an EmergencyAlertProfile.
    Also pre-generates any per-DTMF confirmation announcement WAVs and the optional
    caller/trigger confirmation announcement WAV.
    Returns Asterisk sound path (e.g. '/var/spool/asterisk/monitor/ea_profile_1' or 'beep').
    """
    pid = profile.get("id") or "tmp"
    out_dir = ASTERISK_MONITOR_DIR if os.path.isdir(ASTERISK_MONITOR_DIR) else ANNOUNCEMENTS_DIR
    try:
        os.makedirs(out_dir, exist_ok=True)
    except Exception:
        out_dir = ANNOUNCEMENTS_DIR
        os.makedirs(out_dir, exist_ok=True)

    run_suffix = re.sub(r"[^a-zA-Z0-9_-]", "", str(profile.get("_run_audio_suffix") or "").strip())
    dst_base = os.path.join(out_dir, f"ea_profile_{pid}_{run_suffix}" if run_suffix else f"ea_profile_{pid}")
    dst_wav = f"{dst_base}.wav"

    res_main = _synthesize_or_resolve_audio(
        dst_base=dst_base,
        audio_type=str(profile.get("announcement_type") or "recorded"),
        audio_file=str(profile.get("announcement_file") or ""),
        tts_text=str(profile.get("tts_text") or ""),
    )

    try:
        prepare_trigger_announcement_wav(profile, force_rebuild=True)
    except Exception as e_trig_wav:
        print(f"[EmergencyAlert Trigger Audio Notice] pid={pid}: {e_trig_wav}")

    dtmf_actions = profile.get("dtmf_actions") if isinstance(profile.get("dtmf_actions"), dict) else {}
    for dk, act_cfg in dtmf_actions.items():
        try:
            prepare_dtmf_confirm_audio_wav(pid, dk, act_cfg, force_rebuild=True)
        except Exception as e_conf:
            print(f"[EmergencyAlert Confirm Audio Notice] digit={dk}: {e_conf}")

    if res_main:
        return res_main

    if os.path.isfile(dst_wav):
        return dst_base
    return "beep"


async def _refresh_run_counters(run_id: int) -> Optional[EmergencyAlertRun]:
    """Recomputes authoritative per-target counters on EmergencyAlertRun from latest attempt per target."""
    async with AsyncSessionLocal() as sess:
        run_obj = await sess.get(EmergencyAlertRun, run_id)
        if not run_obj:
            return None
        res_a = await sess.execute(
            select(EmergencyAlertAttempt)
            .where(EmergencyAlertAttempt.run_id == run_id)
            .order_by(EmergencyAlertAttempt.attempt_no.asc(), EmergencyAlertAttempt.id.asc())
        )
        attempts = res_a.scalars().all()
        latest_by_target: Dict[str, EmergencyAlertAttempt] = {}
        for att in attempts:
            tkey = f"{att.target_type}:{att.target_number}"
            latest_by_target[tkey] = att

        ans_c = 0
        dtmf_c = 0
        unans_c = 0
        fail_c = 0
        for att in latest_by_target.values():
            st = str(att.status or "")
            if st == "dtmf_received":
                ans_c += 1
                dtmf_c += 1
            elif st == "answered":
                ans_c += 1
            elif st in ("no_answer", "busy"):
                unans_c += 1
            elif st == "failed":
                fail_c += 1

        run_obj.total_targets = len(latest_by_target)
        run_obj.answered_count = ans_c
        run_obj.dtmf_count = dtmf_c
        run_obj.unanswered_count = unans_c
        run_obj.failed_count = fail_c
        await sess.commit()
        return run_obj


async def _originate_single_attempt(
    run_id: int,
    attempt: Dict[str, Any],
    profile: Dict[str, Any],
    wav_path: str,
) -> bool:
    """Originates a single internal or GSM emergency alert call via Asterisk AMI (with CLI fallback)."""
    att_id = attempt["id"]
    t_type = attempt["target_type"]
    t_num = attempt["target_number"]
    ring_to = max(10, min(90, int(profile.get("ring_timeout_sec") or 30)))
    dtmf_en = "1" if profile.get("dtmf_enabled", True) else "0"
    dtmf_to = max(3, min(30, int(profile.get("dtmf_timeout_sec") or 8)))
    ann_rep = max(1, min(5, int(profile.get("announcement_repeat") or 2)))
    trunk_id = str(profile.get("outbound_trunk_id") or "auto").strip() or "auto"
    ext_code = str(profile.get("extension") or "9000").strip()
    safe_prof_name = re.sub(r'["<>\\;]', "", str(profile.get("name") or "Acil Bildirim"))[:28]

    if t_type == "internal":
        channel = f"Local/{t_num}@emergency_alert_dial_int/n"
        caller_id = f'"{safe_prof_name}" <{ext_code}>'
    else:
        channel = f"Local/{t_num}@emergency_alert_dial_ext/n"
        caller_id = '"908503607390" <908503607390>'

    vars_list = [
        f"__EA_RUN_ID={run_id}",
        f"__EA_ATTEMPT_ID={att_id}",
        f"__EA_WAV={wav_path}",
        f"__EA_DTMF_EN={dtmf_en}",
        f"__EA_DTMF_TO={dtmf_to}",
        f"__EA_REPEAT={ann_rep}",
        f"__EA_RING_TO={ring_to}",
        f"__EA_TRUNK={trunk_id}",
    ]

    originated = False
    try:
        from backend.services.ami_manager import get_ami_manager
        mgr = await get_ami_manager()
        if mgr:
            res = await asyncio.wait_for(
                mgr.send_action(
                    {
                        "Action": "Originate",
                        "ActionID": f"ea-{run_id}-{att_id}-{int(time.time()*1000)}",
                        "Channel": channel,
                        "Context": "emergency_alert_playback",
                        "Exten": "s",
                        "Priority": "1",
                        "CallerID": caller_id,
                        "Timeout": str(ring_to * 1000),
                        "Async": "true",
                        "Variable": vars_list,
                    },
                    as_list=False,
                ),
                timeout=3.0,
            )
            if isinstance(res, dict) and str(res.get("Response") or "").lower() == "success":
                originated = True
            elif res is not None and "success" in str(res).lower():
                originated = True
    except Exception as e_ami:
        print(f"[EmergencyAlert AMI Originate Warning] run={run_id} att={att_id}: {e_ami}")

    if not originated and shutil.which("asterisk"):
        try:
            cmd = [
                "asterisk",
                "-rx",
                f"channel originate {channel} extension s@emergency_alert_playback",
            ]
            res_cli = await asyncio.to_thread(subprocess.run, cmd, capture_output=True, text=True, timeout=3.0, check=False)
            if res_cli.returncode == 0:
                originated = True
        except Exception as e_cli:
            print(f"[EmergencyAlert CLI Originate Warning] run={run_id} att={att_id}: {e_cli}")

    return originated


async def _run_alert_coordinator(run_id: int, profile: Dict[str, Any], initial_delay_sec: float = 0.0):
    """
    Coordinates parallel/rate-limited dialing, retry timers, watchdog timeouts,
    and run completion for a single EmergencyAlertRun.
    """
    reg = _active_run_registry.get(run_id)
    if not reg:
        return
    wakeup: asyncio.Event = reg["wakeup"]

    wav_path = await asyncio.to_thread(prepare_profile_audio_wav, profile)
    if initial_delay_sec > 0 and not reg.get("stop"):
        try:
            await asyncio.sleep(initial_delay_sec)
        except asyncio.CancelledError:
            return
    conc_limited = bool(profile.get("concurrency_limit_enabled", False))
    max_conc = max(1, int(profile.get("max_concurrent_calls") or 10))
    ring_to = max(10, int(profile.get("ring_timeout_sec") or 30))
    max_retries = max(0, int(profile.get("max_retries") if profile.get("max_retries") is not None else 3))
    retry_interval = max(10, int(profile.get("retry_interval_sec") or 45))
    retry_on_no_dtmf = bool(profile.get("retry_on_no_dtmf", False))

    try:
        while not reg.get("stop"):
            now_utc = datetime.datetime.utcnow()
            to_dial: List[Dict[str, Any]] = []
            pending_retry_wait: Optional[float] = None
            has_in_flight = False

            async with AsyncSessionLocal() as sess:
                run_obj = await sess.get(EmergencyAlertRun, run_id)
                if not run_obj or run_obj.status != "running":
                    break

                res_a = await sess.execute(
                    select(EmergencyAlertAttempt)
                    .where(EmergencyAlertAttempt.run_id == run_id)
                    .order_by(EmergencyAlertAttempt.attempt_no.asc(), EmergencyAlertAttempt.id.asc())
                )
                all_atts = res_a.scalars().all()
                latest_by_target: Dict[str, EmergencyAlertAttempt] = {}
                for att in all_atts:
                    latest_by_target[f"{att.target_type}:{att.target_number}"] = att

                # 1. Watchdog for stuck dialing/ringing/answered attempts
                for att in latest_by_target.values():
                    if att.status in ("dialing", "ringing"):
                        ref_ts = att.started_at or att.created_at or now_utc
                        if (now_utc - ref_ts).total_seconds() > (ring_to + 22):
                            att.status = "no_answer"
                            att.ended_at = now_utc
                            att.ring_duration_sec = ring_to
                            if att.attempt_no <= max_retries:
                                att.next_retry_at = now_utc + datetime.timedelta(seconds=retry_interval)
                    elif att.status == "answered" and att.ended_at is None:
                        ref_ts = att.answered_at or att.started_at or now_utc
                        if (now_utc - ref_ts).total_seconds() > 180:
                            att.ended_at = now_utc
                            att.talk_duration_sec = int((now_utc - ref_ts).total_seconds())
                            if retry_on_no_dtmf and profile.get("dtmf_enabled", True) and not att.dtmf_digit and att.attempt_no <= max_retries:
                                att.next_retry_at = now_utc + datetime.timedelta(seconds=retry_interval)

                # 2. Promote due retries into new queued attempts
                for tkey, att in list(latest_by_target.items()):
                    is_retryable_status = (
                        att.status in ("no_answer", "busy", "failed")
                        or (att.status == "answered" and att.ended_at is not None and retry_on_no_dtmf and profile.get("dtmf_enabled", True) and not att.dtmf_digit)
                    )
                    if is_retryable_status and att.next_retry_at and att.attempt_no <= max_retries:
                        if now_utc >= att.next_retry_at:
                            att.next_retry_at = None
                            new_att = EmergencyAlertAttempt(
                                tenant_id=run_obj.tenant_id,
                                run_id=run_id,
                                profile_id=run_obj.profile_id,
                                target_type=att.target_type,
                                target_number=att.target_number,
                                target_name=att.target_name,
                                attempt_no=att.attempt_no + 1,
                                status="queued",
                                created_at=now_utc,
                            )
                            sess.add(new_att)
                            await sess.flush()
                            latest_by_target[tkey] = new_att
                        else:
                            wait_s = (att.next_retry_at - now_utc).total_seconds()
                            if pending_retry_wait is None or wait_s < pending_retry_wait:
                                pending_retry_wait = wait_s

                # 3. Count currently active calls & pick queued targets respecting concurrency limit
                active_cnt = sum(
                    1 for att in latest_by_target.values()
                    if att.status in ("dialing", "ringing") or (att.status == "answered" and att.ended_at is None)
                )
                has_in_flight = active_cnt > 0
                queued_atts = [att for att in latest_by_target.values() if att.status == "queued"]

                slots_avail = (max_conc - active_cnt) if conc_limited else len(queued_atts)
                if slots_avail > 0 and queued_atts:
                    for att in queued_atts[:slots_avail]:
                        att.status = "dialing"
                        att.started_at = now_utc
                        to_dial.append({
                            "id": att.id,
                            "target_type": att.target_type,
                            "target_number": att.target_number,
                            "target_name": att.target_name,
                            "attempt_no": att.attempt_no,
                        })
                    has_in_flight = True

                await sess.commit()

            # 4. Dispatch Originate calls concurrently outside DB lock
            if to_dial:
                results = await asyncio.gather(
                    *[_originate_single_attempt(run_id, item, profile, wav_path) for item in to_dial],
                    return_exceptions=True,
                )
                failed_ids = [
                    item["id"]
                    for item, r in zip(to_dial, results)
                    if isinstance(r, Exception) or not r
                ]
                if failed_ids:
                    async with AsyncSessionLocal() as sess_f:
                        fail_now = datetime.datetime.utcnow()
                        for fid in failed_ids:
                            fa = await sess_f.get(EmergencyAlertAttempt, fid)
                            if fa and fa.status == "dialing":
                                fa.status = "failed"
                                fa.ended_at = fail_now
                                if fa.attempt_no <= max_retries:
                                    fa.next_retry_at = fail_now + datetime.timedelta(seconds=retry_interval)
                        await sess_f.commit()
                    await _refresh_run_counters(run_id)
                    continue

            await _refresh_run_counters(run_id)

            # 5. Check completion condition
            if not has_in_flight and pending_retry_wait is None:
                async with AsyncSessionLocal() as sess_done:
                    r_done = await sess_done.get(EmergencyAlertRun, run_id)
                    if r_done and r_done.status == "running":
                        r_done.status = "completed"
                        r_done.completed_at = datetime.datetime.utcnow()
                        await sess_done.commit()
                await _refresh_run_counters(run_id)
                _schedule_ea_webhook(
                    profile.get("tenant_id") or "tenant-default",
                    "emergency_alert.completed",
                    {
                        "run_id": run_id,
                        "profile_id": profile.get("id"),
                        "profile_name": profile.get("name"),
                        "status": "completed",
                        "external_ref": _run_external_refs.get(run_id, ""),
                    },
                )
                break

            sleep_sec = 2.0
            if pending_retry_wait is not None:
                sleep_sec = max(0.5, min(2.0, pending_retry_wait))
            wakeup.clear()
            try:
                await asyncio.wait_for(wakeup.wait(), timeout=sleep_sec)
            except asyncio.TimeoutError:
                pass
    except asyncio.CancelledError:
        pass
    except Exception as e_coord:
        print(f"[EmergencyAlert Coordinator Error] run={run_id}: {e_coord}")
    finally:
        _active_run_registry.pop(run_id, None)


async def start_emergency_alert_run(
    profile_id: int,
    trigger_source: str = "web_panel",
    triggered_by: str = "admin",
    tenant_id: str = "tenant-default",
    override_tts_text: Optional[str] = None,
    override_targets: Optional[List[Any]] = None,
    external_ref: str = "",
    bypass_cooldown: bool = False,
) -> Dict[str, Any]:
    lock = _profile_trigger_locks.setdefault(int(profile_id), asyncio.Lock())
    async with lock:
        async with AsyncSessionLocal() as sess:
            prof = await sess.get(EmergencyAlertProfile, profile_id)
            if not prof:
                raise ValueError("Bildirim profili bulunamadı.")
            prof_dict = normalize_emergency_profile_dict(prof)

            # Optional per-call dynamic target override (e.g. CRM/external API specifies target phones)
            if isinstance(override_targets, list) and len(override_targets) > 0:
                norm_targets = []
                for idx_t, raw_t in enumerate(override_targets):
                    if isinstance(raw_t, dict):
                        raw_num = str(raw_t.get("number") or raw_t.get("phone") or "").strip()
                        t_name = str(raw_t.get("name") or raw_num).strip()
                        t_type = str(raw_t.get("type") or "").strip().lower()
                    else:
                        raw_num = str(raw_t or "").strip()
                        t_name = raw_num
                        t_type = ""
                    digits_only = re.sub(r"[^\d]", "", raw_num)
                    if not digits_only:
                        continue
                    if t_type not in ("internal", "external"):
                        t_type = "internal" if (len(digits_only) <= 6 and not digits_only.startswith("0")) else "external"
                    final_num = digits_only if t_type == "internal" else normalize_phone_number(raw_num)
                    norm_targets.append({
                        "type": t_type,
                        "number": final_num,
                        "name": t_name or f"Hedef {idx_t + 1}",
                    })
                if norm_targets:
                    prof_dict["targets"] = norm_targets

            if not prof_dict["targets"]:
                raise ValueError("Bu bildirim profilinde aranacak numara tanımlı değil.")

            now_utc = datetime.datetime.utcnow()

            # Double-Trigger Protection (Active Session Lock + Cooldown Window)
            if prof_dict.get("double_trigger_guard_enabled", True) and not bypass_cooldown:
                res_running = await sess.execute(
                    select(EmergencyAlertRun)
                    .where(
                        EmergencyAlertRun.profile_id == profile_id,
                        EmergencyAlertRun.status == "running",
                    )
                    .order_by(desc(EmergencyAlertRun.id))
                    .limit(1)
                )
                running_row = res_running.scalars().first()
                if running_row:
                    # Auto-heal stale running row if coordinator is gone and older than 30 min
                    is_live_in_mem = running_row.id in _active_run_registry
                    age_sec = (now_utc - (running_row.started_at or now_utc)).total_seconds()
                    if is_live_in_mem or age_sec < 1800:
                        raise EmergencyAlertDuplicateTriggerError(
                            f"Bu acil durum bildirimi zaten devam ediyor (Oturum #{running_row.id}). Çift tetikleme koruması nedeniyle tekrar başlatılmadı.",
                            reason="already_running",
                            active_run_id=running_row.id,
                            remaining_sec=0,
                        )
                    else:
                        running_row.status = "completed"
                        running_row.completed_at = now_utc

                cooldown_s = int(prof_dict.get("cooldown_sec") or 0)
                if cooldown_s > 0:
                    res_last = await sess.execute(
                        select(EmergencyAlertRun)
                        .where(
                            EmergencyAlertRun.profile_id == profile_id,
                            EmergencyAlertRun.status != "stopped",
                        )
                        .order_by(desc(EmergencyAlertRun.id))
                        .limit(1)
                    )
                    last_row = res_last.scalars().first()
                    if last_row:
                        ref_ts = last_row.completed_at or last_row.started_at
                        if ref_ts:
                            elapsed = (now_utc - ref_ts).total_seconds()
                            if elapsed < cooldown_s:
                                rem = max(1, int(cooldown_s - elapsed + 0.99))
                                raise EmergencyAlertDuplicateTriggerError(
                                    f"Çift tetikleme koruması aktif (Oturum #{last_row.id}). Yeniden başlatmak için {rem} saniye bekleyiniz.",
                                    reason="cooldown",
                                    active_run_id=last_row.id,
                                    remaining_sec=rem,
                                )

            run_obj = EmergencyAlertRun(
                tenant_id=prof_dict["tenant_id"] or tenant_id,
                profile_id=prof_dict["id"],
                profile_extension=prof_dict["extension"],
                profile_name=prof_dict["name"],
                trigger_source=str(trigger_source or "web_panel"),
                triggered_by=str(triggered_by or "admin"),
                status="running",
                total_targets=len(prof_dict["targets"]),
                started_at=now_utc,
            )
            sess.add(run_obj)
            await sess.flush()
            run_id = run_obj.id

            for tgt in prof_dict["targets"]:
                att = EmergencyAlertAttempt(
                    tenant_id=run_obj.tenant_id,
                    run_id=run_id,
                    profile_id=prof_dict["id"],
                    target_type=tgt["type"],
                    target_number=tgt["number"],
                    target_name=tgt["name"],
                    attempt_no=1,
                    status="queued",
                    created_at=now_utc,
                )
                sess.add(att)
            await sess.commit()

        clean_override_tts = str(override_tts_text or "").strip()
        if clean_override_tts:
            prof_dict["announcement_type"] = "tts"
            prof_dict["tts_text"] = clean_override_tts
            prof_dict["_run_audio_suffix"] = f"run_{run_id}"

        clean_ext_ref = str(external_ref or "").strip()[:128]
        if clean_ext_ref:
            if len(_run_external_refs) > 500:
                oldest_key = next(iter(_run_external_refs))
                _run_external_refs.pop(oldest_key, None)
            _run_external_refs[run_id] = clean_ext_ref

        wakeup = asyncio.Event()
        _active_run_registry[run_id] = {"wakeup": wakeup, "stop": False, "task": None}
        init_delay = 2.0 if str(trigger_source or "").strip().lower() == "internal_call" else 0.0
        task = asyncio.create_task(_run_alert_coordinator(run_id, prof_dict, initial_delay_sec=init_delay))
        _active_run_registry[run_id]["task"] = task

        _schedule_ea_webhook(
            prof_dict.get("tenant_id") or tenant_id,
            "emergency_alert.started",
            {
                "run_id": run_id,
                "profile_id": prof_dict["id"],
                "profile_name": prof_dict["name"],
                "trigger_source": str(trigger_source or "web_panel"),
                "triggered_by": str(triggered_by or "admin"),
                "total_targets": len(prof_dict["targets"]),
                "tts_overridden": bool(clean_override_tts),
                "external_ref": clean_ext_ref,
                "status": "running",
            },
        )

        return {
            "run_id": run_id,
            "profile_id": prof_dict["id"],
            "profile_name": prof_dict["name"],
            "profile_extension": prof_dict["extension"],
            "total_targets": len(prof_dict["targets"]),
            "tts_overridden": bool(clean_override_tts),
            "external_ref": clean_ext_ref,
            "status": "running",
        }


async def stop_emergency_alert_run(run_id: int) -> bool:
    reg = _active_run_registry.get(run_id)
    if reg:
        reg["stop"] = True
        reg["wakeup"].set()
        t = reg.get("task")
        if t and not t.done():
            t.cancel()
        _active_run_registry.pop(run_id, None)

    now_utc = datetime.datetime.utcnow()
    async with AsyncSessionLocal() as sess:
        run_obj = await sess.get(EmergencyAlertRun, run_id)
        if not run_obj:
            return False
        run_obj.status = "stopped"
        run_obj.completed_at = now_utc
        res_a = await sess.execute(
            select(EmergencyAlertAttempt).where(EmergencyAlertAttempt.run_id == run_id)
        )
        for att in res_a.scalars().all():
            att.next_retry_at = None
            if att.status in ("queued", "dialing", "ringing"):
                att.status = "cancelled"
                att.ended_at = now_utc
        await sess.commit()
    refreshed = await _refresh_run_counters(run_id)
    if refreshed:
        _schedule_ea_webhook(
            refreshed.tenant_id or "tenant-default",
            "emergency_alert.completed",
            {
                "run_id": run_id,
                "profile_id": refreshed.profile_id,
                "profile_name": refreshed.profile_name,
                "status": "stopped",
                "external_ref": _run_external_refs.get(run_id, ""),
            },
        )
    return True


async def handle_asterisk_attempt_event(
    run_id: int,
    attempt_id: int,
    event: str,
    digit: str = "",
    dialstatus: str = "",
) -> str:
    ev = str(event or "").strip().lower()
    ds = str(dialstatus or "").strip().upper()
    dig = re.sub(r"[^0-9*#]", "", str(digit or "").strip())[:1]
    now_utc = datetime.datetime.utcnow()
    response_directive = "OK"

    async with AsyncSessionLocal() as sess:
        att = await sess.get(EmergencyAlertAttempt, attempt_id)
        if not att or att.run_id != run_id:
            return "IGNORED"
        prof = await sess.get(EmergencyAlertProfile, att.profile_id)
        prof_d = normalize_emergency_profile_dict(prof) if prof else {}
        max_retries = int(prof_d.get("max_retries", 3))
        retry_interval = int(prof_d.get("retry_interval_sec", 45))
        retry_on_no_dtmf = bool(prof_d.get("retry_on_no_dtmf", False))
        dtmf_opts = prof_d.get("dtmf_options") if isinstance(prof_d.get("dtmf_options"), dict) else {}
        dtmf_acts = prof_d.get("dtmf_actions") if isinstance(prof_d.get("dtmf_actions"), dict) else {}

        if ev == "ringing":
            if att.status in ("queued", "dialing"):
                att.status = "ringing"
                if not att.started_at:
                    att.started_at = now_utc
        elif ev == "answered":
            att.status = "answered"
            att.answered_at = now_utc
            if att.started_at:
                att.ring_duration_sec = max(0, int((now_utc - att.started_at).total_seconds()))
        elif ev == "dtmf" and dig:
            att.status = "dtmf_received"
            att.dtmf_digit = dig
            att.dtmf_label = str(dtmf_opts.get(dig) or f"Tuş {dig}")
            if not att.answered_at:
                att.answered_at = now_utc
            att.next_retry_at = None

            act_cfg = dtmf_acts.get(dig) if isinstance(dtmf_acts.get(dig), dict) else {}
            conf_wav = ""
            if act_cfg.get("confirm_type") in ("recorded", "tts"):
                try:
                    conf_wav = await asyncio.to_thread(
                        prepare_dtmf_confirm_audio_wav,
                        prof_d.get("id") or att.profile_id,
                        dig,
                        act_cfg,
                        False,
                    )
                except Exception as e_cw:
                    print(f"[EmergencyAlert Confirm WAV Error]: {e_cw}")
            act_type = str(act_cfg.get("action_type") or "hangup").strip().lower()
            act_target = re.sub(r"[^\d]", "", str(act_cfg.get("action_target") or "").strip())
            response_directive = f"ACTION|{conf_wav}|{act_type}|{act_target}"
        elif ev in ("hangup", "done", "dial_end"):
            if att.status == "dtmf_received":
                att.ended_at = now_utc
                if att.answered_at:
                    att.talk_duration_sec = max(0, int((now_utc - att.answered_at).total_seconds()))
            elif att.status == "answered":
                att.ended_at = now_utc
                if att.answered_at:
                    att.talk_duration_sec = max(0, int((now_utc - att.answered_at).total_seconds()))
                if retry_on_no_dtmf and prof_d.get("dtmf_enabled", True) and not att.dtmf_digit and att.attempt_no <= max_retries:
                    att.next_retry_at = now_utc + datetime.timedelta(seconds=retry_interval)
            elif att.status in ("queued", "dialing", "ringing"):
                if ds == "BUSY":
                    att.status = "busy"
                elif ds in ("NOANSWER", "CANCEL", ""):
                    att.status = "no_answer"
                else:
                    att.status = "failed"
                att.ended_at = now_utc
                if att.started_at:
                    att.ring_duration_sec = max(0, int((now_utc - att.started_at).total_seconds()))
                if att.attempt_no <= max_retries:
                    att.next_retry_at = now_utc + datetime.timedelta(seconds=retry_interval)
        await sess.commit()
        wh_tenant = att.tenant_id or "tenant-default"
        wh_base = {
            "run_id": run_id,
            "attempt_id": attempt_id,
            "profile_id": att.profile_id,
            "target_number": att.target_number,
            "target_name": att.target_name,
            "target_type": att.target_type,
            "attempt_no": att.attempt_no,
            "status": att.status,
            "dial_status": ds or ("ANSWER" if att.status in ("answered", "dtmf_received") else att.status.upper()),
            "external_ref": _run_external_refs.get(run_id, ""),
        }
        if ev == "dtmf" and dig:
            _schedule_ea_webhook(
                wh_tenant,
                "emergency_alert.dtmf_ack",
                {**wh_base, "dtmf_digit": dig, "dtmf_label": att.dtmf_label or f"Tuş {dig}"},
            )
        elif ev == "answered" or (ev in ("hangup", "done", "dial_end") and att.status in ("busy", "no_answer", "failed", "answered")):
            _schedule_ea_webhook(
                wh_tenant,
                "emergency_alert.attempt_result",
                wh_base,
            )

    await _refresh_run_counters(run_id)
    reg = _active_run_registry.get(run_id)
    if reg and reg.get("wakeup"):
        reg["wakeup"].set()
    return response_directive


async def get_emergency_alert_run_status(run_id: int, tenant_id: str = "tenant-default") -> Optional[Dict[str, Any]]:
    """Returns structured JSON status and per-target attempt/DTMF outcomes for External API v1 polling."""
    async with AsyncSessionLocal() as sess:
        run_obj = await sess.get(EmergencyAlertRun, int(run_id))
        if not run_obj:
            return None
        r_ten = str(run_obj.tenant_id or "tenant-default")
        if tenant_id not in ("all", "global") and r_ten != str(tenant_id or "tenant-default"):
            if not (r_ten in ("tenant-default", "default", "") and tenant_id in ("tenant-default", "default")):
                return None
        res_a = await sess.execute(
            select(EmergencyAlertAttempt)
            .where(EmergencyAlertAttempt.run_id == run_obj.id)
            .order_by(EmergencyAlertAttempt.id.asc())
        )
        attempts = []
        for a in res_a.scalars().all():
            attempts.append({
                "attempt_id": a.id,
                "target_number": a.target_number,
                "target_name": a.target_name,
                "target_type": a.target_type,
                "attempt_no": a.attempt_no,
                "status": a.status,
                "dtmf_digit": a.dtmf_digit or "",
                "dtmf_label": a.dtmf_label or "",
                "ring_duration_sec": int(a.ring_duration_sec or 0),
                "talk_duration_sec": int(a.talk_duration_sec or 0),
                "started_at": _to_iso_tr(a.started_at),
                "answered_at": _to_iso_tr(a.answered_at),
                "ended_at": _to_iso_tr(a.ended_at),
            })
        return {
            "run_id": run_obj.id,
            "profile_id": run_obj.profile_id,
            "profile_name": run_obj.profile_name,
            "profile_extension": run_obj.profile_extension,
            "trigger_source": run_obj.trigger_source,
            "triggered_by": run_obj.triggered_by,
            "external_ref": _run_external_refs.get(run_obj.id, ""),
            "status": run_obj.status,
            "total_targets": int(run_obj.total_targets or len(attempts)),
            "answered_count": int(run_obj.answered_count or 0),
            "dtmf_count": int(run_obj.dtmf_count or 0),
            "no_answer_count": int(run_obj.no_answer_count or 0),
            "failed_count": int(run_obj.failed_count or 0),
            "started_at": _to_iso_tr(run_obj.started_at),
            "completed_at": _to_iso_tr(run_obj.completed_at),
            "attempts": attempts,
        }


async def build_live_dashboard_payload(tenant_id: str, run_id: Optional[int] = None) -> Dict[str, Any]:
    now_utc = datetime.datetime.utcnow()
    is_default = tenant_id in ("tenant-default", "default", "", None)

    async with AsyncSessionLocal() as sess:
        q_runs = select(EmergencyAlertRun).order_by(desc(EmergencyAlertRun.id)).limit(15)
        res_r = await sess.execute(q_runs)
        all_recent = [
            r for r in res_r.scalars().all()
            if (is_default and (r.tenant_id in ("tenant-default", "default", "", None))) or r.tenant_id == tenant_id
        ]

        selected_run = None
        if run_id:
            selected_run = next((r for r in all_recent if r.id == run_id), None)
            if not selected_run:
                cand = await sess.get(EmergencyAlertRun, run_id)
                if cand and ((is_default and cand.tenant_id in ("tenant-default", "default", "", None)) or cand.tenant_id == tenant_id):
                    selected_run = cand
        if not selected_run:
            selected_run = next((r for r in all_recent if r.status == "running"), None) or (all_recent[0] if all_recent else None)

        recent_list = [
            {
                "id": r.id,
                "profile_id": r.profile_id,
                "profile_extension": r.profile_extension,
                "profile_name": r.profile_name,
                "status": r.status,
                "trigger_source": r.trigger_source,
                "triggered_by": r.triggered_by,
                "total_targets": r.total_targets,
                "answered_count": r.answered_count,
                "dtmf_count": r.dtmf_count,
                "started_at": _to_iso_tr(r.started_at),
                "completed_at": _to_iso_tr(r.completed_at),
            }
            for r in all_recent
        ]

        if not selected_run:
            return {"active_run": None, "recent_runs": recent_list, "targets": [], "kpis": {}, "dtmf_breakdown": []}

        prof = await sess.get(EmergencyAlertProfile, selected_run.profile_id)
        prof_d = normalize_emergency_profile_dict(prof) if prof else {}
        max_attempts = int(prof_d.get("max_retries", 3)) + 1
        dtmf_opts = prof_d.get("dtmf_options") if isinstance(prof_d.get("dtmf_options"), dict) else {}

        res_a = await sess.execute(
            select(EmergencyAlertAttempt)
            .where(EmergencyAlertAttempt.run_id == selected_run.id)
            .order_by(EmergencyAlertAttempt.attempt_no.asc(), EmergencyAlertAttempt.id.asc())
        )
        attempts = res_a.scalars().all()
        latest_map: Dict[str, EmergencyAlertAttempt] = {}
        for att in attempts:
            latest_map[f"{att.target_type}:{att.target_number}"] = att

        kpis = {
            "total": len(latest_map),
            "queued": 0,
            "ringing": 0,
            "answered": 0,
            "dtmf_received": 0,
            "retry_pending": 0,
            "unanswered": 0,
            "failed": 0,
        }
        dtmf_counts: Dict[str, Dict[str, Any]] = {}
        targets_out = []

        for att in latest_map.values():
            st = str(att.status or "queued")
            retry_in_sec = None
            if att.next_retry_at and selected_run.status == "running":
                retry_in_sec = max(0, int((att.next_retry_at - now_utc).total_seconds()))

            if st == "queued":
                kpis["queued"] += 1
            elif st in ("dialing", "ringing"):
                kpis["ringing"] += 1
            elif st == "dtmf_received":
                kpis["answered"] += 1
                kpis["dtmf_received"] += 1
                dk = att.dtmf_digit or "?"
                if dk not in dtmf_counts:
                    dtmf_counts[dk] = {"digit": dk, "label": att.dtmf_label or dtmf_opts.get(dk) or f"Tuş {dk}", "count": 0}
                dtmf_counts[dk]["count"] += 1
            elif st == "answered":
                kpis["answered"] += 1
                if retry_in_sec is not None:
                    kpis["retry_pending"] += 1
            elif st in ("no_answer", "busy"):
                if retry_in_sec is not None:
                    kpis["retry_pending"] += 1
                else:
                    kpis["unanswered"] += 1
            elif st == "failed":
                if retry_in_sec is not None:
                    kpis["retry_pending"] += 1
                else:
                    kpis["failed"] += 1

            targets_out.append({
                "attempt_id": att.id,
                "target_type": att.target_type,
                "target_number": att.target_number,
                "target_name": att.target_name,
                "attempt_no": att.attempt_no,
                "max_attempts": max_attempts,
                "status": st,
                "dtmf_digit": att.dtmf_digit or "",
                "dtmf_label": att.dtmf_label or "",
                "ring_duration_sec": att.ring_duration_sec or 0,
                "talk_duration_sec": att.talk_duration_sec or 0,
                "retry_in_sec": retry_in_sec,
                "started_at": _to_iso_tr(att.started_at),
                "answered_at": _to_iso_tr(att.answered_at),
                "ended_at": _to_iso_tr(att.ended_at),
            })

        return {
            "active_run": {
                "id": selected_run.id,
                "profile_id": selected_run.profile_id,
                "profile_extension": selected_run.profile_extension,
                "profile_name": selected_run.profile_name,
                "status": selected_run.status,
                "trigger_source": selected_run.trigger_source,
                "triggered_by": selected_run.triggered_by,
                "total_targets": selected_run.total_targets,
                "concurrency_limit_enabled": bool(prof_d.get("concurrency_limit_enabled", False)),
                "max_concurrent_calls": int(prof_d.get("max_concurrent_calls") or 10),
                "started_at": _to_iso_tr(selected_run.started_at),
                "completed_at": _to_iso_tr(selected_run.completed_at),
            },
            "recent_runs": recent_list,
            "kpis": kpis,
            "dtmf_breakdown": sorted(dtmf_counts.values(), key=lambda x: (-x["count"], x["digit"])),
            "targets": targets_out,
        }


def _parse_filter_ymd(raw: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return ""
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y"):
        try:
            return datetime.datetime.strptime(s[:10], fmt).strftime("%Y-%m-%d")
        except Exception:
            continue
    return ""


async def build_reports_payload(
    tenant_id: str,
    start_date: str = "",
    end_date: str = "",
    profile_id: Optional[int] = None,
    target_type: str = "all",
) -> Dict[str, Any]:
    is_default = tenant_id in ("tenant-default", "default", "", None)
    start_ymd = _parse_filter_ymd(start_date)
    end_ymd = _parse_filter_ymd(end_date)
    if start_ymd and end_ymd and start_ymd > end_ymd:
        start_ymd, end_ymd = end_ymd, start_ymd

    dt_start = None
    dt_end = None
    try:
        if start_ymd:
            dt_start = datetime.datetime.strptime(start_ymd, "%Y-%m-%d") - datetime.timedelta(hours=3)
    except Exception:
        pass
    try:
        if end_ymd:
            dt_end = datetime.datetime.strptime(end_ymd, "%Y-%m-%d") + datetime.timedelta(days=1) - datetime.timedelta(hours=3)
    except Exception:
        pass

    async with AsyncSessionLocal() as sess:
        q_r = select(EmergencyAlertRun).order_by(desc(EmergencyAlertRun.id))
        if profile_id:
            q_r = q_r.where(EmergencyAlertRun.profile_id == profile_id)
        if dt_start:
            q_r = q_r.where(EmergencyAlertRun.started_at >= dt_start)
        if dt_end:
            q_r = q_r.where(EmergencyAlertRun.started_at < dt_end)

        res_r = await sess.execute(q_r)
        runs = []
        for r in res_r.scalars().all():
            if not ((is_default and r.tenant_id in ("tenant-default", "default", "", None)) or r.tenant_id == tenant_id):
                continue
            run_ymd = _to_iso_tr(r.started_at)[:10]
            if start_ymd and (not run_ymd or run_ymd < start_ymd):
                continue
            if end_ymd and (not run_ymd or run_ymd > end_ymd):
                continue
            runs.append(r)
        run_ids = [r.id for r in runs]
        if not run_ids:
            return {
                "summary": {"total_runs": 0, "total_recipients": 0, "answered": 0, "missed": 0, "answer_rate": 0, "dtmf_count": 0},
                "runs": [],
                "recipient_stats": [],
                "rankings": {"top_answered": [], "top_missed": [], "fastest_responders": [], "dtmf_distribution": []},
            }

        res_a = await sess.execute(
            select(EmergencyAlertAttempt)
            .where(EmergencyAlertAttempt.run_id.in_(run_ids))
            .order_by(EmergencyAlertAttempt.attempt_no.asc(), EmergencyAlertAttempt.id.asc())
        )
        all_atts = res_a.scalars().all()

        # Group attempts per run -> per target (final outcome of each target in each run)
        atts_by_run: Dict[int, List[EmergencyAlertAttempt]] = {}
        for att in all_atts:
            if target_type in ("gsm", "internal") and att.target_type != target_type:
                continue
            atts_by_run.setdefault(att.run_id, []).append(att)

        rec_agg: Dict[str, Dict[str, Any]] = {}
        dtmf_global: Dict[str, Dict[str, Any]] = {}
        total_rec_outcomes = 0
        total_answered = 0
        total_missed = 0
        total_dtmf = 0

        res_p = await sess.execute(select(EmergencyAlertProfile))
        prof_max_attempts_map: Dict[int, int] = {
            p.id: (max(0, int(p.max_retries if p.max_retries is not None else 3)) + 1)
            for p in res_p.scalars().all()
        }

        runs_out = []
        for r in runs:
            r_atts = atts_by_run.get(r.id, [])
            if target_type in ("gsm", "internal") and not r_atts:
                continue
            final_by_t: Dict[str, EmergencyAlertAttempt] = {}
            attempts_cnt_by_t: Dict[str, int] = {}
            for a in r_atts:
                tk = f"{a.target_type}:{a.target_number}"
                final_by_t[tk] = a
                attempts_cnt_by_t[tk] = attempts_cnt_by_t.get(tk, 0) + 1

            run_dtmf_counts: Dict[str, Dict[str, Any]] = {}
            for tk, final_a in final_by_t.items():
                total_rec_outcomes += 1
                if tk not in rec_agg:
                    rec_agg[tk] = {
                        "target_type": final_a.target_type,
                        "target_number": final_a.target_number,
                        "target_name": final_a.target_name or final_a.target_number,
                        "total_calls": 0,
                        "total_attempts": 0,
                        "answered_calls": 0,
                        "missed_calls": 0,
                        "dtmf_calls": 0,
                        "ring_sum": 0,
                        "ring_cnt": 0,
                        "dtmf_counts": {},
                    }
                ag = rec_agg[tk]
                ag["total_calls"] += 1
                ag["total_attempts"] += attempts_cnt_by_t.get(tk, 1)
                if final_a.target_name:
                    ag["target_name"] = final_a.target_name

                if final_a.status in ("answered", "dtmf_received"):
                    ag["answered_calls"] += 1
                    total_answered += 1
                    if final_a.ring_duration_sec and final_a.ring_duration_sec > 0:
                        ag["ring_sum"] += final_a.ring_duration_sec
                        ag["ring_cnt"] += 1
                    if final_a.dtmf_digit:
                        ag["dtmf_calls"] += 1
                        total_dtmf += 1
                        dk = final_a.dtmf_digit
                        dlbl = final_a.dtmf_label or f"Tuş {dk}"
                        ag["dtmf_counts"][dk] = ag["dtmf_counts"].get(dk, 0) + 1
                        if dk not in dtmf_global:
                            dtmf_global[dk] = {"digit": dk, "label": dlbl, "count": 0}
                        dtmf_global[dk]["count"] += 1
                        if dk not in run_dtmf_counts:
                            run_dtmf_counts[dk] = {"digit": dk, "label": dlbl, "count": 0}
                        run_dtmf_counts[dk]["count"] += 1
                elif final_a.status in ("no_answer", "busy", "failed"):
                    ag["missed_calls"] += 1
                    total_missed += 1

            r_max_att = prof_max_attempts_map.get(r.profile_id, 4)
            runs_out.append({
                "id": r.id,
                "profile_id": r.profile_id,
                "profile_extension": r.profile_extension,
                "profile_name": r.profile_name,
                "trigger_source": r.trigger_source,
                "triggered_by": r.triggered_by,
                "status": r.status,
                "max_attempts": r_max_att,
                "total_targets": len(final_by_t),
                "answered_count": sum(1 for a in final_by_t.values() if a.status in ("answered", "dtmf_received")),
                "dtmf_count": sum(1 for a in final_by_t.values() if a.dtmf_digit),
                "missed_count": sum(1 for a in final_by_t.values() if a.status in ("no_answer", "busy", "failed")),
                "dtmf_breakdown": sorted(run_dtmf_counts.values(), key=lambda x: (-x["count"], x["digit"])),
                "started_at": _to_iso_tr(r.started_at),
                "completed_at": _to_iso_tr(r.completed_at),
                "targets": [
                    {
                        "id": a.id,
                        "target_type": a.target_type,
                        "target_number": a.target_number,
                        "target_name": a.target_name,
                        "attempt_no": a.attempt_no,
                        "max_attempts": r_max_att,
                        "status": a.status,
                        "dtmf_digit": a.dtmf_digit or "",
                        "dtmf_label": a.dtmf_label or "",
                        "ring_duration_sec": a.ring_duration_sec or 0,
                        "talk_duration_sec": a.talk_duration_sec or 0,
                        "started_at": _to_iso_tr(a.started_at),
                        "answered_at": _to_iso_tr(a.answered_at),
                    }
                    for a in final_by_t.values()
                ],
                "attempts": [
                    {
                        "id": a.id,
                        "target_type": a.target_type,
                        "target_number": a.target_number,
                        "target_name": a.target_name,
                        "attempt_no": a.attempt_no,
                        "max_attempts": r_max_att,
                        "status": a.status,
                        "dtmf_digit": a.dtmf_digit or "",
                        "dtmf_label": a.dtmf_label or "",
                        "ring_duration_sec": a.ring_duration_sec or 0,
                        "talk_duration_sec": a.talk_duration_sec or 0,
                        "started_at": _to_iso_tr(a.started_at),
                        "answered_at": _to_iso_tr(a.answered_at),
                    }
                    for a in r_atts
                ],
            })

        recipient_stats = []
        for ag in rec_agg.values():
            tc = ag["total_calls"]
            ans = ag["answered_calls"]
            mis = ag["missed_calls"]
            rate = round((ans / tc) * 100, 1) if tc > 0 else 0.0
            avg_r = round(ag["ring_sum"] / ag["ring_cnt"], 1) if ag["ring_cnt"] > 0 else None
            top_d = ""
            if ag["dtmf_counts"]:
                top_dk = max(ag["dtmf_counts"].items(), key=lambda kv: kv[1])[0]
                top_d = f"{top_dk} ({ag['dtmf_counts'][top_dk]}x)"
            recipient_stats.append({
                "target_type": ag["target_type"],
                "target_number": ag["target_number"],
                "target_name": ag["target_name"],
                "total_calls": tc,
                "total_attempts": ag["total_attempts"],
                "answered_calls": ans,
                "missed_calls": mis,
                "dtmf_calls": ag["dtmf_calls"],
                "answer_rate": rate,
                "avg_ring_sec": avg_r,
                "top_dtmf": top_d,
            })

        top_answered = sorted(
            [x for x in recipient_stats if x["answered_calls"] > 0],
            key=lambda x: (-x["answered_calls"], -x["answer_rate"], x["target_name"]),
        )[:5]
        top_missed = sorted(
            [x for x in recipient_stats if x["missed_calls"] > 0],
            key=lambda x: (-x["missed_calls"], x["answer_rate"], x["target_name"]),
        )[:5]
        fastest_responders = sorted(
            [x for x in recipient_stats if x["avg_ring_sec"] is not None],
            key=lambda x: (x["avg_ring_sec"], -x["answered_calls"]),
        )[:5]

        overall_rate = round((total_answered / total_rec_outcomes) * 100, 1) if total_rec_outcomes > 0 else 0.0
        return {
            "summary": {
                "total_runs": len(runs_out),
                "total_recipients": total_rec_outcomes,
                "answered": total_answered,
                "missed": total_missed,
                "answer_rate": overall_rate,
                "dtmf_count": total_dtmf,
            },
            "runs": runs_out,
            "recipient_stats": sorted(recipient_stats, key=lambda x: (-x["total_calls"], -x["answered_calls"])),
            "rankings": {
                "top_answered": top_answered,
                "top_missed": top_missed,
                "fastest_responders": fastest_responders,
                "dtmf_distribution": sorted(dtmf_global.values(), key=lambda x: (-x["count"], x["digit"])),
            },
        }
