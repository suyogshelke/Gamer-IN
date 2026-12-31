import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/** 1-on-1 direct message thread between two gamers (keyed canonically so pairs are unique). */
const conversationSchema = new Schema(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    participantKey: { type: String, required: true, unique: true },
    lastMessageText: { type: String, trim: true, maxlength: 200, default: '' },
    lastMessageSender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    unreadBy: { type: Map, of: Number, default: {} },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const Conversation = model('Conversation', conversationSchema);
export default Conversation;

