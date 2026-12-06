import type { Pagination } from '@/types/document';

export type VersionKind = 'AUTO' | 'MANUAL' | 'RESTORE' | 'AI';

export type Version = {
  id: string;
  kind: VersionKind;
  title: string;
  createdAt: string;
  createdBy: { id: string; name: string; avatarUrl: string | null };
};

export type VersionWithContent = Version & { content: string /* base64 Yjs state */ };

export type VersionList = { versions: Version[]; pagination: Pagination };

export const VERSION_KIND_LABEL: Record<VersionKind, string> = {
  AUTO: 'Auto-save',
  MANUAL: 'Manual save',
  RESTORE: 'Before restore',
  AI: 'Before AI edit',
};
