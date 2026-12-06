import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const PORT = Number(process.env.PORT ?? 3001);
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';
export const CLIENT_URL = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

export const JWT_SECRET = required('JWT_SECRET');
export const GITHUB_CLIENT_ID = required('GITHUB_CLIENT_ID');
export const GITHUB_CLIENT_SECRET = required('GITHUB_CLIENT_SECRET');
export const GITHUB_CALLBACK_URL =
  process.env.GITHUB_CALLBACK_URL ?? `http://localhost:${PORT}/api/auth/github/callback`;
export const INTELLIGENCE_SERVICE_URL =
  process.env.INTELLIGENCE_SERVICE_URL ?? 'http://localhost:8000';
