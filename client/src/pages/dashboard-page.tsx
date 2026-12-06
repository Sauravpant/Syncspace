import { UserMenu } from '@/components/auth/user-menu';
import { useAuth } from '@/providers/auth-provider';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
        <span className="font-semibold tracking-tight">SyncSpace</span>
        <UserMenu />
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {user?.name}</h1>
        <p className="mt-1 text-sm text-slate-500">Your documents will appear here.</p>
      </main>
    </div>
  );
}
