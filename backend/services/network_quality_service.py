"""
Nornia PBX — Live Per-Interface, Internet Circuit & Tunnel Jitter Quality Monitor.

Maintains lightweight in-memory 30-sample ring buffers for:
  1. Nornia Connect Tunnel (fed by ras_client_service PING/PONG RTT)
  2. Direct Outbound Internet Circuit (TCP probe to 1.1.1.1:443 / 8.8.8.8:53)
  3. Every active Linux/Server network interface (ens192, ens224, VLANs, wg0, etc.)
     probed strictly via source-bound traffic (`ping -I <iface>` / source IP bind)
     against its role-matched target (SIP Trunk Host, Subnet Gateway, or WAN DNS).

Calculates RFC-3550 smoothed Jitter (ms), RTT (ms), Packet Loss (%),
ITU-T G.107 E-Model MOS estimate (1.0 - 4.5), and root-cause diagnosis
with zero DB writes.
"""

import asyncio
import datetime
import json
import os
import platform
import re
import socket
import subprocess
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

# Per-interface ring buffers & state
_iface_meta: Dict[str, Dict[str, Any]] = {}
_iface_histories: Dict[str, Deque[Dict[str, Any]]] = {}
_iface_prev_rtt: Dict[str, Optional[float]] = {}
_iface_jitter: Dict[str, float] = {}
_last_discovery_ts: float = 0.0

# Cached IP -> Linux egress interface map (60s TTL)
_route_cache: Dict[str, Tuple[float, Dict[str, str]]] = {}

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


