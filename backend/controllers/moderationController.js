import mongoose from 'mongoose';
import {
  Post,
  Report,
  User,
  Notification,
  Comment,
  Like,
  Bookmark,
  Game,
  Community,
  Squad,
  ModerationLog,
} from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { escapeRegex } from '../utils/text.js';
import { removeUploads } from '../utils/files.js';
import {
  REPORT_REASONS,
  AUTO_HIDE_REPORT_THRESHOLD,
  SUSPENSION_REASONS,
  USER_ROLES,
} from '../utils/constants.js';

async function recordModLog({
  actor,
  action,
  targetUser = null,
  targetPost = null,
  targetReport = null,
  targetSquad = null,
  reason = '',
  note = '',
  snapshot = '',
}) {
  try {
    await ModerationLog.create({
      actor,
      action,
      targetUser,
      targetPost,
      targetReport,
      targetSquad,
      reason: String(reason || '').slice(0, 120),
      note: String(note || '').slice(0, 500),
      snapshot: String(snapshot || '').slice(0, 300),
    });
  } catch (err) {
    console.warn('[GameRIN] Failed to write moderation log:', err.message);
  }
}

/** Shared by report resolution and direct admin post deletion. */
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
    removeUploads((post.media || []).map((m) => m.url)),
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

/** POST /api/reports  { postId, reason, details? } */
export const createReport = asyncHandler(async (req, res) => {
  const { postId, reason, details } = req.body;

  if (!mongoose.isValidObjectId(postId)) throw ApiError.badRequest('Invalid post id');
  if (!REPORT_REASONS.includes(reason)) {
    throw ApiError.badRequest('Pick a reason for the report');
  }

  const post = await Post.findById(postId).select('author content isHidden');
  if (!post) throw ApiError.notFound('Post not found');
  if (String(post.author) === String(req.userId)) {
    throw ApiError.badRequest('You cannot report your own post');
  }

  const existing = await Report.findOne({ reporter: req.userId, post: post._id });
  if (existing) {
    return res.json({ success: true, data: { reported: true, alreadyReported: true } });
  }

  await Report.create({
    reporter: req.userId,
    post: post._id,
    postAuthor: post.author,
    contentPreview: (post.content || '').slice(0, 300),
    reason,
    details: String(details || '').slice(0, 500),
  });

  // Auto-hide once enough distinct users have reported.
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

/** GET /api/admin/stats - summary numbers for the moderation dashboard. */
export const getModerationStats = asyncHandler(async (req, res) => {
  const [
    pendingReports,
    resolvedReports,
    dismissedReports,
    hiddenPosts,
    suspendedUsers,
    openSquads,
    totalUsers,
    totalPosts,
  ] = await Promise.all([
    Report.countDocuments({ status: 'pending' }),
    Report.countDocuments({ status: 'resolved' }),
    Report.countDocuments({ status: 'dismissed' }),
    Post.countDocuments({ isHidden: true }),
    User.countDocuments({ isSuspended: true }),
    Squad.countDocuments({ status: { $in: ['open', 'full'] } }),
    User.countDocuments({}),
    Post.countDocuments({}),
  ]);

  res.json({
    success: true,
    data: {
      pendingReports,
      resolvedReports,
      dismissedReports,
      hiddenPosts,
      suspendedUsers,
      openSquads,
      totalUsers,
      totalPosts,
    },
  });
});

/**
 * GET /api/admin/reports?status=pending&reason=
 * Keeps resolved reports even after the post has been deleted by falling back
 * to `contentPreview` and `postAuthor`.
 */
export const listReports = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const { status = 'pending', reason } = req.query;

  const filter = {};
  if (['pending', 'resolved', 'dismissed'].includes(status)) filter.status = status;
  if (reason && REPORT_REASONS.includes(reason)) filter.reason = reason;

  const sortSpec = status === 'pending' ? { createdAt: 1 } : { resolvedAt: -1, createdAt: -1 };

  const [rows, total, pendingCount] = await Promise.all([
    Report.find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'post',
        select: 'content media kind isHidden visibility createdAt author',
        populate: { path: 'author', select: 'username displayName avatar isSuspended' },
      })
      .populate('reporter', 'username displayName avatar')
      .populate('postAuthor', 'username displayName avatar isSuspended')
      .populate('resolvedBy', 'username displayName')
      .lean(),
    Report.countDocuments(filter),
    Report.countDocuments({ status: 'pending' }),
  ]);

  res.json({
    success: true,
    data: {
      ...buildPage({ items: rows, total, page, limit }),
      pendingCount,
    },
  });
});

