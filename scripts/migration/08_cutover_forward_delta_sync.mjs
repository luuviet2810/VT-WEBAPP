/**
 * VT AUTO — Stage 6 Cutover Forward Delta Sync (Neon -> Target Supabase)
 *
 * Compares live Neon (DATABASE_URL, READ ONLY) against target Supabase
 * (TARGET_DATABASE_URL, yagemqvxkgowmjemzxzo) across all 21 operational tables
 * using Primary Keys and canonical SHA-256 row hashes:
 *   - Direction: Neon -> Supabase ONLY
 *   - Preserves UUIDs, JSONB, timestamps, duplicate plates, 3 vehicle_documents,
 *     and check_sheets.exterior_photos
 *   - Excludes the 749 legacy vehicle_images rows (only syncs vehicle_images
 *     if created_at > SNAPSHOT_CREATED_AT, i.e., new R2 images after backup)
 *   - NEVER deletes data on Supabase or modifies Neon
 *
 * Usage:
 *   node scripts/migration/08_cutover_forward_delta_sync.mjs --dry-run
 *   node scripts/migration/08_cutover_forward_delta_sync.mjs --execute
 */

import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env.migration.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

pg.types.setTypeParser(1082, (val) => val);
pg.types.setTypeParser(1083, (val) => val);
pg.types.setTypeParser(1184, (val) => val);
pg.types.setTypeParser(1114, (val) => val);

const args = process.argv.slice(2);
const isExecute = args.includes('--execute');
const EXPECTED_TARGET_REF = 'yagemqvxkgowmjemzxzo';
const SNAPSHOT_CREATED_AT = '2026-12-06T04:38:45.892Z';

