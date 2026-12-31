import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import {
  getSquads,
  getSquad,
  getConnections,
  createSquad,
  updateSquadLobby,
  toggleReady,
  kickFromSquad,
  inviteToSquad,
  joinSquad,
  leaveSquad,
  closeSquad,
  getSquadMessages,
  postSquadMessage,
} from '../controllers/squadController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

const squadChatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Slow down a little - squad chat limit reached' },
});

router.get('/', optionalAuth, getSquads);
router.get('/connections', protect, getConnections);
router.get('/:id', protect, getSquad);
router.post('/', protect, createSquad);
router.put('/:id/lobby', protect, updateSquadLobby);
router.post('/:id/ready', protect, toggleReady);
router.post('/:id/kick/:targetUserId', protect, kickFromSquad);
router.post('/:id/invite', protect, inviteToSquad);
router.post('/:id/join', protect, joinSquad);
router.post('/:id/leave', protect, leaveSquad);
router.delete('/:id', protect, closeSquad);

router.get('/:id/messages', protect, getSquadMessages);
router.post(
  '/:id/messages',
  protect,
  squadChatLimiter,
  [body('content').isString().trim().isLength({ min: 1, max: 1000 }).withMessage('Enter a message (1-1000 chars)')],
  validate,
  postSquadMessage
);

export default router;
