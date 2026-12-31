import { Owner } from '../models/index.js';
import { verifyOwnerToken, extractBearer } from '../utils/token.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * Strict authentication guard for the private Owner / Admin portal.
 * Accepts ONLY owner-scoped JWTs signed for the `Owner` collection.
 */
export const protectOwner = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  if (!token) throw ApiError.unauthorized('Owner authentication required');

  let payload;
  try {
    payload = verifyOwnerToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Owner session expired - please sign in again');
    }
    throw ApiError.unauthorized('Invalid owner session');
  }

  const owner = await Owner.findById(payload.sub);
  if (!owner || owner.role !== 'owner') {
    throw ApiError.unauthorized('Owner account not found');
  }

  if ((payload.tv ?? 0) !== (owner.tokenVersion ?? 0)) {
    throw ApiError.unauthorized('Owner session invalidated - please sign in again');
  }

  req.owner = owner;
  req.ownerId = String(owner._id);
  req.userId = String(owner._id);
  next();
});

export default protectOwner;
