import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AppShell } from '@renderer/components/affect/app-shell'
import { Toaster, useToastArea } from '@renderer/components/ui/toast'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { ArtifactDialogs } from '@renderer/features/artifacts/artifact-dialogs'
import { ArtifactConsentDialog } from '@renderer/features/artifacts/consent-dialog'
import { FileDragOverlay } from '@renderer/features/files/file-drag-overlay'
import { LinkConfirmHost } from '@renderer/features/session/link-confirm'
import { MediaViewer } from '@renderer/features/session/media/media-viewer'
import { HostBanner } from '@renderer/features/shell/host-banner'
import { LaunchCover } from '@renderer/features/shell/launch-cover'
import { SplitDragProvider } from '@renderer/features/split/session-drag'
import { MainArea } from '@renderer/features/shell/main-area'
import { ShortcutsDialog } from '@renderer/features/shell/shortcuts-dialog'
import { DebugRestartDialog } from '@renderer/features/shell/debug-mode'
import {
  CornerControls,
  CornerDragHole,
  DrawerDragHole,
  PeekDragHole,
  TitleBand,
  TitleBandActions,
} from '@renderer/features/shell/top-bar'
import { NARROW_WINDOW_MAX_WIDTH } from '@renderer/features/shell/narrow'
import { SIDEBAR_WIDTH_STORAGE_KEY, useToolbarStore } from '@renderer/features/shell/toolbar-model'
import { useToolbarLayout } from '@renderer/features/shell/use-toolbar-layout'
import { useSidebarPeek } from '@renderer/features/shell/sidebar-peek'
import { useMobileHistory } from '@renderer/features/shell/use-mobile-history'
import { useMobilePanelSwipe } from '@renderer/features/shell/use-mobile-swipe'
import { QuitConfirm } from '@renderer/features/updates/quit-confirm'
import { CommandConfirmDialog } from '@renderer/features/updates/command-confirm'
import { useInstallWindow } from '@renderer/features/settings/harness-install'
import { ReleaseNotesDialog } from '@renderer/features/updates/release-notes-dialog'
import { UpdateDialog } from '@renderer/features/updates/update-dialog'
import { SidebarList, SidebarNotices } from '@renderer/features/sidebar/app-sidebar'
import { useLocalShellFooter } from '@renderer/features/sidebar/local-shell-footer'
import { SidebarHeadActions } from '@renderer/features/sidebar/sidebar-head-actions'
import { useSidebarNav } from '@renderer/features/sidebar/sidebar-nav'
import { ArchiveConfirmDialog } from '@renderer/features/sidebar/archive-confirm'
import { CloseAllTerminalsDialog } from '@renderer/features/terminal/close-all-terminals'
import { SearchDialog } from '@renderer/features/search/search-dialog'
import { ReportDialog } from '@renderer/features/report/report-dialog'
import { SignInsDialog } from '@renderer/features/browser/sign-ins-dialog'
import { useReportNotices } from '@renderer/features/report/report-notices'
import { hasBand, isWeb } from '@renderer/lib/platform'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import {
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  clampSidebarWidth,
} from '@renderer/lib/toolbar-fold'
import { readJson, writeJson } from '@renderer/lib/storage'
import { cn } from '@renderer/lib/utils'
import { useOverlayPresence } from '@renderer/stores/overlays'
import { prefersReducedMotion } from '@renderer/stores/settings'
import { showSearch, useViewStore } from '@renderer/stores/view'
import { useKeyboardShortcuts } from './shortcuts'
import { useAttentionNotices } from './attention-notices'
import { useActionLog, useAppCommands } from './commands'
import { QuitHint } from './quit-hint'

const SettingsPage = lazy(() => import('@renderer/features/settings/settings-page'))
// What an install of a harness brings, shown before it runs; loaded once an Install first opens it.
const InstallWindow = lazy(() => import('@renderer/features/settings/install-window'))

