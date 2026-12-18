import { describe, expect, it } from 'vitest'
import {
  resolveConvertedProtocolProbe,
  resolveProviderRoute,
  type ProviderProtocolProbes,
} from './agent-providers'

describe('native provider routing with protocol probes', () => {
  const endpoints = {
    chat: 'https://relay.example/v1',
    responses: 'https://relay.example/v1',
  }
  const protocols = {
    chat: { status: 'ok', latencyMs: 42, httpStatus: 200, message: null },
    responses: { status: 'unsupported', latencyMs: 21, httpStatus: 404, message: null },
  } satisfies ProviderProtocolProbes

  it('keeps the confirmed endpoint and excludes the unavailable route', () => {
    expect(resolveProviderRoute('opencode', { endpoints, status: { protocols } })).toEqual({
      compatible: true,
      protocol: 'chat',
    })
    expect(resolveProviderRoute('codex', { endpoints, status: { protocols } })).toMatchObject({
      compatible: false,
      availableProtocols: ['chat'],
    })
  })

  it('preserves configured routes when no endpoint has a successful probe', () => {
    expect(
      resolveProviderRoute('codex', {
        endpoints,
        status: { protocols: { responses: protocols.responses } },
      }),
    ).toEqual({ compatible: true, protocol: 'responses' })
  })

  it('uses a verified upstream latency when a caller has a conversion bridge', () => {
    expect(resolveConvertedProtocolProbe('responses', protocols)).toEqual({
      upstream: 'chat',
      latencyMs: 42,
    })
    expect(resolveProviderRoute('codex', { endpoints, status: { protocols } }, null, true)).toEqual(
      {
        compatible: true,
        protocol: 'responses',
        upstream: 'chat',
      },
    )
  })
})
