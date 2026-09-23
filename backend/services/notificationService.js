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
}) {
  if (!recipient) return null;
  // Don't notify people about their own actions.
  if (actor && String(actor) === String(recipient)) return null;

  // Likes and follows are deduped: repeatedly liking and unliking a post
  // shouldn't spam the author's notification list with identical rows.
  const dedupe = ['like', 'follow'].includes(type);
  if (dedupe) {
    return Notification.findOneAndUpdate(
      { recipient, actor, type, post, comment },
      { $set: { read: false, createdAt: new Date() }, $setOnInsert: { community, achievement } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  return Notification.create({ recipient, actor, type, post, comment, community, achievement });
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
