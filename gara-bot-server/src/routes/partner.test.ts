import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import express from 'express';
import jwt from 'jsonwebtoken';
import { requireAdmin, requireStaffOrAdmin } from '../middleware/rbac.middleware.js';
import partnerRoutes, { createRequirePartnerSiteAccess, requirePartnerSiteAccess } from './partner.routes.js';
import brandingRoutes from './branding.routes.js';
import previewRoutes from './preview.routes.js';
import { query } from '../database/index.js';
import { config } from '../config/index.js';

function mockRes() {
  const res: Record<string, unknown> = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload: unknown) => {
    res.body = payload;
    return res;
  };
  return res as unknown as express.Response & { statusCode: number; body: unknown };
}

test('RBAC middleware blocks partner role from admin and staff endpoints', () => {
  for (const guard of [requireAdmin, requireStaffOrAdmin]) {
    const res = mockRes();
    let nextCalled = false;
    guard(
      { user: { id: 'p1', name: 'Partner', email: 'p@test.local', role: 'partner', status: 'approved', disabled: false } } as unknown as express.Request,
      res,
      () => { nextCalled = true; },
    );
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  }
});

test('requirePartnerSiteAccess rejects unauthenticated, non-partner/unauthorized roles, and invalid siteId while allowing active staff membership', async () => {
  {
    const res = mockRes();
    await requirePartnerSiteAccess({ params: { siteId: '1' } } as unknown as express.Request, res, () => {});
    assert.equal(res.statusCode, 401);
  }
  {
    const res = mockRes();
    let nextCalled = false;
    await requirePartnerSiteAccess(
      {
        user: { id: '1', name: 'SuperAdmin', email: 'admin@test.local', role: 'admin', status: 'approved', disabled: false },
        params: { siteId: '1' },
      } as unknown as express.Request,
      res,
      () => { nextCalled = true; },
    );
    assert.equal(nextCalled, true);
  }
  {
    const res = mockRes();
    await requirePartnerSiteAccess(
      {
        user: { id: '2', name: 'Guest', email: 'g@test.local', role: 'guest' as unknown as 'partner', status: 'approved', disabled: false },
        params: { siteId: '1' },
      } as unknown as express.Request,
      res,
      () => {},
    );
    assert.equal(res.statusCode, 403);
  }
  {
    const deniedGuard = createRequirePartnerSiteAccess((async () => ({ rows: [] })) as unknown as typeof query);
    const res = mockRes();
    let nextCalled = false;
    await deniedGuard(
      {
        user: { id: 'staff-1', name: 'Staff', email: 's@test.local', role: 'staff', status: 'approved', disabled: false },
        params: { siteId: '1' },
      } as unknown as express.Request,
      res,
      () => { nextCalled = true; },
    );
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
  }
  {
    const allowedGuard = createRequirePartnerSiteAccess((async () => ({ rows: [{ id: 'm1' }] })) as unknown as typeof query);
    const res = mockRes();
    let nextCalled = false;
    await allowedGuard(
      {
        user: { id: 'staff-1', name: 'Staff', email: 's@test.local', role: 'staff', status: 'approved', disabled: false },
        params: { siteId: '1' },
      } as unknown as express.Request,
      res,
      () => { nextCalled = true; },
    );
    assert.equal(nextCalled, true);
  }
  {
    const res = mockRes();
    await requirePartnerSiteAccess(
      {
        user: { id: '1', name: 'Partner', email: 'p@test.local', role: 'partner', status: 'approved', disabled: false },
        params: { siteId: 'not-a-number' },
      } as unknown as express.Request,
      res,
      () => {},
    );
    assert.equal(res.statusCode, 400);
  }
});

const runIntegration = Boolean(process.env.DATABASE_URL && process.env.JWT_SECRET);

