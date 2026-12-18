import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import {
  MAX_PINNED_SECTORS,
  MAX_STOCK_CONCEPTS,
  MAX_STOCK_UPSERT_ITEMS,
  MAX_THESIS_TIMELINE_ITEMS,
  PLAN_TEXT_LIMITS,
  STOCK_ROLE_LIMITS,
  STOCK_STATUSES,
  THESIS_TEXT_LIMITS,
  validateAshareToolCall,
  type AshareToolCall,
} from '@shared/ashare-stocks'
import type { Caller } from '../artifacts/tools'

const code = { type: 'string', pattern: '^[0-9]{6}$' }
const sector = { type: 'string', minLength: 1, maxLength: 40 }
const sectors = { type: 'array', items: sector, maxItems: MAX_PINNED_SECTORS }
const status = { type: 'string', enum: STOCK_STATUSES }
const textFields = (limits: Record<string, number>) =>
  Object.fromEntries(
    Object.entries(limits).map(([key, maxLength]) => [key, { type: 'string', maxLength }]),
  )
const planTarget = {
  type: 'string',
  pattern: '^(MARKET|[0-9]{6})$',
  description: 'Six-digit A-share code or "MARKET". Omit to target the current workspace.',
}
const date = { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' }
const { entrySummary, ...thesisFields } = THESIS_TEXT_LIMITS

export const ASHARE_TOOLS: Tool[] = [
  {
    name: 'read_stock_archives',
    description:
      'Read local A-share archives with concepts, current roles, latest trade plans, the market review and pinned sectors. Use compact for lists (30 per page, continue at nextOffset until null), standard for plans and summaries (default), full or includeNote for complete notes with one code. Optional filters combine. The sector filter matches the primary theme, current role theme, and secondary concepts.',
    inputSchema: {
      type: 'object',
      properties: {
        code,
        sector,
        status,
        view: { type: 'string', enum: ['compact', 'standard', 'full'] },
        offset: { type: 'integer', minimum: 0 },
        limit: { type: 'integer', minimum: 1, maximum: 100 },
        includeNote: { type: 'boolean' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'upsert_stock_archives',
    description:
      'Create or update up to 20 local A-share archives by six-digit code. Omit unchanged fields. New names are looked up if omitted. Optionally pin sectors.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_STOCK_UPSERT_ITEMS,
          items: {
            type: 'object',
            properties: {
              code,
              name: { type: 'string', minLength: 1, maxLength: 60 },
              sector,
              concepts: {
                type: 'array',
                items: sector,
                maxItems: MAX_STOCK_CONCEPTS,
                description:
                  'Secondary concept or industry tags (e.g. ["家电", "国企改革"]) besides the primary trading theme in sector.',
              },
              status,
              note: { type: 'string', maxLength: 300 },
            },
            required: ['code'],
            additionalProperties: false,
          },
        },
        pinSectors: sectors,
      },
      required: ['items'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_hot_sectors',
    description:
      'Pin or unpin distinct A-share sectors in the sidebar (pass at least one of pin or unpin). Up to 50 sectors can be pinned.',
    inputSchema: {
      type: 'object',
      properties: { pin: sectors, unpin: sectors },
      additionalProperties: false,
    },
  },
  {
    name: 'set_stock_research_role',
    description:
      'Set a research role for a stock, this session snapshot, or both. Omit code for the current stock. Pass null to clear the role.',
    inputSchema: {
      type: 'object',
      properties: {
        code,
        scope: { type: 'string', enum: ['stock', 'session', 'both'] },
        role: {
          anyOf: [
            {
              type: 'object',
              properties: textFields(STOCK_ROLE_LIMITS),
              required: ['theme', 'role'],
              additionalProperties: false,
            },
            { type: 'null' },
          ],
        },
      },
      required: ['scope', 'role'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_stock_trade_plan',
    description:
      'Save or clear a local trade plan for the current archive, a six-digit code or MARKET. Pass plan: { tradeDate ("YYYY-MM-DD"), buyTrigger, stopLossTrigger, supportLevel?, resistanceLevel?, positionLimit?, invalidation?, notes? } with at least one trigger nonempty, or pass clear: true (without plan) to delete the latest plan. No orders are placed.',
    inputSchema: {
      type: 'object',
      properties: {
        code: planTarget,
        clear: {
          type: 'boolean',
          description: 'Set true (without plan) to clear the latest trade plan.',
        },
        plan: {
          type: 'object',
          description: 'Structured trade plan to save. Omit when clear is true.',
          properties: {
            tradeDate: {
              type: 'string',
              pattern: '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
              description: 'Target trade date in YYYY-MM-DD format.',
            },
            ...textFields(PLAN_TEXT_LIMITS),
          },
          required: ['tradeDate', 'buyTrigger', 'stopLossTrigger'],
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_stock_research_note',
    description:
      'Save or clear the long-term research note: core thesis, key disagreements, invalidation and timeline. Send only changed fields. coreLogic is required for a new note. Details and unique timeline entries are appended. Omitted fields are retained. Preserve user views. Do not clear without an explicit request. Pass note or clear: true.',
    inputSchema: {
      type: 'object',
      properties: {
        code: planTarget,
        clear: { type: 'boolean' },
        note: {
          type: 'object',
          properties: {
            ...textFields(thesisFields),
            timeline: {
              type: 'array',
              maxItems: MAX_THESIS_TIMELINE_ITEMS,
              items: {
                type: 'object',
                properties: {
                  date,
                  summary: { type: 'string', minLength: 1, maxLength: entrySummary },
                },
                required: ['date', 'summary'],
                additionalProperties: false,
              },
            },
          },
          minProperties: 1,
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },
  },
]

export const ASHARE_TOOL_NAMES = ASHARE_TOOLS.map(({ name }) => name)

export function parseAshareToolCall(name: string, input: unknown, caller: Caller): AshareToolCall {
  const args = input === undefined ? {} : input
  if (
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    ['kind', 'projectPath', 'sessionId'].some((key) => Object.hasOwn(args, key))
  )
    throw new Error('Invalid A-share tool arguments')
  return validateAshareToolCall({
    ...args,
    kind: name,
    ...(name === 'set_stock_research_role' ||
    name === 'save_stock_trade_plan' ||
    name === 'save_stock_research_note'
      ? { projectPath: caller.project }
      : {}),
    ...(name === 'set_stock_research_role' ? { sessionId: caller.sessionId } : {}),
  })
}
