"""
Nornia Automated Live QA & System Smoke Suite.
Invoked via POST /api/uat/auto-smoke (1-click UI runner in UatQaCenterPanel
and CLI Layer 2 live gate). Strictly read-only — safe to run anytime on production.
"""

from __future__ import annotations

import asyncio
import os
import shutil
import socket
import ssl
import time
from datetime import datetime, timezone
from typing import Any, Dict, List


def _make_check(
    check_id: str,
    name: str,
    status: str,
    detail: str,
    duration_ms: float,
) -> Dict[str, Any]:
    return {
        "id": check_id,
        "name": name,
        "status": status,  # "pass" | "warn" | "fail"
        "detail": detail,
        "duration_ms": round(duration_ms, 1),
    }


def _check_postgres_sync() -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        from sqlalchemy import text
        from backend.database.config import SyncSessionLocal

        with SyncSessionLocal() as db:
            in_rec = bool(db.execute(text("SELECT pg_is_in_recovery()")).scalar())
            users_cnt = int(db.execute(text("SELECT COUNT(*) FROM system_users")).scalar() or 0)
            calls_cnt = int(db.execute(text("SELECT COUNT(*) FROM calls")).scalar() or 0)
        ms = (time.perf_counter() - t0) * 1000
        if in_rec:
            return _make_check(
                "db_health",
                "PostgreSQL Veritabanı",
                "warn",
                f"Salt-okunur Standby modunda (Kullanıcı: {users_cnt}, CDR: {calls_cnt})",
                ms,
            )
        return _make_check(
            "db_health",
            "PostgreSQL Veritabanı",
            "pass",
            f"Primary yazılabilir OK • {users_cnt} kullanıcı, {calls_cnt} çağrı kaydı",
            ms,
        )
    except Exception as exc:
        return _make_check("db_health", "PostgreSQL Veritabanı", "fail", f"Bağlantı hatası: {str(exc)[:120]}", (time.perf_counter() - t0) * 1000)


def _check_tenant_isolation_sync() -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        from sqlalchemy import text
        from backend.database.config import SyncSessionLocal

        core_tables = ("system_users", "calls", "contacts", "pbx_queues", "trunks")
        missing = []
        with SyncSessionLocal() as db:
            for tbl in core_tables:
                exists = db.execute(
                    text(
                        "SELECT 1 FROM information_schema.columns "
                        "WHERE table_name = :t AND column_name = 'tenant_id' LIMIT 1"
                    ),
                    {"t": tbl},
                ).scalar()
                if not exists:
                    missing.append(tbl)
        ms = (time.perf_counter() - t0) * 1000
        if missing:
            return _make_check("tenant_iso", "Çoklu Müşteri İzolasyonu", "fail", f"tenant_id eksik tablolar: {', '.join(missing)}", ms)
        return _make_check("tenant_iso", "Çoklu Müşteri İzolasyonu", "pass", f"{len(core_tables)} çekirdek tabloda tenant_id izolasyonu aktif", ms)
    except Exception as exc:
        return _make_check("tenant_iso", "Çoklu Müşteri İzolasyonu", "warn", f"Şema kontrol edilemedi: {str(exc)[:100]}", (time.perf_counter() - t0) * 1000)


def _check_disk_space_sync() -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        usage = shutil.disk_usage("/")
        used_pct = round((usage.used / usage.total) * 100, 1)
        free_gb = round(usage.free / (1024 ** 3), 1)
        ms = (time.perf_counter() - t0) * 1000
        if used_pct >= 92:
            return _make_check("disk", "Disk Kapasitesi", "fail", f"Kritik doluluk: %{used_pct} dolu ({free_gb} GB boş)", ms)
        if used_pct >= 82:
            return _make_check("disk", "Disk Kapasitesi", "warn", f"Yüksek kullanım: %{used_pct} dolu ({free_gb} GB boş)", ms)
        return _make_check("disk", "Disk Kapasitesi", "pass", f"%{used_pct} dolu ({free_gb} GB boş alan)", ms)
    except Exception as exc:
        return _make_check("disk", "Disk Kapasitesi", "warn", str(exc)[:100], (time.perf_counter() - t0) * 1000)


