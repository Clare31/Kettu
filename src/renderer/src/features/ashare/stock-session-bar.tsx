import { useEffect, useState } from 'react'
import { BookOpen01Icon, Notebook01Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  evaluatePlanDateStatus,
  formatShortTradeDate,
  type StockProjectMeta,
} from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import { Glyph } from '@renderer/features/shell/glyph'
import { StockStatusBadge } from '@renderer/features/sidebar/stock-status-badge'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'
import { StockContextPopover } from './stock-context-popover'

interface BarProps {
  projectPath: string
  sessionId?: string
  draftKey?: string
}
export function StockSessionBar({ projectPath, sessionId, draftKey }: BarProps) {
  const meta = useStocksStore((state) => (projectPath ? state.metaByPath[projectPath] : undefined))
  return meta ? (
    <StockSessionBarContent
      projectPath={projectPath}
      meta={meta}
      sessionId={sessionId}
      draftKey={draftKey}
    />
  ) : null
}

function StockSessionBarContent({
  projectPath,
  meta,
  sessionId,
  draftKey,
}: BarProps & {
  meta: StockProjectMeta
}) {
  const { t } = useTranslation(['session', 'sidebar'])
  const plan = useStocksStore((state) => state.planByPath[projectPath])
  const hasThesis = useStocksStore((state) => Boolean(state.thesisByPath[projectPath]))
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      timer = setTimeout(
        () => {
          setNow(new Date())
          schedule()
        },
        60_000 - (Date.now() % 60_000),
      )
    }
    schedule()
    return () => clearTimeout(timer)
  }, [])

  const role = [stockSectorKey(meta), meta.currentRole?.role].filter(Boolean).join(' · ')
  const status = plan ? evaluatePlanDateStatus(plan.tradeDate, now).status : undefined
  const planDate = plan
    ? t('stockContext.planDate', { date: formatShortTradeDate(plan.tradeDate, now) })
    : ''
  const planLabel = plan
    ? status && status !== 'active'
      ? `${planDate} · ${t(`stockContext.planStatus.${status}`)}`
      : planDate
    : t('stockContext.addPlan')
  const planTitle = plan
    ? `${planLabel}\n${t('sidebar:stock.plan.fields.buyTrigger')}: ${plan.buyTrigger || t('stockContext.unset')}\n${t('sidebar:stock.plan.fields.stopLossTrigger')}: ${plan.stopLossTrigger || t('stockContext.unset')}`
    : planLabel
  const thesisLabel = t('stockContext.thesis')
  const identity = meta.kind === 'stock' ? `${meta.name} ${meta.code}` : meta.name

  return (
    <div className="kettu-stock-session-bar app-region-no-drag flex min-w-0 shrink-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <Button
          variant="ghost"
          size="xs"
          className="min-w-0 shrink px-1"
          title={identity}
          aria-label={t('stockContext.editArchive', { name: identity })}
          onClick={() => useStocksStore.getState().openEditDialog(projectPath)}
        >
          <span className="truncate text-small font-medium text-primary">{meta.name}</span>
          {meta.kind === 'stock' && (
            <span className="kettu-stock-code shrink-0 font-mono text-caption text-tertiary">
              {meta.code}
            </span>
          )}
        </Button>
        {meta.kind === 'stock' && (
          <StockStatusBadge projectPath={projectPath} status={meta.status} />
        )}
        {role && (
          <span className="kettu-stock-role-pill" title={role}>
            <span className="truncate">{role}</span>
          </span>
        )}
        <Button
          variant="ghost"
          size="xs"
          data-status={status}
          className={plan ? 'kettu-stock-context-chip shrink' : 'min-w-0 shrink'}
          title={planTitle}
          aria-label={planLabel}
          onClick={() => useStocksStore.getState().openPlanDialog(projectPath)}
        >
          <Glyph icon={plan ? Notebook01Icon : PlusSignIcon} size={12} />
          <span className="kettu-stock-plan-label truncate">{planLabel}</span>
        </Button>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="xs"
          title={thesisLabel}
          aria-label={thesisLabel}
          onClick={() => useStocksStore.getState().openThesisDialog(projectPath)}
        >
          <Glyph icon={BookOpen01Icon} size={12} />
          <span className="kettu-stock-session-action-label">{thesisLabel}</span>
          {hasThesis && <span className="kettu-stock-thesis-dot" aria-hidden="true" />}
        </Button>
        <StockContextPopover
          projectPath={projectPath}
          now={now}
          sessionId={sessionId}
          draftKey={draftKey}
        />
      </div>
    </div>
  )
}
