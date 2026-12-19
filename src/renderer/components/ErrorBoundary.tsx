import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** What broke, in the card's title: "this screen", "Paroh". */
  where?: string;
  /** "Go home" or similar, offered beside Reload when the screen has somewhere safe to go. */
  onLeave?: { label: string; run: () => void };
}

interface State {
  error: Error | null;
}

/*
 * Catches a screen that throws while drawing, so one bad note or a hand-edited file never leaves a blank window.
 * The rest of the app (menu, top bar) keeps working; the card offers to try the screen again or reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('A Paroh screen stopped drawing:', error, info.componentStack);
  }

  private retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { where = 'this screen', onLeave } = this.props;
    return (
      <div className="error-card" role="alert">
        <h2 className="error-card-title">Something went wrong on {where}</h2>
        <p className="error-card-text">Your writing is safe in your vault. Try again, or reload Paroh.</p>
        <p className="error-card-detail">{error.message || String(error)}</p>
        <div className="error-card-actions">
          {onLeave && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                this.retry();
                onLeave.run();
              }}
            >
              {onLeave.label}
            </button>
          )}
          <button type="button" className="btn" onClick={this.retry}>
            Try again
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
