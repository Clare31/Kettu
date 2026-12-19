import { Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/tabs'
import { useStockMemory } from '@renderer/stores/stock-memory'
import { MemoryDialog, MemoryPanel } from './stock-memory'
import { useRef, useState, type ReactNode } from 'react'
import { AiBrain01Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  evaluatePlanDateStatus,
  formatStockThesisSummary,
  inferAshareMarketPhase,
  stockProfileKeyOf,
  tradeDateFromEpoch,
} from '@shared/ashare-stocks'
import type { StockDeliveryStatus, StockMemoryDeliveryStatus } from '@shared/stock-memory'
import { Button } from '@renderer/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@renderer/components/ui/popover'
import { Glyph } from '@renderer/features/shell/glyph'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'

export function StockContextPopover({
  projectPath,
  now,
  sessionId,
  draftKey,
}: {
  projectPath: string
  now: Date
  sessionId?: string
  draftKey?: string
}) {
  const { t } = useTranslation(['session', 'sidebar'])
  const meta = useStocksStore((state) => state.metaByPath[projectPath])
  const plan = useStocksStore((state) => state.planByPath[projectPath])
  const thesis = useStocksStore((state) => state.thesisByPath[projectPath])
  const state = useStockMemory({ projectPath, sessionId, draftKey })
  const [tab, setTab] = useState('profile')
  const [open, setOpen] = useState(false)
  const transferredFocus = useRef(false)
  if (!meta) return null

  const market = inferAshareMarketPhase(now)
  const planStatus = plan ? evaluatePlanDateStatus(plan.tradeDate, now).status : undefined
  const currentProfileKey = stockProfileKeyOf(meta, plan ?? null, now, thesis ?? null)
  const profileDeliveryStatus: StockDeliveryStatus = !sessionId
    ? 'pending'
    : state.profileInfo?.sentKey && state.profileInfo.sentKey === currentProfileKey
      ? 'sent'
      : state.profileInfo?.readFailed ||
          (state.profileInfo?.failedKey && state.profileInfo.failedKey === currentProfileKey)
        ? 'failed'
        : 'pending'
  const memoryDeliveryStatus: StockMemoryDeliveryStatus = state.status
  const label = t('stockContext.trigger')
  const unset = t('stockContext.unset')
  function edit(target: 'openEditDialog' | 'openPlanDialog' | 'openThesisDialog') {
    transferredFocus.current = true
    setOpen(false)
    useStocksStore.getState()[target](projectPath)
  }

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) transferredFocus.current = false
          setOpen(next)
        }}
      >
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="xs"
              title={label}
              aria-label={state.count ? t('stockMemory.trigger', { count: state.count }) : label}
            />
          }
        >
          <Glyph icon={AiBrain01Icon} size={12} />
          <span className="kettu-stock-session-action-label">{label}</span>
          {state.count > 0 && (
            <span className="rounded-full bg-(--control-on-tint) px-1.5 text-caption text-(--control-on) tabular-nums">
              {state.count}
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="kettu-stock-context-popover w-80 p-3 sm:w-96"
          finalFocus={() => !transferredFocus.current}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PopoverTitle className="text-small text-primary">
              {t('stockContext.title')}
            </PopoverTitle>
            <span
              className="kettu-stock-context-chip px-1.5 py-0.5"
              data-status={market.calendarConfirmed ? undefined : 'unconfirmed'}
            >
              {t(`stockContext.phase.${market.phase}`)}
              {!market.calendarConfirmed && ` · ${t('stockContext.calendarUnconfirmed')}`}
            </span>
          </div>
          <div className="grid grid-cols-2 rounded-lg bg-subtle px-2 py-1.5 text-caption">
            <DeliveryStatusRow
              label={t('stockMemory.base')}
              status={profileDeliveryStatus}
              className="pr-2.5"
            />
            <DeliveryStatusRow
              label={t('stockMemory.tab', { count: state.count })}
              status={memoryDeliveryStatus}
              className="border-l border-subtle pl-2.5"
            />
          </div>
          <Tabs value={tab} onValueChange={setTab} className="min-w-0">
            <TabsList
              aria-label={label}
              className="stock-memory-tabs relative grid w-full grid-cols-2 gap-0"
              data-memory={tab === 'memory'}
            >
              <TabsTrigger value="profile">{t('stockMemory.base')}</TabsTrigger>
              <TabsTrigger value="memory">
                {t('stockMemory.tab', { count: state.count })}
              </TabsTrigger>
            </TabsList>
            {tab === 'memory' ? (
              <TabsContent key="memory" value="memory" className="min-w-0">
                <div className="stock-memory-enter">
                  <MemoryPanel
                    state={state}
                    close={() => {
                      transferredFocus.current = true
                      setOpen(false)
                    }}
                  />
                </div>
              </TabsContent>
            ) : (
              <TabsContent key="profile" value="profile" className="min-w-0">
                <div className="stock-memory-enter grid gap-2">
                  <div className="flex items-center justify-between gap-2 pt-1 text-small">
                    <span className="font-medium text-primary">{t('stockMemory.base')}</span>
                    <span
                      role="status"
                      data-sync={profileDeliveryStatus}
                      className="stock-memory-sync inline-flex items-center gap-1 text-caption text-secondary"
                    >
                      {t(`stockMemory.${profileDeliveryStatus}`)}
                    </span>
                  </div>
                  <ContextSection
                    title={t('stockContext.archive')}
                    action={t('stockContext.edit')}
                    onEdit={() => edit('openEditDialog')}
                  >
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1">
                      <ContextField label={t('stockContext.status')}>
                        {t(`sidebar:stock.status.${meta.status}`)}
                      </ContextField>
                      <ContextField label={t('stockContext.theme')}>
                        {stockSectorKey(meta) || unset}
                      </ContextField>
                      <ContextField label={t('stockContext.role')}>
                        {meta.currentRole
                          ? [meta.currentRole.role, meta.currentRole.reason]
                              .filter(Boolean)
                              .join(' · ')
                          : unset}
                      </ContextField>
                      <ContextField label={t('sidebar:stock.conceptsLabel')}>
                        {meta.concepts?.join(t('summary.nameSeparator')) || unset}
                      </ContextField>
                      <ContextField label={t('stockContext.note')}>
                        {meta.note || unset}
                      </ContextField>
                    </dl>
                  </ContextSection>
                  <ContextSection
                    title={t('stockContext.plan')}
                    action={t(plan ? 'stockContext.edit' : 'stockContext.add')}
                    onEdit={() => edit('openPlanDialog')}
                  >
                    {plan && planStatus ? (
                      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1">
                        <ContextField label={t('sidebar:stock.plan.fields.tradeDate')}>
                          <span className="mr-2">{plan.tradeDate}</span>
                          <span
                            className="kettu-stock-context-chip inline-block px-1.5 py-0.5"
                            data-status={planStatus}
                          >
                            {t(`stockContext.planStatus.${planStatus}`)}
                          </span>
                        </ContextField>
                        <ContextField label={t('sidebar:stock.plan.fields.buyTrigger')}>
                          {plan.buyTrigger || unset}
                        </ContextField>
                        <ContextField label={t('sidebar:stock.plan.fields.stopLossTrigger')}>
                          {plan.stopLossTrigger || unset}
                        </ContextField>
                      </dl>
                    ) : (
                      <p>{unset}</p>
                    )}
                  </ContextSection>
                  <ContextSection
                    title={t('stockContext.longThesis')}
                    action={t(thesis ? 'stockContext.edit' : 'stockContext.record')}
                    onEdit={() => edit('openThesisDialog')}
                  >
                    {thesis ? (
                      <>
                        <p className="mb-1 text-caption text-tertiary">
                          {t('sidebar:stock.thesis.updated', {
                            date: tradeDateFromEpoch(thesis.updatedAt),
                            author: t(`sidebar:stock.thesis.author.${thesis.updatedBy}`),
                          })}
                        </p>
                        <p className="wrap-anywhere">{formatStockThesisSummary(thesis)}</p>
                      </>
                    ) : (
                      <p>{t('stockContext.unrecorded')}</p>
                    )}
                  </ContextSection>
                  <p className="border-t border-subtle pt-2 text-caption text-tertiary">
                    {t('stockContext.preview')}
                  </p>
                </div>
              </TabsContent>
            )}
          </Tabs>
        </PopoverContent>
      </Popover>
      {state.mode !== 'closed' && <MemoryDialog state={state} />}
    </>
  )
}

function DeliveryStatusRow({
  label,
  status,
  className,
}: {
  label: string
  status: StockMemoryDeliveryStatus
  className?: string
}) {
  const { t } = useTranslation(['session'])
  return (
    <div
      className={`flex min-w-0 items-center justify-between gap-1.5${className ? ` ${className}` : ''}`}
    >
      <span className="truncate text-secondary">{label}</span>
      <span
        role="status"
        data-sync={status}
        className="stock-memory-sync inline-flex shrink-0 items-center gap-1 text-primary"
      >
        {status === 'empty' ? t('stockMemory.emptyStatus') : t(`stockMemory.${status}`)}
      </span>
    </div>
  )
}

function ContextSection({
  title,
  action,
  onEdit,
  children,
}: {
  title: string
  action: string
  onEdit(): void
  children: ReactNode
}) {
  return (
    <section className="border-t border-subtle pt-1.5 text-small text-secondary">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="font-medium text-primary">{title}</h3>
        <Button variant="ghost" size="xs" aria-label={`${action} · ${title}`} onClick={onEdit}>
          {action}
        </Button>
      </div>
      {children}
    </section>
  )
}

function ContextField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-tertiary">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </>
  )
}