def _extract_ip_from_addr(raw: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return ""
    # Handle "sip:1.2.3.4:5060", "1.2.3.4:5060", "[::1]:5060"
    s = re.sub(r"^sips?:", "", s, flags=re.IGNORECASE)
    if "@" in s:
        s = s.split("@", 1)[1]
    s = s.split(";", 1)[0].split("/", 1)[0].strip()
    if ":" in s and not s.startswith("["):
        s = s.split(":", 1)[0]
    return s.strip("[] ")


def resolve_interface_for_ip(target_host: str) -> Dict[str, str]:
    """Resolves which Linux network interface carries traffic to target_host (cached 60s)."""
    clean = _extract_ip_from_addr(target_host)
    if not clean or clean in ("127.0.0.1", "localhost", "::1"):
        return {"interface": "", "src_ip": "", "resolved_ip": clean}

    now = time.monotonic()
    cached = _route_cache.get(clean)
    if cached and (now - cached[0]) < 60.0:
        return dict(cached[1])

    resolved_ip = clean
    try:
        if not re.match(r"^\d{1,3}(\.\d{1,3}){3}$", clean):
            resolved_ip = socket.gethostbyname(clean)
    except Exception:
        resolved_ip = clean

    out = {"interface": "", "src_ip": "", "resolved_ip": resolved_ip}
    try:
        if platform.system().lower() == "linux" and re.match(r"^\d{1,3}(\.\d{1,3}){3}$", resolved_ip):
            proc = subprocess.run(
                ["ip", "-o", "route", "get", resolved_ip],
                capture_output=True,
                text=True,
                timeout=1.2,
            )
            if proc.returncode == 0 and proc.stdout:
                m_dev = re.search(r"\bdev\s+(\S+)", proc.stdout)
                m_src = re.search(r"\bsrc\s+(\S+)", proc.stdout)
                if m_dev:
                    out["interface"] = m_dev.group(1)
                if m_src:
                    out["src_ip"] = m_src.group(1)
    except Exception:
        pass

    if len(_route_cache) > 256:
        _route_cache.clear()
    _route_cache[clean] = (now, out)
    return dict(out)


def _load_configured_trunks() -> List[Dict[str, str]]:
    """Reads active SIP trunk names and hosts from settings.json without blocking DB."""
    trunks: List[Dict[str, str]] = []
    candidates = [
        os.path.join(os.path.dirname(os.path.dirname(__file__)), "settings.json"),
        "/opt/ai-project/backend/settings.json",
    ]
    for path in candidates:
        if not os.path.isfile(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            for t in (data.get("trunks") or []):
                if not isinstance(t, dict) or t.get("is_active") is False:
                    continue
                host = _extract_ip_from_addr(t.get("host") or "")
                name = str(t.get("trunk_name") or "").strip()
                if host:
                    trunks.append({"name": name or host, "host": host})
            break
        except Exception:
            pass
    return trunks


def discover_monitored_interfaces(force: bool = False) -> Dict[str, Dict[str, Any]]:
    """Discovers active server NICs/VLANs/WireGuard interfaces and assigns role-appropriate probe targets."""
    global _last_discovery_ts
    now = time.monotonic()
    if not force and _iface_meta and (now - _last_discovery_ts) < 60.0:
        return _iface_meta

    _last_discovery_ts = now
    discovered: Dict[str, Dict[str, Any]] = {}
    default_ifaces: Dict[str, str] = {}  # iface -> gateway
    iface_gateways: Dict[str, str] = {}  # iface -> gateway

    # Map SIP trunks to their egress interface
    trunks_by_iface: Dict[str, List[Dict[str, str]]] = {}
    for tr in _load_configured_trunks():
        rt = resolve_interface_for_ip(tr["host"])
        dev = rt.get("interface") or ""
        if dev:
            trunks_by_iface.setdefault(dev, []).append({
                "name": tr["name"],
                "host": tr["host"],
                "ip": rt.get("resolved_ip") or tr["host"],
            })

    if platform.system().lower() == "linux":
        try:
            r_proc = subprocess.run(["ip", "-j", "route", "show"], capture_output=True, text=True, timeout=1.5)
            if r_proc.returncode == 0 and r_proc.stdout.strip():
                routes = json.loads(r_proc.stdout)
                for rt in routes:
                    dev = str(rt.get("dev") or "")
                    gw = str(rt.get("gateway") or "")
                    dst = str(rt.get("dst") or "")
                    if not dev:
                        continue
                    if dst == "default" and gw:
                        default_ifaces[dev] = gw
                        iface_gateways[dev] = gw
                    elif gw and dev not in iface_gateways:
                        iface_gateways[dev] = gw
        except Exception:
            pass

        try:
            a_proc = subprocess.run(["ip", "-j", "addr", "show"], capture_output=True, text=True, timeout=1.5)
            if a_proc.returncode == 0 and a_proc.stdout.strip():
                ifaces = json.loads(a_proc.stdout)
                for item in ifaces:
                    name = str(item.get("ifname") or "")
                    if not name or name == "lo":
                        continue
                    if name.startswith(("docker", "br-", "veth", "virbr", "cni", "flannel")):
                        continue
                    oper = str(item.get("operstate") or "").upper()
                    flags = item.get("flags") or []
                    if oper == "DOWN" and "UP" not in flags:
                        continue
                    ipv4 = ""
                    prefixlen = 24
                    for ai in (item.get("addr_info") or []):
                        if ai.get("family") == "inet" and ai.get("local"):
                            ipv4 = str(ai["local"])
                            prefixlen = int(ai.get("prefixlen") or 24)
                            break
                    if not ipv4:
                        continue

                    gw = iface_gateways.get(name) or ""
                    tr_list = trunks_by_iface.get(name) or []

                    if name.startswith("wg"):
                        role = "tunnel"
                        role_label = "Nornia Connect Tüneli"
                        target_host = "Nornia Hub (wg0)"
                    elif tr_list and name not in default_ifaces:
                        role = "trunk"
                        tr_names = ", ".join(x["name"] for x in tr_list[:2])
                        role_label = f"SIP Trunk ({tr_names})"
                        target_host = tr_list[0]["ip"]
                    elif name in default_ifaces:
                        role = "wan"
                        tr_suffix = f" + {tr_list[0]['name']}" if tr_list else ""
                        role_label = f"İnternet / WAN{tr_suffix}"
                        target_host = _PROBE_TARGETS[0][0]
                    else:
                        role = "lan"
                        role_label = "Yerel Ağ / VoIP LAN"
                        # If no explicit gateway on secondary LAN NIC, infer .1 on its /24 subnet
                        if gw:
                            target_host = gw
                        else:
                            octs = ipv4.split(".")
                            target_host = f"{octs[0]}.{octs[1]}.{octs[2]}.1" if len(octs) == 4 and octs[3] != "1" else ""

                    discovered[name] = {
                        "iface": name,
                        "ip": ipv4,
                        "cidr": f"{ipv4}/{prefixlen}",
                        "gateway": gw,
                        "role": role,
                        "role_label": role_label,
                        "trunks": [x["name"] for x in tr_list],
                        "target_host": target_host,
                    }
        except Exception:
            pass

    # Fallback on non-Linux dev machines so UI can still be tested cleanly
    if not discovered:
        discovered["default"] = {
            "iface": "default",
            "ip": "127.0.0.1",
            "cidr": "127.0.0.1/24",
            "gateway": "",
            "role": "wan",
            "role_label": "Varsayılan Ağ Çıkışı",
            "trunks": [],
            "target_host": _PROBE_TARGETS[0][0],
        }

    # Preserve existing histories for still-present interfaces
    _iface_meta.clear()
    _iface_meta.update(discovered)
    for ifname in discovered:
        if ifname not in _iface_histories:
            _iface_histories[ifname] = deque(maxlen=_MAX_SAMPLES)
            _iface_prev_rtt[ifname] = None
            _iface_jitter[ifname] = 0.0
    for stale in list(_iface_histories.keys()):
        if stale not in discovered:
            _iface_histories.pop(stale, None)
            _iface_prev_rtt.pop(stale, None)
            _iface_jitter.pop(stale, None)

    return _iface_meta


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


def _record_iface_rtt(iface: str, rtt_ms: Optional[float], ok: bool = True) -> None:
    hist = _iface_histories.setdefault(iface, deque(maxlen=_MAX_SAMPLES))
    prev = _iface_prev_rtt.get(iface)
    cur_j = _iface_jitter.get(iface, 0.0)
    t_str = datetime.datetime.now().strftime("%H:%M:%S")
    if ok and rtt_ms is not None:
        val = max(0.1, round(float(rtt_ms), 2))
        if prev is not None:
            diff = abs(val - prev)
            cur_j = round(cur_j + (diff - cur_j) / 4.0, 2)
        _iface_prev_rtt[iface] = val
        _iface_jitter[iface] = cur_j
        hist.append({
            "t": t_str,
            "rtt": round(val, 1),
            "jitter": round(cur_j, 2),
            "ok": True,
        })
    else:
        hist.append({
            "t": t_str,
            "rtt": None,
            "jitter": round(cur_j, 2),
            "ok": False,
        })


async def _probe_tcp_rtt(host: str, port: int, timeout: float = 1.8, local_ip: Optional[str] = None) -> Optional[float]:
    t0 = time.monotonic()
    try:
        kwargs: Dict[str, Any] = {}
        if local_ip and local_ip not in ("127.0.0.1", "0.0.0.0"):
            kwargs["local_addr"] = (local_ip, 0)
        reader, writer = await asyncio.wait_for(asyncio.open_connection(host, port, **kwargs), timeout=timeout)
        rtt_ms = max(0.1, round((time.monotonic() - t0) * 1000.0, 2))
        try:
            writer.close()
            await asyncio.wait_for(writer.wait_closed(), timeout=0.3)
        except Exception:
            pass
        return rtt_ms
    except Exception:
        return None


def _probe_icmp_iface_sync(iface: str, target_host: str, timeout_sec: float = 1.2) -> Optional[float]:
    """Runs a single source-interface bound ICMP ping (`ping -I <iface> -c 1 -W 1 <target>`)."""
    if not target_host:
        return None
    try:
        if platform.system().lower() == "linux":
            cmd = ["ping", "-I", iface, "-c", "1", "-W", str(max(1, int(round(timeout_sec)))), target_host]
        else:
            cmd = ["ping", "-c", "1", "-W", "1000", target_host]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec + 0.6)
        if proc.returncode == 0 and proc.stdout:
            m = re.search(r"time[=<]\s*([\d.]+)\s*ms", proc.stdout)
            if m:
                return max(0.1, round(float(m.group(1)), 2))
    except Exception:
        pass
    return None


async def probe_single_interface(iface: str, meta: Dict[str, Any]) -> Optional[float]:
    role = meta.get("role") or "lan"
    if role == "tunnel":
        # WireGuard tunnel is already fed continuously by ras_client_service PING/PONG
        return None

    target = str(meta.get("target_host") or "").strip()
    local_ip = str(meta.get("ip") or "").strip()
    gw = str(meta.get("gateway") or "").strip()

    rtt: Optional[float] = None
    if role == "wan":
        # Try source-IP bound TCP probe first (immune to ICMP blocks), fallback to ping -I
        for host, port in _PROBE_TARGETS:
            rtt = await _probe_tcp_rtt(host, port, timeout=1.5, local_ip=local_ip if iface != "default" else None)
            if rtt is not None:
                break
        if rtt is None and target and iface != "default":
            rtt = await asyncio.to_thread(_probe_icmp_iface_sync, iface, target, 1.2)
    elif role == "trunk":
        if target:
            rtt = await asyncio.to_thread(_probe_icmp_iface_sync, iface, target, 1.2)
        if rtt is None and target:
            # Try SIP TCP/TLS port 5060/5061 if operator blocks ICMP
            for p in (5060, 5061):
                rtt = await _probe_tcp_rtt(target, p, timeout=1.2, local_ip=local_ip)
                if rtt is not None:
                    break
        if rtt is None and gw and gw != target:
            rtt = await asyncio.to_thread(_probe_icmp_iface_sync, iface, gw, 1.2)
    else:
        # LAN / VoIP VLAN: ping subnet gateway via that exact interface
        if target:
            rtt = await asyncio.to_thread(_probe_icmp_iface_sync, iface, target, 1.0)

    if rtt is not None:
        _record_iface_rtt(iface, rtt, ok=True)
    elif target:
        _record_iface_rtt(iface, None, ok=False)
    return rtt


async def run_single_internet_probe() -> Optional[float]:
    result_rtt = None
    for host, port in _PROBE_TARGETS:
        rtt = await _probe_tcp_rtt(host, port, timeout=1.8)
        if rtt is not None:
            _record_internet_rtt(rtt, ok=True)
            result_rtt = rtt
            break
    if result_rtt is None:
        _record_internet_rtt(None, ok=False)

    # Probe all discovered non-tunnel server interfaces in parallel
    ifaces = await asyncio.to_thread(discover_monitored_interfaces, False)
    tasks = [
        probe_single_interface(ifname, meta)
        for ifname, meta in ifaces.items()
        if meta.get("role") != "tunnel"
    ]
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)

    return result_rtt


