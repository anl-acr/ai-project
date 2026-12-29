"""
Real-time Wallboard & Queue Traffic Telemetry Service.

Maintains lightweight, per-tenant in-memory ring buffers (up to 24h) powering
the Wallboard "Grafik Modu" (Analytics View):
  1. Agent & Call Load multi-series (Available/Active, On Break, Busy/In-Call, Waiting Calls)
  2. High-resolution Queue Traffic (5s / 15s / 30s / 1m buckets per queue & aggregate)
  3. Time-series history for all 8 Wallboard KPI cards:
     - Sırada Bekleyen (waiting)
     - AI Başarılı Çözüm (ai_resolved)
     - Servis Seviyesi SL (service_level)
     - Müsait Temsilci (available)
     - Molada Temsilci (on_break)
     - Cevapsız Çağrı (missed_calls)
     - Ort. Konuşma AHT (avg_hold_time)
     - Bugünkü Toplam Çağrı (total_calls)

Cold-start backfill loads the last 24h of Call history once from PostgreSQL so
charts are immediately populated after a backend restart, while live AMI queue
events and a 10s lightweight sampler append real-time data with zero DB bloat.
"""

from __future__ import annotations

import asyncio
import datetime
import threading
import time
from collections import deque
from typing import Any, Dict, List, Optional, Tuple

KPI_SLOT_SEC = 10
MAX_KPI_SLOTS = 8640       # 24 hours @ 10-second resolution

QUEUE_SLOT_SEC = 5
MAX_QUEUE_SLOTS = 17280    # 24 hours @ 5-second resolution

_LOCK = threading.RLock()
_TENANT_STORES: Dict[str, Dict[str, Any]] = {}
_SAMPLER_TASK: Optional[asyncio.Task] = None


def _norm_tenant(tid: Optional[str]) -> str:
    s = str(tid or "tenant-default").strip()
    if not s or s == "default":
        return "tenant-default"
    return s


def _norm_queue_key(q: Optional[str]) -> str:
    s = str(q or "").strip()
    return s if s else "__all__"


def _get_store(tenant_id: str) -> Dict[str, Any]:
    tid = _norm_tenant(tenant_id)
    st = _TENANT_STORES.get(tid)
    if st is None:
        st = {
            "kpi_slots": deque(maxlen=MAX_KPI_SLOTS),
            "kpi_index": {},           # slot_ts -> dict
            "queue_slots": {},         # q_key -> deque(maxlen=MAX_QUEUE_SLOTS)
            "queue_index": {},         # q_key -> {slot_ts -> dict}
            "queue_waiting_live": {},  # q_key -> int
            "queue_labels": {},        # q_key -> display label
            "backfilled": False,
            "last_sample_ts": 0.0,
            "last_totals": {
                "ai_resolved": 0,
                "missed_calls": 0,
                "total_calls": 0,
            },
        }
        _TENANT_STORES[tid] = st
    return st


def _fmt_tr_time(ts: float, with_seconds: bool = True) -> str:
    dt_tr = datetime.datetime.utcfromtimestamp(ts) + datetime.timedelta(hours=3)
    return dt_tr.strftime("%H:%M:%S" if with_seconds else "%H:%M")


def _ensure_kpi_slot_locked(store: Dict[str, Any], slot_ts: int) -> Dict[str, Any]:
    existing = store["kpi_index"].get(slot_ts)
    if existing is not None:
        return existing

    slots: deque = store["kpi_slots"]
    if len(slots) >= MAX_KPI_SLOTS:
        oldest = slots[0]
        store["kpi_index"].pop(oldest["slot_ts"], None)

    bucket = {
        "slot_ts": slot_ts,
        "available": 0,
        "on_break": 0,
        "busy": 0,
        "waiting": 0,
        "ai_resolved": 0,
        "ai_resolved_delta": 0,
        "service_level": 100.0,
        "missed_calls": 0,
        "missed_delta": 0,
        "avg_hold_time": 0,
        "total_calls": 0,
        "total_delta": 0,
    }
    # Maintain chronological order if backfilling out-of-order
    if slots and slot_ts < slots[-1]["slot_ts"]:
        # Rare during backfill merge; caller will sort once after backfill
        slots.append(bucket)
    else:
        slots.append(bucket)
    store["kpi_index"][slot_ts] = bucket
    return bucket


