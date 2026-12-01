import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#07101E] px-6">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Application Notice
            </p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Something interrupted this view
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#0B192C] text-white dark:bg-sky-600 rounded-lg hover:opacity-90 transition-opacity"
            >
              Reload MyTrip
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
