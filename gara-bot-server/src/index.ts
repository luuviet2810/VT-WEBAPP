import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import { config } from './config/index.js';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { checkDatabaseHealth, closeDatabasePool } from './database/index.js';
import { setupTelegramBot, startBotPolling } from './telegram/bot.js';
import telegramQueryWebhook from './telegram/queryWebhook.js';

export const app = express();

const allowedOrigins = [
  config.cors.frontendUrl,
  'https://admin-vtauto.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

app.use(cors({
  origin: (origin, callback) => {
    // Cho phép các request không có origin (curl, server-to-server, mobile app)
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      origin.endsWith('.vercel.app') ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1')
    ) {
      return callback(null, true);
    }
    // Cho phép origin nhưng cảnh báo
    return callback(null, true);
  },
  credentials: true,
}));

// Giới hạn payload riêng 16KB cho form công khai gửi nhu cầu tìm xe trước parser toàn cục
app.use('/api/public/vehicle-requests', express.json({ limit: '16kb' }));
app.use(express.json());
app.use(telegramQueryWebhook);

// Real write-lock for cutover maintenance window (OFF by default).
// Blocks all mutating HTTP requests (POST/PUT/PATCH/DELETE) before any route
// or DB write can execute when MAINTENANCE_WRITE_LOCK=true.
app.use((req, res, next) => {
  if (process.env.MAINTENANCE_WRITE_LOCK === 'true' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(503).json({
      ok: false,
      error: 'maintenance_write_lock',
      message: 'Hệ thống đang bảo trì chuyển đổi cơ sở dữ liệu, tạm khóa thao tác ghi.',
    });
  }
  return next();
});

// Mount modular API and Health routes
app.use(routes);

// Global centralized error handler
app.use(errorHandler);

export async function startServer(port = config.port) {
  const host = '0.0.0.0';
  const server = app.listen(port, host, async () => {
    console.log(`[VT AUTO API Server] listening on http://${host}:${port}`);

    // Test Neon PostgreSQL connection on startup
    const dbHealth = await checkDatabaseHealth();
    if (dbHealth.ok) {
      console.log(`[Database] Neon PostgreSQL connected successfully (${dbHealth.latencyMs}ms, ${dbHealth.version})`);
    } else {
      console.warn(`[Database] Neon PostgreSQL connection warning: ${dbHealth.error}`);
    }

    // Initialize Telegram Bot without interruption (skip polling in dev & during cutover write-lock)
    if (process.env.MAINTENANCE_WRITE_LOCK === 'true') {
      console.log('[Telegram Bot] Polling skipped: MAINTENANCE_WRITE_LOCK=true');
    } else if (config.env !== 'production' && process.env.ENABLE_DEV_TELEGRAM_POLLING !== 'true') {
      console.log(`[Telegram Bot] Polling disabled in ${config.env} mode (set ENABLE_DEV_TELEGRAM_POLLING=true to override)`);
    } else {
      try {
        await setupTelegramBot();
        await startBotPolling();
        console.log('[Telegram Bot] Bot initialized and polling started');
      } catch (err: any) {
        console.error('[Telegram Bot] Failed to initialize bot:', err.message);
      }
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[VT AUTO API Server] ERROR: Port ${port} is already in use. Stop the existing process or free port ${port}.`);
      process.exit(1);
    }
    throw err;
  });

  const shutdown = async () => {
    console.log('\nShutting down server gracefully...');
    server.close(async () => {
      await closeDatabasePool();
      console.log('Server and database pool closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

const currentFile = fileURLToPath(import.meta.url);
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : '';

if (entryFile && (entryFile === currentFile || entryFile.endsWith('dist/index.js') || entryFile.endsWith('src/index.ts'))) {
  startServer();
}

export default app;
