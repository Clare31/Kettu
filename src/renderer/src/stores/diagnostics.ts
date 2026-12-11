import { create } from 'zustand'
import type { DebugStatus } from '@shared/debug'
import type { ReportRecording } from '@shared/ipc'
import { useDebugStore } from './debug'
import { useReportStore } from './report'

export interface DiagnosticsStatus {
  recording: ReportRecording | null
  debug: DebugStatus
  canRecord: boolean
  canClearVerbose: boolean
  canRestartNormally: boolean
}

export interface DiagnosticsStore {
  /** Current diagnostics state of this scope's host; null until loaded or on older hosts. */
  status: DiagnosticsStatus | null
}

function localDesktopStatus(): DiagnosticsStatus {
  return {
    recording: useReportStore.getState().recording,
    debug: useDebugStore.getState().status,
    canRecord: true,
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
useReportStore.subscribe(syncDesktop)
