import mongoose from 'mongoose';
import fs from 'fs/promises';
import {
  User,
  Post,
  Comment,
  Follow,
  Game,
  Community,
  CommunityMember,
  UserAchievement,
  Like,
  Bookmark,
  Notification,
  Report,
  Squad,
  SquadMessage,
  Conversation,
  DirectMessage,
  Block,
  Mute,
  OtpChallenge,
  OAuthExchange,
} from '../models/index.js';
import { getSafetySets, isBlockedBetween } from '../services/safetyService.js';
import { invalidateUserSearchCache } from '../services/userSearchService.js';
import { levelProgress } from '../utils/level.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { removeUpload } from '../utils/files.js';
import { sanitizeExternalUrl } from '../utils/text.js';
import { fileToUrl } from '../middleware/upload.js';
import { PLATFORMS, GENRES, POST_KINDS, SQUAD_REGIONS } from '../utils/constants.js';
import { getOnlineUserIds, isUserOnline, emitGlobal } from '../services/socketService.js';
import {
  POST_POPULATE,
  decoratePosts,
  visibilityFilter,
} from '../services/feedService.js';
import { recordActivity } from '../services/progressionService.js';

/**
 * Shared guard for the /users/me/* self-service routes. Suspended accounts
 * keep their data but can't act until an admin lifts the suspension.
 */
function assertNotSuspended(user) {
  if (user.isSuspended) {
    throw ApiError.forbidden(
      `Your account is suspended${user.suspensionReason ? ` (${user.suspensionReason})` : ''}. Contact support if you think this is a mistake.`
    );
  }
}

/** Look a user up by username (the public identifier used in URLs). */
async function findByUsername(username) {
  const user = await User.findOne({
    username: String(username || '').toLowerCase(),
    onboardingCompleted: { $ne: false },
  }).populate([
    { path: 'favoriteGames', select: 'title slug shortName cover platforms genres' },
    { path: 'currentlyPlaying.game', select: 'title slug shortName cover platforms' },
  ]);
  if (!user) throw ApiError.notFound('No gamer found with that username');
  return user;
}

/**
 * GET /api/users/:username
 * The gamer profile: identity, platforms, currently playing, favourites, counts.
 */
export const getProfile = asyncHandler(async (req, res) => {
  const user = await findByUsername(req.params.username);
  const viewerId = req.userId;
  const isSelf = Boolean(viewerId && String(viewerId) === String(user._id));

  let isFollowing = false;
  let followsYou = false;
  let isBlocked = false;
  let isMuted = false;

  if (viewerId && !isSelf) {
    const [a, b, safety] = await Promise.all([
      Follow.exists({ follower: viewerId, following: user._id }),
      Follow.exists({ follower: user._id, following: viewerId }),
      getSafetySets(viewerId),
    ]);
    if (safety.blockedByIds.has(String(user._id))) {
      throw ApiError.notFound('No gamer found with that username');
    }
    isFollowing = Boolean(a);
    followsYou = Boolean(b);
    isBlocked = safety.blockedIds.has(String(user._id));
    isMuted = safety.mutedIds.has(String(user._id));
  }

  const isFriend = Boolean(isFollowing && followsYou);

  res.json({
    success: true,
    data: {
      user: {
        ...user.toPublicJSON(),
        isOnline: isUserOnline(user._id),
        isFollowing,
        followsYou,
        isFriend,
        canMessage: !isBlocked,
        isBlocked,
        isMuted,
        isSelf,
      },
    },
  });
});

/**
 * GET /api/users/:username/posts
 * Respects visibility: followers-only posts are hidden unless you follow them.
 */
