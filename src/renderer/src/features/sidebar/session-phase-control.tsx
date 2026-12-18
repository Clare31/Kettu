import { useState } from 'react'
import { Calendar03Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { SessionSummary } from '@shared/agent-host'
import {
  formatShortTradeDate,
  inferBeijingSessionPhase,
  isStockSessionPhase,
  STOCK_SESSION_PHASES,
} from '@shared/ashare-stocks'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { Glyph } from '@renderer/features/shell/glyph'
import { sessionTradeDate, useStocksStore } from '@renderer/stores/stocks'
import { SessionDateDialog } from './session-date-dialog'

export function SessionPhaseControl({
  summary,
  compact = false,
  iconOnly = false,
}: {
  summary: SessionSummary
  compact?: boolean
  iconOnly?: boolean
}) {
  const { t } = useTranslation('sidebar')
  const stored = useStocksStore((state) => state.sessionDates[summary.id])
  const [dateOpen, setDateOpen] = useState(false)
  const date = stored?.tradeDate ?? sessionTradeDate({}, summary)
  const phase = stored?.phase ?? inferBeijingSessionPhase(new Date(summary.createdAt))
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          nativeButton={false}
          render={
            <span
              role="button"
              tabIndex={0}
              className="kettu-session-phase-tag"
              aria-label={
                t('stock.sessionDate.title') + ' · ' + date + ' · ' + t(`stock.phase.${phase}`)
              }
              title={date + ' · ' + t(`stock.phase.${phase}`)}
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            />
          }
        >
          {iconOnly ? (
            <Glyph icon={Calendar03Icon} size={12} />
          ) : (
            <span className="truncate">
              {!compact && formatShortTradeDate(date) + ' · '}
              {t(`stock.phase.${phase}`)}
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent onClick={(event) => event.stopPropagation()}>
          <DropdownMenuGroup>
            <DropdownMenuRadioGroup
              value={phase}
              onValueChange={(value) => {
                if (isStockSessionPhase(value))
                  useStocksStore
                    .getState()
                    .setSessionDate(summary.id, { tradeDate: date, phase: value })
              }}
            >
              {STOCK_SESSION_PHASES.filter((value) => value !== 'event').map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(`stock.phase.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setDateOpen(true)}>
            <Glyph icon={Calendar03Icon} />
            {t('stock.sessionDate.edit')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dateOpen && <SessionDateDialog summary={summary} onClose={() => setDateOpen(false)} />}
    </>
  )
}
