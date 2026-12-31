import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PLATFORMS, GENRES, USER_ROLES } from '../utils/constants.js';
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
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      match: [/^\+[1-9]\d{6,14}$/, 'Please provide a valid mobile number with country code'],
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
      type: [{ type: String, enum: ['local', 'google', 'phone'] }],
      default: ['local'],
    },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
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

    // --- Gaming identity -------------------------------------------------
    gamerId: { type: String, unique: true, sparse: true, index: true },
    avatar: { type: String, default: '' },
    banner: { type: String, default: '' },
    bio: { type: String, trim: true, maxlength: 300, default: '' },
    location: { type: String, trim: true, maxlength: 60, default: '' },
    platforms: [{ type: String, enum: PLATFORMS }],
    genres: [{ type: String, enum: GENRES }],
    favoriteGames: [{ type: Schema.Types.ObjectId, ref: 'Game' }],
    currentlyPlaying: { type: currentlyPlayingSchema, default: () => ({}) },
    links: { type: linksSchema, default: () => ({}) },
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
  if (!this.email && !this.phone && !this.googleId) {
    this.invalidate('email', 'Email, mobile number, or Google sign-in is required');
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
  next();
});

// --- Methods -----------------------------------------------------------
userSchema.methods.comparePassword = function (candidate) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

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
    platforms: this.platforms || [],
    genres: this.genres || [],
    favoriteGames: this.favoriteGames || [],
    currentlyPlaying: this.currentlyPlaying || null,
    links: this.links || {},
    accent: this.accent,
    role: this.role,
    isCreator: this.isCreator,
    isVerified: Boolean(this.emailVerified || this.phoneVerified),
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
    phone: this.phone || '',
    emailVerified: Boolean(this.emailVerified),
    phoneVerified: Boolean(this.phoneVerified),
    authProviders: this.authProviders || [],
    onboardingCompleted: this.onboardingCompleted !== false,
    onboardingStep: this.onboardingStep || 'completed',
    hasPassword: Boolean(this.password),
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

/** Fields to select when a user is only being embedded, not shown in full. */
export const USER_CARD_FIELDS = 'username displayName avatar gamerId isCreator reputation';

const User = model('User', userSchema);
export default User;
