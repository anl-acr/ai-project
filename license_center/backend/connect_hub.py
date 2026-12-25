import asyncio
import base64
import datetime
import html as _html
import json
import os
import re
import subprocess
import time
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from sqlalchemy import func, or_, select
from starlette.websockets import WebSocketState

from license_center.backend.database import AsyncSessionLocal
from license_center.backend.license_generator import (
    compute_system_serial_number,
    generate_signed_license_key,
    generate_tenant_serial_number,
)
from license_center.backend.models import ClientServer

connect_hub_router = APIRouter()

RESERVED_SUBDOMAINS = {"panel", "www", "mail", "ftp", "ns1", "ns2", "api", "dokuman", "docs", "admin", "license"}

_HUB_EDGE_SSL_CACHE: Dict[str, Any] = {"ts": 0.0, "certs": []}


def _parse_hub_cert_file(cert_path: str) -> Optional[Dict[str, Any]]:
    if not cert_path or not os.path.isfile(cert_path):
        return None
    try:
        real_path = os.path.realpath(cert_path)
        res = subprocess.run(
            [
                "openssl", "x509", "-in", real_path, "-noout",
                "-subject", "-issuer", "-dates", "-serial", "-fingerprint", "-sha256",
                "-ext", "subjectAltName",
            ],
            capture_output=True,
            text=True,
            timeout=3.0,
        )
        if res.returncode != 0:
            res = subprocess.run(
                ["openssl", "x509", "-in", real_path, "-noout", "-subject", "-issuer", "-dates", "-serial", "-fingerprint", "-sha256"],
                capture_output=True,
                text=True,
                timeout=3.0,
            )
            if res.returncode != 0:
                return None

        out = res.stdout or ""
        common_name = ""
        issuer_cn = ""
        issuer_org = ""
        subject_raw = ""
        issuer_raw = ""
        not_before_str = ""
        not_after_str = ""
        serial_num = ""
        fingerprint = ""
        san_domains: List[str] = []

        for line in out.splitlines():
            s = line.strip()
            if s.startswith("subject="):
                subject_raw = s[len("subject="):].strip()
                m_cn = re.search(r"CN\s*=\s*([^,/\n]+)", subject_raw)
                if m_cn:
                    common_name = m_cn.group(1).strip()
            elif s.startswith("issuer="):
                issuer_raw = s[len("issuer="):].strip()
                m_o = re.search(r"(?:^|[,/\s])O\s*=\s*([^,/\n]+)", issuer_raw)
                m_cn = re.search(r"(?:^|[,/\s])CN\s*=\s*([^,/\n]+)", issuer_raw)
                if m_o:
                    issuer_org = m_o.group(1).strip()
                if m_cn:
                    issuer_cn = m_cn.group(1).strip()
            elif s.startswith("notBefore="):
                not_before_str = s[len("notBefore="):].strip()
            elif s.startswith("notAfter="):
                not_after_str = s[len("notAfter="):].strip()
            elif s.startswith("serial="):
                serial_num = s[len("serial="):].strip()
            elif "Fingerprint=" in s:
                fingerprint = s.split("Fingerprint=", 1)[1].strip()
            elif "DNS:" in s:
                for m_dns in re.findall(r"DNS:([^,\s]+)", s):
                    if m_dns not in san_domains:
                        san_domains.append(m_dns)

        def _pdt(val: str):
            if not val:
                return None
            clean_v = re.sub(r"\s+", " ", val.replace("GMT", "").strip())
            for fmt in ("%b %d %H:%M:%S %Y", "%Y-%m-%d %H:%M:%S"):
                try:
                    return datetime.datetime.strptime(clean_v, fmt)
                except Exception:
                    continue
            return None

        nb_dt = _pdt(not_before_str)
        na_dt = _pdt(not_after_str)
        now_utc = datetime.datetime.utcnow()
        days_left = int((na_dt - now_utc).total_seconds() // 86400) if na_dt else None
        hours_left = int((na_dt - now_utc).total_seconds() // 3600) if na_dt else None
        total_validity_days = max(1, int((na_dt - nb_dt).total_seconds() // 86400)) if (nb_dt and na_dt) else None
        is_self_signed = bool(subject_raw and issuer_raw and subject_raw == issuer_raw)
        if issuer_org and issuer_cn and issuer_org.lower() not in issuer_cn.lower():
            issuer_display = f"{issuer_org} ({issuer_cn})"
        else:
            issuer_display = issuer_org or issuer_cn or ("Self-Signed" if is_self_signed else "Bilinmiyor")
        is_le = "let's encrypt" in issuer_display.lower() or "letsencrypt" in cert_path.lower() or "isrg" in issuer_display.lower()
        if days_left is None:
            cert_status = "unknown"
        elif days_left < 0:
            cert_status = "expired"
        elif days_left <= 14:
            cert_status = "critical"
        elif days_left <= 30:
            cert_status = "warning"
        else:
            cert_status = "valid"

        return {
            "source_key": "tunnel_edge",
            "source_label": "Nornia Connect Tünel SSL",
            "file_path": cert_path,
            "real_path": real_path,
            "common_name": common_name or (san_domains[0] if san_domains else "-"),
            "san_domains": san_domains,
            "issuer": issuer_display,
            "is_self_signed": is_self_signed,
            "is_letsencrypt": is_le,
            "not_before": nb_dt.strftime("%Y-%m-%dT%H:%M:%SZ") if nb_dt else "",
            "not_after": na_dt.strftime("%Y-%m-%dT%H:%M:%SZ") if na_dt else "",
            "not_before_tr": (nb_dt + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M") if nb_dt else "-",
            "not_after_tr": (na_dt + datetime.timedelta(hours=3)).strftime("%d.%m.%Y %H:%M") if na_dt else "-",
            "days_left": days_left,
            "hours_left": hours_left,
            "total_validity_days": total_validity_days,
            "status": cert_status,
            "serial_number": serial_num,
            "sha256_fingerprint": fingerprint,
        }
    except Exception:
        return None


def _get_hub_edge_ssl_snapshot(subdomain: str = "") -> Optional[Dict[str, Any]]:
    """Returns cached Let's Encrypt / Edge SSL certificate info from this Tunnel Hub for the given PBX subdomain."""
    now_ts = time.time()
    if (now_ts - float(_HUB_EDGE_SSL_CACHE.get("ts") or 0.0)) > 600.0:
        found_certs: List[Dict[str, Any]] = []
        le_base = "/etc/letsencrypt/live"
        if os.path.isdir(le_base):
            try:
                for entry in sorted(os.listdir(le_base)):
                    fc = os.path.join(le_base, entry, "fullchain.pem")
                    if os.path.isfile(fc):
                        parsed = _parse_hub_cert_file(fc)
                        if parsed:
                            found_certs.append(parsed)
            except Exception:
                pass
        _HUB_EDGE_SSL_CACHE["ts"] = now_ts
        _HUB_EDGE_SSL_CACHE["certs"] = found_certs

    certs: List[Dict[str, Any]] = list(_HUB_EDGE_SSL_CACHE.get("certs") or [])
    if not certs:
        return None

    sub = str(subdomain or "").strip().lower()
    target_fqdn = f"{sub}.nornia.com.tr" if sub else ""

    def _matches_fqdn(c: Dict[str, Any], fqdn: str) -> bool:
        if not fqdn:
            return False
        cn = str(c.get("common_name") or "").strip().lower()
        sans = [str(x).strip().lower() for x in (c.get("san_domains") or [])]
        all_names = [cn] + sans
        if fqdn in all_names:
            return True
        if "*.nornia.com.tr" in all_names and fqdn.endswith(".nornia.com.tr"):
            return True
        return False

    matching = [c for c in certs if _matches_fqdn(c, target_fqdn)]
    pool = matching if matching else certs
    pool.sort(key=lambda c: int(c.get("days_left") if c.get("days_left") is not None else -9999), reverse=True)
    best = dict(pool[0])
    if target_fqdn:
        best["source_label"] = f"Nornia Connect Tünel SSL ({target_fqdn})"
        best["file_path"] = f"https://{target_fqdn}:443"
        # Multi-domain SAN privacy: show this PBX's own FQDN instead of another tenant's CN,
        # and never leak other tenants' SAN domains into this PBX's API payload.
        if matching:
            best["common_name"] = target_fqdn
            best["san_domains"] = [target_fqdn]
        else:
            best["san_domains"] = [
                d for d in (best.get("san_domains") or [])
                if str(d).strip().lower() in (target_fqdn, "*.nornia.com.tr", "nornia.com.tr")
            ]
    return best


class ConnectedPBXSession:
    def __init__(self, websocket: WebSocket, subdomain: str, hardware_id: str):
        self.websocket = websocket
        self.subdomain = subdomain.lower().strip() or "merkez"
        self.hardware_id = hardware_id.strip() or "HW-UNKNOWN"
        self.hostname = ""
        self.version = ""
        self.remote_ssh_enabled = True
        self.ssh_tunnel_port: int = 0
        self.local_ips = []
        self.client_ip = ""
        self.connected_at = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")
        self.last_seen_at = time.time()
        self.pending_http: Dict[str, asyncio.Future] = {}
        self.ws_streams: Dict[str, WebSocket] = {}
        self.ws_stream_meta: Dict[str, Dict[str, Any]] = {}
        self.ws_open_waiters: Dict[str, asyncio.Future] = {}
        self.tcp_streams: Dict[str, WebSocket] = {}
        self.tcp_raw_writers: Dict[str, asyncio.StreamWriter] = {}
        self.tcp_open_waiters: Dict[str, asyncio.Future] = {}
        self.bytes_tx = 0
        self.bytes_rx = 0
        self.wg_tunnel_ip: str = ""
        self.rtt_ms: Optional[float] = None
        self.jitter_ms: Optional[float] = None
        self.packet_loss_pct: float = 0.0
        self.mos_estimate: Optional[float] = None
        self.internet_rtt_ms: Optional[float] = None
        self.internet_jitter_ms: Optional[float] = None
        self.send_lock = asyncio.Lock()

    async def send_json(self, payload: Dict[str, Any]):
        raw = json.dumps(payload)
        self.bytes_tx += len(raw)
        async with self.send_lock:
            await self.websocket.send_text(raw)


# Active tunnels keyed by subdomain (e.g. "merkez") and hardware_id
ACTIVE_TUNNELS_BY_SUBDOMAIN: Dict[str, ConnectedPBXSession] = {}
ACTIVE_TUNNELS_BY_HWID: Dict[str, ConnectedPBXSession] = {}
# Multi-tenant Cisco TFTP (UDP 69) MAC -> subdomain & Client IP -> subdomain routing tables
PROV_MAC_TO_SUBDOMAIN: Dict[str, str] = {}
SUBDOMAIN_TO_MACS: Dict[str, List[str]] = {}
PROV_IP_TO_SUBDOMAIN: Dict[str, str] = {}


def update_pbx_provision_directory_sync(
    subdomain: str,
    wg_tunnel_ip: str,
    macs: Optional[List[str]] = None,
    sip_users: Optional[List[str]] = None,
):
    sub_clean = str(subdomain or "").strip().lower()
    if sub_clean and isinstance(macs, list):
        old_macs = SUBDOMAIN_TO_MACS.get(sub_clean) or []
        for om in old_macs:
            if PROV_MAC_TO_SUBDOMAIN.get(om) == sub_clean:
                PROV_MAC_TO_SUBDOMAIN.pop(om, None)
        clean_macs = []
        for m in macs:
            mh = re.sub(r"[^a-f0-9]", "", str(m or "").lower())
            if len(mh) == 12:
                PROV_MAC_TO_SUBDOMAIN[mh] = sub_clean
                clean_macs.append(mh)
        SUBDOMAIN_TO_MACS[sub_clean] = clean_macs

    if wg_tunnel_ip and isinstance(sip_users, list):
        try:
            from license_center.backend.sip_edge_manager import sync_kamailio_user_routes_for_pbx_sync
            sync_kamailio_user_routes_for_pbx_sync(wg_tunnel_ip, sip_users)
        except Exception as ex_ur:
            print(f"[Nornia Hub] Kamailio user routes sync warning: {ex_ur}")


async def _fetch_file_from_pbx_session(sess: ConnectedPBXSession, filename: str, client_ip: str, use_tftp_root: bool = True) -> Optional[bytes]:
    req_id = f"tftp-{uuid.uuid4().hex[:10]}"
    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    sess.pending_http[req_id] = fut
    req_path = f"/tftp-root/{filename}" if use_tftp_root else f"/{filename}"
    try:
        await sess.send_json({
            "type": "HTTP_REQ",
            "req_id": req_id,
            "method": "GET",
            "path": req_path,
            "query": "mode=wan&tftp_src=hub",
            "headers": {
                "accept": "application/octet-stream, application/xml, text/plain, */*",
                "user-agent": "Cisco-Hub-TFTP-Proxy/1.0",
                "x-real-ip": str(client_ip or ""),
                "x-forwarded-for": str(client_ip or ""),
            },
            "public_host": f"{sess.subdomain}.nornia.com.tr",
            "public_proto": "https",
            "body_b64": "",
        })
        res_msg = await asyncio.wait_for(fut, timeout=12.0)
        status_code = int(res_msg.get("status_code") or res_msg.get("status") or 0)
        if status_code == 200:
            raw_bytes = base64.b64decode(res_msg.get("body_b64") or "")
            return raw_bytes if raw_bytes else None
        # Backward compatibility if remote PBX hasn't been updated with /tftp-root/ yet
        if use_tftp_root and status_code in (404, 405):
            raw_b_str = ""
            try:
                raw_b_str = base64.b64decode(res_msg.get("body_b64") or "").decode("utf-8", errors="ignore")
            except Exception:
                pass
            if "TFTP_ROOT_HANDLED" not in raw_b_str and (
                filename.lower().startswith(("sep", "spa"))
                or filename.lower() in ("dialplan.xml", "xmldefault.cnf.xml")
            ):
                return await _fetch_file_from_pbx_session(sess, filename, client_ip, use_tftp_root=False)
        return None
    except Exception:
        sess.pending_http.pop(req_id, None)
        return None


async def resolve_hub_tftp_provision_file(filename: str, client_ip: str) -> Optional[bytes]:
    """
    Resolves remote Cisco Enterprise / MPP / SPA provisioning, firmware, and auxiliary files
    requested via Hub TFTP (UDP 69). Forwards requests to the owning customer PBX `/tftp-root/<file>`
    over the encrypted RAS WebSocket tunnel so the PBX serves custom TFTP files/firmware AND
    records every TFTP request (200 & 404) in real-time TFTP logs.
    """
    fn_clean = os.path.basename(str(filename or "").strip())
    fn_low = fn_clean.lower()
    cip_s = str(client_ip or "").strip()

    # 1. Extract MAC if present in filename (SEP<mac>, CTLSEP<mac>, ITLSEP<mac>, spa<mac>, <mac>.cfg, cfg<mac>.xml)
    mac_hex = ""
    m_mac = re.search(r"(?:ctlsep|itlsep|sep|spa|cfg)([0-9a-f]{12})(?:\.[a-z0-9.]+)?$", fn_low)
    if not m_mac:
        m_mac = re.search(r"^([0-9a-f]{12})\.(?:cfg|xml|cnf\.xml)$", fn_low)
    if m_mac:
        mac_hex = m_mac.group(1)

    target_sub = PROV_MAC_TO_SUBDOMAIN.get(mac_hex) if mac_hex else ""
    if not target_sub and cip_s:
        target_sub = PROV_IP_TO_SUBDOMAIN.get(cip_s) or ""
    if not target_sub and len(ACTIVE_TUNNELS_BY_SUBDOMAIN) == 1:
        target_sub = next(iter(ACTIVE_TUNNELS_BY_SUBDOMAIN.keys()), "")

    if target_sub:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(target_sub)
        if sess:
            if cip_s:
                PROV_IP_TO_SUBDOMAIN[cip_s] = target_sub
            data = await _fetch_file_from_pbx_session(sess, fn_clean, cip_s, use_tftp_root=True)
            if data:
                print(f"[Hub TFTP Prov] {fn_clean} -> {target_sub}.nornia.com.tr ({len(data)}B, src={cip_s})", flush=True)
                return data
            # If PBX explicitly didn't have the file (404), only fall back for standard Cisco XMLs if PBX was unreachable
            if fn_low not in ("dialplan.xml", "xmldefault.cnf.xml", "xmldefault.xml"):
                return None

    # 2. Fallback discovery probe for newly registered MACs before 15s delta-sync arrives
    if mac_hex and not target_sub:
        candidates = list(ACTIVE_TUNNELS_BY_SUBDOMAIN.values())[:15]
        if candidates:
            results = await asyncio.gather(
                *[_fetch_file_from_pbx_session(s, fn_clean, cip_s, use_tftp_root=True) for s in candidates],
                return_exceptions=True,
            )
            for cand_sess, res_data in zip(candidates, results):
                if isinstance(res_data, (bytes, bytearray)) and len(res_data) > 0:
                    PROV_MAC_TO_SUBDOMAIN[mac_hex] = cand_sess.subdomain
                    if cip_s:
                        PROV_IP_TO_SUBDOMAIN[cip_s] = cand_sess.subdomain
                    print(f"[Hub TFTP Prov] {fn_clean} (discovered) -> {cand_sess.subdomain}.nornia.com.tr ({len(res_data)}B, src={cip_s})", flush=True)
                    return bytes(res_data)

    # 3. Last-resort built-in fallback for dialplan.xml / XMLDefault.cnf.xml when no PBX tunnel answered
    if fn_low == "dialplan.xml":
        return (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<DIALTEMPLATE>\n'
            '  <TEMPLATE MATCH="\\*.." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="1.." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="1..." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="2..." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="05........." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="0[2-48]........." Timeout="0"/>\n'
            '  <TEMPLATE MATCH="00.*" Timeout="4"/>\n'
            '  <TEMPLATE MATCH="*" Timeout="4"/>\n'
            '</DIALTEMPLATE>\n'
        ).encode("utf-8")

    if fn_low in ("xmldefault.cnf.xml", "xmldefault.xml"):
        return (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<Default>\n'
            '  <callManagerGroup>\n'
            '    <members>\n'
            '      <member priority="0">\n'
            '        <callManager>\n'
            '          <ports>\n'
            '            <ethernetPhonePort>2000</ethernetPhonePort>\n'
            '            <sipPort>5160</sipPort>\n'
            '            <securedSipPort>5061</securedSipPort>\n'
            '          </ports>\n'
            '          <processNodeName>nornia.com.tr</processNodeName>\n'
            '        </callManager>\n'
            '      </member>\n'
            '    </members>\n'
            '  </callManagerGroup>\n'
            '</Default>\n'
        ).encode("utf-8")

    return None


async def push_ssh_control_to_pbx(
    hardware_id: Optional[str] = None,
    subdomain: Optional[str] = None,
    enabled: bool = True,
):
    """Pushes real-time SSH enable/disable command from Central License Server to the connected PBX."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(subdomain.strip().lower())
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.get(hardware_id.strip().upper())

    if sess:
        sess.remote_ssh_enabled = bool(enabled)
        try:
            await sess.send_json({
                "type": "RAS_SSH_CONTROL",
                "remote_ssh_enabled": bool(enabled),
                "message": (
                    "Merkez Lisans Sunucusu tarafından Santral SSH erişimi AKTİF edildi."
                    if enabled
                    else "Merkez Lisans Sunucusu tarafından Santral SSH erişimi KAPATILDI."
                ),
            })
        except Exception:
            pass


async def broadcast_threat_intel_update(
    action: str,
    items: Optional[List[Dict[str, Any]]] = None,
    ips: Optional[List[str]] = None,
    exclude_hardware_id: Optional[str] = None,
) -> int:
    """Broadcasts a global threat IP ban/unban immediately to all connected PBX tunnels."""
    msg_type = "RAS_THREAT_BAN" if action == "ban" else "RAS_THREAT_UNBAN"
    payload: Dict[str, Any] = {
        "type": msg_type,
        "ts": time.time(),
    }
    if action == "ban":
        if not items:
            return 0
        payload["items"] = items
    else:
        if not ips:
            return 0
        payload["ips"] = ips

    excl = str(exclude_hardware_id or "").strip().upper()
    sent_count = 0
    # Deduplicate by session object (in case same session appears under multiple keys)
    seen_sessions = set()
    for hw_key, sess in list(ACTIVE_TUNNELS_BY_HWID.items()):
        if not sess or id(sess) in seen_sessions:
            continue
        seen_sessions.add(id(sess))
        if excl and str(hw_key or "").strip().upper() == excl:
            continue
        try:
            await sess.send_json(payload)
            sent_count += 1
        except Exception:
            pass
    return sent_count


_HUB_RESERVED_HOSTS = {"www", "connect", "panel", "api", "dokuman", "docs", "hub"}


def extract_customer_subdomain_from_host(host_header: Optional[str]) -> str:
    """Extracts customer subdomain (e.g. 'home' from 'home.nornia.com.tr'), returning '' for IPs or reserved hub hosts."""
    if not host_header:
        return ""
    h_clean = host_header.split(",")[0].split(":")[0].strip().lower()
    if not h_clean or h_clean == "localhost":
        return ""
    parts = h_clean.split(".")
    if len(parts) >= 3 and not all(p.isdigit() for p in parts):
        cand = parts[0]
        if cand and cand not in _HUB_RESERVED_HOSTS:
            return cand
    return ""


def resolve_target_pbx_session(
    subdomain: Optional[str] = None,
    host_header: Optional[str] = None,
    cookie_target: Optional[str] = None,
) -> Optional[ConnectedPBXSession]:
    """
    Strictly resolves the target PBX tunnel session with ZERO cross-tenant fallback.
    - Explicit customer FQDN Host (e.g. home.nornia.com.tr) ALWAYS takes top priority and NEVER falls back to another PBX.
    - Explicit subdomain param (/connect/<sub>, Web SSH, TCP relay) ONLY matches that exact subdomain/HW-ID.
    - Cookie target is ONLY consulted on bare hub/IP URLs without a customer subdomain in Host.
    """
    host_sub = extract_customer_subdomain_from_host(host_header)
    if host_sub:
        return ACTIVE_TUNNELS_BY_SUBDOMAIN.get(host_sub)

    if subdomain:
        s_clean = subdomain.strip().lower()
        if s_clean in ACTIVE_TUNNELS_BY_SUBDOMAIN:
            return ACTIVE_TUNNELS_BY_SUBDOMAIN[s_clean]
        s_upper = subdomain.strip().upper()
        if s_upper in ACTIVE_TUNNELS_BY_HWID:
            return ACTIVE_TUNNELS_BY_HWID[s_upper]
        return None

    if cookie_target:
        c_clean = cookie_target.strip().lower()
        return ACTIVE_TUNNELS_BY_SUBDOMAIN.get(c_clean)

    return None


@connect_hub_router.get("/api/v1/connect/tunnels")
async def list_active_connect_tunnels():
    out = []
    for sub, sess in list(ACTIVE_TUNNELS_BY_SUBDOMAIN.items()):
        out.append({
            "subdomain": sess.subdomain,
            "hardware_id": sess.hardware_id,
            "hostname": sess.hostname,
            "version": sess.version,
            "client_ip": sess.client_ip,
            "local_ips": sess.local_ips,
            "remote_ssh_enabled": sess.remote_ssh_enabled,
            "connected_at": sess.connected_at,
            "last_seen_seconds_ago": max(0, int(round(time.time() - sess.last_seen_at))),
            "active_ws_streams": len(sess.ws_streams),
            "bytes_tx": sess.bytes_tx,
            "bytes_rx": sess.bytes_rx,
        })
    return {"status": "ok", "count": len(out), "tunnels": out}


async def check_subdomain_availability_db(subdomain: str, hardware_id: str = "") -> Dict[str, Any]:
    sub = re.sub(r"[^a-z0-9-_]", "", str(subdomain or "").strip().lower())
    hw = str(hardware_id or "").strip().upper()

    if not sub or len(sub) < 2:
        return {
            "available": False,
            "locked_to_this_hw": False,
            "subdomain": sub,
            "message": "Alt alan adı en az 2 karakter olmalıdır.",
        }

    if sub in RESERVED_SUBDOMAINS:
        return {
            "available": False,
            "locked_to_this_hw": False,
            "subdomain": sub,
            "message": f"'{sub}' sistem tarafından ayrılmış bir alt alan adıdır. Lütfen farklı bir ad seçiniz.",
        }

    # 1. Check live active tunnel in memory
    live_sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(sub)
    if live_sess and live_sess.hardware_id.upper() != hw and hw not in ("", "HW-UNKNOWN"):
        return {
            "available": False,
            "locked_to_this_hw": False,
            "subdomain": sub,
            "owner_hardware_id": live_sess.hardware_id,
            "message": f"'{sub}.nornia.com.tr' şu anda başka bir aktif santral ({live_sess.hardware_id}) tarafından kullanılmaktadır.",
        }

    # 2. Check Central License Database (ClientServer)
    async with AsyncSessionLocal() as db:
        res = await db.execute(
            select(ClientServer).where(
                or_(
                    func.lower(ClientServer.connect_subdomain) == sub,
                    func.lower(ClientServer.tenant_code) == sub,
                    func.lower(ClientServer.domain_name) == f"{sub}.nornia.com.tr",
                )
            )
        )
        existing_clients = res.scalars().all()
        for c in existing_clients:
            c_hw = str(c.hardware_id or "").strip().upper()
            c_sub = str(c.connect_subdomain or "").strip().lower()
            if c_hw and c_hw not in ("UNBOUND", "BILINMIYOR", "BİLİNMİYOR", "HW-UNKNOWN"):
                if hw and c_hw == hw:
                    return {
                        "available": True,
                        "locked_to_this_hw": bool(c_sub == sub),
                        "subdomain": sub,
                        "owner_hardware_id": c_hw,
                        "client_id": c.id,
                        "message": f"'{sub}.nornia.com.tr' alt alan adı bu santrale ({c_hw}) tescillidir.",
                    }
                else:
                    return {
                        "available": False,
                        "locked_to_this_hw": False,
                        "subdomain": sub,
                        "owner_hardware_id": c_hw,
                        "message": f"'{sub}.nornia.com.tr' başka bir santral ({c.company_name} — {c_hw}) adına tescillidir! Lütfen farklı bir ad seçiniz.",
                    }

        # Also check if this hardware_id already has a DIFFERENT locked connect_subdomain in DB
        if hw and hw not in ("UNBOUND", "HW-UNKNOWN"):
            res_hw = await db.execute(
                select(ClientServer).where(func.upper(ClientServer.hardware_id) == hw)
            )
            hw_client = res_hw.scalars().first()
            if hw_client and hw_client.connect_subdomain:
                locked_s = hw_client.connect_subdomain.strip().lower()
                if locked_s and locked_s != sub:
                    return {
                        "available": False,
                        "locked_to_this_hw": True,
                        "locked_subdomain": locked_s,
                        "subdomain": sub,
                        "message": f"Bu santral ({hw}) Merkez Lisans Sunucusunda '{locked_s}.nornia.com.tr' adına kilitlenmiştir. Değiştirmek için önce Merkez Lisans Panelinden kaydı silmeniz gerekir.",
                    }

    return {
        "available": True,
        "locked_to_this_hw": False,
        "subdomain": sub,
        "owner_hardware_id": None,
        "message": f"'{sub}.nornia.com.tr' müsait ve bu santrale tescil edilebilir.",
    }


_ssl_provision_lock = asyncio.Lock()


async def ensure_subdomain_ssl_and_nginx(new_subdomain: str = ""):
    """
    Ensures Nginx routes *.nornia.com.tr as default_server on both 80 and 443 to 127.0.0.1:8050,
    and automatically expands the Let's Encrypt certificate to include any newly registered subdomain (e.g. app.nornia.com.tr).
    """
    if not os.path.exists("/etc/nginx/sites-available"):
        return

    async with _ssl_provision_lock:
        try:
            os.makedirs("/var/www/html/.well-known/acme-challenge", exist_ok=True)
            # Auto-discover active Let's Encrypt certificate directory (nornia.com.tr wildcard/SAN, panel.nornia.com.tr, etc.)
            cert_name = "nornia.com.tr"
            cert_dir = f"/etc/letsencrypt/live/{cert_name}"
            for cand_name in ("nornia.com.tr", "panel.nornia.com.tr", "connect.nornia.com.tr"):
                cand_dir = f"/etc/letsencrypt/live/{cand_name}"
                if os.path.exists(f"{cand_dir}/fullchain.pem") and os.path.exists(f"{cand_dir}/privkey.pem"):
                    cert_name = cand_name
                    cert_dir = cand_dir
                    break
            has_le_cert = os.path.exists(f"{cert_dir}/fullchain.pem") and os.path.exists(f"{cert_dir}/privkey.pem")
            ssl_cert = f"{cert_dir}/fullchain.pem" if has_le_cert else "/etc/nginx/ssl/nornia_connect.crt"
            ssl_key = f"{cert_dir}/privkey.pem" if has_le_cert else "/etc/nginx/ssl/nornia_connect.key"

            nginx_conf = f"""map $http_upgrade $connection_upgrade {{
    default upgrade;
    ''      close;
}}

server {{
    listen 80;
    server_name panel.nornia.com.tr;

    location /.well-known/acme-challenge/ {{
        root /var/www/html;
    }}

    location / {{
        return 301 https://$host$request_uri;
    }}
}}

server {{
    listen 443 ssl;
    server_name panel.nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    client_max_body_size 50M;

    location /api/v1/connect/web-ssh/ {{
        proxy_pass http://127.0.0.1:8050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }}

    location / {{
        proxy_pass http://127.0.0.1:3050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }}
}}

server {{
    listen 80;
    server_name nornia.com.tr www.nornia.com.tr api.nornia.com.tr dokuman.nornia.com.tr xn--dokman-3ya.nornia.com.tr;

    location /.well-known/acme-challenge/ {{
        root /var/www/html;
    }}

    location / {{
        return 301 https://$host$request_uri;
    }}
}}

server {{
    listen 443 ssl;
    server_name nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    return 301 https://www.nornia.com.tr$request_uri;
}}

server {{
    listen 443 ssl;
    server_name www.nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    root /var/www/nornia-web;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /api/v1/public/ {{
        proxy_pass http://127.0.0.1:8050;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }}

    location /_next/static/ {{
        expires 30d;
        add_header Cache-Control "public, immutable";
    }}

    location / {{
        add_header Cache-Control "no-cache, must-revalidate";
        try_files $uri $uri.html $uri/ /index.html;
    }}
}}

server {{
    listen 443 ssl;
    server_name api.nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    root /var/www/nornia-api;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /_next/static/ {{
        expires 30d;
        add_header Cache-Control "public, immutable";
    }}

    location / {{
        add_header Cache-Control "no-cache, must-revalidate";
        try_files $uri $uri.html $uri/ /index.html;
    }}
}}

server {{
    listen 443 ssl;
    server_name xn--dokman-3ya.nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    return 301 https://dokuman.nornia.com.tr$request_uri;
}}

server {{
    listen 443 ssl;
    server_name dokuman.nornia.com.tr;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    root /var/www/nornia-docs;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /_next/static/ {{
        expires 30d;
        add_header Cache-Control "public, immutable";
    }}

    location /pdfs/ {{
        add_header Content-Disposition "attachment";
        add_header Cache-Control "no-cache, must-revalidate";
    }}

    location /downloads/ {{
        gzip off;
        sendfile on;
        tcp_nopush on;
        add_header Content-Disposition "attachment";
        add_header Accept-Ranges bytes;
        add_header Cache-Control "public, max-age=3600";
        try_files $uri =404;
    }}

    location / {{
        add_header Cache-Control "no-cache, must-revalidate";
        try_files $uri $uri.html $uri/ /index.html;
    }}
}}

server {{
    listen 80 default_server;
    server_name *.nornia.com.tr _;

    client_max_body_size 100M;

    location /.well-known/acme-challenge/ {{
        root /var/www/html;
    }}

    location /api/ {{
        proxy_pass http://127.0.0.1:8050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $http_host;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }}

    location /ssh/ {{
        proxy_pass http://127.0.0.1:8050;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }}

    location / {{
        return 301 https://$host$request_uri;
    }}
}}

server {{
    listen 443 ssl default_server;
    server_name *.nornia.com.tr _;

    ssl_certificate {ssl_cert};
    ssl_certificate_key {ssl_key};
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    client_max_body_size 100M;

    location / {{
        proxy_pass http://127.0.0.1:8050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $http_host;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }}
}}
"""
            cfg_path = "/etc/nginx/sites-available/nornia_connect_hub"
            current_txt = ""
            if os.path.exists(cfg_path):
                with open(cfg_path, "r", encoding="utf-8") as f:
                    current_txt = f.read()
            if current_txt != nginx_conf:
                with open(cfg_path, "w", encoding="utf-8") as f:
                    f.write(nginx_conf)
                await asyncio.to_thread(
                    subprocess.run,
                    ["systemctl", "reload", "nginx"],
                    capture_output=True,
                    timeout=5.0,
                    check=False,
                )

            async def _reload_nginx_reliable(reason: str = "") -> None:
                test_res = await asyncio.to_thread(
                    subprocess.run,
                    ["nginx", "-t"],
                    capture_output=True,
                    text=True,
                    timeout=10.0,
                    check=False,
                )
                if test_res.returncode != 0:
                    print(f"[Nornia Connect Hub] nginx -t hatası ({reason}): {(test_res.stderr or test_res.stdout or '')[-400:]}")
                    return
                rel_res = await asyncio.to_thread(
                    subprocess.run,
                    ["systemctl", "reload", "nginx"],
                    capture_output=True,
                    text=True,
                    timeout=15.0,
                    check=False,
                )
                if rel_res.returncode != 0:
                    fb_res = await asyncio.to_thread(
                        subprocess.run,
                        ["nginx", "-s", "reload"],
                        capture_output=True,
                        text=True,
                        timeout=15.0,
                        check=False,
                    )
                    if fb_res.returncode != 0:
                        print(
                            f"[Nornia Connect Hub] Nginx reload başarısız ({reason}): "
                            f"systemctl={(rel_res.stderr or '').strip()} | nginx-s={(fb_res.stderr or '').strip()}"
                        )
                    else:
                        print(f"[Nornia Connect Hub] Nginx reload (fallback) tamamlandı: {reason}")
                else:
                    print(f"[Nornia Connect Hub] Nginx reload tamamlandı: {reason}")

            # Check if new_subdomain needs to be added to Let's Encrypt certificate
            sub_clean = re.sub(r"[^a-z0-9-_]", "", str(new_subdomain or "").strip().lower())
            if sub_clean and has_le_cert:
                fqdn = f"{sub_clean}.nornia.com.tr"
                chk_proc = await asyncio.to_thread(
                    subprocess.run,
                    ["openssl", "x509", "-in", ssl_cert, "-noout", "-text"],
                    capture_output=True,
                    text=True,
                    timeout=4.0,
                    check=False,
                )
                cert_text = chk_proc.stdout or ""
                if "DNS:*.nornia.com.tr" not in cert_text and f"DNS:{fqdn}" not in cert_text:
                    # Preserve ONLY SAN domains already validated in this cert + the new subdomain.
                    # Put Nornia core domains FIRST so Certbot sets CN=connect.nornia.com.tr instead of an alphabetical tenant name.
                    existing_sans = re.findall(r"DNS:([a-zA-Z0-9._-]+)", cert_text)
                    domains = ["connect.nornia.com.tr", "panel.nornia.com.tr"]
                    for d_ex in existing_sans:
                        d_low = d_ex.strip().lower()
                        if d_low and not d_low.startswith("*.") and d_low not in domains:
                            domains.append(d_low)
                    if fqdn and fqdn not in domains:
                        domains.append(fqdn)

                    cmd = [
                        "certbot",
                        "certonly",
                        "--webroot",
                        "-w",
                        "/var/www/html",
                        "--non-interactive",
                        "--agree-tos",
                        "--expand",
                        "--cert-name",
                        cert_name,
                        "--deploy-hook",
                        "systemctl reload nginx || nginx -s reload",
                    ]
                    for d in domains:
                        cmd.extend(["-d", d])

                    print(f"[Nornia Connect Hub] Yeni alt alan adı için SSL sertifikası genişletiliyor: {fqdn} (cert={cert_name}, domains={len(domains)})")
                    cb_res = await asyncio.to_thread(
                        subprocess.run,
                        cmd,
                        capture_output=True,
                        text=True,
                        timeout=90.0,
                        check=False,
                    )
                    if cb_res.returncode != 0:
                        print(f"[Nornia Connect Hub] Certbot genişletme hatası (rc={cb_res.returncode}): {(cb_res.stderr or cb_res.stdout or '')[-500:]}")
                    else:
                        print(f"[Nornia Connect Hub] SSL sertifikası başarıyla genişletildi: {fqdn}")
                        await _reload_nginx_reliable(f"certbot expand {fqdn}")
                elif f"DNS:{fqdn}" in cert_text:
                    # Cert on disk already includes fqdn; ensure live Nginx actually loaded it (no stale in-memory cert)
                    live_chk = await asyncio.to_thread(
                        subprocess.run,
                        [
                            "bash",
                            "-c",
                            f"openssl s_client -connect 127.0.0.1:443 -servername {fqdn} </dev/null 2>/dev/null | openssl x509 -noout -ext subjectAltName 2>/dev/null",
                        ],
                        capture_output=True,
                        text=True,
                        timeout=6.0,
                        check=False,
                    )
                    live_san = live_chk.stdout or ""
                    if "DNS:*.nornia.com.tr" not in live_san and f"DNS:{fqdn}" not in live_san:
                        await _reload_nginx_reliable(f"sync live cert for {fqdn}")
        except Exception as exc:
            print(f"[Nornia Connect Hub] Nginx/SSL otomatik güncelleme uyarısı: {exc}")


async def bind_subdomain_to_hardware_db(
    subdomain: str,
    hardware_id: str,
    hostname: str = "",
    client_ip: str = "",
    version: str = "",
) -> Dict[str, Any]:
    """Verifies availability and permanently binds (locks) subdomain <-> hardware_id in Central License DB."""
    check = await check_subdomain_availability_db(subdomain, hardware_id)
    if not check.get("available"):
        return {"ok": False, "reason": check.get("message") or "Alt alan adı kullanımda."}

    sub = check["subdomain"]
    hw = str(hardware_id or "").strip().upper()
    if not hw or hw == "HW-UNKNOWN":
        return {"ok": True, "subdomain": sub, "locked": False}

    async with AsyncSessionLocal() as db:
        # Find all existing client rows for this hardware_id (multi-tenant host) or unbound tenant_code
        res = await db.execute(
            select(ClientServer).where(
                or_(
                    func.upper(ClientServer.hardware_id) == hw,
                    func.lower(ClientServer.connect_subdomain) == sub,
                    func.lower(ClientServer.tenant_code) == sub,
                )
            )
        )
        clients = res.scalars().all()
        sys_sn = compute_system_serial_number(hw)

        central_ssh_enabled = True
        if not clients:
            t_sn = generate_tenant_serial_number(sub, 100)
            exp_date = "2027-12-31"
            gen_key = generate_signed_license_key(sub, exp_date, hw)
            client = ClientServer(
                company_name=f"Nornia Santral ({hostname or sub})",
                tenant_code=sub,
                tenant_serial_number=t_sn,
                system_serial_number=sys_sn,
                hardware_id=hw,
                connect_subdomain=sub,
                remote_ssh_enabled=True,
                domain_name=f"{sub}.nornia.com.tr",
                ip_address=client_ip,
                status="active",
                current_license_key=gen_key,
                license_expires_at=exp_date,
                software_version=version or None,
                last_heartbeat_at=datetime.datetime.utcnow(),
            )
            db.add(client)
        else:
            for client in clients:
                if client.remote_ssh_enabled is not None:
                    central_ssh_enabled = bool(client.remote_ssh_enabled)
                else:
                    client.remote_ssh_enabled = True
                client.hardware_id = hw
                client.system_serial_number = sys_sn
                client.connect_subdomain = sub
                client.domain_name = f"{sub}.nornia.com.tr"
                if client_ip:
                    client.ip_address = client_ip
                if version:
                    client.software_version = version
                client.last_heartbeat_at = datetime.datetime.utcnow()

        await db.commit()

    asyncio.create_task(ensure_subdomain_ssl_and_nginx(sub))
    return {"ok": True, "subdomain": sub, "locked": True, "remote_ssh_enabled": central_ssh_enabled}


async def notify_and_unbind_pbx_tunnel(hardware_id: Optional[str] = None, subdomain: Optional[str] = None):
    """Notifies a connected PBX that its registration/subdomain lock was removed on Central License Server."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.pop(subdomain.strip().lower(), None)
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.pop(hardware_id.strip().upper(), None)

    if sess:
        ACTIVE_TUNNELS_BY_SUBDOMAIN.pop(sess.subdomain, None)
        ACTIVE_TUNNELS_BY_HWID.pop(sess.hardware_id, None)
        try:
            await sess.send_json({
                "type": "RAS_UNBOUND",
                "message": "Merkez Lisans Sunucusu üzerinden santral kaydı / alt alan adı kilidi kaldırıldı. Yeni bir alt alan adı tanımlayabilirsiniz.",
            })
            await sess.websocket.close(code=1000)
        except Exception:
            pass


async def notify_pbx_license_sync(hardware_id: Optional[str] = None, subdomain: Optional[str] = None) -> bool:
    """Pushes an instant RAS_LICENSE_SYNC event to the connected PBX over the tunnel so new module entitlements & quotas apply immediately."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(subdomain.strip().lower())
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.get(hardware_id.strip().upper())

    if sess:
        try:
            await sess.send_json({"type": "RAS_LICENSE_SYNC", "ts": time.time()})
            return True
        except Exception:
            pass
    return False


async def trigger_pbx_ota_update(
    hardware_id: Optional[str] = None,
    subdomain: Optional[str] = None,
    triggered_by: str = "admin",
    target_version: str = "",
    target_commit: str = "",
    mode: str = "now",
    hub_url: str = "",
) -> bool:
    """Sends a RAS_OTA_UPDATE command over the active Nornia Connect tunnel to remotely pull, build, and restart the PBX."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(subdomain.strip().lower())
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.get(hardware_id.strip().upper())

    if sess:
        try:
            await sess.send_json({
                "type": "RAS_OTA_UPDATE",
                "triggered_by": triggered_by,
                "target_version": str(target_version or "").strip(),
                "target_commit": str(target_commit or "").strip(),
                "mode": str(mode or "now").strip(),
                "hub_url": str(hub_url or "").strip(),
                "ts": time.time(),
            })
            return True
        except Exception:
            pass
    return False


async def trigger_pbx_license_sync(hardware_id: Optional[str] = None, subdomain: Optional[str] = None) -> bool:
    """Sends a RAS_LICENSE_SYNC command over the active Nornia Connect tunnel so the PBX pulls new license & quotas immediately."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(subdomain.strip().lower())
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.get(hardware_id.strip().upper())

    if sess:
        try:
            await sess.send_json({
                "type": "RAS_LICENSE_SYNC",
                "ts": time.time(),
            })
            return True
        except Exception:
            pass
    return False


async def fetch_pbx_live_system_stats(hardware_id: Optional[str] = None, subdomain: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Queries /api/system/stats on the remote PBX through the active Nornia Connect WebSocket tunnel in real-time."""
    sess = None
    if subdomain and subdomain.strip().lower() in ACTIVE_TUNNELS_BY_SUBDOMAIN:
        sess = ACTIVE_TUNNELS_BY_SUBDOMAIN.get(subdomain.strip().lower())
    if not sess and hardware_id and hardware_id.strip().upper() in ACTIVE_TUNNELS_BY_HWID:
        sess = ACTIVE_TUNNELS_BY_HWID.get(hardware_id.strip().upper())

    if not sess:
        return None

    req_id = f"stat-{uuid.uuid4().hex[:10]}"
    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    sess.pending_http[req_id] = fut
    try:
        await sess.send_json({
            "type": "HTTP_REQ",
            "req_id": req_id,
            "method": "GET",
            "path": "/api/system/stats",
            "query": "",
            "headers": {"accept": "application/json"},
            "public_host": f"{sess.subdomain}.nornia.com.tr",
            "public_proto": "https",
            "body_b64": "",
        })
        res_msg = await asyncio.wait_for(fut, timeout=3.5)
        raw_bytes = base64.b64decode(res_msg.get("body_b64") or "")
        return json.loads(raw_bytes.decode("utf-8"))
    except Exception:
        sess.pending_http.pop(req_id, None)
        return None


@connect_hub_router.get("/api/v1/connect/check-subdomain")
async def check_subdomain_endpoint(subdomain: str, hardware_id: str = ""):
    return await check_subdomain_availability_db(subdomain=subdomain, hardware_id=hardware_id)


@connect_hub_router.websocket("/api/v1/ras/tunnel")
async def pbx_ras_tunnel_endpoint(websocket: WebSocket):
    await websocket.accept()
    subdomain = (websocket.query_params.get("subdomain") or websocket.headers.get("x-ras-subdomain") or "merkez").strip().lower()
    hw_id = (websocket.query_params.get("hardware_id") or websocket.headers.get("x-hardware-id") or "HW-UNKNOWN").strip().upper()

    session = ConnectedPBXSession(websocket=websocket, subdomain=subdomain, hardware_id=hw_id)
    xff = websocket.headers.get("x-forwarded-for") or websocket.headers.get("x-real-ip")
    session.client_ip = xff.split(",")[0].strip() if xff else (websocket.client.host if websocket.client else "unknown")

    # Initial check before registering tunnel
    pre_check = await check_subdomain_availability_db(subdomain, hw_id)
    if not pre_check.get("available"):
        await session.send_json({
            "type": "RAS_REJECTED",
            "reason": pre_check.get("message") or f"'{subdomain}' alt alan adı başka bir santral tarafından kullanılmaktadır.",
            "locked_subdomain": pre_check.get("locked_subdomain"),
        })
        await websocket.close(code=1008)
        return

    ACTIVE_TUNNELS_BY_SUBDOMAIN[session.subdomain] = session
    ACTIVE_TUNNELS_BY_HWID[session.hardware_id] = session
    print(f"[Nornia Connect Hub] Santral tüneli bağlandı: subdomain={session.subdomain}, hw={session.hardware_id}, ip={session.client_ip}")

    try:
        while True:
            raw_msg = await websocket.receive_text()
            session.last_seen_at = time.time()
            session.bytes_rx += len(raw_msg)
            try:
                msg = json.loads(raw_msg)
            except Exception:
                continue

            mtype = msg.get("type")
            if mtype == "RAS_REGISTER":
                session.hostname = str(msg.get("hostname") or "")
                session.version = str(msg.get("version") or "")
                session.local_ips = msg.get("local_ips") or []
                req_sub = str(msg.get("subdomain") or session.subdomain).strip().lower()
                req_hw = str(msg.get("hardware_id") or session.hardware_id).strip().upper()

                bind_res = await bind_subdomain_to_hardware_db(
                    subdomain=req_sub,
                    hardware_id=req_hw,
                    hostname=session.hostname,
                    client_ip=session.client_ip,
                    version=session.version,
                )
                if not bind_res.get("ok"):
                    await session.send_json({
                        "type": "RAS_REJECTED",
                        "reason": bind_res.get("reason") or "Alt alan adı çakışması nedeniyle bağlantı reddedildi.",
                    })
                    await websocket.close(code=1008)
                    return

                if req_sub != session.subdomain:
                    ACTIVE_TUNNELS_BY_SUBDOMAIN.pop(session.subdomain, None)
                    session.subdomain = req_sub
                    ACTIVE_TUNNELS_BY_SUBDOMAIN[session.subdomain] = session
                session.hardware_id = req_hw
                ACTIVE_TUNNELS_BY_HWID[session.hardware_id] = session
                session.remote_ssh_enabled = bool(bind_res.get("remote_ssh_enabled", True))

                # Auto-provision WireGuard + Kamailio SIP/RTP Edge if PBX sent its WG public key
                sip_edge_cfg = {"enabled": False}
                req_wg_pubkey = str(msg.get("wg_public_key") or "").strip()
                if req_wg_pubkey:
                    try:
                        from license_center.backend.database import AsyncSessionLocal as _EdgeSess
                        from license_center.backend.sip_edge_manager import provision_pbx_sip_edge
                        async with _EdgeSess() as edge_db:
                            sip_edge_cfg = await provision_pbx_sip_edge(
                                edge_db,
                                subdomain=session.subdomain,
                                hardware_id=session.hardware_id,
                                wg_public_key=req_wg_pubkey,
                            )
                    except Exception as ex_edge:
                        print(f"[Nornia SIP Edge Provision Warning]: {ex_edge}")

                if sip_edge_cfg.get("pbx_tunnel_ip"):
                    session.wg_tunnel_ip = str(sip_edge_cfg.get("pbx_tunnel_ip")).strip()

                req_trunk_dids = msg.get("tunnel_trunk_dids") or []
                if isinstance(req_trunk_dids, list) and session.wg_tunnel_ip:
                    try:
                        from license_center.backend.sip_edge_manager import sync_kamailio_did_routes_for_pbx_sync
                        await asyncio.to_thread(
                            sync_kamailio_did_routes_for_pbx_sync,
                            session.wg_tunnel_ip,
                            req_trunk_dids,
                        )
                    except Exception as ex_did_sync:
                        print(f"[Nornia SIP Edge DID Route Sync Warning]: {ex_did_sync}")

                req_reg_macs = msg.get("registered_macs")
                req_reg_susers = msg.get("registered_sip_users")
                if isinstance(req_reg_macs, list) or isinstance(req_reg_susers, list):
                    await asyncio.to_thread(
                        update_pbx_provision_directory_sync,
                        session.subdomain,
                        session.wg_tunnel_ip,
                        req_reg_macs if isinstance(req_reg_macs, list) else None,
                        req_reg_susers if isinstance(req_reg_susers, list) else None,
                    )

                edge_ssl_snap = await asyncio.to_thread(_get_hub_edge_ssl_snapshot, session.subdomain)
                await session.send_json({
                    "type": "RAS_WELCOME",
                    "subdomain": session.subdomain,
                    "status": "connected",
                    "subdomain_locked": True,
                    "remote_ssh_enabled": session.remote_ssh_enabled,
                    "public_ras_url": f"https://{session.subdomain}.nornia.com.tr",
                    "wss_sip_url": f"wss://{session.subdomain}.nornia.com.tr/ras-sip-ws",
                    "sip_edge": sip_edge_cfg,
                    "edge_ssl": edge_ssl_snap,
                })

            elif mtype == "PING":
                # Record live client-reported tunnel & internet jitter/RTT metrics
                try:
                    if msg.get("rtt_ms") is not None:
                        session.rtt_ms = round(float(msg.get("rtt_ms")), 1)
                    if msg.get("jitter_ms") is not None:
                        session.jitter_ms = round(float(msg.get("jitter_ms")), 2)
                    if msg.get("packet_loss_pct") is not None:
                        session.packet_loss_pct = round(float(msg.get("packet_loss_pct")), 1)
                    if msg.get("mos_estimate") is not None:
                        session.mos_estimate = round(float(msg.get("mos_estimate")), 2)
                    if msg.get("internet_rtt_ms") is not None:
                        session.internet_rtt_ms = round(float(msg.get("internet_rtt_ms")), 1)
                    if msg.get("internet_jitter_ms") is not None:
                        session.internet_jitter_ms = round(float(msg.get("internet_jitter_ms")), 2)
                except Exception:
                    pass
                ping_macs = msg.get("registered_macs")
                ping_susers = msg.get("registered_sip_users")
                if isinstance(ping_macs, list) or isinstance(ping_susers, list):
                    await asyncio.to_thread(
                        update_pbx_provision_directory_sync,
                        session.subdomain,
                        session.wg_tunnel_ip,
                        ping_macs if isinstance(ping_macs, list) else None,
                        ping_susers if isinstance(ping_susers, list) else None,
                    )
                edge_ssl_snap = _get_hub_edge_ssl_snapshot(session.subdomain)
                await session.send_json({
                    "type": "PONG",
                    "ts": msg.get("ts"),
                    "remote_ssh_enabled": session.remote_ssh_enabled,
                    "edge_ssl": edge_ssl_snap,
                })

            elif mtype == "HTTP_RES":
                req_id = str(msg.get("req_id") or "")
                fut = session.pending_http.pop(req_id, None)
                if fut and not fut.done():
                    fut.set_result(msg)

            elif mtype == "WS_OPEN_ACK":
                stream_id = str(msg.get("stream_id") or "")
                w_fut = session.ws_open_waiters.pop(stream_id, None)
                if w_fut and not w_fut.done():
                    w_fut.set_result(bool(msg.get("ok", True)))

            elif mtype == "WS_DATA":
                stream_id = str(msg.get("stream_id") or "")
                ext_ws = session.ws_streams.get(stream_id)
                if ext_ws and ext_ws.client_state == WebSocketState.CONNECTED:
                    try:
                        if msg.get("is_binary"):
                            raw_b = base64.b64decode(msg.get("data") or "")
                            await ext_ws.send_bytes(raw_b)
                            s_meta = session.ws_stream_meta.get(stream_id)
                            if s_meta and s_meta.get("is_sip") and raw_b:
                                try:
                                    from license_center.backend.hub_sip_logger import hub_sip_logger
                                    hub_sip_logger.ingest_wss_frame(
                                        subdomain=session.subdomain,
                                        raw_text=raw_b.decode("utf-8", errors="ignore"),
                                        direction="pbx_to_client",
                                        client_ip=s_meta.get("client_ip") or "",
                                        pbx_ip=session.wg_tunnel_ip or session.client_ip or "10.200.0.2",
                                        stream_id=stream_id,
                                    )
                                except Exception:
                                    pass
                        else:
                            txt_d = str(msg.get("data") or "")
                            await ext_ws.send_text(txt_d)
                            s_meta = session.ws_stream_meta.get(stream_id)
                            if s_meta and s_meta.get("is_sip") and txt_d:
                                try:
                                    from license_center.backend.hub_sip_logger import hub_sip_logger
                                    hub_sip_logger.ingest_wss_frame(
                                        subdomain=session.subdomain,
                                        raw_text=txt_d,
                                        direction="pbx_to_client",
                                        client_ip=s_meta.get("client_ip") or "",
                                        pbx_ip=session.wg_tunnel_ip or session.client_ip or "10.200.0.2",
                                        stream_id=stream_id,
                                    )
                                except Exception:
                                    pass
                    except Exception:
                        pass

            elif mtype == "WS_CLOSE":
                stream_id = str(msg.get("stream_id") or "")
                w_fut = session.ws_open_waiters.pop(stream_id, None)
                if w_fut and not w_fut.done():
                    w_fut.set_result(False)
                session.ws_stream_meta.pop(stream_id, None)
                ext_ws = session.ws_streams.pop(stream_id, None)
                if ext_ws:
                    try:
                        await ext_ws.close()
                    except Exception:
                        pass

            elif mtype in ("TCP_OPEN_ACK", "TCP_DATA", "TCP_CLOSE"):
                stream_id = str(msg.get("stream_id") or "")
                if mtype == "TCP_OPEN_ACK":
                    t_fut = session.tcp_open_waiters.pop(stream_id, None)
                    if t_fut and not t_fut.done():
                        t_fut.set_result(bool(msg.get("ok", True)))
                elif mtype == "TCP_DATA":
                    raw_writer = session.tcp_raw_writers.get(stream_id)
                    if raw_writer:
                        try:
                            raw_bytes = base64.b64decode(msg.get("data_b64") or "")
                            if raw_bytes:
                                raw_writer.write(raw_bytes)
                                await raw_writer.drain()
                        except Exception:
                            pass
                elif mtype == "TCP_CLOSE":
                    t_fut = session.tcp_open_waiters.pop(stream_id, None)
                    if t_fut and not t_fut.done():
                        t_fut.set_result(False)
                    raw_writer = session.tcp_raw_writers.pop(stream_id, None)
                    if raw_writer:
                        try:
                            raw_writer.close()
                        except Exception:
                            pass

                ssh_ws = session.tcp_streams.get(stream_id)
                if ssh_ws and ssh_ws.client_state == WebSocketState.CONNECTED:
                    try:
                        await ssh_ws.send_text(json.dumps(msg))
                    except Exception:
                        pass
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        print(f"[Nornia Connect Hub] Tünel hatası ({session.subdomain}): {exc}")
    finally:
        if ACTIVE_TUNNELS_BY_SUBDOMAIN.get(session.subdomain) is session:
            ACTIVE_TUNNELS_BY_SUBDOMAIN.pop(session.subdomain, None)
        if ACTIVE_TUNNELS_BY_HWID.get(session.hardware_id) is session:
            ACTIVE_TUNNELS_BY_HWID.pop(session.hardware_id, None)
        for fut in session.pending_http.values():
            if not fut.done():
                fut.cancel()
        print(f"[Nornia Connect Hub] Santral tüneli kapandı: subdomain={session.subdomain}")


@connect_hub_router.websocket("/ras-sip-ws")
@connect_hub_router.websocket("/ws")
async def relay_client_websocket_to_pbx(websocket: WebSocket):
    """Relays browser/mobile/desktop SIP WebRTC (/ras-sip-ws) or Event (/ws) WebSockets through the Nornia Connect tunnel."""
    path = websocket.scope.get("path") or "/ws"
    is_sip = path.startswith("/ras-sip-ws")
    req_sub = websocket.query_params.get("connect_target")
    cookie_sub = websocket.cookies.get("nornia_connect_target")
    host_hdr = websocket.headers.get("x-forwarded-host") or websocket.headers.get("host") or ""

    session = resolve_target_pbx_session(subdomain=req_sub, host_header=host_hdr, cookie_target=cookie_sub)
    if not session:
        await websocket.close(code=1013)
        return

    if is_sip:
        await websocket.accept(subprotocol="sip")
    else:
        await websocket.accept()

    stream_id = f"ws-{uuid.uuid4().hex[:12]}"
    ext_client_ip = (
        websocket.headers.get("x-real-ip")
        or (websocket.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (websocket.client.host if websocket.client else "")
        or "0.0.0.0"
    )
    session.ws_streams[stream_id] = websocket
    session.ws_stream_meta[stream_id] = {"is_sip": is_sip, "client_ip": ext_client_ip}
    loop = asyncio.get_running_loop()
    ack_fut = loop.create_future()
    session.ws_open_waiters[stream_id] = ack_fut

    try:
        await session.send_json({
            "type": "WS_OPEN",
            "stream_id": stream_id,
            "path": path,
            "target": "sip" if is_sip else "events",
            "subprotocol": "sip" if is_sip else "",
        })
        try:
            ok = await asyncio.wait_for(ack_fut, timeout=8.0)
            if not ok:
                await websocket.close(code=1011)
                return
        except asyncio.TimeoutError:
            await websocket.close(code=1011)
            return

        while True:
            msg = await websocket.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            if "bytes" in msg and msg["bytes"] is not None:
                if is_sip and msg["bytes"]:
                    try:
                        from license_center.backend.hub_sip_logger import hub_sip_logger
                        hub_sip_logger.ingest_wss_frame(
                            subdomain=session.subdomain,
                            raw_text=msg["bytes"].decode("utf-8", errors="ignore"),
                            direction="client_to_pbx",
                            client_ip=ext_client_ip,
                            pbx_ip=session.wg_tunnel_ip or session.client_ip or "10.200.0.2",
                            stream_id=stream_id,
                        )
                    except Exception:
                        pass
                await session.send_json({
                    "type": "WS_DATA",
                    "stream_id": stream_id,
                    "is_binary": True,
                    "data": base64.b64encode(msg["bytes"]).decode("ascii"),
                })
            elif "text" in msg and msg["text"] is not None:
                if is_sip and msg["text"]:
                    try:
                        from license_center.backend.hub_sip_logger import hub_sip_logger
                        hub_sip_logger.ingest_wss_frame(
                            subdomain=session.subdomain,
                            raw_text=msg["text"],
                            direction="client_to_pbx",
                            client_ip=ext_client_ip,
                            pbx_ip=session.wg_tunnel_ip or session.client_ip or "10.200.0.2",
                            stream_id=stream_id,
                        )
                    except Exception:
                        pass
                await session.send_json({
                    "type": "WS_DATA",
                    "stream_id": stream_id,
                    "is_binary": False,
                    "data": msg["text"],
                })
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        session.ws_streams.pop(stream_id, None)
        session.ws_stream_meta.pop(stream_id, None)
        session.ws_open_waiters.pop(stream_id, None)
        try:
            await session.send_json({"type": "WS_CLOSE", "stream_id": stream_id})
        except Exception:
            pass


@connect_hub_router.get("/ssh/{subdomain}")
@connect_hub_router.get("/api/v1/connect/ssh-proxy/{subdomain}")
async def get_zero_port_ssh_proxy_script(subdomain: str):
    """
    Returns a pure Python stdlib WebSocket-to-stdio SSH ProxyCommand script (with strict TLS verification)
    that tunnels native OpenSSH over Port 443 (WSS) through Nornia Connect Hub.
    Recommended Usage (Zero-RCE):
      ssh -o ProxyCommand="websocat -b wss://connect.nornia.com.tr/api/v1/connect/tcp-relay/<sub >/22" aida@<sub>.nornia.com.tr
    Or download once, verify SHA-256 header (X-Script-SHA256), and run locally.
    """
    sub = re.sub(r"[^a-z0-9-_]", "", str(subdomain or "app").strip().lower()) or "app"
    script = f"""import base64, json, os, select, socket, ssl, struct, sys

HOST = "connect.nornia.com.tr"
PORT = 443
PATH = "/api/v1/connect/tcp-relay/{sub}/22"

ctx = ssl.create_default_context()
raw_sock = socket.create_connection((HOST, PORT), timeout=10)
sock = ctx.wrap_socket(raw_sock, server_hostname=HOST)

req = (
    f"GET {{PATH}} HTTP/1.1\\r\\n"
    f"Host: {{HOST}}\\r\\n"
    "Upgrade: websocket\\r\\n"
    "Connection: Upgrade\\r\\n"
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\\r\\n"
    "Sec-WebSocket-Version: 13\\r\\n\\r\\n"
)
sock.sendall(req.encode("ascii"))

buf = b""
while b"\\r\\n\\r\\n" not in buf:
    chunk = sock.recv(4096)
    if not chunk:
        sys.exit(1)
    buf += chunk

hdr_end = buf.index(b"\\r\\n\\r\\n") + 4
if b" 101 " not in buf[:hdr_end].split(b"\\r\\n")[0]:
    sys.stderr.write("Nornia Connect SSH Tuneli Aktif Degil (503).\\n")
    sys.exit(1)
leftover = buf[hdr_end:]

def recv_exact(n):
    global leftover
    while len(leftover) < n:
        c = sock.recv(16384)
        if not c:
            sys.exit(0)
        leftover += c
    res, leftover = leftover[:n], leftover[n:]
    return res

def send_ws_text(txt_bytes):
    L = len(txt_bytes)
    if L < 126:
        hdr = bytes([0x81, 0x80 | L]) + b"\\x00\\x00\\x00\\x00"
    elif L < 65536:
        hdr = bytes([0x81, 0x80 | 126]) + struct.pack("!H", L) + b"\\x00\\x00\\x00\\x00"
    else:
        hdr = bytes([0x81, 0x80 | 127]) + struct.pack("!Q", L) + b"\\x00\\x00\\x00\\x00"
    sock.sendall(hdr + txt_bytes)

stdin_fd = sys.stdin.fileno()
stdout_fd = sys.stdout.fileno()

while True:
    if leftover:
        rlist = [sock]
    else:
        rlist, _, _ = select.select([stdin_fd, sock], [], [], 30.0)
    if stdin_fd in rlist:
        data = os.read(stdin_fd, 16384)
        if not data:
            break
        payload = json.dumps({{"type": "TCP_DATA", "data_b64": base64.b64encode(data).decode("ascii")}}).encode("utf-8")
        send_ws_text(payload)
    if sock in rlist or leftover:
        b0, b1 = recv_exact(2)
        opcode = b0 & 0x0F
        masked = b1 & 0x80
        length = b1 & 0x7F
        if length == 126:
            length = struct.unpack("!H", recv_exact(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", recv_exact(8))[0]
        mask_key = recv_exact(4) if masked else None
        raw_payload = recv_exact(length)
        if mask_key:
            raw_payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(raw_payload))
        if opcode == 0x8:
            break
        elif opcode == 0x9:
            sock.sendall(bytes([0x8A, 0x80]) + b"\\x00\\x00\\x00\\x00")
        elif opcode == 0x1:
            try:
                m = json.loads(raw_payload.decode("utf-8"))
                if m.get("type") == "TCP_DATA" and m.get("data_b64"):
                    os.write(stdout_fd, base64.b64decode(m["data_b64"]))
                elif m.get("type") == "TCP_CLOSE":
                    break
            except Exception:
                pass
"""
    return Response(content=script, media_type="text/plain")


@connect_hub_router.websocket("/api/v1/connect/tcp-relay/{subdomain}/{port}")
async def relay_tcp_stream_to_pbx(websocket: WebSocket, subdomain: str, port: int):
    """Relays TCP streams (e.g. port 22 SSH) over WebSocket for remote technical support."""
    session = resolve_target_pbx_session(subdomain=subdomain)
    if not session:
        await websocket.close(code=1013)
        return
    await websocket.accept()
    stream_id = f"tcp-{uuid.uuid4().hex[:12]}"
    session.tcp_streams[stream_id] = websocket
    try:
        await session.send_json({
            "type": "TCP_OPEN",
            "stream_id": stream_id,
            "port": int(port),
        })
        while True:
            raw = await websocket.receive_text()
            data = json.loads(raw)
            if data.get("type") == "TCP_DATA":
                await session.send_json({
                    "type": "TCP_DATA",
                    "stream_id": stream_id,
                    "data_b64": data.get("data_b64") or "",
                })
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        session.tcp_streams.pop(stream_id, None)
        try:
            await session.send_json({"type": "TCP_CLOSE", "stream_id": stream_id})
        except Exception:
            pass


@connect_hub_router.api_route("/api/v1/connect/pbx-terminal/{subdomain}/{action}", methods=["GET", "POST"])
async def proxy_pbx_web_terminal_over_tunnel(request: Request, subdomain: str, action: str):
    """Forwards zero-port Web SSH Terminal HTTP requests from Central License Panel directly through the Nornia Connect tunnel to the PBX."""
    session = resolve_target_pbx_session(subdomain=subdomain)
    if not session:
        return Response(
            content=json.dumps({
                "status": "error",
                "detail": f"'{subdomain}.nornia.com.tr' için aktif Nornia Connect tüneli bulunamadı.",
            }),
            status_code=503,
            media_type="application/json",
        )
    if not session.remote_ssh_enabled:
        return Response(
            content=json.dumps({
                "status": "error",
                "detail": "Merkez Lisans Sunucusu tarafından bu santralin SSH erişimi kapatılmıştır. Önce kart üzerindeki SSH şalterini açınız.",
            }),
            status_code=403,
            media_type="application/json",
        )
    return await forward_http_request_to_pbx(request, f"connect/{subdomain}/api/settings/ras/web-ssh/{action}")


@connect_hub_router.websocket("/api/v1/connect/web-ssh/{subdomain}")
async def web_ssh_interactive_terminal(websocket: WebSocket, subdomain: str):
    """
    Zero-Port Browser-based interactive SSH terminal over Nornia Connect tunnel.
    Uses a temporary in-memory loopback socket (127.0.0.1:0) closed immediately when the session ends.
    """
    import pty
    import signal
    from license_center.backend.main import verify_master_session_token

    ws_token = websocket.query_params.get("token") or ""
    auth_hdr = str(websocket.headers.get("authorization") or "").strip()
    if not ws_token and auth_hdr.lower().startswith("bearer "):
        ws_token = auth_hdr[7:].strip()
    if not verify_master_session_token(ws_token):
        await websocket.close(code=4401, reason="Unauthorized")
        return

    await websocket.accept()
    session = resolve_target_pbx_session(subdomain=subdomain)
    if not session:
        await websocket.send_text(
            json.dumps({
                "type": "output",
                "data": f"\r\n❌ HATA: '{subdomain}.nornia.com.tr' için aktif Nornia Connect tüneli bulunamadı.\r\n",
            })
        )
        await websocket.close()
        return

    if not session.remote_ssh_enabled:
        await websocket.send_text(
            json.dumps({
                "type": "output",
                "data": "\r\n❌ HATA: Merkez Lisans Sunucusu tarafından bu santralin SSH erişimi kapatılmıştır.\r\n",
            })
        )
        await websocket.close()
        return

    ssh_user = re.sub(r"[^a-zA-Z0-9._-]", "", websocket.query_params.get("user") or "aida") or "aida"

    async def _handle_ephemeral_ssh_loopback(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        stream_id = f"tcp-{uuid.uuid4().hex[:12]}"
        loop = asyncio.get_running_loop()
        ack_fut = loop.create_future()
        session.tcp_raw_writers[stream_id] = writer
        session.tcp_open_waiters[stream_id] = ack_fut
        try:
            await session.send_json({"type": "TCP_OPEN", "stream_id": stream_id, "port": 22})
            ok = await asyncio.wait_for(ack_fut, timeout=8.0)
            if not ok:
                return
            while True:
                chunk = await reader.read(16384)
                if not chunk:
                    break
                await session.send_json({
                    "type": "TCP_DATA",
                    "stream_id": stream_id,
                    "data_b64": base64.b64encode(chunk).decode("ascii"),
                })
        except Exception:
            pass
        finally:
            session.tcp_raw_writers.pop(stream_id, None)
            session.tcp_open_waiters.pop(stream_id, None)
            try:
                await session.send_json({"type": "TCP_CLOSE", "stream_id": stream_id})
            except Exception:
                pass
            try:
                writer.close()
            except Exception:
                pass

    ephemeral_srv = await asyncio.start_server(_handle_ephemeral_ssh_loopback, host="127.0.0.1", port=0)
    ephemeral_port = ephemeral_srv.sockets[0].getsockname()[1]

    await websocket.send_text(
        json.dumps({
            "type": "output",
            "data": f"🔒 Nornia Connect Sıfır-Port Web SSH Tüneli ({session.subdomain}.nornia.com.tr | HW: {session.hardware_id})\r\n"
                    f"⚡ HTTPS/WSS Tüneli ➔ Santral Yerel SSH ({ssh_user}@{session.hostname or session.subdomain})\r\n"
                    f"--------------------------------------------------------------------------------\r\n",
        })
    )

    master_fd, slave_fd = pty.openpty()
    proc = None
    stop_flag = False

    try:
        env = dict(os.environ)
        env["TERM"] = "xterm-256color"
        proc = subprocess.Popen(
            [
                "ssh",
                "-tt",
                "-o", "StrictHostKeyChecking=no",
                "-o", "UserKnownHostsFile=/dev/null",
                "-o", "LogLevel=ERROR",
                "-o", "ConnectTimeout=10",
                "-p", str(ephemeral_port),
                f"{ssh_user}@127.0.0.1",
            ],
            stdin=slave_fd,
            stdout=slave_fd,
            stderr=slave_fd,
            close_fds=True,
            env=env,
            preexec_fn=os.setsid,
        )
        os.close(slave_fd)
        slave_fd = -1

        async def _read_pty_loop():
            nonlocal stop_flag
            while not stop_flag:
                try:
                    data = await asyncio.to_thread(os.read, master_fd, 4096)
                    if not data:
                        break
                    text = data.decode("utf-8", errors="replace")
                    await websocket.send_text(json.dumps({"type": "output", "data": text}))
                except OSError:
                    break
                except Exception:
                    break
            stop_flag = True
            try:
                await websocket.send_text(json.dumps({"type": "output", "data": "\r\n[SSH Oturumu Sonlandı]\r\n"}))
                await websocket.close()
            except Exception:
                pass

        reader_task = asyncio.create_task(_read_pty_loop())

        while not stop_flag:
            raw_msg = await websocket.receive_text()
            try:
                m = json.loads(raw_msg)
            except Exception:
                m = {"type": "input", "data": raw_msg}

            if m.get("type") == "input":
                inp = str(m.get("data") or "")
                if inp:
                    await asyncio.to_thread(os.write, master_fd, inp.encode("utf-8"))
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        stop_flag = True
        try:
            ephemeral_srv.close()
        except Exception:
            pass
        if slave_fd >= 0:
            try:
                os.close(slave_fd)
            except Exception:
                pass
        if proc and proc.poll() is None:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            except Exception:
                try:
                    proc.terminate()
                except Exception:
                    pass
        try:
            os.close(master_fd)
        except Exception:
            pass


async def forward_http_request_to_pbx(request: Request, full_path: str) -> Response:
    """Forwards an incoming HTTP request through the Nornia Connect tunnel to the target PBX."""
    req_sub = request.query_params.get("connect_target")
    cookie_sub = request.cookies.get("nornia_connect_target")
    host_hdr = request.headers.get("x-forwarded-host") or request.headers.get("host") or ""
    host_sub = extract_customer_subdomain_from_host(host_hdr)

    # Support explicit /connect/<subdomain>/... prefix
    clean_path = f"/{full_path.lstrip('/')}"
    if clean_path.startswith("/connect/"):
        parts = clean_path.split("/", 3)
        if len(parts) >= 3 and parts[2]:
            req_sub = parts[2]
            clean_path = f"/{parts[3]}" if len(parts) >= 4 else "/"

    # Explicit /connect/<sub> (used by Central Panel Web SSH proxy) takes precedence over panel host;
    # otherwise customer FQDN Host (home.nornia.com.tr vs app.nornia.com.tr) is strictly authoritative.
    effective_host_hdr = "" if (req_sub and full_path.lstrip("/").startswith("connect/")) else host_hdr
    session = resolve_target_pbx_session(subdomain=req_sub, host_header=effective_host_hdr, cookie_target=cookie_sub)
    if not session:
        raw_target_label = f"{host_sub}.nornia.com.tr" if host_sub else (f"{req_sub}.nornia.com.tr" if req_sub else (host_hdr.split(":")[0] or "Nornia Connect"))
        target_label = _html.escape(str(raw_target_label))
        html_wait = f"""<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="dark light" />
  <title>{target_label} — Nornia Connect</title>
  <noscript><meta http-equiv="refresh" content="5" /></noscript>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1024 1024'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='12%25' y1='4%25' x2='88%25' y2='96%25'%3E%3Cstop offset='0%25' stop-color='%235D7791'/%3E%3Cstop offset='52%25' stop-color='%23445D76'/%3E%3Cstop offset='100%25' stop-color='%232D4257'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1024' height='1024' rx='228' fill='url(%23g)'/%3E%3Cpath d='M164 574C282 460 392 488 512 528C632 568 742 560 860 442' fill='none' stroke='%23C7D9E8' stroke-opacity='0.55' stroke-width='94' stroke-linecap='round'/%3E%3Cpath d='M164 520C276 332 396 326 512 508C628 690 748 692 860 510' fill='none' stroke='%23FFFFFF' stroke-opacity='0.94' stroke-width='104' stroke-linecap='round'/%3E%3C/svg%3E" />
  <style>
    :root {{
      --bg: #070b14;
      --bg-glow-1: rgba(16, 185, 129, 0.12);
      --bg-glow-2: rgba(99, 102, 241, 0.14);
      --bg-glow-3: rgba(14, 165, 233, 0.10);
      --grid-line: rgba(148, 163, 184, 0.045);
      --card-bg: rgba(15, 23, 42, 0.84);
      --card-border: rgba(148, 163, 184, 0.14);
      --subcard-bg: rgba(15, 23, 42, 0.65);
      --subcard-border: rgba(148, 163, 184, 0.12);
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --text-soft: #64748b;
      --code-bg: rgba(30, 41, 59, 0.9);
      --code-border: rgba(148, 163, 184, 0.22);
      --code-text: #e2e8f0;
      --accent: #10b981;
      --accent-hover: #059669;
      --accent-soft: rgba(16, 185, 129, 0.14);
      --accent-border: rgba(16, 185, 129, 0.30);
      --warn: #f59e0b;
      --warn-soft: rgba(245, 158, 11, 0.14);
      --warn-border: rgba(245, 158, 11, 0.32);
      --warn-text: #fbbf24;
      --shadow: 0 28px 70px -16px rgba(0, 0, 0, 0.65);
      --logo-ring: rgba(30, 41, 59, 0.95);
    }}
    html[data-theme="light"] {{
      --bg: #f1f5f9;
      --bg-glow-1: rgba(16, 185, 129, 0.12);
      --bg-glow-2: rgba(99, 102, 241, 0.10);
      --bg-glow-3: rgba(14, 165, 233, 0.10);
      --grid-line: rgba(15, 23, 42, 0.045);
      --card-bg: rgba(255, 255, 255, 0.92);
      --card-border: rgba(15, 23, 42, 0.09);
      --subcard-bg: rgba(248, 250, 252, 0.95);
      --subcard-border: rgba(15, 23, 42, 0.08);
      --text-main: #0f172a;
      --text-muted: #475569;
      --text-soft: #64748b;
      --code-bg: #f1f5f9;
      --code-border: rgba(15, 23, 42, 0.12);
      --code-text: #0f172a;
      --accent: #10b981;
      --accent-hover: #059669;
      --accent-soft: rgba(16, 185, 129, 0.12);
      --accent-border: rgba(16, 185, 129, 0.28);
      --warn: #d97706;
      --warn-soft: rgba(245, 158, 11, 0.12);
      --warn-border: rgba(245, 158, 11, 0.30);
      --warn-text: #b45309;
      --shadow: 0 24px 60px -16px rgba(15, 23, 42, 0.14);
      --logo-ring: rgba(226, 232, 240, 0.95);
    }}
    * {{ box-sizing: border-box; }}
    html, body {{
      margin: 0;
      min-height: 100%;
      background-color: var(--bg);
      color: var(--text-main);
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    body {{
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      position: relative;
      overflow-x: hidden;
      background-image:
        radial-gradient(640px circle at 18% 15%, var(--bg-glow-1), transparent 60%),
        radial-gradient(680px circle at 84% 22%, var(--bg-glow-2), transparent 60%),
        radial-gradient(560px circle at 52% 92%, var(--bg-glow-3), transparent 60%),
        linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
        linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
      background-size: auto, auto, auto, 42px 42px, 42px 42px;
    }}
    .shell {{
      width: 100%;
      max-width: 600px;
      position: relative;
      z-index: 1;
    }}
    .card {{
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 26px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      overflow: hidden;
    }}
    .top-bar {{
      height: 4px;
      width: 100%;
      background: linear-gradient(90deg, #16A34A 0%, #0284C7 28%, #7C3AED 58%, #DB2777 80%, #EA580C 100%);
      position: relative;
      overflow: hidden;
    }}
    .top-bar::after {{
      content: "";
      position: absolute;
      inset: 0;
      width: 45%;
      background: linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent);
      animation: shimmer 2.8s ease-in-out infinite;
    }}
    .body {{
      padding: 34px 32px 28px;
    }}
    .brand {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 26px;
    }}
    .brand-left {{
      display: flex;
      align-items: center;
      gap: 13px;
    }}
    .logo-wrap {{
      width: 48px;
      height: 48px;
      border-radius: 14px;
      overflow: hidden;
      flex-shrink: 0;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25), 0 0 0 3px var(--logo-ring);
    }}
    .logo-wrap svg {{
      width: 100%;
      height: 100%;
      display: block;
    }}
    .brand-name {{
      margin: 0;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: -0.02em;
      line-height: 1.05;
      background: linear-gradient(90deg, #16A34A 0%, #0284C7 30%, #7C3AED 62%, #DB2777 84%, #EA580C 100%);
      -webkit-background-clip: text;
      background-clip: text;
      -webkit-text-fill-color: transparent;
    }}
    .brand-sub {{
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--text-soft);
      margin-top: 3px;
    }}
    .status-pill {{
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 13px;
      border-radius: 999px;
      background: var(--warn-soft);
      border: 1px solid var(--warn-border);
      color: var(--warn-text);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
    }}
    .pulse-dot {{
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--warn);
      position: relative;
      flex-shrink: 0;
    }}
    .pulse-dot::after {{
      content: "";
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      border: 2px solid var(--warn);
      animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
    }}
    .hero {{
      text-align: left;
      margin-bottom: 22px;
    }}
    .hero h1 {{
      margin: 0 0 8px;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--text-main);
    }}
    .hero p {{
      margin: 0;
      font-size: 13.5px;
      line-height: 1.65;
      color: var(--text-muted);
    }}
    .host-chip {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--code-bg);
      border: 1px solid var(--code-border);
      color: var(--code-text);
      padding: 2px 9px;
      border-radius: 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      font-weight: 700;
    }}
    .topology {{
      display: grid;
      grid-template-columns: 1fr auto 1fr auto 1fr;
      align-items: center;
      gap: 8px;
      padding: 16px 14px;
      border-radius: 18px;
      background: var(--subcard-bg);
      border: 1px solid var(--subcard-border);
      margin-bottom: 20px;
    }}
    .node {{
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
    }}
    .node-ico {{
      width: 38px;
      height: 38px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--subcard-border);
      background: var(--card-bg);
      color: var(--accent);
    }}
    .node-ico.ok {{
      background: var(--accent-soft);
      border-color: var(--accent-border);
      color: var(--accent);
    }}
    .node-ico.wait {{
      background: var(--warn-soft);
      border-color: var(--warn-border);
      color: var(--warn-text);
    }}
    .node-title {{
      font-size: 11.5px;
      font-weight: 800;
      color: var(--text-main);
    }}
    .node-state {{
      font-size: 10.5px;
      font-weight: 700;
    }}
    .node-state.ok {{ color: var(--accent); }}
    .node-state.wait {{ color: var(--warn-text); }}
    .link-line {{
      height: 2px;
      width: 34px;
      border-radius: 99px;
      position: relative;
      overflow: hidden;
    }}
    .link-line.ok {{
      background: linear-gradient(90deg, rgba(16,185,129,0.45), #10b981);
    }}
    .link-line.wait {{
      background: repeating-linear-gradient(90deg, var(--warn) 0 5px, transparent 5px 10px);
      animation: dash-move 1.1s linear infinite;
    }}
    .info-grid {{
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 22px;
    }}
    .info-box {{
      padding: 12px 14px;
      border-radius: 14px;
      background: var(--subcard-bg);
      border: 1px solid var(--subcard-border);
    }}
    .info-box-title {{
      font-size: 11px;
      font-weight: 800;
      color: var(--text-main);
      margin-bottom: 4px;
    }}
    .info-box-desc {{
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--text-muted);
    }}
    .progress-track {{
      height: 5px;
      width: 100%;
      border-radius: 999px;
      background: var(--subcard-border);
      overflow: hidden;
      margin-bottom: 16px;
    }}
    .progress-fill {{
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #10b981, #0ea5e9);
      transition: width 0.25s linear;
    }}
    .actions {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }}
    .meta {{
      font-size: 12px;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }}
    .meta strong {{
      color: var(--text-main);
    }}
    .btn {{
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 18px;
      border-radius: 12px;
      border: none;
      background: var(--accent);
      color: #ffffff;
      font-size: 12.5px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 10px 22px -8px rgba(16, 185, 129, 0.55);
      transition: transform 0.14s ease, background-color 0.14s ease, opacity 0.14s ease;
    }}
    .btn:hover {{ background: var(--accent-hover); transform: translateY(-1px); }}
    .btn:active {{ transform: translateY(0); }}
    .btn:disabled {{ opacity: 0.65; cursor: wait; transform: none; }}
    .spin {{ animation: spin 0.9s linear infinite; }}
    .footer {{
      padding: 12px 32px;
      border-top: 1px solid var(--card-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 11px;
      color: var(--text-soft);
    }}
    .footer-tag {{
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-weight: 700;
    }}
    @keyframes ping {{
      0% {{ transform: scale(0.9); opacity: 0.85; }}
      80%, 100% {{ transform: scale(2.1); opacity: 0; }}
    }}
    @keyframes shimmer {{
      0% {{ transform: translateX(-120%); }}
      100% {{ transform: translateX(320%); }}
    }}
    @keyframes dash-move {{
      0% {{ background-position: 0 0; }}
      100% {{ background-position: 20px 0; }}
    }}
    @keyframes spin {{
      from {{ transform: rotate(0deg); }}
      to {{ transform: rotate(360deg); }}
    }}
    @media (max-width: 560px) {{
      .body {{ padding: 24px 20px 20px; }}
      .footer {{ padding: 12px 20px; flex-direction: column; align-items: flex-start; }}
      .brand {{ flex-direction: column; align-items: flex-start; }}
      .info-grid {{ grid-template-columns: 1fr; }}
      .link-line {{ width: 18px; }}
    }}
    @media (prefers-reduced-motion: reduce) {{
      *, *::before, *::after {{ animation: none !important; transition: none !important; }}
    }}
  </style>
  <script>
    (function() {{
      try {{
        var saved = localStorage.getItem("theme") || localStorage.getItem("aida_theme_mode") || "";
        if (saved === "light") document.documentElement.setAttribute("data-theme", "light");
        else if (saved === "dark") document.documentElement.setAttribute("data-theme", "dark");
        else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {{
          document.documentElement.setAttribute("data-theme", "light");
        }}
      }} catch (e) {{}}
    }})();
  </script>
</head>
<body>
  <main class="shell">
    <section class="card" role="status" aria-live="polite">
      <div class="top-bar"></div>
      <div class="body">
        <header class="brand">
          <div class="brand-left">
            <div class="logo-wrap" aria-hidden="true">
              <svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id="norniaBg" x1="12%" y1="4%" x2="88%" y2="96%"><stop offset="0%" stop-color="#5D7791"/><stop offset="52%" stop-color="#445D76"/><stop offset="100%" stop-color="#2D4257"/></linearGradient>
                  <radialGradient id="norniaGlow" cx="32%" cy="24%" r="76%"><stop offset="0%" stop-color="#9CB6CE" stop-opacity="0.32"/><stop offset="58%" stop-color="#445D76" stop-opacity="0"/><stop offset="100%" stop-color="#172433" stop-opacity="0.30"/></radialGradient>
                  <linearGradient id="auroraBack" x1="0%" y1="60%" x2="100%" y2="30%"><stop offset="0%" stop-color="#C7D9E8" stop-opacity="0.46"/><stop offset="50%" stop-color="#E7F1F9" stop-opacity="0.62"/><stop offset="100%" stop-color="#B5CBE0" stop-opacity="0.54"/></linearGradient>
                  <linearGradient id="auroraFront" x1="0%" y1="20%" x2="100%" y2="80%"><stop offset="0%" stop-color="#EAF3FB" stop-opacity="0.78"/><stop offset="32%" stop-color="#FFFFFF" stop-opacity="0.96"/><stop offset="68%" stop-color="#DCE9F5" stop-opacity="0.88"/><stop offset="100%" stop-color="#F3F8FD" stop-opacity="0.84"/></linearGradient>
                  <linearGradient id="auroraEdge" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.76"/><stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.32"/><stop offset="100%" stop-color="#E8F2FA" stop-opacity="0.68"/></linearGradient>
                </defs>
                <rect width="1024" height="1024" rx="228" fill="url(#norniaBg)"/>
                <rect width="1024" height="1024" rx="228" fill="url(#norniaGlow)"/>
                <rect x="10" y="10" width="1004" height="1004" rx="218" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="10"/>
                <g fill="none" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M 164 574 C 282 460, 392 488, 512 528 C 632 568, 742 560, 860 442" stroke="url(#auroraBack)" stroke-width="94"/>
                  <path d="M 164 520 C 276 332, 396 326, 512 508 C 628 690, 748 692, 860 510" stroke="url(#auroraFront)" stroke-width="104"/>
                  <path d="M 188 508 C 288 352, 392 348, 508 504 C 624 662, 736 664, 838 518" stroke="url(#auroraEdge)" stroke-width="26"/>
                </g>
              </svg>
            </div>
            <div>
              <div class="brand-name">Nornia</div>
              <div class="brand-sub">Akıllı İletişim Platformu</div>
            </div>
          </div>
          <div class="status-pill">
            <span class="pulse-dot"></span>
            <span>Tünel Bekleniyor</span>
          </div>
        </header>

        <div class="hero">
          <h1>Santral Bulut Köprüsüne Bağlanıyor</h1>
          <p>
            <span class="host-chip">{target_label}</span> santrali şu an yeniden başlatılıyor veya bulut tünelini tazeliyor.
            Bağlantı sağlandığı anda ekranınız kaldığınız yerden otomatik olarak açılacaktır.
          </p>
        </div>

        <div class="topology" aria-label="Bağlantı yolu durumu">
          <div class="node">
            <div class="node-ico ok">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
            </div>
            <div class="node-title">Tarayıcınız</div>
            <div class="node-state ok">Bağlı</div>
          </div>
          <div class="link-line ok" aria-hidden="true"></div>
          <div class="node">
            <div class="node-ico ok">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
            </div>
            <div class="node-title">Nornia Connect</div>
            <div class="node-state ok">Aktif</div>
          </div>
          <div class="link-line wait" aria-hidden="true"></div>
          <div class="node">
            <div class="node-ico wait">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>
            </div>
            <div class="node-title">Hedef Santral</div>
            <div class="node-state wait">Bekleniyor…</div>
          </div>
        </div>

        <div class="info-grid">
          <div class="info-box">
            <div class="info-box-title">Güncelleme veya Yeniden Başlatma</div>
            <div class="info-box-desc">Servis yeniden başlatılırken 5–15 saniyelik kısa bir kesinti normaldir; sayfayı kapatmanıza gerek yoktur.</div>
          </div>
          <div class="info-box">
            <div class="info-box-title">Bekleme Uzarsa Ne Yapmalı?</div>
            <div class="info-box-desc">Santral sunucusunun internet erişimini ve <span style="font-family:monospace;font-weight:700">aida-backend</span> servis durumunu kontrol edin.</div>
          </div>
        </div>

        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" id="progressFill"></div>
        </div>

        <div class="actions">
          <div class="meta" id="statusMeta">
            <strong id="countdown">5</strong> sn içinde otomatik kontrol edilecek • Deneme <strong id="attemptNo">#1</strong>
          </div>
          <button type="button" class="btn" id="retryBtn">
            <svg id="retryIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
            <span id="retryLabel">Şimdi Kontrol Et</span>
          </button>
        </div>
      </div>
      <footer class="footer">
        <span>Nornia Connect Sıfır-Port Bulut Köprüsü</span>
        <span class="footer-tag">HTTP 503 • {target_label}</span>
      </footer>
    </section>
  </main>
  <script>
    (function() {{
      var INTERVAL_SEC = 5;
      var remaining = INTERVAL_SEC;
      var attempt = 1;
      var checking = false;
      var cdEl = document.getElementById("countdown");
      var attEl = document.getElementById("attemptNo");
      var fillEl = document.getElementById("progressFill");
      var btn = document.getElementById("retryBtn");
      var ico = document.getElementById("retryIcon");
      var lbl = document.getElementById("retryLabel");
      var meta = document.getElementById("statusMeta");

      function updateBar() {{
        var pct = Math.min(100, Math.max(0, ((INTERVAL_SEC - remaining) / INTERVAL_SEC) * 100));
        if (fillEl) fillEl.style.width = pct + "%";
        if (cdEl) cdEl.textContent = String(Math.max(0, Math.ceil(remaining)));
        if (attEl) attEl.textContent = "#" + attempt;
      }}

      function probeTunnel() {{
        if (checking) return;
        checking = true;
        if (btn) btn.disabled = true;
        if (ico) ico.classList.add("spin");
        if (lbl) lbl.textContent = "Kontrol Ediliyor…";
        if (fillEl) fillEl.style.width = "100%";

        fetch(window.location.href, {{ method: "HEAD", cache: "no-store" }})
          .then(function(res) {{
            if (res && res.status !== 503 && res.status !== 502 && res.status !== 504) {{
              if (lbl) lbl.textContent = "Bağlandı, Açılıyor…";
              window.location.reload();
              return;
            }}
            finishCheck();
          }})
          .catch(function() {{
            finishCheck();
          }});
      }}

      function finishCheck() {{
        checking = false;
        attempt += 1;
        remaining = INTERVAL_SEC;
        if (btn) btn.disabled = false;
        if (ico) ico.classList.remove("spin");
        if (lbl) lbl.textContent = "Şimdi Kontrol Et";
        updateBar();
      }}

      if (btn) btn.addEventListener("click", probeTunnel);
      updateBar();
      setInterval(function() {{
        if (checking) return;
        remaining -= 0.25;
        if (remaining <= 0) {{
          probeTunnel();
        }} else {{
          updateBar();
        }}
      }}, 250);
    }})();
  </script>
</body>
</html>"""
        return Response(content=html_wait, status_code=503, media_type="text/html", headers={"Cache-Control": "no-store"})

    req_id = f"req-{uuid.uuid4().hex[:12]}"
    body_bytes = await request.body()
    headers_dict = {k: v for k, v in request.headers.items()}
    public_proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"

    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    session.pending_http[req_id] = fut

    try:
        await session.send_json({
            "type": "HTTP_REQ",
            "req_id": req_id,
            "method": request.method,
            "path": clean_path,
            "query": str(request.url.query or ""),
            "headers": headers_dict,
            "public_host": host_hdr,
            "public_proto": public_proto,
            "body_b64": base64.b64encode(body_bytes).decode("ascii") if body_bytes else "",
        })
        res_msg = await asyncio.wait_for(fut, timeout=125.0)
    except asyncio.TimeoutError:
        session.pending_http.pop(req_id, None)
        return Response(
            content=json.dumps({"detail": "Nornia Connect tünel yanıt zaman aşımı (125s)."}),
            status_code=504,
            media_type="application/json",
        )
    except Exception as exc:
        session.pending_http.pop(req_id, None)
        return Response(
            content=json.dumps({"detail": f"Nornia Connect tünel hatası: {exc}"}),
            status_code=502,
            media_type="application/json",
        )

    resp_body = base64.b64decode(res_msg.get("body_b64") or "")
    resp_headers = dict(res_msg.get("headers") or {})
    response = Response(
        content=resp_body,
        status_code=int(res_msg.get("status_code") or 200),
        headers=resp_headers,
    )
    if req_sub and not host_sub:
        response.set_cookie("nornia_connect_target", req_sub, path="/", httponly=False)
    return response
