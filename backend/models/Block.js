import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Bilateral user block: blocks feeds, comments, follows, DMs, and squad interactions
 * between the blocker and blocked user in both directions.
 */
const blockSchema = new Schema(
  {
    blocker: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    blocked: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

blockSchema.index({ blocker: 1, blocked: 1 }, { unique: true });

const Block = model('Block', blockSchema);
export default Block;

