import { Router } from 'express';
import * as search from '../controllers/searchController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, search.search);
router.get('/explore', optionalAuth, search.explore);
router.get('/tags/:tag', optionalAuth, search.getPostsByTag);

export default router;
