// Nornia Click-to-Dial — Manifest V3 Service Worker
// Ephemeral: all state lives in chrome.storage (sync + local).

const DEFAULT_SETTINGS = {
  serverUrl: "https://app.nornia.com.tr",
  mode: "api", // "api" | "webphone"
  extension: "",
  apiKey: "",
  autoHighlight: true,
  defaultCountryPrefix: "",
  excludedDomains: []
};

const CONTEXT_MENU_ID = "nornia-click-to-dial";
const MAX_HISTORY = 12;

function normalizeServerUrl(raw) {
  let url = String(raw || "").trim().replace(/\/+$/, "");
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  return url;
}

function sanitizePhoneNumber(raw, defaultCountryPrefix = "") {
  const str = String(raw || "").trim();
  const hasPlus = str.startsWith("+");
  const digits = str.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  if (defaultCountryPrefix && digits.length === 10 && !digits.startsWith("0")) {
    return `${defaultCountryPrefix}${digits}`;
  }
  return digits;
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function pushHistory(entry) {
  const { callHistory = [] } = await chrome.storage.local.get({ callHistory: [] });
  const next = [entry, ...callHistory.filter((h) => h.number !== entry.number)].slice(0, MAX_HISTORY);
  await chrome.storage.local.set({ callHistory: next });
}

async function showNotification(title, message) {
  try {
    await chrome.notifications.create(`nornia-${Date.now()}`, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
      title,
      message
    });
  } catch (err) {
    console.warn("[Nornia C2D] Notification error:", err);
  }
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    chrome.alarms.create("nornia-clear-badge", { delayInMinutes: 0.08 });
  } catch (_) {
    // ignore
  }
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "nornia-clear-badge") {
    try {
      await chrome.action.setBadgeText({ text: "" });
    } catch (_) {}
  }
});

async function setupContextMenus() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Nornia ile Ara: "%s"',
      contexts: ["selection"]
    });
    chrome.contextMenus.create({
      id: `${CONTEXT_MENU_ID}-tel`,
      title: "Nornia ile Ara",
      contexts: ["link"],
      targetUrlPatterns: ["tel:*"]
    });
  } catch (err) {
    console.warn("[Nornia C2D] Context menu setup error:", err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await setupContextMenus();
});

chrome.runtime.onStartup.addListener(async () => {
  await setupContextMenus();
});

async function openOrFocusWebphone(serverUrl, phoneNumber) {
  const targetUrl = `${serverUrl}/?tab=cagri-merkezi&dial=${encodeURIComponent(phoneNumber)}`;
  const serverOrigin = new URL(serverUrl).origin;
  const allTabs = await chrome.tabs.query({});
  const existing = allTabs.find((t) => typeof t.url === "string" && t.url.startsWith(serverOrigin));

  if (existing && existing.id != null) {
    await chrome.tabs.update(existing.id, { active: true, url: targetUrl });
    if (existing.windowId != null) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return { ok: true, mode: "webphone", message: `Web Telefon sekmesine aktarıldı: ${phoneNumber}` };
  }

  await chrome.tabs.create({ url: targetUrl, active: true });
  return { ok: true, mode: "webphone", message: `Nornia Web Telefon açıldı: ${phoneNumber}` };
}

async function originateViaApi(settings, phoneNumber) {
  const serverUrl = normalizeServerUrl(settings.serverUrl);
  if (!serverUrl) {
    return { ok: false, error: "Sunucu adresi yapılandırılmamış. Eklenti ayarlarını kontrol edin." };
  }
  if (!settings.extension) {
    return { ok: false, error: "Dahili numara tanımlı değil. Eklenti ayarlarından dahilinizi girin." };
  }
  if (!settings.apiKey) {
    return { ok: false, error: "API anahtarı eksik. Ayarlardan Nornia API anahtarınızı girin veya Web Telefon modunu seçin." };
  }

  const endpoint = `${serverUrl}/api/v1/calls/originate`;
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": settings.apiKey.trim()
      },
      body: JSON.stringify({
        extension: String(settings.extension).trim(),
        destination: phoneNumber
      })
    });
  } catch (err) {
    return {
      ok: false,
      error: `Sunucuya ulaşılamadı (${serverUrl}). Adresi veya izinleri kontrol edin.`
    };
  }

  let data = {};
  try {
    data = await response.json();
  } catch (_) {}

  if (!response.ok) {
    const detail = data?.detail || data?.message || `HTTP ${response.status}`;
    return { ok: false, error: `Arama başlatılamadı: ${detail}` };
  }

  return {
    ok: true,
    mode: "api",
    message: `Dahili ${settings.extension} çaldırılıyor → ${phoneNumber}`
  };
}

