import os
import re
import time
import json
import asyncio
import httpx
from bs4 import BeautifulSoup
from pypdf import PdfReader
from sqlalchemy import select, delete, or_
from google import genai
from backend.database.config import AsyncSessionLocal
from backend.database.models import DocumentChunk

# In-memory TTL caches for high-concurrency RAG performance (e.g. university admission spikes)
_RAG_EMBED_CACHE = {}       # (tenant_id, norm_query) -> (ts, embedding_list)
_RAG_SEARCH_CACHE = {}      # (tenant_id, norm_query, top_k) -> (ts, results_text)
_RAG_KB_SNAPSHOT_CACHE = {} # tenant_id -> (ts, context_text, is_large_kb, stats_dict)

_RAG_EMBED_TTL_SEC = 1800.0
_RAG_SEARCH_TTL_SEC = 300.0
_RAG_SNAPSHOT_TTL_SEC = 60.0
_RAG_CACHE_MAX_ITEMS = 500

_TR_STOP_WORDS = {
    "nedir", "nasıl", "nasil", "kaç", "kac", "ne", "var", "yok", "için", "icin",
    "ile", "veya", "ama", "fakat", "gibi", "daha", "çok", "cok", "hakkında",
    "hakkinda", "bilgi", "alabilir", "miyim", "musunuz", "misiniz", "acaba",
    "lütfen", "lutfen", "merhaba", "selam", "evet", "hayır", "hayir", "tamam",
    "olan", "olarak", "bir", "bu", "şu", "o", "de", "da", "mi", "mı", "mu", "mü",
    "ben", "biz", "siz", "hangi", "nerede", "nezaman", "zaman", "kadar",
}


def _normalize_rag_query(q: str) -> str:
    return re.sub(r"\s+", " ", str(q or "").strip().lower())


def _extract_rag_keywords(q: str) -> list:
    norm = _normalize_rag_query(q)
    tokens = re.findall(r"[0-9a-zçğıöşüÇĞİÖŞÜ%]+", norm)
    kws = []
    for tok in tokens:
        if len(tok) >= 3 and tok not in _TR_STOP_WORDS and tok not in kws:
            kws.append(tok)
    return kws[:6]


def invalidate_rag_cache(tenant_id: str = None):
    """Clears RAG query & KB snapshot caches when documents are uploaded or deleted."""
    if not tenant_id:
        _RAG_SEARCH_CACHE.clear()
        _RAG_KB_SNAPSHOT_CACHE.clear()
        return
    tid_s = str(tenant_id).strip() or "tenant-default"
    _RAG_KB_SNAPSHOT_CACHE.pop(tid_s, None)
    for k in list(_RAG_SEARCH_CACHE.keys()):
        if k[0] == tid_s or tid_s in ("tenant-default", "default"):
            _RAG_SEARCH_CACHE.pop(k, None)

def get_genai_client():
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        from dotenv import load_dotenv
        base_dir = os.path.dirname(os.path.abspath(__file__))
        load_dotenv(os.path.join(base_dir, "..", ".env"))
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        try:
            settings_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "settings.json")
            if os.path.exists(settings_path):
                with open(settings_path, "r", encoding="utf-8") as f:
                    s_data = json.load(f)
                    api_key = (
                        s_data.get("gemini_api_key")
                        or (s_data.get("ai_settings") or {}).get("gemini_api_key")
                        or (s_data.get("general") or {}).get("gemini_api_key")
                        or ""
                    ).strip()
        except Exception:
            pass
    if not api_key:
        raise ValueError("GEMINI_API_KEY environment variable is not set.")
    return genai.Client(api_key=api_key)

def get_rag_settings() -> dict:
    """Helper to load RAG chunking and top_k settings from settings.json."""
    fallback = {
        "chunk_size": 800,
        "chunk_overlap": 100,
        "top_k": 3,
        "similarity_threshold": 0.5
    }
    try:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "settings.json")
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("rag", fallback)
    except Exception as e:
        print(f"[RAG] Error reading settings: {e}")
    return fallback

