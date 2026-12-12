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


_SIP_DIAGNOSIS_RULES: Dict[int, Tuple[str, str, str, str, str]] = {
    # code: (severity, responsible_party, title, detail, action)
    400: (
        "error",
        "Santral / Karşı Cihaz",
        "Hatalı SIP İsteği (400 Bad Request)",
        "Gönderilen SIP paketinde karşı tarafın kabul etmediği bir başlık veya biçim hatası bulunuyor.",
        "Dış Hat (Trunk) SIP başlıklarını (PAI/RPID/Diversion) ve özel alanları kontrol edin.",
    ),
    403: (
        "error",
        "Operatör / Dış Hat (Trunk)",
        "Operatör Yetki veya CallerID Reddi (403 Forbidden)",
        "Karşı SIP sunucu aramayı yetki veya arayan numara (CallerID / CLI) gerekçesiyle reddetti.",
        "Dış Hatlar ekranında trunk kullanıcı adı/şifresini, izinli IP kaydını ve giden CallerID numarasının operatörde tanımlı olduğunu doğrulayın.",
    ),
    404: (
        "error",
        "Aranan Numara / Yönlendirme",
        "Numara veya Hedef Bulunamadı (404 Not Found)",
        "Aranan numara veya dahili hedef karşı santralde / operatörde tanımlı değil.",
        "Çevrilen numara formatını (0 / 90 ön eki) ve giden arama kuralındaki numara dönüşümünü kontrol edin.",
    ),
    407: (
        "warning",
        "Operatör / Dış Hat (Trunk)",
        "SIP Kimlik Doğrulama Talebi / Reddi (407 Proxy Auth)",
        "Operatör kimlik doğrulama istedi. Ardından 200 OK gelmediyse trunk şifresi veya auth_username hatalıdır.",
        "Trunk ayarlarında Auth Username ve Şifre alanlarını operatör bilgileriyle karşılaştırın.",
    ),
    408: (
        "error",
        "Ağ / NAT / Firewall",
        "SIP Zaman Aşımı — Karşı Taraf Yanıt Vermedi (408 Request Timeout)",
        "Santral INVITE gönderdi ancak karşı cihaz veya operatörden süre dolana kadar yanıt gelmedi.",
        "Firewall kurallarını, modem/router üzerindeki SIP ALG ayarını (kapalı olmalı) ve Sistem Ayarları > NAT Harici IP ayarını kontrol edin.",
    ),
    415: (
        "error",
        "Kodek / Medya Uyuşmazlığı",
        "Desteklenmeyen Medya Tipi (415 Unsupported Media Type)",
        "Karşı taraf gönderilen SDP/medya formatını desteklemiyor.",
        "Trunk veya cihaz kodek listesinde standart G.711 (alaw/ulaw) kodeğinin aktif olduğunu doğrulayın.",
    ),
    480: (
        "warning",
        "Abone Cihazı / Çevrimdışı",
        "Hedef Geçici Olarak Ulaşılamıyor (480 Temporarily Unavailable)",
        "Aranan abone veya cihaz şu an santrale kayıtlı (çevrimiçi) değil ya da geçici olarak yanıt veremiyor.",
        "Abone cihazının internet bağlantısını, SIP kayıt (REGISTER) durumunu ve Rahatsız Etmeyin (DND) modunu kontrol edin.",
    ),
    481: (
        "error",
        "Ağ / NAT / Firewall",
        "SIP Oturumu Bulunamadı (481 Call/Transaction Does Not Exist)",
        "Görüşme devam ederken veya transfer/BYE aşamasında karşı taraf bu çağrı oturumunu kaybetti.",
        "NAT oturum zaman aşımı (UDP timeout) veya çift NAT / SIP ALG varlığını kontrol edin.",
    ),
    484: (
        "warning",
        "Aranan Numara / Yönlendirme",
        "Eksik Numara Tuşlandı (484 Address Incomplete)",
        "Gönderilen telefon numarası eksik haneli olduğu için operatör aramayı kabul etmedi.",
        "Giden arama kuralı ön ek kesme (strip) ayarını ve çevrilen numara uzunluğunu kontrol edin.",
    ),
    486: (
        "info",
        "Aranan Taraf",
        "Aranan Hat Meşgul (486 Busy Here)",
        "Karşı taraf şu an başka bir görüşmede veya çağrıyı meşgule attı (teknik bir santral arızası değildir).",
        "Gerekirse abone ayarlarında 'Çağrı Bekletme' veya 'Meşgulde Yönlendirme' kuralını aktifleştirin.",
    ),
    487: (
        "info",
        "Arayan Taraf",
        "Arayan Taraf Açılmadan Kapattı (487 Request Terminated)",
        "Karşı taraf telefonu açmadan önce arayan kişi aramayı iptal etti (normal iptal, teknik hata değil).",
        "Çalma süresi çok uzunsa kuyruk veya abone zaman aşımı süresini kısaltabilirsiniz.",
    ),
    488: (
        "error",
        "Kodek / Medya Uyuşmazlığı",
        "Kodek / Şifreleme Uyuşmazlığı (488 Not Acceptable Here)",
        "Santral ile karşı taraf arasında ortak bir ses kodeği (alaw/ulaw/opus/g729) veya SRTP/DTLS medya profili eşleşmedi.",
        "Trunk veya abone cihazında yalnızca desteklenen standart kodekleri (alaw, ulaw) açın; WebRTC ise WSS/DTLS sertifikasını kontrol edin.",
    ),
    500: (
        "error",
        "Operatör / Dış Hat (Trunk)",
        "Karşı Sunucu İç Hatası (500 Server Internal Error)",
        "Operatör veya karşı santral dahili bir hata döndürdü.",
        "Sorun tekrarlıyorsa bu çağrının .pcap dosyasını indirip operatör teknik desteğine iletin.",
    ),
    502: (
        "error",
        "Operatör / Dış Hat (Trunk)",
        "Operatör Ağ Geçidi Hatası (502 Bad Gateway)",
        "Operatör SIP proxy/SBC sunucusu arka plandaki hatta ulaşamadı.",
        "Yedek trunk tanımlıysa failover önceliğini kontrol edin; operatöre bilgi verin.",
    ),
    503: (
        "error",
        "Operatör / Dış Hat (Trunk)",
        "Operatör Hattı Dolu / Hizmet Dışı (503 Service Unavailable)",
        "Operatör dış hattında eş zamanlı kanal limiti doldu veya operatör tarafında geçici kesinti var.",
        "Operatördeki kanal kapasitenizi kontrol edin; kesintisiz çalışma için Giden Arama Kurallarında yedek (failover) trunk ekleyin.",
    ),
    504: (
        "error",
        "Operatör / Dış Hat (Trunk)",
        "Operatör Zaman Aşımı (504 Server Time-out)",
        "Operatör sunucusu üst şebekeden yanıt alamadığı için çağrıyı düşürdü.",
        "Bu çağrının .pcap kaydını operatör desteğine iletin.",
    ),
    603: (
        "info",
        "Aranan Taraf",
        "Çağrı Reddedildi (603 Decline)",
        "Aranan taraf veya operatör filtresi çağrıyı bilinçli olarak reddetti.",
        "Dış aramalarda operatör spam/CLI filtresini, dahili aramalarda abonenin DND/reddetme durumunu kontrol edin.",
    ),
    604: (
        "error",
        "Aranan Numara / Yönlendirme",
        "Numara Kullanılmıyor (604 Does Not Exist Anywhere)",
        "Aranan numara hiçbir operatör şebekesinde tanımlı değil.",
        "Numarayı kontrol edip doğru formatta tekrar deneyin.",
    ),
}

