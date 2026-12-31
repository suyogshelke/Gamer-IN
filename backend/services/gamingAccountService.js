import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';

const FETCH_TIMEOUT_MS = 4000;

export function generateVerifyChallenge() {
  return `GRIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * Parse user input into a canonical Steam handle / ID and allowlisted URL.
 * Strictly permits steamcommunity.com hosts or raw vanity/ID strings (no SSRF).
 */
export function normalizeSteamInput(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;

  if (/^7656119\d{10}$/.test(val)) {
    return {
      handle: val,
      steamId: val,
      profileUrl: `https://steamcommunity.com/profiles/${val}`,
      xmlUrl: `https://steamcommunity.com/profiles/${val}/?xml=1`,
    };
  }

  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'steamcommunity.com' && host !== 'www.steamcommunity.com') return null;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'profiles' && /^7656119\d{10}$/.test(parts[1] || '')) {
        return {
          handle: parts[1],
          steamId: parts[1],
          profileUrl: `https://steamcommunity.com/profiles/${parts[1]}`,
          xmlUrl: `https://steamcommunity.com/profiles/${parts[1]}/?xml=1`,
        };
      }
      if (parts[0] === 'id' && /^[a-zA-Z0-9_-]{2,40}$/.test(parts[1] || '')) {
        return {
          handle: parts[1],
          steamId: '',
          profileUrl: `https://steamcommunity.com/id/${parts[1]}`,
          xmlUrl: `https://steamcommunity.com/id/${parts[1]}/?xml=1`,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  if (/^[a-zA-Z0-9_-]{2,40}$/.test(val)) {
    return {
      handle: val,
      steamId: '',
      profileUrl: `https://steamcommunity.com/id/${val}`,
      xmlUrl: `https://steamcommunity.com/id/${val}/?xml=1`,
    };
  }
  return null;
}

/** Parse and normalize Discord handle (`username`, `@username`, or legacy `name#1234`). */
export function normalizeDiscordInput(raw) {
  const val = String(raw || '').trim().replace(/^@+/, '');
  if (!val) return null;
  if (/^[a-zA-Z0-9_.]{2,32}(#\d{4})?$/.test(val)) {
    return { handle: val.toLowerCase() };
  }
  return null;
}

/** Parse and normalize Twitch login handle from handle or twitch.tv URL (no SSRF). */
export function normalizeTwitchInput(raw) {
  let val = String(raw || '').trim().replace(/^@+/, '');
  if (!val) return null;

  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      const host = parsed.hostname.toLowerCase();
      if (host !== 'twitch.tv' && host !== 'www.twitch.tv') return null;
      const login = parsed.pathname.split('/').filter(Boolean)[0] || '';
      val = login;
    } catch {
      return null;
    }
  }

  if (!/^[a-zA-Z0-9_]{3,25}$/.test(val)) return null;
  const login = val.toLowerCase();
  return {
    handle: login,
    profileUrl: `https://www.twitch.tv/${login}`,
  };
}

function extractXmlTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}>([^<]*)<\\/${tag}>`, 'i'));
  return String((m && (m[1] ?? m[2])) || '').trim();
}

/**
 * Fetch public Steam Community XML profile strictly from allowlisted
 * steamcommunity.com URL (best-effort, fails safely offline).
 */
export async function fetchPublicSteamProfile(xmlUrl) {
  if (!xmlUrl || !xmlUrl.startsWith('https://steamcommunity.com/')) return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(xmlUrl, {
      redirect: 'error',
      signal: ac.signal,
      headers: { 'User-Agent': 'GameRIN/1.0' },
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const steamId = extractXmlTag(xml, 'steamID64');
    if (!steamId) return null;
    const displayHandle = extractXmlTag(xml, 'steamID');
    const summary = extractXmlTag(xml, 'summary');

    const topGames = [];
    const gameRx = /<gameName>(?:<!\[CDATA\[(.*?)\]\]>|([^<]*))<\/gameName>/gi;
    let gm;
    while ((gm = gameRx.exec(xml)) !== null && topGames.length < 4) {
      const name = String(gm[1] || gm[2] || '').trim();
      if (name && !topGames.includes(name)) topGames.push(name);
    }

    return {
      steamId,
      displayHandle,
      summary,
      topGames,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Best-effort public check of a Twitch channel page / live broadcast metadata.
 * Uses strict allowlisted twitch.tv URL (no SSRF) and times out cleanly offline.
 */
export async function fetchPublicTwitchStatus(login) {
  if (!login || !/^[a-z0-9_]{3,25}$/.test(login)) return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://www.twitch.tv/${login}`, {
      redirect: 'follow',
      signal: ac.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 GameRIN/1.0' },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const isLive = /"isLiveBroadcast"\s*:\s*true/i.test(html);
    const titleMatch = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i);
    return {
      exists: res.status === 200 && !/Sorry\. Unless you.ve got a time machine/i.test(html),
      isLive,
      streamTitle: titleMatch ? titleMatch[1].slice(0, 140) : '',
      rawText: html.slice(0, 50000),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function buildSteamOpenIdUrl({ userId, returnOrigin, callbackUrl }) {
  const state = jwt.sign(
    { purpose: 'steam_link', sub: String(userId), origin: returnOrigin },
    env.jwtSecret,
    { expiresIn: '10m' }
  );
  const realm = new URL(callbackUrl).origin;
  const returnTo = `${callbackUrl}?state=${encodeURIComponent(state)}`;
  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo,
    'openid.realm': realm,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
  });
  return `https://steamcommunity.com/openid/login?${params.toString()}`;
}

export async function verifySteamOpenIdCallback(query = {}) {
  const { state, ...rest } = query;
  if (!state) throw new Error('Missing Steam link state');
  const payload = jwt.verify(String(state), env.jwtSecret);
  if (payload?.purpose !== 'steam_link' || !payload?.sub) {
    throw new Error('Invalid Steam link state');
  }

  const verifyBody = new URLSearchParams();
  for (const [k, v] of Object.entries(rest)) {
    if (k.startsWith('openid.')) verifyBody.append(k, String(v));
  }
  verifyBody.set('openid.mode', 'check_authentication');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch('https://steamcommunity.com/openid/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verifyBody.toString(),
      signal: ac.signal,
    });
    const text = await resp.text();
    if (!/is_valid\s*:\s*true/i.test(text)) {
      throw new Error('Steam OpenID signature check failed');
    }
    const claimed = String(query['openid.claimed_id'] || '');
    const m = claimed.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/);
    if (!m) throw new Error('Could not extract SteamID64');
    return { userId: payload.sub, origin: payload.origin, steamId: m[1] };
  } finally {
    clearTimeout(timer);
  }
}

export default {
  generateVerifyChallenge,
  normalizeSteamInput,
  normalizeDiscordInput,
  normalizeTwitchInput,
  fetchPublicSteamProfile,
  fetchPublicTwitchStatus,
  buildSteamOpenIdUrl,
  verifySteamOpenIdCallback,
};
