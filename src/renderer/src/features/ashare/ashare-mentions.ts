import { useMemo } from 'react'
import { create } from 'zustand'
import {
  ASHARE_MENTION_LIMIT,
  ASHARE_SECTOR_STOCK_LIMIT,
  ashareMentionKey,
  ashareMentionToken,
  findAshareMentionTokens,
  matchesAshareSector,
  referencedAshareMentions,
  type AshareArchiveRecord,
  type AshareMentionRef,
} from '@shared/ashare-mentions'
import { compareStockProjects } from '@shared/ashare-stocks'
import {
  readDraftAshareMentions,
  writeDraftAshareMentions,
} from '@renderer/features/session/composer/drafts'
import { useStocksStore } from '@renderer/stores/stocks'

const useAshareDrafts = create<{ byDraft: Record<string, readonly AshareMentionRef[]> }>(() => ({
  byDraft: {},
}))
const emptyRefs: readonly AshareMentionRef[] = []

export function draftAshareMentions(draft: string): readonly AshareMentionRef[] {
  return useAshareDrafts.getState().byDraft[draft] ?? emptyRefs
}

export function useDraftAshareMentions(draft: string): readonly AshareMentionRef[] {
  return useAshareDrafts((state) => state.byDraft[draft] ?? emptyRefs)
}

function updateDraft(draft: string, items: readonly AshareMentionRef[]): void {
  useAshareDrafts.setState(({ byDraft }) => {
    if (!items.length && !Object.hasOwn(byDraft, draft)) return { byDraft }
    const next = { ...byDraft }
    if (items.length) next[draft] = items
    else delete next[draft]
    return { byDraft: next }
  })
}

export function setDraftAshareMentions(draft: string, items: readonly AshareMentionRef[]): void {
  updateDraft(draft, items)
  writeDraftAshareMentions(draft, [...items])
}

export function hydrateDraftAshareMentions(draft: string): void {
  updateDraft(draft, readDraftAshareMentions(draft))
}

export function restoreDraftAshareMentions(
  draft: string,
  items: readonly AshareMentionRef[],
): void {
  if (!items.length) return
  const current = draftAshareMentions(draft)
  const byId = new Map([...items, ...current].map((item) => [item.id, item]))
  setDraftAshareMentions(draft, [...byId.values()])
}

type MentionInput =
  | Omit<Extract<AshareMentionRef, { kind: 'stock' }>, 'id'>
  | Omit<Extract<AshareMentionRef, { kind: 'sector' }>, 'id'>

export function addDraftAshareMention(
  draft: string,
  text: string,
  input: MentionInput,
): string | null {
  const current = draftAshareMentions(draft)
  const active = referencedAshareMentions(text, current)
  const seed = { ...input, id: '' }
  const key = ashareMentionKey(seed)
  const existing = current.find((item) => ashareMentionKey(item) === key)
  if (
    active.length >= ASHARE_MENTION_LIMIT &&
    !active.some((item) => ashareMentionKey(item) === key)
  )
    return null
  const id =
    existing?.id ?? globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
  const activeIds = new Set(
    findAshareMentionTokens(text, (id) => current.find((item) => item.id === id) ?? null).map(
      ({ ashare }) => ashare.id,
    ),
  )
  const previous = current.filter((item) => item.id !== id)
  const used = previous.filter((item) => activeIds.has(item.id))
  const spare = previous.filter((item) => !activeIds.has(item.id))
  setDraftAshareMentions(draft, [...spare.slice(-ASHARE_MENTION_LIMIT), ...used, { ...input, id }])
  return ashareMentionToken(id)
}

export function getCurrentAshareArchives(): AshareArchiveRecord[] {
  const { metaByPath, planByPath, thesisByPath } = useStocksStore.getState()
  return Object.entries(metaByPath).map(([path, meta]) => ({
    path,
    meta,
    plan: planByPath[path],
    thesis: thesisByPath[path],
  }))
}

