import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, dialog, type IpcMainEvent, type WebContents } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STOCK_PLAN_FILE } from '@shared/ashare-stocks'
import { updateStockRole } from './ashare-stocks'

// Each sender's window, a fresh one for any sender not listed.
const windows = vi.hoisted(() => new WeakMap<object, object>())
const ipcHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>())
const ipcListeners = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>())

vi.mock('electron', () => ({
  app: { getPath: vi.fn() },
  BrowserWindow: class {
    static fromWebContents(contents: object) {
      return windows.get(contents) ?? {}
    }
    static getAllWindows() {
      return []
    }
  },
  clipboard: {
    read: vi.fn(async () => []),
  },
  dialog: { showOpenDialog: vi.fn() },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, handler)
    },
    on: (channel: string, listener: (...args: unknown[]) => unknown) => {
      ipcListeners.set(channel, listener)
    },
  },
  Menu: {
    buildFromTemplate: vi.fn(() => ({ popup: vi.fn() })),
  },
  nativeTheme: {},
  Notification: class {},
  screen: {},
  shell: {},
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }))
vi.stubEnv('ELECTRON_RENDERER_URL', 'http://localhost:5173')

const {
  browserDevToolsMode,
  browserFindOptions,
  browserFindText,
  browserTabId,
  isTrusted,
  mayUse,
  notificationSoundPresetArg,
  registerAshareStocksIpc,
  registerTrayIpc,
  whenSettled,
} = await import('./ipc')
const { watchSubframes } = await import('./subframes')
const { createDevToolsWindow, markOverlay, markPanel } = await import('./window')

const ARTIFACT = 'kettu-artifact://0123456789abcdef0123456789/'
const GENUI = 'kettu-genui://0123456789abcdef0123456789abcdef/'

interface FakeFrame {
  parent: FakeFrame | null
  url: string
  origin?: string
  frames: FakeFrame[]
  framesInSubtree: FakeFrame[]
  frameTreeNodeId: number
  processId: number
  routingId: number
}

class FakeContents extends EventEmitter {
  id = 1
  mainFrame: FakeFrame = {
    parent: null,
    url: 'http://localhost:5173/',
    frames: [],
    framesInSubtree: [],
    frameTreeNodeId: 1,
    processId: 1,
    routingId: 1,
  }

  isDestroyed(): boolean {
    return false
  }

  addFrame(): FakeFrame {
    const frame = { ...this.mainFrame, parent: this.mainFrame, url: '', frames: [] }
    frame.frameTreeNodeId = frame.routingId = 2
    this.mainFrame.frames.push(frame)
    this.mainFrame.framesInSubtree = [this.mainFrame, frame]
    this.emit('frame-created', {}, { frame })
    return frame
  }

  commit(frame: FakeFrame, url: string): void {
    frame.url = url
    frame.origin = url.startsWith(ARTIFACT)
      ? ARTIFACT.slice(0, -1)
      : url.startsWith('kettu-genui://')
        ? 'null'
        : 'http://localhost:5173'
    this.emit('did-frame-navigate', {}, url, 200, 'OK', false, frame.processId, frame.routingId)
  }
}

function eventFrom(contents: FakeContents): IpcMainEvent {
  return { sender: contents, senderFrame: contents.mainFrame } as unknown as IpcMainEvent
}

function watch(contents: FakeContents): void {
  watchSubframes(contents as unknown as WebContents, {
    isOpenedArtifact: (origin) => origin === ARTIFACT.slice(0, -1),
    isOpenedIsolatedFrame: (url) => url === GENUI,
    onRevoked: () => {},
  })
}

describe('isTrusted', () => {
  it("refuses the app's own page once a frame of it was refused, until it loads again", () => {
    const contents = new FakeContents()
    watch(contents)
    expect(isTrusted(eventFrom(contents))).toBe(true)

    contents.commit(contents.addFrame(), 'about:srcdoc')
    expect(isTrusted(eventFrom(contents))).toBe(false)

    contents.mainFrame.frames = []
    contents.emit('did-navigate', {}, contents.mainFrame.url, -1, '')
    expect(isTrusted(eventFrom(contents))).toBe(true)
  })

  it('keeps trusting a window that frames a main-opened isolated GenUI URL, and revokes unknown ones', () => {
    const contents = new FakeContents()
    watch(contents)
    contents.commit(contents.addFrame(), GENUI)
    expect(isTrusted(eventFrom(contents))).toBe(true)

    contents.commit(contents.addFrame(), 'kettu-genui://ffffffffffffffffffffffffffffffff/')
    expect(isTrusted(eventFrom(contents))).toBe(false)
  })
})

