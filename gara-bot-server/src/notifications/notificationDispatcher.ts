import crypto from 'crypto';
import { getDatabasePool } from '../database/index.js';
import { getEventDefinition, isRegisteredEventType, sanitizeNotificationPayload } from './eventRegistry.js';
import { isEventAllowedByEnv, isNotificationHubEnabled } from './notificationSettings.service.js';
import { sanitizeTelegramError } from './telegramTransport.js';
import type {
  DbQueryExecutor,
  NotificationEventType,
  NotificationOutboxRecord,
} from './types.js';

export interface EnqueueNotificationInput {
  eventType: NotificationEventType;
  entityId: string;
  entityType?: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  maxAttempts?: number;
  delaySeconds?: number;
}

export interface EnqueueNotificationOptions {
  /**
   * Truyền transaction client (`BEGIN ... COMMIT`) của nghiệp vụ gốc để đảm bảo
   * sự kiện outbox chỉ tồn tại nếu giao dịch nghiệp vụ commit thành công.
   */
  tx?: DbQueryExecutor;
  db?: DbQueryExecutor;
  env?: Record<string, string | undefined>;
}

export interface EnqueueNotificationResult {
  enqueued: boolean;
  deduplicated: boolean;
  skippedReason?: 'hub_disabled';
  outboxId?: string;
  idempotencyKey?: string;
}

export function buildDeterministicIdempotencyKey(
  eventType: NotificationEventType,
  entityId: string,
  revisionToken?: string,
): string {
  const base = revisionToken
    ? `${eventType}:${entityId}:${revisionToken}`
    : `${eventType}:${entityId}`;
  if (base.length >= 8 && base.length <= 150 && /^[A-Za-z0-9._:-]+$/.test(base)) {
    return base;
  }
  return `nh_${crypto.createHash('sha256').update(base).digest('hex').slice(0, 48)}`;
}

/**
 * Ghi sự kiện vào bảng Transactional Outbox.
 * - Tuyệt đối KHÔNG gọi Telegram API bên trong hàm này hoặc trong transaction nghiệp vụ.
 * - Khi ENABLE_TELEGRAM_NOTIFICATION_HUB !== 'true', không tạo tồn đọng 'pending'
 *   để tránh phát lại hàng loạt sự kiện lịch sử khi bật lần đầu.
 */
export async function enqueueNotification(
  input: EnqueueNotificationInput,
  options: EnqueueNotificationOptions = {},
): Promise<EnqueueNotificationResult> {
  if (!isNotificationHubEnabled(options.env) || !isEventAllowedByEnv(input.eventType, options.env)) {
    return {
      enqueued: false,
      deduplicated: false,
      skippedReason: 'hub_disabled',
    };
  }

  if (!isRegisteredEventType(input.eventType)) {
    throw new Error(`Unsupported notification event type: ${String(input.eventType)}`);
  }

  const def = getEventDefinition(input.eventType);
  const cleanEntityId = String(input.entityId || '').trim();
  if (!cleanEntityId) {
    throw new Error(`Missing entityId for notification event ${input.eventType}`);
  }

  const sanitizedPayload = sanitizeNotificationPayload(input.payload || {});
  const idempotencyKey = (
    input.idempotencyKey?.trim() ||
    buildDeterministicIdempotencyKey(input.eventType, cleanEntityId)
  ).slice(0, 160);

  if (idempotencyKey.length < 8) {
    throw new Error('idempotencyKey must be at least 8 characters');
  }

  const maxAttempts = Math.min(20, Math.max(1, Math.floor(input.maxAttempts ?? 5)));
  const delaySeconds = Math.max(0, Math.floor(input.delaySeconds ?? 0));
  const executor = options.tx ?? options.db ?? getDatabasePool();

  const res = await executor.query<NotificationOutboxRecord>(
    `INSERT INTO public.notification_outbox (
       event_type, topic_key, entity_type, entity_id, payload,
       idempotency_key, status, max_attempts, next_retry_at
     )
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending', $7, now() + ($8 * interval '1 second'))
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id, idempotency_key`,
    [
      input.eventType,
      def.topicKey,
      input.entityType || def.entityType,
      cleanEntityId,
      JSON.stringify(sanitizedPayload),
      idempotencyKey,
      maxAttempts,
      delaySeconds,
    ],
  );

  if (res.rows.length === 0) {
    return {
      enqueued: false,
      deduplicated: true,
      idempotencyKey,
    };
  }

  return {
    enqueued: true,
    deduplicated: false,
    outboxId: res.rows[0].id,
    idempotencyKey: res.rows[0].idempotency_key,
  };
}

