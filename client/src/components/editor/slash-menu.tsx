import type { SlashMenuState } from '@/components/editor/slash-command';

export function SlashMenu({ state }: { state: SlashMenuState }) {
  if (!state?.rect) return null;
  const { items, selected, rect, select } = state;

  return (
    <div
      role="listbox"
      aria-label="Insert block"
      style={{ top: rect.bottom + 6, left: rect.left }}
      className="fixed z-40 max-h-80 w-64 overflow-y-auto rounded-lg border border-slate-200 bg-surface py-1 shadow-lg"
    >
      {items.map((item, i) => (
        <button
          key={item.title}
          type="button"
          role="option"
          aria-selected={i === selected}
          // mousedown keeps editor focus; click would blur it first.
          onMouseDown={(e) => {
            e.preventDefault();
            select(item);
          }}
          className="flex w-full flex-col px-3 py-1.5 text-left aria-selected:bg-slate-100"
        >
          <span className="text-sm font-medium text-slate-900">{item.title}</span>
          <span className="text-xs text-slate-500">{item.description}</span>
        </button>
      ))}
    </div>
  );
}
