import express from 'express';
import { db } from '../config/firebase.js';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { recordDbRead, recordCacheHit } from '../utils/dbStats.js';

const router = express.Router();

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REELS_CACHE_PATH = path.join(__dirname, '../data/reels_cache.json');
const LIVE_ELECTIONS_CACHE_PATH = path.join(__dirname, '../data/live_elections_cache.json');

const INSIGHTS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const LIVE_ELECTIONS_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
let insightsCache = null;
let insightsFetchedAt = 0;
let liveElectionsCache = null;
let liveElectionsFetchedAt = 0;
let liveElectionsInFlight = null;

function filterValidByElections(list = []) {
  return list.filter((item) => {
    const title = String(item?.title || '').toLowerCase();
    const type = String(item?.type || '').toUpperCase();
    const isBypoll = type.includes('BY') || title.includes('bypoll') || title.includes('by-election');
    if (!isBypoll) return false;
    const constName = String(item?.constituency || item?.title?.split(' ')[0] || '').toLowerCase();
    return Boolean(constName && constName !== 'unknown' && constName !== 'n/a');
  });
}

// Preload local snapshot on startup so live_elections costs 0 Firestore reads
try {
  if (fs.existsSync(LIVE_ELECTIONS_CACHE_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(LIVE_ELECTIONS_CACHE_PATH, 'utf8'));
    if (Array.isArray(parsed) && parsed.length > 0) {
      liveElectionsCache = parsed;
      liveElectionsFetchedAt = Date.now();
    }
  }
} catch {}

router.get('/', async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=3600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  if (insightsCache && (Date.now() - insightsFetchedAt) < INSIGHTS_CACHE_TTL_MS) {
    recordCacheHit('insights', 'GET /api/insights');
    return res.json(insightsCache);
  }

  try {
    const q = query(collection(db, 'insights'), orderBy('createdAt', 'desc'), limit(50));
    const snapshot = await getDocs(q);
    recordDbRead('insights', snapshot.docs.length || 1, 'GET /api/insights');
    const insights = [];
    snapshot.forEach(doc => {
      insights.push({ id: doc.id, ...doc.data() });
    });
    if (insights.length > 0) {
      insightsCache = insights;
      insightsFetchedAt = Date.now();
      return res.json(insights);
    }
  } catch (error) {
    console.warn("Firestore insights read error/quota:", error.message);
  }

  // Fallback to local reels cache
  try {
    if (fs.existsSync(REELS_CACHE_PATH)) {
      const cached = JSON.parse(fs.readFileSync(REELS_CACHE_PATH, 'utf8'));
      insightsCache = cached;
      insightsFetchedAt = Date.now();
      return res.json(cached);
    }
  } catch (fsErr) {
    console.warn("Error reading reels cache:", fsErr.message);
  }

  res.json([]);
});

router.get('/live-elections', async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && liveElectionsCache && (Date.now() - liveElectionsFetchedAt) < LIVE_ELECTIONS_TTL_MS) {
    recordCacheHit('live_elections', 'GET /api/insights/live-elections');
    return res.json(liveElectionsCache);
  }

  try {
    if (!liveElectionsInFlight) {
      liveElectionsInFlight = (async () => {
        const snapshot = await getDocs(collection(db, 'live_elections'));
        recordDbRead('live_elections', snapshot.docs.length || 1, 'GET /api/insights/live-elections');
        const all = [];
        snapshot.forEach(doc => {
          all.push({ id: doc.id, ...doc.data() });
        });
        const filtered = filterValidByElections(all);
        liveElectionsCache = filtered;
        liveElectionsFetchedAt = Date.now();
        try {
          fs.writeFileSync(LIVE_ELECTIONS_CACHE_PATH, JSON.stringify(filtered, null, 2));
        } catch {}
        return filtered;
      })().finally(() => {
        liveElectionsInFlight = null;
      });
    }
    const elections = await liveElectionsInFlight;
    res.json(elections);
  } catch (error) {
    console.error("Error fetching live elections:", error.message);
    if (liveElectionsCache) return res.json(liveElectionsCache);
    res.status(500).json({ error: 'Failed to fetch live elections' });
  }
});

export default router;
