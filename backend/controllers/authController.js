import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { User, OtpChallenge, OAuthExchange } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { generateUniqueGamerId } from '../utils/gamerId.js';
import { escapeRegex } from '../utils/text.js';
import { normalizePhone, looksLikePhone } from '../utils/phone.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';
import {
  sendPasswordResetOtp,
  sendAccountVerificationOtp,
  isEmailConfigured,
} from '../services/emailService.js';
import { isSmsConfigured, sendSmsOtp } from '../services/smsService.js';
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

async function createAndDispatchOtp({ channel, purpose, target, userId = null, displayName = '', label = 'verification' }) {
  const existing = await OtpChallenge.findOne({ channel, purpose, target }).sort({ lastSentAt: -1 });
  if (existing && Date.now() - existing.lastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.lastSentAt.getTime())) / 1000);
    throw new ApiError(429, `Please wait ${waitSec}s before requesting another code`);
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  await OtpChallenge.deleteMany({ channel, purpose, target });
  await OtpChallenge.create({
    channel,
    purpose,
    target,
    userId,
    codeHash: sha256(otp),
    attempts: 0,
    lastSentAt: new Date(),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  if (channel === 'phone') {
    const sent = await sendSmsOtp(target, otp, label);
    return { delivered: sent, providerConfigured: isSmsConfigured() };
  }
  const sent = await sendAccountVerificationOtp(target, displayName, otp);
  return { delivered: sent, providerConfigured: isEmailConfigured() };
}

async function verifyAndConsumeOtp({ channel, purpose, target, otp }) {
  const challenge = await OtpChallenge.findOne({
    channel,
    purpose,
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

/** GET /api/auth/providers - advertises which OAuth / OTP channels have real provider keys configured. */
export const getAuthProviders = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      googleConfigured: isGoogleOAuthConfigured(),
      smsConfigured: isSmsConfigured(),
      emailConfigured: isEmailConfigured(),
    },
  });
});

/**
 * POST /api/auth/register
 * Registers a user or creator with compulsory credentials (email or phone,
 * username, password, profile name) and stores the record in MongoDB at once.
 */