async def run_burst_circuit_test(count: int = 5, target_iface: Optional[str] = None) -> Dict[str, Any]:
    """Runs 5 quick consecutive probes (~1.2s total) for on-demand circuit & per-interface testing."""
    await asyncio.to_thread(discover_monitored_interfaces, True)
    n = max(2, min(8, int(count)))
    for i in range(n):
        if target_iface and target_iface in _iface_meta and _iface_meta[target_iface].get("role") != "tunnel":
            await probe_single_interface(target_iface, _iface_meta[target_iface])
        else:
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


def _build_interfaces_snapshot(tunnel_s: Dict[str, Any]) -> List[Dict[str, Any]]:
    if not _iface_meta:
        discover_monitored_interfaces(force=False)
    out: List[Dict[str, Any]] = []
    role_order = {"trunk": 0, "wan": 1, "tunnel": 2, "lan": 3}
    for ifname, meta in sorted(_iface_meta.items(), key=lambda kv: (role_order.get(kv[1].get("role", "lan"), 9), kv[0])):
        if meta.get("role") == "tunnel":
            stats = dict(tunnel_s)
        else:
            stats = _summarize_series(
                _iface_histories.get(ifname, deque()),
                _iface_jitter.get(ifname, 0.0),
            )
        out.append({
            "iface": ifname,
            "ip": meta.get("ip") or "",
            "cidr": meta.get("cidr") or "",
            "gateway": meta.get("gateway") or "",
            "role": meta.get("role") or "lan",
            "role_label": meta.get("role_label") or ifname,
            "trunks": meta.get("trunks") or [],
            "target_host": meta.get("target_host") or "",
            **stats,
        })
    return out