export const getUserPosts = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    username: String(req.params.username || '').toLowerCase(),
    onboardingCompleted: { $ne: false },
  })
    .select('_id isSuspended')
    .lean();
  if (!user || user.isSuspended) throw ApiError.notFound('No gamer found with that username');

  const viewerId = req.userId;
  const isSelf = Boolean(viewerId && String(viewerId) === String(user._id));
  const { page, limit, skip } = getPagination(req.query);

  if (viewerId && !isSelf && (await isBlockedBetween(viewerId, user._id))) {
    return res.json({ success: true, data: buildPage({ items: [], total: 0, page, limit }) });
  }

  const isFollowing = viewerId && !isSelf
    ? Boolean(await Follow.exists({ follower: viewerId, following: user._id }))
    : false;
  const filter = {
    author: user._id,
    isHidden: { $ne: true },
    ...visibilityFilter(viewerId, { isSelf, isFollowing }),
  };
  if (isSelf) delete filter.isHidden; // authors see their own moderated posts
  if (req.query.kind && POST_KINDS.includes(req.query.kind)) filter.kind = req.query.kind;

  const [posts, total] = await Promise.all([
    Post.find(filter)
      .sort({ isPinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate(POST_POPULATE)
      .lean(),
    Post.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: buildPage({ items: await decoratePosts(posts, viewerId), total, page, limit }),
  });
});

/**
 * PUT /api/users/me
 * Whitelisted profile fields only - never trust req.body wholesale.
 */
export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertNotSuspended(user);

  const { displayName, bio, location, preferredRegion, lfgStatus, platforms, genres, accent, links } = req.body;

  if (displayName !== undefined) user.displayName = displayName;
  if (bio !== undefined) user.bio = bio;
  if (location !== undefined) user.location = location;
  if (preferredRegion !== undefined && SQUAD_REGIONS.includes(preferredRegion)) {
    user.preferredRegion = preferredRegion;
  }
  if (lfgStatus !== undefined) user.lfgStatus = Boolean(lfgStatus);
  if (accent !== undefined) user.accent = accent;

  if (Array.isArray(platforms)) {
    user.platforms = [...new Set(platforms.filter((p) => PLATFORMS.includes(p)))];
  }
  if (Array.isArray(genres)) {
    user.genres = [...new Set(genres.filter((g) => GENRES.includes(g)))];
  }
  if (links && typeof links === 'object') {
    for (const key of ['youtube', 'twitch', 'discord', 'steam', 'x', 'instagram']) {
      if (links[key] !== undefined) {
        const clean = sanitizeExternalUrl(links[key], { maxLen: 200 });
        if (clean === null) {
          throw ApiError.badRequest(`Invalid URL for ${key} link`);
        }
        user.links[key] = clean;
      }
    }
  }

  await user.save();
  if (displayName !== undefined) invalidateUserSearchCache();
  await user.populate([
    { path: 'favoriteGames', select: 'title slug shortName cover platforms genres' },
    { path: 'currentlyPlaying.game', select: 'title slug shortName cover platforms' },
  ]);
  const full = await User.findById(user._id).select('+password').populate([
    { path: 'favoriteGames', select: 'title slug shortName cover platforms genres' },
    { path: 'currentlyPlaying.game', select: 'title slug shortName cover platforms' },
  ]);

  res.json({ success: true, data: { user: full.toPrivateJSON() } });
});

/** PUT /api/users/me/avatar  (multipart: avatar) */
export const updateAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No image uploaded');
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertNotSuspended(user);

  const previous = user.avatar;
  user.avatar = fileToUrl(req.file, 'avatars');
  if (user.onboardingStep === 'profile_image') {
    user.onboardingStep = 'cover_image';
  }
  await user.save();
  invalidateUserSearchCache();
  if (previous) await removeUpload(previous);

  res.json({ success: true, data: { avatar: user.avatar, onboardingStep: user.onboardingStep } });
});

/** PUT /api/users/me/banner  (multipart: banner) */
export const updateBanner = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No image uploaded');
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertNotSuspended(user);

  const previous = user.banner;
  user.banner = fileToUrl(req.file, 'banners');
  if (user.onboardingStep === 'cover_image') {
    user.onboardingStep = 'verify';
  }
  await user.save();
  if (previous) await removeUpload(previous);

  res.json({ success: true, data: { banner: user.banner, onboardingStep: user.onboardingStep } });
});

// ---------------------------------------------------------------------------
// Gaming identity: favourite games and currently playing
// ---------------------------------------------------------------------------

