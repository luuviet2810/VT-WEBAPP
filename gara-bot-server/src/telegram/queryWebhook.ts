import { Router } from 'express';
import { timingSafeEqual } from 'crypto';
import { query } from '../database/index.js';

const router = Router();
const help = 'Tra cứu: “xe 30A-12345”, “xe Hyundai”, “xe sắp hết đăng kiểm”, “xe quá hạn 성능” hoặc “có bao nhiêu xe”. Chọn hồ sơ bằng “chọn ID”. Sắp hết tính 30 ngày gồm hôm nay, theo giờ Hàn Quốc.';
type Intent = { type: 'vehicle'; plate: string } | { type: 'model'; name: string } | { type: 'select'; id: string } | { type: 'expiry'; column: 'registration_expiry_date' | 'song_nung_expiry_date'; period: 'expired' | 'upcoming' } | { type: 'count' } | { type: 'help' };

export function parseIntent(text: string): Intent {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const selection = normalized.match(/^(?:chon|select)\s+([a-z0-9-]{1,80})\s*$/);
  if (selection) return { type: 'select', id: selection[1] };
  const plate = text.toUpperCase().match(/(?:^|\s)(\d{2,3}[A-Z가-힣]{1,3}[- .]?\d{2,5}(?:[. -]\d{2,3})?)(?=$|\s|[?!,])/u)?.[1];
  if (plate) return { type: 'vehicle', plate: plate.replace(/[^A-Z0-9가-힣]/gu, '') };
  const period = /qua han|het han|da het|expired/.test(normalized) && !/sap het han/.test(normalized) ? 'expired' : 'upcoming';
  if (/dang kiem|dang ky/.test(normalized)) return { type: 'expiry', column: 'registration_expiry_date', period };
  if (/song nung/.test(normalized) || text.includes('성능')) return { type: 'expiry', column: 'song_nung_expiry_date', period };
  if (/bao nhieu|so luong|tong so/.test(normalized) && /xe/.test(normalized)) return { type: 'count' };
  const model = text.trim().match(/^(?:tìm|tim|tra cứu|tra cuu|xem)?\s*xe\s+(.+)$/i)?.[1]?.trim();
  if (model && model.length >= 2 && model.length <= 100) return { type: 'model', name: model };
  return { type: 'help' };
}

