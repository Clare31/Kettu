import { useMemo } from 'react'
import { create } from 'zustand'
import {
  ASHARE_MENTION_LIMIT,
  ASHARE_RECENT_LIMIT,
  type AshareScope,
  ashareMentionKey,
  ashareMentionToken,
  matchesAshareScope,
  referencedAshareMentions,
  type AshareArchiveRecord,
  type AshareMentionRef,
} from '@shared/ashare-mentions'
import { useSessionsStore } from '@renderer/stores/sessions'
import { useTranslation } from 'react-i18next'
import { compareStockProjects, STOCK_STATUS_ORDER } from '@shared/ashare-stocks'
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

export function stockInput({ meta: { code, symbol, name } }: AshareArchiveRecord) {
  return { kind: 'stock' as const, code, symbol, name }
}

export function addDraftAshareMentions(
  draft: string,
  text: string,
  inputs: MentionInput[],
): string | null {
  const current = draftAshareMentions(draft)
  const active = referencedAshareMentions(text, current)
  const keys = new Set(active.map(ashareMentionKey))
  const added: AshareMentionRef[] = []
  for (const input of inputs) {
    const key = ashareMentionKey({ ...input, id: '' })
    if (keys.has(key)) continue
    keys.add(key)
    const existing = current.find((item) => ashareMentionKey(item) === key)
    added.push({ ...input, id: existing?.id ?? globalThis.crypto.randomUUID() })
  }
  if (keys.size > ASHARE_MENTION_LIMIT) return null
  if (!added.length) return ''
  const used = new Set([...active, ...added].map((item) => item.id))
  const spare = current.filter((item) => !used.has(item.id))
  setDraftAshareMentions(draft, [...spare.slice(-ASHARE_MENTION_LIMIT), ...active, ...added])
  return added.map((item) => ashareMentionToken(item.id)).join(' ')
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
  scope: AshareScope
  pinned: boolean
  stocks: AshareArchiveRecord[]
}

const emptySectors: string[] = []
const collator = new Intl.Collator('zh-CN-u-co-pinyin')

// ICU provides pinyin sort order without loading a dictionary into the composer.
const boundaries = Array.from('阿八擦搭蛾发旮哈击喀垃妈拿哦趴七然撒他挖昔压匝')
const initialByChar = new Map<string, string>()
function initials(name: string) {
  return Array.from(
    name.replaceAll('银行', 'yh').replaceAll('重庆', 'cq').replaceAll('长', 'c'),
    (char) => {
      if (!/\p{Script=Han}/u.test(char)) return char.toLowerCase()
      const cached = initialByChar.get(char)
      if (cached !== undefined) return cached
      const index = boundaries.findLastIndex((start) => collator.compare(char, start) >= 0)
      const letter = 'abcdefghjklmnopqrstwxyz'[index] ?? ''
      initialByChar.set(char, letter)
      return letter
    },
  ).join('')
}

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
  const { t } = useTranslation(['composer', 'sidebar'])
  const catalog = useMemo(() => {
    if (!metaByPath) return null
    const stocks = uniqueStocks(
      Object.entries(metaByPath)
        .filter(([, meta]) => meta.kind === 'stock')
        .map(([path, meta]) => ({ path, meta }))
        .sort(compareStockProjects),
    )
    const buckets = new Map<string, AshareArchiveRecord[]>()
    for (const name of [...pinned, ...custom]) buckets.set(name, [])
    for (const stock of stocks) {
      const { meta } = stock
      for (const name of new Set([
        meta.sector,
        meta.currentRole?.theme,
        ...(meta.concepts ?? []),
      ])) {
        if (!name) continue
        const bucket = buckets.get(name) ?? []
        bucket.push(stock)
        buckets.set(name, bucket)
      }
    }
    const rank = (items: AshareArchiveRecord[]) =>
      items.length ? STOCK_STATUS_ORDER[items[0]!.meta.status] : Infinity
    const sectors: AshareSectorCandidate[] = [...buckets]
      .sort(
        ([a, left], [b, right]) =>
          rank(left) - rank(right) || right.length - left.length || collator.compare(a, b),
      )
      .map(([sector, stocks]) => ({
        scope: { kind: 'sector', sector },
        stocks,
        pinned: pinned.includes(sector),
      }))
    const latest = new Map<string, number>()
    for (const session of Object.values(useSessionsStore.getState().byId)) {
      const meta = metaByPath[session.projectPath]
      if (meta?.kind === 'stock')
        latest.set(
          meta.code,
          Math.max(latest.get(meta.code) ?? 0, session.updatedAt || session.createdAt),
        )
    }
    const codes = [...latest]
      .sort((a, b) => b[1] - a[1])
      .slice(0, ASHARE_RECENT_LIMIT)
      .map(([code]) => code)
    const quick: AshareSectorCandidate[] = []
    for (const group of ['holding', 'watching', 'recent', 'unclassified'] as const) {
      const scope: AshareScope = {
        kind: 'sector',
        sector: t(`ashare.${group}`),
        group,
        ...(group === 'recent' && { codes }),
      }
      const items = stocks.filter(({ meta }) => matchesAshareScope(meta, scope))
      if (group === 'unclassified' && !items.length) continue
      quick.push({ scope, pinned: false, stocks: items })
    }
    return {
      stocks,
      sectors: [
        ...quick,
        ...sectors
          .filter((row) => row.pinned)
          .sort((a, b) => pinned.indexOf(a.scope.sector) - pinned.indexOf(b.scope.sector)),
        ...sectors.filter((row) => !row.pinned),
      ],
    }
  }, [metaByPath, pinned, custom, t])
  return useMemo(() => {
    if (!catalog || query === null) return { stocks: [], sectors: [] }
    const needle = query.trim().toLowerCase()
    if (!needle) return { stocks: [], sectors: catalog.sectors }
    const match = (value: string) =>
      value.toLowerCase().includes(needle) ||
      (/^[a-z]+$/.test(needle) && initials(value).includes(needle))
    const direct: AshareArchiveRecord[] = [],
      related: AshareArchiveRecord[] = []
    for (const stock of catalog.stocks) {
      const { meta } = stock
      if (
        meta.code.includes(needle) ||
        meta.symbol?.toLowerCase().includes(needle) ||
        match(meta.name)
      )
        direct.push(stock)
      else if (
        [
          meta.sector,
          meta.currentRole?.role,
          meta.currentRole?.theme,
          t(`sidebar:stock.status.${meta.status}`),
          ...(meta.concepts ?? []),
        ].some((value) => value && match(value))
      )
        related.push(stock)
    }
    return {
      stocks: [...direct, ...related].slice(0, 12),
      sectors: catalog.sectors.filter((row) => match(row.scope.sector)),
    }
  }, [catalog, query, t])
}

export function useAshareSectorStocks(scope: AshareScope) {
  const archives = useStocksStore((state) => state.metaByPath)
  return useMemo(
    () =>
      uniqueStocks(
        Object.values(archives)
          .filter((meta) => matchesAshareScope(meta, scope))
          .map((meta) => ({ meta }))
          .sort(compareStockProjects),
      ).map(({ meta }) => meta),
    [archives, scope],
  )
}
