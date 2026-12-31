/** Small formatting helpers used across the UI. */

/** 1234 -> "1.2K", 1500000 -> "1.5M" */
export function compactNumber(n = 0) {
  const num = Number(n) || 0;
  if (num < 1000) return String(num);
  if (num < 1_000_000) return `${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}K`.replace('.0', '');
  return `${(num / 1_000_000).toFixed(1)}M`.replace('.0', '');
}

/** "2h", "3d", "just now" - compact relative time for feeds. */
export function timeAgo(date) {
  if (!date) return '';
  const then = new Date(date).getTime();
  const secs = Math.round((Date.now() - then) / 1000);
  if (secs < 45) return 'just now';
  if (secs < 90) return '1m';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.round(days / 7);
  if (days < 30) return `${weeks}w`;
  const months = Math.round(days / 30);
  if (days < 365) return `${months}mo`;
  return `${Math.round(days / 365)}y`;
}

/** "March 2024" - for join dates. */
export function monthYear(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** "24 March 2024" */
export function fullDate(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Initials for avatar fallbacks: "Suyog Kale" -> "SK" */
export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Turn plain text into React nodes with #tags and @mentions linked. */
export function linkifyParts(text = '') {
  const parts = [];
  const regex = /(#[\p{L}0-9_]+|@[a-zA-Z0-9_]+)/gu;
  let last = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push({ type: 'text', value: text.slice(last, match.index) });
    const token = match[0];
    if (token.startsWith('#')) parts.push({ type: 'tag', value: token.slice(1), raw: token });
    else parts.push({ type: 'mention', value: token.slice(1), raw: token });
    last = match.index + token.length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

/**
 * Resolve a media URL. Relative "/uploads/..." paths are prefixed with the API
 * origin when the client is built against a cross-origin API (VITE_API_URL);
 * with a same-origin API or in dev they pass through untouched. External URLs
 * (demo art, CDNs) always pass through.
 */
export function mediaUrl(url) {
  if (!url) return '';
  if (!url.startsWith('/')) return url;
  const base = import.meta.env.VITE_API_URL || '';
  return base ? `${base.replace(/\/$/, '').replace(/\/api$/, '')}${url}` : url;
}

export function pluralize(n, word) {
  return `${compactNumber(n)} ${word}${Number(n) === 1 ? '' : 's'}`;
}
