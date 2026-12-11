import type { BrowserCallAnswer } from '@shared/browser'

export type BrowserTarget = { kind: 'main' } | { kind: 'device'; portId: string } | { kind: 'gone' }

const ERROR_CODES = new Set([
  'user_has_control',
  'stopped',
  'not_allowed',
  'needs_allow',
  'stale_ref',
  'timeout',
  'navigation_failed',
  'no_page',
  'invalid',
  'unavailable',
])

export function answerOf(result: unknown, problem: unknown): BrowserCallAnswer {
  const error = problem as { code?: unknown; message?: unknown; tab?: unknown } | undefined
  if (error && typeof error === 'object') {
    const code = typeof error.code === 'string' && ERROR_CODES.has(error.code) ? error.code : null
    if (code) {
      const tab = code === 'needs_allow' ? tabOf(error.tab) : null
      if (code === 'needs_allow' && !tab) {
        return { error: { code: 'invalid', message: 'Main gave no answer to the call.' } }
      }
      return {
        error: {
          code: code as Extract<BrowserCallAnswer, { error: unknown }>['error']['code'],
          message: typeof error.message === 'string' ? error.message : 'The call failed.',
          ...(tab ? { tab } : {}),
        },
      }
    }
  }
  const value = result as { text?: unknown; value?: unknown; image?: unknown } | undefined
  if (
    value &&
    typeof value === 'object' &&
    typeof value.text === 'string' &&
    typeof value.value === 'object' &&
    value.value !== null
  ) {
    return {
      result: {
        text: value.text,
        value: value.value as Record<string, unknown>,
        ...(typeof value.image === 'string' ? { image: value.image } : {}),
      },
    }
  }
  return { error: { code: 'invalid', message: 'Main gave no answer to the call.' } }
}

function tabOf(value: unknown): { id: string; title: string } | null {
  const { id, title } = (value ?? {}) as { id?: unknown; title?: unknown }
  if (typeof id !== 'string' || id === '' || id.length > 64) return null
  return { id, title: typeof title === 'string' ? title.slice(0, 200) : id }
}
