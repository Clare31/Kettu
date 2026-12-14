import { useId, useState, type FormEvent } from 'react'
import { Notebook01Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  isValidTradeDate,
  isAshareTradingDay,
  nextTradeDateInfo,
  parseStockTradePlan,
  type StockProjectMeta,
  type StockTradePlan,
  type StockTradePlanInput,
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
import { cn } from '@renderer/lib/utils'
import { stockDisplayName, useStocksStore } from '@renderer/stores/stocks'

export function StockPlanTrigger({ path }: { path: string }) {
  const { t } = useTranslation('sidebar')
  const exists = useStocksStore((state) => Boolean(state.planByPath[path]))
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={t(exists ? 'stock.plan.edit' : 'stock.plan.add')}
      title={t(exists ? 'stock.plan.edit' : 'stock.plan.add')}
      className={cn('kettu-stock-plan-btn', exists && 'kettu-stock-plan-btn--active')}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        useStocksStore.getState().openPlanDialog(path)
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          useStocksStore.getState().openPlanDialog(path)
        }
      }}
    >
      <Glyph icon={Notebook01Icon} size={14} />
    </span>
  )
}

export function StockPlanDialog() {
  const path = useStocksStore((state) => state.planDialogPath)
  const meta = useStocksStore((state) => (path ? state.metaByPath[path] : undefined))
  const plan = useStocksStore((state) => (path ? state.planByPath[path] : undefined))
  const close = useStocksStore((state) => state.closePlanDialog)
  return (
    <Dialog
      open={Boolean(path && meta)}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      {path && meta && (
        <PlanForm key={path} path={path} meta={meta} existing={plan} close={close} />
      )}
    </Dialog>
  )
}

function PlanForm({
  path,
  meta,
  existing,
  close,
}: {
  path: string
  meta: StockProjectMeta
  existing?: StockTradePlan
  close: () => void
}) {
  const { t } = useTranslation(['sidebar', 'common'])
  const id = useId()
  const [target] = useState(() => nextTradeDateInfo())
  const [draft, setDraft] = useState<StockTradePlanInput>(() => ({
    tradeDate: existing?.tradeDate ?? (target.confirmed ? target.date : ''),
    buyTrigger: existing?.buyTrigger ?? '',
    stopLossTrigger: existing?.stopLossTrigger ?? '',
    supportLevel: existing?.supportLevel ?? '',
    resistanceLevel: existing?.resistanceLevel ?? '',
    positionLimit: existing?.positionLimit ?? '',
    invalidation: existing?.invalidation ?? '',
    notes: existing?.notes ?? '',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trading = isAshareTradingDay(draft.tradeDate)
  const hint =
    trading === false
      ? 'stock.plan.closed'
      : trading === null &&
          (isValidTradeDate(draft.tradeDate) || (!draft.tradeDate && !target.confirmed))
        ? 'stock.plan.unconfirmed'
        : null
  const valid =
    isValidTradeDate(draft.tradeDate) &&
    trading !== false &&
    Boolean(draft.buyTrigger.trim() || draft.stopLossTrigger.trim())
  function field(key: keyof StockTradePlanInput, multiline = false, limit = 80) {
    const props = {
      id: `${id}-${key}`,
      value: draft[key] ?? '',
      maxLength: limit,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft((state) => ({ ...state, [key]: event.target.value })),
    }
    return (
      <label className="grid gap-1 text-small" htmlFor={props.id}>
        {t(`stock.plan.fields.${key}`)}
        {multiline ? (
          <Textarea {...props} rows={2} className="min-h-0 resize-y" />
        ) : (
          <Input {...props} />
        )}
      </label>
    )
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    setError(null)
    try {
      parseStockTradePlan({ ...draft, version: 1, updatedAt: Date.now() })
      await useStocksStore.getState().savePlan(path, draft)
      toast(t('stock.plan.saved'), undefined, { tone: 'success' })
      close()
    } catch (error) {
      setError(errorMessage(error))
      setSaving(false)
    }
  }
  async function remove() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await useStocksStore.getState().deletePlan(path)
      toast(t('stock.plan.deleted'), undefined, { tone: 'success' })
      close()
    } catch (error) {
      setError(errorMessage(error))
      setSaving(false)
    }
  }
  return (
    <DialogContent className="sm:max-w-128 max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{t('stock.plan.title')}</DialogTitle>
        <DialogDescription>{stockDisplayName(meta)}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229))
            event.preventDefault()
        }}
      >
        <label className="grid gap-1 text-small" htmlFor={`${id}-tradeDate`}>
          {t('stock.plan.fields.tradeDate')}
          <Input
            id={`${id}-tradeDate`}
            type="date"
            aria-invalid={trading === false}
            aria-describedby={hint ? `${id}-hint` : undefined}
            value={draft.tradeDate}
            onChange={(event) => setDraft((state) => ({ ...state, tradeDate: event.target.value }))}
          />
        </label>
        {hint && (
          <p
            role="status"
            id={`${id}-hint`}
            className={cn('text-small', trading === false ? 'text-(--danger)' : 'text-secondary')}
          >
            {t(hint)}
          </p>
        )}
        {field('buyTrigger', true, 400)}
        {field('stopLossTrigger', true, 400)}
        <div className="grid grid-cols-2 gap-3">
          {field('supportLevel')}
          {field('resistanceLevel')}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field('positionLimit')}
          {field('invalidation', false, 400)}
        </div>
        {field('notes', true, 1_500)}
        {error && (
          <p role="alert" className="text-small text-(--danger)">
            {error}
          </p>
        )}
        <DialogFooter>
          {existing && (
            <Button
              type="button"
              variant="ghost"
              className="sm:mr-auto text-(--danger)"
              disabled={saving}
              onClick={() => void remove()}
            >
              {t('stock.plan.clear')}
            </Button>
          )}
          <Button type="button" variant="ghost" disabled={saving} onClick={close}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" disabled={saving || !valid}>
            {t(saving ? 'stock.saving' : 'stock.plan.save')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
