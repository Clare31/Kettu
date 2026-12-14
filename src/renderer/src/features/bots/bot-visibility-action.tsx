import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FolderOpenIcon } from '@hugeicons/core-free-icons'
import { Button } from '@renderer/components/ui/button'
import { DropdownMenuItem } from '@renderer/components/ui/dropdown-menu'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'
import { host, errorMessage } from '@renderer/lib/host'
import { useProjectsStore, findProjectForSession } from '@renderer/stores/projects'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useStocksStore } from '@renderer/stores/stocks'

export function BotVisibilityAction({
  sessionId,
  menu = false,
}: {
  sessionId: string
  menu?: boolean
}) {
  const { t } = useTranslation('sidebar')
  const [busy, setBusy] = useState(false)
  const summary = useSessionsStore((s) => s.byId[sessionId])
  const project = useProjectsStore((s) =>
    summary ? findProjectForSession(s.projects, summary) : undefined,
  )
  const stock = useStocksStore((s) => project && s.metaByPath[project.path]?.kind === 'stock')
  const visible = summary?.bot?.visibility === 'project'
  if (
    summary?.origin !== 'bot_work' ||
    !summary.bot ||
    summary.scratch ||
    summary.archivedAt ||
    (!visible && (!project || project.archivedAt))
  )
    return null
  const label = visible
    ? t('row.hideBotWork')
    : stock
      ? t('row.addStockResearch')
      : t('row.showBotWork')
  const toggle = async () => {
    setBusy(true)
    try {
      await host('sessions.setBotWorkVisibility', {
        sessionId,
        visibility: visible ? 'bot_private' : 'project',
      })
    } catch (error) {
      toast(errorMessage(error), undefined, { tone: 'warning' })
    } finally {
      setBusy(false)
    }
  }
  const content = (
    <>
      <Glyph icon={FolderOpenIcon} size={15} />
      {label}
    </>
  )
  return menu ? (
    <DropdownMenuItem disabled={busy} onClick={() => void toggle()}>
      {content}
    </DropdownMenuItem>
  ) : (
    <Button variant="outline" disabled={busy} onClick={() => void toggle()}>
      {content}
    </Button>
  )
}