async def generate_embedding(text: str, tenant_id: str = "tenant-default") -> list:
    """Generates a 768-dimensional text embedding via configured AI Task Router (Ollama nomic-embed-text, OpenAI, or Gemini)."""
    from backend.services.ai_task_router import generate_routed_embedding
    return await generate_routed_embedding(text, tenant_id=tenant_id)

def split_text_into_chunks(text: str, chunk_size: int = 800, overlap: int = 100) -> list:
    """Splits text into chunks of chunk_size characters with overlap."""
    chunks = []
    start = 0
    if chunk_size <= 0:
        chunk_size = 800
    if overlap >= chunk_size or overlap < 0:
        overlap = int(chunk_size / 8)
        
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start += chunk_size - overlap
    return chunks

def _extract_pdf_text_sync(file_path: str):
    """Extracts text from all PDF pages in a worker thread so FastAPI/AudioSocket never blocks."""
    reader = PdfReader(file_path)
    page_count = len(reader.pages)
    parts = []
    for page in reader.pages:
        try:
            text = page.extract_text()
            if text:
                parts.append(text)
        except Exception as pe:
            print(f"[RAG] Sayfa metin ayrıştırma uyarısı: {pe}")
    return "\n".join(parts), page_count


async def index_pdf_file(
    file_path: str,
    filename: str,
    tenant_id: str = "tenant-default",
    progress_cb=None,
):
    """Parses a PDF in a background thread, chunks it, generates embeddings concurrently in batches, and saves to PostgreSQL."""
    print(f"[RAG] PDF Indeksleniyor: {filename} (Tenant: {tenant_id})")
    full_text, page_count = await asyncio.to_thread(_extract_pdf_text_sync, file_path)
    if not full_text or not full_text.strip():
        raise ValueError("PDF içerisinden okunabilir metin çıkarılamadı (taranmış/görsel PDF olabilir).")

    settings = get_rag_settings()
    raw_chunks = split_text_into_chunks(
        full_text,
        chunk_size=settings.get("chunk_size", 800),
        overlap=settings.get("chunk_overlap", 100),
    )
    chunks = [c.strip() for c in raw_chunks if c and c.strip()]
    total_chunks = len(chunks)
    if total_chunks == 0:
        raise ValueError("PDF içerisinde indekslenecek metin bloğu bulunamadı.")

    if progress_cb:
        progress_cb(0, total_chunks, page_count, "indexing")

    sem = asyncio.Semaphore(5)

    async def _embed_one(chunk_text: str):
        async with sem:
            emb = await generate_embedding(chunk_text, tenant_id=tenant_id)
            return chunk_text, emb

    batch_size = 20
    processed = 0
    for i in range(0, total_chunks, batch_size):
        batch = chunks[i : i + batch_size]
        results = await asyncio.gather(*[_embed_one(c) for c in batch])
        async with AsyncSessionLocal() as session:
            for chunk_text, embedding in results:
                session.add(
                    DocumentChunk(
                        filename=filename,
                        content=chunk_text,
                        embedding=embedding,
                        tenant_id=tenant_id,
                    )
                )
            await session.commit()
        processed += len(results)
        if progress_cb:
            progress_cb(processed, total_chunks, page_count, "indexing")

    invalidate_rag_cache(tenant_id)
    print(f"[RAG] PDF basariyla indekslendi! Sayfa: {page_count}, Toplam chunk: {total_chunks}")
    return {"page_count": page_count, "total_chunks": total_chunks}

