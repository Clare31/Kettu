import { memo, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { isBotWorkSession } from '@shared/bots'
import { isDiffContentItem, toolContentItems } from '@shared/thread'
import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useThreadsStore } from '@renderer/stores/threads'
import { turnChanges } from '../turn-work'
import { TurnUndoDialog } from './turn-undo-dialog'

export const ChangesCard = memo(function ChangesCard({
  sessionId,
  projectPath,
  toolIds,
  className,
}: {
  sessionId: string
  projectPath: string
  toolIds: string[]
  className?: string
}) {
  const { t } = useTranslation('session')
  const entries = useThreadsStore(
    useShallow((state) => {
      const byId = state.replicas[sessionId]?.state?.byId
      return toolIds.map((id) => byId?.[id])
    }),
  )
  const status = useThreadsStore((state) => state.replicas[sessionId]?.state?.session.status)
  const botWork = useSessionsStore((state) => isBotWorkSession(state.byId[sessionId]))
  const changes = useMemo(() => turnChanges(entries), [entries])
  const [undoOpen, setUndoOpen] = useState(false)
  const [undoneLocally, setUndoneLocally] = useState(false)
  if (changes.length === 0) return null

  const changedEntries = entries.filter(
    (entry) =>
      entry?.kind === 'tool' &&
      entry.status === 'completed' &&
      toolContentItems(entry).some(isDiffContentItem),
  )
  const undone =
    undoneLocally || changedEntries.every((entry) => entry?.kind === 'tool' && entry.undone)
  const busy = status === 'running' || status === 'awaiting_permission' || status === 'starting'
  return (
    <section aria-label={t('changes.label')} className={cn('ks-changes', className)}>
      <div className="ks-changes__head">
        <b>{t('changes.files', { count: changes.length })}</b>
        {!botWork && (
          <Button variant="outline" disabled={busy || undone} onClick={() => setUndoOpen(true)}>
            {undone ? t('changes.undone') : t('changes.undo')}
          </Button>
        )}
      </div>
      <ul className="px-2 pb-2 font-mono text-xs break-all">
        {changes.map(({ path }) => (
          <li key={path}>{path}</li>
        ))}
      </ul>
      {!botWork && (
        <TurnUndoDialog
          open={undoOpen}
          onOpenChange={setUndoOpen}
          sessionId={sessionId}
          projectPath={projectPath}
          toolIds={toolIds}
          onApplied={() => setUndoneLocally(true)}
        />
      )}
    </section>
  )
})
