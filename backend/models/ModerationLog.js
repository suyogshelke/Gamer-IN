import mongoose from 'mongoose';

const { Schema, model } = mongoose;

export const MODERATION_ACTIONS = [
  'report_dismissed',
  'post_hidden',
  'post_restored',
  'post_deleted',
  'user_suspended',
  'user_unsuspended',
  'user_role_updated',
  'squad_closed',
];

const moderationLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
    action: { type: String, enum: MODERATION_ACTIONS, required: true, index: true },
    targetUser: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    targetPost: { type: Schema.Types.ObjectId, ref: 'Post', default: null },
    targetReport: { type: Schema.Types.ObjectId, ref: 'Report', default: null },
    targetSquad: { type: Schema.Types.ObjectId, ref: 'Squad', default: null },
    reason: { type: String, trim: true, maxlength: 120, default: '' },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    snapshot: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

moderationLogSchema.index({ createdAt: -1 });

const ModerationLog = model('ModerationLog', moderationLogSchema);
export default ModerationLog;
