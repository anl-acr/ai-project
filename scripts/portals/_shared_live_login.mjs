/**
 * Paylaşımlı Canlı Oturum Yardımcısı (Tek Login — Sıfır Rate-Limit Riski)
 * =======================================================================
 * NORNIA_SHARED_PROFILE ortam değişkeni ile tüm doküman çekim betikleri aynı
 * Chrome profilini paylaşır. İlk betik oturum açar; sonraki tüm betikler
 * mevcut oturumu tespit edip /login isteği atmadan doğrudan çekime geçer.
 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function getSharedProfileDir(fallbackPrefix) {
  if (process.env.NORNIA_SHARED_PROFILE) {
    return { dir: process.env.NORNIA_SHARED_PROFILE, shared: true };
  }
  return { dir: `/tmp/${fallbackPrefix}-${Date.now()}`, shared: false };
}

export async function ensureLiveLogin(cdp, baseUrl, email, pass) {
  const cleanBase = String(baseUrl || "https://app.nornia.com.tr").replace(/\/+$/, "");

  // 1) Check if shared Chrome profile already holds an active authenticated session
  await cdp.send("Page.navigate", { url: `${cleanBase}/?tab=pano` });
  for (let i = 0; i < 12; i++) {
    await sleep(350);
    const state = await cdp.eval(`(() => {
      const hasSess = Boolean(localStorage.getItem('current_user_id') || sessionStorage.getItem('current_user_id'));
      const hasAside = Boolean(document.querySelector('aside'));
      const onLogin = location.pathname.includes('/login');
      return { hasSess, hasAside, onLogin };
    })()`);
    if (state?.hasSess && state?.hasAside && !state?.onLogin) {
      await cdp.eval(`(() => {
        document.documentElement.classList.remove("dark");
        try { localStorage.setItem("theme", "light"); localStorage.setItem("aida_theme_mode", "light"); } catch (_) {}
      })()`);
      console.log("[SESSION] Mevcut canlı oturum yeniden kullanılıyor (tekrar login atlandı).");
      return true;
    }
    if (state?.onLogin) break;
  }

  // 2) Perform single hydrated login
  console.log(`[LOGIN] ${cleanBase}/login üzerinden ${email} ile oturum açılıyor...`);
  await cdp.send("Page.navigate", { url: `${cleanBase}/login` });
  for (let i = 0; i < 35; i++) {
    const ready = await cdp.eval(`(() => {
      const p = document.querySelector('input[type="password"]');
      const b = document.querySelector('button[type="submit"]');
      return Boolean(p && b && Object.keys(b).some((k) => k.startsWith('__reactProps$') || k.startsWith('__reactFiber$')));
    })()`);
    if (ready) break;
    await sleep(300);
  }
  await sleep(600);

  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      if (!el) return;
      const proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      proto.call(el, val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    setVal(document.querySelector('input[type="text"], input[type="email"], input[name="username"]'), ${JSON.stringify(email)});
    setVal(document.querySelector('input[type="password"]'), ${JSON.stringify(pass)});
    document.querySelector('button[type="submit"]')?.click();
  })()`);

  for (let i = 0; i < 30; i++) {
    await sleep(450);
    const ok = await cdp.eval(`Boolean((localStorage.getItem('current_user_id') || sessionStorage.getItem('current_user_id')) && !location.pathname.includes('/login'))`);
    if (ok) {
      await sleep(1500);
      await cdp.eval(`(() => {
        document.documentElement.classList.remove("dark");
        try { localStorage.setItem("theme", "light"); localStorage.setItem("aida_theme_mode", "light"); } catch (_) {}
      })()`);
      console.log("[LOGIN] Canlı oturum başarıyla açıldı.");
      return true;
    }
  }

  const diag = await cdp.eval(`({ url: location.href, text: (document.body?.innerText || '').slice(0, 260) })`);
  throw new Error("Canlı oturum açılamadı: " + JSON.stringify(diag));
}
