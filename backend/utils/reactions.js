import ApiError from './ApiError.js';
import { CHAT_REACTIONS } from './constants.js';

/**
 * Toggle a single emoji reaction for `userId` on a DirectMessage or SquadMessage doc.
 * Drops empty reaction buckets cleanly and returns sanitized reaction groups.
 */
export async function toggleMessageReaction(messageDoc, userId, rawEmoji) {
  const emoji = String(rawEmoji || '').trim();
  if (!CHAT_REACTIONS.includes(emoji)) {
    throw ApiError.badRequest('Unsupported reaction emoji');
  }

  const me = String(userId);
  const groups = Array.isArray(messageDoc.reactions) ? [...messageDoc.reactions] : [];
  const existingIdx = groups.findIndex((g) => g.emoji === emoji);

  if (existingIdx >= 0) {
    const users = (groups[existingIdx].users || []).map(String);
    if (users.includes(me)) {
      const remaining = groups[existingIdx].users.filter((u) => String(u) !== me);
      if (remaining.length > 0) groups[existingIdx].users = remaining;
      else groups.splice(existingIdx, 1);
    } else {
      groups[existingIdx].users.push(userId);
    }
  } else {
    groups.push({ emoji, users: [userId] });
  }

  messageDoc.reactions = groups;
  await messageDoc.save();
  return messageDoc.reactions;
}

export default { toggleMessageReaction };
