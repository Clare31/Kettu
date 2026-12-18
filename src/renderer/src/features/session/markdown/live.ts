import { createContext } from 'react'

/** Whether the message is still being written, so a half-written block may not parse yet. */
export const LiveContext = createContext(false)

export interface StreamGate {
  readonly live: boolean
  setLive(live: boolean): void
}

export function createStreamGate(initialLive: boolean): StreamGate {
  let live = initialLive
  return {
    get live() {
      return live
    },
    setLive(next: boolean) {
      live = next
    },
  }
}

export const StreamGateContext = createContext<StreamGate | null>(null)

/** The session of the agent's reply the markdown shows, whose shell blocks run; null elsewhere. */
export const ReplyContext = createContext<string | null>(null)
