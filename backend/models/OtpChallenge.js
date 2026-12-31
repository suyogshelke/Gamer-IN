import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Short-lived hashed OTP challenge for phone/email login and account verification.
 * Auto-expires in MongoDB via TTL index on `expiresAt`.
 */
const otpChallengeSchema = new Schema(
  {
    channel: { type: String, enum: ['phone', 'email'], required: true },
    purpose: { type: String, enum: ['phone_auth', 'verify_phone', 'verify_email'], required: true },
    target: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpChallengeSchema.index({ channel: 1, purpose: 1, target: 1 });

const OtpChallenge = model('OtpChallenge', otpChallengeSchema);
export default OtpChallenge;
