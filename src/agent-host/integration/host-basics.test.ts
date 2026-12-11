// Consolidated host startup, driver selection, sign-in, model refresh, and device delivery integration tests.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { AgentStatus } from '@shared/agent-host'
import { startTestHost, type TestHost, TestPort } from '../testing/harness'
import { tempFolder } from '../testing/temp'
import { CLINE } from '../agents/cline'
import { OPENCODE } from '../agents/opencode'
import type { AgentConnection } from '../connection'
import { driverOf, preferredProtocol, protocolFor } from '../drivers'
import type { HostedDriver } from '../driver'
import type { ConfigOption, Patch, ThreadEntry, ToolEntry } from '@shared/thread'
import { withFreshModels } from '../agent-options'
import { FakeAppServer, turn } from '../testing/fake-app-server'

vi.setConfig({ testTimeout: 60_000 })

describe('sign-in', () => {
  const hosts: TestHost[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) await host.stop()
  })

  function piStatus(window: TestPort): AgentStatus | undefined {
    return window.events.findLast(
      (event): event is Extract<typeof event, { type: 'agent.status' }> =>
        event.type === 'agent.status' && event.status.id === 'pi',
    )?.status
  }

  it('asks an agent that reports no account again when a read after its sign-in is forced', async () => {
    const marker = path.join(await tempFolder('kettu-sign-in-'), 'login')
    // Pi, which reports no account: signed out until its provider is set up outside Kettu.
    const host = await startTestHost({
      fakeThroughRouter: { agentIds: ['pi'] },
      agentEnv: { FAKE_AGENT_AUTH: 'required', FAKE_AGENT_LOGIN_MARKER: marker },
    })
    hosts.push(host)
    const window = host.connect()

    await window.request('agents.readFirstOptions', { agentId: 'pi' })
    await window.until(() => piStatus(window)?.signIn === 'required')

    // Set up in its terminal, which Kettu learns of only by asking the agent again.
    await writeFile(marker, '')
    await window.request('agents.refreshAccount', { agentId: 'pi', force: true })
    expect(piStatus(window)?.signIn).toBe('signed-in')
  })

  it('keeps an agent that reports no account signed out while it still is', async () => {
    const marker = path.join(await tempFolder('kettu-sign-in-'), 'login')
    const host = await startTestHost({
      fakeThroughRouter: { agentIds: ['pi'] },
      agentEnv: { FAKE_AGENT_AUTH: 'required', FAKE_AGENT_LOGIN_MARKER: marker },
    })
    hosts.push(host)
    const window = host.connect()

    await window.request('agents.readFirstOptions', { agentId: 'pi' })
    await window.until(() => piStatus(window)?.signIn === 'required')

    await window.request('agents.refreshAccount', { agentId: 'pi', force: true })
    expect(piStatus(window)?.signIn).toBe('required')
  })
})

