import { Component, type ErrorInfo, type ReactNode } from 'react'
import { autoReloadAllowed, isStaleBuildError, loadFresh } from '../appUpdate'

// A render error that reaches the top does not leave a blank window: the app shows what failed and a way back. Data stays
// where it is (IndexedDB, Git); reloading retries with the same data, so the message names the view to check.
// NFR-14: page — the boundary of one page inside the app: the menu, the top bar and what is typed elsewhere stay; another
// page (resetKey) starts afresh, and the app's data can be exported.
export class ErrorBoundary extends Component<{ children: ReactNode; page?: boolean; resetKey?: string; onExport?: () => void; onHome?: () => void }, { error: Error | null; stuck: boolean }> {
  state = { error: null as Error | null, stuck: false }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render failed', error, info.componentStack)
    // UPD-10: the new version is loaded at once, without a click — once a minute at most (kept for this tab), so a
    // server that still lacks the code shows the message below instead of reloading again and again.
    if (!isStaleBuildError(error)) return
    if (autoReloadAllowed()) loadFresh()
    else this.setState({ stuck: true })
  }
  componentDidUpdate(before: { resetKey?: string }) { if (this.state.error && before.resetKey !== this.props.resetKey) this.setState({ error: null, stuck: false }) }
  render() {
    if (!this.state.error) return this.props.children
    // UPD-07: a newer version was published while this page was open — its code for this view is gone from the server.
    // Load the new version (a fresh address, not the browser's cached page, which would ask for the old code again).
    if (isStaleBuildError(this.state.error)) return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>
      <div className="notice info" role="status"><p><strong>Loading the new version…</strong></p>
        {this.state.stuck && <p>It did not load: the server does not have it yet. <button type="button" className="text-button" onClick={() => loadFresh()}>Try again</button></p>}
      </div>
    </main>
    if (this.props.page) return <div className="notice error" role="alert"><p><strong>This page could not be drawn.</strong> {this.state.error.message}</p>
      <p>The rest of the app still works. Try again, or open another page. If it fails again, refresh the page's connection from Azure DevOps or load the data saved to Git.</p>
      <div className="button-row"><button type="button" className="primary" onClick={() => this.setState({ error: null })}>Try again</button>{this.props.onHome && <button type="button" className="ghost" onClick={this.props.onHome}>Go to Home</button>}<button type="button" className="ghost" onClick={this.props.onExport}>Export JSON backup now</button></div>
    </div>
    return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>
      <div className="notice error" role="alert"><p><strong>This view could not be drawn.</strong> {this.state.error.message}</p>
        <p>Reload the app. If it fails again, refresh that connection from Azure DevOps or load the data saved to Git.</p>
        <div className="button-row"><button type="button" className="primary" onClick={() => window.location.reload()}>Reload</button><button type="button" className="ghost" onClick={() => this.setState({ error: null })}>Try to continue</button></div>
      </div>
    </main>
  }
}
