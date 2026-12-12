import { parseFileRef } from '@renderer/features/files/file-refs'
import { hostFilePath } from '@renderer/features/files/file-location'
import { isLocalProject } from '@renderer/features/files/operations'
import { isWeb } from '@renderer/lib/platform'

export function showFileAction(path: string, projectPath: string | null, url: string) {
  if (isWeb || (projectPath !== null && !isLocalProject(projectPath))) return null
  const ref = projectPath ? parseFileRef(path, projectPath) : null
  return {
    defaultApp: true,
    show: (): Promise<void> =>
      ref && projectPath
        ? window.kettu.shell.openFile(hostFilePath(projectPath, ref.path))
        : window.kettu.media.openExternal(url),
  }
}

export function revealFileAction(_path: string, projectPath: string | null, url: string) {
  if (isWeb || (projectPath !== null && !isLocalProject(projectPath))) return null
  return { defaultApp: false, show: (): Promise<void> => window.kettu.media.reveal(url) }
}

export function insideProject(path: string, projectPath: string | null): boolean {
  return projectPath !== null && !/^~[\\/]/.test(path) && parseFileRef(path, projectPath) !== null
}
