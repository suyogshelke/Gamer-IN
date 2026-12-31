import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Quiet one-way user mute: hides the muted account's posts, squad listings,
 * and notifications from the muter's views without altering follows.
 */
const muteSchema = new Schema(
  {
    muter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    muted: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

muteSchema.index({ muter: 1, muted: 1 }, { unique: true });

const Mute = model('Mute', muteSchema);
export default Mute;

