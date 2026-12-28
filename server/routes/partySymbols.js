import express from 'express';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { recordDbRead, recordCacheHit } from '../utils/dbStats.js';

const router = express.Router();
const COLLECTION = 'party_symbols_bundles';

let cachedBundle = null;
let cachedInFlight = null;

async function loadPartySymbolsBundle() {
  if (cachedBundle) {
    recordCacheHit(COLLECTION, 'all_batches');
    return cachedBundle;
  }
  if (cachedInFlight) return cachedInFlight;

  cachedInFlight = (async () => {
    if (!db) {
      throw new Error('Database not initialized');
    }

    const snap = await getDocs(collection(db, COLLECTION));
    const docs = Array.isArray(snap?.docs) ? snap.docs : [];
    recordDbRead(COLLECTION, docs.length || 1, 'loadPartySymbolsBundle');

    const merged = {};
    let version = 'v1';
    let batchCount = 0;

    docs.forEach((docSnap) => {
      if (docSnap.id === '_manifest') {
        version = docSnap.data()?.version || version;
        batchCount = docSnap.data()?.batchCount || batchCount;
        return;
      }
      const symbols = docSnap.data()?.symbols || {};
      Object.assign(merged, symbols);
    });

    const total = Object.keys(merged).length;
    if (total > 0) {
      cachedBundle = {
        version,
        batchCount,
        count: total,
        symbols: merged
      };
    }
    return cachedBundle || { version, batchCount: 0, count: 0, symbols: {} };
  })().finally(() => {
    cachedInFlight = null;
  });

  return cachedInFlight;
}

// GET /api/party-symbols - Returns all 122 party symbol data URIs in one cached batch response
router.get('/', async (req, res) => {
  try {
    const bundle = await loadPartySymbolsBundle();
    res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.json(bundle);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load party symbols bundle' });
  }
});

export default router;
