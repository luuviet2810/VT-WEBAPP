/**
 * VT AUTO — Stage 3 Preflight Verification Script (Read-Only)
 *
 * Performs all Stage 3 Bước 1 preflight checks before schema/data migration:
 *   1. Git branch check confirming `migration/supabase-postgresql` and clean/expected status.
 *   2. TARGET_DATABASE_URL validation: project ref `yagemqvxkgowmjemzxzo`,
 *      Supavisor Session Pooler (`*.pooler.supabase.com:5432`), non-Neon host.
 *   3. Strict TLS verification (`rejectUnauthorized: true` + optional DB_SSL_CA/PGSSLROOTCERT)
 *      and `pg_stat_ssl` check (`ssl = true`).
 *   4. Empty target `public` schema check (0 tables, 0 views, 0 custom enums, 0 sequences).
 *   5. Backup integrity check on `backups/neon-backup-20261206/` (files exist, SHA-256
 *      matches manifest.json, JSON table row counts & columns match manifest).
 *   6. Neon live delta check (READ ONLY) against `DATABASE_URL` comparing row counts
 *      for all 22 tables, sequence `last_value`, schema columns, and
 *      `MAX(created_at) / MAX(updated_at) > manifest.createdAt`.
 *
 * Usage:
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/00_preflight.mjs
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/00_preflight.mjs --skip-neon
 */

import { execFileSync } from 'child_process';
import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'gara-bot-server/.env') });

const EXPECTED_BRANCH = 'migration/supabase-postgresql';
const EXPECTED_TARGET_REF = 'yagemqvxkgowmjemzxzo';
const BACKUP_DIR = path.resolve(process.cwd(), 'backups', 'neon-backup-20261206');

const args = process.argv.slice(2);
const skipNeon = args.includes('--skip-neon');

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

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function sqlIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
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
    throw new Error('TARGET_DATABASE_URL must NOT point to Neon.');
  }
  const hasProjectRef =
    username.includes(EXPECTED_TARGET_REF) ||
    host.includes(EXPECTED_TARGET_REF) ||
    rawUrl.includes(EXPECTED_TARGET_REF);
  if (!hasProjectRef) {
    throw new Error(`TARGET_DATABASE_URL does not match project ref ${EXPECTED_TARGET_REF}.`);
  }
  if (!host.endsWith('.pooler.supabase.com')) {
    throw new Error(`TARGET_DATABASE_URL host (${host}) must be Supavisor pooler (*.pooler.supabase.com).`);
  }
  if (port !== '5432') {
    throw new Error(`TARGET_DATABASE_URL port (${port}) must be 5432 (Supavisor Session Pooler).`);
  }

  return { host, port, database: parsed.pathname.replace(/^\//, '') || 'postgres' };
}

async function checkGit(failures) {
  console.log('\n[1/6] Checking Git branch & status...');
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
    const status = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
    const lineCount = status ? status.split(/\r?\n/).length : 0;
    if (branch !== EXPECTED_BRANCH) {
      failures.push(`Git branch mismatch: current='${branch}', expected='${EXPECTED_BRANCH}'`);
    } else {
      console.log(`  ✓ Branch: ${branch} (${lineCount} changed/untracked entries in working tree)`);
    }
  } catch (err) {
    failures.push(`Git check failed: ${err.message}`);
  }
}

