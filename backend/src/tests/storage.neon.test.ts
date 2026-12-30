import { Readable } from 'stream';
import fs from 'fs';
import path from 'path';
import { S3Client, PutObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import request from 'supertest';
import app from '../app';
import { env } from '../config/env';
import { seedDemoFixtures } from '../jobs/demoFixtures';
import { Project } from '../models/Project';
import { Submission } from '../models/Submission';
import { User } from '../models/User';
import { openStoredFile } from '../services/fileStorage';

jest.mock('../utils/mailer', () => ({ sendMail: jest.fn().mockResolvedValue(undefined) }));

describe('Neon storage integration with a simulated S3 service', () => {
  const original = { provider: env.FILE_STORAGE_PROVIDER, endpoint: env.NEON_STORAGE_ENDPOINT, region: env.NEON_STORAGE_REGION, bucket: env.NEON_STORAGE_BUCKET, access: env.NEON_STORAGE_ACCESS_KEY, secret: env.NEON_STORAGE_SECRET_KEY };
  const objects = new Map<string, Buffer>();
  let send: jest.SpyInstance;

  beforeEach(() => {
    env.FILE_STORAGE_PROVIDER = 'neon';
    env.NEON_STORAGE_ENDPOINT = 'https://dummy.storage.neon.tech';
    env.NEON_STORAGE_REGION = 'us-east-2';
    env.NEON_STORAGE_BUCKET = 'demo-bucket';
    env.NEON_STORAGE_ACCESS_KEY = 'dummy-access';
    env.NEON_STORAGE_SECRET_KEY = 'dummy-secret';
    objects.clear();
    send = jest.spyOn(S3Client.prototype, 'send').mockImplementation((async (command: any) => {
      const input = command.input;
      if (command instanceof PutObjectCommand) {
        const chunks: Buffer[] = [];
        for await (const chunk of input.Body) chunks.push(Buffer.from(chunk));
        objects.set(input.Key, Buffer.concat(chunks));
        return {};
      }
      if (command instanceof GetObjectCommand) {
        const bytes = objects.get(input.Key);
        if (!bytes) throw new Error('Missing object');
        return { Body: Readable.from(bytes) };
      }
      if (command instanceof CopyObjectCommand) {
        const source = input.CopySource.split('/').slice(1).map(decodeURIComponent).join('/');
        const bytes = objects.get(source);
        if (!bytes) throw new Error('Missing source');
        objects.set(input.Key, Buffer.from(bytes));
        return {};
      }
      if (command instanceof DeleteObjectCommand) { objects.delete(input.Key); return {}; }
      throw new Error('Unexpected object storage request');
    }) as any);
  });

  afterEach(() => {
    send.mockRestore();
    env.FILE_STORAGE_PROVIDER = original.provider;
    env.NEON_STORAGE_ENDPOINT = original.endpoint;
    env.NEON_STORAGE_REGION = original.region;
    env.NEON_STORAGE_BUCKET = original.bucket;
    env.NEON_STORAGE_ACCESS_KEY = original.access;
    env.NEON_STORAGE_SECRET_KEY = original.secret;
  });

  it('stores ciphertext, downloads, restores and removes an uncommitted object after a database failure', async () => {
    await seedDemoFixtures('DemoPass@123');
    const student = await User.findOne({ email: 'student@capmanage.example.invalid' });
    const project = await Project.findOne({ students: student!._id });
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'student@capmanage.example.invalid', password: 'DemoPass@123' }).expect(200);
    const token = login.body.data.accessToken;
    const pdf = Buffer.from('%PDF-1.4\nNeon storage test\n%%EOF\n');
    const upload = () => request(app).post('/api/v1/student/submissions/upload')
      .set('Authorization', `Bearer ${token}`).field('projectId', String(project!._id))
      .field('milestoneType', 'synopsis').attach('file', pdf, { filename: 'demo.pdf', contentType: 'application/pdf' });
    const result = await upload().expect(201);
    expect(fs.readdirSync(path.resolve(process.cwd(), 'storage', 'submissions', String(student!._id)))).toEqual([]);
    const id = result.body.data.id;
    const saved = await Submission.findById(id).lean();
    expect(saved!.versions[0].fileUrl).toMatch(/^neon:submissions\//);
    expect(objects.size).toBe(1);
    expect([...objects.values()][0].equals(pdf)).toBe(false);
    const downloaded = await request(app).get(`/api/v1/student/submissions/${id}/versions/1/download`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(downloaded.body).toEqual(pdf);
    await request(app).post(`/api/v1/student/submissions/${id}/versions/1/restore`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(objects.size).toBe(2);
    const restored = await request(app).get(`/api/v1/student/submissions/${id}/versions/2/download`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(restored.body).toEqual(pdf);
    const failure = jest.spyOn(Submission.prototype, 'save').mockRejectedValueOnce(new Error('Simulated database failure'));
    try { await upload().expect(500); } finally { failure.mockRestore(); }
    expect(objects.size).toBe(2);
  });

  it('rejects remote object references that escape the submissions namespace', async () => {
    await expect(openStoredFile('neon:../other-user-file')).rejects.toThrow('Invalid storage reference');
    expect(send).not.toHaveBeenCalled();
  });
});
