import { lazy, Suspense } from 'react'
import { cn } from '@renderer/lib/utils'
import { loadedMarkdown, loadMarkdown } from './preload'

const MarkdownImpl = lazy(loadMarkdown)

export interface MarkdownProps {
  markdown: string
  streaming?: boolean
  textLineage?: symbol
  className?: string
  components?: import('streamdown').Components
  remarkPlugins?: import('streamdown').StreamdownProps['remarkPlugins']
  /** 是否将单个换行符渲染为硬换行；默认 true（适配会话与终端输出），文档预览传 false。 */
  hardBreaks?: boolean
}

/** Streamdown, loaded the first time a session shows prose; until then the plain text. */
export function Markdown(props: MarkdownProps) {
  const Loaded = loadedMarkdown()
  // The loaded module's component is a singleton, so its identity never changes between renders.
  // eslint-disable-next-line react-hooks/static-components
  if (Loaded) return <Loaded {...props} />
  return (
    <Suspense
      fallback={
        <div
          className={cn(
            'markdown',
            props.hardBreaks !== false && 'whitespace-pre-wrap',
            props.className,
          )}
        >
          {props.markdown}
        </div>
      }
    >
      <MarkdownImpl {...props} />
    </Suspense>
  )
}

export function Diff({
  path,
  newText,
  hunks,
  className,
}: {
  path: string
  oldText: string | null
  newText: string
  oldStart?: number
  newStart?: number
  atStart?: boolean
  atEnd?: boolean
  hunks?: import('@shared/thread').DiffHunk[]
  oldLineCount?: number
  newLineCount?: number
  overflow?: 'wrap' | 'scroll'
  layout?: 'auto' | 'unified'
  className?: string
}) {
  return (
    <figure className={cn('overflow-hidden bg-code-block text-foreground', className)}>
      <figcaption
        className="break-all border-b border-subtle px-3 py-2 text-xs text-muted-foreground"
        dir="auto"
      >
        {path}
      </figcaption>
      <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-all px-3 py-2 font-mono text-xs">
        {(hunks ? hunks.map((hunk) => hunk.newText).join('\n') : newText).slice(0, 16000)}
      </pre>
    </figure>
  )
}
