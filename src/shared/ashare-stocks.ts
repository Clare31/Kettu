export const MARKET_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const STOCK_META_FILE = '.kettu-stock.json'
export const STOCK_PLAN_FILE = 'plan-latest.json'
export const MAX_PINNED_SECTORS = 50
export const MAX_CUSTOM_SECTORS = 100
export const MAX_STOCK_CONCEPTS = 10
export const MAX_STOCK_UPSERT_ITEMS = 20
export const STOCK_STATUSES = ['holding', 'watching', 'tracking', 'closed'] as const
export const STOCK_ROLE_PRESETS = ['总龙头', '情绪先锋', '中军', '补涨', '套利'] as const
export type StockStatus = (typeof STOCK_STATUSES)[number]
export const STOCK_STATUS_ORDER: Record<StockStatus, number> = {
  holding: 0,
  watching: 1,
  tracking: 2,
  closed: 3,
}
export const STOCK_SESSION_PHASES = ['pre', 'intraday', 'post', 'event'] as const
export type StockSessionPhase = (typeof STOCK_SESSION_PHASES)[number]
export type StockExchange = 'SH' | 'SZ' | 'BJ'
export type StockProjectKind = 'stock' | 'market'

export interface StockRole {
  theme: string
  role: string
  reason?: string
}

export type StockRoleScope = 'stock' | 'session' | 'both'
export const STOCK_ROLE_LIMITS = { theme: 40, role: 40, reason: 300 } as const

function recordOf(raw: unknown, keys?: readonly string[]): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid record')
  if (keys) {
    const unexpected = Object.keys(raw).filter((key) => !keys.includes(key))
    if (unexpected.length) {
      const publicKeys = keys.filter(
        (key) => key !== 'kind' && key !== 'projectPath' && key !== 'sessionId',
      )
      throw new Error(
        `Unexpected stock field: ${unexpected.join(', ')} (allowed: ${publicKeys.join(', ')})`,
      )
    }
  }
  return raw as Record<string, unknown>
}

export function normalizeSectorName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const name = raw.trim()
  if (!name || name.length > 40) return null
  for (const char of raw) {
    const code = char.charCodeAt(0)
    if (code < 32 || (code >= 127 && code <= 159)) return null
  }
  return name
}

export function parseSectorNames(raw: unknown, max = MAX_PINNED_SECTORS): string[] {
  if (!Array.isArray(raw) || raw.length > max) throw new Error('Invalid sector list')
  return Array.from(
    new Set(
      Array.from(raw, (value) => {
        const name = normalizeSectorName(value)
        if (!name) throw new Error('Invalid stock sector')
        return name
      }),
    ),
  )
}

export function parseStockConcepts(raw: unknown): string[] {
  return parseSectorNames(raw, MAX_STOCK_CONCEPTS)
}

export function parseConceptInputText(raw: string): string[] {
  const names = raw.split(/[,，、;\s]+/u).map(normalizeSectorName)
  return [...new Set(names.filter((name) => name !== null))].slice(0, MAX_STOCK_CONCEPTS)
}

function textOf(raw: unknown, limit: number, multiline = false): string {
  if (raw === undefined) return ''
  if (
    typeof raw !== 'string' ||
    raw.length > limit ||
    Array.from(raw).some((char) => {
      const code = char.charCodeAt(0)
      return (code < 32 && !(multiline && code === 10)) || (code >= 127 && code <= 159)
    })
  ) {
    throw new Error('Invalid text')
  }
  return raw.trim()
}

export function parseStockRole(raw: unknown): StockRole {
  const record = recordOf(raw)
  if (Object.keys(record).some((key) => !Object.hasOwn(STOCK_ROLE_LIMITS, key))) {
    throw new Error('Unexpected stock role field')
  }
  const theme = textOf(record.theme, STOCK_ROLE_LIMITS.theme)
  const role = textOf(record.role, STOCK_ROLE_LIMITS.role)
  const reason = textOf(record.reason, STOCK_ROLE_LIMITS.reason)
  if (!theme || !role) throw new Error('Stock role theme and role are required')
  return { theme, role, ...(reason ? { reason } : {}) }
}

