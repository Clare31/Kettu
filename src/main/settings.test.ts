import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { HARNESS_IDS } from '@shared/thread'
import { SettingsStore } from './settings'
import { parseSettingsFile, validateSettingsPatch } from './settings-schema'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'kettu-settings-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const save = (value: unknown) => writeFile(join(dir, 'settings.json'), JSON.stringify(value))

describe('local settings persistence', () => {
  it('reads retired agent preferences without accepting them for new work', () => {
    const general = {
      defaultAgent: 'deepseek',
      lightModel: { mode: 'pinned', agentId: 'deepseek~old', model: 'model' },
    }
    const parsed = parseSettingsFile({ version: 1, general, agents: { cline: { hidden: true } } })
    expect(parsed.problems).toEqual([])
    expect(parsed.settings.general).toMatchObject(general)
    expect(parsed.settings.agents.cline?.hidden).toBe(true)
    for (const patch of [
      { agents: { cline: { enabled: true } } },
      { general: { defaultAgent: 'deepseek' } },
      { general: { lightModel: general.lightModel } },
      { general: { thinkingTranslationModel: general.lightModel } },
      { disabledAgents: ['opencode'] },
    ])
      expect(() => validateSettingsPatch(patch)).toThrow()
    expect(() => validateSettingsPatch({ general: { defaultAgent: 'pi' } })).not.toThrow()
  })

  it('preserves existing retired exclusions when changing active agents', () => {
    const exclusions = (ids: string[]) => ({ disabledAgents: ids, mcp: { kettu: { off: ids } } })
    const { settings } = parseSettingsFile({ version: 1, ...exclusions(['cline']) })
    const patch = exclusions(['cline', 'pi'])
    expect(validateSettingsPatch(patch, settings)).toEqual(patch)
    expect(() => validateSettingsPatch({ disabledAgents: ['opencode'] }, settings)).toThrow()
    expect(() =>
      validateSettingsPatch({ mcp: { kettu: { off: ['opencode'] } } }, settings),
    ).toThrow()
  })

  it('loads defaults on first start', async () => {
    const store = await SettingsStore.load(dir)
    expect(store.get().initialSetup).toEqual({ done: false })
    expect(store.get().general.language).toBe(DEFAULT_SETTINGS.general.language)
  })

  it.each([null, false, 'legacy', { enabled: true, relay: true, direct: { port: 'bad' } }])(
    'ignores removed remote settings %j without quarantining the file',
    async (remote) => {
      await save({
        version: 1,
        agentRegistrationVersion: 1,
        general: { language: 'zh-CN' },
        remote,
        relay: { url: 'https://old.example.com' },
        sshServers: [{ id: 'legacy' }],
        cloud: { enabled: true },
        sync: { enabled: true },
        account: { email: 'old@example.com' },
        devices: { enabled: true },
        sharing: { auto: true },
        remoteDirectVersion: 1,
      })
      const store = await SettingsStore.load(dir)
      expect(store.get().general.language).toBe('zh-CN')
      for (const key of [
        'remote',
        'relay',
        'sshServers',
        'cloud',
        'sync',
        'account',
        'devices',
        'sharing',
      ]) {
        expect(store.get()).not.toHaveProperty(key)
      }
      expect(await readdir(dir)).toEqual(['settings.json'])
      store.update({ appearance: { theme: 'dark' } })
      await store.flush()
      const saved = JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'))
      expect(saved.appearance.theme).toBe('dark')
      expect(saved).not.toHaveProperty('remote')
      expect((await SettingsStore.load(dir)).get().general.language).toBe('zh-CN')
    },
  )

  it('persists a valid local patch without dropping unrelated settings', async () => {
    const store = await SettingsStore.load(dir)
    store.update({ general: { language: 'zh-CN' }, appearance: { theme: 'dark' } })
    await store.flush()
    const reopened = await SettingsStore.load(dir)
    expect(reopened.get().general.language).toBe('zh-CN')
    expect(reopened.get().appearance.theme).toBe('dark')
    expect(reopened.get().marketplace).toEqual(store.get().marketplace)
    expect(reopened.get().browser).toEqual(store.get().browser)
  })

  it('rejects an invalid patch atomically', async () => {
    const store = await SettingsStore.load(dir)
    const before = store.get()
    expect(() => store.update({ general: { language: 123 } })).toThrow()
    expect(store.get()).toBe(before)
  })

  it('keeps settings from a newer version read-only', async () => {
    const raw = { version: 999, general: { language: 'en' }, future: { value: 'keep' } }
    await save(raw)
    const store = await SettingsStore.load(dir)
    store.update({ general: { language: 'zh-CN' } })
    await store.flush()
    expect(JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'))).toEqual(raw)
  })

  it('quarantines malformed JSON and recovers with defaults', async () => {
    await writeFile(join(dir, 'settings.json'), '{invalid')
    const store = await SettingsStore.load(dir)
    await store.flush()
    expect(store.get().version).toBe(1)
    expect((await readdir(dir)).some((name) => name !== 'settings.json')).toBe(true)
  })

  it('registers discovered local harnesses and preserves a disabled harness', async () => {
    await save({
      version: 1,
      agentRegistrationVersion: 1,
      initialSetup: { done: false },
      agents: { codex: { enabled: false } },
    })
    const store = await SettingsStore.load(dir)
    store.firstStart(['claude-code', 'codex', 'antigravity'])
    await store.flush()
    expect(store.get().agents['claude-code']?.enabled).toBe(true)
    expect(store.get().agents.antigravity?.enabled).toBe(true)
    expect(store.get().agents.codex?.enabled).toBe(false)
    expect(store.get().initialSetup.done).toBe(true)
    expect(HARNESS_IDS).toHaveLength(7)
  })

  it('keeps local MCP, browser, bot and workflow settings on reload', async () => {
    const source = structuredClone(DEFAULT_SETTINGS)
    source.agentRegistrationVersion = 1
    source.general.language = 'en'
    await save(source)
    const file = (await SettingsStore.load(dir)).get()
    for (const key of ['marketplace', 'mcp', 'browser', 'bots', 'workflow'] as const) {
      expect(file[key]).toEqual(source[key])
    }
  })

  it('ignores legacy terminal settings on reload', async () => {
    const legacy = { version: 1, terminal: { fontSize: 13 } }
    const parsed = parseSettingsFile(legacy)
    expect(parsed.problems).toEqual([])
    expect(parsed.readOnly).toBe(false)
    expect(parsed.settings).not.toHaveProperty('terminal')
    await save(legacy)
    expect((await SettingsStore.load(dir)).get()).not.toHaveProperty('terminal')
  })

  it('ignores legacy app update settings on reload', async () => {
    const legacy = { version: 1, updates: { automatic: true } }
    const parsed = parseSettingsFile(legacy)
    expect(parsed.problems).toEqual([])
    expect(parsed.readOnly).toBe(false)
    expect(parsed.settings).not.toHaveProperty('updates')
    await save(legacy)
    expect((await SettingsStore.load(dir)).get()).not.toHaveProperty('updates')
  })

  it('ignores unknown persisted keys while validating known settings', () => {
    const parsed = parseSettingsFile({
      version: 1,
      remote: { enabled: true },
      onboarding: { done: false, step: 'welcome' },
      shortcuts: { overrides: { toggleTerminal: 'Alt+T' } },
      appearance: {
        toolbarLeft: ['terminal', 'search'],
        toolbarRight: ['settings', 'terminal'],
        toolbarHidden: ['terminal', 'history'],
      },
      general: { language: 'en' },
    })
    expect(parsed.problems).toEqual([])
    expect(parsed.readOnly).toBe(false)
    expect(parsed.settings.general.language).toBe('en')
    expect(parsed.settings).not.toHaveProperty('remote')
    expect(parsed.settings).not.toHaveProperty('onboarding')
    expect(parsed.settings.shortcuts.overrides).not.toHaveProperty('toggleTerminal')
    const { toolbarLeft, toolbarRight, toolbarHidden } = parsed.settings.appearance
    expect(toolbarLeft).toEqual(['search'])
    expect(toolbarRight[0]).toBe('settings')
    expect(toolbarHidden).toContain('history')
    expect([...toolbarLeft, ...toolbarRight, ...toolbarHidden]).not.toContain('terminal')
    expect(() =>
      validateSettingsPatch({ appearance: { toolbarLeft, toolbarRight, toolbarHidden } }),
    ).not.toThrow()
    expect(() => validateSettingsPatch({ appearance: { theme: 'invalid' } })).toThrow()
  })
})

describe('notifications.islandStyle setting', () => {
  it('defaults to auto, validates auto/notch/pill, and persists across reloads', async () => {
    const store = await SettingsStore.load(dir)
    expect(store.get().notifications.islandStyle).toBe('auto')

    expect(validateSettingsPatch({ notifications: { islandStyle: 'pill' } })).toEqual({
      notifications: { islandStyle: 'pill' },
    })
    expect(validateSettingsPatch({ notifications: { islandStyle: 'notch' } })).toEqual({
      notifications: { islandStyle: 'notch' },
    })
    expect(() => validateSettingsPatch({ notifications: { islandStyle: 'circle' } })).toThrow()

    store.update({ notifications: { islandStyle: 'pill' } })
    await store.flush()
    expect(store.get().notifications.islandStyle).toBe('pill')
    expect((await SettingsStore.load(dir)).get().notifications.islandStyle).toBe('pill')
  })
})
