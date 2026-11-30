"""
Nornia Cloud Center (Hub) — Lightweight Live Server Health & Jitter Telemetry Service.

Collects host CPU, RAM, Disk, Network Rx/Tx Mbps, Load Average, Uptime,
and continuous RFC-3550-style outbound internet Jitter / RTT / Packet Loss / MOS
every 5 seconds in an in-memory ring buffer (zero DB writes, zero external pip deps).
"""

import asyncio
import datetime
import os
import socket
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple

try:
    import psutil  # type: ignore
except Exception:
    psutil = None


# Alert thresholds (approved by operator)
CPU_WARN_PCT = 70.0
CPU_CRIT_PCT = 85.0
RAM_WARN_PCT = 75.0
RAM_CRIT_PCT = 88.0
DISK_WARN_PCT = 80.0
DISK_CRIT_PCT = 90.0
JITTER_WARN_MS = 15.0
JITTER_CRIT_MS = 30.0
LOSS_WARN_PCT = 1.0
LOSS_CRIT_PCT = 3.0

_PROBE_TARGETS: List[Tuple[str, int]] = [
    (os.getenv("NORNIA_HUB_PROBE_HOST", "1.1.1.1"), int(os.getenv("NORNIA_HUB_PROBE_PORT", "443"))),
    ("8.8.8.8", 53),
]

_HISTORY_LEN = 30
_hub_probe_history: Deque[Dict[str, Any]] = deque(maxlen=_HISTORY_LEN)
_hub_prev_rtt_ms: Optional[float] = None
_hub_smoothed_jitter_ms: float = 0.0

_prev_cpu_totals: Optional[Tuple[int, int]] = None
_prev_net_bytes: Optional[Tuple[float, int, int]] = None
_cached_snapshot: Dict[str, Any] = {}
_monitor_started: bool = False


def estimate_voip_mos(rtt_ms: Optional[float], jitter_ms: Optional[float], loss_pct: float = 0.0) -> Optional[float]:
    """Simplified ITU-T G.107 E-Model MOS estimator (1.0 - 4.5)."""
    if rtt_ms is None:
        return None
    eff_latency = (float(rtt_ms) / 2.0) + (float(jitter_ms or 0.0) * 2.0) + 10.0
    if eff_latency < 160.0:
        r_val = 93.2 - (eff_latency / 40.0)
    else:
        r_val = 93.2 - ((eff_latency - 120.0) / 10.0)
    r_val -= float(loss_pct or 0.0) * 2.5
    r_val = max(0.0, min(100.0, r_val))
    mos = 1.0 + 0.035 * r_val + 0.000007 * r_val * (r_val - 60.0) * (100.0 - r_val)
    return round(max(1.0, min(4.5, mos)), 2)


def classify_jitter_grade(jitter_ms: Optional[float], loss_pct: float = 0.0, rtt_ms: Optional[float] = None) -> str:
    if jitter_ms is None and rtt_ms is None:
        return "unknown"
    j = float(jitter_ms or 0.0)
    l = float(loss_pct or 0.0)
    r = float(rtt_ms or 0.0)
    if j > JITTER_CRIT_MS or l > LOSS_CRIT_PCT or r > 200.0:
        return "critical"
    if j >= JITTER_WARN_MS or l >= LOSS_WARN_PCT or r > 120.0:
        return "warning"
    if j < 8.0 and l == 0.0 and r < 60.0:
        return "excellent"
    return "good"


def _read_linux_cpu_percent() -> float:
    global _prev_cpu_totals
    if psutil is not None:
        try:
            return round(float(psutil.cpu_percent(interval=None)), 1)
        except Exception:
            pass
    try:
        with open("/proc/stat", "r", encoding="utf-8") as f:
            parts = f.readline().strip().split()[1:]
        nums = [int(x) for x in parts[:8]]
        idle = nums[3] + (nums[4] if len(nums) > 4 else 0)
        total = sum(nums)
        if _prev_cpu_totals is None:
            _prev_cpu_totals = (idle, total)
            return 0.0
        prev_idle, prev_total = _prev_cpu_totals
        _prev_cpu_totals = (idle, total)
        d_total = max(1, total - prev_total)
        d_idle = max(0, idle - prev_idle)
        return round(max(0.0, min(100.0, (1.0 - (d_idle / d_total)) * 100.0)), 1)
    except Exception:
        return 0.0


