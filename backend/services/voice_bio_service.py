"""
Nornia Voice Biometrics & Anti-Spoofing Service.

Provides tenant-isolated contact voiceprint enrollment and acoustic verification.
Never auto-blacklists callers based on phone number patterns or synthetic random scores.
"""

from __future__ import annotations

import datetime
import hashlib
import hmac
import math
import os
import re
from collections import OrderedDict
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy import or_, select

from backend.database.config import AsyncSessionLocal
from backend.database.models import BlacklistItem, Contact

# Bounded LRU cache (max 500 active calls) so memory never leaks
_MAX_CACHE_ENTRIES = 500
live_call_fluctuations: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()


def _tenant_clause(col, tenant_id: Optional[str]):
    tid = str(tenant_id or "tenant-default").strip()
    if tid in ("", "default", "tenant-default"):
        return or_(col.in_(["tenant-default", "default"]), col.is_(None))
    return col == tid


def _digits_only(val: Optional[str]) -> str:
    return re.sub(r"\D+", "", str(val or ""))


def _phones_match(phone_a: Optional[str], phone_b: Optional[str]) -> bool:
    a_raw = str(phone_a or "").strip()
    b_raw = str(phone_b or "").strip()
    if not a_raw or not b_raw:
        return False
    if a_raw == b_raw:
        return True
    da = _digits_only(a_raw)
    db = _digits_only(b_raw)
    if not da or not db:
        return False
    if da == db:
        return True
    if len(da) >= 10 and len(db) >= 10 and da[-10:] == db[-10:]:
        return True
    return False


async def _find_contact_by_phone(
    session,
    phone_number: str,
    tenant_id: str = "tenant-default",
) -> Optional[Contact]:
    clean_phone = str(phone_number or "").strip()
    if not clean_phone:
        return None

    # 1. Fast exact match
    stmt = select(Contact).where(
        Contact.phone_number == clean_phone,
        _tenant_clause(Contact.tenant_id, tenant_id),
    )
    contact = (await session.execute(stmt)).scalars().first()
    if contact:
        return contact

    # 2. Flexible normalized digits / last-10-digits match (e.g. 90507... vs 0507... vs +90 507...)
    target_digits = _digits_only(clean_phone)
    if not target_digits:
        return None
    suffix = target_digits[-10:] if len(target_digits) >= 10 else target_digits
    stmt_all = select(Contact).where(_tenant_clause(Contact.tenant_id, tenant_id))
    candidates = (await session.execute(stmt_all)).scalars().all()
    for cand in candidates:
        if _phones_match(cand.phone_number, clean_phone):
            return cand
        if suffix and _digits_only(cand.phone_number).endswith(suffix) and len(suffix) >= 7:
            return cand
    return None


def _cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    if na <= 0.0 or nb <= 0.0:
        return 0.0
    # Shift cosine [-1, 1] safely into [0, 1] for normalized spectral vectors
    cos_val = dot / (na * nb)
    return max(0.0, min(1.0, cos_val))


async def get_voiceprint_status(
    phone_number: str,
    settings: dict,
    tenant_id: str = "tenant-default",
) -> dict:
    """Fast lookup of whether a caller has an enrolled contact & acoustic voiceprint."""
    enabled = bool((settings or {}).get("enabled", True))
    threshold = float((settings or {}).get("deepfake_threshold", 80))
    if not enabled:
        return {
            "enabled": False,
            "contact_found": False,
            "has_voiceprint": False,
            "has_acoustic_vector": False,
            "deepfake_threshold": threshold,
        }

    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)
        if not contact:
            return {
                "enabled": True,
                "contact_found": False,
                "has_voiceprint": False,
                "has_acoustic_vector": False,
                "caller_number": phone_number,
                "contact_name": "",
                "deepfake_threshold": threshold,
            }

        vp = str(contact.voiceprint or "").strip()
        contact_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or contact.phone_number
        return {
            "enabled": True,
            "contact_found": True,
            "contact_id": contact.id,
            "contact_phone": contact.phone_number,
            "contact_name": contact_name,
            "caller_number": phone_number,
            "has_voiceprint": bool(vp),
            "has_acoustic_vector": vp.startswith("EMB_V1:"),
            "deepfake_threshold": threshold,
        }


