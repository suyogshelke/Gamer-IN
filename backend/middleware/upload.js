import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs/promises';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { removeUploads } from '../utils/files.js';

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

function storageFor(subfolder) {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, path.join(env.rootDir, 'uploads', subfolder));
    },
    filename: (req, file, cb) => {
      // Never trust the client's filename or extension (prevents .html/.svg uploads).
      const ext = MIME_TO_EXT[file.mimetype] || '.bin';
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  });
}

function imageOnlyFilter(req, file, cb) {
  if (IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
  cb(ApiError.badRequest('Only JPG, PNG, WEBP, GIF or AVIF images are allowed'));
}

function mediaFilter(req, file, cb) {
  if (IMAGE_TYPES.includes(file.mimetype) || VIDEO_TYPES.includes(file.mimetype)) {
    return cb(null, true);
  }
  cb(ApiError.badRequest('Posts accept images (JPG, PNG, WEBP, GIF) or videos (MP4, WEBM, MOV)'));
}

const MB = 1024 * 1024;

export const uploadAvatar = multer({
  storage: storageFor('avatars'),
  fileFilter: imageOnlyFilter,
  limits: { fileSize: env.maxImageMb * MB, files: 1 },
}).single('avatar');

export const uploadBanner = multer({
  storage: storageFor('banners'),
  fileFilter: imageOnlyFilter,
  limits: { fileSize: env.maxImageMb * MB, files: 1 },
}).single('banner');

export const uploadCommunityBanner = uploadBanner;

/**
 * Up to 4 files per post. The size limit has to be the *video* limit because
 * multer can't apply different caps per mimetype - so images are re-checked
 * afterwards by enforceImageSize().
 */
export const uploadPostMedia = multer({
  storage: storageFor('posts'),
  fileFilter: mediaFilter,
  limits: { fileSize: env.maxVideoMb * MB, files: 4 },
}).array('media', 4);

export const uploadChatMedia = multer({
  storage: storageFor('posts'),
  fileFilter: mediaFilter,
  limits: { fileSize: env.maxVideoMb * MB, files: 2 },
}).array('media', 2);

function hasValidMagicBytes(buf, mimetype) {
  if (!buf || buf.length < 12) return false;
  switch (mimetype) {
    case 'image/jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    case 'image/gif':
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'image/avif':
      return buf.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/mp4':
    case 'video/quicktime':
      return buf.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/webm':
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    default:
      return false;
  }
}

/**
 * Verify uploaded files' binary magic headers so HTML/script payloads disguised
 * with a fake Content-Type header are rejected and deleted from disk.
 */
export function validateUploadedMedia(subfolder) {
  return async (req, res, next) => {
    const files = req.files || (req.file ? [req.file] : []);
    if (!files.length) return next();

    try {
      for (const file of files) {
        const handle = await fs.open(file.path, 'r');
        try {
          const header = Buffer.alloc(16);
          const { bytesRead } = await handle.read(header, 0, 16, 0);
          if (!hasValidMagicBytes(header.subarray(0, bytesRead), file.mimetype)) {
            await removeUploads(files.map((f) => fileToUrl(f, subfolder)));
            return next(ApiError.badRequest('Uploaded file content does not match its declared media type'));
          }
        } finally {
          await handle.close();
        }
      }
      return next();
    } catch (err) {
      await removeUploads(files.map((f) => fileToUrl(f, subfolder)));
      return next(err);
    }
  };
}

/**
 * Reject oversized *images* that slipped past multer's video-sized limit, and
 * clean the files off disk so we don't leak them.
 */
export async function enforceImageSize(req, res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  const tooBig = files.filter(
    (f) => f.mimetype.startsWith('image/') && f.size > env.maxImageMb * MB
  );
  if (!tooBig.length) return next();

  await removeUploads(files.map((f) => `/uploads/posts/${f.filename}`));
  next(ApiError.payloadTooLarge(`Images must be ${env.maxImageMb}MB or smaller`));
}

/** Map a multer file onto the public URL we store in MongoDB. */
export function fileToUrl(file, subfolder) {
  return `/uploads/${subfolder}/${file.filename}`;
}

export default {
  uploadAvatar,
  uploadBanner,
  uploadCommunityBanner,
  uploadPostMedia,
  uploadChatMedia,
  validateUploadedMedia,
  enforceImageSize,
  fileToUrl,
};
