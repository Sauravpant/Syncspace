import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type Status = 'checking' | 'ok' | 'down';

export function HomePage() {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    api<{ status: string }>('/api/health')
      .then(() => setStatus('ok'))
      .catch(() => setStatus('down'));
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 text-slate-900">
      <h1 className="text-4xl font-semibold tracking-tight">SyncSpace</h1>
      <p className="text-sm text-slate-500">
        API:{' '}
        <span
          className={
            status === 'ok'
              ? 'text-emerald-600'
              : status === 'down'
                ? 'text-red-600'
                : 'text-slate-400'
          }
        >
          {status}
        </span>
      </p>
    </main>
  );
}
