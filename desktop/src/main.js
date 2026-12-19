const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  ipcMain,
  session,
  powerSaveBlocker,
  powerMonitor,
  systemPreferences,
  nativeImage,
  shell
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const http = require("http");
const https = require("https");
const { URL } = require("url");
const { APP_BRAND, loadAppConfig, saveAppConfig } = require("./config");

const MAC_LAUNCH_AGENT_LABEL = "com.runa.agent.desktop";

function getMacLaunchAgentPlistPath() {
  try {
    return path.join(os.homedir(), "Library", "LaunchAgents", `${MAC_LAUNCH_AGENT_LABEL}.plist`);
  } catch (e) {
    return "";
  }
}

function syncMacLaunchAgentPlist(enabled) {
  if (process.platform !== "darwin") return;
  const plistPath = getMacLaunchAgentPlistPath();
  if (!plistPath) return;

  try {
    if (!enabled) {
      if (fs.existsSync(plistPath)) {
        fs.unlinkSync(plistPath);
      }
      return;
    }

    // Resolve installed /Applications/Runa.app executable or current packaged executable
    const standardAppExec = "/Applications/Runa.app/Contents/MacOS/Runa";
    let execTarget = "";
    if (app.isPackaged) {
      execTarget = process.execPath;
    } else if (fs.existsSync(standardAppExec)) {
      execTarget = standardAppExec;
    }

    if (!execTarget) return;

    const launchAgentsDir = path.dirname(plistPath);
    fs.mkdirSync(launchAgentsDir, { recursive: true });

    const plistXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${MAC_LAUNCH_AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${execTarget}</string>
    <string>--autostart</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>ProcessType</key>
  <string>Interactive</string>
</dict>
</plist>
`;
    fs.writeFileSync(plistPath, plistXml, "utf-8");
  } catch (err) {
    console.warn("[RUNA AutoStart] macOS LaunchAgent sync warning:", err.message);
  }
}

function applyAutoStartSetting(enabled, { persist = true } = {}) {
  const boolVal = Boolean(enabled);
  try {
    if (process.platform === "win32") {
      if (boolVal) {
        app.setLoginItemSettings({
          openAtLogin: true,
          openAsHidden: false,
          path: process.execPath,
          args: ["--autostart"]
        });
      } else {
        app.setLoginItemSettings({
          openAtLogin: false,
          path: process.execPath,
          args: ["--autostart"]
        });
        app.setLoginItemSettings({
          openAtLogin: false,
          path: process.execPath,
          args: []
        });
      }
    } else if (process.platform === "darwin") {
      app.setLoginItemSettings({
        openAtLogin: boolVal,
        openAsHidden: false
      });
      syncMacLaunchAgentPlist(boolVal);
    } else {
      app.setLoginItemSettings({
        openAtLogin: boolVal,
        openAsHidden: false
      });
    }
  } catch (err) {
    console.warn("[RUNA AutoStart] OS login item setting warning:", err.message);
  }

  if (persist) {
    return saveAppConfig({ startOnBoot: boolVal });
  }
  return loadAppConfig();
}

// Ensure ringtones and WebRTC streams never pause or throttle when minimized to System Tray
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

if (process.platform === "win32") {
  app.setAppUserModelId(APP_BRAND.appId);
}
app.setName(APP_BRAND.appName);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let justLoggedInFlag = false;
let powerSaveId = null;
const activeNotifications = new Map();

let liveTrayState = {
  fullName: "",
  extension: "",
  profileId: "available",
  profileLabel: "Uygun",
  registered: false,
  callStatus: "Idle"
};

// Prevent duplicate instances so the same agent extension never double-registers SIP
let pendingDeepLinkUrl = null;
let pendingDialNumber = null;

function isDialProtocolUrl(arg) {
  if (typeof arg !== "string") return false;
  const lower = arg.trim().toLowerCase();
  return lower.startsWith("tel:") || lower.startsWith("callto:");
}

function parseDialProtocolNumber(rawUrl) {
  if (!isDialProtocolUrl(rawUrl)) return "";
  let cleaned = String(rawUrl).trim().replace(/^(tel|callto):(\/\/)?/i, "");
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch (e) {}
  // Strip query/params like ;phone-context=... or ?...
  cleaned = cleaned.split(/[;?]/)[0].trim();
  // Keep leading + and valid dial characters (digits, *, #)
  const hasPlus = cleaned.startsWith("+");
  const digits = cleaned.replace(/[^0-9*#]/g, "");
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

function openExternalSafeUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    shell.openExternal(parsed.toString()).catch(() => {});
    return true;
  } catch (e) {
    return false;
  }
}

function triggerDesktopDial(dialNum) {
  const num = String(dialNum || "").trim();
  if (!num) return false;
  restoreAndFocusMainWindow({ urgent: false });
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    const currentUrl = mainWindow.webContents.getURL() || "";
    if (currentUrl.startsWith("http")) {
      dispatchToWorkspace("TRIGGER_CALL", num);
      pendingDialNumber = null;
      return true;
    }
  }
  pendingDialNumber = num;
  return true;
}

function handleIncomingProtocolUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return;
  if (isDialProtocolUrl(rawUrl)) {
    const num = parseDialProtocolNumber(rawUrl);
    if (num) triggerDesktopDial(num);
    return;
  }
  performMagicUrlLogin(rawUrl).catch(() => {});
}

function extractProtocolArg(argv = []) {
  for (const arg of argv) {
    if (
      typeof arg === "string" &&
      (arg.startsWith("runa://") ||
        arg.startsWith("runa-agent://") ||
        arg.startsWith("aida-agent://") ||
        isDialProtocolUrl(arg))
    ) {
      return arg;
    }
  }
  return null;
}

try {
  ["runa", "runa-agent", "aida-agent", "tel", "callto"].forEach((scheme) => {
    try {
      if (!app.isDefaultProtocolClient(scheme)) {
        app.setAsDefaultProtocolClient(scheme);
      }
    } catch (e) {}
  });
} catch (e) {}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    restoreAndFocusMainWindow({ urgent: false });
    const deepUrl = extractProtocolArg(commandLine);
    if (deepUrl) {
      handleIncomingProtocolUrl(deepUrl);
    }
  });
}

app.on("open-url", (event, urlStr) => {
  event.preventDefault();
  if (mainWindow && !mainWindow.isDestroyed()) {
    restoreAndFocusMainWindow({ urgent: false });
    handleIncomingProtocolUrl(urlStr);
  } else {
    pendingDeepLinkUrl = urlStr;
  }
});

function getTrustedHostname() {
  const cfg = loadAppConfig();
  try {
    if (cfg.uiOrigin) return new URL(cfg.uiOrigin).hostname;
    if (cfg.apiOrigin) return new URL(cfg.apiOrigin).hostname;
  } catch (e) {}
  return "";
}

// Allow self-signed / LAN IP SSL certificates for the configured PBX server & Asterisk WSS (:8089)
app.on("certificate-error", (event, _webContents, urlStr, _error, _certificate, callback) => {
  try {
    const parsed = new URL(urlStr);
    const trustedHost = getTrustedHostname();
    const isPrivateIp =
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname.startsWith("192.168.") ||
      parsed.hostname.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(parsed.hostname);

    if ((trustedHost && parsed.hostname === trustedHost) || isPrivateIp) {
      event.preventDefault();
      callback(true);
      return;
    }
  } catch (e) {}
  callback(false);
});

/**
 * Low-level HTTP/HTTPS JSON & text requester (supports self-signed PBX certificates on LAN).
 */
function nodeRequest(targetUrl, { method = "GET", headers = {}, body = null, timeoutMs = 5500, redirectCount = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (err) {
      return reject(new Error("Geçersiz sunucu adresi formatı."));
    }

    const isHttps = parsed.protocol === "https:";
    const lib = isHttps ? https : http;
    const payloadStr = body ? (typeof body === "string" ? body : JSON.stringify(body)) : null;

    const reqHeaders = {
      Accept: "application/json, text/html, */*",
      ...(payloadStr
        ? {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payloadStr)
          }
        : {}),
      ...headers
    };

    const req = lib.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method,
        headers: reqHeaders,
        rejectUnauthorized: false,
        timeout: timeoutMs
      },
      (res) => {
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers &&
          res.headers.location &&
          redirectCount < 4
        ) {
          res.resume();
          let nextUrl;
          try {
            nextUrl = new URL(res.headers.location, targetUrl).toString();
          } catch (e) {
            nextUrl = res.headers.location;
          }
          return nodeRequest(nextUrl, {
            method: res.statusCode === 303 ? "GET" : method,
            headers,
            body: res.statusCode === 303 ? null : body,
            timeoutMs,
            redirectCount: redirectCount + 1
          }).then(resolve, reject);
        }

        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf-8");
          let json = null;
          try {
            json = JSON.parse(text);
          } catch (e) {}
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            headers: res.headers || {},
            text,
            json
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Sunucu yanıt vermedi (Zaman aşımı)."));
    });
    req.on("error", (err) => {
      reject(err);
    });

    if (payloadStr) {
      req.write(payloadStr);
    }
    req.end();
  });
}

/**
 * Normalizes any user-entered Host string (e.g. "santral.firma.com", "192.168.1.50", "localhost:8000")
 * and discovers both the API origin and the Web UI origin.
 */
async function resolveServerOrigins(rawHostInput) {
  let raw = String(rawHostInput || "").trim();
  if (!raw) {
    throw new Error("Lütfen sunucu adresini (Host) giriniz.");
  }

  // Strip accidental path suffixes like /login or /api
  raw = raw.replace(/\/+(login|agent-desktop|api.*)?$/i, "");

  const hasExplicitProtocol = /^https?:\/\//i.test(raw);
  let cleanHostPart = raw.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!cleanHostPart) {
    throw new Error("Geçersiz sunucu adresi.");
  }
  if (cleanHostPart.toLowerCase() === "runa.saphira.com.tr") {
    cleanHostPart = "aida.saphira.com.tr";
    raw = raw.replace(/runa\.saphira\.com\.tr/i, "aida.saphira.com.tr");
  }

  const isLocalOrLan =
    cleanHostPart.startsWith("localhost") ||
    cleanHostPart.startsWith("127.0.0.1") ||
    cleanHostPart.startsWith("192.168.") ||
    cleanHostPart.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(cleanHostPart);

  const candidates = [];
  if (hasExplicitProtocol) {
    candidates.push(raw);
  } else if (isLocalOrLan) {
    candidates.push(`http://${cleanHostPart}`);
    candidates.push(`https://${cleanHostPart}`);
    if (!cleanHostPart.includes(":")) {
      candidates.push(`http://${cleanHostPart}:3000`);
      candidates.push(`http://${cleanHostPart}:8000`);
    }
  } else {
    candidates.push(`https://${cleanHostPart}`);
    candidates.push(`http://${cleanHostPart}`);
    if (!cleanHostPart.includes(":")) {
      candidates.push(`https://${cleanHostPart}:8000`);
      candidates.push(`http://${cleanHostPart}:8000`);
      candidates.push(`http://${cleanHostPart}:3000`);
    }
  }

  let matchedApiOrigin = "";
  let versionInfo = null;

  for (const base of candidates) {
    try {
      const res = await nodeRequest(`${base}/api/settings/version`, { timeoutMs: 4200 });
      if (res.ok && res.json && res.json.version) {
        matchedApiOrigin = base;
        versionInfo = res.json;
        break;
      }
    } catch (e) {}
  }

  if (!matchedApiOrigin) {
    throw new Error("Belirtilen sunucuda RUNA servisine ulaşılamadı. Adresi veya ağ bağlantınızı kontrol edin.");
  }

  // Verify whether matchedApiOrigin also serves the Next.js HTML workspace (Reverse Proxy / :3000)
  let matchedUiOrigin = matchedApiOrigin;
  try {
    const rootRes = await nodeRequest(`${matchedApiOrigin}/?desktop=1`, { timeoutMs: 3500 });
    const contentType = String(rootRes.headers["content-type"] || "").toLowerCase();
    const looksLikeHtml = contentType.includes("text/html") || rootRes.text.includes("__NEXT_DATA__") || rootRes.text.includes("<html");

    if (!looksLikeHtml) {
      // User likely entered the raw FastAPI port (e.g. :8000); check sibling port :3000 or port 80/443
      const parsedApi = new URL(matchedApiOrigin);
      const uiFallbacks = [
        `${parsedApi.protocol}//${parsedApi.hostname}:3000`,
        `https://${parsedApi.hostname}`,
        `http://${parsedApi.hostname}`
      ];
      for (const uiCand of uiFallbacks) {
        if (uiCand === matchedApiOrigin) continue;
        try {
          const uiRes = await nodeRequest(`${uiCand}/?desktop=1`, { timeoutMs: 3000 });
          const uiCt = String(uiRes.headers["content-type"] || "").toLowerCase();
          if (uiRes.ok && (uiCt.includes("text/html") || uiRes.text.includes("__NEXT_DATA__"))) {
            matchedUiOrigin = uiCand;
            break;
          }
        } catch (e2) {}
      }
    }
  } catch (e) {}

  const displayHost = new URL(matchedUiOrigin).host;
  return {
    displayHost,
    apiOrigin: matchedApiOrigin,
    uiOrigin: matchedUiOrigin,
    version: versionInfo?.version || "Aktif",
    environment: versionInfo?.environment || "On-Premise"
  };
}

function getAppIconPath() {
  return path.join(__dirname, "..", "assets", "icon.png");
}

function getTrayIconPath() {
  return path.join(__dirname, "..", "assets", "tray.png");
}

function restoreAndFocusMainWindow({ urgent = false } = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();

  if (urgent) {
    if (process.platform === "darwin" && app.dock) {
      app.dock.bounce("critical");
    } else if (process.platform === "win32") {
      mainWindow.flashFrame(true);
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.flashFrame(false);
        }
      }, 4500);
    }
  }
}

