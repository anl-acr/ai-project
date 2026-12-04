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
