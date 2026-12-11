import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MARKET_ICON_LIMITS } from '@shared/local-metadata'
import type { MarketServer, MarketSkill } from '@shared/marketplace'
import { PLUGIN_STATUS_CHARS, pluginItemId, pluginState } from '@shared/plugins'
import { applyListEdit } from '@shared/settings'
import { usableWorkflow } from '@shared/workflow'
import { MarketSkillsService, skillFolder, skillsCatalogFile } from '../marketplace/skills'
import { emptyWorkflowsFile, WorkflowLibrary } from '../workflow/library'
import { claudePluginFiles } from './claude-plugin-fixture'
import { convertFolder } from './convert'
import { addedAccess, pluginId, PluginsService, type PluginSettings } from './service'
import { emptyPluginsFile, parsePluginsFile, type PluginsFile } from './store'

const SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json'
const MCP_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json'
const WORKFLOW = `format: 1
name: Quick fix
steps:
  - id: fix
    name: Fix
    prompt: Fix it.
    outcomes:
      - name: Done
        end: done
`
const log = () => {}

type Files = Record<string, string>

function packageFiles(extra: Files = {}, entry: Record<string, unknown> = {}): Files {
  return {
    'plugin.json': JSON.stringify({
      $schema: SCHEMA,
      name: 'review-kit',
      version: '1.0.0',
      extensions: { 'sh.kettu': { format: 1, ...entry } },
    }),
    'skills/review/SKILL.md': '---\nname: review\ndescription: Reviews a change.\n---\nReview.\n',
    'skills/review/notes.md': 'Notes.',
    'mcp.json': JSON.stringify({
      $schema: MCP_SCHEMA,
      mcpServers: {
        tracker: { type: 'streamable-http', url: 'https://tracker.example.com/mcp' },
        local: { type: 'stdio', command: './bin/server', args: ['${PLUGIN_DATA}'] },
      },
    }),
    'bin/server': '#!/bin/sh\n',
    'sh.kettu/commands/ship.md': '---\ndescription: Ships it.\n---\nShip.',
    'sh.kettu/roles/reviewer.md': '---\ndescription: Reviews.\n---\nBe strict.',
    'sh.kettu/workflows/quick.yaml': WORKFLOW,
    'sh.kettu/themes/dusk.json': '{"name":"Dusk"}',
    'sh.kettu/templates/note.html': '<p></p>',
    ...extra,
  }
}

async function writeTree(dir: string, files: Files): Promise<void> {
  for (const [name, text] of Object.entries(files)) {
    const target = path.join(dir, ...name.split('/'))
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, text)
  }
}

let root: string

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'kettu-plugins-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** A host's libraries around the service: the settings' lists, the skills on disk, the workflows. */
async function host(data: PluginsFile = emptyPluginsFile()) {
  const settings = { skills: [] as MarketSkill[], servers: [] as MarketServer[] }
  let saved = structuredClone(data)
  // What the host is told of a plugin's settings and removal, and the secrets its store holds.
  const told = { removed: [] as string[], settings: [] as string[], secrets: [] as string[] }
  const skills = new MarketSkillsService({
    userDataPath: root,
    file: skillsCatalogFile(root, log),
    log,
    platform: process.platform === 'win32' ? 'win32' : 'darwin',
    home: root,
    settings: () => settings.skills,
    agents: () => [],
    configFolder: () => null,
    codexSkills: async () => null,
  })
  const workflowDir = path.join(root, 'workflows')
  let workflowsSaved = emptyWorkflowsFile()
  const library: WorkflowLibrary = new WorkflowLibrary({
    dir: workflowDir,
    file: {
      load: async () => structuredClone(workflowsSaved),
      save: (value) => {
        workflowsSaved = structuredClone(value)
      },
      flush: async () => {},
    },
    knownTools: () => ({ mcp: new Set(), skills: new Set() }),
    log,
    pluginOn: (id) => plugins.on(id),
  })
  await library.load()
  const plugins: PluginsService = new PluginsService({
    userDataPath: root,
    file: {
      load: async () => structuredClone(saved),
      save: (value) => {
        saved = structuredClone(value)
      },
      flush: async () => {},
    },
    log,
    appVersion: '0.3.0',
    settings: async () => ({ skills: [...settings.skills], servers: [...settings.servers] }),
    editSettings: async (edit) => {
      if (edit.skills) settings.skills = applyListEdit(settings.skills, edit.skills)
      if (edit.servers) settings.servers = applyListEdit(settings.servers, edit.servers)
    },
    keepSkill: (id, name, files) => skills.keepFiles(id, name, files),
    workflows: {
      install: (text, origin) => library.installPlugin(text, origin),
      remove: (id, keep) => library.removePlugin(id, keep),
      changed: () => library.pluginChanged(),
    },
    secretsSet: () => told.secrets,
    removed: (id) => told.removed.push(id),
    settingChanged: (id, key) => {
      told.settings.push(`${id}:${key}`)
    },
    changed: () => {},
  })
  await plugins.load()
  const skillFile = (id: string, name: string): string =>
    path.join(root, 'marketplace', 'skills', skillFolder(id), name, 'SKILL.md')
  return { plugins, settings, library, told, saved: () => saved, skillFile }
}

