export type ProjectMenuItem =
  | 'newSession'
  | 'edit'
  | 'pin'
  | 'sortBy'
  | 'importSessions'
  | 'showInFileManager'
  | 'showArchived'
  | 'archive'
  | 'remove'

export interface ProjectMenuContext {
  /** Whether the file manager on this computer can reveal the project folder (desktop + local). */
  revealable: boolean
  /** Whether the project's host supports pinning projects. */
  canPin: boolean
  /** Whether the project's host supports per-project session sorting. */
  canSort?: boolean
  /** Whether the project's host supports archiving projects. */
  canArchive: boolean
  /** Whether the project's folder is missing on disk. */
  gone: boolean
  /** Whether the project's remote host is offline / unreachable. */
  away: boolean
}

/**
 * The groups a project's menu shows, filtered by capabilities and permissions rather than host
 * locality, with no empty groups.
 */
export function projectMenuGroups(ctx: ProjectMenuContext): ProjectMenuItem[][] {
  const groups: ProjectMenuItem[][] = [
    ['newSession', 'edit', ...(ctx.canPin ? (['pin'] as const) : [])],
    ...(ctx.canSort ? [['sortBy' as const]] : []),
    ['importSessions', ...(ctx.revealable ? (['showInFileManager'] as const) : [])],
    ['showArchived'],
    [...(ctx.canArchive ? (['archive'] as const) : []), 'remove'],
  ]
  return groups.filter((group) => group.length > 0)
}

/**
 * Whether a project menu item is disabled. Actions that require the project folder on disk wait
 * while it is missing (`gone`) or its host is offline (`away`); host-level metadata and Settings
 * navigation only wait while the host is `away`.
 */
export function isProjectMenuItemDisabled(
  item: ProjectMenuItem,
  ctx: Pick<ProjectMenuContext, 'gone' | 'away'>,
): boolean {
  switch (item) {
    case 'newSession':
    case 'importSessions':
    case 'showInFileManager':
      return ctx.gone || ctx.away
    case 'edit':
    case 'pin':
    case 'sortBy':
    case 'showArchived':
    case 'archive':
    case 'remove':
      return ctx.away
  }
}

export type NoProjectMenuItem = 'newSession' | 'pin' | 'sortBy' | 'showArchived'

export interface NoProjectMenuContext {
  /** True when the No project group belongs to this computer. */
  local: boolean
  /** Whether the host supports pinning the No project group. */
  canPin: boolean
  /** Whether the host supports sorting sessions inside the No project group. */
  canSort?: boolean
  /** Whether the remote host is offline / unreachable. */
  away: boolean
}

/** The groups a No project row's menu shows, with no empty groups. */
export function noProjectMenuGroups(ctx: NoProjectMenuContext): NoProjectMenuItem[][] {
  const groups: NoProjectMenuItem[][] = [
    ['newSession', ...(ctx.canPin ? (['pin'] as const) : [])],
    ...(ctx.canSort ? [['sortBy' as const]] : []),
    ['showArchived'],
  ]
  return groups.filter((group) => group.length > 0)
}

/** Whether a No project menu item is disabled. */
export function isNoProjectMenuItemDisabled(
  item: NoProjectMenuItem,
  ctx: Pick<NoProjectMenuContext, 'away'>,
): boolean {
  switch (item) {
    case 'newSession':
    case 'pin':
    case 'sortBy':
    case 'showArchived':
      return ctx.away
  }
}
