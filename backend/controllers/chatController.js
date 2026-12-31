import mongoose from 'mongoose';
import {
  Conversation,
  DirectMessage,
  User,
  Post,
  Follow,
  Squad,
  USER_CARD_FIELDS,
} from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getSafetySets, isBlockedBetween, areMutualFriends } from '../services/safetyService.js';
import { emitToConversation, emitToUser, isUserOnline } from '../services/socketService.js';
import { searchPlatformUsers, normalizeUserSearchQuery } from '../services/userSearchService.js';
import { assertCanViewPost } from '../services/feedService.js';
import { processUploadedPostMedia } from '../services/mediaService.js';
import { removeUploads } from '../utils/files.js';
import { toggleMessageReaction } from '../utils/reactions.js';

function canonicalPair(a, b) {
  const ids = [String(a), String(b)].sort();
  return { participantKey: `${ids[0]}_${ids[1]}`, participants: ids };
}

async function computeTotalUnreadDm(userId, blockedIds = new Set()) {
  const rows = await Conversation.find({ participants: userId })
    .select('participants unreadBy')
    .lean();
  const me = String(userId);
  let total = 0;
  for (const conv of rows) {
    const peer = (conv.participants || []).find((p) => String(p) !== me);
    if (peer && blockedIds.has(String(peer))) continue;
    const count = conv.unreadBy?.[me] ?? 0;
    total += count;
  }
  return total;
}

const DM_POST_SELECT = 'content kind media game author';

async function loadMutualFriendSet(userId) {
  const rows = await Follow.find({
    $or: [{ follower: userId }, { following: userId }],
  })
    .select('follower following')
    .lean();
  const me = String(userId);
  const following = new Set();
  const followers = new Set();
  for (const row of rows) {
    if (String(row.follower) === me) following.add(String(row.following));
    if (String(row.following) === me) followers.add(String(row.follower));
  }
  const mutual = new Set();
  for (const id of following) {
    if (followers.has(id)) mutual.add(id);
  }
  return mutual;
}

/** GET /api/chats/users?q=&limit=12 - indexed prefix search across active gamers. */
export const searchChatUsers = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 12));

  if (!normalizeUserSearchQuery(q)) {
    return res.json({ success: true, data: { items: [], meta: { cacheHit: false, tookMs: 0 } } });
  }

  const safety = await getSafetySets(req.userId);
  const result = await searchPlatformUsers({
    query: q,
    viewerId: req.userId,
    blockedIds: safety.bilateralBlockedIds,
    limit,
    excludeSelf: true,
    cardOnly: true,
  });

  res.json({
    success: true,
    data: {
      items: result.items,
      meta: { cacheHit: result.cacheHit, tookMs: result.tookMs },
    },
  });
});

/** GET /api/chats/unread-count */
export const getUnreadChatCount = asyncHandler(async (req, res) => {
  const safety = await getSafetySets(req.userId);
  const unread = await computeTotalUnreadDm(req.userId, safety.bilateralBlockedIds);
  res.json({ success: true, data: { unread } });
});

/**
 * GET /api/chats
 * Returns DM conversations, mutual friends eligible for 1-on-1 DMs, and
 * active Squad lobbies the user has joined (for unified chat navigation).
 */
