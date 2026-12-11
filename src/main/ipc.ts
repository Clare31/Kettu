import { isAbsolute, join } from 'node:path'
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  shell,
} from 'electron'
import { ATTACHMENT_LIMIT } from '@shared/attachments'
import {
  BROWSER_FIND_TEXT_MAX_CHARS,
  isBrowserDevToolsMode,
  PANE_PAGE_SIZE_MODES,
  SESSION_BROWSER_ENGINES,
  type BrowserBounds,
  type BrowserDevToolsMode,
  type BrowserFindOptions,
  type BrowserOriginDecision,
  type PanePageSizeMode,
  type SessionBrowserEngine,
} from '@shared/browser'
import { isAgentId } from '@shared/agents'
import { isControlOutcome, type ControlAgent } from '@shared/control'
import {
  isNotificationSoundPreset,
  type NotificationSoundPreset,
} from '@shared/notification-sounds'
import { isAgentColor } from '@shared/settings'
import type {
  AppInfo,
  IpcInvokeChannel,
  IpcInvokeResult,
  IpcSendContract,
  PageRect,
  ReportPrepareResult,
  UnsavedFile,
} from '@shared/ipc'
import type { ReleaseNotesRangeRequestOptions, ReleaseNotesRequestOptions } from '@shared/updates'
import { parseReportRequest, type PreparedReport } from '@shared/report'
import { isHarnessId, type HarnessId } from '@shared/thread'
import { isTraySwitch, isTraySwitchAction, isTrayTarget, isTrayWidgetList } from '@shared/tray'
import type { AgentFolders } from './agent-folders'
import type { AgentHost } from './agent-host'
import { grantClipboardFiles, grantPaths } from './attachments'
import type { Artifacts } from './artifacts'
import type { GenUiFrames } from './genui/frames'
import type { Avatars } from './avatars'
import { ReportError, type Reports } from './report'
import type { BrowserViews } from './browser/views'
import type { ExternalBrowserManager } from './browser/external'
import type { SiteIcons } from './browser/site-icons'
import { originOf } from './browser/origins'
import type { SignIns } from './browser/signins/service'
import { offerUrl, signInChoice, signInRequest, signInSite } from './browser/signins/validate'
import { defaultBrowser } from './default-browser'
import { debugStatus, prepareRelaunch } from './debug-mode'
import { Editors } from './editors'
import { isDesktopAppBinary } from '../agent-host/desktop-app-binary'
import { isExecutableFile } from './executable'
import { t } from './i18n'
import { loginItemStatus } from './login-item'
import { createLogger } from './log'
import { parseActionBatch } from './action-records'
import { clearVerboseRecords, dismissUnexpectedExit, unexpectedExitNotice } from './app-log'
import { grantedPath, type MediaGrants } from './media'
import { copyImage, revealMedia, saveMediaAs } from './media-actions'
import { requestQuitByShortcut } from './menu'
import type { IslandBridge } from './island/bridge'
import { registerNativePluginIpc, type NativePluginIpcHost } from './native-plugins/ipc'
import { notifyTest, previewNotificationSound } from './notifications'
import { openLocalFile } from './open-file'
import type { QuitFlow } from './quit'
import { assertSafeScratchRootOnDisk } from './settings-schema'
import { isRendererUrl, rendererPage } from './renderer'
import { limitKeys } from './tray-limit-reads'
import type { TrayPanel } from './tray-panel'
import type { SettingsStore } from './settings'
import type { MarketKeys } from './market-keys'
import { fullDiskAccessStatus, openFullDiskAccessSettings, startKettuAppDrag } from './file-access'
import { framesSettled, isRevoked } from './subframes'
import { systemNameForRun } from './system-name'
import type { TerminalHost } from './terminal-host'
import { exportThemeFile, installThemeFile, revealThemeFile } from './theme-dialogs'
import { exportConversationFile } from './conversation-export'
import { exportUsageFile } from './usage-export'
import { exportBotFile } from './bot-export'
import type { ThemeStore } from './themes'
import type { Updater } from './updater'
import { isDevToolsContents, isOverlay, isPanel, syncWindowColorMode } from './window'

const log = createLogger('ipc')
const actionLog = createLogger('action')

export interface IpcDeps {
  settings: SettingsStore
  agentFolders: AgentFolders
  themes: ThemeStore
  avatars: Avatars
  agentHost: AgentHost
  terminalHost: TerminalHost
  artifacts: Artifacts
  genUiFrames: GenUiFrames
  browserViews: BrowserViews
  externalBrowser: ExternalBrowserManager
  siteIcons: SiteIcons
  mediaGrants: MediaGrants
  marketKeys: MarketKeys
  updater: Updater
  quit: QuitFlow
  reports: Reports
  island: Pick<IslandBridge, 'state' | 'retry'>
  nativePlugins: NativePluginIpcHost
  onPageVisibility?: (windowId: number, hidden: boolean) => void
}

interface Caller {
  window: BrowserWindow | null
  event: IpcMainInvokeEvent | IpcMainEvent
}

/**
 * Only the app's own pages, in its own windows and with no frame the frame guard refused, may call
 * main.
 */
export function isTrusted(event: IpcMainInvokeEvent | IpcMainEvent): boolean {
  const frame = event.senderFrame
  return (
    frame !== null &&
    frame === event.sender.mainFrame &&
    !isOverlay(event.sender) &&
    isRendererUrl(frame.url) &&
    !isRevoked(event.sender) &&
    BrowserWindow.fromWebContents(event.sender) !== null
  )
}

/**
 * Runs `run` with `isTrusted`, at once, or while a frame of the page is pending, once every frame
 * has committed. Held calls and messages start in the order they came, before any that come after.
 */
export function whenSettled<T>(
  event: IpcMainInvokeEvent | IpcMainEvent,
  run: (trusted: boolean) => T,
): T | Promise<T> {
  const settling = framesSettled(event.sender)
  return settling ? settling.then<T>(() => run(isTrusted(event))) : run(isTrusted(event))
}