test('Partner self-service end-to-end security: invites, IDOR, token reuse, expiry, revocation', { skip: !runIntegration }, async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/branding', brandingRoutes);
  app.use('/api/partner', partnerRoutes);
  app.use('/api/preview', previewRoutes);
  app.get('/api/internal-check', (req, res, next) => {
    const auth = req.get('authorization')?.slice(7) || '';
    req.user = jwt.verify(auth, config.jwt.secret) as express.Request['user'];
    next();
  }, requireStaffOrAdmin, (_req, res) => res.json({ ok: true }));

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;

  const adminId = randomUUID();
  const adminEmail = 'admin-partner-suite@test.local';
  const partnerEmail = `partner-a-${Date.now()}@test.local`;
  const partnerBEmail = `partner-b-${Date.now()}@test.local`;
  let siteAId = '';
  let siteBId = '';

  try {
    await query(
      `INSERT INTO public.users (id, name, email, password_hash, role, status, disabled)
       VALUES ($1, 'Suite Admin', $2, 'hash', 'admin', 'approved', false)
       ON CONFLICT (id) DO NOTHING`,
      [adminId, adminEmail],
    );
    const adminToken = jwt.sign(
      { id: adminId, email: adminEmail, name: 'Suite Admin', role: 'admin' },
      config.jwt.secret,
      { expiresIn: '1h' },
    );

    const sA = await query<{ id: string }>(
      `INSERT INTO public.white_label_sites (brand_key, name, status, branding)
       VALUES ($1, 'Partner Site A', 'draft', '{"siteName":"Partner Site A"}'::jsonb)
       RETURNING id`,
      [`suite_a_${Date.now()}`],
    );
    siteAId = String(sA.rows[0].id);

    const sB = await query<{ id: string }>(
      `INSERT INTO public.white_label_sites (brand_key, name, status, branding)
       VALUES ($1, 'Partner Site B', 'draft', '{"siteName":"Partner Site B"}'::jsonb)
       RETURNING id`,
      [`suite_b_${Date.now()}`],
    );
    siteBId = String(sB.rows[0].id);

    // 1. Admin cannot invite an existing admin email
    const inviteAdminRes = await fetch(`${base}/api/branding/sites/${siteAId}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: adminEmail }),
    });
    assert.equal(inviteAdminRes.status, 409);

    // 2. Admin creates one-time invitation for Partner A -> Site A, then resends it
    const inviteRes = await fetch(`${base}/api/branding/sites/${siteAId}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: partnerEmail }),
    });
    assert.equal(inviteRes.status, 201);
    const inviteJson = await inviteRes.json() as { data: { invitation: { id: string }; invitePath: string } };
    const staleToken = new URL(`http://local${inviteJson.data.invitePath}`).searchParams.get('token')!;
    assert.ok(staleToken && staleToken.length >= 32);

    const resendRes = await fetch(`${base}/api/branding/sites/${siteAId}/invitations/${inviteJson.data.invitation.id}/resend`, {
      method: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(resendRes.status, 201);
    const resendJson = await resendRes.json() as { data: { invitation: { id: string }; invitePath: string } };
    const rawToken = new URL(`http://local${resendJson.data.invitePath}`).searchParams.get('token')!;
    assert.ok(rawToken && rawToken !== staleToken);
    assert.equal((await fetch(`${base}/api/partner/invitations/verify?token=${encodeURIComponent(staleToken)}`)).status, 410);

    // Verify DB stores only SHA-256 hash, not raw token
    const invRow = await query<{ token_hash: string }>(
      'SELECT token_hash FROM public.white_label_invitations WHERE id = $1',
      [resendJson.data.invitation.id],
    );
    assert.equal(invRow.rows[0].token_hash, createHash('sha256').update(rawToken).digest('hex'));

    // 3. Verify endpoint succeeds
    const verifyRes = await fetch(`${base}/api/partner/invitations/verify?token=${encodeURIComponent(rawToken)}`);
    assert.equal(verifyRes.status, 200);

    // 4. Mismatched email cannot accept
    const wrongEmailAccept = await fetch(`${base}/api/partner/invitations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: rawToken, email: partnerBEmail, name: 'Wrong', password: 'Password123!' }),
    });
    assert.equal(wrongEmailAccept.status, 400);

    // 5. Partner A accepts invitation
    const acceptRes = await fetch(`${base}/api/partner/invitations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: rawToken, email: partnerEmail, name: 'Partner A', password: 'Password123!' }),
    });
    assert.equal(acceptRes.status, 200);
    const acceptJson = await acceptRes.json() as { data: { token: string; user: { id: string; role: string } } };
    assert.equal(acceptJson.data.user.role, 'partner');
    const partnerToken = acceptJson.data.token;

    // 6. Token reuse is rejected
    const reuseRes = await fetch(`${base}/api/partner/invitations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: rawToken, email: partnerEmail, name: 'Partner A', password: 'Password123!' }),
    });
    assert.equal(reuseRes.status, 400);

    // 7. Partner A sees ONLY Site A in /api/partner/sites
    const sitesRes = await fetch(`${base}/api/partner/sites`, {
      headers: { authorization: `Bearer ${partnerToken}` },
    });
    assert.equal(sitesRes.status, 200);
    const sitesJson = await sitesRes.json() as { data: Array<{ id: string }> };
    assert.deepEqual(sitesJson.data.map(s => String(s.id)), [siteAId]);

    // 8. Cross-tenant IDOR: Partner A cannot edit, upload, or preview Site B
    const idorEdit = await fetch(`${base}/api/partner/sites/${siteBId}/branding`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ siteName: 'Hacked', branding: { siteName: 'Hacked' } }),
    });
    assert.equal(idorEdit.status, 403);

    const idorPreview = await fetch(`${base}/api/partner/sites/${siteBId}/preview-token`, {
      method: 'POST',
      headers: { authorization: `Bearer ${partnerToken}` },
    });
    assert.equal(idorPreview.status, 403);

    // 9. Partner A cannot access Admin branding routes or internal staff/admin routes
    assert.equal(
      (await fetch(`${base}/api/branding/sites`, { headers: { authorization: `Bearer ${partnerToken}` } })).status,
      403,
    );
    assert.equal(
      (await fetch(`${base}/api/internal-check`, { headers: { authorization: `Bearer ${partnerToken}` } })).status,
      403,
    );

    // 10. Partner A cannot inject origin/status/brand_key
    const forbiddenFieldRes = await fetch(`${base}/api/partner/sites/${siteAId}/branding`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ siteName: 'Partner Site A', origin: 'https://evil.com', branding: { siteName: 'Partner Site A' } }),
    });
    assert.equal(forbiddenFieldRes.status, 400);

    // 11. Partner A can update allowed branding (including SEO) and request preview token for Site A
    const validEdit = await fetch(`${base}/api/partner/sites/${siteAId}/branding`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({
        siteName: 'Partner Site A Updated',
        branding: {
          siteName: 'Partner Site A Updated',
          slogan: 'Trusted Cars',
          primaryColor: '#059669',
          socialTitle: 'Partner Site A — SEO',
          socialDescription: 'SEO description for Partner Site A',
          socialImageUrl: 'https://example.com/og.png',
        },
      }),
    });
    assert.equal(validEdit.status, 200);

    // 11b. Partner A presigned upload is strictly site-scoped (Site B rejected 403, foreign key rejected 403)
    const idorPresign = await fetch(`${base}/api/partner/sites/${siteBId}/assets/presigned-upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ fileName: 'logo.png', fileSize: 1024, mimeType: 'image/png' }),
    });
    assert.equal(idorPresign.status, 403);

    const idorConfirm = await fetch(`${base}/api/partner/sites/${siteAId}/assets/confirm-upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${partnerToken}` },
      body: JSON.stringify({ key: `branding/site-${siteBId}/11111111-1111-4111-8111-111111111111.png` }),
    });
    assert.equal(idorConfirm.status, 403);

    const previewRes = await fetch(`${base}/api/partner/sites/${siteAId}/preview-token`, {
      method: 'POST',
      headers: { authorization: `Bearer ${partnerToken}` },
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json() as { data: { token: string } };
    const outstandingPreviewToken = previewJson.data.token;
    assert.equal(
      (await fetch(`${base}/api/preview/branding`, { headers: { authorization: `Bearer ${outstandingPreviewToken}` } })).status,
      200,
    );

    // 11c. Existing partner invited to Site B: wrong password -> 401 (invitation NOT consumed, password NOT overwritten); correct password -> 200
    const inviteSiteB = await fetch(`${base}/api/branding/sites/${siteBId}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: partnerEmail }),
    });
    assert.equal(inviteSiteB.status, 201);
    const inviteSiteBJson = await inviteSiteB.json() as { data: { invitePath: string } };
    const siteBToken = new URL(`http://local${inviteSiteBJson.data.invitePath}`).searchParams.get('token')!;

    const wrongPwAccept = await fetch(`${base}/api/partner/invitations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: siteBToken, email: partnerEmail, password: 'NewOverwriteAttempt1!' }),
    });
    assert.equal(wrongPwAccept.status, 401);

    // Invitation is still pending after 401 rollback, and original password still works
    const rightPwAccept = await fetch(`${base}/api/partner/invitations/accept`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: siteBToken, email: partnerEmail, password: 'Password123!' }),
    });
    assert.equal(rightPwAccept.status, 200);

    // 12. Expired & revoked invitations are rejected
    const expiredInvite = await fetch(`${base}/api/branding/sites/${siteBId}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: partnerBEmail }),
    });
    const expiredJson = await expiredInvite.json() as { data: { invitation: { id: string }; invitePath: string } };
    const expiredToken = new URL(`http://local${expiredJson.data.invitePath}`).searchParams.get('token')!;
    await query(`UPDATE public.white_label_invitations SET expires_at = now() - interval '1 hour' WHERE id = $1`, [expiredJson.data.invitation.id]);
    assert.equal((await fetch(`${base}/api/partner/invitations/verify?token=${encodeURIComponent(expiredToken)}`)).status, 410);

    const revInvite = await fetch(`${base}/api/branding/sites/${siteBId}/invitations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ email: partnerBEmail }),
    });
    const revJson = await revInvite.json() as { data: { invitation: { id: string }; invitePath: string } };
    const revToken = new URL(`http://local${revJson.data.invitePath}`).searchParams.get('token')!;
    assert.equal(
      (await fetch(`${base}/api/branding/sites/${siteBId}/invitations/${revJson.data.invitation.id}/revoke`, {
        method: 'POST',
        headers: { authorization: `Bearer ${adminToken}` },
      })).status,
      200,
    );
    assert.equal((await fetch(`${base}/api/partner/invitations/verify?token=${encodeURIComponent(revToken)}`)).status, 410);

    // 13. Revoking Partner A membership on Site A blocks Site A & Site A preview token, while Site B remains active!
    const managersRes = await fetch(`${base}/api/branding/sites/${siteAId}/managers`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const managersJson = await managersRes.json() as { data: { members: Array<{ id: string }> } };
    const memberId = managersJson.data.members[0].id;
    const revokeMemberRes = await fetch(`${base}/api/branding/sites/${siteAId}/members/${memberId}/revoke`, {
      method: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revokeMemberRes.status, 200);

    // Site A session + Site A outstanding preview token are immediately rejected (403 / 401)
    assert.equal(
      (await fetch(`${base}/api/partner/sites/${siteAId}/preview-token`, {
        method: 'POST',
        headers: { authorization: `Bearer ${partnerToken}` },
      })).status,
      403,
    );
    assert.equal(
      (await fetch(`${base}/api/preview/branding`, {
        headers: { authorization: `Bearer ${outstandingPreviewToken}` },
      })).status,
      401,
    );

    // Multi-site isolation: Partner A still has active access to Site B!
    const partnerSitesAfterA = await fetch(`${base}/api/partner/sites`, {
      headers: { authorization: `Bearer ${partnerToken}` },
    });
    assert.equal(partnerSitesAfterA.status, 200);
    const partnerSitesJson = await partnerSitesAfterA.json() as { data: Array<{ id: string }> };
    assert.deepEqual(partnerSitesJson.data.map(s => String(s.id)), [siteBId]);

    // 14. Admin restores Partner A membership on Site A -> Site A access works again
    const restoreRes = await fetch(`${base}/api/branding/sites/${siteAId}/members/${memberId}/restore`, {
      method: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(
      (await fetch(`${base}/api/partner/sites/${siteAId}/preview-token`, {
        method: 'POST',
        headers: { authorization: `Bearer ${partnerToken}` },
      })).status,
      200,
    );

    // 15. Archive revoked invitation preserves activity logs and removes from visible list
    const revManagers = await fetch(`${base}/api/branding/sites/${siteBId}/managers`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const revManagersJson = await revManagers.json() as {
      data: { invitations: Array<{ id: string; status: string }>; activityLogs: Array<{ action: string }> };
    };
    const revokedInv = revManagersJson.data.invitations.find(i => i.status === 'revoked');
    assert.ok(revokedInv);
    const archiveRes = await fetch(`${base}/api/branding/sites/${siteBId}/invitations/${revokedInv.id}/archive`, {
      method: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(archiveRes.status, 200);
    const afterArchive = await fetch(`${base}/api/branding/sites/${siteBId}/managers`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const afterArchiveJson = await afterArchive.json() as {
      data: { invitations: Array<{ id: string }>; activityLogs: Array<{ action: string }> };
    };
    assert.equal(afterArchiveJson.data.invitations.some(i => i.id === revokedInv.id), false);
    assert.ok(afterArchiveJson.data.activityLogs.some(l => l.action === 'invitation_archived'));
  } finally {
    if (siteAId) await query('DELETE FROM public.white_label_sites WHERE id = $1', [siteAId]).catch(() => {});
    if (siteBId) await query('DELETE FROM public.white_label_sites WHERE id = $1', [siteBId]).catch(() => {});
    await query('DELETE FROM public.users WHERE email IN ($1, $2)', [partnerEmail, adminEmail]).catch(() => {});
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});
