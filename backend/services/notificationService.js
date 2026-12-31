import { Notification, User } from '../models/index.js';
import { isBlockedBetween } from './safetyService.js';
import { emitToUser } from './socketService.js';

/**
 * Create a notification. Returns null when acting on yourself or blocked.
 * Pushes real-time badge updates over Socket.IO when available.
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
  if (actor && String(actor) === String(recipient)) return null;
  if (actor && (await isBlockedBetween(recipient, actor))) return null;

  const dedupe = ['like', 'follow', 'squad_invite'].includes(type);
  let doc;
  if (dedupe) {
    doc = await Notification.findOneAndUpdate(
      { recipient, actor, type, post, comment, squad },
      { $set: { read: false, createdAt: new Date() }, $setOnInsert: { community, achievement } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } else {
    doc = await Notification.create({
      recipient,
      actor,
      type,
      post,
      comment,
      community,
      achievement,
      squad,
    });
  }

  try {
    const unread = await Notification.countDocuments({ recipient, read: false });
    const actorCard = actor
      ? await User.findById(actor).select('username displayName avatar').lean()
      : null;
    emitToUser(recipient, 'notification:new', {
      unread,
      type,
      actor: actorCard,
    });
  } catch {
    // Non-fatal if socket broadcast fails
  }

  return doc;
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
