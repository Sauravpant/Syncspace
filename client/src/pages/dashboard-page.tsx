import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UserMenu } from '@/components/auth/user-menu';
import { DashboardSidebar } from '@/components/dashboard/dashboard-sidebar';
import { DocumentCard, DocumentCardSkeleton } from '@/components/dashboard/document-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import { importMarkdown, MARKDOWN_ACCEPT } from '@/lib/files';
import { toast } from '@/stores/toast-store';
import type { DocumentFilter, DocumentList, DocumentSummary } from '@/types/document';

const PAGE_SIZE = 20;

function readFilter(value: string | null): DocumentFilter {
  return value === 'owned' || value === 'shared' ? value : 'all';
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params.get('filter'));
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(params.get('search') ?? '');
  const search = useDebounce(searchInput.trim(), 300);

  const [data, setData] = useState<DocumentList | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<DocumentSummary | null>(null);
  const [deleting, setDeleting] = useState<DocumentSummary | null>(null);

  const updateParams = useCallback(
    (next: Record<string, string | null>) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(next)) {
            if (v) p.set(k, v);
            else p.delete(k);
          }
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Keep the debounced search in the URL; a new search starts at page 1.
  useEffect(() => {
    if (search !== (params.get('search') ?? ''))
      updateParams({ search: search || null, page: null });
  }, [search, params, updateParams]);

  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = ++requestId.current; // ignore responses from superseded requests
    setLoading(true);
    try {
      const q = new URLSearchParams({ filter, page: String(page), limit: String(PAGE_SIZE) });
      const urlSearch = params.get('search');
      if (urlSearch) q.set('search', urlSearch);
      const result = await api<DocumentList>(`/api/documents?${q}`);
      if (id === requestId.current) setData(result);
    } catch (err) {
      if (id === requestId.current)
        toast.error(err instanceof Error ? err.message : 'Could not load documents');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [filter, page, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const createDocument = async () => {
    setCreating(true);
    try {
      const doc = await api<DocumentSummary>('/api/documents', { method: 'POST', body: '{}' });
      navigate(`/d/${doc.slug}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create document');
      setCreating(false);
    }
  };

  const importInput = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    setCreating(true);
    try {
      const title = file.name.replace(/\.(md|markdown)$/i, '').slice(0, 200) || 'Imported document';
      const doc = await api<DocumentSummary>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      try {
        await importMarkdown(doc.slug, file);
      } catch (err) {
        // Don't leave an empty document behind when the file is rejected.
        await api(`/api/documents/${doc.slug}`, { method: 'DELETE' }).catch(() => undefined);
        throw err;
      }
      navigate(`/d/${doc.slug}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not import the file');
      setCreating(false);
    }
  };

  const submitRename = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!renaming) return;
    const title = String(new FormData(e.currentTarget).get('title') ?? '').trim();
    if (!title || title === renaming.title) {
      setRenaming(null);
      return;
    }
    try {
      await api(`/api/documents/${renaming.slug}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      });
      toast.success('Document renamed');
      setRenaming(null);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not rename document');
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await api(`/api/documents/${deleting.slug}`, { method: 'DELETE' });
      toast.success(`Deleted "${deleting.title}"`);
      setDeleting(null);
      // Step back a page if this removed the last item on it.
      if (data && data.documents.length === 1 && page > 1) updateParams({ page: String(page - 1) });
      else void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete document');
    }
  };

  const newButton = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => importInput.current?.click()}
        disabled={creating}
        className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        Import .md
      </button>
      <input
        ref={importInput}
        type="file"
        accept={MARKDOWN_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void importFile(file);
        }}
      />
      <button
        type="button"
        onClick={createDocument}
        disabled={creating}
        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-surface hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        <span aria-hidden="true">+</span> {creating ? 'Creating…' : 'New document'}
      </button>
    </div>
  );

  const docs = data?.documents ?? [];
  const pagination = data?.pagination;
  const urlSearch = params.get('search');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-surface px-4 sm:px-6">
        <span className="font-semibold tracking-tight">SyncSpace</span>
        <ThemeToggle />
        <UserMenu />
      </header>

      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 md:flex-row md:py-10">
        <aside className="md:w-52 md:shrink-0">
          <DashboardSidebar
            filter={filter}
            onFilterChange={(f) => updateParams({ filter: f === 'all' ? null : f, page: null })}
          />
        </aside>

        <main className="min-w-0 flex-1">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Documents</h1>
            <div className="flex gap-2">
              <label className="relative flex-1 sm:w-64 sm:flex-none">
                <span className="sr-only">Search documents</span>
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by title…"
                  className="w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </label>
              {newButton}
            </div>
          </div>

          <section aria-busy={loading} className="mt-6">
            {loading && !data ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <DocumentCardSkeleton key={i} />
                ))}
              </div>
            ) : docs.length === 0 ? (
              urlSearch ? (
                <EmptyState
                  title="No matching documents"
                  description={`Nothing matches "${urlSearch}". Try a different title.`}
                />
              ) : filter === 'shared' ? (
                <EmptyState
                  title="Nothing shared with you yet"
                  description="Documents other people share with you will show up here."
                />
              ) : (
                <EmptyState
                  title="No documents yet"
                  description="Create your first document and invite others to write with you."
                  action={newButton}
                />
              )
            ) : (
              <div
                className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}
              >
                {docs.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    document={doc}
                    onRename={setRenaming}
                    onDelete={setDeleting}
                  />
                ))}
              </div>
            )}
          </section>

          {pagination && pagination.totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-8 flex items-center justify-between text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page - 1 > 1 ? String(page - 1) : null })}
                className="rounded-lg border border-slate-300 bg-surface px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-slate-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => updateParams({ page: String(page + 1) })}
                className="rounded-lg border border-slate-300 bg-surface px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
              </button>
            </nav>
          )}
        </main>
      </div>

      <Modal open={!!renaming} title="Rename document" onClose={() => setRenaming(null)}>
        {renaming && (
          <form onSubmit={submitRename} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-700">Title</span>
              <input
                name="title"
                defaultValue={renaming.title}
                maxLength={200}
                required
                autoFocus
                className="rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenaming(null)}
                className="rounded-lg px-4 py-2 text-sm hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-surface hover:bg-slate-800"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!deleting} title="Delete document?" onClose={() => setDeleting(null)}>
        <p className="text-sm text-slate-600">
          “{deleting?.title}” will be permanently deleted for everyone, including its versions and
          comments. This cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleting(null)}
            className="rounded-lg px-4 py-2 text-sm hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:brightness-110"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
