import { randomBytes } from 'crypto';
import type { PoolClient } from 'pg';

export type IdentityRole = 'admin' | 'student' | 'faculty';

/** PostgreSQL migration component. It is not connected to the current MongoDB API. */
export class IdentityRepository {
  constructor(private readonly client: PoolClient) {}

  async createUser(input: { email: string; passwordHash: string; name: string; role: IdentityRole }) {
    const result = await this.client.query(
      `INSERT INTO users (id, email, password_hash, name, role, faculty_status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, name, role, is_active, is_email_verified`,
      [randomBytes(12).toString('hex'), input.email.trim().toLowerCase(), input.passwordHash, input.name,
        input.role, input.role === 'faculty' ? 'pending' : null]
    );
    return result.rows[0];
  }

  async findUserByEmail(email: string) {
    const result = await this.client.query(
      'SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]
    );
    return result.rows[0] ?? null;
  }

  async insertRefreshToken(input: { userId: string; token: string; expiresAt: Date; createdByIp?: string }) {
    await this.client.query(
      `INSERT INTO refresh_tokens (id, user_id, token, expires_at, created_by_ip)
       VALUES ($1, $2, $3, $4, $5)`,
      [randomBytes(12).toString('hex'), input.userId, input.token, input.expiresAt, input.createdByIp ?? null]
    );
  }

  /** Atomically claims an unexpired session so a refresh token cannot be reused. */
  async consumeRefreshToken(userId: string, token: string, revokedByIp?: string): Promise<boolean> {
    const result = await this.client.query(
      `UPDATE refresh_tokens SET revoked_at = now(), revoked_by_ip = $3, updated_at = now()
       WHERE user_id = $1 AND token = $2 AND revoked_at IS NULL AND expires_at > now()
       RETURNING id`,
      [userId, token, revokedByIp ?? null]
    );
    return result.rowCount === 1;
  }
}
