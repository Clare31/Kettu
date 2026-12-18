import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  MAX_CUSTOM_SECTORS,
  MAX_PINNED_SECTORS,
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  STOCK_RESEARCH_NOTE_FILE,
  STOCK_THESIS_FILE,
  type AshareStocksChangeEvent,
  type AshareToolCall,
  type CreateStockProjectInput,
  type SyncStockChatInput,
} from '@shared/ashare-stocks'
import { runAshareToolCall } from './ashare-actions'
import {
  addCustomSector,
  clearStockPlanWithUndo,
  clearStockThesisWithUndo,
  createStockProject,
  deleteStockPlan,
  deleteStockProject,
  deleteStockThesis,
  ensureMarketWorkspace,
  ensureStocksRootDir,
  getCustomSectors,
  getPinnedSectors,
  getStocksRoot,
  lookupStockByCode,
  parseStockProjectMeta,
  parseTencentQuoteName,
  readStockMeta,
  readStockMetaBatch,
  readStockPlan,
  readStockPlanBatch,
  readStockThesis,
  readStockThesisBatch,
  removeCustomSector,
  scanStocksRoot,
  saveStockPlanWithUndo,
  saveStockThesisWithUndo,
  setSectorPinned,
  setStocksRoot,
  syncStockChat,
  undoStockPlan,
  undoStockRole,
  undoStockThesis,
  updatePinnedSectors,
  updateStockMeta,
  updateStockRole,
  upsertStockArchive,
  writeStockPlan,
  writeStockThesis,
} from './ashare-stocks'

