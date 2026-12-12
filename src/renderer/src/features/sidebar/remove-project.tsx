import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import type { Project } from '@shared/agent-host'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@renderer/components/ui/alert-dialog'
import { toast } from '@renderer/components/ui/toast'
import { errorMessage } from '@renderer/lib/host'
import { hostOfPath } from '@renderer/lib/host-paths'
import { findProjectForSession, useProjectsStore } from '@renderer/stores/projects'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useStocksStore } from '@renderer/stores/stocks'
import { useHostLabel } from './host-label'
import { isRunning } from './session-menu-model'

/**
 * Asks before the host removes a project: its sessions, archived ones included, leave Kettu and
 * running ones stop first, while its folder stays.
 */
export function RemoveProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation(['sidebar', 'common'])
  const hostId = hostOfPath(project.path)
  const hostName = useHostLabel(hostId)
  const projects = useProjectsStore((s) => s.projects)
  const stockMeta = useStocksStore((s) =>
    hostId === null ? s.metaByPath[project.path] : undefined,
  )
  const isStockArchive = stockMeta?.kind === 'stock'
  const displayName = stockMeta ? stockMeta.name : project.name
  // A sub-agent is part of its session, so it is not counted on its own.
  const [sessions, running] = useSessionsStore(
    useShallow((s) => {
      const own = Object.values(s.byId).filter(
        (x) =>
          !x.scratch &&
          x.origin !== 'subagent' &&
          findProjectForSession(projects, x)?.path === project.path,
      )
      return [own.length, own.filter(isRunning).length]
    }),
  )
  const remove = async () => {
    onOpenChange(false)
    try {
      await useProjectsStore.getState().remove(project.path)
      if (isStockArchive) {
        await useStocksStore.getState().deleteStock(project.path)
      }
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-3.5 px-5.5 data-[size=default]:sm:max-w-105">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('project.remove.title', { name: displayName })}</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogDescription className="text-small text-tertiary">
          {[
            sessions > 0
              ? t('project.remove.sessions', { count: sessions })
              : t('project.remove.noSessions'),
            running > 0 && t('project.remove.running', { count: running }),
            !project.missing &&
              (isStockArchive
                ? t('project.remove.stockFolderDeleted')
                : hostId === null
                  ? t('project.remove.folderStays')
                  : t('project.remove.folderStaysOn', { host: hostName })),
          ]
            .filter(Boolean)
            .join(t('project.remove.separator'))}
        </AlertDialogDescription>
        <AlertDialogFooter className="pt-1">
          <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void remove()}>
            {t('project.remove.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
