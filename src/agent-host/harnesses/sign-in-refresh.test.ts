// 覆盖各 harness 在终端登录、浏览器/委托 OAuth 登录与外部登出后的回调与状态刷新链路。

import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ModelProvider } from '@shared/agent-host'
import { DEFAULT_SETTINGS, type HostSettings } from '@shared/settings'
import { AgentManager } from '../agents'
import { ANTIGRAVITY } from '../agents/antigravity'
import { GEMINI } from '../agents/gemini'
import { PI } from '../agents/pi'
import { PI_SIGN_IN_METHOD } from '../pi/connection'
import type { AgentDefinition, Detection } from '../catalog'
import { type AgentConnection, type AgentInit, type ConnectionHooks } from '../connection'
import { Diagnostics } from '../diagnostics'
import type { ProcessDriver } from '../driver'
import { parseRegistry } from '../registry'
import { EnvironmentService } from '../shell-env'
import { tempFolder } from '../testing/temp'

const BASE_CAPS: AgentInit['capabilities'] = {
  loadSession: true,
  listSessions: true,
  resumeSession: true,
  closeSession: true,
  deleteSession: false,
  forkSession: false,
  forkAtMessage: false,
  ownTitles: null,
  logout: false,
  steering: false,
  mcpHttp: true,
  mcpSse: false,
  mcpStdio: true,
  prompt: { image: true, audio: false, embeddedContext: true },
}

function makeSettings(
  agents: HostSettings['agents'],
  addedAgents: HostSettings['addedAgents'] = [],
): HostSettings {
  return {
    locale: 'en',
    initialSetupDone: true,
    agents,
    addedAgents,
    disabledAgents: [],
    proxy: DEFAULT_SETTINGS.proxy,
    mcp: DEFAULT_SETTINGS.mcp,
    marketplace: DEFAULT_SETTINGS.marketplace,
    startModes: DEFAULT_SETTINGS.startModes,
    idleSessions: DEFAULT_SETTINGS.idleSessions,
    workflow: DEFAULT_SETTINGS.workflow,
    startedSessions: DEFAULT_SETTINGS.startedSessions,
    usage: { fromComputer: false },
    sessionTitles: true,
    promptSuggestions: true,
    continueAfterLimit: true,
    agentPasswords: false,
    lightModel: { mode: 'small' },
    defaultAgent: null,
    downloadService: false,
  }
}

interface MockConnectionControl {
  connection: AgentConnection
  hooks: ConnectionHooks
  startIndex: number
}

async function createTestHarness(options: {
  def: AgentDefinition
  version: string
  addedAgents?: HostSettings['addedAgents']
  env?: Record<string, string>
  display?: { command: string; args: string[]; env: Record<string, string> }
  protocolKey?: 'acp' | 'acp-folders' | 'pi-rpc'
  createConnection: (hooks: ConnectionHooks, startIndex: number) => AgentConnection
}) {
  const root = await tempFolder(`kettu-signin-${options.def.id}-`)
  const platform = process.platform === 'win32' ? 'win32' : process.platform
  const nodeRuntime = { command: process.execPath, env: {} }
  const baseEnv: Record<string, string> = {
    PATH: '',
    HOME: root,
    ...(options.env ?? {}),
  }

  let launches = 0
  let stops = 0
  let authCommands: string[] = []
  const signedInEvents: string[] = []
  const accountChangedEvents: string[] = []
  const connections: MockConnectionControl[] = []

  const driver: ProcessDriver = {
    kind: 'process',
    connect: (_transport, context) => {
      const startIndex = connections.length
      const connection = options.createConnection(context.hooks, startIndex)
      connections.push({ connection, hooks: context.hooks, startIndex })
      return connection
    },
  }

  const protocolKey = options.protocolKey ?? 'acp'
  const settings = makeSettings({ [options.def.id]: { enabled: true } }, options.addedAgents ?? [])

  const detect = async (def: AgentDefinition): Promise<Detection> => ({
    state: 'available',
    spec: {
      command: `/usr/local/bin/${def.id}`,
      args: [],
      env: {},
      shell: false,
      display: options.display ?? { command: def.id, args: [], env: {} },
    },
    adapter: null,
    cli: {
      path: `/usr/local/bin/${def.id}`,
      version: options.version,
      variable: null,
      problem: null,
    },
  })

  const agents = new AgentManager({
    catalog: [options.def],
    platform,
    nodeRuntime,
    appVersion: '0.0.0-test',
    env: new EnvironmentService({
      platform,
      nodeRuntime,
      baseEnv,
      resolve: async ({ baseEnv: current }) => ({
        env: current,
        source: 'inherited',
        shell: null,
        durationMs: 0,
        warning: null,
      }),
      probe: async () => ({
        nodeVersion: '22.14.0',
        npmPath: '/usr/bin/npm',
        nodePath: process.execPath,
      }),
    }),
    diagnostics: new Diagnostics(),
    launcher: {
      launch: () => {
        launches++
        let exit!: () => void
        const exited = new Promise<{ code: number; signal: null }>((resolve) => {
          exit = () => resolve({ code: 0, signal: null })
        })
        return {
          pid: 9000 + launches,
          startedAt: Date.now(),
          exited,
          hasExited: false,
          stop: async () => {
            stops++
            exit()
            return { code: 0, signal: null }
          },
          kill: async () => exit(),
          transport: {} as never,
        }
      },
    },
    settings: () => settings,
    reportsDir: path.join(root, 'reports'),
    adaptersDir: path.join(root, 'adapters'),
    bundled: {
      registry: parseRegistry({ agents: [] })!,
      kettu: new Map(),
      manifest: null,
    },
    detect,
    drivers: {
      acp: driver,
      'acp-folders': driver,
      'pi-rpc': driver,
      [protocolKey]: driver,
    },
    status: () => {},
    processes: () => {},
    authCommands: (commands) => {
      authCommands = commands
    },
  })
  agents.hooks = {
    liveSessions: () => 0,
    agentExited: () => {},
    signedIn: (id) => signedInEvents.push(id),
    accountChanged: (id) => {
      accountChangedEvents.push(id)
    },
    optionsKnown: () => true,
    optionsSeen: () => {},
    configChanged: () => {},
  }

  await agents.list()
  return {
    root,
    agents,
    launches: () => launches,
    stops: () => stops,
    authCommands: () => authCommands,
    signedInEvents,
    accountChangedEvents,
    connections,
  }
}