let base: string
let root: string
const stock: CreateStockProjectInput = {
  kind: 'stock',
  code: '600519',
  name: '贵州茅台',
  status: 'watching',
  createdDate: '2026-12-11',
}
const plan = {
  tradeDate: '2026-12-14',
  buyTrigger: '放量突破压力位',
  stopLossTrigger: '跌破支撑位',
  supportLevel: '昨日低点',
  resistanceLevel: '昨日高点',
  positionLimit: '20%',
  invalidation: '板块退潮',
  notes: '不追高\n不加杠杆',
}
const role = { theme: '消费', role: '核心', reason: '板块观察' }

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'kettu-stocks-')))
  root = join(base, 'stocks')
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('stock roots and workspaces', () => {
  it('uses the Documents default, persists canonical roots, and ignores invalid config', async () => {
    const data = join(base, 'data')
    const documents = join(base, 'Documents')
    expect(await getStocksRoot(data, documents)).toEqual({
      rootPath: join(documents, 'KettuStocks'),
      isDefault: true,
    })
    expect((await getStocksRoot(data)).rootPath).toMatch(/Documents[/\\]KettuStocks$/)
    expect(await scanStocksRoot(root)).toEqual([])
    expect(await setStocksRoot(data, root)).toEqual({ rootPath: resolve(root), discovered: [] })
    expect(await getStocksRoot(data, documents)).toEqual({
      rootPath: resolve(root),
      isDefault: false,
    })
    await writeFile(
      join(data, 'ashare-stocks-config.json'),
      JSON.stringify({ version: 1, rootPath: '../outside' }),
    )
    expect((await getStocksRoot(data, documents)).isDefault).toBe(true)
    await writeFile(join(data, 'ashare-stocks-config.json'), 'invalid JSON')
    expect((await getStocksRoot(data, documents)).isDefault).toBe(true)
    await expect(setStocksRoot(data, 'relative')).rejects.toThrow(/absolute/)
  })

  it('creates and reuses the market folder without losing edits or plans', async () => {
    const market = await ensureMarketWorkspace(root)
    expect(market.path).toBe(join(root, 'MARKET-大盘复盘'))
    expect(market.meta).toMatchObject({
      version: 1,
      kind: 'market',
      code: 'MARKET',
      symbol: null,
      name: '大盘每日复盘',
      status: 'watching',
    })
    await updateStockMeta(market.path, { note: '每日复盘' })
    await writeStockPlan(market.path, plan)
    const reused = await ensureMarketWorkspace(root)
    expect(reused.meta.note).toBe('每日复盘')
    expect(await readStockPlan(market.path)).toMatchObject(plan)
  })

  it('creates canonical stock metadata and preserves roles on repeated creation', async () => {
    const created = await createStockProject(root, { ...stock, code: '600519.sh', sector: '消费' })
    expect(created.path).toBe(join(root, '600519-贵州茅台'))
    expect(created.meta).toMatchObject({
      ...stock,
      version: 1,
      symbol: '600519.SH',
      sector: '消费',
    })
    await updateStockRole(created.path, role, 'stock')
    expect((await createStockProject(root, stock)).meta.currentRole).toEqual(role)
    expect(await readStockMetaBatch([created.path, join(base, 'missing')])).toEqual({
      [created.path]: await readStockMeta(created.path),
    })
  })

  it('creates, changes and clears manual roles and rejects them on market workspaces', async () => {
    const created = await createStockProject(root, { ...stock, sector: '消费', currentRole: role })
    expect((await readStockMeta(created.path))?.currentRole).toEqual(role)
    const changed = { theme: '消费', role: '空间龙' }
    expect((await updateStockMeta(created.path, { currentRole: changed })).currentRole).toEqual(
      changed,
    )
    expect((await readStockMeta(created.path))?.currentRole).toEqual(changed)
    expect(await updateStockMeta(created.path, { currentRole: null })).not.toHaveProperty(
      'currentRole',
    )
    expect(await readStockMeta(created.path)).not.toHaveProperty('currentRole')
    const market = await ensureMarketWorkspace(root)
    await expect(updateStockMeta(market.path, { currentRole: role })).rejects.toThrow(
      /stock workspace/,
    )
    await expect(
      createStockProject(root, { ...stock, kind: 'market', code: 'MARKET', currentRole: role }),
    ).rejects.toThrow(/stock workspace/)
  })

  it('sorts market, holding, watching, tracking, closed, and then code; skips invalid directories and symlinks', async () => {
    const closed = await createStockProject(root, { ...stock, status: 'closed' })
    const tracking = await createStockProject(root, {
      ...stock,
      code: '300750',
      name: '宁德时代',
      status: 'tracking',
    })
    const watching = await createStockProject(root, { ...stock, code: '601318', name: '中国平安' })
    const watchingFirst = await createStockProject(root, {
      ...stock,
      code: '002594',
      name: '比亚迪',
    })
    const holding = await createStockProject(root, {
      ...stock,
      code: '000001',
      name: '平安银行',
      status: 'holding',
    })
    const market = await ensureMarketWorkspace(root)
    await mkdir(join(root, 'invalid'))
    await writeFile(join(root, 'invalid', STOCK_META_FILE), '{}')
    await symlink(holding.path, join(root, 'alias'), 'dir')
    expect((await scanStocksRoot(root)).map(({ path }) => path)).toEqual([
      market.path,
      holding.path,
      watchingFirst.path,
      watching.path,
      tracking.path,
      closed.path,
    ])
  })

  it('serializes patches and clears optional fields without losing other edits', async () => {
    const { path } = await createStockProject(root, { ...stock, sector: '消费', note: '观察' })
    await Promise.all([
      updateStockMeta(path, { status: 'holding' }),
      updateStockMeta(path, { name: '贵州茅台', note: '' }),
    ])
    expect(await readStockMeta(path)).toMatchObject({ status: 'holding', sector: '消费' })
    expect((await readStockMeta(path))?.note).toBeUndefined()
    expect((await updateStockMeta(path, { sector: '' })).sector).toBeUndefined()
    await expect(updateStockMeta(path, { code: '000001' })).rejects.toThrow(/Unexpected/)
    await expect(updateStockMeta(path, { status: 'invalid' })).rejects.toThrow(/status/)
    await expect(updateStockMeta(path, { createdDate: '2026-02-29' })).rejects.toThrow(/date/)
  })

  it('persists secondary concepts and moves the current role with the primary sector', async () => {
    const { path, meta } = await createStockProject(root, {
      ...stock,
      sector: '消费',
      concepts: [' 消费 ', ' 白酒 ', '白酒', '国企改革'],
    })
    expect(meta.concepts).toEqual(['白酒', '国企改革'])
    expect(await readStockMeta(path)).toEqual(meta)
    await updateStockRole(path, role, 'both', 'session-1')
    const chat = join(path, 'chats', 'session-1.md')
    await writeFile(chat, 'Existing conversation')
    const moved = await updateStockMeta(path, {
      sector: '白酒',
      concepts: ['消费', '白酒', '国企改革'],
    })
    expect(moved).toMatchObject({
      sector: '白酒',
      concepts: ['消费', '国企改革'],
      currentRole: { ...role, theme: '白酒' },
      roleSnapshots: { 'session-1': role },
    })
    expect(await readStockMeta(path)).toEqual(moved)
    expect(await readFile(chat, 'utf8')).toBe('Existing conversation')
    expect((await updateStockMeta(path, { sector: '消费' })).concepts).toEqual(['国企改革'])
    expect(await updateStockMeta(path, { concepts: [] })).not.toHaveProperty('concepts')
    expect(JSON.parse(await readFile(join(path, STOCK_META_FILE), 'utf8'))).not.toHaveProperty(
      'concepts',
    )
  })

  it('rejects malformed metadata and inputs', async () => {
    const { meta } = await createStockProject(root, stock)
    for (const raw of [
      null,
      [],
      { ...meta, version: 2 },
      { ...meta, symbol: '600519.SZ' },
      { ...meta, name: '\0' },
      { ...meta, concepts: ['消\0费'] },
      { ...meta, currentRole: {} },
      { ...meta, roleSnapshots: { constructor: role } },
    ]) {
      expect(parseStockProjectMeta(raw)).toBeNull()
    }
    for (const input of [
      { ...stock, code: '60051' },
      { ...stock, name: '' },
      { ...stock, name: 'a'.repeat(61) },
      { ...stock, sector: 'a'.repeat(41) },
      { ...stock, concepts: '消费' },
      { ...stock, extra: true },
    ]) {
      await expect(createStockProject(root, input)).rejects.toThrow()
    }
    await expect(readStockMetaBatch(Array(501).fill(root))).rejects.toThrow(/500/)
    await expect(readStockMetaBatch(['relative'])).rejects.toThrow(/absolute/)
  })

  it('deletes only genuine stock folders directly inside the archive root', async () => {
    const created = await createStockProject(root, stock)
    const market = await ensureMarketWorkspace(root)
    const plain = join(root, 'not-a-stock')
    await mkdir(plain, { recursive: true })
    const outside = await createStockProject(join(base, 'other-root'), {
      ...stock,
      code: '000001',
      name: '平安银行',
    })
    const link = join(root, 'linked-stock')
    await symlink(created.path, link)

    await expect(deleteStockProject(root, root)).rejects.toThrow(/directly inside/)
    await expect(deleteStockProject(root, join(created.path, 'chats'))).rejects.toThrow(
      /directly inside/,
    )
    await expect(deleteStockProject(root, outside.path)).rejects.toThrow(/directly inside/)
    await expect(deleteStockProject(root, link)).rejects.toThrow(/directory/)
    await expect(deleteStockProject(root, market.path)).rejects.toThrow(/Only stock archive/)
    await expect(deleteStockProject(root, plain)).rejects.toThrow(/Only stock archive/)

    await deleteStockProject(root, created.path)
    expect(await scanStocksRoot(root)).toEqual([market])
    await expect(deleteStockProject(root, created.path)).resolves.toBeUndefined()
    expect(await readStockMeta(outside.path)).not.toBeNull()
  })
})

