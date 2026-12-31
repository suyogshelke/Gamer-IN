import mongoose from 'mongoose';
import { PLATFORMS, POST_KINDS, VISIBILITY } from '../utils/constants.js';

const { Schema, model } = mongoose;

const mediaSchema = new Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    /** Poster frame for videos. */
    thumbnail: { type: String, default: '' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    /** Seconds - used to show clip length on reels. */
    duration: { type: Number, default: 0 },
    alt: { type: String, maxlength: 200, default: '' },
  },
  { _id: false }
);

const postSchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    content: { type: String, trim: true, maxlength: 2000, default: '' },
    media: { type: [mediaSchema], default: [] },

    /**
     * post        - normal text/image update
     * clip        - short gameplay video (the "reel" format)
     * achievement - auto-generated or manual achievement brag
     */
    kind: { type: String, enum: POST_KINDS, default: 'post', index: true },

    game: { type: Schema.Types.ObjectId, ref: 'Game', default: null },
    platform: { type: String, enum: PLATFORMS, default: undefined },
    community: { type: Schema.Types.ObjectId, ref: 'Community', default: null },
    achievement: { type: Schema.Types.ObjectId, ref: 'Achievement', default: null },

    tags: [{ type: String, lowercase: true, trim: true }],
    visibility: { type: String, enum: VISIBILITY, default: 'public' },

    poll: {
      question: { type: String, trim: true, maxlength: 160, default: '' },
      options: [
        {
          text: { type: String, trim: true, maxlength: 60, required: true },
          votes: { type: Number, default: 0, min: 0 },
          _id: false,
        },
      ],
      expiresAt: { type: Date, default: null },
    },

    counts: {
      likes: { type: Number, default: 0, min: 0 },
      comments: { type: Number, default: 0, min: 0 },
      views: { type: Number, default: 0, min: 0 },
    },

    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    isPinned: { type: Boolean, default: false },

    /**
     * Moderation flag: set automatically when enough distinct users report the
     * post, or manually by an admin. Hidden posts stay out of public listings
     * but remain visible to their author.
     */
    isHidden: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// --- Indexes -----------------------------------------------------------
// Compound indexes are ordered to match the queries that actually run:
// "this author's posts, newest first", "this game's posts, newest first", etc.
postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ game: 1, createdAt: -1 });
postSchema.index({ community: 1, createdAt: -1 });
postSchema.index({ kind: 1, createdAt: -1 });
postSchema.index({ tags: 1, createdAt: -1 });
postSchema.index({ content: 'text' });

// A post has to say something - text, media, or an achievement to show off.
postSchema.pre('validate', function (next) {
  const hasText = Boolean(this.content && this.content.trim());
  const hasMedia = Array.isArray(this.media) && this.media.length > 0;
  const hasAchievement = Boolean(this.achievement);
  const hasPoll = Boolean(this.poll?.question && Array.isArray(this.poll?.options) && this.poll.options.length >= 2);
  if (!hasText && !hasMedia && !hasAchievement && !hasPoll) {
    this.invalidate('content', 'A post needs text, media, a poll, or an achievement');
  }
  if (this.kind === 'clip' && !this.media.some((m) => m.type === 'video')) {
    this.invalidate('media', 'A clip needs a video');
  }
  next();
});

/** Trending score: engagement decayed by age (a gentle Hacker News style curve). */
postSchema.virtual('hotScore').get(function () {
  const likes = this.counts?.likes || 0;
  const comments = this.counts?.comments || 0;
  const hours = (Date.now() - new Date(this.createdAt).getTime()) / 36e5;
  return (likes + comments * 2) / Math.pow(hours + 2, 1.5);
});

const Post = model('Post', postSchema);
export default Post;
