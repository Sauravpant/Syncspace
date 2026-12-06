import { useEditorState, type Editor } from '@tiptap/react';
import { useState, type ReactNode } from 'react';
import { AUTOCOMPLETE_STORAGE_KEY } from '@/components/editor/inline-suggestion';

/** On/off switch for AI inline suggestions; remembered across documents. */
function AutocompleteToggle({ editor }: { editor: Editor }) {
  const storage = editor.storage.inlineSuggestion;
  const [enabled, setEnabled] = useState(() => storage?.enabled ?? false);
  if (!storage) return null;

  const toggle = () => {
    storage.enabled = !enabled;
    setEnabled(!enabled);
    try {
      localStorage.setItem(AUTOCOMPLETE_STORAGE_KEY, storage.enabled ? 'on' : 'off');
    } catch {
      // Private mode: applies to this tab only.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      title="AI suggests as you type; pause to see it, Tab to accept, Esc to dismiss"
      className="rounded px-1.5 py-0.5 hover:bg-slate-100 hover:text-slate-900"
    >
      ✨ Autocomplete {enabled ? 'on' : 'off'}
    </button>
  );
}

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
      <span className="flex items-center gap-3">
        <AutocompleteToggle editor={editor} />
        {children}
      </span>
    </footer>
  );
}
