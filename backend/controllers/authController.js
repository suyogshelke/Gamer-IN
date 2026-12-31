import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User, OtpChallenge, OAuthExchange } from '../models/index.js';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { generateUniqueGamerId } from '../utils/gamerId.js';
import { escapeRegex } from '../utils/text.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';
import { invalidateUserSearchCache } from '../services/userSearchService.js';
import {
  generateTotpSecret,
  buildOtpAuthUri,
  verifyTotpCode,
  hashBackupCode,
  generateBackupCodes,
} from '../services/totpService.js';
import {
  sendPasswordResetOtp,
  sendAccountVerificationOtp,
  isEmailConfigured,
} from '../services/emailService.js';
import {
  isGoogleOAuthConfigured,
  resolveAllowedReturnOrigin,
  resolveCallbackUrl,
  verifyOAuthStateToken,
  generateGoogleAuthUrl,
  exchangeGoogleAuthCode,
  verifyGoogleIdToken,
} from '../services/googleOAuthService.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 25 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function constantTimeHexEqual(aHex, bHex) {
  const a = Buffer.from(String(aHex || ''), 'hex');
  const b = Buffer.from(String(bHex || ''), 'hex');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function assertAccountActive(user) {
  if (user.isSuspended) {
    throw ApiError.forbidden(
      `Your account is suspended${user.suspensionReason ? ` (${user.suspensionReason})` : ''}. Contact support if you think this is a mistake.`
    );
  }
}

async function createAndDispatchEmailOtp({ target, userId = null, displayName = '' }) {
  const existing = await OtpChallenge.findOne({
    channel: 'email',
    purpose: 'verify_email',
    target,
  }).sort({ lastSentAt: -1 });

  if (existing && Date.now() - existing.lastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt.getTime())) / 1000);
    throw new ApiError(429, `Please wait ${waitSec}s before requesting another code`);
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  await OtpChallenge.deleteMany({ channel: 'email', purpose: 'verify_email', target });
  await OtpChallenge.create({
    channel: 'email',
    purpose: 'verify_email',
    target,
    userId,
    codeHash: sha256(otp),
    attempts: 0,
    lastSentAt: new Date(),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  const sent = await sendAccountVerificationOtp(target, displayName, otp);
  return { delivered: sent, providerConfigured: isEmailConfigured() };
}

async function verifyAndConsumeEmailOtp({ target, otp }) {
  const challenge = await OtpChallenge.findOne({
    channel: 'email',
    purpose: 'verify_email',
    target,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!challenge) {
    throw ApiError.badRequest('Invalid or expired verification code');
  }

  const candidateHash = sha256(String(otp || '').trim());
  if (!constantTimeHexEqual(challenge.codeHash, candidateHash)) {
    challenge.attempts += 1;
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      await challenge.deleteOne();
    } else {
      await challenge.save();
    }
    throw ApiError.badRequest('Invalid or expired verification code');
  }

  await challenge.deleteOne();
  return challenge;
}

async function findOrCreateGoogleUser(profile) {
  let user = await User.findOne({
    $or: [{ googleId: profile.googleId }, { email: profile.email }],
  }).select('+password +googleId');

  if (user) {
    assertAccountActive(user);
    if (!user.googleId) user.googleId = profile.googleId;
    if (!user.email) user.email = profile.email;
    user.emailVerified = true;
    const providers = new Set(user.authProviders || []);
    providers.add('google');
    user.authProviders = [...providers];
    user.lastActiveAt = new Date();
    await user.save({ validateBeforeSave: false });
    return { user, isNewUser: !user.onboardingCompleted };
  }

  user = await User.create({
    googleId: profile.googleId,
    email: profile.email,
    emailVerified: true,
    displayName: profile.displayName || '',
    authProviders: ['google'],
    onboardingCompleted: false,
    onboardingStep: 'credentials',
    lastActiveAt: new Date(),
  });

  return { user, isNewUser: true };
}

/** GET /api/auth/providers */
export const getAuthProviders = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      googleConfigured: isGoogleOAuthConfigured(),
      emailConfigured: isEmailConfigured(),
    },
  });
});

