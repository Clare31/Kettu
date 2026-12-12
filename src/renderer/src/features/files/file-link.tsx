import { useMemo, useRef, useState } from 'react'
import { FolderOpenIcon, Link01Icon, LinkSquare02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@renderer/components/ui/context-menu'
import { toast } from '@renderer/components/ui/toast'
import { useNoHover } from '@renderer/hooks/use-no-hover'
import { errorMessage } from '@renderer/lib/host'
import { fileManagerName } from '@renderer/lib/platform'
import { isDetectedDirectory, type FilePreviewSource } from './file-hover-cache'
import {
  formatFileTarget,
  formatLineRange,
  normalizeLineRange,
  shouldReadAsText,
} from './file-hover-model'
import { FileHoverPreview } from './file-hover-preview'
import { hostFilePath } from './file-location'
import { FileTypeIcon } from './file-type-icon'
import type { AgentFileRef, FileRef } from './file-refs'
import { isLocalProject, openFileInDefaultApp, showFileInManager } from './operations'
import { nameOf } from './paths'

function FileChip({
  file,
  hostFile,
  source,
}: {
  file: FileRef & { projectPath: string }
  hostFile: string
  source: FilePreviewSource
}) {
  const { t } = useTranslation('files')
  const noHover = useNoHover()
  const [menuOpen, setMenuOpen] = useState(false)
  const [hoverOpen, setHoverOpen] = useState(false)
  const [detectedFolder, setDetectedFolder] = useState<string | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const firstLine = useMemo(
    () => ({
      getBoundingClientRect: () =>
        triggerRef.current?.getClientRects()[0] ??
        triggerRef.current?.getBoundingClientRect() ??
        new DOMRect(),
      get contextElement() {
        return triggerRef.current ?? undefined
      },
    }),
    [],
  )
  const folder = file.folder === true || detectedFolder === hostFile || isDetectedDirectory(source)
  const range = folder ? null : normalizeLineRange(file.line, file.endLine)
  const lineLabel = formatLineRange(range)
  const target = formatFileTarget(file.path, range)
  const local = isLocalProject(file.projectPath)
  const onOpen = local
    ? () => {
        setHoverOpen(false)
        if (folder) showFileInManager(hostFile)
        else openFileInDefaultApp(hostFile)
      }
    : null
  const trigger = (
    <ContextMenuTrigger
      className="select-auto"
      render={
        <button
          ref={triggerRef}
          type="button"
          data-file-ref=""
          data-folder-ref={folder ? '' : undefined}
          title={noHover ? target : undefined}
          aria-label={t('link.open', { target })}
          onClick={onOpen ?? undefined}
        />
      }
    />
  )
  return (
    <ContextMenu
      open={menuOpen}
      onOpenChange={(open) => {
        setMenuOpen(open)
        if (open) setHoverOpen(false)
      }}
    >
      <FileHoverPreview
        source={source}
        path={file.path}
        range={range}
        kind={folder ? 'folder' : 'file'}
        onOpen={onOpen}
        onOpenEntry={
          local && source.kind === 'project'
            ? (path, entryFolder) => {
                const absolute = hostFilePath(file.projectPath, path)
                if (entryFolder) showFileInManager(absolute)
                else openFileInDefaultApp(absolute)
              }
            : null
        }
        onDetectedFolder={() => setDetectedFolder(hostFile)}
        open={hoverOpen}
        onOpenChange={setHoverOpen}
        suppressed={menuOpen}
        anchor={firstLine}
        trigger={trigger}
      >
        <span className="thread-link">
          <FileTypeIcon
            path={file.path}
            folder={folder}
            className="relative -top-[1.5px] mr-1.5 inline-block size-4 align-middle"
          />
          {nameOf(file.path)}
          {lineLabel && <span className="text-tertiary">:{lineLabel}</span>}
        </span>
      </FileHoverPreview>
      <ContextMenuContent className="min-w-56">
        {local && (
          <>
            {!folder && (
              <ContextMenuItem onClick={() => openFileInDefaultApp(hostFile)}>
                <HugeiconsIcon icon={LinkSquare02Icon} strokeWidth={1.9} aria-hidden />
                {t('preview.openWithDefault')}
              </ContextMenuItem>
            )}
            <ContextMenuItem onClick={() => showFileInManager(hostFile)}>
              <HugeiconsIcon icon={FolderOpenIcon} strokeWidth={1.9} aria-hidden />
              {t('preview.showIn', { name: fileManagerName() })}
            </ContextMenuItem>
          </>
        )}
        <ContextMenuItem
          onClick={() => {
            void navigator.clipboard.writeText(hostFile).then(
              () => toast(t('tree.copiedPath', { count: 1 })),
              (error: unknown) => toast(errorMessage(error)),
            )
          }}
        >
          <HugeiconsIcon icon={Link01Icon} strokeWidth={1.9} aria-hidden />
          {t('tree.copyPath')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function FileLink({ file }: { file: FileRef & { projectPath: string } }) {
  const source = useMemo<FilePreviewSource>(
    () => ({
      kind: 'project',
      projectPath: file.projectPath,
      path: file.path,
      ...(shouldReadAsText(file.path, normalizeLineRange(file.line, file.endLine)) && {
        asText: true,
      }),
    }),
    [file.projectPath, file.path, file.line, file.endLine],
  )
  return (
    <FileChip file={file} hostFile={hostFilePath(file.projectPath, file.path)} source={source} />
  )
}

export function AgentFileLink({ file }: { file: AgentFileRef }) {
  const source = useMemo<FilePreviewSource>(
    () => ({ kind: 'agent', sessionId: file.sessionId, path: file.path }),
    [file.sessionId, file.path],
  )
  return <FileChip file={file} hostFile={file.path} source={source} />
}
