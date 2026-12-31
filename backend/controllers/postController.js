import mongoose from 'mongoose';
import {
  Post,
  User,
  Game,
  Community,
  CommunityMember,
  Comment,
  Like,
  Bookmark,
  Follow,
  Notification,
} from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { removeUploads } from '../utils/files.js';
import { fileToUrl } from '../middleware/upload.js';
import { extractTags, extractMentions } from '../utils/text.js';
import { PLATFORMS, VISIBILITY, POST_KINDS, REPUTATION } from '../utils/constants.js';
import {
  POST_POPULATE,
  decoratePosts,
  getFollowingIds,
  getMemberCommunityIds,
  publicPostFilter,
  assertCanViewPost,
} from '../services/feedService.js';
import { recordActivity } from '../services/progressionService.js';
import { notify, unnotify } from '../services/notificationService.js';
import { getSafetySets } from '../services/safetyService.js';

/** Turn uploaded files into the media sub-documents we store on the post. */
function buildMedia(files = []) {
  return files.map((file) => ({
    url: fileToUrl(file, 'posts'),
    type: file.mimetype.startsWith('video/') ? 'video' : 'image',
    thumbnail: '',
    duration: 0,
  }));
}

/**
 * POST /api/posts   (multipart/form-data, field name: media)
 * One endpoint creates all three post kinds - a normal update, a gameplay clip
 * (a video post, i.e. a reel), or an achievement brag.
 */
export const createPost = asyncHandler(async (req, res) => {
  const { content = '', gameId, platform, communityId, visibility, kind } = req.body;
  const media = buildMedia(req.files);

  // Roll back the uploaded files if validation fails below, so we never leave
  // orphaned media on disk.
  const cleanup = async () => removeUploads(media.map((m) => m.url));

  try {
    if (!content.trim() && !media.length) {
      throw ApiError.badRequest('Write something or attach a screenshot or clip');
    }
    if (platform && !PLATFORMS.includes(platform)) throw ApiError.badRequest('Unknown platform');
    if (visibility && !VISIBILITY.includes(visibility)) throw ApiError.badRequest('Unknown visibility');
    if (kind && !POST_KINDS.includes(kind)) throw ApiError.badRequest('Unknown post kind');

    let game = null;
    if (gameId) {
      if (!mongoose.isValidObjectId(gameId)) throw ApiError.badRequest('Invalid game id');
      game = await Game.findById(gameId).select('_id');
      if (!game) throw ApiError.notFound('Game not found');
    }

    let community = null;
    if (communityId) {
      if (!mongoose.isValidObjectId(communityId)) throw ApiError.badRequest('Invalid community id');
      community = await Community.findById(communityId).select('_id');
      if (!community) throw ApiError.notFound('Community not found');
      const isMember = await CommunityMember.exists({ community: community._id, user: req.userId });
      if (!isMember) throw ApiError.forbidden('Join the community before posting in it');
    }

    // A video attachment makes it a clip unless the client said otherwise.
    const hasVideo = media.some((m) => m.type === 'video');
    const resolvedKind = kind || (hasVideo ? 'clip' : 'post');
    if (resolvedKind === 'clip' && !hasVideo) {
      throw ApiError.badRequest('A clip needs a video');
    }

    const post = await Post.create({
      author: req.userId,
      content: content.trim(),
      media,
      kind: resolvedKind,
      game: game?._id || null,
      platform: platform || undefined,
      community: community?._id || null,
      tags: extractTags(content),
      visibility: visibility || (community ? 'community' : 'public'),
    });

    // Denormalised counters.
    await User.findByIdAndUpdate(req.userId, {
      $inc: { 'counts.posts': 1, ...(resolvedKind === 'clip' ? { 'counts.clips': 1 } : {}) },
    });
    if (game) {
      await Game.findByIdAndUpdate(game._id, {
        $inc: { 'counts.posts': 1, trendingScore: 1 },
      });
    }
    if (community) {
      await Community.findByIdAndUpdate(community._id, { $inc: { 'counts.posts': 1 } });
    }

    await recordActivity(req.userId, {
      reputation: resolvedKind === 'clip' ? REPUTATION.CLIP_CREATED : REPUTATION.POST_CREATED,
    });

    // @mentions become notifications (notify() skips self-mentions).
    const mentioned = extractMentions(content);
    if (mentioned.length) {
      const mentionedUsers = await User.find({ username: { $in: mentioned } })
        .select('_id')
        .limit(10)
        .lean();
      await Promise.all(
        mentionedUsers.map((u) =>
          notify({ recipient: u._id, actor: req.userId, type: 'mention', post: post._id })
        )
      );
    }

    await post.populate(POST_POPULATE);
    res.status(201).json({
      success: true,
      data: { post: await decoratePosts(post, req.userId) },
    });
  } catch (err) {
    await cleanup();
    throw err;
  }
});

