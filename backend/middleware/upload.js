import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { removeUploads } from '../utils/files.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

function storageFor(subfolder) {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, path.join(env.rootDir, 'uploads', subfolder));
    },
    filename: (req, file, cb) => {
      // Never trust the client's filename - generate our own.
      const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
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

export default { uploadAvatar, uploadBanner, uploadPostMedia, enforceImageSize, fileToUrl };