async def index_website_url(url: str, tenant_id: str = "tenant-default"):
    """Crawls a website, extracts text, chunks it, embeds, and saves to local PostgreSQL."""
    from urllib.parse import urljoin, urlparse
    from backend.services.auth_service import validate_outbound_url

    raw_url = str(url or "").strip()
    if raw_url and not raw_url.lower().startswith(("http://", "https://")):
        raw_url = "https://" + raw_url
    url = raw_url

    ok_url, err_url = validate_outbound_url(url, allow_private=False)
    if not ok_url:
        raise ValueError(f"SSRF Koruması: {err_url}")
    print(f"[RAG] Web sitesi taranıyor: {url} (Tenant: {tenant_id})")
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
    }

    async def _fetch_with_redirects(target_url: str, verify_ssl: bool, extra_headers: dict = None, timeout_sec: float = 15.0):
        req_headers = dict(headers)
        if extra_headers:
            req_headers.update(extra_headers)
        cur_u = target_url
        async with httpx.AsyncClient(verify=verify_ssl, follow_redirects=False, timeout=timeout_sec) as client:
            for _ in range(4):
                resp = await client.get(cur_u, headers=req_headers)
                if resp.is_redirect and resp.headers.get("location"):
                    redir_u = urljoin(cur_u, resp.headers["location"])
                    if not extra_headers:
                        ok_r, err_r = validate_outbound_url(redir_u, allow_private=False)
                        if not ok_r:
                            raise ValueError(f"SSRF Koruması (Yönlendirme): {err_r}")
                    cur_u = redir_u
                    continue
                return resp
        return resp

    response = None
    last_err = None
    # 1. Try standard HTTPS/HTTP first, then verify=False fallback for self-signed/expired certs
    for verify_opt in (True, False):
        try:
            response = await _fetch_with_redirects(url, verify_ssl=verify_opt, timeout_sec=12.0)
            break
        except (httpx.ConnectTimeout, httpx.ConnectError) as conn_err:
            last_err = conn_err
            break
        except Exception as ssl_err:
            last_err = ssl_err
            if verify_opt:
                print(f"[RAG] TLS doğrulama uyarısı ({url}), verify=False ile tekrar deneniyor: {ssl_err}")
                continue
            raise

    # 2. NAT Hairpinning fallback: if PBX is on same LAN as Nornia Hub (*.nornia.com.tr -> public IP blocked by router hairpin)
    if response is None and last_err is not None:
        parsed_u = urlparse(url)
        host_l = (parsed_u.hostname or "").lower()
        if host_l.endswith(".nornia.com.tr") or host_l == "nornia.com.tr":
            hub_lan_ip = os.getenv("NORNIA_HUB_LAN_IP", "172.20.5.251").strip()
            lan_scheme = parsed_u.scheme or "https"
            lan_path = parsed_u.path or "/"
            if parsed_u.query:
                lan_path += "?" + parsed_u.query
            lan_url = f"{lan_scheme}://{hub_lan_ip}{lan_path}"
            print(f"[RAG] NAT hairpinning tespit edildi ({host_l}), yerel Hub ({hub_lan_ip}) üzerinden çekiliyor...")
            response = await _fetch_with_redirects(
                lan_url,
                verify_ssl=False,
                extra_headers={"Host": parsed_u.netloc},
                timeout_sec=15.0,
            )
        else:
            raise last_err

    if response.status_code >= 400:
        raise ValueError(f"Web sitesi HTTP {response.status_code} hatası döndürdü.")
    html = response.text
        
    soup = BeautifulSoup(html, 'html.parser')
    
    # Remove script and style elements
    for script in soup(["script", "style", "noscript"]):
        script.decompose()
        
    text = soup.get_text(separator=' ')
    lines = (line.strip() for line in text.splitlines())
    chunks_raw = (phrase.strip() for line in lines for phrase in line.split("  "))
    clean_text = "\n".join(chunk for chunk in chunks_raw if chunk)
    if not clean_text or len(clean_text.strip()) < 20:
        raise ValueError("Web sayfasından okunabilir metin çıkarılamadı (sayfa boş veya yalnızca JavaScript içeriyor olabilir).")
    
    settings = get_rag_settings()
    chunks = split_text_into_chunks(
        clean_text,
        chunk_size=settings.get("chunk_size", 800),
        overlap=settings.get("chunk_overlap", 100)
    )
    
    async with AsyncSessionLocal() as session:
        for chunk in chunks:
            chunk = chunk.strip()
            if not chunk:
                continue
            embedding = await generate_embedding(chunk, tenant_id=tenant_id)
            chunk_record = DocumentChunk(
                filename=url,
                content=chunk,
                embedding=embedding,
                tenant_id=tenant_id
            )
            session.add(chunk_record)
        await session.commit()
    invalidate_rag_cache(tenant_id)
    print(f"[RAG] Web sitesi indekslendi! Toplam chunk: {len(chunks)}")

