import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { toast } from '@/stores/toast-store';
import type { Collaborator, DocumentDetail } from '@/types/document';

type ShareModalProps = {
  open: boolean;
  slug: string;
  userId: string;
  onClose: () => void;
  /** Called after any change so the page can refresh its copy of the document. */
  onChanged: () => void;
  /** Called after the current user leaves the document. */
  onLeft: () => void;
};

const ROLE_LABEL = { OWNER: 'Owner', EDITOR: 'Editor', VIEWER: 'Viewer' } as const;

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  return url ? (
    <img src={url} alt="" className="h-7 w-7 shrink-0 rounded-full" />
  ) : (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export function ShareModal({ open, slug, userId, onClose, onChanged, onLeft }: ShareModalProps) {
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<Collaborator['role']>('EDITOR');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDoc(await api<DocumentDetail>(`/api/documents/${slug}`));
    } catch (err) {
      toast.error(errorMessage(err, 'Could not load sharing settings'));
    }
  }, [slug]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    try {
      await action();
      await load();
      onChanged();
      return true;
    } catch (err) {
      toast.error(errorMessage(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    const added = await run(
      () =>
        api(`/api/documents/${slug}/collaborators`, {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim(), role }),
        }),
      'Could not add that person',
    );
    if (added) setIdentifier('');
  };

  const changeRole = (id: string, newRole: Collaborator['role']) =>
    run(
      () =>
        api(`/api/documents/${slug}/collaborators/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ role: newRole }),
        }),
      'Could not change the role',
    );

  const remove = async (id: string) => {
    if (id === userId) {
      if (
        !window.confirm('Leave this document? You will lose access until the owner adds you again.')
      )
        return;
      try {
        await api(`/api/documents/${slug}/collaborators/${id}`, { method: 'DELETE' });
        onLeft();
      } catch (err) {
        toast.error(errorMessage(err, 'Could not leave the document'));
      }
      return;
    }
    await run(
      () => api(`/api/documents/${slug}/collaborators/${id}`, { method: 'DELETE' }),
      'Could not remove that person',
    );
  };

  const setPublic = (isPublic: boolean) =>
    run(
      () => api(`/api/documents/${slug}`, { method: 'PATCH', body: JSON.stringify({ isPublic }) }),
      'Could not change link access',
    );

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/d/${slug}`);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  };

  const isOwner = doc?.role === 'OWNER';

  return (
    <Modal open={open} title={doc ? `Share "${doc.title}"` : 'Share'} onClose={onClose}>
      {!doc ? (
        <div aria-busy="true" className="space-y-2">
          <div className="h-8 animate-pulse rounded bg-slate-100" />
          <div className="h-8 animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => void copyLink()}
            className="flex w-full items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50"
          >
            <span aria-hidden>🔗</span>
            <span className="min-w-0 flex-1 truncate text-slate-500">
              {window.location.origin}/d/{slug}
            </span>
            <span className="font-medium text-slate-900">Copy link</span>
          </button>

          {isOwner && (
            <form onSubmit={(e) => void add(e)} className="space-y-1.5">
              <label htmlFor="share-identifier" className="text-sm font-medium text-slate-700">
                Add people
              </label>
              <div className="flex gap-1.5">
                <input
                  id="share-identifier"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email or GitHub username"
                  autoComplete="off"
                  className="min-w-0 flex-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm focus:border-slate-400 focus:outline-none"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Collaborator['role'])}
                  aria-label="Role for the new person"
                  className="rounded-md border border-slate-200 px-1.5 text-sm"
                >
                  <option value="EDITOR">Editor</option>
                  <option value="VIEWER">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={busy || !identifier.trim()}
                  className="rounded-md bg-slate-900 px-3 text-sm font-medium text-surface hover:bg-slate-800 disabled:opacity-40"
                >
                  Add
                </button>
              </div>
              <p className="text-xs text-slate-400">
                They need to have signed in to SyncSpace once.
              </p>
            </form>
          )}

          <section>
            <h3 className="text-sm font-medium text-slate-700">People with access</h3>
            <ul className="mt-2 max-h-60 space-y-2 overflow-y-auto">
              <li className="flex items-center gap-2">
                <Avatar name={doc.owner.name} url={doc.owner.avatarUrl} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-900">
                  {doc.owner.name}
                  {doc.owner.id === userId && <span className="text-slate-400"> (you)</span>}
                </span>
                <span className="text-sm text-slate-500">Owner</span>
              </li>
              {doc.collaborators.map(({ user, role: r }) => (
                <li key={user.id} className="flex items-center gap-2">
                  <Avatar name={user.name} url={user.avatarUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-slate-900">
                      {user.name}
                      {user.id === userId && <span className="text-slate-400"> (you)</span>}
                    </span>
                    {(user.username || user.email) && (
                      <span className="block truncate text-xs text-slate-400">
                        {user.username ? `@${user.username}` : user.email}
                      </span>
                    )}
                  </span>
                  {isOwner ? (
                    <select
                      value={r}
                      disabled={busy}
                      onChange={(e) =>
                        void changeRole(user.id, e.target.value as Collaborator['role'])
                      }
                      aria-label={`Role for ${user.name}`}
                      className="rounded-md border border-slate-200 px-1.5 py-0.5 text-sm"
                    >
                      <option value="EDITOR">Editor</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                  ) : (
                    <span className="text-sm text-slate-500">{ROLE_LABEL[r]}</span>
                  )}
                  {(isOwner || user.id === userId) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(user.id)}
                      aria-label={user.id === userId ? 'Leave document' : `Remove ${user.name}`}
                      title={user.id === userId ? 'Leave' : 'Remove'}
                      className="rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-medium text-slate-700">General access</h3>
            {isOwner ? (
              <fieldset className="mt-2 space-y-1.5 text-sm">
                <legend className="sr-only">Who can open the link</legend>
                {[
                  { value: false, label: 'Restricted', hint: 'Only people added above' },
                  {
                    value: true,
                    label: 'Anyone with the link',
                    hint: 'Can view, no sign-in needed',
                  },
                ].map((o) => (
                  <label key={o.label} className="flex cursor-pointer items-start gap-2">
                    <input
                      type="radio"
                      name="general-access"
                      checked={doc.isPublic === o.value}
                      disabled={busy}
                      onChange={() => void setPublic(o.value)}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-slate-900">{o.label}</span>
                      <span className="block text-xs text-slate-500">{o.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="mt-1 text-sm text-slate-500">
                {doc.isPublic
                  ? 'Anyone with the link can view.'
                  : 'Only people added above can open it.'}
              </p>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}
