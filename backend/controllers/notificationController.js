import { Notification } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { getSafetySets } from '../services/safetyService.js';

const POPULATE = [
  { path: 'actor', select: 'username displayName avatar gamerId isCreator' },
  { path: 'post', select: 'content media kind' },
  { path: 'comment', select: 'content' },
  { path: 'community', select: 'name slug emoji' },
  { path: 'achievement', select: 'key title emoji rarity reward' },
  { path: 'squad', select: 'description platform status game', populate: { path: 'game', select: 'title shortName slug' } },
];

/** GET /api/notifications  ?unread=true */
export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 25 });
  const safety = await getSafetySets(req.userId);

  const filter = {
    recipient: req.userId,
    ...(safety.hiddenAuthorObjectIds.length
      ? { $or: [{ actor: null }, { actor: { $nin: safety.hiddenAuthorObjectIds } }] }
      : {}),
  };
  if (req.query.unread === 'true') filter.read = false;

  const [items, total, unread] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate(POPULATE)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      recipient: req.userId,
      read: false,
      ...(safety.hiddenAuthorObjectIds.length
        ? { $or: [{ actor: null }, { actor: { $nin: safety.hiddenAuthorObjectIds } }] }
        : {}),
    }),
  ]);

  res.json({ success: true, data: { ...buildPage({ items, total, page, limit }), unread } });
});

/** GET /api/notifications/unread-count - polled by the sidebar badge. */
export const getUnreadCount = asyncHandler(async (req, res) => {
  const safety = await getSafetySets(req.userId);
  const unread = await Notification.countDocuments({
    recipient: req.userId,
    read: false,
    ...(safety.hiddenAuthorObjectIds.length
      ? { $or: [{ actor: null }, { actor: { $nin: safety.hiddenAuthorObjectIds } }] }
      : {}),
  });
  res.json({ success: true, data: { unread } });
});

/** PUT /api/notifications/:id/read */
export const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.userId },
    { $set: { read: true } },
    { new: true }
  );
  if (!notification) throw ApiError.notFound('Notification not found');
  res.json({ success: true, data: { _id: notification._id, read: true } });
});

/** PUT /api/notifications/read-all */
export const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { recipient: req.userId, read: false },
    { $set: { read: true } }
  );
  res.json({ success: true, data: { updated: result.modifiedCount || 0, unread: 0 } });
});

/** DELETE /api/notifications/:id */
export const deleteNotification = asyncHandler(async (req, res) => {
  const removed = await Notification.findOneAndDelete({
    _id: req.params.id,
    recipient: req.userId,
  });
  if (!removed) throw ApiError.notFound('Notification not found');
  res.json({ success: true, data: { _id: req.params.id } });
});

/** DELETE /api/notifications - clear the whole list. */
export const clearAll = asyncHandler(async (req, res) => {
  const result = await Notification.deleteMany({ recipient: req.userId });
  res.json({ success: true, data: { deleted: result.deletedCount || 0 } });
});

export default {
  listNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  deleteNotification,
  clearAll,
};
