import { randomUUID } from 'node:crypto'
import {
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import {
  compareStockProjects,
  isStockSessionPhase,
  isStockStatus,
  isValidTradeDate,
  MAX_CUSTOM_SECTORS,
  MAX_PINNED_SECTORS,
  normalizeSectorName,
  parseSectorNames,
  parseStockCode,
  parseStockConcepts,
  parseCreateStockProjectInput,
  parseStockProjectMeta,
  parseStockRole,
  parseAgentThesisPatch,
  parseStockThesis,
  parseStockThesisInput,
  parseStockTradePlan,
  parseStockTradePlanInput,
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  STOCK_RESEARCH_NOTE_FILE,
  STOCK_THESIS_FILE,
  stockSessionKey as sessionKey,
  todayTradeDate,
  type ChooseStocksRootResult,
  type CreateStockProjectInput,
  type CreateStockProjectResult,
  type DiscoveredStockProject,
  type StockChatTurn,
  type StockLookupResult,
  type StockProjectMeta,
  type StockRole,
  type StockRoleScope,
  type StocksRootInfo,
  type StockThesis,
  type StockTradePlan,
  type StockUpsertItemInput,
  type SyncStockChatInput,
  type UpdateStockProjectPatch,
} from '@shared/ashare-stocks'

const CONFIG_FILE = 'ashare-stocks-config.json'
export { parseCreateStockProjectInput, parseStockProjectMeta } from '@shared/ashare-stocks'
const mutations = new Map<string, Promise<unknown>>()

function recordOf(raw: unknown, keys?: readonly string[]): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid stock payload')
  const record = raw as Record<string, unknown>
  if (keys && Object.keys(record).some((key) => !keys.includes(key))) {
    throw new Error('Unexpected stock field')
  }
  return record
}

function cleanText(raw: unknown, limit: number, required = false): string {
  if (raw === undefined && !required) return ''
  if (
    typeof raw !== 'string' ||
    raw.length > limit ||
    Array.from(raw).some((char) => {
      const code = char.charCodeAt(0)
      return code < 32 || (code >= 127 && code <= 159)
    }) ||
    (required && !raw.trim())
  ) {
    throw new Error('Invalid stock text')
  }
  return raw.trim()
}

export function stockPathArg(raw: unknown): string {
  if (
    typeof raw !== 'string' ||
    !raw ||
    raw.length > 4_096 ||
    raw.includes('\0') ||
    !isAbsolute(raw)
  ) {
    throw new Error('A stock project path must be absolute')
  }
  return resolve(raw)
}

export function stockPathsArg(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length > 500) throw new Error('Expected at most 500 project paths')
  return raw.map(stockPathArg)
}

async function statIfExists(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

async function assertFile(path: string): Promise<boolean> {
  const stat = await statIfExists(path)
  if (stat && !stat.isFile()) throw new Error('Expected a regular stock file')
  return stat !== null
}

async function directory(path: string, create = false): Promise<string> {
  const safePath = stockPathArg(path)
  if (create) await mkdir(safePath, { recursive: true })
  const stat = await lstat(safePath)
  if (!stat.isDirectory()) throw new Error('Expected a stock directory')
  return realpath(safePath)
}

async function writeAtomically(path: string, text: string): Promise<void> {
  await assertFile(path)
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, text, { encoding: 'utf8', flag: 'wx' })
    await rename(temp, path)
  } finally {
    await unlink(temp).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
}

function writeJson(path: string, data: unknown): Promise<void> {
  return writeAtomically(path, `${JSON.stringify(data, null, 2)}\n`)
}

async function serialize<T>(path: string, run: () => Promise<T>): Promise<T> {
  const key = process.platform === 'win32' ? path.toLowerCase() : path
  const next = Promise.resolve(mutations.get(key))
    .catch(() => {})
    .then(run)
  mutations.set(key, next)
  try {
    return await next
  } finally {
    if (mutations.get(key) === next) mutations.delete(key)
  }
}

async function mutate<T>(path: unknown, run: (folder: string) => Promise<T>): Promise<T> {
  const safePath = stockPathArg(path)
  return serialize(safePath, async () => {
    const folder = await directory(safePath)
    const apply = async () => {
      await assertFile(join(folder, STOCK_META_FILE))
      return run(folder)
    }
    return samePath(safePath, folder) ? apply() : serialize(folder, apply)
  })
}

interface StocksConfig {
  version: 1
  rootPath?: string
  pinnedSectors?: string[]
  customSectors?: string[]
}

