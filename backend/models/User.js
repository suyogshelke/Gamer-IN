import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PLATFORMS, GENRES, USER_ROLES, SQUAD_REGIONS } from '../utils/constants.js';
import { levelProgress } from '../utils/level.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';

const { Schema, model } = mongoose;

const linksSchema = new Schema(
  {
    youtube: { type: String, trim: true, default: '' },
    twitch: { type: String, trim: true, default: '' },
    discord: { type: String, trim: true, default: '' },
    steam: { type: String, trim: true, default: '' },
    x: { type: String, trim: true, default: '' },
    instagram: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const gamingAccountsSchema = new Schema(
  {
    steam: {
      handle: { type: String, trim: true, maxlength: 60, default: '' },
      steamId: { type: String, trim: true, maxlength: 32, default: '' },
      profileUrl: { type: String, trim: true, maxlength: 300, default: '' },
      verified: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null },
      gamesOwned: { type: Number, default: 0, min: 0 },
      topGames: [{ type: String, trim: true, maxlength: 50 }],
      verifyToken: { type: String, default: '', select: false },
    },
    discord: {
      handle: { type: String, trim: true, maxlength: 40, default: '' },
      verified: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null },
      verifyToken: { type: String, default: '', select: false },
    },
    twitch: {
      handle: { type: String, trim: true, maxlength: 40, default: '' },
      profileUrl: { type: String, trim: true, maxlength: 300, default: '' },
      verified: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null },
      isLive: { type: Boolean, default: false },
      streamTitle: { type: String, trim: true, maxlength: 140, default: '' },
      gameName: { type: String, trim: true, maxlength: 80, default: '' },
      viewerCount: { type: Number, default: 0, min: 0 },
      lastCheckedAt: { type: Date, default: null },
      verifyToken: { type: String, default: '', select: false },
    },
  },
  { _id: false }
);

const gamingRankSchema = new Schema(
  {
    game: { type: String, trim: true, maxlength: 40, required: true },
    rank: { type: String, trim: true, maxlength: 32, required: true },
  },
  { _id: false }
);

