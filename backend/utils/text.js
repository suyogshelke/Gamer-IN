/** Extract #hashtags from post text, lowercased and de-duplicated. */
export function extractTags(text = '') {
  const found = String(text).match(/#[\p{L}\p{N}_]{2,30}/gu) || [];
  return [...new Set(found.map((t) => t.slice(1).toLowerCase()))].slice(0, 10);
}

/** Extract @mentions from post/comment text. */
export function extractMentions(text = '') {
  const found = String(text).match(/@[a-zA-Z0-9_]{3,20}/g) || [];
  return [...new Set(found.map((m) => m.slice(1).toLowerCase()))].slice(0, 10);
}

/** Escape user input before using it inside a RegExp (search endpoints). */
export function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Validate external URLs or handles (links, covers). Rejects dangerous
 * schemes like javascript:, data:, or vbscript:. When `requireHttp` is true,
 * only explicit http(s) URLs (or empty string) are accepted.
 */
export function sanitizeExternalUrl(raw, { requireHttp = false, maxLen = 300 } = {}) {
  const val = String(raw || '').trim().slice(0, maxLen);
  if (!val) return '';

  // Reject control characters or scheme-injection attempts
  const normalized = val.replace(/[\u0000-\u0020]+/g, '');
  if (/^(javascript|data|vbscript|file):/i.test(normalized)) {
    return null;
  }

  if (requireHttp) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  // Profile links may be either a full http(s) URL or a plain username/handle
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  return val;
}

export default { extractTags, extractMentions, escapeRegex, sanitizeExternalUrl };
