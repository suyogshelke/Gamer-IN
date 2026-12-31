import { User } from '../models/index.js';
import { escapeRegex } from '../utils/text.js';
import { levelProgress } from '../utils/level.js';

/**
 * High-scale user prefix search engine designed for multi-million user collections:
 *
 *  1. Indexed B-tree IXSCAN (no collection scans, no unanchored /term/i regex,
 *     and no unbounded blocking in-memory sorts on broad 1-2 char prefixes):
 *       - O(log N) exact match on unique `username_1` index
 *       - O(log N) exact token/name match on compound `searchKeys` B-tree
 *       - O(log N + K) bounded left-anchored prefix range scan (`/^prefix/`, case-sensitive
 *         against lowercased `searchKeys`) capped by limit + maxTimeMS
 *  2. Viewer-agnostic hot-prefix LRU cache (500 entries, 15s TTL) with single-flight
 *     request coalescing so concurrent keystrokes share one database query.
 *  3. Per-request safety filtering in memory (excludes self & bilateral blocks) so
 *     privacy boundaries are never shared across cached viewers.
 */

const CACHE_MAX_ENTRIES = 500;
const CACHE_TTL_MS = 15 * 1000;
const DEFAULT_POOL_LIMIT = 45;
const MAX_CANDIDATE_SCAN = 80;
const QUERY_TIMEOUT_MS = 1500;

const USER_SEARCH_FIELDS =
  'username displayName displayNameLower avatar gamerId isCreator reputation counts bio platforms gamingAccounts gamingRanks';

// Insertion-ordered Map acting as an O(1) LRU cache.
const prefixCache = new Map();
// Single-flight map so concurrent identical misses share a single MongoDB round trip.
const inFlightQueries = new Map();

/** Normalise incoming search text; strips leading @ and caps length. */
export function normalizeUserSearchQuery(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const trimmed = String(raw).trim().slice(0, 60);
  if (!trimmed) return '';
  const withoutAt = trimmed.replace(/^@+/, '').trim();
  return withoutAt.slice(0, 40).toLowerCase();
}

function getCachedPool(key) {
  const entry = prefixCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    prefixCache.delete(key);
    return null;
  }
  // Touch entry to preserve recency in LRU order.
  prefixCache.delete(key);
  prefixCache.set(key, entry);
  return entry.items;
}

function setCachedPool(key, items) {
  if (prefixCache.has(key)) {
    prefixCache.delete(key);
  } else if (prefixCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = prefixCache.keys().next().value;
    if (oldestKey !== undefined) prefixCache.delete(oldestKey);
  }
  prefixCache.set(key, { items, expiresAt: Date.now() + CACHE_TTL_MS });
}

/** Clear cached prefix pools after user identity mutations (register, rename, suspend). */
export function invalidateUserSearchCache() {
  prefixCache.clear();
}

function scoreCandidate(doc, qLower) {
  const uname = String(doc.username || '').toLowerCase();
  const dname = String(doc.displayNameLower || doc.displayName || '').toLowerCase();
  const gamerIdLower = String(doc.gamerId || '').toLowerCase();

  if (uname === qLower) return 10000;
  if (dname === qLower) return 7500;
  if (uname.startsWith(qLower)) return 5500;
  if (dname.startsWith(qLower)) return 4000;

  const tokens = new Set([
    ...uname.split(/[._-]+/).filter(Boolean),
    ...dname.split(/[\s._-]+/).filter(Boolean),
  ]);
  if (tokens.has(qLower)) return 3000;
  for (const t of tokens) {
    if (t.startsWith(qLower)) return 2000;
  }
  if (gamerIdLower && gamerIdLower.startsWith(qLower)) return 1200;
  return 500;
}

function buildSearchSpec(qLower, rawUpperPrefix, poolLimit) {
  const baseFilter = { isSuspended: false, onboardingCompleted: true };
  const prefixRx = new RegExp(`^${escapeRegex(qLower)}`);
  const scanLimit = Math.min(MAX_CANDIDATE_SCAN, Math.max(poolLimit + 15, 45));

  const queries = [
    // Exact handle fast path (O(log N) via unique username_1 index).
    User.findOne({ username: qLower, ...baseFilter })
      .select(USER_SEARCH_FIELDS)
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean(),
    // Exact word/name equality on compound B-tree index (prevents popular exact hits
    // from being pushed out when broad prefixes match thousands of prefix rows).
    User.find({ searchKeys: qLower, ...baseFilter })
      .select(USER_SEARCH_FIELDS)
      .limit(Math.min(poolLimit, 25))
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean(),
    // Bounded left-anchored prefix IXSCAN on compound searchKeys index.
    User.find({ searchKeys: prefixRx, ...baseFilter })
      .select(USER_SEARCH_FIELDS)
      .limit(scanLimit)
      .maxTimeMS(QUERY_TIMEOUT_MS)
      .lean(),
  ];

  // Support searching by GameRIN ID (e.g. SUYOGPLAYS#1175) via gamerId_1 index.
  if (rawUpperPrefix.includes('#')) {
    const idRx = new RegExp(`^${escapeRegex(rawUpperPrefix)}`);
    queries.push(
      User.find({ gamerId: idRx, ...baseFilter })
        .select(USER_SEARCH_FIELDS)
        .limit(10)
        .maxTimeMS(QUERY_TIMEOUT_MS)
        .lean()
    );
  }

  return queries;
}

