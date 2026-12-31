import { User, Game, Community, Post, CommunityMember, Follow } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { escapeRegex } from '../utils/text.js';
import { POST_POPULATE, decoratePosts } from '../services/feedService.js';
import { getSafetySets } from '../services/safetyService.js';
import { searchPlatformUsers } from '../services/userSearchService.js';

/**
 * GET /api/search?q=&type=all|gamers|games|communities|posts
 *
 * Uses anchored regex rather than MongoDB $text search: users type partial
 * words into a search box ("valo" should find Valorant), and $text only matches
 * whole tokens. The query is escaped before it reaches the RegExp.
 */
export const search = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const type = req.query.type || 'all';
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 8));

  if (!q) {
    return res.json({
      success: true,
      data: { query: '', gamers: [], games: [], communities: [], posts: [] },
    });
  }

  const rx = new RegExp(escapeRegex(q), 'i');
  const wants = (kind) => type === 'all' || type === kind;
  const safety = await getSafetySets(req.userId);

  const [gamers, games, communities, posts] = await Promise.all([
    wants('gamers')
      ? searchPlatformUsers({
          query: q,
          viewerId: req.userId || null,
          blockedIds: safety.bilateralBlockedIds,
          limit,
          excludeSelf: false,
          cardOnly: false,
        }).then((r) => r.items)
      : [],
    wants('games')
      ? Game.find({ $or: [{ title: rx }, { shortName: rx }, { developer: rx }] })
          .select('title slug shortName cover platforms genres counts')
          .sort({ 'counts.players': -1 })
          .limit(limit)
          .lean()
      : [],
    wants('communities')
      ? Community.find({ $or: [{ name: rx }, { description: rx }] })
          .select('name slug type emoji icon counts isOfficial')
          .sort({ 'counts.members': -1 })
          .limit(limit)
          .lean()
      : [],
    wants('posts')
      ? Post.find({
          visibility: 'public',
          isHidden: { $ne: true },
          ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
          $or: [{ content: rx }, { tags: q.toLowerCase().replace(/^#/, '') }],
        })
          .sort({ createdAt: -1 })
          .limit(limit)
          .populate(POST_POPULATE)
          .lean()
      : [],
  ]);

  // Mark relationship state so the result list can render Follow / Joined buttons.
  let followingSet = new Set();
  let memberSet = new Set();
  if (req.userId) {
    const [f, m] = await Promise.all([
      gamers.length
        ? Follow.find({ follower: req.userId, following: { $in: gamers.map((g) => g._id) } })
            .select('following')
            .lean()
        : [],
      communities.length
        ? CommunityMember.find({
            user: req.userId,
            community: { $in: communities.map((c) => c._id) },
          })
            .select('community')
            .lean()
        : [],
    ]);
    followingSet = new Set(f.map((r) => String(r.following)));
    memberSet = new Set(m.map((r) => String(r.community)));
  }

  res.json({
    success: true,
    data: {
      query: q,
      gamers: gamers.map((g) => ({
        ...g,
        isFollowing: followingSet.has(String(g._id)),
        isSelf: Boolean(req.userId && String(g._id) === String(req.userId)),
      })),
      games,
      communities: communities.map((c) => ({ ...c, isMember: memberSet.has(String(c._id)) })),
      posts: await decoratePosts(posts, req.userId),
    },
  });
});

/**
 * GET /api/search/explore
 * Everything the Explore page needs in a single request: trending posts, fresh
 * clips, top creators, popular communities and the most-used tags.
 */
export const explore = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const safety = await getSafetySets(req.userId);
  const hiddenMatch = safety.hiddenAuthorObjectIds.length
    ? { author: { $nin: safety.hiddenAuthorObjectIds } }
    : {};
  const blockedCreatorMatch = safety.bilateralBlockedObjectIds.length
    ? { _id: { $nin: safety.bilateralBlockedObjectIds } }
    : {};

  const [trendingPosts, clips, creators, communities, tags] = await Promise.all([
    Post.find({ visibility: 'public', isHidden: { $ne: true }, ...hiddenMatch, createdAt: { $gte: since } })
      .sort({ 'counts.likes': -1, 'counts.comments': -1, createdAt: -1 })
      .limit(12)
      .populate(POST_POPULATE)
      .lean(),
    Post.find({ visibility: 'public', isHidden: { $ne: true }, ...hiddenMatch, kind: 'clip' })
      .sort({ createdAt: -1 })
      .limit(12)
      .populate(POST_POPULATE)
      .lean(),
    User.find({ isSuspended: { $ne: true }, onboardingCompleted: { $ne: false }, ...blockedCreatorMatch })
      .sort({ reputation: -1, 'counts.followers': -1 })
      .limit(8)
      .select('username displayName avatar gamerId isCreator reputation counts bio platforms gamingAccounts gamingRanks')
      .lean(),
    Community.find({})
      .sort({ 'counts.members': -1 })
      .limit(8)
      .select('name slug type emoji icon counts isOfficial')
      .lean(),
    Post.aggregate([
      { $match: { visibility: 'public', isHidden: { $ne: true }, ...hiddenMatch, createdAt: { $gte: since }, tags: { $ne: [] } } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
      { $project: { _id: 0, tag: '$_id', count: 1 } },
    ]),
  ]);

  // If the install is new there may be no posts in the last week - fall back to
  // all-time so Explore isn't empty.
  let posts = trendingPosts;
  if (!posts.length) {
    posts = await Post.find({ visibility: 'public', isHidden: { $ne: true }, ...hiddenMatch })
      .sort({ 'counts.likes': -1, createdAt: -1 })
      .limit(12)
      .populate(POST_POPULATE)
      .lean();
  }

  res.json({
    success: true,
    data: {
      trendingPosts: await decoratePosts(posts, req.userId),
      clips: await decoratePosts(clips, req.userId),
      creators,
      communities,
      tags,
    },
  });
});

/** GET /api/search/tags/:tag - posts for a hashtag. */
export const getPostsByTag = asyncHandler(async (req, res) => {
  const tag = String(req.params.tag || '').toLowerCase().replace(/^#/, '');
  const { page, limit, skip } = getPagination(req.query);

  const filter = { visibility: 'public', isHidden: { $ne: true }, tags: tag };
  const [posts, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POST_POPULATE).lean(),
    Post.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      tag,
      ...buildPage({ items: await decoratePosts(posts, req.userId), total, page, limit }),
    },
  });
});

export default { search, explore, getPostsByTag };
