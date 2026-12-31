import mongoose from 'mongoose';
import { Community, CommunityMember, Post, User, Game } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { escapeRegex } from '../utils/text.js';
import { COMMUNITY_TYPES, PLATFORMS, GENRES, POST_KINDS, REPUTATION } from '../utils/constants.js';
import { POST_POPULATE, decoratePosts } from '../services/feedService.js';
import { recordActivity } from '../services/progressionService.js';
import { getSafetySets } from '../services/safetyService.js';
import { fileToUrl } from '../middleware/upload.js';
import { removeUpload } from '../utils/files.js';

async function checkCommunityManager(community, userId, userRole) {
  if (!userId) return false;
  if (userRole === 'admin') return true;
  if (community.createdBy && String(community.createdBy?._id || community.createdBy) === String(userId)) {
    return true;
  }
  const m = await CommunityMember.findOne({
    community: community._id,
    user: userId,
    role: { $in: ['owner', 'moderator'] },
  })
    .select('_id')
    .lean();
  return Boolean(m);
}

async function assertCommunityManager(community, userId, userRole) {
  if (!userId) throw ApiError.unauthorized();
  const ok = await checkCommunityManager(community, userId, userRole);
  if (!ok) {
    throw ApiError.forbidden('Only community founders or moderators can manage this community');
  }
}

/**
 * GET /api/communities
 * ?type=game|platform|genre &search= &sort=members|new|posts
 * Grouped browsing is what the product plan calls for, so the response also
 * reports the type counts for the filter tabs.
 */
export const listCommunities = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 24, maxLimit: 60 });
  const { type, search, sort = 'members' } = req.query;

  const filter = {};
  if (type && COMMUNITY_TYPES.includes(type)) filter.type = type;
  if (search && search.trim()) {
    filter.name = new RegExp(escapeRegex(search.trim()), 'i');
  }

  const sorts = {
    members: { 'counts.members': -1, 'counts.posts': -1 },
    posts: { 'counts.posts': -1 },
    new: { createdAt: -1 },
    name: { name: 1 },
  };

  const [communities, total] = await Promise.all([
    Community.find(filter)
      .sort(sorts[sort] || sorts.members)
      .skip(skip)
      .limit(limit)
      .populate({ path: 'game', select: 'title slug cover' })
      .lean(),
    Community.countDocuments(filter),
  ]);

  // Flag the ones the viewer has already joined so buttons render correctly.
  let joined = new Set();
  if (req.userId && communities.length) {
    const rows = await CommunityMember.find({
      user: req.userId,
      community: { $in: communities.map((c) => c._id) },
    })
      .select('community')
      .lean();
    joined = new Set(rows.map((r) => String(r.community)));
  }

  const items = communities.map((c) => ({ ...c, isMember: joined.has(String(c._id)) }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** GET /api/communities/mine - the communities the signed-in user belongs to. */
export const getMyCommunities = asyncHandler(async (req, res) => {
  const rows = await CommunityMember.find({ user: req.userId })
    .sort({ joinedAt: -1 })
    .populate({ path: 'community', select: 'name slug type emoji icon counts isOfficial' })
    .lean();

  res.json({
    success: true,
    data: {
      items: rows
        .filter((r) => r.community)
        .map((r) => ({ ...r.community, role: r.role, joinedAt: r.joinedAt, isMember: true })),
    },
  });
});

/** GET /api/communities/:slug */
export const getCommunity = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  await community.populate([
    { path: 'game', select: 'title slug cover platforms genres' },
    { path: 'createdBy', select: 'username displayName avatar' },
  ]);

  let membership = null;
  if (req.userId) {
    membership = await CommunityMember.findOne({
      community: community._id,
      user: req.userId,
    }).lean();
  }

  const moderators = await CommunityMember.find({
    community: community._id,
    role: { $in: ['owner', 'moderator'] },
  })
    .populate({ path: 'user', select: 'username displayName avatar gamerId' })
    .limit(10)
    .lean();

  const canManage = await checkCommunityManager(community, req.userId, req.user?.role);

  res.json({
    success: true,
    data: {
      community: {
        ...community.toObject(),
        isMember: Boolean(membership),
        myRole: membership?.role || null,
        canManage,
      },
      moderators: moderators.map((m) => m.user).filter(Boolean),
    },
  });
});

