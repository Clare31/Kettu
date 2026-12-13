import { memo, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { activeBrowserControl } from '@shared/browser'
import { useTokenUnit } from '@renderer/hooks/use-token-unit'
import { duration, tokens } from '@renderer/lib/format'
import { isPageHidden, subscribePageVisibility } from '@renderer/lib/page-visibility'
import { cn } from '@renderer/lib/utils'
import { useBrowserStore } from '@renderer/stores/browser'
import { useThreadsStore } from '@renderer/stores/threads'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useStocksStore } from '@renderer/stores/stocks'
import { TurnDots } from './turn-dots'
import { askedStep, turnPhase, turnTokens, writingId } from './turn-phase'

/** The time since `since` in whole seconds, ticking on its own so nothing around it re-renders. */
export function TurnClock({ since }: { since: number }) {
  useTranslation()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const stop = () => {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    }
    // Just past each whole second, so a timer that fires late never skips one.
    const schedule = () => {
      if (isPageHidden()) return
      const delay = 1000 - (Math.max(0, Date.now() - since) % 1000) + 5
      timer = setTimeout(() => {
        timer = null
        setNow(Date.now())
        schedule()
      }, delay)
    }
    const unsubVisibility = subscribePageVisibility((hidden) => {
      if (hidden) {
        stop()
      } else {
        setNow(Date.now())
        stop()
        schedule()
      }
    })
    schedule()
    return () => {
      stop()
      unsubVisibility()
    }
  }, [since])
  const elapsed = Math.max(0, now - since)
  return <span className="tabular">{duration(elapsed - (elapsed % 1000))}</span>
}

/**
 * The running turn's status, the thread's last line at the left, where the reply will start: how
 * long it has run, its tokens and its phase, with the attention dot in place of the running dots
 * while it waits for you: to answer, to do a step it asked for, or to hand back the page or the
 * app you took over. While the agent writes a message, that message's own label carries the
 * turn, so this line steps aside: two turn marks never show at once.
 */
export const TurnStatus = memo(function TurnStatus({
  sessionId,
  afterSent,
}: {
  sessionId: string
  afterSent: boolean
}) {
  const { t } = useTranslation(['session', 'control'])
  const tokenUnit = useTokenUnit()
  const projectPath = useSessionsStore((s) => s.byId[sessionId]?.projectPath ?? null)
  const isStockSession = useStocksStore((s) =>
    projectPath ? Boolean(s.metaByPath[projectPath]) : false,
  )
  const startedAt = useThreadsStore(
    (s) => s.replicas[sessionId]?.state?.session.turnStartedAt ?? null,
  )
  const added = useThreadsStore((s) => turnTokens(s.replicas[sessionId]?.state?.session))
  const { phase, count } = useThreadsStore(
    useShallow((s) => turnPhase(s.replicas[sessionId]?.state)),
  )
  const writing = useThreadsStore((s) => writingId(s.replicas[sessionId]?.state) !== null)
  const asked = useThreadsStore((s) => askedStep(s.replicas[sessionId]?.state))
  // The session's page on this computer: the user holds it, or a call of the agent's acts on it.
  const page = useBrowserStore((s) => {
    const control = activeBrowserControl(s.bySession[sessionId])
    if (control?.kind === 'you') return 'you'
    return control?.kind === 'agent' && control.acting ? 'using' : null
  })
  const waiting = phase === 'approval' || phase === 'question' || asked !== null || page === 'you'
  // While an agent message carries the turn's writing indicator (or whenever the phase is writing
  // without a user-hold prompt taking precedence), step aside so only AIAnswer renders Writing.
  if (!waiting && (writing || phase === 'writing')) return null
  const separator = <i aria-hidden>·</i>
  const text = asked
    ? t(`control:status.asks.${asked}`)
    : page === 'you'
      ? t('control:status.you.tab')
      : page === 'using'
        ? t('control:status.using.browser')
        : isStockSession &&
            !waiting &&
            ['thinking', 'running', 'tools', 'reading', 'searching', 'editing'].includes(phase)
          ? t(`tradingProcess.turn.${phase}` as 'tradingProcess.turn.thinking')
          : t(`thread.phase.${phase}`, { count })
  return (
    <div role="status" className="ks-status" data-after-sent={afterSent ? '' : undefined}>
      {waiting ? <span aria-hidden className="ks-status__attn" /> : <TurnDots phase={phase} />}
      {/* Only the phase is announced; the clock and the count change too often to read out. */}
      {startedAt !== null && (
        <>
          <span aria-live="off">
            <TurnClock since={startedAt} />
          </span>
          {separator}
        </>
      )}
      {added !== null && (
        <>
          <span aria-live="off" className="tabular">
            {t('thread.tokens', { count: added, tokens: tokens(added, tokenUnit) })}
          </span>
          {separator}
        </>
      )}
      <span
        key={asked ?? page ?? phase}
        className={cn(
          'ks-status__label min-w-0 animate-in truncate animation-duration-(--duration-base) fade-in slide-in-from-bottom-1',
          !waiting && 'ks-status__label--shimmer',
        )}
        data-text={!waiting ? text : undefined}
      >
        {text}
        {!waiting && <span className="ks-status__glint" aria-hidden="true" data-text={text} />}
      </span>
    </div>
  )
})
