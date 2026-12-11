import { lazy, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { ErrorBoundary } from '@renderer/components/ui/error-boundary'
import { LaunchState } from '@renderer/features/shell/launch-state'
import { useNarrowWindow, usePhoneWindow } from '@renderer/features/shell/narrow'
import { SHEET } from '@renderer/features/shell/sheet'
import { SidePanelArea } from '@renderer/features/shell/side-panel-area'
import { SplitView } from '@renderer/features/split/split-view'
import { focusedPane } from '@renderer/features/split/layout'
import { hostOfPath } from '@renderer/lib/host-paths'
import { cn } from '@renderer/lib/utils'
import { allowsTerminal, useHostsStore } from '@renderer/stores/hosts'
import { activeProjects, useProjectsStore } from '@renderer/stores/projects'
import { openBotChat } from '@renderer/features/bots/open-bot-chat'
import {
  openNewSession,
  paneProjectPath,
  panelOf,
  resolveSplitSidePanel,
  sessionsShown,
  taskPanel,
  useViewStore,
  type MainView,
} from '@renderer/stores/view'
import { useTasksStore } from '@renderer/stores/tasks'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useSessionFolder } from '@renderer/lib/session-folder'

const OverviewPage = lazy(() => import('@renderer/features/overview/overview-page'))
const UsagePage = lazy(() => import('@renderer/features/usage/usage-page'))
const RoutinesPage = lazy(() => import('@renderer/features/routines/routines-page'))
const RoutinePage = lazy(() => import('@renderer/features/routines/routine-page'))
const BotWorkbench = lazy(() => import('@renderer/features/bots/bot-workbench'))
const NewBotPage = lazy(() => import('@renderer/features/bots/new-bot-page'))
const ArtifactsPage = lazy(() => import('@renderer/features/artifacts/artifacts-page'))
const ArtifactViewer = lazy(() => import('@renderer/features/artifacts/artifact-viewer'))
const MarketplacePage = lazy(() => import('@renderer/features/marketplace/marketplace-page'))
const TaskPage = lazy(() => import('@renderer/features/tasks/task-page'))
const WorkflowEditorPage = lazy(() => import('@renderer/features/workflows/workflow-editor'))

function mainResetKey(main: MainView): string {
  switch (main.kind) {
    case 'session':
      return `session:${main.sessionId}`
    case 'new':
      return `new:${main.hostId ?? ''}:${main.parentId ?? ''}:${main.noProject ? '1' : '0'}`
    case 'bot':
      return `bot:${main.botId}`
    case 'bot-edit':
      return `bot-edit:${main.botId ?? 'new'}:${main.hostId ?? ''}:${main.example ?? ''}`
    case 'routine':
      return `routine:${main.routineId ?? 'new'}`
    case 'artifact':
      return `artifact:${main.id}:${main.history ? '1' : '0'}`
    case 'artifacts':
      return `artifacts:${main.deleted ? '1' : '0'}`
    case 'marketplace':
      return `marketplace:${main.hostId ?? ''}:${main.tab ?? ''}:${main.subtab ?? ''}:${main.item ?? ''}`
    case 'task':
      return `task:${main.taskId}:${main.flow ? '1' : '0'}`
    case 'workflow-editor':
      return `workflow:${main.hostId ?? ''}:${main.workflowId ?? 'new'}`
    default:
      return main.kind
  }
}

/**
 * What the main area shows: the split of sessions and New session, the Overview, the usage page, the routines
 * pages, the Artifacts page, an artifact, the Marketplace or a task. A page shows alone, and the
 * split waits as it was.
 */
export function MainArea() {
  const main = useViewStore((s) => s.main)
  return (
    <ErrorBoundary
      label="main-area"
      resetKey={mainResetKey(main)}
      onRecover={() => openNewSession(null, null)}
      className={cn('h-full', SHEET)}
    >
      <MainAreaContent />
    </ErrorBoundary>
  )
}

