"""
Nornia Cryptographic Secrets Vault (AES-256-GCM Encryption-at-Rest & API Masking).

Protects reversible secrets (AI API keys, WhatsApp/Telegram/Meta tokens, SMTP/IMAP/LDAP/CRM/SIP
passwords, and 2FA TOTP secrets) before persistence to PostgreSQL and `settings.json`:
- Authenticated encryption via AES-256-GCM with a unique 96-bit CSPRNG nonce per write.
- Ciphertext envelope format: `ENC_V1:<urlsafe_base64(12-byte-nonce || ciphertext || 16-byte-tag)>`
- Master key is stored OUTSIDE the database (env `NORNIA_MASTER_KEY`, `/etc/nornia/master.key`,
  or `backend/.master_key` with strict `0600` permissions).
- Idempotent & backward-compatible: existing plaintext values are seamlessly decrypted on read
  and automatically upgraded to `ENC_V1:` on the next write.
- Never double-wraps one-way password hashes (`$argon2id$`, `$2b$`, `$pbkdf2-sha256$`).
"""

from __future__ import annotations

import base64
import copy
import hashlib
import os
import secrets
from pathlib import Path
from typing import Any, Optional

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except Exception:
    AESGCM = None

ENC_PREFIX = "ENC_V1:"
MASK_PREFIX = "••••••••"

# Exact field names whose non-empty string values must be encrypted at rest
SENSITIVE_EXACT_KEYS = frozenset(
    {
        "google_api_key",
        "gemini_api_key",
        "openai_api_key",
        "anthropic_api_key",
        "groq_api_key",
        "elevenlabs_api_key",
        "deepgram_api_key",
        "cartesia_api_key",
        "api_key",
        "api_secret",
        "client_secret",
        "webhook_secret",
        "whatsapp_token",
        "telegram_token",
        "meta_access_token",
        "access_token",
        "refresh_token",
        "bot_token",
        "auth_token",
        "bearer_token",
        "email_smtp_pass",
        "email_imap_pass",
        "smtp_password",
        "smtp_pass",
        "imap_password",
        "bind_password",
        "ldap_password",
        "two_factor_secret",
        "sip_password",
        "pjsip_password",
        "ami_password",
        "secret_key",
        "private_key",
        "app_secret",
    }
)

# Contexts where generic `"password"` holds a reversible service credential (not a web login hash)
SERVICE_PASSWORD_PARENT_KEYS = frozenset(
    {
        "trunks",
        "sip_devices",
        "ldap",
        "crm",
        "pms",
        "hotel_pms",
        "smtp",
        "imap",
        "email",
        "pbx",
        "ami",
        "webhook",
        "webhooks",
        "federation",
        "edge_nodes",
        "whatsapp_accounts",
    }
)

_PASSWORD_HASH_PREFIXES = ("$argon2id$", "$argon2i$", "$argon2d$", "$2b$", "$2a$", "$2y$", "$pbkdf2-sha256$")

_MASTER_KEY_CACHE: Optional[bytes] = None


def _derive_32b_key(raw_material: str) -> bytes:
    """Derives a deterministic 256-bit key from env/file secret material."""
    clean = str(raw_material or "").strip()
    try:
        decoded = base64.urlsafe_b64decode(clean + "=" * (-len(clean) % 4))
        if len(decoded) == 32:
            return decoded
    except Exception:
        pass
    return hashlib.sha256(clean.encode("utf-8")).digest()


def _resolve_master_key_file() -> Path:
    custom_path = os.getenv("NORNIA_MASTER_KEY_FILE", "").strip()
    if custom_path:
        return Path(custom_path)
    etc_key = Path("/etc/nornia/master.key")
    if etc_key.exists():
        return etc_key
    # On Linux production servers, prefer /etc/nornia/master.key if root/writable
    if os.name == "posix" and Path("/etc").is_dir() and os.access("/etc", os.W_OK):
        try:
            etc_key.parent.mkdir(parents=True, exist_ok=True)
            os.chmod(etc_key.parent, 0o700)
            return etc_key
        except Exception:
            pass
    # Fallback: backend/.master_key (gitignored, chmod 0600)
    return Path(__file__).resolve().parent.parent / ".master_key"