export interface StockTradePlan {
  version: 1
  tradeDate: string
  updatedAt: number
  buyTrigger: string
  stopLossTrigger: string
  supportLevel?: string
  resistanceLevel?: string
  positionLimit?: string
  invalidation?: string
  notes?: string
}

export type StockTradePlanInput = Omit<StockTradePlan, 'version' | 'updatedAt'>

export const PLAN_TEXT_LIMITS = {
  buyTrigger: 400,
  stopLossTrigger: 400,
  supportLevel: 80,
  resistanceLevel: 80,
  positionLimit: 80,
  invalidation: 400,
  notes: 1_500,
} as const

export function parseStockTradePlanInput(raw: unknown): StockTradePlan {
  const record = recordOf(raw, ['tradeDate', ...Object.keys(PLAN_TEXT_LIMITS)])
  return parseStockTradePlan({ ...record, version: 1, updatedAt: Date.now() })
}

export function parseStockTradePlan(raw: unknown): StockTradePlan {
  const record = recordOf(raw)
  if (
    Object.keys(record).some(
      (key) =>
        !['version', 'tradeDate', 'updatedAt'].includes(key) &&
        !Object.hasOwn(PLAN_TEXT_LIMITS, key),
    ) ||
    record.version !== 1 ||
    !isValidTradeDate(record.tradeDate) ||
    typeof record.updatedAt !== 'number' ||
    !Number.isSafeInteger(record.updatedAt) ||
    record.updatedAt < 0 ||
    record.updatedAt > 8_640_000_000_000_000
  ) {
    throw new Error('Invalid stock trade plan')
  }
  if (typeof record.buyTrigger !== 'string' || typeof record.stopLossTrigger !== 'string') {
    throw new Error('Trade plan triggers must be strings')
  }
  const buyTrigger = textOf(record.buyTrigger, PLAN_TEXT_LIMITS.buyTrigger)
  const stopLossTrigger = textOf(record.stopLossTrigger, PLAN_TEXT_LIMITS.stopLossTrigger)
  if (!buyTrigger && !stopLossTrigger) throw new Error('A trade plan requires a trigger')
  const plan: StockTradePlan = {
    version: 1,
    tradeDate: record.tradeDate,
    updatedAt: record.updatedAt,
    buyTrigger,
    stopLossTrigger,
  }
  for (const key of [
    'supportLevel',
    'resistanceLevel',
    'positionLimit',
    'invalidation',
    'notes',
  ] as const) {
    const text = textOf(record[key], PLAN_TEXT_LIMITS[key], key === 'notes')
    if (text) plan[key] = text
  }
  return plan
}

export interface StockProjectMeta {
  version: 1
  kind: StockProjectKind
  code: string
  symbol: string | null
  name: string
  status: StockStatus
  createdDate: string
  sector?: string
  concepts?: string[]
  note?: string
  currentRole?: StockRole
  roleSnapshots?: Record<string, StockRole>
}

export interface CreateStockProjectInput {
  kind: StockProjectKind
  code: string
  name: string
  status: StockStatus
  createdDate: string
  sector?: string
  concepts?: string[]
  note?: string
  currentRole?: StockRole
}

export interface UpdateStockProjectPatch {
  name?: string
  status?: StockStatus
  createdDate?: string
  sector?: string
  concepts?: string[]
  note?: string
  currentRole?: StockRole | null
}

