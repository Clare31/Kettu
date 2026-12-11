import { useCallback, useEffect, useState } from 'react'
import { SquareLock02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { FileAccessStatus } from '@shared/file-access'
import { isMac } from '@renderer/lib/platform'
import { useHostScope } from '@renderer/stores/host-scope'
import { useViewStore } from '@renderer/stores/view'
import type { GroupDef, RowDef, SectionDef } from './model'
import { SystemPermissionControl } from './system-permissions-rows'

/** Reads macOS permission status when the System permissions section opens or regains focus. */
function useSystemPermissionsStatus(enabled: boolean): {
  status: FileAccessStatus | null
  reload: () => void
} {
  const scope = useHostScope()
  const shown = useViewStore((s) => s.settings.open && s.settings.section === 'system-permissions')
  const [result, setResult] = useState<{
    hostId: string | null
    status: FileAccessStatus | null
  }>({ hostId: scope.hostId, status: null })
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    if (!enabled || !shown) return
    let live = true
    void scope.api.fileAccessStatus().then(
      (next) => {
        if (live) setResult({ hostId: scope.hostId, status: next })
      },
      () => {
        if (live) setResult({ hostId: scope.hostId, status: null })
      },
    )
    return () => {
      live = false
    }
  }, [enabled, scope, shown, attempt])

  useEffect(() => {
    if (!enabled || !shown) return
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [enabled, shown, reload])

  if (!enabled || result.hostId !== scope.hostId) {
    return { status: null, reload }
  }
  return { status: result.status, reload }
}

export function useSystemPermissionsSection(): SectionDef | null {
  const { t } = useTranslation('settings')
  const remote = false
  const hostParams = {}
  const visible = isMac
  const { status, reload } = useSystemPermissionsStatus(visible)

  if (!visible) return null

  const group: GroupDef = {
    id: 'system-permissions',
    label: t('sections.system-permissions'),
    unlabeled: true,
  }

  const rows: RowDef[] = [
    {
      id: 'full-disk-access',
      setting: 'system-permissions.full-disk-access',
      group,
      render: () => <SystemPermissionControl state={status} remote={remote} onChanged={reload} />,
    },
  ]

  return {
    id: 'system-permissions',
    title: t('sections.system-permissions'),
    description: t('pages.system-permissions', hostParams),
    icon: SquareLock02Icon,
    rows,
  }
}