def _ensure_queue_slot_locked(store: Dict[str, Any], q_key: str, slot_ts: int) -> Dict[str, Any]:
    q_deques = store["queue_slots"]
    q_indices = store["queue_index"]

    dq = q_deques.get(q_key)
    idx = q_indices.get(q_key)
    if dq is None:
        dq = deque(maxlen=MAX_QUEUE_SLOTS)
        idx = {}
        q_deques[q_key] = dq
        q_indices[q_key] = idx

    existing = idx.get(slot_ts)
    if existing is not None:
        return existing

    if len(dq) >= MAX_QUEUE_SLOTS:
        oldest = dq[0]
        idx.pop(oldest["slot_ts"], None)

    bucket = {
        "slot_ts": slot_ts,
        "entered": 0,
        "answered": 0,
        "abandoned": 0,
    }
    dq.append(bucket)
    idx[slot_ts] = bucket
    return bucket


def _resolve_queue_tenant_and_key(queue_ref: str) -> Tuple[str, str, str]:
    """Resolves a queue extension or name from AMI into (tenant_id, canonical_key, display_name)."""
    q_clean = str(queue_ref or "").strip()
    if not q_clean:
        return "tenant-default", "__all__", "Tüm Kuyruklar"
    try:
        from backend.main import settings_db
        for q in (settings_db.get("queues") or []):
            if not isinstance(q, dict):
                continue
            q_ext = str(q.get("extension") or "").strip()
            q_name = str(q.get("name") or "").strip()
            q_id = str(q.get("id") or "").strip()
            if q_clean in (q_ext, q_name, q_id) or q_clean.lower() == q_name.lower():
                tid = _norm_tenant(q.get("tenant_id"))
                canonical = q_ext or q_name or q_clean
                label = q_name or (f"Kuyruk {q_ext}" if q_ext else q_clean)
                return tid, canonical, label
    except Exception:
        pass
    return "tenant-default", q_clean, q_clean


