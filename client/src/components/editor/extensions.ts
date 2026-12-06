import { Extension, type Extensions } from '@tiptap/react';
import { type FetchSuggestion, InlineSuggestion } from '@/components/editor/inline-suggestion';
import { editLink } from '@/components/editor/link-actions';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import type { WebsocketProvider } from 'y-websocket';
import type * as Y from 'yjs';
import type { PresenceUser } from '@/types/presence';

const lowlight = createLowlight(common);

const LinkShortcut = Extension.create({
  name: 'linkShortcut',
  addKeyboardShortcuts() {
    return {
      'Mod-k': () => {
        editLink(this.editor);
        return true;
      },
    };
  },
});

/** Remote caret: colored line + name label; hidden while that user is idle. */
function renderCaret(user: Record<string, unknown>): HTMLElement {
  const u = user as Partial<PresenceUser>;
  const caret = document.createElement('span');
  caret.className = `collab-caret${u.idle ? ' is-idle' : ''}`;
  caret.style.borderColor = u.color ?? '#64748b';
  const label = document.createElement('span');
  label.className = 'collab-caret-label';
  label.style.backgroundColor = u.color ?? '#64748b';
  label.textContent = u.name ?? 'Anonymous';
  caret.append(label);
  return caret;
}

function renderSelection(user: Record<string, unknown>) {
  const u = user as Partial<PresenceUser>;
  return u.idle
    ? {}
    : {
        nodeName: 'span',
        class: 'collab-selection',
        style: `background-color: ${u.color ?? '#64748b'}33`,
      };
}

/**
 * Editor extensions bound to a live, shared Yjs document (Yjs also owns undo/redo).
 * `suggest` enables AI inline suggestions (editors only).
 */
export function editorExtensions(
  doc: Y.Doc,
  provider: WebsocketProvider,
  user: PresenceUser,
  suggest?: FetchSuggestion,
): Extensions {
  return [
    ...contentExtensions(doc),
    ...(suggest ? [InlineSuggestion.configure({ fetch: suggest })] : []),
    CollaborationCaret.configure({
      provider,
      user,
      render: renderCaret,
      selectionRender: renderSelection,
    }),
  ];
}

/** Schema + rendering for a Yjs document, without presence (used for read-only previews too). */
export function contentExtensions(doc: Y.Doc): Extensions {
  return [
    StarterKit.configure({
      codeBlock: false, // replaced by CodeBlockLowlight
      undoRedo: false, // Collaboration provides a Yjs-aware undo manager
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
    }),
    CodeBlockLowlight.configure({ lowlight }),
    Image,
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Placeholder.configure({ placeholder: "Start typing, or press '/' for commands…" }),
    CharacterCount,
    LinkShortcut,
    Collaboration.configure({ document: doc }),
  ];
}
