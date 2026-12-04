import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Changing this value clears the error (e.g. switching screens). */
  resetKey?: unknown;
  onReset?: () => void;
}

/**
 * Catches rendering errors in one screen so a bug shows a recoverable card instead of unmounting
 * the whole app (which left a blank page). The game itself is saved on every move.
 */
export class ErrorBoundary extends Component<Props, { error: Error | null; key: unknown }> {
  state = { error: null as Error | null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: { error: Error | null; key: unknown }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ChessForge screen crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash-card" role="alert">
        <div className="crash-icon">🛠️</div>
        <h2>Something went wrong</h2>
        <p>The screen hit an unexpected error. Your game is saved.</p>
        <code>{this.state.error.message}</code>
        <div className="crash-actions">
          <button className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
          <button className="btn primary" onClick={() => { this.setState({ error: null }); this.props.onReset?.(); }}>Back to home</button>
        </div>
      </div>
    );
  }
}
