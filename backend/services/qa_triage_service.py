"""
Nornia Enterprise 3-Tier Smart QA Funnel, Anomaly Radar & High-Throughput Worker Engine.

Covers all 3 phases:
- Phase 1: Tier 1 Zero-Cost Fast Risk Scanner -> Tier 2 Single-Pass Unified AI QA & Root Cause
           -> Tier 3 Supervisor Exception Inbox (QATriageCase) + Agent Self-Coaching (QACoachingNote).
- Phase 2: Live Topic Spike Detection, Agent Outlier Radar & Shift/Daily Executive Digest.
- Phase 3: Redis Streams (with seamless asyncio multi-worker fallback) + Sliding-Window LLM Rate Limiter
           designed for 1M+ calls/day enterprise deployments.
"""

from __future__ import annotations

import asyncio
import datetime
import json
import math
import random
import re
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional, Tuple

from sqlalchemy import desc, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.config import AsyncSessionLocal, engine
from backend.database.models import (
    Call,
    PBXQueue,
    QACoachingNote,
    QAQuestion,
    QATriageCase,
    SystemSetting,
    SystemUser,
    Transcript,
)
from backend.services.redis_state import _get_redis, is_redis_active


# ---------------------------------------------------------------------------
# Default Per-Tenant Funnel Configuration
# ---------------------------------------------------------------------------

DEFAULT_QA_TRIAGE_CONFIG: Dict[str, Any] = {
    "enabled": True,
    "tier1_fast_filter_enabled": True,
    "unified_single_pass_llm": True,
    "tier2_ai_threshold": 35,
    "tier3_triage_threshold": 65,
    "tier3_qa_threshold": 65,
    "critical_alert_threshold": 88,
    "calibration_sample_rate_pct": 2.0,
    "auto_coach_medium_enabled": True,
    "short_call_avoidance_sec": 15,
    "long_call_threshold_sec": 1200,
    "repeat_caller_window_hours": 48,
    "repeat_caller_min_count": 3,
    "critical_keywords": [
        "cimer",
        "btk",
        "bddk",
        "tüketici hakem",
        "avukat",
        "dava",
        "savcılık",
        "dolandırıcı",
        "dolandırıcılık",
        "şikayet edeceğim",
        "iptal etmek istiyorum",
        "aboneliğimi iptal",
        "rezalet",
        "terbiyesiz",
        "sahtekar",
        "kvkk",
    ],
    "warning_keywords": [
        "memnun değilim",
        "çözülmedi",
        "kaç kere aradım",
        "yine aynı",
        "bekletiyorsunuz",
        "fatura hatası",
        "fazla çekilmiş",
        "mağdur",
        "kapatacağım",
        "sms gelmiyor",
        "3d secure",
        "çalışmıyor",
    ],
    "required_opening_phrases": [],
    "spike_window_minutes": 60,
    "spike_multiplier_threshold": 2.5,
    "spike_min_volume": 3,
    "worker_concurrency": 4,
    "llm_rate_limit_per_min": 120,
    "batch_size": 20,
    "estimated_llm_cost_per_call_usd": 0.0018,
}

# Deterministic fast root-cause taxonomy (zero LLM cost for 100% of calls)
_ROOT_CAUSE_RULES: List[Tuple[str, List[str]]] = [
    ("KVKK / Mevzuat & Yasal Risk", ["cimer", "btk", "bddk", "kvkk", "avukat", "savcılık", "dava", "tüketici hakem", "kişisel veri"]),
    ("Abonelik İptal / Kayıp Riski", ["iptal", "kapatacağım", "fesih", "ayrılmak", "taahhüt boz", "başka operatör", "rakip"]),
    ("Fatura / Ücret İtirazı", ["fatura", "fazla çek", "iade", "ücret", "borç", "tahsilat", "ödedim", "dekont", "kartımdan"]),
    ("3D Secure / SMS / Giriş Sorunu", ["3d secure", "sms gelmiyor", "şifre gelmiyor", "doğrulama kodu", "giriş yapamıyorum", "bloke", "otp"]),
    ("Kargo / Teslimat Gecikmesi", ["kargo", "teslimat", "gelmedi", "kurye", "sipariş", "gecikti", "hasarlı"]),
    ("Teknik Arıza / Kesinti", ["çalışmıyor", "bağlanmıyor", "internet yok", "kesildi", "hata veriyor", "arıza", "sistem açılmıyor", "donuyor"]),
    ("Temsilci İletişim / Hizmet Kalitesi", ["terbiyesiz", "kaba", "yüzüme kapattı", "dinlemiyorsunuz", "yardımcı olmuyorsunuz", "bekletiyorsunuz", "rezalet"]),
    ("Tekrar Eden Çözümsüz Talep", ["kaç kere aradım", "yine aynı", "çözülmedi", "daha önce de aradım", "kimse dönmedi", "geri aramadınız"]),
]

_PAN_REGEX = re.compile(r"\b(?:\d[ -]*?){15,16}\b")


def _tenant_key(tenant_id: Optional[str]) -> str:
    tid = (tenant_id or "").strip()
    if not tid or tid in ("default", "tenant-default", "all", "*"):
        return "tenant-default"
    return tid


def _apply_tenant_filter(stmt, model_cls, tenant_id: Optional[str]):
    tid = (tenant_id or "").strip()
    if not tid or tid in ("all", "*"):
        return stmt
    if tid in ("default", "tenant-default"):
        return stmt.where(
            or_(
                model_cls.tenant_id == "tenant-default",
                model_cls.tenant_id == "default",
                model_cls.tenant_id.is_(None),
            )
        )
    return stmt.where(model_cls.tenant_id == tid)


def _extract_member_tokens(members_raw: Any) -> List[str]:
    tokens: List[str] = []
    if not isinstance(members_raw, list):
        return tokens
    for item in members_raw:
        if isinstance(item, dict):
            for k in ("extension", "ext", "user_id", "id", "name", "full_name"):
                v = str(item.get(k) or "").strip()
                if v:
                    tokens.append(v)
        elif item is not None:
            v = str(item).strip()
            if v:
                tokens.append(v)
    return tokens


