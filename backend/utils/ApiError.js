/**
 * Error with an HTTP status attached. Throw these from controllers/services and
 * the central error handler turns them into a clean JSON response.
 */
export class ApiError extends Error {
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(msg = 'Bad request', details) {
    return new ApiError(400, msg, details);
  }

  static unauthorized(msg = 'You need to be signed in to do that') {
    return new ApiError(401, msg);
  }

  static forbidden(msg = 'You are not allowed to do that') {
    return new ApiError(403, msg);
  }

  static notFound(msg = 'Not found') {
    return new ApiError(404, msg);
  }

  static conflict(msg = 'Already exists') {
    return new ApiError(409, msg);
  }

  static payloadTooLarge(msg = 'File too large') {
    return new ApiError(413, msg);
  }
}

export default ApiError;
