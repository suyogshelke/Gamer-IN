import mongoose from 'mongoose';
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_RARITIES } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * The catalogue of badges that exist on GameRIN. Rows here are seeded, not
 * user-created. What a *user* has unlocked lives in UserAchievement.
 */
const achievementSchema = new Schema(
  {
    /** Stable machine key, e.g. 'first_post'. Used by the unlock engine. */
    key: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    emoji: { type: String, default: '🏆' },
    icon: { type: String, default: '' },
    category: { type: String, enum: ACHIEVEMENT_CATEGORIES, required: true },
    rarity: { type: String, enum: ACHIEVEMENT_RARITIES, default: 'common' },
    /** Reputation granted when unlocked. */
    reward: { type: Number, default: 25, min: 0 },

    /**
     * How the achievement is earned. `metric` names a counter the engine knows
     * how to read; `threshold` is the value that unlocks it.
     * e.g. { metric: 'posts', threshold: 10 } -> "post 10 times"
     */
    criteria: {
      metric: {
        type: String,
        enum: [
          'posts',
          'clips',
          'followers',
          'following',
          'likesReceived',
          'commentsWritten',
          'communities',
          'favoriteGames',
          'reputation',
          'manual',
        ],
        default: 'manual',
      },
      threshold: { type: Number, default: 1, min: 1 },
    },

    /** Hidden achievements aren't listed until unlocked. */
    isHidden: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

achievementSchema.index({ category: 1, order: 1 });

const Achievement = model('Achievement', achievementSchema);
export default Achievement;
