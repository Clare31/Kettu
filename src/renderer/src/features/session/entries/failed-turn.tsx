import { useState } from 'react'
import { Clock01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'
import { failedTurnRetryContent, isLatestLimitContinueNotice } from '@shared/thread'
import { retryTurn } from '@renderer/app/actions'
import { Button } from '@renderer/components/ui/button'
import { toast } from '@renderer/components/ui/toast'
import { limitPhrase, resetTime } from '@renderer/lib/format'
import { errorMessage, host } from '@renderer/lib/host'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useThreadsStore } from '@renderer/stores/threads'
import { FailedActions } from '../session-states'

/**
 * Retry and Report a problem under the notice of a failed turn, while it ends the latest turn and
 * the session is free. Retry sends the turn's message again under its own entry (or continues in
 * place when the loaded page was cut after the turn's opening prompt).
 */
export function FailedTurnActions({
  sessionId,
  entryId,
}: {
  sessionId: string
  entryId: string
  /** What the report carries as the error. */
  error: string
}) {
  const content = useThreadsStore((s) => failedTurnRetryContent(s.replicas[sessionId], entryId))
  const [retrying, setRetrying] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const { t } = useTranslation('composer')
  const progress = useThreadsStore((s) => {
    const thread = s.replicas[sessionId]?.state
    if (!content || !thread) return null
    let partial = false
    for (let i = thread.order.length - 1; i >= 0; i--) {
      const item = thread.byId[thread.order[i]!]
      if (item?.kind === 'user') break
      if (item?.kind === 'tool') return 'tool'
      if (item?.kind === 'agent' && item.markdown.trim()) partial = true
    }
    return partial ? 'partial' : null
  })
  if (!content) return null
  const retry = (resume = false) => {
    if (retrying || (!resume && progress === 'tool' && !window.confirm(t('confirmWrite')))) return
    setRetrying(true)
    setFailed(null)
    // Held after a success: the actions go once the turn that starts reaches the replica.
    const detail: { id: string; resume: boolean; request?: Promise<void> } = {
      id: sessionId,
      resume,
    }
    window.dispatchEvent(new CustomEvent('kettu-recover-turn', { detail }))
    const request =
      detail.request ??
      (resume
        ? host('sessions.retry', { sessionId, resumePartial: true })
        : retryTurn(sessionId, content))
    request.catch((e: unknown) => {
      setFailed(errorMessage(e))
      setRetrying(false)
    })
  }
  return (
    <>
      <div className="col-start-2 mt-2 flex flex-wrap items-center gap-1">
        <FailedActions onRetry={() => retry()} retrying={retrying} />
        {progress && (
          <Button variant="quiet" size="xs" disabled={retrying} onClick={() => retry(true)}>
            {t('resumePartial')}
          </Button>
        )}
        <Button
          variant="quiet"
          size="xs"
          disabled={retrying}
          onClick={() =>
            window.dispatchEvent(new CustomEvent('kettu-recover-model', { detail: sessionId }))
          }
        >
          {t('chooseOther')}
        </Button>
      </div>
      {failed && <p className="col-start-2 mt-1 text-small text-danger">{failed}</p>}
    </>
  )
}

/**
 * Under the notice of a turn that a used-up plan window stopped: when Kettu sends the session a
 * message to carry on, or that the user stopped it. Only the thread's last error notice shows it.
 */
export function LimitContinueLine({ sessionId, entryId }: { sessionId: string; entryId: string }) {
  const { t } = useTranslation('session')
  const lastTurn = useSessionsStore((s) => s.byId[sessionId]?.lastTurn)
  const latest = useThreadsStore((s) =>
    isLatestLimitContinueNotice(s.replicas[sessionId]?.state, entryId),
  )
  const [stopping, setStopping] = useState(false)
  const at = lastTurn?.reason === 'limit' ? lastTurn.continuesAt : undefined
  if (!latest || at === undefined) return null
  const limit = lastTurn?.limit ? limitPhrase(lastTurn.limit) : ''
  const stop = (): void => {
    setStopping(true)
    host('sessions.cancelContinue', { sessionId })
      .catch(() => toast(t('continueLimit.cancelFailed')))
      .finally(() => setStopping(false))
  }
  return (
    <div className="ks-settings-line col-start-2 mt-1" data-selectable="">
      <HugeiconsIcon icon={Clock01Icon} strokeWidth={1.9} aria-hidden className="size-3 shrink-0" />
      {typeof at === 'number' ? (
        <>
          <span className="min-w-0 truncate">
            {t('continueLimit.planned', { time: resetTime(at), limit })}
          </span>
          <Button variant="quiet" size="xs" disabled={stopping} onClick={stop}>
            {t('continueLimit.cancel')}
          </Button>
        </>
      ) : (
        <span className="min-w-0 truncate">{t('continueLimit.off')}</span>
      )}
    </div>
  )
}