def _read_memory_stats() -> Dict[str, Any]:
    if psutil is not None:
        try:
            m = psutil.virtual_memory()
            total_gb = round(m.total / (1024 ** 3), 2)
            used_gb = round((m.total - m.available) / (1024 ** 3), 2)
            return {
                "percent": round(float(m.percent), 1),
                "used_gb": used_gb,
                "total_gb": total_gb,
            }
        except Exception:
            pass
    try:
        info: Dict[str, int] = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                if ":" in line:
                    k, v = line.split(":", 1)
                    vals = v.strip().split()
                    if vals and vals[0].isdigit():
                        info[k.strip()] = int(vals[0])  # kB
        total_kb = info.get("MemTotal", 0)
        avail_kb = info.get("MemAvailable", info.get("MemFree", 0))
        used_kb = max(0, total_kb - avail_kb)
        pct = round((used_kb / total_kb) * 100.0, 1) if total_kb > 0 else 0.0
        return {
            "percent": pct,
            "used_gb": round(used_kb / (1024 ** 2), 2),
            "total_gb": round(total_kb / (1024 ** 2), 2),
        }
    except Exception:
        return {"percent": 0.0, "used_gb": 0.0, "total_gb": 0.0}


def _read_disk_stats() -> Dict[str, Any]:
    if psutil is not None:
        try:
            d = psutil.disk_usage("/")
            return {
                "percent": round(float(d.percent), 1),
                "used_gb": round(d.used / (1024 ** 3), 1),
                "free_gb": round(d.free / (1024 ** 3), 1),
                "total_gb": round(d.total / (1024 ** 3), 1),
            }
        except Exception:
            pass
    try:
        st = os.statvfs("/")
        total = st.f_blocks * st.f_frsize
        free = st.f_bavail * st.f_frsize
        used = max(0, total - free)
        pct = round((used / total) * 100.0, 1) if total > 0 else 0.0
        return {
            "percent": pct,
            "used_gb": round(used / (1024 ** 3), 1),
            "free_gb": round(free / (1024 ** 3), 1),
            "total_gb": round(total / (1024 ** 3), 1),
        }
    except Exception:
        return {"percent": 0.0, "used_gb": 0.0, "free_gb": 0.0, "total_gb": 0.0}


def _read_net_throughput_mbps() -> Tuple[float, float]:
    global _prev_net_bytes
    now = time.monotonic()
    rx_bytes = 0
    tx_bytes = 0
    got_data = False
    if psutil is not None:
        try:
            counters = psutil.net_io_counters(pernic=True)
            for nic, st in counters.items():
                if nic == "lo" or nic.startswith("docker") or nic.startswith("veth"):
                    continue
                rx_bytes += int(st.bytes_recv)
                tx_bytes += int(st.bytes_sent)
            got_data = True
        except Exception:
            pass
    if not got_data:
        try:
            with open("/proc/net/dev", "r", encoding="utf-8") as f:
                lines = f.readlines()[2:]
            for line in lines:
                if ":" not in line:
                    continue
                nic, rest = line.split(":", 1)
                nic = nic.strip()
                if nic == "lo" or nic.startswith("docker") or nic.startswith("veth"):
                    continue
                cols = rest.split()
                if len(cols) >= 10:
                    rx_bytes += int(cols[0])
                    tx_bytes += int(cols[8])
            got_data = True
        except Exception:
            pass
    if not got_data:
        return (0.0, 0.0)
    if _prev_net_bytes is None:
        _prev_net_bytes = (now, rx_bytes, tx_bytes)
        return (0.0, 0.0)
    prev_t, prev_rx, prev_tx = _prev_net_bytes
    _prev_net_bytes = (now, rx_bytes, tx_bytes)
    dt = max(0.5, now - prev_t)
    rx_mbps = round(max(0.0, (rx_bytes - prev_rx) * 8.0 / dt / 1_000_000.0), 2)
    tx_mbps = round(max(0.0, (tx_bytes - prev_tx) * 8.0 / dt / 1_000_000.0), 2)
    return (rx_mbps, tx_mbps)


def _read_uptime_seconds() -> int:
    try:
        with open("/proc/uptime", "r", encoding="utf-8") as f:
            return int(float(f.read().split()[0]))
    except Exception:
        if psutil is not None:
            try:
                return int(max(0, time.time() - psutil.boot_time()))
            except Exception:
                pass
    return 0


