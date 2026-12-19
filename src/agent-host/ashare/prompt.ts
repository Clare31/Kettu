import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  parseStockProjectMeta,
  parseStockThesis,
  parseStockTradePlan,
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  STOCK_THESIS_FILE,
  stockProfileFacts,
  type StockProjectMeta,
  type StockThesis,
  type StockTradePlan,
} from '@shared/ashare-stocks'
import { ashareResearchGuide } from './research-guide'
import { readStockJson, type StockSnapshot } from './snapshot'

export type StockWorkspaceProbe = 'stock' | 'not_stock' | 'error'

export async function probeStockWorkspaceDir(
  dir: string | null | undefined,
): Promise<StockWorkspaceProbe> {
  if (!dir) return 'not_stock'
  try {
    return (await lstat(join(dir, STOCK_META_FILE))).isFile() ? 'stock' : 'not_stock'
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    if (code === 'ENOENT' || code === 'ENOTDIR') return 'not_stock'
    return 'error'
  }
}

export async function isStockWorkspaceDir(dir: string | null | undefined): Promise<boolean> {
  return (await probeStockWorkspaceDir(dir)) === 'stock'
}

export function stockFacts(
  meta: StockProjectMeta,
  plan: StockTradePlan | null | undefined,
  now = new Date(),
  thesis: StockThesis | null | undefined,
): string[] {
  return stockProfileFacts(meta, plan, now, thesis)
}

export function buildAshareWorkspacePrompt(
  meta: StockProjectMeta,
  plan: StockTradePlan | null | undefined,
  now = new Date(),
  thesis?: StockThesis | null,
): string {
  const lines =
    meta.kind === 'stock'
      ? [
          '作为 A 股个股研究助手，结合用户的问题解释短线与波段走势。涨跌幅带正负号，多标的对比可用表格。',
          '更新板块、身位或预案时调用 upsert_stock_archives、set_hot_sectors、set_stock_research_role、save_stock_trade_plan，不要手工改写档案或预案文件。',
        ]
      : [
          '作为 A 股大盘研究助手，以 15 分钟盘后复盘为主，聚焦情绪周期、主线轮动、连板梯队与次日竞价。',
          '同步热门主线、添加自选股或保存大盘策略预案时，调用 set_hot_sectors、upsert_stock_archives、save_stock_trade_plan(code="MARKET")。',
        ]
  return [
    '<ashare-trading-context>',
    ...stockFacts(meta, plan, now, thesis),
    ...lines,
    '用投研语言说明查询进展，避免代码路径和编程术语。只有用户要求更新时才写入档案或预案。',
    '长期研究笔记是有日期的研究判断，新核实的事实优先。通过 save_stock_research_note 仅提交变更字段，详细笔记和演变记录追加保存，保留原有手写内容。',
    '优先用已提供的档案，缺失、可能变化或用户要求刷新时再查。批量筛选用 read_stock_archives(view="compact") 按 nextOffset 翻页，单股详查用 code。历史行情不能当实时数据。仅当用户明确要求参考某条过往研究对话时才调用 request_stock_history（按股票/北京交易日/时段发起只读授权），日常跨股查档案和行情直接用 read_stock_archives 等工具。写入工具未直接列出时先查 read_kettu_guide，再用 call_kettu_tool 调用。',
    ...ashareResearchGuide(meta.kind),
    '</ashare-trading-context>',
  ].join('\n')
}

export async function readCurrentStock(path: string, now: Date): Promise<StockSnapshot | null> {
  try {
    if (!(await lstat(path)).isDirectory()) return null
    const meta = parseStockProjectMeta(await readStockJson(join(path, STOCK_META_FILE)))
    if (!meta) return null
    let plan: StockTradePlan | null | undefined = null
    try {
      plan = parseStockTradePlan(await readStockJson(join(path, STOCK_PLAN_FILE)))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') plan = undefined
    }
    let thesis: StockThesis | null | undefined = null
    try {
      thesis = parseStockThesis(await readStockJson(join(path, STOCK_THESIS_FILE)))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') thesis = undefined
    }
    return { meta, plan, thesis, at: now.getTime() }
  } catch {
    return null
  }
}

export async function readAshareWorkspacePrompt(
  path: string | null | undefined,
  now = new Date(),
): Promise<string | null> {
  const current = path && (await readCurrentStock(path, now))
  return current
    ? buildAshareWorkspacePrompt(current.meta, current.plan, now, current.thesis)
    : null
}