/** GET /api/communities/:slug/posts - the community feed. */
export const getCommunityPosts = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  const { page, limit, skip } = getPagination(req.query);
  const safety = await getSafetySets(req.userId);

  const filter = {
    community: community._id,
    isHidden: { $ne: true },
    ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
  };
  if (req.query.kind && POST_KINDS.includes(req.query.kind)) filter.kind = req.query.kind;
  const sortSpec =
    req.query.sort === 'top'
      ? { 'counts.likes': -1, createdAt: -1 }
      : { isPinned: -1, createdAt: -1 };

  const [posts, total] = await Promise.all([
    Post.find(filter).sort(sortSpec).skip(skip).limit(limit).populate(POST_POPULATE).lean(),
    Post.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: buildPage({ items: await decoratePosts(posts, req.userId), total, page, limit }),
  });
});

/** GET /api/communities/:slug/members */
export const getCommunityMembers = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 24 });

  const filter = { community: community._id };
  const [rows, total] = await Promise.all([
    CommunityMember.find(filter)
      .sort({ role: 1, joinedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'user',
        select: 'username displayName avatar gamerId isCreator reputation counts platforms bio',
      })
      .lean(),
    CommunityMember.countDocuments(filter),
  ]);

  const items = rows
    .filter((r) => r.user)
    .map((r) => ({ ...r.user, role: r.role, joinedAt: r.joinedAt }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** POST /api/communities/:id/join */
export const joinCommunity = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.id);

  try {
    await CommunityMember.create({ community: community._id, user: req.userId, role: 'member' });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({
        success: true,
        data: { isMember: true, members: community.counts.members, alreadyMember: true },
      });
    }
    throw err;
  }

  const [updated] = await Promise.all([
    Community.findByIdAndUpdate(
      community._id,
      { $inc: { 'counts.members': 1 } },
      { new: true }
    ).select('counts'),
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.communities': 1 } }),
  ]);

  await recordActivity(req.userId, { reputation: REPUTATION.COMMUNITY_JOINED });

  res.json({ success: true, data: { isMember: true, members: updated.counts.members } });
});

/** DELETE /api/communities/:id/join */
export const leaveCommunity = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.id);

  const membership = await CommunityMember.findOne({
    community: community._id,
    user: req.userId,
  });
  if (!membership) {
    return res.json({ success: true, data: { isMember: false, members: community.counts.members } });
  }
  if (membership.role === 'owner') {
    throw ApiError.badRequest('An owner cannot leave their own community');
  }

  await membership.deleteOne();
  const [updated] = await Promise.all([
    Community.findByIdAndUpdate(
      community._id,
      { $inc: { 'counts.members': -1 } },
      { new: true }
    ).select('counts'),
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.communities': -1 } }),
  ]);

  res.json({
    success: true,
    data: { isMember: false, members: Math.max(0, updated.counts.members) },
  });
});

/**
 * POST /api/communities
 * User-created communities. The creator is recorded as the owner member so
 * membership rules work uniformly for official and user-made communities.
 */
export const createCommunity = asyncHandler(async (req, res) => {
  const { name, type, description, emoji, gameId, platform, genre, rules } = req.body;

  if (!name || !name.trim()) throw ApiError.badRequest('Community name is required');
  if (!COMMUNITY_TYPES.includes(type)) {
    throw ApiError.badRequest('Type must be one of: game, platform, genre');
  }

  const payload = {
    name: name.trim(),
    type,
    description: description?.trim() || '',
    emoji: emoji || (type === 'game' ? '🎮' : type === 'platform' ? '🖥️' : '⚔️'),
    rules: Array.isArray(rules)
      ? rules.map((r) => String(r || '').trim().slice(0, 200)).filter(Boolean).slice(0, 10)
      : [],
    createdBy: req.userId,
    isOfficial: false,
  };

  if (type === 'game') {
    if (!mongoose.isValidObjectId(gameId)) throw ApiError.badRequest('Pick a game for a game community');
    const game = await Game.findById(gameId).select('_id');
    if (!game) throw ApiError.notFound('Game not found');
    payload.game = game._id;
  }
  if (type === 'platform') {
    if (!PLATFORMS.includes(platform)) throw ApiError.badRequest('Unknown platform');
    payload.platform = platform;
  }
  if (type === 'genre') {
    if (!GENRES.includes(genre)) throw ApiError.badRequest('Unknown genre');
    payload.genre = genre;
  }

  const community = await Community.create(payload);

  await CommunityMember.create({ community: community._id, user: req.userId, role: 'owner' });
  await Promise.all([
    Community.findByIdAndUpdate(community._id, { $inc: { 'counts.members': 1 } }),
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.communities': 1 } }),
    payload.game ? Game.findByIdAndUpdate(payload.game, { $inc: { 'counts.communities': 1 } }) : null,
  ]);

  const fresh = await Community.findById(community._id).lean();
  res.status(201).json({
    success: true,
    data: { community: { ...fresh, isMember: true, myRole: 'owner' } },
  });
});

