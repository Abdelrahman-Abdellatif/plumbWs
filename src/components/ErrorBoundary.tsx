import { Component, type ReactNode } from "react";

/** Shows a friendly message instead of a blank screen if something crashes. Saved work is not affected. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty">
        <h2>Something went wrong on this page</h2>
        <p className="muted">Your saved work is safe. Reloading usually fixes it.</p>
        <pre className="ai-result" style={{ maxWidth: 640, margin: "12px auto", textAlign: "left" }}>{String(this.state.error?.message ?? this.state.error)}</pre>
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn primary" onClick={() => location.reload()}>Reload</button>
          <button className="btn" onClick={() => ((location.hash = "/"), location.reload())}>Go to dashboard</button>
        </div>
      </div>
    );
  }
}
