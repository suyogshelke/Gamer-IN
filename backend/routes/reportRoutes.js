import { Router } from 'express';
import { body } from 'express-validator';
import * as reports from '../controllers/moderationController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

const reportRules = [
  body('postId').notEmpty().withMessage('A post id is required'),
  body('reason')
    .isIn(['spam', 'harassment', 'hate', 'violence', 'sexual', 'misinformation', 'other'])
    .withMessage('Pick a reason for the report'),
  body('details').optional().trim().isLength({ max: 500 }).withMessage('Details are too long'),
];

// Any signed-in gamer can file a report. Rate limit keeps report bombing down;
// the unique (reporter, post) index handles the rest.
router.post(
  '/',
  protect,
  [body('postId').notEmpty(), body('reason').notEmpty()],
  validate,
  reports.createReport
);

export default router;