async def resolve_supervisor_scope(
    db: AsyncSession,
    tenant_id: Optional[str],
    user_id: Optional[str],
    user_role: Optional[str],
    user_ext: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Resolves Nornia's existing per-user supervisor scope (`SystemUser.managed_queues`,
    `SystemUser.managed_users`, and `PBXQueue.supervisors`).
    - Admin / superadmin or unscoped supervisors -> `is_scoped = False` (full tenant view).
    - Scoped supervisors -> returns allowed queue names/extensions and allowed agent
      extensions/names so QA Triage Inbox, Radar, Telemetry and Bell Alerts strictly match.
    """
    role_low = str(user_role or "").strip().lower()
    uid_str = str(user_id or "").strip()
    ext_str = str(user_ext or "").strip()

    if role_low in ("admin", "superadmin") or uid_str.lower() == "admin":
        return {"is_scoped": False}

    eff_tenant = _tenant_key(tenant_id)

    # 1. Load tenant users & queues
    res_u = await db.execute(_apply_tenant_filter(select(SystemUser), SystemUser, eff_tenant))
    all_users = list(res_u.scalars().all())
    res_q = await db.execute(_apply_tenant_filter(select(PBXQueue), PBXQueue, eff_tenant))
    all_queues = list(res_q.scalars().all())

    cur_user = None
    for u in all_users:
        if (uid_str and str(u.id) == uid_str) or (ext_str and str(u.extension or "") == ext_str):
            cur_user = u
            break

    # If user is admin in DB, treat as unscoped
    if cur_user and str(cur_user.role or "").strip().lower() in ("admin", "superadmin"):
        return {"is_scoped": False}

    cur_uid = str(cur_user.id) if cur_user else uid_str
    cur_ext = str(cur_user.extension or "") if cur_user else ext_str

    raw_m_users = (
        [str(x).strip() for x in (cur_user.managed_users or []) if str(x).strip()]
        if cur_user and isinstance(cur_user.managed_users, list)
        else []
    )
    raw_m_queues = (
        [str(x).strip() for x in (cur_user.managed_queues or []) if str(x).strip()]
        if cur_user and isinstance(cur_user.managed_queues, list)
        else []
    )

    # Also include any queue where this user is explicitly listed in PBXQueue.supervisors
    matched_queues: List[PBXQueue] = []
    for q in all_queues:
        q_id_s = str(q.id)
        q_ext_s = str(q.extension or "").strip()
        q_name_s = str(q.name or "").strip()
        in_user_managed = bool(
            raw_m_queues
            and (q_id_s in raw_m_queues or (q_ext_s and q_ext_s in raw_m_queues) or (q_name_s and q_name_s in raw_m_queues))
        )
        sup_list = [str(s).strip() for s in (q.supervisors or []) if str(s).strip()] if isinstance(q.supervisors, list) else []
        in_queue_sups = bool(
            (cur_uid and cur_uid in sup_list) or (cur_ext and cur_ext in sup_list)
        )
        if in_user_managed or in_queue_sups:
            matched_queues.append(q)

    # If neither managed_users nor managed_queues nor queue supervisors are configured -> unscoped
    if not raw_m_users and not raw_m_queues and not matched_queues:
        return {"is_scoped": False}

    allowed_queue_names = set()
    allowed_queue_exts = set()
    allowed_agent_exts = set()
    allowed_agent_names = set()

    # Expand matched queues -> queue identifiers + all queue member agents
    member_tokens = set()
    for q in matched_queues:
        if q.name:
            allowed_queue_names.add(str(q.name).strip().lower())
        if q.extension:
            allowed_queue_exts.add(str(q.extension).strip())
        for tok in _extract_member_tokens(q.queueMembers):
            member_tokens.add(tok)

    # Also keep raw_m_queues strings in case a queue name was stored directly
    for mq in raw_m_queues:
        allowed_queue_names.add(mq.lower())
        if mq.isdigit():
            allowed_queue_exts.add(mq)

    # Expand managed_users + queue members -> extensions & full names
    target_user_tokens = set(raw_m_users) | member_tokens
    for tok in target_user_tokens:
        if tok.isdigit():
            allowed_agent_exts.add(tok)
        else:
            allowed_agent_names.add(tok.lower())

    for u in all_users:
        u_id_s = str(u.id)
        u_ext_s = str(u.extension or "").strip()
        u_name_s = str(u.full_name or "").strip()
        if (
            u_id_s in target_user_tokens
            or (u_ext_s and u_ext_s in target_user_tokens)
            or (u_name_s and u_name_s.lower() in allowed_agent_names)
        ):
            if u_ext_s:
                allowed_agent_exts.add(u_ext_s)
            if u_name_s:
                allowed_agent_names.add(u_name_s.lower())

    return {
        "is_scoped": True,
        "allowed_queue_names": allowed_queue_names,
        "allowed_queue_exts": allowed_queue_exts,
        "allowed_agent_exts": allowed_agent_exts,
        "allowed_agent_names": allowed_agent_names,
    }


def case_matches_supervisor_scope(case_obj: QATriageCase, scope: Optional[Dict[str, Any]]) -> bool:
    if not scope or not scope.get("is_scoped"):
        return True

    q_name = str(case_obj.queue_name or "").strip().lower()
    callee = str(case_obj.callee_number or "").strip()
    ag_ext = str(case_obj.agent_ext or "").strip()
    ag_name = str(case_obj.agent_name or "").strip().lower()

    if q_name and q_name in (scope.get("allowed_queue_names") or set()):
        return True
    if callee and callee in (scope.get("allowed_queue_exts") or set()):
        return True
    if ag_ext and ag_ext in (scope.get("allowed_agent_exts") or set()):
        return True
    if ag_name:
        for allowed_n in (scope.get("allowed_agent_names") or set()):
            if allowed_n and (ag_name == allowed_n or allowed_n in ag_name or ag_name in allowed_n):
                return True
        # Also match extension embedded in agent_name e.g. "Ali Yılmaz (1001)"
        for allowed_e in (scope.get("allowed_agent_exts") or set()):
            if allowed_e and re.search(rf"\b{re.escape(allowed_e)}\b", ag_name):
                return True
    return False


# ---------------------------------------------------------------------------
# Table Bootstrap (Safe for Legacy Deployments)
# ---------------------------------------------------------------------------

async def ensure_qa_triage_tables() -> None:
    """Ensures qa_triage_cases and qa_coaching_notes exist with indexes."""
    ddls = [
        """
        CREATE TABLE IF NOT EXISTS qa_triage_cases (
            id SERIAL PRIMARY KEY,
            tenant_id VARCHAR DEFAULT 'tenant-default',
            call_id VARCHAR NOT NULL,
            caller_number VARCHAR DEFAULT '',
            callee_number VARCHAR DEFAULT '',
            agent_name VARCHAR DEFAULT '',
            agent_ext VARCHAR DEFAULT '',
            queue_name VARCHAR DEFAULT '',
            call_duration INTEGER DEFAULT 0,
            funnel_tier VARCHAR DEFAULT 'tier1_clean',
            tier1_score INTEGER DEFAULT 0,
            final_risk_score INTEGER DEFAULT 0,
            qa_score INTEGER,
            churn_risk INTEGER DEFAULT 0,
            compliance_breach BOOLEAN DEFAULT FALSE,
            compliance_reason VARCHAR DEFAULT '',
            root_cause_tag VARCHAR DEFAULT '',
            severity VARCHAR DEFAULT 'low',
            status VARCHAR DEFAULT 'auto_clean',
            risk_flags JSON,
            evidence_quote TEXT DEFAULT '',
            evidence_offset_sec INTEGER DEFAULT 0,
            ai_summary TEXT DEFAULT '',
            ai_coaching TEXT DEFAULT '',
            qa_breakdown JSON,
            assigned_supervisor VARCHAR DEFAULT '',
            reviewed_by VARCHAR DEFAULT '',
            reviewed_at TIMESTAMP,
            resolution_note TEXT DEFAULT '',
            callback_id VARCHAR DEFAULT '',
            coaching_sent BOOLEAN DEFAULT FALSE,
            call_started_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        "CREATE INDEX IF NOT EXISTS ix_qa_triage_cases_tenant_status ON qa_triage_cases (tenant_id, status)",
        "CREATE INDEX IF NOT EXISTS ix_qa_triage_cases_call_id ON qa_triage_cases (call_id)",
        "CREATE INDEX IF NOT EXISTS ix_qa_triage_cases_risk ON qa_triage_cases (tenant_id, final_risk_score DESC)",
        "CREATE INDEX IF NOT EXISTS ix_qa_triage_cases_root_cause ON qa_triage_cases (tenant_id, root_cause_tag)",
        "CREATE INDEX IF NOT EXISTS ix_qa_triage_cases_started ON qa_triage_cases (tenant_id, call_started_at DESC)",
        """
        CREATE TABLE IF NOT EXISTS qa_coaching_notes (
            id SERIAL PRIMARY KEY,
            tenant_id VARCHAR DEFAULT 'tenant-default',
            triage_case_id INTEGER,
            call_id VARCHAR DEFAULT '',
            agent_name VARCHAR DEFAULT '',
            agent_ext VARCHAR DEFAULT '',
            supervisor_name VARCHAR DEFAULT 'AI Koçluk Asistanı',
            source VARCHAR DEFAULT 'supervisor',
            category VARCHAR DEFAULT 'quality',
            message TEXT DEFAULT '',
            is_read BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """,
        "CREATE INDEX IF NOT EXISTS ix_qa_coaching_notes_agent ON qa_coaching_notes (tenant_id, agent_ext, is_read)",
    ]
    try:
        async with engine.begin() as conn:
            for ddl in ddls:
                await conn.execute(text(ddl))
    except Exception as e:
        print(f"[QATriage] Table ensure warning: {e}")


# ---------------------------------------------------------------------------
# Per-Tenant Config Persistence
# ---------------------------------------------------------------------------

async def get_qa_triage_config(db: AsyncSession, tenant_id: Optional[str]) -> Dict[str, Any]:
    key = f"qa_triage_config::{_tenant_key(tenant_id)}"
    cfg = dict(DEFAULT_QA_TRIAGE_CONFIG)
    try:
        res = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
        row = res.scalar_one_or_none()
        if row and row.value is not None:
            stored = row.value if isinstance(row.value, dict) else json.loads(row.value)
            if isinstance(stored, dict):
                cfg.update(stored)
    except Exception:
        pass
    return cfg


async def save_qa_triage_config(db: AsyncSession, tenant_id: Optional[str], updates: Dict[str, Any]) -> Dict[str, Any]:
    key = f"qa_triage_config::{_tenant_key(tenant_id)}"
    current = await get_qa_triage_config(db, tenant_id)
    for k, v in (updates or {}).items():
        if k in DEFAULT_QA_TRIAGE_CONFIG:
            current[k] = v
    # Clamp numeric ranges safely
    current["tier2_ai_threshold"] = max(0, min(100, int(current.get("tier2_ai_threshold", 35))))
    current["tier3_triage_threshold"] = max(10, min(100, int(current.get("tier3_triage_threshold", 65))))
    current["tier3_qa_threshold"] = max(0, min(100, int(current.get("tier3_qa_threshold", 65))))
    current["critical_alert_threshold"] = max(50, min(100, int(current.get("critical_alert_threshold", 88))))
    current["calibration_sample_rate_pct"] = max(0.0, min(100.0, float(current.get("calibration_sample_rate_pct", 2.0))))
    current["short_call_avoidance_sec"] = max(3, min(120, int(current.get("short_call_avoidance_sec", 15))))
    current["long_call_threshold_sec"] = max(180, min(7200, int(current.get("long_call_threshold_sec", 1200))))
    current["repeat_caller_window_hours"] = max(1, min(336, int(current.get("repeat_caller_window_hours", 48))))
    current["repeat_caller_min_count"] = max(2, min(20, int(current.get("repeat_caller_min_count", 3))))
    current["spike_window_minutes"] = max(10, min(360, int(current.get("spike_window_minutes", 60))))
    current["spike_multiplier_threshold"] = max(1.3, min(20.0, float(current.get("spike_multiplier_threshold", 2.5))))
    current["spike_min_volume"] = max(2, min(1000, int(current.get("spike_min_volume", 3))))
    current["worker_concurrency"] = max(1, min(32, int(current.get("worker_concurrency", 4))))
    current["llm_rate_limit_per_min"] = max(10, min(10000, int(current.get("llm_rate_limit_per_min", 120))))
    current["batch_size"] = max(5, min(200, int(current.get("batch_size", 20))))

    res = await db.execute(select(SystemSetting).where(SystemSetting.key == key))
    row = res.scalar_one_or_none()
    if row:
        row.value = current
    else:
        db.add(SystemSetting(key=key, value=current))
    await db.commit()
    return current