export function useAshareStockPath(code: string | null): string | undefined {
  return useStocksStore((state) => {
    if (!code) return undefined
    return Object.keys(state.metaByPath).find((path) => {
      const meta = state.metaByPath[path]!
      return meta.kind === 'stock' && meta.code === code
    })
  })
}

export interface AshareSectorCandidate {
  sector: string
  pinned: boolean
  stockCount: number
  holdingCount: number
  shownLimit: number
}

const emptyCandidates: { stocks: AshareArchiveRecord[]; sectors: AshareSectorCandidate[] } = {
  stocks: [],
  sectors: [],
}
const emptySectors: string[] = []
const collator = new Intl.Collator('zh-CN')

function uniqueStocks<T extends Pick<AshareArchiveRecord, 'meta'>>(stocks: T[]): T[] {
  const seen = new Set<string>()
  return stocks.filter(({ meta }) => {
    if (seen.has(meta.code)) return false
    seen.add(meta.code)
    return true
  })
}

export function useAshareMentionCandidates(projectPath: string | null, query: string | null) {
  const metaByPath = useStocksStore((state) =>
    query !== null && projectPath && state.metaByPath[projectPath] ? state.metaByPath : null,
  )
  const pinned = useStocksStore((state) => (metaByPath ? state.pinnedSectors : emptySectors))
  const custom = useStocksStore((state) => (metaByPath ? state.customSectors : emptySectors))
  return useMemo(() => {
    if (!metaByPath || query === null) return emptyCandidates
    const needle = query.trim().toLowerCase()
    const stocks = uniqueStocks(
      Object.entries(metaByPath)
        .filter(([, meta]) => meta.kind === 'stock')
        .map(([path, meta]) => ({ path, meta }))
        .sort(compareStockProjects),
    )
    const counts = new Map<string, AshareSectorCandidate>()
    const pinnedNames = new Set(pinned)
    function sectorOf(sector: string) {
      let row = counts.get(sector)
      if (!row) {
        row = {
          sector,
          pinned: pinnedNames.has(sector),
          stockCount: 0,
          holdingCount: 0,
          shownLimit: 0,
        }
        counts.set(sector, row)
      }
      return row
    }
    for (const sector of [...pinned, ...custom]) sectorOf(sector)
    for (const { meta } of stocks) {
      for (const sector of new Set([
        meta.sector,
        meta.currentRole?.theme,
        ...(meta.concepts ?? []),
      ])) {
        if (!sector) continue
        const row = sectorOf(sector)
        row.stockCount++
        if (meta.status === 'holding') row.holdingCount++
        row.shownLimit = Math.min(row.stockCount, ASHARE_SECTOR_STOCK_LIMIT)
      }
    }
    return {
      stocks: stocks
        .filter(
          ({ meta }) =>
            !needle ||
            [
              meta.code,
              meta.symbol,
              meta.name,
              meta.sector,
              meta.currentRole?.role,
              meta.currentRole?.theme,
              ...(meta.concepts ?? []),
            ].some((field) => field?.toLowerCase().includes(needle)),
        )
        .slice(0, needle ? 12 : 8),
      sectors: [...counts.values()]
        .filter((row) => row.sector.toLowerCase().includes(needle))
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            Number(b.holdingCount > 0) - Number(a.holdingCount > 0) ||
            b.stockCount - a.stockCount ||
            collator.compare(a.sector, b.sector),
        )
        .slice(0, needle ? 10 : 6),
    }
  }, [metaByPath, query, pinned, custom])
}

export function useAshareSectorStocks(sector: string) {
  const archives = useStocksStore((state) => state.metaByPath)
  return useMemo(
    () =>
      uniqueStocks(
        Object.values(archives)
          .filter((meta) => matchesAshareSector(meta, sector))
          .map((meta) => ({ meta }))
          .sort(compareStockProjects),
      ).map(({ meta }) => meta),
    [archives, sector],
  )
}
