import { Component, type ErrorInfo, type ReactNode } from 'react'
import { autoReloadAllowed, freshLoadUrl, isStaleBuildError } from '../appUpdate'

// A render error in one view does not blank the whole app: the page shows what failed and a way back. Data stays
// where it is (IndexedDB, Git); reloading retries with the same data, so the message names the view to check.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; stuck: boolean }> {
  state = { error: null as Error | null, stuck: false }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render failed', error, info.componentStack)
    // UPD-10: the new version is loaded at once, without a click — once a minute at most (kept for this tab), so a
    // server that still lacks the code shows the message below instead of reloading again and again.
    if (!isStaleBuildError(error)) return
    if (autoReloadAllowed()) window.location.assign(freshLoadUrl(window.location.href))
    else this.setState({ stuck: true })
  }
  render() {
    if (!this.state.error) return this.props.children
    // UPD-07: a newer version was published while this page was open — its code for this view is gone from the server.
    // Load the new version (a fresh address, not the browser's cached page, which would ask for the old code again).
    if (isStaleBuildError(this.state.error)) return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>
      <div className="notice info" role="status"><p><strong>Loading the new version…</strong></p>
        {this.state.stuck && <p>It did not load: the server does not have it yet. <button type="button" className="text-button" onClick={() => window.location.assign(freshLoadUrl(window.location.href))}>Try again</button></p>}
      </div>
    </main>
    return <main className="content"><h1>I&amp;D Quality Demand Planning</h1>
      <div className="notice error" role="alert"><p><strong>This view could not be drawn.</strong> {this.state.error.message}</p>
        <p>Reload the app to try again. If it fails again on the same page, a loaded work item holds a value the page cannot show: refresh that connection from Azure DevOps, or load the data saved to Git.</p>
        <div className="button-row"><button type="button" className="primary" onClick={() => window.location.reload()}>Reload</button><button type="button" className="ghost" onClick={() => this.setState({ error: null })}>Try to continue</button></div>
      </div>
    </main>
  }
}