// Optional query function enables deterministic tests without a live database.
export async function answerQuery(text: string, db: typeof query = query): Promise<string> {
  const intent = parseIntent(text);
  if (intent.type === 'help') return help;
  if (intent.type === 'count') {
    const result = await db('SELECT count(*)::int AS count FROM vehicles');
    return `Tổng số hồ sơ xe: ${result.rows[0].count} (bao gồm mọi trạng thái).`;
  }
  if (intent.type === 'vehicle' || intent.type === 'model' || intent.type === 'select') {
    const where = intent.type === 'vehicle' ? "regexp_replace(upper(plate), '[^A-Z0-9가-힣]', '', 'g') = $1" : intent.type === 'select' ? 'id::text = $1' : "(brand ILIKE $1 ESCAPE '\\' OR model ILIKE $1 ESCAPE '\\')";
    const value = intent.type === 'vehicle' ? intent.plate : intent.type === 'select' ? intent.id : `%${intent.name.replace(/[\\%_]/g, '\\$&')}%`;
    // First retrieve only identifying data; expiration details are fetched only for a unique selection.
    const result = await db(`SELECT id, plate, brand, model, status FROM vehicles WHERE ${where} ORDER BY created_at DESC LIMIT 11`, [value]);
    if (!result.rows.length) return 'Không tìm thấy hồ sơ xe.';
    if (result.rows.length > 1) return `Có nhiều hồ sơ phù hợp, gửi “chọn ID” để xem chi tiết:\n${result.rows.slice(0, 10).map((v: any) => `• ${v.plate} — ${[v.brand, v.model].filter(Boolean).join(' ') || 'chưa có mẫu xe'} | trạng thái: ${v.status || 'không rõ'} | ID: ${v.id}`).join('\n')}${result.rows.length > 10 ? '\nCòn hồ sơ khác chưa hiển thị.' : ''}`;
    const details = await db('SELECT id, plate, brand, model, status, registration_expiry_date, song_nung_expiry_date FROM vehicles WHERE id::text = $1', [String(result.rows[0].id)]);
    const v = details.rows[0];
    if (!v) return 'Hồ sơ xe không còn tồn tại.';
    return `• ${v.plate} — ${[v.brand, v.model].filter(Boolean).join(' ') || 'chưa có mẫu xe'} | trạng thái: ${v.status || 'không rõ'} | ID: ${v.id}\nĐăng kiểm: ${v.registration_expiry_date || 'chưa có'}; song nung: ${v.song_nung_expiry_date || 'chưa có'}`;
  }
  const column = intent.column;
  const dateCondition = intent.period === 'expired' ? `${column} < (now() AT TIME ZONE 'Asia/Seoul')::date` : `${column} >= (now() AT TIME ZONE 'Asia/Seoul')::date AND ${column} < (now() AT TIME ZONE 'Asia/Seoul')::date + 30`;
  const result = await db(`SELECT id, plate, brand, model, ${column} AS expiry FROM vehicles WHERE ${dateCondition} ORDER BY ${column}, plate, id LIMIT 51`);
  const label = column === 'registration_expiry_date' ? 'đăng kiểm' : 'song nung';
  const periodLabel = intent.period === 'expired' ? 'đã quá hạn' : 'hết hạn trong 30 ngày tới (gồm hôm nay)';
  if (!result.rows.length) return `Không có hồ sơ xe ${periodLabel} ${label}.`;
  return `Hồ sơ xe ${periodLabel} ${label} (giờ Hàn Quốc; mọi trạng thái):\n${result.rows.slice(0, 50).map((v: any) => `• ${v.plate} — ${[v.brand, v.model].filter(Boolean).join(' ') || 'chưa có mẫu xe'} | ${v.expiry} | ID: ${v.id}`).join('\n')}${result.rows.length > 50 ? '\nCòn kết quả chưa hiển thị.' : ''}`;
}

function env(name: string): string {
  try { return (globalThis as any).Deno?.env?.get?.(name) ?? process.env[name] ?? ''; } catch { return process.env[name] ?? ''; }
}

router.post('/api/telegram/webhook', async (req, res) => {
  const secret = env('TELEGRAM_WEBHOOK_SECRET');
  const chatId = env('TELEGRAM_HUB_CHAT_ID').trim();
  const token = env('TELEGRAM_HUB_BOT_TOKEN').trim();
  const allowedUserId = env('TELEGRAM_QUERY_ALLOWED_USER_ID').trim();
  if (!secret || !/^-[0-9]+$/.test(chatId) || !token || !/^[1-9][0-9]*$/.test(allowedUserId)) return res.status(503).json({ ok: false });
  const supplied = req.get('X-Telegram-Bot-Api-Secret-Token') || '';
  const expectedBytes = new TextEncoder().encode(secret);
  const suppliedBytes = new TextEncoder().encode(supplied);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) return res.status(401).json({ ok: false });
  const message = req.body?.message;
  const privateChat = message?.chat?.type === 'private' && String(message.chat.id) === allowedUserId;
  const authorizedGroup = ['group', 'supergroup'].includes(message?.chat?.type) && String(message.chat.id) === chatId;
  if (!message || String(message.from?.id) !== allowedUserId || message.from?.is_bot !== false || (!privateChat && !authorizedGroup) || typeof message.text !== 'string' || !message.text.trim()) return res.json({ ok: true });
  try {
    const answer = await answerQuery(message.text.slice(0, 1000));
    const text = answer.length > 4000 ? `${answer.slice(0, 3960)}\nDanh sách đã được rút gọn.` : answer;
    const payload: Record<string, unknown> = { chat_id: message.chat.id, text, reply_to_message_id: message.message_id };
    if (Number.isSafeInteger(message.message_thread_id) && message.message_thread_id > 0) payload.message_thread_id = message.message_thread_id;
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10000) });
    if (!response.ok || !(await response.json() as any).ok) throw new Error('telegram_send_failed');
    return res.json({ ok: true });
  } catch {
    console.error('[telegram-query] request failed');
    return res.status(500).json({ ok: false });
  }
});

export default router;
