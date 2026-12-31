import fs from 'fs';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import path from 'path';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';

import env from './config/env.js';
import connectDB from './config/db.js';
import routes from './routes/index.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';
import sanitizeRequest from './middleware/sanitize.js';
import ApiError from './utils/ApiError.js';
import { initSocketServer } from './services/socketService.js';
import { expireStaleSquads } from './controllers/squadController.js';
import { resolveRouteMeta, injectMetaIntoHtml, buildMetaTagsHtml } from './services/metaService.js';

const app = express();

// Only trust X-Forwarded-For behind a real reverse proxy (prevents IP spoofing
// against rate limiters when running directly).
if (env.isProd || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// --- Security & platform middleware ---------------------------------------
app.use(
  helmet({
    // Uploaded images/videos are served from this origin and displayed on the
    // Vite dev origin, so the default same-origin resource policy has to go.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'https:', 'data:', 'blob:'],
        mediaSrc: ["'self'", 'https:', 'data:', 'blob:'],
        connectSrc: ["'self'", 'https:', 'ws:', 'wss:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use((req, res, next) => {
  cors({
    origin(origin, callback) {
      // Allow same-origin/non-browser requests (curl, Postman, health checks).
      if (!origin) return callback(null, true);
      if (env.clientOrigins.includes(origin)) return callback(null, true);
      // When this server serves the SPA itself, same-host Origin headers are allowed.
      try {
        const parsed = new URL(origin);
        if (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.host === String(req.headers.host || '')
        ) {
          return callback(null, true);
        }
      } catch {
        // Malformed Origin header falls through to rejection below.
      }
      callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })(req, res, next);
});

app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(sanitizeRequest);
if (!env.isProd) app.use(morgan('dev'));

// --- Gentle global rate limit -----------------------------------------------
// Individual sensitive endpoints (auth, OTP) have their own tighter limiters.
// This one just blunts careless scripts and simple floods on everything else.
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests - slow down a little' },
    skip: (req) => req.path === '/health',
  })
);

// --- Uploaded & sample media ----------------------------------------------
// Built-in multi-aspect sample clips (16:9, 9:16 reel, 1:1) tracked in repo.
app.use(
  '/uploads/samples',
  express.static(path.join(env.rootDir, 'assets', 'samples'), {
    maxAge: env.isProd ? '30d' : '1d',
    fallthrough: true,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
    },
  })
);
// Disk-backed uploads (single-host / Docker deployments).
app.use(
  '/uploads',
  express.static(path.join(env.rootDir, 'uploads'), {
    maxAge: env.isProd ? '30d' : 0,
    fallthrough: true,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
    },
  })
);

// --- API -------------------------------------------------------------------
// The descriptor lives at /api so it never shadows the SPA's root route below.
app.get('/api', (req, res) => {
  res.json({
    success: true,
    data: {
      name: 'GameRIN API',
      message: 'Where Gamers Belong',
      docs: '/api/health',
      version: '1.1.0',
    },
  });
});

app.use('/api', routes);

// --- Production SPA + Dynamic OpenGraph / Twitter Link Previews -----------
const distDir = path.join(env.rootDir, '..', 'frontend', 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const hasDist = fs.existsSync(distIndexPath);
if (hasDist) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));

  // Inject dynamic OpenGraph / Twitter Card tags for shared posts, clips, profiles, communities, and legal pages.
  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    try {
      const [template, meta] = await Promise.all([
        fs.promises.readFile(distIndexPath, 'utf8'),
        resolveRouteMeta(req),
      ]);
      res.type('html').send(injectMetaIntoHtml(template, meta));
    } catch (err) {
      next(err);
    }
  });
  console.log('[GameRIN] Serving frontend from frontend/dist with dynamic OG meta tags');
} else {
  // API-only / dev mode: still serve crawler-friendly OG meta for shared deep links if requested directly on backend.
  app.get(['/post/:id', '/u/:username', '/u/:username/:section', '/communities/:slug', '/privacy', '/terms'], async (req, res, next) => {
    try {
      const meta = await resolveRouteMeta(req);
      res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8" />${buildMetaTagsHtml(meta)}</head><body>GameRIN</body></html>`);
    } catch (err) {
      next(err);
    }
  });
  app.get('/', (req, res) => {
    res.json({
      success: true,
      data: { name: 'GameRIN API', message: 'Where Gamers Belong', docs: '/api/health', version: '1.1.0' },
    });
  });
}

// --- Fallbacks (must be last) ---------------------------------------------
app.use(notFound);
app.use(errorHandler);

// --- Boot ------------------------------------------------------------------
async function start() {
  await connectDB();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const server = httpServer.listen(env.port, () => {
    console.log(`[GameRIN] API listening on http://localhost:${env.port}  (${env.nodeEnv})`);
    console.log(`[GameRIN] Allowed client origins: ${env.clientOrigins.join(', ')}`);
  });

  const expiryTimer = setInterval(() => {
    expireStaleSquads().catch((err) => console.warn('[GameRIN] Squad expiry check failed:', err.message));
  }, 60_000);
  expiryTimer.unref();

  const shutdown = async (signal) => {
    console.log(`\n[GameRIN] ${signal} received - shutting down`);
    clearInterval(expiryTimer);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    // Don't hang forever if a connection refuses to close.
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    console.error('[GameRIN] Unhandled promise rejection:', reason);
  });
}

start();

export default app;
