import { Router } from 'express';
import { body } from 'express-validator';
import * as communities from '../controllers/communityController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

// Literal path before /:slug.
router.get('/mine', protect, communities.getMyCommunities);

router
  .route('/')
  .get(optionalAuth, communities.listCommunities)
  .post(
    protect,
    [
      body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Community name must be 2-60 characters'),
      body('type').isIn(['game', 'platform', 'genre']).withMessage('Type must be game, platform or genre'),
      body('description').optional().trim().isLength({ max: 1000 }).withMessage('Description is too long'),
    ],
    validate,
    communities.createCommunity
  );

router.get('/:slug', optionalAuth, communities.getCommunity);
router.get('/:slug/posts', optionalAuth, communities.getCommunityPosts);
router.get('/:slug/members', optionalAuth, communities.getCommunityMembers);

router
  .route('/:id/join')
  .post(protect, communities.joinCommunity)
  .delete(protect, communities.leaveCommunity);

export default router;
