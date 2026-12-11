import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  nativeTheme,
  powerMonitor,
  protocol,
  safeStorage,
  session,
  shell,
  systemPreferences,
  webContents,
} from 'electron'
import { ATTENTION_SETTING } from '@shared/attention'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { BROWSER_PARTITION, sessionBrowserTabsOf } from '@shared/browser'
import { browserHostFile } from '@shared/browser-host'
import { IDLE_CONTROL } from '@shared/control'
import { matchLocale, resolveLocale, type Locale } from '@shared/locale'
import { restartWaitsFor, type UpdateStatus } from '@shared/updates'
import type { SettingFacts } from '@shared/host-control'
import {
  resolveEffectiveBrowserProxy,
  stepZoom,
  type SettingsFile,
  type ZoomStep,
} from '@shared/settings'
import { AGENTS_FOLDER, KETTU_HOME_FOLDER } from '@shared/storage'
import { AgentFolders } from './agent-folders'
import { AgentHost } from './agent-host'
import { Artifacts, disableDnsPrefetching } from './artifacts'
import { artifactScheme } from './artifacts/protocol'
import { GenUiFrames, genUiScheme, guardGenUiFrames, serveGenUiFrames } from './genui/frames'
import { renderDecisionHtmlPng } from './genui/render-png'
import { AppStateStore } from './app-state'
import { APP_USER_MODEL_ID, applyAppIcon, initAppIcon } from './app-icon'
import { Avatars } from './avatars'
import { applyBadgeTo, setBadgeCount, setBadgeEnabled } from './badge'
import { BrowserTabsReporter } from './browser/tabs-reporter'
import { BrowserViews } from './browser/views'
import { ExternalBrowserManager } from './browser/external'
import { BrowserTools } from './browser/tools'
import { BrowserOriginStore } from './browser/origins'
import { SiteIcons } from './browser/site-icons'
import { startSignIns } from './browser/signins'
import { asksForDebug, isDebugRun, lockData, prepareRelaunch, startDebugMode } from './debug-mode'
import { broadcast, sendCommand } from './events'
import { DYNAMIC_ISLAND_PLUGIN_ID } from '@shared/native-plugins'
import { locale as currentLocale, islandHelperStrings, islandT, setLocale } from './i18n'
import { IslandBridge } from './island/bridge'
import { appUpdate } from './island/notices'
import { bundledIslandHelperFile, spawnIslandHelper } from './island/helper'
import { IslandHostPort } from './island/host-port'
import { ClientNativePluginHost } from './native-plugins/host'
import { mainDiagnostics } from './diagnostics'
import {
  appInfo,
  launchToInteractive,
  registerIpcHandlers,
  registerSignInIpc,
  registerTrayIpc,
} from './ipc'
import { configurePageRecovery } from './page-recovery'
import { RELEASE_NOTES_CACHE_FILE } from './release-notes-cache'
import { Reports } from './report'
import { MediaGrants, mediaScheme, serveMedia } from './media'
import { createLogger } from './log'
import { installMenu, syncAlwaysOnTopMenu } from './menu'
import { isOpenedAtLogin, startMode, syncLoginItem } from './login-item'
import {
  notifyAttention,
  notifyNotice,
  playAttentionSound,
  playScenarioSound,
  RepeatedNotices,
} from './notifications'
import { notificationSoundPlayer } from './notification-sound'
import { IdleSleepBlocker } from './power-save'
import {
  BrowserProxySync,
  CustomProxyAuthHandler,
  detectUnsupportedSocksBrowserProxyAuth,
  detectUnsupportedSocksProxyAuth,
  sessionProxy,
} from './proxy'
import { restrictPermissions } from './permissions'
import { QuitFlow } from './quit'
import { watchClockJump, type ClockJumpWatcher } from './clock-jump'
import { MarketKeys, marketKeysFile, type IdentityCipher } from './market-keys'
import { installDiscoveredMcp } from './mcp-install'
import { rendererPage } from './renderer'
import { SettingsStore } from './settings'
import { answerSettingsCall } from './settings-call'
import { hostSettings, reachesHost, terminalSettings } from './settings-schema'
import { hasPendingFrame, isRevoked, watchSubframes } from './subframes'
import { PluginHost } from './plugin-host'
import { TerminalHost } from './terminal-host'
import { ThemeCatalog } from './theme-catalog'
import { readPluginThemes, readThemeFolder, readThemeSources, ThemeStore } from './themes'
import { KettuTray } from './tray'
import { openTrayTarget, TrayPanel } from './tray-panel'
import { TRAY_HOST_EVENTS } from '@shared/tray'
import { Updater } from './updater'
import { clearUpdateResume, saveUpdateResume } from './update-resume'
import { devUserDataPath } from './user-data'
import {
  applyVerbose,
  cancelPendingSessionEnd,
  logsFolder,
  markCleanExit,
  markPendingSessionEnd,
  markRunning,
  openAppLog,
  watchConsole,
  watchProcesses,
} from './app-log'
import { attachWindowsSessionEndListeners, WindowsSessionEndWatcher } from './windows-session-end'
import { flushLogSync, redactLogText } from '@shared/log/process-log'
import { writeReport } from '@shared/log/report-bundle'
import { PLUGIN_THEMES_FILE } from '@shared/plugin-themes'
import {
  applyAlwaysOnTop,
  applyTheme,
  applyWindowTheme,
  applyZoom,
  appWindows,
  configureWindows,
  createDevToolsWindow,
  createHiddenBrowserHostWindow,
  createMainWindow,
  currentWindow,
  isAppHidden,
  isDevToolsWindow,
  isHiddenBrowserHostWindow,
  isHiddenOnClose,
  setBeforeShowWindow,
  showMainWindow,
  watchTheme,
  watchWindowVisibility,
  WindowStateStore,
} from './window'

// 本地桌面窗口隐藏或被完全遮挡时的流式补丁合并节拍（毫秒）；session.summary 不受此限制。
const HIDDEN_LOCAL_PACE_MS = 2_000

const log = createLogger('main')
const actionLog = createLogger('action')

// Chromium draws classic scrollbars with arrow buttons on Linux; overlay ones take no room and
// fade when idle, as on macOS. Windows reads the feature before this code runs, so the renderer
// draws its scrollbars there (globals.css).
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar')
}

// Set before anything reads the data folder and before the single-instance lock, which Electron
// keys on it.
const userDataSwitch = app.commandLine.getSwitchValue('user-data-dir')
const devUserData = devUserDataPath({
  isPackaged: app.isPackaged,
  switchValue: userDataSwitch,
  appData: app.getPath('appData'),
  override: process.env['KETTU_USER_DATA'],
  cwd: process.cwd(),
})
if (devUserData) {
  app.setPath('userData', devUserData)
  log.info(`Development run: data in ${devUserData}`)
}

