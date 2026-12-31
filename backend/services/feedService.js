import ApiError from '../utils/ApiError.js';
import { Follow, Like, Bookmark, CommunityMember } from '../models/index.js';
import { isBlockedBetween } from './safetyService.js';
import { USER_CARD_FIELDS } from '../models/User.js';
import { GAME_CARD_FIELDS } from '../models/Game.js';
import { COMMUNITY_CARD_FIELDS } from '../models/Community.js';

/**
 * Shared populate spec so every endpoint that returns a post returns the same
 * shape. The frontend PostCard can then be used everywhere without special
 * cases, which is exactly the frontend/backend drift this project wants to avoid.
 */
export const POST_POPULATE = [
  { path: 'author', select: USER_CARD_FIELDS },
  { path: 'game', select: GAME_CARD_FIELDS },
  { path: 'community', select: COMMUNITY_CARD_FIELDS },
  { path: 'achievement', select: 'key title emoji rarity' },
];

export const COMMENT_POPULATE = [{ path: 'author', select: USER_CARD_FIELDS }];

/** IDs of everyone this user follows. */
export async function getFollowingIds(userId) {
  if (!userId) return [];
  const rows = await Follow.find({ follower: userId }).select('following').lean();
  return rows.map((r) => r.following);
}

export async function getFollowerIds(userId) {
  if (!userId) return [];
  const rows = await Follow.find({ following: userId }).select('follower').lean();
  return rows.map((r) => r.follower);
}

export async function getMemberCommunityIds(userId) {
  if (!userId) return [];
  const rows = await CommunityMember.find({ user: userId }).select('community').lean();
  return rows.map((r) => r.community);
}

/**
 * Public listing filter: moderated (hidden) posts stay out unless the viewer
 * is the author - people can still find and delete their own flagged posts.
 */
export function publicPostFilter(viewerId = null) {
  return viewerId ? { isHidden: { $ne: true } } : { isHidden: { $ne: true } };
}

/**
 * Attach viewer-specific flags to a list of posts.
 * Two extra queries for the whole page rather than two per post.
 */
export async function decoratePosts(posts, viewerId) {
  const list = Array.isArray(posts) ? posts : [posts];
  if (!list.length) return Array.isArray(posts) ? [] : null;

  const ids = list.map((p) => p._id);

  let likedSet = new Set();
  let savedSet = new Set();
  if (viewerId) {
    const [likes, saves] = await Promise.all([
      Like.find({ user: viewerId, targetType: 'Post', target: { $in: ids } })
        .select('target')
        .lean(),
      Bookmark.find({ user: viewerId, post: { $in: ids } })
        .select('post')
        .lean(),
    ]);
    likedSet = new Set(likes.map((l) => String(l.target)));
    savedSet = new Set(saves.map((b) => String(b.post)));
  }

  const decorated = list.map((post) => {
    const plain = typeof post.toObject === 'function' ? post.toObject() : post;
    return {
      ...plain,
      isLiked: likedSet.has(String(plain._id)),
      isBookmarked: savedSet.has(String(plain._id)),
      isOwn: Boolean(viewerId && String(plain.author?._id || plain.author) === String(viewerId)),
    };
  });

  return Array.isArray(posts) ? decorated : decorated[0];
}

export async function decorateComments(comments, viewerId) {
  const list = Array.isArray(comments) ? comments : [comments];
  if (!list.length) return Array.isArray(comments) ? [] : null;

  let likedSet = new Set();
  if (viewerId) {
    const likes = await Like.find({
      user: viewerId,
      targetType: 'Comment',
      target: { $in: list.map((c) => c._id) },
    })
      .select('target')
      .lean();
    likedSet = new Set(likes.map((l) => String(l.target)));
  }

  const decorated = list.map((comment) => {
    const plain = typeof comment.toObject === 'function' ? comment.toObject() : comment;
    return {
      ...plain,
      isLiked: likedSet.has(String(plain._id)),
      isOwn: Boolean(viewerId && String(plain.author?._id || plain.author) === String(viewerId)),
    };
  });

  return Array.isArray(comments) ? decorated : decorated[0];
}

/**
 * What a given viewer is allowed to see from a given author.
 *  - public    : everyone
 *  - followers : the author and people who follow them
 *  - community : members of that community (handled by the community feed)
 */
export function visibilityFilter(viewerId, { isSelf = false, isFollowing = false } = {}) {
  if (isSelf) return {};
  const allowed = ['public'];
  if (viewerId && isFollowing) allowed.push('followers');
  return { visibility: { $in: allowed } };
}

/**
 * Enforce hidden-post and followers-only post authorization consistently
 * across post details, comments, likes, and bookmarks.
 */
export async function assertCanViewPost(post, viewerId = null, viewerRole = null) {
  if (!post) throw ApiError.notFound('Post not found');
  const authorId = String(post.author?._id || post.author);
  const isOwner = Boolean(viewerId && authorId === String(viewerId));
  const isAdmin = viewerRole === 'admin';

  if (post.isHidden && !isOwner && !isAdmin) {
    throw ApiError.notFound('Post not found');
  }

  if (viewerId && !isOwner && (await isBlockedBetween(viewerId, authorId))) {
    throw ApiError.notFound('Post not found');
  }

  if (post.visibility === 'followers' && !isOwner && !isAdmin) {
    const allowed = viewerId
      ? await Follow.exists({ follower: viewerId, following: authorId })
      : false;
    if (!allowed) throw ApiError.forbidden('This post is only visible to followers');
  }
}

export default {
  POST_POPULATE,
  COMMENT_POPULATE,
  getFollowingIds,
  getFollowerIds,
  getMemberCommunityIds,
  publicPostFilter,
  decoratePosts,
  decorateComments,
  visibilityFilter,
  assertCanViewPost,
};
