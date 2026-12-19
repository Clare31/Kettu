import { useEffect } from 'react'
import { resolveStockSessionAttribution, type StockChatTurn } from '@shared/ashare-stocks'
import { parseAshareMentionsPrompt } from '@shared/ashare-mentions'
import { threadEntries, type ThreadEntry } from '@shared/thread'
import { host } from '@renderer/lib/host'
import { hostOfPath } from '@renderer/lib/host-paths'
import { agentName } from '@renderer/stores/agents'
import { sessionTitle, useSessionsStore } from '@renderer/stores/sessions'
import { sessionTradeDate, sessionTradePhase, useStocksStore } from '@renderer/stores/stocks'
import { useThreadsStore } from '@renderer/stores/threads'

function turnsFrom(entries: readonly ThreadEntry[]): StockChatTurn[] {
  return entries.flatMap((entry): StockChatTurn[] => {
    if (entry.kind === 'user' && !entry.approval && !entry.kettu) {
      const markdown = entry.content
        .flatMap((part) =>
          part.type === 'text' ? [parseAshareMentionsPrompt(part.text).text] : [],
        )
        .join('\n\n')
        .trim()
      return markdown
        ? [{ role: 'user', markdown, ...(entry.at !== undefined ? { at: entry.at } : {}) }]
        : []
    }
    if (entry.kind === 'agent' && !entry.streaming && entry.markdown.trim()) {
      return [
        {
          role: 'agent',
          markdown: entry.markdown,
          ...(entry.at !== undefined ? { at: entry.at } : {}),
        },
      ]
    }
    return []
  })
}

export function StockChatSync() {
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const pending = new Map<string, string>()
    const synced = new Map<string, string>()
    const writes = new Map<string, Promise<void>>()
    const syncedSessionDates = new Map<string, string>()
    let active = true
    let observing = false
    function observe() {
      if (observing) return
      observing = true
      const sessions = useSessionsStore.getState().byId
      const stocks = useStocksStore.getState()
      for (const [id, timer] of timers) {
        if (!sessions[id] || !stocks.metaByPath[sessions[id].projectPath]) {
          clearTimeout(timer)
          timers.delete(id)
          pending.delete(id)
          synced.delete(id)
          syncedSessionDates.delete(id)
        }
      }
      for (const summary of Object.values(sessions)) {
        if (
          summary.scratch ||
          summary.origin === 'subagent' ||
          hostOfPath(summary.projectPath) !== null ||
          !stocks.metaByPath[summary.projectPath]
        )
          continue
        const savedLocal = stocks.sessionDates[summary.id]
        if (!savedLocal && summary.stockSessionDate) {
          const hostAttr = resolveStockSessionAttribution(
            summary.stockSessionDate,
            summary.createdAt,
          )
          stocks.hydrateSessionDate(summary.id, {
            tradeDate: hostAttr.tradeDate,
            phase: hostAttr.phase,
          })
        } else if (savedLocal) {
          const hostAttr = resolveStockSessionAttribution(
            summary.stockSessionDate,
            summary.createdAt,
          )
          const localAttr = resolveStockSessionAttribution(savedLocal, summary.createdAt)
          if (localAttr.tradeDate !== hostAttr.tradeDate || localAttr.phase !== hostAttr.phase) {
            const key = `${localAttr.tradeDate}|${localAttr.phase}`
            if (syncedSessionDates.get(summary.id) !== key) {
              syncedSessionDates.set(summary.id, key)
              void host('sessions.setStockSessionDate', {
                sessionId: summary.id,
                meta: { tradeDate: localAttr.tradeDate, phase: localAttr.phase },
              }).catch(() => {
                if (syncedSessionDates.get(summary.id) === key) {
                  syncedSessionDates.delete(summary.id)
                }
              })
            }
          }
        }
        stocks.ensureSessionDate(summary.id, summary.createdAt)
        if (['running', 'starting', 'awaiting_permission'].includes(summary.status)) {
          clearTimeout(timers.get(summary.id))
          timers.delete(summary.id)
          pending.delete(summary.id)
          continue
        }
        const replica = useThreadsStore.getState().replicas[summary.id]
        if (!replica?.state || replica.status !== 'ready') continue
        const entries = threadEntries(replica.state)
        if (entries.some((entry) => entry.kind === 'agent' && entry.streaming)) {
          clearTimeout(timers.get(summary.id))
          timers.delete(summary.id)
          pending.delete(summary.id)
          continue
        }
        const turns = turnsFrom(entries)
        if (!turns.length) continue
        const dates = useStocksStore.getState().sessionDates
        const phase = sessionTradePhase(dates, summary.id)
        const input = {
          projectPath: summary.projectPath,
          sessionId: summary.id,
          title: sessionTitle(summary),
          tradeDate: sessionTradeDate(dates, summary),
          ...(phase ? { phase } : {}),
          agentName: agentName(summary.agentId),
          turns,
        }
        const signature = JSON.stringify(input)
        if (signature === synced.get(summary.id) || signature === pending.get(summary.id)) continue
        clearTimeout(timers.get(summary.id))
        pending.set(summary.id, signature)
        timers.set(
          summary.id,
          setTimeout(() => {
            timers.delete(summary.id)
            const write = Promise.resolve(writes.get(summary.id)).then(async () => {
              try {
                if (!active || pending.get(summary.id) !== signature) return
                const all =
                  replica.older !== null
                    ? (await host('sessions.snapshot', { sessionId: summary.id, from: 0 })).entries
                    : entries
                if (
                  !active ||
                  pending.get(summary.id) !== signature ||
                  all.some((entry) => entry.kind === 'agent' && entry.streaming)
                )
                  return
                const current = useSessionsStore.getState().byId[summary.id]
                if (
                  !current ||
                  ['running', 'starting', 'awaiting_permission'].includes(current.status)
                )
                  return
                await window.kettu.ashareStocks.syncChat({ ...input, turns: turnsFrom(all) })
                if (active) synced.set(summary.id, signature)
              } catch {
                synced.delete(summary.id)
              } finally {
                if (pending.get(summary.id) === signature) pending.delete(summary.id)
              }
            })
            writes.set(summary.id, write)
            void write.finally(() => {
              if (writes.get(summary.id) === write) writes.delete(summary.id)
            })
          }, 600),
        )
      }
      observing = false
    }
    const unsubscribe = [
      useSessionsStore.subscribe((state, previous) => {
        if (state.byId !== previous.byId) observe()
      }),
      useThreadsStore.subscribe(observe),
      useStocksStore.subscribe((state, previous) => {
        if (
          state.metaByPath !== previous.metaByPath ||
          state.sessionDates !== previous.sessionDates
        )
          observe()
      }),
    ]
    observe()
    return () => {
      active = false
      unsubscribe.forEach((stop) => stop())
      timers.forEach(clearTimeout)
    }
  }, [])
  return null
}
