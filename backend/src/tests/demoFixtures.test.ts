import request from 'supertest';
import app from '../app';
import { seedDemoFixtures } from '../jobs/demoFixtures';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { Submission } from '../models/Submission';
import { Todo } from '../models/Todo';
import { Message } from '../models/Message';
import { Notification } from '../models/Notification';

describe('isolated demo fixtures', () => {
  it('creates working student, faculty and admin accounts without overwriting them on repeat', async () => {
    await seedDemoFixtures('DemoPass@123');
    const student = await User.findOne({ email: 'student@capmanage.example.invalid' });
    const project = await Project.findOne({ students: student!._id });
    expect(project?.milestones).toHaveLength(3);
    await seedDemoFixtures('DifferentPass@456');
    expect(await Project.countDocuments()).toBe(1);
    expect(await Todo.countDocuments()).toBe(1);
    expect(await Message.countDocuments()).toBe(1);
    expect(await Notification.countDocuments()).toBe(1);
    for (const role of ['student', 'faculty', 'admin']) {
      const result = await request(app).post('/api/v1/auth/login')
        .send({ email: `${role}@capmanage.example.invalid`, password: 'DemoPass@123' }).expect(200);
      expect(result.body.data.user.role).toBe(role);
    }
  });

  it('rejects collisions with accounts not created by the fixture seeder', async () => {
    await User.create({ email: 'student@capmanage.example.invalid', name: 'Existing user', role: 'student', passwordHash: 'not-a-demo-password' });
    await expect(seedDemoFixtures('DemoPass@123')).rejects.toThrow('non-demo account');
    expect(await User.countDocuments()).toBe(1);
  });

  it('filters faculty submissions by midterm and treats search text literally', async () => {
    await seedDemoFixtures('DemoPass@123');
    const student = await User.findOne({ email: 'student@capmanage.example.invalid' });
    const project = await Project.findOne({ students: student!._id });
    await Submission.create({ project: project!._id, student: student!._id, milestoneType: 'midterm', status: 'submitted' });
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'faculty@capmanage.example.invalid', password: 'DemoPass@123' }).expect(200);
    const token = login.body.data.accessToken;
    const matched = await request(app).get('/api/v1/faculty/submissions').set('Authorization', `Bearer ${token}`).query({ milestone: 'midterm', search: 'Demo', page: 'bad' }).expect(200);
    expect(matched.body.data.total).toBe(1);
    expect(matched.body.data.page).toBe(1);
    const literal = await request(app).get('/api/v1/faculty/submissions').set('Authorization', `Bearer ${token}`).query({ search: '.*' }).expect(200);
    expect(literal.body.data.total).toBe(0);
  });
});
