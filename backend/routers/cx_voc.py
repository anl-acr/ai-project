"""
Nornia CX / VoC Suite API Router (Licensable Add-On Module).
Provides:
  - Public Survey endpoints (/api/public/survey/{token}, /submit)
  - Public Reputation Webhook (/api/public/cx/reputation-webhook/{source_id})
  - Authenticated tenant-isolated CX/VoC Suite endpoints (/api/cx/...)
"""

from __future__ import annotations

import datetime
import secrets
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.config import get_db
from backend.database.models import (
    CxCase,
    CxReputationReview,
    CxReputationSource,
    CxSurvey,
    CxSurveyInvite,
    CxSurveyResponse,
    SystemUser,
)
from backend.services.cx_voc_service import (
    SURVEY_TEMPLATES,
    analyze_feedback_text,
    compute_nps,
    generate_case_no,
    generate_invite_token,
    generate_review_reply_suggestion,
    hash_respondent,
    map_topic_to_department,
)

router = APIRouter(tags=["Nornia CX / VoC Suite"])


def _extract_tenant_and_user(request: Request) -> Dict[str, Any]:
    auth_u = getattr(request.state, "auth_user", None) or {}
    tenant_id = (
        request.headers.get("X-Tenant-ID")
        or request.headers.get("Tenant-ID")
        or request.query_params.get("tenant_id")
        or auth_u.get("tenant_id")
        or "tenant-default"
    )
    tenant_id = str(tenant_id).strip() or "tenant-default"
    if tenant_id == "default":
        tenant_id = "tenant-default"
    return {
        "tenant_id": tenant_id,
        "uid": str(auth_u.get("uid") or request.headers.get("X-User-ID") or "admin"),
        "role": str(auth_u.get("role") or "admin").strip().lower(),
        "is_root": bool(auth_u.get("is_root")),
    }


def _require_cx_perm(request: Request, action: str = "read") -> Dict[str, Any]:
    ctx = _extract_tenant_and_user(request)
    if ctx["role"] in ("admin", "superadmin") or ctx["is_root"]:
        return ctx
    try:
        from backend.main import settings_db

        perm_code = f"cx_voc:{action}"
        for r in (settings_db.get("roles") or []):
            r_code = str(r.get("role_code") or r.get("code") or r.get("id") or "").strip().lower()
            if r_code == ctx["role"]:
                perms = r.get("permissions") or []
                if "*" in perms or perm_code in perms or "cx_voc" in perms:
                    return ctx
    except Exception:
        pass
    raise HTTPException(status_code=403, detail=f"Nornia CX/VoC yetkisi eksik ({action}).")


def _serialize_survey(s: CxSurvey) -> Dict[str, Any]:
    return {
        "id": s.id,
        "tenant_id": s.tenant_id,
        "title": s.title,
        "description": s.description or "",
        "survey_type": s.survey_type,
        "is_anonymous": bool(s.is_anonymous),
        "min_anon_group_size": int(s.min_anon_group_size or 5),
        "channels": s.channels or ["web"],
        "auto_trigger": s.auto_trigger or "manual",
        "questions": s.questions or [],
        "low_score_auto_case": bool(s.low_score_auto_case),
        "default_case_department": s.default_case_department or "Müşteri İlişkileri",
        "default_sla_hours": int(s.default_sla_hours or 4),
        "thank_you_message": s.thank_you_message or "",
        "active": bool(s.active),
        "created_at": s.created_at.isoformat() if s.created_at else None,
    }


def _serialize_case(c: CxCase) -> Dict[str, Any]:
    now = datetime.datetime.utcnow()
    sla_breached = bool(c.status != "closed" and c.sla_due_at and now > c.sla_due_at)
    sla_remaining_min = (
        round((c.sla_due_at - now).total_seconds() / 60.0)
        if c.sla_due_at and c.status != "closed"
        else None
    )
    return {
        "id": c.id,
        "case_no": c.case_no,
        "tenant_id": c.tenant_id,
        "source": c.source,
        "source_ref_id": c.source_ref_id or "",
        "customer_name": c.customer_name or "",
        "customer_phone": c.customer_phone or "",
        "customer_email": c.customer_email or "",
        "title": c.title,
        "description": c.description or "",
        "topic_tag": c.topic_tag or "Genel",
        "priority": c.priority or "normal",
        "status": c.status or "open",
        "assigned_department": c.assigned_department or "",
        "assigned_user_id": c.assigned_user_id or "",
        "assigned_user_name": c.assigned_user_name or "",
        "sla_hours": int(c.sla_hours or 4),
        "sla_due_at": c.sla_due_at.isoformat() if c.sla_due_at else None,
        "sla_breached": sla_breached,
        "sla_remaining_min": sla_remaining_min,
        "resolution_note": c.resolution_note or "",
        "verification_token": c.verification_token or "",
        "verification_score": c.verification_score,
        "comments": c.comments or [],
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "closed_at": c.closed_at.isoformat() if c.closed_at else None,
    }


