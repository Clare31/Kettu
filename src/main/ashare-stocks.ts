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
  parseStockRole,
  parseStockTradePlan,
  parseStockTradePlanInput,
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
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
  type StockTradePlan,
  type StockUpsertItemInput,
  type SyncStockChatInput,
  type UpdateStockProjectPatch,
} from '@shared/ashare-stocks'

const CONFIG_FILE = 'ashare-stocks-config.json'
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
    await assertFile(join(folder, STOCK_META_FILE))
    return run(folder)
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
  ) {
    throw new Error('Invalid stock code')
  }
  const sector = cleanText(record.sector, 40)
  const concepts =
    record.concepts === undefined
      ? []
      : parseStockConcepts(record.concepts).filter((concept) => concept !== sector)
  const note = cleanText(record.note, 300)
  if (record.currentRole !== undefined && record.kind !== 'stock')
    throw new Error('Stock roles require a stock workspace')
  const currentRole =
    record.currentRole === undefined ? undefined : parseStockRole(record.currentRole)
  return {
    kind: record.kind,
    code: parsed?.code ?? 'MARKET',
    name: cleanText(record.name, 60, true),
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
      for (const [id, role] of Object.entries(snapshots)) {
        meta.roleSnapshots[sessionKey(id)] = parseStockRole(role)
      }
    }
    return meta
  } catch {
    return null
  }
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

export async function createStockProject(
  rootPath: string,
  rawInput: unknown,
): Promise<CreateStockProjectResult> {
  const input = parseCreateStockProjectInput(rawInput)
  const code = input.kind === 'stock' ? parseStockCode(input.code)!.code : 'MARKET'
  return createWorkspace(rootPath, input, `${code}-${segment(input.name) || code}`)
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
    const existing = (await scanStocksRoot(root)).find(({ meta }) => meta.code === parsed.code)
    if (existing) {
      const meta = await updateStockMeta(existing.path, patch)
      return { path: existing.path, meta, created: false }
    }
    const name = patch.name ?? (await lookup(parsed.code))?.name ?? parsed.code
    const result = await createStockProject(root, {
      kind: 'stock',
      code: parsed.code,
      name,
      status: patch.status ?? 'watching',
      createdDate: todayTradeDate(),
      sector: patch.sector,
      concepts: patch.concepts,
      note: patch.note,
    })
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
  return mutate(projectPath, async (folder) => {
    const meta = await requireMeta(folder)
    const plans = await directory(join(folder, 'plans'), true)
    await assertFile(join(folder, STOCK_PLAN_FILE))
    await writeAtomically(join(plans, `${plan.tradeDate}.md`), planMarkdown(meta, plan))
    await writeJson(join(folder, STOCK_PLAN_FILE), plan)
    return plan
  })
}

export async function deleteStockPlan(projectPath: unknown): Promise<void> {
  await mutate(projectPath, async (folder) => {
    const plan = await readPlan(folder)
    if (!plan) return
    const plansPath = join(folder, 'plans')
    if (await statIfExists(plansPath)) {
      const plans = await directory(plansPath)
      const markdown = join(plans, `${plan.tradeDate}.md`)
      if (await assertFile(markdown)) await unlink(markdown)
    }
    await unlink(join(folder, STOCK_PLAN_FILE))
  })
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
