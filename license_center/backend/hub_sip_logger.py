"""
Nornia Connect Hub — Centralized Multi-Tenant SIP & Call Logger (WSS + SIP Edge)
Captures:
  1. WebRTC / WebPhone / Desktop / Runa Mobile SIP frames flowing through /ras-sip-ws
  2. Remote IP Phone & Trunk SIP Edge UDP/TCP packets (Kamailio 5060/5061/5160 + WireGuard wg0)
Provides:
  - Call-ID grouped session store (in-memory LRU ring buffer)
  - Daily rotated JSONL archive on disk (/var/log/nornia-hub/sip-calls-YYYY-MM-DD.jsonl, 14-day retention)
  - Wireshark & sngrep compatible .pcap export (including synthetic IP/UDP wrapping for WSS frames)
  - Automatic Authorization header secret masking
"""

import os
import re
import json
import time
import socket
import struct
import threading
import datetime
from collections import OrderedDict, deque
from typing import Any, Dict, List, Optional, Tuple

TR_TZ = datetime.timezone(datetime.timedelta(hours=3))

SIP_METHODS = (
    "INVITE",
    "REGISTER",
    "BYE",
    "CANCEL",
    "ACK",
    "OPTIONS",
    "MESSAGE",
    "NOTIFY",
    "SUBSCRIBE",
    "INFO",
    "UPDATE",
    "REFER",
    "PRACK",
    "PUBLISH",
)

SIP_EDGE_PORTS = {5060, 5061, 5160}

_AUTH_SECRET_RE = re.compile(
    r'((?:response|nonce|cnonce|opaque)\s*=\s*")([^"]+)(")',
    re.IGNORECASE,
)
_URI_USER_RE = re.compile(r'sips?:([^@;>\s]+)@([^:;>\s]+)', re.IGNORECASE)
_SUBDOMAIN_HOST_RE = re.compile(r'([a-z0-9][a-z0-9\-]{1,40})\.nornia\.com\.tr', re.IGNORECASE)


def sanitize_sip_raw(raw_text: str) -> str:
    """Masks SIP digest response/nonce secrets inside Authorization headers."""
    if not raw_text:
        return ""
    if "authorization" not in raw_text.lower():
        return raw_text
    out_lines = []
    for line in raw_text.splitlines():
        low = line.lower().lstrip()
        if low.startswith("authorization:") or low.startswith("proxy-authorization:"):
            line = _AUTH_SECRET_RE.sub(r'\1***MASKED***\3', line)
        out_lines.append(line)
    return "\r\n".join(out_lines)


def _extract_sip_header(lines: List[str], names: Tuple[str, ...]) -> str:
    lower_names = tuple(n.lower() + ":" for n in names)
    for ln in lines[1:]:
        if not ln.strip():
            break
        low = ln.lower()
        for pref in lower_names:
            if low.startswith(pref):
                return ln[len(pref):].strip()
    return ""


def _extract_user_and_host(header_val: str) -> Tuple[str, str]:
    if not header_val:
        return "-", ""
    m = _URI_USER_RE.search(header_val)
    if m:
        return m.group(1).strip(), m.group(2).strip().lower()
    # Fallback quoted display name or raw
    cleaned = header_val.split(";")[0].strip().strip('"<>')
    return cleaned[:48] or "-", ""


def _extract_sdp_summary(raw_text: str) -> str:
    parts = re.split(r'\r?\n\r?\n', raw_text, maxsplit=1)
    if len(parts) < 2 or not parts[1].strip():
        return ""
    sdp = parts[1]
    media_ip = ""
    audio_port = ""
    codecs: List[str] = []
    for ln in sdp.splitlines():
        s = ln.strip()
        if s.startswith("c=IN IP4 "):
            media_ip = s[9:].split("/")[0].strip()
        elif s.startswith("m=audio "):
            toks = s.split()
            if len(toks) >= 2:
                audio_port = toks[1]
        elif s.startswith("a=rtpmap:"):
            c_part = s.split(" ", 1)
            if len(c_part) == 2:
                codec_name = c_part[1].split("/")[0].strip()
                if codec_name and codec_name.lower() != "telephone-event" and codec_name not in codecs:
                    codecs.append(codec_name)
    bits = []
    if media_ip:
        bits.append(f"RTP {media_ip}:{audio_port or '?'}")
    if codecs:
        bits.append(f"Codec: {', '.join(codecs[:4])}")
    return " | ".join(bits)