describe('drivers', () => {
  describe('the preferred interface', () => {
    it('runs a version it was checked on, and the later ones of that major version', () => {
      expect(preferredProtocol(OPENCODE, '2.3.2', null, null)).toBe('opencode-server')
      expect(preferredProtocol(OPENCODE, '2.4.1', null, null)).toBe('opencode-server')
      expect(protocolFor(OPENCODE, {}, 'opencode-server')).toBe('opencode-server')
      expect(driverOf(OPENCODE, {}, 'opencode-server').kind).toBe('hosted')
    })

    it('gives way to the harness’s protocol for a version it was not checked on, or not read', () => {
      expect(preferredProtocol(OPENCODE, '2.0.32', null, null)).toBeNull()
      expect(preferredProtocol(OPENCODE, '3.0.0', null, null)).toBeNull()
      expect(preferredProtocol(OPENCODE, null, null, null)).toBeNull()
      expect(protocolFor(OPENCODE, {}, null)).toBe('acp')
      expect(driverOf(OPENCODE).kind).toBe('process')
    })

    it('gives way for a version the manifest holds back', () => {
      const rule = { kettu: '*', broken: [], sha256: {}, fallback: '>=2.3.2 <2.3.4' }
      expect(preferredProtocol(OPENCODE, '2.3.3', rule, null)).toBeNull()
      expect(preferredProtocol(OPENCODE, '2.3.4', rule, null)).toBe('opencode-server')
    })

    it('runs a version past its range that the manifest lets through, unless it also holds it back', () => {
      const rule = { kettu: '*', broken: [], sha256: {}, preferred: '3.0.0 || 3.0.1' }
      expect(preferredProtocol(OPENCODE, '3.0.1', rule, null)).toBe('opencode-server')
      expect(preferredProtocol(OPENCODE, '3.0.2', rule, null)).toBeNull()
      expect(preferredProtocol(OPENCODE, '3.0.1', { ...rule, fallback: '3.0.1' }, null)).toBeNull()
      expect(preferredProtocol(OPENCODE, '3.0.0', rule, '3.0.0')).toBeNull()
    })

    it('gives way for the version it failed to start on, until the program changes', () => {
      expect(preferredProtocol(OPENCODE, '2.3.2', null, '2.3.2')).toBeNull()
      expect(preferredProtocol(OPENCODE, '2.3.3', null, '2.3.2')).toBe('opencode-server')
    })

    it('is nothing for a harness with one interface', () => {
      expect(
        preferredProtocol({ ...OPENCODE, preferred: undefined }, '2.3.2', null, null),
      ).toBeNull()
    })
  })

  describe('a start over the preferred interface', () => {
    let host: TestHost | null = null

    afterEach(async () => {
      await host?.stop()
      host = null
    })

    it('goes by the version of Kettu’s own install for a harness it installs from npm', async () => {
      expect(preferredProtocol(CLINE, '3.0.74', null, null)).toBe('cline-sdk')
      expect(preferredProtocol(CLINE, '3.0.73', null, null)).toBeNull()
      expect(preferredProtocol(CLINE, '3.1.0', null, null)).toBe('cline-sdk')
      expect(preferredProtocol(CLINE, '4.0.0', null, null)).toBeNull()

      let tries = 0
      const failing: HostedDriver = {
        kind: 'hosted',
        connect: () => {
          tries++
          return {
            closed: new Promise<void>(() => {}),
            isClosed: false,
            close: () => {},
            initialize: () => Promise.reject(new Error('its SDK did not load')),
          } as unknown as AgentConnection
        },
      }
      host = await startTestHost({
        fakeAs: ['cline'],
        installedVersions: { cline: '3.0.74' },
        drivers: { 'cline-sdk': failing },
      })
      const window = host.connect()
      const { id } = await window.request('sessions.create', {
        agentId: 'cline',
        projectPath: host.project,
      })
      await window.open(id)
      await window.untilStatus(id, 'ready')
      // The launch named a version the SDK was checked on, so the start tried it first.
      expect(tries).toBe(1)
    })

    it('falls back to the harness’s protocol when it fails, and the session opens all the same', async () => {
      let tries = 0
      const failing: HostedDriver = {
        kind: 'hosted',
        connect: () => {
          tries++
          let closed = false
          return {
            closed: new Promise<void>(() => {}),
            get isClosed() {
              return closed
            },
            close: () => {
              closed = true
            },
            initialize: () => Promise.reject(new Error('its server did not start')),
          } as unknown as AgentConnection
        },
      }
      host = await startTestHost({
        fakeAs: ['opencode'],
        programVersions: { opencode: '2.3.2' },
        drivers: { 'opencode-server': failing },
      })
      const window = host.connect()
      const { id } = await window.request('sessions.create', {
        agentId: 'opencode',
        projectPath: host.project,
      })
      await window.open(id)
      await window.untilStatus(id, 'ready')
      expect(tries).toBe(1)

      // The fake agent answers over ACP, as the harness's own protocol.
      await window.request('sessions.prompt', {
        sessionId: id,
        content: [{ type: 'text', text: 'hello' }],
      })
      await window.until(() => window.entries(id).some((entry) => entry.kind === 'turn_end'))
      expect(window.entries(id).some((entry) => entry.kind === 'agent')).toBe(true)
    })
  })
})

