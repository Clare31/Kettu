export const MARKET_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const STOCK_META_FILE = '.kettu-stock.json'
export const STOCK_PLAN_FILE = 'plan-latest.json'
export const STOCK_STATUSES = ['holding', 'watching', 'tracking', 'closed'] as const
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

function recordOf(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid record')
  return raw as Record<string, unknown>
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

const PLAN_TEXT_LIMITS = {
  buyTrigger: 400,
  stopLossTrigger: 400,
  supportLevel: 80,
  resistanceLevel: 80,
  positionLimit: 80,
  invalidation: 400,
  notes: 1_500,
} as const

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
  note?: string
}

export interface UpdateStockProjectPatch {
  name?: string
  status?: StockStatus
  createdDate?: string
  sector?: string
  note?: string
}

export interface CreateStockProjectResult {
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