def _serialize_review(r: CxReputationReview) -> Dict[str, Any]:
    return {
        "id": r.id,
        "source_id": r.source_id,
        "platform": r.platform,
        "brand_name": r.brand_name or "",
        "is_competitor": bool(r.is_competitor),
        "external_review_id": r.external_review_id or "",
        "author_name": r.author_name or "Anonim",
        "rating": int(r.rating or 5),
        "review_text": r.review_text or "",
        "review_date": r.review_date.isoformat() if r.review_date else None,
        "ai_sentiment": r.ai_sentiment or "neutral",
        "ai_topics": r.ai_topics or [],
        "ai_attributes": r.ai_attributes or {},
        "ai_suggested_reply": r.ai_suggested_reply or "",
        "reply_text": r.reply_text or "",
        "replied_at": r.replied_at.isoformat() if r.replied_at else None,
        "replied_by": r.replied_by or "",
        "linked_case_id": r.linked_case_id,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


# ==============================================================================
# 1. PUBLIC SURVEY ENDPOINTS (NO LOGIN REQUIRED — /s/{token})
# ==============================================================================
@router.get("/api/public/survey/{token}")
async def get_public_survey(token: str, db: AsyncSession = Depends(get_db)):
    inv = (await db.execute(select(CxSurveyInvite).where(CxSurveyInvite.token == token))).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Anket bağlantısı geçersiz veya süresi dolmuş.")
    survey = (await db.execute(select(CxSurvey).where(CxSurvey.id == inv.survey_id))).scalar_one_or_none()
    if not survey or not survey.active:
        raise HTTPException(status_code=404, detail="Bu anket artık aktif değil.")
    return {
        "token": inv.token,
        "status": inv.status,
        "already_completed": inv.status == "completed",
        "survey": {
            "id": survey.id,
            "title": survey.title,
            "description": survey.description or "",
            "survey_type": survey.survey_type,
            "is_anonymous": bool(survey.is_anonymous),
            "questions": survey.questions or [],
            "thank_you_message": survey.thank_you_message or "Değerli geri bildiriminiz için teşekkür ederiz.",
        },
        "recipient_name": "" if survey.is_anonymous else (inv.recipient_name or ""),
    }


@router.post("/api/public/survey/{token}/submit")
async def submit_public_survey(
    token: str,
    payload: Dict[str, Any],
    db: AsyncSession = Depends(get_db),
):
    inv = (await db.execute(select(CxSurveyInvite).where(CxSurveyInvite.token == token))).scalar_one_or_none()
    if not inv:
        raise HTTPException(status_code=404, detail="Anket bağlantısı geçersiz.")
    if inv.status == "completed":
        raise HTTPException(status_code=400, detail="Bu anket daha önce yanıtlandı.")
    survey = (await db.execute(select(CxSurvey).where(CxSurvey.id == inv.survey_id))).scalar_one_or_none()
    if not survey:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")

    answers = payload.get("answers") if isinstance(payload.get("answers"), dict) else {}
    nps_score: Optional[int] = None
    csat_score: Optional[int] = None
    ces_score: Optional[int] = None
    comment_parts: List[str] = []

    for q in (survey.questions or []):
        qid = q.get("id")
        qtype = q.get("type")
        val = answers.get(qid)
        if val is None or val == "":
            continue
        if qtype == "nps":
            try:
                nps_score = max(0, min(10, int(val)))
            except Exception:
                pass
        elif qtype == "csat":
            try:
                csat_score = max(1, min(5, int(val)))
            except Exception:
                pass
        elif qtype == "ces":
            try:
                ces_score = max(1, min(7, int(val)))
            except Exception:
                pass
        elif qtype in ("text", "choice"):
            comment_parts.append(str(val).strip())

    comment_text = " | ".join([p for p in comment_parts if p])
    ai = analyze_feedback_text(comment_text, nps_score=nps_score, csat_score=csat_score)

    resp_hash = hash_respondent(inv.tenant_id, survey.id, inv.recipient_contact or token)
    resp = CxSurveyResponse(
        tenant_id=inv.tenant_id,
        survey_id=survey.id,
        invite_id=inv.id,
        respondent_hash=resp_hash,
        respondent_name="" if survey.is_anonymous else (inv.recipient_name or ""),
        respondent_contact="" if survey.is_anonymous else (inv.recipient_contact or ""),
        department=inv.department or "",
        agent_ext=inv.agent_ext or "",
        call_id=inv.call_id or "",
        nps_score=nps_score,
        csat_score=csat_score,
        ces_score=ces_score,
        answers=answers,
        comment_text=comment_text,
        ai_sentiment=ai["sentiment"],
        ai_topics=ai["topics"],
        ai_summary=ai["summary"],
    )
    db.add(resp)
    inv.status = "completed"
    inv.completed_at = datetime.datetime.utcnow()
    await db.flush()

    # Check if this invite is a Closed-Loop Case verification survey
    ver_case = (
        await db.execute(select(CxCase).where(CxCase.verification_token == token))
    ).scalar_one_or_none()
    if ver_case:
        ver_case.verification_score = csat_score if csat_score is not None else nps_score
        ver_case.status = "closed"
        ver_case.closed_at = datetime.datetime.utcnow()

    # Auto-open Closed-Loop Case on low CX score (NPS <= 6 or CSAT <= 2 or CES <= 2)
    created_case_no = None
    is_low = (
        (nps_score is not None and nps_score <= 6)
        or (csat_score is not None and csat_score <= 2)
        or (ces_score is not None and ces_score <= 2)
    )
    if survey.low_score_auto_case and not survey.is_anonymous and is_low and not ver_case:
        sla_h = int(survey.default_sla_hours or 4)
        dept = map_topic_to_department(ai["topics"], survey.default_case_department or "Müşteri İlişkileri")
        cno = generate_case_no()
        score_desc = []
        if nps_score is not None:
            score_desc.append(f"NPS: {nps_score}/10")
        if csat_score is not None:
            score_desc.append(f"CSAT: {csat_score}/5")
        if ces_score is not None:
            score_desc.append(f"CES: {ces_score}/7")
        new_case = CxCase(
            case_no=cno,
            tenant_id=inv.tenant_id,
            source="survey_low_score",
            source_ref_id=str(resp.id),
            customer_name=inv.recipient_name or "Müşteri",
            customer_phone=inv.recipient_contact if "@" not in (inv.recipient_contact or "") else "",
            customer_email=inv.recipient_contact if "@" in (inv.recipient_contact or "") else "",
            title=f"Düşük Anket Puanı ({', '.join(score_desc)}) — {survey.title[:48]}",
            description=comment_text or "Müşteri düşük memnuniyet puanı verdi; hızlı geri kazanım araması önerilir.",
            topic_tag=ai["topics"][0] if ai["topics"] else "Genel",
            priority="critical" if (nps_score is not None and nps_score <= 3) or (csat_score == 1) else "high",
            status="open",
            assigned_department=dept,
            sla_hours=sla_h,
            sla_due_at=datetime.datetime.utcnow() + datetime.timedelta(hours=sla_h),
            comments=[
                {
                    "author": "Nornia CX Otomasyonu",
                    "text": f"Anket #{survey.id} yanıtından otomatik açıldı ({', '.join(score_desc)}). AI Konu: {', '.join(ai['topics'])}.",
                    "ts": datetime.datetime.utcnow().isoformat(),
                }
            ],
        )
        db.add(new_case)
        created_case_no = cno

    await db.commit()
    return {
        "status": "success",
        "thank_you_message": survey.thank_you_message or "Değerli geri bildiriminiz için teşekkür ederiz.",
        "auto_case_no": created_case_no,
    }


# ==============================================================================
# 2. EXECUTIVE CX / VoC OVERVIEW DASHBOARD
# ==============================================================================
_CX_OVERVIEW_CACHE: Dict[str, Any] = {}
_CX_OVERVIEW_LOCKS: Dict[str, Any] = {}


@router.get("/api/cx/overview")
async def get_cx_overview(request: Request):
    import asyncio as _cx_asyncio
    import time as _cx_time
    from backend.database.config import AsyncSessionLocal

    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]

    now_m = _cx_time.monotonic()
    cached = _CX_OVERVIEW_CACHE.get(tid)
    if cached is not None and (now_m - cached[0]) < 2.0:
        return cached[1]
    lock = _CX_OVERVIEW_LOCKS.get(tid)
    if lock is None:
        lock = _cx_asyncio.Lock()
        _CX_OVERVIEW_LOCKS[tid] = lock
    async with lock:
        now_m = _cx_time.monotonic()
        cached = _CX_OVERVIEW_CACHE.get(tid)
        if cached is not None and (now_m - cached[0]) < 2.0:
            return cached[1]
        async with AsyncSessionLocal() as db:
            payload = await _compute_cx_overview_for_tenant(tid, db)
        _CX_OVERVIEW_CACHE[tid] = (_cx_time.monotonic(), payload)
        return payload


