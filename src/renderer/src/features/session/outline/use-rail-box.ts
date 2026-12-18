import { useEffect, useState, type RefObject } from 'react'
import { createShellResizeDeferrer } from '@renderer/features/shell/shell-resize'
import { hasRailRoom } from './rail'

export interface RailBox {
  height: number
  room: boolean
}

/**
 * Measures the viewport's height and whether the thread column leaves enough room on the left for
 * the outline rail, re-measuring whenever either the viewport or the content column resizes.
 */
export function useRailBox(
  viewport: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
): RailBox {
  const [box, setBox] = useState<RailBox>({ height: 0, room: false })
  useEffect(() => {
    const view = viewport.current
    const column = content.current
    if (!view || !column) return
    const measure = (): void => {
      const inset = Number.parseFloat(getComputedStyle(column).paddingLeft) || 0
      const columnLeft = column.getBoundingClientRect().left - view.getBoundingClientRect().left
      const next: RailBox = { height: view.clientHeight, room: hasRailRoom(columnLeft, inset) }
      setBox((current) =>
        current.height === next.height && current.room === next.room ? current : next,
      )
    }
    measure()
    const resizeDefer = createShellResizeDeferrer(view, measure)
    let lastBorderWidth = -1
    let lastContentWidth = -1
    const observer = new ResizeObserver((entries) => {
      let changed = false
      for (const entry of entries) {
        if (entry.target === view) {
          changed = true
          continue
        }
        const borderWidth = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
        const contentWidth = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
        if (borderWidth === lastBorderWidth && contentWidth === lastContentWidth) continue
        lastBorderWidth = borderWidth
        lastContentWidth = contentWidth
        changed = true
      }
      if (!changed) return
      if (resizeDefer.defer()) return
      measure()
    })
    observer.observe(view)
    observer.observe(column)
    return () => {
      resizeDefer.dispose()
      observer.disconnect()
    }
  }, [viewport, content])
  return box
}