function dispatchToWorkspace(eventName, detail = null) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("aida:dispatch-window-event", {
    name: eventName,
    detail
  });
}

function loadLocalLoginScreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadFile(path.join(__dirname, "login", "login.html"));
  rebuildTrayMenu();
}

function loadWorkspaceScreen(uiOrigin) {
  if (!mainWindow || mainWindow.isDestroyed() || !uiOrigin) return;
  const targetUrl = `${uiOrigin.replace(/\/+$/, "")}/?desktop=1`;
  mainWindow.loadURL(targetUrl);
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const cfg = loadAppConfig();
  const isEn = cfg.uiLanguage === "en";
  const isConnected = Boolean(cfg.session && cfg.uiOrigin);

  const statusLine = isConnected
    ? `${liveTrayState.fullName || cfg.session.fullName || cfg.session.username}${
        liveTrayState.extension || cfg.session.extension
          ? ` (${isEn ? "Ext" : "Dahili"} ${liveTrayState.extension || cfg.session.extension})`
          : ""
      }`
    : isEn ? "Not Signed In" : "Oturum Açılmadı";

  const sipBadge = isConnected
    ? liveTrayState.callStatus === "InCall"
      ? isEn ? "📞 In Call" : "📞 Görüşmede"
      : liveTrayState.callStatus === "Ringing"
      ? isEn ? "🔔 Incoming Call!" : "🔔 Çağrı Geliyor!"
      : liveTrayState.registered
      ? isEn
        ? `🟢 Phone Ready • ${liveTrayState.profileLabel || "Available"}`
        : `🟢 Telefon Hazır • ${liveTrayState.profileLabel || "Uygun"}`
      : isEn ? "🟡 Connecting..." : "🟡 Bağlanıyor..."
    : isEn ? "⚪ Waiting for Server" : "⚪ Sunucu Bekleniyor";

  tray.setToolTip(`${APP_BRAND.appName} — ${statusLine} (${sipBadge})`);

  const template = [
    {
      label: `${APP_BRAND.appName} (${cfg.serverHost || (isEn ? "Local" : "Yerel")})`,
      enabled: false
    },
    {
      label: `${statusLine} — ${sipBadge}`,
      enabled: false
    },
    { type: "separator" },
    {
      label: isEn ? "Show Window" : "Pencereyi Göster",
      click: () => restoreAndFocusMainWindow()
    }
  ];

  if (isConnected) {
    template.push(
      {
        label: isEn ? "Change Status" : "Durum Değiştir",
        submenu: [
          {
            label: isEn ? "🟢 Available (Ready for Calls)" : "🟢 Uygun (Çağrıya Açık)",
            type: "radio",
            checked: liveTrayState.profileId === "available",
            click: () => {
              restoreAndFocusMainWindow();
              dispatchToWorkspace("SWITCH_AGENT_PROFILE_FROM_TRAY", { profileId: "available" });
            }
          },
          {
            label: isEn ? "🟡 Away / Short Break" : "🟡 Uzakta / Kısa Mola",
            type: "radio",
            checked: liveTrayState.profileId === "away",
            click: () => {
              dispatchToWorkspace("SWITCH_AGENT_PROFILE_FROM_TRAY", { profileId: "away" });
            }
          },
          {
            label: isEn ? "🔴 In a Meeting / Do Not Disturb" : "🔴 Toplantıda / Rahatsız Etmeyin",
            type: "radio",
            checked: liveTrayState.profileId === "meeting",
            click: () => {
              dispatchToWorkspace("SWITCH_AGENT_PROFILE_FROM_TRAY", { profileId: "meeting" });
            }
          }
        ]
      },
      {
        label: isEn ? "🎧 Audio & Ringtone Devices..." : "🎧 Ses & Çalma Aygıtları...",
        click: () => {
          restoreAndFocusMainWindow();
          dispatchToWorkspace("OPEN_HARDWARE_SETTINGS");
        }
      },
      { type: "separator" },
      {
        label: isEn ? "Switch Server / Log Out" : "Sunucu Değiştir / Oturumu Kapat",
        click: () => {
          restoreAndFocusMainWindow();
          dispatchToWorkspace("TRIGGER_DESKTOP_LOGOUT");
        }
      }
    );
  }

  template.push(
    { type: "separator" },
    {
      label: isEn ? "🚀 Start Automatically on Boot" : "🚀 Bilgisayar Açıldığında Otomatik Başlat",
      type: "checkbox",
      checked: Boolean(cfg.startOnBoot),
      click: (menuItem) => {
        const updated = applyAutoStartSetting(Boolean(menuItem.checked), { persist: true });
        rebuildTrayMenu();
        dispatchToWorkspace("DESKTOP_PREFS_SYNC", updated);
      }
    },
    { type: "separator" },
    {
      label: isEn ? `Quit ${APP_BRAND.appName}` : `${APP_BRAND.appName} Uygulamasından Çık`,
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  );

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function setupSystemTray() {
  try {
    const iconPath = getTrayIconPath();
    let img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      img = img.resize({ width: 18, height: 18 });
    }
    tray = new Tray(img);
    tray.on("click", () => {
      restoreAndFocusMainWindow();
    });
    tray.on("double-click", () => {
      restoreAndFocusMainWindow();
    });
    rebuildTrayMenu();
  } catch (err) {
    console.warn("[RUNA Tray] Tray initialization warning:", err.message);
  }
}

function setupPermissionsAndCertificates() {
  const ses = session.defaultSession;
  const allowedPerms = new Set([
    "media",
    "audioCapture",
    "speaker-selection",
    "notifications",
    "fullscreen",
    "clipboard-sanitized-write",
    "hid"
  ]);

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPerms.has(permission));
  });

  ses.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPerms.has(permission);
  });

  ses.setDevicePermissionHandler((details) => {
    if (!details || details.deviceType === "hid") return true;
    return true;
  });

  // Auto-select standard USB Telephony headsets (Jabra, Poly/Plantronics, EPOS, Yealink, Logitech, etc.)
  const knownHeadsetVendors = new Set([
    0x0b0e, // Jabra
    0x047f, // Poly / Plantronics
    0x1395, // EPOS / Sennheiser
    0x6993, // Yealink
    0x046d, // Logitech
    0x05a7, // Bose
    0x045e, // Microsoft
    0x413c  // Dell
  ]);

  ses.on("select-hid-device", (event, details, callback) => {
    event.preventDefault();
    const list = Array.isArray(details?.deviceList) ? details.deviceList : [];
    if (list.length === 0) {
      callback("");
      return;
    }
    const preferred =
      list.find((d) => knownHeadsetVendors.has(Number(d.vendorId))) ||
      list[0];
    callback(preferred?.deviceId || "");
  });
}

