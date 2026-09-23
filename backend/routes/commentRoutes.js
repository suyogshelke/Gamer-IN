import { Router } from 'express';
import { body } from 'express-validator';
import * as comments from '../controllers/commentController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

router
  .route('/:id')
  .put(
    protect,
    [body('content').trim().isLength({ min: 1, max: 1000 }).withMessage('Comment must be 1-1000 characters')],
    validate,
    comments.updateComment
  )
  .delete(protect, comments.deleteComment);

router.route('/:id/like').post(protect, comments.likeComment).delete(protect, comments.unlikeComment);

export default router;
