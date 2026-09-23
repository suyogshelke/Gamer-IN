import mongoose from 'mongoose';
import slugify from 'slugify';
import { PLATFORMS, GENRES } from '../utils/constants.js';

const { Schema, model } = mongoose;

const gameSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Game title is required'],
      trim: true,
      maxlength: 120,
    },
    slug: { type: String, unique: true, index: true, lowercase: true },
    /** Short label used in tight spaces, e.g. "BGMI" for the full title. */
    shortName: { type: String, trim: true, maxlength: 24, default: '' },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    cover: { type: String, default: '' },
    banner: { type: String, default: '' },
    developer: { type: String, trim: true, default: '' },
    publisher: { type: String, trim: true, default: '' },
    releaseDate: { type: Date, default: null },
    platforms: [{ type: String, enum: PLATFORMS }],
    genres: [{ type: String, enum: GENRES }],

    counts: {
      posts: { type: Number, default: 0, min: 0 },
      /** How many users have this in favouriteGames or currentlyPlaying. */
      players: { type: Number, default: 0, min: 0 },
      communities: { type: Number, default: 0, min: 0 },
    },

    /**
     * Rolling popularity score used by "Trending games". Recomputed from recent
     * post activity rather than lifetime totals, so a 2015 game with a big back
     * catalogue doesn't permanently occupy the trending list.
     */
    trendingScore: { type: Number, default: 0 },

    isFeatured: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

gameSchema.index({ title: 'text', shortName: 'text', developer: 'text' });
gameSchema.index({ trendingScore: -1 });
gameSchema.index({ platforms: 1 });
gameSchema.index({ genres: 1 });
gameSchema.index({ 'counts.players': -1 });

gameSchema.pre('validate', function (next) {
  if (this.title && (this.isModified('title') || !this.slug)) {
    this.slug = slugify(this.title, { lower: true, strict: true });
  }
  next();
});

export const GAME_CARD_FIELDS = 'title slug shortName cover platforms genres counts';

const Game = model('Game', gameSchema);
export default Game;
