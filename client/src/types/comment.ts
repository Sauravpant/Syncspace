/** Both ends are Yjs RelativePosition JSON, so anchors survive concurrent edits. */
export type CommentSelection = {
  from: Record<string, unknown>;
  to: Record<string, unknown>;
  quote: string;
};

export type Comment = {
  id: string;
  content: string;
  selection: CommentSelection | null;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  parentId: string | null;
  author: { id: string; name: string; avatarUrl: string | null };
};

export type CommentThread = Comment & { replies: Comment[] };
