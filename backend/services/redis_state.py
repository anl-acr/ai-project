"""
Nornia Enterprise Shared State Adapter (Redis + Seamless In-Memory Fallback).

When `REDIS_URL` is configured (e.g. `redis://:pass@127.0.0.1:6379/0`) and the
`redis` Python package is available, security-critical ephemeral state (session
revocation denylist, OIDC/SAML SSO states, login brute-force counters, and API
rate-limit sliding windows / IP quarantines) is stored in Redis so multiple
backend replicas behind HAProxy share one consistent state.

When `REDIS_URL` is unset or Redis is temporarily unreachable, all helpers
fall back transparently to thread-safe process-local memory without crashing.
"""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from typing import Any, Dict, Optional

_LOCK = threading.Lock()
_LOCAL_KV: Dict[str, tuple[float, str]] = {}
_REDIS_CLIENT = None
_REDIS_INIT_DONE = False
_REDIS_LAST_ERR_TS = 0.0
_KEY_PREFIX = "nornia:sec:"


def _get_redis():
    global _REDIS_CLIENT, _REDIS_INIT_DONE, _REDIS_LAST_ERR_TS
    url = (os.getenv("REDIS_URL") or "").strip()
    if not url:
        return None
    if _REDIS_CLIENT is not None:
        return _REDIS_CLIENT
    now = time.time()
    if _REDIS_INIT_DONE and (now - _REDIS_LAST_ERR_TS < 30.0):
        return None
    _REDIS_INIT_DONE = True
    try:
        import redis  # type: ignore

        client = redis.Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=1.5,
            socket_timeout=1.5,
            health_check_interval=30,
        )
        client.ping()
        _REDIS_CLIENT = client
        return _REDIS_CLIENT
    except Exception as e:
        _REDIS_LAST_ERR_TS = now
        print(f"[RedisState] Falling back to in-memory store: {e}")
        return None


def is_redis_active() -> bool:
    r = _get_redis()
    if r is None:
        return False
    try:
        return bool(r.ping())
    except Exception:
        return False


def _prune_local_locked(now: float) -> None:
    if len(_LOCAL_KV) > 4000:
        expired = [k for k, (exp, _) in _LOCAL_KV.items() if exp <= now]
        for k in expired:
            _LOCAL_KV.pop(k, None)


def kv_set(key: str, value: Any, ttl_seconds: int) -> None:
    full_key = _KEY_PREFIX + key
    ttl = max(1, int(ttl_seconds))
    raw = json.dumps(value, separators=(",", ":"), ensure_ascii=False)
    r = _get_redis()
    if r is not None:
        try:
            r.setex(full_key, ttl, raw)
            return
        except Exception:
            pass
    now = time.time()
    with _LOCK:
        _prune_local_locked(now)
        _LOCAL_KV[full_key] = (now + ttl, raw)


def kv_get(key: str) -> Optional[Any]:
    full_key = _KEY_PREFIX + key
    r = _get_redis()
    if r is not None:
        try:
            val = r.get(full_key)
            return json.loads(val) if val is not None else None
        except Exception:
            pass
    now = time.time()
    with _LOCK:
        entry = _LOCAL_KV.get(full_key)
        if not entry:
            return None
        exp, raw = entry
        if exp <= now:
            _LOCAL_KV.pop(full_key, None)
            return None
        try:
            return json.loads(raw)
        except Exception:
            return None


def kv_pop(key: str) -> Optional[Any]:
    """Atomically reads and deletes a one-time key (OIDC state, SSO code, etc.)."""
    full_key = _KEY_PREFIX + key
    r = _get_redis()
    if r is not None:
        try:
            pipe = r.pipeline()
            pipe.get(full_key)
            pipe.delete(full_key)
            res = pipe.execute()
            val = res[0] if res else None
            return json.loads(val) if val is not None else None
        except Exception:
            pass
    now = time.time()
    with _LOCK:
        entry = _LOCAL_KV.pop(full_key, None)
        if not entry:
            return None
        exp, raw = entry
        if exp <= now:
            return None
        try:
            return json.loads(raw)
        except Exception:
            return None


def kv_exists(key: str) -> bool:
    full_key = _KEY_PREFIX + key
    r = _get_redis()
    if r is not None:
        try:
            return bool(r.exists(full_key))
        except Exception:
            pass
    now = time.time()
    with _LOCK:
        entry = _LOCAL_KV.get(full_key)
        if not entry:
            return False
        if entry[0] <= now:
            _LOCAL_KV.pop(full_key, None)
            return False
        return True


def kv_delete(key: str) -> bool:
    full_key = _KEY_PREFIX + key
    r = _get_redis()
    if r is not None:
        try:
            return bool(r.delete(full_key))
        except Exception:
            pass
    with _LOCK:
        return _LOCAL_KV.pop(full_key, None) is not None


def sliding_window_hit(bucket_key: str, window_seconds: int, limit: int) -> Optional[tuple[bool, int, int]]:
    """
    If Redis is active, executes an atomic sliding-window counter via Sorted Set.
    Returns `(allowed, current_count, retry_after_seconds)` or `None` if Redis is unavailable
    (signaling caller to use local in-memory sliding window).
    """
    r = _get_redis()
    if r is None:
        return None
    full_key = f"{_KEY_PREFIX}rl:{bucket_key}"
    now = time.time()
    cutoff = now - float(window_seconds)
    try:
        pipe = r.pipeline()
        pipe.zremrangebyscore(full_key, 0, cutoff)
        pipe.zcard(full_key)
        pipe.zrange(full_key, 0, 0, withscores=True)
        _, count, oldest = pipe.execute()
        count_int = int(count or 0)
        if count_int >= int(limit):
            oldest_ts = float(oldest[0][1]) if oldest else now
            retry_after = max(1, int(window_seconds - (now - oldest_ts)) + 1)
            return (False, count_int, retry_after)
        member = f"{now:.6f}:{uuid.uuid4().hex[:6]}"
        pipe2 = r.pipeline()
        pipe2.zadd(full_key, {member: now})
        pipe2.expire(full_key, max(2, int(window_seconds) + 5))
        pipe2.execute()
        return (True, count_int + 1, 0)
    except Exception:
        return None
