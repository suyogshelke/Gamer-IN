import jwt from 'jsonwebtoken';
import env from '../config/env.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      username: user.username,
      role: user.role,
      scope: 'user',
      tv: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
}

export function signOwnerToken(owner) {
  return jwt.sign(
    {
      sub: String(owner._id),
      username: owner.username,
      role: 'owner',
      scope: 'owner',
      tv: owner.tokenVersion ?? 0,
    },
    env.jwtSecret,
    {
      expiresIn: '12h',
      algorithm: 'HS256',
      issuer: 'gamerin-owner',
      audience: 'owner-portal',
    }
  );
}

export function verifyOwnerToken(token) {
  const payload = jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'],
    issuer: 'gamerin-owner',
    audience: 'owner-portal',
  });
  if (payload.scope !== 'owner' || payload.role !== 'owner') {
    throw new Error('Invalid owner token scope');
  }
  return payload;
}

/** Pull a bearer token out of the Authorization header. */
export function extractBearer(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

export default {
  signToken,
  verifyToken,
  signOwnerToken,
  verifyOwnerToken,
  extractBearer,
};