async def index_manual_text(title: str, text: str, tenant_id: str = "tenant-default"):
    """Chunks manual text input, generates embeddings, and saves to local PostgreSQL."""
    print(f"[RAG] Manuel metin indeksleniyor: {title} (Tenant: {tenant_id})")
    settings = get_rag_settings()
    chunks = split_text_into_chunks(
        text,
        chunk_size=settings.get("chunk_size", 800),
        overlap=settings.get("chunk_overlap", 100)
    )
    
    async with AsyncSessionLocal() as session:
        for chunk in chunks:
            chunk = chunk.strip()
            if not chunk:
                continue
            embedding = await generate_embedding(chunk, tenant_id=tenant_id)
            chunk_record = DocumentChunk(
                filename=f"Manuel: {title}",
                content=chunk,
                embedding=embedding,
                tenant_id=tenant_id
            )
            session.add(chunk_record)
        await session.commit()
    invalidate_rag_cache(tenant_id)
    print(f"[RAG] Manuel metin indekslendi! Toplam chunk: {len(chunks)}")

async def delete_indexed_source(source_name: str, tenant_id: str = None):
    """Deletes all chunks belonging to a specific source scoped strictly to tenant_id."""
    print(f"[RAG] Kaynak siliniyor: {source_name} (tenant={tenant_id or 'default'})")
    async with AsyncSessionLocal() as session:
        stmt = delete(DocumentChunk).where(DocumentChunk.filename == source_name)
        if tenant_id and tenant_id not in ("all", "global"):
            if tenant_id in ("tenant-default", "default"):
                stmt = stmt.where((DocumentChunk.tenant_id.in_(["tenant-default", "default"])) | (DocumentChunk.tenant_id.is_(None)))
            else:
                stmt = stmt.where(DocumentChunk.tenant_id == tenant_id)
        await session.execute(stmt)
        await session.commit()
    invalidate_rag_cache(tenant_id)
    print(f"[RAG] Kaynak başarıyla silindi: {source_name}")


