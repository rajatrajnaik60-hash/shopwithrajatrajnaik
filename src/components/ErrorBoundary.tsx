import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this section.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) {
          friendly = parsed.error.includes('Missing or insufficient permissions')
            ? 'You do not have permission to access this data.'
            : parsed.error;
        }
      } catch {
        // Use generic friendly message
      }

      return (
        <div className="min-h-[60vh] flex items-center justify-center px-6 py-16 bg-white">
          <div className="max-w-md w-full border border-slate-200 rounded-xl p-8 text-center">
            <h2 className="text-2xl font-display font-semibold text-slate-900 mb-3">
              Unable to complete request
            </h2>
            <p className="text-sm text-slate-600 mb-6">{friendly}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
              >
                Reload Page
              </button>
              <Link
                to="/"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Back to Store
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
