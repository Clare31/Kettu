import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  STOCK_THESIS_FILE,
  stockProfileKeyOf,
  type StockProjectMeta,
  type StockTradePlan,
} from '@shared/ashare-stocks'
import {
  buildAshareWorkspacePrompt,
  isStockWorkspaceDir,
  readAshareWorkspacePrompt,
} from './prompt'
import { prepareStockContext } from './context'

const stock: StockProjectMeta = {
  version: 1,
  kind: 'stock',
  code: '600519',
  symbol: '600519.SH',
  name: '贵州茅台',
  status: 'watching',
  createdDate: '2026-12-11',
  sector: '消费',
  concepts: ['白酒'],
  currentRole: { theme: '消费', role: '中军', reason: '承接' },
  note: '观察量价',
}
const market: StockProjectMeta = {
  version: 1,
  kind: 'market',
  code: 'MARKET',
  symbol: null,
  name: '大盘每日复盘',
  status: 'watching',
  createdDate: '2026-12-11',
}
const plan: StockTradePlan = {
  version: 1,
  updatedAt: 1,
  tradeDate: '2026-12-14',
  buyTrigger: '突破',
  stopLossTrigger: '跌破',
  supportLevel: '支撑',
}
const now = new Date('2026-12-11T07:30:00Z')
const dirs: string[] = []
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('A-share workspace context', () => {
  it('includes stock snapshot, role, concepts and existing plan', () => {
    const prompt = buildAshareWorkspacePrompt(stock, plan, now)
    for (const value of [
      '600519.SH',
      '白酒',
      '中军',
      '承接',
      '观察量价',
      '2026-12-14',
      '突破',
      '跌破',
      '支撑',
      'If-Then',
    ])
      expect(prompt).toContain(value)
  })
  it('builds a market review with an optional plan', () => {
    expect(buildAshareWorkspacePrompt(market, null, now)).toContain('A 股大盘每日复盘')
    expect(buildAshareWorkspacePrompt(market, null, now)).not.toContain('已有预案')
    expect(buildAshareWorkspacePrompt(market, plan, now)).toContain('突破')
  })
  it('reads valid stock and market folders and tolerates missing or malformed files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'kettu-ashare-prompt-'))
    dirs.push(dir)
    expect(await readAshareWorkspacePrompt(null, now)).toBeNull()
    expect(await readAshareWorkspacePrompt(dir, now)).toBeNull()
    await writeFile(join(dir, STOCK_META_FILE), '{')
    expect(await readAshareWorkspacePrompt(dir, now)).toBeNull()
    await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(stock))
    await writeFile(join(dir, STOCK_PLAN_FILE), JSON.stringify(plan))
    expect(await readAshareWorkspacePrompt(dir, now)).toContain('突破')
    await writeFile(join(dir, STOCK_PLAN_FILE), '{')
    expect(await readAshareWorkspacePrompt(dir, now)).not.toContain('已有预案')
    await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(market))
    expect(await readAshareWorkspacePrompt(dir, now)).toContain('大盘每日复盘')
  })
})

it('keeps first-turn data separate from live changes and legacy session roles', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-context-'))
  dirs.push(dir)
  const file = join(dir, STOCK_META_FILE)
  await writeFile(file, JSON.stringify(stock))
  await writeFile(join(dir, STOCK_PLAN_FILE), JSON.stringify(plan))
  const { prepareStockContext } = await import('./context')
  const args = { path: dir, id: 'session-1', first: true, now }
  const initial = await prepareStockContext(args)
  expect(initial?.text).toContain('中军')
  expect(await prepareStockContext({ ...args, previous: initial?.state })).toBeNull()
  const withMemory = { ...args, memory: 'morning analysis', memoryRevision: 'v1' }
  const injected = await prepareStockContext({ ...withMemory, previous: initial?.state })
  expect(injected?.text).toContain('morning analysis')
  expect(await prepareStockContext({ ...withMemory, previous: injected?.state })).toBeNull()
  const edited = await prepareStockContext({
    ...args,
    previous: injected?.state,
    memory: 'corrected analysis',
    memoryRevision: 'v2',
  })
  expect(edited?.text).toContain('corrected analysis')
  expect(edited?.text).not.toContain('morning analysis')
  const cleared = await prepareStockContext({ ...args, previous: edited?.state })
  expect(cleared?.text).toContain('已移除')
  expect(await prepareStockContext({ ...args, previous: cleared?.state })).toBeNull()
  await writeFile(
    file,
    JSON.stringify({
      ...stock,
      status: 'holding',
      currentRole: undefined,
      roleSnapshots: { legacy: { theme: '消费', role: '补涨' } },
    }),
  )
  await rm(join(dir, STOCK_PLAN_FILE))
  const current = await prepareStockContext({ ...args, first: false, previous: initial?.state })
  expect(current?.text).toContain('持仓中')
  expect(current?.text).toContain('无预案')
  expect(current?.text).toContain('当前身位：未设')
  expect(current?.text).not.toContain('观察量价')
  const tomorrow = await prepareStockContext({
    ...args,
    first: false,
    previous: current?.state,
    now: new Date('2026-12-12T01:00:00Z'),
  })
  expect(tomorrow?.text).toContain('2026-12-12')
  expect(tomorrow?.text).not.toContain('无预案')
  const reopened = await prepareStockContext({ ...args, first: false })
  expect(reopened?.text).toContain('中军')
  expect(reopened?.text).toContain('突破')
  expect(reopened?.text).toContain('持仓中')
  const legacy = await prepareStockContext({ ...args, id: 'legacy', first: false })
  expect(legacy?.text).toContain('补涨')
})