function setupPowerMonitorBridge() {
  if (!powerMonitor || typeof powerMonitor.on !== "function") return;
  const emitPowerEvent = (type) => {
    try {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
        mainWindow.webContents.send("aida:power-event", { type, at: Date.now() });
      }
    } catch (e) {
      console.warn("[RUNA PowerMonitor] Failed to forward power event:", e?.message || e);
    }
  };
  powerMonitor.on("suspend", () => emitPowerEvent("suspend"));
  powerMonitor.on("resume", () => emitPowerEvent("resume"));
  powerMonitor.on("lock-screen", () => emitPowerEvent("lock-screen"));
  powerMonitor.on("unlock-screen", () => emitPowerEvent("unlock-screen"));
}

function createMainWindow() {
  const cfg = loadAppConfig();
  const bounds = cfg.windowBounds || { width: 1380, height: 860 };

  mainWindow = new BrowserWindow({
    width: Math.max(1024, bounds.width || 1380),
    height: Math.max(680, bounds.height || 860),
    minWidth: 980,
    minHeight: 640,
    title: APP_BRAND.appName,
    icon: getAppIconPath(),
    backgroundColor: "#090d16",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("page-title-updated", (event, title) => {
    if (title && /aida|aİda|RUNA/.test(title)) {
      event.preventDefault();
      mainWindow.setTitle(
        String(title)
          .replace(/AIDA\s+Agent/gi, "Runa")
          .replace(/AIDA\s+Mobile/gi, "Runa")
          .replace(/AIDA\s+PBX/gi, "Runa")
          .replace(/RUNA\s+PBX/gi, "Runa")
          .replace(/AİDA/g, "Runa")
          .replace(/AIDA/g, "Runa")
          .replace(/RUNA/g, "Runa")
          .replace(/Aida/g, "Runa")
      );
    }
  });

  // Save window size on resize
  mainWindow.on("resize", () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized() || mainWindow.isMinimized()) return;
    const [width, height] = mainWindow.getSize();
    saveAppConfig({ windowBounds: { width, height } });
  });

  // Close-to-Tray so incoming SIP calls continue ringing when agent clicks [X]
  mainWindow.on("close", (event) => {
    const currentCfg = loadAppConfig();
    if (!isQuitting && currentCfg.minimizeToTray && currentCfg.session) {
      event.preventDefault();
      mainWindow.hide();
      if (!currentCfg.trayHintShown && Notification.isSupported()) {
        saveAppConfig({ trayHintShown: true });
        try {
          const hint = new Notification({
            title: `${APP_BRAND.appName} Arka Planda Açık`,
            body: "Telefon hattınız aktif kalmaya devam ediyor. Gelen çağrılarda bildirim alacaksınız.",
            icon: getAppIconPath()
          });
          hint.show();
        } catch (e) {}
      }
    }
  });

  // Open external CTI / CRM Screen Pop & web links directly in the user's default system browser (Chrome/Edge/Safari)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (openExternalSafeUrl(url)) {
      return { action: "deny" };
    }
    return { action: "deny" };
  });

  // Flush any cold-start tel:/callto: Click-to-Call dial number once workspace finishes loading
  mainWindow.webContents.on("did-finish-load", () => {
    if (pendingDialNumber) {
      const currentUrl = mainWindow.webContents.getURL() || "";
      if (currentUrl.startsWith("http")) {
        const numToSend = pendingDialNumber;
        pendingDialNumber = null;
        setTimeout(() => {
          dispatchToWorkspace("TRIGGER_CALL", numToSend);
        }, 1200);
      }
    }
  });

  // Graceful offline / server unreachable fallback screen
  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // Ignore aborted loads (-3)
    if (validatedURL && validatedURL.startsWith("http")) {
      mainWindow.loadFile(path.join(__dirname, "offline", "offline.html"));
    }
  });

  if (cfg.rememberMe && cfg.session && cfg.uiOrigin) {
    loadWorkspaceScreen(cfg.uiOrigin);
  } else {
    loadLocalLoginScreen();
  }
}

