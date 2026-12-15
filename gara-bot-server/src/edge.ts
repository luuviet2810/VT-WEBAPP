/**
 * Supabase Edge Runtime Entry Point for VT AUTO Express Backend.
 *
 * - Reuses 100% of existing routes, controllers, RBAC, JWT, bcryptjs, R2,
 *   and Notification Hub outbox dispatcher.
 * - Strips Supabase Edge Function prefix `/vtauto-api` transparently so all
 *   existing routes (`/health`, `/api/auth/login`, `/api/vehicles`, ...) match.
 * - Does NOT start infinite-loop Telegram polling or setInterval workers.
 * - Exposes POST /api/notifications/process-outbox for Supabase Cron / pg_net.
 */
import express from 'express';
import cors from 'cors';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { processOutboxOnce, purgeExpiredNotificationHistory } from './notifications/notificationWorker.js';
import { runScheduledNotificationProducers } from './notifications/scheduledProducers.service.js';
import { isEventAllowedByEnv, isNotificationHubEnabled } from './notifications/notificationSettings.service.js';
import { enqueueCustomerRequestNotificationByCode } from './services/vehicleRequest.service.js';
import { authenticateJwt } from './middleware/auth.middleware.js';
import { requireAdmin } from './middleware/rbac.middleware.js';
import telegramQueryWebhook from './telegram/queryWebhook.js';

export const app = express();

app.use(
  cors({
    origin: (_origin, cb) => cb(null, true),
    credentials: true,
  })
);

// Strip `/vtauto-api` prefix added by Supabase Edge Functions gateway
app.use((req, _res, next) => {
  if (req.url === '/vtauto-api' || req.url.startsWith('/vtauto-api/')) {
    req.url = req.url.slice('/vtauto-api'.length) || '/';
  }
  next();
});

app.use('/api/public/vehicle-requests', express.json({ limit: '16kb' }));
app.use(express.json());

// Read-only Telegram queries use their own secret and sender checks.
app.use(telegramQueryWebhook);

// Maintenance write lock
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

// Keep legacy /api/telegram routes disabled on Edge; outbound customer_request.created uses Notification Hub.
app.use('/api/telegram', (_req, res) => res.status(503).json({ ok: false, error: 'telegram_disabled' }));

async function runNotificationTick() {
  const scheduled = await runScheduledNotificationProducers();
  if (scheduled.ran && scheduled.time === '21:00') await purgeExpiredNotificationHistory();
  const summary = await processOutboxOnce();
  return { scheduled, ...summary };
}

// Serverless Notification Hub outbox processor (used to retry failed customer_request.created notifications)
app.post('/api/notifications/process-outbox', async (req, res, next) => {
  if (!isNotificationHubEnabled()) {
    return res.status(503).json({ ok: false, error: 'notification_hub_disabled' });
  }
  const denoCron = (globalThis as any)?.Deno?.env?.get?.('NOTIFICATION_CRON_SECRET');
  const cronSecret = denoCron ?? process.env.NOTIFICATION_CRON_SECRET;
  const headerSecret = req.headers['x-cron-secret'];
  if (cronSecret && headerSecret === cronSecret) {
    try {
      const summary = await runNotificationTick();
      return res.json({ ok: true, data: summary });
    } catch (err) {
      return next(err);
    }
  }
  return authenticateJwt(req, res, () =>
    requireAdmin(req, res, async () => {
      try {
        const summary = await runNotificationTick();
        return res.json({ ok: true, data: summary });
      } catch (err) {
        return next(err);
      }
    })
  );
});

app.post('/api/notifications/resend-customer-request/:requestCode', authenticateJwt, requireAdmin, async (req, res, next) => {
  if (!isNotificationHubEnabled() || !isEventAllowedByEnv('customer_request.created')) {
    return res.status(503).json({ ok: false, error: 'notification_hub_disabled' });
  }
  try {
    const enqueueResult = await enqueueCustomerRequestNotificationByCode(req.params.requestCode);
    if (!enqueueResult.found) {
      return res.status(404).json({ ok: false, error: 'not_found', message: 'Không tìm thấy mã yêu cầu.' });
    }
    if ((!enqueueResult.enqueued && !enqueueResult.canProcess) || !enqueueResult.outboxId) {
      return res.json({ ok: true, data: { ...enqueueResult, processSummary: null } });
    }
    const processSummary = await processOutboxOnce({ batchSize: 1, outboxId: enqueueResult.outboxId });
    return res.json({ ok: true, data: { ...enqueueResult, processSummary } });
  } catch (err) {
    return next(err);
  }
});

app.use(routes);
app.use(errorHandler);

app.listen(8000);