async def register_voiceprint(
    phone_number: str,
    tenant_id: str = "tenant-default",
    acoustic_embedding: Optional[List[float]] = None,
) -> dict:
    """Enrolls a tenant-scoped contact voiceprint signature in PostgreSQL."""
    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)

        if not contact:
            raise HTTPException(
                status_code=404,
                detail="Bu numara rehberde kayıtlı değil. Önce kişiyi rehbere ekleyin.",
            )

        salt_key = (os.getenv("NORNIA_SESSION_SECRET") or "nornia-voice-bio-key").encode("utf-8")
        if acoustic_embedding and isinstance(acoustic_embedding, list) and len(acoustic_embedding) >= 16:
            emb_str = ",".join(f"{float(x):.6f}" for x in acoustic_embedding[:128])
            sig = hmac.new(salt_key, emb_str.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"EMB_V1:{sig}:{emb_str}"
            has_vec = True
        else:
            raw_sig = f"vp:{tenant_id}:{contact.id}:{contact.phone_number}:{datetime.datetime.utcnow().date().isoformat()}"
            sig = hmac.new(salt_key, raw_sig.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"PROFILE_V1:{sig}"
            has_vec = False

        await session.commit()
        contact_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or contact.phone_number

        return {
            "status": "success",
            "message": "Müşterinin akustik ses izi güvenli şekilde kaydedildi." if has_vec else "Ses izi profili kaydedildi.",
            "phone_number": contact.phone_number,
            "contact_name": contact_name,
            "voiceprint_hash": sig[:16] + "...",
            "has_acoustic_vector": has_vec,
        }


async def delete_voiceprint(
    phone_number: str,
    tenant_id: str = "tenant-default",
) -> dict:
    """Removes a contact's enrolled voiceprint using flexible tenant-scoped phone matching."""
    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)
        if not contact:
            raise HTTPException(status_code=404, detail="Kişi bulunamadı.")
        contact.voiceprint = None
        await session.commit()
    return {"status": "success", "message": "Ses izi silindi."}


async def analyze_live_call(
    call_id: str,
    caller_number: str,
    settings: dict,
    tenant_id: str = "tenant-default",
    live_embedding: Optional[List[float]] = None,
    spoof_score: Optional[float] = None,
) -> dict:
    """
    Evaluates a live call against the contact's enrolled voiceprint.
    - Never flags callers based on phone number substrings (e.g. '44'/'99') or random noise.
    - Auto-blacklisting ONLY fires when an actual acoustic spoof_score from a real
      anti-spoofing analysis is provided and exceeds `deepfake_threshold`.
    """
    if not settings.get("enabled", True):
        return {"enabled": False, "status": "disabled"}

    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, caller_number, tenant_id=tenant_id)

        if not contact or not contact.voiceprint:
            return {
                "enabled": True,
                "status": "unknown",
                "contact_found": bool(contact),
                "caller_number": caller_number,
                "match_confidence": 0.0,
                "deepfake_risk": 0.0,
                "reason": "Kişi için kayıtlı ses izi bulunamadı.",
            }

        matched_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or caller_number
        threshold = float(settings.get("deepfake_threshold", 80))

        # Case 1: Real acoustic embedding / anti-spoofing score supplied by WebPhone / media pipeline
        if live_embedding and str(contact.voiceprint).startswith("EMB_V1:"):
            parts = str(contact.voiceprint).split(":", 2)
            stored_vec = [float(x) for x in parts[2].split(",") if x] if len(parts) == 3 else []
            sim = _cosine_similarity(live_embedding, stored_vec)
            conf = round(sim * 100.0, 1)
            risk = round(max(0.0, min(100.0, float(spoof_score or 0.0))), 1)

            if risk >= threshold:
                status = "deepfake_alarm"
                reason = f"Akustik anti-spoofing analizi yüksek sentetik ses riski tespit etti (%{risk})."
                if settings.get("auto_blacklist", False):
                    stmt_black = select(BlacklistItem).where(
                        BlacklistItem.type == "phone",
                        BlacklistItem.value == caller_number,
                        _tenant_clause(BlacklistItem.tenant_id, tenant_id),
                    )
                    existing_bl = (await session.execute(stmt_black)).scalars().first()
                    if not existing_bl:
                        session.add(
                            BlacklistItem(
                                tenant_id=tenant_id,
                                type="phone",
                                value=caller_number,
                                reason=f"Akustik Deepfake Risk Alarmı (%{risk})",
                            )
                        )
                        await session.commit()
            elif conf >= 75.0:
                status = "verified"
                reason = f"Akustik ses izi doğrulandı (Benzerlik: %{conf})."
            else:
                status = "low_confidence"
                reason = f"Ses izi benzerliği düşük (%{conf}). İkincil kimlik doğrulaması önerilir."

            result_obj = {
                "enabled": True,
                "status": status,
                "contact_found": True,
                "has_acoustic_vector": True,
                "caller_number": caller_number,
                "matched_name": matched_name,
                "match_confidence": conf,
                "deepfake_risk": risk,
                "reason": reason,
            }
            if call_id:
                live_call_fluctuations[call_id] = result_obj
                live_call_fluctuations.move_to_end(call_id)
                while len(live_call_fluctuations) > _MAX_CACHE_ENTRIES:
                    live_call_fluctuations.popitem(last=False)

            return result_obj

        # Case 2: Return cached live verification if already analyzed for this call_id
        if call_id and call_id in live_call_fluctuations:
            return live_call_fluctuations[call_id]

        # Case 3: Contact has an enrolled profile, awaiting acoustic media-stream vector
        has_vec = str(contact.voiceprint).startswith("EMB_V1:")
        return {
            "enabled": True,
            "status": "enrolled_awaiting_audio",
            "contact_found": True,
            "has_acoustic_vector": has_vec,
            "caller_number": caller_number,
            "matched_name": matched_name,
            "match_confidence": 0.0,
            "deepfake_risk": 0.0,
            "reason": (
                "Kayıtlı akustik ses izi mevcut; doğrulamak için 'Canlı Ses Doğrula' butonunu kullanın."
                if has_vec
                else "Eski ses izi profili mevcut; akustik doğrulama için ses izini yenileyin."
            ),
        }
