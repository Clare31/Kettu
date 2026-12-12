import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { DragDropProvider, type DragEndEvent } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import {
  ArrowDown01Icon,
  ArrowExpand01Icon,
  ArrowRight01Icon,
  ArrowShrink01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  MessageAdd01Icon,
  PinIcon,
  PlusSignIcon,
  ShapesIcon,
  SidebarRightIcon,
  Tick02Icon,
  UnavailableIcon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { isBotWorkSession } from '@shared/bots'
import type { SurfaceControl } from '@shared/control'
import type { AgentId } from '@shared/thread'
import { emitAppEvent, onAppEvent } from '@renderer/app/events'
import { newSessionDraftId } from '@renderer/features/session/composer/drafts'
import { surfaceMention } from '@renderer/features/session/composer/chips'
import { useThreadsStore } from '@renderer/stores/threads'
import { tabSensors } from '@renderer/components/tab-sensors'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@renderer/components/ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { KIND_ICON } from '@renderer/features/artifacts/kinds'
import { artifactKind } from '@renderer/features/artifacts/model'
import { mayLeave } from '@renderer/features/artifacts/unsaved'
import { PluginTile } from '@renderer/features/plugin-views/plugin-tile'
import { languageText, surfaceTitle } from '@renderer/features/plugin-views/plugin-text'
import { useGonePluginPanes } from '@renderer/features/plugin-views/use-gone-panes'
import { useBoardActivity, useBoardNews } from '@renderer/features/board/use-board-activity'
import { addressText } from '@renderer/features/browser/address'
import { BrowserMark } from '@renderer/features/browser/sign-in-parts'
import { browserMarkId, shortBrowserName } from '@renderer/features/browser/sign-in-text'
import { SiteMark } from '@renderer/features/browser/site-mark'
import { markSwarmAutoOpenDismissed } from '@renderer/features/swarm/swarm-store'
import { useSwarmContext } from '@renderer/features/swarm/use-swarm'
import { runSessionMenuAccelerator } from '@renderer/features/sidebar/session-menu-model'
import { toast } from '@renderer/components/ui/toast'
import { hostOfPath } from '@renderer/lib/host-paths'
import { i18n } from '@renderer/lib/i18n'
import { isMac, isWeb } from '@renderer/lib/platform'
import { cn } from '@renderer/lib/utils'
import { agentName } from '@renderer/stores/agents'
import { useArtifactsStore } from '@renderer/stores/artifacts'
import {
  markTakenOverBrowserTabClosing,
  restorePages,
  useBrowserStore,
} from '@renderer/stores/browser'
import { usePluginSurfaces } from '@renderer/stores/plugin-surfaces'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useSideChatNews } from '@renderer/stores/side-chat'
import {
  arrangeSurfaceKeys,
  foldSurface,
  isSurfaceKind,
  moveSurfaceTab,
  nextAfterClose,
  recordSurfaceOrder,
  surfaceKey,
  type TabKind,
} from '@renderer/stores/surface-tabs'
import {
  closeDoc,
  closeSidePanel,
  docKey,
  isDocKind,
  keepDoc,
  leaveEmptySidePanel,
  newSessionPanelPath,
  noteSelectedTab,
  panelSession,
  isBoardFloatingNow,
  removeSideTab,
  selectDoc,
  toggleSidePane,
  useViewStore,
  type DocTab,
} from '@renderer/stores/view'
import { useCornered } from './corner'
import { useNarrowWindow, usePhoneWindow } from './narrow'
import { SurfaceList, SurfaceMenuItems } from './surface-list'
import {
  focusSurfaceList,
  startArtifact,
  startPluginPane,
  startSurface,
  SURFACE_ICON,
  useArtifactChoices,
  usePluginPaneChoices,
  useSurfaceRows,
  type SurfaceRowId,
} from './surface-rows'
import { PaneBody, PaneEmpty, PaneIcon, PaneSpinner, PanelButton } from './panel-button'
import { TabMark } from './tab-mark'
import { useTabRowFit } from './tab-row-fit'
import { CornerControlsSpace } from './top-bar'

type Tone = 'fox' | 'live' | 'info' | 'warning' | 'neutral' | 'danger'