export const listChats = asyncHandler(async (req, res) => {
  const viewer = String(req.userId);
  const now = new Date();

  const [safety, mutualFriendIds, rawConvs, mySquads] = await Promise.all([
    getSafetySets(req.userId),
    loadMutualFriendSet(req.userId),
    Conversation.find({ participants: req.userId })
      .sort({ lastMessageAt: -1 })
      .limit(60)
      .populate({ path: 'participants', select: USER_CARD_FIELDS })
      .lean(),
    Squad.find({
      currentPlayers: req.userId,
      status: { $in: ['open', 'full'] },
      expiresAt: { $gt: now },
    })
      .sort({ createdAt: -1 })
      .populate([
        { path: 'creator', select: USER_CARD_FIELDS },
        { path: 'game', select: 'title shortName slug cover platforms' },
        { path: 'currentPlayers', select: USER_CARD_FIELDS },
      ])
      .lean(),
  ]);

  const conversations = rawConvs
    .map((conv) => {
      const peer = (conv.participants || []).find((p) => String(p._id) !== viewer);
      if (!peer) return null;
      if (safety.bilateralBlockedIds.has(String(peer._id))) return null;
      const unreadCount = conv.unreadBy?.[viewer] ?? 0;
      const isFriend = mutualFriendIds.has(String(peer._id));
      return {
        _id: conv._id,
        peer: { ...peer, isOnline: isUserOnline(peer._id) },
        isFriend,
        unreadCount,
        lastMessageText: conv.lastMessageText || '',
        lastMessageSender: conv.lastMessageSender ? String(conv.lastMessageSender) : null,
        lastMessageAt: conv.lastMessageAt,
      };
    })
    .filter(Boolean);

  const visibleFriendIds = [...mutualFriendIds].filter(
    (id) => !safety.bilateralBlockedIds.has(id)
  );
  const rawFriends = visibleFriendIds.length
    ? await User.find({
        _id: { $in: visibleFriendIds },
        isSuspended: { $ne: true },
        onboardingCompleted: { $ne: false },
      })
        .select(USER_CARD_FIELDS)
        .sort({ displayName: 1 })
        .lean()
    : [];
  const friends = rawFriends.map((f) => ({ ...f, isOnline: isUserOnline(f._id) }));

  const squads = mySquads.filter((s) => !safety.bilateralBlockedIds.has(String(s.creator?._id || s.creator)));

  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  res.json({
    success: true,
    data: { conversations, friends, squads, unreadTotal },
  });
});

/** POST /api/chats/with/:userId - opens or creates a 1-on-1 conversation between friends. */
export const openConversation = asyncHandler(async (req, res) => {
  const targetId = req.params.userId;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');
  if (String(targetId) === String(req.userId)) throw ApiError.badRequest('You cannot message yourself');

  const target = await User.findById(targetId)
    .select(`${USER_CARD_FIELDS} isSuspended onboardingCompleted`)
    .lean();
  if (!target || target.isSuspended || target.onboardingCompleted === false) {
    throw ApiError.notFound('Gamer not found');
  }

  if (await isBlockedBetween(req.userId, targetId)) {
    throw ApiError.forbidden('Direct messages are unavailable because of a user block');
  }

  const { participantKey, participants } = canonicalPair(req.userId, targetId);
  let conv = await Conversation.findOne({ participantKey })
    .populate({ path: 'participants', select: USER_CARD_FIELDS })
    .lean();

  const isFriend = await areMutualFriends(req.userId, targetId);

  if (!conv) {
    const created = await Conversation.create({
      participants,
      participantKey,
      unreadBy: { [String(req.userId)]: 0, [String(targetId)]: 0 },
    });
    conv = await Conversation.findById(created._id)
      .populate({ path: 'participants', select: USER_CARD_FIELDS })
      .lean();
  }

  const viewer = String(req.userId);
  res.json({
    success: true,
    data: {
      conversation: {
        _id: conv._id,
        peer: (conv.participants || []).find((p) => String(p._id) !== viewer) || target,
        isFriend,
        unreadCount: conv.unreadBy?.[viewer] ?? 0,
        lastMessageText: conv.lastMessageText || '',
        lastMessageAt: conv.lastMessageAt,
      },
    },
  });
});

