import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SessionSummary } from '@shared/agent-host'
import {
  inferBeijingSessionPhase,
  isValidTradeDate,
  STOCK_SESSION_PHASES,
  type SessionDateMeta,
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
import { sessionTitle } from '@renderer/stores/sessions'
import { sessionTradeDate, useStocksStore } from '@renderer/stores/stocks'

export function SessionDateDialog({
  summary,
  onClose,
}: {
  summary: SessionSummary
  onClose: () => void
}) {
  const { t } = useTranslation(['sidebar', 'common'])
  const id = useId()
  const dates = useStocksStore.getState().sessionDates
  const [meta, setMeta] = useState<SessionDateMeta>(() => ({
    tradeDate: sessionTradeDate(dates, summary),
    phase: dates[summary.id]?.phase ?? inferBeijingSessionPhase(new Date(summary.createdAt)),
  }))
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('stock.sessionDate.title')}</DialogTitle>
          <DialogDescription className="truncate">{sessionTitle(summary)}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!isValidTradeDate(meta.tradeDate)) return
            useStocksStore.getState().setSessionDate(summary.id, meta)
            onClose()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229))
              event.preventDefault()
          }}
        >
          <label className="grid gap-1 text-small" htmlFor={id}>
            {t('stock.sessionDate.date')}
            <Input
              id={id}
              autoFocus
              type="date"
              value={meta.tradeDate}
              onChange={(event) =>
                setMeta((state) => ({ ...state, tradeDate: event.target.value }))
              }
            />
          </label>
          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label={t('stock.sessionDate.phase')}
          >
            {STOCK_SESSION_PHASES.filter((value) => value !== 'event').map((phase) => (
              <Button
                key={phase}
                type="button"
                size="xs"
                variant={meta.phase === phase ? 'secondary' : 'ghost'}
                aria-pressed={meta.phase === phase}
                onClick={() => setMeta((state) => ({ ...state, phase }))}
              >
                {t(`stock.phase.${phase}`)}
              </Button>
            ))}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={!isValidTradeDate(meta.tradeDate)}>
              {t('stock.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
