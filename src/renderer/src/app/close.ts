import { isSplit } from '@renderer/features/split/layout'
import { useSessionsStore } from '@renderer/stores/sessions'
import { closeSettings, closeSplitPane, useViewStore } from '@renderer/stores/view'
import { leaveSession } from './actions'
import { emitAppEvent } from './events'
import { dialogOpen, popupOpen } from './shortcuts'
import { sidePanelUsed } from './used-pane'

export function closeCurrent(browserFocused = false): boolean {
  if (dialogOpen()) return true
  const { settings, main, layout } = useViewStore.getState()
  if (settings.open) {
    closeSettings()
    return true
  }
  if (sidePanelUsed(browserFocused)) {
    emitAppEvent({ kind: 'close-side-tab' })
    return true
  }
  if (popupOpen()) return false
  if (main.kind !== 'session' && main.kind !== 'new') return false
  if (isSplit(layout)) {
    closeSplitPane(layout.focus, true)
    return true
  }
  if (main.kind !== 'session') return false
  leaveSession(useSessionsStore.getState().byId[main.sessionId])
  return true
}