/**
 * PUT /api/admin/reports/:id
 * { action: 'dismiss' | 'hide_post' | 'restore_post' | 'delete_post', note? }
 */
export const resolveReport = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid report id');
  const { action, note = '' } = req.body;
  const cleanNote = String(note || '').trim().slice(0, 500);

  const report = await Report.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found');

  const post = await Post.findById(report.post);
  if (!post) {
    report.status = action === 'dismiss' ? 'dismissed' : 'resolved';
    report.resolvedBy = req.userId;
    report.resolvedAt = new Date();
    report.resolutionNote = cleanNote || 'Post already removed';
    await report.save();
    await recordModLog({
      actor: req.userId,
      action: action === 'dismiss' ? 'report_dismissed' : 'post_deleted',
      targetUser: report.postAuthor,
      targetReport: report._id,
      reason: report.reason,
      note: report.resolutionNote,
      snapshot: report.contentPreview,
    });
    return res.json({ success: true, data: { report } });
  }

  if (action === 'dismiss') {
    report.status = 'dismissed';
    report.resolvedBy = req.userId;
    report.resolvedAt = new Date();
    report.resolutionNote = cleanNote;
    await report.save();
    await recordModLog({
      actor: req.userId,
      action: 'report_dismissed',
      targetUser: post.author,
      targetPost: post._id,
      targetReport: report._id,
      reason: report.reason,
      note: cleanNote,
      snapshot: report.contentPreview || post.content,
    });
  } else if (action === 'hide_post') {
    await Post.findByIdAndUpdate(post._id, { isHidden: true });
    await Report.updateMany(
      { post: post._id, status: 'pending' },
      {
        $set: {
          status: 'resolved',
          resolvedBy: req.userId,
          resolvedAt: new Date(),
          resolutionNote: cleanNote || 'Post hidden by moderator',
        },
      }
    );
    await recordModLog({
      actor: req.userId,
      action: 'post_hidden',
      targetUser: post.author,
      targetPost: post._id,
      targetReport: report._id,
      reason: report.reason,
      note: cleanNote || 'Post hidden by moderator',
      snapshot: post.content || report.contentPreview,
    });
  } else if (action === 'restore_post') {
    await Post.findByIdAndUpdate(post._id, { isHidden: false });
    await Report.updateMany(
      { post: post._id, status: 'pending' },
      {
        $set: {
          status: 'dismissed',
          resolvedBy: req.userId,
          resolvedAt: new Date(),
          resolutionNote: cleanNote || 'Post restored',
        },
      }
    );
    if (report.status !== 'dismissed') {
      report.status = 'dismissed';
      report.resolvedBy = req.userId;
      report.resolvedAt = new Date();
      report.resolutionNote = cleanNote || 'Post restored';
      await report.save();
    }
    await recordModLog({
      actor: req.userId,
      action: 'post_restored',
      targetUser: post.author,
      targetPost: post._id,
      targetReport: report._id,
      reason: report.reason,
      note: cleanNote || 'Post restored',
      snapshot: post.content || report.contentPreview,
    });
  } else if (action === 'delete_post') {
    const snapshot = post.content || report.contentPreview;
    const targetAuthor = post.author;
    await deletePostAsAdmin(post);
    await Report.updateMany(
      { post: post._id, status: 'pending' },
      {
        $set: {
          status: 'resolved',
          resolvedBy: req.userId,
          resolvedAt: new Date(),
          resolutionNote: cleanNote || 'Post removed',
        },
      }
    );
    await recordModLog({
      actor: req.userId,
      action: 'post_deleted',
      targetUser: targetAuthor,
      targetReport: report._id,
      reason: report.reason,
      note: cleanNote || 'Post removed',
      snapshot,
    });
  } else {
    throw ApiError.badRequest('Unknown action');
  }

  const fresh = await Report.findById(report._id).populate('resolvedBy', 'username displayName').lean();
  res.json({ success: true, data: { report: fresh || report } });
});