_Q850_CAUSE_MAP: Dict[int, Tuple[str, str, str]] = {
    1: ("Aranan Numara / Yönlendirme", "Tanımsız Numara (Q.850 #1)", "Numara operatör şebekesinde tahsisli değil."),
    17: ("Aranan Taraf", "Hat Meşgul (Q.850 #17)", "Karşı taraf meşgul."),
    18: ("Aranan Taraf", "Yanıt Yok (Q.850 #18)", "Karşı taraf çalma süresi boyunca açmadı."),
    19: ("Aranan Taraf", "Cevapsız (Q.850 #19)", "Karşı taraf telefonu açmadı."),
    20: ("Abone Cihazı / Çevrimdışı", "Abone Çevrimdışı (Q.850 #20)", "Hedef abone cihazı santrale kayıtlı değil."),
    21: ("Operatör / Dış Hat (Trunk)", "Çağrı Reddedildi (Q.850 #21)", "Operatör, güvenlik kuralı (ACL) veya karşı taraf çağrıyı reddetti."),
    28: ("Aranan Numara / Yönlendirme", "Geçersiz Numara Biçimi (Q.850 #28)", "Gönderilen numara formatı hatalı."),
    34: ("Operatör / Dış Hat (Trunk)", "Devre / Kanal Dolu (Q.850 #34)", "Operatör tarafında boş ses kanalı kalmadı."),
    38: ("Operatör / Dış Hat (Trunk)", "Şebeke Hatası (Q.850 #38)", "Operatör şebekesi geçici olarak hizmet dışı."),
    41: ("Operatör / Dış Hat (Trunk)", "Geçici Arıza (Q.850 #41)", "Operatör şebekesinde geçici bağlantı arızası oluştu."),
    58: ("Kodek / Medya Uyuşmazlığı", "Medya/Kodek Desteklenmiyor (Q.850 #58)", "Ortak ses kodeği üzerinde anlaşılamadı."),
}


