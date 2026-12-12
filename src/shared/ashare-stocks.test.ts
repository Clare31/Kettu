import { describe, expect, it } from 'vitest'
import {
  compareStockProjects,
  formatShortTradeDate,
  inferBeijingSessionPhase,
  inferStockExchange,
  isStockSessionPhase,
  isStockStatus,
  isValidTradeDate,
  MAX_STOCK_CONCEPTS,
  nextTradeDate,
  normalizeSectorName,
  parseConceptInputText,
  parseStockCode,
  parseStockConcepts,
  parseStockRole,
  parseStockTradePlan,
  STOCK_STATUSES,
  todayTradeDate,
  tradeDateFromEpoch,
  validateAshareToolCall,
  type StockProjectMeta,
} from './ashare-stocks'

describe('sector names', () => {
  it('trims names and rejects empty, oversized and control-containing values', () => {
    expect(normalizeSectorName(' 商业航天 ')).toBe('商业航天')
    expect(normalizeSectorName('股'.repeat(40))).toBe('股'.repeat(40))
    for (const raw of [
      null,
      1,
      [],
      '',
      '   ',
      '股'.repeat(41),
      '\n消费',
      '消\0费',
      '消费\x7f',
      '\x85',
    ]) {
      expect(normalizeSectorName(raw)).toBeNull()
    }
  })
})

describe('stock concepts', () => {
  const concepts = Array.from({ length: MAX_STOCK_CONCEPTS }, (_, index) => `概念${index + 1}`)

  it('normalizes and deduplicates structured tags and rejects invalid inputs and overflow', () => {
    expect(parseStockConcepts([' 家电 ', '国企改革', '家电'])).toEqual(['家电', '国企改革'])
    expect(parseStockConcepts([])).toEqual([])
    expect(parseStockConcepts(concepts)).toEqual(concepts)
    for (const raw of [
      '家电',
      [42],
      [' '],
      ['家\0电'],
      ['家电\x7f'],
      ['股'.repeat(41)],
      [...concepts, '额外'],
    ]) {
      expect(() => parseStockConcepts(raw)).toThrow()
    }
  })

  it('splits form text on separators, skips invalid tokens, and caps unique tags in order', () => {
    expect(
      parseConceptInputText(' 家电,国企改革，新能源、家电;汽车\n消费\r新零售\t传媒 军工 '),
    ).toEqual(['家电', '国企改革', '新能源', '汽车', '消费', '新零售', '传媒', '军工'])
    expect(
      parseConceptInputText(
        ['坏\0项', '股'.repeat(41), ...concepts, concepts[0], '额外'].join(' '),
      ),
    ).toEqual(concepts)
    expect(parseConceptInputText(' 、 ; ')).toEqual([])
  })

  it('validates MCP upsert tags and preserves an explicit clear', () => {
    const call = (concepts: unknown) =>
      validateAshareToolCall({
        kind: 'upsert_stock_archives',
        items: [{ code: '600519', concepts }],
      })
    expect(call([' 消费 ', '消费'])).toMatchObject({ items: [{ concepts: ['消费'] }] })
    expect(call([])).toMatchObject({ items: [{ concepts: [] }] })
    expect(() => call(['消\0费'])).toThrow(/Invalid stock sector/)
    expect(() => call([...concepts, '额外'])).toThrow(/Invalid sector list/)
  })
})

describe('stock codes', () => {
  it.each([
    ['600519', 'SH'],
    ['000001', 'SZ'],
    ['300750', 'SZ'],
    ['430047', 'BJ'],
    ['835185', 'BJ'],
    ['920002', 'BJ'],
    ['510300', 'SH'],
    ['159915', 'SZ'],
  ])('infers %s as %s', (code, exchange) => {
    expect(inferStockExchange(code)).toBe(exchange)
    expect(parseStockCode(` ${code}.${exchange.toLowerCase()} `)).toEqual({
      code,
      exchange,
      symbol: `${code}.${exchange}`,
    })
  })

  it.each([
    undefined,
    null,
    600519,
    {},
    '',
    '60051',
    '6005190',
    '600519.SZ',
    '200001',
    '600519.SH\0',
    'sh600519',
  ])('rejects %j', (code) => {
    expect(parseStockCode(code)).toBeNull()
  })

  it('rejects invalid inferred codes and validates status and phase enums', () => {
    expect(inferStockExchange('60051')).toBeNull()
    expect(inferStockExchange('200001')).toBeNull()
    expect(STOCK_STATUSES.every(isStockStatus)).toBe(true)
    expect(isStockStatus('unknown')).toBe(false)
    expect(isStockSessionPhase('event')).toBe(true)
    expect(isStockSessionPhase('midday')).toBe(false)
  })
})