async function readConfig(file: string): Promise<StocksConfig> {
  const config: StocksConfig = { version: 1 }
  if (!(await assertFile(file))) return config
  const text = await readFile(file, 'utf8')
  try {
    const record = recordOf(JSON.parse(text))
    if (record.version !== 1) return config
    if (record.rootPath !== undefined) config.rootPath = stockPathArg(record.rootPath)
    if (record.pinnedSectors !== undefined)
      config.pinnedSectors = parseSectorNames(record.pinnedSectors)
    if (record.customSectors !== undefined)
      config.customSectors = parseSectorNames(record.customSectors, MAX_CUSTOM_SECTORS)
  } catch {
    return config
  }
  return config
}

async function updateConfig(userDataDir: string, change: (config: StocksConfig) => void) {
  const file = join(await directory(userDataDir, true), CONFIG_FILE)
  return serialize(file, async () => {
    const config = await readConfig(file)
    change(config)
    await writeJson(file, config)
    return config
  })
}

export async function getPinnedSectors(userDataDir: string): Promise<string[]> {
  const config = await readConfig(join(stockPathArg(userDataDir), CONFIG_FILE))
  return config.pinnedSectors ?? []
}

export async function updatePinnedSectors(
  userDataDir: string,
  patch: { pin?: string[]; unpin?: string[] },
): Promise<string[]> {
  const { pin = [], unpin = [] } = recordOf(patch, ['pin', 'unpin'])
  const added = parseSectorNames(pin)
  const removed = parseSectorNames(unpin)
  const result = await updateConfig(userDataDir, (config) => {
    const sectors = new Set(config.pinnedSectors)
    for (const name of removed) sectors.delete(name)
    for (const name of added) sectors.add(name)
    if (sectors.size > MAX_PINNED_SECTORS) throw new Error('Too many pinned sectors')
    config.pinnedSectors = [...sectors]
  })
  return result.pinnedSectors ?? []
}

export async function setSectorPinned(
  userDataDir: string,
  sector: string,
  pinned: boolean,
): Promise<string[]> {
  if (typeof pinned !== 'boolean') throw new Error('Invalid pinned state')
  return updatePinnedSectors(userDataDir, pinned ? { pin: [sector] } : { unpin: [sector] })
}

export async function getCustomSectors(userDataDir: string): Promise<string[]> {
  const config = await readConfig(join(stockPathArg(userDataDir), CONFIG_FILE))
  return config.customSectors ?? []
}

export async function addCustomSector(userDataDir: string, sector: string): Promise<string[]> {
  const name = normalizeSectorName(sector)
  if (!name) throw new Error('Invalid stock sector')
  const result = await updateConfig(userDataDir, (config) => {
    const sectors = new Set(config.customSectors).add(name)
    if (sectors.size > MAX_CUSTOM_SECTORS) throw new Error('Too many custom sectors')
    config.customSectors = [...sectors]
  })
  return result.customSectors ?? []
}

export async function removeCustomSector(userDataDir: string, sector: string): Promise<string[]> {
  const name = normalizeSectorName(sector)
  if (!name) throw new Error('Invalid stock sector')
  const result = await updateConfig(userDataDir, (config) => {
    config.customSectors = (config.customSectors ?? []).filter((value) => value !== name)
  })
  return result.customSectors ?? []
}

export async function getStocksRoot(
  userDataDir: string,
  documentsDir?: string | null,
): Promise<StocksRootInfo> {
  const fallback = join(
    documentsDir ? stockPathArg(documentsDir) : join(homedir(), 'Documents'),
    'KettuStocks',
  )
  const config = join(stockPathArg(userDataDir), CONFIG_FILE)
  try {
    const { rootPath } = await readConfig(config)
    if (rootPath) return { rootPath, isDefault: false }
  } catch {
    return { rootPath: fallback, isDefault: true }
  }
  return { rootPath: fallback, isDefault: true }
}

export function ensureStocksRootDir(rootPath: string): Promise<string> {
  return directory(rootPath, true)
}

export async function setStocksRoot(
  userDataDir: string,
  chosenPath: unknown,
): Promise<ChooseStocksRootResult> {
  const rootPath = await ensureStocksRootDir(stockPathArg(chosenPath))
  await updateConfig(userDataDir, (config) => {
    config.rootPath = rootPath
  })
  return { rootPath, discovered: await scanStocksRoot(rootPath) }
}

