import { useState } from 'react';

type DocumentTitleProps = {
  title: string;
  readOnly: boolean;
  onSave: (title: string) => Promise<void>;
};

/**
 * Editable title; saves on blur or Enter, reverts on Escape or empty input.
 * Render with `key={title}` so an outside title change resets the input.
 */
export function DocumentTitle({ title, readOnly, onSave }: DocumentTitleProps) {
  const [value, setValue] = useState(title);

  const commit = async () => {
    const next = value.trim();
    if (!next) return setValue(title);
    if (next === title) return;
    try {
      await onSave(next);
    } catch {
      setValue(title);
    }
  };

  return (
    <input
      aria-label="Document title"
      value={value}
      readOnly={readOnly}
      maxLength={200}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setValue(title);
          requestAnimationFrame(() => e.currentTarget?.blur());
        }
      }}
      className="min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1 text-base font-medium text-slate-900 outline-none hover:bg-slate-100 focus:bg-slate-100 read-only:hover:bg-transparent"
    />
  );
}
