import { getDatabasePool } from '../database/index.js';
import { renderNotificationMessage, type PartnerCustomerLeadDetails } from './messageRenderer.js';
import { formatKoreanPhone } from '../utils/phoneKr.js';
import {
  getNotificationSettings,
  isEventEnabledInSettings,
  isNotificationHubEnabled,
  resolveSilentDelivery,
} from './notificationSettings.service.js';
import { FetchTelegramTransport, sanitizeTelegramError } from './telegramTransport.js';
import {
  loadTelegramHubConfigFromEnv,
  resolveTopicRoute,
  TopicRoutingError,
} from './topicRouter.js';
import type {
  DbQueryExecutor,
  DeliveryStatus,
  NotificationOutboxRecord,
  OutboxStatus,
  TelegramHubRuntimeConfig,
  TelegramTransport,
} from './types.js';

export function computeRetryDelaySeconds(
  attemptCount: number,
  retryAfterSeconds?: number,
  randomFn: () => number = Math.random,
): number {
  const jitterRatio = 0.2 * Math.min(1, Math.max(0, randomFn()));
  if (typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.ceil(retryAfterSeconds * (1 + jitterRatio)) + 1;
  }
  const baseSeconds = 15 * Math.pow(2, Math.max(0, attemptCount - 1));
  const capped = Math.min(300, baseSeconds);
  return Math.max(5, Math.round(capped * (1 + jitterRatio)));
}

/**
 * Claim nguyên tử lô outbox bằng FOR UPDATE SKIP LOCKED:
 * - Không xung đột khi chạy nhiều worker đồng thời
 * - Không gửi lại lease hết hạn: kết quả có thể đã được Telegram nhận.
 */
export async function claimOutboxBatch(params: {
  workerId: string;
  batchSize?: number;
  leaseSeconds?: number;
  outboxId?: string;
  db?: DbQueryExecutor;
}): Promise<NotificationOutboxRecord[]> {
  const db = params.db ?? getDatabasePool();
  const batchSize = Math.min(50, Math.max(1, Math.floor(params.batchSize ?? 10)));
  const leaseSeconds = Math.min(300, Math.max(10, Math.floor(params.leaseSeconds ?? 45)));

  // A lease can expire after Telegram accepted the message. Never reclaim it for sending.
  await db.query(
    `UPDATE public.notification_outbox SET status = 'uncertain', last_error_code = 'lease_expired_delivery_unknown',
       locked_by = NULL, locked_until = NULL, completed_at = now()
     WHERE status = 'processing' AND locked_until < now()`
  );
  const res = await db.query<NotificationOutboxRecord>(
    `WITH candidates AS (
       SELECT id
       FROM public.notification_outbox
       WHERE status = 'pending' AND next_retry_at <= now()
         AND ($4::uuid IS NULL OR id = $4::uuid)
         AND NOT EXISTS (SELECT 1 FROM public.notification_deliveries d
                         WHERE d.outbox_id = notification_outbox.id AND d.delivery_status IN ('sent', 'uncertain'))
       ORDER BY next_retry_at ASC, created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE public.notification_outbox o
     SET status = 'processing',
         locked_by = $2,
         locked_until = now() + ($3 * interval '1 second'),
         attempt_count = o.attempt_count + 1
     FROM candidates c
     WHERE o.id = c.id
     RETURNING o.*`,
    [batchSize, params.workerId.slice(0, 100), leaseSeconds, params.outboxId ?? null],
  );

  return res.rows;
}

