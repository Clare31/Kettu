import { app, BrowserWindow, dialog, type WebContents } from 'electron'
import type { BusySession } from '@shared/host-control'
import type { QuitRequest, UnsavedFile } from '@shared/ipc'
import type { SettingsFile } from '@shared/settings'
import { sendEvent } from './events'
import { t } from './i18n'
import { createLogger } from './log'
import { currentWindow, hideOnClose, hidesOnClose, isHiddenOnClose } from './window'

const log = createLogger('quit')
const BUSY_TIMEOUT_MS = 2000

export interface QuitDeps {
  settings(): SettingsFile
  busySessions(timeoutMs: number): Promise<BusySession[]>
  shutDown(): Promise<void>
  onExitCommitted?(): void
  onCleanExit?(): void
}

export type QuitAnswer = boolean | 'background' | 'when-idle'
type Phase = 'idle' | 'asking' | 'stopping' | 'done'
type QuitReason = 'quit' | 'restart'

interface PendingAnswer {
  request: QuitRequest
  webContents: WebContents | null
  resolve(answer: QuitAnswer): void
}

export class QuitFlow {
  private phase: Phase = 'idle'
  private nextId = 1
  private pending: PendingAnswer | null = null
  private systemShuttingDown = false
  private readonly unsaved = new Map<number, UnsavedFile[]>()
  private closing: BrowserWindow | null = null
  private background = false
  private relaunch: (() => Electron.RelaunchOptions) | null = null

  constructor(private readonly deps: QuitDeps) {
    app.on('before-quit', (event) => {
      if (this.phase === 'done') return
      event.preventDefault()
      this.request('quit')
    })
  }

  get quitting(): boolean {
    return this.phase === 'done'
  }

  get staysInBackground(): boolean {
    return this.background || this.deps.settings().general.background
  }

  restart(relaunch: () => Electron.RelaunchOptions, confirmed = false): boolean {
    if (this.phase !== 'idle') return false
    this.relaunch = relaunch
    return this.request('restart', confirmed)
  }

  request(reason: QuitReason, confirmed = false): boolean {
    if (this.phase !== 'idle') return false
    void this.run(reason, confirmed).catch((error: unknown) => {
      log.error('Quit failed; quitting anyway', error)
      this.phase = 'done'
      this.deps.onCleanExit?.()
      app.quit()
    })
    return true
  }

  respond(id: number, answer: QuitAnswer): void {
    if (this.pending?.request.id !== id) return
    if (answer === 'background' && !this.pending.request.keepRunning) return
    if (answer === 'when-idle') return
    this.pending.resolve(answer)
  }

  unhandled(id: number, webContents: WebContents): void {
    if (this.pending?.request.id !== id || this.pending.webContents !== webContents) return
    void this.askNatively(this.pending)
  }

  watchWindow(window: BrowserWindow): void {
    this.background = false
    window.webContents.on('render-process-gone', () => this.unsaved.delete(window.webContents.id))
    const confirmUnsaved = (event: Electron.Event): void => {
      if (this.unsaved.get(window.webContents.id)?.length) {
        event.preventDefault()
        void this.confirmClose(window)
      }
    }
    if (process.platform === 'darwin') {
      window.on('close', (event) => {
        if (this.phase === 'done' || this.closing === window) return
        if (hidesOnClose(window) && !this.unsaved.get(window.webContents.id)?.length) {
          event.preventDefault()
          hideOnClose(window)
          return
        }
        confirmUnsaved(event)
      })
      return
    }
    window.on('close', (event) => {
      if (this.phase === 'done' || this.closing === window) return
      if (BrowserWindow.getAllWindows().filter((other) => !other.isDestroyed()).length > 1) return
      if (this.staysInBackground) {
        confirmUnsaved(event)
        return
      }
      event.preventDefault()
      this.request('quit')
    })
  }

  setUnsaved(webContents: WebContents, files: UnsavedFile[]): void {
    if (!this.unsaved.has(webContents.id)) {
      webContents.once('destroyed', () => this.unsaved.delete(webContents.id))
    }
    this.unsaved.set(webContents.id, files)
  }

  systemShutdown(): void {
    this.systemShuttingDown = true
  }

  private async confirmClose(window: BrowserWindow): Promise<void> {
    if (this.phase !== 'idle') return
    this.phase = 'asking'
    const answer = await this.ask(
      {
        id: this.nextId++,
        reason: 'close',
        sessions: [],
        terminals: [],
        unsaved: this.unsaved.get(window.webContents.id) ?? [],
        keepRunning: false,
        whenIdle: false,
      },
      window,
    )
    this.phase = 'idle'
    if (!answer || window.isDestroyed()) return
    this.closing = window
    window.close()
  }

