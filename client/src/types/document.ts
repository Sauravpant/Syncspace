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

export type Collaborator = {
  role: 'EDITOR' | 'VIEWER';
  /** `email` and `username` are only sent to the owner. */
  user: {
    id: string;
    name: string;
    avatarUrl: string | null;
    email?: string | null;
    username?: string | null;
  };
};

export type DocumentDetail = DocumentSummary & { collaborators: Collaborator[] };
