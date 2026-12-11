import type { HostEvent, HostMethod, HostParams, HostResult } from '@shared/agent-host'
import { artifactRef } from '@shared/artifacts'
import { portErrorCode } from '@shared/port-rpc'
import type {
  TerminalEvent,
  TerminalMethod,
  TerminalParams,
  TerminalResult,
} from '@shared/terminal-host'
import { i18n } from './i18n'

export type HostRequest = <M extends HostMethod>(
  method: M,
  params: HostParams<M>,
) => Promise<HostResult<M>>
export function host<M extends HostMethod>(
  method: M,
  params: HostParams<M>,
): Promise<HostResult<M>> {
  return window.kettu.agents.request(method, params)
}
export function hostAt<M extends HostMethod>(
  _hostId: string | null,
  method: M,
  params: HostParams<M>,
): Promise<HostResult<M>> {
  return host(method, params)
}
export const sessionHost: (_sessionId: string) => string | null = () => null
export const attachmentHost: (_id: string) => string | null = () => null
export const terminalHost: (_id: string) => string | null = () => null
export const artifactHost: (_id: string) => string | null = () => null
export const routineHost: (_id: string) => string | null = () => null
export const taskHost: (_id: string) => string | null = () => null
export const botHost: (_id: string) => string | null = () => null
export const botWorkspaceHost: (_path: string) => string | null = () => null
export const routeOf: (_method: string, _params: unknown) => string | null = () => null
export const artifactRefOf = (id: string): string => artifactRef(null, id)
export const learnAttachmentHost: (_id: string, _hostId: string) => void = () => {}
export const learnSessionHosts: (_hostId: string, _sessionIds: readonly string[]) => void = () => {}
export const forgetSessionHost: (_sessionId: string) => void = () => {}
export const forgetHostSessions: (_hostId: string) => void = () => {}
export const learnArtifactHost: (_id: string, _hostId: string | null) => void = () => {}
export const hintArtifactHost = learnArtifactHost
export const learnRoutineHost: (_id: string, _hostId: string | null) => boolean = () => true
export const learnTaskHost: (_id: string, _hostId: string | null) => void = () => {}
export const learnBotHost: (_id: string, _hostId: string | null) => boolean = () => true
export const learnBotWorkspaceHost: (
  _botId: string,
  _path: string,
  _hostId: string | null,
) => void = () => {}
export const toHost: (method: string, params: unknown, depth: number) => unknown = (
  _method,
  params,
) => params
export const fromHost = (_hostId: string, _method: string, result: unknown): unknown => result
export const fromHostEvent = (_hostId: string, event: HostEvent): HostEvent => event
export const fromHostTerminalEvent = (_hostId: string, event: TerminalEvent): TerminalEvent => event

export function terminals<M extends TerminalMethod>(
  method: M,
  params: TerminalParams<M>,
): Promise<TerminalResult<M>> {
  return window.kettu.terminals.request(method, params)
}
export function terminalsAt<M extends TerminalMethod>(
  _hostId: string | null,
  method: M,
  params: TerminalParams<M>,
): Promise<TerminalResult<M>> {
  return terminals(method, params)
}
export function notifyTerminal<M extends TerminalMethod>(
  method: M,
  params: TerminalParams<M>,
): void {
  if (window.kettu.terminals.notify) window.kettu.terminals.notify(method, params)
  else void terminals(method, params).catch(() => undefined)
}
export const errorCode = portErrorCode
const UNTRUSTED_IPC_ERROR = /Rejected "[^"]+" (?:call|message) from untrusted sender/
export function errorMessage(error: unknown): string {
  if (errorCode(error) === 'window_revoked') return i18n.t('errors.windowRevoked')
  if (errorCode(error) === 'host_restarted') return i18n.t('errors.hostRestarted')
  if (errorCode(error) === 'timeout') return i18n.t('errors.hostTimeout')
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error)
  return UNTRUSTED_IPC_ERROR.test(raw) ? i18n.t('errors.windowRevoked') : raw
}
