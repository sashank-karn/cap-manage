import dotenv from 'dotenv';
import { z } from 'zod';

// Tests must never load a developer's local provider credentials.
if (process.env.NODE_ENV !== 'test') dotenv.config();

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().default('5000'),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  MONGO_URI_LOCAL: z.string().optional(),
  ACCESS_TOKEN_SECRET: z.string().min(32, 'ACCESS_TOKEN_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_SECRET: z.string().min(32, 'REFRESH_TOKEN_SECRET must be at least 32 characters'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),
  EMAIL_VERIFICATION_TOKEN_EXPIRES_IN_MINUTES: z.string().default('30'),
  PASSWORD_RESET_TOKEN_EXPIRES_IN_MINUTES: z.string().default('30'),
  BCRYPT_SALT_ROUNDS: z.string().default('10'),
  MAIL_FROM: z.string().email().default('noreply-capmanage@sashankkarn.com.np'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  FRONTEND_BASE_URL: z.string().url().default('http://localhost:3000'),
  // Optional CSV of additional allowed CORS origins, e.g., "http://127.0.0.1:3000,http://localhost:5173"
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  // Optional default admin bootstrap
  ADMIN_EMAIL: z.string().email().default('contact@sashankkarn.com.np'),
  ADMIN_NAME: z.string().default('Administrator'),
  ADMIN_PASSWORD: z.string().min(12).optional(),
  // Storage security
  FILE_ENCRYPTION_KEY: z.string().optional(),
  FILE_STORAGE_PROVIDER: z.enum(['local', 'neon']).default('local'),
  NEON_STORAGE_ENDPOINT: z.string().optional(),
  NEON_STORAGE_REGION: z.string().optional(),
  NEON_STORAGE_BUCKET: z.string().optional(),
  NEON_STORAGE_ACCESS_KEY: z.string().optional(),
  NEON_STORAGE_SECRET_KEY: z.string().optional(),
  CLAMAV_HOST: z.string().optional(),
  CLAMAV_PORT: z.string().optional()
}).superRefine((config, ctx) => {
  if (config.FILE_STORAGE_PROVIDER === 'neon') {
    for (const key of ['NEON_STORAGE_ENDPOINT', 'NEON_STORAGE_REGION', 'NEON_STORAGE_BUCKET', 'NEON_STORAGE_ACCESS_KEY', 'NEON_STORAGE_SECRET_KEY'] as const) {
      if (!config[key]?.trim()) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `${key} is required for Neon file storage` });
    }
    if (config.NEON_STORAGE_ENDPOINT) {
      try {
        const endpoint = new URL(config.NEON_STORAGE_ENDPOINT);
        if (endpoint.protocol !== 'https:' || !endpoint.hostname.endsWith('.neon.tech') || endpoint.username || endpoint.password || endpoint.port || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error();
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['NEON_STORAGE_ENDPOINT'], message: 'Use the HTTPS Neon storage endpoint without a path' });
      }
    }
    if (config.NEON_STORAGE_BUCKET && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(config.NEON_STORAGE_BUCKET)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['NEON_STORAGE_BUCKET'], message: 'Invalid storage bucket name' });
    }
  }
  if (config.NODE_ENV !== 'production') return;
  if (config.FILE_STORAGE_PROVIDER !== 'neon') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['FILE_STORAGE_PROVIDER'], message: 'Production requires configured Neon file storage' });
  }
  const requireSetting = (key: 'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_USER' | 'SMTP_PASS' | 'FILE_ENCRYPTION_KEY') => {
    if (!config[key]?.trim()) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `${key} is required in production` });
  };
  requireSetting('FILE_ENCRYPTION_KEY');
  if (!config.BREVO_API_KEY?.trim()) {
    (['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'] as const).forEach(requireSetting);
  }
  let validFrontendOrigin = false;
  try {
    const frontend = new URL(config.FRONTEND_BASE_URL);
    validFrontendOrigin = frontend.protocol === 'https:' && frontend.origin === config.FRONTEND_BASE_URL;
  } catch { /* The URL validator reports malformed URLs. */ }
  if (!validFrontendOrigin) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['FRONTEND_BASE_URL'], message: 'Production frontend URL must be an HTTPS origin without a path or trailing slash' });
  }
  if (config.ACCESS_TOKEN_SECRET === config.REFRESH_TOKEN_SECRET) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['REFRESH_TOKEN_SECRET'], message: 'Access and refresh secrets must be different' });
  }
  if (config.SMTP_PORT && (!/^\d+$/.test(config.SMTP_PORT) || Number(config.SMTP_PORT) < 1 || Number(config.SMTP_PORT) > 65535)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['SMTP_PORT'], message: 'SMTP_PORT must be a valid port' });
  }
  const key = config.FILE_ENCRYPTION_KEY;
  if (key && !/^[a-f\d]{64}$/i.test(key) && Buffer.from(key, 'base64').length !== 32 && Buffer.byteLength(key) !== 32) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['FILE_ENCRYPTION_KEY'], message: 'FILE_ENCRYPTION_KEY must represent 32 bytes' });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration', parsed.error.format());
  throw new Error('Invalid environment configuration');
}

export const env = {
  ...parsed.data,
  port: parseInt(parsed.data.PORT, 10),
  saltRounds: parseInt(parsed.data.BCRYPT_SALT_ROUNDS, 10),
  emailVerificationExpiryMinutes: parseInt(parsed.data.EMAIL_VERIFICATION_TOKEN_EXPIRES_IN_MINUTES, 10),
  passwordResetExpiryMinutes: parseInt(parsed.data.PASSWORD_RESET_TOKEN_EXPIRES_IN_MINUTES, 10),
  smtpPort: parsed.data.SMTP_PORT ? parseInt(parsed.data.SMTP_PORT, 10) : undefined
};
