import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { UserMenu } from '@/components/auth/user-menu';
import { ActiveUsers } from '@/components/editor/active-users';
import { CollaborativeEditor, type EditorPanel } from '@/components/editor/collaborative-editor';
import { DocumentTitle } from '@/components/editor/document-title';
import { FileMenu } from '@/components/editor/file-menu';
import { ShareModal } from '@/components/editor/share-modal';
import { ErrorPage } from '@/components/ui/error-page';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { useYjs } from '@/hooks/use-yjs';
import { api } from '@/lib/api';
import { type User, useAuth } from '@/providers/auth-provider';
import { toast } from '@/stores/toast-store';
import type { DocumentSummary } from '@/types/document';

const PANEL_LABELS = {
  ai: { icon: '✨', short: 'AI', label: 'AI assistant' },
  comments: { icon: '💬', short: 'Comments', label: 'Comments' },
  history: { icon: '🕘', short: 'History', label: 'Version history' },
} as const;

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

export function EditorPage() {
  const { slug = '' } = useParams();
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const { user: authUser, loading: authLoading, login } = useAuth();
  const guest = !authLoading && !authUser;
  const session = useYjs(slug, authLoading ? null : guest ? 'guest' : 'user');
  // Anonymous visitors of public documents get a throwaway identity for presence.
  const guestUser = useMemo<User>(
    () => ({
      id: `guest-${crypto.randomUUID()}`,
      name: 'Guest',
      email: null,
      avatarUrl: null,
      createdAt: '',
    }),
    [],
  );
  const user = authUser ?? (guest ? guestUser : null);
  const location = useLocation();
  const navigate = useNavigate();
  const [shareOpen, setShareOpen] = useState(false);
  const [shareRevision, setShareRevision] = useState(0);
  const accessRevision = (session?.accessRevision ?? 0) + shareRevision;
  const [panel, setPanel] = useState<EditorPanel>('none');
  const togglePanel = (p: EditorPanel) => setPanel((cur) => (cur === p ? 'none' : p));

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading' });
    api<DocumentSummary>(`/api/documents/${slug}`)
      .then((d) => {
        if (cancelled) return;
        setDoc(d);
        setLoad({ status: 'ready' });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setLoad({
            status: 'error',
            message: err instanceof Error ? err.message : 'Could not load',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [slug, accessRevision]);

  useEffect(() => {
    if (doc) document.title = `${doc.title} · SyncSpace`;
    return () => {
      document.title = 'SyncSpace';
    };
  }, [doc]);

  const saveTitle = async (title: string) => {
    try {
      const updated = await api<DocumentSummary>(`/api/documents/${slug}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      });
      setDoc((d) => (d ? { ...d, title: updated.title } : d));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not rename document');
      throw err;
    }
  };

  const error = load.status === 'error' ? load.message : session?.fatalError;
  // A private document asks visitors to sign in rather than saying it doesn't exist.
  if (error && guest) return <Navigate to="/login" replace state={{ from: location }} />;
  if (error) {
    const forbidden = /access|permission/i.test(error);
    return (
      <ErrorPage
        code={forbidden ? '403' : '404'}
        title={forbidden ? 'No access' : 'Document not found'}
        description={
          forbidden
            ? `${error}. Ask the owner to share it with you.`
            : 'It may have been deleted, or the link is wrong.'
        }
      />
    );
  }

  const readOnly = doc?.role === 'VIEWER';

  return (
    <div className="flex h-screen flex-col bg-surface">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 px-2 sm:px-4">
        <Link
          to="/"
          aria-label="All documents"
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          ←
        </Link>
        {doc ? (
          <DocumentTitle key={doc.title} title={doc.title} readOnly={readOnly} onSave={saveTitle} />
        ) : (
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
        )}
        {readOnly && (
          <span className="hidden shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 sm:inline">
            View only
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {session && user && (
            <div className="hidden md:block">
              <ActiveUsers provider={session.provider} selfId={user.id} />
            </div>
          )}
          <ThemeToggle />
          {guest ? (
            <button
              type="button"
              onClick={login}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-surface hover:bg-slate-800"
            >
              Sign in
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Share
              </button>
              {doc && <FileMenu slug={slug} title={doc.title} canEdit={!readOnly} />}
              {(['ai', 'comments', 'history'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePanel(p)}
                  aria-pressed={panel === p}
                  aria-label={PANEL_LABELS[p].label}
                  title={PANEL_LABELS[p].label}
                  className="rounded-md px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 aria-pressed:bg-slate-100 aria-pressed:text-slate-900"
                >
                  <span aria-hidden="true">{PANEL_LABELS[p].icon}</span>
                  <span className="ml-1 hidden lg:inline">{PANEL_LABELS[p].short}</span>
                </button>
              ))}
              <UserMenu />
            </>
          )}
        </div>
      </header>

      {doc && session && user ? (
        <CollaborativeEditor
          slug={slug}
          session={session}
          role={doc.role}
          user={user}
          panel={guest ? 'none' : panel}
          onPanelChange={setPanel}
          guest={guest}
        />
      ) : (
        <div aria-busy="true" className="mx-auto w-full max-w-3xl space-y-3 px-4 py-8 sm:px-0">
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
        </div>
      )}
      {authUser && (
        <ShareModal
          open={shareOpen}
          slug={slug}
          userId={authUser.id}
          onClose={() => setShareOpen(false)}
          onChanged={() => setShareRevision((n) => n + 1)}
          onLeft={() => {
            toast.success('You left the document');
            navigate('/');
          }}
        />
      )}
    </div>
  );
}
