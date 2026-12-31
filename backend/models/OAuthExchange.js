import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * One-time short-lived authorization exchange code issued after a verified
 * Google OAuth callback, so JWT tokens are never placed in redirect URLs.
 */
const oauthExchangeSchema = new Schema(
  {
    codeHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isNewUser: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

oauthExchangeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const OAuthExchange = model('OAuthExchange', oauthExchangeSchema);
export default OAuthExchange;