def get_master_key() -> bytes:
    global _MASTER_KEY_CACHE
    if _MASTER_KEY_CACHE is not None:
        return _MASTER_KEY_CACHE

    env_val = os.getenv("NORNIA_MASTER_KEY", "").strip()
    if env_val:
        _MASTER_KEY_CACHE = _derive_32b_key(env_val)
        return _MASTER_KEY_CACHE

    key_file = _resolve_master_key_file()
    try:
        if key_file.exists():
            stored = key_file.read_text(encoding="utf-8").strip()
            if stored:
                _MASTER_KEY_CACHE = _derive_32b_key(stored)
                return _MASTER_KEY_CACHE
    except Exception as e:
        print(f"[CryptoVault] Master key read warning ({key_file}): {e}")

    # Auto-provision a fresh 256-bit CSPRNG master key with strict 0600 permissions
    raw_bytes = secrets.token_bytes(32)
    b64_key = base64.urlsafe_b64encode(raw_bytes).decode("ascii")
    try:
        key_file.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(str(key_file), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(b64_key + "\n")
        os.chmod(key_file, 0o600)
    except Exception as e:
        print(f"[CryptoVault] Master key persist warning ({key_file}): {e}")

    _MASTER_KEY_CACHE = raw_bytes
    return _MASTER_KEY_CACHE


def is_encrypted_secret(value: Any) -> bool:
    return isinstance(value, str) and value.startswith(ENC_PREFIX)


def is_one_way_hash(value: Any) -> bool:
    return isinstance(value, str) and value.startswith(_PASSWORD_HASH_PREFIXES)


def encrypt_secret(plaintext: Any) -> Any:
    """Encrypts a string with AES-256-GCM + unique 96-bit nonce."""
    if not isinstance(plaintext, str):
        return plaintext
    if not plaintext or is_encrypted_secret(plaintext) or is_one_way_hash(plaintext):
        return plaintext
    if AESGCM is None:
        return plaintext
    try:
        key = get_master_key()
        nonce = os.urandom(12)
        ct = AESGCM(key).encrypt(nonce, plaintext.encode("utf-8"), None)
        blob = base64.urlsafe_b64encode(nonce + ct).decode("ascii")
        return f"{ENC_PREFIX}{blob}"
    except Exception as e:
        print(f"[CryptoVault] Encrypt warning: {e}")
        return plaintext


def decrypt_secret(value: Any) -> Any:
    """Decrypts an `ENC_V1:` AES-256-GCM string; returns legacy plaintext untouched."""
    if not isinstance(value, str) or not value.startswith(ENC_PREFIX):
        return value
    if AESGCM is None:
        return value
    try:
        raw_b64 = value[len(ENC_PREFIX):]
        raw = base64.urlsafe_b64decode(raw_b64.encode("ascii"))
        if len(raw) < 28:  # 12-byte nonce + 16-byte GCM tag minimum
            return value
        nonce, ct = raw[:12], raw[12:]
        pt = AESGCM(get_master_key()).decrypt(nonce, ct, None)
        return pt.decode("utf-8")
    except Exception as e:
        print(f"[CryptoVault] Decrypt warning: {e}")
        return value


def _is_sensitive_key(key_name: str, parent_key: str = "") -> bool:
    k = str(key_name or "").strip().lower()
    if not k:
        return False
    if k in SENSITIVE_EXACT_KEYS:
        return True
    if k.endswith("_api_key") or k.endswith("_api_secret") or k.endswith("_client_secret"):
        return True
    if k == "password" and str(parent_key or "").strip().lower() in SERVICE_PASSWORD_PARENT_KEYS:
        return True
    return False


def _transform_tree(obj: Any, encrypt: bool, parent_key: str = "") -> Any:
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if isinstance(v, str) and _is_sensitive_key(k, parent_key=parent_key):
                out[k] = encrypt_secret(v) if encrypt else decrypt_secret(v)
            elif isinstance(v, (dict, list)):
                out[k] = _transform_tree(v, encrypt=encrypt, parent_key=str(k))
            else:
                out[k] = v
        return out
    if isinstance(obj, list):
        return [_transform_tree(item, encrypt=encrypt, parent_key=parent_key) for item in obj]
    if isinstance(obj, str) and not encrypt and is_encrypted_secret(obj):
        return decrypt_secret(obj)
    return obj


def encrypt_settings_tree(settings_obj: Any) -> Any:
    """Returns a deep-transformed copy of settings with sensitive values AES-256-GCM encrypted."""
    return _transform_tree(settings_obj, encrypt=True)


def decrypt_settings_tree(settings_obj: Any) -> Any:
    """Returns a copy of settings with all `ENC_V1:` values decrypted for in-memory runtime use."""
    return _transform_tree(settings_obj, encrypt=False)


# -----------------------------------------------------------------------------
# Browser API Response Masking & Masked-Placeholder Preservation
# -----------------------------------------------------------------------------

def mask_secret_value(val: Optional[str]) -> str:
    """
    Masks a secret before sending it over HTTP to the browser so raw API keys/tokens
    NEVER appear in Chrome DevTools Network tab or React state.
    Example: 'AIzaSyD...9xK2' -> '••••••••9xK2'
    """
    clean = str(val or "").strip()
    if not clean:
        return ""
    if is_masked_secret(clean):
        return clean
    if len(clean) <= 8:
        return MASK_PREFIX
    return f"{MASK_PREFIX}{clean[-4:]}"


def is_masked_secret(val: Any) -> bool:
    if not isinstance(val, str):
        return False
    s = val.strip()
    return s.startswith(MASK_PREFIX) or s.startswith("****") or s == "••••••••"


def resolve_updated_secret(incoming: Any, existing: Optional[str]) -> str:
    """
    When saving settings from the UI:
    - If user left the masked placeholder untouched ('••••••••xxxx'), preserve `existing` real secret.
    - If user explicitly cleared the field (''), return ''.
    - If user entered a new plaintext secret, return the new secret.
    """
    if incoming is None:
        return str(existing or "").strip()
    inc_s = str(incoming).strip()
    if not inc_s:
        return ""
    if is_masked_secret(inc_s):
        return str(existing or "").strip()
    return inc_s