/** GET /api/admin/posts?filter=hidden|all|reported&q= */
export const listAdminPosts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 20 });
  const filterMode = String(req.query.filter || 'hidden');
  const q = String(req.query.q || '').trim();

  const filter = {};
  if (filterMode === 'hidden') filter.isHidden = true;
  if (filterMode === 'reported') {
    const reportedPostIds = await Report.distinct('post', { status: { $ne: 'dismissed' } });
    filter._id = { $in: reportedPostIds };
  }
  if (q) {
    filter.content = new RegExp(escapeRegex(q), 'i');
  }

  const [posts, total] = await Promise.all([
    Post.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate([
        { path: 'author', select: 'username displayName avatar isSuspended role' },
        { path: 'game', select: 'title shortName slug' },
        { path: 'community', select: 'name slug' },
      ])
      .lean(),
    Post.countDocuments(filter),
  ]);

  const reportCounts = posts.length
    ? await Report.aggregate([
        { $match: { post: { $in: posts.map((p) => p._id) }, status: { $ne: 'dismissed' } } },
        { $group: { _id: '$post', total: { $sum: 1 }, pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } } } },
      ])
    : [];
  const countMap = new Map(reportCounts.map((r) => [String(r._id), r]));

  const items = posts.map((p) => ({
    ...p,
    reportStats: countMap.get(String(p._id)) || { total: 0, pending: 0 },
  }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** PUT /api/admin/posts/:id/visibility  { isHidden: boolean, note? } */
export const togglePostVisibility = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id);
  if (!post) throw ApiError.notFound('Post not found');

  const nextHidden = Boolean(req.body.isHidden);
  const note = String(req.body.note || '').trim().slice(0, 500);
  post.isHidden = nextHidden;
  await post.save();

  if (!nextHidden) {
    await Report.updateMany(
      { post: post._id, status: 'pending' },
      {
        $set: {
          status: 'dismissed',
          resolvedBy: req.userId,
          resolvedAt: new Date(),
          resolutionNote: note || 'Post restored by moderator',
        },
      }
    );
  }

  await recordModLog({
    actor: req.userId,
    action: nextHidden ? 'post_hidden' : 'post_restored',
    targetUser: post.author,
    targetPost: post._id,
    note: note || (nextHidden ? 'Hidden by moderator' : 'Restored by moderator'),
    snapshot: post.content,
  });

  res.json({ success: true, data: { _id: post._id, isHidden: post.isHidden } });
});

/** DELETE /api/admin/posts/:id */
export const deletePostByAdmin = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid post id');
  const post = await Post.findById(req.params.id);
  if (!post) throw ApiError.notFound('Post not found');

  const note = String(req.body?.note || '').trim().slice(0, 500) || 'Removed by moderator';
  const snapshot = post.content || '';
  const targetAuthor = post.author;

  await deletePostAsAdmin(post);
  await Report.updateMany(
    { post: post._id, status: 'pending' },
    {
      $set: {
        status: 'resolved',
        resolvedBy: req.userId,
        resolvedAt: new Date(),
        resolutionNote: note,
      },
    }
  );

  await recordModLog({
    actor: req.userId,
    action: 'post_deleted',
    targetUser: targetAuthor,
    note,
    snapshot,
  });

  res.json({ success: true, data: { deleted: true, _id: req.params.id } });
});

/**
 * PUT /api/admin/users/:id/suspend  { reason, note? }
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
  const cleanReason = SUSPENSION_REASONS.includes(reason) ? reason : 'other';
  const cleanNote = String(note).trim().slice(0, 300);

  target.isSuspended = true;
  target.suspensionReason = cleanReason;
  target.suspensionNote = cleanNote;
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save({ validateBeforeSave: false });

  await recordModLog({
    actor: req.userId,
    action: 'user_suspended',
    targetUser: target._id,
    reason: cleanReason,
    note: cleanNote,
    snapshot: `@${target.username}`,
  });

  res.json({
    success: true,
    data: {
      user: {
        _id: target._id,
        username: target.username,
        isSuspended: true,
        suspensionReason: cleanReason,
        suspensionNote: cleanNote,
      },
    },
  });
});

/** PUT /api/admin/users/:id/unsuspend */
export const unsuspendUser = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid user id');
  const target = await User.findById(req.params.id);
  if (!target) throw ApiError.notFound('User not found');

  target.isSuspended = false;
  target.suspensionReason = '';
  target.suspensionNote = '';
  await target.save({ validateBeforeSave: false });

  await recordModLog({
    actor: req.userId,
    action: 'user_unsuspended',
    targetUser: target._id,
    snapshot: `@${target.username}`,
  });

  res.json({
    success: true,
    data: { user: { _id: target._id, username: target.username, isSuspended: false } },
  });
});