def parse_sip_payload(raw_text: str) -> Optional[Dict[str, Any]]:
    if not raw_text:
        return None
    stripped = raw_text.lstrip("\r\n ")
    if len(stripped) < 12:
        return None

    lines = stripped.splitlines()
    if not lines:
        return None
    first = lines[0].strip()

    is_response = False
    method = ""
    status_code = 0
    status_text = ""
    request_uri = ""

    if first.startswith("SIP/2.0 "):
        is_response = True
        toks = first.split(" ", 2)
        if len(toks) >= 2 and toks[1].isdigit():
            status_code = int(toks[1])
            status_text = toks[2].strip() if len(toks) >= 3 else ""
        else:
            return None
    else:
        toks = first.split(" ")
        if len(toks) >= 3 and toks[0].upper() in SIP_METHODS and "SIP/2.0" in toks[2].upper():
            method = toks[0].upper()
            request_uri = toks[1].strip()
        else:
            return None

    call_id = _extract_sip_header(lines, ("Call-ID", "i"))
    if not call_id:
        return None
    from_raw = _extract_sip_header(lines, ("From", "f"))
    to_raw = _extract_sip_header(lines, ("To", "t"))
    cseq = _extract_sip_header(lines, ("CSeq",))
    user_agent = _extract_sip_header(lines, ("User-Agent", "Server"))

    if is_response and cseq:
        cseq_parts = cseq.split()
        if len(cseq_parts) >= 2:
            method = cseq_parts[-1].upper()

    from_user, from_host = _extract_user_and_host(from_raw)
    to_user, to_host = _extract_user_and_host(to_raw)
    sdp_summary = _extract_sdp_summary(stripped)

    # Detect customer subdomain from Request-URI / To / From headers
    hinted_sub = ""
    for candidate in (request_uri, to_host, from_host, to_raw, from_raw):
        if candidate:
            m_sub = _SUBDOMAIN_HOST_RE.search(candidate)
            if m_sub:
                hinted_sub = m_sub.group(1).lower()
                break

    label = f"{status_code} {status_text}".strip() if is_response else method
    return {
        "is_response": is_response,
        "method": method or "SIP",
        "status_code": status_code,
        "status_text": status_text,
        "label": label,
        "call_id": call_id,
        "from_user": from_user,
        "from_host": from_host,
        "to_user": to_user,
        "to_host": to_host,
        "cseq": cseq,
        "user_agent": user_agent[:80],
        "request_uri": request_uri[:160],
        "sdp_summary": sdp_summary,
        "hinted_subdomain": hinted_sub,
    }


def _safe_ipv4_bytes(ip_str: str, fallback: str = "127.0.0.1") -> bytes:
    clean = str(ip_str or "").split(",")[0].strip()
    if clean.startswith("::ffff:"):
        clean = clean[7:]
    try:
        return socket.inet_aton(clean)
    except Exception:
        return socket.inet_aton(fallback)


def _ip_checksum(data: bytes) -> int:
    if len(data) % 2 == 1:
        data += b"\x00"
    total = 0
    for i in range(0, len(data), 2):
        total += (data[i] << 8) + data[i + 1]
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return (~total) & 0xFFFF


