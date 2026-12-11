import { create } from 'zustand'
import { BOARD_SECTION_IDS, normalizeBoardSectionOrder, type BoardSectionId } from '@shared/board'
import { readJson, writeJson } from '@renderer/lib/storage'
import { useSessionsStore } from './sessions'
import { hasSessionSidePanel, openSession, toggleBoard } from './view'

const ORDER_KEY = 'board.sectionOrder'
const OPEN_KEY = 'board.sectionOpen'

export interface BoardFocusRequest {
  sessionId: string
  section: BoardSectionId
  expandDrawer?: boolean
  seq: number
}

interface BoardStore {
  /** By session id: the live items the board's button has counted as seen. */
  seen: Record<string, readonly string[]>
  /** User-ordered sequence of the four flat board sections. */
  sectionOrder: BoardSectionId[]
  /** Whether each section is expanded (persisted across sessions). */
  sectionOpen: Record<BoardSectionId, boolean>
  /** Per-session, per-section `+N` history/overflow drawer expansion state. */
  historyOpen: Record<string, Partial<Record<BoardSectionId, boolean>>>
  /** One-shot request from sidebar overflow links to reveal and focus a board section. */
  focusRequest: BoardFocusRequest | null
}

function defaultOpen(): Record<BoardSectionId, boolean> {
  return { agents: true, terminals: true, artifacts: true }
}

function readSectionOrder(): BoardSectionId[] {
  return normalizeBoardSectionOrder(readJson<unknown>(ORDER_KEY, BOARD_SECTION_IDS))
}

function readSectionOpen(): Record<BoardSectionId, boolean> {
  const raw = readJson<unknown>(OPEN_KEY, null)
  const base = defaultOpen()
  if (!raw || typeof raw !== 'object') return base
  const record = raw as Record<string, unknown>
  for (const id of BOARD_SECTION_IDS) {
    if (typeof record[id] === 'boolean') base[id] = record[id]
  }
  return base
}

let focusSeq = 0

export const useBoardStore = create<BoardStore>(() => ({
  seen: {},
  sectionOrder: readSectionOrder(),
  sectionOpen: readSectionOpen(),
  historyOpen: {},
  focusRequest: null,
}))

export function setBoardSectionOrder(order: readonly BoardSectionId[]): void {
  const normalized = normalizeBoardSectionOrder(order)
  writeJson(ORDER_KEY, normalized)
  useBoardStore.setState({ sectionOrder: normalized })
}

export function moveBoardSection(from: number, to: number): void {
  const current = useBoardStore.getState().sectionOrder
  if (from < 0 || to < 0 || from >= current.length || to >= current.length || from === to) return
  const next = [...current]
  const [moved] = next.splice(from, 1)
  if (!moved) return
  next.splice(to, 0, moved)
  setBoardSectionOrder(next)
}

export function setBoardSectionOpen(section: BoardSectionId, open: boolean): void {
  useBoardStore.setState((s) => {
    if (s.sectionOpen[section] === open) return s
    const next = { ...s.sectionOpen, [section]: open }
    writeJson(OPEN_KEY, next)
    return { sectionOpen: next }
  })
}

export function toggleBoardSection(section: BoardSectionId): void {
  const open = useBoardStore.getState().sectionOpen[section]
  setBoardSectionOpen(section, !open)
}

export function setBoardHistoryOpen(
  sessionId: string,
  section: BoardSectionId,
  open: boolean,
): void {
  useBoardStore.setState((s) => {
    const current = s.historyOpen[sessionId]
    if (current?.[section] === open) return s
    return {
      historyOpen: {
        ...s.historyOpen,
        [sessionId]: { ...current, [section]: open },
      },
    }
  })
}

/**
 * Focuses `sessionId`, opens its Board tab, expands `section` (and optionally its `+N` drawer),
 * and signals the mounted BoardPane to scroll that section into view.
 */
export function openBoardSection(
  sessionId: string,
  projectPath: string,
  section: BoardSectionId,
  options?: { expandDrawer?: boolean },
): void {
  const isBotMain = useSessionsStore.getState().byId[sessionId]?.origin === 'bot_main'
  if (isBotMain || !hasSessionSidePanel(sessionId)) return
  openSession(sessionId, projectPath)
  toggleBoard(sessionId, true)
  setBoardSectionOpen(section, true)
  if (options?.expandDrawer) {
    setBoardHistoryOpen(sessionId, section, true)
  }
  focusSeq += 1
  useBoardStore.setState({
    focusRequest: {
      sessionId,
      section,
      expandDrawer: options?.expandDrawer,
      seq: focusSeq,
    },
  })
}

export function clearBoardFocusRequest(seq: number): void {
  useBoardStore.setState((s) => (s.focusRequest?.seq === seq ? { focusRequest: null } : s))
}
