import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';
import { createPostgresPool } from '../postgres/pool';
import { IdentityRepository } from '../postgres/identityRepository';
import { ProjectRepository } from '../postgres/projectRepository';

/** Run only against the dedicated empty demo database; all writes roll back. */
async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const pool = createPostgresPool(process.env.DATABASE_URL);
  try {
    const client = await pool.connect();
    try {
      const target = await client.query('SELECT current_database() AS name');
      if (target.rows[0].name !== 'capmanage_demo') throw new Error('Expected the capmanage_demo database');
      await client.query('BEGIN');
      try {
        const sql = await fs.readFile(path.join(process.cwd(), 'postgres/migrations/001_identity.sql'), 'utf8');
        await client.query(sql);
        const projectSql = await fs.readFile(path.join(process.cwd(), 'postgres/migrations/002_projects.sql'), 'utf8');
        await client.query(projectSql);
        const repo = new IdentityRepository(client);
        const user = await repo.createUser({ email: ' Student@Example.Invalid ', passwordHash: 'synthetic', role: 'student', name: 'Synthetic Student' });
        if (user.email !== 'student@example.invalid' || !(await repo.findUserByEmail('STUDENT@example.invalid'))) throw new Error('Identity lookup failed');
        await repo.insertRefreshToken({ userId: user.id, token: 'synthetic-session', expiresAt: new Date(Date.now() + 60000) });
        if (!(await repo.consumeRefreshToken(user.id, 'synthetic-session'))) throw new Error('Session could not be consumed');
        if (await repo.consumeRefreshToken(user.id, 'synthetic-session')) throw new Error('Session reuse was accepted');
        await repo.insertRefreshToken({ userId: user.id, token: 'expired-session', expiresAt: new Date(0) });
        if (await repo.consumeRefreshToken(user.id, 'expired-session')) throw new Error('Expired session was accepted');
        const other = await repo.createUser({ email: 'other@example.invalid', passwordHash: 'synthetic', role: 'student', name: 'Other Student' });
        const projects = new ProjectRepository(client);
        const project = await projects.createProject({ name: 'Synthetic project', studentIds: [user.id] });
        if (!(await projects.isStudentMember(project.id, user.id))) throw new Error('Project member missing');
        if (await projects.isStudentMember(project.id, other.id)) throw new Error('Unexpected project access');
        if ((await projects.listForStudent(other.id)).length !== 0) throw new Error('Project list exposed another student project');
      } finally {
        await client.query('ROLLBACK');
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
  console.log('PostgreSQL identity and project checks passed; synthetic changes rolled back.');
}

main().catch(() => {
  console.error('PostgreSQL identity check failed. Verify the demo database and schema state.');
  process.exitCode = 1;
});
