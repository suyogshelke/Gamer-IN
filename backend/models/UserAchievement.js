import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/** Join table: which user unlocked which badge, and when. */
const userAchievementSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    achievement: { type: Schema.Types.ObjectId, ref: 'Achievement', required: true },
    /** Progress toward the threshold at unlock time (kept for display). */
    progress: { type: Number, default: 0 },
    unlockedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// An achievement can only be unlocked once per user - enforced by the database
// so a race between two requests can't double-award reputation.
userAchievementSchema.index({ user: 1, achievement: 1 }, { unique: true });
userAchievementSchema.index({ user: 1, unlockedAt: -1 });

const UserAchievement = model('UserAchievement', userAchievementSchema);
export default UserAchievement;