/** One tab of the row, whatever its kind. */
interface SurfaceItem {
  key: string
  kind: TabKind
  id: string
  name: string
  note: string
  /** The preview tab, in italics, which the next single click in a list replaces. */
  preview: boolean
  doc: DocTab | null
  /** The tooltip: the name, then what the tab is doing or who uses it. */
  title: string
  selected: boolean
  /** Who uses it in the turn that runs, drawn on the whole tab. */
  control: Exclude<SurfaceControl['kind'], 'idle'> | null
  icon: ReactNode
  dot: { tone: Tone; label: string } | null
  /** How many of the board's sub-agents wait for the user. */
  needs: number
  /** A browser tab released to save memory. */
  dim: boolean
  agent: string
  shared: boolean
}

// Synthetic tab id representing an externally controlled desktop browser when the user manually
// opens the Browser side panel.
const EXTERNAL_BROWSER_TAB_ID = '__external__'

// How far back from the thread's end a card asking for a tab is looked for: it waits at the end.
const ASKING_LOOKBACK = 60

/** The browser tabs a card in the thread asks the user to let the agent use, by id. */
function askedTabs(sessionId: string | null): string {
  if (!sessionId) return ''
  const state = useThreadsStore.getState().replicas[sessionId]?.state
  if (!state) return ''
  const ids: string[] = []
  for (const id of state.order.slice(-ASKING_LOOKBACK)) {
    const entry = state.byId[id]
    if (
      entry?.kind === 'surface_access' &&
      entry.surface === 'browser' &&
      entry.decision === null
    ) {
      ids.push(entry.targetId)
    }
  }
  return ids.join('\n')
}

function controlOf(control: SurfaceControl | undefined): SurfaceItem['control'] {
  return control && control.kind !== 'idle' ? control.kind : null
}

const NOT_A_DOC = { note: '', preview: false, doc: null } as const
const NO_DOCS: DocTab[] = []

function useDocItems(panel: string, hostId: string | null): SurfaceItem[] {
  const { t, i18n } = useTranslation(['shell'])
  const surfaces = usePluginSurfaces(hostId)
  const docs = useViewStore((s) => s.sideDocs[panel] ?? NO_DOCS)
  const shown = useViewStore((s) => (isDocKind(s.sidePane[panel]) ? s.sideDoc[panel] : undefined))
  const artifacts = useArtifactsStore((s) => s.list)
  const sessionId = panelSession(panel)
  const sessionAgent = useSessionsStore((s) => (sessionId ? s.byId[sessionId]?.agentId : null))

  return useMemo(() => {
    const agent = sessionAgent ? agentName(sessionAgent, hostId) : ''
    return docs.map((tab): SurfaceItem => {
      const key = docKey(tab)
      const item = {
        key,
        kind: tab.kind,
        id: tab.id,
        preview: tab.preview,
        doc: tab,
        selected: shown === key,
        control: null,
        needs: 0,
        dim: false,
        agent,
        shared: false,
      }
      if (tab.kind === 'artifact') {
        const artifact = artifacts?.find((other) => other.id === tab.id)
        const kind = artifact ? artifactKind(artifact) : null
        const name = artifact?.title || t('shell:surfaces.list.artifact')
        return {
          ...item,
          name,
          note: '',
          title: name,
          icon: <PaneIcon icon={kind ? KIND_ICON[kind] : ShapesIcon} size={14} />,
          dot: null,
        }
      }
      {
        // A plugin that is gone has no name to give, so the tab goes by its view's id.
        const surface = surfaces.plugins.find((plugin) => plugin.pluginId === tab.pluginId)
        const pane = surface?.panes.find((view) => view.id === tab.viewId)
        const name = (pane && languageText(pane.title, i18n.language)) || tab.viewId
        return {
          ...item,
          name,
          note: '',
          title: surface ? `${name} \u00b7 ${surfaceTitle(surface, i18n.language)}` : name,
          icon: (
            <PluginTile
              name={surface?.name ?? tab.pluginId}
              icon={surface?.icon ?? null}
              size={14}
            />
          ),
          dot: null,
        }
      }
    })
  }, [t, i18n.language, docs, shown, artifacts, surfaces.plugins, sessionAgent, hostId])
}

