import asyncio
import os
import re
import sys
import json
import datetime
import httpx
import psutil
from backend.services.hardware_info import get_system_hardware_fingerprint
from backend.services.license_service import verify_license_key, generate_tenant_serial_number

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETTINGS_FILE = os.path.join(BASE_DIR, "settings.json")
LICENSE_CENTER_URL = os.getenv("LICENSE_CENTER_URL", "")
_VERSION_CACHE = {"mtime": 0.0, "version": ""}
_LAST_WORKING_HB_URL = ""


def _resolve_heartbeat_candidate_urls(current_settings: dict) -> list:
    """
    Builds ordered candidate heartbeat URLs so telemetry & instant license/quota sync
    always reach the Central License Hub across:
      1. Explicit LICENSE_CENTER_URL env var (if set)
      2. ras_config.hub_url via Nginx Port 80/443 AND direct Port 8050 (mirrors ras_client_service.py)
      3. WireGuard Hub tunnel (http://10.200.0.1:8050) when wg-nornia is active (immune to LAN firewall / Hairpin NAT)
      4. Default cloud Hub https://connect.nornia.com.tr
    Caches the last working URL first for instant (~5ms) syncs on subsequent calls.
    """
    candidates = []

    def _push(u: str):
        u_clean = str(u or "").strip()
        if u_clean and u_clean not in candidates:
            candidates.append(u_clean)

    if LICENSE_CENTER_URL:
        _push(LICENSE_CENTER_URL)

    ras_cfg = current_settings.get("ras_config") if isinstance(current_settings, dict) else {}
    hub_raw = str((ras_cfg or {}).get("hub_url") or "").strip().rstrip("/")
    if hub_raw:
        if hub_raw.startswith("wss://"):
            hub_raw = "https://" + hub_raw[6:]
        elif hub_raw.startswith("ws://"):
            hub_raw = "http://" + hub_raw[5:]

        has_scheme = hub_raw.startswith(("http://", "https://"))
        norm_url = hub_raw if has_scheme else f"http://{hub_raw}"
        try:
            import urllib.parse
            parsed = urllib.parse.urlparse(norm_url)
            netloc = parsed.netloc or parsed.path
            host_only = netloc.split(":")[0].strip()
            has_explicit_port = ":" in netloc
        except Exception:
            netloc = hub_raw.replace("http://", "").replace("https://", "").split("/")[0]
            host_only = netloc.split(":")[0].strip()
            has_explicit_port = ":" in netloc

        if has_explicit_port:
            scheme = "https" if hub_raw.startswith("https://") else "http"
            _push(f"{scheme}://{netloc}/api/v1/telemetry/heartbeat")
        elif host_only:
            is_ip = all(p.isdigit() for p in host_only.split(".")) and len(host_only.split(".")) == 4
            if hub_raw.startswith("https://"):
                _push(f"https://{host_only}/api/v1/telemetry/heartbeat")
                _push(f"http://{host_only}/api/v1/telemetry/heartbeat")
                _push(f"http://{host_only}:8050/api/v1/telemetry/heartbeat")
            elif is_ip:
                # Try Nginx Port 80 first (same port active RAS tunnel uses), then WireGuard Hub (if up), then direct 8050 / 443
                _push(f"http://{host_only}/api/v1/telemetry/heartbeat")
                if os.path.exists("/sys/class/net/wg-nornia") or os.path.isfile("/etc/wireguard/wg-nornia.conf"):
                    _push("http://10.200.0.1:8050/api/v1/telemetry/heartbeat")
                _push(f"http://{host_only}:8050/api/v1/telemetry/heartbeat")
                _push(f"https://{host_only}/api/v1/telemetry/heartbeat")
            else:
                _push(f"https://{host_only}/api/v1/telemetry/heartbeat")
                _push(f"http://{host_only}/api/v1/telemetry/heartbeat")
                _push(f"http://{host_only}:8050/api/v1/telemetry/heartbeat")

    # WireGuard Hub direct tunnel endpoint (bypasses LAN port-8050 firewall drops & WAN Hairpin NAT)
    if os.path.exists("/sys/class/net/wg-nornia") or os.path.isfile("/etc/wireguard/wg-nornia.conf"):
        _push("http://10.200.0.1:8050/api/v1/telemetry/heartbeat")

    _push("https://connect.nornia.com.tr/api/v1/telemetry/heartbeat")

    if _LAST_WORKING_HB_URL and _LAST_WORKING_HB_URL in candidates:
        candidates.remove(_LAST_WORKING_HB_URL)
        candidates.insert(0, _LAST_WORKING_HB_URL)

    return candidates