async function readMeta(folder: string): Promise<StockProjectMeta | null> {
  const file = join(folder, STOCK_META_FILE)
  if (!(await assertFile(file))) return null
  try {
    return parseStockProjectMeta(JSON.parse(await readFile(file, 'utf8')))
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

async function requireMeta(folder: string): Promise<StockProjectMeta> {
  const meta = await readMeta(folder)
  if (!meta) throw new Error('A valid stock or market workspace is required')
  return meta
}

export async function readStockMeta(projectPath: unknown): Promise<StockProjectMeta | null> {
  return readMeta(await directory(stockPathArg(projectPath)))
}

export async function readStockMetaBatch(
  rawPaths: unknown,
): Promise<Record<string, StockProjectMeta>> {
  const entries = await Promise.all(
    stockPathsArg(rawPaths).map(async (path) => {
      const meta = await readStockMeta(path).catch(() => null)
      return meta ? ([path, meta] as const) : null
    }),
  )
  return Object.fromEntries(entries.filter((entry) => entry !== null))
}

export async function scanStocksRoot(rootPath: string): Promise<DiscoveredStockProject[]> {
  const path = stockPathArg(rootPath)
  if (!(await statIfExists(path))) return []
  const root = await directory(path)
  const entries = await readdir(root, { withFileTypes: true })
  const found = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map(async (entry) => {
        const path = join(root, entry.name)
        const meta = await readStockMeta(path).catch(() => null)
        return meta ? { path, meta } : null
      }),
  )
  return found.filter((entry) => entry !== null).sort(compareStockProjects)
}

function segment(raw: string, limit = 40): string {
  return raw
    .replace(/[/\\:*?"<>|\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[. -]+$/g, '')
    .slice(0, limit)
}

async function createWorkspace(
  rootPath: string,
  input: CreateStockProjectInput,
  folderName: string,
): Promise<CreateStockProjectResult> {
  const root = await ensureStocksRootDir(rootPath)
  const folder = await directory(join(root, folderName), true)
  return mutate(folder, async (path) => {
    const parsed = input.kind === 'stock' ? parseStockCode(input.code) : null
    const prior = await readMeta(path)
    if (
      (await assertFile(join(path, STOCK_META_FILE))) &&
      (!prior || prior.code !== (parsed?.code ?? 'MARKET') || prior.kind !== input.kind)
    ) {
      throw new Error('Conflicting stock workspace')
    }
    const meta: StockProjectMeta = {
      ...prior,
      ...input,
      version: 1,
      code: parsed?.code ?? 'MARKET',
      symbol: parsed?.symbol ?? null,
    }
    omitPrimaryConcept(meta)
    await directory(join(path, 'chats'), true)
    await writeJson(join(path, STOCK_META_FILE), meta)
    return { path, meta }
  })
}

export async function findStockArchive(root: string, code: string) {
  const matches = (await scanStocksRoot(root)).filter(({ meta }) => meta.code === code)
  if (matches.length > 1)
    throw new Error(`股票 ${code} 存在多份档案，请先核对档案目录。未修改任何一份。`)
  return matches[0]
}

async function createNamedStock(root: string, input: CreateStockProjectInput) {
  const code = input.code
  return createWorkspace(root, input, `${code}-${segment(input.name) || code}`)
}

export async function createStockProject(
  rootPath: string,
  rawInput: unknown,
): Promise<CreateStockProjectResult> {
  const input = parseCreateStockProjectInput(rawInput)
  const root = await ensureStocksRootDir(rootPath)
  if (input.kind === 'market') return ensureMarketWorkspace(root)
  const code = parseStockCode(input.code)!.code
  return serialize(`upsert:${root}:${code}`, async () => {
    const found = await findStockArchive(root, code)
    if (!found) return createNamedStock(root, { ...input, code })
    const meta =
      found.meta.status === 'closed' && input.status !== 'closed'
        ? await updateStockMeta(found.path, { status: input.status })
        : found.meta
    return { path: found.path, meta, reused: true }
  })
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

export async function deleteStockProject(rootPath: string, projectPath: unknown): Promise<void> {
  const safePath = stockPathArg(projectPath)
  await serialize(safePath, async () => {
    const stat = await statIfExists(safePath)
    if (!stat) return
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error('Expected a stock directory')
    }
    if (!(await statIfExists(rootPath))) {
      throw new Error('Stock workspace must be directly inside the stocks root')
    }
    const root = await directory(rootPath)
    const folder = await realpath(safePath)
    if (samePath(folder, root) || !samePath(dirname(folder), root)) {
      throw new Error('Stock workspace must be directly inside the stocks root')
    }
    const meta = await readMeta(folder)
    if (!meta || meta.kind !== 'stock') {
      throw new Error('Only stock archive workspaces can be deleted')
    }
    await rm(folder, { recursive: true, force: true })
  })
}

export async function upsertStockArchive(
  rootPath: string,
  input: StockUpsertItemInput,
  lookup: (code: string) => Promise<StockLookupResult | null> = lookupStockByCode,
): Promise<CreateStockProjectResult & { created: boolean }> {
  const { code, ...fields } = recordOf(input, [
    'code',
    'name',
    'sector',
    'concepts',
    'status',
    'note',
  ])
  const parsed = parseStockCode(code)
  if (!parsed) throw new Error('Invalid stock code')
  const patch = parseUpdateStockProjectPatch(fields)
  const root = await ensureStocksRootDir(rootPath)
  return serialize(`upsert:${root}:${parsed.code}`, async () => {
    const existing = await findStockArchive(root, parsed.code)
    if (existing) {
      const meta = await updateStockMeta(existing.path, patch)
      return { path: existing.path, meta, created: false }
    }
    const name = patch.name ?? (await lookup(parsed.code))?.name ?? parsed.code
    const result = await createNamedStock(
      root,
      parseCreateStockProjectInput({
        kind: 'stock',
        code: parsed.code,
        name,
        status: patch.status ?? 'watching',
        createdDate: todayTradeDate(),
        sector: patch.sector,
        concepts: patch.concepts,
        note: patch.note,
      }),
    )
    return { ...result, created: true }
  })
}

export async function ensureMarketWorkspace(rootPath: string): Promise<CreateStockProjectResult> {
  const root = await ensureStocksRootDir(rootPath)
  const folder = join(root, 'MARKET-大盘复盘')
  if (await statIfExists(folder)) {
    const path = await directory(folder)
    const meta = await readStockMeta(path)
    if (meta?.kind !== 'market') throw new Error('Conflicting market workspace')
    return { path, meta }
  }
  return createWorkspace(
    root,
    {
      kind: 'market',
      code: 'MARKET',
      name: '大盘每日复盘',
      status: 'watching',
      createdDate: todayTradeDate(),
    },
    'MARKET-大盘复盘',
  )
}

export function parseUpdateStockProjectPatch(raw: unknown): UpdateStockProjectPatch {
  const record = recordOf(raw, [
    'name',
    'status',
    'createdDate',
    'sector',
    'concepts',
    'note',
    'currentRole',
  ])
  const patch: UpdateStockProjectPatch = {}
  if (Object.hasOwn(record, 'currentRole'))
    patch.currentRole = record.currentRole === null ? null : parseStockRole(record.currentRole)
  if (Object.hasOwn(record, 'name')) patch.name = cleanText(record.name, 60, true)
  if (Object.hasOwn(record, 'sector')) {
    if (typeof record.sector !== 'string') throw new Error('Invalid stock sector')
    patch.sector = cleanText(record.sector, 40)
  }
  if (record.concepts !== undefined) patch.concepts = parseStockConcepts(record.concepts)
  if (Object.hasOwn(record, 'note')) {
    if (typeof record.note !== 'string') throw new Error('Invalid stock note')
    patch.note = cleanText(record.note, 300)
  }
  if (Object.hasOwn(record, 'status')) {
    if (!isStockStatus(record.status)) throw new Error('Invalid stock status')
    patch.status = record.status
  }
  if (Object.hasOwn(record, 'createdDate')) {
    if (!isValidTradeDate(record.createdDate)) throw new Error('Invalid stock date')
    patch.createdDate = record.createdDate
  }
  return patch
}

function omitPrimaryConcept(meta: StockProjectMeta): void {
  const concepts = meta.concepts?.filter((concept) => concept !== meta.sector)
  if (concepts?.length) meta.concepts = concepts
  else delete meta.concepts
}

export async function updateStockMeta(
  projectPath: unknown,
  rawPatch: unknown,
): Promise<StockProjectMeta> {
  const patch = parseUpdateStockProjectPatch(rawPatch)
  return mutate(projectPath, async (folder) => {
    const { currentRole, ...fields } = patch
    const meta = { ...(await requireMeta(folder)), ...fields }
    if (currentRole && meta.kind !== 'stock')
      throw new Error('Stock roles require a stock workspace')
    if (currentRole === null) delete meta.currentRole
    else if (currentRole) meta.currentRole = currentRole
    if (!meta.sector) delete meta.sector
    if (!meta.note) delete meta.note
    if (patch.sector !== undefined || patch.concepts !== undefined) omitPrimaryConcept(meta)
    if (
      patch.sector !== undefined &&
      meta.sector &&
      meta.currentRole &&
      meta.currentRole.theme !== meta.sector
    ) {
      meta.currentRole = { ...meta.currentRole, theme: meta.sector }
    }
    await writeJson(join(folder, STOCK_META_FILE), meta)
    return meta
  })
}

export function parseSyncStockChatInput(raw: unknown): SyncStockChatInput {
  const record = recordOf(raw, [
    'projectPath',
    'sessionId',
    'title',
    'tradeDate',
    'phase',
    'agentName',
    'turns',
  ])
  if (!isValidTradeDate(record.tradeDate)) throw new Error('Invalid trade date')
  if (record.phase !== undefined && !isStockSessionPhase(record.phase))
    throw new Error('Invalid session phase')
  if (!Array.isArray(record.turns) || record.turns.length > 1_000)
    throw new Error('Invalid chat turns')
  let total = 0
  const turns: StockChatTurn[] = record.turns.map((raw) => {
    const turn = recordOf(raw, ['role', 'markdown', 'at'])
    if (turn.role !== 'user' && turn.role !== 'agent') throw new Error('Invalid chat role')
    if (
      typeof turn.markdown !== 'string' ||
      turn.markdown.length > 200_000 ||
      turn.markdown.includes('\0')
    )
      throw new Error('Invalid chat content')
    total += turn.markdown.length
    if (total > 10_000_000) throw new Error('Chat export is too large')
    if (
      turn.at !== undefined &&
      (typeof turn.at !== 'number' ||
        !Number.isSafeInteger(turn.at) ||
        turn.at < 0 ||
        turn.at > 8_640_000_000_000_000)
    )
      throw new Error('Invalid chat timestamp')
    return {
      role: turn.role,
      markdown: turn.markdown,
      ...(turn.at !== undefined ? { at: turn.at as number } : {}),
    }
  })
  const agentName = cleanText(record.agentName, 80)
  return {
    projectPath: stockPathArg(record.projectPath),
    sessionId: sessionKey(record.sessionId),
    title: cleanText(record.title, 120, true),
    tradeDate: record.tradeDate,
    ...(record.phase ? { phase: record.phase } : {}),
    ...(agentName ? { agentName } : {}),
    turns,
  }
}

export async function syncStockChat(rawInput: unknown): Promise<string> {
  const input = parseSyncStockChatInput(rawInput)
  const tag = input.sessionId
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-8)
    .toLowerCase()
  if (tag.length < 4) throw new Error('Stock session ID is too short')
  return mutate(input.projectPath, async (folder) => {
    const meta = await requireMeta(folder)
    const chats = await directory(join(folder, 'chats'), true)
    const name = `${input.tradeDate}-${input.phase ? `${input.phase}-` : ''}${segment(input.title, 36) || 'session'}-${tag}.md`
    const target = join(chats, name)
    const frontmatter = [
      '---',
      `stock: ${JSON.stringify(meta.symbol ? `${meta.symbol} ${meta.name}` : meta.name)}`,
      `trade_date: ${JSON.stringify(input.tradeDate)}`,
      ...(input.phase ? [`phase: ${JSON.stringify(input.phase)}`] : []),
      `session_id: ${JSON.stringify(input.sessionId)}`,
      `updated_at: ${JSON.stringify(new Date().toISOString())}`,
      '---',
    ].join('\n')
    const body = input.turns
      .map(
        (turn) =>
          `## ${turn.role === 'user' ? '提问' : input.agentName || '回复'}\n\n${turn.markdown}`,
      )
      .join('\n\n---\n\n')
    await writeAtomically(target, `${frontmatter}\n\n# ${input.title}\n\n${body}\n`)
    for (const stale of await readdir(chats)) {
      if (stale === name || !stale.endsWith(`-${tag}.md`)) continue
      const oldPath = join(chats, stale)
      if (!(await assertFile(oldPath))) continue
      const text = await readFile(oldPath, 'utf8')
      if (text.split('\n').includes(`session_id: ${JSON.stringify(input.sessionId)}`))
        await unlink(oldPath)
    }
    return target
  })
}

export { parseStockTradePlanInput }

async function readPlan(folder: string): Promise<StockTradePlan | null> {
  await requireMeta(folder)
  const file = join(folder, STOCK_PLAN_FILE)
  if (!(await assertFile(file))) return null
  return parseStockTradePlan(JSON.parse(await readFile(file, 'utf8')))
}

export async function readStockPlan(projectPath: unknown): Promise<StockTradePlan | null> {
  return mutate(projectPath, readPlan)
}

export async function readStockPlanBatch(
  rawPaths: unknown,
): Promise<Record<string, StockTradePlan>> {
  const entries = await Promise.all(
    stockPathsArg(rawPaths).map(async (path) => {
      const plan = await readStockPlan(path).catch(() => null)
      return plan ? ([path, plan] as const) : null
    }),
  )
  return Object.fromEntries(entries.filter((entry) => entry !== null))
}

function planMarkdown(meta: StockProjectMeta, plan: StockTradePlan): string {
  return (
    [
      `# ${meta.name} · ${plan.tradeDate} 交易计划`,
      `标的：${meta.symbol ?? meta.code}`,
      `更新时间：${new Date(plan.updatedAt).toISOString()}`,
      `## 超预期买点\n\n${plan.buyTrigger || '未设置'}`,
      `## 不及预期止损\n\n${plan.stopLossTrigger || '未设置'}`,
      `## 支撑位\n\n${plan.supportLevel || '未设置'}`,
      `## 压力位\n\n${plan.resistanceLevel || '未设置'}`,
      `## 仓位上限\n\n${plan.positionLimit || '未设置'}`,
      `## 失效条件\n\n${plan.invalidation || '未设置'}`,
      `## 补充纪律\n\n${plan.notes || '未设置'}`,
    ].join('\n\n') + '\n'
  )
}

export async function writeStockPlan(
  projectPath: unknown,
  rawInput: unknown,
): Promise<StockTradePlan> {
  const plan = parseStockTradePlanInput(rawInput)
  await mutate(projectPath, async (folder) => {
    await putPlan(folder, plan)
    forgetUndo(planUndos, folder)
  })
  return plan
}

export async function deleteStockPlan(projectPath: unknown): Promise<void> {
  await mutate(projectPath, async (folder) => {
    await removePlan(folder, await readPlan(folder))
    forgetUndo(planUndos, folder)
  })
}

async function removeFile(path: string): Promise<void> {
  if (await assertFile(path)) await unlink(path)
}

async function putPlan(folder: string, plan: StockTradePlan): Promise<void> {
  const meta = await requireMeta(folder)
  const plans = await directory(join(folder, 'plans'), true)
  const file = join(folder, STOCK_PLAN_FILE)
  await assertFile(file)
  await writeAtomically(join(plans, `${plan.tradeDate}.md`), planMarkdown(meta, plan))
  await writeJson(file, plan)
}

async function removePlan(folder: string, plan: StockTradePlan | null): Promise<void> {
  if (!plan) return
  const plansPath = join(folder, 'plans')
  if (await statIfExists(plansPath)) {
    const plans = await directory(plansPath)
    await removeFile(join(plans, `${plan.tradeDate}.md`))
  }
  await removeFile(join(folder, STOCK_PLAN_FILE))
}

async function readThesis(folder: string): Promise<StockThesis | null> {
  const file = join(folder, STOCK_THESIS_FILE)
  if (!(await assertFile(file))) return null
  return parseStockThesis(JSON.parse(await readFile(file, 'utf8')))
}

export function readStockThesis(projectPath: unknown): Promise<StockThesis | null> {
  return mutate(projectPath, readThesis)
}

export async function readStockThesisBatch(
  rawPaths: unknown,
): Promise<Record<string, StockThesis>> {
  const entries = await Promise.all(
    stockPathsArg(rawPaths).map(async (path) => {
      const thesis = await readStockThesis(path).catch(() => null)
      return thesis ? ([path, thesis] as const) : null
    }),
  )
  return Object.fromEntries(entries.filter((entry) => entry !== null))
}

function thesisMarkdown(meta: StockProjectMeta, thesis: StockThesis): string {
  const sections = [
    `# ${meta.name} · 长期研究笔记`,
    '> 本文件由 Kettu 自动导出供阅读，修改请通过 Kettu 研究笔记完成，直接编辑本文件不会自动写回。',
    `更新时间：${new Date(thesis.updatedAt).toISOString()}`,
    `## 核心逻辑\n\n${thesis.coreLogic}`,
    thesis.keyDivergence && `## 关键分歧\n\n${thesis.keyDivergence}`,
    thesis.invalidation && `## 失效条件\n\n${thesis.invalidation}`,
    thesis.timeline?.length &&
      `## 演变记录\n\n${thesis.timeline.map(({ date, summary }) => `- ${date} ${summary}`).join('\n')}`,
    thesis.details && `## 详细笔记\n\n${thesis.details}`,
  ]
  return sections.filter(Boolean).join('\n\n') + '\n'
}

async function putThesis(folder: string, thesis: StockThesis | null): Promise<void> {
  const meta = await requireMeta(folder)
  const json = join(folder, STOCK_THESIS_FILE)
  const markdown = join(folder, STOCK_RESEARCH_NOTE_FILE)
  await assertFile(json)
  if (thesis) {
    await writeAtomically(markdown, thesisMarkdown(meta, thesis))
    await writeJson(json, thesis)
  } else {
    await removeFile(markdown)
    await removeFile(json)
  }
}

export async function writeStockThesis(
  projectPath: unknown,
  rawInput: unknown,
  updatedBy: StockThesis['updatedBy'] = 'user',
): Promise<StockThesis> {
  const thesis = parseStockThesisInput(rawInput, updatedBy)
  await mutate(projectPath, async (folder) => {
    await putThesis(folder, thesis)
    forgetUndo(thesisUndos, folder)
  })
  return thesis
}

export async function deleteStockThesis(projectPath: unknown): Promise<void> {
  await mutate(projectPath, async (folder) => {
    await putThesis(folder, null)
    forgetUndo(thesisUndos, folder)
  })
}

interface StockFileUndo<T> {
  folder: string
  written: T | null
  restore(folder: string): Promise<T | null>
}

const planUndos = new Map<string, StockFileUndo<StockTradePlan>>()
const thesisUndos = new Map<string, StockFileUndo<StockThesis>>()

function forgetUndo<T>(undos: Map<string, StockFileUndo<T>>, folder: string): void {
  for (const [id, undo] of undos) {
    if (samePath(undo.folder, folder)) undos.delete(id)
  }
}

function rememberUndo<T>(undos: Map<string, StockFileUndo<T>>, undo: StockFileUndo<T>): string {
  forgetUndo(undos, undo.folder)
  const id = randomUUID()
  undos.set(id, undo)
  if (undos.size > 128) undos.delete(undos.keys().next().value!)
  return id
}

async function undoStockFile<T>(
  undoId: string,
  undos: Map<string, StockFileUndo<T>>,
  read: (folder: string) => Promise<T | null>,
  label: string,
): Promise<T | null> {
  const undo = undos.get(undoId)
  if (!undo) throw new Error(`This ${label} change can no longer be undone`)
  return mutate(undo.folder, async (folder) => {
    if (undos.get(undoId) !== undo) throw new Error(`This ${label} change can no longer be undone`)
    if (JSON.stringify(await read(folder)) !== JSON.stringify(undo.written))
      throw new Error(`The ${label} changed since this edit`)
    const restored = await undo.restore(folder)
    undos.delete(undoId)
    return restored
  })
}

async function changePlanWithUndo(
  projectPath: unknown,
  plan: StockTradePlan | null,
): Promise<{ plan: StockTradePlan | null; undoId: string }> {
  return mutate(projectPath, async (folder) => {
    const previous = await readPlan(folder)
    const affectedDate = plan?.tradeDate ?? previous?.tradeDate
    const plansPath = join(folder, 'plans')
    const plans =
      affectedDate && (await statIfExists(plansPath)) ? await directory(plansPath) : null
    const markdown = plans && join(plans, `${affectedDate}.md`)
    const priorMarkdown =
      markdown && (await assertFile(markdown)) ? await readFile(markdown, 'utf8') : null
    if (plan) await putPlan(folder, plan)
    else await removePlan(folder, previous)
    const undoId = rememberUndo(planUndos, {
      folder,
      written: plan,
      async restore(folder) {
        if (affectedDate && (plan || priorMarkdown !== null)) {
          const plans = await directory(join(folder, 'plans'), priorMarkdown !== null)
          const file = join(plans, `${affectedDate}.md`)
          if (priorMarkdown === null) await removeFile(file)
          else await writeAtomically(file, priorMarkdown)
        }
        const latest = join(folder, STOCK_PLAN_FILE)
        if (previous) await writeJson(latest, previous)
        else await removeFile(latest)
        return previous
      },
    })
    return { plan, undoId }
  })
}

export function saveStockPlanWithUndo(projectPath: unknown, rawInput: unknown) {
  return changePlanWithUndo(projectPath, parseStockTradePlanInput(rawInput))
}

export function clearStockPlanWithUndo(projectPath: unknown) {
  return changePlanWithUndo(projectPath, null)
}

export function undoStockPlan(undoId: string): Promise<StockTradePlan | null> {
  return undoStockFile(undoId, planUndos, readPlan, 'trade plan')
}

function mergeAgentNote(previous: StockThesis | null, raw: unknown) {
  const patch = parseAgentThesisPatch(raw)
  if (!previous) return parseStockThesisInput(patch, 'agent')
  const { coreLogic, keyDivergence, invalidation, details, timeline } = previous
  const merged = { coreLogic, keyDivergence, invalidation, details, timeline, ...patch }
  if (details && patch.details && !patch.details.startsWith(details)) {
    merged.details = details.endsWith(patch.details) ? details : details + '\n\n' + patch.details
  }
  if (patch.timeline) {
    const entries = [...(timeline ?? [])]
    for (const item of patch.timeline) {
      if (!entries.some((old) => old.date === item.date && old.summary === item.summary))
        entries.push(item)
    }
    merged.timeline = entries
  }
  return parseStockThesisInput(merged, 'agent')
}

async function changeThesisWithUndo(
  projectPath: unknown,
  update: (previous: StockThesis | null) => StockThesis | null,
): Promise<{ thesis: StockThesis | null; undoId: string }> {
  return mutate(projectPath, async (folder) => {
    const previous = await readThesis(folder)
    const thesis = update(previous)
    await putThesis(folder, thesis)
    const undoId = rememberUndo(thesisUndos, {
      folder,
      written: thesis,
      async restore(folder) {
        await putThesis(folder, previous)
        return previous
      },
    })
    return { thesis, undoId }
  })
}

export function saveStockThesisWithUndo(
  projectPath: unknown,
  rawInput: unknown,
  updatedBy: StockThesis['updatedBy'],
) {
  return changeThesisWithUndo(projectPath, (previous) =>
    updatedBy === 'agent'
      ? mergeAgentNote(previous, rawInput)
      : parseStockThesisInput(rawInput, updatedBy),
  )
}

export function clearStockThesisWithUndo(projectPath: unknown) {
  return changeThesisWithUndo(projectPath, () => null)
}

export function undoStockThesis(undoId: string): Promise<StockThesis | null> {
  return undoStockFile(undoId, thesisUndos, readThesis, 'research note')
}

interface RoleUndo {
  folder: string
  scope: StockRoleScope
  sessionId: string | null
  current?: StockRole
  snapshot?: StockRole
  written?: StockRole
}

const roleUndos = new Map<string, RoleUndo>()

function setRole(
  meta: StockProjectMeta,
  scope: StockRoleScope,
  id: string | null,
  current?: StockRole,
  snapshot?: StockRole,
): void {
  if (scope !== 'session') {
    if (current) meta.currentRole = current
    else delete meta.currentRole
  }
  if (scope !== 'stock' && id) {
    const snapshots = { ...meta.roleSnapshots }
    if (snapshot) snapshots[id] = snapshot
    else delete snapshots[id]
    if (Object.keys(snapshots).length) meta.roleSnapshots = snapshots
    else delete meta.roleSnapshots
  }
}

export async function updateStockRole(
  projectPath: unknown,
  rawRole: unknown,
  scope: StockRoleScope,
  sessionId: string | null = null,
): Promise<{ meta: StockProjectMeta; undoId: string }> {
  if (!['stock', 'session', 'both'].includes(scope) || (scope !== 'stock' && !sessionId))
    throw new Error('Invalid role scope')
  if (sessionId !== null) sessionKey(sessionId)
  const role = rawRole === null ? undefined : parseStockRole(rawRole)
  return mutate(projectPath, async (folder) => {
    const meta = await requireMeta(folder)
    if (meta.kind !== 'stock') throw new Error('Stock roles require a stock workspace')
    const prior: RoleUndo = {
      folder,
      scope,
      sessionId,
      current: meta.currentRole,
      snapshot: sessionId ? meta.roleSnapshots?.[sessionId] : undefined,
      written: role,
    }
    setRole(meta, scope, sessionId, role, role)
    if (Object.keys(meta.roleSnapshots ?? {}).length > 1_000)
      throw new Error('Too many role snapshots')
    await writeJson(join(folder, STOCK_META_FILE), meta)
    for (const [id, undo] of roleUndos) {
      if (
        undo.folder === folder &&
        ((undo.scope !== 'session' && scope !== 'session') ||
          (undo.scope !== 'stock' && scope !== 'stock' && undo.sessionId === sessionId))
      )
        roleUndos.delete(id)
    }
    const undoId = randomUUID()
    roleUndos.set(undoId, prior)
    if (roleUndos.size > 128) roleUndos.delete(roleUndos.keys().next().value!)
    return { meta, undoId }
  })
}

export async function undoStockRole(undoId: string): Promise<StockProjectMeta> {
  const prior = roleUndos.get(undoId)
  if (!prior) throw new Error('This role change can no longer be undone')
  return mutate(prior.folder, async (folder) => {
    if (roleUndos.get(undoId) !== prior) throw new Error('This role change can no longer be undone')
    const meta = await requireMeta(folder)
    const same = (role: StockRole | undefined) =>
      JSON.stringify(role) === JSON.stringify(prior.written)
    if (
      (prior.scope !== 'session' && !same(meta.currentRole)) ||
      (prior.scope !== 'stock' && prior.sessionId && !same(meta.roleSnapshots?.[prior.sessionId]))
    )
      throw new Error('Role changed since this edit')
    setRole(meta, prior.scope, prior.sessionId, prior.current, prior.snapshot)
    await writeJson(join(folder, STOCK_META_FILE), meta)
    roleUndos.delete(undoId)
    return meta
  })
}

export function parseTencentQuoteName(rawText: string, expectedCode: string): string | null {
  const parsed = parseStockCode(expectedCode)
  if (!parsed) return null
  const quote = /^\s*v_(sh|sz|bj)(\d{6})="([^"\r\n]*)";?\s*$/.exec(rawText)
  if (!quote || quote[1] !== parsed.exchange.toLowerCase() || quote[2] !== parsed.code) return null
  const fields = quote[3]!.split('~')
  if (fields.length < 3 || fields[2] !== parsed.code) return null
  try {
    return cleanText(fields[1], 60, true)
  } catch {
    return null
  }
}

export async function lookupStockByCode(rawCode: unknown): Promise<StockLookupResult | null> {
  const parsed = parseStockCode(rawCode)
  if (!parsed) return null
  try {
    const response = await fetch(
      `https://qt.gtimg.cn/q=${parsed.exchange.toLowerCase()}${parsed.code}`,
      { signal: AbortSignal.timeout(2_500) },
    )
    if (!response.ok) return null
    const name = parseTencentQuoteName(
      new TextDecoder('gbk').decode(await response.arrayBuffer()),
      parsed.code,
    )
    return name ? { ...parsed, name } : null
  } catch {
    return null
  }
}
