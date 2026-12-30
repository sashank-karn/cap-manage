import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { PoolClient } from 'pg';
import { migratePostgres } from '../postgres/migrate';

describe('PostgreSQL migration runner', () => {
  let directory: string;
  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'capmanage-migration-'));
    await fs.writeFile(path.join(directory, '001_example.sql'), 'SELECT 1;');
  });
  afterEach(async () => {
    await fs.unlink(path.join(directory, '001_example.sql'));
    await fs.rmdir(directory);
  });

  it('applies a pending migration and commits it with a checksum', async () => {
    const query = jest.fn().mockImplementation(async (sql: string) => (
      sql === 'SELECT name, checksum FROM schema_migrations' ? { rows: [] } : { rows: [] }
    ));
    const result = await migratePostgres({ query } as unknown as PoolClient, directory);
    expect(result).toEqual(['001_example.sql']);
    expect(query).toHaveBeenCalledWith('SELECT 1;');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO schema_migrations'), ['001_example.sql', expect.stringMatching(/^[a-f0-9]{64}$/)]);
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('rejects changed migration history and rolls back', async () => {
    const query = jest.fn().mockImplementation(async (sql: string) => (
      sql === 'SELECT name, checksum FROM schema_migrations'
        ? { rows: [{ name: '001_example.sql', checksum: 'different' }] }
        : { rows: [] }
    ));
    await expect(migratePostgres({ query } as unknown as PoolClient, directory)).rejects.toThrow('Applied migration is missing or modified');
    expect(query).not.toHaveBeenCalledWith('SELECT 1;');
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });
});
