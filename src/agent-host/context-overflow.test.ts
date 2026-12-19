import { describe, expect, it } from 'vitest'
import {
  isContextOverflowError,
  isContextWindowFull,
  supportsCompactCommand,
} from './context-overflow'

describe('supportsCompactCommand', () => {
  it('requires a native non-skill compact command for non-Antigravity harnesses', () => {
    for (const agentId of ['claude-code', 'codex', 'omp', 'pi', 'gemini'] as const) {
      expect(supportsCompactCommand(agentId, [])).toBe(false)
      expect(
        supportsCompactCommand(agentId, [{ name: 'compact', description: 'Native compact' }]),
      ).toBe(true)
      expect(
        supportsCompactCommand(agentId, [{ name: 'compact', description: 'Skill', kind: 'skill' }]),
      ).toBe(false)
      expect(
        supportsCompactCommand(agentId, [
          { name: 'compact', description: 'Plugin', source: { kind: 'user' } },
        ]),
      ).toBe(false)
    }
  })

  it('keeps Antigravity version-gated compaction detection', () => {
    expect(supportsCompactCommand('antigravity', [], '1.4.0')).toBe(false)
    expect(supportsCompactCommand('antigravity', [], '1.5.16')).toBe(true)
  })
})

describe('isContextWindowFull', () => {
  it('distinguishes full, below-limit, and pending usage snapshots', () => {
    expect(isContextWindowFull({ used: 100, size: 100, pending: false })).toBe(true)
    expect(isContextWindowFull({ used: 101, size: 100 })).toBe(true)
    expect(isContextWindowFull({ used: 99, size: 100 })).toBe(false)
    expect(isContextWindowFull({ used: 100, size: 100, pending: true })).toBe(false)
    expect(isContextWindowFull({ used: 100, size: 0 })).toBe(false)
    expect(isContextWindowFull(null)).toBe(false)
  })
})

describe('isContextOverflowError', () => {
  it('excludes 429 rate limits and 402 out-of-credit or quota errors', () => {
    expect(isContextOverflowError({ message: 'Too Many Requests: rate limit exceeded' })).toBe(
      false,
    )
    expect(
      isContextOverflowError({ message: 'Request exceeds the maximum tokens per minute limit' }),
    ).toBe(false)
    expect(
      isContextOverflowError({
        message: 'Context limit exceeded',
        data: { response: { status: 429 } },
      }),
    ).toBe(false)
    expect(
      isContextOverflowError({
        message: 'prompt is too long',
        data: { error: { statusCode: 429 } },
      }),
    ).toBe(false)
    expect(
      isContextOverflowError({
        message: 'Context limit exceeded',
        data: { status: 402 },
      }),
    ).toBe(false)
    expect(isContextOverflowError({ message: 'insufficient_quota: billing limit reached' })).toBe(
      false,
    )
    expect(isContextOverflowError({ message: 'Credit balance is too low to continue' })).toBe(false)
    expect(isContextOverflowError({ message: 'Insufficient balance' })).toBe(false)
    expect(isContextOverflowError({ message: 'You exceeded your current quota' })).toBe(false)
  })

  it('excludes raw and formatted inline media budget errors', () => {
    const rawGenerate =
      'agent executor error: generating and executing: resolving message[101] media: mediaresolve: request inline media budget exceeded: request media exceeds limit 25165824'
    const rawCompact =
      'agent executor error: pre-invocation hook: context summarization: resolving message[101] media: mediaresolve: request inline media budget exceeded: request media exceeds limit 25165824'
    expect(isContextOverflowError({ message: rawGenerate })).toBe(false)
    expect(isContextOverflowError({ message: rawCompact })).toBe(false)
    expect(
      isContextOverflowError({
        message: 'Context limit exceeded',
        data: { details: rawGenerate },
      }),
    ).toBe(false)
    expect(
      isContextOverflowError({
        message:
          "This session's accumulated images or media attachments exceeded Google Antigravity's 24 MiB per-request inline media limit.",
      }),
    ).toBe(false)
    expect(
      isContextOverflowError({
        message:
          '当前会话累计的图片或媒体附件超过了 Google Antigravity 单次请求的 24 MiB 内联媒体上限。',
      }),
    ).toBe(false)
    expect(isContextOverflowError({ message: 'Image over 10 MB cannot be sent' })).toBe(false)
  })

  it('classifies real context overflow errors and structured codes', () => {
    expect(isContextOverflowError({ message: 'prompt is too long: 210000 > 200000' })).toBe(true)
    expect(
      isContextOverflowError({
        message: 'The input token count exceeds the maximum number of tokens allowed.',
      }),
    ).toBe(true)
    expect(
      isContextOverflowError({
        message: 'Request failed',
        data: { codexErrorInfo: 'context_length_exceeded' },
      }),
    ).toBe(true)
    expect(
      isContextOverflowError({
        code: 'auth_required',
        message: 'context_length_exceeded',
      }),
    ).toBe(false)
  })
})
