import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import type { SessionSummary } from '@shared/agent-host'
import type { ArtifactPiece, ArtifactWriting } from '@shared/artifacts'
import { agentName } from '@renderer/stores/agents'
import { hostOfSession, sessionTitle, useSessionsStore } from '@renderer/stores/sessions'
import type { CanvasAgent } from './canvas-editor'
import type { Presence } from './use-artifact'

/** The sessions using an artifact that this window knows, with their titles and agents. */
export function usePresentAgents(presence: Presence | null, deleted: boolean): CanvasAgent[] {
  const sessions = useMemo(() => (deleted ? [] : (presence?.sessions ?? [])), [presence, deleted])
  const summaries = useSessionsStore(
    useShallow((s) => {
      const known: Record<string, SessionSummary> = {}
      for (const session of sessions) {
        const summary = s.byId[session.sessionId]
        if (summary) known[session.sessionId] = summary
      }
      return known
    }),
  )
  const { t } = useTranslation('common')
  return useMemo(
    () =>
      sessions
        .filter((s) => summaries[s.sessionId])
        .map((s) => ({
          sessionId: s.sessionId,
          name: summaries[s.sessionId]!.title ?? t('untitledSession'),
          agentId: summaries[s.sessionId]!.agentId,
          hostId: hostOfSession(summaries[s.sessionId]!),
          doing: s.doing ?? (s.editing ? 'write' : 'read'),
          focus: s.focus ?? null,
        })),
    [sessions, summaries, t],
  )
}

/** An agent whose running turn writes the artifact, and the pieces it holds while it does. */
export interface Writer {
  sessionId: string
  /** The agent's name, as the agent menu shows it. */
  name: string
  agentId: SessionSummary['agentId']
  hostId: string | null
  /** What it holds; null from a host that holds nothing, where only the whole is known. */
  pieces: readonly ArtifactPiece[] | null
  /** Where its call writes now or wrote last this turn; null from a host that does not say. */
  writing: ArtifactWriting | null
}

/**
 * The agent writing the artifact now that this window knows, or null: the one whose call writes
 * now, else the first whose turn wrote it.
 */
export function useWriter(presence: Presence | null, deleted: boolean): Writer | null {
  const sessions = deleted ? [] : (presence?.sessions ?? [])
  const editing =
    sessions.find((s) => s.writing?.live) ??
    sessions.find((s) => s.writing) ??
    sessions.find((s) => s.editing)
  const summary = useSessionsStore((s) => (editing ? (s.byId[editing.sessionId] ?? null) : null))
  return useMemo(() => {
    if (!editing || !summary) return null
    const hostId = hostOfSession(summary)
    return {
      sessionId: editing.sessionId,
      name: agentName(summary.agentId, hostId),
      agentId: summary.agentId,
      hostId,
      pieces: editing.held ?? null,
      writing: editing.writing ?? null,
    }
  }, [editing, summary])
}

/**
 * The name a note an agent drew shows: its session's title, whether or not the session is still
 * here; `fallback` when this window does not know the session.
 */
export function noteAuthor(
  agents: readonly CanvasAgent[],
  session: string,
  fallback: string,
): string {
  const here = agents.find((a) => a.sessionId === session)
  if (here) return here.name
  const summary = useSessionsStore.getState().byId[session]
  return summary ? sessionTitle(summary) : fallback
}