async def get_voice_ai_rag_context(
    tenant_id: str = "tenant-default",
    max_inline_chars: int = 12000,
    max_inline_chunks: int = 18,
):
    """
    Two-tier Smart RAG Context loader for Voice AI (AudioSocket):
    - Uses 60s in-memory TTL snapshot cache so 50+ concurrent calls never hammer PostgreSQL.
    - Small/Medium KB (<= 18 chunks & <= 12,000 chars): Full inline preload into systemInstruction.
    - Large KB (> 18 chunks or > 12,000 chars, e.g. 100-page University Preference Guide):
      Injects a compact Source Index (~3,000 chars) + enables live hybrid vector/keyword retrieval
      so ALL documents remain searchable while reducing per-call input token cost by ~70-85%.
    Returns: (context_text: str, is_large_kb: bool, stats: dict)
    """
    tid_s = str(tenant_id or "tenant-default").strip() or "tenant-default"
    now_ts = time.time()
    cached = _RAG_KB_SNAPSHOT_CACHE.get(tid_s)
    if cached and (now_ts - cached[0]) < _RAG_SNAPSHOT_TTL_SEC:
        return cached[1], cached[2], cached[3]

    try:
        async with AsyncSessionLocal() as session:
            stmt = select(DocumentChunk.id, DocumentChunk.filename, DocumentChunk.content)
            if tid_s not in ("all", "global"):
                if tid_s in ("tenant-default", "default"):
                    stmt = stmt.where((DocumentChunk.tenant_id.in_(["tenant-default", "default"])) | (DocumentChunk.tenant_id.is_(None)))
                else:
                    stmt = stmt.where(DocumentChunk.tenant_id == tid_s)
            stmt = stmt.order_by(DocumentChunk.id.asc())
            res = await session.execute(stmt)
            rows = res.all()

        if not rows:
            empty_stats = {"total_chunks": 0, "total_chars": 0, "sources": 0, "mode": "empty"}
            _RAG_KB_SNAPSHOT_CACHE[tid_s] = (now_ts, "", False, empty_stats)
            return "", False, empty_stats

        total_chunks = len(rows)
        total_chars = sum(len(str(r[2] or "")) for r in rows)
        sources_map = {}
        for _cid, fname, content in rows:
            fn = str(fname or "Dokuman").strip()
            if fn not in sources_map:
                sources_map[fn] = {"count": 0, "preview": str(content or "").strip().replace("\n", " ")[:220]}
            sources_map[fn]["count"] += 1

        if total_chunks <= max_inline_chunks and total_chars <= max_inline_chars:
            ctx = "\n\n--- BİLGİ BANKASI VE KURUM DÖKÜMANLARI ---\n"
            ctx += "Aşağıdaki bilgiler kurumun resmi bilgi bankasından yüklenmiştir. Arayan soru sorduğunda doğrudan bu dökümanlara dayanarak net ve doğal Türkçe yanıt ver:\n\n"
            for _cid, fname, content in rows:
                ctx += f"[Kaynak: {fname}]\n{content}\n\n"
            stats = {"total_chunks": total_chunks, "total_chars": total_chars, "sources": len(sources_map), "mode": "inline_full"}
            _RAG_KB_SNAPSHOT_CACHE[tid_s] = (now_ts, ctx, False, stats)
            return ctx, False, stats

        # Large Knowledge Base mode: compact Source Index + on-demand tool lookup (saves ~70-85% tokens & keeps Live VAD rock-solid!)
        ctx = "\n\n--- GENİŞ BİLGİ BANKASI İNDEKSİ (ANLIK ARAÇ ARAMASI AKTİF) ---\n"
        ctx += (
            f"Kurumun bilgi bankasında toplam {len(sources_map)} kaynak ve {total_chunks} metin bloğu indekslenmiştir. "
            "Müşteri teknik detay, ayar yolu, hata çözümü, ücret, puan veya döküman içeriği sorduğunda cümlenin sonuna "
            "'[ACTION: TOOL_CALL name=\"bilgi_bankasi_ara\" query=\"aranacak anahtar kelimeler\"]' yazarak bilgi bankasından anlık arama yap; "
            "arama sırasında müşteriye 'Hemen bilgi bankamızdan kontrol ediyorum' gibi tek kısa cümle söyle, sonuç geldiğinde net Türkçe özetle. "
            "Asla kılavuzda olmayan ayar, fiyat veya teknik bilgi uydurma.\n\n"
            "Yüklü Kaynaklar:\n"
        )
        index_char_budget = 3200
        for fn, info in sources_map.items():
            line = f"- {fn} ({info['count']} bölüm): {info['preview']}...\n"
            if len(ctx) + len(line) > index_char_budget:
                ctx += f"- ... ve diğer kaynaklar (tümü canlı arama ile erişilebilir).\n"
                break
            ctx += line

        stats = {"total_chunks": total_chunks, "total_chars": total_chars, "sources": len(sources_map), "mode": "dynamic_hybrid"}
        _RAG_KB_SNAPSHOT_CACHE[tid_s] = (now_ts, ctx, True, stats)
        return ctx, True, stats
    except Exception as e:
        print(f"[RAG Smart Snapshot Error]: {e}")
        return "", False, {"total_chunks": 0, "total_chars": 0, "sources": 0, "mode": "error"}


