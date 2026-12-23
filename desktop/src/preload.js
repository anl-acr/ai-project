const { contextBridge, ipcRenderer } = require("electron");

// Synchronously retrieve active desktop session & preferences before web page scripts execute
let bootState = null;
try {
  bootState = ipcRenderer.sendSync("aida:get-boot-state-sync");
} catch (e) {
  bootState = null;
}

// Automatically hydrate authenticated session into the PBX workspace origin before Next.js mounts
if (bootState && bootState.session && bootState.uiOrigin && typeof window !== "undefined") {
  try {
    const currentOrigin = window.location.origin;
    if (currentOrigin && currentOrigin === bootState.uiOrigin) {
      sessionStorage.setItem("aida_desktop_mode", "1");
      sessionStorage.setItem("is_logged_in", "true");
      sessionStorage.setItem("current_user_id", String(bootState.session.userId));
      if (bootState.session.accessToken) {
        sessionStorage.setItem("nornia_auth_token", String(bootState.session.accessToken));
      }
      if (bootState.justLoggedIn) {
        sessionStorage.setItem("aida_just_logged_in", "1");
      }
      if (bootState.rememberMe) {
        localStorage.setItem("is_logged_in", "true");
        localStorage.setItem("current_user_id", String(bootState.session.userId));
        if (bootState.session.accessToken) {
          localStorage.setItem("nornia_auth_token", String(bootState.session.accessToken));
        }
      }
      if (bootState.session.tenantId) {
        localStorage.setItem("active_tenant_id", String(bootState.session.tenantId));
      }
      if (bootState.uiLanguage === "tr" || bootState.uiLanguage === "en") {
        localStorage.setItem("aida_ui_lang", bootState.uiLanguage);
      }
      if (bootState.audioPrefs) {
        if (bootState.audioPrefs.micLabel && !localStorage.getItem("selected_mic_label")) {
          localStorage.setItem("selected_mic_label", bootState.audioPrefs.micLabel);
        }
        if (bootState.audioPrefs.speakerLabel && !localStorage.getItem("selected_speaker_label")) {
          localStorage.setItem("selected_speaker_label", bootState.audioPrefs.speakerLabel);
        }
        if (bootState.audioPrefs.ringtoneSpeakerLabel && !localStorage.getItem("selected_ringtone_speaker_label")) {
          localStorage.setItem("selected_ringtone_speaker_label", bootState.audioPrefs.ringtoneSpeakerLabel);
        }
      }
    }
  } catch (e) {}
}

// Forward Main-process commands (from OS Notifications & System Tray) to the web workspace as CustomEvents
ipcRenderer.on("aida:dispatch-window-event", (_event, payload) => {
  if (!payload || !payload.name || typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(payload.name, { detail: payload.detail || null }));
  } catch (e) {}
});

function rebrandTextValueToRuna(str) {
  if (!str || typeof str !== "string") return str;
  if (!/aida|aİda|aıda|runa|web\s+telefon|web\s+phone/i.test(str)) return str;
  return str
    .replace(/Web\s+Telefon/gi, "Telefon")
    .replace(/Web\s+Phone/gi, "Telefon")
    .replace(/AIDA\s+Agent/gi, "Runa")
    .replace(/AIDA\s+Mobile/gi, "Runa")
    .replace(/RUNA\s+Agent/gi, "Runa")
    .replace(/RUNA\s+Mobile/gi, "Runa")
    .replace(/AIDA-Mobile-iOS/gi, "Runa-Mobile-iOS")
    .replace(/RUNA-Mobile-iOS/gi, "Runa-Mobile-iOS")
    .replace(/AIDA\s+PBX/gi, "Runa PBX")
    .replace(/RUNA\s+PBX/gi, "Runa PBX")
    .replace(/AİDA/g, "Runa")
    .replace(/AIDA/g, "Runa")
    .replace(/RUNA/g, "Runa")
    .replace(/Aida/g, "Runa")
    .replace(/@aida\.local/gi, "@runa.local")
    .replace(/aida-backend/gi, "runa-backend")
    .replace(/aida-agent:\/\//gi, "runa://")
    .replace(/aida-mobile:\/\//gi, "runa-mobile://")
    .replace(/(?<![/.])\baida\b(?![/.])/gi, "Runa");
}

function injectDesktopStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("runa-desktop-custom-styles")) return;
  const style = document.createElement("style");
  style.id = "runa-desktop-custom-styles";
  style.textContent = `
    /* 1. Hide bottom-right "Web Telefon / Web Phone" floating widget on Desktop */
    div.fixed.bottom-5.right-5.z-\\[9999\\] {
      display: none !important;
    }

    /* 2. Remove Refresh buttons across all tabs (Missed Calls, History, Voicemail, Chat, etc.) */
    button[title="Listeyi Yenile"],
    button[title="Sesli postaları yenile"],
    button[title="Yenile"],
    button[title*="Yenile"],
    button[title*="yenile"] {
      display: none !important;
    }

    /* 3. Hide "Uygulamalar & İndir" and "Sunucu Adresini Değiştir" in Avatar dropdown & Profile modal */
    [data-runa-hide-desktop-menu="1"] {
      display: none !important;
    }

    /* 4. Kayıp Çağrılar: Keep title + switcher on left and Search + red (+) button on top-right */
    [data-runa-desktop-missed="1"] > div > div:first-child {
      display: flex !important;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 12px !important;
      width: 100% !important;
    }
    [data-runa-desktop-missed="1"] > div > div:first-child > div:first-child {
      display: flex !important;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      align-items: center !important;
      gap: 12px !important;
      width: auto !important;
      min-width: 0 !important;
    }
    [data-runa-desktop-missed="1"] > div > div:first-child > div:last-child {
      display: flex !important;
      flex-direction: row !important;
      flex-wrap: nowrap !important;
      align-items: center !important;
      justify-content: flex-end !important;
      gap: 8px !important;
      width: auto !important;
      margin-left: auto !important;
      flex-shrink: 0 !important;
    }
  `;
  document.head.appendChild(style);
}

