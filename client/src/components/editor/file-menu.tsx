import { useRef, useState } from 'react';
import { downloadFile, importMarkdown, MARKDOWN_ACCEPT } from '@/lib/files';
import { toast } from '@/stores/toast-store';

type FileMenuProps = { slug: string; title: string; canEdit: boolean };

const itemClass =
  'block w-full rounded-md px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-50';

/** Export (Markdown, PDF) and import (Markdown, appended) for the open document. */
export function FileMenu({ slug, title, canEdit }: FileMenuProps) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const filename = title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'document';

  const run = async (label: string, action: () => Promise<void>, done?: string) => {
    if (menuRef.current) menuRef.current.open = false;
    setBusy(label);
    try {
      await action();
      if (done) toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `${label} failed`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <details ref={menuRef} className="relative">
      <summary className="cursor-pointer list-none rounded-md px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        {busy ? `${busy}…` : 'File'}
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-52 rounded-lg border border-slate-200 bg-surface p-1 shadow-lg">
        <button
          type="button"
          disabled={!!busy}
          className={itemClass}
          onClick={() =>
            void run('Exporting', () =>
              downloadFile(`/api/documents/${slug}/export?format=markdown`, `${filename}.md`),
            )
          }
        >
          Export as Markdown
        </button>
        <button
          type="button"
          disabled={!!busy}
          className={itemClass}
          onClick={() =>
            void run('Exporting', () =>
              downloadFile(`/api/documents/${slug}/export/pdf?toc=true`, `${filename}.pdf`),
            )
          }
        >
          Export as PDF
        </button>
        {canEdit && (
          <>
            <hr className="my-1 border-slate-100" />
            <button
              type="button"
              disabled={!!busy}
              className={itemClass}
              onClick={() => inputRef.current?.click()}
            >
              Import Markdown…
            </button>
          </>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={MARKDOWN_ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file)
            void run(
              'Importing',
              () => importMarkdown(slug, file),
              `Added ${file.name} to the end`,
            );
        }}
      />
    </details>
  );
}
