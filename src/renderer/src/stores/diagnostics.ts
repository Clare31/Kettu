import { create } from 'zustand'
import type { DebugStatus } from '@shared/debug'
import { useDebugStore } from './debug'

export interface DiagnosticsStatus {
  debug: DebugStatus
  canClearVerbose: boolean
  canRestartNormally: boolean
}

export interface DiagnosticsStore {
  /** Current diagnostics state of this scope's host; null until loaded or on older hosts. */
  status: DiagnosticsStatus | null
}

function localDesktopStatus(): DiagnosticsStatus {
  return {
    debug: useDebugStore.getState().status,
    canClearVerbose: true,
    canRestartNormally: true,
  }
}

/**
 * Diagnostics state for the default scope: this desktop computer's live debug and recording
 * state, or the connected host's state in the web client.
 */
export const useLocalDiagnosticsStore = create<DiagnosticsStore>()(() => ({
  status: localDesktopStatus(),
}))

const syncDesktop = (): void => {
  useLocalDiagnosticsStore.setState({ status: localDesktopStatus() })
}
useDebugStore.subscribe(syncDesktop)