/** POST /api/users/me/favorites/:gameId */
export const addFavoriteGame = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  if (!mongoose.isValidObjectId(gameId)) throw ApiError.badRequest('Invalid game id');

  const game = await Game.findById(gameId).select('_id');
  if (!game) throw ApiError.notFound('Game not found');

  const user = await User.findById(req.userId);
  assertNotSuspended(user);
  if (user.favoriteGames.length >= 20) {
    throw ApiError.badRequest('You can keep up to 20 favourite games');
  }
  const already = user.favoriteGames.some((g) => String(g) === String(gameId));
  if (already) throw ApiError.conflict('That game is already in your favourites');

  user.favoriteGames.push(game._id);
  user.counts.games = user.favoriteGames.length;
  await user.save();

  await Game.findByIdAndUpdate(gameId, { $inc: { 'counts.players': 1 } });
  await recordActivity(req.userId, { reputation: 0 });

  await user.populate({ path: 'favoriteGames', select: 'title slug shortName cover platforms genres' });
  res.json({ success: true, data: { favoriteGames: user.favoriteGames } });
});

/** DELETE /api/users/me/favorites/:gameId */
export const removeFavoriteGame = asyncHandler(async (req, res) => {
  const { gameId } = req.params;
  const user = await User.findById(req.userId);
  const before = user.favoriteGames.length;
  user.favoriteGames = user.favoriteGames.filter((g) => String(g) !== String(gameId));
  if (user.favoriteGames.length === before) throw ApiError.notFound('That game is not in your favourites');

  user.counts.games = user.favoriteGames.length;
  await user.save();
  await Game.findByIdAndUpdate(gameId, { $inc: { 'counts.players': -1 } });

  await user.populate({ path: 'favoriteGames', select: 'title slug shortName cover platforms genres' });
  res.json({ success: true, data: { favoriteGames: user.favoriteGames } });
});

/** PUT /api/users/me/currently-playing  { gameId, platform, note } */
export const setCurrentlyPlaying = asyncHandler(async (req, res) => {
  const { gameId, platform, note } = req.body;
  if (!mongoose.isValidObjectId(gameId)) throw ApiError.badRequest('Invalid game id');

  const game = await Game.findById(gameId).select('_id');
  if (!game) throw ApiError.notFound('Game not found');
  if (platform && !PLATFORMS.includes(platform)) throw ApiError.badRequest('Unknown platform');

  const user = await User.findById(req.userId);
  user.currentlyPlaying = { game: game._id, platform, note: note || '', since: new Date() };
  await user.save();

  await user.populate({ path: 'currentlyPlaying.game', select: 'title slug shortName cover platforms' });
  res.json({ success: true, data: { currentlyPlaying: user.currentlyPlaying } });
});

/** DELETE /api/users/me/currently-playing */
export const clearCurrentlyPlaying = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  user.currentlyPlaying = { game: null, platform: undefined, note: '', since: null };
  await user.save();
  res.json({ success: true, data: { currentlyPlaying: null } });
});

// ---------------------------------------------------------------------------
// Saved posts and account deletion
// ---------------------------------------------------------------------------

/**
 * GET /api/users/me/bookmarks
 * Lives here rather than under /posts so the literal path wins over
 * /users/:username without route-order gymnastics.
 */
export const getMySavedPosts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);

  const filter = { user: req.userId };
  const [rows, total] = await Promise.all([
    Bookmark.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'post', populate: POST_POPULATE })
      .lean(),
    Bookmark.countDocuments(filter),
  ]);

  const posts = rows.map((r) => r.post).filter(Boolean);
  res.json({
    success: true,
    data: buildPage({ items: await decoratePosts(posts, req.userId), total, page, limit }),
  });
});

/**
 * DELETE /api/users/me
 * Self-service account deletion (GDPR-style). Requires the current password.
 * Removes or anonymises everything the user created, then removes the account.
 */
