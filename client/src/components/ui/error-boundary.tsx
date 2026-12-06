import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorPage } from '@/components/ui/error-page';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Catches render errors and shows a recovery page instead of a blank screen.
 * A class component because React has no hook equivalent for error boundaries.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <ErrorPage
        code="500"
        title="Something went wrong"
        description="An unexpected error broke this page. Your document is saved; reloading usually fixes it."
        action={
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-surface hover:bg-slate-800"
          >
            Reload page
          </button>
        }
      />
    );
  }
}
