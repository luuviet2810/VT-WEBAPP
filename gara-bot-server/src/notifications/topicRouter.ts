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

function readRuntimeEnv(
  key: string,
  env?: Record<string, string | undefined>,
): string | undefined {
  if (env && env !== process.env) {
    return env[key];
  }
  const denoEnvGet = (globalThis as any)?.Deno?.env?.get;
  if (typeof denoEnvGet === 'function') {
    try {
      const val = denoEnvGet(key);
      if (val !== undefined) return val;
    } catch {
      // ignore if --allow-env is scoped
    }
  }
  return (env ?? process.env)[key];
}

export function loadTelegramHubConfigFromEnv(
  env?: Record<string, string | undefined>,
): TelegramHubRuntimeConfig {
  return {
    enabled: readRuntimeEnv('ENABLE_TELEGRAM_NOTIFICATION_HUB', env) === 'true',
    botToken: (readRuntimeEnv('TELEGRAM_HUB_BOT_TOKEN', env) || '').trim(),
    chatId: parseStrictGroupChatId(readRuntimeEnv('TELEGRAM_HUB_CHAT_ID', env)),
    adminWebUrl: (
      readRuntimeEnv('ADMIN_WEB_URL', env) ||
      readRuntimeEnv('FRONTEND_URL', env) ||
      'https://admin-vtauto.vercel.app'
    ).trim(),
    topics: {
      vehicles: parseStrictPositiveTopicId(readRuntimeEnv('TELEGRAM_TOPIC_VEHICLES', env)),
      customers: parseStrictPositiveTopicId(readRuntimeEnv('TELEGRAM_TOPIC_CUSTOMERS', env)),
      staff: parseStrictPositiveTopicId(readRuntimeEnv('TELEGRAM_TOPIC_STAFF', env)),
      reminders: parseStrictPositiveTopicId(readRuntimeEnv('TELEGRAM_TOPIC_REMINDERS', env)),
      reports: parseStrictPositiveTopicId(readRuntimeEnv('TELEGRAM_TOPIC_REPORTS', env)),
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