export const deleteMyAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;
  const user = await User.findById(req.userId).select('+password');
  if (!user) throw ApiError.unauthorized();

  const match = await user.comparePassword(password);
  if (!match) throw ApiError.badRequest('Enter your password to delete your account', {
    password: 'Incorrect password',
  });

  // Never let an admin wipe the moderation team from inside the app.
  if (user.role === 'admin') {
    throw ApiError.forbidden('Admin accounts cannot be deleted here');
  }

  const myPostIds = (await Post.find({ author: req.userId }).select('_id media game community').lean()) || [];
  const myCommentIds = (await Comment.find({ author: req.userId }).select('_id').lean()) || [];
  const [followingRows, followerRows, myMemberships] = await Promise.all([
    Follow.find({ follower: req.userId }).select('following').lean(),
    Follow.find({ following: req.userId }).select('follower').lean(),
    CommunityMember.find({ user: req.userId }).select('community').lean(),
  ]);

  await Promise.all([
    // Content: posts, comments, relationships, engagement, squads.
    Post.deleteMany({ author: req.userId }),
    Comment.deleteMany({ author: req.userId }),
    Comment.deleteMany({ parent: { $in: myCommentIds.map((c) => c._id) } }), // replies to my comments
    Like.deleteMany({ user: req.userId }),
    Like.deleteMany({
      $or: [
        { targetType: 'Post', target: { $in: myPostIds.map((p) => p._id) } },
        { targetType: 'Comment', target: { $in: myCommentIds.map((c) => c._id) } },
      ],
    }),
    Bookmark.deleteMany({ user: req.userId }),
    Bookmark.deleteMany({ post: { $in: myPostIds.map((p) => p._id) } }),
    Follow.deleteMany({ $or: [{ follower: req.userId }, { following: req.userId }] }),
    User.updateMany(
      { _id: { $in: followingRows.map((r) => r.following) } },
      { $inc: { 'counts.followers': -1 } }
    ),
    User.updateMany(
      { _id: { $in: followerRows.map((r) => r.follower) } },
      { $inc: { 'counts.following': -1 } }
    ),
    CommunityMember.deleteMany({ user: req.userId }),
    Community.updateMany(
      { _id: { $in: myMemberships.map((m) => m.community) } },
      { $inc: { 'counts.members': -1 } }
    ),
    Squad.deleteMany({ creator: req.userId }),
    Squad.updateMany(
      { $or: [{ currentPlayers: req.userId }, { invitedUsers: req.userId }] },
      { $pull: { currentPlayers: req.userId, invitedUsers: req.userId } }
    ),
    UserAchievement.deleteMany({ user: req.userId }),
    Notification.deleteMany({ $or: [{ recipient: req.userId }, { actor: req.userId }] }),
    Report.deleteMany({ reporter: req.userId }),
    Block.deleteMany({ $or: [{ blocker: req.userId }, { blocked: req.userId }] }),
    Mute.deleteMany({ $or: [{ muter: req.userId }, { muted: req.userId }] }),
    SquadMessage.deleteMany({ sender: req.userId }),
    DirectMessage.deleteMany({ $or: [{ sender: req.userId }, { recipient: req.userId }] }),
    Conversation.deleteMany({ participants: req.userId }),
    OtpChallenge.deleteMany({ userId: req.userId }),
    OAuthExchange.deleteMany({ userId: req.userId }),
    // Uploaded files for my posts.
    removePostMedia(myPostIds),
  ]);

  // Decrement per-game/per-community post counters once per distinct target,
  // plus player counts for favourites and currently-playing.
  const gameIds = [...new Set(myPostIds.map((p) => p.game).filter(Boolean).map(String))];
  const communityIds = [...new Set(myPostIds.map((p) => p.community).filter(Boolean).map(String))];
  await Promise.all([
    Game.updateMany({ _id: { $in: gameIds } }, { $inc: { 'counts.posts': -1 } }),
    Community.updateMany({ _id: { $in: communityIds } }, { $inc: { 'counts.posts': -1 } }),
    Game.updateMany({ _id: { $in: user.favoriteGames } }, { $inc: { 'counts.players': -1 } }),
    user.currentlyPlaying?.game
      ? Game.findByIdAndUpdate(user.currentlyPlaying.game, { $inc: { 'counts.players': -1 } })
      : Promise.resolve(),
  ]);

  // Uploaded avatars/banners.
  if (user.avatar) await removeUpload(user.avatar);
  if (user.banner) await removeUpload(user.banner);

  await user.deleteOne();

  res.json({ success: true, data: { message: 'Your account has been deleted' } });
});

