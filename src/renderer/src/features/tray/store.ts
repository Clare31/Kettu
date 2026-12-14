// The menu bar panel's state, and what it follows: only while the panel shows. Opening subscribes
// to the few things it draws and reads them once; hiding drops every subscription and every read
// still under way, keeping the last content to draw at the next opening.

import { create } from 'zustand'
import type { AgentStatus, HostEvent } from '@shared/agent-host'
import type { IslandState } from '@shared/island'
import type { Locale } from '@shared/locale'
import type { PortConnectionState } from '@shared/port-rpc'
import type { RoutineView } from '@shared/routines'
import type { SettingsFile } from '@shared/settings'
import type { ThemesState } from '@shared/themes'
import {
  cloneTrayWidgets,
  type TrayPanelApi,
  type TraySwitch,
  type TraySwitchAction,
  type TrayWidgetItem,
} from '@shared/tray'
import { dueReads, withRun } from './model'

export interface TrayState {
  /** The panel shows; while it is hidden nothing is followed and nothing is read. */
  shown: boolean
  connection: PortConnectionState | null
  settings: SettingsFile | null
  themes: ThemesState | null
  island: IslandState | null
  agents: AgentStatus[]
  routines: Record<string, RoutineView>
  /** The language the panel shows, once its strings are read. */
  language: Locale | null
}

const INITIAL: TrayState = {
  shown: true,
  connection: null,
  settings: null,
  themes: null,
  island: null,
  agents: [],
  routines: {},
  language: null,
}

export type TrayStore = ReturnType<typeof createTrayStore>

export function createTrayStore() {
  return create<TrayState>()(() => INITIAL)
}

export const useTrayStore = createTrayStore()

type Read = 'settings' | 'themes' | 'island'

export interface TrayController {
  open(): void
  close(): void
  toggle(which: TraySwitch, action: TraySwitchAction): void
  saveWidgets(widgets: TrayWidgetItem[]): void
}

export function trayController(
  api: TrayPanelApi,
  store: TrayStore = useTrayStore,
  now: () => number = Date.now,
): TrayController {
  let stops: (() => void)[] = []
  let opening = 0
  // What changed since this opening began: a read that answers later must not undo it.
  let changed = new Set<Read>()
  // Events that came while the host's lists were being read, applied over them once they arrive.
  let held: HostEvent[] | null = null

  const set = (read: Read, patch: Partial<TrayState>): void => {
    changed.add(read)
    store.setState(patch)
  }

  function receive(event: HostEvent): void {
    if (held) held.push(event)
    apply(event)
  }

  function apply(event: HostEvent): void {
    const state = store.getState()
    switch (event.type) {
      case 'agent.status':
        store.setState({
          agents: [...state.agents.filter((a) => a.id !== event.status.id), event.status],
        })
        return
      case 'agent.removed':
        store.setState({ agents: state.agents.filter((a) => a.id !== event.agentId) })
        return
      case 'routine.changed':
        store.setState({ routines: { ...state.routines, [event.routine.id]: event.routine } })
        return
      case 'routine.removed': {
        const routines = { ...state.routines }
        delete routines[event.routineId]
        store.setState({ routines })
        return
      }
      case 'routine.run': {
        const routine = state.routines[event.run.routineId]
        if (routine) {
          store.setState({
            routines: { ...state.routines, [routine.id]: withRun(routine, event.run) },
          })
        }
        return
      }
    }
  }

  /** Reads the host's agents and routines; false when the host could not answer. */
  async function readHost(live: () => boolean): Promise<boolean> {
    held = []
    try {
      const [agents, list] = await Promise.all([
        api.agents.request('agents.list', undefined),
        api.agents.request('routines.list', undefined),
      ])
      if (!live()) return false
      const events = held
      held = null
      store.setState({
        agents,
        routines: Object.fromEntries(list.routines.map((routine) => [routine.id, routine])),
      })
      for (const event of events) apply(event)
      return true
    } catch (error) {
      if (live()) console.warn('The menu bar panel could not read the agent host', error)
      return false
    } finally {
      if (live()) held = null
    }
  }

  /** Reads again the accounts whose limits are old, as far as main lets this opening. */
  async function readLimits(live: () => boolean): Promise<void> {
    const { agents } = store.getState()
    const due = dueReads(agents, now())
    if (due.size === 0) return
    const allowed = await api.tray.limitsDue([...due.keys()])
    if (!live()) return
    for (const key of allowed) {
      const agentId = due.get(key)
      if (!agentId) continue
      api.agents
        .request('agents.refreshLimits', { agentId })
        .catch((error: unknown) => console.warn('Could not read the plan limits', error))
    }
  }

  async function readAll(live: () => boolean): Promise<void> {
    const keep =
      <T>(read: Read, patch: (value: T) => Partial<TrayState>) =>
      (value: T) => {
        if (live() && !changed.has(read)) store.setState(patch(value))
      }
    const warn = (what: string) => (error: unknown) => {
      if (live()) console.warn(`The menu bar panel could not read ${what}`, error)
    }
    const settingsRead = api.settings.get().then(
      keep('settings', (settings) => ({ settings })),
      warn('settings'),
    )
    void api.themes.get().then(
      keep('themes', (themes) => ({ themes })),
      warn('the themes'),
    )
    void api.island.status().then(
      keep('island', (island) => ({ island })),
      warn('the island'),
    )
    const [read] = await Promise.all([readHost(live), settingsRead])
    if (!read || !live()) return
    await readLimits(live)
  }

  function open(): void {
    if (stops.length > 0) return
    const current = ++opening
    const live = () => current === opening
    changed = new Set()
    store.setState({ shown: true })
    stops = [
      api.settings.onChanged((settings) => set('settings', { settings })),
      api.themes.onChanged((themes) => set('themes', { themes })),
      api.island.onChanged((island) => set('island', { island })),
      api.agents.onEvent(receive),
      api.agents.onConnection((connection) => {
        const before = store.getState().connection
        store.setState({ connection })
        // A host that came back after a restart is read again; the first connection is read below.
        if (connection === 'connected' && before !== null && before !== 'connected') {
          void readHost(live)
        }
      }),
    ]
    void readAll(live)
  }

  function close(): void {
    opening++
    held = null
    for (const stop of stops) stop()
    stops = []
    store.setState({ shown: false, connection: null })
  }

  function toggle(which: TraySwitch, action: TraySwitchAction): void {
    api.tray
      .toggle(which, action)
      .catch((error: unknown) => console.warn(`Could not switch ${which}`, error))
  }

  function saveWidgets(widgets: TrayWidgetItem[]): void {
    const nextWidgets = cloneTrayWidgets(
      widgets.filter((item) => item.kind !== 'remote' && item.kind !== 'prevent-sleep'),
    )
    const current = store.getState().settings
    if (current) {
      set('settings', {
        settings: {
          ...current,
          appearance: {
            ...current.appearance,
            trayWidgets: nextWidgets,
          },
        },
      })
    }
    api.tray
      .saveWidgets(nextWidgets)
      .catch((error: unknown) => console.warn('Could not save tray widgets', error))
  }

  return { open, close, toggle, saveWidgets }
}
