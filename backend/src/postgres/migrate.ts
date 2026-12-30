import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type { PoolClient } from 'pg';

/** Run migrations atomically on a connection owned by the caller. */
export async function migratePostgres(client: PoolClient, directory: string): Promise<string[]> {
  const files = (await fs.readdir(directory)).filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
  if (!files.length) throw new Error('No PostgreSQL migrations found');
  const prefixes = files.map((file) => file.slice(0, 3));
  if (new Set(prefixes).size !== prefixes.length) throw new Error('Duplicate migration number');
  const migrations = await Promise.all(files.map(async (name) => {
    const sql = await fs.readFile(path.join(directory, name), 'utf8');
    return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }));
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('capmanage-schema-migrations'))");
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const existing = await client.query<{ name: string; checksum: string }>('SELECT name, checksum FROM schema_migrations');
    const applied = new Map(existing.rows.map((row) => [row.name, row.checksum]));
    for (const [name, checksum] of applied) {
      const migration = migrations.find((item) => item.name === name);
      if (!migration || migration.checksum !== checksum) throw new Error('Applied migration is missing or modified');
    }
    let pendingSeen = false;
    for (const migration of migrations) {
      if (!applied.has(migration.name)) pendingSeen = true;
      else if (pendingSeen) throw new Error('Migrations were applied out of order');
    }
    const completed: string[] = [];
    for (const migration of migrations) {
      if (applied.has(migration.name)) continue;
      await client.query(migration.sql);
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [migration.name, migration.checksum]);
      completed.push(migration.name);
    }
    await client.query('COMMIT');
    return completed;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
