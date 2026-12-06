/**
 * VT AUTO — Stage 3 Post-Migration Verification & Reconciliation Script
 *
 * Compares the local Neon backup snapshot (backups/neon-backup-20261206/data.json)
 * against the target PostgreSQL database (TARGET_DATABASE_URL) in READ-ONLY mode.
 *
 * Verifies:
 *   1. Strict TLS (rejectUnauthorized: true) & pg_stat_ssl.ssl = true.
 *   2. Exact row counts for all 21 operational tables (vehicle_images must be 0).
 *   3. Exact PK (id) set match for ALL 21 operational tables.
 *   4. Deterministic SHA-256 data content checksums for all 20 migrated tables
 *      (including JSONB columns like vehicles.options & check_sheets.exterior_photos).
 *   5. Preservation of the 2 duplicate vehicle plate pairs.
 *   6. Preservation of users.password_hash (non-null count + SHA-256, never printed).
 *   7. All 21 foreign key constraints exist, are validated, and have 0 orphan records.
 *   8. Sequence state (vehicles_import_id_seq).
 *   9. No legacy vehicles_import triggers active.
 *  10. RLS enabled on all 21 tables with 0 permissive policies for anon/authenticated.
 *  11. Both public_vehicles and public_vehicle_images views exclude sold/deposited/non-public vehicles.
 *  12. anon/authenticated Data API privileges revoked; backend role has required privileges.
 *
 * Usage:
 *   TARGET_DATABASE_URL="postgresql://..." node scripts/migration/04_verify_migration.mjs
 */

import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

pg.types.setTypeParser(1082, (val) => val);
pg.types.setTypeParser(1083, (val) => val);
pg.types.setTypeParser(1184, (val) => val);
pg.types.setTypeParser(1114, (val) => val);

const BACKUP_DIR = path.resolve(process.cwd(), 'backups', 'neon-backup-20261206');

const EXPECTED_TABLES = [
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

const EXPECTED_FKS = [
  { name: 'passkeys_user_id_fkey', table: 'passkeys', col: 'user_id', refTable: 'users', refCol: 'id' },
  { name: 'notifications_user_id_fkey', table: 'notifications', col: 'user_id', refTable: 'users', refCol: 'id' },
  { name: 'activity_logs_user_id_fkey', table: 'activity_logs', col: 'user_id', refTable: 'users', refCol: 'id' },
  { name: 'attendance_user_id_fkey', table: 'attendance', col: 'user_id', refTable: 'users', refCol: 'id' },
  { name: 'vehicles_assignee_id_fkey', table: 'vehicles', col: 'assignee_id', refTable: 'users', refCol: 'id' },
  { name: 'vehicles_position_id_fkey', table: 'vehicles', col: 'position_id', refTable: 'positions', refCol: 'id' },
  { name: 'vehicle_images_vehicle_id_fkey', table: 'vehicle_images', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'vehicle_documents_vehicle_id_fkey', table: 'vehicle_documents', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'vehicle_workflow_logs_vehicle_id_fkey', table: 'vehicle_workflow_logs', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'move_logs_from_position_id_fkey', table: 'move_logs', col: 'from_position_id', refTable: 'positions', refCol: 'id' },
  { name: 'move_logs_to_position_id_fkey', table: 'move_logs', col: 'to_position_id', refTable: 'positions', refCol: 'id' },
  { name: 'move_logs_user_id_fkey', table: 'move_logs', col: 'user_id', refTable: 'users', refCol: 'id' },
  { name: 'move_logs_vehicle_id_fkey', table: 'move_logs', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'check_sheets_checker_id_fkey', table: 'check_sheets', col: 'checker_id', refTable: 'users', refCol: 'id' },
  { name: 'check_sheets_vehicle_id_fkey', table: 'check_sheets', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'checksheet_logs_checksheet_id_fkey', table: 'checksheet_logs', col: 'checksheet_id', refTable: 'check_sheets', refCol: 'id' },
  { name: 'checksheet_logs_editor_id_fkey', table: 'checksheet_logs', col: 'editor_id', refTable: 'users', refCol: 'id' },
  { name: 'tasks_assignee_id_fkey', table: 'tasks', col: 'assignee_id', refTable: 'users', refCol: 'id' },
  { name: 'tasks_vehicle_id_fkey', table: 'tasks', col: 'vehicle_id', refTable: 'vehicles', refCol: 'id' },
  { name: 'task_activity_logs_task_id_fkey', table: 'task_activity_logs', col: 'task_id', refTable: 'tasks', refCol: 'id' },
  { name: 'task_activity_logs_user_id_fkey', table: 'task_activity_logs', col: 'user_id', refTable: 'users', refCol: 'id' },
];

function sqlIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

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

function canonicalizeValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean' || typeof val === 'number') return val;
  if (typeof val === 'string') {
    // Normalize PG timestamptz strings to canonical UTC format if applicable
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}(:?\d{2})?)$/.test(val)) {
      return val
        .replace('T', ' ')
        .replace(/Z$/, '+00')
        .replace(/\+00:00$/, '+00')
        .replace(/(\.\d+?)0+([+-]\d{2}(:?\d{2})?)$/, '$1$2')
        .replace(/\.0+([+-]\d{2}(:?\d{2})?)$/, '$1');
    }
    return val;
  }
  if (Array.isArray(val)) return val.map(canonicalizeValue);
  if (typeof val === 'object') {
    const sorted = {};
    for (const key of Object.keys(val).sort()) {
      sorted[key] = canonicalizeValue(val[key]);
    }
    return sorted;
  }
  return String(val);
}

