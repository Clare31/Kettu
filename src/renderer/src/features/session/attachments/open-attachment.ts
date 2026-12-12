import type { Attachment } from '@shared/thread'
import { fileUrlPath } from '@renderer/lib/format'
import { hostPlatform } from '@renderer/lib/platform'
import { isLocalProject, openFileInDefaultApp } from '@renderer/features/files/operations'

export async function openAttachmentPath(
  attachment: Pick<Attachment, 'type' | 'uri'>,
  projectPath: string | null,
): Promise<void> {
  if (projectPath && !isLocalProject(projectPath)) return
  const path = attachment.uri ? fileUrlPath(attachment.uri, hostPlatform()) : null
  if (!path) return
  if (attachment.type === 'folder') await window.kettu.shell.showItem(path)
  else openFileInDefaultApp(path)
}
