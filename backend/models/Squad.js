import mongoose from 'mongoose';
import { PLATFORMS, SQUAD_VISIBILITY } from '../utils/constants.js';

const { Schema, model } = mongoose;

const squadSchema = new Schema(
  {
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    game: { type: Schema.Types.ObjectId, ref: 'Game', required: true, index: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    description: { type: String, trim: true, maxlength: 500, required: true },
    micRequired: { type: Boolean, default: false },
    maxPlayers: { type: Number, required: true, min: 2, max: 16 },
    currentPlayers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    invitedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    visibility: { type: String, enum: SQUAD_VISIBILITY, default: 'public' },
    status: { type: String, enum: ['open', 'full', 'closed'], default: 'open', index: true },
  },
  { timestamps: true }
);

squadSchema.index({ status: 1, createdAt: -1 });
squadSchema.index({ creator: 1, status: 1 });
squadSchema.index({ game: 1, status: 1 });
squadSchema.index({ invitedUsers: 1, status: 1 });

const Squad = model('Squad', squadSchema);
export default Squad;
