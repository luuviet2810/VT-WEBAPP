/**
 * VT AUTO — Supabase Edge Function Cloud PoC (WEB Test: qiaqklyljekfvnkvhuhr)
 *
 * Verifies:
 *   - GET    /vtauto-api-poc/health         (cold/warm start, Deno memory & runtime)
 *   - GET    /vtauto-api-poc/health/db      (PostgreSQL Transaction Pooler :6543 + TLS)
 *   - POST   /vtauto-api-poc/api/auth/login (bcryptjs + Express JWT)
 *   - GET    /vtauto-api-poc/api/vehicles   (JWT + Transaction Pooler query)
 *   - GET    /vtauto-api-poc/api/public/vehicles (public_vehicles view excludes sold/deposited)
 *   - DELETE /vtauto-api-poc/api/vehicles/:id (RBAC guard: Staff -> 403, Admin -> 200 dry-run)
 *   - POST   /vtauto-api-poc/api/storage/presigned-download -> 503 (disabled in PoC; no R2 creds)
 *
 * Deployed with `--no-verify-jwt --use-api` so custom Express JWT works.
 */

// @ts-nocheck — Deno Edge Runtime specifiers
import express from 'npm:express@4.21.2';
import cors from 'npm:cors@2.8.5';
import pg from 'npm:pg@8.13.1';
import jwt from 'npm:jsonwebtoken@9.0.2';
import bcrypt from 'npm:bcryptjs@3.0.3';

const BOOT_AT = Date.now();
let requestCount = 0;

const app = express();

app.use(
  cors({
    origin: (_origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) =>
      cb(null, true),
    credentials: true,
  })
);
app.use(express.json());

// Preserve DATE OID 1082 as YYYY-MM-DD string
pg.types.setTypeParser(1082, (val: string) => val);

function buildSsl() {
  const caPem = Deno.env.get('DB_SSL_CA_PEM');
  if (caPem && caPem.includes('BEGIN CERTIFICATE')) {
    return { rejectUnauthorized: true, ca: caPem.replace(/\\n/g, '\n') };
  }
  return { rejectUnauthorized: true };
}

const pool = new pg.Pool({
  connectionString: Deno.env.get('VT_DB_URL'),
  max: Number(Deno.env.get('DB_MAX_CONNECTIONS') || 2),
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 10000,
  ssl: buildSsl(),
});

async function authenticateJwt(req: any, res: any, next: any) {
  const auth = req.headers.authorization || '';
  const [scheme, token] = auth.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  try {
    const decoded = jwt.verify(token, Deno.env.get('VT_JWT_SECRET') || '') as { id: string };
    const { rows } = await pool.query(
      'SELECT id, name, email, role, status, disabled FROM public.users WHERE id = $1',
      [decoded.id]
    );
    const user = rows[0];
    if (!user || user.disabled || user.status !== 'approved') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: 'invalid_token' });
  }
}

function requireAdmin(req: any, res: any, next: any) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ ok: false, error: 'forbidden', message: 'Chỉ Admin được phép' });
  }
  return next();
}

app.get('/vtauto-api-poc/health', (_req: any, res: any) => {
  requestCount++;
  const mem = typeof Deno.memoryUsage === 'function' ? Deno.memoryUsage() : null;
  res.json({
    ok: true,
    runtime: 'supabase-edge-deno',
    coldStart: requestCount === 1,
    requestCount,
    uptimeMs: Date.now() - BOOT_AT,
    memoryMb: mem ? { rss: Math.round(mem.rss / 1048576), heapUsed: Math.round(mem.heapUsed / 1048576) } : null,
  });
});

app.get('/vtauto-api-poc/health/db', async (_req: any, res: any) => {
  const t0 = performance.now();
  const r = await pool.query('SELECT version(), current_database()');
  res.json({
    ok: true,
    version: r.rows[0].version.split(' on ')[0],
    database: r.rows[0].current_database,
    latencyMs: Math.round(performance.now() - t0),
    poolTotal: pool.totalCount,
  });
});

app.post('/vtauto-api-poc/api/auth/login', async (req: any, res: any) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ ok: false, error: 'missing_credentials' });
  }
  const { rows } = await pool.query(
    'SELECT id, name, email, role, status, disabled, password_hash FROM public.users WHERE lower(email) = lower($1) LIMIT 1',
    [String(email).trim()]
  );
  const user = rows[0];
  if (!user || !user.password_hash || !(await bcrypt.compare(String(password), user.password_hash))) {
    return res.status(401).json({ ok: false, error: 'invalid_credentials' });
  }
  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name },
    Deno.env.get('VT_JWT_SECRET') || '',
    { expiresIn: '1h' }
  );
  res.json({
    ok: true,
    data: { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } },
  });
});

app.get('/vtauto-api-poc/api/vehicles', authenticateJwt, async (_req: any, res: any) => {
  const t0 = performance.now();
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const { rows } = await client.query(
      'SELECT id, plate, model, status FROM public.vehicles ORDER BY created_at DESC LIMIT 50'
    );
    await client.query('COMMIT');
    res.json({ ok: true, count: rows.length, execMs: Math.round(performance.now() - t0), data: rows });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
});

app.get('/vtauto-api-poc/api/public/vehicles', async (_req: any, res: any) => {
  const { rows } = await pool.query('SELECT id, model, sell_price FROM public.public_vehicles');
  res.json({ ok: true, count: rows.length, data: rows });
});

app.delete('/vtauto-api-poc/api/vehicles/:id', authenticateJwt, requireAdmin, (_req: any, res: any) => {
  res.json({ ok: true, adminAuthorized: true, dryRun: true });
});

app.post('/vtauto-api-poc/api/storage/presigned-download', authenticateJwt, (_req: any, res: any) => {
  res.status(503).json({
    ok: false,
    error: 'r2_disabled_in_poc',
    message: 'R2 presigning is intentionally disabled in isolated Cloud PoC.',
  });
});

app.listen(8000);
