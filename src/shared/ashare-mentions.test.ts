import { describe, expect, it } from 'vitest'
import {
  ASHARE_MENTION_LIMIT,
  ASHARE_SECTOR_STOCK_LIMIT,
  ASHARE_TOTAL_EXPANDED_STOCK_LIMIT,
  ashareMentionToken,
  expandAshareMentions,
  findAshareMentionTokens,
  isAshareMentionRef,
  matchesAshareSector,
  parseAshareMentionsPrompt,
  referencedAshareMentions,
  serializeAshareMentionsPrompt,
  type AshareArchiveRecord,
  type AshareMentionRef,
} from './ashare-mentions'
import { parseStockThesisInput, type StockProjectMeta } from './ashare-stocks'

function stock(n: number, patch: Partial<StockProjectMeta> = {}): AshareArchiveRecord {
  const code = String(600500 + n)
  return {
    path: `/stocks/${code}`,
    meta: {
      version: 1,
      kind: 'stock',
      code,
      symbol: `${code}.SH`,
      name: `股票 ${n}`,
      status: 'tracking',
      createdDate: '2026-01-01',
      ...patch,
    },
  }
}

const stockRef = (id: string, archive: AshareArchiveRecord): AshareMentionRef => ({
  kind: 'stock',
  id,
  code: archive.meta.code,
  symbol: archive.meta.symbol,
  name: archive.meta.name,
})
const sectorRef = (id: string, sector: string): AshareMentionRef => ({ kind: 'sector', id, sector })
const token = ashareMentionToken

describe('A-share draft references', () => {
  it('checks reference variants, stable codes, symbols, fields and token IDs', () => {
    expect(isAshareMentionRef(stockRef('id_1', stock(1)))).toBe(true)
    expect(isAshareMentionRef(sectorRef('id-2', '消费'))).toBe(true)
    for (const value of [
      null,
      [],
      { ...stockRef('bad id', stock(1)) },
      { ...stockRef('good', stock(1)), code: '600501.SH' },
      { ...stockRef('good', stock(1)), symbol: '600501.SZ' },
      { ...stockRef('good', stock(1)), name: ' ' },
      { ...sectorRef('good', ' 消费') },
      { ...sectorRef('good', '消费'), code: '600501' },
    ])
      expect(isAshareMentionRef(value)).toBe(false)
  })

  it('resolves complete tokens by offsets and deduplicates only actual references in text order', () => {
    const a = stockRef('a', stock(1))
    const b = stockRef('b', stock(1))
    const c = sectorRef('c', '消费')
    const d = sectorRef('d', '消费')
    const text = `看${token('c')} ${token('b')} ${token('a')} ${token('d')} ${token('unknown')} [[ashare:a`
    const refs = [a, b, c, d]
    expect(
      findAshareMentionTokens(text, (id) => refs.find((ref) => ref.id === id) ?? null).map(
        ({ from, to }) => text.slice(from, to),
      ),
    ).toEqual([token('c'), token('b'), token('a'), token('d')])
    expect(referencedAshareMentions(text, refs)).toEqual([c, b])
  })
})

describe('A-share expansion', () => {
  it('matches archive sector, research theme and concepts and sorts by status then code', () => {
    const closed = stock(1, { status: 'closed', sector: '消费' })
    const holding = stock(2, { status: 'holding', currentRole: { theme: '消费', role: '中军' } })
    const watching = stock(3, { status: 'watching', concepts: ['消费'] })
    const tracking = stock(4, { sector: '消费' })
    const another = stock(5, { sector: '消费' })
    const market = stock(0, { kind: 'market', sector: '消费' })
    expect(matchesAshareSector(market.meta, '消费')).toBe(false)
    const result = expandAshareMentions(
      [sectorRef('s', '消费')],
      [another, market, closed, watching, tracking, holding],
    )
    expect(result.stocks).toEqual([holding, watching, tracking, another, closed])
    expect(result.items[0]).toMatchObject({
      totalCount: 5,
      shownCount: 5,
      missing: false,
      truncated: false,
    })
  })

  it('caps 12 sector matches and 20 unique details across overlapping sectors and single stock references', () => {
    const archives = Array.from({ length: 30 }, (_, n) =>
      stock(n, {
        concepts: [...(n < 15 ? ['甲'] : []), ...(n >= 8 ? ['乙'] : [])],
      }),
    )
    const result = expandAshareMentions(
      [
        sectorRef('a', '甲'),
        sectorRef('b', '乙'),
        stockRef('c', archives[19]!),
        stockRef('d', archives[20]!),
        sectorRef('e', '丙'),
      ],
      [...archives, archives[5]!],
    )
    expect(result.stocks).toHaveLength(ASHARE_TOTAL_EXPANDED_STOCK_LIMIT)
    expect(new Set(result.stocks.map(({ meta }) => meta.code)).size).toBe(20)
    expect(result.items).toMatchObject([
      { totalCount: 15, shownCount: ASHARE_SECTOR_STOCK_LIMIT, truncated: true },
      { totalCount: 22, shownCount: 11, truncated: true },
      { totalCount: 1, shownCount: 1, truncated: false },
      { totalCount: 1, shownCount: 1, truncated: false, missing: false },
      { totalCount: 0, shownCount: 0, missing: true },
    ])
    expect(result.stocks).toContain(archives[20])
    const crowded = expandAshareMentions(
      [sectorRef('a', '甲'), sectorRef('b', '乙'), sectorRef('f', '丁')],
      [
        ...archives.slice(0, 15),
        ...archives.slice(15).map(({ meta, ...archive }) => ({
          ...archive,
          meta: { ...meta, concepts: ['丁'] },
        })),
      ],
    )
    expect(crowded.items[2]?.shownCount).toBe(5)
    expect(
      expandAshareMentions(
        Array.from({ length: 14 }, (_, n) => sectorRef(`s${n}`, `板块 ${n}`)),
        [],
      ).items,
    ).toHaveLength(ASHARE_MENTION_LIMIT)
  })
})

