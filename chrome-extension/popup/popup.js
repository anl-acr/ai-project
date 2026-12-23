// Nornia Click-to-Dial — Popup Controller (MV3 strict CSP, async/await)

const DEFAULT_SETTINGS = {
  serverUrl: "https://app.nornia.com.tr",
  mode: "api",
  extension: "",
  apiKey: "",
  autoHighlight: true,
  defaultCountryPrefix: "",
  excludedDomains: []
};

const statusBanner = document.getElementById("statusBanner");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
const panels = {
  dial: document.getElementById("tab-dial"),
  settings: document.getElementById("tab-settings")
};

const dialForm = document.getElementById("dialForm");
const phoneInput = document.getElementById("phoneInput");
const autoHighlightToggle = document.getElementById("autoHighlightToggle");
const currentSiteLabel = document.getElementById("currentSiteLabel");
const toggleSiteExcludeBtn = document.getElementById("toggleSiteExcludeBtn");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const modeSummary = document.getElementById("modeSummary");
const openPortalBtn = document.getElementById("openPortalBtn");

const settingsForm = document.getElementById("settingsForm");
const serverUrlInput = document.getElementById("serverUrlInput");
const modeSelect = document.getElementById("modeSelect");
const apiFieldsGroup = document.getElementById("apiFieldsGroup");
const extensionInput = document.getElementById("extensionInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const prefixInput = document.getElementById("prefixInput");
const testConnBtn = document.getElementById("testConnBtn");

let currentHost = "";

function showBanner(msg, ok = true) {
  statusBanner.textContent = msg;
  statusBanner.className = `banner ${ok ? "ok" : "err"}`;
}

function hideBanner() {
  statusBanner.className = "banner hidden";
}

function switchTab(name) {
  hideBanner();
  for (const btn of tabButtons) {
    btn.classList.toggle("active", btn.dataset.tab === name);
  }
  for (const [k, el] of Object.entries(panels)) {
    el.classList.toggle("active", k === name);
  }
}

function updateApiFieldsVisibility() {
  apiFieldsGroup.classList.toggle("hidden", modeSelect.value !== "api");
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  } catch (_) {
    return "";
  }
}

async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...stored };
}

async function renderHistory() {
  const { callHistory = [] } = await chrome.storage.local.get({ callHistory: [] });
  historyList.textContent = "";

  if (!callHistory.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "Henüz arama yapılmadı. Bir numara yazın veya web sayfasındaki bir numaraya tıklayın.";
    historyList.appendChild(empty);
    return;
  }

  for (const item of callHistory) {
    const row = document.createElement("div");
    row.className = "history-item";

    const left = document.createElement("div");
    const numEl = document.createElement("div");
    numEl.className = "history-num";
    numEl.textContent = item.number;
    const metaEl = document.createElement("div");
    metaEl.className = "history-meta";
    metaEl.textContent = `${formatTime(item.ts)} • ${item.mode === "api" ? "Santral" : "Web Telefon"}`;
    left.append(numEl, metaEl);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-ghost-sm";
    btn.textContent = "Tekrar Ara";
    btn.addEventListener("click", async () => {
      const res = await chrome.runtime.sendMessage({ type: "NORNIA_DIAL", number: item.number });
      showBanner(res?.ok ? res.message : res?.error || "Arama başlatılamadı.", Boolean(res?.ok));
      await renderHistory();
    });

    row.append(left, btn);
    historyList.appendChild(row);
  }
}

async function refreshSiteExclusionUI(settings) {
  if (!currentHost) {
    currentSiteLabel.textContent = "Aktif site: -";
    toggleSiteExcludeBtn.disabled = true;
    return;
  }
  const excluded = Array.isArray(settings.excludedDomains) ? settings.excludedDomains : [];
  const isExcluded = excluded.includes(currentHost);
  currentSiteLabel.textContent = `Site: ${currentHost}`;
  toggleSiteExcludeBtn.textContent = isExcluded ? "Bu sitede aç" : "Bu sitede kapat";
  toggleSiteExcludeBtn.disabled = false;
}