def _build_eth_ipv4_udp_frame(src_ip: str, src_port: int, dst_ip: str, dst_port: int, payload: bytes) -> bytes:
    eth_hdr = b"\x00\x11\x22\x33\x44\x55\x66\x77\x88\x99\xaa\xbb\x08\x00"
    udp_len = 8 + len(payload)
    udp_hdr = struct.pack("!HHHH", src_port & 0xFFFF, dst_port & 0xFFFF, udp_len, 0)
    ip_total_len = 20 + udp_len
    ip_src = _safe_ipv4_bytes(src_ip, "10.0.0.1")
    ip_dst = _safe_ipv4_bytes(dst_ip, "10.0.0.2")
    ip_hdr_no_chk = struct.pack(
        "!BBHHHBBH4s4s",
        0x45,
        0,
        ip_total_len,
        0,
        0,
        64,
        17,  # UDP
        0,
        ip_src,
        ip_dst,
    )
    chk = _ip_checksum(ip_hdr_no_chk)
    ip_hdr = struct.pack(
        "!BBHHHBBH4s4s",
        0x45,
        0,
        ip_total_len,
        0,
        0,
        64,
        17,
        chk,
        ip_src,
        ip_dst,
    )
    return eth_hdr + ip_hdr + udp_hdr + payload


