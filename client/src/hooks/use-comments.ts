import { useCallback, useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { api } from '@/lib/api';
import { toast } from '@/stores/toast-store';
import type { CommentThread } from '@/types/comment';

/**
 * Loads a document's comment threads and refetches whenever the server bumps
 * `meta.commentsRev` in the shared Yjs doc (i.e. someone changed a comment).
 */
export function useComments(slug: string, doc: Y.Doc, enabled = true) {
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setThreads(await api<CommentThread[]>(`/api/documents/${slug}/comments`));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load comments');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (!enabled) return;
    void reload();
    const meta = doc.getMap('meta');
    const onChange = (event: Y.YMapEvent<unknown>) => {
      if (event.keysChanged.has('commentsRev')) void reload();
    };
    meta.observe(onChange);
    return () => meta.unobserve(onChange);
  }, [doc, reload, enabled]);

  return { threads, loading, reload };
}
