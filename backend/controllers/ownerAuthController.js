import { Owner } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { signOwnerToken } from '../utils/token.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

/**
 * POST /api/owner/login
 * Dedicated authentication for the private Owner / Admin console.
 */
export const ownerLogin = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const key = String(username || '').trim().toLowerCase();

  const owner = await Owner.findOne({ usernameLower: key }).select('+password');
  if (!owner) {
    throw ApiError.unauthorized('Invalid owner credentials');
  }

  if (owner.lockUntil && owner.lockUntil.getTime() > Date.now()) {
    const mins = Math.ceil((owner.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(429, `Too many failed attempts. Try again in ${mins} minute(s).`);
  }

  const matches = await owner.comparePassword(String(password || ''));
  if (!matches) {
    const attempts = (owner.failedLoginAttempts || 0) + 1;
    owner.failedLoginAttempts = attempts;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      owner.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      owner.failedLoginAttempts = 0;
    }
    await owner.save({ validateBeforeSave: false });
    throw ApiError.unauthorized('Invalid owner credentials');
  }

  owner.failedLoginAttempts = 0;
  owner.lockUntil = null;
  owner.lastLoginAt = new Date();
  await owner.save({ validateBeforeSave: false });

  const token = signOwnerToken(owner);
  res.json({ success: true, data: { owner: owner.toPublicJSON(), token } });
});

/** GET /api/owner/me */
export const getOwnerMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { owner: req.owner.toPublicJSON() } });
});

/** PUT /api/owner/password */
export const changeOwnerPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const owner = await Owner.findById(req.ownerId).select('+password');
  if (!owner) throw ApiError.unauthorized('Owner account not found');

  const matches = await owner.comparePassword(currentPassword);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect', {
      currentPassword: 'Incorrect password',
    });
  }

  owner.password = newPassword;
  owner.tokenVersion = (owner.tokenVersion || 0) + 1;
  await owner.save();

  res.json({ success: true, data: { token: signOwnerToken(owner) } });
});

/** POST /api/owner/logout */
export const ownerLogout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { message: 'Owner signed out' } });
});

export default { ownerLogin, getOwnerMe, changeOwnerPassword, ownerLogout };
