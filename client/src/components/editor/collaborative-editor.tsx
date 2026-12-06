import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { ConnectionStatus } from '@/components/editor/connection-status';
import { EditorFooter } from '@/components/editor/editor-footer';
import { EditorToolbar } from '@/components/editor/editor-toolbar';
import { editorExtensions } from '@/components/editor/extensions';
import { LinkBubbleMenu } from '@/components/editor/link-bubble-menu';
import { createSlashCommand, type SlashMenuState } from '@/components/editor/slash-command';
import { SlashMenu } from '@/components/editor/slash-menu';
import type { YjsSession } from '@/hooks/use-yjs';

type CollaborativeEditorProps = { session: YjsSession; readOnly: boolean };

export function CollaborativeEditor({ session, readOnly }: CollaborativeEditorProps) {
  const [slashMenu, setSlashMenu] = useState<SlashMenuState>(null);
  const [slashCommand] = useState(() => createSlashCommand(setSlashMenu));

  const editor = useEditor(
    {
      extensions: [...editorExtensions(session.doc), slashCommand],
      editable: !readOnly,
      editorProps: {
        attributes: {
          class: 'prose prose-slate max-w-none min-h-[60vh] px-4 py-8 focus:outline-none sm:px-0',
          'aria-label': 'Document content',
        },
      },
    },
    [session.doc],
  );

  useEffect(() => {
    editor?.setEditable(!readOnly);
  }, [editor, readOnly]);

  if (!editor) return null;

  return (
    <>
      {!readOnly && <EditorToolbar editor={editor} />}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl">
          {!session.synced && session.status !== 'disconnected' && editor.isEmpty ? (
            <div aria-busy="true" className="space-y-3 px-4 py-8 sm:px-0">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
            </div>
          ) : null}
          <EditorContent
            editor={editor}
            className={!session.synced && session.status !== 'disconnected' && editor.isEmpty ? 'hidden' : ''}
          />
        </div>
      </div>
      <EditorFooter editor={editor}>
        <ConnectionStatus session={session} />
      </EditorFooter>
      <LinkBubbleMenu editor={editor} />
      <SlashMenu state={slashMenu} />
    </>
  );
}
