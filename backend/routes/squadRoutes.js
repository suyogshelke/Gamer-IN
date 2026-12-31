import { Router } from 'express';
import { getSquads, createSquad, joinSquad, leaveSquad } from '../controllers/squadController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.route('/')
  .get(getSquads)
  .post(protect, createSquad);

router.post('/:id/join', protect, joinSquad);
router.post('/:id/leave', protect, leaveSquad);

export default router;
