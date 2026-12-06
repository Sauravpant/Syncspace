import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import * as Y from 'yjs';
import { contentExtensions } from '@/components/editor/extensions';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { toast } from '@/stores/toast-store';
import { VERSION_KIND_LABEL, type Version, type VersionWithContent } from '@/types/version';

type VersionPreviewProps = {
  slug: string;
  version: Version;
  canEdit: boolean;
  onBack: () => void;
  onRestored: () => void;
};

function decodeBase64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Read-only render of a snapshot in its own local Y.Doc (never synced). */
export function VersionPreview({
  slug,
  version,
  canEdit,
  onBack,
  onRestored,
}: VersionPreviewProps) {
  const [doc] = useState(() => new Y.Doc());
  const [loaded, setLoaded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<VersionWithContent>(`/api/documents/${slug}/versions/${version.id}`)
      .then((v) => {
        if (cancelled) return;
        Y.applyUpdate(doc, decodeBase64(v.content));
        setLoaded(true);
      })
      .catch((err: unknown) =>
        toast.error(err instanceof Error ? err.message : 'Could not load version'),
      );
    return () => {
      cancelled = true;
    };
  }, [doc, slug, version.id]);

  useEffect(() => () => doc.destroy(), [doc]);

  const editor = useEditor(
    {
      extensions: contentExtensions(doc),
      editable: false,
      editorProps: {
        attributes: {
          class: 'prose prose-slate dark:prose-invert max-w-none px-4 py-8 sm:px-0',
          'aria-label': 'Version content',
        },
      },
    },
    [doc],
  );

  const restore = async () => {
    setRestoring(true);
    try {
      await api(`/api/documents/${slug}/versions/${version.id}/restore`, {
        method: 'POST',
        body: '{}',
      });
      toast.success('Version restored. The previous state was saved as a version.');
      setConfirming(false);
      onRestored();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not restore version');
    } finally {
      setRestoring(false);
    }
  };

  const when = new Date(version.createdAt).toLocaleString();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="status"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700"
      >
        <span className="flex-1">
          Viewing {VERSION_KIND_LABEL[version.kind].toLowerCase()} from {when} by{' '}
          {version.createdBy.name}
          {version.title ? ` · “${version.title}”` : ''}
        </span>
        <button type="button" onClick={onBack} className="rounded-md px-2 py-1 hover:bg-amber-100">
          Back to current
        </button>
        {canEdit && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!loaded}
            className="rounded-md bg-amber-600 px-3 py-1 font-medium text-white hover:brightness-110 disabled:opacity-50"
          >
            Restore this version
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl">
          {loaded ? (
            <EditorContent editor={editor} />
          ) : (
            <div aria-busy="true" className="space-y-3 px-4 py-8 sm:px-0">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            </div>
          )}
        </div>
      </div>

      <Modal open={confirming} title="Restore this version?" onClose={() => setConfirming(false)}>
        <p className="text-sm text-slate-600">
          The document will be replaced with this version for everyone. The current content is saved
          as a new version first, so you can undo this from the history.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="rounded-lg px-4 py-2 text-sm hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={restore}
            disabled={restoring}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-surface hover:bg-slate-800 disabled:opacity-60"
          >
            {restoring ? 'Restoring…' : 'Restore'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
