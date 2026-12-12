import { memo, useCallback, useEffect, useId, useMemo, type ReactNode } from 'react'
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  Cursor02Icon,
  Globe02Icon,
  Key01Icon,
  Layers01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Trans, useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { activeBrowserControl } from '@shared/browser'
import type { ControlAgent, ControlAsk } from '@shared/control'
import type { AgentId } from '@shared/thread'
import { useControlAgent } from '@renderer/components/control/use-control-agent'
import { usePane } from '@renderer/features/split/pane-context'
import { SWARM_ICON } from '@renderer/features/swarm/swarm-icon'
import { useSwarmContext } from '@renderer/features/swarm/use-swarm'
import '@renderer/features/swarm/swarm.css'
import { errorMessage } from '@renderer/lib/host'
import { isWeb } from '@renderer/lib/platform'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import { useSeconds } from '@renderer/lib/use-now'
import { openBotBrowser } from '@renderer/stores/bot-panel'
import { useBrowserStore } from '@renderer/stores/browser'
import { useProjectsStore } from '@renderer/stores/projects'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useThreadsStore } from '@renderer/stores/threads'
import {
  focusPane,
  isBotBoardPanel,
  shownPanel,
  toggleBoard,
  toggleSidePane,
  useViewStore,
} from '@renderer/stores/view'
import {
  buildDockEntries,
  formatBackgroundDisplay,
  selectScheduleHint,
  type BackgroundWork,
  type DockEntry,
  type DockSwarmInput,
  type ScheduleHint,
} from './live-dock-model'
import { TurnDots } from './turn-dots'

/**
 * Isolated second ticker mounted only while a single background timer needs live countdown updates,
 * keeping the rest of the dock free from per-second re-renders.
 */
function BackgroundCountdownRow({
  work,
  hint,
  onOpenBoard,
  item,
}: {
  work: BackgroundWork
  hint: ScheduleHint
  onOpenBoard?: () => void
  item?: boolean
}) {
  const { t } = useTranslation('session')
  const now = useSeconds()
  const display = formatBackgroundDisplay(t, work, hint, now)
  return (
    <BackgroundRowView
      headline={display.headline}
      hint={display.hint}
      openBoardLabel={t('stillRunning.openBoard')}
      onOpenBoard={onOpenBoard}
      item={item}
    />
  )
}

