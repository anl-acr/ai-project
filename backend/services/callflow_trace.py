"""
Nornia PBX — Real-Time & Historical CallFlow Visual Trace Engine.

Tracks every node entered and every port-to-port edge traversed when a call passes
through an Arama Akış Yönetimi (CallFlow) workflow, exposing:
  1. Sub-millisecond in-memory live traces for `GET /api/calls/live-monitor`.
  2. Persistent JSON traces stored on `calls.callflow_trace` for CDR historical replay.
  3. Automatic retroactive trace reconstruction from legacy `calls.ivr_events`.
"""

import datetime
import json
import threading
import time
from typing import Any, Dict, List, Optional, Tuple


_TRACE_LOCK = threading.Lock()
_LIVE_CALLFLOW_TRACES: Dict[str, Dict[str, Any]] = {}
_TRACE_TTL_SECONDS = 1800  # 30 minutes


def _utc_iso_now() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"


def _prune_stale_traces_locked(now_ts: float) -> None:
    if len(_LIVE_CALLFLOW_TRACES) < 60:
        return
    expired = [
        k for k, v in _LIVE_CALLFLOW_TRACES.items()
        if (now_ts - float(v.get("_updated_ts") or 0.0)) > _TRACE_TTL_SECONDS
    ]
    for k in expired:
        _LIVE_CALLFLOW_TRACES.pop(k, None)


def _ensure_trace_locked(call_id: str, workflow_id: str = "", workflow_name: str = "") -> Dict[str, Any]:
    cid = str(call_id or "").strip()
    now_ts = time.time()
    _prune_stale_traces_locked(now_ts)
    tr = _LIVE_CALLFLOW_TRACES.get(cid)
    if tr is None:
        tr = {
            "has_callflow": True,
            "workflow_id": str(workflow_id or "").strip(),
            "workflow_name": str(workflow_name or "").strip() or "Arama Akışı",
            "visited_node_ids": [],
            "traversed_edges": [],
            "current_node_id": "",
            "current_node_status": "entering",
            "current_node_detail": "",
            "current_node_entered_at": _utc_iso_now(),
            "node_events": {},
            "sub_workflows": [],
            "_updated_ts": now_ts,
        }
        _LIVE_CALLFLOW_TRACES[cid] = tr
    else:
        if workflow_id:
            if tr.get("workflow_id") and tr["workflow_id"] != str(workflow_id).strip():
                # Sub-workflow transition: record previous workflow and switch active canvas to latest
                prev_wf = {
                    "workflow_id": tr["workflow_id"],
                    "workflow_name": tr.get("workflow_name") or "",
                    "visited_node_ids": list(tr.get("visited_node_ids") or []),
                    "traversed_edges": list(tr.get("traversed_edges") or []),
                }
                tr.setdefault("sub_workflows", []).append(prev_wf)
                tr["workflow_id"] = str(workflow_id).strip()
                tr["workflow_name"] = str(workflow_name or "").strip() or "Arama Akışı"
                tr["visited_node_ids"] = []
                tr["traversed_edges"] = []
                tr["node_events"] = {}
            elif not tr.get("workflow_id"):
                tr["workflow_id"] = str(workflow_id).strip()
        if workflow_name and not tr.get("workflow_name"):
            tr["workflow_name"] = str(workflow_name).strip()
        tr["_updated_ts"] = now_ts
    return tr


