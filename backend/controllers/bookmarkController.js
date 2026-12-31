import mongoose from 'mongoose';
import { Post, Bookmark } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { POST_POPULATE, decoratePosts } from '../services/feedService.js';

/** POST /api/posts/:id/bookmark - save a post to your list. Idempotent. */
export const bookmarkPost = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).select('_id');
  if (!post) throw ApiError.notFound('Post not found');

  try {
    await Bookmark.create({ user: req.userId, post: post._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({ success: true, data: { bookmarked: true, alreadyBookmarked: true } });
    }
    throw err;
  }
  res.json({ success: true, data: { bookmarked: true } });
});

/** DELETE /api/posts/:id/bookmark - remove from your list. Idempotent. */
export const unbookmarkPost = asyncHandler(async (req, res) => {
  const removed = await Bookmark.findOneAndDelete({
    user: req.userId,
    post: req.params.id,
  });
  res.json({ success: true, data: { bookmarked: false, removed: Boolean(removed) } });
});

/**
 * GET /api/users/me/bookmarks
 * The signed-in user's saved posts, newest save first.
 */
export const getMyBookmarks = asyncHandler(async (req, res) => {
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

/** Which of these posts (if any) has the viewer saved? Bulk helper for lists. */
export async function getBookmarkedIds(viewerId, postIds) {
  if (!viewerId || !postIds?.length) return new Set();
  const rows = await Bookmark.find({
    user: viewerId,
    post: { $in: postIds.map((id) => (id instanceof mongoose.Types.ObjectId ? id : id._id || id)) },
  })
    .select('post')
    .lean();
  return new Set(rows.map((r) => String(r.post)));
}

export default { bookmarkPost, unbookmarkPost, getMyBookmarks };
