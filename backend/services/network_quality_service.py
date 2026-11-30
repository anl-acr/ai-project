"""
Nornia PBX — Live Internet Circuit & Tunnel Jitter Quality Monitor.

Maintains lightweight in-memory 30-sample ring buffers for:
  1. Nornia Connect Tunnel (fed by ras_client_service PING/PONG RTT)
  2. Direct Outbound Internet Circuit (TCP probe to 1.1.1.1:443 / 8.8.8.8:53)

Calculates RFC-3550 smoothed Jitter (ms), RTT (ms), Packet Loss (%),
ITU-T G.107 E-Model MOS estimate (1.0 - 4.5), and root-cause diagnosis
(Customer ISP vs Tunnel Route) with zero DB writes.
"""

import asyncio
import datetime
import os
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple


_PROBE_TARGETS: List[Tuple[str, int]] = [
    (os.getenv("NORNIA_NET_PROBE_HOST", "1.1.1.1"), int(os.getenv("NORNIA_NET_PROBE_PORT", "443"))),
    ("8.8.8.8", 53),
]

_MAX_SAMPLES = 30

_tunnel_history: Deque[Dict[str, Any]] = deque(maxlen=_MAX_SAMPLES)
_tunnel_prev_rtt: Optional[float] = None
_tunnel_jitter: float = 0.0

_internet_history: Deque[Dict[str, Any]] = deque(maxlen=_MAX_SAMPLES)
_internet_prev_rtt: Optional[float] = None
_internet_jitter: float = 0.0

_monitor_started: bool = False


def estimate_voip_mos(rtt_ms: Optional[float], jitter_ms: Optional[float], loss_pct: float = 0.0) -> Optional[float]:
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


def classify_grade(jitter_ms: Optional[float], loss_pct: float = 0.0, rtt_ms: Optional[float] = None) -> str:
    if jitter_ms is None and rtt_ms is None:
        return "unknown"
    j = float(jitter_ms or 0.0)
    l = float(loss_pct or 0.0)
    r = float(rtt_ms or 0.0)
    if j > 30.0 or l > 3.0 or r > 200.0:
        return "critical"
    if j >= 15.0 or l >= 1.0 or r > 120.0:
        return "warning"
    if j < 8.0 and l == 0.0 and r < 60.0:
        return "excellent"
    return "good"


def record_tunnel_rtt(rtt_ms: Optional[float], ok: bool = True) -> None:
    global _tunnel_prev_rtt, _tunnel_jitter
    t_str = datetime.datetime.now().strftime("%H:%M:%S")
    if ok and rtt_ms is not None:
        val = max(0.1, round(float(rtt_ms), 2))
        if _tunnel_prev_rtt is not None:
            diff = abs(val - _tunnel_prev_rtt)
            _tunnel_jitter = round(_tunnel_jitter + (diff - _tunnel_jitter) / 4.0, 2)
        _tunnel_prev_rtt = val
        _tunnel_history.append({
            "t": t_str,
            "rtt": round(val, 1),
            "jitter": round(_tunnel_jitter, 2),
            "ok": True,
        })
    else:
        _tunnel_history.append({
            "t": t_str,
            "rtt": None,
            "jitter": round(_tunnel_jitter, 2),
            "ok": False,
        })


def _record_internet_rtt(rtt_ms: Optional[float], ok: bool = True) -> None:
    global _internet_prev_rtt, _internet_jitter
    t_str = datetime.datetime.now().strftime("%H:%M:%S")
    if ok and rtt_ms is not None:
        val = max(0.1, round(float(rtt_ms), 2))
        if _internet_prev_rtt is not None:
            diff = abs(val - _internet_prev_rtt)
            _internet_jitter = round(_internet_jitter + (diff - _internet_jitter) / 4.0, 2)
        _internet_prev_rtt = val
        _internet_history.append({
            "t": t_str,
            "rtt": round(val, 1),
            "jitter": round(_internet_jitter, 2),
            "ok": True,
        })
    else:
        _internet_history.append({
            "t": t_str,
            "rtt": None,
            "jitter": round(_internet_jitter, 2),
            "ok": False,
        })


async def _probe_tcp_rtt(host: str, port: int, timeout: float = 1.8) -> Optional[float]:
    t0 = time.monotonic()
    try:
        reader, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=timeout)
        rtt_ms = max(0.1, round((time.monotonic() - t0) * 1000.0, 2))
        try:
            writer.close()
            await asyncio.wait_for(writer.wait_closed(), timeout=0.3)
        except Exception:
            pass
        return rtt_ms
    except Exception:
        return None


async def run_single_internet_probe() -> Optional[float]:
    for host, port in _PROBE_TARGETS:
        rtt = await _probe_tcp_rtt(host, port, timeout=1.8)
        if rtt is not None:
            _record_internet_rtt(rtt, ok=True)
            return rtt
    _record_internet_rtt(None, ok=False)
    return None