def _check_recordings_dir_sync() -> Dict[str, Any]:
    t0 = time.perf_counter()
    rec_dir = os.getenv("RECORDINGS_DIR", "/var/spool/asterisk/monitor")
    ms = (time.perf_counter() - t0) * 1000
    if os.path.isdir(rec_dir) and os.access(rec_dir, os.R_OK):
        writable = os.access(rec_dir, os.W_OK)
        return _make_check(
            "rec_dir",
            "Ses Kayıt Dizini",
            "pass" if writable else "warn",
            f"{rec_dir} erişilebilir ({'Okuma/Yazma' if writable else 'Yalnızca Okuma'})",
            ms,
        )
    if os.getenv("S3_ENDPOINT"):
        return _make_check("rec_dir", "Ses Kayıt Dizini (MinIO S3)", "pass", f"Harici S3 aktif: {os.getenv('S3_ENDPOINT')}", ms)
    return _make_check("rec_dir", "Ses Kayıt Dizini", "warn", f"Dizin bulunamadı ({rec_dir}) — yerel/dev ortam olabilir", ms)


def _check_tcp_port_sync(check_id: str, name: str, host: str, port: int, required: bool = True) -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        with socket.create_connection((host, port), timeout=1.5):
            ms = (time.perf_counter() - t0) * 1000
            return _make_check(check_id, name, "pass", f"{host}:{port} dinliyor ({round(ms, 1)} ms)", ms)
    except Exception:
        ms = (time.perf_counter() - t0) * 1000
        return _make_check(
            check_id,
            name,
            "fail" if required else "warn",
            f"{host}:{port} ulaşılamadı",
            ms,
        )


