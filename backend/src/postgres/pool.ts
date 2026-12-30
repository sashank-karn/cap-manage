import { Pool, type PoolConfig } from 'pg';

/** Independent migration foundation; the existing application still uses MongoDB. */
export function createPostgresPool(connectionString: string): Pool {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('DATABASE_URL must identify a PostgreSQL database');
  }
  // Explicitly verify the Neon hostname and certificate even if driver defaults change.
  if (url.hostname.endsWith('.neon.tech')) {
    url.searchParams.set('sslmode', 'verify-full');
    url.searchParams.delete('uselibpqcompat');
    connectionString = url.toString();
  }
  const options: PoolConfig = {
    connectionString,
    max: 3,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 10000
  };
  return new Pool(options);
}
