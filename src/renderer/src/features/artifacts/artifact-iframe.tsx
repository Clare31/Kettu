import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ARTIFACT_FRAME_SANDBOX } from '@shared/artifacts'

export interface ArtifactIframeProps {
  src: string
  title: string
  className?: string
  style?: CSSProperties
  tabIndex?: number
  dataLoaded?: boolean
  reloadSeq?: number
  iframeRef?: (el: HTMLIFrameElement | null) => void
  onLoad?: () => void
  onPortReady?: () => void
  onNavigate?: (path: string) => void
}
export function ArtifactIframe({
  src,
  title,
  className,
  style,
  tabIndex,
  dataLoaded,
  reloadSeq = 0,
  iframeRef,
  onLoad,
  onPortReady,
}: ArtifactIframeProps) {
  const frameEl = useRef<HTMLIFrameElement | null>(null)
  const reloadMounted = useRef(reloadSeq)
  const [firstSrc] = useState(src)
  const shownSrc = useRef(src)
  useEffect(() => {
    const el = frameEl.current
    if (!el) return
    if (src !== shownSrc.current || reloadSeq !== reloadMounted.current) {
      shownSrc.current = src
      reloadMounted.current = reloadSeq
      el.src = src
    }
  }, [src, reloadSeq])
  return (
    <iframe
      ref={(el) => {
        frameEl.current = el
        iframeRef?.(el)
      }}
      src={firstSrc}
      title={title}
      tabIndex={tabIndex}
      sandbox={ARTIFACT_FRAME_SANDBOX}
      allow=""
      referrerPolicy="no-referrer"
      onLoad={() => {
        onPortReady?.()
        onLoad?.()
      }}
      style={style}
      className={className}
      data-loaded={dataLoaded || undefined}
    />
  )
}
