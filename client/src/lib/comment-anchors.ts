import type { EditorState } from '@tiptap/pm/state';
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from '@tiptap/y-tiptap';
import * as Y from 'yjs';
import type { CommentSelection } from '@/types/comment';

const MAX_QUOTE = 300;

/** Anchors the current text selection to the Yjs document. Null if nothing is selected. */
export function anchorFromSelection(state: EditorState): CommentSelection | null {
  const { from, to, empty } = state.selection;
  if (empty || !state.doc.textBetween(from, to, ' ').trim()) return null;
  return anchorAt(state, from, to);
}

/** Anchors any range (a collapsed one marks a cursor position) to the Yjs document. */
export function anchorAt(state: EditorState, from: number, to: number): CommentSelection | null {
  const binding = ySyncPluginKey.getState(state)?.binding;
  if (!binding) return null;
  const quote = state.doc.textBetween(from, to, ' ').trim();
  const rel = (pos: number) =>
    Y.relativePositionToJSON(
      absolutePositionToRelativePosition(pos, binding.type, binding.mapping),
    ) as Record<string, unknown>;
  return { from: rel(from), to: rel(to), quote: quote.slice(0, MAX_QUOTE) };
}

/** Current absolute range of an anchor, or null if the anchored text was deleted. */
export function rangeFromAnchor(
  state: EditorState,
  anchor: CommentSelection,
  allowEmpty = false,
): { from: number; to: number } | null {
  const binding = ySyncPluginKey.getState(state)?.binding;
  if (!binding) return null;
  const abs = (json: Record<string, unknown>) =>
    relativePositionToAbsolutePosition(
      binding.doc,
      binding.type,
      Y.createRelativePositionFromJSON(json),
      binding.mapping,
    );
  const from = abs(anchor.from);
  const to = abs(anchor.to);
  if (from === null || to === null || to < from || (to === from && !allowEmpty)) return null;
  const max = state.doc.content.size;
  return { from: Math.min(from, max), to: Math.min(to, max) };
}
