import { User } from '../models/index.js';
import { verifyToken, extractBearer } from '../utils/token.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * Require a signed-in user. Attaches req.user (a Mongoose document).
 */
export const protect = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  if (!token) throw ApiError.unauthorized('No token provided - please sign in');

  let payload;
  try {
    payload = verifyToken(token);
    if (payload.scope === 'owner') {
      throw new Error('Owner tokens cannot be used on regular user endpoints');
    }
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Your session expired - please sign in again');
    }
    throw ApiError.unauthorized('Invalid token');
  }

  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('This account no longer exists');

  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Your session is no longer valid - please sign in again');
  }

  // Suspended accounts are locked out of every authenticated action.
  if (user.isSuspended) {
    throw ApiError.forbidden(
      `Your account is suspended${user.suspensionReason ? ` (${user.suspensionReason})` : ''}. Contact support if you think this is a mistake.`
    );
  }

  // Accounts created via Google or Mobile OTP must finish compulsory profile
  // credentials (username, password, profile name) before using social features.
  if (user.onboardingCompleted === false) {
    const cleanPath = String(req.originalUrl || '').split('?')[0];
    const allowed =
      cleanPath.startsWith('/api/auth/') ||
      cleanPath === '/api/auth' ||
      cleanPath.startsWith('/api/users/me');
    if (!allowed) {
      throw ApiError.forbidden(
        'Please finish creating your username, password, and profile name before accessing the platform'
      );
    }
  }

  req.user = user;
  req.userId = String(user._id);
  next();
});

/**
 * Attach req.user when a valid token is present, but don't fail without one.
 * Used by feed/profile endpoints so they can tell you which posts *you* liked
 * while still serving logged-out visitors.
 */
export const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    if (payload.scope === 'owner') return next();
    const user = await User.findById(payload.sub);
    if (user && !user.isSuspended && (payload.tv ?? 0) === (user.tokenVersion ?? 0)) {
      req.user = user;
      req.userId = String(user._id);
    }
  } catch {
    // A bad token on an optional route is simply treated as "not signed in".
  }
  next();
});

/** Restrict a route to certain roles: requireRole('admin') */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) {
    return next(ApiError.forbidden('You do not have permission for this action'));
  }
  next();
};

export default { protect, optionalAuth, requireRole };