describe('Beijing calendar', () => {
  it.each([
    ['2026-12-11T01:29:59Z', 'pre'],
    ['2026-12-11T01:30:00Z', 'intraday'],
    ['2026-12-11T03:30:00Z', 'intraday'],
    ['2026-12-11T06:59:59Z', 'intraday'],
    ['2026-12-11T07:00:00Z', 'post'],
    ['2026-12-12T01:00:00Z', 'post'],
    ['2026-12-13T02:00:00Z', 'post'],
    ['2026-12-13T16:00:00Z', 'pre'],
  ])('classifies %s as %s', (timestamp, phase) => {
    expect(inferBeijingSessionPhase(new Date(timestamp))).toBe(phase)
  })

  it.each([
    ['2026-12-10T06:59:59Z', '2026-12-10'],
    ['2026-12-10T07:00:00Z', '2026-12-11'],
    ['2026-12-11T06:59:59Z', '2026-12-11'],
    ['2026-12-11T07:00:00Z', '2026-12-14'],
    ['2026-12-12T01:00:00Z', '2026-12-14'],
    ['2026-12-12T12:00:00Z', '2026-12-14'],
    ['2026-12-13T02:00:00Z', '2026-12-14'],
    ['2026-12-13T16:00:00Z', '2026-12-14'],
    ['2026-12-31T07:00:00Z', '2027-01-01'],
  ])('defaults %s to %s', (timestamp, tradeDate) => {
    expect(nextTradeDate(new Date(timestamp))).toBe(tradeDate)
  })

  it('uses Beijing dates across UTC midnight and year boundaries', () => {
    const now = new Date('2026-12-31T16:00:00Z')
    expect(todayTradeDate(now)).toBe('2027-01-01')
    expect(tradeDateFromEpoch(now.getTime())).toBe('2027-01-01')
    expect(formatShortTradeDate('2027-01-01', now)).toBe('01-01')
    expect(formatShortTradeDate('2026-12-31', now)).toBe('26-12-31')
    expect(formatShortTradeDate('invalid', now)).toBe('invalid')
  })

  it.each(['2024-02-29', '1990-01-01', '2099-12-31'])('accepts valid date %s', (date) => {
    expect(isValidTradeDate(date)).toBe(true)
  })

  it.each([
    '2026-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-1-01',
    '1989-12-31',
    '2100-01-01',
    undefined,
  ])('rejects invalid date %j', (date) => {
    expect(isValidTradeDate(date)).toBe(false)
  })
})

describe('stock project ordering', () => {
  it('places market first, then every status in priority order, then code', () => {
    const meta: StockProjectMeta = {
      version: 1,
      kind: 'stock',
      code: '600519',
      symbol: '600519.SH',
      name: '贵州茅台',
      status: 'watching',
      createdDate: '2026-12-11',
    }
    const projects = [
      { meta: { ...meta, status: 'closed' as const } },
      { meta: { ...meta, status: 'tracking' as const } },
      { meta },
      { meta: { ...meta, code: '000001', symbol: '000001.SZ', name: '平安银行' } },
      { meta: { ...meta, status: 'holding' as const } },
      {
        meta: {
          ...meta,
          kind: 'market' as const,
          code: 'MARKET',
          symbol: null,
          name: '大盘每日复盘',
          status: 'closed' as const,
        },
      },
    ]
    expect(
      projects
        .sort(compareStockProjects)
        .map(({ meta }) => `${meta.kind}:${meta.status}:${meta.code}`),
    ).toEqual([
      'market:closed:MARKET',
      'stock:holding:600519',
      'stock:watching:000001',
      'stock:watching:600519',
      'stock:tracking:600519',
      'stock:closed:600519',
    ])
    expect(compareStockProjects({ meta }, { meta })).toBe(0)
  })
})