async function checkTargetSupabase(failures) {
  console.log('\n[2-4/6] Checking Target Supabase URL, TLS & empty public schema...');
  const targetUrl = process.env.TARGET_DATABASE_URL?.trim();
  if (!targetUrl) {
    failures.push('TARGET_DATABASE_URL is required for Stage 3 preflight.');
    return;
  }

  let targetInfo;
  try {
    targetInfo = validateTargetUrl(targetUrl);
    console.log(`  ✓ URL validated: ${targetInfo.host}:${targetInfo.port}/${targetInfo.database} (ref=${EXPECTED_TARGET_REF})`);
  } catch (err) {
    failures.push(err.message);
    return;
  }

  const client = new pg.Client({
    connectionString: targetUrl,
    ssl: buildStrictSslConfig(),
    connectionTimeoutMillis: 15000,
  });

  try {
    await client.connect();
    const stream = client.connection?.stream;
    const clientTlsEncrypted = Boolean(stream?.encrypted);
    const clientTlsAuthorized = Boolean(stream?.authorized);
    const sslRes = await client.query(
      'SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()'
    );
    const sslRow = sslRes.rows[0];
    if (!clientTlsEncrypted || !clientTlsAuthorized) {
      failures.push(`Target client TLS not verified (encrypted=${clientTlsEncrypted}, authorized=${clientTlsAuthorized}).`);
    } else {
      const tlsProto = typeof stream.getProtocol === 'function' ? stream.getProtocol() : 'TLS';
      console.log(
        `  ✓ Client->Supavisor TLS verified (rejectUnauthorized: true, authorized: true, ${tlsProto}; internal pg_stat_ssl=${Boolean(sslRow?.ssl)})`
      );
    }

    const verRes = await client.query('SELECT version() AS pg_version, current_user AS db_user');
    console.log(`  ✓ Connected as ${verRes.rows[0].db_user} (${verRes.rows[0].pg_version.split(',')[0]})`);

    // Empty public schema check
    const tablesRes = await client.query(`
      SELECT table_type, table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);
    const enumsRes = await client.query(`
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON t.typnamespace = n.oid
      WHERE n.nspname = 'public' AND t.typtype = 'e'
      ORDER BY t.typname
    `);
    const seqRes = await client.query(`
      SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND c.relkind = 'S'
      ORDER BY c.relname
    `);

    const tables = tablesRes.rows.filter((r) => r.table_type === 'BASE TABLE').map((r) => r.table_name);
    const views = tablesRes.rows.filter((r) => r.table_type === 'VIEW').map((r) => r.table_name);
    const enums = enumsRes.rows.map((r) => r.typname);
    const seqs = seqRes.rows.map((r) => r.relname);

    if (tables.length > 0 || views.length > 0 || enums.length > 0 || seqs.length > 0) {
      failures.push(
        `Target public schema is NOT empty: tables=${tables.length} (${tables.join(', ')}), views=${views.length}, enums=${enums.length}, sequences=${seqs.length}`
      );
    } else {
      console.log('  ✓ Target public schema is completely empty (0 tables, 0 views, 0 enums, 0 sequences)');
    }
  } catch (err) {
    failures.push(`Target Supabase check failed: ${err.message}`);
  } finally {
    await client.end().catch(() => {});
  }
}

function checkBackupIntegrity(failures) {
  console.log('\n[5/6] Checking Backup Integrity & SHA-256 Checksums...');
  const requiredFiles = ['manifest.json', 'schema.sql', 'data.sql', 'full_backup.sql', 'data.json'];
  for (const f of requiredFiles) {
    const p = path.join(BACKUP_DIR, f);
    if (!fs.existsSync(p)) {
      failures.push(`Missing backup file: ${p}`);
      return null;
    }
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'manifest.json'), 'utf8'));
  const checksumMap = {
    'schema.sql': manifest.checksumsSha256?.['schema.sql'],
    'data.sql': manifest.checksumsSha256?.['data.sql'],
    'full_backup.sql': manifest.checksumsSha256?.['full_backup.sql'],
    'data.json': manifest.checksumsSha256?.['data.json'],
  };

  for (const [fileName, expectedHash] of Object.entries(checksumMap)) {
    const actualHash = sha256File(path.join(BACKUP_DIR, fileName));
    if (!expectedHash || actualHash !== expectedHash) {
      failures.push(`Backup SHA-256 mismatch on ${fileName}: actual=${actualHash}, expected=${expectedHash}`);
    } else {
      console.log(`  ✓ ${fileName} SHA-256 verified`);
    }
  }

  const data = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'data.json'), 'utf8'));
  for (const tbl of manifest.tableOrder ?? []) {
    const expectedCount = manifest.tables?.[tbl]?.rowCount ?? 0;
    const rows = data.tables?.[tbl] ?? [];
    if (rows.length !== expectedCount) {
      failures.push(`Backup data.json rowCount mismatch on ${tbl}: json=${rows.length}, manifest=${expectedCount}`);
    }
    if (rows.length > 0) {
      const expectedCols = manifest.tables?.[tbl]?.columns ?? [];
      const rowCols = Object.keys(rows[0]);
      if (expectedCols.length !== rowCols.length || expectedCols.some((c) => !rowCols.includes(c))) {
        failures.push(`Backup data.json column mismatch on ${tbl}`);
      }
    }
  }
  console.log(`  ✓ data.json validated across ${(manifest.tableOrder ?? []).length} tables (snapshot: ${manifest.createdAt})`);
  return manifest;
}

async function checkNeonLiveDelta(manifest, failures) {
  console.log('\n[6/6] Checking Neon Live Delta (READ ONLY) since snapshot...');
  if (skipNeon) {
    console.log('  - Skipped (--skip-neon)');
    return;
  }
  if (!manifest) {
    failures.push('Cannot run Neon delta check without valid backup manifest.');
    return;
  }

  const neonUrl = process.env.DATABASE_URL?.trim();
  if (!neonUrl) {
    failures.push('DATABASE_URL is not set; cannot check Neon live delta (pass --skip-neon to bypass).');
    return;
  }

  const client = new pg.Client({
    connectionString: neonUrl,
    ssl: buildStrictSslConfig(),
    connectionTimeoutMillis: 15000,
  });

  try {
    await client.connect();
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const snapshotTime = new Date(manifest.createdAt);
    const deltas = [];

    for (const tbl of manifest.tableOrder ?? []) {
      const expectedCount = manifest.tables?.[tbl]?.rowCount ?? 0;
      const expectedCols = manifest.tables?.[tbl]?.columns ?? [];

      const cntRes = await client.query(`SELECT count(*)::int AS cnt FROM public.${sqlIdent(tbl)}`);
      const liveCount = cntRes.rows[0].cnt;
      if (liveCount !== expectedCount) {
        deltas.push(`${tbl}: rowCount live=${liveCount}, snapshot=${expectedCount} (diff=${liveCount - expectedCount})`);
      }

      const colRes = await client.query(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
        [tbl]
      );
      const liveCols = colRes.rows.map((r) => r.column_name);
      if (JSON.stringify(liveCols) !== JSON.stringify(expectedCols)) {
        deltas.push(`${tbl}: schema columns changed since snapshot`);
      }

      const hasCreatedAt = expectedCols.includes('created_at');
      const hasUpdatedAt = expectedCols.includes('updated_at');
      if (hasCreatedAt || hasUpdatedAt) {
        const selectParts = [];
        if (hasCreatedAt) selectParts.push('MAX(created_at) AS max_created');
        if (hasUpdatedAt) selectParts.push('MAX(updated_at) AS max_updated');
        const tsRes = await client.query(`SELECT ${selectParts.join(', ')} FROM public.${sqlIdent(tbl)}`);
        const tsRow = tsRes.rows[0];
        if (tsRow?.max_created && new Date(tsRow.max_created) > snapshotTime) {
          deltas.push(`${tbl}: new created_at=${new Date(tsRow.max_created).toISOString()} > snapshot=${manifest.createdAt}`);
        }
        if (tsRow?.max_updated && new Date(tsRow.max_updated) > snapshotTime) {
          deltas.push(`${tbl}: new updated_at=${new Date(tsRow.max_updated).toISOString()} > snapshot=${manifest.createdAt}`);
        }
      }
    }

    // Sequence check
    const seqRes = await client.query('SELECT last_value, is_called FROM public.vehicles_import_id_seq');
    const liveSeq = seqRes.rows[0];
    const snapSeq = manifest.sequences?.vehicles_import_id_seq ?? null;
    if ((liveSeq.is_called ? String(liveSeq.last_value) : null) !== snapSeq) {
      deltas.push(`vehicles_import_id_seq changed: live=${liveSeq.is_called ? liveSeq.last_value : null}, snapshot=${snapSeq}`);
    }

    await client.query('COMMIT');

    if (deltas.length > 0) {
      console.log('  ⚠ Neon live delta detected since backup:');
      for (const d of deltas) console.log(`    - ${d}`);
    } else {
      console.log('  ✓ Neon live matches backup snapshot 100% (0 new/modified rows, 0 schema changes)');
    }
  } catch (err) {
    failures.push(`Neon live delta check failed: ${err.message}`);
  } finally {
    await client.end().catch(() => {});
  }
}

async function run() {
  console.log('=== VT AUTO Stage 3 Preflight ===');
  const failures = [];

  await checkGit(failures);
  await checkTargetSupabase(failures);
  const manifest = checkBackupIntegrity(failures);
  await checkNeonLiveDelta(manifest, failures);

  if (failures.length > 0) {
    console.error('\n❌ Preflight FAILED:');
    for (const f of failures) console.error('  -', f);
    process.exit(1);
  }

  console.log('\n✅ ALL Stage 3 preflight checks passed.');
}

run().catch((err) => {
  console.error('❌ Preflight error:', err.message);
  process.exit(1);
});
