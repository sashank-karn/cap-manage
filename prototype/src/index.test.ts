import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { checkStorage, type Env } from './index';

const env = { PROBE_SECRET: 'a'.repeat(32) } as Env;

test('health endpoint works without credentials', async () => {
  const response = await worker.fetch(new Request('https://example.test/healthz'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('dependency probe rejects missing or incorrect credentials', async () => {
  for (const authorization of ['', `Bearer ${'b'.repeat(32)}`]) {
    const response = await worker.fetch(new Request('https://example.test/probe', { headers: { Authorization: authorization } }), env);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('probe rejects weak configuration and unsupported methods', async () => {
  const weak = await worker.fetch(new Request('https://example.test/probe', { headers: { Authorization: 'Bearer short' } }), { ...env, PROBE_SECRET: 'short' });
  assert.equal(weak.status, 401);
  const post = await worker.fetch(new Request('https://example.test/probe', { method: 'POST' }), env);
  assert.equal(post.status, 405);
});

test('reads only the configured fixture using a signed request', async () => {
  const originalFetch = globalThis.fetch;
  const storageEnv = {
    ...env,
    NEON_STORAGE_ENDPOINT: 'https://branch.storage.c-1.ap-southeast-1.aws.neon.tech',
    NEON_STORAGE_REGION: 'ap-southeast-1',
    NEON_STORAGE_BUCKET: 'capmanage-checkpoint',
    NEON_STORAGE_ACCESS_KEY: 'example-access-key',
    NEON_STORAGE_SECRET_KEY: 'example-secret-key'
  };
  try {
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      assert.equal(request.url, 'https://branch.storage.c-1.ap-southeast-1.aws.neon.tech/capmanage-checkpoint/checkpoint-fixture.txt');
      assert.match(request.headers.get('authorization') ?? '', /^AWS4-HMAC-SHA256 /);
      return new Response('CapManage staging fixture\n');
    };
    assert.equal(await checkStorage(storageEnv), true);
    await assert.rejects(() => checkStorage({ ...storageEnv, NEON_STORAGE_ENDPOINT: 'https://example.com' }));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
