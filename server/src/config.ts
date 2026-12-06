import 'dotenv/config';

export const PORT = Number(process.env.PORT ?? 3001);
export const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';