async function removePostMedia(posts) {
  try {
    const urls = posts.flatMap((p) => (p.media || []).map((m) => m.url));
    await removeUploads(urls);
  } catch {
    /* best effort */
  }
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

/**
 * GET /api/users/suggested
 * "Gamers you might know": people who share your platforms or favourite games,
 * that you don't already follow. Falls back to top reputation for new accounts
 * so the panel is never empty.
 */
export const getSuggestedUsers = asyncHandler(async (req, res) => {
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 6));
  const viewerId = req.userId;

  const exclude = [];
  let me = null;
  if (viewerId) {
    const [meDoc, following, safety] = await Promise.all([
      User.findById(viewerId).select('platforms genres favoriteGames').lean(),
      Follow.find({ follower: viewerId }).select('following').lean(),
      getSafetySets(viewerId),
    ]);
    me = meDoc;
    exclude.push(
      new mongoose.Types.ObjectId(viewerId),
      ...following.map((f) => f.following),
      ...safety.hiddenAuthorObjectIds
    );
  }

  const base = exclude.length
    ? { _id: { $nin: exclude }, isSuspended: { $ne: true }, onboardingCompleted: { $ne: false } }
    : { isSuspended: { $ne: true }, onboardingCompleted: { $ne: false } };

  let users = [];
  if (me && (me.platforms?.length || me.favoriteGames?.length || me.genres?.length)) {
    users = await User.find({
      ...base,
      $or: [
        { platforms: { $in: me.platforms || [] } },
        { favoriteGames: { $in: me.favoriteGames || [] } },
        { genres: { $in: me.genres || [] } },
      ],
    })
      .sort({ reputation: -1 })
      .limit(limit)
      .lean();
  }

  if (users.length < limit) {
    const seen = new Set(users.map((u) => String(u._id)));
    const filler = await User.find({
      ...base,
      _id: { $nin: [...exclude, ...users.map((u) => u._id)] },
    })
      .sort({ reputation: -1, createdAt: -1 })
      .limit(limit - users.length)
      .lean();
    users = users.concat(filler.filter((u) => !seen.has(String(u._id))));
  }

  res.json({ success: true, data: { items: users.map(toCard) } });
});

/**
 * GET /api/users/creators
 * Creator profiles and the reputation leaderboard behind the "Creators" page.
 */
export const getCreators = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 24 });
  const safety = await getSafetySets(req.userId);
  const filter = {
    isSuspended: { $ne: true },
    onboardingCompleted: { $ne: false },
    ...(safety.bilateralBlockedObjectIds.length ? { _id: { $nin: safety.bilateralBlockedObjectIds } } : {}),
  };
  if (req.query.creatorsOnly === 'true') filter.isCreator = true;
  if (req.query.platform && PLATFORMS.includes(req.query.platform)) {
    filter.platforms = req.query.platform;
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ reputation: -1, 'counts.followers': -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  // Mark which of these the viewer already follows so buttons render correctly.
  let followingSet = new Set();
  if (req.userId) {
    const rows = await Follow.find({
      follower: req.userId,
      following: { $in: users.map((u) => u._id) },
    })
      .select('following')
      .lean();
    followingSet = new Set(rows.map((r) => String(r.following)));
  }

  const items = users.map((u, i) => ({
    ...toCard(u),
    rank: skip + i + 1,
    counts: u.counts,
    bio: u.bio,
    platforms: u.platforms,
    isFollowing: followingSet.has(String(u._id)),
  }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** GET /api/users/:username/achievements */
export const getUserAchievements = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    username: String(req.params.username || '').toLowerCase(),
    onboardingCompleted: { $ne: false },
  })
    .select('_id username isSuspended')
    .lean();
  if (!user || user.isSuspended) throw ApiError.notFound('No gamer found with that username');

  const viewerId = req.userId;
  const isSelf = Boolean(viewerId && String(viewerId) === String(user._id));
  if (viewerId && !isSelf && (await isBlockedBetween(viewerId, user._id))) {
    return res.json({ success: true, data: { items: [] } });
  }

  const rows = await UserAchievement.find({ user: user._id })
    .sort({ unlockedAt: -1 })
    .populate('achievement')
    .lean();

  res.json({
    success: true,
    data: {
      items: rows
        .filter((r) => r.achievement)
        .map((r) => ({
          ...r.achievement,
          unlockedAt: r.unlockedAt,
          progress: r.progress,
          unlocked: true,
        })),
    },
  });
});

