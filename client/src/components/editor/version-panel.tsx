import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { toast } from '@/stores/toast-store';
import { VERSION_KIND_LABEL, type Version, type VersionList } from '@/types/version';

type VersionPanelProps = {
  slug: string;
  canEdit: boolean;
  selectedId: string | null;
  onSelect: (version: Version | null) => void;
  onClose: () => void;
  /** Bumped by the parent after a restore so the list reloads. */
  refreshKey: number;
};

const PAGE_SIZE = 20;

export function VersionPanel({
  slug,
  canEdit,
  selectedId,
  onSelect,
  onClose,
  refreshKey,
}: VersionPanelProps) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPage = useCallback(
    async (p: number) => {
      setLoading(true);
      try {
        const data = await api<VersionList>(
          `/api/documents/${slug}/versions?page=${p}&limit=${PAGE_SIZE}`,
        );
        setVersions((prev) => (p === 1 ? data.versions : [...prev, ...data.versions]));
        setHasMore(p < data.pagination.totalPages);
        setPage(p);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not load versions');
      } finally {
        setLoading(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    void loadPage(1);
  }, [loadPage, refreshKey]);

  const saveVersion = async () => {
    setSaving(true);
    try {
      await api(`/api/documents/${slug}/versions`, { method: 'POST', body: '{}' });
      toast.success('Version saved');
      await loadPage(1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save version');
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside
      aria-label="Version history"
      className="flex w-full shrink-0 flex-col border-l border-slate-200 bg-surface sm:w-80"
    >
      <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4">
        <h2 className="text-sm font-semibold text-slate-900">Version history</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close version history"
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          ×
        </button>
      </div>

      {canEdit && (
        <div className="border-b border-slate-200 p-3">
          <button
            type="button"
            onClick={saveVersion}
            disabled={saving}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save current version'}
          </button>
        </div>
      )}

      <ol className="flex-1 overflow-y-auto py-1">
        <li>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-current={selectedId === null ? 'true' : undefined}
            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 aria-[current=true]:bg-slate-100"
          >
            <span className="block text-sm font-medium text-slate-900">Current version</span>
            <span className="text-xs text-slate-500">Live document</span>
          </button>
        </li>
        {versions.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              onClick={() => onSelect(v)}
              aria-current={selectedId === v.id ? 'true' : undefined}
              className="w-full px-4 py-2.5 text-left hover:bg-slate-50 aria-[current=true]:bg-slate-100"
            >
              <span className="block text-sm font-medium text-slate-900">
                <time dateTime={v.createdAt} title={new Date(v.createdAt).toLocaleString()}>
                  {timeAgo(v.createdAt)}
                </time>
              </span>
              <span className="block text-xs text-slate-500">
                {VERSION_KIND_LABEL[v.kind]} · by {v.createdBy.name}
              </span>
            </button>
          </li>
        ))}
        {!loading && versions.length === 0 && (
          <li className="px-4 py-6 text-center text-sm text-slate-500">
            No saved versions yet. Versions are saved automatically every 5 minutes while editing.
          </li>
        )}
        {loading && <li className="px-4 py-3 text-sm text-slate-400">Loading…</li>}
        {hasMore && !loading && (
          <li className="p-3">
            <button
              type="button"
              onClick={() => void loadPage(page + 1)}
              className="w-full rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
            >
              Load more
            </button>
          </li>
        )}
      </ol>
    </aside>
  );
}
