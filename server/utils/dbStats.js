// Lightweight in-memory Firestore read/write & cache-hit tracker for local dev debugging.
const IS_DEV = process.env.NODE_ENV !== 'production';
const MAX_RECENT = 50;

const state = {
  startedAt: new Date().toISOString(),
  totals: {
    reads: 0,
    writes: 0,
    cacheHits: 0
  },
  byCollection: {},
  recentEvents: []
};

function ensureBucket(collectionName) {
  const key = collectionName || 'unknown';
  if (!state.byCollection[key]) {
    state.byCollection[key] = { reads: 0, writes: 0, cacheHits: 0 };
  }
  return state.byCollection[key];
}

function pushEvent(op, collection, count, source) {
  state.recentEvents.unshift({
    ts: new Date().toISOString(),
    op,
    collection,
    count,
    source: source || undefined
  });
  if (state.recentEvents.length > MAX_RECENT) {
    state.recentEvents.length = MAX_RECENT;
  }
}

export function recordDbRead(collection, count = 1, source = '') {
  const n = Math.max(0, Number(count) || 0);
  state.totals.reads += n;
  ensureBucket(collection).reads += n;
  pushEvent('read', collection, n, source);
  if (IS_DEV) {
    console.log(`[DB READ] ${collection} +${n}${source ? ` (${source})` : ''} | total reads: ${state.totals.reads}`);
  }
}

export function recordDbWrite(collection, count = 1, source = '') {
  const n = Math.max(0, Number(count) || 0);
  state.totals.writes += n;
  ensureBucket(collection).writes += n;
  pushEvent('write', collection, n, source);
  if (IS_DEV) {
    console.log(`[DB WRITE] ${collection} +${n}${source ? ` (${source})` : ''} | total writes: ${state.totals.writes}`);
  }
}

export function recordCacheHit(collection, source = '') {
  state.totals.cacheHits += 1;
  ensureBucket(collection).cacheHits += 1;
  pushEvent('cache_hit', collection, 0, source);
  if (IS_DEV) {
    console.log(`[CACHE HIT] ${collection}${source ? ` (${source})` : ''} | total hits: ${state.totals.cacheHits}`);
  }
}

export function getDbStats() {
  return {
    startedAt: state.startedAt,
    uptimeSeconds: Math.floor((Date.now() - Date.parse(state.startedAt)) / 1000),
    totals: { ...state.totals },
    byCollection: state.byCollection,
    recentEvents: state.recentEvents
  };
}

export function resetDbStats() {
  state.startedAt = new Date().toISOString();
  state.totals = { reads: 0, writes: 0, cacheHits: 0 };
  state.byCollection = {};
  state.recentEvents = [];
  return getDbStats();
}
