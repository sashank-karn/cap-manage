import { neon } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';

export interface Env {
  DATABASE_URL: string;
  PROBE_SECRET: string;
  NEON_STORAGE_ENDPOINT: string;
  NEON_STORAGE_REGION: string;
  NEON_STORAGE_BUCKET: string;
  NEON_STORAGE_ACCESS_KEY: string;
  NEON_STORAGE_SECRET_KEY: string;
}

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function authorized(request: Request, secret: string): Promise<boolean> {
  if (!secret || secret.length < 32) return false;
  const provided = request.headers.get('Authorization') ?? '';
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`Bearer ${secret}`));
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(provided));
}

export async function checkStorage(env: Env): Promise<boolean> {
  const endpoint = new URL(env.NEON_STORAGE_ENDPOINT);
  if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.neon.tech') || endpoint.username || endpoint.password || endpoint.port || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('Invalid storage endpoint');
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.NEON_STORAGE_BUCKET)) throw new Error('Invalid bucket name');
  const client = new AwsClient({
    accessKeyId: env.NEON_STORAGE_ACCESS_KEY,
    secretAccessKey: env.NEON_STORAGE_SECRET_KEY,
    region: env.NEON_STORAGE_REGION,
    service: 's3'
  });
  const url = new URL(`/${encodeURIComponent(env.NEON_STORAGE_BUCKET)}/checkpoint-fixture.txt`, endpoint);
  const content = await client.fetch(url, { redirect: 'error' });
  if (!content.ok) throw new Error('Storage download failed');
  if (!content.body) throw new Error('Object storage response is empty');
  const reader = content.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 1024) { await reader.cancel(); throw new Error('Fixture too large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes) === 'CapManage staging fixture\n';
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers });
    if (url.pathname === '/healthz') return Response.json({ status: 'ok' }, { headers });
    if (url.pathname !== '/probe') return new Response('Not found', { status: 404, headers });
    if (!await authorized(request, env.PROBE_SECRET)) return new Response('Unauthorized', { status: 401, headers });
    try {
      const sql = neon(env.DATABASE_URL);
      const rows = await sql`SELECT message FROM checkpoint_fixture WHERE id = 1`;
      const database = rows.length === 1 && rows[0].message === 'CapManage staging fixture';
      const storage = await checkStorage(env);
      return Response.json({ database, storage }, { status: database && storage ? 200 : 503, headers });
    } catch {
      return Response.json({ error: 'Dependency check failed' }, { status: 503, headers });
    }
  }
};
