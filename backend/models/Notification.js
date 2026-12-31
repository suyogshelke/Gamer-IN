import mongoose from 'mongoose';
import { NOTIFICATION_TYPES } from '../utils/constants.js';

const { Schema, model } = mongoose;

const notificationSchema = new Schema(
  {
    /** Who sees this notification. */
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    /** Who caused it. Null for system notifications like achievement unlocks. */
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },

    // Whichever targets are relevant to the type.
    post: { type: Schema.Types.ObjectId, ref: 'Post', default: null },
    comment: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
    community: { type: Schema.Types.ObjectId, ref: 'Community', default: null },
    achievement: { type: Schema.Types.ObjectId, ref: 'Achievement', default: null },
    squad: { type: Schema.Types.ObjectId, ref: 'Squad', default: null },

    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, read: 1 });

const Notification = model('Notification', notificationSchema);
export default Notification;
