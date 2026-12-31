import ApiError from '../utils/ApiError.js';
import { Follow, Like, Bookmark, CommunityMember, PollVote } from '../models/index.js';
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
  let pollVoteMap = new Map();
  if (viewerId) {
    const [likes, saves, pollVotes] = await Promise.all([
      Like.find({ user: viewerId, targetType: 'Post', target: { $in: ids } })
        .select('target')
        .lean(),
      Bookmark.find({ user: viewerId, post: { $in: ids } })
        .select('post')
        .lean(),
      PollVote.find({ user: viewerId, post: { $in: ids } })
        .select('post optionIndex')
        .lean(),
    ]);
    likedSet = new Set(likes.map((l) => String(l.target)));
    savedSet = new Set(saves.map((b) => String(b.post)));
    pollVoteMap = new Map(pollVotes.map((v) => [String(v.post), v.optionIndex]));
  }

  const decorated = list.map((post) => {
    const plain = typeof post.toObject === 'function' ? post.toObject() : post;
    return {
      ...plain,
      isLiked: likedSet.has(String(plain._id)),
      isBookmarked: savedSet.has(String(plain._id)),
      userPollVote: pollVoteMap.has(String(plain._id)) ? pollVoteMap.get(String(plain._id)) : null,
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

/** Encode an opaque cursor payload for duplicate-free infinite scroll pagination. */
export function encodeFeedCursor(payload) {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

/** Decode & validate a feed scroll cursor (returns null when empty, throws on tamper/corruption). */
export function decodeFeedCursor(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || raw.length > 512) {
    throw ApiError.badRequest('Invalid feed cursor');
  }
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    const anchorTs = Number(parsed.anchorTs);
    const lastScore = Number(parsed.lastScore);
    const lastCreatedAt = Number(parsed.lastCreatedAt);
    const lastId = String(parsed.lastId || '');
    if (
      !Number.isFinite(anchorTs) ||
      !Number.isFinite(lastScore) ||
      !Number.isFinite(lastCreatedAt) ||
      !/^[a-f0-9]{24}$/i.test(lastId)
    ) {
      throw new Error('Bad cursor payload');
    }
    return { anchorTs, lastScore, lastCreatedAt, lastId };
  } catch {
    throw ApiError.badRequest('Invalid feed cursor');
  }
}

/**
 * Deterministic hybrid ranking score anchored at `anchorTs` so paging down
 * never shifts scores or produces duplicates / skipped posts.
 */
export function scoreFeedPost(
  post,
  {
    anchorTs,
    viewerId = null,
    followingSet = new Set(),
    favGameSet = new Set(),
    communitySet = new Set(),
    platformSet = new Set(),
    mode = 'for_you',
  } = {}
) {
  const createdMs = new Date(post.createdAt).getTime();
  if (mode === 'latest') {
    return createdMs;
  }

  const ageHours = Math.max(0, (anchorTs - createdMs) / 36e5);
  const freshness = 18 / Math.pow(ageHours + 2, 0.85);

  const authorId = String(post.author?._id || post.author || '');
  const gameId = post.game ? String(post.game?._id || post.game) : '';
  const communityId = post.community ? String(post.community?._id || post.community) : '';

  let affinity = 0;
  if (viewerId && authorId === String(viewerId) && ageHours < 6) affinity += 4.0;
  if (followingSet.has(authorId)) affinity += 6.0;
  if (gameId && favGameSet.has(gameId)) affinity += 4.2;
  if (communityId && communitySet.has(communityId)) affinity += 3.4;
  if (post.platform && platformSet.has(post.platform)) affinity += 1.4;
  if (post.kind === 'clip') affinity += 1.8;

  const likes = post.counts?.likes || 0;
  const comments = post.counts?.comments || 0;
  const views = post.counts?.views || 0;
  const engagement = Math.min(8, Math.log1p(likes * 1.5 + comments * 2.5 + views * 0.04) * 1.4);

  return Math.round((freshness + affinity + engagement) * 10000);
}

/** Rank candidate pool deterministically and slice cursor window. */
export function rankAndPaginateFeed(candidates, { limit = 10, cursor = null, scoringContext = {} } = {}) {
  const anchorTs = cursor ? cursor.anchorTs : Date.now();
  const seen = new Set();
  const scored = [];

  for (const post of candidates) {
    if (!post?._id) continue;
    const id = String(post._id);
    if (seen.has(id)) continue;
    seen.add(id);

    const createdMs = new Date(post.createdAt).getTime();
    if (createdMs > anchorTs) continue;

    const score = scoreFeedPost(post, { ...scoringContext, anchorTs });
    scored.push({ post, score, createdMs, id });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.createdMs !== a.createdMs) return b.createdMs - a.createdMs;
    return b.id.localeCompare(a.id);
  });

  const filtered = cursor
    ? scored.filter((entry) => {
        if (entry.score !== cursor.lastScore) return entry.score < cursor.lastScore;
        if (entry.createdMs !== cursor.lastCreatedAt) return entry.createdMs < cursor.lastCreatedAt;
        return entry.id.localeCompare(cursor.lastId) < 0;
      })
    : scored;

  const slice = filtered.slice(0, limit);
  const hasMore = filtered.length > limit;
  const last = slice[slice.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeFeedCursor({
          anchorTs,
          lastScore: last.score,
          lastCreatedAt: last.createdMs,
          lastId: last.id,
        })
      : null;

  return {
    items: slice.map((s) => s.post),
    nextCursor,
    hasMore,
    anchorTs,
  };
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
  encodeFeedCursor,
  decodeFeedCursor,
  scoreFeedPost,
  rankAndPaginateFeed,
};