/**
 * POST /api/auth/register
 * Registers a user or creator with compulsory credentials (email, username,
 * password, profile name) and stores the record in MongoDB at once.
 */
export const register = asyncHandler(async (req, res) => {
  const { username, email, password, displayName, accountType, platforms } = req.body;

  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanDisplayName = String(displayName || '').trim();

  if (!cleanDisplayName) {
    throw ApiError.badRequest('Profile name is required', { displayName: 'Profile name is required' });
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) throw ApiError.badRequest(pwErr, { password: pwErr });

  const existing = await User.findOne({
    $or: [{ username: cleanUsername }, { email: cleanEmail }],
  })
    .select('username email')
    .lean();

  if (existing) {
    if (existing.username === cleanUsername) {
      throw ApiError.conflict('That username is already taken');
    }
    throw ApiError.conflict('An account with that email already exists');
  }

  const isCreator = accountType === 'creator';
  const gamerId = await generateUniqueGamerId(User, cleanUsername);

  const user = await User.create({
    username: cleanUsername,
    email: cleanEmail,
    password,
    displayName: cleanDisplayName,
    gamerId,
    role: isCreator ? 'creator' : 'user',
    isCreator,
    authProviders: ['local'],
    onboardingCompleted: true,
    onboardingStep: 'profile_image',
    platforms: Array.isArray(platforms) ? platforms : [],
  });
  invalidateUserSearchCache();

  const token = signToken(user);
  res.status(201).json({
    success: true,
    data: { user: user.toPrivateJSON(), token },
  });
});

/**
 * POST /api/auth/login
 * Accepts email or username alongside password.
 */
async function consumeSecondFactor(user, rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return false;
  if (verifyTotpCode(user.totpSecret, code)) return true;

  const hashed = hashBackupCode(code);
  const idx = (user.totpBackupCodes || []).indexOf(hashed);
  if (idx >= 0) {
    user.totpBackupCodes.splice(idx, 1);
    return true;
  }
  return false;
}

export const login = asyncHandler(async (req, res) => {
  const { identifier, password, totpCode } = req.body;
  const key = String(identifier || '').trim();

  const user = await User.findOne({
    $or: [
      { email: key.toLowerCase() },
      { username: new RegExp(`^${escapeRegex(key)}$`, 'i') },
    ],
  }).select('+password +totpSecret +totpBackupCodes');

  if (!user) throw ApiError.unauthorized('Incorrect username/email or password');

  if (!user.password) {
    throw ApiError.unauthorized(
      'This Google account has not finished setting a password yet. Sign in with Google to finish setup.'
    );
  }

  const match = await user.comparePassword(password);
  if (!match) throw ApiError.unauthorized('Incorrect username/email or password');

  assertAccountActive(user);

  if (user.totpEnabled) {
    if (!totpCode) {
      const challengeToken = jwt.sign(
        { sub: String(user._id), purpose: 'login_2fa', tv: user.tokenVersion ?? 0 },
        env.jwtSecret,
        { expiresIn: '5m', algorithm: 'HS256' }
      );
      return res.json({
        success: true,
        data: { requires2fa: true, challengeToken },
      });
    }
    const ok = await consumeSecondFactor(user, totpCode);
    if (!ok) throw ApiError.unauthorized('Invalid authenticator or backup code');
  }

  user.lastActiveAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  res.json({ success: true, data: { user: user.toPrivateJSON(), token } });
});