def _resolve_heartbeat_url(current_settings: dict) -> str:
    cands = _resolve_heartbeat_candidate_urls(current_settings)
    return cands[0] if cands else "https://connect.nornia.com.tr/api/v1/telemetry/heartbeat"


def get_current_pbx_version() -> str:
    """Dynamically reads the live PBX version from backend/main.py get_system_version_info() so telemetry & tunnel never drift."""
    main_py = os.path.join(BASE_DIR, "main.py")
    try:
        st = os.stat(main_py)
        if _VERSION_CACHE["version"] and _VERSION_CACHE["mtime"] == st.st_mtime:
            return _VERSION_CACHE["version"]
        with open(main_py, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        idx = content.find("async def get_system_version_info")
        if idx != -1:
            snippet = content[idx : idx + 2000]
            m = re.search(r'"version"\s*:\s*"(v[0-9]+\.[0-9]+\.[0-9]+[^"]*)"', snippet)
            if m:
                ver = m.group(1).strip()
                _VERSION_CACHE["mtime"] = st.st_mtime
                _VERSION_CACHE["version"] = ver
                return ver
    except Exception:
        pass
    return _VERSION_CACHE["version"] or "v3.1.3"


def load_settings():
    try:
        from backend.main import load_settings as main_load_settings
        data = main_load_settings()
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    if os.path.exists(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}

def save_settings(data):
    try:
        from backend.main import save_settings as main_save_settings
        main_save_settings(data)
        return
    except Exception as e:
        print(f"[Telemetry Worker] Main save_settings fallback: {e}")
    try:
        with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=4, ensure_ascii=False)
    except Exception as e:
        print(f"[Telemetry Worker] Save settings error: {e}")

_CACHED_PUBLIC_IP = None


async def _probe_local_tcp_port(port: int, timeout: float = 0.35) -> bool:
    try:
        reader, writer = await asyncio.wait_for(asyncio.open_connection("127.0.0.1", port), timeout=timeout)
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:
            pass
        return True
    except Exception:
        return False


