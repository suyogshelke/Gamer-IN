import { Router } from 'express';
import { body } from 'express-validator';
import * as games from '../controllers/gameController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import protectOwner from '../middleware/ownerAuth.js';
import validate from '../middleware/validate.js';

const router = Router();

// Literal paths first so they aren't swallowed by /:slug.
router.get('/meta', games.getMeta);
router.get('/trending', games.getTrendingGames);

router
  .route('/')
  .get(games.listGames)
  .post(
    protect,
    [body('title').trim().isLength({ min: 1, max: 120 }).withMessage('Game title is required')],
    validate,
    games.createGame
  );

router.get('/:slug', optionalAuth, games.getGame);
router.get('/:slug/posts', optionalAuth, games.getGamePosts);
router.put('/:slug', protectOwner, games.updateGame);

export default router;
