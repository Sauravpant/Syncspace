import { Extension, type Extensions } from '@tiptap/react';
import { editLink } from '@/components/editor/link-actions';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Collaboration from '@tiptap/extension-collaboration';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { common, createLowlight } from 'lowlight';
import type * as Y from 'yjs';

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

/** Editor extensions bound to a Yjs document (Yjs also owns undo/redo). */
export function editorExtensions(doc: Y.Doc): Extensions {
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
