import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const squadAttachmentSchema = new Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    thumbnail: { type: String, default: '' },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    duration: { type: Number, default: 0 },
  },
  { _id: false }
);

const squadReactionGroupSchema = new Schema(
  {
    emoji: { type: String, required: true, maxlength: 16 },
    users: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

/** Real-time and persisted chat messages inside an LFG Squad lobby. */
const squadMessageSchema = new Schema(
  {
    squad: { type: Schema.Types.ObjectId, ref: 'Squad', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: ['text', 'system'], default: 'text' },
    content: { type: String, trim: true, maxlength: 1000, default: '' },
    attachments: { type: [squadAttachmentSchema], default: [] },
    replyTo: { type: Schema.Types.ObjectId, ref: 'SquadMessage', default: null },
    reactions: { type: [squadReactionGroupSchema], default: [] },
  },
  { timestamps: true }
);

squadMessageSchema.index({ squad: 1, createdAt: 1 });

squadMessageSchema.pre('validate', function (next) {
  const hasText = Boolean(this.content && this.content.trim());
  const hasMedia = Array.isArray(this.attachments) && this.attachments.length > 0;
  if (!hasText && !hasMedia && this.type !== 'system') {
    this.invalidate('content', 'Message text or media attachment is required');
  }
  next();
});

const SquadMessage = model('SquadMessage', squadMessageSchema);
export default SquadMessage;