def _probe_linux_managed_services_sync() -> tuple:
    """
    Synchronously inspects Linux systemd services + Asterisk control socket (asterisk.ctl)
    so Panel alarms detect broken Asterisk sockets, Nginx, Fail2Ban, WireGuard, PostgreSQL, and NTP.
    Runs inside asyncio.to_thread() to avoid blocking FastAPI's event loop.
    """
    import platform
    import shutil
    import subprocess

    if platform.system().lower() != "linux" or not shutil.which("systemctl"):
        return {}, []

    try:
        from backend.services.server_control_service import (
            _inspect_systemd_unit,
            check_asterisk_ctl_health,
        )
    except Exception:
        return {}, []

    health_extra = {}
    failed_extra = []

    # 1. Asterisk IP Santral (systemd + control socket asterisk.ctl + CLI responsiveness)
    ast_unit = _inspect_systemd_unit("asterisk")
    if ast_unit.get("installed"):
        if not ast_unit.get("active"):
            health_extra["asterisk_service"] = False
            failed_extra.append("Asterisk PBX (Servis Durdu)")
        else:
            ctl_ok, ctl_err = check_asterisk_ctl_health()
            health_extra["asterisk_service"] = bool(ctl_ok)
            if not ctl_ok:
                if "5038" in (ctl_err or ""):
                    failed_extra.append("Asterisk AMI (5038)")
                else:
                    failed_extra.append("Asterisk PBX (Kontrol Soketi Yok)")

    # 2. PostgreSQL Veritabanı (systemd check)
    pg_unit = _inspect_systemd_unit("postgresql")
    if pg_unit.get("installed"):
        pg_active = bool(pg_unit.get("active"))
        health_extra["postgresql_service"] = pg_active
        if not pg_active:
            failed_extra.append("PostgreSQL DB")

    # 3. Nginx Web & WSS Ters Vekil (kritik)
    ng_unit = _inspect_systemd_unit("nginx")
    if ng_unit.get("installed"):
        ng_active = bool(ng_unit.get("active"))
        health_extra["nginx"] = ng_active
        if not ng_active:
            failed_extra.append("Nginx Web & WSS")

    # 4. Fail2Ban Güvenlik Kalkanı (yalnızca kurulu ve etkinse)
    f2b_unit = _inspect_systemd_unit("fail2ban")
    if f2b_unit.get("installed") and f2b_unit.get("enabled"):
        f2b_active = bool(f2b_unit.get("active"))
        health_extra["fail2ban"] = f2b_active
        if not f2b_active:
            failed_extra.append("Fail2Ban Güvenlik Kalkanı")

    # 5. WireGuard Tüneli (yalnızca wg-nornia.conf yapılandırılmışsa)
    # Not: Nornia Connect SIP Edge tüneli doğrudan `wg-quick up wg-nornia` ile açar (systemd unit
    # `wg-quick@wg-nornia` inactive görünebilir). Bu nedenle gerçek çekirdek arayüzü (/sys/class/net/wg-nornia)
    # ve `wg show` birlikte kontrol edilir.
    if os.path.isfile("/etc/wireguard/wg-nornia.conf"):
        wg_active = False
        try:
            flags_path = "/sys/class/net/wg-nornia/flags"
            if os.path.isfile(flags_path):
                with open(flags_path, "r", encoding="utf-8") as ff:
                    raw_flags = ff.read().strip()
                if raw_flags and (int(raw_flags, 16) & 1) == 1:
                    wg_active = True
        except Exception:
            pass
        if not wg_active:
            wg_bin = shutil.which("wg")
            if wg_bin:
                try:
                    w_res = subprocess.run([wg_bin, "show", "wg-nornia"], capture_output=True, text=True, timeout=2.5)
                    if w_res.returncode == 0 and "interface: wg-nornia" in (w_res.stdout or ""):
                        wg_active = True
                except Exception:
                    pass
        if not wg_active:
            wg_unit = _inspect_systemd_unit("wg-quick@wg-nornia")
            wg_active = bool(wg_unit.get("active"))
        health_extra["wg_nornia"] = wg_active
        if not wg_active:
            failed_extra.append("WireGuard Tüneli (wg-nornia)")

    # 6. NTP Zaman Senkronizasyonu (chrony / systemd-timesyncd — yalnızca kurulu ve etkinse)
    ntp_unit = _inspect_systemd_unit("chrony")
    if not ntp_unit.get("installed"):
        ntp_unit = _inspect_systemd_unit("systemd-timesyncd")
    if ntp_unit.get("installed") and ntp_unit.get("enabled"):
        ntp_active = bool(ntp_unit.get("active"))
        health_extra["ntp"] = ntp_active
        if not ntp_active:
            failed_extra.append("NTP Zaman Senkronizasyonu")

    return health_extra, failed_extra


