export const MAX_STOCK_MEMORY = 16000
export const MAX_STOCK_SOURCES = 40

export interface StockMemory {
  ids: string[]
  text: string
  edited: boolean
}

export type StockDeliveryStatus = 'pending' | 'sent' | 'failed'
export type StockMemoryDeliveryStatus = StockDeliveryStatus | 'empty'

export interface StockProfileDeliverySummary {
  sentKey?: string
  failedKey?: string
  readFailed?: true
}

export interface StockMemorySummary {
  ids: string[]
  revision: string
  edited: boolean
  status: StockDeliveryStatus
}

export type StockMemoryStatus = 'pending' | 'edited' | 'synced' | 'failed'

export function validStockSources(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= MAX_STOCK_SOURCES &&
    ids.every((id) => typeof id === 'string' && id.trim() && id.length <= 256) &&
    new Set(ids).size === ids.length
  )
}

export function parseStockMemory(raw: unknown): StockMemory | undefined {
  if (!raw || typeof raw !== 'object') return
  const { ids, text, edited } = raw as Partial<StockMemory>
  if (
    !validStockSources(ids) ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > MAX_STOCK_MEMORY ||
    typeof edited !== 'boolean'
  )
    return
  return { ids, text, edited }
}