describe('pinned sector storage', () => {
  it('preserves order, deduplicates, and merges concurrent root and pin changes', async () => {
    const data = join(base, 'data')
    expect(await getPinnedSectors(data)).toEqual([])
    expect(await setSectorPinned(data, ' 消费 ', true)).toEqual(['消费'])
    expect((await getStocksRoot(data, base)).isDefault).toBe(true)
    await Promise.all([
      setStocksRoot(data, root),
      setSectorPinned(data, '商业航天', true),
      setSectorPinned(data, '消费', true),
    ])
    expect(await getPinnedSectors(data)).toEqual(['消费', '商业航天'])
    expect(
      await updatePinnedSectors(data, {
        pin: ['商业航天', '银行', ' 银行 '],
        unpin: ['消费'],
      }),
    ).toEqual(['商业航天', '银行'])
    expect(await setSectorPinned(data, '商业航天', false)).toEqual(['银行'])
    expect(await getStocksRoot(data)).toEqual({ rootPath: root, isDefault: false })
    expect(JSON.parse(await readFile(join(data, 'ashare-stocks-config.json'), 'utf8'))).toEqual({
      version: 1,
      rootPath: root,
      pinnedSectors: ['银行'],
    })
  })

  it('rejects invalid names and overflow without losing the previous list', async () => {
    const pin = Array.from({ length: MAX_PINNED_SECTORS }, (_, index) => String(index))
    expect(await updatePinnedSectors(base, { pin })).toEqual(pin)
    await expect(setSectorPinned(base, '消费', true)).rejects.toThrow(/Too many/)
    await expect(updatePinnedSectors(base, { unpin: ['\n'] })).rejects.toThrow()
    expect(await getPinnedSectors(base)).toEqual(pin)
    expect(await updatePinnedSectors(base, { pin: ['消费'], unpin: ['0'] })).toEqual([
      ...pin.slice(1),
      '消费',
    ])
  })
})

describe('custom sector storage', () => {
  it('persists normalized names in order and preserves the root, pins, and stock archives', async () => {
    const data = join(base, 'data')
    expect(await getCustomSectors(data)).toEqual([])
    await setStocksRoot(data, root)
    await setSectorPinned(data, '消费', true)
    const { path } = await createStockProject(root, { ...stock, sector: '消费' })
    const metadata = await readFile(join(path, STOCK_META_FILE), 'utf8')
    expect(await addCustomSector(data, ' 消费 ')).toEqual(['消费'])
    await Promise.all([addCustomSector(data, '银行'), addCustomSector(data, '消费')])
    expect(await getCustomSectors(data)).toEqual(['消费', '银行'])
    expect(await removeCustomSector(data, ' 消费 ')).toEqual(['银行'])
    expect(await getCustomSectors(data)).toEqual(['银行'])
    expect(JSON.parse(await readFile(join(data, 'ashare-stocks-config.json'), 'utf8'))).toEqual({
      version: 1,
      rootPath: root,
      pinnedSectors: ['消费'],
      customSectors: ['银行'],
    })
    expect(await readFile(join(path, STOCK_META_FILE), 'utf8')).toBe(metadata)
  })

  it('accepts 100 sectors, rejects overflow and invalid names, and frees capacity on removal', async () => {
    const data = join(base, 'data')
    const sectors = Array.from({ length: MAX_CUSTOM_SECTORS }, (_, index) => String(index))
    await mkdir(data)
    await writeFile(
      join(data, 'ashare-stocks-config.json'),
      JSON.stringify({ version: 1, customSectors: sectors }),
    )
    expect(await getCustomSectors(data)).toEqual(sectors)
    expect(await addCustomSector(data, ' 0 ')).toEqual(sectors)
    await expect(addCustomSector(data, '消费')).rejects.toThrow(/Too many/)
    for (const name of ['', '消费\n', '股'.repeat(41)]) {
      await expect(addCustomSector(data, name)).rejects.toThrow(/Invalid stock sector/)
      await expect(removeCustomSector(data, name)).rejects.toThrow(/Invalid stock sector/)
    }
    expect(await getCustomSectors(data)).toEqual(sectors)
    expect(await removeCustomSector(data, '0')).toEqual(sectors.slice(1))
    expect(await addCustomSector(data, '消费')).toEqual([...sectors.slice(1), '消费'])
  })
})

describe('stock archive upserts', () => {
  it('creates, updates, and clears secondary concepts at the same archive path', async () => {
    const created = await upsertStockArchive(root, {
      code: stock.code,
      name: stock.name,
      sector: '消费',
      concepts: ['消费', '白酒'],
    })
    expect(created.meta.concepts).toEqual(['白酒'])
    const updated = await upsertStockArchive(root, { code: stock.code, concepts: [' 国企改革 '] })
    expect(updated).toMatchObject({ path: created.path, meta: { concepts: ['国企改革'] } })
    await upsertStockArchive(root, { code: stock.code, status: 'holding' })
    expect((await readStockMeta(created.path))?.concepts).toEqual(['国企改革'])
    const cleared = await upsertStockArchive(root, { code: stock.code, concepts: [] })
    expect(cleared.meta).not.toHaveProperty('concepts')
  })

  it('looks up new names once and updates metadata at the original path', async () => {
    const created = await upsertStockArchive(root, { code: '600519.SH' }, async (code) => {
      expect(code).toBe(stock.code)
      return { code, name: stock.name, exchange: 'SH', symbol: '600519.SH' }
    })
    expect(created).toMatchObject({
      created: true,
      meta: { code: stock.code, name: stock.name, status: 'watching' },
    })
    const patch = { name: stock.code, sector: '消费', status: 'holding', note: '复盘' } as const
    const updated = await upsertStockArchive(root, { code: stock.code, ...patch })
    expect(updated).toMatchObject({ created: false, path: created.path, meta: patch })
    const again = await upsertStockArchive(root, { code: stock.code, note: '' }, async () => {
      throw new Error('Unexpected lookup')
    })
    expect(again.meta.note).toBeUndefined()
    expect(again.meta.status).toBe('holding')
    expect(await scanStocksRoot(root)).toHaveLength(1)
    await expect(upsertStockArchive(root, { code: '600519.SZ' })).rejects.toThrow(/code/)
  })

  it('falls back to the code offline and serializes concurrent inserts by code', async () => {
    const offline = await upsertStockArchive(root, { code: stock.code }, async () => null)
    expect(offline.meta.name).toBe(stock.code)
    const results = await Promise.all(
      ['000001', '平安银行'].map((name) => upsertStockArchive(root, { code: '000001', name })),
    )
    expect(results.filter((result) => result.created)).toHaveLength(1)
    expect(results[0]!.path).toBe(results[1]!.path)
  })
})

