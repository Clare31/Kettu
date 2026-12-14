import {
  compareStockProjects,
  planDateLabel,
  formatStockThesisSummary,
  normalizeSectorName,
  parseStockCode,
  type StockProjectMeta,
  type StockThesis,
  type StockTradePlan,
} from './ashare-stocks'

export const ASHARE_MENTION_LIMIT = 12
export const ASHARE_SECTOR_STOCK_LIMIT = 12
export const ASHARE_TOTAL_EXPANDED_STOCK_LIMIT = 20
export const ASHARE_TOKEN_RE = /\[\[ashare:([A-Za-z0-9_-]+)\]\]/g

export const ASHARE_RECENT_LIMIT = 8
const groups = ['holding', 'watching', 'recent', 'unclassified'] as const
export type AshareGroup = (typeof groups)[number]
export type AshareScope = {
  kind: 'sector'
  sector: string
  group?: AshareGroup
  codes?: readonly string[]
}

export type AshareMentionRef =
  | { kind: 'stock'; id: string; code: string; symbol: string | null; name: string }
  | (AshareScope & { id: string })

export interface AshareArchiveRecord {
  path: string
  meta: StockProjectMeta
  plan?: StockTradePlan | null
  thesis?: StockThesis | null
}

export interface ParsedAshareMentionItem {
  kind: 'stock' | 'sector'
  label: string
  code?: string
  symbol?: string | null
  sector?: string
  group?: AshareGroup
  totalCount?: number
  shownCount?: number
  stocks?: string[]
  truncated?: boolean
  missing?: boolean
}

const recordOf = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

function isName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 60 &&
    value.trim() === value &&
    value.length > 0 &&
    Array.from(value).every((char) => {
      const code = char.charCodeAt(0)
      return code >= 32 && (code < 127 || code > 159)
    })
  )
}

export function isAshareMentionRef(value: unknown): value is AshareMentionRef {
  const ref = recordOf(value)
  if (!ref || typeof ref.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(ref.id)) return false
  if (ref.kind === 'sector')
    return (
      Object.keys(ref).every((key) => ['kind', 'id', 'sector', 'group', 'codes'].includes(key)) &&
      (!('group' in ref) || groups.some((g) => g === ref.group)) &&
      (ref.group === 'recent'
        ? Array.isArray(ref.codes) &&
          ref.codes.length <= ASHARE_RECENT_LIMIT &&
          ref.codes.every((code) => typeof code === 'string' && parseStockCode(code)?.code === code)
        : !('codes' in ref)) &&
      typeof ref.sector === 'string' &&
      normalizeSectorName(ref.sector) === ref.sector
    )
  const parsed = parseStockCode(ref.code)
  return (
    ref.kind === 'stock' &&
    Object.keys(ref).length === 5 &&
    parsed !== null &&
    ref.code === parsed.code &&
    (ref.symbol === null || ref.symbol === parsed.symbol) &&
    isName(ref.name)
  )
}

export function ashareMentionToken(id: string): string {
  return `[[ashare:${id}]]`
}

export function ashareMentionKey(ref: AshareMentionRef): string {
  return ref.kind === 'stock'
    ? `stock:${ref.code}`
    : ref.group
      ? `group:${ref.group}`
      : `sector:${ref.sector}`
}

export function findAshareMentionTokens(
  text: string,
  resolve: (id: string) => AshareMentionRef | null,
) {
  if (!text.includes('[[ashare:')) return []
  return Array.from(text.matchAll(new RegExp(ASHARE_TOKEN_RE)), (match) => {
    const ashare = resolve(match[1]!)
    if (!ashare) return null
    return {
      from: match.index,
      to: match.index + match[0].length,
      ashare,
      label: ashare.kind === 'stock' ? ashare.name : ashare.sector,
    }
  }).filter((match) => match !== null)
}

export function referencedAshareMentions(
  text: string,
  refs: readonly AshareMentionRef[],
): AshareMentionRef[] {
  const byId = new Map(refs.map((ref) => [ref.id, ref]))
  const seen = new Set<string>()
  return findAshareMentionTokens(text, (id) => byId.get(id) ?? null).flatMap(({ ashare }) => {
    const key = ashareMentionKey(ashare)
    if (seen.has(key)) return []
    seen.add(key)
    return [ashare]
  })
}

export function matchesAshareScope(meta: StockProjectMeta, scope: AshareScope): boolean {
  if (meta.kind !== 'stock') return false
  switch (scope.group) {
    case 'holding':
    case 'watching':
      return meta.status === scope.group
    case 'recent':
      return Boolean(scope.codes?.includes(meta.code))
    case 'unclassified':
      return !meta.sector && !meta.currentRole?.theme && !meta.concepts?.length
    default:
      return matchesAshareSector(meta, scope.sector)
  }
}

