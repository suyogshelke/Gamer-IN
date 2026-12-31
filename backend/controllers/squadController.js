import mongoose from 'mongoose';
import { Squad, Game, Follow, User, USER_CARD_FIELDS } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { PLATFORMS, SQUAD_VISIBILITY } from '../utils/constants.js';
import { notify } from '../services/notificationService.js';

const SQUAD_POPULATE = [
  { path: 'creator', select: USER_CARD_FIELDS },
  { path: 'game', select: 'title shortName slug cover platforms' },
  { path: 'currentPlayers', select: USER_CARD_FIELDS },
  { path: 'invitedUsers', select: USER_CARD_FIELDS },
];

/**
 * Load the viewer's follow relationships so squads can enforce visibility,
 * filter by friends/followers, and annotate mutual friends.
 */
async function getSocialGraph(userId) {
  const followingIds = new Set();
  const followerIds = new Set();
  const friendIds = new Set();

  if (!userId) return { followingIds, followerIds, friendIds };

  const rows = await Follow.find({
    $or: [{ follower: userId }, { following: userId }],
  })
    .select('follower following')
    .lean();

  const viewer = String(userId);
  for (const row of rows) {
    const f = String(row.follower);
    const t = String(row.following);
    if (f === viewer) followingIds.add(t);
    if (t === viewer) followerIds.add(f);
  }

  for (const id of followingIds) {
    if (followerIds.has(id)) friendIds.add(id);
  }

  return { followingIds, followerIds, friendIds };
}

function relationOf(targetId, viewerId, graph) {
  if (!viewerId || !targetId) return null;
  const id = String(targetId);
  if (id === String(viewerId)) return 'self';
  if (graph.friendIds.has(id)) return 'friend';
  if (graph.followingIds.has(id)) return 'following';
  if (graph.followerIds.has(id)) return 'follower';
  return null;
}

function canViewSquad(squad, viewerId, graph) {
  const visibility = squad.visibility || 'public';
  if (visibility === 'public') return true;
  if (!viewerId) return false;

  const viewer = String(viewerId);
  const creatorId = String(squad.creator?._id || squad.creator);
  if (creatorId === viewer) return true;
  if ((squad.currentPlayers || []).some((p) => String(p._id || p) === viewer)) return true;
  if ((squad.invitedUsers || []).some((u) => String(u._id || u) === viewer)) return true;

  if (visibility === 'friends') return graph.friendIds.has(creatorId);
  if (visibility === 'followers') {
    return graph.followingIds.has(creatorId) || graph.followerIds.has(creatorId);
  }
  return false;
}

function decorateSquad(squad, viewerId, graph) {
  const viewer = viewerId ? String(viewerId) : null;
  const creatorId = String(squad.creator?._id || squad.creator);
  const players = squad.currentPlayers || [];
  const invited = squad.invitedUsers || [];

  const inSquad = Boolean(viewer && players.some((p) => String(p._id || p) === viewer));
  const isInvited = Boolean(viewer && invited.some((u) => String(u._id || u) === viewer));
  const relation = relationOf(creatorId, viewerId, graph);

  const friendsInSquad = viewer
    ? players.filter((p) => {
        const pid = String(p._id || p);
        return pid !== viewer && graph.friendIds.has(pid);
      })
    : [];

  return {
    ...squad,
    visibility: squad.visibility || 'public',
    relation,
    inSquad,
    isInvited,
    friendsInSquadCount: friendsInSquad.length,
  };
}

async function resolveValidUsers(rawIds, excludeIds = new Set()) {
  const uniqueIds = [
    ...new Set(
      (Array.isArray(rawIds) ? rawIds : [])
        .map((id) => String(id || '').trim())
        .filter((id) => mongoose.isValidObjectId(id) && !excludeIds.has(id))
    ),
  ].slice(0, 20);

  if (!uniqueIds.length) return [];
  const found = await User.find({ _id: { $in: uniqueIds }, isSuspended: { $ne: true } })
    .select('_id')
    .lean();
  return found.map((u) => u._id);
}

async function fetchPopulatedSquad(squadId) {
  return Squad.findById(squadId).populate(SQUAD_POPULATE).lean();
}

/**
 * GET /api/squads
 * Public + friend/follower-scoped LFG squads with relationship annotations.
 */