def _read_load_avg() -> Tuple[float, float, float]:
    try:
        l1, l5, l15 = os.getloadavg()
        return (round(l1, 2), round(l5, 2), round(l15, 2))
    except Exception:
        return (0.0, 0.0, 0.0)


async def _probe_tcp_rtt_ms(host: str, port: int, timeout: float = 1.8) -> Optional[float]:
    t0 = time.monotonic()
    try:
        fut = asyncio.open_connection(host, port)
        reader, writer = await asyncio.wait_for(fut, timeout=timeout)
        rtt_ms = max(0.1, round((time.monotonic() - t0) * 1000.0, 2))
        try:
            writer.close()
            await asyncio.wait_for(writer.wait_closed(), timeout=0.3)
        except Exception:
            pass
        return rtt_ms
    except Exception:
        return None


async def run_single_hub_probe() -> Dict[str, Any]:
    global _hub_prev_rtt_ms, _hub_smoothed_jitter_ms
    rtt_ms: Optional[float] = None
    for host, port in _PROBE_TARGETS:
        rtt_ms = await _probe_tcp_rtt_ms(host, port, timeout=1.8)
        if rtt_ms is not None:
            break

    now_label = datetime.datetime.now().strftime("%H:%M:%S")
    ok = rtt_ms is not None
    if ok and rtt_ms is not None:
        if _hub_prev_rtt_ms is not None:
            diff = abs(rtt_ms - _hub_prev_rtt_ms)
            # RFC 3550 exponential moving average jitter
            _hub_smoothed_jitter_ms = round(_hub_smoothed_jitter_ms + (diff - _hub_smoothed_jitter_ms) / 4.0, 2)
        _hub_prev_rtt_ms = rtt_ms
    entry = {
        "t": now_label,
        "rtt": round(rtt_ms, 1) if rtt_ms is not None else None,
        "jitter": round(_hub_smoothed_jitter_ms, 2),
        "ok": ok,
    }
    _hub_probe_history.append(entry)
    return entry


def _summarize_hub_probe() -> Dict[str, Any]:
    hist = list(_hub_probe_history)
    total = len(hist)
    if total == 0:
        return {
            "rtt_ms": None,
            "avg_rtt_ms": None,
            "min_rtt_ms": None,
            "max_rtt_ms": None,
            "jitter_ms": None,
            "packet_loss_pct": 0.0,
            "mos_estimate": None,
            "grade": "unknown",
            "samples": 0,
            "history": [],
        }
    rtts = [float(x["rtt"]) for x in hist if x.get("ok") and x.get("rtt") is not None]
    failed = sum(1 for x in hist if not x.get("ok"))
    loss_pct = round((failed / total) * 100.0, 1)
    cur_rtt = rtts[-1] if rtts else None
    avg_rtt = round(sum(rtts) / len(rtts), 1) if rtts else None
    min_rtt = round(min(rtts), 1) if rtts else None
    max_rtt = round(max(rtts), 1) if rtts else None
    cur_jitter = round(_hub_smoothed_jitter_ms, 2) if rtts else None
    mos = estimate_voip_mos(cur_rtt, cur_jitter, loss_pct)
    grade = classify_jitter_grade(cur_jitter, loss_pct, cur_rtt)
    return {
        "rtt_ms": cur_rtt,
        "avg_rtt_ms": avg_rtt,
        "min_rtt_ms": min_rtt,
        "max_rtt_ms": max_rtt,
        "jitter_ms": cur_jitter,
        "packet_loss_pct": loss_pct,
        "mos_estimate": mos,
        "grade": grade,
        "samples": total,
        "history": hist,
    }


