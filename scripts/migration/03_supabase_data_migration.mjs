/**
 * VT AUTO — Stage 2 Data Migration Script (Backup Snapshot -> Target Supabase PostgreSQL)
 *
 * Target Supabase Project: yagemqvxkgowmjemzxzo
 *
 * Safety & Execution Rules:
 *   - Default mode is --dry-run (reads local backup snapshot only, touches NO database).
 *   - Requires --execute AND TARGET_DATABASE_URL to write to target database.
 *   - NEVER reads DATABASE_URL (prevents accidental writes to Neon production).
 *   - Preserves all business data, UUIDs, timestamps, JSONB, duplicate plates,
 *     3 vehicle_documents rows, and check_sheets.exterior_photos.
 *   - Excludes the 749 legacy vehicle_images rows (keeps empty table structure).
 *   - Excludes _neon_migrations internal table.
 *   - Does NOT run legacy vehicles_import triggers.
 *   - Restores sequences after import.
 *
 * Usage:
 *   node scripts/migration/03_supabase_data_migration.mjs --dry-run
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/03_supabase_data_migration.mjs --execute
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

pg.types.setTypeParser(1082, (val) => val);
pg.types.setTypeParser(1083, (val) => val);
pg.types.setTypeParser(1184, (val) => val);
pg.types.setTypeParser(1114, (val) => val);

const args = process.argv.slice(2);
const isExecute = args.includes('--execute');
const allowAnyTarget = args.includes('--allow-any-target');
const BACKUP_DIR = path.resolve(process.cwd(), 'backups', 'neon-backup-20261206');
const EXPECTED_TARGET_REF = 'yagemqvxkgowmjemzxzo';

// Topological insert order for target Supabase public schema.
// Excludes `_neon_migrations` (Neon internal) and `vehicle_images` (749 legacy rows excluded).
const MIGRATE_TABLES = [
  'positions',
  'users',
  'passkeys',
  'locations',
  'settings',
  'website_settings',
  'vehicle_option_defs',
  'auth_login_attempts',
  'notifications',
  'activity_logs',
  'attendance',
  'vehicles',
  'vehicles_import',
  // vehicle_images intentionally excluded (749 legacy rows) — table structure kept empty
  'vehicle_documents',
  'vehicle_workflow_logs',
  'move_logs',
  'check_sheets',
  'checksheet_logs',
  'tasks',
  'task_activity_logs',
];

function sqlIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function loadBackup() {
  const manifestPath = path.join(BACKUP_DIR, 'manifest.json');
  const dataPath = path.join(BACKUP_DIR, 'data.json');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(dataPath)) {
    throw new Error(`Backup files not found in ${BACKUP_DIR}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  return { manifest, data };
}

function buildSslConfig() {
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
  if (host.includes('neon.tech')) {
    throw new Error('Refusing to run: TARGET_DATABASE_URL points to a Neon host.');
  }
  if (!allowAnyTarget && !rawUrl.includes(EXPECTED_TARGET_REF)) {
    throw new Error(
      `TARGET_DATABASE_URL does not match expected Supabase project (${EXPECTED_TARGET_REF}). Pass --allow-any-target for test DBs.`
    );
  }
}

async function run() {
  const { manifest, data } = loadBackup();

  console.log('=== VT AUTO Stage 2 Data Migration ===');
  console.log(`Mode: ${isExecute ? 'EXECUTE' : 'DRY-RUN'}`);
  console.log(`Source snapshot: ${manifest.createdAt} (${manifest.sourceDatabase})`);
  console.log(`Excluded tables: _neon_migrations (${manifest.tables._neon_migrations?.rowCount ?? 0} rows), vehicle_images (${manifest.tables.vehicle_images?.rowCount ?? 0} legacy rows)`);
  console.log('\nPlanned table imports:');

  let totalRows = 0;
  for (const tbl of MIGRATE_TABLES) {
    const rows = data.tables[tbl] ?? [];
    totalRows += rows.length;
    console.log(`  - ${tbl}: ${rows.length} rows`);
  }
  console.log(`Total rows to import: ${totalRows}`);
  console.log(`Preserved vehicle_documents: ${(data.tables.vehicle_documents ?? []).length} rows`);
  console.log(`Preserved check_sheets: ${(data.tables.check_sheets ?? []).length} rows`);

  if (!isExecute) {
    console.log('\n✅ Dry-run complete. No database was modified.');
    return;
  }

  const targetUrl = process.env.TARGET_DATABASE_URL?.trim();
  if (!targetUrl) {
    throw new Error('TARGET_DATABASE_URL is required in --execute mode.');
  }
  validateTargetUrl(targetUrl);

  const pool = new pg.Pool({
    connectionString: targetUrl,
    ssl: buildSslConfig(),
    max: 5,
    connectionTimeoutMillis: 15000,
  });

  const client = await pool.connect();
  try {
    const stream = client.connection?.stream;
    if (!stream?.encrypted || !stream?.authorized) {
      throw new Error(`Client->Supavisor TLS not verified (encrypted=${Boolean(stream?.encrypted)}, authorized=${Boolean(stream?.authorized)}).`);
    }

    await client.query('BEGIN');

    // Verify all 21 operational tables exist and are completely empty before insert
    const allOperationalTables = [...MIGRATE_TABLES, 'vehicle_images'];
    const existingTablesRes = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
    );
    const existingSet = new Set(existingTablesRes.rows.map((r) => r.table_name));
    const missingTables = allOperationalTables.filter((t) => !existingSet.has(t));
    if (missingTables.length > 0) {
      throw new Error(`Target schema missing expected table(s): ${missingTables.join(', ')}. Run 01_supabase_schema.sql first.`);
    }

    for (const tbl of allOperationalTables) {
      const { rows: cntRows } = await client.query(`SELECT count(*)::int AS cnt FROM public.${sqlIdent(tbl)}`);
      if (cntRows[0].cnt > 0) {
        throw new Error(`Target public.${tbl} is not empty (${cntRows[0].cnt} rows). Aborting to avoid duplicate/overwrite.`);
      }
    }

    for (const tbl of MIGRATE_TABLES) {
      const rows = data.tables[tbl] ?? [];
      if (rows.length === 0) continue;

      const columns = manifest.tables[tbl]?.columns ?? Object.keys(rows[0]);
      const colList = columns.map(sqlIdent).join(', ');
      const placeholders = columns.map((_, idx) => `$${idx + 1}`).join(', ');
      const sql = `INSERT INTO public.${sqlIdent(tbl)} (${colList}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = columns.map((col) => {
          const val = row[col];
          // Ensure JSONB objects/arrays are passed cleanly to node-pg
          if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
            return JSON.stringify(val);
          }
          if (Array.isArray(val)) {
            return JSON.stringify(val);
          }
          return val;
        });
        await client.query(sql, values);
      }
      console.log(`  ✓ Imported ${tbl}: ${rows.length} rows`);
    }

    // Restore sequences
    const seqVal = data.sequences?.vehicles_import_id_seq;
    if (seqVal !== null && seqVal !== undefined) {
      await client.query(`SELECT setval('public.vehicles_import_id_seq', $1, true)`, [Number(seqVal)]);
    } else {
      await client.query(`SELECT setval('public.vehicles_import_id_seq', 1, false)`);
    }

    await client.query('COMMIT');
    console.log('\n✅ Data migration committed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ Migration failed:', err.message);
  process.exit(1);
});