export const register = asyncHandler(async (req, res) => {
  const { username, email, phone, countryCode, password, displayName, accountType, platforms } = req.body;

  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
  const cleanPhone = phone ? normalizePhone(phone, countryCode) : undefined;
  const cleanDisplayName = String(displayName || '').trim();

  if (phone && !cleanPhone) {
    throw ApiError.badRequest('Enter a valid mobile number with country code', {
      phone: 'Invalid mobile number',
    });
  }
  if (!cleanEmail && !cleanPhone) {
    throw ApiError.badRequest('Provide an email address or mobile number');
  }
  if (!cleanDisplayName) {
    throw ApiError.badRequest('Profile name is required', { displayName: 'Profile name is required' });
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) throw ApiError.badRequest(pwErr, { password: pwErr });

  const checks = [{ username: cleanUsername }];
  if (cleanEmail) checks.push({ email: cleanEmail });
  if (cleanPhone) checks.push({ phone: cleanPhone });

  const existing = await User.findOne({ $or: checks }).select('username email phone').lean();
  if (existing) {
    if (existing.username === cleanUsername) {
      throw ApiError.conflict('That username is already taken');
    }
    if (cleanEmail && existing.email === cleanEmail) {
      throw ApiError.conflict('An account with that email already exists');
    }
    throw ApiError.conflict('An account with that mobile number already exists');
  }

  const isCreator = accountType === 'creator';
  const gamerId = await generateUniqueGamerId(User, cleanUsername);

  const user = await User.create({
    username: cleanUsername,
    ...(cleanEmail ? { email: cleanEmail } : {}),
    ...(cleanPhone ? { phone: cleanPhone } : {}),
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

  const token = signToken(user);
  res.status(201).json({
    success: true,
    data: { user: user.toPrivateJSON(), token },
  });
});

/**
 * POST /api/auth/login
 * Accepts email, username, or mobile number alongside password.
 */
export const login = asyncHandler(async (req, res) => {
  const { identifier, password, countryCode } = req.body;
  const key = String(identifier || '').trim();
  const maybePhone = normalizePhone(key, countryCode);

  const orClauses = [
    { email: key.toLowerCase() },
    { username: new RegExp(`^${escapeRegex(key)}$`, 'i') },
  ];
  if (maybePhone) orClauses.push({ phone: maybePhone });

  const user = await User.findOne({ $or: orClauses }).select('+password');
  if (!user) throw ApiError.unauthorized('Incorrect credentials or password');

  if (!user.password) {
    throw ApiError.unauthorized(
      'This account uses Google or Mobile OTP sign-in and has not finished setting a password yet. Sign in with Google or Mobile OTP to continue setup.'
    );
  }

  const match = await user.comparePassword(password);
  if (!match) throw ApiError.unauthorized('Incorrect credentials or password');

  assertAccountActive(user);

  user.lastActiveAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  res.json({ success: true, data: { user: user.toPrivateJSON(), token } });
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

/** POST /api/auth/phone/send-otp */
export const phoneSendOtp = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.countryCode);
  if (!phone) {
    throw ApiError.badRequest('Enter a valid mobile number with country code', {
      phone: 'Invalid mobile number',
    });
  }

  const { providerConfigured } = await createAndDispatchOtp({
    channel: 'phone',
    purpose: 'phone_auth',
    target: phone,
    label: 'mobile login',
  });

  res.json({
    success: true,
    data: {
      phone,
      smsConfigured: providerConfigured,
      message: providerConfigured
        ? `A 6-digit login code was sent to ${phone}`
        : `SMS provider is not configured on this server — check the backend console for the 6-digit code sent to ${phone}`,
    },
  });
});

/** POST /api/auth/phone/verify-otp */
export const phoneVerifyOtp = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.countryCode);
  if (!phone) {
    throw ApiError.badRequest('Enter a valid mobile number with country code', {
      phone: 'Invalid mobile number',
    });
  }

  await verifyAndConsumeOtp({
    channel: 'phone',
    purpose: 'phone_auth',
    target: phone,
    otp: req.body.otp,
  });

  let user = await User.findOne({ phone }).select('+password');
  let isNewUser = false;

  if (user) {
    assertAccountActive(user);
    user.phoneVerified = true;
    const providers = new Set(user.authProviders || []);
    providers.add('phone');
    user.authProviders = [...providers];
    user.lastActiveAt = new Date();
    await user.save({ validateBeforeSave: false });
  } else {
    user = await User.create({
      phone,
      phoneVerified: true,
      authProviders: ['phone'],
      onboardingCompleted: false,
      onboardingStep: 'credentials',
      lastActiveAt: new Date(),
    });
    isNewUser = true;
  }

  const token = signToken(user);
  res.json({
    success: true,
    data: {
      user: user.toPrivateJSON(),
      token,
      isNewUser: isNewUser || !user.onboardingCompleted,
    },
  });
});

/**
 * PUT /api/auth/onboarding/profile
 * Completes the mandatory setup steps (username, password, profile name) for
 * accounts created via Google Sign-In or Mobile OTP, persisting directly to MongoDB.
 */