function MainAreaContent() {
  const projects = useProjectsStore((s) => s.projects)
  const selected = useViewStore((s) => s.projectPath)
  const main = useViewStore((s) => s.main)
  const layout = useViewStore((s) => s.layout)
  const focused = focusedPane(layout).view
  const focusedFolder = useSessionFolder(focused.kind === 'session' ? focused.sessionId : null)
  const narrow = useNarrowWindow()
  const phone = usePhoneWindow()
  const compactPane = phone || narrow
  // Re-evaluate retained split side panels when remote host terminal permissions change.
  const hostsStatus = useHostsStore((s) => s.status)
  const sidePane = useViewStore((s) => s.sidePane)
  const sideTabs = useViewStore((s) => s.sideTabs)
  // 仅在普通会话分屏视图下订阅 botPagePanel，避免 Bot 页挂载/切换话题写入 botPagePanel 时级联重渲 MainAreaContent。
  const botPagePanel = useViewStore((s) => (sessionsShown(s.main) ? s.botPagePanel : null))
  const terminalPlacement = useViewStore((s) => s.terminalPlacement)
  const boardPlacement = useViewStore((s) => s.boardPlacement)
  const retainedSidePanel = useViewStore((s) => s.retainedSidePanel)
  const resolvedPanel = useMemo(() => {
    void hostsStatus
    return resolveSplitSidePanel(
      {
        layout,
        projectPath: selected,
        sidePane,
        sideTabs,
        botPagePanel,
        terminalPlacement,
        boardPlacement,
        retainedSidePanel,
      },
      {
        projects,
        terminalAllowed: (path) => allowsTerminal(hostOfPath(path)),
        isBotMain: (panel) => useSessionsStore.getState().byId[panel]?.origin === 'bot_main',
        compact: compactPane,
        phone,
      },
    )
  }, [
    hostsStatus,
    layout,
    selected,
    sidePane,
    sideTabs,
    botPagePanel,
    terminalPlacement,
    boardPlacement,
    retainedSidePanel,
    projects,
    compactPane,
    phone,
  ])
  const panelView = resolvedPanel.pane.view
  const panelFolder = useSessionFolder(panelView.kind === 'session' ? panelView.sessionId : null)
  // Bot 的未归档主对话常驻于 Bot 独立页面：无论从何处打开都同步切换到对应对话。
  const shownSessionId = main.kind === 'session' ? main.sessionId : null
  const botOfShown = useSessionsStore((s) => {
    if (!shownSessionId) return null
    const summary = s.byId[shownSessionId]
    return summary?.origin === 'bot_main' && !summary.archivedAt
      ? (summary.bot?.botId ?? null)
      : null
  })
  useEffect(() => {
    if (botOfShown && shownSessionId) {
      openBotChat(botOfShown, shownSessionId, null, { replace: true })
    }
  }, [botOfShown, shownSessionId])
  const taskFolder = useTasksStore((s) => {
    if (main.kind !== 'task') return null
    const task = s.summaries[main.taskId]
    return task ? (task.worktreePath ?? task.projectPath) : null
  })

  if (main.kind === 'overview') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <OverviewPage />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'usage') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <UsagePage />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'routines') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <RoutinesPage />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'routine') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <RoutinePage
            key={
              main.routineId ??
              `new:${main.example ?? ''}:${main.duplicate?.sourceId ?? ''}:${main.botId ?? ''}`
            }
            routineId={main.routineId}
            example={main.example ?? null}
            duplicate={main.duplicate ?? null}
            botId={main.botId ?? null}
          />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'bot') {
    return (
      <Suspense fallback={<PageSheet>{null}</PageSheet>}>
        <BotWorkbench key={main.botId} botId={main.botId} />
      </Suspense>
    )
  }
  if (main.kind === 'bot-edit') {
    // A Bot is managed in its dialog; an older history step naming one shows its page.
    if (main.botId !== null) {
      return (
        <Suspense fallback={<PageSheet>{null}</PageSheet>}>
          <BotWorkbench key={main.botId} botId={main.botId} />
        </Suspense>
      )
    }
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <NewBotPage
            key={`new:${main.example ?? ''}:${main.prefill?.proposal?.entryId ?? ''}:${main.hostId ?? ''}`}
            example={main.example ?? null}
            prefill={main.prefill ?? null}
            hostId={main.hostId ?? null}
          />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'artifacts') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <ArtifactsPage deleted={main.deleted === true} />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'artifact') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <ArtifactViewer key={main.id} where="main" id={main.id} history={main.history === true} />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'marketplace') {
    return (
      <PageSheet>
        <Suspense fallback={null}>
          <MarketplacePage
            item={main.item ?? null}
            tab={main.tab ?? 'all'}
            subtab={main.subtab}
            hostId={main.hostId}
            from={main.from}
          />
        </Suspense>
      </PageSheet>
    )
  }
  if (main.kind === 'workflow-editor') {
    return (
      <Suspense fallback={<PageSheet>{null}</PageSheet>}>
        <WorkflowEditorPage
          key={`${main.hostId ?? ''}:${main.workflowId ?? 'new'}`}
          workflowId={main.workflowId}
          hostId={main.hostId ?? null}
        />
      </Suspense>
    )
  }
  if (main.kind === 'task') {
    const page = (
      <Suspense fallback={<PageSheet>{null}</PageSheet>}>
        {/* view.ts 通过省略 flow 字段表示时间线视图，因此仅在显式 flow === true 时进入流程图。 */}
        <TaskPage key={main.taskId} taskId={main.taskId} flow={main.flow === true} />
      </Suspense>
    )
    // The documents its steps hand in open beside it, in a side panel of its own.
    return taskFolder ? (
      <SidePanelArea projectPath={taskFolder} panel={taskPanel(main.taskId)}>
        {page}
      </SidePanelArea>
    ) : (
      page
    )
  }
  if (main.kind === 'launch') {
    return (
      <PageSheet>
        <LaunchState />
      </PageSheet>
    )
  }

  // The side panel follows the focused pane, except in split view where an already-open side panel
  // stays open when focus moves to a pane without one. The area stays around the split even when
  // New session has No project, so the panes do not mount again as focus moves.
  const panel = resolvedPanel.panel
  const focusedPanel = panelOf(focused, selected, projects)
  const fallbackPath = selected || activeProjects(projects)[0]?.path || null
  const panelPath = panelFolder || paneProjectPath(panelView, selected, projects) || fallbackPath
  const focusedPanelPath =
    focusedFolder || paneProjectPath(focused, selected, projects) || fallbackPath
  if (!panelPath) {
    return (
      <PageSheet>
        <SplitView />
      </PageSheet>
    )
  }
  return (
    <SidePanelArea
      projectPath={panelPath}
      panel={panel}
      focusedProjectPath={focusedPanelPath}
      focusedPanel={focusedPanel}
    >
      <SplitView />
    </SidePanelArea>
  )
}

/** A page alone on the main area's sheet; SidePanelArea lays out the sheets beside its pane. */
function PageSheet({ children }: { children: ReactNode }) {
  return <div className={cn('h-full', SHEET)}>{children}</div>
}
