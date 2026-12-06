import { useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { editLink } from '@/components/editor/link-actions';

export function LinkBubbleMenu({ editor }: { editor: Editor }) {
  const href = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e.isActive('link') ? (e.getAttributes('link').href as string) : null,
  });

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="linkBubbleMenu"
      shouldShow={({ editor: e }) => e.isActive('link')}
      className="flex items-center gap-1 rounded-lg border border-slate-200 bg-surface px-2 py-1 text-sm shadow-lg"
    >
      <a
        href={href ?? '#'}
        target="_blank"
        rel="noopener noreferrer"
        className="max-w-56 truncate px-1 text-sky-700 hover:underline"
      >
        {href}
      </a>
      <button
        type="button"
        onClick={() => editLink(editor)}
        className="rounded px-2 py-0.5 text-slate-600 hover:bg-slate-100"
      >
        Edit
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
        className="rounded px-2 py-0.5 text-red-600 hover:bg-red-50"
      >
        Remove
      </button>
    </BubbleMenu>
  );
}
