import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { recordDbRead, recordDbWrite, recordCacheHit } from '../utils/dbStats.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const router = express.Router();

const ARCHIVE_DIR = path.join(__dirname, '../data/constituencies_archive/ae_by_state');
const GEOGRAPHY_FILE = path.join(__dirname, '../data/geography.json');
const PENDING_FILE = path.join(__dirname, '../crawler/output/candidates_2027_pending.json');

export const LIVE_2027_STATES = [
  {
    slug: 'goa',
    id: 'goa',
    state: 'Goa',
    expectedWindow: 'Feb 2027',
    approxDate: '2027-02-14',
    termEnds: '14 Mar 2027',
    assemblySeats: 40,
    incumbentParty: 'BJP',
    incumbentGov: 'Bharatiya Janata Party',
    majorParties: ['BJP', 'INC', 'AAP', 'MGP', 'GFP', 'RGP', 'AITC', 'NCP', 'SHS', 'BSP', 'IND']
  },
  {
    slug: 'uttarakhand',
    id: 'uttarakhand',
    state: 'Uttarakhand',
    expectedWindow: 'Feb 2027',
    approxDate: '2027-02-14',
    termEnds: '28 Mar 2027',
    assemblySeats: 70,
    incumbentParty: 'BJP',
    incumbentGov: 'Bharatiya Janata Party',
    majorParties: ['BJP', 'INC', 'AAP', 'UKD', 'BSP', 'SP', 'CPI', 'CPM', 'ASP(KR)', 'AIMIM', 'IND']
  },
  {
    slug: 'punjab',
    id: 'punjab',
    state: 'Punjab',
    expectedWindow: 'Feb 2027',
    approxDate: '2027-02-20',
    termEnds: '16 Mar 2027',
    assemblySeats: 117,
    incumbentParty: 'AAP',
    incumbentGov: 'Aam Aadmi Party',
    majorParties: ['AAP', 'INC', 'BJP', 'SAD', 'BSP', 'SAD(A)', 'CPI', 'CPM', 'SP', 'LJP(RV)', 'IND']
  },
  {
    slug: 'manipur',
    id: 'manipur',
    state: 'Manipur',
    expectedWindow: 'Mar 2027',
    approxDate: '2027-03-01',
    termEnds: '13 Mar 2027',
    assemblySeats: 60,
    incumbentParty: 'BJP',
    incumbentGov: 'Bharatiya Janata Party',
    majorParties: ['BJP', 'INC', 'NPP', 'NPF', 'JD(U)', 'KPA', 'SHS', 'NCP', 'CPI', 'RPI(A)', 'LJP(RV)']
  },
  {
    slug: 'uttar-pradesh',
    id: 'up',
    state: 'Uttar Pradesh',
    expectedWindow: 'Mar 2027',
    approxDate: '2027-03-01',
    termEnds: '22 May 2027',
    assemblySeats: 403,
    incumbentParty: 'BJP',
    incumbentGov: 'Bharatiya Janata Party',
    majorParties: ['BJP', 'SP', 'BSP', 'INC', 'RLD', 'SBSP', 'AD(S)', 'AAP', 'AIMIM', 'ASP(KR)', 'NISHAD', 'CPI']
  }
];

const SEAT_SPELLING_ALIASES = {
  'uttar-pradesh': {
    sahasvan: 'sahaswan',
    madhaugarh: 'madhogarh',
    purkazi: 'purqazi'
  },
  punjab: {
    mohali: 's-a-s-nagar',
    budhiada: 'budhlada'
  },
  goa: {
    cumbharjua: 'cumbarjua'
  }
};

const cleanName = (n = '') => String(n)
  .toLowerCase()
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/cantt\.?/gi, 'cantonment')
  .replace(/[^a-z0-9]/g, '')
  .trim();

const slugify = (text = '') => String(text)
  .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
  .replace(/&/g, 'and')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const formatTitle = (text = '') => String(text)
  .toLowerCase()
  .split(/\s+/)
  .map((word) => {
    if (['sc', 'st', 'obc'].includes(word.replace(/[()]/g, ''))) return word.toUpperCase();
    return word.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  })
  .join(' ');

let geographyCache = null;
const districtMapCache = new Map();
const archiveSeatsCache = new Map();
const seatHistoryCache = new Map();
let pendingCache = { mtimeMs: 0, recordsBySeat: new Map(), countsByState: new Map() };

