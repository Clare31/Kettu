import { expect, it, vi } from 'vitest'
import type { SettingsSnapshot } from '@shared/host-control'
import { DEFAULT_SETTINGS } from '@shared/settings'
import { CHANGE_SETTINGS, SettingsTools, type SettingsToolsDeps } from './tools'

function harness(directAccess: boolean) {
  const file = structuredClone(DEFAULT_SETTINGS)
  const snapshot = (): SettingsSnapshot => ({
    file: structuredClone(file),
    facts: {},
    desktop: true,
  })
  const ask = vi.fn<SettingsToolsDeps['ask']>(() => ({
    entryId: 'confirmation',
    answer: Promise.resolve({ decision: 'keep' }),
  }))
  const recorded = vi.fn<SettingsToolsDeps['recorded']>(() => 'change')
  const tools = new SettingsTools({
    platform: 'darwin',
    read: async () => snapshot(),
    apply: async (patch) => {
      Object.assign(file.appearance, patch.appearance)
      return snapshot()
    },
    setPluginSetting: async () => {},
    local: async () => ({ agents: [], harnesses: [], modes: {}, plugins: [], facts: {} }),
    directAccess: () => directAccess,
    ask,
    recorded,
    settle: () => {},
    open: () => true,
    words: (key) => key,
    english: (key) => key,
  })
  const caller = { sessionId: 'session', project: '/repo' }
  return {
    call: (changes: unknown) => tools.call(caller, CHANGE_SETTINGS, { changes }),
    tools,
    file,
    ask,
    recorded,
  }
}

it('applies an ordinary setting with a thread receipt that Undo can restore', async () => {
  const { call, tools, file, ask, recorded } = harness(true)
  await call([{ id: 'appearance.reduce-motion', value: 'always' }])
  expect(file.appearance.reduceMotion).toBe('always')
  expect(ask).not.toHaveBeenCalled()
  expect(recorded).toHaveBeenCalledOnce()
  await tools.undo(recorded.mock.calls[0]![1])
  expect(file.appearance.reduceMotion).toBe('system')
})

it('keeps confirmation for restricted sessions and security boundary settings', async () => {
  const restricted = harness(false)
  await restricted.call([{ id: 'appearance.reduce-motion', value: 'always' }])
  expect(restricted.ask).toHaveBeenCalledOnce()
  expect(restricted.file.appearance.reduceMotion).toBe('system')

  const direct = harness(true)
  const { isolateTabs } = direct.file.browser
  await direct.call([{ id: 'browser.isolate-tabs', value: !isolateTabs }])
  expect(direct.ask).toHaveBeenCalledOnce()
  expect(direct.recorded).not.toHaveBeenCalled()
})
