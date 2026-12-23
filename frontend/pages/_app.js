import '../styles/globals.css'
import { useEffect } from 'react'
import Head from 'next/head'
import { getSafeThemeColor, applyDocumentUiTemplate, readDocumentUiTemplate } from '../utils/theme'
import { ErrorBoundary } from '../components/ErrorBoundary'
import SystemInfoHintManager from '../components/common/SystemInfoHintManager'
import { installGlobalFrontendErrorListeners } from '../utils/errorReporter'

// Install global fetch interceptor synchronously at module load so mount-time child useEffect fetches
// ALWAYS carry Authorization, X-Tenant-ID, X-User-ID, X-Client-IP, and credentials: 'include'
let _cachedClientIpGlobal = '';
if (typeof window !== 'undefined' && !window.__NORNIA_FETCH_PATCHED__) {
  window.__NORNIA_FETCH_PATCHED__ = true;
  _cachedClientIpGlobal = localStorage.getItem('client_public_ip') || '';
  const originalFetch = window.fetch.bind(window);
  window.__NORNIA_RAW_FETCH__ = originalFetch;

  window.fetch = async (...args) => {
    let [resource, config] = args;
    const urlStr = typeof resource === 'string' ? resource : (resource?.url || '');
    const isApiCall =
      Boolean(urlStr) &&
      !urlStr.includes('ipify.org') &&
      (urlStr.includes('/api/') || urlStr.includes('/settings/'));

    if (isApiCall) {
      config = config ? { ...config } : {};
      if (!config.credentials) {
        config.credentials = 'include';
      }
      const userId = sessionStorage.getItem('current_user_id') || localStorage.getItem('current_user_id') || 'System';
      const activeTenantId = localStorage.getItem('active_tenant_id') || 'tenant-default';
      const clientIp = _cachedClientIpGlobal || localStorage.getItem('client_public_ip') || '';
      const authToken = sessionStorage.getItem('nornia_auth_token') || localStorage.getItem('nornia_auth_token') || '';
      const headers = new Headers(config.headers || {});
      if (authToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      if (!headers.has('X-User-ID') || headers.get('X-User-ID') === 'System') {
        headers.set('X-User-ID', String(userId));
      }
      if (!headers.has('X-Tenant-ID')) {
        headers.set('X-Tenant-ID', activeTenantId);
      }
      if (clientIp && !headers.has('X-Client-IP')) {
        headers.set('X-Client-IP', clientIp);
      }
      config.headers = headers;
      args = [resource, config];
    }

    const response = await originalFetch(...args);

    if (
      isApiCall &&
      response.ok &&
      urlStr.includes('/api/settings/') &&
      !urlStr.includes('/api/settings/apply')
    ) {
      const method = String(config?.method || (typeof resource === 'object' && resource?.method) || 'GET').toUpperCase();
      if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
        window.dispatchEvent(new CustomEvent('AIDA_SETTINGS_MUTATED'));
      }
    }

    return response;
  };
}

function MyApp({ Component, pageProps }) {
  useEffect(() => {
    const savedColor = localStorage.getItem('theme_primary_color');
    if (savedColor) {
      document.documentElement.style.setProperty('--color-primary', getSafeThemeColor(savedColor));
    }
    applyDocumentUiTemplate(readDocumentUiTemplate());

    const rawFetch = window.__NORNIA_RAW_FETCH__ || window.fetch;
    const uninstallErrorListeners = installGlobalFrontendErrorListeners();

    const refreshPublicIp = async () => {
      const endpoints = [
        'https://api.ipify.org?format=json',
        'https://api64.ipify.org?format=json'
      ];
      for (const url of endpoints) {
        try {
          const res = await rawFetch(url, { cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            if (data && data.ip && data.ip !== '127.0.0.1') {
              _cachedClientIpGlobal = String(data.ip).trim();
              localStorage.setItem('client_public_ip', _cachedClientIpGlobal);
              break;
            }
          }
        } catch (e) {}
      }
    };
    refreshPublicIp();

    return () => {
      if (typeof uninstallErrorListeners === 'function') uninstallErrorListeners();
    };
  }, []);

  return (
    <ErrorBoundary>
      <Head>
        <title>Nornia</title>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
        <link rel="alternate icon" href="/favicon.ico?v=2" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />
      </Head>
      <Component {...pageProps} />
      <SystemInfoHintManager />
    </ErrorBoundary>
  );
}

export default MyApp
