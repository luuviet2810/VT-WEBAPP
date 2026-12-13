import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import router, { parseIntent, answerQuery } from './queryWebhook.js';
import type { query } from '../database/index.js';

test('Vietnamese intents and normalized plates', () => {
  assert.deepEqual(parseIntent('Xe 30A-123.45 thế nào?'), { type: 'vehicle', plate: '30A12345' });
  assert.deepEqual(parseIntent('xe sắp hết đăng kiểm'), { type: 'expiry', column: 'registration_expiry_date', period: 'upcoming' });
  assert.deepEqual(parseIntent('Xe nào đã hết hạn đăng kiểm?'), { type: 'expiry', column: 'registration_expiry_date', period: 'expired' });
  assert.deepEqual(parseIntent('xe sap het song nung'), { type: 'expiry', column: 'song_nung_expiry_date', period: 'upcoming' });
  assert.deepEqual(parseIntent('xe quá hạn 성능'), { type: 'expiry', column: 'song_nung_expiry_date', period: 'expired' });
  assert.deepEqual(parseIntent('xe Hyundai'), { type: 'model', name: 'Hyundai' });
  assert.deepEqual(parseIntent('chọn abc-123'), { type: 'select', id: 'abc-123' });
  assert.deepEqual(parseIntent('có bao nhiêu xe'), { type: 'count' });
  assert.deepEqual(parseIntent('xóa xe'), { type: 'help' });
});

test('ambiguous searches do not fetch expiry details and selection does', async () => {
  const calls: string[] = [];
  const db = (async (sql: string) => {
    calls.push(sql);
    if (sql.includes('registration_expiry_date')) return { rows: [{ id: 'a', plate: '30A12345', registration_expiry_date: '2026-01-01' }] };
    return { rows: [{ id: 'a', plate: '30A12345' }, { id: 'b', plate: '30A12345' }] };
  }) as typeof query;
  const answer = await answerQuery('xe 30A12345', db);
  assert.match(answer, /chọn ID/);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0], /expiry_date/);
  const selectedDb = (async (sql: string) => {
    calls.push(sql);
    return { rows: [sql.includes('expiry_date') ? { id: 'a', plate: '30A12345', registration_expiry_date: '2026-01-01' } : { id: 'a' }] };
  }) as typeof query;
  assert.match(await answerQuery('chọn a', selectedDb), /2026-01-01/);
});

test('expiry SQL distinguishes past and upcoming in Seoul time', async () => {
  const calls: string[] = [];
  const db = (async (sql: string) => { calls.push(sql); return { rows: [] }; }) as unknown as typeof query;
  await answerQuery('xe quá hạn 성능', db);
  await answerQuery('xe sắp hết 성능', db);
  assert.match(calls[0], /Asia\/Seoul/);
  assert.doesNotMatch(calls[0], /\+ 30/);
  assert.match(calls[1], /Asia\/Seoul/);
  assert.match(calls[1], /\+ 30/);
});

test('webhook fails closed and only answers the authorized sender in configured chat', async () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = 'test-secret';
  process.env.TELEGRAM_HUB_CHAT_ID = '-10012345';
  process.env.TELEGRAM_HUB_BOT_TOKEN = 'test-token';
  process.env.TELEGRAM_QUERY_ALLOWED_USER_ID = '123456789';
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const nativeFetch = globalThis.fetch;
  let sent: any[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    if (String(input).startsWith('https://api.telegram.org/')) {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return nativeFetch(input, init);
  }) as typeof fetch;
  const post = (secret: string, user: number, chat: number, type = 'supergroup') => nativeFetch(`http://127.0.0.1:${address.port}/api/telegram/webhook`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({ message: { message_id: 5, message_thread_id: 17, from: { id: user, is_bot: false }, chat: { id: chat, type }, text: '/help' } }),
  });
  try {
    assert.equal((await post('wrong', 123456789, -10012345)).status, 401);
    assert.equal((await post('test-secret', 1, -10012345)).status, 200);
    assert.equal((await post('test-secret', 123456789, -100999)).status, 200);
    assert.equal(sent.length, 0);
    assert.equal((await post('test-secret', 123456789, -10012345)).status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].message_thread_id, 17);
    assert.equal((await post('test-secret', 123456789, 123456789, 'private')).status, 200);
    assert.equal(sent.length, 2);
    assert.equal(sent[1].chat_id, 123456789);
    assert.equal((await post('test-secret', 1, 1, 'private')).status, 200);
    assert.equal((await post('test-secret', 123456789, 777, 'private')).status, 200);
    assert.equal(sent.length, 2);
    delete process.env.TELEGRAM_QUERY_ALLOWED_USER_ID;
    assert.equal((await post('test-secret', 123456789, -10012345)).status, 503);
    process.env.TELEGRAM_QUERY_ALLOWED_USER_ID = '123456789';
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    assert.equal((await post('test-secret', 123456789, -10012345)).status, 503);
  } finally {
    globalThis.fetch = nativeFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.TELEGRAM_HUB_CHAT_ID;
    delete process.env.TELEGRAM_HUB_BOT_TOKEN;
    delete process.env.TELEGRAM_QUERY_ALLOWED_USER_ID;
  }
});
