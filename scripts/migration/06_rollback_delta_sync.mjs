/**
 * VT AUTO — Stage 5 Complete Rollback / Delta Sync (Supabase -> Neon)
 *
 * Unlike timestamp-based delta scripts, this script compares EVERY row's
 * primary key and canonical SHA-256 content hash across all 21 tables:
 *   - Catches INSERTs (present in Supabase, missing in Neon)
 *   - Catches UPDATEs (present in both, content hash differs — works even on
 *     tables without `updated_at` such as tasks, move_logs, vehicle_option_defs)
 *   - Catches DELETEs (present in Neon, missing in Supabase — handled in
 *     reverse topological order when `--allow-deletes` is passed)
 *
 * Safety:
 *   - Default mode is --dry-run (100% READ-ONLY on both Supabase and Neon).
 *   - Requires --execute to write rollback changes back to Neon.
 *   - Never prints secrets, passwords, or password_hash values.
 *
 * Usage:
 *   node scripts/migration/06_rollback_delta_sync.mjs --dry-run
 *   node scripts/migration/06_rollback_delta_sync.mjs --execute [--allow-deletes]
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
const allowDeletes = args.includes('--allow-deletes');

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

async function fetchTableSnapshot(client, tableName) {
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
  const rowsRes = await client.query(`SELECT ${selectCols} FROM public.${sqlIdent(tableName)} ORDER BY id ASC`);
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

  const neonPool = new pg.Pool({ connectionString: neonUrl, ssl: { rejectUnauthorized: true }, max: 3 });
  const supaPool = new pg.Pool({ connectionString: supaUrl, ssl: buildTargetSsl(), max: 3 });

  const neonClient = await neonPool.connect();
  const supaClient = await supaPool.connect();

  try {
    await supaClient.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await supaClient.query(`SET LOCAL TIME ZONE 'UTC'`);
    await neonClient.query(
      isExecute ? 'BEGIN' : 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
    );
    await neonClient.query(`SET LOCAL TIME ZONE 'UTC'`);

    const plan = [];
    for (const tbl of TABLE_ORDER) {
      // vehicle_images on Supabase intentionally excludes the 749 legacy rows;
      // only sync new rows created on Supabase if any exist.
      const supaSnap = await fetchTableSnapshot(supaClient, tbl);
      const neonSnap = await fetchTableSnapshot(neonClient, tbl);

      const inserts = [];
      const updates = [];
      const deletes = [];

      for (const [id, sEntry] of supaSnap.byId.entries()) {
        const nEntry = neonSnap.byId.get(id);
        if (!nEntry) {
          inserts.push(sEntry.row);
        } else if (nEntry.hash !== sEntry.hash) {
          updates.push(sEntry.row);
        }
      }

      if (tbl !== 'vehicle_images') {
        for (const id of neonSnap.byId.keys()) {
          if (!supaSnap.byId.has(id)) {
            deletes.push(id);
          }
        }
      }

      plan.push({ tbl, cols: supaSnap.cols, inserts, updates, deletes });
      console.log(
        `${tbl.padEnd(24)} | insert=${inserts.length} update=${updates.length} delete=${deletes.length}`
      );
    }

    await supaClient.query('COMMIT');

    if (!isExecute) {
      await neonClient.query('COMMIT');
      console.log('\n✅ Rollback diff dry-run complete. Neon was NOT modified.');
      return;
    }

    // Apply INSERTs and UPDATEs in topological order (parents first)
    for (const item of plan) {
      const { tbl, cols, inserts, updates } = item;
      if (inserts.length > 0) {
        const colList = cols.map(sqlIdent).join(', ');
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const sql = `INSERT INTO public.${sqlIdent(tbl)} (${colList}) VALUES (${placeholders})`;
        for (const row of inserts) {
          const vals = cols.map((c) => (row[c] !== null && typeof row[c] === 'object' ? JSON.stringify(row[c]) : row[c]));
          await neonClient.query(sql, vals);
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
          await neonClient.query(sql, vals);
        }
      }
    }

    // Apply DELETEs in reverse topological order (children before parents)
    if (allowDeletes) {
      for (const item of [...plan].reverse()) {
        if (item.deletes.length > 0) {
          await neonClient.query(
            `DELETE FROM public.${sqlIdent(item.tbl)} WHERE id = ANY($1)`,
            [item.deletes]
          );
        }
      }
    }

    await neonClient.query('COMMIT');
    console.log('\n✅ Rollback delta sync applied to Neon.');
  } catch (err) {
    await neonClient.query('ROLLBACK').catch(() => {});
    await supaClient.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    neonClient.release();
    supaClient.release();
    await neonPool.end();
    await supaPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Rollback script failed:', err.message);
  process.exit(1);
});
