import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const chatAttachmentSchema = new Schema(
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

const reactionGroupSchema = new Schema(
  {
    emoji: { type: String, required: true, maxlength: 16 },
    users: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const directMessageSchema = new Schema(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    content: { type: String, trim: true, maxlength: 2000, default: '' },
    sharedPost: { type: Schema.Types.ObjectId, ref: 'Post', default: null },
    attachments: { type: [chatAttachmentSchema], default: [] },
    replyTo: { type: Schema.Types.ObjectId, ref: 'DirectMessage', default: null },
    reactions: { type: [reactionGroupSchema], default: [] },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

directMessageSchema.index({ conversation: 1, createdAt: -1 });

directMessageSchema.pre('validate', function (next) {
  const hasText = Boolean(this.content && this.content.trim());
  const hasMedia = Array.isArray(this.attachments) && this.attachments.length > 0;
  if (!hasText && !this.sharedPost && !hasMedia) {
    this.invalidate('content', 'Message text, media attachment, or shared post is required');
  }
  next();
});

const DirectMessage = model('DirectMessage', directMessageSchema);
export default DirectMessage;
