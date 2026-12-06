import type { Editor } from '@tiptap/react';

/** Prompts for a URL and sets, updates or removes the link on the selection. */
export function editLink(editor: Editor) {
  const previous = (editor.getAttributes('link').href as string | undefined) ?? '';
  const url = window.prompt('Link URL', previous);
  if (url === null) return;
  const chain = editor.chain().focus().extendMarkRange('link');
  if (url.trim() === '') chain.unsetLink().run();
  else chain.setLink({ href: url.trim() }).run();
}
