import { Fragment, useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { StockLayout, useResearch, setReview } from './stock-research'
import { useTranslation } from 'react-i18next'
import { ArrowDown01Icon, ArrowRight01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { Glyph } from '@renderer/features/shell/glyph'

import { useStocksStore, sessionTradeDate } from '@renderer/stores/stocks'
import {
  projectGroupSummaries,
  groupSessionTree,
  pinnedTree,
  sessionTitle,
  useSessionsStore,
  type SessionNode,
  type SidebarRow,
} from '@renderer/stores/sessions'
import { useSameList } from '@renderer/lib/use-same-list'
import { cn } from '@renderer/lib/utils'
import { useViewStore } from '@renderer/stores/view'
import type { Project } from '@shared/agent-host'
import { inferBeijingSessionPhase, STOCK_SESSION_PHASES } from '@shared/ashare-stocks'
import { keepInSight, rowInSight } from './row-limit'
import { SessionRow } from './session-row'

function Disclosure({
  open,
  change,
  label,
  className,
}: {
  open: boolean
  change: () => void
  label: ReactNode
  className?: string
}) {
  return (
    <li>
      <button
        type="button"
        data-sidebar-row=""
        aria-expanded={open}
        onClick={change}
        className={cn(
          'focus-ring flex min-h-7 w-full items-center gap-1 rounded-md px-2 text-small text-secondary hover:bg-hover',
          className,
        )}
      >
        <Glyph icon={open ? ArrowDown01Icon : ArrowRight01Icon} size={12} />
        {label}
      </button>
    </li>
  )
}
export function StockHistory({
  path,
  rows,
  shownId,
  renderRow,
}: {
  path: string
  rows: SidebarRow[]
  shownId: string | null
  renderRow: (row: SidebarRow) => ReactNode
}) {
  const { t } = useTranslation('sidebar')
  const primary = useResearch((s) => s.primary[path])
  const dates = useStocksStore((s) => s.sessionDates)
  const [limit, setLimit] = useState(0)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const { main, days, tasks, ordered } = useMemo(() => {
    const main = rows.find((row) => row.kind === 'session' && row.id === primary)
    const days = new Map<string, SidebarRow[]>()
    const tasks: SidebarRow[] = []
    for (const row of rows) {
      if (row === main) continue
      if (row.kind === 'task') {
        tasks.push(row)
        continue
      }
      const day = sessionTradeDate(dates, row.node.summary)
      const group = days.get(day) ?? []
      group.push(row)
      days.set(day, group)
    }
    const ordered = [...days.keys()].sort().reverse()
    return { main, days, tasks, ordered }
  }, [rows, primary, dates])
  const visible: ReactNode[] = []
  const past: ReactNode[] = []
  let total = 0
  let hidden = 0
  for (const [index, day] of ordered.entries()) {
    const items = days.get(day)!
    const latest = index === 0
    const open = expanded[day] ?? latest
    const current = latest && open ? [] : items.filter((row) => rowInSight(row, shownId))
    const kept = latest || current.length > 0
    if (!kept) {
      const listed = limit > total
      total += items.length
      if (!listed) {
        hidden += items.length
        continue
      }
    }

    const group = (
      <Fragment key={day}>
        <Disclosure
          open={open}
          change={() => setExpanded((previous) => ({ ...previous, [day]: !open }))}
          label={<time dateTime={day}>{day}</time>}
          className="min-h-6 ps-3 text-caption tabular-nums"
        />
        {(open ? items : current).map(renderRow)}
      </Fragment>
    )
    if (kept) visible.push(group)
    else past.push(group)
  }
  return (
    <StockLayout.Provider value="folder">
      {main && renderRow(main)}
      {tasks.map(renderRow)}
      {visible}
      {total > 0 && (
        <Disclosure
          open={limit > 0}
          change={() => setLimit(limit ? 0 : 20)}
          label={limit ? t('list.showLess') : t('stock.earlier', { count: total })}
        />
      )}
      {past}
      {limit > 0 && hidden > 0 && (
        <li>
          <button
            type="button"
            data-sidebar-row=""
            className="ui-as-side__item kettu-side-more"
            onClick={() => setLimit(limit + 20)}
          >
            {t('list.showMore', { count: hidden })}
          </button>
        </li>
      )}
    </StockLayout.Provider>
  )
}

function ReviewList({ projects, query }: { projects: Project[]; query: string }) {
  const { t } = useTranslation('sidebar')
  const meta = useStocksStore((s) => s.metaByPath)
  const dates = useStocksStore((s) => s.sessionDates)
  const active = useViewStore((s) => (s.main.kind === 'session' ? s.main.sessionId : null))
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [limit, setLimit] = useState(12)
  const summaries = useSessionsStore(
    useSameList((s) => projects.flatMap((project) => projectGroupSummaries(s.byId, project, null))),
  )
  const searching = Boolean(query)
  const nodes = useMemo(() => {
    const buckets = new Map<string, typeof summaries>()
    for (const summary of summaries) {
      const path = summary.projectOwner ?? summary.projectPath
      const bucket = buckets.get(path) ?? []
      bucket.push(summary)
      buckets.set(path, bucket)
    }
    const regular = projects.flatMap((project) =>
      groupSessionTree(buckets.get(project.path) ?? [], project, null),
    )
    if (!searching) return regular
    return [...regular, ...pinnedTree(Object.fromEntries(summaries.map((s) => [s.id, s])))]
  }, [summaries, projects, searching])
  const phases = useMemo(
    () =>
      new Map(
        nodes.map(({ summary: s }) => [
          s.id,
          dates[s.id]?.phase ?? inferBeijingSessionPhase(new Date(s.createdAt)),
        ]),
      ),
    [nodes, dates],
  )
  const groups = useMemo(() => {
    const map = new Map<string, SessionNode[]>()
    for (const node of nodes) {
      const session = node.summary
      const stock = meta[session.projectOwner ?? session.projectPath]
      if (!stock) continue
      const day = sessionTradeDate(dates, session)
      const phase = phases.get(session.id)!
      if (
        query &&
        ![stock.name, stock.code, day, sessionTitle(session), t(`stock.phase.${phase}`)].some(
          (text) => text.toLowerCase().includes(query),
        )
      )
        continue
      const group = map.get(day) ?? []
      group.push(node)
      map.set(day, group)
    }
    return [...map].sort(([a], [b]) => b.localeCompare(a))
  }, [nodes, dates, meta, query, t, phases])
  if (!groups.length)
    return (
      <p className="p-3 text-small text-tertiary">
        {t(query ? 'stock.noResults' : 'stock.noHistory')}
      </p>
    )
  return (
    <StockLayout.Provider value="review">
      <ul className="ui-as-chat-folder__chats">
        {groups.map(([day, nodes], i) => {
          const keep = nodes.filter((n) => keepInSight(n, active))
          if (i >= limit && !keep.length) return null
          const open = expanded[day] ?? (i === 0 || !!query)
          const list = open ? nodes : keep
          return (
            <li key={day}>
              <ul>
                <Disclosure
                  open={open}
                  change={() => setExpanded({ ...expanded, [day]: !open })}
                  label={day + ' · ' + nodes.length}
                />
                {STOCK_SESSION_PHASES.map((phase) => {
                  const rows = list
                    .filter(({ summary: s }) => phases.get(s.id) === phase)
                    .sort((a, b) => b.summary.updatedAt - a.summary.updatedAt)
                  return rows.length ? (
                    <li key={phase}>
                      <div className="pl-3 pt-1 text-caption text-tertiary">
                        {t(`stock.phase.${phase}`)}
                      </div>
                      <ul>
                        {rows.map((node) => (
                          <SessionRow key={node.summary.id} node={node} tabStopId={active} />
                        ))}
                      </ul>
                    </li>
                  ) : null
                })}
              </ul>
            </li>
          )
        })}
        {groups.length > limit && (
          <li>
            <button type="button" className="ui-as-side__item" onClick={() => setLimit(limit + 12)}>
              {t('stock.moreDays')}
            </button>
          </li>
        )}
      </ul>
    </StockLayout.Provider>
  )
}

export function StockViews({ projects, children }: { projects: Project[]; children: ReactNode }) {
  const { t } = useTranslation('sidebar')
  const review = useResearch((s) => s.review)
  const [input, setInput] = useState('')
  const query = useDeferredValue(input.trim().toLowerCase())
  return (
    <>
      <div className="mx-1 my-1 flex rounded-lg bg-subtle p-0.5">
        {[false, true].map((mode) => (
          <button
            key={String(mode)}
            type="button"
            aria-pressed={review === mode}
            className="min-h-7 flex-1 rounded-md text-small text-secondary hover:text-primary aria-pressed:bg-surface aria-pressed:font-medium aria-pressed:text-primary aria-pressed:shadow-sm"
            onClick={() => {
              setReview(mode)
              setInput('')
            }}
          >
            {t(mode ? 'stock.review' : 'stock.research')}
          </button>
        ))}
      </div>
      <label className="mx-1 mb-1 flex min-h-7 items-center gap-1.5 rounded-md px-2 text-tertiary hover:bg-hover focus-within:bg-hover">
        <Glyph icon={Search01Icon} size={14} />
        <input
          type="search"
          aria-label={t('stock.find')}
          placeholder={t('stock.find')}
          value={input}
          className="min-w-0 flex-1 bg-transparent text-small text-primary outline-none placeholder:text-tertiary"
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape' && !e.nativeEvent.isComposing) setInput('')
          }}
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      {review || query ? <ReviewList key={query} projects={projects} query={query} /> : children}
    </>
  )
}
