import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const directMessageSchema = new Schema(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    content: { type: String, trim: true, maxlength: 2000, default: '' },
    sharedPost: { type: Schema.Types.ObjectId, ref: 'Post', default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

directMessageSchema.index({ conversation: 1, createdAt: -1 });

directMessageSchema.pre('validate', function (next) {
  const hasText = Boolean(this.content && this.content.trim());
  if (!hasText && !this.sharedPost) {
    this.invalidate('content', 'Message text or shared post is required');
  }
  next();
});

const DirectMessage = model('DirectMessage', directMessageSchema);
export default DirectMessage;

