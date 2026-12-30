import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { S3Client, PutObjectCommand, GetObjectCommand, CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env';

const remotePrefix = 'neon:';
let client: S3Client | undefined;

function neonClient(): S3Client {
  if (env.FILE_STORAGE_PROVIDER !== 'neon') throw new Error('Neon storage is not configured');
  if (!client) client = new S3Client({
    endpoint: env.NEON_STORAGE_ENDPOINT,
    region: env.NEON_STORAGE_REGION,
    credentials: { accessKeyId: env.NEON_STORAGE_ACCESS_KEY!, secretAccessKey: env.NEON_STORAGE_SECRET_KEY! },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
  });
  return client;
}

function objectKey(reference: string): string {
  const key = reference.slice(remotePrefix.length);
  if (!/^submissions\/[a-f0-9]{24}\/[a-f0-9-]{36}\.enc$/i.test(key)) throw new Error('Invalid storage reference');
  return key;
}

function localPath(reference: string): string {
  const root = path.resolve(process.cwd(), 'storage', 'submissions');
  const resolved = path.resolve(reference);
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) throw new Error('Invalid storage path');
  return resolved;
}

export function isRemoteFile(reference: string): boolean {
  return reference.startsWith(remotePrefix);
}

export async function storeEncryptedFile(filePath: string, studentId: string): Promise<string> {
  if (env.FILE_STORAGE_PROVIDER === 'local') return localPath(filePath);
  if (!/^[a-f0-9]{24}$/i.test(studentId)) throw new Error('Invalid storage owner');
  const key = `submissions/${studentId}/${crypto.randomUUID()}.enc`;
  const body = fs.createReadStream(filePath);
  try {
    await neonClient().send(new PutObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: key, Body: body, ContentLength: (await fs.promises.stat(filePath)).size, ContentType: 'application/octet-stream' }));
  } catch (error) {
    // A failed request may have reached the storage service; try to remove its unique key.
    try { await neonClient().send(new DeleteObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: key })); } catch { /* logged by the caller */ }
    throw error;
  } finally {
    await new Promise<void>(resolve => {
      if (body.closed) return resolve();
      body.once('close', resolve);
      body.destroy();
    });
  }
  return `${remotePrefix}${key}`;
}

export async function openStoredFile(reference: string): Promise<Readable> {
  if (!isRemoteFile(reference)) return fs.createReadStream(localPath(reference));
  const response = await neonClient().send(new GetObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: objectKey(reference) }));
  if (!response.Body || typeof (response.Body as Readable).pipe !== 'function') throw new Error('Storage returned no file stream');
  return response.Body as Readable;
}

export async function duplicateStoredFile(reference: string): Promise<string> {
  if (!isRemoteFile(reference)) {
    const source = localPath(reference);
    const destination = path.join(path.dirname(source), `${crypto.randomUUID()}${path.extname(source)}`);
    await fs.promises.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
    return destination;
  }
  const source = objectKey(reference);
  const destination = `${source.slice(0, source.lastIndexOf('/') + 1)}${crypto.randomUUID()}.enc`;
  try {
    await neonClient().send(new CopyObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: destination, CopySource: `${encodeURIComponent(env.NEON_STORAGE_BUCKET!)}/${source.split('/').map(encodeURIComponent).join('/')}` }));
  } catch (error) {
    try { await neonClient().send(new DeleteObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: destination })); } catch { /* logged by the caller */ }
    throw error;
  }
  return `${remotePrefix}${destination}`;
}

export async function deleteStoredFile(reference: string): Promise<void> {
  if (isRemoteFile(reference)) {
    await neonClient().send(new DeleteObjectCommand({ Bucket: env.NEON_STORAGE_BUCKET!, Key: objectKey(reference) }));
  } else {
    await fs.promises.unlink(localPath(reference));
  }
}
