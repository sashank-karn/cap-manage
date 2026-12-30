import { createPostgresPool } from '../postgres/pool';

describe('PostgreSQL connection configuration', () => {
  it('rejects malformed URLs without including their contents in the error', () => {
    expect(() => createPostgresPool('private-password-not-a-url')).toThrow('DATABASE_URL must be a PostgreSQL connection URL');
    expect(() => createPostgresPool('https://example.com/db')).toThrow('DATABASE_URL must identify a PostgreSQL database');
    expect(() => createPostgresPool('postgresql://example.com/')).toThrow('DATABASE_URL must identify a PostgreSQL database');
  });

  it('creates a bounded lazy connection pool for a database URL', async () => {
    const pool = createPostgresPool('postgresql://example.invalid:5432/capmanage_demo');
    expect(pool.totalCount).toBe(0);
    expect(pool.options.max).toBe(3);
    await pool.end();
  });

  it('requires full TLS verification for Neon even if the supplied URL asks for weaker TLS', async () => {
    const pool = createPostgresPool('postgresql://user:secret@demo.neon.tech/capmanage_demo?sslmode=require&uselibpqcompat=true');
    const url = new URL(pool.options.connectionString!);
    expect(url.searchParams.get('sslmode')).toBe('verify-full');
    expect(url.searchParams.has('uselibpqcompat')).toBe(false);
    await pool.end();
  });
});
