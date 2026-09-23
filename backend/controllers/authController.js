import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { generateUniqueGamerId } from '../utils/gamerId.js';
import { escapeRegex } from '../utils/text.js';

/**
 * POST /api/auth/register
 * Creates the account, mints the Gamer ID, and signs the user straight in -
 * no "now go and log in" round trip.
 */
export const register = asyncHandler(async (req, res) => {
  const { username, email, password, displayName, platforms } = req.body;

  const existing = await User.findOne({
    $or: [{ email: String(email).toLowerCase() }, { username: String(username).toLowerCase() }],
  })
    .select('username email')
    .lean();

  if (existing) {
    const clash = existing.email === String(email).toLowerCase() ? 'email' : 'username';
    throw ApiError.conflict(
      clash === 'email'
        ? 'An account with that email already exists'
        : 'That username is already taken'
    );
  }

  const gamerId = await generateUniqueGamerId(User, username);

  const user = await User.create({
    username,
    email,
    password,
    displayName: displayName || username,
    gamerId,
    platforms: Array.isArray(platforms) ? platforms : [],
  });

  const token = signToken(user);
  res.status(201).json({
    success: true,
    data: { user: user.toPublicJSON(), token },
  });
});

/**
 * POST /api/auth/login
 * Accepts either an email or a username in the `identifier` field.
 */
export const login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;
  const key = String(identifier || '').trim();

  const user = await User.findOne({
    $or: [
      { email: key.toLowerCase() },
      { username: new RegExp(`^${escapeRegex(key)}$`, 'i') },
    ],
  }).select('+password');

  // Same message either way - don't leak which accounts exist.
  if (!user) throw ApiError.unauthorized('Incorrect username/email or password');

  const match = await user.comparePassword(password);
  if (!match) throw ApiError.unauthorized('Incorrect username/email or password');

  user.lastActiveAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  res.json({ success: true, data: { user: user.toPublicJSON(), token } });
});

/**
 * POST /api/auth/logout
 * JWTs are stateless, so there is nothing to invalidate server-side. This
 * endpoint exists so the client has one honest place to call, and so a future
 * refresh-token/denylist implementation has a home.
 */
export const logout = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { message: 'Signed out' } });
});

/**
 * GET /api/auth/me
 * Used on app boot to turn a stored token back into a session.
 */
export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).populate(
    'favoriteGames currentlyPlaying.game',
    'title slug shortName cover platforms'
  );
  if (!user) throw ApiError.unauthorized('This account no longer exists');
  res.json({ success: true, data: { user: user.toPublicJSON() } });
});

/** PUT /api/auth/password */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();

  const match = await user.comparePassword(currentPassword);
  if (!match) throw ApiError.badRequest('Your current password is not correct', {
    currentPassword: 'Incorrect password',
  });

  user.password = newPassword;
  await user.save();

  // Issue a fresh token so the client keeps a valid session after the change.
  res.json({ success: true, data: { token: signToken(user) } });
});

/** GET /api/auth/check-username?username=x - live availability for the signup form. */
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

export default { register, login, logout, getMe, changePassword, checkUsername };