function BackgroundRowView({
  headline,
  hint,
  openBoardLabel,
  onOpenBoard,
  item,
}: {
  headline: string
  hint: string | null
  openBoardLabel: string
  onOpenBoard?: () => void
  item?: boolean
}) {
  const fullTitle = hint ? `${headline} · ${hint}` : headline
  return (
    <div
      className="ks-row"
      data-entry-key="background"
      data-priority="5"
      data-tone="neutral"
      data-item={item ? '' : undefined}
    >
      <span className="ks-row__mark" aria-hidden>
        <TurnDots phase="working" slower={1.5} className="ks-row__dots" />
      </span>
      <span className="ks-row__text" role="status" title={fullTitle}>
        <b>{headline}</b>
        {hint && (
          <>
            <i aria-hidden>·</i>
            <span className="ks-row__sub">{hint}</span>
          </>
        )}
      </span>
      {onOpenBoard && (
        <div className="ks-row__end">
          <button type="button" className="ks-tray-btn ks-tray-btn--quiet" onClick={onOpenBoard}>
            {openBoardLabel}
            <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-3" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

function AskText({
  ask,
  agentName,
  fallback,
}: {
  ask: ControlAsk
  agentName: string
  fallback: string
}) {
  const { t } = useTranslation('control')
  return (
    <Trans
      t={t}
      i18nKey={ask.target ? `label.asks.${ask.step}` : `label.asksHere.${ask.step}`}
      values={{ agent: agentName, target: ask.target ?? fallback }}
      components={{ b: <b dir="auto" /> }}
    />
  )
}

interface DockHandlers {
  agent: ControlAgent | null
  scheduleHint: ScheduleHint
  onBrowserTakeOver: () => void
  onBrowserHandBack: () => void
  onBrowserDone: () => void
  onOpenBrowser?: () => void
  onOpenBoard?: () => void
  onOpenSwarm: () => void
}

function DockEntryRow({
  entry,
  handlers,
  more,
  error,
  item,
}: {
  entry: DockEntry
  handlers: DockHandlers
  /** The control that opens the rest, at rest only. */
  more?: ReactNode
  /** Why this row's last action failed, in place of its text. */
  error?: string | null
  /** A row of the open list rather than the one at rest. */
  item?: boolean
}) {
  const { t: tControl } = useTranslation('control')
  const { t: tSession } = useTranslation('session')
  const { t: tBots } = useTranslation('bots')
  const swarmShortcut = useFormattedShortcut('toggleSwarm')
  const textId = useId()
  const agentName = handlers.agent?.name ?? tControl('agent')
  const b = <b dir="auto" />

  if (entry.kind === 'background') {
    const needsCountdown = entry.work.scheduled === 1 && handlers.scheduleHint.fireAt !== null
    if (needsCountdown) {
      return (
        <BackgroundCountdownRow
          work={entry.work}
          hint={handlers.scheduleHint}
          onOpenBoard={handlers.onOpenBoard}
          item={item}
        />
      )
    }
    const display = formatBackgroundDisplay(tSession, entry.work, handlers.scheduleHint)
    return (
      <BackgroundRowView
        headline={display.headline}
        hint={display.hint}
        openBoardLabel={tSession('stillRunning.openBoard')}
        onOpenBoard={handlers.onOpenBoard}
        item={item}
      />
    )
  }

  let mark: ReactNode
  let text: ReactNode
  let title: string
  let actions: ReactNode = null

  switch (entry.kind) {
    case 'browser-asks':
      mark = <HugeiconsIcon icon={Key01Icon} strokeWidth={1.9} className="size-3.5" />
      title = entry.ask.target ?? tControl('target.browser')
      text = <AskText ask={entry.ask} agentName={agentName} fallback={tControl('target.browser')} />
      actions = (
        <>
          {handlers.onOpenBrowser && (
            <button
              type="button"
              className="ks-tray-btn ks-tray-btn--quiet"
              aria-describedby={textId}
              onClick={handlers.onOpenBrowser}
            >
              <HugeiconsIcon
                icon={Globe02Icon}
                strokeWidth={1.9}
                className="size-3.5"
                aria-hidden
              />
              {tBots('browser.open')}
            </button>
          )}
          <button
            type="button"
            className="ks-tray-btn ks-tray-btn--amber"
            aria-describedby={textId}
            onClick={handlers.onBrowserDone}
          >
            {tControl('actions.done')}
          </button>
        </>
      )
      break

    case 'browser-you': {
      const held = tControl('held.tab')
      mark = <HugeiconsIcon icon={Cursor02Icon} strokeWidth={1.9} className="size-3.5" />
      title = held
      text = (
        <Trans
          t={tControl}
          i18nKey="label.you"
          values={{ agent: agentName, held }}
          components={{ b, i: <i aria-hidden /> }}
        />
      )
      actions = (
        <button
          type="button"
          className="ks-tray-btn ks-tray-btn--ink"
          aria-describedby={textId}
          onClick={handlers.onBrowserHandBack}
        >
          <HugeiconsIcon
            icon={ArrowTurnBackwardIcon}
            strokeWidth={1.9}
            className="size-3.5"
            aria-hidden
          />
          {tControl('actions.handBack')}
        </button>
      )
      break
    }

    case 'browser-agent': {
      const target = tControl('target.browser')
      mark = <HugeiconsIcon icon={Globe02Icon} strokeWidth={1.9} className="size-3.5" />
      title = target
      text = (
        <Trans
          t={tControl}
          i18nKey="label.agent"
          values={{ agent: agentName, target }}
          components={{ b }}
        />
      )
      actions = (
        <button
          type="button"
          className="ks-tray-btn ks-tray-btn--quiet"
          aria-describedby={textId}
          onClick={handlers.onBrowserTakeOver}
        >
          <HugeiconsIcon icon={Cursor02Icon} strokeWidth={1.9} className="size-3.5" aria-hidden />
          {tControl('actions.takeOver')}
        </button>
      )
      break
    }

    case 'swarm': {
      const info = entry.swarm
      const statusText =
        info.waitingApprovalCount > 0
          ? tSession('swarm.dock.waitingApproval', { count: info.waitingApprovalCount })
          : info.activeCount > 0
            ? tSession('swarm.dock.active', { active: info.activeCount, total: info.totalCount })
            : tSession('swarm.dock.idle', { total: info.totalCount })
      const preview = info.latestPost
        ? `#${info.latestPost.seq} @${info.latestPost.agent}: ${info.latestPost.preview}`
        : tSession('swarm.dock.postCount', { count: info.postCount })
      mark = <HugeiconsIcon icon={SWARM_ICON} strokeWidth={1.9} className="size-3.5" />
      title = `${info.title} · ${statusText} · ${preview}`
      text = (
        <>
          <b dir="auto">{tSession('swarm.dock.title', { title: info.title })}</b>
          <i aria-hidden>·</i>
          <span className="ks-row__sub">{statusText}</span>
          <i aria-hidden>·</i>
          <span className="ks-row__sub" dir="auto">
            {preview}
          </span>
        </>
      )
      actions = (
        <>
          <kbd className="ksw-dock-kbd">{swarmShortcut}</kbd>
          <button
            type="button"
            className="ks-tray-btn ks-tray-btn--quiet"
            aria-describedby={textId}
            onClick={handlers.onOpenSwarm}
          >
            {tSession('swarm.dock.open')}
            <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-3" aria-hidden />
          </button>
        </>
      )
      break
    }
  }

  const you = entry.kind.endsWith('-you')
  return (
    <div
      className="ks-row"
      data-entry-key={entry.key}
      data-priority={entry.priority}
      data-tone={entry.tone}
      data-you={you ? '' : undefined}
      data-item={item ? '' : undefined}
    >
      <span className="ks-row__mark" aria-hidden>
        {mark}
      </span>
      {error ? (
        <span id={textId} role="alert" className="ks-row__text ks-row__error" title={error}>
          {error}
        </span>
      ) : (
        <span id={textId} role="status" className="ks-row__text" title={title}>
          {text}
        </span>
      )}
      {(more || actions) && (
        <div className="ks-row__end">
          {more}
          {actions}
        </div>
      )}
    </div>
  )
}

/**
 * Who is operating the session's surfaces and the background work after a turn, as one row of the
 * composer tray: the most urgent at rest with "N more", the whole list in priority order when open.
 */
export const SessionLiveDock = memo(function SessionLiveDock({
  sessionId,
  agentId,
  hostId,
  showSurfaces,
  showBackground,
  open,
  onOpenChange,
  error,
  onError,
}: {
  sessionId: string
  agentId: AgentId
  hostId: string | null
  showSurfaces: boolean
  /** Whether active background work may render (hidden when the floating board is already open). */
  showBackground: boolean
  /** Whether the tray shows this kind opened; the tray opens one kind at a time. */
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The latest action's error, shown in its row. */
  error: string | null
  onError: (message: string | null) => void
}) {
  const { t: tControl } = useTranslation('control')
  const { t: tSession } = useTranslation('session')
  const pane = usePane()

  const agent = useControlAgent(agentId, hostId)
  const projects = useProjectsStore((s) => s.projects)
  const swarm = useSwarmContext(sessionId)
  const sidePanelAvailable = useViewStore(
    (s) => s.main.kind !== 'bot' && !isBotBoardPanel(s, sessionId),
  )
  const browserOpen = useViewStore((s) => s.sidePane[sessionId] === 'browser')
  const swarmPaneOpen = useViewStore(
    (s) => shownPanel(s, projects) === sessionId && s.sidePane[sessionId] === 'swarm',
  )

  const browser = useBrowserStore((s) =>
    showSurfaces ? activeBrowserControl(s.bySession[sessionId]) : null,
  )
  const background = useSessionsStore(
    useShallow((s): BackgroundWork | null => {
      if (!showBackground) return null
      const still = s.byId[sessionId]?.stillRunning
      return still
        ? {
            commands: still.commands,
            subagents: still.subagents,
            monitors: still.monitors ?? 0,
            scheduled: still.scheduled ?? 0,
            reportsBack: still.reportsBack,
            unnamed: still.unnamed === true,
          }
        : null
    }),
  )
  const scheduleHint = useThreadsStore(
    useShallow((s) =>
      showBackground
        ? selectScheduleHint(s.replicas[sessionId]?.state?.session.background)
        : { fireAt: null, cron: null },
    ),
  )

  const dockSwarm = useMemo<DockSwarmInput | null>(() => {
    if (!sidePanelAvailable || !swarm.hasSwarm || swarmPaneOpen) return null
    const snapshot = swarm.snapshot
    const badge = swarm.badge
    const latest = snapshot?.posts.at(-1)
    const firstLine = latest
      ? (latest.text
          .split(/\r?\n/)
          .find((line) => line.trim().length > 0)
          ?.trim() ?? '')
      : ''
    const activeCount = snapshot
      ? snapshot.members.filter((m) => m.state === 'working').length
      : (badge?.activeCount ?? 0)
    const totalCount = snapshot
      ? snapshot.members.filter((m) => m.state !== 'killed').length
      : (badge?.totalCount ?? 0)
    return {
      title: snapshot?.title || badge?.title || tSession('swarm.untitled'),
      activeCount,
      totalCount,
      postCount: snapshot?.posts.length ?? badge?.postCount ?? 0,
      waitingApprovalCount: badge?.waitingApprovalCount ?? 0,
      latestPost: latest
        ? {
            seq: latest.seq,
            agent: latest.agent,
            preview: firstLine.length > 72 ? `${firstLine.slice(0, 71)}…` : firstLine,
          }
        : null,
    }
  }, [sidePanelAvailable, swarm.hasSwarm, swarm.snapshot, swarm.badge, swarmPaneOpen, tSession])

  const entries = useMemo(
    () =>
      buildDockEntries({
        browser,
        background,
        hasAgent: agent !== null,
        swarm: dockSwarm,
      }),
    [browser, background, agent, dockSwarm],
  )

  const primary = entries[0] ?? null
  const canOpen = entries.length > 1
  const shownOpen = open && canOpen

  useEffect(() => {
    if (open && !shownOpen) onOpenChange(false)
  }, [open, shownOpen, onOpenChange])

  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  const openBoard = useCallback(() => {
    close()
    if (pane && !pane.focused) focusPane(pane.paneId)
    const isBotMain = useSessionsStore.getState().byId[sessionId]?.origin === 'bot_main'
    // Bot 主对话禁用悬浮看板，点击后台运行提示时直接在右侧边面板打开可关闭的看板标签。
    if (isBotMain) toggleBoard(sessionId, true, { allowFloating: false })
    else toggleBoard(sessionId, true)
  }, [close, pane, sessionId])

  const openSwarm = useCallback(() => {
    close()
    if (pane && !pane.focused) focusPane(pane.paneId)
    toggleSidePane(sessionId, 'swarm', true)
  }, [close, pane, sessionId])

  const browserFailed = useCallback(
    (caught: unknown) => {
      console.error('Could not reach the page', caught)
      onError(errorMessage(caught))
    },
    [onError],
  )

  const handlers: DockHandlers = useMemo(
    () => ({
      agent,
      scheduleHint,
      onBrowserTakeOver: () => {
        onError(null)
        if (!isWeb && !sidePanelAvailable) openBotBrowser(sessionId)
        window.kettu.browser.takeOver(sessionId).catch(browserFailed)
      },
      onBrowserHandBack: () => {
        onError(null)
        window.kettu.browser.handBack(sessionId).catch(browserFailed)
      },
      onBrowserDone: () => {
        onError(null)
        window.kettu.browser.answerAsk(sessionId, 'done').catch(browserFailed)
      },
      ...(!isWeb && !sidePanelAvailable && !browserOpen
        ? {
            onOpenBrowser: () => {
              close()
              openBotBrowser(sessionId)
            },
          }
        : {}),
      ...(sidePanelAvailable ? { onOpenBoard: openBoard } : {}),
      onOpenSwarm: openSwarm,
    }),
    [
      agent,
      browserFailed,
      browserOpen,
      close,
      onError,
      openBoard,
      openSwarm,
      scheduleHint,
      sessionId,
      sidePanelAvailable,
    ],
  )

  if (!primary) return null

  if (!shownOpen) {
    const more = canOpen ? (
      <button
        type="button"
        className="ks-more"
        aria-expanded={false}
        onClick={() => onOpenChange(true)}
      >
        {tControl('dock.more', { count: entries.length - 1 })}
        <HugeiconsIcon icon={ArrowUp01Icon} strokeWidth={2} className="size-3" aria-hidden />
      </button>
    ) : undefined
    return (
      <div className="ks-tray__section" data-section="live">
        <DockEntryRow entry={primary} handlers={handlers} more={more} error={error} />
      </div>
    )
  }

  const count = entries.length

  return (
    <div
      className="ks-tray__section"
      data-section="live"
      role="group"
      aria-label={tControl('dock.popoverLabel')}
    >
      <div className="ks-row ks-row--head">
        <span className="ks-row__mark" aria-hidden>
          <HugeiconsIcon icon={Layers01Icon} strokeWidth={1.9} className="size-3.75" />
        </span>
        <span className="ks-row__text">
          <b>{tControl('dock.openTitle', { count })}</b>
          <i aria-hidden>·</i>
          {error ? (
            <span role="alert" className="ks-row__error">
              {error}
            </span>
          ) : (
            <span className="ks-row__sub">{tControl('dock.openNote')}</span>
          )}
        </span>
        <div className="ks-row__end">
          <button
            type="button"
            className="ks-more"
            aria-expanded
            data-tray-collapse=""
            onClick={() => onOpenChange(false)}
          >
            {tControl('dock.hide')}
            <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} className="size-3" aria-hidden />
          </button>
        </div>
      </div>
      {entries.map((entry) => (
        <DockEntryRow key={entry.key} entry={entry} handlers={handlers} item />
      ))}
    </div>
  )
})
