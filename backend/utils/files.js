import fs from 'fs/promises';
import path from 'path';
import env from '../config/env.js';

/**
 * Turn a stored media URL ("/uploads/posts/abc.jpg") back into a disk path.
 * Returns null for anything that isn't one of our own upload URLs, so a
 * malicious value can never point outside the uploads directory.
 */
export function resolveUploadPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return null;
  if (url.startsWith('/uploads/samples/')) return null;
  const relative = url.replace(/^\/uploads\//, '');
  if (relative.includes('..')) return null;
  const abs = path.join(env.rootDir, 'uploads', relative);
  const uploadsRoot = path.join(env.rootDir, 'uploads');
  if (!abs.startsWith(uploadsRoot)) return null;
  return abs;
}

/** Best-effort delete. A missing file is not an error worth failing a request over. */
export async function removeUpload(url) {
  const abs = resolveUploadPath(url);
  if (!abs) return false;
  try {
    await fs.unlink(abs);
    return true;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('[GameRIN] Could not delete upload', url, err.message);
    }
    return false;
  }
}

export async function removeUploads(urls = []) {
  await Promise.all(urls.filter(Boolean).map((u) => removeUpload(u)));
}

export default { resolveUploadPath, removeUpload, removeUploads };