async def _collect_pbx_services_health() -> tuple:
    """Probes core local PBX services (TCP ports + Linux systemd & Asterisk CTL) in parallel."""
    ami_ok, audio_ok, pg5444_ok, pg5432_ok, ui_ok, linux_res = await asyncio.gather(
        _probe_local_tcp_port(5038),
        _probe_local_tcp_port(9092),
        _probe_local_tcp_port(5444),
        _probe_local_tcp_port(5432),
        _probe_local_tcp_port(3000),
        asyncio.to_thread(_probe_linux_managed_services_sync),
    )
    linux_health, linux_failed = linux_res if isinstance(linux_res, tuple) else ({}, [])
    pg_ok = bool(pg5444_ok or pg5432_ok)
    health_map = {
        "asterisk_ami": bool(ami_ok),
        "audiosocket_ai": bool(audio_ok),
        "postgresql_db": bool(pg_ok),
        "frontend_ui": bool(ui_ok),
    }
    if isinstance(linux_health, dict):
        health_map.update(linux_health)

    failed = []
    def _push(label: str):
        if label and label not in failed:
            failed.append(label)

    for lf in (linux_failed or []):
        _push(lf)

    if not ami_ok and not any(x.startswith("Asterisk") for x in failed):
        _push("Asterisk PBX (5038)")
    if not audio_ok:
        _push("AI AudioSocket (9092)")
    if not pg_ok and not any(x.startswith("PostgreSQL") for x in failed):
        _push("PostgreSQL DB (5444)")
    if not ui_ok:
        _push("Web Arayüz (3000)")
    return health_map, failed


