// Nornia Click-to-Dial — Content Script
// Detects Turkish & international phone numbers cleanly using batched rAF updates.

(() => {
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION",
    "CODE", "PRE", "SVG", "CANVAS", "IFRAME", "AUDIO", "VIDEO", "BUTTON"
  ]);

  // Matches Turkish (+90/05xx/0850/02xx/03xx/04xx/444 x xxx) and international E.164-like numbers
  const PHONE_REGEX = /(?<![\dA-Za-z._-])((?:\+90|0090|0)?[\s.-]?(?:\(?[23458]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2})|444[\s.-]?\d[\s.-]?\d{3}|\+[1-9]\d{0,2}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4})(?![\dA-Za-z])/g;

  const PHONE_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';

  let isScanning = false;

  function showToast(text, ok = true) {
    const existing = document.querySelector(".nornia-c2d-toast");
    if (existing) existing.remove();

    const el = document.createElement("div");
    el.className = `nornia-c2d-toast ${ok ? "" : "nornia-c2d-toast-err"}`;
    const dot = document.createElement("span");
    dot.className = "nornia-c2d-dot";
    const span = document.createElement("span");
    span.textContent = text;
    el.append(dot, span);
    document.documentElement.appendChild(el);

    requestAnimationFrame(() => {
      el.classList.add("nornia-c2d-toast-show");
    });

    setTimeout(() => {
      el.classList.remove("nornia-c2d-toast-show");
      setTimeout(() => el.remove(), 220);
    }, 3600);
  }

  function isLikelyPhone(candidate) {
    const digits = candidate.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return false;
    // Reject obvious dates like 2026-12-24 or 12.10.2026
    if (/^\d{4}[-./]\d{2}[-./]\d{2}$/.test(candidate.trim())) return false;
    if (/^\d{2}[-./]\d{2}[-./]\d{4}$/.test(candidate.trim())) return false;
    // 444 X XXX (7 digits)
    if (digits.length === 7) return digits.startsWith("444");
    // 10-digit Turkish number without leading 0
    if (digits.length === 10) return /^[23458]/.test(digits);
    // 11-digit Turkish number with leading 0
    if (digits.length === 11) return /^0[23458]/.test(digits);
    // +90 or international
    return candidate.trim().startsWith("+") || digits.startsWith("90") || digits.startsWith("0090");
  }

  function createCallButton(numberText) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "nornia-c2d-btn";
    btn.dataset.norniaC2d = "1";
    btn.title = `Nornia ile Ara: ${numberText}`;
    btn.innerHTML = PHONE_ICON_SVG;
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      try {
        const res = await chrome.runtime.sendMessage({
          type: "NORNIA_DIAL",
          number: numberText
        });
        if (res && !res.ok && res.error) {
          showToast(res.error, false);
        }
      } catch (err) {
        showToast("Eklenti bağlantısı kesildi. Sayfayı yenileyin.", false);
      }
    });
    return btn;
  }

  function shouldSkipNode(node) {
    let parent = node.parentElement;
    while (parent) {
      if (SKIP_TAGS.has(parent.tagName)) return true;
      if (parent.isContentEditable) return true;
      if (parent.dataset && parent.dataset.norniaC2dProcessed === "1") return true;
      if (parent.classList && parent.classList.contains("nornia-c2d-btn")) return true;
      parent = parent.parentElement;
    }
    return false;
  }

  function processTextNode(textNode) {
    const text = textNode.nodeValue;
    if (!text || text.length < 7 || text.length > 2000) return;
    if (!/\d{3}/.test(text)) return;

    PHONE_REGEX.lastIndex = 0;
    const matches = [];
    let m;
    while ((m = PHONE_REGEX.exec(text)) !== null) {
      if (isLikelyPhone(m[0])) {
        matches.push({ index: m.index, text: m[0] });
      }
    }
    if (matches.length === 0) return;

    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (const item of matches) {
      if (item.index > cursor) {
        frag.appendChild(document.createTextNode(text.slice(cursor, item.index)));
      }
      const wrapper = document.createElement("span");
      wrapper.dataset.norniaC2dProcessed = "1";
      wrapper.appendChild(document.createTextNode(item.text));
      wrapper.appendChild(createCallButton(item.text));
      frag.appendChild(wrapper);
      cursor = item.index + item.text.length;
    }
    if (cursor < text.length) {
      frag.appendChild(document.createTextNode(text.slice(cursor)));
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }

  async function scanRoot(root) {
    if (isScanning || !root) return;
    isScanning = true;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || node.nodeValue.trim().length < 7) return NodeFilter.FILTER_REJECT;
          if (shouldSkipNode(node)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const candidates = [];
      let current;
      while ((current = walker.nextNode())) {
        candidates.push(current);
        if (candidates.length >= 600) break;
      }

      const BATCH = 20;
      for (let i = 0; i < candidates.length; i += BATCH) {
        const slice = candidates.slice(i, i + BATCH);
        await new Promise((resolve) =>
          requestAnimationFrame(() => {
            for (const node of slice) {
              if (node.isConnected) processTextNode(node);
            }
            resolve();
          })
        );
        if (globalThis.scheduler?.yield) {
          await globalThis.scheduler.yield();
        }
      }
    } finally {
      isScanning = false;
    }
  }

  async function enhanceTelLinks() {
    const links = Array.from(document.querySelectorAll('a[href^="tel:"]:not([data-nornia-tel="1"])'));
    if (!links.length) return;
    await new Promise((resolve) =>
      requestAnimationFrame(() => {
        for (const a of links) {
          a.dataset.norniaTel = "1";
          const rawNum = decodeURIComponent((a.getAttribute("href") || "").replace(/^tel:/i, ""));
          if (!rawNum) continue;
          a.addEventListener("click", async (ev) => {
            ev.preventDefault();
            await chrome.runtime.sendMessage({ type: "NORNIA_DIAL", number: rawNum });
          });
        }
        resolve();
      })
    );
  }

  async function init() {
    const resp = await chrome.runtime.sendMessage({ type: "NORNIA_GET_SETTINGS" }).catch(() => null);
    const settings = resp?.settings;
    if (!settings || !settings.autoHighlight) return;

    const host = window.location.hostname.toLowerCase();
    // Never inject buttons on Nornia PBX itself
    try {
      const srvHost = new URL(settings.serverUrl).hostname.toLowerCase();
      if (host === srvHost) return;
    } catch (_) {}

    const excluded = Array.isArray(settings.excludedDomains) ? settings.excludedDomains : [];
    if (excluded.some((d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`))) {
      return;
    }

    await enhanceTelLinks();
    await scanRoot(document.body);

    // Watch dynamic SPA updates (HubSpot, Salesforce, Zoho, Logo, Paraşüt, Gmail)
    let debounceTimer = null;
    const observer = new MutationObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        enhanceTelLinks();
        scanRoot(document.body);
      }, 900);
    });
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "NORNIA_TOAST" && message.text) {
      showToast(message.text, message.ok !== false);
    }
  });

  init();
})();