/** POST /api/auth/login/2fa */
export const verifyLogin2fa = asyncHandler(async (req, res) => {
  const { challengeToken, code } = req.body;
  if (!challengeToken || !code) throw ApiError.badRequest('Challenge token and 2FA code are required');

  let payload;
  try {
    payload = jwt.verify(String(challengeToken), env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw ApiError.unauthorized('2FA challenge expired — please sign in again');
  }
  if (payload?.purpose !== 'login_2fa' || !payload?.sub) {
    throw ApiError.unauthorized('Invalid 2FA challenge');
  }

  const user = await User.findById(payload.sub).select('+password +totpSecret +totpBackupCodes');
  if (!user) throw ApiError.unauthorized('Account not found');
  assertAccountActive(user);
  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Session invalidated — please sign in again');
  }

  const ok = await consumeSecondFactor(user, code);
  if (!ok) throw ApiError.unauthorized('Invalid authenticator or backup code');

  user.lastActiveAt = new Date();
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, data: { user: user.toPrivateJSON(), token: signToken(user) } });
});

/** GET /api/auth/google/url?origin=... */
export const getGoogleUrl = asyncHandler(async (req, res) => {
  const returnOrigin = resolveAllowedReturnOrigin(req.query.origin || req.headers.origin, req);
  const callbackUrl = resolveCallbackUrl(req);
  const url = generateGoogleAuthUrl({ returnOrigin, callbackUrl });
  res.json({ success: true, data: { url } });
});

/** GET /api/auth/google */
export const googleRedirect = asyncHandler(async (req, res) => {
  const returnOrigin = resolveAllowedReturnOrigin(req.query.origin || req.headers.origin, req);
  if (!isGoogleOAuthConfigured()) {
    return res.redirect(
      `${returnOrigin}/auth/google/callback?error=${encodeURIComponent(
        'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env.'
      )}`
    );
  }
  const callbackUrl = resolveCallbackUrl(req);
  const url = generateGoogleAuthUrl({ returnOrigin, callbackUrl });
  res.redirect(url);
});

/** GET /api/auth/google/callback */
export const googleCallback = asyncHandler(async (req, res) => {
  let statePayload = null;
  try {
    statePayload = verifyOAuthStateToken(req.query.state);
  } catch {
    const fallbackOrigin = resolveAllowedReturnOrigin(null, req);
    return res.redirect(
      `${fallbackOrigin}/auth/google/callback?error=${encodeURIComponent(
        'Google sign-in session expired or invalid'
      )}`
    );
  }

  const returnOrigin = resolveAllowedReturnOrigin(statePayload.returnOrigin, req);
  if (req.query.error || !req.query.code) {
    return res.redirect(
      `${returnOrigin}/auth/google/callback?error=${encodeURIComponent(
        'Google sign-in was cancelled or denied'
      )}`
    );
  }

  try {
    const profile = await exchangeGoogleAuthCode(String(req.query.code), statePayload.callbackUrl);
    const { user, isNewUser } = await findOrCreateGoogleUser(profile);

    const rawCode = crypto.randomBytes(24).toString('hex');
    await OAuthExchange.create({
      codeHash: sha256(rawCode),
      userId: user._id,
      isNewUser,
      expiresAt: new Date(Date.now() + 60 * 1000),
    });

    res.redirect(`${returnOrigin}/auth/google/callback?code=${encodeURIComponent(rawCode)}`);
  } catch (err) {
    res.redirect(
      `${returnOrigin}/auth/google/callback?error=${encodeURIComponent(
        err.message || 'Google authentication failed'
      )}`
    );
  }
});

/** POST /api/auth/google/exchange */
export const googleExchange = asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').trim();
  if (!code) throw ApiError.badRequest('Missing Google exchange code');

  const record = await OAuthExchange.findOneAndDelete({
    codeHash: sha256(code),
    expiresAt: { $gt: new Date() },
  });
  if (!record) {
    throw ApiError.badRequest('Google sign-in link has expired — please try again');
  }

  const user = await User.findById(record.userId).select('+password');
  if (!user) throw ApiError.unauthorized('User record not found');
  assertAccountActive(user);

  const token = signToken(user);
  res.json({
    success: true,
    data: { user: user.toPrivateJSON(), token, isNewUser: record.isNewUser },
  });
});