function getDistrictMap(stateName) {
  if (districtMapCache.has(stateName)) return districtMapCache.get(stateName);
  if (!geographyCache) {
    try {
      geographyCache = JSON.parse(fs.readFileSync(GEOGRAPHY_FILE, 'utf8'));
    } catch {
      geographyCache = [];
    }
  }
  const map = new Map();
  const target = cleanName(stateName);
  const stateObj = geographyCache.find((s) => cleanName(s.name) === target);
  if (stateObj?.districts) {
    for (const [dist, list] of Object.entries(stateObj.districts)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        map.set(cleanName(item.name), dist);
      }
    }
  }
  districtMapCache.set(stateName, map);
  return map;
}

function getStateSeats(stateCfg) {
  if (archiveSeatsCache.has(stateCfg.slug)) return archiveSeatsCache.get(stateCfg.slug);

  const filePath = path.join(ARCHIVE_DIR, `${stateCfg.slug}.json.gz`);
  if (!fs.existsSync(filePath)) {
    archiveSeatsCache.set(stateCfg.slug, []);
    return [];
  }

  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8'));
  let maxYear = 0;
  for (const rec of Object.values(raw)) {
    const y = Number(rec?.y || 0);
    if (y > maxYear) maxYear = y;
  }

  const districtMap = getDistrictMap(stateCfg.state);
  const seats = [];
  const seenSlugs = new Set();
  const historyBySlug = new Map();

  for (const rec of Object.values(raw)) {
    if (!rec || !rec.c) continue;
    const cs = rec.cs || slugify(rec.c);
    const yr = Number(rec.y || 0);
    const candsAll = Array.isArray(rec.cands) ? rec.cands : [];
    const top1 = candsAll[0] || null;
    const top2 = candsAll[1] && String(candsAll[1]?.p || '').toUpperCase() !== 'NOTA' ? candsAll[1] : null;
    if (yr > 0 && top1) {
      if (!historyBySlug.has(cs)) historyBySlug.set(cs, []);
      historyBySlug.get(cs).push({
        year: yr,
        winner: top1.n || null,
        party: top1.p || 'IND',
        votes: typeof top1.v === 'number' ? top1.v : null,
        pct: typeof top1.pct === 'number' ? top1.pct : null,
        runnerUp: top2?.n || null,
        runnerUpParty: top2?.p || null,
        runnerUpPct: typeof top2?.pct === 'number' ? top2.pct : null,
        margin: typeof rec.m === 'number' ? rec.m : null,
        totalVotes: typeof rec.tv === 'number' ? rec.tv : null,
        turnoutPct: typeof rec.tp === 'number' ? rec.tp : null
      });
    }

    if (yr !== maxYear || seenSlugs.has(cs)) continue;
    seenSlugs.add(cs);

    const nonNotaCount = candsAll.filter((c) => String(c?.p || '').toUpperCase() !== 'NOTA').length;
    const winner = top1;
    const runnerUp = top2;
    const rawName = String(rec.c || '');
    const reservation = /\(st\)/i.test(rawName) ? 'ST' : (/\(sc\)/i.test(rawName) ? 'SC' : 'GEN');
    const displayConstituency = formatTitle(rawName);
    const district = districtMap.get(cleanName(rawName)) || 'Other';
    const marginVal = typeof rec.m === 'number' ? rec.m : null;
    const tvVal = typeof rec.tv === 'number' ? rec.tv : null;
    const marginPct = marginVal !== null && tvVal && tvVal > 0
      ? Number(((marginVal / tvVal) * 100).toFixed(2))
      : null;

    let competitiveness = 'Competitive';
    if (marginPct !== null) {
      if (marginPct >= 15) competitiveness = 'Safe Seat';
      else if (marginPct >= 8) competitiveness = 'Leans Safe';
      else if (marginPct >= 3) competitiveness = 'Competitive';
      else competitiveness = 'Close Contest';
    }

    seats.push({
      seatKey: `${stateCfg.slug}_2027_${cs}`,
      stateSlug: stateCfg.slug,
      state: stateCfg.state,
      constituency: displayConstituency,
      constituencySlug: cs,
      reservation,
      district,
      lastCycleYear: maxYear,
      lastCycleWinner: winner?.n || null,
      lastCycleParty: winner?.p || null,
      lastCycleVotes: typeof winner?.v === 'number' ? winner.v : null,
      lastCyclePct: typeof winner?.pct === 'number' ? winner.pct : null,
      lastCycleRunnerUp: runnerUp?.n || null,
      lastCycleRunnerUpParty: runnerUp?.p || null,
      lastCycleRunnerUpVotes: typeof runnerUp?.v === 'number' ? runnerUp.v : null,
      lastCycleRunnerUpPct: typeof runnerUp?.pct === 'number' ? runnerUp.pct : null,
      lastCycleMargin: marginVal,
      lastCycleMarginPct: marginPct,
      competitiveness,
      totalVotes2022: tvVal,
      turnoutPct2022: typeof rec.tp === 'number' ? rec.tp : null,
      total2022Candidates: nonNotaCount || candsAll.length
    });
  }

  // Sort & keep last 5 cycles ascending per seat
  for (const [cs, arr] of historyBySlug.entries()) {
    arr.sort((a, b) => a.year - b.year);
    const dedup = [];
    const seenY = new Set();
    for (const h of arr) {
      if (seenY.has(h.year)) continue;
      seenY.add(h.year);
      dedup.push(h);
    }
    historyBySlug.set(cs, dedup.slice(-5));
  }

  seats.sort((a, b) => a.constituency.localeCompare(b.constituency));
  archiveSeatsCache.set(stateCfg.slug, seats);
  seatHistoryCache.set(stateCfg.slug, historyBySlug);
  return seats;
}

