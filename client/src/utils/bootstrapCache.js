// Single-pass background loader for all live public data (NO map files!).
// First paint shows immediately from static/cached data; once rendered, this
// fetches ONE combined packet (/api/bootstrap) and shares it with every page.
const BOOTSTRAP_KEY = 'opinar_public_bootstrap_v1';
const BOOTSTRAP_TTL_MS = 5 * 60 * 1000; // 5 minutes

let memData = null;
let memTs = 0;
let inFlight = null;

function readStored() {
  try {
    const raw = localStorage.getItem(BOOTSTRAP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getCachedBootstrap() {
  if (memData) return memData;
  const stored = readStored();
  if (stored?.data) {
    memData = stored.data;
    memTs = stored.ts || 0;
    return memData;
  }
  return null;
}

export function updateBootstrapMeters(pollKey, meterObj) {
  if (!pollKey || !meterObj) return;
  const current = getCachedBootstrap() || {};
  const next = {
    ...current,
    live2027Meters: {
      ...(current.live2027Meters || {}),
      [pollKey]: meterObj
    }
  };
  memData = next;
  memTs = Date.now();
  try {
    localStorage.setItem(BOOTSTRAP_KEY, JSON.stringify({ ts: memTs, data: next }));
  } catch {}
}

export function hydrateBootstrapMeters(metersMap) {
  if (!metersMap || typeof metersMap !== 'object') return;
  const current = getCachedBootstrap() || {};
  const next = {
    ...current,
    live2027Meters: {
      ...(current.live2027Meters || {}),
      ...metersMap
    }
  };
  memData = next;
  memTs = Date.now();
  try {
    localStorage.setItem(BOOTSTRAP_KEY, JSON.stringify({ ts: memTs, data: next }));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('opinar-bootstrap-loaded', { detail: next }));
  }
}

export function loadBootstrapOnce(force = false) {
  if (!force && memData && (Date.now() - memTs) < BOOTSTRAP_TTL_MS) {
    return Promise.resolve(memData);
  }
  if (!force) {
    const stored = readStored();
    if (stored?.data && (Date.now() - (stored.ts || 0)) < BOOTSTRAP_TTL_MS) {
      memData = stored.data;
      memTs = stored.ts;
      return Promise.resolve(memData);
    }
  }
  if (inFlight) return inFlight;

  inFlight = fetch('/api/bootstrap')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && typeof data === 'object') {
        memData = data;
        memTs = Date.now();
        try {
          localStorage.setItem(BOOTSTRAP_KEY, JSON.stringify({ ts: memTs, data }));
        } catch {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('opinar-bootstrap-loaded', { detail: data }));
        }
      }
      return memData;
    })
    .catch(() => getCachedBootstrap())
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}
