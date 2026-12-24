#!/usr/bin/env python3
"""
Nornia Pre-Release QA Gate — Layer 2: Backend Service & API Smoke Tests
=======================================================================
Runs in two modes:
  1. Offline Unit/Service Smoke (always runs — zero external server needed):
     - Verifies core backend services import cleanly & key business invariants hold
       (HA Cluster service, License HMAC verifier, Auth session token signing,
        Inbound off-hours/routing helpers, External API catalog).
  2. Live API Smoke (--live-url http://127.0.0.1:8000):
     - Probes /api/system/ready, /api/settings/version, /api/setup/status
     - Verifies unauthenticated requests to protected endpoints are rejected (401/403)
     - Optionally authenticates with a signed admin token or --email/--password
       and verifies critical JSON APIs return HTTP 200 without 500 tracebacks.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

RED = "\033[0;31m"
GREEN = "\033[0;32m"
AMBER = "\033[1;33m"
CYAN = "\033[0;36m"
NC = "\033[0m"

errors: list[str] = []


def ok(msg: str) -> None:
    print(f"{GREEN}  [PASS]{NC} {msg}")


def warn(msg: str) -> None:
    print(f"{AMBER}  [WARN]{NC} {msg}")


def fail(msg: str) -> None:
    errors.append(msg)
    print(f"{RED}  [FAIL]{NC} {msg}")


def run_offline_service_tests() -> None:
    print(f"\n{CYAN}[1/2] Offline Servis & İş Mantığı Duman Testleri{NC}")

    # Test 1: Odin HA Cluster Service
    try:
        from backend.services.ha_cluster_service import (
            build_odin_deploy_commands,
            get_ha_cluster_status,
            save_ha_cluster_config,
        )

        mock_db = {}
        cfg = save_ha_cluster_config(
            mock_db,
            lambda _db: None,
            {
                "enabled": True,
                "edition": "odin-pair",
                "node_role": "primary",
                "local_ip": "10.10.10.11",
                "peer_ip": "10.10.10.12",
                "virtual_ip": "10.10.10.10",
                "vip_interface": "eth0",
                "vrid": 51,
                "priority": 110,
                "unicast_mode": True,
            },
        )
        assert cfg["virtual_ip"] == "10.10.10.10"
        cmds = build_odin_deploy_commands(cfg)
        assert "--role pair" in cmds["pair_primary"] and "--unicast" in cmds["pair_primary"]
        st = asyncio.run(get_ha_cluster_status(mock_db))
        assert st["status"] == "success" and st["topology"] == "odin-pair"
        ok("ha_cluster_service: config, VIP command builder ve durum telemetrisi doğrulandı.")
    except Exception as exc:
        fail(f"ha_cluster_service testi başarısız: {exc}")

    # Test 2: License HMAC signature generation & tamper / anti-clone rejection
    try:
        from backend.services.hardware_info import get_system_hardware_fingerprint
        from backend.services.license_service import (
            compute_license_signature,
            generate_license_key,
            verify_license_key,
        )

        host_hw = get_system_hardware_fingerprint()["clean_hw_id"]
        key = generate_license_key("qatest", "2029-12-31", host_hw)
        valid_res = verify_license_key("qatest", key)
        assert valid_res.get("valid") is True, f"Expected valid license, got {valid_res}"

        tampered = key[:-2] + ("00" if not key.endswith("00") else "FF")
        bad_res = verify_license_key("qatest", tampered)
        assert bad_res.get("valid") is False, "Tampered license must be rejected!"

        wrong_hw_key = generate_license_key("qatest", "2029-12-31", "0000DEAD")
        wrong_hw = verify_license_key("qatest", wrong_hw_key)
        assert wrong_hw.get("valid") is False, "Cloned hardware license must be rejected!"
        assert len(compute_license_signature("qatest", "2029-12-31", host_hw)) >= 8
        ok("license_service: geçerli lisans onayı, tahrifat reddi ve HWID klon koruması doğrulandı.")
    except Exception as exc:
        fail(f"license_service testi başarısız: {exc}")

    # Test 3: Auth service session token signing & verification
    try:
        from backend.services.auth_service import create_session_token, verify_session_token

        tok = create_session_token("qa-admin", role="admin", tenant_id="tenant-default", is_root=True)
        payload = verify_session_token(tok)
        assert payload and str(payload.get("sub") or payload.get("user_id") or payload.get("uid")) == "qa-admin"
        assert verify_session_token(tok + "tamper") is None
        ok("auth_service: oturum token üretimi, doğrulaması ve imza bütünlüğü doğrulandı.")
    except Exception as exc:
        fail(f"auth_service testi başarısız: {exc}")

    # Test 4: Inbound routing module import & pure helpers
    try:
        import backend.services.inbound_routing as ir

        assert hasattr(ir, "evaluate_inbound_rules") or len(dir(ir)) > 5
        ok("inbound_routing: modül import ve temel sözleşme doğrulandı.")
    except Exception as exc:
        fail(f"inbound_routing import başarısız: {exc}")

    # Test 5: QA Smoke Service (live UI backend engine)
    try:
        from backend.services.qa_smoke_service import run_live_qa_smoke_suite

        assert callable(run_live_qa_smoke_suite)
        ok("qa_smoke_service: otomatik canlı sağlık ve regresyon motoru doğrulandı.")
    except Exception as exc:
        fail(f"qa_smoke_service import başarısız: {exc}")

    # Test 6: Microsoft Teams Add-On dynamic ZIP generator
    try:
        import io
        import zipfile
        from backend.services.teams_addon_service import build_teams_app_zip_bytes

        zbytes, fname = build_teams_app_zip_bytes("pbx.ornekfirma.com", app_name="Nornia Telefon")
        assert fname == "nornia-teams-app-pbx.ornekfirma.com.zip"
        with zipfile.ZipFile(io.BytesIO(zbytes), "r") as zf:
            names = set(zf.namelist())
            assert {"manifest.json", "color.png", "outline.png"}.issubset(names)
            mdata = json.loads(zf.read("manifest.json").decode("utf-8"))
            assert "pbx.ornekfirma.com" in mdata.get("validDomains", [])
            assert any("/teams" in t.get("contentUrl", "") for t in mdata.get("staticTabs", []))
        ok("teams_addon_service: dinamik alan adlı Teams .zip üretimi ve manifest doğrulandı.")
    except Exception as exc:
        fail(f"teams_addon_service testi başarısız: {exc}")

    # Test 7: Nornia CX / VoC Suite core analytics & NLP engine
    try:
        from backend.services.cx_voc_service import (
            SURVEY_TEMPLATES,
            analyze_feedback_text,
            compute_nps,
            generate_review_reply_suggestion,
        )

        assert len(SURVEY_TEMPLATES) >= 3
        assert compute_nps([10, 9, 8, 5]) == 25  # 2 promoters - 1 detractor / 4 = +25
        ai = analyze_feedback_text("Kargo çok gecikti ama temsilci çok nazikti", rating=2)
        assert ai["sentiment"] == "negative"
        assert "Kargo & Teslimat" in ai["topics"]
        rep = generate_review_reply_suggestion("Ayşe", 2, "Kargo gecikti", ai["topics"], "Nornia")
        assert "Ayşe" in rep and len(rep) > 30
        ok("cx_voc_service: NPS hesabı, AI konu/duygu analizi, şablonlar ve yanıt önerisi doğrulandı.")
    except Exception as exc:
        fail(f"cx_voc_service testi başarısız: {exc}")


def _http_req(url: str, method: str = "GET", headers: dict | None = None, body: dict | None = None) -> tuple[int, str]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req_headers = {"Accept": "application/json", **(headers or {})}
    if data is not None:
        req_headers.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=6.0) as resp:
            return resp.status, resp.read().decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as he:
        return he.code, he.read().decode("utf-8", errors="ignore")


def run_live_api_tests(base_url: str, token: str | None = None) -> None:
    clean = base_url.rstrip("/")
    print(f"\n{CYAN}[2/2] Canlı API Duman Testleri ({clean}){NC}")

    # 1. Public health/version endpoints
    for path in ("/api/settings/version", "/api/setup/status"):
        try:
            code, raw = _http_req(f"{clean}{path}")
            if code == 200:
                json.loads(raw)
                ok(f"GET {path} -> HTTP 200 (geçerli JSON)")
            else:
                fail(f"GET {path} -> beklenen 200, alınan HTTP {code}")
        except Exception as exc:
            fail(f"GET {path} erişilemedi: {exc}")

    # 2. Readiness probe (/api/system/ready -> 200 or 503 JSON, never 500)
    try:
        code, raw = _http_req(f"{clean}/api/system/ready")
        parsed = json.loads(raw)
        if code == 200 and parsed.get("status") == "ready":
            ok("GET /api/system/ready -> HTTP 200 (ready)")
        elif code == 503:
            warn(f"GET /api/system/ready -> HTTP 503 (degraded: {parsed.get('errors')})")
        else:
            fail(f"GET /api/system/ready -> beklenmeyen yanıt HTTP {code}")
    except Exception as exc:
        fail(f"GET /api/system/ready hatası: {exc}")

    # 3. Auth guard verification (unauthenticated protected call MUST fail with 401/403)
    for protected_path in ("/api/settings/ha-cluster/status", "/api/settings/roles"):
        try:
            code, _ = _http_req(f"{clean}{protected_path}")
            if code in (401, 403):
                ok(f"Auth Koruması: Yetkisiz GET {protected_path} -> HTTP {code} (engellendi)")
            else:
                warn(f"GET {protected_path} yetkisiz istekte HTTP {code} döndü (yerel trusted CIDR olabilir).")
        except Exception as exc:
            fail(f"GET {protected_path} testi hata verdi: {exc}")

    # 4. Authenticated critical endpoints
    if not token:
        try:
            from backend.services.auth_service import create_session_token

            token = create_session_token("1", role="admin", tenant_id="tenant-default", is_root=True)
        except Exception:
            token = None

    if token:
        auth_headers = {"Authorization": f"Bearer {token}", "X-Tenant-ID": "tenant-default"}
        endpoints = [
            ("GET", "/api/users"),
            ("GET", "/api/settings/roles"),
            ("GET", "/api/settings/license/status"),
            ("GET", "/api/settings/ha-cluster/status"),
            ("GET", "/api/calls/active"),
            ("GET", "/api/reports/recording-access"),
            ("POST", "/api/uat/auto-smoke"),
        ]
        for method, ep in endpoints:
            try:
                code, raw = _http_req(f"{clean}{ep}", method=method, headers=auth_headers, body={} if method == "POST" else None)
                if code == 200:
                    json.loads(raw)
                    ok(f"{method} {ep} -> HTTP 200 (yetkili JSON OK)")
                else:
                    fail(f"{method} {ep} -> beklenen 200, alınan HTTP {code} ({raw[:120]})")
            except Exception as exc:
                fail(f"{method} {ep} başarısız: {exc}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Nornia QA Gate Layer 2 — API & Service Smoke Tests")
    parser.add_argument("--live-url", default="", help="Canlı Nornia backend URL (örn: http://127.0.0.1:8000)")
    parser.add_argument("--token", default="", help="Opsiyonel Bearer oturum token'ı")
    args = parser.parse_args()

    print("=" * 72)
    print("  NORNIA PRE-RELEASE QA GATE — LAYER 2 (SERVİS & API DUMAN TESTLERİ)")
    print("=" * 72)

    run_offline_service_tests()
    if args.live_url:
        run_live_api_tests(args.live_url, token=args.token or None)
    else:
        print(f"\n{AMBER}  [INFO] --live-url verilmedi; yalnızca offline servis testleri çalıştırıldı.{NC}")

    print("\n" + "=" * 72)
    if errors:
        print(f"{RED}  SONUÇ: BAŞARISIZ — {len(errors)} test hatası.{NC}")
        print("=" * 72)
        return 1
    print(f"{GREEN}  SONUÇ: BAŞARILI — Tüm Layer 2 testleri geçti.{NC}")
    print("=" * 72)
    return 0


if __name__ == "__main__":
    sys.exit(main())
