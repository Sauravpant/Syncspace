import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '@/lib/http-error';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';
import { getDocumentWithRole } from '@/services/document-service';
import { notifyCommentsChanged } from '@/ws/yjs-server';

// Yjs RelativePosition JSON for both ends, plus the quoted text for display.
const selection = z.object({
  from: z.record(z.string(), z.unknown()),
  to: z.record(z.string(), z.unknown()),
  quote: z.string().max(500),
});

const createBody = z.object({
  content: z.string().trim().min(1).max(5000),
  selection: selection.nullish(),
  parentId: z.string().nullish(),
});

const updateBody = z
  .object({
    content: z.string().trim().min(1).max(5000).optional(),
    resolved: z.boolean().optional(),
  })
  .refine((b) => b.content !== undefined || b.resolved !== undefined, 'Nothing to update');

const authorSelect = { select: { id: true, name: true, avatarUrl: true } } as const;
const commentSelect = {
  id: true,
  content: true,
  selection: true,
  resolved: true,
  createdAt: true,
  updatedAt: true,
  parentId: true,
  author: authorSelect,
} as const;

// Mounted at /api/documents/:slug/comments
export const commentsRouter = Router({ mergeParams: true });

commentsRouter.use(requireAuth);

const slugOf = (params: Record<string, string | undefined>) => params.slug ?? '';

async function findComment(documentId: string, commentId: string) {
  const comment = await prisma.comment.findFirst({ where: { id: commentId, documentId } });
  if (!comment) throw new HttpError(404, 'Comment not found');
  return comment;
}

commentsRouter.get('/', async (req, res) => {
  const { document } = await getDocumentWithRole(slugOf(req.params), req.user!.userId);
  const threads = await prisma.comment.findMany({
    where: { documentId: document.id, parentId: null },
    select: {
      ...commentSelect,
      replies: { select: commentSelect, orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ success: true, data: threads });
});

// Anyone who can read the document can comment, viewers included.
commentsRouter.post('/', async (req, res) => {
  const body = createBody.parse(req.body);
  const userId = req.user!.userId;
  const { document } = await getDocumentWithRole(slugOf(req.params), userId);

  if (body.parentId) {
    const parent = await findComment(document.id, body.parentId);
    if (parent.parentId) throw new HttpError(400, 'Replies cannot be nested');
  }

  const comment = await prisma.comment.create({
    data: {
      content: body.content,
      selection: body.parentId ? undefined : (body.selection as Prisma.InputJsonObject | undefined),
      parentId: body.parentId ?? null,
      documentId: document.id,
      authorId: userId,
    },
    select: commentSelect,
  });
  await notifyCommentsChanged(document.slug);
  res.status(201).json({ success: true, data: comment });
});

commentsRouter.patch('/:commentId', async (req, res) => {
  const body = updateBody.parse(req.body);
  const userId = req.user!.userId;
  const { document, role } = await getDocumentWithRole(slugOf(req.params), userId);
  const comment = await findComment(document.id, req.params.commentId!);
  const isAuthor = comment.authorId === userId;

  if (body.content !== undefined && !isAuthor) {
    throw new HttpError(403, 'Only the author can edit a comment');
  }
  if (body.resolved !== undefined) {
    if (comment.parentId) throw new HttpError(400, 'Only threads can be resolved');
    if (!isAuthor && role === 'VIEWER') throw new HttpError(403, 'Insufficient permissions');
  }

  const updated = await prisma.comment.update({
    where: { id: comment.id },
    data: body,
    select: commentSelect,
  });
  await notifyCommentsChanged(document.slug);
  res.json({ success: true, data: updated });
});

commentsRouter.delete('/:commentId', async (req, res) => {
  const userId = req.user!.userId;
  const { document, role } = await getDocumentWithRole(slugOf(req.params), userId);
  const comment = await findComment(document.id, req.params.commentId!);
  if (comment.authorId !== userId && role !== 'OWNER') {
    throw new HttpError(403, 'Only the author or document owner can delete a comment');
  }
  await prisma.comment.delete({ where: { id: comment.id } }); // replies cascade
  await notifyCommentsChanged(document.slug);
  res.json({ success: true });
});
