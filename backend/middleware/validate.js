import { validationResult } from 'express-validator';
import ApiError from '../utils/ApiError.js';

/**
 * Put this after a chain of express-validator rules. It converts validation
 * failures into a single 400 with a field -> message map the frontend forms
 * can render inline.
 */
export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const fields = {};
  for (const err of result.array()) {
    if (!fields[err.path]) fields[err.path] = err.msg;
  }
  next(ApiError.badRequest('Please check the highlighted fields', fields));
}

export default validate;