export const getSquads = asyncHandler(async (req, res) => {
  const { game, platform, status, scope = 'all' } = req.query;

  const query = {};
  if (game && mongoose.isValidObjectId(game)) query.game = game;
  if (platform && PLATFORMS.includes(platform)) query.platform = platform;
  if (status && ['open', 'full', 'closed'].includes(status)) {
    query.status = status;
  } else {
    query.status = { $in: ['open', 'full'] };
  }

  const [rawSquads, graph] = await Promise.all([
    Squad.find(query).populate(SQUAD_POPULATE).sort({ createdAt: -1 }).limit(80).lean(),
    getSocialGraph(req.userId),
  ]);

  const visible = rawSquads
    .filter((s) => canViewSquad(s, req.userId, graph))
    .map((s) => decorateSquad(s, req.userId, graph));

  const matchesScope = (s, targetScope) => {
    if (!req.userId || targetScope === 'all') return true;
    const viewer = String(req.userId);
    const creatorId = String(s.creator?._id || s.creator);
    const playerIds = (s.currentPlayers || []).map((p) => String(p._id || p));

    if (targetScope === 'friends') {
      return (
        creatorId === viewer ||
        graph.friendIds.has(creatorId) ||
        playerIds.some((id) => graph.friendIds.has(id))
      );
    }
    if (targetScope === 'network') {
      return (
        creatorId === viewer ||
        graph.followingIds.has(creatorId) ||
        graph.followerIds.has(creatorId) ||
        playerIds.some((id) => graph.followingIds.has(id) || graph.followerIds.has(id))
      );
    }
    if (targetScope === 'invited') return s.isInvited;
    if (targetScope === 'mine') return creatorId === viewer || s.inSquad;
    return true;
  };

  const counts = {
    total: visible.length,
    friends: req.userId ? visible.filter((s) => matchesScope(s, 'friends')).length : 0,
    network: req.userId ? visible.filter((s) => matchesScope(s, 'network')).length : 0,
    invited: req.userId ? visible.filter((s) => matchesScope(s, 'invited')).length : 0,
    mine: req.userId ? visible.filter((s) => matchesScope(s, 'mine')).length : 0,
  };

  const items = visible.filter((s) => matchesScope(s, scope)).slice(0, 50);
  res.json({ success: true, data: { items, counts } });
});

/**
 * GET /api/squads/connections
 * Returns the signed-in user's mutual friends, following, and followers for
 * inviting to squads and filtering squad activity.
 */
export const getConnections = asyncHandler(async (req, res) => {
  const rows = await Follow.find({
    $or: [{ follower: req.userId }, { following: req.userId }],
  })
    .populate([
      {
        path: 'follower',
        select: `${USER_CARD_FIELDS} platforms currentlyPlaying`,
        populate: { path: 'currentlyPlaying.game', select: 'title shortName slug' },
      },
      {
        path: 'following',
        select: `${USER_CARD_FIELDS} platforms currentlyPlaying`,
        populate: { path: 'currentlyPlaying.game', select: 'title shortName slug' },
      },
    ])
    .lean();

  const viewer = String(req.userId);
  const byId = new Map();

  for (const row of rows) {
    const fId = row.follower?._id ? String(row.follower._id) : null;
    const tId = row.following?._id ? String(row.following._id) : null;

    if (fId === viewer && row.following && tId !== viewer) {
      const entry = byId.get(tId) || { user: row.following, isFollowing: false, isFollower: false };
      entry.isFollowing = true;
      byId.set(tId, entry);
    }
    if (tId === viewer && row.follower && fId !== viewer) {
      const entry = byId.get(fId) || { user: row.follower, isFollowing: false, isFollower: false };
      entry.isFollower = true;
      byId.set(fId, entry);
    }
  }

  const all = [...byId.values()].map(({ user, isFollowing, isFollower }) => {
    const relation = isFollowing && isFollower ? 'friend' : isFollowing ? 'following' : 'follower';
    return { ...user, relation, isFollowing, isFollower };
  });

  const order = { friend: 0, following: 1, follower: 2 };
  all.sort((a, b) => order[a.relation] - order[b.relation] || (a.displayName || a.username).localeCompare(b.displayName || b.username));

  res.json({
    success: true,
    data: {
      friends: all.filter((u) => u.relation === 'friend'),
      following: all.filter((u) => u.isFollowing),
      followers: all.filter((u) => u.isFollower),
      all,
    },
  });
});