describe('model-refresh', () => {
  const hosts: TestHost[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) await host.stop()
  })

  const models = (host: TestHost, list: string[]): Promise<void> =>
    writeFile(path.join(host.project, '.fake-agent.json'), JSON.stringify({ models: list }))

  const modelOption = (window: TestPort, id: string): ConfigOption | undefined =>
    window.thread(id).session.config.find((o) => o.category === 'model')

  const listed = (window: TestPort, id: string): string[] =>
    (modelOption(window, id)?.choices ?? []).map((c) => c.value)

  /** A session that holds its agent and has been sent a message, so it is saved. */
  async function session(window: TestPort, host: TestHost): Promise<string> {
    const { id } = await window.request('sessions.create', {
      agentId: 'fake-agent',
      projectPath: host.project,
    })
    await window.open(id)
    await window.untilStatus(id, 'ready')
    await window.request('sessions.prompt', {
      sessionId: id,
      content: [{ type: 'text', text: 'hi' }],
    })
    await window.until(() => window.entries(id).some((e) => e.kind === 'agent'))
    await window.untilStatus(id, 'ready')
    return id
  }

  it('lists the models the agent offers now in a session opened before they changed', async () => {
    const host = await startTestHost()
    hosts.push(host)
    const window = host.connect()
    await models(host, ['aurora', 'comet'])
    const old = await session(window, host)
    expect(listed(window, old)).toEqual(['swift', 'balanced', 'deep', 'aurora', 'comet'])

    await models(host, ['aurora', 'borealis'])
    const fresh = await session(window, host)
    expect(listed(window, fresh)).toContain('borealis')
    // The older session still has the list it started with, and refuses the new model.
    expect(listed(window, old)).not.toContain('borealis')
    await expect(
      window.request('sessions.setConfigOption', {
        sessionId: old,
        optionId: 'model',
        value: 'borealis',
      }),
    ).rejects.toThrow('not a choice')

    await window.request('sessions.refreshModels', { sessionId: old })
    await window.until(() => listed(window, old).includes('borealis'))
    expect(listed(window, old)).toEqual(['swift', 'balanced', 'deep', 'aurora', 'borealis'])
    expect(modelOption(window, old)?.value).toBe('balanced')

    // Its agent process listed the new model only after the session attached again.
    await window.request('sessions.setConfigOption', {
      sessionId: old,
      optionId: 'model',
      value: 'borealis',
    })
    await window.until(() => modelOption(window, old)?.value === 'borealis')
  })

  it("keeps the session's own model listed when the agent no longer offers it", async () => {
    const host = await startTestHost()
    hosts.push(host)
    const window = host.connect()
    await models(host, ['aurora', 'comet', 'dune'])
    const id = await session(window, host)
    await window.request('sessions.setConfigOption', {
      sessionId: id,
      optionId: 'model',
      value: 'comet',
    })
    await window.until(() => modelOption(window, id)?.value === 'comet')

    await models(host, ['aurora'])
    await window.request('sessions.refreshModels', { sessionId: id })
    await window.until(() => !listed(window, id).includes('dune'))
    expect(listed(window, id)).toEqual(['swift', 'balanced', 'deep', 'aurora', 'comet'])
    expect(modelOption(window, id)?.value).toBe('comet')
  })

  it('lists them in a session whose agent was let go, which then takes the new model', async () => {
    const host = await startTestHost()
    hosts.push(host)
    const window = host.connect()
    await models(host, ['aurora'])
    const id = await session(window, host)
    await window.request('sessions.close', { sessionId: id })
    await models(host, ['aurora', 'borealis'])
    await window.open(id)
    await window.untilStatus(id, 'closed')
    expect(listed(window, id)).not.toContain('borealis')

    await window.request('sessions.refreshModels', { sessionId: id })
    await window.until(() => listed(window, id).includes('borealis'))
    await window.request('sessions.setConfigOption', {
      sessionId: id,
      optionId: 'model',
      value: 'borealis',
    })
    await window.until(() => modelOption(window, id)?.value === 'borealis')
  })

  it('changes nothing for a list that did not change', () => {
    const option: ConfigOption = {
      id: 'model',
      name: 'Model',
      category: 'model',
      type: 'select',
      value: 'a',
      choices: [
        { value: 'a', name: 'A' },
        { value: 'b', name: 'B' },
      ],
    }
    expect(withFreshModels([option], [{ ...option, value: 'b' }])).toBeNull()
  })
})

