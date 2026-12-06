import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { timeAgo } from '@/lib/format';
import type { DocumentSummary } from '@/types/document';

type DocumentCardProps = {
  document: DocumentSummary;
  onRename: (doc: DocumentSummary) => void;
  onDelete: (doc: DocumentSummary) => void;
};

const ROLE_LABEL = { OWNER: 'Owner', EDITOR: 'Editor', VIEWER: 'Viewer' } as const;

export function DocumentCard({ document: doc, onRename, onDelete }: DocumentCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const canRename = doc.role !== 'VIEWER';
  const canDelete = doc.role === 'OWNER';

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const pick = (action: (d: DocumentSummary) => void) => () => {
    setMenuOpen(false);
    action(doc);
  };

  return (
    <article className="group relative flex h-44 flex-col rounded-xl border border-slate-200 bg-surface p-4 transition hover:border-slate-300 hover:shadow-sm">
      <Link
        to={`/d/${doc.slug}`}
        className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-slate-900"
        aria-label={`Open ${doc.title}`}
      />
      <div className="flex items-start justify-between gap-2">
        <h3 className="line-clamp-2 font-medium text-slate-900">{doc.title}</h3>
        {(canRename || canDelete) && (
          <div ref={menuRef} className="relative z-10 -mr-1 -mt-1">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={`Actions for ${doc.title}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="rounded-md p-1.5 text-slate-400 opacity-100 hover:bg-slate-100 hover:text-slate-700 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 aria-expanded:opacity-100"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 fill-current">
                <circle cx="4" cy="10" r="1.5" />
                <circle cx="10" cy="10" r="1.5" />
                <circle cx="16" cy="10" r="1.5" />
              </svg>
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-36 rounded-lg border border-slate-200 bg-surface py-1 shadow-lg"
              >
                {canRename && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={pick(onRename)}
                    className="w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50"
                  >
                    Rename
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={pick(onDelete)}
                    className="w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">
        {doc.preview || <span className="italic text-slate-400">Empty document</span>}
      </p>

      <footer className="mt-3 flex items-center justify-between text-xs text-slate-500">
        <span>Edited {timeAgo(doc.updatedAt)}</span>
        <span className="flex items-center gap-2">
          {doc.isPublic && (
            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">Public</span>
          )}
          {doc.role !== 'OWNER' && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5">{ROLE_LABEL[doc.role]}</span>
          )}
        </span>
      </footer>
    </article>
  );
}

export function DocumentCardSkeleton() {
  return (
    <div className="flex h-44 animate-pulse flex-col rounded-xl border border-slate-200 bg-surface p-4">
      <div className="h-4 w-2/3 rounded bg-slate-200" />
      <div className="mt-4 h-3 w-full rounded bg-slate-100" />
      <div className="mt-2 h-3 w-4/5 rounded bg-slate-100" />
      <div className="mt-auto h-3 w-1/3 rounded bg-slate-100" />
    </div>
  );
}
