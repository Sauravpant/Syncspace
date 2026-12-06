import type { DocumentFilter } from '@/types/document';

const FILTERS: { value: DocumentFilter; label: string }[] = [
  { value: 'all', label: 'All documents' },
  { value: 'owned', label: 'Owned by me' },
  { value: 'shared', label: 'Shared with me' },
];

type DashboardSidebarProps = {
  filter: DocumentFilter;
  onFilterChange: (filter: DocumentFilter) => void;
};

export function DashboardSidebar({ filter, onFilterChange }: DashboardSidebarProps) {
  return (
    <nav aria-label="Document filters" className="flex gap-1 overflow-x-auto md:flex-col">
      {FILTERS.map((f) => (
        <button
          key={f.value}
          type="button"
          onClick={() => onFilterChange(f.value)}
          aria-current={filter === f.value ? 'page' : undefined}
          className="whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-slate-200/70 aria-[current=page]:font-medium aria-[current=page]:text-slate-900"
        >
          {f.label}
        </button>
      ))}
    </nav>
  );
}