describe('tool-output-append', () => {
  const hosts: TestHost[] = []

  afterEach(async () => {
    for (const host of hosts.splice(0)) await host.stop()
  })

  const PROMPT = 'run build'

  function receivedPatches(port: TestPort, sessionId: string): Patch[] {
    return port.events.flatMap((event) =>
      event.type === 'session.patches' && event.batch.sessionId === sessionId
        ? event.batch.patches
        : [],
    )
  }

  describe('local tool output streaming', () => {
    it('sends incremental output to all local windows with identical final state', async () => {
      const server = new FakeAppServer()
      const started: { threadId?: string; turnId?: string } = {}
      server.on('turn/start', (params, self) => {
        const turnId = self.nextTurnId()
        const input = params.input as { text?: string }[]
        if (input[0]?.text === PROMPT) Object.assign(started, { threadId: params.threadId, turnId })
        return { turn: turn(turnId) }
      })

      const host = await startTestHost({
        fakeAppServer: server,
        sessionTimings: { flushMs: 0 },
      })
      hosts.push(host)

      const window = host.connect()
      const modern = host.connect()
      const legacy = host.connect()

      const { id } = await window.request('sessions.create', {
        agentId: 'codex',
        projectPath: host.project,
      })
      await window.open(id)
      await modern.open(id)
      await legacy.open(id)
      await window.untilStatus(id, 'ready')

      void window.request('sessions.prompt', {
        sessionId: id,
        content: [{ type: 'text', text: PROMPT }],
      })
      await vi.waitFor(() => expect(started.turnId).toBeDefined())

      const item = {
        type: 'commandExecution',
        id: 'cmd1',
        command: 'make',
        cwd: host.project,
        status: 'inProgress',
        commandActions: [{ type: 'unknown', command: 'make' }],
        aggregatedOutput: null,
        exitCode: null,
      }
      server.notify('item/started', { ...started, item })
      await Promise.all([
        window.untilEntry(id, (e) => e.id === 't:cmd1'),
        modern.untilEntry(id, (e) => e.id === 't:cmd1'),
        legacy.untilEntry(id, (e) => e.id === 't:cmd1'),
      ])

      // 分两段推送流式命令输出，触发两批补丁下发
      server.notify('item/commandExecution/outputDelta', {
        ...started,
        itemId: 'cmd1',
        delta: 'line 1\n',
      })
      const hasLine1 = (e: ThreadEntry): boolean =>
        e.id === 't:cmd1' &&
        e.kind === 'tool' &&
        e.content[0]?.type === 'markdown' &&
        e.content[0].markdown.includes('line 1')
      await Promise.all([
        window.untilEntry(id, hasLine1),
        modern.untilEntry(id, hasLine1),
        legacy.untilEntry(id, hasLine1),
      ])

      server.notify('item/commandExecution/outputDelta', {
        ...started,
        itemId: 'cmd1',
        delta: 'line 2\n',
      })
      const hasLine2 = (e: ThreadEntry): boolean =>
        e.id === 't:cmd1' &&
        e.kind === 'tool' &&
        e.content[0]?.type === 'markdown' &&
        e.content[0].markdown.includes('line 2')
      await Promise.all([
        window.untilEntry(id, hasLine2),
        modern.untilEntry(id, hasLine2),
        legacy.untilEntry(id, hasLine2),
      ])

      // 桌面窗口与支持新能力的设备收到 entry.appendOutput 增量补丁
      expect(receivedPatches(window, id).filter((p) => p.op === 'entry.appendOutput')).toEqual([
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 1\n' },
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 2\n' },
      ])
      expect(receivedPatches(modern, id).filter((p) => p.op === 'entry.appendOutput')).toEqual([
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 1\n' },
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 2\n' },
      ])

      expect(receivedPatches(legacy, id).filter((p) => p.op === 'entry.appendOutput')).toEqual([
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 1\n' },
        { op: 'entry.appendOutput', id: 't:cmd1', text: 'line 2\n' },
      ])

      // 三端最终渲染的 markdown 完全一致
      const expectedMarkdown = '```\nline 1\nline 2\n```'
      for (const port of [window, modern, legacy]) {
        const tool = port.entries(id).find((e) => e.id === 't:cmd1') as ToolEntry | undefined
        expect(tool?.content[0]).toMatchObject({ type: 'markdown', markdown: expectedMarkdown })
      }

      server.notify('item/completed', {
        ...started,
        item: { ...item, status: 'completed', aggregatedOutput: 'line 1\nline 2\n', exitCode: 0 },
      })
      server.notify('turn/completed', { ...started, turn: turn(started.turnId!, 'completed') })
      await window.untilStatus(id, 'ready')
    })
  })
})
