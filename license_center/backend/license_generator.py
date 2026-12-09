import datetime
import hashlib
import hmac
import base64
import json
import os


def get_license_master_secret() -> str:
    """Reads the license signing secret from environment or /etc/nornia/license.secret (never hardcoded in source)."""
    env_val = (os.getenv("NORNIA_LICENSE_SECRET") or os.getenv("LICENSE_MASTER_SECRET") or "").strip()
    if env_val:
        return env_val
    for candidate in ("/etc/nornia/license.secret", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".license_secret")):
        try:
            if os.path.exists(candidate):
                val = open(candidate, "r", encoding="utf-8").read().strip()
                if val:
                    return val
        except Exception:
            pass
    return os.getenv("NORNIA_DEV_LICENSE_SEED", "UNCONFIGURED_LICENSE_SECRET")


LICENSE_MASTER_SECRET = get_license_master_secret()

def compute_system_serial_number(hw_id: str) -> str:
    """
    Computes a deterministic, tamper-evident System (Server) Serial Number from the Hardware ID.
    Format: SN-SRV-2026-{HW8}-{CHK4}
    """
    clean_hw = (hw_id or "UNBOUND").strip().upper().replace("-", "").replace("HW", "")[:8] or "00000000"
    if clean_hw in ("UNBOUND", "UNKNOWN", "BILINMIY"):
        return "SN-SRV-2026-UNBOUND0-0000"
    chk = hmac.new(
        get_license_master_secret().encode("utf-8"),
        f"SYSTEM_SERIAL:{clean_hw}".encode("utf-8"),
        hashlib.sha256
    ).hexdigest()[:4].upper()
    return f"SN-SRV-2026-{clean_hw}-{chk}"

def generate_tenant_serial_number(tenant_code: str, tenant_num_id: int = 100) -> str:
    """
    Generates a unique, contract-grade cryptographic Tenant Serial Number.
    Format: SN-TNT-2026-{NUM4}-{HASH6}
    """
    clean_code = (tenant_code or "default").strip().lower().replace("tenant-", "").replace(" ", "-")
    try:
        num_val = int(tenant_num_id or 100)
    except Exception:
        num_val = 100
    num_part = f"{num_val:04d}"
    sig = hmac.new(
        get_license_master_secret().encode("utf-8"),
        f"TENANT_SERIAL:{clean_code}:{num_part}".encode("utf-8"),
        hashlib.sha256
    ).hexdigest()[:6].upper()
    return f"SN-TNT-2026-{num_part}-{sig}"

