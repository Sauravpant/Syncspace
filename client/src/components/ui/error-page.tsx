import type { ReactNode } from 'react';

type ErrorPageProps = { code: string; title: string; description: string; action?: ReactNode };

/** Full-page error (404, 403, crash). The default action goes home with a full reload. */
export function ErrorPage({ code, title, description, action }: ErrorPageProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold tracking-widest text-slate-400">{code}</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">{description}</p>
      <div className="mt-8">
        {action ?? (
          <a
            href="/"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-surface hover:bg-slate-800"
          >
            Back to documents
          </a>
        )}
      </div>
    </main>
  );
}
