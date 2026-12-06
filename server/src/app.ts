import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { CLIENT_URL } from '@/config';
import { HttpError } from '@/lib/http-error';
import { aiRouter } from '@/routes/ai';
import { authRouter } from '@/routes/auth';
import { collaboratorsRouter } from '@/routes/collaborators';
import { commentsRouter } from '@/routes/comments';
import { documentsRouter } from '@/routes/documents';
import { versionsRouter } from '@/routes/versions';

export const app = express();

app.use(cors({ origin: CLIENT_URL, credentials: true, exposedHeaders: ['Retry-After'] }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', uptime: process.uptime() } });
});

app.use('/api/auth', authRouter);
app.use('/api/documents', documentsRouter);
app.use('/api/documents/:slug/versions', versionsRouter);
app.use('/api/documents/:slug/comments', commentsRouter);
app.use('/api/documents/:slug/collaborators', collaboratorsRouter);
app.use('/api', aiRouter);

app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Not found' });
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ success: false, error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ success: false, error: err.issues[0]?.message ?? 'Invalid request' });
    return;
  }
  console.error(err);
  res.status(500).json({ success: false, error: 'Internal server error' });
};
app.use(errorHandler);
