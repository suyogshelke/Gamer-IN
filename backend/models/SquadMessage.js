import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/** Real-time and persisted chat messages inside an LFG Squad lobby. */
const squadMessageSchema = new Schema(
  {
    squad: { type: Schema.Types.ObjectId, ref: 'Squad', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: ['text', 'system'], default: 'text' },
    content: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

squadMessageSchema.index({ squad: 1, createdAt: 1 });

const SquadMessage = model('SquadMessage', squadMessageSchema);
export default SquadMessage;