/** POST /api/auth/google - verify a direct Google Sign-In ID token */
export const googleTokenLogin = asyncHandler(async (req, res) => {
  const idToken = String(req.body.idToken || req.body.credential || '').trim();
  if (!idToken) throw ApiError.badRequest('Google identity token is required');

  const profile = await verifyGoogleIdToken(idToken);
  const { user, isNewUser } = await findOrCreateGoogleUser(profile);
  const token = signToken(user);

  res.json({
    success: true,
    data: { user: user.toPrivateJSON(), token, isNewUser },
  });
});

/**
 * PUT /api/auth/onboarding/profile
 * Completes the mandatory setup steps (username, password, profile name) for
 * accounts created via Google Sign-In, persisting directly to MongoDB.
 */
export const completeOnboardingProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+password +googleId');
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  if (user.onboardingCompleted) {
    throw ApiError.conflict('Account setup is already completed');
  }

  const { username, password, displayName, accountType } = req.body;
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanDisplayName = String(displayName || '').trim();

  if (!cleanDisplayName) {
    throw ApiError.badRequest('Profile name is required', { displayName: 'Profile name is required' });
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) throw ApiError.badRequest(pwErr, { password: pwErr });

  const clash = await User.findOne({ username: cleanUsername, _id: { $ne: user._id } })
    .select('username')
    .lean();
  if (clash) throw ApiError.conflict('That username is already taken');

  user.username = cleanUsername;
  user.displayName = cleanDisplayName;
  user.password = password;

  if (!user.gamerId) {
    user.gamerId = await generateUniqueGamerId(User, cleanUsername);
  }
  const isCreator = accountType === 'creator';
  user.role = isCreator ? 'creator' : 'user';
  user.isCreator = isCreator;

  const providers = new Set(user.authProviders || []);
  providers.add('local');
  user.authProviders = [...providers];
  user.onboardingCompleted = true;
  user.onboardingStep = 'profile_image';

  await user.save();
  invalidateUserSearchCache();
  const refreshed = await User.findById(user._id).select('+password');
  const token = signToken(refreshed);

  res.json({
    success: true,
    data: { user: refreshed.toPrivateJSON(), token },
  });
});

/** PUT /api/auth/onboarding/step - persists skip/completion of optional onboarding steps. */
export const updateOnboardingStep = asyncHandler(async (req, res) => {
  const { step } = req.body;
  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  if (!user.onboardingCompleted) {
    throw ApiError.badRequest('Complete required profile credentials first');
  }

  user.onboardingStep = step;
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, data: { user: user.toPrivateJSON() } });
});

/** POST /api/auth/verify/email/send */
export const sendEmailVerifyOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  const targetEmail = String(req.body.email || user.email || '').trim().toLowerCase();
  if (!targetEmail || !/^\S+@\S+\.\S+$/.test(targetEmail)) {
    throw ApiError.badRequest('Enter a valid email address', { email: 'Enter a valid email address' });
  }

  const taken = await User.exists({ email: targetEmail, _id: { $ne: user._id } });
  if (taken) throw ApiError.conflict('Another account already uses that email');

  const { providerConfigured } = await createAndDispatchEmailOtp({
    target: targetEmail,
    userId: user._id,
    displayName: user.displayName || user.username,
  });

  res.json({
    success: true,
    data: {
      email: targetEmail,
      emailConfigured: providerConfigured,
      message: providerConfigured
        ? `Verification code sent to ${targetEmail}`
        : `SMTP is not configured — check the backend server console for the verification code sent to ${targetEmail}`,
    },
  });
});