describe('A-share tool storage and broadcasts', () => {
  const events: AshareStocksChangeEvent[] = []
  const run = (call: AshareToolCall) =>
    runAshareToolCall({
      userDataDir: join(base, 'data'),
      documentsDir: base,
      call,
      broadcast: (event) => events.push(event),
    })

  beforeEach(async () => {
    events.length = 0
    await setStocksRoot(join(base, 'data'), root)
  })

  it('broadcasts only newly created paths and reads matching stocks with their roles and plans', async () => {
    const { path } = await createStockProject(root, stock)
    const added = join(root, '000001-平安银行')
    expect(
      await run({
        kind: 'upsert_stock_archives',
        items: [
          { code: stock.code, sector: '消费', concepts: ['白酒', '国企改革'] },
          { code: '000001', name: '平安银行' },
        ],
        pinSectors: ['消费'],
      }),
    ).toMatchObject({ ok: true, data: { pinnedSectors: ['消费'] } })
    expect(events).toEqual([
      { kind: 'archive', addedPaths: [added], summary: '已更新短线档案（新增 1 只，更新 1 只）' },
    ])
    expect(await run({ kind: 'set_hot_sectors', pin: ['银行'], unpin: ['消费'] })).toEqual({
      ok: true,
      data: { pinnedSectors: ['银行'] },
    })
    expect(events[1]).toMatchObject({
      kind: 'hot-sectors',
      summary: expect.stringContaining('银行'),
    })
    const currentRole = { ...role, theme: '高端消费' }
    await updateStockRole(path, currentRole, 'stock')
    await writeStockPlan(path, plan)
    await addCustomSector(join(base, 'data'), '半导体')
    expect(
      await run({
        kind: 'read_stock_archives',
        code: stock.code,
        sector: '白酒',
        status: 'watching',
      }),
    ).toMatchObject({
      ok: true,
      data: {
        market: { code: 'MARKET' },
        pinnedSectors: ['银行'],
        customSectors: ['半导体'],
        stocks: [
          {
            code: stock.code,
            path,
            status: 'watching',
            sector: '消费',
            concepts: ['白酒', '国企改革'],
            currentRole,
            tradePlan: plan,
          },
        ],
      },
    })
    const compact = { kind: 'read_stock_archives', view: 'compact', limit: 1 } as const
    const page = await run(compact)
    expect(page).toMatchObject({ data: { total: 2, nextOffset: 1 } })
    if (!page.ok) throw new Error(page.error)
    expect(page.data).not.toHaveProperty('stocks.0.thesisSummary')
    expect(page.data).not.toHaveProperty('stocks.0.tradePlan')
    expect(await run({ ...compact, offset: 1 })).toMatchObject({ data: { nextOffset: null } })
    expect(await run({ ...compact, limit: 0 })).toMatchObject({ ok: false })
    expect(await run({ ...compact, view: 'full' })).toMatchObject({ ok: false })
    for (const sector of ['消费', '高端消费']) {
      expect(await run({ kind: 'read_stock_archives', sector })).toMatchObject({
        data: { stocks: [{ code: stock.code, concepts: ['白酒', '国企改革'] }] },
      })
    }
    expect(await run({ kind: 'read_stock_archives', code: '000001' })).toMatchObject({
      data: { stocks: [{ code: '000001', concepts: [] }] },
    })
    for (const filter of [{ status: 'closed' as const }, { sector: '银行', code: stock.code }]) {
      expect(await run({ kind: 'read_stock_archives', ...filter })).toMatchObject({
        data: { stocks: [] },
      })
    }
    expect(events).toHaveLength(2)
  })

  it('sets and clears roles by code or current workspace with single-use undo IDs', async () => {
    const { path } = await createStockProject(root, stock)
    const target = { kind: 'set_stock_research_role', sessionId: 's1', scope: 'both' } as const
    expect(await run({ ...target, projectPath: base, code: stock.code, role })).toMatchObject({
      ok: true,
    })
    expect(events[0]).toMatchObject({
      kind: 'role',
      summary: '已更新贵州茅台身位：核心',
      undoId: expect.any(String),
    })
    expect(await readStockMeta(path)).toMatchObject({
      currentRole: role,
      roleSnapshots: { s1: role },
    })
    expect(await run({ ...target, projectPath: path, role: null })).toMatchObject({ ok: true })
    expect((await readStockMeta(path))?.currentRole).toBeUndefined()
    expect(await undoStockRole(events[1]!.undoId!)).toMatchObject({
      currentRole: role,
      roleSnapshots: { s1: role },
    })
    await expect(undoStockRole(events[1]!.undoId!)).rejects.toThrow()
    expect(await run({ ...target, projectPath: base, role })).toMatchObject({ ok: false })
    expect(events).toHaveLength(2)
  })

  it('saves and deletes stock and market plans, broadcasting each write', async () => {
    const { path } = await createStockProject(root, stock)
    const call = { kind: 'save_stock_trade_plan', projectPath: path } as const
    expect(await run({ ...call, plan })).toMatchObject({
      ok: true,
      data: { undoId: expect.any(String), undoKind: 'plan' },
    })
    expect(await readStockPlan(path)).toMatchObject(plan)
    expect(await run({ ...call, code: stock.code, clear: true })).toMatchObject({ ok: true })
    expect(await readStockPlan(path)).toBeNull()
    expect(await run({ ...call, code: 'MARKET', plan })).toMatchObject({ ok: true })
    expect(await run({ kind: 'read_stock_archives' })).toMatchObject({
      data: { market: { tradePlan: plan } },
    })
    expect(await run({ ...call, code: 'MARKET', clear: true })).toMatchObject({ ok: true })
    expect(events.map(({ kind }) => kind)).toEqual(['plan', 'plan', 'plan', 'plan'])
    expect(events[0]!.summary).toContain(stock.name)
    expect(events[0]).toMatchObject({ undoId: expect.any(String), undoKind: 'plan' })
  })

  it('writes and clears research notes by code and reports only summaries in archive reads', async () => {
    const { path } = await createStockProject(root, stock)
    const call = { kind: 'save_stock_research_note', projectPath: base } as const
    const note = { coreLogic: '观察主题延续', details: '完整研究正文' }
    expect(await run({ ...call, code: stock.code, note })).toMatchObject({
      ok: true,
      data: { undoId: expect.any(String), undoKind: 'thesis' },
    })
    expect(await run({ ...call, code: 'MARKET', note })).toMatchObject({ ok: true })
    expect(await readStockThesis(path)).toMatchObject({ ...note, updatedBy: 'agent' })
    const result = await run({ kind: 'read_stock_archives' })
    const summary = { thesisSummary: expect.stringContaining(note.coreLogic) }
    expect(result).toMatchObject({ data: { stocks: [summary], market: summary } })
    expect(JSON.stringify(result)).not.toContain(note.details)
    expect(await run({ ...call, projectPath: path, clear: true })).toMatchObject({ ok: true })
    expect(await readStockThesis(path)).toBeNull()
    expect(events[2]).toMatchObject({
      kind: 'thesis',
      undoKind: 'thesis',
      undoId: expect.any(String),
    })
    expect(await undoStockThesis(events[2]!.undoId!)).toMatchObject(note)
  })

  it('merges partial AI notes under the folder lock and preserves handwritten text', async () => {
    const { path } = await createStockProject(root, stock)
    const original = {
      coreLogic: 'original',
      details: 'manual',
      invalidation: 'stop',
      timeline: [{ date: '2026-12-10', summary: 'first' }],
    }
    await writeStockThesis(path, original)
    const call = { kind: 'save_stock_research_note', projectPath: path } as const
    expect(await run({ ...call, note: { coreLogic: 'new' } })).toMatchObject({ ok: true })
    expect(await readStockThesis(path)).toMatchObject({ ...original, coreLogic: 'new' })
    const entry = { date: '2026-12-11', summary: 'second' }
    for (const result of await Promise.all([
      run({ ...call, note: { timeline: [...original.timeline, entry] } }),
      run({ ...call, note: { details: 'extra' } }),
    ]))
      expect(result).toMatchObject({ ok: true })
    expect(await readStockThesis(path)).toMatchObject({
      coreLogic: 'new',
      details: 'manual\n\nextra',
      timeline: [...original.timeline, entry],
    })
    expect(
      await run({ kind: 'read_stock_archives', code: stock.code, includeNote: true }),
    ).toMatchObject({ data: { stocks: [{ thesis: { details: 'manual\n\nextra' } }] } })
  })

  it('rejects confirmed closures from manual and agent plan writes', async () => {
    const { path } = await createStockProject(root, stock)
    await writeStockPlan(path, plan)
    for (const tradeDate of ['2026-12-13', '2026-10-01', '2027-01-02']) {
      const invalid = { ...plan, tradeDate }
      await expect(writeStockPlan(path, invalid)).rejects.toThrow()
      expect(
        await run({ kind: 'save_stock_trade_plan', projectPath: path, plan: invalid }),
      ).toMatchObject({ ok: false })
    }
    expect(await readStockPlan(path)).toMatchObject(plan)
  })

  it('rejects malformed batches and invalid targets before writes', async () => {
    const item = { code: stock.code, name: stock.name }
    for (const items of [[], Array(21).fill(item), [item, { code: 'invalid' }]]) {
      expect(await run({ kind: 'upsert_stock_archives', items })).toMatchObject({ ok: false })
    }
    expect(await run({ kind: 'set_hot_sectors', pin: [' '] })).toMatchObject({ ok: false })
    expect(
      await run({ kind: 'save_stock_trade_plan', projectPath: base, code: stock.code, plan }),
    ).toMatchObject({ ok: false })
    expect(await scanStocksRoot(root)).toEqual([])
    expect(events).toEqual([])
  })
})

