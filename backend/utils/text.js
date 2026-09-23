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

export default { extractTags, extractMentions, escapeRegex };