async function fetchCandidatePool(qLower, rawUpperPrefix, poolLimit) {
  const results = await Promise.all(buildSearchSpec(qLower, rawUpperPrefix, poolLimit));
  const merged = new Map();

  for (const res of results) {
    if (!res) continue;
    const rows = Array.isArray(res) ? res : [res];
    for (const doc of rows) {
      if (!doc?._id) continue;
      const id = String(doc._id);
      if (!merged.has(id)) {
        merged.set(id, {
          ...doc,
          displayName: doc.displayName || doc.username,
          level: levelProgress(doc.reputation || 0).level,
        });
      }
    }
  }

  const ranked = [...merged.values()];
  ranked.sort((a, b) => {
    const scoreDiff = scoreCandidate(b, qLower) - scoreCandidate(a, qLower);
    if (scoreDiff !== 0) return scoreDiff;
    const repDiff = (b.reputation || 0) - (a.reputation || 0);
    if (repDiff !== 0) return repDiff;
    return String(a.username || '').length - String(b.username || '').length;
  });

  return ranked.slice(0, poolLimit);
}

/**
 * Search active platform users by username, displayName, or gamerId prefix.
 * Safe for per-keystroke calls across millions of user records.
 */
export async function searchPlatformUsers({
  query,
  viewerId = null,
  blockedIds = new Set(),
  limit = 12,
  excludeSelf = true,
  cardOnly = true,
} = {}) {
  const startedAt = Date.now();
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 12));
  const qLower = normalizeUserSearchQuery(query);
  if (!qLower) {
    return { items: [], cacheHit: false, tookMs: 0 };
  }

  const rawUpperPrefix = String(query || '').trim().slice(0, 40).toUpperCase();
  const hasBlockFilter = blockedIds && blockedIds.size > 0;
  // Expand pool when caller needs self/blocked exclusions so enough results survive slicing.
  const poolLimit = Math.min(
    60,
    Math.max(DEFAULT_POOL_LIMIT, safeLimit + (hasBlockFilter ? Math.min(15, blockedIds.size) : 5))
  );
  const cacheKey = `${qLower}:${poolLimit}`;

  let pool = getCachedPool(cacheKey);
  let cacheHit = Boolean(pool);

  if (!pool) {
    let pending = inFlightQueries.get(cacheKey);
    if (!pending) {
      pending = fetchCandidatePool(qLower, rawUpperPrefix, poolLimit)
        .then((docs) => {
          setCachedPool(cacheKey, docs);
          return docs;
        })
        .finally(() => {
          inFlightQueries.delete(cacheKey);
        });
      inFlightQueries.set(cacheKey, pending);
    }
    pool = await pending;
  }

  const me = viewerId ? String(viewerId) : null;
  const filtered = [];
  for (const user of pool) {
    const uid = String(user._id);
    if (excludeSelf && me && uid === me) continue;
    if (blockedIds && blockedIds.has(uid)) continue;

    if (cardOnly) {
      filtered.push({
        _id: user._id,
        username: user.username,
        displayName: user.displayName,
        avatar: user.avatar || '',
        gamerId: user.gamerId || '',
        isCreator: Boolean(user.isCreator),
        reputation: user.reputation || 0,
        level: user.level,
      });
    } else {
      const { displayNameLower, ...rest } = user;
      filtered.push(rest);
    }

    if (filtered.length >= safeLimit) break;
  }

  return {
    items: filtered,
    cacheHit,
    tookMs: Date.now() - startedAt,
  };
}

export function getSearchCacheStats() {
  return { size: prefixCache.size, max: CACHE_MAX_ENTRIES, ttlMs: CACHE_TTL_MS };
}

export default {
  searchPlatformUsers,
  normalizeUserSearchQuery,
  invalidateUserSearchCache,
  getSearchCacheStats,
};