export function matchesAshareSector(meta: StockProjectMeta, sector: string): boolean {
  return (
    meta.kind === 'stock' &&
    (meta.sector === sector ||
      meta.currentRole?.theme === sector ||
      Boolean(meta.concepts?.includes(sector)))
  )
}

export function expandAshareMentions(
  refs: readonly AshareMentionRef[],
  archives: readonly AshareArchiveRecord[],
) {
  const byCode = new Map<string, AshareArchiveRecord>()
  for (const archive of archives
    .filter(({ meta }) => meta.kind === 'stock')
    .sort(compareStockProjects)) {
    if (!byCode.has(archive.meta.code)) byCode.set(archive.meta.code, archive)
  }
  const expanded = new Map<string, AshareArchiveRecord>()
  const shown = (archive: AshareArchiveRecord) => {
    if (expanded.has(archive.meta.code)) return true
    if (expanded.size >= ASHARE_TOTAL_EXPANDED_STOCK_LIMIT) return false
    expanded.set(archive.meta.code, archive)
    return true
  }
  const seen = new Set<string>()
  const unique = refs.filter((ref) => {
    const key = ashareMentionKey(ref)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const selected = unique.slice(0, ASHARE_MENTION_LIMIT)
  // Reserve space for named stocks before sectors consume the shared budget.
  for (const ref of selected) {
    if (ref.kind !== 'stock') continue
    const archive = byCode.get(ref.code)
    if (archive) shown(archive)
  }
  const items = selected.map((ref): ParsedAshareMentionItem => {
    if (ref.kind === 'stock') {
      const archive = byCode.get(ref.code)
      const included = archive ? shown(archive) : false
      const label = archive?.meta.name ?? ref.name
      return {
        kind: 'stock',
        label,
        code: ref.code,
        symbol: archive ? archive.meta.symbol : ref.symbol,
        totalCount: archive ? 1 : 0,
        shownCount: included ? 1 : 0,
        stocks: included ? [label] : [],
        truncated: Boolean(archive && !included),
        missing: !archive,
      }
    }
    const matches = [...byCode.values()].filter(({ meta }) => matchesAshareScope(meta, ref))
    const stocks = matches
      .slice(0, ASHARE_SECTOR_STOCK_LIMIT)
      .filter(shown)
      .map(({ meta }) => meta.name)
    return {
      kind: 'sector',
      label: ref.sector,
      sector: ref.sector,
      ...(ref.group && { group: ref.group }),
      totalCount: matches.length,
      shownCount: stocks.length,
      stocks,
      truncated: stocks.length < matches.length,
      missing: matches.length === 0,
    }
  })
  return { items, stocks: [...expanded.values()] }
}

const openBlock = '\n\n<referenced-ashare-archives>\n引用范围：\n'
const closeBlock = '\n</referenced-ashare-archives>'
const indexPrefix = '引用索引：'
const holdingNote = '注：以下“持仓中”等状态为用户档案标签，不代表真实券商账户持仓数量或成本。'
const archiveHint = '其余可调用 read_stock_archives 查看'
const statuses = { holding: '持仓中', watching: '重点观察', tracking: '跟踪', closed: '已清仓' }
function safeLine(value: string): string {
  return value
    .replace(/[\r\n\u2028\u2029]+/g, ' ')
    .replaceAll('<', '＜')
    .replaceAll('>', '＞')
}

function itemLine(item: ParsedAshareMentionItem): string {
  const label = safeLine(item.label)
  if (item.kind === 'stock') {
    const note = item.missing
      ? '（档案已移除或未找到）'
      : item.truncated
        ? `（${archiveHint}）`
        : ''
    return `- 股票：${item.symbol ?? item.code} ${label}${note}`
  }
  const kind = item.group ? '分组' : '板块'
  if (!item.totalCount) return `- ${kind}：${label}（当前无关联个股）`
  const names = item.stocks?.length ? `：${item.stocks.map(safeLine).join('、')}` : ''
  return `- ${kind}：${label}（展示 ${item.shownCount}/${item.totalCount} 只${names}${item.truncated ? `；${archiveHint}` : ''}）`
}

function archiveLines({ meta, plan, thesis }: AshareArchiveRecord, now: Date): string[] {
  const lines = [
    `### ${meta.symbol ?? meta.code} ${meta.name}`,
    `状态：${statuses[meta.status]} | 主线：${meta.currentRole?.theme || meta.sector || '无'} | 身位：${meta.currentRole?.role || '无'} | 概念：${meta.concepts?.join('、') || '无'}`,
  ]
  if (meta.note) lines.push(`备注：${meta.note}`)
  if (plan) {
    const state = planDateLabel(plan.tradeDate, now)
    const fields = [
      `超预期买点=${plan.buyTrigger || '无'}`,
      `不及预期止损=${plan.stopLossTrigger || '无'}`,
      ...(plan.supportLevel ? [`支撑=${plan.supportLevel}`] : []),
      ...(plan.resistanceLevel ? [`压力=${plan.resistanceLevel}`] : []),
      ...(plan.positionLimit ? [`仓位=${plan.positionLimit}`] : []),
      ...(plan.invalidation ? [`失效条件=${plan.invalidation}`] : []),
    ]
    lines.push(`预案（${plan.tradeDate}，${state}）：${fields.join('；')}`)
  } else lines.push('预案：无')
  lines.push(`研究笔记：${thesis ? formatStockThesisSummary(thesis) : '无'}`)
  return lines.map(safeLine)
}

export function serializeAshareMentionsPrompt(
  text: string,
  refs: readonly AshareMentionRef[],
  archives: readonly AshareArchiveRecord[],
  now = new Date(),
): string {
  const referenced = referencedAshareMentions(text, refs)
  if (!referenced.length) return text
  const { items, stocks } = expandAshareMentions(referenced, archives)
  const labels = new Map(
    items.map((item, index) => [ashareMentionKey(referenced[index]!), item.label]),
  )
  const byId = new Map(refs.map((ref) => [ref.id, ref]))
  let body = ''
  let cursor = 0
  for (const token of findAshareMentionTokens(text, (id) => byId.get(id) ?? null)) {
    const label = labels.get(ashareMentionKey(token.ashare)) ?? token.label
    body +=
      text.slice(cursor, token.from) +
      `@${label}${token.ashare.kind === 'sector' && !token.ashare.group ? '板块' : ''}`
    cursor = token.to
  }
  body += text.slice(cursor)
  const index = JSON.stringify(items).replaceAll('<', '\\u003c')
  const block = [...items.map(itemLine), indexPrefix + index, '', holdingNote]
  for (const archive of stocks) block.push('', ...archiveLines(archive, now))
  return body + openBlock + block.join('\n') + closeBlock
}

function isParsedItem(value: unknown): value is ParsedAshareMentionItem {
  const item = recordOf(value)
  if (
    !item ||
    !isName(item.label) ||
    !Array.isArray(item.stocks) ||
    !item.stocks.every(isName) ||
    typeof item.totalCount !== 'number' ||
    !Number.isSafeInteger(item.totalCount) ||
    item.totalCount < item.stocks.length ||
    item.shownCount !== item.stocks.length ||
    item.truncated !== item.totalCount > item.shownCount ||
    item.missing !== (item.totalCount === 0)
  )
    return false
  if (item.kind === 'sector')
    return (
      (!('group' in item) || groups.some((g) => g === item.group)) &&
      item.label === item.sector &&
      normalizeSectorName(item.sector) === item.sector &&
      item.stocks.length <= ASHARE_SECTOR_STOCK_LIMIT
    )
  return (
    item.kind === 'stock' &&
    item.totalCount <= 1 &&
    isAshareMentionRef({
      kind: 'stock',
      id: 'parsed',
      code: item.code,
      symbol: item.symbol,
      name: item.label,
    })
  )
}

export function parseAshareMentionsPrompt(rawText: string): {
  text: string
  items: ParsedAshareMentionItem[]
} {
  const unchanged = { text: rawText, items: [] }
  const end = rawText.trimEnd()
  if (!end.endsWith(closeBlock)) return unchanged
  const start = end.lastIndexOf(openBlock)
  if (start < 0) return unchanged
  const block = end.slice(start + openBlock.length, -closeBlock.length)
  const lines = block.split('\n')
  const divider = lines.indexOf('')
  if (divider < 2 || lines[divider + 1] !== holdingNote) return unchanged
  const index = lines[divider - 1]!
  if (!index.startsWith(indexPrefix)) return unchanged
  try {
    const items: unknown = JSON.parse(index.slice(indexPrefix.length))
    if (
      !Array.isArray(items) ||
      !items.length ||
      items.length > ASHARE_MENTION_LIMIT ||
      items.length !== divider - 1 ||
      !items.every(isParsedItem) ||
      items.some((item, i) => itemLine(item) !== lines[i])
    )
      return unchanged
    return { text: rawText.slice(0, start), items }
  } catch {
    return unchanged
  }
}