export function parseCreateStockProjectInput(raw: unknown): CreateStockProjectInput {
  const record = recordOf(raw, [
    'kind',
    'code',
    'name',
    'status',
    'createdDate',
    'sector',
    'concepts',
    'note',
    'currentRole',
  ])
  if (record.kind !== 'stock' && record.kind !== 'market')
    throw new Error('Invalid stock project kind')
  if (!isStockStatus(record.status)) throw new Error('Invalid stock status')
  if (!isValidTradeDate(record.createdDate)) throw new Error('Invalid stock date')
  const parsed = parseStockCode(record.code)
  if (
    (record.kind === 'stock' && !parsed) ||
    (record.kind === 'market' && record.code !== 'MARKET')
  )
    throw new Error('Invalid stock code')
  const sector = textOf(record.sector, 40)
  const concepts =
    record.concepts === undefined
      ? []
      : parseStockConcepts(record.concepts).filter((concept) => concept !== sector)
  const note = textOf(record.note, 300)
  const name = textOf(record.name, 60)
  if (!name) throw new Error('Invalid stock text')
  if (record.currentRole !== undefined && record.kind !== 'stock')
    throw new Error('Stock roles require a stock workspace')
  const currentRole =
    record.currentRole === undefined ? undefined : parseStockRole(record.currentRole)
  return {
    kind: record.kind,
    code: parsed?.code ?? 'MARKET',
    name,
    status: record.status,
    createdDate: record.createdDate,
    ...(sector ? { sector } : {}),
    ...(concepts.length ? { concepts } : {}),
    ...(note ? { note } : {}),
    ...(currentRole ? { currentRole } : {}),
  }
}

export function parseStockProjectMeta(raw: unknown): StockProjectMeta | null {
  try {
    const record = recordOf(raw)
    if (record.version !== 1) return null
    const input = parseCreateStockProjectInput({
      kind: record.kind,
      code: record.code,
      name: record.name,
      status: record.status,
      createdDate: record.createdDate,
      sector: record.sector,
      concepts: record.concepts,
      note: record.note,
      currentRole: record.currentRole,
    })
    const parsed = input.kind === 'stock' ? parseStockCode(record.code) : null
    if (record.symbol !== (parsed?.symbol ?? null) || record.code !== (parsed?.code ?? 'MARKET'))
      return null
    const meta: StockProjectMeta = {
      ...input,
      version: 1,
      code: parsed?.code ?? 'MARKET',
      symbol: parsed?.symbol ?? null,
    }
    if (record.roleSnapshots !== undefined) {
      const snapshots = recordOf(record.roleSnapshots)
      if (Object.keys(snapshots).length > 1_000) return null
      meta.roleSnapshots = {}
      for (const [id, role] of Object.entries(snapshots))
        meta.roleSnapshots[stockSessionKey(id)] = parseStockRole(role)
    }
    return meta
  } catch {
    return null
  }
}

export interface StockUpsertItemInput {
  code: string
  name?: string
  sector?: string
  concepts?: string[]
  status?: StockStatus
  note?: string
}

export type AshareToolCall =
  | { kind: 'read_stock_archives'; code?: string; sector?: string; status?: StockStatus }
  | { kind: 'upsert_stock_archives'; items: StockUpsertItemInput[]; pinSectors?: string[] }
  | { kind: 'set_hot_sectors'; pin?: string[]; unpin?: string[] }
  | {
      kind: 'set_stock_research_role'
      projectPath: string
      sessionId: string
      code?: string
      scope: StockRoleScope
      role: StockRole | null
    }
  | {
      kind: 'save_stock_trade_plan'
      projectPath: string
      code?: string
      clear?: boolean
      plan?: StockTradePlanInput
    }

export type AshareToolAnswer = { ok: true; data: unknown } | { ok: false; error: string }

export interface AshareStocksChangeEvent {
  kind: 'archive' | 'hot-sectors' | 'role' | 'plan'
  summary: string
  addedPaths?: string[]
  undoId?: string
}

export function stockSessionKey(raw: unknown): string {
  if (
    typeof raw !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,199}$/.test(raw) ||
    Object.hasOwn(Object.prototype, raw)
  ) {
    throw new Error('Invalid stock session ID')
  }
  return raw
}

function toolCode(raw: unknown): string {
  const parsed = parseStockCode(raw)
  if (!parsed || raw !== parsed.code) throw new Error('Expected a six-digit stock code')
  return parsed.code
}