function rebrandDomToRuna() {
  try {
    if (typeof document === "undefined") return;
    injectDesktopStyles();
    if (document.title && /aida|aİda|runa/i.test(document.title)) {
      document.title = "Runa";
    }
    if (!document.body) return;

    // 0. Ensure topbar Runa R logo is applied
    const topbarLogoBox = document.querySelector("header.aida-app-topbar > div:first-child > div:first-child > div:first-child");
    if (topbarLogoBox && topbarLogoBox.getAttribute("data-runa-logo-applied") !== "1") {
      topbarLogoBox.setAttribute("data-runa-logo-applied", "1");
      topbarLogoBox.className = "h-8 w-8 shrink-0 rounded-xl flex items-center justify-center overflow-hidden shadow-sm bg-white dark:bg-slate-900";
      topbarLogoBox.innerHTML = `<svg viewBox="0 0 1024 1024" width="32" height="32" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="nDeskBg" x1="12%" y1="4%" x2="88%" y2="96%"><stop offset="0%" stop-color="#5D7791"/><stop offset="52%" stop-color="#445D76"/><stop offset="100%" stop-color="#2D4257"/></linearGradient><linearGradient id="nDeskB" x1="0%" y1="60%" x2="100%" y2="30%"><stop offset="0%" stop-color="#C7D9E8" stop-opacity="0.48"/><stop offset="50%" stop-color="#E7F1F9" stop-opacity="0.64"/><stop offset="100%" stop-color="#B5CBE0" stop-opacity="0.54"/></linearGradient><linearGradient id="nDeskF" x1="0%" y1="20%" x2="100%" y2="80%"><stop offset="0%" stop-color="#EAF3FB" stop-opacity="0.80"/><stop offset="32%" stop-color="#FFFFFF" stop-opacity="0.96"/><stop offset="68%" stop-color="#DCE9F5" stop-opacity="0.90"/><stop offset="100%" stop-color="#F3F8FD" stop-opacity="0.85"/></linearGradient></defs><rect width="1024" height="1024" rx="228" fill="url(#nDeskBg)"/><rect x="10" y="10" width="1004" height="1004" rx="218" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="10"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M 164 574 C 282 460, 392 488, 512 528 C 632 568, 742 560, 860 442" stroke="url(#nDeskB)" stroke-width="94"/><path d="M 164 520 C 276 332, 396 326, 512 508 C 628 690, 748 692, 860 510" stroke="url(#nDeskF)" stroke-width="104"/></g></svg>`;
    }

    // 1. Ensure topbar connected server pill always displays the true connected host (window.location.host)
    const realHost = (typeof window !== "undefined" && window.location && window.location.host) ? window.location.host : "";
    if (realHost) {
      document.querySelectorAll('header.aida-app-topbar span[title^="Bağlı Santral:"]').forEach((badge) => {
        badge.setAttribute("title", "Bağlı Santral: " + realHost);
        badge.setAttribute("data-runa-real-host", "1");
        const labelSpan = badge.querySelector("span.truncate");
        if (labelSpan && labelSpan.textContent !== realHost) {
          labelSpan.textContent = realHost;
        }
      });
    }

    // 2. Hide "Uygulamalar & İndir" and "Sunucu Adresini Değiştir" buttons in Avatar dropdown & Profile Settings modal
    document.querySelectorAll("button").forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      if (
        txt.includes("Uygulamalar & İndir") ||
        txt.includes("Sunucu Adresini Değiştir")
      ) {
        if (btn.getAttribute("data-runa-hide-desktop-menu") !== "1") {
          btn.setAttribute("data-runa-hide-desktop-menu", "1");
        }
      }
    });

    // 3. Tag Kayıp Çağrılar & Sesli Posta Kutusu roots and resolve Voicemail contact names
    document.querySelectorAll("h2").forEach((h2) => {
      const h2Txt = (h2.textContent || "").trim();
      if (h2Txt.includes("Kayıp Çağrılar")) {
        const root = h2.closest(".overflow-y-auto");
        if (root && root.getAttribute("data-runa-desktop-missed") !== "1") {
          root.setAttribute("data-runa-desktop-missed", "1");
        }
      } else if (h2Txt.includes("Sesli Posta Kutusu")) {
        const root = h2.closest(".overflow-y-auto");
        if (root) {
          try {
            const nowTs = Date.now();
            if (!window.__runaVmContactsMap) {
              window.__runaVmContactsMap = {};
            }
            if (!window.__runaVmContactsFetching && (!window.__runaVmContactsTs || (nowTs - window.__runaVmContactsTs) > 30000)) {
              window.__runaVmContactsFetching = true;
              Promise.all([
                fetch("/api/contacts", { credentials: "include" }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
                fetch("/api/agent/directory", { credentials: "include" }).then((r) => (r.ok ? r.json() : [])).catch(() => [])
              ])
                .then((resArr) => {
                  const cList = Array.isArray(resArr[0]) ? resArr[0] : [];
                  const dList = Array.isArray(resArr[1]) ? resArr[1] : [];
                  const map = {};
                  cList.forEach((c) => {
                    if (!c) return;
                    const rawP = String(c.phone_number || c.phone || "");
                    const d = rawP.replace(/\D+/g, "");
                    const nm = ((c.first_name || "") + " " + (c.last_name || "")).trim() || String(c.name || "").trim();
                    if (d && nm) {
                      map[d] = nm;
                      if (d.length >= 10) map[d.slice(-10)] = nm;
                    }
                  });
                  dList.forEach((u) => {
                    if (!u) return;
                    const nm = String(u.full_name || u.name || u.username || "").trim();
                    if (!nm) return;
                    if (u.extension) map[String(u.extension).trim()] = nm;
                    ["phone", "gsm", "mobile", "phone_number"].forEach((k) => {
                      const d = String(u[k] || "").replace(/\D+/g, "");
                      if (d) {
                        map[d] = nm;
                        if (d.length >= 10) map[d.slice(-10)] = nm;
                      }
                    });
                  });
                  window.__runaVmContactsMap = map;
                  window.__runaVmContactsTs = Date.now();
                  window.__runaVmContactsFetching = false;
                })
                .catch(() => {
                  window.__runaVmContactsFetching = false;
                });
            }
            const cmap = window.__runaVmContactsMap || {};
            root.querySelectorAll("span.text-sm.font-extrabold").forEach((sp) => {
              const rawTxt = (sp.textContent || "").trim();
              if (!rawTxt || rawTxt.includes("(")) return;
              const digits = rawTxt.replace(/\D+/g, "");
              if (digits.length < 3) return;
              const matchedName = cmap[digits] || (digits.length >= 10 ? cmap[digits.slice(-10)] : "");
              if (matchedName) {
                sp.textContent = matchedName + " (" + rawTxt + ")";
              }
            });
          } catch (e) {}
        }
      }
    });

    document.querySelectorAll("span").forEach((sp) => {
      if (sp.children.length === 0) {
        const t = (sp.textContent || "").trim();
        if (t === "AI" || t === "Aİ" || t === "RU" || t === "Runa" || t === "RUNA" || t === "Nornia") {
          const next = sp.nextSibling;
          if (t === "Runa" || t === "RUNA" || t === "Nornia") {
            sp.textContent = "Runa";
            sp.setAttribute("data-runa-brand", "1");
            sp.classList.remove("text-rose-600", "text-rose-500", "dark:text-rose-500", "drop-shadow-sm");
            sp.style.backgroundImage = "linear-gradient(90deg, #16A34A 0%, #0284C7 28%, #7C3AED 58%, #DB2777 80%, #EA580C 100%)";
            sp.style.webkitBackgroundClip = "text";
            sp.style.backgroundClip = "text";
            sp.style.webkitTextFillColor = "transparent";
            sp.style.color = "transparent";
          } else if (next && next.nodeType === 3 && /^\s*(DA|NA)\b/i.test(next.nodeValue || "")) {
            sp.textContent = "Runa";
            sp.setAttribute("data-runa-brand", "1");
            sp.classList.remove("text-rose-600", "text-rose-500", "dark:text-rose-500", "drop-shadow-sm");
            sp.style.backgroundImage = "linear-gradient(90deg, #16A34A 0%, #0284C7 28%, #7C3AED 58%, #DB2777 80%, #EA580C 100%)";
            sp.style.webkitBackgroundClip = "text";
            sp.style.backgroundClip = "text";
            sp.style.webkitTextFillColor = "transparent";
            sp.style.color = "transparent";
            next.nodeValue = (next.nodeValue || "").replace(/^\s*(DA|NA)(\s+(Agent|Mobile))?/i, "");
            let sib = next.nextSibling;
            while (sib && sib.nodeType === 3) {
              const curSib = sib;
              sib = sib.nextSibling;
              if (/^\s*(Agent|Mobile)\s*$/i.test(curSib.nodeValue || "")) {
                curSib.nodeValue = "";
              }
            }
          }
        }
      }
    });

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parentEl = node.parentElement;
      const parentTag = parentEl ? parentEl.tagName : "";
      if (parentTag === "SCRIPT" || parentTag === "STYLE" || parentTag === "NOSCRIPT") continue;
      if (parentEl && parentEl.closest('[data-runa-real-host="1"]')) continue;
      const val = node.nodeValue;
      if (val && /aida|aİda|aıda|RUNA|Web\s+Telefon|Web\s+Phone/i.test(val)) {
        const nextVal = rebrandTextValueToRuna(val);
        if (nextVal !== val) {
          node.nodeValue = nextVal;
        }
      }
    }

    document.querySelectorAll("[title],[placeholder],[aria-label],[alt],[download]").forEach((el) => {
      if (el.getAttribute("data-runa-real-host") === "1") return;
      ["title", "placeholder", "aria-label", "alt", "download"].forEach((attr) => {
        const v = el.getAttribute(attr);
        if (v && /aida|aİda|aıda|RUNA|Web\s+Telefon|Web\s+Phone/i.test(v)) {
          const nv = rebrandTextValueToRuna(v);
          if (nv !== v) el.setAttribute(attr, nv);
        }
      });
    });
  } catch (e) {}
}

