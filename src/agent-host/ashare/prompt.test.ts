import { mkdtemp, rm, writeFile, symlink, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  type StockProjectMeta,
  type StockTradePlan,
} from '@shared/ashare-stocks'
import { buildAshareWorkspacePrompt, readAshareWorkspacePrompt } from './prompt'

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
