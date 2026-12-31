import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import * as ownerAuth from '../controllers/ownerAuthController.js';
import * as mod from '../controllers/moderationController.js';
import protectOwner from '../middleware/ownerAuth.js';
import validate from '../middleware/validate.js';
import { SUSPENSION_REASONS } from '../utils/constants.js';

const router = Router();

const ownerLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many owner login attempts - try again later' },
});

router.post(
  '/login',
  ownerLoginLimiter,
  [
    body('username').isString().trim().notEmpty().withMessage('Enter owner username'),
    body('password').isString().notEmpty().withMessage('Enter owner password'),
  ],
  validate,
  ownerAuth.ownerLogin
);

// Everything below requires a valid Owner-scoped JWT.
router.use(protectOwner);

router.get('/me', ownerAuth.getOwnerMe);
router.post('/logout', ownerAuth.ownerLogout);
router.put(
  '/password',
  [
    body('currentPassword').isString().notEmpty().withMessage('Enter your current password'),
    body('newPassword')
      .isString()
      .isLength({ min: 8 })
      .withMessage('New password must be at least 8 characters')
      .matches(/[a-zA-Z]/)
      .withMessage('Password must contain at least one letter')
      .matches(/[0-9]/)
      .withMessage('Password must contain at least one number'),
  ],
  validate,
  ownerAuth.changeOwnerPassword
);

// --- Dashboard stats & audit trail ----------------------------------------
router.get('/stats', mod.getModerationStats);
router.get('/logs', mod.listModerationLogs);

// --- Reports queue --------------------------------------------------------
router.get('/reports', mod.listReports);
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
  mod.resolveReport
);

// --- Content moderation ---------------------------------------------------
router.get('/posts', mod.listAdminPosts);
router.put(
  '/posts/:id/visibility',
  [
    body('isHidden').isBoolean().withMessage('isHidden must be true or false'),
    body('note').optional().isString().trim().isLength({ max: 500 }),
  ],
  validate,
  mod.togglePostVisibility
);
router.delete('/posts/:id', mod.deletePostByAdmin);

// --- User management ------------------------------------------------------
router.get('/users', mod.adminListUsers);
router.put(
  '/users/:id/suspend',
  [
    body('reason').optional().isString().isIn(SUSPENSION_REASONS).withMessage('Invalid reason'),
    body('note').optional().isString().trim().isLength({ max: 300 }),
  ],
  validate,
  mod.suspendUser
);
router.put('/users/:id/unsuspend', mod.unsuspendUser);
router.put(
  '/users/:id/role',
  [
    body('role').optional().isString().isIn(['user', 'creator']).withMessage('Invalid role'),
    body('isCreator').optional().isBoolean().withMessage('isCreator must be boolean'),
  ],
  validate,
  mod.updateUserRole
);

// --- Squads moderation ----------------------------------------------------
router.get('/squads', mod.listAdminSquads);
router.delete('/squads/:id', mod.closeSquadByAdmin);

export default router;
