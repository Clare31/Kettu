import { toast } from '@renderer/components/ui/toast'
import { errorMessage } from '@renderer/lib/host'
import { isWeb } from '@renderer/lib/platform'
import { isLocalProject as isLocalProjectFor } from './file-location'

export function isLocalProject(projectPath: string): boolean {
  return isLocalProjectFor(projectPath, isWeb)
}

export function openFileInDefaultApp(path: string): void {
  void window.kettu.shell
    .openFile(path)
    .catch((error: unknown) => toast(errorMessage(error), undefined, { tone: 'warning' }))
}

export function showFileInManager(path: string): void {
  void window.kettu.shell.showItem(path).catch((error: unknown) => toast(errorMessage(error)))
}
