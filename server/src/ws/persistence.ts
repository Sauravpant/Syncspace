import type { VersionKind } from '@prisma/client';
import * as Y from 'yjs';
import { prisma } from '@/lib/prisma';

/** Tiptap's Collaboration extension stores the document in this fragment. */
export const FRAGMENT = 'default';
const PREVIEW_LENGTH = 200;

function textOf(node: Y.XmlFragment | Y.XmlElement): string {
  const parts: string[] = [];
  for (const child of node.toArray()) {
    if (child instanceof Y.XmlText) {
      parts.push(
        (child.toDelta() as { insert: unknown }[])
          .map((op) => (typeof op.insert === 'string' ? op.insert : ''))
          .join(''),
      );
    } else if (child instanceof Y.XmlElement) {
      parts.push(textOf(child));
    }
  }
  return parts.filter(Boolean).join(' ');
}

export function previewOf(doc: Y.Doc): string {
  return textOf(doc.getXmlFragment(FRAGMENT)).replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LENGTH);
}

export async function loadDocState(documentId: string, doc: Y.Doc): Promise<void> {
  const row = await prisma.document.findUnique({
    where: { id: documentId },
    select: { content: true },
  });
  if (row?.content) Y.applyUpdate(doc, new Uint8Array(row.content));
}

export async function createVersion(
  documentId: string,
  state: Uint8Array,
  kind: VersionKind,
  createdById: string,
) {
  const { title } = await prisma.document.findUniqueOrThrow({
    where: { id: documentId },
    select: { title: true },
  });
  return prisma.documentVersion.create({
    data: { documentId, content: Buffer.from(state), title, kind, createdById },
    select: VERSION_SELECT,
  });
}

export const VERSION_SELECT = {
  id: true,
  kind: true,
  title: true,
  createdAt: true,
  createdBy: { select: { id: true, name: true, avatarUrl: true } },
} as const;

export async function saveDocState(documentId: string, doc: Y.Doc): Promise<void> {
  await prisma.document.update({
    where: { id: documentId },
    data: { content: Buffer.from(Y.encodeStateAsUpdate(doc)), preview: previewOf(doc) || null },
  });
}
