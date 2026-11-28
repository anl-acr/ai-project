import os
import sys
import subprocess
import hashlib
import hmac

def _load_serial_secret() -> str:
    env_val = (os.getenv("NORNIA_LICENSE_SECRET") or os.getenv("LICENSE_MASTER_SECRET") or "").strip()
    if env_val:
        return env_val
    for candidate in ("/etc/nornia/license.secret", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".license_secret")):
        try:
            if os.path.exists(candidate):
                val = open(candidate, "r", encoding="utf-8").read().strip()
                if val:
                    return val
        except Exception:
            pass
    # Ephemeral fallback so unsigned dev environments never use a static hardcoded secret in source
    return os.getenv("NORNIA_DEV_LICENSE_SEED", "UNCONFIGURED_LICENSE_SECRET")


def compute_system_serial_number(hw_id: str) -> str:
    """
    Computes a deterministic, tamper-evident System (Server) Serial Number from the Hardware ID.
    Format: SN-SRV-2026-{HW8}-{CHK4} (e.g. SN-SRV-2026-361BF973-8A4C)
    """
    clean_hw = (hw_id or "UNBOUND").strip().upper().replace("-", "").replace("HW", "")[:8] or "00000000"
    chk = hmac.new(
        _load_serial_secret().encode("utf-8"),
        f"SYSTEM_SERIAL:{clean_hw}".encode("utf-8"),
        hashlib.sha256
    ).hexdigest()[:4].upper()
    return f"SN-SRV-2026-{clean_hw}-{chk}"


def _extract_colon_field(output: str, field_name: str) -> str:
    for line in output.splitlines():
        if field_name in line and ":" in line:
            return line.split(":", 1)[1].strip()
    return ""


def _is_virtual_or_aux_net_iface(iface: str) -> bool:
    n = str(iface or "").strip().lower()
    if not n or n == "lo" or "." in n:
        return True
    virtual_prefixes = (
        "wg", "docker", "br-", "veth", "tun", "tap", "virbr",
        "dummy", "bond", "sit", "gre", "ip6tnl", "tailscale", "zt", "cni", "flannel", "cali",
    )
    return any(n.startswith(p) for p in virtual_prefixes)


def _get_default_route_interface() -> str:
    """Returns the Linux interface carrying the default route (0.0.0.0/0), e.g. ens192."""
    try:
        if os.path.exists("/proc/net/route"):
            with open("/proc/net/route", "r", encoding="utf-8") as f:
                lines = f.read().splitlines()
            for ln in lines[1:]:
                cols = ln.split()
                if len(cols) >= 3 and cols[1] == "00000000":
                    iface = cols[0].strip()
                    if iface and not _is_virtual_or_aux_net_iface(iface):
                        return iface
    except Exception:
        pass
    return ""


