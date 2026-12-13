import { buildAshareWorkspacePrompt, readCurrentStock, stockFacts } from './prompt'
import { sessionSnapshot } from './snapshot'

export interface StockContextState {
  current: string[]
  history: string
}

export async function prepareStockContext({
  path,
  id,
  first,
  previous,
  now = new Date(),
}: {
  path: string
  id: string
  first: boolean
  previous?: StockContextState
  now?: Date
}) {
  const stock = await readCurrentStock(path, now)
  if (!stock) {
    if (!previous || !previous.current.length) return null
    return {
      text: '当前档案读取失败，先前的状态、预案和长期研究笔记待核实。',
      state: { current: [], history: '' },
    }
  }
  const { meta, plan, thesis } = stock
  const snapshot = await sessionSnapshot(path, id, stock, first && !previous)
  const role = Object.hasOwn(meta.roleSnapshots ?? {}, id) ? meta.roleSnapshots?.[id] : undefined
  const history = snapshot
    ? stockFacts(
        { ...snapshot.meta, ...(role ? { currentRole: role } : {}) },
        snapshot.plan,
        new Date(snapshot.at),
        snapshot.thesis,
      ).join('\n')
    : role
      ? `历史身位：${role.theme} · ${role.role}（${role.reason ?? '原因未记录'}），其余历史信息未知`
      : '无当时的快照，请勿用最新档案推断过去。'
  const current = stockFacts(meta, plan, now, thesis)
  const changes = current.filter((line, index) => line !== previous?.current[index])
  if (!changes.length && history === previous?.history) return null
  const full = !previous?.current.length
  const text = [
    history !== previous?.history
      ? `【本次会话首次研究时】\n${history === current.join('\n') ? '与下方档案相同。' : history}`
      : null,
    full ? '【最新股票档案】' : changes.length ? '【股票档案更新，以下各项替代旧值】' : null,
    full ? buildAshareWorkspacePrompt(meta, plan, now, thesis) : changes.join('\n'),
  ]
    .filter(Boolean)
    .join('\n')
  return { text, state: { current, history } }
}
