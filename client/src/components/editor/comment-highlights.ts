import { Extension } from '@tiptap/react';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import { rangeFromAnchor } from '@/lib/comment-anchors';
import type { CommentThread } from '@/types/comment';

type CommentHighlightsStorage = { threads: CommentThread[]; activeId: string | null };

declare module '@tiptap/core' {
  interface Storage {
    commentHighlights: CommentHighlightsStorage;
  }
}

export const commentHighlightsKey = new PluginKey<DecorationSet>('commentHighlights');

/** Dispatch after changing `editor.storage.commentHighlights` to redraw highlights. */
export const REFRESH_META = 'commentHighlightsRefresh';

type Options = { onActivate: (commentId: string) => void };

/**
 * Yellow highlights over commented text. Ranges are resolved from Yjs relative
 * positions whenever comments or remote content change; local edits just map
 * the existing decorations forward.
 */
export const CommentHighlights = Extension.create<Options, CommentHighlightsStorage>({
  name: 'commentHighlights',

  addOptions() {
    return { onActivate: () => {} };
  },

  addStorage() {
    return { threads: [], activeId: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    const options = this.options;

    const build = (state: EditorState) => {
      const decorations: Decoration[] = [];
      for (const thread of storage.threads) {
        if (!thread.selection) continue;
        const range = rangeFromAnchor(state, thread.selection);
        if (!range) continue;
        const classes = ['comment-highlight'];
        if (thread.resolved) classes.push('is-resolved');
        if (thread.id === storage.activeId) classes.push('is-active');
        decorations.push(
          Decoration.inline(range.from, range.to, {
            class: classes.join(' '),
            'data-comment-id': thread.id,
          }),
        );
      }
      return DecorationSet.create(state.doc, decorations);
    };

    return [
      new Plugin<DecorationSet>({
        key: commentHighlightsKey,
        state: {
          init: (_, state) => build(state),
          apply: (tr, set, _old, state) => {
            if (tr.getMeta(REFRESH_META) || tr.getMeta(ySyncPluginKey)) return build(state);
            return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
          },
        },
        props: {
          decorations: (state) => commentHighlightsKey.getState(state),
          handleClick: (_view, _pos, event) => {
            const el = (event.target as HTMLElement | null)?.closest<HTMLElement>(
              '[data-comment-id]',
            );
            const id = el?.dataset.commentId;
            if (id) options.onActivate(id);
            return false;
          },
        },
      }),
    ];
  },
});
