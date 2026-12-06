export type DocumentRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export type DocumentSummary = {
  id: string;
  title: string;
  slug: string;
  preview: string | null;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; name: string; avatarUrl: string | null };
  collaboratorCount: number;
  role: DocumentRole;
};

export type DocumentFilter = 'all' | 'owned' | 'shared';

export type Pagination = { page: number; limit: number; total: number; totalPages: number };

export type DocumentList = { documents: DocumentSummary[]; pagination: Pagination };
