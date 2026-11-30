import { Component } from 'react'

// Catches a render error in one part of the UI so the rest of the app keeps working,
// instead of React unmounting everything (blank white page).
// `resetKeys`: when any value changes (e.g. the active admin tab) the boundary clears itself and tries again.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info?.componentStack)
    if (typeof window !== 'undefined') {
      window.__errors?.push?.(`boundary(${this.props.label || 'app'}): ${error?.message || error}`)
    }
  }

  componentDidUpdate(previousProps) {
    if (!this.state.error) return
    const previous = previousProps.resetKeys || []
    const next = this.props.resetKeys || []
    if (previous.length !== next.length || previous.some((value, index) => value !== next[index])) {
      this.setState({ error: null })
    }
  }

  render() {
    if (!this.state.error) return this.props.children

    const fullPage = Boolean(this.props.fullPage)

    return (
      <div className={`grid place-items-center p-6 ${fullPage ? 'min-h-screen bg-[#F6FBFF]' : 'min-h-[320px]'}`}>
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-lg font-black text-slate-800">Something went wrong</p>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {this.props.message || 'This section could not be displayed. Your other pages are fine.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              className="rounded-lg bg-[#3F7D17] px-4 py-2 text-sm font-bold text-white hover:bg-[#5aa022]"
              onClick={() => this.setState({ error: null })}
              type="button"
            >
              Try again
            </button>
            {fullPage ? (
              <button
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                onClick={() => window.location.reload()}
                type="button"
              >
                Reload page
              </button>
            ) : null}
          </div>
        </div>
      </div>
    )
  }
}
