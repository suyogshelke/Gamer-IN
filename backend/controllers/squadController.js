import mongoose from 'mongoose';
import { Squad, SquadMessage, Game, Follow, User, USER_CARD_FIELDS } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { PLATFORMS, SQUAD_VISIBILITY, SQUAD_REGIONS, SQUAD_RANK_TIERS, SQUAD_ROLES } from '../utils/constants.js';
import { sanitizeExternalUrl } from '../utils/text.js';
import { notify } from '../services/notificationService.js';
import { getSafetySets, isBlockedBetween } from '../services/safetyService.js';
import { emitToSquad, emitToUser, isUserOnline } from '../services/socketService.js';
import { processUploadedPostMedia } from '../services/mediaService.js';
import { removeUploads } from '../utils/files.js';
import { toggleMessageReaction } from '../utils/reactions.js';

const SQUAD_POPULATE = [
  { path: 'creator', select: USER_CARD_FIELDS },
  { path: 'game', select: 'title shortName slug cover platforms' },
  { path: 'currentPlayers', select: USER_CARD_FIELDS },
  { path: 'invitedUsers', select: USER_CARD_FIELDS },
];

/** Automatically close any active LFG lobbies whose `expiresAt` has passed. */
export async function expireStaleSquads() {
  const now = new Date();
  const expired = await Squad.find({
    status: { $in: ['open', 'full'] },
    expiresAt: { $lte: now },
  })
    .select('_id')
    .lean();

  if (!expired.length) return 0;

  const ids = expired.map((s) => s._id);
  await Squad.updateMany({ _id: { $in: ids } }, { $set: { status: 'closed' } });
  for (const id of ids) {
    emitToSquad(id, 'squad:closed', { squadId: String(id), reason: 'expired' });
  }
  return ids.length;
}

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
  const readyIds = (squad.readyPlayers || []).map((id) => String(id?._id || id));
  const readySet = new Set(readyIds);

  const isHost = Boolean(viewer && creatorId === viewer);
  const inSquad = Boolean(viewer && (isHost || players.some((p) => String(p._id || p) === viewer)));
  const isInvited = Boolean(viewer && invited.some((u) => String(u._id || u) === viewer));
  const relation = relationOf(creatorId, viewerId, graph);

  const friendsInSquad = viewer
    ? players.filter((p) => {
        const pid = String(p._id || p);
        return pid !== viewer && graph.friendIds.has(pid);
      })
    : [];

  // Party code and Discord/voice links are strictly hidden from non-members.
  const { partyCode, voiceLink, ...rest } = squad;

  return {
    ...rest,
    creator: squad.creator?._id ? { ...squad.creator, isOnline: isUserOnline(squad.creator._id) } : squad.creator,
    currentPlayers: players.map((p) => (p?._id ? { ...p, isOnline: isUserOnline(p._id) } : p)),
    ...(inSquad ? { partyCode: partyCode || '', voiceLink: voiceLink || '' } : {}),
    region: squad.region || 'Any Region',
    minRank: squad.minRank || 'Any Rank',
    rolesNeeded: Array.isArray(squad.rolesNeeded) ? squad.rolesNeeded : [],
    readyPlayers: readyIds,
    readyCount: players.filter((p) => readySet.has(String(p._id || p))).length,
    isReady: Boolean(viewer && readySet.has(viewer)),
    isHost,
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
  const found = await User.find({
    _id: { $in: uniqueIds },
    isSuspended: { $ne: true },
    onboardingCompleted: { $ne: false },
  })
    .select('_id')
    .lean();
  return found.map((u) => u._id);
}

async function fetchPopulatedSquad(squadId) {
  return Squad.findById(squadId).populate(SQUAD_POPULATE).lean();
}

async function appendSystemSquadMessage(squadId, content) {
  const msg = await SquadMessage.create({
    squad: squadId,
    sender: null,
    type: 'system',
    content,
  });
  emitToSquad(squadId, 'squad:message', {
    squadId: String(squadId),
    message: msg.toObject(),
  });
  return msg;
}

