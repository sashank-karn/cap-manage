import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { Todo } from '../models/Todo';
import { Message } from '../models/Message';
import { Notification } from '../models/Notification';
import { validatePassword } from '../utils/passwordPolicy';

// These accounts are for a disposable, isolated local database only.
export async function seedDemoFixtures(password: string): Promise<void> {
  if (env.NODE_ENV === 'production') throw new Error('Demo fixtures are disabled in production');
  const databaseName = mongoose.connection.name || '';
  if (!/^capmanage_demo(?:_|$)/.test(databaseName) && !(env.NODE_ENV === 'test' && databaseName === 'test')) {
    throw new Error('Demo fixtures require a separate database named capmanage_demo or capmanage_demo_*');
  }
  validatePassword(password);
  const accounts = [
    { email: 'student@capmanage.example.invalid', name: 'Demo Student', role: 'student' as const, enrollmentId: 'DEMO-001' },
    { email: 'faculty@capmanage.example.invalid', name: 'Demo Faculty', role: 'faculty' as const },
    { email: 'admin@capmanage.example.invalid', name: 'Demo Administrator', role: 'admin' as const }
  ];
  const existing = await User.find({ email: { $in: accounts.map(account => account.email) } }).lean();
  if (existing.some(user => user.metadata?.seededDemo !== true)) {
    throw new Error('A demo address already belongs to a non-demo account; no fixtures were changed');
  }
  const passwordHash = await bcrypt.hash(password, env.saltRounds);
  for (const account of accounts) {
    // Existing accounts and passwords are intentionally left unchanged.
    if (existing.some(user => user.email === account.email)) continue;
    await User.create({
      ...account, passwordHash, isActive: true, isEmailVerified: true,
      ...(account.role === 'faculty' ? { facultyStatus: 'approved' } : {}), metadata: { seededDemo: true }
    });
  }
  const student = await User.findOne({ email: accounts[0].email });
  const faculty = await User.findOne({ email: accounts[1].email });
  if (!student || !faculty) throw new Error('Unable to create demo users');
  const name = 'Sample capstone: Community resource finder';
  let project = await Project.findOne({ name, students: student._id });
  if (!project) {
    project = await Project.create({
      name, description: 'Fictional project used to demonstrate capstone workflows.',
      students: [student._id], faculty: faculty._id, progressPercent: 0,
      milestones: [
        { title: 'Project synopsis', type: 'synopsis', dueDate: new Date(Date.now() + 7 * 86400000), status: 'pending' },
        { title: 'Midterm review', type: 'midterm', dueDate: new Date(Date.now() + 21 * 86400000), status: 'pending' },
        { title: 'Final submission', type: 'final', dueDate: new Date(Date.now() + 42 * 86400000), status: 'pending' }
      ]
    });
  }
  const todoTitle = 'Prepare the project synopsis';
  if (!await Todo.exists({ user: student._id, title: todoTitle })) {
    await Todo.create({ user: student._id, title: todoTitle, completed: false });
  }
  const message = 'Welcome to the demo project. Please share your initial synopsis for review.';
  if (!await Message.exists({ project: project._id, sender: faculty._id, text: message })) {
    await Message.create({ project: project._id, participants: [student._id, faculty._id], sender: faculty._id, text: message });
  }
  if (!await Notification.exists({ recipient: student._id, 'meta.seededDemo': true })) {
    await Notification.create({ recipient: student._id, title: 'Demo project assigned', message: 'Your fictional capstone project is ready to explore.', module: 'student', channel: ['in-app'], meta: { seededDemo: true } });
  }
}