def _public_trace_copy(tr: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not tr or not isinstance(tr, dict):
        return None
    out = {k: v for k, v in tr.items() if not str(k).startswith("_")}
    out["visited_node_ids"] = list(out.get("visited_node_ids") or [])
    out["traversed_edges"] = [dict(e) for e in (out.get("traversed_edges") or []) if isinstance(e, dict)]
    out["node_events"] = {
        str(k): dict(v) for k, v in (out.get("node_events") or {}).items() if isinstance(v, dict)
    }
    return out


def enter_callflow_node(
    call_id: str,
    workflow_id: str,
    workflow_name: str,
    node_id: str,
    status: str = "active",
    detail: str = "",
    node_title: str = "",
    node_type: str = "",
) -> Optional[Dict[str, Any]]:
    cid = str(call_id or "").strip()
    nid = str(node_id or "").strip()
    if not cid or not nid:
        return None
    now_iso = _utc_iso_now()
    with _TRACE_LOCK:
        tr = _ensure_trace_locked(cid, workflow_id=workflow_id, workflow_name=workflow_name)
        prev_nid = tr.get("current_node_id")
        if prev_nid and prev_nid != nid and prev_nid in tr["node_events"]:
            prev_ev = tr["node_events"][prev_nid]
            if not prev_ev.get("exited_at"):
                prev_ev["exited_at"] = now_iso
            if prev_ev.get("status") not in ("completed", "abandoned", "hangup", "error"):
                prev_ev["status"] = "completed"

        if nid not in tr["visited_node_ids"]:
            tr["visited_node_ids"].append(nid)
        tr["current_node_id"] = nid
        tr["current_node_status"] = str(status or "active")
        tr["current_node_detail"] = str(detail or "")
        tr["current_node_entered_at"] = now_iso

        ev = tr["node_events"].get(nid) or {}
        if not ev.get("entered_at"):
            ev["entered_at"] = now_iso
        ev["status"] = str(status or "active")
        if detail:
            ev["detail"] = str(detail)
        if node_title:
            ev["title"] = str(node_title)
        if node_type:
            ev["type"] = str(node_type)
        tr["node_events"][nid] = ev
        tr["_updated_ts"] = time.time()
        return _public_trace_copy(tr)


def record_callflow_edge(
    call_id: str,
    workflow_id: str,
    workflow_name: str,
    from_node: str,
    from_port: str,
    to_node: str,
    to_port: str = "input",
    label: str = "",
    digit: str = "",
    outcome: str = "",
    duration_sec: int = 0,
    to_node_title: str = "",
    to_node_type: str = "",
    to_node_status: str = "active",
    to_node_detail: str = "",
) -> Optional[Dict[str, Any]]:
    cid = str(call_id or "").strip()
    fn = str(from_node or "").strip()
    tn = str(to_node or "").strip()
    fp = str(from_port or "output").strip() or "output"
    tp = str(to_port or "input").strip() or "input"
    if not cid or not fn:
        return None
    now_iso = _utc_iso_now()
    with _TRACE_LOCK:
        tr = _ensure_trace_locked(cid, workflow_id=workflow_id, workflow_name=workflow_name)
        if fn not in tr["visited_node_ids"]:
            tr["visited_node_ids"].append(fn)

        from_ev = tr["node_events"].get(fn) or {"entered_at": now_iso}
        from_ev["exited_at"] = now_iso
        from_ev["status"] = "completed"
        if duration_sec and int(duration_sec) > 0:
            from_ev["duration_sec"] = int(duration_sec)
        if digit:
            from_ev["digit"] = str(digit)
        if outcome:
            from_ev["outcome"] = str(outcome)
        if label:
            from_ev["edge_label"] = str(label)
        tr["node_events"][fn] = from_ev

        if tn:
            edge_obj = {
                "from_node": fn,
                "from_port": fp,
                "to_node": tn,
                "to_port": tp,
                "label": str(label or ""),
                "digit": str(digit or ""),
                "outcome": str(outcome or ""),
                "timestamp": now_iso,
            }
            # Avoid exact duplicate back-to-back edge pushes
            edges = tr["traversed_edges"]
            if not edges or not (
                edges[-1].get("from_node") == fn
                and edges[-1].get("from_port") == fp
                and edges[-1].get("to_node") == tn
            ):
                edges.append(edge_obj)

            if tn not in tr["visited_node_ids"]:
                tr["visited_node_ids"].append(tn)
            tr["current_node_id"] = tn
            tr["current_node_status"] = str(to_node_status or "active")
            tr["current_node_detail"] = str(to_node_detail or "")
            tr["current_node_entered_at"] = now_iso

            to_ev = tr["node_events"].get(tn) or {}
            if not to_ev.get("entered_at"):
                to_ev["entered_at"] = now_iso
            to_ev["status"] = str(to_node_status or "active")
            if to_node_detail:
                to_ev["detail"] = str(to_node_detail)
            if to_node_title:
                to_ev["title"] = str(to_node_title)
            if to_node_type:
                to_ev["type"] = str(to_node_type)
            tr["node_events"][tn] = to_ev

        tr["_updated_ts"] = time.time()
        return _public_trace_copy(tr)


def apply_evaluated_trace_steps(call_id: str, trace_steps: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Applies synchronous trace_steps emitted by `_advance_workflow_from_node` into the live call trace."""
    cid = str(call_id or "").strip()
    if not cid or not trace_steps:
        return None
    last_snap = None
    for st in trace_steps:
        if not isinstance(st, dict):
            continue
        wf_id = str(st.get("workflow_id") or "")
        wf_name = str(st.get("workflow_name") or "")
        if st.get("kind") == "edge":
            last_snap = record_callflow_edge(
                call_id=cid,
                workflow_id=wf_id,
                workflow_name=wf_name,
                from_node=str(st.get("from_node") or ""),
                from_port=str(st.get("from_port") or "output"),
                to_node=str(st.get("to_node") or ""),
                to_port=str(st.get("to_port") or "input"),
                label=str(st.get("label") or ""),
                digit=str(st.get("digit") or ""),
                outcome=str(st.get("outcome") or ""),
                to_node_title=str(st.get("to_node_title") or ""),
                to_node_type=str(st.get("to_node_type") or ""),
                to_node_status=str(st.get("to_node_status") or "active"),
                to_node_detail=str(st.get("to_node_detail") or ""),
            )
        elif st.get("node_id"):
            last_snap = enter_callflow_node(
                call_id=cid,
                workflow_id=wf_id,
                workflow_name=wf_name,
                node_id=str(st.get("node_id") or ""),
                status=str(st.get("status") or "active"),
                detail=str(st.get("detail") or ""),
                node_title=str(st.get("node_title") or ""),
                node_type=str(st.get("node_type") or ""),
            )
    return last_snap


def update_callflow_current_status(call_id: str, status: str, detail: str = "") -> Optional[Dict[str, Any]]:
    cid = str(call_id or "").strip()
    if not cid:
        return None
    with _TRACE_LOCK:
        tr = _LIVE_CALLFLOW_TRACES.get(cid)
        if not tr:
            return None
        tr["current_node_status"] = str(status or tr.get("current_node_status") or "active")
        if detail:
            tr["current_node_detail"] = str(detail)
        cur_nid = tr.get("current_node_id")
        if cur_nid and cur_nid in tr["node_events"]:
            tr["node_events"][cur_nid]["status"] = tr["current_node_status"]
            if detail:
                tr["node_events"][cur_nid]["detail"] = str(detail)
        tr["_updated_ts"] = time.time()
        return _public_trace_copy(tr)


def get_live_callflow_trace(call_id: str) -> Optional[Dict[str, Any]]:
    cid = str(call_id or "").strip()
    if not cid:
        return None
    with _TRACE_LOCK:
        tr = _LIVE_CALLFLOW_TRACES.get(cid)
        return _public_trace_copy(tr) if tr else None


async def persist_callflow_trace(call_id: str) -> bool:
    """Persists the current in-memory CallFlow trace JSON onto `calls.callflow_trace` for CDR replay."""
    cid = str(call_id or "").strip()
    if not cid:
        return False
    snap = get_live_callflow_trace(cid)
    if not snap:
        return False
    try:
        from backend.database.config import AsyncSessionLocal
        from backend.database.models import Call
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, cid)
            if not db_call:
                return False
            db_call.callflow_trace = json.dumps(snap, ensure_ascii=False)
            await session.commit()
            return True
    except Exception as exc:
        print(f"[CallFlow Trace Persist Warning] Call {cid}: {exc}")
        return False


def parse_persisted_callflow_trace(raw_trace: Any) -> Optional[Dict[str, Any]]:
    if not raw_trace:
        return None
    if isinstance(raw_trace, dict):
        return dict(raw_trace) if raw_trace.get("workflow_id") or raw_trace.get("visited_node_ids") else None
    if isinstance(raw_trace, str) and raw_trace.strip():
        try:
            parsed = json.loads(raw_trace)
            if isinstance(parsed, dict) and (parsed.get("workflow_id") or parsed.get("visited_node_ids")):
                return parsed
        except Exception:
            return None
    return None


def reconstruct_trace_from_ivr_events(
    ivr_events: Any,
    workflows: List[Dict[str, Any]],
    call_meta: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """
    Reconstructs a visual CallFlow trace for historical CDR calls created before `callflow_trace` existed,
    using `calls.ivr_events` + the matching workflow graph (`nodes`, `connections`).
    """
    ev_list: List[Dict[str, Any]] = []
    if isinstance(ivr_events, list):
        ev_list = [e for e in ivr_events if isinstance(e, dict)]
    elif isinstance(ivr_events, str) and ivr_events.strip():
        try:
            p = json.loads(ivr_events)
            if isinstance(p, list):
                ev_list = [e for e in p if isinstance(e, dict)]
        except Exception:
            ev_list = []

    if not ev_list or not workflows:
        return None

    first_ev = ev_list[0]
    wf_id = str(first_ev.get("workflow_id") or "").strip()
    wf_name = str(first_ev.get("workflow_name") or "").strip()
    wf = next(
        (
            w for w in workflows
            if isinstance(w, dict) and (
                (wf_id and str(w.get("id") or "") == wf_id)
                or (wf_name and str(w.get("name") or "") == wf_name)
            )
        ),
        None,
    )
    if not wf:
        # Match by menu_id node membership
        m_id_first = str(first_ev.get("menu_id") or "").strip()
        if m_id_first:
            wf = next(
                (
                    w for w in workflows
                    if isinstance(w, dict)
                    and any(str(n.get("id") or "") == m_id_first for n in (w.get("nodes") or []))
                ),
                None,
            )
    if not wf:
        return None

    nodes = wf.get("nodes") or []
    conns = wf.get("connections") or []
    node_map = {str(n.get("id") or ""): n for n in nodes if isinstance(n, dict) and n.get("id")}
    start_node = next((n for n in nodes if str(n.get("type") or "").lower() in ("start", "did", "inbound")), None)

    visited: List[str] = []
    edges: List[Dict[str, Any]] = []
    node_events: Dict[str, Dict[str, Any]] = {}

    def _visit(nid: str, ev_patch: Optional[Dict[str, Any]] = None):
        if not nid:
            return
        if nid not in visited:
            visited.append(nid)
        cur_e = node_events.get(nid) or {}
        if ev_patch:
            cur_e.update(ev_patch)
        node_events[nid] = cur_e

    first_menu_id = str(first_ev.get("menu_id") or "").strip()
    # Trace shortest path from start_node to first_menu_id via BFS so entry edges also light up
    if start_node and first_menu_id:
        s_id = str(start_node.get("id") or "")
        _visit(s_id, {"status": "completed", "title": start_node.get("title") or "Akış Başlangıcı"})
        queue: List[Tuple[str, List[Dict[str, Any]]]] = [(s_id, [])]
        seen_bfs = {s_id}
        found_path: List[Dict[str, Any]] = []
        while queue:
            cur_id, path_c = queue.pop(0)
            if cur_id == first_menu_id:
                found_path = path_c
                break
            for c in conns:
                if str(c.get("fromNode") or "") == cur_id:
                    nxt = str(c.get("toNode") or "")
                    if nxt and nxt not in seen_bfs:
                        seen_bfs.add(nxt)
                        queue.append((nxt, path_c + [c]))
        for c in found_path:
            fn = str(c.get("fromNode") or "")
            tn = str(c.get("toNode") or "")
            edges.append({
                "from_node": fn,
                "from_port": str(c.get("fromPort") or "output"),
                "to_node": tn,
                "to_port": str(c.get("toPort") or "input"),
                "label": "",
                "digit": "",
                "outcome": "entered",
                "timestamp": first_ev.get("timestamp") or "",
            })
            _visit(tn, {"status": "completed"})

    last_node_id = first_menu_id or (str(start_node.get("id")) if start_node else "")
    last_status = "completed"
    last_detail = ""

    for ev in ev_list:
        m_id = str(ev.get("menu_id") or "").strip()
        if not m_id:
            continue
        outcome = str(ev.get("outcome") or "pressed").strip().lower()
        digit = str(ev.get("digit") or "").strip()
        dur = int(ev.get("duration_sec") or 0)
        ts = str(ev.get("timestamp") or "")
        t_lbl = str(ev.get("target_label") or ev.get("target_value") or "").strip()

        _visit(m_id, {
            "status": "abandoned" if outcome == "abandoned" else "completed",
            "digit": digit,
            "outcome": outcome,
            "duration_sec": dur,
            "detail": t_lbl,
            "entered_at": ts,
        })
        last_node_id = m_id
        last_status = "abandoned" if outcome == "abandoned" else "completed"
        last_detail = t_lbl

        if outcome == "abandoned" or str(ev.get("target_type") or "") == "retry":
            continue

        # Match outgoing port for this event
        out_conns = [c for c in conns if str(c.get("fromNode") or "") == m_id]
        matched_c = None
        if outcome == "timeout" or digit == "timeout":
            matched_c = next((c for c in out_conns if str(c.get("fromPort") or "") == "timeout"), None)
        elif outcome == "invalid":
            matched_c = next((c for c in out_conns if str(c.get("fromPort") or "") == "error"), None)
        elif digit:
            matched_c = (
                next((c for c in out_conns if str(c.get("fromPort") or "") == digit), None)
                or next((c for c in out_conns if str(c.get("fromPort") or "").startswith(f"{digit}:")), None)
                or next((c for c in out_conns if str(c.get("fromPort") or "") in ("output", "success")), None)
            )
        if matched_c:
            tn = str(matched_c.get("toNode") or "")
            lbl = "Zaman Aşımı" if (outcome == "timeout" or digit == "timeout") else (f"Tuş: {digit}" if digit else outcome)
            edges.append({
                "from_node": m_id,
                "from_port": str(matched_c.get("fromPort") or "output"),
                "to_node": tn,
                "to_port": str(matched_c.get("toPort") or "input"),
                "label": lbl,
                "digit": digit,
                "outcome": outcome,
                "timestamp": ts,
            })
            if tn:
                t_node = node_map.get(tn) or {}
                _visit(tn, {
                    "status": "completed",
                    "title": t_node.get("title") or "",
                    "type": t_node.get("type") or "",
                    "detail": t_lbl,
                })
                last_node_id = tn
                last_status = "completed"
                last_detail = t_lbl

    if call_meta and str(call_meta.get("status") or "").lower() in ("missed", "no_answer", "busy", "failed"):
        if last_status != "abandoned":
            last_status = "missed"

    return {
        "has_callflow": True,
        "reconstructed": True,
        "workflow_id": str(wf.get("id") or ""),
        "workflow_name": str(wf.get("name") or "Arama Akışı"),
        "visited_node_ids": visited,
        "traversed_edges": edges,
        "current_node_id": last_node_id,
        "current_node_status": last_status,
        "current_node_detail": last_detail,
        "node_events": node_events,
    }


def _fmt_sec_tr(secs: int) -> str:
    s = max(0, int(secs or 0))
    if s < 60:
        return f"{s}sn"
    m, rem = divmod(s, 60)
    return f"{m}dk {rem:02d}sn" if rem else f"{m}dk"


def _fmt_mmss(secs: int) -> str:
    s = max(0, int(secs or 0))
    m, rem = divmod(s, 60)
    return f"{m:02d}:{rem:02d}"


def build_non_ivr_visual_callflow(
    call_meta: Dict[str, Any],
    route_info: Optional[Dict[str, Any]] = None,
    candidate_trunks: Optional[List[Dict[str, Any]]] = None,
    selected_trunk: Optional[Dict[str, Any]] = None,
    caller_user: Optional[Dict[str, Any]] = None,
    callee_user: Optional[Dict[str, Any]] = None,
    is_live: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Synthesizes an interactive visual flowchart (workflow + trace) compatible with
    <LiveCallFlowCanvas /> for calls that did not pass through a saved IVR CallFlow:
      1. Outbound external calls: Dahili Abone -> Arama Planı -> Dış Hat (Trunk) -> Aranan Hedef -> Çağrı Sonucu
      2. Internal ext-to-ext calls: Dahili Abone -> İç Santral Planı -> Hedef Dahili -> Çağrı Sonucu
      3. Direct inbound calls (no IVR): Dış Arayan -> Gelen Hat (Trunk) -> Hedef Abone -> Çağrı Sonucu
    """
    if not isinstance(call_meta, dict):
        return None

    import re as _re_cf

    caller_raw = str(call_meta.get("caller_number") or "").strip()
    callee_raw = str(call_meta.get("callee_number") or "").strip()
    status_low = str(call_meta.get("status") or "").strip().lower()
    agent_name = str(call_meta.get("agent_name") or "").strip()
    trunk_name_col = str(call_meta.get("trunk_name") or "").strip()
    ended_by_raw = str(call_meta.get("ended_by") or "").strip()
    _ended_by_tr_map = {
        "customer": "Müşteri",
        "caller": "Arayan",
        "callee": "Aranan",
        "agent": "Temsilci",
        "system": "Sistem",
        "ai": "AI Asistan",
        "unknown": "",
    }
    ended_by = _ended_by_tr_map.get(ended_by_raw.lower(), ended_by_raw)
    device_label = str(call_meta.get("device_label") or "").strip()

    start_dt = call_meta.get("start_time")
    ans_dt = call_meta.get("answered_at")
    end_dt = call_meta.get("end_time")
    talk_sec = int(call_meta.get("talk_duration") or 0)

    total_sec = 0
    if start_dt and end_dt:
        try:
            total_sec = max(0, int((end_dt - start_dt).total_seconds()))
        except Exception:
            total_sec = 0
    ring_sec = 0
    if start_dt and ans_dt:
        try:
            ring_sec = max(0, int((ans_dt - start_dt).total_seconds()))
        except Exception:
            ring_sec = 0
    elif total_sec > 0 and talk_sec > 0:
        ring_sec = max(0, total_sec - talk_sec)
    elif total_sec > 0 and talk_sec == 0:
        ring_sec = total_sec
    if talk_sec == 0 and ans_dt and end_dt:
        try:
            talk_sec = max(0, int((end_dt - ans_dt).total_seconds()))
        except Exception:
            talk_sec = 0

    is_answered = bool(
        ans_dt
        or talk_sec > 0
        or status_low in ("completed", "answered", "transferred")
    ) and status_low not in ("missed", "no_answer", "busy", "failed", "cancelled", "rejected")

    caller_digits = _re_cf.sub(r"\D", "", caller_raw)
    callee_digits = _re_cf.sub(r"\D", "", callee_raw)
    is_caller_internal = bool(caller_user) or (1 <= len(caller_digits) <= 5) or caller_raw.lower().startswith(("ai", "dialer", "outbound"))
    is_callee_internal = bool(callee_user) or (1 <= len(callee_digits) <= 5)

    # Classify flow kind
    if is_caller_internal and is_callee_internal and not trunk_name_col and not (route_info and route_info.get("matched_rule")):
        flow_kind = "internal"
    elif is_caller_internal or (route_info and route_info.get("matched_rule")) or (not is_callee_internal and len(callee_digits) >= 6):
        flow_kind = "outbound"
    else:
        flow_kind = "inbound_direct"

    # Outcome label & status
    if is_live:
        outcome_code = "talking" if is_answered else "ringing"
        outcome_label = "Görüşmede" if is_answered else "Çaldırılıyor"
    elif is_answered:
        outcome_code = "completed"
        outcome_label = f"Başarılı • {_fmt_mmss(talk_sec)}" if talk_sec > 0 else "Başarılı"
    elif status_low == "busy":
        outcome_code = "missed"
        outcome_label = "Meşgul"
    elif status_low in ("missed", "no_answer", "cancelled"):
        outcome_code = "missed"
        outcome_label = "Yanıtlanmadı"
    else:
        outcome_code = "error"
        outcome_label = "Başarısız"

    # Resolve subscriber display labels
    c_ext = str((caller_user or {}).get("extension") or caller_raw or "").strip()
    c_name = str((caller_user or {}).get("full_name") or (caller_user or {}).get("name") or "").strip()
    if not c_name and agent_name and flow_kind in ("outbound", "internal"):
        c_name = agent_name
    if not c_name:
        c_name = f"Dahili {c_ext}" if is_caller_internal and c_ext else (caller_raw or "Arayan")

    t_ext = str((callee_user or {}).get("extension") or callee_raw or "").strip()
    t_name = str((callee_user or {}).get("full_name") or (callee_user or {}).get("name") or "").strip()
    if not t_name and agent_name and flow_kind == "inbound_direct":
        t_name = agent_name

    nodes: List[Dict[str, Any]] = []
    connections: List[Dict[str, Any]] = []
    visited: List[str] = []
    traversed_edges: List[Dict[str, Any]] = []
    node_events: Dict[str, Dict[str, Any]] = {}

    def _add_node(nid: str, ntype: str, title: str, x: int, y: int, value: str = "", extra: Optional[Dict[str, Any]] = None, status: str = "completed", detail: str = "", dur_sec: int = 0):
        nodes.append({
            "id": nid,
            "type": ntype,
            "title": title,
            "x": x,
            "y": y,
            "value": value,
            "extra_fields": extra or {},
        })
        visited.append(nid)
        ev_obj: Dict[str, Any] = {
            "status": status,
            "title": title,
            "type": ntype,
            "detail": detail or value,
        }
        if dur_sec > 0:
            ev_obj["duration_sec"] = int(dur_sec)
        node_events[nid] = ev_obj

    def _link(from_id: str, to_id: str, label: str = "", from_port: str = "output", to_port: str = "input", is_traversed: bool = True):
        cid = f"conn_{from_id}_{from_port}_{to_id}"
        connections.append({
            "id": cid,
            "fromNode": from_id,
            "fromPort": from_port,
            "toNode": to_id,
            "toPort": to_port,
        })
        if is_traversed:
            traversed_edges.append({
                "from_node": from_id,
                "from_port": from_port,
                "to_node": to_id,
                "to_port": to_port,
                "label": label,
            })

    if flow_kind == "outbound":
        wf_name = "Giden Arama Akışı"
        matched_rule = (route_info or {}).get("matched_rule") if isinstance(route_info, dict) else None
        matched_pat = (route_info or {}).get("matched_pattern") if isinstance(route_info, dict) else None
        trunk_dial_num = str((route_info or {}).get("trunk_dial_number") or callee_raw).strip()

        rule_name = str((matched_rule or {}).get("name") or "").strip() or "Varsayılan Dış Çıkış"
        pat_str = ""
        strip_str = ""
        prepend_str = ""
        if isinstance(matched_pat, dict):
            pat_str = str(matched_pat.get("pattern") or "").strip()
            strip_str = str(matched_pat.get("strip") or "").strip()
            prepend_str = str(matched_pat.get("prepend") or "").strip()
        elif isinstance(matched_pat, str):
            pat_str = matched_pat.strip()
        rule_cid = str((matched_rule or {}).get("caller_id") or "").strip()

        # Selected trunk metadata + multi-trunk failover ports
        sel_t_obj = selected_trunk if isinstance(selected_trunk, dict) else None
        sel_t_name = (
            trunk_name_col
            or str((sel_t_obj or {}).get("trunk_name") or (sel_t_obj or {}).get("name") or "").strip()
            or "Varsayılan SIP Trunk"
        )
        sel_t_did = str((sel_t_obj or {}).get("did_number") or (sel_t_obj or {}).get("caller_id") or (sel_t_obj or {}).get("username") or "").strip()
        sel_t_host = str((sel_t_obj or {}).get("host") or (sel_t_obj or {}).get("server") or "").strip()
        sel_t_vlan = str((sel_t_obj or {}).get("vlan_local_ip") or (sel_t_obj or {}).get("local_bind_ip") or "").strip()

        # Build candidate trunk ports if rule/system has multiple trunks
        trunk_ports: List[Dict[str, Any]] = []
        seen_t_names = set()
        raw_cands = list(candidate_trunks or [])
        if sel_t_obj and all(str(ct.get("trunk_name") or ct.get("name") or "") != sel_t_name for ct in raw_cands if isinstance(ct, dict)):
            raw_cands.insert(0, sel_t_obj)
        for idx_t, ct in enumerate(raw_cands[:4]):
            if not isinstance(ct, dict):
                continue
            ctn = str(ct.get("trunk_name") or ct.get("name") or "").strip()
            if not ctn or ctn.lower() in seen_t_names:
                continue
            seen_t_names.add(ctn.lower())
            is_sel_t = (ctn.lower() == sel_t_name.lower()) or (idx_t == 0 and not trunk_name_col)
            trunk_ports.append({
                "id": f"trunk_{idx_t}",
                "label": ctn,
                "did": str(ct.get("did_number") or ct.get("username") or "").strip(),
                "is_selected": is_sel_t,
            })
        if trunk_ports and not any(tp["is_selected"] for tp in trunk_ports):
            trunk_ports.insert(0, {"id": "trunk_sel", "label": sel_t_name, "did": sel_t_did, "is_selected": True})
            trunk_ports = trunk_ports[:4]

        sel_port_id = "output"
        if len(trunk_ports) > 1:
            sel_tp = next((tp for tp in trunk_ports if tp["is_selected"]), trunk_ports[0])
            sel_port_id = sel_tp["id"]

        # 1. Dahili Abone (360px column pitch -> ~150px clear gap for readable edge pills)
        _add_node(
            "out_caller",
            "outbound_caller",
            "Dahili Abone",
            30,
            100,
            value=c_name,
            extra={
                "extension": c_ext,
                "device_label": device_label,
                "subtitle": f"Dahili {c_ext}" if c_ext and c_ext not in c_name else "",
            },
            detail=f"{c_name} ({c_ext})" if c_ext else c_name,
        )

        # 2. Arama Planı (Giden Arama Kuralı)
        transform_txt = f"{callee_raw} → {trunk_dial_num}" if (trunk_dial_num and trunk_dial_num != callee_raw) else ""
        _add_node(
            "out_route",
            "outbound_route",
            "Arama Planı",
            390,
            84,
            value=rule_name,
            extra={
                "pattern": pat_str or "Otomatik Eşleşme",
                "strip": strip_str,
                "prepend": prepend_str,
                "transform": transform_txt,
                "caller_id": rule_cid,
                "matched": bool(matched_rule),
            },
            detail=f"{rule_name} ({pat_str})" if pat_str else rule_name,
        )
        _link("out_caller", "out_route", label=(callee_raw[:16] if callee_raw else "Dış Arama"))

        # 3. Dış Hat (SIP Trunk)
        trunk_y = 56 if len(trunk_ports) > 1 else 96
        _add_node(
            "out_trunk",
            "outbound_trunk",
            "Dış Hat (Trunk)",
            760,
            trunk_y,
            value=sel_t_name,
            extra={
                "did_number": sel_t_did,
                "host": sel_t_host,
                "vlan_ip": sel_t_vlan,
                "trunk_ports": trunk_ports if len(trunk_ports) > 1 else [],
            },
            detail=f"{sel_t_name}" + (f" ({sel_t_did})" if sel_t_did and sel_t_did != sel_t_name else ""),
        )
        route_edge_lbl = f"Kalıp: {pat_str}" if pat_str else (f"CID: {rule_cid[-10:]}" if rule_cid else "Çıkış Rotası")
        _link("out_route", "out_trunk", label=route_edge_lbl)

        # 4. Aranan Hedef
        target_status = ("talking" if is_answered else "ringing") if is_live else ("completed" if is_answered else outcome_code)
        _add_node(
            "out_target",
            "outbound_target",
            "Aranan Hedef",
            1140,
            96,
            value=callee_raw or trunk_dial_num or "Hedef",
            extra={
                "dialed_number": trunk_dial_num if trunk_dial_num != callee_raw else "",
                "ring_sec": ring_sec,
                "talk_sec": talk_sec,
                "answered": is_answered,
            },
            status=target_status,
            detail=f"{callee_raw} • {outcome_label}",
            dur_sec=ring_sec if not is_answered else talk_sec,
        )
        trunk_edge_lbl = "Çaldırılıyor" if (is_live and not is_answered) else (f"{ring_sec}sn çaldı" if ring_sec > 0 else "Dış Hat Çıkışı")
        _link("out_trunk", "out_target", label=trunk_edge_lbl, from_port=sel_port_id)

        # 5. Çağrı Sonucu (only for finished calls)
        if not is_live:
            _add_node(
                "out_result",
                "outbound_result",
                "Çağrı Sonucu",
                1500,
                96,
                value=outcome_label,
                extra={
                    "outcome": outcome_code,
                    "ended_by": ended_by,
                    "talk_sec": talk_sec,
                    "answered": is_answered,
                },
                status=outcome_code,
                detail="",
            )
            res_edge_lbl = f"Yanıtlandı • {_fmt_sec_tr(talk_sec)}" if is_answered else outcome_label
            _link("out_target", "out_result", label=res_edge_lbl)
            last_nid = "out_result"
            last_status = outcome_code
            last_detail = ""
        else:
            last_nid = "out_target"
            last_status = outcome_code
            last_detail = f"{callee_raw} • {outcome_label}"

    elif flow_kind == "internal":
        wf_name = "Dahili Arama Akışı"
        target_disp = f"{t_name}" if t_name else f"Dahili {t_ext}"

        _add_node(
            "out_caller",
            "outbound_caller",
            "Arayan Abone",
            30,
            100,
            value=c_name,
            extra={
                "extension": c_ext,
                "device_label": device_label,
                "subtitle": f"Dahili {c_ext}" if c_ext and c_ext not in c_name else "",
            },
            detail=f"{c_name} ({c_ext})",
        )
        _add_node(
            "out_route",
            "outbound_route",
            "Dahili Arama Planı",
            390,
            96,
            value="İç Santral Yönlendirme",
            extra={
                "pattern": f"Dahili {c_ext} → {t_ext}",
                "matched": True,
            },
            detail=f"Dahili {c_ext} → {t_ext}",
        )
        _link("out_caller", "out_route", label=f"Dahili {t_ext}")

        _add_node(
            "out_target",
            "outbound_target",
            "Hedef Dahili",
            760,
            96,
            value=target_disp,
            extra={
                "dialed_number": f"Dahili {t_ext}" if t_ext and t_ext not in target_disp else "",
                "ring_sec": ring_sec,
                "talk_sec": talk_sec,
                "answered": is_answered,
            },
            status=("talking" if is_answered else "ringing") if is_live else ("completed" if is_answered else outcome_code),
            detail=f"{target_disp} • {outcome_label}",
            dur_sec=talk_sec if is_answered else ring_sec,
        )
        _link("out_route", "out_target", label=f"{ring_sec}sn çaldı" if ring_sec > 0 else "İç Hat")

        if not is_live:
            _add_node(
                "out_result",
                "outbound_result",
                "Çağrı Sonucu",
                1125,
                96,
                value=outcome_label,
                extra={
                    "outcome": outcome_code,
                    "ended_by": ended_by,
                    "talk_sec": talk_sec,
                    "answered": is_answered,
                },
                status=outcome_code,
                detail="",
            )
            _link("out_target", "out_result", label=f"Yanıtlandı • {_fmt_sec_tr(talk_sec)}" if is_answered else outcome_label)
            last_nid = "out_result"
            last_status = outcome_code
            last_detail = ""
        else:
            last_nid = "out_target"
            last_status = outcome_code
            last_detail = f"{target_disp} • {outcome_label}"

    else:
        # Direct inbound call without a saved IVR workflow
        wf_name = "Gelen Doğrudan Arama Akışı"
        sel_t_obj = selected_trunk if isinstance(selected_trunk, dict) else None
        in_trunk_name = (
            trunk_name_col
            or str((sel_t_obj or {}).get("trunk_name") or (sel_t_obj or {}).get("name") or "").strip()
            or "Gelen SIP Trunk"
        )
        in_trunk_did = str((sel_t_obj or {}).get("did_number") or (sel_t_obj or {}).get("username") or "").strip()
        target_disp = t_name or (f"Dahili {t_ext}" if t_ext else "Santral")

        _add_node(
            "out_caller",
            "outbound_caller",
            "Dış Arayan",
            30,
            100,
            value=caller_raw or "Bilinmeyen",
            extra={"subtitle": "Gelen Dış Çağrı"},
            detail=caller_raw or "Dış Arayan",
        )
        _add_node(
            "out_trunk",
            "outbound_trunk",
            "Gelen Hat (Trunk)",
            390,
            96,
            value=in_trunk_name,
            extra={"did_number": in_trunk_did, "trunk_ports": []},
            detail=in_trunk_name,
        )
        _link("out_caller", "out_trunk", label="Gelen Hat")

        _add_node(
            "out_target",
            "outbound_target",
            "Hedef Abone",
            760,
            96,
            value=target_disp,
            extra={
                "dialed_number": f"Dahili {t_ext}" if t_ext and t_ext not in target_disp else "",
                "ring_sec": ring_sec,
                "talk_sec": talk_sec,
                "answered": is_answered,
            },
            status=("talking" if is_answered else "ringing") if is_live else ("completed" if is_answered else outcome_code),
            detail=f"{target_disp} • {outcome_label}",
            dur_sec=talk_sec if is_answered else ring_sec,
        )
        _link("out_trunk", "out_target", label=f"{ring_sec}sn çaldı" if ring_sec > 0 else "Doğrudan")

        if not is_live:
            _add_node(
                "out_result",
                "outbound_result",
                "Çağrı Sonucu",
                1125,
                96,
                value=outcome_label,
                extra={
                    "outcome": outcome_code,
                    "ended_by": ended_by,
                    "talk_sec": talk_sec,
                    "answered": is_answered,
                },
                status=outcome_code,
                detail="",
            )
            _link("out_target", "out_result", label=f"Yanıtlandı • {_fmt_sec_tr(talk_sec)}" if is_answered else outcome_label)
            last_nid = "out_result"
            last_status = outcome_code
            last_detail = ""
        else:
            last_nid = "out_target"
            last_status = outcome_code
            last_detail = f"{target_disp} • {outcome_label}"

    wf_id = f"synth_{flow_kind}_{call_meta.get('id') or 'call'}"
    return {
        "workflow": {
            "id": wf_id,
            "name": wf_name,
            "nodes": nodes,
            "connections": connections,
        },
        "trace": {
            "has_callflow": True,
            "synthesized": True,
            "flow_kind": flow_kind,
            "workflow_id": wf_id,
            "workflow_name": wf_name,
            "visited_node_ids": visited,
            "traversed_edges": traversed_edges,
            "current_node_id": last_nid,
            "current_node_status": last_status,
            "current_node_detail": last_detail,
            "node_events": node_events,
        },
    }
