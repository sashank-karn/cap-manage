import mongoose from 'mongoose';
import os from 'os';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo: MongoMemoryServer;

// App imports validate configuration before Jest executes its beforeAll hooks.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://127.0.0.1/capmanage_test';
process.env.MONGO_URI_LOCAL = '';
process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-very-long-string';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-very-long-string';
process.env.FILE_ENCRYPTION_KEY = 'ab'.repeat(32);
process.env.FILE_STORAGE_PROVIDER = 'local';
delete process.env.NEON_STORAGE_ENDPOINT;
delete process.env.NEON_STORAGE_REGION;
delete process.env.NEON_STORAGE_BUCKET;
delete process.env.NEON_STORAGE_ACCESS_KEY;
delete process.env.NEON_STORAGE_SECRET_KEY;
delete process.env.ADMIN_PASSWORD;
process.env.SMTP_HOST = '';
process.env.SMTP_PORT = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
delete process.env.BREVO_API_KEY;
process.env.CLAMAV_HOST = '';
process.env.CORS_ALLOWED_ORIGINS = '';
process.env.FRONTEND_BASE_URL = 'http://localhost:3000';
process.env.EMAIL_VERIFICATION_TOKEN_EXPIRES_IN_MINUTES = '30';
process.env.PASSWORD_RESET_TOKEN_EXPIRES_IN_MINUTES = '30';
process.env.BCRYPT_SALT_ROUNDS = '4';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: process.env.MONGOMS_VERSION || '6.0.14' } });
  // MongoDB driver 7.6+ cannot dynamically import its OS adapter inside Jest.
  await mongoose.connect(mongo.getUri(), { runtimeAdapters: { os } });
}, 300000); // A clean checkout may first need to download the MongoDB test binary.

afterEach(async () => {
  const db = mongoose.connection.db;
  if (!db) {
    return;
  }
  const collections = await db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) {
    await mongo.stop();
  }
});
