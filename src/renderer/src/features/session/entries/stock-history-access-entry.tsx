import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  Cancel01Icon,
  Clock01Icon,
  Search01Icon,
  Shield01Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { STOCK_SESSION_PHASES, type StockSessionPhase } from '@shared/ashare-stocks'
import type { StockHistoryCandidate, StockHistoryDecision } from '@shared/thread'
import { Button } from '@renderer/components/ui/button'
import { Glyph } from '@renderer/features/shell/glyph'
import { errorMessage, host } from '@renderer/lib/host'
import { cn } from '@renderer/lib/utils'
import { useEntry, useEntryAnimation } from '../use-thread'

function phaseLabel(t: TFunction<'session'>, phase: StockSessionPhase | undefined): string {
  if (!phase) return ''
  return t(`stockHistoryAccess.phase.${phase}`)
}

function summarizeQuery(
  t: TFunction<'session'>,
  query: { stock?: string; tradeDate?: string; phase?: StockSessionPhase; sessionId?: string },
): string {
  const parts: string[] = []
  if (query.stock) parts.push(query.stock)
  if (query.tradeDate) parts.push(query.tradeDate)
  if (query.phase) parts.push(phaseLabel(t, query.phase))
  if (query.sessionId) parts.push(query.sessionId)
  return parts.join(' · ')
}

