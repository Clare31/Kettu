import { sameSessionBrowserTabs, type SessionBrowserTab } from '@shared/browser'

export const BROWSER_TABS_DEBOUNCE_MS = 80

export interface BrowserTabsReporterDeps {
  reportLocal(sessionId: string, tabs: SessionBrowserTab[]): void
  syncLocal(sessions: Record<string, SessionBrowserTab[]>): void
  debounceMs?: number
}

function cloneTabs(tabs: readonly SessionBrowserTab[]): SessionBrowserTab[] {
  return tabs.map((tab) => ({ ...tab }))
}

export class BrowserTabsReporter {
  private readonly current = new Map<string, SessionBrowserTab[]>()
  private readonly sent = new Map<string, SessionBrowserTab[]>()
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private readonly deps: BrowserTabsReporterDeps) {}

  update(sessionId: string, tabs: readonly SessionBrowserTab[]): void {
    if (tabs.length === 0) {
      this.clear(sessionId)
      return
    }
    const prev = this.current.get(sessionId)
    if (prev && sameSessionBrowserTabs(prev, tabs)) return
    this.current.set(sessionId, cloneTabs(tabs))
    this.cancelTimer(sessionId)
    const delay = this.deps.debounceMs ?? BROWSER_TABS_DEBOUNCE_MS
    if (delay <= 0) this.flush(sessionId)
    else
      this.timers.set(
        sessionId,
        setTimeout(() => {
          this.timers.delete(sessionId)
          this.flush(sessionId)
        }, delay),
      )
  }

  clear(sessionId: string): void {
    this.cancelTimer(sessionId)
    this.current.delete(sessionId)
    if (this.sent.delete(sessionId)) this.deps.reportLocal(sessionId, [])
  }

  takeLocalSnapshot(): Record<string, SessionBrowserTab[]> {
    this.sent.clear()
    const snapshot: Record<string, SessionBrowserTab[]> = {}
    for (const [sessionId, tabs] of this.current) {
      this.cancelTimer(sessionId)
      snapshot[sessionId] = cloneTabs(tabs)
      this.sent.set(sessionId, cloneTabs(tabs))
    }
    return snapshot
  }

  windowDetached(): void {
    this.dispose()
    this.current.clear()
    const had = this.sent.size > 0
    this.sent.clear()
    if (had) this.deps.syncLocal({})
  }

  dispose(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  private cancelTimer(sessionId: string): void {
    const timer = this.timers.get(sessionId)
    if (timer) clearTimeout(timer)
    this.timers.delete(sessionId)
  }

  private flush(sessionId: string): void {
    const tabs = this.current.get(sessionId)
    if (!tabs) return
    const sent = this.sent.get(sessionId)
    if (sent && sameSessionBrowserTabs(sent, tabs)) return
    this.sent.set(sessionId, cloneTabs(tabs))
    this.deps.reportLocal(sessionId, cloneTabs(tabs))
  }
}
