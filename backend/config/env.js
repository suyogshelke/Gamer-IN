import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load backend/.env regardless of the directory the process was started from.
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const required = ['MONGO_URI', 'JWT_SECRET'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(
    '\n[GameRIN] Missing required environment variables: ' + missing.join(', ') +
    '\n           Copy backend/.env.example to backend/.env and fill it in.\n'
  );
  process.exit(1);
}

if (process.env.JWT_SECRET === 'change_me_to_a_long_random_string') {
  console.warn('[GameRIN] WARNING: JWT_SECRET is still the example value. Change it before deploying.');
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  maxImageMb: Number(process.env.MAX_IMAGE_MB) || 8,
  maxVideoMb: Number(process.env.MAX_VIDEO_MB) || 100,
  rootDir: path.join(__dirname, '..'),

  // --- Email (optional; falls back to console logging) -------------------
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || '',

  // --- File storage -------------------------------------------------------
  // 'local' keeps uploads on disk (fine on a single VPS/Docker). 'cloudinary'
  // mirrors them to Cloudinary so media survives redeploys on ephemeral hosts.
  storageDriver: process.env.STORAGE_DRIVER || 'local',
  cloudinaryUrl: process.env.CLOUDINARY_URL || '',
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),

  // --- Google OAuth 2.0 ---------------------------------------------------
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || '',

  // --- SMS OTP (Twilio optional; falls back to server console in dev) -----
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
};

export default env;