/** POST /api/auth/verify/email/confirm */
export const confirmEmailVerifyOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  const targetEmail = String(req.body.email || user.email || '').trim().toLowerCase();
  if (!targetEmail || !/^\S+@\S+\.\S+$/.test(targetEmail)) {
    throw ApiError.badRequest('Enter a valid email address');
  }

  await verifyAndConsumeEmailOtp({
    target: targetEmail,
    otp: req.body.otp,
  });

  const taken = await User.exists({ email: targetEmail, _id: { $ne: user._id } });
  if (taken) throw ApiError.conflict('Another account already uses that email');

  user.email = targetEmail;
  user.emailVerified = true;
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, data: { user: user.toPrivateJSON() } });
});

/** POST /api/auth/logout */
export const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { message: 'Signed out' } });
});

/** POST /api/auth/logout-all - Revoke every active JWT/Socket session cleanly via tokenVersion. */
export const logoutAllDevices = asyncHandler(async (req, res) => {
  const includeSelf = Boolean(req.body?.includeSelf);
  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();

  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ validateBeforeSave: false });

  if (includeSelf) {
    return res.json({ success: true, data: { signedOutAll: true } });
  }
  const token = signToken(user);
  res.json({ success: true, data: { signedOutOthers: true, token, user: user.toPrivateJSON() } });
});

/** POST /api/auth/2fa/setup */
export const setupTotp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+totpPendingSecret');
  if (!user) throw ApiError.unauthorized();
  if (user.totpEnabled) throw ApiError.badRequest('Two-factor authentication is already enabled');

  const secret = generateTotpSecret();
  user.totpPendingSecret = secret;
  await user.save({ validateBeforeSave: false });

  const otpauthUrl = buildOtpAuthUri({
    secret,
    accountName: user.email || user.username,
    issuer: 'GameRIN',
  });
  res.json({ success: true, data: { secret, otpauthUrl } });
});

/** POST /api/auth/2fa/verify */
export const enableTotp = asyncHandler(async (req, res) => {
  const code = String(req.body?.code || '').trim();
  const user = await User.findById(req.userId).select('+password +totpPendingSecret +totpSecret +totpBackupCodes');
  if (!user) throw ApiError.unauthorized();
  if (!user.totpPendingSecret) throw ApiError.badRequest('Start 2FA setup first');

  if (!verifyTotpCode(user.totpPendingSecret, code)) {
    throw ApiError.badRequest('Invalid 6-digit authenticator code');
  }

  const { plain, hashed } = generateBackupCodes(8);
  user.totpSecret = user.totpPendingSecret;
  user.totpPendingSecret = '';
  user.totpEnabled = true;
  user.totpBackupCodes = hashed;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: {
      totpEnabled: true,
      backupCodes: plain,
      token: signToken(user),
      user: user.toPrivateJSON(),
    },
  });
});

/** POST /api/auth/2fa/disable */
export const disableTotp = asyncHandler(async (req, res) => {
  const { password = '', code = '' } = req.body;
  const user = await User.findById(req.userId).select('+password +totpSecret +totpPendingSecret +totpBackupCodes');
  if (!user) throw ApiError.unauthorized();
  if (!user.totpEnabled) throw ApiError.badRequest('Two-factor authentication is not enabled');

  if (user.password) {
    const pwMatch = await user.comparePassword(String(password));
    if (!pwMatch) throw ApiError.unauthorized('Current password is incorrect');
  }

  const ok = await consumeSecondFactor(user, code);
  if (!ok) throw ApiError.badRequest('Enter a valid 6-digit authenticator or backup code');

  user.totpEnabled = false;
  user.totpSecret = '';
  user.totpPendingSecret = '';
  user.totpBackupCodes = [];
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: {
      totpEnabled: false,
      token: signToken(user),
      user: user.toPrivateJSON(),
    },
  });
});

/** GET /api/auth/me */
export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId)
    .select('+password')
    .populate('favoriteGames currentlyPlaying.game', 'title slug shortName cover platforms');
  if (!user) throw ApiError.unauthorized('This account no longer exists');
  res.json({ success: true, data: { user: user.toPrivateJSON() } });
});

