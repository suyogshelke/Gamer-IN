import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import * as auth from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts - please try again in a few minutes' },
});

const strictPasswordValidator = (fieldName = 'password') =>
  body(fieldName).custom((val) => {
    const err = validatePasswordStrength(val);
    if (err) throw new Error(err);
    return true;
  });

const usernameRule = body('username')
  .isString()
  .trim()
  .isLength({ min: 3, max: 20 })
  .withMessage('Username must be 3-20 characters')
  .matches(/^[a-zA-Z0-9_]+$/)
  .withMessage('Letters, numbers and underscores only');

const displayNameRule = body('displayName')
  .isString()
  .trim()
  .isLength({ min: 1, max: 40 })
  .withMessage('Profile name is required (max 40 characters)');

const registerRules = [
  usernameRule,
  displayNameRule,
  body('email')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isEmail()
    .withMessage('Enter a valid email address')
    .normalizeEmail(),
  body('phone').optional({ values: 'falsy' }).isString().trim(),
  body('countryCode').optional({ values: 'falsy' }).isString().trim(),
  body('accountType').optional().isIn(['user', 'creator']).withMessage('Invalid account type'),
  strictPasswordValidator('password'),
];

const onboardingProfileRules = [
  usernameRule,
  displayNameRule,
  body('email')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isEmail()
    .withMessage('Enter a valid email address')
    .normalizeEmail(),
  body('phone').optional({ values: 'falsy' }).isString().trim(),
  body('countryCode').optional({ values: 'falsy' }).isString().trim(),
  body('accountType').optional().isIn(['user', 'creator']).withMessage('Invalid account type'),
  strictPasswordValidator('password'),
];

const loginRules = [
  body('identifier')
    .isString()
    .withMessage('Enter your email, username or mobile number')
    .trim()
    .notEmpty()
    .withMessage('Enter your email, username or mobile number'),
  body('password').isString().withMessage('Enter your password').notEmpty().withMessage('Enter your password'),
  body('countryCode').optional({ values: 'falsy' }).isString().trim(),
];

const passwordRules = [
  body('currentPassword').isString().notEmpty().withMessage('Enter your current password'),
  strictPasswordValidator('newPassword'),
];

const resetRules = [
  body('identifier').isString().trim().notEmpty().withMessage('Enter your username, email or mobile number'),
  body('otp').isString().trim().matches(/^\d{6}$/).withMessage('Enter the 6-digit OTP'),
  strictPasswordValidator('newPassword'),
];

const otpCodeRule = body('otp').isString().trim().matches(/^\d{6}$/).withMessage('Enter the 6-digit code');

// Provider capabilities
router.get('/providers', auth.getAuthProviders);
router.get('/check-username', auth.checkUsername);

// Classic Email/Username/Phone + Password auth
router.post('/register', authLimiter, registerRules, validate, auth.register);
router.post('/login', authLimiter, loginRules, validate, auth.login);
router.post('/logout', auth.logout);
router.get('/me', protect, auth.getMe);
router.put('/password', protect, passwordRules, validate, auth.changePassword);
router.post(
  '/forgot-password',
  authLimiter,
  auth.otpLimiter,
  [body('identifier').isString().trim().notEmpty().withMessage('Enter your email, username or mobile number')],
  validate,
  auth.forgotPassword
);
router.post('/reset-password', authLimiter, resetRules, validate, auth.resetPassword);

// Google OAuth 2.0 (GOauth)
router.get('/google', auth.googleRedirect);
router.get('/google/url', auth.getGoogleUrl);
router.get('/google/callback', auth.googleCallback);
router.post(
  '/google/exchange',
  authLimiter,
  [body('code').isString().trim().notEmpty().withMessage('Exchange code is required')],
  validate,
  auth.googleExchange
);
router.post('/google', authLimiter, auth.googleTokenLogin);

// Mobile number OTP sign-in & signup
router.post(
  '/phone/send-otp',
  authLimiter,
  auth.otpLimiter,
  [
    body('phone').isString().trim().notEmpty().withMessage('Enter your mobile number'),
    body('countryCode').optional({ values: 'falsy' }).isString().trim(),
  ],
  validate,
  auth.phoneSendOtp
);
router.post(
  '/phone/verify-otp',
  authLimiter,
  [
    body('phone').isString().trim().notEmpty().withMessage('Enter your mobile number'),
    body('countryCode').optional({ values: 'falsy' }).isString().trim(),
    otpCodeRule,
  ],
  validate,
  auth.phoneVerifyOtp
);

// Onboarding (compulsory credentials + skippable step persistence)
router.put('/onboarding/profile', protect, onboardingProfileRules, validate, auth.completeOnboardingProfile);
router.put(
  '/onboarding/step',
  protect,
  [
    body('step')
      .isString()
      .isIn(['profile_image', 'cover_image', 'verify', 'completed'])
      .withMessage('Invalid onboarding step'),
  ],
  validate,
  auth.updateOnboardingStep
);

// Account verification (email & mobile OTP, usable during onboarding or later in Settings)
router.post(
  '/verify/email/send',
  protect,
  auth.otpLimiter,
  [body('email').optional({ values: 'falsy' }).isString().trim().isEmail().withMessage('Valid email required')],
  validate,
  auth.sendEmailVerifyOtp
);
router.post(
  '/verify/email/confirm',
  protect,
  authLimiter,
  [body('email').optional({ values: 'falsy' }).isString().trim().isEmail().withMessage('Valid email required'), otpCodeRule],
  validate,
  auth.confirmEmailVerifyOtp
);
router.post(
  '/verify/phone/send',
  protect,
  auth.otpLimiter,
  [
    body('phone').optional({ values: 'falsy' }).isString().trim(),
    body('countryCode').optional({ values: 'falsy' }).isString().trim(),
  ],
  validate,
  auth.sendPhoneVerifyOtp
);
router.post(
  '/verify/phone/confirm',
  protect,
  authLimiter,
  [
    body('phone').optional({ values: 'falsy' }).isString().trim(),
    body('countryCode').optional({ values: 'falsy' }).isString().trim(),
    otpCodeRule,
  ],
  validate,
  auth.confirmPhoneVerifyOtp
);

export default router;
