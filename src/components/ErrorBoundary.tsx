import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('SAMJO crashed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <h1 className="text-3xl">This page stopped working</h1>
          <p className="mb-6 mt-2 text-ink-soft">Your saved lessons are safe. Reload to continue.</p>
          <button type="button" className="btn-main" onClick={() => window.location.assign('/')}>
            Reload SAMJO
          </button>
        </div>
      </div>
    );
  }
}
