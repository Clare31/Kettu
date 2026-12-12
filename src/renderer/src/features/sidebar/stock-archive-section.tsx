import type { ReactNode } from 'react'
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Layers01Icon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { Project } from '@shared/agent-host'
import {
  compareStockProjects,
  STOCK_STATUS_ORDER,
  type StockProjectMeta,
} from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { Glyph } from '@renderer/features/shell/glyph'
import { hostOfPath } from '@renderer/lib/host-paths'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'
import { StocksRootMenu } from './stocks-root-menu'

interface SectorBucket {
  key: string
  items: { project: Project; meta: StockProjectMeta }[]
  minOrder: number
  hasHolding: boolean
}

function groupActiveBySector(
  active: readonly { project: Project; meta: StockProjectMeta }[],
): SectorBucket[] {
  const bySector = new Map<string, SectorBucket>()
  for (const item of active) {
    const key = stockSectorKey(item.meta)
    const order = STOCK_STATUS_ORDER[item.meta.status]
    const existing = bySector.get(key)
    if (existing) {
      existing.items.push(item)
      if (order < existing.minOrder) existing.minOrder = order
      if (item.meta.status === 'holding') existing.hasHolding = true
    } else {
      bySector.set(key, {
        key,
        items: [item],
        minOrder: order,
        hasHolding: item.meta.status === 'holding',
      })
    }
  }
  return [...bySector.values()].sort((a, b) => {
    const aNamed = a.key.length > 0 ? 0 : 1
    const bNamed = b.key.length > 0 ? 0 : 1
    if (aNamed !== bNamed) return aNamed - bNamed
    if (a.minOrder !== b.minOrder) return a.minOrder - b.minOrder
    if (a.items.length !== b.items.length) return b.items.length - a.items.length
    return a.key.localeCompare(b.key, 'zh-Hans-CN')
  })
}

export function StockArchiveSection({
  projects,
  renderProject,
}: {
  projects: readonly Project[]
  renderProject: (project: Project) => ReactNode
}) {
  const { t } = useTranslation('sidebar')
  const metaByPath = useStocksStore((state) => state.metaByPath)
  const loaded = useStocksStore((state) => state.loaded)
  const error = useStocksStore((state) => state.error)
  const collapsedSectors = useStocksStore((state) => state.collapsedSectors)
  const closedExpanded = useStocksStore((state) => state.closedExpanded)
  const stocks = projects
    .flatMap((project) => {
      const meta = metaByPath[project.path]
      return meta && hostOfPath(project.path) === null ? [{ project, meta }] : []
    })
    .sort(compareStockProjects)
  const markets = stocks.filter(({ meta }) => meta.kind === 'market')
  const activeStocks = stocks.filter(
    ({ meta }) => meta.kind === 'stock' && meta.status !== 'closed',
  )
  const closedStocks = stocks.filter(
    ({ meta }) => meta.kind === 'stock' && meta.status === 'closed',
  )
  const sectorGroups = groupActiveBySector(activeStocks)

  return (
    <section className="ui-as-side__group" aria-label={t('stock.archive')}>
      <div className="ui-as-side__label kettu-projects-label">
        <span>{t('stock.archive')}</span>
        <span className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="ui-as-chat-row__tool"
            title={t('stock.add')}
            aria-label={t('stock.add')}
            onClick={() => useStocksStore.getState().openAddDialog()}
          >
            <Glyph icon={Add01Icon} size={14} />
          </button>
          <StocksRootMenu />
        </span>
      </div>
      {!loaded ? (
        <div className="grid gap-2 px-1.5 py-2">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-3/4" />
        </div>
      ) : error ? (
        <div className="ui-as-side__empty grid gap-2">
          <p role="alert">{t('stock.unavailable')}</p>
          <Button
            size="xs"
            variant="outline"
            onClick={() => void useStocksStore.getState().initStocks()}
          >
            {t('stock.retry')}
          </Button>
        </div>
      ) : (
        <>
          {markets.map(({ project }) => (
            <div key={project.path}>{renderProject(project)}</div>
          ))}
          {sectorGroups.map((bucket) => {
            const label = bucket.key || t('stock.unclassified')
            const collapsed = Boolean(collapsedSectors[bucket.key])
            return (
              <div
                key={bucket.key || '__unclassified__'}
                className="kettu-stock-sector"
                data-holding={bucket.hasHolding ? 'true' : undefined}
              >
                <div className="kettu-stock-sector-head">
                  <button
                    type="button"
                    className="kettu-stock-subgroup"
                    aria-expanded={!collapsed}
                    onClick={() => useStocksStore.getState().toggleSectorCollapsed(bucket.key)}
                  >
                    <Glyph
                      icon={collapsed ? ArrowRight01Icon : ArrowDown01Icon}
                      size={12}
                      className="kettu-stock-sector-chevron"
                    />
                    <Glyph icon={Layers01Icon} size={14} className="kettu-stock-sector-icon" />
                    <span className="kettu-stock-sector-name truncate">{label}</span>
                    {bucket.hasHolding && (
                      <span className="kettu-stock-sector-holding">
                        {t('stock.status.holding')}
                      </span>
                    )}
                    <span className="kettu-stock-sector-count ml-auto tabular-nums">
                      {bucket.items.length}
                    </span>
                  </button>
                  {bucket.key && (
                    <button
                      type="button"
                      className="ui-as-chat-row__tool kettu-stock-sector-add"
                      title={t('stock.addInSector', { sector: bucket.key })}
                      aria-label={t('stock.addInSector', { sector: bucket.key })}
                      onClick={() => useStocksStore.getState().openAddDialog(bucket.key)}
                    >
                      <Glyph icon={Add01Icon} size={13} />
                    </button>
                  )}
                </div>
                {!collapsed && (
                  <div className="kettu-stock-sector-items">
                    {bucket.items.map(({ project }) => (
                      <div key={project.path}>{renderProject(project)}</div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {closedStocks.length > 0 && (
            <div className="kettu-stock-closed">
              <button
                type="button"
                className="kettu-stock-closed-toggle"
                aria-expanded={closedExpanded}
                onClick={() => useStocksStore.getState().toggleClosedExpanded()}
              >
                <Glyph icon={closedExpanded ? ArrowDown01Icon : ArrowRight01Icon} size={11} />
                <span>{t('stock.status.closed')}</span>
                <span className="ml-auto tabular-nums">{closedStocks.length}</span>
              </button>
              {closedExpanded && (
                <div className="kettu-stock-sector-items">
                  {closedStocks.map(({ project }) => (
                    <div key={project.path}>{renderProject(project)}</div>
                  ))}
                </div>
              )}
            </div>
          )}
          {!activeStocks.length && !closedStocks.length && (
            <div className="ui-as-side__empty flex items-center gap-1">
              <span>{t('stock.empty')}</span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => useStocksStore.getState().openAddDialog()}
              >
                {t('stock.add')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
