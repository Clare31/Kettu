import {
  formatStockThesisSummary,
  planDateLabel,
  validateAshareToolCall,
  type AshareStocksChangeEvent,
  type AshareToolAnswer,
  type AshareToolCall,
  type DiscoveredStockProject,
  type StockTradePlan,
  type StockThesis,
} from '@shared/ashare-stocks'
import {
  clearStockPlanWithUndo,
  clearStockThesisWithUndo,
  ensureMarketWorkspace,
  findStockArchive,
  getCustomSectors,
  getPinnedSectors,
  getStocksRoot,
  readStockMeta,
  readStockPlanBatch,
  readStockThesisBatch,
  saveStockPlanWithUndo,
  saveStockThesisWithUndo,
  scanStocksRoot,
  updatePinnedSectors,
  updateStockRole,
  upsertStockArchive,
} from './ashare-stocks'

async function targetOf(rootPath: string, projectPath: string, code?: string) {
  if (code === 'MARKET') return ensureMarketWorkspace(rootPath)
  if (code) {
    const found = await findStockArchive(rootPath, code)
    if (!found) throw new Error(`Stock archive ${code} not found`)
    return found
  }
  const meta = await readStockMeta(projectPath)
  if (!meta) throw new Error('A valid stock or market workspace is required')
  return { path: projectPath, meta }
}

async function readArchives(
  rootPath: string,
  userDataDir: string,
  call: Extract<AshareToolCall, { kind: 'read_stock_archives' }>,
) {
  const matches = (await scanStocksRoot(rootPath)).filter(
    ({ meta }) =>
      meta.kind === 'stock' &&
      (!call.code || meta.code === call.code) &&
      (!call.sector ||
        meta.sector === call.sector ||
        meta.currentRole?.theme === call.sector ||
        meta.concepts?.includes(call.sector)) &&
      (!call.status || meta.status === call.status),
  )
  const offset = call.offset ?? 0
  const limit = call.limit ?? (call.view === 'compact' ? 30 : matches.length)
  const stocks = matches.slice(offset, offset + limit)
  const end = offset + stocks.length
  const page = { total: matches.length, offset, nextOffset: end < matches.length ? end : null }
  if (call.view === 'compact')
    return {
      ...page,
      stocks: stocks.map(({ meta }) => ({
        code: meta.code,
        name: meta.name,
        status: meta.status,
        sector: meta.sector ?? null,
        currentRole: meta.currentRole ?? null,
      })),
    }
  const market = await ensureMarketWorkspace(rootPath)
  const paths = [market.path, ...stocks.map(({ path }) => path)]
  const plans: Record<string, StockTradePlan> = {}
  const theses: Record<string, StockThesis> = {}
  for (let i = 0; i < paths.length; i += 500) {
    const batch = paths.slice(i, i + 500)
    const [planBatch, thesisBatch] = await Promise.all([
      readStockPlanBatch(batch),
      readStockThesisBatch(batch),
    ])
    Object.assign(plans, planBatch)
    Object.assign(theses, thesisBatch)
  }
  const now = new Date()
  const summary = ({ path, meta }: DiscoveredStockProject) => ({
    path,
    code: meta.code,
    name: meta.name,
    status: meta.status,
    sector: meta.sector ?? null,
    note: meta.note ?? null,
    currentRole: meta.currentRole ?? null,
    tradePlan: plans[path] ?? null,
    planStatus: plans[path] ? planDateLabel(plans[path].tradeDate, now) : null,
    ...((call.includeNote || call.view === 'full') && meta.code === call.code
      ? { thesis: theses[path] ?? null }
      : {}),
    thesisSummary: theses[path] ? formatStockThesisSummary(theses[path]) : null,
  })
  return {
    ...(call.limit !== undefined || call.offset !== undefined ? page : {}),
    market: summary(market),
    stocks: stocks.map((stock) => ({ ...summary(stock), concepts: stock.meta.concepts ?? [] })),
    pinnedSectors: await getPinnedSectors(userDataDir),
    customSectors: await getCustomSectors(userDataDir),
  }
}