# ---------------------------------------------------------------------------
# Phase 1 — Tier 1 Zero-Cost Fast Risk Scanner
# ---------------------------------------------------------------------------

def _classify_fast_root_cause(full_text_lower: str, flags: List[Dict[str, Any]]) -> str:
    best_tag = ""
    best_hits = 0
    for tag, kws in _ROOT_CAUSE_RULES:
        hits = sum(1 for kw in kws if kw in full_text_lower)
        if hits > best_hits:
            best_hits = hits
            best_tag = tag
    if best_tag:
        return best_tag
    codes = {f.get("code") for f in flags}
    if "kvkk_card_leak" in codes or "compliance_missing_phrase" in codes:
        return "KVKK / Mevzuat & Yasal Risk"
    if "short_call_avoidance" in codes:
        return "Kısa Kapatma / Kapat-Kaç Şüphesi"
    if "acoustic_shout" in codes:
        return "Yüksek Ses / Müşteri Gerilimi"
    if "repeat_caller" in codes:
        return "Tekrar Eden Çözümsüz Talep"
    if "long_call_anomaly" in codes:
        return "Aşırı Uzamış Görüşme"
    if "negative_sentiment" in codes:
        return "Genel Müşteri Şikayeti"
    return "Standart Bilgi / Destek"


def _estimate_turn_offset_sec(call_start: Optional[datetime.datetime], turn_ts: Optional[datetime.datetime], idx: int, total_turns: int, call_dur: int) -> int:
    if call_start and turn_ts:
        try:
            delta = int((turn_ts.replace(tzinfo=None) - call_start.replace(tzinfo=None)).total_seconds())
            if 0 <= delta <= max(call_dur + 30, 3600):
                return delta
        except Exception:
            pass
    if total_turns > 0 and call_dur > 0:
        return max(0, int((idx / max(1, total_turns)) * call_dur))
    return idx * 8


def evaluate_tier1_signals(
    call: Call,
    turns: List[Transcript],
    cfg: Dict[str, Any],
    repeat_count: int = 1,
) -> Dict[str, Any]:
    """
    Deterministic, zero-LLM-cost risk evaluation executed on 100% of calls (< 1ms).
    Returns tier1_score (0..100), risk_flags, evidence_quote, evidence_offset_sec,
    compliance_breach, compliance_reason, and fast root_cause_tag.
    """
    score = 0
    flags: List[Dict[str, Any]] = []
    compliance_breach = False
    compliance_reason = ""
    evidence_quote = ""
    evidence_offset_sec = 0

    # Compute duration safely
    dur = int(getattr(call, "talk_duration", None) or 0)
    if dur <= 0 and call.answered_at and call.end_time:
        try:
            dur = max(0, int((call.end_time - call.answered_at).total_seconds()))
        except Exception:
            dur = 0
    if dur <= 0 and call.start_time and call.end_time:
        try:
            dur = max(0, int((call.end_time - call.start_time).total_seconds()))
        except Exception:
            dur = 0

    # 1. Acoustic Shout / Stress Signal
    ac = call.acoustic_metrics if isinstance(call.acoustic_metrics, dict) else {}
    if ac.get("shout_detected"):
        stress = int(ac.get("stress_score") or 75)
        w = 45 if stress >= 75 else 35
        ts_list = ac.get("timestamps") or []
        first_ts = int(ts_list[0]) if ts_list and isinstance(ts_list[0], (int, float)) else 0
        score += w
        flags.append({
            "code": "acoustic_shout",
            "label": f"Müşteri Bağırma / Ses Yükseltme ({ac.get('shout_count', 1)}x, +{ac.get('max_delta_db', 0)} dB)",
            "weight": w,
            "offset_sec": first_ts,
        })
        if first_ts > 0:
            evidence_offset_sec = first_ts

    # 2. Transcript Scanning (Keywords, PAN/KVKK leak, Required Opening Phrases)
    crit_kws = [str(k).strip().lower() for k in (cfg.get("critical_keywords") or []) if str(k).strip()]
    warn_kws = [str(k).strip().lower() for k in (cfg.get("warning_keywords") or []) if str(k).strip()]
    req_phrases = [str(p).strip().lower() for p in (cfg.get("required_opening_phrases") or []) if str(p).strip()]

    matched_crit: List[str] = []
    matched_warn: List[str] = []
    agent_texts: List[str] = []
    all_texts: List[str] = []

    total_turns = len(turns)
    for idx, t in enumerate(turns):
        raw_txt = (t.text or "").strip()
        if not raw_txt:
            continue
        low = raw_txt.lower()
        all_texts.append(low)
        spk = str(t.speaker or "").lower()
        if spk in ("human", "agent", "ai"):
            agent_texts.append(low)

        t_off = _estimate_turn_offset_sec(call.start_time, t.timestamp, idx, total_turns, dur)

        # PAN / Credit Card KVKK Leak Detection
        if _PAN_REGEX.search(raw_txt):
            digits_only = re.sub(r"\D", "", _PAN_REGEX.search(raw_txt).group(0))
            if 15 <= len(digits_only) <= 16:
                compliance_breach = True
                compliance_reason = "Transkriptte 16 haneli kart numarası paylaşımı / KVKK-PCI riski tespit edildi."
                score += 55
                flags.append({
                    "code": "kvkk_card_leak",
                    "label": "KVKK / PCI Kart Numarası Paylaşım Riski",
                    "weight": 55,
                    "offset_sec": t_off,
                })
                if not evidence_quote:
                    evidence_quote = _PAN_REGEX.sub("****-****-****-****", raw_txt)[:240]
                    evidence_offset_sec = t_off

        for kw in crit_kws:
            if kw in low and kw not in matched_crit:
                matched_crit.append(kw)
                if not evidence_quote:
                    evidence_quote = raw_txt[:240]
                    evidence_offset_sec = t_off

        for kw in warn_kws:
            if kw in low and kw not in matched_warn:
                matched_warn.append(kw)
                if not evidence_quote:
                    evidence_quote = raw_txt[:240]
                    evidence_offset_sec = t_off

    # Also check summary & agent_notes if transcript is sparse
    extra_text = f"{call.summary or ''} {call.agent_notes or ''} {call.agent_topic or ''}".strip()
    extra_low = extra_text.lower()
    if extra_low:
        all_texts.append(extra_low)
        for kw in crit_kws:
            if kw in extra_low and kw not in matched_crit:
                matched_crit.append(kw)
                if not evidence_quote:
                    evidence_quote = extra_text[:240]
        for kw in warn_kws:
            if kw in extra_low and kw not in matched_warn:
                matched_warn.append(kw)
                if not evidence_quote:
                    evidence_quote = extra_text[:240]

    if matched_crit:
        w_crit = min(65, 40 + (len(matched_crit) - 1) * 15)
        score += w_crit
        flags.append({
            "code": "critical_keyword",
            "label": f"Kritik İfade: {', '.join(matched_crit[:4])}",
            "weight": w_crit,
            "offset_sec": evidence_offset_sec,
        })
        if any(k in ("cimer", "btk", "bddk", "kvkk", "avukat", "savcılık", "dava") for k in matched_crit):
            compliance_breach = True
            if not compliance_reason:
                compliance_reason = f"Yasal / regülasyon tehdidi tespit edildi ({', '.join(matched_crit[:3])})."

    if matched_warn:
        w_warn = min(30, 15 + (len(matched_warn) - 1) * 8)
        score += w_warn
        flags.append({
            "code": "warning_keyword",
            "label": f"Uyarı İfadesi: {', '.join(matched_warn[:4])}",
            "weight": w_warn,
            "offset_sec": evidence_offset_sec,
        })

    # Required Opening / KVKK Compliance Phrase Check
    if req_phrases and agent_texts:
        agent_joined = " ".join(agent_texts)
        missing = [p for p in req_phrases if p not in agent_joined]
        if missing:
            score += 35
            compliance_breach = True
            if not compliance_reason:
                compliance_reason = f"Zorunlu açılış/KVKK ifadesi eksik: {', '.join(missing[:3])}"
            flags.append({
                "code": "compliance_missing_phrase",
                "label": f"Eksik Zorunlu İfade: {', '.join(missing[:2])}",
                "weight": 35,
                "offset_sec": 0,
            })

    # 3. Call Avoidance (Short Answered Call) & Long Duration Anomaly
    st_low = str(call.status or "").lower()
    is_answered = bool(call.answered_at) or st_low in ("completed", "answered", "transferred")
    short_sec = int(cfg.get("short_call_avoidance_sec", 15))
    long_sec = int(cfg.get("long_call_threshold_sec", 1200))

    if is_answered and 0 < dur < short_sec and (call.agent_name or "").strip():
        score += 30
        flags.append({
            "code": "short_call_avoidance",
            "label": f"Kısa Kapatma / Kapat-Kaç Şüphesi ({dur} sn < {short_sec} sn)",
            "weight": 30,
            "offset_sec": 0,
        })
    elif dur > long_sec:
        score += 20
        flags.append({
            "code": "long_call_anomaly",
            "label": f"Aşırı Uzamış Görüşme ({dur // 60} dk)",
            "weight": 20,
            "offset_sec": max(0, dur - 60),
        })

    # 4. Repeat Caller Friction Signal
    rep_min = int(cfg.get("repeat_caller_min_count", 3))
    if repeat_count >= rep_min:
        w_rep = 35 if repeat_count >= rep_min + 2 else 25
        score += w_rep
        flags.append({
            "code": "repeat_caller",
            "label": f"Tekrar Arayan Müşteri ({cfg.get('repeat_caller_window_hours', 48)} saatte {repeat_count}. arama)",
            "weight": w_rep,
            "offset_sec": 0,
        })

    # 5. Existing Negative / Angry Sentiment or Low QA Score
    sent_low = str(call.sentiment or "").lower()
    if any(k in sent_low for k in ("öfkeli", "angry", "kızgın", "kriz")):
        score += 30
        flags.append({
            "code": "negative_sentiment",
            "label": f"Öfkeli / Gergin Müşteri Duygusu ({call.sentiment})",
            "weight": 30,
            "offset_sec": evidence_offset_sec,
        })
    elif any(k in sent_low for k in ("olumsuz", "negatif", "negative")):
        score += 18
        flags.append({
            "code": "negative_sentiment",
            "label": f"Olumsuz Duygu Durumu ({call.sentiment})",
            "weight": 18,
            "offset_sec": evidence_offset_sec,
        })

    if call.qa_score is not None and int(call.qa_score) <= int(cfg.get("tier3_qa_threshold", 65)):
        w_qa = max(20, 100 - int(call.qa_score))
        score = max(score, min(95, w_qa))
        flags.append({
            "code": "low_qa_score",
            "label": f"Düşük Kalite Puanı ({int(call.qa_score)}/100)",
            "weight": w_qa,
            "offset_sec": evidence_offset_sec,
        })

    tier1_score = max(0, min(100, int(score)))
    full_lower = " ".join(all_texts)
    root_cause = _classify_fast_root_cause(full_lower, flags)

    return {
        "tier1_score": tier1_score,
        "risk_flags": flags,
        "compliance_breach": compliance_breach,
        "compliance_reason": compliance_reason,
        "evidence_quote": evidence_quote,
        "evidence_offset_sec": evidence_offset_sec,
        "root_cause_tag": root_cause,
        "call_duration": dur,
    }