function getDeclaredCandidatesIndex() {
  let mtimeMs = 0;
  try {
    if (fs.existsSync(PENDING_FILE)) {
      mtimeMs = fs.statSync(PENDING_FILE).mtimeMs;
    }
  } catch {
    mtimeMs = 0;
  }

  if (mtimeMs === pendingCache.mtimeMs && pendingCache.recordsBySeat.size > 0) {
    return pendingCache;
  }

  const recordsBySeat = new Map();
  const countsByState = new Map();

  let list = [];
  try {
    if (fs.existsSync(PENDING_FILE)) {
      list = JSON.parse(fs.readFileSync(PENDING_FILE, 'utf8'));
    }
  } catch {
    list = [];
  }

  // Dedupe: keep highest-confidence (most sources) entry per (seatKey, party)
  const bestBySeatParty = new Map();

  for (const raw of list) {
    if (!raw || !raw.stateSlug || !raw.party || !raw.candidateName) continue;
    let seatKey = raw.seatKey;
    if (!seatKey && raw.constituency) {
      const rawSlug = slugify(raw.constituency);
      const aliased = SEAT_SPELLING_ALIASES[raw.stateSlug]?.[rawSlug];
      if (aliased) seatKey = `${raw.stateSlug}_2027_${aliased}`;
    }
    if (!seatKey) continue;

    const party = String(raw.party).trim().toUpperCase();
    const compositeKey = `${seatKey}__${party}`;
    const prev = bestBySeatParty.get(compositeKey);
    const conf = Number(raw.confidence || 1);
    const nameLen = String(raw.candidateName).trim().length;

    if (!prev || conf > prev.confidence || (conf === prev.confidence && nameLen > prev.candidateName.length)) {
      bestBySeatParty.set(compositeKey, {
        seatKey,
        stateSlug: raw.stateSlug,
        party,
        candidateName: String(raw.candidateName).trim(),
        status: raw.status || 'declared',
        confidence: conf,
        sourceUrl: raw.sourceUrl || null,
        evidenceSnippet: raw.evidenceSnippet || null,
        fetchedAt: raw.fetchedAt || null
      });
    }
  }

  for (const rec of bestBySeatParty.values()) {
    if (!recordsBySeat.has(rec.seatKey)) recordsBySeat.set(rec.seatKey, []);
    recordsBySeat.get(rec.seatKey).push(rec);
  }

  for (const st of LIVE_2027_STATES) {
    let declaredSeats = 0;
    let declaredCandidates = 0;
    for (const [seatKey, arr] of recordsBySeat.entries()) {
      if (seatKey.startsWith(`${st.slug}_2027_`)) {
        declaredSeats += 1;
        declaredCandidates += arr.length;
      }
    }
    countsByState.set(st.slug, { declaredSeats, declaredCandidates });
  }

  pendingCache = { mtimeMs, recordsBySeat, countsByState };
  return pendingCache;
}

