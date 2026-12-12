import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  useDefaultLayout,
  useGroupRef,
  usePanelRef,
  type Layout,
  type LayoutChangedMeta,
} from 'react-resizable-panels'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@renderer/components/ui/resizable'
import { useToastArea } from '@renderer/components/ui/toast'
import { LinkSessionContext } from '@renderer/features/session/open-link'
import { layoutStorage } from '@renderer/lib/storage'
import { cn } from '@renderer/lib/utils'
import { useSessionsStore } from '@renderer/stores/sessions'
import { prefersReducedMotion } from '@renderer/stores/settings'
import {
  botOfPanel,
  panelSession,
  shownDoc,
  useViewStore,
  visibleSidePane,
  type SidePane,
} from '@renderer/stores/view'
import { artifactKind, type ArtifactKind } from '@renderer/features/artifacts/model'
import { useArtifactsStore } from '@renderer/stores/artifacts'
import { useNarrowWindow, usePhoneWindow } from './narrow'
import { OverlayBoundaryContext } from './overlay-boundary'
import { SHEET, SHEET_PANEL } from './sheet'
import { createShellResizeDeferrer } from './shell-resize'
import {
  clearPaneGlideDom,
  finishPaneGlideState,
  initialPaneGlideState,
  nextPaneGlideState,
  preparePaneGlideDom,
  readTranslateX,
  SIDE_PANEL_GLIDE_MS,
} from './side-panel-glide'
import { SurfacesPane, SurfaceTabs } from './surface-tabs'

const ArtifactViewer = lazy(() => import('@renderer/features/artifacts/artifact-viewer'))
const RequestsPane = lazy(() => import('@renderer/features/requests/requests-pane'))
const BoardPane = lazy(() => import('@renderer/features/board/board-pane'))
const SwarmPane = lazy(() => import('@renderer/features/swarm/swarm-pane'))
const SideChatPane = lazy(() => import('@renderer/features/side-chat/side-chat-rail'))
const ArtifactsListPane = lazy(() => import('@renderer/features/artifacts/side-list'))
const PluginPane = lazy(() => import('@renderer/features/plugin-views/plugin-pane'))
const BrowserPane = lazy(() =>
  import('@renderer/features/browser/browser-pane').then((module) => ({
    default: module.BrowserPane,
  })),
)

// The content and the panel share one minimum width.
const MIN_WIDTH = 360
// Latest measured pane area width; kept outside React state because it is only read when opening
// an artifact panel and must not re-render the whole workspace on every resize frame.
let lastAreaWidth = 0
// The panel keeps one width whatever tab it shows.
const PANEL = { id: 'side-panel', defaultSize: '480px', minSize: MIN_WIDTH } as const
// An artifact opens the panel at the width tier its kind reads at: the middle one for a canvas, a
// deck or a web page, whose page list, slides and laid-out pages want the room; a document reads
// narrow. Only while the content beside it keeps room to read.
const ARTIFACT_PANEL: Record<ArtifactKind, number | null> = {
  canvas: 648,
  slides: 648,
  web: 648,
  document: null,
  sheet: 648,
}
const CONTENT_ROOM = 560

/**
 * The pane the side panel holds and how it moves. Opening or closing glides the pane on the
 * compositor; a closed pane stays until its glide ends. Switching panes or sessions, dragging and
 * resizing the window do not glide.
 */
function usePaneGlide(
  panel: string | null,
  projectPath: string,
  pane: SidePane | undefined,
  maximized: boolean,
  phone: boolean,
) {
  const [state, setState] = useState(() => ({
    glide: initialPaneGlideState(panel, pane, maximized),
    projectPath,
  }))
  const currentHeldPanel = state.glide.heldPanel
  const heldSessionId = currentHeldPanel ? panelSession(currentHeldPanel) : null
  const heldBotMain = useSessionsStore(
    (s) =>
      (currentHeldPanel ? botOfPanel(currentHeldPanel) !== null : false) ||
      (heldSessionId ? s.byId[heldSessionId]?.origin === 'bot_main' : false),
  )
  const heldPanelClosed = useViewStore((s) =>
    currentHeldPanel && currentHeldPanel !== panel
      ? visibleSidePane(s, currentHeldPanel, {
          phone,
          botMain: heldBotMain,
        }) === undefined
      : false,
  )
  const nextGlide = nextPaneGlideState(state.glide, {
    panel,
    pane,
    maximized,
    reducedMotion: prefersReducedMotion(),
    heldPanelClosed,
  })
  const nextProjectPath = nextGlide.heldPanel === panel ? projectPath : state.projectPath
  if (nextGlide !== state.glide || nextProjectPath !== state.projectPath) {
    setState({ glide: nextGlide, projectPath: nextProjectPath })
  }
  const { held, heldPanel, glide, wasMaximized } = nextGlide
  const cancelGlide = useCallback(() => {
    setState((current) => {
      const finished = finishPaneGlideState(current.glide)
      return finished === current.glide ? current : { ...current, glide: finished }
    })
  }, [])
  useEffect(() => {
    if (!glide) return
    const timer = setTimeout(() => {
      setState((current) => {
        const finished = finishPaneGlideState(current.glide)
        return finished === current.glide ? current : { ...current, glide: finished }
      })
    }, SIDE_PANEL_GLIDE_MS)
    return () => clearTimeout(timer)
  }, [glide])
  return {
    held,
    heldPanel,
    heldProjectPath: nextProjectPath,
    glide,
    wasMaximized,
    cancelGlide,
  }
}