# ---------------------------------------------------------------------------
# Phase 1 — Tier 2 Single-Pass Unified AI QA & Root Cause Analysis
# ---------------------------------------------------------------------------

def _extract_json_safe(raw: str) -> Dict[str, Any]:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```json"):
        cleaned = cleaned[7:]
    elif cleaned.startswith("```"):
        cleaned = cleaned[3:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3]
    cleaned = cleaned.strip()
    try:
        val = json.loads(cleaned)
        return val if isinstance(val, dict) else {}
    except Exception:
        m = re.search(r"\{[\s\S]*\}", cleaned)
        if m:
            try:
                val = json.loads(m.group(0))
                return val if isinstance(val, dict) else {}
            except Exception:
                return {}
        return {}


async def run_unified_tier2_ai(
    db: AsyncSession,
    call: Call,
    turns: List[Transcript],
    tier1: Dict[str, Any],
    tenant_id: str,
) -> Optional[Dict[str, Any]]:
    """
    Executes ONE unified LLM prompt combining summary + sentiment + QA scorecard +
    churn risk + compliance breach + root cause + exact evidence quote/timestamp.
    Cuts LLM API calls by 50% compared to legacy 2-call pipeline.
    """
    chat_lines: List[str] = []
    dur = int(tier1.get("call_duration") or 0)
    total_t = len(turns)
    for idx, t in enumerate(turns):
        txt = (t.text or "").strip()
        if not txt:
            continue
        spk = "Müşteri"
        if t.speaker in ("ai", "agent"):
            spk = "Yapay Zeka"
        elif t.speaker == "human":
            spk = "Temsilci"
        off = _estimate_turn_offset_sec(call.start_time, t.timestamp, idx, total_t, dur)
        mm, ss = divmod(off, 60)
        chat_lines.append(f"[{mm:02d}:{ss:02d}] {spk}: {txt}")

    if not chat_lines:
        return None

    from backend.services.call_analyzer import (
        evaluate_qa_eligibility,
        _fetch_active_qa_rules_for_tenant,
        _normalize_qa_result,
    )

    qa_eligible, qa_ineligible_reason, _ = evaluate_qa_eligibility(call, turns)

    transcript_block = "\n".join(chat_lines[:140])

    # Load active QA rules scoped to tenant
    qa_rules = await _fetch_active_qa_rules_for_tenant(db, tenant_id or "tenant-default")
    if qa_rules:
        rules_block = "\n".join(
            [f"- Kural {r.id}: {r.question} (Maks Ceza: {r.max_score})" for r in qa_rules]
        )
    else:
        rules_block = (
            "- Kural 1: Temsilci profesyonel, saygılı ve empatik bir dil kullandı mı? (Maks Ceza: 30)\n"
            "- Kural 2: Müşterinin talebi doğru anlaşıldı ve çözüm/net yönlendirme sunuldu mu? (Maks Ceza: 40)\n"
            "- Kural 3: KVKK, gizlilik ve kurumsal nezaket kurallarına uyuldu mu? (Maks Ceza: 30)"
        )

    flags_summary = ", ".join([f.get("label", "") for f in (tier1.get("risk_flags") or [])]) or "Yok"

    prompt = f"""Sen kurumsal çağrı merkezi Kalite & Risk Triyaj motorusun. Aşağıdaki çağrıyı TEK GEÇİŞTE, SIKI ve KANIT TEMELLİ olarak değerlendir.

[ÇAĞRI METADATA]
- Temsilci: {call.agent_name or 'Bilinmiyor'}
- Süre: {dur} saniye
- Katman-1 Risk Sinyalleri: {flags_summary} (Skor: {tier1.get('tier1_score', 0)}/100)

[TRANSKRİPT]
{transcript_block}

[KALİTE KURALLARI]
{rules_block}

KURALLAR:
- Transkriptte somut kanıtı olmayan adımları (KVKK okunmadıysa, kapanış sorusu sorulmadıysa, çözüm sunulmadıysa) ASLA "satisfied": true sayma, tam ceza puanı kes.
- Olumsuz soru köklerinde bile "satisfied": true = temsilci standartlara uydu (0 ceza); "satisfied": false = ihlal/eksik (ceza kesilir).
- "qa_score" mutlaka (100 - kesilen cezaların toplamı) olmalıdır.

Sadece aşağıdaki geçerli JSON formatında yanıt ver:
{{
  "summary": "2-3 cümle net Türkçe çağrı özeti",
  "sentiment": "Pozitif | Nötr | Olumsuz | Öfkeli | Memnun",
  "qa_score": 0-100 arası tam sayı,
  "risk_score": 0-100 arası nihai risk skoru,
  "churn_risk": 0-100 arası müşteri/abonelik kaybı riski,
  "compliance_breach": true veya false,
  "compliance_reason": "İhlal varsa kısa gerekçe, yoksa boş metin",
  "root_cause_tag": "Kısa ve standart kök neden etiketi (ör: Fatura / Ücret İtirazı, 3D Secure / SMS Sorunu, Abonelik İptal Talebi, Teknik Arıza, Kargo Gecikmesi, Temsilci İletişim Hatası)",
  "evidence_quote": "Sorunu en net gösteren tek cümlelik alıntı (varsa)",
  "evidence_offset_sec": 0 veya alıntının saniye karşılığı (tam sayı),
  "coaching_report": "Temsilciye yönelik 2 cümlelik yapıcı koçluk tavsiyesi",
  "breakdown": [
    {{"rule_id": 1, "question": "kural", "satisfied": true, "penalty": 0, "reason": "kısa açıklama"}}
  ]
}}"""

    try:
        from backend.services.ai_task_router import generate_routed_text

        routed = await generate_routed_text(
            task_id="call_qa_scoring",
            prompt=prompt,
            json_mode=True,
            tenant_id=tenant_id,
        )
        parsed = _extract_json_safe(routed.get("text", ""))
        if not parsed:
            return None
        if not qa_eligible:
            parsed["qa_score"] = None
            parsed["qa_not_evaluable"] = True
            parsed["qa_ineligible_reason"] = qa_ineligible_reason
            parsed["breakdown"] = []
        elif qa_rules and isinstance(parsed.get("breakdown"), list) and len(parsed["breakdown"]) > 0:
            norm_score, norm_payload = _normalize_qa_result(parsed, qa_rules)
            parsed["qa_score"] = norm_score
            parsed["breakdown"] = norm_payload["breakdown"]
            if norm_payload.get("coaching_report"):
                parsed["coaching_report"] = norm_payload["coaching_report"]
        return parsed
    except Exception as e:
        print(f"[QATriage Tier2 AI] Warning for call {call.id}: {e}")
        return None


# ---------------------------------------------------------------------------
# Phase 1 + 2 + 3 Orchestrator: Process Single Call Through 3-Tier Funnel
# ---------------------------------------------------------------------------