describe('Cross-harness sign-in callback and refresh flows', () => {
  it('restarts idle process and clears unverifiable required state after terminal sign-in for plain ACP harnesses (Gemini)', async () => {
    const { agents, stops } = await createTestHarness({
      def: GEMINI,
      version: '0.25.0',
      protocolKey: 'acp-folders',
      createConnection: () =>
        ({
          closed: new Promise<void>(() => {}),
          isClosed: false,
          unpromptedSessions: false,
          initialize: async () => ({
            name: 'Gemini CLI',
            version: '0.25.0',
            capabilities: BASE_CAPS,
            authMethods: [],
            raw: {},
          }),
          authenticate: async () => {},
          logout: async () => {},
          close: () => {},
        }) as unknown as AgentConnection,
    })

    await agents.ensureReady('gemini')
    agents.authRequired('gemini')
    expect(agents.status('gemini').signIn).toBe('required')

    await agents.refreshAccount('gemini', { force: true, afterSignIn: true })

    expect(stops()).toBe(1)
    expect(agents.status('gemini').signIn).toBe('unknown')
  })

  it('keeps required state when restarted ACP adapter explicitly reports unauthenticated via auth/status', async () => {
    let statusCalls = 0
    const { agents, stops, launches } = await createTestHarness({
      def: GEMINI,
      version: '0.25.0',
      protocolKey: 'acp-folders',
      createConnection: (hooks) =>
        ({
          closed: new Promise<void>(() => {}),
          isClosed: false,
          unpromptedSessions: false,
          initialize: async () => ({
            name: 'Gemini CLI',
            version: '0.25.0',
            capabilities: { ...BASE_CAPS, authStatus: true },
            authMethods: [],
            raw: {},
          }),
          readAuthStatus: async () => {
            statusCalls++
            hooks.authState?.('unauthenticated')
          },
          authenticate: async () => {},
          logout: async () => {},
          close: () => {},
        }) as unknown as AgentConnection,
    })

    await agents.ensureReady('gemini')
    expect(agents.status('gemini').signIn).toBe('required')

    await agents.refreshAccount('gemini', { force: true, afterSignIn: true })

    expect(stops()).toBe(1)
    expect(launches()).toBe(2)
    expect(statusCalls).toBe(2)
    expect(agents.status('gemini').signIn).toBe('required')
  })

  it('re-reads Pi modelProviders on afterSignIn even when providers were already populated', async () => {
    let providerSets: ModelProvider[] = [{ id: 'anthropic', models: 2 }]
    const { agents, stops } = await createTestHarness({
      def: PI,
      version: '1.5.2',
      protocolKey: 'pi-rpc',
      createConnection: (hooks) =>
        ({
          closed: new Promise<void>(() => {}),
          isClosed: false,
          hiddenSessions: true,
          unpromptedSessions: true,
          initialize: async () => ({
            name: 'Pi',
            version: '1.5.2',
            capabilities: BASE_CAPS,
            authMethods: [],
            raw: {},
          }),
          newSession: async (_cwd: string, options?: { hidden?: string }) => {
            if (!options?.hidden || options.hidden === 'options') {
              hooks.modelProviders?.(providerSets)
            }
            return { sessionId: 'pi-hidden', config: [] }
          },
          removeHidden: async () => {},
          authenticate: async () => {},
          logout: async () => {},
          close: () => {},
        }) as unknown as AgentConnection,
    })

    await agents.refreshAccount('pi')
    expect(agents.status('pi').modelProviders).toEqual([{ id: 'anthropic', models: 2 }])

    // 用户在终端 `/login` 新增第二个模型供应商后退出终端，afterSignIn 应刷新出最新列表。
    providerSets = [
      { id: 'anthropic', models: 2 },
      { id: 'openai', models: 3 },
    ]
    await agents.refreshAccount('pi', { force: true, afterSignIn: true })
    expect(stops()).toBe(1)
    expect(agents.status('pi').modelProviders).toEqual([
      { id: 'anthropic', models: 2 },
      { id: 'openai', models: 3 },
    ])
  })

  it('exposes Pi terminal provider setup before startup without duplicating after initialize', async () => {
    const { agents, launches, authCommands } = await createTestHarness({
      def: PI,
      version: '1.8.0',
      protocolKey: 'pi-rpc',
      display: { command: '/usr/local/bin/pi', args: ['--mode', 'rpc'], env: {} },
      createConnection: (hooks) =>
        ({
          closed: new Promise<void>(() => {}),
          isClosed: false,
          hiddenSessions: true,
          unpromptedSessions: true,
          initialize: async () => ({
            name: 'Pi',
            version: '1.8.0',
            capabilities: BASE_CAPS,
            authMethods: [
              {
                id: PI_SIGN_IN_METHOD,
                name: 'Launch pi in the terminal',
                description:
                  'Start pi in a terminal and use /login to add an API key or sign in to a provider',
                type: 'terminal',
                command: '/usr/local/bin/pi',
                args: [],
                env: {},
              },
            ],
            raw: {},
          }),
          newSession: async () => {
            hooks.modelProviders?.([{ id: 'anthropic', models: 2 }])
            return { sessionId: 'pi-hidden', config: [] }
          },
          removeHidden: async () => {},
          authenticate: async () => {},
          logout: async () => {},
          close: () => {},
        }) as unknown as AgentConnection,
    })

    // 未启动进程（slot.init 为空）时，status 与 authCommands 仍应暴露不带 --mode rpc 的终端入口。
    expect(launches()).toBe(0)
    const beforeStart = agents.status('pi')
    expect(beforeStart.authMethods).toHaveLength(1)
    expect(beforeStart.authMethods[0]).toMatchObject({
      id: PI_SIGN_IN_METHOD,
      type: 'terminal',
      command: '/usr/local/bin/pi',
    })
    expect(authCommands()).toContain('/usr/local/bin/pi')

    // 进程启动并由 initialize() 返回同名终端方式后，不应重复追加第二条。
    await agents.ensureReady('pi')
    expect(launches()).toBe(1)
    const afterStart = agents.status('pi')
    expect(afterStart.authMethods).toHaveLength(1)
    expect(afterStart.authMethods[0]).toMatchObject({
      id: PI_SIGN_IN_METHOD,
      type: 'terminal',
      command: '/usr/local/bin/pi',
    })
  })

  it('includes Antigravity fallback loginCommands and isolated terminalCommand in authCommands', async () => {
    const workDir = path.join(await tempFolder('kettu-agy-authcmd-'), 'work')
    const { agents, authCommands } = await createTestHarness({
      def: ANTIGRAVITY,
      version: '1.5.23',
      addedAgents: [
        {
          id: 'antigravity~work',
          name: 'Work',
          configDir: workDir,
          created: true,
        },
      ],
      createConnection: () =>
        ({
          closed: new Promise<void>(() => {}),
          isClosed: false,
          initialize: async () => ({
            name: 'Antigravity',
            version: '1.5.23',
            capabilities: BASE_CAPS,
            authMethods: [],
            raw: {},
          }),
          authenticate: async () => {},
          logout: async () => {},
          close: () => {},
        }) as unknown as AgentConnection,
    })

    const defaultStatus = agents.status('antigravity')
    const workStatus = agents.status('antigravity~work')
    const emitted = authCommands()

    expect(workStatus.isolation?.terminalCommand).toBeTruthy()
    expect(emitted).toContain(workStatus.isolation!.terminalCommand!)
    for (const cmd of Object.values(defaultStatus.isolation!.loginCommands)) {
      expect(emitted).toContain(cmd)
    }
    for (const cmd of Object.values(workStatus.isolation!.loginCommands)) {
      expect(emitted).toContain(cmd)
    }
  })
})
