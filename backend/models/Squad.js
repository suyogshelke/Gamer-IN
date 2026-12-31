import mongoose from 'mongoose';
import { PLATFORMS, SQUAD_VISIBILITY, SQUAD_REGIONS, SQUAD_RANK_TIERS, SQUAD_ROLES } from '../utils/constants.js';

const { Schema, model } = mongoose;

const DEFAULT_LOBBY_TTL_MS = 3 * 60 * 60 * 1000;

const squadSchema = new Schema(
  {
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    game: { type: Schema.Types.ObjectId, ref: 'Game', required: true, index: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    description: { type: String, trim: true, maxlength: 500, required: true },
    micRequired: { type: Boolean, default: false },
    maxPlayers: { type: Number, required: true, min: 2, max: 16 },
    currentPlayers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    readyPlayers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    invitedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    /** Visible strictly to joined lobby members (currentPlayers). */
    partyCode: { type: String, trim: true, maxlength: 40, default: '' },
    /** Optional Discord / voice link visible strictly to joined lobby members. */
    voiceLink: { type: String, trim: true, maxlength: 300, default: '' },
    visibility: { type: String, enum: SQUAD_VISIBILITY, default: 'public' },
    region: { type: String, enum: SQUAD_REGIONS, default: 'Any Region' },
    minRank: { type: String, enum: SQUAD_RANK_TIERS, default: 'Any Rank' },
    rolesNeeded: [{ type: String, enum: SQUAD_ROLES }],
    status: { type: String, enum: ['open', 'full', 'closed'], default: 'open', index: true },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + DEFAULT_LOBBY_TTL_MS),
      index: true,
    },
  },
  { timestamps: true }
);

squadSchema.index({ status: 1, expiresAt: 1, createdAt: -1 });
squadSchema.index({ creator: 1, status: 1 });
squadSchema.index({ game: 1, status: 1 });
squadSchema.index({ invitedUsers: 1, status: 1 });
squadSchema.index({ region: 1, minRank: 1, status: 1 });

const Squad = model('Squad', squadSchema);
export default Squad;
