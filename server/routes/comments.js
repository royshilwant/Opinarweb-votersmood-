import express from 'express';
import { db } from '../config/firebase.js';
import { collection, addDoc, getDocs, doc, deleteDoc, updateDoc, query, where, increment } from 'firebase/firestore';
import { verifyAuthToken, requireAuth } from '../middleware/auth.js';
import { trackUserActivity } from './auth.js';
import { recordDbRead, recordDbWrite, recordCacheHit } from '../utils/dbStats.js';

const router = express.Router();

let IN_MEMORY_COMMENTS = [];
const COMMENTS_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes per post
const commentsFetchedAt = new Map();

// GET /api/comments?postId=... - Temporarily paused (0 Firestore reads)
router.get('/', async (req, res) => {
  res.json([]);
});

// POST /api/comments - Create comment or reply in Cloud Firestore DB
router.post('/', verifyAuthToken, requireAuth, async (req, res) => {
  const { postId, parentId, content } = req.body;

  if (!postId || !content || typeof content !== 'string' || content.trim() === '') {
    return res.status(400).json({ error: 'Post ID and content are required' });
  }

  const maxChars = parentId ? 50 : 500;
  if (content.length > maxChars) {
    return res.status(400).json({ 
      error: `Comment exceeds character limit. Top-level insights allow max 500 chars, sub-comment replies allow max 50 chars.` 
    });
  }

  // Track daily user activity & check 7-day streak verification
  const streakInfo = await trackUserActivity(req.user.email, req.user.uid);
  const isVerified = streakInfo ? streakInfo.isVerifiedStreak : false;

  const newComment = {
    postId,
    parentId: parentId || null,
    content: content.trim(),
    authorId: req.user.uid,
    authorName: req.user.name || req.user.displayName || req.user.email?.split('@')[0].toUpperCase() || 'VERIFIED CITIZEN',
    authorAvatar: req.user.avatarUrl || req.user.photoURL || `https://api.dicebear.com/10.x/avataaars/svg?seed=${req.user.uid || 'voter'}`,
    isVerified: isVerified,
    isApproved: true,
    agreeCount: 0,
    funnyCount: 0,
    createdAt: Date.now(),
  };

  try {
    if (db) {
      const docRef = await addDoc(collection(db, 'comments'), newComment);
      console.log(`🔥 Firestore DB: Successfully saved comment to database [ID: ${docRef.id}] (isVerified: ${isVerified})`);
      
      // Atomically increment commentCount on post
      try {
        await updateDoc(doc(db, 'posts', postId), {
          commentCount: increment(1)
        });
      } catch (e) {}

      const savedComment = { id: docRef.id, ...newComment };
      IN_MEMORY_COMMENTS.push(savedComment);
      commentsFetchedAt.set(postId, Date.now());
      return res.status(201).json(savedComment);
    }

    const mockComment = { id: 'comment-' + Date.now(), ...newComment };
    IN_MEMORY_COMMENTS.push(mockComment);
    res.status(201).json(mockComment);
  } catch (error) {
    console.error('⚠️ Firestore comment write error:', error);
    const mockComment = { id: 'comment-' + Date.now(), ...newComment };
    IN_MEMORY_COMMENTS.push(mockComment);
    res.status(201).json(mockComment);
  }
});

// DELETE /api/comments/:id - Delete comment from Cloud Firestore DB
router.delete('/:id', verifyAuthToken, requireAuth, async (req, res) => {
  const id = req.params.id;
  try {
    if (db) {
      await deleteDoc(doc(db, 'comments', id));
      console.log(`🔥 Firestore DB: Deleted comment [ID: ${id}]`);
    }
    IN_MEMORY_COMMENTS = IN_MEMORY_COMMENTS.filter(c => c.id !== id);
    res.json({ success: true, id });
  } catch (e) {
    IN_MEMORY_COMMENTS = IN_MEMORY_COMMENTS.filter(c => c.id !== id);
    res.json({ success: true, id });
  }
});

export default router;
