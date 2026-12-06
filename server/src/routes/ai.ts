import { type RequestHandler, type Response, Router } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { docToHtml, docToText } from '@/lib/yjs-html';
import { requireAuth } from '@/middleware/auth';
import { getDocumentWithRole } from '@/services/document-service';
import { callIntelligence, intelligenceJson } from '@/services/intelligence-client';
import { withRoom } from '@/ws/yjs-server';

const AI_LIMIT_PER_MINUTE = 20;
// Inline suggestions fire on every typing pause, so they get their own, larger budget.
const SUGGEST_LIMIT_PER_MINUTE = 30;

const AI_ACTIONS = [
  'summarize',
  'rewrite',
  'expand',
  'shorten',
  'fix',
  'translate',
  'continue',
  'explain',
  'tone',
] as const;

const completeBody = z.object({
  slug: z.string().min(1),
  action: z.enum(AI_ACTIONS),
  selectedText: z.string().max(20_000).default(''),
  documentContext: z.string().max(100_000).default(''),
  language: z.string().max(50).default('English'),
  tone: z.string().max(50).default('professional'),
});

const chatBody = z.object({
  slug: z.string().min(1),
  message: z.string().min(1).max(4_000),
  selectedText: z.string().max(20_000).default(''),
  documentContext: z.string().max(100_000).default(''),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(20_000) }))
    .max(20)
    .default([]),
});

const suggestBody = z.object({
  slug: z.string().min(1),
  before: z.string().max(8_000),
  after: z.string().max(2_000).default(''),
  /** Code block language ('' when unset); omitted for prose. */
  language: z.string().max(40).optional(),
});

const slugBody = z.object({ slug: z.string().min(1) });
const similarityBody = z.object({ slug: z.string().min(1), otherSlug: z.string().min(1) });
const pdfQuery = z.object({
  toc: z.enum(['true', 'false']).default('false'),
  pageSize: z.enum(['A4', 'Letter']).default('A4'),
});

/** Fixed one-minute window per user and bucket, counted in Redis. */
function rateLimit(bucket: string, perMinute: number): RequestHandler {
  return async (req, res, next) => {
    const key = `rl:${bucket}:${req.user!.userId}`;
    const [count] = (await redis.multi().incr(key).expire(key, 60, 'NX').exec()) as [
      number,
      unknown,
    ];
    if (count > perMinute) {
      res.set('Retry-After', String(Math.max(await redis.ttl(key), 1)));
      res
        .status(429)
        .json({ success: false, error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
    next();
  };
}

const aiRateLimit = rateLimit('ai', AI_LIMIT_PER_MINUTE);
const suggestRateLimit = rateLimit('suggest', SUGGEST_LIMIT_PER_MINUTE);

/** Relays the intelligence service's SSE stream; aborts it if the client goes away. */
async function relaySse(res: Response, path: string, body: unknown) {
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const upstream = await callIntelligence(path, body, abort.signal);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  try {
    for await (const chunk of upstream.body!) res.write(chunk);
  } catch (err) {
    if (abort.signal.aborted) return;
    console.error('AI stream relay failed:', err);
    res.write(
      `data: ${JSON.stringify({ error: 'The AI response was interrupted. Please retry.' })}\n\n`,
    );
  }
  res.end();
}

async function readDoc(slug: string, userId: string) {
  const { document } = await getDocumentWithRole(slug, userId);
  const content = await withRoom(document.slug, document.id, async (room) => ({
    html: docToHtml(room.doc),
    text: docToText(room.doc),
  }));
  return { document, ...content };
}

// Mounted at /api
export const aiRouter = Router();

aiRouter.post('/ai/complete', requireAuth, aiRateLimit, async (req, res) => {
  const { slug, selectedText, documentContext, ...rest } = completeBody.parse(req.body);
  await getDocumentWithRole(slug, req.user!.userId, 'EDITOR');
  await relaySse(res, '/ai/complete', {
    ...rest,
    selected_text: selectedText,
    document_context: documentContext,
  });
});

aiRouter.post('/ai/chat', requireAuth, aiRateLimit, async (req, res) => {
  const { slug, message, selectedText, documentContext, history } = chatBody.parse(req.body);
  await getDocumentWithRole(slug, req.user!.userId);
  await relaySse(res, '/ai/chat', {
    message,
    selected_text: selectedText,
    document_context: documentContext,
    conversation_history: history,
  });
});

aiRouter.post('/ai/suggest', requireAuth, suggestRateLimit, async (req, res) => {
  const { slug, ...body } = suggestBody.parse(req.body);
  await getDocumentWithRole(slug, req.user!.userId, 'EDITOR');
  const data = await intelligenceJson<{ suggestion: string; provider: string | null }>(
    '/ai/suggest',
    body,
  );
  res.json({ success: true, data });
});

aiRouter.post('/analysis/analyze', requireAuth, async (req, res) => {
  const { slug } = slugBody.parse(req.body);
  const { html, text } = await readDoc(slug, req.user!.userId);
  const [entities, readability, toc] = await Promise.all([
    intelligenceJson('/analysis/entities', { text }),
    intelligenceJson('/analysis/readability', { text }),
    intelligenceJson('/analysis/toc', { html }),
  ]);
  res.json({ success: true, data: { entities, readability, toc } });
});

aiRouter.post('/analysis/similarity', requireAuth, async (req, res) => {
  const { slug, otherSlug } = similarityBody.parse(req.body);
  const [a, b] = await Promise.all([
    readDoc(slug, req.user!.userId),
    readDoc(otherSlug, req.user!.userId),
  ]);
  const data = await intelligenceJson('/analysis/similarity', { text_a: a.text, text_b: b.text });
  res.json({ success: true, data });
});

aiRouter.get('/documents/:slug/export/pdf', requireAuth, async (req, res) => {
  const { toc, pageSize } = pdfQuery.parse(req.query);
  const { document, html } = await readDoc(req.params.slug as string, req.user!.userId);
  const owner = await prisma.user.findUnique({
    where: { id: document.ownerId },
    select: { name: true },
  });
  const upstream = await callIntelligence('/export/pdf', {
    html,
    title: document.title,
    author: owner?.name ?? '',
    options: { include_toc: toc === 'true', page_size: pageSize },
  });
  const filename = document.title.replace(/[^\w\- ]+/g, '').trim() || 'document';
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}.pdf"`,
  });
  res.send(Buffer.from(await upstream.arrayBuffer()));
});