/**
 * GET /api/posts/feed
 * The home feed: people you follow, your own posts, and the communities you
 * joined. Brand new accounts follow nobody, so we top the feed up with popular
 * public posts instead of showing an empty page.
 */
export const getFeed = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const viewerId = req.userId;

  const [followingIds, communityIds, safety] = await Promise.all([
    getFollowingIds(viewerId),
    getMemberCommunityIds(viewerId),
    getSafetySets(viewerId),
  ]);

  const hiddenSet = safety.hiddenAuthorIds;
  const authorIds = [
    ...followingIds.filter((id) => !hiddenSet.has(String(id))),
    new mongoose.Types.ObjectId(viewerId),
  ];

  const filter = {
    isHidden: { $ne: true },
    ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
    $or: [
      { author: { $in: authorIds }, visibility: { $in: ['public', 'followers'] } },
      { author: viewerId },
      { community: { $in: communityIds } },
    ],
  };

  const [posts, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POST_POPULATE).lean(),
    Post.countDocuments(filter),
  ]);

  let items = posts;
  let isBackfilled = false;

  // Empty-feed fallback for new users.
  if (!posts.length && page === 1 && followingIds.length === 0) {
    const fallbackFilter = {
      visibility: 'public',
      isHidden: { $ne: true },
      ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
    };
    items = await Post.find(fallbackFilter)
      .sort({ 'counts.likes': -1, createdAt: -1 })
      .limit(limit)
      .populate(POST_POPULATE)
      .lean();
    isBackfilled = true;
  }

  res.json({
    success: true,
    data: {
      ...buildPage({
        items: await decoratePosts(items, viewerId),
        total: isBackfilled ? items.length : total,
        page,
        limit,
      }),
      isBackfilled,
    },
  });
});

/**
 * GET /api/posts
 * Public browse/explore listing. Supports ?kind=clip for the reels view,
 * plus ?game, ?platform, ?tag and ?sort=trending|new|top.
 */
export const listPosts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const { kind, platform, tag, sort = 'new' } = req.query;
  const safety = await getSafetySets(req.userId);

  const filter = {
    visibility: 'public',
    isHidden: { $ne: true },
    ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
  };
  if (kind && POST_KINDS.includes(kind)) filter.kind = kind;
  if (platform && PLATFORMS.includes(platform)) filter.platform = platform;
  if (tag) filter.tags = String(tag).toLowerCase();
  if (req.query.game && mongoose.isValidObjectId(req.query.game)) filter.game = req.query.game;

  // "Trending" = engagement from the last week, so the list actually turns over.
  let sortSpec = { createdAt: -1 };
  if (sort === 'top') sortSpec = { 'counts.likes': -1, createdAt: -1 };
  if (sort === 'trending') {
    filter.createdAt = { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
    sortSpec = { 'counts.likes': -1, 'counts.comments': -1, createdAt: -1 };
  }

  const [posts, total] = await Promise.all([
    Post.find(filter).sort(sortSpec).skip(skip).limit(limit).populate(POST_POPULATE).lean(),
    Post.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: buildPage({ items: await decoratePosts(posts, req.userId), total, page, limit }),
  });
});

/** GET /api/posts/:id */
export const getPost = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id).populate(POST_POPULATE);
  await assertCanViewPost(post, req.userId, req.user?.role);

  res.json({ success: true, data: { post: await decoratePosts(post, req.userId) } });
});

/** PUT /api/posts/:id - text, game, platform and visibility only; media is immutable. */
export const updatePost = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id);
  if (!post) throw ApiError.notFound('Post not found');
  if (String(post.author) !== String(req.userId)) {
    throw ApiError.forbidden('You can only edit your own posts');
  }

  const { content, gameId, platform, visibility } = req.body;

  if (content !== undefined) {
    if (!content.trim() && !post.media.length) {
      throw ApiError.badRequest('A post needs text or media');
    }
    post.content = content.trim();
    post.tags = extractTags(content);
  }
  if (gameId !== undefined) {
    if (!gameId) {
      post.game = null;
    } else {
      if (!mongoose.isValidObjectId(gameId)) throw ApiError.badRequest('Invalid game id');
      const game = await Game.findById(gameId).select('_id').lean();
      if (!game) throw ApiError.notFound('Game not found');
      post.game = game._id;
    }
  }
  if (platform !== undefined) {
    if (platform && !PLATFORMS.includes(platform)) throw ApiError.badRequest('Unknown platform');
    post.platform = platform || undefined;
  }
  if (visibility !== undefined) {
    if (!VISIBILITY.includes(visibility)) throw ApiError.badRequest('Unknown visibility');
    post.visibility = visibility;
  }

  post.isEdited = true;
  post.editedAt = new Date();
  await post.save();
  await post.populate(POST_POPULATE);

  res.json({ success: true, data: { post: await decoratePosts(post, req.userId) } });
});

