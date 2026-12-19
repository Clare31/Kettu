import { create } from 'zustand'
import type { SessionSummary } from '@shared/agent-host'
import {
  inferBeijingSessionPhase,
  isStockSessionPhase,
  isValidTradeDate,
  MAX_STOCK_CONCEPTS,
  todayTradeDate,
  tradeDateFromEpoch,
  type AshareStocksChangeEvent,
  type ChooseStocksRootResult,
  type CreateStockProjectInput,
  type CreateStockProjectResult,
  type SessionDateMeta,
  type StockLookupResult,
  type StockProjectMeta,
  type StocksRootInfo,
  type StockThesis,
  type StockThesisInput,
  type StockTradePlan,
  type StockTradePlanInput,
  type UpdateStockProjectPatch,
} from '@shared/ashare-stocks'
import { toast } from '@renderer/components/ui/toast'
import { errorMessage, host } from '@renderer/lib/host'
import { hostOfPath } from '@renderer/lib/host-paths'
import { i18n } from '@renderer/lib/i18n'
import { readJson, writeJson } from '@renderer/lib/storage'
import { useProjectsStore } from './projects'

const SESSION_DATES_KEY = 'kettu:stock-session-dates:v1'
const COLLAPSED_SECTORS_KEY = 'kettu:stock-collapsed-sectors:v1'
let refreshVersion = 0
let initializing: Promise<void> | null = null
let pinQueue = Promise.resolve()

function queuePinUpdate(run: () => Promise<void>): Promise<void> {
  const next = pinQueue.then(run)
  pinQueue = next.catch(() => {})
  return next
}

async function readSectors() {
  const api = window.kettu.ashareStocks
  const [pinnedSectors, customSectors] = await Promise.all([
    api.getPinnedSectors(),
    api.getCustomSectors(),
  ])
  return { pinnedSectors, customSectors }
}

type AddSectorMode = 'hot' | 'regular'

