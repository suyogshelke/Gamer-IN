import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import * as auth from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();

// Slow down credential stuffing without getting in a real user's way.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts - please try again in a few minutes' },
});

const registerRules = [
  body('username')
    .trim()
    .isLength({ min: 3, max: 20 })
    .withMessage('Username must be 3-20 characters')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Letters, numbers and underscores only'),
  body('email').trim().isEmail().withMessage('Enter a valid email address').normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/[a-zA-Z]/)
    .withMessage('Password must contain at least one letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
  body('displayName').optional().trim().isLength({ max: 40 }).withMessage('Display name is too long'),
];

const loginRules = [
  body('identifier').trim().notEmpty().withMessage('Enter your username or email'),
  body('password').notEmpty().withMessage('Enter your password'),
];

const passwordRules = [
  body('currentPassword').notEmpty().withMessage('Enter your current password'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters')
    .matches(/[a-zA-Z]/)
    .withMessage('Password must contain at least one letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
];

const resetRules = [
  body('identifier').trim().notEmpty().withMessage('Enter your username or email'),
  body('otp').trim().notEmpty().withMessage('Enter the OTP'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters')
    .matches(/[a-zA-Z]/)
    .withMessage('Password must contain at least one letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
];

router.post('/register', authLimiter, registerRules, validate, auth.register);
router.post('/login', authLimiter, loginRules, validate, auth.login);
router.post('/logout', auth.logout);
router.get('/me', protect, auth.getMe);
router.put('/password', protect, passwordRules, validate, auth.changePassword);
router.get('/check-username', auth.checkUsername);
router.post('/forgot-password', authLimiter, auth.otpLimiter, [body('identifier').trim().notEmpty().withMessage('Enter your username or email')], validate, auth.forgotPassword);
router.post('/reset-password', authLimiter, resetRules, validate, auth.resetPassword);

export default router;