export function App() {
  const settingsOpen = useViewStore((s) => s.settings.open)
  // Settings stays mounted once loaded, so it closes with its own exit.
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  if (settingsOpen && !settingsLoaded) setSettingsLoaded(true)
  const installMounted = useInstallWindow((s) => s.mounted)
  useKeyboardShortcuts()
  useAppCommands()
  useAttentionNotices()
  useActionLog()
  useReportNotices()
  useMobileHistory()

  return (
    <TooltipProvider delay={500}>
      <div className="h-svh min-h-0 overflow-hidden">
        <div className="relative flex h-full w-full flex-col">
          <HostBanner />
          <div className="relative min-h-0 flex-1">
            {/* The workbench stays in view under Settings, which opens over it. */}
            <div
              inert={settingsOpen}
              // Isolate the workbench's own stacking layers (such as corner controls raised over a
              // narrow or peeking sidebar) beneath full-window overlays like Settings and dialogs.
              className="absolute inset-0 isolate"
            >
              {/* One drag scope for the sidebar and the main area: a session's row drags into
                  the split. */}
              <SplitDragProvider>
                <Workbench />
              </SplitDragProvider>
            </div>
            {settingsLoaded && (
              <Suspense fallback={null}>
                <SettingsPage />
              </Suspense>
            )}
          </div>
        </div>
        <LaunchCover />
        <QuitConfirm />
        <UpdateDialog />
        <ReleaseNotesDialog />
        <CommandConfirmDialog />
        {installMounted && (
          <Suspense fallback={null}>
            <InstallWindow />
          </Suspense>
        )}
        {!isWeb && <DebugRestartDialog />}
        <ArtifactDialogs />
        <ArtifactConsentDialog />
        <MediaViewer />
        <ShortcutsDialog />
        <SearchDialog />
        <ArchiveConfirmDialog />
        <CloseAllTerminalsDialog />
        <ReportDialog />
        {/* Kettu's browser, which sign-ins are brought into, runs in the desktop app alone. */}
        {!isWeb && <SignInsDialog />}
        <LinkConfirmHost />
        <FileDragOverlay />
        <Toaster />
        <QuitHint />
      </div>
    </TooltipProvider>
  )
}

// The sidebar's width as last set, kept across launches.
const SIDEBAR_WIDTH = SIDEBAR_WIDTH_STORAGE_KEY

// Made once, so the frame's renders for its own props pass over them; each follows its stores.
const SIDEBAR_HEAD_ACTIONS = <SidebarHeadActions />
const SIDEBAR_LIST = <SidebarList />
const SIDEBAR_NOTICES = <SidebarNotices />
const CORNER = <CornerControls />

/**
 * The window: App Shell's frame with Kettu's sidebar, the corner's toggle, Back and Forward, and
 * the main area's sheets on the desk.
 */
function Workbench() {
  const { t } = useTranslation('sidebar')
  const searchKey = useFormattedShortcut('searchSessions')
  const collapsed = useViewStore((s) => s.sidebarCollapsed)
  const drawer = useViewStore((s) => s.sidebarDrawer)
  const nav = useSidebarNav()
  const footer = useLocalShellFooter()
  const peek = useViewStore((s) => s.sidebarPeek)
  const frame = useRef<HTMLDivElement>(null)
  useSidebarPeek(frame)
  useToolbarLayout(frame)
  useMobilePanelSwipe(frame)
  // Desktop narrow drawer suspends window drag regions and freezes native browser views under it.
  useOverlayPresence(!isWeb && drawer, { dismissible: true })
  const [initial] = useState(() => clampSidebarWidth(readJson(SIDEBAR_WIDTH, 0)))
  const save = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(save.current), [])
  // Opening a place, Settings or Search from the drawer puts the drawer away, as App Shell's own
  // nav does.
  useEffect(
    () =>
      useViewStore.subscribe((state, previous) => {
        if (!state.sidebarDrawer) return
        if (
          state.main !== previous.main ||
          (state.settings.open && !previous.settings.open) ||
          (state.searchOpen && !previous.searchOpen)
        )
          useViewStore.setState({ sidebarDrawer: false })
      }),
    [],
  )
  return (
    <div ref={frame} className="relative h-full">
      <TitleBand />
      <AppShell
        className={cn(
          'kettu-frame',
          hasBand && 'kettu-band',
          peek === 'closing' && 'kettu-peek-out',
        )}
        chrome="mac"
        lights={false}
        workspacePlacement="none"
        header={false}
        sideCards={false}
        {...nav}
        {...footer}
        list={SIDEBAR_LIST}
        footCards={SIDEBAR_NOTICES}
        sidebarActions={SIDEBAR_HEAD_ACTIONS}
        onSearch={() => showSearch(true)}
        collapsed={collapsed}
        onCollapsedChange={(next) => useViewStore.setState({ sidebarCollapsed: next })}
        drawer={drawer}
        onDrawerChange={(open) => useViewStore.setState({ sidebarDrawer: open })}
        peek={peek !== null}
        sidebarWidth={{
          default: SIDEBAR_WIDTH_DEFAULT,
          min: SIDEBAR_WIDTH_MIN,
          max: SIDEBAR_WIDTH_MAX,
          initial,
        }}
        onSidebarWidthChange={(width) => {
          useToolbarStore.setState({ sidebarWidth: Math.round(width) })
          clearTimeout(save.current)
          save.current = setTimeout(() => writeJson(SIDEBAR_WIDTH, width), 300)
        }}
        corner={CORNER}
        labels={{
          search: t('nav.searchField'),
          searchKey,
          menu: t('nav.label'),
          resize: t('nav.resize'),
          openSidebar: t('nav.openSidebar'),
        }}
      >
        {MAIN_FRAME}
      </AppShell>
      <CornerDragHole />
      <TitleBandActions />
      {!isWeb && drawer && <DrawerDragHole />}
      {peek && <PeekDragHole />}
    </div>
  )
}

