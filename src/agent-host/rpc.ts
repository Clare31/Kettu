import {
  HOST_METHODS,
  REMOVED_PLUGIN_METHODS,
  type DeviceResult,
  type HostEvent,
  type HostMethod,
  type HostParams,
  type HostResult,
  type SessionViewer,
} from '@shared/agent-host'
import { PatchPacer } from '@shared/patch-pacer'
import type { PortChannel } from '@shared/port-channel'
import type { FromPort, PortError } from '@shared/port-rpc'
import { withOperation, writeLog } from '@shared/log/process-log'
import { isReadMethod, logRequest } from '@shared/log/requests'
import { HostError, isHostError } from './errors'
import { t } from './i18n'

export interface RequestContext {
  portId: string
}

export type Handlers = {
  [M in HostMethod]: (
    params: HostParams<M>,
    ctx: RequestContext,
  ) => Promise<HostResult<M> | DeviceResult<M>> | HostResult<M> | DeviceResult<M>
}

export type Validators = { [M in HostMethod]: (params: unknown) => HostParams<M> }

export interface PortHubDeps {
  handlers: Handlers
  validators: Validators
  closed(portId: string): void
  log(level: 'info' | 'warn' | 'error', message: string): void
}

const METHODS: ReadonlySet<string> = new Set(HOST_METHODS)
const REMOVED: ReadonlySet<string> = new Set(REMOVED_PLUGIN_METHODS)
const FLUSH_BEFORE_REPLY_METHODS = new Set([
  'sessions.open',
  'sessions.snapshot',
  'sessions.older',
  'sessions.entry',
  'sessions.requests',
])

function toPortError(error: unknown): PortError {
  if (isHostError(error)) return error.toPortError()
  return { code: 'internal', message: (error as Error)?.message ?? String(error) }
}

export class PortHub {
  private readonly ports = new Map<string, PortChannel<FromPort<HostEvent>>>()
  private readonly windowIds = new Map<string, number>()
  private readonly windowPaces = new Map<number, number>()
  private readonly pacers = new Map<string, PatchPacer>()
  private readonly takes = new Map<string, ReadonlySet<string>>()
  private counter = 0

  constructor(private readonly deps: PortHubDeps) {}

  add(
    channel: PortChannel<FromPort<HostEvent>>,
    events: readonly string[] | null = null,
    windowId: number | null = null,
  ): string {
    const portId = `port-${++this.counter}`
    this.ports.set(portId, channel)
    if (events) this.takes.set(portId, new Set(events))
    if (typeof windowId === 'number' && Number.isSafeInteger(windowId) && windowId > 0) {
      this.windowIds.set(portId, windowId)
      const pacer = new PatchPacer((event) => {
        this.ports.get(portId)?.send({ type: 'event', event })
      })
      const pace = this.windowPaces.get(windowId) ?? 0
      if (pace > 0) pacer.setPace(pace)
      this.pacers.set(portId, pacer)
    }
    channel.onMessage((data) => void this.receive(portId, channel, data))
    channel.onClose(() => {
      if (!this.ports.delete(portId)) return
      this.release(portId)
    })
    return portId
  }

  setWindowPace(windowId: number, paceMs: number): void {
    if (!Number.isSafeInteger(windowId) || windowId <= 0) return
    const next = Number.isFinite(paceMs) && paceMs > 0 ? Math.round(paceMs) : 0
    if (next === 0) this.windowPaces.delete(windowId)
    else this.windowPaces.set(windowId, next)
    for (const [portId, wid] of this.windowIds) {
      if (wid === windowId) this.pacers.get(portId)?.setPace(next)
    }
  }

  has(portId: string): boolean {
    return this.ports.has(portId)
  }

  broadcast(event: HostEvent): void {
    this.send(this.ports.keys(), event)
  }

  send(portIds: Iterable<string>, event: HostEvent): void {
    for (const portId of portIds) {
      if (this.takes.get(portId)?.has(event.type) === false) continue
      const pacer = this.pacers.get(portId)
      if (pacer) pacer.enqueue(event)
      else this.ports.get(portId)?.send({ type: 'event', event })
    }
  }

  viewers(): SessionViewer[] {
    return []
  }

  closeAll(): void {
    for (const [portId, channel] of [...this.ports]) {
      this.ports.delete(portId)
      this.release(portId)
      channel.close()
    }
    this.windowPaces.clear()
  }

  private release(portId: string): void {
    this.windowIds.delete(portId)
    this.pacers.get(portId)?.dispose()
    this.pacers.delete(portId)
    this.takes.delete(portId)
    this.deps.closed(portId)
  }

  private async receive(
    portId: string,
    channel: PortChannel<FromPort<HostEvent>>,
    data: unknown,
  ): Promise<void> {
    if (typeof data !== 'object' || data === null) return
    const message = data as { type?: unknown; id?: unknown; method?: unknown; params?: unknown }
    if (message.type !== 'request' || !Number.isSafeInteger(message.id)) {
      this.deps.log('warn', `Port ${portId} sent an invalid request`)
      return
    }
    const id = message.id as number
    const method = message.method
    const reply = (response: FromPort<HostEvent>): void => {
      if (!this.ports.has(portId)) return
      if (
        response.type === 'response' &&
        typeof method === 'string' &&
        FLUSH_BEFORE_REPLY_METHODS.has(method)
      ) {
        const pacer = this.pacers.get(portId)
        const sid = (message.params as { sessionId?: unknown } | null)?.sessionId
        if (typeof sid === 'string') pacer?.flushSession(sid)
        else pacer?.flushAll()
      }
      channel.send(response)
    }
    if (typeof method === 'string' && REMOVED.has(method)) {
      reply({
        type: 'error',
        id,
        error: { code: 'unavailable', message: t('marketPlugins.removed') },
      })
      return
    }
    if (typeof method !== 'string' || !METHODS.has(method)) {
      reply({
        type: 'error',
        id,
        error: { code: 'unknown_method', message: `Unknown method "${String(method)}"` },
      })
      return
    }
    try {
      const result = await withOperation(`${portId}.${id}`, () =>
        this.dispatch(method as HostMethod, message.params, { portId }),
      )
      reply({ type: 'response', id, result })
    } catch (error) {
      const portError = toPortError(error)
      if (portError.code === 'internal') {
        this.deps.log('error', `${method} failed: ${(error as Error)?.stack ?? String(error)}`)
      } else if (!isReadMethod(method)) {
        writeLog('info', 'request', `${method} failed: ${portError.code}`)
      }
      reply({ type: 'error', id, error: portError })
    }
  }

  private dispatch<M extends HostMethod>(
    method: M,
    raw: unknown,
    ctx: RequestContext,
  ): Promise<HostResult<M> | DeviceResult<M>> | HostResult<M> | DeviceResult<M> {
    let params: HostParams<M>
    try {
      params = this.deps.validators[method](raw)
    } catch (error) {
      if (isHostError(error)) throw error
      throw new HostError('invalid_params', (error as Error).message)
    }
    logRequest(method, params, null)
    return this.deps.handlers[method](params, ctx)
  }
}
