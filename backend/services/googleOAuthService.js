import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';

export function isGoogleOAuthConfigured() {
  return Boolean(env.googleClientId && env.googleClientSecret);
}

/** Validate client return origins against configured origins / same host to block open redirects. */
export function resolveAllowedReturnOrigin(candidateOrigin, req) {
  const fallback = env.clientOrigins[0] || `http://localhost:${env.port}`;
  if (!candidateOrigin) return fallback;
  try {
    const parsed = new URL(candidateOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return fallback;
    if (env.clientOrigins.includes(parsed.origin)) return parsed.origin;
    if (req && parsed.host === String(req.headers.host || '')) return parsed.origin;
  } catch {
    return fallback;
  }
  return fallback;
}

export function resolveCallbackUrl(req) {
  if (env.googleCallbackUrl) return env.googleCallbackUrl;
  const host = req?.headers?.host || `localhost:${env.port}`;
  const proto = req?.headers['x-forwarded-proto'] || req?.protocol || 'http';
  return `${proto}://${host}/api/auth/google/callback`;
}

function getOAuthClient(callbackUrl) {
  if (!isGoogleOAuthConfigured()) {
    throw new ApiError(
      503,
      'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env.'
    );
  }
  return new OAuth2Client(env.googleClientId, env.googleClientSecret, callbackUrl);
}

export function createOAuthStateToken(returnOrigin, callbackUrl) {
  return jwt.sign(
    {
      nonce: crypto.randomBytes(16).toString('hex'),
      returnOrigin,
      callbackUrl,
      scope: 'google-oauth-state',
    },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: '10m' }
  );
}

export function verifyOAuthStateToken(state) {
  try {
    const payload = jwt.verify(String(state || ''), env.jwtSecret, { algorithms: ['HS256'] });
    if (payload.scope !== 'google-oauth-state') throw new Error('Invalid scope');
    return payload;
  } catch {
    throw ApiError.badRequest('Google sign-in session expired or invalid — please try again');
  }
}

export function generateGoogleAuthUrl({ returnOrigin, callbackUrl }) {
  const client = getOAuthClient(callbackUrl);
  const state = createOAuthStateToken(returnOrigin, callbackUrl);
  return client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state,
  });
}

function extractGoogleProfile(payload) {
  if (!payload || !payload.sub || !payload.email) {
    throw ApiError.unauthorized('Google account did not return a valid email profile');
  }
  if (!payload.email_verified) {
    throw ApiError.unauthorized('Your Google email address must be verified before signing in');
  }
  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    displayName: String(payload.name || payload.given_name || '').trim().slice(0, 40),
    avatarHint: payload.picture || '',
  };
}

export async function exchangeGoogleAuthCode(code, callbackUrl) {
  const client = getOAuthClient(callbackUrl);
  const { tokens } = await client.getToken(code);
  if (!tokens?.id_token) {
    throw ApiError.unauthorized('Google sign-in did not issue an identity token');
  }
  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.googleClientId,
  });
  return extractGoogleProfile(ticket.getPayload());
}

export async function verifyGoogleIdToken(idToken) {
  if (!env.googleClientId) {
    throw new ApiError(503, 'Google Sign-In is not configured yet (missing GOOGLE_CLIENT_ID).');
  }
  const client = new OAuth2Client(env.googleClientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: env.googleClientId,
  });
  return extractGoogleProfile(ticket.getPayload());
}

export default {
  isGoogleOAuthConfigured,
  resolveAllowedReturnOrigin,
  resolveCallbackUrl,
  verifyOAuthStateToken,
  generateGoogleAuthUrl,
  exchangeGoogleAuthCode,
  verifyGoogleIdToken,
};

