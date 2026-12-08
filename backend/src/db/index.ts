import { Pool, PoolConfig, QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const MANAGED_SSL_MODES = new Set(['require', 'no-verify', 'prefer']);
const STRICT_SSL_MODES = new Set(['verify-ca', 'verify-full']);

/**
 * Builds PostgreSQL PoolConfig with SSL (`rejectUnauthorized: false`) enabled for
 * hosted/external connections (`.render.com`, `sslmode=require`/`no-verify`, or
 * non-localhost `NODE_ENV=production` connections) while keeping local non-SSL
 * Docker/localhost connections working.
 */
export function buildPoolConfig(
  databaseUrl: string,
  nodeEnv: string,
  poolOptions: { min?: number; max?: number } = {}
): PoolConfig {
  const baseConfig: PoolConfig = {
    connectionString: databaseUrl,
    min: poolOptions.min ?? env.DATABASE_POOL_MIN,
    max: poolOptions.max ?? env.DATABASE_POOL_MAX,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  };

  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    parsedUrl = null;
  }

  if (!parsedUrl) {
    const hasSslMode = /sslmode=(require|no-verify|prefer)/i.test(databaseUrl);
    const isRenderUrl = /\.render\.com(?:[:/?#]|$)/i.test(databaseUrl);
    const isLocalUrl = /@(localhost|127\.0\.0\.1|\[::1\])(?:[:/?#]|$)/i.test(databaseUrl);
    if (isRenderUrl || hasSslMode || (nodeEnv === 'production' && !isLocalUrl)) {
      return {
        ...baseConfig,
        connectionTimeoutMillis: 10000,
        ssl: { rejectUnauthorized: false }
      };
    }
    return baseConfig;
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const sslMode = parsedUrl.searchParams.get('sslmode')?.toLowerCase();
  const sslParam = parsedUrl.searchParams.get('ssl')?.toLowerCase();
  const hasCertConfig =
    parsedUrl.searchParams.has('sslrootcert') ||
    parsedUrl.searchParams.has('sslcert') ||
    parsedUrl.searchParams.has('sslkey');

  if (sslMode === 'disable' || sslParam === 'false' || sslParam === '0') {
    return {
      ...baseConfig,
      ssl: false
    };
  }

  if (hasCertConfig || (sslMode && STRICT_SSL_MODES.has(sslMode))) {
    return {
      ...baseConfig,
      connectionTimeoutMillis: 10000
    };
  }

  const isLocalHost = LOCAL_HOSTNAMES.has(hostname);
  const isRenderHost = hostname === 'render.com' || hostname.endsWith('.render.com');
  const hasManagedSslMode = sslMode !== undefined && MANAGED_SSL_MODES.has(sslMode);
  const hasManagedSslParam = sslParam === 'true' || sslParam === '1' || sslParam === 'no-verify';

  if (
    isRenderHost ||
    hasManagedSslMode ||
    hasManagedSslParam ||
    (nodeEnv === 'production' && !isLocalHost)
  ) {
    // Strip sslmode/ssl params so pg-connection-string does not overwrite
    // our explicit `ssl: { rejectUnauthorized: false }` option with `{}`.
    if (hasManagedSslMode) {
      parsedUrl.searchParams.delete('sslmode');
    }
    if (hasManagedSslParam) {
      parsedUrl.searchParams.delete('ssl');
    }

    return {
      ...baseConfig,
      connectionString:
        hasManagedSslMode || hasManagedSslParam ? parsedUrl.toString() : databaseUrl,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: false }
    };
  }

  return baseConfig;
}

export const pool = new Pool(buildPoolConfig(env.DATABASE_URL, env.NODE_ENV));

// Pool error listener to avoid unhandled process crashes
pool.on('error', (err) => {
  // Log message only, never log connection strings or credentials
  console.error('[DB] Unexpected error on idle client:', err.message);
});

/**
 * Safe query execution helper using parameterized queries.
 * Note: Query parameters are strictly NOT logged to prevent PII exposure.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  const res = await pool.query<T>(text, params);
  const duration = Date.now() - start;

  if (env.LOG_LEVEL === 'debug' || env.LOG_LEVEL === 'trace') {
    // Only log query structure and execution duration in debug mode. Never log params.
    console.debug(`[DB] Executed query in ${duration}ms (rows: ${res.rowCount})`);
  }

  return res;
}

/**
 * Database health check helper.
 * Executes a simple query to verify active connectivity.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const res = await pool.query('SELECT 1 AS alive');
    return res.rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * Graceful connection pool shutdown.
 */
export async function closePool(): Promise<void> {
  await pool.end();
}
