import { Notification } from '../models/index.js';

/**
 * Create a notification. Returns null when there is nothing to notify about
 * (acting on your own content) rather than throwing - callers treat
 * notifications as fire-and-forget.
 */
export async function notify({
  recipient,
  actor = null,
  type,
  post = null,
  comment = null,
  community = null,
  achievement = null,
  squad = null,
}) {
  if (!recipient) return null;
  // Don't notify people about their own actions.
  if (actor && String(actor) === String(recipient)) return null;

  // Likes, follows and squad invites are deduped so repeated clicks don't spam.
  const dedupe = ['like', 'follow', 'squad_invite'].includes(type);
  if (dedupe) {
    return Notification.findOneAndUpdate(
      { recipient, actor, type, post, comment, squad },
      { $set: { read: false, createdAt: new Date() }, $setOnInsert: { community, achievement } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  return Notification.create({ recipient, actor, type, post, comment, community, achievement, squad });
}

/** Remove a notification when the action behind it is undone (unlike, unfollow). */
export async function unnotify(filter) {
  try {
    await Notification.deleteMany(filter);
  } catch (err) {
    console.warn('[GameRIN] Failed to remove notification:', err.message);
  }
}

export async function unreadCount(userId) {
  return Notification.countDocuments({ recipient: userId, read: false });
}

export default { notify, unnotify, unreadCount };