class HubSipLogger:
    def __init__(self, max_sessions: int = 2000, max_packets_per_session: int = 200, retention_days: int = 14):
        self.max_sessions = max_sessions
        self.max_packets_per_session = max_packets_per_session
        self.retention_days = retention_days
        self.enabled = True
        self._lock = threading.Lock()
        self._sessions: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
        self._recent_events: deque = deque(maxlen=500)
        self._wg_ip_to_subdomain: Dict[str, str] = {}
        self._started_at = time.time()
        self._edge_sniffer_thread: Optional[threading.Thread] = None
        self._edge_sniffer_stop = threading.Event()
        self._edge_sniffer_status = "inactive"
        self._total_packets = 0
        self._total_wss_packets = 0
        self._total_edge_packets = 0
        self._total_errors = 0
        self._last_archive_cleanup = 0.0
        self.archive_dir = self._resolve_archive_dir()

    def _resolve_archive_dir(self) -> str:
        preferred = os.environ.get("NORNIA_HUB_SIP_LOG_DIR", "/var/log/nornia-hub")
        try:
            os.makedirs(preferred, exist_ok=True)
            test_f = os.path.join(preferred, ".write_test")
            with open(test_f, "w") as f:
                f.write("ok")
            os.remove(test_f)
            return preferred
        except Exception:
            fallback = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sip_logs_archive")
            os.makedirs(fallback, exist_ok=True)
            return fallback

    def update_wg_peer_map(self, ip_to_subdomain: Dict[str, str]):
        if not isinstance(ip_to_subdomain, dict):
            return
        with self._lock:
            for ip, sub in ip_to_subdomain.items():
                ip_c = str(ip or "").strip()
                sub_c = str(sub or "").strip().lower()
                if ip_c and sub_c:
                    self._wg_ip_to_subdomain[ip_c] = sub_c

    def start(self):
        """Starts optional passive SIP Edge sniffer (Linux AF_PACKET) if running with privileges."""
        if self._edge_sniffer_thread and self._edge_sniffer_thread.is_alive():
            return
        if not hasattr(socket, "AF_PACKET"):
            self._edge_sniffer_status = "wss_only (non-linux)"
            return
        self._edge_sniffer_stop.clear()
        self._edge_sniffer_thread = threading.Thread(
            target=self._edge_sniffer_loop,
            name="HubSipEdgeSniffer",
            daemon=True,
        )
        self._edge_sniffer_thread.start()

    def stop(self):
        self._edge_sniffer_stop.set()

    def _edge_sniffer_loop(self):
        try:
            raw_sock = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(0x0003))
            raw_sock.settimeout(1.0)
            self._edge_sniffer_status = "active (AF_PACKET 5060/5061/5160)"
        except PermissionError:
            self._edge_sniffer_status = "wss_only (no CAP_NET_RAW)"
            return
        except Exception as exc:
            self._edge_sniffer_status = f"wss_only ({type(exc).__name__})"
            return

        try:
            while not self._edge_sniffer_stop.is_set():
                try:
                    pkt, addr_info = raw_sock.recvfrom(65535)
                except socket.timeout:
                    continue
                except Exception:
                    continue

                if not self.enabled or len(pkt) < 34:
                    continue

                try:
                    iface_name = str(addr_info[0] or "") if isinstance(addr_info, tuple) and addr_info else ""
                    # Check whether Ethernet (14 bytes) or raw IPv4 TUN (wg0 starts with 0x45)
                    if iface_name.startswith("wg") or (pkt[0] >> 4 == 4 and len(pkt) >= 28 and pkt[9] in (6, 17)):
                        ip_offset = 0
                    else:
                        eth_proto = struct.unpack("!H", pkt[12:14])[0]
                        if eth_proto != 0x0800:
                            continue
                        ip_offset = 14

                    if len(pkt) < ip_offset + 20:
                        continue
                    v_ihl = pkt[ip_offset]
                    if (v_ihl >> 4) != 4:
                        continue
                    ihl = (v_ihl & 0x0F) * 4
                    proto = pkt[ip_offset + 9]
                    if proto not in (6, 17):
                        continue
                    src_ip = socket.inet_ntoa(pkt[ip_offset + 12 : ip_offset + 16])
                    dst_ip = socket.inet_ntoa(pkt[ip_offset + 16 : ip_offset + 20])
                    l4_off = ip_offset + ihl

                    if proto == 17:  # UDP
                        if len(pkt) < l4_off + 8:
                            continue
                        src_port, dst_port = struct.unpack("!HH", pkt[l4_off : l4_off + 4])
                        if src_port not in SIP_EDGE_PORTS and dst_port not in SIP_EDGE_PORTS:
                            continue
                        payload = pkt[l4_off + 8 :]
                        channel_type = "EDGE-UDP"
                    else:  # TCP
                        if len(pkt) < l4_off + 20:
                            continue
                        src_port, dst_port = struct.unpack("!HH", pkt[l4_off : l4_off + 4])
                        if src_port not in SIP_EDGE_PORTS and dst_port not in SIP_EDGE_PORTS:
                            continue
                        tcp_hdr_len = ((pkt[l4_off + 12] >> 4) & 0x0F) * 4
                        payload = pkt[l4_off + tcp_hdr_len :]
                        channel_type = "EDGE-TCP"

                    if len(payload) < 16:
                        continue
                    text = payload.decode("utf-8", errors="ignore")
                    if "SIP/2.0" not in text[:200]:
                        continue

                    self.ingest_edge_packet(
                        raw_text=text,
                        src_ip=src_ip,
                        src_port=src_port,
                        dst_ip=dst_ip,
                        dst_port=dst_port,
                        channel_type=channel_type,
                        iface=iface_name,
                    )
                except Exception:
                    continue
        finally:
            try:
                raw_sock.close()
            except Exception:
                pass

    def ingest_wss_frame(
        self,
        subdomain: str,
        raw_text: str,
        direction: str = "client_to_pbx",
        client_ip: str = "",
        pbx_ip: str = "127.0.0.1",
        stream_id: str = "",
    ):
        """Non-blocking ingestion for WebRTC/WebPhone/Mobile /ras-sip-ws SIP frames."""
        if not self.enabled or not raw_text:
            return
        try:
            parsed = parse_sip_payload(raw_text)
            if not parsed:
                return
            sub = str(subdomain or parsed.get("hinted_subdomain") or "unknown").strip().lower()
            clean_client = str(client_ip or "0.0.0.0").split(",")[0].strip() or "0.0.0.0"
            clean_pbx = str(pbx_ip or "10.111.0.1").split(",")[0].strip() or "10.111.0.1"
            if direction == "client_to_pbx":
                src_ip, src_port, dst_ip, dst_port = clean_client, 50800, clean_pbx, 8089
            else:
                src_ip, src_port, dst_ip, dst_port = clean_pbx, 8089, clean_client, 50800

            self._record_packet(
                parsed=parsed,
                raw_sanitized=sanitize_sip_raw(raw_text),
                subdomain=sub,
                channel_type="WSS",
                direction=direction,
                client_ip=clean_client,
                src_ip=src_ip,
                src_port=src_port,
                dst_ip=dst_ip,
                dst_port=dst_port,
                stream_id=stream_id,
            )
        except Exception:
            pass

    def ingest_edge_packet(
        self,
        raw_text: str,
        src_ip: str,
        src_port: int,
        dst_ip: str,
        dst_port: int,
        channel_type: str = "EDGE-UDP",
        iface: str = "",
    ):
        """Passive ingestion for Kamailio / WireGuard SIP Edge packets."""
        if not self.enabled or not raw_text:
            return
        try:
            parsed = parse_sip_payload(raw_text)
            if not parsed:
                return

            with self._lock:
                sub_from_src = self._wg_ip_to_subdomain.get(src_ip, "")
                sub_from_dst = self._wg_ip_to_subdomain.get(dst_ip, "")

            if sub_from_dst:
                subdomain = sub_from_dst
                direction = "client_to_pbx"
                client_ip = src_ip
            elif sub_from_src:
                subdomain = sub_from_src
                direction = "pbx_to_client"
                client_ip = dst_ip
            else:
                subdomain = parsed.get("hinted_subdomain") or "edge"
                direction = "client_to_pbx" if dst_port in SIP_EDGE_PORTS else "pbx_to_client"
                client_ip = src_ip if direction == "client_to_pbx" else dst_ip

            self._record_packet(
                parsed=parsed,
                raw_sanitized=sanitize_sip_raw(raw_text),
                subdomain=subdomain,
                channel_type=channel_type,
                direction=direction,
                client_ip=client_ip,
                src_ip=src_ip,
                src_port=src_port,
                dst_ip=dst_ip,
                dst_port=dst_port,
                stream_id=iface,
            )
        except Exception:
            pass

    def _record_packet(
        self,
        parsed: Dict[str, Any],
        raw_sanitized: str,
        subdomain: str,
        channel_type: str,
        direction: str,
        client_ip: str,
        src_ip: str,
        src_port: int,
        dst_ip: str,
        dst_port: int,
        stream_id: str = "",
    ):
        now_ts = time.time()
        now_tr = datetime.datetime.fromtimestamp(now_ts, tz=TR_TZ)
        ts_str = now_tr.strftime("%H:%M:%S.") + f"{int((now_ts % 1) * 1000):03d}"
        date_str = now_tr.strftime("%Y-%m-%d")

        call_id = parsed["call_id"]
        status_code = int(parsed["status_code"] or 0)
        is_error_pkt = status_code >= 400 and status_code not in (401, 407)

        pkt_obj = {
            "ts": now_ts,
            "time_str": ts_str,
            "direction": direction,
            "channel_type": channel_type,
            "src_ip": src_ip,
            "src_port": src_port,
            "dst_ip": dst_ip,
            "dst_port": dst_port,
            "is_response": parsed["is_response"],
            "method": parsed["method"],
            "status_code": status_code,
            "status_text": parsed["status_text"],
            "label": parsed["label"],
            "cseq": parsed["cseq"],
            "sdp_summary": parsed["sdp_summary"],
            "raw": raw_sanitized[:12000],
        }

        should_archive = False
        archive_snapshot: Optional[Dict[str, Any]] = None

        with self._lock:
            self._total_packets += 1
            if channel_type == "WSS":
                self._total_wss_packets += 1
            else:
                self._total_edge_packets += 1
            if is_error_pkt:
                self._total_errors += 1

            sess = self._sessions.get(call_id)
            if sess is None:
                if len(self._sessions) >= self.max_sessions:
                    self._sessions.popitem(last=False)
                sess = {
                    "call_id": call_id,
                    "subdomain": subdomain,
                    "channel_type": channel_type,
                    "primary_method": parsed["method"],
                    "from_user": parsed["from_user"],
                    "to_user": parsed["to_user"],
                    "client_ip": client_ip,
                    "user_agent": parsed["user_agent"],
                    "started_ts": now_ts,
                    "started_str": now_tr.strftime("%Y-%m-%d %H:%M:%S"),
                    "last_ts": now_ts,
                    "last_time_str": ts_str,
                    "last_status_code": status_code,
                    "last_label": parsed["label"],
                    "has_error": is_error_pkt,
                    "packet_count": 0,
                    "packets": [],
                }
                self._sessions[call_id] = sess
                if parsed["method"] in ("INVITE", "REGISTER"):
                    should_archive = True
            else:
                self._sessions.move_to_end(call_id)
                if sess["subdomain"] in ("unknown", "edge", "") and subdomain not in ("unknown", "edge", ""):
                    sess["subdomain"] = subdomain
                if not sess["user_agent"] and parsed["user_agent"]:
                    sess["user_agent"] = parsed["user_agent"]
                if sess["primary_method"] == "SIP" and parsed["method"] != "SIP":
                    sess["primary_method"] = parsed["method"]

            sess["last_ts"] = now_ts
            sess["last_time_str"] = ts_str
            sess["last_label"] = parsed["label"]
            if status_code > 0:
                sess["last_status_code"] = status_code
            if is_error_pkt:
                sess["has_error"] = True
                should_archive = True
            if parsed["method"] in ("BYE", "CANCEL"):
                should_archive = True

            sess["packet_count"] += 1
            if len(sess["packets"]) < self.max_packets_per_session:
                sess["packets"].append(pkt_obj)

            self._recent_events.append({
                "ts": now_ts,
                "subdomain": sess["subdomain"],
                "channel_type": channel_type,
                "method": parsed["method"],
                "status_code": status_code,
                "is_error": is_error_pkt,
            })

            if should_archive:
                archive_snapshot = {
                    "date": date_str,
                    "ts": now_ts,
                    "started_str": sess["started_str"],
                    "last_time_str": sess["last_time_str"],
                    "call_id": sess["call_id"],
                    "subdomain": sess["subdomain"],
                    "channel_type": sess["channel_type"],
                    "primary_method": sess["primary_method"],
                    "from_user": sess["from_user"],
                    "to_user": sess["to_user"],
                    "client_ip": sess["client_ip"],
                    "user_agent": sess["user_agent"],
                    "last_status_code": sess["last_status_code"],
                    "last_label": sess["last_label"],
                    "has_error": sess["has_error"],
                    "packet_count": sess["packet_count"],
                    "duration_sec": round(max(0.0, sess["last_ts"] - sess["started_ts"]), 1),
                }

        if archive_snapshot:
            self._append_archive_record(date_str, archive_snapshot)

    def _append_archive_record(self, date_str: str, record: Dict[str, Any]):
        try:
            fpath = os.path.join(self.archive_dir, f"sip-calls-{date_str}.jsonl")
            with open(fpath, "a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
            now = time.time()
            if now - self._last_archive_cleanup > 3600:
                self._last_archive_cleanup = now
                self._cleanup_old_archives()
        except Exception:
            pass

    def _cleanup_old_archives(self):
        try:
            cutoff = datetime.date.today() - datetime.timedelta(days=self.retention_days)
            for fname in os.listdir(self.archive_dir):
                if not (fname.startswith("sip-calls-") and fname.endswith(".jsonl")):
                    continue
                d_part = fname[len("sip-calls-") : -len(".jsonl")]
                try:
                    fdate = datetime.date.fromisoformat(d_part)
                    if fdate < cutoff:
                        os.remove(os.path.join(self.archive_dir, fname))
                except Exception:
                    continue
        except Exception:
            pass

    def list_archive_dates(self) -> List[str]:
        dates = []
        try:
            for fname in os.listdir(self.archive_dir):
                if fname.startswith("sip-calls-") and fname.endswith(".jsonl"):
                    dates.append(fname[len("sip-calls-") : -len(".jsonl")])
        except Exception:
            pass
        return sorted(set(dates), reverse=True)

    def _load_archive_calls(self, date_str: str) -> List[Dict[str, Any]]:
        fpath = os.path.join(self.archive_dir, f"sip-calls-{date_str}.jsonl")
        if not os.path.isfile(fpath):
            return []
        by_cid: Dict[str, Dict[str, Any]] = {}
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        obj = json.loads(line)
                        cid = str(obj.get("call_id") or "")
                        if cid:
                            by_cid[cid] = obj
                    except Exception:
                        continue
        except Exception:
            return []
        items = list(by_cid.values())
        items.sort(key=lambda x: float(x.get("ts") or 0), reverse=True)
        return items

    def list_calls(
        self,
        subdomain: str = "",
        channel: str = "all",
        method: str = "all",
        only_errors: bool = False,
        search: str = "",
        date: str = "live",
        limit: int = 200,
    ) -> Dict[str, Any]:
        sub_f = str(subdomain or "").strip().lower()
        ch_f = str(channel or "all").strip().lower()
        meth_f = str(method or "all").strip().upper()
        q = str(search or "").strip().lower()

        if date and date != "live":
            raw_items = self._load_archive_calls(date)
            source = "archive"
        else:
            source = "live"
            with self._lock:
                raw_items = [
                    {
                        "call_id": s["call_id"],
                        "subdomain": s["subdomain"],
                        "channel_type": s["channel_type"],
                        "primary_method": s["primary_method"],
                        "from_user": s["from_user"],
                        "to_user": s["to_user"],
                        "client_ip": s["client_ip"],
                        "user_agent": s["user_agent"],
                        "started_str": s["started_str"],
                        "last_time_str": s["last_time_str"],
                        "last_status_code": s["last_status_code"],
                        "last_label": s["last_label"],
                        "has_error": s["has_error"],
                        "packet_count": s["packet_count"],
                        "duration_sec": round(max(0.0, s["last_ts"] - s["started_ts"]), 1),
                        "has_packets_in_memory": True,
                    }
                    for s in reversed(self._sessions.values())
                ]

        filtered = []
        subdomains_seen = set()
        for item in raw_items:
            s_sub = str(item.get("subdomain") or "").lower()
            if s_sub:
                subdomains_seen.add(s_sub)
            if sub_f and sub_f != "all" and s_sub != sub_f:
                continue
            s_ch = str(item.get("channel_type") or "").lower()
            if ch_f == "wss" and s_ch != "wss":
                continue
            if ch_f == "edge" and not s_ch.startswith("edge"):
                continue
            s_meth = str(item.get("primary_method") or "").upper()
            if meth_f and meth_f != "ALL" and s_meth != meth_f:
                continue
            if only_errors and not item.get("has_error"):
                continue
            if q:
                blob = " ".join([
                    str(item.get("call_id") or ""),
                    str(item.get("subdomain") or ""),
                    str(item.get("from_user") or ""),
                    str(item.get("to_user") or ""),
                    str(item.get("client_ip") or ""),
                    str(item.get("user_agent") or ""),
                    str(item.get("last_label") or ""),
                ]).lower()
                if q not in blob:
                    continue
            filtered.append(item)
            if len(filtered) >= limit:
                break

        return {
            "source": source,
            "date": date or "live",
            "total": len(filtered),
            "subdomains": sorted(subdomains_seen),
            "archive_dates": self.list_archive_dates(),
            "calls": filtered,
        }

    def get_call_detail(self, call_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            s = self._sessions.get(call_id)
            if not s:
                return None
            return {
                "call_id": s["call_id"],
                "subdomain": s["subdomain"],
                "channel_type": s["channel_type"],
                "primary_method": s["primary_method"],
                "from_user": s["from_user"],
                "to_user": s["to_user"],
                "client_ip": s["client_ip"],
                "user_agent": s["user_agent"],
                "started_str": s["started_str"],
                "last_time_str": s["last_time_str"],
                "last_status_code": s["last_status_code"],
                "last_label": s["last_label"],
                "has_error": s["has_error"],
                "packet_count": s["packet_count"],
                "duration_sec": round(max(0.0, s["last_ts"] - s["started_ts"]), 1),
                "packets": list(s["packets"]),
            }

    def generate_pcap_bytes(self, call_id: str) -> Optional[bytes]:
        detail = self.get_call_detail(call_id)
        if not detail or not detail.get("packets"):
            return None
        # Standard Libpcap Global Header (little-endian, LINKTYPE_ETHERNET = 1)
        out = bytearray(struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1))
        for pkt in detail["packets"]:
            payload = str(pkt.get("raw") or "").encode("utf-8", errors="ignore")
            frame = _build_eth_ipv4_udp_frame(
                src_ip=pkt.get("src_ip") or "10.0.0.1",
                src_port=int(pkt.get("src_port") or 5060),
                dst_ip=pkt.get("dst_ip") or "10.0.0.2",
                dst_port=int(pkt.get("dst_port") or 5060),
                payload=payload,
            )
            ts = float(pkt.get("ts") or time.time())
            ts_sec = int(ts)
            ts_usec = int((ts - ts_sec) * 1_000_000)
            out.extend(struct.pack("<IIII", ts_sec, ts_usec, len(frame), len(frame)))
            out.extend(frame)
        return bytes(out)

    def get_stats(self) -> Dict[str, Any]:
        now = time.time()
        cutoff_5m = now - 300.0
        with self._lock:
            active_sessions = len(self._sessions)
            invite_sessions = sum(1 for s in self._sessions.values() if s["primary_method"] == "INVITE")
            register_sessions = sum(1 for s in self._sessions.values() if s["primary_method"] == "REGISTER")
            error_sessions = sum(1 for s in self._sessions.values() if s["has_error"])
            recent_5m = [e for e in self._recent_events if e["ts"] >= cutoff_5m]
            by_sub: Dict[str, int] = {}
            for s in self._sessions.values():
                sub = s["subdomain"] or "unknown"
                by_sub[sub] = by_sub.get(sub, 0) + 1
            top_subdomains = sorted(by_sub.items(), key=lambda x: x[1], reverse=True)[:10]

            return {
                "enabled": self.enabled,
                "edge_sniffer_status": self._edge_sniffer_status,
                "uptime_sec": int(now - self._started_at),
                "total_packets": self._total_packets,
                "total_wss_packets": self._total_wss_packets,
                "total_edge_packets": self._total_edge_packets,
                "total_errors": self._total_errors,
                "sessions_in_memory": active_sessions,
                "invite_sessions": invite_sessions,
                "register_sessions": register_sessions,
                "error_sessions": error_sessions,
                "packets_last_5m": len(recent_5m),
                "errors_last_5m": sum(1 for e in recent_5m if e["is_error"]),
                "top_subdomains": [{"subdomain": k, "sessions": v} for k, v in top_subdomains],
                "archive_dir": self.archive_dir,
                "archive_dates": self.list_archive_dates(),
            }

    def clear_memory(self) -> int:
        with self._lock:
            n = len(self._sessions)
            self._sessions.clear()
            self._recent_events.clear()
            return n


hub_sip_logger = HubSipLogger()
