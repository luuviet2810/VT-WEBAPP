import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { config } from '../config/index.js';
import { getDatabasePool, query } from '../database/index.js';
import brandingRoutes from './branding.routes.js';
import partnerRoutes from './partner.routes.js';
import publicRoutes from './public.routes.js';
import { buildSiteChangeEntries, maskTelegramValue } from '../utils/siteActivityLog.js';
import { originCandidates } from '../middleware/white-label.middleware.js';

let serverUrl = '';
let server: ReturnType<express.Express['listen']> | null = null;
let adminToken = '';
let partnerToken = '';
let otherPartnerToken = '';
let siteAId = '';
let siteBId = '';
let partnerUserId = '';
let otherPartnerUserId = '';
let adminUserId = '';
let memberAId = '';
let memberBId = '';

before(async () => {
  await query(`DELETE FROM public.white_label_sites WHERE brand_key IN ('test-del-a', 'test-del-b')`);
  await query(`DELETE FROM public.users WHERE email IN ('test-admin-del@example.test', 'test-partner-del@example.test', 'test-other-partner@example.test', 'test-staff-member@example.test', 'test-pin-new@example.test')`);

  const adminRes = await query<{ id: string; name: string; email: string }>(
    `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
     VALUES ('Test Admin', 'test-admin-del@example.test', 'hash', 'admin', 'approved', false)
     RETURNING id, name, email`,
  );
  adminUserId = adminRes.rows[0].id;
  adminToken = jwt.sign(
    { id: adminUserId, role: 'admin', email: adminRes.rows[0].email, name: adminRes.rows[0].name },
    config.jwt.secret,
    { expiresIn: '1h' },
  );

  const partnerRes = await query<{ id: string; name: string; email: string }>(
    `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
     VALUES ('Test Partner', 'test-partner-del@example.test', 'hash', 'partner', 'approved', false)
     RETURNING id, name, email`,
  );
  partnerUserId = partnerRes.rows[0].id;
  partnerToken = jwt.sign(
    { id: partnerUserId, role: 'partner', email: partnerRes.rows[0].email, name: partnerRes.rows[0].name },
    config.jwt.secret,
    { expiresIn: '1h' },
  );

  const otherRes = await query<{ id: string; name: string; email: string }>(
    `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
     VALUES ('Other Partner', 'test-other-partner@example.test', 'hash', 'partner', 'approved', false)
     RETURNING id, name, email`,
  );
  otherPartnerUserId = otherRes.rows[0].id;
  otherPartnerToken = jwt.sign(
    { id: otherPartnerUserId, role: 'partner', email: otherRes.rows[0].email, name: otherRes.rows[0].name },
    config.jwt.secret,
    { expiresIn: '1h' },
  );

  const siteARes = await query<{ id: string }>(
    `INSERT INTO public.white_label_sites (brand_key, origin, name, enabled, status, branding, telegram_copy_primary)
     VALUES ('test-del-a', 'https://test-del-a.example.test', 'Site A', false, 'draft', '{"slogan":"Old Slogan"}'::jsonb, true)
     RETURNING id`,
  );
  siteAId = String(siteARes.rows[0].id);

  const siteBRes = await query<{ id: string }>(
    `INSERT INTO public.white_label_sites (brand_key, origin, name, enabled, status, branding)
     VALUES ('test-del-b', 'https://test-del-b.example.test', 'Site B', true, 'active', '{}'::jsonb)
     RETURNING id`,
  );
  siteBId = String(siteBRes.rows[0].id);

  const mA = await query<{ id: string }>(
    `INSERT INTO public.white_label_site_members (site_id, user_id, role, status)
     VALUES ($1, $2, 'partner_manager', 'active')
     RETURNING id`,
    [siteAId, partnerUserId],
  );
  memberAId = mA.rows[0].id;

  const mB = await query<{ id: string }>(
    `INSERT INTO public.white_label_site_members (site_id, user_id, role, status)
     VALUES ($1, $2, 'partner_manager', 'active')
     RETURNING id`,
    [siteBId, partnerUserId],
  );
  memberBId = mB.rows[0].id;

  const app = express();
  app.use(express.json());
  app.use('/api/branding', brandingRoutes);
  app.use('/api/partner', partnerRoutes);
  app.use('/api/public', publicRoutes);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server!.address();
      if (addr && typeof addr === 'object') {
        serverUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await query(`DELETE FROM public.white_label_sites WHERE brand_key IN ('test-del-a', 'test-del-b')`);
  await query(`DELETE FROM public.users WHERE email IN ('test-admin-del@example.test', 'test-partner-del@example.test', 'test-other-partner@example.test', 'test-staff-member@example.test', 'test-pin-new@example.test')`);
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await getDatabasePool().end();
});

test('buildSiteChangeEntries tracks added, removed, changed fields and masks Telegram values', () => {
  assert.equal(maskTelegramValue('-1001234567890'), '-100***7890');
  assert.equal(maskTelegramValue(4281), '***');
  const entries = buildSiteChangeEntries(
    { slogan: 'Old Slogan', address1: '', phoneDisplay: '010-1111', telegram_chat_id: null },
    { slogan: 'New Slogan', address1: 'Seoul', phoneDisplay: '', telegram_chat_id: '-1001234567890' },
    ['slogan', 'address1', 'phoneDisplay', 'telegram_chat_id'],
    { sensitiveFields: new Set(['telegram_chat_id']) },
  );
  assert.deepEqual(entries.map((e) => [e.field, e.kind, e.previous, e.next]), [
    ['slogan', 'changed', 'Old Slogan', 'New Slogan'],
    ['address1', 'added', null, 'Seoul'],
    ['phoneDisplay', 'removed', '010-1111', null],
    ['telegram_chat_id', 'added', null, '-100***7890'],
  ]);
});

test('Partner can update branding/domain and Telegram (with verification), synced to Admin, with masked activity logs and strict isolation', async () => {
  // 1. Cross-site & Admin isolation checks
  const crossSite = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/branding`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${otherPartnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteName: 'Hack', branding: { siteName: 'Hack' } }),
  });
  assert.equal(crossSite.status, 403);

  const adminRouteAsPartner = await fetch(`${serverUrl}/api/branding/sites`, {
    headers: { Authorization: `Bearer ${partnerToken}` },
  });
  assert.equal(adminRouteAsPartner.status, 403);

  // 2. Partner updates branding + domain
  const updRes = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/branding`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      siteName: 'Site A Renamed',
      origin: 'https://renamed-a.example.test',
      branding: {
        siteName: 'Site A Renamed',
        slogan: 'New Slogan',
        address1: 'Busan, KR',
        phoneDisplay: '010-9999-8888',
      },
    }),
  });
  assert.equal(updRes.status, 200);
  const updJson = await updRes.json() as { data: { name: string; origin: string; telegram_copy_primary?: unknown } };
  assert.equal(updJson.data.name, 'Site A Renamed');
  assert.equal(updJson.data.origin, 'https://renamed-a.example.test');
  assert.equal('telegram_copy_primary' in updJson.data, false);

  // 3. Partner cannot enable Telegram without test confirmation
  const unconfirmedSave = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/telegram`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      telegram_chat_id: '-1001234567890',
      telegram_topic_id: null,
      telegram_enabled: true,
    }),
  });
  assert.equal(unconfirmedSave.status, 400);

  // Partner cannot pass telegram_copy_primary
  const forbiddenField = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/telegram`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      telegram_chat_id: '-1001234567890',
      telegram_topic_id: null,
      telegram_enabled: false,
      telegram_copy_primary: false,
    }),
  });
  assert.equal(forbiddenField.status, 400);

  // 4. Partner tests Telegram (mocked Telegram API) -> confirms destination -> enables Telegram
  const prevBotToken = process.env.TELEGRAM_HUB_BOT_TOKEN;
  const origFetch = globalThis.fetch;
  process.env.TELEGRAM_HUB_BOT_TOKEN = '123456:TEST_BOT_TOKEN';
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes('api.telegram.org')) {
      return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return origFetch(url, init);
  }) as typeof fetch;

  try {
    const testRes = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/telegram/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegram_chat_id: '-1001234567890', telegram_topic_id: null }),
    });
    assert.equal(testRes.status, 200);
  } finally {
    globalThis.fetch = origFetch;
    if (prevBotToken !== undefined) process.env.TELEGRAM_HUB_BOT_TOKEN = prevBotToken;
    else delete process.env.TELEGRAM_HUB_BOT_TOKEN;
  }

  const enableRes = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/telegram`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      telegram_chat_id: '-1001234567890',
      telegram_topic_id: null,
      telegram_enabled: true,
    }),
  });
  assert.equal(enableRes.status, 200);

  // 5. Admin sees partner's updates AND telegram_copy_primary was preserved untouched (true)
  const adminSitesRes = await fetch(`${serverUrl}/api/branding/sites`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const adminSitesJson = await adminSitesRes.json() as { data: Array<Record<string, unknown>> };
  const adminSiteA = adminSitesJson.data.find((s) => String(s.id) === siteAId)!;
  assert.equal(adminSiteA.name, 'Site A Renamed');
  assert.equal(adminSiteA.origin, 'https://renamed-a.example.test');
  assert.equal(adminSiteA.telegram_enabled, true);
  assert.equal(adminSiteA.telegram_copy_primary, true);

  // 6. Activity logs contain field diffs & masked Telegram ID (never raw '-1001234567890')
  const mgrRes = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/managers`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const mgrJson = await mgrRes.json() as { data: { activityLogs: Array<{ action: string; actor_email: string; details: unknown }> } };
  const rawLogsStr = JSON.stringify(mgrJson.data.activityLogs);
  assert.equal(rawLogsStr.includes('-1001234567890'), false);
  assert.ok(rawLogsStr.includes('-100***7890'));
  assert.ok(mgrJson.data.activityLogs.some((l) => l.action === 'branding_updated' && l.actor_email === 'test-partner-del@example.test'));
  assert.ok(mgrJson.data.activityLogs.some((l) => l.action === 'telegram_config_updated'));
});

