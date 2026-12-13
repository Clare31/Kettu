import { createHash, randomUUID } from 'node:crypto'
import { link, lstat, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  parseStockProjectMeta,
  parseStockThesis,
  parseStockTradePlan,
  type StockProjectMeta,
  type StockThesis,
  type StockTradePlan,
} from '@shared/ashare-stocks'

export interface StockSnapshot {
  meta: StockProjectMeta
  plan: StockTradePlan | null | undefined
  thesis?: StockThesis | null | undefined
  at: number
}

export async function readStockJson(file: string): Promise<unknown> {
  const stat = await lstat(file)
  if (!stat.isFile() || stat.size > 4_194_304) throw new Error('Invalid stock file')
  return JSON.parse(await readFile(file, 'utf8'))
}

export async function sessionSnapshot(
  path: string,
  id: string,
  current: StockSnapshot,
  first: boolean,
): Promise<StockSnapshot | null> {
  const dir = join(path, 'snapshots')
  const file = join(dir, createHash('sha256').update(id).digest('hex') + '.json')
  try {
    if (first) await mkdir(dir, { recursive: true })
    if (!(await lstat(dir)).isDirectory()) return null
    if (first) {
      const temp = join(dir, randomUUID() + '.tmp')
      const meta = { ...current.meta }
      delete meta.roleSnapshots
      await writeFile(temp, JSON.stringify({ version: 1, id, ...current, meta }), {
        flag: 'wx',
        mode: 0o600,
      })
      try {
        // Publish a complete snapshot without replacing an earlier turn on retry.
        await link(temp, file)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      } finally {
        await unlink(temp)
      }
    }
    const stored = (await readStockJson(file)) as Record<string, unknown>
    const meta = parseStockProjectMeta(stored.meta)
    if (
      stored.version !== 1 ||
      stored.id !== id ||
      !meta ||
      meta.code !== current.meta.code ||
      typeof stored.at !== 'number' ||
      !Number.isFinite(new Date(stored.at).getTime())
    )
      return null
    let thesis: StockThesis | null | undefined = null
    if (stored.thesis !== undefined && stored.thesis !== null) {
      try {
        thesis = parseStockThesis(stored.thesis)
      } catch {
        thesis = undefined
      }
    }
    return {
      meta,
      at: stored.at,
      thesis,
      plan:
        stored.plan === undefined
          ? undefined
          : stored.plan === null
            ? null
            : parseStockTradePlan(stored.plan),
    }
  } catch {
    return null
  }
}
