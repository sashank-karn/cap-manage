import fs from 'fs';
import { Readable } from 'stream';
import { env } from '../config/env';
import { checkNeonStorage, storageCheckErrorMessage } from '../jobs/checkNeonStorage';
import * as storage from '../services/fileStorage';

describe('Neon storage check', () => {
  const originalProvider = env.FILE_STORAGE_PROVIDER;
  const originalEnvKey = env.FILE_ENCRYPTION_KEY;
  const originalEndpoint = env.NEON_STORAGE_ENDPOINT;
  const originalBucket = env.NEON_STORAGE_BUCKET;
  const originalProcessKey = process.env.FILE_ENCRYPTION_KEY;
  const objects = new Map<string, Buffer>();

  beforeEach(() => {
    env.FILE_STORAGE_PROVIDER = 'neon';
    env.NEON_STORAGE_ENDPOINT = 'https://dummy.storage.neon.tech';
    env.NEON_STORAGE_BUCKET = 'private-demo';
    env.FILE_ENCRYPTION_KEY = 'ab'.repeat(32);
    process.env.FILE_ENCRYPTION_KEY = env.FILE_ENCRYPTION_KEY;
    objects.clear();
    objects.set('existing', Buffer.from('do not change'));
    jest.spyOn(storage, 'storeEncryptedFile').mockImplementation(async file => {
      objects.set('new', await fs.promises.readFile(file));
      return 'new';
    });
    jest.spyOn(storage, 'duplicateStoredFile').mockImplementation(async reference => {
      objects.set('copy', Buffer.from(objects.get(reference)!));
      return 'copy';
    });
    jest.spyOn(storage, 'openStoredFile').mockImplementation(async reference => Readable.from(objects.get(reference)!));
    jest.spyOn(storage, 'deleteStoredFile').mockImplementation(async reference => { objects.delete(reference); });
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(null, { status: 403 }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    env.FILE_STORAGE_PROVIDER = originalProvider;
    env.FILE_ENCRYPTION_KEY = originalEnvKey;
    env.NEON_STORAGE_ENDPOINT = originalEndpoint;
    env.NEON_STORAGE_BUCKET = originalBucket;
    if (originalProcessKey === undefined) delete process.env.FILE_ENCRYPTION_KEY;
    else process.env.FILE_ENCRYPTION_KEY = originalProcessKey;
  });

  it('checks a synthetic file and only removes its own objects', async () => {
    await checkNeonStorage();
    expect([...objects.keys()]).toEqual(['existing']);
    expect(objects.get('existing')?.toString()).toBe('do not change');
  });

  it('removes its uploaded object if copying fails', async () => {
    jest.mocked(storage.duplicateStoredFile).mockRejectedValueOnce(new Error('Simulated copy failure'));
    await expect(checkNeonStorage()).rejects.toThrow('Simulated copy failure');
    expect([...objects.keys()]).toEqual(['existing']);
  });

  it('rejects a public bucket and cleans up the synthetic object', async () => {
    jest.mocked(global.fetch).mockResolvedValueOnce(new Response('public', { status: 200 }));
    await expect(checkNeonStorage()).rejects.toThrow('Bucket permits anonymous access.');
    expect([...objects.keys()]).toEqual(['existing']);
  });

  it('reports a known credential error without exposing the underlying message', () => {
    const error = new Error('private details must not appear');
    error.name = 'InvalidAccessKeyId';
    const message = storageCheckErrorMessage(error);
    expect(message).toContain('Neon rejected the storage access key');
    expect(message).not.toContain('private details');
  });
});
