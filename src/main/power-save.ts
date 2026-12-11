import { powerSaveBlocker } from 'electron'

export interface PowerSaveBackend {
  start(type: 'prevent-app-suspension'): number
  stop(id: number): void
  isStarted?(id: number): boolean
}

export interface IdleSleepBlockerOptions {
  backend?: PowerSaveBackend
  routinesWorking?: boolean
  botWorkWorking?: boolean
}

export class IdleSleepBlocker {
  private readonly backend: PowerSaveBackend
  private blocker: number | null = null
  private routinesWorking: boolean
  private botWorkWorking: boolean
  private disposed = false

  constructor(options: IdleSleepBlockerOptions = {}) {
    this.backend = options.backend ?? powerSaveBlocker
    this.routinesWorking = options.routinesWorking ?? false
    this.botWorkWorking = options.botWorkWorking ?? false
    this.reconcile()
  }

  isBlocking(): boolean {
    return this.blocker !== null
  }

  setRoutinesWorking(working: boolean): void {
    this.routinesWorking = working
    this.reconcile()
  }

  setBotWorkWorking(working: boolean): void {
    this.botWorkWorking = working
    this.reconcile()
  }

  dispose(): void {
    this.disposed = true
    this.release()
  }

  private reconcile(): void {
    if (!this.disposed && (this.routinesWorking || this.botWorkWorking)) {
      if (this.blocker === null) this.blocker = this.backend.start('prevent-app-suspension')
    } else {
      this.release()
    }
  }

  private release(): void {
    if (this.blocker === null) return
    const id = this.blocker
    this.blocker = null
    if (!this.backend.isStarted || this.backend.isStarted(id)) this.backend.stop(id)
  }
}