// ========================= IPC HANDLERS =========================

ipcMain.on("aida:get-boot-state-sync", (event) => {
  const cfg = loadAppConfig();
  const flag = justLoggedInFlag;
  justLoggedInFlag = false;
  event.returnValue = {
    appName: APP_BRAND.appName,
    version: APP_BRAND.version,
    platform: process.platform,
    serverHost: cfg.serverHost || "",
    uiOrigin: cfg.uiOrigin || "",
    apiOrigin: cfg.apiOrigin || "",
    recentHosts: cfg.recentHosts || [],
    rememberMe: Boolean(cfg.rememberMe),
    savedUsername: cfg.savedUsername || "",
    session: cfg.session || null,
    justLoggedIn: flag,
    osNotifications: cfg.osNotifications !== false,
    popWindowOnCall: cfg.popWindowOnCall !== false,
    minimizeToTray: cfg.minimizeToTray !== false,
    startOnBoot: Boolean(cfg.startOnBoot),
    audioPrefs: cfg.audioPrefs || { micLabel: "", speakerLabel: "", ringtoneSpeakerLabel: "" }
  };
});

ipcMain.handle("aida:probe-host", async (_event, rawHost) => {
  try {
    const info = await resolveServerOrigins(rawHost);
    return { ok: true, ...info };
  } catch (err) {
    return { ok: false, error: err.message || "Sunucuya bağlanılamadı." };
  }
});

