import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { query, getDatabasePool } from '../database/index.js';
import publicRoutes from '../routes/public.routes.js';
import brandingRoutes from '../routes/branding.routes.js';
import vehicleRequestsRoutes from '../routes/vehicleRequests.routes.js';
import { processOutboxOnce } from './notificationWorker.js';
import type { TelegramSendMessageInput, TelegramTransport } from './types.js';

function startTestApp(): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use('/api/public', publicRoutes);
  app.use('/api/branding', brandingRoutes);
  app.use('/api/vehicle-requests', vehicleRequestsRoutes);

  return new Promise((resolve) => {
    const server = createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('per-website Telegram routing, attribution security, test notification, copy-primary, and Admin filter', async () => {
  const { server, baseUrl } = await startTestApp();
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const adminEmail = `tg_admin_${suffix}@vtauto.test`;
  const partnerEmail = `tg_partner_${suffix}@tauto.test`;
  let adminId = '';
  let partnerId = '';
  let siteAId = '';
  let siteBId = '';
  const createdRequestIds: string[] = [];

  const prevHub = process.env.ENABLE_TELEGRAM_NOTIFICATION_HUB;
  const prevToken = process.env.TELEGRAM_HUB_BOT_TOKEN;
  const prevChatId = process.env.TELEGRAM_HUB_CHAT_ID;
  const prevTopicCustomers = process.env.TELEGRAM_TOPIC_CUSTOMERS;
  const prevTopicVehicles = process.env.TELEGRAM_TOPIC_VEHICLES;
  const prevTopicStaff = process.env.TELEGRAM_TOPIC_STAFF;
  const prevTopicReminders = process.env.TELEGRAM_TOPIC_REMINDERS;
  const prevTopicReports = process.env.TELEGRAM_TOPIC_REPORTS;
  const prevLegacyOrigin = process.env.VT_LEGACY_PUBLIC_ORIGIN;
  const prevTrustHops = process.env.PUBLIC_TRUST_PROXY_HOPS;
  const originalFetch = globalThis.fetch;

  try {
    process.env.PUBLIC_TRUST_PROXY_HOPS = '1';
    process.env.ENABLE_TELEGRAM_NOTIFICATION_HUB = 'true';
    process.env.TELEGRAM_HUB_BOT_TOKEN = '123456789:TEST_BOT_TOKEN_DO_NOT_LEAK_ABCDEFGH';
    process.env.TELEGRAM_HUB_CHAT_ID = '-1009990001111';
    process.env.TELEGRAM_TOPIC_CUSTOMERS = '22';
    process.env.TELEGRAM_TOPIC_VEHICLES = '11';
    process.env.TELEGRAM_TOPIC_STAFF = '33';
    process.env.TELEGRAM_TOPIC_REMINDERS = '44';
    process.env.TELEGRAM_TOPIC_REPORTS = '55';
    process.env.VT_LEGACY_PUBLIC_ORIGIN = 'https://vtautocustomer.vercel.app';

    const adminRes = await query<{ id: string }>(
      `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
       VALUES ('TG Admin', $1, 'hash', 'admin', 'approved', false)
       RETURNING id`,
      [adminEmail],
    );
    adminId = adminRes.rows[0].id;

    const partnerRes = await query<{ id: string }>(
      `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
       VALUES ('TG Partner', $1, 'hash', 'partner', 'approved', false)
       RETURNING id`,
      [partnerEmail],
    );
    partnerId = partnerRes.rows[0].id;

    const jwtSecret = process.env.JWT_SECRET || 'test-secret-1234567890';
    const adminJwt = jwt.sign({ id: adminId, email: adminEmail, role: 'admin' }, jwtSecret, { expiresIn: '1h' });
    const partnerJwt = jwt.sign({ id: partnerId, email: partnerEmail, role: 'partner' }, jwtSecret, { expiresIn: '1h' });

    const sAOrigin = `https://tauto-${suffix}.example.com`;
    const sBOrigin = `https://partnerb-${suffix}.example.com`;

    const sARes = await query<{ id: string }>(
      `INSERT INTO public.white_label_sites (brand_key, origin, name, enabled, status, branding)
       VALUES ($1, $2, 'T-auto', true, 'active', '{"siteName":"T-auto"}'::jsonb)
       RETURNING id`,
      [`tauto_${suffix}`, sAOrigin],
    );
    siteAId = String(sARes.rows[0].id);

    const sBRes = await query<{ id: string }>(
      `INSERT INTO public.white_label_sites (brand_key, origin, name, enabled, status, branding)
       VALUES ($1, $2, 'Partner B', true, 'active', '{"siteName":"Partner B"}'::jsonb)
       RETURNING id`,
      [`partnerb_${suffix}`, sBOrigin],
    );
    siteBId = String(sBRes.rows[0].id);

    // 1. Public branding returns carRequestEnabled=true + siteAttributionToken, NEVER telegram_* fields
    const brandingRes = await originalFetch(`${baseUrl}/api/public/branding?origin=${encodeURIComponent(sAOrigin)}`, {
      headers: { Origin: sAOrigin },
    });
    assert.equal(brandingRes.status, 200);
    const brandingJson = (await brandingRes.json()) as any;
    assert.equal(brandingJson.ok, true);
    assert.equal(brandingJson.data.carRequestEnabled, true);
    assert.equal(typeof brandingJson.data.siteAttributionToken, 'string');
    assert.equal('telegram_chat_id' in brandingJson.data, false);
    assert.equal('telegram_enabled' in brandingJson.data, false);
    assert.equal('telegram_confirmed_at' in brandingJson.data, false);
    const siteAToken = brandingJson.data.siteAttributionToken as string;

    // 2. Partner role is blocked from Admin Telegram settings endpoints
    const partnerForbiddenRes = await originalFetch(`${baseUrl}/api/branding/sites/${siteAId}/telegram`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${partnerJwt}` },
      body: JSON.stringify({
        telegram_chat_id: '-1007778889990',
        telegram_topic_id: null,
        telegram_enabled: false,
        telegram_copy_primary: false,
      }),
    });
    assert.equal(partnerForbiddenRes.status, 403);

    // 3. Cannot enable partner Telegram before test notification confirms destination
    const unconfirmedEnableRes = await originalFetch(`${baseUrl}/api/branding/sites/${siteAId}/telegram`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({
        telegram_chat_id: '-1007778889990',
        telegram_topic_id: null,
        telegram_enabled: true,
        telegram_copy_primary: false,
      }),
    });
    assert.equal(unconfirmedEnableRes.status, 400);
    const unconfirmedJson = (await unconfirmedEnableRes.json()) as any;
    assert.equal(unconfirmedJson.error, 'telegram_destination_unconfirmed');

    // 4. Test notification endpoint sends non-PII message and confirms destination
    const telegramApiCalls: Array<{ url: string; body: any }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://api.telegram.org/')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        telegramApiCalls.push({ url, body });
        return new Response(JSON.stringify({ ok: true, result: { message_id: 9001 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const testRes = await originalFetch(`${baseUrl}/api/branding/sites/${siteAId}/telegram/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({ telegram_chat_id: '-1007778889990', telegram_topic_id: null }),
    });
    assert.equal(testRes.status, 200);
    const testJson = (await testRes.json()) as any;
    assert.equal(testJson.ok, true);
    assert.equal(testJson.data.confirmed, true);
    assert.equal(telegramApiCalls.length, 1);
    assert.equal(telegramApiCalls[0].body.chat_id, -1007778889990);
    assert.match(telegramApiCalls[0].body.text, /KIỂM TRA KẾT NỐI TELEGRAM/);
    assert.match(telegramApiCalls[0].body.text, /T-auto/);

    // Enable T-auto Telegram (copy_primary = false)
    const enableRes = await originalFetch(`${baseUrl}/api/branding/sites/${siteAId}/telegram`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({
        telegram_chat_id: '-1007778889990',
        telegram_topic_id: null,
        telegram_enabled: true,
        telegram_copy_primary: false,
      }),
    });
    assert.equal(enableRes.status, 200);
    globalThis.fetch = originalFetch;

    // 5. Security checks on POST /api/public/vehicle-requests
    const validRequestBody = {
      seats: '4-5',
      brands: ['kia'],
      models: ['kia::K5'],
      budgetMinKrw: 10_000_000,
      budgetMaxKrw: 20_000_000,
      fuels: ['gasoline'],
      paymentMethod: 'cash',
      downPaymentKrw: null,
      otherNotes: 'Call after 18:00',
      fullName: 'Nguyen Van Test',
      visaType: 'E-7',
      needsCosigner: false,
      phoneRaw: '01012345678',
      consentAccepted: true,
      privacyNoticeVersion: 'v1',
      _hp: '',
    };

    // 5a. Forged partner origin without X-Site-Attribution -> 403
    const forgedNoToken = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sAOrigin,
        'Idempotency-Key': `forged-notoken-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(forgedNoToken.status, 403);

    // 5b. Site A attribution token sent from Site B origin -> 403 origin_mismatch
    const mismatchRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sBOrigin,
        'X-Site-Attribution': siteAToken,
        'Idempotency-Key': `mismatch-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(mismatchRes.status, 403);

    // 5c. Client attempting to inject siteId or telegramChatId -> 400
    const injectRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sAOrigin,
        'X-Site-Attribution': siteAToken,
        'Idempotency-Key': `inject-${suffix}`,
      },
      body: JSON.stringify({ ...validRequestBody, siteId: siteBId }),
    });
    assert.equal(injectRes.status, 400);

    // 5d. Preview credentials rejected -> 403
    const previewJwt = jwt.sign({ siteId: siteAId, scope: 'white-label-preview' }, jwtSecret, { expiresIn: '1h' });
    const previewRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://vtautocustomer.vercel.app',
        Authorization: `Bearer ${previewJwt}`,
        'Idempotency-Key': `preview-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(previewRes.status, 403);

    // 6. Submit T-auto request (should route ONLY to T-auto chatId -1007778889990 via immediate outbox flush)
    await query(`UPDATE public.notification_outbox SET status = 'skipped' WHERE status = 'pending'`);

    const tgCalls: Array<{ chat_id: number; message_thread_id?: number; text: string; reply_markup?: any }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://api.telegram.org/')) {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        tgCalls.push(body);
        return new Response(JSON.stringify({ ok: true, result: { message_id: 2000 + tgCalls.length } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const tAutoSubmitRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sAOrigin,
        'X-Site-Attribution': siteAToken,
        'X-Forwarded-For': `203.0.113.10`,
        'Idempotency-Key': `tauto-req-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(tAutoSubmitRes.status, 201);
    const tAutoSubmitJson = (await tAutoSubmitRes.json()) as any;
    const tAutoRequestId = tAutoSubmitJson.data.requestId as string;
    createdRequestIds.push(tAutoRequestId);

    assert.equal(tgCalls.length, 1);
    assert.equal(tgCalls[0].chat_id, -1007778889990);
    assert.equal(tgCalls[0].message_thread_id, undefined);
    assert.match(tgCalls[0].text, /Nguồn website.*T-auto/);
    assert.match(tgCalls[0].text, /Nguyen Van Test/);
    assert.match(tgCalls[0].text, /010-1234-5678/);
    assert.match(tgCalls[0].text, /E-7/);
    assert.match(tgCalls[0].text, /Call after 18:00/);
    assert.equal(tgCalls[0].reply_markup, undefined);

    // 7. Submit VT AUTO primary request (should route ONLY to VT AUTO hub chat -1009990001111 topic 22)
    tgCalls.splice(0, tgCalls.length);
    const vtSubmitRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://vtautocustomer.vercel.app',
        'X-Forwarded-For': `203.0.113.11`,
        'Idempotency-Key': `vtauto-req-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(vtSubmitRes.status, 201);
    const vtSubmitJson = (await vtSubmitRes.json()) as any;
    const vtRequestId = vtSubmitJson.data.requestId as string;
    createdRequestIds.push(vtRequestId);

    assert.equal(tgCalls.length, 1);
    assert.equal(tgCalls[0].chat_id, -1009990001111);
    assert.equal(tgCalls[0].message_thread_id, 22);
    assert.doesNotMatch(tgCalls[0].text, /Nguồn website/);
    assert.doesNotMatch(tgCalls[0].text, /Nguyen Van Test|010-1234-5678|01012345678|E-7|Call after 18:00/);
    assert.ok((tgCalls[0] as { reply_markup?: { inline_keyboard?: Array<Array<{ url?: string }>> } })?.reply_markup?.inline_keyboard?.[0]?.[0]?.url?.includes(`/khach-hang-tim-xe/${vtRequestId}`));

    // 8. Partner B has NO Telegram configured -> request is retained in DB, outbox skips, NEVER routes to VT AUTO
    const sBBrandingRes = await originalFetch(`${baseUrl}/api/public/branding?origin=${encodeURIComponent(sBOrigin)}`, {
      headers: { Origin: sBOrigin },
    });
    const sBToken = ((await sBBrandingRes.json()) as any).data.siteAttributionToken as string;

    tgCalls.splice(0, tgCalls.length);
    const sBSubmitRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sBOrigin,
        'X-Site-Attribution': sBToken,
        'X-Forwarded-For': `203.0.113.12`,
        'Idempotency-Key': `partnerb-req-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(sBSubmitRes.status, 201);
    const sBRequestId = ((await sBSubmitRes.json()) as any).data.requestId as string;
    createdRequestIds.push(sBRequestId);
    assert.equal(tgCalls.length, 0);

    const sBOutbox = await query<{ status: string; last_error_code: string }>(
      `SELECT status, last_error_code FROM public.notification_outbox WHERE entity_id = $1 LIMIT 1`,
      [sBRequestId],
    );
    assert.equal(sBOutbox.rows[0]?.status, 'skipped');
    assert.equal(sBOutbox.rows[0]?.last_error_code, 'partner_telegram_disabled');

    // 9. T-auto with telegram_copy_primary = true sends BOTH to T-auto AND VT AUTO hub
    await query(`UPDATE public.white_label_sites SET telegram_copy_primary = true WHERE id = $1`, [siteAId]);
    tgCalls.splice(0, tgCalls.length);
    const tAutoCopyRes = await originalFetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: sAOrigin,
        'X-Site-Attribution': siteAToken,
        'X-Forwarded-For': `203.0.113.13`,
        'Idempotency-Key': `tauto-copy-${suffix}`,
      },
      body: JSON.stringify(validRequestBody),
    });
    assert.equal(tAutoCopyRes.status, 201);
    const tAutoCopyId = ((await tAutoCopyRes.json()) as any).data.requestId as string;
    createdRequestIds.push(tAutoCopyId);

    assert.equal(tgCalls.length, 2);
    const chatIds = tgCalls.map((m) => m.chat_id).sort((a, b) => a - b);
    assert.deepEqual(chatIds, [-1009990001111, -1007778889990]);
    globalThis.fetch = originalFetch;

    // 10. Admin GET /api/vehicle-requests website filter & siteName
    const filterTautoRes = await originalFetch(`${baseUrl}/api/vehicle-requests?siteId=${siteAId}&limit=50`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(filterTautoRes.status, 200);
    const filterTautoJson = (await filterTautoRes.json()) as any;
    assert.ok(filterTautoJson.data.items.some((i: any) => i.id === tAutoRequestId && i.siteName === 'T-auto'));
    assert.ok(filterTautoJson.data.items.every((i: any) => i.siteId === siteAId));

    const filterVtRes = await originalFetch(`${baseUrl}/api/vehicle-requests?siteId=vt_auto&limit=50`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(filterVtRes.status, 200);
    const filterVtJson = (await filterVtRes.json()) as any;
    assert.ok(filterVtJson.data.items.some((i: any) => i.id === vtRequestId && i.siteName === 'VT AUTO'));
    assert.ok(filterVtJson.data.items.every((i: any) => i.siteId === null));

    // 11. Changing telegram_chat_id resets confirmation & disables telegram_enabled
    const changeChatRes = await originalFetch(`${baseUrl}/api/branding/sites/${siteAId}/telegram`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({
        telegram_chat_id: '-1001112223334',
        telegram_topic_id: null,
        telegram_enabled: false,
        telegram_copy_primary: false,
      }),
    });
    assert.equal(changeChatRes.status, 200);
    const changeChatJson = (await changeChatRes.json()) as any;
    assert.equal(changeChatJson.data.telegram_confirmed_at, null);
    assert.equal(changeChatJson.data.telegram_enabled, false);
    assert.equal(changeChatJson.data.telegram_last_status, 'untested');
  } finally {
    globalThis.fetch = originalFetch;
    if (prevHub === undefined) delete process.env.ENABLE_TELEGRAM_NOTIFICATION_HUB;
    else process.env.ENABLE_TELEGRAM_NOTIFICATION_HUB = prevHub;
    if (prevToken === undefined) delete process.env.TELEGRAM_HUB_BOT_TOKEN;
    else process.env.TELEGRAM_HUB_BOT_TOKEN = prevToken;
    if (prevChatId === undefined) delete process.env.TELEGRAM_HUB_CHAT_ID;
    else process.env.TELEGRAM_HUB_CHAT_ID = prevChatId;
    if (prevTopicCustomers === undefined) delete process.env.TELEGRAM_TOPIC_CUSTOMERS;
    else process.env.TELEGRAM_TOPIC_CUSTOMERS = prevTopicCustomers;
    if (prevTopicVehicles === undefined) delete process.env.TELEGRAM_TOPIC_VEHICLES;
    else process.env.TELEGRAM_TOPIC_VEHICLES = prevTopicVehicles;
    if (prevTopicStaff === undefined) delete process.env.TELEGRAM_TOPIC_STAFF;
    else process.env.TELEGRAM_TOPIC_STAFF = prevTopicStaff;
    if (prevTopicReminders === undefined) delete process.env.TELEGRAM_TOPIC_REMINDERS;
    else process.env.TELEGRAM_TOPIC_REMINDERS = prevTopicReminders;
    if (prevTopicReports === undefined) delete process.env.TELEGRAM_TOPIC_REPORTS;
    else process.env.TELEGRAM_TOPIC_REPORTS = prevTopicReports;
    if (prevLegacyOrigin === undefined) delete process.env.VT_LEGACY_PUBLIC_ORIGIN;
    else process.env.VT_LEGACY_PUBLIC_ORIGIN = prevLegacyOrigin;
    if (prevTrustHops === undefined) delete process.env.PUBLIC_TRUST_PROXY_HOPS;
    else process.env.PUBLIC_TRUST_PROXY_HOPS = prevTrustHops;

    if (createdRequestIds.length > 0) {
      await query(`DELETE FROM public.notification_outbox WHERE entity_id = ANY($1::text[])`, [createdRequestIds]).catch(() => {});
      await query(`DELETE FROM public.vehicle_requests WHERE id = ANY($1::uuid[])`, [createdRequestIds]).catch(() => {});
    }
    if (siteAId) await query(`DELETE FROM public.white_label_sites WHERE id = $1`, [siteAId]).catch(() => {});
    if (siteBId) await query(`DELETE FROM public.white_label_sites WHERE id = $1`, [siteBId]).catch(() => {});
    if (adminId || partnerId) {
      await query(`DELETE FROM public.users WHERE id = ANY($1::uuid[])`, [[adminId, partnerId].filter(Boolean)]).catch(() => {});
    }
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
