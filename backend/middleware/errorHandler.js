import multer from 'multer';
import mongoose from 'mongoose';
import env from '../config/env.js';

/**
 * One place that turns every kind of failure into the same JSON shape:
 *   { success: false, message, fields?, stack? }
 * The frontend's axios interceptor relies on `message` always being present.
 */
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let fields = err.details;

  // --- Mongoose validation ------------------------------------------------
  if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = 'Please check the highlighted fields';
    fields = Object.fromEntries(
      Object.entries(err.errors).map(([key, e]) => [key, e.message])
    );
  }

  // --- Bad ObjectId in a URL ---------------------------------------------
  else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // --- Unique index violation --------------------------------------------
  else if (err.code === 11000) {
    statusCode = 409;
    const key = Object.keys(err.keyValue || {})[0] || 'field';
    const friendly = {
      username: 'That username is already taken',
      email: 'An account with that email already exists',
      gamerId: 'That Gamer ID is already taken',
      slug: 'That name is already in use',
    };
    message = friendly[key] || `That ${key} is already in use`;
    fields = { [key]: message };
  }

  // --- Upload problems ----------------------------------------------------
  else if (err instanceof multer.MulterError) {
    statusCode = 400;
    const map = {
      LIMIT_FILE_SIZE: `File too large (max ${env.maxVideoMb}MB for video, ${env.maxImageMb}MB for images)`,
      LIMIT_FILE_COUNT: 'Too many files - 4 per post maximum',
      LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
    };
    message = map[err.code] || `Upload failed: ${err.message}`;
  }

  // --- JWT ----------------------------------------------------------------
  else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session expired - please sign in again';
  }

  // Unexpected 500s are worth a real log line; handled 4xx are not.
  if (statusCode >= 500) {
    console.error('[GameRIN] Unhandled error:', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(fields ? { fields } : {}),
    ...(env.isProd ? {} : { stack: err.stack }),
  });
}

export default errorHandler;
