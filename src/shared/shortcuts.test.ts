import { describe, expect, it } from 'vitest'
import {
  builtinReservedShortcuts,
  findShortcutConflict,
  shouldAllowShortcutInFocus,
} from './shortcuts'

describe('shortcut conflicts after removing the file workspace', () => {
  it.each(['darwin', 'win32', 'linux'])(
    'releases Mod+P on %s while protecting attachments',
    (platform) => {
      expect(builtinReservedShortcuts(platform).some((shortcut) => shortcut.keys === 'Mod+P')).toBe(
        false,
      )
      expect(findShortcutConflict('newSession', 'Mod+P', {}, platform)).toBeNull()
      expect(findShortcutConflict('newSession', 'Mod+U', {}, platform)).toEqual({
        kind: 'builtin',
        builtinId: 'addFiles',
        binding: 'Mod+U',
      })
      expect(findShortcutConflict('newSession', 'Mod+F', {}, platform)).toEqual({
        kind: 'builtin',
        builtinId: 'findInSession',
        binding: 'Mod+F',
      })
    },
  )

  it('keeps customized shortcuts out of text inputs and recording controls', () => {
    expect(
      shouldAllowShortcutInFocus(
        'newSession',
        'Mod+P',
        {
          recording: false,
          inTextInput: true,
          inComposer: false,
        },
        'darwin',
        true,
      ),
    ).toBe(false)
    expect(
      shouldAllowShortcutInFocus(
        'newSession',
        'Mod+P',
        {
          recording: true,
          inTextInput: false,
          inComposer: false,
        },
        'darwin',
        true,
      ),
    ).toBe(false)
    expect(
      shouldAllowShortcutInFocus(
        'newSession',
        'Mod+P',
        {
          recording: false,
          inTextInput: false,
          inComposer: false,
        },
        'darwin',
        true,
      ),
    ).toBe(true)
  })
})
