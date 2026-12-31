import mongoose from 'mongoose';
import { Comment, Post, User, Like, Notification } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { REPUTATION } from '../utils/constants.js';
import { extractMentions } from '../utils/text.js';
import { COMMENT_POPULATE, decorateComments, assertCanViewPost } from '../services/feedService.js';
import { recordActivity } from '../services/progressionService.js';
import { notify, unnotify } from '../services/notificationService.js';
import { getSafetySets, isBlockedBetween } from '../services/safetyService.js';

/**
 * GET /api/posts/:postId/comments
 * Top-level comments, oldest first (conversation order), each with its replies
 * pre-loaded so the UI can render a thread without a request per comment.
 */
export const getComments = asyncHandler(async (req, res) => {
  const { postId } = req.params;
  if (!mongoose.isValidObjectId(postId)) throw ApiError.badRequest('Invalid post id');

  const post = await Post.findById(postId).select('author visibility isHidden').lean();
  await assertCanViewPost(post, req.userId, req.user?.role);

  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 20 });
  const safety = await getSafetySets(req.userId);
  const filter = {
    post: postId,
    parent: null,
    ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
  };

  const [comments, total] = await Promise.all([
    Comment.find(filter)
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .populate(COMMENT_POPULATE)
      .lean(),
    Comment.countDocuments(filter),
  ]);

  // One query for every reply on this page rather than one per parent.
  const parentIds = comments.map((c) => c._id);
  const replies = parentIds.length
    ? await Comment.find({
        parent: { $in: parentIds },
        ...(safety.hiddenAuthorObjectIds.length ? { author: { $nin: safety.hiddenAuthorObjectIds } } : {}),
      })
        .sort({ createdAt: 1 })
        .populate(COMMENT_POPULATE)
        .lean()
    : [];

  const decoratedParents = await decorateComments(comments, req.userId);
  const decoratedReplies = await decorateComments(replies, req.userId);

  const repliesByParent = new Map();
  for (const reply of decoratedReplies) {
    const key = String(reply.parent);
    if (!repliesByParent.has(key)) repliesByParent.set(key, []);
    repliesByParent.get(key).push(reply);
  }

  const items = decoratedParents.map((c) => ({
    ...c,
    replies: repliesByParent.get(String(c._id)) || [],
  }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** POST /api/posts/:postId/comments   { content, parent? } */
export const createComment = asyncHandler(async (req, res) => {
  const { postId } = req.params;
  const { content, parent } = req.body;

  if (!mongoose.isValidObjectId(postId)) throw ApiError.badRequest('Invalid post id');
  if (!content || !content.trim()) throw ApiError.badRequest('Write something first');

  const post = await Post.findById(postId).select('author counts visibility isHidden');
  await assertCanViewPost(post, req.userId, req.user?.role);

  let parentComment = null;
  if (parent) {
    if (!mongoose.isValidObjectId(parent)) throw ApiError.badRequest('Invalid parent comment');
    parentComment = await Comment.findById(parent).select('author post parent');
    if (!parentComment) throw ApiError.notFound('The comment you replied to no longer exists');
    if (String(parentComment.post) !== String(postId)) {
      throw ApiError.badRequest('That comment belongs to a different post');
    }
    if (await isBlockedBetween(req.userId, parentComment.author)) {
      throw ApiError.forbidden('You cannot reply to this user');
    }
    // Only one level of nesting - a reply to a reply attaches to the same parent.
    if (parentComment.parent) parentComment = await Comment.findById(parentComment.parent);
  }

  const comment = await Comment.create({
    post: post._id,
    author: req.userId,
    content: content.trim(),
    parent: parentComment?._id || null,
  });

  await Promise.all([
    Post.findByIdAndUpdate(post._id, { $inc: { 'counts.comments': 1 } }),
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.commentsWritten': 1 } }),
    parentComment
      ? Comment.findByIdAndUpdate(parentComment._id, { $inc: { 'counts.replies': 1 } })
      : Promise.resolve(),
  ]);

  // Notify the post author, and the parent commenter if this is a reply.
  await notify({
    recipient: post.author,
    actor: req.userId,
    type: 'comment',
    post: post._id,
    comment: comment._id,
  });
  if (parentComment && String(parentComment.author) !== String(post.author)) {
    await notify({
      recipient: parentComment.author,
      actor: req.userId,
      type: 'reply',
      post: post._id,
      comment: comment._id,
    });
  }

  // @mentions become notifications (self-mentions are skipped by notify()).
  const mentioned = extractMentions(content);
  if (mentioned.length) {
    const users = await User.find({ username: { $in: mentioned } })
      .select('_id')
      .limit(10)
      .lean();
    await Promise.all(
      users.map((u) =>
        notify({
          recipient: u._id,
          actor: req.userId,
          type: 'mention',
          post: post._id,
          comment: comment._id,
        })
      )
    );
  }

  if (String(post.author) !== String(req.userId)) {
    await recordActivity(post.author, { reputation: REPUTATION.COMMENT_RECEIVED });
  }
  await recordActivity(req.userId, { reputation: 0 });

  await comment.populate(COMMENT_POPULATE);
  res.status(201).json({
    success: true,
    data: { comment: { ...(await decorateComments(comment, req.userId)), replies: [] } },
  });
});

/** PUT /api/comments/:id */
export const updateComment = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid comment id');
  const { content } = req.body;
  if (!content || !content.trim()) throw ApiError.badRequest('Comment cannot be empty');

  const comment = await Comment.findById(req.params.id);
  if (!comment) throw ApiError.notFound('Comment not found');
  if (String(comment.author) !== String(req.userId)) {
    throw ApiError.forbidden('You can only edit your own comments');
  }

  comment.content = content.trim();
  comment.isEdited = true;
  comment.editedAt = new Date();
  await comment.save();
  await comment.populate(COMMENT_POPULATE);

  res.json({ success: true, data: { comment: await decorateComments(comment, req.userId) } });
});

