import { Achievement, UserAchievement, User } from '../models/index.js';
import { notify } from './notificationService.js';

/**
 * Reputation + achievement engine.
 *
 * Every action that should move a user's standing funnels through
 * recordActivity(), which awards reputation and then re-checks the achievement
 * catalogue. Keeping both in one module avoids a circular dependency between
 * "awarding reputation" and "unlocking the reputation achievement".
 */

// The catalogue is small and changes only when re-seeded, so cache it briefly
// instead of hitting MongoDB on every like.
let catalogueCache = null;
let catalogueLoadedAt = 0;
const CATALOGUE_TTL_MS = 60_000;

async function getCatalogue() {
  const now = Date.now();
  if (catalogueCache && now - catalogueLoadedAt < CATALOGUE_TTL_MS) return catalogueCache;
  catalogueCache = await Achievement.find({ 'criteria.metric': { $ne: 'manual' } }).lean();
  catalogueLoadedAt = now;
  return catalogueCache;
}

/** Call after re-seeding so the next request picks up new achievements. */
export function clearCatalogueCache() {
  catalogueCache = null;
  catalogueLoadedAt = 0;
}

/** Read every metric the achievement criteria can reference off one user doc. */
export function metricsForUser(user) {
  const c = user.counts || {};
  return {
    posts: c.posts || 0,
    clips: c.clips || 0,
    followers: c.followers || 0,
    following: c.following || 0,
    likesReceived: c.likesReceived || 0,
    commentsWritten: c.commentsWritten || 0,
    communities: c.communities || 0,
    favoriteGames: (user.favoriteGames || []).length,
    reputation: user.reputation || 0,
  };
}

const metricsFor = metricsForUser;

export async function awardReputation(userId, amount) {
  if (!userId || !amount) return null;
  return User.findByIdAndUpdate(
    userId,
    { $inc: { reputation: amount } },
    { new: true }
  );
}

/**
 * Unlock any achievements the user now qualifies for.
 * Returns the list of newly unlocked achievements (possibly empty).
 */
export async function syncAchievements(userId) {
  const user = await User.findById(userId).select('counts reputation favoriteGames');
  if (!user) return [];

  const catalogue = await getCatalogue();
  if (!catalogue.length) return [];

  const alreadyUnlocked = await UserAchievement.find({ user: userId }).select('achievement').lean();
  const unlockedIds = new Set(alreadyUnlocked.map((r) => String(r.achievement)));

  const metrics = metricsFor(user);
  const earned = catalogue.filter((a) => {
    if (unlockedIds.has(String(a._id))) return false;
    const value = metrics[a.criteria?.metric];
    if (typeof value !== 'number') return false;
    return value >= (a.criteria?.threshold || 1);
  });

  if (!earned.length) return [];

  // ordered:false so a duplicate-key race with a concurrent request doesn't
  // abort the whole batch - the unique index is the real guard.
  let inserted = [];
  try {
    inserted = await UserAchievement.insertMany(
      earned.map((a) => ({
        user: userId,
        achievement: a._id,
        progress: metrics[a.criteria.metric],
      })),
      { ordered: false }
    );
  } catch (err) {
    // Some inserts may still have succeeded; keep whatever landed.
    inserted = err?.insertedDocs || [];
  }

  const insertedIds = new Set(inserted.map((d) => String(d.achievement)));
  const actuallyEarned = earned.filter((a) => insertedIds.has(String(a._id)));
  if (!actuallyEarned.length) return [];

  const reward = actuallyEarned.reduce((sum, a) => sum + (a.reward || 0), 0);
  await User.findByIdAndUpdate(userId, {
    $inc: { reputation: reward, 'counts.achievements': actuallyEarned.length },
  });

  await Promise.all(
    actuallyEarned.map((a) =>
      notify({ recipient: userId, actor: null, type: 'achievement', achievement: a._id })
    )
  );

  return actuallyEarned;
}

/**
 * The single entry point for "something happened that changes standing".
 *
 *   await recordActivity(userId, { reputation: REPUTATION.LIKE_RECEIVED });
 *
 * Never let progression bookkeeping fail the user's actual request - a like
 * that succeeded but failed to award reputation should still return 200.
 */
export async function recordActivity(userId, { reputation = 0, checkAchievements = true } = {}) {
  if (!userId) return { unlocked: [] };
  try {
    if (reputation) await awardReputation(userId, reputation);
    // Two passes at most: reputation gained above can itself unlock a
    // reputation-threshold achievement, whose reward we don't chase further.
    let unlocked = [];
    if (checkAchievements) {
      unlocked = await syncAchievements(userId);
      if (unlocked.length) {
        const more = await syncAchievements(userId);
        unlocked = unlocked.concat(more);
      }
    }
    return { unlocked };
  } catch (err) {
    console.warn('[GameRIN] progression update failed:', err.message);
    return { unlocked: [] };
  }
}

export default { awardReputation, syncAchievements, recordActivity, clearCatalogueCache };
