import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo, useState } from 'react';
import { ConnectionStatus } from '@/components/editor/connection-status';
import { EditorFooter } from '@/components/editor/editor-footer';
import { EditorToolbar } from '@/components/editor/editor-toolbar';
import { editorExtensions } from '@/components/editor/extensions';
import { LinkBubbleMenu } from '@/components/editor/link-bubble-menu';
import { createSlashCommand, type SlashMenuState } from '@/components/editor/slash-command';
import { SlashMenu } from '@/components/editor/slash-menu';
import { VersionPanel } from '@/components/editor/version-panel';
import { VersionPreview } from '@/components/editor/version-preview';
import { useIdle } from '@/hooks/use-idle';
import type { YjsSession } from '@/hooks/use-yjs';
import { userColor } from '@/lib/user-color';
import type { User } from '@/providers/auth-provider';
import type { PresenceUser } from '@/types/presence';
import type { Version } from '@/types/version';

type CollaborativeEditorProps = {
  slug: string;
  session: YjsSession;
  readOnly: boolean;
  user: User;
  historyOpen: boolean;
  onCloseHistory: () => void;
};

const IDLE_AFTER_MS = 5 * 60 * 1000;

export function CollaborativeEditor({
  slug,
  session,
  readOnly,
  user,
  historyOpen,
  onCloseHistory,
}: CollaborativeEditorProps) {
  const [preview, setPreview] = useState<Version | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [slashMenu, setSlashMenu] = useState<SlashMenuState>(null);
  const [slashCommand] = useState(() => createSlashCommand(setSlashMenu));
  const idle = useIdle(IDLE_AFTER_MS);

  const presence = useMemo<PresenceUser>(
    () => ({
      id: user.id,
      name: user.name,
      avatarUrl: user.avatarUrl,
      color: userColor(user.id),
      idle: false,
    }),
    [user.id, user.name, user.avatarUrl],
  );

  const editor = useEditor(
    {
      extensions: [...editorExtensions(session.doc, session.provider, presence), slashCommand],
      editable: !readOnly,
      editorProps: {
        attributes: {
          class: 'prose prose-slate max-w-none min-h-[60vh] px-4 py-8 focus:outline-none sm:px-0',
          'aria-label': 'Document content',
        },
      },
    },
    [session.doc, presence],
  );

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    editor?.commands.updateUser({ ...presence, idle });
  }, [editor, presence, idle]);

  if (!editor) return null;

  const loading = !session.synced && session.status !== 'disconnected' && editor.isEmpty;

  return (
    <div className="flex min-h-0 flex-1">
      {preview && (
        <VersionPreview
          key={preview.id}
          slug={slug}
          version={preview}
          canEdit={!readOnly}
          onBack={() => setPreview(null)}
          onRestored={() => {
            setPreview(null);
            setHistoryRefresh((n) => n + 1);
          }}
        />
      )}
      {/* Kept mounted while previewing so the live editor keeps its state. */}
      <div className={`min-w-0 flex-1 flex-col ${preview ? 'hidden' : 'flex'}`}>
        {!readOnly && <EditorToolbar editor={editor} />}
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl">
            {loading && (
              <div aria-busy="true" className="space-y-3 px-4 py-8 sm:px-0">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
              </div>
            )}
            <EditorContent editor={editor} className={loading ? 'hidden' : ''} />
          </div>
        </div>
        <EditorFooter editor={editor}>
          <ConnectionStatus session={session} />
        </EditorFooter>
      </div>
      {historyOpen && (
        <VersionPanel
          slug={slug}
          canEdit={!readOnly}
          selectedId={preview?.id ?? null}
          onSelect={setPreview}
          onClose={() => {
            setPreview(null);
            onCloseHistory();
          }}
          refreshKey={historyRefresh}
        />
      )}
      <LinkBubbleMenu editor={editor} />
      <SlashMenu state={slashMenu} />
    </div>
  );
}