describe('isTrusted for the page overlay', () => {
  it("refuses a page overlay's page, whatever URL it shows", () => {
    const contents = new FakeContents()
    watch(contents)
    contents.mainFrame.url = 'http://localhost:5173/overlay.html'
    expect(isTrusted(eventFrom(contents))).toBe(false)
    // history.pushState can give it the window page's URL; the contents still tells it apart.
    const moved = new FakeContents()
    watch(moved)
    markOverlay(moved as unknown as WebContents)
    expect(isTrusted(eventFrom(moved))).toBe(false)
  })
})

describe('mayUse', () => {
  it("takes every channel from the window's page and only its own from the panel's", () => {
    const contents = new FakeContents()
    expect(mayUse(eventFrom(contents), 'settings:update')).toBe(true)
    contents.mainFrame.url = 'http://localhost:5173/tray.html'
    for (const channel of [
      'settings:get',
      'island:status',
      'agent-host:connect',
      'agent-host:restart',
      'tray:open',
      'tray:switch',
      'tray:limits-due',
    ]) {
      expect(mayUse(eventFrom(contents), channel)).toBe(true)
    }
    for (const channel of [
      'settings:update',
      'shell:open-file',
      'host-sessions:connect',
      'hosts:status',
      'app:get-info',
      'remote:discovery-answer',
      'hosts:pair-discovered',
      'genui:open-frame',
      'genui:close-frame',
      'island:retry',
    ]) {
      expect(mayUse(eventFrom(contents), channel)).toBe(false)
    }
  })

  it("takes only the panel's channels from its window, whatever URL its page shows", () => {
    const contents = new FakeContents()
    const window = {}
    windows.set(contents, window)
    markPanel(window as never)
    // history.pushState can give the panel's page the window page's URL.
    expect(mayUse(eventFrom(contents), 'tray:resize')).toBe(true)
    expect(mayUse(eventFrom(contents), 'tray:limits-due')).toBe(true)
    expect(mayUse(eventFrom(contents), 'host-sessions:connect')).toBe(false)
    expect(mayUse(eventFrom(contents), 'hosts:status')).toBe(false)
    expect(mayUse(eventFrom(contents), 'settings:update')).toBe(false)
  })
})

describe('registerTrayIpc', () => {
  it("checks a switch's and the limit reads' arguments and takes them from the panel alone", async () => {
    const panelContents = new FakeContents()
    panelContents.mainFrame.url = 'http://localhost:5173/tray.html'
    const panelWindow = {}
    windows.set(panelContents, panelWindow)
    markPanel(panelWindow as never)
    const otherContents = new FakeContents()
    const panel = {
      owns: (sender: WebContents) => sender === (panelContents as unknown as WebContents),
      switchTile: vi.fn(),
      limitsDue: vi.fn((keys: string[]) => keys.slice(0, 1)),
    }
    registerTrayIpc(panel as never)
    const toggle = ipcHandlers.get('tray:switch')!
    const due = ipcHandlers.get('tray:limits-due')!

    await expect(toggle(eventFrom(panelContents), 'island', 'retry')).resolves.toBeUndefined()
    expect(panel.switchTile).toHaveBeenCalledWith('island', 'retry')
    await expect(toggle(eventFrom(panelContents), 'updates', 'on')).rejects.toThrow()
    await expect(toggle(eventFrom(panelContents), 'remote', 'toggle')).rejects.toThrow()
    await expect(toggle(eventFrom(otherContents), 'remote', 'on')).rejects.toThrow(/Rejected/)
    expect(panel.switchTile).toHaveBeenCalledTimes(1)

    await expect(due(eventFrom(panelContents), ['a', 'b', 'a'])).resolves.toEqual(['a'])
    expect(panel.limitsDue).toHaveBeenCalledWith(['a', 'b'])
    await expect(due(eventFrom(panelContents), 'a')).rejects.toThrow()
    await expect(due(eventFrom(panelContents), [1])).rejects.toThrow()
    await expect(due(eventFrom(otherContents), ['a'])).rejects.toThrow(/Rejected/)
    expect(panel.limitsDue).toHaveBeenCalledTimes(1)
  })
})

