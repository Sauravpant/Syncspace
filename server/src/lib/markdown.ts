import { getSchema } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { MarkdownManager } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProsemirrorJSON } from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import { FRAGMENT } from '@/ws/persistence';

/**
 * The editor's document schema, mirrored from client/src/components/editor/extensions.ts
 * (content nodes and marks only). Keep the two lists in step.
 */
const extensions = [
  StarterKit.configure({ undoRedo: false }),
  Image,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];

const schema = getSchema(extensions);
const markdown = new MarkdownManager({ extensions });

export function docToMarkdown(doc: Y.Doc): string {
  const json = yXmlFragmentToProsemirrorJSON(doc.getXmlFragment(FRAGMENT));
  return `${markdown.serialize(json).trim()}\n`;
}

/** Parses markdown into a Yjs update holding the content in the editor's fragment. */
export function markdownToUpdate(source: string): Uint8Array {
  const doc = new Y.Doc();
  prosemirrorJSONToYXmlFragment(schema, markdown.parse(source), doc.getXmlFragment(FRAGMENT));
  const update = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return update;
}
