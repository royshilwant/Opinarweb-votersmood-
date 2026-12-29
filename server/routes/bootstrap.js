import express from 'express';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase.js';
import {
  getOfficialElectionsSnapshot,
  hydrateOfficialElectionsCache,
  computeSignalsFromPolls
} from './polls.js';
import {
  getAllPulseMeters,
  hydratePulseMetersCache
} from './live2027.js';
import {
  getAllBillPulsesMap,
  hydrateBillPulsesCache
} from './parliament.js';
import { recordDbRead, recordDbWrite, recordCacheHit } from '../utils/dbStats.js';

const router = express.Router();
const SNAPSHOT_COLLECTION = 'app_snapshots';
const SNAPSHOT_DOC_ID = 'public_state';
const BOOTSTRAP_TTL_MS = 5 * 60 * 1000; // 5 minutes

let bootstrapCache = null;
let bootstrapFetchedAt = 0;
let bootstrapInFlight = null;

export function invalidateBootstrapCache() {
  bootstrapFetchedAt = 0;
}

export async function refreshPublicStateSnapshot() {
  try {
    const [officialElections, live2027Meters, parliamentBillPulses] = await Promise.all([
      getOfficialElectionsSnapshot(),
      getAllPulseMeters(),
      getAllBillPulsesMap()
    ]);

    const signals = computeSignalsFromPolls(officialElections);
    const payload = {
      updatedAt: new Date().toISOString(),
      officialElections,
      live2027Meters,
      parliamentBillPulses,
      signals
    };

    bootstrapCache = payload;
    bootstrapFetchedAt = Date.now();

    if (db) {
      await setDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_DOC_ID), payload, { merge: false });
      recordDbWrite(SNAPSHOT_COLLECTION, 1, SNAPSHOT_DOC_ID);
    }

    return payload;
  } catch {
    return bootstrapCache;
  }
}

async function loadBootstrapPayload() {
  if (bootstrapCache && (Date.now() - bootstrapFetchedAt) < BOOTSTRAP_TTL_MS) {
    recordCacheHit(SNAPSHOT_COLLECTION, SNAPSHOT_DOC_ID);
    return bootstrapCache;
  }
  if (bootstrapInFlight) return bootstrapInFlight;

  bootstrapInFlight = (async () => {
    // 1. Try single-document snapshot first (EXACTLY 1 Firestore read for ALL live data!)
    if (db) {
      try {
        const snap = await getDoc(doc(db, SNAPSHOT_COLLECTION, SNAPSHOT_DOC_ID));
        recordDbRead(SNAPSHOT_COLLECTION, 1, SNAPSHOT_DOC_ID);
        if (snap.exists()) {
          const data = snap.data() || {};
          if (Array.isArray(data.officialElections)) {
            hydrateOfficialElectionsCache(data.officialElections);
          }
          if (data.live2027Meters && typeof data.live2027Meters === 'object') {
            hydratePulseMetersCache(data.live2027Meters);
          }
          if (data.parliamentBillPulses && typeof data.parliamentBillPulses === 'object') {
            hydrateBillPulsesCache(data.parliamentBillPulses);
          }
          bootstrapCache = {
            updatedAt: data.updatedAt || new Date().toISOString(),
            officialElections: data.officialElections || [],
            live2027Meters: data.live2027Meters || {},
            parliamentBillPulses: data.parliamentBillPulses || {},
            signals: data.signals || computeSignalsFromPolls(data.officialElections || [])
          };
          bootstrapFetchedAt = Date.now();
          return bootstrapCache;
        }
      } catch {
        // Fall through to build snapshot once
      }
    }

    // 2. Cold seed only if snapshot document does not exist yet
    return await refreshPublicStateSnapshot();
  })().finally(() => {
    bootstrapInFlight = null;
  });

  return bootstrapInFlight;
}

// GET /api/bootstrap - Single 1-read packet for ALL live public state on the site
router.get('/', async (req, res) => {
  try {
    const payload = await loadBootstrapPayload();
    res.set('Cache-Control', 'public, max-age=30, s-maxage=300, stale-while-revalidate=600');
    res.json(payload || {
      updatedAt: new Date().toISOString(),
      officialElections: [],
      live2027Meters: {},
      parliamentBillPulses: {},
      signals: computeSignalsFromPolls([])
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load bootstrap packet' });
  }
});

export default router;
