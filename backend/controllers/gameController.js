import mongoose from 'mongoose';
import { Game, Post, Community, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { escapeRegex, sanitizeExternalUrl } from '../utils/text.js';
import { PLATFORMS, GENRES, POST_KINDS } from '../utils/constants.js';
import { POST_POPULATE, decoratePosts } from '../services/feedService.js';
import { getSafetySets } from '../services/safetyService.js';

/** GET /api/games/meta - the platform and genre vocabulary, for filter UIs. */
export const getMeta = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { platforms: PLATFORMS, genres: GENRES } });
});

/**
 * GET /api/games
 * ?search= &platform= &genre= &sort=popular|trending|new|title
 */
export const listGames = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 24, maxLimit: 60 });
  const { search, platform, genre, sort = 'popular' } = req.query;

  const filter = {};
  if (platform && PLATFORMS.includes(platform)) filter.platforms = platform;
  if (genre && GENRES.includes(genre)) filter.genres = genre;
  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: rx }, { shortName: rx }, { developer: rx }];
  }

  const sorts = {
    popular: { 'counts.players': -1, 'counts.posts': -1 },
    trending: { trendingScore: -1, 'counts.posts': -1 },
    new: { releaseDate: -1, createdAt: -1 },
    title: { title: 1 },
  };

  const [games, total] = await Promise.all([
    Game.find(filter).sort(sorts[sort] || sorts.popular).skip(skip).limit(limit).lean(),
    Game.countDocuments(filter),
  ]);

  res.json({ success: true, data: buildPage({ items: games, total, page, limit }) });
});

/**
 * GET /api/games/trending
 * Ranked by posts created in the last 7 days, so the list reflects what people
 * are actually talking about rather than lifetime popularity.
 */
export const getTrendingGames = asyncHandler(async (req, res) => {
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 8));
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const rows = await Post.aggregate([
    { $match: { game: { $ne: null }, createdAt: { $gte: since }, visibility: 'public', isHidden: { $ne: true } } },
    {
      $group: {
        _id: '$game',
        posts: { $sum: 1 },
        likes: { $sum: '$counts.likes' },
      },
    },
    { $addFields: { score: { $add: ['$posts', { $multiply: ['$likes', 0.5] }] } } },
    { $sort: { score: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'games',
        localField: '_id',
        foreignField: '_id',
        as: 'game',
      },
    },
    { $unwind: '$game' },
    {
      $project: {
        _id: '$game._id',
        title: '$game.title',
        slug: '$game.slug',
        shortName: '$game.shortName',
        cover: '$game.cover',
        platforms: '$game.platforms',
        genres: '$game.genres',
        counts: '$game.counts',
        recentPosts: '$posts',
        score: 1,
      },
    },
  ]);

  // A brand new install has no recent posts - show the most-followed games so
  // the Trending panel is still useful on day one.
  if (rows.length < limit) {
    const have = new Set(rows.map((r) => String(r._id)));
    const filler = await Game.find({ _id: { $nin: [...have] } })
      .sort({ 'counts.players': -1, isFeatured: -1 })
      .limit(limit - rows.length)
      .lean();
    rows.push(...filler.map((g) => ({ ...g, recentPosts: 0, score: 0 })));
  }

  res.json({ success: true, data: { items: rows } });
});

/** GET /api/games/:slug - full game page: details, its community, and stats. */
export const getGame = asyncHandler(async (req, res) => {
  const game = await findGame(req.params.slug);

  const [community, playersSample] = await Promise.all([
    Community.findOne({ game: game._id }).select('name slug emoji icon counts type').lean(),
    User.find({ $or: [{ favoriteGames: game._id }, { 'currentlyPlaying.game': game._id }] })
      .select('username displayName avatar gamerId')
      .limit(8)
      .lean(),
  ]);

  let isFavorite = false;
  let isPlaying = false;
  if (req.userId) {
    const me = await User.findById(req.userId).select('favoriteGames currentlyPlaying').lean();
    isFavorite = (me?.favoriteGames || []).some((g) => String(g) === String(game._id));
    isPlaying = String(me?.currentlyPlaying?.game || '') === String(game._id);
  }

  res.json({
    success: true,
    data: {
      game: { ...game.toObject(), isFavorite, isPlaying },
      community: community || null,
      players: playersSample,
    },
  });
});

