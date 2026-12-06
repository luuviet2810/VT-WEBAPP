/**
 * VT AUTO — Full Logical Backup from Live Neon PostgreSQL
 *
 * Uses a single REPEATABLE READ READ ONLY transaction via node-pg to export:
 *   - schema.sql      (exact live DDL from pg_catalog, PG17-compatible)
 *   - data.sql        (topologically ordered INSERT statements + sequence setval)
 *   - data.json       (lossless JSON snapshot per table + sequence state)
 *   - manifest.json   (row counts, SHA-256 checksums, pg version, timestamp)
 *
 * Output directory: backups/neon-backup-20261206/ (gitignored via backups/)
 * NEVER modifies Neon data. NEVER prints secrets.
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import pg from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'gara-bot-server/.env') });

// Parse DATE (OID 1082) as exact 'YYYY-MM-DD' string (same as gara-bot-server/src/database/index.ts)
pg.types.setTypeParser(1082, (val) => val);
// Parse TIME (OID 1083) as exact 'HH:MM:SS' string
pg.types.setTypeParser(1083, (val) => val);
// Parse TIMESTAMPTZ (OID 1184) and TIMESTAMP (OID 1114) as raw string so microsecond precision is preserved
pg.types.setTypeParser(1184, (val) => val);
pg.types.setTypeParser(1114, (val) => val);

const BACKUP_DIR = path.resolve(process.cwd(), 'backups', 'neon-backup-20261206');

// Topological insert order respecting all 21 Foreign Keys
const TABLE_ORDER = [
  '_neon_migrations',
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

function sqlLiteral(val, formattedType) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (formattedType === 'jsonb' || formattedType === 'json') {
    const jsonStr = typeof val === 'string' ? val : JSON.stringify(val);
    return `'${jsonStr.replace(/'/g, "''")}'::${formattedType}`;
  }
  const str = String(val);
  return `'${str.replace(/'/g, "''")}'`;
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function run() {
  const connStr = process.env.DATABASE_URL;
  if (!connStr) {
    throw new Error('DATABASE_URL is not configured in .env');
  }

  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const pool = new pg.Pool({
    connectionString: connStr,
    ssl: { rejectUnauthorized: true },
  });

  const client = await pool.connect();

  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const dbMeta = await client.query('SELECT version(), current_database()');
    const pgVersion = dbMeta.rows[0].version;
    const dbName = dbMeta.rows[0].current_database;

    // 1. Extract Enums
    const enumsRes = await client.query(`
      SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
      FROM pg_type t
      JOIN pg_enum e ON t.oid = e.enumtypid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
      GROUP BY t.typname
      ORDER BY t.typname
    `);

    // 2. Extract Sequences
    const seqsRes = await client.query(`
      SELECT sequencename, data_type, start_value, min_value, max_value, increment_by, cycle, last_value
      FROM pg_sequences
      WHERE schemaname = 'public'
      ORDER BY sequencename
    `);

    // 3. Extract Columns
    const colsRes = await client.query(`
      SELECT
        c.relname AS table_name,
        a.attnum,
        a.attname AS column_name,
        pg_catalog.format_type(a.atttypid, a.atttypmod) AS formatted_type,
        a.attnotnull AS not_null,
        pg_get_expr(d.adbin, d.adrelid) AS default_expr
      FROM pg_attribute a
      JOIN pg_class c ON a.attrelid = c.oid
      JOIN pg_namespace n ON c.relnamespace = n.oid
      LEFT JOIN pg_attrdef d ON a.attrelid = d.adrelid AND a.attnum = d.adnum
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY c.relname, a.attnum
    `);

    // 4. Extract Constraints (ignore PG18 contype = 'n' inline NOT NULL constraints for PG17 compatibility)
    const consRes = await client.query(`
      SELECT
        c.relname AS table_name,
        con.conname AS constraint_name,
        con.contype AS constraint_type,
        pg_get_constraintdef(con.oid, true) AS definition
      FROM pg_constraint con
      JOIN pg_class c ON con.conrelid = c.oid
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND con.contype IN ('p', 'u', 'c', 'f')
      ORDER BY c.relname, con.contype, con.conname
    `);

    // 5. Extract Non-constraint Indexes
    const idxsRes = await client.query(`
      SELECT
        t.relname AS table_name,
        i.relname AS index_name,
        pg_get_indexdef(ix.indexrelid) AS index_def
      FROM pg_index ix
      JOIN pg_class t ON ix.indrelid = t.oid
      JOIN pg_class i ON ix.indexrelid = i.oid
      JOIN pg_namespace n ON t.relnamespace = n.oid
      WHERE n.nspname = 'public'
        AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = ix.indexrelid)
      ORDER BY t.relname, i.relname
    `);

    // 6. Extract Views
    const viewsRes = await client.query(`
      SELECT c.relname AS view_name, pg_get_viewdef(c.oid, true) AS view_def
      FROM pg_class c
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE n.nspname = 'public' AND c.relkind = 'v'
      ORDER BY c.relname
    `);

    // Verify all tables in DB are covered by TABLE_ORDER
    const dbTables = [...new Set(colsRes.rows.map((r) => r.table_name))];
    const missingFromOrder = dbTables.filter((t) => !TABLE_ORDER.includes(t));
    if (missingFromOrder.length > 0) {
      throw new Error(`Unmapped tables found in Neon public schema: ${missingFromOrder.join(', ')}`);
    }

    // Build schema.sql
    const schemaLines = [];
    schemaLines.push('-- ============================================================');
    schemaLines.push('-- VT AUTO — Full Live Schema Backup (Neon PostgreSQL)');
    schemaLines.push(`-- Source DB: ${dbName} | Captured: ${new Date().toISOString()}`);
    schemaLines.push('-- PG17-compatible DDL (inline NOT NULL, no PG18 contype=n)');
    schemaLines.push('-- ============================================================\n');
    schemaLines.push('BEGIN;\n');

    schemaLines.push('-- 1. ENUM TYPES');
    for (const e of enumsRes.rows) {
      const labelsList = Array.isArray(e.labels)
        ? e.labels
        : String(e.labels).replace(/^\{|\}$/g, '').split(',');
      const labelsSql = labelsList.map((l) => `'${l.replace(/'/g, "''")}'`).join(', ');
      schemaLines.push(`DO $$ BEGIN`);
      schemaLines.push(`  CREATE TYPE public.${sqlIdent(e.typname)} AS ENUM (${labelsSql});`);
      schemaLines.push(`EXCEPTION WHEN duplicate_object THEN NULL; END $$;\n`);
    }

    schemaLines.push('-- 2. SEQUENCES (pre-table for nextval defaults)');
    for (const s of seqsRes.rows) {
      schemaLines.push(
        `CREATE SEQUENCE IF NOT EXISTS public.${sqlIdent(s.sequencename)} AS ${s.data_type} INCREMENT BY ${s.increment_by} MINVALUE ${s.min_value} MAXVALUE ${s.max_value} START WITH ${s.start_value}${s.cycle ? ' CYCLE' : ' NO CYCLE'};`
      );
    }
    schemaLines.push('');

    schemaLines.push('-- 3. TABLES (with PK, UNIQUE, CHECK constraints)');
    for (const tbl of TABLE_ORDER) {
      const tCols = colsRes.rows.filter((c) => c.table_name === tbl);
      if (tCols.length === 0) continue;
      const tCons = consRes.rows.filter((c) => c.table_name === tbl && c.constraint_type !== 'f');

      const entries = [];
      for (const c of tCols) {
        let def = `  ${sqlIdent(c.column_name)} ${c.formatted_type}`;
        if (c.not_null) def += ' NOT NULL';
        if (c.default_expr) def += ` DEFAULT ${c.default_expr}`;
        entries.push(def);
      }
      for (const con of tCons) {
        entries.push(`  CONSTRAINT ${sqlIdent(con.constraint_name)} ${con.definition}`);
      }

      schemaLines.push(`CREATE TABLE IF NOT EXISTS public.${sqlIdent(tbl)} (`);
      schemaLines.push(entries.join(',\n'));
      schemaLines.push(');\n');
    }

    schemaLines.push('-- 4. SEQUENCE OWNERSHIP');
    for (const c of colsRes.rows) {
      if (c.default_expr && c.default_expr.startsWith('nextval(')) {
        const m = c.default_expr.match(/nextval\('([^']+)'::regclass\)/);
        if (m) {
          schemaLines.push(`ALTER SEQUENCE public.${sqlIdent(m[1])} OWNED BY public.${sqlIdent(c.table_name)}.${sqlIdent(c.column_name)};`);
        }
      }
    }
    schemaLines.push('');

    schemaLines.push('-- 5. FOREIGN KEY CONSTRAINTS');
    for (const tbl of TABLE_ORDER) {
      const fks = consRes.rows.filter((c) => c.table_name === tbl && c.constraint_type === 'f');
      for (const fk of fks) {
        schemaLines.push(`ALTER TABLE public.${sqlIdent(tbl)} DROP CONSTRAINT IF EXISTS ${sqlIdent(fk.constraint_name)};`);
        schemaLines.push(`ALTER TABLE public.${sqlIdent(tbl)} ADD CONSTRAINT ${sqlIdent(fk.constraint_name)} ${fk.definition};`);
      }
    }
    schemaLines.push('');

    schemaLines.push('-- 6. SECONDARY & PARTIAL INDEXES');
    for (const idx of idxsRes.rows) {
      const def = idx.index_def.replace(/^CREATE (UNIQUE )?INDEX /, 'CREATE $1INDEX IF NOT EXISTS ');
      schemaLines.push(`${def};`);
    }
    schemaLines.push('');

    schemaLines.push('-- 7. VIEWS');
    for (const v of viewsRes.rows) {
      schemaLines.push(`CREATE OR REPLACE VIEW public.${sqlIdent(v.view_name)} AS\n${v.view_def}\n`);
    }

    schemaLines.push('COMMIT;');
    const schemaSql = schemaLines.join('\n');

    // Build data.sql + data.json
    const dataLines = [];
    dataLines.push('-- ============================================================');
    dataLines.push('-- VT AUTO — Full Data Backup (Neon PostgreSQL)');
    dataLines.push(`-- Snapshot isolation: REPEATABLE READ READ ONLY (${new Date().toISOString()})`);
    dataLines.push('-- ============================================================\n');
    dataLines.push('BEGIN;\n');

    const jsonData = {};
    const tableManifest = {};

    for (const tbl of TABLE_ORDER) {
      const tCols = colsRes.rows.filter((c) => c.table_name === tbl);
      if (tCols.length === 0) continue;

      const colNames = tCols.map((c) => c.column_name);
      const colTypes = Object.fromEntries(tCols.map((c) => [c.column_name, c.formatted_type]));
      const selectList = colNames.map((n) => sqlIdent(n)).join(', ');
      const orderBy = colNames.includes('id') ? ' ORDER BY id ASC' : '';

      const rowsRes = await client.query(`SELECT ${selectList} FROM public.${sqlIdent(tbl)}${orderBy}`);
      jsonData[tbl] = rowsRes.rows;
      tableManifest[tbl] = {
        rowCount: rowsRes.rows.length,
        columns: colNames,
      };

      dataLines.push(`-- Table: ${tbl} (${rowsRes.rows.length} rows)`);
      if (rowsRes.rows.length > 0) {
        const quotedCols = colNames.map(sqlIdent).join(', ');
        for (const row of rowsRes.rows) {
          const vals = colNames.map((cn) => sqlLiteral(row[cn], colTypes[cn])).join(', ');
          dataLines.push(`INSERT INTO public.${sqlIdent(tbl)} (${quotedCols}) VALUES (${vals});`);
        }
      }
      dataLines.push('');
    }

    dataLines.push('-- Sequence values');
    const sequenceManifest = {};
    for (const s of seqsRes.rows) {
      sequenceManifest[s.sequencename] = s.last_value;
      if (s.last_value !== null) {
        dataLines.push(`SELECT setval('public.${s.sequencename}', ${s.last_value}, true);`);
      } else {
        dataLines.push(`SELECT setval('public.${s.sequencename}', 1, false);`);
      }
    }

    dataLines.push('\nCOMMIT;');
    const dataSql = dataLines.join('\n');
    const fullSql = schemaSql + '\n\n' + dataSql;

    const schemaPath = path.join(BACKUP_DIR, 'schema.sql');
    const dataPath = path.join(BACKUP_DIR, 'data.sql');
    const fullPath = path.join(BACKUP_DIR, 'full_backup.sql');
    const jsonPath = path.join(BACKUP_DIR, 'data.json');
    const manifestPath = path.join(BACKUP_DIR, 'manifest.json');

    fs.writeFileSync(schemaPath, schemaSql, 'utf8');
    fs.writeFileSync(dataPath, dataSql, 'utf8');
    fs.writeFileSync(fullPath, fullSql, 'utf8');
    const jsonText = JSON.stringify({ tables: jsonData, sequences: sequenceManifest }, null, 2);
    fs.writeFileSync(jsonPath, jsonText, 'utf8');

    const manifest = {
      createdAt: new Date().toISOString(),
      sourceDatabase: dbName,
      sourcePgVersion: pgVersion,
      tableOrder: TABLE_ORDER,
      tables: tableManifest,
      sequences: sequenceManifest,
      enumsCount: enumsRes.rows.length,
      views: viewsRes.rows.map((v) => v.view_name),
      checksumsSha256: {
        'schema.sql': sha256(schemaSql),
        'data.sql': sha256(dataSql),
        'full_backup.sql': sha256(fullSql),
        'data.json': sha256(jsonText),
      },
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    await client.query('COMMIT');

    console.log('✅ Full Neon backup completed successfully!');
    console.log('   Location: backups/neon-backup-20261206/');
    console.log('   Tables backed up:', Object.keys(tableManifest).length);
    console.log('   Row counts:', Object.fromEntries(Object.entries(tableManifest).map(([k, v]) => [k, v.rowCount])));
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('❌ Backup failed:', err.message);
  process.exit(1);
});
