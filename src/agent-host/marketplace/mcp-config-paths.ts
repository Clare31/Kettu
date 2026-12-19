import path from 'node:path'
import type { AgentId, HarnessId } from '@shared/agents'
import type { Platform } from '@shared/platform'
import type { McpConfigFile } from './mcp-config'

interface AgentConfig {
  id: AgentId
  harness: HarnessId
  folder: string | null
}

export function mcpConfigPaths(
  platform: Platform,
  home: string,
  agents: readonly AgentConfig[],
  projects: readonly string[],
  getEnv: (key: string, agent?: AgentId) => string | undefined,
  agentOnly = false,
): McpConfigFile[] {
  const p = platform === 'win32' ? path.win32 : path.posix
  const files: McpConfigFile[] = []
  const userConfig = (key: string): string | undefined => {
    const value = getEnv(key)?.trim()
    return value ? p.resolve(home, value) : undefined
  }
  for (const { id: agentId, harness, folder } of agents) {
    const configured = (key: string): string | undefined => {
      const value = getEnv(key, agentId)?.trim()
      return value ? p.resolve(home, value) : undefined
    }
    const under = (fallback: string, variable?: string): string =>
      folder ?? (variable && configured(variable)) ?? p.join(home, fallback)
    const add = (file: string, layout: McpConfigFile['layout'] = 'standard', firstOf?: string) =>
      files.push({ path: file, agentId, layout, firstOf })
    switch (harness) {
      case 'claude-code':
        files.push({
          path: p.join(under('', 'CLAUDE_CONFIG_DIR'), '.claude.json'),
          agentId,
          layout: 'claude',
          projects,
        })
        break
      case 'codex':
        add(p.join(under('.codex', 'CODEX_HOME'), 'config.toml'), 'codex')
        break
      case 'gemini':
        add(p.join(under('.gemini', 'GEMINI_CLI_HOME'), 'settings.json'))
        break
      case 'antigravity':
        add(
          p.join(
            folder ? p.join(folder, '.gemini') : p.join(home, '.gemini'),
            'config',
            'mcp_config.json',
          ),
        )
        break
      case 'pi':
        add(p.join(under('.pi/agent', 'PI_CODING_AGENT_DIR'), 'mcp.json'))
        break
    }
  }

  if (agentOnly) return files

  const config = userConfig('XDG_CONFIG_HOME') ?? p.join(home, '.config')
  const appData =
    platform === 'darwin'
      ? p.join(home, 'Library', 'Application Support')
      : platform === 'win32'
        ? (userConfig('APPDATA') ?? p.join(home, 'AppData', 'Roaming'))
        : config
  const app = (name: string, file: string, layout: McpConfigFile['layout'] = 'standard') =>
    files.push({ app: name, path: file, layout })
  app('Claude Desktop', p.join(appData, 'Claude', 'claude_desktop_config.json'))
  app('Cursor', p.join(home, '.cursor', 'mcp.json'))
  app('VS Code', p.join(appData, 'Code', 'User', 'mcp.json'), 'vscode')
  app('VS Code Insiders', p.join(appData, 'Code - Insiders', 'User', 'mcp.json'), 'vscode')
  app(
    'GitHub Copilot',
    p.join(userConfig('COPILOT_HOME') ?? p.join(home, '.copilot'), 'mcp-config.json'),
  )
  app('Windsurf', p.join(home, '.codeium', 'windsurf', 'mcp_config.json'))
  app('Devin Desktop', p.join(platform === 'win32' ? appData : config, 'devin', 'mcp_config.json'))
  app('Zed', p.join(platform === 'win32' ? appData : config, 'zed', 'settings.json'), 'zed')

  for (const project of projects) files.push(...projectMcpConfigPaths(project, platform))
  return files
}

const PROJECT_FILES: [string, McpConfigFile['layout'], string?][] = [
  ['.mcp.json', 'standard'],
  ['.codex/config.toml', 'codex'],
  ['.grok/config.toml', 'codex'],
  ['opencode.json', 'opencode'],
  ['opencode.jsonc', 'opencode'],
  ['kilo.json', 'opencode'],
  ['kilo.jsonc', 'opencode'],
  ['.gemini/settings.json', 'standard'],
  ['.agents/mcp_config.json', 'standard'],
  ['.pi/mcp.json', 'standard'],
  ['.qwen/settings.json', 'standard'],
  ['.cursor/mcp.json', 'standard', 'Cursor'],
  ['.vscode/mcp.json', 'vscode', 'VS Code'],
  ['.factory/mcp.json', 'standard'],
  ['.qoder/settings.json', 'standard'],
  ['mcp.json', 'standard'],
  ['.zed/settings.json', 'zed', 'Zed'],
]

/** The MCP config files a project folder itself may hold, for each harness and app that reads one. */
export function projectMcpConfigPaths(project: string, platform: Platform): McpConfigFile[] {
  const p = platform === 'win32' ? path.win32 : path.posix
  return PROJECT_FILES.map(([file, layout, name]) => ({
    path: p.join(project, file),
    layout,
    project,
    ...(name ? { app: name } : {}),
  }))
}

/**
 * The `.mcp.json` files Claude Code loads for `cwd`, ordered from farthest ancestor to `cwd` so
 * nearer declarations win when read in sequence.
 */
export function claudeProjectMcpPaths(cwd: string, platform: Platform): McpConfigFile[] {
  const p = platform === 'win32' ? path.win32 : path.posix
  const files: McpConfigFile[] = []
  let dir = p.resolve(cwd)
  for (;;) {
    files.push({ path: p.join(dir, '.mcp.json'), layout: 'standard', project: dir })
    const parent = p.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return files.reverse()
}

/**
 * The `.codex/config.toml` files Codex loads for a trusted folder across `roots` (ordered from the
 * repository root down to `cwd`).
 */
export function codexProjectMcpPaths(
  roots: readonly string[],
  platform: Platform,
): McpConfigFile[] {
  const p = platform === 'win32' ? path.win32 : path.posix
  return roots.map((root) => ({
    path: p.join(root, '.codex', 'config.toml'),
    layout: 'codex',
    project: root,
  }))
}

/**
 * The project MCP files `harness` itself starts servers from for a session in `cwd`, which it must
 * not start once Kettu runs them; none for a harness Kettu does not hold them for this way.
 */
export function harnessProjectMcpPaths(
  harness: HarnessId,
  cwd: string,
  platform: Platform,
): McpConfigFile[] {
  const p = platform === 'win32' ? path.win32 : path.posix
  const own = (file: string, layout: McpConfigFile['layout']): McpConfigFile => ({
    path: p.join(cwd, file),
    layout,
    project: cwd,
  })
  switch (harness) {
    case 'claude-code':
      return claudeProjectMcpPaths(cwd, platform)
    case 'codex':
      return [own('.codex/config.toml', 'codex')]
    default:
      return []
  }
}