/** The tabs of the kinds a session has one of, in the order they opened. */
function useSingleItems(
  panel: string,
  hostId: string | null,
  includeBoard: boolean,
): SurfaceItem[] {
  const { t } = useTranslation(['shell', 'board', 'browser'])
  const sessionId = panelSession(panel)
  const shown = useViewStore((s) => s.sidePane[panel])
  const tabs = useViewStore((s) => s.sideTabs[panel])
  const activity = useBoardActivity(sessionId ?? '')
  const boardNews = useBoardNews(sessionId)
  const chatNews = useSideChatNews(sessionId)
  const swarm = useSwarmContext(sessionId)
  const swarmActiveCount = swarm.snapshot
    ? swarm.snapshot.members.filter((member) => member.state === 'working').length
    : (swarm.badge?.activeCount ?? 0)
  const swarmNeeds = swarm.badge?.waitingApprovalCount ?? 0
  const summary = useSessionsStore((s) => (sessionId ? s.byId[sessionId] : undefined))
  const sessionAgent = summary?.agentId ?? null

  return useMemo(() => {
    const agent = sessionAgent ? agentName(sessionAgent, hostId) : ''
    return (tabs ?? [])
      .filter((kind) => (includeBoard || kind !== 'board') && (swarm.hasSwarm || kind !== 'swarm'))
      .map((kind): SurfaceItem => {
        const selected = shown === kind
        const name = t(`shell:surfaces.list.${kind}`)
        const dot: SurfaceItem['dot'] =
          kind === 'board' && boardNews === 'news' && activity.needs === 0
            ? { tone: 'fox', label: t('shell:surfaces.news') }
            : kind === 'sideChat' && chatNews
              ? { tone: 'fox', label: t('shell:headerTools.sideChatNews') }
              : kind === 'swarm' && swarmActiveCount > 0 && swarmNeeds === 0
                ? {
                    tone: 'live',
                    label: t('shell:surfaces.swarmLive', { count: swarmActiveCount }),
                  }
                : null
        const needs =
          kind === 'board' && !selected
            ? activity.needs
            : kind === 'swarm' && !selected
              ? swarmNeeds
              : 0
        return {
          key: surfaceKey(kind),
          kind,
          id: '',
          name,
          ...NOT_A_DOC,
          title: [name, dot?.label, needs > 0 ? t('board:summary.needs', { count: needs }) : null]
            .filter(Boolean)
            .join(' \u00b7 '),
          selected,
          control: null,
          icon: <PaneIcon icon={SURFACE_ICON[kind]} size={14} />,
          dot,
          needs,
          dim: false,
          agent,
          shared: false,
        }
      })
  }, [
    t,
    tabs,
    includeBoard,
    swarm.hasSwarm,
    swarmActiveCount,
    swarmNeeds,
    shown,
    activity.needs,
    boardNews,
    chatNews,
    sessionAgent,
    hostId,
  ])
}

