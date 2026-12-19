import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  AiBrain01Icon,
  AiMagicIcon,
  SunriseIcon,
  SunsetIcon,
  ChartLineData01Icon,
  Calendar03Icon,
  PencilEdit02Icon,
} from '@hugeicons/core-free-icons'
import { Glyph } from '@renderer/features/shell/glyph'
import { Checkbox } from '@renderer/components/ui/checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@renderer/components/ui/collapsible'
import { Spinner } from '@renderer/components/ui/spinner'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_STOCK_MEMORY, MAX_STOCK_SOURCES, type StockMemory } from '@shared/stock-memory'
import { todayTradeDate, inferBeijingSessionPhase } from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@renderer/components/ui/dialog'
import { Textarea } from '@renderer/components/ui/textarea'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { host, errorMessage } from '@renderer/lib/host'
import { useSameList } from '@renderer/lib/use-same-list'
import { sessionTitle, useSessionsStore } from '@renderer/stores/sessions'
import { sessionTradeDate, useStocksStore } from '@renderer/stores/stocks'
import { openSession } from '@renderer/stores/view'
import { type useStockMemory, setStockDraft } from '@renderer/stores/stock-memory'

const phaseIcons = {
  pre: SunriseIcon,
  intraday: ChartLineData01Icon,
  post: SunsetIcon,
  event: Calendar03Icon,
}
function beijingTime(at: number) {
  return new Date(at + 8 * 3600000).toISOString().slice(11, 16)
}

type MemoryState = ReturnType<typeof useStockMemory>