export interface OutboxMissRecord {
  eventType: NotificationEventType;
  entityId: string;
  pgCode: string | null;
  errorCode: string;
  occurredAt: string;
}

const recentOutboxMisses: OutboxMissRecord[] = [];
let totalOutboxMissCount = 0;

export function getOutboxMissDiagnostics(): { totalMissed: number; recent: OutboxMissRecord[] } {
  return { totalMissed: totalOutboxMissCount, recent: [...recentOutboxMisses] };
}

export function resetOutboxMissDiagnostics(): void {
  totalOutboxMissCount = 0;
  recentOutboxMisses.length = 0;
}

function recordOutboxMiss(input: EnqueueNotificationInput, err: any): void {
  totalOutboxMissCount += 1;
  const miss: OutboxMissRecord = {
    eventType: input.eventType,
    entityId: String(input.entityId || 'unknown').slice(0, 80),
    pgCode: typeof err?.code === 'string' ? err.code : null,
    errorCode: sanitizeTelegramError(err?.message || 'outbox_enqueue_failed'),
    occurredAt: new Date().toISOString(),
  };
  recentOutboxMisses.push(miss);
  if (recentOutboxMisses.length > 50) recentOutboxMisses.shift();
  // Dấu vết có cấu trúc (không PII, không secret) để giám sát khi nghiệp vụ thành công nhưng outbox lỗi
  console.error('[NotificationHub:OUTBOX_MISSED]', JSON.stringify(miss));
}

/**
 * Wrapper an toàn dùng SAVEPOINT trên transaction nghiệp vụ:
 * - Nếu Hub tắt (`false`), thoát ngay không chạm DB.
 * - Nếu ghi outbox thành công, giữ nguyên atomicity với COMMIT/ROLLBACK ngoài cùng.
 * - Nếu ghi outbox lỗi bất ngờ, rollback riêng SAVEPOINT và ghi nhận dấu vết OUTBOX_MISSED
 *   để KHÔNG bao giờ làm hỏng giao dịch nghiệp vụ đã lưu.
 */
export async function enqueueNotificationSafely(
  input: EnqueueNotificationInput,
  options: EnqueueNotificationOptions = {},
): Promise<EnqueueNotificationResult | null> {
  const hubEnabled = isNotificationHubEnabled(options.env);
  const eventAllowed = isEventAllowedByEnv(input.eventType, options.env);
  if (!hubEnabled || !eventAllowed) {
    console.warn(
      '[NotificationHub:ENQUEUE_SKIPPED]',
      JSON.stringify({
        eventType: input.eventType,
        entityId: String(input.entityId || 'unknown').slice(0, 80),
        hubEnabled,
        eventAllowed,
      }),
    );
    return {
      enqueued: false,
      deduplicated: false,
      skippedReason: 'hub_disabled',
    };
  }

  const tx = options.tx;
  if (!tx) {
    try {
      return await enqueueNotification(input, options);
    } catch (err: any) {
      recordOutboxMiss(input, err);
      return null;
    }
  }

  const spName = 'sp_vt_notif_outbox';
  try {
    await tx.query(`SAVEPOINT ${spName}`);
    const result = await enqueueNotification(input, options);
    await tx.query(`RELEASE SAVEPOINT ${spName}`);
    return result;
  } catch (err: any) {
    await tx.query(`ROLLBACK TO SAVEPOINT ${spName}`).catch(() => {});
    recordOutboxMiss(input, err);
    return null;
  }
}
