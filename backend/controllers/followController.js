import mongoose from 'mongoose';
import { Follow, User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, buildPage } from '../utils/paginate.js';
import { REPUTATION } from '../utils/constants.js';
import { levelProgress } from '../utils/level.js';
import { recordActivity } from '../services/progressionService.js';
import { notify, unnotify } from '../services/notificationService.js';
import { isBlockedBetween, getSafetySets } from '../services/safetyService.js';

/** POST /api/users/:id/follow */
export const followUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');
  if (String(targetId) === String(req.userId)) throw ApiError.badRequest('You cannot follow yourself');

  const target = await User.findById(targetId)
    .select('_id username counts isSuspended onboardingCompleted')
    .lean();
  if (!target || target.isSuspended || target.onboardingCompleted === false) {
    throw ApiError.notFound('That gamer no longer exists');
  }

  if (await isBlockedBetween(req.userId, targetId)) {
    throw ApiError.forbidden('You cannot follow this user due to a block');
  }

  try {
    await Follow.create({ follower: req.userId, following: target._id });
  } catch (err) {
    if (err.code === 11000) {
      return res.json({
        success: true,
        data: { following: true, followers: target.counts.followers, alreadyFollowing: true },
      });
    }
    throw err;
  }

  const [, updatedTarget] = await Promise.all([
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.following': 1 } }),
    User.findByIdAndUpdate(
      target._id,
      { $inc: { 'counts.followers': 1 } },
      { new: true }
    ).select('counts'),
  ]);

  await notify({ recipient: target._id, actor: req.userId, type: 'follow' });
  await recordActivity(target._id, { reputation: REPUTATION.FOLLOWER_GAINED });
  await recordActivity(req.userId, { reputation: 0 });

  res.json({ success: true, data: { following: true, followers: updatedTarget.counts.followers } });
});

/** DELETE /api/users/:id/follow */
export const unfollowUser = asyncHandler(async (req, res) => {
  const targetId = req.params.id;
  if (!mongoose.isValidObjectId(targetId)) throw ApiError.badRequest('Invalid user id');

  const removed = await Follow.findOneAndDelete({ follower: req.userId, following: targetId });
  if (!removed) {
    const target = await User.findById(targetId).select('counts');
    return res.json({
      success: true,
      data: { following: false, followers: target?.counts.followers ?? 0 },
    });
  }

  const [, updatedTarget] = await Promise.all([
    User.findByIdAndUpdate(req.userId, { $inc: { 'counts.following': -1 } }),
    User.findByIdAndUpdate(targetId, { $inc: { 'counts.followers': -1 } }, { new: true }).select(
      'counts'
    ),
  ]);

  await unnotify({ recipient: targetId, actor: req.userId, type: 'follow' });

  res.json({
    success: true,
    data: { following: false, followers: Math.max(0, updatedTarget?.counts.followers ?? 0) },
  });
});

/** Shared list builder for followers/following, including the viewer's own follow state. */
async function listRelations(req, res, { direction }) {
  const user = await User.findOne({
    username: String(req.params.username || '').toLowerCase(),
    onboardingCompleted: { $ne: false },
  })
    .select('_id isSuspended')
    .lean();
  if (!user || user.isSuspended) throw ApiError.notFound('No gamer found with that username');

  const { page, limit, skip } = getPagination(req.query, { defaultLimit: 24 });
  const isSelfViewer = Boolean(req.userId && String(req.userId) === String(user._id));
  const safety = req.userId ? await getSafetySets(req.userId) : null;

  if (req.userId && !isSelfViewer && safety?.bilateralBlockedIds.has(String(user._id))) {
    return res.json({ success: true, data: buildPage({ items: [], total: 0, page, limit }) });
  }

  const filter = direction === 'followers' ? { following: user._id } : { follower: user._id };
  const populatePath = direction === 'followers' ? 'follower' : 'following';

  const relRows = await Follow.find(filter)
    .sort({ createdAt: -1 })
    .select(`${populatePath} createdAt`)
    .lean();

  const orderedIds = relRows.map((r) => r[populatePath]).filter(Boolean);
  if (orderedIds.length === 0) {
    return res.json({ success: true, data: buildPage({ items: [], total: 0, page, limit }) });
  }

  const userQuery = {
    _id: { $in: orderedIds },
    isSuspended: { $ne: true },
    onboardingCompleted: { $ne: false },
  };
  if (safety?.bilateralBlockedObjectIds?.length) {
    userQuery._id = { $in: orderedIds, $nin: safety.bilateralBlockedObjectIds };
  }

  const activeUsers = await User.find(userQuery)
    .select('username displayName avatar gamerId isCreator bio reputation counts platforms gamingAccounts gamingRanks')
    .lean();

  const userMap = new Map(activeUsers.map((u) => [String(u._id), u]));
  const orderedPeople = [];
  for (const id of orderedIds) {
    const u = userMap.get(String(id));
    if (u) orderedPeople.push(u);
  }

  const total = orderedPeople.length;
  const pagePeople = orderedPeople.slice(skip, skip + limit);

  let followingSet = new Set();
  if (req.userId && pagePeople.length) {
    const mine = await Follow.find({
      follower: req.userId,
      following: { $in: pagePeople.map((p) => p._id) },
    })
      .select('following')
      .lean();
    followingSet = new Set(mine.map((m) => String(m.following)));
  }

  const items = pagePeople.map((p) => ({
    ...p,
    level: levelProgress(p.reputation || 0).level,
    isFollowing: followingSet.has(String(p._id)),
    isSelf: Boolean(req.userId && String(p._id) === String(req.userId)),
  }));

  res.json({ success: true, data: buildPage({ items, total, page, limit }) });
}

/** GET /api/users/:username/followers */
export const getFollowers = asyncHandler((req, res) =>
  listRelations(req, res, { direction: 'followers' })
);

/** GET /api/users/:username/following */
export const getFollowing = asyncHandler((req, res) =>
  listRelations(req, res, { direction: 'following' })
);

export default { followUser, unfollowUser, getFollowers, getFollowing };