export const StockHistoryAccessEntry = memo(function StockHistoryAccessEntry({
  sessionId,
  entryId,
}: {
  sessionId: string
  entryId: string
}) {
  const { t } = useTranslation('session')
  const entry = useEntry(sessionId, entryId, 'stock_history_access')
  const animation = useEntryAnimation(sessionId, entryId)

  const [localCandidates, setLocalCandidates] = useState<StockHistoryCandidate[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)

  const [stockFilter, setStockFilter] = useState<string | null>(null)
  const [dateFilter, setDateFilter] = useState<string | null>(null)
  const [phaseFilter, setPhaseFilter] = useState<StockSessionPhase | '' | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const radioRefs = useRef<(HTMLButtonElement | null)[]>([])

  const effectiveStockFilter = stockFilter ?? entry?.query.stock ?? ''
  const effectiveDateFilter = dateFilter ?? entry?.query.tradeDate ?? ''
  const effectivePhaseFilter = phaseFilter ?? entry?.query.phase ?? ''

  const candidates = useMemo(
    () => localCandidates ?? entry?.candidates ?? [],
    [localCandidates, entry?.candidates],
  )
  const isSingle = candidates.length === 1
  const isMulti = candidates.length > 1
  const isZero = candidates.length === 0
  const effectiveTargetId = isSingle ? candidates[0]!.sessionId : selectedId
  const canAllow = !isZero && Boolean(effectiveTargetId) && !busy

  const handleAnswer = useCallback(
    async (decision: StockHistoryDecision) => {
      if (!entry || busy) return
      if (decision !== 'deny' && !effectiveTargetId) {
        setError(t('stockHistoryAccess.error.selectRequired'))
        return
      }
      setBusy(true)
      setError(null)
      try {
        await host('sessions.answerStockHistory', {
          sessionId,
          entryId: entry.id,
          decision,
          ...(decision !== 'deny' && effectiveTargetId
            ? { targetSessionId: effectiveTargetId }
            : {}),
        })
      } catch (err) {
        setError(errorMessage(err) || t('stockHistoryAccess.error.failed'))
      } finally {
        setBusy(false)
      }
    },
    [busy, effectiveTargetId, entry, sessionId, t],
  )

  const handleRevoke = useCallback(async () => {
    if (!entry || busy) return
    setBusy(true)
    setError(null)
    try {
      await host('sessions.revokeStockHistory', {
        sessionId,
        entryId: entry.id,
        ...(entry.selectedSessionId ? { targetSessionId: entry.selectedSessionId } : {}),
      })
    } catch (err) {
      setError(errorMessage(err) || t('stockHistoryAccess.error.failed'))
    } finally {
      setBusy(false)
    }
  }, [busy, entry, sessionId, t])

  const handleSearch = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      if (searching) return
      setSearching(true)
      setSearchError(null)
      setSelectedId(null)
      try {
        const found = await host('sessions.searchStockHistoryCandidates', {
          sessionId,
          query: {
            ...(effectiveStockFilter.trim() ? { stock: effectiveStockFilter.trim() } : {}),
            ...(effectiveDateFilter.trim() ? { tradeDate: effectiveDateFilter.trim() } : {}),
            ...(effectivePhaseFilter ? { phase: effectivePhaseFilter } : {}),
          },
        })
        setLocalCandidates(found)
      } catch (err) {
        setSearchError(errorMessage(err) || t('stockHistoryAccess.filter.searchFailed'))
      } finally {
        setSearching(false)
      }
    },
    [effectiveDateFilter, effectivePhaseFilter, effectiveStockFilter, searching, sessionId, t],
  )

  const handleRadioKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      const count = candidates.length
      if (count === 0) return
      let next = -1
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % count
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
        next = (index - 1 + count) % count
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = count - 1
      else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        setSelectedId(candidates[index]!.sessionId)
        setError(null)
        return
      }
      if (next >= 0) {
        event.preventDefault()
        setSelectedId(candidates[next]!.sessionId)
        setError(null)
        radioRefs.current[next]?.focus()
      }
    },
    [candidates],
  )

  if (!entry) return null

  const querySummary = summarizeQuery(t, entry.query)
  const selectedCandidate = entry.selectedSessionId
    ? (candidates.find((c) => c.sessionId === entry.selectedSessionId) ??
      entry.candidates.find((c) => c.sessionId === entry.selectedSessionId) ??
      null)
    : null

  if (entry.decision !== null) {
    const decision = entry.decision
    const isRevoked = entry.revoked === true
    const statusKey = isRevoked ? 'revoked' : decision === 'no_match' ? 'noMatch' : decision
    const allowed = !isRevoked && (decision === 'once' || decision === 'session')
    const canRevoke = decision === 'session' && !isRevoked

    return (
      <div
        data-entry-id={entry.id}
        className={cn(
          'rounded-xl border border-border bg-card/80 px-3.5 py-2.5 text-xs text-foreground',
          animation,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Glyph
              icon={allowed ? Tick02Icon : isRevoked ? Shield01Icon : Cancel01Icon}
              size={14}
              className={cn(
                'shrink-0',
                allowed
                  ? 'text-primary'
                  : isRevoked
                    ? 'text-muted-foreground'
                    : 'text-muted-foreground',
              )}
            />
            <span className="font-medium">{t(`stockHistoryAccess.status.${statusKey}`)}</span>
            {selectedCandidate ? (
              <span className="truncate text-muted-foreground">
                · {selectedCandidate.title} ({selectedCandidate.tradeDate}
                {selectedCandidate.phase ? ` ${phaseLabel(t, selectedCandidate.phase)}` : ''})
              </span>
            ) : querySummary ? (
              <span className="truncate text-muted-foreground">· {querySummary}</span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {canRevoke ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={busy}
                onClick={() => void handleRevoke()}
              >
                {t('stockHistoryAccess.actions.revoke')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setExpanded((prev) => !prev)}
            >
              {t(expanded ? 'stockHistoryAccess.details.hide' : 'stockHistoryAccess.details.show')}
            </Button>
          </div>
        </div>

        {isRevoked ? (
          <div className="mt-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
            {entry.revokedReason ? (
              <span className="font-medium text-foreground">
                {t(`stockHistoryAccess.revokedReason.${entry.revokedReason}`)} ·{' '}
              </span>
            ) : null}
            {t('stockHistoryAccess.revokedNote')}
          </div>
        ) : null}

        {error ? <p className="mt-1.5 text-[11px] text-destructive">{error}</p> : null}

        {expanded ? (
          <div className="mt-2 space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
            {querySummary ? (
              <div>{t('stockHistoryAccess.querySummary', { summary: querySummary })}</div>
            ) : null}
            {entry.query.reason ? (
              <div>
                {t('stockHistoryAccess.reasonLabel')}: {entry.query.reason}
              </div>
            ) : null}
            {selectedCandidate ? (
              <div>
                {selectedCandidate.stockLabel} · {selectedCandidate.tradeDate}
                {selectedCandidate.phase ? ` ${phaseLabel(t, selectedCandidate.phase)}` : ''}
                {selectedCandidate.turnCount > 0
                  ? ` · ${t('stockHistoryAccess.turns', { count: selectedCandidate.turnCount })}`
                  : ''}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div
      data-entry-id={entry.id}
      className={cn(
        'rounded-xl border border-border bg-card p-3.5 text-foreground shadow-sm',
        animation,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Glyph icon={Clock01Icon} size={13} className="shrink-0 text-primary" />
            <span>{t('stockHistoryAccess.badge')}</span>
          </div>
          <h4 className="text-sm font-semibold leading-snug">{t('stockHistoryAccess.title')}</h4>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('stockHistoryAccess.subtitle')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
          <Glyph icon={Clock01Icon} size={12} />
          <span>{t('stockHistoryAccess.querySummary', { summary: querySummary || '-' })}</span>
        </div>
      </div>

      {entry.query.reason ? (
        <div className="mt-2.5 rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {t('stockHistoryAccess.reasonLabel')}:{' '}
          </span>
          {entry.query.reason}
        </div>
      ) : null}

      <div className="mt-3 space-y-2">
        {isSingle ? (
          <>
            <p className="text-xs text-muted-foreground">{t('stockHistoryAccess.singleHint')}</p>
            <CandidateView candidate={candidates[0]!} t={t} selected />
          </>
        ) : null}

        {isMulti ? (
          <>
            <p className="text-xs text-muted-foreground">
              {t('stockHistoryAccess.multiHint', { count: candidates.length })}
            </p>
            <div
              role="radiogroup"
              aria-label={t('stockHistoryAccess.selectPrompt')}
              className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5"
            >
              {candidates.map((candidate, index) => {
                const checked = selectedId === candidate.sessionId
                const tabbable = checked || (selectedId === null && index === 0)
                return (
                  <button
                    key={candidate.sessionId}
                    ref={(el) => {
                      radioRefs.current[index] = el
                    }}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={tabbable ? 0 : -1}
                    onClick={() => {
                      setSelectedId(candidate.sessionId)
                      setError(null)
                    }}
                    onKeyDown={(event) => handleRadioKeyDown(event, index)}
                    className={cn(
                      'w-full rounded-lg border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      checked
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background hover:bg-muted/40',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        aria-hidden
                        className={cn(
                          'mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-full border',
                          checked ? 'border-primary bg-primary' : 'border-muted-foreground/50',
                        )}
                      >
                        {checked ? (
                          <span className="size-1.5 rounded-full bg-primary-foreground" />
                        ) : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <CandidateBody candidate={candidate} t={t} />
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        ) : null}

        {isZero ? (
          <div className="space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
            <p className="text-xs text-muted-foreground">{t('stockHistoryAccess.zeroHint')}</p>
            <form
              onSubmit={(event) => void handleSearch(event)}
              className="grid gap-2 sm:grid-cols-4"
            >
              <label className="space-y-1 text-[11px] text-muted-foreground sm:col-span-2">
                <span>{t('stockHistoryAccess.filter.stock')}</span>
                <input
                  type="text"
                  value={effectiveStockFilter}
                  onChange={(event) => setStockFilter(event.target.value)}
                  placeholder={t('stockHistoryAccess.filter.stockPlaceholder')}
                  className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span>{t('stockHistoryAccess.filter.tradeDate')}</span>
                <input
                  type="date"
                  value={effectiveDateFilter}
                  onChange={(event) => setDateFilter(event.target.value)}
                  className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span>{t('stockHistoryAccess.filter.phase')}</span>
                <select
                  value={effectivePhaseFilter}
                  onChange={(event) => setPhaseFilter(event.target.value as StockSessionPhase | '')}
                  className="h-7 w-full rounded-md border border-border bg-background px-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">{t('stockHistoryAccess.filter.phaseAll')}</option>
                  {STOCK_SESSION_PHASES.map((phase) => (
                    <option key={phase} value={phase}>
                      {phaseLabel(t, phase)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sm:col-span-4 flex items-center gap-2">
                <Button type="submit" variant="outline" size="xs" disabled={searching}>
                  <Glyph icon={Search01Icon} size={12} />
                  {t(
                    searching
                      ? 'stockHistoryAccess.filter.searching'
                      : 'stockHistoryAccess.filter.search',
                  )}
                </Button>
                {searchError ? (
                  <span className="text-[11px] text-destructive">{searchError}</span>
                ) : null}
              </div>
            </form>
          </div>
        ) : null}
      </div>

      <p className="mt-3 rounded-lg border border-border bg-muted/25 px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
        {t('stockHistoryAccess.notice')}
      </p>

      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ui-prc__btn--deny"
          disabled={busy}
          onClick={() => void handleAnswer('deny')}
        >
          {t('stockHistoryAccess.actions.deny')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!canAllow}
          onClick={() => void handleAnswer('once')}
        >
          {t('stockHistoryAccess.actions.once')}
        </Button>
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={!canAllow}
          onClick={() => void handleAnswer('session')}
        >
          {t('stockHistoryAccess.actions.session')}
        </Button>
      </div>
    </div>
  )
})

function CandidateView({
  candidate,
  t,
  selected,
}: {
  candidate: StockHistoryCandidate
  t: TFunction<'session'>
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-2.5',
        selected ? 'border-primary/50 bg-primary/5' : 'border-border bg-background',
      )}
    >
      <CandidateBody candidate={candidate} t={t} />
    </div>
  )
}

function CandidateBody({
  candidate,
  t,
}: {
  candidate: StockHistoryCandidate
  t: TFunction<'session'>
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="truncate text-xs font-medium text-foreground">{candidate.title}</span>
        {candidate.phase ? (
          <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            {phaseLabel(t, candidate.phase)}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        <span>{candidate.stockLabel}</span>
        <span>·</span>
        <span>{candidate.tradeDate}</span>
        {candidate.turnCount > 0 ? (
          <>
            <span>·</span>
            <span>{t('stockHistoryAccess.turns', { count: candidate.turnCount })}</span>
          </>
        ) : null}
      </div>
      {candidate.summary ? (
        <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
          {candidate.summary}
        </p>
      ) : null}
    </div>
  )
}
