import os
import sys
import glob
import subprocess
import shutil
import re

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))

# Ensure virtualenv site-packages (e.g. /opt/ai-project/venv) are available even when invoked via system python3
for _venv_cand in [
    os.path.join(PROJECT_ROOT, "venv"),
    os.path.join(BASE_DIR, "venv"),
    "/opt/ai-project/venv",
]:
    _venv_py = os.path.join(_venv_cand, "bin", "python3")
    if os.path.isfile(_venv_py) and os.path.realpath(sys.executable) != os.path.realpath(_venv_py):
        try:
            import sqlalchemy  # noqa: F401
        except ImportError:
            os.execv(_venv_py, [_venv_py] + sys.argv)
    for _sp in glob.glob(os.path.join(_venv_cand, "lib", "python*", "site-packages")):
        if os.path.isdir(_sp) and _sp not in sys.path:
            sys.path.insert(0, _sp)
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

def sync():
    print("[Sync Script] Asterisk konfigürasyonları güncelleniyor...")
    
    # 1. Update /etc/asterisk/manager.conf for AMI authentication (localhost-only, dynamic AMI_SECRET)
    ami_secret_val = os.getenv("AMI_SECRET", "").strip()
    if not ami_secret_val:
        env_file = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env")
        if os.path.exists(env_file):
            try:
                for line in open(env_file, "r", encoding="utf-8"):
                    if line.strip().startswith("AMI_SECRET="):
                        ami_secret_val = line.split("=", 1)[1].strip().strip('"').strip("'")
                        break
            except Exception:
                pass
    if not ami_secret_val:
        import secrets as _sec
        ami_secret_val = _sec.token_hex(24)

    mgr_content = f"""; ==========================================
; Asterisk Manager Interface (AMI) Yapılandırması
; ==========================================
[general]
enabled = yes
port = 5038
bindaddr = 127.0.0.1

[ai_backend_user]
secret = {ami_secret_val}
read = system,call,log,verbose,command,agent,user
write = system,call,agent,originate
deny = 0.0.0.0/0.0.0.0
permit = 127.0.0.1/255.255.255.0
"""
    manager_conf_path = "/etc/asterisk/manager.conf"
    if os.path.exists("/etc/asterisk"):
        try:
            write_mgr = True
            if os.path.exists(manager_conf_path):
                with open(manager_conf_path, "r", encoding="utf-8") as f:
                    curr = f.read()
                if "[ai_backend_user]" in curr:
                    write_mgr = False
            if write_mgr:
                with open(manager_conf_path, "w", encoding="utf-8") as f:
                    f.write(mgr_content)
                subprocess.run(["asterisk", "-rx", "manager reload"], check=False)
                print("[Sync Script] manager.conf başarıyla güncellendi ve reload edildi.")
        except Exception as e:
            print(f"[Sync Script] manager.conf hatası: {e}")

    # Comprehensive search for SSL certificate (Let's Encrypt / System)
    ast_keys_dir = "/etc/asterisk/keys"
    try:
        if os.path.exists("/etc/asterisk"):
            os.makedirs(ast_keys_dir, exist_ok=True)
    except Exception:
        pass
    target_cert = None
    target_key = None

    letsencrypt_base = "/etc/letsencrypt/live"
    if os.path.exists(letsencrypt_base):
        try:
            for root, dirs, files in os.walk(letsencrypt_base):
                if "fullchain.pem" in files and "privkey.pem" in files:
                    target_cert = os.path.join(root, "fullchain.pem")
                    target_key = os.path.join(root, "privkey.pem")
                    break
        except Exception:
            pass

    if not target_cert:
        for ssl_path in ["/etc/nginx", "/etc/ssl", "/etc/pki"]:
            if os.path.exists(ssl_path):
                for root, dirs, files in os.walk(ssl_path):
                    for f in files:
                        if (f.endswith(".crt") or f.endswith(".pem") or "fullchain" in f) and not target_cert:
                            target_cert = os.path.join(root, f)
                        elif (f.endswith(".key") or "privkey" in f) and not target_key:
                            target_key = os.path.join(root, f)

    if target_cert and target_key:
        try:
            ast_fc = os.path.join(ast_keys_dir, "webphone_fullchain.pem")
            ast_pk = os.path.join(ast_keys_dir, "webphone_privkey.pem")
            ast_combined = os.path.join(ast_keys_dir, "asterisk.pem")

            shutil.copy2(target_cert, ast_fc)
            shutil.copy2(target_key, ast_pk)

            with open(ast_fc, "r") as f1, open(ast_pk, "r") as f2, open(ast_combined, "w") as fout:
                fout.write(f1.read() + "\n" + f2.read())

            os.chmod(ast_fc, 0o644)
            os.chmod(ast_pk, 0o644)
            os.chmod(ast_combined, 0o644)
            print(f"[Sync Script] SSL sertifikası Asterisk için hazırlandı ve birleştirildi: {ast_combined}")
        except Exception as e_ssl:
            print(f"[Sync Script] SSL birleştirme hatası: {e_ssl}")

    # Update /etc/asterisk/http.conf for WebRTC WebSocket
    http_content = """; ==========================================
; Asterisk HTTP/WebSocket (WSS) Konfigürasyonu
; ==========================================
[general]
enabled=yes
bindaddr=0.0.0.0
bindport=8088
tlsenable=yes
tlsbindaddr=0.0.0.0:8089
tlscertfile=/etc/asterisk/keys/asterisk.pem
tlsprivatekey=/etc/asterisk/keys/webphone_privkey.pem
sessionlimit=5000
session_inactivity=30000
session_keep_alive=15000
"""
    if os.path.exists("/etc/asterisk"):
        try:
            http_conf_path = "/etc/asterisk/http.conf"
            with open(http_conf_path, "w", encoding="utf-8") as f:
                f.write(http_content)
        except Exception as e:
            print(f"[Sync Script] http.conf hatası: {e}")

    # Update /etc/asterisk/rtp.conf for WebRTC RTP NAT, ICE, STUN & Nornia TURN Relay
    ras_cfg_sync = {}
    try:
        import json as _json_rtp
        _s_path_rtp = os.path.join(BASE_DIR, "settings.json")
        if os.path.isfile(_s_path_rtp):
            with open(_s_path_rtp, "r", encoding="utf-8") as _f_rtp_s:
                _s_loaded_rtp = _json_rtp.load(_f_rtp_s)
                if isinstance(_s_loaded_rtp, dict) and isinstance(_s_loaded_rtp.get("ras_config"), dict):
                    ras_cfg_sync = _s_loaded_rtp.get("ras_config")
    except Exception:
        ras_cfg_sync = {}
    has_wg_edge_sync = os.path.isfile("/etc/wireguard/wg-nornia.conf")
    turn_lines_sync = ""
    if has_wg_edge_sync or (ras_cfg_sync.get("enabled") and ras_cfg_sync.get("turn_enabled", True)):
        t_host_s, t_port_s = "", "3478"
        if has_wg_edge_sync:
            t_host_s, t_port_s = "10.200.0.1", "3478"
        else:
            raw_ts = str(ras_cfg_sync.get("turn_server") or "").strip()
            if not raw_ts and ras_cfg_sync.get("hub_url"):
                try:
                    import urllib.parse as _up_sync
                    p_u = _up_sync.urlparse(str(ras_cfg_sync.get("hub_url")).strip())
                    if p_u.hostname:
                        raw_ts = f"{p_u.hostname}:3478"
                except Exception:
                    pass
            if raw_ts:
                clean_ts = raw_ts.replace("turn:", "").replace("turns:", "").split("?")[0].strip()
                t_host_s, _, t_p_part = clean_ts.partition(":")
                t_port_s = t_p_part or "3478"
        if t_host_s:
            t_user_s = str(ras_cfg_sync.get("turn_username") or "nornia").strip()
            t_pass_s = str(ras_cfg_sync.get("turn_password") or "nornia_turn_secret_2026").strip()
            turn_lines_sync = (
                f"turnaddr={t_host_s}:{t_port_s}\n"
                f"turnusername={t_user_s}\n"
                f"turnpassword={t_pass_s}\n"
            )

    rtp_content = f"""; ==========================================
; Asterisk RTP & ICE / TURN Configuration
; ==========================================
[general]
rtpstart=10000
rtpend=40000
icesupport=yes
; stunaddr intentionally omitted: synchronous external STUN probes add 9s call setup delay on firewalled /30 datacenter trunks
{turn_lines_sync}"""
    if os.path.exists("/etc/asterisk"):
        try:
            with open("/etc/asterisk/rtp.conf", "w", encoding="utf-8") as f:
                f.write(rtp_content)
            subprocess.run(
                ["asterisk", "-rx", "module reload res_rtp_asterisk.so"],
                capture_output=True,
                text=True,
                timeout=2.0,
                check=False,
            )
        except Exception as e:
            print(f"[Sync Script] rtp.conf error: {e}")

    # Generate /etc/asterisk/pjsip_custom.conf directly in sync script
    import hashlib
    import re as _re_sync

    def resolve_user_sip_username(ext_val, raw_sip_user=""):
        ext_s = str(ext_val or "").strip()
        cand = _re_sync.sub(r"[^a-zA-Z0-9_.-]", "", str(raw_sip_user or "").strip())
        if cand and cand != ext_s and not cand.isdigit():
            return cand
        seed = f"AIDA_SIP_USER_V1_{ext_s or '1000'}"
        digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
        alpha_up = "ABCDEFGHJKLMNPQRSTUVWXYZ"
        alpha_lo = "abcdefghijkmnopqrstuvwxyz"
        digits = "23456789"
        b = bytes.fromhex(digest[:16])
        chars = [
            alpha_up[b[0] % len(alpha_up)],
            alpha_lo[b[1] % len(alpha_lo)],
            digits[b[2] % len(digits)],
            alpha_up[b[3] % len(alpha_up)],
            alpha_lo[b[4] % len(alpha_lo)],
            digits[b[5] % len(digits)],
            alpha_up[b[6] % len(alpha_up)],
            digits[b[7] % len(digits)],
        ]
        return "".join(chars)

    def resolve_user_webphone_sip_username(ext_val, raw_web_sip_user=""):
        ext_s = str(ext_val or "").strip()
        cand = _re_sync.sub(r"[^a-zA-Z0-9_.-]", "", str(raw_web_sip_user or "").strip())
        if cand and cand != ext_s and not cand.isdigit():
            return cand
        seed = f"AIDA_WEBPHONE_SIP_V1_{ext_s or '1000'}"
        digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
        alpha_up = "ABCDEFGHJKLMNPQRSTUVWXYZ"
        alpha_lo = "abcdefghijkmnopqrstuvwxyz"
        digits = "23456789"
        b = bytes.fromhex(digest[:16])
        chars = [
            "W",
            alpha_lo[b[0] % len(alpha_lo)],
            digits[b[1] % len(digits)],
            alpha_up[b[2] % len(alpha_up)],
            alpha_lo[b[3] % len(alpha_lo)],
            digits[b[4] % len(digits)],
            alpha_up[b[5] % len(alpha_up)],
            digits[b[6] % len(digits)],
        ]
        return "".join(chars)

    sdata = {}
    users_list = []
    try:
        import json
        settings_json_path = os.path.join(BASE_DIR, "settings.json")
        users_list = []
        nat_cfg = {}
        if os.path.exists(settings_json_path):
            with open(settings_json_path, "r", encoding="utf-8") as sf:
                sdata = json.load(sf)
                users_list = sdata.get("users", [])
                nat_cfg = sdata.get("nat", {})

        # Merge PostgreSQL system_users (zero-dependency fallback if SQLAlchemy unavailable) so DB-saved sip_devices are never lost
        try:
            import sys as _sys_sync
            _proj_root = os.path.dirname(BASE_DIR)
            if _proj_root not in _sys_sync.path:
                _sys_sync.path.insert(0, _proj_root)
            from backend.database.config import SyncSessionLocal
            from backend.database.models import SystemUser
            with SyncSessionLocal() as _db_s:
                _db_users = _db_s.query(SystemUser).all()
                if _db_users:
                    _disk_by_id = {str(du.get("id")): du for du in users_list if isinstance(du, dict) and du.get("id") is not None}
                    _disk_by_ext = {str(du.get("extension") or "").strip(): du for du in users_list if isinstance(du, dict) and str(du.get("extension") or "").strip()}
                    _merged = []
                    _seen_ids = set()
                    _seen_exts = set()
                    for _u in _db_users:
                        _ud = {c.name: getattr(_u, c.name) for c in SystemUser.__table__.columns}
                        _uid = str(_ud.get("id")) if _ud.get("id") is not None else ""
                        _uext = str(_ud.get("extension") or "").strip()
                        if _uid:
                            _seen_ids.add(_uid)
                        if _uext:
                            _seen_exts.add(_uext)
                        _du = (_disk_by_id.get(_uid) if _uid else None) or (_disk_by_ext.get(_uext) if _uext else None)
                        if _du:
                            if (not _ud.get("sip_password") or _ud.get("sip_password") == "1234") and _du.get("sip_password"):
                                _ud["sip_password"] = _du.get("sip_password")
                            if not _ud.get("sip_username") and _du.get("sip_username"):
                                _ud["sip_username"] = _du.get("sip_username")
                            if not _ud.get("sip_devices") and _du.get("sip_devices"):
                                _ud["sip_devices"] = _du.get("sip_devices")
                            elif isinstance(_ud.get("sip_devices"), list) and isinstance(_du.get("sip_devices"), list):
                                _du_devs_s = [d for d in _du.get("sip_devices") if isinstance(d, dict)]
                                for _db_d_s in _ud["sip_devices"]:
                                    if not isinstance(_db_d_s, dict):
                                        continue
                                    _db_su_s = str(_db_d_s.get("sip_username") or "").strip()
                                    _db_id_s = str(_db_d_s.get("id") or "").strip()
                                    _db_mac_s = _re_sync.sub(r"[^a-f0-9]", "", str(_db_d_s.get("mac") or "").lower())
                                    _match_dd_s = next(
                                        (
                                            _dd for _dd in _du_devs_s
                                            if (_db_su_s and str(_dd.get("sip_username") or "").strip() == _db_su_s)
                                            or (_db_id_s and str(_dd.get("id") or "").strip() == _db_id_s)
                                            or (_db_mac_s and _re_sync.sub(r"[^a-f0-9]", "", str(_dd.get("mac") or "").lower()) == _db_mac_s)
                                        ),
                                        None,
                                    )
                                    if _match_dd_s:
                                        _dd_ver_s = int(_match_dd_s.get("config_version") or 0)
                                        _db_ver_s = int(_db_d_s.get("config_version") or 0)
                                        _db_has_cd = any(
                                            isinstance(k, dict) and str(k.get("type") or "").strip().lower() not in ("", "none", "line")
                                            for k in (_db_d_s.get("dss_keys") or [])
                                        )
                                        _dd_has_cd = any(
                                            isinstance(k, dict) and str(k.get("type") or "").strip().lower() not in ("", "none", "line")
                                            for k in (_match_dd_s.get("dss_keys") or [])
                                        )
                                        if (_dd_ver_s > _db_ver_s) or (_dd_has_cd and not _db_has_cd):
                                            if isinstance(_match_dd_s.get("dss_keys"), list) and _match_dd_s.get("dss_keys"):
                                                _db_d_s["dss_keys"] = _match_dd_s["dss_keys"]
                                            if isinstance(_match_dd_s.get("soft_keys"), list) and _match_dd_s.get("soft_keys"):
                                                _db_d_s["soft_keys"] = _match_dd_s["soft_keys"]
                                            if isinstance(_match_dd_s.get("expansion_modules"), list) and _match_dd_s.get("expansion_modules"):
                                                _db_d_s["expansion_modules"] = _match_dd_s["expansion_modules"]
                                            if _dd_ver_s > _db_ver_s:
                                                _db_d_s["config_version"] = _dd_ver_s
                                        for _m_fk_s in ("mac", "brand", "model", "sip_driver"):
                                            if not _db_d_s.get(_m_fk_s) and _match_dd_s.get(_m_fk_s):
                                                _db_d_s[_m_fk_s] = _match_dd_s[_m_fk_s]
                        _merged.append(_ud)
                    for _du in users_list:
                        if not isinstance(_du, dict):
                            continue
                        _du_id = str(_du.get("id")) if _du.get("id") is not None else ""
                        _du_ext = str(_du.get("extension") or "").strip()
                        if (_du_id and _du_id in _seen_ids) or (_du_ext and _du_ext in _seen_exts):
                            continue
                        _merged.append(_du)
                    users_list = _merged
                try:
                    from backend.database.models import Trunk, PBXQueue
                    _db_trunks = _db_s.query(Trunk).all()
                    if _db_trunks and isinstance(sdata, dict):
                        _disk_trunks = sdata.get("trunks", []) if isinstance(sdata.get("trunks"), list) else []
                        _disk_t_map = {
                            str(dt.get("trunk_name") or dt.get("name") or dt.get("id") or "").strip().lower(): dt
                            for dt in _disk_trunks
                            if isinstance(dt, dict)
                        }
                        _merged_trunks = []
                        _seen_tnames = set()
                        for _tr in _db_trunks:
                            _td = {c.name: getattr(_tr, c.name) for c in Trunk.__table__.columns}
                            _tn = str(_td.get("trunk_name") or _td.get("name") or "").strip().lower()
                            _dt_match = _disk_t_map.get(_tn) or _disk_t_map.get(str(_td.get("id") or "").strip().lower())
                            if _dt_match:
                                for _ek in ("codecs", "call_limit_enabled", "call_limit_direction", "max_channels", "sip_headers"):
                                    if _td.get(_ek) in (None, {}, []) and _dt_match.get(_ek) not in (None, {}, []):
                                        _td[_ek] = _dt_match.get(_ek)
                            if _tn and _tn not in _seen_tnames:
                                _merged_trunks.append(_td)
                                _seen_tnames.add(_tn)
                        for _dt in _disk_trunks:
                            if isinstance(_dt, dict):
                                _dtn = str(_dt.get("trunk_name") or _dt.get("name") or "").strip().lower()
                                if _dtn and _dtn not in _seen_tnames:
                                    _merged_trunks.append(_dt)
                                    _seen_tnames.add(_dtn)
                        sdata["trunks"] = _merged_trunks
                    _db_queues = _db_s.query(PBXQueue).all()
                    if _db_queues and isinstance(sdata, dict):
                        _disk_queues = sdata.get("queues", []) if isinstance(sdata.get("queues"), list) else []
                        _seen_qexts = {str(dq.get("extension") or dq.get("name") or "").strip().lower() for dq in _disk_queues if isinstance(dq, dict)}
                        for _qr in _db_queues:
                            _qd = {c.name: getattr(_qr, c.name) for c in PBXQueue.__table__.columns}
                            _qe = str(_qd.get("extension") or _qd.get("name") or "").strip().lower()
                            if _qe and _qe not in _seen_qexts:
                                _disk_queues.append(_qd)
                                _seen_qexts.add(_qe)
                        sdata["queues"] = _disk_queues
                except Exception as _e_tq:
                    print(f"[Sync Script] DB Trunks/Queues merge warning: {_e_tq}")
        except Exception as _e_db_u:
            print(f"[Sync Script] DB Users merge warning: {_e_db_u}")

        nat_enabled = nat_cfg.get("enabled", False)
        extern_ip = (nat_cfg.get("extern_ip") or "").strip()
        local_nets = nat_cfg.get("local_nets", [])
        if isinstance(local_nets, str):
            local_nets = [net.strip() for net in local_nets.split(",") if net.strip()]
        if not local_nets:
            local_nets = ["192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12", "127.0.0.1/32"]
        if "10.200.0.0/16" not in local_nets and "10.0.0.0/8" not in local_nets:
            local_nets.append("10.200.0.0/16")

        import hashlib
        def resolve_secure_sip_password(ext_val, raw_pwd=""):
            ext_c = str(ext_val or "1000").strip()
            pwd_c = str(raw_pwd or "").strip()
            weak_s = {"", "1234", "12345", "123456", "12345678", "0000", "1111", "admin", "password", ext_c}
            if pwd_c in weak_s or len(pwd_c) < 8:
                dg = hashlib.sha256(f"AIDA_PBX_SIP_V2_SECRET_{ext_c}_8842".encode("utf-8")).hexdigest()[:12]
                return f"Aida#{dg}"
            return pwd_c

        user_1000 = next((u for u in users_list if str(u.get("extension") or "").strip() == "1000"), None)
        pwd_1000 = resolve_secure_sip_password("1000", (user_1000.get("sip_password") if user_1000 else ""))
        name_1000 = (user_1000.get("full_name") or user_1000.get("username") or "Temsilci 1000") if user_1000 else "Temsilci 1000"

        nat_lines = ""
        if nat_enabled and extern_ip:
            nat_lines += f"external_media_address={extern_ip}\nexternal_signaling_address={extern_ip}\n"
            for net in local_nets:
                net_clean = str(net).strip()
                if net_clean:
                    nat_lines += f"local_net={net_clean}\n"
        elif nat_enabled and local_nets:
            for net in local_nets:
                net_clean = str(net).strip()
                if net_clean:
                    nat_lines += f"local_net={net_clean}\n"

        trunks_list = sdata.get("trunks", []) if isinstance(sdata, dict) else []

        import re
        def _sanitize_t_name(nm):
            c = re.sub(r"[^a-zA-Z0-9_\-.]", "_", str(nm or "trunk").strip())
            return c or "trunk"

        def _norm_codecs(t_obj):
            valid_c = {"alaw", "ulaw", "g722", "g729", "opus", "gsm", "ilbc", "h264", "vp8", "g726", "slin", "speex"}
            rl = t_obj.get("codecs")
            if isinstance(rl, str):
                try:
                    rl = json.loads(rl)
                except Exception:
                    rl = [x.strip() for x in rl.split(",") if x.strip()]
            out_c = []
            if isinstance(rl, list) and rl:
                for it in rl:
                    cc = str(it or "").strip().lower()
                    if cc in ("g711", "g.711"):
                        for sb in ("alaw", "ulaw"):
                            if sb not in out_c:
                                out_c.append(sb)
                    elif cc in valid_c and cc not in out_c:
                        out_c.append(cc)
            if not out_c:
                leg = str(t_obj.get("codec") or "alaw,ulaw,g722,g729").strip()
                for pt in leg.split(","):
                    pp = pt.strip().lower()
                    if pp in ("g711", "g.711"):
                        for sb in ("alaw", "ulaw"):
                            if sb not in out_c:
                                out_c.append(sb)
                    elif pp in valid_c and pp not in out_c:
                        out_c.append(pp)
            return ",".join(out_c or ["alaw", "ulaw", "g722", "g729"])

        def _parse_sh(t_obj):
            rw = t_obj.get("sip_headers")
            if isinstance(rw, str):
                try:
                    rw = json.loads(rw)
                except Exception:
                    rw = {}
            return rw if isinstance(rw, dict) else {}

        def _extract_lb_s(t_obj):
            import ipaddress
            sh_l = _parse_sh(t_obj)
            if not sh_l.get("local_bind_enabled"):
                return None
            rc = str(sh_l.get("local_bind_cidr") or "").strip()
            if not rc:
                return None
            if "/" not in rc:
                rc = f"{rc}/30"
            try:
                ip_if = ipaddress.ip_interface(rc)
            except Exception:
                return None
            l_ip = str(ip_if.ip)
            l_net = str(ip_if.network)
            s_ip = l_ip.replace(".", "_")
            l_gw = str(sh_l.get("local_gateway") or "").strip()
            l_dev = str(sh_l.get("local_interface") or "").strip()
            rt = str(sh_l.get("target_subnets") or "").strip()
            h_s = str(t_obj.get("host") or "").strip()
            snets = []
            for pt in re.split(r"[,;\s]+", rt):
                p_c = pt.strip()
                if not p_c:
                    continue
                if "/" not in p_c:
                    p_c = f"{p_c}/32"
                try:
                    no = ipaddress.ip_network(p_c, strict=False)
                    if str(no) not in snets:
                        snets.append(str(no))
                except Exception:
                    pass
            if h_s and not snets:
                try:
                    hi = ipaddress.ip_address(h_s)
                    snets.append(str(ipaddress.ip_network(f"{hi}/24", strict=False)))
                except Exception:
                    pass
            return {
                "local_cidr": str(ip_if),
                "local_ip": l_ip,
                "local_net": l_net,
                "safe_ip": s_ip,
                "gateway": l_gw,
                "interface": l_dev,
                "target_subnets": snets,
            }

        try:
            from backend.scripts.network_recovery import sync_trunk_policy_routes_os
            sync_trunk_policy_routes_os(trunks_list)
        except Exception as _e_pr_s:
            print(f"[Sync Script] Trunk policy route sync warning: {_e_pr_s}")

        custom_global_ua = ""
        for t in trunks_list:
            if t.get("is_active", True) is False:
                continue
            ua_v = str(_parse_sh(t).get("user_agent") or "").strip()
            if ua_v:
                custom_global_ua = ua_v
                break

        ua_line_s = f"user_agent={custom_global_ua}\n" if custom_global_ua else ""
        global_ua_block = (
            "[global]\n"
            "type=global\n"
            f"{ua_line_s}"
            "endpoint_identifier_order=header,ip,username,anonymous\n"
            "max_forwards=70\n"
            "keep_alive_interval=30\n"
            "unidentified_request_count=15\n"
            "unidentified_request_period=60\n"
            "unidentified_request_prune_interval=30\n\n"
        )
        has_codec_opus_s = os.path.isfile("/usr/lib/asterisk/modules/codec_opus.so")
        has_codec_g729_s = os.path.isfile("/usr/lib/asterisk/modules/codec_g729.so")
        safe_webrtc_allow_s = ",".join(
            ["ulaw", "alaw", "g722"]
            + (["g729"] if has_codec_g729_s else [])
            + (["opus"] if has_codec_opus_s else [])
        )
        pbx_qos_s = sdata.get("pbx", {}) if isinstance(sdata.get("pbx"), dict) else {}
        qos_en_s = bool(pbx_qos_s.get("qos_dscp_enabled", False))
        qos_ta_s = str(pbx_qos_s.get("qos_tos_audio") or "ef").strip().lower()
        qos_ts_s = str(pbx_qos_s.get("qos_tos_sip") or "cs3").strip().lower()
        qos_ca_s = max(0, min(7, int(pbx_qos_s.get("qos_cos_audio") if pbx_qos_s.get("qos_cos_audio") is not None else 5)))
        qos_cs_s = max(0, min(7, int(pbx_qos_s.get("qos_cos_sip") if pbx_qos_s.get("qos_cos_sip") is not None else 3)))
        qos_ep_s = f"tos_audio={qos_ta_s}\ncos_audio={qos_ca_s}\ntos_video=af41\ncos_video=4\n" if qos_en_s else ""
        qos_tr_s = f"tos={qos_ts_s}\ncos={qos_cs_s}\n" if qos_en_s else ""
        pjsip_ep_safety_lines = (
            "rtp_timeout=60\n"
            "rtp_timeout_hold=600\n"
            "rtp_keepalive=15\n"
            "timers=yes\n"
            "timers_min_se=90\n"
            "timers_sess_expires=1800\n"
            + qos_ep_s
        )
        has_ast_cert = os.path.exists("/etc/asterisk/keys/asterisk.pem")
        has_ast_priv = os.path.exists("/etc/asterisk/keys/webphone_privkey.pem")
        tls_block = ""
        if has_ast_cert:
            priv_line = "priv_key_file=/etc/asterisk/keys/webphone_privkey.pem\n" if has_ast_priv else ""
            tls_block = f"""[transport-tls]
type=transport
protocol=tls
bind=0.0.0.0:5061
cert_file=/etc/asterisk/keys/asterisk.pem
{priv_line}method=tlsv1_2
verify_server=no
verify_client=no
{nat_lines}"""

        has_exp_op_t = any(
            _sanitize_t_name(t.get("trunk_name") or t.get("name") or "") == "Operator_Trunk" and (t.get("is_active", True) is not False)
            for t in trunks_list
        )
        primary_t_ref = next(
            (t for t in trunks_list if (t.get("is_active", True) is not False) and str(t.get("trunk_name") or "") == "908503607390"),
            next((t for t in trunks_list if (t.get("is_active", True) is not False)), None)
        )
        op_ref_safe_s = _sanitize_t_name(primary_t_ref.get("trunk_name") or primary_t_ref.get("name") or "908503607390") if primary_t_ref else "908503607390"
        op_allow_s = _norm_codecs(primary_t_ref) if primary_t_ref else "ulaw,alaw,g722,g729"

        custom_bind_map_s = {}
        for t in trunks_list:
            if t.get("is_active", True) is False:
                continue
            lbi = _extract_lb_s(t)
            if lbi and lbi["local_ip"] not in custom_bind_map_s:
                custom_bind_map_s[lbi["local_ip"]] = lbi

        default_bind_addr_s = "0.0.0.0"
        wg_edge_ip_s = ""
        if custom_bind_map_s:
            try:
                from backend.scripts.network_recovery import get_live_interfaces
                for ifc in get_live_interfaces():
                    pc = str(ifc.get("primary_cidr") or "").strip()
                    if pc:
                        cip = pc.split("/")[0].strip()
                        if cip.startswith("10.200."):
                            wg_edge_ip_s = cip
                            continue
                        if cip and cip != "127.0.0.1" and cip not in custom_bind_map_s and default_bind_addr_s == "0.0.0.0":
                            default_bind_addr_s = f"{cip}:5060"
            except Exception:
                pass
            if not wg_edge_ip_s and os.path.isfile("/etc/wireguard/wg-nornia.conf"):
                try:
                    with open("/etc/wireguard/wg-nornia.conf", "r", encoding="utf-8") as _fwgs:
                        for _ln in _fwgs:
                            if _ln.strip().lower().startswith("address"):
                                _rhs = _ln.split("=", 1)[1].strip().split(",")[0].split("/")[0].strip()
                                if _rhs.startswith("10.200."):
                                    wg_edge_ip_s = _rhs
                                    break
                except Exception:
                    pass

        custom_transports_s = ""
        if custom_bind_map_s and wg_edge_ip_s:
            custom_transports_s += f"""[transport-udp-wgedge]
type=transport
protocol=udp
bind={wg_edge_ip_s}:5060
local_net=10.200.0.0/16

[transport-tcp-wgedge]
type=transport
protocol=tcp
bind={wg_edge_ip_s}:5060
local_net=10.200.0.0/16

"""
        for b_ip, b_info in custom_bind_map_s.items():
            s_ip = b_info["safe_ip"]
            b_net = b_info["local_net"]
            custom_transports_s += f"""[transport-udp-{s_ip}]
type=transport
protocol=udp
bind={b_ip}:5060
external_media_address={b_ip}
external_signaling_address={b_ip}
local_net={b_net}

[transport-tcp-{s_ip}]
type=transport
protocol=tcp
bind={b_ip}:5060
external_media_address={b_ip}
external_signaling_address={b_ip}
local_net={b_net}

"""

        pjsip_custom_content = f"""; ==========================================
; DINAMIK OLARAK OLUŞTURULAN SIP TRUNK VE DAHILI AYARLARI
; ==========================================

{global_ua_block}[transport-udp]
type=transport
protocol=udp
bind={default_bind_addr_s}
{qos_tr_s}{nat_lines}
[transport-tcp]
type=transport
protocol=tcp
bind={default_bind_addr_s}
{qos_tr_s}{nat_lines}
{custom_transports_s}{tls_block}[transport-ws]
type=transport
protocol=ws
bind=0.0.0.0:8088
{qos_tr_s}{nat_lines}
[transport-wss]
type=transport
protocol=wss
bind=0.0.0.0:8089
{qos_tr_s}{nat_lines}"""
        if not has_exp_op_t:
            op_proto_s = str(primary_t_ref.get("protocol") or "udp").lower() if primary_t_ref else "udp"
            op_lb_s = _extract_lb_s(primary_t_ref) if primary_t_ref else None
            if op_lb_s and op_proto_s in ("udp", "tcp"):
                op_tr_s = f"transport-{op_proto_s}-{op_lb_s['safe_ip']}"
            else:
                op_tr_s = "transport-tls" if op_proto_s == "tls" else ("transport-tcp" if op_proto_s == "tcp" else "transport-udp")
            op_media_s = f"media_address={op_lb_s['local_ip']}\nbind_rtp_to_media_address=yes\n" if op_lb_s else ""
            op_user_s = str((primary_t_ref.get("username") or primary_t_ref.get("did_number") or "908503607390") if primary_t_ref else "908503607390").strip()
            op_host_s = str((primary_t_ref.get("host") or "ikonsip.com") if primary_t_ref else "ikonsip.com").strip()
            op_sh_s = _parse_sh(primary_t_ref) if primary_t_ref else {}
            op_use_tunnel_s = bool(op_sh_s.get("use_tunnel_proxy"))
            op_tunnel_tr_s = "\\;transport=tcp" if op_proto_s == "tcp" else ""
            op_tunnel_line_s = f"outbound_proxy=sip:10.200.0.1:5060\\;lr{op_tunnel_tr_s}\n" if op_use_tunnel_s else ""
            op_realm_s = str(op_sh_s.get("realm") or "").strip()
            op_domain_s = op_realm_s if op_realm_s else (op_host_s if op_host_s != "127.0.0.1" else "ikonsip.com")
            op_srtp_s = "media_encryption=sdes\n" if (op_proto_s == "tls" or bool(op_sh_s.get("srtp_enabled"))) else ""
            pjsip_custom_content += f"""
; --- OPERATOR TRUNK (OUTBOUND LINK) ---
[Operator_Trunk]
type=endpoint
transport={op_tr_s}
{op_srtp_s}context=from-trunk-{op_ref_safe_s}
disallow=all
allow={op_allow_s}
aors={op_ref_safe_s}-aor
outbound_auth={op_ref_safe_s}-auth
{op_tunnel_line_s}direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{op_media_s}{pjsip_ep_safety_lines}trust_id_inbound=yes
from_user={op_user_s}
from_domain={op_domain_s}
"""
        for t in trunks_list:
            if t.get("is_active", True) is False:
                continue
            raw_name = t.get("trunk_name") or t.get("name") or "trunk"
            name = _sanitize_t_name(raw_name)
            host = str(t.get("host") or "").strip() or "127.0.0.1"
            port = t.get("port") or 5060
            did = str(t.get("did_number") or "").strip()
            username = str(t.get("username") or "").strip()
            password = str(t.get("password") or "").strip()
            protocol = str(t.get("protocol") or "udp").lower()
            sh = _parse_sh(t)
            use_tunnel_proxy_s = bool(sh.get("use_tunnel_proxy"))
            lb_s = _extract_lb_s(t)
            if use_tunnel_proxy_s and protocol in ("udp", "tcp") and custom_bind_map_s and wg_edge_ip_s:
                transport = f"transport-{protocol}-wgedge"
            elif lb_s and protocol in ("udp", "tcp"):
                transport = f"transport-{protocol}-{lb_s['safe_ip']}"
            else:
                transport = "transport-tls" if protocol == "tls" else ("transport-tcp" if protocol == "tcp" else "transport-udp")

            tunnel_tr_s = "\\;transport=tcp" if protocol == "tcp" else ""
            tunnel_proxy_line_s = f"outbound_proxy=sip:10.200.0.1:5060\\;lr{tunnel_tr_s}\n" if use_tunnel_proxy_s else ""
            tunnel_reg_line_s = f"line=yes\nendpoint={name}\n" if use_tunnel_proxy_s else ""

            media_bind_s = ""
            identify_hdr_s = ""
            identify_extra_s = ""
            t_type = str(t.get("trunk_type") or "register").lower()
            if t_type == "ip":
                t_type = "peer"

            if lb_s:
                l_ip_s = lb_s["local_ip"]
                media_bind_s = f"media_address={l_ip_s}\nbind_rtp_to_media_address=yes\n"
                hp_s = [l_ip_s.replace(".", r"\.")]
                if did:
                    hp_s.append(did.replace("+", r"\+"))
                if username and username != did:
                    hp_s.append(username.replace("+", r"\+"))
                def _compile_extra_did_match_regex_s(raw_token: str) -> str:
                    tok = str(raw_token or "").strip()
                    if not tok:
                        return ""
                    m_rng = re.match(r"^\+?(\d+)\s*[-–—]\s*\+?(\d+)$", tok)
                    if m_rng:
                        s_str, e_str = m_rng.group(1), m_rng.group(2)
                        if len(s_str) == len(e_str) and int(s_str) <= int(e_str):
                            if len(s_str) == 11 and s_str.startswith("0") and e_str.startswith("0"):
                                s_str, e_str = s_str[1:], e_str[1:]
                            p_len = 0
                            while p_len < len(s_str) and s_str[p_len] == e_str[p_len]:
                                p_len += 1
                            prefix = s_str[:p_len]
                            s_rem, e_rem = s_str[p_len:], e_str[p_len:]
                            if not s_rem:
                                return prefix
                            if s_rem == "0" * len(s_rem) and e_rem == "9" * len(e_rem):
                                return f"{prefix}[0-9]{{{len(s_rem)}}}" if len(s_rem) > 1 else f"{prefix}[0-9]"
                            if len(s_rem) == 1:
                                return f"{prefix}[{s_rem}-{e_rem}]"
                            if len(s_rem) == 2 and s_rem[1] == "0" and e_rem[1] == "9":
                                return f"{prefix}[{s_rem[0]}-{e_rem[0]}][0-9]"
                            if int(e_str) - int(s_str) <= 200:
                                alts = [str(n).zfill(len(s_rem)) for n in range(int(s_rem), int(e_rem) + 1)]
                                return f"{prefix}({'|'.join(alts)})"
                            return prefix or s_str
                    if re.match(r"^\+?[0-9]+[Xx]+$", tok):
                        clean_w = tok.lstrip("+")
                        if len(clean_w) == 11 and clean_w.startswith("0"):
                            clean_w = clean_w[1:]
                        m_wx = re.match(r"^([0-9]+)([Xx]+)$", clean_w)
                        if m_wx:
                            x_cnt = len(m_wx.group(2))
                            return f"{m_wx.group(1)}[0-9]{{{x_cnt}}}" if x_cnt > 1 else f"{m_wx.group(1)}[0-9]"
                    return tok.replace("+", r"\+").replace(".", r"\.")

                sh_ed_s = str(sh.get("extra_match_dids") or "").strip()
                for ed_item in re.split(r"[,;\s\n]+", sh_ed_s):
                    ed_c = ed_item.strip()
                    if ed_c:
                        esc_ed = _compile_extra_did_match_regex_s(ed_c)
                        if esc_ed and esc_ed not in hp_s:
                            hp_s.append(esc_ed)
                identify_hdr_s = (
                    f"[{name}-identify-hdr]\n"
                    f"type=identify\n"
                    f"endpoint={name}\n"
                    f"match_header=To: /({'|'.join(hp_s)})/\n\n"
                )
                for sn_s in lb_s.get("target_subnets", []):
                    if sn_s and sn_s != host and sn_s != f"{host}/32":
                        identify_extra_s += f"match={sn_s}\n"
            elif use_tunnel_proxy_s:
                if t_type == "peer":
                    peer_ips_s = []
                    raw_ph_s = [str(host or "").strip()]
                    sh_ex_ips = str(sh.get("extra_match_ips") or "").strip()
                    if sh_ex_ips:
                        raw_ph_s.extend([x.strip() for x in re.split(r"[,;\s\n]+", sh_ex_ips) if x.strip()])
                    for ph_s in raw_ph_s:
                        if not ph_s:
                            continue
                        if re.match(r"^(?:\d{1,3}\.){3}\d{1,3}$", ph_s):
                            if ph_s not in peer_ips_s:
                                peer_ips_s.append(ph_s)
                        else:
                            try:
                                import socket as _sock_ps
                                _rip_s = _sock_ps.gethostbyname(ph_s)
                                if _rip_s and _rip_s not in peer_ips_s:
                                    peer_ips_s.append(_rip_s)
                            except Exception:
                                pass
                    if peer_ips_s:
                        xreal_re_s = "|".join(ip_x.replace(".", r"\.") for ip_x in peer_ips_s)
                        identify_hdr_s = (
                            f"[{name}-identify-xrealip]\n"
                            f"type=identify\n"
                            f"endpoint={name}\n"
                            f"match_header=X-Real-IP: /^({xreal_re_s})$/\n\n"
                        )
                else:
                    identify_extra_s += "match=10.200.0.1\n"
                    tp_hp_s = []
                    if did:
                        tp_hp_s.append(did.replace("+", r"\+"))
                    if username and username != did:
                        tp_hp_s.append(username.replace("+", r"\+"))
                    if tp_hp_s:
                        identify_hdr_s = (
                            f"[{name}-identify-hdr]\n"
                            f"type=identify\n"
                            f"endpoint={name}\n"
                            f"match_header=To: /({'|'.join(tp_hp_s)})/\n\n"
                        )

            allow_codecs = _norm_codecs(t)
            realm = str(sh.get("realm") or "").strip()
            in_caller_hdr = str(sh.get("inbound_caller_header") or "default").strip()
            out_from_user = str(sh.get("outbound_from_user") or "default").strip()
            out_from_user_custom = str(sh.get("outbound_from_user_custom") or "").strip()
            out_diversion = str(sh.get("outbound_diversion") or "none").strip()
            out_rpid = str(sh.get("outbound_rpid") or "none").strip()
            out_pai = str(sh.get("outbound_pai") or "none").strip()

            send_rpid = "yes" if out_rpid != "none" else "no"
            send_pai = "yes" if out_pai != "none" else "no"
            send_diversion = "yes" if out_diversion != "none" else "no"
            trust_id_in = "yes" if in_caller_hdr in ("rpid", "pai", "ppi", "default") else "no"
            pbx_force_srtp_s = bool((sdata.get("pbx") or {}).get("force_srtp", False))
            trunk_srtp_s = "media_encryption=sdes\n" if (protocol == "tls" or bool(sh.get("srtp_enabled")) or (pbx_force_srtp_s and protocol == "tls")) else ""

            endpoint_from_user = ""
            if out_from_user == "trunk_username" and username:
                endpoint_from_user = username
            elif out_from_user == "trunk_did" and did:
                endpoint_from_user = did
            elif out_from_user == "custom" and out_from_user_custom:
                endpoint_from_user = out_from_user_custom
            elif t_type == "register" and out_from_user == "default" and username:
                endpoint_from_user = username

            endpoint_from_domain = realm if realm else (host if t_type in ("register", "peer") and host != "127.0.0.1" else "")
            realm_line = f"realm={realm}\n" if realm else ""
            contact_user_line = f"contact_user={did}\n" if did else ""

            pjsip_custom_content += f"\n; --- TRUNK: {raw_name} ({t_type}) ---\n"
            if t_type == "register":
                pjsip_custom_content += f"""[{name}-auth]
type=auth
auth_type=userpass
username={username}
password={password}
{realm_line}
[{name}-reg]
type=registration
transport={transport}
outbound_auth={name}-auth
server_uri=sip:{host}:{port}
client_uri=sip:{username}@{host}:{port}
{tunnel_proxy_line_s}{tunnel_reg_line_s}retry_interval=60
expiration=120
auth_rejection_permanent=no
{contact_user_line}
[{name}-aor]
type=aor
contact=sip:{host}:{port}
qualify_frequency=30
qualify_timeout=3.0

[{name}]
type=endpoint
transport={transport}
{trunk_srtp_s}context=from-trunk-{name}
disallow=all
allow={allow_codecs}
aors={name}-aor
outbound_auth={name}-auth
{tunnel_proxy_line_s}direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{media_bind_s}{pjsip_ep_safety_lines}send_rpid={send_rpid}
send_pai={send_pai}
send_diversion={send_diversion}
trust_id_inbound={trust_id_in}
"""
                if endpoint_from_user:
                    pjsip_custom_content += f"from_user={endpoint_from_user}\n"
                if endpoint_from_domain:
                    pjsip_custom_content += f"from_domain={endpoint_from_domain}\n"
                pjsip_custom_content += f"\n{identify_hdr_s}[{name}-identify]\ntype=identify\nendpoint={name}\nmatch={host}\n{identify_extra_s}\n"
            elif t_type == "peer":
                pjsip_custom_content += f"""[{name}-aor]
type=aor
contact=sip:{host}:{port}
qualify_frequency=30
qualify_timeout=3.0

[{name}]
type=endpoint
transport={transport}
{trunk_srtp_s}context=from-trunk-{name}
disallow=all
allow={allow_codecs}
aors={name}-aor
{tunnel_proxy_line_s}direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{media_bind_s}{pjsip_ep_safety_lines}send_rpid={send_rpid}
send_pai={send_pai}
send_diversion={send_diversion}
trust_id_inbound={trust_id_in}
"""
                if endpoint_from_user:
                    pjsip_custom_content += f"from_user={endpoint_from_user}\n"
                if endpoint_from_domain:
                    pjsip_custom_content += f"from_domain={endpoint_from_domain}\n"
                pjsip_custom_content += f"\n{identify_hdr_s}[{name}-identify]\ntype=identify\nendpoint={name}\nmatch={host}\n{identify_extra_s}\n"
            elif t_type == "account":
                acc_user = username or name
                pjsip_custom_content += f"""[{name}-auth]
type=auth
auth_type=userpass
username={acc_user}
password={password}
{realm_line}
[{name}-aor]
type=aor
max_contacts=5
remove_existing=yes
qualify_frequency=30

[{name}]
type=endpoint
transport={transport}
{trunk_srtp_s}context=from-trunk-{name}
disallow=all
allow={allow_codecs}
auth={name}-auth
outbound_auth={name}-auth
aors={name}-aor
direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{pjsip_ep_safety_lines}send_rpid={send_rpid}
send_pai={send_pai}
send_diversion={send_diversion}
trust_id_inbound={trust_id_in}
"""
                if endpoint_from_user:
                    pjsip_custom_content += f"from_user={endpoint_from_user}\n"
                if endpoint_from_domain:
                    pjsip_custom_content += f"from_domain={endpoint_from_domain}\n"
                pjsip_custom_content += "\n"
                if acc_user and acc_user != name:
                    pjsip_custom_content += f"""[{acc_user}]
type=aor
max_contacts=5
remove_existing=yes
qualify_frequency=30

[{acc_user}]
type=endpoint
transport={transport}
{trunk_srtp_s}context=from-trunk-{name}
disallow=all
allow={allow_codecs}
auth={name}-auth
outbound_auth={name}-auth
aors={acc_user}
direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{pjsip_ep_safety_lines}send_rpid={send_rpid}
send_pai={send_pai}
send_diversion={send_diversion}
trust_id_inbound={trust_id_in}
"""
                    if endpoint_from_user:
                        pjsip_custom_content += f"from_user={endpoint_from_user}\n"
                    if endpoint_from_domain:
                        pjsip_custom_content += f"from_domain={endpoint_from_domain}\n"
                    pjsip_custom_content += "\n"

        has_1000_in_users = any(str(u.get("extension") or "").strip() == "1000" and (u.get("is_active", True) is not False) for u in users_list)
        if not has_1000_in_users:
            web_1000 = resolve_user_webphone_sip_username("1000", "")
            sip_1000 = resolve_user_sip_username("1000", "")
            pjsip_custom_content += f"""
; --- DEFAULT WEBRTC & DESKPHONE AGENT: 1000 ---
[{web_1000}]
type=endpoint
context=webrtc_agents
disallow=all
allow={safe_webrtc_allow_s}
dtmf_mode=auto
direct_media=no
force_rport=yes
rewrite_contact=no
rtp_symmetric=yes
{pjsip_ep_safety_lines}webrtc=yes
use_avpf=yes
media_encryption=dtls
dtls_auto_generate_cert=yes
dtls_verify=fingerprint
dtls_setup=actpass
ice_support=yes
media_use_received_transport=yes
send_pai=yes
send_rpid=yes
rpid_immediate=yes
auth={web_1000}-auth
aors={web_1000}
callerid={name_1000} <1000>

[{web_1000}-auth]
type=auth
auth_type=userpass
username={web_1000}
password={pwd_1000}

[{web_1000}]
type=aor
max_contacts=5
remove_existing=yes

[{sip_1000}]
type=endpoint
context=webrtc_agents
disallow=all
allow=ulaw,alaw,g722,g729
direct_media=no
force_rport=yes
rewrite_contact=yes
rtp_symmetric=yes
{pjsip_ep_safety_lines}send_pai=yes
send_rpid=yes
rpid_immediate=yes
auth={sip_1000}-auth
aors={sip_1000}
callerid={name_1000} <1000>

[{sip_1000}-auth]
type=auth
auth_type=userpass
username={sip_1000}
password={pwd_1000}

[{sip_1000}]
type=aor
max_contacts=5
remove_existing=yes
qualify_frequency=30
"""
        pickup_groups_sync = sdata.get("call_pickup_groups", []) if isinstance(sdata, dict) else []

        def _sync_pickup_group_policy(u_obj, ext_val):
            uid_val = u_obj.get("id")
            matched_toks = []
            matched_grps = []
            for idx_pg, pg in enumerate(pickup_groups_sync):
                if not isinstance(pg, dict):
                    continue
                exts = pg.get("extensions") or []
                str_exts = [str(x).strip() for x in exts]
                if (uid_val is not None and (uid_val in exts or str(uid_val).strip() in str_exts)) or (ext_val and ext_val in str_exts):
                    pg_tok = re.sub(r"[^a-zA-Z0-9_-]", "", str(pg.get("id") or f"pg{idx_pg + 1}"))[:24] or f"pg{idx_pg + 1}"
                    if pg_tok not in matched_toks:
                        matched_toks.append(pg_tok)
                    matched_grps.append(pg)
            if not matched_grps:
                return {"pg_names": "", "cisco_alert_value": "from,to", "alert_delay_sec": 5}
            vis_on = any(g.get("visual_alert", True) is not False for g in matched_grps)
            aud_on = any(bool(g.get("audio_alert", False)) for g in matched_grps)
            delays = []
            for g in matched_grps:
                try:
                    dr = g.get("alert_delay_sec")
                    dv = 5 if dr is None or dr == "" else int(dr)
                except Exception:
                    dv = 5
                delays.append(max(0, min(30, dv)))
            parts = []
            if vis_on:
                parts.extend(["from", "to"])
            if aud_on:
                parts.append("beep")
            return {
                "pg_names": ",".join(matched_toks),
                "cisco_alert_value": ",".join(parts) if parts else "none",
                "alert_delay_sec": min(delays) if delays else 5,
            }

        seen_exts = set()
        seen_sip_eps = set()
        chan_sip_blocks_s = []
        seen_csip_peers_s = set()
        sccp_line_blocks_s = []
        seen_sccp_lines_s = set()
        sccp_device_blocks_s = []
        seen_sccp_devices_s = set()
        all_desk_cfgs_s = sdata.get("user_deskphone_configs", {}) if isinstance(sdata.get("user_deskphone_configs"), dict) else {}
        if not has_1000_in_users:
            seen_sip_eps.add("1000")
            seen_sip_eps.add(resolve_user_webphone_sip_username("1000", "").lower())
            seen_sip_eps.add(resolve_user_sip_username("1000", "").lower())
        for u in users_list:
            is_act = u.get("is_active") if "is_active" in u else True
            if not is_act:
                continue
            ext = str(u.get("extension", "")).strip()
            u_tid_s = str(u.get("tenant_id") or "tenant-default").strip() or "tenant-default"
            ext_t_key_s = (u_tid_s, ext)
            if not ext or ext_t_key_s in seen_exts:
                continue
            seen_exts.add(ext_t_key_s)
            seen_sip_eps.add(ext.lower())
            tenant_var_line_s = f"set_var=NORNIA_TENANT_ID={u_tid_s}\n" if u_tid_s else ""
            pwd = resolve_secure_sip_password(ext, u.get("sip_password") or "")
            name = u.get("full_name") or u.get("username") or ext
            try:
                max_act = max(1, min(5, int(u.get("max_activations") or 1)))
            except Exception:
                max_act = 1
            pg_pol_s = _sync_pickup_group_policy(u, ext)
            pg_names = pg_pol_s["pg_names"]
            pg_lines = f"named_call_group={pg_names}\nnamed_pickup_group={pg_names}\n" if pg_names else ""
            safe_nm = str(name or ext).replace('"', "").replace("<", "").replace(">", "").replace(";", "").strip() or ext

            pjsip_custom_content += f"\n; --- USER: {safe_nm} ({ext}) ---\n"

            try:
                from backend.services.autoprovision_service import normalize_user_sip_devices as _sync_norm_devs
                ap_all_s = sdata.get("autoprovision") if isinstance(sdata, dict) and isinstance(sdata.get("autoprovision"), list) else []
                dp_all_s = sdata.get("user_deskphone_configs") if isinstance(sdata, dict) and isinstance(sdata.get("user_deskphone_configs"), dict) else {}
                dev_items = _sync_norm_devs(u, ap_all_s, dp_all_s, fallback_password_fn=resolve_secure_sip_password)
            except Exception:
                raw_devs = u.get("sip_devices")
                if isinstance(raw_devs, str):
                    try:
                        raw_devs = json.loads(raw_devs)
                    except Exception:
                        raw_devs = None
                cti_c = u.get("cti_config") if isinstance(u.get("cti_config"), dict) else {}
                exp_empty = bool(cti_c.get("sip_devices_empty")) and isinstance(raw_devs, list) and len(raw_devs) == 0

                dev_items = []
                if isinstance(raw_devs, list) and len(raw_devs) > 0:
                    dev_items = [d for d in raw_devs if isinstance(d, dict)]
                elif not exp_empty:
                    sip_u_fb = resolve_user_sip_username(ext, u.get("sip_username") or "")
                    if sip_u_fb:
                        dev_items = [{
                            "name": "Masa Telefonu 1",
                            "device_type": "desk_phone",
                            "sip_username": sip_u_fb,
                            "sip_password": pwd,
                            "max_activations": max_act,
                            "transport": u.get("transport") or "UDP",
                            "codecs": ["g722", "alaw", "ulaw", "g729"],
                            "dtmf_mode": "rfc4733",
                            "is_active": True,
                        }]

                has_web_dev_sync = any(str(d.get("device_type") or "").strip().lower() == "web_phone" for d in dev_items)
                if not has_web_dev_sync:
                    dev_items = [{
                        "name": "Web Telefonu",
                        "device_type": "web_phone",
                        "sip_username": resolve_user_webphone_sip_username(ext, ""),
                        "sip_password": pwd,
                        "max_activations": 5,
                        "transport": "WSS",
                        "is_active": True,
                    }] + dev_items

            for d_idx, dev_obj in enumerate(dev_items):
                if dev_obj.get("is_active") is False:
                    continue
                d_type_s = str(dev_obj.get("device_type") or "desk_phone").strip().lower()
                if d_type_s == "virtual_subscriber":
                    continue
                if d_type_s == "web_phone":
                    d_su = resolve_user_webphone_sip_username(ext, dev_obj.get("sip_username") or "")
                else:
                    d_su = re.sub(r"[^a-zA-Z0-9_.-]", "", str(dev_obj.get("sip_username") or "").strip())
                if not d_su or d_su == ext or d_su.isdigit() or d_su.lower() in seen_sip_eps:
                    continue
                seen_sip_eps.add(d_su.lower())
                d_pwd = resolve_secure_sip_password(ext, dev_obj.get("sip_password") or pwd)
                esc_dpwd = str(d_pwd or "").replace("\r", "").replace("\n", "").replace(";", "\\;")
                d_label = str(dev_obj.get("name") or f"SIP Cihazi {d_idx + 1}").strip().replace('"', "").replace(";", "")

                if d_type_s == "web_phone":
                    try:
                        w_max = max(5, min(10, int(dev_obj.get("max_activations") or 5)))
                    except Exception:
                        w_max = 5
                    pjsip_custom_content += f"""
; Web Phone: {d_label} ({d_su}) -> Ext {ext}
[{d_su}]
type=endpoint
context=webrtc_agents
disallow=all
allow={safe_webrtc_allow_s}
dtmf_mode=auto
direct_media=no
force_rport=yes
rewrite_contact=no
rtp_symmetric=yes
{pjsip_ep_safety_lines}webrtc=yes
use_avpf=yes
media_encryption=dtls
dtls_auto_generate_cert=yes
dtls_verify=fingerprint
dtls_setup=actpass
ice_support=yes
media_use_received_transport=yes
send_pai=yes
send_rpid=yes
rpid_immediate=yes
{pg_lines}auth={d_su}-auth
aors={d_su}
callerid="{safe_nm}" <{ext}>

[{d_su}-auth]
type=auth
auth_type=userpass
username={d_su}
password={esc_dpwd}

[{d_su}]
type=aor
max_contacts={w_max}
remove_existing=yes
"""
                    continue

                try:
                    d_max = max(1, min(10, int(dev_obj.get("max_activations") or 1)))
                except Exception:
                    d_max = 1
                d_codecs_raw = dev_obj.get("codecs")
                d_allow_raw = _norm_codecs({"codecs": d_codecs_raw}) if d_codecs_raw else "g722,alaw,ulaw,g729"
                d_allow_parts = [
                    c.strip() for c in d_allow_raw.split(",")
                    if c.strip() and (c.strip() != "opus" or has_codec_opus_s) and (c.strip() != "g729" or has_codec_g729_s)
                ]
                d_allow = ",".join(d_allow_parts) if d_allow_parts else "g722,alaw,ulaw"
                d_dtmf = str(dev_obj.get("dtmf_mode") or "rfc4733").strip().lower()
                if d_dtmf not in ("rfc4733", "info", "inband"):
                    d_dtmf = "rfc4733"
                d_driver = str(dev_obj.get("sip_driver") or "pjsip").strip().lower()
                if d_driver in ("sccp", "chan_sccp", "cisco_sccp"):
                    sccp_mac_clean = re.sub(r"[^0-9A-Fa-f]", "", str(dev_obj.get("mac") or ""))
                    sccp_ext_s = ext or d_su
                    if sccp_ext_s and sccp_ext_s not in seen_sccp_lines_s:
                        seen_sccp_lines_s.add(sccp_ext_s)
                        sccp_pg_s = f"namedcallgroup = {pg_names}\nnamedpickupgroup = {pg_names}\n" if pg_names else ""
                        sccp_line_blocks_s.append(
                            f"; --- CISCO SCCP LINE: {safe_nm} ({sccp_ext_s}) ---\n"
                            f"[{sccp_ext_s}]\n"
                            f"type = line\n"
                            f"label = {safe_nm[:24]}\n"
                            f"description = Line {sccp_ext_s}\n"
                            f"mailbox = {sccp_ext_s}@default\n"
                            f"cid_name = {safe_nm}\n"
                            f"cid_num = {sccp_ext_s}\n"
                            f"accountcode = {sccp_ext_s}\n"
                            f"directed_pickup = on\n"
                            f"directed_pickup_context = webrtc_agents\n"
                            f"pickup_modeanswer = yes\n"
                            f"context = webrtc_agents\n"
                            f"incominglimit = 5\n"
                            f"busytrigger = 5\n"
                            f"transfer = on\n"
                            f"vmnum = *97\n"
                            f"musicclass = default\n"
                            f"language = tr\n"
                            f"echocancel = on\n"
                            f"silencesuppression = off\n"
                            f"dnd = reject\n"
                            f"{sccp_pg_s}"
                        )
                    if len(sccp_mac_clean) == 12:
                        sep_id_s = f"SEP{sccp_mac_clean.upper()}"
                        if sep_id_s not in seen_sccp_devices_s:
                            seen_sccp_devices_s.add(sep_id_s)
                            raw_ms = str(dev_obj.get("model") or "7960").strip()
                            m_ds = re.search(r"(\d{4})", raw_ms)
                            sccp_dt_s = m_ds.group(1) if m_ds else "7960"
                            dss_s = dev_obj.get("dss_keys") if isinstance(dev_obj.get("dss_keys"), list) else []
                            if not dss_s and sccp_ext_s and isinstance(all_desk_cfgs_s.get(sccp_ext_s), dict):
                                dss_s = all_desk_cfgs_s[sccp_ext_s].get("dss_keys") or []
                            exp_ls = dev_obj.get("expansion_modules") if isinstance(dev_obj.get("expansion_modules"), list) else []
                            if not exp_ls and sccp_ext_s and isinstance(all_desk_cfgs_s.get(sccp_ext_s), dict):
                                exp_ls = all_desk_cfgs_s[sccp_ext_s].get("expansion_modules") or []

                            _slots_s_map = {
                                "7911": 1,
                                "6921": 2, "7940": 2, "7941": 2, "7942": 2, "7945": 2,
                                "6941": 4, "6945": 4, "8941": 4, "8945": 4,
                                "8961": 5,
                                "7925": 6, "7960": 6, "7961": 6, "7962": 6, "7965": 6,
                                "7970": 8, "7975": 8,
                            }
                            sccp_slots_s = _slots_s_map.get(sccp_dt_s, 6)

                            def _fmt_btn_s(k_obj: dict) -> str:
                                dk_type = str(k_obj.get("type") or "none").strip().lower()
                                dk_lbl = re.sub(r"[,;\r\n]+", " ", str(k_obj.get("label") or "")).strip()[:20]
                                dk_val = re.sub(r"[^0-9A-Za-z*#+_-]", "", str(k_obj.get("value") or "")).strip()
                                if dk_type == "blf" and dk_val:
                                    return f"button = speeddial,{dk_lbl or dk_val},{dk_val},{dk_val}@webrtc_agents"
                                if dk_type == "boss_secretary":
                                    _bs_ext_d = re.sub(r"[^0-9]", "", dk_val) or ext
                                    _bs_code = f"*74{_bs_ext_d}"
                                    return f"button = speeddial,{dk_lbl or f'Kalkan {_bs_ext_d}'},{_bs_code},{_bs_code}@webrtc_agents"
                                if dk_type in ("speed_dial", "park", "intercom", "voicemail", "forward") and (dk_val or dk_type == "voicemail"):
                                    eff_dv = dk_val or "*97"
                                    return f"button = speeddial,{dk_lbl or eff_dv},{eff_dv}"
                                return "button = empty"

                            dss_by_slot_s = {
                                int(dk.get("key_index") or 0): dk
                                for dk in dss_s
                                if isinstance(dk, dict) and int(dk.get("key_index") or 0) >= 2
                            }
                            btn_ls = [f"button = line, {sccp_ext_s}"]
                            if exp_ls:
                                for sl_i in range(2, sccp_slots_s + 1):
                                    btn_ls.append(_fmt_btn_s(dss_by_slot_s[sl_i]) if sl_i in dss_by_slot_s else "button = empty")
                            else:
                                for sl_i in sorted(dss_by_slot_s.keys()):
                                    if sl_i <= sccp_slots_s:
                                        btn_ls.append(_fmt_btn_s(dss_by_slot_s[sl_i]))

                            addon_s_list = []
                            if exp_ls and sccp_dt_s.startswith("79"):
                                for em_s in exp_ls[:2]:
                                    if not isinstance(em_s, dict):
                                        continue
                                    em_m_u = str(em_s.get("model") or "").upper()
                                    if "7916" in em_m_u:
                                        em_c_s, em_t_s = "7916", 24
                                    elif "7914" in em_m_u:
                                        em_c_s, em_t_s = "7914", 14
                                    elif "7915" in em_m_u or sccp_dt_s in ("7962", "7965", "7975"):
                                        em_c_s, em_t_s = "7915", 24
                                    else:
                                        em_c_s, em_t_s = "7914", 14
                                    addon_s_list.append(f"addon = {em_c_s}")
                                    em_k_map = {
                                        int(ek.get("key_index") or 0): ek
                                        for ek in (em_s.get("keys") or [])
                                        if isinstance(ek, dict) and 1 <= int(ek.get("key_index") or 0) <= em_t_s
                                    }
                                    for ek_i in range(1, em_t_s + 1):
                                        btn_ls.append(_fmt_btn_s(em_k_map[ek_i]) if ek_i in em_k_map else "button = empty")
                            addon_ls = ("\n".join(addon_s_list) + "\n") if addon_s_list else ""
                            sccp_ka_s = 30 if sccp_dt_s in ("7925", "7921", "7926") else 60
                            _sk_map_s = {
                                "new_call": "newcall", "newcall": "newcall",
                                "forward": "cfwdall", "cfwdall": "cfwdall",
                                "redial": "redial",
                                "pickup": "pickup", "gpickup": "gpickup",
                                "dnd": "dnd", "callback": "callback", "meetme": "meetme",
                            }
                            _raw_sk_s = dev_obj.get("soft_keys") if isinstance(dev_obj.get("soft_keys"), list) else []
                            if not _raw_sk_s and sccp_ext_s and isinstance(all_desk_cfgs_s.get(sccp_ext_s), dict):
                                _raw_sk_s = all_desk_cfgs_s[sccp_ext_s].get("soft_keys") or []
                            _sorted_sk_s = sorted([x for x in _raw_sk_s if isinstance(x, dict)], key=lambda x: int(x.get("key_index") or 99))
                            _types_sk_s = [str(x.get("type") or "").strip().lower() for x in _sorted_sk_s]
                            if _types_sk_s[:4] == ["history", "directory", "forward", "menu"]:
                                _mapped_sk_s = ["newcall", "cfwdall", "redial", "pickup"]
                            else:
                                _mapped_sk_s = []
                                for _ts in _types_sk_s:
                                    _mt = _sk_map_s.get(_ts)
                                    if _mt and _mt not in _mapped_sk_s:
                                        _mapped_sk_s.append(_mt)
                                if not _mapped_sk_s:
                                    _mapped_sk_s = ["newcall", "cfwdall", "redial", "pickup"]
                                elif "newcall" not in _mapped_sk_s:
                                    _mapped_sk_s.insert(0, "newcall")
                            _mapped_sk_s = _mapped_sk_s[:4]
                            # chan_sccp truncates softkeyset names to 15 chars — keep <= 11 chars
                            _sk_name_s = f"sk_{sccp_mac_clean[-8:].lower()}"
                            sccp_device_blocks_s.append(
                                f"; --- CISCO SCCP SOFTKEYSET: {_sk_name_s} ({sccp_ext_s}) ---\n"
                                f"[{_sk_name_s}]\n"
                                f"type = softkeyset\n"
                                f"onhook = {','.join(_mapped_sk_s)}\n"
                                f"connected = hold,endcall,transfer,park,meetme,idivert\n"
                                f"onhold = resume,newcall,endcall,transfer,dirtrfr,meetme\n"
                                f"ringin = answer,endcall,idivert\n"
                                f"offhook = redial,endcall,cfwdall,pickup,gpickup\n"
                                f"conntrans = hold,endcall,transfer,park,dirtrfr\n"
                                f"digitsfoll = back,dial,endcall\n"
                                f"connconf = hold,endcall,conflist,meetme\n"
                                f"ringout = empty,endcall,transfer\n"
                                f"offhookfeat = redial,endcall\n"
                                f"onhint = pickup,barge\n\n"
                                f"; --- CISCO SCCP DEVICE: {d_label} ({sccp_ext_s}) ---\n"
                                f"[{sep_id_s}]\n"
                                f"type = device\n"
                                f"description = {sccp_ext_s}\n"
                                f"devicetype = {sccp_dt_s}\n"
                                f"softkeyset = {_sk_name_s}\n"
                                f"{addon_ls}"
                                f"keepalive = {sccp_ka_s}\n"
                                f"transfer = on\n"
                                f"park = on\n"
                                f"cfwdall = on\n"
                                f"cfwdbusy = on\n"
                                f"cfwdnoanswer = on\n"
                                f"deny = 0.0.0.0/0.0.0.0\n"
                                f"permit = 0.0.0.0/0.0.0.0\n"
                                f"dndFeature = on\n"
                                f"nat = auto\n"
                                f"directrtp = off\n"
                                f"earlyrtp = progress\n"
                                f"private = on\n"
                                f"mwilamp = on\n"
                                f"mwioncall = off\n"
                                f"callhistory_answered_elsewhere = Ignore\n"
                                + "\n".join(btn_ls)
                                + "\n"
                            )
                    continue
                if d_driver in ("chan_sip", "sip", "cisco_sip"):
                    csip_dtmf_s = "rfc2833" if d_dtmf == "rfc4733" else d_dtmf
                    csip_tr_raw_s = str(dev_obj.get("transport") or "TCP").strip().upper()
                    csip_tr_s = "udp,tcp" if csip_tr_raw_s == "UDP" else "tcp,udp"
                    csip_allow_lines_s = "\n".join([f"allow={c.strip()}" for c in d_allow.split(",") if c.strip()])
                    csip_pg_s = (
                        f"namedcallgroup={pg_names}\n"
                        f"namedpickupgroup={pg_names}\n"
                        f"cisco_pickupnotify_alert={pg_pol_s['cisco_alert_value']}\n"
                        f"cisco_pickupnotify_timer={pg_pol_s['alert_delay_sec']}\n"
                    ) if pg_names else ""
                    csip_pid_s = ext if (ext and ext not in seen_csip_peers_s) else d_su
                    seen_csip_peers_s.add(csip_pid_s)
                    # Collect all BLF targets for Cisco UseCallManager `subscribe=ext1,ext2`
                    _ap_list_blf_s = sdata.get("autoprovision") if isinstance(sdata, dict) and isinstance(sdata.get("autoprovision"), list) else []
                    _dp_dict_blf_s = sdata.get("user_deskphone_configs") if isinstance(sdata, dict) and isinstance(sdata.get("user_deskphone_configs"), dict) else {}
                    _disk_u_blf_s = next(
                        (
                            _du_x for _du_x in (sdata.get("users") or [])
                            if isinstance(_du_x, dict) and str(_du_x.get("extension") or "").strip() == ext
                        ),
                        None,
                    )
                    try:
                        from backend.services.autoprovision_service import collect_cisco_blf_subscribe_targets as _collect_blf_sync
                        csip_blf_s = _collect_blf_sync(
                            dev_obj,
                            ext=ext,
                            dev_su=d_su,
                            autoprovision_list=_ap_list_blf_s,
                            deskphone_configs=_dp_dict_blf_s,
                            disk_user_devs=_disk_u_blf_s.get("sip_devices") if isinstance(_disk_u_blf_s, dict) else None,
                        )
                    except Exception:
                        csip_blf_s = []
                        def _scan_blf_fb(k_l):
                            for _bk in (k_l or []):
                                if isinstance(_bk, dict) and str(_bk.get("type") or "").strip().lower() in ("blf", "blf_speeddial", "blf_park"):
                                    _bv = re.sub(r"[^0-9A-Za-z_*#-]", "", str(_bk.get("value") or "").strip())
                                    if _bv and _bv not in csip_blf_s:
                                        csip_blf_s.append(_bv)
                        _scan_blf_fb(dev_obj.get("dss_keys"))
                        for _em in (dev_obj.get("expansion_modules") or []):
                            if isinstance(_em, dict):
                                _scan_blf_fb(_em.get("keys"))
                        _d_mac_hex_s = re.sub(r"[^a-f0-9]", "", str(dev_obj.get("mac") or "").lower())
                        for _apv_s in _ap_list_blf_s:
                            if isinstance(_apv_s, dict):
                                _ap_mh_s = re.sub(r"[^a-f0-9]", "", str(_apv_s.get("mac") or "").lower())
                                if (_d_mac_hex_s and _ap_mh_s == _d_mac_hex_s) or (d_su and str(_apv_s.get("sip_username") or "") == d_su):
                                    _scan_blf_fb(_apv_s.get("dss_keys"))
                        for _dpv_s in _dp_dict_blf_s.values():
                            if isinstance(_dpv_s, dict):
                                _dp_mh_s = re.sub(r"[^a-f0-9]", "", str(_dpv_s.get("mac") or "").lower())
                                if (_d_mac_hex_s and _dp_mh_s == _d_mac_hex_s) or (d_su and str(_dpv_s.get("sip_username") or "") == d_su):
                                    _scan_blf_fb(_dpv_s.get("dss_keys"))
                    csip_sub_line_s = f"subscribe={','.join(csip_blf_s)}\n" if csip_blf_s else ""
                    csip_qual_s = "no" if (bool(dev_obj.get("remote_access", False)) or os.path.isfile("/etc/wireguard/wg-nornia.conf")) else "yes"
                    def _sync_tunnel_allowed(_u_dict):
                        if not isinstance(_u_dict, dict):
                            return True
                        _exp_t = _u_dict.get("allow_tunnel_access")
                        if _exp_t is None:
                            _cpp_t = _u_dict.get("call_panel_prefs") if isinstance(_u_dict.get("call_panel_prefs"), dict) else {}
                            _sec_t = _cpp_t.get("securityPolicy") if isinstance(_cpp_t.get("securityPolicy"), dict) else {}
                            _exp_t = _sec_t.get("allow_tunnel_access")
                        if _exp_t is False:
                            return False
                        if _exp_t is True:
                            return True
                        _utid = str(_u_dict.get("tenant_id") or "tenant-default").strip() or "tenant-default"
                        _t_list = sdata.get("tenants") if isinstance(sdata, dict) else []
                        _mt = next((t for t in (_t_list or []) if isinstance(t, dict) and str(t.get("id") or "") == _utid), None)
                        if not _mt and _utid in ("tenant-default", "default") and _t_list:
                            _mt = _t_list[0]
                        if isinstance(_mt, dict) and _mt.get("max_tunnel_users") is not None:
                            try:
                                return int(_mt.get("max_tunnel_users")) >= 9999
                            except Exception:
                                pass
                        return True
                    csip_tunnel_acl_s = "permit=0.0.0.0/0.0.0.0\ndeny=10.200.0.0/255.255.0.0\n" if not _sync_tunnel_allowed(_disk_u_blf_s) else ""
                    chan_sip_blocks_s.append(
                        f"; --- CISCO / chan_sip DEVICE: {d_label} ({ext} | contact={d_su}) ---\n"
                        f"[{csip_pid_s}]\n"
                        f"type=friend\n"
                        f"defaultuser={csip_pid_s}\n"
                        f"host=dynamic\n"
                        f"secret={esc_dpwd}\n"
                        f"context=webrtc_agents\n"
                        f"callerid=\"{safe_nm}\" <{ext}>\n"
                        f"mailbox={ext}@default\n"
                        f"disallow=all\n"
                        f"{csip_allow_lines_s}\n"
                        f"dtmfmode={csip_dtmf_s}\n"
                        f"transport={csip_tr_s}\n"
                        f"directmedia=no\n"
                        f"nat=force_rport,comedia\n"
                        f"qualify={csip_qual_s}\n"
                        f"callcounter=yes\n"
                        f"allowtransfer=yes\n"
                        f"call-limit=6\n"
                        f"busylevel=3\n"
                        f"sendrpid=rpid\n"
                        f"trustrpid=yes\n"
                        f"rpid_update=yes\n"
                        f"rpid_immediate=yes\n"
                        f"send_diversion=yes\n"
                        f"subscribecontext=webrtc_agents\n"
                        f"cisco_usecallmanager=yes\n"
                        f"dndbusy=yes\n"
                        f"{csip_sub_line_s}"
                        f"{csip_pg_s}"
                        f"{csip_tunnel_acl_s}"
                    )
                    continue
                d_is_remote = bool(dev_obj.get("remote_access", False))
                pbx_force_srtp_dev_s = bool((sdata.get("pbx") or {}).get("force_srtp", False))
                explicit_d_tr = str(dev_obj.get("transport") or "").strip().upper()
                if explicit_d_tr == "TLS" or (pbx_force_srtp_dev_s and has_ast_cert):
                    d_tr_raw = "TLS"
                elif d_is_remote:
                    d_tr_raw = "UDP"
                else:
                    d_tr_raw = explicit_d_tr or "UDP"
                if d_tr_raw == "TLS" and has_ast_cert:
                    d_tr_line = "transport=transport-tls\nmedia_encryption=sdes\n"
                elif custom_bind_map_s:
                    # Multi-VLAN /30 mode: omit explicit transport so deskphones work over BOTH local LAN and wg-nornia (10.200.x.y)
                    d_tr_line = "media_encryption=sdes\n" if pbx_force_srtp_dev_s else ""
                elif d_tr_raw in ("TCP", "TLS"):
                    d_tr_line = "transport=transport-tcp\n" + ("media_encryption=sdes\n" if pbx_force_srtp_dev_s else "")
                else:
                    d_tr_line = "transport=transport-udp\n" + ("media_encryption=sdes\n" if pbx_force_srtp_dev_s else "")

                d_rewrite_contact = "no" if (d_is_remote or os.path.isfile("/etc/wireguard/wg-nornia.conf")) else "yes"
                pjsip_custom_content += f"""
; SIP Device: {d_label} ({d_su}) -> Ext {ext}
[{d_su}]
type=endpoint
{d_tr_line}context=webrtc_agents
disallow=all
allow={d_allow}
dtmf_mode={d_dtmf}
direct_media=no
force_rport=yes
rewrite_contact={d_rewrite_contact}
rtp_symmetric=yes
{pjsip_ep_safety_lines}media_use_received_transport=yes
send_pai=yes
send_rpid=yes
rpid_immediate=yes
mailboxes={ext}@default
{pg_lines}{tenant_var_line_s}auth={d_su}-auth
aors={d_su}
callerid="{safe_nm}" <{ext}>

[{d_su}-auth]
type=auth
auth_type=userpass
username={d_su}
password={esc_dpwd}

[{d_su}]
type=aor
max_contacts={d_max}
remove_existing=yes
support_path=yes
qualify_frequency=30
mailboxes={ext}@default
"""

        # Ensure pjsip_notify.conf exists for Check-Sync & Reboot NOTIFY actions
        pjsip_notify_path = "/etc/asterisk/pjsip_notify.conf"
        pjsip_notify_content = """; ==========================================
; AIDA PBX SIP NOTIFY Custom Events (Check-Sync / Reboot)
; ==========================================
[check-sync]
Event=>check-sync

[reboot-yealink]
Event=>check-sync;reboot=true

[yealink-check-sync]
Event=>check-sync;reboot=false

[yealink-reboot]
Event=>check-sync;reboot=true

[grandstream-check-sync]
Event=>check-sync

[fanvil-check-sync]
Event=>check-sync;reboot=false

[fanvil-reboot]
Event=>check-sync;reboot=true

[snom-check-sync]
Event=>check-sync;reboot=false
"""
        try:
            with open(pjsip_notify_path, "w", encoding="utf-8") as nf:
                nf.write(pjsip_notify_content)
            os.chmod(pjsip_notify_path, 0o644)
        except Exception:
            pass

        # Save local copy in asterisk_config/pjsip_custom.conf and write to /etc/asterisk/pjsip_custom.conf if present
        local_pjsip_custom = os.path.join(os.path.dirname(BASE_DIR), "asterisk_config", "pjsip_custom.conf")
        try:
            os.makedirs(os.path.dirname(local_pjsip_custom), exist_ok=True)
            with open(local_pjsip_custom, "w", encoding="utf-8") as lpf:
                lpf.write(pjsip_custom_content)
        except Exception:
            pass

        if os.path.exists("/etc/asterisk"):
            pjsip_custom_path = "/etc/asterisk/pjsip_custom.conf"
            with open(pjsip_custom_path, "w", encoding="utf-8") as pf:
                pf.write(pjsip_custom_content)
            try:
                os.chmod(pjsip_custom_path, 0o644)
            except Exception:
                pass
            print(f"[Sync Script] pjsip_custom.conf yazıldı -> {pjsip_custom_path}")

            # Clean and reset /etc/asterisk/pjsip.conf to cleanly include pjsip_custom.conf
            pjsip_main = "/etc/asterisk/pjsip.conf"
            clean_pjsip_main = """; ==========================================
; Asterisk PJSIP Main Configuration
; ==========================================
#include /etc/asterisk/pjsip_custom.conf
"""
            if os.path.isfile("/etc/asterisk/pjsip_nornia_loadtest.conf"):
                clean_pjsip_main += "#include /etc/asterisk/pjsip_nornia_loadtest.conf\n"
            if os.path.isfile("/etc/asterisk/pjsip_nornia_wptest.conf"):
                clean_pjsip_main += "#include /etc/asterisk/pjsip_nornia_wptest.conf\n"
            with open(pjsip_main, "w", encoding="utf-8") as f:
                f.write(clean_pjsip_main)
            try:
                os.chmod(pjsip_main, 0o644)
            except Exception:
                pass
            print("[Sync Script] /etc/asterisk/pjsip.conf temizlendi ve #include pjsip_custom.conf eklendi.")

            # Sync chan_sip (Cisco Enterprise UseCallManager BLF on Port 5160)
            sip_custom_s_content = (
                "; ==========================================\n"
                "; DINAMIK OLARAK OLUSTURULAN chan_sip (CISCO BLF / USECALLMANAGER - PORT 5160)\n"
                "; ==========================================\n\n"
                + "\n".join(chan_sip_blocks_s)
            )
            try:
                local_sip_c = os.path.join(os.path.dirname(BASE_DIR), "asterisk_config", "sip_custom.conf")
                with open(local_sip_c, "w", encoding="utf-8") as lsf:
                    lsf.write(sip_custom_s_content)
            except Exception:
                pass
            try:
                with open("/etc/asterisk/sip_custom.conf", "w", encoding="utf-8") as esf:
                    esf.write(sip_custom_s_content)
                os.chmod("/etc/asterisk/sip_custom.conf", 0o644)
                if chan_sip_blocks_s:
                    if os.path.isfile("/etc/asterisk/sip.conf") and not os.path.isfile("/etc/asterisk/sip.conf.orig"):
                        try:
                            import shutil as _sh_cs
                            _sh_cs.copy2("/etc/asterisk/sip.conf", "/etc/asterisk/sip.conf.orig")
                        except Exception:
                            pass
                    nat_ext_sip_s = f"externaddr={extern_ip}\n" if (nat_enabled and extern_ip) else ""
                    sip_gen_qual_s = "no" if os.path.isfile("/etc/wireguard/wg-nornia.conf") else "yes"
                    clean_sip_main_s = f"""; ==========================================
; Asterisk chan_sip Main Configuration (Cisco Enterprise BLF — Port 5160)
; ==========================================
[general]
context=webrtc_agents
allowoverlap=no
udpbindaddr=0.0.0.0:5160
tcpenable=yes
tcpbindaddr=0.0.0.0:5160
transport=tcp,udp
srvlookup=yes
callcounter=yes
allowtransfer=yes
allowsubscribe=yes
subscribecontext=webrtc_agents
notifyringing=yes
notifyhold=yes
notifycid=yes
limitonpeers=yes
sendrpid=rpid
trustrpid=yes
rpid_update=yes
rpid_immediate=yes
send_diversion=yes
cisco_usecallmanager=yes
supportpath=yes
match_auth_username=yes
alwaysauthreject=yes
nat=force_rport,comedia
directmedia=no
qualify={sip_gen_qual_s}
qualifyfreq=30
{nat_ext_sip_s}localnet=10.0.0.0/8
localnet=172.16.0.0/12
localnet=192.168.0.0/16
localnet=10.200.0.0/16

#include /etc/asterisk/sip_custom.conf
"""
                    with open("/etc/asterisk/sip.conf", "w", encoding="utf-8") as smf:
                        smf.write(clean_sip_main_s)
                    os.chmod("/etc/asterisk/sip.conf", 0o644)
                    if os.path.isfile("/etc/asterisk/modules.conf"):
                        try:
                            with open("/etc/asterisk/modules.conf", "r", encoding="utf-8") as fmcs:
                                mcs_txt = fmcs.read()
                            mcs_new = re.sub(r"(?m)^\s*noload\s*=>\s*chan_sip\.so\b", "; noload => chan_sip.so ; enabled by Nornia Cisco BLF", mcs_txt)
                            if mcs_new != mcs_txt:
                                with open("/etc/asterisk/modules.conf", "w", encoding="utf-8") as fmcs_w:
                                    fmcs_w.write(mcs_new)
                        except Exception:
                            pass
                    print(f"[Sync Script] chan_sip (Port 5160, {len(chan_sip_blocks_s)} Cisco cihaz) güncellendi.")
            except Exception as e_cs_s:
                print(f"[Sync Script] chan_sip yazma uyarısı: {e_cs_s}")

            # Sync chan_sccp (Cisco Skinny / SCCP on Port 2000)
            sccp_custom_s_content = (
                "; ==========================================\n"
                "; DINAMIK OLARAK OLUSTURULAN chan_sccp (CISCO SKINNY / SCCP - PORT 2000)\n"
                "; ==========================================\n\n"
                + "\n".join(sccp_line_blocks_s)
                + ("\n" if sccp_line_blocks_s and sccp_device_blocks_s else "")
                + "\n".join(sccp_device_blocks_s)
            )
            try:
                local_sccp_c = os.path.join(os.path.dirname(BASE_DIR), "asterisk_config", "sccp_custom.conf")
                with open(local_sccp_c, "w", encoding="utf-8") as lsccpf:
                    lsccpf.write(sccp_custom_s_content)
            except Exception:
                pass
            try:
                with open("/etc/asterisk/sccp_custom.conf", "w", encoding="utf-8") as esccpf:
                    esccpf.write(sccp_custom_s_content)
                os.chmod("/etc/asterisk/sccp_custom.conf", 0o644)
                if sccp_device_blocks_s or os.path.isfile("/usr/lib/asterisk/modules/chan_sccp.so"):
                    _sccp_nat_s = nat_cfg if isinstance(nat_cfg, dict) else {}
                    _sccp_ext_s = str(_sccp_nat_s.get("extern_ip") or "").strip() if _sccp_nat_s.get("enabled") else ""
                    _sccp_ext_line_s = (
                        f"externip = {_sccp_ext_s}\n"
                        if _sccp_ext_s and _sccp_ext_s not in ("127.0.0.1", "0.0.0.0", "localhost")
                        else ""
                    )
                    _sccp_extra_ln_s = ""
                    for _ln_i in (_sccp_nat_s.get("local_nets") or []):
                        _ln_v = str(_ln_i or "").strip()
                        if _ln_v and _ln_v not in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "10.0.0.0/255.0.0.0", "172.16.0.0/255.240.0.0", "192.168.0.0/255.255.0.0"):
                            _sccp_extra_ln_s += f"localnet = {_ln_v}\n"
                    with open("/etc/asterisk/sccp.conf", "w", encoding="utf-8") as esccpm:
                        esccpm.write(f"""; ==========================================
; Asterisk chan_sccp Main Configuration (Cisco Skinny / SCCP — Port 2000)
; ==========================================
[general]
debug = none
servername = Nornia
keepalive = 60
context = webrtc_agents
dateformat = D.M.Y
bindaddr = 0.0.0.0
port = 2000
disallow = all
allow = alaw
allow = ulaw
allow = g729
allow = g722
firstdigittimeout = 16
digittimeout = 8
autoanswer_ring_time = 1
autoanswer_tone = Zip
remotehangup_tone = Zip
transfer = on
transfer_tone = 0
transfer_on_hangup = off
dnd_tone = 0x0
callwaiting_tone = Call Waiting Tone
musicclass = default
language = tr
deny = 0.0.0.0/0.0.0.0
permit = 0.0.0.0/0.0.0.0
{_sccp_ext_line_s}localnet = 10.0.0.0/255.0.0.0
localnet = 172.16.0.0/255.240.0.0
localnet = 192.168.0.0/255.255.0.0
{_sccp_extra_ln_s}dndFeature = on
sccp_tos = 0x68
sccp_cos = 4
audio_tos = 0xB8
audio_cos = 6
video_tos = 0x88
video_cos = 5
echocancel = on
silencesuppression = off
private = on
callanswerorder = oldestfirst
pickup_modeanswer = on
nat = auto
directrtp = off
earlyrtp = progress
hotline_enabled = no

#include /etc/asterisk/sccp_custom.conf
""")
                    os.chmod("/etc/asterisk/sccp.conf", 0o644)
                    print(f"[Sync Script] chan_sccp (Port 2000, {len(sccp_line_blocks_s)} hat, {len(sccp_device_blocks_s)} Cisco SCCP cihaz) güncellendi.")
            except Exception as e_sccp_s:
                print(f"[Sync Script] chan_sccp yazma uyarısı: {e_sccp_s}")

        # Always ensure systemd LimitNOFILE=65536 + RuntimeDirectory=asterisk + tmpfiles.d so reboots never lose /run/asterisk/asterisk.ctl
        try:
            if os.path.isdir("/etc/systemd/system"):
                lim_dir = "/etc/systemd/system/asterisk.service.d"
                lim_file = os.path.join(lim_dir, "nornia-limits.conf")
                desired_lim = (
                    "[Service]\n"
                    "LimitNOFILE=65536\n"
                    "TasksMax=infinity\n"
                    "RuntimeDirectory=asterisk\n"
                    "RuntimeDirectoryMode=0755\n"
                    "RuntimeDirectoryPreserve=yes\n"
                )
                cur_lim = ""
                if os.path.isfile(lim_file):
                    with open(lim_file, "r", encoding="utf-8", errors="ignore") as rf:
                        cur_lim = rf.read()
                if "RuntimeDirectory=asterisk" not in cur_lim:
                    os.makedirs(lim_dir, exist_ok=True)
                    with open(lim_file, "w", encoding="utf-8") as lf:
                        lf.write(desired_lim)
                    subprocess.run(["systemctl", "daemon-reload"], check=False, timeout=5.0)
                    print("[Sync Script] Asterisk systemd LimitNOFILE=65536 + RuntimeDirectory=asterisk uygulandı.")
            if os.path.isdir("/etc/tmpfiles.d"):
                tf_path = "/etc/tmpfiles.d/asterisk.conf"
                if not os.path.isfile(tf_path):
                    with open(tf_path, "w", encoding="utf-8") as tf:
                        tf.write("d /run/asterisk 0755 asterisk asterisk -\n")
                    subprocess.run(["systemd-tmpfiles", "--create", tf_path], check=False, timeout=5.0)
        except Exception:
            pass

        ast_reload_timeout = 10.0 if os.path.exists("/etc/asterisk") else 2.0
        subprocess.run(["asterisk", "-rx", "module reload res_pjsip_notify.so"], check=False, timeout=ast_reload_timeout)
        subprocess.run(["asterisk", "-rx", "pjsip reload"], check=False, timeout=ast_reload_timeout)
        subprocess.run(["asterisk", "-rx", "pjsip send register *all"], check=False, timeout=ast_reload_timeout)
        if chan_sip_blocks_s:
            subprocess.run(["asterisk", "-rx", "module load chan_sip.so"], check=False, timeout=ast_reload_timeout)
            subprocess.run(["asterisk", "-rx", "sip reload"], check=False, timeout=ast_reload_timeout)
        if sccp_device_blocks_s or os.path.isfile("/usr/lib/asterisk/modules/chan_sccp.so"):
            subprocess.run(["asterisk", "-rx", "module load chan_sccp.so"], check=False, timeout=ast_reload_timeout)
            subprocess.run(["asterisk", "-rx", "sccp reload"], check=False, timeout=ast_reload_timeout)
        print("[Sync Script] Asterisk PJSIP başarıyla yenilendi (pjsip reload & register).")
    except Exception as e_pjsip:
        print(f"[Sync Script] PJSIP oluşturma hatası: {e_pjsip}")

    # 2. Generate clean extensions_custom.conf with dynamic Call Pickup & Call Forwarding Feature Codes
    pbx_cfg = sdata.get("pbx", {}) if isinstance(sdata.get("pbx"), dict) else {}
    jb_enabled = bool(pbx_cfg.get("jitter_buffer_enabled", False))
    jb_mode = str(pbx_cfg.get("jitter_buffer_mode") or "adaptive").strip().lower()
    if jb_mode not in ("adaptive", "fixed"):
        jb_mode = "adaptive"
    try:
        jb_max_size = max(40, min(600, int(pbx_cfg.get("jitter_buffer_max_size") or 200)))
    except Exception:
        jb_max_size = 200
    try:
        jb_resync = max(200, min(3000, int(pbx_cfg.get("jitter_buffer_resync_threshold") or 1000)))
    except Exception:
        jb_resync = 1000
    if jb_enabled:
        jb_dialplan_line = (
            f"\nsame => n,Set(JITTERBUFFER(adaptive)={jb_max_size},{jb_resync},40)"
            if jb_mode == "adaptive"
            else f"\nsame => n,Set(JITTERBUFFER(fixed)={jb_max_size},{jb_resync})"
        )
    else:
        jb_dialplan_line = ""
    num_plan = pbx_cfg.get("numbering_plan", {}) if isinstance(pbx_cfg.get("numbering_plan"), dict) else {}
    pickup_cfg = num_plan.get("call_pickup", {}) if isinstance(num_plan.get("call_pickup"), dict) else {}
    fwd_cfg = num_plan.get("call_forwarding", {}) if isinstance(num_plan.get("call_forwarding"), dict) else {}
    mon_cfg = num_plan.get("call_monitoring", {}) if isinstance(num_plan.get("call_monitoring"), dict) else {}

    pickup_group = str(pickup_cfg.get("group") or "*8").strip() or "*8"
    pickup_directed = str(pickup_cfg.get("directed") or "**").strip().rstrip("Xx.") or "**"
    if pickup_directed == pickup_group:
        pickup_directed = "**"
    pickup_dir_len = len(pickup_directed)

    fwd_always_pfx = str(fwd_cfg.get("always") or "*21*").strip() or "*21*"
    fwd_busy_pfx = str(fwd_cfg.get("busy") or "*67*").strip() or "*67*"
    fwd_noans_pfx = str(fwd_cfg.get("no_answer") or "*61*").strip() or "*61*"
    fwd_cancel_pfx = str(fwd_cfg.get("cancel") or "#21#").strip() or "#21#"

    mon_listen_pfx = str(mon_cfg.get("listen") or "*551*").strip() or "*551*"
    mon_whisper_pfx = str(mon_cfg.get("whisper") or "*552*").strip() or "*552*"
    mon_barge_pfx = str(mon_cfg.get("barge") or "*553*").strip() or "*553*"
    pbx_feat_sync = num_plan.get("pbx_features", {}) if isinstance(num_plan.get("pbx_features"), dict) else {}
    rec_pause_code = str(pbx_feat_sync.get("recording_pause") or "*9").strip() or "*9"
    call_flip_code = str(pbx_feat_sync.get("call_flip") or "*11").strip() or "*11"
    ai_concierge_code = str(pbx_feat_sync.get("ai_concierge") or "*90").strip() or "*90"

    def _build_chanspy_exten(pat_str: str, mode_str: str, comment_str: str) -> str:
        return f"""; {comment_str} ({pat_str})
exten => {pat_str},1,NoOp(Masa Telefonu Canli Cagri Izleme [{mode_str}]: Arayan=${{CALLERID(num)}}, Kod=${{EXTEN}})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(SPY_RES=${{CURL(http://127.0.0.1:8000/api/calls/resolve_chanspy?caller=${{URIENCODE(${{CALLERID(num)}})}}&exten=${{URIENCODE(${{EXTEN}})}}&mode={mode_str}&channel=${{URIENCODE(${{CHANNEL(name)}})}})}})
same => n,Set(SPY_STATUS=${{CUT(SPY_RES,:,1)}})
same => n,Set(SPY_CHAN=${{CUT(SPY_RES,:,2)}})
same => n,Set(SPY_FLAGS=${{CUT(SPY_RES,:,3)}})
same => n,GotoIf($["${{SPY_STATUS}}"="ALLOW"]?do_spy:deny_spy)
same => n(do_spy),NoOp(ChanSpy Baslatiliyor: Kanal=${{SPY_CHAN}}, Bayraklar=${{SPY_FLAGS}})
same => n,Answer()
same => n,Wait(0.2)
same => n,ChanSpy(${{SPY_CHAN}},${{SPY_FLAGS}})
same => n,Hangup()
same => n(deny_spy),NoOp(ChanSpy Reddedildi veya Aktif Cagri Yok: ${{SPY_RES}})
same => n,Answer()
same => n,Wait(0.2)
same => n,Playback(beeperr)
same => n,Hangup()
"""

    def _build_feat_exten(pat_str: str, comment_str: str) -> str:
        return f"""; {comment_str} ({pat_str})
exten => {pat_str},1,Set(CONNECTEDLINE(num,i)=${{EXTEN}})
same => n,Set(CONNECTEDLINE(name,i)=${{EXTEN}})
same => n,NoOp(Masa Telefonu Ozellik Kodu: Arayan=${{CALLERID(num)}}, Kod=${{EXTEN}})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(FEAT_RES=${{CURL(http://127.0.0.1:8000/api/subscriber/resolve_feature_code?caller=${{URIENCODE(${{CALLERID(num)}})}}&exten=${{URIENCODE(${{EXTEN}})}}&channel=${{URIENCODE(${{CHANNEL(name)}})}})}})
same => n,GotoIf($["${{CUT(FEAT_RES,:,1)}}"="CHANSPY"]?do_feat_spy)
same => n,GotoIf($["${{CUT(FEAT_RES,:,1)}}"="VOICEMAIL_MENU"]?do_vm_menu)
same => n,GotoIf($["${{CUT(FEAT_RES,:,1)}}"="PROFILE_PROMPT"]?do_prof_prompt)
same => n,GotoIf($["${{FEAT_RES}}"="HOTDESK_PROMPT"]?do_hd_prompt)
same => n,Answer()
same => n,Wait(0.3)
same => n,GotoIf($["${{FEAT_RES}}"="REC_PAUSED"]?play_rec_pause)
same => n,GotoIf($["${{FEAT_RES}}"="REC_RESUMED"]?play_rec_resume)
same => n,GotoIf($["${{FEAT_RES}}"="ACTIVATED"]?play_act)
same => n,GotoIf($["${{FEAT_RES}}"="CANCELLED"]?play_canc)
same => n,Playback(beeperr)
same => n,Hangup()
same => n(do_feat_spy),Set(SPY_CHAN=${{CUT(FEAT_RES,:,2)}})
same => n,Set(SPY_FLAGS=${{CUT(FEAT_RES,:,3)}})
same => n,Answer()
same => n,Wait(0.2)
same => n,ChanSpy(${{SPY_CHAN}},${{SPY_FLAGS}})
same => n,Hangup()
same => n(do_vm_menu),Gosub(voicemail_ivr_sub,s,1(${{CUT(FEAT_RES,:,2)}},${{CUT(FEAT_RES,:,3)}}))
same => n,Hangup()
same => n(do_prof_prompt),Gosub(profile_prompt_sub,s,1(${{CUT(FEAT_RES,:,2)}}))
same => n,Hangup()
same => n(do_hd_prompt),Gosub(hotdesk_prompt_sub,s,1)
same => n,Hangup()
same => n(play_rec_pause),Playback(beep)
same => n,Hangup()
same => n(play_rec_resume),Playback(beep)
same => n,Playback(beep)
same => n,Hangup()
same => n(play_act),Playback(/var/spool/asterisk/monitor/tr_yonlendirme_aktif)
same => n,Hangup()
same => n(play_canc),Playback(/var/spool/asterisk/monitor/tr_yonlendirme_iptal)
same => n,Hangup()
"""

    reserved_pats = {pickup_group, f"_{pickup_directed}X.", call_flip_code, ai_concierge_code}
    feat_blocks = []
    seen_pats = set(reserved_pats)

    def _add_chanspy_feat(pat: str, mode_str: str, label: str):
        if not pat or pat in seen_pats:
            return
        seen_pats.add(pat)
        feat_blocks.append(_build_chanspy_exten(pat, mode_str, label))

    def _add_feat(pat: str, label: str):
        if not pat or pat in seen_pats:
            return
        seen_pats.add(pat)
        feat_blocks.append(_build_feat_exten(pat, label))

    for m_pfx, m_mode, m_lbl in [
        (mon_listen_pfx, "listen", "Cagri Dinleme / Fisildama (ChanSpy Listen)"),
        (mon_whisper_pfx, "whisper", "Sufle Verme (ChanSpy Whisper)"),
        (mon_barge_pfx, "barge", "Araya Girme (ChanSpy Barge)"),
    ]:
        _add_chanspy_feat(f"_{m_pfx}.", m_mode, m_lbl)
        if m_pfx.endswith("*") and len(m_pfx.rstrip("*")) >= 2:
            _add_chanspy_feat(f"_{m_pfx.rstrip('*')}X.", m_mode, f"{m_lbl} (Alternatif)")
        _add_chanspy_feat(m_pfx, m_mode, f"{m_lbl} (Genel AI/Aktif Cagri)")

    for pfx, lbl in [
        (fwd_always_pfx, "Her Zaman Yonlendirme"),
        (fwd_busy_pfx, "Mesgulde Yonlendirme"),
        (fwd_noans_pfx, "Zaman Asiminda Yonlendirme"),
    ]:
        _add_feat(f"_{pfx}.", f"{lbl} Aktiflestirme")
        if pfx.endswith("*") and len(pfx.rstrip("*")) >= 2:
            _add_feat(f"_{pfx.rstrip('*')}X.", f"{lbl} Alternatif Aktiflestirme")
        _add_feat(pfx, f"{lbl} Dogrudan Iptal")

    _add_feat(fwd_cancel_pfx, "Yonlendirme Iptal Kodu")
    if fwd_cancel_pfx.endswith("#") and len(fwd_cancel_pfx.rstrip("#")) >= 2:
        _add_feat(fwd_cancel_pfx.rstrip("#"), "Yonlendirme Iptal Kodu (# Send Fallback)")
    _add_feat(f"_{fwd_cancel_pfx}.", "Yonlendirme Iptal Kodu + Hedef")

    _add_feat("_*.", "Genel Yildiz (*) Ozellik Kodu Yakalayici")
    _add_feat("_#.", "Genel Kare (#) Ozellik Kodu Yakalayici")
    _add_feat("_%23.", "Genel URL-Encoded Kare (%23) Ozellik Kodu Yakalayici")

    dynamic_feature_dialplan = "\n".join(feat_blocks)

    hint_lines_sync = []
    seen_hint_exts_sync = set()
    for u_h in (users_list or []):
        if u_h.get("is_active") is False:
            continue
        h_ext = str(u_h.get("extension") or "").strip()
        if not h_ext or h_ext in seen_hint_exts_sync:
            continue
        seen_hint_exts_sync.add(h_ext)
        hint_eps_s = []
        raw_h_devs = u_h.get("sip_devices")
        if isinstance(raw_h_devs, str):
            try:
                raw_h_devs = json.loads(raw_h_devs)
            except Exception:
                raw_h_devs = None
        h_cti = u_h.get("cti_config") if isinstance(u_h.get("cti_config"), dict) else {}
        h_exp_empty = bool(h_cti.get("sip_devices_empty")) and isinstance(raw_h_devs, list) and len(raw_h_devs) == 0
        has_h_web = False
        used_csip_ext_hint_s = False
        if isinstance(raw_h_devs, list) and len(raw_h_devs) > 0:
            for hd in raw_h_devs:
                if isinstance(hd, dict):
                    hd_t = str(hd.get("device_type") or "").strip().lower()
                    if hd_t == "web_phone":
                        has_h_web = True
                    if hd.get("is_active") is False or hd_t == "virtual_subscriber":
                        continue
                    h_su = str(hd.get("sip_username") or "").strip()
                    h_drv = str(hd.get("sip_driver") or "pjsip").strip().lower()
                    if h_drv in ("sccp", "chan_sccp", "cisco_sccp"):
                        if h_ext and f"SCCP/{h_ext}" not in hint_eps_s:
                            hint_eps_s.append(f"SCCP/{h_ext}")
                    elif h_drv in ("chan_sip", "sip", "cisco_sip"):
                        csip_h_id = h_ext if (h_ext and not used_csip_ext_hint_s) else h_su
                        used_csip_ext_hint_s = True
                        if csip_h_id and f"SIP/{csip_h_id}" not in hint_eps_s:
                            hint_eps_s.append(f"SIP/{csip_h_id}")
                    else:
                        if h_su and h_su != h_ext and not h_su.isdigit() and f"PJSIP/{h_su}" not in hint_eps_s:
                            hint_eps_s.append(f"PJSIP/{h_su}")
            if not has_h_web:
                def_w_h = resolve_user_webphone_sip_username(h_ext, "")
                hint_eps_s.insert(0, f"PJSIP/{def_w_h}")
        else:
            def_w_h = resolve_user_webphone_sip_username(h_ext, "")
            hint_eps_s.append(f"PJSIP/{def_w_h}")
            if not h_exp_empty:
                h_sip = resolve_user_sip_username(h_ext, u_h.get("sip_username") or "")
                if h_sip and h_sip != h_ext and not h_sip.isdigit():
                    hint_eps_s.append(f"PJSIP/{h_sip}")
        if hint_eps_s:
            hint_lines_sync.append(f"exten => {h_ext},hint,{'&'.join(hint_eps_s)}")
        hint_lines_sync.append(f"exten => *74{h_ext},hint,Custom:BS_{h_ext}")
    if "1000" not in seen_hint_exts_sync:
        hint_lines_sync.append(
            f"exten => 1000,hint,PJSIP/{resolve_user_webphone_sip_username('1000', '')}&PJSIP/{resolve_user_sip_username('1000', '')}"
        )
        hint_lines_sync.append("exten => *741000,hint,Custom:BS_1000")
    agent_hints_str = "\n".join(hint_lines_sync)

    # Build [ai_queue_hints] for virtual AI Agent concurrency slots in ACD Queues
    ai_q_hints_sync = []
    _ai_agents_s_dp = sdata.get("ai_agents", []) if isinstance(sdata, dict) else []
    _queues_s_dp = sdata.get("queues", []) if isinstance(sdata, dict) else []
    for _q_sd in _queues_s_dp:
        if _q_sd.get("is_active") is False:
            continue
        _qk_sd = str(_q_sd.get("extension") or _q_sd.get("id") or _q_sd.get("name", "queue_temp")).strip()
        _q_tok_sd = (re.sub(r"[^a-zA-Z0-9]", "", _qk_sd).lower()[:12] or "x")
        _mems_sd = _q_sd.get("queueMembers") or _q_sd.get("members") or []
        if isinstance(_mems_sd, str):
            try:
                _mems_sd = json.loads(_mems_sd)
            except Exception:
                _mems_sd = []
        _seen_ai_sd = set()
        for _m_sd in (_mems_sd if isinstance(_mems_sd, list) else []):
            _uid_sd = _m_sd.get("user_id") if isinstance(_m_sd, dict) else _m_sd
            _suid_sd = str(_uid_sd or "").strip()
            _is_ai_sd = bool(isinstance(_m_sd, dict) and _m_sd.get("is_ai")) or _suid_sd.startswith("ai_")
            _raw_aid_sd = _suid_sd[3:] if _suid_sd.startswith("ai_") else _suid_sd
            _ag_sd = next((a for a in _ai_agents_s_dp if str(a.get("id")) == _raw_aid_sd or str(a.get("id")) == _suid_sd), None)
            if _is_ai_sd or _ag_sd:
                _real_aid_sd = str((_ag_sd or {}).get("id") or _raw_aid_sd).strip()
                if not _real_aid_sd or _real_aid_sd in _seen_ai_sd:
                    continue
                _seen_ai_sd.add(_real_aid_sd)
                try:
                    _sc_sd = max(1, min(100, int((_m_sd.get("max_concurrent_calls") or _m_sd.get("slot_count") or 5) if isinstance(_m_sd, dict) else 5)))
                except Exception:
                    _sc_sd = 5
                _ag_tok_sd = (re.sub(r"[^a-zA-Z0-9]", "", _real_aid_sd).lower()[:18] or "x")
                for _si_sd in range(1, _sc_sd + 1):
                    _se_sd = f"ai_{_q_tok_sd}_{_ag_tok_sd}_s{_si_sd}"
                    ai_q_hints_sync.append(f"exten => {_se_sd},hint,Custom:{_se_sd.upper()}")
    ai_queue_hints_sync_str = "\n".join(ai_q_hints_sync) if ai_q_hints_sync else "; Henuz kuyruk ici AI slotu tanimli degil"

    webrtc_header_and_features = f"""; Kuyruk Cihaz Durumu (State Interface) ve Masa Telefonu BLF İpuçları (WebPhone + Masa Telefonu Birleşik)
{agent_hints_str}

; Cisco Enterprise UseCallManager tek tus BLF / Grup Cagri Cekme URI yonlendirmeleri
exten => _x-cisco-serviceuri-blfpickup-.,1,Goto(webrtc_agents,{pickup_directed}${{EXTEN:29}},1)
exten => x-cisco-serviceuri-pickup,1,Goto(webrtc_agents,{pickup_group},1)
exten => x-cisco-serviceuri-gpickup,1,Goto(webrtc_agents,{pickup_group},1)

; Hedefli Çağrı Çekme (Directed Call Pickup: {pickup_directed}1001 vb.) ve Grup Çağrı Çekme ({pickup_group})
exten => _{pickup_directed}X.,1,NoOp(Hedefli Cagri Cekme: Ceken=${{CALLERID(num)}} -> Calan=${{EXTEN:{pickup_dir_len}}})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(PICKUP_CHAN=${{CURL(http://127.0.0.1:8000/api/webrtc/resolve_pickup_channel?target_ext=${{EXTEN:{pickup_dir_len}}}&picker_ext=${{CALLERID(num)}}&channel=${{URIENCODE(${{CHANNEL(name)}})}})}})
same => n,GotoIf($["${{PICKUP_CHAN}}" != "" & "${{PICKUP_CHAN}}" != "NONE"]?do_pickupchan:do_std_pickup)
same => n(do_pickupchan),NoOp(PickupChan ile cagri cekiliyor: ${{PICKUP_CHAN}})
same => n,PickupChan(${{PICKUP_CHAN}})
same => n(do_std_pickup),Pickup(${{EXTEN:{pickup_dir_len}}}@webrtc_agents)
same => n,Pickup(${{EXTEN:{pickup_dir_len}}}@default)
same => n,Hangup()

exten => {pickup_group},1,NoOp(Grup Cagri Cekme ({pickup_group}): Ceken=${{CALLERID(num)}})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(PK_GRP=${{CURL(http://127.0.0.1:8000/api/webrtc/resolve_pickup_channel?target_ext=GROUP&picker_ext=${{CALLERID(num)}}&channel=${{URIENCODE(${{CHANNEL(name)}})}})}})
same => n,Pickup()
same => n,Hangup()

; Çağrı Yönlendirme (Her Zaman, Meşgulde, Zaman Aşımında, İptal Kodu) Prefix'leri
{dynamic_feature_dialplan}"""

    header_map = {
        "from": "From",
        "contact": "Contact",
        "rpid": "Remote-Party-ID",
        "pai": "P-Asserted-Identity",
        "ppi": "P-Preferred-Identity",
        "to": "To",
        "diversion": "Diversion",
        "p_called_party_id": "P-Called-Party-ID",
    }
    import re
    import json
    trunk_in_blocks = []
    seen_tnames = set()
    for t in (sdata.get("trunks", []) if isinstance(sdata, dict) else []):
        if t.get("is_active", True) is False:
            continue
        rname = t.get("trunk_name") or t.get("name") or "trunk"
        tname = re.sub(r"[^a-zA-Z0-9_\-.]", "_", str(rname).strip()) or "trunk"
        if tname in seen_tnames:
            continue
        seen_tnames.add(tname)
        sh = t.get("sip_headers") or {}
        if isinstance(sh, str):
            try:
                sh = json.loads(sh)
            except Exception:
                sh = {}
        in_caller = str(sh.get("inbound_caller_header") or "default").strip().lower()
        in_callee = str(sh.get("inbound_callee_header") or "default").strip().lower()
        maxptime = str(sh.get("maxptime") or "").strip()
        limit_enabled = bool(t.get("call_limit_enabled", False))
        limit_dir = str(t.get("call_limit_direction") or "both").strip().lower()
        try:
            max_ch = max(1, int(t.get("max_channels") or 30))
        except Exception:
            max_ch = 30
        caller_hdr_name = header_map.get(in_caller, "")
        callee_hdr_name = header_map.get(in_callee, "")
        t_lines = [f"; --- INBOUND CONTEXT FOR TRUNK: {rname} ({tname}) ---", f"[from-trunk-{tname}]"]
        for ext_pat in ("_X.", "_+X.", "s"):
            t_lines.append(f"exten => {ext_pat},1,NoOp(Trunk [{tname}] Gelen Arama: Exten=${{EXTEN}} Caller=${{CALLERID(num)}})")
            t_lines.append(f"same => n,Set(__INBOUND_TRUNK_NAME={tname})")
            if maxptime:
                t_lines.append(f"same => n,Set(__SIP_MAXPTIME={maxptime})")
            if caller_hdr_name:
                t_lines.append(f"same => n,Set(RAW_IN_CALLER=${{PJSIP_HEADER(read,{caller_hdr_name})}})")
                t_lines.append("same => n,Set(PARSED_CALLER=${CUT(CUT(CUT(RAW_IN_CALLER,@,1),:,2),>,1)})")
                t_lines.append("same => n,Set(CALLERID(num)=${IF($[\"${PARSED_CALLER}\" != \"\"]?${PARSED_CALLER}:${CALLERID(num)})})")
            else:
                t_lines.append("same => n,Set(RAW_IN_FROM=${PJSIP_HEADER(read,From)})")
                t_lines.append("same => n,Set(PARSED_FROM_NUM=${CUT(CUT(CUT(RAW_IN_FROM,@,1),:,2),>,1)})")
                t_lines.append("same => n,Set(CALLERID(num)=${IF($[\"${CALLERID(num)}\" = \"\" | \"${CALLERID(num)}\" = \"${EXTEN}\" | \"${CALLERID(num)}\" = \"908503607390\"]?${IF($[\"${PARSED_FROM_NUM}\" != \"\"]?${PARSED_FROM_NUM}:${CALLERID(num)})}:${CALLERID(num)})})")
                t_lines.append("same => n,Set(CALLERID(name)=${IF($[\"${CALLERID(name)}\" = \"\" | \"${CALLERID(name)}\" = \"${EXTEN}\" | \"${CALLERID(name)}\" = \"908503607390\"]?${CALLERID(num)}:${CALLERID(name)})})")
            if callee_hdr_name:
                t_lines.append(f"same => n,Set(RAW_IN_CALLEE=${{PJSIP_HEADER(read,{callee_hdr_name})}})")
                t_lines.append("same => n,Set(PARSED_CALLEE=${CUT(CUT(CUT(RAW_IN_CALLEE,@,1),:,2),>,1)})")
                t_lines.append("same => n,Set(RESOLVED_DID=${IF($[\"${PARSED_CALLEE}\" != \"\"]?${PARSED_CALLEE}:${EXTEN})})")
            else:
                t_lines.append("same => n,Set(RESOLVED_DID=${EXTEN})")
            t_lines.append("same => n,Set(__ORIG_CALLER_NUM=${CALLERID(num)})")
            t_lines.append("same => n,Set(__ORIG_CALLER_NAME=${CALLERID(name)})")
            t_lines.append("same => n,Set(__ORIG_INBOUND_DID=${RESOLVED_DID})")
            if limit_enabled and limit_dir in ("both", "inbound"):
                t_lines.append(f"same => n,Set(GROUP(trunk_limit)={tname})")
                t_lines.append(f"same => n,GotoIf($[${{GROUP_COUNT({tname}@trunk_limit)}} > {max_ch}]?limit_exceeded)")
            is_transit_pbx_s = bool(sh.get("transit_pbx_mode", False))
            is_teams_sbc_out_s = bool(sh.get("teams_sbc_mode", False)) and bool(sh.get("teams_sbc_outbound_as_subscriber", True))
            if is_teams_sbc_out_s:
                t_lines.append("same => n,Set(SBC_PAI=${PJSIP_HEADER(read,P-Asserted-Identity)})")
                t_lines.append("same => n,Set(SBC_RPID=${PJSIP_HEADER(read,Remote-Party-ID)})")
                t_lines.append("same => n,Set(CURLOPT(conntimeout)=1)")
                t_lines.append("same => n,Set(CURLOPT(httptimeout)=2)")
                t_lines.append(f"same => n,Set(SBC_SUB=${{CURL(http://127.0.0.1:8000/api/sbc/resolve_subscriber?trunk={tname}&caller=${{URIENCODE(${{CALLERID(num)}})}}&callee=${{URIENCODE(${{RESOLVED_DID}})}}&pai=${{URIENCODE(${{SBC_PAI}})}}&rpid=${{URIENCODE(${{SBC_RPID}})}}&channel=${{URIENCODE(${{CHANNEL(name)}})}})}})")
                t_lines.append("same => n,GotoIf($[\"${CUT(SBC_SUB,|,1)}\" = \"ALLOW\"]?sbc_sub_route)")
                t_lines.append("same => n,GotoIf($[\"${SBC_SUB}\" = \"FALLBACK_TRANSIT\"]?sbc_sub_fb)")
                t_lines.append("same => n,Hangup(21)")
                t_lines.append("same => n(sbc_sub_route),Set(SBC_EXT=${CUT(SBC_SUB,|,2)})")
                t_lines.append("same => n,Set(SBC_NAME=${CUT(SBC_SUB,|,3)})")
                t_lines.append("same => n,Set(__SBC_DEVICE_LABEL=${CUT(SBC_SUB,|,4)})")
                t_lines.append("same => n,Set(SBC_CALLEE=${CUT(SBC_SUB,|,5)})")
                t_lines.append("same => n,Set(CALLERID(num)=${SBC_EXT})")
                t_lines.append("same => n,Set(CALLERID(name)=${SBC_NAME})")
                t_lines.append(f"same => n,NoOp(TEAMS SBC ABONE ARAMASI [{tname}]: Dahili=${{SBC_EXT}} (${{SBC_NAME}}) -> Hedef=${{SBC_CALLEE}}, Cihaz=${{SBC_DEVICE_LABEL}})")
                t_lines.append("same => n,Goto(webrtc_agents,${SBC_CALLEE},1)")
                t_lines.append(f"same => n(sbc_sub_fb),NoOp(TEAMS SBC ESLESMEYEN ARAYAN [{tname}]: ${{CALLERID(num)}} -> ${{RESOLVED_DID}})")
                if is_transit_pbx_s:
                    t_lines.append("same => n,Goto(trunk-transit-out,${RESOLVED_DID},1)")
                else:
                    t_lines.append("same => n,Goto(default,${RESOLVED_DID},1)")
            elif is_transit_pbx_s:
                t_lines.append(f"same => n,NoOp(TRANSIT SANTRAL TRUNK [{tname}]: Dis arama istegi -> ${{RESOLVED_DID}} Arayan=${{CALLERID(num)}})")
                t_lines.append("same => n,Goto(trunk-transit-out,${RESOLVED_DID},1)")
            else:
                t_lines.append("same => n,Set(CURLOPT(conntimeout)=1)")
                t_lines.append("same => n,Set(CURLOPT(httptimeout)=2)")
                t_lines.append(f"same => n,Set(IN_FWD=${{CURL(http://127.0.0.1:8000/api/inbound/resolve_trunk_forward?trunk={tname}&did=${{URIENCODE(${{RESOLVED_DID}})}}&caller=${{URIENCODE(${{CALLERID(num)}})}}&caller_name=${{URIENCODE(${{CALLERID(name)}})}})}})")
                t_lines.append("same => n,GotoIf($[\"${IN_FWD}\" = \"BLOCKED\"]?in_fwd_blocked)")
                t_lines.append("same => n,GotoIf($[\"${CUT(IN_FWD,|,1)}\" = \"TRUNK\"]?in_fwd_trunk)")
                t_lines.append("same => n,Goto(default,${RESOLVED_DID},1)")
                t_lines.append("same => n(in_fwd_trunk),NoOp(SEFFAF TRUNK-TO-TRUNK AKTARIM [NO ANSWER]: ${IN_FWD})")
                t_lines.append("same => n,Set(TIMEOUT(absolute)=7200)")
                t_lines.append("same => n,Set(UUID_VAL=${UUID()})")
                t_lines.append("same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})")
                t_lines.append("same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})")
                t_lines.append("same => n,Set(__OUT_TRUNK_NAME=${CUT(IN_FWD,|,2)})")
                t_lines.append("same => n,Set(FWD_CID_NUM=${CUT(IN_FWD,|,3)})")
                t_lines.append("same => n,Set(FWD_CID_NAME=${CUT(IN_FWD,|,4)})")
                t_lines.append("same => n,Set(FWD_DIAL_STR=${CUT(IN_FWD,|,5)})")
                t_lines.append("same => n,Set(__OUT_HDR_DIVERSION=${CUT(IN_FWD,|,6)})")
                t_lines.append("same => n,Set(__OUT_HDR_RPID=${CUT(IN_FWD,|,7)})")
                t_lines.append("same => n,Set(__OUT_HDR_PAI=${CUT(IN_FWD,|,8)})")
                t_lines.append("same => n,Set(__OUT_HDR_PPI=${CUT(IN_FWD,|,9)})")
                t_lines.append("same => n,Set(__OUT_MAXPTIME=${CUT(IN_FWD,|,10)})")
                t_lines.append("same => n,Set(REG_RES=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${URIENCODE(${RESOLVED_DID})}&caller=${URIENCODE(${CALLERID(num)})}&asterisk_id=${UNIQUEID}&direction=transit_in)})")
                t_lines.append("same => n,GotoIf($[\"${REG_RES}\" = \"BLOCKED\"]?in_fwd_blocked)")
                t_lines.append("same => n,GotoIf($[\"${FWD_CID_NUM}\" = \"\"]?in_fwd_chk_name)")
                t_lines.append("same => n,Set(CALLERID(num)=${FWD_CID_NUM})")
                t_lines.append("same => n(in_fwd_chk_name),GotoIf($[\"${FWD_CID_NAME}\" = \"\"]?in_fwd_dial)")
                t_lines.append("same => n,Set(CALLERID(name)=${FWD_CID_NAME})")
                t_lines.append("same => n(in_fwd_dial),Dial(${FWD_DIAL_STR},120,b(trunk-outbound-headers^s^1))")
                t_lines.append("same => n,Hangup()")
                t_lines.append("same => n(in_fwd_blocked),NoOp(GELEN TRUNK AKTARIM ENGELLENDI [LISANS / KARA LISTE])")
                t_lines.append("same => n,Hangup(21)")
            if limit_enabled and limit_dir in ("both", "inbound"):
                t_lines.append(f"same => n(limit_exceeded),NoOp(TRUNK CAGRI LIMITI ASILDI [{tname}]: Max={max_ch})")
                t_lines.append("same => n,Busy(5)")
                t_lines.append("same => n,Hangup(17)")
            t_lines.append("")
        t_lines.append("exten => h,1,NoOp(Trunk Inbound Hangup: Call=${CALL_UUID}, Status=${DIALSTATUS}, Cause=${HANGUPCAUSE})")
        t_lines.append("same => n,GotoIf($[\"${CALL_UUID}\" = \"\"]?done_tr_h)")
        t_lines.append("same => n,Set(CURLOPT(conntimeout)=1)")
        t_lines.append("same => n,Set(CURLOPT(httptimeout)=2)")
        t_lines.append("same => n,Set(CURL_H=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME})})")
        t_lines.append("same => n(done_tr_h),NoOp(Trunk Inbound Hangup tamamlandi)")
        t_lines.append("")
        trunk_in_blocks.append("\n".join(t_lines))

    trunk_inbound_str = "\n".join(trunk_in_blocks)

    ext_content = """; ==========================================
; DINAMIK OLARAK OLUŞTURULAN EXTENSIONS (DIALPLAN) AYARLARI
; ==========================================

[from-trunk]
include => default

[from-pstn]
include => default

[from-sip]
include => default

__TRUNK_INBOUND_BLOCK__

[trunk-outbound-headers]
exten => s,1,NoOp(Trunk Giden SIP Basliklari Uygulanıyor: Trunk=${OUT_TRUNK_NAME})
same => n,GotoIf($["${OUT_HDR_DIVERSION}" = ""]?chk_rpid)
same => n,Set(PJSIP_HEADER(add,Diversion)=${OUT_HDR_DIVERSION})
same => n(chk_rpid),GotoIf($["${OUT_HDR_RPID}" = ""]?chk_pai)
same => n,Set(PJSIP_HEADER(add,Remote-Party-ID)=${OUT_HDR_RPID})
same => n(chk_pai),GotoIf($["${OUT_HDR_PAI}" = ""]?chk_ppi)
same => n,Set(PJSIP_HEADER(add,P-Asserted-Identity)=${OUT_HDR_PAI})
same => n(chk_ppi),GotoIf($["${OUT_HDR_PPI}" = ""]?chk_ptime)
same => n,Set(PJSIP_HEADER(add,P-Preferred-Identity)=${OUT_HDR_PPI})
same => n(chk_ptime),GotoIf($["${OUT_MAXPTIME}" = ""]?done_hdrs)
same => n,Set(PJSIP_HEADER(add,X-Maxptime)=${OUT_MAXPTIME})
same => n(done_hdrs),Return()

[apply-distinctive-ring]
; Pre-dial subroutine: injects Alert-Info & X-Nornia-Ring-Profile headers on outgoing PJSIP / chan_sip channels
; ARG1 = Alert-Info token (internal|external|vip|queue|urgent), ARG2 = Bellcore cadence (dr1..dr5)
exten => s,1,NoOp(Distinctive Ringtone Pre-Dial: Token=${ARG1}, Bellcore=${ARG2}, Chan=${CHANNEL(name)})
same => n,GotoIf($["${ARG1}" = "" | "${ARG1}" = "NONE" | "${ARG1}" = "none" | "${ARG1}" = "default"]?dr_done)
same => n,Set(DR_TECH=${CUT(CHANNEL(name),/,1)})
same => n,GotoIf($["${DR_TECH}" = "PJSIP"]?dr_pjsip)
same => n,GotoIf($["${DR_TECH}" = "SIP"]?dr_sip:dr_done)
same => n(dr_pjsip),Set(PJSIP_HEADER(add,Alert-Info)=<http://127.0.0.1>\\;info=${ARG1})
same => n,Set(PJSIP_HEADER(add,X-Nornia-Ring-Profile)=${ARG1})
same => n,Return()
same => n(dr_sip),Set(DR_BC=${IF($["${ARG2}" != ""]?${ARG2}:dr1)})
same => n,SIPAddHeader(Alert-Info: <Bellcore-${DR_BC}>)
same => n,Return()
same => n(dr_done),Return()

[outbound_pin_auth_sub]
exten => s,1,NoOp(Giden Arama Parola Dogrulamasi Basladi: Kural=${ARG1}, Arayan=${CALLERID(num)}, Aranan=${ARG2})
same => n,Set(PIN_RULE_ID=${ARG1})
same => n,Set(PIN_CALLEE=${ARG2})
same => n,Set(PIN_ATTEMPT=0)
same => n,Answer()
same => n,Wait(0.3)
same => n(pin_ask_loop),Set(PIN_ATTEMPT=$[${PIN_ATTEMPT} + 1])
same => n,Set(ENTERED_PIN=)
same => n,Read(ENTERED_PIN,/var/spool/asterisk/monitor/tr_giden_parola,12,,,6)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(PIN_VER_RES=${CURL(http://127.0.0.1:8000/api/acl/verify_outbound_pin?rule_id=${URIENCODE(${PIN_RULE_ID})}&caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${PIN_CALLEE})}&pin=${URIENCODE(${ENTERED_PIN})}&attempt=${PIN_ATTEMPT})})
same => n,GotoIf($["${PIN_VER_RES}" = "ALLOW"]?pin_ok)
same => n,Playback(/var/spool/asterisk/monitor/tr_hatali_parola)
same => n,GotoIf($[${PIN_ATTEMPT} < 3]?pin_ask_loop)
same => n,Return(DENY)
same => n(pin_ok),Return(ALLOW)

[queue_router_sub]
exten => s,1,NoOp(Kuyruk Yonlendirme Motoru Basladi: Kuyruk=${ARG1}, CallID=${CALL_UUID}, QChain=${Q_CHAIN}, QDepth=${Q_FB_DEPTH})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(__CUR_Q_EXT=${ARG1})
same => n,Set(FALLBACK_HANDLED=0)
same => n(q_eval_entry),Set(__Q_FB_DEPTH=$[${IF($["${Q_FB_DEPTH}"=""]?0:${Q_FB_DEPTH})} + 1])
same => n,Set(Q_JOIN_ANN_PLAYED=0)
same => n,GotoIf($[${Q_FB_DEPTH} > 5]?q_ret)
same => n,GotoIf($["${Q_CHAIN}" != "" & ${REGEX("[|]${CUR_Q_EXT}[|]" ${Q_CHAIN})} = 1]?q_ret)
same => n,Set(__Q_CHAIN=${IF($["${Q_CHAIN}"=""]?|${CUR_Q_EXT}|:${Q_CHAIN}${CUR_Q_EXT}|)})
same => n,Set(Q_FREE_CNT=${QUEUE_MEMBER(${CUR_Q_EXT},free)})
same => n,Set(Q_LOGGED_CNT=${QUEUE_MEMBER(${CUR_Q_EXT},logged)})
same => n,Set(Q_PRE_RES=${CURL(http://127.0.0.1:8000/api/queues/evaluate_routing?queue_ext=${URIENCODE(${CUR_Q_EXT})}&stage=before&free_cnt=${URIENCODE(${Q_FREE_CNT})}&logged_cnt=${URIENCODE(${Q_LOGGED_CNT})}&call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Set(Q_MODE=${CUT(Q_PRE_RES,|,1)})
same => n,Set(Q_ANN_WAV=${CUT(Q_PRE_RES,|,2)})
same => n,Set(Q_ACT_TYPE=${CUT(Q_PRE_RES,|,3)})
same => n,Set(Q_ACT_TARGET=${CUT(Q_PRE_RES,|,4)})
same => n,Set(Q_MAX_WAIT=${CUT(Q_PRE_RES,|,5)})
same => n,GotoIf($["${Q_MODE}" = "FALLBACK"]?q_exec_fallback)
same => n(q_do_queue),GotoIf($["${Q_ANN_WAV}" = "" | "${Q_JOIN_ANN_PLAYED}" = "1"]?q_after_join_ann)
same => n,Set(Q_JOIN_ANN_PLAYED=1)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${Q_ANN_WAV})
same => n(q_after_join_ann),Set(Q_DISP_NAME=${CURL(http://127.0.0.1:8000/api/queues/resolve_display_name?queue_ext=${URIENCODE(${CUR_Q_EXT})}&call_id=${CALL_UUID}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Set(ORIG_CID_LABEL=${IF($["${ORIG_CID_LABEL}" != ""]?${ORIG_CID_LABEL}:${IF($["${CALLERID(name)}" != "" & "${CALLERID(name)}" != "${CALLERID(num)}"]?${CALLERID(name)}:${CALLERID(num)})})})
same => n,Set(VIP_Q_RES=${CURL(http://127.0.0.1:8000/api/contacts/resolve_vip?caller=${URIENCODE(${CALLERID(num)})})})
same => n,GotoIf($["${CUT(VIP_Q_RES,:,1)}" != "VIP"]?q_after_vip)
same => n,Set(QUEUE_PRIO=${CUT(VIP_Q_RES,:,2)})
same => n,Set(VIP_Q_NAME=${CUT(VIP_Q_RES,:,3)})
same => n,Set(ORIG_CID_LABEL=[VIP] ${IF($["${VIP_Q_NAME}" != ""]?${VIP_Q_NAME}:${ORIG_CID_LABEL})})
same => n(q_after_vip),Set(CALLERID(name)=${IF($["${Q_DISP_NAME}" != ""]?[${Q_DISP_NAME}] ${ORIG_CID_LABEL}:${ORIG_CID_LABEL})})
; Kuyruk Öncesi Memnuniyet Anketi Ön Onayı (Opt-In)
same => n,GotoIf($["${SURVEY_OPT_IN}" != ""]?q_after_optin)
same => n,Set(Q_OPTIN_CFG=${CURL(http://127.0.0.1:8000/api/queues/survey/optin_config?queue_ext=${URIENCODE(${CUR_Q_EXT})}&call_id=${URIENCODE(${CALL_UUID})})})
same => n,GotoIf($["${CUT(Q_OPTIN_CFG,|,1)}" != "OPTIN"]?q_after_optin)
same => n,Set(OPTIN_WAV=${CUT(Q_OPTIN_CFG,|,2)})
same => n,Set(OPTIN_ACC=${CUT(Q_OPTIN_CFG,|,3)})
same => n,Set(OPTIN_TO=${CUT(Q_OPTIN_CFG,|,4)})
same => n,Set(OPTIN_DEF=${CUT(Q_OPTIN_CFG,|,5)})
same => n,Answer()
same => n,Set(OPTIN_DIG=)
same => n,Read(OPTIN_DIG,/var/spool/asterisk/monitor/${OPTIN_WAV},1,,1,${OPTIN_TO})
same => n,Set(__SURVEY_OPT_IN=${IF($["${OPTIN_DIG}" = "${OPTIN_ACC}"]?1:${IF($["${OPTIN_DIG}" = ""]?${OPTIN_DEF}:0)})})
same => n,Set(OPTIN_DEC=${IF($["${OPTIN_DIG}" = "${OPTIN_ACC}"]?accepted:${IF($["${OPTIN_DIG}" = ""]?timeout:declined)})})
same => n,Set(OPTIN_LOG=${CURL(http://127.0.0.1:8000/api/queues/survey/optin_record?call_id=${URIENCODE(${CALL_UUID})}&queue_ext=${URIENCODE(${CUR_Q_EXT})}&digit=${URIENCODE(${OPTIN_DIG})}&decision=${OPTIN_DEC}&will_join=${SURVEY_OPT_IN})})
same => n(q_after_optin),GotoIf($["${Q_MAX_WAIT}" != ""]?q_with_timeout:q_no_timeout)
same => n(q_with_timeout),Queue(${CUR_Q_EXT},tTc,,,${Q_MAX_WAIT})
same => n,Goto(q_after_queue)
same => n(q_no_timeout),Queue(${CUR_Q_EXT},tTc,,,600)
same => n(q_after_queue),GotoIf($["${MEMBERINTERFACE}" != ""]?q_answered)
same => n,Set(Q_POST_RES=${CURL(http://127.0.0.1:8000/api/queues/evaluate_routing?queue_ext=${URIENCODE(${CUR_Q_EXT})}&stage=after&queuestatus=${URIENCODE(${QUEUESTATUS})}&call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Set(Q_MODE=${CUT(Q_POST_RES,|,1)})
same => n,GotoIf($["${Q_MODE}" != "FALLBACK"]?q_unanswered)
same => n,Set(Q_ANN_WAV=${CUT(Q_POST_RES,|,2)})
same => n,Set(Q_ACT_TYPE=${CUT(Q_POST_RES,|,3)})
same => n,Set(Q_ACT_TARGET=${CUT(Q_POST_RES,|,4)})
same => n,Goto(q_exec_fallback)
same => n(q_exec_fallback),NoOp(Kuyruk Fallback Uygulaniyor: Ann=${Q_ANN_WAV} Act=${Q_ACT_TYPE} Target=${Q_ACT_TARGET})
same => n,Set(FALLBACK_HANDLED=1)
same => n,GotoIf($["${Q_ANN_WAV}" = ""]?q_dispatch_act)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${Q_ANN_WAV})
same => n(q_dispatch_act),GotoIf($["${Q_ACT_TYPE}" = "CONTINUE_QUEUE"]?q_cont_queue)
same => n,GotoIf($["${Q_ACT_TYPE}" = "HANGUP"]?q_fb_hangup)
same => n,GotoIf($["${Q_ACT_TYPE}" = "VOICEMAIL"]?q_fb_voicemail)
same => n,GotoIf($["${Q_ACT_TYPE}" = "QUEUE"]?q_fb_queue)
same => n,GotoIf($["${Q_ACT_TYPE}" = "RINGGROUP"]?q_fb_ringgroup)
same => n,GotoIf($["${Q_ACT_TYPE}" = "USER"]?q_fb_user)
same => n,GotoIf($["${Q_ACT_TYPE}" = "GSM"]?q_fb_gsm)
same => n,GotoIf($["${Q_ACT_TYPE}" = "AUDIOSOCKET"]?q_fb_audiosocket)
same => n,Goto(q_fb_hangup)
same => n(q_cont_queue),Set(__Q_FB_DEPTH=$[${IF($["${Q_FB_DEPTH}"=""]?0:${Q_FB_DEPTH})} + 1])
same => n,GotoIf($[${Q_FB_DEPTH} > 6]?q_fb_hangup)
same => n,Set(FALLBACK_HANDLED=0)
same => n,Goto(q_do_queue)
same => n(q_fb_queue),GotoIf($["${Q_ACT_TARGET}" = ""]?q_fb_hangup)
same => n,Set(__CUR_Q_EXT=${Q_ACT_TARGET})
same => n,Goto(q_eval_entry)
same => n(q_fb_ringgroup),GotoIf($["${Q_ACT_TARGET}" = ""]?q_fb_hangup)
same => n,Gosub(ring_group_router_sub,s,1(${Q_ACT_TARGET}))
same => n,Goto(q_ret)
same => n(q_fb_voicemail),Set(Q_VM_EXT=${IF($["${Q_ACT_TARGET}" != ""]?${Q_ACT_TARGET}:${CUR_Q_EXT})})
same => n,Gosub(voicemail_record_sub,s,1(${Q_VM_EXT}))
same => n,Set(DIALSTATUS=NOANSWER)
same => n,Goto(q_ret)
same => n(q_fb_user),GotoIf($["${Q_ACT_TARGET}" = ""]?q_fb_hangup)
same => n,Set(FB_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${Q_ACT_TARGET})}&format=list)})
same => n,GotoIf($["${FB_EP_LIST}" != "" & "${FB_EP_LIST}" != "NONE"]?q_fb_build_ep)
same => n,Set(FB_EP_LIST=${Q_ACT_TARGET})
same => n(q_fb_build_ep),Gosub(build_multi_pjsip_dial_sub,s,1(${FB_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" != ""]?q_fb_dial_multi)
same => n,Set(FB_DIAL_STR=PJSIP/${Q_ACT_TARGET})
same => n,Goto(q_fb_exec_dial)
same => n(q_fb_dial_multi),Set(FB_DIAL_STR=${MULTI_DIAL_STR})
same => n(q_fb_exec_dial),Dial(${FB_DIAL_STR},30,tTg)
same => n,Goto(q_ret)
same => n(q_fb_gsm),GotoIf($["${Q_ACT_TARGET}" = ""]?q_fb_hangup)
same => n,Gosub(outbound_failover_dial_sub,s,1(${Q_ACT_TARGET},${Q_ACT_TARGET},45,0))
same => n,Goto(q_ret)
same => n(q_fb_audiosocket),Answer()
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(q_fb_hangup),Set(DIALSTATUS=NOANSWER)
same => n,Goto(q_ret)
same => n(q_answered),Set(DIALSTATUS=ANSWER)
; Temsilci görüşmeyi sonlandırdığında (Queue 'c' bayrağı) onaylıysa anketi otomatik başlat
same => n,GotoIf($["${SURVEY_ALREADY_DONE}" = "1" | "${SURVEY_OPT_IN}" = "0"]?q_ret)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(SURVEY_CFG=${CURL(http://127.0.0.1:8000/api/queues/survey/config?queue_ext=${URIENCODE(${CUR_Q_EXT})}&agent_ext=${URIENCODE(${MEMBERINTERFACE})}&call_id=${URIENCODE(${CALL_UUID})}&opt_in=${URIENCODE(${SURVEY_OPT_IN})})})
same => n,GotoIf($["${CUT(SURVEY_CFG,:,1)}" != "ENABLED"]?q_ret)
same => n,Set(__SURVEY_ALREADY_DONE=1)
same => n,Set(SURVEY_Q_EXT=${CUT(SURVEY_CFG,:,2)})
same => n,Set(SURVEY_MAX_DIGITS=${CUT(SURVEY_CFG,:,3)})
same => n,Set(SURVEY_TIMEOUT=${CUT(SURVEY_CFG,:,4)})
same => n,Set(SURVEY_Q_WAVS=${CUT(SURVEY_CFG,:,5)})
same => n,Set(SURVEY_TY_WAV=${CUT(SURVEY_CFG,:,6)})
same => n,Set(SURVEY_Q_CNT=${CUT(SURVEY_CFG,:,7)})
same => n,Set(SURVEY_Q_CNT=${IF($["${SURVEY_Q_CNT}" = ""]?1:${SURVEY_Q_CNT})})
same => n,Set(SURVEY_Q_IDX=1)
same => n,Set(SURVEY_ALL_SCORES=)
same => n,Set(SURVEY_ANY_ANS=0)
same => n(q_srv_loop),GotoIf($[${SURVEY_Q_IDX} > ${SURVEY_Q_CNT}]?q_srv_done)
same => n,Set(CUR_Q_WAV=${CUT(SURVEY_Q_WAVS,&,${SURVEY_Q_IDX})})
same => n,Set(CUR_Q_WAV=${IF($["${CUR_Q_WAV}" = ""]?tr_anket_soru:${CUR_Q_WAV})})
same => n,Set(SURVEY_SCORE=)
same => n,Read(SURVEY_SCORE,/var/spool/asterisk/monitor/${CUR_Q_WAV},${SURVEY_MAX_DIGITS},,,${SURVEY_TIMEOUT})
same => n,Set(SURVEY_ANY_ANS=${IF($["${SURVEY_SCORE}" != ""]?1:${SURVEY_ANY_ANS})})
same => n,Set(SURVEY_ALL_SCORES=${IF($[${SURVEY_Q_IDX} = 1]?${SURVEY_SCORE}:${SURVEY_ALL_SCORES},${SURVEY_SCORE})})
same => n,Set(SURVEY_Q_IDX=$[${SURVEY_Q_IDX} + 1])
same => n,Goto(q_srv_loop)
same => n(q_srv_done),Set(SURVEY_RES=${CURL(http://127.0.0.1:8000/api/queues/survey/submit?call_id=${URIENCODE(${CALL_UUID})}&queue_ext=${URIENCODE(${SURVEY_Q_EXT})}&agent_ext=${URIENCODE(${MEMBERINTERFACE})}&caller=${URIENCODE(${CALLERID(num)})}&score=${URIENCODE(${SURVEY_ALL_SCORES})})})
same => n,GotoIf($["${SURVEY_ANY_ANS}" != "1"]?q_ret)
same => n,Playback(/var/spool/asterisk/monitor/${SURVEY_TY_WAV})
same => n,Goto(q_ret)
same => n(q_unanswered),Set(DIALSTATUS=NOANSWER)
same => n(q_ret),Return()

exten => h,1,NoOp(Kuyruk alt rutini sonlandi. Call ID: ${CALL_UUID}, Status: ${DIALSTATUS}, QueueStatus: ${QUEUESTATUS}, Member: ${MEMBERINTERFACE}, Cause: ${HANGUPCAUSE})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_qsub_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&queuestatus=${QUEUESTATUS}&memberinterface=${URIENCODE(${MEMBERINTERFACE})}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_qsub_h),NoOp(Kuyruk Hangup tamamlandi)

[queue_ivr_breakout_sub]
exten => s,1,NoOp(Kuyruk Ici IVR Breakout: Kuyruk=${ARG1}, Tus=${ARG2}, CallID=${CALL_UUID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(BRK_RES=${CURL(http://127.0.0.1:8000/api/queues/resolve_ivr_route?queue_ext=${URIENCODE(${ARG1})}&digit=${URIENCODE(${ARG2})}&call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Set(BRK_MODE=${CUT(BRK_RES,|,1)})
same => n,Set(BRK_ANN=${CUT(BRK_RES,|,2)})
same => n,Set(BRK_ACT=${CUT(BRK_RES,|,3)})
same => n,Set(BRK_TGT=${CUT(BRK_RES,|,4)})
same => n,GotoIf($["${BRK_ANN}" = ""]?brk_dispatch)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${BRK_ANN})
same => n(brk_dispatch),GotoIf($["${BRK_ACT}" = "CONTINUE_QUEUE"]?brk_requeue)
same => n,GotoIf($["${BRK_ACT}" = "QUEUE"]?brk_queue)
same => n,GotoIf($["${BRK_ACT}" = "USER"]?brk_user)
same => n,GotoIf($["${BRK_ACT}" = "RINGGROUP"]?brk_rg)
same => n,GotoIf($["${BRK_ACT}" = "VOICEMAIL"]?brk_vm)
same => n,GotoIf($["${BRK_ACT}" = "GSM"]?brk_gsm)
same => n,GotoIf($["${BRK_ACT}" = "AUDIOSOCKET"]?brk_ai)
same => n,Return()
same => n(brk_requeue),Gosub(queue_router_sub,s,1(${IF($["${BRK_TGT}" != ""]?${BRK_TGT}:${ARG1})}))
same => n,Return()
same => n(brk_queue),GotoIf($["${BRK_TGT}" = ""]?brk_done)
same => n,Set(__Q_CHAIN=)
same => n,Gosub(queue_router_sub,s,1(${BRK_TGT}))
same => n,Return()
same => n(brk_rg),GotoIf($["${BRK_TGT}" = ""]?brk_done)
same => n,Gosub(ring_group_router_sub,s,1(${BRK_TGT}))
same => n,Return()
same => n(brk_vm),Gosub(voicemail_record_sub,s,1(${IF($["${BRK_TGT}" != ""]?${BRK_TGT}:${ARG1})}))
same => n,Return()
same => n(brk_user),GotoIf($["${BRK_TGT}" = ""]?brk_done)
same => n,Set(BRK_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${BRK_TGT})}&format=list)})
same => n,GotoIf($["${BRK_EP_LIST}" != "" & "${BRK_EP_LIST}" != "NONE"]?brk_build_ep)
same => n,Set(BRK_EP_LIST=${BRK_TGT})
same => n(brk_build_ep),Gosub(build_multi_pjsip_dial_sub,s,1(${BRK_EP_LIST}))
same => n,Set(BRK_DIAL_STR=${IF($["${MULTI_DIAL_STR}" != ""]?${MULTI_DIAL_STR}:PJSIP/${BRK_TGT})})
same => n,Dial(${BRK_DIAL_STR},30,tTg)
same => n,Return()
same => n(brk_gsm),GotoIf($["${BRK_TGT}" = ""]?brk_done)
same => n,Gosub(outbound_failover_dial_sub,s,1(${BRK_TGT},${BRK_TGT},45,0))
same => n,Return()
same => n(brk_ai),Answer()
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(brk_done),Return()

exten => h,1,NoOp(Kuyruk IVR Breakout Hangup: CallID=${CALL_UUID})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_brk_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&queuestatus=${QUEUESTATUS}&memberinterface=${URIENCODE(${MEMBERINTERFACE})}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_brk_h),NoOp(Kuyruk IVR Breakout Hangup tamamlandi)

[ring_group_router_sub]
exten => s,1,NoOp(Calma Grubu Yonlendirme Motoru Basladi: Grup=${ARG1}, CallID=${CALL_UUID}, RGChain=${RG_CHAIN}, RGDepth=${RG_DEPTH})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CUR_RG_EXT=${ARG1})
same => n(rg_entry),Set(__RG_DEPTH=$[${IF($["${RG_DEPTH}"=""]?0:${RG_DEPTH})} + 1])
same => n,GotoIf($[${RG_DEPTH} > 4]?rg_ret_noans)
same => n,GotoIf($["${RG_CHAIN}" != "" & ${REGEX("[|]${CUR_RG_EXT}[|]" ${RG_CHAIN})} = 1]?rg_ret_noans)
same => n,Set(__RG_CHAIN=${IF($["${RG_CHAIN}"=""]?|${CUR_RG_EXT}|:${RG_CHAIN}${CUR_RG_EXT}|)})
same => n,Set(RG_PLAN=${CURL(http://127.0.0.1:8000/api/ring-groups/plan?target=${URIENCODE(${CUR_RG_EXT})}&call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&caller_name=${URIENCODE(${CALLERID(name)})})})
same => n,Set(RG_ST=${CUT(RG_PLAN,|,1)})
same => n,GotoIf($["${RG_ST}" = "NONE" | "${RG_ST}" = ""]?rg_ret_noans)
same => n,Set(RG_EXT=${CUT(RG_PLAN,|,2)})
same => n,Set(RG_STRAT=${CUT(RG_PLAN,|,3)})
same => n,Set(RG_RING_T=${CUT(RG_PLAN,|,4)})
same => n,Set(RG_MAX_W=${CUT(RG_PLAN,|,5)})
same => n,Set(RG_SHOW_NM=${CUT(RG_PLAN,|,6)})
same => n,Set(RG_JOIN_ANN=${CUT(RG_PLAN,|,7)})
same => n,Set(RG_MOH=${CUT(RG_PLAN,|,8)})
same => n,Set(RG_PER_ANN=${CUT(RG_PLAN,|,9)})
same => n,Set(RG_PER_INT=${CUT(RG_PLAN,|,10)})
same => n,Set(RG_MEMBERS=${CUT(RG_PLAN,|,11)})
same => n,Set(RG_SKIP_BUSY=${CUT(RG_PLAN,|,12)})
same => n,Set(RG_FB_ANN=${CUT(RG_PLAN,|,13)})
same => n,Set(RG_FB_TYPE=${CUT(RG_PLAN,|,14)})
same => n,Set(RG_FB_TARGET=${CUT(RG_PLAN,|,15)})
same => n,Set(RG_RING_T=${IF($["${RG_RING_T}" = "" | "${RG_RING_T}" = "0"]?15:${RG_RING_T})})
same => n,Set(RG_MAX_W=${IF($["${RG_MAX_W}" = ""]?60:${RG_MAX_W})})
same => n,Set(RG_PER_INT=${IF($["${RG_PER_INT}" = "" | "${RG_PER_INT}" = "0"]?30:${RG_PER_INT})})
same => n,Set(RG_DIAL_OPTS=${IF($["${RG_MOH}" = "" | "${RG_MOH}" = "ring"]?tTgr:tTgm(${RG_MOH}))})
same => n,Set(ORIG_CID_LABEL=${IF($["${ORIG_CID_LABEL}" != ""]?${ORIG_CID_LABEL}:${IF($["${CALLERID(name)}" != "" & "${CALLERID(name)}" != "${CALLERID(num)}"]?${CALLERID(name)}:${CALLERID(num)})})})
same => n,Set(CALLERID(name)=${IF($["${RG_SHOW_NM}" != ""]?[${RG_SHOW_NM}] ${ORIG_CID_LABEL}:${ORIG_CID_LABEL})})
same => n,GotoIf($["${RG_JOIN_ANN}" = ""]?rg_after_join)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${RG_JOIN_ANN})
same => n(rg_after_join),GotoIf($["${RG_ST}" = "FAILOVER" | "${RG_MEMBERS}" = ""]?rg_exec_failover)
same => n,Set(RG_START_EP=${EPOCH})
same => n,Set(RG_LAST_PER_EP=${EPOCH})
same => n,GotoIf($["${RG_STRAT}" = "ringall"]?rg_do_ringall:rg_do_seq_init)
same => n(rg_do_ringall),Set(RG_ALL_EPS=${CURL(http://127.0.0.1:8000/api/ring-groups/resolve_dial_list?members=${URIENCODE(${RG_MEMBERS})}&skip_busy=${RG_SKIP_BUSY}&caller_channel=${URIENCODE(${CHANNEL(name)})}&incoming_did=${URIENCODE(${ORIG_INBOUND_DID})})})
same => n,GotoIf($["${RG_ALL_EPS}" = "" | "${RG_ALL_EPS}" = "NONE"]?rg_exec_failover)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${RG_ALL_EPS}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = ""]?rg_exec_failover)
same => n,Set(RG_ALL_DIAL=${MULTI_DIAL_STR})
same => n,Set(RG_RA_CYCLE=0)
same => n(rg_ra_loop),Set(RG_RA_CYCLE=$[${RG_RA_CYCLE} + 1])
same => n,GotoIf($[${RG_RA_CYCLE} > 12]?rg_exec_failover)
same => n,Set(RG_ELAPSED=$[${EPOCH} - ${RG_START_EP}])
same => n,Set(RG_REM=${IF($[${RG_MAX_W} > 0]?$[${RG_MAX_W} - ${RG_ELAPSED}]:${RG_RING_T})})
same => n,GotoIf($[${RG_REM} <= 0]?rg_exec_failover)
same => n,Set(RG_STEP_T=${IF($["${RG_PER_ANN}" != "" & ${RG_PER_INT} < ${RG_REM}]?${RG_PER_INT}:${RG_REM})})
same => n,Set(RG_STEP_T=${IF($[${RG_MAX_W} = 0 & ${RG_RING_T} < ${RG_STEP_T}]?${RG_RING_T}:${RG_STEP_T})})
same => n,Set(DR_RG_RES=${CURL(http://127.0.0.1:8000/api/calls/resolve_ring_profile?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${RG_EXT})}&source=ring_group)})
same => n,Set(DR_RG_TOK=${CUT(DR_RG_RES,|,1)})
same => n,Set(DR_RG_BC=${CUT(DR_RG_RES,|,2)})
same => n,Set(RG_DIAL_OPTS_EFF=${IF($["${DR_RG_TOK}" != "" & "${DR_RG_TOK}" != "NONE"]?${RG_DIAL_OPTS}b(apply-distinctive-ring^s^1(${DR_RG_TOK},${DR_RG_BC})):${RG_DIAL_OPTS})})
same => n,Dial(${RG_ALL_DIAL},${RG_STEP_T},${RG_DIAL_OPTS_EFF})
same => n,GotoIf($["${DIALSTATUS}" = "ANSWER"]?rg_mark_ans_all)
same => n,GotoIf($["${RG_MAX_W}" = "0"]?rg_exec_failover)
same => n,Set(RG_ELAPSED=$[${EPOCH} - ${RG_START_EP}])
same => n,GotoIf($[${RG_ELAPSED} >= ${RG_MAX_W}]?rg_exec_failover)
same => n,GotoIf($["${RG_PER_ANN}" = ""]?rg_ra_loop)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${RG_PER_ANN})
same => n,Goto(rg_ra_loop)
same => n(rg_mark_ans_all),Set(RG_MRK=${CURL(http://127.0.0.1:8000/api/ring-groups/mark_result?call_id=${URIENCODE(${CALL_UUID})}&rg_ext=${URIENCODE(${RG_EXT})}&status=answered&peer_channel=${URIENCODE(${BRIDGEPEER})})})
same => n,Set(DIALSTATUS=ANSWER)
same => n,Return()
same => n(rg_do_seq_init),Set(RG_CYCLE=0)
same => n(rg_seq_cycle),Set(RG_CYCLE=$[${RG_CYCLE} + 1])
same => n,GotoIf($[${RG_CYCLE} > 4]?rg_exec_failover)
same => n,Set(RG_M_IDX=1)
same => n,Set(RG_ANY_TRIED=0)
same => n(rg_seq_loop),Set(RG_CUR_MEM=${CUT(RG_MEMBERS,\\,,${RG_M_IDX})})
same => n,GotoIf($["${RG_CUR_MEM}" = ""]?rg_seq_after_pass)
same => n,Set(RG_ELAPSED=$[${EPOCH} - ${RG_START_EP}])
same => n,GotoIf($[${RG_MAX_W} > 0 & ${RG_ELAPSED} >= ${RG_MAX_W}]?rg_exec_failover)
same => n,GotoIf($["${RG_PER_ANN}" = "" | $[${EPOCH} - ${RG_LAST_PER_EP}] < ${RG_PER_INT}]?rg_seq_chk_mem)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${RG_PER_ANN})
same => n,Set(RG_LAST_PER_EP=${EPOCH})
same => n(rg_seq_chk_mem),Set(RG_MEM_EPS=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${RG_CUR_MEM})}&format=list&caller_channel=${URIENCODE(${CHANNEL(name)})}&incoming_did=${URIENCODE(${ORIG_INBOUND_DID})})})
same => n,GotoIf($["${RG_MEM_EPS}" = "" | "${RG_MEM_EPS}" = "NONE"]?rg_seq_next)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${RG_MEM_EPS}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = ""]?rg_seq_next)
same => n,GotoIf($["${RG_SKIP_BUSY}" = "1" & "${SUB_ANY_BUSY}" = "1"]?rg_seq_next)
same => n,Set(RG_ANY_TRIED=1)
same => n,Set(RG_ELAPSED=$[${EPOCH} - ${RG_START_EP}])
same => n,Set(RG_REM=${IF($[${RG_MAX_W} > 0]?$[${RG_MAX_W} - ${RG_ELAPSED}]:${RG_RING_T})})
same => n,GotoIf($[${RG_REM} <= 0]?rg_exec_failover)
same => n,Set(RG_STEP_T=${IF($[${RG_RING_T} < ${RG_REM}]?${RG_RING_T}:${RG_REM})})
same => n,NoOp(Calma Grubu [${RG_EXT}/${RG_STRAT}] Adim #${RG_M_IDX}: Dahili=${RG_CUR_MEM}, Cihaz=${MULTI_DIAL_STR}, Sure=${RG_STEP_T}s)
same => n,Set(DR_RGS_RES=${CURL(http://127.0.0.1:8000/api/calls/resolve_ring_profile?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${RG_CUR_MEM})}&source=ring_group)})
same => n,Set(DR_RGS_TOK=${CUT(DR_RGS_RES,|,1)})
same => n,Set(DR_RGS_BC=${CUT(DR_RGS_RES,|,2)})
same => n,Set(RG_SEQ_OPTS=${IF($["${DR_RGS_TOK}" != "" & "${DR_RGS_TOK}" != "NONE"]?${RG_DIAL_OPTS}b(apply-distinctive-ring^s^1(${DR_RGS_TOK},${DR_RGS_BC})):${RG_DIAL_OPTS})})
same => n,Dial(${MULTI_DIAL_STR},${RG_STEP_T},${RG_SEQ_OPTS})
same => n,GotoIf($["${DIALSTATUS}" = "ANSWER"]?rg_mark_ans_seq)
same => n(rg_seq_next),Set(RG_M_IDX=$[${RG_M_IDX} + 1])
same => n,Goto(rg_seq_loop)
same => n(rg_seq_after_pass),GotoIf($["${RG_ANY_TRIED}" = "0" | "${RG_MAX_W}" = "0"]?rg_exec_failover)
same => n,Set(RG_ELAPSED=$[${EPOCH} - ${RG_START_EP}])
same => n,GotoIf($[${RG_ELAPSED} < ${RG_MAX_W}]?rg_seq_cycle:rg_exec_failover)
same => n(rg_mark_ans_seq),Set(RG_MRK=${CURL(http://127.0.0.1:8000/api/ring-groups/mark_result?call_id=${URIENCODE(${CALL_UUID})}&rg_ext=${URIENCODE(${RG_EXT})}&status=answered&agent_ext=${URIENCODE(${RG_CUR_MEM})}&peer_channel=${URIENCODE(${BRIDGEPEER})})})
same => n,Set(DIALSTATUS=ANSWER)
same => n,Return()
same => n(rg_exec_failover),NoOp(Calma Grubu Cevapsiz/Sure Doldu [${RG_EXT}]: Ann=${RG_FB_ANN} Act=${RG_FB_TYPE} Target=${RG_FB_TARGET})
same => n,Set(RG_MRK=${CURL(http://127.0.0.1:8000/api/ring-groups/mark_result?call_id=${URIENCODE(${CALL_UUID})}&rg_ext=${URIENCODE(${RG_EXT})}&status=abandoned)})
same => n,GotoIf($["${RG_FB_ANN}" = ""]?rg_fb_dispatch)
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/${RG_FB_ANN})
same => n(rg_fb_dispatch),GotoIf($["${RG_FB_TYPE}" = "USER"]?rg_fb_user)
same => n,GotoIf($["${RG_FB_TYPE}" = "RINGGROUP"]?rg_fb_rg)
same => n,GotoIf($["${RG_FB_TYPE}" = "QUEUE"]?rg_fb_queue)
same => n,GotoIf($["${RG_FB_TYPE}" = "VOICEMAIL"]?rg_fb_vm)
same => n,GotoIf($["${RG_FB_TYPE}" = "GSM"]?rg_fb_gsm)
same => n,GotoIf($["${RG_FB_TYPE}" = "AUDIOSOCKET"]?rg_fb_ai)
same => n,Goto(rg_ret_noans)
same => n(rg_fb_user),GotoIf($["${RG_FB_TARGET}" = ""]?rg_ret_noans)
same => n,Set(RG_FB_EPS=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${RG_FB_TARGET})}&format=list)})
same => n,GotoIf($["${RG_FB_EPS}" != "" & "${RG_FB_EPS}" != "NONE"]?rg_fb_u_build)
same => n,Set(RG_FB_EPS=${RG_FB_TARGET})
same => n(rg_fb_u_build),Gosub(build_multi_pjsip_dial_sub,s,1(${RG_FB_EPS}))
same => n,Set(RG_FB_D=${IF($["${MULTI_DIAL_STR}" != ""]?${MULTI_DIAL_STR}:PJSIP/${RG_FB_TARGET})})
same => n,Dial(${RG_FB_D},30,tTg)
same => n,Return()
same => n(rg_fb_rg),GotoIf($["${RG_FB_TARGET}" = ""]?rg_ret_noans)
same => n,Set(CUR_RG_EXT=${RG_FB_TARGET})
same => n,Goto(rg_entry)
same => n(rg_fb_queue),GotoIf($["${RG_FB_TARGET}" = ""]?rg_ret_noans)
same => n,Gosub(queue_router_sub,s,1(${RG_FB_TARGET}))
same => n,Return()
same => n(rg_fb_vm),Set(RG_VM_EXT=${IF($["${RG_FB_TARGET}" != ""]?${RG_FB_TARGET}:${RG_EXT})})
same => n,Gosub(voicemail_record_sub,s,1(${RG_VM_EXT}))
same => n,Set(DIALSTATUS=NOANSWER)
same => n,Return()
same => n(rg_fb_gsm),GotoIf($["${RG_FB_TARGET}" = ""]?rg_ret_noans)
same => n,Gosub(outbound_failover_dial_sub,s,1(${RG_FB_TARGET},${RG_FB_TARGET},45,0))
same => n,Return()
same => n(rg_fb_ai),Answer()
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(rg_ret_noans),Set(DIALSTATUS=NOANSWER)
same => n,Return()
exten => h,1,NoOp(Calma Grubu Hangup: Call=${CALL_UUID}, Grup=${RG_EXT}, Status=${DIALSTATUS})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_rg_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_rg_h),NoOp(Calma Grubu Hangup tamamlandi)

[default]
; Operatörden gelen aramaları yakalamak için (Standart numara eşleşmesi)
exten => _X.,1,NoOp(Gelen arama DID ile yakalandi: ${EXTEN} - Arayan: ${CALLERID(num)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)__JB_DIALPLAN_LINE__
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(RAW_DEF_FROM=${PJSIP_HEADER(read,From)})
same => n,Set(PARSED_DEF_FROM=${CUT(CUT(CUT(RAW_DEF_FROM,@,1),:,2),>,1)})
same => n,Set(CALLERID(num)=${IF($["${CALLERID(num)}" = "" | "${CALLERID(num)}" = "${EXTEN}" | "${CALLERID(num)}" = "908503607390"]?${IF($["${PARSED_DEF_FROM}" != ""]?${PARSED_DEF_FROM}:${CALLERID(num)})}:${CALLERID(num)})})
same => n,Set(CALLERID(name)=${IF($["${CALLERID(name)}" = "" | "${CALLERID(name)}" = "${EXTEN}" | "${CALLERID(name)}" = "908503607390"]?${CALLERID(num)}:${CALLERID(name)})})
same => n,Set(UUID_VAL=${UUID()})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID})})
same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=inbound)})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?hangup_blocked_x)
same => n,Progress()
same => n,Answer()
; IVR anonsları kaydedilmesin diye MixMonitor burada başlatılmaz; AI yanıtladığında AMI MixMonitor, dahili/kuyrukta webrtc_agents (b) başlatır
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(hangup_blocked_x),NoOp(KARA LISTE / TANIMSIZ DID / GUVENLIK ENGELI: Arayan reddedildi -> ${CALLERID(num)})
same => n,Hangup(21)

; Uluslararası / + ile gelen DID numaraları için (+90...)
exten => _+X.,1,NoOp(Gelen arama +DID ile yakalandi: ${EXTEN} - Arayan: ${CALLERID(num)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)__JB_DIALPLAN_LINE__
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(RAW_DEF_FROM=${PJSIP_HEADER(read,From)})
same => n,Set(PARSED_DEF_FROM=${CUT(CUT(CUT(RAW_DEF_FROM,@,1),:,2),>,1)})
same => n,Set(CALLERID(num)=${IF($["${CALLERID(num)}" = "" | "${CALLERID(num)}" = "${EXTEN}" | "${CALLERID(num)}" = "908503607390"]?${IF($["${PARSED_DEF_FROM}" != ""]?${PARSED_DEF_FROM}:${CALLERID(num)})}:${CALLERID(num)})})
same => n,Set(CALLERID(name)=${IF($["${CALLERID(name)}" = "" | "${CALLERID(name)}" = "${EXTEN}" | "${CALLERID(name)}" = "908503607390"]?${CALLERID(num)}:${CALLERID(name)})})
same => n,Set(UUID_VAL=${UUID()})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID})})
same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=inbound)})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?hangup_blocked_plus)
same => n,Progress()
same => n,Answer()
; IVR anonsları kaydedilmesin diye MixMonitor burada başlatılmaz; AI yanıtladığında AMI MixMonitor, dahili/kuyrukta webrtc_agents (b) başlatır
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(hangup_blocked_plus),NoOp(KARA LISTE / TANIMSIZ DID / GUVENLIK ENGELI: Arayan reddedildi -> ${CALLERID(num)})
same => n,Hangup(21)

; Fallback (s uzantısı)
exten => s,1,NoOp(Gelen arama s uzantisi ile yakalandi: ${CALLERID(num)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)__JB_DIALPLAN_LINE__
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(RAW_DEF_FROM=${PJSIP_HEADER(read,From)})
same => n,Set(PARSED_DEF_FROM=${CUT(CUT(CUT(RAW_DEF_FROM,@,1),:,2),>,1)})
same => n,Set(CALLERID(num)=${IF($["${CALLERID(num)}" = "" | "${CALLERID(num)}" = "908503607390"]?${IF($["${PARSED_DEF_FROM}" != ""]?${PARSED_DEF_FROM}:${CALLERID(num)})}:${CALLERID(num)})})
same => n,Set(CALLERID(name)=${IF($["${CALLERID(name)}" = "" | "${CALLERID(name)}" = "908503607390"]?${CALLERID(num)}:${CALLERID(name)})})
same => n,Set(UUID_VAL=${UUID()})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID})})
same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})
same => n,Set(HEADER_TO=${PJSIP_HEADER(read,To)})
same => n,Set(EXTEN_FROM_HEADER=${CUT(CUT(HEADER_TO,@,1),:,2)})
same => n,Set(TRUNK_EXTEN=${CUT(CUT(CHANNEL(name),/,2),-,1)})
same => n,Set(REAL_DID=${IF($[${ISNULL(${EXTEN_FROM_HEADER})} | "${EXTEN_FROM_HEADER}"="s"]?${TRUNK_EXTEN}:${EXTEN_FROM_HEADER})})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${REAL_DID}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=inbound)})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?hangup_blocked_s)
same => n,Progress()
same => n,Answer()
; IVR anonsları kaydedilmesin diye MixMonitor burada başlatılmaz; AI yanıtladığında AMI MixMonitor, dahili/kuyrukta webrtc_agents (b) başlatır
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(hangup_blocked_s),NoOp(KARA LISTE / TANIMSIZ DID / GUVENLIK ENGELI: Arayan reddedildi -> ${CALLERID(num)})
same => n,Hangup(21)

; Hangup handler (h uzantısı)
exten => h,1,NoOp(Cagri sonlandi: ${EXTEN}, Call ID: ${CALL_UUID}, Status: ${DIALSTATUS}, QueueStatus: ${QUEUESTATUS}, Member: ${MEMBERINTERFACE}, Cause: ${HANGUPCAUSE})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_def_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&queuestatus=${QUEUESTATUS}&memberinterface=${URIENCODE(${MEMBERINTERFACE})}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_def_h),Hangup()

; Yapay zeka aramayı insana aktarmak istediğinde AMI üzerinden bu dahili extension'a yönlendirir
exten => transfer_to_human,1,NoOp(Yapay zeka cagriyi temsilciye aktariyor: ${UNIQUEID})
same => n,StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,abr(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Playback(/var/spool/asterisk/monitor/tr_aktariliyor)
same => n,Gosub(queue_router_sub,s,1(temsilci_kuyrugu))
same => n,GotoIf($["${DIALSTATUS}" != "ANSWER" | "${SURVEY_ALREADY_DONE}" = "1" | "${SURVEY_OPT_IN}" = "0"]?hangup_transfer)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(SURVEY_CFG=${CURL(http://127.0.0.1:8000/api/queues/survey/config?queue_ext=temsilci_kuyrugu&agent_ext=${URIENCODE(${MEMBERINTERFACE})}&call_id=${CALL_UUID}&opt_in=${URIENCODE(${SURVEY_OPT_IN})})})
same => n,GotoIf($["${CUT(SURVEY_CFG,:,1)}" != "ENABLED"]?hangup_transfer)
same => n,Set(SURVEY_Q_EXT=${CUT(SURVEY_CFG,:,2)})
same => n,Set(SURVEY_MAX_DIGITS=${CUT(SURVEY_CFG,:,3)})
same => n,Set(SURVEY_TIMEOUT=${CUT(SURVEY_CFG,:,4)})
same => n,Set(SURVEY_Q_WAVS=${CUT(SURVEY_CFG,:,5)})
same => n,Set(SURVEY_TY_WAV=${CUT(SURVEY_CFG,:,6)})
same => n,Set(SURVEY_Q_CNT=${CUT(SURVEY_CFG,:,7)})
same => n,Set(SURVEY_Q_CNT=${IF($["${SURVEY_Q_CNT}" = ""]?1:${SURVEY_Q_CNT})})
same => n,Set(SURVEY_Q_IDX=1)
same => n,Set(SURVEY_ALL_SCORES=)
same => n,Set(SURVEY_ANY_ANS=0)
same => n(survey_t_loop),GotoIf($[${SURVEY_Q_IDX} > ${SURVEY_Q_CNT}]?survey_t_done)
same => n,Set(CUR_Q_WAV=${CUT(SURVEY_Q_WAVS,&,${SURVEY_Q_IDX})})
same => n,Set(CUR_Q_WAV=${IF($["${CUR_Q_WAV}" = ""]?tr_anket_soru:${CUR_Q_WAV})})
same => n,Set(SURVEY_SCORE=)
same => n,Read(SURVEY_SCORE,/var/spool/asterisk/monitor/${CUR_Q_WAV},${SURVEY_MAX_DIGITS},,,${SURVEY_TIMEOUT})
same => n,Set(SURVEY_ANY_ANS=${IF($["${SURVEY_SCORE}" != ""]?1:${SURVEY_ANY_ANS})})
same => n,Set(SURVEY_ALL_SCORES=${IF($[${SURVEY_Q_IDX} = 1]?${SURVEY_SCORE}:${SURVEY_ALL_SCORES},${SURVEY_SCORE})})
same => n,Set(SURVEY_Q_IDX=$[${SURVEY_Q_IDX} + 1])
same => n,Goto(survey_t_loop)
same => n(survey_t_done),Set(SURVEY_RES=${CURL(http://127.0.0.1:8000/api/queues/survey/submit?call_id=${CALL_UUID}&queue_ext=${SURVEY_Q_EXT}&agent_ext=${URIENCODE(${MEMBERINTERFACE})}&caller=${CALLERID(num)}&score=${URIENCODE(${SURVEY_ALL_SCORES})})})
same => n,GotoIf($["${SURVEY_ANY_ANS}" != "1"]?hangup_transfer)
same => n,Playback(/var/spool/asterisk/monitor/${SURVEY_TY_WAV})
same => n(hangup_transfer),Hangup()

[webrtc_agents]
; WebRTC istemcileri ve Masa Telefonları (temsilciler) bu context üzerinden görüşme yapar

__WEBRTC_FEATURES_BLOCK__

; Otel / PMS Özellik Kodları: Kat Hizmetleri (*71 Temiz, *72 Kirli, *73 Arıza, *78 Onaylı) ve Uyandırma (*55 Kur, *56 İptal)
; Not: *74 kodu Yönetici/Sekreter moduna aittir; çakışmayı önlemek için Onaylı kodu *78 kullanır.
exten => _*7[1238],1,NoOp(Otel Kat Hizmetleri Kodu: Dahili=${CALLERID(num)} Kod=${EXTEN:1})
same => n,Answer()
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(HK_RES=${CURL(http://127.0.0.1:8000/api/hotel/dialplan/housekeeping?ext=${URIENCODE(${CALLERID(num)})}&code=${EXTEN:1})})
same => n,Playback(${IF($["${HK_RES}" = "OK"]?beep:beeperr)})
same => n,Hangup()

exten => *55,1,NoOp(Otel Uyandirma Kurma: Dahili=${CALLERID(num)})
same => n,Answer()
same => n,Wait(0.3)
same => n,Playback(beep)
same => n,Read(WAKE_HHMM,,4,,2,8)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(WK_RES=${CURL(http://127.0.0.1:8000/api/hotel/dialplan/wakeup?ext=${URIENCODE(${CALLERID(num)})}&time=${URIENCODE(${WAKE_HHMM})})})
same => n,Playback(${IF($["${WK_RES}" = "OK"]?beep:beeperr)})
same => n,Hangup()

exten => *56,1,NoOp(Otel Uyandirma Iptal: Dahili=${CALLERID(num)})
same => n,Answer()
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(WK_C_RES=${CURL(http://127.0.0.1:8000/api/hotel/dialplan/wakeup-cancel?ext=${URIENCODE(${CALLERID(num)})})})
same => n,Playback(${IF($["${WK_C_RES}" = "OK"]?beep:beeperr)})
same => n,Hangup()

; Cihaz Değiştir / Çağrı Devralma (Boştaki Cihazdan Doğrudan Çekme — __CALL_FLIP_CODE__)
exten => __CALL_FLIP_CODE__,1,NoOp(Cihaz Degistir Dogrudan Cekme [__CALL_FLIP_CODE__]: Kanal=${CHANNEL(name)}, Arayan=${CALLERID(num)})
same => n,Gosub(hotdesk_cid_sub,s,1)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(CF_PULL=${CURL(http://127.0.0.1:8000/api/calls/call-flip/resolve-pull?caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,Set(CF_P_ST=${CUT(CF_PULL,|,1)})
same => n,GotoIf($["${CF_P_ST}" != "ALLOW"]?cf_pull_deny)
same => n,Set(CF_P_PEER=${CUT(CF_PULL,|,2)})
same => n,Set(__CALL_UUID=${CUT(CF_PULL,|,3)})
same => n,Set(CF_P_NUM=${CUT(CF_PULL,|,4)})
same => n,Set(CF_P_NAME=${CUT(CF_PULL,|,5)})
same => n,Set(CF_P_OUT=${CUT(CF_PULL,|,6)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(CONNECTEDLINE(num,i)=${CF_P_NUM})
same => n,Set(CONNECTEDLINE(name,i)=${CF_P_NAME})
same => n,Answer()
same => n,Wait(0.15)
same => n,Playback(beep)
same => n,GotoIf($["${CF_P_OUT}" = "1" & "${CALL_UUID}" != ""]?cf_pull_rec:cf_pull_br)
same => n(cf_pull_rec),MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,abr(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n(cf_pull_br),Bridge(${CF_P_PEER},kKtT)
same => n,Hangup()
same => n(cf_pull_deny),Answer()
same => n,Wait(0.2)
same => n,Playback(beeperr)
same => n,Hangup()

; Yönetici AI Sekreter — Giden Arama & Bağlama (__AI_CONCIERGE_CODE__)
exten => __AI_CONCIERGE_CODE__,1,NoOp(Yonetici AI Sekreter Komut Cagrisi [__AI_CONCIERGE_CODE__]: Kanal=${CHANNEL(name)}, Arayan=${CALLERID(num)})
same => n,Gosub(hotdesk_cid_sub,s,1)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURLOPT(conntimeout)=2)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(AC_CMD_RES=${CURL(http://127.0.0.1:8000/api/calls/register_ai_concierge_command?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,Set(AC_CMD_ST=${CUT(AC_CMD_RES,|,1)})
same => n,GotoIf($["${AC_CMD_ST}" = "ALLOW"]?ac_cmd_allow)
same => n,GotoIf($["${AC_CMD_ST}" = "BUSY"]?ac_cmd_busy:ac_cmd_deny)
same => n(ac_cmd_allow),Answer()
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(ac_cmd_busy),Set(AC_BUSY_WAV=${CUT(AC_CMD_RES,|,2)})
same => n,Answer()
same => n,Wait(0.2)
same => n,GotoIf($["${AC_BUSY_WAV}" = ""]?ac_cmd_busy_beep)
same => n,Playback(/var/spool/asterisk/monitor/${AC_BUSY_WAV})
same => n,Hangup(17)
same => n(ac_cmd_busy_beep),Playback(beeperr)
same => n,Hangup(17)
same => n(ac_cmd_deny),Answer()
same => n,Wait(0.2)
same => n,Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama)
same => n,Hangup(21)

; Ses ve Yankı Testi (Echo Test — *43)
exten => *43,1,NoOp(Ses ve Yanki Testi [*43]: Kanal=${CHANNEL(name)}, Arayan=${CALLERID(num)})
same => n,Answer()
same => n,Wait(0.5)
same => n,Playback(beep)
same => n,Echo()
same => n,Hangup()

; +90 veya + ile başlayan dış hat aramalarını başında + olmadan yönlendir
exten => _+X.,1,Goto(webrtc_agents,${EXTEN:1},1)

; Dış hat aramaları için (0 ile başlayan numaralar - Güvenlik & Toll-Fraud ACL Korumalı + Multi-Trunk Failover)
exten => _0.,1,Set(CONNECTEDLINE(num,i)=${EXTEN})
same => n,Set(CONNECTEDLINE(name,i)=${EXTEN})
same => n,Gosub(hotdesk_cid_sub,s,1)
same => n,NoOp(Dis arama guvenlik kontrolu: Arayan=${CALLERID(num)}, Aranan=${EXTEN})"""
    ext_content = ext_content.replace("__TRUNK_INBOUND_BLOCK__", trunk_inbound_str).replace("__WEBRTC_FEATURES_BLOCK__", webrtc_header_and_features).replace("__CALL_FLIP_CODE__", call_flip_code).replace("__AI_CONCIERGE_CODE__", ai_concierge_code) + """
same => n(outbound_start),Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(GROUP(sub_out)=${CALLERID(num)})
same => n,Set(SUB_OUT_CNT=${GROUP_COUNT(${CALLERID(num)}@sub_out)})
same => n,Set(OB_HDR_VIA=${IF($["${CHANNEL(channeltype)}"="PJSIP"]?${PJSIP_HEADER(read,Via)}:${SIP_HEADER(Via)})})
same => n,Set(OB_HDR_UA=${IF($["${CHANNEL(channeltype)}"="PJSIP"]?${PJSIP_HEADER(read,User-Agent)}:${SIP_HEADER(User-Agent)})})
same => n,Set(OUT_ACL=${CURL(http://127.0.0.1:8000/api/acl/check_outbound_call?caller=${CALLERID(num)}&callee=${EXTEN}&channel=${URIENCODE(${CHANNEL(name)})}&via=${URIENCODE(${OB_HDR_VIA})}&sub_active=${SUB_OUT_CNT}&ua=${URIENCODE(${OB_HDR_UA})})})
same => n,GotoIf($["${OUT_ACL}" = "ALLOW" | "${OUT_ACL}" = ""]?allow_out)
same => n,GotoIf($["${CUT(OUT_ACL,:,1)}" = "PIN_REQUIRED"]?pin_check_out:deny_out)
same => n(pin_check_out),Gosub(outbound_pin_auth_sub,s,1(${CUT(OUT_ACL,:,2)},${EXTEN}))
same => n,GotoIf($["${GOSUB_RETVAL}" = "ALLOW"]?allow_out)
same => n,Hangup(21)
same => n(deny_out),NoOp(GUVENLIK ENGELI: Yetkisiz veya sahte dis arama reddedildi -> Arayan=${CALLERID(num)}, Aranan=${EXTEN}, Sebep=${OUT_ACL})
same => n,Progress()
same => n,Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama,noanswer)
same => n,Hangup(21)
same => n(allow_out),NoOp(Dis arama onaylandi: Arayan=${CALLERID(num)}, Aranan=${EXTEN}, MevcutUUID=${CALL_UUID})
same => n,GotoIf($["${CALL_UUID}" != ""]?already_registered_out)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=outbound&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny_out)
same => n,Goto(out_do_mix)
same => n(already_registered_out),Set(__APPEND_REC=1)
same => n,Set(TR_MARK=${CURL(http://127.0.0.1:8000/api/calls/mark_transfer_leg?call_id=${URIENCODE(${CALL_UUID})}&target_ext=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&blindtransfer=${URIENCODE(${BLINDTRANSFER})}&transferer=${URIENCODE(${TRANSFERERNAME})})})
same => n(out_do_mix),StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,${IF($["${APPEND_REC}"="1"]?ab:b)}r(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Set(DIAL_NUM=${IF($["${EXTEN:0:1}"="0"]?90${EXTEN:1}:${EXTEN})})
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${DIAL_NUM},60,0))
same => n,Hangup()

; AMI Bridge (Kontrollü Transfer) sonrası karşı taraf kapattığında callee kanalının 'i' (hatalı tuşlama) dalına düşmesini engelle
exten => s,1,NoOp(Bridged kanal temiz kapatiliyor: Kanal=${CHANNEL(name)}, CallID=${CALL_UUID})
same => n,Hangup()

exten => h,1,NoOp(Temsilci aramasi sonlandi. Call ID: ${CALL_UUID}, Status: ${DIALSTATUS}, QueueStatus: ${QUEUESTATUS}, Member: ${MEMBERINTERFACE}, Cause: ${HANGUPCAUSE})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&queuestatus=${QUEUESTATUS}&memberinterface=${URIENCODE(${MEMBERINTERFACE})}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_h),NoOp(Hangup tamamlandi)

; İç hat (Diğer temsilciler & Dahililer: 10-999999), Konferans Odaları, Kuyruklar, Hızlı Aramalar ve Prefix'li Dış Aramalar (>= 7 hane)
exten => _[1-9]X!,1,Set(CONNECTEDLINE(num,i)=${EXTEN})
same => n,Set(CONNECTEDLINE(name,i)=${EXTEN})
same => n,Gosub(hotdesk_cid_sub,s,1)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(EM_CHK=${CURL(http://127.0.0.1:8000/api/trunks/check_emergency?callee=${URIENCODE(${EXTEN})})})
same => n,GotoIf($["${EM_CHK}" = "EMERGENCY"]?emergency_route_ext)
same => n,Set(SPEC_TARGET=${CURL(http://127.0.0.1:8000/api/conferences/resolve_dial?exten=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&call_id=${URIENCODE(${CALL_UUID})})})
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "CONF"]?conf_route_ext)
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "QUEUE"]?queue_route_ext)
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "RINGGROUP"]?ringgroup_route_ext)
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "EMERG_ALERT_DENY"]?emerg_alert_deny_ext)
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "EMERG_ALERT"]?emerg_alert_route_ext)
same => n,GotoIf($["${CUT(SPEC_TARGET,|,1)}" = "SPEEDDIAL"]?speeddial_route_ext)
same => n,GotoIf($[${LEN(${EXTEN})} >= 7]?outbound_route_ext)
same => n,NoOp(Dahili arama basladi: Arayan=${CALLERID(num)}, Aranan=${EXTEN}, FwdChain=${FWD_CHAIN}, FwdHop=${FWD_HOP}, RDNIS=${CALLERID(rdnis)})
same => n,GotoIf($["${BLINDTRANSFER}" != "" | "${TRANSFERERNAME}" != ""]?reset_fwd_chain_fresh)
same => n,GotoIf($["${FWD_CHAIN}" != ""]?check_fwd_chain_hop)
same => n,GotoIf($["${CALLERID(rdnis)}" != "" & "${CALLERID(rdnis)}" = "${EXTEN}"]?fwd_loop_blocked)
same => n(reset_fwd_chain_fresh),Set(__FWD_HOP=0)
same => n,Set(__FWD_CHAIN=|${CALLERID(num)}|${EXTEN}|)
same => n,Goto(after_fwd_chain_guard)
same => n(check_fwd_chain_hop),Set(__FWD_HOP=$[${IF($["${FWD_HOP}"=""]?0:${FWD_HOP})} + 1])
same => n,GotoIf($[${FWD_HOP} > 5]?fwd_loop_blocked)
same => n,GotoIf($[${REGEX("[|]${EXTEN}[|]" ${FWD_CHAIN})} = 1]?fwd_loop_blocked)
same => n,Set(__FWD_CHAIN=${FWD_CHAIN}${EXTEN}|)
same => n(after_fwd_chain_guard),GotoIf($["${CALL_UUID}" != ""]?already_registered_int)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny)
same => n,Goto(check_int_acl)
same => n(already_registered_int),Set(__APPEND_REC=1)
same => n,Set(TR_MARK=${CURL(http://127.0.0.1:8000/api/calls/mark_transfer_leg?call_id=${URIENCODE(${CALL_UUID})}&target_ext=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&blindtransfer=${URIENCODE(${BLINDTRANSFER})}&transferer=${URIENCODE(${TRANSFERERNAME})})})
same => n(check_int_acl),Set(ACL_RESULT=${CURL(http://127.0.0.1:8000/api/acl/check_subscriber_call?caller=${CALLERID(num)}&callee=${EXTEN})})
same => n,GotoIf($["${ACL_RESULT}" = "DENY"]?deny:allow)
same => n(deny),NoOp(ACL REDDEDILDI: Yetkisiz arama)
same => n,Set(DIALSTATUS=FAILED)
same => n,Progress()
same => n,Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama,noanswer)
same => n,Hangup(21)
same => n(conf_route_ext),NoOp(KONFERANS ODASI ARAMASI: Oda=${EXTEN}, Arayan=${CALLERID(num)})
same => n,GotoIf($["${CALL_UUID}" != ""]?conf_already_reg)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny)
same => n(conf_already_reg),Gosub(conference_bridge_sub,s,1(${CUT(SPEC_TARGET,|,2)},${CUT(SPEC_TARGET,|,3)},${CUT(SPEC_TARGET,|,4)}))
same => n,Hangup()
same => n(queue_route_ext),NoOp(DAHILI KUYRUK ARAMASI: Kuyruk=${CUT(SPEC_TARGET,|,2)}, Arayan=${CALLERID(num)})
same => n,GotoIf($["${CALL_UUID}" != ""]?q_ext_already_reg)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny)
same => n,Goto(q_ext_do_mix)
same => n(q_ext_already_reg),Set(__APPEND_REC=1)
same => n,Set(TR_MARK=${CURL(http://127.0.0.1:8000/api/calls/mark_transfer_leg?call_id=${URIENCODE(${CALL_UUID})}&target_ext=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&blindtransfer=${URIENCODE(${BLINDTRANSFER})}&transferer=${URIENCODE(${TRANSFERERNAME})})})
same => n(q_ext_do_mix),Answer()
same => n,StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,${IF($["${APPEND_REC}"="1"]?ab:b)}r(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Gosub(queue_router_sub,s,1(${CUT(SPEC_TARGET,|,2)}))
same => n,Hangup()
same => n(ringgroup_route_ext),NoOp(DAHILI CALMA GRUBU ARAMASI: Grup=${CUT(SPEC_TARGET,|,2)}, Arayan=${CALLERID(num)})
same => n,GotoIf($["${CALL_UUID}" != ""]?rg_ext_already_reg)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny)
same => n,Goto(rg_ext_do_mix)
same => n(rg_ext_already_reg),Set(__APPEND_REC=1)
same => n,Set(TR_MARK=${CURL(http://127.0.0.1:8000/api/calls/mark_transfer_leg?call_id=${URIENCODE(${CALL_UUID})}&target_ext=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&blindtransfer=${URIENCODE(${BLINDTRANSFER})}&transferer=${URIENCODE(${TRANSFERERNAME})})})
same => n(rg_ext_do_mix),StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,${IF($["${APPEND_REC}"="1"]?ab:b)}r(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Gosub(ring_group_router_sub,s,1(${CUT(SPEC_TARGET,|,2)}))
same => n,Hangup()
same => n(emerg_alert_deny_ext),NoOp(ACIL DURUM BILDIRIM YETKISIZ ARAMA REDDEDILDI: ID=${CUT(SPEC_TARGET,|,2)} Ext=${CUT(SPEC_TARGET,|,3)} Arayan=${CALLERID(num)})
same => n,Set(DIALSTATUS=FAILED)
same => n,Progress()
same => n,Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama,noanswer)
same => n,Hangup(21)
same => n(emerg_alert_route_ext),NoOp(ACIL DURUM BILDIRIM MERKEZI TETIKLEME: ID=${CUT(SPEC_TARGET,|,2)} Ext=${CUT(SPEC_TARGET,|,3)} Arayan=${CALLERID(num)})
same => n,Gosub(emergency_alert_trigger_sub,s,1(${CUT(SPEC_TARGET,|,2)},${CUT(SPEC_TARGET,|,3)},${CUT(SPEC_TARGET,|,4)},${CUT(SPEC_TARGET,|,5)}))
same => n,Hangup()
same => n(speeddial_route_ext),NoOp(HIZLI ARAMA YONLENDIRMESI: Kod=${EXTEN} -> Hedef=${CUT(SPEC_TARGET,|,2)} Hop=${SD_HOP})
same => n,Set(__SD_HOP=$[${IF($["${SD_HOP}"=""]?0:${SD_HOP})} + 1])
same => n,GotoIf($[${SD_HOP} > 3 | "${CUT(SPEC_TARGET,|,2)}" = "${EXTEN}"]?fwd_loop_blocked)
same => n,Goto(webrtc_agents,${CUT(SPEC_TARGET,|,2)},1)
same => n(emergency_route_ext),NoOp(ACIL DURUM ARAMASI [ACL/LIMIT BYPASS]: Arayan=${CALLERID(num)}, Acil=${EXTEN})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=outbound&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,br(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${EXTEN},60,1))
same => n,Hangup()
same => n(outbound_route_ext),NoOp(Prefixli veya 7+ haneli dis arama yonlendiriliyor: Arayan=${CALLERID(num)}, Aranan=${EXTEN})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(GROUP(sub_out)=${CALLERID(num)})
same => n,Set(SUB_OUT_CNT=${GROUP_COUNT(${CALLERID(num)}@sub_out)})
same => n,Set(OB_HDR_VIA=${IF($["${CHANNEL(channeltype)}"="PJSIP"]?${PJSIP_HEADER(read,Via)}:${SIP_HEADER(Via)})})
same => n,Set(OB_HDR_UA=${IF($["${CHANNEL(channeltype)}"="PJSIP"]?${PJSIP_HEADER(read,User-Agent)}:${SIP_HEADER(User-Agent)})})
same => n,Set(OUT_ACL=${CURL(http://127.0.0.1:8000/api/acl/check_outbound_call?caller=${CALLERID(num)}&callee=${EXTEN}&channel=${URIENCODE(${CHANNEL(name)})}&via=${URIENCODE(${OB_HDR_VIA})}&sub_active=${SUB_OUT_CNT}&ua=${URIENCODE(${OB_HDR_UA})})})
same => n,GotoIf($["${OUT_ACL}" = "ALLOW" | "${OUT_ACL}" = ""]?allow_out_ext)
same => n,GotoIf($["${CUT(OUT_ACL,:,1)}" = "PIN_REQUIRED"]?pin_check_out_ext:deny_out_ext)
same => n(pin_check_out_ext),Gosub(outbound_pin_auth_sub,s,1(${CUT(OUT_ACL,:,2)},${EXTEN}))
same => n,GotoIf($["${GOSUB_RETVAL}" = "ALLOW"]?allow_out_ext)
same => n,Hangup(21)
same => n(deny_out_ext),NoOp(GUVENLIK ENGELI: Yetkisiz veya sahte dis arama reddedildi -> Arayan=${CALLERID(num)}, Aranan=${EXTEN}, Sebep=${OUT_ACL})
same => n,Progress()
same => n,Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama,noanswer)
same => n,Hangup(21)
same => n(allow_out_ext),NoOp(Dis arama onaylandi: Arayan=${CALLERID(num)}, Aranan=${EXTEN}, MevcutUUID=${CALL_UUID})
same => n,GotoIf($["${CALL_UUID}" != ""]?already_registered_out_ext)
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=outbound&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CURL_RESULT}" = "BLOCKED"]?deny_out_ext)
same => n,Goto(out_ext_do_mix)
same => n(already_registered_out_ext),Set(__APPEND_REC=1)
same => n,Set(TR_MARK=${CURL(http://127.0.0.1:8000/api/calls/mark_transfer_leg?call_id=${URIENCODE(${CALL_UUID})}&target_ext=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&blindtransfer=${URIENCODE(${BLINDTRANSFER})}&transferer=${URIENCODE(${TRANSFERERNAME})})})
same => n(out_ext_do_mix),StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,${IF($["${APPEND_REC}"="1"]?ab:b)}r(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,Set(DIAL_NUM=${IF($["${EXTEN:0:1}"="0"]?90${EXTEN:1}:${EXTEN})})
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${DIAL_NUM},60,0))
same => n,Hangup()
same => n(allow),NoOp(ACL ONAYLANDI: On Yonlendirme Kontrol Ediliyor)
same => n,Set(ORIG_EXTEN=${EXTEN})
same => n,StopMixMonitor()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,${IF($["${APPEND_REC}"="1"]?ab:b)}r(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))

; 1. Ön Yönlendirme, Yönetici-Sekreter Filtresi ve Aktif Profil Kontrolü
same => n,Set(FWD_PRE=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_forwarding?extension=${EXTEN}&dialstatus=BEFORE_DIAL&caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&chain=${URIENCODE(${FWD_CHAIN})})})
same => n,Set(FWD_STATUS=${CUT(FWD_PRE,:,1)})
same => n,Set(FWD_TARGET=${CUT(FWD_PRE,:,2)})
same => n,Set(FWD_TIMEOUT=${CUT(FWD_PRE,:,3)})
same => n,Set(FWD_CW=${CUT(FWD_PRE,:,4)})
same => n,Set(FWD_CW=${IF($["${FWD_CW}"="0"]?0:1)})
same => n,Set(FWD_CALLEE_NAME=${CUT(FWD_PRE,:,5)})
same => n,Set(CONNECTEDLINE(num,i)=${EXTEN})
same => n,Set(CONNECTEDLINE(name,i)=${IF($["${FWD_CALLEE_NAME}" != ""]?${FWD_CALLEE_NAME}:${EXTEN})})
same => n,Set(DIAL_TIMEOUT=${IF($[${ISNULL(${FWD_TIMEOUT})} | "${FWD_TIMEOUT}"=""]?30:${FWD_TIMEOUT})})
same => n,GotoIf($["${FWD_STATUS}"="LOOP"]?fwd_loop_blocked)
same => n,GotoIf($["${FWD_STATUS}"="AFTER_HOURS"]?after_hours_ext)
same => n,GotoIf($["${FWD_STATUS}"="ALLOW"]?forward_call:dial_pjsip)

; 2. PJSIP Dahili Arama (WebPhone + Tüm Aktif SIP Cihazları Eşzamanlı + 2. Çağrı / Meşgul Anonsu)
same => n(dial_pjsip),Set(AG_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${EXTEN}&format=list&caller_channel=${URIENCODE(${CHANNEL(name)})}&incoming_did=${URIENCODE(${ORIG_INBOUND_DID})})})
same => n,GotoIf($["${AG_EP_LIST}" = "NONE" | "${AG_EP_LIST}" = ""]?after_dial_pjsip)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${AG_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = ""]?after_dial_pjsip)
same => n,Set(CONNECTEDLINE(num,i)=${EXTEN})
same => n,Set(CONNECTEDLINE(name)=${IF($["${FWD_CALLEE_NAME}" != ""]?${FWD_CALLEE_NAME}:${EXTEN})})
same => n,Set(DR_EXT_RES=${CURL(http://127.0.0.1:8000/api/calls/resolve_ring_profile?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${EXTEN})})})
same => n,Set(DR_EXT_TOK=${CUT(DR_EXT_RES,|,1)})
same => n,Set(DR_EXT_BC=${CUT(DR_EXT_RES,|,2)})
same => n,Set(DR_EXT_OPT=${IF($["${DR_EXT_TOK}" != "" & "${DR_EXT_TOK}" != "NONE"]?b(apply-distinctive-ring^s^1(${DR_EXT_TOK},${DR_EXT_BC})):)})
same => n,GotoIf($["${SUB_ANY_BUSY}" != "1"]?dial_pjsip_normal)
same => n,GotoIf($["${FWD_CW}" = "0"]?dial_pjsip_cw_disabled)
same => n,NoOp(2. CAGRI AKTIF [MESGUL ANONSU + ESZAMANLI CALDIRMA]: ${MULTI_DIAL_STR} Timeout=${DIAL_TIMEOUT}s)
same => n,Progress()
same => n,GotoIf($[${STAT(e,/var/lib/asterisk/moh/nornia_busy_cw/01_busy_cw.wav)}]?dial_pjsip_cw_moh:dial_pjsip_normal)
same => n(dial_pjsip_cw_moh),Dial(${MULTI_DIAL_STR},${DIAL_TIMEOUT},tTgIm(nornia_busy_cw)${DR_EXT_OPT})
same => n,Goto(after_dial_pjsip)
same => n(dial_pjsip_cw_disabled),NoOp(2. CAGRI KAPALI - ABONE MESGUL: ${EXTEN} -> Direkt Mesgul Anonsu / Yonlendirme)
same => n,Set(DIALSTATUS=BUSY)
same => n,Goto(after_dial_pjsip)
same => n(dial_pjsip_normal),NoOp(PJSIP Dahiliye Arama Yapiliyor [Coklu SIP Cihazi]: ${MULTI_DIAL_STR} Timeout=${DIAL_TIMEOUT}s)
same => n,Dial(${MULTI_DIAL_STR},${DIAL_TIMEOUT},tTgI${DR_EXT_OPT})
same => n(after_dial_pjsip),NoOp(PJSIP Arama Sonucu: ${DIALSTATUS})
same => n,GotoIf($["${DIALSTATUS}"="ANSWER"]?end_call)

; 3. Sonrası Yönlendirme / Beni Takip Et (1. Adım) ve Profil Zaman Aşımı Kontrolü
same => n,Set(ORIG_EXTEN=${EXTEN})
same => n,Set(FWD_STEP=1)
same => n,Set(FWD_POST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_forwarding?extension=${ORIG_EXTEN}&dialstatus=${DIALSTATUS}&step=1&caller=${URIENCODE(${CALLERID(num)})}&chain=${URIENCODE(${FWD_CHAIN})})})
same => n,Set(FWD_STATUS=${CUT(FWD_POST,:,1)})
same => n,Set(FWD_TARGET=${CUT(FWD_POST,:,2)})
same => n,Set(FWD_TIMEOUT=${CUT(FWD_POST,:,3)})
same => n,Set(STEP_TIMEOUT=${IF($[${ISNULL(${FWD_TIMEOUT})} | "${FWD_TIMEOUT}"=""]?25:${FWD_TIMEOUT})})
same => n,GotoIf($["${FWD_STATUS}"="LOOP"]?fwd_loop_blocked)
same => n,GotoIf($["${FWD_STATUS}"="ALLOW"]?forward_call:end_call)

; 4. Yönlendirme ve Beni Takip Et Uygulama Bağlamı
same => n(forward_call),NoOp(Yonlendirme Aktif [Adim=${FWD_STEP}]! Hedef: ${FWD_TARGET} Timeout: ${STEP_TIMEOUT}s)
same => n,GotoIf($["${FWD_TARGET}"="BUSY"]?mark_omni_busy)
same => n,GotoIf($["${FWD_TARGET}"="HANGUP" | "${FWD_TARGET}"="NONE"]?end_call)
same => n,GotoIf($["${FWD_TARGET}"="VOICEMAIL"]?voicemail_fwd)
same => n,GotoIf($["${FWD_TARGET}"="AI_ASSISTANT"]?ai_assistant_fwd)
same => n,GotoIf($["${FWD_TARGET:0:6}"="QUEUE_"]?queue_fwd)
same => n,GotoIf($["${FWD_TARGET:0:10}"="RINGGROUP_"]?ringgroup_fwd)
same => n,Set(RAW_NUM=${IF($["${FWD_TARGET:0:1}"="0"]?90${FWD_TARGET:1}:${FWD_TARGET})})
same => n,Set(CLEAN_TARGET=${IF($["${RAW_NUM:0:2}"="90"]?${RAW_NUM}:90${RAW_NUM})})
same => n,GotoIf($[${LEN(${FWD_TARGET})} < 6]?dial_internal_fwd:dial_external_fwd)

same => n(queue_fwd),NoOp(Kuyruk Aktarimi Baslatiliyor: ${FWD_TARGET:6})
same => n,Gosub(queue_router_sub,s,1(${FWD_TARGET:6}))
same => n,Goto(end_call)

same => n(ringgroup_fwd),NoOp(Calma Grubu Aktarimi Baslatiliyor: ${FWD_TARGET:10})
same => n,Gosub(ring_group_router_sub,s,1(${FWD_TARGET:10}))
same => n,Goto(end_call)

same => n(voicemail_fwd),NoOp(Sesli Mesaj / Voicemail Kaydi Baslatiliyor: ${ORIG_EXTEN})
same => n,Gosub(voicemail_record_sub,s,1(${IF($["${ORIG_EXTEN}" != ""]?${ORIG_EXTEN}:${EXTEN})}))
same => n,Hangup()

same => n(ai_assistant_fwd),NoOp(KISISEL AI SEKRETER BASLATILIYOR: CallID=${CALL_UUID}, Abone=${ORIG_EXTEN}, Arayan=${CALLERID(num)}, Durum=${DIALSTATUS})
same => n,Set(CURLOPT(conntimeout)=2)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(AI_SEC_REG=${CURL(http://127.0.0.1:8000/api/calls/register_personal_ai_secretary?call_id=${URIENCODE(${CALL_UUID})}&extension=${URIENCODE(${IF($["${ORIG_EXTEN}" != ""]?${ORIG_EXTEN}:${EXTEN})})}&caller=${URIENCODE(${CALLERID(num)})}&reason=${URIENCODE(${DIALSTATUS})})})
same => n,Answer()
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()

same => n(dial_internal_fwd),NoOp(Ic Dahili / SIP Cihazlari Yonlendirme: ${FWD_TARGET} Timeout=${STEP_TIMEOUT}s Chain=${FWD_CHAIN} Hop=${FWD_HOP})
same => n,Set(__FWD_HOP=$[${IF($["${FWD_HOP}"=""]?0:${FWD_HOP})} + 1])
same => n,GotoIf($[${FWD_HOP} > 5]?fwd_loop_blocked)
same => n,GotoIf($["${FWD_TARGET}" != "${ORIG_EXTEN}" & ${REGEX("[|]${FWD_TARGET}[|]" ${FWD_CHAIN})} = 1]?fwd_loop_blocked)
same => n,Set(__FWD_CHAIN=${IF($["${FWD_CHAIN}"=""]?|${CALLERID(num)}|${ORIG_EXTEN}|:${FWD_CHAIN})}${FWD_TARGET}|)
same => n,Set(FWD_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${FWD_TARGET}&format=list)})
same => n,GotoIf($["${FWD_EP_LIST}" != "" & "${FWD_EP_LIST}" != "NONE"]?fwd_build_multi)
same => n,Set(FWD_EP_LIST=${FWD_TARGET})
same => n(fwd_build_multi),Gosub(build_multi_pjsip_dial_sub,s,1(${FWD_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" != ""]?fwd_use_multi)
same => n,Set(F_DIAL_STR=PJSIP/${FWD_TARGET})
same => n,Goto(fwd_exec_dial)
same => n(fwd_use_multi),Set(F_DIAL_STR=${MULTI_DIAL_STR})
same => n(fwd_exec_dial),Dial(${F_DIAL_STR},${STEP_TIMEOUT},tTg)
same => n,GotoIf($["${DIALSTATUS}"="ANSWER"]?end_call:check_step2)

same => n(dial_external_fwd),NoOp(Dis Hat / Mobil Telefon Yonlendirme [Multi-Trunk Failover]: Hedef=${CLEAN_TARGET} Timeout=${STEP_TIMEOUT}s)
same => n,Gosub(outbound_failover_dial_sub,s,1(${CLEAN_TARGET},${CLEAN_TARGET},${STEP_TIMEOUT},0))
same => n,GotoIf($["${DIALSTATUS}"="ANSWER"]?end_call:check_step2)

; 5. Beni Takip Et (2. Adım) Kontrolü
same => n(check_step2),GotoIf($["${FWD_STEP}"="1"]?resolve_step2:end_call)
same => n(resolve_step2),Set(FWD_STEP=2)
same => n,Set(FWD_POST2=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_forwarding?extension=${ORIG_EXTEN}&dialstatus=${DIALSTATUS}&step=2&caller=${URIENCODE(${CALLERID(num)})}&chain=${URIENCODE(${FWD_CHAIN})})})
same => n,Set(FWD_STATUS=${CUT(FWD_POST2,:,1)})
same => n,Set(FWD_TARGET=${CUT(FWD_POST2,:,2)})
same => n,Set(FWD_TIMEOUT=${CUT(FWD_POST2,:,3)})
same => n,Set(STEP_TIMEOUT=${IF($[${ISNULL(${FWD_TIMEOUT})} | "${FWD_TIMEOUT}"=""]?30:${FWD_TIMEOUT})})
same => n,GotoIf($["${FWD_STATUS}"="LOOP"]?fwd_loop_blocked)
same => n,GotoIf($["${FWD_STATUS}"="ALLOW"]?forward_call:end_call)

same => n(after_hours_ext),NoOp(MESAI DISI DAHILI CAGRI ANONSU: Arayan=${CALLERID(num)} -> Dahili=${EXTEN}, Anons=${FWD_TARGET})
same => n,StopMixMonitor()
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AH_MRK=${CURL(http://127.0.0.1:8000/api/calls/mark_after_hours_missed?call_id=${URIENCODE(${CALL_UUID})}&extension=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Answer()
same => n,Wait(0.3)
same => n,GotoIf($["${FWD_TARGET}" = "" | "${FWD_TARGET}" = "NONE"]?after_hours_ext_hangup)
same => n,Playback(/var/spool/asterisk/monitor/${FWD_TARGET})
same => n(after_hours_ext_hangup),Set(DIALSTATUS=NOANSWER)
same => n,Hangup(19)

same => n(fwd_loop_blocked),NoOp(YONLENDIRME DONGUSU ENGELLENDI [LOOP PROTECTION]: Arayan=${CALLERID(num)}, Aranan=${EXTEN}, Hedef=${FWD_TARGET}, Zincir=${FWD_CHAIN}, Hop=${FWD_HOP})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(LOOP_LOG=${CURL(http://127.0.0.1:8000/api/calls/log_invalid?caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${IF($["${FWD_TARGET}" != "" & "${FWD_TARGET}" != "NONE"]?${FWD_TARGET}:${EXTEN})})}&category=forwarding_loop&chain=${URIENCODE(${FWD_CHAIN})}&asterisk_id=${UNIQUEID})})
same => n,Set(DIALSTATUS=CONGESTION)
same => n,Progress()
same => n,GotoIf($[${STAT(e,/var/spool/asterisk/monitor/tr_abone_ulasilamiyor.wav)}]?play_loop_wav)
same => n,Playback(beeperr,noanswer)
same => n,Hangup(20)
same => n(play_loop_wav),Playback(/var/spool/asterisk/monitor/tr_abone_ulasilamiyor,noanswer)
same => n,Hangup(20)
same => n(mark_omni_busy),Set(DIALSTATUS=BUSY)
same => n,Goto(end_call)

same => n(end_call),NoOp(Cagri tamamlandi veya yanitlanmadi: Status=${DIALSTATUS})
same => n,GotoIf($["${DIALSTATUS}"="ANSWER"]?check_post_call_survey)
same => n,GotoIf($["${FALLBACK_HANDLED}"="1"]?final_hangup)
same => n,Set(DIALSTATUS=${IF($["${DIALSTATUS}"=""]?NOANSWER:${DIALSTATUS})})
same => n,GotoIf($["${DIALSTATUS}"="CANCEL"]?hangup_cancel)
same => n,Progress()
same => n,GotoIf($["${DIALSTATUS}"="BUSY"]?play_busy:play_unavail)
same => n(play_busy),GotoIf($[${STAT(e,/var/spool/asterisk/monitor/tr_abone_mesgul.wav)}]?play_busy_wav)
same => n,Busy(3)
same => n,Hangup(17)
same => n(play_busy_wav),Playback(/var/spool/asterisk/monitor/tr_abone_mesgul,noanswer)
same => n,Hangup(17)
same => n(play_unavail),GotoIf($[${STAT(e,/var/spool/asterisk/monitor/tr_abone_ulasilamiyor.wav)}]?play_unavail_wav)
same => n,Playback(beeperr,noanswer)
same => n,Goto(after_play_unavail)
same => n(play_unavail_wav),Playback(/var/spool/asterisk/monitor/tr_abone_ulasilamiyor,noanswer)
same => n(after_play_unavail),GotoIf($["${DIALSTATUS}"="NOANSWER"]?hangup_noans:hangup_unavail)
same => n(hangup_noans),Hangup(19)
same => n(hangup_unavail),Hangup(20)
same => n(hangup_cancel),Hangup(16)
same => n(check_post_call_survey),GotoIf($["${SURVEY_ALREADY_DONE}" = "1" | "${SURVEY_OPT_IN}" = "0"]?final_hangup)
same => n,Set(EFF_AGENT_REF=${EXTEN})
same => n,GotoIf($["${MEMBERINTERFACE}" = ""]?run_post_survey)
same => n,Set(EFF_AGENT_REF=${MEMBERINTERFACE})
same => n(run_post_survey),Set(SURVEY_CFG=${CURL(http://127.0.0.1:8000/api/queues/survey/config?queue_ext=${EXTEN}&agent_ext=${URIENCODE(${EFF_AGENT_REF})}&call_id=${CALL_UUID}&opt_in=${URIENCODE(${SURVEY_OPT_IN})})})
same => n,GotoIf($["${CUT(SURVEY_CFG,:,1)}" != "ENABLED"]?final_hangup)
same => n,Set(SURVEY_Q_EXT=${CUT(SURVEY_CFG,:,2)})
same => n,Set(SURVEY_MAX_DIGITS=${CUT(SURVEY_CFG,:,3)})
same => n,Set(SURVEY_TIMEOUT=${CUT(SURVEY_CFG,:,4)})
same => n,Set(SURVEY_Q_WAVS=${CUT(SURVEY_CFG,:,5)})
same => n,Set(SURVEY_TY_WAV=${CUT(SURVEY_CFG,:,6)})
same => n,Set(SURVEY_Q_CNT=${CUT(SURVEY_CFG,:,7)})
same => n,Set(SURVEY_Q_CNT=${IF($["${SURVEY_Q_CNT}" = ""]?1:${SURVEY_Q_CNT})})
same => n,Set(SURVEY_Q_IDX=1)
same => n,Set(SURVEY_ALL_SCORES=)
same => n,Set(SURVEY_ANY_ANS=0)
same => n(survey_w_loop),GotoIf($[${SURVEY_Q_IDX} > ${SURVEY_Q_CNT}]?survey_w_done)
same => n,Set(CUR_Q_WAV=${CUT(SURVEY_Q_WAVS,&,${SURVEY_Q_IDX})})
same => n,Set(CUR_Q_WAV=${IF($["${CUR_Q_WAV}" = ""]?tr_anket_soru:${CUR_Q_WAV})})
same => n,Set(SURVEY_SCORE=)
same => n,Read(SURVEY_SCORE,/var/spool/asterisk/monitor/${CUR_Q_WAV},${SURVEY_MAX_DIGITS},,,${SURVEY_TIMEOUT})
same => n,Set(SURVEY_ANY_ANS=${IF($["${SURVEY_SCORE}" != ""]?1:${SURVEY_ANY_ANS})})
same => n,Set(SURVEY_ALL_SCORES=${IF($[${SURVEY_Q_IDX} = 1]?${SURVEY_SCORE}:${SURVEY_ALL_SCORES},${SURVEY_SCORE})})
same => n,Set(SURVEY_Q_IDX=$[${SURVEY_Q_IDX} + 1])
same => n,Goto(survey_w_loop)
same => n(survey_w_done),Set(SURVEY_RES=${CURL(http://127.0.0.1:8000/api/queues/survey/submit?call_id=${CALL_UUID}&queue_ext=${SURVEY_Q_EXT}&agent_ext=${URIENCODE(${EFF_AGENT_REF})}&caller=${CALLERID(num)}&score=${URIENCODE(${SURVEY_ALL_SCORES})})})
same => n,GotoIf($["${SURVEY_ANY_ANS}" != "1"]?final_hangup)
same => n,Playback(/var/spool/asterisk/monitor/${SURVEY_TY_WAV})
same => n(final_hangup),Hangup()

; Tek haneli hatalı tuşlama veya eşleşmeyen uzantı yakalayıcı (0-9, i)
exten => _[0-9],1,NoOp(Hatali Tek Haneli Tuslama: Arayan=${CALLERID(num)}, Aranan=${EXTEN})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(INV_LOG=${CURL(http://127.0.0.1:8000/api/calls/log_invalid?caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${EXTEN})}&category=invalid_dialplan&asterisk_id=${UNIQUEID})})
same => n,Progress()
same => n,Playback(beeperr,noanswer)
same => n,Hangup(28)

exten => i,1,NoOp(Eslesmeyen / Gecersiz Uzanti: Arayan=${CALLERID(num)}, Aranan=${INVALID_EXTEN})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(INV_LOG=${CURL(http://127.0.0.1:8000/api/calls/log_invalid?caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${INVALID_EXTEN})}&category=invalid_dialplan&asterisk_id=${UNIQUEID})})
same => n,Progress()
same => n,Playback(beeperr,noanswer)
same => n,Hangup(28)

[build_multi_pjsip_dial_sub]
; ARG1 = & ile ayrilmis PJSIP endpoint / trunk hedef listesi (orn: 1000&Ab8kP2x9&Merkez_Trunk/sip:81000@10.0.0.5:5060)
; NOT: PJSIP_DIAL_CONTACTS ve Sanal Abone trunk hedefleri iki nokta (:) icerdigi icin
; kesinlikle Asterisk IF() fonksiyonu icinde kullanilmamalidir (GotoIf ile birlestirilir).
exten => s,1,Set(MP_LIST=${ARG1})
same => n,Set(MULTI_DIAL_STR=)
same => n,Set(MP_CONTACTS=)
same => n,Set(MP_FB=)
same => n,Set(SUB_ANY_BUSY=0)
same => n,GotoIf($["${MP_LIST}" = "" | "${MP_LIST}" = "NONE"]?mp_ret)
same => n,Set(MP_IDX=1)
same => n(mp_loop),Set(MP_EP=${CUT(MP_LIST,&,${MP_IDX})})
same => n,GotoIf($["${MP_EP}" = ""]?mp_done)
same => n,GotoIf($["${MP_EP:0:4}" = "SIP/" | "${MP_EP:0:5}" = "SCCP/"]?mp_sip_fb:mp_pjsip_fb)
same => n(mp_sip_fb),GotoIf($["${MP_FB}" = ""]?mp_sfb_first:mp_sfb_append)
same => n(mp_sfb_first),Set(MP_FB=${MP_EP})
same => n,Goto(mp_sip_chk)
same => n(mp_sfb_append),Set(MP_FB=${MP_FB}&${MP_EP})
same => n(mp_sip_chk),Set(MP_SIP_ST=${DEVICE_STATE(${MP_EP})})
same => n,GotoIf($["${MP_SIP_ST}" = "INUSE" | "${MP_SIP_ST}" = "BUSY" | "${MP_SIP_ST}" = "RINGINUSE" | "${MP_SIP_ST}" = "ONHOLD"]?mp_sip_mark_busy:mp_sip_after_busy)
same => n(mp_sip_mark_busy),Set(SUB_ANY_BUSY=1)
same => n(mp_sip_after_busy),GotoIf($["${MP_SIP_ST}" = "UNAVAILABLE" | "${MP_SIP_ST}" = "INVALID"]?mp_next)
same => n,Set(MP_CUR_C=${MP_EP})
same => n,Goto(mp_c_add)
same => n(mp_pjsip_fb),GotoIf($["${MP_FB}" = ""]?mp_fb_first:mp_fb_append)
same => n(mp_fb_first),Set(MP_FB=PJSIP/${MP_EP})
same => n,Goto(mp_chk_type)
same => n(mp_fb_append),Set(MP_FB=${MP_FB}&PJSIP/${MP_EP})
same => n(mp_chk_type),Set(MP_AT_PART=${CUT(MP_EP,@,2)})
same => n,GotoIf($["${MP_AT_PART}" != ""]?mp_trunk_ep:mp_chk_c)
same => n(mp_trunk_ep),Set(MP_CUR_C=PJSIP/${MP_EP})
same => n,Goto(mp_c_add)
same => n(mp_chk_c),Set(MP_PJ_ST=${DEVICE_STATE(PJSIP/${MP_EP})})
same => n,GotoIf($["${MP_PJ_ST}" = "INUSE" | "${MP_PJ_ST}" = "BUSY" | "${MP_PJ_ST}" = "RINGINUSE" | "${MP_PJ_ST}" = "ONHOLD"]?mp_pj_mark_busy:mp_pj_after_busy)
same => n(mp_pj_mark_busy),Set(SUB_ANY_BUSY=1)
same => n(mp_pj_after_busy),Set(MP_RAW_C=${PJSIP_DIAL_CONTACTS(${MP_EP})})
same => n,GotoIf($["${MP_RAW_C}" = ""]?mp_next)
same => n,Set(MP_C_SECOND=${CUT(MP_RAW_C,&,2)})
same => n,GotoIf($["${MP_C_SECOND}" != ""]?mp_use_multi_c:mp_use_single_ep)
same => n(mp_use_single_ep),Set(MP_CUR_C=PJSIP/${MP_EP})
same => n,Goto(mp_c_add)
same => n(mp_use_multi_c),Set(MP_CUR_C=${MP_RAW_C})
same => n(mp_c_add),GotoIf($["${MP_CONTACTS}" = ""]?mp_c_first:mp_c_append)
same => n(mp_c_first),Set(MP_CONTACTS=${MP_CUR_C})
same => n,Goto(mp_next)
same => n(mp_c_append),Set(MP_CONTACTS=${MP_CONTACTS}&${MP_CUR_C})
same => n(mp_next),Set(MP_IDX=$[${MP_IDX} + 1])
same => n,Goto(mp_loop)
same => n(mp_done),GotoIf($["${MP_CONTACTS}" != ""]?mp_use_c:mp_use_fb)
same => n(mp_use_c),Set(MULTI_DIAL_STR=${MP_CONTACTS})
same => n,Return()
same => n(mp_use_fb),Set(MULTI_DIAL_STR=${MP_FB})
same => n(mp_ret),Return()

[queue_agent_ring]
; Kuyruk aramalarında temsilcinin WebPhone ve tüm aktif SIP Cihazlarını Kuyruk CallerID bilgisiyle eşzamanlı çaldırır
exten => _[1-9]X.,1,NoOp(Kuyruk Temsilci Cihaz Dagitim: Dahili=${EXTEN}, CallerID=${CALLERID(all)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)__JB_DIALPLAN_LINE__
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AG_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${EXTEN}&format=list&for_queue=1&queue_ext=${URIENCODE(${CUR_Q_EXT})}&incoming_did=${URIENCODE(${ORIG_INBOUND_DID})})})
same => n,GotoIf($["${AG_EP_LIST}" = "NONE" | "${AG_EP_LIST}" = ""]?ag_unavailable)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${AG_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = "" | "${MULTI_DIAL_STR}" = "PJSIP/"]?ag_unavailable)
same => n,NoOp(Kuyruk Temsilcisi Eszamanli Caldiriliyor [Coklu SIP Cihazi]: ${MULTI_DIAL_STR} | CallerID=${CALLERID(all)})
same => n,Set(DR_Q_RES=${CURL(http://127.0.0.1:8000/api/calls/resolve_ring_profile?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${CALLERID(num)})}&callee=${URIENCODE(${EXTEN})}&queue_ext=${URIENCODE(${CUR_Q_EXT})}&source=queue)})
same => n,Set(DR_Q_TOK=${CUT(DR_Q_RES,|,1)})
same => n,Set(DR_Q_BC=${CUT(DR_Q_RES,|,2)})
same => n,Set(DR_Q_OPT=${IF($["${DR_Q_TOK}" != "" & "${DR_Q_TOK}" != "NONE"]?b(apply-distinctive-ring^s^1(${DR_Q_TOK},${DR_Q_BC})):)})
same => n,Dial(${MULTI_DIAL_STR},,tTg${DR_Q_OPT})
same => n,Hangup()
same => n(ag_unavailable),Hangup(20)

[ai_queue_hints]
; ACD Kuyruk ici Yapay Zeka Temsilci Sanal Kanal (Slot) Durum Ipuclari
__AI_QUEUE_HINTS_BLOCK__

[ai_queue_slot_release]
exten => s,1,NoOp(AI Kuyruk Slotu Serbest Birakiliyor: ${ARG1})
same => n,Set(DEVICE_STATE(Custom:${ARG1})=NOT_INUSE)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AI_REL_RES=${CURL(http://127.0.0.1:8000/api/calls/release_ai_queue_slot?slot_key=${URIENCODE(${ARG1})})})
same => n,Return()

[ai_queue_pool]
exten => _ai_.,1,NoOp(AI Kuyruk Havuzu Cagrisi: Slot=${EXTEN}, Kuyruk=${CUR_Q_EXT}, Arayan=${CALLERID(num)})
same => n,Set(AI_SLOT_STATE_KEY=${TOUPPER(${EXTEN})})
same => n,GotoIf($["${DEVICE_STATE(Custom:${AI_SLOT_STATE_KEY})}" = "INUSE"]?ai_slot_busy)
same => n,Set(DEVICE_STATE(Custom:${AI_SLOT_STATE_KEY})=INUSE)
same => n,Set(CHANNEL(hangup_handler_push)=ai_queue_slot_release,s,1(${AI_SLOT_STATE_KEY}))
same => n,Set(AI_UUID_RAW=${UUID()})
same => n,Set(AI_MD5_VAL=${MD5(${UNIQUEID}${EPOCH}${EXTEN})})
same => n,Set(AI_CALL_UUID=${IF($[${ISNULL(${AI_UUID_RAW})}]?${AI_MD5_VAL:0:8}-${AI_MD5_VAL:8:4}-4${AI_MD5_VAL:13:3}-a${AI_MD5_VAL:17:3}-${AI_MD5_VAL:20:12}:${AI_UUID_RAW})})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AI_REG_RES=${CURL(http://127.0.0.1:8000/api/calls/register_ai_queue_slot?call_id=${AI_CALL_UUID}&parent_call_id=${URIENCODE(${CALL_UUID})}&slot_key=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&queue_ext=${URIENCODE(${CUR_Q_EXT})}&asterisk_id=${UNIQUEID})})
same => n,GotoIf($["${AI_REG_RES}" != "OK"]?ai_slot_busy)
same => n,Answer()
same => n,Set(TIMEOUT(absolute)=1800)
same => n,AudioSocket(${AI_CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
same => n(ai_slot_busy),NoOp(AI Kuyruk Slotu Mesgul/Reddedildi: ${EXTEN} [Sonuc=${AI_REG_RES}])
same => n,Hangup(17)

[mobile_transfer_context]
exten => s,1,NoOp(Mobil aktarim arandi ve cevaplandi. Arayan=${CALLERID(num)})
same => n,Progress()
same => n,Answer()
same => n,Playback(/var/spool/asterisk/monitor/summary_${CALL_UUID})
same => n,Bridge(${CUSTOMER_CHANNEL})
same => n,Hangup()

[nornia_outbound_ai_dialer]
; Dış Arama AI / Arama Akışı Kampanya + Opsiyonel AMD (Telesekreter Algılama & Mesaj Bırakma)
exten => s,1,NoOp(Outbound AI/CallFlow Dialer Basladi: UUID=${CALL_UUID}, AMD=${AMD_ENABLED}, Target=${AI_AGENT_ID})
same => n,Answer()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,b)
same => n,GotoIf($["${AMD_ENABLED}" != "1"]?dialer_connect_ai)
same => n,AMD(2500,1500,800,5000,100,50,3,256)
same => n,NoOp(AMD Sonucu: Status=${AMDSTATUS}, Cause=${AMDCAUSE})
same => n,GotoIf($["${AMDSTATUS}" != "MACHINE"]?dialer_connect_ai)
same => n,WaitForSilence(1500,1,10)
same => n,GotoIf($["${AMD_VM_AUDIO}" = ""]?dialer_amd_hangup)
same => n,Playback(${AMD_VM_AUDIO})
same => n(dialer_amd_hangup),Hangup()
same => n(dialer_connect_ai),AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()
exten => h,1,NoOp(Outbound AI/CallFlow Dialer Sonlandi: Call=${CALL_UUID}, Cause=${HANGUPCAUSE})
same => n,GotoIf($["${CALL_UUID}" = ""]?done_dl_ai_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_H=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME})})
same => n(done_dl_ai_h),NoOp(Outbound AI/CallFlow Dialer Hangup tamamlandi)

[nornia_outbound_announcement_dialer]
; Dış Arama Anons Oku ve Kapat + Opsiyonel AMD (Telesekreter Algılama)
exten => s,1,NoOp(Outbound Announcement Dialer Basladi: UUID=${CALL_UUID}, AMD=${AMD_ENABLED}, Ann=${DIALER_ANN_AUDIO})
same => n,Answer()
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,b)
same => n,GotoIf($["${AMD_ENABLED}" != "1"]?dialer_play_ann)
same => n,AMD(2500,1500,800,5000,100,50,3,256)
same => n,NoOp(AMD Sonucu: Status=${AMDSTATUS}, Cause=${AMDCAUSE})
same => n,GotoIf($["${AMDSTATUS}" != "MACHINE"]?dialer_play_ann)
same => n,WaitForSilence(1500,1,10)
same => n,GotoIf($["${AMD_VM_AUDIO}" = ""]?dialer_ann_hangup)
same => n,Playback(${AMD_VM_AUDIO})
same => n,Goto(dialer_ann_hangup)
same => n(dialer_play_ann),GotoIf($["${DIALER_ANN_AUDIO}" = ""]?dialer_ann_hangup)
same => n,Wait(0.5)
same => n,Playback(${DIALER_ANN_AUDIO})
same => n(dialer_ann_hangup),Hangup()
exten => h,1,NoOp(Outbound Announcement Dialer Sonlandi: Call=${CALL_UUID}, Cause=${HANGUPCAUSE})
same => n,GotoIf($["${CALL_UUID}" = ""]?done_dl_ann_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_H=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME})})
same => n(done_dl_ann_h),NoOp(Outbound Announcement Dialer Hangup tamamlandi)

[hotdesk_cid_sub]
exten => s,1,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Set(TIMEOUT(absolute)=7200)__JB_DIALPLAN_LINE__
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(HD_ID_RES=${CURL(http://127.0.0.1:8000/api/hotdesk/resolve_channel_identity?channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${CUT(HD_ID_RES,|,1)}" != "ALLOW"]?hd_cid_done)
same => n,Set(CALLERID(num)=${CUT(HD_ID_RES,|,2)})
same => n,Set(CALLERID(name)=${CUT(HD_ID_RES,|,3)})
same => n(hd_cid_done),Return()

[trunk-transit-out]
exten => _X.,1,NoOp(TRANSIT DIS ARAMA: Trunk=${INBOUND_TRUNK_NAME}, Arayan=${CALLERID(num)}, Aranan=${EXTEN})
same => n,Set(TIMEOUT(absolute)=7200)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(UUID_VAL=${UUID()})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})
same => n,Set(TR_EM_CHK=${CURL(http://127.0.0.1:8000/api/trunks/check_emergency?callee=${URIENCODE(${EXTEN})})})
same => n,Set(TR_IS_EM=${IF($["${TR_EM_CHK}" = "EMERGENCY"]?1:0)})
same => n,Set(TR_REG_RES=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&asterisk_id=${UNIQUEID}&direction=transit_out)})
same => n,GotoIf($["${TR_REG_RES}" = "BLOCKED"]?tr_out_blocked)
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${EXTEN},90,${TR_IS_EM},1))
same => n,Hangup()
same => n(tr_out_blocked),NoOp(TRANSIT DIS ARAMA ENGELLENDI [LISANS / KARA LISTE]: ${CALLERID(num)} -> ${EXTEN})
same => n,Hangup(21)

exten => _+X.,1,NoOp(TRANSIT +DIS ARAMA: Trunk=${INBOUND_TRUNK_NAME}, Arayan=${CALLERID(num)}, Aranan=${EXTEN})
same => n,Set(TIMEOUT(absolute)=7200)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(UUID_VAL=${UUID()})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH})})
same => n,Set(__CALL_UUID=${IF($[${ISNULL(${UUID_VAL})}]?${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12}:${UUID_VAL})})
same => n,Set(TR_EM_CHK=${CURL(http://127.0.0.1:8000/api/trunks/check_emergency?callee=${URIENCODE(${EXTEN})})})
same => n,Set(TR_IS_EM=${IF($["${TR_EM_CHK}" = "EMERGENCY"]?1:0)})
same => n,Set(TR_REG_RES=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${CALLERID(num)})}&asterisk_id=${UNIQUEID}&direction=transit_out)})
same => n,GotoIf($["${TR_REG_RES}" = "BLOCKED"]?tr_out_blocked_p)
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${EXTEN},90,${TR_IS_EM},1))
same => n,Hangup()
same => n(tr_out_blocked_p),NoOp(TRANSIT +DIS ARAMA ENGELLENDI [LISANS / KARA LISTE]: ${CALLERID(num)} -> ${EXTEN})
same => n,Hangup(21)

exten => h,1,NoOp(Transit Dis Arama Sonlandi: Call=${CALL_UUID}, Status=${DIALSTATUS}, Cause=${HANGUPCAUSE})
same => n,GotoIf($["${CALL_UUID}" = ""]?done_tr_out_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_H=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME})})
same => n(done_tr_out_h),NoOp(Transit Dis Arama Hangup tamamlandi)

[outbound_failover_dial_sub]
; ARG1 = callee, ARG2 = dial_num, ARG3 = timeout_sec, ARG4 = is_emergency (0/1), ARG5 = is_transit (0/1)
exten => s,1,Set(OB_CALLEE=${ARG1})
same => n,Set(OB_DIAL_NUM=${ARG2})
same => n,Set(OB_TIMEOUT=${IF($["${ARG3}" = ""]?60:${ARG3})})
same => n,Set(OB_IS_EM=${IF($["${ARG4}" = "1"]?1:0)})
same => n,Set(OB_IS_TRANSIT=${IF($["${ARG5}" = "1"]?1:0)})
same => n,GotoIf($["${OB_IS_TRANSIT}" = "1"]?ob_skip_init_cl)
same => n,Set(CONNECTEDLINE(num,i)=${OB_CALLEE})
same => n,Set(CONNECTEDLINE(name,i)=${OB_CALLEE})
same => n(ob_skip_init_cl),Set(ORIG_SUB_EXT=${CALLERID(num)})
same => n,Set(ORIG_SUB_NAME=${CALLERID(name)})
same => n,Set(OB_TRY_IDX=0)
same => n(ob_try_loop),GotoIf($[${OB_TRY_IDX} > 8]?ob_exhausted)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(OUT_CFG=${CURL(http://127.0.0.1:8000/api/trunks/resolve_outbound_dial?call_id=${URIENCODE(${CALL_UUID})}&caller=${URIENCODE(${ORIG_SUB_EXT})}&caller_name=${URIENCODE(${ORIG_SUB_NAME})}&callee=${URIENCODE(${OB_CALLEE})}&dial_num=${URIENCODE(${OB_DIAL_NUM})}&orig_caller=${URIENCODE(${ORIG_CALLER_NUM})}&orig_name=${URIENCODE(${ORIG_CALLER_NAME})}&try_idx=${OB_TRY_IDX}&is_emergency=${OB_IS_EM}&is_transit=${OB_IS_TRANSIT}&source_trunk=${URIENCODE(${INBOUND_TRUNK_NAME})}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${OUT_CFG}" = "EXHAUSTED"]?ob_exhausted)
same => n,GotoIf($["${CUT(OUT_CFG,|,1)}" = "ALLOW"]?ob_apply_cfg)
same => n,GotoIf($[${OB_TRY_IDX} > 0 | "${OB_IS_TRANSIT}" = "1"]?ob_exhausted)
same => n,Set(CALLERID(num)=908503607390)
same => n,Set(CALLERID(name)=908503607390)
same => n,Set(CONNECTEDLINE(num,i)=${OB_CALLEE})
same => n,Set(CONNECTEDLINE(name)=${OB_CALLEE})
same => n,Dial(PJSIP/Operator_Trunk/sip:${OB_DIAL_NUM}@ikonsip.com:5060,${OB_TIMEOUT},rTI)
same => n,Return()
same => n(ob_apply_cfg),Set(__OUT_TRUNK_NAME=${CUT(OUT_CFG,|,2)})
same => n,Set(OUT_LIMIT_EN=${CUT(OUT_CFG,|,3)})
same => n,Set(OUT_MAX_CH=${CUT(OUT_CFG,|,4)})
same => n,Set(OUT_CID_NUM=${CUT(OUT_CFG,|,5)})
same => n,Set(OUT_CID_NAME=${CUT(OUT_CFG,|,6)})
same => n,Set(OUT_DIAL_STR=${CUT(OUT_CFG,|,7)})
same => n,Set(__OUT_HDR_DIVERSION=${CUT(OUT_CFG,|,8)})
same => n,Set(__OUT_HDR_RPID=${CUT(OUT_CFG,|,9)})
same => n,Set(__OUT_HDR_PAI=${CUT(OUT_CFG,|,10)})
same => n,Set(__OUT_HDR_PPI=${CUT(OUT_CFG,|,11)})
same => n,Set(__OUT_MAXPTIME=${CUT(OUT_CFG,|,12)})
same => n,Set(OUT_CALLEE_NAME=${CUT(OUT_CFG,|,13)})
same => n,GotoIf($["${OUT_LIMIT_EN}" != "1"]?ob_set_cid)
same => n,Set(GROUP(trunk_limit)=${OUT_TRUNK_NAME})
same => n,GotoIf($[${GROUP_COUNT(${OUT_TRUNK_NAME}@trunk_limit)} > ${OUT_MAX_CH}]?ob_next_trunk)
same => n(ob_set_cid),Set(CALLERID(num)=908503607390)
same => n,GotoIf($["${OUT_CID_NUM}" = ""]?ob_chk_cid_name)
same => n,Set(CALLERID(num)=${OUT_CID_NUM})
same => n(ob_chk_cid_name),Set(CALLERID(name)=${CALLERID(num)})
same => n,GotoIf($["${OUT_CID_NAME}" = ""]?ob_do_dial)
same => n,Set(CALLERID(name)=${OUT_CID_NAME})
same => n(ob_do_dial),NoOp(Dis Hat Denemesi #${OB_TRY_IDX} [Transit=${OB_IS_TRANSIT}]: Trunk=${OUT_TRUNK_NAME} Dial=${OUT_DIAL_STR})
same => n,GotoIf($["${OB_IS_TRANSIT}" = "1"]?ob_do_dial_transit)
same => n,Set(CONNECTEDLINE(num,i)=${OB_CALLEE})
same => n,Set(CONNECTEDLINE(name)=${IF($["${OUT_CALLEE_NAME}" != ""]?${OUT_CALLEE_NAME}:${OB_CALLEE})})
same => n,Dial(${OUT_DIAL_STR},${OB_TIMEOUT},rTIb(trunk-outbound-headers^s^1))
same => n,Goto(ob_after_dial)
same => n(ob_do_dial_transit),Dial(${OUT_DIAL_STR},${OB_TIMEOUT},b(trunk-outbound-headers^s^1))
same => n(ob_after_dial),GotoIf($["${DIALSTATUS}" = "CHANUNAVAIL" | "${DIALSTATUS}" = "CONGESTION"]?ob_next_trunk)
same => n,Return()
same => n(ob_next_trunk),NoOp(Trunk #${OB_TRY_IDX} [${OUT_TRUNK_NAME}] Ulasilamadi/Dolu [${DIALSTATUS}], Siradaki Yedek Trunk Deneniyor...)
same => n,Set(OB_TRY_IDX=$[${OB_TRY_IDX} + 1])
same => n,Goto(ob_try_loop)
same => n(ob_exhausted),NoOp(Tum Dis Hat Trunk Secenekleri Tukendi: ${OB_CALLEE})
same => n,GotoIf($["${DIALSTATUS}" = ""]?ob_set_cong:ob_ret_end)
same => n(ob_set_cong),Set(DIALSTATUS=CONGESTION)
same => n(ob_ret_end),Return()

exten => h,1,NoOp(Dis Arama Failover Sonlandi. Call ID: ${CALL_UUID}, Status: ${DIALSTATUS}, Trunk: ${OUT_TRUNK_NAME}, Cause: ${HANGUPCAUSE})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?done_ob_h)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=${DIALSTATUS}&hangupcause=${HANGUPCAUSE}&queuestatus=${QUEUESTATUS}&memberinterface=${URIENCODE(${MEMBERINTERFACE})}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&trunk=${URIENCODE(${OUT_TRUNK_NAME})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&rtpqos=${URIENCODE(${CHANNEL(rtpqos,audio,all)})}&remote_ip=${URIENCODE(${CHANNEL(pjsip,remote_addr)})})})
same => n(done_ob_h),NoOp(Dis Arama Failover Hangup tamamlandi)

[voicemail_record_sub]
; ARG1 = hedef dahili / kuyruk uzantisi
exten => s,1,Set(VM_TARGET_EXT=${ARG1})
same => n,Answer()
same => n,Wait(0.8)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(VM_PREP=${CURL(http://127.0.0.1:8000/api/voicemail/prepare?extension=${URIENCODE(${VM_TARGET_EXT})}&caller=${URIENCODE(${CALLERID(num)})}&call_id=${URIENCODE(${CALL_UUID})})})
same => n,GotoIf($["${CUT(VM_PREP,|,1)}" != "ALLOW"]?vm_rec_fallback)
same => n,Set(VM_ID=${CUT(VM_PREP,|,2)})
same => n,Set(VM_GREET_WAV=${CUT(VM_PREP,|,3)})
same => n,Set(VM_REC_FILE=${CUT(VM_PREP,|,4)})
same => n,GotoIf($["${VM_GREET_WAV}" != ""]?vm_play_custom:vm_play_def_tr)
same => n(vm_play_custom),Playback(${VM_GREET_WAV})
same => n,Goto(vm_do_rec)
same => n(vm_play_def_tr),Playback(/var/spool/asterisk/monitor/tr_sesli_mesaj)
same => n(vm_do_rec),Wait(0.3)
same => n,Playback(beep)
same => n,Record(${VM_REC_FILE},0,120,kq)
same => n,Set(VM_FIN=${CURL(http://127.0.0.1:8000/api/voicemail/complete?vm_id=${URIENCODE(${VM_ID})}&call_id=${URIENCODE(${CALL_UUID})}&extension=${URIENCODE(${VM_TARGET_EXT})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Playback(/var/spool/asterisk/monitor/tr_sesli_mesaj_kaydedildi)
same => n,Set(FALLBACK_HANDLED=1)
same => n,Return()
same => n(vm_rec_fallback),Playback(/var/spool/asterisk/monitor/tr_sesli_mesaj)
same => n,Return()
exten => h,1,NoOp(Voicemail Hangup Finalize: VM_ID=${VM_ID} Call=${CALL_UUID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(VM_FIN_H=${CURL(http://127.0.0.1:8000/api/voicemail/complete?vm_id=${URIENCODE(${VM_ID})}&call_id=${URIENCODE(${CALL_UUID})}&extension=${URIENCODE(${VM_TARGET_EXT})}&caller=${URIENCODE(${CALLERID(num)})})})
same => n,Set(END_RES=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${URIENCODE(${CALL_UUID})}&dialstatus=VOICEMAIL&hangupcause=${URIENCODE(${HANGUPCAUSE})}&status=voicemail&hangupsource=${URIENCODE(voicemail:${VM_TARGET_EXT})})})
same => n,Hangup()

[voicemail_ivr_sub]
; ARG1 = extension, ARG2 = has_pin (0/1)
exten => s,1,Set(VM_EXT=${ARG1})
same => n,Set(VM_NEED_PIN=${ARG2})
same => n,Answer()
same => n,Wait(0.3)
same => n,GotoIf($["${VM_NEED_PIN}" != "1"]?vm_load_msgs)
same => n,Set(VM_PIN_TRY=0)
same => n(vm_ask_pin),Set(VM_PIN_TRY=$[${VM_PIN_TRY} + 1])
same => n,Set(VM_IN_PIN=)
same => n,Read(VM_IN_PIN,/var/spool/asterisk/monitor/tr_giden_parola,8,,,6)
same => n,Set(VM_PIN_OK=${CURL(http://127.0.0.1:8000/api/voicemail/check_pin?extension=${URIENCODE(${VM_EXT})}&pin=${URIENCODE(${VM_IN_PIN})})})
same => n,GotoIf($["${VM_PIN_OK}" = "ALLOW"]?vm_load_msgs)
same => n,Playback(beeperr)
same => n,GotoIf($[${VM_PIN_TRY} < 3]?vm_ask_pin)
same => n,Return()
same => n(vm_load_msgs),Set(VM_LIST_RAW=${CURL(http://127.0.0.1:8000/api/voicemail/ivr_list?extension=${URIENCODE(${VM_EXT})})})
same => n,Set(VM_CNT=${CUT(VM_LIST_RAW,|,1)})
same => n,Set(VM_ITEMS=${CUT(VM_LIST_RAW,|,2)})
same => n,GotoIf($["${VM_CNT}" = "" | "${VM_CNT}" = "0"]?vm_empty)
same => n,Set(VM_IDX=1)
same => n(vm_msg_loop),GotoIf($[${VM_IDX} > ${VM_CNT}]?vm_done_all)
same => n,Set(CUR_VM_PAIR=${CUT(VM_ITEMS,\\,,${VM_IDX})})
same => n,Set(CUR_VM_ID=${CUT(CUR_VM_PAIR,:,1)})
same => n,Set(CUR_VM_WAV=${CUT(CUR_VM_PAIR,:,2)})
same => n,GotoIf($["${CUR_VM_ID}" = ""]?vm_done_all)
same => n(vm_play_cur),Playback(beep)
same => n,Playback(${CUR_VM_WAV})
same => n,Set(VM_RD=${CURL(http://127.0.0.1:8000/api/voicemail/ivr_action?vm_id=${URIENCODE(${CUR_VM_ID})}&action=read&extension=${URIENCODE(${VM_EXT})})})
same => n,Set(VM_ACT_DIG=)
same => n,Read(VM_ACT_DIG,beep,1,,,2)
same => n,GotoIf($["${VM_ACT_DIG}" = "1"]?vm_play_cur)
same => n,GotoIf($["${VM_ACT_DIG}" != "7"]?vm_next_msg)
same => n,Set(VM_DEL=${CURL(http://127.0.0.1:8000/api/voicemail/ivr_action?vm_id=${URIENCODE(${CUR_VM_ID})}&action=delete&extension=${URIENCODE(${VM_EXT})})})
same => n,Playback(beep)
same => n(vm_next_msg),Set(VM_IDX=$[${VM_IDX} + 1])
same => n,Goto(vm_msg_loop)
same => n(vm_empty),Playback(/var/spool/asterisk/monitor/tr_sesli_mesaj_yok)
same => n,Return()
same => n(vm_done_all),Playback(/var/spool/asterisk/monitor/tr_gule_gule)
same => n,Return()

[profile_prompt_sub]
exten => s,1,Set(PR_EXT=${ARG1})
same => n,Answer()
same => n,Wait(0.2)
same => n,Set(PR_DIG=)
same => n,Read(PR_DIG,beep,2,,,5)
same => n,GotoIf($["${PR_DIG}" = ""]?pr_err)
same => n,Set(PR_RES=${CURL(http://127.0.0.1:8000/api/subscriber/dialplan_profile_switch?caller=${URIENCODE(${PR_EXT})}&channel=${URIENCODE(${CHANNEL(name)})}&digit=${URIENCODE(${PR_DIG})})})
same => n,GotoIf($["${PR_RES}" = "ACTIVATED"]?pr_ok:pr_err)
same => n(pr_ok),Playback(/var/spool/asterisk/monitor/tr_yonlendirme_aktif)
same => n,Return()
same => n(pr_err),Playback(beeperr)
same => n,Return()

[hotdesk_prompt_sub]
exten => s,1,Answer()
same => n,Wait(0.2)
same => n,Set(HD_IN_EXT=)
same => n,Read(HD_IN_EXT,/var/spool/asterisk/monitor/tr_dahili_no_girin,6,,,6)
same => n,GotoIf($["${HD_IN_EXT}" = ""]?hd_p_err)
same => n,Set(HD_IN_PIN=)
same => n,Read(HD_IN_PIN,/var/spool/asterisk/monitor/tr_giden_parola,8,,,6)
same => n,GotoIf($["${HD_IN_PIN}" = ""]?hd_p_err)
same => n,Set(HD_L_RES=${CURL(http://127.0.0.1:8000/api/hotdesk/dialplan_login?channel=${URIENCODE(${CHANNEL(name)})}&extension=${URIENCODE(${HD_IN_EXT})}&pin=${URIENCODE(${HD_IN_PIN})})})
same => n,GotoIf($["${HD_L_RES}" = "ALLOW"]?hd_p_ok:hd_p_err)
same => n(hd_p_ok),Playback(/var/spool/asterisk/monitor/tr_yonlendirme_aktif)
same => n,Return()
same => n(hd_p_err),Playback(beeperr)
same => n,Return()

[rec_pause_sub]
exten => s,1,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(RP_RES=${CURL(http://127.0.0.1:8000/api/calls/resolve_recording_pause?caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n,GotoIf($["${RP_RES}" = "REC_PAUSED"]?rp_paused)
same => n,GotoIf($["${RP_RES}" = "REC_RESUMED"]?rp_resumed)
same => n,Playback(beeperr)
same => n,Return()
same => n(rp_paused),Playback(beep)
same => n,Return()
same => n(rp_resumed),Playback(beep)
same => n,Playback(beep)
same => n,Return()

[call_flip_trigger_sub]
; Görüşme içi DTMF (*11) ile Yeastar tarzı Cihaz Değiştir: Mevcut cihaz HARİÇ tüm diğer cihazları çaldırır
exten => s,1,NoOp(Gorusme Ici Cihaz Degistir Tetiklendi: Kanal=${CHANNEL(name)}, Peer=${BRIDGEPEER}, CallID=${CALL_UUID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(CF_TRG=${CURL(http://127.0.0.1:8000/api/calls/call-flip/trigger-dialplan?caller=${URIENCODE(${CALLERID(num)})}&channel=${URIENCODE(${CHANNEL(name)})}&peer_channel=${URIENCODE(${BRIDGEPEER})}&call_id=${URIENCODE(${CALL_UUID})})})
same => n,GotoIf($["${CF_TRG}" = "RINGING"]?cf_trg_ok)
same => n,Playback(beeperr)
same => n,Return()
same => n(cf_trg_ok),Playback(beep)
same => n,Return()

[call_flip_pre_dial]
; Diğer Web/PC/Mobil istemcilerine Call Flip SIP başlıklarını ekler (başlatan cihaz kendi kendini çaldırmaz)
exten => s,1,GotoIf($["${CHANNEL(channeltype)}" != "PJSIP"]?cf_pd_ret)
same => n,Set(PJSIP_HEADER(add,X-Call-Flip)=1)
same => n,GotoIf($["${ARG1}" = ""]?cf_pd_ret)
same => n,Set(PJSIP_HEADER(add,X-Call-Flip-Exclude)=${ARG1})
same => n(cf_pd_ret),Return()

[call_flip_ring_out]
; Kullanıcının diğer TÜM cihazlarını eşzamanlı çaldırır; ilk açan çağrıyı alır, diğerleri otomatik susar
exten => _[0-9a-zA-Z_-].,1,NoOp(Cihaz Degistir Eszamanli Caldirma Basladi: Token=${EXTEN})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(CF_RING_RES=${CURL(http://127.0.0.1:8000/api/calls/call-flip/session-ring?token=${URIENCODE(${EXTEN})})})
same => n,Set(CF_EP_LIST=${CUT(CF_RING_RES,|,1)})
same => n,Set(CF_EXCL_CLIENT=${CUT(CF_RING_RES,|,2)})
same => n,GotoIf($["${CF_EP_LIST}" = "" | "${CF_EP_LIST}" = "NONE"]?cf_ring_none)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${CF_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = "" | "${MULTI_DIAL_STR}" = "PJSIP/"]?cf_ring_none)
same => n,Set(CF_FINAL_DIAL=${MULTI_DIAL_STR})
same => n,GotoIf($["${CF_EXCL_CLIENT}" = ""]?cf_do_dial)
same => n,Set(CF_FILTERED=${CURL(http://127.0.0.1:8000/api/calls/call-flip/filter-dial?token=${URIENCODE(${EXTEN})}&raw=${URIENCODE(${MULTI_DIAL_STR})})})
same => n,GotoIf($["${CF_FILTERED}" = "" | "${CF_FILTERED}" = "NONE"]?cf_ring_none)
same => n,Set(CF_FINAL_DIAL=${CF_FILTERED})
same => n(cf_do_dial),NoOp(Cihaz Degistir Caldiriliyor: ${CF_FINAL_DIAL} | Exclude=${CF_EXCL_CLIENT})
same => n,Dial(${CF_FINAL_DIAL},25,tTb(call_flip_pre_dial^s^1(${CF_EXCL_CLIENT}))U(call_flip_answered_sub^${EXTEN}))
same => n,Hangup()
same => n(cf_ring_none),NoOp(Cihaz Degistir: Caldirilacak baska cevrimici cihaz bulunamadi)
same => n,Hangup(20)

[call_flip_answered_sub]
; İlk cevaplayan cihaz kanalı üzerinde çalışır: CDR kilidi, ConnectedLine ve MixMonitor devamlılığını sağlar
exten => s,1,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(CF_ANS=${CURL(http://127.0.0.1:8000/api/calls/call-flip/mark-answered?token=${URIENCODE(${ARG1})}&answered_channel=${URIENCODE(${CHANNEL(name)})})})
same => n,Set(CF_A_UUID=${CUT(CF_ANS,|,1)})
same => n,Set(CF_A_NUM=${CUT(CF_ANS,|,2)})
same => n,Set(CF_A_NAME=${CUT(CF_ANS,|,3)})
same => n,Set(CF_A_OUT=${CUT(CF_ANS,|,4)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,GotoIf($["${CF_A_UUID}" = ""]?cf_a_cid)
same => n,Set(__CALL_UUID=${CF_A_UUID})
same => n(cf_a_cid),GotoIf($["${CF_A_NUM}" = ""]?cf_a_rec)
same => n,Set(CONNECTEDLINE(num,i)=${CF_A_NUM})
same => n,Set(CONNECTEDLINE(name,i)=${CF_A_NAME})
same => n(cf_a_rec),GotoIf($["${CF_A_OUT}" != "1" | "${CF_A_UUID}" = ""]?cf_a_ret)
same => n,MixMonitor(/var/spool/asterisk/monitor/${CF_A_UUID}.wav,abr(/var/spool/asterisk/monitor/${CF_A_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CF_A_UUID}_tx.wav))
same => n(cf_a_ret),Return()

[call_flip_bridge_dest]
; Cevaplanan yeni cihazı mevcut aktif karşı taraf (peer) kanalıyla kesintisiz köprüler
exten => _[0-9a-zA-Z_-].,1,NoOp(Cihaz Degistir Kopruleme Basliyor: Token=${EXTEN})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(CF_BR=${CURL(http://127.0.0.1:8000/api/calls/call-flip/session-bridge?token=${URIENCODE(${EXTEN})})})
same => n,Set(CF_B_ST=${CUT(CF_BR,|,1)})
same => n,GotoIf($["${CF_B_ST}" != "ALLOW"]?cf_b_fail)
same => n,Set(CF_B_PEER=${CUT(CF_BR,|,2)})
same => n,Set(__CALL_UUID=${CUT(CF_BR,|,3)})
same => n,Set(CF_B_ANS_CH=${CUT(CF_BR,|,4)})
same => n,Set(__DYNAMIC_FEATURES=rec_pause_toggle#call_flip_trigger)
same => n,Playback(beep)
same => n,Bridge(${CF_B_PEER},kKtT)
same => n,Hangup()
same => n(cf_b_fail),Playback(beeperr)
same => n,Hangup()

exten => h,1,NoOp(Cihaz Degistir Koprusu Sonlandi: CallID=${CALL_UUID}, AnsweredChan=${CF_B_ANS_CH})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?cf_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_CF_H=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&hangupsource=${URIENCODE(${CHANNEL(hangupsource)})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CF_B_ANS_CH})}&peer_channel=${URIENCODE(${CF_B_PEER})})})
same => n(cf_h_done),NoOp(Cihaz Degistir Hangup Tamamlandi)

; ==========================================
; YÖNETİCİ AI SEKRETER (AI CONCIERGE) BAĞLAMLARI
; ==========================================
[ai_concierge_dial_out]
exten => _X.,1,NoOp(AI Concierge Dis Arama: Exec=${CONCIERGE_EXEC}, Hedef=${EXTEN}, CallID=${CALL_UUID})
same => n,Set(CALLERID(num)=${CONCIERGE_EXEC})
same => n,Gosub(outbound_failover_dial_sub,s,1(${EXTEN},${EXTEN},35,0,0))
same => n,Hangup()

exten => h,1,NoOp(AI Concierge Dis Arama Hangup: CallID=${CALL_UUID}, DialStatus=${DIALSTATUS})
same => n,GotoIf($["${DIALSTATUS}" = "ANSWER" | "${CALL_UUID}" = ""]?ac_out_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AC_FAIL_RES=${CURL(http://127.0.0.1:8000/api/calls/ai_concierge_dial_failed?call_id=${URIENCODE(${CALL_UUID})}&dialstatus=${URIENCODE(${DIALSTATUS})})})
same => n(ac_out_h_done),NoOp(AI Concierge Dis Arama Hangup Tamamlandi)

[ai_concierge_dial_internal]
exten => _X.,1,NoOp(AI Concierge Dahili Arama: Exec=${CONCIERGE_EXEC}, Hedef=${EXTEN}, CallID=${CALL_UUID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(AC_INT_EP=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${EXTEN})}&format=list)})
same => n,GotoIf($["${AC_INT_EP}" != "" & "${AC_INT_EP}" != "NONE"]?ac_int_multi)
same => n,Set(AC_INT_EP=${EXTEN})
same => n(ac_int_multi),Gosub(build_multi_pjsip_dial_sub,s,1(${AC_INT_EP}))
same => n,GotoIf($["${MULTI_DIAL_STR}" != "" & "${MULTI_DIAL_STR}" != "PJSIP/"]?ac_int_dial)
same => n,Set(MULTI_DIAL_STR=PJSIP/${EXTEN})
same => n(ac_int_dial),Dial(${MULTI_DIAL_STR},30,tTg)
same => n,Hangup()

exten => h,1,NoOp(AI Concierge Dahili Arama Hangup: CallID=${CALL_UUID}, DialStatus=${DIALSTATUS})
same => n,GotoIf($["${DIALSTATUS}" = "ANSWER" | "${CALL_UUID}" = ""]?ac_int_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AC_INT_FAIL=${CURL(http://127.0.0.1:8000/api/calls/ai_concierge_dial_failed?call_id=${URIENCODE(${CALL_UUID})}&dialstatus=${URIENCODE(${DIALSTATUS})})})
same => n(ac_int_h_done),NoOp(AI Concierge Dahili Arama Hangup Tamamlandi)

[ai_concierge_ai_screen]
exten => s,1,NoOp(AI Concierge Giden Arama Tarama Basladi: CallID=${CALL_UUID}, Exec=${CONCIERGE_EXEC}, Hedef=${CONCIERGE_TGT})
same => n,Answer()
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AC_SCR=${CURL(http://127.0.0.1:8000/api/calls/ai_concierge_screen_channel?call_id=${URIENCODE(${CALL_UUID})}&channel=${URIENCODE(${CHANNEL(name)})}&uniqueid=${URIENCODE(${UNIQUEID})})})
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,abr(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n,AudioSocket(${CALL_UUID},127.0.0.1:9092)
same => n,Hangup()

exten => h,1,NoOp(AI Concierge Tarama Kanali Kapandi: CallID=${CALL_UUID}, DialStatus=${DIALSTATUS})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?ac_scr_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AC_END=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${URIENCODE(${CALL_UUID})}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n(ac_scr_h_done),NoOp(AI Concierge Tarama Hangup Tamamlandi)

[ai_concierge_callee_hold]
exten => s,1,NoOp(AI Concierge Bekleme Odasi: CallID=${CALL_UUID}, Room=${CONCIERGE_ROOM})
same => n,ConfBridge(${CONCIERGE_ROOM},default_bridge,concierge_callee_user)
same => n,Hangup()

exten => h,1,NoOp(AI Concierge Bekleme Odasi Sonlandi: CallID=${CALL_UUID})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?ac_hold_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AC_H_END=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${URIENCODE(${CALL_UUID})}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME}&channel=${URIENCODE(${CHANNEL(name)})})})
same => n(ac_hold_h_done),NoOp(AI Concierge Hold Hangup Tamamlandi)

[ai_concierge_exec_ring]
exten => _X.,1,NoOp(AI Concierge Yonetici Caldiriliyor: Exec=${EXTEN}, CallID=${CALL_UUID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=3)
same => n,Set(AC_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${URIENCODE(${EXTEN})}&format=list)})
same => n,GotoIf($["${AC_EP_LIST}" != "" & "${AC_EP_LIST}" != "NONE"]?ac_build_multi)
same => n,Set(AC_EP_LIST=${EXTEN})
same => n(ac_build_multi),Gosub(build_multi_pjsip_dial_sub,s,1(${AC_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" != "" & "${MULTI_DIAL_STR}" != "PJSIP/"]?ac_do_dial)
same => n,Set(MULTI_DIAL_STR=PJSIP/${EXTEN})
same => n(ac_do_dial),Dial(${MULTI_DIAL_STR},22,tTg)
same => n,Hangup()

[ai_concierge_exec_join]
exten => s,1,NoOp(AI Concierge Yonetici Odaya Katiliyor: Exec=${CONCIERGE_EXEC}, Room=${CONCIERGE_ROOM})
same => n,Answer()
same => n,Wait(0.25)
same => n,GotoIf($["${CONCIERGE_WHISPER}" = ""]?ac_join_room)
same => n,Playback(/var/spool/asterisk/monitor/${CONCIERGE_WHISPER})
same => n(ac_join_room),ConfBridge(${CONCIERGE_ROOM},default_bridge,concierge_exec_user)
same => n,Hangup()

[ai_concierge_exec_missed]
exten => s,1,NoOp(AI Concierge Yonetici Cevapsiz -> Karsi Taraf Ugurlaniyor: CallID=${CALL_UUID})
same => n,GotoIf($["${CONCIERGE_MISS_AUDIO}" = ""]?ac_miss_beep)
same => n,Playback(/var/spool/asterisk/monitor/${CONCIERGE_MISS_AUDIO})
same => n,Hangup()
same => n(ac_miss_beep),Playback(beep)
same => n,Hangup()

[conference_bridge_sub]
; ARG1 = room_number, ARG2 = rec_enabled (0/1), ARG3 = pin
exten => s,1,Set(CONF_ROOM=${ARG1})
same => n,Set(CONF_REC=${ARG2})
same => n,Set(CONF_PIN=${ARG3})
same => n,Set(TIMEOUT(absolute)=14400)
same => n,Answer()
same => n,Wait(0.3)
same => n,Set(DIALSTATUS=ANSWER)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CONF_NOTIF=${CURL(http://127.0.0.1:8000/api/conferences/participant_joined?room=${URIENCODE(${CONF_ROOM})}&caller=${URIENCODE(${CALLERID(num)})}&call_id=${URIENCODE(${CALL_UUID})})})
same => n,GotoIf($["${CONF_PIN}" = ""]?conf_chk_rec)
same => n,Set(CONF_PIN_TRY=0)
same => n(conf_ask_pin),Set(CONF_PIN_TRY=$[${CONF_PIN_TRY} + 1])
same => n,Set(ENTERED_CPIN=)
same => n,Read(ENTERED_CPIN,/var/spool/asterisk/monitor/tr_giden_parola,10,,,6)
same => n,GotoIf($["${ENTERED_CPIN}" = "${CONF_PIN}"]?conf_chk_rec)
same => n,Playback(/var/spool/asterisk/monitor/tr_hatali_parola)
same => n,GotoIf($[${CONF_PIN_TRY} < 3]?conf_ask_pin)
same => n,Hangup(21)
same => n(conf_chk_rec),StopMixMonitor()
same => n,GotoIf($["${CONF_REC}" != "1"]?conf_enter)
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,abr(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n(conf_enter),Playback(/var/spool/asterisk/monitor/tr_konferans_hosgeldiniz)
same => n,Set(CONFBRIDGE(user,timeout)=14400)
same => n,Set(CONFBRIDGE(user,announce_only_user)=yes)
same => n,Set(CONFBRIDGE(user,announce_join_leave)=no)
same => n,Set(CONFBRIDGE(user,announce_user_count)=no)
same => n,Set(CONFBRIDGE(user,music_on_hold_when_empty)=yes)
same => n,Set(CONFBRIDGE(user,dsp_drop_silence)=yes)
same => n,Set(CONFBRIDGE(bridge,sound_only_person)=/var/spool/asterisk/monitor/tr_konferans_tek_kisi)
same => n,Set(CONFBRIDGE(bridge,sound_only_one)=/var/spool/asterisk/monitor/tr_konferans_tek_kisi)
same => n,Set(CONFBRIDGE(bridge,sound_get_pin)=/var/spool/asterisk/monitor/tr_giden_parola)
same => n,Set(CONFBRIDGE(bridge,sound_invalid_pin)=/var/spool/asterisk/monitor/tr_hatali_parola)
same => n,Set(CONFBRIDGE(bridge,sound_locked)=/var/spool/asterisk/monitor/tr_konferans_kilitli)
same => n,Set(CONFBRIDGE(bridge,sound_kicked)=/var/spool/asterisk/monitor/tr_konferans_cikis)
same => n,ConfBridge(${CONF_ROOM})
same => n,Return()

[conference_invite_internal]
exten => _[1-9]X.,1,NoOp(Konferans Dahili Katilimci Daveti: Hedef=${EXTEN}, Oda=${CALLERID(num)})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(AG_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${EXTEN}&format=list)})
same => n,GotoIf($["${AG_EP_LIST}" = "NONE" | "${AG_EP_LIST}" = ""]?ci_unavail)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${AG_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = ""]?ci_unavail)
same => n,Dial(${MULTI_DIAL_STR},30,tTg)
same => n(ci_unavail),Hangup()

[conference_invite_external]
exten => _X.,1,NoOp(Konferans Harici Katilimci Daveti: Hedef=${EXTEN})
same => n,Set(CALLERID(num)=${IF($["${CALLERID(num)}"=""]?908503607390:${CALLERID(num)})})
same => n,Set(CALLERID(name)=${IF($["${CALLERID(name)}"=""]?908503607390:${CALLERID(name)})})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH}${EXTEN})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(RAW_EXT=${IF($[${LEN(${EXTEN})}=10]?0${EXTEN}:${EXTEN})})
same => n,Set(DIAL_NUM=${IF($["${RAW_EXT:0:1}"="0"]?90${RAW_EXT:1}:${RAW_EXT})})
same => n,Gosub(outbound_failover_dial_sub,s,1(${RAW_EXT},${DIAL_NUM},45,0))
same => n,GotoIf($["${DIALSTATUS}" = "CHANUNAVAIL" | "${DIALSTATUS}" = "CONGESTION"]?cie_direct:cie_done)
same => n(cie_direct),Set(CALLERID(num)=908503607390)
same => n,Set(CALLERID(name)=908503607390)
same => n,Dial(PJSIP/Operator_Trunk/sip:${DIAL_NUM}@ikonsip.com:5060,45,r)
same => n(cie_done),Hangup()

[conference_join_context]
exten => _X.,1,NoOp(Davet Edilen Katilimci Konferansa Baglaniyor: Oda=${EXTEN}, Katilimci=${INVITED_PARTICIPANT})
same => n,Set(TIMEOUT(absolute)=14400)
same => n,Answer()
same => n,Wait(0.3)
same => n,Set(INV_PART=${IF($["${INVITED_PARTICIPANT}" != ""]?${INVITED_PARTICIPANT}:${CUT(CUT(CHANNEL(name),/,2),@,1)})})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH}${INV_PART})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${CALL_UUID}&did=${EXTEN}&caller=${URIENCODE(${INV_PART})}&asterisk_id=${UNIQUEID}&direction=conference)})
same => n,Set(CONF_JOIN_RES=${CURL(http://127.0.0.1:8000/api/conferences/participant_joined?room=${URIENCODE(${EXTEN})}&caller=${URIENCODE(${INV_PART})}&call_id=${URIENCODE(${CALL_UUID})}&invited=1)})
same => n,GotoIf($["${CONF_REC_EN}" != "1"]?cj_enter)
same => n,MixMonitor(/var/spool/asterisk/monitor/${CALL_UUID}.wav,abr(/var/spool/asterisk/monitor/${CALL_UUID}_rx.wav)t(/var/spool/asterisk/monitor/${CALL_UUID}_tx.wav))
same => n(cj_enter),Playback(/var/spool/asterisk/monitor/tr_konferans_hosgeldiniz)
same => n,Set(CONFBRIDGE(user,timeout)=14400)
same => n,Set(CONFBRIDGE(user,announce_only_user)=yes)
same => n,Set(CONFBRIDGE(user,announce_join_leave)=no)
same => n,Set(CONFBRIDGE(user,announce_user_count)=no)
same => n,Set(CONFBRIDGE(user,music_on_hold_when_empty)=yes)
same => n,Set(CONFBRIDGE(user,dsp_drop_silence)=yes)
same => n,Set(CONFBRIDGE(bridge,sound_only_person)=/var/spool/asterisk/monitor/tr_konferans_tek_kisi)
same => n,Set(CONFBRIDGE(bridge,sound_only_one)=/var/spool/asterisk/monitor/tr_konferans_tek_kisi)
same => n,Set(CONFBRIDGE(bridge,sound_get_pin)=/var/spool/asterisk/monitor/tr_giden_parola)
same => n,Set(CONFBRIDGE(bridge,sound_invalid_pin)=/var/spool/asterisk/monitor/tr_hatali_parola)
same => n,Set(CONFBRIDGE(bridge,sound_locked)=/var/spool/asterisk/monitor/tr_konferans_kilitli)
same => n,Set(CONFBRIDGE(bridge,sound_kicked)=/var/spool/asterisk/monitor/tr_konferans_cikis)
same => n,ConfBridge(${EXTEN})
same => n,Hangup()
exten => h,1,NoOp(Konferans Katilimci Ayrildi: Oda=${EXTEN}, Call=${CALL_UUID})
same => n,StopMixMonitor()
same => n,GotoIf($["${CALL_UUID}" = ""]?cj_h_done)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(CURL_RESULT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${CALL_UUID}&dialstatus=ANSWER&hangupcause=${HANGUPCAUSE}&hangupsource=${URIENCODE(conference:${EXTEN})}&answeredtime=${ANSWEREDTIME}&dialedtime=${DIALEDTIME})})
same => n(cj_h_done),Hangup()

; ==========================================
; ACIL DURUM BILDIRIM MERKEZI (EMERGENCY BROADCAST ENGINE)
; ==========================================
[emergency_alert_trigger_sub]
exten => s,1,NoOp(Acil Durum Bildirim Tetikleniyor: ProfileID=${ARG1} Ext=${ARG2} PinEn=${ARG3} Arayan=${CALLERID(num)})
same => n,Progress()
same => n,Answer()
same => n,Wait(0.8)
same => n,GotoIf($["${ARG3}" != "1" | "${ARG4}" = ""]?ea_trig_go)
same => n,Set(EA_PIN_LEN=${LEN(${ARG4})})
same => n,Set(EA_PIN_MAX=${IF($[${EA_PIN_LEN} > 0]?${EA_PIN_LEN}:10)})
same => n,Read(EA_IN_PIN,/var/spool/asterisk/monitor/tr_giden_parola,${EA_PIN_MAX},,2,10)
same => n,GotoIf($["${EA_IN_PIN}" = "${ARG4}"]?ea_trig_go)
same => n,Playback(/var/spool/asterisk/monitor/tr_hatali_parola)
same => n,Wait(0.3)
same => n,Hangup()
same => n(ea_trig_go),Set(CURLOPT(conntimeout)=2)
same => n,Set(CURLOPT(httptimeout)=5)
same => n,Set(EA_SRC=${IF($["${INBOUND_TRUNK_NAME}" != ""]?did_inbound:internal_call)})
same => n,Set(EA_TRIG_RES=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/trigger?profile_id=${URIENCODE(${ARG1})}&ext=${URIENCODE(${ARG2})}&source=${EA_SRC}&by=${URIENCODE(${CALLERID(num)})})})
same => n,NoOp(Acil Durum Tetikleme Sonucu: ${EA_TRIG_RES})
same => n,GotoIf($["${EA_TRIG_RES}" = "ERROR:UNAUTHORIZED"]?ea_trig_unauth)
same => n,GotoIf($["${CUT(EA_TRIG_RES,|,1)}" = "ERROR:DUPLICATE"]?ea_trig_dup)
same => n,GotoIf($["${EA_TRIG_RES:0:3}" != "OK:"]?ea_trig_err)
same => n,Set(EA_TRIG_WAV=${CUT(EA_TRIG_RES,|,2)})
same => n,GotoIf($["${EA_TRIG_WAV}" = ""]?ea_trig_beep)
same => n,Playback(${EA_TRIG_WAV})
same => n,Wait(0.3)
same => n,Hangup()
same => n(ea_trig_beep),Playback(beep)
same => n,Wait(0.25)
same => n,Playback(beep)
same => n,Wait(0.3)
same => n,Hangup()
same => n(ea_trig_dup),Set(EA_DUP_WAV=${CUT(EA_TRIG_RES,|,2)})
same => n,GotoIf($["${EA_DUP_WAV}" = ""]?ea_trig_err)
same => n,Playback(${EA_DUP_WAV})
same => n,Wait(0.3)
same => n,Hangup()
same => n(ea_trig_unauth),Playback(/var/spool/asterisk/monitor/tr_yetkisiz_arama)
same => n,Wait(0.3)
same => n,Hangup(21)
same => n(ea_trig_err),Playback(beeperr)
same => n,Wait(0.3)
same => n,Hangup()

[emergency_alert_dial_int]
exten => _X.,1,NoOp(Acil Durum Dahili Arama: Hedef=${EXTEN} Run=${EA_RUN_ID} Att=${EA_ATTEMPT_ID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(_EA_R=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=ringing)})
same => n,Set(EA_RTO=${IF($["${EA_RING_TO}" != ""]?${EA_RING_TO}:30)})
same => n,Set(AG_EP_LIST=${CURL(http://127.0.0.1:8000/api/subscriber/resolve_agent_ring_targets?extension=${EXTEN}&format=list)})
same => n,GotoIf($["${AG_EP_LIST}" = "NONE" | "${AG_EP_LIST}" = ""]?ea_int_fail)
same => n,Gosub(build_multi_pjsip_dial_sub,s,1(${AG_EP_LIST}))
same => n,GotoIf($["${MULTI_DIAL_STR}" = ""]?ea_int_fail)
same => n,Dial(${MULTI_DIAL_STR},${EA_RTO},g)
same => n,Set(_EA_E=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=dial_end&dialstatus=${DIALSTATUS})})
same => n,Hangup()
same => n(ea_int_fail),Set(_EA_E=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=dial_end&dialstatus=CHANUNAVAIL)})
same => n,Hangup()

[emergency_alert_dial_ext]
exten => _X.,1,NoOp(Acil Durum GSM Arama: Hedef=${EXTEN} Run=${EA_RUN_ID} Att=${EA_ATTEMPT_ID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(_EA_R=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=ringing)})
same => n,Set(EA_RTO=${IF($["${EA_RING_TO}" != ""]?${EA_RING_TO}:30)})
same => n,Set(CALLERID(num)=${IF($["${CALLERID(num)}"=""]?908503607390:${CALLERID(num)})})
same => n,Set(CALLERID(name)=${IF($["${CALLERID(name)}"=""]?908503607390:${CALLERID(name)})})
same => n,Set(MD5_VAL=${MD5(${UNIQUEID}${EPOCH}${EXTEN})})
same => n,Set(__CALL_UUID=${MD5_VAL:0:8}-${MD5_VAL:8:4}-4${MD5_VAL:13:3}-a${MD5_VAL:17:3}-${MD5_VAL:20:12})
same => n,Set(RAW_EXT=${IF($[${LEN(${EXTEN})}=10]?0${EXTEN}:${EXTEN})})
same => n,Set(DIAL_NUM=${IF($["${RAW_EXT:0:1}"="0"]?90${RAW_EXT:1}:${RAW_EXT})})
same => n,Gosub(outbound_failover_dial_sub,s,1(${RAW_EXT},${DIAL_NUM},${EA_RTO},0))
same => n,Set(_EA_E=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=dial_end&dialstatus=${DIALSTATUS})})
same => n,Hangup()

[emergency_alert_playback]
exten => s,1,NoOp(Acil Durum Anons Oynatma: Run=${EA_RUN_ID} Att=${EA_ATTEMPT_ID} Wav=${EA_WAV} DtmfEn=${EA_DTMF_EN})
same => n,Answer()
same => n,Wait(0.4)
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(_EA_ANS=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=answered)})
same => n,Set(EA_W=${IF($["${EA_WAV}" != ""]?${EA_WAV}:beep)})
same => n,Set(EA_REP=${IF($["${EA_REPEAT}" != ""]?${EA_REPEAT}:2)})
same => n,Set(EA_DTO=${IF($["${EA_DTMF_TO}" != ""]?${EA_DTMF_TO}:8)})
same => n,GotoIf($["${EA_DTMF_EN}" = "0"]?ea_play_only)
same => n,Read(EA_DIGIT,${EA_W},1,,${EA_REP},${EA_DTO})
same => n,GotoIf($["${EA_DIGIT}" = ""]?ea_pb_end)
same => n,Set(CURLOPT(httptimeout)=5)
same => n,Set(EA_D=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=dtmf&digit=${URIENCODE(${EA_DIGIT})})})
same => n,Set(EA_CONF_WAV=${CUT(EA_D,|,2)})
same => n,Set(EA_ACT_TYPE=${CUT(EA_D,|,3)})
same => n,Set(EA_ACT_TARGET=${CUT(EA_D,|,4)})
same => n,NoOp(Acil Durum DTMF Sonuc: Raw=${EA_D} Conf=${EA_CONF_WAV} Act=${EA_ACT_TYPE} Tgt=${EA_ACT_TARGET})
same => n,GotoIf($["${EA_CONF_WAV}" = ""]?ea_no_conf)
same => n,Playback(${EA_CONF_WAV})
same => n,Goto(ea_after_conf)
same => n(ea_no_conf),Playback(beep)
same => n(ea_after_conf),GotoIf($["${EA_ACT_TARGET}" = ""]?ea_pb_end)
same => n,GotoIf($["${EA_ACT_TYPE}" = "extension"]?ea_xfer_target)
same => n,GotoIf($["${EA_ACT_TYPE}" = "queue"]?ea_xfer_target)
same => n,GotoIf($["${EA_ACT_TYPE}" = "ring_group"]?ea_xfer_target)
same => n,Goto(ea_pb_end)
same => n(ea_xfer_target),NoOp(Acil Durum DTMF Transfer: Type=${EA_ACT_TYPE} Target=${EA_ACT_TARGET})
same => n,Goto(webrtc_agents,${EA_ACT_TARGET},1)
same => n(ea_play_only),Playback(${EA_W})
same => n(ea_pb_end),Hangup()
exten => h,1,NoOp(Acil Durum Cagri Bitti: Run=${EA_RUN_ID} Att=${EA_ATTEMPT_ID})
same => n,Set(CURLOPT(conntimeout)=1)
same => n,Set(CURLOPT(httptimeout)=2)
same => n,Set(_EA_H=${CURL(http://127.0.0.1:8000/api/emergency-alerts/internal/event?run_id=${EA_RUN_ID}&attempt_id=${EA_ATTEMPT_ID}&event=hangup)})
same => n,Hangup()
"""

    confbridge_sync_content = """; ==========================================
; Asterisk ConfBridge Configuration (Turkish Sounds)
; ==========================================
[general]

[default_user]
type=user
dsp_drop_silence=yes
talk_detection_events=yes
denoise=yes
announce_only_user=yes
announce_join_leave=no
announce_user_count=no
music_on_hold_when_empty=yes

[concierge_callee_user]
type=user
dsp_drop_silence=yes
denoise=yes
announce_only_user=no
announce_join_leave=no
announce_user_count=no
music_on_hold_when_empty=yes
wait_marked=yes
end_marked=yes
quiet=yes

[concierge_exec_user]
type=user
dsp_drop_silence=yes
denoise=yes
announce_only_user=no
announce_join_leave=no
announce_user_count=no
music_on_hold_when_empty=no
marked=yes
quiet=yes

[default_bridge]
type=bridge
max_members=50
mixing_interval=20
internal_sample_rate=auto
sound_only_person=/var/spool/asterisk/monitor/tr_konferans_tek_kisi
sound_only_one=/var/spool/asterisk/monitor/tr_konferans_tek_kisi
sound_get_pin=/var/spool/asterisk/monitor/tr_giden_parola
sound_invalid_pin=/var/spool/asterisk/monitor/tr_hatali_parola
sound_locked=/var/spool/asterisk/monitor/tr_konferans_kilitli
sound_kicked=/var/spool/asterisk/monitor/tr_konferans_cikis
sound_has_joined=beep
sound_has_left=beeperr
"""

    features_sync_content = f"""; ==========================================
; Asterisk Call Features & KVKK Recording Masking
; ==========================================
[general]
featuredigittimeout = 1500
transferdigittimeout = 3

[featuremap]
blindxfer => #1
atxfer => *2

[applicationmap]
rec_pause_toggle => {rec_pause_code},self/both,Gosub(rec_pause_sub,s,1)
call_flip_trigger => {call_flip_code},self/both,Gosub(call_flip_trigger_sub,s,1)
"""

    # Copy Turkish announcement WAV files to /var/spool/asterisk/monitor/ and sync Asterisk MOH
    try:
        sounds_tr_dir = os.path.join(PROJECT_ROOT, "asterisk_config", "sounds_tr")
        uploads_ann_dir = os.path.join(PROJECT_ROOT, "uploads", "announcements")
        monitor_dir = "/var/spool/asterisk/monitor"
        if os.path.exists("/var/spool/asterisk") or os.path.exists("/etc/asterisk"):
            os.makedirs(monitor_dir, exist_ok=True)
            for src_dir in [sounds_tr_dir, uploads_ann_dir]:
                if os.path.isdir(src_dir):
                    for fname in os.listdir(src_dir):
                        if fname.endswith(".wav"):
                            src_wav = os.path.join(src_dir, fname)
                            dst_wav = os.path.join(monitor_dir, fname)
                            shutil.copy2(src_wav, dst_wav)
                            os.chmod(dst_wav, 0o644)
            print(f"[Sync Script] Türkçe anons ses dosyaları kopyalandı -> {monitor_dir}")

            # Sync Active Hold Music (MOH) into Asterisk MOH directories
            active_moh_id = str(sdata.get("active_moh_id") if isinstance(sdata, dict) else "").strip() or "moh_kurumsal_piyano"
            moh_candidates = [
                os.path.join(uploads_ann_dir, f"{active_moh_id}.wav"),
                os.path.join(sounds_tr_dir, f"{active_moh_id}.wav"),
                os.path.join(sounds_tr_dir, "moh_kurumsal_piyano.wav"),
            ]
            src_moh_wav = next((p for p in moh_candidates if os.path.isfile(p)), None)
            if src_moh_wav:
                for moh_dir in ["/var/lib/asterisk/moh", "/usr/share/asterisk/moh"]:
                    try:
                        os.makedirs(moh_dir, exist_ok=True)
                        for existing_f in os.listdir(moh_dir):
                            if existing_f.endswith((".wav", ".sln", ".ulaw", ".alaw", ".gsm", ".g722", ".mp3")):
                                try:
                                    os.remove(os.path.join(moh_dir, existing_f))
                                except Exception:
                                    pass
                        dst_moh = os.path.join(moh_dir, "aida_active_moh.wav")
                        shutil.copy2(src_moh_wav, dst_moh)
                        os.chmod(dst_moh, 0o644)
                    except Exception:
                        pass
                # Build [nornia_busy_cw] composite WAV: tr_abone_mesgul.wav + 0.35s silence + 10s Turkish ringback (450Hz 1s ON / 4s OFF x 2)
                try:
                    import math
                    import struct
                    import wave
                    busy_src_cands = [
                        "/var/spool/asterisk/monitor/tr_abone_mesgul.wav",
                        os.path.join(PROJECT_ROOT, "uploads", "announcements", "tr_abone_mesgul.wav"),
                        os.path.join(PROJECT_ROOT, "asterisk_config", "sounds_tr", "tr_abone_mesgul.wav"),
                    ]
                    busy_src = next((p for p in busy_src_cands if os.path.exists(p) and os.path.getsize(p) > 44), "")
                    if busy_src:
                        sr = 8000
                        with wave.open(busy_src, "rb") as wf_b:
                            b_rate, b_ch, b_w = wf_b.getframerate(), wf_b.getnchannels(), wf_b.getsampwidth()
                            b_raw = wf_b.readframes(wf_b.getnframes())
                        if b_w == 2 and b_rate > 0 and len(b_raw) >= 2:
                            b_cnt = len(b_raw) // 2
                            b_samps = struct.unpack(f"<{b_cnt}h", b_raw[: b_cnt * 2])
                            if b_ch > 1:
                                b_samps = b_samps[0::b_ch]
                            if b_rate != sr and len(b_samps) > 1:
                                b_rat = float(b_rate) / float(sr)
                                b_olen = max(1, int(len(b_samps) / b_rat))
                                b_samps = [b_samps[min(len(b_samps) - 1, int(i * b_rat))] for i in range(b_olen)]
                            b_comb = list(b_samps) + ([0] * int(sr * 0.35))
                            fade_n = int(sr * 0.015)
                            cyc_n = int(sr * 5.0)
                            on_n = int(sr * 1.0)
                            w_f = 2.0 * math.pi * 450.0 / float(sr)
                            for idx_t in range(int(sr * 10)):
                                pos_t = idx_t % cyc_n
                                if pos_t < on_n:
                                    env_t = (pos_t / float(fade_n)) if pos_t < fade_n else (((on_n - pos_t) / float(fade_n)) if pos_t > on_n - fade_n else 1.0)
                                    b_comb.append(int(7500.0 * env_t * math.sin(w_f * pos_t)))
                                else:
                                    b_comb.append(0)
                            b_pcm = struct.pack(f"<{len(b_comb)}h", *b_comb)
                            for base_m in ["/var/lib/asterisk/moh", "/usr/share/asterisk/moh"]:
                                if os.path.exists(os.path.dirname(base_m)):
                                    cw_m_dir = os.path.join(base_m, "nornia_busy_cw")
                                    os.makedirs(cw_m_dir, exist_ok=True)
                                    cw_m_file = os.path.join(cw_m_dir, "01_busy_cw.wav")
                                    with wave.open(cw_m_file, "wb") as wf_o:
                                        wf_o.setnchannels(1)
                                        wf_o.setsampwidth(2)
                                        wf_o.setframerate(sr)
                                        wf_o.writeframes(b_pcm)
                                    os.chmod(cw_m_file, 0o644)
                except Exception as e_cw_sync:
                    print(f"[Sync Script] 2. Çağrı meşgul anons MOH uyarısı: {e_cw_sync}")

                moh_conf = (
                    "; ==========================================\n"
                    "; Nornia PBX Music on Hold (Bekleme Müziği & 2. Çağrı Meşgul Anonsu)\n"
                    "; ==========================================\n"
                    "[general]\n\n"
                    "[default]\n"
                    "mode=files\n"
                    "directory=/var/lib/asterisk/moh\n"
                    "sort=alpha\n\n"
                    "[nornia_busy_cw]\n"
                    "mode=files\n"
                    "directory=/var/lib/asterisk/moh/nornia_busy_cw\n"
                    "sort=alpha\n"
                )
                try:
                    with open("/etc/asterisk/musiconhold.conf", "w", encoding="utf-8") as mf:
                        mf.write(moh_conf)
                    subprocess.run(["asterisk", "-rx", "moh reload"], check=False, timeout=2.0)
                    print(f"[Sync Script] Asterisk Bekleme Müziği (MOH) senkronize edildi: {active_moh_id}")
                except Exception:
                    pass
    except Exception as e_snd:
        print(f"[Sync Script] Türkçe ses kopyalama uyarısı: {e_snd}")

    ext_content = ext_content.replace("__AI_QUEUE_HINTS_BLOCK__", ai_queue_hints_sync_str)

    # Append per-queue In-Queue IVR Breakout contexts (0-9, *, #) for active queues with configured digits
    try:
        _sync_brk_blocks = []
        for _qb_s in (queues_list if "queues_list" in locals() else (settings.get("queues", []) or [])):
            if not isinstance(_qb_s, dict) or _qb_s.get("is_active") is False or not bool(_qb_s.get("periodic_announcement_enabled")):
                continue
            _qk_bs = str(_qb_s.get("extension") or _qb_s.get("id") or "").strip()
            if not _qk_bs:
                continue
            _ivr_rs = _qb_s.get("ivr_routes")
            if isinstance(_ivr_rs, str):
                try:
                    _ivr_rs = json.loads(_ivr_rs)
                except Exception:
                    _ivr_rs = {}
            if not isinstance(_ivr_rs, dict):
                continue
            _vdigs_s = [
                str(_dk).strip()
                for _dk, _dv in _ivr_rs.items()
                if str(_dk).strip() in ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#")
                and isinstance(_dv, dict)
                and str(_dv.get("type") or "").strip() != ""
                and str(_dv.get("target") or "").strip() != ""
            ]
            if _vdigs_s:
                _qt_bs = (re.sub(r"[^a-zA-Z0-9]", "", _qk_bs).lower()[:12] or "x")
                _blines = [f"\n[queue_ivr_breakout_{_qt_bs}]"]
                for _ds in sorted(_vdigs_s):
                    _blines.append(f"exten => {_ds},1,NoOp(Kuyruk Ici IVR Breakout: Kuyruk={_qk_bs}, Tus={_ds})")
                    _blines.append(f"same => n,Gosub(queue_ivr_breakout_sub,s,1({_qk_bs},{_ds}))")
                    _blines.append("same => n,Hangup()")
                _sync_brk_blocks.append("\n".join(_blines) + "\n")
        if _sync_brk_blocks:
            ext_content += "\n; ==========================================\n; KUYRUK ICI IVR BREAKOUT BAGLAMLARI\n; ==========================================\n" + "".join(_sync_brk_blocks)
    except Exception as _e_sbrk:
        print(f"[Sync Script] Queue IVR breakout context warning: {_e_sbrk}")

    ext_content = ext_content.replace("__JB_DIALPLAN_LINE__", jb_dialplan_line)

    _ha_api_url = (os.getenv("NORNIA_API_INTERNAL_URL") or "").strip().rstrip("/")
    if _ha_api_url and _ha_api_url != "http://127.0.0.1:8000":
        ext_content = ext_content.replace("http://127.0.0.1:8000", _ha_api_url)
    _ha_as_addr = (os.getenv("NORNIA_AUDIOSOCKET_INTERNAL_ADDR") or "").strip()
    if _ha_as_addr and _ha_as_addr != "127.0.0.1:9092":
        ext_content = ext_content.replace("127.0.0.1:9092", _ha_as_addr)

    for path in ["/etc/asterisk/extensions_custom.conf", os.path.join(PROJECT_ROOT, "asterisk_config", "extensions_custom.conf")]:
        try:
            with open(path, "w", encoding="utf-8") as f:
                f.write(ext_content)
            print(f"[Sync Script] extensions_custom.conf başarıyla yazıldı -> {path}")
        except Exception as e:
            print(f"[Sync Script] Hata ({path}): {e}")

    try:
        main_ext_path = "/etc/asterisk/extensions.conf"
        if os.path.exists("/etc/asterisk"):
            main_ext_body = "[general]\nstatic=yes\nwriteprotect=no\nclearglobalvars=no\n\n#include /etc/asterisk/extensions_custom.conf\n"
            if os.path.isfile("/etc/asterisk/extensions_nornia_loadtest.conf"):
                main_ext_body += "#include /etc/asterisk/extensions_nornia_loadtest.conf\n"
            with open(main_ext_path, "w", encoding="utf-8") as f:
                f.write(main_ext_body)
            with open("/etc/asterisk/features.conf", "w", encoding="utf-8") as ff:
                ff.write(features_sync_content)
            with open("/etc/asterisk/confbridge.conf", "w", encoding="utf-8") as fcb:
                fcb.write(confbridge_sync_content)
            # Ensure Asterisk core resource & flood protection limits in /etc/asterisk/asterisk.conf
            ast_conf_path = "/etc/asterisk/asterisk.conf"
            if os.path.isfile(ast_conf_path):
                try:
                    with open(ast_conf_path, "r", encoding="utf-8") as acf:
                        ac_raw = acf.read()
                    ac_updated = False
                    needs_core_restart = False
                    if "maxload = 0.95" in ac_raw:
                        ac_raw = ac_raw.replace("maxload = 0.95", "maxload = 100.0")
                        ac_updated = True
                        needs_core_restart = True
                    elif "maxload = 20.0" in ac_raw:
                        ac_raw = ac_raw.replace("maxload = 20.0", "maxload = 100.0")
                        ac_updated = True
                        needs_core_restart = True
                    mc_match = re.search(r"(?m)^\s*maxcalls\s*=\s*(\d+)", ac_raw)
                    if mc_match:
                        if int(mc_match.group(1)) < 5000:
                            ac_raw = re.sub(r"(?m)^(\s*maxcalls\s*=\s*)\d+", r"\g<1>5000", ac_raw)
                            ac_updated = True
                            needs_core_restart = True
                    else:
                        if "[options]" in ac_raw:
                            ac_raw = ac_raw.replace(
                                "[options]",
                                "[options]\nmaxcalls = 5000\nmaxload = 100.0\nmaxfiles = 65535",
                                1,
                            )
                        else:
                            ac_raw += "\n[options]\nmaxcalls = 5000\nmaxload = 100.0\nmaxfiles = 65535\n"
                        ac_updated = True
                        needs_core_restart = True
                    if ac_updated:
                        with open(ast_conf_path, "w", encoding="utf-8") as acf_w:
                            acf_w.write(ac_raw)
                        if needs_core_restart:
                            subprocess.run(["asterisk", "-rx", "core restart when convenient"], check=False, timeout=5.0)
                        print("[Sync Script] /etc/asterisk/asterisk.conf çekirdek koruma limitleri (maxcalls=5000 / maxload=100.0) güncellendi.")
                except Exception as e_ac:
                    print(f"[Sync Script] asterisk.conf limit guncelleme uyarisi: {e_ac}")
            print(f"[Sync Script] Ana extensions.conf, features.conf ve confbridge.conf guncellendi -> {main_ext_path}")
        with open(os.path.join(PROJECT_ROOT, "asterisk_config", "features.conf"), "w", encoding="utf-8") as ff_loc:
            ff_loc.write(features_sync_content)
    except Exception as e:
        print(f"[Sync Script] Ana extensions.conf yazma hatasi: {e}")

    try:
        ast_dp_timeout = 10.0 if os.path.exists("/etc/asterisk") else 2.0
        subprocess.run(["asterisk", "-rx", "core reload"], check=False, timeout=ast_dp_timeout)
        subprocess.run(["asterisk", "-rx", "module load app_confbridge.so"], check=False, timeout=2.0)
        subprocess.run(["asterisk", "-rx", "module reload app_confbridge.so"], check=False, timeout=2.0)
        subprocess.run(["asterisk", "-rx", "dialplan reload"], check=True, timeout=ast_dp_timeout)
        subprocess.run(["asterisk", "-rx", "module reload features"], check=False, timeout=2.0)
        print("[Sync Script] Asterisk Dialplan ve ConfBridge başarıyla yenilendi (reload).")
    except Exception as e:
        print(f"[Sync Script] Asterisk reload hatası: {e}")

    # 3. Generate queues_custom.conf with dual WebPhone + Masa Telefonu member routing
    try:
        queues_list = sdata.get("queues", []) if isinstance(sdata, dict) else []
        all_groups = sdata.get("subscriber_groups", []) if isinstance(sdata, dict) else []
        q_conf_content = "; ==========================================\n; DINAMIK OLARAK OLUŞTURULAN KUYRUK AYARLARI\n; ==========================================\n"
        written_qk = set()
        first_q_block = ""

        def _fmt_qm(u_obj, penalty_val=0):
            ext_s = str(u_obj.get("extension") or "").strip()
            if not ext_s:
                return ""
            nm = str(u_obj.get("full_name") or u_obj.get("username") or ext_s).replace(",", " ").replace("\r", "").replace("\n", "").strip()
            raw_qd = u_obj.get("sip_devices")
            if isinstance(raw_qd, str) and raw_qd.strip().startswith("["):
                try:
                    raw_qd = json.loads(raw_qd)
                except Exception:
                    raw_qd = None
            has_vsub_s = isinstance(raw_qd, list) and any(
                isinstance(qd, dict)
                and qd.get("is_active") is not False
                and str(qd.get("device_type") or "").strip().lower() == "virtual_subscriber"
                and str(qd.get("trunk") or "").strip() != ""
                for qd in raw_qd
            )
            raw_p_s = u_obj.get("profiles")
            if isinstance(raw_p_s, str) and raw_p_s.strip().startswith("["):
                try:
                    raw_p_s = json.loads(raw_p_s)
                except Exception:
                    raw_p_s = None
            has_teams_prof_s = isinstance(raw_p_s, list) and any(
                isinstance(p, dict) and isinstance(p.get("devices"), list) and ("teams" in p.get("devices"))
                for p in raw_p_s
            )
            has_teams_tr_s = any(
                isinstance(tr_i, dict)
                and tr_i.get("is_active") is not False
                and bool((json.loads(tr_i.get("sip_headers")) if isinstance(tr_i.get("sip_headers"), str) and tr_i.get("sip_headers").strip().startswith("{") else (tr_i.get("sip_headers") or {})).get("teams_sbc_mode", False))
                for tr_i in (sdata.get("trunks") or [])
            )
            pen_i = max(0, int(penalty_val or 0))
            if has_vsub_s or (has_teams_prof_s and has_teams_tr_s):
                return f"member => Local/{ext_s}@queue_agent_ring/n,{pen_i},{nm}\n"
            return f"member => Local/{ext_s}@queue_agent_ring/n,{pen_i},{nm},hint:{ext_s}@webrtc_agents\n"

        ai_agents_sync_q = sdata.get("ai_agents", []) if isinstance(sdata, dict) else []

        announcements_list = sdata.get("announcements", []) if isinstance(sdata, dict) else []

        def _resolve_ann_wav_sync(ann_val):
            val_str = str(ann_val or "").strip()
            if not val_str:
                return ""
            for a in announcements_list:
                if str(a.get("id")) == val_str or str(a.get("filename")) == val_str or str(a.get("name")) == val_str:
                    fname = str(a.get("filename") or "").strip()
                    ann_id = str(a.get("id") or "").strip()
                    if fname:
                        base_n = os.path.splitext(fname)[0]
                        if base_n:
                            return base_n
                    if ann_id:
                        return ann_id
            return os.path.splitext(val_str)[0]

        for q in queues_list:
            if q.get("is_active") is False:
                continue
            qk = str(q.get("extension") or q.get("id") or q.get("name", "queue_temp")).strip()
            try:
                _rt_s = q.get("ring_time")
                _to_s = int(_rt_s) if (_rt_s is not None and str(_rt_s).strip() != "" and int(_rt_s) > 0) else int(q.get("timeout") or 15)
            except Exception:
                _to_s = 15
            _to_s = max(5, min(300, _to_s))
            try:
                _retry_s = max(1, min(60, int(q.get("retry") or 5)))
            except Exception:
                _retry_s = 5
            try:
                _acw_s = q.get("acw_time")
                _wrap_s = int(_acw_s) if (_acw_s is not None and str(_acw_s).strip() != "") else int(q.get("wrapuptime") or 0)
            except Exception:
                _wrap_s = 0
            _wrap_s = max(0, min(600, _wrap_s))
            try:
                _maxlen_s = max(0, min(500, int(q.get("max_calls") or 0)))
            except Exception:
                _maxlen_s = 0
            _moh_s = re.sub(r"[^a-zA-Z0-9_\-]", "", str(q.get("hold_music_class") or "default").strip()) or "default"

            q_body = (
                f"strategy={q.get('strategy') or 'ringall'}\n"
                f"timeout={_to_s}\n"
                f"retry={_retry_s}\n"
                f"wrapuptime={_wrap_s}\n"
                f"musicclass={_moh_s}\n"
                "ringinuse=no\n"
                f"autopause=no\nmaxlen={_maxlen_s}\njoinempty=yes\nleavewhenempty=no\n"
            )
            _pos_s = bool(q.get("position_announcement_enabled"))
            _ewt_s = bool(q.get("estimated_hold_time_enabled"))
            if _pos_s or _ewt_s:
                _ann_ints = []
                if _pos_s:
                    try:
                        _ann_ints.append(max(15, min(600, int(q.get("position_announcement_interval") or 60))))
                    except Exception:
                        _ann_ints.append(60)
                if _ewt_s:
                    try:
                        _ann_ints.append(max(15, min(600, int(q.get("estimated_hold_time_interval") or 60))))
                    except Exception:
                        _ann_ints.append(60)
                _ann_freq_s = min(_ann_ints) if _ann_ints else 60
                q_body += f"announce-position={'yes' if _pos_s else 'no'}\n"
                q_body += f"announce-holdtime={'yes' if _ewt_s else 'no'}\n"
                q_body += f"announce-frequency={_ann_freq_s}\n"
                q_body += "min-announce-frequency=15\n"
            else:
                q_body += "announce-position=no\nannounce-holdtime=no\nannounce-frequency=0\n"

            _q_lang_s = str(q.get("announce_language") or "tr").strip().lower()[:5]
            if "-" in _q_lang_s:
                _q_lang_s = _q_lang_s.split("-", 1)[0]
            if _q_lang_s not in ("tr", "en", "de", "fr", "ar", "ru"):
                _q_lang_s = "tr"
            _q_lang_dir_s = f"/var/spool/asterisk/monitor/queue_lang/{_q_lang_s}"
            for _qp_k in ("queue-youarenext", "queue-thereare", "queue-callswaiting", "queue-holdtime", "queue-minutes", "queue-seconds", "queue-less-than", "queue-thankyou"):
                if os.path.isfile(os.path.join(_q_lang_dir_s, f"{_qp_k}.wav")):
                    q_body += f"{_qp_k}={os.path.join(_q_lang_dir_s, _qp_k)}\n"

            if bool(q.get("periodic_announcement_enabled")) and q.get("periodic_announcement"):
                p_wav = _resolve_ann_wav_sync(q.get("periodic_announcement"))
                if p_wav:
                    try:
                        p_freq = max(5, min(600, int(q.get("periodic_announcement_interval") or 30)))
                    except Exception:
                        p_freq = 30
                    q_body += f"periodic-announce=/var/spool/asterisk/monitor/{p_wav}\n"
                    q_body += f"periodic-announce-frequency={p_freq}\n"
                    q_body += "relative-periodic-announce=yes\n"

            _q_tok_s_pre = (re.sub(r"[^a-zA-Z0-9]", "", qk).lower()[:12] or "x")
            _raw_ivr_s = q.get("ivr_routes")
            if isinstance(_raw_ivr_s, str):
                try:
                    _raw_ivr_s = json.loads(_raw_ivr_s)
                except Exception:
                    _raw_ivr_s = {}
            if bool(q.get("periodic_announcement_enabled")) and isinstance(_raw_ivr_s, dict) and any(
                str(_dk).strip() in ("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#")
                and isinstance(_dv, dict)
                and str(_dv.get("type") or "").strip() != ""
                and str(_dv.get("target") or "").strip() != ""
                for _dk, _dv in _raw_ivr_s.items()
            ):
                q_body += f"context=queue_ivr_breakout_{_q_tok_s_pre}\n"
            members = q.get("queueMembers") or q.get("members") or []
            if isinstance(members, str):
                try:
                    members = json.loads(members)
                except Exception:
                    members = []
            added_e = set()
            added_ai_s = set()
            q_tok_s = (re.sub(r"[^a-zA-Z0-9]", "", qk).lower()[:12] or "x")
            for member in members:
                uid = member.get("user_id") if isinstance(member, dict) else member
                m_ext = member.get("extension") if isinstance(member, dict) else None
                m_prio_s = member.get("priority", 1) if isinstance(member, dict) else 1
                try:
                    m_pen_s = max(0, int(m_prio_s or 1) - 1)
                except Exception:
                    m_pen_s = 0
                suid = str(uid or m_ext or "").strip()
                m_is_ai_s = bool(isinstance(member, dict) and member.get("is_ai")) or suid.startswith("ai_")
                raw_aid_s = suid[3:] if suid.startswith("ai_") else suid
                matched_ai_s = next((a for a in ai_agents_sync_q if str(a.get("id")) == raw_aid_s or str(a.get("id")) == suid), None)
                if m_is_ai_s or matched_ai_s:
                    real_aid_s = str((matched_ai_s or {}).get("id") or raw_aid_s).strip()
                    if real_aid_s and real_aid_s not in added_ai_s:
                        added_ai_s.add(real_aid_s)
                        ai_nm_s = str((matched_ai_s or {}).get("name") or f"AI {real_aid_s}").replace(",", " ").replace("\r", "").replace("\n", "").strip()
                        try:
                            sc_s = max(1, min(100, int((member.get("max_concurrent_calls") or member.get("slot_count") or 5) if isinstance(member, dict) else 5)))
                        except Exception:
                            sc_s = 5
                        ag_tok_s = (re.sub(r"[^a-zA-Z0-9]", "", real_aid_s).lower()[:18] or "x")
                        for si_s in range(1, sc_s + 1):
                            se_s = f"ai_{q_tok_s}_{ag_tok_s}_s{si_s}"
                            q_body += f"member => Local/{se_s}@ai_queue_pool/n,{m_pen_s},{ai_nm_s} (AI #{si_s}),hint:{se_s}@ai_queue_hints\n"
                    continue
                if suid.startswith("group_"):
                    gid = suid.replace("group_", "", 1)
                    grp = next((g for g in all_groups if str(g.get("id")) == gid), None)
                    if grp:
                        for eid in (grp.get("extensions") or grp.get("members") or []):
                            ug = next((u for u in users_list if str(u.get("id")) == str(eid) or str(u.get("extension")) == str(eid)), None)
                            if ug and ug.get("extension") and str(ug["extension"]) not in added_e:
                                added_e.add(str(ug["extension"]))
                                q_body += _fmt_qm(ug, penalty_val=m_pen_s)
                    continue
                u = next((u for u in users_list if str(u.get("id")) == suid or str(u.get("extension")) == suid or (m_ext and str(u.get("extension")) == str(m_ext))), None)
                if u and u.get("extension") and str(u["extension"]) not in added_e:
                    added_e.add(str(u["extension"]))
                    q_body += _fmt_qm(u, penalty_val=m_pen_s)
            q_conf_content += f"\n[{qk}]\n{q_body}"
            written_qk.add(qk)
            if qk == "2000" or not first_q_block:
                first_q_block = q_body

        if "temsilci_kuyrugu" not in written_qk:
            if not first_q_block:
                first_q_block = (
                    "strategy=ringall\ntimeout=15\nretry=5\nwrapuptime=0\n"
                    "autopause=no\nmaxlen=0\njoinempty=yes\nleavewhenempty=no\n"
                    "member => Local/1000@queue_agent_ring/n,0,Temsilci 1000,hint:1000@webrtc_agents\n"
                )
            q_conf_content += f"\n[temsilci_kuyrugu]\n{first_q_block}"

        for q_path in ["/etc/asterisk/queues_custom.conf", os.path.join(PROJECT_ROOT, "asterisk_config", "queues_custom.conf")]:
            try:
                if q_path.startswith("/etc/asterisk") and not os.path.exists("/etc/asterisk"):
                    continue
                with open(q_path, "w", encoding="utf-8") as qf:
                    qf.write(q_conf_content)
                print(f"[Sync Script] queues_custom.conf yazıldı -> {q_path}")
            except Exception as eqp:
                print(f"[Sync Script] queues_custom.conf hatası ({q_path}): {eqp}")

        if os.path.exists("/etc/asterisk"):
            with open("/etc/asterisk/queues.conf", "w", encoding="utf-8") as qmf:
                qmf.write("[general]\npersistentmembers = yes\nautofill = yes\nmonitor-type = MixMonitor\nshared_lastcall = yes\n\n#include /etc/asterisk/queues_custom.conf\n")
            subprocess.run(["asterisk", "-rx", "queue reload all"], check=False, timeout=10.0)
            print("[Sync Script] Asterisk Queues başarıyla yenilendi (queue reload all).")
    except Exception as e_qsync:
        print(f"[Sync Script] Queues senkronizasyon hatası: {e_qsync}")

if __name__ == "__main__":
    sync()
