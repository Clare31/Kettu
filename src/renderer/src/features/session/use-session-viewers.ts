import { useTranslation } from 'react-i18next'
import type { SessionViewer } from '@shared/agent-host'
import { useHostLabel } from '@renderer/features/sidebar/host-label'
import { hostOfPath } from '@renderer/lib/host-paths'
import { useViewersStore, viewerNames } from '@renderer/stores/viewers'

const EMPTY_VIEWERS: SessionViewer[] = []

export interface SessionViewersState {
  names: string[]
  shortText: string
  allLabel: string
}

/** Resolves connected peer viewers for the top-bar chip and overflow summary. */
export function useSessionViewers(
  sessionId: string,
  projectPath: string,
): SessionViewersState | null {
  const { t } = useTranslation('session')
  const viewers = useViewersStore((s) => s.bySession[sessionId] ?? EMPTY_VIEWERS)
  const hostId = hostOfPath(projectPath)
  const label = useHostLabel(hostId)
  if (viewers.length === 0) return null
  const names = viewerNames(viewers, label)
  const shortText =
    names.length === 1 ? names[0]! : t('viewers.more', { name: names[0], count: names.length - 1 })
  const allLabel = t('viewers.label', { names })
  return { names, shortText, allLabel }
}
