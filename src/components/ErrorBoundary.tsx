import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | number;
  label?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred in this view.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('NEXORA workspace error boundary caught:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="mx-auto flex h-full w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
          View unavailable
        </p>
        <h2 className="mt-2 text-lg font-semibold tracking-tight text-ink">
          {this.props.label ? `${this.props.label} ran into a problem` : 'Something went wrong'}
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
          {this.state.message || 'Please try reloading this view. Your saved notes and chats are safe.'}
        </p>
        <button
          type="button"
          onClick={this.handleReset}
          className="mt-6 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-line-strong bg-elevated px-4 text-xs font-medium text-ink hover:bg-hover transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Try again</span>
        </button>
      </div>
    );
  }
}
