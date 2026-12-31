import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema, model } = mongoose;

/**
 * Isolated platform owner / administrator account.
 * Kept separate from the public `users` collection so owner credentials and
 * sessions never appear in social feeds, search, or user profiles.
 */
const ownerSchema = new Schema(
  {
    username: {
      type: String,
      required: [true, 'Owner username is required'],
      trim: true,
      minlength: 3,
      maxlength: 32,
    },
    usernameLower: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    displayName: {
      type: String,
      trim: true,
      default: 'Platform Owner',
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['owner'],
      default: 'owner',
    },
    tokenVersion: { type: Number, default: 0 },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ownerSchema.pre('validate', function (next) {
  if (this.username) {
    this.usernameLower = this.username.trim().toLowerCase();
  }
  next();
});

ownerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

ownerSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

ownerSchema.methods.toPublicJSON = function () {
  return {
    _id: this._id,
    username: this.username,
    displayName: this.displayName || this.username,
    role: this.role,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

const Owner = model('Owner', ownerSchema);
export default Owner;
