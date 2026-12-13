import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import router, { parseIntent, answerQuery } from './queryWebhook.js';
import type { query } from '../database/index.js';

test('Vietnamese intent distinguishes expired registration and song nung', () => {
  assert.deepEqual(parseIntent('Xe nào đã hết hạn đăng kiểm?'), { type: 'expiry', column: 'registration_expiry_date', period: 'expired', all: false });
  assert.deepEqual(parseIntent('xe sắp hết 성능'), { type: 'expiry', column: 'song_nung_expiry_date', period: 'upcoming', all: false });
  assert.deepEqual(parseIntent('xóa xe'), { type: 'help' });
});

test('specific vehicle routing takes precedence over expiry lists', async () => {
  const samples = [
    ['Hạn đăng kiểm xe Grandeur 4482?', { type: 'vehicle_suffix', suffix: '4482', name: 'Grandeur' }],
    ['Hạn song nưng xe 4482?', { type: 'vehicle_suffix', suffix: '4482' }],
    ['Kiểm tra hạn xe 4482.', { type: 'vehicle_suffix', suffix: '4482' }],
    ['Xe nào hết hạn đăng kiểm?', { type: 'expiry', column: 'registration_expiry_date', period: 'expired', all: false }],
    ['Xe nào hết hạn song nưng?', { type: 'expiry', column: 'song_nung_expiry_date', period: 'expired', all: false }],
    ['Xe nào sắp hết hạn đăng kiểm?', { type: 'expiry', column: 'registration_expiry_date', period: 'upcoming', all: false }],
  ] as const;
  for (const [text, expected] of samples) assert.deepEqual(parseIntent(text), expected);
  const calls: Array<{ sql: string; params?: any[] }> = [];
  const db = (async (sql: string, params?: any[]) => { calls.push({ sql, params }); return { rows: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', brand: 'Hyundai', model: 'Grandeur', plate: '12가4482', registration_expiry_date: '2026-12-01', song_nung_expiry_date: '2027-01-02' }] }; }) as unknown as typeof query;
  const answer = await answerQuery('Hạn đăng kiểm xe Grandeur 4482?', db);
  assert.match(answer.text, /Đăng kiểm: 01\/12\/2026/);
  assert.match(answer.text, /성능: 02\/01\/2027/);
  assert.deepEqual(calls[0].params, ['4482', '%Grandeur%']);
  assert.match(calls[0].sql, /right\(regexp_replace/);
  const missingDb = (async () => ({ rows: [] })) as unknown as typeof query;
  assert.match((await answerQuery('Hạn đăng kiểm xe 4482?', missingDb)).text, /Không tìm thấy/);
  const noDates = (async () => ({ rows: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] })) as unknown as typeof query;
  assert.match((await answerQuery('xe 4482', noDates)).text, /Đăng kiểm: Chưa cập nhật\n성능: Chưa cập nhật/);
});

test('expired list uses escaped HTML, Seoul dates, real totals and page navigation', async () => {
  const calls: Array<{ sql: string; params?: any[] }> = [];
  const db = (async (sql: string, params?: any[]) => {
    calls.push({ sql, params });
    if (sql.includes('count(*)')) return { rows: [{ total: 11 }] };
    return { rows: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', brand: '<Kia>', model: 'K&5', plate: '12가3456', expiry: '2026-12-01', days_overdue: 12 }] };
  }) as unknown as typeof query;
  const first = await answerQuery('xe quá hạn đăng kiểm', db);
  assert.match(first.text, /<b>📋 ĐĂNG KIỂM ĐÃ HẾT HẠN<\/b>/);
  assert.match(first.text, /<b>&lt;Kia&gt; K&amp;5 · 12가3456<\/b>/);
  assert.match(first.text, /01\/12\/2026/);
  assert.match(first.text, /Quá hạn 12 ngày/);
  assert.match(first.text, /Tổng: 11 xe · Trang 1\/2/);
  assert.doesNotMatch(first.text, /aaaaaaaa/);
  assert.equal(first.buttons?.at(-1)?.[0].callback_data, 'exp:r:e:0:2');
  assert.match(calls[0].sql, /status <> 'sold'/);
  assert.match(calls[1].sql, /ORDER BY registration_expiry_date ASC/);
  await answerQuery('', db, 'exp:r:e:0:2');
  assert.deepEqual(calls.at(-1)?.params, [10]);
});

test('duplicate matches provide disambiguation buttons without displayed identifiers', async () => {
  const db = (async () => ({ rows: [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', brand: 'Kia', plate: '1234' },
    { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', brand: 'Kia', plate: '1234' },
  ] })) as unknown as typeof query;
  const answer = await answerQuery('xe Kia', db);
  assert.match(answer.text, /NHIỀU XE PHÙ HỢP/);
  assert.doesNotMatch(answer.text, /aaaaaaaa|bbbbbbbb/);
  assert.equal(answer.buttons?.length, 2);
  const suffixAnswer = await answerQuery('Hạn song nưng xe 1234?', db);
  assert.match(suffixAnswer.text, /NHIỀU XE PHÙ HỢP/);
  assert.equal(suffixAnswer.buttons?.length, 2);
});

test('webhook authenticates group and private messages and uses HTML', async () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = 'test-secret';
  process.env.TELEGRAM_HUB_CHAT_ID = '-10012345';
  process.env.TELEGRAM_HUB_BOT_TOKEN = 'test-token';
  process.env.TELEGRAM_QUERY_ALLOWED_USER_ID = '123456789';
  const app = express(); app.use(express.json(), router);
  const server = app.listen(0); await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const nativeFetch = globalThis.fetch; const sent: any[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    if (String(input).startsWith('https://api.telegram.org/')) { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }
    return nativeFetch(input, init);
  }) as typeof fetch;
  const post = (secret: string, user: number, chat: number, type = 'supergroup') => nativeFetch(`http://127.0.0.1:${address.port}/api/telegram/webhook`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({ message: { message_id: 5, from: { id: user, is_bot: false }, chat: { id: chat, type }, text: '/help' } }),
  });
  try {
    assert.equal((await post('wrong', 123456789, -10012345)).status, 401);
    assert.equal((await post('test-secret', 1, -10012345)).status, 200);
    assert.equal(sent.length, 0);
    assert.equal((await post('test-secret', 123456789, 123456789, 'private')).status, 200);
    assert.equal(sent[0].parse_mode, 'HTML'); assert.equal(sent[0].chat_id, 123456789);
    const callback = await nativeFetch(`http://127.0.0.1:${address.port}/api/telegram/webhook`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' },
      body: JSON.stringify({ callback_query: { id: 'callback-test', from: { id: 123456789, is_bot: false }, data: 'invalid', message: { message_id: 5, chat: { id: 123456789, type: 'private' } } } }),
    });
    assert.equal(callback.status, 200); assert.equal(sent[1].parse_mode, 'HTML'); assert.equal(sent[1].message_id, 5);
    delete process.env.TELEGRAM_QUERY_ALLOWED_USER_ID;
    assert.equal((await post('test-secret', 123456789, -10012345)).status, 503);
  } finally {
    globalThis.fetch = nativeFetch; await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.TELEGRAM_WEBHOOK_SECRET; delete process.env.TELEGRAM_HUB_CHAT_ID;
    delete process.env.TELEGRAM_HUB_BOT_TOKEN; delete process.env.TELEGRAM_QUERY_ALLOWED_USER_ID;
  }
});
