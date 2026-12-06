import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '@/lib/http-error';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';
import { getDocumentWithRole } from '@/services/document-service';
import { recheckAccess } from '@/ws/yjs-server';

const role = z.enum(['EDITOR', 'VIEWER']);
const addBody = z.object({
  identifier: z.string().trim().min(1, 'Enter an email or GitHub username').max(254),
  role: role.default('EDITOR'),
});
const updateBody = z.object({ role });

const COLLABORATOR_SELECT = {
  role: true,
  user: { select: { id: true, name: true, avatarUrl: true, email: true, username: true } },
} as const;

// Mounted at /api/documents/:slug/collaborators
export const collaboratorsRouter = Router({ mergeParams: true });

collaboratorsRouter.use(requireAuth);

collaboratorsRouter.post('/', async (req, res) => {
  const { identifier, role: newRole } = addBody.parse(req.body);
  const { document } = await getDocumentWithRole(slugOf(req.params), req.user!.userId, 'OWNER');

  const handle = identifier.replace(/^@/, '').toLowerCase();
  const user = await prisma.user.findFirst({
    where:
      identifier.includes('@') && !identifier.startsWith('@')
        ? { email: { equals: identifier, mode: 'insensitive' } }
        : { username: handle },
    select: { id: true },
  });
  if (!user) {
    throw new HttpError(
      404,
      'No SyncSpace user with that email or username. They need to sign in once first.',
    );
  }
  if (user.id === document.ownerId) throw new HttpError(400, 'The owner already has full access');

  const existing = await prisma.collaborator.findUnique({
    where: { userId_documentId: { userId: user.id, documentId: document.id } },
  });
  if (existing) throw new HttpError(409, 'That person already has access');

  const collaborator = await prisma.collaborator.create({
    data: { userId: user.id, documentId: document.id, role: newRole },
    select: COLLABORATOR_SELECT,
  });
  res.status(201).json({ success: true, data: collaborator });
});

collaboratorsRouter.patch('/:userId', async (req, res) => {
  const { role: newRole } = updateBody.parse(req.body);
  const { document } = await getDocumentWithRole(slugOf(req.params), req.user!.userId, 'OWNER');
  const collaborator = await prisma.collaborator
    .update({
      where: { userId_documentId: { userId: req.params.userId!, documentId: document.id } },
      data: { role: newRole },
      select: COLLABORATOR_SELECT,
    })
    .catch(() => {
      throw new HttpError(404, 'Collaborator not found');
    });
  await recheckAccess(document.slug);
  res.json({ success: true, data: collaborator });
});

// The owner removes anyone; a collaborator may remove themselves (leave).
collaboratorsRouter.delete('/:userId', async (req, res) => {
  const me = req.user!.userId;
  const target = req.params.userId!;
  const { document } = await getDocumentWithRole(
    slugOf(req.params),
    me,
    target === me ? 'VIEWER' : 'OWNER',
  );
  const { count } = await prisma.collaborator.deleteMany({
    where: { userId: target, documentId: document.id },
  });
  if (!count) throw new HttpError(404, 'Collaborator not found');
  await recheckAccess(document.slug);
  res.json({ success: true });
});

function slugOf(params: Record<string, string | undefined>): string {
  return params.slug ?? '';
}
