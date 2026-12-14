import { StockViews } from './stock-history'
import type { ReactNode } from 'react'
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  FireIcon,
  Layers01Icon,
  PinIcon,
  PinOffIcon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { Project } from '@shared/agent-host'
import {
  compareStockProjects,
  STOCK_STATUS_ORDER,
  type StockProjectMeta,
} from '@shared/ashare-stocks'
import { Badge } from '@renderer/components/arc/badge/badge'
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

function emptySectorBucket(key: string): SectorBucket {
  return { key, items: [], minOrder: Infinity, hasHolding: false }
}

function SectorRow({
  bucket,
  pinned,
  renderProject,
}: {
  bucket: SectorBucket
  pinned: boolean
  renderProject: (project: Project) => ReactNode
}) {
  const { t } = useTranslation('sidebar')
  const { key, items, hasHolding } = bucket
  const collapsed = useStocksStore((state) => Object.hasOwn(state.collapsedSectors, key))
  const label = key || t('stock.unclassified')
  const pinLabel = t(pinned ? 'stock.unpinSector' : 'stock.pinSector')
  const addLabel = t('stock.addInSector', { sector: key })
  const removeLabel = t('stock.removeEmptySector')
  return (
    <div className="kettu-stock-sector">
      <div className="kettu-stock-sector-head">
        <button
          type="button"
          className="kettu-stock-subgroup"
          aria-expanded={!collapsed}
          onClick={() => useStocksStore.getState().toggleSectorCollapsed(key)}
        >
          <Glyph
            icon={collapsed ? ArrowRight01Icon : ArrowDown01Icon}
            size={12}
            className="kettu-stock-sector-chevron"
          />
          <Glyph icon={Layers01Icon} size={14} className="kettu-stock-sector-icon" />
          <span className="kettu-stock-sector-name truncate" title={label}>
            {label}
          </span>
          {hasHolding && (
            <Badge size="sm" tone="danger" pill>
              {t('stock.status.holding')}
            </Badge>
          )}
          <Badge size="sm" tone="neutral" pill className="ml-auto">
            {items.length}
          </Badge>
        </button>
        {key && (
          <>
            {items.length === 0 && (
              <button
                type="button"
                className="ui-as-chat-row__tool kettu-stock-sector-action"
                title={removeLabel}
                aria-label={removeLabel}
                onClick={() => void useStocksStore.getState().removeEmptySector(key)}
              >
                <Glyph icon={Cancel01Icon} size={13} />
              </button>
            )}
            <button
              type="button"
              className="ui-as-chat-row__tool kettu-stock-sector-action"
              data-pinned={pinned || undefined}
              title={pinLabel}
              aria-label={pinLabel}
              onClick={() => void useStocksStore.getState().toggleSectorPinned(key)}
            >
              <Glyph icon={pinned ? PinOffIcon : PinIcon} size={13} />
            </button>
            <button
              type="button"
              className="ui-as-chat-row__tool kettu-stock-sector-action"
              title={addLabel}
              aria-label={addLabel}
              onClick={() => useStocksStore.getState().openAddDialog(key)}
            >
              <Glyph icon={Add01Icon} size={13} />
            </button>
          </>
        )}
      </div>
      {!collapsed && (
        <div className="kettu-stock-sector-items">
          {items.length === 0 && (
            <div className="kettu-stock-sector-empty">
              <span className="truncate">{t('stock.emptySector')}</span>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="shrink-0"
                onClick={() => useStocksStore.getState().openAddDialog(key)}
              >
                <Glyph icon={Add01Icon} />
                {t('stock.add')}
              </Button>
            </div>
          )}
          {items.map(({ project }) => (
            <div key={project.path}>{renderProject(project)}</div>
          ))}
        </div>
      )}
    </div>
  )
}

function SectorGroup({
  mode,
  buckets,
  renderProject,
}: {
  mode: 'hot' | 'regular'
  buckets: SectorBucket[]
  renderProject: (project: Project) => ReactNode
}) {
  const { t } = useTranslation('sidebar')
  const hot = mode === 'hot'
  const addLabel = t(hot ? 'stock.addHotSector' : 'stock.addRegularSector')
  return (
    <>
      <div className="kettu-stock-sector-label">
        <h3 className="kettu-stock-sector-label__title">
          <Glyph icon={hot ? FireIcon : Layers01Icon} size={13} />
          {t(hot ? 'stock.hotSectors' : 'stock.otherSectors')}
        </h3>
        <button
          type="button"
          className="ui-as-chat-row__tool ml-auto"
          title={addLabel}
          aria-label={addLabel}
          onClick={() => useStocksStore.getState().openAddSectorDialog(mode)}
        >
          <Glyph icon={Add01Icon} size={13} />
        </button>
      </div>
      {buckets.length === 0 ? (
        <div className="kettu-stock-group-empty">
          {t(hot ? 'stock.emptyHotSectors' : 'stock.emptyRegularSectors')}
        </div>
      ) : (
        buckets.map((bucket) => (
          <SectorRow key={bucket.key} bucket={bucket} pinned={hot} renderProject={renderProject} />
        ))
      )}
    </>
  )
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
  const closedExpanded = useStocksStore((state) => state.closedExpanded)
  const pinnedSectors = useStocksStore((state) => state.pinnedSectors)
  const customSectors = useStocksStore((state) => state.customSectors)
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
  const bySector = new Map(sectorGroups.map((bucket) => [bucket.key, bucket]))
  const pinnedKeys = new Set(pinnedSectors)
  const pinnedGroups = pinnedSectors.map((key) => bySector.get(key) ?? emptySectorBucket(key))
  const regularGroups = sectorGroups.filter(({ key }) => key && !pinnedKeys.has(key))
  regularGroups.push(
    ...customSectors
      .filter((key) => !pinnedKeys.has(key) && !bySector.has(key))
      .map(emptySectorBucket),
  )
  const unclassified = bySector.get('')
  if (unclassified) regularGroups.push(unclassified)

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
        <StockViews projects={stocks.map((item) => item.project)}>
          {markets.map(({ project }) => (
            <div key={project.path}>{renderProject(project)}</div>
          ))}
          <SectorGroup mode="hot" buckets={pinnedGroups} renderProject={renderProject} />
          <SectorGroup mode="regular" buckets={regularGroups} renderProject={renderProject} />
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
        </StockViews>
      )}
    </section>
  )
}
