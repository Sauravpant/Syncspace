import type { YjsSession } from '@/hooks/use-yjs';

export function ConnectionStatus({ session }: { session: YjsSession }) {
  const { status, synced, provider } = session;

  if (status === 'connected' && synced) {
    return (
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Saved
      </span>
    );
  }
  if (status === 'disconnected') {
    return (
      <span role="status" className="flex items-center gap-2 text-amber-700">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Offline: changes will sync when you reconnect
        <button
          type="button"
          onClick={() => provider.connect()}
          className="rounded px-1.5 py-0.5 font-medium underline hover:bg-amber-50"
        >
          Retry
        </button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-400" />
      Connecting…
    </span>
  );
}
