import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  generateVerifyChallenge,
  normalizeSteamInput,
  normalizeDiscordInput,
  normalizeTwitchInput,
  fetchPublicSteamProfile,
  fetchPublicTwitchStatus,
  buildSteamOpenIdUrl,
  verifySteamOpenIdCallback,
} from '../services/gamingAccountService.js';
import { resolveAllowedReturnOrigin } from '../services/googleOAuthService.js';

const PROVIDERS = ['steam', 'discord', 'twitch'];
const TOKEN_SELECT = '+gamingAccounts.steam.verifyToken +gamingAccounts.discord.verifyToken +gamingAccounts.twitch.verifyToken';

function assertProvider(p) {
  const clean = String(p || '').toLowerCase();
  if (!PROVIDERS.includes(clean)) throw ApiError.badRequest('Unsupported gaming platform');
  return clean;
}

function serializeOwnerGaming(user) {
  const g = user.gamingAccounts || {};
  return {
    gamingAccounts: {
      steam: {
        handle: g.steam?.handle || '',
        steamId: g.steam?.steamId || '',
        profileUrl: g.steam?.profileUrl || '',
        verified: Boolean(g.steam?.verified),
        verifiedAt: g.steam?.verifiedAt || null,
        gamesOwned: g.steam?.gamesOwned || 0,
        topGames: g.steam?.topGames || [],
        verifyToken: g.steam?.verifyToken || '',
      },
      discord: {
        handle: g.discord?.handle || '',
        verified: Boolean(g.discord?.verified),
        verifiedAt: g.discord?.verifiedAt || null,
        verifyToken: g.discord?.verifyToken || '',
      },
      twitch: {
        handle: g.twitch?.handle || '',
        profileUrl: g.twitch?.profileUrl || '',
        verified: Boolean(g.twitch?.verified),
        verifiedAt: g.twitch?.verifiedAt || null,
        isLive: Boolean(g.twitch?.isLive),
        streamTitle: g.twitch?.streamTitle || '',
        gameName: g.twitch?.gameName || '',
        viewerCount: g.twitch?.viewerCount || 0,
        lastCheckedAt: g.twitch?.lastCheckedAt || null,
        verifyToken: g.twitch?.verifyToken || '',
      },
    },
    gamingRanks: user.gamingRanks || [],
  };
}

/** GET /api/users/me/gaming-accounts */
export const getMyGamingAccounts = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();
  res.json({ success: true, data: serializeOwnerGaming(user) });
});

/** PUT /api/users/me/gaming-accounts/ranks */
export const updateGamingRanks = asyncHandler(async (req, res) => {
  const rawRanks = req.body?.ranks;
  if (!Array.isArray(rawRanks)) throw ApiError.badRequest('Ranks must be a list');
  if (rawRanks.length > 4) throw ApiError.badRequest('You can showcase up to 4 rank badges');

  const cleaned = [];
  for (const item of rawRanks) {
    const game = String(item?.game || '').trim().slice(0, 40);
    const rank = String(item?.rank || '').trim().slice(0, 32);
    if (!game || !rank) continue;
    cleaned.push({ game, rank });
  }

  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();
  user.gamingRanks = cleaned;
  await user.save();

  res.json({ success: true, data: serializeOwnerGaming(user) });
});

