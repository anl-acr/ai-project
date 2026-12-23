import React, { useState, useEffect, useCallback } from "react";
import Head from "next/head";
import dynamic from "next/dynamic";
import {
  Phone,
  PhoneMissed,
  History,
  BookOpen,
  LogOut,
  ExternalLink,
  Lock,
  User,
  AlertTriangle,
  Wifi
} from "lucide-react";
import { useTheme } from "../utils/theme";
import { getBackendHost } from "../utils/apiHost";
import { webphoneManager } from "../utils/webphoneManager";

const AgentWebphoneTab = dynamic(() => import("../components/callcenter/tabs/AgentWebphoneTab"), { ssr: false });
const AgentMissedCallsTab = dynamic(() => import("../components/callcenter/tabs/AgentMissedCallsTab"), { ssr: false });
const AgentHistoryTab = dynamic(() => import("../components/callcenter/tabs/AgentHistoryTab"), { ssr: false });
const AgentDirectoryTab = dynamic(() => import("../components/callcenter/tabs/AgentDirectoryTab"), { ssr: false });

export default function TeamsEmbeddedSoftphonePage() {
  const { bg, hover, text, lightBg, lightText, borderLight } = useTheme();
  const backendHost = getBackendHost();

  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [activeView, setActiveView] = useState("webphone"); // webphone | missed | history | contacts
  const [pendingDial, setPendingDial] = useState("");
  const [wpRegistered, setWpRegistered] = useState(false);

  // Embedded login state (stays inside /teams iframe — never redirects to /login)
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Sync Teams theme (?theme=dark|default|contrast) & initial tab (?view=webphone|missed|contacts)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const params = new URLSearchParams(window.location.search);
      const viewParam = (params.get("view") || "").toLowerCase();
      if (["webphone", "missed", "history", "contacts"].includes(viewParam)) {
        setActiveView(viewParam);
      }
      const dialParam = (params.get("dial") || "").trim();
      if (dialParam) {
        setPendingDial(dialParam);
        setActiveView("webphone");
      }
      const teamsTheme = (params.get("theme") || "").toLowerCase();
      const prefersDark =
        teamsTheme === "dark" ||
        teamsTheme === "contrast" ||
        (!teamsTheme && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (prefersDark) {
        document.documentElement.classList.add("dark");
      } else if (teamsTheme === "default") {
        document.documentElement.classList.remove("dark");
      }
    } catch (_) {}
  }, []);

  // Track WebPhone SIP registration state
  useEffect(() => {
    const syncWp = () => {
      try {
        const st = webphoneManager.getState();
        setWpRegistered(Boolean(st?.isRegistered));
      } catch (_) {}
    };
    syncWp();
    const unsub = webphoneManager.subscribe ? webphoneManager.subscribe(syncWp) : null;
    const timer = setInterval(syncWp, 2500);
    return () => {
      if (typeof unsub === "function") unsub();
      clearInterval(timer);
    };
  }, []);

  const hydrateSession = useCallback(async () => {
    if (typeof window === "undefined") return;
    setAuthChecking(true);
    try {
      const proto = window.location.protocol || "https:";
      const res = await fetch(`${proto}//${backendHost}/api/auth/me`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const userObj = data?.user || data;
        if (userObj && (userObj.id || userObj.extension || userObj.username)) {
          setCurrentUser(userObj);
          try {
            localStorage.setItem("current_user_id", String(userObj.id || userObj.extension));
            localStorage.setItem("aida_user", JSON.stringify(userObj));
          } catch (_) {}
          setAuthChecking(false);
          return;
        }
      }
    } catch (_) {}
    setCurrentUser(null);
    setAuthChecking(false);
  }, [backendHost]);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const handleEmbeddedLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    if (!loginUsername.trim() || !loginPassword) {
      setLoginError("Kullanıcı adı / dahili ve şifre gereklidir.");
      return;
    }
    setLoginBusy(true);
    try {
      const proto = window.location.protocol || "https:";
      const res = await fetch(`${proto}//${backendHost}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || data.message || "Giriş başarısız. Bilgilerinizi kontrol edin.");
      }
      if (data.requires_2fa) {
        setLoginError("2FA doğrulaması aktif. Lütfen tam Nornia portalından giriş yapın.");
        return;
      }
      const userObj = data.user || data;
      if (data.token) {
        try {
          localStorage.setItem("nornia_session_token", data.token);
          sessionStorage.setItem("nornia_session_token", data.token);
        } catch (_) {}
      }
      if (userObj) {
        try {
          localStorage.setItem("current_user_id", String(userObj.id || userObj.extension));
          localStorage.setItem("aida_user", JSON.stringify(userObj));
        } catch (_) {}
        setCurrentUser(userObj);
      } else {
        await hydrateSession();
      }
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      const proto = window.location.protocol || "https:";
      if (currentUser?.extension) {
        await fetch(`${proto}//${backendHost}/api/webrtc/unregister_notify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ extension: currentUser.extension })
        }).catch(() => {});
      }
      await fetch(`${proto}//${backendHost}/api/auth/logout`, {
        method: "POST",
        credentials: "include"
      }).catch(() => {});
    } catch (_) {}
    try {
      localStorage.removeItem("nornia_session_token");
      sessionStorage.removeItem("nornia_session_token");
      localStorage.removeItem("current_user_id");
      localStorage.removeItem("aida_user");
    } catch (_) {}
    setCurrentUser(null);
  };

  const navItems = [
    { id: "webphone", label: "Web Telefon", icon: Phone },
    { id: "missed", label: "Kayıp Çağrı", icon: PhoneMissed },
    { id: "history", label: "Çağrı Geçmişi", icon: History },
    { id: "contacts", label: "Rehber", icon: BookOpen }
  ];

  return (
    <>
      <Head>
        <title>Nornia Telefon — Microsoft Teams</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        {authChecking ? (
          <div className="flex-1 flex items-center justify-center p-8 text-xs font-bold text-slate-500">
            Nornia Microsoft Teams oturumu kontrol ediliyor...
          </div>
        ) : !currentUser ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5">
              <div className="flex items-center gap-3">
                <img src="/logo-icon.png" alt="Nornia" className="w-10 h-10 rounded-xl" />
                <div>
                  <h1 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                    Nornia Telefon
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Microsoft Teams Kurumsal WebRTC Eklentisi
                  </p>
                </div>
              </div>

              {loginError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleEmbeddedLogin} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    E-Posta veya Dahili Numara
                  </label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="1000 veya ad@firma.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Şifre
                  </label>
                  <div className="relative">
                    <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginBusy}
                  className={`w-full py-2.5 rounded-xl text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${bg} ${hover}`}
                >
                  {loginBusy ? "Bağlanıyor..." : "Nornia Hesabıyla Giriş Yap"}
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
                <span>Sıfır SBC • Doğrudan WebRTC</span>
                <a
                  href="/?tab=cagri-merkezi"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 font-bold hover:underline ${text}`}
                >
                  <span>Tam Panel</span>
                  <ExternalLink size={11} />
                </a>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Compact Teams-Native Top Bar */}
            <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img src="/logo-icon.png" alt="Nornia" className="w-7 h-7 rounded-lg" />
                <div className="leading-tight">
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{currentUser.full_name || currentUser.username}</span>
                    {currentUser.extension && (
                      <span className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${lightBg} ${lightText}`}>
                        {currentUser.extension}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                    <Wifi size={10} className={wpRegistered ? "text-emerald-500" : "text-amber-500"} />
                    <span>{wpRegistered ? "WebRTC Çevrimiçi" : "WebRTC Hazırlanıyor"}</span>
                  </div>
                </div>
              </div>

              <nav className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
                {navItems.map((it) => {
                  const Icon = it.icon;
                  const active = activeView === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setActiveView(it.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? `${bg} text-white shadow-sm`
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <Icon size={13} />
                      <span className="hidden sm:inline">{it.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-1.5">
                <a
                  href="/?tab=cagri-merkezi"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                  title="Tam Nornia Panelini Yeni Sekmede Aç"
                >
                  <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 transition cursor-pointer"
                  title="Çıkış Yap"
                >
                  <LogOut size={14} />
                </button>
              </div>
            </header>

            {/* Keep AgentWebphoneTab mounted so active WebRTC calls never drop when switching tabs */}
            <main className="flex-1 p-3 sm:p-4 max-w-6xl w-full mx-auto">
              <div className={activeView === "webphone" ? "block" : "hidden"}>
                <AgentWebphoneTab
                  backendHost={backendHost}
                  currentUser={currentUser}
                  activeCallId={null}
                  pendingDial={pendingDial}
                  setPendingDial={setPendingDial}
                  isWebphoneScreenActive={activeView === "webphone"}
                  callPanelPerms={{}}
                />
              </div>
              {activeView === "missed" && (
                <AgentMissedCallsTab
                  backendHost={backendHost}
                  currentUser={currentUser}
                  callPanelPerms={{}}
                />
              )}
              {activeView === "history" && (
                <AgentHistoryTab
                  backendHost={backendHost}
                  currentUser={currentUser}
                  callPanelPerms={{}}
                />
              )}
              {activeView === "contacts" && (
                <AgentDirectoryTab
                  backendHost={backendHost}
                  currentUser={currentUser}
                  callPanelPerms={{}}
                />
              )}
            </main>
          </>
        )}
      </div>
    </>
  );
}