if (typeof window !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    rebrandDomToRuna();
    try {
      const obs = new MutationObserver(() => rebrandDomToRuna());
      obs.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true,
        characterData: true
      });
    } catch (e) {}
  });
}

contextBridge.exposeInMainWorld("aidaDesktop", {
  isDesktop: true,
  platform: process.platform,
  appName: (bootState && bootState.appName) || "Runa",
  version: (bootState && bootState.version) || "2.9.5",

  getConfigSync: () => {
    try {
      return ipcRenderer.sendSync("aida:get-boot-state-sync");
    } catch (e) {
      return bootState || {};
    }
  },

  probeHost: (rawHost) => ipcRenderer.invoke("aida:probe-host", rawHost),
  login: (payload) => ipcRenderer.invoke("aida:login", payload),
  loginWithUrl: (payload) => ipcRenderer.invoke("aida:login-with-url", payload),
  send2faCode: (payload) => ipcRenderer.invoke("aida:send-2fa", payload),
  verify2faCode: (payload) => ipcRenderer.invoke("aida:verify-2fa", payload),
  removeRecentHost: (hostStr) => ipcRenderer.invoke("aida:remove-recent-host", hostStr),

  reconnectWorkspace: () => ipcRenderer.invoke("aida:reconnect-workspace"),
  disconnectServer: () => ipcRenderer.invoke("aida:disconnect-server"),

  updatePreferences: (patch) => ipcRenderer.invoke("aida:update-preferences", patch),

  notify: (payload) => ipcRenderer.send("aida:notify", payload),
  closeNotification: (notifId) => ipcRenderer.send("aida:close-notification", notifId),
  focusWindow: (opts) => ipcRenderer.send("aida:focus-window", opts || {}),
  updateTrayState: (trayState) => ipcRenderer.send("aida:update-tray-state", trayState || {}),
  openExternalUrl: (rawUrl) => ipcRenderer.invoke("aida:open-external-url", rawUrl),
  consumePendingDial: () => {
    try {
      return ipcRenderer.sendSync("aida:consume-pending-dial");
    } catch (e) {
      return null;
    }
  },
  onPowerEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => {
      try {
        callback(payload || {});
      } catch (e) {}
    };
    ipcRenderer.on("aida:power-event", listener);
    return () => {
      try {
        ipcRenderer.removeListener("aida:power-event", listener);
      } catch (e) {}
    };
  }
});
