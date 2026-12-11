import { useEffect } from 'react'
import { PaneBody } from '@renderer/features/shell/panel-button'
import { showOpenFile, useFilesStore, watchFiles } from '@renderer/stores/files'
import { shownDoc, useViewStore, type DocTab } from '@renderer/stores/view'
import { FilePreview, Lines } from './file-preview'
export default function DocPane({ projectPath, panel }: { projectPath: string; panel: string }) {
  const tab = useViewStore((s) => shownDoc(s, panel))
  const extraRoot = tab?.kind === 'file' && tab.root !== projectPath ? tab.root : null
  useEffect(() => watchFiles(projectPath), [projectPath])
  useEffect(() => (extraRoot ? watchFiles(extraRoot) : undefined), [extraRoot])
  if (tab?.kind === 'file') {
    return <FileDoc key={tab.id} projectPath={projectPath} panel={panel} tab={tab} />
  }
  return null
}

function FileDoc({
  projectPath,
  panel,
  tab,
}: {
  projectPath: string
  panel: string
  tab: Extract<DocTab, { kind: 'file' }>
}) {
  const file = useFilesStore((s) => s.open[projectPath]?.find((other) => other.path === tab.id))
  // Read as the tab shows: again after it was left, and after a restart brought it back.
  useEffect(() => {
    showOpenFile(projectPath, tab)
    // The tab's place in the preview slot does not change what it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectPath, tab.id])
  return (
    <PaneBody>
      <div className="kp-doc">
        {file ? <FilePreview projectPath={projectPath} panel={panel} file={file} /> : <Lines />}
      </div>
    </PaneBody>
  )
}