/** GET /api/chats/:id/messages */
export const getConversationMessages = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid conversation id');
  const conv = await Conversation.findById(req.params.id).lean();
  if (!conv) throw ApiError.notFound('Conversation not found');

  const viewer = String(req.userId);
  const peerId = (conv.participants || []).map(String).find((id) => id !== viewer);
  if (!(conv.participants || []).map(String).includes(viewer) || !peerId) {
    throw ApiError.forbidden('You do not have access to this conversation');
  }
  if (await isBlockedBetween(viewer, peerId)) {
    throw ApiError.forbidden('This conversation is blocked');
  }

  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 60));
  const messages = await DirectMessage.find({ conversation: conv._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate([
      { path: 'sender', select: USER_CARD_FIELDS },
      {
        path: 'replyTo',
        select: 'content sender attachments sharedPost createdAt',
        populate: { path: 'sender', select: USER_CARD_FIELDS },
      },
      {
        path: 'sharedPost',
        select: DM_POST_SELECT,
        populate: [
          { path: 'author', select: USER_CARD_FIELDS },
          { path: 'game', select: 'title shortName slug' },
        ],
      },
    ])
    .lean();

  // Mark messages sent to viewer as read.
  const now = new Date();
  await Promise.all([
    Conversation.findByIdAndUpdate(conv._id, { $set: { [`unreadBy.${viewer}`]: 0 } }),
    DirectMessage.updateMany(
      { conversation: conv._id, recipient: req.userId, readAt: null },
      { $set: { readAt: now } }
    ),
  ]);

  const isFriend = await areMutualFriends(viewer, peerId);

  res.json({
    success: true,
    data: {
      items: messages.reverse(),
      isFriend,
    },
  });
});

/** POST /api/chats/:id/messages */
export const sendDirectMessage = asyncHandler(async (req, res) => {
  const cleanup = async (media = []) => {
    const urls = (media.length ? media : (req.files || []).map((f) => `/uploads/posts/${f.filename}`))
      .flatMap((m) => (typeof m === 'string' ? [m] : [m.url, m.thumbnail]));
    if (urls.length) await removeUploads(urls);
  };

  let attachments = [];
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid conversation id');
    const conv = await Conversation.findById(req.params.id);
    if (!conv) throw ApiError.notFound('Conversation not found');

    const viewer = String(req.userId);
    const participantIds = (conv.participants || []).map(String);
    const peerId = participantIds.find((id) => id !== viewer);
    if (!participantIds.includes(viewer) || !peerId) {
      throw ApiError.forbidden('You do not have access to this conversation');
    }

    if (await isBlockedBetween(viewer, peerId)) {
      throw ApiError.forbidden('Direct messages are unavailable because of a user block');
    }

    const content = String(req.body?.content || '').trim();
    if (content.length > 2000) throw ApiError.badRequest('Message must be 2000 characters or fewer');
    const sharedPostId = req.body?.sharedPostId || null;
    const replyToId = req.body?.replyToId || null;

    let sharedPost = null;
    if (sharedPostId) {
      if (!mongoose.isValidObjectId(sharedPostId)) throw ApiError.badRequest('Invalid post id');
      sharedPost = await Post.findById(sharedPostId)
        .select('_id content kind author visibility isHidden')
        .lean();
      await assertCanViewPost(sharedPost, req.userId, req.user?.role);
    }

    let validReplyTo = null;
    if (replyToId) {
      if (!mongoose.isValidObjectId(replyToId)) throw ApiError.badRequest('Invalid reply message id');
      const replyTarget = await DirectMessage.findOne({ _id: replyToId, conversation: conv._id })
        .select('_id')
        .lean();
      if (!replyTarget) throw ApiError.notFound('Replied message was not found in this chat');
      validReplyTo = replyTarget._id;
    }

    attachments = await processUploadedPostMedia(req.files || []);
    if (!content && !sharedPost && attachments.length === 0) {
      throw ApiError.badRequest('Write a message, attach media, or share a post');
    }

    const message = await DirectMessage.create({
      conversation: conv._id,
      sender: req.userId,
      recipient: peerId,
      content,
      sharedPost: sharedPost ? sharedPost._id : null,
      attachments,
      replyTo: validReplyTo,
    });

    const preview = content
      ? content.slice(0, 120)
      : attachments.length > 0
      ? attachments[0].type === 'video'
        ? 'Sent a video clip'
        : 'Sent an image'
      : sharedPost?.kind === 'clip'
      ? 'Shared a gameplay clip'
      : 'Shared a post';

    const currentUnread = conv.unreadBy?.get(peerId) || 0;
    conv.lastMessageText = preview;
    conv.lastMessageSender = req.userId;
    conv.lastMessageAt = new Date();
    conv.unreadBy.set(peerId, currentUnread + 1);
    conv.unreadBy.set(viewer, 0);
    await conv.save();

    const populated = await DirectMessage.findById(message._id)
      .populate([
        { path: 'sender', select: USER_CARD_FIELDS },
        {
          path: 'replyTo',
          select: 'content sender attachments sharedPost createdAt',
          populate: { path: 'sender', select: USER_CARD_FIELDS },
        },
        {
          path: 'sharedPost',
          select: DM_POST_SELECT,
          populate: [
            { path: 'author', select: USER_CARD_FIELDS },
            { path: 'game', select: 'title shortName slug' },
          ],
        },
      ])
      .lean();

    emitToConversation(conv._id, 'dm:message', {
      conversationId: String(conv._id),
      message: populated,
    });

    const safety = await getSafetySets(peerId);
    const unreadTotal = await computeTotalUnreadDm(peerId, safety.bilateralBlockedIds);
    emitToUser(peerId, 'dm:notify', {
      conversationId: String(conv._id),
      unreadTotal,
      message: populated,
    });

    res.status(201).json({ success: true, data: { message: populated } });
  } catch (err) {
    await cleanup(attachments);
    throw err;
  }
});

