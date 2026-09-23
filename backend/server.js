import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import path from 'path';
import mongoose from 'mongoose';

import env from './config/env.js';
import connectDB from './config/db.js';
import routes from './routes/index.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

// --- Security & platform middleware ---------------------------------------
app.use(
  helmet({
    // Uploaded images/videos are served from this origin and displayed on the
    // Vite dev origin, so the default same-origin resource policy has to go.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin/non-browser requests (curl, Postman, health checks).
      if (!origin) return callback(null, true);
      if (env.clientOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
if (!env.isProd) app.use(morgan('dev'));

// --- Uploaded media --------------------------------------------------------
app.use(
  '/uploads',
  express.static(path.join(env.rootDir, 'uploads'), {
    maxAge: env.isProd ? '30d' : 0,
    fallthrough: true,
  })
);

// --- API -------------------------------------------------------------------
app.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      name: 'GameRIN API',
      message: 'Where Gamers Belong',
      docs: '/api/health',
      version: '1.0.0',
    },
  });
});

app.use('/api', routes);

// --- Fallbacks (must be last) ---------------------------------------------
app.use(notFound);
app.use(errorHandler);

// --- Boot ------------------------------------------------------------------
async function start() {
  await connectDB();

  const server = app.listen(env.port, () => {
    console.log(`[GameRIN] API listening on http://localhost:${env.port}  (${env.nodeEnv})`);
    console.log(`[GameRIN] Allowed client origins: ${env.clientOrigins.join(', ')}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[GameRIN] ${signal} received - shutting down`);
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