def _build_diagnosis(
    tunnel_s: Dict[str, Any],
    inet_s: Dict[str, Any],
    interfaces_list: List[Dict[str, Any]],
) -> Dict[str, str]:
    t_grade = tunnel_s.get("grade") or "unknown"
    i_grade = inet_s.get("grade") or "unknown"
    rank = {"critical": 4, "warning": 3, "good": 2, "excellent": 1, "unknown": 0}
    overall = t_grade if rank.get(t_grade, 0) >= rank.get(i_grade, 0) else i_grade

    bad_ifaces = [
        x for x in interfaces_list
        if x.get("samples", 0) > 0 and x.get("grade") in ("critical", "warning")
    ]
    for bi in bad_ifaces:
        if rank.get(bi.get("grade"), 0) > rank.get(overall, 0):
            overall = bi["grade"]

    if bad_ifaces:
        worst = max(bad_ifaces, key=lambda x: (rank.get(x.get("grade"), 0), float(x.get("jitter_ms") or 0)))
        if_label = f"{worst['iface']} ({worst['role_label']})"
        return {
            "overall_grade": overall,
            "title": f"Arayüzde Dalgalanma: {if_label}",
            "detail": (
                f"{if_label} arayüzünde Jitter ±{worst.get('jitter_ms') or 0}ms, "
                f"Kayıp %{worst.get('packet_loss_pct') or 0} ölçülüyor "
                f"(Hedef: {worst.get('target_host') or '-'}). İlgili kablo, switch portu veya operatör/ISP devresini kontrol edin."
            ),
        }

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
            "detail": "Tüm ağ arayüzleri, internet devresi ve tünel hattı çok düşük jitter ve sıfır paket kaybıyla kararlı çalışıyor.",
        }
    if overall == "good":
        return {
            "overall_grade": "good",
            "title": "İyi (Kararlı Bağlantı)",
            "detail": "Santral ağ arayüzleri ve internet devresi ses görüşmeleri için sağlıklı aralıkta.",
        }
    return {
        "overall_grade": "unknown",
        "title": "Ölçüm Bekleniyor",
        "detail": "İlk ağ kalitesi örnekleri toplanıyor; dilerseniz 'Hızlı Test' butonunu kullanabilirsiniz.",
    }


def get_network_quality_snapshot() -> Dict[str, Any]:
    tunnel_s = _summarize_series(_tunnel_history, _tunnel_jitter)
    inet_s = _summarize_series(_internet_history, _internet_jitter)
    interfaces_list = _build_interfaces_snapshot(tunnel_s)
    # Primary view: prefer tunnel if active & has samples, else internet
    primary = tunnel_s if tunnel_s["samples"] > 0 else inet_s
    diag = _build_diagnosis(tunnel_s, inet_s, interfaces_list)
    return {
        "overall_grade": diag["overall_grade"],
        "diagnosis_title": diag["title"],
        "diagnosis_detail": diag["detail"],
        "primary_source": "tunnel" if tunnel_s["samples"] > 0 else "internet",
        "primary": primary,
        "tunnel": tunnel_s,
        "internet": inet_s,
        "interfaces": interfaces_list,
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
    try:
        asyncio.create_task(_internet_probe_loop())
    except Exception:
        _monitor_started = False