/** PUT /api/admin/users/:id/role  { role?, isCreator? } */
export const updateUserRole = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');

  const target = await User.findById(targetId);
  if (!target) throw ApiError.notFound('User not found');

  const { role, isCreator } = req.body;
  const changes = [];

  if (role !== undefined) {
    if (!USER_ROLES.includes(role)) throw ApiError.badRequest('Invalid role');
    if (String(targetId) === String(req.userId) && role !== 'admin') {
      throw ApiError.badRequest('You cannot remove your own admin access');
    }
    if (target.role !== role) {
      changes.push(`role: ${target.role} -> ${role}`);
      target.role = role;
    }
  }

  if (isCreator !== undefined) {
    const nextCreator = Boolean(isCreator);
    if (target.isCreator !== nextCreator) {
      changes.push(`creator: ${nextCreator ? 'enabled' : 'disabled'}`);
      target.isCreator = nextCreator;
    }
  }

  await target.save({ validateBeforeSave: false });

  if (changes.length) {
    await recordModLog({
      actor: req.userId,
      action: 'user_role_updated',
      targetUser: target._id,
      note: changes.join(', '),
      snapshot: `@${target.username}`,
    });
  }

  res.json({
    success: true,
    data: {
      user: {
        _id: target._id,
        username: target.username,
        role: target.role,
        isCreator: target.isCreator,
      },
    },
  });
});

/**
 * GET /api/admin/users?q=&filter=all|active|suspended|admins|creators
 */
export const adminListUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const q = String(req.query.q || '').trim();
  const mode = String(req.query.filter || 'all');

  const filter = {};
  if (mode === 'active') filter.isSuspended = { $ne: true };
  if (mode === 'suspended') filter.isSuspended = true;
  if (mode === 'admins') filter.role = 'admin';
  if (mode === 'creators') filter.isCreator = true;

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ username: rx }, { email: rx }, { displayName: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select(
        'username displayName email avatar role isSuspended suspensionReason suspensionNote isCreator reputation counts createdAt lastActiveAt'
      )
      .lean(),
    User.countDocuments(filter),
  ]);

  res.json({ success: true, data: buildPage({ items: users, total, page, limit }) });
});

/** GET /api/admin/squads?status=open|full|closed|all */
export const listAdminSquads = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const status = String(req.query.status || 'all');

  const filter = {};
  if (['open', 'full', 'closed'].includes(status)) filter.status = status;

  const [items, total] = await Promise.all([
    Squad.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate([
        { path: 'creator', select: 'username displayName avatar isSuspended' },
        { path: 'game', select: 'title shortName slug' },
        { path: 'currentPlayers', select: 'username displayName avatar' },
      ])
      .lean(),
    Squad.countDocuments(filter),
  ]);

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});

/** DELETE /api/admin/squads/:id */
export const closeSquadByAdmin = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');

  const note = String(req.body?.note || '').trim().slice(0, 500) || 'Lobby closed by moderator';
  squad.status = 'closed';
  await squad.save();

  await recordModLog({
    actor: req.userId,
    action: 'squad_closed',
    targetUser: squad.creator,
    targetSquad: squad._id,
    note,
    snapshot: squad.description,
  });

  res.json({ success: true, data: { closed: true, _id: squad._id } });
});

/** GET /api/admin/logs */
export const listModerationLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 30 });
  const action = String(req.query.action || '');

  const filter = {};
  if (action) filter.action = action;

  const [items, total] = await Promise.all([
    ModerationLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actor', 'username displayName avatar')
      .populate('targetUser', 'username displayName avatar')
      .lean(),
    ModerationLog.countDocuments(filter),
  ]);

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
});
