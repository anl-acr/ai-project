import React, { useState, useEffect, useRef } from "react";
import { Lock, Mail, ArrowRight, BrainCircuit, User, Smartphone, KeyRound, RefreshCw, Copy, Check, PhoneCall, Eye, EyeOff, CheckCircle2, AlertCircle, ShieldCheck, Pause, Play, Bot, MessageSquare } from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import {
  loadRememberedCredentials,
  saveRememberedCredentials,
  setRememberMePreference,
  setAuthToken
} from "../../utils/authStorage";
import { getDeviceKeySync } from "../../utils/deviceIdentity";

export default function Login({ onLogin, onComplete2FA, onEnterApp, error, backendHost }) {
  const { bg, text } = useTheme();
  
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [localDeviceKey, setLocalDeviceKey] = useState("");
  const [deviceKeyCopied, setDeviceKeyCopied] = useState(false);
  const [ssoProviders, setSsoProviders] = useState([]);
  const [ssoUrlError, setSsoUrlError] = useState("");
  const [wavesPaused, setWavesPaused] = useState(false);

  useEffect(() => {
    setLocalDeviceKey(getDeviceKeySync());
    const saved = loadRememberedCredentials();
    setRememberMe(saved.rememberMe);
    if (saved.rememberMe) {
      if (saved.username) setUsername(saved.username);
      if (saved.password) setPassword(saved.password);
    }
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search || "");
        const qTenant = (params.get("tenant") || params.get("firma") || params.get("tenant_code") || "").trim();
        if (qTenant) {
          setTenantCode(qTenant);
          setShowTenantInput(true);
        }
        const qSsoErr = (params.get("sso_error") || "").trim();
        if (qSsoErr) {
          setSsoUrlError(qSsoErr);
          params.delete("sso_error");
          const cleanQ = params.toString();
          window.history.replaceState({}, "", `${window.location.pathname}${cleanQ ? `?${cleanQ}` : ""}`);
        }
      } catch (e) {}
    }
    // Load active enterprise SSO providers (OIDC / SAML 2.0)
    (async () => {
      try {
        const base = getApiBaseUrl(backendHost);
        const res = await fetch(`${base}/api/auth/sso/providers`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.providers)) {
            setSsoProviders(data.providers);
          }
        }
      } catch (_) {}
    })();
  }, [backendHost]);

  // 2FA States
  const [is2FA, setIs2FA] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [twoFactorUserId, setTwoFactorUserId] = useState(null);
  const [twoFactorMethod, setTwoFactorMethod] = useState("google_auth");
  const [twoFactorActiveMethods, setTwoFactorActiveMethods] = useState(["google_auth"]);
  const [twoFactorMultiMode, setTwoFactorMultiMode] = useState("single"); // 'single' | 'all' | 'any'
  const [twoFactorMethodsMap, setTwoFactorMethodsMap] = useState({});
  const [twoFactorStepIndex, setTwoFactorStepIndex] = useState(0);
  const [twoFactorEnrolled, setTwoFactorEnrolled] = useState(true);
  const [twoFactorEmail, setTwoFactorEmail] = useState("");
  const [twoFactorPhone, setTwoFactorPhone] = useState("");
  const [twoFactorMaskedEmail, setTwoFactorMaskedEmail] = useState("");
  const [twoFactorQrSvg, setTwoFactorQrSvg] = useState("");
  const [twoFactorSecret, setTwoFactorSecret] = useState("");
  const [showQrSetup, setShowQrSetup] = useState(false);
  const [setupLoading, setSetupLoading] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailCountdown, setEmailCountdown] = useState(0);
  const [twoFactorError, setTwoFactorError] = useState("");
  const [twoFactorInfo, setTwoFactorInfo] = useState("");

  const getMethodShortLabel = (mId) => {
    if (mId === "email") return "E-Posta";
    if (mId === "whatsapp") return "WhatsApp";
    if (mId === "microsoft_auth") return "Microsoft Auth";
    return "Google Auth";
  };

  // Forgot Password States
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState("");
  const [forgotSuccessInfo, setForgotSuccessInfo] = useState(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const t = setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [lockoutSeconds]);

  // Directional 3D Card Flip & Full-Screen Logo Splash States
  const [isEnteringSystem, setIsEnteringSystem] = useState(false);
  const [portalPhase, setPortalPhase] = useState(0); // 0: idle, 1: card vanish, 2: full-screen logo splash
  const [enteringUserName, setEnteringUserName] = useState("");
  const [cardFlipClass, setCardFlipClass] = useState("");
  const [beamKey, setBeamKey] = useState(0);
  const enterTimerRef = useRef(null);
  const phaseTimerRef = useRef(null);
  const flipMidTimerRef = useRef(null);
  const flipEndTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
      if (flipMidTimerRef.current) clearTimeout(flipMidTimerRef.current);
      if (flipEndTimerRef.current) clearTimeout(flipEndTimerRef.current);
    };
  }, []);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const focusElementSafe = (selector) => {
    if (!selector || typeof document === "undefined") return;
    requestAnimationFrame(() => {
      try {
        const el = document.querySelector(selector);
        if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
      } catch (_e) {}
    });
  };

  const runStageTransition = (direction, updateFn, focusSelector = "") => {
    const isBack = direction === "backward";
    const reduced = prefersReducedMotion();
    if (reduced) {
      updateFn();
      if (focusSelector) focusElementSafe(focusSelector);
      return;
    }
    if (flipMidTimerRef.current) clearTimeout(flipMidTimerRef.current);
    if (flipEndTimerRef.current) clearTimeout(flipEndTimerRef.current);

    setBeamKey((k) => k + 1);
    setCardFlipClass(isBack ? "aida-card-flip-out-backward" : "aida-card-flip-out-forward");

    flipMidTimerRef.current = setTimeout(() => {
      updateFn();
      setCardFlipClass(isBack ? "aida-card-flip-in-backward" : "aida-card-flip-in-forward");
      flipEndTimerRef.current = setTimeout(() => {
        setCardFlipClass("");
        if (focusSelector) focusElementSafe(focusSelector);
      }, 370);
    }, 245);
  };

  const triggerEnterSystemTransition = (displayName, onCompleteCb) => {
    const reduced = prefersReducedMotion();
    if (reduced) {
      if (typeof onCompleteCb === "function") onCompleteCb();
      return;
    }
    setEnteringUserName(String(displayName || "").trim());
    setIsEnteringSystem(true);
    setPortalPhase(1);
    if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
    if (enterTimerRef.current) clearTimeout(enterTimerRef.current);

    phaseTimerRef.current = setTimeout(() => {
      setPortalPhase(2);
    }, 150);
    enterTimerRef.current = setTimeout(() => {
      if (typeof onCompleteCb === "function") onCompleteCb();
    }, 2780);
  };

  const resolveApiUrl = (path) => {
    const base = getApiBaseUrl(backendHost);
    return path.startsWith("http") ? path : `${base}${path}`;
  };

  useEffect(() => {
    if (!is2FA || emailCountdown <= 0) return;
    const timer = setInterval(() => {
      setEmailCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [is2FA, emailCountdown]);

  const triggerSendEmailOtp = async (uid, emailAddr, tokenOverride = "") => {
    setEmailSending(true);
    setTwoFactorError("");
    setTwoFactorInfo("");
    const active2faTok = tokenOverride || twoFactorToken || "";
    try {
      const res = await fetch(resolveApiUrl("/api/auth/2fa/send-email-otp"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(active2faTok ? { "X-2FA-Token": active2faTok } : {})
        },
        body: JSON.stringify({
          user_id: String(uid),
          email: emailAddr || undefined,
          two_factor_token: active2faTok || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setTwoFactorMaskedEmail(data.masked_email || emailAddr || "");
        setEmailCountdown(Number(data.expires_in) || 180);
        setTwoFactorInfo(data.message || "6 haneli doğrulama kodu e-posta adresinize gönderildi.");
      } else {
        setTwoFactorError(data.detail || data.message || "Doğrulama e-postası gönderilemedi.");
      }
    } catch (err) {
      setTwoFactorError("E-posta gönderilirken sunucu ile iletişim kurulamadı.");
    } finally {
      setEmailSending(false);
    }
  };

  const triggerSendWhatsAppOtp = async (uid, phoneStr, tokenOverride = "") => {
    setEmailSending(true);
    setTwoFactorError("");
    setTwoFactorInfo("");
    const active2faTok = tokenOverride || twoFactorToken || "";
    try {
      const res = await fetch(resolveApiUrl("/api/auth/2fa/send-whatsapp-otp"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(active2faTok ? { "X-2FA-Token": active2faTok } : {})
        },
        body: JSON.stringify({
          user_id: String(uid),
          phone: phoneStr || undefined,
          two_factor_token: active2faTok || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setEmailCountdown(Number(data.expires_in) || 300);
        setTwoFactorInfo(data.message || "5 dakika geçerli 6 haneli doğrulama kodu WhatsApp hattınıza gönderildi.");
      } else {
        setTwoFactorError(data.detail || data.message || "WhatsApp doğrulama kodu gönderilemedi.");
      }
    } catch (err) {
      setTwoFactorError("WhatsApp servisi ile iletişim kurulamadı.");
    } finally {
      setEmailSending(false);
    }
  };

  const fetchAuthenticatorSetup = async (uid, methodType, tokenOverride = "") => {
    setSetupLoading(true);
    const active2faTok = tokenOverride || twoFactorToken || "";
    try {
      const qs = new URLSearchParams({
        reset: "false",
        method: methodType || "google_auth"
      });
      const res = await fetch(
        resolveApiUrl(`/api/auth/setup_2fa/${encodeURIComponent(String(uid))}?${qs.toString()}`),
        {
          credentials: "include",
          headers: active2faTok ? { "X-2FA-Token": active2faTok } : {}
        }
      );
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setTwoFactorSecret(data.secret || "");
        setTwoFactorQrSvg(data.qr_svg || "");
        if (data.masked_email) setTwoFactorMaskedEmail(data.masked_email);
      } else {
        setTwoFactorError(data.detail || "2FA kurulum bilgileri alınamadı.");
      }
    } catch (err) {
      setTwoFactorError("2FA kurulum bilgileri alınırken hata oluştu.");
    } finally {
      setSetupLoading(false);
    }
  };

  const sendPasswordResetRequest = async (targetEmailStr) => {
    const cleanMail = String(targetEmailStr || "").trim();
    if (!cleanMail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanMail)) {
      setForgotError("Lütfen geçerli bir e-posta adresi giriniz.");
      return;
    }
    setForgotLoading(true);
    setForgotError("");
    setForgotSuccessInfo(null);
    try {
      const originStr = typeof window !== "undefined" ? window.location.origin : "";
      const res = await fetch(resolveApiUrl("/api/auth/password-reset/request"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanMail,
          origin: originStr
        })
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setForgotSuccessInfo({
          message: data.message || "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.",
          maskedEmail: data.masked_email || cleanMail,
          fullName: data.full_name || ""
        });
      } else {
        setForgotError(data.detail || data.message || "Şifre sıfırlama e-postası gönderilemedi.");
      }
    } catch (err) {
      setForgotError("Sunucu ile iletişim kurulamadı. Lütfen bağlantınızı kontrol edin.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotPasswordTrigger = () => {
    const trimmedInput = String(username || "").trim();
    const hasEmailTyped =
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedInput) &&
      !trimmedInput.toLowerCase().endsWith("@localhost");

    runStageTransition(
      "forward",
      () => {
        setForgotError("");
        setForgotSuccessInfo(null);
        setIsForgotMode(true);
        if (hasEmailTyped) {
          setForgotEmail(trimmedInput);
        } else {
          setForgotEmail("");
        }
      },
      "#forgot-reset-email"
    );

    if (hasEmailTyped) {
      sendPasswordResetRequest(trimmedInput);
    }
  };

  const activate2faMethodStage = (uid, methodKey, methodsMapObj = {}, emailAddr = "", preserveInfoMsg = "", tokenOverride = "") => {
    const normM = !methodKey || methodKey === "app" ? "google_auth" : methodKey;
    const mInfo = methodsMapObj && typeof methodsMapObj[normM] === "object" ? methodsMapObj[normM] : null;
    const isEnr = mInfo !== null && mInfo.enrolled !== undefined ? Boolean(mInfo.enrolled) : true;
    setTwoFactorMethod(normM);
    setTwoFactorEnrolled(isEnr);
    setTwoFactorCode("");
    setTwoFactorError("");
    setTwoFactorQrSvg("");
    setTwoFactorSecret(mInfo?.secret || "");
    if (preserveInfoMsg) {
      setTwoFactorInfo(preserveInfoMsg);
    } else {
      setTwoFactorInfo("");
    }

    if (normM === "email") {
      setShowQrSetup(false);
      triggerSendEmailOtp(uid, emailAddr, tokenOverride);
    } else if (normM === "whatsapp") {
      setShowQrSetup(false);
      setEmailCountdown(0);
    } else {
      if (!isEnr) {
        setShowQrSetup(true);
        fetchAuthenticatorSetup(uid, normM, tokenOverride);
      } else {
        setShowQrSetup(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isForgotMode) {
      if (!forgotSuccessInfo && !forgotLoading) {
        await sendPasswordResetRequest(forgotEmail);
      }
      return;
    }
    if (is2FA) {
      const cleanCode = (twoFactorCode || "").replace(/\D/g, "");
      if (cleanCode.length < 6) return;
      setIsLoading(true);
      setTwoFactorError("");
      try {
        const curDk = localDeviceKey || getDeviceKeySync();
        const res = await fetch(resolveApiUrl("/api/auth/verify_2fa"), {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(curDk ? { "X-Device-Key": curDk } : {})
          },
          body: JSON.stringify({
            user_id: String(twoFactorUserId),
            code: cleanCode,
            method: twoFactorMethod,
            secret: twoFactorSecret || undefined,
            phone: twoFactorPhone || undefined,
            device_key: curDk || undefined,
            two_factor_token: twoFactorToken || undefined,
            remember_me: Boolean(rememberMe)
          })
        });
        const data = await res.json();
        if (res.ok && data.status === "success") {
          if (data.access_token) {
            setAuthToken(data.access_token, rememberMe);
          }
          const updatedMethodsMap = data.methods && typeof data.methods === "object"
            ? { ...twoFactorMethodsMap, ...data.methods }
            : twoFactorMethodsMap;
          setTwoFactorMethodsMap(updatedMethodsMap);

          if (twoFactorMultiMode === "all" && twoFactorStepIndex + 1 < twoFactorActiveMethods.length) {
            const nextStepIdx = twoFactorStepIndex + 1;
            const nextMethod = twoFactorActiveMethods[nextStepIdx];
            const stageDoneMsg = `✓ ${twoFactorStepIndex + 1}. Aşama (${getMethodShortLabel(twoFactorMethod)}) doğrulandı! Şimdi ${nextStepIdx + 1}. Aşama (${getMethodShortLabel(nextMethod)}) kodunu giriniz.`;
            runStageTransition(
              "forward",
              () => {
                setTwoFactorStepIndex(nextStepIdx);
                activate2faMethodStage(twoFactorUserId, nextMethod, updatedMethodsMap, twoFactorEmail, stageDoneMsg);
              },
              "#login-2fa-otp"
            );
          } else {
            saveRememberedCredentials(username, password, rememberMe);
            const verifiedDisplayName = data.user?.full_name || data.user?.username || username;
            setIsLoading(false);
            triggerEnterSystemTransition(verifiedDisplayName, () => {
              onComplete2FA(twoFactorUserId, rememberMe, data.user || null);
            });
            return;
          }
        } else {
          setTwoFactorError(data.detail || "Geçersiz veya süresi dolmuş 2FA doğrulama kodu.");
        }
      } catch (err) {
        setTwoFactorError("Sunucu ile iletişim kurulamadı.");
      }
      setIsLoading(false);
      return;
    }

    if (!username || !password) return;
    
    setShowPassword(false);
    if (!is2FA && lockoutSeconds > 0) return;
    setIsLoading(true);
    setTimeout(async () => {
      const result = await Promise.resolve(onLogin(username, password, rememberMe, ""));
      if (result && result.locked && Number(result.retryAfter) > 0) {
        setLockoutSeconds(Math.max(1, Math.floor(Number(result.retryAfter))));
      }
      if (result && result.success && !result.requires2fa) {
        setLockoutSeconds(0);
        saveRememberedCredentials(username, password, rememberMe);
        const directDisplayName = result.user?.full_name || result.user?.username || username;
        setIsLoading(false);
        triggerEnterSystemTransition(directDisplayName, () => {
          if (typeof onEnterApp === "function") onEnterApp();
        });
        return;
      }
      if (result && result.requires2fa) {
        if (result.two_factor_token) {
          setTwoFactorToken(result.two_factor_token);
        }
        const rawMethod = result.method || "google_auth";
        const normMethod = rawMethod === "app" ? "google_auth" : rawMethod;
        const activeList = Array.isArray(result.active_methods) && result.active_methods.length > 0
          ? result.active_methods
          : [normMethod];
        const multiMode = activeList.length <= 1
          ? "single"
          : (result.multi_mode === "any" ? "any" : "all");
        const methodsMapInit = result.methods_map && typeof result.methods_map === "object"
          ? result.methods_map
          : { [normMethod]: { enrolled: Boolean(result.enrolled) } };
        const firstMethod = activeList[0] || normMethod;

        runStageTransition(
          "forward",
          () => {
            setIs2FA(true);
            setTwoFactorUserId(result.user_id);
            setTwoFactorActiveMethods(activeList);
            setTwoFactorMultiMode(multiMode);
            setTwoFactorMethodsMap(methodsMapInit);
            setTwoFactorStepIndex(0);
            setTwoFactorEmail(result.email || "");
            setTwoFactorPhone(result.phone || "");
            activate2faMethodStage(result.user_id, firstMethod, methodsMapInit, result.email || "", "", result.two_factor_token || "");
          },
          "#login-2fa-otp"
        );
      }
      setIsLoading(false);
    }, 400);
  };

  const formatCountdown = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const methodTitle =
    twoFactorMethod === "email"
      ? "E-Posta İki Aşamalı Doğrulama"
      : twoFactorMethod === "whatsapp"
      ? "WhatsApp İki Aşamalı Doğrulama"
      : twoFactorMethod === "microsoft_auth"
      ? "Microsoft Authenticator Doğrulaması"
      : "Google Authenticator Doğrulaması";

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 p-4 font-sans relative overflow-hidden selection:bg-indigo-500/30">
      
      {/* Nornia Palette Aurora Orbs */}
      <div className={`absolute top-[-12%] left-[8%] w-[500px] h-[500px] rounded-full bg-emerald-400/15 dark:bg-emerald-500/15 blur-[120px] pointer-events-none transition-transform duration-700 ease-out ${isEnteringSystem ? "scale-110" : is2FA ? "scale-105" : "scale-100"}`} />
      <div className={`absolute top-[5%] right-[10%] w-[520px] h-[520px] rounded-full bg-sky-400/15 dark:bg-sky-500/15 blur-[120px] pointer-events-none transition-transform duration-700 ease-out ${isEnteringSystem ? "scale-110" : is2FA ? "scale-105" : "scale-100"}`} />
      <div className={`absolute bottom-[-12%] left-[20%] w-[550px] h-[550px] rounded-full bg-purple-500/15 dark:bg-purple-600/20 blur-[130px] pointer-events-none transition-transform duration-700 ease-out ${isEnteringSystem ? "scale-110" : is2FA ? "scale-105" : "scale-100"}`} />
      <div className={`absolute bottom-[5%] right-[12%] w-[450px] h-[450px] rounded-full bg-orange-400/15 dark:bg-orange-500/15 blur-[110px] pointer-events-none transition-transform duration-700 ease-out ${isEnteringSystem ? "scale-110" : is2FA ? "scale-105" : "scale-100"}`} />

      {/* Animated dual decorative soundwaves in background (compositor-only, WCAG 2.2.2 pausable) */}
      <div
        className={`aida-login-wave-mask absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-72 overflow-hidden pointer-events-none transition-opacity duration-700 ${
          isEnteringSystem ? "opacity-45 dark:opacity-35" : "opacity-35 dark:opacity-25"
        }`}
        data-waves-paused={wavesPaused ? "true" : "false"}
        aria-hidden="true"
      >
        {/* Wave 1: Primary solid rainbow wave flowing left-to-right with gentle vertical breathing */}
        <div className="aida-login-wave-breathe-primary absolute inset-0">
          <svg
            className="aida-login-wave-flow-primary block w-[200%] max-w-none h-full"
            viewBox="0 0 2880 320"
            preserveAspectRatio="none"
            fill="none"
          >
            <defs>
              <linearGradient id="norniaLoginWaveGradPrimary" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16A34A" />
                <stop offset="10%" stopColor="#0284C7" />
                <stop offset="20%" stopColor="#7C3AED" />
                <stop offset="28%" stopColor="#DB2777" />
                <stop offset="35%" stopColor="#EA580C" />
                <stop offset="43%" stopColor="#7C3AED" />
                <stop offset="50%" stopColor="#16A34A" />
                <stop offset="60%" stopColor="#0284C7" />
                <stop offset="70%" stopColor="#7C3AED" />
                <stop offset="78%" stopColor="#DB2777" />
                <stop offset="85%" stopColor="#EA580C" />
                <stop offset="93%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#16A34A" />
              </linearGradient>
            </defs>
            <path
              d="M0 160 Q 180 40, 360 160 T 720 160 T 1080 160 T 1440 160 T 1800 160 T 2160 160 T 2520 160 T 2880 160"
              stroke="url(#norniaLoginWaveGradPrimary)"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          </svg>
        </div>

        {/* Wave 2: Secondary dashed rainbow wave counter-flowing right-to-left with out-of-phase breathing */}
        <div className="aida-login-wave-breathe-secondary absolute inset-0">
          <svg
            className="aida-login-wave-flow-secondary block w-[200%] max-w-none h-full"
            viewBox="0 0 2880 320"
            preserveAspectRatio="none"
            fill="none"
          >
            <defs>
              <linearGradient id="norniaLoginWaveGradSecondary" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#16A34A" />
                <stop offset="10%" stopColor="#0284C7" />
                <stop offset="20%" stopColor="#7C3AED" />
                <stop offset="28%" stopColor="#DB2777" />
                <stop offset="35%" stopColor="#EA580C" />
                <stop offset="43%" stopColor="#7C3AED" />
                <stop offset="50%" stopColor="#16A34A" />
                <stop offset="60%" stopColor="#0284C7" />
                <stop offset="70%" stopColor="#7C3AED" />
                <stop offset="78%" stopColor="#DB2777" />
                <stop offset="85%" stopColor="#EA580C" />
                <stop offset="93%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#16A34A" />
              </linearGradient>
            </defs>
            <path
              d="M0 160 Q 180 280, 360 160 T 720 160 T 1080 160 T 1440 160 T 1800 160 T 2160 160 T 2520 160 T 2880 160"
              stroke="url(#norniaLoginWaveGradSecondary)"
              strokeWidth="2.2"
              strokeDasharray="8 8"
              pathLength="2880"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          </svg>
        </div>
      </div>

      {/* Subtle grid pattern overlay */}
      <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.02] dark:opacity-[0.03] pointer-events-none mix-blend-overlay"></div>
      
      {/* Full-Screen Cinematic Nornia Logo Splash (2.5x Scale, 2.65s Emerge -> Grow -> Shrink -> Pulse -> Enter System) */}
      {isEnteringSystem && portalPhase >= 2 && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-center pointer-events-none px-6"
          role="status"
          aria-live="polite"
        >
          <div className="relative flex items-center justify-center w-80 h-80 sm:w-96 sm:h-96">
            {/* Soft breathing rainbow aura behind logo */}
            <div
              aria-hidden="true"
              className="aida-logo-splash-aura absolute inset-0 rounded-full blur-3xl"
              style={{
                backgroundImage:
                  "radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(14,165,233,0.32) 42%, rgba(124,58,237,0.26) 72%, transparent 100%)",
              }}
            />
            {/* Concentric voice-wave rings */}
            <span
              aria-hidden="true"
              className="aida-portal-ring absolute inset-8 rounded-full border-[3px] border-emerald-400/55 dark:border-emerald-400/45"
            />
            <span
              aria-hidden="true"
              className="aida-portal-ring-2 absolute inset-8 rounded-full border-[3px] border-sky-400/50 dark:border-sky-400/40"
            />
            <span
              aria-hidden="true"
              className="aida-portal-ring-3 absolute inset-8 rounded-full border-[3px] border-violet-400/45 dark:border-violet-400/35"
            />
            {/* Large Commanding Nornia Logo Mark */}
            <div className="aida-logo-splash-mark relative w-56 h-56 sm:w-64 sm:h-64 rounded-[3.2rem] bg-white/95 dark:bg-slate-900/95 shadow-[0_32px_95px_-16px_rgba(79,70,229,0.38)] ring-[6px] ring-white/85 dark:ring-slate-800/90 flex items-center justify-center overflow-hidden p-6">
              <img src="/favicon.svg?v=2" alt="Nornia" className="w-full h-full object-contain" />
            </div>
          </div>

          <div className="aida-logo-splash-wordmark mt-7 text-center space-y-2">
            <h2
              className="text-5xl sm:text-6xl font-black tracking-tight bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, #16A34A 0%, #0284C7 28%, #7C3AED 58%, #DB2777 80%, #EA580C 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Nornia
            </h2>
            {enteringUserName && (
              <p className="text-base sm:text-lg font-bold text-slate-600 dark:text-slate-300 tracking-wide">
                Hoş geldiniz, {enteringUserName}
              </p>
            )}
          </div>
        </div>
      )}

      <div className={`w-full max-w-[460px] relative z-10 flex flex-col items-center ${isEnteringSystem ? "aida-login-card-vanish pointer-events-none" : ""}`}>
        {/* The Glassmorphism Panel with 3D Flip Support & Rainbow Top Bar */}
        <div className={`w-full bg-white/90 dark:bg-slate-900/75 backdrop-blur-2xl border border-slate-200/80 dark:border-white/10 rounded-[2.2rem] shadow-[0_25px_70px_-15px_rgba(79,70,229,0.14)] dark:shadow-[0_0_80px_-20px_rgba(79,70,229,0.3)] relative overflow-hidden group ${cardFlipClass}`}>
          
          {/* Nornia Rainbow Top Accent Bar + Shimmer Sweep */}
          <div
            className="h-2 w-full relative overflow-hidden"
            style={{
              backgroundImage: "linear-gradient(90deg, #16A34A 0%, #0284C7 25%, #7C3AED 50%, #DB2777 75%, #EA580C 100%)",
            }}
          >
            {beamKey > 0 && (
              <div
                key={beamKey}
                className="aida-auth-beam absolute inset-y-0 w-1/2 pointer-events-none"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.85) 50%, transparent 100%)",
                }}
              />
            )}
          </div>

          <div className="p-8 sm:p-9">
          {/* Logo & Title */}
          <div className="flex flex-col items-center justify-center text-center mb-6">
            <div className="relative mb-3.5">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center relative shadow-xl overflow-hidden ring-4 ring-slate-100 dark:ring-slate-800">
                <img src="/favicon.svg?v=2" alt="Nornia Logo" className="w-16 h-16 object-contain" />
              </div>
            </div>
            
            {/* Nornia highlighted text */}
            <h1
              className="text-3xl font-black tracking-tight bg-clip-text text-transparent"
              style={{
                backgroundImage: "linear-gradient(90deg, #16A34A 0%, #0284C7 28%, #7C3AED 58%, #DB2777 80%, #EA580C 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Nornia
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-indigo-200/60 tracking-[0.22em] font-bold mt-1.5">
              Akıllı İletişim Platformu
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isForgotMode ? (
              <div className="space-y-4">
                <div className="text-center">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mx-auto mb-2.5 text-indigo-600 dark:text-indigo-400">
                    <Mail size={22} aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-800 dark:text-white">
                    Şifremi Unuttum
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {forgotSuccessInfo
                      ? "Şifre sıfırlama bağlantısı e-posta adresinize iletildi."
                      : forgotLoading
                      ? "Şifre sıfırlama bağlantısı hazırlanıp e-posta adresinize gönderiliyor..."
                      : "Hesabınıza kayıtlı e-posta adresinizi girin ve Tamam butonuna basın."}
                  </p>
                </div>

                {forgotError && (
                  <div className="p-3 bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium rounded-xl flex items-start gap-2 animate-in slide-in-from-top-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotSuccessInfo ? (
                  <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2 text-center animate-in fade-in duration-200">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle2 size={22} aria-hidden="true" />
                    </div>
                    {forgotSuccessInfo.fullName && (
                      <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                        Sayın {forgotSuccessInfo.fullName}
                      </div>
                    )}
                    <p className="text-xs text-emerald-800 dark:text-emerald-200 leading-relaxed">
                      {forgotSuccessInfo.message}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Lütfen gelen kutunuzu (gerekirse Spam/Gereksiz klasörünü) kontrol edip e-postanın en altındaki bağlantıya tıklayın.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label htmlFor="forgot-reset-email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                      Kayıtlı E-Posta Adresiniz
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-400/70 z-10">
                        <Mail size={18} aria-hidden="true" />
                      </div>
                      <input
                        id="forgot-reset-email"
                        name="email"
                        type="email"
                        required
                        autoFocus
                        autoComplete="email"
                        spellCheck={false}
                        autoCapitalize="none"
                        disabled={forgotLoading}
                        value={forgotEmail}
                        onChange={(e) => {
                          setForgotEmail(e.target.value);
                          if (forgotError) setForgotError("");
                        }}
                        placeholder="ornek@gmail.com"
                        className="w-full pl-11 pr-4 py-4 bg-white/50 dark:bg-black/20 border border-slate-200/80 dark:border-white/5 rounded-2xl text-sm text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all hover:bg-white/80 dark:hover:bg-black/30 shadow-inner dark:shadow-none disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                {!forgotSuccessInfo && (
                  <button
                    type="submit"
                    disabled={forgotLoading || !forgotEmail.trim()}
                    className="w-full py-4 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-[0_4px_15px_rgba(99,102,241,0.3)] dark:shadow-[0_0_20px_rgba(99,102,241,0.3)] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {forgotLoading ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Gönderiliyor...</span>
                      </>
                    ) : (
                      <>
                        <span>Tamam</span>
                        <ArrowRight size={17} aria-hidden="true" />
                      </>
                    )}
                  </button>
                )}

                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      runStageTransition(
                        "backward",
                        () => {
                          setIsForgotMode(false);
                          setForgotError("");
                          setForgotSuccessInfo(null);
                        },
                        "#login-username"
                      );
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    ← Giriş Ekranına Dön
                  </button>
                </div>
              </div>
            ) : !is2FA ? (
              <>
                {error && (
                  <div className="p-3 bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs font-medium rounded-xl text-center animate-in slide-in-from-top-2">
                    {error}
                  </div>
                )}
                
                <div className="relative">
                  <label htmlFor="login-username" className="sr-only">
                    Kullanıcı Adı veya E-posta
                  </label>
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-400/70 z-10">
                    <User size={18} aria-hidden="true" />
                  </div>
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    required
                    autoComplete="username"
                    spellCheck={false}
                    autoCapitalize="none"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (lockoutSeconds > 0) setLockoutSeconds(0);
                    }}
                    className="w-full pl-11 pr-4 py-4 bg-white/50 dark:bg-black/20 border border-slate-200/80 dark:border-white/5 rounded-2xl text-sm text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all hover:bg-white/80 dark:hover:bg-black/30 shadow-inner dark:shadow-none"
                    placeholder="Kullanıcı Adı veya E-posta"
                  />
                </div>

                <div className="relative">
                  <label htmlFor="login-password" className="sr-only">
                    Parola
                  </label>
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-400/70 z-10">
                    <Lock size={18} aria-hidden="true" />
                  </div>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    data-custom-password-toggle="true"
                    required
                    autoComplete="current-password"
                    spellCheck={false}
                    autoCapitalize="none"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-11 pr-12 py-4 bg-white/50 dark:bg-black/20 border border-slate-200/80 dark:border-white/5 rounded-2xl text-sm text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all hover:bg-white/80 dark:hover:bg-black/30 shadow-inner dark:shadow-none"
                    placeholder="Parola"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-controls="login-password"
                    aria-label={showPassword ? "Parolayı gizle" : "Parolayı göster"}
                    title={showPassword ? "Parolayı Gizle" : "Parolayı Göster"}
                    className="absolute inset-y-0 right-0 px-4 flex items-center justify-center text-slate-400 hover:text-indigo-600 dark:text-slate-400/70 dark:hover:text-indigo-400 focus-visible:outline-none focus-visible:text-indigo-600 dark:focus-visible:text-indigo-400 transition-colors cursor-pointer z-10"
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>

                <div className="flex items-center justify-between px-1 pt-1 pb-0.5">
                  <label
                    htmlFor="login-remember-me"
                    className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer group/cb"
                  >
                    <input
                      id="login-remember-me"
                      name="rememberMe"
                      type="checkbox"
                      className="sr-only peer"
                      checked={rememberMe}
                      onChange={(e) => {
                        const nextVal = e.target.checked;
                        setRememberMe(nextVal);
                        setRememberMePreference(nextVal);
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 peer-focus-visible:ring-offset-2 dark:peer-focus-visible:ring-offset-slate-900 ${
                        rememberMe
                          ? "bg-indigo-500 border-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.4)]"
                          : "bg-slate-100 dark:bg-black/20 border-slate-300 dark:border-white/10 group-hover/cb:border-slate-400 dark:group-hover/cb:border-white/20"
                      }`}
                    >
                      {rememberMe && (
                        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 select-none transition-colors group-hover/cb:text-slate-700 dark:group-hover/cb:text-slate-300">
                      Beni Hatırla
                    </span>
                  </label>
                  
                  <button
                    type="button"
                    onClick={handleForgotPasswordTrigger}
                    disabled={forgotLoading}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Şifremi Unuttum?
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {/* Visual 2-Step Auth Flow Pill (1. Kimlik ✓ -> 2. 2FA) */}
                <div className="aida-auth-stagger-1 flex items-center justify-center gap-2 px-3 py-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-[10px] font-extrabold">
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <span className="w-4 h-4 rounded-full bg-emerald-500/15 flex items-center justify-center">
                      <Check size={10} strokeWidth={3} aria-hidden="true" />
                    </span>
                    Kimlik
                  </span>
                  <span className="w-8 h-0.5 rounded-full bg-gradient-to-r from-emerald-500 to-indigo-500" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[9px] flex items-center justify-center">
                      2
                    </span>
                    2FA Güvenlik
                  </span>
                </div>

                {/* 2 AŞAMALI ZORUNLU DOĞRULAMA (MULTI-STEP PROGRESS TRACKER) */}
                {twoFactorMultiMode === "all" && twoFactorActiveMethods.length > 1 && (
                  <nav aria-label="2FA Doğrulama Aşamaları" className="p-2.5 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
                    <ol className="flex items-center justify-between gap-1.5">
                      {twoFactorActiveMethods.map((mId, idx) => {
                        const isDone = idx < twoFactorStepIndex;
                        const isCurrent = idx === twoFactorStepIndex;
                        return (
                          <li
                            key={mId}
                            aria-current={isCurrent ? "step" : undefined}
                            className={`flex-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold text-center transition-all flex items-center justify-center gap-1.5 ${
                              isDone
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                : isCurrent
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : "bg-white/60 dark:bg-slate-950/50 text-slate-400 border border-slate-200/60 dark:border-slate-800"
                            }`}
                          >
                            {isDone ? (
                              <Check size={12} className="shrink-0" aria-hidden="true" />
                            ) : (
                              <span className="w-4 h-4 rounded-full bg-black/15 dark:bg-white/15 text-[10px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                            )}
                            <span className="truncate">{getMethodShortLabel(mId)}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </nav>
                )}

                {/* ESNEK / YEDEKLİ DOĞRULAMA (ALTERNATIVE METHOD TABS) */}
                {twoFactorMultiMode === "any" && twoFactorActiveMethods.length > 1 && (
                  <div className="p-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5">
                    {twoFactorActiveMethods.map((mId) => {
                      const isCurr = twoFactorMethod === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => activate2faMethodStage(twoFactorUserId, mId, twoFactorMethodsMap, twoFactorEmail)}
                          className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-extrabold transition-all ${
                            isCurr
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800"
                          }`}
                        >
                          {getMethodShortLabel(mId)}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="text-center">
                  <div className="aida-auth-badge-pop w-14 h-14 rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mx-auto mb-2.5 text-indigo-600 dark:text-indigo-400">
                    {twoFactorMethod === "email" ? (
                      <Mail size={26} />
                    ) : twoFactorMethod === "whatsapp" ? (
                      <PhoneCall size={26} />
                    ) : twoFactorMethod === "microsoft_auth" ? (
                      <KeyRound size={26} />
                    ) : (
                      <Smartphone size={26} />
                    )}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-800 dark:text-white">
                    {twoFactorMultiMode === "all" && twoFactorActiveMethods.length > 1
                      ? `Aşama ${twoFactorStepIndex + 1}/${twoFactorActiveMethods.length}: ${methodTitle}`
                      : methodTitle}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {twoFactorMethod === "email"
                      ? `${twoFactorMaskedEmail || "E-posta"} adresinize gönderilen 6 haneli doğrulama kodunu girin.`
                      : twoFactorMethod === "whatsapp"
                      ? "WhatsApp hattımıza 'Giriş Kodu' yazarak aldığınız (5 dakika geçerli) 6 haneli doğrulama kodunu girin."
                      : showQrSetup
                      ? `İlk girişiniz için ${twoFactorMethod === "microsoft_auth" ? "Microsoft Authenticator" : "Google Authenticator"} uygulamasından QR kodu okutup 6 haneli kodu girin.`
                      : `Lütfen ${twoFactorMethod === "microsoft_auth" ? "Microsoft Authenticator" : "Google Authenticator"} uygulamasındaki 6 haneli kodu girin.`}
                  </p>
                </div>

                {twoFactorError && (
                  <div className="p-3 bg-red-100 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold rounded-xl text-center">
                    {twoFactorError}
                  </div>
                )}

                {twoFactorInfo && !twoFactorError && (
                  <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold rounded-xl text-center">
                    {twoFactorInfo}
                  </div>
                )}

                {/* WHATSAPP "GİRİŞ KODU" HELPER BOX */}
                {twoFactorMethod === "whatsapp" && (
                  <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 space-y-2.5">
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-200 text-center leading-relaxed">
                      Henüz kod almadıysanız WhatsApp üzerinden <strong>0850 360 7390</strong> hattımıza <strong>"Giriş Kodu"</strong> mesajı gönderin:
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href="https://wa.me/908503607390?text=Giri%C5%9F%20Kodu"
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center transition-all shadow-sm"
                      >
                        WhatsApp'ta "Giriş Kodu" Gönder
                      </a>
                      <button
                        type="button"
                        disabled={emailSending}
                        onClick={() => triggerSendWhatsAppOtp(twoFactorUserId, twoFactorPhone)}
                        className="py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw size={12} className={emailSending ? "animate-spin" : ""} />
                        {emailSending ? "..." : "Kodu İste"}
                      </button>
                    </div>
                    {emailCountdown > 0 && (
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 text-center">
                        Kod Geçerlilik Süresi: {formatCountdown(emailCountdown)}
                      </div>
                    )}
                  </div>
                )}

                {/* FIRST-LOGIN QR CODE SETUP CARD FOR GOOGLE / MICROSOFT AUTHENTICATOR */}
                {twoFactorMethod !== "email" && twoFactorMethod !== "whatsapp" && showQrSetup && (
                  <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="w-36 h-36 rounded-xl border-2 border-slate-200 dark:border-slate-800 bg-white p-2 flex items-center justify-center shadow-sm">
                        {setupLoading ? (
                          <RefreshCw size={24} className="animate-spin text-indigo-500" />
                        ) : twoFactorQrSvg ? (
                          <img src={twoFactorQrSvg} alt="2FA QR Code" className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[10px] text-slate-400 text-center">QR Yükleniyor...</span>
                        )}
                      </div>
                      {twoFactorSecret && (
                        <div className="w-full">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center mb-1">
                            Manuel Kurulum Anahtarı
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              readOnly
                              value={twoFactorSecret}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono font-bold text-center text-slate-700 dark:text-slate-200 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(twoFactorSecret);
                                setSecretCopied(true);
                                setTimeout(() => setSecretCopied(false), 2000);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                            >
                              {secretCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                              {secretCopied ? "Kopyalandı" : "Kopyala"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="aida-auth-stagger-2 space-y-1.5">
                  <label htmlFor="login-2fa-otp" className="block text-xs font-bold text-slate-700 dark:text-slate-200 text-center">
                    6 Haneli Doğrulama Kodu
                  </label>
                  <p id="login-2fa-otp-hint" className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    {twoFactorMultiMode === "all" && twoFactorActiveMethods.length > 1
                      ? `${twoFactorStepIndex + 1}. aşama (${getMethodShortLabel(twoFactorMethod)}) için 6 haneli sayısal kodu girin.`
                      : `${getMethodShortLabel(twoFactorMethod)} doğrulaması için 6 haneli sayısal kodu girin.`}
                  </p>
                  <input
                    id="login-2fa-otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint={twoFactorMultiMode === "all" && twoFactorStepIndex + 1 < twoFactorActiveMethods.length ? "next" : "done"}
                    aria-describedby="login-2fa-otp-hint"
                    required
                    maxLength={6}
                    autoFocus
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
                    className="w-full text-center tracking-[0.5em] text-2xl font-bold py-3.5 bg-white/50 dark:bg-black/20 border border-slate-200/80 dark:border-white/5 rounded-2xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all hover:bg-white/80 dark:hover:bg-black/30 shadow-inner dark:shadow-none"
                    placeholder="••••••"
                  />
                </div>

                {/* E-Mail Countdown & Resend Controls */}
                {twoFactorMethod === "email" && (
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      {emailCountdown > 0 ? `Kalan Süre: ${formatCountdown(emailCountdown)}` : "Kodun süresi doldu"}
                    </span>
                    <button
                      type="button"
                      disabled={emailSending}
                      onClick={() => triggerSendEmailOtp(twoFactorUserId, twoFactorEmail)}
                      className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw size={12} className={emailSending ? "animate-spin" : ""} />
                      {emailSending ? "Gönderiliyor..." : "Kodu Tekrar Gönder"}
                    </button>
                  </div>
                )}

                {/* Authenticator Helper Links (Show QR or Switch to WhatsApp/Email Fallback only when not in strict 2-stage 'all' mode) */}
                {twoFactorMethod !== "email" && twoFactorMethod !== "whatsapp" && (
                  <div className="flex flex-col items-center gap-1.5 pt-1">
                    {!showQrSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowQrSetup(true);
                          if (!twoFactorQrSvg) fetchAuthenticatorSetup(twoFactorUserId, twoFactorMethod);
                        }}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Henüz eşleştirmediniz mi? QR Kurulum Kodunu Göster
                      </button>
                    )}
                    {!(twoFactorMultiMode === "all" && twoFactorActiveMethods.length > 1) && twoFactorPhone && twoFactorPhone.replace(/\D/g, "").length >= 10 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTwoFactorMethod("whatsapp");
                          setShowQrSetup(false);
                          setTwoFactorCode("");
                          setTwoFactorError("");
                          setTwoFactorInfo("");
                        }}
                        className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline transition-colors"
                      >
                        WhatsApp "Giriş Kodu" ile Doğrula
                      </button>
                    )}
                    {!(twoFactorMultiMode === "all" && twoFactorActiveMethods.length > 1) && twoFactorEmail && twoFactorEmail.includes("@") && !twoFactorEmail.endsWith("@localhost") && (
                      <button
                        type="button"
                        onClick={() => {
                          setTwoFactorMethod("email");
                          setShowQrSetup(false);
                          setTwoFactorCode("");
                          triggerSendEmailOtp(twoFactorUserId, twoFactorEmail);
                        }}
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
                      >
                        Uygulamaya erişemiyor musunuz? Kodu E-Posta ile Gönder
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-1 flex items-center justify-center gap-4">
                  {twoFactorMultiMode === "all" && twoFactorStepIndex > 0 && (
                    <button
                      type="button"
                      enterKeyHint="previous"
                      onClick={() => {
                        const prevIdx = twoFactorStepIndex - 1;
                        const prevM = twoFactorActiveMethods[prevIdx];
                        runStageTransition(
                          "backward",
                          () => {
                            setTwoFactorStepIndex(prevIdx);
                            activate2faMethodStage(twoFactorUserId, prevM, twoFactorMethodsMap, twoFactorEmail);
                          },
                          "#login-2fa-otp"
                        );
                      }}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors cursor-pointer"
                    >
                      ← {twoFactorStepIndex}. Aşamaya Dön
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      runStageTransition(
                        "backward",
                        () => {
                          setIs2FA(false);
                          setTwoFactorStepIndex(0);
                          setTwoFactorCode("");
                          setTwoFactorError("");
                          setTwoFactorInfo("");
                        },
                        "#login-username"
                      );
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    ← Giriş Ekranına Geri Dön
                  </button>
                </div>
              </div>
            )}

            {!isEnteringSystem && !isForgotMode && (
              <button
                type="submit"
                enterKeyHint={is2FA && twoFactorMultiMode === "all" && twoFactorStepIndex + 1 < twoFactorActiveMethods.length ? "next" : "done"}
                disabled={isLoading || (!is2FA && lockoutSeconds > 0) || (is2FA && twoFactorCode.length < 6)}
                className="w-full py-4 mt-2 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-[0_4px_15px_rgba(99,102,241,0.3)] dark:shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:shadow-[0_6px_20px_rgba(99,102,241,0.4)] dark:hover:shadow-[0_0_25px_rgba(99,102,241,0.5)] transition-all disabled:opacity-50 disabled:cursor-not-allowed group/btn"
              >
                {isLoading ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                ) : !is2FA && lockoutSeconds > 0 ? (
                  <>
                    <Lock size={16} aria-hidden="true" />
                    <span>Giriş Geçici Olarak Kilitlendi ({formatCountdown(lockoutSeconds)})</span>
                  </>
                ) : (
                  <>
                    {is2FA
                      ? twoFactorMultiMode === "all" && twoFactorStepIndex + 1 < twoFactorActiveMethods.length
                        ? `${twoFactorStepIndex + 1}. Aşamayı Doğrula ve Devam Et`
                        : "Doğrula ve Giriş Yap"
                      : "Giriş Yap"}{" "}
                    <ArrowRight size={18} className="transition-transform group-hover/btn:translate-x-1" />
                  </>
                )}
              </button>
            )}
            {!isEnteringSystem && !isForgotMode && !is2FA && ssoUrlError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold rounded-xl flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{ssoUrlError}</span>
              </div>
            )}

            {!isEnteringSystem && !isForgotMode && !is2FA && ssoProviders.length > 0 && (
              <div className="pt-2 space-y-2.5">
                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 dark:border-slate-700/80 w-full" />
                  <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-white/90 dark:bg-slate-900/90 shrink-0">
                    veya Kurumsal SSO
                  </span>
                  <div className="border-t border-slate-200 dark:border-slate-700/80 w-full" />
                </div>
                <div className="space-y-2">
                  {ssoProviders.map((prov) => (
                    <button
                      key={`${prov.protocol}-${prov.preset}`}
                      type="button"
                      onClick={() => {
                        const base = getApiBaseUrl(backendHost);
                        const origin = typeof window !== "undefined" ? window.location.origin : "";
                        const q = new URLSearchParams();
                        if (origin) q.set("origin", origin);
                        window.location.href = `${base}${prov.login_path}?${q.toString()}`;
                      }}
                      className="w-full py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-2.5 shadow-xs transition-all cursor-pointer"
                    >
                      <KeyRound size={15} className={text} />
                      <span>{prov.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[9px] font-mono uppercase text-slate-500 dark:text-slate-300">
                        {prov.protocol === "oidc" ? "OIDC" : "SAML 2.0"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
          </div>
        </div>

        {/* Bottom 3 Capability Pills */}
        <div className="mt-5 flex items-center justify-center gap-2.5 flex-wrap">
          <span className="px-3.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-sm text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 backdrop-blur-md">
            <Bot size={14} className="text-indigo-500 shrink-0" aria-hidden="true" />
            <span>AI Sesli Asistan</span>
          </span>
          <span className="px-3.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-sm text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 backdrop-blur-md">
            <MessageSquare size={14} className="text-emerald-500 shrink-0" aria-hidden="true" />
            <span>Omnichannel</span>
          </span>
          <span className="px-3.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-sm text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 backdrop-blur-md">
            <img src="/runa-logo.png?v=2" alt="Runa" className="w-4 h-4 object-contain shrink-0 rounded" />
            <span>Runa Mobil</span>
          </span>
        </div>
        
        {/* Footer info */}
        <div className="text-center mt-5">
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold tracking-wide">
            &copy; {new Date().getFullYear()} NORNİA. Tüm hakları saklıdır.
          </p>
        </div>
      </div>

      {/* WCAG 2.2.2 Pause/Play control for continuous background wave motion */}
      {!isEnteringSystem && (
        <button
          type="button"
          onClick={() => setWavesPaused((prev) => !prev)}
          aria-label={wavesPaused ? "Arka plan animasyonunu oynat" : "Arka plan animasyonunu duraklat"}
          title={wavesPaused ? "Arka plan animasyonunu oynat" : "Arka plan animasyonunu duraklat"}
          className="absolute bottom-4 right-4 z-20 inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/75 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-800 shadow-sm backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {wavesPaused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