it('does not follow a snapshot directory symlink or backfill an old session', async () => {
  const { prepareStockContext } = await import('./context')
  const dir = await mkdtemp(join(tmpdir(), 'ashare-link-'))
  const outside = await mkdtemp(join(tmpdir(), 'ashare-outside-'))
  dirs.push(dir, outside)
  await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(stock))
  const args = { path: dir, id: 'session-1', now }
  await prepareStockContext({ ...args, first: false })
  expect(await readdir(dir)).toEqual([STOCK_META_FILE])
  await symlink(outside, join(dir, 'snapshots'), 'dir')
  await prepareStockContext({ ...args, first: true })
  expect(await readdir(outside)).toEqual([])
})

it('injects only the live thesis summary and keeps the original snapshot', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-thesis-context-'))
  dirs.push(dir)
  const file = join(dir, STOCK_THESIS_FILE)
  const firstThesis = {
    version: 1,
    updatedAt: now.getTime(),
    updatedBy: 'user',
    coreLogic: '初始逻辑',
    details: '不要注入正文',
  }
  await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(stock))
  await writeFile(join(dir, STOCK_PLAN_FILE), JSON.stringify(plan))
  await writeFile(file, JSON.stringify(firstThesis))
  const args = { path: dir, id: 'session-1', first: true, now }
  const initial = await prepareStockContext(args)
  expect(initial?.text).toContain('初始逻辑')
  expect(initial?.text).not.toContain(firstThesis.details)
  await writeFile(
    file,
    JSON.stringify({ ...firstThesis, details: '仅改正文', updatedAt: now.getTime() + 1000 }),
  )
  expect(await prepareStockContext({ ...args, first: false, previous: initial?.state })).toBeNull()
  await writeFile(file, JSON.stringify({ ...firstThesis, coreLogic: '更新逻辑' }))
  const changed = await prepareStockContext({ ...args, first: false, previous: initial?.state })
  expect(changed?.text).toContain('更新逻辑')
  expect(changed?.text).not.toMatch(/初始逻辑|已有预案|贵州茅台/)
  const reopened = await prepareStockContext({ ...args, first: false })
  expect(reopened?.text).toContain('初始逻辑')
  expect(reopened?.text).toContain('更新逻辑')
  await writeFile(file, '{')
  const bad = await prepareStockContext({ ...args, first: false, previous: changed?.state })
  expect(bad?.text).toContain('长期研究笔记读取失败，请重新核实')
  expect(bad?.state.current.join('\n')).toMatch(/贵州茅台[\s\S]*已有预案/)
  await rm(file)
  expect(
    (await prepareStockContext({ ...args, first: false, previous: bad?.state }))?.text,
  ).toContain('无长期研究笔记')
})

it('reads a pre-thesis snapshot and labels lunch and unconfirmed weekdays', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-old-snapshot-'))
  dirs.push(dir)
  await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(stock))
  await writeFile(join(dir, STOCK_PLAN_FILE), JSON.stringify(plan))
  const args = { path: dir, id: 'legacy-snapshot', now: new Date('2026-12-11T03:30:00Z') }
  const snapshotDir = join(dir, 'snapshots')
  await mkdir(snapshotDir)
  const hash = createHash('sha256').update(args.id).digest('hex')
  await writeFile(
    join(snapshotDir, `${hash}.json`),
    JSON.stringify({ version: 1, id: args.id, meta: stock, plan, at: args.now.getTime() }),
  )
  const reopened = await prepareStockContext({
    ...args,
    first: false,
    now: new Date('2027-01-04T04:00:00Z'),
  })
  expect(reopened?.state.history).toMatch(/已有预案[\s\S]*无长期研究笔记/)
  expect(reopened?.state.history).toContain('午间休市')
  expect(reopened?.text).toContain('2027-01-04（午间休市）（交易日待确认）')
})

