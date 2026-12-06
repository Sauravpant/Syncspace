import { useEditorState, type Editor } from '@tiptap/react';
import type { ReactNode } from 'react';

export function EditorFooter({ editor, children }: { editor: Editor; children?: ReactNode }) {
  const { words, characters } = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      words: e.storage.characterCount.words() as number,
      characters: e.storage.characterCount.characters() as number,
    }),
  });

  return (
    <footer className="flex items-center justify-between border-t border-slate-200 bg-surface px-4 py-1.5 text-xs text-slate-500 sm:px-6">
      <span>
        {words.toLocaleString()} {words === 1 ? 'word' : 'words'} · {characters.toLocaleString()}{' '}
        {characters === 1 ? 'character' : 'characters'}
      </span>
      {children}
    </footer>
  );
}
