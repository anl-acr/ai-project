"""
Per-Call Technical Trace Archive & Chronology Builder Service.

Captures lightweight, gzipped SIP signaling packets (NO RTP media -> ~2.5-4 KB/call)
and filtered Asterisk / Dialplan log lines (~1-1.5 KB/call) into the dedicated
`call_technical_traces` table when a call ends, and constructs the exact second-by-second
`Tarih | İşlem | Bilgi` Call Chronology table for CDR Detail Inspection.
"""

from __future__ import annotations

import asyncio
from collections import deque
import datetime
import gzip
import json
import os
import re
import shutil
import subprocess
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

TR_TZ = datetime.timezone(datetime.timedelta(hours=3))
TR_WEEKDAYS = ("Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz")

# Rolling live `asterisk -r -n -vvvv` console ring buffer (zero disk I/O, ~1 MB RAM)
_AST_CONSOLE_RING: "deque[str]" = deque(maxlen=6000)
_AST_CONSOLE_LOCK = threading.Lock()
_AST_CONSOLE_THREAD: Optional[threading.Thread] = None

_ANSI_ESC_RE = re.compile(r"\x1b\[[0-9;]*m")
_AST_NOISE_SUBSTRS = (
    "-- Remote UNIX connection",
    "Connect attempt from '127.0.0.1' unable to authenticate",
    "res_security_log.c:",
    "OPTIONS sip:",
    "Asterisk comes with ABSOLUTELY NO WARRANTY",
    "Created by Mark Spencer",
    "This is free software",
    "Running as user ",
    "Running under group ",
    "Connected to Asterisk ",
    "=========================================================================",
)


def start_asterisk_console_collector() -> None:
    """
    Starts a single lightweight background thread attached to `asterisk -r -n -vvvv`
    (WITHOUT enabling pjsip logger -> zero OPTIONS spam) so every call gets verbatim
    `asterisk -rvvvv` CLI output archived cleanly at call end.
    """
    global _AST_CONSOLE_THREAD
    if _AST_CONSOLE_THREAD is not None and _AST_CONSOLE_THREAD.is_alive():
        return
    ast_bin = shutil.which("asterisk")
    if not ast_bin:
        return

    def _worker():
        while True:
            proc = None
            try:
                proc = subprocess.Popen(
                    [ast_bin, "-r", "-n", "-vvvv"],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    bufsize=0,
                )
                fd = proc.stdout.fileno()
                buf = ""
                while proc.poll() is None:
                    chunk = os.read(fd, 8192)
                    if not chunk:
                        break
                    buf += chunk.decode("utf-8", errors="replace")
                    while "\n" in buf:
                        raw_ln, buf = buf.split("\n", 1)
                        ln = _ANSI_ESC_RE.sub("", raw_ln.rstrip("\r"))
                        stripped = ln.strip()
                        if not stripped or stripped.endswith("*CLI>"):
                            continue
                        if any(ns in ln for ns in _AST_NOISE_SUBSTRS):
                            continue
                        with _AST_CONSOLE_LOCK:
                            _AST_CONSOLE_RING.append(ln[:800])
            except Exception:
                pass
            finally:
                if proc is not None:
                    try:
                        proc.terminate()
                    except Exception:
                        pass
            time.sleep(3.0)

    _AST_CONSOLE_THREAD = threading.Thread(target=_worker, name="asterisk-cli-trace-collector", daemon=True)
    _AST_CONSOLE_THREAD.start()


def _parse_dt_utc(val: Any) -> Optional[datetime.datetime]:
    if isinstance(val, datetime.datetime):
        if val.tzinfo is not None:
            return val.astimezone(datetime.timezone.utc).replace(tzinfo=None)
        return val
    if isinstance(val, (int, float)) and val > 1_000_000_000:
        try:
            return datetime.datetime.utcfromtimestamp(float(val))
        except Exception:
            return None
    if isinstance(val, str) and val.strip():
        s = val.strip().replace("Z", "+00:00")
        try:
            dt = datetime.datetime.fromisoformat(s)
            if dt.tzinfo is not None:
                return dt.astimezone(datetime.timezone.utc).replace(tzinfo=None)
            return dt
        except Exception:
            pass
    return None


def _format_tr_chronology_ts(val: Any) -> Tuple[str, float]:
    """Formats a UTC datetime/ISO string as 'DD.MM.YY Gün HH:MM:SS' (Turkey UTC+3) + sort key."""
    dt = _parse_dt_utc(val)
    if not dt:
        return ("—", 0.0)
    dt_tr = dt.replace(tzinfo=datetime.timezone.utc).astimezone(TR_TZ)
    wd = TR_WEEKDAYS[dt_tr.weekday()]
    return (dt_tr.strftime(f"%d.%m.%y {wd} %H:%M:%S"), dt.timestamp())


