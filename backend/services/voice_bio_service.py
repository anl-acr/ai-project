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


def _cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    if na <= 0.0 or nb <= 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (na * nb)))


async def register_voiceprint(
    phone_number: str,
    tenant_id: str = "tenant-default",
    acoustic_embedding: Optional[List[float]] = None,
) -> dict:
    """Enrolls a tenant-scoped contact voiceprint signature in PostgreSQL."""
    async with AsyncSessionLocal() as session:
        stmt = select(Contact).where(
            Contact.phone_number == phone_number,
            _tenant_clause(Contact.tenant_id, tenant_id),
        )
        result = await session.execute(stmt)
        contact = result.scalars().first()

        if not contact:
            raise HTTPException(status_code=404, detail="Rehberde bu numaraya ait kişi bulunamadı.")

        salt_key = (os.getenv("NORNIA_SESSION_SECRET") or "nornia-voice-bio-key").encode("utf-8")
        if acoustic_embedding and isinstance(acoustic_embedding, list):
            emb_str = ",".join(f"{float(x):.6f}" for x in acoustic_embedding[:128])
            sig = hmac.new(salt_key, emb_str.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"EMB_V1:{sig}:{emb_str}"
        else:
            raw_sig = f"vp:{tenant_id}:{contact.id}:{phone_number}:{datetime.datetime.utcnow().date().isoformat()}"
            sig = hmac.new(salt_key, raw_sig.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"PROFILE_V1:{sig}"

        await session.commit()

        return {
            "status": "success",
            "message": "Ses izi profili güvenli şekilde kaydedildi.",
            "phone_number": phone_number,
            "voiceprint_hash": sig[:16] + "...",
            "has_acoustic_vector": bool(acoustic_embedding),
        }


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
      anti-spoofing model is provided and exceeds `deepfake_threshold`.
    """
    if not settings.get("enabled", True):
        return {"enabled": False, "status": "disabled"}

    async with AsyncSessionLocal() as session:
        stmt = select(Contact).where(
            Contact.phone_number == caller_number,
            _tenant_clause(Contact.tenant_id, tenant_id),
        )
        result = await session.execute(stmt)
        contact = result.scalars().first()

        if not contact or not contact.voiceprint:
            return {
                "enabled": True,
                "status": "unknown",
                "caller_number": caller_number,
                "match_confidence": 0.0,
                "deepfake_risk": 0.0,
                "reason": "Kişi için kayıtlı ses izi bulunamadı.",
            }

        matched_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or caller_number
        threshold = float(settings.get("deepfake_threshold", 80))

        # Case 1: Real acoustic embedding / anti-spoofing score supplied by media pipeline
        if live_embedding and str(contact.voiceprint).startswith("EMB_V1:"):
            parts = str(contact.voiceprint).split(":", 2)
            stored_vec = [float(x) for x in parts[2].split(",") if x] if len(parts) == 3 else []
            sim = _cosine_similarity(live_embedding, stored_vec)
            conf = round(sim * 100.0, 2)
            risk = round(max(0.0, min(100.0, float(spoof_score or 0.0))), 2)

            if risk >= threshold:
                status = "deepfake_alarm"
                reason = f"Akustik anti-spoofing modeli yüksek sentetik ses riski tespit etti (%{risk})."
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
                reason = f"Akustik ses izi doğrulandı (Cosine benzerliği: {sim:.3f})."
            else:
                status = "low_confidence"
                reason = f"Ses izi benzerliği düşük (%{conf}). İkincil kimlik doğrulaması önerilir."

            live_call_fluctuations[call_id] = {
                "status": status,
                "match_confidence": conf,
                "deepfake_risk": risk,
            }
            live_call_fluctuations.move_to_end(call_id)
            while len(live_call_fluctuations) > _MAX_CACHE_ENTRIES:
                live_call_fluctuations.popitem(last=False)

            return {
                "enabled": True,
                "status": status,
                "caller_number": caller_number,
                "matched_name": matched_name,
                "match_confidence": conf,
                "deepfake_risk": risk,
                "reason": reason,
            }

        # Case 2: Contact has an enrolled profile, awaiting acoustic media-stream vector
        return {
            "enabled": True,
            "status": "enrolled_awaiting_audio",
            "caller_number": caller_number,
            "matched_name": matched_name,
            "match_confidence": 0.0,
            "deepfake_risk": 0.0,
            "reason": "Kişi ses izi profili mevcut; canlı akustik ses vektörü bekleniyor (otomatik karaliste kapalı).",
        }
