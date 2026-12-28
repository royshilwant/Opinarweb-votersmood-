import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { PARTY_ALIASES } from './sources.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ARCHIVE_DIR = path.join(__dirname, '../data/constituencies_archive/ae_by_state');

const seatIndexCache = new Map();

export function cleanSeatText(text = '') {
  return String(text)
    .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, ' ')
    .replace(/cantt\.?/gi, 'cantonment')
    .replace(/\bcity\b/gi, 'urban')
    .replace(/&/g, 'and')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(text = '') {
  return String(text)
    .replace(/\s*\((sc|st|gen|bl)\)\s*/gi, '')
    .replace(/&/g, 'and')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function normalizeParty(rawParty = '') {
  const cleaned = String(rawParty || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return 'UNKNOWN';
  if (PARTY_ALIASES[cleaned]) return PARTY_ALIASES[cleaned];
  for (const [alias, code] of Object.entries(PARTY_ALIASES)) {
    if (cleaned === alias || cleaned.startsWith(`${alias} `)) return code;
  }
  return String(rawParty).trim().toUpperCase().slice(0, 12);
}

export function normalizeCandidateName(rawName = '') {
  return String(rawName || '')
    .replace(/^(shri|smt\.?|dr\.?|adv\.?|mr\.?|mrs\.?|ms\.?|prof\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadStateSeats(stateSlug) {
  if (seatIndexCache.has(stateSlug)) return seatIndexCache.get(stateSlug);

  const filePath = path.join(ARCHIVE_DIR, `${stateSlug}.json.gz`);
  if (!fs.existsSync(filePath)) {
    seatIndexCache.set(stateSlug, []);
    return [];
  }

  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8'));
  let maxYear = 0;
  for (const rec of Object.values(raw)) {
    const y = Number(rec?.y || 0);
    if (y > maxYear) maxYear = y;
  }

  const latestMap = new Map();
  for (const [key, rec] of Object.entries(raw)) {
    if (!rec || !rec.c || Number(rec.y || 0) !== maxYear) continue;
    const year = Number(rec.y || 0);
    const cs = rec.cs || slugify(rec.c);
    if (!latestMap.has(cs)) {
      latestMap.set(cs, {
        stateSlug,
        state: rec.s || stateSlug,
        constituency: rec.c,
        constituencySlug: cs,
        clean: cleanSeatText(rec.c),
        tokens: new Set(cleanSeatText(rec.c).split(' ').filter(Boolean)),
        year,
        archiveKey: key
      });
    }
  }

  const seats = Array.from(latestMap.values());
  seatIndexCache.set(stateSlug, seats);
  return seats;
}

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

export function matchConstituency(stateSlug, rawConstituency) {
  const seats = loadStateSeats(stateSlug);
  if (!seats.length || !rawConstituency) {
    return { matched: false, score: 0, seatKey: null, constituency: rawConstituency, constituencySlug: null };
  }

  const targetClean = cleanSeatText(rawConstituency);
  const targetNoSpace = targetClean.replace(/\s+/g, '');
  const rawSlug = slugify(rawConstituency);
  const targetSlug = SEAT_SPELLING_ALIASES[stateSlug]?.[rawSlug] || rawSlug;
  const targetTokens = new Set(targetClean.split(' ').filter(Boolean));

  // 1. Exact slug or exact cleaned match
  for (const seat of seats) {
    if (seat.constituencySlug === targetSlug || seat.clean === targetClean || seat.clean.replace(/\s+/g, '') === targetNoSpace) {
      return {
        matched: true,
        score: 1.0,
        seatKey: `${stateSlug}_2027_${seat.constituencySlug}`,
        constituency: seat.constituency,
        constituencySlug: seat.constituencySlug
      };
    }
  }

  // 2. Token overlap / prefix fallback
  let best = null;
  let bestScore = 0;

  for (const seat of seats) {
    if (!targetTokens.size || !seat.tokens.size) continue;
    let overlap = 0;
    for (const tok of targetTokens) {
      if (seat.tokens.has(tok)) overlap += 1;
    }
    let score = (2 * overlap) / (targetTokens.size + seat.tokens.size);
    if (seat.clean.includes(targetClean) || targetClean.includes(seat.clean)) {
      score = Math.max(score, 0.82);
    }
    if (score > bestScore) {
      bestScore = score;
      best = seat;
    }
  }

  if (best && bestScore >= 0.72) {
    return {
      matched: true,
      score: Number(bestScore.toFixed(2)),
      seatKey: `${stateSlug}_2027_${best.constituencySlug}`,
      constituency: best.constituency,
      constituencySlug: best.constituencySlug
    };
  }

  return {
    matched: false,
    score: Number(bestScore.toFixed(2)),
    seatKey: null,
    constituency: rawConstituency,
    constituencySlug: null,
    closestMatch: best ? best.constituency : null
  };
}