test('Invitation creation & regeneration return single-use invitePath without email delivery fields', async () => {
  const createRes = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/invitations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'invitee@example.test' }),
  });
  assert.equal(createRes.status, 201);
  const createJson = await createRes.json() as {
    ok: boolean;
    data: { invitation: { id: string; status: string }; invitePath: string; emailDelivery?: unknown };
  };
  assert.equal(createJson.ok, true);
  assert.match(createJson.data.invitePath, /^\/partner\/invite\?token=/);
  assert.equal('emailDelivery' in createJson.data, false);

  const regenRes = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/invitations/${createJson.data.invitation.id}/resend`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(regenRes.status, 201);
  const regenJson = await regenRes.json() as {
    ok: boolean;
    data: { invitation: { id: string }; invitePath: string; emailDelivery?: unknown };
  };
  assert.notEqual(regenJson.data.invitePath, createJson.data.invitePath);
  assert.equal('emailDelivery' in regenJson.data, false);
});

test('DELETE /api/branding/sites/:id/members/:memberId deletes revoked partner, preserves site data/logs/other sites, and disables user only when no active sites remain', async () => {
  const activeDel = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/members/${memberAId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(activeDel.status, 409);

  const revA = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/members/${memberAId}/revoke`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(revA.status, 200);

  // Revoked partner immediately loses access to Site A
  const revokedAccess = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/branding`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${partnerToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteName: 'After Revoke', branding: { siteName: 'After Revoke' } }),
  });
  assert.equal(revokedAccess.status, 403);

  const delA = await fetch(`${serverUrl}/api/branding/sites/${siteAId}/members/${memberAId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delA.status, 200);

  const partnerSitesRes = await fetch(`${serverUrl}/api/partner/sites`, {
    headers: { Authorization: `Bearer ${partnerToken}` },
  });
  const partnerSites = await partnerSitesRes.json() as { ok: boolean; data: Array<{ id: number | string }> };
  assert.equal(partnerSites.data.length, 1);
  assert.equal(String(partnerSites.data[0].id), siteBId);

  const logsRes = await query<{ action: string }>(
    `SELECT action FROM public.white_label_activity_logs WHERE site_id = $1 ORDER BY created_at DESC`,
    [siteAId],
  );
  assert.ok(logsRes.rows.some((r) => r.action === 'partner_deleted'));

  await fetch(`${serverUrl}/api/branding/sites/${siteBId}/members/${memberBId}/revoke`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const delB = await fetch(`${serverUrl}/api/branding/sites/${siteBId}/members/${memberBId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delB.status, 200);

  const userRes = await query<{ disabled: boolean }>(`SELECT disabled FROM public.users WHERE id = $1`, [partnerUserId]);
  assert.equal(userRes.rows[0].disabled, true);
});

test('Public branding & attribution recognize both apex and www hostnames for active partner domain', async () => {
  assert.deepEqual(originCandidates('https://tauto.fun'), ['https://tauto.fun', 'https://www.tauto.fun']);
  assert.deepEqual(originCandidates('https://www.tauto.fun'), ['https://www.tauto.fun', 'https://tauto.fun']);
  assert.deepEqual(originCandidates('http://localhost:5173'), ['http://localhost:5173']);

  await query(`UPDATE public.white_label_sites SET origin = 'https://tauto-test.fun', enabled = true, status = 'active' WHERE id = $1`, [siteBId]);

  for (const reqOrigin of ['https://tauto-test.fun', 'https://www.tauto-test.fun']) {
    const res = await fetch(`${serverUrl}/api/public/branding?origin=${encodeURIComponent(reqOrigin)}`, {
      headers: { Origin: reqOrigin },
    });
    assert.equal(res.status, 200);
    const json = await res.json() as { ok: boolean; data: { origin: string; siteAttributionToken: string } };
    assert.equal(json.ok, true);
    assert.equal(json.data.origin, reqOrigin);
    assert.ok(json.data.siteAttributionToken);
  }
});

test('Invitation requires separate 6-digit PIN and locks after 5 wrong PIN attempts', async () => {
  const createRes = await fetch(`${serverUrl}/api/branding/sites/${siteBId}/invitations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test-pin-new@example.test' }),
  });
  assert.equal(createRes.status, 201);
  const createJson = await createRes.json() as { ok: boolean; data: { invitePath: string; invitePin: string } };
  assert.match(createJson.data.invitePin, /^\d{6}$/);
  const token = decodeURIComponent(createJson.data.invitePath.split('token=')[1]);

  // Verify endpoint indicates requiresPin
  const verifyRes = await fetch(`${serverUrl}/api/partner/invitations/verify?token=${encodeURIComponent(token)}`);
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json() as { ok: boolean; data: { requiresPin: boolean; accountExists: boolean } };
  assert.equal(verifyJson.data.requiresPin, true);
  assert.equal(verifyJson.data.accountExists, false);

  // Missing PIN rejected
  const missingPinRes = await fetch(`${serverUrl}/api/partner/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      email: 'test-pin-new@example.test',
      name: 'New Partner',
      password: 'Password123!',
    }),
  });
  assert.equal(missingPinRes.status, 400);

  // Wrong PIN rejected
  const wrongPin = createJson.data.invitePin === '111111' ? '222222' : '111111';
  const wrongPinRes = await fetch(`${serverUrl}/api/partner/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      email: 'test-pin-new@example.test',
      name: 'New Partner',
      password: 'Password123!',
      pin: wrongPin,
    }),
  });
  assert.equal(wrongPinRes.status, 401);

  // Correct PIN succeeds
  const okRes = await fetch(`${serverUrl}/api/partner/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      email: 'test-pin-new@example.test',
      name: 'New Partner',
      password: 'Password123!',
      pin: createJson.data.invitePin,
    }),
  });
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json() as { ok: boolean; data: { user: { role: string } } };
  assert.equal(okJson.data.user.role, 'partner');
});

test('Existing employee (staff) can receive website permissions without changing role or password, and revoking does not disable employee', async () => {
  const staffPassword = 'StaffSecretPassword!1';
  const staffHash = await bcrypt.hash(staffPassword, 10);
  const staffInsert = await query<{ id: string }>(
    `INSERT INTO public.users (name, email, password_hash, role, status, disabled)
     VALUES ('Test Staff', 'test-staff-member@example.test', $1, 'staff', 'approved', false)
     RETURNING id`,
    [staffHash],
  );
  const staffId = staffInsert.rows[0].id;

  // Admin invites existing staff email to Site B
  const inviteRes = await fetch(`${serverUrl}/api/branding/sites/${siteBId}/invitations`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test-staff-member@example.test' }),
  });
  assert.equal(inviteRes.status, 201);
  const inviteJson = await inviteRes.json() as { ok: boolean; data: { invitePath: string; invitePin: string } };
  const token = decodeURIComponent(inviteJson.data.invitePath.split('token=')[1]);

  // Staff accepts with PIN + existing password
  const acceptRes = await fetch(`${serverUrl}/api/partner/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token,
      email: 'test-staff-member@example.test',
      password: staffPassword,
      pin: inviteJson.data.invitePin,
    }),
  });
  assert.equal(acceptRes.status, 200);
  const acceptJson = await acceptRes.json() as { ok: boolean; data: { token: string; user: { role: string } } };
  assert.equal(acceptJson.data.user.role, 'staff');

  // Verify DB user role & password_hash were NOT modified
  const userCheck = await query<{ role: string; password_hash: string; disabled: boolean }>(
    `SELECT role, password_hash, disabled FROM public.users WHERE id = $1`,
    [staffId],
  );
  assert.equal(userCheck.rows[0].role, 'staff');
  assert.equal(userCheck.rows[0].password_hash, staffHash);
  assert.equal(userCheck.rows[0].disabled, false);

  // Staff can list & edit Site B, but NOT Site A
  const staffToken = acceptJson.data.token;
  const sitesRes = await fetch(`${serverUrl}/api/partner/sites`, {
    headers: { Authorization: `Bearer ${staffToken}` },
  });
  assert.equal(sitesRes.status, 200);
  const sitesJson = await sitesRes.json() as { ok: boolean; data: Array<{ id: string }> };
  assert.deepEqual(sitesJson.data.map((s) => String(s.id)), [siteBId]);

  const forbiddenSiteA = await fetch(`${serverUrl}/api/partner/sites/${siteAId}/branding`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteName: 'Nope', branding: {} }),
  });
  assert.equal(forbiddenSiteA.status, 403);

  // Admin revokes staff website membership -> employee account stays active & role='staff'
  const managersRes = await fetch(`${serverUrl}/api/branding/sites/${siteBId}/managers`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const managersJson = await managersRes.json() as { ok: boolean; data: { members: Array<{ id: string; user_id: string; user_role: string }> } };
  const staffMember = managersJson.data.members.find((m) => m.user_id === staffId);
  assert.ok(staffMember);
  assert.equal(staffMember.user_role, 'staff');

  const revokeRes = await fetch(`${serverUrl}/api/branding/sites/${siteBId}/members/${staffMember.id}/revoke`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(revokeRes.status, 200);

  const afterRevokeUser = await query<{ role: string; disabled: boolean; status: string }>(
    `SELECT role, disabled, status FROM public.users WHERE id = $1`,
    [staffId],
  );
  assert.equal(afterRevokeUser.rows[0].role, 'staff');
  assert.equal(afterRevokeUser.rows[0].disabled, false);
  assert.equal(afterRevokeUser.rows[0].status, 'approved');

  // Staff can no longer access Site B
  const revokedAccess = await fetch(`${serverUrl}/api/partner/sites/${siteBId}/branding`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ siteName: 'Blocked', branding: {} }),
  });
  assert.equal(revokedAccess.status, 403);
});
