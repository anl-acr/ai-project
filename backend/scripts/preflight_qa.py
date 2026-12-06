#!/usr/bin/env python3
"""
Nornia Enterprise PBX — Kurulum Öncesi Otomatik Sağlık & Regresyon QA Motoru
============================================================================
Sıfır harici Python bağımlılığı (yalnızca stdlib) ile sunucu üzerinde 60+ kritik
altyapı, güvenlik, santral, dialplan, oto-provizyon, API ve rapor kontrolünü
canlı veriye zarar vermeden çalıştırır.

Kullanım Örnekleri:
  # 1. Temel (oturumsuz + yerel port/Asterisk/Redis/güvenlik kontrolleri)
  python3 backend/scripts/preflight_qa.py

  # 2. Tam Oturumlu Derin QA (tüm ayarlar, raporlar, Error Center CRUD, logout iptal testi)
  python3 backend/scripts/preflight_qa.py --user admin --password "SIFRENIZ"

  # 3. Müşteri Teslim Raporu (.md) üretimi ile:
  python3 backend/scripts/preflight_qa.py --user admin --password "SIFRENIZ" --report /tmp/nornia_qa_raporu.md
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import shutil
import socket
import ssl
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional, Tuple


GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
CYAN = "\033[96m"
BOLD = "\033[1m"
RESET = "\033[0m"


class QAResult:
    def __init__(self, category: str, name: str, status: str, detail: str, duration_ms: int = 0):
        self.category = category
        self.name = name
        self.status = status  # PASS | FAIL | WARN | SKIP
        self.detail = detail
        self.duration_ms = duration_ms


class PreflightQA:
    def __init__(self, base_url: str, frontend_url: str, insecure_tls: bool = True, local_checks: bool = True):
        self.base_url = base_url.rstrip("/")
        self.frontend_url = frontend_url.rstrip("/")
        self.local_checks = local_checks
        self.results: List[QAResult] = []
        self.token: Optional[str] = None
        self.ssl_ctx = ssl._create_unverified_context() if insecure_tls else ssl.create_default_context()

    def add(self, category: str, name: str, status: str, detail: str, duration_ms: int = 0) -> None:
        self.results.append(QAResult(category, name, status, detail, duration_ms))
        color = GREEN if status == "PASS" else RED if status == "FAIL" else YELLOW if status == "WARN" else CYAN
        print(f"  [{color}{status:4s}{RESET}] {name} {CYAN}({duration_ms}ms){RESET} -> {detail}")

    def http_req(
        self,
        method: str,
        path_or_url: str,
        *,
        body: Optional[Dict[str, Any]] = None,
        headers: Optional[Dict[str, str]] = None,
        auth: bool = False,
        timeout: float = 8.0,
    ) -> Tuple[int, str, Dict[str, str], int]:
        url = path_or_url if path_or_url.startswith(("http://", "https://")) else f"{self.base_url}{path_or_url}"
        hdrs = {"Accept": "application/json", "User-Agent": "Nornia-Preflight-QA/1.0"}
        if auth and self.token:
            hdrs["Authorization"] = f"Bearer {self.token}"
            hdrs["X-Tenant-ID"] = "tenant-default"
        if headers:
            hdrs.update(headers)
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            hdrs["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=hdrs, method=method.upper())
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=self.ssl_ctx) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                ms = int((time.time() - t0) * 1000)
                return resp.status, raw, dict(resp.headers.items()), ms
        except urllib.error.HTTPError as he:
            raw = he.read().decode("utf-8", errors="replace") if he.fp else ""
            ms = int((time.time() - t0) * 1000)
            return he.code, raw, dict(he.headers.items()) if he.headers else {}, ms
        except Exception as exc:
            ms = int((time.time() - t0) * 1000)
            return 0, str(exc), {}, ms

    def check_tcp_port(self, category: str, name: str, host: str, port: int) -> None:
        t0 = time.time()
        try:
            with socket.create_connection((host, port), timeout=2.0):
                self.add(category, name, "PASS", f"{host}:{port} açık", int((time.time() - t0) * 1000))
        except Exception as e:
            self.add(category, name, "FAIL", f"{host}:{port} erişilemiyor ({e})", int((time.time() - t0) * 1000))

    # ------------------------------------------------------------------
    # 1. ALTYAPI, PORTLAR, REDIS & ASTERISK
    # ------------------------------------------------------------------
    def run_infra_checks(self) -> None:
        cat = "1. Altyapı & Servisler"
        print(f"\n{BOLD}=== {cat} ==={RESET}")

        code, body, _, ms = self.http_req("GET", "/api/version")
        if code == 200:
            try:
                v = json.loads(body)
                self.add(cat, "Backend Sürüm (/api/version)", "PASS", f"{v.get('version')} ({v.get('commit_hash', '-')})", ms)
            except Exception:
                self.add(cat, "Backend Sürüm (/api/version)", "FAIL", "Geçersiz JSON yanıtı", ms)
        else:
            self.add(cat, "Backend Sürüm (/api/version)", "FAIL", f"HTTP {code}: {body[:120]}", ms)

        code, body, _, ms = self.http_req("GET", "/api/system/health")
        self.add(cat, "Sistem Sağlığı (/api/system/health)", "PASS" if code == 200 else "FAIL", f"HTTP {code}", ms)

        code, body, _, ms = self.http_req("GET", "/api/metrics")
        if code == 200 and "nornia_redis_connected" in body:
            redis_up = "nornia_redis_connected 1" in body
            self.add(
                cat,
                "Prometheus /api/metrics & Redis Durumu",
                "PASS" if redis_up else "WARN",
                "Redis BAĞLI (nornia_redis_connected=1)" if redis_up else "Metrikler açık ama Redis pasif (RAM fallback aktif)",
                ms,
            )
        else:
            self.add(cat, "Prometheus /api/metrics", "FAIL", f"HTTP {code}: {body[:120]}", ms)

        code, body, _, ms = self.http_req("GET", f"{self.frontend_url}/login")
        self.add(
            cat,
            "Frontend Web Arayüzü (/login)",
            "PASS" if code in (200, 307, 308) else "FAIL",
            f"HTTP {code} ({self.frontend_url})",
            ms,
        )

        if self.local_checks:
            self.check_tcp_port(cat, "FastAPI Backend Portu (8000)", "127.0.0.1", 8000)
            self.check_tcp_port(cat, "AudioSocket AI Ses Portu (9092)", "127.0.0.1", 9092)
            self.check_tcp_port(cat, "Asterisk AMI Portu (5038)", "127.0.0.1", 5038)
            # Detect PostgreSQL port dynamically (5432 native or 5444 Docker)
            pg_port = None
            for cand_pg in (5432, 5444):
                try:
                    with socket.create_connection(("127.0.0.1", cand_pg), timeout=1.0):
                        pg_port = cand_pg
                        break
                except Exception:
                    pass
            if pg_port:
                self.add(cat, f"PostgreSQL Portu ({pg_port})", "PASS", f"127.0.0.1:{pg_port} açık")
            else:
                self.add(cat, "PostgreSQL Portu (5432/5444)", "FAIL", "127.0.0.1:5432 ve 5444 erişilemiyor")
            self.check_tcp_port(cat, "Redis Portu (6379)", "127.0.0.1", 6379)

            # Disk headroom check
            try:
                du = shutil.disk_usage("/")
                free_pct = round((du.free / du.total) * 100, 1)
                free_gb = round(du.free / (1024 ** 3), 1)
                st = "PASS" if free_pct >= 15 else ("WARN" if free_pct >= 8 else "FAIL")
                self.add(cat, "Disk Doluluk Durumu (/)", st, f"Boş: {free_gb} GB (%{free_pct})")
            except Exception:
                pass

            # Asterisk live checks if asterisk binary exists
            if shutil.which("asterisk"):
                t0 = time.time()
                p = subprocess.run(["asterisk", "-rx", "core show uptime"], capture_output=True, text=True, timeout=4)
                ms = int((time.time() - t0) * 1000)
                if p.returncode == 0 and "System uptime" in p.stdout:
                    first_line = p.stdout.strip().splitlines()[0]
                    self.add(cat, "Asterisk Çekirdek Çalışma Durumu", "PASS", first_line, ms)
                else:
                    self.add(cat, "Asterisk Çekirdek Çalışma Durumu", "FAIL", (p.stderr or p.stdout).strip()[:120], ms)

                p_reg = subprocess.run(["asterisk", "-rx", "pjsip show registrations"], capture_output=True, text=True, timeout=4)
                if p_reg.returncode == 0:
                    reg_ok = "Registered" in p_reg.stdout
                    reg_none = "No objects found" in p_reg.stdout
                    self.add(
                        cat,
                        "PJSIP Dış Hat (Trunk) Kayıtları",
                        "PASS" if reg_ok else "WARN",
                        "En az 1 SIP Trunk Registered" if reg_ok else ("Kayıtlı trunk yok" if reg_none else "Trunk Registered görünmüyor — kontrol edin"),
                    )

                p_sip = subprocess.run(["asterisk", "-rx", "sip show peers"], capture_output=True, text=True, timeout=4)
                if p_sip.returncode == 0:
                    ok_cnt = p_sip.stdout.count("OK (")
                    self.add(cat, "chan_sip (5160 Cisco/Legacy) Durumu", "PASS", f"{ok_cnt} aktif/OK peer bulundu")

                # Check Asterisk WSS certificate file permissions
                cert_fp = "/etc/asterisk/keys/asterisk.pem"
                if os.path.exists(cert_fp):
                    mode = oct(os.stat(cert_fp).st_mode)[-3:]
                    readable = int(mode[-1]) >= 4
                    self.add(
                        cat,
                        "Asterisk WSS Sertifika İzni (asterisk.pem)",
                        "PASS" if readable else "WARN",
                        f"chmod {mode}" + ("" if readable else " (non-root Asterisk okuyamayabilir -> chmod 644 önerilir)"),
                    )

    # ------------------------------------------------------------------
    # 2. ZERO-TRUST GÜVENLİK & OTURUM İPTAL TESTLERİ
    # ------------------------------------------------------------------
    def run_security_checks(self, username: Optional[str], password: Optional[str]) -> None:
        cat = "2. Güvenlik & Kimlik Doğrulama"
        print(f"\n{BOLD}=== {cat} ==={RESET}")

        unauth_targets = [
            ("GET", "/api/settings/users", "Oturumsuz Kullanıcı Listesi Engeli"),
            ("GET", "/api/auth/setup_2fa/admin", "Oturumsuz 2FA Secret Okuma Engeli (v3.14)"),
            ("GET", "/api/auth/setup_2fa/admin?reset=true", "Oturumsuz 2FA Reset Engeli (v3.14)"),
            ("POST", "/api/auth/2fa/send-email-otp", "Oturumsuz E-Posta OTP Yönlendirme Engeli (v3.14)"),
            ("POST", "/api/auth/2fa/send-whatsapp-otp", "Oturumsuz WhatsApp OTP Yönlendirme Engeli (v3.14)"),
            ("POST", "/api/auth/verify_2fa", "Oturumsuz 2FA Doğrulama Engeli (v3.14)"),
            ("GET", "/api/settings/ras/status", "Oturumsuz RAS Tünel Bilgisi Engeli"),
            ("GET", "/api/federation/sites", "Oturumsuz Federation Listesi Engeli"),
            ("GET", "/api/system/rate-limit/config", "Oturumsuz Rate Limit Config Engeli"),
            ("GET", "/api/system/errors", "Oturumsuz Error Center Erişim Engeli"),
        ]
        for meth, path, label in unauth_targets:
            body = {"user_id": "admin", "email": "attacker@evil.invalid", "phone": "+905001112233", "code": "000000"} if meth == "POST" else None
            code, raw, _, ms = self.http_req(meth, path, body=body, auth=False)
            ok = code in (401, 403)
            self.add(cat, label, "PASS" if ok else "FAIL", f"HTTP {code} (beklenen 401/403)", ms)

        # Dialplan loopback endpoints (must not 500 or be shadowed!)
        if self.local_checks:
            code, raw, _, ms = self.http_req("GET", "/api/subscriber/resolve_forwarding?extension=1000")
            ok_fwd = code == 200 and (raw.startswith("ALLOW") or raw.startswith("DENY") or ":" in raw)
            self.add(cat, "Dialplan Yönlendirme Çözücü (resolve_forwarding)", "PASS" if ok_fwd else "FAIL", f"HTTP {code} -> {raw.strip()[:60]}", ms)

            code, raw, _, ms = self.http_req("GET", "/api/calls/resolve_chanspy?caller=1000&exten=1001&mode=listen")
            not_shadowed = code == 200 and "Call not found" not in raw
            self.add(cat, "Dialplan ChanSpy Route (gölgelenme testi)", "PASS" if not_shadowed else "FAIL", f"HTTP {code} -> {raw.strip()[:60]}", ms)

        if not (username and password):
            self.add(cat, "Oturumlu Derin Testler", "SKIP", "--user ve --password verilmedi; yalnızca oturumsuz testler koşuldu")
            return

        # Login #1 -> test Logout JTI revocation!
        code, raw, _, ms = self.http_req("POST", "/api/auth/login", body={"username": username, "password": password})
        if code != 200:
            self.add(cat, "Yönetici Girişi (/api/auth/login)", "FAIL", f"HTTP {code}: {raw[:140]}", ms)
            return
        data = json.loads(raw)
        if data.get("requires2fa"):
            self.add(cat, "Yönetici Girişi (/api/auth/login)", "WARN", "Bu hesapta 2FA aktif — otomatik oturum testi için 2FA'sız test hesabı veya --token kullanın", ms)
            return
        tok1 = data.get("access_token")
        if not tok1:
            self.add(cat, "Yönetici Girişi (/api/auth/login)", "FAIL", "access_token dönmedi", ms)
            return
        self.token = tok1
        self.add(cat, "Yönetici Girişi (/api/auth/login)", "PASS", f"NSESS token alındı ({username})", ms)

        # Verify Logout immediately revokes NSESS token on server!
        code_lo, _, _, ms_lo = self.http_req("POST", "/api/auth/logout", auth=True)
        code_reuse, _, _, ms_re = self.http_req("GET", "/api/settings/users", auth=True)
        if code_lo == 200 and code_reuse == 401:
            self.add(cat, "Logout Sonrası Eski Token İptali (jti denylist)", "PASS", "Logout sonrası eski NSESS anında 401 ile reddedildi", ms_lo + ms_re)
        else:
            self.add(cat, "Logout Sonrası Eski Token İptali (jti denylist)", "FAIL", f"logout={code_lo}, reuse={code_reuse} (401 olmalı)", ms_lo + ms_re)

        # Login #2 for remaining authenticated API checks
        code2, raw2, _, ms2 = self.http_req("POST", "/api/auth/login", body={"username": username, "password": password})
        if code2 == 200:
            self.token = json.loads(raw2).get("access_token")

    # ------------------------------------------------------------------
    # 3. RATE LIMIT & ERROR CENTER END-TO-END CRUD
    # ------------------------------------------------------------------
    def run_observability_checks(self) -> None:
        if not self.token:
            return
        cat = "3. Rate Limit & Merkezi Hata Yönetimi"
        print(f"\n{BOLD}=== {cat} ==={RESET}")

        code, raw, _, ms = self.http_req("GET", "/api/system/rate-limit/config", auth=True)
        if code == 200:
            d = json.loads(raw)
            cfg = d.get("config") or {}
            tel = d.get("telemetry") or {}
            self.add(
                cat,
                "Rate Limit Konfigürasyon & Telemetri",
                "PASS" if cfg.get("enabled") else "WARN",
                f"enabled={cfg.get('enabled')}, limit={cfg.get('default_requests_per_minute')}/dk, karantina={len(tel.get('blocked_ips') or [])}",
                ms,
            )
        else:
            self.add(cat, "Rate Limit Konfigürasyon", "FAIL", f"HTTP {code}", ms)

        # Dry-run simulator test
        code, raw, _, ms = self.http_req(
            "POST",
            "/api/system/rate-limit/test",
            body={"path": "/api/auth/login", "method": "POST", "client_ip": "203.0.113.55"},
            auth=True,
        )
        sim_ok = code == 200 and (json.loads(raw).get("simulation") or {}).get("rule_id") == "rule-auth-strict"
        self.add(cat, "Rate Limit Kural Simülatörü (/api/auth/login)", "PASS" if sim_ok else "FAIL", f"HTTP {code}", ms)

        code, raw, _, ms = self.http_req(
            "POST",
            "/api/system/rate-limit/test",
            body={"path": "/api/calls/register", "method": "POST", "client_ip": "203.0.113.55"},
            auth=True,
        )
        ex_ok = code == 200 and (json.loads(raw).get("simulation") or {}).get("action") == "exempt"
        self.add(cat, "Rate Limit Asterisk Muafiyet Testi (/api/calls/register)", "PASS" if ex_ok else "FAIL", f"HTTP {code}", ms)

        # Error Center full CRUD lifecycle (Create test -> Read -> Resolve -> Delete cleanup)
        code_c, raw_c, _, ms_c = self.http_req("POST", "/api/system/errors/test", auth=True)
        if code_c == 200:
            item = json.loads(raw_c).get("item") or {}
            eid = item.get("id")
            code_g, _, _, _ = self.http_req("GET", f"/api/system/errors/{eid}", auth=True)
            code_p, _, _, _ = self.http_req("PATCH", f"/api/system/errors/{eid}", body={"status": "resolved", "resolution_note": "Preflight QA otomatik doğrulama"}, auth=True)
            code_d, _, _, _ = self.http_req("DELETE", f"/api/system/errors/{eid}", auth=True)
            crud_ok = all(c == 200 for c in (code_g, code_p, code_d))
            self.add(cat, "Error Center Uçtan Uca CRUD (Oluştur->Oku->Çöz->Sil)", "PASS" if crud_ok else "FAIL", f"id={eid} G={code_g} P={code_p} D={code_d}", ms_c)
        else:
            self.add(cat, "Error Center Test Kaydı", "FAIL", f"HTTP {code_c}: {raw_c[:120]}", ms_c)

        # Check if any open critical errors currently exist
        code_o, raw_o, _, ms_o = self.http_req("GET", "/api/system/errors?status=open", auth=True)
        if code_o == 200:
            s = json.loads(raw_o).get("summary") or {}
            crit = int(s.get("critical_open_count") or 0)
            opn = int(s.get("open_count") or 0)
            self.add(
                cat,
                "Mevcut Açık Sistem Hataları Taraması",
                "PASS" if crit == 0 else "WARN",
                f"Açık hata grubu: {opn}, Kritik açık: {crit}",
                ms_o,
            )

    # ------------------------------------------------------------------
    # 4. TÜM SANTRAL, AYAR, OMNICHANNEL & RAPOR API TARAMASI (500 AVI)
    # ------------------------------------------------------------------
    def run_api_sweep(self) -> None:
        if not self.token:
            return
        cat = "4. Tüm Modül API Sağlık Taraması (0x500)"
        print(f"\n{BOLD}=== {cat} ==={RESET}")

        endpoints = [
            ("Santral (PBX) Ayarları", "/api/settings/pbx"),
            ("NAT & Dış IP Ayarları", "/api/settings/nat"),
            ("Dış Hatlar (SIP Trunk Durumu)", "/api/settings/trunks/status"),
            ("Kullanıcılar & Dahililer", "/api/settings/users"),
            ("Roller & Yetkiler", "/api/settings/roles"),
            ("ACD Kuyruklar", "/api/settings/queues"),
            ("Çalma Grupları", "/api/settings/ring-groups"),
            ("Gelen Arama Kuralları", "/api/settings/inbound_rules"),
            ("Giden Arama Kuralları", "/api/settings/outbound_rules"),
            ("Arama Akışları (CallFlow)", "/api/settings/call-flow/workflows"),
            ("Mesai Saatleri & Tatiller", "/api/settings/work-hours"),
            ("Numara Planı", "/api/settings/numbering-plan"),
            ("Anonslar", "/api/settings/announcements"),
            ("Mola Tanımları", "/api/settings/breaks"),
            ("Oto-Provizyon Cihaz Listesi", "/api/settings/autoprovision"),
            ("TFTP Kök Dizini", "/api/settings/autoprovision/tftp-directory"),
            ("TFTP Canlı Logları", "/api/settings/autoprovision/tftp-logs"),
            ("Konferans Odaları", "/api/settings/conferences"),
            ("Hızlı Arama (Speed Dial)", "/api/settings/speed_dials"),
            ("Yapay Zeka Temsilcileri", "/api/settings/ai-agents"),
            ("Kanal Entegrasyonları (WA/TG/Meta)", "/api/settings/channels"),
            ("Omnichannel CSAT", "/api/settings/omnichannel-csat"),
            ("CRM Entegrasyonları", "/api/settings/crm-integrations"),
            ("Özel API Canlı Logları", "/api/settings/custom-apis/logs"),
            ("Dış Arama (Dialer) Kampanyaları", "/api/settings/dialer/campaigns"),
            ("Zamanlanmış Raporlar", "/api/settings/scheduled-reports"),
            ("Otel & PMS Ayarları", "/api/hotel/config"),
            ("Multi-Site Federation", "/api/federation/sites"),
            ("Nornia Connect RAS Durumu", "/api/settings/ras/status"),
            ("Lisans Durumu", "/api/settings/license/status"),
            ("Müşteri (Tenant) Listesi", "/api/settings/tenants"),
            ("Mobil Push Gateway Ayarları", "/api/system/mobile-push/config"),
            ("Çağrı Kayıtları (CDR)", "/api/calls"),
            ("Rehber", "/api/contacts"),
            ("Kara Liste", "/api/blacklist"),
            ("Randevu Takvimi", "/api/appointments"),
            ("Omnichannel Sohbetler", "/api/omnichannel/chats"),
            ("QA Kalite Soruları", "/api/qa/questions"),
            ("Sistem Logları", "/api/system/logs"),
            ("Rapor: Mola & Puantaj", "/api/reports/enterprise/breaks-attendance"),
            ("Rapor: Kuyruk SLA", "/api/reports/enterprise/queue-sla"),
            ("Rapor: VoIP Ses Kalitesi (MOS)", "/api/reports/enterprise/voip-quality"),
            ("Rapor: Sesli Posta (Voicemail)", "/api/reports/enterprise/voicemail"),
            ("Rapor: Konferans Kullanımı", "/api/reports/enterprise/conferences"),
            ("Rapor: Karaliste & Güvenlik", "/api/reports/enterprise/blacklist-security"),
        ]

        for label, ep in endpoints:
            code, raw, _, ms = self.http_req("GET", ep, auth=True, timeout=10.0)
            if code == 200:
                self.add(cat, label, "PASS", f"HTTP 200 ({len(raw)} B)", ms)
            elif code == 403:
                self.add(cat, label, "WARN", f"HTTP 403 (Yetki/Lisans kısıtı)", ms)
            else:
                self.add(cat, label, "FAIL", f"HTTP {code}: {raw[:110]}", ms)

    def summarize(self, report_path: Optional[str] = None) -> int:
        passed = sum(1 for r in self.results if r.status == "PASS")
        failed = sum(1 for r in self.results if r.status == "FAIL")
        warned = sum(1 for r in self.results if r.status == "WARN")
        skipped = sum(1 for r in self.results if r.status == "SKIP")
        total = len(self.results)

        print(f"\n{BOLD}============================================================{RESET}")
        print(
            f"{BOLD}ÖZET:{RESET} Toplam={total} | "
            f"{GREEN}PASS={passed}{RESET} | {RED}FAIL={failed}{RESET} | "
            f"{YELLOW}WARN={warned}{RESET} | {CYAN}SKIP={skipped}{RESET}"
        )
        print(f"{BOLD}============================================================{RESET}")

        if report_path:
            lines = [
                f"# Nornia PBX — Kurulum Öncesi Otomatik QA Raporu",
                f"- **Tarih:** {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
                f"- **Hedef API:** `{self.base_url}`",
                f"- **Sonuç:** PASS={passed} / FAIL={failed} / WARN={warned} / SKIP={skipped}",
                "",
                "| Kategori | Kontrol | Durum | Süre | Detay |",
                "|---|---|---|---|---|",
            ]
            for r in self.results:
                icon = "✅" if r.status == "PASS" else "❌" if r.status == "FAIL" else "⚠️" if r.status == "WARN" else "⏭️"
                det = r.detail.replace("|", "\\|").replace("\n", " ")
                lines.append(f"| {r.category} | {r.name} | {icon} {r.status} | {r.duration_ms}ms | {det} |")
            with open(report_path, "w", encoding="utf-8") as f:
                f.write("\n".join(lines) + "\n")
            print(f"\nRapor kaydedildi: {report_path}")

        return 0 if failed == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Nornia PBX Kurulum Öncesi Otomatik QA Motoru")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="Backend API URL (varsayılan: http://127.0.0.1:8000)")
    parser.add_argument("--frontend-url", default="http://127.0.0.1:3000", help="Frontend URL (varsayılan: http://127.0.0.1:3000)")
    parser.add_argument("--user", default="", help="Admin kullanıcı adı / e-posta")
    parser.add_argument("--password", default="", help="Admin şifresi")
    parser.add_argument("--token", default="", help="Hazır NSESS Bearer token (2FA aktif hesaplar için)")
    parser.add_argument("--remote", action="store_true", help="Yerel port ve asterisk CLI kontrollerini atla")
    parser.add_argument("--report", default="", help="Markdown rapor çıktı dosya yolu (örn. /tmp/qa_raporu.md)")
    args = parser.parse_args()

    qa = PreflightQA(
        base_url=args.base_url,
        frontend_url=args.frontend_url,
        local_checks=not args.remote,
    )
    if args.token:
        qa.token = args.token.strip()

    qa.run_infra_checks()
    qa.run_security_checks(args.user or None, args.password or None)
    qa.run_observability_checks()
    qa.run_api_sweep()
    return qa.summarize(report_path=args.report or None)


if __name__ == "__main__":
    sys.exit(main())
