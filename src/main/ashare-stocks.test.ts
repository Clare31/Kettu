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
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  type CreateStockProjectInput,
  type SyncStockChatInput,
} from '@shared/ashare-stocks'
import {
  createStockProject,
  deleteStockPlan,
  ensureMarketWorkspace,
  ensureStocksRootDir,
  getStocksRoot,
  lookupStockByCode,
  parseStockProjectMeta,
  parseTencentQuoteName,
  readStockMeta,
  readStockMetaBatch,
  readStockPlan,
  readStockPlanBatch,
  scanStocksRoot,
  setStocksRoot,
  syncStockChat,
  undoStockRole,
  updateStockMeta,
  updateStockRole,
  writeStockPlan,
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

  it('rejects malformed metadata and inputs', async () => {
    const { meta } = await createStockProject(root, stock)
    for (const raw of [
      null,
      [],
      { ...meta, version: 2 },
      { ...meta, symbol: '600519.SZ' },
      { ...meta, name: '\0' },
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
      { ...stock, extra: true },
    ]) {
      await expect(createStockProject(root, input)).rejects.toThrow()
    }
    await expect(readStockMetaBatch(Array(501).fill(root))).rejects.toThrow(/500/)
    await expect(readStockMetaBatch(['relative'])).rejects.toThrow(/absolute/)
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