async function recordDeliveryAttempt(params: {
  db: DbQueryExecutor;
  outbox: NotificationOutboxRecord;
  telegramTopicId: number;
  deliveryStatus: DeliveryStatus;
  telegramMessageId?: number | null;
  silentMode: boolean;
  httpStatus?: number | null;
  sanitizedErrorCode?: string | null;
}): Promise<void> {
  await params.db.query(
    `INSERT INTO public.notification_deliveries (
       outbox_id, event_type, topic_key, telegram_topic_id,
       attempt_number, delivery_status, telegram_message_id,
       silent_mode, http_status, sanitized_error_code
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      params.outbox.id,
      params.outbox.event_type,
      params.outbox.topic_key,
      params.telegramTopicId,
      Math.max(1, params.outbox.attempt_count),
      params.deliveryStatus,
      params.telegramMessageId ?? null,
      params.silentMode,
      params.httpStatus ?? null,
      params.sanitizedErrorCode ?? null,
    ],
  );
}

async function finalizeOutboxRow(params: {
  db: DbQueryExecutor;
  outboxId: string;
  status: OutboxStatus;
  errorCode?: string | null;
  retryDelaySeconds?: number | null;
}): Promise<void> {
  const isTerminal = ['sent', 'failed', 'uncertain', 'skipped'].includes(params.status);
  if (isTerminal) {
    await params.db.query(
      `UPDATE public.notification_outbox
       SET status = $2,
           locked_by = NULL,
           locked_until = NULL,
           last_error_code = $3,
           completed_at = now()
       WHERE id = $1 AND status = 'processing'`,
      [params.outboxId, params.status, params.errorCode ?? null],
    );
    return;
  }

  const delay = Math.max(1, Math.floor(params.retryDelaySeconds ?? 15));
  await params.db.query(
    `UPDATE public.notification_outbox
     SET status = 'pending',
         locked_by = NULL,
         locked_until = NULL,
         last_error_code = $2,
         next_retry_at = now() + ($3 * interval '1 second')
     WHERE id = $1 AND status = 'processing'`,
    [params.outboxId, params.errorCode ?? null, delay],
  );
}

export interface ProcessBatchOptions {
  workerId?: string;
  batchSize?: number;
  leaseSeconds?: number;
  outboxId?: string;
  db?: DbQueryExecutor;
  transport?: TelegramTransport;
  hubConfig?: TelegramHubRuntimeConfig;
  env?: Record<string, string | undefined>;
  now?: Date;
  randomFn?: () => number;
}

export interface ProcessBatchSummary {
  hubEnabled: boolean;
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  uncertain: number;
  skipped: number;
}

export async function processOutboxOnce(
  options: ProcessBatchOptions = {},
): Promise<ProcessBatchSummary> {
  const env = options.env ?? process.env;
  if (!isNotificationHubEnabled(env)) {
    return {
      hubEnabled: false,
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      uncertain: 0,
      skipped: 0,
    };
  }

  const db = options.db ?? getDatabasePool();
  const transport = options.transport ?? new FetchTelegramTransport();
  const hubConfig = options.hubConfig ?? loadTelegramHubConfigFromEnv(env);
  const workerId = options.workerId || `worker-${process.pid}`;
  const now = options.now ?? new Date();

  const claimedRows = await claimOutboxBatch({
    workerId,
    batchSize: options.batchSize ?? 10,
    leaseSeconds: options.leaseSeconds ?? 45,
    outboxId: options.outboxId,
    db,
  });

  const summary: ProcessBatchSummary = {
    hubEnabled: true,
    claimed: claimedRows.length,
    sent: 0,
    retried: 0,
    failed: 0,
    uncertain: 0,
    skipped: 0,
  };

  if (claimedRows.length === 0) return summary;

  const settings = await getNotificationSettings(db);

  for (const row of claimedRows) {
    // 1. Kiểm tra bật/tắt theo DB settings / từng event
    if (!isEventEnabledInSettings(row.event_type, settings)) {
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: hubConfig.topics[row.topic_key] || 0,
        deliveryStatus: 'skipped',
        silentMode: false,
        sanitizedErrorCode: settings.enabled ? 'event_disabled' : 'settings_hub_disabled',
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: 'skipped',
        errorCode: settings.enabled ? 'event_disabled' : 'settings_hub_disabled',
      });
      summary.skipped += 1;
      continue;
    }

    // 2. Định tuyến đích gửi Telegram (VT AUTO hub topic hoặc Telegram riêng của website đối tác)
    let route: {
      botToken: string;
      chatId: number;
      messageThreadId?: number;
      adminWebUrl: string;
    };

    const rowSiteId =
      row.event_type === 'customer_request.created' &&
      row.payload?.siteId != null &&
      String(row.payload.siteId).trim() !== '' &&
      row.payload?.routeTarget !== 'primary_copy'
        ? String(row.payload.siteId).trim()
        : null;

    if (rowSiteId) {
      if (!hubConfig.botToken) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: 'failed',
          silentMode: false,
          sanitizedErrorCode: 'bot_token_missing',
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: 'failed',
          errorCode: 'bot_token_missing',
        });
        summary.failed += 1;
        continue;
      }

      const siteRes = await db.query<{
        id: string;
        telegram_chat_id: string | null;
        telegram_topic_id: number | null;
        telegram_enabled: boolean;
        telegram_confirmed_at: string | null;
      }>(
        `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at
         FROM public.white_label_sites
         WHERE id = $1
         LIMIT 1`,
        [rowSiteId],
      );
      const partnerSite = siteRes.rows[0];
      if (!partnerSite) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: 'failed',
          silentMode: false,
          sanitizedErrorCode: 'partner_site_not_found',
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: 'failed',
          errorCode: 'partner_site_not_found',
        });
        summary.failed += 1;
        continue;
      }

      if (!partnerSite.telegram_enabled) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: 'skipped',
          silentMode: false,
          sanitizedErrorCode: 'partner_telegram_disabled',
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: 'skipped',
          errorCode: 'partner_telegram_disabled',
        });
        summary.skipped += 1;
        continue;
      }

      const rawChatId = (partnerSite.telegram_chat_id || '').trim();
      const parsedChatId = /^-?[1-9]\d{4,18}$/.test(rawChatId) ? Number(rawChatId) : 0;
      const parsedTopicId =
        partnerSite.telegram_topic_id != null && Number.isSafeInteger(Number(partnerSite.telegram_topic_id)) && Number(partnerSite.telegram_topic_id) > 1
          ? Number(partnerSite.telegram_topic_id)
          : undefined;

      if (!Number.isSafeInteger(parsedChatId) || parsedChatId === 0 || !partnerSite.telegram_confirmed_at) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: parsedTopicId ?? 0,
          deliveryStatus: 'failed',
          silentMode: false,
          sanitizedErrorCode: 'partner_telegram_invalid_or_unconfirmed',
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: 'failed',
          errorCode: 'partner_telegram_invalid_or_unconfirmed',
        });
        summary.failed += 1;
        continue;
      }

      route = {
        botToken: hubConfig.botToken,
        chatId: parsedChatId,
        messageThreadId: parsedTopicId,
        adminWebUrl: hubConfig.adminWebUrl,
      };
    } else {
      try {
        route = resolveTopicRoute(row.topic_key, hubConfig);
      } catch (err: any) {
        const code = err instanceof TopicRoutingError ? err.code : 'topic_routing_error';
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: 'failed',
          silentMode: false,
          sanitizedErrorCode: code,
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: 'failed',
          errorCode: code,
        });
        summary.failed += 1;
        continue;
      }
    }

    // 3. Render tin nhắn an toàn (HTML escape + check độ dài + nút Admin sạch JWT)
    const { disableNotification } = resolveSilentDelivery(row.event_type, settings, now);
    let partnerLead: PartnerCustomerLeadDetails | null = null;
    if (rowSiteId && row.event_type === 'customer_request.created') {
      const leadRes = await db.query<{
        customer_name: string;
        phone_raw: string;
        phone_normalized: string | null;
        visa_type: string | null;
        custom_visa: string | null;
        needs_cosigner: boolean;
        custom_brand: string | null;
        custom_model: string | null;
        customer_note: string | null;
      }>(
        `SELECT customer_name, phone_raw, phone_normalized, visa_type, custom_visa,
                needs_cosigner, custom_brand, custom_model, customer_note
         FROM public.vehicle_requests
         WHERE id = $1 AND site_id = $2
         LIMIT 1`,
        [row.entity_id, rowSiteId],
      );
      const lead = leadRes.rows[0];
      if (lead) {
        const visaSummary = lead.needs_cosigner
          ? 'Nhờ người đứng tên hộ'
          : lead.visa_type === 'other'
            ? (lead.custom_visa || 'Khác')
            : (lead.visa_type || 'Chưa chọn');
        partnerLead = {
          customerName: lead.customer_name,
          phoneFormatted: lead.phone_normalized
            ? formatKoreanPhone(lead.phone_normalized)
            : lead.phone_raw,
          visaSummary,
          customBrand: lead.custom_brand || null,
          customModel: lead.custom_model || null,
          customerNote: lead.customer_note || null,
        };
      }
    }

    const rendered = renderNotificationMessage({
      eventType: row.event_type,
      entityId: row.entity_id,
      payload: row.payload || {},
      adminWebUrl: route.adminWebUrl,
      partnerLead,
    });

    // 4. Gửi qua Telegram Outbound Transport
    const result = await transport.sendMessage({
      botToken: route.botToken,
      chatId: route.chatId,
      messageThreadId: route.messageThreadId,
      text: rendered.html,
      parseMode: 'HTML',
      disableNotification,
      inlineButton: rendered.inlineButton,
    });

    if (result.outcome === 'sent') {
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: 'sent',
        telegramMessageId: result.messageId,
        silentMode: disableNotification,
        httpStatus: 200,
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: 'sent',
      });
      summary.sent += 1;
      continue;
    }

    if (result.outcome === 'uncertain') {
      const cleanErr = sanitizeTelegramError(result.errorCode, route.botToken);
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: 'uncertain',
        silentMode: disableNotification,
        httpStatus: result.httpStatus,
        sanitizedErrorCode: cleanErr,
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: 'uncertain',
        errorCode: cleanErr,
      });
      summary.uncertain += 1;
      continue;
    }

    if (result.outcome === 'permanent_error' || row.attempt_count >= row.max_attempts) {
      const cleanErr = sanitizeTelegramError(result.errorCode, route.botToken);
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: 'failed',
        silentMode: disableNotification,
        httpStatus: result.httpStatus,
        sanitizedErrorCode: cleanErr,
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: 'failed',
        errorCode: cleanErr,
      });
      summary.failed += 1;
      continue;
    }

    // Lỗi tạm thời / HTTP 429 -> Lên lịch retry theo backoff hoặc retry_after
    const retryAfter = result.outcome === 'rate_limited' ? result.retryAfterSeconds : undefined;
    const delaySeconds = computeRetryDelaySeconds(row.attempt_count, retryAfter, options.randomFn);
    const cleanErr = sanitizeTelegramError(result.errorCode, route.botToken);

    await recordDeliveryAttempt({
      db,
      outbox: row,
      telegramTopicId: route.messageThreadId ?? 0,
      deliveryStatus: 'retry_scheduled',
      silentMode: disableNotification,
      httpStatus: result.httpStatus,
      sanitizedErrorCode: cleanErr,
    });
    await finalizeOutboxRow({
      db,
      outboxId: row.id,
      status: 'pending',
      errorCode: cleanErr,
      retryDelaySeconds: delaySeconds,
    });
    summary.retried += 1;
  }

  return summary;
}

/**
 * Dọn lịch sử gửi thành công / skipped quá 7 ngày.
 * KHÔNG BAO GIỜ xóa pending, processing, failed, uncertain hoặc audit log nghiệp vụ gốc.
 */
export async function purgeExpiredNotificationHistory(params?: {
  retentionDays?: number;
  db?: DbQueryExecutor;
}): Promise<{ deletedDeliveries: number; deletedOutbox: number }> {
  const days = Math.max(1, Math.floor(params?.retentionDays ?? 7));
  const db = params?.db ?? getDatabasePool();

  const delDeliveries = await db.query(
    `DELETE FROM public.notification_deliveries d
     USING public.notification_outbox o
     WHERE d.outbox_id = o.id
       AND d.delivery_status IN ('sent', 'skipped')
       AND o.status IN ('sent', 'skipped')
       AND d.sent_at < now() - ($1 * interval '1 day')`,
    [days],
  );

  const delOutbox = await db.query(
    `DELETE FROM public.notification_outbox
     WHERE status IN ('sent', 'skipped')
       AND completed_at IS NOT NULL
       AND completed_at < now() - ($1 * interval '1 day')`,
    [days],
  );

  return {
    deletedDeliveries: delDeliveries.rowCount ?? 0,
    deletedOutbox: delOutbox.rowCount ?? 0,
  };
}

export class NotificationWorkerLifecycle {
  private timer: NodeJS.Timeout | null = null;
  private runningTick = false;

  start(intervalMs = 5000, options: ProcessBatchOptions = {}): boolean {
    if (!isNotificationHubEnabled(options.env)) {
      return false;
    }
    if (this.timer) return true;
    this.timer = setInterval(async () => {
      if (this.runningTick) return;
      this.runningTick = true;
      try {
        await processOutboxOnce(options);
      } catch (err: any) {
        console.error('[NotificationWorker] Tick error:', sanitizeTelegramError(err?.message));
      } finally {
        this.runningTick = false;
      }
    }, Math.max(1000, intervalMs));
    return true;
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