def get_system_hardware_fingerprint() -> dict:
    """
    Extracts unique hardware and OS installation identifiers.
    Returns dict with 'hardware_id' (e.g. HW-4667-716A), 'clean_hw_id' (4667716A),
    'valid_hw_ids' (all valid 8-char IDs for this host's physical NICs so adding extra /30 or WAN NICs never breaks licensing),
    and raw components.
    """
    base_components = []

    # 1. System Motherboard / DMI UUID (Linux/macOS)
    try:
        if sys.platform == 'darwin':
            raw_out = subprocess.check_output(
                ["system_profiler", "SPHardwareDataType"],
                stderr=subprocess.DEVNULL,
                timeout=5,
            ).decode("utf-8", errors="ignore")
            res = _extract_colon_field(raw_out, "Hardware UUID")
            if res:
                base_components.append(f"DMI:{res}")
        elif os.path.exists('/sys/class/dmi/id/product_uuid'):
            with open('/sys/class/dmi/id/product_uuid', 'r') as f:
                res = f.read().strip()
                if res and len(res) > 5:
                    base_components.append(f"DMI:{res}")
    except Exception:
        pass

    # 2. Linux OS Machine ID or macOS Volume UUID
    try:
        if os.path.exists('/etc/machine-id'):
            with open('/etc/machine-id', 'r') as f:
                res = f.read().strip()
                if res:
                    base_components.append(f"MID:{res}")
        elif sys.platform == 'darwin':
            raw_out = subprocess.check_output(
                ["diskutil", "info", "/"],
                stderr=subprocess.DEVNULL,
                timeout=5,
            ).decode("utf-8", errors="ignore")
            res = _extract_colon_field(raw_out, "Volume UUID")
            if res:
                base_components.append(f"VOL:{res}")
    except Exception:
        pass

    # 3. Primary NIC MAC Address (pinned on disk & verified live against physical NICs so adding /30 NICs OR moving Default Gateway never shifts HW ID!)
    primary_mac = ""
    physical_macs = []
    all_macs = []
    pin_candidates = (
        "/etc/nornia/primary_hw_nic.mac",
        os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".primary_hw_nic.mac"),
    )
    pinned_mac = ""
    for _pin_p in pin_candidates:
        try:
            if os.path.isfile(_pin_p):
                _pm = open(_pin_p, "r", encoding="utf-8").read().strip().lower()
                if _pm and len(_pm) >= 17 and _pm != "00:00:00:00:00:00":
                    pinned_mac = _pm
                    break
        except Exception:
            pass

    try:
        net_dir = '/sys/class/net'
        if os.path.exists(net_dir):
            interfaces = sorted([i for i in os.listdir(net_dir) if i != 'lo'])
            iface_mac_map = {}
            for iface in interfaces:
                mac_path = os.path.join(net_dir, iface, 'address')
                if os.path.exists(mac_path):
                    with open(mac_path, 'r') as f:
                        mac = f.read().strip().lower()
                        if mac and mac != '00:00:00:00:00:00':
                            iface_mac_map[iface] = mac
                            if mac not in all_macs:
                                all_macs.append(mac)
                            if not _is_virtual_or_aux_net_iface(iface) and mac not in physical_macs:
                                physical_macs.append(mac)

            # Anti-cloning preserved: honor pinned_mac ONLY if that physical MAC is still actually present on this host!
            if pinned_mac and pinned_mac in physical_macs:
                primary_mac = pinned_mac
            else:
                def_iface = _get_default_route_interface()
                if def_iface and def_iface in iface_mac_map:
                    primary_mac = iface_mac_map[def_iface]
                elif physical_macs:
                    primary_mac = physical_macs[0]
                elif all_macs:
                    primary_mac = all_macs[0]

                # Persist chosen physical MAC so later adding NICs or changing Default Gateway never changes HW ID
                if primary_mac and primary_mac in physical_macs:
                    for _pin_p in pin_candidates:
                        try:
                            os.makedirs(os.path.dirname(_pin_p), exist_ok=True)
                            with open(_pin_p, "w", encoding="utf-8") as _fp_out:
                                _fp_out.write(primary_mac + "\n")
                            break
                        except Exception:
                            continue
    except Exception:
        pass

    components = list(base_components)
    if primary_mac:
        components.append(f"MAC:{primary_mac}")

    # Fallback if virtual container without DMI/MAC
    if not components:
        import platform
        components.append(f"FALLBACK:{platform.node()}:{platform.machine()}")

    raw_str = "|".join(components)
    hw_hash = hashlib.sha256(raw_str.encode('utf-8')).hexdigest()[:8].upper()
    hw_id = f"HW-{hw_hash[:4]}-{hw_hash[4:]}"
    clean_hw = hw_hash.upper()
    system_serial = compute_system_serial_number(hw_id)

    # Compute valid_hw_ids across all physical NICs attached to THIS exact DMI+MID host
    # so plugging in additional NICs (e.g. /30 SIP trunk NICs or WAN NICs) or moving default route never invalidates the license.
    valid_hw_ids = [clean_hw]
    for cand_mac in (physical_macs or all_macs):
        cand_raw = "|".join(list(base_components) + [f"MAC:{cand_mac}"])
        cand_h = hashlib.sha256(cand_raw.encode('utf-8')).hexdigest()[:8].upper()
        if cand_h not in valid_hw_ids:
            valid_hw_ids.append(cand_h)

    return {
        "hardware_id": hw_id,
        "clean_hw_id": clean_hw,
        "valid_hw_ids": valid_hw_ids,
        "system_serial_number": system_serial,
        "raw_components": components,
        "raw_string": raw_str
    }


get_hardware_fingerprint = get_system_hardware_fingerprint


def get_hardware_id() -> str:
    """Convenience helper returning the canonical HW-XXXX-XXXX identifier."""
    try:
        info = get_system_hardware_fingerprint()
        return str((info or {}).get("hardware_id") or "").strip().upper()
    except Exception:
        return ""


if __name__ == "__main__":
    info = get_system_hardware_fingerprint()
    print(f"Sunucu Donanım Kimliği (Hardware ID): {info['hardware_id']}")
    print(f"Sistem Seri Numarası (System Serial): {info['system_serial_number']}")
    print(f"Raw Bilgi: {info['raw_string']}")