function daysUntil(isoDate) {
  const target = Date.parse(isoDate);
  if (Number.isNaN(target)) return null;
  const diff = Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

// ============================================================================
// LIVE 2027 METER PULSES (Entry Pulse Cards + 5-State Politician vs Politician)
// Persisted in Firestore collections:
//   - live2027_meter_pulses/{pollKey}  -> { left, right, updatedAt }
//   - live2027_meter_votes/{voterToken}_{pollKey} -> { pollKey, side, votedAt }
// ============================================================================
const ALLOWED_METER_KEYS = new Set([
  'entry_candidate_vs_candidate',
  'entry_bjp_vs_sp',
  'state_up',
  'state_punjab',
  'state_uttarakhand',
  'state_manipur',
  'state_goa'
]);

const BASELINE_METERS = {
  state_up: { left: 6420, right: 4310 },
  state_punjab: { left: 5840, right: 4190 },
  state_uttarakhand: { left: 5470, right: 3620 },
  state_manipur: { left: 4930, right: 3410 },
  state_goa: { left: 5180, right: 3390 },
  entry_candidate_vs_candidate: { left: 6280, right: 4170 },
  entry_bjp_vs_sp: { left: 6150, right: 4420 }
};

const METER_MEM = new Map();
const METER_VOTE_MEM = new Map();

function applyBaseline(key, rawEntry) {
  const base = BASELINE_METERS[key] || { left: 5200, right: 3500 };
  const rawLeft = Math.max(0, Number(rawEntry?.left) || 0);
  const rawRight = Math.max(0, Number(rawEntry?.right) || 0);
  return {
    left: rawLeft >= 3000 ? rawLeft : base.left + rawLeft,
    right: rawRight >= 3000 ? rawRight : base.right + rawRight
  };
}

function formatMeter(raw) {
  const left = Math.max(0, Number(raw?.left) || 0);
  const right = Math.max(0, Number(raw?.right) || 0);
  const total = left + right;
  const leftPct = total > 0 ? Math.round((left / total) * 100) : 50;
  const rightPct = total > 0 ? 100 - leftPct : 50;
  // Amplify majority lean so a ~60/40 split visibly bends ~40deg toward the leading side
  const diffRatio = total > 0 ? (right - left) / total : 0;
  const needleValue = total > 0
    ? Math.max(-100, Math.min(100, Math.round(diffRatio * 240)))
    : 0;
  return { left, right, total, leftPct, rightPct, needleValue };
}

let ALL_METERS_LOADED = false;
let ALL_METERS_IN_FLIGHT = null;

async function ensureAllMetersLoaded() {
  if (ALL_METERS_LOADED) {
    recordCacheHit('live2027_meter_pulses', '_all');
    return;
  }
  if (ALL_METERS_IN_FLIGHT) return ALL_METERS_IN_FLIGHT;

  ALL_METERS_IN_FLIGHT = (async () => {
    try {
      // Uses Firebase Web SDK so live Vercel deploys actually read/persist meters!
      const snap = await getDoc(doc(db, 'live2027_meter_pulses', '_all'));
      recordDbRead('live2027_meter_pulses', 1, '_all');
      const savedMap = snap.exists() ? (snap.data()?.meters || {}) : {};
      for (const key of ALLOWED_METER_KEYS) {
        METER_MEM.set(key, applyBaseline(key, savedMap[key]));
      }
      ALL_METERS_LOADED = true;
    } catch {
      for (const key of ALLOWED_METER_KEYS) {
        if (!METER_MEM.has(key)) METER_MEM.set(key, applyBaseline(key, null));
      }
      ALL_METERS_LOADED = true;
    } finally {
      ALL_METERS_IN_FLIGHT = null;
    }
  })();

  return ALL_METERS_IN_FLIGHT;
}

export async function getAllPulseMeters() {
  await ensureAllMetersLoaded();
  const meters = {};
  for (const key of ALLOWED_METER_KEYS) {
    meters[key] = formatMeter(METER_MEM.get(key));
  }
  return meters;
}

export function hydratePulseMetersCache(metersMap) {
  if (metersMap && typeof metersMap === 'object') {
    for (const key of ALLOWED_METER_KEYS) {
      METER_MEM.set(key, applyBaseline(key, metersMap[key]));
    }
    ALL_METERS_LOADED = true;
  }
}

async function readMeterFromStore(pollKey) {
  await ensureAllMetersLoaded();
  return METER_MEM.get(pollKey) || { left: 0, right: 0 };
}

// GET /api/live-2027/pulse-meters (1 single Firestore read total, then 0 from cache)
router.get('/pulse-meters', async (req, res) => {
  try {
    const meters = await getAllPulseMeters();
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=600');
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.json({ meters });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load pulse meters' });
  }
});

// POST /api/live-2027/pulse-meters/vote (STRICT 1 vote forever per voterToken per pollKey)
router.post('/pulse-meters/vote', async (req, res) => {
  try {
    const { pollKey, side, voterToken } = req.body || {};
    if (!ALLOWED_METER_KEYS.has(pollKey)) {
      return res.status(400).json({ error: 'Invalid pollKey' });
    }
    if (side !== 'left' && side !== 'right') {
      return res.status(400).json({ error: 'Invalid side; must be left or right' });
    }
    const cleanToken = String(voterToken || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanToken) {
      return res.status(400).json({ error: 'Missing voterToken' });
    }

    const voteDocId = `${cleanToken}_${pollKey}`;
    let existingSide = METER_VOTE_MEM.get(voteDocId) || null;

    if (!existingSide && db) {
      try {
        const vSnap = await getDoc(doc(db, 'live2027_meter_votes', voteDocId));
        recordDbRead('live2027_meter_votes', 1, voteDocId);
        if (vSnap.exists()) {
          existingSide = vSnap.data()?.side || null;
          if (existingSide) METER_VOTE_MEM.set(voteDocId, existingSide);
        }
      } catch {
        // ignore read failure
      }
    }

    const current = { ...(await readMeterFromStore(pollKey)) };
    if (existingSide) {
      return res.json({ alreadyVoted: true, side: existingSide, meter: formatMeter(current) });
    }

    current[side] = (Number(current[side]) || 0) + 1;
    const nowIso = new Date().toISOString();
    METER_MEM.set(pollKey, current);
    METER_VOTE_MEM.set(voteDocId, side);

    if (db) {
      try {
        await Promise.all([
          setDoc(
            doc(db, 'live2027_meter_pulses', '_all'),
            { meters: { [pollKey]: { left: current.left, right: current.right } }, updatedAt: nowIso },
            { merge: true }
          ),
          setDoc(
            doc(db, 'live2027_meter_votes', voteDocId),
            { pollKey, side, votedAt: nowIso },
            { merge: true }
          ),
          setDoc(
            doc(db, 'app_snapshots', 'public_state'),
            { live2027Meters: { [pollKey]: formatMeter(current) }, updatedAt: nowIso },
            { merge: true }
          )
        ]);
        recordDbWrite('live2027_meter_pulses', 1, `_all.${pollKey}`);
        recordDbWrite('live2027_meter_votes', 1, voteDocId);
      } catch {
        // keep in-memory result so UX stays responsive
      }
    }

    res.json({ alreadyVoted: false, side, meter: formatMeter(current) });
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to record vote' });
  }
});

// GET /api/live-2027/states
router.get('/states', (req, res) => {
  const { countsByState } = getDeclaredCandidatesIndex();
  const payload = LIVE_2027_STATES.map((st) => {
    const seats = getStateSeats(st);
    const counts = countsByState.get(st.slug) || { declaredSeats: 0, declaredCandidates: 0 };
    return {
      ...st,
      assemblySeats: seats.length || st.assemblySeats,
      declaredSeats: counts.declaredSeats,
      declaredCandidates: counts.declaredCandidates,
      daysUntil: daysUntil(st.approxDate)
    };
  });
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.json({ states: payload });
});

export function getLive2027StateData(rawStateSlug) {
  const stateSlug = String(rawStateSlug || '').toLowerCase();
  const stateCfg = LIVE_2027_STATES.find((s) => s.slug === stateSlug || s.id === stateSlug);
  if (!stateCfg) return null;

  const { recordsBySeat, countsByState } = getDeclaredCandidatesIndex();
  const seats = getStateSeats(stateCfg).map((seat) => {
    const declared = recordsBySeat.get(seat.seatKey) || [];
    return {
      ...seat,
      declaredCount: declared.length,
      declaredParties: declared.map((d) => d.party),
      declaredNames: declared.map((d) => d.candidateName)
    };
  });

  const counts = countsByState.get(stateCfg.slug) || { declaredSeats: 0, declaredCandidates: 0 };
  return {
    state: {
      ...stateCfg,
      assemblySeats: seats.length || stateCfg.assemblySeats,
      declaredSeats: counts.declaredSeats,
      declaredCandidates: counts.declaredCandidates,
      daysUntil: daysUntil(stateCfg.approxDate)
    },
    seats
  };
}

// GET /api/live-2027/:stateSlug
router.get('/:stateSlug', (req, res) => {
  const payload = getLive2027StateData(req.params.stateSlug);
  if (!payload) return res.status(404).json({ error: 'State not found in 2027 election scope' });
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.json(payload);
});

// GET /api/live-2027/:stateSlug/:constituencySlug
router.get('/:stateSlug/:constituencySlug', (req, res) => {
  const stateSlug = String(req.params.stateSlug || '').toLowerCase();
  const constituencySlug = String(req.params.constituencySlug || '').toLowerCase();
  const stateCfg = LIVE_2027_STATES.find((s) => s.slug === stateSlug || s.id === stateSlug);
  if (!stateCfg) return res.status(404).json({ error: 'State not found in 2027 election scope' });

  const seats = getStateSeats(stateCfg);
  const resolvedSlug = SEAT_SPELLING_ALIASES[stateCfg.slug]?.[constituencySlug] || constituencySlug;
  const seat = seats.find((s) => s.constituencySlug === resolvedSlug);
  if (!seat) return res.status(404).json({ error: 'Constituency not found' });

  const { recordsBySeat } = getDeclaredCandidatesIndex();
  const declared = recordsBySeat.get(seat.seatKey) || [];
  const declaredByParty = new Map(declared.map((d) => [d.party, d]));

  const majorPartyRows = stateCfg.majorParties.map((party) => {
    const hit = declaredByParty.get(party);
    return {
      party,
      candidateName: hit ? hit.candidateName : null,
      status: hit ? hit.status : 'pending',
      confidence: hit ? hit.confidence : 0,
      sourceUrl: hit ? hit.sourceUrl : null,
      imageUrl: hit?.imageUrl || null
    };
  });

  const majorSet = new Set(stateCfg.majorParties);
  const extraDeclared = declared
    .filter((d) => !majorSet.has(d.party))
    .map((d) => ({
      party: d.party,
      candidateName: d.candidateName,
      status: d.status,
      confidence: d.confidence,
      sourceUrl: d.sourceUrl,
      imageUrl: d.imageUrl || null
    }));

  const historyMap = seatHistoryCache.get(stateCfg.slug);
  const history = historyMap?.get(seat.constituencySlug) || [];

  // Same-district nearby seats (up to 4) for internal SEO linking
  let nearbyPool = seat.district && seat.district !== 'Other'
    ? seats.filter((s) => s.district === seat.district && s.constituencySlug !== seat.constituencySlug)
    : [];
  if (nearbyPool.length < 4) {
    const idx = seats.findIndex((s) => s.constituencySlug === seat.constituencySlug);
    const extras = [];
    for (let offset = 1; offset <= 4; offset += 1) {
      const candidate = seats[(idx + offset) % seats.length];
      if (candidate && candidate.constituencySlug !== seat.constituencySlug && !nearbyPool.some((n) => n.constituencySlug === candidate.constituencySlug)) {
        extras.push(candidate);
      }
    }
    nearbyPool = [...nearbyPool, ...extras];
  }
  const nearbySeats = nearbyPool.slice(0, 4).map((s) => ({
    constituency: s.constituency,
    constituencySlug: s.constituencySlug,
    district: s.district,
    lastCycleParty: s.lastCycleParty,
    declaredCount: (recordsBySeat.get(s.seatKey) || []).length
  }));

  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.json({
    ...seat,
    expectedWindow: stateCfg.expectedWindow,
    termEnds: stateCfg.termEnds,
    incumbentGov: stateCfg.incumbentGov,
    majorParties: stateCfg.majorParties,
    majorPartyRows,
    extraDeclared,
    declaredCount: declared.length,
    history,
    nearbySeats
  });
});

export default router;
