import mongoose from 'mongoose';
import { Block, Mute, Follow, User, Squad, Notification, USER_CARD_FIELDS } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

/** GET /api/users/me/safety - lists blocked & muted accounts for Settings. */
export const getMySafety = asyncHandler(async (req, res) => {
  const [blocks, mutes] = await Promise.all([
    Block.find({ blocker: req.userId })
      .sort({ createdAt: -1 })
      .populate({ path: 'blocked', select: USER_CARD_FIELDS })
      .lean(),
    Mute.find({ muter: req.userId })
      .sort({ createdAt: -1 })
      .populate({ path: 'muted', select: USER_CARD_FIELDS })
      .lean(),
  ]);

  res.json({
    success: true,
    data: {
      blocked: blocks
        .filter((b) => b.blocked)
        .map((b) => ({ ...b.blocked, blockedAt: b.createdAt })),
      muted: mutes
        .filter((m) => m.muted)
        .map((m) => ({ ...m.muted, mutedAt: m.createdAt })),
    },
  });
});

/** POST /api/users/:id/block */
export const blockUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');
  if (String(targetId) === String(req.userId)) throw ApiError.badRequest('You cannot block yourself');

  const target = await User.findById(targetId).select('_id username').lean();
  if (!target) throw ApiError.notFound('User not found');

  await Block.findOneAndUpdate(
    { blocker: req.userId, blocked: targetId },
    { $setOnInsert: { blocker: req.userId, blocked: targetId } },
    { upsert: true, new: true }
  );

  // Sever any follow relationships in both directions and keep counts accurate.
  const [iFollowedTarget, targetFollowedMe] = await Promise.all([
    Follow.findOneAndDelete({ follower: req.userId, following: targetId }),
    Follow.findOneAndDelete({ follower: targetId, following: req.userId }),
  ]);

  const ops = [];
  if (iFollowedTarget) {
    ops.push(
      User.findByIdAndUpdate(req.userId, { $inc: { 'counts.following': -1 } }),
      User.findByIdAndUpdate(targetId, { $inc: { 'counts.followers': -1 } })
    );
  }
  if (targetFollowedMe) {
    ops.push(
      User.findByIdAndUpdate(targetId, { $inc: { 'counts.following': -1 } }),
      User.findByIdAndUpdate(req.userId, { $inc: { 'counts.followers': -1 } })
    );
  }

  // Clear squad invitations and notifications between both users.
  ops.push(
    Squad.updateMany(
      { creator: req.userId, invitedUsers: targetId },
      { $pull: { invitedUsers: targetId } }
    ),
    Squad.updateMany(
      { creator: targetId, invitedUsers: req.userId },
      { $pull: { invitedUsers: req.userId } }
    ),
    Notification.deleteMany({
      $or: [
        { recipient: req.userId, actor: targetId },
        { recipient: targetId, actor: req.userId },
      ],
    })
  );

  await Promise.all(ops);

  res.json({ success: true, data: { blocked: true, userId: targetId } });
});

/** DELETE /api/users/:id/block */
export const unblockUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');

  await Block.findOneAndDelete({ blocker: req.userId, blocked: targetId });
  res.json({ success: true, data: { blocked: false, userId: targetId } });
});

/** POST /api/users/:id/mute */
export const muteUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');
  if (String(targetId) === String(req.userId)) throw ApiError.badRequest('You cannot mute yourself');

  const exists = await User.exists({ _id: targetId });
  if (!exists) throw ApiError.notFound('User not found');

  await Mute.findOneAndUpdate(
    { muter: req.userId, muted: targetId },
    { $setOnInsert: { muter: req.userId, muted: targetId } },
    { upsert: true, new: true }
  );

  res.json({ success: true, data: { muted: true, userId: targetId } });
});

/** DELETE /api/users/:id/mute */
export const unmuteUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');

  await Mute.findOneAndDelete({ muter: req.userId, muted: targetId });
  res.json({ success: true, data: { muted: false, userId: targetId } });
});

export default { getMySafety, blockUser, unblockUser, muteUser, unmuteUser };

