import type { Project } from '@shared/agent-host'
import { basename, relativePath } from '@renderer/lib/format'
import { containsPath, hostPath, samePath } from '@renderer/lib/host-paths'
import { carryActiveNewSessionDraftToProject } from '@renderer/features/session/new-session/draft-transfer'
import { isFolderMissing, projectFolders } from '@renderer/stores/projects'
import { createTerminal } from '@renderer/stores/terminals'
import {
  chooseNewSessionProject,
  newSessionPanel,
  panelSession,
  toggleTerminal,
} from '@renderer/stores/view'

export interface TerminalFolderOption {
  /** Absolute (or host-qualified) path of the target folder. */
  path: string
  /** Display name (folder basename). */
  name: string
  /** Relative subpath inside the project or compact external path; empty for the root itself. */
  hint: string
  source: 'root' | 'added'
  /** True when this folder matches the current session's `cwd`. */
  isCurrent: boolean
  /** `projectPath` argument for `terminals.create`. */
  targetProjectPath: string
  /** Optional relative `folder` argument for `terminals.create` when inside `currentCwd`. */
  relativeFolder?: string
}

export function terminalFolderOptions(
  projectPath: string,
  projects: readonly Project[],
): TerminalFolderOption[] {
  const project = projects.find((item) =>
    projectFolders(item).some((root) => containsPath(root, projectPath)),
  )
  if (!project) return []

  const folders = projectFolders(project).filter((folder) => !isFolderMissing(project, folder))
  if (folders.length <= 1) return []

  return folders.map((folder) => {
    const isCurrent = samePath(folder, projectPath)
    const insideCurrent =
      !isCurrent && containsPath(projectPath, folder)
        ? relativePath(hostPath(folder), hostPath(projectPath))
        : null

    return {
      path: folder,
      name: basename(hostPath(folder)),
      hint: hostPath(folder),
      source: samePath(folder, project.path) ? 'root' : 'added',
      isCurrent,
      targetProjectPath: insideCurrent ? projectPath : folder,
      ...(insideCurrent ? { relativeFolder: insideCurrent } : {}),
    }
  })
}

export function groupTerminalFolders(options: readonly TerminalFolderOption[]): {
  inProject: TerminalFolderOption[]
  added: TerminalFolderOption[]
} {
  return {
    inProject: options.filter((option) => option.source !== 'added'),
    added: options.filter((option) => option.source === 'added'),
  }
}

/** Opens a new terminal in `option`'s directory, keeping it inside the current session's panel. */
export function openTerminalForFolder(
  option: TerminalFolderOption,
  projectPath: string,
  panel: string,
): Promise<unknown> {
  const sessionId = panelSession(panel)
  if (!sessionId && option.targetProjectPath !== projectPath) {
    // New session panels are keyed by the selected source folder; switch target when picking an external folder.
    carryActiveNewSessionDraftToProject(option.targetProjectPath)
    chooseNewSessionProject(option.targetProjectPath)
    const nextPanel = newSessionPanel(option.targetProjectPath)
    toggleTerminal(nextPanel, true)
    return createTerminal(option.targetProjectPath, nextPanel)
  }
  toggleTerminal(panel, true)
  return createTerminal(
    option.targetProjectPath,
    panel,
    undefined,
    option.relativeFolder ? { folder: option.relativeFolder } : undefined,
  )
}