it('labels plan validity in both stock and market context', () => {
  for (const meta of [stock, market]) {
    expect(buildAshareWorkspacePrompt(meta, plan, now)).toContain('预案（2026-12-14，有效）')
    expect(buildAshareWorkspacePrompt(meta, plan, new Date('2026-12-14T07:00:00Z'))).toContain(
      '已过目标日',
    )
    expect(buildAshareWorkspacePrompt(meta, { ...plan, tradeDate: '2027-01-04' }, now)).toContain(
      '待确认',
    )
  }
})

it('computes profile keys only from injected facts and fails closed on corrupted stock files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-profile-key-'))
  const plainDir = await mkdtemp(join(tmpdir(), 'ashare-plain-'))
  dirs.push(dir, plainDir)
  expect(await isStockWorkspaceDir(plainDir)).toBe(false)
  expect(await isStockWorkspaceDir(null)).toBe(false)

  await writeFile(join(dir, STOCK_META_FILE), '{broken')
  expect(await isStockWorkspaceDir(dir)).toBe(true)
  const brokenMetaWithMem = await prepareStockContext({
    path: dir,
    id: 's-broken',
    first: true,
    memory: 'selected summary',
    memoryRevision: 'rev-1',
    now,
  })
  expect(brokenMetaWithMem?.profileStatus).toBe('read_failed')
  expect(brokenMetaWithMem?.profileKey).toBeUndefined()
  expect(brokenMetaWithMem?.memoryChanged).toBe(true)
  expect(brokenMetaWithMem?.text).toContain('当前档案读取失败')
  expect(brokenMetaWithMem?.text).toContain('selected summary')

  const removedWithBrokenMeta = await prepareStockContext({
    path: dir,
    id: 's-broken',
    first: false,
    previous: brokenMetaWithMem?.state,
    now,
  })
  expect(removedWithBrokenMeta?.profileStatus).toBe('read_failed')
  expect(removedWithBrokenMeta?.memoryChanged).toBe(true)
  expect(removedWithBrokenMeta?.text).toContain('已移除历史研究摘要')

  const baseThesis = {
    version: 1 as const,
    updatedAt: now.getTime(),
    updatedBy: 'user' as const,
    coreLogic: '核心逻辑 A',
    details: '正文 1',
  }
  const key1 = stockProfileKeyOf(stock, plan, now, baseThesis)
  const keyDetailsOnly = stockProfileKeyOf(stock, plan, now, {
    ...baseThesis,
    details: '正文 2（不影响摘要键）',
    updatedAt: now.getTime() + 5000,
  })
  const keyPlanChanged = stockProfileKeyOf(
    stock,
    { ...plan, buyTrigger: '回踩确认' },
    now,
    baseThesis,
  )
  expect(keyDetailsOnly).toBe(key1)
  expect(keyPlanChanged).not.toBe(key1)

  await writeFile(join(dir, STOCK_META_FILE), JSON.stringify(stock))
  await writeFile(join(dir, STOCK_PLAN_FILE), '{bad-plan')
  const brokenPlan = await prepareStockContext({ path: dir, id: 's-plan', first: true, now })
  expect(brokenPlan?.profileStatus).toBe('read_failed')
  expect(brokenPlan?.profileKey).toBeUndefined()
  expect(brokenPlan?.profileChanged).toBe(true)

  await writeFile(join(dir, STOCK_PLAN_FILE), JSON.stringify(plan))
  await writeFile(join(dir, STOCK_THESIS_FILE), '{bad-thesis')
  const brokenThesis = await prepareStockContext({ path: dir, id: 's-plan', first: false, now })
  expect(brokenThesis?.profileStatus).toBe('read_failed')
  expect(brokenThesis?.profileKey).toBeUndefined()
})

it('distinguishes stock, missing, and unreadable workspace probes', async () => {
  const { probeStockWorkspaceDir } = await import('./prompt')
  const { chmod } = await import('node:fs/promises')
  const dir = await mkdtemp(join(tmpdir(), 'kettu-probe-'))
  dirs.push(dir)

  expect(await probeStockWorkspaceDir(null)).toBe('not_stock')
  expect(await probeStockWorkspaceDir(dir)).toBe('not_stock')

  await writeFile(join(dir, STOCK_META_FILE), '{broken')
  expect(await probeStockWorkspaceDir(dir)).toBe('stock')

  const locked = await mkdtemp(join(tmpdir(), 'kettu-probe-locked-'))
  dirs.push(locked)
  await writeFile(join(locked, STOCK_META_FILE), JSON.stringify(stock))
  await chmod(locked, 0o000)
  try {
    const probed = await probeStockWorkspaceDir(locked)
    if (process.getuid?.() !== 0) {
      expect(probed).toBe('error')
    }
  } finally {
    await chmod(locked, 0o700)
  }
})
