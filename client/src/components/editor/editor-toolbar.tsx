import { useEditorState, type Editor } from '@tiptap/react';
import type { ReactNode } from 'react';
import { editLink } from '@/components/editor/link-actions';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl+';

type ToolButtonProps = {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function ToolButton({ label, shortcut, active, disabled, onClick, children }: ToolButtonProps) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep editor selection
      onClick={onClick}
      className="flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 aria-pressed:bg-slate-200 aria-pressed:text-slate-900"
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-slate-200" />;
}

export function EditorToolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      quote: e.isActive('blockquote'),
      codeBlock: e.isActive('codeBlock'),
      link: e.isActive('link'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-surface px-2 py-1.5 sm:px-4"
    >
      <ToolButton
        label="Undo"
        shortcut={`${MOD}Z`}
        disabled={!s.canUndo}
        onClick={() => c().undo().run()}
      >
        ↺
      </ToolButton>
      <ToolButton
        label="Redo"
        shortcut={`${MOD}Shift+Z`}
        disabled={!s.canRedo}
        onClick={() => c().redo().run()}
      >
        ↻
      </ToolButton>
      <Divider />
      <ToolButton
        label="Heading 1"
        active={s.h1}
        onClick={() => c().toggleHeading({ level: 1 }).run()}
      >
        H1
      </ToolButton>
      <ToolButton
        label="Heading 2"
        active={s.h2}
        onClick={() => c().toggleHeading({ level: 2 }).run()}
      >
        H2
      </ToolButton>
      <ToolButton
        label="Heading 3"
        active={s.h3}
        onClick={() => c().toggleHeading({ level: 3 }).run()}
      >
        H3
      </ToolButton>
      <Divider />
      <ToolButton
        label="Bold"
        shortcut={`${MOD}B`}
        active={s.bold}
        onClick={() => c().toggleBold().run()}
      >
        <b>B</b>
      </ToolButton>
      <ToolButton
        label="Italic"
        shortcut={`${MOD}I`}
        active={s.italic}
        onClick={() => c().toggleItalic().run()}
      >
        <i>I</i>
      </ToolButton>
      <ToolButton
        label="Underline"
        shortcut={`${MOD}U`}
        active={s.underline}
        onClick={() => c().toggleUnderline().run()}
      >
        <u>U</u>
      </ToolButton>
      <ToolButton
        label="Strikethrough"
        shortcut={`${MOD}Shift+S`}
        active={s.strike}
        onClick={() => c().toggleStrike().run()}
      >
        <s>S</s>
      </ToolButton>
      <ToolButton
        label="Inline code"
        shortcut={`${MOD}E`}
        active={s.code}
        onClick={() => c().toggleCode().run()}
      >
        <span className="font-mono text-xs">{'</>'}</span>
      </ToolButton>
      <ToolButton
        label="Link"
        shortcut={`${MOD}K`}
        active={s.link}
        onClick={() => editLink(editor)}
      >
        🔗
      </ToolButton>
      <Divider />
      <ToolButton
        label="Bullet list"
        shortcut={`${MOD}Shift+8`}
        active={s.bullet}
        onClick={() => c().toggleBulletList().run()}
      >
        •≡
      </ToolButton>
      <ToolButton
        label="Numbered list"
        shortcut={`${MOD}Shift+7`}
        active={s.ordered}
        onClick={() => c().toggleOrderedList().run()}
      >
        1≡
      </ToolButton>
      <ToolButton
        label="To-do list"
        shortcut={`${MOD}Shift+9`}
        active={s.task}
        onClick={() => c().toggleTaskList().run()}
      >
        ☑
      </ToolButton>
      <Divider />
      <ToolButton label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}>
        ❝
      </ToolButton>
      <ToolButton
        label="Code block"
        active={s.codeBlock}
        onClick={() => c().toggleCodeBlock().run()}
      >
        <span className="font-mono text-xs">{'{ }'}</span>
      </ToolButton>
      <ToolButton label="Divider" onClick={() => c().setHorizontalRule().run()}>
        ―
      </ToolButton>
      <ToolButton
        label="Image"
        onClick={() => {
          const src = window.prompt('Image URL');
          if (src) c().setImage({ src }).run();
        }}
      >
        🖼
      </ToolButton>
      <ToolButton
        label="Table"
        onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        ⊞
      </ToolButton>
      <Divider />
      <ToolButton label="Align left" active={s.left} onClick={() => c().setTextAlign('left').run()}>
        ⇤
      </ToolButton>
      <ToolButton
        label="Align center"
        active={s.center}
        onClick={() => c().setTextAlign('center').run()}
      >
        ↔
      </ToolButton>
      <ToolButton
        label="Align right"
        active={s.right}
        onClick={() => c().setTextAlign('right').run()}
      >
        ⇥
      </ToolButton>
    </div>
  );
}
