import asyncio
import os
import re
import json
import base64
import datetime
import traceback
from typing import Optional, Any, Dict, List
import websockets
from sqlalchemy import select, update
from backend.database.config import AsyncSessionLocal
from backend.database.models import Call, Transcript, BlacklistItem, BlockWord
from backend.services.websocket_manager import ws_manager
from backend.services.tool_executor import handle_tool_call
from backend.services.prompt_manager import compile_system_prompt
from dotenv import load_dotenv
# Load environment variables from .env file
load_dotenv()
# Configuration
PORT = int(os.getenv("AUDIOSOCKET_PORT", 9092))
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "models/gemini-2.5-flash-native-audio-latest")
VOICE_NAME = os.getenv("VOICE_NAME", "Aoede")  # Puck, Charon, Kore, Fenrir, Aoede

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SETTINGS_FILE = os.path.join(BASE_DIR, "settings.json")

def detect_is_english(text: str) -> bool:
    text_lower = text.lower().strip()
    english_phrases = [
        "speak english", "talk in english", "can you speak english", 
        "do you speak english", "i speak english", "in english please",
        "please speak english", "english agent", "english support"
    ]
    for phrase in english_phrases:
        if phrase in text_lower:
            return True
    return False

def load_settings():
    if os.path.exists(SETTINGS_FILE):
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            try:
                from backend.services.crypto_vault import decrypt_settings_tree
                return decrypt_settings_tree(data)
            except Exception as de:
                print(f"[Settings] Decrypt warning: {de}")
                return data
        except Exception as e:
            print(f"[Settings] Error loading settings: {e}")
    return {}


def _normalize_tr_directory_text(text: str) -> str:
    """Normalizes Turkish characters and punctuation for reliable spoken name matching."""
    if not text:
        return ""
    s = str(text)
    tr_map = str.maketrans({
        "İ": "i", "I": "i", "ı": "i",
        "Ş": "s", "ş": "s",
        "Ğ": "g", "ğ": "g",
        "Ü": "u", "ü": "u",
        "Ö": "o", "ö": "o",
        "Ç": "c", "ç": "c",
    })
    s = s.translate(tr_map).lower()
    s = re.sub(r"['’`´]", " ", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _resolve_directory_extension_from_text(ai_text: str, user_text: str = "", tenant_id: str = "tenant-default", extra_users: Optional[list] = None) -> tuple:
    """
    Resolves a spoken person's name or extension from Gemini Native Audio's spoken transfer announcement
    (and/or customer's last utterance) against the tenant's active user directory.
    Returns (extension, full_name) or ("", "").
    """
    eff_tid = str(tenant_id or "tenant-default").strip() or "tenant-default"
    is_def_tid = eff_tid in ("tenant-default", "default")
    users_raw = []
    seen_u_exts = set()
    for _eu in (extra_users or []):
        if isinstance(_eu, dict):
            _e_ext = str(_eu.get("extension") or "").strip()
            if _e_ext and _e_ext not in seen_u_exts:
                seen_u_exts.add(_e_ext)
                users_raw.append(_eu)
    try:
        from backend.main import settings_db
        if isinstance(settings_db, dict) and isinstance(settings_db.get("users"), list):
            for _su in settings_db.get("users"):
                if isinstance(_su, dict):
                    _s_ext = str(_su.get("extension") or "").strip()
                    if _s_ext and _s_ext not in seen_u_exts:
                        seen_u_exts.add(_s_ext)
                        users_raw.append(_su)
    except Exception:
        pass
    if not users_raw:
        s_data = load_settings_local()
        users_raw = s_data.get("users", []) if isinstance(s_data, dict) else []

    # Load department & location lookup maps so duplicate names can be disambiguated cleanly
    dept_map = {}
    loc_map = {}
    try:
        from backend.main import settings_db
        _src_s = settings_db if isinstance(settings_db, dict) else {}
    except Exception:
        _src_s = {}
    if not _src_s:
        _src_s = load_settings_local() or {}
    for _d in (_src_s.get("departments") or []):
        if isinstance(_d, dict) and _d.get("id") and _d.get("name"):
            dept_map[str(_d.get("id")).strip()] = str(_d.get("name")).strip()
    for _lc in (_src_s.get("locations") or []):
        if isinstance(_lc, dict) and _lc.get("id") and _lc.get("name"):
            loc_map[str(_lc.get("id")).strip()] = str(_lc.get("name")).strip()

    directory = []
    for u in users_raw:
        if not isinstance(u, dict) or not u.get("is_active", True):
            continue
        ext = str(u.get("extension") or "").strip()
        fname = str(u.get("full_name") or u.get("name") or "").strip()
        if not ext or not fname or not any(ch.isdigit() for ch in ext):
            continue
        u_tid = str(u.get("tenant_id") or "tenant-default").strip()
        if eff_tid not in ("all", "global"):
            if is_def_tid and u_tid not in ("tenant-default", "default", ""):
                continue
            if not is_def_tid and u_tid != eff_tid:
                continue
        norm_full = _normalize_tr_directory_text(fname)
        tokens = [t for t in norm_full.split() if len(t) >= 3]
        dept_nm = str(u.get("department_name") or dept_map.get(str(u.get("department_id") or "").strip(), "") or "").strip()
        loc_nm = str(u.get("location_name") or loc_map.get(str(u.get("location_id") or "").strip(), "") or "").strip()
        role_nm = str(u.get("role") or "").strip()
        meta_tokens = []
        for _m_str in (dept_nm, loc_nm, role_nm):
            for _mt in _normalize_tr_directory_text(_m_str).split():
                if len(_mt) >= 3 and _mt not in meta_tokens:
                    meta_tokens.append(_mt)
        if norm_full:
            directory.append({
                "ext": ext,
                "full_name": fname,
                "norm_full": norm_full,
                "tokens": tokens,
                "meta_tokens": meta_tokens,
            })

    if not directory:
        return "", ""

    ai_norm = _normalize_tr_directory_text(ai_text)
    user_norm = _normalize_tr_directory_text(user_text)
    combined_norm = f"{ai_norm} {user_norm}".strip()

    def _word_matches(haystack: str, needle: str) -> bool:
        if not haystack or not needle:
            return False
        # Matches exact word or Turkish inflected stem (e.g., "anil" in "anila", "anil bey", "anil in")
        return bool(re.search(rf"(?:^|\s){re.escape(needle)}(?:a|e|i|u|ya|ye|yi|yu|la|le|nin|nin|in|un|dan|den|tan|ten|da|de|deki|daki)?(?:\s|$)", haystack))

    def _disambiguate(candidates: list) -> tuple:
        if not candidates:
            return "", ""
        if len(candidates) == 1:
            return candidates[0]["ext"], candidates[0]["full_name"]
        cand_by_ext = {c["ext"]: c for c in candidates}
        # 1a. Explicit extension spoken by the CUSTOMER (check latest spoken extension first)
        for _m_ext in reversed(re.findall(r"\b(\d{3,5})\b", user_norm)):
            if _m_ext in cand_by_ext:
                _hit = cand_by_ext[_m_ext]
                return _hit["ext"], _hit["full_name"]
        # 1b. Explicit extension in AI speech ONLY if AI mentioned a single unique candidate (not a multi-option question)
        ai_cand_exts = list(dict.fromkeys(_e for _e in re.findall(r"\b(\d{3,5})\b", ai_norm) if _e in cand_by_ext))
        if len(ai_cand_exts) == 1:
            _hit = cand_by_ext[ai_cand_exts[0]]
            return _hit["ext"], _hit["full_name"]
        # 2a. Unique department / location / role match spoken by the CUSTOMER FIRST
        # (prevents AI's own question listing all options from cancelling out the customer's choice!)
        if user_norm:
            u_meta_hits = [
                c for c in candidates
                if c.get("meta_tokens") and any(_word_matches(user_norm, mt) for mt in c["meta_tokens"])
            ]
            if len(u_meta_hits) == 1:
                return u_meta_hits[0]["ext"], u_meta_hits[0]["full_name"]
        # 2b. Fallback: unique department / location / role match in AI confirmation (only if unique)
        if ai_norm:
            a_meta_hits = [
                c for c in candidates
                if c.get("meta_tokens") and any(_word_matches(ai_norm, mt) for mt in c["meta_tokens"])
            ]
            if len(a_meta_hits) == 1:
                return a_meta_hits[0]["ext"], a_meta_hits[0]["full_name"]
        # Still ambiguous (e.g., 2x "Anıl Acar" in same department without ext chosen yet) -> DO NOT guess!
        return "", ""

    # 1. Full name match in AI announcement, then in customer utterance (handles duplicates safely)
    for text_src in (ai_norm, user_norm):
        if not text_src:
            continue
        exact_matches = []
        for entry in directory:
            if len(entry["tokens"]) >= 2:
                if all(_word_matches(text_src, tok) for tok in entry["tokens"]):
                    exact_matches.append(entry)
            elif _word_matches(text_src, entry["norm_full"]):
                exact_matches.append(entry)
        if exact_matches:
            ext_res, name_res = _disambiguate(exact_matches)
            if ext_res:
                return ext_res, name_res
            # If multiple people share this exact full name and none was disambiguated yet, stop here
            return "", ""

    # 2. Unique first/last name token match (e.g., "Anıl Bey'e bağlar mısınız?" -> uniquely matches Anıl Acar)
    for text_src in (ai_norm, user_norm):
        if not text_src:
            continue
        matched_entries = []
        for entry in directory:
            if any(_word_matches(text_src, tok) for tok in entry["tokens"]):
                matched_entries.append(entry)
        if matched_entries:
            ext_res, name_res = _disambiguate(matched_entries)
            if ext_res:
                return ext_res, name_res
            if len(matched_entries) > 1:
                return "", ""

    # 3. Explicit spoken extension in customer utterance (latest first) or unique extension in AI speech
    valid_exts = {e["ext"]: e["full_name"] for e in directory}
    for m_ext in reversed(re.findall(r"\b(\d{3,5})\b", user_norm)):
        if m_ext in valid_exts:
            return m_ext, valid_exts[m_ext]
    ai_valid_exts = list(dict.fromkeys(_e for _e in re.findall(r"\b(\d{3,5})\b", ai_norm) if _e in valid_exts))
    if len(ai_valid_exts) == 1:
        return ai_valid_exts[0], valid_exts[ai_valid_exts[0]]

    return "", ""


def _find_ai_agent_by_id_or_name(
    raw_ref: str,
    tenant_id: str = "tenant-default",
    exclude_agent_id: str = "",
) -> Optional[dict]:
    """Resolves an active tenant-scoped AI Agent dict by exact id or normalized Turkish name."""
    ref_s = str(raw_ref or "").strip()
    if not ref_s:
        return None
    eff_tid = str(tenant_id or "tenant-default").strip() or "tenant-default"
    is_def_tid = eff_tid in ("tenant-default", "default")
    excl_id = str(exclude_agent_id or "").strip()
    try:
        from backend.main import settings_db
        _src_s = settings_db if isinstance(settings_db, dict) else {}
    except Exception:
        _src_s = {}
    if not _src_s:
        _src_s = load_settings_local() or {}
    agents_raw = _src_s.get("ai_agents") or []
    ref_low = ref_s.lower()
    ref_norm = _normalize_tr_directory_text(ref_s)
    for ag in agents_raw:
        if not isinstance(ag, dict) or ag.get("is_active") is False:
            continue
        ag_id = str(ag.get("id") or "").strip()
        if not ag_id or ag_id == excl_id:
            continue
        ag_tid = str(ag.get("tenant_id") or "tenant-default").strip()
        if eff_tid not in ("all", "global"):
            if is_def_tid and ag_tid not in ("tenant-default", "default", ""):
                continue
            if not is_def_tid and ag_tid != eff_tid:
                continue
        if ag_id.lower() == ref_low:
            return ag
    # Secondary match by normalized name
    for ag in agents_raw:
        if not isinstance(ag, dict) or ag.get("is_active") is False:
            continue
        ag_id = str(ag.get("id") or "").strip()
        ag_name = str(ag.get("name") or "").strip()
        if not ag_id or not ag_name or ag_id == excl_id:
            continue
        ag_tid = str(ag.get("tenant_id") or "tenant-default").strip()
        if eff_tid not in ("all", "global"):
            if is_def_tid and ag_tid not in ("tenant-default", "default", ""):
                continue
            if not is_def_tid and ag_tid != eff_tid:
                continue
        ag_norm = _normalize_tr_directory_text(ag_name)
        if ag_norm and (ag_norm == ref_norm or ref_norm in ag_norm or ag_norm in ref_norm):
            return ag
    return None


def _resolve_directory_target_from_text(
    ai_text: str,
    user_text: str = "",
    tenant_id: str = "tenant-default",
    extra_users: Optional[list] = None,
    include_users: bool = True,
    include_queues: bool = True,
    include_ring_groups: bool = True,
    include_ai_agents: bool = True,
    exclude_agent_id: str = "",
) -> tuple:
    """
    Unified 4-scope smart directory matcher for AI voice transfer:
    Matches Users/Extensions, ACD Queues, Ring Groups, and Peer AI Agents.
    Returns (kind, target, display_name) where kind in ('extension', 'queue', 'ring_group', 'ai_agent', '').
    """
    eff_tid = str(tenant_id or "tenant-default").strip() or "tenant-default"
    is_def_tid = eff_tid in ("tenant-default", "default")
    excl_aid = str(exclude_agent_id or "").strip()

    def _tid_ok(rec_tid: str) -> bool:
        rt = str(rec_tid or "tenant-default").strip()
        if eff_tid in ("all", "global"):
            return True
        if is_def_tid:
            return rt in ("tenant-default", "default", "")
        return rt == eff_tid

    try:
        from backend.main import settings_db
        _src_s = settings_db if isinstance(settings_db, dict) else {}
    except Exception:
        _src_s = {}
    if not _src_s:
        _src_s = load_settings_local() or {}

    ai_norm = _normalize_tr_directory_text(ai_text)
    user_norm = _normalize_tr_directory_text(user_text)

    def _wm(hay: str, ndl: str) -> bool:
        if not hay or not ndl:
            return False
        return bool(
            re.search(
                rf"(?:^|\s){re.escape(ndl)}(?:a|e|i|u|ya|ye|yi|yu|la|le|nin|in|un|dan|den|tan|ten|da|de|deki|daki|sine|sina|ine|ina|ne|na)?(?:\s|$)",
                hay,
            )
        )

    # 1. Build unit/group/AI entries (Queues, Ring Groups, Peer AI Agents)
    unit_entries = []
    if include_queues:
        seen_q = set()
        for q in (_src_s.get("pbx_queues") or _src_s.get("queues") or []):
            if not isinstance(q, dict) or q.get("is_active") is False:
                continue
            if not _tid_ok(q.get("tenant_id")):
                continue
            q_ext = str(q.get("extension") or "").strip()
            q_name = str(q.get("name") or "").strip()
            if q_ext and q_name and q_ext not in seen_q:
                seen_q.add(q_ext)
                qn = _normalize_tr_directory_text(q_name)
                unit_entries.append({
                    "kind": "queue",
                    "target": q_ext,
                    "name": q_name,
                    "norm_full": qn,
                    "tokens": [t for t in qn.split() if len(t) >= 3],
                })

    if include_ring_groups:
        seen_rg = set()
        for rg in (_src_s.get("ring_groups") or []):
            if not isinstance(rg, dict) or rg.get("enabled") is False or rg.get("is_active") is False:
                continue
            if not _tid_ok(rg.get("tenant_id")):
                continue
            rg_ext = str(rg.get("extension") or "").strip()
            rg_name = str(rg.get("name") or "").strip()
            if rg_ext and rg_name and rg_ext not in seen_rg:
                seen_rg.add(rg_ext)
                rgn = _normalize_tr_directory_text(rg_name)
                unit_entries.append({
                    "kind": "ring_group",
                    "target": rg_ext,
                    "name": rg_name,
                    "norm_full": rgn,
                    "tokens": [t for t in rgn.split() if len(t) >= 3],
                })

    if include_ai_agents:
        seen_ai = set()
        for ag in (_src_s.get("ai_agents") or []):
            if not isinstance(ag, dict) or ag.get("is_active") is False:
                continue
            if not _tid_ok(ag.get("tenant_id")):
                continue
            ag_id = str(ag.get("id") or "").strip()
            ag_name = str(ag.get("name") or "").strip()
            if not ag_id or not ag_name or ag_id == excl_aid or ag_id in seen_ai:
                continue
            seen_ai.add(ag_id)
            agn = _normalize_tr_directory_text(ag_name)
            unit_entries.append({
                "kind": "ai_agent",
                "target": ag_id,
                "name": ag_name,
                "norm_full": agn,
                "tokens": [t for t in agn.split() if len(t) >= 3],
            })

    # 2. First check exact person match if include_users is enabled
    if include_users:
        u_ext, u_name = _resolve_directory_extension_from_text(ai_text, user_text, tenant_id, extra_users=extra_users)
        if u_ext:
            return "extension", u_ext, u_name

    # 3. Match Queues, Ring Groups & Peer AI Agents
    if unit_entries:
        for text_src in (ai_norm, user_norm):
            if not text_src:
                continue
            exact_u = []
            for e in unit_entries:
                if len(e["tokens"]) >= 2:
                    if all(_wm(text_src, tok) for tok in e["tokens"]):
                        exact_u.append(e)
                elif e["norm_full"] and _wm(text_src, e["norm_full"]):
                    exact_u.append(e)
            if len(exact_u) == 1:
                return exact_u[0]["kind"], exact_u[0]["target"], exact_u[0]["name"]
            if len(exact_u) > 1:
                if any(w in text_src for w in ("yapay zeka", "asistan", "ai")):
                    ai_hits = [x for x in exact_u if x["kind"] == "ai_agent"]
                    if len(ai_hits) == 1:
                        return ai_hits[0]["kind"], ai_hits[0]["target"], ai_hits[0]["name"]
                return exact_u[0]["kind"], exact_u[0]["target"], exact_u[0]["name"]

        _generic_unit_words = {"ekip", "ekibi", "birim", "birimi", "temsilci", "temsilcisi", "asistan", "asistani", "kuyruk", "kuyrugu", "grup", "grubu", "servis", "departman"}
        for text_src in (ai_norm, user_norm):
            if not text_src:
                continue
            tok_hits = []
            for e in unit_entries:
                sig_toks = [t for t in e["tokens"] if t not in _generic_unit_words]
                if sig_toks and any(_wm(text_src, tok) for tok in sig_toks):
                    tok_hits.append(e)
            if len(tok_hits) == 1:
                return tok_hits[0]["kind"], tok_hits[0]["target"], tok_hits[0]["name"]

        valid_unit_exts = {e["target"]: e for e in unit_entries if e["kind"] in ("queue", "ring_group") and e["target"].isdigit()}
        for text_src in (user_norm, ai_norm):
            for m_ext in reversed(re.findall(r"\b(\d{2,5})\b", text_src)):
                if m_ext in valid_unit_exts:
                    hit = valid_unit_exts[m_ext]
                    return hit["kind"], hit["target"], hit["name"]

    return "", "", ""


def _find_unresolved_duplicate_directory_matches(ai_text: str, user_text: str = "", tenant_id: str = "tenant-default", extra_users: Optional[list] = None) -> list:
    """
    Returns a list of 2+ matching user dicts when the caller/AI mentioned a person's name
    that matches multiple active subscribers AND has NOT yet been disambiguated by department,
    location, role, or extension. Returns [] if unique, resolved, or no match.
    """
    resolved_ext, _ = _resolve_directory_extension_from_text(ai_text, user_text, tenant_id, extra_users=extra_users)
    if resolved_ext:
        return []
    eff_tid = str(tenant_id or "tenant-default").strip() or "tenant-default"
    is_def_tid = eff_tid in ("tenant-default", "default")
    users_raw = []
    seen_exts = set()
    for _eu in (extra_users or []):
        if isinstance(_eu, dict):
            _e_ext = str(_eu.get("extension") or "").strip()
            if _e_ext and _e_ext not in seen_exts:
                seen_exts.add(_e_ext)
                users_raw.append(_eu)
    try:
        from backend.main import settings_db
        _src_s = settings_db if isinstance(settings_db, dict) else {}
    except Exception:
        _src_s = {}
    if not _src_s:
        _src_s = load_settings_local() or {}
    for _su in (_src_s.get("users") or []):
        if isinstance(_su, dict):
            _s_ext = str(_su.get("extension") or "").strip()
            if _s_ext and _s_ext not in seen_exts:
                seen_exts.add(_s_ext)
                users_raw.append(_su)
    dept_map = {str(d.get("id")).strip(): str(d.get("name")).strip() for d in (_src_s.get("departments") or []) if isinstance(d, dict) and d.get("id") and d.get("name")}
    loc_map = {str(lc.get("id")).strip(): str(lc.get("name")).strip() for lc in (_src_s.get("locations") or []) if isinstance(lc, dict) and lc.get("id") and lc.get("name")}

    combined_norm = _normalize_tr_directory_text(f"{user_text or ''} {ai_text or ''}")
    if not combined_norm:
        return []

    def _wm(hay: str, ndl: str) -> bool:
        if not hay or not ndl:
            return False
        return bool(re.search(rf"(?:^|\s){re.escape(ndl)}(?:a|e|i|u|ya|ye|yi|yu|la|le|nin|in|un|dan|den|tan|ten|da|de|deki|daki)?(?:\s|$)", hay))

    exact_hits = []
    token_hits = []
    for u in users_raw:
        if not isinstance(u, dict) or u.get("is_active") is False:
            continue
        ext = str(u.get("extension") or "").strip()
        fname = str(u.get("full_name") or u.get("name") or "").strip()
        if not ext or not fname or not any(ch.isdigit() for ch in ext):
            continue
        u_tid = str(u.get("tenant_id") or "tenant-default").strip()
        if eff_tid not in ("all", "global"):
            if is_def_tid and u_tid not in ("tenant-default", "default", ""):
                continue
            if not is_def_tid and u_tid != eff_tid:
                continue
        norm_full = _normalize_tr_directory_text(fname)
        tokens = [t for t in norm_full.split() if len(t) >= 3]
        if not tokens:
            continue
        entry = {
            "ext": ext,
            "full_name": fname,
            "department": str(u.get("department_name") or dept_map.get(str(u.get("department_id") or "").strip(), "") or "").strip(),
            "location": str(u.get("location_name") or loc_map.get(str(u.get("location_id") or "").strip(), "") or "").strip(),
            "role": str(u.get("role") or "").strip(),
        }
        if len(tokens) >= 2 and all(_wm(combined_norm, tok) for tok in tokens):
            exact_hits.append(entry)
        elif any(_wm(combined_norm, tok) for tok in tokens):
            token_hits.append(entry)

    if len(exact_hits) >= 2:
        return exact_hits
    if len(token_hits) >= 2:
        return token_hits
    return []


_DIR_NOT_FOUND_PHRASES = (
    "bulamadim",
    "bulunamadi",
    "bulunmamaktadir",
    "bulunmuyor",
    "kayitli degil",
    "rehberde yok",
    "rehberimizde yok",
    "rehberde yer almiyor",
    "rehberimizde yer almiyor",
    "eslesen bir kisi",
    "eslesen kisi",
    "eslesme bulunamadi",
    "boyle bir kisi",
    "isimde bir kisi",
    "isimde biri",
    "listede yok",
    "listemizde yok",
    "sistemde yok",
    "sistemimizde yok",
    "boyle biri yok",
    "kaydi yok",
    "kaydini bulamadim",
)

_DIR_RETRY_EXHAUSTED_PHRASES = (
    "deneme hakki",
    "hakkiniz doldu",
    "bulunamadigi icin",
    "ilgili birimimize aktariyorum",
    "ilgili birime aktariyorum",
    "ana menuye aktariyorum",
    "ana menuye yonlendiriyorum",
    "operatore aktariyorum",
    "operatore bagliyorum",
)


def _is_ai_asking_consent_or_question(clean_ai_text: str) -> bool:
    """
    Returns True if the AI's current spoken turn is asking the customer for KVKK/consent,
    confirmation, an offer, or clarification — meaning the backend MUST wait for the
    customer's verbal reply and MUST NOT execute a transfer or hangup in this same turn.
    """
    txt = (clean_ai_text or "").strip()
    if not txt:
        return False
    low = txt.lower()
    norm = _normalize_tr_directory_text(txt)

    # 1. Explicit KVKK / consent / confirmation phrases (always wait for verbal reply)
    consent_phrases = (
        "kisisel veri",
        "kvkk",
        "onay veriyor",
        "onayliyor",
        "onayiniz",
        "kabul ediyor",
        "izin veriyor",
        "aydinlatma metni",
        "acik riza",
        "riza gosteriyor",
    )
    if any(p in norm for p in consent_phrases):
        return True

    # 2. Explicit offer / clarification / confirmation questions
    offer_phrases = (
        "ister misiniz",
        "baglayayim mi",
        "aktarayim mi",
        "yonlendireyim mi",
        "gorusmek ister",
        "dogru mu",
        "teyit eder misiniz",
        "tekrarlar misiniz",
        "tekrar eder misiniz",
        "soyler misiniz",
        "paylasir misiniz",
        "adini ve soyadini",
        "baska bir konu var mi",
        "yardimci olabilecegim baska",
        "hangisiyle",
        "hangisine",
        "hangisi",
        "hangi departman",
        "hangi birim",
        "hangi sube",
        "hangi dahili",
        "birden fazla",
        "iki farkli",
    )
    if any(p in norm for p in offer_phrases):
        return True

    # 3. Trailing question mark (excluding polite hold phrases like 'bekler misiniz?')
    benign_hold_phrases = (
        "bekler misiniz",
        "kalir misiniz",
        "ayrilmaz misiniz",
        "hatta kalir",
        "hatta bekler",
    )
    if txt.endswith("?") and not any(p in norm for p in benign_hold_phrases):
        return True

    return False


def _evaluate_directory_lookup_turn(
    clean_ai_text: str,
    action_scan_text: str,
    last_user_phrase: str,
    scenario_dir_node: dict,
    allow_dir_tr: bool,
    tenant_id: str,
    current_not_found_count: int,
    has_fixed_transfer_node: bool = False,
    current_agent_id: str = "",
    ai_handoff_depth: int = 0,
) -> dict:
    """Evaluates an AI turn for Smart Directory Lookup (Users, Queues, Ring Groups, Peer AI Agents)
    with configurable retry count, multi-type fallback, and AI->AI loop protection.

    Returns a decision dict:
      {
        "action": "none" | "transfer" | "ai_agent" | "ivr" | "hangup",
        "target": str,
        "not_found_count": int,
        "suppress_transfer": bool,
        "suppress_hangup": bool,
        "matched_name": str,
        "reason": str,
      }
    """
    cnt = max(0, int(current_not_found_count or 0))
    res = {
        "action": "none",
        "target": "",
        "not_found_count": cnt,
        "suppress_transfer": False,
        "suppress_hangup": False,
        "matched_name": "",
        "reason": "",
    }

    dir_cfg = scenario_dir_node if isinstance(scenario_dir_node, dict) else None
    inc_users = (dir_cfg.get("include_users", True) is not False) if dir_cfg else True
    inc_queues = (dir_cfg.get("include_queues", True) is not False) if dir_cfg else True
    inc_rgs = (dir_cfg.get("include_ring_groups", True) is not False) if dir_cfg else True
    inc_ais = (dir_cfg.get("include_ai_agents", True) is not False) if dir_cfg else True
    try:
        max_retries = max(1, min(5, int((dir_cfg or {}).get("max_retries") or 3)))
    except Exception:
        max_retries = 3
    fb_type = str((dir_cfg or {}).get("fallback_type") or "extension").strip().lower()
    fb_target = str((dir_cfg or {}).get("fallback_target") or ("1000" if (dir_cfg and fb_type == "extension") else "")).strip()

    ai_norm = _normalize_tr_directory_text(clean_ai_text)
    low_ai = (clean_ai_text or "").lower()
    has_transfer_verb = any(
        v in low_ai
        for v in ("aktarıyorum", "bağlıyorum", "yönlendiriyorum", "aktaracağım", "bağlayacağım", "yönlendireceğim")
    )
    is_question_offer = (
        "?" in (clean_ai_text or "")
        or "ister misiniz" in low_ai
        or "bağlayayım mı" in low_ai
        or "aktarayım mı" in low_ai
        or "bağlayabilirim" in low_ai
    )
    ai_says_not_found = any(p in ai_norm for p in _DIR_NOT_FOUND_PHRASES)
    ai_says_exhausted = any(p in ai_norm for p in _DIR_RETRY_EXHAUSTED_PHRASES)

    ivr_tag_match = re.search(r"\[ACTION:\s*TRANSFER_IVR:([^\]]+)\]", action_scan_text or "", re.IGNORECASE)
    ai_tag_match = re.search(r"\[ACTION:\s*TRANSFER_AI:([^\]]+)\]", action_scan_text or "", re.IGNORECASE)
    transfer_tag_match = re.search(r"\[ACTION:\s*TRANSFER(?::([+\d\w\-\s()]+))?\]", action_scan_text or "", re.IGNORECASE)

    def _build_fallback_decision(new_cnt: int, why: str) -> dict:
        out = dict(res, not_found_count=new_cnt, reason=why)
        if fb_type == "hangup":
            out["action"] = "hangup"
            out["suppress_transfer"] = True
        elif fb_type == "ivr" and fb_target:
            out["action"] = "ivr"
            out["target"] = fb_target
            out["suppress_transfer"] = True
            out["suppress_hangup"] = True
        elif fb_type == "ai_agent" and fb_target and ai_handoff_depth < 3:
            _ag_fb = _find_ai_agent_by_id_or_name(fb_target, tenant_id=tenant_id, exclude_agent_id=current_agent_id)
            if _ag_fb:
                out["action"] = "ai_agent"
                out["target"] = str(_ag_fb.get("id") or fb_target)
                out["matched_name"] = str(_ag_fb.get("name") or fb_target)
                out["suppress_transfer"] = True
                out["suppress_hangup"] = True
            else:
                out["action"] = "none"
        elif fb_target:
            out["action"] = "transfer"
            out["target"] = fb_target
            out["suppress_hangup"] = True
        else:
            out["action"] = "none"
        return out

    # Case 1: AI explicitly reports the requested person was NOT found in the directory
    if dir_cfg and ai_says_not_found:
        new_cnt = cnt + 1
        if new_cnt < max_retries:
            # Guard: do NOT transfer or hangup prematurely before max_retries is reached!
            return {
                "action": "none",
                "target": "",
                "not_found_count": new_cnt,
                "suppress_transfer": True,
                "suppress_hangup": True,
                "matched_name": "",
                "reason": f"retry_remaining_{new_cnt}_of_{max_retries}",
            }
        # Retries exhausted -> execute configured fallback destination
        return _build_fallback_decision(new_cnt, f"retries_exhausted_{new_cnt}_of_{max_retries}")

    # Case 1b: AI is asking a KVKK/consent, offer, or confirmation question in this turn
    # NEVER transfer or hangup before the customer gets a chance to answer!
    if _is_ai_asking_consent_or_question(clean_ai_text):
        return {
            "action": "none",
            "target": "",
            "not_found_count": cnt,
            "suppress_transfer": True,
            "suppress_hangup": True,
            "matched_name": "",
            "reason": "awaiting_customer_consent_or_answer",
        }

    # Case 2: Explicit [ACTION: TRANSFER_IVR:<wf_id>] emitted by AI
    if ivr_tag_match:
        wf_tgt = ivr_tag_match.group(1).strip() or fb_target
        if dir_cfg and cnt < max_retries - 1 and not ai_says_exhausted:
            # Premature IVR fallback before retry limit
            new_cnt = cnt + 1
            return {
                "action": "none",
                "target": "",
                "not_found_count": new_cnt,
                "suppress_transfer": True,
                "suppress_hangup": True,
                "matched_name": "",
                "reason": f"premature_ivr_suppressed_{new_cnt}_of_{max_retries}",
            }
        return {
            "action": "ivr",
            "target": wf_tgt,
            "not_found_count": max(cnt, max_retries) if dir_cfg else cnt,
            "suppress_transfer": True,
            "suppress_hangup": True,
            "matched_name": "",
            "reason": "explicit_ivr_action",
        }

    # Case 2b: Explicit [ACTION: TRANSFER_AI:<agent_id_or_name>] emitted by AI (with self-transfer & max-3-hop loop guard)
    if ai_tag_match:
        raw_ai_ref = ai_tag_match.group(1).strip()
        if ai_handoff_depth >= 3:
            return {
                "action": "none",
                "target": "",
                "not_found_count": cnt,
                "suppress_transfer": True,
                "suppress_hangup": False,
                "matched_name": "",
                "reason": "ai_handoff_max_depth_reached",
            }
        matched_ag = _find_ai_agent_by_id_or_name(raw_ai_ref, tenant_id=tenant_id, exclude_agent_id=current_agent_id)
        if matched_ag and inc_ais:
            return {
                "action": "ai_agent",
                "target": str(matched_ag.get("id") or raw_ai_ref),
                "not_found_count": 0,
                "suppress_transfer": True,
                "suppress_hangup": True,
                "matched_name": str(matched_ag.get("name") or raw_ai_ref),
                "reason": "explicit_ai_agent_handoff",
            }
        return {
            "action": "none",
            "target": "",
            "not_found_count": cnt,
            "suppress_transfer": True,
            "suppress_hangup": False,
            "matched_name": "",
            "reason": "invalid_or_self_ai_agent_target",
        }

    # Case 3: Real smart directory match (Users, Queues, Ring Groups, Peer AI Agents)
    if (dir_cfg or allow_dir_tr) and ((has_transfer_verb and not is_question_offer) or transfer_tag_match):
        dir_kind, dir_target, dir_name = _resolve_directory_target_from_text(
            clean_ai_text,
            last_user_phrase,
            tenant_id,
            include_users=inc_users,
            include_queues=inc_queues,
            include_ring_groups=inc_rgs,
            include_ai_agents=(inc_ais and ai_handoff_depth < 3),
            exclude_agent_id=current_agent_id,
        )
        if dir_target:
            if dir_kind == "ai_agent":
                return {
                    "action": "ai_agent",
                    "target": dir_target,
                    "not_found_count": 0,
                    "suppress_transfer": True,
                    "suppress_hangup": True,
                    "matched_name": dir_name,
                    "reason": "directory_ai_agent_matched",
                }
            return {
                "action": "transfer",
                "target": dir_target,
                "not_found_count": 0,
                "suppress_transfer": False,
                "suppress_hangup": False,
                "matched_name": dir_name,
                "reason": f"directory_{dir_kind}_matched",
            }

    # Case 4: Spoken transfer without a matched directory name when directory_lookup is active
    if dir_cfg and not transfer_tag_match and has_transfer_verb and not is_question_offer:
        if cnt >= max_retries or (ai_says_exhausted and (cnt + 1) >= max_retries):
            return _build_fallback_decision(max(cnt, max_retries), "spoken_fallback_after_retries")
        if not has_fixed_transfer_node:
            # Do NOT jump straight to fallback on first miss without retries!
            return {
                "action": "none",
                "target": "",
                "not_found_count": cnt,
                "suppress_transfer": True,
                "suppress_hangup": False,
                "matched_name": "",
                "reason": "no_match_no_premature_fallback",
            }

    return res

async def stream_elevenlabs_tts_to_asterisk(
    text: str,
    voice_id: str,
    stability: float,
    similarity: float,
    style: float,
    api_key: str,
    write_queue: asyncio.Queue,
    on_fatal_error=None,
    model_id: str = "eleven_flash_v2_5",
    prev_done: Optional[asyncio.Event] = None,
    my_done: Optional[asyncio.Event] = None,
    is_cancelled=None,
    call_state: Optional[dict] = None,
):
    """Streams ElevenLabs TTS audio into Asterisk write_queue with FIFO sentence ordering and fast 16k->8k resampling."""
    import httpx
    try:
        api_key = str(api_key or "").strip()
        if api_key.startswith("ENC_V1:"):
            try:
                from backend.services.crypto_vault import decrypt_secret
                api_key = str(decrypt_secret(api_key) or "").strip()
            except Exception:
                pass
        if not api_key or not text.strip():
            print("[ElevenLabs Stream WARNING] ElevenLabs API Key veya metin bulunamadı!")
            return
        if callable(is_cancelled) and is_cancelled():
            return
        if not voice_id:
            voice_id = "EXAVITQu4vr4xnSDxMaL"  # Bella default premade
        eff_model = str(model_id or "").strip() or "eleven_flash_v2_5"

        url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/stream?output_format=pcm_16000&optimize_streaming_latency=3"
        headers = {
            "xi-api-key": api_key,
            "Content-Type": "application/json"
        }
        payload = {
            "text": text,
            "model_id": eff_model,
            "voice_settings": {
                "stability": stability,
                "similarity_boost": similarity,
                "style": style
            }
        }

        print(f"[ElevenLabs Stream Start] ({eff_model}) '{text[:30]}...' canlı ses yayını başlatılıyor...")
        raw_16k_buffer = bytearray()
        pcm_8k_buffer = bytearray()
        rv_state = None

        def _downsample_16k_to_8k(buf: bytearray) -> bytes:
            nonlocal rv_state
            usable = (len(buf) // 4) * 4
            if usable <= 0:
                return b""
            block = bytes(buf[:usable])
            del buf[:usable]
            if _audioop is not None:
                try:
                    converted, rv_state = _audioop.ratecv(block, 2, 1, 16000, 8000, rv_state)
                    return converted
                except Exception:
                    pass
            from array import array
            src = array("h")
            src.frombytes(block)
            dst = array("h", ((src[i] + src[i + 1]) >> 1 for i in range(0, len(src), 2)))
            return dst.tobytes()

        async def _flush_ready_frames(flush_all: bool = False):
            if callable(is_cancelled) and is_cancelled():
                pcm_8k_buffer.clear()
                return
            pos = 0
            total = len(pcm_8k_buffer)
            while total - pos >= 320:
                if callable(is_cancelled) and is_cancelled():
                    pcm_8k_buffer.clear()
                    return
                if call_state is not None:
                    call_state["model_is_speaking"] = True
                await write_queue.put(bytes(pcm_8k_buffer[pos:pos + 320]))
                pos += 320
            if pos > 0:
                del pcm_8k_buffer[:pos]
            if flush_all and pcm_8k_buffer:
                if not (callable(is_cancelled) and is_cancelled()):
                    if call_state is not None:
                        call_state["model_is_speaking"] = True
                    await write_queue.put(bytes(pcm_8k_buffer).ljust(320, b"\x00"))
                pcm_8k_buffer.clear()

        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code != 200:
                    error_body = await response.aread()
                    err_str = error_body.decode(errors='ignore')
                    print(f"[ElevenLabs Stream Error] Status {response.status_code}: {err_str}")
                    if response.status_code in (401, 402, 403) and callable(on_fatal_error):
                        try:
                            on_fatal_error(response.status_code)
                        except Exception:
                            pass
                    try:
                        from backend.services.notification_service import trigger_notification_bg
                        trigger_notification_bg(
                            "ai_provider_error_or_quota",
                            f"ElevenLabs TTS Bağlantı / Kota Sorunu (HTTP {response.status_code})",
                            f"ElevenLabs ses sentezleme (TTS) servisi yanıt vermedi veya kredi kotası doldu.\nDurum Kodu: {response.status_code}\nDetay: {err_str[:220]}",
                            severity="critical"
                        )
                    except Exception:
                        pass
                    return

                async for chunk in response.aiter_bytes():
                    if callable(is_cancelled) and is_cancelled():
                        return
                    if not chunk:
                        continue
                    raw_16k_buffer.extend(chunk)
                    ds = _downsample_16k_to_8k(raw_16k_buffer)
                    if ds:
                        pcm_8k_buffer.extend(ds)
                    if prev_done is None or prev_done.is_set():
                        await _flush_ready_frames(flush_all=False)

        if prev_done is not None and not prev_done.is_set():
            await prev_done.wait()
        await _flush_ready_frames(flush_all=True)

        print(f"[ElevenLabs Stream Finish] '{text[:30]}...' canlı yayını tamamlandı.")
    except Exception as e:
        print(f"[ElevenLabs Stream Exception] {e}")
        try:
            from backend.services.notification_service import trigger_notification_bg
            trigger_notification_bg(
                "ai_provider_error_or_quota",
                "ElevenLabs TTS Bağlantı Hatası",
                f"ElevenLabs TTS canlı ses akışı sırasında bağlantı hatası oluştu: {str(e)}",
                severity="critical"
            )
        except Exception:
            pass
    finally:
        if my_done is not None:
            my_done.set()

async def execute_async_tool_and_feed_context(
    tool_name: str,
    args_dict: dict,
    call_id: str,
    gemini_ws: any,
    tenant_id: str = "tenant-default",
    ai_agent: Optional[dict] = None,
    ws_send_lock: Optional[asyncio.Lock] = None,
):
    """Executes background tools asynchronously (appointments, CRM query, custom APIs, MCP tools, webhooks) and feeds results back to Gemini Live."""
    async def _send_ws(payload_obj: dict):
        if not gemini_ws:
            return
        raw_txt = json.dumps(payload_obj)
        if ws_send_lock is not None:
            async with ws_send_lock:
                await gemini_ws.send(raw_txt)
        else:
            await gemini_ws.send(raw_txt)

    try:
        tool_result = ""
        print(f"[Async Tool Engine] Executing '{tool_name}' with args: {args_dict}")

        # Optional Tool Filler Speech while slow external HTTP/DB/MCP tool executes
        if isinstance(ai_agent, dict) and ai_agent.get("tool_filler_enabled"):
            filler_txt = str(ai_agent.get("tool_filler_text") or "Bir saniye lütfen, sistemden kontrol ediyorum...").strip()
            if filler_txt and gemini_ws:
                try:
                    await _send_ws({
                        "clientContent": {
                            "turns": [{"role": "user", "parts": [{"text": f"[SİSTEM NOTU: Araç çalışırken bekleme boşluğu olmasın diye müşteriye çok kısa şunu söyle: \"{filler_txt}\"]"}]}],
                            "turnComplete": True,
                        }
                    })
                except Exception:
                    pass
        
        if tool_name in ["randevu_olustur", "book_appointment", "create_appointment"]:
            date_val = str(args_dict.get("date") or args_dict.get("tarih") or datetime.datetime.now().strftime("%Y-%m-%d")).strip()
            time_val = str(args_dict.get("time") or args_dict.get("saat") or "14:00").strip()
            customer_val = str(args_dict.get("customer_name") or args_dict.get("isim") or "Müşteri").strip()
            phone_val = str(args_dict.get("phone") or args_dict.get("telefon") or args_dict.get("customer_phone") or "Bilinmiyor").strip()

            from backend.database.config import AsyncSessionLocal as _ToolAsyncSessionLocal
            from backend.database.models import Appointment

            try:
                appt_dt = datetime.datetime.strptime(f"{date_val} {time_val}", "%Y-%m-%d %H:%M")
            except Exception:
                appt_dt = datetime.datetime.utcnow()

            async with _ToolAsyncSessionLocal() as session:
                new_app = Appointment(
                    tenant_id=tenant_id,
                    customer_name=customer_val,
                    customer_phone=phone_val,
                    appointment_time=appt_dt,
                    status="confirmed",
                    notes=f"Gemini Live AI Ajan Randevusu (Call ID: {call_id})"
                )
                session.add(new_app)
                await session.commit()
            tool_result = f"Randevu Başarıyla Kaydedildi! Tarih: {date_val}, Saat: {time_val}, İsim: {customer_val}."

        elif tool_name in ["musteri_sorgula", "fetch_crm_contact"]:
            phone_val = str(args_dict.get("phone") or args_dict.get("telefon") or "").strip()
            phone_digits = "".join(ch for ch in phone_val if ch.isdigit())
            last_10 = phone_digits[-10:] if len(phone_digits) >= 10 else phone_digits
            from backend.database.config import AsyncSessionLocal as _ToolAsyncSessionLocal
            from backend.database.models import Contact
            from sqlalchemy import select, or_

            found_parts = []
            async with _ToolAsyncSessionLocal() as session:
                q_c = select(Contact)
                if tenant_id in ("", "default", "tenant-default"):
                    q_c = q_c.where(or_(Contact.tenant_id.in_(["tenant-default", "default"]), Contact.tenant_id.is_(None)))
                else:
                    q_c = q_c.where(Contact.tenant_id == tenant_id)
                res = await session.execute(q_c)
                for c in res.scalars().all():
                    c_digits = "".join(ch for ch in str(c.phone_number or "") if ch.isdigit())
                    if c_digits and (c_digits == phone_digits or (len(last_10) >= 7 and c_digits.endswith(last_10))):
                        full_n = f"{c.first_name or ''} {c.last_name or ''}".strip() or "Kayıtlı Kişi"
                        found_parts.append(
                            f"Yerel Rehber Kaydı: {full_n}, Telefon: {c.phone_number or '-'}, E-Posta: {c.email or '-'}"
                        )
                        break

            try:
                st = load_settings()
                for ag in st.get("ai_agents", []):
                    if ag.get("crm_enabled", True) and ag.get("crm_api_url"):
                        crm_url = (
                            str(ag.get("crm_api_url"))
                            .replace("{caller}", phone_val)
                            .replace("{caller_clean}", phone_digits)
                            .replace("{phone}", phone_digits)
                            .replace("{last10}", last_10)
                            .replace("{call_id}", str(call_id or ""))
                        )
                        headers = {"Accept": "application/json"}
                        auth_t = str(ag.get("crm_auth_type") or "none").lower()
                        auth_tok = str(ag.get("crm_auth_token") or "").strip()
                        if auth_t == "bearer" and auth_tok:
                            headers["Authorization"] = f"Bearer {auth_tok}"
                        elif auth_t == "api_key" and auth_tok:
                            headers[str(ag.get("crm_auth_header_name") or "X-API-Key")] = auth_tok
                        import httpx
                        from backend.services.auth_service import validate_outbound_url
                        ok_crm, err_crm = validate_outbound_url(crm_url, allow_private=True)
                        if not ok_crm:
                            print(f"[Async Tool CRM SSRF Blocked]: {err_crm}")
                            break
                        verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
                        async with httpx.AsyncClient(timeout=4.0, verify=verify_tls) as client:
                            if str(ag.get("crm_api_method") or "GET").upper() == "POST":
                                resp = await client.post(crm_url, json={"caller": phone_val, "caller_clean": phone_digits, "call_id": call_id}, headers=headers)
                            else:
                                resp = await client.get(crm_url, headers=headers)
                            if resp.status_code < 400:
                                found_parts.append(f"Harici CRM Yanıtı: {resp.text[:600]}")
                        break
            except Exception as e_crm_tool:
                print(f"[Async Tool CRM Error]: {e_crm_tool}")

            if found_parts:
                tool_result = " | ".join(found_parts)
            else:
                tool_result = f"Telefon numarası ({phone_val}) için CRM'de kayıt bulunamadı."
                    
        elif tool_name in ["bilgi_bankasi_ara", "search_knowledge_base", "rag_search"]:
            q_val = str(args_dict.get("query") or args_dict.get("sorgu") or args_dict.get("q") or "").strip()
            if q_val:
                import unicodedata
                from backend.services.rag_service import query_vector_search
                raw_rag = await query_vector_search(q_val, limit=3, tenant_id=tenant_id)
                # Normalize PDF ligatures (ﬁ->fi, ﬂ->fl) and keep live audio context compact to avoid vocal drift
                norm_rag = unicodedata.normalize("NFKC", str(raw_rag or "")).strip()
                tool_result = norm_rag[:1400] + ("..." if len(norm_rag) > 1400 else "")
            else:
                tool_result = "Arama terimi belirtilmedi."

        elif tool_name in ["eposta_gonder", "send_email", "mail_gonder"]:
            from backend.services.tool_executor import execute_send_email
            em_res = await execute_send_email(
                call_id=call_id,
                to_email=str(args_dict.get("to") or args_dict.get("to_email") or args_dict.get("alici") or "").strip(),
                subject=str(args_dict.get("subject") or args_dict.get("konu") or "").strip(),
                body=str(args_dict.get("body") or args_dict.get("icerik") or args_dict.get("message") or args_dict.get("mesaj") or "").strip(),
                cc_emails=str(args_dict.get("cc") or args_dict.get("cc_emails") or "").strip(),
                ai_agent=ai_agent,
                extra_args=args_dict,
            )
            em_ok = em_res.get("status") == "success"
            tool_result = em_res.get("message") or ("E-posta başarıyla gönderildi." if em_ok else "E-posta gönderilemedi.")
            print(f"[Async Tool Engine] Tool '{tool_name}' executed (ok={em_ok}). Result: {tool_result}")
            # On success, do NOT send unclosed clientContent(turnComplete=False) — Gemini already spoke its confirmation
            # and an unclosed clientContent turn can stall server-side VAD on subsequent realtimeInput audio!
            if gemini_ws and not em_ok:
                err_msg = {
                    "clientContent": {
                        "turns": [
                            {
                                "role": "user",
                                "parts": [
                                    {
                                        "text": "[SYSTEM TOOL RESULT - EPOSTA_GONDER]: E-posta gönderiminde geçici teknik sorun oluştu. Müşteriye bilgilerinin kaydedildiğini ve ekibin dönüş yapacağını kısaca belirt."
                                    }
                                ],
                            }
                        ],
                        "turnComplete": True,
                    }
                }
                await _send_ws(err_msg)
            return

        elif tool_name in ["webhook_tetikle", "trigger_webhook"]:
            url = args_dict.get("url")
            if url:
                import httpx
                from backend.services.auth_service import validate_outbound_url
                ok_wh, err_wh = validate_outbound_url(str(url), allow_private=False)
                if not ok_wh:
                    tool_result = f"Webhook güvenlik politikası tarafından engellendi: {err_wh}"
                else:
                    async with httpx.AsyncClient(timeout=5, verify=True) as client:
                        resp = await client.post(url, json={"call_id": call_id, "args": args_dict})
                        tool_result = f"Webhook Başarılı. Yanıt: {resp.text[:100]}"
            else:
                tool_result = "Webhook URL belirtilmedi."
        elif str(tool_name or "").startswith("mcp_"):
            # Model Context Protocol (MCP) JSON-RPC Tool Server Invocation
            if isinstance(ai_agent, dict) and ai_agent.get("mcp_enabled"):
                from backend.services.mcp_client_service import call_mcp_tool
                _ok_mcp, _mcp_res = await call_mcp_tool(ai_agent.get("mcp_servers") or [], tool_name, args_dict)
                tool_result = _mcp_res
            else:
                tool_result = "MCP entegrasyonu bu AI temsilcisinde aktif değil."
        else:
            # Universal Custom API Execution (custom_api_<id> or matching custom API name)
            _custom_handled = False
            try:
                from backend.services.tool_executor import execute_custom_api
                st_ca = load_settings()
                c_apis = st_ca.get("custom_apis", []) or []
                is_ca_match = str(tool_name or "").startswith("custom_api_") or any(
                    str(a.get("id") or "") == str(tool_name or "") or str(a.get("name") or "").lower() == str(tool_name or "").lower()
                    for a in c_apis if isinstance(a, dict) and a.get("is_active", True)
                )
                if is_ca_match:
                    ca_name = tool_name
                    if not str(ca_name).startswith("custom_api_"):
                        m_api = next((a for a in c_apis if isinstance(a, dict) and str(a.get("name") or "").lower() == str(tool_name or "").lower()), None)
                        if m_api and m_api.get("id"):
                            ca_name = f"custom_api_{m_api['id']}"
                    clean_ca_args = {k: v for k, v in (args_dict or {}).items() if k != "name"}
                    ca_res = await execute_custom_api(ca_name, clean_ca_args)
                    tool_result = json.dumps(ca_res, ensure_ascii=False)[:1200] if isinstance(ca_res, (dict, list)) else str(ca_res)[:1200]
                    _custom_handled = True
            except Exception as e_ca:
                tool_result = f"Özel API çağrısı sırasında hata oluştu: {e_ca}"
                _custom_handled = True
            if not _custom_handled:
                tool_result = f"İşlem '{tool_name}' başarıyla yürütüldü."
            
        print(f"[Async Tool Engine] Tool '{tool_name}' executed. Result: {tool_result}")
        
        tool_injection_msg = {
            "clientContent": {
                "turns": [
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": f"[SYSTEM TOOL RESULT - {tool_name.upper()}]: {tool_result}. Lütfen bu bilgiyi müşteriye doğal ses tonunla bildir."
                            }
                        ]
                    }
                ],
                "turnComplete": True
            }
        }
        await _send_ws(tool_injection_msg)
    except Exception as te:
        if "1000 (OK)" not in str(te) and "closed" not in str(te).lower():
            print(f"[Async Tool Engine Error]: {te}")

async def query_non_gemini_llm(llm_provider: str, model_name: str, system_prompt: str, user_text: str, settings_data: dict) -> str:
    """Queries OpenAI, Groq, or Anthropic REST APIs directly for non-Gemini LLM providers."""
    import httpx
    ai_providers = settings_data.get("ai_providers", {})
    
    if llm_provider == "groq":
        api_key = ai_providers.get("groq_api_key") or os.getenv("GROQ_API_KEY", "")
        if not api_key:
            return "Groq API anahtarı sistemde tanımlı değil."
        url = "https://api.groq.com/openai/v1/chat/completions"
        model = model_name if ("llama" in model_name or "mixtral" in model_name) else "llama-3.3-70b-versatile"
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_text}
            ],
            "temperature": 0.7,
            "max_tokens": 300
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    return data["choices"][0]["message"]["content"]
                else:
                    print(f"[Groq LLM Error] {resp.status_code}: {resp.text}")
                    return "Groq servisine ulaşılamadı."
        except Exception as e:
            print(f"[Groq LLM Exception] {e}")
            return "Groq bağlantı hatası."

    elif llm_provider == "openai":
        api_key = ai_providers.get("openai_api_key") or os.getenv("OPENAI_API_KEY", "")
        if not api_key:
            return "OpenAI API anahtarı sistemde tanımlı değil."
        url = "https://api.openai.com/v1/chat/completions"
        model = model_name if "gpt" in model_name else "gpt-4o-mini"
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_text}
            ],
            "temperature": 0.7,
            "max_tokens": 300
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    return data["choices"][0]["message"]["content"]
                else:
                    print(f"[OpenAI LLM Error] {resp.status_code}: {resp.text}")
                    return "OpenAI servisine ulaşılamadı."
        except Exception as e:
            print(f"[OpenAI LLM Exception] {e}")
            return "OpenAI bağlantı hatası."

    elif llm_provider == "anthropic":
        api_key = ai_providers.get("anthropic_api_key") or os.getenv("ANTHROPIC_API_KEY", "")
        if not api_key:
            return "Anthropic API anahtarı sistemde tanımlı değil."
        url = "https://api.anthropic.com/v1/messages"
        model = model_name if "claude" in model_name else "claude-3-5-sonnet-20241022"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        }
        payload = {
            "model": model,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_text}],
            "max_tokens": 300
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code == 200:
                    data = resp.json()
                    return data["content"][0]["text"]
                else:
                    print(f"[Anthropic LLM Error] {resp.status_code}: {resp.text}")
                    return "Anthropic servisine ulaşılamadı."
        except Exception as e:
            print(f"[Anthropic LLM Exception] {e}")
            return "Anthropic bağlantı hatası."

    return ""

async def get_call_did(call_id: str) -> str:
    """Queries the database to get the dialed DID number for this call."""
    try:
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, call_id)
            if db_call and db_call.callee_number:
                return db_call.callee_number
    except Exception as e:
        print(f"Error querying call DID from DB: {e}")
    return "s"

def _create_default_flow_vars(call_id: str = "", did: str = "", caller_number: str = "") -> dict:
    c_num = str(caller_number or "").strip()
    d_num = str(did or "").strip()
    cid = str(call_id or "").strip()
    return {
        "call_id": cid,
        "cagri_id": cid,
        "did": d_num,
        "aranan_hat": d_num,
        "caller_number": c_num,
        "arayan_numara": c_num,
        "dtmf_input": "",
        "tuslanan_numara": "",
        "input_length": 0,
        "api_number": "",
        "api_numara": "",
        "target_number": "",
        "api_message": "",
        "api_mesaj": "",
        "api_status": 0,
        "api_response": {},
        "loop_counts": {},
        "retry_counts": {},
        "visited_workflows": set(),
    }


def _render_flow_vars(template_str: str, flow_vars: dict) -> str:
    if not template_str or not isinstance(template_str, str):
        return ""
    if not flow_vars or not isinstance(flow_vars, dict):
        return template_str
    out = template_str
    replacements = {
        "tuslanan_numara": str(flow_vars.get("tuslanan_numara") or flow_vars.get("dtmf_input") or ""),
        "dtmf_input": str(flow_vars.get("dtmf_input") or flow_vars.get("tuslanan_numara") or ""),
        "dtmf": str(flow_vars.get("dtmf_input") or flow_vars.get("tuslanan_numara") or ""),
        "input": str(flow_vars.get("dtmf_input") or flow_vars.get("tuslanan_numara") or ""),
        "arayan_numara": str(flow_vars.get("arayan_numara") or flow_vars.get("caller_number") or ""),
        "caller_number": str(flow_vars.get("caller_number") or flow_vars.get("arayan_numara") or ""),
        "caller": str(flow_vars.get("caller_number") or flow_vars.get("arayan_numara") or ""),
        "aranan_hat": str(flow_vars.get("aranan_hat") or flow_vars.get("did") or ""),
        "did": str(flow_vars.get("did") or flow_vars.get("aranan_hat") or ""),
        "cagri_id": str(flow_vars.get("cagri_id") or flow_vars.get("call_id") or ""),
        "call_id": str(flow_vars.get("call_id") or flow_vars.get("cagri_id") or ""),
        "api_numara": str(flow_vars.get("api_numara") or flow_vars.get("api_number") or ""),
        "api_number": str(flow_vars.get("api_number") or flow_vars.get("api_numara") or ""),
        "target_number": str(flow_vars.get("target_number") or flow_vars.get("api_numara") or ""),
        "api_mesaj": str(flow_vars.get("api_mesaj") or flow_vars.get("api_message") or ""),
        "api_message": str(flow_vars.get("api_message") or flow_vars.get("api_mesaj") or ""),
    }
    for k, v in replacements.items():
        out = out.replace(f"{{{{{k}}}}}", v).replace(f"{{{k}}}", v)
    return out


def _extract_json_path(obj: any, path_str: str) -> any:
    if obj is None or not path_str:
        return None
    parts = [p.strip() for p in str(path_str).split(".") if p.strip()]
    cur = obj
    for p in parts:
        if isinstance(cur, dict):
            if p in cur:
                cur = cur[p]
            else:
                p_low = p.lower()
                matched_k = next((k for k in cur.keys() if str(k).lower() == p_low), None)
                if matched_k is not None:
                    cur = cur[matched_k]
                else:
                    return None
        elif isinstance(cur, list) and p.isdigit():
            idx = int(p)
            if 0 <= idx < len(cur):
                cur = cur[idx]
            else:
                return None
        else:
            return None
    return cur


def _smart_extract_phone_and_msg(resp_data: any, resp_text: str, response_key: str = "", response_tts_key: str = "") -> tuple[str, str]:
    extracted_phone = ""
    extracted_msg = ""

    if isinstance(resp_data, dict):
        if response_key and response_key.strip().lower() not in ("auto", "otomatik"):
            val = _extract_json_path(resp_data, response_key.strip())
            if val is not None and str(val).strip():
                extracted_phone = str(val).strip()

        if not extracted_phone:
            common_phone_keys = [
                "target_number", "number", "phone", "phone_number", "telefon", "tel",
                "gsm", "mobile", "extension", "dahili", "agent_ext", "hedef_numara",
                "numara", "kurye_tel", "hedef", "transfer_to", "destination",
                "data.target_number", "data.number", "data.phone", "data.telefon",
                "result.target_number", "result.number", "result.phone",
            ]
            for ck in common_phone_keys:
                val = _extract_json_path(resp_data, ck)
                if val is not None and str(val).strip() and not isinstance(val, (dict, list)):
                    cand = str(val).strip()
                    if re.search(r"\d{3,}", cand):
                        extracted_phone = cand
                        break

        if response_tts_key and response_tts_key.strip():
            m_val = _extract_json_path(resp_data, response_tts_key.strip())
            if m_val is not None and str(m_val).strip():
                extracted_msg = str(m_val).strip()

        if not extracted_msg:
            for mk in ("message", "mesaj", "tts_text", "aciklama", "announcement", "data.message", "data.mesaj"):
                m_val = _extract_json_path(resp_data, mk)
                if m_val is not None and isinstance(m_val, str) and m_val.strip():
                    extracted_msg = m_val.strip()
                    break

    if not extracted_phone and resp_text:
        clean_txt = str(resp_text).strip().strip('"').strip("'")
        if re.match(r"^\+?\d[\d\s\-]{2,16}$", clean_txt):
            extracted_phone = re.sub(r"[^\d+]", "", clean_txt)

    if extracted_phone:
        extracted_phone = re.sub(r"[^\d+*#]", "", extracted_phone)

    return extracted_phone, extracted_msg


def _evaluate_compare_node(node: dict, flow_vars: dict) -> tuple[bool, str]:
    ef = node.get("extra_fields") if isinstance(node.get("extra_fields"), dict) else {}
    src_key = str(ef.get("source") or node.get("variable") or "tuslanan_numara").strip().lower()
    operator = str(ef.get("operator") or node.get("operator") or "equals").strip().lower()
    raw_target = str(node.get("value") if node.get("value") is not None else (ef.get("target_value") or "")).strip()
    target_val = _render_flow_vars(raw_target, flow_vars)

    if src_key in ("tuslanan_numara", "dtmf_input", "dtmf", "input", "digit"):
        left_val = str(flow_vars.get("tuslanan_numara") or flow_vars.get("dtmf_input") or "")
    elif src_key in ("api_numara", "api_number", "target_number"):
        left_val = str(flow_vars.get("api_numara") or flow_vars.get("api_number") or "")
    elif src_key in ("api_mesaj", "api_message"):
        left_val = str(flow_vars.get("api_mesaj") or flow_vars.get("api_message") or "")
    elif src_key in ("arayan_numara", "caller_number", "caller"):
        left_val = str(flow_vars.get("arayan_numara") or flow_vars.get("caller_number") or "")
    elif src_key in ("aranan_hat", "did"):
        left_val = str(flow_vars.get("aranan_hat") or flow_vars.get("did") or "")
    elif src_key in ("input_length", "hane_uzunlugu", "length"):
        left_val = str(len(str(flow_vars.get("tuslanan_numara") or flow_vars.get("dtmf_input") or "")))
    else:
        left_val = str(flow_vars.get(src_key) or "")

    left_s = left_val.strip()
    right_s = target_val.strip()

    matched = False
    if operator in ("equals", "==", "eq", "esittir"):
        matched = (left_s.lower() == right_s.lower())
    elif operator in ("not_equals", "!=", "neq", "esit_degildir"):
        matched = (left_s.lower() != right_s.lower())
    elif operator in ("starts_with", "ile_baslar"):
        matched = bool(right_s) and left_s.lower().startswith(right_s.lower())
    elif operator in ("ends_with", "ile_biter"):
        matched = bool(right_s) and left_s.lower().endswith(right_s.lower())
    elif operator in ("contains", "icerir"):
        matched = bool(right_s) and (right_s.lower() in left_s.lower())
    elif operator in ("length_equals", "hane_esittir"):
        try:
            matched = (len(left_s) == int(right_s))
        except Exception:
            matched = False
    elif operator in ("greater_than", ">", "buyuktur"):
        try:
            matched = float(left_s or 0) > float(right_s or 0)
        except Exception:
            matched = False
    elif operator in ("less_than", "<", "kucuktur"):
        try:
            matched = float(left_s or 0) < float(right_s or 0)
        except Exception:
            matched = False
    elif operator in ("not_empty", "dolu"):
        matched = bool(left_s)
    elif operator in ("is_empty", "bos"):
        matched = not bool(left_s)
    else:
        matched = (left_s.lower() == right_s.lower())

    summary = f"{src_key} ('{left_s}') {operator} '{right_s}' -> {'EVET (True)' if matched else 'HAYIR (False)'}"
    return matched, summary


async def _execute_http_request_node(node: dict, flow_vars: dict) -> tuple[str, dict]:
    """Executes the Web Service / Script (http_request) node and updates flow_vars with returned phone/message."""
    import httpx
    ef = node.get("extra_fields") if isinstance(node.get("extra_fields"), dict) else {}
    raw_url = str(node.get("value") or ef.get("url") or "").strip()
    resolved_url = _render_flow_vars(raw_url, flow_vars)
    if resolved_url.startswith("/"):
        resolved_url = f"http://127.0.0.1:8000{resolved_url}"
    method = str(ef.get("method") or "POST").upper().strip()
    response_key = str(ef.get("response_key") or "target_number").strip()
    response_tts_key = str(ef.get("response_tts_key") or "message").strip()
    timeout_sec = max(1.0, min(20.0, float(ef.get("timeout_seconds") or 5.0)))
    require_phone = ef.get("require_phone", True) is not False

    headers = {"Accept": "application/json", "User-Agent": "AIDA-CallFlow-WebService/2.5"}
    auth_token = _render_flow_vars(str(ef.get("auth_token") or "").strip(), flow_vars)
    auth_header = str(ef.get("auth_header") or "Authorization").strip() or "Authorization"
    if auth_token:
        if auth_header.lower() == "authorization" and not auth_token.lower().startswith(("bearer ", "basic ")):
            headers["Authorization"] = f"Bearer {auth_token}"
        else:
            headers[auth_header] = auth_token

    raw_headers_json = str(ef.get("headers_json") or "").strip()
    if raw_headers_json:
        try:
            parsed_h = json.loads(_render_flow_vars(raw_headers_json, flow_vars))
            if isinstance(parsed_h, dict):
                for hk, hv in parsed_h.items():
                    if hk and hv is not None:
                        headers[str(hk)] = str(hv)
        except Exception:
            pass

    default_body_tpl = json.dumps({
        "arayan_numara": "{{arayan_numara}}",
        "tuslanan_numara": "{{tuslanan_numara}}",
        "aranan_hat": "{{aranan_hat}}",
        "cagri_id": "{{cagri_id}}"
    }, ensure_ascii=False)
    raw_body_tpl = str(ef.get("body_template") or default_body_tpl).strip()
    rendered_body_str = _render_flow_vars(raw_body_tpl, flow_vars)
    parsed_body = None
    try:
        parsed_body = json.loads(rendered_body_str)
    except Exception:
        parsed_body = {
            "arayan_numara": flow_vars.get("arayan_numara", ""),
            "tuslanan_numara": flow_vars.get("tuslanan_numara", ""),
            "aranan_hat": flow_vars.get("aranan_hat", ""),
            "cagri_id": flow_vars.get("cagri_id", ""),
            "raw_payload": rendered_body_str,
        }

    trace_info = {
        "url": resolved_url,
        "method": method,
        "request_body": parsed_body,
        "response_key": response_key,
        "http_status": 0,
        "extracted_phone": "",
        "extracted_message": "",
        "response_preview": "",
        "error": "",
    }

    if not resolved_url:
        trace_info["error"] = "Web Servis URL adresi boş"
        return "error", trace_info

    try:
        verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
        async with httpx.AsyncClient(timeout=timeout_sec, verify=verify_tls) as client:
            if method == "GET":
                q_params = parsed_body if isinstance(parsed_body, dict) else {}
                resp = await client.get(resolved_url, headers=headers, params=q_params)
            else:
                headers["Content-Type"] = "application/json"
                resp = await client.request(method, resolved_url, headers=headers, json=parsed_body)

            trace_info["http_status"] = resp.status_code
            resp_text = resp.text or ""
            trace_info["response_preview"] = resp_text[:600]
            try:
                resp_json = resp.json()
            except Exception:
                resp_json = None

            flow_vars["api_status"] = resp.status_code
            flow_vars["api_response"] = resp_json if isinstance(resp_json, dict) else {"raw": resp_text[:500]}

            if 200 <= resp.status_code < 400:
                ext_phone, ext_msg = _smart_extract_phone_and_msg(resp_json, resp_text, response_key, response_tts_key)
                trace_info["extracted_phone"] = ext_phone
                trace_info["extracted_message"] = ext_msg
                if ext_phone:
                    flow_vars["api_numara"] = ext_phone
                    flow_vars["api_number"] = ext_phone
                    flow_vars["target_number"] = ext_phone
                if ext_msg:
                    flow_vars["api_mesaj"] = ext_msg
                    flow_vars["api_message"] = ext_msg

                if ext_phone or not require_phone:
                    return "success", trace_info
                trace_info["error"] = f"HTTP {resp.status_code} döndü ancak '{response_key}' alanında geçerli bir telefon numarası bulunamadı."
                return "error", trace_info
            else:
                trace_info["error"] = f"HTTP {resp.status_code} hatası"
                return "error", trace_info
    except Exception as exc:
        trace_info["error"] = f"Bağlantı / Zaman aşımı hatası: {str(exc)}"
        return "error", trace_info


async def _execute_whatsapp_notify_node(node: dict, flow_vars: dict) -> dict:
    """Dispatches an automated WhatsApp message mid-call using configured WhatsApp Cloud API settings."""
    ef = node.get("extra_fields") if isinstance(node.get("extra_fields"), dict) else {}
    raw_to = str(ef.get("recipient") or "{{arayan_numara}}").strip()
    to_phone = _render_flow_vars(raw_to, flow_vars)
    msg_body = _render_flow_vars(str(node.get("value") or "").strip(), flow_vars)
    clean_digits = re.sub(r"\D", "", to_phone)
    if clean_digits.startswith("0") and len(clean_digits) == 11:
        clean_digits = "90" + clean_digits[1:]
    elif len(clean_digits) == 10 and clean_digits.startswith("5"):
        clean_digits = "90" + clean_digits
    if not clean_digits or not msg_body:
        return {"sent": False, "to": clean_digits, "message": msg_body, "reason": "Numara veya mesaj boş"}
    try:
        from backend.services.whatsapp_service import send_whatsapp_message
        asyncio.create_task(send_whatsapp_message(clean_digits, msg_body))
        return {"sent": True, "to": clean_digits, "message": msg_body}
    except Exception as e_wa:
        return {"sent": False, "to": clean_digits, "message": msg_body, "reason": str(e_wa)}


def _describe_workflow_target_node(target_node: dict, settings: dict) -> tuple[str, str, str]:
    """Returns (target_type, target_value, human_readable_label) for a CallFlow node."""
    if not target_node or not isinstance(target_node, dict):
        return ("unknown", "", "Belirtilmemiş Hedef")
    ntype = str(target_node.get("type") or "").lower()
    val = str(
        target_node.get("value")
        or target_node.get("target")
        or (target_node.get("data", {}).get("target") if isinstance(target_node.get("data"), dict) else "")
        or ""
    ).strip()
    title = str(target_node.get("title") or "").strip()
    ef = target_node.get("extra_fields") if isinstance(target_node.get("extra_fields"), dict) else {}

    if ntype == "menu":
        return ("menu", str(target_node.get("id") or ""), title or "Alt Menü")
    if ntype == "user_input":
        return ("user_input", str(target_node.get("id") or ""), title or "Tuşlama Al (Digit)")
    if ntype == "http_request":
        return ("http_request", val, title or "Web Servis / Script (API)")
    if ntype == "compare":
        return ("compare", val, title or "Karşılaştırma (Koşul)")
    if ntype == "loop":
        return ("loop", val, title or "Döngü / Sayaç")
    if ntype == "tts":
        return ("tts", val, title or "Dinamik Sesli Okuma (TTS)")
    if ntype == "whatsapp_notify":
        return ("whatsapp_notify", val, title or "WhatsApp Bildirim")
    if ntype == "hangup":
        return ("hangup", "hangup", title or "Çağrıyı Sonlandır")
    if ntype in ("ai", "ai_agent"):
        ai_agents = settings.get("ai_agents", [])
        ag = next((a for a in ai_agents if str(a.get("id")) == val), None)
        ag_name = (ag.get("name") if ag else "") or title or "AI Asistan"
        return ("ai_agent", val, f"AI: {ag_name}")
    if ntype in ("transfer", "extension", "user", "queue", "ring_group", "agent_transfer"):
        t_type = str(ef.get("transfer_type") or "").lower()
        if t_type == "call_flow":
            wfs = settings.get("workflows", [])
            wf_m = next((w for w in wfs if str(w.get("id")) == val), None)
            wf_nm = (wf_m.get("name") if wf_m else "") or val or "Alt Arama Akışı"
            return ("call_flow", val, f"Akış: {wf_nm}")
        if t_type == "api_dynamic":
            t_id = str(ef.get("trunk_id") or "Otomatik Trunk")
            return ("api_dynamic", "{{api_numara}}", f"API Numarası ({t_id})")
        all_queues = settings.get("queues", [])
        all_ring_groups = settings.get("ring_groups", [])
        all_users = settings.get("users", [])
        rg_match = next(
            (rg for rg in all_ring_groups if str(rg.get("extension")) == val or str(rg.get("id")) == val or str(rg.get("name")) == val),
            None,
        )
        if ntype == "ring_group" or t_type == "ring_group" or rg_match:
            rg_ext = str(rg_match.get("extension") or val) if rg_match else val
            rg_name = str(rg_match.get("name") or "Çalma Grubu") if rg_match else "Çalma Grubu"
            return ("ring_group", rg_ext, f"{rg_ext} - {rg_name}")
        q_match = next(
            (q for q in all_queues if str(q.get("extension")) == val or str(q.get("id")) == val or str(q.get("name")) == val),
            None,
        )
        if q_match:
            q_ext = str(q_match.get("extension") or val)
            q_name = str(q_match.get("name") or "Kuyruk")
            return ("queue", q_ext, f"{q_ext} - {q_name}")
        u_match = next(
            (u for u in all_users if str(u.get("extension")) == val or str(u.get("id")) == val),
            None,
        )
        if u_match:
            u_ext = str(u_match.get("extension") or val)
            u_name = str(u_match.get("full_name") or u_match.get("username") or "Abone")
            return ("extension", u_ext, f"{u_ext} - {u_name}")
        return ("transfer", val, f"{title}: {val}" if (title and val) else (val or title or "Transfer"))
    return (ntype or "step", val, title or val or "Sonraki Adım")


def _resolve_terminal_workflow_node(node: dict, settings: dict, flow_vars: dict = None) -> dict:
    """Converts a terminal CallFlow node (transfer/queue/ai/hangup) into a route_action dict."""
    if not node or not isinstance(node, dict):
        return None
    ntype = str(node.get("type", "")).lower()
    all_queues = settings.get("queues", [])
    all_ring_groups = settings.get("ring_groups", [])
    fv = flow_vars if isinstance(flow_vars, dict) else {}

    if ntype in ["transfer", "extension", "user", "queue", "ring_group", "agent_transfer"]:
        extra = node.get("extra_fields") if isinstance(node.get("extra_fields"), dict) else {}
        t_type = str(extra.get("transfer_type") or "").lower()
        raw_val = node.get("value") or node.get("target") or (node.get("data", {}).get("target") if isinstance(node.get("data"), dict) else None)
        val = _render_flow_vars(str(raw_val or "").strip(), fv)

        # 1. Sub-CallFlow Transfer (Başka Bir Arama Akışına Bağla)
        if t_type == "call_flow":
            return {
                "action": "sub_workflow",
                "workflow_id": str(raw_val or "").strip(),
            }

        # 2. Dynamic API Phone Transfer (Web Servis / API'den Dönen Numaraya Trunk İle Transfer)
        if t_type == "api_dynamic":
            api_num = str(fv.get("api_numara") or fv.get("api_number") or val or "").strip()
            if not api_num or api_num in ("{{api_numara}}", "{{target_number}}"):
                api_num = str(extra.get("fallback_target") or "").strip()
            if not api_num:
                return {"action": "hangup", "reason": "API'den geçerli bir hedef numara dönmedi"}

            clean_digits = re.sub(r"[^\d+]", "", api_num)
            prefix = str(extra.get("prefix") or "").strip()
            trunk_id = str(extra.get("trunk_id") or "").strip()
            cid_mode = str(extra.get("caller_id_mode") or "trunk_did").strip()
            custom_cid = str(extra.get("custom_cid") or "").strip()

            # Check if returned number is actually an internal extension or queue (3-5 digits)
            q_match = next(
                (q for q in all_queues if str(q.get("extension")) == clean_digits or str(q.get("id")) == clean_digits),
                None,
            )
            if q_match and not prefix:
                return {
                    "action": "transfer",
                    "target": str(q_match.get("extension") or clean_digits),
                    "context": "webrtc_agents",
                    "is_queue": True,
                }
            if len(clean_digits) <= 5 and not prefix and not trunk_id:
                return {
                    "action": "transfer",
                    "target": clean_digits,
                    "context": "webrtc_agents",
                    "is_queue": False,
                }

            dial_target = f"{prefix}{clean_digits.lstrip('+')}" if prefix else clean_digits
            return {
                "action": "transfer",
                "target": dial_target,
                "raw_target": clean_digits,
                "context": "webrtc_agents",
                "is_queue": False,
                "is_external": True,
                "transfer_type": "api_dynamic",
                "trunk_id": trunk_id,
                "prefix": prefix,
                "caller_id_mode": cid_mode,
                "custom_cid": custom_cid,
            }

        # 3. Static External Number Transfer (Dış Numara / GSM)
        if t_type == "external":
            if val:
                clean_digits = re.sub(r"[^\d+]", "", val)
                prefix = str(extra.get("prefix") or "").strip()
                trunk_id = str(extra.get("trunk_id") or "").strip()
                cid_mode = str(extra.get("caller_id_mode") or "trunk_did").strip()
                custom_cid = str(extra.get("custom_cid") or "").strip()
                dial_target = f"{prefix}{clean_digits.lstrip('+')}" if prefix else clean_digits
                return {
                    "action": "transfer",
                    "target": dial_target,
                    "raw_target": clean_digits,
                    "context": "webrtc_agents",
                    "is_queue": False,
                    "is_external": True,
                    "transfer_type": "external",
                    "trunk_id": trunk_id,
                    "prefix": prefix,
                    "caller_id_mode": cid_mode,
                    "custom_cid": custom_cid,
                }

        # 4. Internal Extension, Ring Group, or Queue Transfer
        if val:
            rg_match = next(
                (rg for rg in all_ring_groups if str(rg.get("extension")) == str(val) or str(rg.get("id")) == str(val) or str(rg.get("name")) == str(val)),
                None,
            )
            if ntype == "ring_group" or t_type == "ring_group" or rg_match:
                resolved_rg = str(rg_match.get("extension") or val) if rg_match else str(val)
                return {
                    "action": "transfer",
                    "target": resolved_rg,
                    "context": "webrtc_agents",
                    "is_queue": False,
                    "is_ring_group": True,
                    "is_external": False,
                }
            q_match = next(
                (q for q in all_queues if str(q.get("extension")) == str(val) or str(q.get("id")) == str(val) or str(q.get("name")) == str(val)),
                None,
            )
            is_q = bool(ntype == "queue" or t_type in ("kuyruk", "queue") or q_match)
            resolved_target = str(q_match.get("extension") or val) if q_match else str(val)
            is_ext_num = bool(not is_q and len(re.sub(r"\D", "", resolved_target)) >= 7)
            return {
                "action": "transfer",
                "target": resolved_target,
                "context": "webrtc_agents",
                "is_queue": is_q,
                "is_ring_group": False,
                "is_external": is_ext_num,
                "trunk_id": str(extra.get("trunk_id") or "").strip(),
                "prefix": str(extra.get("prefix") or "").strip(),
                "caller_id_mode": str(extra.get("caller_id_mode") or "trunk_did").strip(),
            }
    elif ntype in ["ai", "ai_agent"]:
        val = node.get("value") or node.get("agent_id") or (node.get("data", {}).get("agent_id") if isinstance(node.get("data"), dict) else None)
        ai_agents = settings.get("ai_agents", [])
        agent = next((a for a in ai_agents if str(a.get("id")) == str(val)), None) if val else (ai_agents[0] if ai_agents else None)
        return {"action": "ai", "agent": agent, "agent_id": val or (agent.get("id") if agent else None)}
    elif ntype == "hangup":
        return {"action": "hangup"}
    return None


def _advance_workflow_from_node(workflow: dict, start_node: dict, settings: dict, flow_vars: dict = None) -> dict:
    """Advances along non-interactive pass-through nodes until hitting an interactive/async node or a terminal action."""
    if flow_vars is None:
        flow_vars = _create_default_flow_vars()
    nodes = workflow.get("nodes", []) or []
    conns = workflow.get("connections", []) or []
    node_map = {n.get("id"): n for n in nodes if isinstance(n, dict) and n.get("id")}
    visited = set()
    cur = start_node
    pre_announcements = []
    trace_steps = []
    wf_id_cur = str(workflow.get("id") or "")
    wf_name_cur = str(workflow.get("name") or "Arama Akışı")
    if wf_id_cur:
        flow_vars.setdefault("visited_workflows", set()).add(wf_id_cur)

    while cur and (cur.get("id") not in visited or str(cur.get("type") or "").lower() == "loop"):
        cur_id = str(cur.get("id") or "")
        visited.add(cur.get("id"))
        ntype = str(cur.get("type") or "").lower()
        ntitle = str(cur.get("title") or ntype or "Adım")

        if ntype in ("menu", "user_input", "http_request", "tts", "whatsapp_notify"):
            trace_steps.append({
                "kind": "node",
                "workflow_id": wf_id_cur,
                "workflow_name": wf_name_cur,
                "node_id": cur_id,
                "node_type": ntype,
                "node_title": ntitle,
                "status": "waiting_dtmf" if ntype in ("menu", "user_input") else "evaluating",
                "detail": "IVR Tuşlama Bekleniyor" if ntype == "menu" else ("Tuşlama Bekleniyor" if ntype == "user_input" else "İşleniyor"),
            })
            return {
                "action": "interactive_workflow",
                "workflow": workflow,
                "menu_node": cur,
                "pre_announcements": pre_announcements,
                "flow_vars": flow_vars,
                "trace_steps": trace_steps,
            }

        term = _resolve_terminal_workflow_node(cur, settings, flow_vars)
        if term:
            if term.get("action") == "sub_workflow":
                trace_steps.append({
                    "kind": "node",
                    "workflow_id": wf_id_cur,
                    "workflow_name": wf_name_cur,
                    "node_id": cur_id,
                    "node_type": ntype,
                    "node_title": ntitle,
                    "status": "completed",
                    "detail": "Alt Akışa Geçildi",
                })
                target_wf_id = str(term.get("workflow_id") or "").strip()
                visited_wfs = flow_vars.setdefault("visited_workflows", set())
                if target_wf_id and target_wf_id not in visited_wfs:
                    all_wfs = settings.get("workflows", [])
                    next_wf = next((w for w in all_wfs if str(w.get("id")) == target_wf_id), None)
                    if next_wf:
                        visited_wfs.add(target_wf_id)
                        n_nodes = next_wf.get("nodes", []) or []
                        n_conns = next_wf.get("connections", []) or []
                        in_ids = {c.get("toNode") for c in n_conns if c.get("toNode")}
                        next_start = (
                            next((n for n in n_nodes if str(n.get("type") or "").lower() in ("start", "did", "inbound")), None)
                            or next((n for n in n_nodes if n.get("id") not in in_ids), None)
                            or (n_nodes[0] if n_nodes else None)
                        )
                        if next_start:
                            sub_res = _advance_workflow_from_node(next_wf, next_start, settings, flow_vars)
                            if sub_res:
                                if pre_announcements:
                                    sub_res["pre_announcements"] = pre_announcements + (sub_res.get("pre_announcements") or [])
                                sub_res["trace_steps"] = trace_steps + (sub_res.get("trace_steps") or [])
                                return sub_res
                return {"action": "hangup", "pre_announcements": pre_announcements, "trace_steps": trace_steps}

            t_act = str(term.get("action") or "")
            t_status = "ai_active" if t_act in ("ai", "ai_agent") else ("hangup" if t_act == "hangup" else ("in_queue" if term.get("is_queue") else "ringing"))
            t_detail = (
                "AI Temsilci Aktif" if t_act in ("ai", "ai_agent")
                else ("Çağrı Sonlandırıldı" if t_act == "hangup" else (f"Kuyruk {term.get('target') or ''}" if term.get("is_queue") else f"Hedef: {term.get('target') or ''}"))
            )
            trace_steps.append({
                "kind": "node",
                "workflow_id": wf_id_cur,
                "workflow_name": wf_name_cur,
                "node_id": cur_id,
                "node_type": ntype,
                "node_title": ntitle,
                "status": t_status,
                "detail": t_detail,
            })
            term["pre_announcements"] = pre_announcements
            term["flow_vars"] = flow_vars
            term["trace_steps"] = trace_steps
            term["workflow"] = workflow
            return term

        trace_steps.append({
            "kind": "node",
            "workflow_id": wf_id_cur,
            "workflow_name": wf_name_cur,
            "node_id": cur_id,
            "node_type": ntype,
            "node_title": ntitle,
            "status": "completed",
            "detail": "Geçildi",
        })

        if ntype in ("announcement", "play", "playback"):
            pre_announcements.append(cur)

        if ntype == "stargate_in":
            portal_val = str(cur.get("value") or "").strip()
            if portal_val:
                portal_out = next(
                    (
                        n for n in nodes
                        if str(n.get("type") or "").lower() == "stargate_out"
                        and str(n.get("value") or "").strip() == portal_val
                    ),
                    None,
                )
                if portal_out and portal_out.get("id") not in visited:
                    trace_steps.append({
                        "kind": "edge",
                        "workflow_id": wf_id_cur,
                        "workflow_name": wf_name_cur,
                        "from_node": cur_id,
                        "from_port": "output",
                        "to_node": str(portal_out.get("id") or ""),
                        "to_port": "input",
                        "label": f"Portal: {portal_val}",
                    })
                    cur = portal_out
                    continue
            break

        out_conns = [c for c in conns if c.get("fromNode") == cur.get("id")]
        if not out_conns:
            break

        chosen_conn = None
        edge_lbl = ""
        if ntype == "compare":
            matched_cond, _ = _evaluate_compare_node(cur, flow_vars)
            desired_port = "true" if matched_cond else "false"
            edge_lbl = "Doğru" if matched_cond else "Yanlış"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == desired_port), None)
        elif ntype == "loop":
            ef_loop = cur.get("extra_fields") if isinstance(cur.get("extra_fields"), dict) else {}
            try:
                max_loops = max(1, int(cur.get("value") or ef_loop.get("max_loops") or 3))
            except Exception:
                max_loops = 3
            l_counts = flow_vars.setdefault("loop_counts", {})
            nid = str(cur.get("id"))
            l_counts[nid] = l_counts.get(nid, 0) + 1
            desired_port = "loop" if l_counts[nid] <= max_loops else "completed"
            edge_lbl = f"Döngü {l_counts[nid]}/{max_loops}" if desired_port == "loop" else "Limit Doldu"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == desired_port), None)
            if desired_port == "loop" and chosen_conn:
                visited.discard(chosen_conn.get("toNode"))
        elif ntype == "timerule":
            ef = cur.get("extra_fields") if isinstance(cur.get("extra_fields"), dict) else {}
            use_central = ef.get("use_system_work_hours", True) is not False
            pref_port = "active"
            try:
                from backend.main import evaluate_system_work_hours
                sys_eval = evaluate_system_work_hours(settings)
            except Exception:
                sys_eval = None

            now_tr = datetime.datetime.utcnow() + datetime.timedelta(hours=3)
            node_holidays = ef.get("holidays") or []
            matched_node_holiday = False
            today_dd_mm = now_tr.strftime("%d.%m")
            today_dd_mm_yyyy = now_tr.strftime("%d.%m.%Y")
            for nh in node_holidays:
                nh_str = str(nh or "").strip()
                if nh_str.startswith(today_dd_mm_yyyy) or nh_str.startswith(today_dd_mm):
                    matched_node_holiday = True
                    break

            if matched_node_holiday or (use_central and sys_eval and sys_eval.get("is_holiday") and not sys_eval.get("is_open")):
                pref_port = "holiday"
            elif use_central and sys_eval:
                pref_port = sys_eval.get("port") or ("active" if sys_eval.get("is_open") else "inactive")
            elif ef.get("start_time") or ef.get("end_time") or ef.get("days"):
                day_map = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
                cur_day_code = day_map[now_tr.weekday()]
                allowed_days = ef.get("days") or ["Mon", "Tue", "Wed", "Thu", "Fri"]
                s_parts = str(ef.get("start_time") or "09:00").split(":")
                e_parts = str(ef.get("end_time") or "18:00").split(":")
                s_m = int(s_parts[0]) * 60 + (int(s_parts[1]) if len(s_parts) > 1 else 0)
                e_m = int(e_parts[0]) * 60 + (int(e_parts[1]) if len(e_parts) > 1 else 0)
                now_m = now_tr.hour * 60 + now_tr.minute
                in_hours = (s_m <= now_m < e_m) if s_m <= e_m else (now_m >= s_m or now_m < e_m)
                is_work_time = (cur_day_code in allowed_days) and in_hours
                pref_port = "active" if is_work_time else "inactive"
            elif sys_eval:
                pref_port = sys_eval.get("port") or ("active" if sys_eval.get("is_open") else "inactive")
            else:
                is_work_time = (now_tr.weekday() < 5) and (9 <= now_tr.hour < 18)
                pref_port = "active" if is_work_time else "inactive"

            edge_lbl = "Resmi Tatil" if pref_port == "holiday" else ("Mesai İçi" if pref_port == "active" else "Mesai Dışı")
            chosen_conn = (
                next((c for c in out_conns if c.get("fromPort") == pref_port), None)
                or (next((c for c in out_conns if c.get("fromPort") == "inactive"), None) if pref_port == "holiday" else None)
                or out_conns[0]
            )
        else:
            chosen_conn = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0])

        nxt_node = node_map.get(chosen_conn.get("toNode")) if chosen_conn else None
        if chosen_conn and nxt_node:
            trace_steps.append({
                "kind": "edge",
                "workflow_id": wf_id_cur,
                "workflow_name": wf_name_cur,
                "from_node": cur_id,
                "from_port": str(chosen_conn.get("fromPort") or "output"),
                "to_node": str(chosen_conn.get("toNode") or ""),
                "to_port": str(chosen_conn.get("toPort") or "input"),
                "label": edge_lbl,
                "to_node_title": str(nxt_node.get("title") or ""),
                "to_node_type": str(nxt_node.get("type") or ""),
            })
        cur = nxt_node

    return None


def _evaluate_digit_time_rule(tr_cfg: dict, settings: dict) -> tuple[str, str]:
    """
    Evaluates a per-digit menu time schedule (`digit_time_rules[key]`).
    Returns (state: 'active' | 'inactive' | 'holiday', description: str).
    """
    if not isinstance(tr_cfg, dict):
        return "active", "Her Zaman"
    use_central = tr_cfg.get("use_system_work_hours", True) is not False
    check_sys_holidays = tr_cfg.get("check_system_holidays", True) is not False

    sys_eval = None
    if use_central or check_sys_holidays:
        try:
            from backend.main import evaluate_system_work_hours
            sys_eval = evaluate_system_work_hours(settings)
        except Exception:
            sys_eval = None

    if isinstance(sys_eval, dict) and sys_eval.get("is_holiday") and not sys_eval.get("is_open"):
        if use_central or check_sys_holidays:
            return "holiday", str(sys_eval.get("reason") or "Resmi Tatil")

    now_tr = datetime.datetime.utcnow() + datetime.timedelta(hours=3)
    if sys_eval is None and (use_central or check_sys_holidays):
        # Fallback direct holiday scan from settings["work_hours"]["holidays"]
        wh_fb = settings.get("work_hours") if isinstance(settings, dict) and isinstance(settings.get("work_hours"), dict) else {}
        today_iso = now_tr.strftime("%Y-%m-%d")
        today_mm_dd = now_tr.strftime("%m-%d")
        for _h in (wh_fb.get("holidays") or []):
            if not isinstance(_h, dict) or _h.get("active") is False:
                continue
            _matched_h = False
            if _h.get("recurring") and str(_h.get("month_day") or "").strip() == today_mm_dd:
                _matched_h = True
            elif _h.get("start_date"):
                _sd = str(_h.get("start_date")).strip()
                _ed = str(_h.get("end_date") or _sd).strip()
                if _sd <= today_iso <= _ed:
                    _matched_h = True
            if _matched_h and str(_h.get("mode") or "closed").strip().lower() == "closed":
                return "holiday", str(_h.get("name") or "Resmi Tatil")

    if use_central and isinstance(sys_eval, dict):
        is_open = bool(sys_eval.get("is_open"))
        reason = str(sys_eval.get("reason") or ("Merkezi Mesai İçi" if is_open else "Merkezi Mesai Dışı"))
        return ("active" if is_open else "inactive"), reason

    day_map = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    cur_day_code = day_map[now_tr.weekday()]
    allowed_days = tr_cfg.get("days") if isinstance(tr_cfg.get("days"), list) and tr_cfg.get("days") else ["Mon", "Tue", "Wed", "Thu", "Fri"]
    s_raw = str(tr_cfg.get("start_time") or "09:00").strip()
    e_raw = str(tr_cfg.get("end_time") or "18:00").strip()
    try:
        s_parts = s_raw.split(":")
        e_parts = e_raw.split(":")
        s_m = int(s_parts[0]) * 60 + (int(s_parts[1]) if len(s_parts) > 1 else 0)
        e_m = int(e_parts[0]) * 60 + (int(e_parts[1]) if len(e_parts) > 1 else 0)
    except Exception:
        s_m, e_m = 9 * 60, 18 * 60
    now_m = now_tr.hour * 60 + now_tr.minute
    in_hours = (s_m <= now_m < e_m) if s_m <= e_m else (now_m >= s_m or now_m < e_m)
    is_work_time = (cur_day_code in allowed_days) and in_hours
    return ("active" if is_work_time else "inactive"), f"{s_raw}-{e_raw}"


def _resolve_digit_offhours_spec(tr_cfg: dict, state: str) -> dict:
    """
    Returns normalized off-hours / holiday action specification for a digit time rule:
    {action, announcement_type, target, tts}
    """
    if state == "holiday":
        h_act = str(tr_cfg.get("holiday_action") or "same_as_after_hours").strip().lower()
        if h_act and h_act != "same_as_after_hours":
            return {
                "action": h_act,
                "announcement_type": str(tr_cfg.get("holiday_announcement_type") or "tts").strip().lower(),
                "target": str(tr_cfg.get("holiday_target") or "").strip(),
                "tts": str(tr_cfg.get("holiday_tts") or "Resmi tatil nedeniyle şu an hizmet veremiyoruz.").strip(),
            }
    ah_act = str(tr_cfg.get("after_hours_action") or "announcement_hangup").strip().lower()
    return {
        "action": ah_act,
        "announcement_type": str(tr_cfg.get("after_hours_announcement_type") or "tts").strip().lower(),
        "target": str(tr_cfg.get("after_hours_target") or "").strip(),
        "tts": str(tr_cfg.get("after_hours_tts") or "Şu an mesai saatleri dışındayız. Mesai saatlerimiz içinde tekrar arayabilirsiniz.").strip(),
    }


def _evaluate_workflow_object(workflow: dict, settings: dict, flow_vars: dict = None) -> dict:
    if flow_vars is None:
        flow_vars = _create_default_flow_vars()
    nodes = workflow.get("nodes", []) or []
    conns = workflow.get("connections", []) or []
    if conns and nodes:
        incoming_ids = {c.get("toNode") for c in conns if c.get("toNode")}
        start_node = (
            next((n for n in nodes if str(n.get("type") or "").lower() in ("start", "did", "inbound")), None)
            or next((n for n in nodes if n.get("id") not in incoming_ids), None)
            or nodes[0]
        )
        step_res = _advance_workflow_from_node(workflow, start_node, settings, flow_vars)
        if step_res:
            return step_res

    interactive_node = next((n for n in nodes if str(n.get("type") or "").lower() in ("menu", "user_input", "http_request", "tts", "whatsapp_notify")), None)
    if interactive_node:
        return {
            "action": "interactive_workflow",
            "workflow": workflow,
            "menu_node": interactive_node,
            "pre_announcements": [],
            "flow_vars": flow_vars,
        }

    for node in nodes:
        term = _resolve_terminal_workflow_node(node, settings, flow_vars)
        if term:
            return term
    return None


def _load_menu_prompt_pcm_8k(node: dict, settings: dict, flow_vars: dict = None) -> bytes:
    """Loads or synthesizes 8kHz mono 16-bit signed PCM audio bytes for a CallFlow menu/announcement/tts node."""
    import hashlib
    import subprocess
    if not node or not isinstance(node, dict):
        return b""
    ntype = str(node.get("type") or "").lower()
    extra = node.get("extra_fields") if isinstance(node.get("extra_fields"), dict) else {}
    ann_type = "tts" if ntype == "tts" else str(extra.get("announcement_type") or "recorded").lower()
    raw_val = str(node.get("value") or "").strip()
    if flow_vars and isinstance(flow_vars, dict):
        raw_val = _render_flow_vars(raw_val, flow_vars)
    if not raw_val:
        return b""

    src_path = ""
    if ann_type == "tts":
        os.makedirs("uploads/announcements", exist_ok=True)
        h = hashlib.md5(raw_val.encode("utf-8", errors="ignore")).hexdigest()[:16]
        cached_raw = os.path.join("uploads/announcements", f"_menu_tts_{h}.raw")
        if os.path.exists(cached_raw) and os.path.getsize(cached_raw) > 320:
            try:
                with open(cached_raw, "rb") as rf:
                    return rf.read()
            except Exception:
                pass
        try:
            tmp_mp3 = os.path.join("uploads/announcements", f"_menu_tts_{h}.mp3")
            synth_ok = False
            try:
                ep = subprocess.run(
                    ["edge-tts", "--voice", "tr-TR-EmelNeural", "--text", raw_val, "--write-media", tmp_mp3],
                    capture_output=True,
                    timeout=8.0,
                )
                synth_ok = ep.returncode == 0 and os.path.exists(tmp_mp3) and os.path.getsize(tmp_mp3) > 200
            except Exception:
                synth_ok = False
            if not synth_ok:
                try:
                    from gtts import gTTS
                    tts_obj = gTTS(text=raw_val, lang="tr")
                    tts_obj.save(tmp_mp3)
                    synth_ok = os.path.exists(tmp_mp3) and os.path.getsize(tmp_mp3) > 200
                except Exception:
                    synth_ok = False
            if synth_ok:
                proc = subprocess.run(
                    ["ffmpeg", "-y", "-i", tmp_mp3, "-f", "s16le", "-acodec", "pcm_s16le", "-ar", "8000", "-ac", "1", cached_raw],
                    capture_output=True,
                    timeout=8.0,
                )
                if proc.returncode == 0 and os.path.exists(cached_raw):
                    with open(cached_raw, "rb") as rf:
                        return rf.read()
        except Exception as tts_err:
            print(f"[CallFlow Menu TTS Warning]: {tts_err}")
        return b""

    # Recorded announcement lookup
    safe_base = os.path.basename(raw_val)
    candidates = [
        os.path.join("uploads/announcements", safe_base),
        os.path.join("uploads/announcements", f"{safe_base}.wav"),
        os.path.join("uploads/announcements", f"{safe_base}.mp3"),
    ]
    for a in (settings.get("announcements") or []):
        if str(a.get("id")) == raw_val or str(a.get("filename")) == raw_val or str(a.get("name")) == raw_val:
            fn = os.path.basename(str(a.get("filename") or a.get("id") or ""))
            if fn:
                candidates.insert(0, os.path.join("uploads/announcements", fn))
                candidates.append(os.path.join("uploads/announcements", f"{fn}.wav"))
    for cand in candidates:
        if cand and os.path.exists(cand) and os.path.isfile(cand):
            src_path = cand
            break

    if not src_path:
        return b""

    try:
        proc = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", src_path, "-f", "s16le", "-acodec", "pcm_s16le", "-ar", "8000", "-ac", "1", "pipe:1"],
            capture_output=True,
            timeout=4.0,
        )
        if proc.returncode == 0 and proc.stdout:
            return proc.stdout
    except Exception:
        pass

    try:
        import wave
        with wave.open(src_path, "rb") as wf:
            if wf.getnchannels() == 1 and wf.getsampwidth() == 2 and wf.getframerate() == 8000:
                return wf.readframes(wf.getnframes())
    except Exception:
        pass
    return b""


async def run_interactive_callflow_menus(
    call_id: str,
    did: str,
    workflow: dict,
    start_menu_node: dict,
    pre_announcements: list,
    reader: asyncio.StreamReader,
    writer: asyncio.StreamWriter,
    settings: dict,
    flow_vars: dict = None,
) -> dict:
    """
    Executes interactive & dynamic Arama Akış Yönetimi (CallFlow) nodes over AudioSocket:
      - Plays menu / user_input / dynamic TTS audio (8kHz slin frames) with instant DTMF barge-in
      - Collects single-digit (menu) or multi-digit (user_input) DTMF with configurable Retry Counter (Hata Sayıcı)
      - Executes external Web Service / Script (http_request) JSON queries and extracts dynamic target numbers
      - Evaluates Compare (Karşılaştırma), Loop (Döngü), WhatsApp Notification, and Sub-CallFlow transfers
    """
    from backend.services.ami_manager import register_dtmf_waiter, unregister_dtmf_waiter
    from backend.main import append_call_ivr_event
    from backend.services.callflow_trace import (
        enter_callflow_node,
        record_callflow_edge,
        apply_evaluated_trace_steps,
        update_callflow_current_status,
        persist_callflow_trace,
    )

    caller_num_db = ""
    try:
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, call_id)
            if db_call and db_call.caller_number:
                caller_num_db = str(db_call.caller_number).strip()
    except Exception:
        pass

    if flow_vars is None:
        flow_vars = _create_default_flow_vars(call_id=call_id, did=did, caller_number=caller_num_db)
    else:
        if call_id and not flow_vars.get("call_id"):
            flow_vars["call_id"] = str(call_id)
            flow_vars["cagri_id"] = str(call_id)
        if did and not flow_vars.get("did"):
            flow_vars["did"] = str(did)
            flow_vars["aranan_hat"] = str(did)
        if caller_num_db and not flow_vars.get("arayan_numara"):
            flow_vars["caller_number"] = caller_num_db
            flow_vars["arayan_numara"] = caller_num_db

    dtmf_q = register_dtmf_waiter(call_id)
    incoming_dtmf_q = asyncio.Queue()
    hungup_flag = {"closed": False}
    last_digit_seen = {"digit": "", "ts": 0.0, "src": ""}

    def _push_unique_digit(d_char: str, src: str = ""):
        d_s = str(d_char or "").strip()
        if not d_s:
            return
        now_m = asyncio.get_event_loop().time()
        dt_prev = now_m - last_digit_seen["ts"]
        if last_digit_seen["digit"] == d_s:
            if last_digit_seen["src"] and src and last_digit_seen["src"] != src:
                if dt_prev < 0.28:
                    return
            elif dt_prev < 0.08:
                return
        last_digit_seen["digit"] = d_s
        last_digit_seen["ts"] = now_m
        last_digit_seen["src"] = src
        incoming_dtmf_q.put_nowait(d_s)

    async def _pump_audiosocket_reader():
        try:
            while not hungup_flag["closed"]:
                h = await reader.readexactly(3)
                m_type = h[0]
                p_len = int.from_bytes(h[1:3], byteorder="big")
                if m_type == 0x00:
                    hungup_flag["closed"] = True
                    incoming_dtmf_q.put_nowait("__HANGUP__")
                    break
                payload = await reader.readexactly(p_len) if p_len > 0 else b""
                if m_type == 0x03 and payload:
                    digit_ch = payload.decode("ascii", errors="ignore").strip()
                    if digit_ch:
                        print(f"[CallFlow DTMF - AudioSocket] Call {call_id} pressed '{digit_ch}'")
                        _push_unique_digit(digit_ch[0], src="audiosocket")
        except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError):
            hungup_flag["closed"] = True
            incoming_dtmf_q.put_nowait("__HANGUP__")
        except asyncio.CancelledError:
            pass
        except Exception as r_err:
            print(f"[CallFlow Reader Warning]: {r_err}")
            hungup_flag["closed"] = True
            incoming_dtmf_q.put_nowait("__HANGUP__")

    async def _pump_ami_dtmf():
        try:
            while not hungup_flag["closed"]:
                d_ami = await dtmf_q.get()
                if d_ami:
                    print(f"[CallFlow DTMF - AMI] Call {call_id} pressed '{d_ami}'")
                    _push_unique_digit(str(d_ami)[0], src="ami")
        except asyncio.CancelledError:
            pass

    reader_task = asyncio.create_task(_pump_audiosocket_reader())
    ami_task = asyncio.create_task(_pump_ami_dtmf())

    async def _play_pcm_or_wait(pcm_bytes: bytes, wait_after_sec: float, allow_barge_in: bool = True) -> str:
        """Streams 20ms PCM frames + silence wait; returns pressed digit, '__HANGUP__', or '__TIMEOUT__'."""
        loop = asyncio.get_event_loop()
        silence_payload = b"\x00" * 320
        total_audio_frames = (len(pcm_bytes) // 320) if pcm_bytes else 0
        wait_frames = max(1, int(round(wait_after_sec / 0.02)))
        total_frames = total_audio_frames + wait_frames
        start_t = loop.time()

        for f_idx in range(total_frames):
            if hungup_flag["closed"]:
                return "__HANGUP__"
            if allow_barge_in and not incoming_dtmf_q.empty():
                tok = incoming_dtmf_q.get_nowait()
                return tok

            if f_idx < total_audio_frames:
                chunk = pcm_bytes[f_idx * 320 : (f_idx + 1) * 320]
                if len(chunk) < 320:
                    chunk = chunk + (b"\x00" * (320 - len(chunk)))
            else:
                chunk = silence_payload

            try:
                writer.write(b"\x10\x01\x40" + chunk)
                await writer.drain()
            except Exception:
                hungup_flag["closed"] = True
                return "__HANGUP__"

            target_t = start_t + ((f_idx + 1) * 0.02)
            sleep_for = target_t - loop.time()
            if sleep_for > 0:
                try:
                    tok = await asyncio.wait_for(incoming_dtmf_q.get(), timeout=sleep_for)
                    if allow_barge_in or tok == "__HANGUP__":
                        return tok
                except asyncio.TimeoutError:
                    pass

        if not incoming_dtmf_q.empty():
            return incoming_dtmf_q.get_nowait()
        return "__TIMEOUT__"

    async def _play_tts_text_inline(tts_text: str):
        if not tts_text or not str(tts_text).strip():
            return
        temp_node = {"type": "tts", "value": str(tts_text).strip(), "extra_fields": {"announcement_type": "tts"}}
        pcm_tts = await asyncio.to_thread(_load_menu_prompt_pcm_8k, temp_node, settings, flow_vars)
        if pcm_tts:
            await _play_pcm_or_wait(pcm_tts, wait_after_sec=0.1, allow_barge_in=False)

    async def _follow_next_node(
        cur_wf_obj: dict,
        target_node_obj: dict,
        from_node_id: str = "",
        from_port: str = "output",
        edge_label: str = "",
        digit: str = "",
        outcome: str = "",
        duration_sec: int = 0,
    ) -> tuple[dict, dict, dict]:
        """Records traversed edge and advances from target_node_obj; returns (next_wf, next_interactive_node, terminal_result)."""
        cur_wf_id = str((cur_wf_obj or {}).get("id") or "")
        cur_wf_name = str((cur_wf_obj or {}).get("name") or "Arama Akışı")
        if from_node_id:
            record_callflow_edge(
                call_id=call_id,
                workflow_id=cur_wf_id,
                workflow_name=cur_wf_name,
                from_node=from_node_id,
                from_port=from_port or "output",
                to_node=str((target_node_obj or {}).get("id") or ""),
                to_port="input",
                label=edge_label,
                digit=digit,
                outcome=outcome,
                duration_sec=duration_sec,
                to_node_title=str((target_node_obj or {}).get("title") or ""),
                to_node_type=str((target_node_obj or {}).get("type") or ""),
            )
        if not target_node_obj:
            update_callflow_current_status(call_id, "hangup", edge_label or "Akış Sonlandı")
            await persist_callflow_trace(call_id)
            return cur_wf_obj, None, {"action": "hangup"}
        nxt = _advance_workflow_from_node(cur_wf_obj, target_node_obj, settings, flow_vars)
        if not nxt:
            update_callflow_current_status(call_id, "hangup", "Hedef Bağlı Değil")
            await persist_callflow_trace(call_id)
            return cur_wf_obj, None, {"action": "hangup"}
        if nxt.get("trace_steps"):
            apply_evaluated_trace_steps(call_id, nxt["trace_steps"])
        await persist_callflow_trace(call_id)
        for pa in (nxt.get("pre_announcements") or []):
            pcm_pa = await asyncio.to_thread(_load_menu_prompt_pcm_8k, pa, settings, flow_vars)
            if pcm_pa:
                res_pa = await _play_pcm_or_wait(pcm_pa, wait_after_sec=0.1, allow_barge_in=False)
                if res_pa == "__HANGUP__":
                    update_callflow_current_status(call_id, "abandoned", "Anons Sırasında Kapattı")
                    await persist_callflow_trace(call_id)
                    return cur_wf_obj, None, {"action": "already_hungup"}
        if nxt.get("action") == "interactive_workflow":
            return nxt.get("workflow") or cur_wf_obj, nxt.get("menu_node"), None
        return cur_wf_obj, None, nxt

    try:
        for pre_ann in (pre_announcements or []):
            pcm_pre = await asyncio.to_thread(_load_menu_prompt_pcm_8k, pre_ann, settings, flow_vars)
            if pcm_pre:
                res_pre = await _play_pcm_or_wait(pcm_pre, wait_after_sec=0.1, allow_barge_in=False)
                if res_pre == "__HANGUP__":
                    return {"action": "already_hungup"}

        cur_wf = workflow
        cur_menu = start_menu_node
        menu_hops = 0
        invalid_retries = 0

        while cur_menu and menu_hops < 25:
            menu_hops += 1
            wf_id = str(cur_wf.get("id") or "")
            wf_name = str(cur_wf.get("name") or "Arama Akışı")
            nodes = cur_wf.get("nodes", []) or []
            conns = cur_wf.get("connections", []) or []
            node_map = {n.get("id"): n for n in nodes if isinstance(n, dict) and n.get("id")}

            m_id = str(cur_menu.get("id") or "")
            m_type = str(cur_menu.get("type") or "menu").lower()
            m_name = str(cur_menu.get("title") or "IVR Adımı")
            m_extra = cur_menu.get("extra_fields") if isinstance(cur_menu.get("extra_fields"), dict) else {}
            out_conns = [c for c in conns if c.get("fromNode") == m_id]

            enter_status = (
                "waiting_dtmf" if m_type in ("menu", "user_input")
                else ("playing_audio" if m_type == "tts" else "evaluating")
            )
            enter_detail = (
                "IVR Tuşlama Bekleniyor" if m_type == "menu"
                else ("Çoklu Tuşlama Bekleniyor" if m_type == "user_input"
                      else ("Sesli Anons (TTS) Çalınıyor" if m_type == "tts"
                            else ("Web Servis Sorgulanıyor" if m_type == "http_request" else "Bildirim Gönderiliyor")))
            )
            enter_callflow_node(
                call_id=call_id,
                workflow_id=wf_id,
                workflow_name=wf_name,
                node_id=m_id,
                status=enter_status,
                detail=enter_detail,
                node_title=m_name,
                node_type=m_type,
            )
            await persist_callflow_trace(call_id)

            # 1. Dynamic TTS Node ('tts')
            if m_type == "tts":
                pcm_tts = await asyncio.to_thread(_load_menu_prompt_pcm_8k, cur_menu, settings, flow_vars)
                if pcm_tts:
                    res_t = await _play_pcm_or_wait(pcm_tts, wait_after_sec=0.1, allow_barge_in=False)
                    if res_t == "__HANGUP__":
                        update_callflow_current_status(call_id, "abandoned", "TTS Anonsu Sırasında Kapattı")
                        await persist_callflow_trace(call_id)
                        return {"action": "already_hungup"}
                out_c = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)
                next_n = node_map.get(out_c.get("toNode")) if out_c else None
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, next_n,
                    from_node_id=m_id,
                    from_port=str(out_c.get("fromPort") or "output") if out_c else "output",
                    edge_label="Anons Tamamlandı",
                    outcome="completed",
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # 2. WhatsApp Notification Node ('whatsapp_notify')
            if m_type == "whatsapp_notify":
                await _execute_whatsapp_notify_node(cur_menu, flow_vars)
                out_c = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)
                next_n = node_map.get(out_c.get("toNode")) if out_c else None
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, next_n,
                    from_node_id=m_id,
                    from_port=str(out_c.get("fromPort") or "output") if out_c else "output",
                    edge_label="WhatsApp Gönderildi",
                    outcome="completed",
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # 3. External Web Service / Script Node ('http_request')
            if m_type == "http_request":
                req_start_ts = asyncio.get_event_loop().time()
                keepalive_task = asyncio.create_task(send_initial_silence(writer))
                try:
                    port_res, trace_info = await _execute_http_request_node(cur_menu, flow_vars)
                finally:
                    keepalive_task.cancel()
                    try:
                        await keepalive_task
                    except Exception:
                        pass
                spent_http = max(1, int(round(asyncio.get_event_loop().time() - req_start_ts)))
                chosen_c = (
                    next((c for c in out_conns if str(c.get("fromPort")) == port_res), None)
                    or next((c for c in out_conns if str(c.get("fromPort")) in ("output", None, "")), None)
                )
                target_n = node_map.get(chosen_c.get("toNode")) if chosen_c else None
                t_type, t_val, t_label = _describe_workflow_target_node(target_n, settings) if target_n else ("hangup", "", "Hedef Yok")
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": f"API:{trace_info.get('http_status')} ({trace_info.get('extracted_phone') or 'NoNum'})",
                    "outcome": "pressed" if port_res == "success" else "invalid",
                    "target_type": t_type,
                    "target_value": trace_info.get("extracted_phone") or t_val,
                    "target_label": t_label,
                    "duration_sec": spent_http,
                })
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, target_n,
                    from_node_id=m_id,
                    from_port=str(chosen_c.get("fromPort") or port_res) if chosen_c else port_res,
                    edge_label=f"API {trace_info.get('http_status') or ''}".strip(),
                    outcome="success" if port_res == "success" else "error",
                    duration_sec=spent_http,
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # 4. Multi-Digit DTMF Input Collector ('user_input' — Tuşlama Al + Hata Sayıcı)
            if m_type == "user_input":
                wait_secs = float(m_extra.get("timeout_seconds") or m_extra.get("timeout") or 8.0)
                inter_digit_secs = float(m_extra.get("inter_digit_timeout") or 4.0)
                min_digits = max(1, int(m_extra.get("min_digits") or 1))
                max_digits = max(min_digits, int(m_extra.get("max_digits") or 11))
                submit_key = str(m_extra.get("submit_key") if m_extra.get("submit_key") is not None else "#").strip()
                max_retries = max(1, int(m_extra.get("max_retries") or 3))
                retry_prompt = str(m_extra.get("retry_prompt") or "Eksik veya hatalı tuşlama yaptınız, lütfen tekrar tuşlayınız.").strip()

                while not incoming_dtmf_q.empty():
                    stale = incoming_dtmf_q.get_nowait()
                    if stale == "__HANGUP__":
                        hungup_flag["closed"] = True
                        break

                enter_ts = asyncio.get_event_loop().time()
                pcm_prompt = await asyncio.to_thread(_load_menu_prompt_pcm_8k, cur_menu, settings, flow_vars)
                first_tok = await _play_pcm_or_wait(pcm_prompt, wait_after_sec=wait_secs, allow_barge_in=True)

                if first_tok == "__HANGUP__":
                    return {"action": "already_hungup"}

                collected = ""
                if first_tok not in ("__TIMEOUT__", "__HANGUP__"):
                    if submit_key and first_tok == submit_key:
                        pass
                    else:
                        collected += str(first_tok)
                        while len(collected) < max_digits:
                            nxt_tok = await _play_pcm_or_wait(b"", wait_after_sec=inter_digit_secs, allow_barge_in=True)
                            if nxt_tok == "__HANGUP__":
                                return {"action": "already_hungup"}
                            if nxt_tok == "__TIMEOUT__":
                                break
                            if submit_key and nxt_tok == submit_key:
                                break
                            collected += str(nxt_tok)

                spent_sec = max(1, int(round(asyncio.get_event_loop().time() - enter_ts)))

                if len(collected) >= min_digits:
                    flow_vars["tuslanan_numara"] = collected
                    flow_vars["dtmf_input"] = collected
                    flow_vars["input_length"] = len(collected)
                    ok_conn = (
                        next((c for c in out_conns if str(c.get("fromPort")) in ("output", "success", None, "")), None)
                        or (out_conns[0] if out_conns else None)
                    )
                    target_node = node_map.get(ok_conn.get("toNode")) if ok_conn else None
                    t_type, t_val, t_label = _describe_workflow_target_node(target_node, settings) if target_node else ("unconnected", "", "Hedef Bağlı Değil")
                    await append_call_ivr_event(call_id, {
                        "workflow_id": wf_id,
                        "workflow_name": wf_name,
                        "menu_id": m_id,
                        "menu_name": m_name,
                        "digit": collected,
                        "outcome": "pressed",
                        "target_type": t_type,
                        "target_value": t_val,
                        "target_label": t_label,
                        "duration_sec": spent_sec,
                    })
                    cur_wf, cur_menu, term_res = await _follow_next_node(
                        cur_wf, target_node,
                        from_node_id=m_id,
                        from_port=str(ok_conn.get("fromPort") or "output") if ok_conn else "output",
                        edge_label=f"Girilen: {collected}",
                        digit=collected,
                        outcome="pressed",
                        duration_sec=spent_sec,
                    )
                    invalid_retries = 0
                    if term_res:
                        return term_res
                    continue

                # Incomplete or timeout input -> increment Error/Retry Counter (Hata Sayıcı)
                invalid_retries += 1
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": collected or "timeout",
                    "outcome": "timeout" if not collected else "invalid",
                    "target_type": "retry" if invalid_retries < max_retries else "error",
                    "target_value": f"{invalid_retries}/{max_retries}",
                    "target_label": f"Hatalı/Eksik Tuşlama ({invalid_retries}/{max_retries})",
                    "duration_sec": spent_sec,
                })
                if invalid_retries < max_retries:
                    if retry_prompt:
                        await _play_tts_text_inline(retry_prompt)
                    menu_hops -= 1
                    continue

                err_conn = (
                    next((c for c in out_conns if str(c.get("fromPort")) == "error"), None)
                    or next((c for c in out_conns if str(c.get("fromPort")) == "timeout"), None)
                )
                err_node = node_map.get(err_conn.get("toNode")) if err_conn else None
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, err_node,
                    from_node_id=m_id,
                    from_port=str(err_conn.get("fromPort") or "error") if err_conn else "error",
                    edge_label="Hata / Limit",
                    digit=collected or "timeout",
                    outcome="invalid",
                    duration_sec=spent_sec,
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # 5. Standard IVR Menu Node ('menu' — with configurable Hata Sayıcı / max_retries)
            wait_secs = float(m_extra.get("timeout_seconds") or m_extra.get("timeout") or 8.0)
            max_retries = max(1, int(m_extra.get("max_retries") or 2))
            retry_prompt = str(m_extra.get("retry_prompt") or "").strip()
            active_opts = [str(o) for o in (cur_menu.get("options") or [])]

            while not incoming_dtmf_q.empty():
                stale = incoming_dtmf_q.get_nowait()
                if stale == "__HANGUP__":
                    hungup_flag["closed"] = True
                    break

            menu_enter_ts = asyncio.get_event_loop().time()
            pcm_prompt = await asyncio.to_thread(_load_menu_prompt_pcm_8k, cur_menu, settings, flow_vars)
            token = await _play_pcm_or_wait(pcm_prompt, wait_after_sec=wait_secs, allow_barge_in=True)
            spent_sec = max(1, int(round(asyncio.get_event_loop().time() - menu_enter_ts)))

            if token == "__HANGUP__":
                update_callflow_current_status(call_id, "abandoned", "Menüde Terk (Kapattı)")
                await persist_callflow_trace(call_id)
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": "",
                    "outcome": "abandoned",
                    "target_type": "abandoned",
                    "target_value": "",
                    "target_label": "Menüde Terk (Kapattı)",
                    "duration_sec": spent_sec,
                })
                try:
                    async with AsyncSessionLocal() as session:
                        db_call = await session.get(Call, call_id)
                        if db_call:
                            db_call.hangup_source = f"ivr:{m_id}:abandoned"
                            if not db_call.ended_by:
                                db_call.ended_by = "customer"
                            await session.commit()
                except Exception:
                    pass
                return {"action": "already_hungup"}

            if token == "__TIMEOUT__":
                to_conn = next((c for c in out_conns if str(c.get("fromPort")) == "timeout"), None)
                to_node = node_map.get(to_conn.get("toNode")) if to_conn else None
                if not to_node and invalid_retries + 1 < max_retries:
                    invalid_retries += 1
                    await append_call_ivr_event(call_id, {
                        "workflow_id": wf_id,
                        "workflow_name": wf_name,
                        "menu_id": m_id,
                        "menu_name": m_name,
                        "digit": "timeout",
                        "outcome": "timeout",
                        "target_type": "retry",
                        "target_value": f"{invalid_retries}/{max_retries}",
                        "target_label": f"Zaman Aşımı Tekrarı ({invalid_retries}/{max_retries})",
                        "duration_sec": spent_sec,
                    })
                    if retry_prompt:
                        await _play_tts_text_inline(retry_prompt)
                    menu_hops -= 1
                    continue

                t_type, t_val, t_label = _describe_workflow_target_node(to_node, settings) if to_node else ("hangup", "", "Zaman Aşımı (Kapandı)")
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": "timeout",
                    "outcome": "timeout",
                    "target_type": t_type,
                    "target_value": t_val,
                    "target_label": t_label,
                    "duration_sec": spent_sec,
                })
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, to_node,
                    from_node_id=m_id,
                    from_port="timeout",
                    edge_label="Zaman Aşımı",
                    digit="timeout",
                    outcome="timeout",
                    duration_sec=spent_sec,
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # Customer pressed a real DTMF digit ('0'-'9', '*', '#')
            pressed_digit = str(token).strip()
            allow_direct_ext = bool(m_extra.get("allow_direct_ext", False))
            raw_allowed_exts = m_extra.get("allowed_extensions") if isinstance(m_extra.get("allowed_extensions"), list) else []
            allowed_exts = [str(x).strip() for x in raw_allowed_exts if str(x).strip()]
            allowed_exts_set = set(allowed_exts)

            if allow_direct_ext and allowed_exts and pressed_digit.isdigit():
                has_ext_prefix = any(e.startswith(pressed_digit) and len(e) > 1 for e in allowed_exts)
                if has_ext_prefix:
                    collected = pressed_digit
                    max_ext_len = max((len(e) for e in allowed_exts), default=4)
                    while len(collected) < max_ext_len:
                        is_single_menu_opt = (
                            len(collected) == 1
                            and (
                                any(str(c.get("fromPort")) in (collected, f"{collected}:active", f"{collected}:inactive") for c in out_conns)
                                or collected in active_opts
                            )
                        )
                        inter_wait = 1.6 if is_single_menu_opt else 2.5
                        nxt_tok = await _play_pcm_or_wait(b"", wait_after_sec=inter_wait, allow_barge_in=True)
                        if nxt_tok == "__HANGUP__":
                            return {"action": "already_hungup"}
                        if nxt_tok == "__TIMEOUT__" or nxt_tok == "#":
                            break
                        collected += str(nxt_tok).strip()
                        has_longer = any(e.startswith(collected) and len(e) > len(collected) for e in allowed_exts)
                        if collected in allowed_exts_set and not has_longer:
                            break
                        if not any(e.startswith(collected) for e in allowed_exts):
                            break
                    spent_sec = max(1, int(round(asyncio.get_event_loop().time() - menu_enter_ts)))
                    pressed_digit = collected

                if pressed_digit in allowed_exts_set and (
                    len(pressed_digit) > 1
                    or (
                        not any(str(c.get("fromPort")) == pressed_digit for c in out_conns)
                        and pressed_digit not in active_opts
                    )
                ):
                    flow_vars["tuslanan_numara"] = pressed_digit
                    flow_vars["dtmf_input"] = pressed_digit
                    flow_vars["input_length"] = len(pressed_digit)
                    all_u_list = settings.get("users", []) or []
                    u_hit = next((u for u in all_u_list if isinstance(u, dict) and str(u.get("extension") or "").strip() == pressed_digit), None)
                    u_lbl = f"{pressed_digit} - {u_hit.get('full_name') or u_hit.get('username') or 'Abone'}" if u_hit else f"Dahili {pressed_digit}"
                    await append_call_ivr_event(call_id, {
                        "workflow_id": wf_id,
                        "workflow_name": wf_name,
                        "menu_id": m_id,
                        "menu_name": m_name,
                        "digit": pressed_digit,
                        "outcome": "direct_ext",
                        "target_type": "extension",
                        "target_value": pressed_digit,
                        "target_label": f"Doğrudan Dahili: {u_lbl}",
                        "duration_sec": spent_sec,
                    })
                    print(f"[CallFlow Direct Ext] Call {call_id} dialed extension '{pressed_digit}' inside menu '{m_name}'")
                    return {"action": "transfer", "target": pressed_digit, "is_queue": False, "is_ring_group": False}

            dtr_map = m_extra.get("digit_time_rules") if isinstance(m_extra.get("digit_time_rules"), dict) else {}
            digit_tr_cfg = dtr_map.get(pressed_digit) if len(pressed_digit) == 1 else None
            has_digit_tr = isinstance(digit_tr_cfg, dict) and bool(digit_tr_cfg.get("enabled"))
            time_suffix_lbl = ""
            digit_time_state = "active"

            if has_digit_tr:
                digit_time_state, time_desc = _evaluate_digit_time_rule(digit_tr_cfg, settings)
                state_tr_lbl = "Resmi Tatil" if digit_time_state == "holiday" else ("Mesai İçi" if digit_time_state == "active" else "Mesai Dışı")
                time_suffix_lbl = f" ({state_tr_lbl}: {time_desc})"
                if digit_time_state == "active":
                    digit_conn = (
                        next((c for c in out_conns if str(c.get("fromPort")) == pressed_digit), None)
                        or next((c for c in out_conns if str(c.get("fromPort")) == f"{pressed_digit}:active"), None)
                    )
                else:
                    off_spec = _resolve_digit_offhours_spec(digit_tr_cfg, digit_time_state)
                    off_act = off_spec["action"]
                    if off_act == "canvas_port":
                        sub_p = f"{pressed_digit}:holiday" if digit_time_state == "holiday" else f"{pressed_digit}:inactive"
                        digit_conn = (
                            next((c for c in out_conns if str(c.get("fromPort")) == sub_p), None)
                            or next((c for c in out_conns if str(c.get("fromPort")) == f"{pressed_digit}:inactive"), None)
                        )
                    else:
                        flow_vars["tuslanan_numara"] = pressed_digit
                        flow_vars["dtmf_input"] = pressed_digit
                        flow_vars["input_length"] = len(pressed_digit)
                        off_target = off_spec["target"]
                        if off_act == "announcement_hangup":
                            if off_spec["announcement_type"] == "recorded" and off_target:
                                tmp_ann = {"type": "play", "value": off_target, "extra_fields": {"announcement_type": "recorded"}}
                                pcm_off = await asyncio.to_thread(_load_menu_prompt_pcm_8k, tmp_ann, settings, flow_vars)
                                if pcm_off:
                                    await _play_pcm_or_wait(pcm_off, wait_after_sec=0.1, allow_barge_in=False)
                            elif off_spec["tts"]:
                                await _play_tts_text_inline(off_spec["tts"])
                            await append_call_ivr_event(call_id, {
                                "workflow_id": wf_id, "workflow_name": wf_name, "menu_id": m_id, "menu_name": m_name,
                                "digit": pressed_digit, "outcome": digit_time_state,
                                "target_type": "hangup", "target_value": off_target or "tts",
                                "target_label": f"Anons & Kapat{time_suffix_lbl}", "duration_sec": spent_sec,
                            })
                            return {"action": "hangup"}
                        elif off_act == "hangup":
                            await append_call_ivr_event(call_id, {
                                "workflow_id": wf_id, "workflow_name": wf_name, "menu_id": m_id, "menu_name": m_name,
                                "digit": pressed_digit, "outcome": digit_time_state,
                                "target_type": "hangup", "target_value": "hangup",
                                "target_label": f"Çağrı Sonlandırıldı{time_suffix_lbl}", "duration_sec": spent_sec,
                            })
                            return {"action": "hangup"}
                        elif off_act in ("transfer_ext", "transfer_queue", "transfer_ring_group") and off_target:
                            is_q = off_act == "transfer_queue"
                            is_rg = off_act == "transfer_ring_group"
                            await append_call_ivr_event(call_id, {
                                "workflow_id": wf_id, "workflow_name": wf_name, "menu_id": m_id, "menu_name": m_name,
                                "digit": pressed_digit, "outcome": digit_time_state,
                                "target_type": "queue" if is_q else ("ring_group" if is_rg else "extension"),
                                "target_value": off_target,
                                "target_label": f"{off_target}{time_suffix_lbl}", "duration_sec": spent_sec,
                            })
                            return {"action": "transfer", "target": off_target, "is_queue": is_q, "is_ring_group": is_rg}
                        elif off_act == "ai_agent" and off_target:
                            await append_call_ivr_event(call_id, {
                                "workflow_id": wf_id, "workflow_name": wf_name, "menu_id": m_id, "menu_name": m_name,
                                "digit": pressed_digit, "outcome": digit_time_state,
                                "target_type": "ai_agent", "target_value": off_target,
                                "target_label": f"AI Asistan ({off_target}){time_suffix_lbl}", "duration_sec": spent_sec,
                            })
                            return {"action": "ai_agent", "agent_id": off_target}
                        elif off_act == "call_flow" and off_target:
                            sub_wf = next((w for w in (settings.get("workflows") or []) if str(w.get("id")) == off_target), None)
                            await append_call_ivr_event(call_id, {
                                "workflow_id": wf_id, "workflow_name": wf_name, "menu_id": m_id, "menu_name": m_name,
                                "digit": pressed_digit, "outcome": digit_time_state,
                                "target_type": "call_flow", "target_value": off_target,
                                "target_label": f"Akış: {(sub_wf.get('name') if sub_wf else off_target)}{time_suffix_lbl}", "duration_sec": spent_sec,
                            })
                            if sub_wf:
                                sub_eval = _evaluate_workflow_object(sub_wf, settings, flow_vars)
                                if sub_eval:
                                    for pa in (sub_eval.get("pre_announcements") or []):
                                        pcm_pa = await asyncio.to_thread(_load_menu_prompt_pcm_8k, pa, settings, flow_vars)
                                        if pcm_pa:
                                            res_pa = await _play_pcm_or_wait(pcm_pa, wait_after_sec=0.1, allow_barge_in=False)
                                            if res_pa == "__HANGUP__":
                                                return {"action": "already_hungup"}
                                    if sub_eval.get("action") == "interactive_workflow":
                                        cur_wf = sub_eval.get("workflow") or sub_wf
                                        cur_menu = sub_eval.get("menu_node")
                                        invalid_retries = 0
                                        continue
                                    return sub_eval
                            return {"action": "hangup"}
                        else:
                            return {"action": "hangup"}
            else:
                digit_conn = next((c for c in out_conns if str(c.get("fromPort")) == pressed_digit), None)

            has_any_port_for_digit = bool(digit_conn) or any(
                str(c.get("fromPort")) in (pressed_digit, f"{pressed_digit}:active", f"{pressed_digit}:inactive", f"{pressed_digit}:holiday")
                for c in out_conns
            )

            if len(pressed_digit) == 1 and (has_any_port_for_digit or pressed_digit in active_opts):
                flow_vars["tuslanan_numara"] = pressed_digit
                flow_vars["dtmf_input"] = pressed_digit
                flow_vars["input_length"] = len(pressed_digit)
                target_node = node_map.get(digit_conn.get("toNode")) if digit_conn else None
                t_type, t_val, t_label = _describe_workflow_target_node(target_node, settings) if target_node else ("unconnected", "", "Hedef Bağlı Değil")
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": pressed_digit,
                    "outcome": "pressed",
                    "target_type": t_type,
                    "target_value": t_val,
                    "target_label": f"{t_label}{time_suffix_lbl}",
                    "duration_sec": spent_sec,
                })
                cur_wf, cur_menu, term_res = await _follow_next_node(
                    cur_wf, target_node,
                    from_node_id=m_id,
                    from_port=str(digit_conn.get("fromPort") or pressed_digit) if digit_conn else pressed_digit,
                    edge_label=f"Tuş: {pressed_digit}{time_suffix_lbl}",
                    digit=pressed_digit,
                    outcome="pressed",
                    duration_sec=spent_sec,
                )
                invalid_retries = 0
                if term_res:
                    return term_res
                continue

            # Invalid / unmapped digit pressed! Check Hata Sayıcı (max_retries)
            invalid_retries += 1
            err_conn = next((c for c in out_conns if str(c.get("fromPort")) == "error"), None)
            err_node = node_map.get(err_conn.get("toNode")) if err_conn else None

            if invalid_retries < max_retries:
                await append_call_ivr_event(call_id, {
                    "workflow_id": wf_id,
                    "workflow_name": wf_name,
                    "menu_id": m_id,
                    "menu_name": m_name,
                    "digit": pressed_digit,
                    "outcome": "invalid",
                    "target_type": "retry",
                    "target_value": f"{invalid_retries}/{max_retries}",
                    "target_label": f"Hatalı Tuşlama Tekrarı ({invalid_retries}/{max_retries})",
                    "duration_sec": spent_sec,
                })
                if retry_prompt:
                    await _play_tts_text_inline(retry_prompt)
                menu_hops -= 1
                continue

            t_type, t_val, t_label = (
                _describe_workflow_target_node(err_node, settings)
                if err_node
                else ("hangup", "", f"Hata Sayıcı Limiti Doldu ({invalid_retries}/{max_retries})")
            )
            await append_call_ivr_event(call_id, {
                "workflow_id": wf_id,
                "workflow_name": wf_name,
                "menu_id": m_id,
                "menu_name": m_name,
                "digit": pressed_digit,
                "outcome": "invalid",
                "target_type": t_type,
                "target_value": t_val,
                "target_label": t_label,
                "duration_sec": spent_sec,
            })
            cur_wf, cur_menu, term_res = await _follow_next_node(
                cur_wf, err_node,
                from_node_id=m_id,
                from_port="error",
                edge_label=f"Hata Limiti ({invalid_retries}/{max_retries})",
                digit=pressed_digit,
                outcome="invalid",
                duration_sec=spent_sec,
            )
            invalid_retries = 0
            if term_res:
                return term_res

        return {"action": "hangup"}
    finally:
        hungup_flag["closed"] = True
        unregister_dtmf_waiter(call_id)
        reader_task.cancel()
        ami_task.cancel()


async def simulate_call_flow_execution(
    workflow: dict,
    caller_number: str = "05321234567",
    did: str = "08503607390",
    dtmf_inputs: list = None,
    settings: dict = None,
) -> dict:
    """
    Simulates a CallFlow workflow step-by-step (including live Web Service HTTP requests,
    multi-digit input, error counters, compare conditions, loops, and sub-workflows)
    and returns the full execution trace for the UI Simulator modal.
    """
    if settings is None:
        settings = load_settings()
    flow_vars = _create_default_flow_vars(call_id="sim-call-001", did=did, caller_number=caller_number)
    inputs_queue = [str(x).strip() for x in (dtmf_inputs or []) if str(x).strip()]
    trace_steps = []
    visited_node_ids = []

    cur_wf = workflow or {}
    nodes = cur_wf.get("nodes", []) or []
    conns = cur_wf.get("connections", []) or []
    if not nodes:
        return {"status": "error", "message": "Akış içinde düğüm bulunamadı.", "steps": [], "final_action": {"action": "hangup"}}

    incoming_ids = {c.get("toNode") for c in conns if c.get("toNode")}
    cur_node = (
        next((n for n in nodes if str(n.get("type") or "").lower() in ("start", "did", "inbound")), None)
        or next((n for n in nodes if n.get("id") not in incoming_ids), None)
        or nodes[0]
    )

    hops = 0
    while cur_node and hops < 40:
        hops += 1
        nodes = cur_wf.get("nodes", []) or []
        conns = cur_wf.get("connections", []) or []
        node_map = {n.get("id"): n for n in nodes if isinstance(n, dict) and n.get("id")}

        nid = str(cur_node.get("id") or "")
        ntype = str(cur_node.get("type") or "").lower()
        ntitle = str(cur_node.get("title") or ntype)
        ef = cur_node.get("extra_fields") if isinstance(cur_node.get("extra_fields"), dict) else {}
        out_conns = [c for c in conns if c.get("fromNode") == nid]
        visited_node_ids.append(nid)

        # Check terminal node first
        term = _resolve_terminal_workflow_node(cur_node, settings, flow_vars)
        if term:
            if term.get("action") == "sub_workflow":
                target_wf_id = str(term.get("workflow_id") or "").strip()
                all_wfs = settings.get("workflows", [])
                next_wf = next((w for w in all_wfs if str(w.get("id")) == target_wf_id), None)
                if next_wf and target_wf_id not in flow_vars["visited_workflows"]:
                    flow_vars["visited_workflows"].add(target_wf_id)
                    trace_steps.append({
                        "node_id": nid,
                        "node_type": "transfer",
                        "title": ntitle,
                        "detail": f"Başka Arama Akışına Geçiş -> '{next_wf.get('name')}'",
                        "port": "sub_workflow",
                    })
                    cur_wf = next_wf
                    n_nodes = cur_wf.get("nodes", []) or []
                    n_conns = cur_wf.get("connections", []) or []
                    in_ids = {c.get("toNode") for c in n_conns if c.get("toNode")}
                    cur_node = (
                        next((n for n in n_nodes if str(n.get("type") or "").lower() in ("start", "did", "inbound")), None)
                        or next((n for n in n_nodes if n.get("id") not in in_ids), None)
                        or (n_nodes[0] if n_nodes else None)
                    )
                    continue
                trace_steps.append({
                    "node_id": nid,
                    "node_type": ntype,
                    "title": ntitle,
                    "detail": f"Alt Arama Akışı bulunamadı veya döngü engellendi ({target_wf_id})",
                    "port": "hangup",
                })
                return {
                    "status": "success",
                    "steps": trace_steps,
                    "visited_node_ids": visited_node_ids,
                    "flow_vars": {k: v for k, v in flow_vars.items() if k != "visited_workflows"},
                    "final_action": {"action": "hangup"},
                }

            t_desc = f"Hedef: {term.get('target') or term.get('agent_id') or term.get('action')}"
            if term.get("trunk_id"):
                t_desc += f" (Trunk: {term.get('trunk_id')})"
            trace_steps.append({
                "node_id": nid,
                "node_type": ntype,
                "title": ntitle,
                "detail": t_desc,
                "port": "terminal",
            })
            return {
                "status": "success",
                "steps": trace_steps,
                "visited_node_ids": visited_node_ids,
                "flow_vars": {k: v for k, v in flow_vars.items() if k != "visited_workflows"},
                "final_action": term,
            }

        chosen_conn = None
        step_detail = ""
        chosen_port = "output"

        if ntype in ("start", "did", "inbound"):
            step_detail = f"Çağrı Başladı (Arayan: {caller_number}, Hat: {did})"
            chosen_conn = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)

        elif ntype in ("announcement", "play", "playback", "tts"):
            rendered_txt = _render_flow_vars(str(cur_node.get("value") or ""), flow_vars)
            step_detail = f"Sesli Okuma / Anons: '{rendered_txt}'"
            chosen_conn = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)

        elif ntype == "whatsapp_notify":
            rendered_txt = _render_flow_vars(str(cur_node.get("value") or ""), flow_vars)
            to_rec = _render_flow_vars(str(ef.get("recipient") or "{{arayan_numara}}"), flow_vars)
            step_detail = f"WhatsApp Mesajı ({to_rec}): '{rendered_txt}'"
            chosen_conn = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)

        elif ntype == "user_input":
            sim_input = inputs_queue.pop(0) if inputs_queue else ""
            min_d = max(1, int(ef.get("min_digits") or 1))
            max_r = max(1, int(ef.get("max_retries") or 3))
            if len(sim_input) >= min_d:
                flow_vars["tuslanan_numara"] = sim_input
                flow_vars["dtmf_input"] = sim_input
                flow_vars["input_length"] = len(sim_input)
                chosen_port = "output"
                step_detail = f"Müşteri '{sim_input}' tuşladı ({len(sim_input)} hane) -> {{tuslanan_numara}} kaydedildi"
                chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) in ("output", "success", None, "")), out_conns[0] if out_conns else None)
            else:
                chosen_port = "error"
                step_detail = f"Eksik/Boş tuşlama ('{sim_input}') -> Hata Sayıcı ({max_r} deneme) doldu, Hata çıkışına yönlendirildi"
                chosen_conn = (
                    next((c for c in out_conns if str(c.get("fromPort")) == "error"), None)
                    or next((c for c in out_conns if str(c.get("fromPort")) == "timeout"), None)
                )

        elif ntype == "menu":
            sim_digit = inputs_queue.pop(0) if inputs_queue else ""
            max_r = max(1, int(ef.get("max_retries") or 2))
            sim_allow_ext = bool(ef.get("allow_direct_ext", False))
            sim_allowed_exts = {str(x).strip() for x in (ef.get("allowed_extensions") or []) if str(x).strip()}
            if not sim_digit or sim_digit.lower() == "timeout":
                chosen_port = "timeout"
                step_detail = f"Tuşlama yapılmadı (Zaman Aşımı)"
                chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == "timeout"), None)
            elif sim_allow_ext and sim_digit in sim_allowed_exts and (
                len(sim_digit) > 1 or not any(str(c.get("fromPort")) == sim_digit for c in out_conns)
            ):
                flow_vars["tuslanan_numara"] = sim_digit
                flow_vars["dtmf_input"] = sim_digit
                flow_vars["input_length"] = len(sim_digit)
                u_sim = next((u for u in (settings.get("users") or []) if isinstance(u, dict) and str(u.get("extension") or "").strip() == sim_digit), None)
                u_sim_lbl = f"{sim_digit} - {u_sim.get('full_name') or u_sim.get('username') or 'Abone'}" if u_sim else f"Dahili {sim_digit}"
                trace_steps.append({
                    "node_id": nid,
                    "node_type": ntype,
                    "title": ntitle,
                    "detail": f"Menü içinden doğrudan dahili tuşlandı: '{sim_digit}' -> {u_sim_lbl}",
                    "port": "direct_ext",
                })
                return {
                    "status": "success",
                    "steps": trace_steps,
                    "visited_node_ids": visited_node_ids,
                    "flow_vars": {k: v for k, v in flow_vars.items() if k != "visited_workflows"},
                    "final_action": {"action": "transfer", "target": sim_digit, "is_queue": False, "is_ring_group": False},
                }
            else:
                sim_dtr_map = ef.get("digit_time_rules") if isinstance(ef.get("digit_time_rules"), dict) else {}
                sim_tr_cfg = sim_dtr_map.get(sim_digit) if len(sim_digit) == 1 else None
                if isinstance(sim_tr_cfg, dict) and sim_tr_cfg.get("enabled"):
                    t_state, t_desc = _evaluate_digit_time_rule(sim_tr_cfg, settings)
                    st_lbl = "Resmi Tatil" if t_state == "holiday" else ("Mesai İçi" if t_state == "active" else "Mesai Dışı")
                    flow_vars["tuslanan_numara"] = sim_digit
                    flow_vars["dtmf_input"] = sim_digit
                    flow_vars["input_length"] = len(sim_digit)
                    if t_state == "active":
                        d_conn = (
                            next((c for c in out_conns if str(c.get("fromPort")) == sim_digit), None)
                            or next((c for c in out_conns if str(c.get("fromPort")) == f"{sim_digit}:active"), None)
                        )
                        chosen_port = sim_digit
                        step_detail = f"Menüde '{sim_digit}' tuşlandı -> {st_lbl} ({t_desc}) — normal tuş hedefine gider"
                        chosen_conn = d_conn
                    else:
                        off_spec = _resolve_digit_offhours_spec(sim_tr_cfg, t_state)
                        off_act = off_spec["action"]
                        off_t = off_spec["target"]
                        if off_act == "canvas_port":
                            sub_p = f"{sim_digit}:holiday" if t_state == "holiday" else f"{sim_digit}:inactive"
                            d_conn = (
                                next((c for c in out_conns if str(c.get("fromPort")) == sub_p), None)
                                or next((c for c in out_conns if str(c.get("fromPort")) == f"{sim_digit}:inactive"), None)
                            )
                            chosen_port = sub_p
                            step_detail = f"Menüde '{sim_digit}' tuşlandı -> {st_lbl} ({t_desc}) — akış çıkışına yönlendi"
                            chosen_conn = d_conn
                        else:
                            act_map = {
                                "announcement_hangup": ({"action": "hangup"}, f"Anons & Kapat ({off_t or off_spec['tts'][:40]})"),
                                "hangup": ({"action": "hangup"}, "Çağrıyı Sonlandır"),
                                "transfer_ext": ({"action": "transfer", "target": off_t, "is_queue": False, "is_ring_group": False}, f"Dahiliye Aktar: {off_t}"),
                                "transfer_queue": ({"action": "transfer", "target": off_t, "is_queue": True, "is_ring_group": False}, f"Kuyruğa Aktar: {off_t}"),
                                "transfer_ring_group": ({"action": "transfer", "target": off_t, "is_queue": False, "is_ring_group": True}, f"Çalma Grubuna Aktar: {off_t}"),
                                "ai_agent": ({"action": "ai_agent", "agent_id": off_t}, f"AI Asistana Aktar: {off_t}"),
                                "call_flow": ({"action": "call_flow", "target": off_t}, f"Arama Akışına Aktar: {off_t}"),
                            }
                            final_act_obj, act_desc = act_map.get(off_act, ({"action": "hangup"}, "Kapat"))
                            trace_steps.append({
                                "node_id": nid,
                                "node_type": ntype,
                                "title": ntitle,
                                "detail": f"Menüde '{sim_digit}' tuşlandı -> {st_lbl} ({t_desc}) -> {act_desc}",
                                "port": t_state,
                            })
                            return {
                                "status": "success",
                                "steps": trace_steps,
                                "visited_node_ids": visited_node_ids,
                                "flow_vars": {k: v for k, v in flow_vars.items() if k != "visited_workflows"},
                                "final_action": final_act_obj,
                            }
                else:
                    d_conn = next((c for c in out_conns if str(c.get("fromPort")) == sim_digit), None)
                    if d_conn:
                        flow_vars["tuslanan_numara"] = sim_digit
                        flow_vars["dtmf_input"] = sim_digit
                        flow_vars["input_length"] = len(sim_digit)
                        chosen_port = sim_digit
                        step_detail = f"Menüde '{sim_digit}' tuşlandı"
                        chosen_conn = d_conn
                    else:
                        chosen_port = "error"
                        step_detail = f"Geçersiz tuşlama ('{sim_digit}') -> Hata Sayıcı ({max_r} tekrar) sonrası Hata çıkışına yönlendirildi"
                        chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == "error"), None)

        elif ntype == "compare":
            matched_cond, cond_summary = _evaluate_compare_node(cur_node, flow_vars)
            chosen_port = "true" if matched_cond else "false"
            step_detail = f"Karşılaştırma: {cond_summary}"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == chosen_port), None)

        elif ntype == "http_request":
            port_res, trace_info = await _execute_http_request_node(cur_node, flow_vars)
            chosen_port = port_res
            if port_res == "success":
                step_detail = f"Web Servis Başarılı (HTTP {trace_info.get('http_status')}) -> Dönen Numara: '{trace_info.get('extracted_phone')}'"
                if trace_info.get("extracted_message"):
                    step_detail += f" | Mesaj: '{trace_info.get('extracted_message')}'"
            else:
                step_detail = f"Web Servis Hatası: {trace_info.get('error')}"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == port_res), None)
            trace_steps.append({
                "node_id": nid,
                "node_type": ntype,
                "title": ntitle,
                "detail": step_detail,
                "port": chosen_port,
                "http_trace": trace_info,
            })
            cur_node = node_map.get(chosen_conn.get("toNode")) if chosen_conn else None
            continue

        elif ntype == "loop":
            try:
                max_loops = max(1, int(cur_node.get("value") or ef.get("max_loops") or 3))
            except Exception:
                max_loops = 3
            l_counts = flow_vars.setdefault("loop_counts", {})
            l_counts[nid] = l_counts.get(nid, 0) + 1
            chosen_port = "loop" if l_counts[nid] <= max_loops else "completed"
            step_detail = f"Döngü Sayacı: {l_counts[nid]} / {max_loops} -> {'Tekrarla' if chosen_port == 'loop' else 'Limit Doldu'}"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == chosen_port), None)

        elif ntype == "timerule":
            now_tr = datetime.datetime.utcnow() + datetime.timedelta(hours=3)
            is_work_time = (now_tr.weekday() < 5) and (9 <= now_tr.hour < 18)
            chosen_port = "active" if is_work_time else "inactive"
            step_detail = f"Zaman Kuralı: {'Mesai İçi (active)' if is_work_time else 'Mesai Dışı (inactive)'}"
            chosen_conn = next((c for c in out_conns if str(c.get("fromPort")) == chosen_port), out_conns[0] if out_conns else None)

        else:
            step_detail = f"Adım çalıştırıldı ({ntype})"
            chosen_conn = next((c for c in out_conns if c.get("fromPort") in ("output", None, "")), out_conns[0] if out_conns else None)

        trace_steps.append({
            "node_id": nid,
            "node_type": ntype,
            "title": ntitle,
            "detail": step_detail,
            "port": chosen_port,
        })
        cur_node = node_map.get(chosen_conn.get("toNode")) if chosen_conn else None

    return {
        "status": "success",
        "steps": trace_steps,
        "visited_node_ids": visited_node_ids,
        "flow_vars": {k: v for k, v in flow_vars.items() if k != "visited_workflows"},
        "final_action": {"action": "hangup", "reason": "Akış sonuna ulaşıldı"},
    }


def _did_pattern_matches_as(did_val: str, pat_val: str) -> bool:
    d_raw = str(did_val or "").strip()
    p_raw = str(pat_val or "").strip()
    if not d_raw or not p_raw:
        return False
    if p_raw.lower() in ("*", "all"):
        return True
    d = re.sub(r"[^\d+]", "", d_raw).lstrip("+")
    p = re.sub(r"[^\d+*xX]", "", p_raw).lstrip("+")
    if not d or not p:
        return False
    if d == p or (d.lstrip("0") and d.lstrip("0") == p.lstrip("0")):
        return True
    d_dig = re.sub(r"\D", "", d)
    p_dig = re.sub(r"\D", "", p)
    if len(d_dig) >= 10 and len(p_dig) >= 10 and d_dig[-10:] == p_dig[-10:]:
        return True
    return False


_audiosocket_route_overrides = {}


def set_audiosocket_route_override(call_id: str, dest_type: str, dest_target: str, extra: dict = None):
    cid_s = str(call_id or "").strip()
    if not cid_s:
        return
    if len(_audiosocket_route_overrides) > 500:
        for old_k in list(_audiosocket_route_overrides.keys())[:100]:
            _audiosocket_route_overrides.pop(old_k, None)
    entry = {
        "type": str(dest_type or "").strip(),
        "target": str(dest_target or "").strip(),
    }
    if isinstance(extra, dict):
        entry.update(extra)
    _audiosocket_route_overrides[cid_s] = entry


def evaluate_explicit_route_override(dest_type: str, dest_target: str) -> dict:
    settings = load_settings()
    dtype = str(dest_type or "").strip().lower()
    dtarget = str(dest_target or "").strip()
    if dtype in ("ai", "ai_agent"):
        ai_agents = settings.get("ai_agents", [])
        agent = next(
            (a for a in ai_agents if str(a.get("id") or "") == dtarget or str(a.get("name") or "").strip().lower() == dtarget.lower()),
            None,
        ) if dtarget else None
        if not agent and ai_agents:
            agent = next((a for a in ai_agents if a.get("status") != "disabled"), ai_agents[0])
        return {"action": "ai", "agent": agent, "agent_id": agent.get("id") if agent else None}
    if dtype in ("call_flow", "workflow", "ivr"):
        workflows = settings.get("workflows", [])
        wf = next(
            (
                w for w in workflows
                if str(w.get("id") or "") == dtarget
                or str(w.get("extension") or "").strip() == dtarget
                or str(w.get("name") or "").strip().lower() == dtarget.lower()
            ),
            None,
        ) if dtarget else None
        if wf:
            wf_res = _evaluate_workflow_object(wf, settings)
            if wf_res:
                return wf_res
    return {"action": "hangup"}


def _resolve_inbound_destination_action(
    dest_type: str,
    dest_id: str,
    settings: dict,
    matched_rule: dict = None,
    active_users: list = None,
) -> dict:
    """Resolves a target destination (user/group, queue, ring_group, emergency_alert, ai_agent, call_flow, hangup) into an AudioSocket action dict."""
    dtype = str(dest_type or "").strip().lower()
    did_target = str(dest_id or "").strip()
    workflows = settings.get("workflows", [])

    if dtype in ("extension", "user", "agent", "human", "subscriber_group"):
        all_users = active_users if active_users is not None else settings.get("users", [])
        all_groups = settings.get("subscriber_groups", [])
        candidate_ids = []
        if did_target:
            candidate_ids.append(did_target)
        if matched_rule:
            for au in (matched_rule.get("allowed_users") or []):
                if au not in candidate_ids:
                    candidate_ids.append(au)

        resolved_ext = None
        for cid in candidate_ids:
            s_cid = str(cid or "")
            if s_cid.startswith("group_"):
                gid = s_cid.replace("group_", "", 1)
                grp = next((g for g in all_groups if str(g.get("id")) == gid), None)
                if grp:
                    for m in (grp.get("extensions") or grp.get("members") or []):
                        u_match = next((u for u in all_users if str(u.get("id")) == str(m) or str(u.get("extension")) == str(m)), None)
                        if u_match and u_match.get("extension"):
                            resolved_ext = str(u_match.get("extension"))
                            break
            else:
                u_match = next((u for u in all_users if str(u.get("id")) == s_cid or str(u.get("extension")) == s_cid), None)
                if u_match and u_match.get("extension"):
                    resolved_ext = str(u_match.get("extension"))
                elif s_cid.isdigit():
                    resolved_ext = s_cid
            if resolved_ext:
                break

        return {"action": "transfer", "target": str(resolved_ext or did_target or "1000"), "context": "webrtc_agents", "is_queue": False}

    if dtype == "queue":
        all_queues = settings.get("queues", [])
        q_match = next(
            (q for q in all_queues if str(q.get("id")) == str(did_target) or str(q.get("extension")) == str(did_target) or str(q.get("name")) == str(did_target)),
            None
        )
        q_ext = str(q_match.get("extension") or did_target or "2000") if q_match else str(did_target or "2000")
        return {"action": "transfer", "target": q_ext, "context": "webrtc_agents", "is_queue": True}

    if dtype == "ring_group":
        all_rgs = settings.get("ring_groups", [])
        rg_match = next(
            (rg for rg in all_rgs if str(rg.get("id")) == str(did_target) or str(rg.get("extension")) == str(did_target) or str(rg.get("name")) == str(did_target)),
            None
        )
        rg_ext = str(rg_match.get("extension") or did_target or "") if rg_match else str(did_target or "")
        return {"action": "transfer", "target": rg_ext, "context": "webrtc_agents", "is_queue": False, "is_ring_group": True}

    if dtype == "emergency_alert":
        all_eas = settings.get("emergency_alerts", [])
        ea_match = next(
            (ea for ea in all_eas if str(ea.get("id")) == str(did_target) or str(ea.get("extension")) == str(did_target) or str(ea.get("name")) == str(did_target)),
            None
        )
        ea_ext = str(ea_match.get("extension") or did_target or "") if ea_match else str(did_target or "")
        return {"action": "transfer", "target": ea_ext, "context": "webrtc_agents", "is_queue": False, "is_ring_group": False}

    if dtype == "hangup":
        return {"action": "hangup"}

    if dtype in ("ai", "ai_agent"):
        ai_agents = settings.get("ai_agents", [])
        agent = next((a for a in ai_agents if str(a.get("id")) == str(did_target)), None) if did_target else None
        if not agent and ai_agents:
            agent = next((a for a in ai_agents if a.get("status") != "disabled"), ai_agents[0])
        return {"action": "ai", "agent": agent, "agent_id": agent.get("id") if agent else did_target}

    if dtype in ("call_flow", "ivr", "workflow"):
        workflow = next((w for w in workflows if str(w.get("id")) == str(did_target)), None)
        if not workflow and workflows:
            workflow = workflows[0]
        if not workflow:
            ai_agents = settings.get("ai_agents", [])
            return {"action": "ai", "agent": ai_agents[0] if ai_agents else None}
        wf_res = _evaluate_workflow_object(workflow, settings)
        if wf_res:
            return wf_res

    return {"action": "hangup"}


def _build_inbound_time_condition_action(
    tc_eval: dict,
    matched_rule: dict,
    settings: dict,
    active_users: list = None,
) -> dict:
    """Builds the AudioSocket action dict when an inbound rule's Time Condition triggers (lunch / after_hours / holiday)."""
    tc_state = str(tc_eval.get("state") or "after_hours")
    tc_reason = str(tc_eval.get("reason") or "Mesai Dışı")
    route = tc_eval.get("selected_route") or {}
    act = str(route.get("action") or "announcement_hangup").strip().lower()
    ann_type = str(route.get("announcement_type") or "recorded").strip().lower()
    ann_id = str(route.get("announcement_id") or "").strip()
    tts_text = str(route.get("tts_text") or "").strip()

    pre_announcements = []
    if act in ("announcement_hangup", "announcement_then_route"):
        if ann_type == "recorded" and ann_id:
            pre_announcements.append({
                "type": "announcement",
                "value": ann_id,
                "extra_fields": {"announcement_type": "recorded"},
            })
        elif tts_text:
            pre_announcements.append({
                "type": "tts",
                "value": tts_text,
                "extra_fields": {"announcement_type": "tts"},
            })
        elif ann_id:
            pre_announcements.append({
                "type": "announcement",
                "value": ann_id,
                "extra_fields": {"announcement_type": "recorded"},
            })

    state_label_map = {
        "lunch": "Öğle Arası",
        "holiday": "Resmi Tatil",
        "after_hours": "Mesai Dışı",
    }
    state_label = state_label_map.get(tc_state, "Mesai Dışı")
    trace_entry = {
        "node_id": f"inbound_tc_{matched_rule.get('id') or 'rule'}",
        "node_type": "timerule",
        "title": f"Gelen Kural Zaman Koşulu ({matched_rule.get('name') or 'Kural'})",
        "detail": f"{state_label}: {tc_reason} -> {act}",
        "port": tc_state,
    }

    if act in ("announcement_hangup", "hangup"):
        return {
            "action": "hangup",
            "pre_announcements": pre_announcements,
            "time_condition_applied": True,
            "time_condition_state": tc_state,
            "reason": tc_reason,
            "trace_steps": [trace_entry],
        }

    alt_type = str(route.get("destination_type") or "").strip().lower()
    alt_id = str(route.get("destination_id") or "").strip()
    if alt_type and (alt_type == "hangup" or alt_id):
        alt_res = _resolve_inbound_destination_action(
            alt_type, alt_id, settings, matched_rule=None, active_users=active_users
        )
    else:
        alt_res = {"action": "hangup"}

    existing_pre = list(alt_res.get("pre_announcements") or [])
    alt_res["pre_announcements"] = pre_announcements + existing_pre
    alt_res["time_condition_applied"] = True
    alt_res["time_condition_state"] = tc_state
    alt_res["reason"] = tc_reason
    alt_res["trace_steps"] = [trace_entry] + list(alt_res.get("trace_steps") or [])
    return alt_res


def evaluate_call_flow_action(did: str) -> dict:
    """
    Evaluates Inbound Rules (specific > extension > all), Time Conditions (work hours / lunch / holiday),
    and Visual CallFlow workflows for the given DID.
    Returns a dictionary describing the route action:
      - {"action": "interactive_workflow", "workflow": wf, "menu_node": node, "pre_announcements": [...]}
      - {"action": "transfer", "target": "1000", "context": "webrtc_agents"}
      - {"action": "hangup", "pre_announcements": [...], "time_condition_applied": True/False}
      - {"action": "ai", "agent": ai_agent_dict, "agent_id": "..."}
    """
    if not did:
        did = "s"
    
    settings = load_settings()
    inbound_rules = settings.get("inbound_rules", [])
    trunks = settings.get("trunks", [])

    from backend.services.inbound_routing import (
        load_active_users_merged,
        match_inbound_rule_extension,
        evaluate_inbound_time_condition,
    )
    active_users = load_active_users_merged(settings)
    
    # 1. Match Inbound Rule (Priority: specific > extension > all)
    active_inbound_rules = [r for r in inbound_rules if r.get("active") is not False and r.get("enabled") is not False]
    matched_specific = None
    matched_extension = None
    matched_extension_res = None
    matched_catchall = None
    for rule in active_inbound_rules:
        match_mode = str(rule.get("did_match_mode") or "all").strip().lower()
        if match_mode == "all":
            if not matched_catchall:
                matched_catchall = rule
        elif match_mode == "specific":
            patterns = rule.get("did_patterns", [])
            for p in patterns:
                if _did_pattern_matches_as(did, p):
                    matched_specific = rule
                    break
            if matched_specific:
                break
        elif match_mode == "extension":
            if not matched_extension:
                ext_r = match_inbound_rule_extension(rule, did, settings, users=active_users)
                if ext_r.get("matched"):
                    matched_extension = rule
                    matched_extension_res = ext_r

    if matched_specific:
        matched_rule = matched_specific
        matched_mode = "specific"
    elif matched_extension:
        matched_rule = matched_extension
        matched_mode = "extension"
    else:
        matched_rule = matched_catchall
        matched_mode = "all"

    # Check if DID matches any configured trunk DID when no inbound rules exist
    trunk_dids = []
    for t in trunks:
        if t.get("enabled") is False or str(t.get("status") or "").lower() == "disabled":
            continue
        for k in ("did_number", "username"):
            tv = str(t.get(k) or "").strip()
            if tv and re.search(r"\d{7,}", tv):
                trunk_dids.append(tv)
    did_matches_trunk = any(_did_pattern_matches_as(did, td) for td in trunk_dids) if trunk_dids else False

    if not matched_rule:
        # Unmapped inbound DID -> Inbound Rules are the single source of truth; terminate unmapped DID calls
        if active_inbound_rules or (trunk_dids and did != "s" and not did_matches_trunk) or did == "s":
            if did != "s" or active_inbound_rules:
                return {
                    "action": "hangup",
                    "unmapped_did": True,
                    "reason": f"Gelen DID numarası ({did}) sistemde tanımlı değil",
                }
        ai_agents = settings.get("ai_agents", [])
        active_agent = next((a for a in ai_agents if a.get("status") != "disabled"), ai_agents[0] if ai_agents else None)
        return {"action": "ai", "agent": active_agent, "agent_id": active_agent.get("id") if active_agent else None}

    # 1.5 Evaluate Inbound Rule Time Condition (Mesai / Öğle Arası / Resmi Tatil)
    _rule_mcp = matched_rule.get("missed_call_policy") if isinstance(matched_rule.get("missed_call_policy"), dict) else {}
    _rule_nm = str(matched_rule.get("name") or "").strip()

    def _attach_rule_policy(res_obj: dict) -> dict:
        if isinstance(res_obj, dict):
            res_obj["missed_call_policy"] = _rule_mcp
            if _rule_nm and not res_obj.get("matched_rule_name"):
                res_obj["matched_rule_name"] = _rule_nm
        return res_obj

    tc_cfg = matched_rule.get("time_condition")
    if isinstance(tc_cfg, dict) and tc_cfg.get("enabled"):
        rule_tid = str(matched_rule.get("tenant_id") or "tenant-default")
        tc_eval = evaluate_inbound_time_condition(tc_cfg, settings, tenant_id=rule_tid)
        if not tc_eval.get("is_open"):
            print(
                f"[Inbound TimeCondition] Rule '{matched_rule.get('name')}' DID={did} -> "
                f"state={tc_eval.get('state')} ({tc_eval.get('reason')})"
            )
            return _attach_rule_policy(
                _build_inbound_time_condition_action(
                    tc_eval, matched_rule, settings, active_users=active_users
                )
            )

    # 2. Extension-matched DID routing
    if matched_mode == "extension" and matched_extension_res:
        if matched_extension_res.get("extension"):
            return _attach_rule_policy({
                "action": "transfer",
                "target": str(matched_extension_res["extension"]),
                "context": "webrtc_agents",
                "is_queue": False,
                "extension_matched": True,
            })
        if matched_extension_res.get("use_fallback"):
            return _attach_rule_policy(
                _resolve_inbound_destination_action(
                    matched_extension_res.get("fallback_destination_type") or "hangup",
                    matched_extension_res.get("fallback_destination_id") or "",
                    settings,
                    matched_rule=None,
                    active_users=active_users,
                )
            )
        return _attach_rule_policy({
            "action": "hangup",
            "unmapped_did": True,
            "reason": f"Gelen DID ({did}) için eşleşen aktif dahili bulunamadı",
        })

    dest_type = str(matched_rule.get("destination_type") or "").strip().lower()
    dest_id = str(matched_rule.get("destination_id") or "").strip()

    # If the matched rule was saved without a target ("Seçiniz" / unassigned), do not misroute to AI or ext 1000
    has_legacy_user_dest = (
        dest_type in ("extension", "user", "agent", "human", "subscriber_group")
        and bool(matched_rule.get("allowed_users"))
    )
    if not dest_type or dest_type in ("none", "unassigned") or (dest_type != "hangup" and not dest_id and not has_legacy_user_dest):
        return _attach_rule_policy({
            "action": "hangup",
            "unmapped_did": True,
            "reason": f"Gelen arama kuralı ({matched_rule.get('name') or did}) için hedef seçilmemiş",
        })

    return _attach_rule_policy(
        _resolve_inbound_destination_action(
            dest_type, dest_id, settings, matched_rule=matched_rule, active_users=active_users
        )
    )

def get_ai_agent_for_did(did: str) -> dict:
    """Finds the AI Agent configured for the dialed DID via Inbound Rules -> Call Flow."""
    eval_res = evaluate_call_flow_action(did)
    return eval_res.get("agent")

try:
    import audioop as _audioop
except Exception:
    _audioop = None

try:
    import numpy as _np
except Exception:
    _np = None

_FIR_LP_KERNELS = {}


def _get_telephony_lp_kernel(in_rate: int):
    """Returns a cached Blackman-windowed sinc anti-aliasing low-pass FIR kernel (3.55 kHz cutoff + gentle +1.6 dB chest warmth shelf)."""
    if _np is None:
        return None
    rate_i = int(in_rate or 24000)
    k = _FIR_LP_KERNELS.get(rate_i)
    if k is not None:
        return k
    # Odd tap count gives symmetric linear phase (~0.5ms latency), preserves 3.55 kHz vocal clarity, and rejects >4.2 kHz aliases
    taps = 25 if rate_i >= 24000 else 19
    half = taps // 2
    n = _np.arange(-half, half + 1, dtype=_np.float64)
    win = _np.blackman(taps)

    fc_main = 3550.0 / float(rate_i)
    h_main = 2.0 * fc_main * _np.sinc(2.0 * fc_main * n) * win
    h_main /= float(_np.sum(h_main))

    # Subtle linear-phase chest-warmth presence boost (~200-550 Hz) so voices retain fullness on narrowband 8kHz G.711 lines
    fc_warm_hi = 550.0 / float(rate_i)
    fc_warm_lo = 160.0 / float(rate_i)
    h_hi = 2.0 * fc_warm_hi * _np.sinc(2.0 * fc_warm_hi * n) * win
    h_lo = 2.0 * fc_warm_lo * _np.sinc(2.0 * fc_warm_lo * n) * win
    h_hi /= max(float(_np.sum(h_hi)), 1e-9)
    h_lo /= max(float(_np.sum(h_lo)), 1e-9)
    h_band = h_hi - h_lo

    h = h_main + 0.16 * h_band
    # Keep 1 kHz / DC unity gain
    s = float(_np.sum(h))
    if s != 0.0:
        h /= s
    k_f32 = h.astype(_np.float32)
    _FIR_LP_KERNELS[rate_i] = k_f32
    return k_f32


def _soft_limit_telephony_pcm(samples_f32, gain: float = 0.85):
    """Applies telephony headroom gain + smooth soft-knee tanh limiter so G.711 PCMU/PCMA stays full without clipping or tearing."""
    y = samples_f32 * gain if gain != 1.0 else samples_f32.copy()
    abs_y = _np.abs(y)
    knee = 23000.0
    ceiling_span = 5500.0
    over = abs_y > knee
    if _np.any(over):
        y[over] = _np.sign(y[over]) * (knee + ceiling_span * _np.tanh((abs_y[over] - knee) / ceiling_span))
    return _np.clip(_np.rint(y), -28500.0, 28500.0).astype("<i2")


async def _transcribe_utterance_backup_stt(
    pcm_8k_bytes: bytes,
    api_key: str,
    directory_hint: str = "",
) -> str:
    """
    Fast (~300-450ms) non-Live Gemini 2.5 Flash STT fallback used ONLY when Gemini Live's
    server-side audio VAD stalls for >=2.2s after a clear customer utterance.
    Wraps 8kHz mono PCM16 into an in-memory WAV and transcribes cleanly even over background noise.
    """
    if not pcm_8k_bytes or len(pcm_8k_bytes) < 1600 or not api_key:
        return ""
    try:
        import io
        import wave
        import httpx

        wav_buf = io.BytesIO()
        with wave.open(wav_buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(8000)
            wf.writeframes(pcm_8k_bytes)
        wav_b64 = base64.b64encode(wav_buf.getvalue()).decode("ascii")

        hint_part = ""
        if directory_hint:
            hint_part = f" Olası şirket personeli isimleri: {directory_hint}."
        prompt_txt = (
            "Bu telefon ses kaydında arayan kişinin söylediği Türkçe (veya İngilizce) sözleri "
            "tam olarak, yorum veya açıklama eklemeden yalnızca konuşulan metin olarak yaz. "
            "Sadece arka plan gürültüsü, nefes veya anlaşılmaz ses varsa tamamen boş döndür."
            + hint_part
        )

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
        body = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": prompt_txt},
                        {"inlineData": {"mimeType": "audio/wav", "data": wav_b64}},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.0,
                "maxOutputTokens": 120,
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(url, json=body)
            if resp.status_code != 200:
                print(f"[Gemini Backup STT Warning] HTTP {resp.status_code}: {resp.text[:160]}")
                return ""
            data = resp.json()
            cands = data.get("candidates") or []
            if not cands:
                return ""
            parts = ((cands[0].get("content") or {}).get("parts") or [])
            txt = " ".join(str(p.get("text") or "").strip() for p in parts if isinstance(p, dict)).strip()
            txt = re.sub(r'^["\'`]+|["\'`]+$', "", txt).strip()
            low = txt.lower()
            if not txt or low in ("boş", "yok", "sessiz", "gürültü", "anlaşılmadı", "none", "empty", "silence", "noise", "-", "..."):
                return ""
            return txt
    except Exception as e_bstt:
        print(f"[Gemini Backup STT Error]: {e_bstt}")
        return ""


def resample_8k_to_16k(data: bytes, state_holder: list = None) -> bytes:
    """Resamples 8kHz mono 16-bit PCM to 16kHz mono 16-bit PCM using C-speed audioop.ratecv with persistent state."""
    if not data:
        return b""
    if _audioop is not None:
        try:
            st = state_holder[0] if (state_holder is not None and len(state_holder) > 0) else None
            converted, new_st = _audioop.ratecv(data, 2, 1, 8000, 16000, st)
            if state_holder is not None:
                if len(state_holder) > 0:
                    state_holder[0] = new_st
                else:
                    state_holder.append(new_st)
            return converted
        except Exception:
            pass
    out = bytearray(len(data) * 2)
    for i in range(0, len(data), 2):
        sample = data[i:i+2]
        out[i*2:i*2+2] = sample
        out[i*2+2:i*2+4] = sample
    return bytes(out)


def resample_pcm_to_8k(data: bytes, in_rate: int = 24000, leftover: bytearray = None, state_holder: list = None) -> bytes:
    """
    Anti-aliased telephony downsampler (24kHz/16kHz -> 8kHz mono 16-bit PCM) for Asterisk AudioSocket.
    Uses a cached Blackman-windowed sinc low-pass FIR filter (3.3 kHz cutoff) with continuous overlap tail
    and soft-knee headroom limiting so sibilants never alias and G.711 PCMU/PCMA never clips/tears.
    """
    if not data:
        return b""

    # Ensure even byte alignment across streaming TCP/WS chunks
    if leftover is not None and len(leftover) > 0:
        data = bytes(leftover) + data
        leftover.clear()
    if len(data) % 2 == 1:
        if leftover is not None:
            leftover.append(data[-1])
        data = data[:-1]
    if not data:
        return b""

    rate_i = int(in_rate or 24000)

    # Fast anti-aliased C-speed NumPy FIR path for integer decimation ratios (24kHz -> 8kHz, 16kHz -> 8kHz, 8kHz -> 8kHz)
    if _np is not None and rate_i in (8000, 16000, 24000, 32000, 48000):
        try:
            x = _np.frombuffer(data, dtype="<i2").astype(_np.float32)
            if x.size == 0:
                return b""
            if rate_i == 8000:
                return _soft_limit_telephony_pcm(x, gain=0.82).tobytes()

            ratio = rate_i // 8000
            kernel = _get_telephony_lp_kernel(rate_i)
            tail_len = len(kernel) - 1

            st = state_holder[0] if (state_holder is not None and len(state_holder) > 0) else None
            if not isinstance(st, dict) or st.get("in_rate") != rate_i or st.get("tail_len") != tail_len:
                st = {
                    "in_rate": rate_i,
                    "tail_len": tail_len,
                    "tail": _np.zeros(tail_len, dtype=_np.float32),
                    "phase": 0,
                    "agc_gain": 0.90,
                }

            buf = _np.concatenate((st["tail"], x))
            y_full = _np.convolve(buf, kernel, mode="valid")
            st["tail"] = buf[-tail_len:].copy()

            phase = int(st.get("phase", 0))
            dec = y_full[phase::ratio]
            st["phase"] = (phase - (len(y_full) % ratio)) % ratio

            if dec.size == 0:
                if state_holder is not None:
                    if len(state_holder) > 0:
                        state_holder[0] = st
                    else:
                        state_holder.append(st)
                return b""

            # Smooth broadcast telephony RMS leveler (keeps later turns as rich/full as turn 1 without pumping or G.711 thinning)
            prev_gain = float(st.get("agc_gain", 0.90))
            chunk_rms = float(_np.sqrt(_np.mean(dec * dec)))
            if chunk_rms >= 450.0:
                desired_gain = max(0.76, min(1.85, 5400.0 / chunk_rms))
                alpha = 0.22 if desired_gain > prev_gain else 0.42
                new_gain = prev_gain + alpha * (desired_gain - prev_gain)
            else:
                # Hold gain steady across pauses so silence/breath noise is never pumped up
                new_gain = prev_gain
            st["agc_gain"] = new_gain

            if state_holder is not None:
                if len(state_holder) > 0:
                    state_holder[0] = st
                else:
                    state_holder.append(st)

            if abs(new_gain - prev_gain) > 1e-4 and dec.size > 1:
                gain_ramp = _np.linspace(prev_gain, new_gain, dec.size, dtype=_np.float32)
                leveled = dec * gain_ramp
            else:
                leveled = dec * new_gain
            return _soft_limit_telephony_pcm(leveled, gain=1.0).tobytes()
        except Exception:
            pass

    # Non-integer rate fallback via audioop.ratecv + headroom scaling
    if _audioop is not None and rate_i not in (16000, 24000):
        try:
            st = state_holder[0] if (state_holder is not None and len(state_holder) > 0) else None
            if isinstance(st, dict):
                st = None
            converted, new_st = _audioop.ratecv(data, 2, 1, rate_i, 8000, st)
            converted = _audioop.mul(converted, 2, 0.78)
            if state_holder is not None:
                if len(state_holder) > 0:
                    state_holder[0] = new_st
                else:
                    state_holder.append(new_st)
            return converted
        except Exception:
            pass

    # Pure-Python moving-average anti-alias fallback (naturally low-passes before decimation)
    import array
    samples = array.array('h', data)
    num_samples = len(samples)

    ratio = max(1, int(round(rate_i / 8000.0)))
    remainder = num_samples % ratio

    usable_samples = num_samples - remainder
    if remainder > 0 and leftover is not None:
        leftover.extend(samples[usable_samples:].tobytes())

    out_samples = array.array('h')
    denom = ratio * 1.28  # includes ~0.78 headroom factor
    for i in range(0, usable_samples, ratio):
        val = int(sum(int(samples[i + j]) for j in range(ratio)) / denom)
        if val > 28500:
            val = 28500
        elif val < -28500:
            val = -28500
        out_samples.append(val)

    return out_samples.tobytes()

async def send_initial_silence(writer: asyncio.StreamWriter):
    """Sends 320-byte silence frames (20ms) to Asterisk to prevent rtptimeout during handshake."""
    silence_frame = b'\x10' + (320).to_bytes(2, byteorder='big') + b'\x00' * 320
    try:
        while True:
            writer.write(silence_frame)
            await writer.drain()
            await asyncio.sleep(0.02)
    except asyncio.CancelledError:
        pass
    except Exception:
        pass

def clean_ai_transcript(text: str) -> str:
    """Cleans English thoughts, planning headers and markdown bold sections from AI transcript."""
    import re
    if not text:
        return ""
    
    # 1. Remove markdown bold sections like **Acknowledge and Inquire** or **Planning**
    text = re.sub(r"\*\*.*?\*\*", "", text)
    
    # 2. Split into lines and filter out English lines
    cleaned_lines = []
    english_keywords = {
        "acknowledge", "concluding", "initiating", "dialogue", "protocol", "response", 
        "locating", "address", "extracting", "satisfy", "gratitude", "satisfaction", 
        "terminating", "farewell", "satisfactory", "interaction"
    }
    
    for line in text.split("\n"):
        line_clean = line.strip()
        if not line_clean:
            continue
        
        # Check if line contains primarily English words
        words = [w.lower().strip(".,!?*:-") for w in line_clean.split()]
        if not words:
            continue
            
        # If more than 25% of the words are English keywords or match typical English structure
        english_word_count = sum(1 for w in words if w in english_keywords or w in {"i", "the", "and", "to", "a", "of", "in", "for", "is", "with", "my", "it"})
        if len(words) > 0 and (english_word_count / len(words)) >= 0.25:
            # Skip this line as it's planning/thoughts in English
            continue
            
        cleaned_lines.append(line_clean)
        
    return "\n".join(cleaned_lines).strip()

async def write_db_transcript(call_id: str, speaker: str, text: str):
    """Saves transcript line to PostgreSQL database and broadcasts it to UI."""
    if speaker == "ai":
        text = clean_ai_transcript(text)
        if not text:  # Don't save empty text
            return
            
    print(f"[{speaker.upper()}]: {text}")
    async with AsyncSessionLocal() as session:
        transcript = Transcript(call_id=call_id, speaker=speaker, text=text)
        session.add(transcript)
        await session.commit()
    # Broadcast to agent consoles via FastAPI REST endpoint (bridging process boundaries)
    try:
        import httpx
        async with httpx.AsyncClient() as client:
            await client.post("http://localhost:8000/api/transcripts/broadcast", json={
                "call_id": call_id,
                "speaker": speaker,
                "text": text
            }, timeout=1.0)
    except Exception as e:
        print(f"[HTTP Broadcast Error]: {e}")

async def register_call_db(call_id: str):
    """Inserts call start record if not exists."""
    async with AsyncSessionLocal() as session:
        # Check if exists
        db_call = await session.get(Call, call_id)
        if not db_call:
            new_call = Call(
                id=call_id, 
                caller_number="Bilinmeyen Temsilci", 
                callee_number="Santral AI",
                status="in_progress",
                start_time=datetime.datetime.utcnow(),
                answered_at=datetime.datetime.utcnow()
            )
            session.add(new_call)
            await session.commit()

async def end_call_db(call_id: str, summary: str = None, hangup_source: str = None):
    """Updates call record to completed."""
    async with AsyncSessionLocal() as session:
        db_call = await session.get(Call, call_id)
        if db_call:
            cur_hsrc = str(getattr(db_call, "hangup_source", "") or "").strip()
            # If the call was redirected/handed off to an extension, queue, or external trunk via AMI Redirect,
            # the AudioSocket TCP stream closes while the call is still ringing/active in Asterisk.
            # Do NOT prematurely close the Call record in DB; Asterisk's `h` extension (/api/calls/end) will finalize it.
            if cur_hsrc.startswith(("direct:", "queue:", "transfer:", "callflow_external:")) or db_call.status == "transferred":
                if summary and not db_call.summary:
                    db_call.summary = summary
                    await session.commit()
                print(f"[AudioSocket] Skipping premature end_call_db for handed-off call {call_id} (hangup_source={cur_hsrc})")
                return

            db_call.status = "completed" if db_call.status == "in_progress" else db_call.status
            db_call.end_time = datetime.datetime.utcnow()
            ans_ref = getattr(db_call, "answered_at", None) or db_call.start_time
            if ans_ref and db_call.status in ("completed", "transferred"):
                db_call.talk_duration = max(0, int((db_call.end_time - ans_ref).total_seconds()))
            elif db_call.status in ("blocked", "no_answer", "busy", "cancelled", "failed"):
                db_call.talk_duration = 0
            if summary:
                db_call.summary = summary
            if hangup_source:
                db_call.hangup_source = hangup_source
                if hangup_source in ("ai", "customer", "agent", "system") and not getattr(db_call, "ended_by", None):
                    db_call.ended_by = hangup_source
            db_call.recording_path = f"/api/recordings/{call_id}.wav"
            await session.commit()
            
            # Sync recording from Asterisk monitor directory to project recordings directory
            try:
                project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
                rec_dir = os.path.join(project_root, "recordings")
                os.makedirs(rec_dir, exist_ok=True)
                spool_file = f"/var/spool/asterisk/monitor/{call_id}.wav"
                dest_file = os.path.join(rec_dir, f"{call_id}.wav")
                if os.path.exists(spool_file):
                    import shutil
                    shutil.copy2(spool_file, dest_file)
                    print(f"[Recording Synced]: {spool_file} -> {dest_file}")
                if db_call.status in ("completed", "transferred"):
                    from backend.main import _get_call_wav_duration_seconds
                    wav_sec = _get_call_wav_duration_seconds(call_id)
                    if wav_sec is not None and wav_sec > 0:
                        db_call.talk_duration = wav_sec
                        await session.commit()
            except Exception as e:
                print(f"[Recording Sync Error]: {e}")
            
            try:
                from backend.main import process_call_recording_and_retention
                asyncio.create_task(process_call_recording_and_retention(call_id))
            except Exception as e:
                print(f"[AMI] Failed to schedule dynamic recording retention & analyzer task: {e}")

async def get_all_knowledge_base_context(tenant_id: str = "tenant-default") -> str:
    """Backward-compatible wrapper returning Smart Two-Tier Voice AI RAG context."""
    from backend.services.rag_service import get_voice_ai_rag_context
    ctx, _is_large, _stats = await get_voice_ai_rag_context(tenant_id=tenant_id)
    return ctx


async def fetch_customer_crm_context_for_ai(call_id: str, did: str, ai_agent: dict) -> str:
    """
    Çağrı başladığında AI görüşüyorsa:
    Müşterinin arayan numarasını (Caller ID) alır, hem yerel Rehber / Randevu kayıtlarına
    hem de AI Agent'ın yapılandırılmış müşteri CRM API'sine bağlanarak müşteri verilerini çeker.
    Çekilen verileri ve CRM konuşma ilerletme kurallarını (crm_prompt_mapping) sistem talimatına enjekte eder.
    """
    if not ai_agent or not ai_agent.get("crm_enabled", True):
        return ""

    try:
        from sqlalchemy import select
        from backend.database.models import Contact, Appointment

        caller_raw = ""
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, call_id)
            if db_call and db_call.caller_number:
                caller_raw = str(db_call.caller_number).strip()

        if not caller_raw or caller_raw in ("Bilinmeyen", "Bilinmeyen Temsilci", "s", "unknown"):
            return ""

        caller_clean = "".join(ch for ch in caller_raw if ch.isdigit())
        last_10 = caller_clean[-10:] if len(caller_clean) >= 10 else caller_clean

        crm_sections = []
        lookup_local = bool(ai_agent.get("crm_lookup_local_contacts", True))

        # 1. Local Contacts & Appointments Lookup (using exact ORM columns)
        if lookup_local and caller_clean:
            try:
                async with AsyncSessionLocal() as session:
                    res_c = await session.execute(select(Contact))
                    for c in res_c.scalars().all():
                        c_digits = "".join(ch for ch in str(getattr(c, "phone_number", "") or "") if ch.isdigit())
                        if c_digits and (c_digits == caller_clean or (len(last_10) >= 7 and c_digits.endswith(last_10))):
                            full_nm = f"{getattr(c, 'first_name', '') or ''} {getattr(c, 'last_name', '') or ''}".strip() or "Kayıtlı Müşteri"
                            crm_sections.append(
                                f"- Müşteri Adı Soyadı: {full_nm}\n"
                                f"- Telefon: {getattr(c, 'phone_number', '') or caller_raw}\n"
                                f"- E-Posta: {getattr(c, 'email', '') or 'Belirtilmemiş'}"
                            )
                            break

                    res_a = await session.execute(select(Appointment).order_by(Appointment.id.desc()).limit(30))
                    matched_apps = []
                    for a in res_a.scalars().all():
                        a_digits = "".join(ch for ch in str(getattr(a, "customer_phone", "") or "") if ch.isdigit())
                        if a_digits and (a_digits == caller_clean or (len(last_10) >= 7 and a_digits.endswith(last_10))):
                            appt_t = getattr(a, "appointment_time", None)
                            appt_s = appt_t.strftime("%d.%m.%Y %H:%M") if hasattr(appt_t, "strftime") else str(appt_t or "-")
                            matched_apps.append(
                                f"  * Randevu Tarihi: {appt_s} | Durum: {getattr(a, 'status', '-')} | Not: {getattr(a, 'notes', None) or '-'}"
                            )
                    if matched_apps:
                        crm_sections.append("- Mevcut Randevu Kayıtları:\n" + "\n".join(matched_apps[:3]))
            except Exception as loc_err:
                print(f"[AI CRM Local Lookup Warning]: {loc_err}")

        # 1B. Cross-Call Customer Memory (returning caller's last 3 call summaries)
        if isinstance(ai_agent, dict) and ai_agent.get("cross_call_memory_enabled") and caller_clean:
            try:
                from backend.services.ai_voice_enhancements import fetch_cross_call_memory_block
                mem_tid = str(ai_agent.get("tenant_id") or "tenant-default")
                mem_block = await fetch_cross_call_memory_block(caller_raw, call_id, tenant_id=mem_tid, max_calls=3)
                if mem_block:
                    crm_sections.append(mem_block.strip())
            except Exception as mem_err:
                print(f"[CrossCallMemory Inject Warning]: {mem_err}")

        # 2. External Customer CRM REST API Lookup
        crm_api_url = str(ai_agent.get("crm_api_url") or "").strip()
        if crm_api_url:
            def _sub_vars(tpl: str) -> str:
                return (
                    tpl.replace("{caller}", caller_raw)
                       .replace("{caller_clean}", caller_clean)
                       .replace("{phone}", caller_clean)
                       .replace("{last10}", last_10)
                       .replace("{call_id}", str(call_id or ""))
                       .replace("{did}", str(did or ""))
                )

            resolved_url = _sub_vars(crm_api_url)
            api_method = str(ai_agent.get("crm_api_method") or "GET").upper()
            auth_type = str(ai_agent.get("crm_auth_type") or "none").lower()
            auth_header = str(ai_agent.get("crm_auth_header_name") or "X-API-Key").strip()
            auth_token = str(ai_agent.get("crm_auth_token") or "").strip()
            req_body_tpl = str(ai_agent.get("crm_request_body_template") or "").strip()

            headers = {"Accept": "application/json", "User-Agent": "AIDA-AI-Voice-CRM/2.5"}
            if auth_type == "bearer" and auth_token:
                headers["Authorization"] = f"Bearer {auth_token}"
            elif auth_type == "api_key" and auth_token:
                headers[auth_header or "X-API-Key"] = auth_token
            elif auth_type == "basic" and auth_token:
                import base64
                b64_val = base64.b64encode(auth_token.encode("utf-8")).decode("utf-8") if ":" in auth_token else auth_token
                headers["Authorization"] = f"Basic {b64_val}"

            try:
                import httpx
                from backend.services.auth_service import validate_outbound_url
                ok_pre, err_pre = validate_outbound_url(resolved_url, allow_private=True)
                if not ok_pre:
                    print(f"[Pre-Call CRM SSRF Blocked]: {err_pre}")
                    return ""
                verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
                async with httpx.AsyncClient(timeout=3.5, verify=verify_tls) as client:
                    if api_method == "POST":
                        headers["Content-Type"] = "application/json"
                        if req_body_tpl:
                            body_str = _sub_vars(req_body_tpl)
                            try:
                                resp = await client.post(resolved_url, json=json.loads(body_str), headers=headers)
                            except Exception:
                                resp = await client.post(resolved_url, content=body_str.encode("utf-8"), headers=headers)
                        else:
                            resp = await client.post(
                                resolved_url,
                                json={"caller": caller_raw, "caller_clean": caller_clean, "call_id": call_id, "did": did},
                                headers=headers
                            )
                    else:
                        resp = await client.get(resolved_url, headers=headers)

                    if resp.status_code < 400:
                        try:
                            ext_json = resp.json()
                            crm_sections.append(f"- Harici Müşteri CRM Verisi (JSON):\n{json.dumps(ext_json, ensure_ascii=False, indent=2)[:1500]}")
                        except Exception:
                            if resp.text.strip():
                                crm_sections.append(f"- Harici Müşteri CRM Yanıtı:\n{resp.text.strip()[:1000]}")
                        print(f"[AI CRM Live Connect] Harici CRM verisi başarıyla çekildi ({resolved_url})")
                    else:
                        print(f"[AI CRM Live Connect] Harici CRM HTTP {resp.status_code} döndürdü: {resolved_url}")
            except Exception as ext_err:
                print(f"[AI CRM Live Connect Error]: {ext_err}")

        crm_prompt_mapping = str(ai_agent.get("crm_prompt_mapping") or "").strip()

        if not crm_sections and not crm_prompt_mapping:
            return f"\n\n--- ARAYAN MÜŞTERİ BİLGİSİ ---\nArayan Telefon Numarası: {caller_raw} (CRM üzerinde kayıtlı müşteri kartı bulunamadı, yeni müşteri olarak karşıla).\n"

        block = "\n\n--- CANLI MÜŞTERİ CRM VERİSİ VE GÖRÜŞME İLERLETME TALİMATI ---\n"
        block += f"Arayan Telefon Numarası: {caller_raw}\n"
        if crm_sections:
            block += "Müşteri CRM sisteminden gerçek zamanlı olarak çekilen veriler aşağıdadır:\n"
            block += "\n".join(crm_sections) + "\n"
            block += (
                "\n[CRM KULLANIM KURALI]: Müşteriye ismiyle hitap et ve yukarıdaki CRM verilerini "
                "(firma, segment, bakiye/sipariş/randevu durumu, özel notlar vb.) dikkate alarak görüşmeyi kişiselleştirip ilerlet.\n"
            )
        else:
            block += "CRM Sorgu Sonucu: Bu telefon numarası için kayıtlı müşteri kartı bulunamadı.\n"

        if crm_prompt_mapping:
            block += f"\n[ÖZEL CRM KARAR VE AKIŞ YÖNLENDİRME KURALLARI]:\n{crm_prompt_mapping}\n"

        return block
    except Exception as e:
        print(f"[AI CRM Context Fatal Warning]: {e}")
        return ""


async def dispatch_ai_crm_post_call_webhook(call_id: str, did: str, ai_agent: dict, hangup_source: str = "customer"):
    """Görüşme tamamlandığında opsiyonel Structured JSON Extraction çalıştırır ve CRM Post-Call Webhook URL'sine iletir."""
    if not ai_agent:
        return
    webhook_url = str(ai_agent.get("crm_post_call_webhook_url") or "").strip()
    extract_enabled = bool(ai_agent.get("structured_extraction_enabled"))
    if not webhook_url and not extract_enabled:
        return
    try:
        from sqlalchemy import select
        from backend.database.models import Transcript
        caller_num = ""
        duration_sec = 0
        call_summary = ""
        transcript_lines = []
        async with AsyncSessionLocal() as session:
            db_call = await session.get(Call, call_id)
            if db_call:
                caller_num = str(db_call.caller_number or "")
                call_summary = str(db_call.summary or "")
                if db_call.start_time and db_call.end_time:
                    duration_sec = max(0, int((db_call.end_time - db_call.start_time).total_seconds()))
            res_t = await session.execute(select(Transcript).where(Transcript.call_id == call_id).order_by(Transcript.timestamp))
            for t in res_t.scalars().all():
                transcript_lines.append({"speaker": t.speaker, "text": t.text, "timestamp": str(t.timestamp or "")})

        # Run Structured JSON Extraction BEFORE dispatching CRM Webhook
        extracted_payload = None
        if extract_enabled and transcript_lines:
            try:
                from backend.services.ai_voice_enhancements import extract_structured_call_data
                eff_tid = str(ai_agent.get("tenant_id") or "tenant-default")
                extracted_payload = await extract_structured_call_data(call_id, transcript_lines, ai_agent, tenant_id=eff_tid)
                if extracted_payload:
                    print(f"[StructuredExtraction] Call={call_id} extracted: {json.dumps(extracted_payload, ensure_ascii=False)[:300]}")
            except Exception as e_ext:
                print(f"[StructuredExtraction Trigger Warning]: {e_ext}")

        if not webhook_url:
            return

        headers = {"Content-Type": "application/json", "User-Agent": "AIDA-AI-Voice-CRM/2.5"}
        auth_type = str(ai_agent.get("crm_auth_type") or "none").lower()
        auth_header = str(ai_agent.get("crm_auth_header_name") or "X-API-Key").strip()
        auth_token = str(ai_agent.get("crm_auth_token") or "").strip()
        if auth_type == "bearer" and auth_token:
            headers["Authorization"] = f"Bearer {auth_token}"
        elif auth_type == "api_key" and auth_token:
            headers[auth_header or "X-API-Key"] = auth_token

        import httpx
        from backend.services.auth_service import validate_outbound_url
        ok_post, err_post = validate_outbound_url(webhook_url, allow_private=True)
        if not ok_post:
            print(f"[Post-Call Webhook SSRF Blocked]: {err_post}")
            return
        verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
        async with httpx.AsyncClient(timeout=6.0, verify=verify_tls) as client:
            await client.post(
                webhook_url,
                json={
                    "event": "ai_call_completed",
                    "call_id": call_id,
                    "caller": caller_num,
                    "caller_clean": "".join(ch for ch in caller_num if ch.isdigit()),
                    "did": did,
                    "ai_agent_id": ai_agent.get("id"),
                    "ai_agent_name": ai_agent.get("name"),
                    "hangup_source": hangup_source,
                    "duration_seconds": duration_sec,
                    "summary": call_summary,
                    "extracted_data": extracted_payload,
                    "transcript": transcript_lines
                },
                headers=headers
            )
            print(f"[AI CRM Post-Call Webhook] Çağrı verisi CRM'e iletildi -> {webhook_url}")
    except Exception as e_wh:
        print(f"[AI CRM Post-Call Webhook Warning]: {e_wh}")

async def auto_blacklist_call(call_id: str, reason: str):
    from sqlalchemy import select
    from backend.main import add_system_log
    from backend.services.ami_manager import hangup_call
    
    async with AsyncSessionLocal() as session:
        db_call = await session.get(Call, call_id)
        if db_call and db_call.caller_number:
            caller = db_call.caller_number
            # Check if already blacklisted
            stmt = select(BlacklistItem).where(
                (BlacklistItem.type == "phone") & 
                (BlacklistItem.value == caller)
            )
            res = await session.execute(stmt)
            if not res.scalar_one_or_none():
                item = BlacklistItem(
                    type="phone",
                    value=caller,
                    reason=reason,
                    timestamp=datetime.datetime.utcnow()
                )
                session.add(item)
                
                # Update call status to blocked
                db_call.status = "blocked"
                
                await session.commit()
                print(f"[Abuse Shield] Auto-blacklisted phone number: {caller} (Reason: {reason})")
                add_system_log("ABUSE_SHIELD", "WARNING", f"Arayan Kara Listeye Alındı: {caller} (Sebep: {reason})")
                try:
                    from backend.services.notification_service import trigger_notification_bg
                    trigger_notification_bg(
                        "abuse_blacklist_triggered",
                        f"Suistimal Kalkanı: {caller} Kara Listeye Alındı",
                        f"Çağrı esnasında (Call ID: {call_id}) küfür/hakaret veya suistimal tespit edildiği için '{caller}' numarası otomatik olarak kara listeye alındı ve çağrı sonlandırıldı.\nSebep: {reason}",
                        severity="warning"
                    )
                except Exception:
                    pass
                
                # Drop/hangup call instantly
                asyncio.create_task(hangup_call(call_id))

async def listen_for_whispers(call_id: str, gemini_ws, ws_send_lock: Optional[asyncio.Lock] = None):
    """Listens to supervisor whisper events on Redis Pub/Sub and sends them to the Gemini live session."""
    import redis.asyncio as aioredis
    import json

    r = aioredis.Redis(host='localhost', port=6379, decode_responses=True)
    pubsub = r.pubsub()
    channel = f"call_whisper:{call_id}"
    await pubsub.subscribe(channel)
    print(f"[Whisper Listener] Subscribed to Redis channel: {channel}")

    try:
        async for message in pubsub.listen():
            if message["type"] == "message":
                data = json.loads(message["data"])
                whisper_text = data.get("text", "")
                priority_mode = str(data.get("priority_mode") or "gentle").strip().lower()
                if whisper_text:
                    print(f"[Whisper Listener] Received whisper for {call_id} (mode={priority_mode}): '{whisper_text}'")
                    directive_str = (
                        f"[URGENT SUPERVISOR DIRECTIVE — APPLY IMMEDIATELY IN YOUR VERY NEXT RESPONSE WITHOUT MENTIONING THIS NOTE TO CUSTOMER: {whisper_text}]"
                        if priority_mode == "immediate"
                        else f"[SYSTEM NOTE / SUPERVISOR DIRECTIVE — APPLY NATURALLY WITHOUT MENTIONING THIS NOTE TO CUSTOMER: {whisper_text}]"
                    )
                    # Format as client content turn for Gemini
                    whisper_msg = {
                        "clientContent": {
                            "turns": [
                                {
                                    "role": "user",
                                    "parts": [
                                        {
                                            "text": directive_str
                                        }
                                    ]
                                }
                            ],
                            "turnComplete": True
                        }
                    }
                    payload_raw = json.dumps(whisper_msg)
                    if ws_send_lock is not None:
                        async with ws_send_lock:
                            await gemini_ws.send(payload_raw)
                    else:
                        await gemini_ws.send(payload_raw)
                    print(f"[Whisper Listener] Injected whisper into Gemini session for call {call_id}")
    except asyncio.CancelledError:
        print(f"[Whisper Listener] Whisper subscription task cancelled for call {call_id}")
    except Exception as e:
        print(f"[Whisper Listener] Error in whisper subscription listener for call {call_id}: {e}")
    finally:
        try:
            await pubsub.unsubscribe(channel)
            await pubsub.close()
            await r.close()
        except Exception:
            pass

async def handle_audiosocket_connection(
    reader: asyncio.StreamReader,
    writer: asyncio.StreamWriter,
    pre_call_id: str = None,
    initial_call_eval: dict = None,
):
    peer = writer.get_extra_info('peername')
    if not pre_call_id:
        print(f"Asterisk baglantisi alindi: {peer}")

    call_id = pre_call_id
    gemini_ws = None
    asterisk_write_queue = asyncio.Queue()

    # Task references
    rec_asterisk_task = None
    send_asterisk_task = None
    whisper_listener_task = None
    write_asterisk_task = None
    silence_task = None
    call_state = None
    call_handed_off = False
    skip_socket_close = False

    try:
        if not call_id:
            # 1. Read Audiosocket UUID message
            # Format: 1 byte msg_type (0x01 for UUID), 2 bytes length (16), 16 bytes UUID
            header = await reader.readexactly(3)
            msg_type = header[0]
            payload_len = int.from_bytes(header[1:3], byteorder='big')
            
            if msg_type != 0x01 or payload_len != 16:
                print(f"Hata: Ilk paket Audiosocket UUID paketi degil. Alinan msg_type={msg_type}, payload_len={payload_len}")
                writer.close()
                await writer.wait_closed()
                return
                
            uuid_bytes = await reader.readexactly(16)
            # Convert UUID to string representation (can use direct decoding or hex)
            # Asterisk UNIQUEID looks like "1719602410.23" (string). Sometimes it's padded.
            # We try to decode it as ascii/utf-8 string.
            try:
                import uuid
                call_id = str(uuid.UUID(bytes=uuid_bytes))
            except Exception:
                try:
                    call_id = uuid_bytes.decode('utf-8', errors='ignore').replace('\x00', '').strip()
                    if not call_id or any(ord(c) < 32 or ord(c) > 126 for c in call_id):
                        call_id = uuid_bytes.hex()
                except Exception:
                    call_id = uuid_bytes.hex()

            print(f"Arama Basladi. Benzersiz ID (call_id): {call_id}")
            await register_call_db(call_id)
        else:
            print(f"[AudioSocket In-Band Handoff] Continuing call_id={call_id} with next route")
        
        # Check License verification (respecting active Grace Period) and Concurrent Call Channel Limit before initiating AI voice streams
        try:
            from backend.services.license_service import evaluate_tenant_effective_license
            from backend.main import get_tenant_concurrent_call_info
            settings_data = load_settings()
            tenants_list = settings_data.get("tenants", [])
            # Resolve actual tenant_id of this call from DB Call record before falling back to tenant-default
            resolved_call_tid = "tenant-default"
            try:
                from sqlalchemy import select as _sel_c
                from backend.database.models import Call as _CallM
                async with AsyncSessionLocal() as _c_sess:
                    _c_row = (await _c_sess.execute(_sel_c(_CallM).where(_CallM.id == call_id))).scalars().first()
                    if _c_row and getattr(_c_row, "tenant_id", None):
                        resolved_call_tid = str(_c_row.tenant_id)
            except Exception:
                pass
            target_tenant = next(
                (t for t in tenants_list if isinstance(t, dict) and t.get("id") == resolved_call_tid),
                tenants_list[0] if tenants_list else None,
            )
            if target_tenant:
                lic_eval = evaluate_tenant_effective_license(target_tenant)
                if lic_eval.get("hard_expired") or not lic_eval.get("valid"):
                    print(f"[AudioSocket License Block] Tenant '{target_tenant.get('name')}' license hard-expired or invalid ({lic_eval.get('reason')}). Terminating call.")
                    from backend.services.ami_manager import hangup_call
                    await hangup_call(call_id)
                    writer.close()
                    await writer.wait_closed()
                    return

                # Concurrent Call Channel Limit Check (AI + Dialer + User + Tolerance)
                call_info = get_tenant_concurrent_call_info(
                    tenant_id=target_tenant.get("id", "tenant-default"),
                    current_settings=settings_data,
                    exclude_call_id=call_id
                )
                base_max = call_info["max_concurrent_calls"]
                tol_max = call_info.get("tolerance_concurrent_calls", 0)
                eff_max = call_info.get("effective_max_concurrent_calls", base_max + tol_max)
                used_now = call_info["used_concurrent_calls"]

                if used_now >= eff_max:
                    print(f"[AudioSocket Concurrent Limit Block] Tenant '{target_tenant.get('name')}' reached effective_max_concurrent_calls ({used_now}/{eff_max}, Base: {base_max}, Tolerance: +{tol_max}). Terminating call {call_id}.")
                    try:
                        from backend.services.notification_service import trigger_notification_bg
                        trigger_notification_bg(
                            "concurrent_channels_full",
                            f"Eş Zamanlı Çağrı Kanalı & Tolerans Limiti Doldu ({used_now}/{eff_max} Kanal)",
                            f"AI Agent sesli yanıt akışı başlatılırken eş zamanlı çağrı kanalı ({base_max} Ana Kanal + {tol_max} Tolerans Kanalı = {eff_max} Kanal) tamamen dolu olduğu için çağrı ({call_id}) reddedildi.",
                            severity="critical",
                            tenant_id=target_tenant.get("id", "tenant-default")
                        )
                    except Exception:
                        pass
                    from backend.services.ami_manager import hangup_call
                    await hangup_call(call_id)
                    writer.close()
                    await writer.wait_closed()
                    return
                elif used_now >= base_max and tol_max > 0:
                    tol_used_now = (used_now - base_max) + 1
                    print(f"[AudioSocket Concurrent Tolerance Active] Tenant '{target_tenant.get('name')}' using tolerance channel ({tol_used_now}/{tol_max}) for call {call_id}.")
                    try:
                        from backend.services.notification_service import trigger_notification_bg
                        trigger_notification_bg(
                            "concurrent_channels_full",
                            f"Eş Zamanlı Çağrı Kanalı Doldu — Tolerans Kanalı Devrede ({used_now + 1}/{eff_max} Kanal)",
                            f"AI Agent sesli çağrısı ({call_id}) sırasında ana eş zamanlı çağrı kanalı limiti ({base_max} Kanal) doldu. Çağrı kesilmedi ve +{tol_max} Tolerans Eş Zamanlı Çağrı Kanalı devreye alınarak ({tol_used_now}/{tol_max} tolerans kullanımda) görüşme sürdürüldü.",
                            severity="warning",
                            tenant_id=target_tenant.get("id", "tenant-default")
                        )
                    except Exception:
                        pass
        except Exception as lic_err:
            print(f"[AudioSocket License Check Error]: {lic_err}")

        # 2. Wait for Asterisk connection
        

        # Enforce Blacklist / Blocked Status before routing to Extension or AI Agent
        caller_num = ""
        call_tenant_id = "tenant-default"
        try:
            from sqlalchemy import select
            async with AsyncSessionLocal() as session:
                db_call = await session.get(Call, call_id)
                caller_num = str(db_call.caller_number or "").strip() if db_call else ""
                if db_call and getattr(db_call, "tenant_id", None):
                    call_tenant_id = str(db_call.tenant_id)
                is_blocked_call = bool(db_call and db_call.status in ("blocked", "rejected_limit"))

                if not is_blocked_call and caller_num and caller_num != "Bilinmeyen Temsilci":
                    c_digits = re.sub(r"\D", "", caller_num)
                    c_last10 = c_digits[-10:] if len(c_digits) >= 10 else ""

                    res_bl = await session.execute(select(BlacklistItem))
                    all_bl = res_bl.scalars().all()
                    for b in all_bl:
                        b_val = str(b.value or "").strip()
                        b_digits = re.sub(r"\D", "", b_val)
                        if b_val.lower() == caller_num.lower() or (c_digits and b_digits and c_digits == b_digits) or (c_last10 and len(b_digits) >= 10 and c_last10 == b_digits[-10:]):
                            is_blocked_call = True
                            break

                    if not is_blocked_call:
                        st_cfg = load_settings()
                        for b in st_cfg.get("blacklist", []):
                            b_val = str((b.get("value") if isinstance(b, dict) else getattr(b, "value", "")) or "").strip()
                            b_digits = re.sub(r"\D", "", b_val)
                            if b_val.lower() == caller_num.lower() or (c_digits and b_digits and c_digits == b_digits) or (c_last10 and len(b_digits) >= 10 and c_last10 == b_digits[-10:]):
                                is_blocked_call = True
                                break

                    if is_blocked_call and db_call:
                        db_call.status = "blocked"
                        db_call.end_time = datetime.datetime.utcnow()
                        db_call.talk_duration = 0
                        await session.commit()

                if is_blocked_call:
                    print(f"[Abuse Shield / AudioSocket] Blocked call {call_id} from blacklisted caller '{caller_num}'. Terminating immediately.")
                    try:
                        writer.write(b"\x00\x00\x00")
                        await writer.drain()
                    except Exception:
                        pass
                    from backend.services.ami_manager import hangup_call
                    await hangup_call(call_id, caller_number=caller_num)
                    writer.close()
                    await writer.wait_closed()
                    return
        except Exception as bl_err:
            print(f"[AudioSocket Blacklist Check Error]: {bl_err}")

        did = await get_call_did(call_id)
        override_cfg = _audiosocket_route_overrides.pop(str(call_id or "").strip(), None)
        active_ai_slot_key = str((override_cfg or {}).get("slot_key") or "").strip().upper()
        personal_ai_ctx = None
        personal_ai_prompt_override = ""
        concierge_cmd_ctx = None
        concierge_out_ctx = None
        concierge_prompt_override = ""
        try:
            from backend.services.personal_ai_secretary_service import (
                pop_personal_ai_session,
                build_personal_ai_agent_and_prompt,
            )
            personal_ai_ctx = pop_personal_ai_session(call_id)
        except Exception as _pais_err:
            print(f"[Personal AI Secretary Pop Warning]: {_pais_err}")
        if personal_ai_ctx is None:
            try:
                from backend.services.ai_concierge_service import (
                    pop_concierge_command_session,
                    pop_concierge_outbound_session,
                    build_concierge_command_agent_and_prompt,
                    build_concierge_outbound_agent_and_prompt,
                )
                concierge_cmd_ctx = pop_concierge_command_session(call_id)
                if concierge_cmd_ctx is None:
                    concierge_out_ctx = pop_concierge_outbound_session(call_id)
            except Exception as _ac_pop_err:
                print(f"[AI Concierge Pop Warning]: {_ac_pop_err}")
        try:
            if personal_ai_ctx is not None:
                _p_vagent, personal_ai_prompt_override = build_personal_ai_agent_and_prompt(personal_ai_ctx)
                print(
                    f"[Personal AI Secretary] Call {call_id} -> Abone: {personal_ai_ctx.get('full_name')} "
                    f"(Dahili {personal_ai_ctx.get('extension')}, Profil={personal_ai_ctx.get('active_profile')}, Sebep={personal_ai_ctx.get('reason')})"
                )
                call_eval = {
                    "action": "ai",
                    "agent": _p_vagent,
                    "agent_id": _p_vagent.get("id"),
                    "greeting": _p_vagent.get("greeting_prompt"),
                }
            elif concierge_cmd_ctx is not None:
                _ac_vagent, concierge_prompt_override = build_concierge_command_agent_and_prompt(concierge_cmd_ctx)
                print(
                    f"[AI Concierge COMMAND] Call {call_id} -> Yönetici: {concierge_cmd_ctx.get('exec_name')} "
                    f"(Dahili {concierge_cmd_ctx.get('exec_ext')}, Kurum={concierge_cmd_ctx.get('company_name')})"
                )
                call_eval = {
                    "action": "ai",
                    "agent": _ac_vagent,
                    "agent_id": _ac_vagent.get("id"),
                    "greeting": _ac_vagent.get("greeting_prompt"),
                }
            elif concierge_out_ctx is not None:
                _ac_vagent, concierge_prompt_override = build_concierge_outbound_agent_and_prompt(concierge_out_ctx)
                print(
                    f"[AI Concierge OUTBOUND] Call {call_id} -> Yönetici: {concierge_out_ctx.get('exec_name')} ({concierge_out_ctx.get('exec_ext')}) "
                    f"-> Hedef: {concierge_out_ctx.get('target_name')} ({concierge_out_ctx.get('target_number')})"
                )
                call_eval = {
                    "action": "ai",
                    "agent": _ac_vagent,
                    "agent_id": _ac_vagent.get("id"),
                    "greeting": _ac_vagent.get("greeting_prompt"),
                }
            elif initial_call_eval is not None:
                call_eval = initial_call_eval
            elif override_cfg:
                print(f"[AudioSocket Queue Fallback Override] Call {call_id} -> {override_cfg}")
                call_eval = evaluate_explicit_route_override(override_cfg.get("type"), override_cfg.get("target"))
            else:
                call_eval = evaluate_call_flow_action(did)
                # Respect inbound rule Time Condition strictly (even VIP / Sticky callers must hear off-hours / lunch announcements!)
                is_tc_enforced = bool(call_eval.get("time_condition_applied"))
                # VIP Contact Priority & Dedicated Agent Routing (Sistem Rehberi VIP)
                vip_direct_routed = False
                if not is_tc_enforced:
                    try:
                        from backend.main import resolve_vip_contact_by_phone, add_system_log
                        vip_contact = await resolve_vip_contact_by_phone(caller_num, tenant_id=call_tenant_id)
                        if vip_contact and vip_contact.get("is_vip"):
                            v_name = str(vip_contact.get("name") or caller_num).strip()
                            v_ext = str(vip_contact.get("vip_assigned_extension") or "").strip()
                            v_prio = int(vip_contact.get("vip_priority") or 10)
                            print(f"[VIP Priority Routing] Call {call_id}: VIP caller '{v_name}' ({caller_num}) detected (prio={v_prio}, assigned_ext={v_ext or '-'})")
                            add_system_log(
                                "VIP_CALL",
                                "INFO",
                                f"VIP Müşteri Araması: {v_name} ({caller_num}) — Kuyruk Önceliği: {v_prio}" + (f" -> Özel Temsilci: {v_ext}" if v_ext else ""),
                            )
                            if v_ext and v_ext.isdigit():
                                call_eval = {
                                    "action": "transfer",
                                    "target": v_ext,
                                    "is_queue": False,
                                    "is_external": False,
                                    "vip_matched": True,
                                }
                                vip_direct_routed = True
                    except Exception as vip_err:
                        print(f"[VIP Contact Eval Warning] Call {call_id}: {vip_err}")

                # Sticky Agent Routing (Son Görüştüğü Temsilciye Otomatik Bağlama)
                if not is_tc_enforced and not vip_direct_routed:
                    try:
                        from backend.main import resolve_sticky_agent_for_caller, add_system_log
                        sticky_match = await resolve_sticky_agent_for_caller(
                            call_id=call_id,
                            caller_num=caller_num,
                            did=did,
                            tenant_id=call_tenant_id,
                            normal_eval=call_eval,
                        )
                        if sticky_match and sticky_match.get("extension"):
                            st_ext = str(sticky_match["extension"]).strip()
                            st_name = str(sticky_match.get("agent_name") or f"Dahili {st_ext}")
                            st_mins = sticky_match.get("minutes_ago", 0)
                            st_win = sticky_match.get("window_minutes", 60)
                            print(f"[Sticky Agent Routing] Call {call_id}: {caller_num} -> {st_ext} ({st_name}) [Son görüşme: {st_mins} dk önce / Pencere: {st_win} dk]")
                            add_system_log(
                                "STICKY_ROUTING",
                                "INFO",
                                f"Son Görüştüğü Temsilciye Bağlandı: {caller_num} -> {st_name} ({st_ext}) [{st_mins} dk önce]",
                            )
                            call_eval = {
                                "action": "transfer",
                                "target": st_ext,
                                "is_queue": False,
                                "is_external": False,
                                "sticky_matched": True,
                            }
                    except Exception as sticky_err:
                        print(f"[Sticky Agent Routing Eval Warning] Call {call_id}: {sticky_err}")
        except Exception as eval_err:
            print(f"[AudioSocket CallFlow Eval Error] Call {call_id} (DID={did}): {eval_err}")
            traceback.print_exc()
            call_eval = {"action": "ai", "agent_id": None, "greeting": None}

        route_action = call_eval.get("action")
        _missed_call_policy = call_eval.get("missed_call_policy") if isinstance(call_eval.get("missed_call_policy"), dict) else {}
        _matched_rule_name = str(call_eval.get("matched_rule_name") or "").strip()
        _as_enter_mono = asyncio.get_event_loop().time()

        async def _stream_pcm_monitored(
            pcm_chunks: list,
            wait_after_sec: float = 0.0,
            target_digit: str = "",
            allow_barge_in: bool = False,
        ) -> dict:
            """
            Streams one or more 8kHz PCM buffers over AudioSocket while monitoring caller hangup (0x00)
            and optional DTMF confirmation (both AudioSocket 0x03 and AMI DTMF waiter).
            Returns {"hungup": bool, "pressed_digit": str, "matched_digit": bool, "elapsed_sec": int}.
            """
            from backend.services.ami_manager import register_dtmf_waiter, unregister_dtmf_waiter

            loop_m = asyncio.get_event_loop()
            t0_m = loop_m.time()
            ev_q = asyncio.Queue()
            ami_dtmf_q = register_dtmf_waiter(call_id) if target_digit else None
            closed_box = {"closed": False}

            async def _pump_reader_m():
                try:
                    while not closed_box["closed"]:
                        hdr_m = await reader.readexactly(3)
                        mt_m = hdr_m[0]
                        pl_m = int.from_bytes(hdr_m[1:3], byteorder="big")
                        if mt_m == 0x00:
                            closed_box["closed"] = True
                            ev_q.put_nowait("__HANGUP__")
                            break
                        pay_m = await reader.readexactly(pl_m) if pl_m > 0 else b""
                        if mt_m == 0x03 and pay_m:
                            d_ch = pay_m.decode("ascii", errors="ignore").strip()
                            if d_ch:
                                ev_q.put_nowait(d_ch[0])
                except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError):
                    closed_box["closed"] = True
                    ev_q.put_nowait("__HANGUP__")
                except asyncio.CancelledError:
                    pass
                except Exception:
                    closed_box["closed"] = True
                    ev_q.put_nowait("__HANGUP__")

            async def _pump_ami_m():
                if ami_dtmf_q is None:
                    return
                try:
                    while not closed_box["closed"]:
                        da = await ami_dtmf_q.get()
                        if da:
                            ev_q.put_nowait(str(da)[0])
                except asyncio.CancelledError:
                    pass

            rt_m = asyncio.create_task(_pump_reader_m())
            at_m = asyncio.create_task(_pump_ami_m()) if ami_dtmf_q is not None else None
            pressed_d = ""
            silence_320 = b"\x00" * 320
            try:
                all_pcm = b"".join(p for p in (pcm_chunks or []) if p)
                audio_frames = (len(all_pcm) // 320) if all_pcm else 0
                wait_frames = max(0, int(round(max(0.0, float(wait_after_sec)) / 0.02)))
                tot_frames = audio_frames + wait_frames
                for fi in range(tot_frames):
                    if closed_box["closed"]:
                        break
                    while not ev_q.empty():
                        tok = ev_q.get_nowait()
                        if tok == "__HANGUP__":
                            closed_box["closed"] = True
                            break
                        if target_digit:
                            if not pressed_d:
                                pressed_d = tok
                            if tok == target_digit and (allow_barge_in or fi >= audio_frames):
                                pressed_d = tok
                                return {
                                    "hungup": False,
                                    "pressed_digit": pressed_d,
                                    "matched_digit": True,
                                    "elapsed_sec": max(0, int(round(loop_m.time() - t0_m))),
                                }
                    if closed_box["closed"]:
                        break
                    if fi < audio_frames:
                        frm = all_pcm[fi * 320 : (fi + 1) * 320]
                        if len(frm) < 320:
                            frm = frm + (b"\x00" * (320 - len(frm)))
                    else:
                        frm = silence_320
                    try:
                        writer.write(b"\x10\x01\x40" + frm)
                        await writer.drain()
                    except Exception:
                        closed_box["closed"] = True
                        break
                    tgt_t = t0_m + ((fi + 1) * 0.02)
                    slp = tgt_t - loop_m.time()
                    if slp > 0:
                        try:
                            tok = await asyncio.wait_for(ev_q.get(), timeout=slp)
                            if tok == "__HANGUP__":
                                closed_box["closed"] = True
                                break
                            if target_digit:
                                if not pressed_d:
                                    pressed_d = tok
                                if tok == target_digit and (allow_barge_in or fi >= audio_frames):
                                    pressed_d = tok
                                    return {
                                        "hungup": False,
                                        "pressed_digit": pressed_d,
                                        "matched_digit": True,
                                        "elapsed_sec": max(0, int(round(loop_m.time() - t0_m))),
                                    }
                        except asyncio.TimeoutError:
                            pass
                while not ev_q.empty():
                    tok = ev_q.get_nowait()
                    if tok == "__HANGUP__":
                        closed_box["closed"] = True
                        break
                    if target_digit and tok == target_digit:
                        pressed_d = tok
                return {
                    "hungup": bool(closed_box["closed"]),
                    "pressed_digit": pressed_d,
                    "matched_digit": bool(target_digit and pressed_d == target_digit),
                    "elapsed_sec": max(0, int(round(loop_m.time() - t0_m))),
                }
            finally:
                closed_box["closed"] = True
                rt_m.cancel()
                if at_m is not None:
                    at_m.cancel()
                if ami_dtmf_q is not None:
                    unregister_dtmf_waiter(call_id)

        if call_eval.get("trace_steps"):
            try:
                from backend.services.callflow_trace import apply_evaluated_trace_steps, persist_callflow_trace
                apply_evaluated_trace_steps(call_id, call_eval["trace_steps"])
                await persist_callflow_trace(call_id)
            except Exception as _tr_err:
                print(f"[CallFlow Trace Init Warning] Call {call_id}: {_tr_err}")

        if route_action == "interactive_workflow":
            wf_obj = call_eval.get("workflow") or {}
            m_node = call_eval.get("menu_node") or {}
            print(f"[Call Flow Interactive Menu] Call {call_id} entering Workflow '{wf_obj.get('name')}' -> Node '{m_node.get('title')}'")
            call_eval = await run_interactive_callflow_menus(
                call_id=call_id,
                did=did,
                workflow=wf_obj,
                start_menu_node=m_node,
                pre_announcements=call_eval.get("pre_announcements") or [],
                reader=reader,
                writer=writer,
                settings=load_settings(),
                flow_vars=call_eval.get("flow_vars"),
            )
            route_action = call_eval.get("action")
            if route_action == "already_hungup":
                try:
                    wf_nm_ab = str((wf_obj or {}).get("name") or "IVR Menüsü").strip().replace(":", " ")
                    elapsed_ivr_sec = max(0, int(round(asyncio.get_event_loop().time() - _as_enter_mono)))
                    ivr_cb_en = bool(_missed_call_policy.get("ivr_abandon_enabled", False))
                    ivr_min_s = int(_missed_call_policy.get("ivr_abandon_min_seconds", 5) or 0)
                    ivr_tgt_q = str(_missed_call_policy.get("ivr_abandon_queue_id") or "").strip() or "all"
                    if ivr_cb_en:
                        if elapsed_ivr_sec >= ivr_min_s:
                            ivr_hsrc = f"ivr:abandoned:{wf_nm_ab}:cb:{ivr_tgt_q}:{elapsed_ivr_sec}"
                        else:
                            ivr_hsrc = f"ivr:abandoned:{wf_nm_ab}:short:{elapsed_ivr_sec}"
                    else:
                        ivr_hsrc = f"ivr:abandoned:{wf_nm_ab}"
                    async with AsyncSessionLocal() as _ivr_ab_db:
                        _db_c_ab = await _ivr_ab_db.get(Call, call_id)
                        if _db_c_ab:
                            _db_c_ab.status = "ivr_abandoned"
                            _db_c_ab.agent_name = f"IVR ({wf_nm_ab})"
                            _db_c_ab.talk_duration = 0
                            _db_c_ab.answered_at = None
                            _db_c_ab.hangup_source = ivr_hsrc
                            _db_c_ab.ended_by = "customer"
                            await _ivr_ab_db.commit()
                    print(f"[IVR Abandoned] Call {call_id} ({wf_nm_ab}) elapsed={elapsed_ivr_sec}s -> hsrc={ivr_hsrc}")
                except Exception as _ivr_ab_err:
                    print(f"[IVR Abandoned DB Update Warning] Call {call_id}: {_ivr_ab_err}")
                try:
                    from backend.services.ami_manager import stop_call_mixmonitor
                    await stop_call_mixmonitor(call_id, delete_files=True)
                except Exception:
                    pass
                try:
                    writer.close()
                    await writer.wait_closed()
                except Exception:
                    pass
                return
        elif call_eval.get("pre_announcements"):
            st_pre = load_settings()
            fv_pre = call_eval.get("flow_vars") or _create_default_flow_vars(call_id=call_id, did=did)
            pre_pcm_list = []
            for pa_node in (call_eval.get("pre_announcements") or []):
                pcm_pa = await asyncio.to_thread(_load_menu_prompt_pcm_8k, pa_node, st_pre, fv_pre)
                if pcm_pa:
                    pre_pcm_list.append(pcm_pa)

            is_tc_hangup_route = bool(call_eval.get("time_condition_applied")) and route_action == "hangup"
            ah_policy_en = bool(_missed_call_policy.get("after_hours_enabled", False))
            ah_mode_pol = str(_missed_call_policy.get("after_hours_mode") or "all").strip().lower()
            ah_dtmf_dig = str(_missed_call_policy.get("after_hours_dtmf_digit") or "1").strip()[:1] or "1"

            if is_tc_hangup_route and ah_policy_en and ah_mode_pol == "dtmf_confirm":
                # Stream off-hours announcement + optional DTMF callback prompt and listen for confirmation digit
                prompt_tts = str(_missed_call_policy.get("after_hours_dtmf_prompt_tts") or "").strip()
                if prompt_tts:
                    p_node = {"type": "tts", "value": prompt_tts, "extra_fields": {"announcement_type": "tts"}}
                    pcm_prompt = await asyncio.to_thread(_load_menu_prompt_pcm_8k, p_node, st_pre, fv_pre)
                    if pcm_prompt:
                        pre_pcm_list.append(pcm_prompt)
                wait_s = max(2, min(15, int(_missed_call_policy.get("after_hours_dtmf_timeout_sec") or 5)))
                tc_mon = await _stream_pcm_monitored(
                    pre_pcm_list,
                    wait_after_sec=float(wait_s),
                    target_digit=ah_dtmf_dig,
                    allow_barge_in=True,
                )
                call_eval["_tc_dtmf_confirmed"] = bool(tc_mon.get("matched_digit"))
                call_eval["_tc_caller_hungup"] = bool(tc_mon.get("hungup"))
                if tc_mon.get("matched_digit") and not tc_mon.get("hungup"):
                    confirm_tts = str(_missed_call_policy.get("after_hours_dtmf_confirm_tts") or "").strip()
                    if confirm_tts:
                        c_node = {"type": "tts", "value": confirm_tts, "extra_fields": {"announcement_type": "tts"}}
                        pcm_conf = await asyncio.to_thread(_load_menu_prompt_pcm_8k, c_node, st_pre, fv_pre)
                        if pcm_conf:
                            await _stream_pcm_monitored([pcm_conf], wait_after_sec=0.1)
            elif pre_pcm_list:
                pa_mon = await _stream_pcm_monitored(pre_pcm_list, wait_after_sec=0.0)
                if pa_mon.get("hungup") and not call_eval.get("time_condition_applied"):
                    # Caller hung up during a standalone pre-announcement before reaching destination!
                    try:
                        src_nm = (_matched_rule_name or "Ön Anons").replace(":", " ")
                        elapsed_pa_sec = max(int(pa_mon.get("elapsed_sec") or 0), int(round(asyncio.get_event_loop().time() - _as_enter_mono)))
                        ivr_cb_en = bool(_missed_call_policy.get("ivr_abandon_enabled", False))
                        ivr_min_s = int(_missed_call_policy.get("ivr_abandon_min_seconds", 5) or 0)
                        ivr_tgt_q = str(_missed_call_policy.get("ivr_abandon_queue_id") or "").strip() or "all"
                        if ivr_cb_en:
                            if elapsed_pa_sec >= ivr_min_s:
                                pa_hsrc = f"ivr:abandoned:{src_nm}:cb:{ivr_tgt_q}:{elapsed_pa_sec}"
                            else:
                                pa_hsrc = f"ivr:abandoned:{src_nm}:short:{elapsed_pa_sec}"
                        else:
                            pa_hsrc = f"ivr:abandoned:{src_nm}"
                        async with AsyncSessionLocal() as _pa_ab_db:
                            _db_c_pa = await _pa_ab_db.get(Call, call_id)
                            if _db_c_pa:
                                _db_c_pa.status = "ivr_abandoned"
                                _db_c_pa.agent_name = f"Anons ({src_nm})"
                                _db_c_pa.talk_duration = 0
                                _db_c_pa.answered_at = None
                                _db_c_pa.hangup_source = pa_hsrc
                                _db_c_pa.ended_by = "customer"
                                await _pa_ab_db.commit()
                        print(f"[Pre-Announcement Abandoned] Call {call_id} ({src_nm}) elapsed={elapsed_pa_sec}s -> hsrc={pa_hsrc}")
                    except Exception as _pa_ab_err:
                        print(f"[Pre-Announcement Abandoned DB Warning] Call {call_id}: {_pa_ab_err}")
                    try:
                        from backend.services.ami_manager import stop_call_mixmonitor
                        await stop_call_mixmonitor(call_id, delete_files=True)
                    except Exception:
                        pass
                    try:
                        writer.close()
                        await writer.wait_closed()
                    except Exception:
                        pass
                    return

        print(f"[Call Flow Route] DID: {did} -> Action: {route_action}, Target/Agent: {call_eval.get('target') or call_eval.get('agent_id')}")

        if route_action == "transfer":
            target_ext = str(call_eval.get("target", "1000")).strip()
            is_queue_route = bool(call_eval.get("is_queue"))
            is_rg_route = bool(call_eval.get("is_ring_group"))
            is_ext_route = bool(call_eval.get("is_external")) or (not is_queue_route and not is_rg_route and len(re.sub(r"\D", "", target_ext)) >= 7)
            trunk_id_sel = str(call_eval.get("trunk_id") or "").strip()
            prefix_sel = str(call_eval.get("prefix") or "").strip()
            cid_mode_sel = str(call_eval.get("caller_id_mode") or "trunk_did").strip()
            custom_cid_sel = str(call_eval.get("custom_cid") or "").strip()

            if is_ext_route:
                clean_d = re.sub(r"[^\d]", "", target_ext)
                if not prefix_sel:
                    if len(clean_d) == 10 and clean_d[0] in ("2", "3", "4", "5", "8"):
                        target_ext = "0" + clean_d
                    elif len(clean_d) == 12 and clean_d.startswith("90"):
                        target_ext = "0" + clean_d[2:]
                    else:
                        target_ext = clean_d
                else:
                    target_ext = clean_d
                try:
                    from backend.main import set_callflow_outbound_override
                    set_callflow_outbound_override(
                        call_id=call_id,
                        callee=target_ext,
                        trunk_id=trunk_id_sel,
                        caller_id_mode=cid_mode_sel,
                        custom_cid=custom_cid_sel,
                    )
                except Exception as ov_err:
                    print(f"[Call Flow Outbound Override Warning]: {ov_err}")

            print(f"[Call Flow Route] DID: {did} -> Transfer to {'Queue' if is_queue_route else ('External Trunk (' + (trunk_id_sel or 'Auto') + ')' if is_ext_route else 'Extension')}: {target_ext}")
            call_handed_off = True
            caller_for_ring = ""
            try:
                async with AsyncSessionLocal() as session:
                    db_call = await session.get(Call, call_id)
                    if db_call:
                        caller_for_ring = str(db_call.caller_number or "").strip()
                        # Preserve original inbound DID before overwriting callee_number with target extension/queue/ring group
                        _did_pres = str(did or db_call.callee_number or "").strip()
                        _did_pres_digits = re.sub(r"\D", "", _did_pres)
                        if 7 <= len(_did_pres_digits) <= 15 and not re.search(r"[a-zA-Z*_\[\].?]", _did_pres):
                            _td_cf = dict(db_call.transfer_details) if isinstance(db_call.transfer_details, dict) else {}
                            if not _td_cf.get("inbound_did"):
                                _td_cf["inbound_did"] = _did_pres
                                db_call.transfer_details = _td_cf
                                try:
                                    from sqlalchemy.orm.attributes import flag_modified
                                    flag_modified(db_call, "transfer_details")
                                except Exception:
                                    pass
                        db_call.callee_number = target_ext
                        db_call.status = "in_progress"
                        db_call.end_time = None
                        db_call.answered_at = None
                        if trunk_id_sel:
                            db_call.trunk_name = trunk_id_sel
                        db_call.hangup_source = (
                            f"ring_group:{target_ext}"
                            if is_rg_route
                            else (f"queue:{target_ext}" if is_queue_route else (f"callflow_external:{target_ext}" if is_ext_route else f"direct:{target_ext}"))
                        )
                        await session.commit()
            except Exception as e_upd:
                print(f"[Call Flow Route DB Update Warning]: {e_upd}")
            if not is_queue_route and not is_rg_route and not is_ext_route and target_ext:
                try:
                    from backend.main import set_live_extension_call_state
                    set_live_extension_call_state(target_ext, "ringing", caller_number=caller_for_ring, call_id=call_id)
                except Exception:
                    pass
            from backend.services.ami_manager import redirect_call_to_human, stop_call_mixmonitor
            try:
                await stop_call_mixmonitor(call_id, delete_files=True)
            except Exception:
                pass
            await asyncio.sleep(0.3)
            success = await redirect_call_to_human(call_id, extension=target_ext, context="webrtc_agents", is_direct_route=True)
            if not success:
                await asyncio.sleep(0.5)
                await redirect_call_to_human(call_id, extension=target_ext, context="webrtc_agents", is_direct_route=True)
            writer.close()
            await writer.wait_closed()
            return

        elif route_action == "hangup":
            print(f"[Call Flow Route] DID: {did} -> Call Hangup Requested (unmapped_did={bool(call_eval.get('unmapped_did'))}, tc={bool(call_eval.get('time_condition_applied'))})")
            if call_eval.get("time_condition_applied"):
                tc_st = str(call_eval.get("time_condition_state") or "after_hours")
                tc_rsn = str(call_eval.get("reason") or "Mesai Dışı")
                ah_cb_en = bool(_missed_call_policy.get("after_hours_enabled", False))
                ah_cb_mode = str(_missed_call_policy.get("after_hours_mode") or "all").strip().lower()
                ah_cb_q = str(_missed_call_policy.get("after_hours_queue_id") or "").strip() or "all"
                ah_dtmf_ok = bool(call_eval.get("_tc_dtmf_confirmed", False))

                # Edge case: Time Condition action was "hangup" (no pre_announcements) + dtmf_confirm mode
                if ah_cb_en and ah_cb_mode == "dtmf_confirm" and "_tc_dtmf_confirmed" not in call_eval:
                    st_tc = load_settings()
                    fv_tc = call_eval.get("flow_vars") or _create_default_flow_vars(call_id=call_id, did=did)
                    prompt_tts = str(_missed_call_policy.get("after_hours_dtmf_prompt_tts") or "").strip()
                    ah_dtmf_dig = str(_missed_call_policy.get("after_hours_dtmf_digit") or "1").strip()[:1] or "1"
                    wait_s = max(2, min(15, int(_missed_call_policy.get("after_hours_dtmf_timeout_sec") or 5)))
                    pcm_p = []
                    if prompt_tts:
                        p_nd = {"type": "tts", "value": prompt_tts, "extra_fields": {"announcement_type": "tts"}}
                        b_p = await asyncio.to_thread(_load_menu_prompt_pcm_8k, p_nd, st_tc, fv_tc)
                        if b_p:
                            pcm_p.append(b_p)
                    tc_m2 = await _stream_pcm_monitored(pcm_p, wait_after_sec=float(wait_s), target_digit=ah_dtmf_dig, allow_barge_in=True)
                    ah_dtmf_ok = bool(tc_m2.get("matched_digit"))
                    if ah_dtmf_ok and not tc_m2.get("hungup"):
                        c_tts = str(_missed_call_policy.get("after_hours_dtmf_confirm_tts") or "").strip()
                        if c_tts:
                            c_nd = {"type": "tts", "value": c_tts, "extra_fields": {"announcement_type": "tts"}}
                            b_c = await asyncio.to_thread(_load_menu_prompt_pcm_8k, c_nd, st_tc, fv_tc)
                            if b_c:
                                await _stream_pcm_monitored([b_c], wait_after_sec=0.1)

                should_add_to_missed_pool = ah_cb_en and (ah_cb_mode == "all" or ah_dtmf_ok)
                if should_add_to_missed_pool:
                    tc_hsrc = f"time_condition:{tc_st}:cb:{ah_cb_q}:dtmf" if ah_dtmf_ok else f"time_condition:{tc_st}:cb:{ah_cb_q}"
                else:
                    tc_hsrc = f"time_condition:{tc_st}"

                try:
                    from backend.main import add_system_log
                    add_system_log(
                        "TIME_CONDITION",
                        "INFO",
                        f"Gelen Kural Zaman Koşulu ({tc_st}): DID={did} — {tc_rsn}"
                        + (f" [Kayıp Çağrı Havuzu: {ah_cb_q}{' • DTMF Onaylı' if ah_dtmf_ok else ''}]" if should_add_to_missed_pool else ""),
                    )
                except Exception:
                    pass
                try:
                    async with AsyncSessionLocal() as session:
                        db_call = await session.get(Call, call_id)
                        if db_call:
                            db_call.ended_by = "customer" if call_eval.get("_tc_caller_hungup") else "system"
                            db_call.hangup_source = tc_hsrc
                            if should_add_to_missed_pool:
                                db_call.status = "missed"
                                db_call.talk_duration = 0
                                db_call.answered_at = None
                            await session.commit()
                except Exception as tc_db_err:
                    print(f"[TimeCondition DB Update Warning]: {tc_db_err}")
                await asyncio.sleep(0.35)
            elif call_eval.get("unmapped_did"):
                try:
                    async with AsyncSessionLocal() as session:
                        db_call = await session.get(Call, call_id)
                        if db_call:
                            reason_txt = str(call_eval.get("reason") or f"Gelen DID numarası ({did}) sistemde tanımlı değil")
                            db_call.status = "failed"
                            db_call.ended_by = "system"
                            db_call.talk_duration = 0
                            db_call.answered_at = None
                            db_call.end_time = datetime.datetime.utcnow()
                            db_call.hangup_source = f"call_error:unmapped_did:inbound:{reason_txt}"
                            await session.commit()
                except Exception as unm_err:
                    print(f"[Unmapped DID DB Update Warning]: {unm_err}")
            from backend.services.ami_manager import hangup_call, stop_call_mixmonitor
            try:
                await stop_call_mixmonitor(call_id, delete_files=True)
            except Exception:
                pass
            await hangup_call(call_id)
            writer.close()
            await writer.wait_closed()
            return

        ai_agent = call_eval.get("agent")
        is_ai_to_ai_handoff = bool(call_eval.get("is_ai_handoff"))
        ai_handoff_depth = int(call_eval.get("ai_handoff_depth") or 0)
        ai_handoff_context = str(call_eval.get("ai_handoff_context") or "").strip()
        # Start Asterisk MixMonitor ONLY on initial AI entry (NOT on AI->AI warm handoff so recording stays continuous!)
        if not active_ai_slot_key and not is_ai_to_ai_handoff:
            try:
                from backend.services.ami_manager import start_call_mixmonitor
                await start_call_mixmonitor(call_id, reset_existing=True, append=False)
            except Exception as _mm_err:
                print(f"[AudioSocket Post-IVR MixMonitor Warning]: {_mm_err}")
        try:
            async with AsyncSessionLocal() as session:
                db_call = await session.get(Call, call_id)
                if db_call:
                    # Mark answered_at on initial AI answer (preserve original timestamp during AI->AI handoff)
                    if not is_ai_to_ai_handoff or not db_call.answered_at:
                        db_call.answered_at = datetime.datetime.utcnow()
                    if ai_agent:
                        # ALWAYS overwrite pre-IVR default agent_name (e.g. Satış -> Destek after IVR digit 2)
                        _sel_ag_name = str(ai_agent.get("name") or ai_agent.get("id") or "").strip()
                        if _sel_ag_name:
                            db_call.agent_name = _sel_ag_name
                        _td_ai = dict(db_call.transfer_details) if isinstance(db_call.transfer_details, dict) else {}
                        _td_ai["ai_agent_handled"] = True
                        _td_ai["ai_agent_id"] = str(ai_agent.get("id") or "")
                        _td_ai["ai_agent_name"] = _sel_ag_name
                        db_call.transfer_details = _td_ai
                        try:
                            from sqlalchemy.orm.attributes import flag_modified
                            flag_modified(db_call, "transfer_details")
                        except Exception:
                            pass
                    await session.commit()
        except Exception as ag_err:
            print(f"[AudioSocket Agent Name / AnsweredAt Save Warning]: {ag_err}")

        if ai_agent:
            print(f"Arama DID: {did} -> Secilen AI Agent: {ai_agent.get('name')} ({ai_agent.get('id')})")
        else:
            print(f"Arama DID: {did} -> Uygun AI Agent bulunamadi. Varsayilan ayarlar kullanilacak.")

        llm_provider = "google"
        tts_provider = "google"
        is_elevenlabs_tts = False
        elevenlabs_api_key = ""
        elevenlabs_model = "eleven_flash_v2_5"
        elevenlabs_voice_id = ""
        elevenlabs_stability = 0.5
        elevenlabs_similarity = 0.75
        elevenlabs_style = 0.0

        elevenlabs_agent_id = ""
        if ai_agent:
            llm_provider = str(ai_agent.get("llm_provider") or ai_agent.get("provider", "google")).lower()
            tts_provider = str(ai_agent.get("tts_provider") or ("elevenlabs" if ai_agent.get("elevenlabs_voice_id") else "google")).lower()
            elevenlabs_agent_id = ai_agent.get("elevenlabs_agent_id", "")

            if llm_provider == "elevenlabs":
                if elevenlabs_agent_id:
                    print(f"[ElevenLabs ConvAI] Zeka Motoru ElevenLabs ConvAI olarak ayarlandı. Agent ID: {elevenlabs_agent_id}")
                else:
                    print(f"[ElevenLabs ConvAI WARNING] UYARI: Zeka motoru 'ElevenLabs' seçildi ancak 'ElevenLabs Agent ID (ConvAI)' girilmemiş! Zeka işlemleri için Gemini motoruna yönlendirildi.")

            if tts_provider == "elevenlabs" or ai_agent.get("elevenlabs_voice_id"):
                settings_data = load_settings()
                _el_tid = str(ai_agent.get("tenant_id") or "tenant-default").strip() or "tenant-default"
                _el_t_prov = (settings_data.get("tenant_ai_providers") or {}).get(_el_tid) or {}
                _el_g_prov = settings_data.get("ai_providers") or {}
                elevenlabs_api_key = (
                    _el_t_prov.get("elevenlabs_api_key")
                    or _el_g_prov.get("elevenlabs_api_key")
                    or os.getenv("ELEVENLABS_API_KEY", "")
                )
                if not elevenlabs_api_key:
                    try:
                        from backend.main import _resolve_translator_ai_keys as _res_el_keys
                        elevenlabs_api_key = (_res_el_keys({"tenant_id": _el_tid}) or {}).get("elevenlabs_key") or ""
                    except Exception:
                        pass
                elevenlabs_api_key = str(elevenlabs_api_key or "").strip()
                if elevenlabs_api_key.startswith("ENC_V1:"):
                    try:
                        from backend.services.crypto_vault import decrypt_secret as _dec_el
                        elevenlabs_api_key = str(_dec_el(elevenlabs_api_key) or "").strip()
                    except Exception:
                        pass
                elevenlabs_voice_id = ai_agent.get("elevenlabs_voice_id") or "EXAVITQu4vr4xnSDxMaL"
                elevenlabs_model = str(ai_agent.get("elevenlabs_model") or "").strip() or "eleven_flash_v2_5"
                elevenlabs_stability = float(ai_agent.get("elevenlabs_stability", 0.5))
                elevenlabs_similarity = float(ai_agent.get("elevenlabs_similarity", 0.75))
                elevenlabs_style = float(ai_agent.get("elevenlabs_style", 0.0))

                if elevenlabs_api_key:
                    is_elevenlabs_tts = True
                    print(f"[ElevenLabs TTS] Temsilci '{ai_agent.get('name')}' ElevenLabs TTS modunda aktif. Voice ID: {elevenlabs_voice_id}")
                else:
                    print(f"[ElevenLabs WARNING] UYARI: Temsilci '{ai_agent.get('name')}' ElevenLabs TTS olarak seçildi ancak ElevenLabs API Key henüz girilmemiş! Gemini Dahili Ses Motoruna geçiliyor.")

        # 1.5 Multi-Engine Realtime Voice Orchestrator (OpenAI Realtime + Deepgram + ElevenLabs ConvAI + Budget Guard)
        from backend.services.realtime_voice_engine import (
            get_provider_keys as _rt_get_keys,
            resolve_voice_engine_chain as _rt_resolve_chain,
            run_openai_realtime_session as _rt_run_openai,
            run_deepgram_pipeline_session as _rt_run_deepgram,
            run_elevenlabs_convai_session as _rt_run_elevenlabs_convai,
        )
        from backend.services.ai_voice_enhancements import (
            is_ai_budget_hard_stopped as _check_budget_stop,
            build_pronunciation_prompt_block as _build_pron_block,
            apply_pronunciation_to_tts_text as _apply_pron_tts,
            InboundAudioDenoiser as _InboundDenoiser,
            compute_call_latency_and_cost as _compute_ai_telemetry,
            record_ai_call_cost_to_budget as _record_ai_cost,
        )
        _rt_tenant_id = str((ai_agent or {}).get("tenant_id") or "tenant-default")
        _rt_keys = _rt_get_keys(settings_data, _rt_tenant_id)
        _rt_chain = _rt_resolve_chain(ai_agent, _rt_keys)

        # Optional Hard Budget Cutoff Guardrail
        _budget_stopped, _budget_rsn = _check_budget_stop(settings_data, _rt_tenant_id)
        if _budget_stopped:
            print(f"[AI Budget Hard-Stop] Call={call_id} blocked: {_budget_rsn}")
            try:
                from backend.services.ami_manager import redirect_call_to_human as _b_redir
                _fb_t = str((ai_agent or {}).get("transfer_target") or "transfer_to_human").strip()
                await _b_redir(call_id, extension=_fb_t, context="webrtc_agents" if _fb_t != "transfer_to_human" else "default")
                call_handed_off = True
            except Exception:
                pass
            writer.close()
            await writer.wait_closed()
            return

        async def _build_enriched_alt_prompt() -> str:
            p_txt = await compile_system_prompt(ai_agent)
            if (ai_agent or {}).get("use_rag_kb", True):
                try:
                    from backend.services.rag_service import get_voice_ai_rag_context
                    kb_ctx, _, _ = await get_voice_ai_rag_context(tenant_id=_rt_tenant_id)
                    if kb_ctx:
                        p_txt += kb_ctx
                except Exception:
                    pass
            try:
                crm_c = await fetch_customer_crm_context_for_ai(call_id, did, ai_agent)
                if crm_c:
                    p_txt += crm_c
            except Exception:
                pass
            p_txt += _build_pron_block(ai_agent)
            if isinstance(override_cfg, dict) and isinstance(override_cfg.get("lead_variables"), dict):
                lv = override_cfg["lead_variables"]
                if lv:
                    p_txt += "\n--- DIŞ ARAMA MÜŞTERİ DEĞİŞKENLERİ ---\n" + "\n".join(f"- {k}: {v}" for k, v in lv.items()) + "\n"
            if ai_handoff_context:
                p_txt += f"\n\n--- ÖNCEKİ AI TEMSİLCİDEN SICAK DEVİR BAĞLAMI ---\n{ai_handoff_context}\n"
            return p_txt

        async def _try_alt_realtime_engines(alt_engines: list, reason_label: str = "primary") -> bool:
            if not alt_engines:
                return False
            nonlocal silence_task
            _alt_prompt = await _build_enriched_alt_prompt()

            async def _alt_on_transcript(speaker_label: str, text_val: str):
                try:
                    await write_db_transcript(call_id, speaker_label, text_val)
                except Exception as _tre:
                    print(f"[Multi-Engine Transcript Error]: {_tre}")

            def _resolve_transfer_outbound_opts(_tgt_raw: str) -> tuple:
                """Finds matching transfer node in ai_agent.scenario_flow to extract selected outbound trunk or rule."""
                _tr_trunk, _tr_rule = "", ""
                if not isinstance(ai_agent, dict):
                    return _tr_trunk, _tr_rule
                _sf = ai_agent.get("scenario_flow") or {}
                _nodes = _sf.get("nodes") or []
                _tgt_digs = re.sub(r"\D", "", str(_tgt_raw or ""))
                _cand_node = None
                for _nd in _nodes:
                    if not isinstance(_nd, dict) or _nd.get("type") != "transfer":
                        continue
                    _nd_d = _nd.get("data") or {}
                    _nd_t = re.sub(r"\D", "", str(_nd_d.get("target") or ""))
                    if _tgt_digs and _nd_t and (_nd_t == _tgt_digs or _nd_t[-10:] == _tgt_digs[-10:]):
                        _cand_node = _nd_d
                        break
                    if _cand_node is None and _nd_d.get("target_type") == "custom":
                        _cand_node = _nd_d
                if isinstance(_cand_node, dict):
                    _omode = str(_cand_node.get("outbound_mode") or "auto").strip().lower()
                    if _omode == "trunk":
                        _tr_trunk = str(_cand_node.get("outbound_trunk_id") or "").strip()
                    elif _omode == "rule":
                        _tr_rule = str(_cand_node.get("outbound_rule_id") or "").strip()
                    else:
                        _tr_trunk = str(_cand_node.get("outbound_trunk_id") or "").strip()
                        _tr_rule = str(_cand_node.get("outbound_rule_id") or "").strip()
                return _tr_trunk, _tr_rule

            async def _alt_on_transfer(target_ext: str):
                try:
                    _tr_trunk, _tr_rule = _resolve_transfer_outbound_opts(target_ext)
                    if isinstance(ai_agent, dict) and ai_agent.get("warm_transfer_whisper_enabled"):
                        from backend.services.tool_executor import warm_transfer_with_whisper_briefing
                        is_mob = len(re.sub(r"\D", "", str(target_ext or ""))) >= 10
                        ok_w = await warm_transfer_with_whisper_briefing(call_id, target_ext, is_mobile=is_mob)
                        if ok_w:
                            return
                    from backend.services.ami_manager import redirect_call_to_human as _rt_redirect
                    try:
                        from backend.main import record_call_transfer_event
                        _ai_nm_rt = str((ai_agent or {}).get("name") or "AI Sesli Asistan").strip()
                        await record_call_transfer_event(
                            from_ext="AI",
                            from_name_override=_ai_nm_rt,
                            target_ext=target_ext,
                            transfer_type="ai_transfer",
                            call_id=call_id,
                            device_source="AI Sesli Asistan",
                        )
                    except Exception as _rec_rt_err:
                        print(f"[AI Transfer Segment Snapshot Warning]: {_rec_rt_err}")
                    await _rt_redirect(
                        call_id,
                        extension=target_ext,
                        context="webrtc_agents",
                        outbound_trunk_id=_tr_trunk,
                        outbound_rule_id=_tr_rule,
                        tenant_id=call_eff_tid,
                    )
                except Exception as _te:
                    print(f"[Multi-Engine Transfer Error] {target_ext}: {_te}")

            async def _alt_on_hangup():
                try:
                    from backend.services.ami_manager import hangup_call as _rt_hangup
                    await _rt_hangup(call_id)
                except Exception as _he:
                    print(f"[Multi-Engine Hangup Error]: {_he}")

            for _eng in alt_engines:
                if _eng == "gemini_live":
                    continue
                try:
                    print(f"[Multi-Engine Voice] Call={call_id} başlatılıyor -> {_eng} (sebep: {reason_label})", flush=True)
                    if silence_task:
                        silence_task.cancel()
                        try:
                            await silence_task
                        except Exception:
                            pass
                        silence_task = None
                    if _eng == "elevenlabs_convai":
                        await _rt_run_elevenlabs_convai(
                            call_id=call_id,
                            reader=reader,
                            writer=writer,
                            ai_agent=ai_agent,
                            keys=_rt_keys,
                            system_instruction=_alt_prompt,
                            on_transcript=_alt_on_transcript,
                            on_transfer=_alt_on_transfer,
                            on_hangup=_alt_on_hangup,
                        )
                        return True
                    if _eng == "openai_realtime":
                        await _rt_run_openai(
                            call_id=call_id,
                            reader=reader,
                            writer=writer,
                            ai_agent=ai_agent,
                            keys=_rt_keys,
                            system_instruction=_alt_prompt,
                            on_transcript=_alt_on_transcript,
                            on_transfer=_alt_on_transfer,
                            on_hangup=_alt_on_hangup,
                        )
                        return True
                    if _eng in ("deepgram_cartesia", "deepgram_elevenlabs"):
                        await _rt_run_deepgram(
                            call_id=call_id,
                            reader=reader,
                            writer=writer,
                            ai_agent=ai_agent,
                            keys=_rt_keys,
                            system_instruction=_alt_prompt,
                            tts_mode="cartesia" if _eng == "deepgram_cartesia" else "elevenlabs",
                            on_transcript=_alt_on_transcript,
                            on_transfer=_alt_on_transfer,
                            on_hangup=_alt_on_hangup,
                        )
                        return True
                except Exception as _eng_err:
                    print(f"[Multi-Engine Failover] {_eng} başarısız ({_eng_err}), sıradaki motor deneniyor...", flush=True)
                    try:
                        from backend.services.notification_service import trigger_notification_bg
                        trigger_notification_bg(
                            "ai_provider_error_or_quota",
                            f"Realtime Ses Motoru Failover ({_eng})",
                            f"Call {call_id} için {_eng} bağlantısı kurulamadı ({_eng_err}); otomatik yedek motora geçiliyor.",
                            severity="warning",
                        )
                    except Exception:
                        pass
                    continue
            return False

        # Direct ElevenLabs Conversational AI Engine when configured with elevenlabs_agent_id
        if llm_provider == "elevenlabs" and elevenlabs_agent_id:
            if await _try_alt_realtime_engines(["elevenlabs_convai"], reason_label="elevenlabs_convai_primary"):
                writer.close()
                await writer.wait_closed()
                return
            print("[ElevenLabs ConvAI] Bağlantı kurulamadı, yedek motora geçiliyor...", flush=True)

        # If the agent explicitly selected a non-Gemini primary realtime engine (OpenAI Realtime / Deepgram+Cartesia / Deepgram+ElevenLabs)
        if _rt_chain and _rt_chain[0] != "gemini_live":
            _primary_non_gemini = [e for e in _rt_chain if e != "gemini_live"]
            if await _try_alt_realtime_engines(_primary_non_gemini, reason_label="configured_primary"):
                writer.close()
                await writer.wait_closed()
                return
            print(f"[Multi-Engine Failover] Birincil motorlar ({_primary_non_gemini}) başarısız, Gemini Live yedeğine dönülüyor...", flush=True)

        # 2. Connect to Google Gemini Multimodal Live API via WebSocket
        # Resolve key dynamically from panel (tenant/global ai_providers) first, then .env / module constant
        active_gemini_key = ""
        try:
            from backend.main import _resolve_translator_ai_keys as _res_tr_keys
            _gk = (_res_tr_keys({"tenant_id": _rt_tenant_id}) or {}).get("gemini_key") or ""
            if _gk:
                active_gemini_key = str(_gk).strip()
        except Exception as _gk_err:
            print(f"[AudioSocket] Dynamic Gemini key resolve warning: {_gk_err}")
        if not active_gemini_key:
            try:
                _gk_settings = load_settings() or {}
                _t_provs = (_gk_settings.get("tenant_ai_providers") or {}).get(_rt_tenant_id) or {}
                _g_provs = _gk_settings.get("ai_providers") or {}
                _cand = (
                    _t_provs.get("google_api_key")
                    or _t_provs.get("gemini_api_key")
                    or _g_provs.get("google_api_key")
                    or _g_provs.get("gemini_api_key")
                    or _rt_keys.get("google_api_key")
                    or os.getenv("GEMINI_API_KEY", "")
                    or GEMINI_API_KEY
                    or ""
                )
                active_gemini_key = str(_cand).strip()
                if active_gemini_key.startswith("ENC_V1:"):
                    from backend.services.crypto_vault import decrypt_secret as _dec_gk
                    active_gemini_key = str(_dec_gk(active_gemini_key) or "").strip()
            except Exception:
                active_gemini_key = str(GEMINI_API_KEY or os.getenv("GEMINI_API_KEY", "")).strip()

        if not active_gemini_key:
            _fallback_alts = [e for e in _rt_chain if e != "gemini_live"]
            if _fallback_alts and await _try_alt_realtime_engines(_fallback_alts, reason_label="gemini_key_missing_failover"):
                writer.close()
                await writer.wait_closed()
                return
            print("Hata: GEMINI_API_KEY tanimlanmamis!")
            try:
                from backend.services.notification_service import trigger_notification_bg
                trigger_notification_bg(
                    "ai_provider_error_or_quota",
                    "Gemini AI API Anahtarı Eksik",
                    "Sesli AI çağrısı alındı ancak GEMINI_API_KEY tanımlı olmadığı için yapay zeka bağlantısı başlatılamadı.",
                    severity="critical"
                )
            except Exception:
                pass
            writer.close()
            await writer.wait_closed()
            return

        # Initialize Gemini WebSocket connection
        gemini_ws = None
        gemini_url = f"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key={active_gemini_key}"
        
        # We need a long timeout for the WebSocket connection since the model can take time to answer
        # The connection must stay alive during silence.
        print("Gemini Multimodal Live API WebSocket baglantisi kuruluyor...")
        
        last_gemini_err = ""
        for attempt in range(3):
            try:
                gemini_ws = await websockets.connect(
                    gemini_url,
                    ping_interval=20,
                    ping_timeout=20,
                    max_size=None,
                )
                break
            except Exception as e:
                last_gemini_err = str(e)
                print(f"Gemini baglanti denemesi {attempt+1} basarisiz: {e}")
                if attempt < 2:
                    await asyncio.sleep(0.5)
                    
        if not gemini_ws:
            print("Hata: Gemini WebSocket sunucusuna baglanilamadi! Otomatik Failover kontrol ediliyor...")
            _fallback_alts = [e for e in _rt_chain if e != "gemini_live"]
            if _fallback_alts and await _try_alt_realtime_engines(_fallback_alts, reason_label=f"gemini_ws_failover:{last_gemini_err[:60]}"):
                writer.close()
                await writer.wait_closed()
                return
            try:
                from backend.services.notification_service import trigger_notification_bg
                trigger_notification_bg(
                    "ai_provider_error_or_quota",
                    "Gemini Live AI Bağlantı / Kota Hatası",
                    f"AI Agent sesli görüşmesi için Google Gemini Multimodal Live API WebSocket sunucusuna 3 denemede de bağlanılamadı.\nHata Detayı: {last_gemini_err}",
                    severity="critical"
                )
            except Exception:
                pass
            if silence_task:
                silence_task.cancel()
                try:
                    await silence_task
                except Exception:
                    pass
            writer.close()
            await writer.wait_closed()
            return

        # Cancel the initial silence task once Gemini connection is ready
        if silence_task:
            silence_task.cancel()
            try:
                await silence_task
            except Exception:
                pass

        # Compile dynamic system instruction from database rules
        system_instruction = await compile_system_prompt(ai_agent)
        
        # Extract per-agent advanced voice, ambient noise, barge-in, and guardrail configurations
        bg_noise_enabled = bool(ai_agent.get("bg_noise_enabled", False)) if ai_agent else False
        bg_noise_type = str(ai_agent.get("bg_noise_type", "call_center") or "call_center") if ai_agent else "call_center"
        bg_noise_volume = float(ai_agent.get("bg_noise_volume", 0.15) or 0.15) if ai_agent else 0.15
        bg_noise_mode = str(ai_agent.get("bg_noise_mode", "always") or "always") if ai_agent else "always"
        
        barge_in_enabled = bool(ai_agent.get("barge_in_enabled", True)) if ai_agent else True
        # Protect opening greeting by default so line noise during turn 0 cannot freeze Gemini Live's server-side VAD
        barge_in_protect_greeting = (ai_agent.get("barge_in_protect_greeting", True) is not False) if ai_agent else True
        barge_in_threshold_amp = int(ai_agent.get("barge_in_threshold_amp", 250) or 250) if ai_agent else 250
        barge_in_min_duration_ms = int(ai_agent.get("barge_in_min_duration_ms", 200) or 200) if ai_agent else 200
        min_barge_chunks = max(1, int(round(barge_in_min_duration_ms / 100.0)))
        vad_silence_timeout_ms = int(ai_agent.get("vad_silence_timeout_ms", 800) or 800) if ai_agent else 800
        
        use_rag_kb = bool(ai_agent.get("use_rag_kb", True)) if ai_agent else True
        abuse_shield_enabled = bool(ai_agent.get("abuse_shield_enabled", True)) if ai_agent else True
        block_words_cached = []
        if abuse_shield_enabled:
            try:
                from sqlalchemy import select as _sel_bw
                async with AsyncSessionLocal() as _bw_sess:
                    _bw_res = await _bw_sess.execute(_sel_bw(BlockWord))
                    block_words_cached = [str(bw.word or "").lower() for bw in _bw_res.scalars().all() if str(bw.word or "").strip()]
            except Exception as _bw_err:
                print(f"[Abuse Shield Preload Warning]: {_bw_err}")
        auto_emotion_transfer = bool(ai_agent.get("auto_emotion_transfer", True)) if ai_agent else True
        silence_reminder_enabled = bool(ai_agent.get("silence_reminder_enabled", True)) if ai_agent else True
        silence_timeout_sec = int(ai_agent.get("silence_timeout_sec", 8) or 8) if ai_agent else 8
        max_silence_retries = int(ai_agent.get("max_silence_retries", 2) or 2) if ai_agent else 2
        max_call_duration_sec = int(ai_agent.get("max_call_duration_sec", 600) or 600) if ai_agent else 600
        # Enable lightweight 280Hz high-pass + adaptive noise gate by default unless explicitly disabled on the agent
        inbound_denoise_enabled = (ai_agent.get("inbound_denoise_enabled", True) is not False) if ai_agent else True
        dtmf_tools_enabled = bool(ai_agent.get("dtmf_tools_enabled", False)) if ai_agent else False
        warm_transfer_whisper_enabled = bool(ai_agent.get("warm_transfer_whisper_enabled", False)) if ai_agent else False
        barge_in_min_words = max(1, int(ai_agent.get("barge_in_min_words", 1) or 1)) if ai_agent else 1
        mcp_enabled = bool(ai_agent.get("mcp_enabled", False)) if ai_agent else False

        # Inject Outbound AI Dialer Lead Variables if present in route override
        if isinstance(override_cfg, dict) and isinstance(override_cfg.get("lead_variables"), dict):
            _lv_map = override_cfg.get("lead_variables") or {}
            if _lv_map:
                _lv_lines = "\n".join(f"- {k}: {v}" for k, v in _lv_map.items() if str(v or "").strip())
                if _lv_lines:
                    system_instruction += f"\n\n--- DIŞ ARAMA MÜŞTERİ BİLGİLERİ (KİŞİSELLEŞTİRME) ---\n{_lv_lines}\nBu arama bir dış arama kampanyasıdır; müşteriye yukarıdaki bilgilerle hitap et.\n"

        # Inject Pronunciation Dictionary (if enabled on agent)
        _pron_blk = _build_pron_block(ai_agent)
        if _pron_blk:
            system_instruction += _pron_blk

        # Inject MCP Tool Server Definitions (if enabled on agent)
        if mcp_enabled and isinstance(ai_agent, dict) and ai_agent.get("mcp_servers"):
            try:
                from backend.services.mcp_client_service import discover_mcp_tools, build_mcp_prompt_instructions
                _mcp_tools = await discover_mcp_tools(ai_agent.get("mcp_servers") or [])
                _mcp_prompt = build_mcp_prompt_instructions(_mcp_tools)
                if _mcp_prompt:
                    system_instruction += _mcp_prompt
                    print(f"[MCP Live Inject] {len(_mcp_tools)} MCP aracı sistem talimatına eklendi.")
            except Exception as _e_mcp_i:
                print(f"[MCP Live Inject Warning]: {_e_mcp_i}")

        # Inject Smart Two-Tier RAG Knowledge Base (Inline for small KB, Dynamic Hybrid Search for large KB like 100-page guides)
        call_eff_tid = str((ai_agent or {}).get("tenant_id") or "tenant-default").strip() or "tenant-default"

        # Evaluate centralized business hours & holidays for AI after-hours transfer protection
        block_transfer_after_hours = bool(ai_agent.get("block_transfer_after_hours", False)) if isinstance(ai_agent, dict) else False
        after_hours_transfer_msg = str(
            (ai_agent or {}).get("after_hours_transfer_message")
            or "Şu an mesai saatleri dışındayız, bu nedenle canlı temsilcimize bağlantı sağlayamıyoruz. Talebinizi kaydettim, mesai saatlerimiz içinde size geri dönüş yapılacaktır."
        ).strip()
        # Guard against accidental phrasing error ("mesai saatleri dışında geri dönüş" -> "mesai saatlerimiz içinde geri dönüş")
        after_hours_transfer_msg = re.sub(
            r"(?i)mesai\s+saat(?:leri|lerimiz)?\s+d[ıi][şs][ıi]nda\s+(size\s+)?geri\s+d[öo]n[üu][şs]",
            "mesai saatlerimiz içinde size geri dönüş",
            after_hours_transfer_msg,
        )
        after_hours_transfer_blocked = False
        after_hours_reason_str = ""
        if block_transfer_after_hours and concierge_cmd_ctx is None and concierge_out_ctx is None and personal_ai_ctx is None:
            try:
                from backend.main import settings_db as _wh_sdb, evaluate_system_work_hours
                _wh_eval = evaluate_system_work_hours(_wh_sdb, tenant_id=call_eff_tid)
                if not bool(_wh_eval.get("is_open", True)):
                    after_hours_transfer_blocked = True
                    after_hours_reason_str = str(_wh_eval.get("reason") or "Mesai saatleri dışı").strip()
                    print(f"[AI Work Hours Guard] Mesai dışı tespit edildi ({after_hours_reason_str}) -> Canlı aktarma engellenecek (agent={ai_agent.get('name')}, tenant={call_eff_tid}).")
            except Exception as _wh_err:
                print(f"[AI Work Hours Guard Warning]: {_wh_err}")

        # Preload active tenant users from PostgreSQL so directory & after-hours missed-call matching never misses DB-only users
        call_dir_users = []
        try:
            from backend.database.models import SystemUser as _SU_Dir
            async with AsyncSessionLocal() as _s_dir:
                _res_du = await _s_dir.execute(select(_SU_Dir).where(_SU_Dir.is_active == True))
                for _du in _res_du.scalars().all():
                    call_dir_users.append({
                        "extension": str(getattr(_du, "extension", "") or "").strip(),
                        "full_name": str(getattr(_du, "full_name", "") or "").strip(),
                        "is_active": True,
                        "tenant_id": str(getattr(_du, "tenant_id", "") or "tenant-default").strip(),
                        "department_id": str(getattr(_du, "department_id", "") or "").strip(),
                        "location_id": str(getattr(_du, "location_id", "") or "").strip(),
                        "role": str(getattr(_du, "role", "") or "").strip(),
                        "gsm_number": str(getattr(_du, "gsm_number", "") or "").strip(),
                    })
        except Exception:
            pass

        def _resolve_after_hours_missed_ext(
            ai_txt: str = "",
            user_txt: str = "",
            explicit_tgt: str = "",
            scenario_tr_node: dict = None,
            allow_agent_default_fallback: bool = True,
        ) -> str:
            """Resolves the subscriber extension that should receive an after-hours missed-call record."""
            # 1. Explicit target from transfer tag / directory decision
            cand_raw = re.sub(r"[\s\-()]+", "", str(explicit_tgt or "").strip())
            # 2. Spoken directory match across user & AI conversation text
            if not cand_raw and (ai_txt or user_txt):
                _d_ext, _ = _resolve_directory_extension_from_text(ai_txt, user_txt, call_eff_tid, extra_users=call_dir_users)
                if _d_ext:
                    cand_raw = _d_ext
            # 3. Fixed transfer node / agent transfer_target fallback
            # NEVER fall back to default transfer_target (e.g. "200") while directory lookup is active or duplicates are unresolved!
            if not cand_raw and allow_agent_default_fallback:
                _norm_ai_ah = _normalize_tr_directory_text(ai_txt)
                _ai_mentioned_ah = any(
                    k in _norm_ai_ah
                    for k in ("mesai", "geri donus", "baglanti saglayamiyoruz", "baglayamiyorum", "aktaramiyorum", "ulasamiyoruz", "kapali")
                )
                if _ai_mentioned_ah:
                    if isinstance(scenario_tr_node, dict) and str(scenario_tr_node.get("target") or "").strip():
                        cand_raw = re.sub(r"[\s\-()]+", "", str(scenario_tr_node.get("target")).strip())
                    elif isinstance(ai_agent, dict) and str(ai_agent.get("transfer_target") or "").strip():
                        cand_raw = re.sub(r"[\s\-()]+", "", str(ai_agent.get("transfer_target")).strip())
            if not cand_raw or cand_raw == "transfer_to_human":
                return ""
            # If cand_raw is a 10+ digit GSM number, reverse-map to subscriber extension via gsm_number / follow_me
            cand_digits = re.sub(r"\D", "", cand_raw)
            if len(cand_digits) >= 10:
                tail10 = cand_digits[-10:]
                pool_u = list(call_dir_users)
                try:
                    from backend.main import settings_db as _s_ah_u
                    pool_u.extend(_s_ah_u.get("users") or [])
                except Exception:
                    pass
                for _pu in pool_u:
                    if not isinstance(_pu, dict) or _pu.get("is_active") is False:
                        continue
                    _u_ext = str(_pu.get("extension") or "").strip()
                    if not _u_ext:
                        continue
                    _g_d = re.sub(r"\D", "", str(_pu.get("gsm_number") or ""))
                    _fm = _pu.get("follow_me") if isinstance(_pu.get("follow_me"), dict) else {}
                    _fm_d = re.sub(r"\D", "", str(_fm.get("mobile_number") or ""))
                    if (_g_d and _g_d[-10:] == tail10) or (_fm_d and _fm_d[-10:] == tail10):
                        return _u_ext
                return ""
            if 2 <= len(cand_digits) <= 6:
                return cand_digits
            return ""

        dynamic_live_rag_enabled = False
        injected_rag_hashes = set()
        if use_rag_kb:
            from backend.services.rag_service import get_voice_ai_rag_context
            kb_context, dynamic_live_rag_enabled, kb_stats = await get_voice_ai_rag_context(tenant_id=call_eff_tid)
            if kb_context:
                system_instruction += kb_context
                print(
                    f"[RAG Live Inject] Mode={kb_stats.get('mode')} | {len(kb_context)} karakter "
                    f"(toplam {kb_stats.get('total_chunks')} blok / {kb_stats.get('sources')} kaynak, tenant={call_eff_tid})."
                )
        else:
            print("[RAG Live Inject] Bu AI temsilcisi için Bilgi Bankası (RAG) kullanımı devre dışı bırakıldı.")

        # Inject Live Customer CRM Data & Progression Rules into system prompt if enabled for this agent
        crm_context = await fetch_customer_crm_context_for_ai(call_id, did, ai_agent)
        if crm_context:
            system_instruction += crm_context
            print(f"[AI CRM Live Inject] Müşteri CRM verileri ve yönlendirme kuralları zeka motoruna yüklendi ({len(crm_context)} karakter).")
        
        # Check if Dynamic Emotion Management is enabled (either globally or per-agent)
        try:
            settings_data = load_settings()
            if auto_emotion_transfer or settings_data.get("pbx", {}).get("auto_emotion_management", False):
                emotion_instruction = """
\n[DINAMIK DUYGU YONETIMI AKTIF]
Müşterinin konuşmalarındaki duygu durumunu takip et. 
Eğer müşteri sinirliyse, şikayetçiyse veya ses tonu/kelimeleri öfke barındırıyorsa, konuşma tarzını hemen çok daha yumuşak, sakinleştirici, sabırlı ve özür dileyen bir ses tonuna geçir.
Müşteriyi sakinleştirmeye çalış. 
Eğer müşteri üst üste 2 kez sinirli/öfkeli tepki vermeye devam ederse veya "temsilciye bağlanmak istiyorum" gibi bir talepte bulunursa, kesinlikle daha fazla uzatmadan "transfer_to_human" fonksiyonunu/aracını çağırarak görüşmeyi canlı temsilciye aktar. Aktarmadan hemen önce mutlaka "Sizi üst birime aktarıyorum" cümlesini kur.
"""
                system_instruction += emotion_instruction
                print("[Emotion Management] Dinamik duygu yönetimi kuralları sistem talimatlarına eklendi.")
        except Exception as e:
            print(f"[Emotion Management] Hata: {e}")
            
        # Check and load custom APIs
        custom_declarations = []
        try:
            settings_data = load_settings()
            custom_apis = settings_data.get("custom_apis", [])
            if custom_apis:
                api_instruction = "\n--- Kullanılabilir Özel CRM ve API Entegrasyonları ---\n"
                api_instruction += "Müşterinin talebine göre aşağıdaki fonksiyonları/araçları çağırarak sorgu yapabilirsin. Gelen yanıtı müşteriye Türkçe ve doğal bir ses tonuyla açıkla:\n"
                
                for api in custom_apis:
                    if not api.get("is_active", True):
                        continue
                    api_id = api.get("id")
                    api_name = api.get("name", "")
                    api_desc = api.get("description", "")
                    
                    api_instruction += f"- custom_api_{api_id}: {api_desc}\n"
                    
                    # Build tool parameters
                    properties = {}
                    required_params = []
                    for param in api.get("parameters", []):
                        p_name = param.get("name")
                        p_type = param.get("type", "string").upper()
                        p_desc = param.get("description", "")
                        p_req = param.get("required", False)
                        
                        if p_name:
                            properties[p_name] = {
                                "type": p_type if p_type in ["STRING", "NUMBER", "INTEGER", "BOOLEAN"] else "STRING",
                                "description": p_desc
                            }
                            if p_req:
                                required_params.append(p_name)
                                
                    custom_declarations.append({
                        "name": f"custom_api_{api_id}",
                        "description": api_desc,
                        "parameters": {
                            "type": "OBJECT",
                            "properties": properties,
                            "required": required_params
                        }
                    })
                
                system_instruction += api_instruction
                print(f"[Custom API] {len(custom_declarations)} adet özel API entegrasyonu sistem talimatına eklendi.")
        except Exception as e:
            print(f"[Custom API] Hata: {e}")
            
        # NOTE: Mandatory rules & scenario flow are already compiled inside compile_system_prompt(ai_agent); avoid duplicating them twice
        system_instruction += "\n\n--- OPERASYONEL EYLEM VE ARAÇ SİSTEM TALİMATLARI ---\n"
        system_instruction += "Sen canlı sesli bir müşteri temsilcisisin. Müşteri bir soru sorduğunda ÖNCELİKLE yukarıdaki 'ZORUNLU SORU-CEVAP (FAQ) VE KESİN BİLGİ KURAL TABANI' ile 'ZORUNLU KARAKTER VE SENARYO KURALLARI' bölümüne bak; orada cevabı veya kuralı bulunan hiçbir soruya KESİNLİKLE 'bilmiyorum' deme ve doğrudan oradaki cevabı kullanarak Türkçe yanıtla. Ayrıca Bilgi Bankası dökümanlarındaki bilgileri de kullanarak yardımcı ol.\n"
        system_instruction += "Görüşme sırasında aşağıdaki durumlar gerçekleştiğinde cümlenin sonuna ilgili EYLEM VEYA ARAÇ KODUNU ekle:\n"
        system_instruction += "1. Görüşmeyi sonlandırmak / kapatmak için (müşteri vedalaştığında veya işlemler bittiğinde): Cümlenin sonuna '[ACTION: HANGUP]' yaz.\n"
        system_instruction += "2. Canlı temsilciye veya belirli bir dahiliye transfer etmek için (müşteri temsilci veya kişiyi istediğinde): Cümlenin sonuna '[ACTION: TRANSFER]' veya hedef dahili için '[ACTION: TRANSFER:1000]' yaz.\n"
        if abuse_shield_enabled:
            system_instruction += "3. Küfür/hakaret durumunda: Cümlenin sonuna '[ACTION: ABUSE]' yaz.\n"
        system_instruction += "4. Randevu kaydı, e-posta gönderimi, müşteri sorgulama, özel API veya MCP aracı çalıştırmak için: Cümlenin sonuna '[ACTION: TOOL_CALL name=\"randevu_olustur\" date=\"YYYY-MM-DD\" time=\"HH:MM\" customer_name=\"...\"]' veya e-posta için '[ACTION: TOOL_CALL name=\"eposta_gonder\" to=\"alici@firma.com\" subject=\"Konu\" body=\"Toplanan bilgiler...\"]' yaz.\n"
        if dtmf_tools_enabled:
            system_instruction += "5. Karşı tarafa telefon tuş tonu (DTMF - örn. IVR menüsü geçme) göndermen gerekirse cümlenin sonuna '[ACTION: DTMF:1234]' yaz. Müşteri telefonundan tuşlama yaparsa sana '[MÜŞTERİ TELEFON TUŞLAMASI (DTMF): ...]' olarak iletilecektir.\n"
        system_instruction += "Bu eylem ve araç kodlarını sesli okuma, sadece metne ekle.\n"
        if after_hours_transfer_blocked:
            system_instruction += (
                "\n\n=== MESAİ SAATİ DIŞI KURALI (EN YÜKSEK ÖNCELİK — CANLI AKTARMA KAPALI) ===\n"
                f"Şu an MESAİ SAATLERİ DIŞINDAYIZ ({after_hours_reason_str or 'Mesai dışı / Tatil'}).\n"
                "1. Müşteriyi normal şekilde karşıla, sorularını yanıtla, form/bilgi toplama ve e-posta gönderimi adımlarını eksiksiz tamamla.\n"
                "2. ANCAK gerçek bir kişiye, dahiliye, kuyruğa veya cep telefonuna (GSM) aktarma aşamasına geldiğinde (veya müşteri belirli bir personelle / canlı temsilciyle görüşmek istediğinde) KESİNLİKLE aktarma yapma ve '[ACTION: TRANSFER]' etiketini KULLANMA!\n"
                "3. ÖNEMLİ — AYNI İSİMDE BİRDEN FAZLA KİŞİ VARSA (MESAİ DIŞINDA DA ZORUNLU):\n"
                "   - Müşterinin söylediği isimde rehberde 2 veya daha fazla kişi varsa (ör. iki farklı 'Anıl Acar'), KESİNLİKLE bu turda 'bildirim gönderiyorum / geri dönüş notu bırakıyorum' DEME ve '[ACTION: HANGUP]' YAZMA!\n"
                "   - Önce rehberdeki bu kişilerin gerçek farkını kontrol et: eğer departmanları FARKLI ise departman farkını sor; ANCAK aynı departmanda birden fazla aynı isimli kişi varsa (ör. ikisi de Teknik Destek'teyse) 'hangi departman?' diye SORMA — ilk seferde DOĞRUDAN dahili numaralarını (ve varsa lokasyon/görev farkını) söyleyerek tek soruda hangisini istediğini sor ve sözü müşteriye bırakıp seçimini BEKLE.\n"
                "   - YALNIZCA müşteri tek bir kişiyi/dahiliyi NET olarak seçtikten SONRAKİ turda o seçilen kişiye cevapsız çağrı bildirimi bıraktığını söyle.\n"
                f"4. Tek bir kişi netleştiğinde (veya sabit birime/temsilciye yönlendirme aşamasında) müşteriye kibarca şu bilgiyi ver: \"{after_hours_transfer_msg}\"\n"
                "   - İFADE KURALI (KRİTİK): Kapanışta veya bilgilendirmede KESİNLİKLE 'mesai saatleri dışında geri dönüş yapılacaktır' veya 'mesai dışında dönüş yapılacaktır' DEME! Doğru ifade HER ZAMAN 'Şu an mesai saatleri dışındayız, ancak mesai saatlerimiz İÇİNDE (ilk mesai gününde) size geri dönüş yapılacaktır' olmalıdır.\n"
                "   - Eğer belirli bir çalışan netleştiyse (Operatör senaryosu), o kişinin adını ve dahilisini anarak şu an mesai dışında olduğumuz için bağlantı sağlayamadığını, kendisine cevapsız çağrı bildirimi bırakıldığını ve mesai saatlerimiz İÇİNDE geri dönüş yapılacağını söyle.\n"
                "5. Yalnızca hedef kişi netleştikten ve müşterinin başka bir sorusu kalmadıktan sonra kibarca vedalaşıp çağrıyı sonlandır ('[ACTION: HANGUP]').\n"
            )
        if personal_ai_ctx is not None and personal_ai_prompt_override:
            system_instruction = (
                personal_ai_prompt_override
                + "\n\n--- EYLEM KODU ---\n"
                + "Notu aldığında veya arayan kişi not bırakmak istemediğinde kibarca vedalaş ve cümlenin sonuna '[ACTION: HANGUP]' yaz. "
                + "Bu etiketi sesli okuma, sadece metne ekle. KESİNLİKLE '[ACTION: TRANSFER]' kullanma.\n"
            )
        elif (concierge_cmd_ctx is not None or concierge_out_ctx is not None) and concierge_prompt_override:
            system_instruction = concierge_prompt_override
        if ai_handoff_context:
            system_instruction += f"\n\n--- ÖNCEKİ AI TEMSİLCİDEN SICAK DEVİR BAĞLAMI ---\n{ai_handoff_context}\n"
        print(f"Sistem talimatlari derlendi: {len(system_instruction)} karakter.")

        # Flexible voice resolution for Gemini voices (Puck, Charon, Kore, Fenrir, Aoede)
        agent_voice_raw = ai_agent.get("voice", VOICE_NAME) if ai_agent else VOICE_NAME
        valid_gemini_voices = ["Puck", "Charon", "Kore", "Fenrir", "Aoede"]
        agent_voice = "Aoede" # Default female voice
        
        for gv in valid_gemini_voices:
            if gv.lower() in str(agent_voice_raw).lower():
                agent_voice = gv
                break
                
        model_name = ai_agent.get("model", GEMINI_MODEL) if ai_agent else GEMINI_MODEL
        
        # Ensure we use a Live API compatible model
        if "2.0-flash-exp" in model_name or "1.5" in model_name or "1.0" in model_name or model_name == "gemini-2.0-flash" or "eleven" in model_name.lower() or not model_name.lower().startswith("gemini"):
            model_name = "models/gemini-2.5-flash-native-audio-latest"
            
        formatted_model = model_name if model_name.startswith("models/") else f"models/{model_name}"
            
        agent_temperature = float(ai_agent.get("temperature", 0.7)) if ai_agent else 0.7
        # Cap native audio temperature <= 0.50 to prevent Gemini 2.5 Flash multi-turn vocal-fry / raspy timbre drift
        native_audio_temp = min(max(agent_temperature, 0.2), 0.50)
        raw_max_tokens = int(ai_agent.get("max_tokens", 2048)) if ai_agent else 2048
        agent_max_tokens = max(raw_max_tokens, 2048)  # Audio tokens in live stream require ~60 tokens/sec; minimum 2048 ensures full responses without mid-sentence cutoff
        agent_name = ai_agent.get("name", "Varsayılan Temsilci") if ai_agent else "Varsayılan Temsilci"
        
        print(f"[AI Agent Active Config] Temsilci: '{agent_name}' | LLM Sağlayıcı: '{llm_provider.upper()}' (Model: '{formatted_model}') | TTS Sağlayıcı: '{tts_provider.upper()}' (Ses Tonu: '{agent_voice}', Ham: '{agent_voice_raw}') | Sıcaklık: {native_audio_temp} (Ayar: {agent_temperature}) | Barge-In: {barge_in_enabled} (Eşik: {barge_in_threshold_amp}) | Ortam Gürültüsü: {bg_noise_enabled} ({bg_noise_type}, vol={bg_noise_volume})")

        generation_config = {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": {
                        "voiceName": agent_voice
                    }
                }
            },
            "temperature": native_audio_temp,
            "maxOutputTokens": agent_max_tokens
        }

        # Send Setup Config (without tools to prevent 1007 audio modality crashes; balanced slidingWindow prevents multi-turn audio drift & 90s stalls)
        ws_send_lock = asyncio.Lock()

        async def safe_ws_send(payload_obj: dict):
            if not gemini_ws:
                return
            async with ws_send_lock:
                await gemini_ws.send(json.dumps(payload_obj))

        setup_msg = {
            "setup": {
                "model": formatted_model,
                "generationConfig": generation_config,
                "systemInstruction": {
                    "parts": [
                        {
                            "text": system_instruction
                        }
                    ]
                },
                "realtimeInputConfig": {
                    "automaticActivityDetection": {
                        "disabled": False,
                        "startOfSpeechSensitivity": "START_SENSITIVITY_HIGH",
                        "endOfSpeechSensitivity": "END_SENSITIVITY_HIGH",
                        "prefixPaddingMs": 250,
                        "silenceDurationMs": max(500, min(900, int(vad_silence_timeout_ms or 600))),
                    }
                },
                "contextWindowCompression": {
                    "triggerTokens": "24000",
                    "slidingWindow": {
                        "targetTokens": "12000"
                    }
                },
                "outputAudioTranscription": {},
                "inputAudioTranscription": {}
            }
        }
        await safe_ws_send(setup_msg)
        print("Gemini Kurulum mesaji gonderildi (VAD=HIGH, contextWindowCompression=24k->12k, temp=%.2f)." % native_audio_temp)

        # Wait briefly for Gemini setupComplete acknowledgement before sending greeting / realtime audio
        try:
            _setup_raw = await asyncio.wait_for(gemini_ws.recv(), timeout=3.0)
            _setup_ack = json.loads(_setup_raw)
            if "setupComplete" in _setup_ack:
                print("[Gemini Live] setupComplete onayi alindi.")
        except Exception as _ack_err:
            print(f"[Gemini Live setupComplete info]: {_ack_err}")

        # Send initial greeting request to Gemini so it speaks first
        greeting_msg = {
            "clientContent": {
                "turns": [
                    {
                        "role": "user",
                        "parts": [
                            {
                                "text": "Merhaba"
                            }
                        ]
                    }
                ],
                "turnComplete": True
            }
        }
        await safe_ws_send(greeting_msg)
        print("Ilk karsilama tetikleme mesaji Gemini'ye gonderildi.")

        # 3. Tasks for handling bidirectional audio streams
        call_state = {
            "tool_call_in_progress": False,
            "should_hangup": False,
            "max_avg_amplitude": 0,
            "model_is_speaking": False,
            "turn_complete_received": False,
            "last_ai_audio_ts": 0.0,
            "last_model_turn_ts": 0.0,
            "language_detected": False,
            "ai_turns_completed": 0,
            "consecutive_voice_chunks": 0,
            "last_activity_ts": asyncio.get_event_loop().time(),
            "call_start_ts": asyncio.get_event_loop().time(),
            "silence_retries_used": 0,
            "last_user_end_ts": None,
            "pending_user_response_ts": None,
            "pending_user_nudge_sent": False,
            "last_utterance_pcm_8k": None,
            "last_utterance_peak_amp": 0.0,
            "last_utterance_ts": 0.0,
            "turn_latencies_ms": [],
            "total_ai_chars": 0,
        }
        inbound_denoiser = _InboundDenoiser() if inbound_denoise_enabled else None
        
        # Pre-generate 6-second (300 frames of 20ms = 48000 samples at 8kHz) ambient noise loop if enabled
        ambient_frames_loop = []
        if bg_noise_enabled:
            import math, random, array
            num_frames = 300
            samples_per_frame = 160 # 20ms at 8000Hz = 160 int16 samples (320 bytes)
            total_samples = num_frames * samples_per_frame
            raw_ambient = array.array('h', [0] * total_samples)
            lp_prev = 0.0
            lp2_prev = 0.0
            rng = random.Random(42)
            # Base peak amplitude at 100% volume = 2600 (out of 32767), scaled by bg_noise_volume (0.05..0.50)
            vol_scale = max(0.02, min(0.80, bg_noise_volume)) * 2800.0
            for idx in range(total_samples):
                t = idx / 8000.0
                w = rng.uniform(-1.0, 1.0)
                if bg_noise_type == "call_center":
                    # Warm call center floor murmur + subtle voice-band formant modulation
                    lp_prev = 0.88 * lp_prev + 0.12 * w
                    mod = 0.65 + 0.35 * math.sin(2.0 * math.pi * 2.3 * t) * math.cos(2.0 * math.pi * 0.7 * t)
                    chatter = 0.25 * math.sin(2.0 * math.pi * (340.0 + 60.0 * math.sin(t * 3.1)) * t) * max(0.0, math.sin(t * 5.7))
                    val = (lp_prev * mod + chatter * 0.35) * vol_scale
                elif bg_noise_type == "office_keyboard":
                    # Soft office room tone + crisp periodic keyboard keystroke clicks
                    lp_prev = 0.93 * lp_prev + 0.07 * w
                    # Keystroke click burst every ~140-260ms
                    click_phase = (idx % 1350)
                    click_env = math.exp(-click_phase / 18.0) if click_phase < 65 and ((idx // 1350) % 3 != 0) else 0.0
                    click_sig = w * click_env * 2.1
                    val = (lp_prev * 0.45 + click_sig) * vol_scale
                elif bg_noise_type == "cafe_lounge":
                    # Warm cafe acoustics with lively mid-band murmur
                    lp_prev = 0.84 * lp_prev + 0.16 * w
                    lp2_prev = 0.75 * lp2_prev + 0.25 * lp_prev
                    lively = 0.7 + 0.3 * math.sin(2.0 * math.pi * 3.8 * t + math.sin(t * 1.9))
                    val = (lp2_prev * lively) * vol_scale * 1.15
                elif bg_noise_type == "soft_rain":
                    # Gentle rainfall patter
                    lp_prev = 0.78 * lp_prev + 0.22 * w
                    droplet = w * 1.4 if (idx % 980 < 12) else 0.0
                    val = (lp_prev * 0.75 + droplet * 0.35) * vol_scale
                else: # analog_warmth
                    # Classic PBX warm 50Hz/100Hz hum + gentle analog tape hiss
                    lp_prev = 0.90 * lp_prev + 0.10 * w
                    hum = 0.35 * math.sin(2.0 * math.pi * 50.0 * t) + 0.18 * math.sin(2.0 * math.pi * 100.0 * t)
                    val = (lp_prev * 0.55 + hum) * vol_scale * 0.9
                ival = int(max(-32000, min(32000, val)))
                raw_ambient[idx] = ival
            raw_bytes = raw_ambient.tobytes()
            for f_i in range(num_frames):
                ambient_frames_loop.append(raw_bytes[f_i * 320 : (f_i + 1) * 320])
        
        async def receive_from_asterisk_and_send_to_gemini():
            """Reads audio frames from Asterisk, buffers to 100ms (1600 bytes at 8kHz), resamples to 16kHz, streams to Gemini, and writes output back to Asterisk in sync with incoming frames (receiver-driven clock sync)."""
            try:
                from collections import deque as _vad_deque
                frame_count = 0
                user_is_speaking = False
                silence_frames = 0
                turn_peak_amp = 0.0
                turn_speech_frames = 0
                local_noise_floor = 75.0
                pre_roll_frames = _vad_deque(maxlen=10)  # 200ms pre-roll so opening syllables are never clipped
                utterance_pcm = bytearray()
                audio_buffer = bytearray()
                ratecv_up_state = [None]
                vad_target_frames = max(10, int(vad_silence_timeout_ms / 20))
                dtmf_digits_buf = []
                dtmf_flush_task = None

                async def _flush_dtmf_buffer():
                    await asyncio.sleep(1.5)
                    if dtmf_digits_buf and gemini_ws:
                        code_str = "".join(dtmf_digits_buf)
                        dtmf_digits_buf.clear()
                        print(f"[AudioSocket DTMF] Müşteri tuşlaması AI'a iletiliyor: {code_str}")
                        await write_db_transcript(call_id, "customer", f"[DTMF Tuşlama: {code_str}]")
                        await safe_ws_send({
                            "clientContent": {
                                "turns": [{"role": "user", "parts": [{"text": f"[MÜŞTERİ TELEFON TUŞLAMASI (DTMF): {code_str}]"}]}],
                                "turnComplete": True,
                            }
                        })

                while True:
                    # Read Audiosocket frame: 3 bytes header (type + length)
                    h = await reader.readexactly(3)
                    m_type = h[0]
                    p_len = int.from_bytes(h[1:3], byteorder='big')
                    
                    if m_type == 0x00: # Hangup
                        print("Asterisk kapatma (hangup) sinyali aldi.")
                        break
                        
                    payload = await reader.readexactly(p_len)

                    if m_type == 0x03 and dtmf_tools_enabled:  # Mid-Call DTMF Digit Frame
                        try:
                            digit_ch = payload.decode("ascii", errors="ignore").strip()[:1]
                            if digit_ch:
                                call_state["last_activity_ts"] = asyncio.get_event_loop().time()
                                if dtmf_flush_task and not dtmf_flush_task.done():
                                    dtmf_flush_task.cancel()
                                if digit_ch == "#":
                                    if dtmf_digits_buf and gemini_ws:
                                        code_str = "".join(dtmf_digits_buf)
                                        dtmf_digits_buf.clear()
                                        await write_db_transcript(call_id, "customer", f"[DTMF Tuşlama: {code_str}]")
                                        await safe_ws_send({
                                            "clientContent": {
                                                "turns": [{"role": "user", "parts": [{"text": f"[MÜŞTERİ TELEFON TUŞLAMASI (DTMF): {code_str}]"}]}],
                                                "turnComplete": True,
                                            }
                                        })
                                else:
                                    dtmf_digits_buf.append(digit_ch)
                                    dtmf_flush_task = asyncio.create_task(_flush_dtmf_buffer())
                        except Exception as e_dtmf_rx:
                            print(f"[AudioSocket DTMF Parse Warning]: {e_dtmf_rx}")
                        continue

                    if m_type == 0x10: # Audio data (8kHz slin)
                        frame_count += 1
                        if inbound_denoiser is not None:
                            payload = inbound_denoiser.process_frame(payload)
                        # C-speed amplitude calculation (prevents Python loop stalls at 50 FPS)
                        if _audioop is not None:
                            avg_amplitude = _audioop.rms(payload, 2) * 0.78
                        else:
                            import array
                            samples = array.array('h', payload)
                            avg_amplitude = sum(abs(s) for s in samples) / len(samples) if samples else 0
                        if avg_amplitude > call_state["max_avg_amplitude"]:
                            call_state["max_avg_amplitude"] = avg_amplitude
                            
                        # Buffer 8kHz audio until we have 100ms (5 frames of 320 bytes = 1600 bytes)
                        audio_buffer.extend(payload)
                        
                        if len(audio_buffer) >= 1600:
                            buf_bytes = bytes(audio_buffer)
                            audio_buffer.clear()
                            
                            if _audioop is not None:
                                buf_avg_amp = _audioop.rms(buf_bytes, 2) * 0.78
                            else:
                                import array
                                samples_16 = array.array('h', buf_bytes)
                                buf_avg_amp = sum(abs(s) for s in samples_16) / len(samples_16) if samples_16 else 0
                            call_state["last_buf_amp"] = buf_avg_amp
                            
                            # Dynamic echo floor during AI speech prevents GSM earpiece echo from falsely chopping AI sentences
                            is_speaking = call_state.get("model_is_speaking", False)
                            eff_barge_amp = max(barge_in_threshold_amp, 380) if is_speaking else barge_in_threshold_amp
                            eff_min_barge_chunks = max(min_barge_chunks, 3) if is_speaking else min_barge_chunks
                            if buf_avg_amp >= eff_barge_amp:
                                call_state["consecutive_voice_chunks"] = call_state.get("consecutive_voice_chunks", 0) + 1
                                call_state["last_activity_ts"] = asyncio.get_event_loop().time()
                            else:
                                call_state["consecutive_voice_chunks"] = 0
                            
                            # Evaluate Barge-in & Echo Suppression while AI is speaking.
                            # Keep full echo suppression until AI audio has completely finished draining
                            # so GSM earpiece echo never leaks back into Gemini's high-sensitivity VAD.
                            barge_in_blocked = (not barge_in_enabled) or (barge_in_protect_greeting and call_state.get("ai_turns_completed", 0) == 0)
                            if (
                                is_speaking
                                and (barge_in_blocked or buf_avg_amp < eff_barge_amp or call_state.get("consecutive_voice_chunks", 0) < eff_min_barge_chunks)
                            ):
                                pcm_16k = b'\x00' * 3200
                            else:
                                pcm_16k = resample_8k_to_16k(buf_bytes, state_holder=ratecv_up_state)
                            
                            b64_audio = base64.b64encode(pcm_16k).decode('utf-8')
                            if not call_state.get("tool_call_in_progress", False):
                                # Official Gemini Live API v1beta realtimeInput.audio payload (avoids deprecated mediaChunks 1007 errors)
                                audio_msg = {
                                    "realtimeInput": {
                                        "audio": {
                                            "mimeType": "audio/pcm;rate=16000",
                                            "data": b64_audio
                                        }
                                    }
                                }
                                await safe_ws_send(audio_msg)
                        
                        # Adaptif gürültü tabanlı yerel VAD + yedek STT için konuşma tamponu
                        _ai_now_sp = call_state.get("model_is_speaking", False)
                        if not _ai_now_sp:
                            if avg_amplitude < local_noise_floor * 1.45:
                                local_noise_floor = max(45.0, min(450.0, 0.92 * local_noise_floor + 0.08 * avg_amplitude))
                            else:
                                local_noise_floor = max(45.0, min(450.0, 0.996 * local_noise_floor + 0.004 * avg_amplitude))
                        vad_speech_thr = max(110.0, local_noise_floor * 2.3)

                        if _ai_now_sp:
                            # Do not accumulate AI-greeting echo/noise into customer utterance buffer
                            user_is_speaking = False
                            silence_frames = 0
                            turn_peak_amp = 0.0
                            turn_speech_frames = 0
                            utterance_pcm.clear()
                            pre_roll_frames.clear()
                        elif avg_amplitude > vad_speech_thr:
                            if not user_is_speaking:
                                turn_peak_amp = 0.0
                                turn_speech_frames = 0
                                utterance_pcm.clear()
                                for _prf in pre_roll_frames:
                                    utterance_pcm.extend(_prf)
                            user_is_speaking = True
                            turn_speech_frames += 1
                            if avg_amplitude > turn_peak_amp:
                                turn_peak_amp = avg_amplitude
                            if len(utterance_pcm) < 160000:  # cap at 10s (160KB)
                                utterance_pcm.extend(payload)
                            silence_frames = 0
                            call_state["last_activity_ts"] = asyncio.get_event_loop().time()
                        else:
                            if user_is_speaking:
                                if len(utterance_pcm) < 160000:
                                    utterance_pcm.extend(payload)
                                silence_frames += 1
                                if silence_frames >= vad_target_frames:
                                    _now_u_end = asyncio.get_event_loop().time()
                                    print(f"[DEBUG] Musteri konusmasini bitirdi ({vad_silence_timeout_ms}ms sessizlik, peak_amp={turn_peak_amp:.1f}, floor={local_noise_floor:.1f}, frames={turn_speech_frames}).")
                                    call_state["last_user_end_ts"] = _now_u_end
                                    if (
                                        not call_state.get("model_is_speaking", False)
                                        and not call_state.get("tool_call_in_progress", False)
                                        and turn_peak_amp >= max(220.0, local_noise_floor * 2.5)
                                        and turn_speech_frames >= 8
                                    ):
                                        call_state["last_utterance_pcm_8k"] = bytes(utterance_pcm)
                                        call_state["last_utterance_peak_amp"] = float(turn_peak_amp)
                                        call_state["last_utterance_ts"] = _now_u_end
                                        try:
                                            await safe_ws_send({"realtimeInput": {"audioStreamEnd": True}})
                                            print(f"[Gemini VAD Flush] audioStreamEnd gonderildi (peak_amp={turn_peak_amp:.1f}, frames={turn_speech_frames}).")
                                        except Exception as _flush_err:
                                            print(f"[Gemini VAD Flush Warning]: {_flush_err}")
                                        if not call_state.get("pending_user_response_ts"):
                                            call_state["pending_user_response_ts"] = _now_u_end
                                            call_state["pending_user_nudge_sent"] = False
                                    user_is_speaking = False
                                    silence_frames = 0
                                    turn_peak_amp = 0.0
                                    turn_speech_frames = 0
                                    utterance_pcm.clear()
                            else:
                                pre_roll_frames.append(payload)
                                    
            except asyncio.IncompleteReadError:
                print("Asterisk soket baglantisi koptu (IncompleteRead).")
            except Exception as e:
                print(f"Asterisk okuma / Gemini gonderim hatasi: {e}")

        async def write_to_asterisk_loop():
            silence_frame = b'\x00' * 320
            header_out = b'\x10' + (320).to_bytes(2, byteorder='big')
            
            loop = asyncio.get_event_loop()
            next_time = loop.time()
            ambient_idx = 0
            # Adaptive Jitter Pre-Buffer: lean 4-frame (80ms) start and quick 2-frame (40ms) mid-sentence recovery with soft fade ramps
            playing_burst = False
            underrun_count = 0
            was_voice_frame = False
            ai_tail_quiet_frames = 0
            fade_ramp = _np.linspace(0.0, 1.0, 40, dtype=_np.float32) if _np is not None else None
            
            try:
                while True:
                    now_check = loop.time()
                    # Watchdog: prevent model_is_speaking from EVER deadlocking True if Gemini omits turnComplete after an ignored interrupt
                    if (
                        call_state.get("model_is_speaking", False)
                        and not call_state.get("turn_complete_received", False)
                        and asterisk_write_queue.empty()
                    ):
                        _last_ai_ts = max(
                            float(call_state.get("last_ai_audio_ts", 0.0) or 0.0),
                            float(call_state.get("last_model_turn_ts", 0.0) or 0.0),
                        )
                        if _last_ai_ts > 0.0 and (now_check - _last_ai_ts) >= 3.5:
                            call_state["model_is_speaking"] = False
                            call_state["turn_complete_received"] = True
                            call_state["tool_call_in_progress"] = False
                            call_state["last_activity_ts"] = now_check
                            print("[Watchdog] model_is_speaking kilidi 3.5sn ses akisi olmadigi icin otomatik acildi.")

                    # Hybrid Backup STT Watchdog: if customer spoke clearly and Gemini Live stays silent >= 2.2s
                    # (server-side VAD freeze), transcribe captured 8kHz PCM via standard Gemini 2.5 Flash STT (~350ms)
                    # and inject as clientContent(turnComplete=True) so the call recovers immediately with zero repeat needed!
                    _pend_u_ts = call_state.get("pending_user_response_ts")
                    if (
                        _pend_u_ts
                        and not call_state.get("model_is_speaking", False)
                        and not call_state.get("tool_call_in_progress", False)
                        and not call_state.get("should_hangup", False)
                        and (now_check - _pend_u_ts) >= 2.2
                    ):
                        call_state["pending_user_response_ts"] = None
                        if not call_state.get("pending_user_nudge_sent"):
                            call_state["pending_user_nudge_sent"] = True
                            _pcm_snap = call_state.get("last_utterance_pcm_8k")
                            _peak_snap = float(call_state.get("last_utterance_peak_amp") or 0.0)
                            _snap_ts = float(call_state.get("last_utterance_ts") or _pend_u_ts)
                            call_state["last_utterance_pcm_8k"] = None

                            async def _recover_stalled_user_turn(pcm_bytes_in, peak_in, utt_ts_in):
                                try:
                                    dir_names = []
                                    for _du in (call_dir_users or [])[:45]:
                                        _fn = str((_du or {}).get("full_name") or "").strip()
                                        if _fn and _fn not in dir_names:
                                            dir_names.append(_fn)
                                    dir_hint_str = ", ".join(dir_names)

                                    stt_text = ""
                                    if pcm_bytes_in and active_gemini_key:
                                        print(f"[Gemini Backup STT] Canlı VAD 2.2sn sessiz kaldı (peak={peak_in:.1f}); yedek STT başlatılıyor...")
                                        stt_text = await _transcribe_utterance_backup_stt(
                                            pcm_bytes_in,
                                            active_gemini_key,
                                            directory_hint=dir_hint_str,
                                        )

                                    # Abort cleanly if Gemini Live already woke up and started responding while backup STT ran
                                    if (
                                        call_state.get("model_is_speaking", False)
                                        or call_state.get("should_hangup", False)
                                        or float(call_state.get("last_input_stt_ts") or 0.0) >= utt_ts_in
                                    ):
                                        return

                                    if stt_text:
                                        print(f"[Gemini Backup STT Recovery] Yedek STT çözdü -> '{stt_text}' (canlı oturuma enjekte ediliyor)")
                                        call_state["last_user_phrase"] = stt_text
                                        call_state["all_user_phrases"] = (
                                            str(call_state.get("all_user_phrases") or "") + " " + stt_text
                                        ).strip()[-1200:]
                                        call_state["last_activity_ts"] = asyncio.get_event_loop().time()
                                        asyncio.create_task(write_db_transcript(call_id, "customer", stt_text))
                                        await safe_ws_send({
                                            "clientContent": {
                                                "turns": [{
                                                    "role": "user",
                                                    "parts": [{"text": stt_text}],
                                                }],
                                                "turnComplete": True,
                                            }
                                        })
                                    elif peak_in >= 450.0:
                                        print(f"[Gemini Turn Watchdog] Yedek STT boş döndü (peak={peak_in:.1f}); nazik tekrar isteme tetikleniyor...")
                                        await safe_ws_send({
                                            "clientContent": {
                                                "turns": [{
                                                    "role": "user",
                                                    "parts": [{
                                                        "text": "[SİSTEM NOTU: Müşteri az önce konuştu ancak arka plan gürültüsü nedeniyle tam anlaşılamadı. Lütfen kısa ve nazik bir cümleyle 'Özür dilerim, sesinizi tam anlayamadım, tekrar edebilir misiniz?' diye sor.]"
                                                    }],
                                                }],
                                                "turnComplete": True,
                                            }
                                        })
                                except Exception as _rec_err:
                                    print(f"[Gemini Backup STT Recovery Error]: {_rec_err}")

                            asyncio.create_task(_recover_stalled_user_turn(_pcm_snap, _peak_snap, _snap_ts))

                    # Check Max Call Duration Guardrail
                    if max_call_duration_sec > 0 and (now_check - call_state["call_start_ts"]) >= max_call_duration_sec and not call_state["should_hangup"]:
                        print(f"[Guardrail] Maksimum çağrı süresi ({max_call_duration_sec} sn) doldu. Çağrı sonlandırılıyor.")
                        call_state["should_hangup"] = True
                        
                    # Check Silence Reminder ("Orada mısınız?")
                    if silence_reminder_enabled and not call_state.get("model_is_speaking", False) and not call_state.get("should_hangup", False):
                        idle_sec = now_check - call_state.get("last_activity_ts", now_check)
                        if idle_sec >= max(4, silence_timeout_sec):
                            call_state["last_activity_ts"] = now_check
                            if call_state["silence_retries_used"] < max_silence_retries:
                                call_state["silence_retries_used"] += 1
                                print(f"[Silence Reminder] Müşteri {silence_timeout_sec} sn sessiz kaldı ({call_state['silence_retries_used']}/{max_silence_retries}). Hatırlatma tetikleniyor...")
                                reminder_msg = {
                                    "clientContent": {
                                        "turns": [{"role": "user", "parts": [{"text": "[SİSTEM NOTU: Müşteriden uzun süredir ses gelmiyor. Lütfen nazikçe 'Alo, beni duyabiliyor musunuz? Size nasıl yardımcı olabilirim?' diyerek hatta olup olmadığını sor.]"}]}],
                                        "turnComplete": True
                                    }
                                }
                                asyncio.create_task(safe_ws_send(reminder_msg))
                            else:
                                print("[Silence Reminder] Maksimum sessizlik tekrar sayısı aşıldı, çağrı kapatılıyor.")
                                call_state["should_hangup"] = True

                    is_voice_frame = False
                    q_sz = asterisk_write_queue.qsize()
                    # Smooth 6-frame (120ms) start pre-buffer and 4-frame (80ms) mid-sentence recovery to prevent WAN stuttering
                    prebuf_target = 4 if (underrun_count > 0 and call_state.get("model_is_speaking", False)) else 6
                    if not playing_burst:
                        if q_sz >= prebuf_target or (
                            q_sz > 0
                            and (
                                not call_state.get("model_is_speaking", False)
                                or call_state.get("turn_complete_received", False)
                            )
                        ):
                            playing_burst = True
                    if playing_burst:
                        try:
                            audio_out = asterisk_write_queue.get_nowait()
                            if len(audio_out) < 320:
                                audio_out = audio_out + b'\x00' * (320 - len(audio_out))
                            elif len(audio_out) > 320:
                                audio_out = audio_out[:320]
                            asterisk_write_queue.task_done()
                            is_voice_frame = True
                            call_state["last_activity_ts"] = now_check
                            # Early unlock on genuine trailing silence after turnComplete so caller's opening syllable is never clipped while echo has already decayed
                            if call_state.get("model_is_speaking", False) and call_state.get("turn_complete_received", False):
                                _out_rms = _audioop.rms(audio_out, 2) if _audioop is not None else 999
                                if _out_rms < 90:
                                    ai_tail_quiet_frames += 1
                                    if ai_tail_quiet_frames >= 5 and asterisk_write_queue.qsize() <= 20:
                                        call_state["model_is_speaking"] = False
                                        call_state["last_activity_ts"] = now_check
                                        ai_tail_quiet_frames = 0
                                        print("[DEBUG] AI konusmasi son sessizlige ulasti, mikrofon kilidi erken acildi.")
                                else:
                                    ai_tail_quiet_frames = 0
                            else:
                                ai_tail_quiet_frames = 0
                            # Smooth 5ms fade-in when transitioning from silence into voice (zero click/pop)
                            if not was_voice_frame and fade_ramp is not None:
                                _va = _np.frombuffer(audio_out, dtype="<i2").astype(_np.float32).copy()
                                _va[:40] *= fade_ramp
                                audio_out = _np.clip(_np.rint(_va), -29500.0, 29500.0).astype("<i2").tobytes()
                        except asyncio.QueueEmpty:
                            playing_burst = False
                            if call_state.get("model_is_speaking", False):
                                underrun_count = min(5, underrun_count + 1)
                            else:
                                underrun_count = 0
                            audio_out = silence_frame
                    else:
                        if q_sz == 0 and call_state["should_hangup"] and not call_state["model_is_speaking"]:
                            print("Görüşme sonlandırma aracı çağrıldı ve ses kuyruğu boşaldı. Çağrı sonlandırılıyor...")
                            if call_id:
                                from backend.services.ami_manager import hangup_call as ami_hangup_call
                                asyncio.create_task(ami_hangup_call(call_id))
                            break
                        audio_out = silence_frame
                    was_voice_frame = is_voice_frame
                    
                    # Mix Ambient Background Noise if enabled for this agent (C-speed audioop.add)
                    if bg_noise_enabled and ambient_frames_loop:
                        should_mix = (
                            bg_noise_mode == "always"
                            or (bg_noise_mode == "while_speaking" and is_voice_frame)
                            or (bg_noise_mode == "while_thinking" and not is_voice_frame)
                        )
                        if should_mix:
                            amb_frame = ambient_frames_loop[ambient_idx % len(ambient_frames_loop)]
                            ambient_idx += 1
                            if is_voice_frame:
                                if _audioop is not None and len(amb_frame) == len(audio_out):
                                    # Gentle headroom trim before ambient mix so combined peaks can never clip int16/G.711
                                    audio_out = _audioop.add(_audioop.mul(audio_out, 2, 0.94), amb_frame, 2)
                                else:
                                    import array
                                    v_arr = array.array('h', audio_out)
                                    a_arr = array.array('h', amb_frame)
                                    for s_i in range(len(v_arr)):
                                        mixed = int(v_arr[s_i] * 0.94) + a_arr[s_i]
                                        if mixed > 29500:
                                            mixed = 29500
                                        elif mixed < -29500:
                                            mixed = -29500
                                        v_arr[s_i] = mixed
                                    audio_out = v_arr.tobytes()
                            else:
                                audio_out = amb_frame
                    
                    writer.write(header_out + audio_out)
                    await writer.drain()
                    
                    # Absolute time pacing for exactly 50 FPS (20ms frames)
                    next_time += 0.02
                    now = loop.time()
                    delay = next_time - now
                    if delay > 0:
                        await asyncio.sleep(delay)
                    elif delay < -0.08:
                        # Reset clock anchor if event loop paused >80ms to avoid burst catch-up distortion
                        next_time = now
            except asyncio.CancelledError:
                pass
            except Exception as e:
                print(f"Asterisk yazma hatasi: {e}")



        async def receive_from_gemini_and_send_to_asterisk():
            """Reads response from Gemini, handles interruption/barge-in, resamples to 8kHz, and writes to Asterisk."""
            nonlocal call_handed_off
            current_user_text = ""
            current_ai_text = ""
            current_ai_model_text = ""
            
            try:
                settings_data = load_settings()
                auto_detect_lang = settings_data.get("pbx", {}).get("auto_language_detection", False)
            except Exception:
                auto_detect_lang = False
                
            audio_buffer = bytearray()
            leftover_24k = bytearray()
            ratecv_down_state = [None]
            
            try:
                async for raw_response in gemini_ws:
                    resp = json.loads(raw_response)

                    if "goAway" in resp:
                        print(f"[Gemini Live Warning] goAway sinyali alindi: {resp.get('goAway')}")

                    # Update model speaking state & capture E2E turn latency
                    if "serverContent" in resp:
                        if "modelTurn" in resp["serverContent"]:
                            _now_mt = asyncio.get_event_loop().time()
                            call_state["pending_user_response_ts"] = None
                            call_state["pending_user_nudge_sent"] = False
                            if not call_state.get("model_is_speaking") and call_state.get("last_user_end_ts"):
                                _lat_ms = (_now_mt - call_state["last_user_end_ts"]) * 1000.0
                                if 30.0 <= _lat_ms <= 20000.0:
                                    call_state["turn_latencies_ms"].append(round(_lat_ms, 1))
                                call_state["last_user_end_ts"] = None
                            call_state["model_is_speaking"] = True
                            call_state["last_model_turn_ts"] = _now_mt
                            call_state["turn_complete_received"] = False
                            call_state["tool_call_in_progress"] = False
                        if resp["serverContent"].get("turnComplete"):
                            call_state["turn_complete_received"] = True
                            call_state["tool_call_in_progress"] = False
                            call_state["ai_turns_completed"] = call_state.get("ai_turns_completed", 0) + 1
                            print("[DEBUG] turnComplete sinyali alindi. Ses kuyrugu bosalana kadar kilit tutuluyor...")
                            async def release_lock_after_drain(state, q):
                                try:
                                    await asyncio.wait_for(q.join(), timeout=15.0)
                                except asyncio.TimeoutError:
                                    pass
                                await asyncio.sleep(0.08)
                                if q.empty() and state.get("model_is_speaking", False):
                                    state["model_is_speaking"] = False
                                    state["last_activity_ts"] = asyncio.get_event_loop().time()
                                    print("[DEBUG] AI konusmasi Asterisk uzerinde tamamen bitti, kilit acildi.")
                            asyncio.create_task(release_lock_after_drain(call_state, asterisk_write_queue))

                    # 1. Capture User Speech Transcription (inputTranscription)
                    if "serverContent" in resp and "inputTranscription" in resp["serverContent"]:
                        user_text = resp["serverContent"]["inputTranscription"].get("text", "")
                        if user_text:
                            current_user_text += user_text
                            call_state["last_input_stt_ts"] = asyncio.get_event_loop().time()
                            call_state["pending_user_response_ts"] = None
                            call_state["pending_user_nudge_sent"] = False
                            print(f"[STT USER CHUNK]: {user_text}")

                    # 2. Capture AI Speech Transcription (outputTranscription)
                    if "serverContent" in resp and "outputTranscription" in resp["serverContent"]:
                        ai_text = resp["serverContent"]["outputTranscription"].get("text", "")
                        if ai_text:
                            current_ai_text += ai_text
                            print(f"[STT AI CHUNK]: {ai_text}")
                            
                            # Sentence-level real-time ElevenLabs streaming for sub-second latency
                            if is_elevenlabs_tts and elevenlabs_api_key and not call_state.get("el_tts_disabled"):
                                match = re.search(r'([^.!?;\n]+[.!?;\n])', current_ai_text)
                                if match:
                                    sentence = match.group(1).strip()
                                    current_ai_text = current_ai_text[match.end():]
                                    if sentence:
                                        _el_prev = call_state.get("el_tts_last_done")
                                        _el_done = asyncio.Event()
                                        call_state["el_tts_last_done"] = _el_done
                                        _el_gen = call_state.get("el_tts_gen", 0)
                                        asyncio.create_task(stream_elevenlabs_tts_to_asterisk(sentence, elevenlabs_voice_id, elevenlabs_stability, elevenlabs_similarity, elevenlabs_style, elevenlabs_api_key, asterisk_write_queue, on_fatal_error=lambda _sc: (call_state.__setitem__("el_tts_disabled", True), print(f"[ElevenLabs TTS Failover] HTTP {_sc} nedeniyle bu çağrıda Gemini doğal sesine geçildi.")), model_id=elevenlabs_model, prev_done=_el_prev, my_done=_el_done, is_cancelled=lambda _g=_el_gen: call_state.get("el_tts_gen", 0) != _g, call_state=call_state))

                    # 3. Write User Transcript to DB when AI starts speaking or tool is called (non-blocking so audio stream NEVER stalls!)
                    if ("serverContent" in resp and "modelTurn" in resp["serverContent"]) or ("toolCall" in resp):
                        if current_user_text.strip():
                            user_phrase = current_user_text.strip()
                            call_state["last_user_phrase"] = user_phrase
                            call_state["all_user_phrases"] = (str(call_state.get("all_user_phrases") or "") + " " + user_phrase).strip()[-1200:]
                            asyncio.create_task(write_db_transcript(call_id, "customer", user_phrase))
                            # NOTE: Do NOT inject unclosed clientContent(turnComplete=False) mid-turn for Live RAG —
                            # Gemini 2.5 Flash Native Audio VAD stalls waiting for turnComplete=True after ~60-90s.
                            # Large-KB lookups run cleanly via [ACTION: TOOL_CALL name="bilgi_bankasi_ara" query="..."] with turnComplete=True.
                            
                            # Check for block words (swearing, insult detection) using preloaded in-memory cache (zero DB latency)
                            if abuse_shield_enabled and block_words_cached:
                                user_phrase_lower = user_phrase.lower()
                                matched_word = None
                                for w in block_words_cached:
                                    if w in user_phrase_lower:
                                        matched_word = w
                                        break
                                        
                                if matched_word:
                                    print(f"[Abuse Shield] Block word '{matched_word}' matched in user phrase: '{user_phrase}'")
                                    asyncio.create_task(auto_blacklist_call(call_id, f"Yasaklı Kelime Tespiti: '{matched_word}'"))
                                    call_state["should_hangup"] = True
                            
                            if auto_detect_lang and not call_state.get("language_detected", False):
                                call_state["language_detected"] = True
                                if detect_is_english(user_phrase):
                                    print(f"[Language Detector] English speech detected: '{user_phrase}'. Injecting switch prompt to Gemini...")
                                    switch_msg = {
                                        "clientContent": {
                                            "turns": [
                                                {
                                                    "role": "user",
                                                    "parts": [
                                                        {
                                                            "text": "[SYSTEM NOTE: User is speaking English. Please switch completely to English from now on, translate your persona/prompt guidelines to English, reply in English and speak in English. Do not use Turkish anymore.]"
                                                        }
                                                    ]
                                                }
                                            ],
                                            "turnComplete": True
                                        }
                                    }
                                    await safe_ws_send(switch_msg)
                                else:
                                    print(f"[Language Detector] Turkish/Other speech matched: '{user_phrase}'")
                                    
                            current_user_text = ""
                            
                    # Check for Interruption/Barge-in (Musteri lafa girdi)
                    if "serverContent" in resp and resp["serverContent"].get("interrupted"):
                        last_amp = call_state.get("last_buf_amp", 0)
                        barge_in_blocked = (not barge_in_enabled) or (barge_in_protect_greeting and call_state.get("ai_turns_completed", 0) == 0)
                        eff_int_amp = max(barge_in_threshold_amp, 260)
                        cur_words = len([w for w in current_user_text.split() if w.strip()])

                        async def _release_after_ignored_interrupt(state, q):
                            try:
                                await asyncio.wait_for(q.join(), timeout=8.0)
                            except asyncio.TimeoutError:
                                pass
                            await asyncio.sleep(0.15)
                            if q.empty():
                                state["model_is_speaking"] = False
                                state["turn_complete_received"] = True
                                state["last_activity_ts"] = asyncio.get_event_loop().time()

                        if barge_in_min_words > 1 and cur_words > 0 and cur_words < barge_in_min_words:
                            print(f"[Smart Barge-In Guard] Ignored short backchannel ({cur_words} < {barge_in_min_words} words): '{current_user_text.strip()}'")
                            call_state["turn_complete_received"] = True
                            asyncio.create_task(_release_after_ignored_interrupt(call_state, asterisk_write_queue))
                            continue
                        if barge_in_blocked or last_amp < eff_int_amp or call_state.get("consecutive_voice_chunks", 0) < min_barge_chunks:
                            print(f"[Barge-in Guard] Ignored echo/false interruption (blocked={barge_in_blocked}, amp={last_amp:.1f}, threshold={eff_int_amp}).")
                            # CRITICAL: Gemini does NOT send turnComplete after interrupted=True — always unlock once queued audio finishes!
                            call_state["turn_complete_received"] = True
                            asyncio.create_task(_release_after_ignored_interrupt(call_state, asterisk_write_queue))
                            continue
                        print(f"Musteri lafa girdi (Barge-in/Interruption algilandi, amp: {last_amp:.1f}). Ses durduruluyor!")
                        call_state["model_is_speaking"] = False
                        call_state["turn_complete_received"] = True
                        call_state["el_tts_gen"] = call_state.get("el_tts_gen", 0) + 1
                        # Clear write queue and residual buffers to stop playback instantly
                        while not asterisk_write_queue.empty():
                            try:
                                asterisk_write_queue.get_nowait()
                                asterisk_write_queue.task_done()
                            except (asyncio.QueueEmpty, ValueError):
                                break
                        audio_buffer.clear()
                        leftover_24k.clear()
                        ratecv_down_state[0] = None
                        # Save partial AI transcript with interrupted note (non-blocking)
                        if current_ai_text.strip():
                            asyncio.create_task(write_db_transcript(call_id, "ai", current_ai_text.strip() + " [Sözü Kesildi]"))
                            current_ai_text = ""
                        current_ai_model_text = ""
                        continue

                    # Capture silent model text parts (Gemini Live often emits [ACTION: ...] in modelTurn.parts[].text rather than outputTranscription)
                    if "serverContent" in resp and "modelTurn" in resp["serverContent"]:
                        _mt_parts = resp["serverContent"]["modelTurn"].get("parts", [])
                        for _mp in _mt_parts:
                            if isinstance(_mp, dict) and _mp.get("text"):
                                _mtxt = str(_mp.get("text") or "")
                                current_ai_model_text += _mtxt
                                if "[ACTION:" in _mtxt.upper() or "[TOOL:" in _mtxt.upper():
                                    print(f"[MODEL ACTION TEXT]: {_mtxt.strip()}")

                    # Check for model audio turn (modelTurn) to stream audio bytes to Asterisk
                    if (not is_elevenlabs_tts or call_state.get("el_tts_disabled")) and "serverContent" in resp and "modelTurn" in resp["serverContent"]:
                        parts = resp["serverContent"]["modelTurn"].get("parts", [])
                        for part in parts:
                            # Handle AI Audio
                            if "inlineData" in part:
                                mime = part["inlineData"].get("mimeType", "")
                                if "audio/pcm" in mime:
                                    b64_data = part["inlineData"]["data"]
                                    raw_pcm = base64.b64decode(b64_data)
                                    
                                    in_rate = 24000
                                    if "rate=" in mime:
                                        try:
                                            in_rate = int(mime.split("rate=")[1].split(";")[0].strip())
                                        except Exception:
                                            in_rate = 24000
                                            
                                    # Anti-aliased FIR downsampler (24kHz/16kHz -> 8kHz PCM) with telephony headroom limiting
                                    call_state["last_ai_audio_ts"] = asyncio.get_event_loop().time()
                                    raw_pcm_8k = resample_pcm_to_8k(raw_pcm, in_rate=in_rate, leftover=leftover_24k, state_holder=ratecv_down_state)
                                    
                                    audio_buffer.extend(raw_pcm_8k)
                                    
                                    # Extract exact 320 byte chunks
                                    while len(audio_buffer) >= 320:
                                        chunk = bytes(audio_buffer[:320])
                                        await asterisk_write_queue.put(chunk)
                                        del audio_buffer[:320]

                    # Save full AI response when turn is completed & trigger remaining ElevenLabs TTS if active
                    if "serverContent" in resp and resp["serverContent"].get("turnComplete"):
                        pending_ivr_handoff_wf = ""
                        pending_ai_handoff_id = ""
                        pending_ai_handoff_name = ""
                        pending_concierge_bridge = False
                        if current_ai_text.strip() or current_ai_model_text.strip():
                            clean_ai_text = current_ai_text.strip()
                            action_scan_text = f"{clean_ai_text}\n{current_ai_model_text.strip()}".strip()
                            clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER_IVR:[^\]]+\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                            # AI Concierge Action Handler (Command Mode & Outbound Screening Mode)
                            if concierge_cmd_ctx is not None:
                                _ac_dial_m = re.search(r"\[ACTION:\s*CONCIERGE_DIAL([^\]]*)\]", action_scan_text, re.IGNORECASE)
                                if _ac_dial_m and not call_state.get("concierge_dialed"):
                                    _ac_attrs = _ac_dial_m.group(1) or ""
                                    _num_m = re.search(r'number=(?:"([^"]+)"|\'([^\']+)\'|([^\s\]]+))', _ac_attrs, re.IGNORECASE)
                                    _nam_m = re.search(r'name=(?:"([^"]+)"|\'([^\']+)\')', _ac_attrs, re.IGNORECASE)
                                    _d_num = ((_num_m.group(1) or _num_m.group(2) or _num_m.group(3)) if _num_m else "").strip()
                                    _d_nam = ((_nam_m.group(1) or _nam_m.group(2)) if _nam_m else _d_num).strip()
                                    if _d_num:
                                        call_state["concierge_dialed"] = True
                                        call_state["should_hangup"] = True
                                        print(f"[AI Concierge COMMAND -> DIAL] Exec={concierge_cmd_ctx.get('exec_ext')} -> {_d_nam} ({_d_num})")
                                        from backend.services.ai_concierge_service import launch_concierge_outbound_call
                                        asyncio.create_task(launch_concierge_outbound_call(concierge_cmd_ctx, _d_num, _d_nam))
                                clean_ai_text = re.sub(r"\[ACTION:\s*CONCIERGE_DIAL[^\]]*\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                            elif concierge_out_ctx is not None:
                                if "[ACTION: CONCIERGE_BRIDGE]" in action_scan_text.upper() and not call_state.get("concierge_outcome"):
                                    call_state["concierge_outcome"] = "bridged"
                                    call_handed_off = True
                                    call_state["handed_off"] = True
                                    pending_concierge_bridge = True
                                    print(f"[AI Concierge OUTBOUND -> BRIDGE] Call {call_id} queued for ConfBridge handoff to Exec {concierge_out_ctx.get('exec_ext')}")
                                clean_ai_text = re.sub(r"\[ACTION:\s*CONCIERGE_BRIDGE\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                                _ac_unav_m = re.search(r"\[ACTION:\s*CONCIERGE_UNAVAILABLE([^\]]*)\]", action_scan_text, re.IGNORECASE)
                                if _ac_unav_m and not call_state.get("concierge_outcome"):
                                    _u_attrs = _ac_unav_m.group(1) or ""
                                    _nt_m = re.search(r'note=(?:"([^"]*)"|\'([^\']*)\')', _u_attrs, re.IGNORECASE)
                                    _ac_note = ((_nt_m.group(1) or _nt_m.group(2)) if _nt_m else "").strip()
                                    call_state["concierge_outcome"] = "unavailable"
                                    call_state["concierge_note"] = _ac_note
                                    call_state["should_hangup"] = True
                                    print(f"[AI Concierge OUTBOUND -> UNAVAILABLE] Call {call_id}, Note='{_ac_note}'")
                                    from backend.services.ai_concierge_service import notify_executive_concierge_result
                                    asyncio.create_task(notify_executive_concierge_result(concierge_out_ctx, call_id, "unavailable", _ac_note))
                                clean_ai_text = re.sub(r"\[ACTION:\s*CONCIERGE_UNAVAILABLE[^\]]*\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                                if "[ACTION: CONCIERGE_VOICEMAIL]" in action_scan_text.upper() and not call_state.get("concierge_outcome"):
                                    call_state["concierge_outcome"] = "voicemail"
                                    call_state["should_hangup"] = True
                                    print(f"[AI Concierge OUTBOUND -> VOICEMAIL] Call {call_id}")
                                    from backend.services.ai_concierge_service import notify_executive_concierge_result
                                    asyncio.create_task(notify_executive_concierge_result(concierge_out_ctx, call_id, "voicemail", "Telesekreter veya ulaşılamıyor anonsu algılandı."))
                                clean_ai_text = re.sub(r"\[ACTION:\s*CONCIERGE_VOICEMAIL\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                            # Helper: find default transfer node & directory_lookup node from visual scenario
                            _scenario_transfer_node = None
                            _scenario_dir_node = None
                            if isinstance(ai_agent, dict):
                                _sf_chk = ai_agent.get("scenario_flow") or {}
                                for _snd in (_sf_chk.get("nodes") or []):
                                    if not isinstance(_snd, dict):
                                        continue
                                    _sd = _snd.get("data") or {}
                                    if _snd.get("type") == "transfer" and not _scenario_transfer_node:
                                        if str(_sd.get("target") or "").strip():
                                            _scenario_transfer_node = _sd
                                    elif _snd.get("type") == "directory_lookup" and not _scenario_dir_node:
                                        _scenario_dir_node = _sd

                            _allow_dir_tr = (
                                False
                                if (concierge_cmd_ctx is not None or concierge_out_ctx is not None or personal_ai_ctx is not None)
                                else (True if not isinstance(ai_agent, dict) else bool(ai_agent.get("allow_directory_transfer", True)))
                            )
                            _last_u_txt = str(call_state.get("last_user_phrase") or "")
                            _dir_decision = _evaluate_directory_lookup_turn(
                                clean_ai_text=clean_ai_text,
                                action_scan_text=action_scan_text,
                                last_user_phrase=_last_u_txt,
                                scenario_dir_node=_scenario_dir_node,
                                allow_dir_tr=_allow_dir_tr,
                                tenant_id=call_eff_tid,
                                current_not_found_count=int(call_state.get("dir_not_found_count") or 0),
                                has_fixed_transfer_node=bool(_scenario_transfer_node),
                                current_agent_id=str((ai_agent or {}).get("id") or ""),
                                ai_handoff_depth=ai_handoff_depth,
                            )
                            call_state["dir_not_found_count"] = _dir_decision["not_found_count"]
                            if _dir_decision.get("reason"):
                                print(
                                    f"[Directory Lookup Engine] Call {call_id}: action={_dir_decision['action']}, "
                                    f"target={_dir_decision['target'] or '-'}, retries={_dir_decision['not_found_count']}, "
                                    f"reason={_dir_decision['reason']}"
                                )

                            _u_all_turn = f"{call_state.get('all_user_phrases', '')} {_last_u_txt} {current_user_text}".strip()
                            _ai_all_turn = f"{call_state.get('all_ai_phrases', '')} {clean_ai_text}".strip()
                            _unresolved_dups_turn = (
                                _find_unresolved_duplicate_directory_matches(_ai_all_turn, _u_all_turn, call_eff_tid, extra_users=call_dir_users)
                                if _allow_dir_tr
                                else []
                            )

                            if ("[ACTION: HANGUP]" in action_scan_text.upper() or _dir_decision["action"] == "hangup") and not _dir_decision["suppress_hangup"]:
                                # Guard: NEVER hang up while a duplicate directory name (e.g. 2x Anıl Acar) is still unresolved!
                                _u_norm_h = _normalize_tr_directory_text(_last_u_txt or current_user_text)
                                _user_wants_exit = any(w in _u_norm_h for w in ("vazgectim", "gerek yok", "kapat", "iyi gunler", "iyi aksamlar", "iyi geceler", "hosca kal"))
                                _unresolved_dups = (
                                    _unresolved_dups_turn
                                    if (not _user_wants_exit and int(call_state.get("dup_hangup_guards", 0)) < 2)
                                    else []
                                )
                                if _unresolved_dups:
                                    call_state["dup_hangup_guards"] = int(call_state.get("dup_hangup_guards", 0)) + 1
                                    _dup_opts = ", ".join(
                                        f"{d['full_name']} (Dahili {d['ext']}" + (f", {d['department']}" if d.get("department") else (f", {d['location']}" if d.get("location") else "")) + ")"
                                        for d in _unresolved_dups[:4]
                                    )
                                    _dup_depts_set = {str(d.get("department") or "").strip().lower() for d in _unresolved_dups if str(d.get("department") or "").strip()}
                                    _same_dept_hint = (
                                        " Bu kişiler AYNI departmanda olduğu için departman sorma, doğrudan dahili numaralarını sor."
                                        if len(_dup_depts_set) <= 1
                                        else " Departman veya dahili farkını sor."
                                    )
                                    print(f"[Directory Disambiguation Guard] Suppressed premature [ACTION: HANGUP] — unresolved duplicates: {_dup_opts}")
                                    clean_ai_text = re.sub(r"\[ACTION:\s*HANGUP\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                    asyncio.create_task(safe_ws_send({
                                        "clientContent": {
                                            "turns": [{
                                                "role": "user",
                                                "parts": [{
                                                    "text": f"[SİSTEM NOTU: Müşteri henüz aynı isimdeki şu kişilerden hangisini seçtiğini belirtmedi: {_dup_opts}.{_same_dept_hint} Lütfen çağrıyı kapatmadan müşteriden net seçimini iste ve yanıtını bekle. Bu turda '[ACTION: HANGUP]' yazma.]"
                                                }]
                                            }],
                                            "turnComplete": True,
                                        }
                                    }))
                                else:
                                    print(f"[Action Marker] Call hangup requested (dir_reason={_dir_decision.get('reason') or 'tag'})")
                                    call_state["should_hangup"] = True
                                    clean_ai_text = re.sub(r"\[ACTION:\s*HANGUP\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                            elif "[ACTION: HANGUP]" in action_scan_text.upper() and _dir_decision["suppress_hangup"]:
                                print(f"[Directory Lookup Guard] Suppressed premature [ACTION: HANGUP] ({_dir_decision['reason']})")
                                clean_ai_text = re.sub(r"\[ACTION:\s*HANGUP\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                            dtmf_out_match = re.search(r"\[ACTION:\s*DTMF:([0-9*#A-Da-d]+)\]", action_scan_text, re.IGNORECASE)
                            if dtmf_out_match and dtmf_tools_enabled:
                                dtmf_digits_send = dtmf_out_match.group(1).strip()
                                clean_ai_text = re.sub(r"\[ACTION:\s*DTMF:[0-9*#A-Da-d]+\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                async def _send_ai_dtmf(_cid: str, _digs: str):
                                    try:
                                        from backend.services.ami_manager import get_ami_manager, active_channels, call_id_to_asterisk_id
                                        _ami_d = await get_ami_manager()
                                        _ast_i = call_id_to_asterisk_id.get(_cid, _cid)
                                        _ch = active_channels.get(_ast_i)
                                        if _ami_d and _ch:
                                            for _dc in _digs:
                                                await _ami_d.send_action({"Action": "PlayDTMF", "Channel": _ch, "Digit": _dc, "Duration": "120"})
                                                await asyncio.sleep(0.18)
                                    except Exception as _ed:
                                        print(f"[AI DTMF Send Warning]: {_ed}")
                                asyncio.create_task(_send_ai_dtmf(call_id, dtmf_digits_send))

                            clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER_AI:[^\]]+\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                            clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER_IVR:[^\]]+\]", "", clean_ai_text, flags=re.IGNORECASE).strip()

                            if _dir_decision["action"] == "ai_agent" and _dir_decision["target"] and not call_handed_off:
                                pending_ai_handoff_id = _dir_decision["target"]
                                pending_ai_handoff_name = _dir_decision.get("matched_name") or pending_ai_handoff_id
                                call_handed_off = True
                                call_state["handed_off"] = True
                                print(
                                    f"[Directory Lookup -> AI Handoff] Call {call_id} queued in-band warm handoff to AI Agent "
                                    f"'{pending_ai_handoff_name}' (id={pending_ai_handoff_id}, depth={ai_handoff_depth + 1})"
                                )

                            if _dir_decision["action"] == "ivr" and _dir_decision["target"] and not call_handed_off:
                                pending_ivr_handoff_wf = _dir_decision["target"]
                                call_handed_off = True
                                call_state["handed_off"] = True
                                print(f"[Directory Lookup Fallback -> IVR] Call {call_id} queued in-band handoff to Workflow '{pending_ivr_handoff_wf}'")

                            transfer_match = re.search(r"\[ACTION:\s*TRANSFER(?::([+\d\w\-\s()]+))?\]", action_scan_text, re.IGNORECASE)
                            spoken_transfer_fallback = False
                            spoken_dir_target = ""
                            if not call_handed_off and not pending_ivr_handoff_wf and not pending_ai_handoff_id:
                                if _dir_decision["action"] == "transfer" and _dir_decision["target"]:
                                    spoken_dir_target = _dir_decision["target"]
                                    spoken_transfer_fallback = True
                                elif not transfer_match and not _dir_decision["suppress_transfer"] and clean_ai_text and _scenario_transfer_node:
                                    _low_ai = clean_ai_text.lower()
                                    _has_transfer_verb = any(
                                        v in _low_ai
                                        for v in ("aktarıyorum", "bağlıyorum", "yönlendiriyorum", "aktaracağım", "bağlayacağım", "yönlendireceğim")
                                    )
                                    _is_question_offer = (
                                        "?" in clean_ai_text
                                        or "ister misiniz" in _low_ai
                                        or "bağlayayım mı" in _low_ai
                                        or "aktarayım mı" in _low_ai
                                        or "bağlayabilirim" in _low_ai
                                    )
                                    if _has_transfer_verb and not _is_question_offer:
                                        spoken_transfer_fallback = True
                                        print(f"[Spoken Transfer Fallback] AI transfer anonsu algılandı -> senaryo hedefi: {_scenario_transfer_node.get('target')}")

                            # After-hours AI transfer guard: block live transfer & log missed call for requested subscriber
                            if clean_ai_text:
                                call_state["all_ai_phrases"] = (str(call_state.get("all_ai_phrases") or "") + " " + clean_ai_text).strip()[-1500:]
                            if after_hours_transfer_blocked:
                                _combined_u_ah = f"{call_state.get('all_user_phrases', '')} {_last_u_txt} {current_user_text}".strip()
                                _combined_ai_ah = f"{call_state.get('all_ai_phrases', '')} {clean_ai_text}".strip()
                                _exp_tgt_ah = (
                                    (transfer_match.group(1).strip() if (transfer_match and transfer_match.group(1)) else "")
                                    or spoken_dir_target
                                )
                                # Do NOT log a fallback missed call while duplicate directory candidates are still unresolved!
                                _ah_req_ext = (
                                    ""
                                    if _unresolved_dups_turn
                                    else _resolve_after_hours_missed_ext(
                                        ai_txt=_combined_ai_ah,
                                        user_txt=_combined_u_ah,
                                        explicit_tgt=_exp_tgt_ah,
                                        scenario_tr_node=_scenario_transfer_node,
                                        allow_agent_default_fallback=(not _allow_dir_tr),
                                    )
                                )
                                _logged_ah_exts = call_state.setdefault("after_hours_missed_exts", set())
                                if _ah_req_ext and _ah_req_ext not in _logged_ah_exts:
                                    _logged_ah_exts.add(_ah_req_ext)
                                    call_state["after_hours_missed_logged"] = True
                                    async def _log_ah_ai_missed(_cid: str, _ext: str):
                                        try:
                                            from backend.main import mark_after_hours_missed_call_internal
                                            await mark_after_hours_missed_call_internal(
                                                call_id=_cid,
                                                extension=_ext,
                                                source_tag="after_hours_ai_missed",
                                            )
                                        except Exception as _ah_e:
                                            print(f"[AI After-Hours Missed Log Warning]: {_ah_e}")
                                    asyncio.create_task(_log_ah_ai_missed(call_id, _ah_req_ext))
                                if transfer_match or "[ACTION: TRANSFER]" in action_scan_text.upper() or spoken_transfer_fallback:
                                    print(f"[AI Work Hours Guard] Mesai dışı canlı aktarma engellendi (call={call_id}, hedef={_ah_req_ext or '-'}).")
                                    clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER(?::[+\d\w\-\s()]+)?\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                    transfer_match = None
                                    spoken_transfer_fallback = False

                            if _dir_decision["suppress_transfer"]:
                                clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER(?::[+\d\w\-\s()]+)?\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                            elif not after_hours_transfer_blocked and not pending_ivr_handoff_wf and (transfer_match or "[ACTION: TRANSFER]" in action_scan_text.upper() or spoken_transfer_fallback):
                                raw_target = transfer_match.group(1).strip() if (transfer_match and transfer_match.group(1)) else ""
                                if spoken_dir_target:
                                    raw_target = spoken_dir_target
                                if not raw_target and _scenario_transfer_node:
                                    raw_target = str(_scenario_transfer_node.get("target") or "").strip()
                                if not raw_target and isinstance(ai_agent, dict) and str(ai_agent.get("transfer_target") or "").strip():
                                    raw_target = str(ai_agent.get("transfer_target")).strip()
                                target_ext = re.sub(r"[\s\-()]+", "", raw_target) if raw_target else "transfer_to_human"
                                print(f"[Action Marker] Call transfer requested to target extension: {target_ext} (fallback={spoken_transfer_fallback})")
                                clean_ai_text = re.sub(r"\[ACTION:\s*TRANSFER(?::[+\d\w\-\s()]+)?\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                call_handed_off = True
                                if call_state is not None:
                                    call_state["handed_off"] = True
                                if target_ext and target_ext != "transfer_to_human":
                                    try:
                                        from backend.main import set_live_extension_call_state
                                        set_live_extension_call_state(target_ext, "ringing", call_id=call_id)
                                    except Exception:
                                        pass
                                async def _exec_transfer_action(_cid: str, _tgt: str):
                                    # Wait briefly so the AI's transfer announcement finishes playing before Asterisk redirects
                                    try:
                                        _wait_end = asyncio.get_running_loop().time() + 4.0
                                        while not asterisk_write_queue.empty() and asyncio.get_running_loop().time() < _wait_end:
                                            await asyncio.sleep(0.1)
                                        await asyncio.sleep(0.25)
                                    except Exception:
                                        pass
                                    if warm_transfer_whisper_enabled and _tgt and _tgt != "transfer_to_human":
                                        try:
                                            from backend.services.tool_executor import warm_transfer_with_whisper_briefing
                                            is_mob = len("".join(ch for ch in _tgt if ch.isdigit())) >= 10
                                            ok_warm = await warm_transfer_with_whisper_briefing(_cid, _tgt, is_mobile=is_mob)
                                            if ok_warm:
                                                return
                                        except Exception as _ew:
                                            print(f"[Warm Transfer Fallback]: {_ew}")
                                    from backend.services.ami_manager import redirect_call_to_human
                                    ctx = "webrtc_agents" if _tgt != "transfer_to_human" else "default"
                                    _tr_trunk, _tr_rule = "", ""
                                    if isinstance(ai_agent, dict):
                                        _sf_t = ai_agent.get("scenario_flow") or {}
                                        _tgt_d = re.sub(r"\D", "", str(_tgt or ""))
                                        _matched_nd = None
                                        for _nd in (_sf_t.get("nodes") or []):
                                            if not isinstance(_nd, dict) or _nd.get("type") not in ("transfer", "directory_lookup"):
                                                continue
                                            _nd_d = _nd.get("data") or {}
                                            _raw_nd_t = _nd_d.get("fallback_target") if _nd.get("type") == "directory_lookup" else _nd_d.get("target")
                                            _nd_t = re.sub(r"\D", "", str(_raw_nd_t or ""))
                                            if _tgt_d and _nd_t and (_nd_t == _tgt_d or _nd_t[-10:] == _tgt_d[-10:]):
                                                _matched_nd = _nd_d
                                                break
                                            _nd_ttype = _nd_d.get("fallback_type") if _nd.get("type") == "directory_lookup" else _nd_d.get("target_type")
                                            if _matched_nd is None and _nd_ttype == "custom":
                                                _matched_nd = _nd_d
                                        if isinstance(_matched_nd, dict):
                                            _om = str(_matched_nd.get("outbound_mode") or "auto").strip().lower()
                                            if _om == "trunk":
                                                _tr_trunk = str(_matched_nd.get("outbound_trunk_id") or "").strip()
                                            elif _om == "rule":
                                                _tr_rule = str(_matched_nd.get("outbound_rule_id") or "").strip()
                                            else:
                                                _tr_trunk = str(_matched_nd.get("outbound_trunk_id") or "").strip()
                                                _tr_rule = str(_matched_nd.get("outbound_rule_id") or "").strip()
                                    # Snapshot exact pre-transfer WAV offset & Leg 1 (AI Segment) before redirecting to Human/GSM
                                    try:
                                        from backend.main import record_call_transfer_event
                                        _ai_nm_tr = str((ai_agent or {}).get("name") or "AI Sesli Asistan").strip()
                                        await record_call_transfer_event(
                                            from_ext="AI",
                                            from_name_override=_ai_nm_tr,
                                            target_ext=_tgt,
                                            transfer_type="ai_transfer",
                                            call_id=_cid,
                                            device_source="AI Sesli Asistan",
                                        )
                                    except Exception as _rec_tr_err:
                                        print(f"[AI Transfer Segment Snapshot Warning]: {_rec_tr_err}")
                                    await redirect_call_to_human(
                                        _cid,
                                        extension=_tgt,
                                        context=ctx,
                                        outbound_trunk_id=_tr_trunk,
                                        outbound_rule_id=_tr_rule,
                                        tenant_id=call_eff_tid,
                                    )
                                asyncio.create_task(_exec_transfer_action(call_id, target_ext))
                            if "[ACTION: ABUSE]" in action_scan_text.upper():
                                print("[Action Marker] Abuse shield requested via [ACTION: ABUSE]")
                                call_state["should_hangup"] = True
                                clean_ai_text = re.sub(r"\[ACTION:\s*ABUSE\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                asyncio.create_task(auto_blacklist_call(call_id, "Yapay Zeka Suistimal Tespiti"))
                            if "[ACTION: TOOL_CALL" in action_scan_text.upper() or "[TOOL:" in action_scan_text.upper():
                                print("[Action Marker] Async Tool execution requested via [ACTION: TOOL_CALL]")
                                try:
                                    match = re.search(r'name=(?:"([^"]+)"|\'([^\']+)\')', action_scan_text)
                                    t_name = (match.group(1) or match.group(2)) if match else "randevu_olustur"
                                    kv_dict = {}
                                    for _k, _v_dq, _v_sq in re.findall(r'(\w+)=(?:"([^"]*)"|\'([^\']*)\')', action_scan_text):
                                        kv_dict[_k] = _v_dq if _v_dq != "" else _v_sq
                                    asyncio.create_task(execute_async_tool_and_feed_context(
                                        tool_name=t_name,
                                        args_dict=kv_dict,
                                        call_id=call_id,
                                        gemini_ws=gemini_ws,
                                        tenant_id=call_eff_tid,
                                        ai_agent=ai_agent,
                                        ws_send_lock=ws_send_lock,
                                    ))
                                    clean_ai_text = re.sub(r"\[ACTION:\s*TOOL_CALL[^\]]*\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                    clean_ai_text = re.sub(r"\[TOOL:[^\]]*\]", "", clean_ai_text, flags=re.IGNORECASE).strip()
                                except Exception as parse_err:
                                    print(f"[Tool Call Parse Warning]: {parse_err}")

                            if clean_ai_text:
                                call_state["total_ai_chars"] = call_state.get("total_ai_chars", 0) + len(clean_ai_text)
                                asyncio.create_task(write_db_transcript(call_id, "ai", clean_ai_text))
                                if is_elevenlabs_tts and elevenlabs_api_key and not call_state.get("el_tts_disabled"):
                                    spoken_el = _apply_pron_tts(clean_ai_text, ai_agent)
                                    _el_prev = call_state.get("el_tts_last_done")
                                    _el_done = asyncio.Event()
                                    call_state["el_tts_last_done"] = _el_done
                                    _el_gen = call_state.get("el_tts_gen", 0)
                                    asyncio.create_task(stream_elevenlabs_tts_to_asterisk(spoken_el, elevenlabs_voice_id, elevenlabs_stability, elevenlabs_similarity, elevenlabs_style, elevenlabs_api_key, asterisk_write_queue, on_fatal_error=lambda _sc: (call_state.__setitem__("el_tts_disabled", True), print(f"[ElevenLabs TTS Failover] HTTP {_sc} nedeniyle bu çağrıda Gemini doğal sesine geçildi.")), model_id=elevenlabs_model, prev_done=_el_prev, my_done=_el_done, is_cancelled=lambda _g=_el_gen: call_state.get("el_tts_gen", 0) != _g, call_state=call_state))
                            current_ai_text = ""
                            current_ai_model_text = ""
                            
                        # Flush any remaining audio in the buffer at the end of the turn
                        if len(audio_buffer) > 0:
                            await asterisk_write_queue.put(bytes(audio_buffer))
                            audio_buffer.clear()
                        leftover_24k.clear()
                        ratecv_down_state[0] = None

                        # If AI -> AI warm handoff was triggered, wait for transfer announcement to finish playing, then exit Gemini loop
                        if pending_ai_handoff_id:
                            try:
                                _wait_ai_end = asyncio.get_running_loop().time() + 4.5
                                while not asterisk_write_queue.empty() and asyncio.get_running_loop().time() < _wait_ai_end:
                                    await asyncio.sleep(0.1)
                                await asyncio.sleep(0.25)
                            except Exception:
                                pass
                            call_state["handoff_ai_agent_id"] = pending_ai_handoff_id
                            call_state["handoff_ai_agent_name"] = pending_ai_handoff_name
                            return

                        # If IVR / CallFlow fallback was triggered, wait for fallback announcement to finish playing, then exit Gemini loop
                        if pending_ivr_handoff_wf:
                            try:
                                _wait_ivr_end = asyncio.get_running_loop().time() + 4.5
                                while not asterisk_write_queue.empty() and asyncio.get_running_loop().time() < _wait_ivr_end:
                                    await asyncio.sleep(0.1)
                                await asyncio.sleep(0.25)
                            except Exception:
                                pass
                            call_state["handoff_ivr_workflow_id"] = pending_ivr_handoff_wf
                            return

                        # If AI Concierge outbound screening approved bridge, drain closing phrase, redirect to ConfBridge, and ring executive
                        if pending_concierge_bridge and concierge_out_ctx is not None:
                            try:
                                _wait_cb_end = asyncio.get_running_loop().time() + 4.5
                                while not asterisk_write_queue.empty() and asyncio.get_running_loop().time() < _wait_cb_end:
                                    await asyncio.sleep(0.1)
                                await asyncio.sleep(0.25)
                            except Exception:
                                pass
                            try:
                                from backend.services.ai_concierge_service import bridge_concierge_callee_to_executive
                                await bridge_concierge_callee_to_executive(call_id, concierge_out_ctx)
                            except Exception as _ac_br_err:
                                print(f"[AI Concierge Bridge Execution Error]: {_ac_br_err}")
                            return

                    # Check for Tool Calls (Gemini calls a function)
                    if "toolCall" in resp:
                        call_state["tool_call_in_progress"] = True
                        function_calls = resp["toolCall"].get("functionCalls", [])
                        function_responses = []
                        for call in function_calls:
                            call_name = call.get("name")
                            call_args = call.get("args", {})
                            call_uid = call.get("id")
                            
                            print(f"[Gemini] Fonksiyon cagirdi: {call_name} (Args: {call_args})")
                            if call_name == "hangup_call" or call_name == "trigger_abuse_shield":
                                call_state["should_hangup"] = True
                            if call_name == "trigger_abuse_shield":
                                reason_val = call_args.get("reason", "Yapay Zeka Suistimal Tespiti")
                                await auto_blacklist_call(call_id, reason_val)
                            
                            # Execute the tool call
                            tool_result = await handle_tool_call(call_name, call_args, call_id)
                            
                            function_responses.append({
                                "response": {
                                    "output": tool_result
                                },
                                "id": call_uid
                            })
                            
                        # Send responses back to Gemini
                        response_msg = {
                            "toolResponse": {
                                "functionResponses": function_responses
                            }
                        }
                        await safe_ws_send(response_msg)
                        print("[Gemini] Fonksiyon cevabi iletildi. Model yaniti bekleniyor...")

            except Exception as e:
                print(f"Gemini okuma / Asterisk gonderim hatasi: {e}")

        # Start tasks concurrently
        whisper_listener_task = asyncio.create_task(listen_for_whispers(call_id, gemini_ws, ws_send_lock=ws_send_lock))
        rec_asterisk_task = asyncio.create_task(receive_from_asterisk_and_send_to_gemini())
        send_asterisk_task = asyncio.create_task(receive_from_gemini_and_send_to_asterisk())
        write_asterisk_task = asyncio.create_task(write_to_asterisk_loop())

        # Wait until any stream handling task finishes (e.g. socket close, hangup tool execution)
        done, pending = await asyncio.wait(
            [rec_asterisk_task, send_asterisk_task, write_asterisk_task],
            return_when=asyncio.FIRST_COMPLETED
        )
        for t in done:
            if t.exception():
                print(f"[Task Exception] {t}: {t.exception()}")
            else:
                print(f"[Task Completed] {t}")

        # Personal AI Secretary: summarize caller's note and deliver via Panel / Email / WhatsApp
        if personal_ai_ctx is not None and call_state:
            try:
                from backend.services.personal_ai_secretary_service import finalize_and_deliver_personal_ai_note
                _p_u_txt = f"{call_state.get('all_user_phrases', '')} {call_state.get('last_user_phrase', '')}".strip()
                _p_ai_txt = str(call_state.get("all_ai_phrases") or "").strip()
                await finalize_and_deliver_personal_ai_note(
                    call_id=call_id,
                    session_ctx=personal_ai_ctx,
                    user_text=_p_u_txt,
                    ai_text=_p_ai_txt,
                )
            except Exception as _p_fin_err:
                print(f"[Personal AI Secretary Finalize Warning]: {_p_fin_err}")

        # AI Concierge Command fallback: if executive hung up without issuing a dial command, release concurrency lock immediately
        if concierge_cmd_ctx is not None and call_state and not call_state.get("concierge_dialed"):
            try:
                from backend.services.ai_concierge_service import release_exec_concierge_lock
                release_exec_concierge_lock(exec_ext=str(concierge_cmd_ctx.get("exec_ext") or ""), call_id=call_id)
            except Exception:
                pass

        # AI Concierge Outbound fallback: if callee hung up before an explicit outcome tag was emitted, notify executive
        if concierge_out_ctx is not None and call_state and not call_state.get("concierge_outcome"):
            try:
                from backend.services.ai_concierge_service import notify_executive_concierge_result
                await notify_executive_concierge_result(
                    concierge_out_ctx,
                    call_id,
                    "unavailable",
                    "Karşı taraf görüşmeyi tamamlamadan sonlandırdı.",
                )
            except Exception as _ac_end_err:
                print(f"[AI Concierge Teardown Warning]: {_ac_end_err}")

        # Final safety pass: if call was after-hours blocked and caller hung up before turnComplete logged missed call
        if after_hours_transfer_blocked and call_state:
            try:
                _end_tr_nd = None
                _end_has_dir = False
                if isinstance(ai_agent, dict):
                    for _end_n in ((ai_agent.get("scenario_flow") or {}).get("nodes") or []):
                        if isinstance(_end_n, dict) and _end_n.get("type") == "directory_lookup":
                            _end_has_dir = True
                        if isinstance(_end_n, dict) and _end_n.get("type") == "transfer":
                            _end_d = _end_n.get("data") or {}
                            if str(_end_d.get("target") or "").strip():
                                _end_tr_nd = _end_d
                _final_ah_ext = _resolve_after_hours_missed_ext(
                    ai_txt=str(call_state.get("all_ai_phrases") or ""),
                    user_txt=f"{call_state.get('all_user_phrases', '')} {call_state.get('last_user_phrase', '')}".strip(),
                    explicit_tgt="",
                    scenario_tr_node=_end_tr_nd,
                    allow_agent_default_fallback=(not _end_has_dir),
                )
                _end_logged_exts = call_state.setdefault("after_hours_missed_exts", set())
                if _final_ah_ext and _final_ah_ext not in _end_logged_exts:
                    _end_logged_exts.add(_final_ah_ext)
                    call_state["after_hours_missed_logged"] = True
                    from backend.main import mark_after_hours_missed_call_internal
                    await mark_after_hours_missed_call_internal(
                        call_id=call_id,
                        extension=_final_ah_ext,
                        source_tag="after_hours_ai_missed",
                    )
            except Exception as _fah_err:
                print(f"[AI After-Hours Teardown Missed Warning]: {_fah_err}")

        # In-band AI -> AI warm handoff (e.g. Reception AI -> Technical Support AI without dropping Asterisk channel)
        if call_state and call_state.get("handoff_ai_agent_id"):
            _handoff_ai_id = str(call_state.get("handoff_ai_agent_id") or "").strip()
            _handoff_ai_name = str(call_state.get("handoff_ai_agent_name") or _handoff_ai_id).strip()
            _prev_ai_name = str((ai_agent or {}).get("name") or "AI Sesli Asistan").strip()
            print(
                f"[AudioSocket AI->AI Warm Handoff] Call {call_id}: '{_prev_ai_name}' oturumu kapatılıyor -> "
                f"'{_handoff_ai_name}' ({_handoff_ai_id}) devralıyor (depth={ai_handoff_depth + 1})"
            )
            for _tk in (rec_asterisk_task, send_asterisk_task, write_asterisk_task, whisper_listener_task):
                if _tk and not _tk.done():
                    _tk.cancel()
            await asyncio.gather(
                *[t for t in (rec_asterisk_task, send_asterisk_task, write_asterisk_task, whisper_listener_task) if t],
                return_exceptions=True,
            )
            rec_asterisk_task = send_asterisk_task = write_asterisk_task = whisper_listener_task = None
            if gemini_ws:
                try:
                    await gemini_ws.close()
                except Exception:
                    pass
                gemini_ws = None

            _target_ai_obj = _find_ai_agent_by_id_or_name(
                _handoff_ai_id,
                tenant_id=call_eff_tid,
                exclude_agent_id=str((ai_agent or {}).get("id") or ""),
            )
            if _target_ai_obj:
                _target_real_name = str(_target_ai_obj.get("name") or _handoff_ai_name).strip()
                try:
                    from backend.main import record_call_transfer_event
                    await record_call_transfer_event(
                        from_ext="AI",
                        from_name_override=_prev_ai_name,
                        target_ext=f"AI:{_target_real_name}",
                        transfer_type="ai_transfer",
                        call_id=call_id,
                        device_source="AI -> AI",
                    )
                except Exception as _ai2ai_rec_err:
                    print(f"[AI->AI Handoff CDR Event Warning]: {_ai2ai_rec_err}")

                _u_hist_summary = str(call_state.get("all_user_phrases") or call_state.get("last_user_phrase") or "").strip()[-450:]
                _warm_ctx = (
                    f"Bu çağrı az önce '{_prev_ai_name}' AI asistanı tarafından sana sıcak devir ile aktarıldı. "
                    + (f"Arayanın şimdiye kadar belirttiği talep özeti: \"{_u_hist_summary}\". " if _u_hist_summary else "")
                    + "Kendini kendi rolünle kısaca tanıt ve müşteriye zaten söylediği bilgileri tekrar sormadan doğrudan kendi akışına göre yardımcı ol."
                )
                _next_ai_eval = {
                    "action": "ai",
                    "agent": _target_ai_obj,
                    "agent_id": _target_ai_obj.get("id"),
                    "greeting": _target_ai_obj.get("greeting_prompt") or f"Merhaba, ben {_target_real_name}. Size nasıl yardımcı olabilirim?",
                    "is_ai_handoff": True,
                    "ai_handoff_depth": ai_handoff_depth + 1,
                    "ai_handoff_context": _warm_ctx,
                }
                skip_socket_close = True
                call_handed_off = True
                call_state["handed_off"] = True
                await handle_audiosocket_connection(reader, writer, pre_call_id=call_id, initial_call_eval=_next_ai_eval)
            else:
                print(f"[AudioSocket AI->AI Handoff Warning] Hedef AI temsilci bulunamadı: {_handoff_ai_id}")
                call_handed_off = False
                call_state["handed_off"] = False

        # In-band IVR / CallFlow handoff (e.g. directory_lookup fallback_type == 'ivr')
        if call_state and call_state.get("handoff_ivr_workflow_id"):
            _handoff_wf_id = str(call_state.get("handoff_ivr_workflow_id") or "").strip()
            print(f"[AudioSocket IVR Handoff] Call {call_id}: Gemini oturumu kapatılıyor, IVR akışına geçiliyor -> workflow_id={_handoff_wf_id}")
            for _tk in (rec_asterisk_task, send_asterisk_task, write_asterisk_task, whisper_listener_task):
                if _tk and not _tk.done():
                    _tk.cancel()
            await asyncio.gather(
                *[t for t in (rec_asterisk_task, send_asterisk_task, write_asterisk_task, whisper_listener_task) if t],
                return_exceptions=True,
            )
            rec_asterisk_task = send_asterisk_task = write_asterisk_task = whisper_listener_task = None
            if gemini_ws:
                try:
                    await gemini_ws.close()
                except Exception:
                    pass
                gemini_ws = None

            _fb_eval = evaluate_explicit_route_override("ivr", _handoff_wf_id)
            if _fb_eval.get("action") == "interactive_workflow":
                _fb_wf = _fb_eval.get("workflow") or {}
                _fb_mn = _fb_eval.get("menu_node") or {}
                print(f"[AudioSocket IVR Handoff] Entering Workflow '{_fb_wf.get('name')}' -> Node '{_fb_mn.get('title')}'")
                _fb_eval = await run_interactive_callflow_menus(
                    call_id=call_id,
                    did=did,
                    workflow=_fb_wf,
                    start_menu_node=_fb_mn,
                    pre_announcements=_fb_eval.get("pre_announcements") or [],
                    reader=reader,
                    writer=writer,
                    settings=load_settings(),
                    flow_vars=_fb_eval.get("flow_vars"),
                )
            _fb_act = _fb_eval.get("action")
            print(f"[AudioSocket IVR Handoff Result] Call {call_id} -> action={_fb_act}, target={_fb_eval.get('target') or _fb_eval.get('agent_id')}")
            if _fb_act == "transfer":
                _fb_tgt = str(_fb_eval.get("target") or "1000").strip()
                try:
                    from backend.main import record_call_transfer_event
                    _ai_nm_iv = str((ai_agent or {}).get("name") or "AI Sesli Asistan").strip()
                    await record_call_transfer_event(
                        from_ext="AI",
                        from_name_override=_ai_nm_iv,
                        target_ext=_fb_tgt,
                        transfer_type="ai_transfer",
                        call_id=call_id,
                        device_source="AI -> IVR",
                    )
                except Exception as _iv_tr_err:
                    print(f"[IVR Handoff Segment Snapshot Warning]: {_iv_tr_err}")
                from backend.services.ami_manager import redirect_call_to_human
                await redirect_call_to_human(call_id, extension=_fb_tgt, context="webrtc_agents", tenant_id=call_eff_tid)
                call_handed_off = True
                call_state["handed_off"] = True
            elif _fb_act == "ai":
                skip_socket_close = True
                call_handed_off = True
                call_state["handed_off"] = True
                await handle_audiosocket_connection(reader, writer, pre_call_id=call_id, initial_call_eval=_fb_eval)
            else:
                call_handed_off = False
                call_state["handed_off"] = False
                call_state["should_hangup"] = True
        
    except Exception as e:
        print(f"Audiosocket baglanti hatasi: {e}")
    finally:
        # Cancel running tasks
        if rec_asterisk_task: rec_asterisk_task.cancel()
        if send_asterisk_task: send_asterisk_task.cancel()
        if write_asterisk_task: write_asterisk_task.cancel()
        if whisper_listener_task: whisper_listener_task.cancel()
        
        # Close Gemini WebSocket
        if gemini_ws:
            try:
                await gemini_ws.close()
                print("Gemini Web Socket baglantisi kapatildi.")
            except Exception:
                pass
                
        # Close Asterisk TCP connection (unless handed off in-band to next AI session)
        if not skip_socket_close:
            writer.close()
            try:
                await writer.wait_closed()
                print("Asterisk TCP baglantisi kapatildi.")
            except Exception:
                pass

        # Release virtual AI queue slot if this call came from [ai_queue_pool]
        if not skip_socket_close and locals().get("active_ai_slot_key"):
            try:
                _slot_k_rel = locals().get("active_ai_slot_key")
                from backend.main import active_ai_queue_slots
                active_ai_queue_slots.pop(_slot_k_rel, None)
            except Exception:
                pass

        if call_id and not skip_socket_close:
            if call_handed_off or (call_state and call_state.get("handed_off")):
                print(f"[AudioSocket] Call {call_id} handed off to Asterisk dialplan; keeping Call active in DB.")
            else:
                max_amp = call_state.get('max_avg_amplitude', 0) if call_state else 0
                print(f"Arama Sonlandi. (call_id): {call_id} - Maksimum Algilanan Ses Genligi: {max_amp:.2f}")
                
                h_source = "customer"
                if call_state and call_state.get("should_hangup"):
                    h_source = "ai"
                    
                # Persist real per-turn E2E Latency & Cost Telemetry
                try:
                    if call_state:
                        _dur_s = max(0, int(round(asyncio.get_event_loop().time() - float(call_state.get("call_start_ts") or 0))))
                        _tel = _compute_ai_telemetry(
                            turn_latencies_ms=call_state.get("turn_latencies_ms") or [],
                            duration_sec=_dur_s,
                            provider_key=str((ai_agent or {}).get("realtime_engine") or "gemini_live"),
                            total_chars_spoken=int(call_state.get("total_ai_chars") or 0),
                        )
                        async with AsyncSessionLocal() as _t_sess:
                            _t_call = await _t_sess.get(Call, call_id)
                            if _t_call:
                                _t_call.ai_latency_ms = _tel["ai_latency_ms"]
                                _t_call.ai_latency_p95_ms = _tel["ai_latency_p95_ms"]
                                _t_call.ai_tokens_used = _tel["ai_tokens_used"]
                                _t_call.ai_cost_usd = _tel["ai_cost_usd"]
                                await _t_sess.commit()
                        if _tel["ai_cost_usd"] > 0:
                            from backend.main import settings_db as _m_sdb
                            _record_ai_cost(_m_sdb, _tel["ai_cost_usd"])
                except Exception as _e_tel:
                    print(f"[AI Telemetry Persist Warning]: {_e_tel}")

                # Generate summary in background (optional, or just save end of call)
                await end_call_db(call_id, hangup_source=h_source)
                try:
                    if 'ai_agent' in locals() and ai_agent and (ai_agent.get("crm_post_call_webhook_url") or ai_agent.get("structured_extraction_enabled")):
                        asyncio.create_task(dispatch_ai_crm_post_call_webhook(call_id, locals().get("did", "s"), ai_agent, hangup_source=h_source))
                except Exception as e_post_crm:
                    print(f"[AI CRM Post-Call Trigger Warning]: {e_post_crm}")

async def start_server():
    server = await asyncio.start_server(handle_audiosocket_connection, '', PORT)
    addr = server.sockets[0].getsockname()
    print(f"Audiosocket TCP Sunucusu dinlemede: {addr}")
    async with server:
        await server.serve_forever()

if __name__ == "__main__":
    import sys
    # Optimize Python thread/task switching interval for low-latency audio processing (from 15ms default to 5ms)
    sys.setswitchinterval(0.005)
    asyncio.run(start_server())