export function MemoryPanel({ state, close }: { state: MemoryState; close: () => void }) {
  const { t } = useTranslation(['session', 'sidebar'])
  const dates = useStocksStore((s) => s.sessionDates)
  const { memory, status, edited } = state
  const rows = useSessionsStore(useSameList((s) => memory?.ids.map((id) => s.byId[id]) ?? []))
  if (state.loading) return <Skeleton className="h-16" />
  if (state.error) return <p role="alert">{state.error}</p>
  function show(mode: 'select' | 'edit') {
    close()
    state.setMode(mode)
  }
  return (
    <section className="grid min-w-0 grid-cols-1 gap-2 text-small">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{t('stockMemory.sources')}</span>
        <span
          role="status"
          data-sync={status}
          className="stock-memory-sync mr-auto inline-flex items-center gap-1 text-caption text-secondary"
        >
          {status === 'empty' ? t('stockMemory.emptyStatus') : t(`stockMemory.${status}`)}
        </span>
        <Button size="xs" variant="ghost" onClick={() => show('select')}>
          {t('stockMemory.manage')}
        </Button>
      </div>
      {memory ? (
        <>
          <div className="grid min-w-0 grid-cols-1 max-h-36 overflow-y-auto rounded-lg bg-subtle p-1">
            {rows.map((row, index) => (
              <button
                type="button"
                key={memory.ids[index]}
                className="focus-ring flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 transition-colors text-left text-secondary hover:bg-hover disabled:text-tertiary"
                disabled={!row}
                onClick={() => {
                  if (row) {
                    close()
                    openSession(row.id, row.projectPath)
                  }
                }}
              >
                {row ? (
                  <>
                    <span className="shrink-0 text-caption text-secondary tabular-nums">
                      {sessionTradeDate(dates, row)} ·{' '}
                      {t(
                        `sidebar:stock.phase.${dates[row.id]?.phase ?? inferBeijingSessionPhase(new Date(row.createdAt))}`,
                      )}{' '}
                      {beijingTime(row.createdAt)}
                    </span>
                    <span className="min-w-0 flex-1 truncate" title={sessionTitle(row)}>
                      {sessionTitle(row)}
                    </span>
                    <Glyph icon={ArrowRight01Icon} className="shrink-0 text-tertiary" size={12} />
                  </>
                ) : (
                  t('stockMemory.missing')
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <span className="font-medium">{t('stockMemory.summary')}</span>
            {edited && (
              <span className="kettu-stock-context-chip mr-auto px-1.5 py-0.5 text-caption">
                {t('stockMemory.editedBadge')}
              </span>
            )}
            <Button
              size="xs"
              variant="ghost"
              className={edited ? undefined : 'ml-auto'}
              onClick={() => show('edit')}
            >
              <Glyph icon={PencilEdit02Icon} size={13} />
              {t('stockContext.edit')}
            </Button>
          </div>
          <p className="max-h-60 overflow-y-auto whitespace-pre-wrap wrap-anywhere leading-relaxed text-primary select-text">
            {memory.text}
          </p>
          <p className="border-t border-subtle pt-2 text-caption text-tertiary">
            {t('stockMemory.sendHint')}
          </p>
        </>
      ) : (
        <p className="text-secondary">{t('stockMemory.empty')}</p>
      )}
    </section>
  )
}

export function MemoryDialog({ state }: { state: MemoryState }) {
  const { t } = useTranslation(['session', 'sidebar', 'common'])
  const { projectPath, sessionId, draftKey, memory } = state
  const name = useStocksStore((s) => s.metaByPath[projectPath]?.name)
  const [revision] = useState(state.revision ?? '')
  const [editing, setEditing] = useState(state.mode === 'edit')
  const [text, setText] = useState(memory?.text ?? '')
  const [generated, setGenerated] = useState<string>()
  const [busy, setBusy] = useState<'generate' | 'save' | null>(null)
  const [error, setError] = useState('')
  const dates = useStocksStore((s) => s.sessionDates)
  const rows = useSessionsStore(
    useSameList((s) =>
      Object.values(s.byId).filter(
        (row) =>
          row.projectPath === projectPath &&
          row.origin === 'user' &&
          !row.prepared &&
          row.archivedAt == null &&
          row.id !== sessionId,
      ),
    ),
  )
  const [selected, setSelected] = useState(
    () => memory?.ids.filter((id) => rows.some((row) => row.id === id)) ?? [],
  )
  const groups = Map.groupBy(rows, (row) => sessionTradeDate(dates, row))
  const close = () => state.setMode('closed')
  async function generate() {
    setBusy('generate')
    setError('')
    try {
      const correction =
        memory?.edited && memory.ids.every((id) => selected.includes(id)) ? memory.text : undefined
      const result = await host('sessions.summarizeStock', {
        projectPath,
        ids: selected,
        correction,
      })
      setGenerated(result)
      setText(result)
      setEditing(true)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }
  async function save(value: StockMemory | null) {
    setBusy('save')
    setError('')
    try {
      if (sessionId) await host('sessions.setStockMemory', { sessionId, memory: value, revision })
      else if (draftKey) setStockDraft(draftKey, value)
      close()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(null)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && busy !== 'save') close()
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 pr-4">
          <span className="row-span-2 grid size-10 place-items-center rounded-xl bg-(--control-on-tint) text-(--control-on)">
            <Glyph icon={editing ? PencilEdit02Icon : AiBrain01Icon} size={21} />
          </span>
          <DialogTitle className="flex flex-wrap items-center gap-2 font-medium">
            {t(editing ? 'stockMemory.review' : 'stockMemory.choose')}
            <span className="max-w-36 truncate rounded-md bg-subtle px-1.5 py-0.5 text-caption font-normal text-secondary">
              {name}
            </span>
          </DialogTitle>
          <DialogDescription className="text-small leading-relaxed">
            {t(editing ? 'stockMemory.sendHint' : 'stockMemory.hint')}
          </DialogDescription>
        </DialogHeader>
        {editing ? (
          <div className="stock-memory-enter grid min-w-0 gap-2">
            <div className="flex items-center justify-between text-caption text-secondary">
              <span>{t('stockMemory.tab', { count: selected.length })}</span>
              <span className="tabular-nums">
                {text.length} / {MAX_STOCK_MEMORY}
              </span>
            </div>
            <Textarea
              autoFocus
              aria-label={t('stockMemory.summary')}
              value={text}
              maxLength={MAX_STOCK_MEMORY}
              disabled={!!busy}
              onChange={(e) => setText(e.target.value)}
              className="min-h-60 max-h-[48dvh] overflow-y-auto p-3 leading-relaxed"
            />
          </div>
        ) : (
          <div className="stock-memory-enter grid min-w-0 grid-cols-1 max-h-[48dvh] overflow-y-auto divide-y divide-subtle rounded-xl border border-subtle">
            {!groups.size && (
              <p className="p-4 text-center text-small text-secondary">{t('stockMemory.none')}</p>
            )}
            {[...groups]
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([day, group]) => (
                <Collapsible
                  key={day}
                  className="min-w-0"
                  defaultOpen={
                    day === todayTradeDate() || group.some((s) => selected.includes(s.id))
                  }
                >
                  <CollapsibleTrigger className="group/day focus-ring flex w-full items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-small font-medium tabular-nums transition-colors hover:bg-hover">
                    <Glyph icon={Calendar03Icon} size={14} className="text-secondary" />
                    {day}
                    <span className="text-caption font-normal text-secondary">
                      {group.filter((s) => selected.includes(s.id)).length} / {group.length}
                    </span>
                    <Glyph
                      icon={ArrowDown01Icon}
                      size={14}
                      className="ml-auto text-secondary motion-safe:transition-transform motion-reduce:transition-none duration-(--duration-fast) ease-standard group-data-[panel-open]/day:rotate-180"
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-(--duration-base) ease-out-expo data-ending-style:h-0 data-starting-style:h-0">
                    <div className="grid min-w-0 grid-cols-1 gap-0.5 p-1">
                      {group
                        .sort((a, b) => a.createdAt - b.createdAt)
                        .map((row) => {
                          const phase =
                            dates[row.id]?.phase ??
                            inferBeijingSessionPhase(new Date(row.createdAt))
                          const checked = selected.includes(row.id)
                          return (
                            <label
                              key={row.id}
                              data-checked={checked}
                              className="stock-memory-row flex min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-small transition-colors hover:bg-hover has-[[data-disabled]]:cursor-default"
                            >
                              <Checkbox
                                checked={checked}
                                disabled={
                                  !!busy || (!checked && selected.length >= MAX_STOCK_SOURCES)
                                }
                                onCheckedChange={() =>
                                  setSelected(
                                    checked
                                      ? selected.filter((id) => id !== row.id)
                                      : [...selected, row.id],
                                  )
                                }
                              />
                              <span className="stock-memory-phase inline-flex shrink-0 items-center gap-1 text-caption text-secondary">
                                <Glyph icon={phaseIcons[phase]} size={14} />
                                {t(`sidebar:stock.phase.${phase}`)}
                              </span>
                              <span title={sessionTitle(row)} className="min-w-0 flex-1 truncate">
                                {sessionTitle(row)}
                              </span>
                              <span className="shrink-0 text-caption text-secondary tabular-nums">
                                {beijingTime(row.createdAt)}
                              </span>
                            </label>
                          )
                        })}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
          </div>
        )}
        {error && (
          <p className="text-small text-destructive wrap-anywhere" role="alert">
            {error}
          </p>
        )}
        <DialogFooter className="flex-wrap border-t border-subtle pt-3">
          {editing ? (
            <>
              <Button
                variant="ghost"
                disabled={!!busy}
                onClick={() => {
                  setEditing(false)
                  setError('')
                }}
              >
                {t('stockMemory.manage')}
              </Button>
              <Button
                disabled={
                  !!busy ||
                  !text.trim() ||
                  !selected.length ||
                  (generated === undefined && selected.length !== memory?.ids.length)
                }
                onClick={() =>
                  void save({
                    ids: selected,
                    text: text.trim(),
                    edited:
                      generated === undefined
                        ? !!memory?.edited || text !== memory?.text
                        : text !== generated,
                  })
                }
              >
                {busy === 'save' && <Spinner aria-hidden />}
                {t('stockMemory.confirm')}
              </Button>
            </>
          ) : (
            <>
              {error && selected.length > 0 && (
                <Button
                  variant="ghost"
                  disabled={!!busy}
                  onClick={() => {
                    setError('')
                    setGenerated('')
                    setText('')
                    setEditing(true)
                  }}
                >
                  {t('stockMemory.manual')}
                </Button>
              )}
              {memory && (
                <Button
                  variant="ghost"
                  className="text-destructive sm:mr-auto"
                  disabled={!!busy}
                  onClick={() => void save(null)}
                >
                  {t('stockMemory.remove')}
                </Button>
              )}
              <Button variant="ghost" disabled={busy === 'save'} onClick={close}>
                {t(!sessionId && !memory ? 'stockMemory.independent' : 'common:actions.cancel')}
              </Button>
              <Button
                disabled={
                  !!busy ||
                  !selected.length ||
                  selected.some((id) => !rows.some((row) => row.id === id))
                }
                onClick={() => void generate()}
              >
                {busy === 'generate' ? (
                  <Spinner aria-hidden />
                ) : (
                  <Glyph icon={AiMagicIcon} size={15} />
                )}
                {busy === 'generate'
                  ? t('stockMemory.generating')
                  : t('stockMemory.generate', { count: selected.length })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