/**
 * The main area with the side panel on its right: its session's, or New session's in its project
 * (or in split view, a retained unfocused pane's panel while the focused pane has none), with one
 * row of tabs for everything open there. Opening or closing it glides the content's edge as App
 * Shell's work area does. Maximized, the panel covers the whole area while the layout underneath
 * keeps its sizes. Dragging the edge past the content's minimum folds the content away and
 * maximizes the panel.
 */
export function SidePanelArea({
  projectPath,
  panel,
  children,
}: {
  projectPath: string
  /** Null at New session with No project, which has no side panel. */
  panel: string | null
  children: ReactNode
}) {
  // Narrow windows (< 760 px) and phones have no room for two 360 px panes side by side, so an
  // open side panel overlays the main area instead of squeezing or clipping either column.
  const narrow = useNarrowWindow()
  const phone = usePhoneWindow()
  const compactPane = phone || narrow
  const panelSessionId = panel ? panelSession(panel) : null
  const panelBotMain = useSessionsStore(
    (s) =>
      (panel ? botOfPanel(panel) !== null : false) ||
      (panelSessionId ? s.byId[panelSessionId]?.origin === 'bot_main' : false),
  )
  const pane = useViewStore((s) => visibleSidePane(s, panel, { phone, botMain: panelBotMain }))
  const maximized = (useViewStore((s) => s.sidePaneMaximized) || compactPane) && !!pane
  const { held, heldPanel, heldProjectPath, glide, wasMaximized, cancelGlide } = usePaneGlide(
    panel,
    projectPath,
    pane,
    maximized,
    phone,
  )
  const renderPanel = heldPanel
  const renderProjectPath = heldProjectPath
  const doc = useViewStore((s) => shownDoc(s, renderPanel))
  const artifactId = doc?.kind === 'artifact' ? doc.id : undefined
  const artifactWidth = useArtifactsStore((s) => {
    const shown = artifactId ? s.list?.find((a) => a.id === artifactId) : undefined
    return shown ? ARTIFACT_PANEL[artifactKind(shown)] : null
  })
  const fits = artifactWidth !== null && lastAreaWidth - artifactWidth >= CONTENT_ROOM
  const openSize = fits ? `${artifactWidth}px` : PANEL.defaultSize
  // Taken once as the panel opens; what it shows next keeps the width it has.
  const [opensAt, setOpensAt] = useState({ open: !!held, size: openSize })
  if (opensAt.open !== !!held) {
    setOpensAt({ open: !!held, size: held ? openSize : opensAt.size })
  }
  const layout = useDefaultLayout({
    id: 'side-panel',
    panelIds: held ? ['content', PANEL.id] : ['content'],
    storage: layoutStorage,
    onlySaveAfterUserInteractions: true,
  })
  const groupRef = useGroupRef()
  const areaRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area) return
    const syncWidth = () => {
      const next = Math.round(area.clientWidth)
      if (next > 0) lastAreaWidth = next
    }
    const resizeDefer = createShellResizeDeferrer(area, syncWidth)
    const observer = new ResizeObserver(([entry]) => {
      if (resizeDefer.defer()) return
      if (entry) lastAreaWidth = Math.round(entry.contentRect.width)
    })
    observer.observe(area)
    return () => {
      resizeDefer.dispose()
      observer.disconnect()
    }
  }, [])
  const contentRef = usePanelRef()
  const contentBox = useRef<HTMLDivElement>(null)
  const sidePanelBox = useRef<HTMLDivElement>(null)
  const [mainCol, setMainCol] = useState<HTMLDivElement | null>(null)
  const paneRef = usePanelRef()
  // The layout before the drag that folds the content, which Restore brings back.
  const settled = useRef<Layout | null>(null)
  const [folded, setFolded] = useState(false)
  const overlayGlide = maximized || compactPane || folded || (glide === 'close' && wasMaximized)
  const interruptedTx = useRef<number | null>(null)
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area || !glide) {
      interruptedTx.current = null
      clearPaneGlideDom(area)
      return
    }
    const sideEl = sidePanelBox.current
    const gapPx = Number.parseFloat(getComputedStyle(area).getPropertyValue('--sheet-gap')) || 8
    const previousTx = interruptedTx.current
    interruptedTx.current = null
    preparePaneGlideDom({
      area,
      content: contentBox.current,
      sidePanel: sideEl,
      glide,
      overlay: overlayGlide,
      gapPx,
      previousTx,
    })
    return () => {
      if (area.dataset.glideReady === 'split' && sideEl) {
        interruptedTx.current = readTranslateX(getComputedStyle(sideEl).transform)
      } else {
        interruptedTx.current = null
      }
      clearPaneGlideDom(area)
    }
  }, [glide, overlayGlide])
  // Toasts centre over the content, clear of the pane's native page; once the pane covers the
  // area they centre over all of it.
  useToastArea('content', contentBox, !maximized && !folded)
  // Layout changes made here wait a frame, out of the library's own callback.
  const onLayoutChanged = (next: Layout, meta: LayoutChangedMeta) => {
    if (!contentRef.current?.isCollapsed()) {
      settled.current = next
      layout.onLayoutChanged(next, meta)
      return
    }
    if (meta.isUserInteraction) {
      const back = settled.current
      useViewStore.setState({ sidePaneMaximized: true })
      requestAnimationFrame(() => {
        if (back) groupRef.current?.setLayout(back)
        else contentRef.current?.expand()
      })
      return
    }
    // A narrower window folds it too. While both still fit, the pane gives way instead; otherwise
    // it unfolds once the window grows again.
    requestAnimationFrame(() => {
      if ((paneRef.current?.getSize().inPixels ?? 0) >= MIN_WIDTH * 2) {
        contentRef.current?.resize(MIN_WIDTH)
      }
    })
  }

  return (
    <ResizablePanelGroup
      orientation="horizontal"
      groupRef={groupRef}
      elementRef={areaRef}
      defaultLayout={layout.defaultLayout}
      onLayoutChanged={onLayoutChanged}
      className="kettu-pane-area relative"
      data-glide={glide ?? undefined}
      style={SHEET_PANEL}
    >
      <ResizablePanel
        id="content"
        panelRef={contentRef}
        elementRef={contentBox}
        minSize={MIN_WIDTH}
        collapsible
        onResize={(size) => setFolded(size.inPixels === 0)}
        className="min-w-0"
        style={SHEET_PANEL}
      >
        {/* Under the maximized panel, or folded away, the content keeps its state but is not
            rendered, and its sheet's edge gives way to the panel's. */}
        <div
          ref={setMainCol}
          inert={maximized || folded}
          className={cn('kp-main-col', (maximized || folded) && '[content-visibility:hidden]')}
        >
          {/* 右侧面板展开且主列可见时，向主列内的悬停预览提供边界约束，避免越过中缝覆盖浏览器原生视图。 */}
          <OverlayBoundaryContext value={held && !maximized && !folded ? mainCol : null}>
            <div className="kp-main-col__body">{children}</div>
          </OverlayBoundaryContext>
        </div>
        {glide === 'open' && !overlayGlide && (
          <span aria-hidden className="kp-glide-wing-clip">
            <span className="kp-glide-wing" />
          </span>
        )}
      </ResizablePanel>
      {held && (
        <>
          {/* The desk between the two sheets, with a faint line along it while it is dragged. */}
          <ResizableHandle
            onPointerDown={() => {
              if (glide) cancelGlide()
            }}
            className={cn(
              'kp-resizer app-region-no-drag w-(--sheet-gap)',
              maximized && 'pointer-events-none',
            )}
          />
          <ResizablePanel
            panelRef={paneRef}
            elementRef={sidePanelBox}
            {...PANEL}
            defaultSize={opensAt.size}
            groupResizeBehavior="preserve-pixel-size"
            className="min-w-0"
            style={SHEET_PANEL}
          >
            {renderPanel && (
              <LinkSessionContext value={panelSession(renderPanel)}>
                <div
                  data-side-panel={renderPanel}
                  data-pane={held}
                  data-maximized={maximized || (glide === 'close' && wasMaximized) || undefined}
                  className={cn('kp-pane', SHEET)}
                >
                  <SurfaceTabs
                    panel={renderPanel}
                    projectPath={renderProjectPath}
                    maximized={maximized}
                  />
                  <Suspense fallback={<div className="min-h-0 flex-1" />}>
                    {held === 'browser' ? (
                      <BrowserPane panel={renderPanel} maximized={maximized} />
                    ) : held === 'surfaces' ? (
                      <SurfacesPane panel={renderPanel} projectPath={renderProjectPath} />
                    ) : held === 'requests' ? (
                      <RequestsPane key={renderPanel} panel={renderPanel} />
                    ) : held === 'board' ? (
                      <BoardPane sessionId={renderPanel} />
                    ) : held === 'swarm' ? (
                      <SwarmPane panel={renderPanel} maximized={maximized} />
                    ) : held === 'sideChat' ? (
                      <SideChatPane key={renderPanel} sessionId={renderPanel} />
                    ) : held === 'artifacts' ? (
                      <ArtifactsListPane panel={renderPanel} projectPath={renderProjectPath} />
                    ) : held === 'plugin' ? (
                      <PluginPane panel={renderPanel} projectPath={renderProjectPath} />
                    ) : (
                      artifactId && (
                        <ArtifactViewer
                          key={artifactId}
                          where="panel"
                          projectPath={renderProjectPath}
                          panel={renderPanel}
                          id={artifactId}
                          maximized={maximized}
                        />
                      )
                    )}
                  </Suspense>
                </div>
              </LinkSessionContext>
            )}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )
}