async function start(): Promise<void> {
  const userDataPath = app.getPath('userData')
  const themesDir = join(userDataPath, 'themes')
  const themeSourcesFile = join(userDataPath, 'theme-sources.json')
  const pluginThemesFile = join(userDataPath, PLUGIN_THEMES_FILE)
  // Read while Electron starts, so the first window already has the right theme and bounds.
  const loading = Promise.all([
    SettingsStore.load(userDataPath),
    WindowStateStore.load(userDataPath),
    AppStateStore.load(userDataPath),
    readThemeFolder(themesDir),
    readThemeSources(themeSourcesFile),
    readPluginThemes(pluginThemesFile),
  ])
  let ready = false
  app.on('second-instance', (_event, _argv, _cwd, data) => {
    cancelPendingSessionEnd()
    log.info('Second instance activated existing app')
    if (!ready) return
    // One Kettu per data folder, so debugging this one takes a restart, which the window asks.
    if (asksForDebug(data) && !isDebugRun()) sendCommand({ kind: 'confirm-debug-restart' })
    else showMainWindow()
  })

  await app.whenReady()
  watchProcesses()
  void markRunning().catch((error: unknown) => log.error('Could not mark the run', error))
  electronApp.setAppUserModelId(APP_USER_MODEL_ID)
  const wasOpenedAtLogin =
    process.platform === 'darwin' ? app.getLoginItemSettings().wasOpenedAtLogin : false
  initAppIcon(appWindows, { onWindowTaskbarChanged: applyBadgeTo })
  // The window's page only: the menu bar panel's needs no clipboard.
  restrictPermissions(
    session.defaultSession,
    (url) => rendererPage(url) === 'index',
    (contents) => isRevoked(contents) || hasPendingFrame(contents),
  )
  const [settings, windowState, appState, themeFolder, themeSources, pluginThemes] = await loading
  syncLoginItem(settings.get().general.openAtLogin)
  const start = startMode(
    process.platform,
    isOpenedAtLogin(process.platform, process.argv, wasOpenedAtLogin),
    settings.get().general.background,
  )

  // The system's languages are read once; macOS and Windows ask for a restart to change them.
  const systemLocale = matchLocale(app.getPreferredSystemLanguages())
  const localeOf = (file: SettingsFile): Locale =>
    resolveLocale(file.general.language, systemLocale)
  setLocale(localeOf(settings.get()))
  applyAppIcon(settings.get().appearance.appIcon)
  applyTheme(settings.get().appearance.theme)
  applyZoom(settings.get().appearance.zoom)
  applyAlwaysOnTop(settings.get().appearance.alwaysOnTop)
  let browserSessionForProxyAuth: Electron.Session | null = null
  const proxyAuth = new CustomProxyAuthHandler({
    getProxy: () => settings.get().proxy,
    getBrowserProxy: () => settings.get().browser.proxy,
    isBrowserWebContents: (wc) =>
      browserSessionForProxyAuth !== null && wc.session === browserSessionForProxyAuth,
    onWarn: (message) => log.warn(message),
  })
  app.on('login', (event, wc, details, authInfo, callback) => {
    proxyAuth.handleLogin(event, wc, details, authInfo, callback)
  })
  const warnIfUnsupportedSocksProxy = (proxy: SettingsFile['proxy']): void => {
    const socksAuth = detectUnsupportedSocksProxyAuth(proxy)
    if (!socksAuth) return
    const source = proxy.mode === 'custom' ? 'Custom proxy' : 'Environment proxy'
    log.warn(
      `${source} ${socksAuth.endpoint} includes SOCKS credentials, which Chromium/Electron sessions do not support; use an HTTP/HTTPS proxy or a local unauthenticated SOCKS bridge instead.`,
    )
  }
  const warnIfUnsupportedSocksBrowserProxy = (
    browserProxy: SettingsFile['browser']['proxy'],
  ): void => {
    const socksAuth = detectUnsupportedSocksBrowserProxyAuth(browserProxy)
    if (!socksAuth) return
    log.warn(
      `Browser custom proxy ${socksAuth.endpoint} includes SOCKS credentials, which Chromium/Electron sessions do not support; use an HTTP/HTTPS proxy, follow global / no proxy, or a local unauthenticated SOCKS bridge instead.`,
    )
  }
  warnIfUnsupportedSocksProxy(settings.get().proxy)
  warnIfUnsupportedSocksBrowserProxy(settings.get().browser.proxy)
  // The catalog's own session, so its requests follow the proxy setting and keep no cookies or
  // storage. Only its dialog reads it, so startup does not wait for the proxy.
  const themesSession = session.fromPartition('kettu-themes')
  let themesProxy = themesSession.setProxy(sessionProxy(settings.get().proxy))
  const catalog = new ThemeCatalog(async (url, init) => {
    await themesProxy
    return themesSession.fetch(url, init) as unknown as Promise<Response>
  })
  // Pull request authors' avatars, on a session of their own for the same reasons.
  const avatarsSession = session.fromPartition('kettu-avatars')
  let avatarsProxy = avatarsSession.setProxy(sessionProxy(settings.get().proxy))
  const avatars = new Avatars(async (url, init) => {
    await avatarsProxy
    return avatarsSession.fetch(url, init) as unknown as Promise<Response>
  })
  // Release notes fetched from GitHub Releases, honoring the app's proxy without cookies or HTTP cache.
  const releaseNotesSession = session.fromPartition('kettu-release-notes', { cache: false })
  let releaseNotesProxy = releaseNotesSession.setProxy(sessionProxy(settings.get().proxy))
  // Dedicated session pinned to OS system proxy mode so agent-host and plugins can query
  // Chromium's native Windows/macOS/Linux proxy stack (including PAC and bypass rules).
  const systemProxySession = session.fromPartition('kettu-system-proxy', { cache: false })
  const systemProxyReady = systemProxySession.setProxy({ mode: 'system' })
  // Off, nothing of this computer reaches Kettu's services: the account, relay, push and sharing.
  // The Kettu account's requests and avatars, on a session of their own for the same reasons.
  // The overlays follow the themes as the window does; they are made after them.
  const browserViewsRef: { current: BrowserViews | null } = { current: null }
  const themes = new ThemeStore(
    themeFolder,
    themeSources,
    pluginThemes,
    settings.get().appearance.colorTheme,
    {
      dir: themesDir,
      sourcesFile: themeSourcesFile,
      pluginFile: pluginThemesFile,
      catalog,
      select: (id) => settings.update({ appearance: { colorTheme: id } }),
      changed: (state, chosen) => {
        applyWindowTheme(chosen)
        broadcast('themes:changed', state)
        browserViewsRef.current?.lookChanged()
      },
    },
  )
  applyWindowTheme(themes.chosenTheme())
  watchTheme()
  configureWindows({ state: windowState, systemLocale })
  setBadgeEnabled(settings.get().notifications.badge)
  // Shown while general.trayIcon is on, whatever Run in the background says. The updater is made later.
  let checkForUpdates = (): void => {}
  // The panel's page reads its settings as it starts, so it opens only once main answers calls.
  let ipcReady = false
  const trayPanel =
    process.platform === 'darwin'
      ? new TrayPanel({
          systemLocale,
          open: (target) => openTrayTarget(target),
          quit: () => app.quit(),
          toggle: (which, action) => {
            if (which === 'island') {
              if (action === 'retry') island.retry()
              else settings.update({ notifications: { island: action === 'on' } })
            } else if (which === 'sound') {
              settings.update({ notifications: { sound: action === 'on' } })
            } else if (which === 'theme') {
              const order = ['system', 'light', 'dark'] as const
              const current = settings.get().appearance.theme
              const next = order[(order.indexOf(current) + 1) % order.length]!
              settings.update({ appearance: { theme: next } })
            }
          },
          saveWidgets: (widgets) => {
            settings.update({ appearance: { trayWidgets: widgets } })
          },
        })
      : null
  const tray = new KettuTray({
    open: () => showMainWindow(),
    quit: () => app.quit(),
    newSession: () => sendCommand({ kind: 'new-session' }),
    // As the app menu's item does: About shows the answer, the window being closed or not.
    checkForUpdates: () => {
      sendCommand({ kind: 'open-settings', section: 'about' })
      checkForUpdates()
    },
    openDebugMode: () => sendCommand({ kind: 'open-settings', section: 'advanced' }),
    ...(trayPanel
      ? {
          togglePanel: (bounds: Electron.Rectangle) => {
            if (!ipcReady) return false
            trayPanel.toggle(bounds)
            return true
          },
          hidePanel: () => trayPanel.hide(),
          disposePanel: () => trayPanel.dispose(),
        }
      : {}),
  })
  tray.setAppearance(settings.get().appearance)
  tray.setVisible(settings.get().general.trayIcon)

  const mediaGrants = new MediaGrants()
  const browserOrigins = await BrowserOriginStore.load(userDataPath)
  // From the pages' own partition, with the cache they loaded the icon into. The file is read in
  // the background; the window asks for the icons and waits for it then.
  const browserSession = session.fromPartition(BROWSER_PARTITION)
  browserSessionForProxyAuth = browserSession
  const browserProxy = new BrowserProxySync(browserSession, {
    onError: (error) => log.warn(`Failed to update built-in browser proxy: ${String(error)}`),
  })
  void browserProxy.sync(settings.get().proxy, settings.get().browser.proxy)
  const siteIcons = SiteIcons.open(userDataPath, {
    fetch: async (url, init) => {
      await browserProxy.ready()
      return browserSession.fetch(url, init) as unknown as Promise<Response>
    },
    changed: (event) => broadcast('browser:site-icon', event),
  })
  const signIns = await startSignIns(userDataPath, browserSession.cookies, (sites) =>
    broadcast('sign-ins:changed', sites),
  )
  registerSignInIpc(signIns.signIns)
  // The browser tools need the host to answer them, and the pages need the window, so each takes
  // the other's work through this one late binding.
  let browserTools: BrowserTools | null = null
  // The host shows a new origin in the session's thread; it is made after the pages.
  const hostRef: { current: AgentHost | null } = { current: null }
  const browserTabsReporter = new BrowserTabsReporter({
    reportLocal: (sessionId, tabs) => hostRef.current?.browserTabs(sessionId, tabs),
    syncLocal: (sessions) => hostRef.current?.syncBrowserTabs(sessions),
  })
  // 延迟绑定退出状态，避免在 quitFlow 初始化前产生 TDZ 引用
  let isAppQuitting = (): boolean => false
  const browserViews = new BrowserViews({
    window: currentWindow,
    ensureWindow: () => (isAppQuitting() ? null : createHiddenBrowserHostWindow()),
    canEnsureWindow: () => !isAppQuitting(),
    send: (state) => {
      broadcast('browser:state', state)
      browserTabsReporter.update(state.sessionId, sessionBrowserTabsOf(state))
    },
    dialogOpened: (tabId, type, accepted) => browserTools?.dialogOpened(tabId, type, accepted),
    control: (sessionId) => browserTools?.control(sessionId) ?? IDLE_CONTROL,
    isInjecting: (tabId) => browserTools?.isInjecting(tabId) ?? false,
    overlayRequest: (sessionId, request) => {
      if (request.type === 'take-over') browserTools?.takeOver(sessionId)
      else if (request.type === 'hand-back') browserTools?.handBack(sessionId)
      else if (request.type === 'answer') browserTools?.answerAsk(sessionId, request.outcome)
    },
    settings: () => settings.get(),
    themes: () => themes.state(),
    systemLocale,
    created: (tabId, contents) => browserTools?.watch(tabId, contents),
    reattached: (tabId, contents) => browserTools?.reattached(tabId, contents),
    closed: (tabId) => browserTools?.forgetTab(tabId),
    ended: (sessionId) => {
      browserTools?.forget(sessionId)
      browserTabsReporter.clear(sessionId)
    },
    agentTabClosed: (sessionId) => browserTools?.agentTabClosed(sessionId),
    panelClosed: (sessionId) => {
      browserTools?.releaseTakeover(sessionId)
    },
    failed: (sessionId, kind, message) => browserTools?.pageFailed(sessionId, kind, message),
    origins: browserOrigins,
    originAsked: (request) => {
      hostRef.current?.originAsked(request)
    },
    originAnswered: (request) => {
      hostRef.current?.originAnswered(request)
    },
    removed: (sessionId) => {
      browserTabsReporter.clear(sessionId)
    },
    siteOpened: (pageUrl, favicons) => {
      if (favicons) void siteIcons.favicons(pageUrl, favicons)
      else siteIcons.visited(pageUrl)
    },
    annotated: (event) => broadcast('browser:annotated', event),
    findResult: (result) => broadcast('browser:find-result', result),
    consoleErrors: (event) => broadcast('browser:console-errors', event),
    createDevToolsWindow: (title) => createDevToolsWindow(title),
  })
  browserViewsRef.current = browserViews
  const externalBrowser = new ExternalBrowserManager({
    env: {
      platform: process.platform,
      home: app.getPath('home'),
      localAppData: process.env.LOCALAPPDATA ?? null,
      configHome: process.env.XDG_CONFIG_HOME ?? null,
      programFiles: [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(
        (dir): dir is string => !!dir,
      ),
    },
    appVersion: app.getVersion(),
    helperBinaryPath: app.isPackaged
      ? join(process.resourcesPath, 'helpers', browserHostFile(process.platform))
      : join(app.getAppPath(), 'out', 'helpers', browserHostFile(process.platform)),
    settings: () => settings.get(),
    control: (sessionId) => browserTools?.control(sessionId) ?? IDLE_CONTROL,
    isInjecting: (tabId) => browserTools?.isInjecting(tabId) ?? false,
    gateControl: (sessionId) => browserTools?.gateControl(sessionId) ?? Promise.resolve(),
    checkOrigin: (sessionId, url) => browserViews.checkOrigin(sessionId, url),
    watchTarget: (tabId, target) => browserTools?.watch(tabId, target),
    reattachedTarget: (tabId, target) => browserTools?.reattached(tabId, target),
    forgetTarget: (tabId) => browserTools?.forgetTab(tabId),
    dialogOpened: (tabId, type, accepted) => browserTools?.dialogOpened(tabId, type, accepted),
    userTakeOver: (sessionId) => browserTools?.takeOver(sessionId),
    userHandBack: (sessionId) => browserTools?.handBack(sessionId),
    userAnswerAsk: (sessionId, outcome) => browserTools?.answerAsk(sessionId, outcome),
    agentTabClosed: (sessionId) => browserTools?.agentTabClosed(sessionId),
    focusKettu: () => {
      const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed())
      if (win) {
        if (win.isMinimized()) win.restore()
        win.show()
        win.focus()
      }
    },
    onSessionState: (state) => broadcast('browser:external-state', state),
    onExternalNotice: (notice) => broadcast('browser:external-notice', notice),
    log: (level, message) => log[level](`external-browser: ${message}`),
  })
  void externalBrowser.startExtensionHost()
  browserTools = new BrowserTools({
    views: browserViews,
    external: externalBrowser,
    controlChanged: (sessionId) => browserViews.controlChanged(sessionId),
    acted: (sessionId, at, click) => browserViews.acted(sessionId, at, click),
    handedBack: (sessionId, ms) => {
      hostRef.current?.browserHandedBack(sessionId, ms)
    },
    opened: (sessionId) => broadcast('browser:opened', { sessionId }),
    log: (level, message) => log[level](`browser: ${message}`),
    waiting: (callId, waiting) => hostRef.current?.browserWaiting(callId, waiting),
  })
  const idleSleepBlocker = new IdleSleepBlocker()
  const terminalHost = new TerminalHost({
    settings: () => terminalSettings(settings.get()),
    proxy: () => settings.get().proxy,
    onReady: () => broadcast('terminals:ready', null),
    onHandedBack: (sessionId, ms) => hostRef.current?.terminalHandedBack(sessionId, ms),
  })
  const pluginHost = new PluginHost({
    handPort: (port) => hostRef.current?.pluginPort(port) ?? false,
  })
  let renderArtifactFrame:
    | ((
        id: string,
        version: number,
        frame: string,
      ) => Promise<{ png: Buffer; width: number; height: number } | null>)
    | null = null
  const identityCipher: IdentityCipher = {
    available: () => safeStorage.isAsyncEncryptionAvailable(),
    encrypt: (text) => safeStorage.encryptStringAsync(text),
    decrypt: (encrypted) => safeStorage.decryptStringAsync(encrypted),
    plainText: () =>
      process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text',
  }
  const marketKeys = await MarketKeys.load({
    file: marketKeysFile(userDataPath),
    cipher: identityCipher,
    plainTextAllowed: false,
    servers: () => settings.get().marketplace.mcp,
    changed: (contents) => hostRef.current?.pushMarketKeys(contents),
    log: createLogger('market-keys'),
  })
  // Made with the updater, further down; the island reads it only once it runs.
  let updaterMade: Updater | null = null
  const islandLog = createLogger('island')
  const nativePluginsLog = createLogger('native-plugins')
  // 客户端原生插件（Tier 3）通用宿主：负责按 OS 过滤目录、受管目录装卸、验签与生命周期管理。
  const nativePlugins = new ClientNativePluginHost({
    baseDir: join(app.getPath('userData'), 'native-plugins'),
    appVersion: app.getVersion(),
    route: () => ({
      downloadSource: settings.get().updates.source,
      cloudEnabled: false,
    }),
    bundledSource: (id) => (id === DYNAMIC_ISLAND_PLUGIN_ID ? bundledIslandHelperFile() : null),
    legacyDynamicIslandEnabled: () => settings.get().notifications.island,
    log: nativePluginsLog,
    onChanged: (snapshot) => broadcast('native-plugins:changed', snapshot),
  })
  // 防止 nativePlugins 与 settings.notifications.island 双向同步时产生重入循环。
  let syncingIslandSetting = false
  // Every host signed in to an account says its plan limit notices; this computer says each once.
  const repeatedNotices = new RepeatedNotices()
  const colorMode = (): 'light' | 'dark' => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
  // The notch island: macOS only, managed as Tier 3 native plugin, started once the first window shows.
  const island = new IslandBridge({
    enabled: () =>
      process.platform === 'darwin' &&
      nativePlugins.isEnabled(DYNAMIC_ISLAND_PLUGIN_ID) &&
      settings.get().notifications.island,
    allowed: (kind) =>
      kind === 'update'
        ? settings.get().notifications.updates
        : settings.get().notifications[ATTENTION_SETTING[kind]],
    windowFocused: () => BrowserWindow.getFocusedWindow() !== null,
    colorMode,
    version: app.getVersion(),
    locale: () => currentLocale(),
    strings: () => islandHelperStrings(),
    spawn: () =>
      spawnIslandHelper({
        resolveBinary: () => nativePlugins.getInstalledBinaryPath(DYNAMIC_ISLAND_PLUGIN_ID),
      }),
    connectLocal: (onEvent, onClose) => {
      const port = agentHost.connectMain()
      if (!port) return null
      const client = new IslandHostPort(port, onEvent, onClose)
      return {
        request: (method, params) => client.request(method, params),
        close: () => client.close(),
      }
    },
    // Another host's session is read and answered through the relay the windows use.
    open: (target) => {
      if (target?.kind === 'task') {
        sendCommand({ kind: 'open-task', taskId: target.taskId })
        return
      }
      if (target?.kind === 'overview-request') {
        sendCommand({
          kind: 'open-overview-request',
          sessionId: target.sessionId,
          entryId: target.entryId,
        })
        return
      }
      openTrayTarget(
        target === null
          ? { kind: 'app' }
          : target.kind === 'new-session'
            ? { kind: 'new-session' }
            : {
                kind: 'session',
                sessionId: target.sessionId,
                ...(target.entryId !== undefined ? { entryId: target.entryId } : {}),
              },
      )
    },
    updateStatus: () => updaterMade?.getStatus() ?? null,
    noticeAction: (action) => {
      if (action !== 'restart') {
        sendCommand({ kind: action === 'usage' ? 'open-usage' : 'open-updates' })
        return
      }
      try {
        updaterMade?.restart()
      } catch (error) {
        islandLog.warn(`Could not restart to update: ${String(error)}`)
      }
    },
    status: (state) => {
      broadcast('island:changed', state)
      nativePlugins.notifyDriverStateChanged(DYNAMIC_ISLAND_PLUGIN_ID)
    },
    log: islandLog,
  })
  // 将 Dynamic Island 注册为 ClientNativePluginHost 的首个官方 Tier 3 试点驱动。
  nativePlugins.registerDriver({
    id: DYNAMIC_ISLAND_PLUGIN_ID,
    getRunState: () => island.state(),
    sync: ({ installed, enabled }) => {
      const active = installed && enabled
      if (settings.get().notifications.island !== active) {
        syncingIslandSetting = true
        try {
          settings.update({ notifications: { island: active } })
        } finally {
          syncingIslandSetting = false
        }
      }
      island.settingsChanged()
    },
    restart: async ({ installed, enabled }) => {
      if (!installed) return
      if (enabled && !settings.get().notifications.island) {
        syncingIslandSetting = true
        try {
          settings.update({ notifications: { island: true } })
        } finally {
          syncingIslandSetting = false
        }
      }
      if (island.state().state === 'failed') {
        island.retry()
        return
      }
      await island.stopAndWait()
      island.settingsChanged()
    },
    stop: async () => {
      await island.stopAndWait()
    },
  })
  const nativePluginsReady = nativePlugins.init().catch((error: unknown) => {
    nativePluginsLog.error('初始化客户端原生插件宿主失败', error)
  })
  nativeTheme.on('updated', () => island.appearanceChanged())
  nativeTheme.on('updated', () => agentHost.pushColorMode(colorMode()))
  app.on('will-quit', () => {
    island.quit()
    void nativePlugins.dispose()
  })
  const buildHostSettings = (file: SettingsFile = settings.get()) =>
    hostSettings(file, systemLocale)
  const agentHost = new AgentHost({
    settings: () => buildHostSettings(),
    // The menu bar panel's port takes only the events it draws, never sessions or requests.
    portEvents: (webContents) => (trayPanel?.owns(webContents) ? TRAY_HOST_EVENTS : undefined),
    colorMode,
    marketKeys: () => marketKeys.contentsForHost(),
    onBattery: () => (process.platform === 'win32' ? powerMonitor.isOnBatteryPower() : null),
    browserTabs: () => browserTabsReporter.takeLocalSnapshot(),
    onMarketOAuth: (serverId, state) => void marketKeys.setOAuth(serverId, state),
    openBrowser: (url) => shell.openExternal(url),
    installMcp: (entries) => installDiscoveredMcp(settings, marketKeys, entries, log),
    mcpBackupKey: () =>
      marketKeys.ensureBackupKey().then(
        () => null,
        (error: unknown) => (error as Error).message,
      ),
    pluginSecret: (pluginId, key, value) =>
      marketKeys.setPluginSecret(pluginId, key, value).then(
        () => null,
        (error: unknown) => (error as Error).message,
      ),
    botWebhookSecret: (entryId, value) =>
      marketKeys.setBotWebhookSecret(entryId, value).then(
        () => null,
        (error: unknown) => (error as Error).message,
      ),
    botChannelSecret: (connectionId, values) =>
      marketKeys.setBotChannelSecrets(connectionId, values).then(
        () => null,
        (error: unknown) => (error as Error).message,
      ),
    providerKey: (providerId, value) =>
      marketKeys.setProviderKey(providerId, value).then(
        () => null,
        (error: unknown) => (error as Error).message,
      ),
    onFirstStart: (harnesses) => settings.firstStart(harnesses),
    onPluginThemes: () =>
      void themes.refresh().catch((error: unknown) => {
        log.error('Could not read the themes plugins bring', error)
      }),
    onAttention: (message) => {
      // While the island runs, it shows what needs the user in place of a notification.
      if (!repeatedNotices.repeated(message)) {
        island.attention(message)
        if (island.shows(message)) {
          playAttentionSound(message, settings.get())
        } else {
          notifyAttention(message, settings.get(), (sessionId, requestId, optionId) => {
            agentHost.answerPermission(sessionId, requestId, optionId)
            return true
          })
        }
      }
    },
    onSound: (scenario) => playScenarioSound(scenario, settings.get()),
    onBadge: (count) => setBadgeCount(count),
    onBusy: (counts) => tray.setBusy(counts),
    onProjects: (paths) => terminalHost.setProjects(paths),
    onSessionsEnded: (sessionIds) => {
      browserViews.endSessions(sessionIds)
      terminalHost.endSessions(sessionIds)
    },
    onAuthCommands: (commands) => terminalHost.setAuthCommands(commands),
    onMediaGrant: (grant) => mediaGrants.add(grant),
    onMediaRevoke: (sessionId) => mediaGrants.revoke(sessionId),
    onRoutinesWorking: (working) => idleSleepBlocker.setRoutinesWorking(working),
    onBotWorkWorking: (working) => idleSleepBlocker.setBotWorkWorking(working),
    onReady: () => {
      island.localHostReady()
    },
    onDown: () => {
      island.localHostDown()
      browserTools?.endTurns(browserTools.controls.keys())
      terminalHost.turnEnded(null)
    },
    onTerminalTurnEnded: (sessionId) => terminalHost.turnEnded(sessionId),
    terminal: (call) => terminalHost.call(call),
    onBrowserTurnEnded: (sessionId) => {
      browserTools?.turnEnded(sessionId)
    },
    onBrowserAskAnswer: (sessionId, outcome) => {
      browserTools?.answerAsk(sessionId, outcome)
    },
    onServicePort: (port, externalPort) => {
      browserViews.setServicePort(port, externalPort)
    },
    onOriginDecided: (sessionId, requestId, decision) =>
      browserViews.answerOrigin(sessionId, requestId, decision),
    browser: (request) =>
      browserTools!.call(
        request.callId,
        request.sessionId,
        request.tool,
        request.args,
        request.projectPath,
        undefined,
        request.allowTab,
      ),
    settingsCall: (call) =>
      answerSettingsCall(call, {
        settings,
        desktop: true,
        facts: () => settingsFacts(),
        changed: (patch) => actionLog.info('settings.update', { patch, by: 'agent' }),
      }),
    resolveSystemProxy: async (url) => {
      await systemProxyReady
      return systemProxySession.resolveProxy(url)
    },
    renderDecisionPreview: async (target) => {
      if (target.kind === 'html') {
        return renderDecisionHtmlPng(target.html, target.width, target.height)
      }
      return renderArtifactFrame?.(target.artifactId, target.version, target.frame) ?? null
    },
    reopenForFileAccess: () => {
      if (!quit) throw new Error('Restart controller is not ready')
      return quit.restart(() => ({}), true)
    },
    pluginHost: (run) => pluginHost.setWanted(run),
  })
  hostRef.current = agentHost
  // What an agent's settings tools read beyond the file: counts, and the account as Settings shows
  // it. A secret goes only as whether it is set.
  const settingsFacts = (): SettingFacts => {
    const facts: SettingFacts = {}
    const shown = themes.state()
    const chosen = shown.installed.find((theme) => theme.id === shown.chosen)
    facts['appearance.theme'] = chosen?.theme.name ?? 'Kettu'
    const update = updater.getStatus()
    facts['about.update'] =
      update.state.kind === 'available' || update.state.kind === 'ready'
        ? `${update.current} → ${update.state.version}`
        : update.current
    facts['advanced.data-folder'] = app.getPath('userData')
    return facts
  }
  const artifacts = new Artifacts({
    content: (id, version) => agentHost.artifactContent(id, version),
    ready: () => Promise.resolve(),
    contentDir: join(userDataPath, 'artifacts', 'content'),
    thumbnailDir: join(userDataPath, 'artifacts', 'thumbnails'),
    importFile: (path, project) => agentHost.artifactImport(path, project),
    runtime: (id, message, answer) => agentHost.artifactRuntime(id, message, answer),
    viewersDir: join(__dirname, '../viewers'),
    shortcuts: () => settings.get().shortcuts.overrides,
    exportVersion: (id, version, format, sheet, results) =>
      agentHost.artifactExport(id, version, format, sheet, results),
  })
  await artifacts.install(session.defaultSession)
  renderArtifactFrame = (id, version, frame) => artifacts.renderFramePng(id, version, frame)
  const genUiFrames = new GenUiFrames()
  serveGenUiFrames(session.defaultSession, genUiFrames)
  // The window's page only: the menu bar panel's shows no media.
  serveMedia(session.defaultSession, mediaGrants, (url) => rendererPage(url) === 'index')
  let quit: QuitFlow | null = null
  const updater = new Updater({
    appState,
    settings: () => settings.get(),
    requestRestart: (confirmed, resumeAfterUpdate = true, options) =>
      quit?.request('update', confirmed, resumeAfterUpdate, options) ?? false,
    clearUpdateResume: () => clearUpdateResume(userDataPath),
    waitableSessions: async () => (await agentHost.busy(2000)).filter(restartWaitsFor).length,
    busyTerminals: async () => (await terminalHost.busy(2000)).length,
    requestMove: (options) => quit?.request('move', false, false, options),
    respondUpdateConfirmation: (requestId, action, by) =>
      quit?.respondUpdate(requestId, action, by) ?? false,
    cancelPendingUpdateConfirmation: (requestId, code) =>
      quit?.cancelPendingUpdate(requestId, code) ?? false,
    releaseNotesCachePath: join(userDataPath, RELEASE_NOTES_CACHE_FILE),
    fetchReleaseNotes: async (url, init) => {
      await releaseNotesProxy
      return releaseNotesSession.fetch(url, init) as unknown as Promise<Response>
    },
    changed: (status) => {
      island.updatesChanged()
      announceUpdate(status)
    },
  })
  updaterMade = updater
  /** Kettu's update is said once a version: on the island while it runs, else as a notification. */
  function announceUpdate(status: UpdateStatus): void {
    const update = appUpdate(status)
    if (!update || appState.get().notifiedUpdate === update.version) return
    appState.update({ notifiedUpdate: update.version })
    const { version, ready } = update
    const words = {
      title: islandT(ready ? 'pop.appReady' : 'pop.appAvailable', { version }),
      body: islandT(ready ? 'pop.appReadyBody' : 'pop.appAvailableBody'),
    }
    if (island.updatePopped(ready, words)) {
      if (settings.get().notifications.updates) playScenarioSound('turnEnded', settings.get())
      return
    }
    if (!settings.get().notifications.updates) return
    notifyNotice(`update:${version}`, words, settings.get(), () =>
      sendCommand({ kind: 'open-updates' }),
    )
  }
  let windowsSessionEnd: WindowsSessionEndWatcher | null = null
  let clockJump: ClockJumpWatcher | null = null
  quit = new QuitFlow({
    settings: () => settings.get(),
    busySessions: (timeoutMs) => agentHost.busy(timeoutMs),
    busyTerminals: (timeoutMs) => terminalHost.busy(timeoutMs),
    captureUpdateResume: async (timeoutMs) => {
      const sessions = await agentHost.updateResumeSessions(timeoutMs)
      await saveUpdateResume(userDataPath, {
        fromVersion: app.getVersion(),
        sessions,
      })
    },
    clearUpdateResume: () => clearUpdateResume(userDataPath),
    shutDown: async () => {
      notificationSoundPlayer.dispose()
      browserTabsReporter.dispose()
      clockJump?.stop()
      await Promise.all([agentHost.stop(), terminalHost.stop(), pluginHost.stop()])
      await Promise.all([
        settings.flush(),
        windowState.flush(),
        appState.flush(),
        updater.flush(),
        marketKeys.flush(),
        browserOrigins.flush(),
        signIns.store.flush(),
        siteIcons.flush(),
      ])
    },
    onExitCommitted: () => {
      markCleanExit()
    },
    onCleanExit: () => {
      windowsSessionEnd?.stop()
      markCleanExit()
    },
    installUpdate: () => updater.installNow(),
    moveApp: () => updater.moveNow(),
    restartWhenIdle: (initiator, requestId, busy) =>
      void updater.restartWhenIdle(initiator, requestId, busy).catch((error: unknown) => {
        log.warn(`Could not wait to restart to update: ${String(error)}`)
      }),
    updateVersion: () => updater.targetVersion(),
    onUpdateConfirmation: (confirmation) => updater.handleUpdateConfirmation(confirmation),
    onUpdateCancelled: (info) => updater.handleUpdateCancelled(info),
    onUpdateRestarting: (info) => updater.prepareRestartForInstall(info),
  })
  const quitFlow = quit
  isAppQuitting = () => quitFlow.quitting
  configurePageRecovery({
    restart: () => quitFlow.restart(() => prepareRelaunch(isDebugRun())),
    quit: () => app.quit(),
    quitting: () => quitFlow.quitting,
  })
  checkForUpdates = () => void updater.check()
  const agentFolders = new AgentFolders(
    settings,
    join(homedir(), KETTU_HOME_FOLDER, AGENTS_FOLDER),
    (folder) => shell.trashItem(folder),
    (message) => log.warn(message),
  )
  await agentFolders.moveCreatedAgents(join(userDataPath, 'agent-config'))
  const reportsFolder = join(userDataPath, 'reports')
  const reports = new Reports(
    {
      build: async (params) => {
        if (agentHost.state === 'ready') return agentHost.report(params)
        // The agent host is what the report is often about; main reads the logs itself then.
        return writeReport(
          {
            request: params.request,
            now: Date.now(),
            parent: params.parent,
            settings: params.settings,
            host: null,
            logDir: logsFolder(),
            crashDir: params.crashDir,
            screenshot: params.screenshot
              ? new Uint8Array(Buffer.from(params.screenshot, 'base64'))
              : null,
            redact: redactLogText,
          },
          reportsFolder,
        )
      },
      parent: () =>
        mainDiagnostics({ agentHost, terminalHost, launchToInteractiveMs: launchToInteractive() }),
      settings: () => settings.get(),
      setVerbose: (until) => void settings.update({ diagnostics: { verboseUntil: until } }),
      verboseUntil: () => settings.get().diagnostics.verboseUntil,
      onRecording: (recording) => {
        broadcast('report:recording-changed', recording)
      },
      onRecorded: (span) => sendCommand({ kind: 'report-problem', span }),
      about: async () => {
        const info = await appInfo()
        return { version: info.version, system: info.system }
      },
    },
    reportsFolder,
  )
  void reports.clearFolder()

  const menuDeps = {
    checkForUpdates: () => void updater.check(),
    browserFocused: () => {
      const focused = webContents.getFocusedWebContents()
      return !!focused && browserViews.owns(focused)
    },
    toggleBrowserDevTools: () =>
      browserViews.toggleFocusedDevTools(webContents.getFocusedWebContents()),
    zoom: (step: ZoomStep) => {
      settings.update({ appearance: { zoom: stepZoom(settings.get().appearance.zoom, step) } })
    },
    alwaysOnTop: () => settings.get().appearance.alwaysOnTop,
    toggleAlwaysOnTop: () => {
      settings.update({ appearance: { alwaysOnTop: !settings.get().appearance.alwaysOnTop } })
    },
    shortcuts: () => settings.get().shortcuts.overrides,
    reportProblem: () => sendCommand({ kind: 'report-problem' }),
  }
  const applyDiagnostics = (until: number | null): void =>
    applyVerbose(
      until,
      () => settings.update({ diagnostics: { verboseUntil: null } }),
      (level, verbose) => agentHost.setLogLevel(level, verbose),
    )
  applyDiagnostics(settings.get().diagnostics.verboseUntil)
  settings.onChange((next, changed) => {
    broadcast('settings:changed', next)
    if (changed.has('appearance') || changed.has('general')) browserViews.lookChanged()
    if (changed.has('browser')) externalBrowser.settingsChanged()
    if (changed.has('diagnostics')) applyDiagnostics(next.diagnostics.verboseUntil)
    const localeChanged = localeOf(next) !== currentLocale()
    if (localeChanged) {
      setLocale(localeOf(next))
      installMenu(menuDeps)
      tray.updateMenu()
      terminalHost.localeChanged()
    } else if (changed.has('shortcuts')) {
      // 快捷键覆写变更时立即重建 macOS 原生菜单以同步加速器展示。
      installMenu(menuDeps)
    }
    if (
      !syncingIslandSetting &&
      changed.has('notifications') &&
      nativePlugins.isInstalled(DYNAMIC_ISLAND_PLUGIN_ID) &&
      nativePlugins.isEnabled(DYNAMIC_ISLAND_PLUGIN_ID) !== next.notifications.island
    ) {
      void nativePlugins
        .setEnabled(DYNAMIC_ISLAND_PLUGIN_ID, next.notifications.island)
        .catch((error: unknown) => {
          nativePluginsLog.warn(`同步灵动岛启用状态失败: ${String(error)}`)
        })
    }
    island.settingsChanged()
    // The agent host reads `general.sessionTitles`, `general.lightModel`,
    // `general.localizeUpstreamTitles`, `general.sessionTitleConstraints`,
    // `general.thinkingTranslationModel` and `general.scratchRoot`, which `reachesHost` cannot single out.
    if (reachesHost(changed) || localeChanged || changed.has('general')) {
      agentHost.pushSettings(buildHostSettings(next))
    }
    if (changed.has('marketplace')) marketKeys.prune()
    if (changed.has('terminal')) {
      terminalHost.pushSettings(terminalSettings(next))
    }
    if (changed.has('appearance')) {
      applyAppIcon(next.appearance.appIcon)
      tray.setAppearance(next.appearance)
      applyTheme(next.appearance.theme)
      applyZoom(next.appearance.zoom)
      applyAlwaysOnTop(next.appearance.alwaysOnTop)
      syncAlwaysOnTopMenu(next.appearance.alwaysOnTop)
      themes.choose(next.appearance.colorTheme)
    }
    if (changed.has('notifications')) setBadgeEnabled(next.notifications.badge)
    if (changed.has('general')) {
      syncLoginItem(next.general.openAtLogin)
      tray.setVisible(next.general.trayIcon)
    }
    if (changed.has('proxy')) {
      terminalHost.pushProxy(next.proxy)
      proxyAuth.reset()
      warnIfUnsupportedSocksProxy(next.proxy)
      const nextProxy = sessionProxy(next.proxy)
      const applySessionProxy = (target: Electron.Session): Promise<void> =>
        target.setProxy(nextProxy).then(() => target.clearAuthCache().catch(() => {}))
      themesProxy = applySessionProxy(themesSession)
      avatarsProxy = applySessionProxy(avatarsSession)
      releaseNotesProxy = applySessionProxy(releaseNotesSession)
      // 代理切换后清空旧失败/miss 缓存并中止挂起请求，待新代理生效后立即重试账号头像、登录态刷新与中继凭证。
      avatars.resetRetryState()
      void browserProxy.sync(next.proxy, next.browser.proxy)
      const effectiveBrowser = resolveEffectiveBrowserProxy(next.proxy, next.browser.proxy)
      if (effectiveBrowser.kind === 'custom' && effectiveBrowser.source === 'global') {
        void browserSession.clearAuthCache().catch(() => {})
      }
    }
    if (changed.has('browser')) {
      proxyAuth.reset()
      warnIfUnsupportedSocksBrowserProxy(next.browser.proxy)
      void browserProxy.sync(next.proxy, next.browser.proxy)
      if (resolveEffectiveBrowserProxy(next.proxy, next.browser.proxy).kind === 'custom') {
        void browserSession.clearAuthCache().catch(() => {})
      }
    }
    updater.settingsChanged(next, changed)
  })

  registerIpcHandlers({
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
    quit: quitFlow,
    reports,
    island,
    nativePlugins,
    onPageVisibility: (windowId, hidden) => {
      pageHiddenByWindow.set(windowId, hidden)
      syncAllWindowPaces()
    },
  })
  if (trayPanel) registerTrayIpc(trayPanel)
  ipcReady = true
  installMenu(menuDeps)

  let systemShuttingDown = false
  const handleQuerySessionEnd = (reasons?: readonly string[]): void => {
    markPendingSessionEnd(reasons)
  }
  const handleSessionEndCancelled = (): void => {
    cancelPendingSessionEnd()
  }
  const handleSystemShutdown = (reasons?: readonly string[]): void => {
    if (systemShuttingDown) return
    systemShuttingDown = true
    // Remove the running marker first so even immediate OS termination leaves no stale marker.
    markCleanExit()
    windowsSessionEnd?.markStopped()
    quitFlow.systemShutdown()
    updater.systemShutdown()
    log.info(
      'System session ending',
      reasons && reasons.length > 0 ? { reasons: [...reasons] } : undefined,
    )
    flushLogSync()
  }
  windowsSessionEnd = new WindowsSessionEndWatcher({
    onQuerySessionEnd: handleQuerySessionEnd,
    onSessionEnd: handleSystemShutdown,
    onSessionEndCancelled: handleSessionEndCancelled,
  })
  // 延迟绑定退出清理，在应用退出前注销 macOS 应用级隐藏通知订阅。
  let stopWindowVisibilityWatch: (() => void) | null = null
  app.on('will-quit', () => {
    stopWindowVisibilityWatch?.()
    stopWindowVisibilityWatch = null
    idleSleepBlocker.dispose()
    windowsSessionEnd?.stop()
    void externalBrowser.shutdown()
    browserViews.closeAll()
  })

  // 记录渲染进程通过 document.hidden 上报的遮挡状态，按窗口独立控制本地推流节拍。
  const pageHiddenByWindow = new Map<number, boolean>()
  const isWindowVisible = (window: BrowserWindow, appHidden: boolean): boolean =>
    !appHidden &&
    !window.isDestroyed() &&
    !isHiddenOnClose(window) &&
    window.isVisible() &&
    !window.isMinimized() &&
    pageHiddenByWindow.get(window.id) !== true
  const syncWindowPace = (window: BrowserWindow, appHidden: boolean): void => {
    const visible = isWindowVisible(window, appHidden)
    const pace = visible ? 0 : HIDDEN_LOCAL_PACE_MS
    agentHost.setWindowPace(window.id, pace)
  }
  const syncAllWindowPaces = (): void => {
    const appHidden = isAppHidden()
    const windows = appWindows()
    for (const w of windows) {
      const visible = isWindowVisible(w, appHidden)
      const pace = visible ? 0 : HIDDEN_LOCAL_PACE_MS
      agentHost.setWindowPace(w.id, pace)
    }
  }
  setBeforeShowWindow((window) => {
    // 窗口即将显示前先抢跑恢复 0ms 节拍并冲刷积压补丁，避免首帧闪现旧画面。
    pageHiddenByWindow.set(window.id, false)
    agentHost.setWindowPace(window.id, 0)
  })
  // 统一挂载应用级隐藏/恢复监听，同时同步渲染进程 window-hidden/window-shown 与推流节拍。
  stopWindowVisibilityWatch = watchWindowVisibility({
    app,
    systemPreferences,
    onChange: syncAllWindowPaces,
  })

  app.on('browser-window-created', (_, window) => {
    // Skip thumbnail windows and the built-in browser's hidden host.
    if (
      window.webContents.isOffscreen() ||
      isHiddenBrowserHostWindow(window) ||
      isDevToolsWindow(window)
    ) {
      return
    }
    // 真实主窗口打开后，将后台隐藏宿主窗口中存活的内置浏览器视图平滑迁回可见窗口
    browserViews.attachWindow(window)
    // 主窗口进入/退出 HTML 全屏（如视频全屏）时暂隐并无损恢复内置浏览器视图，防止原生子视图压盖全屏内容。
    window.on('enter-html-full-screen', () => browserViews.setHtmlFullscreen(window, true))
    window.on('leave-html-full-screen', () => browserViews.setHtmlFullscreen(window, false))
    // A real app window receives Windows session-end directly, so the tray-only fallback is not needed.
    windowsSessionEnd?.dispose()
    // F12 toggles DevTools in development; reload shortcuts are disabled in production. Without
    // zoom: true it swallows Mod+- and Mod+Shift+=, which the menu and the renderer handle.
    optimizer.watchWindowShortcuts(window, { zoom: true })
    if (isDebugRun() && app.isPackaged) watchDevToolsKeys(window)
    watchConsole(window.webContents, 'renderer')
    quitFlow.watchWindow(window)
    // 在 quitFlow 之后监听 close：若最后一个主窗口真实关闭且应用留在后台，则先将活跃 Agent 浏览器迁入隐藏宿主
    window.on('close', (event) => {
      if (event.defaultPrevented) return
      const staysAlive =
        !quitFlow.quitting && (process.platform === 'darwin' || quitFlow.staysInBackground)
      if (staysAlive && appWindows().filter((w) => w !== window).length === 0) {
        browserViews.parkDrivingViews(window)
      }
    })
    watchSubframes(window.webContents, {
      isOpenedArtifact: (url) => artifacts.origins.isOpenedIn(window.webContents, url),
      isOpenedIsolatedFrame: (url) => genUiFrames.isOpenedIn(window.webContents, url),
      onRevoked: () => {
        agentHost.revoke(window.webContents)
        terminalHost.revoke(window.webContents)
      },
    })
    artifacts.watchWindow(window.webContents)
    genUiFrames.watch(window.webContents)
    guardGenUiFrames(window.webContents)
    window.once('show', () => applyBadgeTo(window))
    window.on('focus', () => cancelPendingSessionEnd())
    const wakeWindow = (): void => {
      pageHiddenByWindow.set(window.id, false)
      syncAllWindowPaces()
    }
    window.on('show', wakeWindow)
    window.on('hide', syncAllWindowPaces)
    window.on('minimize', syncAllWindowPaces)
    window.on('restore', wakeWindow)
    // 初始以隐藏或最小化方式启动时立即写入节拍，防止窗口首连期间全速推流。
    syncWindowPace(window, isAppHidden())
    window.on('closed', () => {
      browserViews.setHtmlFullscreen(window, false)
      pageHiddenByWindow.delete(window.id)
      agentHost.forgetWindowPace(window.id)
      if (appWindows().length === 0) {
        const shouldCloseAll =
          quitFlow.quitting || (process.platform !== 'darwin' && !quitFlow.staysInBackground)
        if (shouldCloseAll) {
          browserViews.closeAll()
        } else {
          browserViews.detachWindow(window)
        }
        browserTabsReporter.windowDetached()
        if (process.platform === 'win32' && quitFlow.staysInBackground && !quitFlow.quitting) {
          windowsSessionEnd?.ensureHiddenWatcher()
        }
      }
      syncAllWindowPaces()
    })
    attachWindowsSessionEndListeners(window, {
      onQuerySessionEnd: handleQuerySessionEnd,
      onSessionEnd: handleSystemShutdown,
      onSessionEndCancelled: handleSessionEndCancelled,
    })
  })
  powerMonitor.on('shutdown', () => handleSystemShutdown())
  powerMonitor.on('suspend', () => agentHost.power('suspend'))
  powerMonitor.on('on-battery', () => {
    // Elsewhere the host reads the battery itself.
    if (process.platform === 'win32') agentHost.battery(true)
  })
  powerMonitor.on('on-ac', () => {
    if (process.platform === 'win32') agentHost.battery(false)
  })
  const resumeConnections = (): void => {
    agentHost.power('resume')
    avatars.resetRetryState()
  }
  clockJump = watchClockJump((jumpMs) => {
    log.info(`Wall clock jumped forward by ${Math.round(jumpMs / 1000)}s; resuming connections`)
    resumeConnections()
  })
  powerMonitor.on('resume', () => {
    clockJump?.reset()
    resumeConnections()
  })

  agentHost.start()
  const window = createMainWindow(start)
  window.once('show', () => {
    updater.start()
    void nativePluginsReady.finally(() => island.firstWindowShown())
  })
  ready = true

  app.on('activate', () => {
    if (!quitFlow.quitting) showMainWindow()
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !quitFlow.staysInBackground) {
      app.quit()
      return
    }
    if (process.platform === 'win32' && quitFlow.staysInBackground && !quitFlow.quitting) {
      windowsSessionEnd?.ensureHiddenWatcher()
    }
  })
}

/**
 * A debug run's developer tools keys where there is no menu to carry them: F12 and Ctrl+Shift+I,
 * as in Chrome. macOS has the View menu's item.
 */
function watchDevToolsKeys(window: Electron.BrowserWindow): void {
  if (process.platform === 'darwin') return
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const inspect = input.control && input.shift && !input.alt && input.key.toLowerCase() === 'i'
    if (input.key !== 'F12' && !inspect) return
    event.preventDefault()
    window.webContents.toggleDevTools()
  })
}

if (!app.requestSingleInstanceLock(lockData())) {
  app.quit()
} else {
  // Open logs only after acquiring the single-instance lock so secondary launches do not write
  // misleading startup headers or race on log file rotation and pruning with the primary process.
  openAppLog(devUserData ?? (userDataSwitch.trim() ? app.getPath('userData') : null), isDebugRun())
  // Before the app is ready, and only once.
  protocol.registerSchemesAsPrivileged([artifactScheme, mediaScheme, genUiScheme])
  disableDnsPrefetching()
  startDebugMode(logsFolder())
  start().catch((error: unknown) => {
    log.error('Startup failed', error)
    app.exit(1)
  })
}