const currentlyPlayingSchema = new Schema(
  {
    game: { type: Schema.Types.ObjectId, ref: 'Game', default: null },
    platform: { type: String, enum: PLATFORMS, default: undefined },
    note: { type: String, trim: true, maxlength: 120, default: '' },
    since: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    username: {
      type: String,
      required: [
        function () { return this.onboardingCompleted !== false; },
        'Username is required',
      ],
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [20, 'Username must be 20 characters or fewer'],
      match: [/^[a-z0-9_]+$/, 'Username can only contain letters, numbers and underscores'],
    },
    displayName: { type: String, trim: true, maxlength: 40, default: '' },
    displayNameLower: { type: String, trim: true, default: '' },
    /** Prefix-indexed tokens (username, displayNameLower, word tokens) for fast B-tree IXSCAN search. */
    searchKeys: { type: [String], default: [] },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    // select:false means the hash never leaves the database by accident.
    password: {
      type: String,
      required: [
        function () { return this.onboardingCompleted !== false; },
        'Password is required',
      ],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    googleId: { type: String, unique: true, sparse: true, select: false },
    authProviders: {
      type: [{ type: String, enum: ['local', 'google'] }],
      default: ['local'],
    },
    emailVerified: { type: Boolean, default: false },
    onboardingCompleted: { type: Boolean, default: true, index: true },
    onboardingStep: {
      type: String,
      enum: ['account', 'credentials', 'profile_image', 'cover_image', 'verify', 'completed'],
      default: 'completed',
    },
    resetPasswordOtp: String,
    resetPasswordOtpExpire: Date,
    resetPasswordOtpAttempts: { type: Number, default: 0 },
    tokenVersion: { type: Number, default: 0 },
    totpEnabled: { type: Boolean, default: false },
    totpSecret: { type: String, default: '', select: false },
    totpPendingSecret: { type: String, default: '', select: false },
    totpBackupCodes: { type: [String], default: [], select: false },

    // --- Gaming identity -------------------------------------------------
    gamerId: { type: String, unique: true, sparse: true, index: true },
    avatar: { type: String, default: '' },
    banner: { type: String, default: '' },
    bio: { type: String, trim: true, maxlength: 300, default: '' },
    location: { type: String, trim: true, maxlength: 60, default: '' },
    preferredRegion: { type: String, enum: SQUAD_REGIONS, default: 'Any Region' },
    lfgStatus: { type: Boolean, default: false },
    platforms: [{ type: String, enum: PLATFORMS }],
    genres: [{ type: String, enum: GENRES }],
    favoriteGames: [{ type: Schema.Types.ObjectId, ref: 'Game' }],
    currentlyPlaying: { type: currentlyPlayingSchema, default: () => ({}) },
    links: { type: linksSchema, default: () => ({}) },
    gamingAccounts: { type: gamingAccountsSchema, default: () => ({}) },
    gamingRanks: { type: [gamingRankSchema], default: [] },
    /** Profile accent colour - drives the gradient on the profile header. */
    accent: { type: String, default: 'violet' },

    // --- Standing --------------------------------------------------------
    role: { type: String, enum: USER_ROLES, default: 'user' },
    isCreator: { type: Boolean, default: false },
    reputation: { type: Number, default: 0, min: 0 },

    /**
     * Moderation: a suspended user is locked out at sign-in and every
     * authenticated request. Reasons feed the banned screen and audit trail.
     */
    isSuspended: { type: Boolean, default: false, index: true },
    suspensionReason: { type: String, default: '' },
    suspensionNote: { type: String, default: '' },

    /**
     * Denormalised counters. Reading a profile shouldn't cost six count()
     * queries, so these are kept up to date by the services that change them.
     */
    counts: {
      posts: { type: Number, default: 0, min: 0 },
      followers: { type: Number, default: 0, min: 0 },
      following: { type: Number, default: 0, min: 0 },
      games: { type: Number, default: 0, min: 0 },
      achievements: { type: Number, default: 0, min: 0 },
      communities: { type: Number, default: 0, min: 0 },
      clips: { type: Number, default: 0, min: 0 },
      /** Total likes across everything this user has posted. */
      likesReceived: { type: Number, default: 0, min: 0 },
      commentsWritten: { type: Number, default: 0, min: 0 },
    },

    lastActiveAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// --- Indexes -----------------------------------------------------------
userSchema.index({ reputation: -1 });
userSchema.index({ isCreator: 1, reputation: -1 });
userSchema.index({ searchKeys: 1, isSuspended: 1, onboardingCompleted: 1, reputation: -1 });
userSchema.index({ username: 'text', displayName: 'text', bio: 'text' });

// --- Virtuals ----------------------------------------------------------
/** Level is always derived from reputation so the two can never disagree. */
userSchema.virtual('level').get(function () {
  return levelProgress(this.reputation).level;
});

userSchema.virtual('levelProgress').get(function () {
  return levelProgress(this.reputation);
});

userSchema.virtual('name').get(function () {
  return this.displayName || this.username;
});

// --- Hooks -------------------------------------------------------------
userSchema.pre('validate', function (next) {
  if (!this.email && !this.googleId) {
    this.invalidate('email', 'Email or Google sign-in is required');
  }
  if (this.isModified('password') && this.password) {
    // Only validate plaintext inputs (bcrypt hashes start with $2a$/$2b$/$2y$).
    if (!/^\$2[aby]\$\d{2}\$/.test(this.password)) {
      const msg = validatePasswordStrength(this.password);
      if (msg) this.invalidate('password', msg);
    }
  }
  next();
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.pre('save', function (next) {
  if (!this.displayName && this.username) this.displayName = this.username;
  this.displayNameLower = String(this.displayName || this.username || '').trim().toLowerCase();
  if (
    this.isNew ||
    this.isModified('username') ||
    this.isModified('displayName') ||
    !Array.isArray(this.searchKeys) ||
    this.searchKeys.length === 0
  ) {
    this.searchKeys = buildUserSearchKeys(this.username, this.displayNameLower);
  }
  next();
});

// --- Methods -----------------------------------------------------------
userSchema.methods.comparePassword = function (candidate) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

function sanitizePublicGamingAccounts(raw = {}) {
  const s = raw?.steam || {};
  const d = raw?.discord || {};
  const t = raw?.twitch || {};
  return {
    steam: {
      handle: s.handle || '',
      steamId: s.steamId || '',
      profileUrl: s.profileUrl || '',
      verified: Boolean(s.verified),
      verifiedAt: s.verifiedAt || null,
      gamesOwned: s.gamesOwned || 0,
      topGames: Array.isArray(s.topGames) ? s.topGames.slice(0, 4) : [],
    },
    discord: {
      handle: d.handle || '',
      verified: Boolean(d.verified),
      verifiedAt: d.verifiedAt || null,
    },
    twitch: {
      handle: t.handle || '',
      profileUrl: t.profileUrl || '',
      verified: Boolean(t.verified),
      verifiedAt: t.verifiedAt || null,
      isLive: Boolean(t.isLive),
      streamTitle: t.streamTitle || '',
      gameName: t.gameName || '',
      viewerCount: t.viewerCount || 0,
      lastCheckedAt: t.lastCheckedAt || null,
    },
  };
}

/** The shape the API hands to the client. Never includes the password or private contact PII. */
userSchema.methods.toPublicJSON = function () {
  const progress = levelProgress(this.reputation);
  return {
    _id: this._id,
    username: this.username,
    displayName: this.displayName || this.username || 'Player',
    gamerId: this.gamerId,
    avatar: this.avatar,
    banner: this.banner,
    bio: this.bio,
    location: this.location,
    preferredRegion: this.preferredRegion || 'Any Region',
    lfgStatus: Boolean(this.lfgStatus),
    platforms: this.platforms || [],
    genres: this.genres || [],
    favoriteGames: this.favoriteGames || [],
    currentlyPlaying: this.currentlyPlaying || null,
    links: this.links || {},
    gamingAccounts: sanitizePublicGamingAccounts(this.gamingAccounts),
    gamingRanks: Array.isArray(this.gamingRanks) ? this.gamingRanks : [],
    accent: this.accent,
    role: this.role,
    isCreator: this.isCreator,
    isVerified: Boolean(this.emailVerified),
    reputation: this.reputation,
    level: progress.level,
    levelProgress: progress,
    counts: this.counts,
    createdAt: this.createdAt,
  };
};

/** Full session payload returned ONLY to the authenticated user. */
userSchema.methods.toPrivateJSON = function () {
  return {
    ...this.toPublicJSON(),
    email: this.email || '',
    emailVerified: Boolean(this.emailVerified),
    authProviders: this.authProviders || [],
    onboardingCompleted: this.onboardingCompleted !== false,
    onboardingStep: this.onboardingStep || 'completed',
    hasPassword: Boolean(this.password),
    totpEnabled: Boolean(this.totpEnabled),
  };
};

/** Minimal shape for embedding in feeds, comment lists, follower lists. */
userSchema.methods.toCardJSON = function () {
  return {
    _id: this._id,
    username: this.username,
    displayName: this.displayName || this.username,
    avatar: this.avatar,
    gamerId: this.gamerId,
    isCreator: this.isCreator,
    level: levelProgress(this.reputation).level,
  };
};

/**
 * Build lowercased prefix-searchable keys for O(log N) B-tree IXSCAN lookup
 * (full username, full displayName, and word tokens split on spaces / _ / . / -).
 */
export function buildUserSearchKeys(username = '', displayName = '') {
  const keys = new Set();
  const uname = String(username || '').trim().toLowerCase();
  const dname = String(displayName || '').trim().toLowerCase();

  if (uname) {
    keys.add(uname);
    for (const part of uname.split(/[._-]+/)) {
      if (part.length >= 2) keys.add(part);
    }
  }
  if (dname) {
    keys.add(dname);
    for (const token of dname.split(/[\s._-]+/)) {
      if (token.length >= 1) keys.add(token);
    }
  }
  return [...keys].slice(0, 12);
}

/** Fields to select when a user is only being embedded, not shown in full. */
export const USER_CARD_FIELDS =
  'username displayName avatar gamerId isCreator reputation gamingAccounts gamingRanks lfgStatus preferredRegion';

const User = model('User', userSchema);
export default User;
