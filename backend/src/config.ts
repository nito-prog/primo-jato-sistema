import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().url().refine((url) => url.startsWith('postgresql://') || url.startsWith('postgres://'), 'DATABASE_URL deve ser PostgreSQL'),
  DIRECT_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter ao menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(2).default(1),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  RESEND_API_KEY: z.preprocess((value) => value === '' ? undefined : value, z.string().min(10).optional()),
  EMAIL_FROM: z.preprocess((value) => value === '' ? undefined : value, z.string().email().optional()),
  PASSWORD_RESET_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
  PASSWORD_RESET_DEBUG: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuração inválida:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = parsed.data;
export const corsOrigins = new Set(env.CORS_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean));