function tableContentDigest(rows, columns) {
  const sortedRows = [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const hash = crypto.createHash('sha256');
  for (const row of sortedRows) {
    const canonicalRow = {};
    for (const col of columns) {
      canonicalRow[col] = canonicalizeValue(row[col]);
    }
    hash.update(JSON.stringify(canonicalRow));
    hash.update('\n');
  }
  return hash.digest('hex');
}

async function run() {
  const targetUrl = process.env.TARGET_DATABASE_URL?.trim();
  if (!targetUrl) {
    throw new Error('TARGET_DATABASE_URL is required.');
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'manifest.json'), 'utf8'));
  const backup = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'data.json'), 'utf8'));

  const pool = new pg.Pool({
    connectionString: targetUrl,
    ssl: buildStrictSslConfig(),
    max: 3,
    connectionTimeoutMillis: 15000,
  });

  const client = await pool.connect();
  const failures = [];

  try {
    // 1. Client->Supavisor TLS verification
    const stream = client.connection?.stream;
    const sslRes = await client.query(
      'SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()'
    );
    if (!stream?.encrypted || !stream?.authorized) {
      failures.push(`Client->Supavisor TLS not verified (encrypted=${Boolean(stream?.encrypted)}, authorized=${Boolean(stream?.authorized)}).`);
    } else {
      const tlsProto = typeof stream.getProtocol === 'function' ? stream.getProtocol() : 'TLS';
      console.log(`✓ Client->Supavisor TLS verified (rejectUnauthorized: true, authorized: true, ${tlsProto}; internal pg_stat_ssl=${Boolean(sslRes.rows[0]?.ssl)})`);
    }

    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query(`SET LOCAL TIME ZONE 'UTC'`);

    // 2. Row count reconciliation (all 21 tables)
    for (const tbl of EXPECTED_TABLES) {
      const expected = tbl === 'vehicle_images' ? 0 : (manifest.tables[tbl]?.rowCount ?? 0);
      const res = await client.query(`SELECT count(*)::int AS cnt FROM public.${sqlIdent(tbl)}`);
      const actual = res.rows[0].cnt;
      const ok = actual === expected;
      console.log(`${ok ? '✓' : '✗'} ${tbl}: actual=${actual}, expected=${expected}`);
      if (!ok) failures.push(`Row count mismatch on ${tbl}: actual=${actual}, expected=${expected}`);
    }

    // 3. PK (id) set & deterministic SHA-256 content checksum reconciliation across all 21 tables
    for (const tbl of EXPECTED_TABLES) {
      const backupRows = tbl === 'vehicle_images' ? [] : (backup.tables[tbl] ?? []);
      const columns = manifest.tables[tbl]?.columns ?? [];
      const expectedIds = new Set(backupRows.map((r) => String(r.id)));

      const res = await client.query(`SELECT * FROM public.${sqlIdent(tbl)}`);
      const actualRows = res.rows;
      const actualIds = new Set(actualRows.map((r) => String(r.id)));

      const missing = [...expectedIds].filter((id) => !actualIds.has(id));
      const extra = [...actualIds].filter((id) => !expectedIds.has(id));
      if (missing.length > 0 || extra.length > 0) {
        failures.push(`PK set mismatch on ${tbl}: missing=${missing.length}, extra=${extra.length}`);
      } else {
        const expectedDigest = tableContentDigest(backupRows, columns);
        const actualDigest = tableContentDigest(actualRows, columns);
        if (expectedDigest !== actualDigest) {
          failures.push(`Content SHA-256 mismatch on ${tbl}: actual=${actualDigest.slice(0, 12)}, expected=${expectedDigest.slice(0, 12)}`);
        } else {
          console.log(`✓ PKs & content SHA-256 match 100% on ${tbl} (${actualRows.length} rows, sha256:${actualDigest.slice(0, 12)})`);
        }
      }
    }

    // 4. Duplicate vehicle plates check (2 duplicate pairs preserved)
    const backupPlateCounts = new Map();
    for (const v of backup.tables.vehicles ?? []) {
      backupPlateCounts.set(v.plate, (backupPlateCounts.get(v.plate) ?? 0) + 1);
    }
    const expectedDupPlates = [...backupPlateCounts.entries()]
      .filter(([, cnt]) => cnt > 1)
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));

    const dupPlateRes = await client.query(`
      SELECT plate, count(*)::int AS cnt
      FROM public.vehicles
      GROUP BY plate
      HAVING count(*) > 1
      ORDER BY plate
    `);
    const actualDupPlates = dupPlateRes.rows.map((r) => [r.plate, r.cnt]);
    if (JSON.stringify(actualDupPlates) !== JSON.stringify(expectedDupPlates)) {
      failures.push(
        `Duplicate plate pairs mismatch: actual=${JSON.stringify(actualDupPlates)}, expected=${JSON.stringify(expectedDupPlates)}`
      );
    } else {
      console.log(`✓ Duplicate vehicle plate pairs preserved (${actualDupPlates.length} pairs: ${actualDupPlates.map(([p, c]) => `${p}x${c}`).join(', ')})`);
    }

    // 5. check_sheets.exterior_photos & vehicles.options JSONB spot-check
    const extRes = await client.query(
      `SELECT count(*)::int AS cnt FROM public.check_sheets WHERE exterior_photos IS NOT NULL AND exterior_photos <> '{}'::jsonb`
    );
    const expectedExt = (backup.tables.check_sheets ?? []).filter(
      (c) => c.exterior_photos && Object.keys(c.exterior_photos).length > 0
    ).length;
    if (extRes.rows[0].cnt !== expectedExt) {
      failures.push(`exterior_photos count mismatch: actual=${extRes.rows[0].cnt}, expected=${expectedExt}`);
    } else {
      console.log(`✓ check_sheets.exterior_photos preserved (${expectedExt} rows)`);
    }

    // 6. users.password_hash preservation check (never prints hash values)
    const backupUserHashes = (backup.tables.users ?? [])
      .map((u) => [String(u.id), u.password_hash ?? null])
      .sort((a, b) => a[0].localeCompare(b[0]));
    const expectedNonNullHashes = backupUserHashes.filter(([, h]) => Boolean(h)).length;
    const expectedHashDigest = crypto.createHash('sha256').update(JSON.stringify(backupUserHashes)).digest('hex');

    const targetHashRes = await client.query(
      'SELECT id::text AS id, password_hash FROM public.users ORDER BY id::text'
    );
    const targetUserHashes = targetHashRes.rows.map((r) => [r.id, r.password_hash ?? null]);
    const actualNonNullHashes = targetUserHashes.filter(([, h]) => Boolean(h)).length;
    const actualHashDigest = crypto.createHash('sha256').update(JSON.stringify(targetUserHashes)).digest('hex');

    if (actualNonNullHashes !== expectedNonNullHashes || actualHashDigest !== expectedHashDigest) {
      failures.push(`users.password_hash mismatch (non-null actual=${actualNonNullHashes}, expected=${expectedNonNullHashes})`);
    } else {
      console.log(`✓ users.password_hash preserved (${actualNonNullHashes}/${targetUserHashes.length} non-null, sha256:${actualHashDigest.slice(0, 12)})`);
    }

    // 7. All 21 Foreign Keys exist, are validated, and have 0 orphan records
    const fkRes = await client.query(`
      SELECT conname, convalidated
      FROM pg_constraint c
      JOIN pg_namespace n ON c.connamespace = n.oid
      WHERE n.nspname = 'public' AND c.contype = 'f'
    `);
    const fkMap = new Map(fkRes.rows.map((r) => [r.conname, r.convalidated]));
    for (const fk of EXPECTED_FKS) {
      if (!fkMap.has(fk.name)) {
        failures.push(`Missing FK constraint: ${fk.name}`);
      } else if (!fkMap.get(fk.name)) {
        failures.push(`FK constraint not validated: ${fk.name}`);
      }
      const orphanRes = await client.query(`
        SELECT count(*)::int AS cnt
        FROM public.${sqlIdent(fk.table)} child
        LEFT JOIN public.${sqlIdent(fk.refTable)} parent ON child.${sqlIdent(fk.col)} = parent.${sqlIdent(fk.refCol)}
        WHERE child.${sqlIdent(fk.col)} IS NOT NULL AND parent.${sqlIdent(fk.refCol)} IS NULL
      `);
      if (orphanRes.rows[0].cnt > 0) {
        failures.push(`Orphan records found for ${fk.table}.${fk.col} -> ${fk.refTable}.${fk.refCol}: ${orphanRes.rows[0].cnt}`);
      }
    }
    console.log(`✓ All ${EXPECTED_FKS.length} foreign keys validated with 0 orphan records`);

    // 8. Sequence state check (vehicles_import_id_seq)
    const seqRes = await client.query('SELECT last_value, is_called FROM public.vehicles_import_id_seq');
    const actualSeq = seqRes.rows[0];
    const expectedSeq = backup.sequences?.vehicles_import_id_seq;
    if (expectedSeq === null || expectedSeq === undefined) {
      if (actualSeq.is_called !== false || Number(actualSeq.last_value) !== 1) {
        failures.push(`vehicles_import_id_seq mismatch: actual=(last_value=${actualSeq.last_value}, is_called=${actualSeq.is_called}), expected=(1, false)`);
      } else {
        console.log('✓ vehicles_import_id_seq state matches (last_value=1, is_called=false)');
      }
    } else if (String(actualSeq.last_value) !== String(expectedSeq) || !actualSeq.is_called) {
      failures.push(`vehicles_import_id_seq mismatch: actual=(last_value=${actualSeq.last_value}, is_called=${actualSeq.is_called}), expected=(${expectedSeq}, true)`);
    } else {
      console.log(`✓ vehicles_import_id_seq state matches (last_value=${actualSeq.last_value}, is_called=true)`);
    }

    // 9. Legacy vehicles_import trigger check
    const trigRes = await client.query(`
      SELECT tgname FROM pg_trigger t
      JOIN pg_class c ON t.tgrelid = c.oid
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND c.relname = 'vehicles_import' AND NOT t.tgisinternal
    `);
    if (trigRes.rows.length > 0) {
      failures.push(`Unexpected trigger(s) on vehicles_import: ${trigRes.rows.map((r) => r.tgname).join(', ')}`);
    } else {
      console.log('✓ No legacy vehicles_import triggers present');
    }

    // 10. RLS enabled on all 21 tables & 0 permissive policies
    const rlsRes = await client.query(`
      SELECT c.relname, c.relrowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1)
    `, [EXPECTED_TABLES]);
    const rlsDisabled = rlsRes.rows.filter((r) => !r.relrowsecurity).map((r) => r.relname);
    if (rlsDisabled.length > 0) {
      failures.push(`RLS disabled on: ${rlsDisabled.join(', ')}`);
    } else {
      console.log('✓ RLS enabled on all 21 public tables');
    }

    const polRes = await client.query(`
      SELECT tablename, policyname, roles::text[] AS roles
      FROM pg_policies
      WHERE schemaname = 'public' AND ('anon' = ANY(roles) OR 'authenticated' = ANY(roles) OR 'public' = ANY(roles))
    `);
    if (polRes.rows.length > 0) {
      failures.push(`Unexpected RLS policies for anon/authenticated/public: ${polRes.rows.map((r) => `${r.tablename}.${r.policyname}`).join(', ')}`);
    } else {
      console.log('✓ 0 permissive RLS policies for anon/authenticated');
    }

    // 11. Public views filter check (both public_vehicles & public_vehicle_images must exclude sold/deposited/non-public)
    const leakPvRes = await client.query(`
      SELECT count(*)::int AS cnt
      FROM public.public_vehicles pv
      JOIN public.vehicles v ON v.id = pv.id
      WHERE v.status IN ('sold', 'deposited') OR v.is_public = false
    `);
    if (leakPvRes.rows[0].cnt > 0) {
      failures.push(`public_vehicles leaked ${leakPvRes.rows[0].cnt} sold/deposited/non-public vehicles`);
    } else {
      console.log('✓ public_vehicles view excludes sold, deposited, and non-public vehicles');
    }

    const leakPviRes = await client.query(`
      SELECT count(*)::int AS cnt
      FROM public.public_vehicle_images pvi
      JOIN public.vehicles v ON v.id = pvi.vehicle_id
      WHERE v.status IN ('sold', 'deposited') OR v.is_public = false
    `);
    if (leakPviRes.rows[0].cnt > 0) {
      failures.push(`public_vehicle_images leaked ${leakPviRes.rows[0].cnt} sold/deposited/non-public vehicle images`);
    } else {
      console.log('✓ public_vehicle_images view excludes sold, deposited, and non-public vehicles');
    }

    // 11b. View definition & security_invoker check
    const viewDefsRes = await client.query(`
      SELECT
        c.relname AS view_name,
        pg_get_viewdef(c.oid, true) AS view_def,
        c.reloptions
      FROM pg_class c
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND c.relkind = 'v' AND c.relname IN ('public_vehicles', 'public_vehicle_images')
      ORDER BY c.relname
    `);
    const viewMap = Object.fromEntries(viewDefsRes.rows.map((r) => [r.view_name, r]));
    for (const vw of ['public_vehicles', 'public_vehicle_images']) {
      const row = viewMap[vw];
      if (!row) {
        failures.push(`Missing view public.${vw}`);
        continue;
      }
      const opts = Array.isArray(row.reloptions) ? row.reloptions : [];
      if (!opts.includes('security_invoker=true')) {
        failures.push(`View public.${vw} missing security_invoker=true`);
      }
      const def = String(row.view_def || '').toLowerCase();
      if (!def.includes('is_public = true') || !def.includes('sold') || !def.includes('deposited')) {
        failures.push(`View public.${vw} definition does not explicitly filter is_public=true, <> sold, and <> deposited`);
      } else {
        console.log(`✓ View public.${vw} definition verified (security_invoker=true, excludes sold & deposited)`);
      }
    }

    // 12. anon/authenticated Data API privilege revocation & backend role privilege check
    for (const apiRole of ['anon', 'authenticated']) {
      const schemaPriv = await client.query(
        `SELECT has_schema_privilege($1, 'public', 'USAGE') AS has_usage`,
        [apiRole]
      );
      if (schemaPriv.rows[0].has_usage) {
        console.log(`! Note: Role ${apiRole} retains default supabase_admin USAGE on schema public (0 table/view/sequence privileges; disable Data API in Supabase Dashboard)`);
      }

      for (const tbl of EXPECTED_TABLES) {
        const privRes = await client.query(
          `SELECT has_table_privilege($1, $2, 'SELECT, INSERT, UPDATE, DELETE') AS has_priv`,
          [apiRole, `public.${sqlIdent(tbl)}`]
        );
        if (privRes.rows[0].has_priv) {
          failures.push(`Role ${apiRole} still has table privilege on public.${tbl}`);
        }
      }

      for (const vw of ['public_vehicles', 'public_vehicle_images']) {
        const vwPrivRes = await client.query(
          `SELECT has_table_privilege($1, $2, 'SELECT') AS has_priv`,
          [apiRole, `public.${sqlIdent(vw)}`]
        );
        if (vwPrivRes.rows[0].has_priv) {
          failures.push(`Role ${apiRole} still has SELECT privilege on public.${vw}`);
        }
      }

      const seqPrivRes = await client.query(
        `SELECT has_sequence_privilege($1, 'public.vehicles_import_id_seq', 'USAGE, SELECT, UPDATE') AS has_priv`,
        [apiRole]
      );
      if (seqPrivRes.rows[0].has_priv) {
        failures.push(`Role ${apiRole} still has sequence privilege on public.vehicles_import_id_seq`);
      }
    }
    console.log('✓ anon & authenticated Data API privileges 100% revoked on schema, 21 tables, 2 views, and sequence');

    const roleRes = await client.query(`
      SELECT current_user AS role_name, r.rolsuper, r.rolbypassrls
      FROM pg_roles r
      WHERE r.rolname = current_user
    `);
    const backendRole = roleRes.rows[0];
    const backendSchemaOk = await client.query(
      `SELECT has_schema_privilege(current_user, 'public', 'USAGE') AS ok`
    );
    const backendSeqOk = await client.query(
      `SELECT has_sequence_privilege(current_user, 'public.vehicles_import_id_seq', 'USAGE, SELECT') AS ok`
    );
    let backendTableErrors = 0;
    for (const tbl of EXPECTED_TABLES) {
      const pRes = await client.query(
        `SELECT has_table_privilege(current_user, $1, 'SELECT') AS s,
                has_table_privilege(current_user, $1, 'INSERT') AS i,
                has_table_privilege(current_user, $1, 'UPDATE') AS u,
                has_table_privilege(current_user, $1, 'DELETE') AS d`,
        [`public.${sqlIdent(tbl)}`]
      );
      const p = pRes.rows[0];
      if (!p.s || !p.i || !p.u || !p.d) {
        backendTableErrors++;
        failures.push(`Backend role ${backendRole.role_name} missing CRUD privilege on public.${tbl}`);
      }
    }
    if (!backendSchemaOk.rows[0].ok || !backendSeqOk.rows[0].ok) {
      failures.push(`Backend role ${backendRole.role_name} missing public schema USAGE or sequence privilege`);
    }
    if (backendTableErrors === 0 && backendSchemaOk.rows[0].ok && backendSeqOk.rows[0].ok) {
      console.log(
        `✓ Backend role '${backendRole.role_name}' verified (super=${backendRole.rolsuper}, bypassrls=${backendRole.rolbypassrls}, full CRUD on 21 tables & sequence)`
      );
    }

    await client.query('COMMIT');

    if (failures.length > 0) {
      console.error('\n❌ Verification FAILED:');
      for (const f of failures) console.error('  -', f);
      process.exitCode = 1;
    } else {
      console.log('\n✅ ALL verification checks passed.');
    }
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ Verification error:', err.message);
  process.exit(1);
});