ipcMain.handle("aida:remove-recent-host", async (_event, hostStr) => {
  const cfg = loadAppConfig();
  const nextRecent = (cfg.recentHosts || []).filter((h) => h !== hostStr);
  saveAppConfig({ recentHosts: nextRecent });
  return { ok: true, recentHosts: nextRecent };
});

ipcMain.handle("aida:login", async (_event, payload = {}) => {
  const { host, username, password, rememberMe = true, startOnBoot } = payload;
  const cleanUsername = String(username || "").trim();
  if (!cleanUsername || !password) {
    return { ok: false, error: "Lütfen kullanıcı adı ve şifrenizi giriniz." };
  }

  let resolved;
  try {
    resolved = await resolveServerOrigins(host);
  } catch (err) {
    return { ok: false, error: err.message };
  }

  try {
    const loginRes = await nodeRequest(`${resolved.apiOrigin}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: cleanUsername,
        password: String(password || ""),
        remember_me: Boolean(rememberMe),
        client_type: "desktop"
      }),
      timeoutMs: 6500
    });

    const loginData = loginRes.json || {};
    if (loginRes.status < 200 || loginRes.status >= 300 || !loginData.user) {
      return { ok: false, error: loginData.detail || "Geçersiz kullanıcı adı, dahili numarası veya şifre." };
    }

    const matchedUser = loginData.user;
    const resolvedUserId = String(matchedUser.id ?? "admin");

    if (loginData.requires_2fa) {
      const normMethod =
        !loginData.two_factor_method || loginData.two_factor_method === "app"
          ? "google_auth"
          : loginData.two_factor_method;
      return {
        ok: true,
        requires2fa: true,
        twoFactorToken: loginData.two_factor_token || "",
        apiOrigin: resolved.apiOrigin,
        uiOrigin: resolved.uiOrigin,
        displayHost: resolved.displayHost,
        userId: String(matchedUser.id || resolvedUserId),
        sessionUserId: resolvedUserId,
        method: normMethod,
        email: matchedUser.email || "",
        phone: matchedUser.gsm_number || matchedUser.follow_me?.mobile_number || "",
        fullName: matchedUser.full_name || matchedUser.username || cleanUsername,
        extension: matchedUser.extension || "",
        tenantId: matchedUser.tenant_id || "tenant-default"
      };
    }

    const cfg = loadAppConfig();
    const recentHosts = [
      resolved.displayHost,
      ...(cfg.recentHosts || []).filter((h) => h !== resolved.displayHost)
    ].slice(0, 8);

    const sessionObj = {
      userId: resolvedUserId,
      username: matchedUser.username || cleanUsername,
      fullName: matchedUser.full_name || matchedUser.username || cleanUsername,
      extension: matchedUser.extension || "",
      tenantId: matchedUser.tenant_id || "tenant-default",
      accessToken: loginData.access_token || ""
    };

    const serverStartOnBoot =
      matchedUser.cti_config?.app_access?.start_on_boot ??
      matchedUser.call_panel_prefs?.desktopPrefs?.startOnBoot;
    const resolvedStartOnBoot =
      typeof startOnBoot === "boolean"
        ? startOnBoot
        : typeof serverStartOnBoot === "boolean"
        ? serverStartOnBoot
        : Boolean(cfg.startOnBoot);
    applyAutoStartSetting(resolvedStartOnBoot, { persist: false });

    justLoggedInFlag = true;
    saveAppConfig({
      serverHost: resolved.displayHost,
      apiOrigin: resolved.apiOrigin,
      uiOrigin: resolved.uiOrigin,
      recentHosts,
      rememberMe: Boolean(rememberMe),
      savedUsername: cleanUsername,
      startOnBoot: resolvedStartOnBoot,
      session: sessionObj
    });

    loadWorkspaceScreen(resolved.uiOrigin);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: "Giriş sırasında bağlantı hatası: " + (err.message || "Bilinmeyen hata") };
  }
});

async function performMagicUrlLogin(rawInputUrl, rememberMe = true) {
  let cleanStr = String(rawInputUrl || "").trim();
  if (!cleanStr) {
    return { ok: false, error: "Lütfen Kolay Giriş Linkini (URL) giriniz." };
  }

  let extractedTargetUrl = cleanStr;
  if (
    cleanStr.startsWith("runa://") ||
    cleanStr.startsWith("runa-agent://") ||
    cleanStr.startsWith("aida-agent://")
  ) {
    try {
      const pDeep = new URL(cleanStr);
      const innerUrl = pDeep.searchParams.get("url");
      if (innerUrl) {
        extractedTargetUrl = innerUrl;
      }
    } catch (e) {}
  }

  let parsedUrl = null;
  let tokenVal = "";
  let hostCandidate = "";

  try {
    parsedUrl = new URL(extractedTargetUrl);
    hostCandidate = `${parsedUrl.protocol}//${parsedUrl.host}`;
    tokenVal =
      parsedUrl.searchParams.get("app_token") ||
      parsedUrl.searchParams.get("token") ||
      "";
  } catch (e) {
    const cfg = loadAppConfig();
    hostCandidate = cfg.apiOrigin || cfg.uiOrigin || cfg.serverHost || "";
    tokenVal = extractedTargetUrl;
  }

  if (!hostCandidate) {
    return { ok: false, error: "Bağlantı içinden sunucu adresi çözümlenemedi. Lütfen tam URL'i yapıştırın." };
  }
  if (!tokenVal) {
    return { ok: false, error: "Bağlantı içinde geçerli bir kolay giriş anahtarı (app_token) bulunamadı." };
  }

  let resolved;
  try {
    resolved = await resolveServerOrigins(hostCandidate);
  } catch (err) {
    return { ok: false, error: err.message };
  }

  try {
    const resVerify = await nodeRequest(`${resolved.apiOrigin}/api/auth/app-magic-login`, {
      method: "POST",
      body: {
        token: tokenVal,
        url: extractedTargetUrl,
        platform: process.platform === "darwin" ? "desktop-macos" : "desktop-windows",
        device_name: `${process.platform === "darwin" ? "macOS" : "Windows"} — ${APP_BRAND.appName} v${APP_BRAND.version}`
      },
      timeoutMs: 6500
    });

    if (!resVerify.ok || resVerify.json?.status !== "success" || !resVerify.json?.user) {
      return {
        ok: false,
        error: resVerify.json?.detail || "Kolay giriş bağlantısı geçersiz veya süresi dolmuş."
      };
    }

    const u = resVerify.json.user;
    const cfg = loadAppConfig();
    const recentHosts = [
      resolved.displayHost,
      ...(cfg.recentHosts || []).filter((h) => h !== resolved.displayHost)
    ].slice(0, 8);

    const sessionObj = {
      userId: String(u.id),
      username: u.username || u.email || u.extension || "user",
      fullName: u.full_name || u.username || "Kullanıcı",
      extension: u.extension || "",
      tenantId: u.tenant_id || "tenant-default"
    };

    const nextStartOnBoot =
      typeof u.start_on_boot === "boolean" ? u.start_on_boot : Boolean(cfg.startOnBoot);
    applyAutoStartSetting(nextStartOnBoot, { persist: false });

    justLoggedInFlag = true;
    saveAppConfig({
      serverHost: resolved.displayHost,
      apiOrigin: resolved.apiOrigin,
      uiOrigin: resolved.uiOrigin,
      recentHosts,
      rememberMe: Boolean(rememberMe),
      savedUsername: sessionObj.username,
      popWindowOnCall: u.pop_window_on_call !== false,
      minimizeToTray: u.minimize_to_tray !== false,
      startOnBoot: nextStartOnBoot,
      session: sessionObj
    });

    loadWorkspaceScreen(resolved.uiOrigin);
    return { ok: true, user: sessionObj };
  } catch (err) {
    return {
      ok: false,
      error: "Kolay giriş bağlantısı doğrulanırken hata oluştu: " + (err.message || "Bilinmeyen hata")
    };
  }
}

ipcMain.handle("aida:login-with-url", async (_event, payload = {}) => {
  return performMagicUrlLogin(payload.url, payload.rememberMe !== false);
});

ipcMain.handle("aida:send-2fa", async (_event, payload = {}) => {
  const { apiOrigin, userId, method } = payload;
  if (!apiOrigin || !userId) return { ok: false, error: "Eksik doğrulama bilgisi." };
  const endpoint = method === "whatsapp" ? "/api/auth/send_2fa_whatsapp" : "/api/auth/send_2fa_email";
  try {
    const res = await nodeRequest(`${apiOrigin}${endpoint}`, {
      method: "POST",
      body: { user_id: String(userId) }
    });
    if (res.ok && res.json?.status === "success") {
      return { ok: true, message: res.json.message || "Doğrulama kodu gönderildi." };
    }
    return { ok: false, error: res.json?.detail || "Doğrulama kodu gönderilemedi." };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("aida:verify-2fa", async (_event, payload = {}) => {
  const {
    apiOrigin,
    uiOrigin,
    displayHost,
    userId,
    sessionUserId,
    code,
    method,
    rememberMe = true,
    username = "",
    fullName = "",
    extension = "",
    tenantId = "tenant-default"
  } = payload;

  try {
    const res = await nodeRequest(`${apiOrigin}/api/auth/verify_2fa`, {
      method: "POST",
      body: {
        user_id: String(userId),
        code: String(code || "").replace(/\D/g, ""),
        method
      }
    });

    if (!res.ok || res.json?.status !== "success") {
      return { ok: false, error: res.json?.detail || "Doğrulama kodu hatalı veya süresi dolmuş." };
    }

    const cfg = loadAppConfig();
    const recentHosts = [displayHost, ...(cfg.recentHosts || []).filter((h) => h !== displayHost)].slice(0, 8);
    const sessionObj = {
      userId: String(sessionUserId || userId),
      username,
      fullName,
      extension,
      tenantId
    };

    justLoggedInFlag = true;
    saveAppConfig({
      serverHost: displayHost,
      apiOrigin,
      uiOrigin,
      recentHosts,
      rememberMe: Boolean(rememberMe),
      savedUsername: username,
      session: sessionObj
    });

    loadWorkspaceScreen(uiOrigin);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("aida:reconnect-workspace", async () => {
  const cfg = loadAppConfig();
  if (cfg.uiOrigin && cfg.session) {
    loadWorkspaceScreen(cfg.uiOrigin);
    return { ok: true };
  }
  loadLocalLoginScreen();
  return { ok: false };
});

ipcMain.handle("aida:disconnect-server", async () => {
  saveAppConfig({ session: null });
  liveTrayState = {
    fullName: "",
    extension: "",
    profileId: "available",
    profileLabel: "Uygun",
    registered: false,
    callStatus: "Idle"
  };
  loadLocalLoginScreen();
  return { ok: true };
});

ipcMain.handle("aida:update-preferences", async (_event, patch = {}) => {
  const allowed = {};
  if (patch.osNotifications !== undefined) allowed.osNotifications = Boolean(patch.osNotifications);
  if (patch.popWindowOnCall !== undefined) allowed.popWindowOnCall = Boolean(patch.popWindowOnCall);
  if (patch.minimizeToTray !== undefined) allowed.minimizeToTray = Boolean(patch.minimizeToTray);
  if (patch.audioPrefs && typeof patch.audioPrefs === "object") {
    const cur = loadAppConfig().audioPrefs || {};
    allowed.audioPrefs = { ...cur, ...patch.audioPrefs };
  }
  if (patch.startOnBoot !== undefined) {
    allowed.startOnBoot = Boolean(patch.startOnBoot);
    applyAutoStartSetting(allowed.startOnBoot, { persist: false });
  }
  if (patch.uiLanguage === "tr" || patch.uiLanguage === "en") {
    allowed.uiLanguage = patch.uiLanguage;
  }
  const updated = saveAppConfig(allowed);
  rebuildTrayMenu();
  dispatchToWorkspace("DESKTOP_PREFS_SYNC", updated);
  return updated;
});

ipcMain.on("aida:focus-window", (_event, opts = {}) => {
  restoreAndFocusMainWindow({ urgent: Boolean(opts?.urgent) });
});

ipcMain.on("aida:notify", (_event, payload = {}) => {
  const { id, title, body, urgent, popWindow, focusOnClick, actionEvent, actionDetail } = payload;
  if (popWindow) {
    restoreAndFocusMainWindow({ urgent: Boolean(urgent) });
  } else if (urgent) {
    if (process.platform === "darwin" && app.dock) {
      app.dock.bounce("informational");
    } else if (process.platform === "win32" && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.flashFrame(true);
    }
  }

  if (!Notification.isSupported() || !title) return;

  try {
    const cleanTitle = String(title)
      .replace(/AIDA\s+Agent/gi, "Runa")
      .replace(/AIDA\s+Mobile/gi, "Runa")
      .replace(/AIDA\s+PBX/gi, "Runa")
      .replace(/RUNA\s+PBX/gi, "Runa")
      .replace(/AİDA/g, "Runa")
      .replace(/AIDA/g, "Runa")
      .replace(/RUNA/g, "Runa")
      .replace(/Aida/g, "Runa");
    const cleanBody = String(body || "")
      .replace(/AIDA\s+Agent/gi, "Runa")
      .replace(/AIDA\s+Mobile/gi, "Runa")
      .replace(/AIDA\s+PBX/gi, "Runa")
      .replace(/RUNA\s+PBX/gi, "Runa")
      .replace(/AİDA/g, "Runa")
      .replace(/AIDA/g, "Runa")
      .replace(/RUNA/g, "Runa")
      .replace(/Aida/g, "Runa");
    const notif = new Notification({
      title: cleanTitle,
      body: cleanBody,
      urgency: urgent ? "critical" : "normal",
      timeoutType: urgent ? "never" : "default",
      icon: getAppIconPath(),
      silent: urgent ? true : false // Ringtone is already played on the selected ringtone speaker!
    });

    notif.on("click", () => {
      if (focusOnClick !== false) {
        restoreAndFocusMainWindow({ urgent: false });
      }
      if (actionEvent) {
        dispatchToWorkspace(actionEvent, actionDetail || null);
      }
    });

    notif.on("close", () => {
      if (id) activeNotifications.delete(id);
    });

    if (id) {
      const prev = activeNotifications.get(id);
      if (prev) {
        try {
          prev.close();
        } catch (e) {}
      }
      activeNotifications.set(id, notif);
    }

    notif.show();
  } catch (err) {
    console.warn("[RUNA Notify] Native notification error:", err.message);
  }
});

ipcMain.on("aida:close-notification", (_event, notifId) => {
  if (!notifId) return;
  const existing = activeNotifications.get(notifId);
  if (existing) {
    try {
      existing.close();
    } catch (e) {}
    activeNotifications.delete(notifId);
  }
});

ipcMain.handle("aida:open-external-url", (_event, rawUrl) => {
  return { ok: openExternalSafeUrl(rawUrl) };
});

ipcMain.on("aida:consume-pending-dial", (event) => {
  const num = pendingDialNumber;
  pendingDialNumber = null;
  event.returnValue = num || null;
});

ipcMain.on("aida:update-tray-state", (_event, nextState = {}) => {
  const prevSig = `${liveTrayState.fullName}|${liveTrayState.extension}|${liveTrayState.profileId}|${liveTrayState.profileLabel}|${Boolean(liveTrayState.registered)}|${liveTrayState.callStatus}`;
  liveTrayState = {
    ...liveTrayState,
    ...nextState
  };
  const nextSig = `${liveTrayState.fullName}|${liveTrayState.extension}|${liveTrayState.profileId}|${liveTrayState.profileLabel}|${Boolean(liveTrayState.registered)}|${liveTrayState.callStatus}`;
  if (prevSig !== nextSig) {
    rebuildTrayMenu();
  }
});

// ========================= APP LIFECYCLE =========================

app.whenReady().then(async () => {
  powerSaveId = powerSaveBlocker.start("prevent-app-suspension");
  setupPermissionsAndCertificates();

  // Synchronize OS auto-start registration (Windows Registry & macOS Login Item + LaunchAgent) on launch
  try {
    const bootCfg = loadAppConfig();
    applyAutoStartSetting(Boolean(bootCfg.startOnBoot), { persist: false });
  } catch (e) {}

  // Request OS microphone permission cleanly on macOS startup
  if (process.platform === "darwin" && systemPreferences && typeof systemPreferences.askForMediaAccess === "function") {
    try {
      const status = systemPreferences.getMediaAccessStatus("microphone");
      if (status !== "granted") {
        await systemPreferences.askForMediaAccess("microphone");
      }
    } catch (e) {}
  }

  setupSystemTray();
  createMainWindow();
  setupPowerMonitorBridge();

  const initialDeepUrl = pendingDeepLinkUrl || extractProtocolArg(process.argv);
  if (initialDeepUrl) {
    pendingDeepLinkUrl = null;
    setTimeout(() => {
      handleIncomingProtocolUrl(initialDeepUrl);
    }, 600);
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      restoreAndFocusMainWindow();
    }
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
    powerSaveBlocker.stop(powerSaveId);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
