import { lstat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  formatStockThesisSummary,
  inferAshareMarketPhase,
  planDateLabel,
  parseStockProjectMeta,
  parseStockThesis,
  parseStockTradePlan,
  STOCK_META_FILE,
  STOCK_PLAN_FILE,
  STOCK_THESIS_FILE,
  type StockProjectMeta,
  type StockThesis,
  type StockTradePlan,
} from '@shared/ashare-stocks'
import { ashareResearchGuide } from './research-guide'
import { readStockJson, type StockSnapshot } from './snapshot'

export function stockFacts(
  meta: StockProjectMeta,
  plan: StockTradePlan | null | undefined,
  now = new Date(),
  thesis: StockThesis | null | undefined,
): string[] {
  const market = inferAshareMarketPhase(now)
  const phase = { pre: '盘前', intraday: '盘中', lunch: '午间休市', post: '盘后', closed: '休市' }[
    market.phase
  ]
  const status = { holding: '持仓中', watching: '重点观察', tracking: '跟踪', closed: '已清仓' }[
    meta.status
  ]
  const date = `${market.tradeDate}（${phase}）${market.calendarConfirmed ? '' : '（交易日待确认）'}`
  const planLine = plan
    ? `已有预案（${plan.tradeDate}，${planDateLabel(plan.tradeDate, now)}）：超预期买点=${plan.buyTrigger || '未设'}；不及预期止损=${plan.stopLossTrigger || '未设'}${(
        [
          ['支撑', plan.supportLevel],
          ['压力', plan.resistanceLevel],
          ['仓位', plan.positionLimit],
          ['失效条件', plan.invalidation],
          ['备注', plan.notes],
        ] as const
      )
        .filter(([, value]) => value)
        .map(([key, value]) => `；${key}=${value}`)
        .join('')}`
    : plan === null
      ? '无预案'
      : '预案读取失败，请重新核实'
  const lines =
    meta.kind === 'stock'
      ? [
          `标的：${meta.symbol ?? meta.code} ${meta.name} | 状态：${status} | 日期：${date}`,
          `档案分类（待盘面验证）：${meta.sector || '未归类'}${meta.concepts?.length ? ` | 关联概念：${meta.concepts.join('、')}` : ''}`,
          meta.currentRole
            ? `档案身位：${meta.currentRole.theme} · ${meta.currentRole.role}${meta.currentRole.reason ? `（${meta.currentRole.reason}）` : ''}`
            : '当前身位：未设',
          `档案备注：${meta.note || '无'}`,
          planLine,
        ]
      : [`标的：A 股大盘每日复盘 | 日期：${date}`, planLine]
  return [
    ...lines,
    '仅标为有效的预案适用于当前目标交易日。其他预案仅供回顾或待核实。',
    thesis
      ? formatStockThesisSummary(thesis)
      : thesis === null
        ? '无长期研究笔记'
        : '长期研究笔记读取失败，请重新核实',
  ]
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
    '优先用已提供的档案，缺失、可能变化或用户要求刷新时再查。批量筛选用 read_stock_archives(view="compact") 按 nextOffset 翻页，单股详查用 code。历史行情不能当实时数据。写入工具未直接列出时先查 read_kettu_guide，再用 call_kettu_tool 调用。',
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