describe('research note storage and stock file undo', () => {
  const note = { coreLogic: '原始逻辑', details: '手写正文\n第二行' }

  it('writes validated JSON, exports Markdown, reads in batches, and deletes both files', async () => {
    const { path } = await createStockProject(root, stock)
    const thesis = await writeStockThesis(path, note)
    expect(thesis).toMatchObject({ ...note, updatedBy: 'user' })
    expect(JSON.parse(await readFile(join(path, STOCK_THESIS_FILE), 'utf8'))).toEqual(thesis)
    const exportPath = join(path, STOCK_RESEARCH_NOTE_FILE)
    expect(await readFile(exportPath, 'utf8')).toContain(
      '> 本文件由 Kettu 自动导出供阅读，修改请通过 Kettu 研究笔记完成，直接编辑本文件不会自动写回。',
    )
    expect(await readFile(exportPath, 'utf8')).toContain(note.details)
    expect(await readStockThesisBatch([path, join(base, 'missing')])).toEqual({ [path]: thesis })
    await deleteStockThesis(path)
    expect(await readStockThesis(path)).toBeNull()
    await expect(readFile(exportPath)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('restores prior same-date Markdown, cleans a new date, and undoes a clear', async () => {
    const { path } = await createStockProject(root, stock)
    const prior = await writeStockPlan(path, plan)
    const priorFile = join(path, 'plans', `${plan.tradeDate}.md`)
    const priorText = await readFile(priorFile, 'utf8')
    const same = await saveStockPlanWithUndo(path, { ...plan, notes: 'same-date AI edit' })
    expect(await undoStockPlan(same.undoId)).toEqual(prior)
    expect(await readFile(priorFile, 'utf8')).toBe(priorText)
    const next = await saveStockPlanWithUndo(path, { ...plan, tradeDate: '2026-12-15' })
    expect(await undoStockPlan(next.undoId)).toEqual(prior)
    expect(await readdir(join(path, 'plans'))).toEqual(['2026-12-14.md'])
    const cleared = await clearStockPlanWithUndo(path)
    expect(await readStockPlan(path)).toBeNull()
    expect(await undoStockPlan(cleared.undoId)).toEqual(prior)
    expect(await readFile(priorFile, 'utf8')).toBe(priorText)
  })

  it('restores a note and export and rejects reuse of its undo ID', async () => {
    const { path } = await createStockProject(root, stock)
    const previous = await writeStockThesis(path, note)
    const changed = await saveStockThesisWithUndo(path, { coreLogic: 'AI revised' }, 'agent')
    expect(await undoStockThesis(changed.undoId)).toEqual(previous)
    expect(await readFile(join(path, STOCK_RESEARCH_NOTE_FILE), 'utf8')).toContain(note.details)
    await expect(undoStockThesis(changed.undoId)).rejects.toThrow(/no longer/)
    const cleared = await clearStockThesisWithUndo(path)
    expect(await undoStockThesis(cleared.undoId)).toEqual(previous)
  })

  it('rejects undo after later manual mutations and after an edit made outside Kettu', async () => {
    const { path } = await createStockProject(root, stock)
    const changedPlan = await saveStockPlanWithUndo(path, plan)
    await writeStockPlan(path, { ...plan, notes: 'manual plan' })
    await expect(undoStockPlan(changedPlan.undoId)).rejects.toThrow(/no longer/)
    expect(await readStockPlan(path)).toMatchObject({ notes: 'manual plan' })

    const changedThesis = await saveStockThesisWithUndo(path, note, 'agent')
    await writeStockThesis(path, { coreLogic: 'manual note' })
    await expect(undoStockThesis(changedThesis.undoId)).rejects.toThrow(/no longer/)
    expect(await readStockThesis(path)).toMatchObject({ coreLogic: 'manual note' })

    const externalPlan = await saveStockPlanWithUndo(path, plan)
    await writeFile(
      join(path, STOCK_PLAN_FILE),
      JSON.stringify({ ...externalPlan.plan, notes: 'external plan' }),
    )
    await expect(undoStockPlan(externalPlan.undoId)).rejects.toThrow(/changed since/)
    expect(await readStockPlan(path)).toMatchObject({ notes: 'external plan' })

    const externalThesis = await saveStockThesisWithUndo(path, note, 'agent')
    await writeFile(
      join(path, STOCK_THESIS_FILE),
      JSON.stringify({ ...externalThesis.thesis, coreLogic: 'external note' }),
    )
    await expect(undoStockThesis(externalThesis.undoId)).rejects.toThrow(/changed since/)
    expect(await readStockThesis(path)).toMatchObject({ coreLogic: 'external note' })
  })

  it('serializes a racing manual write and undo without replacing the manual note', async () => {
    const { path } = await createStockProject(root, stock)
    const { undoId } = await saveStockThesisWithUndo(path, note, 'agent')
    const manual = { coreLogic: 'concurrent manual note' }
    const results = await Promise.allSettled([
      writeStockThesis(path, manual),
      undoStockThesis(undoId),
    ])
    expect(results[0].status).toBe('fulfilled')
    expect(await readStockThesis(path)).toMatchObject(manual)
    expect(await readFile(join(path, STOCK_RESEARCH_NOTE_FILE), 'utf8')).toContain(manual.coreLogic)
  })
})

describe('stock chat storage', () => {
  function chat(projectPath: string): SyncStockChatInput {
    return {
      projectPath,
      sessionId: 'session-abcd1234',
      title: '盘前观察',
      tradeDate: '2026-12-11',
      phase: 'pre',
      agentName: 'Codex',
      turns: [
        { role: 'user', markdown: '观察量价' },
        { role: 'agent', markdown: '等待触发条件', at: 0 },
      ],
    }
  }

  it('writes Markdown and removes stale title, date, and phase exports for the same session', async () => {
    const { path } = await createStockProject(root, stock)
    const input = chat(path)
    const first = await syncStockChat(input)
    expect(first).toBe(join(path, 'chats', '2026-12-11-pre-盘前观察-abcd1234.md'))
    expect(await readFile(first, 'utf8')).toContain('session_id: "session-abcd1234"')
    const unrelated = await syncStockChat({
      ...input,
      sessionId: 'session-other123',
      title: '其他观察',
    })
    const second = await syncStockChat({
      ...input,
      title: '盘后复盘',
      tradeDate: '2026-12-14',
      phase: 'post',
    })
    expect((await readdir(join(path, 'chats'))).sort()).toEqual(
      [second, unrelated].map((file) => file.split(/[/\\]/).at(-1)!).sort(),
    )
    expect(await readFile(second, 'utf8')).toContain('## Codex\n\n等待触发条件')
    await expect(readFile(first)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('serializes same-session exports and supports market workspaces and empty turns', async () => {
    const { path } = await ensureMarketWorkspace(root)
    const input = chat(path)
    await Promise.all([
      syncStockChat(input),
      syncStockChat({ ...input, title: '盘后复盘', turns: [] }),
    ])
    expect(await readdir(join(path, 'chats'))).toEqual(['2026-12-11-pre-盘后复盘-abcd1234.md'])
  })

  it('sanitizes filenames and rejects untrusted paths, sessions, phases, dates, and oversized turns', async () => {
    const { path } = await createStockProject(root, stock)
    const input = chat(path)
    expect(await syncStockChat({ ...input, title: '../../盘前:观察' })).toContain(
      '/chats/2026-12-11-pre-',
    )
    await mkdir(join(base, 'ordinary'))
    await expect(syncStockChat({ ...input, projectPath: join(base, 'ordinary') })).rejects.toThrow(
      /workspace/,
    )
    for (const patch of [
      { projectPath: 'relative' },
      { projectPath: `${path}\0` },
      { sessionId: '../escape' },
      { sessionId: 'abc' },
      { phase: 'invalid' },
      { tradeDate: '2026-02-29' },
      { turns: Array(1_001).fill({ role: 'user', markdown: '' }) },
      { turns: [{ role: 'user', markdown: 'a'.repeat(200_001) }] },
      { turns: [{ role: 'system', markdown: '' }] },
      { turns: [{ role: 'user', markdown: '\0' }] },
      { turns: [{ role: 'user', markdown: '', at: NaN }] },
    ]) {
      await expect(syncStockChat({ ...input, ...patch })).rejects.toThrow()
    }
  })
})

describe('trade plan storage', () => {
  it('writes both atomic files, reads batches, keeps earlier dates, and deletes the current pair', async () => {
    const { path } = await createStockProject(root, stock)
    expect(await readStockPlan(path)).toBeNull()
    const written = await writeStockPlan(path, plan)
    expect(written).toMatchObject({ ...plan, version: 1 })
    expect(written.updatedAt).toBeGreaterThan(0)
    expect(JSON.parse(await readFile(join(path, STOCK_PLAN_FILE), 'utf8'))).toEqual(written)
    const markdown = await readFile(join(path, 'plans', '2026-12-14.md'), 'utf8')
    for (const heading of [
      '超预期买点',
      '不及预期止损',
      '支撑位',
      '压力位',
      '仓位上限',
      '失效条件',
      '补充纪律',
    ])
      expect(markdown).toContain(heading)
    expect(markdown).toContain('不追高\n不加杠杆')
    expect(await readStockPlanBatch([path, join(base, 'missing')])).toEqual({ [path]: written })
    await writeStockPlan(path, { ...plan, notes: '控制仓位' })
    expect(await readdir(join(path, 'plans'))).toEqual(['2026-12-14.md'])
    await writeStockPlan(path, { ...plan, tradeDate: '2026-12-15' })
    await deleteStockPlan(path)
    expect(await readStockPlan(path)).toBeNull()
    expect(await readdir(join(path, 'plans'))).toEqual(['2026-12-14.md'])
    expect(await readdir(path)).not.toContain(STOCK_PLAN_FILE)
    await deleteStockPlan(path)
    expect((await readdir(path)).some((file) => file.endsWith('.tmp'))).toBe(false)
    expect(await readStockPlanBatch([path])).toEqual({})
  })

  it('rejects invalid plan payloads, unrecognized workspaces, and corrupted saved plans', async () => {
    const { path } = await createStockProject(root, stock)
    await expect(writeStockPlan(path, { ...plan, version: 1 })).rejects.toThrow(/Unexpected/)
    await expect(
      writeStockPlan(path, { ...plan, buyTrigger: '', stopLossTrigger: '' }),
    ).rejects.toThrow(/trigger/)
    await mkdir(join(base, 'ordinary'))
    await expect(writeStockPlan(join(base, 'ordinary'), plan)).rejects.toThrow(/workspace/)
    await writeFile(join(path, STOCK_PLAN_FILE), '{}')
    await expect(readStockPlan(path)).rejects.toThrow()
    expect(await readStockPlanBatch([path])).toEqual({})
  })
})

describe('filesystem guards', () => {
  it('rejects symlink roots, workspace folders, metadata, and export directories', async () => {
    const { path } = await createStockProject(root, stock)
    const alias = join(base, 'alias')
    await symlink(root, alias, 'dir')
    await expect(ensureStocksRootDir(alias)).rejects.toThrow(/directory/)
    await symlink(path, join(root, '000001-平安银行'), 'dir')
    await expect(
      createStockProject(root, { ...stock, code: '000001', name: '平安银行' }),
    ).rejects.toThrow(/directory/)
    const outside = join(base, 'outside')
    await mkdir(outside)
    await rm(join(path, 'chats'), { recursive: true })
    await symlink(outside, join(path, 'chats'), 'dir')
    await expect(
      syncStockChat({
        projectPath: path,
        sessionId: 'session-abcd1234',
        title: '复盘',
        tradeDate: '2026-12-11',
        turns: [],
      }),
    ).rejects.toThrow(/directory/)
    await symlink(outside, join(path, 'plans'), 'dir')
    await expect(writeStockPlan(path, plan)).rejects.toThrow(/directory/)
    expect(await readdir(outside)).toEqual([])
    const savedMeta = join(outside, STOCK_META_FILE)
    await writeFile(savedMeta, await readFile(join(path, STOCK_META_FILE)))
    await rm(join(path, STOCK_META_FILE))
    await symlink(savedMeta, join(path, STOCK_META_FILE), 'file')
    await expect(updateStockMeta(path, { status: 'holding' })).rejects.toThrow(/regular/)
    expect((JSON.parse(await readFile(savedMeta, 'utf8')) as { status: string }).status).toBe(
      'watching',
    )
  })

  it('rejects symlink plan and chat targets without modifying their destinations', async () => {
    const { path } = await createStockProject(root, stock)
    const outside = join(base, 'outside.md')
    await writeFile(outside, 'unchanged')
    await symlink(outside, join(path, STOCK_PLAN_FILE), 'file')
    await expect(writeStockPlan(path, plan)).rejects.toThrow(/regular/)
    await expect(deleteStockPlan(path)).rejects.toThrow(/regular/)
    await symlink(outside, join(path, 'chats', '2026-12-11-pre-复盘-abcd1234.md'), 'file')
    await expect(
      syncStockChat({
        projectPath: path,
        sessionId: 'session-abcd1234',
        title: '复盘',
        tradeDate: '2026-12-11',
        phase: 'pre',
        turns: [],
      }),
    ).rejects.toThrow(/regular/)
    expect(await readFile(outside, 'utf8')).toBe('unchanged')
  })
})

describe('role storage and undo', () => {
  it('updates stock and session together and restores both previous values once', async () => {
    const { path } = await createStockProject(root, stock)
    await updateStockRole(path, role, 'stock')
    const sessionRole = { theme: '消费', role: '观察' }
    await updateStockRole(path, sessionRole, 'session', 'session-abcd1234')
    const changed = await updateStockRole(
      path,
      { theme: '消费', role: '跟踪' },
      'both',
      'session-abcd1234',
    )
    expect(changed.meta.roleSnapshots?.['session-abcd1234'].role).toBe('跟踪')
    const restored = await undoStockRole(changed.undoId)
    expect(restored.currentRole).toEqual(role)
    expect(restored.roleSnapshots?.['session-abcd1234']).toEqual(sessionRole)
    await expect(undoStockRole(changed.undoId)).rejects.toThrow(/no longer/)
  })

  it('removes newly added values on undo and preserves independent session changes', async () => {
    const { path } = await createStockProject(root, stock)
    const first = await updateStockRole(path, role, 'both', 'session-abcd1234')
    await updateStockRole(path, role, 'session', 'session-other123')
    const restored = await undoStockRole(first.undoId)
    expect(restored.currentRole).toBeUndefined()
    expect(restored.roleSnapshots).toEqual({ 'session-other123': role })
  })

  it('invalidates overlapping edits and rejects invalid scope, session, or market targets', async () => {
    const { path } = await createStockProject(root, stock)
    const first = await updateStockRole(path, role, 'stock')
    await updateStockRole(path, { theme: '消费', role: '观察' }, 'stock')
    await expect(undoStockRole(first.undoId)).rejects.toThrow(/no longer/)
    await expect(updateStockRole(path, role, 'session')).rejects.toThrow(/scope/)
    await expect(updateStockRole(path, role, 'session', '../bad')).rejects.toThrow(/session/)
    const market = await ensureMarketWorkspace(root)
    await expect(updateStockRole(market.path, role, 'stock')).rejects.toThrow(/stock workspace/)
  })

  it('refuses undo after a direct external metadata edit', async () => {
    const { path } = await createStockProject(root, stock)
    const changed = await updateStockRole(path, role, 'stock')
    await writeFile(
      join(path, STOCK_META_FILE),
      JSON.stringify({ ...changed.meta, currentRole: { theme: '消费', role: '观察' } }),
    )
    await expect(undoStockRole(changed.undoId)).rejects.toThrow(/changed since/)
    expect((await readStockMeta(path))?.currentRole?.role).toBe('观察')
  })
})

describe('Tencent quote parsing without network', () => {
  it('extracts a real quote name only when prefix and both codes match', () => {
    expect(parseTencentQuoteName('v_sh600519="1~贵州茅台~600519~";', '600519')).toBe('贵州茅台')
    expect(parseTencentQuoteName('v_sz000001="51~平安银行~000001~";\n', '000001')).toBe('平安银行')
  })

  it.each([
    '',
    'v_pv_none_match="1";',
    'v_sh600519="";',
    'v_sh600519="1~~600519";',
    'v_sh600519="1~贵州茅台~000001";',
    'v_sz600519="1~贵州茅台~600519";',
    'v_sh600519="1~贵州\0茅台~600519";',
    'v_sh600519="1~贵州茅台~600519";garbage',
  ])('rejects invalid quote %j', (text) => {
    expect(parseTencentQuoteName(text, '600519')).toBeNull()
  })

  it('returns null for invalid lookup inputs before any fetch', async () => {
    for (const code of [undefined, null, {}, '60051', '600519.SZ'])
      expect(await lookupStockByCode(code)).toBeNull()
  })
})

describe('archive identity', () => {
  it('shares one code across manual and tool creates without overwriting an active position', async () => {
    const first = await createStockProject(root, { ...stock, status: 'holding' })
    const second = await createStockProject(root, { ...stock, name: '另一名称' })
    expect(second.path).toBe(first.path)
    expect(second.meta.status).toBe('holding')
    await updateStockMeta(first.path, { status: 'closed' })
    expect((await createStockProject(root, stock)).meta.status).toBe('watching')
    const [manual, tool] = await Promise.all([
      createStockProject(root, { ...stock, code: '000001' }),
      upsertStockArchive(root, { code: '000001', name: '平安银行' }),
    ])
    expect(manual.path).toBe(tool.path)
  })
  it('refuses ambiguous codes without touching either archive', async () => {
    const first = await createStockProject(root, stock)
    const copy = join(root, 'copy')
    await mkdir(copy)
    await writeFile(join(copy, STOCK_META_FILE), JSON.stringify(first.meta))
    await expect(upsertStockArchive(root, { code: stock.code, note: 'changed' })).rejects.toThrow(
      /600519/,
    )
    await expect(createStockProject(root, stock)).rejects.toThrow(/600519/)
    expect((await scanStocksRoot(root)).map((x) => x.meta.note)).toEqual([undefined, undefined])
  })
})