async def process_call_through_funnel(
    call_id: str,
    tenant_id: Optional[str] = None,
    force_ai: bool = False,
    allow_llm: bool = True,
) -> Optional[Dict[str, Any]]:
    """
    Runs a call through Tier 1 -> (conditional Tier 2 AI) -> Tier 3 Triage Case / Auto-Coaching.
    Idempotent: re-running updates existing unreviewed case without clobbering supervisor resolution.
    """
    async with AsyncSessionLocal() as db:
        call = await db.get(Call, call_id)
        if not call:
            return None

        eff_tenant = _tenant_key(tenant_id or getattr(call, "tenant_id", None))
        cfg = await get_qa_triage_config(db, eff_tenant)
        if not cfg.get("enabled", True) and not force_ai:
            return None

        # Fetch transcripts
        res_t = await db.execute(
            select(Transcript).where(Transcript.call_id == call_id).order_by(Transcript.timestamp.asc())
        )
        turns = list(res_t.scalars().all())

        # Count repeat caller occurrences within configured window
        repeat_count = 1
        caller_num = (call.caller_number or "").strip()
        if caller_num and caller_num not in ("s", "anonymous", "unknown"):
            win_h = int(cfg.get("repeat_caller_window_hours", 48))
            ref_dt = call.start_time or datetime.datetime.utcnow()
            since_dt = ref_dt - datetime.timedelta(hours=win_h)
            stmt_rep = _apply_tenant_filter(
                select(func.count(Call.id)).where(
                    Call.caller_number == caller_num,
                    Call.start_time >= since_dt,
                ),
                Call,
                eff_tenant,
            )
            try:
                repeat_count = int((await db.execute(stmt_rep)).scalar() or 1)
            except Exception:
                repeat_count = 1

        # --- TIER 1: Zero-Cost Fast Risk Scan ---
        tier1 = evaluate_tier1_signals(call, turns, cfg, repeat_count=repeat_count)
        t1_score = int(tier1["tier1_score"])

        # Decide whether call enters Tier 2 AI
        fast_filter_on = bool(cfg.get("tier1_fast_filter_enabled", True))
        t2_thresh = int(cfg.get("tier2_ai_threshold", 35))
        sample_rate = float(cfg.get("calibration_sample_rate_pct", 2.0))
        is_sampled = False

        should_run_ai = force_ai or (not fast_filter_on) or (t1_score >= t2_thresh) or bool(tier1["compliance_breach"])
        if not should_run_ai and sample_rate > 0:
            if (random.random() * 100.0) < sample_rate:
                should_run_ai = True
                is_sampled = True

        # Enforce sliding-window LLM rate limit (Phase 3 protection)
        ai_result = None
        rate_limited = False
        if should_run_ai and allow_llm:
            if qa_funnel_manager.try_acquire_llm_slot(int(cfg.get("llm_rate_limit_per_min", 120))):
                ai_result = await run_unified_tier2_ai(db, call, turns, tier1, eff_tenant)
            else:
                rate_limited = True
                qa_funnel_manager.record_rate_limit()

        # Blend Tier 1 + Tier 2 outputs
        final_risk = t1_score
        qa_score = int(call.qa_score) if call.qa_score is not None else None
        churn_risk = 75 if "İptal" in tier1["root_cause_tag"] else (35 if t1_score >= 50 else 10)
        compliance_breach = bool(tier1["compliance_breach"])
        compliance_reason = str(tier1["compliance_reason"] or "")
        root_cause_tag = str(tier1["root_cause_tag"] or "Standart Bilgi / Destek")
        evidence_quote = str(tier1["evidence_quote"] or "")
        evidence_offset_sec = int(tier1["evidence_offset_sec"] or 0)
        ai_summary = str(call.summary or "")
        ai_coaching = ""
        qa_breakdown: List[Dict[str, Any]] = []

        if isinstance(ai_result, dict) and ai_result:
            ai_risk = int(max(0, min(100, ai_result.get("risk_score", t1_score))))
            final_risk = max(t1_score, ai_risk)
            if ai_result.get("qa_score") is not None:
                qa_score = max(0, min(100, int(ai_result.get("qa_score"))))
            if ai_result.get("churn_risk") is not None:
                churn_risk = max(0, min(100, int(ai_result.get("churn_risk"))))
            if ai_result.get("compliance_breach"):
                compliance_breach = True
                if ai_result.get("compliance_reason"):
                    compliance_reason = str(ai_result.get("compliance_reason"))[:400]
                final_risk = max(final_risk, 88)
            if ai_result.get("root_cause_tag"):
                root_cause_tag = str(ai_result.get("root_cause_tag")).strip()[:120]
            if ai_result.get("evidence_quote"):
                evidence_quote = str(ai_result.get("evidence_quote")).strip()[:360]
            if ai_result.get("evidence_offset_sec"):
                try:
                    evidence_offset_sec = max(0, int(ai_result.get("evidence_offset_sec")))
                except Exception:
                    pass
            if ai_result.get("summary"):
                ai_summary = str(ai_result.get("summary")).strip()
                call.summary = ai_summary
            if ai_result.get("sentiment"):
                call.sentiment = str(ai_result.get("sentiment")).strip()
            if ai_result.get("coaching_report"):
                ai_coaching = str(ai_result.get("coaching_report")).strip()
            if isinstance(ai_result.get("breakdown"), list):
                qa_breakdown = ai_result["breakdown"]
            if ai_result.get("qa_not_evaluable"):
                qa_score = None
            elif qa_score is not None:
                from backend.services.call_analyzer import _has_manual_qa_override
                if not _has_manual_qa_override(call):
                    call.qa_score = qa_score
                    call.qa_report = json.dumps(
                        {
                            "not_evaluable": False,
                            "total_score": qa_score,
                            "breakdown": qa_breakdown,
                            "coaching_report": ai_coaching,
                        },
                        ensure_ascii=False,
                    )

        # Fallback coaching if no LLM ran
        if not ai_coaching and tier1["risk_flags"]:
            top_flag = tier1["risk_flags"][0].get("label", "Risk sinyali")
            ai_coaching = f"Bu görüşmede '{top_flag}' tespit edildi. Müşteri memnuniyeti ve süreç uyumu için görüşme gözden geçirilmelidir."

        # --- TIER 3: Decide Funnel Tier & Supervisor Promotion ---
        t3_risk_thresh = int(cfg.get("tier3_triage_threshold", 65))
        t3_qa_thresh = int(cfg.get("tier3_qa_threshold", 65))
        is_tier3 = (
            final_risk >= t3_risk_thresh
            or compliance_breach
            or (qa_score is not None and qa_score <= t3_qa_thresh)
        )

        if is_tier3:
            funnel_tier = "tier3_triage"
            default_status = "pending"
        elif ai_result is not None:
            funnel_tier = "tier1_sampled" if is_sampled else "tier2_ai_done"
            default_status = "auto_clean"
        else:
            funnel_tier = "tier1_clean"
            default_status = "auto_clean"

        if compliance_breach or final_risk >= int(cfg.get("critical_alert_threshold", 88)):
            severity = "critical"
        elif final_risk >= t3_risk_thresh:
            severity = "high"
        elif final_risk >= t2_thresh:
            severity = "medium"
        else:
            severity = "low"

        # Resolve agent ext from callee or agent_name digits if present
        agent_name = (call.agent_name or "").strip()
        agent_ext = ""
        m_ext = re.search(r"\b(\d{3,5})\b", f"{agent_name} {call.callee_number or ''}")
        if m_ext:
            agent_ext = m_ext.group(1)

        # Extract queue name from ivr_events, callee_number (PBXQueue.extension), callflow_trace, or agent_ext membership
        queue_name = ""
        try:
            if isinstance(call.ivr_events, list):
                for ev in call.ivr_events:
                    if isinstance(ev, dict) and ev.get("queue"):
                        queue_name = str(ev.get("queue")).strip()
                        break
        except Exception:
            pass
        if not queue_name:
            try:
                res_qs = await db.execute(_apply_tenant_filter(select(PBXQueue), PBXQueue, eff_tenant))
                tenant_queues = list(res_qs.scalars().all())
                callee_clean = (call.callee_number or "").strip()
                trace_low = str(call.callflow_trace or "").lower()
                for q in tenant_queues:
                    if callee_clean and q.extension and str(q.extension).strip() == callee_clean:
                        queue_name = str(q.name or "").strip()
                        break
                if not queue_name and trace_low:
                    for q in tenant_queues:
                        qn = str(q.name or "").strip()
                        if qn and qn.lower() in trace_low:
                            queue_name = qn
                            break
                if not queue_name and agent_ext:
                    for q in tenant_queues:
                        if agent_ext in _extract_member_tokens(q.queueMembers):
                            queue_name = str(q.name or "").strip()
                            break
            except Exception:
                pass

        # Upsert QATriageCase
        stmt_ex = select(QATriageCase).where(QATriageCase.call_id == call_id)
        existing = (await db.execute(stmt_ex)).scalar_one_or_none()
        if existing:
            existing.tenant_id = eff_tenant
            existing.caller_number = caller_num
            existing.callee_number = (call.callee_number or "").strip()
            existing.agent_name = agent_name
            existing.agent_ext = agent_ext
            existing.queue_name = queue_name or existing.queue_name or ""
            existing.call_duration = int(tier1["call_duration"] or 0)
            existing.funnel_tier = funnel_tier
            existing.tier1_score = t1_score
            existing.final_risk_score = final_risk
            existing.qa_score = qa_score
            existing.churn_risk = churn_risk
            existing.compliance_breach = compliance_breach
            existing.compliance_reason = compliance_reason
            existing.root_cause_tag = root_cause_tag
            existing.severity = severity
            existing.risk_flags = tier1["risk_flags"]
            existing.evidence_quote = evidence_quote
            existing.evidence_offset_sec = evidence_offset_sec
            existing.ai_summary = ai_summary
            existing.ai_coaching = ai_coaching
            existing.qa_breakdown = qa_breakdown
            # Preserve supervisor review decision if already reviewed
            if existing.status in ("auto_clean", "pending") or not existing.reviewed_by:
                existing.status = default_status
            existing.updated_at = datetime.datetime.utcnow()
            case_obj = existing
        else:
            case_obj = QATriageCase(
                tenant_id=eff_tenant,
                call_id=call_id,
                caller_number=caller_num,
                callee_number=(call.callee_number or "").strip(),
                agent_name=agent_name,
                agent_ext=agent_ext,
                queue_name=queue_name,
                call_duration=int(tier1["call_duration"] or 0),
                funnel_tier=funnel_tier,
                tier1_score=t1_score,
                final_risk_score=final_risk,
                qa_score=qa_score,
                churn_risk=churn_risk,
                compliance_breach=compliance_breach,
                compliance_reason=compliance_reason,
                root_cause_tag=root_cause_tag,
                severity=severity,
                status=default_status,
                risk_flags=tier1["risk_flags"],
                evidence_quote=evidence_quote,
                evidence_offset_sec=evidence_offset_sec,
                ai_summary=ai_summary,
                ai_coaching=ai_coaching,
                qa_breakdown=qa_breakdown,
                call_started_at=call.start_time or datetime.datetime.utcnow(),
            )
            db.add(case_obj)

        await db.flush()

        # Auto-Coaching for medium/low quality findings (offloads supervisor by ~80%)
        if (
            not is_tier3
            and cfg.get("auto_coach_medium_enabled", True)
            and ai_coaching
            and (agent_name or agent_ext)
            and ((qa_score is not None and qa_score < 85) or final_risk >= t2_thresh)
        ):
            stmt_cn = select(QACoachingNote).where(
                QACoachingNote.call_id == call_id,
                QACoachingNote.source == "auto_ai",
            )
            if not (await db.execute(stmt_cn)).scalar_one_or_none():
                db.add(
                    QACoachingNote(
                        tenant_id=eff_tenant,
                        triage_case_id=case_obj.id,
                        call_id=call_id,
                        agent_name=agent_name,
                        agent_ext=agent_ext,
                        supervisor_name="Nornia AI Koçluk",
                        source="auto_ai",
                        category="quality",
                        message=ai_coaching,
                        is_read=False,
                    )
                )

        await db.commit()

        qa_funnel_manager.record_processed(
            funnel_tier=funnel_tier,
            ran_llm=(ai_result is not None),
        )

        return {
            "id": case_obj.id,
            "call_id": call_id,
            "funnel_tier": funnel_tier,
            "tier1_score": t1_score,
            "final_risk_score": final_risk,
            "qa_score": qa_score,
            "severity": severity,
            "status": case_obj.status,
            "root_cause_tag": root_cause_tag,
            "compliance_breach": compliance_breach,
            "rate_limited": rate_limited,
        }