async def send_single_telemetry_heartbeat(override_tenants: list = None) -> bool:
    """Sends an immediate telemetry & tenant sync heartbeat to the Central License Server."""
    global _CACHED_PUBLIC_IP, _LAST_WORKING_HB_URL
    try:
        current_settings = load_settings()
        tenants = override_tenants if override_tenants is not None else current_settings.get("tenants", [])
        if not tenants:
            try:
                from backend.main import settings_db
                if isinstance(settings_db, dict) and settings_db.get("tenants"):
                    tenants = settings_db.get("tenants")
            except Exception:
                pass
        if not tenants:
            tenants = [{"id": "tenant-default", "code": "default", "license_key": "", "status": "active"}]

        hw_info = get_system_hardware_fingerprint()
        hw_id = hw_info.get("hardware_id", "HW-UNKNOWN")
        sys_serial = hw_info.get("system_serial_number", "")

        tenant_pings = []
        serial_assigned_locally = False
        for idx, t in enumerate(tenants):
            t_code_val = t.get("code") or (t.get("id", "default").replace("tenant-", "") if t.get("id") else "default")
            if not t.get("id"):
                t["id"] = "tenant-default" if idx == 0 else f"tenant-{t_code_val}"
                serial_assigned_locally = True
            t_num_id = t.get("tenant_num_id") or (100 + idx)
            if not t.get("serial_number"):
                t["serial_number"] = generate_tenant_serial_number(t_code_val, t_num_id)
                serial_assigned_locally = True
            tenant_pings.append({
                "tenant_code": t_code_val,
                "company_name": t.get("name") or "",
                "tenant_num_id": t_num_id,
                "serial_number": t.get("serial_number"),
                "license_key": t.get("license_key") or "",
                "status": t.get("status") or "active"
            })
        if serial_assigned_locally:
            current_settings["tenants"] = tenants
            save_settings(current_settings)

        # System CPU, RAM, Disk & Core PBX Services Health (non-blocking)
        cpu_pct = psutil.cpu_percent(interval=None)
        mem = psutil.virtual_memory()
        mem_pct = mem.percent
        try:
            disk_pct = psutil.disk_usage("/").percent
        except Exception:
            disk_pct = 0.0
        try:
            services_health, failed_services = await _collect_pbx_services_health()
        except Exception:
            services_health, failed_services = {}, []

        # Active call count fallback
        active_calls = 0
        try:
            from backend.services.ami_manager import active_channels
            active_calls = len(active_channels) if active_channels else 0
        except Exception:
            pass

        # Server Public WAN IP lookup (cached after first lookup)
        if not _CACHED_PUBLIC_IP:
            try:
                async with httpx.AsyncClient(timeout=2.0) as ip_client:
                    ip_resp = await ip_client.get("https://api.ipify.org?format=json")
                    if ip_resp.status_code == 200:
                        _CACHED_PUBLIC_IP = ip_resp.json().get("ip")
            except Exception:
                pass

        # Collect locally banned public IPs for Collective Threat Shield bi-directional sync
        reported_banned_ips = []
        try:
            from backend.services.threat_intel_service import collect_local_banned_ips_for_heartbeat
            ext_map = None
            live_settings = current_settings
            try:
                from backend.main import _security_live_cache, settings_db as main_settings_db
                if isinstance(_security_live_cache, dict):
                    ext_map = _security_live_cache.get("external_blocked_map")
                if isinstance(main_settings_db, dict) and main_settings_db.get("security_blocked_ips"):
                    live_settings = main_settings_db
            except Exception:
                pass
            reported_banned_ips = collect_local_banned_ips_for_heartbeat(live_settings, ext_map)
        except Exception:
            reported_banned_ips = []

        payload = {
            "hardware_id": hw_id,
            "system_serial_number": sys_serial,
            "software_version": get_current_pbx_version(),
            "cpu_percent": round(cpu_pct, 1),
            "memory_percent": round(mem_pct, 1),
            "disk_percent": round(disk_pct, 1),
            "services_health": services_health,
            "failed_services": failed_services,
            "active_calls": active_calls,
            "total_users": len(current_settings.get("users", [])),
            "whatsapp_status": "connected" if current_settings.get("channels", {}).get("whatsapp_phone_number_id") else "offline",
            "ip_address": _CACHED_PUBLIC_IP,
            "public_ip": _CACHED_PUBLIC_IP,
            "tenants": tenant_pings,
            "reported_banned_ips": reported_banned_ips,
            # Legacy fallback fields for backwards compatibility:
            "tenant_code": tenant_pings[0]["tenant_code"],
            "tenant_serial_number": tenant_pings[0]["serial_number"],
            "license_key": tenant_pings[0]["license_key"]
        }

        candidate_urls = _resolve_heartbeat_candidate_urls(current_settings)
        verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
        hb_timeout = httpx.Timeout(connect=3.0, read=8.0, write=5.0, pool=3.0)
        resp = None
        target_hb_url = candidate_urls[0] if candidate_urls else "https://connect.nornia.com.tr/api/v1/telemetry/heartbeat"
        last_errs = []

        async with httpx.AsyncClient(timeout=hb_timeout, verify=verify_tls) as client:
            for cand_url in candidate_urls:
                try:
                    r_try = await client.post(cand_url, json=payload)
                    if r_try.status_code == 200:
                        resp = r_try
                        target_hb_url = cand_url
                        if _LAST_WORKING_HB_URL != cand_url:
                            _LAST_WORKING_HB_URL = cand_url
                            print(f"[Telemetry Worker] Active Hub Heartbeat URL locked: {cand_url}")
                        break
                    else:
                        last_errs.append(f"{cand_url} -> HTTP {r_try.status_code}")
                except Exception as cand_exc:
                    last_errs.append(f"{cand_url} -> {type(cand_exc).__name__}: {cand_exc}")

            if resp is None:
                print(f"[Telemetry Worker] Heartbeat sync warning (all {len(candidate_urls)} endpoints failed): {' | '.join(last_errs)}")
                return False

            if resp.status_code == 200:
                data = resp.json()
                tenants_resp = data.get("tenants_response", [])

                settings_changed = False

                for t_res in tenants_resp:
                    t_code = str(t_res.get("tenant_code") or "").strip().lower()
                    remote_sn_match = str(t_res.get("serial_number") or t_res.get("tenant_serial_number") or "").strip().upper()
                    target_t = next(
                        (
                            t for t in tenants
                            if str(t.get("code") or (t.get("id", "").replace("tenant-", ""))).strip().lower() == t_code
                        ),
                        None
                    )
                    if not target_t and remote_sn_match:
                        target_t = next(
                            (t for t in tenants if str(t.get("serial_number") or "").strip().upper() == remote_sn_match),
                            None
                        )
                    if not target_t and len(tenants) == 1 and len(tenants_resp) == 1:
                        target_t = tenants[0]
                    if not target_t:
                        continue

                    remote_sn = t_res.get("serial_number") or t_res.get("tenant_serial_number")
                    if remote_sn and target_t.get("serial_number") != remote_sn:
                        target_t["serial_number"] = remote_sn
                        settings_changed = True

                    remote_company = str(t_res.get("company_name") or "").strip()
                    if remote_company and remote_company.lower() not in ("nornia", "nornia-pbx", "ana müşteri", "ana müşteri (varsayılan)"):
                        if str(target_t.get("name") or "").strip() != remote_company:
                            target_t["name"] = remote_company
                            settings_changed = True
                        if str(target_t.get("id") or "") in ("tenant-default", "default") or len(tenants) == 1:
                            if str(current_settings.get("company_name") or "").strip() != remote_company:
                                current_settings["company_name"] = remote_company
                                settings_changed = True

                    # Central SSH Master Switch Enforcement
                    if "remote_ssh_enabled" in t_res and t_res.get("remote_ssh_enabled") is not None:
                        try:
                            from backend.services.ras_client_service import apply_central_ssh_control
                            apply_central_ssh_control(bool(t_res.get("remote_ssh_enabled")))
                        except Exception:
                            pass

                    # Remote Kill-Switch / Re-Activation Enforcement per tenant
                    if t_res.get("remote_kill_switch"):
                        if target_t.get("status") != "passive" or not target_t.get("remotely_suspended"):
                            print(f"[Telemetry Worker] REMOTE KILL-SWITCH RECEIVED! Tenant '{t_code}' suspended on Central Portal.")
                            target_t["status"] = "passive"
                            target_t["remotely_suspended"] = True
                            settings_changed = True
                    else:
                        if target_t.get("remotely_suspended"):
                            target_t["remotely_suspended"] = False
                            settings_changed = True
                        if t_res.get("client_status") == "active" and target_t.get("status") == "passive":
                            print(f"[Telemetry Worker] REMOTE RE-ACTIVATION RECEIVED! Tenant '{t_code}' restored to active.")
                            target_t["status"] = "active"
                            settings_changed = True

                    # Remote Quota & Module Entitlement Update Enforcement per tenant
                    quotas = t_res.get("quotas") or t_res.get("custom_quotas")
                    if quotas and isinstance(quotas, dict):
                        for q_key, q_val in quotas.items():
                            if q_val is None:
                                if q_key == "license_grace_until" and target_t.get("license_grace_until"):
                                    target_t["license_grace_until"] = ""
                                    settings_changed = True
                                continue
                            if isinstance(q_val, bool):
                                if target_t.get(q_key) != q_val:
                                    target_t[q_key] = q_val
                                    settings_changed = True
                            elif isinstance(q_val, (int, float)):
                                if target_t.get(q_key) != int(q_val):
                                    target_t[q_key] = int(q_val)
                                    settings_changed = True
                            elif isinstance(q_val, list):
                                if target_t.get(q_key) != q_val:
                                    target_t[q_key] = q_val
                                    settings_changed = True
                            elif isinstance(q_val, str) and q_key in ("unlicensed_module_mode", "plan_tier", "license_expires_at", "license_grace_until"):
                                if target_t.get(q_key) != q_val:
                                    target_t[q_key] = q_val
                                    settings_changed = True

                        if "license_grace_until" not in quotas and target_t.get("license_grace_until"):
                            target_t["license_grace_until"] = ""
                            settings_changed = True

                        # Enforce Central Recording Retention Policy if configured (> 0)
                        enf_ret = int(quotas.get("enforced_retention_days") or 0)
                        if enf_ret > 0:
                            rec_cfg = current_settings.get("recording_retention", {})
                            if not isinstance(rec_cfg, dict):
                                rec_cfg = {}
                            if rec_cfg.get("retention_days") != enf_ret or rec_cfg.get("enforced_by_license") != True:
                                rec_cfg["retention_days"] = enf_ret
                                rec_cfg["enforced_by_license"] = True
                                current_settings["recording_retention"] = rec_cfg
                                settings_changed = True

                    # Sync expiry even when license key hasn't changed
                    latest_expiry = t_res.get("license_expires_at")
                    if latest_expiry and target_t.get("license_expires_at") != latest_expiry:
                        target_t["license_expires_at"] = latest_expiry
                        settings_changed = True

                    # Remote License Auto-Renewal Enforcement per tenant
                    latest_key = t_res.get("latest_license_key")
                    if latest_key and latest_key != target_t.get("license_key"):
                        print(f"[Telemetry Worker] REMOTE LICENSE AUTO-RENEWAL RECEIVED! Tenant '{t_code}' updating key.")
                        target_t["license_key"] = latest_key
                        if latest_expiry:
                            target_t["license_expires_at"] = latest_expiry
                        if not t_res.get("remote_kill_switch"):
                            target_t["status"] = "active"

                        # Check if latest_key has embedded Base64 quotas
                        v_key = verify_license_key(t_code, latest_key)
                        if v_key.get("custom_quotas") and isinstance(v_key["custom_quotas"], dict):
                            for q_k, q_v in v_key["custom_quotas"].items():
                                if q_v is None:
                                    if q_k == "license_grace_until":
                                        target_t["license_grace_until"] = ""
                                    continue
                                if isinstance(q_v, bool):
                                    target_t[q_k] = q_v
                                elif isinstance(q_v, (int, float)):
                                    target_t[q_k] = int(q_v)
                                elif isinstance(q_v, list):
                                    target_t[q_k] = q_v
                                elif isinstance(q_v, str) and q_k in ("unlicensed_module_mode", "plan_tier", "license_expires_at", "license_grace_until"):
                                    target_t[q_k] = q_v

                        settings_changed = True

                if settings_changed:
                    current_settings["tenants"] = tenants
                    save_settings(current_settings)
                    print(f"[Telemetry Worker] Central license & quota updates persisted to DB + settings.json ({len(tenants)} tenant(s)).")
                    try:
                        from backend.main import settings_db
                        if isinstance(settings_db, dict):
                            settings_db["tenants"] = tenants
                    except Exception:
                        pass

                # Apply Fleet-Wide Collective Threat Intelligence (Global IP Bans & Revocations)
                threat_intel = data.get("global_threat_intel")
                if isinstance(threat_intel, dict):
                    try:
                        from backend.services.threat_intel_service import apply_global_threat_intel
                        from backend.main import (
                            settings_db as main_settings_db,
                            _execute_firewall_ban,
                            _execute_firewall_unban,
                            _is_trusted_or_local_ip,
                            save_settings as main_save_settings,
                        )
                        await asyncio.to_thread(
                            apply_global_threat_intel,
                            threat_intel.get("active_bans", []),
                            threat_intel.get("revoked_ips", []),
                            main_settings_db,
                            _execute_firewall_ban,
                            _execute_firewall_unban,
                            _is_trusted_or_local_ip,
                            main_save_settings,
                            bool(threat_intel.get("enabled", True)),
                            int(threat_intel.get("ttl_days") or 7),
                            False,
                        )
                    except Exception as t_err:
                        print(f"[Telemetry Worker] Global Threat Intel apply warning: {t_err}")
                return True
    except Exception as exc:
        print(f"[Telemetry Worker] Heartbeat sync warning: {type(exc).__name__}: {exc}")
    return False


async def start_telemetry_heartbeat_loop():
    """Background async worker that sends periodic server health & license heartbeat for ALL tenants to Central License Master Console."""
    print("[Telemetry Worker] Central License Telemetry Loop Initialized (Interval: 60s + Real-Time Event Sync).")

    # Wait 5 seconds after server startup before sending first ping
    await asyncio.sleep(5)

    while True:
        try:
            await send_single_telemetry_heartbeat()
        except Exception as loop_err:
            print(f"[Telemetry Worker Loop Guard] Recovered from error: {loop_err}")
        # Sleep 60 seconds
        await asyncio.sleep(60)