function stockFilters(record: Record<string, unknown>) {
  const { status, sector } = record
  if (status !== undefined && !isStockStatus(status)) throw new Error('Invalid stock status')
  const name = normalizeSectorName(sector)
  if (sector !== undefined && !name) throw new Error('Invalid stock sector')
  return { ...(status ? { status } : {}), ...(name ? { sector: name } : {}) }
}

export function validateAshareToolCall(raw: unknown): AshareToolCall {
  const record = recordOf(raw)
  const { kind, code, projectPath } = record
  switch (kind) {
    case 'read_stock_archives':
      recordOf(raw, ['kind', 'code', 'sector', 'status'])
      return {
        kind,
        ...(code === undefined ? {} : { code: toolCode(code) }),
        ...stockFilters(record),
      }
    case 'upsert_stock_archives': {
      recordOf(raw, ['kind', 'items', 'pinSectors'])
      if (
        !Array.isArray(record.items) ||
        !record.items.length ||
        record.items.length > MAX_STOCK_UPSERT_ITEMS
      )
        throw new Error('Expected 1 to 20 stock items')
      const items = Array.from(record.items, (item) => {
        const entry = recordOf(item, ['code', 'name', 'sector', 'concepts', 'status', 'note'])
        const name = textOf(entry.name, 60)
        if (entry.name !== undefined && !name) throw new Error('Invalid stock name')
        return {
          code: toolCode(entry.code),
          ...stockFilters(entry),
          ...(name ? { name } : {}),
          ...(entry.concepts !== undefined ? { concepts: parseStockConcepts(entry.concepts) } : {}),
          ...(entry.note !== undefined ? { note: textOf(entry.note, 300) } : {}),
        }
      })
      return {
        kind,
        items,
        ...(record.pinSectors !== undefined
          ? { pinSectors: parseSectorNames(record.pinSectors) }
          : {}),
      }
    }
    case 'set_hot_sectors': {
      recordOf(raw, ['kind', 'pin', 'unpin'])
      const pin = record.pin === undefined ? [] : parseSectorNames(record.pin)
      const unpin = record.unpin === undefined ? [] : parseSectorNames(record.unpin)
      if ((!pin.length && !unpin.length) || pin.some((sector) => unpin.includes(sector)))
        throw new Error('Expected distinct sectors to pin or unpin')
      return { kind, pin, unpin }
    }
    case 'set_stock_research_role':
    case 'save_stock_trade_plan': {
      if (
        typeof projectPath !== 'string' ||
        projectPath.length > 4096 ||
        projectPath.includes('\0')
      )
        throw new Error('Invalid stock project path')
      const target =
        code === undefined
          ? {}
          : { code: kind === 'save_stock_trade_plan' && code === 'MARKET' ? code : toolCode(code) }
      if (kind === 'set_stock_research_role') {
        recordOf(raw, ['kind', 'projectPath', 'sessionId', 'code', 'scope', 'role'])
        const { scope, role } = record
        if (scope !== 'stock' && scope !== 'session' && scope !== 'both')
          throw new Error('Invalid role scope')
        return {
          kind,
          projectPath,
          ...target,
          sessionId: stockSessionKey(record.sessionId),
          scope,
          role: role === null ? null : parseStockRole(role),
        }
      }
      recordOf(raw, ['kind', 'projectPath', 'code', 'clear', 'plan'])
      const { clear, plan } = record
      if (clear === true && plan === undefined) return { kind, projectPath, ...target, clear }
      if (clear !== undefined && clear !== false) throw new Error('Invalid plan action')
      if (plan === undefined) {
        throw new Error(
          'Expected plan object ({ tradeDate, buyTrigger, stopLossTrigger, ... }) or clear: true',
        )
      }
      parseStockTradePlanInput(plan)
      return { kind, projectPath, ...target, plan: plan as StockTradePlanInput }
    }
    default:
      throw new Error('Unknown A-share tool')
  }
}

export interface CreateStockProjectResult {
  reused?: boolean
  path: string
  meta: StockProjectMeta
}

