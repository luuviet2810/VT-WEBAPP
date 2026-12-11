import type { NotificationTopicKey, TelegramHubRuntimeConfig } from './types.js';

export class TopicRoutingError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'TopicRoutingError';
    this.code = code;
  }
}

function parseStrictPositiveTopicId(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw.trim())) return 0;
  const parsed = Number(raw.trim());
  // Topic ID trong Telegram Forum luôn > 1 (General là 1 / không dùng)
  if (!Number.isSafeInteger(parsed) || parsed <= 1) return 0;
  return parsed;
}

function parseStrictGroupChatId(raw: string | undefined): number {
  if (!raw || !/^-\d+$/.test(raw.trim())) return 0;
  const parsed = Number(raw.trim());
  if (!Number.isSafeInteger(parsed) || parsed >= 0) return 0;
  return parsed;
}

export function loadTelegramHubConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): TelegramHubRuntimeConfig {
  return {
    enabled: env.ENABLE_TELEGRAM_NOTIFICATION_HUB === 'true',
    botToken: (env.TELEGRAM_HUB_BOT_TOKEN || '').trim(),
    chatId: parseStrictGroupChatId(env.TELEGRAM_HUB_CHAT_ID),
    adminWebUrl: (env.ADMIN_WEB_URL || env.FRONTEND_URL || 'https://admin-vtauto.vercel.app').trim(),
    topics: {
      vehicles: parseStrictPositiveTopicId(env.TELEGRAM_TOPIC_VEHICLES),
      customers: parseStrictPositiveTopicId(env.TELEGRAM_TOPIC_CUSTOMERS),
      staff: parseStrictPositiveTopicId(env.TELEGRAM_TOPIC_STAFF),
      reminders: parseStrictPositiveTopicId(env.TELEGRAM_TOPIC_REMINDERS),
      reports: parseStrictPositiveTopicId(env.TELEGRAM_TOPIC_REPORTS),
    },
  };
}

export interface ResolvedTopicRoute {
  botToken: string;
  chatId: number;
  messageThreadId: number;
  topicKey: NotificationTopicKey;
  adminWebUrl: string;
}

/**
 * Định tuyến chính xác tới nhóm quản lý và Topic ID hợp lệ.
 * Tuyệt đối KHÔNG fallback sang Topic General nếu Topic ID thiếu hoặc sai.
 */
export function resolveTopicRoute(
  topicKey: NotificationTopicKey,
  hubConfig: TelegramHubRuntimeConfig = loadTelegramHubConfigFromEnv(),
): ResolvedTopicRoute {
  if (!hubConfig.botToken) {
    throw new TopicRoutingError('bot_token_missing', 'Thiếu TELEGRAM_HUB_BOT_TOKEN');
  }

  if (!Number.isSafeInteger(hubConfig.chatId) || hubConfig.chatId >= 0) {
    throw new TopicRoutingError(
      'chat_id_missing_or_invalid',
      'TELEGRAM_HUB_CHAT_ID không hợp lệ (bắt buộc là ID nhóm riêng tư dạng số âm)',
    );
  }

  const topicId = hubConfig.topics[topicKey];
  if (!Number.isSafeInteger(topicId) || topicId <= 1) {
    throw new TopicRoutingError(
      'topic_id_missing_or_invalid',
      `Thiếu hoặc sai Topic ID cho nhánh '${topicKey}' (tuyệt đối không fallback sang General)`,
    );
  }

  return {
    botToken: hubConfig.botToken,
    chatId: hubConfig.chatId,
    messageThreadId: topicId,
    topicKey,
    adminWebUrl: hubConfig.adminWebUrl,
  };
}
