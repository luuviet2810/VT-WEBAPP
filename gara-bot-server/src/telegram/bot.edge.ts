/**
 * Edge Runtime outbound-only Telegram adapter (no telegraf / no polling / no webhook).
 * Preserves sendTaskNotification & sendCallbackAnswer contract for api/telegram.routes.ts.
 */

export async function sendTaskNotification(
  chatId: number | string,
  title: string,
  body: string,
  _buttons?: Array<{ text: string; callbackData: string }>
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: 'telegram_bot_token_not_configured' };
  }
  const text = `${title}\n\n${body}`;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, messageId: data?.result?.message_id };
}

export async function sendCallbackAnswer(callbackQueryId: string, text?: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: 'telegram_bot_token_not_configured' };
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text }),
  });
  return { ok: res.ok };
}
