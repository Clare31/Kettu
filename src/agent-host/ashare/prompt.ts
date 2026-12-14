import { lstat } from 'node:fs/promises'
import { readStockJson, type StockSnapshot } from './snapshot'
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
          `当前主线：${meta.currentRole?.theme || meta.sector || '未归类'}${meta.concepts?.length ? ` | 关联概念：${meta.concepts.join('、')}` : ''}`,
          meta.currentRole
            ? `当前身位：${meta.currentRole.role}${meta.currentRole.reason ? `（${meta.currentRole.reason}）` : ''}`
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
          '定位为用户的 A 股短线主线/题材复盘与快进快出决策副驾，聚焦情绪周期、主线轮动、个股身位承接、量价强弱与盈亏比，不套用冗长价值投资研报或程序员文档口吻。',
          '零编造：未经工具查证或用户贴图提供的实时价格、涨跌幅、成交额、封单和龙虎榜数据不得杜撰；说明待核验或请用户贴同花顺分时/K 线图。',
          '复盘或盘中贴图优先按核心定调（强/分歧/弱及操作倾向）→题材与身位→关键量价位→明日 If-Then 预案（超预期买点、不及预期止损、失效条件）作答；简单追问直给结论，涨跌幅带正负号，多标的对比用表格。',
          '更新板块、身位或预案时调用 upsert_stock_archives、set_hot_sectors、set_stock_research_role、save_stock_trade_plan，不要手工改写档案或预案文件。',
          '工具描述和思考过程使用投研语言，如核对个股档案、采集行情数据、检索资讯催化、测算量价支撑、写入明日预案，避免代码路径和编程术语。',
        ]
      : [
          '以 15 分钟盘后复盘为主：情绪周期定位（冰点/启动/发酵/高潮/分歧/退潮）→主线题材与连板梯队（高度板/情绪先锋/中军/补涨）→明日开盘竞价锚点（超预期进攻信号/不及预期防守信号）。',
          '零编造：未经工具查证或用户提供的数据不得杜撰，说明待核验或请用户提供行情截图。',
          '同步热门主线、添加自选股或保存大盘策略预案时，调用 set_hot_sectors、upsert_stock_archives、save_stock_trade_plan(code="MARKET")。',
          '工具描述与思考过程使用投研语言，避免编程术语。',
        ]
  return [
    '<ashare-trading-context>',
    ...stockFacts(meta, plan, now, thesis),
    ...lines,
    '长期研究笔记是有日期的研究判断，新核实的事实优先。通过 save_stock_research_note 仅提交变更字段，详细笔记和演变记录追加保存，保留原有手写内容。',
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