// Topological order (parents before children)
const TABLE_ORDER = [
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
  'vehicle_images',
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

function canonicalValue(val) {
  if (val === null || val === undefined) return null;
  if (Array.isArray(val)) return val.map(canonicalValue);
  if (typeof val === 'object') {
    const out = {};
    for (const k of Object.keys(val).sort()) {
      out[k] = canonicalValue(val[k]);
    }
    return out;
  }
  return val;
}

function hashRow(row, cols) {
  const obj = {};
  for (const col of cols) {
    obj[col] = canonicalValue(row[col]);
  }
  return crypto.createHash('sha256').update(JSON.stringify(obj), 'utf8').digest('hex');
}

function buildTargetSsl() {
  const caPath = process.env.DB_SSL_CA || process.env.PGSSLROOTCERT;
  if (caPath) {
    const candidates = [
      path.resolve(process.cwd(), caPath),
      path.resolve(process.cwd(), 'certs', path.basename(caPath)),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) throw new Error(`DB_SSL_CA not found: ${caPath}`);
    return { rejectUnauthorized: true, ca: fs.readFileSync(found, 'utf8') };
  }
  return { rejectUnauthorized: true };
}

async function fetchTableSnapshot(client, tableName, whereClause = '', params = []) {
  const colsRes = await client.query(`
    SELECT a.attname AS column_name
    FROM pg_attribute a
    JOIN pg_class c ON a.attrelid = c.oid
    JOIN pg_namespace n ON c.relnamespace = n.oid
    WHERE n.nspname = 'public' AND c.relname = $1 AND a.attnum > 0 AND NOT a.attisdropped
    ORDER BY a.attnum
  `, [tableName]);
  const cols = colsRes.rows.map((r) => r.column_name);
  const selectCols = cols.map(sqlIdent).join(', ');
  const sql = `SELECT ${selectCols} FROM public.${sqlIdent(tableName)}${whereClause ? ` WHERE ${whereClause}` : ''} ORDER BY id ASC`;
  const rowsRes = await client.query(sql, params);
  const byId = new Map();
  for (const row of rowsRes.rows) {
    byId.set(String(row.id), { row, hash: hashRow(row, cols) });
  }
  return { cols, byId };
}

async function run() {
  const neonUrl = process.env.DATABASE_URL?.trim();
  const supaUrl = process.env.TARGET_DATABASE_URL?.trim();
  if (!neonUrl || !supaUrl) {
    throw new Error('Both DATABASE_URL (Neon) and TARGET_DATABASE_URL (Supabase) are required.');
  }
  if (!supaUrl.includes(EXPECTED_TARGET_REF)) {
    throw new Error(`TARGET_DATABASE_URL must target ${EXPECTED_TARGET_REF}.`);
  }

  const neonPool = new pg.Pool({ connectionString: neonUrl, ssl: { rejectUnauthorized: true }, max: 3 });
  const supaPool = new pg.Pool({ connectionString: supaUrl, ssl: buildTargetSsl(), max: 3 });

  const neonClient = await neonPool.connect();
  const supaClient = await supaPool.connect();

  try {
    await neonClient.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await neonClient.query(`SET LOCAL TIME ZONE 'UTC'`);
    await supaClient.query(
      isExecute ? 'BEGIN' : 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
    );
    await supaClient.query(`SET LOCAL TIME ZONE 'UTC'`);

    const plan = [];
    let totalInserts = 0;
    let totalUpdates = 0;

    for (const tbl of TABLE_ORDER) {
      // Exclude the 749 legacy vehicle_images rows; only check rows created after snapshot
      const neonSnap = tbl === 'vehicle_images'
        ? await fetchTableSnapshot(neonClient, tbl, 'created_at > $1::timestamptz', [SNAPSHOT_CREATED_AT])
        : await fetchTableSnapshot(neonClient, tbl);
      const supaSnap = await fetchTableSnapshot(supaClient, tbl);

      const inserts = [];
      const updates = [];
      let extraInSupa = 0;

      for (const [id, nEntry] of neonSnap.byId.entries()) {
        const sEntry = supaSnap.byId.get(id);
        if (!sEntry) {
          inserts.push(nEntry.row);
        } else if (sEntry.hash !== nEntry.hash) {
          updates.push(nEntry.row);
        }
      }
      for (const id of supaSnap.byId.keys()) {
        if (!neonSnap.byId.has(id)) extraInSupa++;
      }

      totalInserts += inserts.length;
      totalUpdates += updates.length;
      plan.push({ tbl, cols: neonSnap.cols, inserts, updates });

      console.log(
        `${tbl.padEnd(24)} | insert=${inserts.length} update=${updates.length} extraOnTarget=${extraInSupa}`
      );
    }

    await neonClient.query('COMMIT');

    if (!isExecute) {
      await supaClient.query('COMMIT');
      console.log(`\n✅ Forward delta dry-run complete (insert=${totalInserts}, update=${totalUpdates}). No database was modified.`);
      return;
    }

    for (const item of plan) {
      const { tbl, cols, inserts, updates } = item;
      if (inserts.length > 0) {
        const colList = cols.map(sqlIdent).join(', ');
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const sql = `INSERT INTO public.${sqlIdent(tbl)} (${colList}) VALUES (${placeholders})`;
        for (const row of inserts) {
          const vals = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]));
          await supaClient.query(sql, vals);
        }
      }
      if (updates.length > 0) {
        const nonPkCols = cols.filter((c) => c !== 'id');
        const setClause = nonPkCols.map((c, i) => `${sqlIdent(c)} = $${i + 2}`).join(', ');
        const sql = `UPDATE public.${sqlIdent(tbl)} SET ${setClause} WHERE id = $1`;
        for (const row of updates) {
          const vals = [
            row.id,
            ...nonPkCols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c])),
          ];
          await supaClient.query(sql, vals);
        }
      }
    }

    await supaClient.query('COMMIT');
    console.log(`\n✅ Forward delta sync committed to Supabase (insert=${totalInserts}, update=${totalUpdates}, 0 deletes).`);
  } catch (err) {
    await supaClient.query('ROLLBACK').catch(() => {});
    await neonClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    neonClient.release();
    supaClient.release();
    await neonPool.end();
    await supaPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Forward delta sync failed:', err.message);
  process.exit(1);
});