async def query_vector_search(query: str, limit: int = None, tenant_id: str = "tenant-default") -> str:
    """
    High-performance Hybrid RAG search (pgvector cosine + Turkish exact keyword boost)
    with in-memory TTL caching for embeddings and repeated queries.
    """
    try:
        tid_s = str(tenant_id or "tenant-default").strip() or "tenant-default"
        norm_q = _normalize_rag_query(query)
        if not norm_q:
            return "Arama sorgusu boş."

        settings = get_rag_settings()
        top_k = limit if limit is not None else settings.get("top_k", 3)
        threshold = settings.get("similarity_threshold", 0.5)
        now_ts = time.time()

        # 1. Fast path: Return cached RAG search result (< 1 ms, 0 DB/API load)
        search_key = (tid_s, norm_q, int(top_k))
        cached_res = _RAG_SEARCH_CACHE.get(search_key)
        if cached_res and (now_ts - cached_res[0]) < _RAG_SEARCH_TTL_SEC:
            return cached_res[1]

        # 2. Cached query embedding (avoids repeated embedding API calls for popular questions)
        emb_key = (tid_s, norm_q)
        cached_emb = _RAG_EMBED_CACHE.get(emb_key)
        if cached_emb and (now_ts - cached_emb[0]) < _RAG_EMBED_TTL_SEC:
            query_embedding = cached_emb[1]
        else:
            query_embedding = await generate_embedding(query, tenant_id=tid_s)
            if len(_RAG_EMBED_CACHE) >= _RAG_CACHE_MAX_ITEMS:
                for old_k in list(_RAG_EMBED_CACHE.keys())[:100]:
                    _RAG_EMBED_CACHE.pop(old_k, None)
            _RAG_EMBED_CACHE[emb_key] = (now_ts, query_embedding)

        keywords = _extract_rag_keywords(query)
        candidate_limit = max(int(top_k) * 3, 10)

        def _apply_tenant_filter(s):
            if tid_s not in ("all", "global"):
                if tid_s in ("tenant-default", "default"):
                    return s.where((DocumentChunk.tenant_id.in_(["tenant-default", "default"])) | (DocumentChunk.tenant_id.is_(None)))
                return s.where(DocumentChunk.tenant_id == tid_s)
            return s

        async with AsyncSessionLocal() as session:
            distance_expr = DocumentChunk.embedding.cosine_distance(query_embedding)
            stmt = _apply_tenant_filter(select(DocumentChunk, distance_expr))
            stmt = stmt.order_by(distance_expr).limit(candidate_limit)
            result = await session.execute(stmt)
            vec_rows = result.all()

            # Optional exact keyword candidate pull (critical for exact scores, department names, fees)
            kw_chunks = []
            if keywords:
                try:
                    kw_conds = [DocumentChunk.content.ilike(f"%{kw}%") for kw in keywords[:4]]
                    kw_stmt = _apply_tenant_filter(select(DocumentChunk)).where(or_(*kw_conds)).limit(8)
                    kw_res = await session.execute(kw_stmt)
                    kw_chunks = list(kw_res.scalars().all())
                except Exception:
                    kw_chunks = []

            # Hybrid re-ranking: vector similarity + keyword match bonus
            scored = {}
            for chunk, distance in vec_rows:
                sim = 1.0 - float(distance or 0.0)
                c_low = str(chunk.content or "").lower()
                kw_hits = sum(1 for kw in keywords if kw in c_low) if keywords else 0
                bonus = min(0.28, kw_hits * 0.09)
                scored[chunk.id] = (sim + bonus, sim, chunk)

            for chunk in kw_chunks:
                if chunk.id not in scored:
                    c_low = str(chunk.content or "").lower()
                    kw_hits = sum(1 for kw in keywords if kw in c_low)
                    if kw_hits > 0:
                        kw_score = 0.48 + min(0.36, kw_hits * 0.12)
                        scored[chunk.id] = (kw_score, kw_score, chunk)

            ranked = sorted(scored.values(), key=lambda x: x[0], reverse=True)
            matched_chunks = [c for score, raw_sim, c in ranked if score >= threshold][:top_k]
            if not matched_chunks and ranked:
                matched_chunks = [c for _score, _raw_sim, c in ranked[:top_k]]

            if not matched_chunks:
                return "Bilgi bankasında arama yapıldı ancak henüz kaydedilmiş veri veya eşleşen bilgi bulunamadı."

            results_text = "\n---\n".join([f"Kaynak: {c.filename}\n{c.content}" for c in matched_chunks])

            if len(_RAG_SEARCH_CACHE) >= _RAG_CACHE_MAX_ITEMS:
                for old_k in list(_RAG_SEARCH_CACHE.keys())[:100]:
                    _RAG_SEARCH_CACHE.pop(old_k, None)
            _RAG_SEARCH_CACHE[search_key] = (now_ts, results_text)
            return results_text
    except Exception as e:
        print(f"[RAG] Arama sirasinda hata: {e}")
        return "Bilgi bankasında arama yapılamadı."