describe('A-share prompt serialization', () => {
  it('uses the current stock name and bounded research content while retaining all body whitespace', () => {
    const original = stock(1, { name: '旧名' })
    const renamed = stock(1, { name: '新名（消费、龙头）', note: '关注量能', sector: '消费' })
    renamed.thesis = parseStockThesisInput({
      coreLogic: '有界逻辑',
      details: 'PRIVATE_FULL_DETAILS',
    })
    renamed.plan = {
      version: 1,
      updatedAt: 0,
      tradeDate: '2026-10-08',
      buyTrigger: '放量',
      stopLossTrigger: '跌破',
      notes: 'UNNEEDED_PLAN_NOTES',
    }
    const missing = stockRef('missing', stock(2, { name: '已删' }))
    const refs = [stockRef('a', original), sectorRef('s', '消费'), missing]
    const input = `  对比 ${token('a')} 与 ${token('s')}\r\n再看看 ${token('missing')}  \n`
    const wire = serializeAshareMentionsPrompt(
      input,
      refs,
      [renamed],
      new Date('2026-10-05T10:00:00+08:00'),
    )
    expect(wire).toContain('- 股票：600501.SH 新名（消费、龙头）')
    expect(wire).toContain('档案已移除或未找到')
    expect(wire).toContain('不代表真实券商账户持仓数量或成本')
    expect(wire).toContain('预案（2026-10-08，有效）')
    expect(wire).toContain('有界逻辑')
    expect(wire).not.toMatch(/旧名|PRIVATE_FULL_DETAILS|UNNEEDED_PLAN_NOTES|\[\[ashare:/)
    expect(wire.match(/^### /gm)).toHaveLength(1)
    expect(parseAshareMentionsPrompt(wire)).toEqual({
      text: '  对比 @新名（消费、龙头） 与 @消费板块\r\n再看看 @已删  \n',
      items: expandAshareMentions(refs, [renamed]).items,
    })
  })

  it('only strips a valid trailing block, including when the body contains a literal block', () => {
    const archive = stock(1, { name: '含 <referenced-ashare-archives> 的名字', sector: '消费' })
    const prefix =
      '这是普通正文\n\n<referenced-ashare-archives>\n引用范围：\n示例\n</referenced-ashare-archives>'
    const wire = serializeAshareMentionsPrompt(
      `${prefix}\n${token('s')}`,
      [sectorRef('s', '消费')],
      [archive],
    )
    expect(parseAshareMentionsPrompt(wire).text).toBe(`${prefix}\n@消费板块`)
    for (const raw of [
      prefix,
      wire.replace(/<\/referenced-ashare-archives>$/, ''),
      `${wire}\n更多正文`,
      wire.replace('展示 1/1', '展示 0/1'),
    ]) {
      expect(parseAshareMentionsPrompt(raw)).toEqual({ text: raw, items: [] })
    }
    expect(serializeAshareMentionsPrompt('普通正文', [], [archive])).toBe('普通正文')
  })
})

it('keeps quick groups distinct from sectors and restores their scope from draft refs', () => {
  const archives = [
    stock(1, { status: 'holding' }),
    stock(2, { sector: '我的持仓' }),
    stock(3, { concepts: ['消费'], status: 'watching' }),
  ]
  const group = { kind: 'sector', id: 'g', sector: '我的持仓', group: 'holding' } as const
  const recent = {
    kind: 'sector',
    id: 'r',
    sector: '最近研究',
    group: 'recent',
    codes: ['600503'],
  } as const
  expect(isAshareMentionRef(group)).toBe(true)
  expect(isAshareMentionRef(recent)).toBe(true)
  expect(isAshareMentionRef({ ...recent, codes: ['bad'] })).toBe(false)
  expect(isAshareMentionRef({ ...group, group: 'other' })).toBe(false)
  const refs = [group, sectorRef('s', '我的持仓'), recent]
  const result = parseAshareMentionsPrompt(
    serializeAshareMentionsPrompt(refs.map((r) => token(r.id)).join(' '), refs, archives),
  )
  expect(result.text).toBe('@我的持仓 @我的持仓板块 @最近研究')
  expect(result.items.map((i) => i.stocks)).toEqual([['股票 1'], ['股票 2'], ['股票 3']])
  expect(
    expandAshareMentions([{ ...group, group: 'unclassified', sector: '未归类' }], archives).items[0]
      ?.stocks,
  ).toEqual(['股票 1'])
})