/** POST /api/chats/:id/messages/:messageId/react */
export const reactToDirectMessage = asyncHandler(async (req, res) => {
  const { id, messageId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(messageId)) {
    throw ApiError.badRequest('Invalid chat or message id');
  }
  const conv = await Conversation.findById(id).select('participants').lean();
  if (!conv) throw ApiError.notFound('Conversation not found');

  const viewer = String(req.userId);
  const participantIds = (conv.participants || []).map(String);
  const peerId = participantIds.find((p) => p !== viewer);
  if (!participantIds.includes(viewer) || !peerId) {
    throw ApiError.forbidden('You do not have access to this conversation');
  }
  if (await isBlockedBetween(viewer, peerId)) {
    throw ApiError.forbidden('Reactions unavailable because of a user block');
  }

  const msg = await DirectMessage.findOne({ _id: messageId, conversation: conv._id });
  if (!msg) throw ApiError.notFound('Message not found');

  const reactions = await toggleMessageReaction(msg, req.userId, req.body?.emoji);
  emitToConversation(conv._id, 'dm:reaction', {
    conversationId: String(conv._id),
    messageId: String(msg._id),
    reactions,
  });

  res.json({ success: true, data: { messageId: String(msg._id), reactions } });
});

/** PUT /api/chats/:id/read */
export const markConversationRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid conversation id');
  const conv = await Conversation.findById(req.params.id).select('participants').lean();
  if (!conv) throw ApiError.notFound('Conversation not found');

  const viewer = String(req.userId);
  if (!(conv.participants || []).map(String).includes(viewer)) {
    throw ApiError.forbidden('You do not have access to this conversation');
  }

  await Promise.all([
    Conversation.findByIdAndUpdate(conv._id, { $set: { [`unreadBy.${viewer}`]: 0 } }),
    DirectMessage.updateMany(
      { conversation: conv._id, recipient: req.userId, readAt: null },
      { $set: { readAt: new Date() } }
    ),
  ]);

  res.json({ success: true, data: { conversationId: String(conv._id), unreadCount: 0 } });
});

export default {
  getUnreadChatCount,
  searchChatUsers,
  listChats,
  openConversation,
  getConversationMessages,
  sendDirectMessage,
  reactToDirectMessage,
  markConversationRead,
};