export const completeOnboardingProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+password +googleId');
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  if (user.onboardingCompleted) {
    throw ApiError.conflict('Account setup is already completed');
  }

  const { username, password, displayName, accountType, email, phone, countryCode } = req.body;
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanDisplayName = String(displayName || '').trim();
  const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
  const cleanPhone = phone ? normalizePhone(phone, countryCode) : undefined;

  if (!cleanDisplayName) {
    throw ApiError.badRequest('Profile name is required', { displayName: 'Profile name is required' });
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) throw ApiError.badRequest(pwErr, { password: pwErr });
  if (phone && !cleanPhone) {
    throw ApiError.badRequest('Invalid mobile number', { phone: 'Invalid mobile number' });
  }

  const clashFilters = [{ username: cleanUsername, _id: { $ne: user._id } }];
  if (cleanEmail && !user.email) clashFilters.push({ email: cleanEmail, _id: { $ne: user._id } });
  if (cleanPhone && !user.phone) clashFilters.push({ phone: cleanPhone, _id: { $ne: user._id } });

  const clash = await User.findOne({ $or: clashFilters }).select('username email phone').lean();
  if (clash) {
    if (clash.username === cleanUsername) throw ApiError.conflict('That username is already taken');
    if (cleanEmail && clash.email === cleanEmail) throw ApiError.conflict('Email is already in use');
    throw ApiError.conflict('Mobile number is already in use');
  }

  user.username = cleanUsername;
  user.displayName = cleanDisplayName;
  user.password = password;
  if (cleanEmail && !user.email) user.email = cleanEmail;
  if (cleanPhone && !user.phone) user.phone = cleanPhone;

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

  const { providerConfigured } = await createAndDispatchOtp({
    channel: 'email',
    purpose: 'verify_email',
    target: targetEmail,
    userId: user._id,
    displayName: user.displayName || user.username,
    label: 'email verification',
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

  await verifyAndConsumeOtp({
    channel: 'email',
    purpose: 'verify_email',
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

/** POST /api/auth/verify/phone/send */
export const sendPhoneVerifyOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  const targetPhone = normalizePhone(req.body.phone || user.phone, req.body.countryCode);
  if (!targetPhone) {
    throw ApiError.badRequest('Enter a valid mobile number with country code', {
      phone: 'Invalid mobile number',
    });
  }

  const taken = await User.exists({ phone: targetPhone, _id: { $ne: user._id } });
  if (taken) throw ApiError.conflict('Another account already uses that mobile number');

  const { providerConfigured } = await createAndDispatchOtp({
    channel: 'phone',
    purpose: 'verify_phone',
    target: targetPhone,
    userId: user._id,
    displayName: user.displayName || user.username,
    label: 'mobile verification',
  });

  res.json({
    success: true,
    data: {
      phone: targetPhone,
      smsConfigured: providerConfigured,
      message: providerConfigured
        ? `Verification code sent to ${targetPhone}`
        : `SMS provider is not configured — check the backend console for the verification code sent to ${targetPhone}`,
    },
  });
});

/** POST /api/auth/verify/phone/confirm */
export const confirmPhoneVerifyOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();
  assertAccountActive(user);

  const targetPhone = normalizePhone(req.body.phone || user.phone, req.body.countryCode);
  if (!targetPhone) {
    throw ApiError.badRequest('Enter a valid mobile number with country code');
  }

  await verifyAndConsumeOtp({
    channel: 'phone',
    purpose: 'verify_phone',
    target: targetPhone,
    otp: req.body.otp,
  });

  const taken = await User.exists({ phone: targetPhone, _id: { $ne: user._id } });
  if (taken) throw ApiError.conflict('Another account already uses that mobile number');

  user.phone = targetPhone;
  user.phoneVerified = true;
  const providers = new Set(user.authProviders || []);
  providers.add('phone');
  user.authProviders = [...providers];
  await user.save({ validateBeforeSave: false });

  res.json({ success: true, data: { user: user.toPrivateJSON() } });
});

/** POST /api/auth/logout */
export const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { message: 'Signed out' } });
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
  const maybePhone = looksLikePhone(key) ? normalizePhone(key) : null;
  const clauses = [{ email: key.toLowerCase() }, { username: new RegExp(`^${escapeRegex(key)}$`, 'i') }];
  if (maybePhone) clauses.push({ phone: maybePhone });

  const user = await User.findOne({ $or: clauses });

  const generic = {
    message: isEmailConfigured()
      ? 'If that account exists, a reset code is on its way'
      : 'If that account exists, a reset code has been generated (check server console if SMTP/SMS is not configured)',
    emailConfigured: isEmailConfigured(),
  };

  if (!user) return res.json({ success: true, data: generic });

  const otp = crypto.randomInt(100000, 1000000).toString();
  user.resetPasswordOtp = sha256(otp);
  user.resetPasswordOtpExpire = Date.now() + OTP_TTL_MS;
  user.resetPasswordOtpAttempts = 0;
  await user.save({ validateBeforeSave: false });

  if (user.email) {
    const sent = await sendPasswordResetOtp(user, otp);
    if (!sent) console.log(`[GameRIN] Password reset OTP for ${user.email}: ${otp}`);
  } else if (user.phone) {
    await sendSmsOtp(user.phone, otp, 'password reset');
  }

  res.json({ success: true, data: generic });
});

/** POST /api/auth/reset-password */
export const resetPassword = asyncHandler(async (req, res) => {
  const { identifier, otp, newPassword } = req.body;
  const key = String(identifier || '').trim();
  const maybePhone = looksLikePhone(key) ? normalizePhone(key) : null;
  const clauses = [{ email: key.toLowerCase() }, { username: new RegExp(`^${escapeRegex(key)}$`, 'i') }];
  if (maybePhone) clauses.push({ phone: maybePhone });

  const user = await User.findOne({
    $or: clauses,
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
  phoneSendOtp,
  phoneVerifyOtp,
  completeOnboardingProfile,
  updateOnboardingStep,
  sendEmailVerifyOtp,
  confirmEmailVerifyOtp,
  sendPhoneVerifyOtp,
  confirmPhoneVerifyOtp,
  logout,
  getMe,
  changePassword,
  checkUsername,
  otpLimiter,
  forgotPassword,
  resetPassword,
};
