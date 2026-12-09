import asyncio
import datetime
import json
import re
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select

from backend.database.config import AsyncSessionLocal
from backend.database.models import Call, EventLog, PBXQueue, SystemUser

_ALERT_TASK: Optional[asyncio.Task] = None
# Cooldown map: (tenant_id, queue_ext) -> last UTC alert timestamp
_LAST_ALERT_SENT_AT: Dict[Tuple[str, str], datetime.datetime] = {}


def _norm_tid(tid: Optional[str]) -> str:
    s = str(tid or "tenant-default").strip().lower()
    if s in ("", "default", "tenant-default", "all", "global"):
        return "tenant-default"
    return s


def _extract_supervisor_contacts(supervisors_raw: Any, users_by_id: dict, users_by_ext: dict) -> List[Dict[str, str]]:
    if isinstance(supervisors_raw, str):
        try:
            supervisors_raw = json.loads(supervisors_raw)
        except Exception:
            supervisors_raw = []
    if not isinstance(supervisors_raw, list):
        return []

    seen = set()
    contacts: List[Dict[str, str]] = []
    for item in supervisors_raw:
        uid = ""
        ext = ""
        if isinstance(item, dict):
            uid = str(item.get("user_id") or item.get("id") or "").strip()
            ext = str(item.get("extension") or "").strip()
        else:
            tok = str(item or "").strip()
            uid = tok
            ext = tok

        u_obj = users_by_id.get(uid) or users_by_ext.get(ext) or users_by_ext.get(uid)
        if not u_obj:
            continue
        key = str(u_obj.get("id") or u_obj.get("extension") or "")
        if not key or key in seen:
            continue
        seen.add(key)
        contacts.append({
            "name": str(u_obj.get("full_name") or u_obj.get("extension") or "Yönetici"),
            "email": str(u_obj.get("email") or "").strip(),
            "gsm": str(u_obj.get("gsm_number") or "").strip(),
        })
    return contacts


