import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './settings'
import { CATALOG, isSettingId, lockedNow, mergePatches } from './settings-catalog'

describe('settings catalog', () => {
  it('retains attachment and artifact settings without an IDE section', () => {
    expect(isSettingId('files.editor')).toBe(false)
    expect(isSettingId('filesSearch')).toBe(false)
    expect(isSettingId('artifacts.document-project-files')).toBe(true)
    expect(CATALOG['artifacts.document-project-files'].get?.(DEFAULT_SETTINGS, null)).toBe(
      DEFAULT_SETTINGS.general.documentProjectFiles,
    )
  })

  it('removes official app updates and problem reporting from the catalog', () => {
    for (const id of [
      'about.update',
      'about.automatic',
      'about.source',
      'about.issues',
      'about.email',
      'about.x',
      'about.wechat',
      'about.github',
      'advanced.report',
    ]) {
      expect(isSettingId(id)).toBe(false)
    }
    expect(DEFAULT_SETTINGS).not.toHaveProperty('updates')
  })

  it('keeps proxy credentials locked and replaces proxy modes as a whole', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      proxy: {
        mode: 'custom' as const,
        url: 'http://user:secret@localhost:8080',
        noProxy: '',
        applyToBrowser: false,
      },
    }
    expect(lockedNow('advanced.proxy', settings)).toBe(true)
    expect(
      mergePatches([
        { browser: { proxy: { mode: 'custom', url: 'http://localhost:8080', noProxy: '' } } },
        { browser: { proxy: { mode: 'direct' } } },
      ]),
    ).toEqual({ browser: { proxy: { mode: 'direct' } } })
  })
})