async function installFolder(h: Awaited<ReturnType<typeof host>>, files = packageFiles()) {
  const folder = path.join(root, 'source')
  await writeTree(folder, files)
  const plan = await h.plugins.inspect({ kind: 'local', path: folder })
  return { folder, plan, plugin: await h.plugins.install(plan.token) }
}

describe('inspecting a plugin', () => {
  it('says what the package holds and would run, and writes nothing', async () => {
    const h = await host()
    const folder = path.join(root, 'source')
    await writeTree(folder, packageFiles({ 'hooks.json': '{}' }, { permissions: ['tools'] }))
    const plan = await h.plugins.inspect({ kind: 'local', path: folder })
    expect(plan.blocked).toBeNull()
    expect(plan.replaces).toBeNull()
    expect(plan.contents).toMatchObject({
      name: 'review-kit',
      skills: [{ name: 'review' }],
      servers: [
        { name: 'local', runs: './bin/server ${PLUGIN_DATA}' },
        { name: 'tracker', runs: 'https://tracker.example.com/mcp' },
      ],
      commands: [{ name: 'ship' }],
      roles: [{ name: 'reviewer' }],
      workflows: [{ name: 'quick' }],
      themes: [{ name: 'dusk' }],
      templates: [{ name: 'note' }],
      permissions: ['tools'],
      hooks: true,
    })
    expect(h.settings).toEqual({ skills: [], servers: [] })
    expect(await h.library.list()).toEqual([])
    expect(await h.plugins.list()).toEqual([])
    expect(existsSync(h.plugins.root)).toBe(false)
    expect(existsSync(path.join(root, 'marketplace', 'skills'))).toBe(false)
  })

  it('installs only what an inspection showed, once', async () => {
    const h = await host()
    await expect(h.plugins.install('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({
      code: 'not_found',
    })
    const { plan } = await installFolder(h)
    await expect(h.plugins.install(plan.token)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('installs the rest of a package whose skill has the name of one Kettu keeps, and says so', async () => {
    const h = await host()
    const mine: MarketSkill = {
      id: 'local:11111111-1111-4111-8111-111111111111',
      name: 'review',
      description: 'Mine.',
      source: 'local',
      origin: '/skills/review',
      version: null,
      agents: 'all',
      on: true,
    }
    h.settings.skills.push(mine)
    const folder = path.join(root, 'source')
    await writeTree(folder, packageFiles())
    const plan = await h.plugins.inspect({ kind: 'local', path: folder })
    expect(plan.blocked).toBeNull()
    expect(plan.skipped).toEqual([{ name: 'review', from: '/skills/review' }])
    const plugin = await h.plugins.install(plan.token)
    expect(plugin.skipped).toEqual([{ name: 'review', from: '/skills/review' }])
    expect(plugin.kept.skills).toEqual([])
    expect(h.settings.skills).toEqual([mine])
    expect(existsSync(h.skillFile(pluginItemId(plugin.id, 'review'), 'review'))).toBe(false)
    expect(h.settings.servers.map((server) => server.name).sort()).toEqual(['local', 'tracker'])
    expect(await h.library.list()).toHaveLength(1)
    expect(h.saved().plugins[plugin.id]!.skipped).toEqual(plugin.skipped)
    await h.plugins.setEnabled(plugin.id, false)
    await h.plugins.setEnabled(plugin.id, true)
    expect(h.settings.skills).toEqual([mine])
    await h.plugins.uninstall(plugin.id)
    expect(h.settings.skills).toEqual([mine])
    expect(h.settings.servers).toEqual([])
  })

  it('normalizes local plugin ids by platform path rules', () => {
    const winA = pluginId({ kind: 'local', path: 'C:\\Dev\\MyPlugin' }, 'win32')
    const winB = pluginId({ kind: 'local', path: 'c:/dev/myplugin/' }, 'win32')
    const winC = pluginId({ kind: 'local', path: '\\\\?\\C:\\Dev\\MyPlugin\\' }, 'win32')
    expect(winA).toBe(winB)
    expect(winA).toBe(winC)

    const linuxA = pluginId({ kind: 'local', path: '/opt/plugins/demo' }, 'linux')
    const linuxB = pluginId({ kind: 'local', path: '/opt/plugins/demo/' }, 'linux')
    const linuxUpper = pluginId({ kind: 'local', path: '/opt/plugins/Demo' }, 'linux')
    expect(linuxA).toBe(linuxB)
    expect(linuxA).not.toBe(linuxUpper)
  })
})

describe('installing a plugin', () => {
  it('puts every kind of item in its library, marked with the plugin', async () => {
    const h = await host()
    const { plugin } = await installFolder(h)
    const { id } = plugin
    expect(plugin).toMatchObject({ development: true, enabled: true, revision: null })
    const skillId = pluginItemId(id, 'review')
    expect(h.settings.skills).toEqual([
      {
        id: skillId,
        name: 'review',
        description: 'Reviews a change.',
        source: 'plugin',
        origin: 'review-kit',
        version: '1.0.0',
        agents: 'all',
        on: true,
      },
    ])
    expect(await readFile(h.skillFile(skillId, 'review'), 'utf8')).toContain('name: review')
    const dir = path.join(h.plugins.root, id, h.saved().plugins[id]!.dir)
    const data = path.join(h.plugins.root, id, 'data')
    expect(h.settings.servers).toEqual([
      {
        id: pluginItemId(id, 'local'),
        name: 'local',
        title: 'local',
        source: 'plugin',
        version: '1.0.0',
        spec: {
          type: 'stdio',
          command: path.join(dir, 'bin', 'server'),
          args: [data],
          env: [
            { name: 'PLUGIN_ROOT', value: dir },
            { name: 'PLUGIN_DATA', value: data },
          ],
        },
        agents: 'all',
        on: true,
      },
      expect.objectContaining({
        id: pluginItemId(id, 'tracker'),
        name: 'tracker',
        spec: {
          type: 'http',
          transport: 'streamable-http',
          url: 'https://tracker.example.com/mcp',
          headers: [],
        },
      }),
    ])
    expect(existsSync(data)).toBe(true)
    const [workflow] = await h.library.list()
    expect(workflow).toMatchObject({
      source: 'plugin',
      approval: 'pending',
      origin: { kind: 'plugin', pluginId: id, name: 'quick' },
    })
    expect(usableWorkflow(workflow!)).toBe(false)
    expect(plugin.kept.workflows).toEqual([workflow!.id])
    for (const kind of ['commands', 'roles', 'themes', 'templates'] as const) {
      const [item] = await h.plugins.resources(kind)
      expect(item).toMatchObject({ pluginId: id, plugin: 'review-kit' })
      expect(item!.file.startsWith(dir + path.sep)).toBe(true)
      expect(existsSync(item!.file)).toBe(true)
    }
  })

  it('gives a server a name no other server Kettu keeps has', async () => {
    const h = await host()
    h.settings.servers.push({
      id: 'manual:11111111-1111-4111-8111-111111111111',
      name: 'tracker',
      title: 'Tracker',
      source: 'manual',
      version: null,
      spec: { type: 'http', transport: 'sse', url: 'https://a.example', headers: [] },
      agents: 'all',
      on: true,
    })
    const { plugin } = await installFolder(h)
    expect(h.settings.servers.map((server) => server.name)).toEqual([
      'tracker',
      'local',
      'tracker-2',
    ])
    await h.plugins.reload(plugin.id)
    expect(h.settings.servers.map((server) => server.name)).toEqual([
      'tracker',
      'local',
      'tracker-2',
    ])
  })

  it('keeps its copy until Reload, however the folder changes', async () => {
    const h = await host()
    const { folder, plugin } = await installFolder(h)
    const skillId = pluginItemId(plugin.id, 'review')
    h.settings.skills = h.settings.skills.map((skill) => ({ ...skill, agents: ['claude-code'] }))
    await writeTree(
      folder,
      packageFiles({
        'skills/review/SKILL.md': '---\nname: review\ndescription: Changed.\n---\n',
        'skills/tidy/SKILL.md': '---\nname: tidy\ndescription: Tidies.\n---\n',
      }),
    )
    await rm(path.join(folder, 'sh.kettu', 'commands'), { recursive: true })
    await rm(path.join(folder, 'mcp.json'))
    expect(await readFile(h.skillFile(skillId, 'review'), 'utf8')).toContain('Reviews a change.')
    expect(await h.plugins.resources('commands')).toHaveLength(1)
    const reloaded = await h.plugins.reload(plugin.id)
    expect(reloaded.id).toBe(plugin.id)
    expect(reloaded.previous).toBeNull()
    expect(h.settings.skills.map((skill) => [skill.name, skill.description, skill.agents])).toEqual(
      [
        ['review', 'Changed.', ['claude-code']],
        ['tidy', 'Tidies.', 'all'],
      ],
    )
    expect(h.settings.servers).toEqual([])
    expect(await h.plugins.resources('commands')).toEqual([])
    expect(await readdir(path.join(h.plugins.root, plugin.id))).toHaveLength(2)
  })

  it('turns its items off with the plugin, and on again those that were on', async () => {
    const h = await host()
    const { plugin } = await installFolder(h)
    const [workflow] = await h.library.list()
    await h.library.approve(workflow!.id, workflow!.hash)
    h.settings.servers = h.settings.servers.map((server) =>
      server.name === 'local' ? { ...server, on: false } : server,
    )
    expect((await h.plugins.setEnabled(plugin.id, false)).enabled).toBe(false)
    expect(h.settings.skills.every((skill) => !skill.on)).toBe(true)
    expect(h.settings.servers.every((server) => !server.on)).toBe(true)
    expect(await h.plugins.resources('roles')).toEqual([])
    expect(await h.library.list()).toEqual([])
    await expect(h.library.resolve(workflow!.id)).rejects.toThrowError('turned off')
    await h.plugins.setEnabled(plugin.id, true)
    expect(h.settings.skills.every((skill) => skill.on)).toBe(true)
    expect(h.settings.servers.map((server) => [server.name, server.on])).toEqual([
      ['local', false],
      ['tracker', true],
    ])
    expect(usableWorkflow((await h.library.list())[0]!)).toBe(true)
  })

  it('removes every item with the plugin, and no workflow of it alone', async () => {
    const h = await host()
    const other: MarketSkill = {
      id: 'local:11111111-1111-4111-8111-111111111111',
      name: 'mine',
      description: 'Mine.',
      source: 'local',
      origin: '/skills/mine',
      version: null,
      agents: 'all',
      on: true,
    }
    h.settings.skills.push(other)
    const { plugin } = await installFolder(h)
    const [workflow] = await h.library.list()
    await expect(h.library.remove(workflow!.id)).rejects.toMatchObject({ code: 'restricted' })
    await h.plugins.uninstall(plugin.id)
    expect(h.settings).toEqual({ skills: [other], servers: [] })
    expect(await h.library.list()).toEqual([])
    expect(await h.plugins.list()).toEqual([])
    expect(await h.plugins.resources('commands')).toEqual([])
    expect(existsSync(path.join(h.plugins.root, plugin.id))).toBe(false)
    await expect(h.plugins.uninstall(plugin.id)).rejects.toMatchObject({ code: 'not_found' })
  })

  it('leaves nothing of a first install that fails', async () => {
    const h = await host()
    const folder = path.join(root, 'source')
    await writeTree(folder, packageFiles())
    const plan = await h.plugins.inspect({ kind: 'local', path: folder })
    h.library.installPlugin = async () => {
      throw new Error('the disk is full')
    }
    await expect(h.plugins.install(plan.token)).rejects.toThrowError('the disk is full')
    expect(h.settings).toEqual({ skills: [], servers: [] })
    expect(await h.plugins.list()).toEqual([])
    expect(await readdir(h.plugins.root)).toEqual([])
  })
})

describe('what a newer version asks for', () => {
  it('is a script it did not have, and each permission it did not have', () => {
    const script = { entry: 'main.js', api: 1 }
    expect(addedAccess({ script: null, permissions: [] }, { script, permissions: [] })).toEqual({
      script: true,
      permissions: [],
    })
    expect(
      addedAccess(
        { script, permissions: ['tools', 'network:a.example.com'] },
        { script, permissions: ['network:b.example.com', 'tools', 'sessions.content'] },
      ),
    ).toEqual({ script: false, permissions: ['network:b.example.com', 'sessions.content'] })
    expect(
      addedAccess({ script, permissions: ['tools'] }, { script: null, permissions: [] }),
    ).toEqual({ script: false, permissions: [] })
  })
})

describe('the plugins file', () => {
  it('drops a record whose folder or item path could leave the plugin, alone', async () => {
    const h = await host()
    const { plugin } = await installFolder(h)
    const good = h.saved().plugins[plugin.id]!
    const other = 'p000000000000'
    const parsed = parsePluginsFile({
      plugins: {
        [plugin.id]: {
          ...good,
          contents: {
            ...good.contents,
            commands: [
              ...good.contents.commands,
              { name: 'leak', description: '', path: '../../../etc/passwd' },
            ],
          },
          kept: { ...good.kept, skills: [...good.kept.skills, 'kettu:abcdefghij'] },
        },
        [other]: { ...good, id: other, dir: '../..' },
        'not-an-id': good,
      },
    })
    expect(typeof parsed).toBe('object')
    const { plugins } = parsed as PluginsFile
    expect(Object.keys(plugins)).toEqual([plugin.id])
    expect(plugins[plugin.id]!.contents.commands.map((item) => item.name)).toEqual(['ship'])
    expect(plugins[plugin.id]!.kept.skills).toEqual(good.kept.skills)
    expect(plugins[plugin.id]).toEqual({ ...good })
  })
})

describe('a Claude Code plugin converted to a Kettu plugin', () => {
  it('installs the converted plugin from a local folder', async () => {
    const h = await host()
    const source = path.join(root, 'release-tools')
    await writeTree(source, claudePluginFiles())
    const converted = await convertFolder(source, '0.3.0')

    const plan = await h.plugins.inspect({ kind: 'local', path: converted.path })
    expect(plan.blocked).toBeNull()
    expect(plan.contents).toMatchObject({
      name: 'release-tools',
      skills: [{ name: 'changelog' }],
      servers: [{ name: 'local' }, { name: 'tracker' }],
      commands: [{ name: 'ship' }],
      roles: [{ name: 'reviewer' }],
      script: null,
    })
    const plugin = await h.plugins.install(plan.token)
    expect(h.settings.skills.map((skill) => skill.id)).toEqual([
      pluginItemId(plugin.id, 'changelog'),
    ])
    expect(h.settings.servers.map((server) => server.name).sort()).toEqual(['local', 'tracker'])
    expect(await h.plugins.resources('commands')).toEqual([
      expect.objectContaining({ name: 'ship', pluginName: 'release-tools' }),
    ])
    expect(await h.plugins.resources('roles')).toEqual([
      expect.objectContaining({ name: 'reviewer' }),
    ])
  })
})

describe("a plugin's tools, settings and storage", () => {
  const TOOL = {
    name: 'lookup',
    description: 'Looks a word up.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
  }
  const SETTINGS = [
    { key: 'verbose', type: 'boolean', title: 'Verbose', default: true },
    {
      key: 'mode',
      type: 'select',
      title: 'Mode',
      options: [
        { value: 'fast', title: 'Fast' },
        { value: 'deep', title: 'Deep' },
      ],
    },
    { key: 'name', type: 'string', title: 'Name' },
    { key: 'token', type: 'secret', title: 'Token' },
  ]
  const entry = {
    script: './sh.kettu/main.js',
    api: 1,
    permissions: ['tools'],
    tools: [TOOL],
    settings: SETTINGS,
  }
  const files = packageFiles({ 'sh.kettu/main.js': 'exports.lookup = () => 1' }, entry)

  it('lists the tools of a plugin that is on, has a script and holds the permission', async () => {
    const h = await host()
    expect(h.plugins.tools()).toEqual([])
    const { plugin } = await installFolder(h, files)
    expect(h.plugins.tools()).toMatchObject([
      { name: 'lookup', pluginId: plugin.id, pluginName: 'review-kit' },
    ])
    await h.plugins.setEnabled(plugin.id, false)
    expect(h.plugins.tools()).toEqual([])
    await h.plugins.setEnabled(plugin.id, true)
    expect(h.plugins.tools()).toHaveLength(1)
    await h.plugins.uninstall(plugin.id)
    expect(h.plugins.tools()).toEqual([])
    expect(h.told.removed).toEqual([plugin.id])
  })

  it('wakes the script for a call of one of its tools, which its manifest declares', async () => {
    const h = await host()
    const { plugin } = await installFolder(h, files)
    expect(h.plugins.scripts()[0]?.activation).toEqual(['tool:lookup'])
    // Without the permission the tool is not declared, so nothing is listed or woken for it.
    await h.plugins.uninstall(plugin.id)
    const bare = packageFiles(
      { 'sh.kettu/main.js': 'exports.lookup = () => 1' },
      { script: './sh.kettu/main.js', api: 1, tools: [TOOL] },
    )
    await installFolder(h, bare)
    expect(h.plugins.tools()).toEqual([])
    expect(h.plugins.scripts()[0]?.activation).toEqual([])
  })

  it('holds a setting at its default until one is set, then keeps what was set', async () => {
    const h = await host()
    const { plugin } = await installFolder(h, files)
    expect(plugin.values).toEqual({ verbose: true, mode: 'fast', name: '' })
    const next = await h.plugins.setSetting(plugin.id, 'mode', 'deep')
    await h.plugins.setSetting(plugin.id, 'verbose', false)
    expect(next.values?.mode).toBe('deep')
    expect(h.plugins.settingValue(plugin.id, 'mode')).toBe('deep')
    expect(h.plugins.settingValue(plugin.id, 'verbose')).toBe(false)
    expect(h.told.settings).toEqual([`${plugin.id}:mode`, `${plugin.id}:verbose`])
    // Set to what it holds already, nothing changes and nobody is told.
    await h.plugins.setSetting(plugin.id, 'mode', 'deep')
    expect(h.told.settings).toHaveLength(2)
    expect(h.saved().plugins[plugin.id]?.values).toEqual({ mode: 'deep', verbose: false })
  })

  it.each([
    ['a key it does not declare', 'nothing', 'x'],
    ['a text for a switch', 'verbose', 'yes'],
    ['a choice it does not offer', 'mode', 'slow'],
    ['a text past the cap', 'name', 'x'.repeat(2049)],
    ['a secret, which the key store keeps', 'token', 'hunter2'],
  ])('refuses %s', async (_, key, value) => {
    const h = await host()
    const { plugin } = await installFolder(h, files)
    await expect(h.plugins.setSetting(plugin.id, key, value)).rejects.toMatchObject({
      code: 'invalid_params',
    })
    expect(h.told.settings).toEqual([])
  })

  it('reads a setting at its default again when a reload no longer offers the value', async () => {
    const h = await host()
    const { plugin, folder } = await installFolder(h, files)
    await h.plugins.setSetting(plugin.id, 'mode', 'deep')
    const only = SETTINGS.map((item) =>
      item.key === 'mode' ? { ...item, options: [{ value: 'fast', title: 'Fast' }] } : item,
    )
    await writeTree(
      folder,
      packageFiles(
        { 'sh.kettu/main.js': 'exports.lookup = () => 1' },
        { ...entry, settings: only },
      ),
    )
    const reloaded = await h.plugins.reload(plugin.id)
    expect(reloaded.values?.mode).toBe('fast')
    expect(h.plugins.settingValue(plugin.id, 'mode')).toBe('fast')
  })

  it('keeps the one line its script sets, which never changes the state Kettu judges', async () => {
    const h = await host()
    const required = SETTINGS.map((item) =>
      item.key === 'name' ? { ...item, required: true } : item,
    )
    const { plugin } = await installFolder(
      h,
      packageFiles(
        { 'sh.kettu/main.js': 'exports.lookup = () => 1' },
        { ...entry, settings: required },
      ),
    )
    expect(pluginState(plugin)).toBe('needsSetup')
    h.plugins.setStatus(plugin.id, 'Sends to\n\t #release')
    const view = await h.plugins.view(plugin.id)
    expect(view.status).toBe('Sends to #release')
    expect(pluginState(view)).toBe('needsSetup')
    expect(h.saved().plugins[plugin.id]?.status).toBe('Sends to #release')
    // Counted in characters, so a line of 120 emoji is as long as one of 120 letters.
    h.plugins.setStatus(plugin.id, '\u{1F98A}'.repeat(PLUGIN_STATUS_CHARS))
    expect((await h.plugins.view(plugin.id)).status).toHaveLength(PLUGIN_STATUS_CHARS * 2)
    for (const bad of ['x'.repeat(PLUGIN_STATUS_CHARS + 1), 42, { text: 'ok' }]) {
      expect(() => h.plugins.setStatus(plugin.id, bad)).toThrow()
    }
    expect(() => h.plugins.setStatus('p000000000000', 'ok')).toThrow()
    for (const cleared of [null, '', '  \n ']) {
      h.plugins.setStatus(plugin.id, 'ok')
      h.plugins.setStatus(plugin.id, cleared)
      expect((await h.plugins.view(plugin.id)).status).toBeNull()
    }
  })

  it('says which secrets are set by key, for the ones declared only, never their values', async () => {
    const h = await host()
    const { plugin } = await installFolder(h, files)
    expect((await h.plugins.view(plugin.id)).secretsSet).toEqual([])
    h.told.secrets.push('token', 'gone')
    const view = await h.plugins.view(plugin.id)
    expect(view.secretsSet).toEqual(['token'])
    expect(JSON.stringify(view)).not.toContain('hunter2')
    expect(h.plugins.declaresSecret(plugin.id, 'token')).toBe(true)
    expect(h.plugins.declaresSecret(plugin.id, 'name')).toBe(false)
    expect(() => h.plugins.settingValue(plugin.id, 'token')).toThrow()
  })

  it('advances updatedAt and refSources revision on setting, secret, enable and reload changes without restarting scripts on setting edits', async () => {
    const fixedNow = 1_700_000_000_000
    const order: string[] = []
    const settings: PluginSettings = { skills: [], servers: [] }
    let saved = emptyPluginsFile()
    const plugins = new PluginsService({
      userDataPath: root,
      file: {
        load: async () => structuredClone(saved),
        save: (file) => (saved = structuredClone(file)),
        flush: async () => {},
      },
      log: () => {},
      appVersion: '0.1.36',
      settings: async () => settings,
      editSettings: async () => {},
      keepSkill: async () => {},
      workflows: {
        install: async () => 'w1',
        remove: async () => {},
        changed: () => {},
      },
      settingChanged: async (_id, key) => {
        await Promise.resolve()
        order.push(`setting:${key}`)
      },
      changed: () => {
        order.push('changed')
      },
      now: () => fixedNow,
    })
    await plugins.load()
    const folder = path.join(root, 'source-hot')
    await writeTree(folder, files)
    const plan = await plugins.inspect({ kind: 'local', path: folder })
    const installed = await plugins.install(plan.token)
    const scriptRev0 = plugins.scripts()[0]!.revision
    const refRev0 = plugins.refSources()[0]!.revision
    expect(refRev0).toContain(`:${installed.updatedAt}`)

    // Changing a setting awaits settingChanged before saving/broadcasting, bumps updatedAt and
    // refSources revision, and keeps the script package revision unchanged.
    order.length = 0
    const afterSetting = await plugins.setSetting(installed.id, 'mode', 'deep')
    expect(order).toEqual(['setting:mode', 'changed'])
    expect(afterSetting.updatedAt).toBeGreaterThan(installed.updatedAt)
    expect(plugins.refSources()[0]!.revision).not.toBe(refRev0)
    expect(plugins.scripts()[0]!.revision).toBe(scriptRev0)

    // Setting the same value again is a no-op.
    order.length = 0
    const sameSetting = await plugins.setSetting(installed.id, 'mode', 'deep')
    expect(order).toEqual([])
    expect(sameSetting.updatedAt).toBe(afterSetting.updatedAt)

    // Secret changes advance updatedAt and refSources revision without changing script revision.
    order.length = 0
    const refBeforeSecret = plugins.refSources()[0]!.revision
    const afterSecret = await plugins.secretChanged(installed.id)
    expect(order).toEqual(['changed'])
    expect(afterSecret!.updatedAt).toBeGreaterThan(afterSetting.updatedAt)
    expect(plugins.refSources()[0]!.revision).not.toBe(refBeforeSecret)
    expect(plugins.scripts()[0]!.revision).toBe(scriptRev0)
    expect(await plugins.secretChanged('p000000000000')).toBeNull()

    // Reloading in the same millisecond still advances updatedAt, refSources revision, and script revision.
    const reloaded = await plugins.reload(installed.id)
    expect(reloaded.updatedAt).toBeGreaterThan(afterSecret!.updatedAt)
    expect(plugins.scripts()[0]!.revision).not.toBe(scriptRev0)

    // Disabling and re-enabling advances updatedAt even at a frozen clock.
    const off = await plugins.setEnabled(installed.id, false)
    expect(off.updatedAt).toBeGreaterThan(reloaded.updatedAt)
    const on = await plugins.setEnabled(installed.id, true)
    expect(on.updatedAt).toBeGreaterThan(off.updatedAt)
  })

  it('keeps icons up to MARKET_ICON_LIMITS.bytes after base64 data URL expansion in plugins.json', () => {
    const maxDataUrl = `data:image/png;base64,${Buffer.alloc(MARKET_ICON_LIMITS.bytes, 1).toString('base64')}`
    const oversizedDataUrl = `data:image/png;base64,${Buffer.alloc(MARKET_ICON_LIMITS.bytes + 1024, 1).toString('base64')}`
    const baseRecord = {
      id: 'p123456789abc',
      source: { kind: 'local', path: '/plugins/demo' },
      development: false,
      enabled: true,
      installedAt: 1,
      updatedAt: 1,
      revision: '1.0.0',
      origin: '@kettu-labs/demo',
      dir: 'v-0123456789ab',
      contents: {
        name: 'demo',
        title: 'Demo',
        description: '',
        version: '1.0.0',
        author: null,
        homepage: null,
        repository: null,
        license: null,
        titles: {},
        descriptions: {},
        kettu: null,
        icon: maxDataUrl,
        skills: [],
        servers: [],
        commands: [],
        roles: [],
        workflows: [],
        themes: [],
        templates: [],
        script: null,
        permissions: [],
        events: [],
        settings: [],
        tools: [],
        views: [],
        actions: [],
        mentions: [],
        links: [],
        channels: [],
        botChannels: [],
        warnings: [],
      },
      kept: { skills: [], servers: [], workflows: [] },
      skipped: [],
      wasOn: [],
      previous: null,
      held: null,
      declined: null,
      updateError: null,
      values: {},
      channelKinds: {},
      status: null,
      toolAgents: 'all',
    }
    const parsedMax = parsePluginsFile({ version: 1, plugins: { p123456789abc: baseRecord } })
    expect(typeof parsedMax).not.toBe('string')
    if (typeof parsedMax === 'string') throw new Error(parsedMax)
    expect(parsedMax.plugins.p123456789abc?.contents.icon).toBe(maxDataUrl)

    const parsedOver = parsePluginsFile({
      version: 1,
      plugins: {
        p123456789abc: {
          ...baseRecord,
          contents: { ...baseRecord.contents, icon: oversizedDataUrl },
        },
      },
    })
    expect(typeof parsedOver).not.toBe('string')
    if (typeof parsedOver === 'string') throw new Error(parsedOver)
    expect(parsedOver.plugins.p123456789abc?.contents.icon).toBeNull()
  })
})