def build_call_chronology(
    call_dict: Dict[str, Any],
    transfer_details: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Constructs a clean second-by-second chronology array:
      [{"time": "12.12.26 Cmt 13:58:01", "action": "...", "info": "...", "category": "..."}]
    Works seamlessly for both newly archived calls and historical CDR calls.
    """
    td = transfer_details if isinstance(transfer_details, dict) else (
        call_dict.get("transfer_details") if isinstance(call_dict.get("transfer_details"), dict) else {}
    )
    caller = str(call_dict.get("caller_number") or "").strip() or "Bilinmeyen"
    callee = str(call_dict.get("callee_number") or "").strip() or ""
    agent_name = str(call_dict.get("agent_name") or "").strip()
    queue_name = str(call_dict.get("queue_name") or "").strip()
    status = str(call_dict.get("status") or "").strip().lower()
    hsrc = str(call_dict.get("hangup_source") or "").strip()
    talk_sec = int(call_dict.get("talk_duration") or 0)

    start_dt = _parse_dt_utc(call_dict.get("start_time"))
    ans_dt = _parse_dt_utc(call_dict.get("answered_at"))
    end_dt = _parse_dt_utc(call_dict.get("end_time"))

    rows: List[Tuple[float, int, Dict[str, Any]]] = []
    seq = 0

    def _add(ts_val: Any, action: str, info: str = "", category: str = "system"):
        nonlocal seq
        seq += 1
        t_str, sort_k = _format_tr_chronology_ts(ts_val)
        if sort_k == 0.0 and start_dt:
            t_str, sort_k = _format_tr_chronology_ts(start_dt)
        rows.append((
            sort_k,
            seq,
            {
                "time": t_str,
                "action": str(action or "").strip(),
                "info": str(info or "").strip(),
                "category": category,
            },
        ))

    # 1. Call entry
    is_internal = caller.isdigit() and len(caller) <= 6 and callee.isdigit() and len(callee) <= 6
    is_outbound = caller.isdigit() and len(caller) <= 6 and (not is_internal)
    if hsrc.startswith("ai_concierge:") or isinstance(td.get("ai_concierge"), dict):
        ac = td.get("ai_concierge") or {}
        _add(
            start_dt,
            f"Yönetici AI Sekreter ({ac.get('exec_name') or caller}) dış arama başlattı → {ac.get('target_name') or callee}",
            str(ac.get("exec_ext") or caller),
            "ai",
        )
    elif is_internal:
        _add(start_dt, f"Dahili {caller} → Dahili {callee} araması başlatıldı.", callee, "start")
    elif is_outbound:
        _add(start_dt, f"Dahili {caller} dış arama başlattı → {callee}", caller, "start")
    else:
        did_part = f" ({callee})" if callee else ""
        _add(start_dt, f"{caller} numarasından yeni çağrı geldi.{did_part}", callee, "start")

    # 2. CallFlow / IVR Scenario Trace (supports both `call_dict.callflow_trace`, `td.callflow_trace`, and `call_dict.ivr_events`)
    raw_cf = call_dict.get("callflow_trace") or td.get("callflow_trace")
    if isinstance(raw_cf, str) and raw_cf.strip().startswith("{"):
        try:
            raw_cf = json.loads(raw_cf)
        except Exception:
            raw_cf = {}
    cf_trace = raw_cf if isinstance(raw_cf, dict) else {}
    wf_name = str(cf_trace.get("workflow_name") or "").strip()
    wf_id = str(cf_trace.get("workflow_id") or "").strip()
    cf_events = cf_trace.get("events") if isinstance(cf_trace.get("events"), list) else (
        cf_trace.get("steps") if isinstance(cf_trace.get("steps"), list) else []
    )
    if wf_name:
        first_cf_ts = (cf_events[0].get("ts") or cf_events[0].get("timestamp")) if cf_events and isinstance(cf_events[0], dict) else (
            (start_dt + datetime.timedelta(seconds=1)) if start_dt else None
        )
        _add(first_cf_ts, f"Arama Akışı (Senaryo): {wf_name}", wf_id[:12] if wf_id else "", "ivr")

    seen_ivr_keys = set()
    for ev in cf_events:
        if not isinstance(ev, dict):
            continue
        ev_ts = ev.get("ts") or ev.get("timestamp") or start_dt
        ev_type = str(ev.get("type") or ev.get("node_type") or "").strip().lower()
        ev_lbl = str(ev.get("label") or ev.get("node_label") or ev.get("name") or "").strip()
        ev_digit = str(ev.get("digit") or ev.get("dtmf") or "").strip()
        ev_tgt = str(ev.get("target") or ev.get("target_label") or ev.get("value") or "").strip()
        ev_detail = str(ev.get("detail") or ev.get("message") or "").strip()
        seen_ivr_keys.add(f"{ev_lbl.lower()}|{ev_digit}")

        if ev_digit:
            menu_ref = ev_lbl or "Karşılama Menüsü"
            dest_txt = f" → {ev_tgt}" if ev_tgt else ""
            _add(ev_ts, f"Menü İşlem ({menu_ref}) — {ev_digit} TUŞLADI{dest_txt}", ev_tgt or ev_digit, "dtmf")
        elif ev_type in ("ivr", "menu", "interactive_menu", "gather"):
            _add(ev_ts, f"Karşılama Menüsü: {ev_lbl or 'IVR Menüsü'}", ev_detail, "ivr")
        elif ev_type in ("announcement", "playback"):
            _add(ev_ts, f"Anons Dinletildi: {ev_lbl or ev_tgt or 'Anons'}", ev_detail, "ivr")
        elif ev_type in ("time_condition", "work_hours"):
            _add(ev_ts, f"Zaman Koşulu Kontrolü: {ev_lbl or 'Mesai Saati'}" + (f" ({ev_detail})" if ev_detail else ""), ev_tgt, "ivr")
        elif ev_type in ("ai", "ai_agent"):
            _add(ev_ts, f"AI Temsilci Devraldı: {ev_lbl or ev_tgt or agent_name or 'AI Asistan'}", ev_tgt, "ai")
        elif ev_type in ("queue", "acd_queue"):
            _add(ev_ts, f"Kuyruğa Yönlendirildi: {ev_lbl or ev_tgt or queue_name}", ev_tgt or queue_name, "queue")
        elif ev_type in ("ring_group",):
            _add(ev_ts, f"Çalma Grubuna Yönlendirildi: {ev_lbl or ev_tgt}", ev_tgt, "queue")
        elif ev_type in ("extension", "user", "transfer", "forward"):
            _add(ev_ts, f"Aboneye Yönlendirildi: {ev_lbl or ev_tgt}", ev_tgt, "route")
        elif ev_lbl or ev_detail:
            _add(ev_ts, f"{ev_lbl or 'Akış Adımı'}" + (f" — {ev_detail}" if ev_detail else ""), ev_tgt, "ivr")

    # Supplement from `call_dict.ivr_events` if present (menu entries & DTMF keypresses)
    raw_ivr_ev = call_dict.get("ivr_events")
    if isinstance(raw_ivr_ev, list):
        for iev in raw_ivr_ev:
            if not isinstance(iev, dict):
                continue
            imenu = str(iev.get("menu_name") or iev.get("node_name") or iev.get("workflow_name") or "").strip()
            idig = str(iev.get("digit") or iev.get("pressed") or iev.get("key") or "").strip()
            itgt = str(iev.get("target") or iev.get("target_name") or iev.get("routed_to") or "").strip()
            its = iev.get("timestamp") or iev.get("ts") or start_dt
            ik = f"{imenu.lower()}|{idig}"
            if ik in seen_ivr_keys:
                continue
            seen_ivr_keys.add(ik)
            if idig:
                dest_t = f" → {itgt}" if itgt else ""
                _add(its, f"Menü İşlem ({imenu or 'IVR'}) — {idig} TUŞLADI{dest_t}", itgt or idig, "dtmf")
            elif imenu:
                _add(its, f"Karşılama Menüsü: {imenu}", itgt, "ivr")

    trunk_nm = str(call_dict.get("trunk_name") or "").strip()
    if trunk_nm:
        _add(start_dt, f"Dış Hat (Trunk): {trunk_nm}", trunk_nm, "route")

    # 3. Queue Journey (ACD Queue Entry -> Ring Attempts -> Agent Answer / Abandon)
    q_journey = td.get("queue_journey") if isinstance(td.get("queue_journey"), dict) else {}
    q_entered = False
    if q_journey:
        q_nm = str(q_journey.get("queue_name") or queue_name or "").strip()
        q_ent_ts = q_journey.get("entered_at") or q_journey.get("join_time") or start_dt
        if q_nm or q_journey.get("entered_at"):
            q_entered = True
            _add(q_ent_ts, f"Kuyruğa girdi ({q_nm or 'Kuyruk'})", q_nm, "queue")
        for att in (q_journey.get("attempts") or q_journey.get("ring_attempts") or []):
            if not isinstance(att, dict):
                continue
            a_ext = str(att.get("extension") or att.get("agent_ext") or "").strip()
            a_nm = str(att.get("agent_name") or att.get("name") or "").strip()
            a_st = str(att.get("status") or att.get("result") or "").strip().lower()
            a_ring = int(att.get("ring_sec") or att.get("ring_seconds") or att.get("duration") or 0)
            a_ts = att.get("started_at") or att.get("ts") or q_ent_ts
            who = f"{a_nm} ({a_ext})" if (a_nm and a_ext and a_ext not in a_nm) else (a_nm or a_ext or "Temsilci")
            if a_st in ("answered", "connect", "completed"):
                _add(
                    att.get("answered_at") or a_ts,
                    f"Temsilci {a_ring} sn'de Cevapladı ({who})" if a_ring > 0 else f"Temsilci Cevapladı ({who})",
                    a_ext or who,
                    "answer",
                )
            else:
                reason_lbl = "Meşgul" if a_st == "busy" else ("Cevapsız" if a_st in ("no_answer", "ringnoanswer", "timeout") else (a_st or "Yanıtsız"))
                _add(
                    a_ts,
                    f"Temsilci Çaldırıldı → {reason_lbl} ({who}, {a_ring} sn)" if a_ring > 0 else f"Temsilci Çaldırıldı → {reason_lbl} ({who})",
                    a_ext or who,
                    "ring",
                )
    elif queue_name:
        q_entered = True
        _add((start_dt + datetime.timedelta(seconds=1)) if start_dt else None, f"Kuyruğa girdi ({queue_name})", queue_name, "queue")

    # 4. Personal AI Secretary / AI Concierge / AI Agent summary step
    if isinstance(td.get("personal_ai_secretary"), dict):
        ps = td["personal_ai_secretary"]
        _add(
            ps.get("created_at") or ans_dt or start_dt,
            f"Kişisel AI Sekreter Devraldı ({ps.get('target_name') or ps.get('target_extension') or ''})",
            str(ps.get("target_extension") or ""),
            "ai",
        )
    elif td.get("ai_agent_handled") and not any(r[2].get("category") == "ai" for r in rows):
        _add(ans_dt or start_dt, f"AI Temsilci Devraldı ({agent_name or 'AI Asistan'})", agent_name, "ai")

    # 5. Pickup / Direct Answer (if not already logged inside queue_journey attempts)
    already_has_answer = any(r[2].get("category") == "answer" for r in rows)
    if hsrc.startswith("pickup:"):
        p_parts = hsrc.split(":")
        picker_ext = p_parts[1] if len(p_parts) > 1 else ""
        _add(ans_dt or start_dt, f"Çağrı Toplama (*8) ile Dahili {picker_ext} tarafından çekildi", picker_ext, "answer")
        already_has_answer = True
    elif ans_dt and not already_has_answer:
        ring_diff = max(0, int((ans_dt - start_dt).total_seconds())) if start_dt else 0
        who_ans = agent_name or callee
        if is_outbound:
            _add(ans_dt, f"Karşı taraf {ring_diff} sn'de cevapladı ({callee})", callee, "answer")
        else:
            _add(
                ans_dt,
                f"Temsilci {ring_diff} sn'de Cevapladı ({who_ans})" if who_ans else f"Çağrı {ring_diff} sn'de Cevapladı",
                callee if (callee.isdigit() and len(callee) <= 6) else agent_name,
                "answer",
            )

    # 6. Transfer Chain & Device Flips
    for hop in (td.get("transfer_chain") or []):
        if not isinstance(hop, dict):
            continue
        h_ts = hop.get("timestamp") or hop.get("ts") or ans_dt or start_dt
        fr = str(hop.get("from_name") or hop.get("from_ext") or "").strip()
        to = str(hop.get("to_name") or hop.get("target_name") or hop.get("to_ext") or hop.get("target_ext") or "").strip()
        to_ext = str(hop.get("to_ext") or hop.get("target_ext") or "").strip()
        ttype = str(hop.get("type") or "").strip().lower()
        lbl_t = "AI Aktarımı" if ttype == "ai_transfer" else ("Kontrollü Transfer" if "attended" in ttype else "Transfer")
        _add(h_ts, f"{lbl_t}: {fr or 'Sistem'} → {to or to_ext}", to_ext or to, "transfer")

    for df in (td.get("device_flips") or []):
        if not isinstance(df, dict):
            continue
        _add(
            df.get("timestamp") or ans_dt or start_dt,
            f"Cihaz Değiştirildi (Call Flip): {df.get('from_device') or 'Cihaz'} → {df.get('to_device') or 'Yeni Cihaz'}",
            str(df.get("extension") or ""),
            "transfer",
        )

    # 7. Call End
    if end_dt or status:
        who_end = "Görüşme"
        ended_by_s = str(call_dict.get("ended_by") or "").strip().lower()
        h_low = hsrc.lower()
        if ended_by_s.startswith("ext:"):
            who_end = f"Temsilci ({ended_by_s.split(':', 1)[1]})"
        elif ended_by_s in ("customer", "caller") or "customer" in h_low or "caller" in h_low:
            who_end = "Arayan Taraf"
        elif ended_by_s in ("agent", "callee") or "agent" in h_low or "callee" in h_low:
            who_end = "Temsilci"
        elif "ai_concierge" in h_low:
            who_end = "AI Concierge"
        elif ended_by_s == "ai" or "ai" in h_low:
            who_end = "AI Asistan"
        elif ended_by_s == "system":
            who_end = "Sistem"

        status_tr = {
            "completed": "Görüşme Sonlandı",
            "transferred": "Transfer ile Tamamlandı",
            "no_answer": "Cevapsız Sonlandı",
            "missed": "Cevapsız Sonlandı",
            "busy": "Hat Meşgul",
            "cancelled": "Arayan Tarafından İptal Edildi",
            "abandoned": "Kuyrukta Terk Edildi",
            "voicemail": "Sesli Mesaja Düştü",
            "failed": "Çağrı Başarısız Oldu",
            "blocked": "Güvenlik / Kural Tarafından Engellendi",
        }.get(status, "Çağrı Sonlandı")

        dur_txt = f". Çağrı {talk_sec} sn sürdü." if talk_sec > 0 else "."
        end_info = ""
        if callee.isdigit() and len(callee) <= 6:
            end_info = callee
        elif caller.isdigit() and len(caller) <= 6:
            end_info = caller
        _add(end_dt or ans_dt or start_dt, f"{who_end} — {status_tr}{dur_txt}", end_info, "end")

    rows.sort(key=lambda item: (item[0], item[1]))
    return [r[2] for r in rows]


_CH_TOKEN_RE = re.compile(r"(?:PJSIP|SIP|Local)/[^\s\",'()<>]+", re.IGNORECASE)
_BRIDGE_TOKEN_RE = re.compile(r"<([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})>")
_CALLREF_TOKEN_RE = re.compile(r"\[C-[0-9a-fA-F]+\]")
_THREAD_ID_RE = re.compile(r"(?:VERBOSE|WARNING|ERROR|NOTICE)\[(\d+)\]")


def _filter_console_lines_for_call(
    all_lines: List[str],
    seed_tokens: List[str],
    max_lines: int = 850,
) -> List[str]:
    """
    Performs multi-hop call-graph expansion over verbatim `asterisk -rvvvv` lines:
      1. Finds the call's primary channel from `call_id` / `uniqueid` / `channel` seeds.
      2. Expands across spawned child channels (`Local/...;1`, `Local/...;2`, `PJSIP/agent-...`),
         `basic-bridge <uuid>`, and Asterisk call-refs (`[C-xxxxxxxx]`).
      3. Preserves immediate continuation lines (`-- Goto (...)`, `-- Channel will hangup at ...`,
         `== MixMonitor close filestream`, `> 0x... -- Strict RTP ...`) belonging to the same call.
    """
    if not all_lines or not seed_tokens:
        return []

    tokens = set(t for t in seed_tokens if t and len(t) >= 5)
    # Normalize Local/...;1 / ;2 to base channel stem so both halves match!
    def _add_chan_token(ch_str: str):
        c = str(ch_str or "").strip().rstrip(".,;:")
        if not c or len(c) < 6:
            return
        # Skip generic dial strings like Local/1000@queue_agent_ring/n without unique suffix
        if c.endswith("/n") or "-" not in c:
            return
        base = c.split(";")[0]
        if len(base) >= 6:
            tokens.add(base)

    # Multi-pass token discovery (3 passes covers Trunk -> Local/Queue -> Agent PJSIP -> Bridge)
    for _pass in range(3):
        prev_cnt = len(tokens)
        for ln in all_lines:
            if not any(tok in ln for tok in tokens):
                continue
            for m_ch in _CH_TOKEN_RE.findall(ln):
                _add_chan_token(m_ch)
            for m_br in _BRIDGE_TOKEN_RE.findall(ln):
                tokens.add(m_br)
            for m_cr in _CALLREF_TOKEN_RE.findall(ln):
                tokens.add(m_cr)
        if len(tokens) == prev_cnt:
            break

    # Collect matching lines in exact chronological order (+ immediate continuation & sandwiched WARNING/ERROR lines)
    matched: List[str] = []
    matched_idx_set = set()
    n_all = len(all_lines)
    for idx, ln in enumerate(all_lines):
        if any(tok in ln for tok in tokens):
            matched_idx_set.add(idx)
            # Capture immediate Asterisk CLI continuation lines right below a matched line
            j = idx + 1
            while j < n_all and j <= idx + 4:
                nxt = all_lines[j]
                nxt_s = nxt.strip()
                if (
                    nxt_s.startswith("-- Goto (")
                    or nxt_s.startswith("-- Channel will hangup at ")
                    or nxt_s.startswith("== MixMonitor close filestream")
                    or nxt_s.startswith("-- Called ")
                    or nxt_s.startswith("> 0x")
                ):
                    matched_idx_set.add(j)
                    j += 1
                elif (
                    ("WARNING[" in nxt_s or "ERROR[" in nxt_s)
                    and j + 1 < n_all
                    and any(tok in all_lines[j + 1] for tok in tokens)
                ):
                    matched_idx_set.add(j)
                    for m_cr in _CALLREF_TOKEN_RE.findall(nxt):
                        tokens.add(m_cr)
                    j += 1
                else:
                    break

    for idx in sorted(matched_idx_set):
        matched.append(all_lines[idx])

    if len(matched) > max_lines:
        half = max_lines // 2
        matched = matched[:half] + [f"    ... ({len(matched) - max_lines} ara satır kısaltıldı) ..."] + matched[-half:]
    return matched


def extract_asterisk_logs_for_call(
    call_id: str,
    uniqueid: str = "",
    linkedid: str = "",
    channel: str = "",
    peer_channel: str = "",
    caller: str = "",
    callee: str = "",
    max_lines: int = 850,
) -> List[str]:
    """
    Collects verbatim `asterisk -rvvvv` console output for a specific call from the live
    Asterisk CLI ring buffer (primary, full verbose dialplan trace) with `/var/log/asterisk/full`
    file fallback. Expands across primary channel, child `Local/` legs, agent `PJSIP/` legs,
    bridges, and `[C-...]` call references.
    """
    seed_tokens: List[str] = []
    for tok in (call_id, uniqueid, linkedid, channel, peer_channel):
        t = str(tok or "").strip()
        if t and len(t) >= 6 and t not in seed_tokens:
            seed_tokens.append(t)
    for ch in (channel, peer_channel):
        c_s = str(ch or "").strip().split(";")[0]
        if c_s and len(c_s) >= 6 and c_s not in seed_tokens:
            seed_tokens.append(c_s)

    if not seed_tokens:
        return []

    # 1. Primary source: live `asterisk -r -n -vvvv` console ring buffer
    with _AST_CONSOLE_LOCK:
        ring_snapshot = list(_AST_CONSOLE_RING)
    if ring_snapshot:
        cli_matched = _filter_console_lines_for_call(ring_snapshot, seed_tokens, max_lines=max_lines)
        if cli_matched:
            return cli_matched

    # 2. Fallback source: tail (~3 MB) of Asterisk log files
    log_candidates = [
        "/var/log/asterisk/full",
        "/var/log/asterisk/messages",
        "/opt/ai-project/logs/asterisk.log",
    ]
    for path in log_candidates:
        if not os.path.isfile(path):
            continue
        try:
            fsize = os.path.getsize(path)
            read_bytes = min(fsize, 3 * 1024 * 1024)
            with open(path, "rb") as f:
                if fsize > read_bytes:
                    f.seek(fsize - read_bytes)
                raw = f.read().decode("utf-8", errors="replace")
            file_lines = [
                _ANSI_ESC_RE.sub("", ln.rstrip("\r"))
                for ln in raw.splitlines()
                if ln.strip() and not any(ns in ln for ns in _AST_NOISE_SUBSTRS)
            ]
            file_matched = _filter_console_lines_for_call(file_lines, seed_tokens, max_lines=max_lines)
            if file_matched:
                return file_matched
        except Exception:
            continue

    return []


def _gzip_json(obj: Any) -> Optional[bytes]:
    if not obj:
        return None
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return gzip.compress(raw, compresslevel=6)


def _gunzip_json(blob: Optional[bytes], default: Any) -> Any:
    if not blob:
        return default
    try:
        return json.loads(gzip.decompress(blob).decode("utf-8", errors="replace"))
    except Exception:
        return default


async def capture_and_store_call_technical_trace(
    call_id: str,
    call_snapshot: Dict[str, Any],
    uniqueid: str = "",
    linkedid: str = "",
    channel: str = "",
    peer_channel: str = "",
    dialstatus: str = "",
    hangupcause: str = "",
) -> Dict[str, Any]:
    """
    Background non-blocking archiver called from `end_call_endpoint`.
    Snapshots matched SIP signaling packets (NO RTP) + filtered Asterisk logs + chronology,
    gzips them, and persists into `call_technical_traces`.
    """
    cid = str(call_id or "").strip()
    if not cid:
        return {"ok": False}

    # Short grace pause so final BYE / 200 OK SIP frames & Asterisk log flush settle
    await asyncio.sleep(0.65)

    tenant_id = str(call_snapshot.get("tenant_id") or "tenant-default").strip() or "tenant-default"
    caller = str(call_snapshot.get("caller_number") or "").strip()
    callee = str(call_snapshot.get("callee_number") or "").strip()

    # 1. Resolve Asterisk uniqueid / linkedid if not passed directly
    if not uniqueid:
        try:
            from backend.services.ami_manager import call_id_to_asterisk_id, uniqueid_to_linkedid
            uniqueid = str(call_id_to_asterisk_id.get(cid) or "").strip()
            if uniqueid and not linkedid:
                linkedid = str(uniqueid_to_linkedid.get(uniqueid) or "").strip()
        except Exception:
            pass

    # 2. Match SIP signaling packets from SipTrapper (NO RTP!)
    sip_res: Dict[str, Any] = {"sip_call_ids": [], "nodes": [], "messages": []}
    try:
        from backend.services.sip_trapper import sip_trapper
        sip_res = sip_trapper.find_packets_for_cdr_call(
            call_id=cid,
            caller=caller,
            callee=callee,
            uniqueid=uniqueid,
            linkedid=linkedid,
            channel=channel,
            max_packets=80,
        )
    except Exception as e_sip:
        print(f"[Call Technical Trace SIP Capture Warning]: {e_sip}")

    # 3. Extract filtered Asterisk logs in worker thread
    ast_lines: List[str] = []
    try:
        ast_lines = await asyncio.to_thread(
            extract_asterisk_logs_for_call,
            cid,
            uniqueid,
            linkedid,
            channel,
            peer_channel,
            caller,
            callee,
        )
    except Exception as e_log:
        print(f"[Call Technical Trace Asterisk Log Warning]: {e_log}")

    # Add concise summary header line if Asterisk file isn't mounted locally (e.g. dev/Docker)
    if not ast_lines:
        now_s = datetime.datetime.now(TR_TZ).strftime("%Y-%m-%d %H:%M:%S")
        ast_lines = [
            f"[{now_s}] [Nornia Trace] CallID={cid} Uniqueid={uniqueid or '-'} Caller={caller} Callee={callee} Channel={channel or '-'} Peer={peer_channel or '-'} DialStatus={dialstatus or '-'} HangupCause={hangupcause or '-'}"
        ]

    # 4. Build structured chronology
    chronology = build_call_chronology(call_snapshot)

    sip_msgs = sip_res.get("messages") or []
    sip_gz = _gzip_json(sip_msgs) if sip_msgs else None
    logs_gz = _gzip_json(ast_lines) if ast_lines else None
    stored_bytes = (len(sip_gz) if sip_gz else 0) + (len(logs_gz) if logs_gz else 0)

    # 5. Upsert into `call_technical_traces`
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import CallTechnicalTrace
        async with AsyncSessionLocal() as db:
            existing = await db.get(CallTechnicalTrace, cid)
            if existing:
                if sip_gz and len(sip_msgs) >= int(existing.sip_packet_count or 0):
                    existing.sip_call_ids = sip_res.get("sip_call_ids") or []
                    existing.sip_nodes = sip_res.get("nodes") or []
                    existing.sip_packet_count = len(sip_msgs)
                    existing.sip_packets_gz = sip_gz
                if logs_gz and len(ast_lines) >= int(existing.log_line_count or 0):
                    existing.log_line_count = len(ast_lines)
                    existing.asterisk_logs_gz = logs_gz
                existing.chronology = chronology
                existing.asterisk_uniqueid = uniqueid or existing.asterisk_uniqueid
                existing.channel = channel or existing.channel
                existing.peer_channel = peer_channel or existing.peer_channel
                existing.stored_bytes = (len(existing.sip_packets_gz) if existing.sip_packets_gz else 0) + (
                    len(existing.asterisk_logs_gz) if existing.asterisk_logs_gz else 0
                )
            else:
                db.add(CallTechnicalTrace(
                    call_id=cid,
                    tenant_id=tenant_id,
                    asterisk_uniqueid=uniqueid,
                    channel=channel,
                    peer_channel=peer_channel,
                    sip_call_ids=sip_res.get("sip_call_ids") or [],
                    sip_nodes=sip_res.get("nodes") or [],
                    sip_packet_count=len(sip_msgs),
                    sip_packets_gz=sip_gz,
                    log_line_count=len(ast_lines),
                    asterisk_logs_gz=logs_gz,
                    chronology=chronology,
                    stored_bytes=stored_bytes,
                    created_at=datetime.datetime.utcnow(),
                ))
            await db.commit()
        return {"ok": True, "sip_packets": len(sip_msgs), "log_lines": len(ast_lines), "stored_bytes": stored_bytes}
    except Exception as db_e:
        print(f"[Call Technical Trace DB Save Warning]: {db_e}")
        return {"ok": False, "error": str(db_e)}


def deserialize_technical_trace_payload(
    call_dict: Dict[str, Any],
    trace_row: Any = None,
) -> Dict[str, Any]:
    """Builds the full API response payload for `GET /api/calls/{call_id}/technical-trace`."""
    chronology = build_call_chronology(call_dict)
    sip_packets: List[Dict[str, Any]] = []
    sip_nodes: List[str] = []
    sip_call_ids: List[str] = []
    asterisk_logs: List[str] = []
    stored_bytes = 0
    captured_at = None
    uniqueid = ""
    channel = ""
    peer_channel = ""

    if trace_row is not None:
        sip_packets = _gunzip_json(getattr(trace_row, "sip_packets_gz", None), [])
        asterisk_logs = _gunzip_json(getattr(trace_row, "asterisk_logs_gz", None), [])
        sip_nodes = list(getattr(trace_row, "sip_nodes", None) or [])
        sip_call_ids = list(getattr(trace_row, "sip_call_ids", None) or [])
        stored_bytes = int(getattr(trace_row, "stored_bytes", 0) or 0)
        uniqueid = str(getattr(trace_row, "asterisk_uniqueid", "") or "")
        channel = str(getattr(trace_row, "channel", "") or "")
        peer_channel = str(getattr(trace_row, "peer_channel", "") or "")
        cat = getattr(trace_row, "created_at", None)
        if isinstance(cat, datetime.datetime):
            captured_at = cat.isoformat() + "Z"

    # Live SipTrapper fallback if call is very recent and no archived SIP packets exist yet
    if not sip_packets:
        try:
            from backend.services.sip_trapper import sip_trapper
            live_sip = sip_trapper.find_packets_for_cdr_call(
                call_id=str(call_dict.get("id") or ""),
                caller=str(call_dict.get("caller_number") or ""),
                callee=str(call_dict.get("callee_number") or ""),
                uniqueid=uniqueid,
                channel=channel,
                max_packets=80,
            )
            if live_sip.get("messages"):
                sip_packets = live_sip["messages"]
                sip_nodes = live_sip.get("nodes") or []
                sip_call_ids = live_sip.get("sip_call_ids") or []
        except Exception:
            pass

    if not sip_nodes and sip_packets:
        for m in sip_packets:
            for ip_k in ("src_ip", "dst_ip"):
                ip_v = str(m.get(ip_k) or "").strip()
                if ip_v and ip_v not in sip_nodes:
                    sip_nodes.append(ip_v)

    return {
        "call_id": str(call_dict.get("id") or ""),
        "chronology": chronology,
        "sip_packets": sip_packets,
        "sip_nodes": sip_nodes,
        "sip_call_ids": sip_call_ids,
        "sip_packet_count": len(sip_packets),
        "has_pcap": len(sip_packets) > 0,
        "asterisk_logs": asterisk_logs,
        "log_line_count": len(asterisk_logs),
        "asterisk_uniqueid": uniqueid,
        "channel": channel,
        "peer_channel": peer_channel,
        "stored_bytes": stored_bytes,
        "captured_at": captured_at,
    }


def generate_pcap_bytes_from_trace(call_dict: Dict[str, Any], trace_row: Any = None) -> bytes:
    """Generates Wireshark/sngrep binary .pcap bytes from persisted gzipped SIP packets (or live SipTrapper)."""
    payload = deserialize_technical_trace_payload(call_dict, trace_row)
    msgs = payload.get("sip_packets") or []
    if not msgs:
        return b""
    from backend.services.sip_trapper import sip_trapper
    return sip_trapper.generate_multi_packet_pcap_bytes(msgs)