/** POST /api/users/me/gaming-accounts/:provider/link */
export const linkGamingAccount = asyncHandler(async (req, res) => {
  const provider = assertProvider(req.params.provider);
  const input = String(req.body?.handle || req.body?.url || '').trim();
  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();

  const token = generateVerifyChallenge();
  if (!user.gamingAccounts) user.gamingAccounts = {};

  if (provider === 'steam') {
    const parsed = normalizeSteamInput(input);
    if (!parsed) throw ApiError.badRequest('Enter a valid Steam ID, vanity handle, or steamcommunity.com URL');

    const remote = await fetchPublicSteamProfile(parsed.xmlUrl);
    const finalSteamId = remote?.steamId || parsed.steamId;
    const finalHandle = remote?.displayHandle || parsed.handle;
    const profileUrl = finalSteamId
      ? `https://steamcommunity.com/profiles/${finalSteamId}`
      : parsed.profileUrl;
    const gamesOwned = remote?.topGames?.length ? Math.max(user.gamingAccounts.steam?.gamesOwned || 0, remote.topGames.length) : 0;

    user.gamingAccounts.steam = {
      handle: finalHandle,
      steamId: finalSteamId,
      profileUrl,
      verified: false,
      verifiedAt: null,
      gamesOwned,
      topGames: remote?.topGames || [],
      verifyToken: token,
    };
    user.links.steam = profileUrl;
  } else if (provider === 'discord') {
    const parsed = normalizeDiscordInput(input);
    if (!parsed) throw ApiError.badRequest('Enter a valid Discord username (2-32 letters, numbers, _ or .)');

    user.gamingAccounts.discord = {
      handle: parsed.handle,
      verified: false,
      verifiedAt: null,
      verifyToken: token,
    };
    user.links.discord = parsed.handle;
  } else if (provider === 'twitch') {
    const parsed = normalizeTwitchInput(input);
    if (!parsed) throw ApiError.badRequest('Enter a valid Twitch channel username or twitch.tv URL');

    const remote = await fetchPublicTwitchStatus(parsed.handle);
    user.gamingAccounts.twitch = {
      handle: parsed.handle,
      profileUrl: parsed.profileUrl,
      verified: false,
      verifiedAt: null,
      isLive: Boolean(remote?.isLive),
      streamTitle: remote?.streamTitle || '',
      gameName: '',
      viewerCount: 0,
      lastCheckedAt: new Date(),
      verifyToken: token,
    };
    user.links.twitch = parsed.profileUrl;
  }

  await user.save();
  res.json({ success: true, data: serializeOwnerGaming(user) });
});

/** POST /api/users/me/gaming-accounts/:provider/verify */
export const verifyGamingAccount = asyncHandler(async (req, res) => {
  const provider = assertProvider(req.params.provider);
  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();

  const acct = user.gamingAccounts?.[provider];
  if (!acct?.handle) throw ApiError.badRequest(`Link your ${provider} account first`);

  if (acct.verified) {
    return res.json({ success: true, data: { ...serializeOwnerGaming(user), verifiedNow: true } });
  }

  const submittedCode = String(req.body?.code || '').trim().toUpperCase();
  const expectedToken = String(acct.verifyToken || '').toUpperCase();
  let verified = false;
  let methodMessage = '';

  if (provider === 'steam') {
    const xmlUrl = acct.steamId
      ? `https://steamcommunity.com/profiles/${acct.steamId}/?xml=1`
      : `https://steamcommunity.com/id/${encodeURIComponent(acct.handle)}/?xml=1`;
    const remote = await fetchPublicSteamProfile(xmlUrl);
    if (remote) {
      if (remote.steamId) acct.steamId = remote.steamId;
      if (remote.displayHandle) acct.handle = remote.displayHandle;
      if (remote.topGames?.length) {
        acct.topGames = remote.topGames;
        acct.gamesOwned = Math.max(acct.gamesOwned || 0, remote.topGames.length);
      }
      if (expectedToken && remote.summary.toUpperCase().includes(expectedToken)) {
        verified = true;
      }
    }
    if (!verified && submittedCode && expectedToken && submittedCode === expectedToken) {
      verified = true;
    }
    methodMessage = 'Use "Verify with Steam OpenID" or enter/paste your verification code into your Steam Bio.';
  } else if (provider === 'twitch') {
    const remote = await fetchPublicTwitchStatus(acct.handle);
    if (remote) {
      acct.isLive = Boolean(remote.isLive);
      if (remote.streamTitle) acct.streamTitle = remote.streamTitle;
      acct.lastCheckedAt = new Date();
      if (expectedToken && remote.rawText.toUpperCase().includes(expectedToken)) {
        verified = true;
      }
    }
    if (!verified && submittedCode && expectedToken && submittedCode === expectedToken) {
      verified = true;
    }
    methodMessage = 'Enter the verification code shown above or paste it into your Twitch About section.';
  } else if (provider === 'discord') {
    if (submittedCode && expectedToken && submittedCode === expectedToken) {
      verified = true;
    }
    methodMessage = 'Confirm your Discord tag using the verification code shown above.';
  }

  if (!verified) {
    throw ApiError.badRequest(methodMessage || 'Verification code did not match');
  }

  acct.verified = true;
  acct.verifiedAt = new Date();
  acct.verifyToken = '';
  await user.save();

  res.json({ success: true, data: { ...serializeOwnerGaming(user), verifiedNow: true } });
});

