import { Router } from 'express';
import * as Y from 'yjs';
import { z } from 'zod';
import { HttpError } from '@/lib/http-error';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/middleware/auth';
import { getDocumentWithRole } from '@/services/document-service';
import { createVersion, VERSION_SELECT } from '@/ws/persistence';
import { withRoom } from '@/ws/yjs-server';

// AI kind marks the snapshot taken before an AI edit is applied.
const createBody = z.object({ kind: z.enum(['MANUAL', 'AI']).default('MANUAL') });

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// Mounted at /api/documents/:slug/versions
export const versionsRouter = Router({ mergeParams: true });

versionsRouter.use(requireAuth);

versionsRouter.get('/', async (req, res) => {
  const { page, limit } = listQuery.parse(req.query);
  const { document } = await getDocumentWithRole(slugOf(req.params), req.user!.userId);
  const where = { documentId: document.id };
  const [total, versions] = await prisma.$transaction([
    prisma.documentVersion.count({ where }),
    prisma.documentVersion.findMany({
      where,
      select: VERSION_SELECT,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);
  res.json({
    success: true,
    data: {
      versions,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    },
  });
});

versionsRouter.post('/', async (req, res) => {
  const userId = req.user!.userId;
  const { kind } = createBody.parse(req.body ?? {});
  const { document } = await getDocumentWithRole(slugOf(req.params), userId, 'EDITOR');
  const version = await withRoom(document.slug, document.id, async (room) => {
    const v = await createVersion(document.id, Y.encodeStateAsUpdate(room.doc), kind, userId);
    room.markVersioned();
    return v;
  });
  res.status(201).json({ success: true, data: version });
});

versionsRouter.get('/:versionId', async (req, res) => {
  const { document } = await getDocumentWithRole(slugOf(req.params), req.user!.userId);
  const version = await findVersion(document.id, req.params.versionId!);
  const { content, ...meta } = version;
  res.json({ success: true, data: { ...meta, content: Buffer.from(content).toString('base64') } });
});

versionsRouter.post('/:versionId/restore', async (req, res) => {
  const userId = req.user!.userId;
  const { document } = await getDocumentWithRole(slugOf(req.params), userId, 'EDITOR');
  const version = await findVersion(document.id, req.params.versionId!);

  const safety = await withRoom(document.slug, document.id, async (room) => {
    // Safety net: snapshot the current state before overwriting it.
    const snapshot = await createVersion(
      document.id,
      Y.encodeStateAsUpdate(room.doc),
      'RESTORE',
      userId,
    );
    await room.replaceContent(new Uint8Array(version.content));
    room.markVersioned();
    return snapshot;
  });
  if (version.title !== document.title) {
    await prisma.document.update({ where: { id: document.id }, data: { title: version.title } });
  }
  res.json({ success: true, data: { restored: version.id, safetyVersion: safety } });
});

function slugOf(params: Record<string, string | undefined>): string {
  return params.slug ?? '';
}

async function findVersion(documentId: string, versionId: string) {
  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
    select: { ...VERSION_SELECT, content: true },
  });
  if (!version) throw new HttpError(404, 'Version not found');
  return version;
}