/** PUT /api/communities/:slug/settings - Founder/mod edit rules, description & emoji. */
export const updateCommunitySettings = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  await assertCommunityManager(community, req.userId, req.user?.role);

  const { description, emoji, rules } = req.body;
  if (description !== undefined) {
    community.description = String(description || '').trim().slice(0, 1000);
  }
  if (emoji !== undefined) {
    community.emoji = String(emoji || '').trim().slice(0, 8);
  }
  if (rules !== undefined) {
    if (!Array.isArray(rules)) throw ApiError.badRequest('Rules must be a list');
    community.rules = rules
      .map((r) => String(r || '').trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 10);
  }

  await community.save();
  res.json({ success: true, data: { community: { ...community.toObject(), canManage: true } } });
});

/** PUT /api/communities/:slug/banner  (multipart: banner) */
export const updateCommunityBanner = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No banner image uploaded');
  const community = await findCommunity(req.params.slug);
  await assertCommunityManager(community, req.userId, req.user?.role);

  const previous = community.banner;
  community.banner = fileToUrl(req.file, 'banners');
  await community.save();
  if (previous) await removeUpload(previous);

  res.json({ success: true, data: { banner: community.banner } });
});

/** DELETE /api/communities/:slug/banner */
export const removeCommunityBanner = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  await assertCommunityManager(community, req.userId, req.user?.role);

  const previous = community.banner;
  community.banner = '';
  await community.save();
  if (previous) await removeUpload(previous);

  res.json({ success: true, data: { banner: '' } });
});

/** PUT /api/communities/:slug/pins/:postId */
export const pinCommunityPost = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  await assertCommunityManager(community, req.userId, req.user?.role);

  if (!mongoose.isValidObjectId(req.params.postId)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findOne({ _id: req.params.postId, community: community._id, isHidden: { $ne: true } });
  if (!post) throw ApiError.notFound('Post not found in this community');

  if (!post.isPinned) {
    const pinnedCount = await Post.countDocuments({ community: community._id, isPinned: true, isHidden: { $ne: true } });
    if (pinnedCount >= 3) {
      throw ApiError.badRequest('You can pin up to 3 posts per community. Unpin one first.');
    }
    post.isPinned = true;
    await post.save();
  }

  res.json({ success: true, data: { postId: String(post._id), isPinned: true } });
});

/** DELETE /api/communities/:slug/pins/:postId */
export const unpinCommunityPost = asyncHandler(async (req, res) => {
  const community = await findCommunity(req.params.slug);
  await assertCommunityManager(community, req.userId, req.user?.role);

  if (!mongoose.isValidObjectId(req.params.postId)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findOne({ _id: req.params.postId, community: community._id });
  if (!post) throw ApiError.notFound('Post not found in this community');

  post.isPinned = false;
  await post.save();

  res.json({ success: true, data: { postId: String(post._id), isPinned: false } });
});

/** Accept either a slug or an ObjectId. */
async function findCommunity(slugOrId) {
  const key = String(slugOrId || '');
  const community = mongoose.isValidObjectId(key)
    ? await Community.findById(key)
    : await Community.findOne({ slug: key.toLowerCase() });
  if (!community) throw ApiError.notFound('Community not found');
  return community;
}

export default {
  listCommunities,
  getMyCommunities,
  getCommunity,
  getCommunityPosts,
  getCommunityMembers,
  joinCommunity,
  leaveCommunity,
  createCommunity,
  updateCommunitySettings,
  updateCommunityBanner,
  removeCommunityBanner,
  pinCommunityPost,
  unpinCommunityPost,
};
