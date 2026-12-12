import { create } from 'zustand'
import type { SessionSummary } from '@shared/agent-host'
import {
  inferBeijingSessionPhase,
  isStockSessionPhase,
  isValidTradeDate,
  todayTradeDate,
  tradeDateFromEpoch,
  type ChooseStocksRootResult,
  type CreateStockProjectInput,
  type CreateStockProjectResult,
  type DiscoveredStockProject,
  type SessionDateMeta,
  type StockLookupResult,
  type StockProjectMeta,
  type StocksRootInfo,
  type StockTradePlan,
  type StockTradePlanInput,
  type UpdateStockProjectPatch,
} from '@shared/ashare-stocks'
import { errorMessage } from '@renderer/lib/host'
import { hostOfPath } from '@renderer/lib/host-paths'
import { readJson, writeJson } from '@renderer/lib/storage'
import { useProjectsStore } from './projects'

const SESSION_DATES_KEY = 'kettu:stock-session-dates:v1'
const COLLAPSED_SECTORS_KEY = 'kettu:stock-collapsed-sectors:v1'
let refreshVersion = 0
let initializing: Promise<void> | null = null

interface StocksStore {
  rootInfo: StocksRootInfo | null
  loaded: boolean
  error: string | null
  metaByPath: Record<string, StockProjectMeta>
  planByPath: Record<string, StockTradePlan>
  sessionDates: Record<string, SessionDateMeta>
  collapsedSectors: Record<string, boolean>
  closedExpanded: boolean
  addDialogOpen: boolean
  addDefaultSector: string | null
  editingPath: string | null
  planDialogPath: string | null
  initStocks(): Promise<void>
  refreshForProjects(paths: string[]): Promise<void>
  createStock(input: CreateStockProjectInput): Promise<CreateStockProjectResult>
  updateStock(path: string, patch: UpdateStockProjectPatch): Promise<StockProjectMeta>
  savePlan(path: string, input: StockTradePlanInput): Promise<StockTradePlan>
  deletePlan(path: string): Promise<void>
  lookupCode(code: string): Promise<StockLookupResult | null>
  chooseRoot(): Promise<ChooseStocksRootResult | null>
  setSessionDate(id: string, meta: SessionDateMeta): void
  ensureSessionDate(id: string, createdAt?: number): void
  openAddDialog(defaultSector?: string): void
  openEditDialog(path: string): void
  closeStockDialog(): void
  openPlanDialog(path: string): void
  closePlanDialog(): void
  toggleSectorCollapsed(sectorKey: string): void
  toggleClosedExpanded(): void
}

function savedSessionDates(): Record<string, SessionDateMeta> {
  const raw = readJson<unknown>(SESSION_DATES_KEY, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([id, value]) => {
      if (!value || typeof value !== 'object') return []
      const meta = value as SessionDateMeta
      if (
        !isValidTradeDate(meta.tradeDate) ||
        (meta.phase !== undefined && !isStockSessionPhase(meta.phase))
      )
        return []
      return [[id, { tradeDate: meta.tradeDate, ...(meta.phase ? { phase: meta.phase } : {}) }]]
    }),
  )
}

function savedCollapsedSectors(): Record<string, boolean> {
  const raw = readJson<unknown>(COLLAPSED_SECTORS_KEY, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) => (value === true ? [[key, true]] : [])),
  )
}

async function registerProjects(discovered: readonly DiscoveredStockProject[]): Promise<void> {
  for (const { path } of discovered) {
    if (useProjectsStore.getState().projects.some((project) => project.path === path)) continue
    await useProjectsStore
      .getState()
      .add(path)
      .catch(() => {})
  }
}

function localPaths(): string[] {
  return useProjectsStore
    .getState()
    .projects.filter((project) => hostOfPath(project.path) === null)
    .map((project) => project.path)
}

