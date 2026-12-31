import { Router } from 'express';
import { body } from 'express-validator';
import * as admin from '../controllers/moderationController.js';
import { protect, requireRole } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { SUSPENSION_REASONS, USER_ROLES } from '../utils/constants.js';

const router = Router();

// Every admin route requires a signed-in admin. requireRole also guards
// against a valid non-admin token poking at moderation endpoints.
router.use(protect, requireRole('admin'));

// --- Dashboard stats & audit trail ----------------------------------------
router.get('/stats', admin.getModerationStats);
router.get('/logs', admin.listModerationLogs);

// --- Moderation queue (reports) -------------------------------------------
router.get('/reports', admin.listReports);
router.put(
  '/reports/:id',
  [
    body('action')
      .isString()
      .isIn(['dismiss', 'hide_post', 'restore_post', 'delete_post'])
      .withMessage('Unknown action'),
    body('note').optional().isString().trim().isLength({ max: 500 }),
  ],
  validate,
  admin.resolveReport
);

// --- Content moderation (posts) -------------------------------------------
router.get('/posts', admin.listAdminPosts);
router.put(
  '/posts/:id/visibility',
  [
    body('isHidden').isBoolean().withMessage('isHidden must be true or false'),
    body('note').optional().isString().trim().isLength({ max: 500 }),
  ],
  validate,
  admin.togglePostVisibility
);
router.delete('/posts/:id', admin.deletePostByAdmin);

// --- User management ------------------------------------------------------
router.get('/users', admin.adminListUsers);
router.put(
  '/users/:id/suspend',
  [
    body('reason').optional().isString().isIn(SUSPENSION_REASONS).withMessage('Invalid reason'),
    body('note').optional().isString().trim().isLength({ max: 300 }),
  ],
  validate,
  admin.suspendUser
);
router.put('/users/:id/unsuspend', admin.unsuspendUser);
router.put(
  '/users/:id/role',
  [
    body('role').optional().isString().isIn(USER_ROLES).withMessage('Invalid role'),
    body('isCreator').optional().isBoolean().withMessage('isCreator must be boolean'),
  ],
  validate,
  admin.updateUserRole
);

// --- Squads moderation ----------------------------------------------------
router.get('/squads', admin.listAdminSquads);
router.delete('/squads/:id', admin.closeSquadByAdmin);

export default router;