// What the menu bar panel's page may call: the reads it shares with the window, its host port and
// its own calls. Its preload exposes no other, and main refuses the rest from it all the same.
const PANEL_CHANNELS = new Set<string>([
  'settings:get',
  'themes:get',
  'island:status',
  'agent-host:connect',
  'agent-host:restart',
  'tray:open',
  'tray:quit',
  'tray:hide',
  'tray:resize',
  'tray:switch',
  'tray:save-widgets',
  'tray:limits-due',
])

/**
 * Whether the sender may use `channel`: any for the window's page, the panel's few for its own.
 * The panel is told by its window, since a page can change its URL with history.pushState.
 */
export function mayUse(event: IpcMainInvokeEvent | IpcMainEvent, channel: string): boolean {
  const page = rendererPage(event.senderFrame?.url)
  if (isOverlay(event.sender) || isDevToolsContents(event.sender) || page === 'overlay')
    return false
  const panel = isPanel(event.sender) || page === 'tray'
  return !panel || PANEL_CHANNELS.has(channel)
}

function handle<C extends IpcInvokeChannel>(
  channel: C,
  arity: number,
  handler: (caller: Caller, ...args: unknown[]) => IpcInvokeResult<C> | Promise<IpcInvokeResult<C>>,
): void {
  ipcMain.handle(channel, async (event, ...args: unknown[]) =>
    whenSettled(event, (trusted) => {
      if (!trusted || !mayUse(event, channel)) {
        throw new Error(`Rejected "${channel}" call from untrusted sender`)
      }
      if (args.length !== arity) {
        throw new Error(`"${channel}" takes ${arity} argument(s), got ${args.length}`)
      }
      log.debug(channel)
      return handler({ window: BrowserWindow.fromWebContents(event.sender), event }, ...args)
    }),
  )
}

function on<C extends keyof IpcSendContract>(
  channel: C,
  handler: (event: IpcMainEvent, ...args: unknown[]) => void,
): void {
  ipcMain.on(channel, (event, ...args: unknown[]) => {
    void whenSettled(event, (trusted) => {
      if (trusted && mayUse(event, channel)) handler(event, ...args)
      else log.warn(`Rejected "${channel}" message from untrusted sender`)
    })
  })
}

function harnessId(value: unknown): HarnessId {
  if (!isHarnessId(value)) throw new Error(`Unknown harness "${String(value)}"`)
  return value
}

function releaseNotesOptions(value: unknown): ReleaseNotesRequestOptions | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Release notes options must be an object')
  }
  const revalidate = (value as { revalidate?: unknown }).revalidate
  if (revalidate !== undefined && typeof revalidate !== 'boolean') {
    throw new Error('Release notes "revalidate" must be a boolean')
  }
  return revalidate ? { revalidate: true } : undefined
}

function releaseNotesRangeOptions(value: unknown): ReleaseNotesRangeRequestOptions | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Release notes range options must be an object')
  }
  const record = value as { revalidate?: unknown; fromVersion?: unknown; limit?: unknown }
  if (record.revalidate !== undefined && typeof record.revalidate !== 'boolean') {
    throw new Error('Release notes "revalidate" must be a boolean')
  }
  if (
    record.fromVersion !== undefined &&
    record.fromVersion !== null &&
    typeof record.fromVersion !== 'string'
  ) {
    throw new Error('Release notes "fromVersion" must be a string or null')
  }
  if (
    record.limit !== undefined &&
    (typeof record.limit !== 'number' || !Number.isFinite(record.limit) || record.limit <= 0)
  ) {
    throw new Error('Release notes "limit" must be a positive number')
  }
  return {
    ...(record.revalidate ? { revalidate: true } : {}),
    ...(record.fromVersion !== undefined ? { fromVersion: record.fromVersion } : {}),
    ...(record.limit !== undefined ? { limit: record.limit } : {}),
  }
}

const SESSION_ID_MAX_CHARS = 256
const URL_MAX_CHARS = 8_192
const BOUNDS_MAX = 100_000

/** A session a browser call is for: untrusted input from the renderer. */
function sessionId(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > SESSION_ID_MAX_CHARS ||
    value.includes('\0')
  ) {
    throw new Error(`A session id must be a string of 1 to ${SESSION_ID_MAX_CHARS} characters`)
  }
  return value
}

/** A browser tab's id, as main named it: untrusted input from the renderer. */
export function browserTabId(value: unknown): string {
  if (typeof value !== 'string' || !/^t[0-9]{1,15}$/.test(value)) {
    throw new Error('A browser tab id must be a tab main named')
  }
  return value
}

export function externalTargetId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(value)) {
    throw new Error('An external browser target id must be a valid identifier')
  }
  return value
}

export function externalInstanceId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(value)) {
    throw new Error('An external browser instance id must be a valid identifier')
  }
  return value
}

const AGENT_NAME_MAX_CHARS = 200

/** The agent a page's pill names: untrusted input from the renderer. */
function controlAgent(value: unknown): ControlAgent | null {
  if (value === null) return null
  const { id, name, dot } = (value ?? {}) as Record<string, unknown>
  if (
    typeof id !== 'string' ||
    id.length === 0 ||
    id.length > SESSION_ID_MAX_CHARS ||
    !isAgentId(id) ||
    typeof name !== 'string' ||
    name.length > AGENT_NAME_MAX_CHARS ||
    (dot !== null && !isAgentColor(dot))
  ) {
    throw new Error('A page agent must name an agent')
  }
  return { id, name, dot }
}

/** An address the browser may open, and nothing else. */
function browserUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > URL_MAX_CHARS) {
    throw new Error(`A browser URL must be a string of 1 to ${URL_MAX_CHARS} characters`)
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('A browser URL must be absolute')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('A browser URL must be http or https')
  }
  return url.href
}

