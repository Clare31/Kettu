import { useId, useState, type FormEvent } from 'react'
import { Cancel01Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  isValidTradeDate,
  MAX_THESIS_TIMELINE_ITEMS,
  THESIS_TEXT_LIMITS,
  todayTradeDate,
  type StockThesis,
  type StockThesisInput,
  type StockThesisTimelineEntry,
} from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'
import { errorMessage } from '@renderer/lib/host'
import { useStocksStore } from '@renderer/stores/stocks'

type ThesisFields = Omit<StockThesisInput, 'timeline'>
type TimelineRow = StockThesisTimelineEntry & { id: string }

export function StockThesisDialog() {
  const path = useStocksStore((state) => state.thesisDialogPath)
  const meta = useStocksStore((state) => (path ? state.metaByPath[path] : undefined))
  const thesis = useStocksStore((state) => (path ? state.thesisByPath[path] : undefined))
  const close = useStocksStore((state) => state.closeThesisDialog)
  return (
    <Dialog
      open={Boolean(path && meta)}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      {path && meta && (
        <ThesisForm key={path} path={path} name={meta.name} existing={thesis} close={close} />
      )}
    </Dialog>
  )
}

function ThesisForm({
  path,
  name,
  existing,
  close,
}: {
  path: string
  name: string
  existing?: StockThesis
  close(): void
}) {
  const { t, i18n } = useTranslation(['sidebar', 'common'])
  const id = useId()
  const [draft, setDraft] = useState<ThesisFields>(() => ({
    coreLogic: existing?.coreLogic ?? '',
    keyDivergence: existing?.keyDivergence ?? '',
    invalidation: existing?.invalidation ?? '',
    details: existing?.details ?? '',
  }))
  const [timeline, setTimeline] = useState<TimelineRow[]>(
    () => existing?.timeline?.map((entry, index) => ({ ...entry, id: String(index) })) ?? [],
  )
  const [saving, setSaving] = useState(false)
  const valid =
    Boolean(draft.coreLogic.trim()) &&
    timeline.every(({ date, summary }) => isValidTradeDate(date) && Boolean(summary.trim()))

  function field(key: keyof ThesisFields, rows: number) {
    return (
      <label className="grid gap-1 text-small" htmlFor={`${id}-${key}`}>
        {t(`stock.thesis.fields.${key}`)}
        <Textarea
          id={`${id}-${key}`}
          required={key === 'coreLogic'}
          rows={rows}
          maxLength={THESIS_TEXT_LIMITS[key]}
          value={draft[key] ?? ''}
          aria-describedby={key === 'details' ? `${id}-details-hint` : undefined}
          className="min-h-0 resize-y"
          onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
        />
      </label>
    )
  }

  async function commit(clear: boolean) {
    if (saving || (!clear && !valid)) return
    setSaving(true)
    const store = useStocksStore.getState()
    try {
      if (clear) await store.deleteThesis(path)
      else {
        await store.saveThesis(path, {
          coreLogic: draft.coreLogic.replace(/\n+/g, ' '),
          keyDivergence: draft.keyDivergence?.replace(/\n+/g, ' '),
          invalidation: draft.invalidation?.replace(/\n+/g, ' '),
          details: draft.details,
          timeline: timeline.map(({ date, summary }) => ({ date, summary })),
        })
      }
      toast(t(clear ? 'stock.thesis.deleted' : 'stock.thesis.saved'), undefined, {
        tone: 'success',
      })
      if (useStocksStore.getState().thesisDialogPath === path) close()
    } catch (error) {
      toast(t(clear ? 'stock.thesis.deleteFailed' : 'stock.thesis.saveFailed'), undefined, {
        tone: 'warning',
        description: errorMessage(error),
      })
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void commit(false)
  }

  function updateEntry(rowId: string, patch: Partial<StockThesisTimelineEntry>) {
    setTimeline((current) =>
      current.map((entry) => (entry.id === rowId ? { ...entry, ...patch } : entry)),
    )
  }

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-128">
      <DialogHeader>
        <DialogTitle>{t('stock.thesis.title')}</DialogTitle>
        <DialogDescription>{name}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229))
            event.preventDefault()
        }}
      >
        {field('coreLogic', 3)}
        {field('keyDivergence', 2)}
        {field('invalidation', 2)}
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-1 text-small">{t('stock.thesis.fields.timeline')}</legend>
          {timeline.map(({ id: rowId, date, summary }) => (
            <div
              key={rowId}
              className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-1.5"
            >
              <Input
                type="date"
                required
                aria-label={t('stock.thesis.fields.entryDate')}
                value={date}
                onChange={(event) => updateEntry(rowId, { date: event.target.value })}
              />
              <Input
                required
                aria-label={t('stock.thesis.fields.entrySummary')}
                placeholder={t('stock.thesis.fields.entrySummary')}
                maxLength={THESIS_TEXT_LIMITS.entrySummary}
                value={summary}
                onChange={(event) => updateEntry(rowId, { summary: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('stock.thesis.removeEntry')}
                title={t('stock.thesis.removeEntry')}
                onClick={() =>
                  setTimeline((current) => current.filter((entry) => entry.id !== rowId))
                }
              >
                <Glyph icon={Cancel01Icon} size={12} />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="justify-self-start"
            disabled={timeline.length >= MAX_THESIS_TIMELINE_ITEMS}
            onClick={() =>
              setTimeline([
                ...timeline,
                { id: crypto.randomUUID(), date: todayTradeDate(), summary: '' },
              ])
            }
          >
            <Glyph icon={PlusSignIcon} size={12} />
            {t('stock.thesis.addEntry')}
          </Button>
        </fieldset>
        <div className="grid gap-1">
          {field('details', 4)}
          <p id={`${id}-details-hint`} className="text-caption text-tertiary">
            {t('stock.thesis.detailsHint')}
          </p>
        </div>
        <div className="grid gap-1 border-t border-subtle pt-2 text-caption text-tertiary">
          <p>{t('stock.thesis.exportNotice')}</p>
          {existing && (
            <p>
              {t('stock.thesis.updated', {
                date: new Date(existing.updatedAt).toLocaleString(i18n.resolvedLanguage, {
                  timeZone: 'Asia/Shanghai',
                }),
                author: t(`stock.thesis.author.${existing.updatedBy}`),
              })}
            </p>
          )}
        </div>
        <DialogFooter>
          {existing && (
            <Button
              type="button"
              variant="ghost"
              className="text-(--danger) sm:mr-auto"
              disabled={saving}
              onClick={() => void commit(true)}
            >
              {t('stock.thesis.clear')}
            </Button>
          )}
          <Button type="button" variant="ghost" disabled={saving} onClick={close}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !valid}>
            {t(saving ? 'stock.saving' : 'stock.thesis.save')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
