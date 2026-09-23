import { Achievement, UserAchievement, User } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { ACHIEVEMENT_CATEGORIES } from '../utils/constants.js';
import { metricsForUser, syncAchievements } from '../services/progressionService.js';

/**
 * GET /api/achievements
 * The full badge catalogue. For a signed-in user each row also carries whether
 * it is unlocked and how far along they are, so the Achievements page can show
 * progress bars without a second request.
 */
export const listAchievements = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const filter = {};
  if (category && ACHIEVEMENT_CATEGORIES.includes(category)) filter.category = category;

  const achievements = await Achievement.find(filter).sort({ category: 1, order: 1 }).lean();

  if (!req.userId) {
    return res.json({
      success: true,
      data: {
        items: achievements
          .filter((a) => !a.isHidden)
          .map((a) => ({ ...a, unlocked: false, progress: 0, percent: 0 })),
        summary: { unlocked: 0, total: achievements.length },
      },
    });
  }

  const [me, unlockedRows] = await Promise.all([
    User.findById(req.userId).select('counts reputation favoriteGames').lean(),
    UserAchievement.find({ user: req.userId }).select('achievement unlockedAt progress').lean(),
  ]);

  const unlockedMap = new Map(unlockedRows.map((r) => [String(r.achievement), r]));
  const metrics = metricsForUser(me || {});

  const items = achievements
    .filter((a) => !a.isHidden || unlockedMap.has(String(a._id)))
    .map((a) => {
      const row = unlockedMap.get(String(a._id));
      const threshold = a.criteria?.threshold || 1;
      const current = row
        ? threshold
        : Math.min(threshold, metrics[a.criteria?.metric] ?? 0);
      return {
        ...a,
        unlocked: Boolean(row),
        unlockedAt: row?.unlockedAt || null,
        progress: current,
        threshold,
        percent: threshold > 0 ? Math.round((current / threshold) * 100) : 0,
      };
    });

  res.json({
    success: true,
    data: {
      items,
      summary: {
        unlocked: unlockedRows.length,
        total: achievements.length,
        reputation: me?.reputation || 0,
      },
    },
  });
});

/** GET /api/achievements/me - just the ones the signed-in user has unlocked. */
export const getMyAchievements = asyncHandler(async (req, res) => {
  const rows = await UserAchievement.find({ user: req.userId })
    .sort({ unlockedAt: -1 })
    .populate('achievement')
    .lean();

  res.json({
    success: true,
    data: {
      items: rows
        .filter((r) => r.achievement)
        .map((r) => ({ ...r.achievement, unlocked: true, unlockedAt: r.unlockedAt })),
    },
  });
});

/**
 * POST /api/achievements/sync
 * Re-runs the unlock check for the signed-in user. Normally unnecessary because
 * every action triggers it, but useful after a re-seed adds new badges.
 */
export const syncMyAchievements = asyncHandler(async (req, res) => {
  const unlocked = await syncAchievements(req.userId);
  res.json({
    success: true,
    data: {
      unlocked: unlocked.map((a) => ({
        _id: a._id,
        key: a.key,
        title: a.title,
        emoji: a.emoji,
        rarity: a.rarity,
        reward: a.reward,
      })),
      count: unlocked.length,
    },
  });
});

/** GET /api/achievements/:key */
export const getAchievement = asyncHandler(async (req, res) => {
  const achievement = await Achievement.findOne({ key: String(req.params.key).toLowerCase() }).lean();
  if (!achievement) throw ApiError.notFound('Achievement not found');

  const holders = await UserAchievement.find({ achievement: achievement._id })
    .sort({ unlockedAt: -1 })
    .limit(12)
    .populate({ path: 'user', select: 'username displayName avatar gamerId' })
    .lean();

  const total = await UserAchievement.countDocuments({ achievement: achievement._id });

  res.json({
    success: true,
    data: {
      achievement,
      holders: holders.map((h) => h.user).filter(Boolean),
      holderCount: total,
    },
  });
});

export default { listAchievements, getMyAchievements, syncMyAchievements, getAchievement };