function browserBounds(value: unknown): BrowserBounds {
  if (typeof value !== 'object' || value === null)
    throw new Error('Browser bounds must be an object')
  const { x, y, width, height, radius } = value as Record<string, unknown>
  const numbers = [x, y, width, height, radius]
  if (
    numbers.some(
      (number) =>
        typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > BOUNDS_MAX,
    )
  ) {
    throw new Error('Browser bounds take five numbers from 0 to 100000')
  }
  return {
    x: Math.round(x as number),
    y: Math.round(y as number),
    width: Math.round(width as number),
    height: Math.round(height as number),
    radius: Math.round(radius as number),
  }
}

/** Validates an in-page search query passed over IPC from the renderer. */
export function browserFindText(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length > BROWSER_FIND_TEXT_MAX_CHARS ||
    value.includes('\0')
  ) {
    throw new Error(
      `A find query must be a string of at most ${BROWSER_FIND_TEXT_MAX_CHARS} characters`,
    )
  }
  return value
}

/** Validates optional in-page find flags passed over IPC from the renderer. */
export function browserFindOptions(value: unknown): BrowserFindOptions | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Find options must be an object')
  }
  const { forward, findNext, matchCase } = value as Record<string, unknown>
  if (forward !== undefined && typeof forward !== 'boolean') {
    throw new Error('Find option "forward" must be a boolean')
  }
  if (findNext !== undefined && typeof findNext !== 'boolean') {
    throw new Error('Find option "findNext" must be a boolean')
  }
  if (matchCase !== undefined && typeof matchCase !== 'boolean') {
    throw new Error('Find option "matchCase" must be a boolean')
  }
  return {
    ...(forward !== undefined ? { forward } : {}),
    ...(findNext !== undefined ? { findNext } : {}),
    ...(matchCase !== undefined ? { matchCase } : {}),
  }
}

/** Validates a built-in browser DevTools mode passed over IPC from the renderer. */
export function browserDevToolsMode(value: unknown): BrowserDevToolsMode {
  if (!isBrowserDevToolsMode(value)) {
    throw new Error('A DevTools mode must be closed, docked or detached')
  }
  return value
}

/** A rectangle of the caller's page: four finite numbers from 0, at least a pixel in size. */
function pageRect(value: unknown): PageRect {
  if (typeof value !== 'object' || value === null) throw new Error('A rectangle must be an object')
  const { x, y, width, height } = value as Record<string, unknown>
  const numbers = [x, y, width, height]
  if (
    numbers.some(
      (number) =>
        typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > BOUNDS_MAX,
    ) ||
    (width as number) < 1 ||
    (height as number) < 1
  ) {
    throw new Error('A rectangle takes four numbers from 0 to 100000, and a size of at least 1')
  }
  return { x: x as number, y: y as number, width: width as number, height: height as number }
}

const SHOW_ITEM_MAX_CHARS = 4_096

/** An origin Settings lists: scheme, host and port, as it was stored. */
function browserOrigin(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > URL_MAX_CHARS) {
    throw new Error(`An origin must be a string of 1 to ${URL_MAX_CHARS} characters`)
  }
  if (originOf(value) !== value) throw new Error('An origin is a scheme, a host and a port')
  return value
}

/** A request id main handed out for a new origin. */
function originRequestId(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    throw new Error('A browser origin request id must be a positive integer')
  }
  return value as number
}

/** The user's answer to a new origin, as the pane or the card gives it. */
function originDecision(value: unknown): BrowserOriginDecision {
  if (value !== 'session' && value !== 'project' && value !== 'deny') {
    throw new Error('A browser origin answer must be session, project or deny')
  }
  return value
}

/** A path to reveal in the file manager: untrusted input from the renderer. */
function absolutePath(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > SHOW_ITEM_MAX_CHARS) {
    throw new Error(`A path must be a string of 1 to ${SHOW_ITEM_MAX_CHARS} characters`)
  }
  if (value.includes('\0')) throw new Error('A path must not contain a NUL character')
  if (!isAbsolute(value)) throw new Error('A path must be absolute')
  return value
}

/** A project's path as the window names it: this computer's, absolute, or another host's. */
function projectPathArg(value: unknown): string {
  if (typeof value === 'string' && /^kettu-host:[0-9a-f]{32}:./.test(value)) {
    if (value.length > SHOW_ITEM_MAX_CHARS || value.includes('\0')) {
      throw new Error('A path must be a string without NUL characters')
    }
    return value
  }
  return absolutePath(value)
}

/** The `text/uri-list` the clipboard holds, as the file manager writes copied files. */
async function clipboardUriList(): Promise<string | null> {
  const [item] = await clipboard.read()
  if (!item?.types.includes('text/uri-list')) return null
  return (await item.getType('text/uri-list')).text()
}

/** Dropped or pasted paths: the renderer passes no more than fit in one message. */
function attachmentPaths(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > ATTACHMENT_LIMIT) {
    throw new Error(`Attachments take a list of at most ${ATTACHMENT_LIMIT} paths`)
  }
  return value.map(absolutePath)
}

// A few open files per project, so more than this many is not what the renderer sends.
const UNSAVED_MAX_FILES = 1_000

/** The renderer's files with unsaved edits, or null when they are not that shape. */
function unsavedFiles(value: unknown): UnsavedFile[] | null {
  if (!Array.isArray(value) || value.length > UNSAVED_MAX_FILES) return null
  const files: UnsavedFile[] = []
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return null
    const { projectPath, path } = item as Record<string, unknown>
    if (typeof projectPath !== 'string' || projectPath.length > SHOW_ITEM_MAX_CHARS) return null
    if (typeof path !== 'string' || path.length > SHOW_ITEM_MAX_CHARS) return null
    files.push({ projectPath, path })
  }
  return files
}

async function chooseProgram(window: BrowserWindow | null, title: string): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    title,
    properties: ['openFile', 'dontAddToRecent'],
    ...(process.platform === 'win32'
      ? { filters: [{ name: t('dialogs.programs'), extensions: ['exe', 'cmd', 'bat', 'com'] }] }
      : {}),
  }
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  const [path] = result.filePaths
  if (result.canceled || !path) return null
  return runnableProgram(path, process.platform)
}

