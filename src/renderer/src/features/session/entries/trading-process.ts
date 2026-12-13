import {
  Analytics01Icon,
  Briefcase01Icon,
  ChartIncreaseIcon,
  Globe02Icon,
  Layers01Icon,
  Notebook01Icon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { mcpCallsOf } from '@shared/mcp-call'
import type { ToolEntry } from '@shared/thread'
import { i18n } from '@renderer/lib/i18n'
import { useStocksStore } from '@renderer/stores/stocks'
import type { ToolLabel } from './helpers'

const tools = new Set([
  'read_stock_archives',
  'upsert_stock_archives',
  'set_hot_sectors',
  'set_stock_research_role',
  'save_stock_trade_plan',
  'save_stock_research_note',
])
const market = /market|quote|kline|akshare|eastmoney|sina|gtimg|tushare|sector|limit.?up|行情|板块/i
const news = /news|catalyst|announcement|cls|cninfo|资讯|公告/i

export function isAshareToolCall(entry: Pick<ToolEntry, 'title'>): boolean {
  return mcpCallsOf(entry.title)?.some((call) => tools.has(call.tool)) ?? false
}

export function isStockArchivePath(projectPath: string, filePath = ''): boolean {
  return (
    Boolean(useStocksStore.getState().metaByPath[projectPath]) ||
    /(?:^|[\\/])(?:\.kettu-stock\.json|plan-latest\.json|thesis\.json|research-note\.md|plans[\\/]\d{4}-\d{2}-\d{2}\.md|chats[\\/]\d{4}-\d{2}-\d{2}[^\\/]*\.md)$/i.test(
      filePath,
    )
  )
}

export function friendlyStockFileName(filePath: string, projectPath: string): string | null {
  if (!isStockArchivePath(projectPath, filePath)) return null
  const path = filePath.replaceAll('\\', '/')
  if (path.endsWith('/.kettu-stock.json') || path === '.kettu-stock.json')
    return i18n.t('session:tradingProcess.file.archive')
  if (
    path.endsWith('/plan-latest.json') ||
    path === 'plan-latest.json' ||
    /(?:^|\/)plans\/\d{4}-\d{2}-\d{2}\.md$/i.test(path)
  )
    return i18n.t('session:tradingProcess.file.plan')
  if (/(?:^|\/)(?:thesis\.json|research-note\.md)$/i.test(path))
    return i18n.t('session:tradingProcess.file.thesis')
  const chat = path.match(/(?:^|\/)chats\/\d{4}-(\d{2}-\d{2})[^/]*\.md$/i)
  if (chat) return i18n.t('session:tradingProcess.file.chat', { date: chat[1] })
  if (useStocksStore.getState().metaByPath[projectPath] && /\.md$/i.test(path))
    return path.split('/').at(-1)!.replace(/\.md$/i, '')
  return null
}

export function tradingToolLabel(
  entry: Pick<ToolEntry, 'toolKind' | 'title' | 'locations' | 'rawInput'> &
    Partial<Pick<ToolEntry, 'description' | 'label'>>,
  projectPath: string,
  done: boolean,
): ToolLabel | null {
  const location = entry.locations[0]?.path
  const file = location ? friendlyStockFileName(location, projectPath) : null
  if (!isStockArchivePath(projectPath) && !file) return null
  if (
    file &&
    (entry.toolKind === 'read' ||
      entry.toolKind === 'edit' ||
      entry.toolKind === 'delete' ||
      entry.toolKind === 'move')
  )
    return {
      verb: i18n.t(`session:tradingProcess.${done ? 'done' : 'verb'}.${entry.toolKind}`),
      target: file,
      kind: 'tool',
    }
  const text = `${entry.rawInput ?? ''} ${entry.title} ${entry.description ?? ''}`
  let key: 'quotes' | 'news' | 'archive' | 'calculate' | 'search' | 'fetch'
  if (entry.toolKind === 'search') key = market.test(text) ? 'quotes' : 'search'
  else if (entry.toolKind === 'fetch') key = market.test(text) ? 'quotes' : 'fetch'
  else if (entry.toolKind === 'execute')
    key = market.test(text)
      ? 'quotes'
      : news.test(text)
        ? 'news'
        : /(?:^|\s)(?:ls|find|rg|grep|cat|head|tail)(?:\s|$)/i.test(text)
          ? 'archive'
          : 'calculate'
  else return null
  return {
    verb: i18n.t(`session:tradingProcess.${done ? 'done' : 'verb'}.${key}`),
    target: entry.description || i18n.t(`session:tradingProcess.target.${key}`),
    kind: 'tool',
  }
}

export function tradingStepGlyph(entry: ToolEntry, projectPath: string): IconSvgElement | null {
  if (isAshareToolCall(entry)) {
    const tool = mcpCallsOf(entry.title)?.[0]?.tool
    return tool === 'set_hot_sectors'
      ? Layers01Icon
      : tool === 'save_stock_trade_plan' || tool === 'save_stock_research_note'
        ? Notebook01Icon
        : Briefcase01Icon
  }
  if (
    !isStockArchivePath(projectPath) &&
    !entry.locations.some((location) => friendlyStockFileName(location.path, projectPath))
  )
    return null
  if (entry.toolKind === 'execute') return Analytics01Icon
  if (entry.toolKind === 'search' || entry.toolKind === 'fetch') return Globe02Icon
  if (entry.toolKind === 'read' || entry.toolKind === 'edit') return Notebook01Icon
  return ChartIncreaseIcon
}