/** The panel's tabs in the row's order, with what each shows and who uses it. */
function useSurfaceItems(
  panel: string,
  projectPath: string,
  includeBrowser: boolean,
  includeBoard: boolean,
): SurfaceItem[] {
  const { t } = useTranslation(['browser', 'shell'])
  const { t: tb } = useTranslation('browser')
  const sessionId = panelSession(panel)
  const hostId = hostOfPath(projectPath)
  const shown = useViewStore((s) => s.sidePane[panel])
  const browser = useBrowserStore((s) =>
    includeBrowser && sessionId ? s.bySession[sessionId] : undefined,
  )
  const externalBrowser = useBrowserStore((s) =>
    includeBrowser && sessionId ? s.externalBySession[sessionId] : undefined,
  )
  const sessionAgent = useSessionsStore((s) => (sessionId ? s.byId[sessionId]?.agentId : null))
  // Read on each thread change from the end only, where a card that waits sits.
  const askingTabs = useThreadsStore(() => askedTabs(sessionId))
  const order = useViewStore((s) => s.sideOrder[panel])
  const singles = useSingleItems(panel, hostId, includeBoard)
  const docs = useDocItems(panel, hostId)

  const items = useMemo(() => {
    const agent = (id: AgentId | null | undefined) => (id ? agentName(id, hostId) : '')
    const note = (control: NonNullable<SurfaceItem['control']>, name: string) =>
      tb(CONTROL_NOTE[control], { agent: name })
    const list: SurfaceItem[] = []
    const asking = new Set(askingTabs.split('\n'))
    const externalActive =
      shown === 'browser' && externalBrowser !== undefined && externalBrowser.engine !== 'builtin'
    if (externalActive) {
      const extName = externalBrowser.browserName
        ? shortBrowserName(externalBrowser.browserName)
        : t('browser:external.engineChrome')
      const extControl = controlOf(externalBrowser.control)
      list.push({
        key: surfaceKey('browser', EXTERNAL_BROWSER_TAB_ID),
        kind: 'browser',
        id: EXTERNAL_BROWSER_TAB_ID,
        name: extName,
        ...NOT_A_DOC,
        title: [
          externalBrowser.profileName ? `${extName} · ${externalBrowser.profileName}` : extName,
          extControl ? note(extControl, agent(sessionAgent)) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        selected: true,
        control: extControl,
        icon: <BrowserMark browser={browserMarkId(externalBrowser.browserName)} size={14} />,
        dot: null,
        needs: 0,
        dim: false,
        agent: agent(sessionAgent),
        shared: false,
      })
    } else {
      for (const tab of browser?.tabs ?? []) {
        const control =
          tab.id === browser?.agentTab
            ? controlOf(browser.control)
            : asking.has(tab.id)
              ? ('asks' as const)
              : null
        const shared = tab.by === 'user' && tab.allowed
        const name =
          tab.title || (tab.url ? (addressText(tab.url) ?? tab.url) : t('browser:tabs.blank'))
        list.push({
          key: surfaceKey('browser', tab.id),
          kind: 'browser',
          id: tab.id,
          name,
          ...NOT_A_DOC,
          title: [
            name,
            control
              ? note(control, agent(sessionAgent))
              : tab.released
                ? t('browser:tabs.releasedNote')
                : tab.url,
            shared ? t('shell:surfaces.shared', { agent: agent(sessionAgent) }) : null,
          ]
            .filter(Boolean)
            .join(' · '),
          selected: shown === 'browser' && tab.id === browser?.selected,
          control,
          icon: tab.loading ? <PaneSpinner /> : <SiteMark url={tab.url} />,
          dot: null,
          needs: 0,
          dim: tab.released,
          agent: agent(sessionAgent),
          shared,
        })
      }
    }
    list.push(...singles, ...docs)
    const byKey = new Map(list.map((item) => [item.key, item]))
    return arrangeSurfaceKeys(
      order,
      list.map((item) => item.key),
    ).map((key) => byKey.get(key)!)
  }, [
    t,
    tb,
    hostId,
    sessionAgent,
    shown,
    browser,
    externalBrowser,
    order,
    askingTabs,
    singles,
    docs,
  ])

  // The row remembers where each tab is, so the next one opens after them all.
  const keys = items.map((item) => item.key).join('\n')
  useEffect(() => {
    recordSurfaceOrder(panel, keys ? keys.split('\n') : [])
  }, [panel, keys])

  // A tab opened from a list in the panel goes right after the selected one.
  const selected = items.find((item) => item.selected)?.key ?? null
  useEffect(() => {
    noteSelectedTab(panel, selected)
  }, [panel, selected])

  return items
}

/** What a tab's tooltip says about who uses it. */
const CONTROL_NOTE = {
  agent: 'tabs.agentUsing',
  you: 'tabs.agentWaiting',
  asks: 'tabs.agentAsks',
} as const

/** Shows a tab: its kind in the panel, and the tab within a kind of several. */
function selectSurface(panel: string, item: Pick<SurfaceItem, 'kind' | 'id' | 'key'>): void {
  const sessionId = panelSession(panel)
  if (isDocKind(item.kind)) return selectDoc(panel, item.key)
  toggleSidePane(panel, item.kind, true)
  if (item.kind === 'browser') {
    if (sessionId && item.id !== EXTERNAL_BROWSER_TAB_ID) {
      void window.kettu.browser.selectTab(sessionId, item.id)
    }
  }
}

/**
 * The side panel's head: the row of every tab the session has open, then **+**, and at its right
 * end the count that lists them all while only icons fit, Maximize and the side panel's button.
 * It is as tall as the session's top bar and continues its line.
 */
export function SurfaceTabs({
  panel,
  projectPath,
  maximized,
}: {
  panel: string
  projectPath: string
  maximized: boolean
}) {
  const { t } = useTranslation(['shell', 'browser', 'common'])
  const sessionId = panelSession(panel)
  const readOnly = useSessionsStore((s) =>
    isBotWorkSession(sessionId ? s.byId[sessionId] : undefined),
  )
  const narrow = useNarrowWindow()
  const phone = usePhoneWindow()
  const corneredArea = useCornered()
  const isBotMain = useSessionsStore((s) =>
    sessionId ? s.byId[sessionId]?.origin === 'bot_main' : false,
  )
  // Bot 主对话禁用悬浮看板，其看板标签始终显示在侧边面板标签栏中。
  const boardFloating = useViewStore((s) => !isBotMain && isBoardFloatingNow(s, panel, phone))
  const includeBrowser = !isWeb && !!sessionId
  const items = useSurfaceItems(panel, projectPath, includeBrowser, !boardFloating)
  useGonePluginPanes(panel, hostOfPath(projectPath))
  const browserTabs = useBrowserStore((s) => (sessionId ? s.bySession[sessionId]?.tabs.length : 0))
  const signature = items
    .map(
      (item) =>
        `${item.key}|${item.name}|${item.note}|${item.preview}|${item.selected}|${item.control}|${item.dot?.tone}|${item.needs}`,
    )
    .join('\n')
  const { stripRef, tight } = useTabRowFit(signature)
  const shown = useViewStore((s) => s.sidePane[panel])
  const pages = items.filter(
    (item) => item.kind === 'browser' && item.id !== EXTERNAL_BROWSER_TAB_ID,
  ).length
  const before = useRef(pages)
  // On macOS, maximized with the sidebar collapsed or in a narrow drawer shell, the head sits in
  // the window's top left corner and leaves room for the traffic lights and corner controls.
  const cornered = corneredArea && maximized

  // The pages an earlier run left open come back once their row shows.
  useEffect(() => {
    if (sessionId && includeBrowser) void restorePages(sessionId)
  }, [sessionId, includeBrowser])

  useEffect(() => {
    const was = before.current
    before.current = pages
    if (shown === 'browser' && was > 0 && pages === 0) foldSurface(panel, 'browser')
  }, [shown, pages, panel])

  // Ends what the tab holds, or for a kind of one only takes its tab off the row.
  const drop = useCallback(
    (item: SurfaceItem, pagesLeft: number) => {
      if (item.kind === 'browser') {
        if (!sessionId || item.id === EXTERNAL_BROWSER_TAB_ID) return
        const state = useBrowserStore.getState().bySession[sessionId]
        const closingTab = state?.tabs.find((tab) => tab.id === item.id)
        const endsTakeover =
          item.control === 'you' &&
          (pagesLeft <= 1 || (state?.agentTab === item.id && !closingTab?.opener))
        if (endsTakeover) {
          markTakenOverBrowserTabClosing(sessionId)
          toast(i18n.t('control:note.closed.browserTab'), undefined, { tone: 'info' })
        }
        // The last tab closes the page with it.
        if (pagesLeft > 1) void window.kettu.browser.closeTab(sessionId, item.id)
        else void window.kettu.browser.close(sessionId)
      } else if (item.doc) closeDoc(panel, item.key)
      else if (!isDocKind(item.kind)) {
        if (item.kind === 'swarm' && sessionId) markSwarmAutoOpenDismissed(sessionId)
        removeSideTab(panel, item.kind)
      }
    },
    [panel, sessionId],
  )

  // The selected tab hands the panel to its neighbour, of any kind; closing the last one either
  // collapses the side panel or shows the pane list, according to the user's setting.
  const close = useCallback(
    (item: SurfaceItem) => {
      const next = nextAfterClose(items, item)
      if (next === 'empty' && item.kind === 'browser' && item.control === 'you' && sessionId) {
        markTakenOverBrowserTabClosing(sessionId)
      }
      if (next === 'empty') leaveEmptySidePanel(panel)
      else if (next !== 'keep') selectSurface(panel, next.select)
      drop(item, browserTabs ?? 0)
    },
    [items, panel, sessionId, browserTabs, drop],
  )

  const requestClose = useCallback(
    (item: SurfaceItem) => {
      if (readOnly && isSurfaceKind(item.kind)) return
      if (item.kind !== 'artifact' || mayLeave(item.id)) close(item)
    },
    [close, readOnly],
  )

  // Close others and Close to the right: `keep` takes the panel when the selected tab goes.
  const closeMany = useCallback(
    (targets: SurfaceItem[], keep: SurfaceItem) => {
      const going = targets.filter((item) => {
        if (readOnly && isSurfaceKind(item.kind)) return false
        return item.kind !== 'artifact' || mayLeave(item.id)
      })
      if (going.length === 0) return
      if (going.some((item) => item.selected)) selectSurface(panel, keep)
      let pagesLeft = browserTabs ?? 0
      for (const item of going) {
        drop(item, pagesLeft)
        if (item.kind === 'browser') pagesLeft -= 1
      }
    },
    [panel, browserTabs, drop, readOnly],
  )

  useEffect(
    () =>
      onAppEvent((event) => {
        if (event.kind !== 'close-side-tab') return
        const target = items.find((item) => item.selected)
        if (target && !(readOnly && isSurfaceKind(target.kind))) requestClose(target)
        else if (!target) leaveEmptySidePanel(panel)
      }),
    [items, readOnly, requestClose, panel, projectPath],
  )

  const dragEnded = (event: DragEndEvent) => {
    if (event.canceled) return
    const source = event.operation.source ?? null
    if (!isSortable(source)) return
    const key = String(source.id)
    if (source.index !== source.initialIndex) {
      // Dragging the preview tab keeps it.
      keepDoc(panel, key)
      moveSurfaceTab(
        panel,
        items.map((item) => item.key),
        key,
        source.index,
      )
      return
    }
    // The sensor reads a press held for 200 ms as a drag and drops the click, so select here.
    const item = items.find((other) => other.key === key)
    if (item && event.nativeEvent?.type.startsWith('pointer')) selectSurface(panel, item)
  }

  return (
    <div className={cn('kp-head kp-head--tabs app-region-drag', cornered && 'kp-head--cornered')}>
      {cornered && <CornerControlsSpace className="mr-1" />}
      <div className="kp-head__main">
        <DragDropProvider sensors={tabSensors} onDragEnd={dragEnded}>
          <div
            ref={stripRef}
            role="tablist"
            aria-label={t('shell:surfaces.tabs')}
            className="kp-stabs"
            data-tight={tight || undefined}
          >
            {items.map((item, index) => (
              <SurfaceTab
                key={item.key}
                panel={panel}
                item={item}
                index={index}
                readOnly={readOnly}
                onSelect={() => selectSurface(panel, item)}
                onClose={() => requestClose(item)}
                onCloseOthers={
                  items.some(
                    (other) => other.key !== item.key && !(readOnly && isSurfaceKind(other.kind)),
                  )
                    ? () =>
                        closeMany(
                          items.filter((other) => other.key !== item.key),
                          item,
                        )
                    : null
                }
                onCloseRight={
                  items.slice(index + 1).some((other) => !(readOnly && isSurfaceKind(other.kind)))
                    ? () => closeMany(items.slice(index + 1), item)
                    : null
                }
              />
            ))}
          </div>
        </DragDropProvider>
        <AddMenu panel={panel} projectPath={projectPath} listShown={shown === 'surfaces'} />
      </div>
      <div className="kp-head__tools app-region-no-drag">
        {tight && <CountMenu items={items} onSelect={(item) => selectSurface(panel, item)} />}
        {!phone && !narrow && (
          <PanelButton
            label={maximized ? t('common:pane.restore') : t('common:pane.maximize')}
            onClick={() => useViewStore.setState({ sidePaneMaximized: !maximized })}
          >
            <PaneIcon icon={maximized ? ArrowShrink01Icon : ArrowExpand01Icon} />
          </PanelButton>
        )}
        <PanelButton
          label={t('common:pane.collapse')}
          pressed
          className="kp-head__toggle"
          onClick={() => {
            if (shown === 'swarm' && sessionId) markSwarmAutoOpenDismissed(sessionId)
            closeSidePanel(panel)
          }}
        >
          <PaneIcon icon={SidebarRightIcon} size={16} />
        </PanelButton>
      </div>
    </div>
  )
}

function SurfaceTab({
  panel,
  item,
  index,
  readOnly,
  onSelect,
  onClose,
  onCloseOthers,
  onCloseRight,
}: {
  panel: string
  item: SurfaceItem
  index: number
  readOnly: boolean
  onSelect: () => void
  onClose: () => void
  /** Null where the row has no other tab, or none after this one. */
  onCloseOthers: (() => void) | null
  onCloseRight: (() => void) | null
}) {
  const { t } = useTranslation(['browser', 'common', 'shell'])
  const button = useRef<HTMLButtonElement | null>(null)
  const { ref, handleRef, isDragging } = useSortable({ id: item.key, index })
  // The tab's button is the drag handle, so a press on the close button never starts a drag.
  const setButton = useCallback(
    (element: HTMLButtonElement | null) => {
      button.current = element
      handleRef(element)
    },
    [handleRef],
  )

  // A full row scrolls; a tab selected out of sight, such as one an agent opens, comes into view.
  useEffect(() => {
    if (item.selected) button.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [item.selected])

  const closeLabel = t('browser:actions.closeTab', { name: item.name })
  const surfaceLocked = readOnly && isSurfaceKind(item.kind)
  const mention = !readOnly && item.kind === 'browser' ? 'page' : null
  const hasTopMenuActions = !!mention || (!readOnly && item.shared) || item.preview
  const hasCloseMenuActions = !surfaceLocked || !!onCloseOthers || !!onCloseRight

  return (
    <ContextMenu disabled={!hasTopMenuActions && !hasCloseMenuActions}>
      <ContextMenuTrigger
        ref={ref}
        className="kp-stab"
        data-kind={item.kind}
        data-selected={item.selected || undefined}
        data-control={item.control ?? undefined}
        data-dragging={isDragging || undefined}
        data-dim={item.dim || undefined}
        data-preview={item.preview || undefined}
      >
        {/* Stays mounted while renaming, hidden under the input, so the tab keeps its width. */}
        <button
          ref={setButton}
          type="button"
          role="tab"
          aria-selected={item.selected}
          title={item.title}
          onClick={onSelect}
          onDoubleClick={() => keepDoc(panel, item.key)}
          onAuxClick={(event) => event.button === 1 && onClose()}
          className="kp-stab__btn"
        >
          <span className="kp-stab__icon">
            <TabMark icon={item.icon} control={item.control} />
            {(item.dot || item.needs > 0) && (
              <span aria-hidden className="kp-stab__badge" data-tone={item.dot?.tone ?? 'fox'} />
            )}
          </span>
          <span className="kp-stab__name">
            {item.name}
            {item.note && <span className="kp-stab__note"> {item.note}</span>}
          </span>
          {item.needs > 0 && <span className="kp-stab__needs">{item.needs}</span>}
          {item.dot && (
            <span
              role="img"
              aria-label={item.dot.label}
              className="kp-stab__dot"
              data-tone={item.dot.tone}
            />
          )}
        </button>
        {!surfaceLocked ? (
          <button
            type="button"
            aria-label={closeLabel}
            title={closeLabel}
            onClick={(event) => {
              event.stopPropagation()
              onClose()
            }}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.stopPropagation()
                onClose()
              }
            }}
            className="kp-stab__x"
          >
            <PaneIcon icon={Cancel01Icon} size={11} />
          </button>
        ) : null}
      </ContextMenuTrigger>
      <ContextMenuContent>
        {mention && (
          <ContextMenuItem
            onClick={() =>
              emitAppEvent({
                kind: 'mention-into-composer',
                draft:
                  panelSession(panel) ??
                  newSessionDraftId({ projectPath: newSessionPanelPath(panel) }),
                mention: surfaceMention(mention, item.id),
              })
            }
          >
            <PaneIcon icon={MessageAdd01Icon} size={16} />
            {t('shell:surfaces.reference')}
          </ContextMenuItem>
        )}
        {!readOnly && item.shared && (
          <ContextMenuItem
            onClick={() => {
              const sessionId = panelSession(panel)
              if (!sessionId) return
              if (item.kind === 'browser') {
                void window.kettu.browser.revokeTab(sessionId, item.id)
              }
            }}
          >
            <PaneIcon icon={UnavailableIcon} size={16} />
            {t('shell:surfaces.stopSharing', { agent: item.agent })}
          </ContextMenuItem>
        )}
        {item.preview && (
          <ContextMenuItem onClick={() => keepDoc(panel, item.key)}>
            <PaneIcon icon={PinIcon} size={16} />
            {t('shell:surfaces.keep')}
          </ContextMenuItem>
        )}
        {hasTopMenuActions && hasCloseMenuActions && <ContextMenuSeparator />}
        {!surfaceLocked && (
          <ContextMenuItem onClick={onClose}>
            <PaneIcon icon={Cancel01Icon} size={16} />
            {t('common:actions.close')}
          </ContextMenuItem>
        )}
        {(onCloseOthers || !surfaceLocked) && (
          <ContextMenuItem disabled={!onCloseOthers} onClick={() => onCloseOthers?.()}>
            <PaneIcon icon={CancelCircleIcon} size={16} />
            {t('shell:surfaces.closeOthers')}
          </ContextMenuItem>
        )}
        {(onCloseRight || !surfaceLocked) && (
          <ContextMenuItem disabled={!onCloseRight} onClick={() => onCloseRight?.()}>
            <PaneIcon icon={ArrowRight01Icon} size={16} />
            {t('shell:surfaces.closeRight')}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function SurfaceMenu({ panel, projectPath }: { panel: string; projectPath: string }) {
  const rows = useSurfaceRows(panel)
  const artifacts = useArtifactChoices(panel)
  const panes = usePluginPaneChoices(panel, projectPath)
  return (
    <SurfaceMenuItems
      rows={rows}
      artifacts={artifacts}
      panes={panes}
      onPick={(id: SurfaceRowId) => startSurface(panel, id)}
      onArtifact={(id) => startArtifact(panel, id)}
      onPane={(pane) => startPluginPane(panel, pane)}
    />
  )
}

/** **+**: the side panel's list. While the panel shows the list, **+** only takes the focus to it. */
function AddMenu({
  panel,
  projectPath,
  listShown,
}: {
  panel: string
  projectPath: string
  /** The panel shows the list itself, with the same rows. */
  listShown: boolean
}) {
  const { t } = useTranslation('shell')
  const trigger = (
    <button
      type="button"
      aria-label={t('surfaces.add')}
      className="kp-tool kp-tool--sm app-region-no-drag"
      onClick={listShown ? () => focusSurfaceList(panel) : undefined}
    />
  )
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger render={listShown ? trigger : <DropdownMenuTrigger render={trigger} />}>
          <PaneIcon icon={PlusSignIcon} size={14} />
        </TooltipTrigger>
        <TooltipContent>{t('surfaces.add')}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-68"
        onKeyDown={(event) => runSessionMenuAccelerator(event, isMac)}
      >
        <SurfaceMenu panel={panel} projectPath={projectPath} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const KIND_ORDER = ['browser', 'panes'] as const

/** The count at the row's end while only icons fit: every tab by kind, the shown one checked. */
function CountMenu({
  items,
  onSelect,
}: {
  items: SurfaceItem[]
  onSelect: (item: SurfaceItem) => void
}) {
  const { t } = useTranslation(['shell', 'browser'])
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={t('browser:tabs.all')}
            title={t('browser:tabs.all')}
            className="kp-tool kp-tabcount app-region-no-drag"
          />
        }
      >
        <span>{items.length}</span>
        <PaneIcon icon={ArrowDown01Icon} size={12} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="kp-tablist">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t('browser:tabs.count', { count: items.length })}</DropdownMenuLabel>
        </DropdownMenuGroup>
        {KIND_ORDER.map((kind) => {
          const own = items.filter((item) =>
            kind === 'panes' ? !isSurfaceKind(item.kind) : item.kind === kind,
          )
          if (own.length === 0) return null
          return (
            <DropdownMenuGroup key={kind}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t(`shell:surfaces.kinds.${kind}`)}</DropdownMenuLabel>
              {own.map((item) => (
                <DropdownMenuItem key={item.key} onClick={() => onSelect(item)}>
                  <span className="kp-tablist__mark">{item.icon}</span>
                  <span className="kp-tablist__text">
                    <span className="kp-tablist__name">{item.name}</span>
                  </span>
                  {item.selected && (
                    <PaneIcon icon={Tick02Icon} size={14} className="kp-tablist__check" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The side panel's list in the panel itself, while its row has no tab selected. */
export function SurfacesPane({ panel, projectPath }: { panel: string; projectPath: string }) {
  const { t } = useTranslation(['shell'])
  return (
    <PaneBody>
      <div className="kp-body">
        <PaneEmpty
          icon={<PaneIcon icon={SidebarRightIcon} size={20} />}
          title={t('shell:surfaces.empty.title')}
          text={t('shell:surfaces.empty.text')}
        >
          <div className="mt-4">
            <SurfaceList panel={panel} projectPath={projectPath} />
          </div>
        </PaneEmpty>
      </div>
    </PaneBody>
  )
}
