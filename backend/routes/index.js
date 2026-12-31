import { Router } from 'express';
import authRoutes from './authRoutes.js';
import userRoutes from './userRoutes.js';
import postRoutes from './postRoutes.js';
import commentRoutes from './commentRoutes.js';
import gameRoutes from './gameRoutes.js';
import communityRoutes from './communityRoutes.js';
import achievementRoutes from './achievementRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import searchRoutes from './searchRoutes.js';
import reportRoutes from './reportRoutes.js';
import ownerRoutes from './ownerRoutes.js';
import squadRoutes from './squadRoutes.js';
import chatRoutes from './chatRoutes.js';

const router = Router();

/** Cheap health check - also handy for confirming the API is reachable. */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', service: 'GameRIN API', time: new Date().toISOString() },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/posts', postRoutes);
router.use('/comments', commentRoutes);
router.use('/games', gameRoutes);
router.use('/communities', communityRoutes);
router.use('/achievements', achievementRoutes);
router.use('/notifications', notificationRoutes);
router.use('/search', searchRoutes);
router.use('/reports', reportRoutes);
router.use('/owner', ownerRoutes);
router.use('/squads', squadRoutes);
router.use('/chats', chatRoutes);

export default router;