async def _compute_cx_overview_for_tenant(tid: str, db: AsyncSession):

    surveys = (await db.execute(select(CxSurvey).where(CxSurvey.tenant_id == tid))).scalars().all()
    cx_survey_ids = {s.id for s in surveys if not s.is_anonymous}
    ex_survey_ids = {s.id for s in surveys if s.is_anonymous}

    responses = (await db.execute(select(CxSurveyResponse).where(CxSurveyResponse.tenant_id == tid))).scalars().all()
    cx_resps = [r for r in responses if r.survey_id in cx_survey_ids]
    ex_resps = [r for r in responses if r.survey_id in ex_survey_ids]

    cx_nps = compute_nps([r.nps_score for r in cx_resps if r.nps_score is not None])
    ex_enps = compute_nps([r.nps_score for r in ex_resps if r.nps_score is not None])

    csat_vals = [r.csat_score for r in cx_resps if r.csat_score is not None]
    ces_vals = [r.ces_score for r in cx_resps if r.ces_score is not None]
    csat_avg = round(sum(csat_vals) / len(csat_vals), 2) if csat_vals else None
    ces_avg = round(sum(ces_vals) / len(ces_vals), 2) if ces_vals else None

    cases = (await db.execute(select(CxCase).where(CxCase.tenant_id == tid))).scalars().all()
    now = datetime.datetime.utcnow()
    open_cases = [c for c in cases if c.status != "closed"]
    closed_cases = [c for c in cases if c.status == "closed"]
    sla_breached = sum(1 for c in open_cases if c.sla_due_at and now > c.sla_due_at)
    recovery_rate = round((len(closed_cases) / len(cases)) * 100, 1) if cases else 100.0

    own_reviews = (
        await db.execute(
            select(CxReputationReview).where(
                CxReputationReview.tenant_id == tid,
                CxReputationReview.is_competitor == False,  # noqa: E712
            )
        )
    ).scalars().all()
    rep_avg = round(sum(r.rating for r in own_reviews) / len(own_reviews), 2) if own_reviews else None
    rep_unreplied = sum(1 for r in own_reviews if not r.reply_text)

    # Aggregate AI topics & sentiment across CX responses + own reviews
    topic_counts: Dict[str, int] = {}
    sentiment_counts = {"positive": 0, "neutral": 0, "negative": 0}
    for item in [*cx_resps, *own_reviews]:
        s = getattr(item, "ai_sentiment", "neutral") or "neutral"
        if s in sentiment_counts:
            sentiment_counts[s] += 1
        for t in (getattr(item, "ai_topics", None) or []):
            topic_counts[t] = topic_counts.get(t, 0) + 1

    top_topics = sorted(
        [{"topic": k, "count": v} for k, v in topic_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )[:8]

    return {
        "status": "success",
        "kpis": {
            "nps": cx_nps,
            "csat_avg": csat_avg,
            "ces_avg": ces_avg,
            "enps": ex_enps,
            "total_surveys": len(surveys),
            "total_cx_responses": len(cx_resps),
            "total_ex_responses": len(ex_resps),
            "open_cases": len(open_cases),
            "closed_cases": len(closed_cases),
            "sla_breached_cases": sla_breached,
            "closed_loop_rate_pct": recovery_rate,
            "reputation_avg_rating": rep_avg,
            "reputation_total_reviews": len(own_reviews),
            "reputation_unreplied": rep_unreplied,
        },
        "sentiment_breakdown": sentiment_counts,
        "top_topics": top_topics,
    }


# ==============================================================================
# 3. SURVEY STUDIO (NPS / CSAT / CES / EX)
# ==============================================================================
@router.get("/api/cx/surveys")
async def list_surveys(request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]
    rows = (
        await db.execute(select(CxSurvey).where(CxSurvey.tenant_id == tid).order_by(desc(CxSurvey.id)))
    ).scalars().all()
    resp_counts = dict(
        (
            await db.execute(
                select(CxSurveyResponse.survey_id, func.count(CxSurveyResponse.id))
                .where(CxSurveyResponse.tenant_id == tid)
                .group_by(CxSurveyResponse.survey_id)
            )
        ).all()
    )
    inv_counts = dict(
        (
            await db.execute(
                select(CxSurveyInvite.survey_id, func.count(CxSurveyInvite.id))
                .where(CxSurveyInvite.tenant_id == tid)
                .group_by(CxSurveyInvite.survey_id)
            )
        ).all()
    )
    out = []
    for s in rows:
        item = _serialize_survey(s)
        item["response_count"] = int(resp_counts.get(s.id, 0))
        item["invite_count"] = int(inv_counts.get(s.id, 0))
        out.append(item)
    return {"status": "success", "surveys": out}


@router.post("/api/cx/surveys/seed-templates")
async def seed_survey_templates(request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    tid = ctx["tenant_id"]
    existing_titles = {
        row[0]
        for row in (await db.execute(select(CxSurvey.title).where(CxSurvey.tenant_id == tid))).all()
    }
    created = 0
    for tpl in SURVEY_TEMPLATES:
        if tpl["title"] in existing_titles:
            continue
        db.add(CxSurvey(tenant_id=tid, **tpl))
        created += 1
    await db.commit()
    return {"status": "success", "created": created}


@router.post("/api/cx/surveys")
async def create_survey(payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    title = str(payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Anket başlığı zorunludur.")
    s = CxSurvey(
        tenant_id=ctx["tenant_id"],
        title=title,
        description=str(payload.get("description") or "").strip(),
        survey_type=str(payload.get("survey_type") or "cx_nps"),
        is_anonymous=bool(payload.get("is_anonymous", False)),
        min_anon_group_size=max(2, int(payload.get("min_anon_group_size") or 5)),
        channels=payload.get("channels") if isinstance(payload.get("channels"), list) else ["web", "whatsapp"],
        auto_trigger=str(payload.get("auto_trigger") or "manual"),
        questions=payload.get("questions") if isinstance(payload.get("questions"), list) else [],
        low_score_auto_case=bool(payload.get("low_score_auto_case", True)),
        default_case_department=str(payload.get("default_case_department") or "Müşteri İlişkileri"),
        default_sla_hours=max(1, int(payload.get("default_sla_hours") or 4)),
        thank_you_message=str(payload.get("thank_you_message") or "Değerli geri bildiriminiz için teşekkür ederiz."),
        active=bool(payload.get("active", True)),
    )
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return {"status": "success", "survey": _serialize_survey(s)}


@router.put("/api/cx/surveys/{survey_id}")
async def update_survey(survey_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    s = (
        await db.execute(select(CxSurvey).where(CxSurvey.id == survey_id, CxSurvey.tenant_id == ctx["tenant_id"]))
    ).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")
    for field in (
        "title", "description", "survey_type", "is_anonymous", "min_anon_group_size",
        "channels", "auto_trigger", "questions", "low_score_auto_case",
        "default_case_department", "default_sla_hours", "thank_you_message", "active",
    ):
        if field in payload:
            setattr(s, field, payload[field])
    await db.commit()
    await db.refresh(s)
    return {"status": "success", "survey": _serialize_survey(s)}


@router.delete("/api/cx/surveys/{survey_id}")
async def delete_survey(survey_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "delete")
    s = (
        await db.execute(select(CxSurvey).where(CxSurvey.id == survey_id, CxSurvey.tenant_id == ctx["tenant_id"]))
    ).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")
    await db.delete(s)
    await db.commit()
    return {"status": "success"}


@router.post("/api/cx/surveys/{survey_id}/send-invite")
async def send_survey_invite(survey_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    s = (
        await db.execute(select(CxSurvey).where(CxSurvey.id == survey_id, CxSurvey.tenant_id == ctx["tenant_id"]))
    ).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")

    token = generate_invite_token()
    contact = str(payload.get("recipient_contact") or "").strip()
    channel = str(payload.get("channel") or "web").strip().lower()
    inv = CxSurveyInvite(
        tenant_id=ctx["tenant_id"],
        survey_id=s.id,
        token=token,
        recipient_name=str(payload.get("recipient_name") or "").strip(),
        recipient_contact=contact,
        department=str(payload.get("department") or "").strip(),
        agent_ext=str(payload.get("agent_ext") or "").strip(),
        call_id=str(payload.get("call_id") or "").strip(),
        channel=channel,
    )
    db.add(inv)
    await db.commit()

    host = request.headers.get("X-Forwarded-Host") or request.headers.get("Host") or "app.nornia.com.tr"
    proto = request.headers.get("X-Forwarded-Proto") or request.url.scheme or "https"
    survey_url = f"{proto}://{host}/s/{token}"

    dispatched = False
    dispatch_note = "Bağlantı oluşturuldu (kopyalayıp paylaşabilirsiniz)."
    if channel == "whatsapp" and contact:
        try:
            from backend.main import settings_db
            from backend.services.whatsapp_service import send_whatsapp_message

            msg = f"Merhaba {inv.recipient_name or ''}, kısa memnuniyet anketimizi yanıtlamak için tıklayın:\n{survey_url}"
            await send_whatsapp_message(contact, msg, settings_db=settings_db)
            dispatched = True
            dispatch_note = f"WhatsApp ile {contact} numarasına gönderildi."
        except Exception as exc:
            dispatch_note = f"Bağlantı üretildi ancak WhatsApp gönderimi yapılamadı: {str(exc)[:100]}"
    elif channel == "email" and "@" in contact:
        try:
            from backend.main import settings_db
            from backend.services.email_service import send_email_message

            await send_email_message(
                to_email=contact,
                subject=s.title,
                body=f"Merhaba,\n\n{s.title} anketimizi aşağıdaki bağlantıdan yanıtlayabilirsiniz:\n{survey_url}\n\nTeşekkürler.",
                settings_db=settings_db,
            )
            dispatched = True
            dispatch_note = f"E-posta ile {contact} adresine gönderildi."
        except Exception as exc:
            dispatch_note = f"Bağlantı üretildi ancak SMTP e-posta gönderilemedi: {str(exc)[:100]}"

    return {
        "status": "success",
        "token": token,
        "survey_url": survey_url,
        "dispatched": dispatched,
        "dispatch_note": dispatch_note,
    }


@router.post("/api/cx/surveys/{survey_id}/send-ex-batch")
async def send_ex_department_batch(survey_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """Generates unique anonymous survey links for employees in a target department (or all staff)."""
    ctx = _require_cx_perm(request, "write")
    tid = ctx["tenant_id"]
    s = (await db.execute(select(CxSurvey).where(CxSurvey.id == survey_id, CxSurvey.tenant_id == tid))).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")

    target_dept = str(payload.get("department") or "").strip()
    q = select(SystemUser).where(SystemUser.tenant_id == tid)
    users = (await db.execute(q)).scalars().all()
    if target_dept:
        users = [u for u in users if str(getattr(u, "department", "") or "").strip().lower() == target_dept.lower()]

    host = request.headers.get("X-Forwarded-Host") or request.headers.get("Host") or "app.nornia.com.tr"
    proto = request.headers.get("X-Forwarded-Proto") or request.url.scheme or "https"
    created_links = []
    for u in users:
        tok = generate_invite_token()
        dept_val = str(getattr(u, "department", "") or target_dept or "Genel")
        inv = CxSurveyInvite(
            tenant_id=tid,
            survey_id=s.id,
            token=tok,
            recipient_name="" if s.is_anonymous else (u.full_name or ""),
            recipient_contact=u.email or u.extension or str(u.id),
            department=dept_val,
            channel="email",
        )
        db.add(inv)
        created_links.append({"department": dept_val, "url": f"{proto}://{host}/s/{tok}"})

    await db.commit()
    return {
        "status": "success",
        "invited_count": len(created_links),
        "sample_links": created_links[:10],
    }


@router.get("/api/cx/surveys/{survey_id}/responses")
async def list_survey_responses(survey_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]
    s = (await db.execute(select(CxSurvey).where(CxSurvey.id == survey_id, CxSurvey.tenant_id == tid))).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Anket bulunamadı.")
    rows = (
        await db.execute(
            select(CxSurveyResponse)
            .where(CxSurveyResponse.survey_id == survey_id, CxSurveyResponse.tenant_id == tid)
            .order_by(desc(CxSurveyResponse.id))
            .limit(200)
        )
    ).scalars().all()
    return {
        "status": "success",
        "is_anonymous": bool(s.is_anonymous),
        "responses": [
            {
                "id": r.id,
                "respondent_name": "Anonim Çalışan" if s.is_anonymous else (r.respondent_name or "Müşteri"),
                "department": r.department or "",
                "agent_ext": r.agent_ext or "",
                "call_id": r.call_id or "",
                "nps_score": r.nps_score,
                "csat_score": r.csat_score,
                "ces_score": r.ces_score,
                "comment_text": r.comment_text or "",
                "ai_sentiment": r.ai_sentiment,
                "ai_topics": r.ai_topics or [],
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


# ==============================================================================
# 4. CLOSED-LOOP CASE / TICKET & SLA MANAGEMENT
# ==============================================================================
@router.get("/api/cx/cases")
async def list_cases(
    request: Request,
    status_filter: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    ctx = _require_cx_perm(request, "read")
    q = select(CxCase).where(CxCase.tenant_id == ctx["tenant_id"]).order_by(desc(CxCase.id))
    if status_filter and status_filter != "all":
        q = q.where(CxCase.status == status_filter)
    rows = (await db.execute(q.limit(250))).scalars().all()
    return {"status": "success", "cases": [_serialize_case(c) for c in rows]}


@router.post("/api/cx/cases")
async def create_case(payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    title = str(payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Vaka başlığı zorunludur.")
    sla_h = max(1, int(payload.get("sla_hours") or 4))
    c = CxCase(
        case_no=generate_case_no(),
        tenant_id=ctx["tenant_id"],
        source=str(payload.get("source") or "manual"),
        source_ref_id=str(payload.get("source_ref_id") or ""),
        customer_name=str(payload.get("customer_name") or "").strip(),
        customer_phone=str(payload.get("customer_phone") or "").strip(),
        customer_email=str(payload.get("customer_email") or "").strip(),
        title=title,
        description=str(payload.get("description") or "").strip(),
        topic_tag=str(payload.get("topic_tag") or "Genel"),
        priority=str(payload.get("priority") or "normal"),
        status="open",
        assigned_department=str(payload.get("assigned_department") or "Müşteri İlişkileri"),
        assigned_user_name=str(payload.get("assigned_user_name") or ""),
        sla_hours=sla_h,
        sla_due_at=datetime.datetime.utcnow() + datetime.timedelta(hours=sla_h),
        comments=[
            {
                "author": ctx["uid"],
                "text": "Vaka kaydı oluşturuldu.",
                "ts": datetime.datetime.utcnow().isoformat(),
            }
        ],
    )
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return {"status": "success", "case": _serialize_case(c)}


@router.put("/api/cx/cases/{case_id}")
async def update_case(case_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    c = (await db.execute(select(CxCase).where(CxCase.id == case_id, CxCase.tenant_id == ctx["tenant_id"]))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Vaka bulunamadı.")
    for f in ("status", "priority", "assigned_department", "assigned_user_name", "topic_tag", "resolution_note"):
        if f in payload:
            setattr(c, f, payload[f])
    if payload.get("status") == "closed" and not c.closed_at:
        c.closed_at = datetime.datetime.utcnow()
    await db.commit()
    await db.refresh(c)
    return {"status": "success", "case": _serialize_case(c)}


@router.post("/api/cx/cases/{case_id}/comment")
async def add_case_comment(case_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    c = (await db.execute(select(CxCase).where(CxCase.id == case_id, CxCase.tenant_id == ctx["tenant_id"]))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Vaka bulunamadı.")
    txt = str(payload.get("text") or "").strip()
    if not txt:
        raise HTTPException(status_code=400, detail="Yorum metni boş olamaz.")
    timeline = list(c.comments or [])
    timeline.append(
        {
            "author": str(payload.get("author") or ctx["uid"]),
            "text": txt,
            "ts": datetime.datetime.utcnow().isoformat(),
        }
    )
    c.comments = timeline
    if payload.get("next_status"):
        c.status = str(payload["next_status"])
    await db.commit()
    await db.refresh(c)
    return {"status": "success", "case": _serialize_case(c)}


@router.post("/api/cx/cases/{case_id}/close-loop")
async def close_loop_case(case_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """Records resolution note, optionally generates a customer verification survey link, and closes/marks verification_sent."""
    ctx = _require_cx_perm(request, "write")
    tid = ctx["tenant_id"]
    c = (await db.execute(select(CxCase).where(CxCase.id == case_id, CxCase.tenant_id == tid))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Vaka bulunamadı.")

    c.resolution_note = str(payload.get("resolution_note") or c.resolution_note or "Müşteriye dönüş yapılarak sorun çözüldü.").strip()
    send_ver = bool(payload.get("send_verification", False))
    ver_url = None

    if send_ver:
        # Attach to first active non-anonymous CX survey
        survey = (
            await db.execute(
                select(CxSurvey).where(CxSurvey.tenant_id == tid, CxSurvey.is_anonymous == False, CxSurvey.active == True).limit(1)  # noqa: E712
            )
        ).scalar_one_or_none()
        if survey:
            tok = generate_invite_token()
            db.add(
                CxSurveyInvite(
                    tenant_id=tid,
                    survey_id=survey.id,
                    token=tok,
                    recipient_name=c.customer_name or "",
                    recipient_contact=c.customer_phone or c.customer_email or "",
                    channel="web",
                )
            )
            c.verification_token = tok
            c.status = "verification_sent"
            host = request.headers.get("X-Forwarded-Host") or request.headers.get("Host") or "app.nornia.com.tr"
            proto = request.headers.get("X-Forwarded-Proto") or request.url.scheme or "https"
            ver_url = f"{proto}://{host}/s/{tok}"
        else:
            c.status = "closed"
            c.closed_at = datetime.datetime.utcnow()
    else:
        c.status = "closed"
        c.closed_at = datetime.datetime.utcnow()

    timeline = list(c.comments or [])
    timeline.append(
        {
            "author": ctx["uid"],
            "text": f"Döngü kapatma işlemi: {c.resolution_note}" + (f" (Teyit linki: {ver_url})" if ver_url else ""),
            "ts": datetime.datetime.utcnow().isoformat(),
        }
    )
    c.comments = timeline
    await db.commit()
    await db.refresh(c)
    return {"status": "success", "case": _serialize_case(c), "verification_url": ver_url}


@router.delete("/api/cx/cases/{case_id}")
async def delete_case(case_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "delete")
    c = (await db.execute(select(CxCase).where(CxCase.id == case_id, CxCase.tenant_id == ctx["tenant_id"]))).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Vaka bulunamadı.")
    await db.delete(c)
    await db.commit()
    return {"status": "success"}


# ==============================================================================
# 5. PHASE 2 — EMPLOYEE EXPERIENCE (EX / ANONYMOUS eNPS)
# ==============================================================================
@router.get("/api/cx/ex/analytics")
async def get_ex_analytics(request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]
    ex_surveys = (
        await db.execute(select(CxSurvey).where(CxSurvey.tenant_id == tid, CxSurvey.is_anonymous == True))  # noqa: E712
    ).scalars().all()
    ids = [s.id for s in ex_surveys]
    min_group = max([int(s.min_anon_group_size or 5) for s in ex_surveys], default=5)
    if not ids:
        return {
            "status": "success",
            "enps": None,
            "total_responses": 0,
            "min_anon_group_size": min_group,
            "departments": [],
            "surveys": [],
        }

    resps = (
        await db.execute(select(CxSurveyResponse).where(CxSurveyResponse.tenant_id == tid, CxSurveyResponse.survey_id.in_(ids)))
    ).scalars().all()
    overall_enps = compute_nps([r.nps_score for r in resps if r.nps_score is not None])

    dept_map: Dict[str, List[CxSurveyResponse]] = {}
    for r in resps:
        d = (r.department or "Genel").strip() or "Genel"
        dept_map.setdefault(d, []).append(r)

    departments = []
    for dept, items in sorted(dept_map.items()):
        masked = len(items) < min_group
        departments.append(
            {
                "department": dept,
                "response_count": len(items),
                "masked_for_anonymity": masked,
                "enps": None if masked else compute_nps([x.nps_score for x in items if x.nps_score is not None]),
                "csat_avg": None
                if masked
                else (
                    round(
                        sum(x.csat_score for x in items if x.csat_score is not None)
                        / max(1, sum(1 for x in items if x.csat_score is not None)),
                        2,
                    )
                    if any(x.csat_score is not None for x in items)
                    else None
                ),
            }
        )

    return {
        "status": "success",
        "enps": overall_enps,
        "total_responses": len(resps),
        "min_anon_group_size": min_group,
        "departments": departments,
        "surveys": [_serialize_survey(s) for s in ex_surveys],
    }


# ==============================================================================
# 6. PHASE 3 — BRAND REPUTATION HUB & COMPETITIVE INTELLIGENCE
# ==============================================================================
@router.get("/api/cx/reputation/sources")
async def list_reputation_sources(request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]
    rows = (
        await db.execute(select(CxReputationSource).where(CxReputationSource.tenant_id == tid).order_by(desc(CxReputationSource.id)))
    ).scalars().all()
    host = request.headers.get("X-Forwarded-Host") or request.headers.get("Host") or "app.nornia.com.tr"
    proto = request.headers.get("X-Forwarded-Proto") or request.url.scheme or "https"
    return {
        "status": "success",
        "sources": [
            {
                "id": s.id,
                "name": s.name,
                "platform": s.platform,
                "brand_name": s.brand_name or "",
                "is_competitor": bool(s.is_competitor),
                "external_id": s.external_id or "",
                "active": bool(s.active),
                "webhook_url": f"{proto}://{host}/api/public/cx/reputation-webhook/{s.id}",
                "webhook_secret": s.webhook_secret or "",
                "last_sync_at": s.last_sync_at.isoformat() if s.last_sync_at else None,
            }
            for s in rows
        ],
    }


@router.post("/api/cx/reputation/sources")
async def create_reputation_source(payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    name = str(payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Kaynak adı zorunludur.")
    raw_token = str(payload.get("api_token") or "").strip()
    masked = ("****" + raw_token[-4:]) if len(raw_token) >= 6 else ("****" if raw_token else "")
    s = CxReputationSource(
        tenant_id=ctx["tenant_id"],
        name=name,
        platform=str(payload.get("platform") or "google_business"),
        brand_name=str(payload.get("brand_name") or name).strip(),
        is_competitor=bool(payload.get("is_competitor", False)),
        external_id=str(payload.get("external_id") or "").strip(),
        api_token_masked=masked,
        webhook_secret=secrets.token_hex(16),
        active=True,
    )
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return {"status": "success", "id": s.id, "webhook_secret": s.webhook_secret}


@router.delete("/api/cx/reputation/sources/{source_id}")
async def delete_reputation_source(source_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "delete")
    s = (
        await db.execute(select(CxReputationSource).where(CxReputationSource.id == source_id, CxReputationSource.tenant_id == ctx["tenant_id"]))
    ).scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Kaynak bulunamadı.")
    await db.delete(s)
    await db.commit()
    return {"status": "success"}


@router.post("/api/public/cx/reputation-webhook/{source_id}")
async def ingest_reputation_webhook(source_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """Universal webhook endpoint for external review connectors (Google, Meta, Apify, SerpApi, Zapier, Make)."""
    src = (await db.execute(select(CxReputationSource).where(CxReputationSource.id == source_id))).scalar_one_or_none()
    if not src or not src.active:
        raise HTTPException(status_code=404, detail="İtibar kaynağı bulunamadı veya pasif.")
    supplied_secret = request.headers.get("X-CX-Secret") or request.query_params.get("secret") or ""
    if src.webhook_secret and supplied_secret != src.webhook_secret:
        raise HTTPException(status_code=401, detail="Geçersiz webhook anahtarı (X-CX-Secret).")

    items = payload.get("reviews") if isinstance(payload.get("reviews"), list) else [payload]
    inserted = 0
    for it in items:
        if not isinstance(it, dict):
            continue
        rating = max(1, min(5, int(it.get("rating") or 5)))
        rtext = str(it.get("review_text") or it.get("text") or it.get("comment") or "").strip()
        author = str(it.get("author_name") or it.get("author") or "Anonim").strip()
        ai = analyze_feedback_text(rtext, rating=rating)
        suggested = generate_review_reply_suggestion(author, rating, rtext, ai["topics"], src.brand_name or "Ekibimiz")
        rev = CxReputationReview(
            tenant_id=src.tenant_id,
            source_id=src.id,
            platform=src.platform,
            brand_name=src.brand_name or src.name,
            is_competitor=bool(src.is_competitor),
            external_review_id=str(it.get("external_id") or ""),
            author_name=author,
            rating=rating,
            review_text=rtext,
            ai_sentiment=ai["sentiment"],
            ai_topics=ai["topics"],
            ai_attributes=ai["attributes"],
            ai_suggested_reply=suggested,
        )
        db.add(rev)
        inserted += 1
    src.last_sync_at = datetime.datetime.utcnow()
    await db.commit()
    return {"status": "success", "ingested": inserted}


@router.get("/api/cx/reputation/reviews")
async def list_reputation_reviews(
    request: Request,
    is_competitor: Optional[bool] = Query(default=None),
    platform: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    ctx = _require_cx_perm(request, "read")
    q = select(CxReputationReview).where(CxReputationReview.tenant_id == ctx["tenant_id"]).order_by(desc(CxReputationReview.id))
    if is_competitor is not None:
        q = q.where(CxReputationReview.is_competitor == is_competitor)
    if platform and platform != "all":
        q = q.where(CxReputationReview.platform == platform)
    rows = (await db.execute(q.limit(200))).scalars().all()
    return {"status": "success", "reviews": [_serialize_review(r) for r in rows]}


@router.post("/api/cx/reputation/reviews/import")
async def import_reputation_reviews(payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    """Imports manual or batch JSON/CSV reviews for own brand or competitors and runs AI attribute scoring."""
    ctx = _require_cx_perm(request, "write")
    tid = ctx["tenant_id"]
    items = payload.get("reviews") if isinstance(payload.get("reviews"), list) else [payload]
    created = []
    for it in items:
        if not isinstance(it, dict):
            continue
        rtext = str(it.get("review_text") or "").strip()
        if not rtext:
            continue
        rating = max(1, min(5, int(it.get("rating") or 5)))
        brand = str(it.get("brand_name") or ("Rakip Marka" if it.get("is_competitor") else "Markamız")).strip()
        author = str(it.get("author_name") or "Müşteri").strip()
        ai = analyze_feedback_text(rtext, rating=rating)
        suggested = generate_review_reply_suggestion(author, rating, rtext, ai["topics"], brand)
        rev = CxReputationReview(
            tenant_id=tid,
            source_id=it.get("source_id"),
            platform=str(it.get("platform") or "google_business"),
            brand_name=brand,
            is_competitor=bool(it.get("is_competitor", False)),
            author_name=author,
            rating=rating,
            review_text=rtext,
            ai_sentiment=ai["sentiment"],
            ai_topics=ai["topics"],
            ai_attributes=ai["attributes"],
            ai_suggested_reply=suggested,
        )
        db.add(rev)
        await db.flush()
        created.append(_serialize_review(rev))
    await db.commit()
    return {"status": "success", "imported": len(created), "reviews": created}


@router.post("/api/cx/reputation/reviews/{review_id}/reply")
async def reply_to_review(review_id: int, payload: Dict[str, Any], request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    rev = (
        await db.execute(select(CxReputationReview).where(CxReputationReview.id == review_id, CxReputationReview.tenant_id == ctx["tenant_id"]))
    ).scalar_one_or_none()
    if not rev:
        raise HTTPException(status_code=404, detail="Yorum bulunamadı.")
    reply_text = str(payload.get("reply_text") or rev.ai_suggested_reply or "").strip()
    if not reply_text:
        raise HTTPException(status_code=400, detail="Yanıt metni boş olamaz.")
    rev.reply_text = reply_text
    rev.replied_at = datetime.datetime.utcnow()
    rev.replied_by = ctx["uid"]
    await db.commit()
    await db.refresh(rev)
    return {"status": "success", "review": _serialize_review(rev)}


@router.post("/api/cx/reputation/reviews/{review_id}/create-case")
async def create_case_from_review(review_id: int, request: Request, db: AsyncSession = Depends(get_db)):
    ctx = _require_cx_perm(request, "write")
    tid = ctx["tenant_id"]
    rev = (await db.execute(select(CxReputationReview).where(CxReputationReview.id == review_id, CxReputationReview.tenant_id == tid))).scalar_one_or_none()
    if not rev:
        raise HTTPException(status_code=404, detail="Yorum bulunamadı.")
    dept = map_topic_to_department(rev.ai_topics or [])
    c = CxCase(
        case_no=generate_case_no(),
        tenant_id=tid,
        source="reputation_review",
        source_ref_id=str(rev.id),
        customer_name=rev.author_name or "Yorum Sahibi",
        title=f"İtibar Yorumu ({rev.rating}★ • {rev.platform}) — {rev.author_name}",
        description=rev.review_text or "",
        topic_tag=(rev.ai_topics or ["Genel"])[0],
        priority="critical" if rev.rating <= 2 else "high",
        status="open",
        assigned_department=dept,
        sla_hours=4,
        sla_due_at=datetime.datetime.utcnow() + datetime.timedelta(hours=4),
        comments=[
            {
                "author": ctx["uid"],
                "text": f"İtibar Merkezi #{rev.id} yorumundan kapalı döngü vaka oluşturuldu.",
                "ts": datetime.datetime.utcnow().isoformat(),
            }
        ],
    )
    db.add(c)
    await db.flush()
    rev.linked_case_id = c.id
    await db.commit()
    await db.refresh(c)
    return {"status": "success", "case": _serialize_case(c)}


@router.get("/api/cx/competitive/dashboard")
async def get_competitive_dashboard(request: Request, db: AsyncSession = Depends(get_db)):
    """Attribute-by-attribute brand vs. competitors intelligence matrix."""
    ctx = _require_cx_perm(request, "read")
    tid = ctx["tenant_id"]
    rows = (await db.execute(select(CxReputationReview).where(CxReputationReview.tenant_id == tid))).scalars().all()

    brands: Dict[str, Dict[str, Any]] = {}
    all_attrs = set()
    for r in rows:
        bname = (r.brand_name or ("Rakip" if r.is_competitor else "Markamız")).strip()
        b = brands.setdefault(
            bname,
            {
                "brand_name": bname,
                "is_competitor": bool(r.is_competitor),
                "review_count": 0,
                "rating_sum": 0,
                "positive": 0,
                "negative": 0,
                "attr_sums": {},
                "attr_counts": {},
            },
        )
        b["review_count"] += 1
        b["rating_sum"] += int(r.rating or 5)
        if r.ai_sentiment == "positive":
            b["positive"] += 1
        elif r.ai_sentiment == "negative":
            b["negative"] += 1
        for k, v in (r.ai_attributes or {}).items():
            all_attrs.add(k)
            b["attr_sums"][k] = b["attr_sums"].get(k, 0) + float(v)
            b["attr_counts"][k] = b["attr_counts"].get(k, 0) + 1

    comparison = []
    for b in brands.values():
        attrs_avg = {
            k: round(b["attr_sums"][k] / b["attr_counts"][k], 1)
            for k in b["attr_sums"]
            if b["attr_counts"].get(k)
        }
        weakest = sorted(attrs_avg.items(), key=lambda kv: kv[1])[:2]
        comparison.append(
            {
                "brand_name": b["brand_name"],
                "is_competitor": b["is_competitor"],
                "review_count": b["review_count"],
                "avg_rating": round(b["rating_sum"] / max(1, b["review_count"]), 2),
                "positive_pct": round((b["positive"] / max(1, b["review_count"])) * 100, 1),
                "negative_pct": round((b["negative"] / max(1, b["review_count"])) * 100, 1),
                "attributes": attrs_avg,
                "weakest_points": [{"attribute": k, "score": v} for k, v in weakest],
            }
        )

    comparison.sort(key=lambda x: (x["is_competitor"], -x["avg_rating"]))
    return {
        "status": "success",
        "attributes": sorted(all_attrs),
        "brands": comparison,
    }
