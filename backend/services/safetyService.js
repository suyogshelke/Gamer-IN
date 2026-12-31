import mongoose from 'mongoose';
import { Block, Mute, Follow } from '../models/index.js';

/**
 * Load all Block & Mute relationships relevant to `viewerId`.
 * - bilateralBlockedIds: users viewer blocked OR who blocked viewer
 * - mutedIds: users viewer muted one-way
 * - hiddenAuthorIds: union of bilateralBlockedIds and mutedIds
 */
export async function getSafetySets(viewerId) {
  const empty = {
    blockedIds: new Set(),
    blockedByIds: new Set(),
    bilateralBlockedIds: new Set(),
    mutedIds: new Set(),
    hiddenAuthorIds: new Set(),
    bilateralBlockedObjectIds: [],
    hiddenAuthorObjectIds: [],
  };
  if (!viewerId || !mongoose.isValidObjectId(viewerId)) return empty;

  const [blockRows, muteRows] = await Promise.all([
    Block.find({ $or: [{ blocker: viewerId }, { blocked: viewerId }] })
      .select('blocker blocked')
      .lean(),
    Mute.find({ muter: viewerId }).select('muted').lean(),
  ]);

  const viewer = String(viewerId);
  const blockedIds = new Set();
  const blockedByIds = new Set();
  const bilateralBlockedIds = new Set();
  const mutedIds = new Set();
  const hiddenAuthorIds = new Set();

  for (const row of blockRows) {
    const b1 = String(row.blocker);
    const b2 = String(row.blocked);
    if (b1 === viewer && b2 !== viewer) {
      blockedIds.add(b2);
      bilateralBlockedIds.add(b2);
      hiddenAuthorIds.add(b2);
    } else if (b2 === viewer && b1 !== viewer) {
      blockedByIds.add(b1);
      bilateralBlockedIds.add(b1);
      hiddenAuthorIds.add(b1);
    }
  }

  for (const row of muteRows) {
    const m = String(row.muted);
    if (m !== viewer) {
      mutedIds.add(m);
      hiddenAuthorIds.add(m);
    }
  }

  const toObjectIds = (set) =>
    [...set]
      .filter((id) => mongoose.isValidObjectId(id))
      .map((id) => new mongoose.Types.ObjectId(id));

  return {
    blockedIds,
    blockedByIds,
    bilateralBlockedIds,
    mutedIds,
    hiddenAuthorIds,
    bilateralBlockedObjectIds: toObjectIds(bilateralBlockedIds),
    hiddenAuthorObjectIds: toObjectIds(hiddenAuthorIds),
  };
}

export async function isBlockedBetween(userA, userB) {
  if (!userA || !userB) return false;
  if (String(userA) === String(userB)) return false;
  if (!mongoose.isValidObjectId(userA) || !mongoose.isValidObjectId(userB)) return false;

  const found = await Block.exists({
    $or: [
      { blocker: userA, blocked: userB },
      { blocker: userB, blocked: userA },
    ],
  });
  return Boolean(found);
}

export async function areMutualFriends(userA, userB) {
  if (!userA || !userB) return false;
  if (String(userA) === String(userB)) return false;
  if (!mongoose.isValidObjectId(userA) || !mongoose.isValidObjectId(userB)) return false;

  const [aFollowsB, bFollowsA] = await Promise.all([
    Follow.exists({ follower: userA, following: userB }),
    Follow.exists({ follower: userB, following: userA }),
  ]);
  return Boolean(aFollowsB && bFollowsA);
}

export default { getSafetySets, isBlockedBetween, areMutualFriends };