def _sample_host_sync() -> Dict[str, Any]:
    cpu_pct = _read_linux_cpu_percent()
    cpu_cores = os.cpu_count() or 1
    l1, l5, l15 = _read_load_avg()
    mem = _read_memory_stats()
    disk = _read_disk_stats()
    rx_mbps, tx_mbps = _read_net_throughput_mbps()
    uptime_sec = _read_uptime_seconds()

    sip_edge_info: Dict[str, Any] = {"kamailio_active": None, "wg_active": None, "wg_peers_connected": 0}
    try:
        from license_center.backend.sip_edge_manager import get_sip_edge_live_status_sync
        se = get_sip_edge_live_status_sync()
        if isinstance(se, dict):
            sip_edge_info["kamailio_active"] = bool(se.get("kamailio_active"))
            sip_edge_info["wg_active"] = bool(se.get("wg_active"))
            peers = se.get("peers")
            if isinstance(peers, list):
                sip_edge_info["wg_peers_connected"] = sum(1 for p in peers if p.get("connected"))
            elif isinstance(se.get("connected_peers"), int):
                sip_edge_info["wg_peers_connected"] = se["connected_peers"]
    except Exception:
        pass

    return {
        "hostname": socket.gethostname(),
        "cpu_percent": cpu_pct,
        "cpu_cores": cpu_cores,
        "load_avg": [l1, l5, l15],
        "ram_percent": mem["percent"],
        "ram_used_gb": mem["used_gb"],
        "ram_total_gb": mem["total_gb"],
        "disk_percent": disk["percent"],
        "disk_used_gb": disk["used_gb"],
        "disk_free_gb": disk["free_gb"],
        "disk_total_gb": disk["total_gb"],
        "net_rx_mbps": rx_mbps,
        "net_tx_mbps": tx_mbps,
        "uptime_seconds": uptime_sec,
        "sip_edge": sip_edge_info,
        "sampled_at": time.time(),
    }


async def _hub_health_loop():
    # Prime CPU/Net baseline immediately
    await asyncio.to_thread(_sample_host_sync)
    await asyncio.sleep(0.5)
    while True:
        try:
            host_data = await asyncio.to_thread(_sample_host_sync)
            await run_single_hub_probe()
            _cached_snapshot.clear()
            _cached_snapshot.update(host_data)
        except Exception as exc:
            print(f"[Hub Health] Sampler warning: {exc}")
        await asyncio.sleep(5)


def start_hub_health_monitor():
    global _monitor_started
    if _monitor_started:
        return
    _monitor_started = True
    asyncio.create_task(_hub_health_loop())