describe('whenSettled', () => {
  it('runs at once, with whether the sender is trusted, while no frame is pending', () => {
    const contents = new FakeContents()
    watch(contents)
    expect(whenSettled(eventFrom(contents), (trusted) => trusted)).toBe(true)
  })

  it("holds a call while a frame is pending and runs it once the frame is an artifact's", async () => {
    const contents = new FakeContents()
    watch(contents)
    const frame = contents.addFrame()
    let answer: boolean | null = null
    const call = whenSettled(eventFrom(contents), (trusted) => (answer = trusted))
    await Promise.resolve()
    expect(answer).toBeNull()
    contents.commit(frame, ARTIFACT)
    await call
    expect(answer).toBe(true)
  })

  it('refuses a held call once the frame turns out to be something else', async () => {
    const contents = new FakeContents()
    watch(contents)
    const frame = contents.addFrame()
    const call = whenSettled(eventFrom(contents), (trusted) => trusted)
    contents.commit(frame, 'http://localhost:5173/')
    expect(await call).toBe(false)
  })

  it('runs held calls and messages in the order they came', async () => {
    const contents = new FakeContents()
    watch(contents)
    const frame = contents.addFrame()
    const order: string[] = []
    const call = whenSettled(eventFrom(contents), async () => {
      order.push('call')
      await Promise.resolve()
      order.push('call answered')
    })
    void whenSettled(eventFrom(contents), () => order.push('message'))
    contents.commit(frame, ARTIFACT)
    await call
    expect(order).toEqual(['call', 'message', 'call answered'])
  })
})

describe('browserTabId', () => {
  it('takes the ids main names its tabs', () => {
    expect(browserTabId('t1')).toBe('t1')
    expect(browserTabId('t123456')).toBe('t123456')
  })

  it.each([undefined, null, 1, '', 't', 'x1', 't1 ', 't-1', '../t1', 't1\0', 't'.padEnd(20, '1')])(
    'refuses %j',
    (value) => {
      expect(() => browserTabId(value)).toThrow()
    },
  )
})

describe('browser find and DevTools IPC validation', () => {
  it('validates browserFindText length and rejects NUL bytes or non-strings', () => {
    expect(browserFindText('')).toBe('')
    expect(browserFindText('hello world')).toBe('hello world')
    expect(browserFindText('a'.repeat(1_000))).toHaveLength(1_000)

    for (const bad of [null, undefined, 42, {}, 'a'.repeat(1_001), 'bad\0query']) {
      expect(() => browserFindText(bad)).toThrow()
    }
  })

  it('validates browserFindOptions booleans and strips unknown keys', () => {
    expect(browserFindOptions(undefined)).toBeUndefined()
    expect(browserFindOptions({})).toEqual({})
    expect(
      browserFindOptions({ forward: false, findNext: true, matchCase: true, extra: 1 }),
    ).toEqual({
      forward: false,
      findNext: true,
      matchCase: true,
    })

    for (const bad of [
      null,
      [],
      'true',
      { forward: 'yes' },
      { findNext: 1 },
      { matchCase: null },
    ]) {
      expect(() => browserFindOptions(bad)).toThrow()
    }
  })

  it('validates browserDevToolsMode against the closed/docked/detached allowlist', () => {
    expect(browserDevToolsMode('closed')).toBe('closed')
    expect(browserDevToolsMode('docked')).toBe('docked')
    expect(browserDevToolsMode('detached')).toBe('detached')

    for (const bad of [undefined, null, '', 'bottom', 'undocked', 1]) {
      expect(() => browserDevToolsMode(bad)).toThrow()
    }
  })

  it('refuses IPC channels from popped-out DevTools windows', () => {
    const dtWindow = createDevToolsWindow('DevTools - Test')
    const contents = new FakeContents()
    windows.set(contents, dtWindow)
    expect(mayUse(eventFrom(contents), 'settings:get')).toBe(false)
    expect(mayUse(eventFrom(contents), 'browser:set-devtools')).toBe(false)
    expect(mayUse(eventFrom(contents), 'window:color-mode')).toBe(false)
    expect(mayUse(eventFrom(contents), 'app:quit-shortcut')).toBe(false)
  })

  it('window:color-mode 与 app:quit-shortcut 仅允许主窗口发送，拒绝托盘面板与覆盖层页面', () => {
    const mainContents = new FakeContents()
    expect(mayUse(eventFrom(mainContents), 'window:color-mode')).toBe(true)
    expect(mayUse(eventFrom(mainContents), 'app:quit-shortcut')).toBe(true)

    const panelContents = new FakeContents()
    const panelWindow = {}
    windows.set(panelContents, panelWindow)
    markPanel(panelWindow as unknown as Electron.BrowserWindow)
    expect(mayUse(eventFrom(panelContents), 'window:color-mode')).toBe(false)
    expect(mayUse(eventFrom(panelContents), 'app:quit-shortcut')).toBe(false)

    const overlayContents = new FakeContents()
    markOverlay(overlayContents as unknown as WebContents)
    expect(mayUse(eventFrom(overlayContents), 'window:color-mode')).toBe(false)
    expect(mayUse(eventFrom(overlayContents), 'app:quit-shortcut')).toBe(false)
  })
})

