import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Writable } from 'stream';
import { env } from '../config/env';
import { encryptFile, decryptStream } from '../utils/encryption';
import { storeEncryptedFile, openStoredFile, duplicateStoredFile, deleteStoredFile } from '../services/fileStorage';

export async function checkNeonStorage(): Promise<void> {
  if (env.FILE_STORAGE_PROVIDER !== 'neon') throw new Error('Set FILE_STORAGE_PROVIDER=neon in backend/.env first.');
  if (!env.FILE_ENCRYPTION_KEY) throw new Error('Set FILE_ENCRYPTION_KEY in backend/.env first.');
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'capmanage-storage-check-'));
  const input = path.join(directory, 'fixture.txt');
  const encrypted = path.join(directory, 'fixture.enc');
  const fixture = Buffer.from('CapManage synthetic storage check\n', 'utf8');
  const owner = crypto.randomBytes(12).toString('hex');
  const created: string[] = [];
  let cleanupFailed = false;
  let checkFailed = false;
  let checkError: unknown;
  try {
    await fs.promises.writeFile(input, fixture, { flag: 'wx' });
    const meta = await encryptFile(input, encrypted);
    const original = await storeEncryptedFile(encrypted, owner);
    created.push(original);
    const key = original.slice('neon:'.length).split('/').map(encodeURIComponent).join('/');
    const anonymousUrl = new URL(`/${encodeURIComponent(env.NEON_STORAGE_BUCKET!)}/${key}`, env.NEON_STORAGE_ENDPOINT);
    const anonymous = await fetch(anonymousUrl, { redirect: 'error', signal: AbortSignal.timeout(10000) });
    await anonymous.body?.cancel();
    if (anonymous.ok) throw new Error('Bucket permits anonymous access.');
    if (anonymous.status !== 403 && anonymous.status !== 404) throw new Error('Unable to verify bucket privacy.');
    const copy = await duplicateStoredFile(original);
    created.push(copy);
    for (const reference of created) {
      const chunks: Buffer[] = [];
      const output = new Writable({ write(chunk, _encoding, callback) { chunks.push(Buffer.from(chunk)); callback(); } });
      await decryptStream(meta, await openStoredFile(reference), output);
      if (!Buffer.concat(chunks).equals(fixture)) throw new Error('Storage returned unexpected file contents.');
    }
  } catch (error) {
    checkFailed = true;
    checkError = error;
  } finally {
    for (const reference of created) {
      try { await deleteStoredFile(reference); } catch { cleanupFailed = true; }
    }
    for (const file of [input, encrypted]) {
      try { await fs.promises.unlink(file); } catch (error: any) { if (error?.code !== 'ENOENT') cleanupFailed = true; }
    }
    try { await fs.promises.rmdir(directory); } catch { cleanupFailed = true; }
  }
  if (cleanupFailed) throw new Error('Storage check cleanup failed; review the test bucket for leftover synthetic objects.');
  if (checkFailed) throw checkError;
}

export function storageCheckErrorMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'InvalidAccessKeyId') return 'Neon rejected the storage access key. Check that the credential is active and belongs to this branch.';
  if (name === 'SignatureDoesNotMatch') return 'Neon rejected the storage signature. Check that the access key, S3 secret key, region and endpoint belong together.';
  if (name === 'AccessDenied') return 'Neon denied access. Check that the credential has storage:read and storage:write scopes for this branch.';
  if (name === 'NoSuchBucket') return 'Neon could not find the bucket. Check the bucket name and branch.';
  if (name === 'TimeoutError' || name === 'NetworkingError') return 'The storage service could not be reached. Check the network and storage endpoint.';
  if (error instanceof Error && error.message === 'Bucket permits anonymous access.') return 'The storage bucket permits anonymous access. Use a new private bucket before deploying.';
  if (error instanceof Error && error.message === 'Unable to verify bucket privacy.') return 'Could not verify that the bucket is private. Check its visibility in Neon.';
  if (error instanceof Error && error.message === 'Set FILE_STORAGE_PROVIDER=neon in backend/.env first.') return error.message;
  if (error instanceof Error && error.message === 'Set FILE_ENCRYPTION_KEY in backend/.env first.') return error.message;
  return 'Neon storage check failed. Verify the storage configuration, access scopes, bucket and network; review the test bucket for leftover synthetic objects.';
}

if (require.main === module) {
  void checkNeonStorage().then(() => {
    console.log('Neon storage check passed: encrypted upload, private access, copy, download and cleanup.');
  }).catch(error => {
    console.error(storageCheckErrorMessage(error));
    process.exitCode = 1;
  });
}
