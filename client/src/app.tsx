import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGuard } from '@/components/auth/auth-guard';
import { Toaster } from '@/components/ui/toaster';
import { DashboardPage } from '@/pages/dashboard-page';
import { EditorPage } from '@/pages/editor-page';
import { LoginPage } from '@/pages/login-page';
import { AuthProvider } from '@/providers/auth-provider';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AuthGuard />}>
            <Route path="/" element={<DashboardPage />} />
          </Route>
          {/* Public documents open without signing in; the page handles auth itself. */}
          <Route path="/d/:slug" element={<EditorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
      </AuthProvider>
    </BrowserRouter>
  );
}