export async function runAshareToolCall({
  userDataDir,
  documentsDir,
  call: raw,
  broadcast,
}: {
  userDataDir: string
  documentsDir: string
  call: AshareToolCall
  broadcast: (event: AshareStocksChangeEvent) => void
}): Promise<AshareToolAnswer> {
  try {
    const call = validateAshareToolCall(raw)
    if (call.kind === 'set_hot_sectors') {
      const { pin = [], unpin = [] } = call
      const pinnedSectors = await updatePinnedSectors(userDataDir, { pin, unpin })
      const summary = [
        pin.length && `已置顶热门板块：${pin.join('、')}`,
        unpin.length && `已取消置顶：${unpin.join('、')}`,
      ]
        .filter(Boolean)
        .join('，')
      broadcast({ kind: 'hot-sectors', summary })
      return { ok: true, data: { pinnedSectors } }
    }
    const { rootPath } = await getStocksRoot(userDataDir, documentsDir)
    if (call.kind === 'read_stock_archives') {
      return { ok: true, data: await readArchives(rootPath, userDataDir, call) }
    }
    if (call.kind === 'upsert_stock_archives') {
      const items = []
      const addedPaths: string[] = []
      try {
        for (const item of call.items) {
          const { path, meta, created } = await upsertStockArchive(rootPath, item)
          if (created) addedPaths.push(path)
          items.push({ code: meta.code, name: meta.name, path, created })
        }
        const pinnedSectors = call.pinSectors?.length
          ? await updatePinnedSectors(userDataDir, { pin: call.pinSectors })
          : await getPinnedSectors(userDataDir)
        return { ok: true, data: { items, pinnedSectors } }
      } finally {
        if (items.length) {
          const summary = `已更新短线档案（新增 ${addedPaths.length} 只，更新 ${items.length - addedPaths.length} 只）`
          broadcast({ kind: 'archive', summary, addedPaths })
        }
      }
    }
    const { path, meta } = await targetOf(rootPath, call.projectPath, call.code)
    if (call.kind === 'set_stock_research_role') {
      const { undoId } = await updateStockRole(path, call.role, call.scope, call.sessionId)
      const summary = call.role
        ? `已更新${meta.name}身位：${call.role.role}`
        : `已清除${meta.name}身位`
      broadcast({ kind: 'role', summary, undoId, undoKind: 'role' })
      return {
        ok: true,
        data: { code: meta.code, scope: call.scope, role: call.role, undoId, undoKind: 'role' },
      }
    }
    if (call.kind === 'save_stock_research_note') {
      const { thesis, undoId } = call.clear
        ? await clearStockThesisWithUndo(path)
        : await saveStockThesisWithUndo(path, call.note, 'agent')
      const summary = thesis ? `已保存${meta.name}长期研究笔记` : `已清除${meta.name}长期研究笔记`
      broadcast({ kind: 'thesis', summary, undoId, undoKind: 'thesis' })
      return {
        ok: true,
        data: {
          code: meta.code,
          thesisSummary: thesis && formatStockThesisSummary(thesis),
          undoId,
          undoKind: 'thesis',
        },
      }
    }
    const { plan: tradePlan, undoId } = call.clear
      ? await clearStockPlanWithUndo(path)
      : await saveStockPlanWithUndo(path, call.plan)
    const summary = tradePlan
      ? `已保存${meta.name}交易计划（${tradePlan.tradeDate}）`
      : `已清除${meta.name}交易计划`
    broadcast({ kind: 'plan', summary, undoId, undoKind: 'plan' })
    return {
      ok: true,
      data: {
        code: meta.code,
        tradePlan,
        planStatus: tradePlan ? planDateLabel(tradePlan.tradeDate, new Date()) : null,
        undoId,
        undoKind: 'plan',
      },
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
