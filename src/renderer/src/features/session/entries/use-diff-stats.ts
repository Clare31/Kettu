import { diffHunkStats } from '@shared/diff-hunks'
import { isDiffContentItem, type AnyToolContent } from '@shared/thread'

export function cachedStats(content: readonly AnyToolContent[]): {
  insertions: number
  deletions: number
} | null {
  let insertions = 0
  let deletions = 0
  let found = false
  for (const item of content) {
    if (!isDiffContentItem(item)) continue
    found = true
    if (item.type === 'digest') {
      if (item.added === null || item.removed === null) return null
      insertions += item.added
      deletions += item.removed
    } else {
      const stats = diffHunkStats(item)
      if (!stats) return null
      insertions += stats.additions
      deletions += stats.deletions
    }
  }
  return found ? { insertions, deletions } : null
}
