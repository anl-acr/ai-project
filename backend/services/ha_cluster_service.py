"""
Nornia Odin Enterprise High Availability (HA) Cluster Service.
Provides live node telemetry, PostgreSQL streaming/Patroni replication status,
Keepalived VRRP VIP detection, peer readiness probes, and ready-to-run
Odin 2-Node Active-Passive (--role pair) & Full Geo-DR deployment commands.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import socket
import subprocess
import time
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

DEFAULT_HA_CONFIG: Dict[str, Any] = {
    "enabled": False,
    "edition": "odin-pair",  # "odin-pair" | "odin-geo" | "midgard" | "spark"
    "node_role": "primary",  # "primary" | "standby"
    "node_name": "",
    "local_ip": "",
    "peer_ip": "",
    "peer_port": 8000,
    "peer_use_https": False,
    "virtual_ip": "",
    "vip_cidr": 24,
    "vip_interface": "eth0",
    "vrid": 51,
    "priority": 110,
    "unicast_mode": True,
    "sync_recordings": True,
    "sync_asterisk": True,
    "auto_failover": True,
    "failover_timeout_sec": 4,
    "domain": "pbx.firma.com",
    "witness_ip": "",
    "dr_site_ip": "",
    "updated_at": None,
}

_SAFE_HOST_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
_SAFE_IFACE_RE = re.compile(r"^[A-Za-z0-9._:-]{1,32}$")


def _clean_str(val: Any, fallback: str = "") -> str:
    s = str(val or "").strip()
    return s if s else fallback


def _run_cmd(args: List[str], timeout: float = 2.0) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        return proc.returncode, (proc.stdout or proc.stderr or "").strip()
    except Exception as exc:
        return -1, str(exc)


def _read_local_ha_metadata() -> Dict[str, Any]:
    meta_path = "/etc/nornia/ha-cluster.json"
    if os.path.isfile(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
    return {}


def _detect_keepalived_state(virtual_ip: str) -> Dict[str, Any]:
    state: Dict[str, Any] = {
        "installed": False,
        "service_active": False,
        "vrrp_state": "STANDALONE",
        "vip_assigned_locally": False,
        "state_updated_at": None,
    }

    rc, _ = _run_cmd(["which", "keepalived"], timeout=1.5)
    state["installed"] = rc == 0

    if state["installed"]:
        rc_act, out_act = _run_cmd(["systemctl", "is-active", "keepalived"], timeout=1.5)
        state["service_active"] = rc_act == 0 and out_act.strip() == "active"

    state_file = "/var/run/nornia-ha-state"
    if os.path.isfile(state_file):
        try:
            raw = open(state_file, "r", encoding="utf-8").read().strip().upper()
            if raw in ("MASTER", "BACKUP", "FAULT", "STOP"):
                state["vrrp_state"] = raw
            mtime = os.path.getmtime(state_file)
            state["state_updated_at"] = datetime.fromtimestamp(mtime, tz=timezone.utc).isoformat()
        except Exception:
            pass

    if virtual_ip:
        rc_ip, out_ip = _run_cmd(["ip", "-4", "addr", "show"], timeout=1.5)
        if rc_ip == 0 and f" {virtual_ip}/" in out_ip:
            state["vip_assigned_locally"] = True
            if state["vrrp_state"] == "STANDALONE":
                state["vrrp_state"] = "MASTER"

    return state


def _inspect_postgres_replication() -> Dict[str, Any]:
    info: Dict[str, Any] = {
        "available": False,
        "role": "UNKNOWN",
        "in_recovery": False,
        "standby_count": 0,
        "standbys": [],
        "replay_lag_sec": None,
        "patroni_detected": False,
        "error": None,
    }
    try:
        from sqlalchemy import text
        from backend.database.config import SyncSessionLocal

        with SyncSessionLocal() as db:
            in_rec = bool(db.execute(text("SELECT pg_is_in_recovery()")).scalar())
            info["available"] = True
            info["in_recovery"] = in_rec
            info["role"] = "STANDBY" if in_rec else "PRIMARY"

            if not in_rec:
                try:
                    rows = db.execute(
                        text(
                            "SELECT application_name, client_addr::text, state, sync_state, "
                            "COALESCE(EXTRACT(EPOCH FROM replay_lag), 0)::float AS lag_sec "
                            "FROM pg_stat_replication"
                        )
                    ).fetchall()
                    standbys = []
                    for r in rows:
                        standbys.append(
                            {
                                "application_name": r[0] or "standby",
                                "client_addr": r[1] or "-",
                                "state": r[2] or "streaming",
                                "sync_state": r[3] or "async",
                                "replay_lag_sec": round(float(r[4] or 0.0), 3),
                            }
                        )
                    info["standbys"] = standbys
                    info["standby_count"] = len(standbys)
                except Exception:
                    pass
            else:
                try:
                    lag = db.execute(
                        text(
                            "SELECT CASE WHEN pg_last_wal_receive_lsn() = pg_last_wal_replay_lsn() "
                            "THEN 0 ELSE COALESCE(EXTRACT(EPOCH FROM now() - pg_last_xact_replay_timestamp()), 0) END"
                        )
                    ).scalar()
                    info["replay_lag_sec"] = round(float(lag or 0.0), 3)
                except Exception:
                    pass
    except Exception as exc:
        info["error"] = str(exc)[:180]

    # Check if Patroni REST API is responding on localhost:8008
    try:
        req = urllib.request.Request("http://127.0.0.1:8008/patroni", method="GET")
        with urllib.request.urlopen(req, timeout=0.6) as resp:
            if resp.status == 200:
                info["patroni_detected"] = True
    except Exception:
        pass

    return info


def _detect_live_topology(config: Dict[str, Any], keepalived: Dict[str, Any], pg_info: Dict[str, Any]) -> str:
    node_id = os.getenv("NORNIA_NODE_ID", "").lower()
    if node_id.startswith("odin-") or pg_info.get("patroni_detected"):
        return "odin-geo"
    if node_id.startswith("midgard-"):
        return "midgard"
    if node_id.startswith("spark-"):
        return "spark"
    if keepalived.get("service_active") or keepalived.get("vip_assigned_locally") or pg_info.get("standby_count", 0) > 0 or pg_info.get("in_recovery"):
        return "odin-pair"
    if config.get("enabled"):
        return config.get("edition") or "odin-pair"
    return "standalone"


def _detect_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.5)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def build_odin_deploy_commands(cfg: Dict[str, Any]) -> Dict[str, str]:
    local_ip = cfg.get("local_ip") or "<PRIMARY_IP>"
    peer_ip = cfg.get("peer_ip") or "<STANDBY_IP>"
    vip_ip = cfg.get("virtual_ip") or "<VIP_IP>"
    vip_cidr = int(cfg.get("vip_cidr") or 24)
    iface = cfg.get("vip_interface") or "eth0"
    vrid = int(cfg.get("vrid") or 51)
    domain = cfg.get("domain") or "pbx.firma.com"
    unicast_flag = " --unicast" if cfg.get("unicast_mode", True) else ""
    sync_rec_flag = " --sync-recordings" if cfg.get("sync_recordings", True) else ""

    pair_primary = (
        f"sudo bash /opt/ai-project/scripts/ha/install_nornia_odin.sh --role pair \\\n"
        f"  --pair-role primary --node-ip {local_ip} --peer-ip {peer_ip} \\\n"
        f"  --vip-ip {vip_ip} --vip-cidr {vip_cidr} --vip-iface {iface} --vrid {vrid} \\\n"
        f"  --vip-priority 110 --pg-pass '<GUCLU_REPLIKASYON_SIFRESI>'{unicast_flag}{sync_rec_flag}"
    )
    pair_standby = (
        f"sudo bash /opt/ai-project/scripts/ha/install_nornia_odin.sh --role pair \\\n"
        f"  --pair-role standby --node-ip {peer_ip} --peer-ip {local_ip} \\\n"
        f"  --vip-ip {vip_ip} --vip-cidr {vip_cidr} --vip-iface {iface} --vrid {vrid} \\\n"
        f"  --vip-priority 100 --pg-pass '<GUCLU_REPLIKASYON_SIFRESI>'{unicast_flag}{sync_rec_flag}"
    )
    geo_edge = (
        f"sudo bash /opt/ai-project/scripts/ha/install_nornia_odin.sh --role edge --site loc-a \\\n"
        f"  --node-ip {local_ip} --public-ip {vip_ip} --vip-ip {vip_ip} --vip-iface {iface} \\\n"
        f"  --vip-priority 110 --unicast-peer {peer_ip} --domain {domain} \\\n"
        f"  --app-nodes '10.10.20.11,10.10.20.12' --media-nodes '10.10.30.11:5060,10.10.30.12:5060'"
    )
    return {
        "pair_primary": pair_primary,
        "pair_standby": pair_standby,
        "geo_edge": geo_edge,
    }


def get_ha_cluster_config(settings_db: Dict[str, Any]) -> Dict[str, Any]:
    stored = settings_db.get("ha_cluster") if isinstance(settings_db, dict) else {}
    if not isinstance(stored, dict):
        stored = {}
    meta = _read_local_ha_metadata()
    merged = {**DEFAULT_HA_CONFIG, **meta, **stored}
    if not merged.get("node_name"):
        merged["node_name"] = socket.gethostname()
    if not merged.get("local_ip"):
        merged["local_ip"] = _detect_local_ip()
    return merged


def save_ha_cluster_config(
    settings_db: Dict[str, Any],
    save_settings_fn,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    current = get_ha_cluster_config(settings_db)

    edition = _clean_str(payload.get("edition"), current["edition"])
    if edition not in ("odin-pair", "odin-geo", "midgard", "spark"):
        edition = "odin-pair"

    node_role = _clean_str(payload.get("node_role"), current["node_role"]).lower()
    if node_role not in ("primary", "standby"):
        node_role = "primary"

    def _safe_host(key: str, default: str = "") -> str:
        val = _clean_str(payload.get(key), default)
        if val and not _SAFE_HOST_RE.match(val):
            raise ValueError(f"Geçersiz adres formatı: {key}")
        return val

    iface = _clean_str(payload.get("vip_interface"), current["vip_interface"])
    if not _SAFE_IFACE_RE.match(iface):
        raise ValueError("Geçersiz ağ arayüzü adı (örn: eth0, ens192).")

    vrid = max(1, min(255, int(payload.get("vrid", current["vrid"]) or 51)))
    vip_cidr = max(8, min(32, int(payload.get("vip_cidr", current["vip_cidr"]) or 24)))
    priority = max(1, min(254, int(payload.get("priority", current["priority"]) or 110)))
    peer_port = max(1, min(65535, int(payload.get("peer_port", current["peer_port"]) or 8000)))
    failover_sec = max(2, min(60, int(payload.get("failover_timeout_sec", current["failover_timeout_sec"]) or 4)))

    updated = {
        **current,
        "enabled": bool(payload.get("enabled", current["enabled"])),
        "edition": edition,
        "node_role": node_role,
        "node_name": _clean_str(payload.get("node_name"), current["node_name"])[:64],
        "local_ip": _safe_host("local_ip", current["local_ip"]),
        "peer_ip": _safe_host("peer_ip", current["peer_ip"]),
        "peer_port": peer_port,
        "peer_use_https": bool(payload.get("peer_use_https", current["peer_use_https"])),
        "virtual_ip": _safe_host("virtual_ip", current["virtual_ip"]),
        "vip_cidr": vip_cidr,
        "vip_interface": iface,
        "vrid": vrid,
        "priority": priority,
        "unicast_mode": bool(payload.get("unicast_mode", current["unicast_mode"])),
        "sync_recordings": bool(payload.get("sync_recordings", current["sync_recordings"])),
        "sync_asterisk": bool(payload.get("sync_asterisk", current["sync_asterisk"])),
        "auto_failover": bool(payload.get("auto_failover", current["auto_failover"])),
        "failover_timeout_sec": failover_sec,
        "domain": _safe_host("domain", current["domain"]),
        "witness_ip": _safe_host("witness_ip", current["witness_ip"]),
        "dr_site_ip": _safe_host("dr_site_ip", current["dr_site_ip"]),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    settings_db["ha_cluster"] = updated
    save_settings_fn(settings_db)
    return updated


async def check_ha_peer_health(
    peer_ip: str,
    peer_port: int = 8000,
    use_https: bool = False,
) -> Dict[str, Any]:
    peer_ip = _clean_str(peer_ip)
    if not peer_ip or not _SAFE_HOST_RE.match(peer_ip):
        return {"reachable": False, "error": "Geçerli bir eş (Peer) sunucu IP/adresi girin.", "latency_ms": None}

    scheme = "https" if use_https else "http"
    url = f"{scheme}://{peer_ip}:{int(peer_port)}/api/system/ready"

    def _probe() -> Dict[str, Any]:
        started = time.perf_counter()
        try:
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                body = resp.read().decode("utf-8", errors="ignore")
                ms = round((time.perf_counter() - started) * 1000, 1)
                parsed = {}
                try:
                    parsed = json.loads(body)
                except Exception:
                    pass
                return {
                    "reachable": resp.status == 200,
                    "http_status": resp.status,
                    "latency_ms": ms,
                    "url": url,
                    "peer_status": parsed.get("status") or ("ready" if resp.status == 200 else "degraded"),
                    "peer_node_id": parsed.get("node_id"),
                    "checked_at": datetime.now(timezone.utc).isoformat(),
                }
        except Exception as exc:
            ms = round((time.perf_counter() - started) * 1000, 1)
            return {
                "reachable": False,
                "http_status": None,
                "latency_ms": ms,
                "url": url,
                "error": str(exc)[:180],
                "checked_at": datetime.now(timezone.utc).isoformat(),
            }

    return await asyncio.to_thread(_probe)


async def get_ha_cluster_status(settings_db: Dict[str, Any]) -> Dict[str, Any]:
    cfg = get_ha_cluster_config(settings_db)
    keepalived = await asyncio.to_thread(_detect_keepalived_state, cfg.get("virtual_ip") or "")
    pg_info = await asyncio.to_thread(_inspect_postgres_replication)
    topology = _detect_live_topology(cfg, keepalived, pg_info)

    redis_configured = bool(os.getenv("REDIS_URL"))
    s3_configured = bool(os.getenv("S3_ENDPOINT"))
    asterisk_nodes = [x.strip() for x in os.getenv("ASTERISK_NODES", "").split(",") if x.strip()]

    # Determine effective human-readable role
    if keepalived.get("vrrp_state") in ("MASTER", "BACKUP", "FAULT"):
        effective_role = keepalived["vrrp_state"]
    elif pg_info.get("in_recovery"):
        effective_role = "BACKUP"
    elif pg_info.get("standby_count", 0) > 0:
        effective_role = "MASTER"
    elif cfg.get("enabled"):
        effective_role = "PRIMARY (Yapılandırıldı)" if cfg.get("node_role") == "primary" else "STANDBY (Yapılandırıldı)"
    else:
        effective_role = "STANDALONE"

    return {
        "status": "success",
        "topology": topology,
        "effective_role": effective_role,
        "hostname": socket.gethostname(),
        "node_id": os.getenv("NORNIA_NODE_ID") or socket.gethostname(),
        "local_ip": cfg.get("local_ip") or _detect_local_ip(),
        "keepalived": keepalived,
        "postgresql": pg_info,
        "components": {
            "redis_cluster_bus": redis_configured,
            "minio_s3_recordings": s3_configured,
            "separated_asterisk_nodes": asterisk_nodes,
        },
        "config": cfg,
        "deploy_commands": build_odin_deploy_commands(cfg),
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }
