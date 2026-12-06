import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthGuard } from '@/components/auth/auth-guard';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { ErrorPage } from '@/components/ui/error-page';
import { Toaster } from '@/components/ui/toaster';
import { LoginPage } from '@/pages/login-page';
import { AuthProvider } from '@/providers/auth-provider';

// The editor pulls in Tiptap, Yjs and lowlight; load it only when a document opens.
const DashboardPage = lazy(() =>
  import('@/pages/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const EditorPage = lazy(() =>
  import('@/pages/editor-page').then((m) => ({ default: m.EditorPage })),
);

function PageSpinner() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-screen items-center justify-center"
    >
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
    </div>
  );
}

function AppRoutes() {
  const location = useLocation();
  return (
    // Keyed by path so navigating away from a crashed page recovers.
    <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AuthGuard />}>
            <Route path="/" element={<DashboardPage />} />
          </Route>
          {/* Public documents open without signing in; the page handles auth itself. */}
          <Route path="/d/:slug" element={<EditorPage />} />
          <Route
            path="*"
            element={
              <ErrorPage
                code="404"
                title="Page not found"
                description="The page you're looking for doesn't exist or was moved."
              />
            }
          />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  );
}