async def run_burst_circuit_test(count: int = 5) -> Dict[str, Any]:
    """Runs 5 quick consecutive probes (~1.2s total) for on-demand circuit testing."""
    n = max(2, min(8, int(count)))
    for i in range(n):
        await run_single_internet_probe()
        if i < n - 1:
            await asyncio.sleep(0.22)
    return get_network_quality_snapshot()


def _summarize_series(hist: Deque[Dict[str, Any]], cur_jitter: float) -> Dict[str, Any]:
    items = list(hist)
    total = len(items)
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
    rtts = [float(x["rtt"]) for x in items if x.get("ok") and x.get("rtt") is not None]
    failed = sum(1 for x in items if not x.get("ok"))
    loss_pct = round((failed / total) * 100.0, 1)
    cur_rtt = rtts[-1] if rtts else None
    avg_rtt = round(sum(rtts) / len(rtts), 1) if rtts else None
    min_rtt = round(min(rtts), 1) if rtts else None
    max_rtt = round(max(rtts), 1) if rtts else None
    jit = round(cur_jitter, 2) if rtts else None
    mos = estimate_voip_mos(cur_rtt, jit, loss_pct)
    grade = classify_grade(jit, loss_pct, cur_rtt)
    return {
        "rtt_ms": cur_rtt,
        "avg_rtt_ms": avg_rtt,
        "min_rtt_ms": min_rtt,
        "max_rtt_ms": max_rtt,
        "jitter_ms": jit,
        "packet_loss_pct": loss_pct,
        "mos_estimate": mos,
        "grade": grade,
        "samples": total,
        "history": items,
    }


def _build_diagnosis(tunnel_s: Dict[str, Any], inet_s: Dict[str, Any]) -> Dict[str, str]:
    t_grade = tunnel_s.get("grade") or "unknown"
    i_grade = inet_s.get("grade") or "unknown"
    # Primary metric prefers internet for local ISP health, or worst of both
    rank = {"critical": 4, "warning": 3, "good": 2, "excellent": 1, "unknown": 0}
    overall = t_grade if rank.get(t_grade, 0) >= rank.get(i_grade, 0) else i_grade

    if i_grade in ("critical", "warning"):
        return {
            "overall_grade": overall,
            "title": "İnternet Devresinde Dalgalanma Tespit Edildi" if i_grade == "warning" else "İnternet Devresi Kritik (Ses Kalitesi Etkilenebilir)",
            "detail": "Santralin genel internet çıkışında yüksek jitter veya paket kaybı görülüyor. Modem, router veya internet servis sağlayıcısı (ISP) hattını kontrol edin.",
        }
    if t_grade in ("critical", "warning") and i_grade in ("excellent", "good"):
        return {
            "overall_grade": overall,
            "title": "Tünel Rotasında Gecikme / Dalgalanma",
            "detail": "Genel internet çıkışı sağlıklı ancak Nornia Connect tünel hattında dalgalanma var. ISP ↔ Bulut rotası veya tünel sunucusu yükü izlenmeli.",
        }
    if overall == "excellent":
        return {
            "overall_grade": "excellent",
            "title": "Mükemmel (VoIP / HD Ses Uyumlu)",
            "detail": "İnternet devresi ve tünel hattı çok düşük jitter ve sıfır paket kaybıyla kararlı çalışıyor.",
        }
    if overall == "good":
        return {
            "overall_grade": "good",
            "title": "İyi (Kararlı Bağlantı)",
            "detail": "Santral internet devresi ses görüşmeleri için sağlıklı aralıkta.",
        }
    return {
        "overall_grade": "unknown",
        "title": "Ölçüm Bekleniyor",
        "detail": "İlk ağ kalitesi örnekleri toplanıyor; dilerseniz 'Hızlı Test' butonunu kullanabilirsiniz.",
    }


def get_network_quality_snapshot() -> Dict[str, Any]:
    tunnel_s = _summarize_series(_tunnel_history, _tunnel_jitter)
    inet_s = _summarize_series(_internet_history, _internet_jitter)
    # Primary view: prefer tunnel if active & has samples, else internet
    primary = tunnel_s if tunnel_s["samples"] > 0 else inet_s
    diag = _build_diagnosis(tunnel_s, inet_s)
    return {
        "overall_grade": diag["overall_grade"],
        "diagnosis_title": diag["title"],
        "diagnosis_detail": diag["detail"],
        "primary_source": "tunnel" if tunnel_s["samples"] > 0 else "internet",
        "primary": primary,
        "tunnel": tunnel_s,
        "internet": inet_s,
        "updated_at": datetime.datetime.now().strftime("%H:%M:%S"),
    }


async def _internet_probe_loop():
    # Take 2 initial samples quickly so modal has jitter right after boot
    await run_single_internet_probe()
    await asyncio.sleep(1.0)
    await run_single_internet_probe()
    while True:
        await asyncio.sleep(10)
        try:
            await run_single_internet_probe()
        except Exception:
            pass


def start_network_quality_monitor():
    global _monitor_started
    if _monitor_started:
        return
    _monitor_started = True
    asyncio.create_task(_internet_probe_loop())