def record_queue_traffic_event(
    event_type: str,
    queue_ref: str,
    tenant_id_hint: Optional[str] = None,
    count_hint: Optional[int] = None,
    now_ts: Optional[float] = None,
) -> None:
    """
    Non-blocking real-time hook called by AMI QueueCallerJoin / AgentConnect /
    QueueCallerAbandon / QueueCallerLeave (and direct queue routing).
    """
    ev = str(event_type or "").strip().lower()
    if ev not in ("join", "connect", "abandon", "leave"):
        return

    ts = float(now_ts if now_ts is not None else time.time())
    slot_ts = int(ts // QUEUE_SLOT_SEC) * QUEUE_SLOT_SEC
    resolved_tid, q_key, q_label = _resolve_queue_tenant_and_key(queue_ref)
    tid = _norm_tenant(tenant_id_hint or resolved_tid)

    with _LOCK:
        store = _get_store(tid)
        if q_key != "__all__":
            store["queue_labels"][q_key] = q_label

        target_keys = ["__all__"]
        if q_key != "__all__":
            target_keys.append(q_key)

        for tk in target_keys:
            b = _ensure_queue_slot_locked(store, tk, slot_ts)
            if ev == "join":
                b["entered"] += 1
            elif ev == "connect":
                b["answered"] += 1
            elif ev == "abandon":
                b["abandoned"] += 1

        # Maintain live waiting caller count per queue
        if q_key != "__all__":
            cur_w = int(store["queue_waiting_live"].get(q_key, 0) or 0)
            if count_hint is not None and count_hint >= 0:
                if ev == "join":
                    store["queue_waiting_live"][q_key] = max(1, int(count_hint))
                elif ev == "leave":
                    store["queue_waiting_live"][q_key] = max(0, int(count_hint))
            else:
                if ev == "join":
                    store["queue_waiting_live"][q_key] = cur_w + 1
                elif ev in ("connect", "abandon", "leave"):
                    store["queue_waiting_live"][q_key] = max(0, cur_w - 1)


def record_kpi_point_for_test(
    tenant_id: str,
    now_ts: float,
    available: int = 0,
    on_break: int = 0,
    busy: int = 0,
    waiting: int = 0,
    ai_resolved: int = 0,
    service_level: float = 100.0,
    missed_calls: int = 0,
    avg_hold_time: int = 0,
    total_calls: int = 0,
    ai_resolved_delta: int = 0,
    missed_delta: int = 0,
    total_delta: int = 0,
) -> None:
    """Helper for unit/smoke verification tests without touching PostgreSQL."""
    slot_ts = int(now_ts // KPI_SLOT_SEC) * KPI_SLOT_SEC
    with _LOCK:
        store = _get_store(tenant_id)
        store["backfilled"] = True
        b = _ensure_kpi_slot_locked(store, slot_ts)
        b["available"] = int(available)
        b["on_break"] = int(on_break)
        b["busy"] = int(busy)
        b["waiting"] = int(waiting)
        b["ai_resolved"] = int(ai_resolved)
        b["ai_resolved_delta"] += int(ai_resolved_delta)
        b["service_level"] = round(float(service_level), 1)
        b["missed_calls"] = int(missed_calls)
        b["missed_delta"] += int(missed_delta)
        b["avg_hold_time"] = int(avg_hold_time)
        b["total_calls"] = int(total_calls)
        b["total_delta"] += int(total_delta)
        store["last_sample_ts"] = float(now_ts)


def _get_live_waiting_total_locked(store: Dict[str, Any]) -> int:
    return sum(max(0, int(v or 0)) for v in store["queue_waiting_live"].values())


async def _backfill_tenant_from_db_once(target_tenant: str, sl_target_sec: int = 20) -> None:
    """
    One-time cold-start backfill from PostgreSQL `calls` (last 24h) so charts
    immediately show real intraday history right after a server restart.
    """
    tid = _norm_tenant(target_tenant)
    with _LOCK:
        st_check = _get_store(tid)
        if st_check["backfilled"]:
            return

    try:
        from sqlalchemy import select, or_
        from backend.database.database import AsyncSessionLocal
        from backend.database.models import Call, PBXQueue
        from backend.main import (
            is_global_tenant,
            is_default_tenant,
            _resolve_authoritative_talk_seconds,
        )

        now_utc = datetime.datetime.utcnow()
        cutoff_24h = now_utc - datetime.timedelta(hours=24)
        today_start_utc = (now_utc + datetime.timedelta(hours=3)).replace(
            hour=0, minute=0, second=0, microsecond=0
        ) - datetime.timedelta(hours=3)

        async with AsyncSessionLocal() as session:
            # Load tenant queues
            q_stmt = select(PBXQueue)
            if not is_global_tenant(tid):
                if is_default_tenant(tid):
                    q_stmt = q_stmt.where(or_(PBXQueue.tenant_id.in_(["tenant-default", "default"]), PBXQueue.tenant_id.is_(None)))
                else:
                    q_stmt = q_stmt.where(PBXQueue.tenant_id == tid)
            q_rows = (await session.execute(q_stmt)).scalars().all()
            q_ext_map: Dict[str, str] = {}
            q_name_map: Dict[str, str] = {}
            for qr in q_rows:
                qe = str(qr.extension or "").strip()
                qn = str(qr.name or "").strip()
                if qe:
                    q_ext_map[qe] = qn or f"Kuyruk {qe}"
                if qn:
                    q_name_map[qn.lower()] = qe or qn

            # Load last 24h calls ordered chronologically
            c_stmt = select(Call).where(Call.start_time >= cutoff_24h).order_by(Call.start_time.asc())
            if not is_global_tenant(tid):
                if is_default_tenant(tid):
                    c_stmt = c_stmt.where(or_(Call.tenant_id.in_(["tenant-default", "default"]), Call.tenant_id.is_(None)))
                else:
                    c_stmt = c_stmt.where(Call.tenant_id == tid)
            calls_rows = (await session.execute(c_stmt)).scalars().all()

        # Build historical buckets in memory
        epoch_base = datetime.datetime(1970, 1, 1)
        cum_total_today = 0
        cum_ai_today = 0
        cum_missed_today = 0
        cum_sl_ok = 0
        cum_talk_sum = 0
        cum_talk_cnt = 0

        with _LOCK:
            store = _get_store(tid)
            if store["backfilled"]:
                return
            for qe, qn in q_ext_map.items():
                store["queue_labels"][qe] = qn

            for c in calls_rows:
                if not c.start_time:
                    continue
                st_dt = c.start_time.replace(tzinfo=None)
                c_ts = (st_dt - epoch_base).total_seconds()
                c_status = str(c.status or "").strip().lower()
                callee = str(c.callee_number or "").strip()
                hsrc = str(c.hangup_source or "").strip()

                # Identify queue match (for Kuyruk Trafiği)
                matched_q_key = None
                if callee in q_ext_map:
                    matched_q_key = callee
                elif callee.lower() in q_name_map:
                    matched_q_key = q_name_map[callee.lower()]
                elif hsrc.startswith("queue:") and ":" in hsrc:
                    hq = hsrc.split(":", 1)[1].strip()
                    if hq in q_ext_map:
                        matched_q_key = hq
                    elif hq.lower() in q_name_map:
                        matched_q_key = q_name_map[hq.lower()]
                    elif hq:
                        matched_q_key = hq

                q_slot = int(c_ts // QUEUE_SLOT_SEC) * QUEUE_SLOT_SEC
                is_answered = c_status in ("completed", "transferred", "answered")
                is_missed = c_status in ("no_answer", "missed", "failed", "busy", "cancelled", "abandoned")

                # Always populate "__all__" queue traffic for calls that hit a queue (or all inbound calls if no queues matched)
                if matched_q_key:
                    for tk in ("__all__", matched_q_key):
                        qb = _ensure_queue_slot_locked(store, tk, q_slot)
                        qb["entered"] += 1
                        if is_answered:
                            qb["answered"] += 1
                        elif is_missed:
                            qb["abandoned"] += 1

                # Populate KPI 10s slots
                k_slot = int(c_ts // KPI_SLOT_SEC) * KPI_SLOT_SEC
                kb = _ensure_kpi_slot_locked(store, k_slot)
                kb["total_delta"] += 1
                if c_status == "completed":
                    kb["ai_resolved_delta"] += 1
                if is_missed:
                    kb["missed_delta"] += 1

                # Running intraday cumulative stats (for today's calls)
                if st_dt >= today_start_utc:
                    cum_total_today += 1
                    if c_status == "completed":
                        cum_ai_today += 1
                    if is_missed:
                        cum_missed_today += 1
                    if is_answered:
                        talk_sec = _resolve_authoritative_talk_seconds(c) if (c.end_time and c.start_time) else 0
                        if c.end_time and c.start_time:
                            cum_talk_sum += talk_sec
                            cum_talk_cnt += 1
                        if c.answered_at and c.start_time:
                            wait_sec = max(0, int((c.answered_at - c.start_time).total_seconds()))
                        elif c.end_time and c.start_time:
                            wall_sec = max(0, int((c.end_time - c.start_time).total_seconds()))
                            wait_sec = max(0, wall_sec - talk_sec)
                        else:
                            wait_sec = 0
                        if wait_sec <= sl_target_sec:
                            cum_sl_ok += 1

                    kb["total_calls"] = cum_total_today
                    kb["ai_resolved"] = cum_ai_today
                    kb["missed_calls"] = cum_missed_today
                    kb["service_level"] = round(
                        min(100.0, (cum_sl_ok / cum_total_today) * 100.0) if cum_total_today > 0 else 100.0,
                        1,
                    )
                    kb["avg_hold_time"] = round(cum_talk_sum / cum_talk_cnt) if cum_talk_cnt > 0 else 0

            # Ensure chronological order after backfill
            if len(store["kpi_slots"]) > 1:
                sorted_kpi = sorted(store["kpi_slots"], key=lambda x: x["slot_ts"])
                store["kpi_slots"] = deque(sorted_kpi[-MAX_KPI_SLOTS:], maxlen=MAX_KPI_SLOTS)
                store["kpi_index"] = {b["slot_ts"]: b for b in store["kpi_slots"]}
            for qk, dq in list(store["queue_slots"].items()):
                if len(dq) > 1:
                    sorted_q = sorted(dq, key=lambda x: x["slot_ts"])
                    new_dq = deque(sorted_q[-MAX_QUEUE_SLOTS:], maxlen=MAX_QUEUE_SLOTS)
                    store["queue_slots"][qk] = new_dq
                    store["queue_index"][qk] = {b["slot_ts"]: b for b in new_dq}

            store["last_totals"] = {
                "ai_resolved": cum_ai_today,
                "missed_calls": cum_missed_today,
                "total_calls": cum_total_today,
            }
            store["backfilled"] = True
    except Exception as exc:
        print(f"[WallboardTelemetry Backfill Warning] ({tid}): {exc}")
        with _LOCK:
            _get_store(tid)["backfilled"] = True


async def _compute_live_agent_counts_for_tenant(target_tenant: str) -> Tuple[int, int, int, int]:
    """
    Computes live (available, on_break, busy, queue_waiting) for `target_tenant`
    using the exact same live agent status & active call pipeline as WallboardPanel.
    """
    tid = _norm_tenant(target_tenant)
    try:
        from backend.main import get_reports_agents, settings_db
        from backend.services.ami_manager import channel_states

        agents_map = await get_reports_agents(user_info={"tenant_id": tid})
        # Deduplicate by user extension/id (agents_map keys each agent by id, str(id), and ext)
        seen_ids = set()
        available = 0
        on_break = 0
        busy = 0
        for _, info in (agents_map or {}).items():
            if not isinstance(info, dict):
                continue
            uid_k = str(info.get("user_id") or info.get("extension") or "").strip()
            if not uid_k or uid_k in seen_ids:
                continue
            seen_ids.add(uid_k)
            if not info.get("is_logged_in"):
                continue
            st_lbl = str(info.get("status") or "").strip()
            if st_lbl == "Müsait":
                available += 1
            elif st_lbl == "Molada":
                on_break += 1
            elif st_lbl in ("Görüşmede", "Meşgul", "ACW / İşlemde"):
                busy += 1

        with _LOCK:
            store = _get_store(tid)
            waiting = _get_live_waiting_total_locked(store)

        # Fallback check: if channel_states has active channels targeting a tenant queue with state=="ringing"
        if waiting == 0:
            q_exts = {
                str(q.get("extension") or "").strip()
                for q in (settings_db.get("queues") or [])
                if isinstance(q, dict)
                and _norm_tenant(q.get("tenant_id")) == tid
                and q.get("extension")
            }
            if q_exts:
                for _, ch_info in list(channel_states.items()):
                    if isinstance(ch_info, dict):
                        ext_v = str(ch_info.get("exten") or "").strip()
                        st_v = str(ch_info.get("state") or "").lower()
                        if ext_v in q_exts and st_v in ("ringing", "waiting"):
                            waiting += 1

        return available, on_break, busy, waiting
    except Exception:
        return 0, 0, 0, 0


async def sample_wallboard_tenant_once(target_tenant: str, sl_target_sec: int = 20, now_ts: Optional[float] = None) -> None:
    """Captures one 10s snapshot of live agent states + Wallboard KPIs into the tenant ring buffer."""
    tid = _norm_tenant(target_tenant)
    ts = float(now_ts if now_ts is not None else time.time())
    slot_ts = int(ts // KPI_SLOT_SEC) * KPI_SLOT_SEC

    await _backfill_tenant_from_db_once(tid, sl_target_sec=sl_target_sec)

    try:
        from backend.main import _compute_wallboard_stats_for_tenant

        wb_stats, (avail_c, brk_c, busy_c, wait_c) = await asyncio.gather(
            _compute_wallboard_stats_for_tenant(tid, sl_target_sec),
            _compute_live_agent_counts_for_tenant(tid),
        )
        eff_waiting = max(int(wb_stats.get("queueCount") or 0), int(wait_c))
        ai_res = int(wb_stats.get("aiResolvedCount") or 0)
        sl_val = float(wb_stats.get("serviceLevel") if wb_stats.get("serviceLevel") is not None else 100.0)
        missed_c = int(wb_stats.get("missedCallsCount") or 0)
        aht_sec = int(wb_stats.get("avgHoldTime") or 0)
        total_c = int(wb_stats.get("totalTodayCalls") or 0)

        with _LOCK:
            store = _get_store(tid)
            prev_t = store["last_totals"]
            d_ai = max(0, ai_res - int(prev_t.get("ai_resolved") or 0)) if store["last_sample_ts"] > 0 else 0
            d_missed = max(0, missed_c - int(prev_t.get("missed_calls") or 0)) if store["last_sample_ts"] > 0 else 0
            d_total = max(0, total_c - int(prev_t.get("total_calls") or 0)) if store["last_sample_ts"] > 0 else 0

            b = _ensure_kpi_slot_locked(store, slot_ts)
            b["available"] = avail_c
            b["on_break"] = brk_c
            b["busy"] = busy_c
            b["waiting"] = eff_waiting
            b["ai_resolved"] = ai_res
            b["ai_resolved_delta"] += d_ai
            b["service_level"] = round(sl_val, 1)
            b["missed_calls"] = missed_c
            b["missed_delta"] += d_missed
            b["avg_hold_time"] = aht_sec
            b["total_calls"] = total_c
            b["total_delta"] += d_total

            store["last_totals"] = {
                "ai_resolved": ai_res,
                "missed_calls": missed_c,
                "total_calls": total_c,
            }
            store["last_sample_ts"] = ts
    except Exception as exc:
        print(f"[WallboardTelemetry Sample Warning] ({tid}): {exc}")


async def _sampler_loop():
    await asyncio.sleep(4.0)
    while True:
        try:
            from backend.main import settings_db
            tids = {"tenant-default"}
            for u in (settings_db.get("users") or []):
                if isinstance(u, dict) and u.get("tenant_id"):
                    tids.add(_norm_tenant(u.get("tenant_id")))
            for tid in list(tids):
                await sample_wallboard_tenant_once(tid, sl_target_sec=20)
        except Exception as exc:
            print(f"[WallboardTelemetry Loop Warning]: {exc}")
        await asyncio.sleep(KPI_SLOT_SEC)


def start_wallboard_telemetry_sampler():
    global _SAMPLER_TASK
    try:
        if _SAMPLER_TASK is None or _SAMPLER_TASK.done():
            _SAMPLER_TASK = asyncio.create_task(_sampler_loop())
    except Exception as exc:
        print(f"[WallboardTelemetry Startup Warning]: {exc}")


def _list_tenant_queues_meta(tenant_id: str, store: Dict[str, Any]) -> List[Dict[str, str]]:
    tid = _norm_tenant(tenant_id)
    found: Dict[str, str] = {}
    try:
        from backend.main import settings_db, is_global_tenant, is_default_tenant
        for q in (settings_db.get("queues") or []):
            if not isinstance(q, dict):
                continue
            qt = _norm_tenant(q.get("tenant_id"))
            if not is_global_tenant(tid):
                if is_default_tenant(tid):
                    if qt not in ("tenant-default", "default"):
                        continue
                elif qt != tid:
                    continue
            q_ext = str(q.get("extension") or "").strip()
            q_name = str(q.get("name") or "").strip()
            key = q_ext or q_name
            if key:
                found[key] = q_name or f"Kuyruk {q_ext}"
    except Exception:
        pass

    for qk, ql in (store.get("queue_labels") or {}).items():
        if qk != "__all__" and qk not in found:
            found[qk] = ql

    result = [{"key": "__all__", "name": "Tüm Kuyruklar"}]
    for k, name in sorted(found.items(), key=lambda x: x[1].lower()):
        result.append({"key": k, "name": name})
    return result


async def get_wallboard_telemetry_snapshot(
    tenant_id: str,
    window: str = "1h",
    slice_sec: int = 5,
    queue_key: str = "__all__",
    sl_seconds: int = 20,
    now_ts: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Returns aggregated time-series for Wallboard Grafik Modu:
      - `agent_load_series`: time-aligned buckets for Available, On Break, Busy, Waiting + all 8 KPIs
      - `queue_traffic_series`: high-res (5s/15s/30s/60s) traffic bars for selected queue or all queues
      - `current`: latest live values for headers & summary counters
      - `queues`: list of selectable tenant queues
    """
    tid = _norm_tenant(tenant_id)
    ts = float(now_ts if now_ts is not None else time.time())

    # On-demand backfill + fresh sample if stale (skipped when test passes explicit now_ts)
    if now_ts is None:
        with _LOCK:
            st_pre = _get_store(tid)
            needs_refresh = (not st_pre["backfilled"]) or ((ts - float(st_pre.get("last_sample_ts") or 0.0)) >= 8.0)
        if needs_refresh:
            await sample_wallboard_tenant_once(tid, sl_target_sec=sl_seconds, now_ts=ts)

    # Window -> (total_seconds, kpi_bucket_seconds, default_queue_slice_seconds)
    win_cfg = {
        "15m": (15 * 60, 20, 5),      # 45 KPI pts @ 20s; queue default 5s (180 bars)
        "1h":  (60 * 60, 60, 15),     # 60 KPI pts @ 1m;  queue default 15s (or 5s -> 720 max capped)
        "6h":  (6 * 3600, 300, 60),   # 72 KPI pts @ 5m;  queue default 60s
        "24h": (24 * 3600, 900, 300), # 96 KPI pts @ 15m; queue default 5m
    }
    win_key = str(window or "1h").strip().lower()
    if win_key not in win_cfg:
        win_key = "1h"
    win_sec, kpi_bucket_sec, def_q_slice = win_cfg[win_key]

    # Clamp queue slice to sane visual bar count (<= 240 bars) while honoring user's 5s/15s/30s/60s choice
    try:
        req_slice = int(slice_sec or def_q_slice)
    except Exception:
        req_slice = def_q_slice
    if req_slice not in (5, 10, 15, 30, 60, 300):
        req_slice = def_q_slice
    eff_q_slice = req_slice
    # Keep SVG crisp & fast even on 24h view
    if win_sec // eff_q_slice > 240:
        for cand in (5, 10, 15, 30, 60, 300, 600):
            if win_sec // cand <= 240:
                eff_q_slice = cand
                break

    q_filter = _norm_queue_key(queue_key)
    if q_filter.lower() in ("all", "tumu", "tümü"):
        q_filter = "__all__"

    with _LOCK:
        store = _get_store(tid)
        kpi_raw = list(store["kpi_slots"])
        q_raw = list((store["queue_slots"].get(q_filter) or []))
        queues_meta = _list_tenant_queues_meta(tid, store)
        live_waiting_total = _get_live_waiting_total_locked(store)
        live_waiting_sel = (
            live_waiting_total
            if q_filter == "__all__"
            else int(store["queue_waiting_live"].get(q_filter, 0) or 0)
        )

    # 1. Aggregate KPI & Agent Load series
    end_kpi_b = int(ts // kpi_bucket_sec) * kpi_bucket_sec
    num_kpi_b = max(1, win_sec // kpi_bucket_sec)
    start_kpi_b = end_kpi_b - (num_kpi_b - 1) * kpi_bucket_sec

    kpi_agg: Dict[int, Dict[str, Any]] = {}
    last_before_window: Optional[Dict[str, Any]] = None
    for sl in kpi_raw:
        st_ts = int(sl["slot_ts"])
        if st_ts < start_kpi_b:
            last_before_window = sl
            continue
        if st_ts > end_kpi_b + kpi_bucket_sec:
            continue
        b_ts = (st_ts // kpi_bucket_sec) * kpi_bucket_sec
        rec = kpi_agg.get(b_ts)
        if rec is None:
            kpi_agg[b_ts] = {
                "available": int(sl["available"]),
                "on_break": int(sl["on_break"]),
                "busy": int(sl["busy"]),
                "waiting": int(sl["waiting"]),
                "ai_resolved": int(sl["ai_resolved"]),
                "ai_resolved_delta": int(sl["ai_resolved_delta"]),
                "service_level": float(sl["service_level"]),
                "missed_calls": int(sl["missed_calls"]),
                "missed_delta": int(sl["missed_delta"]),
                "avg_hold_time": int(sl["avg_hold_time"]),
                "total_calls": int(sl["total_calls"]),
                "total_delta": int(sl["total_delta"]),
            }
        else:
            # Keep latest snapshot values & peak waiting, sum deltas
            rec["available"] = int(sl["available"])
            rec["on_break"] = int(sl["on_break"])
            rec["busy"] = int(sl["busy"])
            rec["waiting"] = max(rec["waiting"], int(sl["waiting"]))
            rec["ai_resolved"] = max(rec["ai_resolved"], int(sl["ai_resolved"]))
            rec["ai_resolved_delta"] += int(sl["ai_resolved_delta"])
            rec["service_level"] = float(sl["service_level"])
            rec["missed_calls"] = max(rec["missed_calls"], int(sl["missed_calls"]))
            rec["missed_delta"] += int(sl["missed_delta"])
            rec["avg_hold_time"] = int(sl["avg_hold_time"])
            rec["total_calls"] = max(rec["total_calls"], int(sl["total_calls"]))
            rec["total_delta"] += int(sl["total_delta"])

    carry = dict(last_before_window) if last_before_window else {
        "available": 0,
        "on_break": 0,
        "busy": 0,
        "waiting": 0,
        "ai_resolved": 0,
        "service_level": 100.0,
        "missed_calls": 0,
        "avg_hold_time": 0,
        "total_calls": 0,
    }
    first_kpi_ts = int(kpi_raw[0]["slot_ts"]) if kpi_raw else end_kpi_b
    show_sec = win_key == "15m"

    kpi_series: List[Dict[str, Any]] = []
    for i in range(num_kpi_b):
        b_ts = start_kpi_b + i * kpi_bucket_sec
        rec = kpi_agg.get(b_ts)
        if rec is not None:
            carry = {
                "available": rec["available"],
                "on_break": rec["on_break"],
                "busy": rec["busy"],
                "waiting": rec["waiting"],
                "ai_resolved": rec["ai_resolved"],
                "service_level": rec["service_level"],
                "missed_calls": rec["missed_calls"],
                "avg_hold_time": rec["avg_hold_time"],
                "total_calls": rec["total_calls"],
            }
            kpi_series.append({
                "ts": b_ts,
                "label": _fmt_tr_time(b_ts, with_seconds=show_sec),
                "has_data": True,
                **rec,
            })
        else:
            has_d = b_ts >= (first_kpi_ts // kpi_bucket_sec) * kpi_bucket_sec
            kpi_series.append({
                "ts": b_ts,
                "label": _fmt_tr_time(b_ts, with_seconds=show_sec),
                "has_data": has_d,
                "available": carry["available"] if has_d else 0,
                "on_break": carry["on_break"] if has_d else 0,
                "busy": carry["busy"] if has_d else 0,
                "waiting": carry["waiting"] if has_d else 0,
                "ai_resolved": carry["ai_resolved"] if has_d else 0,
                "ai_resolved_delta": 0,
                "service_level": carry["service_level"] if has_d else 100.0,
                "missed_calls": carry["missed_calls"] if has_d else 0,
                "missed_delta": 0,
                "avg_hold_time": carry["avg_hold_time"] if has_d else 0,
                "total_calls": carry["total_calls"] if has_d else 0,
                "total_delta": 0,
            })

    # 2. Aggregate High-Resolution Queue Traffic series
    end_q_b = int(ts // eff_q_slice) * eff_q_slice
    num_q_b = max(1, win_sec // eff_q_slice)
    start_q_b = end_q_b - (num_q_b - 1) * eff_q_slice

    q_agg: Dict[int, Dict[str, int]] = {}
    q_last_5s = 0
    q_window_entered = 0
    q_window_answered = 0
    q_window_abandoned = 0
    q_peak_slice = 0

    for sl in q_raw:
        st_ts = int(sl["slot_ts"])
        if st_ts >= ts - max(10, eff_q_slice):
            q_last_5s += int(sl.get("entered") or 0)
        if st_ts < start_q_b or st_ts > end_q_b + eff_q_slice:
            continue
        b_ts = (st_ts // eff_q_slice) * eff_q_slice
        rec = q_agg.get(b_ts)
        if rec is None:
            rec = {"entered": 0, "answered": 0, "abandoned": 0}
            q_agg[b_ts] = rec
        ent = int(sl.get("entered") or 0)
        ans = int(sl.get("answered") or 0)
        abn = int(sl.get("abandoned") or 0)
        rec["entered"] += ent
        rec["answered"] += ans
        rec["abandoned"] += abn
        q_window_entered += ent
        q_window_answered += ans
        q_window_abandoned += abn

    q_show_sec = eff_q_slice < 60
    queue_series: List[Dict[str, Any]] = []
    for i in range(num_q_b):
        b_ts = start_q_b + i * eff_q_slice
        rec = q_agg.get(b_ts) or {"entered": 0, "answered": 0, "abandoned": 0}
        if rec["entered"] > q_peak_slice:
            q_peak_slice = rec["entered"]
        queue_series.append({
            "ts": b_ts,
            "label": _fmt_tr_time(b_ts, with_seconds=q_show_sec),
            "entered": rec["entered"],
            "answered": rec["answered"],
            "abandoned": rec["abandoned"],
        })

    # Current snapshot from latest kpi point
    latest_pt = kpi_series[-1] if kpi_series else carry
    sel_queue_label = next((q["name"] for q in queues_meta if q["key"] == q_filter), "Tüm Kuyruklar")

    return {
        "tenant_id": tid,
        "window": win_key,
        "kpi_bucket_sec": kpi_bucket_sec,
        "queue_slice_sec": eff_q_slice,
        "selected_queue": q_filter,
        "selected_queue_label": sel_queue_label,
        "sl_seconds": sl_seconds,
        "server_time_tr": _fmt_tr_time(ts, with_seconds=True),
        "queues": queues_meta,
        "current": {
            "available": int(latest_pt.get("available") or 0),
            "on_break": int(latest_pt.get("on_break") or 0),
            "busy": int(latest_pt.get("busy") or 0),
            "waiting": max(int(latest_pt.get("waiting") or 0), live_waiting_total),
            "ai_resolved": int(latest_pt.get("ai_resolved") or 0),
            "service_level": float(latest_pt.get("service_level") if latest_pt.get("service_level") is not None else 100.0),
            "missed_calls": int(latest_pt.get("missed_calls") or 0),
            "avg_hold_time": int(latest_pt.get("avg_hold_time") or 0),
            "total_calls": int(latest_pt.get("total_calls") or 0),
        },
        "queue_summary": {
            "window_total": q_window_entered,
            "window_answered": q_window_answered,
            "window_abandoned": q_window_abandoned,
            "last_slice_count": q_last_5s,
            "peak_per_slice": q_peak_slice,
            "live_waiting": live_waiting_sel,
        },
        "series": kpi_series,
        "queue_series": queue_series,
    }
