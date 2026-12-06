import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { ySyncPluginKey } from '@tiptap/y-tiptap';

/**
 * Copilot-style ghost text: after the user pauses typing, ask the AI for a
 * completion at the cursor and show it greyed out. Tab accepts, Escape (or
 * any edit or cursor move) dismisses. Works in prose and in code blocks.
 */

export type SuggestContext = {
  before: string;
  after: string;
  /** Code block language ('' when unset); undefined for prose. */
  language?: string;
};
export type FetchSuggestion = (context: SuggestContext, signal: AbortSignal) => Promise<string>;

type Suggestion = { text: string; pos: number };
type PluginState = { suggestion: Suggestion | null; localEdit: boolean };

type InlineSuggestionOptions = { fetch: FetchSuggestion | null; delayMs: number };
type InlineSuggestionStorage = { enabled: boolean };

declare module '@tiptap/core' {
  interface Storage {
    /** Present only when the extension is installed (editors, not viewers). */
    inlineSuggestion?: InlineSuggestionStorage;
  }
}

export const inlineSuggestionKey = new PluginKey<PluginState>('inlineSuggestion');

const CONTEXT_BEFORE = 3000;
const CONTEXT_AFTER = 800;
export const AUTOCOMPLETE_STORAGE_KEY = 'syncspace-autocomplete';

export function autocompleteEnabledByDefault(): boolean {
  try {
    return localStorage.getItem(AUTOCOMPLETE_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function setSuggestion(view: EditorView, suggestion: Suggestion | null) {
  view.dispatch(view.state.tr.setMeta(inlineSuggestionKey, suggestion));
}

/** Context around an empty cursor that sits at the end of a line, or null if we shouldn't suggest. */
function contextAt(state: EditorState): SuggestContext | null {
  const { selection } = state;
  if (!selection.empty) return null;
  const $pos = selection.$from;
  const block = $pos.parent;
  if (!block.isTextblock) return null;

  const blockText = block.textBetween(0, block.content.size, '\n', '\n');
  const offset = $pos.parentOffset;
  const isCode = block.type.spec.code === true;
  // Only suggest at the end of a line (like an editor's inline completion), not mid-word.
  const next = blockText.charAt(offset);
  if (isCode ? next !== '' && next !== '\n' : next.trim() !== '') return null;

  if (isCode) {
    const before = blockText.slice(0, offset);
    if (!before.trim()) return null;
    return {
      before: before.slice(-CONTEXT_BEFORE),
      after: blockText.slice(offset, offset + CONTEXT_AFTER),
      language: String(block.attrs.language ?? ''),
    };
  }

  const pos = selection.from;
  const before = state.doc.textBetween(Math.max(0, pos - CONTEXT_BEFORE), pos, '\n\n', '\n');
  // Need some text in the current paragraph to continue from.
  if (blockText.slice(0, offset).trim().length < 3) return null;
  const after = state.doc.textBetween(
    pos,
    Math.min(state.doc.content.size, pos + CONTEXT_AFTER),
    '\n\n',
    '\n',
  );
  return { before, after };
}

function ghostElement(text: string): HTMLElement {
  const span = document.createElement('span');
  span.className = 'ghost-suggestion';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = text;
  const hint = document.createElement('kbd');
  hint.className = 'ghost-suggestion-hint';
  hint.textContent = 'Tab';
  span.append(hint);
  return span;
}

export const InlineSuggestion = Extension.create<InlineSuggestionOptions, InlineSuggestionStorage>({
  name: 'inlineSuggestion',
  // Run before list/indent Tab handlers so Tab accepts a visible suggestion.
  priority: 1000,

  addOptions() {
    return { fetch: null, delayMs: 3000 };
  },

  addStorage() {
    return { enabled: autocompleteEnabledByDefault() };
  },

  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        const suggestion = inlineSuggestionKey.getState(editor.state)?.suggestion;
        if (!suggestion) return false;
        const { view } = editor;
        view.dispatch(
          view.state.tr
            .insertText(suggestion.text, suggestion.pos)
            .setMeta(inlineSuggestionKey, null),
        );
        return true;
      },
      Escape: ({ editor }) => {
        if (!inlineSuggestionKey.getState(editor.state)?.suggestion) return false;
        setSuggestion(editor.view, null);
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const { fetch, delayMs } = this.options;
    const storage = this.storage;
    const editor = this.editor;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inflight: AbortController | undefined;

    const cancel = () => {
      clearTimeout(timer);
      inflight?.abort();
      inflight = undefined;
    };

    const request = async (view: EditorView) => {
      if (!fetch || !storage.enabled || !editor.isEditable || !view.hasFocus()) return;
      const state = view.state;
      const context = contextAt(state);
      if (!context) return;

      const abort = new AbortController();
      inflight = abort;
      let text = '';
      try {
        text = await fetch(context, abort.signal);
      } catch {
        return; // aborted, offline or rate limited: just no suggestion this time
      }
      // Drop stale answers: the user typed or moved since we asked.
      const moved = view.state.doc !== state.doc || !view.state.selection.eq(state.selection);
      if (abort.signal.aborted || view.isDestroyed || moved || !text.trim()) return;
      setSuggestion(view, { text, pos: state.selection.from });
    };

    return [
      new Plugin<PluginState>({
        key: inlineSuggestionKey,
        state: {
          init: () => ({ suggestion: null, localEdit: false }),
          apply(tr, value) {
            const meta = tr.getMeta(inlineSuggestionKey) as Suggestion | null | undefined;
            // Remote Yjs changes arrive with ySync meta; only the user's own typing schedules a request.
            const localEdit = tr.docChanged && !tr.getMeta(ySyncPluginKey);
            if (meta !== undefined) return { suggestion: meta, localEdit: false };
            if (tr.docChanged || tr.selectionSet) return { suggestion: null, localEdit };
            return { suggestion: value.suggestion, localEdit: false };
          },
        },
        props: {
          decorations(state) {
            const suggestion = inlineSuggestionKey.getState(state)?.suggestion;
            if (!suggestion) return null;
            return DecorationSet.create(state.doc, [
              Decoration.widget(suggestion.pos, () => ghostElement(suggestion.text), {
                side: 1,
                key: `ghost-${suggestion.pos}-${suggestion.text}`,
              }),
            ]);
          },
          handleDOMEvents: {
            blur(view) {
              cancel();
              if (inlineSuggestionKey.getState(view.state)?.suggestion) setSuggestion(view, null);
              return false;
            },
          },
        },
        view: () => ({
          update(view, prevState) {
            if (view.state.doc === prevState.doc && view.state.selection.eq(prevState.selection))
              return;
            cancel();
            if (inlineSuggestionKey.getState(view.state)?.localEdit) {
              timer = setTimeout(() => void request(view), delayMs);
            }
          },
          destroy: cancel,
        }),
      }),
    ];
  },
});