def analyze_call_diagnostics_deterministic(
    call_dict: Dict[str, Any],
    sip_packets: List[Dict[str, Any]],
    asterisk_logs: List[str],
    quality_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Layer 1: Zero-cost, instant deterministic Telecom & Asterisk Root-Cause Analyzer.
    Inspects SIP responses, Q.850 causes, ACK/NAT anomalies, Asterisk CLI warnings/errors,
    device availability, and RTP Jitter/Loss metrics to produce plain-Turkish guidance for L1/L2 teams.
    """
    findings: List[Dict[str, Any]] = []
    seen_codes = set()

    def _add_finding(sev: str, code: str, party: str, title: str, detail: str, action: str, evidence: str = ""):
        key = f"{code}|{title}"
        if key in seen_codes:
            return
        seen_codes.add(key)
        findings.append({
            "severity": sev,
            "code": code,
            "responsible_party": party,
            "title": title,
            "detail": detail,
            "action": action,
            "evidence": evidence[:240] if evidence else "",
        })

    # 1. Inspect SIP Packets
    invite_count = 0
    ok_200_count = 0
    ack_count = 0
    saw_final_200_for_invite = False
    sip_error_codes: List[Tuple[int, str]] = []

    for pkt in (sip_packets or []):
        raw_str = str(pkt.get("raw") or pkt.get("raw_text") or "")
        first_line = raw_str.split("\n")[0].strip() if raw_str else ""
        method_u = str(pkt.get("method") or "").upper()
        st_code = int(pkt.get("status_code") or 0)
        if not st_code and first_line.upper().startswith("SIP/2.0 "):
            m_sc = re.match(r"^SIP/2\.0\s+(\d{3})\b", first_line, re.IGNORECASE)
            if m_sc:
                st_code = int(m_sc.group(1))

        if method_u == "INVITE" and not pkt.get("is_response") and not first_line.upper().startswith("SIP/2.0"):
            invite_count += 1
        elif method_u == "ACK" or first_line.upper().startswith("ACK "):
            ack_count += 1
        elif st_code == 200:
            ok_200_count += 1
            if "INVITE" in raw_str.upper() or "INVITE" in method_u:
                saw_final_200_for_invite = True

        if st_code >= 400:
            sip_error_codes.append((st_code, first_line or f"SIP {st_code}"))

        # Check Q.850 Reason header
        m_q850 = re.search(r"Reason:\s*Q\.850\s*;\s*cause=(\d+)", raw_str, re.IGNORECASE)
        if m_q850:
            qc = int(m_q850.group(1))
            if qc != 16 and qc in _Q850_CAUSE_MAP:
                qp, qt, qd = _Q850_CAUSE_MAP[qc]
                qsev = "info" if qc in (17, 18, 19) else "error"
                _add_finding(
                    qsev,
                    f"Q.850 #{qc}",
                    qp,
                    qt,
                    qd,
                    "Operatör veya hedef hat kaynaklı durum kodudur; tekrarlıyorsa .pcap kaydını operatör ile paylaşın.",
                    m_q850.group(0),
                )

    # Evaluate SIP error codes (ignore normal 401/407 auth challenges if call later succeeded with 200 OK!)
    for sc, ev_line in sip_error_codes:
        if sc in (401, 407) and saw_final_200_for_invite:
            continue
        rule = _SIP_DIAGNOSIS_RULES.get(sc)
        if rule:
            r_sev, r_party, r_title, r_detail, r_action = rule
            _add_finding(r_sev, f"SIP {sc}", r_party, r_title, r_detail, r_action, ev_line)
        else:
            _add_finding(
                "error",
                f"SIP {sc}",
                "Operatör / Dış Hat (Trunk)",
                f"SIP Hata Yanıtı ({sc})",
                f"Karşı taraf SIP {sc} hata kodu döndürerek işlemi sonlandırdı.",
                "İlgili SIP paketine tıklayıp ham başlıkları inceleyin veya AI ile Derin Analiz başlatın.",
                ev_line,
            )

    # Classic NAT / Firewall bug: 200 OK sent/received for INVITE but NO ACK seen!
    if saw_final_200_for_invite and ack_count == 0 and len(sip_packets or []) >= 4:
        _add_finding(
            "warning",
            "SIP_NO_ACK",
            "Ağ / NAT / Firewall",
            "200 OK Sonrası ACK Paketi Görülmedi (NAT / Firewall Riski)",
            "Çağrı açıldığında (200 OK) karşı taraftan onay (ACK) paketi yakalanmadı. Bu durum genelde 30–32. saniyede çağrının kendiliğinden düşmesine yol açar.",
            "Sistem Ayarları > NAT Harici IP ayarını, router üzerindeki SIP ALG (kapalı olmalı) ve UDP 5060 port yönlendirmesini kontrol edin.",
            f"INVITE={invite_count}, 200 OK={ok_200_count}, ACK=0",
        )

    # Retransmission storm: multiple INVITEs with 0 responses
    if invite_count >= 3 and ok_200_count == 0 and not sip_error_codes:
        _add_finding(
            "error",
            "SIP_NO_RESPONSE",
            "Ağ / NAT / Firewall",
            "INVITE Tekrarlandı — Karşı Taraftan Hiç Yanıt Yok",
            f"Santral {invite_count} kez INVITE göndermesine rağmen karşı sunucudan tek bir yanıt paketi bile dönmedi.",
            "Hedef IP/port erişilebilirliğini, firewall kurallarını ve trunk sunucusunun ayakta olup olmadığını kontrol edin.",
            f"INVITE={invite_count}, Yanıt=0",
        )

    # 2. Inspect Asterisk CLI Logs
    unavail_eps: List[str] = []
    online_eps: List[str] = []
    moh_missing: Optional[str] = None
    acl_blocked_ln = ""
    congestion_ln = ""
    audiosocket_err_ln = ""

    for ln in (asterisk_logs or []):
        s = str(ln or "")
        low = s.lower()
        if "guvenlik engeli" in low or "out_acl=deny" in low or "yetkisiz veya sahte" in low:
            acl_blocked_ln = s.strip()
        if "everyone is busy/congested" in low or "all circuits are busy" in low or "dialstatus=congestion" in low or "dialstatus=chanunavail" in low:
            congestion_ln = s.strip()
        if "music on hold class" in low and "not found" in low:
            m_moh = re.search(r"class\s+'([^']+)'", s, re.IGNORECASE)
            moh_missing = m_moh.group(1) if m_moh else "özel sınıf"
        if "mp_pj_st=unavailable" in low or "mp_sip_st=unavailable" in low:
            unavail_eps.append(s.strip())
        if "mp_pj_st=not_inuse" in low or "mp_sip_st=not_inuse" in low:
            online_eps.append(s.strip())
        if "audiosocket" in low and ("error" in low or "failed" in low or "refused" in low):
            audiosocket_err_ln = s.strip()

    if acl_blocked_ln:
        _add_finding(
            "error",
            "OUTBOUND_ACL",
            "Santral Konfigürasyonu",
            "Giden Arama Kuralı / Güvenlik Engeli (ACL)",
            "Bu arama abonenin Giden Arama Yetkisi (ACL) veya güvenlik politikası tarafından engellendi.",
            "Giden Arama Kuralları ve ilgili abonenin dış arama izinlerini/eş zamanlı arama limitini kontrol edin.",
            acl_blocked_ln,
        )

    if congestion_ln:
        _add_finding(
            "error",
            "AST_CONGESTION",
            "Operatör / Dış Hat (Trunk)",
            "Hat Meşgul / Kanal Erişilemez (CONGESTION / CHANUNAVAIL)",
            "Asterisk hedef trunk veya cihaz üzerinden ses kanalı açamadı.",
            "Dış Hat kayıt (REGISTER) durumunu, bakiye/kanal kotasını ve Trunk Failover sırasını kontrol edin.",
            congestion_ln,
        )

    if audiosocket_err_ln:
        _add_finding(
            "error",
            "AUDIOSOCKET_ERR",
            "AI Ses Motoru",
            "AI Ses Akışı (AudioSocket) Bağlantı Hatası",
            "Asterisk AI ses motoru sunucusuna (Port 9092) bağlanırken veya ses aktarırken hata aldı.",
            "Backend servisinin (`pm2 status aida-backend`) ayakta olduğunu ve 9092 portunun dinlediğini doğrulayın.",
            audiosocket_err_ln,
        )

    if unavail_eps and not online_eps:
        _add_finding(
            "warning",
            "ALL_DEVICES_OFFLINE",
            "Abone Cihazı / Çevrimdışı",
            f"Abonenin Tüm Cihazları Çevrimdışı ({len(unavail_eps)} cihaz UNAVAILABLE)",
            "Çağrı aboneye ulaştırılmaya çalışıldı ancak tanımlı hiçbir WebPhone/masa/mobil cihazı santrale kayıtlı değildi.",
            "Kullanıcının Web Telefon veya IP telefon bağlantısını kontrol edin; ulaşılamama için GSM/AI Sekreter yönlendirmesi tanımlayabilirsiniz.",
            f"Çevrimdışı cihaz sayısı: {len(unavail_eps)}, Çevrimiçi: 0",
        )

    if moh_missing:
        _add_finding(
            "warning",
            "MOH_MISSING",
            "Santral Konfigürasyonu",
            f"Bekleme Müziği Sınıfı Bulunamadı ('{moh_missing}')",
            f"Kuyruk/hat için seçilen '{moh_missing}' bekleme müziği Asterisk belleğinde bulunamadı; sistem otomatik olarak varsayılan ('default') müziğe geçti.",
            "Sistem Ayarları > Anons & Bekleme Müziği ekranından ses dosyasını yeniden kaydedip 'Ayarları Uygula' butonuna basın.",
            f"Music on Hold class '{moh_missing}' not found",
        )

    # 3. Inspect RTP / VoIP Quality Metrics (Jitter, Packet Loss, MOS)
    if isinstance(quality_metrics, dict) and quality_metrics:
        max_jit = float(quality_metrics.get("max_jitter_ms") or 0)
        max_loss = float(quality_metrics.get("max_packet_loss_pct") or 0)
        min_mos = float(quality_metrics.get("min_mos") or 5.0)
        if max_loss >= 2.0 or max_jit >= 30.0 or (min_mos > 0 and min_mos < 3.5):
            _add_finding(
                "warning" if max_loss < 5.0 else "error",
                "RTP_QUALITY",
                "Ağ / NAT / Firewall",
                f"Ses Kalitesi / Ağ Dalgalanması Tespit Edildi (Jitter: {max_jit:.1f} ms, Paket Kaybı: %{max_loss:.1f})",
                "Çağrı sırasında yüksek jitter veya RTP paket kaybı yaşandı. Bu durum karşı tarafa sesin kesik kesik veya robotik gitmesine neden olur.",
                "Ses Kalitesi & Hat sekmesinden hangi bacakta (Temsilci ağı mı, Operatör hattı mı) kayıp olduğunu inceleyin; Wi-Fi yerine kablolu/QoS öncelikli ağ önerin.",
                f"Max Jitter={max_jit:.1f}ms, Max Loss={max_loss:.1f}%, Min MOS={min_mos:.2f}",
            )

    # 4. Call Status Summary Check
    status = str(call_dict.get("status") or "").strip().lower()
    talk_sec = int(call_dict.get("talk_duration") or 0)
    if not findings:
        if status in ("completed", "transferred"):
            return {
                "severity": "ok",
                "title": "Çağrı Sorunsuz Tamamlandı",
                "responsible_party": "Normal Kapanış",
                "summary": (
                    f"SIP sinyalizasyonu ve Asterisk loglarında kritik bir hata tespit edilmedi. "
                    f"Görüşme {talk_sec} saniye sürdü ve normal şekilde sonlandı."
                    if talk_sec > 0
                    else "SIP sinyalizasyonu ve Asterisk loglarında kritik bir hata tespit edilmedi."
                ),
                "findings": [],
                "recommended_actions": [],
            }
        elif status in ("no_answer", "missed", "abandoned", "cancelled"):
            return {
                "severity": "info",
                "title": "Çağrı Cevapsız / Erken Kapandı (Teknik Arıza Yok)",
                "responsible_party": "Arayan Taraf" if status in ("abandoned", "cancelled") else "Aranan Taraf",
                "summary": "Çağrı teknik bir SIP/santral hatasından değil, karşı tarafın açmaması veya arayanın erken kapatması nedeniyle cevaplanmadan sonlandı.",
                "findings": [],
                "recommended_actions": [
                    "Arama Akışı sekmesindeki kronolojiden çağrının kaç saniye çaldığını ve hangi temsilcilerde denendiğini inceleyebilirsiniz."
                ],
            }
        elif status in ("busy",):
            return {
                "severity": "info",
                "title": "Hat Meşgul",
                "responsible_party": "Aranan Taraf",
                "summary": "Aranan hat meşgul olduğu için bağlantı kurulmadı (santral kaynaklı arıza değil).",
                "findings": [],
                "recommended_actions": [],
            }
        else:
            return {
                "severity": "warning",
                "title": f"Çağrı Tamamlanamadı ({status or 'bilinmiyor'})",
                "responsible_party": "İnceleme Gerekli",
                "summary": "Standart kural motorunda belirgin tek bir hata kodu eşleşmedi. Detaylı kök neden için 'AI ile Derin Analiz Et' butonunu kullanabilirsiniz.",
                "findings": [],
                "recommended_actions": ["Tek tıkla 'AI ile Derin Analiz Et' butonuna basarak tüm logları yapay zekâya yorumlatabilirsiniz."],
            }

    # Aggregate overall severity & primary root cause
    has_err = any(f["severity"] == "error" for f in findings)
    has_warn = any(f["severity"] == "warning" for f in findings)
    top_f = next((f for f in findings if f["severity"] == "error"), None) or next(
        (f for f in findings if f["severity"] == "warning"), findings[0]
    )
    overall_sev = "error" if has_err else ("warning" if has_warn else "info")
    rec_actions = []
    for f in findings:
        act = str(f.get("action") or "").strip()
        if act and act not in rec_actions:
            rec_actions.append(act)

    return {
        "severity": overall_sev,
        "title": top_f["title"],
        "responsible_party": top_f["responsible_party"],
        "summary": top_f["detail"],
        "findings": findings,
        "recommended_actions": rec_actions[:4],
    }


async def run_ai_deep_call_diagnosis(
    call_dict: Dict[str, Any],
    trace_payload: Dict[str, Any],
    quality_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Layer 2: On-demand AI Deep Root-Cause Diagnosis using Gemini (cached into `call_technical_traces.ai_diagnosis`).
    Synthesizes Chronology + SIP signaling + Asterisk CLI logs + VoIP quality metrics into an
    easy-to-understand Turkish report + ready-to-send customer/ticket explanation.
    """
    det = trace_payload.get("diagnostics") or analyze_call_diagnostics_deterministic(
        call_dict,
        trace_payload.get("sip_packets") or [],
        trace_payload.get("asterisk_logs") or [],
        quality_metrics=quality_metrics,
    )

    fallback = {
        "source": "deterministic_fallback",
        "analyzed_at": datetime.datetime.now(TR_TZ).strftime("%d.%m.%Y %H:%M"),
        "severity": det.get("severity") or "info",
        "responsible_party": det.get("responsible_party") or "İnceleme Gerekli",
        "summary": det.get("summary") or "Otomatik kural motoru incelemesi tamamlandı.",
        "root_cause": det.get("title") or "Belirgin bir arıza kodu görülmedi.",
        "evidence": [f.get("evidence") for f in (det.get("findings") or []) if f.get("evidence")][:4],
        "solution_steps": det.get("recommended_actions") or ["Teknik iz verileri normal görünüyor."],
        "customer_reply_draft": (
            f"İlgili çağrı ({call_dict.get('caller_number') or '-'} → {call_dict.get('callee_number') or '-'}) "
            f"teknik kayıtları incelenmiştir. Tespit edilen durum: {det.get('title')}. {det.get('summary')}"
        ),
    }

    try:
        from backend.main import settings_db
        api_key = (
            os.environ.get("GEMINI_API_KEY")
            or (settings_db.get("ai_providers", {}) or {}).get("gemini_api_key")
            or settings_db.get("gemini_api_key")
            or ""
        )
        if not api_key:
            return fallback

        # Build compact, high-signal evidence bundle
        chron_lines = [
            f"- {r.get('time')} | {r.get('action')} ({r.get('info') or '-'})"
            for r in (trace_payload.get("chronology") or [])[:25]
        ]
        sip_lines = []
        for idx, p in enumerate((trace_payload.get("sip_packets") or [])[:40], 1):
            raw_f = str(p.get("raw") or p.get("raw_text") or "")
            first_ln = raw_f.split("\n")[0].strip() if raw_f else str(p.get("method") or "SIP")
            reason_m = re.search(r"Reason:[^\r\n]+", raw_f, re.IGNORECASE)
            r_extra = f" [{reason_m.group(0).strip()}]" if reason_m else ""
            sip_lines.append(
                f"{idx}. {p.get('timestamp') or ''} {p.get('src_ip')}:{p.get('src_port')} -> {p.get('dst_ip')}:{p.get('dst_port')} ({p.get('protocol') or 'UDP'}): {first_ln}{r_extra}"
            )

        ast_all = trace_payload.get("asterisk_logs") or []
        if len(ast_all) > 70:
            # Keep first 25 + error/warning/dial/queue/bridge lines + last 25
            mid_imp = [
                ln for ln in ast_all[25:-25]
                if any(k in ln.lower() for k in ("warning", "error", "dial(", "queue(", "answered", "busy", "noanswer", "congestion", "unavailable", "hangup", "strict rtp", "audiosocket", "acl"))
            ][:25]
            ast_sample = ast_all[:25] + mid_imp + ast_all[-25:]
        else:
            ast_sample = ast_all

        q_str = json.dumps(quality_metrics, ensure_ascii=False) if quality_metrics else "Yok"

        prompt = (
            "Sen kıdemli bir IP Santral (Asterisk / PJSIP / VoIP / Ağ) destek mühendisisin.\n"
            "Aşağıdaki çağrıya ait kronoloji, SIP sinyalizasyon paketleri, Asterisk konsol logları ve RTP kalite verilerini incele.\n"
            "Log okumayı bilmeyen bir destek personelinin 10 saniyede anlayacağı SADE, NET ve DOĞRU Türkçe bir teşhis raporu üret.\n"
            "SADECE geçerli JSON döndür:\n"
            "{\n"
            '  "severity": "ok | info | warning | error",\n'
            '  "responsible_party": "Normal Kapanış | Operatör / Dış Hat (Trunk) | Ağ / NAT / Firewall | Abone Cihazı / Çevrimdışı | Santral Konfigürasyonu | Arayan Taraf | AI Ses Motoru",\n'
            '  "summary": "Teknik bilmeyen birinin anlayacağı 2-3 cümlelik net özet",\n'
            '  "root_cause": "Tek cümlelik kesin kök neden başlığı",\n'
            '  "evidence": ["Kanıt 1 (SIP paketi veya Asterisk satırı)", "Kanıt 2"],\n'
            '  "solution_steps": ["Somut çözüm adımı 1", "Somut çözüm adımı 2"],\n'
            '  "customer_reply_draft": "Müşteriye veya ticket kaydına kopyalanabilecek 2 cümlelik kibar, profesyonel Türkçe açıklama"\n'
            "}\n\n"
            f"ÇAĞRI ÖZETİ: ID={call_dict.get('id')}, Arayan={call_dict.get('caller_number')}, Aranan={call_dict.get('callee_number')}, "
            f"Durum={call_dict.get('status')}, Konuşma={call_dict.get('talk_duration')}sn, Kapatan={call_dict.get('ended_by') or call_dict.get('hangup_source') or '-'}\n"
            f"RTP KALİTE: {q_str}\n"
            f"OTOMATİK ÖN TESPİT: {json.dumps(det, ensure_ascii=False)}\n\n"
            f"KRONOLOJİ:\n" + ("\n".join(chron_lines) or "-") + "\n\n"
            f"SIP SİNYALİZASYON:\n" + ("\n".join(sip_lines) or "SIP paketi yok") + "\n\n"
            f"ASTERISK LOG:\n" + ("\n".join(ast_sample) or "Asterisk logu yok") + "\n"
        )

        import httpx
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.15, "responseMimeType": "application/json"},
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                txt = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                parsed = json.loads(txt) if txt else {}
                if isinstance(parsed, dict) and parsed.get("summary"):
                    return {
                        "source": "gemini_ai",
                        "analyzed_at": datetime.datetime.now(TR_TZ).strftime("%d.%m.%Y %H:%M"),
                        "severity": str(parsed.get("severity") or det.get("severity") or "info").lower(),
                        "responsible_party": str(parsed.get("responsible_party") or det.get("responsible_party") or "İnceleme Gerekli").strip(),
                        "summary": str(parsed.get("summary") or "").strip(),
                        "root_cause": str(parsed.get("root_cause") or det.get("title") or "").strip(),
                        "evidence": [str(x).strip() for x in (parsed.get("evidence") or []) if str(x).strip()][:5],
                        "solution_steps": [str(x).strip() for x in (parsed.get("solution_steps") or []) if str(x).strip()][:5],
                        "customer_reply_draft": str(parsed.get("customer_reply_draft") or "").strip(),
                    }
    except Exception as e_ai:
        print(f"[AI Call Deep Diagnosis Warning]: {e_ai}")

    return fallback


