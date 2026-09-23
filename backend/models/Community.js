import mongoose from 'mongoose';
import slugify from 'slugify';
import { COMMUNITY_TYPES, PLATFORMS, GENRES } from '../utils/constants.js';

const { Schema, model } = mongoose;

/**
 * Communities come in three flavours, matching the product plan:
 *   game     -> GTA, Minecraft, Valorant, RDR2, Elden Ring, BGMI, Free Fire...
 *   platform -> PC Gaming, PlayStation, Xbox, Mobile Gaming, Nintendo
 *   genre    -> FPS, Racing, RPG, Open World, Horror, Simulation
 */
const communitySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, unique: true, index: true, lowercase: true },
    type: { type: String, enum: COMMUNITY_TYPES, required: true, index: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    icon: { type: String, default: '' },
    banner: { type: String, default: '' },
    /** Emoji shown in lists when there is no icon image - e.g. 🎮 */
    emoji: { type: String, default: '' },

    // Whichever of these applies to the community's type.
    game: { type: Schema.Types.ObjectId, ref: 'Game', default: null },
    platform: { type: String, enum: PLATFORMS, default: undefined },
    genre: { type: String, enum: GENRES, default: undefined },

    rules: [{ type: String, maxlength: 200 }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /** Seeded communities are official; user-created ones are not. */
    isOfficial: { type: Boolean, default: false },

    counts: {
      members: { type: Number, default: 0, min: 0 },
      posts: { type: Number, default: 0, min: 0 },
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

communitySchema.index({ name: 'text', description: 'text' });
communitySchema.index({ 'counts.members': -1 });
communitySchema.index({ type: 1, 'counts.members': -1 });

communitySchema.pre('validate', function (next) {
  if (this.name && (this.isModified('name') || !this.slug)) {
    this.slug = slugify(this.name, { lower: true, strict: true });
  }
  next();
});

export const COMMUNITY_CARD_FIELDS = 'name slug type emoji icon counts isOfficial';

const Community = model('Community', communitySchema);
export default Community;