/** PUT /api/auth/password */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();

  const match = await user.comparePassword(currentPassword);
  if (!match) {
    throw ApiError.badRequest('Your current password is not correct', {
      currentPassword: 'Incorrect password',
    });
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  invalidateUserSearchCache();

  res.json({ success: true, data: { token: signToken(user) } });
});

/** GET /api/auth/check-username?username=x */
export const checkUsername = asyncHandler(async (req, res) => {
  const username = String(req.query.username || '').toLowerCase().trim();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return res.json({
      success: true,
      data: { available: false, reason: '3-20 characters, letters, numbers and underscores only' },
    });
  }
  const taken = await User.exists({ username });
  res.json({ success: true, data: { available: !taken, reason: taken ? 'Already taken' : null } });
});

export const otpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP requests - try again later' },
});

/** POST /api/auth/forgot-password */
export const forgotPassword = asyncHandler(async (req, res) => {
  const key = String(req.body.identifier || '').trim();
  const user = await User.findOne({
    $or: [{ email: key.toLowerCase() }, { username: new RegExp(`^${escapeRegex(key)}$`, 'i') }],
  });

  const generic = {
    message: isEmailConfigured()
      ? 'If that account exists, a reset code is on its way to your email'
      : 'If that account exists, a reset code has been generated (SMTP is not configured - check the server console)',
    emailConfigured: isEmailConfigured(),
  };

  if (!user) return res.json({ success: true, data: generic });

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.resetPasswordOtp = sha256(otp);
  user.resetPasswordOtpExpire = Date.now() + OTP_TTL_MS;
  user.resetPasswordOtpAttempts = 0;
  await user.save({ validateBeforeSave: false });

  const sent = await sendPasswordResetOtp(user, otp);
  if (!sent) console.log(`[GameRIN] Password reset OTP for ${user.email}: ${otp}`);

  res.json({ success: true, data: generic });
});

/** POST /api/auth/reset-password */
export const resetPassword = asyncHandler(async (req, res) => {
  const { identifier, otp, newPassword } = req.body;
  const key = String(identifier || '').trim();

  const user = await User.findOne({
    $or: [{ email: key.toLowerCase() }, { username: new RegExp(`^${escapeRegex(key)}$`, 'i') }],
    resetPasswordOtp: { $exists: true, $ne: null },
    resetPasswordOtpExpire: { $gt: Date.now() },
  });

  if (!user || !user.resetPasswordOtp) {
    throw ApiError.badRequest('Invalid or expired code');
  }

  const candidateHash = sha256(String(otp).trim());
  if (!constantTimeHexEqual(user.resetPasswordOtp, candidateHash)) {
    user.resetPasswordOtpAttempts = (user.resetPasswordOtpAttempts || 0) + 1;
    if (user.resetPasswordOtpAttempts >= MAX_OTP_ATTEMPTS) {
      user.resetPasswordOtp = undefined;
      user.resetPasswordOtpExpire = undefined;
      user.resetPasswordOtpAttempts = 0;
    }
    await user.save({ validateBeforeSave: false });
    throw ApiError.badRequest('Invalid or expired code');
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.resetPasswordOtp = undefined;
  user.resetPasswordOtpExpire = undefined;
  user.resetPasswordOtpAttempts = 0;
  await user.save();
  invalidateUserSearchCache();

  res.json({
    success: true,
    data: { message: 'Password reset successful - you can sign in now' },
  });
});

export default {
  getAuthProviders,
  register,
  login,
  getGoogleUrl,
  googleRedirect,
  googleCallback,
  googleExchange,
  googleTokenLogin,
  completeOnboardingProfile,
  updateOnboardingStep,
  sendEmailVerifyOtp,
  confirmEmailVerifyOtp,
  logout,
  logoutAllDevices,
  verifyLogin2fa,
  setupTotp,
  enableTotp,
  disableTotp,
  getMe,
  changePassword,
  checkUsername,
  otpLimiter,
  forgotPassword,
  resetPassword,
};
