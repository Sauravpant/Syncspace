import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { toast } from '@/stores/toast-store';
import type { Comment, CommentSelection, CommentThread } from '@/types/comment';
import type { DocumentRole } from '@/types/document';

type Filter = 'all' | 'open' | 'resolved';

type CommentsPanelProps = {
  slug: string;
  threads: CommentThread[];
  loading: boolean;
  reload: () => Promise<void>;
  userId: string;
  role: DocumentRole;
  activeId: string | null;
  onActivate: (id: string) => void;
  draft: CommentSelection | null;
  onDraftDone: () => void;
  onClose: () => void;
};

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function CommentBody({ comment }: { comment: Comment }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        {comment.author.avatarUrl ? (
          <img src={comment.author.avatarUrl} alt="" className="h-5 w-5 rounded-full" />
        ) : (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold">
            {comment.author.name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="text-xs font-medium text-slate-900">{comment.author.name}</span>
        <time dateTime={comment.createdAt} className="text-xs text-slate-400">
          {timeAgo(comment.createdAt)}
        </time>
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
        {comment.content}
      </p>
    </div>
  );
}

function ComposeForm({
  placeholder,
  submitLabel,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  onSubmit: (content: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const content = value.trim();
    if (!content) return;
    setBusy(true);
    try {
      await onSubmit(content);
      setValue('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit(e);
          if (e.key === 'Escape') onCancel?.();
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        rows={2}
        maxLength={5000}
        className="w-full resize-y rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-2.5 py-1 text-xs hover:bg-slate-100"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-surface hover:bg-slate-800 disabled:opacity-40"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export function CommentsPanel(props: CommentsPanelProps) {
  const {
    slug,
    threads,
    loading,
    reload,
    userId,
    role,
    activeId,
    onActivate,
    draft,
    onDraftDone,
    onClose,
  } = props;
  const [filter, setFilter] = useState<Filter>('open');
  const activeRef = useRef<HTMLLIElement>(null);
  const base = `/api/documents/${slug}/comments`;

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeId]);

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    try {
      await action();
      await reload();
    } catch (err) {
      toast.error(errorMessage(err, fallback));
    }
  };

  const createThread = (content: string) =>
    run(async () => {
      await api(base, { method: 'POST', body: JSON.stringify({ content, selection: draft }) });
      onDraftDone();
    }, 'Could not add comment');

  const reply = (parentId: string, content: string) =>
    run(
      () => api(base, { method: 'POST', body: JSON.stringify({ content, parentId }) }),
      'Could not reply',
    );

  const setResolved = (id: string, resolved: boolean) =>
    run(
      () => api(`${base}/${id}`, { method: 'PATCH', body: JSON.stringify({ resolved }) }),
      'Could not update comment',
    );

  const remove = (id: string, isThread: boolean) => {
    if (
      !window.confirm(isThread ? 'Delete this thread and all its replies?' : 'Delete this reply?')
    )
      return;
    void run(() => api(`${base}/${id}`, { method: 'DELETE' }), 'Could not delete comment');
  };

  const visible = threads.filter((t) =>
    filter === 'all' ? true : filter === 'open' ? !t.resolved : t.resolved,
  );
  const canDelete = (c: Comment) => c.author.id === userId || role === 'OWNER';
  const canResolve = (c: Comment) => c.author.id === userId || role !== 'VIEWER';

  return (
    <aside
      aria-label="Comments"
      className="flex w-full shrink-0 flex-col border-l border-slate-200 bg-surface sm:w-80"
    >
      <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4">
        <h2 className="text-sm font-semibold text-slate-900">Comments</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close comments"
          className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          ×
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Filter comments"
        className="flex gap-1 border-b border-slate-200 px-3 py-2"
      >
        {(['open', 'resolved', 'all'] as const).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className="rounded-md px-2.5 py-1 text-xs capitalize text-slate-600 hover:bg-slate-100 aria-selected:bg-slate-900 aria-selected:text-surface"
          >
            {f}
          </button>
        ))}
      </div>

      {draft && (
        <div className="border-b border-slate-200 bg-amber-50/60 p-3">
          <blockquote className="mb-2 line-clamp-3 border-l-2 border-amber-400 pl-2 text-xs text-slate-600">
            {draft.quote}
          </blockquote>
          <ComposeForm
            placeholder="Add a comment…"
            submitLabel="Comment"
            autoFocus
            onSubmit={createThread}
            onCancel={onDraftDone}
          />
        </div>
      )}

      <ol className="flex-1 space-y-2 overflow-y-auto p-3">
        {loading && <li className="text-sm text-slate-400">Loading…</li>}
        {!loading && visible.length === 0 && (
          <li className="px-2 py-8 text-center text-sm text-slate-500">
            {filter === 'resolved'
              ? 'No resolved comments.'
              : 'No comments yet. Select text in the document and click Comment.'}
          </li>
        )}
        {visible.map((t) => {
          const active = t.id === activeId;
          return (
            <li
              key={t.id}
              ref={active ? activeRef : undefined}
              className={`rounded-lg border p-3 transition ${
                active ? 'border-amber-400 shadow-sm' : 'border-slate-200'
              } ${t.resolved ? 'opacity-70' : ''}`}
            >
              {t.selection && (
                <button
                  type="button"
                  onClick={() => onActivate(t.id)}
                  className="mb-2 line-clamp-2 w-full border-l-2 border-amber-400 pl-2 text-left text-xs text-slate-500 hover:text-slate-900"
                  title="Show in document"
                >
                  {t.selection.quote}
                </button>
              )}
              <CommentBody comment={t} />
              <div className="mt-2 flex gap-1 text-xs">
                {canResolve(t) && (
                  <button
                    type="button"
                    onClick={() => void setResolved(t.id, !t.resolved)}
                    className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-slate-100"
                  >
                    {t.resolved ? 'Reopen' : 'Resolve'}
                  </button>
                )}
                {canDelete(t) && (
                  <button
                    type="button"
                    onClick={() => remove(t.id, true)}
                    className="rounded px-1.5 py-0.5 text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                )}
              </div>

              {t.replies.length > 0 && (
                <ol className="mt-3 space-y-3 border-l border-slate-200 pl-3">
                  {t.replies.map((r) => (
                    <li key={r.id}>
                      <CommentBody comment={r} />
                      {canDelete(r) && (
                        <button
                          type="button"
                          onClick={() => remove(r.id, false)}
                          className="mt-1 rounded px-1.5 py-0.5 text-xs text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              {!t.resolved && (
                <div className="mt-3">
                  <ComposeForm
                    placeholder="Reply…"
                    submitLabel="Reply"
                    onSubmit={(c) => reply(t.id, c)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