# ---------------------------------------------------------------------------
# Phase 2 — Live Anomaly Radar, Agent Outlier Detection & Executive Digest
# ---------------------------------------------------------------------------

async def compute_anomaly_radar_and_digest(
    db: AsyncSession,
    tenant_id: Optional[str],
    hours: int = 24,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    supervisor_scope: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Computes:
    1. Shift/Daily Executive Digest (3-tier funnel efficiency + LLM cost savings)
    2. Live Topic Spike Alerts (recent window vs trailing hourly baseline)
    3. Agent Outlier Radar (call avoidance, repeat-caller generation, risk & QA deviations)
    4. Top Root Causes breakdown
    """
    eff_tenant = _tenant_key(tenant_id)
    cfg = await get_qa_triage_config(db, eff_tenant)
    now_utc = datetime.datetime.utcnow()

    custom_range = False
    window_start = now_utc - datetime.timedelta(hours=max(1, hours))
    window_end = now_utc + datetime.timedelta(minutes=5)
    if start_date:
        try:
            sd = datetime.datetime.strptime(start_date.strip()[:10], "%Y-%m-%d")
            # Turkey UTC+3 start of day -> UTC
            window_start = sd - datetime.timedelta(hours=3)
            custom_range = True
        except Exception:
            pass
    if end_date:
        try:
            ed = datetime.datetime.strptime(end_date.strip()[:10], "%Y-%m-%d")
            window_end = ed + datetime.timedelta(days=1) - datetime.timedelta(hours=3)
            custom_range = True
        except Exception:
            pass

    effective_hours = max(1, int(round((min(now_utc, window_end) - window_start).total_seconds() / 3600.0)))
    baseline_start = min(window_start, now_utc - datetime.timedelta(hours=max(48, effective_hours * 2)))
    spike_win_min = int(cfg.get("spike_window_minutes", 60))
    spike_start = now_utc - datetime.timedelta(minutes=spike_win_min)

    stmt = _apply_tenant_filter(
        select(QATriageCase).where(
            or_(
                QATriageCase.call_started_at >= baseline_start,
                QATriageCase.created_at >= baseline_start,
            )
        ),
        QATriageCase,
        eff_tenant,
    )
    all_cases = list((await db.execute(stmt)).scalars().all())
    if supervisor_scope and supervisor_scope.get("is_scoped"):
        all_cases = [c for c in all_cases if case_matches_supervisor_scope(c, supervisor_scope)]

    # Filter into primary period (`hours` or custom date range) vs baseline
    period_cases: List[QATriageCase] = []
    recent_spike_cases: List[QATriageCase] = []
    baseline_cases: List[QATriageCase] = []

    for c in all_cases:
        ts = c.call_started_at or c.created_at or now_utc
        if window_start <= ts <= window_end:
            period_cases.append(c)
        if ts >= spike_start:
            recent_spike_cases.append(c)
        else:
            baseline_cases.append(c)

    # 1. Funnel & Executive Digest
    total_processed = len(period_cases)
    tier1_clean = sum(1 for c in period_cases if c.funnel_tier == "tier1_clean")
    tier1_sampled = sum(1 for c in period_cases if c.funnel_tier == "tier1_sampled")
    tier2_ai = sum(1 for c in period_cases if c.funnel_tier == "tier2_ai_done")
    tier3_triage = sum(1 for c in period_cases if c.funnel_tier == "tier3_triage")
    pending_count = sum(1 for c in period_cases if c.status in ("pending", "in_review"))
    reviewed_count = sum(1 for c in period_cases if c.status in ("coached", "callback_scheduled", "false_positive", "dismissed"))
    fp_count = sum(1 for c in period_cases if c.status == "false_positive")
    compliance_count = sum(1 for c in period_cases if c.compliance_breach)
    critical_count = sum(1 for c in period_cases if c.severity == "critical")

    tier1_clean_pct = round((tier1_clean / total_processed) * 100.0, 1) if total_processed > 0 else 0.0
    precision_pct = round(((reviewed_count - fp_count) / reviewed_count) * 100.0, 1) if reviewed_count > 0 else 100.0

    # Cost savings: Legacy did 2 LLM calls per call; 3-Tier Funnel skips Tier-1 clean and uses 1 unified call for Tier-2/3
    cost_per_call = float(cfg.get("estimated_llm_cost_per_call_usd", 0.0018))
    legacy_llm_calls = total_processed * 2
    actual_llm_calls = (tier1_sampled + tier2_ai + tier3_triage) * 1
    llm_calls_saved = max(0, legacy_llm_calls - actual_llm_calls)
    cost_saved_usd = round(llm_calls_saved * cost_per_call, 2)

    # 2. Topic Spike Detector
    recent_tag_counts: Dict[str, List[QATriageCase]] = {}
    for c in recent_spike_cases:
        tag = (c.root_cause_tag or "").strip()
        if not tag or tag == "Standart Bilgi / Destek":
            continue
        recent_tag_counts.setdefault(tag, []).append(c)

    baseline_tag_counts: Dict[str, int] = {}
    for c in baseline_cases:
        tag = (c.root_cause_tag or "").strip()
        if not tag or tag == "Standart Bilgi / Destek":
            continue
        baseline_tag_counts[tag] = baseline_tag_counts.get(tag, 0) + 1

    baseline_hours = max(1.0, (spike_start - baseline_start).total_seconds() / 3600.0)
    win_hours = max(0.16, spike_win_min / 60.0)
    spike_mult = float(cfg.get("spike_multiplier_threshold", 2.5))
    spike_min_vol = int(cfg.get("spike_min_volume", 3))

    spikes: List[Dict[str, Any]] = []
    for tag, items in recent_tag_counts.items():
        rec_cnt = len(items)
        if rec_cnt < spike_min_vol:
            continue
        base_total = baseline_tag_counts.get(tag, 0)
        expected_in_win = max(0.5, (base_total / baseline_hours) * win_hours)
        ratio = round(rec_cnt / expected_in_win, 2)
        if ratio >= spike_mult:
            avg_risk = round(sum(int(x.final_risk_score or 0) for x in items) / rec_cnt, 1)
            sev = "critical" if (ratio >= 4.0 or avg_risk >= 75) else "warning"
            rec_action = (
                "IVR girişine geçici bilgilendirme anonsu ekleyin ve ilgili teknik/operasyon ekibine anında eskalasyon açın."
                if any(k in tag.lower() for k in ("3d", "sms", "teknik", "arıza", "kargo"))
                else "Kuyruk süpervizörlerine hızlı yanıt scripti paylaşın ve kritik çağrıları Triyaj Kuyruğundan önceliklendirin."
            )
            spikes.append({
                "id": f"spike::{tag}",
                "root_cause_tag": tag,
                "recent_count": rec_cnt,
                "baseline_expected": round(expected_in_win, 1),
                "multiplier": ratio,
                "window_minutes": spike_win_min,
                "avg_risk": avg_risk,
                "severity": sev,
                "recommended_action": rec_action,
                "sample_call_ids": [x.call_id for x in items[:5]],
            })
    spikes.sort(key=lambda s: (0 if s["severity"] == "critical" else 1, -s["multiplier"], -s["recent_count"]))

    # 3. Top Root Causes (Primary Window)
    rc_agg: Dict[str, Dict[str, Any]] = {}
    for c in period_cases:
        tag = (c.root_cause_tag or "Standart Bilgi / Destek").strip()
        b = rc_agg.setdefault(
            tag,
            {"tag": tag, "count": 0, "risk_sum": 0, "churn_sum": 0, "compliance": 0, "triage": 0},
        )
        b["count"] += 1
        b["risk_sum"] += int(c.final_risk_score or 0)
        b["churn_sum"] += int(c.churn_risk or 0)
        if c.compliance_breach:
            b["compliance"] += 1
        if c.funnel_tier == "tier3_triage":
            b["triage"] += 1

    top_root_causes = [
        {
            "tag": v["tag"],
            "count": v["count"],
            "share_pct": round((v["count"] / total_processed) * 100.0, 1) if total_processed else 0.0,
            "avg_risk": round(v["risk_sum"] / v["count"], 1),
            "avg_churn": round(v["churn_sum"] / v["count"], 1),
            "compliance_count": v["compliance"],
            "triage_count": v["triage"],
        }
        for v in sorted(rc_agg.values(), key=lambda x: (-x["triage"], -x["count"]))[:8]
    ]

    # 4. Agent Outlier Radar
    short_sec = int(cfg.get("short_call_avoidance_sec", 15))
    agent_buckets: Dict[str, Dict[str, Any]] = {}
    for c in period_cases:
        aname = (c.agent_name or "").strip()
        if not aname or aname.lower() in ("ai", "yapay zeka", "sistem", "system"):
            continue
        ab = agent_buckets.setdefault(
            aname,
            {
                "agent_name": aname,
                "agent_ext": c.agent_ext or "",
                "total": 0,
                "short_calls": 0,
                "risk_sum": 0,
                "qa_sum": 0,
                "qa_cnt": 0,
                "critical": 0,
                "compliance": 0,
                "repeat_flags": 0,
                "triage": 0,
            },
        )
        ab["total"] += 1
        if 0 < int(c.call_duration or 0) < short_sec:
            ab["short_calls"] += 1
        ab["risk_sum"] += int(c.final_risk_score or 0)
        if c.qa_score is not None:
            ab["qa_sum"] += int(c.qa_score)
            ab["qa_cnt"] += 1
        if c.severity == "critical":
            ab["critical"] += 1
        if c.compliance_breach:
            ab["compliance"] += 1
        if c.funnel_tier == "tier3_triage":
            ab["triage"] += 1
        if any((f or {}).get("code") == "repeat_caller" for f in (c.risk_flags or [])):
            ab["repeat_flags"] += 1

    # Team baselines
    all_agent_rows = list(agent_buckets.values())
    team_avg_risk = (
        sum(a["risk_sum"] for a in all_agent_rows) / max(1, sum(a["total"] for a in all_agent_rows))
        if all_agent_rows
        else 0.0
    )
    team_short_pct = (
        (sum(a["short_calls"] for a in all_agent_rows) / max(1, sum(a["total"] for a in all_agent_rows))) * 100.0
        if all_agent_rows
        else 0.0
    )

    outliers: List[Dict[str, Any]] = []
    for a in all_agent_rows:
        tot = a["total"]
        avg_risk = round(a["risk_sum"] / tot, 1)
        avg_qa = round(a["qa_sum"] / a["qa_cnt"], 1) if a["qa_cnt"] > 0 else None
        short_pct = round((a["short_calls"] / tot) * 100.0, 1)
        repeat_pct = round((a["repeat_flags"] / tot) * 100.0, 1)
        reasons: List[str] = []
        dev_score = 0.0

        if a["compliance"] > 0:
            reasons.append(f"{a['compliance']} KVKK/Mevzuat İhlali")
            dev_score += 45 + a["compliance"] * 10
        if short_pct >= max(10.0, team_short_pct * 2.0) and a["short_calls"] >= 2:
            reasons.append(f"Kısa Kapatma %{short_pct} (Ekip ort. %{round(team_short_pct, 1)})")
            dev_score += 30
        if avg_risk >= max(45.0, team_avg_risk * 1.5):
            reasons.append(f"Yüksek Risk Ort. {avg_risk} (Ekip ort. {round(team_avg_risk, 1)})")
            dev_score += 25
        if avg_qa is not None and avg_qa < 70:
            reasons.append(f"Düşük QA Ort. {avg_qa}/100")
            dev_score += 25
        if repeat_pct >= 25.0 and a["repeat_flags"] >= 2:
            reasons.append(f"Yüksek Tekrar Arama %{repeat_pct}")
            dev_score += 20

        if reasons or a["triage"] > 0:
            outliers.append({
                "agent_name": a["agent_name"],
                "agent_ext": a["agent_ext"],
                "total_calls": tot,
                "triage_cases": a["triage"],
                "critical_cases": a["critical"],
                "compliance_breaches": a["compliance"],
                "short_call_pct": short_pct,
                "repeat_caller_pct": repeat_pct,
                "avg_risk": avg_risk,
                "avg_qa": avg_qa,
                "deviation_score": round(dev_score, 1),
                "reasons": reasons or [f"{a['triage']} Triyaj Vakası"],
            })

    outliers.sort(key=lambda x: (-x["deviation_score"], -x["critical_cases"], -x["avg_risk"]))

    # Generate concise Turkish Executive Narrative
    top_rc_name = top_root_causes[0]["tag"] if top_root_causes else "Henüz veri yok"
    period_label = (
        f"{start_date or '...'} – {end_date or 'Bugün'} aralığında"
        if custom_range
        else f"Son {hours} saatte"
    )
    digest_summary = (
        f"{period_label} {total_processed:,} çağrı analiz edildi: "
        f"%{tier1_clean_pct} temiz elendi ({tier1_clean:,} çağrı), {tier3_triage:,} kritik vaka inceleme kuyruğuna ayrıldı "
        f"({pending_count:,} bekliyor). En baskın kök neden: {top_rc_name}. "
        f"Otomatik ön eleme sayesinde tahmini {llm_calls_saved:,} AI analiz çağrısı (~${cost_saved_usd}) tasarruf edildi."
    )

    return {
        "hours": hours,
        "generated_at": now_utc.isoformat(),
        "digest": {
            "summary_text": digest_summary,
            "total_calls_processed": total_processed,
            "tier1_clean_count": tier1_clean,
            "tier1_clean_pct": tier1_clean_pct,
            "tier1_sampled_count": tier1_sampled,
            "tier2_ai_count": tier2_ai,
            "tier3_triage_count": tier3_triage,
            "pending_count": pending_count,
            "reviewed_count": reviewed_count,
            "false_positive_count": fp_count,
            "precision_pct": precision_pct,
            "compliance_breach_count": compliance_count,
            "critical_count": critical_count,
            "estimated_llm_calls_saved": llm_calls_saved,
            "estimated_cost_saved_usd": cost_saved_usd,
        },
        "spikes": spikes[:10],
        "agent_outliers": outliers[:15],
        "team_baselines": {
            "avg_risk": round(team_avg_risk, 1),
            "short_call_pct": round(team_short_pct, 1),
        },
        "top_root_causes": top_root_causes,
    }


# ---------------------------------------------------------------------------
# Phase 3 — High-Throughput Distributed Queue (Redis Streams + Async Pool)
# ---------------------------------------------------------------------------

class QAFunnelQueueManager:
    """
    Production-grade ingestion queue for 1M+ calls/day:
    - Uses Redis Streams (`nornia:qa:funnel:stream` + consumer group `qa-funnel-workers`)
      when REDIS_URL is configured so multiple backend replicas share workload safely.
    - Seamlessly falls back to an asyncio.Queue multi-worker pool in single-node mode.
    - Enforces sliding-window LLM rate limits so traffic spikes never exhaust API quotas.
    """

    STREAM_KEY = "nornia:qa:funnel:stream"
    CONSUMER_GROUP = "qa-funnel-workers"

    def __init__(self) -> None:
        self._local_queue: Optional[asyncio.Queue] = None
        self._workers: List[asyncio.Task] = []
        self._started: bool = False
        self._started_at: float = time.time()
        self._llm_timestamps: Deque[float] = deque()
        self._recent_processed_ts: Deque[float] = deque()
        self._stats: Dict[str, Any] = {
            "enqueued_total": 0,
            "processed_total": 0,
            "tier1_eliminated_total": 0,
            "tier2_llm_total": 0,
            "tier3_promoted_total": 0,
            "rate_limited_deferred": 0,
            "errors_total": 0,
            "last_processed_at": None,
        }

    def try_acquire_llm_slot(self, max_per_min: int) -> bool:
        now = time.time()
        cutoff = now - 60.0
        while self._llm_timestamps and self._llm_timestamps[0] < cutoff:
            self._llm_timestamps.popleft()
        if len(self._llm_timestamps) >= max(1, max_per_min):
            return False
        self._llm_timestamps.append(now)
        return True

    def record_rate_limit(self) -> None:
        self._stats["rate_limited_deferred"] += 1

    def record_processed(self, funnel_tier: str, ran_llm: bool) -> None:
        now = time.time()
        self._stats["processed_total"] += 1
        if funnel_tier == "tier1_clean":
            self._stats["tier1_eliminated_total"] += 1
        if ran_llm:
            self._stats["tier2_llm_total"] += 1
        if funnel_tier == "tier3_triage":
            self._stats["tier3_promoted_total"] += 1
        self._stats["last_processed_at"] = datetime.datetime.utcnow().isoformat()
        self._recent_processed_ts.append(now)
        cutoff = now - 60.0
        while self._recent_processed_ts and self._recent_processed_ts[0] < cutoff:
            self._recent_processed_ts.popleft()

    async def start(self, concurrency: int = 4) -> None:
        if self._started:
            return
        self._started = True
        self._started_at = time.time()
        self._local_queue = asyncio.Queue(maxsize=50000)

        # Try creating Redis consumer group if Redis is active
        r = _get_redis()
        if r is not None:
            try:
                await asyncio.to_thread(
                    r.xgroup_create,
                    self.STREAM_KEY,
                    self.CONSUMER_GROUP,
                    id="0",
                    mkstream=True,
                )
            except Exception:
                # BUSYGROUP already exists -> normal
                pass

        worker_cnt = max(1, min(16, int(concurrency)))
        for idx in range(worker_cnt):
            task = asyncio.create_task(self._worker_loop(f"worker-{idx + 1}"))
            self._workers.append(task)
        print(f"[QAFunnel] Started {worker_cnt} async workers (mode={'redis_streams' if r is not None else 'async_worker_pool'})")

    async def enqueue(self, call_id: str, tenant_id: Optional[str] = None, force_ai: bool = False) -> bool:
        if not call_id:
            return False
        self._stats["enqueued_total"] += 1
        payload = {
            "call_id": str(call_id),
            "tenant_id": _tenant_key(tenant_id),
            "force_ai": "1" if force_ai else "0",
            "ts": str(int(time.time())),
        }

        r = _get_redis()
        if r is not None:
            try:
                await asyncio.to_thread(
                    r.xadd,
                    self.STREAM_KEY,
                    payload,
                    maxlen=200000,
                    approximate=True,
                )
                return True
            except Exception:
                pass

        if self._local_queue is None:
            await self.start()
        try:
            self._local_queue.put_nowait(payload)
            return True
        except asyncio.QueueFull:
            return False

    async def _worker_loop(self, consumer_name: str) -> None:
        while True:
            try:
                # 1. Drain Redis Stream if active
                r = _get_redis()
                if r is not None:
                    try:
                        entries = await asyncio.to_thread(
                            r.xreadgroup,
                            self.CONSUMER_GROUP,
                            consumer_name,
                            {self.STREAM_KEY: ">"},
                            count=10,
                            block=1500,
                        )
                        if entries:
                            for _stream_name, msgs in entries:
                                for msg_id, fields in msgs:
                                    try:
                                        cid = fields.get("call_id")
                                        tid = fields.get("tenant_id")
                                        f_ai = fields.get("force_ai") == "1"
                                        if cid:
                                            await process_call_through_funnel(cid, tenant_id=tid, force_ai=f_ai)
                                    except Exception as ex_p:
                                        self._stats["errors_total"] += 1
                                        print(f"[QAFunnel Worker {consumer_name}] Error: {ex_p}")
                                    finally:
                                        try:
                                            await asyncio.to_thread(r.xack, self.STREAM_KEY, self.CONSUMER_GROUP, msg_id)
                                        except Exception:
                                            pass
                            continue
                    except Exception:
                        pass

                # 2. Drain Local Async Queue
                if self._local_queue is not None:
                    try:
                        item = await asyncio.wait_for(self._local_queue.get(), timeout=2.0)
                    except asyncio.TimeoutError:
                        continue
                    try:
                        await process_call_through_funnel(
                            item["call_id"],
                            tenant_id=item.get("tenant_id"),
                            force_ai=(item.get("force_ai") == "1"),
                        )
                    except Exception as ex_l:
                        self._stats["errors_total"] += 1
                        print(f"[QAFunnel LocalWorker {consumer_name}] Error: {ex_l}")
                    finally:
                        self._local_queue.task_done()
                else:
                    await asyncio.sleep(1.0)
            except asyncio.CancelledError:
                break
            except Exception as outer_e:
                self._stats["errors_total"] += 1
                print(f"[QAFunnel WorkerLoop] Unexpected error: {outer_e}")
                await asyncio.sleep(2.0)

    def get_telemetry(self) -> Dict[str, Any]:
        now = time.time()
        cutoff = now - 60.0
        while self._recent_processed_ts and self._recent_processed_ts[0] < cutoff:
            self._recent_processed_ts.popleft()
        while self._llm_timestamps and self._llm_timestamps[0] < cutoff:
            self._llm_timestamps.popleft()

        redis_on = is_redis_active()
        queued_cnt = self._local_queue.qsize() if self._local_queue is not None else 0
        if redis_on:
            r = _get_redis()
            try:
                if r is not None:
                    info = r.xinfo_groups(self.STREAM_KEY)
                    if isinstance(info, list) and info:
                        queued_cnt += int(info[0].get("pending", 0) or 0) + int(info[0].get("lag", 0) or 0)
            except Exception:
                pass

        return {
            "engine_mode": "redis_streams" if redis_on else "async_worker_pool",
            "redis_active": redis_on,
            "active_workers": len([t for t in self._workers if not t.done()]),
            "queued_count": queued_cnt,
            "throughput_per_min": len(self._recent_processed_ts),
            "llm_calls_last_min": len(self._llm_timestamps),
            "uptime_sec": int(max(0, now - self._started_at)),
            **self._stats,
        }


qa_funnel_manager = QAFunnelQueueManager()


async def enqueue_call_for_qa_funnel(call_id: str, tenant_id: Optional[str] = None, force_ai: bool = False) -> bool:
    return await qa_funnel_manager.enqueue(call_id, tenant_id=tenant_id, force_ai=force_ai)


_INITIAL_AUTO_SYNCED_TENANTS: set = set()


def maybe_schedule_initial_auto_sync(tenant_id: Optional[str]) -> None:
    """Silently backfills recent calls once per tenant on first access if table is empty."""
    tk = _tenant_key(tenant_id)
    if tk in _INITIAL_AUTO_SYNCED_TENANTS:
        return
    _INITIAL_AUTO_SYNCED_TENANTS.add(tk)

    async def _run():
        try:
            async with AsyncSessionLocal() as db:
                await backfill_recent_calls(db, tk, hours=168, limit=250, run_ai=False)
        except Exception as e:
            print(f"[QATriage AutoSync] Warning for {tk}: {e}")

    try:
        asyncio.create_task(_run())
    except Exception:
        pass


async def backfill_recent_calls(
    db: AsyncSession,
    tenant_id: Optional[str],
    hours: int = 72,
    limit: int = 150,
    run_ai: bool = False,
) -> Dict[str, Any]:
    """
    Scans recent calls through the 3-tier funnel immediately so supervisors can
    populate or re-evaluate the Exception Inbox & Anomaly Radar on demand.
    """
    eff_tenant = _tenant_key(tenant_id)
    since_dt = datetime.datetime.utcnow() - datetime.timedelta(hours=max(1, min(720, hours)))
    stmt = (
        _apply_tenant_filter(
            select(Call.id).where(Call.start_time >= since_dt),
            Call,
            eff_tenant,
        )
        .order_by(desc(Call.start_time))
        .limit(max(1, min(500, limit)))
    )
    call_ids = [r[0] for r in (await db.execute(stmt)).all()]

    scanned = 0
    tier3_found = 0
    tier1_clean = 0
    for cid in call_ids:
        res = await process_call_through_funnel(
            cid,
            tenant_id=eff_tenant,
            force_ai=False,
            allow_llm=run_ai,
        )
        if res:
            scanned += 1
            if res["funnel_tier"] == "tier3_triage":
                tier3_found += 1
            elif res["funnel_tier"] == "tier1_clean":
                tier1_clean += 1

    return {
        "scanned": scanned,
        "tier1_clean": tier1_clean,
        "tier3_triage": tier3_found,
        "run_ai": run_ai,
    }
