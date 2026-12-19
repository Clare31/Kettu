import { useEffect, useState } from 'react'
import { host, errorMessage } from '@renderer/lib/host'
import { useSessionsStore } from './sessions'
import { create } from 'zustand'
import type { StockMemory, StockMemoryDeliveryStatus } from '@shared/stock-memory'

export const useStockDrafts = create<Record<string, StockMemory | undefined>>(() => ({}))
export function setStockDraft(key: string, memory: StockMemory | null) {
  useStockDrafts.setState({ [key]: memory ?? undefined })
}

interface Target {
  projectPath: string
  sessionId?: string
  draftKey?: string
}

export function useStockMemory({ projectPath, sessionId, draftKey }: Target) {
  const info = useSessionsStore((s) => (sessionId ? s.byId[sessionId]?.stockMemory : undefined))
  const profileInfo = useSessionsStore((s) =>
    sessionId ? s.byId[sessionId]?.stockProfile : undefined,
  )
  const draft = useStockDrafts((s) => (draftKey ? s[draftKey] : undefined))
  const hasSources = useSessionsStore(
    (s) =>
      !!draftKey &&
      s.loaded &&
      Object.values(s.byId).some(
        (row) =>
          row.projectPath === projectPath &&
          row.origin === 'user' &&
          !row.prepared &&
          row.archivedAt == null,
      ),
  )
  const [loaded, setLoaded] = useState<{
    revision: string
    memory: StockMemory | null
    error?: string
  }>()
  const revision = info?.revision
  useEffect(() => {
    if (!sessionId || !revision) return
    let active = true
    void host('sessions.getStockMemory', { sessionId }).then(
      (memory) => {
        if (active) setLoaded({ revision, memory })
      },
      (error) => {
        if (active) setLoaded({ revision, memory: null, error: errorMessage(error) })
      },
    )
    return () => {
      active = false
    }
  }, [sessionId, revision])
  const [mode, setMode] = useState<'select' | 'edit' | 'closed'>()
  const memory = draft ?? (revision && loaded?.revision === revision ? loaded.memory : null)
  const status: StockMemoryDeliveryStatus =
    !info && !draft ? 'empty' : info ? info.status : 'pending'
  const edited = info?.edited ?? draft?.edited ?? false
  return {
    projectPath,
    sessionId,
    draftKey,
    revision,
    memory,
    profileInfo,
    edited,
    count: info?.ids.length ?? draft?.ids.length ?? 0,
    status,
    loading: !!revision && loaded?.revision !== revision,
    error: revision && loaded?.revision === revision ? loaded.error : null,
    mode: mode ?? (hasSources && !draft ? 'select' : 'closed'),
    setMode,
  }
}