async def _scan_wallboard_alerts_once() -> None:
    now_utc = datetime.datetime.utcnow()
    # Turkey UTC+3 midnight in UTC
    now_tr = now_utc + datetime.timedelta(hours=3)
    today_start_utc = now_tr.replace(hour=0, minute=0, second=0, microsecond=0) - datetime.timedelta(hours=3)
    active_wait_cutoff = now_utc - datetime.timedelta(hours=2)

    async with AsyncSessionLocal() as session:
        res_q = await session.execute(select(PBXQueue))
        all_queues = list(res_q.scalars().all())
        enabled_queues = [
            q for q in all_queues
            if getattr(q, "is_active", True) is not False and bool(getattr(q, "wallboard_alert_enabled", False))
        ]
        if not enabled_queues:
            return

        res_u = await session.execute(select(SystemUser))
        all_users = list(res_u.scalars().all())
        users_by_tenant: Dict[str, Tuple[dict, dict]] = {}
        for u in all_users:
            tid = _norm_tid(getattr(u, "tenant_id", None))
            by_id, by_ext = users_by_tenant.setdefault(tid, ({}, {}))
            u_dict = {
                "id": u.id,
                "extension": str(u.extension or "").strip(),
                "full_name": str(u.full_name or "").strip(),
                "email": str(u.email or "").strip(),
                "gsm_number": str(u.gsm_number or "").strip(),
            }
            by_id[str(u.id)] = u_dict
            if u_dict["extension"]:
                by_ext[u_dict["extension"]] = u_dict

        res_calls = await session.execute(
            select(Call).where(Call.start_time >= today_start_utc)
        )
        today_calls = list(res_calls.scalars().all())

        for q in enabled_queues:
            q_ext = str(getattr(q, "extension", "") or "").strip()
            if not q_ext:
                continue
            q_name = str(getattr(q, "name", "") or f"Kuyruk {q_ext}").strip()
            q_tid = _norm_tid(getattr(q, "tenant_id", None))
            cooldown_min = max(1, min(1440, int(getattr(q, "wallboard_alert_cooldown_min", 15) or 15)))
            last_sent = _LAST_ALERT_SENT_AT.get((q_tid, q_ext))
            if last_sent and (now_utc - last_sent).total_seconds() < cooldown_min * 60:
                continue

            min_sla_pct = max(0, min(100, int(getattr(q, "wallboard_alert_min_sla_pct", 80) or 0)))
            max_waiting = max(0, int(getattr(q, "wallboard_alert_max_waiting", 5) or 0))
            max_wait_sec = max(0, int(getattr(q, "wallboard_alert_max_wait_sec", 60) or 0))
            channels_mode = str(getattr(q, "wallboard_alert_channels", "both") or "both").strip().lower()

            sa_enabled = bool(getattr(q, "short_abandon_enabled", False))
            sa_thr_sec = max(1, int(getattr(q, "short_abandon_threshold_sec", 10) or 10))
            sla_target_sec = 20

            q_waiting = 0
            longest_wait = 0
            q_offered = 0
            q_short_abandoned = 0
            q_answered_in_sla = 0

            for c in today_calls:
                if _norm_tid(getattr(c, "tenant_id", None)) != q_tid:
                    continue
                c_callee = str(getattr(c, "callee_number", "") or "").strip()
                c_hsrc = str(getattr(c, "hangup_source", "") or "").strip()
                is_this_q = (c_callee == q_ext) or c_hsrc.startswith(f"queue:{q_ext}:") or (c_hsrc == f"queue:{q_ext}")
                if not is_this_q:
                    continue

                q_offered += 1
                st_l = str(getattr(c, "status", "") or "").strip().lower()
                c_start = getattr(c, "start_time", None)
                c_end = getattr(c, "end_time", None)
                c_ans = getattr(c, "answered_at", None)

                # Currently waiting in queue
                if c_end is None and c_ans is None and st_l in ("in_progress", "ringing", "queued") and c_start and c_start >= active_wait_cutoff:
                    q_waiting += 1
                    w_sec = max(0, int((now_utc - c_start.replace(tzinfo=None)).total_seconds()))
                    if w_sec > longest_wait:
                        longest_wait = w_sec
                elif st_l in ("completed", "transferred", "answered") or c_ans is not None:
                    if c_start and c_ans:
                        ans_wait = max(0, int((c_ans.replace(tzinfo=None) - c_start.replace(tzinfo=None)).total_seconds()))
                    else:
                        ans_wait = 0
                    if ans_wait <= sla_target_sec:
                        q_answered_in_sla += 1
                elif st_l in ("no_answer", "missed", "abandoned", "cancelled", "busy", "failed"):
                    if sa_enabled and c_start and c_end:
                        ab_wait = max(0, int((c_end.replace(tzinfo=None) - c_start.replace(tzinfo=None)).total_seconds()))
                        if ab_wait < sa_thr_sec:
                            q_short_abandoned += 1

            net_offered = max(0, q_offered - q_short_abandoned)
            cur_sla_pct = round((q_answered_in_sla / net_offered) * 100.0, 1) if net_offered > 0 else 100.0

            breaches: List[str] = []
            if max_waiting > 0 and q_waiting >= max_waiting:
                breaches.append(f"Bekleyen Çağrı: {q_waiting} (Eşik: {max_waiting})")
            if max_wait_sec > 0 and longest_wait >= max_wait_sec:
                breaches.append(f"En Uzun Bekleme: {longest_wait} sn (Eşik: {max_wait_sec} sn)")
            if min_sla_pct > 0 and net_offered >= 3 and cur_sla_pct < min_sla_pct:
                breaches.append(f"Günlük SLA: %{cur_sla_pct} (Alt Eşik: %{min_sla_pct})")

            if not breaches:
                continue

            by_id, by_ext = users_by_tenant.get(q_tid, ({}, {}))
            sup_contacts = _extract_supervisor_contacts(getattr(q, "supervisors", None), by_id, by_ext)
            if not sup_contacts:
                continue

            _LAST_ALERT_SENT_AT[(q_tid, q_ext)] = now_utc
            tr_clock = now_tr.strftime("%H:%M")
            breach_lines = "\n".join(f"• {b}" for b in breaches)
            wa_msg = (
                f"⚠️ *Wallboard Kuyruk Alarmı — {q_name} ({q_ext})*\n"
                f"Saat: {tr_clock}\n\n"
                f"{breach_lines}\n\n"
                f"📊 Anlık Bekleyen: {q_waiting} | Günlük SLA: %{cur_sla_pct} ({net_offered} çağrı)"
            )
            email_subj = f"[Nornia Wallboard Alarm] {q_name} ({q_ext}) — Eşik Aşıldı"
            email_body = (
                f"<h3>Wallboard Proaktif Eşik Alarmı — {q_name} ({q_ext})</h3>"
                f"<p><b>Saat:</b> {tr_clock}</p>"
                f"<ul>{''.join(f'<li><b>{b}</b></li>' for b in breaches)}</ul>"
                f"<p>Anlık Bekleyen: <b>{q_waiting}</b> | En Uzun Bekleme: <b>{longest_wait} sn</b> | Günlük SLA: <b>%{cur_sla_pct}</b></p>"
            )

            sent_targets = []
            for sc in sup_contacts:
                if channels_mode in ("both", "whatsapp") and sc.get("gsm"):
                    gsm_digits = re.sub(r"\D", "", sc["gsm"])
                    if len(gsm_digits) >= 10:
                        try:
                            from backend.services.whatsapp_service import send_whatsapp_message
                            await send_whatsapp_message(sc["gsm"], wa_msg)
                            sent_targets.append(f"WA:{sc['name']}")
                        except Exception as e_wa:
                            print(f"[WallboardAlert WA Warning]: {e_wa}")
                if channels_mode in ("both", "email") and sc.get("email") and "@" in sc["email"]:
                    try:
                        from backend.services.email_service import send_email_message
                        await asyncio.to_thread(send_email_message, sc["email"], email_subj, email_body)
                        sent_targets.append(f"Mail:{sc['name']}")
                    except Exception as e_em:
                        print(f"[WallboardAlert Email Warning]: {e_em}")

            try:
                session.add(
                    EventLog(
                        tenant_id=q_tid,
                        event_type="WALLBOARD_ALERT",
                        severity="warning",
                        source="wallboard_alert_service",
                        message=f"[{q_name} ({q_ext})] {' | '.join(breaches)} -> {', '.join(sent_targets) or 'Alıcı yok'}",
                    )
                )
                await session.commit()
            except Exception:
                pass


async def _wallboard_alert_monitor_loop() -> None:
    print("[WallboardAlert] Proaktif kuyruk eşik alarm motoru başlatıldı (30s tarama).")
    while True:
        try:
            await _scan_wallboard_alerts_once()
        except Exception as err:
            print(f"[WallboardAlert Monitor Warning]: {err}")
        await asyncio.sleep(30.0)


def start_wallboard_alert_monitor() -> None:
    global _ALERT_TASK
    if _ALERT_TASK is not None and not _ALERT_TASK.done():
        return
    try:
        _ALERT_TASK = asyncio.create_task(_wallboard_alert_monitor_loop())
    except Exception as e:
        print(f"[WallboardAlert Startup Error]: {e}")