  private async run(reason: QuitReason, confirmed: boolean): Promise<void> {
    this.phase = 'asking'
    if (!this.systemShuttingDown) {
      const unsaved = [...this.unsaved.values()].flat()
      const sessions =
        this.deps.settings().general.confirmQuitWhileRunning && !confirmed
          ? await this.deps.busySessions(BUSY_TIMEOUT_MS)
          : []
      if (sessions.length > 0 || unsaved.length > 0) {
        const answer = await this.ask({
          id: this.nextId++,
          reason,
          sessions,
          terminals: [],
          unsaved,
          keepRunning: reason === 'quit' && unsaved.length === 0,
          whenIdle: false,
        })
        if (answer === 'background') {
          this.phase = 'idle'
          this.background = true
          for (const window of BrowserWindow.getAllWindows()) {
            if (!window.isDestroyed()) window.close()
          }
          return
        }
        if (!answer) {
          this.phase = 'idle'
          return
        }
      }
    }
    this.phase = 'stopping'
    this.deps.onExitCommitted?.()
    const started = performance.now()
    await this.deps.shutDown()
    log.info(`Hosts stopped and state flushed in ${(performance.now() - started).toFixed(1)} ms`)
    this.phase = 'done'
    this.deps.onCleanExit?.()
    if (reason === 'restart') app.relaunch(this.relaunch?.())
    app.quit()
  }

  private ask(request: QuitRequest, target?: BrowserWindow): Promise<QuitAnswer> {
    return new Promise((resolve) => {
      const window = target ?? shownWindow()
      const webContents = window && !window.webContents.isDestroyed() ? window.webContents : null
      const fallBack = (): void => {
        if (this.pending === pending) void this.askNatively(pending)
      }
      const onNavigation = (
        details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>,
      ): void => {
        if (details.isMainFrame && !details.isSameDocument) fallBack()
      }
      const pending: PendingAnswer = {
        request,
        webContents,
        resolve: (answer) => {
          if (this.pending !== pending) return
          this.pending = null
          if (webContents && !webContents.isDestroyed()) {
            webContents.off('destroyed', fallBack)
            webContents.off('did-start-navigation', onNavigation)
          }
          resolve(answer)
        },
      }
      this.pending = pending
      if (!window || !webContents || webContents.isLoadingMainFrame() || webContents.isCrashed()) {
        void this.askNatively(pending)
        return
      }
      webContents.once('destroyed', fallBack)
      webContents.on('did-start-navigation', onNavigation)
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
      sendEvent(webContents, 'app:confirm-quit', request)
    })
  }

  private async askNatively(pending: PendingAnswer): Promise<void> {
    pending.webContents = null
    const { reason, sessions, unsaved, keepRunning } = pending.request
    const window = shownWindow()
    const restart = reason === 'restart'
    const confirm = keepRunning
      ? t('quit.stopAndQuit')
      : reason === 'close'
        ? t('quit.closeWithoutSaving')
        : restart
          ? t(unsaved.length ? 'quit.restartWithoutSaving' : 'quit.restart')
          : t(unsaved.length ? 'quit.quitWithoutSaving' : 'quit.quit')
    const lines: string[] = []
    if (sessions.length > 0) {
      lines.push(
        t('quit.sessionsWorking', {
          count: sessions.length,
          names: sessions
            .map((s) => s.title ?? t('quit.untitledSession'))
            .join(t('quit.listSeparator')),
        }),
      )
      lines.push(t(keepRunning ? 'quit.keepsRunning' : 'quit.stops'))
    }
    if (unsaved.length > 0)
      lines.push(
        t('quit.filesUnsaved', {
          count: unsaved.length,
          names: unsaved
            .map((file) => file.path.slice(file.path.lastIndexOf('/') + 1))
            .join(t('quit.listSeparator')),
        }),
      )
    const options: Electron.MessageBoxOptions = {
      type: 'warning',
      message:
        reason === 'close'
          ? t('quit.titleClose')
          : t(restart ? 'quit.titleRestart' : 'quit.titleQuit', { name: app.name }),
      detail: lines.join('\n\n'),
      buttons: [t('quit.cancel'), confirm, ...(keepRunning ? [t('quit.keepRunning')] : [])],
      cancelId: 0,
      defaultId: keepRunning ? 2 : 1,
      noLink: true,
    }
    const { response } = window
      ? await dialog.showMessageBox(window, options)
      : await dialog.showMessageBox(options)
    pending.resolve(response === 2 && keepRunning ? 'background' : response === 1)
  }
}

function shownWindow(): BrowserWindow | null {
  const window = currentWindow()
  return window && !isHiddenOnClose(window) ? window : null
}