describe('notificationSoundPresetArg', () => {
  it('accepts built-in notification sound presets and rejects arbitrary values', () => {
    for (const preset of ['none', 'glass', 'pop', 'tink', 'chime', 'basso'] as const) {
      expect(notificationSoundPresetArg(preset)).toBe(preset)
    }
    for (const bad of [undefined, null, '', 'Glass', '../glass.wav', 'beep', 42, {}]) {
      expect(() => notificationSoundPresetArg(bad)).toThrow()
    }
  })
})

describe('ashare stock IPC', () => {
  let base: string
  const channels = [
    ['get-root', 0],
    ['get-pinned-sectors', 0],
    ['set-sector-pinned', 2],
    ['get-custom-sectors', 0],
    ['add-custom-sector', 1],
    ['remove-custom-sector', 1],
    ['undo-role', 1],
    ['choose-root', 0],
    ['scan-root', 0],
    ['ensure-market', 0],
    ['create', 1],
    ['delete', 1],
    ['read-meta-batch', 1],
    ['update-meta', 2],
    ['sync-chat', 1],
    ['read-plan-batch', 1],
    ['write-plan', 2],
    ['delete-plan', 1],
    ['lookup-code', 1],
  ] as const
  const input = {
    kind: 'stock',
    code: '600519',
    name: '贵州茅台',
    status: 'watching',
    createdDate: '2026-12-11',
  }
  const plan = {
    tradeDate: '2026-12-14',
    buyTrigger: '放量突破压力位',
    stopLossTrigger: '跌破支撑位',
  }

  function call(channel: string, ...args: unknown[]) {
    return ipcHandlers.get(`ashare-stocks:${channel}`)!(eventFrom(new FakeContents()), ...args)
  }

  beforeEach(async () => {
    base = await realpath(await mkdtemp(join(tmpdir(), 'kettu-stock-ipc-')))
    vi.mocked(app.getPath).mockImplementation((name) => join(base, name))
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({ canceled: true, filePaths: [] })
    registerAshareStocksIpc()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await rm(base, { recursive: true, force: true })
  })

  it.each(channels)(
    'registers %s with arity %i and rejects untrusted senders and panel pages',
    async (channel, arity) => {
      const name = `ashare-stocks:${channel}`
      const handler = ipcHandlers.get(name)!
      expect(handler).toBeTypeOf('function')
      await expect(
        handler(eventFrom(new FakeContents()), ...Array(arity + 1).fill(null)),
      ).rejects.toThrow(/takes/)
      const external = new FakeContents()
      external.mainFrame.url = 'https://example.com/'
      await expect(handler(eventFrom(external), ...Array(arity).fill(null))).rejects.toThrow(
        /Rejected/,
      )
      const panel = new FakeContents()
      panel.mainFrame.url = 'http://localhost:5173/tray.html'
      await expect(handler(eventFrom(panel), ...Array(arity).fill(null))).rejects.toThrow(
        /Rejected/,
      )
      const subframe = new FakeContents()
      await expect(
        handler({ sender: subframe, senderFrame: subframe.addFrame() }, ...Array(arity).fill(null)),
      ).rejects.toThrow(/Rejected/)
    },
  )

  it('rejects malformed roles through update-meta', async () => {
    const { path } = (await call('create', input)) as { path: string }
    for (const currentRole of [{}, { theme: '', role: '中军' }, { theme: '消费', role: '' }]) {
      await expect(call('update-meta', path, { currentRole })).rejects.toThrow()
    }
  })

  it('validates pin changes and accepts a role undo ID only once', async () => {
    expect(await call('get-pinned-sectors')).toEqual([])
    expect(await call('set-sector-pinned', ' 消费 ', true)).toEqual(['消费'])
    for (const sector of [null, [], '', '消费\n', '股'.repeat(41)]) {
      await expect(call('set-sector-pinned', sector, true)).rejects.toThrow()
    }
    await expect(call('set-sector-pinned', '消费', 'false')).rejects.toThrow()
    expect(await call('get-pinned-sectors')).toEqual(['消费'])
    expect(await call('set-sector-pinned', '消费', false)).toEqual([])
    for (const id of [null, [], 'bad-id', '../escape']) {
      await expect(call('undo-role', id)).rejects.toThrow(/Invalid/)
    }
    const { path, meta } = (await call('create', input)) as { path: string; meta: unknown }
    const { undoId } = await updateStockRole(path, { theme: '消费', role: '核心' }, 'stock')
    expect(await call('undo-role', undoId)).toEqual(meta)
    await expect(call('undo-role', undoId)).rejects.toThrow(/no longer/)
  })

  it('adds, reads, and removes custom sectors and rejects invalid arguments', async () => {
    expect(await call('get-custom-sectors')).toEqual([])
    expect(await call('add-custom-sector', ' 半导体 ')).toEqual(['半导体'])
    expect(await call('get-custom-sectors')).toEqual(['半导体'])
    for (const channel of ['add-custom-sector', 'remove-custom-sector']) {
      for (const bad of [undefined, null, [], 42, '', '消费\n', '股'.repeat(41)]) {
        await expect(call(channel, bad)).rejects.toThrow(/Invalid stock sector/)
      }
    }
    expect(await call('remove-custom-sector', ' 半导体 ')).toEqual([])
    expect(await call('get-custom-sectors')).toEqual([])
  })

  it('handles root selection, persistence, market creation, metadata, chat, and plan storage', async () => {
    expect(await call('get-root')).toEqual({
      rootPath: join(base, 'documents', 'KettuStocks'),
      isDefault: true,
    })
    expect(await call('choose-root')).toBeNull()
    const root = join(base, 'archive')
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({ canceled: false, filePaths: [root] })
    expect(await call('choose-root')).toEqual({ rootPath: root, discovered: [] })
    expect(await call('get-root')).toEqual({ rootPath: root, isDefault: false })
    const market = (await call('ensure-market')) as { path: string }
    const created = (await call('create', input)) as { path: string; meta: unknown }
    expect(((await call('scan-root')) as { path: string }[]).map(({ path }) => path)).toEqual([
      market.path,
      created.path,
    ])
    expect(await call('read-meta-batch', [created.path])).toEqual({ [created.path]: created.meta })
    expect(await call('update-meta', created.path, { status: 'holding' })).toMatchObject({
      status: 'holding',
    })
    const chat = (await call('sync-chat', {
      projectPath: created.path,
      sessionId: 'session-abcd1234',
      title: '盘前观察',
      tradeDate: '2026-12-11',
      phase: 'pre',
      turns: [{ role: 'user', markdown: '观察量价' }],
    })) as string
    expect(await readFile(chat, 'utf8')).toContain('观察量价')
    const written = await call('write-plan', created.path, plan)
    expect(written).toMatchObject({ ...plan, version: 1 })
    expect(await call('read-plan-batch', [created.path])).toEqual({ [created.path]: written })
    expect(await readFile(join(created.path, STOCK_PLAN_FILE), 'utf8')).toContain('2026-12-14')
    expect(await call('delete-plan', created.path)).toBeUndefined()
    expect(await call('read-plan-batch', [created.path])).toEqual({})
    expect(await readdir(join(created.path, 'plans'))).toEqual([])
    expect(await call('lookup-code', '60051')).toBeNull()
  })

  it('rejects malformed untrusted arguments before accessing disk or network', async () => {
    for (const bad of [
      undefined,
      null,
      [],
      {},
      { ...input, status: 'invalid' },
      { ...input, code: '600519.SZ' },
      { ...input, extra: true },
    ])
      await expect(call('create', bad)).rejects.toThrow()
    for (const channel of ['read-meta-batch', 'read-plan-batch']) {
      for (const paths of [null, 'path', [1], ['relative'], Array(501).fill('/tmp')])
        await expect(call(channel, paths)).rejects.toThrow()
    }
    await expect(call('update-meta', 'relative', {})).rejects.toThrow(/absolute/)
    for (const patch of [null, [], { code: '000001' }, { name: '\0' }, { status: 'invalid' }])
      await expect(call('update-meta', base, patch)).rejects.toThrow()
    await expect(
      call('sync-chat', {
        projectPath: base,
        sessionId: '../escape',
        title: '复盘',
        tradeDate: '2026-12-11',
        turns: [],
      }),
    ).rejects.toThrow(/session/)
    await expect(call('write-plan', 'relative', plan)).rejects.toThrow(/absolute/)
    await expect(call('write-plan', base, { ...plan, tradeDate: '2026-02-29' })).rejects.toThrow()
    await expect(call('write-plan', base, { ...plan, version: 1 })).rejects.toThrow(/Unexpected/)
    await expect(call('delete-plan', 'relative')).rejects.toThrow(/absolute/)
    await expect(call('delete', 'relative')).rejects.toThrow(/absolute/)
    await expect(call('delete', base)).rejects.toThrow(/directly inside/)
    const created = (await call('create', input)) as { path: string }
    const market = (await call('ensure-market')) as { path: string }
    await expect(call('delete', market.path)).rejects.toThrow(/Only stock archive/)
    await call('delete', created.path)
    expect(await call('scan-root')).toEqual([market])
    for (const code of [undefined, null, 600519, {}, 'a'.repeat(33), '600519\0'])
      await expect(call('lookup-code', code)).rejects.toThrow()
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({ canceled: false, filePaths: ['relative'] })
    await expect(call('choose-root')).rejects.toThrow(/absolute/)
  })

  it('decodes GBK lookup responses and uses the 2500 ms timeout without live network', async () => {
    const buffer = new Uint8Array([
      ...Buffer.from('v_sh600519="1~'),
      0xb9,
      0xf3,
      0xd6,
      0xdd,
      0xc3,
      0xa9,
      0xcc,
      0xa8,
      ...Buffer.from('~600519~";'),
    ])
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(buffer))
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    expect(await call('lookup-code', '600519')).toEqual({
      code: '600519',
      exchange: 'SH',
      symbol: '600519.SH',
      name: '贵州茅台',
    })
    expect(request).toHaveBeenCalledWith('https://qt.gtimg.cn/q=sh600519', {
      signal: expect.any(AbortSignal),
    })
    expect(timeout).toHaveBeenCalledWith(2_500)
    request.mockRejectedValue(new Error('offline'))
    expect(await call('lookup-code', '000001')).toBeNull()
    request.mockRejectedValue(new DOMException('timed out', 'TimeoutError'))
    expect(await call('lookup-code', '920002')).toBeNull()
    request.mockResolvedValue(new Response('', { status: 503 }))
    expect(await call('lookup-code', '600519')).toBeNull()
    request.mockResolvedValue(new Response('v_pv_none_match="1";'))
    expect(await call('lookup-code', '600519')).toBeNull()
    request.mockResolvedValue(new Response(''))
    expect(await call('lookup-code', '600519')).toBeNull()
    expect(request).toHaveBeenNthCalledWith(2, 'https://qt.gtimg.cn/q=sz000001', {
      signal: expect.any(AbortSignal),
    })
    expect(request).toHaveBeenNthCalledWith(3, 'https://qt.gtimg.cn/q=bj920002', {
      signal: expect.any(AbortSignal),
    })
  })
})
