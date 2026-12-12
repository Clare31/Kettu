import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { QuitRequest } from '@shared/ipc'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@renderer/components/ui/alert-dialog'
import { Button } from '@renderer/components/ui/button'
import { RunningWorkList } from './running-work'

export interface QuitConfirmViewProps {
  request: QuitRequest | null
  remote: boolean
  now: number
  keepRef: RefObject<HTMLButtonElement | null>
  waitRef: RefObject<HTMLButtonElement | null>
  onAnswer: (value: boolean | 'background' | 'when-idle') => void
}

export function QuitConfirmView({
  request,
  remote,
  now,
  keepRef,
  waitRef,
  onAnswer,
}: QuitConfirmViewProps) {
  const { t } = useTranslation(['updates', 'common'])
  const reason = request?.reason ?? 'quit'
  const restarts = reason === 'update' || reason === 'restart'
  const sessions = request?.sessions ?? []
  const terminals = request?.terminals ?? []
  const busy = sessions.length + terminals.length > 0
  const keepRunning = !!request?.keepRunning
  const whenIdle = !!request?.whenIdle
  const notWaited =
    terminals.length > 0 ||
    sessions.some((s) => s.turnStartedAt === null && (s.background?.subagents.length ?? 0) === 0)
  const title =
    reason === 'update'
      ? t('quit.titleUpdate')
      : reason === 'restart'
        ? t('quit.titleRestart')
        : reason === 'close'
          ? t('quit.titleClose')
          : busy
            ? sessions.length > 0
              ? t('quit.sessionsRunning', { count: sessions.length })
              : t('quit.terminalsRunning', { count: terminals.length })
            : t('quit.titleQuit')
  return (
    <AlertDialog open={request !== null} onOpenChange={(next) => !next && onAnswer(false)}>
      <AlertDialogContent
        initialFocus={keepRunning ? keepRef : whenIdle ? waitRef : true}
        className="flex flex-col gap-0 overflow-hidden px-0 pt-5 pb-4.5 data-[size=default]:sm:max-w-[440px]"
      >
        <AlertDialogHeader className="shrink-0 px-5.5">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {!keepRunning && busy && (
            <AlertDialogDescription>
              {whenIdle
                ? t('quit.stillWorking')
                : restarts
                  ? t('quit.stopsUpdate')
                  : t('quit.stopsQuit')}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        {(busy || keepRunning) && (
          <div
            data-slot="quit-confirm-body"
            className="mt-3.5 min-h-0 flex-1 overflow-y-auto px-5.5"
          >
            {busy && (
              <RunningWorkList
                sessions={sessions}
                terminals={terminals}
                now={now}
                className="mt-0"
              />
            )}
            {keepRunning ? (
              <AlertDialogDescription className="mt-3 text-control leading-normal text-secondary">
                {remote ? t('quit.keepRunningRemote') : t('quit.keepRunning')}
              </AlertDialogDescription>
            ) : (
              busy && (
                <p className="mt-3 text-control leading-normal text-secondary">
                  {whenIdle
                    ? `${t('quit.waitHint')}${notWaited ? t('quit.notWaited') : ''}`
                    : restarts
                      ? t('quit.comeBackUpdate')
                      : t('quit.comeBackQuit')}
                </p>
              )
            )}
          </div>
        )}
        <AlertDialogFooter className="mt-4.5 shrink-0 items-center px-5.5">
          <AlertDialogCancel variant="ghost" onClick={() => onAnswer(false)}>
            {t('common:actions.cancel')}
          </AlertDialogCancel>
          <span aria-hidden className="hidden flex-1 sm:block" />
          {keepRunning ? (
            <>
              <Button variant="outline" size="dialog" onClick={() => onAnswer(true)}>
                {t('quit.stopAndQuit')}
              </Button>
              <AlertDialogAction ref={keepRef} onClick={() => onAnswer('background')}>
                {t('quit.keepRunningAction')}
              </AlertDialogAction>
            </>
          ) : whenIdle ? (
            <>
              <Button variant="outline" size="dialog" onClick={() => onAnswer(true)}>
                {t('quit.restartNow')}
              </Button>
              <AlertDialogAction ref={waitRef} onClick={() => onAnswer('when-idle')}>
                {t('quit.restartWhenIdle')}
              </AlertDialogAction>
            </>
          ) : (
            <AlertDialogAction onClick={() => onAnswer(true)}>
              {restarts ? t('quit.restart') : t('quit.quit')}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function QuitConfirm() {
  const [request, setRequest] = useState<QuitRequest | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const keep = useRef<HTMLButtonElement>(null)
  const wait = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const offAsk = window.kettu.app.onConfirmQuit((next) => {
      setNow(Date.now())
      setRequest(next)
    })
    const offResolved = window.kettu.app.onConfirmQuitResolved((id) => {
      setRequest((current) => (current?.id === id ? null : current))
    })
    return () => {
      offAsk()
      offResolved()
    }
  }, [])
  const open = request !== null
  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [open])
  const answer = (value: boolean | 'background' | 'when-idle') => {
    if (!request) return
    void window.kettu.app.respondQuit(request.id, value)
    setRequest(null)
  }
  return (
    <QuitConfirmView
      request={request}
      remote={false}
      now={now}
      keepRef={keep}
      waitRef={wait}
      onAnswer={answer}
    />
  )
}
