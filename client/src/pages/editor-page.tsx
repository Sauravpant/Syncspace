import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { UserMenu } from '@/components/auth/user-menu';
import { DocumentTitle } from '@/components/editor/document-title';
import { EditorFooter } from '@/components/editor/editor-footer';
import { EditorToolbar } from '@/components/editor/editor-toolbar';
import { baseExtensions } from '@/components/editor/extensions';
import { LinkBubbleMenu } from '@/components/editor/link-bubble-menu';
import { createSlashCommand, type SlashMenuState } from '@/components/editor/slash-command';
import { SlashMenu } from '@/components/editor/slash-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { api } from '@/lib/api';
import { toast } from '@/stores/toast-store';
import type { DocumentSummary } from '@/types/document';

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

export function EditorPage() {
  const { slug = '' } = useParams();
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [slashMenu, setSlashMenu] = useState<SlashMenuState>(null);
  const [slashCommand] = useState(() => createSlashCommand(setSlashMenu));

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
          setLoad({ status: 'error', message: err instanceof Error ? err.message : 'Could not load' });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const readOnly = doc?.role === 'VIEWER';

  const editor = useEditor({
    extensions: [...baseExtensions(), slashCommand],
    editorProps: {
      attributes: {
        class:
          'prose prose-slate max-w-none min-h-[60vh] px-4 py-8 focus:outline-none sm:px-0',
        'aria-label': 'Document content',
      },
    },
  });

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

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

  useEffect(() => {
    if (doc) document.title = `${doc.title} · SyncSpace`;
    return () => {
      document.title = 'SyncSpace';
    };
  }, [doc]);

  if (load.status === 'error') {
    return (
      <main className="mx-auto max-w-xl px-6 py-20">
        <EmptyState
          title="Document unavailable"
          description={load.message}
          action={
            <Link to="/" className="text-sm font-medium text-slate-900 underline">
              Back to documents
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-white">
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
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">View only</span>
        )}
        <div className="ml-auto">
          <UserMenu />
        </div>
      </header>

      {editor && !readOnly && <EditorToolbar editor={editor} />}

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl">
          {load.status === 'loading' ? (
            <div className="space-y-3 px-4 py-8 sm:px-0">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          ) : (
            <EditorContent editor={editor} />
          )}
        </div>
      </div>

      {editor && <EditorFooter editor={editor} />}
      {editor && <LinkBubbleMenu editor={editor} />}
      <SlashMenu state={slashMenu} />
    </div>
  );
}
