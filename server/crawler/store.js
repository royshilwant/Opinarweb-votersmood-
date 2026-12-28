import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from '../config/firebase-admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STATE_DIR = path.join(__dirname, 'state');
const OUTPUT_DIR = path.join(__dirname, 'output');
const SEEN_URLS_FILE = path.join(STATE_DIR, 'seen_urls.json');
const PENDING_FILE = path.join(OUTPUT_DIR, 'candidates_2027_pending.json');
const LAST_RUN_FILE = path.join(OUTPUT_DIR, 'last_run.json');

function ensureDirs() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function hashContent(text = '') {
  return crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 16);
}

export function loadSeenUrls() {
  ensureDirs();
  return readJson(SEEN_URLS_FILE, {});
}

export function saveSeenUrls(seen) {
  ensureDirs();
  fs.writeFileSync(SEEN_URLS_FILE, JSON.stringify(seen, null, 2));
}

export function loadPendingCandidates() {
  ensureDirs();
  return readJson(PENDING_FILE, []);
}

export function makeCandidateId(record) {
  const seatPart = record.seatKey || `${record.stateSlug}_unmatched_${String(record.constituency || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const partyPart = String(record.party || 'UNKNOWN').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const namePart = String(record.candidateName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${seatPart}__${partyPart}__${namePart}`;
}

export function mergePendingCandidates(existing, incoming) {
  const map = new Map();
  for (const item of existing) {
    map.set(item.id || makeCandidateId(item), item);
  }

  let added = 0;
  let updated = 0;

  for (const item of incoming) {
    const id = makeCandidateId(item);
    const prev = map.get(id);
    if (!prev) {
      map.set(id, {
        ...item,
        id,
        reviewStatus: 'pending',
        sources: item.sourceUrl ? [item.sourceUrl] : [],
        confidence: 1
      });
      added += 1;
    } else {
      const sourcesSet = new Set([...(prev.sources || []), ...(prev.sourceUrl ? [prev.sourceUrl] : []), ...(item.sourceUrl ? [item.sourceUrl] : [])]);
      const nextConfidence = sourcesSet.size;
      if (nextConfidence !== (prev.confidence || 1)) updated += 1;
      map.set(id, {
        ...prev,
        sources: Array.from(sourcesSet),
        confidence: nextConfidence,
        lastSeenAt: item.fetchedAt
      });
    }
  }

  return { merged: Array.from(map.values()), added, updated };
}

export function savePendingCandidates(records) {
  ensureDirs();
  fs.writeFileSync(PENDING_FILE, JSON.stringify(records, null, 2));
}

export function saveRunReport(report) {
  ensureDirs();
  fs.writeFileSync(LAST_RUN_FILE, JSON.stringify(report, null, 2));
}

export async function pushPendingToFirestore(records) {
  const db = await getDb();
  let written = 0;
  for (const rec of records) {
    const docId = rec.id || makeCandidateId(rec);
    await db.collection('candidates_2027_pending').doc(docId).set(rec, { merge: true });
    written += 1;
  }
  return written;
}
