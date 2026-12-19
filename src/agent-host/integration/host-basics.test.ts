// Consolidated host startup, driver selection, sign-in, model refresh, and device delivery integration tests.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { AgentStatus } from '@shared/agent-host'
import { startTestHost, type TestHost, TestPort } from '../testing/harness'
import { tempFolder } from '../testing/temp'
import type { ConfigOption, Patch, ThreadEntry, ToolEntry } from '@shared/thread'
import { buildCatalog, protocolOf } from '../catalog'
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
  it('registers the six production harnesses and adds the fake agent only in development', () => {
    const protocols = buildCatalog(null).map((definition) => [
      definition.id,
      protocolOf(definition),
    ])
    expect(protocols).toEqual([
      ['claude-code', 'claude-sdk'],
      ['codex', 'codex-app-server'],
      ['pi', 'pi-rpc'],
      ['antigravity', 'acp'],
      ['gemini', 'acp-folders'],
      ['omp', 'acp'],
    ])
    expect(buildCatalog('/fake-agent.ts').map((definition) => definition.id)).toEqual([
      ...protocols.map(([id]) => id),
      'fake-agent',
    ])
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
