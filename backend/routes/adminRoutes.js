import { Router } from 'express';
import { body } from 'express-validator';
import * as admin from '../controllers/moderationController.js';
import { protect, requireRole } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

// Every admin route requires a signed-in admin. requireRole also guards
// against a valid non-admin token poking at moderation endpoints.
router.use(protect, requireRole('admin'));

// --- Moderation queue ------------------------------------------------------
router.get('/reports', admin.listReports);
router.put(
  '/reports/:id',
  [body('action').isIn(['dismiss', 'delete_post', 'restore_post']).withMessage('Unknown action')],
  validate,
  admin.resolveReport
);

// --- Users -----------------------------------------------------------------
router.get('/users', admin.adminListUsers);
router.put(
  '/users/:id/suspend',
  [body('reason').optional().isIn(['spam', 'harassment', 'hate', 'sexual content', 'other'])],
  validate,
  admin.suspendUser
);
router.put('/users/:id/unsuspend', admin.unsuspendUser);

export default router;