/**
 * DELETE /api/posts/:id
 * Cleans up everything that hangs off the post: comments, likes,
 * notifications, uploaded media and all the denormalised counters.
 */
export const deletePost = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id);
  if (!post) throw ApiError.notFound('Post not found');

  const isOwner = String(post.author) === String(req.userId);
  if (!isOwner) {
    throw ApiError.forbidden('You can only delete your own posts');
  }

  const commentIds = await Comment.find({ post: post._id }).select('_id').lean();

  await Promise.all([
    Comment.deleteMany({ post: post._id }),
    Like.deleteMany({
      $or: [
        { targetType: 'Post', target: post._id },
        { targetType: 'Comment', target: { $in: commentIds.map((c) => c._id) } },
      ],
    }),
    Bookmark.deleteMany({ post: post._id }),
    Notification.deleteMany({ post: post._id }),
    removeUploads(post.media.map((m) => m.url)),
  ]);

  await User.findByIdAndUpdate(post.author, {
    $inc: {
      'counts.posts': -1,
      ...(post.kind === 'clip' ? { 'counts.clips': -1 } : {}),
      'counts.likesReceived': -(post.counts?.likes || 0),
    },
  });
  if (post.game) await Game.findByIdAndUpdate(post.game, { $inc: { 'counts.posts': -1 } });
  if (post.community) {
    await Community.findByIdAndUpdate(post.community, { $inc: { 'counts.posts': -1 } });
  }

  await post.deleteOne();
  res.json({ success: true, data: { _id: req.params.id, message: 'Post deleted' } });
});

/**
 * POST /api/posts/:id/like
 * The unique index on Like is what actually prevents double-likes, so a
 * duplicate-key error here is a normal outcome, not a server fault.
 */
export const likePost = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id).select('author counts visibility isHidden');
  await assertCanViewPost(post, req.userId, req.user?.role);

  try {
    await Like.create({ user: req.userId, targetType: 'Post', target: post._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({
        success: true,
        data: { liked: true, likes: post.counts.likes, alreadyLiked: true },
      });
    }
    throw err;
  }

  const updated = await Post.findByIdAndUpdate(
    post._id,
    { $inc: { 'counts.likes': 1 } },
    { new: true }
  ).select('counts');

  if (String(post.author) !== String(req.userId)) {
    await User.findByIdAndUpdate(post.author, { $inc: { 'counts.likesReceived': 1 } });
    await notify({ recipient: post.author, actor: req.userId, type: 'like', post: post._id });
    await recordActivity(post.author, { reputation: REPUTATION.LIKE_RECEIVED });
  }

  res.json({ success: true, data: { liked: true, likes: updated.counts.likes } });
});

/** DELETE /api/posts/:id/like */
export const unlikePost = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id).select('author counts');
  if (!post) throw ApiError.notFound('Post not found');

  const removed = await Like.findOneAndDelete({
    user: req.userId,
    targetType: 'Post',
    target: post._id,
  });

  if (!removed) {
    return res.json({ success: true, data: { liked: false, likes: post.counts.likes } });
  }

  const updated = await Post.findByIdAndUpdate(
    post._id,
    { $inc: { 'counts.likes': -1 } },
    { new: true }
  ).select('counts');

  if (String(post.author) !== String(req.userId)) {
    await User.findByIdAndUpdate(post.author, { $inc: { 'counts.likesReceived': -1 } });
    await unnotify({ recipient: post.author, actor: req.userId, type: 'like', post: post._id });
  }

  res.json({ success: true, data: { liked: false, likes: Math.max(0, updated.counts.likes) } });
});

/** GET /api/posts/:id/likes - who liked this. */
export const getPostLikes = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id).select('author visibility isHidden').lean();
  await assertCanViewPost(post, req.userId, req.user?.role);

  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 30 });
  const filter = { targetType: 'Post', target: req.params.id };

  const [rows, total] = await Promise.all([
    Like.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'user', select: 'username displayName avatar gamerId isCreator' })
      .lean(),
    Like.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: buildPage({ items: rows.map((r) => r.user).filter(Boolean), total, page, limit }),
  });
});

/** POST /api/posts/:id/view - fire-and-forget view counter for clips. */
export const registerView = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  await Post.findByIdAndUpdate(req.params.id, { $inc: { 'counts.views': 1 } });
  res.json({ success: true, data: { ok: true } });
});

export default {
  createPost,
  getFeed,
  listPosts,
  getPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  getPostLikes,
  registerView,
};