async function broadcastSquadUpdate(squadId) {
  const populated = await fetchPopulatedSquad(squadId);
  if (!populated) return null;
  const players = populated.currentPlayers || [];
  const readyIds = (populated.readyPlayers || []).map((id) => String(id?._id || id));
  const readySet = new Set(readyIds);

  // Viewer-specific flags (isHost, isReady, inSquad) are omitted from shared room events.
  emitToSquad(squadId, 'squad:updated', {
    squad: {
      _id: populated._id,
      creator: populated.creator,
      game: populated.game,
      platform: populated.platform,
      description: populated.description,
      micRequired: populated.micRequired,
      maxPlayers: populated.maxPlayers,
      currentPlayers: players,
      invitedUsers: populated.invitedUsers,
      partyCode: populated.partyCode || '',
      voiceLink: populated.voiceLink || '',
      readyPlayers: readyIds,
      readyCount: players.filter((p) => readySet.has(String(p._id || p))).length,
      visibility: populated.visibility || 'public',
      region: populated.region || 'Any Region',
      minRank: populated.minRank || 'Any Rank',
      rolesNeeded: Array.isArray(populated.rolesNeeded) ? populated.rolesNeeded : [],
      status: populated.status,
      expiresAt: populated.expiresAt,
    },
  });
  return populated;
}

/**
 * GET /api/squads
 * Public + friend/follower-scoped LFG squads with relationship annotations
 * and block/mute filtering.
 */
export const getSquads = asyncHandler(async (req, res) => {
  await expireStaleSquads();

  const { game, platform, status, region, minRank, role, quickMatch, scope = 'all' } = req.query;
  const now = new Date();

  const query = {};
  if (game && mongoose.isValidObjectId(game)) query.game = game;
  if (platform && PLATFORMS.includes(platform)) query.platform = platform;
  if (region && SQUAD_REGIONS.includes(region) && region !== 'Any Region') query.region = region;
  if (minRank && SQUAD_RANK_TIERS.includes(minRank) && minRank !== 'Any Rank') query.minRank = minRank;
  if (role && SQUAD_ROLES.includes(role)) query.rolesNeeded = role;
  if (status && ['open', 'full', 'closed'].includes(status)) {
    query.status = status;
    if (status !== 'closed') query.expiresAt = { $gt: now };
  } else {
    query.status = { $in: ['open', 'full'] };
    query.expiresAt = { $gt: now };
  }

  const [rawSquads, graph, safety, viewerDoc] = await Promise.all([
    Squad.find(query).populate(SQUAD_POPULATE).sort({ createdAt: -1 }).limit(80).lean(),
    getSocialGraph(req.userId),
    getSafetySets(req.userId),
    quickMatch === 'true' && req.userId
      ? User.findById(req.userId).select('preferredRegion platforms gamingRanks favoriteGames').lean()
      : Promise.resolve(null),
  ]);

  const visible = rawSquads
    .filter((s) => {
      const creatorId = String(s.creator?._id || s.creator);
      if (safety.hiddenAuthorIds.has(creatorId)) return false;
      return canViewSquad(s, req.userId, graph);
    })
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

  let items = visible.filter((s) => matchesScope(s, scope));

  if (quickMatch === 'true' && viewerDoc) {
    const vRegion = viewerDoc.preferredRegion || 'Any Region';
    const vPlats = new Set(viewerDoc.platforms || []);
    const vGames = new Set((viewerDoc.favoriteGames || []).map(String));
    const vRankText = (viewerDoc.gamingRanks || []).map((r) => String(r.rank || '').toLowerCase());

    items = items
      .filter((s) => {
        if (s.status !== 'open') return false;
        if (vRegion !== 'Any Region' && s.region !== 'Any Region' && s.region !== vRegion) return false;
        return true;
      })
      .map((s) => {
        let matchScore = 0;
        if (vRegion !== 'Any Region' && s.region === vRegion) matchScore += 5;
        if (vPlats.has(s.platform)) matchScore += 3;
        if (s.game?._id && vGames.has(String(s.game._id))) matchScore += 3;
        if (s.minRank && s.minRank !== 'Any Rank') {
          const base = s.minRank.replace('+', '').toLowerCase();
          if (vRankText.some((rk) => rk.includes(base))) matchScore += 4;
        }
        matchScore += (s.friendsInSquadCount || 0) * 2;
        return { ...s, matchScore };
      })
      .sort((a, b) => b.matchScore - a.matchScore || new Date(b.createdAt) - new Date(a.createdAt));
  }

  res.json({ success: true, data: { items: items.slice(0, 50), counts } });
});