async def get_hub_health_payload(force_probe: bool = False) -> Dict[str, Any]:
    if not _cached_snapshot or (time.time() - float(_cached_snapshot.get("sampled_at") or 0)) > 8.0:
        host_data = await asyncio.to_thread(_sample_host_sync)
        _cached_snapshot.clear()
        _cached_snapshot.update(host_data)
    if force_probe or len(_hub_probe_history) == 0:
        await run_single_hub_probe()

    host = dict(_cached_snapshot)
    hub_net = _summarize_hub_probe()

    # Collect live tunnel sessions & per-client jitter from connect_hub
    tunnels_count = 0
    open_ws_streams = 0
    open_tcp_streams = 0
    clients_quality: List[Dict[str, Any]] = []
    try:
        from license_center.backend.connect_hub import ACTIVE_TUNNELS_BY_SUBDOMAIN
        seen_ids = set()
        for sub, sess in list(ACTIVE_TUNNELS_BY_SUBDOMAIN.items()):
            sid = id(sess)
            if sid in seen_ids:
                continue
            seen_ids.add(sid)
            tunnels_count += 1
            open_ws_streams += len(getattr(sess, "ws_streams", {}) or {})
            open_tcp_streams += len(getattr(sess, "tcp_streams", {}) or {})
            c_rtt = getattr(sess, "rtt_ms", None)
            c_jit = getattr(sess, "jitter_ms", None)
            c_loss = float(getattr(sess, "packet_loss_pct", 0.0) or 0.0)
            c_mos = getattr(sess, "mos_estimate", None) or estimate_voip_mos(c_rtt, c_jit, c_loss)
            clients_quality.append({
                "subdomain": sess.subdomain,
                "hardware_id": sess.hardware_id,
                "client_ip": sess.client_ip,
                "rtt_ms": c_rtt,
                "jitter_ms": c_jit,
                "packet_loss_pct": c_loss,
                "mos_estimate": c_mos,
                "internet_rtt_ms": getattr(sess, "internet_rtt_ms", None),
                "internet_jitter_ms": getattr(sess, "internet_jitter_ms", None),
                "grade": classify_jitter_grade(c_jit, c_loss, c_rtt),
                "last_seen_sec_ago": round(max(0.0, time.time() - float(getattr(sess, "last_seen_at", time.time()))), 1),
            })
    except Exception:
        pass

    # Sort worst jitter first
    clients_quality.sort(
        key=lambda x: (
            -(float(x["jitter_ms"]) if x["jitter_ms"] is not None else -1.0),
            -(float(x["rtt_ms"]) if x["rtt_ms"] is not None else -1.0),
        )
    )
    jit_vals = [float(x["jitter_ms"]) for x in clients_quality if x["jitter_ms"] is not None]
    rtt_vals = [float(x["rtt_ms"]) for x in clients_quality if x["rtt_ms"] is not None]
    fleet_avg_jitter = round(sum(jit_vals) / len(jit_vals), 2) if jit_vals else None
    fleet_max_jitter = round(max(jit_vals), 2) if jit_vals else None
    fleet_avg_rtt = round(sum(rtt_vals) / len(rtt_vals), 1) if rtt_vals else None
    worst_client = clients_quality[0] if (clients_quality and clients_quality[0]["jitter_ms"] is not None) else None

    # Evaluate alerts & overall health status using approved thresholds
    alerts: List[Dict[str, str]] = []
    status = "healthy"

    cpu_v = float(host.get("cpu_percent") or 0.0)
    ram_v = float(host.get("ram_percent") or 0.0)
    disk_v = float(host.get("disk_percent") or 0.0)
    hub_jit = hub_net.get("jitter_ms")
    hub_loss = float(hub_net.get("packet_loss_pct") or 0.0)

    def _raise(level: str, text: str):
        nonlocal status
        alerts.append({"level": level, "text": text})
        if level == "critical":
            status = "critical"
        elif level == "warning" and status != "critical":
            status = "warning"

    if cpu_v > CPU_CRIT_PCT:
        _raise("critical", f"Kritik CPU Yükü (%{cpu_v})")
    elif cpu_v >= CPU_WARN_PCT:
        _raise("warning", f"Yüksek CPU Yükü (%{cpu_v})")

    if ram_v > RAM_CRIT_PCT:
        _raise("critical", f"Kritik RAM Kullanımı (%{ram_v})")
    elif ram_v >= RAM_WARN_PCT:
        _raise("warning", f"Yüksek RAM Kullanımı (%{ram_v})")

    if disk_v > DISK_CRIT_PCT:
        _raise("critical", f"Kritik Disk Doluluğu (%{disk_v})")
    elif disk_v >= DISK_WARN_PCT:
        _raise("warning", f"Yüksek Disk Doluluğu (%{disk_v})")

    if hub_jit is not None:
        if float(hub_jit) > JITTER_CRIT_MS:
            _raise("critical", f"Kritik Hub Jitter ({hub_jit} ms)")
        elif float(hub_jit) >= JITTER_WARN_MS:
            _raise("warning", f"Yüksek Hub Jitter ({hub_jit} ms)")

    if hub_loss > LOSS_CRIT_PCT:
        _raise("critical", f"Kritik Paket Kaybı (%{hub_loss})")
    elif hub_loss >= LOSS_WARN_PCT:
        _raise("warning", f"Paket Kaybı Tespit Edildi (%{hub_loss})")

    return {
        "status": status,
        "alerts": alerts,
        "thresholds": {
            "cpu_warn": CPU_WARN_PCT,
            "cpu_crit": CPU_CRIT_PCT,
            "ram_warn": RAM_WARN_PCT,
            "ram_crit": RAM_CRIT_PCT,
            "disk_warn": DISK_WARN_PCT,
            "disk_crit": DISK_CRIT_PCT,
            "jitter_warn": JITTER_WARN_MS,
            "jitter_crit": JITTER_CRIT_MS,
            "loss_warn": LOSS_WARN_PCT,
            "loss_crit": LOSS_CRIT_PCT,
        },
        "host": host,
        "hub_network": hub_net,
        "tunnels": {
            "active_count": tunnels_count,
            "open_ws_streams": open_ws_streams,
            "open_tcp_streams": open_tcp_streams,
            "fleet_avg_jitter_ms": fleet_avg_jitter,
            "fleet_max_jitter_ms": fleet_max_jitter,
            "fleet_avg_rtt_ms": fleet_avg_rtt,
            "worst_client": worst_client,
            "clients": clients_quality,
        },
        "server_time": datetime.datetime.now().strftime("%H:%M:%S"),
    }
