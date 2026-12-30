import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { env } from '../config/env';
import { storeEncryptedFile, openStoredFile, duplicateStoredFile, deleteStoredFile } from '../services/fileStorage';

it('uses the S3 client to put, get, copy and delete a test object', async () => {
  const original = { provider: env.FILE_STORAGE_PROVIDER, endpoint: env.NEON_STORAGE_ENDPOINT, region: env.NEON_STORAGE_REGION, bucket: env.NEON_STORAGE_BUCKET, access: env.NEON_STORAGE_ACCESS_KEY, secret: env.NEON_STORAGE_SECRET_KEY };
  const objects = new Map<string, Buffer>();
  const server = http.createServer(async (req, res) => {
    const key = decodeURIComponent(new URL(req.url!, 'http://localhost').pathname).split('/').slice(2).join('/');
    if (!req.headers.authorization) { res.writeHead(403).end(); return; }
    if (req.method === 'PUT' && req.headers['x-amz-copy-source']) {
      const source = decodeURIComponent(String(req.headers['x-amz-copy-source'])).split('/').slice(1).join('/');
      const bytes = objects.get(source);
      if (!bytes) { res.writeHead(404).end(); return; }
      objects.set(key, Buffer.from(bytes));
      res.writeHead(200, { 'content-type': 'application/xml' }).end('<CopyObjectResult><ETag>"test"</ETag></CopyObjectResult>');
    } else if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      objects.set(key, Buffer.concat(chunks));
      res.writeHead(200, { etag: '"test"' }).end();
    } else if (req.method === 'GET') {
      const bytes = objects.get(key);
      if (!bytes) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': bytes.length }).end(bytes);
    } else if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204).end();
    } else res.writeHead(405).end();
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'capmanage-storage-'));
  const file = path.join(directory, 'encrypted-fixture');
  const bytes = Buffer.from('synthetic encrypted file');
  fs.writeFileSync(file, bytes);
  env.FILE_STORAGE_PROVIDER = 'neon';
  env.NEON_STORAGE_ENDPOINT = `http://127.0.0.1:${(server.address() as import('net').AddressInfo).port}`;
  env.NEON_STORAGE_REGION = 'us-east-2';
  env.NEON_STORAGE_BUCKET = 'demo-bucket';
  env.NEON_STORAGE_ACCESS_KEY = 'test-access';
  env.NEON_STORAGE_SECRET_KEY = 'test-secret';
  try {
    const reference = await storeEncryptedFile(file, 'aaaaaaaaaaaaaaaaaaaaaaaa');
    const copy = await duplicateStoredFile(reference);
    const read = await openStoredFile(copy);
    const chunks: Buffer[] = [];
    for await (const chunk of read) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(bytes);
    await deleteStoredFile(reference);
    await deleteStoredFile(copy);
    expect(objects.size).toBe(0);
  } finally {
    env.FILE_STORAGE_PROVIDER = original.provider;
    env.NEON_STORAGE_ENDPOINT = original.endpoint;
    env.NEON_STORAGE_REGION = original.region;
    env.NEON_STORAGE_BUCKET = original.bucket;
    env.NEON_STORAGE_ACCESS_KEY = original.access;
    env.NEON_STORAGE_SECRET_KEY = original.secret;
    await new Promise<void>(resolve => server.close(() => resolve()));
    fs.unlinkSync(file);
    fs.rmdirSync(directory);
  }
});