/** GET /api/squads/:id */
export const getSquad = asyncHandler(async (req, res) => {
  await expireStaleSquads();
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');

  const [squad, graph, safety] = await Promise.all([
    fetchPopulatedSquad(req.params.id),
    getSocialGraph(req.userId),
    getSafetySets(req.userId),
  ]);
  if (!squad) throw ApiError.notFound('Squad not found');

  const creatorId = String(squad.creator?._id || squad.creator);
  if (safety.bilateralBlockedIds.has(creatorId)) {
    throw ApiError.notFound('Squad not found');
  }
  if (!canViewSquad(squad, req.userId, graph)) {
    throw ApiError.forbidden('This squad is private');
  }

  res.json({ success: true, data: { squad: decorateSquad(squad, req.userId, graph) } });
});

/** GET /api/squads/connections */
export const getConnections = asyncHandler(async (req, res) => {
  const [rows, safety] = await Promise.all([
    Follow.find({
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
      .lean(),
    getSafetySets(req.userId),
  ]);

  const viewer = String(req.userId);
  const byId = new Map();

  for (const row of rows) {
    const fId = row.follower?._id ? String(row.follower._id) : null;
    const tId = row.following?._id ? String(row.following._id) : null;

    if (fId === viewer && row.following && tId !== viewer && !safety.bilateralBlockedIds.has(tId)) {
      const entry = byId.get(tId) || { user: row.following, isFollowing: false, isFollower: false };
      entry.isFollowing = true;
      byId.set(tId, entry);
    }
    if (tId === viewer && row.follower && fId !== viewer && !safety.bilateralBlockedIds.has(fId)) {
      const entry = byId.get(fId) || { user: row.follower, isFollowing: false, isFollower: false };
      entry.isFollower = true;
      byId.set(fId, entry);
    }
  }

  const all = [...byId.values()].map(({ user, isFollowing, isFollower }) => {
    const relation = isFollowing && isFollower ? 'friend' : isFollowing ? 'following' : 'follower';
    return { ...user, isOnline: isUserOnline(user._id), relation, isFollowing, isFollower };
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
  const {
    game,
    platform,
    description,
    micRequired,
    maxPlayers,
    visibility = 'public',
    region = 'Any Region',
    minRank = 'Any Rank',
    rolesNeeded = [],
    invitedUsers,
    partyCode = '',
    voiceLink = '',
    durationHours = 3,
  } = req.body;

  if (!mongoose.isValidObjectId(game)) throw ApiError.badRequest('Select a valid game');
  if (!PLATFORMS.includes(platform)) throw ApiError.badRequest('Select a valid platform');
  if (!SQUAD_VISIBILITY.includes(visibility)) throw ApiError.badRequest('Invalid visibility setting');
  const cleanRegion = SQUAD_REGIONS.includes(region) ? region : 'Any Region';
  const cleanMinRank = SQUAD_RANK_TIERS.includes(minRank) ? minRank : 'Any Rank';
  const cleanRoles = Array.isArray(rolesNeeded)
    ? [...new Set(rolesNeeded.filter((r) => SQUAD_ROLES.includes(r)))].slice(0, 5)
    : [];

  const cleanDesc = String(description || '').trim();
  if (!cleanDesc) throw ApiError.badRequest('Describe what your squad is playing');
  if (cleanDesc.length > 500) throw ApiError.badRequest('Description must be 500 characters or fewer');

  const cleanPartyCode = String(partyCode || '').trim();
  if (cleanPartyCode.length > 40) throw ApiError.badRequest('Party code must be 40 characters or fewer');

  let cleanVoiceLink = '';
  if (String(voiceLink || '').trim()) {
    cleanVoiceLink = sanitizeExternalUrl(String(voiceLink).trim(), { requireHttp: true, maxLen: 300 });
    if (cleanVoiceLink === null) {
      throw ApiError.badRequest('Discord / voice link must be a valid http(s) URL');
    }
  }

  const hours = Math.min(12, Math.max(1, parseInt(durationHours, 10) || 3));
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  const size = Math.min(16, Math.max(2, parseInt(maxPlayers, 10) || 4));

  const targetGame = await Game.findById(game).select('_id').lean();
  if (!targetGame) throw ApiError.notFound('Selected game was not found');

  const safety = await getSafetySets(req.userId);
  const exclude = new Set([String(req.userId), ...safety.bilateralBlockedIds]);
  const validInvitees = await resolveValidUsers(invitedUsers, exclude);

  const squad = await Squad.create({
    creator: req.userId,
    game: targetGame._id,
    platform,
    description: cleanDesc,
    micRequired: Boolean(micRequired),
    maxPlayers: size,
    visibility,
    region: cleanRegion,
    minRank: cleanMinRank,
    rolesNeeded: cleanRoles,
    invitedUsers: validInvitees,
    currentPlayers: [req.userId],
    readyPlayers: [req.userId],
    partyCode: cleanPartyCode,
    voiceLink: cleanVoiceLink,
    expiresAt,
  });

  await Promise.all([
    appendSystemSquadMessage(squad._id, 'Squad lobby created'),
    ...validInvitees.map((recipientId) =>
      notify({ recipient: recipientId, actor: req.userId, type: 'squad_invite', squad: squad._id })
    ),
  ]);

  const [populated, graph] = await Promise.all([
    fetchPopulatedSquad(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.status(201).json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** PUT /api/squads/:id/lobby - host-only updates (party code, Discord voice link, status, expiry). */
export const updateSquadLobby = asyncHandler(async (req, res) => {
  await expireStaleSquads();
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');

  if (String(squad.creator) !== String(req.userId)) {
    throw ApiError.forbidden('Only the squad host can update lobby controls');
  }
  if (squad.status === 'closed') {
    throw ApiError.badRequest('Closed squads cannot be edited');
  }

  const { partyCode, voiceLink, description, status, extendHours, region, minRank, rolesNeeded } = req.body;

  if (region !== undefined && SQUAD_REGIONS.includes(region)) squad.region = region;
  if (minRank !== undefined && SQUAD_RANK_TIERS.includes(minRank)) squad.minRank = minRank;
  if (Array.isArray(rolesNeeded)) {
    squad.rolesNeeded = [...new Set(rolesNeeded.filter((r) => SQUAD_ROLES.includes(r)))].slice(0, 5);
  }

  if (partyCode !== undefined) {
    const clean = String(partyCode || '').trim();
    if (clean.length > 40) throw ApiError.badRequest('Party code must be 40 characters or fewer');
    squad.partyCode = clean;
  }

  if (voiceLink !== undefined) {
    const raw = String(voiceLink || '').trim();
    if (!raw) {
      squad.voiceLink = '';
    } else {
      const clean = sanitizeExternalUrl(raw, { requireHttp: true, maxLen: 300 });
      if (clean === null) throw ApiError.badRequest('Discord / voice link must be a valid http(s) URL');
      squad.voiceLink = clean;
    }
  }

  if (description !== undefined) {
    const clean = String(description || '').trim();
    if (!clean) throw ApiError.badRequest('Description cannot be empty');
    if (clean.length > 500) throw ApiError.badRequest('Description must be 500 characters or fewer');
    squad.description = clean;
  }

  if (extendHours !== undefined) {
    const h = Math.min(12, Math.max(1, parseInt(extendHours, 10) || 2));
    squad.expiresAt = new Date(Date.now() + h * 60 * 60 * 1000);
  }

  if (status !== undefined) {
    if (!['open', 'full'].includes(status)) {
      throw ApiError.badRequest('Host can toggle status between open and full');
    }
    if (status === 'open' && squad.currentPlayers.length >= squad.maxPlayers) {
      throw ApiError.badRequest('Squad is at maximum capacity; increase slots or kick a player to reopen');
    }
    squad.status = status;
  }

  await squad.save();
  const [populated, graph] = await Promise.all([
    broadcastSquadUpdate(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** POST /api/squads/:id/ready - joined members toggle their Ready state. */
export const toggleReady = asyncHandler(async (req, res) => {
  await expireStaleSquads();
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');
  if (squad.status === 'closed') throw ApiError.badRequest('This squad is closed');

  const viewer = String(req.userId);
  const inSquad =
    String(squad.creator) === viewer || squad.currentPlayers.some((id) => String(id) === viewer);
  if (!inSquad) throw ApiError.forbidden('Join the squad to set your ready status');

  const currentlyReady = (squad.readyPlayers || []).some((id) => String(id) === viewer);
  if (currentlyReady) {
    squad.readyPlayers = squad.readyPlayers.filter((id) => String(id) !== viewer);
  } else {
    squad.readyPlayers = [...(squad.readyPlayers || []), req.userId];
  }

  await squad.save();

  const [populated, graph] = await Promise.all([
    broadcastSquadUpdate(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** POST /api/squads/:id/kick/:targetUserId - host removes a member from the lobby. */
export const kickFromSquad = asyncHandler(async (req, res) => {
  await expireStaleSquads();
  const { id, targetUserId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(targetUserId)) {
    throw ApiError.badRequest('Invalid squad or user id');
  }

  const squad = await Squad.findById(id);
  if (!squad) throw ApiError.notFound('Squad not found');

  if (String(squad.creator) !== String(req.userId)) {
    throw ApiError.forbidden('Only the squad host can remove players');
  }
  if (String(targetUserId) === String(req.userId)) {
    throw ApiError.badRequest('You cannot kick yourself — leave or close the squad instead');
  }
  if (!squad.currentPlayers.some((p) => String(p) === String(targetUserId))) {
    throw ApiError.badRequest('That player is not in this squad');
  }

  const targetUser = await User.findById(targetUserId).select('username displayName').lean();
  squad.currentPlayers = squad.currentPlayers.filter((p) => String(p) !== String(targetUserId));
  squad.readyPlayers = (squad.readyPlayers || []).filter((p) => String(p) !== String(targetUserId));
  if (squad.status === 'full' && squad.currentPlayers.length < squad.maxPlayers) {
    squad.status = 'open';
  }
  await squad.save();

  await Promise.all([
    appendSystemSquadMessage(
      squad._id,
      `@${targetUser?.username || 'player'} was removed from the squad`
    ),
    notify({ recipient: targetUserId, actor: req.userId, type: 'squad_kicked', squad: squad._id }),
  ]);

  emitToUser(targetUserId, 'squad:kicked', { squadId: String(squad._id) });

  const [populated, graph] = await Promise.all([
    broadcastSquadUpdate(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph) } });
});

/** POST /api/squads/:id/invite */
export const inviteToSquad = asyncHandler(async (req, res) => {
  await expireStaleSquads();
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id);
  if (!squad) throw ApiError.notFound('Squad not found');
  if (squad.status !== 'open') throw ApiError.badRequest('Only open squads can send invites');

  const viewer = String(req.userId);
  const isMember =
    String(squad.creator) === viewer || squad.currentPlayers.some((id) => String(id) === viewer);
  if (!isMember) throw ApiError.forbidden('Join the squad before inviting others');

  const safety = await getSafetySets(req.userId);
  const rawList = req.body.userIds ?? (req.body.userId ? [req.body.userId] : []);
  const exclude = new Set([
    viewer,
    ...squad.currentPlayers.map(String),
    ...safety.bilateralBlockedIds,
  ]);
  const validInvitees = await resolveValidUsers(rawList, exclude);
  if (!validInvitees.length) throw ApiError.badRequest('Select at least one eligible gamer to invite');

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
    broadcastSquadUpdate(squad._id),
    getSocialGraph(req.userId),
  ]);

  res.json({ success: true, data: { squad: decorateSquad(populated, req.userId, graph), invited: validInvitees.length } });
});

/** POST /api/squads/:id/join */
export const joinSquad = asyncHandler(async (req, res) => {
  await expireStaleSquads();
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

  // Enforce bilateral blocks against host or existing lobby players.
  const safety = await getSafetySets(req.userId);
  const blockedInRoom =
    safety.bilateralBlockedIds.has(String(squad.creator)) ||
    squad.currentPlayers.some((id) => safety.bilateralBlockedIds.has(String(id)));
  if (blockedInRoom) {
    throw ApiError.forbidden('You cannot join this squad due to a user block');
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

  const joiner = await User.findById(req.userId).select('username').lean();
  await Promise.all([
    appendSystemSquadMessage(squad._id, `@${joiner?.username || 'player'} joined the squad`),
    notify({ recipient: squad.creator, actor: req.userId, type: 'squad_join', squad: squad._id }),
  ]);

  const populated = await broadcastSquadUpdate(squad._id);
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
  squad.readyPlayers = (squad.readyPlayers || []).filter((id) => String(id) !== viewer);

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

  const leaver = await User.findById(req.userId).select('username').lean();
  await appendSystemSquadMessage(squad._id, `@${leaver?.username || 'player'} left the squad`);

  const [populated, graph] = await Promise.all([
    broadcastSquadUpdate(squad._id),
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
  if (!isOwner) {
    throw ApiError.forbidden('Only the squad host can close this squad');
  }

  squad.status = 'closed';
  await squad.save();
  await appendSystemSquadMessage(squad._id, 'Squad lobby closed by host');
  emitToSquad(squad._id, 'squad:closed', { squadId: String(squad._id), reason: 'host_closed' });

  res.json({ success: true, data: { closed: true, _id: squad._id } });
});

/** GET /api/squads/:id/messages - restricted strictly to joined members. */
export const getSquadMessages = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
  const squad = await Squad.findById(req.params.id).select('creator currentPlayers').lean();
  if (!squad) throw ApiError.notFound('Squad not found');

  const viewer = String(req.userId);
  const isMember =
    String(squad.creator) === viewer || (squad.currentPlayers || []).some((id) => String(id) === viewer);
  if (!isMember) {
    throw ApiError.forbidden('Join this squad to read lobby chat');
  }

  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 60));
  const messages = await SquadMessage.find({ squad: squad._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate([
      { path: 'sender', select: USER_CARD_FIELDS },
      {
        path: 'replyTo',
        select: 'content type sender attachments createdAt',
        populate: { path: 'sender', select: USER_CARD_FIELDS },
      },
    ])
    .lean();

  res.json({ success: true, data: { items: messages.reverse() } });
});

/** POST /api/squads/:id/messages - restricted strictly to joined members. */
export const postSquadMessage = asyncHandler(async (req, res) => {
  const cleanup = async (media = []) => {
    const urls = (media.length ? media : (req.files || []).map((f) => `/uploads/posts/${f.filename}`))
      .flatMap((m) => (typeof m === 'string' ? [m] : [m.url, m.thumbnail]));
    if (urls.length) await removeUploads(urls);
  };

  let attachments = [];
  try {
    await expireStaleSquads();
    if (!mongoose.isValidObjectId(req.params.id)) throw ApiError.badRequest('Invalid squad id');
    const squad = await Squad.findById(req.params.id).select('creator currentPlayers status').lean();
    if (!squad) throw ApiError.notFound('Squad not found');
    if (squad.status === 'closed') throw ApiError.badRequest('This squad lobby is closed');

    const viewer = String(req.userId);
    const isMember =
      String(squad.creator) === viewer || (squad.currentPlayers || []).some((id) => String(id) === viewer);
    if (!isMember) {
      throw ApiError.forbidden('Join this squad to send lobby messages');
    }

    const content = String(req.body?.content || '').trim();
    if (content.length > 1000) throw ApiError.badRequest('Message must be 1000 characters or fewer');

    let validReplyTo = null;
    if (req.body?.replyToId) {
      if (!mongoose.isValidObjectId(req.body.replyToId)) throw ApiError.badRequest('Invalid reply message id');
      const replyTarget = await SquadMessage.findOne({ _id: req.body.replyToId, squad: squad._id })
        .select('_id')
        .lean();
      if (!replyTarget) throw ApiError.notFound('Replied message was not found in this lobby');
      validReplyTo = replyTarget._id;
    }

    attachments = await processUploadedPostMedia(req.files || []);
    if (!content && attachments.length === 0) {
      throw ApiError.badRequest('Enter a message or attach media');
    }

    const created = await SquadMessage.create({
      squad: squad._id,
      sender: req.userId,
      type: 'text',
      content,
      attachments,
      replyTo: validReplyTo,
    });

    const populated = await SquadMessage.findById(created._id)
      .populate([
        { path: 'sender', select: USER_CARD_FIELDS },
        {
          path: 'replyTo',
          select: 'content type sender attachments createdAt',
          populate: { path: 'sender', select: USER_CARD_FIELDS },
        },
      ])
      .lean();

    emitToSquad(squad._id, 'squad:message', {
      squadId: String(squad._id),
      message: populated,
    });

    res.status(201).json({ success: true, data: { message: populated } });
  } catch (err) {
    await cleanup(attachments);
    throw err;
  }
});

/** POST /api/squads/:id/messages/:messageId/react */
export const reactToSquadMessage = asyncHandler(async (req, res) => {
  const { id, messageId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(messageId)) {
    throw ApiError.badRequest('Invalid squad or message id');
  }
  const squad = await Squad.findById(id).select('creator currentPlayers').lean();
  if (!squad) throw ApiError.notFound('Squad not found');

  const viewer = String(req.userId);
  const isMember =
    String(squad.creator) === viewer || (squad.currentPlayers || []).some((p) => String(p) === viewer);
  if (!isMember) throw ApiError.forbidden('Join this squad to react to lobby messages');

  const msg = await SquadMessage.findOne({ _id: messageId, squad: squad._id });
  if (!msg) throw ApiError.notFound('Message not found');

  const reactions = await toggleMessageReaction(msg, req.userId, req.body?.emoji);
  emitToSquad(squad._id, 'squad:reaction', {
    squadId: String(squad._id),
    messageId: String(msg._id),
    reactions,
  });

  res.json({ success: true, data: { messageId: String(msg._id), reactions } });
});
