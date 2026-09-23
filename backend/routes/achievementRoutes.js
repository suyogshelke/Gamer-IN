import { Router } from 'express';
import * as achievements from '../controllers/achievementController.js';
import { protect, optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, achievements.listAchievements);
router.get('/me', protect, achievements.getMyAchievements);
router.post('/sync', protect, achievements.syncMyAchievements);
router.get('/:key', optionalAuth, achievements.getAchievement);

export default router;
