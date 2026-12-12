import { create } from 'zustand'
import type { AgentId } from '@shared/thread'
import { readJson, writeJson } from '@renderer/lib/storage'

export interface HarnessBatchEntry {
  agentId: AgentId
  name: string
  from: string | null
  to: string
  ended: 'updated' | 'failed' | null
}

interface UpdatesStore {
  harnessWaiting: AgentId[]
  harnessQueued: AgentId[]
  harnessInstalling: AgentId | null
  harnessBatch: HarnessBatchEntry[]
  settingsDot: boolean
  listAsked: number
}

const SETTINGS_DOT_KEY = 'updates.settingsDot'

export const useUpdatesStore = create<UpdatesStore>()(() => ({
  harnessWaiting: [],
  harnessQueued: [],
  harnessInstalling: null,
  harnessBatch: [],
  settingsDot: readJson<unknown>(SETTINGS_DOT_KEY, false) === true,
  listAsked: 0,
}))

export function askUpdateList(): void {
  useUpdatesStore.setState((s) => ({ listAsked: s.listAsked + 1 }))
}

export function setSettingsDot(on: boolean): void {
  if (useUpdatesStore.getState().settingsDot === on) return
  useUpdatesStore.setState({ settingsDot: on })
  writeJson(SETTINGS_DOT_KEY, on)
}