/**
 * DELETE /api/comments/:id
 * Deleting a parent removes its replies too, and every counter comes back down.
 */
export const deleteComment = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid comment id');
  const comment = await Comment.findById(req.params.id);
  if (!comment) throw ApiError.notFound('Comment not found');

  const post = await Post.findById(comment.post).select('author');
  const isCommentAuthor = String(comment.author) === String(req.userId);
  const isPostAuthor = post && String(post.author) === String(req.userId);
  if (!isCommentAuthor && !isPostAuthor) {
    throw ApiError.forbidden('You can only delete your own comments');
  }

  const replies = await Comment.find({ parent: comment._id }).select('_id author').lean();
  const removedIds = [comment._id, ...replies.map((r) => r._id)];

  await Promise.all([
    Comment.deleteMany({ _id: { $in: removedIds } }),
    Like.deleteMany({ targetType: 'Comment', target: { $in: removedIds } }),
    Notification.deleteMany({ comment: { $in: removedIds } }),
    Post.findByIdAndUpdate(comment.post, { $inc: { 'counts.comments': -removedIds.length } }),
    User.findByIdAndUpdate(comment.author, { $inc: { 'counts.commentsWritten': -1 } }),
    comment.parent
      ? Comment.findByIdAndUpdate(comment.parent, { $inc: { 'counts.replies': -1 } })
      : Promise.resolve(),
  ]);

  res.json({
    success: true,
    data: { _id: String(comment._id), removed: removedIds.length, message: 'Comment deleted' },
  });
});

/** POST /api/comments/:id/like */
export const likeComment = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid comment id');
  const comment = await Comment.findById(req.params.id).select('author post counts');
  if (!comment) throw ApiError.notFound('Comment not found');

  const parentPost = await Post.findById(comment.post).select('author visibility isHidden').lean();
  await assertCanViewPost(parentPost, req.userId, req.user?.role);

  try {
    await Like.create({ user: req.userId, targetType: 'Comment', target: comment._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({ success: true, data: { liked: true, likes: comment.counts.likes } });
    }
    throw err;
  }

  const updated = await Comment.findByIdAndUpdate(
    comment._id,
    { $inc: { 'counts.likes': 1 } },
    { new: true }
  ).select('counts');

  if (String(comment.author) !== String(req.userId)) {
    await User.findByIdAndUpdate(comment.author, { $inc: { 'counts.likesReceived': 1 } });
    await notify({
      recipient: comment.author,
      actor: req.userId,
      type: 'like',
      post: comment.post,
      comment: comment._id,
    });
    await recordActivity(comment.author, { reputation: REPUTATION.LIKE_RECEIVED });
  }

  res.json({ success: true, data: { liked: true, likes: updated.counts.likes } });
});

/** DELETE /api/comments/:id/like */
export const unlikeComment = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid comment id');
  const comment = await Comment.findById(req.params.id).select('author post counts');
  if (!comment) throw ApiError.notFound('Comment not found');

  const removed = await Like.findOneAndDelete({
    user: req.userId,
    targetType: 'Comment',
    target: comment._id,
  });
  if (!removed) {
    return res.json({ success: true, data: { liked: false, likes: comment.counts.likes } });
  }

  const updated = await Comment.findByIdAndUpdate(
    comment._id,
    { $inc: { 'counts.likes': -1 } },
    { new: true }
  ).select('counts');

  if (String(comment.author) !== String(req.userId)) {
    await User.findByIdAndUpdate(comment.author, { $inc: { 'counts.likesReceived': -1 } });
    await unnotify({
      recipient: comment.author,
      actor: req.userId,
      type: 'like',
      comment: comment._id,
    });
  }

  res.json({ success: true, data: { liked: false, likes: Math.max(0, updated.counts.likes) } });
});

export default {
  getComments,
  createComment,
  updateComment,
  deleteComment,
  likeComment,
  unlikeComment,
};