/** GET /api/games/:slug/posts */
export const getGamePosts = asyncHandler(async (req, res) => {
  const game = await findGame(req.params.slug);
  const { page, limit, skip } = getPagination(req.query);
  const safety = await getSafetySets(req.userId);

  const filter = {
    game: game._id,
    visibility: 'public',
    isHidden: { $ne: true },
    ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
  };
  if (req.query.kind && POST_KINDS.includes(req.query.kind)) filter.kind = req.query.kind;

  const sortSpec =
    req.query.sort === 'top' ? { 'counts.likes': -1, createdAt: -1 } : { createdAt: -1 };

  const [posts, total] = await Promise.all([
    Post.find(filter).sort(sortSpec).skip(skip).limit(limit).populate(POST_POPULATE).lean(),
    Post.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: buildPage({ items: await decoratePosts(posts, req.userId), total, page, limit }),
  });
});

/**
 * POST /api/games
 * Signed-in users can add a game that isn't in the catalogue yet - the seed
 * covers the popular ones but the library should be able to grow.
 */
export const createGame = asyncHandler(async (req, res) => {
  const { title, description, developer, publisher, releaseDate, platforms, genres, shortName, cover } =
    req.body;

  if (!title || !title.trim()) throw ApiError.badRequest('Game title is required');
  const cleanCover = cover ? sanitizeExternalUrl(cover, { requireHttp: true, maxLen: 500 }) : '';
  if (cleanCover === null) throw ApiError.badRequest('Cover must be a valid http(s) URL');

  const game = await Game.create({
    title: title.trim(),
    shortName: shortName?.trim() || '',
    description: description?.trim() || '',
    developer: developer?.trim() || '',
    publisher: publisher?.trim() || '',
    releaseDate: releaseDate || null,
    cover: cleanCover,
    platforms: Array.isArray(platforms) ? platforms.filter((p) => PLATFORMS.includes(p)) : [],
    genres: Array.isArray(genres) ? genres.filter((g) => GENRES.includes(g)) : [],
  });

  res.status(201).json({ success: true, data: { game } });
});

/** PUT /api/games/:slug - admin only (see route definition). */
export const updateGame = asyncHandler(async (req, res) => {
  const game = await findGame(req.params.slug);
  const allowed = [
    'title',
    'shortName',
    'description',
    'developer',
    'publisher',
    'releaseDate',
    'cover',
    'banner',
    'isFeatured',
  ];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      if (key === 'cover' || key === 'banner') {
        const clean = req.body[key]
          ? sanitizeExternalUrl(req.body[key], { requireHttp: true, maxLen: 500 })
          : '';
        if (clean === null) throw ApiError.badRequest(`${key} must be a valid http(s) URL`);
        game[key] = clean;
      } else {
        game[key] = req.body[key];
      }
    }
  }
  if (Array.isArray(req.body.platforms)) {
    game.platforms = req.body.platforms.filter((p) => PLATFORMS.includes(p));
  }
  if (Array.isArray(req.body.genres)) {
    game.genres = req.body.genres.filter((g) => GENRES.includes(g));
  }
  await game.save();
  res.json({ success: true, data: { game } });
});

/** Accept either a slug or an ObjectId in the :slug position. */
async function findGame(slugOrId) {
  const key = String(slugOrId || '');
  const game = mongoose.isValidObjectId(key)
    ? await Game.findById(key)
    : await Game.findOne({ slug: key.toLowerCase() });
  if (!game) throw ApiError.notFound('Game not found');
  return game;
}

export default {
  getMeta,
  listGames,
  getTrendingGames,
  getGame,
  getGamePosts,
  createGame,
  updateGame,
};