async function initiateCall(rawNumber, sourceTabId = null) {
  const settings = await getSettings();
  const serverUrl = normalizeServerUrl(settings.serverUrl);
  const phoneNumber = sanitizePhoneNumber(rawNumber, settings.defaultCountryPrefix);

  if (!phoneNumber || phoneNumber.replace(/\D/g, "").length < 3) {
    const errRes = { ok: false, error: "Geçerli bir telefon numarası bulunamadı." };
    await showNotification("Nornia Click-to-Dial", errRes.error);
    return errRes;
  }

  let result;
  if (settings.mode === "webphone" || (!settings.apiKey && serverUrl)) {
    if (!serverUrl) {
      result = { ok: false, error: "Önce eklenti ayarlarından Nornia sunucu adresini kaydedin." };
    } else {
      result = await openOrFocusWebphone(serverUrl, phoneNumber);
    }
  } else {
    result = await originateViaApi(settings, phoneNumber);
  }

  await pushHistory({
    number: phoneNumber,
    ts: Date.now(),
    ok: Boolean(result.ok),
    mode: result.mode || settings.mode
  });

  if (result.ok) {
    await flashBadge("OK", "#10b981");
    await showNotification("Nornia Çağrı Başlatıldı", result.message);
  } else {
    await flashBadge("!", "#ef4444");
    await showNotification("Nornia Arama Hatası", result.error);
  }

  if (sourceTabId != null) {
    try {
      await chrome.tabs.sendMessage(sourceTabId, {
        type: "NORNIA_TOAST",
        ok: result.ok,
        text: result.ok ? result.message : result.error
      });
    } catch (_) {
      // Tab may not have content script (e.g. chrome://)
    }
  }

  return result;
}

async function testConnection(settings) {
  const serverUrl = normalizeServerUrl(settings.serverUrl);
  if (!serverUrl) return { ok: false, error: "Sunucu adresi boş olamaz." };

  const start = Date.now();
  try {
    const readyResp = await fetch(`${serverUrl}/api/system/ready`, { method: "GET" });
    const latency = Date.now() - start;
    if (!readyResp.ok && readyResp.status !== 404) {
      return { ok: false, error: `Sunucu yanıt kodu: HTTP ${readyResp.status}` };
    }

    if (settings.mode === "api" && settings.apiKey) {
      const apiResp = await fetch(`${serverUrl}/api/v1/calls/active`, {
        method: "GET",
        headers: { "X-API-Key": settings.apiKey.trim() }
      });
      if (apiResp.status === 401 || apiResp.status === 403) {
        return { ok: false, error: "Sunucu erişilebilir ancak API Anahtarı geçersiz veya calls:read yetkisi yok." };
      }
      return { ok: true, message: `Bağlantı ve API Anahtarı doğrulandı (${latency} ms).` };
    }

    return { ok: true, message: `Nornia sunucusu erişilebilir (${latency} ms).` };
  } catch (err) {
    return { ok: false, error: `Sunucuya bağlanılamadı: ${err?.message || "Ağ hatası"}` };
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_ID && info.selectionText) {
    await initiateCall(info.selectionText, tab?.id ?? null);
  } else if (info.menuItemId === `${CONTEXT_MENU_ID}-tel` && info.linkUrl) {
    const num = decodeURIComponent(info.linkUrl.replace(/^tel:/i, ""));
    await initiateCall(num, tab?.id ?? null);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "NORNIA_DIAL") {
    (async () => {
      const res = await initiateCall(message.number, sender?.tab?.id ?? null);
      sendResponse(res);
    })();
    return true;
  }

  if (message.type === "NORNIA_TEST_CONNECTION") {
    (async () => {
      const res = await testConnection(message.settings || (await getSettings()));
      sendResponse(res);
    })();
    return true;
  }

  if (message.type === "NORNIA_GET_SETTINGS") {
    (async () => {
      const settings = await getSettings();
      sendResponse({ ok: true, settings });
    })();
    return true;
  }

  return false;
});