export const useStocksStore = create<StocksStore>()((set, get) => ({
  rootInfo: null,
  loaded: false,
  error: null,
  metaByPath: {},
  planByPath: {},
  sessionDates: savedSessionDates(),
  collapsedSectors: savedCollapsedSectors(),
  closedExpanded: false,
  addDialogOpen: false,
  addDefaultSector: null,
  editingPath: null,
  planDialogPath: null,
  initStocks() {
    if (initializing) return initializing
    initializing = (async () => {
      try {
        const api = window.kettu.ashareStocks
        const rootInfo = await api.getRoot()
        set({ rootInfo, error: null })
        const market = await api.ensureMarket()
        const discovered = await api.scanRoot()
        await registerProjects([market, ...discovered])
        await get().refreshForProjects(localPaths())
      } catch (error) {
        set({ error: errorMessage(error) })
      } finally {
        set({ loaded: true })
        initializing = null
      }
    })()
    return initializing
  },
  async refreshForProjects(paths) {
    const version = ++refreshVersion
    const local = [...new Set(paths.filter((path) => hostOfPath(path) === null))]
    const api = window.kettu.ashareStocks
    const chunks = Array.from({ length: Math.ceil(local.length / 500) }, (_, index) =>
      local.slice(index * 500, (index + 1) * 500),
    )
    const results = await Promise.all(
      chunks.map(async (chunk) =>
        Promise.all([api.readMetaBatch(chunk), api.readPlanBatch(chunk)]),
      ),
    )
    if (version !== refreshVersion) return
    set({
      metaByPath: Object.assign({}, ...results.map(([meta]) => meta)),
      planByPath: Object.assign({}, ...results.map(([, plans]) => plans)),
      error: null,
    })
  },
  async createStock(input) {
    const result = await window.kettu.ashareStocks.create(input)
    await useProjectsStore.getState().add(result.path)
    ++refreshVersion
    set((state) => ({ metaByPath: { ...state.metaByPath, [result.path]: result.meta } }))
    return result
  },
  async updateStock(path, patch) {
    const meta = await window.kettu.ashareStocks.updateMeta(path, patch)
    ++refreshVersion
    set((state) => ({ metaByPath: { ...state.metaByPath, [path]: meta } }))
    return meta
  },
  async savePlan(path, input) {
    const plan = await window.kettu.ashareStocks.writePlan(path, input)
    ++refreshVersion
    set((state) => ({ planByPath: { ...state.planByPath, [path]: plan } }))
    return plan
  },
  async deletePlan(path) {
    await window.kettu.ashareStocks.deletePlan(path)
    ++refreshVersion
    set((state) => {
      const planByPath = { ...state.planByPath }
      delete planByPath[path]
      return { planByPath }
    })
  },
  lookupCode: (code) => window.kettu.ashareStocks.lookupCode(code),
  async chooseRoot() {
    const result = await window.kettu.ashareStocks.chooseRoot()
    if (!result) return null
    set({ rootInfo: { rootPath: result.rootPath, isDefault: false } })
    const market = await window.kettu.ashareStocks.ensureMarket()
    await registerProjects([market, ...result.discovered])
    await get().refreshForProjects(localPaths())
    return result
  },
  setSessionDate(id, meta) {
    if (
      !isValidTradeDate(meta.tradeDate) ||
      (meta.phase !== undefined && !isStockSessionPhase(meta.phase))
    )
      return
    const sessionDates = { ...get().sessionDates, [id]: meta }
    writeJson(SESSION_DATES_KEY, sessionDates)
    set({ sessionDates })
  },
  ensureSessionDate(id, createdAt) {
    const existing = get().sessionDates[id]
    if (existing?.phase) return
    const now = createdAt !== undefined ? new Date(createdAt) : new Date()
    get().setSessionDate(id, {
      tradeDate: existing?.tradeDate ?? todayTradeDate(now),
      phase: inferBeijingSessionPhase(now),
    })
  },
  openAddDialog: (defaultSector) =>
    set({
      addDialogOpen: true,
      addDefaultSector: defaultSector?.trim() || null,
      editingPath: null,
    }),
  openEditDialog: (path) =>
    set({ addDialogOpen: false, addDefaultSector: null, editingPath: path }),
  closeStockDialog: () => set({ addDialogOpen: false, addDefaultSector: null, editingPath: null }),
  openPlanDialog: (path) => set({ planDialogPath: path }),
  closePlanDialog: () => set({ planDialogPath: null }),
  toggleSectorCollapsed(sectorKey) {
    const collapsedSectors = { ...get().collapsedSectors }
    if (collapsedSectors[sectorKey]) delete collapsedSectors[sectorKey]
    else collapsedSectors[sectorKey] = true
    writeJson(COLLAPSED_SECTORS_KEY, collapsedSectors)
    set({ collapsedSectors })
  },
  toggleClosedExpanded: () => set((state) => ({ closedExpanded: !state.closedExpanded })),
}))

export function stockDisplayName(meta: StockProjectMeta): string {
  return meta.name
}

export function stockSectorKey(meta: StockProjectMeta): string {
  return (meta.currentRole?.theme || meta.sector || '').trim()
}

export function formatStockSessionTitle(rawTitle: string, meta: StockProjectMeta): string {
  let text = rawTitle.trim()
  text = text.replace(/^\[(?:\d{6}(?:\.(?:SH|SZ|BJ))?|MARKET|大盘(?:每日)?复盘)[^\]]*\]\s*/i, '')
  if (meta.kind === 'stock') {
    const codeRe = new RegExp(`\\b${meta.code}(?:\\.(?:SH|SZ|BJ))?\\b\\s*`, 'gi')
    text = text.replace(codeRe, '').trim()
  }
  text = text.replace(/^[|\-·:：\s]+/, '').trim()
  if (text) return text
  const sector = meta.currentRole?.theme || meta.sector
  return sector ? `${meta.name} · ${sector}` : meta.name
}

export function sessionTradeDate(
  dates: Record<string, SessionDateMeta>,
  summary: Pick<SessionSummary, 'id' | 'createdAt'>,
): string {
  return dates[summary.id]?.tradeDate ?? tradeDateFromEpoch(summary.createdAt)
}

export function sessionTradePhase(dates: Record<string, SessionDateMeta>, id: string) {
  return dates[id]?.phase ?? null
}
