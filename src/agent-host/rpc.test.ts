import { describe, expect, it } from 'vitest'
import { REMOVED_PLUGIN_METHODS } from '@shared/agent-host'
import type { PortChannel } from '@shared/port-channel'
import { PortHub, type Handlers, type Validators } from './rpc'

class FakePort implements PortChannel<unknown> {
  readonly sent: unknown[] = []
  private listener: ((data: unknown) => void) | null = null
  send(message: unknown): void {
    this.sent.push(message)
  }
  onMessage(listener: (data: unknown) => void): void {
    this.listener = listener
  }
  onClose(): void {}
  close(): void {}
  request(id: number, method: string, params: unknown): void {
    this.listener?.({ type: 'request', id, method, params })
  }
}

function hub(): PortHub {
  return new PortHub({
    handlers: { 'agents.list': () => [] } as unknown as Handlers,
    validators: { 'agents.list': () => undefined } as unknown as Validators,
    closed: () => {},
    log: () => {},
  })
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('local port requests', () => {
  it('refuses removed and unknown methods', async () => {
    const h = hub()
    const port = new FakePort()
    h.add(port)
    REMOVED_PLUGIN_METHODS.forEach((method, id) => port.request(id, method, {}))
    port.request(999, 'remote.run', {})
    await settle()
    expect(port.sent).toHaveLength(REMOVED_PLUGIN_METHODS.length + 1)
    expect(port.sent.at(-1)).toMatchObject({ type: 'error', error: { code: 'unknown_method' } })
  })

  it('answers local requests without a device queue', async () => {
    const h = hub()
    const port = new FakePort()
    h.add(port)
    for (let id = 1; id <= 25; id++) port.request(id, 'agents.list', undefined)
    await settle()
    expect(port.sent).toHaveLength(25)
    expect(port.sent[0]).toMatchObject({ type: 'response', result: [] })
  })

  it('limits panel events while preserving request answers', async () => {
    const h = hub()
    const panel = new FakePort()
    const window = new FakePort()
    const panelId = h.add(panel, ['agent.status'])
    const windowId = h.add(window)
    h.broadcast({ type: 'session.removed', sessionId: 's' })
    h.send([panelId, windowId], { type: 'agent.removed', agentId: 'codex' })
    expect(panel.sent).toEqual([])
    expect(window.sent).toHaveLength(2)
    panel.request(1, 'agents.list', undefined)
    await settle()
    expect(panel.sent).toEqual([{ type: 'response', id: 1, result: [] }])
  })
})