async function hydrateUI() {
  const settings = await getSettings();
  serverUrlInput.value = settings.serverUrl || DEFAULT_SETTINGS.serverUrl;
  modeSelect.value = settings.mode || "api";
  extensionInput.value = settings.extension || "";
  apiKeyInput.value = settings.apiKey || "";
  prefixInput.value = settings.defaultCountryPrefix || "";
  autoHighlightToggle.checked = Boolean(settings.autoHighlight);
  updateApiFieldsVisibility();

  const modeLabel =
    settings.mode === "api"
      ? `Santral (${settings.extension || "dahili yok"})`
      : "Web Telefon";
  modeSummary.textContent = `Mod: ${modeLabel}`;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:\/\//i.test(tab.url)) {
      currentHost = new URL(tab.url).hostname.toLowerCase();
    }
  } catch (_) {}

  await refreshSiteExclusionUI(settings);
  await renderHistory();
}

for (const btn of tabButtons) {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
}

modeSelect.addEventListener("change", updateApiFieldsVisibility);

dialForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const num = phoneInput.value.trim();
  if (!num) {
    showBanner("Lütfen aranacak numarayı girin.", false);
    return;
  }
  const res = await chrome.runtime.sendMessage({ type: "NORNIA_DIAL", number: num });
  showBanner(res?.ok ? res.message : res?.error || "Arama başlatılamadı.", Boolean(res?.ok));
  if (res?.ok) {
    phoneInput.value = "";
  }
  await renderHistory();
});

autoHighlightToggle.addEventListener("change", async () => {
  await chrome.storage.sync.set({ autoHighlight: autoHighlightToggle.checked });
  showBanner(
    autoHighlightToggle.checked
      ? "Sayfa numara algılama açıldı (mevcut sekmeyi yenileyin)."
      : "Sayfa numara algılama kapatıldı.",
    true
  );
});

toggleSiteExcludeBtn.addEventListener("click", async () => {
  if (!currentHost) return;
  const settings = await getSettings();
  const list = new Set(Array.isArray(settings.excludedDomains) ? settings.excludedDomains : []);
  if (list.has(currentHost)) {
    list.delete(currentHost);
    showBanner(`${currentHost} tekrar etkinleştirildi (sayfayı yenileyin).`, true);
  } else {
    list.add(currentHost);
    showBanner(`${currentHost} istisna listesine eklendi.`, true);
  }
  const updated = Array.from(list);
  await chrome.storage.sync.set({ excludedDomains: updated });
  await refreshSiteExclusionUI({ ...settings, excludedDomains: updated });
});

clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ callHistory: [] });
  await renderHistory();
});

openPortalBtn.addEventListener("click", async () => {
  const settings = await getSettings();
  const url = (settings.serverUrl || DEFAULT_SETTINGS.serverUrl).replace(/\/+$/, "");
  await chrome.tabs.create({ url: `${url}/?tab=cagri-merkezi` });
});

async function ensureOriginPermission(serverUrl) {
  try {
    const origin = new URL(serverUrl).origin;
    const pattern = `${origin}/*`;
    const already = await chrome.permissions.contains({ origins: [pattern] });
    if (already) return true;
    return await chrome.permissions.request({ origins: [pattern] });
  } catch (_) {
    return false;
  }
}

settingsForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  let serverUrl = serverUrlInput.value.trim().replace(/\/+$/, "");
  if (serverUrl && !/^https?:\/\//i.test(serverUrl)) {
    serverUrl = `https://${serverUrl}`;
  }
  if (!serverUrl) {
    showBanner("Geçerli bir Nornia sunucu adresi girin.", false);
    return;
  }

  // Request optional host permission during user gesture if custom on-premise domain
  await ensureOriginPermission(serverUrl);

  const next = {
    serverUrl,
    mode: modeSelect.value,
    extension: extensionInput.value.trim(),
    apiKey: apiKeyInput.value.trim(),
    defaultCountryPrefix: prefixInput.value.trim()
  };
  await chrome.storage.sync.set(next);
  await hydrateUI();
  showBanner("Ayarlar kaydedildi.", true);
});

testConnBtn.addEventListener("click", async () => {
  let serverUrl = serverUrlInput.value.trim().replace(/\/+$/, "");
  if (serverUrl && !/^https?:\/\//i.test(serverUrl)) {
    serverUrl = `https://${serverUrl}`;
  }
  await ensureOriginPermission(serverUrl);

  showBanner("Bağlantı test ediliyor...", true);
  const res = await chrome.runtime.sendMessage({
    type: "NORNIA_TEST_CONNECTION",
    settings: {
      serverUrl,
      mode: modeSelect.value,
      extension: extensionInput.value.trim(),
      apiKey: apiKeyInput.value.trim()
    }
  });
  showBanner(res?.ok ? res.message : res?.error || "Bağlantı başarısız.", Boolean(res?.ok));
});

hydrateUI();
