import type { Document, Prisma } from '@prisma/client';
import { HttpError } from '@/lib/http-error';
import { prisma } from '@/lib/prisma';

export type DocumentRole = 'OWNER' | 'EDITOR' | 'VIEWER';

const ROLE_RANK: Record<DocumentRole, number> = { VIEWER: 0, EDITOR: 1, OWNER: 2 };

/**
 * Loads a document and the caller's role on it. A null `userId` is an
 * anonymous visitor, who can only view public documents. Throws 404 when the
 * document does not exist or the caller has no access (no leak of existence),
 * and 403 when the caller's role is below `minRole`.
 */
export async function getDocumentWithRole(
  slug: string,
  userId: string | null,
  minRole: DocumentRole = 'VIEWER',
): Promise<{ document: Document; role: DocumentRole }> {
  const document = await prisma.document.findUnique({
    where: { slug },
    include: { collaborators: { where: { userId: userId ?? '' }, select: { role: true } } },
  });
  if (!document) throw new HttpError(404, 'Document not found');

  const { collaborators, ...rest } = document;
  const role: DocumentRole | null =
    document.ownerId === userId
      ? 'OWNER'
      : (collaborators[0]?.role ?? (document.isPublic ? 'VIEWER' : null));

  if (!role) throw new HttpError(404, 'Document not found');
  if (ROLE_RANK[role] < ROLE_RANK[minRole]) throw new HttpError(403, 'Insufficient permissions');
  return { document: rest, role };
}

const summarySelect = {
  id: true,
  title: true,
  slug: true,
  preview: true,
  isPublic: true,
  createdAt: true,
  updatedAt: true,
  ownerId: true,
  owner: { select: { id: true, name: true, avatarUrl: true } },
  collaborators: { select: { userId: true, role: true } },
  _count: { select: { collaborators: true } },
} satisfies Prisma.DocumentSelect;

type SummaryRow = Prisma.DocumentGetPayload<{ select: typeof summarySelect }>;

function toSummary(row: SummaryRow, userId: string | null) {
  const { collaborators, _count, ownerId, ...doc } = row;
  const role: DocumentRole =
    ownerId === userId
      ? 'OWNER'
      : (collaborators.find((c) => c.userId === userId)?.role ?? 'VIEWER');
  return { ...doc, collaboratorCount: _count.collaborators, role };
}

export type ListParams = {
  page: number;
  limit: number;
  sort: 'updatedAt' | 'createdAt' | 'title';
  order: 'asc' | 'desc';
  search?: string;
  filter: 'all' | 'owned' | 'shared';
};

export async function listDocuments(userId: string, params: ListParams) {
  const owned: Prisma.DocumentWhereInput = { ownerId: userId };
  const shared: Prisma.DocumentWhereInput = { collaborators: { some: { userId } } };
  const where: Prisma.DocumentWhereInput = {
    ...(params.filter === 'owned'
      ? owned
      : params.filter === 'shared'
        ? shared
        : { OR: [owned, shared] }),
    ...(params.search && { title: { contains: params.search, mode: 'insensitive' } }),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      select: summarySelect,
      orderBy: { [params.sort]: params.order },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    }),
  ]);

  return {
    documents: rows.map((row) => toSummary(row, userId)),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getDocumentSummary(id: string, userId: string | null) {
  const row = await prisma.document.findUniqueOrThrow({ where: { id }, select: summarySelect });
  return toSummary(row, userId);
}

export async function getDocumentDetail(slug: string, userId: string | null) {
  const { document, role } = await getDocumentWithRole(slug, userId);
  // Contact details are for the owner, who manages access; others see names only.
  const contact = role === 'OWNER';
  const [summary, collaborators] = await Promise.all([
    getDocumentSummary(document.id, userId),
    userId
      ? prisma.collaborator.findMany({
          where: { documentId: document.id },
          select: {
            role: true,
            user: {
              select: { id: true, name: true, avatarUrl: true, email: contact, username: contact },
            },
          },
          orderBy: { createdAt: 'asc' },
        })
      : [],
  ]);
  return { ...summary, role, collaborators };
}
