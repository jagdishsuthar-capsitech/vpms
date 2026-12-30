import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';

import connectDB from './config/db.js';
import swaggerSpec from './config/swagger.js';
import sanitize from './middleware/sanitize.js';
import errorHandler from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import otpRoutes from './routes/otpRoutes.js';
import visitorRoutes from './routes/visitorRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import passRoutes from './routes/passRoutes.js';
import checklogRoutes from './routes/checklogRoutes.js';
import reportRoutes from './routes/reportRoutes.js';

import Pass from './models/Pass.js';
import { protect } from './middleware/auth.js';
import { allow } from './middleware/role.js';

/* ─────────────── ★ Fix #6 — process-level handlers ─────────────── */
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
  // Log only — promise rejections inside background tasks shouldn't kill the server
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
  // Truly unexpected — process state is undefined. Log and exit cleanly.
  process.exit(1);
});

if (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET) {
  console.error('FATAL: JWT_SECRET and JWT_REFRESH_SECRET must be set in .env');
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

const CLIENT_ORIGIN = process.env.CLIENT_URL;
if (process.env.NODE_ENV === 'production' && !CLIENT_ORIGIN) {
  console.error('FATAL: CLIENT_URL must be set in production');
  process.exit(1);
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: CLIENT_ORIGIN || true, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(sanitize);
app.use(morgan('dev'));
app.use(
  '/uploads',
  protect,
  allow('admin', 'security', 'employee'),
  express.static(path.join(__dirname, 'uploads')),
);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/otp', otpRoutes);
app.use('/api/visitors', visitorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/passes', passRoutes);
app.use('/api/checklogs', checklogRoutes);
app.use('/api/reports', reportRoutes);

app.use(
  '/swagger',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'VPMS API Docs',
  })
);

app.use((_req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(errorHandler);

// Expire stale passes every 5 min
setInterval(async () => {
  try {
    const result = await Pass.updateMany(
      { status: 'active', validUntil: { $lt: new Date() } },
      { $set: { status: 'expired' } }
    );
    if (result.modifiedCount > 0) {
      console.log(`[CRON] Expired ${result.modifiedCount} stale pass(es)`);
    }
  } catch (err) {
    console.error('[CRON] Pass expiry failed:', err.message);
  }
}, 5 * 60 * 1000).unref();

/* ─────────────── ★ Fix #7 — graceful shutdown ─────────────── */
let server;

const shutdown = (signal) => {
  console.log(`\n${signal} received — shutting down gracefully…`);

  if (!server) {
    process.exit(0);
  }

  // Stop accepting new connections, wait for in-flight requests
  server.close(async () => {
    try {
      await mongoose.disconnect();
      console.log('MongoDB disconnected. Bye 👋');
    } catch (e) {
      console.error('Error during MongoDB disconnect:', e);
    }
    process.exit(0);
  });

  // Force exit after 10s if connections hang
  setTimeout(() => {
    console.error('Forced shutdown after 10s — some connections never closed');
    process.exit(1);
  }, 10000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));   // Docker / pm2 stop
process.on('SIGINT', () => shutdown('SIGINT'));     // Ctrl-C

connectDB().then(() => {
  server = app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
});