/**
 * The main area. A toggle slides the sidebar: the content takes its final width at once, held to
 * the right edge, so the thread lays out once while the frame's columns move around it. The frame
 * cuts the sheets to its shape and a wing of sheet fills it while it is wider than they are, so
 * the sheet's edge follows the slide.
 */
function MainFrame() {
  const collapsed = useViewStore((s) => s.sidebarCollapsed)
  const frame = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const wing = useRef<HTMLSpanElement>(null)
  const was = useRef(collapsed)
  // The frame's width as last laid out. The frame does not change width on a toggle, so reading it
  // here keeps the toggle from forcing a layout of the whole window inside the click.
  const appWidth = useRef(0)
  useToastArea('main', content)

  useLayoutEffect(() => {
    const app = frame.current?.closest<HTMLElement>('.ui-as-app')
    if (!app) return
    const observer = new ResizeObserver(([entry]) => {
      const size = entry?.borderBoxSize[0]?.inlineSize
      if (size !== undefined) appWidth.current = Math.round(size)
    })
    observer.observe(app)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (was.current === collapsed) return
    was.current = collapsed
    const box = frame.current
    const inner = content.current
    const app = box?.closest<HTMLElement>('.ui-as-app')
    const main = box?.parentElement
    // A narrow window's sidebar is a drawer over the page, which does not move.
    if (!box || !inner || !wing.current || !app || !main || prefersReducedMotion()) return
    const appW = appWidth.current || app.clientWidth
    if (appW <= NARROW_FRAME) return
    // The first column's width it glides to: the sidebar's, or the desk's gap once collapsed.
    const rawSide = parseFloat(getComputedStyle(app).getPropertyValue('--side-col'))
    const side = Number.isFinite(rawSide)
      ? rawSide
      : (app.querySelector<HTMLElement>(':scope > .ui-as-side')?.offsetWidth ?? 0)
    const width = appW - side - parseFloat(getComputedStyle(main).paddingRight)
    inner.style.width = `${width}px`
    // Over the sheets' rounded left edge, so the two meet as one sheet.
    wing.current.style.right = `${width - parseFloat(getComputedStyle(box).borderTopLeftRadius)}px`
    box.dataset.sliding = ''
    const end = () => {
      inner.style.width = ''
      wing.current?.style.removeProperty('right')
      delete box.dataset.sliding
      app.removeEventListener('transitionend', onEnd)
      clearTimeout(timer)
    }
    const onEnd = (event: TransitionEvent) => {
      if (event.target === app && event.propertyName === 'grid-template-columns') end()
    }
    app.addEventListener('transitionend', onEnd)
    // The columns' glide lasts 420 ms; a slide that never reports its end still ends.
    const timer = setTimeout(end, 700)
    return end
  }, [collapsed])

  return (
    <div ref={frame} className="kettu-slide relative flex h-full justify-end rounded-card">
      <div ref={content} className="isolate h-full w-full min-w-0 shrink-0">
        {MAIN_AREA}
      </div>
      <span ref={wing} aria-hidden className="kettu-slide__wing" />
    </div>
  )
}

// App Shell's own width for a narrow window (< 760px), where the sidebar becomes a drawer.
const NARROW_FRAME = NARROW_WINDOW_MAX_WIDTH

// Made once, so a toggle that renders the frame passes over the main area, which follows its stores.
const MAIN_AREA = <MainArea />
const MAIN_FRAME = <MainFrame />