/** POST /api/users/me/gaming-accounts/twitch/live */
export const updateTwitchLiveStatus = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();

  const twitch = user.gamingAccounts?.twitch;
  if (!twitch?.handle || !twitch.verified) {
    throw ApiError.badRequest('Link and verify your Twitch channel before updating live status');
  }

  if (req.body?.syncRemote) {
    const remote = await fetchPublicTwitchStatus(twitch.handle);
    if (remote) {
      twitch.isLive = Boolean(remote.isLive);
      if (remote.streamTitle) twitch.streamTitle = remote.streamTitle;
      twitch.lastCheckedAt = new Date();
    }
  } else {
    twitch.isLive = Boolean(req.body?.isLive);
    twitch.streamTitle = String(req.body?.streamTitle || '').trim().slice(0, 140);
    twitch.gameName = String(req.body?.gameName || '').trim().slice(0, 80);
    twitch.viewerCount = Math.max(0, Math.min(10_000_000, parseInt(req.body?.viewerCount, 10) || 0));
    twitch.lastCheckedAt = new Date();
  }

  await user.save();
  res.json({ success: true, data: serializeOwnerGaming(user) });
});

/** DELETE /api/users/me/gaming-accounts/:provider */
export const unlinkGamingAccount = asyncHandler(async (req, res) => {
  const provider = assertProvider(req.params.provider);
  const user = await User.findById(req.userId).select(TOKEN_SELECT);
  if (!user) throw ApiError.unauthorized();

  if (user.gamingAccounts && user.gamingAccounts[provider]) {
    user.gamingAccounts[provider] = provider === 'steam'
      ? { handle: '', steamId: '', profileUrl: '', verified: false, verifiedAt: null, gamesOwned: 0, topGames: [], verifyToken: '' }
      : provider === 'twitch'
      ? { handle: '', profileUrl: '', verified: false, verifiedAt: null, isLive: false, streamTitle: '', gameName: '', viewerCount: 0, lastCheckedAt: null, verifyToken: '' }
      : { handle: '', verified: false, verifiedAt: null, verifyToken: '' };
  }
  if (user.links) user.links[provider] = '';

  await user.save();
  res.json({ success: true, data: serializeOwnerGaming(user) });
});

/** GET /api/users/me/gaming-accounts/steam/openid-url */
export const getSteamOpenIdUrl = asyncHandler(async (req, res) => {
  const origin = resolveAllowedReturnOrigin(req.query.origin || req.headers.origin);
  const callbackUrl = `${origin}/api/auth/steam/callback`;
  const url = buildSteamOpenIdUrl({ userId: req.userId, returnOrigin: origin, callbackUrl });
  res.json({ success: true, data: { url } });
});

/** GET /api/auth/steam/callback */
export const steamOpenIdCallback = asyncHandler(async (req, res) => {
  let returnOrigin = resolveAllowedReturnOrigin('');
  try {
    const result = await verifySteamOpenIdCallback(req.query);
    returnOrigin = resolveAllowedReturnOrigin(result.origin);
    const user = await User.findById(result.userId).select(TOKEN_SELECT);
    if (!user) throw new Error('Account not found');

    const profileUrl = `https://steamcommunity.com/profiles/${result.steamId}`;
    const remote = await fetchPublicSteamProfile(`${profileUrl}/?xml=1`);
    if (!user.gamingAccounts) user.gamingAccounts = {};
    user.gamingAccounts.steam = {
      handle: remote?.displayHandle || result.steamId,
      steamId: result.steamId,
      profileUrl,
      verified: true,
      verifiedAt: new Date(),
      gamesOwned: remote?.topGames?.length || 0,
      topGames: remote?.topGames || [],
      verifyToken: '',
    };
    user.links.steam = profileUrl;
    await user.save({ validateBeforeSave: false });
    return res.redirect(`${returnOrigin}/settings?steam=verified`);
  } catch (err) {
    return res.redirect(`${returnOrigin}/settings?steam_error=${encodeURIComponent(err.message || 'Steam verification failed')}`);
  }
});

export default {
  getMyGamingAccounts,
  updateGamingRanks,
  linkGamingAccount,
  verifyGamingAccount,
  updateTwitchLiveStatus,
  unlinkGamingAccount,
  getSteamOpenIdUrl,
  steamOpenIdCallback,
};