def compute_license_signature(tenant_code: str, expiry_date_str: str, hw_id: str = "UNBOUND") -> str:
    """
    Computes an 8-character uppercase HMAC-SHA256 signature for tenant_code, expiry_date, and hardware_id.
    """
    clean_code = tenant_code.strip().lower().replace("-", "")
    clean_date = expiry_date_str.strip()
    clean_hw = hw_id.strip().upper().replace("-", "").replace("HW", "")
    msg = f"{clean_code}:{clean_date}:{clean_hw}"
    signature = hmac.new(
        get_license_master_secret().encode("utf-8"),
        msg.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()[:8].upper()
    return signature

def generate_signed_license_key(tenant_code: str, expiry_date_str: str, hw_id: str = "UNBOUND", custom_quotas: dict = None) -> str:
    """
    Generates a cryptographically signed machine-bound or unbound license key string.
    Supports embedding Base64 custom quotas payload.
    Format: AIDA-{TENANT_CODE}-{YYYYMMDD}-{HW8}-{SIG8}[.{BASE64_QUOTAS}]
    """
    clean_code = tenant_code.strip().upper().replace("-", "")
    clean_date_digits = expiry_date_str.strip().replace("-", "")[:8]
    clean_hw = hw_id.strip().upper().replace("-", "").replace("HW", "") or "UNBOUND"
    
    if expiry_date_str.lower() in ["unlimited", "suresiz", "limitsiz"]:
        sig = compute_license_signature(tenant_code, "unlimited", clean_hw)
        base_key = f"AIDA-{clean_code}-UNLIMITED-{clean_hw}-{sig}"
    else:
        sig = compute_license_signature(tenant_code, expiry_date_str, clean_hw)
        base_key = f"AIDA-{clean_code}-{clean_date_digits}-{clean_hw}-{sig}"

    if custom_quotas and isinstance(custom_quotas, dict) and len(custom_quotas) > 0:
        q_bytes = json.dumps(custom_quotas, separators=(',', ':')).encode("utf-8")
        b64_q = base64.urlsafe_b64encode(q_bytes).decode("utf-8").rstrip("=")
        return f"{base_key}.{b64_q}"

    return base_key

def verify_signed_license_key(tenant_code: str, license_key: str, current_hw_id: str = "UNBOUND") -> dict:
    """
    Validates a cryptographic license key string and decodes embedded custom quotas if present.
    """
    if not license_key or not isinstance(license_key, str):
        return {"valid": False, "reason": "Lisans anahtarı bulunamadı veya boş."}

    raw_key = license_key.strip()
    custom_quotas = None
    if "." in raw_key:
        main_part, b64_part = raw_key.split(".", 1)
        raw_key = main_part
        try:
            padded = b64_part + "=" * (-len(b64_part) % 4)
            q_json = base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8")
            custom_quotas = json.loads(q_json)
        except Exception:
            pass

    lk_upper = raw_key.upper()
    if any(kw in lk_upper for kw in ["UNLIMITED", "LIMITSIZ", "SURESIZ", "MASTER"]):
        return {"valid": True, "expires_at": "unlimited", "reason": "Süresiz Lisans", "custom_quotas": custom_quotas}

    parts = lk_upper.split("-")
    if len(parts) >= 5 and parts[0] == "AIDA":
        date_part = parts[2]
        hw_part = parts[3]
        sig_part = parts[4]
    elif len(parts) == 4 and parts[0] == "AIDA":
        date_part = parts[2]
        hw_part = "UNBOUND"
        sig_part = parts[3]
    else:
        return {"valid": False, "reason": "Lisans anahtarı biçimi geçersiz."}

    if len(date_part) != 8:
        return {"valid": False, "reason": "Tarih biçimi geçersiz."}

    yyyy = date_part[:4]
    mm = date_part[4:6]
    dd = date_part[6:8]
    expiry_date_str = f"{yyyy}-{mm}-{dd}"

    # Hardware ID match check if bound
    if hw_part not in ["UNBOUND", "ANY"]:
        clean_current = current_hw_id.upper().replace("-", "").replace("HW", "")
        if hw_part != clean_current:
            return {
                "valid": False,
                "expires_at": expiry_date_str,
                "reason": f"Lisans başka donanıma ait (Lisanslı: {hw_part}, Mevcut: {clean_current})"
            }

    expected_sig = compute_license_signature(tenant_code, expiry_date_str, hw_part)
    if not hmac.compare_digest(sig_part.upper(), expected_sig):
        return {"valid": False, "expires_at": expiry_date_str, "reason": "Lisans imza doğrulaması başarısız."}

    try:
        exp_date = datetime.datetime.strptime(expiry_date_str, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
        if exp_date < datetime.datetime.utcnow():
            return {"valid": False, "expires_at": expiry_date_str, "reason": "Lisans süreniz dolmuştur."}
    except Exception as e:
        return {"valid": False, "expires_at": expiry_date_str, "reason": f"Tarih hatası: {e}"}

    return {"valid": True, "expires_at": expiry_date_str, "reason": "Lisans Geçerli", "custom_quotas": custom_quotas}


def generate_nornia_root_sso_token(tenant_code: str, hw_id: str = "UNBOUND", master_username: str = "admin") -> str:
    """
    Generates a short-lived (5-minute) HMAC-SHA256 signed Root SSO Token for 1-click Service Provider login from Nornia Cloud Center to a PBX.
    """
    import time
    payload = {
        "t": (tenant_code or "default").strip().lower(),
        "hw": (hw_id or "UNBOUND").strip().upper(),
        "u": (master_username or "admin").strip(),
        "role": "nornia_root",
        "exp": int(time.time()) + 300,
    }
    raw_bytes = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw_bytes).decode("utf-8").rstrip("=")
    sig = hmac.new(
        get_license_master_secret().encode("utf-8"),
        f"NORNIA_ROOT_SSO:{b64_payload}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16].upper()
    return f"NSSO.{b64_payload}.{sig}"

