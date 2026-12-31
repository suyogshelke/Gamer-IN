import { Router } from 'express';
import { body } from 'express-validator';
import * as reports from '../controllers/moderationController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { REPORT_REASONS } from '../utils/constants.js';

const router = Router();

const reportRules = [
  body('postId').isString().trim().notEmpty().withMessage('A post id is required'),
  body('reason').isString().isIn(REPORT_REASONS).withMessage('Pick a reason for the report'),
  body('details').optional().isString().trim().isLength({ max: 500 }).withMessage('Details are too long'),
];

// Any signed-in gamer can file a report. Rate limit keeps report bombing down;
// the unique (reporter, post) index handles the rest.
router.post('/', protect, reportRules, validate, reports.createReport);

export default router;
