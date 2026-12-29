import express from 'express';
import { createRequire } from 'module';
import { db } from '../config/firebase.js';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { verifyAuthToken } from '../middleware/auth.js';
import { recordDbRead, recordDbWrite, recordCacheHit } from '../utils/dbStats.js';

const require = createRequire(import.meta.url);
const PARLIAMENT_DATASET = require('../data/parliament_bills.json');

const router = express.Router();

const BILL_PULSE_MEM = new Map();
const BILL_VOTES_MEM = new Map();
const VALID_CHOICES = new Set(['support', 'review', 'oppose']);
let ALL_BILLS_LOADED = false;
let ALL_BILLS_IN_FLIGHT = null;

function withTimeout(promise, ms = 1200) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), ms))
  ]);
}

function loadDataset() {
  return PARLIAMENT_DATASET || { bills: [], speeches: [], mlcCouncils: [] };
}

function normalizeBillPulse(raw) {
  const s = Number(raw?.support) || 0;
  const r = Number(raw?.review) || 0;
  const o = Number(raw?.oppose) || 0;
  const total = s + r + o;
  return {
    support: s,
    review: r,
    oppose: o,
    totalVotes: total,
    supportPct: total > 0 ? Math.round((s / total) * 100) : 0
  };
}

async function ensureAllBillPulsesLoaded() {
  if (ALL_BILLS_LOADED) {
    recordCacheHit('parliament_bill_pulses', '_all');
    return;
  }
  if (ALL_BILLS_IN_FLIGHT) return ALL_BILLS_IN_FLIGHT;

  ALL_BILLS_IN_FLIGHT = (async () => {
    if (db) {
      try {
        // Single-doc read for ALL bill pulse tallies (replaces per-bill N reads!)
        const snap = await withTimeout(getDoc(doc(db, 'parliament_bill_pulses', '_all')), 1200);
        recordDbRead('parliament_bill_pulses', 1, '_all');
        const map = snap.exists() ? (snap.data()?.bills || {}) : {};
        Object.entries(map).forEach(([id, val]) => {
          BILL_PULSE_MEM.set(id, normalizeBillPulse(val));
        });
      } catch {}
    }
    ALL_BILLS_LOADED = true;
  })().finally(() => {
    ALL_BILLS_IN_FLIGHT = null;
  });

  return ALL_BILLS_IN_FLIGHT;
}

export async function getAllBillPulsesMap() {
  await ensureAllBillPulsesLoaded();
  const out = {};
  for (const [id, val] of BILL_PULSE_MEM.entries()) {
    out[id] = val;
  }
  return out;
}

export function hydrateBillPulsesCache(map) {
  if (map && typeof map === 'object') {
    Object.entries(map).forEach(([id, val]) => {
      BILL_PULSE_MEM.set(id, normalizeBillPulse(val));
    });
    ALL_BILLS_LOADED = true;
  }
}

// GET /api/parliament - Returns Central & State Bills, Notable Speeches, MLC Councils + Live Poll Tallies
router.get('/', async (req, res) => {
  const ds = loadDataset();
  await ensureAllBillPulsesLoaded();
  const billsWithPulse = (ds.bills || []).map((b) => ({
    ...b,
    pulse: normalizeBillPulse(BILL_PULSE_MEM.get(b.id))
  }));

  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=3600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.json({
    bills: billsWithPulse,
    speeches: ds.speeches || [],
    mlcCouncils: ds.mlcCouncils || []
  });
});

// POST /api/parliament/bills/:id/pulse - Citizen Referendum Vote on a Bill (stored in single _all doc)
router.post('/bills/:id/pulse', verifyAuthToken, async (req, res) => {
  try {
    const billId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const { choice, voterToken } = req.body || {};
    if (!billId || !VALID_CHOICES.has(choice)) {
      return res.status(400).json({ error: 'Valid bill id and choice (support/review/oppose) required.' });
    }

    const rawVoter = req.user?.uid
      ? `u_${req.user.uid}`
      : (voterToken ? `g_${String(voterToken).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}` : null);
    if (!rawVoter) {
      return res.status(400).json({ error: 'Missing voter session token.' });
    }

    await ensureAllBillPulsesLoaded();
    let current = normalizeBillPulse(BILL_PULSE_MEM.get(billId));

    const voteDocId = `${rawVoter}_${billId}`;
    let prevChoice = BILL_VOTES_MEM.get(voteDocId) || null;
    if (db && !BILL_VOTES_MEM.has(voteDocId)) {
      try {
        const vSnap = await withTimeout(getDoc(doc(db, 'parliament_bill_votes', voteDocId)), 1200);
        recordDbRead('parliament_bill_votes', 1, voteDocId);
        if (vSnap.exists()) prevChoice = vSnap.data()?.choice || null;
      } catch {}
    }

    if (prevChoice !== choice) {
      if (prevChoice && VALID_CHOICES.has(prevChoice)) {
        current[prevChoice] = Math.max(0, current[prevChoice] - 1);
      }
      current[choice] += 1;
    }

    const finalPulse = normalizeBillPulse(current);
    BILL_PULSE_MEM.set(billId, finalPulse);
    BILL_VOTES_MEM.set(voteDocId, choice);

    if (db) {
      try {
        await withTimeout(Promise.all([
          setDoc(doc(db, 'parliament_bill_pulses', '_all'), { bills: { [billId]: finalPulse }, updatedAt: Date.now() }, { merge: true }),
          setDoc(doc(db, 'parliament_bill_votes', voteDocId), { billId, choice, verified: Boolean(req.user?.uid), updatedAt: Date.now() }, { merge: true })
        ]), 1200);
        recordDbWrite('parliament_bill_pulses', 1, `_all.${billId}`);
        recordDbWrite('parliament_bill_votes', 1, voteDocId);
      } catch {}
    }

    res.json({ success: true, billId, pulse: finalPulse, userChoice: choice });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
