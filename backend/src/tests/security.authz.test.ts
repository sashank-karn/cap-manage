import request from 'supertest';
import app from '../app';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { Message } from '../models/Message';
import { generateAccessToken } from '../services/tokenService';
import { FacultyRequest } from '../models/FacultyRequest';

jest.mock('../utils/mailer', () => ({
  sendMail: jest.fn().mockResolvedValue(undefined)
}));

describe('Authorization guards (security, negative cases)', () => {
  it('does not expose faculty credentials in request responses', async () => {
    const admin = await User.create({ name: 'Admin', email: 'admin-test@example.com', passwordHash: 'admin-hash', role: 'admin', isEmailVerified: true });
    const faculty = await User.create({ name: 'Faculty', email: 'faculty-test@example.com', passwordHash: 'secret-hash', role: 'faculty', isActive: false, emailVerificationToken: 'secret-token', passwordResetToken: 'reset-token' });
    const facultyRequest = await FacultyRequest.create({ user: faculty._id, department: 'CS', designation: 'Lecturer', status: 'pending' });
    const authorization = `Bearer ${generateAccessToken(admin).token}`;
    const listed = await request(app).get('/api/v1/auth/faculty/requests').set('Authorization', authorization).expect(200);
    expect(listed.body.data.requests[0].user).toEqual({ _id: faculty.id, name: faculty.name, email: faculty.email });
    const updated = await request(app).patch(`/api/v1/auth/faculty/requests/${facultyRequest.id}`).set('Authorization', authorization).send({ status: 'approved' }).expect(200);
    expect(updated.body.data.request.user).toEqual({ _id: faculty.id, name: faculty.name, email: faculty.email });
  });

  it('limits project history to current members who participated in the messages', async () => {
    const [member, outsider] = await Promise.all(['member', 'outsider'].map(name =>
      User.create({ name, email: `${name}@example.com`, passwordHash: 'fixture', role: 'student', isEmailVerified: true })
    ));
    const project = await Project.create({ name: 'Group', students: [member._id] });
    await Message.create({ project: project._id, participants: [member._id], sender: member._id, text: 'Visible' });
    await Message.create({ project: project._id, participants: [outsider._id], sender: outsider._id, text: 'Earlier thread' });
    const history = (user: typeof member) => request(app).get('/api/v1/messages')
      .query({ projectId: project.id }).set('Authorization', `Bearer ${generateAccessToken(user).token}`);
    await history(outsider).expect(403);
    const inbox = await request(app).get('/api/v1/messages')
      .set('Authorization', `Bearer ${generateAccessToken(outsider).token}`).expect(200);
    expect(inbox.body.data).toEqual([]);
    const result = await history(member).expect(200);
    expect(result.body.data.map((message: { text: string }) => message.text)).toEqual(['Visible']);
  });

  it('rejects unauthenticated access to admin-only endpoint', async () => {
    await request(app).get('/api/v1/auth/faculty/requests').expect(401);
  });

  it('rejects student access to admin-only endpoint (403)', async () => {
    // Register student
    const body = { name: 'Sec Student', email: 'sec@example.com', enrollmentId: 'ENR-SEC', password: 'Strong@123' };
    await request(app).post('/api/v1/auth/register/student').send(body).expect(201);
    // Verify
    const user = await User.findOne({ email: body.email });
    expect(user).toBeTruthy();
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: user!.emailVerificationToken })
      .expect(200);
    expect(verifyRes.body.success).toBe(true);

    const login = await request(app).post('/api/v1/auth/login').send({ email: body.email, password: body.password }).expect(200);
    const accessToken = login.body.data.accessToken as string;

    await request(app)
      .get('/api/v1/auth/faculty/requests')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
  });
});
