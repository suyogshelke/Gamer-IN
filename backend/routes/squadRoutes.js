import { Router } from 'express';
import {
  getSquads,
  getConnections,
  createSquad,
  inviteToSquad,
  joinSquad,
  leaveSquad,
  closeSquad,
} from '../controllers/squadController.js';
import { protect, optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, getSquads);
router.get('/connections', protect, getConnections);
router.post('/', protect, createSquad);
router.post('/:id/invite', protect, inviteToSquad);
router.post('/:id/join', protect, joinSquad);
router.post('/:id/leave', protect, leaveSquad);
router.delete('/:id', protect, closeSquad);

export default router;