describe('stock roles', () => {
  it('trims required fields and omits an empty reason', () => {
    expect(parseStockRole({ theme: ' 消费 ', role: ' 核心 ', reason: ' ' })).toEqual({
      theme: '消费',
      role: '核心',
    })
    expect(
      parseStockRole({ theme: 'a'.repeat(40), role: 'b'.repeat(40), reason: 'c'.repeat(300) })
        .reason,
    ).toHaveLength(300)
  })

  it.each([
    null,
    [],
    {},
    { theme: '', role: '核心' },
    { theme: '消费', role: 1 },
    { theme: 'a'.repeat(41), role: '核心' },
    { theme: '消费', role: '核心', reason: 'a'.repeat(301) },
    { theme: '消费\n', role: '核心' },
    { theme: '消费', role: '核心', reason: '\u007f' },
    { theme: '消费', role: '核心', extra: true },
  ])('rejects invalid role %j', (role) => {
    expect(() => parseStockRole(role)).toThrow()
  })
})

describe('trade plans', () => {
  const plan = {
    version: 1,
    tradeDate: '2026-12-14',
    updatedAt: 0,
    buyTrigger: ' 放量突破压力位 ',
    stopLossTrigger: '',
  }

  it('requires either trigger and trims optional fields while preserving notes newlines', () => {
    expect(
      parseStockTradePlan({ ...plan, supportLevel: ' 支撑区 ', notes: ' 第一条\n第二条 ' }),
    ).toEqual({
      ...plan,
      buyTrigger: '放量突破压力位',
      supportLevel: '支撑区',
      notes: '第一条\n第二条',
    })
    expect(
      parseStockTradePlan({ ...plan, buyTrigger: '', stopLossTrigger: '跌破支撑', notes: '' }),
    ).toEqual({ ...plan, buyTrigger: '', stopLossTrigger: '跌破支撑' })
  })

  it('accepts exact text limits', () => {
    expect(parseStockTradePlan({ ...plan, updatedAt: 8_640_000_000_000_000 }).updatedAt).toBe(
      8_640_000_000_000_000,
    )
    expect(
      parseStockTradePlan({
        ...plan,
        buyTrigger: 'a'.repeat(400),
        stopLossTrigger: 'b'.repeat(400),
        supportLevel: 'c'.repeat(80),
        resistanceLevel: 'd'.repeat(80),
        positionLimit: 'e'.repeat(80),
        invalidation: 'f'.repeat(400),
        notes: 'g'.repeat(1_500),
      }).notes,
    ).toHaveLength(1_500)
  })

  it.each([
    { version: 2 },
    { tradeDate: '2026-02-29' },
    { updatedAt: -1 },
    { updatedAt: Infinity },
    { updatedAt: 1.5 },
    { updatedAt: 8_640_000_000_000_001 },
    { buyTrigger: '', stopLossTrigger: ' ' },
    { buyTrigger: undefined },
    { buyTrigger: 'a'.repeat(401) },
    { stopLossTrigger: 'b'.repeat(401) },
    { supportLevel: 'a'.repeat(81) },
    { resistanceLevel: 'a'.repeat(81) },
    { positionLimit: 'a'.repeat(81) },
    { invalidation: 'a'.repeat(401) },
    { notes: 'a'.repeat(1_501) },
    { notes: 'a\tb' },
    { notes: 'a\rb' },
    { buyTrigger: 'a\nb' },
    { invalidation: '\u0085' },
    { notes: '\0' },
    { unexpected: true },
  ])('rejects invalid plan patch %j', (patch) => {
    expect(() => parseStockTradePlan({ ...plan, ...patch })).toThrow()
  })

  it.each([null, [], 'plan'])('rejects non-record %j', (raw) => {
    expect(() => parseStockTradePlan(raw)).toThrow()
  })
})
