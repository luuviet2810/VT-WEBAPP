import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { config } from '../config/index.js';

const __filename = typeof import.meta.url === 'string' && import.meta.url.startsWith('file:')
  ? fileURLToPath(import.meta.url)
  : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

const { Pool } = pg;

// Parse PostgreSQL DATE columns (OID 1082) directly as 'YYYY-MM-DD' strings,
// preventing node-pg from converting them to JavaScript Date objects which serialize to UTC ISO timestamps (T...Z).
pg.types.setTypeParser(1082, (val: string) => val);

export interface DatabaseHealthResult {
  ok: boolean;
  version?: string;
  latencyMs?: number;
  database?: string;
  activeConnections?: number;
  error?: string;
}

let pool: pg.Pool | null = null;

function resolveCaPath(caPath: string): string | null {
  if (path.isAbsolute(caPath)) {
    return fs.existsSync(caPath) ? caPath : null;
  }
  const candidates = [
    path.resolve(process.cwd(), caPath),
    path.resolve(__dirname, '../../', caPath),
    path.resolve(__dirname, '../../../', caPath),
    path.resolve(__dirname, '../../certs', path.basename(caPath)),
    path.resolve(__dirname, '../../../certs', path.basename(caPath)),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function buildSslOptions(): pg.PoolConfig['ssl'] {
  const connUrl = config.database.url || '';
  if (
    process.env.DB_SSL_DISABLED === 'true' ||
    connUrl.includes('sslmode=disable') ||
    connUrl.includes('127.0.0.1') ||
    connUrl.includes('@localhost:')
  ) {
    return false;
  }
  const caPem = config.database.sslCaPem;
  if (caPem && caPem.includes('BEGIN CERTIFICATE')) {
    return {
      rejectUnauthorized: true,
      ca: caPem.replace(/\\n/g, '\n'),
    };
  }
  const caPath = config.database.sslCaPath;
  if (caPath) {
    const resolved = resolveCaPath(caPath);
    if (!resolved) {
      throw new Error(`[Database] DB_SSL_CA file not found: ${caPath}`);
    }
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(resolved, 'utf8'),
    };
  }
  return {
    rejectUnauthorized: config.database.sslRejectUnauthorized,
  };
}

export function getDatabasePool(): pg.Pool {
  if (!pool) {
    if (!config.database.url) {
      throw new Error('[Database] DATABASE_URL is not configured in environment');
    }

    pool = new Pool({
      connectionString: config.database.url,
      ssl: buildSslOptions(),
      max: config.database.maxConnections,
      idleTimeoutMillis: config.database.idleTimeoutMillis,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });

    pool.on('error', (err) => {
      console.error('[Database Pool Error] Unexpected idle client error:', err.message);
    });
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<pg.QueryResult<T>> {
  const p = getDatabasePool();
  return p.query<T>(text, params);
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const startTime = Date.now();
  try {
    const p = getDatabasePool();
    const result = await p.query<{ version: string; current_database: string }>(
      'SELECT version(), current_database()'
    );
    const latencyMs = Date.now() - startTime;
    const row = result.rows[0];

    return {
      ok: true,
      version: row ? row.version.split(' on ')[0] : 'PostgreSQL',
      database: row ? row.current_database : undefined,
      latencyMs,
      activeConnections: p.totalCount,
    };
  } catch (err: any) {
    return {
      ok: false,
      latencyMs: Date.now() - startTime,
      error: err.message || 'Database connection failed',
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
