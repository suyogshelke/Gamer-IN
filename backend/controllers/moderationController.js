import mongoose from 'mongoose';
import { Post, Report, User, Notification, Comment, Like, Bookmark, Game, Community } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { escapeRegex } from '../utils/text.js';
import { REPORT_REASONS, AUTO_HIDE_REPORT_THRESHOLD, SUSPENSION_REASONS } from '../utils/constants.js';
import { notify } from '../services/notificationService.js';

/** POST /api/reports  { postId, reason, details? } */
export const createReport = asyncHandler(async (req, res) => {
  const { postId, reason, details } = req.body;

  if (!mongoose.isValidObjectId(postId)) throw ApiError.badRequest('Invalid post id');
  if (!REPORT_REASONS.includes(reason)) {
    throw ApiError.badRequest('Pick a reason for the report');
  }

  const post = await Post.findById(postId).select('author content isHidden').populate('author', 'username');
  if (!post) throw ApiError.notFound('Post not found');

  const existing = await Report.findOne({ reporter: req.userId, post: post._id });
  if (existing) {
    return res.json({ success: true, data: { reported: true, alreadyReported: true } });
  }

  await Report.create({
    reporter: req.userId,
    post: post._id,
    postAuthor: post.author?._id || post.author,
    contentPreview: (post.content || '').slice(0, 300),
    reason,
    details: String(details || '').slice(0, 500),
  });

  // Auto-hide once enough distinct users have reported - the post disappears
  // from public listings while the queue is triaged. (One row per user is
  // enforced by the unique reporter+post index, so row count = distinct users.)
  const reporterCount = await Report.countDocuments({
    post: post._id,
    status: { $ne: 'dismissed' },
  });
  if (reporterCount >= AUTO_HIDE_REPORT_THRESHOLD && !post.isHidden) {
    await Post.findByIdAndUpdate(post._id, { isHidden: true });
  }

  res.status(201).json({
    success: true,
    data: {
      reported: true,
      message: 'Thanks for the report. Our moderators will take a look.',
    },
  });
});

/**
 * GET /api/admin/reports?status=pending
 * The moderation queue with the offending posts embedded.
 */
export const listReports = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const { status = 'pending' } = req.query;

  const filter = {};
  if (['pending', 'resolved', 'dismissed'].includes(status)) filter.status = status;

  const [rows, total, pendingCount] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: 1 }) // oldest reports first - they've waited longest
      .skip(skip)
      .limit(limit)
      .populate({ path: 'post', populate: { path: 'author', select: 'username displayName avatar' } })
      .populate('reporter', 'username displayName avatar')
      .populate('postAuthor', 'username displayName avatar isSuspended')
      .lean(),
    Report.countDocuments(filter),
    Report.countDocuments({ status: 'pending' }),
  ]);

  res.json({
    success: true,
    data: {
      ...buildPage({ items: rows.filter((r) => r.post), total, page, limit }),
      pendingCount,
    },
  });
});

/**
 * PUT /api/admin/reports/:id  { action: 'dismiss' | 'delete_post' | 'restore_post', note? }
 * Resolve one report. Deleting the post resolves every pending report on it.
 */
export const resolveReport = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid report id');
  const { action, note } = req.body;
  const report = await Report.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found');

  const post = await Post.findById(report.post);
  if (!post) {
    // The post is already gone; just close the report.
    report.status = 'resolved';
    report.resolvedBy = req.userId;
    report.resolvedAt = new Date();
    report.resolutionNote = note || 'Post already deleted';
    await report.save();
    return res.json({ success: true, data: { report } });
  }

  if (action === 'dismiss') {
    report.status = 'dismissed';
    report.resolvedBy = req.userId;
    report.resolvedAt = new Date();
    report.resolutionNote = note || '';
    await report.save();
  } else  if (action === 'delete_post') {
    await deletePostAsAdmin(post);
    await Report.updateMany(
      { post: post._id, status: 'pending' },
      {
        $set: {
          status: 'resolved',
          resolvedBy: req.userId,
          resolvedAt: new Date(),
          resolutionNote: note || 'Post removed',
        },
      }
    );
  } else if (action === 'restore_post') {
    await Post.findByIdAndUpdate(post._id, { isHidden: false });
    report.status = 'dismissed';
    report.resolvedBy = req.userId;
    report.resolvedAt = new Date();
    report.resolutionNote = note || 'Post restored';
    await report.save();
  } else {
    throw ApiError.badRequest('Unknown action');
  }

  res.json({ success: true, data: { report } });
});

/** Shared by report resolution and the suspend flow. */
async function deletePostAsAdmin(post) {
  const commentIds = await Comment.find({ post: post._id }).select('_id').lean();

  await Promise.all([
    Comment.deleteMany({ post: post._id }),
    Like.deleteMany({
      $or: [
        { targetType: 'Post', target: post._id },
        { targetType: 'Comment', target: { $in: commentIds.map((c) => c._id) } },
      ],
    }),
    Notification.deleteMany({ post: post._id }),
    Bookmark.deleteMany({ post: post._id }),
    removeUploadsFor(post),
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
}

async function removeUploadsFor(post) {
  try {
    const { removeUploads } = await import('../utils/files.js');
    await removeUploads((post.media || []).map((m) => m.url));
  } catch {
    /* best effort */
  }
}

/**
 * PUT /api/admin/users/:id/suspend  { reason, note? }
 * Banning: the user can't sign in or refresh tokens while suspended.
 */
export const suspendUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');
  if (String(targetId) === String(req.userId)) {
    throw ApiError.badRequest('You cannot suspend your own account');
  }

  const target = await User.findById(targetId);
  if (!target) throw ApiError.notFound('User not found');
  if (target.role === 'admin') throw ApiError.forbidden('Admin accounts cannot be suspended');

  const { reason = 'other', note = '' } = req.body;
  target.isSuspended = true;
  target.suspensionReason = SUSPENSION_REASONS.includes(reason) ? reason : 'other';
  target.suspensionNote = String(note).slice(0, 300);
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: { user: { _id: target._id, username: target.username, isSuspended: true } },
  });
});

/** PUT /api/admin/users/:id/unsuspend */
export const unsuspendUser = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid user id');
  const target = await User.findById(req.params.id);
  if (!target) throw ApiError.notFound('User not found');

  target.isSuspended = false;
  target.suspensionReason = undefined;
  target.suspensionNote = '';
  await target.save({ validateBeforeSave: false });

  res.json({
    success: true,
    data: { user: { _id: target._id, username: target.username, isSuspended: false } },
  });
});

/**
 * GET /api/admin/users?q= - user search for the admin panel (by username/email).
 */
export const adminListUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const q = String(req.query.q || '').trim();

  const filter = q
    ? {
        $or: [
          { username: new RegExp(escapeRegex(q), 'i') },
          { email: new RegExp(escapeRegex(q), 'i') },
          { displayName: new RegExp(escapeRegex(q), 'i') },
        ],
      }
    : {};

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('username displayName email avatar role isSuspended isCreator reputation counts createdAt')
      .lean(),
    User.countDocuments(filter),
  ]);

  res.json({ success: true, data: buildPage({ items: users, total, page, limit }) });
});

export default {
  createReport,
  listReports,
  resolveReport,
  suspendUser,
  unsuspendUser,
  adminListUsers,
};
