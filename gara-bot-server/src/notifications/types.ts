import type pg from 'pg';

export type NotificationTopicKey =
  | 'vehicles'
  | 'customers'
  | 'staff'
  | 'reminders'
  | 'reports';

export type NotificationEventType =
  // Mua bán xe (6)
  | 'vehicle.created'
  | 'vehicle.deposited'
  | 'vehicle.sold'
  | 'vehicle.purchase_price_changed'
  | 'vehicle.selling_price_changed'
  | 'vehicle.deleted'
  // Khách hàng (1)
  | 'customer_request.created'
  // Nhân viên (5)
  | 'attendance.clock_in'
  | 'attendance.clock_out'
  | 'task.overdue'
  | 'checksheet.completed'
  | 'account.pending_approval'
  // Nhắc nhở (2)
  | 'reminder.songnung_expiring'
  | 'reminder.inspection_expiring'
  // Báo cáo (1)
  | 'report.daily';

export type OutboxStatus =
  | 'pending'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'uncertain'
  | 'skipped';

export type DeliveryStatus =
  | 'sent'
  | 'retry_scheduled'
  | 'failed'
  | 'uncertain'
  | 'skipped';

export type SoundModePreference = 'normal' | 'silent' | 'respect_quiet_hours';

export interface EventSoundOverride {
  enabled?: boolean;
  soundMode?: 'normal' | 'silent' | 'inherit';
  respectQuietHours?: boolean;
}

export interface NotificationSettingsRecord {
  id: number;
  enabled: boolean;
  silentHoursEnabled: boolean;
  silentStartHour: number;
  silentEndHour: number;
  defaultSoundMode: SoundModePreference;
  timezone: string;
  eventConfigs: Partial<Record<NotificationEventType, EventSoundOverride>>;
  updatedAt?: string;
}

export interface NotificationOutboxRecord {
  id: string;
  event_type: NotificationEventType;
  topic_key: NotificationTopicKey;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  idempotency_key: string;
  status: OutboxStatus;
  attempt_count: number;
  max_attempts: number;
  next_retry_at: string;
  locked_by: string | null;
  locked_until: string | null;
  last_error_code: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface DbQueryExecutor {
  query<T extends pg.QueryResultRow = any>(
    text: string,
    params?: any[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
}

export interface TelegramHubRuntimeConfig {
  enabled: boolean;
  botToken: string;
  chatId: number;
  adminWebUrl: string;
  topics: Record<NotificationTopicKey, number>;
}

export interface TelegramInlineButton {
  text: string;
  url: string;
}

export interface TelegramSendMessageInput {
  botToken: string;
  chatId: number;
  messageThreadId?: number;
  text: string;
  parseMode: 'HTML';
  disableNotification: boolean;
  inlineButton?: TelegramInlineButton | null;
  timeoutMs?: number;
}

export type TelegramTransportResult =
  | {
      outcome: 'sent';
      httpStatus: 200;
      messageId: number;
    }
  | {
      outcome: 'rate_limited';
      httpStatus: 429;
      retryAfterSeconds: number;
      errorCode: string;
    }
  | {
      outcome: 'permanent_error';
      httpStatus: number;
      errorCode: string;
    }
  | {
      outcome: 'transient_error';
      httpStatus: number | null;
      errorCode: string;
    }
  | {
      outcome: 'uncertain';
      httpStatus: number | null;
      errorCode: string;
    };

export interface TelegramTransport {
  sendMessage(input: TelegramSendMessageInput): Promise<TelegramTransportResult>;
}
