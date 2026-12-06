import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { optionalAuth, requireAuth } from '@/middleware/auth';
import {
  getDocumentDetail,
  getDocumentSummary,
  getDocumentWithRole,
  listDocuments,
} from '@/services/document-service';
import { closeDeletedRoom, recheckAccess } from '@/ws/yjs-server';

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  sort: z.enum(['updatedAt', 'createdAt', 'title']).default('updatedAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  search: z.string().trim().max(200).optional(),
  filter: z.enum(['all', 'owned', 'shared']).default('all'),
});

const createBody = z.object({ title: z.string().trim().min(1).max(200).optional() });

const updateBody = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    isPublic: z.boolean().optional(),
  })
  .refine((b) => b.title !== undefined || b.isPublic !== undefined, 'Nothing to update');

export const documentsRouter = Router();

// Public documents are readable without signing in.
documentsRouter.get('/:slug', optionalAuth, async (req, res) => {
  res.json({
    success: true,
    data: await getDocumentDetail(req.params.slug as string, req.user?.userId ?? null),
  });
});

documentsRouter.use(requireAuth);

documentsRouter.post('/', async (req, res) => {
  const { title } = createBody.parse(req.body ?? {});
  const userId = req.user!.userId;
  const doc = await prisma.document.create({ data: { ownerId: userId, ...(title && { title }) } });
  res.status(201).json({ success: true, data: await getDocumentSummary(doc.id, userId) });
});

documentsRouter.get('/', async (req, res) => {
  const params = listQuery.parse(req.query);
  res.json({ success: true, data: await listDocuments(req.user!.userId, params) });
});

documentsRouter.patch('/:slug', async (req, res) => {
  const body = updateBody.parse(req.body);
  const userId = req.user!.userId;
  // Editors may rename; only the owner may change visibility.
  const { document } = await getDocumentWithRole(
    req.params.slug,
    userId,
    body.isPublic !== undefined ? 'OWNER' : 'EDITOR',
  );
  await prisma.document.update({ where: { id: document.id }, data: body });
  if (body.isPublic !== undefined && body.isPublic !== document.isPublic) {
    await recheckAccess(document.slug);
  }
  res.json({ success: true, data: await getDocumentSummary(document.id, userId) });
});

documentsRouter.delete('/:slug', async (req, res) => {
  const { document } = await getDocumentWithRole(req.params.slug, req.user!.userId, 'OWNER');
  await prisma.document.delete({ where: { id: document.id } });
  await closeDeletedRoom(document.slug);
  res.json({ success: true });
});