export interface SessionDateMeta {
  tradeDate: string
  phase?: StockSessionPhase
}

export interface StocksRootInfo {
  rootPath: string
  isDefault: boolean
}

export interface DiscoveredStockProject {
  path: string
  meta: StockProjectMeta
}

export interface ChooseStocksRootResult {
  rootPath: string
  discovered: DiscoveredStockProject[]
}

export interface StockChatTurn {
  role: 'user' | 'agent'
  markdown: string
  at?: number
}

export interface SyncStockChatInput {
  projectPath: string
  sessionId: string
  title: string
  tradeDate: string
  phase?: StockSessionPhase
  agentName?: string
  turns: StockChatTurn[]
}

export interface StockLookupResult {
  code: string
  exchange: StockExchange
  symbol: string
  name: string
}

export function isStockStatus(value: unknown): value is StockStatus {
  return typeof value === 'string' && (STOCK_STATUSES as readonly string[]).includes(value)
}

export function isStockSessionPhase(value: unknown): value is StockSessionPhase {
  return typeof value === 'string' && (STOCK_SESSION_PHASES as readonly string[]).includes(value)
}

export function inferStockExchange(code: string): StockExchange | null {
  if (!/^\d{6}$/.test(code)) return null
  if (/^[65]/.test(code)) return 'SH'
  if (/^[031]/.test(code)) return 'SZ'
  if (/^(?:[48]|92)/.test(code)) return 'BJ'
  return null
}

export function parseStockCode(raw: unknown): Omit<StockLookupResult, 'name'> | null {
  if (typeof raw !== 'string') return null
  const match = /^(\d{6})(?:\.(SH|SZ|BJ))?$/.exec(raw.trim().toUpperCase())
  if (!match) return null
  const code = match[1]!
  const exchange = inferStockExchange(code)
  if (!exchange || (match[2] && match[2] !== exchange)) return null
  return { code, exchange, symbol: `${code}.${exchange}` }
}

export function isValidTradeDate(value: unknown): value is string {
  if (typeof value !== 'string' || !MARKET_DATE_RE.test(value)) return false
  if (value < '1990-01-01' || value > '2099-12-31') return false
  const epoch = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === value
}

function beijingDate(now: Date): Date {
  return new Date(now.getTime() + 8 * 3_600_000)
}

export function todayTradeDate(now: Date = new Date()): string {
  return beijingDate(now).toISOString().slice(0, 10)
}

export function tradeDateFromEpoch(epochMs: number): string {
  return todayTradeDate(new Date(epochMs))
}

export function formatShortTradeDate(tradeDate: string, now: Date = new Date()): string {
  if (!isValidTradeDate(tradeDate)) return tradeDate
  return tradeDate.startsWith(`${beijingDate(now).getUTCFullYear()}-`)
    ? tradeDate.slice(5)
    : tradeDate.slice(2)
}

export function inferBeijingSessionPhase(now: Date = new Date()): StockSessionPhase {
  const date = beijingDate(now)
  if (date.getUTCDay() === 0 || date.getUTCDay() === 6) return 'post'
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes()
  if (minutes < 9 * 60 + 30) return 'pre'
  return minutes < 15 * 60 ? 'intraday' : 'post'
}

export function nextTradeDate(now: Date = new Date()): string {
  const date = beijingDate(now)
  if (date.getUTCHours() >= 15 || date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    do {
      date.setUTCDate(date.getUTCDate() + 1)
    } while (date.getUTCDay() === 0 || date.getUTCDay() === 6)
  }
  return date.toISOString().slice(0, 10)
}

export function compareStockProjects(
  a: { meta: StockProjectMeta },
  b: { meta: StockProjectMeta },
): number {
  if (a.meta.kind !== b.meta.kind) return a.meta.kind === 'market' ? -1 : 1
  return (
    STOCK_STATUS_ORDER[a.meta.status] - STOCK_STATUS_ORDER[b.meta.status] ||
    a.meta.code.localeCompare(b.meta.code)
  )
}
