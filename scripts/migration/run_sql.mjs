/**
 * VT AUTO — Stage 3 SQL Runner (Node-pg, no psql required)
 *
 * Executes a pure PostgreSQL .sql file (e.g. 01_supabase_schema.sql,
 * 02_supabase_security.sql) against TARGET_DATABASE_URL using a single
 * pg.Client with strict TLS verification (rejectUnauthorized: true).
 *
 * Safety Rules:
 *   - NEVER reads DATABASE_URL (prevents accidental writes to Neon production).
 *   - Enforces project ref yagemqvxkgowmjemzxzo, Supavisor Session Pooler
 *     (*.pooler.supabase.com:5432), and non-Neon host unless --allow-any-target.
 *   - NEVER prints connection strings or secrets.
 *
 * Usage:
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/run_sql.mjs scripts/migration/01_supabase_schema.sql
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/run_sql.mjs scripts/migration/02_supabase_security.sql
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const EXPECTED_TARGET_REF = 'yagemqvxkgowmjemzxzo';
const args = process.argv.slice(2);
const allowAnyTarget = args.includes('--allow-any-target');
const sqlArg = args.find((a) => !a.startsWith('--'));

function buildStrictSslConfig() {
  const caPath = process.env.DB_SSL_CA || process.env.PGSSLROOTCERT;
  if (caPath) {
    if (!fs.existsSync(caPath)) {
      throw new Error(`SSL CA file not found at ${caPath}`);
    }
    return { rejectUnauthorized: true, ca: fs.readFileSync(caPath, 'utf8') };
  }
  return { rejectUnauthorized: true };
}

function validateTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('TARGET_DATABASE_URL is not a valid URL.');
  }

  const host = parsed.hostname.toLowerCase();
  const port = parsed.port || '5432';
  const username = decodeURIComponent(parsed.username || '');

  if (host.includes('neon.tech')) {
    throw new Error('Refusing to run: TARGET_DATABASE_URL points to a Neon host.');
  }

  if (!allowAnyTarget) {
    const hasProjectRef =
      username.includes(EXPECTED_TARGET_REF) ||
      host.includes(EXPECTED_TARGET_REF) ||
      rawUrl.includes(EXPECTED_TARGET_REF);
    if (!hasProjectRef) {
      throw new Error(
        `TARGET_DATABASE_URL does not match expected Supabase project (${EXPECTED_TARGET_REF}).`
      );
    }
    if (!host.endsWith('.pooler.supabase.com')) {
      throw new Error(
        `TARGET_DATABASE_URL host (${host}) must be Supavisor pooler (*.pooler.supabase.com).`
      );
    }
    if (port !== '5432') {
      throw new Error(
        `TARGET_DATABASE_URL port (${port}) must be 5432 (Supavisor Session Pooler).`
      );
    }
  }

  return { host, port, database: parsed.pathname.replace(/^\//, '') || 'postgres' };
}

async function run() {
  if (!sqlArg) {
    throw new Error('Missing SQL file path argument. Example: node scripts/migration/run_sql.mjs scripts/migration/01_supabase_schema.sql');
  }

  const sqlPath = path.resolve(process.cwd(), sqlArg);
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`SQL file not found: ${sqlPath}`);
  }

  const targetUrl = process.env.TARGET_DATABASE_URL?.trim();
  if (!targetUrl) {
    throw new Error('TARGET_DATABASE_URL is required.');
  }

  const targetInfo = validateTargetUrl(targetUrl);
  const sql = fs.readFileSync(sqlPath, 'utf8');
  if (!sql.trim()) {
    throw new Error(`SQL file is empty: ${sqlPath}`);
  }

  const client = new pg.Client({
    connectionString: targetUrl,
    ssl: buildStrictSslConfig(),
    connectionTimeoutMillis: 15000,
  });

  await client.connect();
  try {
    const stream = client.connection?.stream;
    if (!stream?.encrypted || !stream?.authorized) {
      throw new Error(`Client->Supavisor TLS not verified (encrypted=${Boolean(stream?.encrypted)}, authorized=${Boolean(stream?.authorized)}).`);
    }
    const tlsProto = typeof stream.getProtocol === 'function' ? stream.getProtocol() : 'TLS';

    console.log(`=== Running SQL: ${path.relative(process.cwd(), sqlPath)} ===`);
    console.log(`Target: ${targetInfo.host}:${targetInfo.port}/${targetInfo.database} (Client->Supavisor ${tlsProto})`);

    await client.query(sql);
    console.log(`✅ Executed ${path.basename(sqlPath)} successfully.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error('❌ SQL execution failed:', err.message);
  process.exit(1);
});
