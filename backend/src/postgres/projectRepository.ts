import { randomBytes } from 'crypto';
import type { PoolClient } from 'pg';

const id = () => randomBytes(12).toString('hex');

/** Migration component; callers must use a transaction for multi-step writes. */
export class ProjectRepository {
  constructor(private readonly client: PoolClient) {}

  async createProject(input: { name: string; description?: string; facultyId?: string; studentIds: string[] }) {
    const projectId = id();
    const result = await this.client.query(
      `INSERT INTO projects (id, name, description, faculty_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [projectId, input.name, input.description ?? null, input.facultyId ?? null]
    );
    for (const studentId of new Set(input.studentIds)) {
      await this.client.query('INSERT INTO project_students (project_id, student_id) VALUES ($1, $2)', [projectId, studentId]);
    }
    return result.rows[0];
  }

  async listForStudent(studentId: string) {
    const result = await this.client.query(
      `SELECT p.* FROM projects p JOIN project_students s ON s.project_id = p.id
       WHERE s.student_id = $1 ORDER BY p.created_at DESC`, [studentId]
    );
    return result.rows;
  }

  async listForFaculty(facultyId: string) {
    const result = await this.client.query(
      'SELECT * FROM projects WHERE faculty_id = $1 ORDER BY created_at DESC', [facultyId]
    );
    return result.rows;
  }

  async isStudentMember(projectId: string, studentId: string): Promise<boolean> {
    const result = await this.client.query(
      'SELECT 1 FROM project_students WHERE project_id = $1 AND student_id = $2', [projectId, studentId]
    );
    return result.rowCount === 1;
  }
}
