import express from 'express';
import { getLive2027StateData, getAllPulseMeters } from './live2027.js';
import { getLeaderPulseLeaderboardData } from './leaders.js';

const router = express.Router();

// GET /api/live-state?state=uttar-pradesh&limit=5
// Combines live-2027 state data + leader pulse leaderboard + 2027 pulse meters in ONE cached request
router.get('/', async (req, res) => {
  const stateSlug = String(req.query.state || 'uttar-pradesh').trim().toLowerCase();
  const limit = Number(req.query.limit) || 5;

  try {
    const [stateData, leaderboard, meters] = await Promise.all([
      Promise.resolve(getLive2027StateData(stateSlug)),
      getLeaderPulseLeaderboardData(limit),
      getAllPulseMeters()
    ]);

    if (!stateData) {
      return res.status(404).json({ error: 'State not found in 2027 election scope' });
    }

    // Cache in browser for 60s, Vercel Edge CDN for 5m, serve stale up to 10m
    res.setHeader(
      'Cache-Control',
      'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
    );
    res.setHeader(
      'Vercel-CDN-Cache-Control',
      'public, s-maxage=300, stale-while-revalidate=600'
    );

    return res.status(200).json({
      state: stateData,
      leaderboard,
      meters
    });
  } catch (error) {
    console.error('Error in /api/live-state:', error);
    return res.status(500).json({ error: 'Failed to load live state data' });
  }
});

export default router;
