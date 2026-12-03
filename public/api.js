'use strict';

window.qjbApi = (() => {
  const DEFAULT_CALC_URL = 'https://elhicho.github.io/immersion-carbon-studio-site/';
  const CLIENT_TOKEN_KEY = 'qjb_client_token';
  const CLIENT_EMAIL_KEY = 'qjb_client_email';
  const COMMERCIAL_TOKEN_KEY = 'qjb_commercial_token';
  let configPromise = null;

  function safeStorage(fn, fallback) {
    try {
      return fn();
    } catch {
      return fallback;
    }
  }

  function applyCalculatorLinks(url) {
    const target = typeof url === 'string' && /^https:\/\//.test(url.trim()) ? url.trim() : DEFAULT_CALC_URL;
    document.querySelectorAll('[data-calc-link]').forEach(el => {
      el.setAttribute('href', target);
    });
  }

  async function loadConfig() {
    if (!configPromise) {
      configPromise = fetch('./config.json', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : {}))
        .then(cfg => {
          const endpoint = typeof cfg.sheetsEndpoint === 'string' ? cfg.sheetsEndpoint.trim() : '';
          const calcUrl = typeof cfg.calculatorUrl === 'string' && /^https:\/\//.test(cfg.calculatorUrl.trim())
            ? cfg.calculatorUrl.trim()
            : DEFAULT_CALC_URL;
          return {
            sheetsEndpoint: /^https:\/\/script\.google(usercontent)?\.com\//.test(endpoint) ? endpoint : '',
            calculatorUrl: calcUrl,
          };
        })
        .catch(() => ({ sheetsEndpoint: '', calculatorUrl: DEFAULT_CALC_URL }));
    }
    const cfg = await configPromise;
    applyCalculatorLinks(cfg.calculatorUrl);
    return cfg;
  }

  function getClientSession() {
    return safeStorage(() => {
      const token = localStorage.getItem(CLIENT_TOKEN_KEY);
      const email = localStorage.getItem(CLIENT_EMAIL_KEY);
      return token && email ? { token, email } : null;
    }, null);
  }

  function setClientSession(token, email) {
    safeStorage(() => {
      localStorage.setItem(CLIENT_TOKEN_KEY, token);
      localStorage.setItem(CLIENT_EMAIL_KEY, email);
    });
  }

  function clearClientSession() {
    safeStorage(() => {
      localStorage.removeItem(CLIENT_TOKEN_KEY);
      localStorage.removeItem(CLIENT_EMAIL_KEY);
    });
  }

  function getCommercialToken() {
    return safeStorage(() => localStorage.getItem(COMMERCIAL_TOKEN_KEY) || '', '');
  }

  function setCommercialToken(token) {
    safeStorage(() => {
      localStorage.setItem(COMMERCIAL_TOKEN_KEY, token);
    });
  }

  function clearCommercialToken() {
    safeStorage(() => {
      localStorage.removeItem(COMMERCIAL_TOKEN_KEY);
    });
  }

  async function call(action, payload = {}, role = null) {
    const cfg = await loadConfig();
    if (!cfg.sheetsEndpoint) {
      const err = new Error('Le service de connexion Google Sheets n’est pas configuré.');
      err.status = 503;
      throw err;
    }

    const token = role === 'client'
      ? (getClientSession()?.token || '')
      : role === 'commercial'
        ? getCommercialToken()
        : '';

    const body = { action, ...payload, ...(token ? { token } : {}) };
    const response = await fetch(cfg.sheetsEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
    });

    let data;
    try {
      data = await response.json();
    } catch {
      const err = new Error('Réponse invalide du serveur. Réessayez dans un instant.');
      err.status = 502;
      throw err;
    }

    if (!response.ok || !data || !data.ok) {
      const err = new Error((data && data.error) || 'Une erreur est survenue.');
      err.status = (data && data.status) || response.status || 400;
      throw err;
    }

    return data;
  }

  document.addEventListener('DOMContentLoaded', () => {
    void loadConfig();
  });

  return {
    loadConfig,
    applyCalculatorLinks,
    getClientSession,
    setClientSession,
    clearClientSession,
    getCommercialToken,
    setCommercialToken,
    clearCommercialToken,
    call,
  };
})();
