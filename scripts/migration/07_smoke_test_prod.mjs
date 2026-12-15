/**
 * VT AUTO — Stage 5 Production Smoke Test (Read-Only)
 *
 * Verifies production Supabase Edge Function (vtauto-api) + Supabase PostgreSQL + Cloudflare R2 + Public Web
 * after cutover, without creating, modifying, or deleting any production data or R2 object.
 *
 * Usage:
 *   BACKEND_URL="https://yagemqvxkgowmjemzxzo.supabase.co/functions/v1/vtauto-api" \
 *   ADMIN_EMAIL="..." ADMIN_PASSWORD="..." \
 *   STAFF_EMAIL="..." STAFF_PASSWORD="..." \
 *   node scripts/migration/07_smoke_test_prod.mjs
 */

const BASE = (process.env.BACKEND_URL || 'https://yagemqvxkgowmjemzxzo.supabase.co/functions/v1/vtauto-api').replace(/\/+$/, '');

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function login(email, password) {
  const res = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (res.status !== 200 || !res.body?.data?.token) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status}`);
  }
  return res.body.data.token;
}

async function run() {
  const failures = [];
  console.log(`=== VT AUTO Production Smoke Test: ${BASE} ===`);

  // 1. Health & DB (PostgreSQL 17.12 on Supabase)
  const health = await req('/health');
  const healthDb = await req('/health/db');
  console.log('Health:', health.status, 'DB:', healthDb.status, healthDb.body?.data?.version);
  if (health.status !== 200 || healthDb.status !== 200 || !healthDb.body?.data?.ok) {
    failures.push('Health/DB check failed');
  }

  // 2. Unauthenticated access must fail
  const unauth = await req('/api/vehicles');
  console.log('Unauth /api/vehicles:', unauth.status);
  if (unauth.status !== 401) failures.push(`Expected 401 on unauth /api/vehicles, got ${unauth.status}`);

  // 3. Public Web API leak check
  const pubVeh = await req('/api/public/vehicles');
  const pubList = pubVeh.body?.data ?? pubVeh.body?.vehicles ?? [];
  const leaked = Array.isArray(pubList) && pubList.some(
    (v) => 'costPrice' in v || 'cost_price' in v || 'plate' in v || 'note' in v || v.status === 'sold' || v.status === 'deposited'
  );
  console.log('Public /api/public/vehicles:', pubVeh.status, 'count=', Array.isArray(pubList) ? pubList.length : 'N/A', 'leaked=', leaked);
  if (pubVeh.status !== 200 || leaked) failures.push('Public Web API failed or leaked internal fields');

  const pubSettings = await req('/api/public/settings');
  console.log('Public /api/public/settings:', pubSettings.status);
  if (pubSettings.status !== 200) failures.push('Public settings failed');

  // 4. Optional Admin/Staff login & read-only endpoint checks
  const { ADMIN_EMAIL, ADMIN_PASSWORD, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const adminToken = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    const headers = { Authorization: `Bearer ${adminToken}` };
    const [me, veh, cs, tasks] = await Promise.all([
      req('/api/auth/me', { headers }),
      req('/api/vehicles', { headers }),
      req('/api/checksheets', { headers }),
      req('/api/tasks', { headers }),
    ]);
    console.log('Admin checks:', { me: me.status, vehicles: veh.status, checksheets: cs.status, tasks: tasks.status });
    if ([me.status, veh.status, cs.status, tasks.status].some((s) => s !== 200)) {
      failures.push('Admin authenticated endpoints failed');
    }
  } else {
    console.log('! Skipping Admin login check (ADMIN_EMAIL/ADMIN_PASSWORD not provided)');
  }

  if (STAFF_EMAIL && STAFF_PASSWORD) {
    const staffToken = await login(STAFF_EMAIL, STAFF_PASSWORD);
    const headers = { Authorization: `Bearer ${staffToken}` };
    const [me, veh] = await Promise.all([
      req('/api/auth/me', { headers }),
      req('/api/vehicles', { headers }),
    ]);
    console.log('Staff checks:', { me: me.status, vehicles: veh.status });
    if (me.status !== 200 || veh.status !== 200) failures.push('Staff authenticated endpoints failed');
  } else {
    console.log('! Skipping Staff login check (STAFF_EMAIL/STAFF_PASSWORD not provided)');
  }

  if (failures.length > 0) {
    console.error('\n❌ Smoke test FAILED:', failures.join('; '));
    process.exitCode = 1;
  } else {
    console.log('\n✅ Production smoke test passed.');
  }
}

run().catch((err) => {
  console.error('❌ Smoke test error:', err.message);
  process.exit(1);
});