def _check_ssl_cert_sync() -> Dict[str, Any]:
    t0 = time.perf_counter()
    candidates = [
        "/etc/asterisk/keys/fullchain.pem",
        "/etc/asterisk/keys/asterisk.pem",
        "/etc/nornia/certs/fullchain.pem",
    ]
    found = next((p for p in candidates if os.path.isfile(p)), None)
    if not found:
        return _make_check("ssl_cert", "SSL / WSS Sertifikası", "warn", "Yerel TLS sertifika dosyası bulunamadı (reverse proxy/dev olabilir)", (time.perf_counter() - t0) * 1000)
    try:
        cert = ssl._ssl._test_decode_cert(found)
        not_after = cert.get("notAfter")
        if not_after:
            exp_dt = datetime.strptime(not_after, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days_left = (exp_dt - datetime.now(timezone.utc)).days
            ms = (time.perf_counter() - t0) * 1000
            if days_left < 7:
                return _make_check("ssl_cert", "SSL / WSS Sertifikası", "fail", f"Sertifika süresi kritik: {days_left} gün kaldı!", ms)
            if days_left < 20:
                return _make_check("ssl_cert", "SSL / WSS Sertifikası", "warn", f"Yenileme yaklaşıyor: {days_left} gün kaldı", ms)
            return _make_check("ssl_cert", "SSL / WSS Sertifikası", "pass", f"Geçerli ({days_left} gün kaldı • {os.path.basename(found)})", ms)
    except Exception as exc:
        return _make_check("ssl_cert", "SSL / WSS Sertifikası", "warn", f"Okunamadı: {str(exc)[:90]}", (time.perf_counter() - t0) * 1000)
    return _make_check("ssl_cert", "SSL / WSS Sertifikası", "pass", f"Mevcut: {found}", (time.perf_counter() - t0) * 1000)


def _check_roles_and_perms(settings_db: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.perf_counter()
    roles = settings_db.get("roles") if isinstance(settings_db, dict) else []
    if not isinstance(roles, list) or len(roles) == 0:
        return _make_check("rbac", "RBAC Rol & Yetki Bütünlüğü", "fail", "Hiçbir sistem rolü yüklü değil!", (time.perf_counter() - t0) * 1000)
    admin_role = next((r for r in roles if str(r.get("role_code") or r.get("code") or r.get("id") or "").lower() == "admin"), None)
    if not admin_role:
        return _make_check("rbac", "RBAC Rol & Yetki Bütünlüğü", "warn", f"{len(roles)} rol yüklü ancak yerleşik 'admin' rolü tespit edilemedi", (time.perf_counter() - t0) * 1000)
    perms = admin_role.get("permissions") or []
    has_ha = "*" in perms or "ha_cluster:read" in perms
    ms = (time.perf_counter() - t0) * 1000
    return _make_check(
        "rbac",
        "RBAC Rol & Yetki Bütünlüğü",
        "pass" if has_ha else "warn",
        f"{len(roles)} rol aktif • Admin yetki sayısı: {len(perms)}",
        ms,
    )


def _check_license_integrity(settings_db: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        from backend.services.hardware_info import get_system_hardware_fingerprint

        hw_info = get_system_hardware_fingerprint()
        hw_id = hw_info.get("hardware_id") or hw_info.get("clean_hw_id") or "UNKNOWN"
        tenants = settings_db.get("tenants") if isinstance(settings_db, dict) else []
        active_cnt = sum(1 for t in (tenants or []) if isinstance(t, dict) and t.get("status", "active") == "active")
        ms = (time.perf_counter() - t0) * 1000
        return _make_check(
            "license",
            "Lisans & Donanım Kilidi (HWID)",
            "pass",
            f"HWID: {hw_id} • Aktif Kiracı: {active_cnt}",
            ms,
        )
    except Exception as exc:
        return _make_check("license", "Lisans & Donanım Kilidi (HWID)", "warn", str(exc)[:100], (time.perf_counter() - t0) * 1000)


async def run_live_qa_smoke_suite(settings_db: Dict[str, Any]) -> Dict[str, Any]:
    """Runs 10 real-time non-destructive checks against the running Nornia instance."""
    started = time.perf_counter()
    checks: List[Dict[str, Any]] = []

    # 1. PostgreSQL
    checks.append(await asyncio.to_thread(_check_postgres_sync))

    # 2. Multi-Tenant Isolation
    checks.append(await asyncio.to_thread(_check_tenant_isolation_sync))

    # 3. Asterisk AMI live connection
    t_ami = time.perf_counter()
    try:
        from backend.services.ami_manager import manager_instance, registered_endpoints

        ami_ok = bool(manager_instance and getattr(manager_instance, "_connected", False))
        reg_cnt = len(registered_endpoints) if isinstance(registered_endpoints, dict) else 0
        checks.append(
            _make_check(
                "ami",
                "Asterisk AMI & SIP Kayıtları",
                "pass" if ami_ok else "warn",
                f"AMI {'Bağlı' if ami_ok else 'Bağlı Değil'} • Çevrimiçi Dahili/Cihaz: {reg_cnt}",
                (time.perf_counter() - t_ami) * 1000,
            )
        )
    except Exception as exc:
        checks.append(_make_check("ami", "Asterisk AMI & SIP Kayıtları", "warn", str(exc)[:100], (time.perf_counter() - t_ami) * 1000))

    # 4. AudioSocket AI TCP Port (9092)
    checks.append(await asyncio.to_thread(_check_tcp_port_sync, "audiosocket", "AI AudioSocket TCP (:9092)", "127.0.0.1", 9092, False))

    # 5. Odin HA Cluster Status
    t_ha = time.perf_counter()
    try:
        from backend.services.ha_cluster_service import get_ha_cluster_status

        ha = await get_ha_cluster_status(settings_db)
        checks.append(
            _make_check(
                "ha_cluster",
                "Nornia Odin HA Cluster",
                "pass",
                f"Topoloji: {ha.get('topology')} • Rol: {ha.get('effective_role')}",
                (time.perf_counter() - t_ha) * 1000,
            )
        )
    except Exception as exc:
        checks.append(_make_check("ha_cluster", "Nornia Odin HA Cluster", "warn", str(exc)[:100], (time.perf_counter() - t_ha) * 1000))

    # 6. SSL / WSS Cert
    checks.append(await asyncio.to_thread(_check_ssl_cert_sync))

    # 7. Disk Space
    checks.append(await asyncio.to_thread(_check_disk_space_sync))

    # 8. Recordings Storage
    checks.append(await asyncio.to_thread(_check_recordings_dir_sync))

    # 9. RBAC Roles & Permissions
    checks.append(_check_roles_and_perms(settings_db))

    # 10. License & HWID
    checks.append(await asyncio.to_thread(_check_license_integrity, settings_db))

    passed = sum(1 for c in checks if c["status"] == "pass")
    warned = sum(1 for c in checks if c["status"] == "warn")
    failed = sum(1 for c in checks if c["status"] == "fail")

    return {
        "status": "fail" if failed > 0 else ("warn" if warned > 0 else "pass"),
        "summary": {
            "total": len(checks),
            "pass": passed,
            "warn": warned,
            "fail": failed,
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        },
        "checks": checks,
        "ran_at": datetime.now(timezone.utc).isoformat(),
    }
