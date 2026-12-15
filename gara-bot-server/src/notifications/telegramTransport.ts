import type { TelegramSendMessageInput, TelegramTransport, TelegramTransportResult } from './types.js';

/**
 * Lọc toàn bộ token bot, URL có chứa token, số điện thoại hoặc chuỗi nhạy cảm
 * trước khi ghi vào DB hoặc log lỗi.
 */
export function sanitizeTelegramError(raw: unknown, secretToken?: string): string {
  let msg = String(raw ?? 'unknown_error').trim();
  if (secretToken && secretToken.length >= 6) {
    msg = msg.split(secretToken).join('[REDACTED]');
  }
  msg = msg.replace(/bot\d+:[A-Za-z0-9_-]+/gi, 'bot[REDACTED]');
  msg = msg.replace(/\d{8,12}:[A-Za-z0-9_-]{20,}/g, '[REDACTED_TOKEN]');
  msg = msg.replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, '[REDACTED_PHONE]');
  msg = msg.replace(/\s+/g, ' ');
  return msg.length > 180 ? `${msg.slice(0, 177)}...` : msg;
}

export class FetchTelegramTransport implements TelegramTransport {
  private readonly defaultTimeoutMs: number;

  constructor(defaultTimeoutMs = 10_000) {
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  async sendMessage(input: TelegramSendMessageInput): Promise<TelegramTransportResult> {
    if (!input.botToken) {
      return {
        outcome: 'permanent_error',
        httpStatus: 401,
        errorCode: 'bot_token_missing',
      };
    }

    if (!Number.isSafeInteger(input.chatId) || input.chatId === 0) {
      return {
        outcome: 'permanent_error',
        httpStatus: 400,
        errorCode: 'invalid_chat_id',
      };
    }

    if (
      input.messageThreadId !== undefined &&
      (!Number.isSafeInteger(input.messageThreadId) || input.messageThreadId <= 1)
    ) {
      return {
        outcome: 'permanent_error',
        httpStatus: 400,
        errorCode: 'invalid_topic_id',
      };
    }

    const controller = new AbortController();
    const timeoutMs = input.timeoutMs ?? this.defaultTimeoutMs;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const bodyPayload: Record<string, unknown> = {
      chat_id: input.chatId,
      text: input.text,
      parse_mode: input.parseMode,
      disable_notification: input.disableNotification,
      disable_web_page_preview: true,
    };

    if (input.messageThreadId !== undefined) {
      bodyPayload.message_thread_id = input.messageThreadId;
    }

    if (input.inlineButton) {
      bodyPayload.reply_markup = {
        inline_keyboard: [[{ text: input.inlineButton.text, url: input.inlineButton.url }]],
      };
    }

    try {
      const url = `https://api.telegram.org/bot${input.botToken}/sendMessage`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      const httpStatus = response.status;
      let parsed: any = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }

      if (response.ok && parsed?.ok === true && parsed?.result?.message_id) {
        return {
          outcome: 'sent',
          httpStatus: 200,
          messageId: Number(parsed.result.message_id),
        };
      }

      if (httpStatus === 429) {
        const retryAfterRaw = Number(parsed?.parameters?.retry_after);
        const retryAfterSeconds =
          Number.isFinite(retryAfterRaw) && retryAfterRaw > 0 ? Math.ceil(retryAfterRaw) : 30;
        return {
          outcome: 'rate_limited',
          httpStatus: 429,
          retryAfterSeconds,
          errorCode: `tg_429_retry_after_${retryAfterSeconds}`,
        };
      }

      const description = sanitizeTelegramError(
        parsed?.description || `http_${httpStatus}`,
        input.botToken,
      );

      // Lỗi vĩnh viễn phía client/cấu hình (400, 401, 403, 404) -> không retry vô ích
      if (httpStatus >= 400 && httpStatus < 500) {
        return {
          outcome: 'permanent_error',
          httpStatus,
          errorCode: `tg_${httpStatus}:${description}`.slice(0, 180),
        };
      }

      // Lỗi tạm thời 5xx từ phía Telegram -> retry có backoff
      return {
        outcome: 'transient_error',
        httpStatus,
        errorCode: `tg_${httpStatus}:${description}`.slice(0, 180),
      };
    } catch (err: any) {
      if (err?.name === 'AbortError' || /timeout|aborted/i.test(String(err?.message || ''))) {
        // Request đã gửi đi nhưng mất response / timeout -> đánh dấu uncertain, tránh gửi lại mù quáng gây trùng tin
        return {
          outcome: 'uncertain',
          httpStatus: null,
          errorCode: 'telegram_response_timeout',
        };
      }

      return {
        outcome: 'transient_error',
        httpStatus: null,
        errorCode: sanitizeTelegramError(err?.code || err?.message || 'network_error', input.botToken),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
