import express from 'express';
import { verifyAuthToken, requireAdmin } from '../middleware/auth.js';
import { getDbStats, resetDbStats } from '../utils/dbStats.js';

const router = express.Router();

// GET /api/admin/db-stats (local dev Firestore read/write tracker)
router.get('/db-stats', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Disabled in production' });
  }
  res.json(getDbStats());
});

// POST /api/admin/db-stats/reset (reset local dev counters)
router.post('/db-stats/reset', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Disabled in production' });
  }
  res.json(resetDbStats());
});

// GET /api/admin/stats
router.get('/stats', verifyAuthToken, requireAdmin, (req, res) => {
  res.json({
    totalUsers: 1420,
    totalPosts: 890,
    activePolls: 24,
    pendingModeration: 3
  });
});

// GET /api/admin/config
router.get('/config', (req, res) => {
  res.json({
    imagePostingEnabled: true,
    commentModerationEnabled: true,
    pollCreationEnabled: true,
    electionStates: ['MH', 'UP']
  });
});

export default router;
