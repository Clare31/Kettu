import { createContext, useContext } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { KettuApi } from '@shared/ipc'
import type { AgentId } from '@shared/thread'
import { host } from '@renderer/lib/host'
import { useAgentsStore } from './agents'
import { useLocalDiagnosticsStore } from './diagnostics'
import { useMarketplaceStore } from './marketplace'
import { useMcpStore } from './mcp'
import { useSettingsStore } from './settings'
import { useUsageStore } from './usage'
import { useWebHostStore } from './web-host'

export interface ScopeApi {
  settings: KettuApi['settings']
  dialogs: KettuApi['dialogs']
  showItem: KettuApi['shell']['showItem']
  getInfo: KettuApi['app']['getInfo']
  restart(process: 'agent' | 'terminal'): Promise<void>
  fileAccessStatus: KettuApi['fileAccess']['status']
  diagnostics: {
    startRecording(): Promise<
      NonNullable<ReturnType<typeof useLocalDiagnosticsStore.getState>['status']>
    >
    stopRecording(): Promise<{
      status: NonNullable<ReturnType<typeof useLocalDiagnosticsStore.getState>['status']>
      span: null
    }>
    clearVerbose: KettuApi['diagnostics']['clearVerbose']
    restartNormally(): Promise<void>
  }
  setAgentEnv: KettuApi['marketplace']['setAgentEnv']
}
export const LOCAL_SCOPE = {
  hostId: null as string | null,
  request: host,
  api: {
    get settings() {
      return window.kettu.settings
    },
    get dialogs() {
      return window.kettu.dialogs
    },
    showItem: (path) => window.kettu.shell.showItem(path),
    getInfo: () => window.kettu.app.getInfo(),
    restart: (process) =>
      process === 'agent' ? window.kettu.agents.restart() : window.kettu.terminals.restart(),
    fileAccessStatus: () => window.kettu.fileAccess.status(),
    diagnostics: {
      startRecording: async () => {
        await window.kettu.report.record(true)
        return useLocalDiagnosticsStore.getState().status!
      },
      stopRecording: async () => {
        await window.kettu.report.record(false)
        return { status: useLocalDiagnosticsStore.getState().status!, span: null }
      },
      clearVerbose: () => window.kettu.diagnostics.clearVerbose(),
      restartNormally: () => window.kettu.debug.restart(false),
    },
    setAgentEnv: (agentId, variable, value) =>
      window.kettu.marketplace.setAgentEnv(agentId, variable, value),
  } satisfies ScopeApi,
  useSettingsStore,
  useAgentsStore,
  useUsageStore,
  useInfoStore: useWebHostStore,
  useDiagnosticsStore: useLocalDiagnosticsStore,
  useMarketplaceStore,
  useMcpStore,
}
export type HostScope = typeof LOCAL_SCOPE
export const HostScopeContext = createContext<HostScope>(LOCAL_SCOPE)
export const useHostScope = (): HostScope => useContext(HostScopeContext)
export const useHostScopeApi = (): ScopeApi => useHostScope().api
export const hostScope: (_hostId: string | null) => HostScope = () => LOCAL_SCOPE
export const useSettingsHostStore = create<{ hostId: null }>()(() => ({ hostId: null }))
export const cachedHostSettingsStateOf: (
  hostId: string | null,
) => Pick<ReturnType<typeof useSettingsStore.getState>, 'settings' | 'loaded'> = () => {
  const { settings, loaded } = useSettingsStore.getState()
  return { settings, loaded }
}
export const useHostDefaultAgent: (hostId: string | null) => {
  defaultAgent: AgentId | null
  loaded: boolean
  disabled: boolean
} = () => {
  return useSettingsStore(
    useShallow((s) => {
      const defaultAgent = s.settings.general.defaultAgent
      return {
        defaultAgent,
        loaded: s.loaded,
        disabled: defaultAgent !== null && s.settings.disabledAgents.includes(defaultAgent),
      }
    }),
  )
}
