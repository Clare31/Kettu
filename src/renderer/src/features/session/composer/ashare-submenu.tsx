import { useId, useState, useImperativeHandle, useRef, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { Glyph } from '@renderer/features/shell/glyph'
import type { AshareSectorCandidate } from '@renderer/features/ashare/ashare-mentions'
import {
  ASHARE_MENTION_LIMIT,
  ASHARE_SECTOR_STOCK_LIMIT,
  type AshareArchiveRecord,
} from '@shared/ashare-mentions'
import { STOCK_STATUSES } from '@shared/ashare-stocks'
import { AshareStockMentionItem } from './mention-popover'

const pageSize = 30
const action =
  'rounded-md px-2 py-1 text-caption text-secondary hover:bg-hover focus-visible:bg-selected disabled:opacity-50 aria-pressed:bg-selected aria-pressed:text-primary data-highlighted:bg-selected'

export type AshareNavigation = { keyDown: (key: string) => boolean }

export function AshareSubmenu({
  ref,
  row,
  used,
  added,
  onBack,
  onInsert,
  onWhole,
}: {
  ref: Ref<AshareNavigation>
  row: AshareSectorCandidate
  used: Set<string>
  added: boolean
  onBack: () => void
  onInsert: (stocks: AshareArchiveRecord[]) => void
  onWhole: () => void
}) {
  const { t } = useTranslation(['composer', 'sidebar'])
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | 'holding' | 'watching'>('all')
  const [closed, setClosed] = useState(false)
  const [selected, setSelected] = useState<Set<string> | null>(null)
  const [active, setActive] = useState('whole')
  const [limit, setLimit] = useState(pageSize)
  const total = row.stocks.length
  const chosen = row.stocks.filter(({ meta }) => selected?.has(meta.code))
  const remaining = ASHARE_MENTION_LIMIT - used.size - chosen.length
  const highlight = (key: string) => ({
    'data-nav': key,
    'data-highlighted': active === key ? '' : undefined,
    onMouseMove: () => setActive(key),
  })
  useImperativeHandle(ref, () => ({
    keyDown(key) {
      if (key === 'Escape' || key === 'ArrowLeft') {
        if (key === 'Escape' && selected) {
          setSelected(null)
          setActive('whole')
        } else onBack()
        return true
      }
      if (!['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'ArrowRight'].includes(key)) return false
      const options = Array.from(
        panel.current!.querySelectorAll<HTMLElement>(
          '[data-nav]:not(:disabled):not([aria-disabled=true])',
        ),
      )
      const index = options.findIndex((node) => node.dataset.nav === active)
      if (key === 'Tab' && chosen.length) {
        onInsert(chosen)
        return true
      }
      if (key === 'Enter' || key === 'Tab') {
        const target = options[index]
        ;(target?.querySelector<HTMLElement>('[role=option]') ?? target)?.click()
        return true
      }
      if (key === 'ArrowRight') return true
      const next =
        options[
          index < 0 ? 0 : (index + (key === 'ArrowUp' ? -1 : 1) + options.length) % options.length
        ]
      if (next) {
        setActive(next.dataset.nav!)
        next.scrollIntoView({ block: 'nearest' })
      }
      return true
    },
  }))
  return (
    <div
      ref={panel}
      onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-1 z-10 flex flex-col border-subtle bg-popover @min-[480px]:left-[39%] @min-[480px]:border-l @min-[480px]:pl-1"
    >
      <div className="flex shrink-0 items-center gap-1 p-1 text-menu">
        <button type="button" aria-label={t('ashare.back')} className={action} onClick={onBack}>
          <Glyph icon={ArrowLeft01Icon} className="size-4" />
        </button>
        <span className="flex-1 truncate font-medium">{row.scope.sector}</span>
        <button
          type="button"
          {...highlight('multi')}
          className={action}
          onClick={() => {
            setSelected(selected ? null : new Set())
            setActive(selected ? 'whole' : 'multi')
          }}
        >
          {t(selected ? 'ashare.cancel' : 'ashare.multi')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!selected && (
          <button
            type="button"
            {...highlight('whole')}
            disabled={added || !total || used.size >= ASHARE_MENTION_LIMIT}
            className="flex w-full flex-wrap items-center justify-between gap-1 rounded-md px-2 py-1.5 text-small font-medium disabled:opacity-50 data-highlighted:bg-selected"
            onClick={onWhole}
          >
            {t(row.scope.group ? 'ashare.wholeGroup' : 'ashare.whole')}
            <span className="text-caption text-tertiary">
              {added
                ? t('ashare.added')
                : total > ASHARE_SECTOR_STOCK_LIMIT
                  ? t('ashare.priority', { total, limit: ASHARE_SECTOR_STOCK_LIMIT })
                  : t('ashare.stockCount', { total })}
            </span>
          </button>
        )}
        {row.scope.group !== 'holding' && row.scope.group !== 'watching' && (
          <div className="my-1 flex gap-1 border-t border-subtle pt-1">
            {(['all', 'holding', 'watching'] as const).map((value) => (
              <button
                type="button"
                key={value}
                {...highlight(value)}
                className={action}
                aria-pressed={filter === value}
                onClick={() => {
                  setFilter(value)
                  setLimit(pageSize)
                }}
              >
                {value === 'all' ? t('ashare.all') : t(`sidebar:stock.status.${value}`)}
              </button>
            ))}
          </div>
        )}
        <div role="listbox" aria-label={row.scope.sector} aria-multiselectable={!!selected}>
          {STOCK_STATUSES.map((status) => {
            if (filter !== 'all' && filter !== status) return null
            const stocks = row.stocks.filter(({ meta }) => meta.status === status)
            if (!stocks.length) return null
            const label = t(`sidebar:stock.status.${status}`) + ' · ' + stocks.length
            return (
              <div key={status} role="group" aria-label={label}>
                {status === 'closed' ? (
                  <button
                    {...highlight('closed')}
                    className={action}
                    type="button"
                    aria-expanded={closed}
                    onClick={() => setClosed(!closed)}
                  >
                    {closed ? '▾' : '▸'} {label}
                  </button>
                ) : (
                  <div className="px-2 py-1 text-caption text-tertiary">{label}</div>
                )}
                {(status !== 'closed' || closed) && (
                  <>
                    {stocks.slice(0, limit).map((stock) => {
                      const { code } = stock.meta
                      const checked = selected?.has(code)
                      const exists = used.has('stock:' + code)
                      return (
                        <div
                          key={code}
                          data-nav={code}
                          aria-disabled={exists || (!checked && remaining <= 0)}
                        >
                          <AshareStockMentionItem
                            row={stock}
                            id={id + code}
                            added={exists}
                            checked={checked}
                            highlighted={active === code}
                            onHighlight={() => setActive(code)}
                            onChoose={() => {
                              if (!selected) {
                                onInsert([stock])
                                return
                              }
                              if (!checked && remaining <= 0) return
                              const next = new Set(selected)
                              if (checked) next.delete(code)
                              else next.add(code)
                              setSelected(next)
                            }}
                          />
                        </div>
                      )
                    })}
                    {stocks.length > limit && (
                      <button
                        type="button"
                        {...highlight('more-' + status)}
                        className={action}
                        onClick={() => setLimit(limit + pageSize)}
                      >
                        {t('ashare.more')}
                      </button>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>
        {!row.stocks.some(({ meta }) => filter === 'all' || meta.status === filter) && (
          <div className="p-3 text-center text-small text-tertiary">{t('ashare.emptySector')}</div>
        )}
      </div>
      {selected && (
        <div className="flex shrink-0 items-center justify-between border-t border-subtle p-1 text-caption text-tertiary">
          {t('ashare.remaining', { count: remaining })}
          <button
            type="button"
            {...highlight('insert')}
            className={action}
            disabled={!chosen.length || remaining < 0}
            onClick={() => onInsert(chosen)}
          >
            {t('ashare.confirm', { count: chosen.length })}
          </button>
        </div>
      )}
    </div>
  )
}