/** `app:get-info`, which a device's `host.info` carries too. */
export async function appInfo(): Promise<AppInfo> {
  return {
    name: app.getName(),
    version: app.getVersion(),
    system: await systemNameForRun(),
    userDataPath: app.getPath('userData'),
    logsPath: app.getPath('logs'),
    isPackaged: app.isPackaged,
  }
}

let launchToInteractiveMs: number | null = null

/** How long the first window took to become interactive in this run, once it did. */
export function launchToInteractive(): number | null {
  return launchToInteractiveMs
}

/** A notification sound preset chosen in Settings › Notifications: untrusted input from renderer. */
export function notificationSoundPresetArg(value: unknown): NotificationSoundPreset {
  if (!isNotificationSoundPreset(value)) {
    throw new Error(`Unknown notification sound preset "${String(value)}"`)
  }
  return value
}

export function registerIpcHandlers({
  settings,
  agentFolders,
  themes,
  avatars,
  agentHost,
  terminalHost,
  artifacts,
  genUiFrames,
  browserViews,
  externalBrowser,
  siteIcons,
  mediaGrants,
  marketKeys,
  updater,
  quit,
  reports,
  island,
  nativePlugins,
  onPageVisibility,
}: IpcDeps): void {
  handle('app:get-info', 0, () => appInfo())
  handle('app:default-browser', 0, () => defaultBrowser(app))
  handle('app:capture-rect', 1, async ({ window, event }, value) => {
    const rect = pageRect(value)
    if (!window) return null
    // The page lays out in CSS pixels, which the zoom factor scales into the window's.
    const zoom = event.sender.getZoomFactor()
    const [width, height] = window.getContentSize()
    const x = Math.floor(rect.x * zoom)
    const y = Math.floor(rect.y * zoom)
    const right = Math.min(width, Math.ceil((rect.x + rect.width) * zoom))
    const bottom = Math.min(height, Math.ceil((rect.y + rect.height) * zoom))
    if (right <= x || bottom <= y) return null
    const image = await event.sender.capturePage({ x, y, width: right - x, height: bottom - y })
    if (image.isEmpty()) return null
    return new Uint8Array(image.toPNG({ scaleFactor: Math.max(1, ...image.getScaleFactors()) }))
  })

  handle('app:respond-quit', 2, (_, id, answer) => {
    if (
      !Number.isSafeInteger(id) ||
      (typeof answer !== 'boolean' && answer !== 'background' && answer !== 'when-idle')
    ) {
      throw new Error(
        '"app:respond-quit" takes a request id and a boolean, "background" or "when-idle"',
      )
    }
    quit.respond(id as number, answer)
  })

  handle('settings:get', 0, () => settings.get())
  handle('settings:update', 1, async (_, patch) => {
    const scratchRoot =
      typeof patch === 'object' &&
      patch !== null &&
      !Array.isArray(patch) &&
      typeof (patch as Record<string, unknown>).general === 'object' &&
      (patch as Record<string, unknown>).general !== null &&
      !Array.isArray((patch as Record<string, unknown>).general)
        ? ((patch as Record<string, unknown>).general as Record<string, unknown>).scratchRoot
        : undefined
    if (typeof scratchRoot === 'string') {
      await assertSafeScratchRootOnDisk(scratchRoot)
    }
    const next = settings.update(patch)
    actionLog.info('settings.update', { patch })
    return next
  })
  handle('settings:add-agent', 4, (_, harness, name, folder, options) =>
    agentFolders.add(harness, name, folder, options),
  )
  handle('settings:rename-agent', 2, (_, id, name) => agentFolders.rename(id, name))
  handle('settings:set-agent-color', 2, (_, id, color) => {
    settings.colorAgent(id, color)
  })
  handle('settings:set-agent-shared-config', 2, (_, id, sharedConfig) =>
    agentFolders.setSharedConfig(id, sharedConfig),
  )
  handle('settings:remove-agent', 2, (_, id, trash) => agentFolders.remove(id, trash))
  handle('login-item:status', 0, () => loginItemStatus())

  handle('themes:get', 0, () => themes.refresh())
  handle('themes:install', 0, ({ window }) => installThemeFile(themes, window))
  handle('themes:replace', 1, (_, token) => themes.replace(token))
  handle('themes:remove', 1, (_, id) => themes.remove(id))
  handle('themes:export', 1, ({ window }, text) => exportThemeFile(themes, window, text))
  handle('themes:reveal', 1, (_, id) => revealThemeFile(themes, id))
  handle('themes:catalog', 1, (_, refresh) => themes.catalog(refresh))
  handle('themes:install-catalog', 1, (_, id) => themes.installCatalog(id))
  handle('avatars:load', 1, (_, url) => {
    if (typeof url !== 'string' || url.length > URL_MAX_CHARS) {
      throw new Error(`An avatar URL must be a string of at most ${URL_MAX_CHARS} characters`)
    }
    return avatars.load(url)
  })

  handle('dialog:open-project', 0, async ({ window }) => {
    const options: Electron.OpenDialogOptions = {
      title: t('dialogs.openProject'),
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  handle('dialog:choose-scratch-root', 1, async ({ window }, defaultPath) => {
    if (defaultPath !== null && typeof defaultPath !== 'string') {
      throw new Error('defaultPath must be a string or null')
    }
    const options: Electron.OpenDialogOptions = {
      title: t('dialogs.chooseScratchRoot'),
      ...(defaultPath ? { defaultPath } : {}),
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  handle('dialog:choose-repository', 1, async ({ window }, defaultPath) => {
    if (defaultPath !== null && typeof defaultPath !== 'string') {
      throw new Error('defaultPath must be a string or null')
    }
    const options: Electron.OpenDialogOptions = {
      title: t('dialogs.chooseRepository'),
      ...(defaultPath ? { defaultPath } : {}),
      properties: ['openDirectory', 'dontAddToRecent'],
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  handle('dialog:choose-agent-binary', 1, async ({ window }, id) => {
    const harness = harnessId(id)
    const path = await chooseProgram(window, t('dialogs.chooseAgentProgram'))
    if (path) settings.setAgentBinary(harness, path)
    return path
  })

  handle('dialog:choose-agent-folder', 0, async ({ window }) => {
    const options: Electron.OpenDialogOptions = {
      title: t('dialogs.chooseAgentFolder'),
      properties: ['openDirectory', 'createDirectory', 'showHiddenFiles', 'dontAddToRecent'],
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    const path = result.canceled ? null : (result.filePaths[0] ?? null)
    if (path) agentFolders.remember(path)
    return path
  })

  handle('dialog:choose-mcpb-file', 0, async ({ window }) => {
    const options: Electron.OpenDialogOptions = {
      title: t('dialogs.chooseMcpbFile'),
      filters: [{ name: 'MCP Bundle', extensions: ['mcpb'] }],
      properties: ['openFile', 'dontAddToRecent'],
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  handle('dialog:choose-shell', 0, async ({ window }) => {
    const path = await chooseProgram(window, t('dialogs.chooseShell'))
    if (path) settings.setShellPath(path)
    return path
  })

  handle('dialog:export-conversation', 2, ({ window }, title, markdown) =>
    exportConversationFile(window, title, markdown),
  )

  handle('dialog:export-usage', 3, ({ window }, name, format, content) =>
    exportUsageFile(window, name, format, content),
  )

  handle('dialog:export-bot', 2, ({ window }, name, zip) => exportBotFile(window, name, zip))

  handle('dialog:add-attachments', 2, async ({ window }, kind, defaultPath) => {
    if (kind !== 'files' && kind !== 'folder') throw new Error('kind must be files or folder')
    const options: Electron.OpenDialogOptions = {
      title: t(kind === 'files' ? 'dialogs.addFiles' : 'dialogs.addFolder'),
      properties: [
        kind === 'files' ? 'openFile' : 'openDirectory',
        'multiSelections',
        'dontAddToRecent',
      ],
      ...(defaultPath === null ? {} : { defaultPath: absolutePath(defaultPath) }),
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled) return []
    const granted = await grantPaths(result.filePaths, (grants) => agentHost.grant(grants))
    return granted.flatMap((item) => (item ? [item] : []))
  })

  handle('attachments:grant', 1, (_, paths) =>
    grantPaths(attachmentPaths(paths), (grants) => agentHost.grant(grants)),
  )

  handle('attachments:clipboard-files', 1, async (_, pastedPath) =>
    grantClipboardFiles(absolutePath(pastedPath), await clipboardUriList(), (grants) =>
      agentHost.grant(grants),
    ),
  )

  const prepared = async (run: () => Promise<PreparedReport>): Promise<ReportPrepareResult> => {
    try {
      return { ok: true, report: await run() }
    } catch (error) {
      log.warn(`No problem report: ${(error as Error).message}`)
      const tooLarge = error instanceof ReportError && error.code === 'too_large'
      return { ok: false, reason: tooLarge ? 'too_large' : 'failed' }
    }
  }
  handle('report:capture', 0, async ({ window }) => {
    if (window) await reports.capture(window)
  })
  handle('report:prepare', 1, ({ window }, request) => {
    const checked = parseReportRequest(request)
    actionLog.info('report.prepare', {
      range: checked.range.kind,
      extras: checked.extras.join(','),
    })
    return prepared(() => reports.prepare(window, checked))
  })
  handle('report:adopt', 1, (_, zip) => prepared(() => reports.adopt(zip)))
  handle('report:view', 2, (_, id, path) => reports.view(id, path))
  handle('report:save', 1, ({ window }, id) => reports.save(window, id))
  handle('report:discard', 1, (_, id) => reports.discard(id))
  handle('report:recording', 0, () => reports.recordingState())
  handle('report:record', 1, (_, on) => {
    if (typeof on !== 'boolean') throw new Error('"report:record" takes a boolean')
    if (on) return reports.startRecording()
    reports.stopRecording()
    return null
  })
  handle('report:crash-notice', 0, () => unexpectedExitNotice())
  handle('report:dismiss-crash-notice', 0, () => dismissUnexpectedExit())

  handle('diagnostics:clear-verbose', 0, async () => {
    const until = settings.get().diagnostics.verboseUntil
    if (until !== null && until > Date.now()) {
      throw new Error('Turn detailed records off before deleting them')
    }
    await clearVerboseRecords()
  })

  handle('debug:get', 0, () => debugStatus())

  handle('debug:restart', 1, (_, debug) => {
    if (typeof debug !== 'boolean') throw new Error('"debug" must be a boolean')
    quit.restart(() => prepareRelaunch(debug))
  })

  handle('shell:show-data-folder', 0, async () => {
    const error = await shell.openPath(app.getPath('userData'))
    if (error) throw new Error(error)
  })

  // Revealing selects the item in the file manager and never runs it, unlike shell.openPath.
  handle('shell:show-item', 1, (_, target) => {
    shell.showItemInFolder(absolutePath(target))
  })
  // Opens an existing local regular file in its default app after validating it is not a folder or executable.
  handle('shell:open-file', 1, (_, target) => openLocalFile(target))

  const editors = new Editors({ file: join(app.getPath('userData'), 'editors.json') })
  handle('editors:list', 0, () => editors.list())
  handle('editors:open', 2, (_, editorId, target) => editors.open(editorId, target))
  handle('editors:choose', 1, ({ window }, target) => editors.choose(window, target))

  handle('media:copy-image', 1, (_, source) => copyImage(source, mediaGrants))
  handle('media:save-as', 1, ({ window }, source) => saveMediaAs(window, source, mediaGrants))
  handle('media:reveal', 1, (_, url) => revealMedia(url, mediaGrants))

  handle('media:open-external', 1, async (_, url) => {
    const error = await shell.openPath(await grantedPath(url, mediaGrants))
    if (error) throw new Error(error)
  })

  handle('notifications:test', 0, () => notifyTest(settings.get()))
  handle('notifications:preview-sound', 1, (_, sound) =>
    previewNotificationSound(notificationSoundPresetArg(sound)),
  )
  handle('island:status', 0, () => island.state())
  handle('island:retry', 0, () => island.retry())
  registerNativePluginIpc(handle, nativePlugins)

  handle('update:get-status', 0, () => updater.getStatus())
  handle('update:check', 0, () => updater.check())
  handle('update:download', 0, () => updater.download())
  handle('update:cancel', 0, () => {
    updater.cancel()
  })
  handle('update:restart', 0, () => {
    updater.restart()
  })
  handle('update:running-work', 0, () => quit.runningWork())
  handle('update:restart-confirmed', 0, () => updater.restartConfirmed())
  handle('update:restart-when-idle', 0, () => updater.restartWhenIdle())
  handle('update:cancel-restart-when-idle', 0, () => updater.cancelRestartWhenIdle())
  handle('update:dismiss', 0, () => updater.dismiss())
  handle('update:release-notes', 2, (_, version, options) =>
    updater.releaseNotes(version, releaseNotesOptions(options)),
  )
  handle('update:release-notes-range', 2, (_, version, options) =>
    updater.releaseNotesRange(version, releaseNotesRangeOptions(options)),
  )

  handle('agent-host:restart', 0, () => {
    agentHost.restart()
  })
  handle('terminal-host:restart', 0, () => {
    terminalHost.restart()
  })
  handle('terminal-host:running', 0, () => terminalHost.running)

  handle('artifact:open', 1, ({ event }, id) => artifacts.open(event.sender, id))
  handle('artifact:close', 1, ({ event }, url) => artifacts.close(event.sender, url))
  handle('genui:open-frame', 1, ({ event }, html) => genUiFrames.open(event.sender, html))
  handle('genui:close-frame', 1, ({ event }, url) => genUiFrames.close(event.sender, url))
  handle('artifact:thumbnail', 3, (_, id, version, layout) =>
    artifacts.thumbnail(id, version, layout),
  )
  handle('artifact:part-thumbnail', 3, (_, id, version, part) =>
    artifacts.partThumbnail(id, version, part),
  )
  handle('artifact:open-external', 2, (_, id, version) => artifacts.openExternal(id, version))
  handle('artifact:reveal', 2, (_, id, version) => artifacts.reveal(id, version))
  handle('artifact:export', 2, ({ window }, id, version) => artifacts.export(window, id, version))
  handle('artifact:page-image', 4, async (_, id, version, page, size) => {
    const image = await artifacts.png(id, version, page, size)
    return image ? image.toString('base64') : null
  })
  handle('artifact:png', 5, ({ window }, id, version, page, size, name) =>
    artifacts.savePng(window, id, version, page, size, name),
  )
  handle('artifact:export-as', 4, ({ window }, id, version, format, sheet) =>
    artifacts.exportAs(window, id, version, format, sheet),
  )
  handle('artifact:import', 2, ({ window }, project, kind) =>
    artifacts.import(window, project, kind),
  )

  // The store checks the patch against the server's spec in the settings.
  handle('marketplace:set-keys', 1, (_, patch) => marketKeys.set(patch))
  handle('marketplace:set-agent-env', 3, (_, agentId, variable, value) => {
    if (typeof agentId !== 'string' || typeof variable !== 'string') {
      throw new TypeError('The agent and environment variable must be named')
    }
    if (value !== null && typeof value !== 'string') {
      throw new TypeError('The environment value must be text or null')
    }
    return marketKeys.setAgentEnv(agentId, variable, value)
  })

  handle('browser:show', 3, (_, id, agent, readOnly) => {
    if (typeof readOnly !== 'boolean')
      throw new Error('"browser:show" takes a boolean readOnly flag')
    browserViews.show(sessionId(id), controlAgent(agent), readOnly)
  })
  handle('browser:hide', 1, (_, id) => browserViews.hide(sessionId(id)))
  handle('browser:close', 1, (_, id) => browserViews.close(sessionId(id)))
  handle('browser:new-tab', 1, (_, id) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return null
    return browserViews.newTab(page)
  })
  handle('browser:select-tab', 2, (_, id, tab) =>
    browserViews.selectTab(sessionId(id), browserTabId(tab)),
  )
  handle('browser:close-tab', 2, (_, id, tab) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return
    browserViews.closeTab(page, browserTabId(tab))
  })
  handle('browser:revoke-tab', 2, (_, id, tab) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return
    browserViews.allowTab(page, browserTabId(tab), false)
  })
  handle('browser:bounds', 2, (_, id, bounds) =>
    browserViews.setBounds(sessionId(id), browserBounds(bounds)),
  )
  // The pane's own controls act for the user, except while the agent has the page: they are held
  // back as a click on it is, and only Take over takes it.
  handle('browser:navigate', 2, (_, id, url) => {
    const page = sessionId(id)
    const address = browserUrl(url)
    if (browserViews.paneControl(page)) browserViews.navigate(page, address)
  })
  // Opening a link from the thread selects a matching tab or opens a user tab without disturbing the agent's.
  handle('browser:open-link', 2, (_, id, url) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return
    browserViews.openLink(page, browserUrl(url))
  })
  handle('browser:back', 1, (_, id) => {
    if (browserViews.paneControl(sessionId(id))) browserViews.back(sessionId(id))
  })
  handle('browser:forward', 1, (_, id) => {
    if (browserViews.paneControl(sessionId(id))) browserViews.forward(sessionId(id))
  })
  handle('browser:reload', 1, (_, id) => {
    if (browserViews.paneControl(sessionId(id))) browserViews.reload(sessionId(id))
  })
  handle('browser:stop', 1, (_, id) => {
    const page = sessionId(id)
    if (browserViews.paneControl(page)) browserViews.stop(page)
  })
  handle('browser:open-external', 1, (_, id) => browserViews.openExternal(sessionId(id)))
  handle('browser:page-size', 2, async (_, id, size) => {
    if (!(PANE_PAGE_SIZE_MODES as readonly unknown[]).includes(size)) {
      throw new Error('A page size must be fit, desktop, tablet or phone')
    }
    const page = sessionId(id)
    if (browserViews.paneControl(page)) {
      await browserViews.setPageSize(page, size as PanePageSizeMode)
    }
  })
  handle('browser:set-annotate', 2, async (_, id, enabled) => {
    if (typeof enabled !== 'boolean') {
      throw new Error('"browser:set-annotate" takes whether annotation mode is enabled')
    }
    const page = sessionId(id)
    if (enabled && !browserViews.paneControl(page)) return false
    return browserViews.setAnnotate(page, enabled)
  })
  handle('browser:find', 3, (_, id, text, options) =>
    browserViews.findInPage(sessionId(id), browserFindText(text), browserFindOptions(options)),
  )
  handle('browser:stop-find', 1, (_, id) => browserViews.stopFindInPage(sessionId(id)))
  handle('browser:focus-page', 1, (_, id) => browserViews.focusPage(sessionId(id)))
  handle('browser:set-devtools', 2, (_, id, mode) =>
    browserViews.setDevTools(sessionId(id), browserDevToolsMode(mode)),
  )
  handle('browser:devtools-bounds', 2, (_, id, bounds) =>
    browserViews.setDevToolsBounds(sessionId(id), bounds === null ? null : browserBounds(bounds)),
  )
  handle('browser:console-errors', 1, (_, id) => browserViews.consoleErrors(sessionId(id)))
  handle('browser:clear-console-errors', 1, (_, id) =>
    browserViews.clearConsoleErrors(sessionId(id)),
  )
  handle('browser:freeze', 1, (_, id) => browserViews.freeze(sessionId(id)))
  handle('browser:thaw', 1, (_, id) => browserViews.thaw(sessionId(id)))
  handle('browser:capture', 1, (_, id) => browserViews.capture(sessionId(id)))
  handle('browser:take-over', 1, (_, id) =>
    browserViews.controlRequest(sessionId(id), { type: 'take-over' }),
  )
  handle('browser:hand-back', 1, (_, id) =>
    browserViews.controlRequest(sessionId(id), { type: 'hand-back' }),
  )
  handle('browser:release-takeover', 1, (_, id) => browserViews.releaseTakeover(sessionId(id)))
  handle('browser:answer-ask', 2, (_, id, outcome) => {
    if (!isControlOutcome(outcome)) throw new Error('An answer to a step must be done or skipped')
    browserViews.controlRequest(sessionId(id), { type: 'answer', outcome })
  })
  // The pane's bar and the thread's card both answer through main, so the page and the thread agree.
  handle('browser:answer-origin', 3, (_, id, requestId, decision) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return
    browserViews.answerOrigin(page, originRequestId(requestId), originDecision(decision))
  })
  handle('file-access:status', 0, () => fullDiskAccessStatus())
  handle('file-access:open-settings', 0, () => openFullDiskAccessSettings())
  handle('file-access:start-app-drag', 0, (caller) => startKettuAppDrag(caller.event.sender))
  handle('browser:allowed-sites', 0, () => browserViews.allowedSites())
  handle('browser:remove-allowed-site', 2, (_, projectPath, origin) => {
    browserViews.removeAllowedSite(projectPathArg(projectPath), browserOrigin(origin))
  })
  handle('browser:clear-data', 0, async () => {
    await siteIcons.clear()
    await browserViews.clearData()
  })
  handle('browser:site-icons', 0, () => siteIcons.all())
  handle('browser:load-site-icon', 1, (_, url) => siteIcons.link(browserUrl(url)))
  // Records only the site, never an icon: those come from the browser's own pages.
  handle('browser:site-opened', 1, (_, url) => siteIcons.visited(browserUrl(url)))
  handle('browser:external-status', 0, () => externalBrowser.status())
  handle('browser:external-test', 0, () => externalBrowser.testConnection())
  handle('browser:external-disconnect', 0, () => externalBrowser.disconnect())
  handle('browser:external-session-state', 1, (_, id) =>
    externalBrowser.sessionState(sessionId(id)),
  )
  handle('browser:set-session-engine', 2, (_, id, engine) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page) && engine !== 'builtin') {
      throw new Error('Isolated Bot sessions must use Kettu built-in browser')
    }
    if (!(SESSION_BROWSER_ENGINES as readonly unknown[]).includes(engine)) {
      throw new Error('A session browser engine must be builtin, extension or autoconnect')
    }
    return externalBrowser.setSessionEngine(page, engine as SessionBrowserEngine)
  })
  handle('browser:external-chrome-tabs', 1, (_, id) =>
    externalBrowser.listUserChromeTabs(sessionId(id)),
  )
  handle('browser:external-share-tab', 2, (_, id, targetId) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return externalBrowser.sessionState(page)
    return externalBrowser.shareTab(page, externalTargetId(targetId), { makeActive: true })
  })
  handle('browser:external-revoke-tab', 2, (_, id, targetId) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return externalBrowser.sessionState(page)
    return externalBrowser.revokeTab(page, externalTargetId(targetId))
  })
  handle('browser:external-focus-tab', 1, (_, targetId) =>
    externalBrowser.focusTab(externalTargetId(targetId)),
  )
  handle('browser:external-close-tab', 2, (_, id, targetId) => {
    const page = sessionId(id)
    if (browserViews.isReadOnly(page)) return externalBrowser.sessionState(page)
    return externalBrowser.closeSessionTab(page, externalTargetId(targetId))
  })
  handle('browser:external-register-host', 0, () => externalBrowser.registerNativeHost())
  handle('browser:external-set-default-instance', 1, (_, instanceId) =>
    externalBrowser.setDefaultExtensionInstance(externalInstanceId(instanceId)),
  )
  handle('browser:external-ping-instance', 1, (_, instanceId) =>
    externalBrowser.pingExtensionInstance(externalInstanceId(instanceId)),
  )

  on('agent-host:connect', (event) => agentHost.connect(event.sender))
  on('terminal-host:connect', (event) => terminalHost.connect(event.sender))

  on('app:confirm-quit-unhandled', (event, id) => {
    if (Number.isSafeInteger(id)) quit.unhandled(id as number, event.sender)
  })

  on('app:set-unsaved', (event, files) => {
    const valid = unsavedFiles(files)
    if (valid) quit.setUnsaved(event.sender, valid)
    else log.warn('Rejected "app:set-unsaved" with malformed files')
  })

  on('app:page-visibility', (event, hidden) => {
    if (typeof hidden !== 'boolean') return
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window) onPageVisibility?.(window.id, hidden)
  })

  on('window:color-mode', (event, mode) => {
    if (mode !== 'light' && mode !== 'dark') {
      log.warn('Rejected "window:color-mode" with invalid mode')
      return
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window) syncWindowColorMode(window, mode)
  })

  on('app:close-window', (event) => BrowserWindow.fromWebContents(event.sender)?.close())

  on('app:quit-shortcut', (event) => {
    if (process.platform === 'darwin') return
    requestQuitByShortcut({
      triggeredByAccelerator: true,
      window: BrowserWindow.fromWebContents(event.sender),
    })
  })

  on('browser:sessions', (_event, ids) => {
    if (
      !Array.isArray(ids) ||
      ids.length > 100_000 ||
      !ids.every((id) => typeof id === 'string' && id.length <= SESSION_ID_MAX_CHARS)
    ) {
      log.warn('Rejected "browser:sessions" with malformed ids')
      return
    }
    browserViews.setSessions(ids as string[])
  })

  on('browser:active-session', (_event, active) => {
    if (active === null) {
      externalBrowser.setActiveSession(null)
      return
    }
    if (typeof active !== 'object' || Array.isArray(active)) {
      log.warn('Rejected "browser:active-session" with malformed payload')
      return
    }
    const rec = active as Record<string, unknown>
    if (
      typeof rec.sessionId !== 'string' ||
      rec.sessionId.length === 0 ||
      rec.sessionId.length > SESSION_ID_MAX_CHARS ||
      (rec.title !== null && typeof rec.title !== 'string') ||
      (rec.agentName !== null && typeof rec.agentName !== 'string') ||
      typeof rec.readOnly !== 'boolean'
    ) {
      log.warn('Rejected "browser:active-session" with invalid fields')
      return
    }
    externalBrowser.setActiveSession({
      sessionId: rec.sessionId,
      title: rec.title === null ? null : rec.title.slice(0, 200),
      agentName: rec.agentName === null ? null : rec.agentName.slice(0, 100),
      readOnly: rec.readOnly,
    })
  })

  on('diagnostics:actions', (event, actions) => {
    const { records, rejected } = parseActionBatch(actions, Date.now())
    const window = BrowserWindow.fromWebContents(event.sender)?.id ?? null
    for (const record of records) {
      actionLog.info(record.name, { ...record.data, window, at: new Date(record.at).toISOString() })
    }
    if (rejected > 0) log.warn(`Rejected ${rejected} action record(s) from a window`)
  })

  on('perf:interactive', () => {
    const ms = Math.round(process.uptime() * 1000)
    if (launchToInteractiveMs === null) {
      launchToInteractiveMs = ms
      log.info(`perf:interactive ${ms} ms after launch`)
    } else {
      log.info(`perf:interactive again (a reload) at ${ms} ms`)
    }
  })
}

/** The menu bar panel's calls, taken from the panel's own page alone. */
export function registerTrayIpc(panel: TrayPanel): void {
  on('tray:open', (event, target) => {
    if (panel.owns(event.sender) && isTrayTarget(target)) panel.open(target)
  })
  on('tray:quit', (event) => {
    if (panel.owns(event.sender)) panel.quit()
  })
  on('tray:hide', (event) => {
    if (panel.owns(event.sender)) panel.hide()
  })
  on('tray:resize', (event, height) => {
    if (panel.owns(event.sender)) panel.resize(height)
  })
  handle('tray:switch', 2, ({ event }, which, action) => {
    if (!panel.owns(event.sender)) {
      throw new Error('Rejected "tray:switch" call from untrusted sender')
    }
    if (!isTraySwitch(which) || !isTraySwitchAction(action)) {
      throw new Error('"tray:switch" takes a switch and an action')
    }
    return panel.switchTile(which, action)
  })
  handle('tray:save-widgets', 1, ({ event }, widgets) => {
    if (!panel.owns(event.sender)) {
      throw new Error('Rejected "tray:save-widgets" call from untrusted sender')
    }
    if (!isTrayWidgetList(widgets)) {
      throw new Error('"tray:save-widgets" takes a valid list of tray widgets')
    }
    return panel.saveWidgets(widgets)
  })
  handle('tray:limits-due', 1, ({ event }, keys) => {
    if (!panel.owns(event.sender)) {
      throw new Error('Rejected "tray:limits-due" call from untrusted sender')
    }
    const parsed = limitKeys(keys)
    if (!parsed) throw new Error('"tray:limits-due" takes a list of account keys')
    return panel.limitsDue(parsed)
  })
}

/** Bringing sign-ins from the user's own browsers; nothing these answer holds a cookie's value. */
export function registerSignInIpc(signIns: SignIns): void {
  handle('sign-ins:sources', 0, () => signIns.sources())
  handle('sign-ins:sites', 1, (_, choice) => signIns.sites(signInChoice(choice)))
  handle('sign-ins:bring', 1, (_, request) => signIns.bring(signInRequest(request)))
  handle('sign-ins:cancel', 0, () => signIns.cancel())
  handle('sign-ins:brought', 0, () => signIns.brought())
  handle('sign-ins:remove', 1, (_, site) => signIns.remove(signInSite(site)))
  handle('sign-ins:offer', 1, (_, url) => signIns.offer(offerUrl(url)))
}

async function runnableProgram(file: string, platform: NodeJS.Platform): Promise<string> {
  if (!(await isExecutableFile(file, platform))) {
    throw new Error(t('hostAdmin.notProgram', { path: file }))
  }
  if (await isDesktopAppBinary(file, platform)) {
    throw new Error(t('hostAdmin.desktopAppProgram', { path: file }))
  }
  return file
}
