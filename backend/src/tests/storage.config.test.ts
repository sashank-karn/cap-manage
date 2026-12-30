import { envSchema } from '../config/env';

describe('production storage configuration', () => {
  const production = {
    NODE_ENV: 'production', MONGO_URI: 'mongodb://127.0.0.1/demo',
    ACCESS_TOKEN_SECRET: 'access-secret-example-01234567890123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-example-012345678901234567',
    FRONTEND_BASE_URL: 'https://demo.example.com', FILE_ENCRYPTION_KEY: 'ab'.repeat(32),
    SMTP_HOST: 'smtp.example.com', SMTP_PORT: '587', SMTP_USER: 'example', SMTP_PASS: 'example'
  };

  it('rejects local-only storage and missing credentials', () => {
    expect(envSchema.safeParse(production).success).toBe(false);
    expect(envSchema.safeParse({ ...production, FILE_STORAGE_PROVIDER: 'neon' }).success).toBe(false);
  });

  it('accepts a fully configured Neon endpoint and rejects unrelated hosts', () => {
    const neon = { ...production, FILE_STORAGE_PROVIDER: 'neon', NEON_STORAGE_ENDPOINT: 'https://dummy.storage.neon.tech', NEON_STORAGE_REGION: 'us-east-2', NEON_STORAGE_BUCKET: 'private-demo', NEON_STORAGE_ACCESS_KEY: 'example-access', NEON_STORAGE_SECRET_KEY: 'example-secret' };
    expect(envSchema.safeParse(neon).success).toBe(true);
    expect(envSchema.safeParse({ ...neon, NEON_STORAGE_ENDPOINT: 'https://example.com' }).success).toBe(false);
  });

  it('accepts a Brevo API key in place of SMTP and rejects missing email configuration', () => {
    const config = { ...production, SMTP_HOST: '', SMTP_PORT: '', SMTP_USER: '', SMTP_PASS: '', FILE_STORAGE_PROVIDER: 'neon', NEON_STORAGE_ENDPOINT: 'https://dummy.storage.neon.tech', NEON_STORAGE_REGION: 'us-east-2', NEON_STORAGE_BUCKET: 'private-demo', NEON_STORAGE_ACCESS_KEY: 'example-access', NEON_STORAGE_SECRET_KEY: 'example-secret' };
    expect(envSchema.safeParse({ ...config, BREVO_API_KEY: 'test-key' }).success).toBe(true);
    expect(envSchema.safeParse(config).success).toBe(false);
  });
});
