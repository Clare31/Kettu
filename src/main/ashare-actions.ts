import {
  validateAshareToolCall,
  type AshareStocksChangeEvent,
  type AshareToolAnswer,
  type AshareToolCall,
  type DiscoveredStockProject,
  type StockTradePlan,
} from '@shared/ashare-stocks'
import {
  deleteStockPlan,
  ensureMarketWorkspace,
  getCustomSectors,
  getPinnedSectors,
  getStocksRoot,
  readStockMeta,
  readStockPlanBatch,
  scanStocksRoot,
  updatePinnedSectors,
  updateStockRole,
  upsertStockArchive,
  writeStockPlan,
} from './ashare-stocks'

async function targetOf(rootPath: string, projectPath: string, code?: string) {
  if (code === 'MARKET') return ensureMarketWorkspace(rootPath)
  if (code) {
    const found = (await scanStocksRoot(rootPath)).find(({ meta }) => meta.code === code)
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
  const market = await ensureMarketWorkspace(rootPath)
  const stocks = (await scanStocksRoot(rootPath)).filter(
    ({ meta }) =>
      meta.kind === 'stock' &&
      (!call.code || meta.code === call.code) &&
      (!call.sector ||
        meta.sector === call.sector ||
        meta.currentRole?.theme === call.sector ||
        meta.concepts?.includes(call.sector)) &&
      (!call.status || meta.status === call.status),
  )
  const paths = [market.path, ...stocks.map(({ path }) => path)]
  const plans: Record<string, StockTradePlan> = {}
  for (let i = 0; i < paths.length; i += 500) {
    Object.assign(plans, await readStockPlanBatch(paths.slice(i, i + 500)))
  }
  const summary = ({ path, meta }: DiscoveredStockProject) => ({
    path,
    code: meta.code,
    name: meta.name,
    status: meta.status,
    sector: meta.sector ?? null,
    note: meta.note ?? null,
    currentRole: meta.currentRole ?? null,
    tradePlan: plans[path] ?? null,
  })
  return {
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
      broadcast({ kind: 'role', summary, undoId })
      return { ok: true, data: { code: meta.code, scope: call.scope, role: call.role } }
    }
    if (call.clear) await deleteStockPlan(path)
    const tradePlan = call.clear ? null : await writeStockPlan(path, call.plan)
    const summary = tradePlan
      ? `已保存${meta.name}交易计划（${tradePlan.tradeDate}）`
      : `已清除${meta.name}交易计划`
    broadcast({ kind: 'plan', summary })
    return { ok: true, data: { code: meta.code, tradePlan } }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
