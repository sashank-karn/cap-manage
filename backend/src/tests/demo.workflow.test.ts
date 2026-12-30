import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../app';
import { seedDemoFixtures } from '../jobs/demoFixtures';
import { Project } from '../models/Project';
import { Submission } from '../models/Submission';
import { User } from '../models/User';

jest.mock('../utils/mailer', () => ({ sendMail: jest.fn().mockResolvedValue(undefined) }));

describe('demo submission and review workflow', () => {
  it('lets a student submit and their faculty download and review the same file', async () => {
    await seedDemoFixtures('DemoPass@123');
    const student = await User.findOne({ email: 'student@capmanage.example.invalid' });
    const project = await Project.findOne({ students: student!._id });
    const studentLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'student@capmanage.example.invalid', password: 'DemoPass@123' }).expect(200);
    const facultyLogin = await request(app).post('/api/v1/auth/login')
      .send({ email: 'faculty@capmanage.example.invalid', password: 'DemoPass@123' }).expect(200);
    const studentToken = studentLogin.body.data.accessToken;
    const facultyToken = facultyLogin.body.data.accessToken;
    const pdf = Buffer.from('%PDF-1.4\nFictional demo submission\n%%EOF\n');
    const uploaded = await request(app).post('/api/v1/student/submissions/upload')
      .set('Authorization', `Bearer ${studentToken}`)
      .field('projectId', String(project!._id))
      .field('milestoneType', 'midterm')
      .attach('file', pdf, { filename: 'demo.pdf', contentType: 'application/pdf' }).expect(201);
    const submissionId = uploaded.body.data.id;
    const stored = await Submission.findById(submissionId).lean();
    const storedFile = path.resolve(stored!.versions[0].fileUrl);
    const storageRoot = path.resolve(process.cwd(), 'storage', 'submissions') + path.sep;
    expect(storedFile.startsWith(storageRoot)).toBe(true);
    try {
      const list = await request(app).get('/api/v1/faculty/submissions')
        .set('Authorization', `Bearer ${facultyToken}`).query({ milestone: 'midterm' }).expect(200);
      expect(list.body.data.items[0].id).toBe(submissionId);
      expect(list.body.data.items[0].latestVersion).not.toHaveProperty('fileUrl');
      expect(list.body.data.items[0].latestVersion).not.toHaveProperty('enc');
      const downloaded = await request(app).get(`/api/v1/student/submissions/${submissionId}/versions/1/download`)
        .set('Authorization', `Bearer ${facultyToken}`).expect(200);
      expect(downloaded.body).toEqual(pdf);
      await request(app).post(`/api/v1/faculty/submissions/${submissionId}/evaluate`)
        .set('Authorization', `Bearer ${facultyToken}`)
        .send({ rubricScores: { clarity: 8 }, comments: 'Please refine the scope.', status: 'revisions-requested' }).expect(200);
      const evaluated = await Submission.findById(submissionId).lean();
      expect(evaluated!.status).toBe('revisions-requested');
      expect(evaluated!.versions[0].comments).toBe('Please refine the scope.');
      const studentView = await request(app).get('/api/v1/student/evaluations')
        .set('Authorization', `Bearer ${studentToken}`).expect(200);
      expect(studentView.body.data[0]).toMatchObject({ id: submissionId, status: 'revisions-requested', comments: 'Please refine the scope.' });
    } finally {
      if (storedFile.startsWith(storageRoot) && fs.existsSync(storedFile)) fs.unlinkSync(storedFile);
    }
  });
});
