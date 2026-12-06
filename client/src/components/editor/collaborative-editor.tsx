import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiPanel } from '@/components/ai/ai-panel';
import { CommentsPanel } from '@/components/comments/comments-panel';
import { CommentHighlights, REFRESH_META } from '@/components/editor/comment-highlights';
import { ConnectionStatus } from '@/components/editor/connection-status';
import { EditorFooter } from '@/components/editor/editor-footer';
import { EditorToolbar } from '@/components/editor/editor-toolbar';
import { editorExtensions } from '@/components/editor/extensions';
import { LinkBubbleMenu } from '@/components/editor/link-bubble-menu';
import { createSlashCommand, type SlashMenuState } from '@/components/editor/slash-command';
import { SlashMenu } from '@/components/editor/slash-menu';
import { VersionPanel } from '@/components/editor/version-panel';
import { VersionPreview } from '@/components/editor/version-preview';
import type { FetchSuggestion } from '@/components/editor/inline-suggestion';
import { useComments } from '@/hooks/use-comments';
import { api } from '@/lib/api';
import { useIdle } from '@/hooks/use-idle';
import type { YjsSession } from '@/hooks/use-yjs';
import { anchorFromSelection, rangeFromAnchor } from '@/lib/comment-anchors';
import { userColor } from '@/lib/user-color';
import type { User } from '@/providers/auth-provider';
import type { CommentSelection } from '@/types/comment';
import type { DocumentRole } from '@/types/document';
import type { PresenceUser } from '@/types/presence';
import type { Version } from '@/types/version';

export type EditorPanel = 'none' | 'history' | 'comments' | 'ai';

type CollaborativeEditorProps = {
  slug: string;
  session: YjsSession;
  role: DocumentRole;
  user: User;
  panel: EditorPanel;
  onPanelChange: (panel: EditorPanel) => void;
  /** Anonymous visitor of a public document: read-only, no comments or AI. */
  guest?: boolean;
};

const IDLE_AFTER_MS = 5 * 60 * 1000;

export function CollaborativeEditor({
  slug,
  session,
  role,
  user,
  panel,
  onPanelChange,
  guest = false,
}: CollaborativeEditorProps) {
  const readOnly = role === 'VIEWER';
  const [preview, setPreview] = useState<Version | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [slashMenu, setSlashMenu] = useState<SlashMenuState>(null);
  const [slashCommand] = useState(() => createSlashCommand(setSlashMenu));
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CommentSelection | null>(null);
  const idle = useIdle(IDLE_AFTER_MS);
  const comments = useComments(slug, session.doc, !guest);

  // Clicking a highlight in the text opens its thread.
  const [commentHighlights] = useState(() =>
    CommentHighlights.configure({
      onActivate: (id) => {
        setActiveCommentId(id);
        onPanelChange('comments');
      },
    }),
  );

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

  // Stable per document so the editor isn't rebuilt; null for viewers and guests.
  const suggest = useMemo<FetchSuggestion | undefined>(
    () =>
      readOnly || guest
        ? undefined
        : async (context, signal) =>
            (
              await api<{ suggestion: string }>('/api/ai/suggest', {
                method: 'POST',
                body: JSON.stringify({ slug, ...context }),
                signal,
              })
            ).suggestion,
    [slug, readOnly, guest],
  );

  const editor = useEditor(
    {
      extensions: [
        ...editorExtensions(session.doc, session.provider, presence, suggest),
        slashCommand,
        commentHighlights,
      ],
      editable: !readOnly,
      editorProps: {
        attributes: {
          class:
            'prose prose-slate dark:prose-invert max-w-none min-h-[60vh] px-4 py-8 focus:outline-none sm:px-0',
          'aria-label': 'Document content',
        },
      },
    },
    [session.doc, presence, suggest],
  );

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  useEffect(() => {
    editor?.commands.updateUser({ ...presence, idle });
  }, [editor, presence, idle]);

  // Push comment threads into the highlight plugin.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.storage.commentHighlights.threads = comments.threads;
    editor.storage.commentHighlights.activeId = activeCommentId;
    editor.view.dispatch(editor.state.tr.setMeta(REFRESH_META, true));
  }, [editor, comments.threads, activeCommentId]);

  const startComment = useCallback(() => {
    if (!editor) return;
    const anchor = anchorFromSelection(editor.state);
    if (!anchor) return;
    setDraft(anchor);
    setActiveCommentId(null);
    onPanelChange('comments');
  }, [editor, onPanelChange]);

  const showComment = useCallback(
    (id: string) => {
      setActiveCommentId(id);
      const thread = comments.threads.find((t) => t.id === id);
      if (!editor || !thread?.selection) return;
      const range = rangeFromAnchor(editor.state, thread.selection);
      if (range) editor.chain().setTextSelection(range).scrollIntoView().run();
    },
    [editor, comments.threads],
  );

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

      {panel === 'history' && (
        <VersionPanel
          slug={slug}
          canEdit={!readOnly}
          selectedId={preview?.id ?? null}
          onSelect={setPreview}
          onClose={() => {
            setPreview(null);
            onPanelChange('none');
          }}
          refreshKey={historyRefresh}
        />
      )}
      {panel === 'comments' && (
        <CommentsPanel
          slug={slug}
          threads={comments.threads}
          loading={comments.loading}
          reload={comments.reload}
          userId={user.id}
          role={role}
          activeId={activeCommentId}
          onActivate={showComment}
          draft={draft}
          onDraftDone={() => setDraft(null)}
          onClose={() => {
            setDraft(null);
            setActiveCommentId(null);
            onPanelChange('none');
          }}
        />
      )}

      {panel === 'ai' && (
        <AiPanel
          editor={editor}
          slug={slug}
          canEdit={!readOnly}
          onClose={() => onPanelChange('none')}
        />
      )}

      <BubbleMenu
        editor={editor}
        pluginKey="commentBubbleMenu"
        shouldShow={({ editor: e, state }) =>
          !guest && !state.selection.empty && !e.isActive('link') && !e.isActive('codeBlock')
        }
        className="rounded-lg border border-slate-200 bg-surface p-1 shadow-lg"
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={startComment}
          className="rounded-md px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          💬 Comment
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPanelChange('ai')}
          className="rounded-md px-2.5 py-1 text-sm font-medium text-violet-700 hover:bg-violet-50"
        >
          ✨ AI
        </button>
      </BubbleMenu>
      <LinkBubbleMenu editor={editor} />
      <SlashMenu state={slashMenu} />
    </div>
  );
}
