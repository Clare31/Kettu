import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Popover } from '@base-ui/react/popover'
import { SparklesIcon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { DelegateTargetAgent } from '@shared/agent-host'
import { AshareSubmenu, type AshareNavigation } from './ashare-submenu'
import {
  ASHARE_MENTION_LIMIT,
  ashareMentionKey,
  referencedAshareMentions,
  type AshareArchiveRecord,
} from '@shared/ashare-mentions'
import { SESSION_MENTION_LIMIT, type GrantedBotSessionRow } from '@shared/bot-session-mentions'
import { removeMentionTrigger, resolveMentionMenuLayout } from '@shared/mention-menu'
import { isSkillCommand, type AgentId, type SlashCommand } from '@shared/thread'
import { AgentMark } from '@renderer/components/agents/agent-mark'
import { Spinner } from '@renderer/components/ui/spinner'
import { toast } from '@renderer/components/ui/toast'
import {
  addDraftAshareMentions,
  stockInput,
  useDraftAshareMentions,
  useAshareMentionCandidates,
  type AshareSectorCandidate,
} from '@renderer/features/ashare/ashare-mentions'
import { Glyph } from '@renderer/features/shell/glyph'
import { SWARM_ICON } from '@renderer/features/swarm/swarm-icon'
import { isMultiAgentSlashCommand } from '@renderer/features/swarm/swarm-model'
import '@renderer/features/swarm/swarm.css'
import { menuCollisionPadding } from '@renderer/lib/platform'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import { cn } from '@renderer/lib/utils'
import { PLUGIN_REF_LIMITS } from '@shared/plugin-refs'
import type { BotView } from '@shared/bots'
import { BotAvatar } from '@renderer/features/bots/bot-avatar'
import { sortedBots, useBotsStore } from '@renderer/stores/bots'
import { useSessionsStore } from '@renderer/stores/sessions'
import { loadKettuCommands } from '@renderer/stores/kettu-commands'
import { useOverlayPresence } from '@renderer/stores/overlays'
import { TextDialog, type TextDialogTarget } from '../attachments/text-dialog'
import { ArtifactPickerPopover, AttachedArtifactChips } from './artifact-picker'
import { useArtifactDrop } from './artifact-drop'
import { AttachmentTray } from './attachment-tray'
import { attachMention } from './attachments'
import { BrowserAnnotationChips } from './browser-annotation-chips'
import { DelegateAgentPickerPopover, DelegateRecipientChip } from './delegate-picker'
import {
  isSelectableDelegateAgent,
  setDraftDelegateTarget,
  useDraftDelegateTarget,
  type DelegateTarget,
} from './delegation'
import { BOT_DRAFT_PREFIX } from './drafts'
import { ComposerEditor } from './editor'
import {
  BrowseFilesMentionItem,
  BrowserTabMentionItem,
  DelegateAgentMentionItem,
  MentionDivider,
  MentionFooter,
  MentionHeading,
  MentionItem,
  PluginGroupHeading,
  PluginGroupNote,
  PluginItem,
  ProjectSessionMentionItem,
  AshareStockMentionItem,
  AshareSectorMentionItem,
} from './mention-popover'
import { useMentionBrowserTabs, type BrowserTabMentionRow } from './mention-surfaces'
import {
  disambiguateMentionDirs,
  mentionAttachName,
  mentionAt,
  mentionInsertName,
  mentionShown,
  moveHighlight,
  popoverKey,
  replaceMention,
  type MentionRow,
} from './mentions'
import {
  POPOVER_SIDE_OFFSET,
  resolvePopoverPlacement,
  viewportBounds,
  type PopoverKind,
  type PopoverSide,
} from './popover-position'
import { usePromptChips } from './prompt-chips'
import { ResizeGrip } from './resize-grip'
import { commandSourceName } from './command-source'
import {
  applySlashChoice,
  keepsCompletedSlash,
  orderSlashMatches,
  slashAt,
  slashPopoverAt,
  type CompletedSlash,
} from './slash'
import { slashKeys } from './slash-list'
import { addDraftMention } from './plugin-mentions'
import {
  addDraftSessionMention,
  useBotGrantedSessions,
  useMentionDelegateAgents,
} from './session-mentions'
import { useMentionList, type MentionList } from './use-mention-list'
import {
  usePluginMentions,
  type PluginMentionGroup,
  type PluginMentions,
  type PluginRow,
} from './use-plugin-mentions'
import { useBoxText, type PromptBoxState } from './use-prompt-box'

// The box both composers share, the session's and New session's: the text with its slash, `@`,
// and `#` popovers and the attachments, kept in a draft, inside the Chat Composer's writing area.
// What sends, and how, is each one's own.

type BotMentionRow = { kind: 'bot'; bot: BotView }
type DelegateAgentMentionRow = { kind: 'delegate_agent'; agent: DelegateTargetAgent }
type ProjectSessionMentionRow = { kind: 'project_session'; session: GrantedBotSessionRow }
type AshareMentionRow =
  | { kind: 'ashare_stock'; archive: AshareArchiveRecord }
  | { kind: 'ashare_sector'; sector: AshareSectorCandidate }
type BrowseFilesMentionRow = { kind: 'browse_files' }
const BROWSE_FILES_ROW: BrowseFilesMentionRow = { kind: 'browse_files' }

type PopoverItem =
  | SlashCommand
  | BotMentionRow
  | DelegateAgentMentionRow
  | ProjectSessionMentionRow
  | AshareMentionRow
  | BrowseFilesMentionRow
  | MentionRow
  | BrowserTabMentionRow
  | PluginRow

/** What the `@` mention popover shows across delegation/Bot/session targets and workspace resources. */
interface MentionView extends MentionList {
  inBotChat: boolean
  fileBrowseMode: boolean
  projectSessions: ProjectSessionMentionRow[]
  ashare: AshareMentionRow[]
  showEmptySessionsNote: boolean
  hasBotGrants: boolean
  bots: BotMentionRow[]
  delegateAgents: DelegateAgentMentionRow[]
  browseFiles: boolean
  browserTabs: BrowserTabMentionRow[]
  plugins: PluginMentions
}

type PopoverView = 'slash' | { kind: 'mention'; view: MentionView }

/** Why there are no commands to list yet: none reported so far, or no project chosen. */
export type SlashNote = 'loading' | 'chooseProject'

const isBotRow = (item: PopoverItem): item is BotMentionRow => 'kind' in item && item.kind === 'bot'
const isDelegateAgentRow = (item: PopoverItem): item is DelegateAgentMentionRow =>
  'kind' in item && item.kind === 'delegate_agent'
const isProjectSessionRow = (item: PopoverItem): item is ProjectSessionMentionRow =>
  'kind' in item && item.kind === 'project_session'
const isAshareRow = (item: PopoverItem): item is AshareMentionRow =>
  'kind' in item && (item.kind === 'ashare_stock' || item.kind === 'ashare_sector')
const isBrowseFilesRow = (item: PopoverItem): item is BrowseFilesMentionRow =>
  'kind' in item && item.kind === 'browse_files'
const isMentionRow = (item: PopoverItem): item is MentionRow => 'positions' in item
const isBrowserTabRow = (item: PopoverItem): item is BrowserTabMentionRow => 'browserTab' in item
const isPluginRow = (item: PopoverItem): item is PluginRow => 'plugin' in item

const isPopoverItemSelectable = (item: PopoverItem): boolean =>
  !isDelegateAgentRow(item) || isSelectableDelegateAgent(item.agent)

function firstSelectablePopoverIndex(items: readonly PopoverItem[]): number {
  return items.findIndex(isPopoverItemSelectable)
}

function moveSelectablePopoverHighlight(
  items: readonly PopoverItem[],
  current: number,
  key: 'ArrowDown' | 'ArrowUp',
): number {
  const count = items.length
  if (count === 0) return -1
  if (items.every(isPopoverItemSelectable)) return moveHighlight(current, count, key)
  const delta = key === 'ArrowDown' ? 1 : -1
  const start = current < 0 || current >= count ? (delta > 0 ? -1 : 0) : current
  for (let step = 1; step <= count; step++) {
    const next = (start + delta * step + count * 2) % count
    if (isPopoverItemSelectable(items[next]!)) return next
  }
  return -1
}

/** A source with no items still shows a line when it is searching or failed. */
const shownNote = (group: PluginMentionGroup) => group.error !== null || group.searching

// Confine the portaled popup to the viewport instead of clipping ancestors such as New session's
// ColumnScroller, which starts below the top bar.
const VIEWPORT_BOUNDARY: Element[] = []
// Side placement is decided by `resolvePopoverPlacement` so normal New session boxes stay clear of
// Send while tall composers fall back to the trigger line; `align: 'shift'` keeps mentions in view.
const POPOVER_COLLISION_AVOIDANCE = {
  side: 'none',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const

/** The prompt box: what shows on its top edge, the attachments, then the text and its popovers. */
export function PromptBox({
  box,
  agentId,
  hostId,
  agentName,
  commands,
  commandsNote = null,
  placeholder,
  suggestion = null,
  label,
  size,
  top,
  botId = null,
  canDelegate = false,
  showBotDirectHint = false,
  onDelegateSelect,
  onKeyDown,
}: {
  box: PromptBoxState
  agentId: AgentId | null
  /** The host the agent is on, null for this computer. */
  hostId: string | null
  agentName: string
  commands: SlashCommand[]
  /** Said in the slash list while it has no commands, which then shows only this line. */
  commandsNote?: SlashNote | null
  placeholder: string
  /** A guess at the next message, offered in place of the placeholder; Tab fills it in. */
  suggestion?: string | null
  label: string
  /** 文本区最小高度、内边距与行高（支持 CSS 长度或无单位行高比例）。 */
  size: { minHeight: string; padding: string; lineHeight?: string }
  /** What the box shows before the attachments, such as a notice. */
  top?: ReactNode
  /** Owning Bot id when this composer belongs to a Bot chat; inferred automatically if omitted. */
  botId?: string | null
  /** Whether this composer can delegate tasks to another agent. */
  canDelegate?: boolean
  /** 普通会话中是否在 `@` 面板 Bots 分组标题旁展示「句首 `@` 直达 Bot」轻提示。 */
  showBotDirectHint?: boolean
  /** Called after a delegation recipient is picked from the popover. */
  onDelegateSelect?: (target: DelegateTarget) => void
  /** A key the popovers left to the composer, which calls preventDefault on one it takes. */
  onKeyDown: (event: KeyboardEvent, state?: { popoverOpen: boolean }) => void
}) {
  const { t } = useTranslation('composer')
  const { draft, projectPath, disabled, source, attachments, update, editor, setCaret } = box
  // The `/` whose list Esc or leaving the box closed.
  const [slashDismissed, setSlashDismissed] = useState<number | null>(null)
  // The slash token just chosen from the list, kept suppressed if selection lands on its edge or
  // the user deletes its trailing space before deleting the chip itself.
  const [completedSlash, setCompletedSlash] = useState<CompletedSlash | null>(null)
  // The `@` whose popover Esc or a click elsewhere closed.
  const [mentionDismissed, setMentionDismissed] = useState<number | null>(null)
  // While an input method composes: whether a mention or `#` picker was open when it started.
  const [composition, setComposition] = useState<{ open: boolean } | null>(null)
  const [popover, setPopover] = useState<PopoverView | null>(null)
  const [viewing, setViewing] = useState<TextDialogTarget | null>(null)
  // The highlighted row, for the list `list` names.
  const [highlight, setHighlight] = useState({ list: '', index: 0 })
  const group = useRef<HTMLDivElement>(null)
  useArtifactDrop(group, draft, hostId, disabled)
  const popup = useRef<HTMLDivElement>(null)
  const listId = useId()
  // Read from the text as values, so a key or a caret move renders the box only when one changes.
  const completedAlive = useBoxText(box, (text, caret) =>
    keepsCompletedSlash(text, completedSlash, slashAt(text, caret)),
  )
  if (completedSlash !== null && !completedAlive) setCompletedSlash(null)
  const slashKey = useBoxText(box, (text, caret) => {
    const found = slashPopoverAt(text, caret, commands, completedSlash)
    return found ? `${found.start}:${found.query}` : null
  })
  const slash = useMemo(() => {
    if (slashKey === null) return null
    const colon = slashKey.indexOf(':')
    return { start: Number(slashKey.slice(0, colon)), query: slashKey.slice(colon + 1) }
  }, [slashKey])
  // The user's own folder is read as the list opens, since nothing tells the host it changed.
  const slashTyped = slash !== null
  useEffect(() => {
    if (slashTyped) void loadKettuCommands(hostId)
  }, [slashTyped, hostId])
  if (slashDismissed !== null && slash?.start !== slashDismissed) setSlashDismissed(null)
  const slashMatches = useMemo(
    () => (slash === null ? [] : orderSlashMatches(commands, slash.query)),
    [slash, commands],
  )
  const multiAgentCount = useMemo(
    () => slashMatches.filter(isMultiAgentSlashCommand).length,
    [slashMatches],
  )
  const commandKeys = useMemo(() => slashKeys(commands), [commands])
  const slashOpen = slash !== null && slashMatches.length > 0 && slash.start !== slashDismissed
  // Only a `/` that starts the text, so a path typed later in a sentence opens nothing.
  const slashNote =
    slash?.start === 0 && commands.length === 0 && slashDismissed !== 0 ? commandsNote : null
  // The line it last said, kept so the popup fades out as it was.
  const [noteShown, setNoteShown] = useState<SlashNote | null>(null)
  if (slashNote !== null && slashNote !== noteShown) setNoteShown(slashNote)
  if (slashOpen && noteShown !== null) setNoteShown(null)

  const mentionKey = useBoxText(box, (text, caret) => {
    const found = mentionAt(text, caret)
    return found ? `${found.start}:${found.query}` : null
  })
  const mention = useMemo(() => {
    if (mentionKey === null) return null
    const colon = mentionKey.indexOf(':')
    return { start: Number(mentionKey.slice(0, colon)), query: mentionKey.slice(colon + 1) }
  }, [mentionKey])
  if (mentionDismissed !== null && mention?.start !== mentionDismissed) setMentionDismissed(null)
  const shown = mentionShown(mention, mentionDismissed, composition)

  // Detect whether this composer is in a Bot chat (either an existing `bot_main` session or an
  // empty Bot composer keyed with `bot:<botId>`).
  const sessionBotId = useSessionsStore((s) => {
    if (!box.sessionId) return null
    const summary = s.byId[box.sessionId]
    return summary?.origin === 'bot_main' ? (summary.bot?.botId ?? null) : null
  })
  const draftBotId = useMemo(() => {
    if (!draft.startsWith(BOT_DRAFT_PREFIX)) return null
    const rest = draft.slice(BOT_DRAFT_PREFIX.length)
    const colon = rest.indexOf(':')
    return (colon >= 0 ? rest.slice(0, colon) : rest) || null
  }, [draft])
  const activeBotId = botId ?? sessionBotId ?? draftBotId
  const inBotChat = activeBotId !== null

  // Tracks the `@` trigger index when the user clicked into "Reference files" browse mode.
  const [fileBrowseStart, setFileBrowseStart] = useState<number | null>(null)
  if (fileBrowseStart !== null && (!shown || mention?.start !== fileBrowseStart)) {
    setFileBrowseStart(null)
  }
  const canBrowseFiles = !box.noProject && projectPath !== null
  const fileBrowseMode =
    shown && canBrowseFiles && mention !== null && fileBrowseStart === mention.start

  const ashareCandidates = useAshareMentionCandidates(
    projectPath,
    shown && !fileBrowseMode ? mention!.query : null,
  )
  const ashareRows = useMemo<AshareMentionRow[]>(
    () => [
      ...ashareCandidates.stocks.map((archive) => ({ kind: 'ashare_stock' as const, archive })),
      ...ashareCandidates.sectors.map((sector) => ({ kind: 'ashare_sector' as const, sector })),
    ],
    [ashareCandidates],
  )
  const navigation = useRef<AshareNavigation>(null)
  const [branch, setBranch] = useState<AshareSectorCandidate | null>(null)
  const submenu = branch && ashareCandidates.sectors.includes(branch) ? branch : null
  if (branch && !submenu) setBranch(null)
  const refs = useDraftAshareMentions(draft)
  const used = useMemo(
    () =>
      new Set(
        ashareRows.length ? referencedAshareMentions(source.text, refs).map(ashareMentionKey) : [],
      ),
    [refs, source.text, ashareRows],
  )
  const scopeKey = (row: AshareSectorCandidate) => ashareMentionKey({ ...row.scope, id: '' })
  const currentDelegateTarget = useDraftDelegateTarget(draft)
  const delegateAgents = useMentionDelegateAgents({
    sessionId: box.sessionId,
    hostId,
    currentAgentId: agentId,
    enabled: canDelegate && !inBotChat,
    query: shown && !fileBrowseMode ? mention!.query : null,
  })
  const delegateAgentRows = useMemo<DelegateAgentMentionRow[]>(
    () => delegateAgents.rows.map((agent) => ({ kind: 'delegate_agent', agent })),
    [delegateAgents.rows],
  )
  const grantedSessions = useBotGrantedSessions(
    activeBotId,
    shown && !fileBrowseMode ? mention!.query : null,
    box.sessionId,
  )
  const projectSessionRows = useMemo<ProjectSessionMentionRow[]>(
    () => grantedSessions.rows.map((session) => ({ kind: 'project_session', session })),
    [grantedSessions.rows],
  )
  const botsById = useBotsStore((s) => s.byId)
  const botRows = useMemo<BotMentionRow[]>(() => {
    if (!shown || !mention || fileBrowseMode) return []
    const q = mention.query.trim().toLowerCase()
    const limit =
      q === '' && (delegateAgentRows.length > 0 || projectSessionRows.length > 0) ? 4 : 6
    return sortedBots(botsById)
      .filter((b) => {
        if (activeBotId && b.id === activeBotId) return false
        return !q || b.handle.includes(q) || b.name.toLowerCase().includes(q)
      })
      .slice(0, limit)
      .map((bot) => ({ kind: 'bot', bot }))
  }, [
    shown,
    mention,
    fileBrowseMode,
    botsById,
    activeBotId,
    delegateAgentRows.length,
    projectSessionRows.length,
  ])
  const files = useMentionList(draft, projectPath, shown ? mention!.query : null, fileBrowseMode)
  const browseFiles = !fileBrowseMode && canBrowseFiles && mention?.query === ''
  const showEmptySessionsNote =
    inBotChat && !fileBrowseMode && mention?.query === '' && projectSessionRows.length === 0
  const browserTabs = useMentionBrowserTabs(
    box.sessionId,
    shown && !fileBrowseMode ? mention!.query : null,
  )
  const plugins = usePluginMentions(hostId, shown && !fileBrowseMode ? mention!.query : null)
  const mentions = useMemo<MentionView>(
    () => ({
      ...files,
      inBotChat,
      fileBrowseMode,
      projectSessions: projectSessionRows,
      ashare: ashareRows,
      showEmptySessionsNote,
      hasBotGrants: grantedSessions.hasGrants,
      bots: botRows,
      delegateAgents: delegateAgentRows,
      browseFiles,
      browserTabs,
      plugins,
    }),
    [
      files,
      inBotChat,
      fileBrowseMode,
      projectSessionRows,
      ashareRows,
      showEmptySessionsNote,
      grantedSessions.hasGrants,
      botRows,
      delegateAgentRows,
      browseFiles,
      browserTabs,
      plugins,
    ],
  )
  const filesReady =
    !!files.files &&
    !(files.files.error && !files.files.paths.length && !files.files.folders.length)
  // With nothing typed it shows the unified delegation/Bot/session top zone and "Reference files"
  // entry below a divider; typed, only while something matches.
  const mentionOpen =
    shown &&
    (fileBrowseMode ||
      ashareRows.length > 0 ||
      botRows.length > 0 ||
      delegateAgentRows.length > 0 ||
      projectSessionRows.length > 0 ||
      showEmptySessionsNote ||
      browseFiles ||
      (!inBotChat && files.noProject) ||
      files.used ||
      files.rows.length > 0 ||
      browserTabs.length > 0 ||
      plugins.visible ||
      (mention!.query !== '' && canBrowseFiles && !filesReady))

  const mentionPopover = useMemo<PopoverView>(
    () => ({ kind: 'mention', view: mentions }),
    [mentions],
  )

  // What the popup shows, kept after it closes so it fades out as it was.
  const showing: PopoverView | null =
    slashOpen || slashNote ? 'slash' : mentionOpen ? mentionPopover : popover
  if (showing !== popover) setPopover(showing)
  // Keep the trigger index (`@`, `#`, or `/`) so the popup stays put while it fades out.
  const [atStart, setAtStart] = useState(0)
  if (mentionOpen && mention!.start !== atStart) setAtStart(mention!.start)
  const [slashStart, setSlashStart] = useState(0)
  if (slashOpen && slash!.start !== slashStart) setSlashStart(slash!.start)
  else if (slashNote !== null && slash && slash.start !== slashStart) setSlashStart(slash.start)
  const listing = showing !== 'slash' && showing?.kind === 'mention' ? showing.view : null
  const open = slashOpen || slashNote !== null || mentionOpen
  const mentionLayout = listing
    ? resolveMentionMenuLayout({
        inBotChat: listing.inBotChat,
        fileBrowseMode: listing.fileBrowseMode,
        botCount: listing.bots.length,
        agentCount: listing.delegateAgents.length,
        sessionCount: listing.projectSessions.length,
        showEmptySessionsNote: listing.showEmptySessionsNote,
        hasBrowseFilesEntry: listing.browseFiles,
        fileCount: listing.rows.length,
        browserTabCount: listing.browserTabs.length,
        pluginVisible: listing.plugins.rows.length > 0 || listing.plugins.groups.some(shownNote),
      })
    : null
  const rows: PopoverItem[] =
    showing === 'slash'
      ? slashMatches
      : listing
        ? listing.fileBrowseMode
          ? [...listing.rows]
          : [
              ...listing.ashare,
              ...(listing.inBotChat ? listing.projectSessions : []),
              ...listing.bots,
              ...(!listing.inBotChat ? listing.delegateAgents : []),
              ...(listing.browseFiles ? [BROWSE_FILES_ROW] : []),
              ...listing.rows,
              ...listing.browserTabs,
              ...listing.plugins.rows,
            ]
        : []
  const popoverKind: PopoverKind = showing === 'slash' ? 'slash' : 'mention'
  const triggerStart = popoverKind === 'slash' ? slashStart : atStart
  const popoverCompact = popoverKind === 'slash' && rows.length === 0 && noteShown !== null
  const [popoverSide, setPopoverSide] = useState<PopoverSide>('top')
  // Bumped when the editor's inner scroller moves while open so Floating UI re-reads the line.
  const [scrollTick, setScrollTick] = useState(0)
  useEffect(() => {
    if (!open) return
    const scroller = editor.current?.scrollElement()
    if (!scroller) return
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        setScrollTick((n) => n + 1)
      })
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [open, editor])
  const measurePlacement = useCallback(() => {
    const boxRect = group.current?.getBoundingClientRect() ?? new DOMRect()
    const triggerRect = editor.current?.rectOf(triggerStart) ?? null
    return resolvePopoverPlacement({
      kind: popoverKind,
      box: boxRect,
      trigger: triggerRect,
      viewport: viewportBounds(window.innerHeight, menuCollisionPadding),
      sideOffset: POPOVER_SIDE_OFFSET,
      compact: popoverCompact,
    })
  }, [editor, popoverCompact, popoverKind, triggerStart])
  useLayoutEffect(() => {
    if (!open) return
    const sync = () => {
      const next = measurePlacement()
      setPopoverSide((current) => (current === next.side ? current : next.side))
    }
    sync()
  }, [open, measurePlacement, scrollTick])
  const popoverAnchor = useMemo(() => {
    // Reading `scrollTick` makes a new virtual anchor on inner editor scrolls so Base UI updates.
    const tick = scrollTick
    return {
      getBoundingClientRect: () => {
        void tick
        const next = measurePlacement()
        setPopoverSide((current) => (current === next.side ? current : next.side))
        return new DOMRect(next.anchor.x, next.anchor.y, next.anchor.width, next.anchor.height)
      },
      get contextElement() {
        return group.current ?? undefined
      },
    }
  }, [measurePlacement, scrollTick])
  // A list opens, and a new query starts, on its first selectable row.
  const listKey = slashOpen
    ? `/${slash.start}:${slash.query}`
    : mentionOpen
      ? `@${mention!.start}:${mention!.query}${fileBrowseMode ? ':browse' : ''}`
      : ''
  const defaultIndex = firstSelectablePopoverIndex(rows)
  if (highlight.list !== listKey) setHighlight({ list: listKey, index: Math.max(0, defaultIndex) })
  const active =
    rows.length === 0
      ? -1
      : highlight.index >= 0 &&
          highlight.index < rows.length &&
          isPopoverItemSelectable(rows[highlight.index]!)
        ? highlight.index
        : defaultIndex
  const mentionRows = listing?.rows
  const mentionDisambiguations = useMemo(
    () => (mentionRows && mentionRows.length > 1 ? disambiguateMentionDirs(mentionRows) : null),
    [mentionRows],
  )
  const hasDuplicateMentions = (mentionDisambiguations?.size ?? 0) > 0
  const activeItem = active >= 0 ? rows[active] : undefined
  const activeMentionRow = activeItem && isMentionRow(activeItem) ? activeItem : null
  const optionId = (index: number) => `${listId}-${index}`
  useLayoutEffect(() => {
    if (open && active >= 0)
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, listId])
  const choose = (row: MentionRow) => {
    if (!mention || !projectPath) return
    const inserted = mentionInsertName(row, projectPath)
    const next = replaceMention(source.text, mention, inserted)
    update(next.text, next.caret)
    box.limitError(
      attachMention(
        draft,
        row.rootPath ?? projectPath,
        row.path,
        row.folder,
        mentionAttachName(row, projectPath),
      ),
    )
  }
  const chooseBrowserTab = (row: BrowserTabMentionRow) => {
    if (!mention) return
    const next = replaceMention(source.text, mention, row.mention)
    update(next.text, next.caret)
  }
  const choosePlugin = (row: PluginRow) => {
    if (!mention) return
    const group = plugins.groups[row.group]
    if (!group) return
    const word = addDraftMention(
      draft,
      source.text,
      {
        pluginId: group.source.pluginId,
        source: group.decl.id,
        item: row.item.id,
        name: row.item.title,
      },
      row.word,
    )
    if (word === null) {
      box.setError(t('mentions.pluginLimit', { count: PLUGIN_REF_LIMITS.perMessage }))
      return
    }
    const next = replaceMention(source.text, mention, word)
    update(next.text, next.caret)
  }
  const chooseBot = (row: BotMentionRow) => {
    if (!mention) return
    if (mention.start === 0) setDraftDelegateTarget(draft, null)
    const next = replaceMention(source.text, mention, row.bot.handle)
    update(next.text, next.caret)
  }
  const chooseDelegateAgent = (row: DelegateAgentMentionRow) => {
    if (!mention || !isSelectableDelegateAgent(row.agent)) return
    const target: DelegateTarget = {
      agentId: row.agent.id,
      name: row.agent.name,
      ...(hostId ? { hostId } : {}),
    }
    setDraftDelegateTarget(draft, target)
    onDelegateSelect?.(target)
    const next = removeMentionTrigger(source.text, mention)
    update(next.text, next.caret)
    requestAnimationFrame(() => box.focus())
  }
  const chooseProjectSession = (row: ProjectSessionMentionRow) => {
    if (!mention) return
    const token = addDraftSessionMention(draft, source.text, {
      sessionId: row.session.sessionId,
      hostId: row.session.hostId,
      clientHostId: row.session.clientHostId,
      ...(row.session.hostName ? { hostName: row.session.hostName } : {}),
      projectPath: row.session.projectPath,
      projectName: row.session.projectName,
      title: row.session.title,
    })
    if (token === null) {
      box.setError(t('mentions.sessionLimit', { count: SESSION_MENTION_LIMIT }))
      return
    }
    const before = `${source.text.slice(0, mention.start)}${token}`
    const after = source.text.slice(mention.start + 1 + mention.query.length)
    const nextText = after.startsWith(' ') ? `${before}${after}` : `${before} ${after}`
    update(nextText, before.length + 1)
  }
  const chooseBrowseFiles = () => {
    if (!mention || !canBrowseFiles) return
    setFileBrowseStart(mention.start)
  }
  const insertAshare = (inputs: Parameters<typeof addDraftAshareMentions>[2]) => {
    if (!mention) return
    const current = editor.current?.text() ?? source.text
    const token = addDraftAshareMentions(draft, current, inputs)
    if (token === '') return
    if (!token) {
      toast(t('ashare.limit', { limit: ASHARE_MENTION_LIMIT }), undefined, { tone: 'warning' })
      return
    }
    const before = current.slice(0, mention.start) + token
    const after = current.slice(mention.start + 1 + mention.query.length)
    update(before + (after.startsWith(' ') ? after : ` ${after}`), before.length + 1)
  }
  const chooseAshare = (row: AshareMentionRow) => {
    if (row.kind === 'ashare_sector') setBranch(row.sector)
    else insertAshare([stockInput(row.archive)])
  }
  const chooseItem = (item: PopoverItem | undefined) => {
    if (!item) return
    if (isBotRow(item)) chooseBot(item)
    else if (isDelegateAgentRow(item)) chooseDelegateAgent(item)
    else if (isProjectSessionRow(item)) chooseProjectSession(item)
    else if (isAshareRow(item)) chooseAshare(item)
    else if (isBrowseFilesRow(item)) chooseBrowseFiles()
    else if (isBrowserTabRow(item)) chooseBrowserTab(item)
    else if (isPluginRow(item)) choosePlugin(item)
    else if (isMentionRow(item)) choose(item)
    else if (slash) {
      const current = editor.current?.text() ?? source.text
      const next = applySlashChoice(current, slash, item, commands)
      const insertedStart = isSkillCommand(item) ? slash.start : 0
      setCompletedSlash({ start: insertedStart, name: item.name })
      setSlashDismissed(insertedStart)
      update(next.text, next.caret)
    }
  }
  const highlightRow = (index: number) => {
    if (index !== active) setHighlight({ list: listKey, index })
  }
  const dismiss = () => {
    if (slash && (slashOpen || slashNote)) setSlashDismissed(slash.start)
    if (mentionOpen && mention) setMentionDismissed(mention.start)
  }
  const [focused, setFocused] = useState(false)
  const chips = usePromptChips({
    draft,
    sessionId: box.sessionId,
    hostId,
    source,
    attachments,
    commands,
    agentName,
    projectPath,
    editor,
    anchor: group,
    focused,
    popoverOpen: open,
  })

  // Tab or folder chevron opens what is inside a folder, as `@folder/` (or `@<root>/folder/`).
  const openFolder = (row: MentionRow) => {
    if (!mention) return
    if (canBrowseFiles) setFileBrowseStart(mention.start)
    const text = source.text
    const target =
      row.rootPath && row.rootLabel && row.rootPath !== projectPath
        ? `${row.rootLabel}/${row.path}/`
        : `${row.path}/`
    const before = `${text.slice(0, mention.start)}@${target}`
    update(`${before}${text.slice(mention.start + 1 + mention.query.length)}`, before.length)
  }

  const keyDown = (event: KeyboardEvent): boolean => {
    const modified = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey
    const handling = popoverKey(event.key, {
      composing: event.isComposing || event.keyCode === 229,
      modified,
      slashOpen,
      mentionOpen,
      mentionRows: mentionOpen && rows.some(isPopoverItemSelectable),
    })
    // IME composition: no key reaches a popover, and Enter confirms the candidate, never sends.
    if (handling === 'block') return false
    if (mentionOpen && !modified) {
      if (submenu && navigation.current?.keyDown(event.key)) return true
      if (
        event.key === 'ArrowRight' &&
        activeItem &&
        isAshareRow(activeItem) &&
        activeItem.kind === 'ashare_sector'
      ) {
        setBranch(activeItem.sector)
        return true
      }
    }
    if (chips.keyDown(event)) return true
    if (
      open &&
      !modified &&
      rows.length > 0 &&
      (event.key === 'ArrowDown' || event.key === 'ArrowUp')
    ) {
      setHighlight({
        list: listKey,
        index: moveSelectablePopoverHighlight(rows, active, event.key),
      })
      return true
    }
    if (event.key === 'Escape' && (handling === 'popover' || (slashNote && !modified))) {
      if (fileBrowseMode && mention && mention.query === '') {
        setFileBrowseStart(null)
        return true
      }
      dismiss()
      return true
    }
    const row = rows[active]
    if (handling === 'choose' && row && isMentionRow(row) && row.folder) {
      openFolder(row)
      return true
    }
    if (handling === 'popover' || handling === 'choose') {
      chooseItem(row)
      return true
    }
    if (!open && !modified && box.historyPosition && event.key === 'Escape') {
      box.leaveHistory()
      return true
    }
    if (
      !open &&
      !modified &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      box.moveHistory(event.key === 'ArrowDown')
    )
      return true
    onKeyDown(event, { popoverOpen: open })
    return event.defaultPrevented
  }
  useOverlayPresence(open, { dismissible: true })
  // Base UI closes on a press outside the popup; a press in the box, its anchor, only moves the caret.
  const openChange = (next: boolean, details: Popover.Root.ChangeEventDetails) => {
    if (next) return
    // Let the editor unwind selection, the submenu and the main list one level at a time.
    if (details.reason === 'escape-key' && focused && mentionOpen) {
      details.cancel()
      return
    }
    if (details.reason === 'outside-press') {
      const target = details.event.target
      if (target instanceof Node && group.current?.contains(target)) {
        details.cancel()
        return
      }
    }
    dismiss()
  }
  // Focus leaving the box closes the popover.
  const blur = (event: FocusEvent) => {
    setFocused(false)
    if (event.relatedTarget instanceof Node && popup.current?.contains(event.relatedTarget)) return
    dismiss()
  }

  const mentionSessionsStart = listing?.ashare.length ?? 0
  const mentionBotsStart =
    mentionSessionsStart + (listing?.inBotChat ? listing.projectSessions.length : 0)
  const mentionAgentsStart = mentionBotsStart + (listing ? listing.bots.length : 0)
  const mentionTopCount =
    !listing || listing.fileBrowseMode
      ? 0
      : mentionBotsStart +
        listing.bots.length +
        (!listing.inBotChat ? listing.delegateAgents.length : 0)
  const mentionBrowseIndex = mentionTopCount
  const mentionFilesStart = mentionTopCount + (listing?.browseFiles ? 1 : 0)
  const mentionBrowserTabsStart = mentionFilesStart + (listing?.rows.length ?? 0)
  const mentionPluginsBaseStart = mentionBrowserTabsStart + (listing?.browserTabs.length ?? 0)

  return (
    <>
      <div ref={group} className="kettu-prompt" data-disabled={disabled || undefined}>
        <ResizeGrip editor={editor} />
        {top}
        <DelegateRecipientChip
          draft={draft}
          hostId={hostId}
          visible={canDelegate}
          onChange={box.openDelegatePicker}
          onLeave={box.focus}
        />
        <AttachedArtifactChips draft={draft} sessionId={box.sessionId} onLeave={box.focus} />
        <BrowserAnnotationChips draft={draft} onLeave={box.focus} />
        <AttachmentTray
          draft={draft}
          sessionId={box.sessionId}
          agentId={agentId}
          hostId={hostId}
          agentName={agentName}
          projectPath={projectPath}
          onOpen={setViewing}
          onPasteAsText={box.pasteAsText}
          onError={box.setError}
          onLeave={box.focus}
          hidden={chips.hidden}
        />
        <div className="kettu-prompt__editor flex min-w-0 flex-col">
          <ComposerEditor
            ref={editor}
            initialText={source.text}
            label={label}
            placeholder={placeholder}
            suggestion={suggestion}
            disabled={disabled}
            chipContext={chips.chipContext}
            size={size}
            popover={open ? { listId, activeId: active >= 0 ? optionId(active) : undefined } : null}
            onChange={box.changed}
            onCaret={setCaret}
            onKeyDown={keyDown}
            onPaste={box.onPaste}
            onFocus={() => {
              setFocused(true)
              box.onActivity?.()
            }}
            onBlur={blur}
            onCompositionStart={() => setComposition({ open: mentionOpen })}
            onCompositionEnd={() => setComposition(null)}
          />
        </div>
      </div>
      <Popover.Root open={open} onOpenChange={openChange}>
        <Popover.Portal>
          <Popover.Positioner
            anchor={popoverAnchor}
            side={popoverSide}
            align="start"
            sideOffset={POPOVER_SIDE_OFFSET}
            collisionBoundary={VIEWPORT_BOUNDARY}
            collisionPadding={menuCollisionPadding}
            collisionAvoidance={POPOVER_COLLISION_AVOIDANCE}
            className="isolate z-(--layer-menu) outline-none app-region-no-drag"
          >
            <Popover.Popup
              ref={popup}
              data-overlay-layer=""
              initialFocus={false}
              finalFocus={false}
              className={cn(
                'flex origin-(--transform-origin) flex-col overflow-hidden bg-popover text-popover-foreground shadow-menu animation-duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
                listing
                  ? 'max-h-[min(var(--available-height),380px)]'
                  : 'max-h-[min(var(--available-height),320px)]',
                'relative @container rounded-xl p-1.25',
                submenu && 'h-[380px]',
                showing === 'slash'
                  ? 'w-[min(var(--anchor-width),540px)]'
                  : 'w-[540px] max-w-(--available-width)',
              )}
            >
              {listing?.fileBrowseMode ? (
                <MentionHeading
                  id={`${listId}-label`}
                  list={listing}
                  hasDuplicates={hasDuplicateMentions}
                  browseMode
                  onBack={() => setFileBrowseStart(null)}
                />
              ) : (
                showing === 'slash' &&
                rows.length > 0 && (
                  <div
                    id={`${listId}-label`}
                    className="flex h-6.5 shrink-0 items-center px-2 text-small font-medium text-tertiary"
                  >
                    {multiAgentCount > 0 ? t('slash.multiAgentGroup') : t('slash.heading')}
                  </div>
                )
              )}
              <div
                role="listbox"
                id={listId}
                aria-labelledby={
                  showing === 'slash' || Boolean(listing?.fileBrowseMode)
                    ? `${listId}-label`
                    : undefined
                }
                aria-label={showing !== 'slash' && !listing?.fileBrowseMode ? label : undefined}
                className={cn(
                  'min-h-0 flex-1 scroll-fade-y overflow-y-auto overscroll-contain',
                  submenu && '@min-[480px]:w-[38%]',
                  // The names share a column, so every description starts on one line.
                  showing === 'slash' &&
                    'grid auto-rows-max grid-cols-[fit-content(42%)_minmax(0,1fr)_auto] content-start',
                  rows.length === 0 &&
                    !listing?.showEmptySessionsNote &&
                    !listing?.plugins.groups.some(shownNote) &&
                    'hidden',
                )}
              >
                {listing && mentionLayout && (
                  <>
                    {listing.ashare.length > 0 && (
                      <>
                        <div role="group" aria-labelledby={`${listId}-ashare`}>
                          <div
                            id={`${listId}-ashare`}
                            className="flex h-6.5 shrink-0 items-center px-2 text-small font-medium text-tertiary"
                          >
                            {listing.ashare[0]?.kind === 'ashare_sector' &&
                            listing.ashare[0].sector.scope.group
                              ? t('ashare.quick')
                              : t('ashare.heading')}
                            {!submenu && (
                              <span className="ml-auto truncate text-caption">
                                {t('ashare.guide')}
                              </span>
                            )}
                          </div>
                          {listing.ashare.map((row, index) => {
                            const props = {
                              id: optionId(index),
                              highlighted: index === active,
                              onHighlight: () => highlightRow(index),
                              onChoose: () => {
                                highlightRow(index)
                                chooseAshare(row)
                              },
                            }
                            const previous = listing.ashare[index - 1]
                            const section =
                              row.kind === 'ashare_sector' &&
                              !row.sector.scope.group &&
                              (previous?.kind !== 'ashare_sector' ||
                                previous.sector.scope.group ||
                                previous.sector.pinned !== row.sector.pinned)
                            return row.kind === 'ashare_stock' ? (
                              <AshareStockMentionItem
                                key={row.archive.path}
                                added={used.has('stock:' + row.archive.meta.code)}
                                row={row.archive}
                                {...props}
                              />
                            ) : (
                              <Fragment key={scopeKey(row.sector)}>
                                {section && (
                                  <div className="px-2 py-1 text-small text-tertiary">
                                    {t(row.sector.pinned ? 'ashare.hot' : 'ashare.sector')}
                                  </div>
                                )}
                                <AshareSectorMentionItem
                                  expanded={submenu === row.sector}
                                  onHover={submenu ? undefined : () => setBranch(row.sector)}
                                  row={row.sector}
                                  {...props}
                                />
                              </Fragment>
                            )
                          })}
                        </div>
                        {(rows.length > listing.ashare.length ||
                          listing.showEmptySessionsNote ||
                          listing.plugins.groups.some(shownNote)) && <MentionDivider />}
                      </>
                    )}
                    {mentionLayout.showSessionsGroup && (
                      <div
                        role="group"
                        aria-labelledby={`${listId}-sessions`}
                        className={cn(mentionLayout.showBotsGroup && 'mb-1')}
                      >
                        <div
                          id={`${listId}-sessions`}
                          className="flex h-6.5 shrink-0 items-center justify-between gap-2 px-2 text-small font-medium text-tertiary"
                        >
                          <span className="shrink-0">{t('mentions.projectSessions')}</span>
                          <span className="min-w-0 truncate text-caption font-normal text-tertiary">
                            {t('mentions.projectSessionsHint')}
                          </span>
                        </div>
                        {listing.projectSessions.length > 0 ? (
                          listing.projectSessions.map((row, i) => {
                            const index = mentionSessionsStart + i
                            return (
                              <ProjectSessionMentionItem
                                key={row.session.sessionId}
                                id={optionId(index)}
                                row={row.session}
                                highlighted={index === active}
                                onHighlight={() => highlightRow(index)}
                                onChoose={() => chooseProjectSession(row)}
                              />
                            )
                          })
                        ) : (
                          <p className="px-2 py-1 text-small text-tertiary">
                            {listing.hasBotGrants
                              ? t('mentions.projectSessionsEmpty')
                              : t('mentions.projectSessionsNoGrants')}
                          </p>
                        )}
                      </div>
                    )}
                    {mentionLayout.showBotsGroup && (
                      <div
                        role="group"
                        aria-labelledby={`${listId}-bots`}
                        className={cn(mentionLayout.showAgentsGroup && 'mb-1')}
                      >
                        <div
                          id={`${listId}-bots`}
                          className="flex h-6.5 shrink-0 items-center justify-between gap-2 px-2 text-small font-medium text-tertiary"
                        >
                          <span className="shrink-0">{t('mentions.bots')}</span>
                          {showBotDirectHint && (
                            <span className="min-w-0 truncate text-caption font-normal text-tertiary">
                              {t('mentions.botsDirectHint')}
                            </span>
                          )}
                        </div>
                        {listing.bots.map((row, i) => {
                          const index = mentionBotsStart + i
                          return (
                            <div
                              key={row.bot.id}
                              role="option"
                              id={optionId(index)}
                              aria-selected={index === active}
                              data-highlighted={index === active ? '' : undefined}
                              onMouseDown={(event) => event.preventDefault()}
                              onMouseMove={() => highlightRow(index)}
                              onClick={() => chooseBot(row)}
                              className="flex min-h-7.5 cursor-default items-center gap-2 rounded-md px-2 text-menu outline-none select-none data-highlighted:bg-selected"
                            >
                              <BotAvatar
                                avatar={row.bot.avatar}
                                name={row.bot.name}
                                botId={row.bot.id}
                                size={20}
                                status={row.bot.status}
                              />
                              <span className="truncate font-medium text-primary">
                                {row.bot.name}
                              </span>
                              <span className="shrink-0 font-mono text-hint text-tertiary">
                                @{row.bot.handle}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                    {mentionLayout.showAgentsGroup && (
                      <div role="group" aria-labelledby={`${listId}-agents`}>
                        <div
                          id={`${listId}-agents`}
                          className="flex h-6.5 shrink-0 items-center justify-between gap-2 px-2 text-small font-medium text-tertiary"
                        >
                          <span className="shrink-0">{t('mentions.delegateAgents')}</span>
                          <span className="min-w-0 truncate text-caption font-normal text-tertiary">
                            {t('mentions.delegateAgentsHint')}
                          </span>
                        </div>
                        {listing.delegateAgents.map((row, i) => {
                          const index = mentionAgentsStart + i
                          return (
                            <DelegateAgentMentionItem
                              key={row.agent.id}
                              id={optionId(index)}
                              agent={row.agent}
                              hostId={hostId}
                              selected={currentDelegateTarget?.agentId === row.agent.id}
                              highlighted={index === active}
                              onHighlight={() => highlightRow(index)}
                              onChoose={() => chooseDelegateAgent(row)}
                            />
                          )
                        })}
                      </div>
                    )}
                    {mentionLayout.showDivider && <MentionDivider />}
                    {mentionLayout.showReferenceFilesHeading && (
                      <div
                        role="group"
                        aria-labelledby={
                          listing.fileBrowseMode ? `${listId}-label` : `${listId}-files`
                        }
                      >
                        {!listing.fileBrowseMode && (
                          <MentionHeading
                            id={`${listId}-files`}
                            list={listing}
                            hasDuplicates={hasDuplicateMentions}
                          />
                        )}
                        {listing.browseFiles && (
                          <BrowseFilesMentionItem
                            id={optionId(mentionBrowseIndex)}
                            list={listing}
                            highlighted={mentionBrowseIndex === active}
                            onHighlight={() => highlightRow(mentionBrowseIndex)}
                            onChoose={chooseBrowseFiles}
                          />
                        )}
                        {listing.rows.map((row, i) => {
                          const index = mentionFilesStart + i
                          return (
                            <MentionItem
                              key={`${row.folder ? 'd' : 'f'}:${row.rootPath ?? ''}\0${row.path}`}
                              id={optionId(index)}
                              row={row}
                              highlighted={index === active}
                              disambiguation={mentionDisambiguations?.get(row)}
                              onHighlight={() => highlightRow(index)}
                              onChoose={choose}
                              onOpenFolder={openFolder}
                            />
                          )
                        })}
                      </div>
                    )}
                    {!listing.fileBrowseMode && listing.browserTabs.length > 0 && (
                      <div
                        role="group"
                        aria-labelledby={`${listId}-browser-tabs`}
                        className={cn(
                          (listing.browseFiles || listing.rows.length > 0) &&
                            'mt-1 border-t border-subtle pt-1',
                        )}
                      >
                        <div
                          id={`${listId}-browser-tabs`}
                          className="flex h-6.5 shrink-0 items-center px-2 text-small font-medium text-tertiary"
                        >
                          {t('mentions.browserTabs')}
                        </div>
                        {listing.browserTabs.map((row, i) => {
                          const index = mentionBrowserTabsStart + i
                          return (
                            <BrowserTabMentionItem
                              key={row.id}
                              id={optionId(index)}
                              row={row}
                              highlighted={index === active}
                              onHighlight={() => highlightRow(index)}
                              onChoose={chooseBrowserTab}
                            />
                          )
                        })}
                      </div>
                    )}
                    {!listing.fileBrowseMode &&
                      listing.plugins.groups.map((group, g) => {
                        const start = mentionPluginsBaseStart + listing.plugins.starts[g]!
                        if (group.items.length === 0 && !shownNote(group)) return null
                        return (
                          <div
                            key={`${group.source.pluginId}:${group.decl.id}`}
                            role="group"
                            aria-labelledby={`${listId}-group-${g}`}
                            className={cn(
                              (listing.browseFiles ||
                                listing.rows.length > 0 ||
                                listing.browserTabs.length > 0 ||
                                g > 0) &&
                                'mt-1 border-t border-subtle pt-1',
                            )}
                          >
                            <PluginGroupHeading id={`${listId}-group-${g}`} group={group} />
                            {group.items.length === 0 && <PluginGroupNote group={group} />}
                            {listing.plugins.rows
                              .slice(
                                listing.plugins.starts[g],
                                listing.plugins.starts[g]! + group.items.length,
                              )
                              .map((row, i) => (
                                <PluginItem
                                  key={row.item.id}
                                  id={optionId(start + i)}
                                  row={row}
                                  group={group}
                                  highlighted={start + i === active}
                                  onHighlight={() => highlightRow(start + i)}
                                  onChoose={choosePlugin}
                                />
                              ))}
                          </div>
                        )
                      })}
                  </>
                )}
                {!listing &&
                  rows.map((item, index) =>
                    !isBotRow(item) &&
                    !isDelegateAgentRow(item) &&
                    !isProjectSessionRow(item) &&
                    !isAshareRow(item) &&
                    !isBrowseFilesRow(item) &&
                    !isMentionRow(item) &&
                    !isBrowserTabRow(item) &&
                    !isPluginRow(item) ? (
                      <Fragment key={commandKeys.get(item)!}>
                        {multiAgentCount > 0 && index === multiAgentCount && (
                          <div
                            role="presentation"
                            className="col-span-3 mt-1 flex h-6.5 items-center border-t border-subtle px-2 pt-1 text-small font-medium text-tertiary"
                          >
                            {t('slash.heading')}
                          </div>
                        )}
                        <SlashItem
                          id={optionId(index)}
                          command={item}
                          agentId={agentId}
                          highlighted={index === active}
                          onHighlight={() => highlightRow(index)}
                          onChoose={() => chooseItem(item)}
                        />
                      </Fragment>
                    ) : null,
                  )}
              </div>
              {submenu && (
                <AshareSubmenu
                  key={scopeKey(submenu)}
                  ref={navigation}
                  row={submenu}
                  used={used}
                  added={used.has(scopeKey(submenu))}
                  onBack={() => setBranch(null)}
                  onWhole={() => insertAshare([submenu.scope])}
                  onInsert={(stocks) => insertAshare(stocks.map(stockInput))}
                />
              )}
              {listing && !submenu && (
                <MentionFooter
                  list={listing}
                  more={
                    listing.fileBrowseMode
                      ? 0
                      : listing.projectSessions.length +
                        listing.bots.length +
                        listing.delegateAgents.length +
                        (listing.browseFiles ? 1 : 0) +
                        listing.browserTabs.length +
                        listing.plugins.rows.length
                  }
                  activeRow={activeMentionRow}
                  suppressNoProject={listing.inBotChat}
                />
              )}
              {showing === 'slash' && rows.length === 0 && noteShown && (
                <p className="shrink-0 px-3 pt-1 pb-1.5 text-small text-tertiary">
                  {noteShown === 'loading' ? (
                    <span className="flex items-center gap-2">
                      <Spinner className="size-3.5" />
                      {t('slash.loading')}
                    </span>
                  ) : (
                    t('slash.chooseProject')
                  )}
                </p>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <ArtifactPickerPopover
        open={box.artifactPickerOpen}
        onOpenChange={box.setArtifactPickerOpen}
        anchor={group}
        draft={draft}
        projectPath={box.artifactProjectPath}
        noProject={box.noProject}
        hostId={hostId}
        onPicked={() => requestAnimationFrame(() => box.focus())}
      />
      {canDelegate && (
        <DelegateAgentPickerPopover
          open={box.delegatePickerOpen}
          onOpenChange={box.setDelegatePickerOpen}
          anchor={group}
          draft={draft}
          sessionId={box.sessionId}
          hostId={hostId}
          onSelect={onDelegateSelect}
          onPicked={() => requestAnimationFrame(() => box.focus())}
        />
      )}
      {chips.overlays}
      <TextDialog target={viewing} onClose={() => setViewing(null)} />
    </>
  )
}

/**
 * A slash command's row: its name as the box draws it, what it does in the next column, and where
 * it comes from at the row's end: its plugin, Yours, Kettu, or the agent's mark for the agent's own.
 */
function SlashItem({
  id,
  command,
  agentId,
  highlighted,
  onHighlight,
  onChoose,
}: {
  id: string
  command: SlashCommand
  agentId: AgentId | null
  highlighted: boolean
  onHighlight: () => void
  onChoose: () => void
}) {
  const skill = isSkillCommand(command)
  const lower = command.name.trim().toLowerCase()
  const isSwarmEntry = lower === 'swarm' || lower === 'swarm board'
  return (
    <div
      role="option"
      id={id}
      aria-selected={highlighted}
      data-highlighted={highlighted ? '' : undefined}
      data-slash-kind={isSwarmEntry ? 'swarm' : skill ? 'skill' : 'command'}
      // Pressing a row keeps the focus, and with it the caret, in the box.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={onHighlight}
      onClick={onChoose}
      className="col-span-3 grid h-8 cursor-default grid-cols-subgrid items-center gap-x-5 rounded-md px-2 text-menu outline-none select-none data-highlighted:bg-selected"
    >
      <span className="flex min-w-0 items-center gap-1.5 font-medium text-primary">
        {isSwarmEntry ? (
          <Glyph icon={SWARM_ICON} className="size-3.25 shrink-0 text-control-on" />
        ) : (
          skill && <Glyph icon={SparklesIcon} className="size-3.25 shrink-0 text-control-on" />
        )}
        <span className="truncate">
          <span className="text-tertiary">/</span>
          {command.name}
        </span>
      </span>
      <span className="truncate text-hint text-tertiary">{command.description}</span>
      <SlashSource command={command} agentId={agentId} />
    </div>
  )
}

function SlashSource({ command, agentId }: { command: SlashCommand; agentId: AgentId | null }) {
  const { t } = useTranslation('composer')
  const swarmShortcut = useFormattedShortcut('toggleSwarm')
  const name = commandSourceName(command.source, t)
  const skill = isSkillCommand(command)
  const lower = command.name.trim().toLowerCase()
  const origin =
    name === null ? (
      agentId ? (
        <AgentMark agent={agentId} size={14} />
      ) : null
    ) : (
      <span className="max-w-32 truncate text-small text-tertiary">{name}</span>
    )
  if (lower === 'swarm board') {
    return (
      <span className="flex items-center gap-1.5">
        <span className="ksw-badge ksw-badge--sm ksw-badge--accent">
          {t('slash.swarmBoardBadge', { shortcut: swarmShortcut })}
        </span>
      </span>
    )
  }
  if (lower === 'swarm') {
    return (
      <span className="flex items-center gap-1.5">
        <span className="ksw-badge ksw-badge--sm ksw-badge--fox">
          {t('slash.swarmPreviewBadge')}
        </span>
        {origin}
      </span>
    )
  }
  if (!skill) return origin ?? <span />
  return (
    <span className="flex items-center gap-1.5">
      <span className="rounded bg-control-on-tint px-1.25 py-0.5 text-caption leading-none font-medium text-control-on">
        {t('slash.skill')}
      </span>
      {origin}
    </span>
  )
}