/** GET /api/users/:username/communities */
export const getUserCommunities = asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username).toLowerCase() })
    .select('_id')
    .lean();
  if (!user) throw ApiError.notFound('No gamer found with that username');

  const rows = await CommunityMember.find({ user: user._id })
    .sort({ joinedAt: -1 })
    .populate({ path: 'community', select: 'name slug type emoji icon counts isOfficial' })
    .lean();

  res.json({
    success: true,
    data: {
      items: rows
        .filter((r) => r.community)
        .map((r) => ({ ...r.community, role: r.role, joinedAt: r.joinedAt })),
    },
  });
});

/**
 * GET /api/users/:username/activity
 * A merged timeline of posts, comments, achievement unlocks and new follows.
 * Each source is queried with a small limit, then merged and sorted in memory -
 * far simpler than a $unionWith aggregation and fast enough at this scale.
 */
export const getUserActivity = asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username).toLowerCase() })
    .select('_id')
    .lean();
  if (!user) throw ApiError.notFound('No gamer found with that username');

  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 25));

  const [posts, comments, unlocks, follows, joins] = await Promise.all([
    Post.find({ author: user._id, visibility: 'public', isHidden: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('content kind createdAt game')
      .populate({ path: 'game', select: 'title slug' })
      .lean(),
    Comment.find({ author: user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select('content post createdAt')
      .lean(),
    UserAchievement.find({ user: user._id })
      .sort({ unlockedAt: -1 })
      .limit(limit)
      .populate({ path: 'achievement', select: 'title emoji rarity' })
      .lean(),
    Follow.find({ follower: user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate({ path: 'following', select: 'username displayName avatar' })
      .lean(),
    CommunityMember.find({ user: user._id })
      .sort({ joinedAt: -1 })
      .limit(limit)
      .populate({ path: 'community', select: 'name slug emoji' })
      .lean(),
  ]);

  const timeline = [
    ...posts.map((p) => ({
      type: p.kind === 'clip' ? 'clip' : 'post',
      at: p.createdAt,
      postId: p._id,
      text: p.content?.slice(0, 140) || '',
      game: p.game || null,
    })),
    ...comments.map((c) => ({
      type: 'comment',
      at: c.createdAt,
      postId: c.post,
      text: c.content.slice(0, 140),
    })),
    ...unlocks
      .filter((u) => u.achievement)
      .map((u) => ({
        type: 'achievement',
        at: u.unlockedAt,
        achievement: u.achievement,
      })),
    ...follows
      .filter((f) => f.following)
      .map((f) => ({ type: 'follow', at: f.createdAt, user: f.following })),
    ...joins
      .filter((j) => j.community)
      .map((j) => ({ type: 'community_join', at: j.joinedAt, community: j.community })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, limit);

  res.json({ success: true, data: { items: timeline } });
});

/**
 * GET /api/users/me/creator-analytics?days=30
 * Reach, engagement, daily follower growth, and top-performing clips/posts
 * for the signed-in user (strictly scoped to req.userId).
 */
export const getCreatorAnalytics = asyncHandler(async (req, res) => {
  const days = Math.min(90, Math.max(7, parseInt(req.query.days, 10) || 30));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const meId = new mongoose.Types.ObjectId(req.userId);

  const [user, totalsAgg, topPosts, followerGrowthPeriod, dailyFollows, dailyPostMetrics] =
    await Promise.all([
      User.findById(meId).select('username displayName isCreator counts reputation createdAt').lean(),
      Post.aggregate([
        { $match: { author: meId, isHidden: { $ne: true } } },
        {
          $group: {
            _id: null,
            totalPosts: { $sum: 1 },
            totalClips: { $sum: { $cond: [{ $eq: ['$kind', 'clip'] }, 1, 0] } },
            totalViews: { $sum: '$counts.views' },
            totalLikes: { $sum: '$counts.likes' },
            totalComments: { $sum: '$counts.comments' },
          },
        },
      ]),
      Post.find({ author: meId, isHidden: { $ne: true } })
        .sort({ 'counts.views': -1, 'counts.likes': -1, createdAt: -1 })
        .limit(12)
        .populate('game', 'title shortName slug')
        .lean(),
      Follow.countDocuments({ following: meId, createdAt: { $gte: since } }),
      Follow.aggregate([
        { $match: { following: meId, createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            followers: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Post.aggregate([
        { $match: { author: meId, isHidden: { $ne: true }, createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            views: { $sum: '$counts.views' },
            likes: { $sum: '$counts.likes' },
            posts: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

  if (!user) throw ApiError.unauthorized();
  const agg = totalsAgg[0] || {
    totalPosts: 0,
    totalClips: 0,
    totalViews: 0,
    totalLikes: 0,
    totalComments: 0,
  };
  const engagementRate =
    agg.totalViews > 0
      ? Number((((agg.totalLikes + agg.totalComments) / agg.totalViews) * 100).toFixed(1))
      : 0;

  const followByDay = new Map(dailyFollows.map((d) => [d._id, d.followers]));
  const postByDay = new Map(dailyPostMetrics.map((d) => [d._id, d]));
  const series = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
    const key = dt.toISOString().slice(0, 10);
    const pDay = postByDay.get(key) || { views: 0, likes: 0, posts: 0 };
    series.push({
      date: key,
      followers: followByDay.get(key) || 0,
      views: pDay.views || 0,
      likes: pDay.likes || 0,
      posts: pDay.posts || 0,
    });
  }

  res.json({
    success: true,
    data: {
      days,
      isCreator: Boolean(user.isCreator),
      summary: {
        totalPosts: agg.totalPosts,
        totalClips: agg.totalClips,
        totalViews: agg.totalViews,
        totalLikes: agg.totalLikes,
        totalComments: agg.totalComments,
        engagementRate,
        followers: user.counts?.followers || 0,
        followersGained: followerGrowthPeriod,
        reputation: user.reputation || 0,
      },
      series,
      topPosts: topPosts.map((p) => ({
        _id: p._id,
        kind: p.kind,
        content: p.content,
        media: p.media || [],
        game: p.game || null,
        counts: p.counts || { views: 0, likes: 0, comments: 0 },
        createdAt: p.createdAt,
      })),
    },
  });
});

/** Compact user shape used in lists. */
function toCard(u) {
  return {
    _id: u._id,
    username: u.username,
    displayName: u.displayName || u.username,
    avatar: u.avatar || '',
    gamerId: u.gamerId,
    isCreator: u.isCreator,
    reputation: u.reputation,
    level: levelProgress(u.reputation || 0).level,
    isOnline: isUserOnline(u._id),
    lfgStatus: Boolean(u.lfgStatus),
    preferredRegion: u.preferredRegion || 'Any Region',
    bio: u.bio,
    platforms: u.platforms || [],
    gamingAccounts: u.gamingAccounts || {},
    gamingRanks: u.gamingRanks || [],
    counts: u.counts,
  };
}

/** GET /api/users/presence?ids=id1,id2... */
export const getPresence = asyncHandler(async (req, res) => {
  const raw = String(req.query.ids || '').split(',').map((s) => s.trim()).filter((id) => mongoose.isValidObjectId(id)).slice(0, 60);
  const online = getOnlineUserIds(raw);
  const lfgRows = online.length
    ? await User.find({ _id: { $in: online }, lfgStatus: true }).select('_id').lean()
    : [];
  res.json({
    success: true,
    data: { online, lfg: lfgRows.map((r) => String(r._id)) },
  });
});

/** PUT /api/users/me/presence */
export const updatePresence = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw ApiError.unauthorized();
  assertNotSuspended(user);

  if (req.body?.lfgStatus !== undefined) user.lfgStatus = Boolean(req.body.lfgStatus);
  if (req.body?.preferredRegion && SQUAD_REGIONS.includes(req.body.preferredRegion)) {
    user.preferredRegion = req.body.preferredRegion;
  }
  await user.save({ validateBeforeSave: false });

  emitGlobal('presence:update', {
    userId: String(user._id),
    online: isUserOnline(user._id),
    lfg: Boolean(user.lfgStatus),
  });

  res.json({
    success: true,
    data: { lfgStatus: Boolean(user.lfgStatus), preferredRegion: user.preferredRegion },
  });
});

export default {
  getProfile,
  getUserPosts,
  updateProfile,
  updateAvatar,
  updateBanner,
  addFavoriteGame,
  removeFavoriteGame,
  setCurrentlyPlaying,
  clearCurrentlyPlaying,
  getMySavedPosts,
  deleteMyAccount,
  getSuggestedUsers,
  getCreators,
  getCreatorAnalytics,
  getPresence,
  updatePresence,
  getUserAchievements,
  getUserCommunities,
  getUserActivity,
};