interface StocksStore {
  rootInfo: StocksRootInfo | null
  loaded: boolean
  error: string | null
  metaByPath: Record<string, StockProjectMeta>
  planByPath: Record<string, StockTradePlan>
  thesisByPath: Record<string, StockThesis>
  pinnedSectors: string[]
  customSectors: string[]
  sessionDates: Record<string, SessionDateMeta>
  collapsedSectors: Record<string, boolean>
  closedExpanded: boolean
  addDialogOpen: boolean
  addDefaultSector: string | null
  addSectorDialogMode: AddSectorMode | null
  editingPath: string | null
  planDialogPath: string | null
  thesisDialogPath: string | null
  initStocks(): Promise<void>
  refreshForProjects(paths: string[]): Promise<void>
  createStock(input: CreateStockProjectInput): Promise<CreateStockProjectResult>
  deleteStock(path: string): Promise<void>
  updateStock(path: string, patch: UpdateStockProjectPatch): Promise<StockProjectMeta>
  switchStockSector(path: string, nextSector: string): Promise<StockProjectMeta>
  savePlan(path: string, input: StockTradePlanInput): Promise<StockTradePlan>
  deletePlan(path: string): Promise<void>
  saveThesis(path: string, input: StockThesisInput): Promise<StockThesis>
  deleteThesis(path: string): Promise<void>
  lookupCode(code: string): Promise<StockLookupResult | null>
  chooseRoot(): Promise<ChooseStocksRootResult | null>
  setSessionDate(id: string, meta: SessionDateMeta): void
  hydrateSessionDate(id: string, meta: SessionDateMeta): void
  ensureSessionDate(id: string, createdAt?: number): void
  openAddDialog(defaultSector?: string): void
  openEditDialog(path: string): void
  closeStockDialog(): void
  openAddSectorDialog(mode: AddSectorMode): void
  closeAddSectorDialog(): void
  addSector(sector: string, mode: AddSectorMode): Promise<void>
  removeEmptySector(sector: string): Promise<void>
  openPlanDialog(path: string): void
  closePlanDialog(): void
  openThesisDialog(path: string): void
  closeThesisDialog(): void
  toggleSectorCollapsed(sectorKey: string): void
  toggleSectorPinned(sector: string): Promise<void>
  undoRole(undoId: string): Promise<void>
  undoPlan(undoId: string): Promise<void>
  undoThesis(undoId: string): Promise<void>
  applyExternalChange(event: AshareStocksChangeEvent): Promise<void>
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

async function registerProjects(paths: readonly string[]): Promise<void> {
  for (const path of paths) {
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
  thesisByPath: {},
  pinnedSectors: [],
  customSectors: [],
  sessionDates: savedSessionDates(),
  collapsedSectors: savedCollapsedSectors(),
  closedExpanded: false,
  addDialogOpen: false,
  addDefaultSector: null,
  addSectorDialogMode: null,
  editingPath: null,
  planDialogPath: null,
  thesisDialogPath: null,
  initStocks() {
    if (initializing) return initializing
    initializing = (async () => {
      try {
        const api = window.kettu.ashareStocks
        const [rootInfo] = await Promise.all([
          api.getRoot(),
          queuePinUpdate(async () => set(await readSectors())),
        ])
        set({ rootInfo, error: null })
        const market = await api.ensureMarket()
        const discovered = await api.scanRoot()
        await registerProjects([market, ...discovered].map(({ path }) => path))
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
        Promise.all([
          api.readMetaBatch(chunk),
          api.readPlanBatch(chunk),
          api.readThesisBatch(chunk),
        ]),
      ),
    )
    if (version !== refreshVersion) return
    set({
      metaByPath: Object.assign({}, ...results.map(([meta]) => meta)),
      planByPath: Object.assign({}, ...results.map(([, plans]) => plans)),
      thesisByPath: Object.assign({}, ...results.map(([, , theses]) => theses)),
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
  async deleteStock(path) {
    await window.kettu.ashareStocks.delete(path)
    ++refreshVersion
    set((state) => {
      const metaByPath = { ...state.metaByPath }
      const planByPath = { ...state.planByPath }
      const thesisByPath = { ...state.thesisByPath }
      delete metaByPath[path]
      delete planByPath[path]
      delete thesisByPath[path]
      return {
        metaByPath,
        planByPath,
        thesisByPath,
        editingPath: state.editingPath === path ? null : state.editingPath,
        planDialogPath: state.planDialogPath === path ? null : state.planDialogPath,
        thesisDialogPath: state.thesisDialogPath === path ? null : state.thesisDialogPath,
      }
    })
  },
  async updateStock(path, patch) {
    const meta = await window.kettu.ashareStocks.updateMeta(path, patch)
    ++refreshVersion
    set((state) => ({ metaByPath: { ...state.metaByPath, [path]: meta } }))
    return meta
  },
  switchStockSector(path, nextSector) {
    const meta = get().metaByPath[path]
    const currentSector = meta ? stockSectorKey(meta) : ''
    const concepts = stockConceptsForSector(meta?.concepts ?? [], nextSector.trim(), currentSector)
    return get().updateStock(path, { sector: nextSector, concepts })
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
  async saveThesis(path, input) {
    const thesis = await window.kettu.ashareStocks.writeThesis(path, input)
    ++refreshVersion
    set((state) => ({ thesisByPath: { ...state.thesisByPath, [path]: thesis } }))
    return thesis
  },
  async deleteThesis(path) {
    await window.kettu.ashareStocks.deleteThesis(path)
    ++refreshVersion
    set((state) => {
      const thesisByPath = { ...state.thesisByPath }
      delete thesisByPath[path]
      return { thesisByPath }
    })
  },
  async chooseRoot() {
    const result = await window.kettu.ashareStocks.chooseRoot()
    if (!result) return null
    set({ rootInfo: { rootPath: result.rootPath, isDefault: false } })
    const market = await window.kettu.ashareStocks.ensureMarket()
    await registerProjects([market, ...result.discovered].map(({ path }) => path))
    await get().refreshForProjects(localPaths())
    return result
  },
  setSessionDate(id, meta) {
    if (
      !isValidTradeDate(meta.tradeDate) ||
      (meta.phase !== undefined && !isStockSessionPhase(meta.phase))
    )
      return
    const cleaned: SessionDateMeta = {
      tradeDate: meta.tradeDate,
      ...(meta.phase !== undefined ? { phase: meta.phase } : {}),
    }
    const sessionDates = { ...get().sessionDates, [id]: cleaned }
    writeJson(SESSION_DATES_KEY, sessionDates)
    set({ sessionDates })
    void host('sessions.setStockSessionDate', { sessionId: id, meta: cleaned }).catch(() => {})
  },
  hydrateSessionDate(id, meta) {
    if (
      !isValidTradeDate(meta.tradeDate) ||
      (meta.phase !== undefined && !isStockSessionPhase(meta.phase))
    )
      return
    const existing = get().sessionDates[id]
    if (existing?.tradeDate === meta.tradeDate && existing?.phase === meta.phase) return
    const cleaned: SessionDateMeta = {
      tradeDate: meta.tradeDate,
      ...(meta.phase !== undefined ? { phase: meta.phase } : {}),
    }
    const sessionDates = { ...get().sessionDates, [id]: cleaned }
    writeJson(SESSION_DATES_KEY, sessionDates)
    set({ sessionDates })
  },
  ensureSessionDate(id, createdAt) {
    const existing = get().sessionDates[id]
    if (existing?.phase) return
    const now = createdAt !== undefined ? new Date(createdAt) : new Date()
    get().hydrateSessionDate(id, {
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
  openAddSectorDialog: (mode) => set({ addSectorDialogMode: mode }),
  closeAddSectorDialog: () => set({ addSectorDialogMode: null }),
  addSector(sector, mode) {
    return queuePinUpdate(async () => {
      const api = window.kettu.ashareStocks
      if (mode === 'hot') set({ pinnedSectors: await api.setSectorPinned(sector, true) })
      else set({ customSectors: await api.addCustomSector(sector) })
    })
  },
  removeEmptySector(sector) {
    return queuePinUpdate(async () => {
      const { pinnedSectors, customSectors } = get()
      const api = window.kettu.ashareStocks
      try {
        if (customSectors.includes(sector))
          set({ customSectors: await api.removeCustomSector(sector) })
        if (pinnedSectors.includes(sector))
          set({ pinnedSectors: await api.setSectorPinned(sector, false) })
      } catch (error) {
        toast(i18n.t('sidebar:stock.removeSectorFailed'), undefined, {
          tone: 'warning',
          description: errorMessage(error),
        })
      }
    })
  },
  openPlanDialog: (path) => set({ planDialogPath: path }),
  closePlanDialog: () => set({ planDialogPath: null }),
  openThesisDialog: (path) => set({ thesisDialogPath: path }),
  closeThesisDialog: () => set({ thesisDialogPath: null }),
  toggleSectorCollapsed(sectorKey) {
    const collapsedSectors = { ...get().collapsedSectors, [sectorKey]: true }
    if (Object.hasOwn(get().collapsedSectors, sectorKey)) delete collapsedSectors[sectorKey]
    writeJson(COLLAPSED_SECTORS_KEY, collapsedSectors)
    set({ collapsedSectors })
  },
  toggleSectorPinned(sector) {
    return queuePinUpdate(async () => {
      const { pinnedSectors } = get()
      const nextPinned = !pinnedSectors.includes(sector)
      set({
        pinnedSectors: nextPinned
          ? [...pinnedSectors, sector]
          : pinnedSectors.filter((name) => name !== sector),
      })
      try {
        const persisted = await window.kettu.ashareStocks.setSectorPinned(sector, nextPinned)
        set({ pinnedSectors: persisted })
      } catch (error) {
        set({ pinnedSectors })
        toast(i18n.t('sidebar:stock.pinFailed'), undefined, {
          tone: 'warning',
          description: errorMessage(error),
        })
      }
    })
  },
  undoRole: (id) => undoStockChange('role', id),
  undoPlan: (id) => undoStockChange('plan', id),
  undoThesis: (id) => undoStockChange('thesis', id),
  async applyExternalChange({ addedPaths, summary, undoId, undoKind = 'role' }) {
    if (addedPaths?.length) await registerProjects(addedPaths)
    const refreshed = await Promise.allSettled([
      queuePinUpdate(async () => set(await readSectors())),
      get().refreshForProjects(localPaths()),
    ])
    toast(
      summary,
      undoId
        ? {
            label: i18n.t('sidebar:stock.undo'),
            onClick: () => void get()[undoMethods[undoKind]](undoId),
          }
        : undefined,
    )
    const failed = refreshed.find((result) => result.status === 'rejected')
    if (failed) set({ error: errorMessage(failed.reason) })
  },
  toggleClosedExpanded: () => set((state) => ({ closedExpanded: !state.closedExpanded })),
}))

const undoMethods = { role: 'undoRole', plan: 'undoPlan', thesis: 'undoThesis' } as const
const undoMessages = {
  role: { failed: 'sidebar:stock.undoFailed', success: 'sidebar:stock.roleUndone' },
  plan: { failed: 'sidebar:stock.planUndoFailed', success: 'sidebar:stock.planUndone' },
  thesis: { failed: 'sidebar:stock.thesisUndoFailed', success: 'sidebar:stock.thesisUndone' },
} as const

async function undoStockChange(kind: keyof typeof undoMethods, id: string): Promise<void> {
  const { failed, success } = undoMessages[kind]
  try {
    await window.kettu.ashareStocks[undoMethods[kind]](id)
  } catch (error) {
    toast(i18n.t(failed), undefined, { tone: 'warning', description: errorMessage(error) })
    return
  }
  await useStocksStore
    .getState()
    .refreshForProjects(localPaths())
    .catch((error: unknown) => {
      useStocksStore.setState({ error: errorMessage(error) })
    })
  toast(i18n.t(success))
}

export function stockDisplayName(meta: StockProjectMeta): string {
  return meta.name
}

export function stockSectorKey(meta: StockProjectMeta): string {
  return (meta.currentRole?.theme || meta.sector || '').trim()
}

export function stockConceptsForSector(
  concepts: readonly string[],
  sector: string,
  previousSector: string,
): string[] {
  const candidates = previousSector ? [previousSector, ...concepts] : concepts
  return [...new Set(candidates.filter((concept) => concept !== sector))].slice(
    0,
    MAX_STOCK_CONCEPTS,
  )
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