def deserialize_technical_trace_payload(
    call_dict: Dict[str, Any],
    trace_row: Any = None,
    quality_metrics: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Builds the full API response payload for `GET /api/calls/{call_id}/technical-trace`."""
    chronology = build_call_chronology(call_dict)
    sip_packets: List[Dict[str, Any]] = []
    sip_nodes: List[str] = []
    sip_call_ids: List[str] = []
    asterisk_logs: List[str] = []
    ai_diagnosis = None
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
        ai_diagnosis = getattr(trace_row, "ai_diagnosis", None)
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

    diagnostics = analyze_call_diagnostics_deterministic(
        call_dict=call_dict,
        sip_packets=sip_packets,
        asterisk_logs=asterisk_logs,
        quality_metrics=quality_metrics,
    )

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
        "diagnostics": diagnostics,
        "ai_diagnosis": ai_diagnosis if isinstance(ai_diagnosis, dict) else None,
    }


def generate_pcap_bytes_from_trace(call_dict: Dict[str, Any], trace_row: Any = None) -> bytes:
    """Generates Wireshark/sngrep binary .pcap bytes from persisted gzipped SIP packets (or live SipTrapper)."""
    payload = deserialize_technical_trace_payload(call_dict, trace_row)
    msgs = payload.get("sip_packets") or []
    if not msgs:
        return b""
    from backend.services.sip_trapper import sip_trapper
    return sip_trapper.generate_multi_packet_pcap_bytes(msgs)