/** POST /api/squads */
export const createSquad = asyncHandler(async (req, res) => {
  const { game, platform, description, micRequired, maxPlayers, visibility = 'public', invitedUsers } = req.body;

  if (!mongoose.isValidObjectId(game)) throw ApiError.badRequest('Select a valid game');
  if (!PLATFORMS.includes(platform)) throw ApiError.badRequest('Select a valid platform');
  if (!SQUAD_VISIBILITY.includes(visibility)) throw ApiError.badRequest('Invalid visibility setting');

  const cleanDesc = String(description || '').trim();
  if (!cleanDesc) throw ApiError.badRequest('Describe what your squad is playing');
  if (cleanDesc.length > 500) throw ApiError.badRequest('Description must be 500 characters or fewer');

  const size = Math.min(16, Math.max(2, parseInt(maxPlayers, 10) || 4));
  const targetGame = await Game.findById(game).select('_id').lean();
  if (!targetGame) throw ApiError.notFound('Selected game was not found');

  const validInvitees = await resolveValidUsers(invitedUsers, new Set([String(req.userId)]));

  const squad = await Squad.create({
    creator: req.userId,
    game: targetGame._id,
    platform,
    description: cleanDesc,
    micRequired: Boolean(micRequired),
    maxPlayers: size,
    visibility,
    invitedUsers: validInvitees,
    currentPlayers: [req.userId],
  });

  await Promise.all(
    validInvitees.map((recipientId) =>
      notify({ recipient: recipientId, actor: req.userId, type: 'squad_invite', squad: squad._id })
    )
  );

  const [populated, graph] = await Promise.all([
    fetchPopulatedSquad(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.status(201).json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** POST /api/squads/:id/invite */
export const inviteToSquad = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');
  if (squad.status !== 'open') throw ApiError.badRequest('Only open squads can send invites');

  const viewer = String(req.userId);
  const isMember =
    String(squad.creator) === viewer || squad.currentPlayers.some((id) => String(id) === viewer);
  if (!isMember) throw ApiError.forbidden('Join the squad before inviting others');

  const rawList = req.body.userIds ?? (req.body.userId ? [req.body.userId] : []);
  const exclude = new Set([
    viewer,
    ...squad.currentPlayers.map(String),
  ]);
  const validInvitees = await resolveValidUsers(rawList, exclude);
  if (!validInvitees.length) throw ApiError.badRequest('Select at least one gamer to invite');

  const existingInvited = new Set(squad.invitedUsers.map(String));
  const newlyInvited = validInvitees.filter((id) => !existingInvited.has(String(id)));

  if (validInvitees.length) {
    await Squad.findByIdAndUpdate(squad._id, {
      $addToSet: { invitedUsers: { $each: validInvitees } },
    });
  }

  await Promise.all(
    (newlyInvited.length ? newlyInvited : validInvitees).map((recipientId) =>
      notify({ recipient: recipientId, actor: req.userId, type: 'squad_invite', squad: squad._id })
    )
  );

  const [populated, graph] = await Promise.all([
    fetchPopulatedSquad(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph), invited: validInvitees.length } });
});

/** POST /api/squads/:id/join */
export const joinSquad = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');

  if (squad.status !== 'open') throw ApiError.badRequest('This squad is no longer open');

  const viewer = String(req.userId);
  if (squad.currentPlayers.some((id) => String(id) === viewer)) {
    throw ApiError.badRequest('You are already in this squad');
  }
  if (squad.currentPlayers.length >= squad.maxPlayers) {
    throw ApiError.badRequest('This squad is full');
  }

  const graph = await getSocialGraph(req.userId);
  const creatorId = String(squad.creator);
  const isInvited = squad.invitedUsers.some((id) => String(id) === viewer);

  if (squad.visibility === 'friends' && !isInvited && !graph.friendIds.has(creatorId)) {
    throw ApiError.forbidden('This squad is restricted to mutual friends or invited players');
  }
  if (
    squad.visibility === 'followers' &&
    !isInvited &&
    !graph.followingIds.has(creatorId) &&
    !graph.followerIds.has(creatorId)
  ) {
    throw ApiError.forbidden('This squad is restricted to followers, following, or invited players');
  }

  squad.currentPlayers.push(req.userId);
  squad.invitedUsers = squad.invitedUsers.filter((id) => String(id) !== viewer);
  if (squad.currentPlayers.length >= squad.maxPlayers) {
    squad.status = 'full';
  }

  await squad.save();

  await notify({ recipient: squad.creator, actor: req.userId, type: 'squad_join', squad: squad._id });

  const populated = await fetchPopulatedSquad(squad._id);
  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** POST /api/squads/:id/leave */
export const leaveSquad = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');

  const viewer = String(req.userId);
  if (!squad.currentPlayers.some((id) => String(id) === viewer)) {
    throw ApiError.badRequest('You are not in this squad');
  }

  squad.currentPlayers = squad.currentPlayers.filter((id) => String(id) !== viewer);

  if (String(squad.creator) === viewer) {
    if (squad.currentPlayers.length > 0) {
      squad.creator = squad.currentPlayers[0];
    } else {
      squad.status = 'closed';
    }
  }

  if (squad.status === 'full' && squad.currentPlayers.length < squad.maxPlayers) {
    squad.status = 'open';
  }

  await squad.save();

  const [populated, graph] = await Promise.all([
    fetchPopulatedSquad(squad._id),
    getSocialGraph(req.userId),
  ]);
  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** DELETE /api/squads/:id */
export const closeSquad = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');

  const isOwner = String(squad.creator) === String(req.userId);
  if (!isOwner && req.user?.role !== 'admin') {
    throw ApiError.forbidden('Only the squad host can close this squad');
  }

  squad.status = 'closed';
  await squad.save();
  res.json({ success: true, data: { closed: true, _id: squad._id } });
});
