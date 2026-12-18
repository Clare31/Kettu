import { useSyncExternalStore } from 'react'
import {
  DEFAULT_SETTINGS,
  type CodeSize,
  type ConversationWidth,
  type SettingsFile,
} from '@shared/settings'
import { showColorMode } from '@renderer/lib/color-mode'
import { applyLanguage } from '@renderer/lib/i18n'
import { applyUserFonts } from '@renderer/lib/user-fonts'
import { useSettingsStore, type SettingsStore } from './settings-store'
import { onColorsChange, useThemesStore } from './themes'
import { setThreadWidth } from './thread-width'

export { useSettingsStore, type SettingsStore }
export { applyUserFonts }

const darkQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

const reducedMotionQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null

const reducedMotionListeners = new Set<() => void>()
let reducedMotionListening = false

export function subscribeReducedMotion(listener: () => void): () => void {
  if (!reducedMotionListening) {
    reducedMotionListening = true
    const notify = () => {
      for (const cb of reducedMotionListeners) cb()
    }
    reducedMotionQuery?.addEventListener('change', notify)
    if (typeof MutationObserver !== 'undefined') onColorsChange(notify)
  }
  reducedMotionListeners.add(listener)
  return () => {
    reducedMotionListeners.delete(listener)
  }
}

let motionTheme: ReturnType<typeof useThemesStore.getState>['shown'] | undefined
let motionThemeMode: string | undefined
let themeDisablesMotion = false

function themeNoMotion(): boolean {
  if (typeof document === 'undefined') return false
  const theme = useThemesStore.getState().shown
  const root = document.documentElement
  const mode = root.dataset.theme
  if (theme !== motionTheme || mode !== motionThemeMode) {
    motionTheme = theme
    motionThemeMode = mode
    themeDisablesMotion = getComputedStyle(root).getPropertyValue('--motion-none').trim() === 'on'
  }
  return themeDisablesMotion
}

function prefersSystemReducedMotion(): boolean {
  return (reducedMotionQuery?.matches ?? false) || themeNoMotion()
}

/** Applies the selected code font size preset onto `:root`. */
export function applyCodeSize(root: HTMLElement, size: CodeSize): void {
  root.dataset.codeSize = size
}

/** Applies the selected conversation width preset onto `:root`. */
export function applyConversationWidth(root: HTMLElement, width: ConversationWidth): void {
  root.dataset.conversationWidth = width
}

export function applyAppearance(settings: SettingsFile, fade = false): void {
  const root = document.documentElement
  const { theme, textSize, codeSize, conversationWidth, reduceMotion, zoom, fonts } =
    settings.appearance
  const dark = theme === 'dark' || (theme === 'system' && (darkQuery?.matches ?? false))
  showColorMode(dark ? 'dark' : 'light', fade)
  root.dataset.textSize = textSize
  applyCodeSize(root, codeSize)
  applyConversationWidth(root, conversationWidth)
  root.dataset.reduceMotion = reduceMotion
  root.style.setProperty('--zoom', String(zoom))
  applyUserFonts(root, fonts)
}

/**
 * Loads the settings, applies appearance as attributes on <html> and the language, and follows
 * every change.
 */
export async function initSettings(): Promise<void> {
  applyAppearance(DEFAULT_SETTINGS)
  darkQuery?.addEventListener('change', () => {
    const { settings, loaded } = useSettingsStore.getState()
    applyAppearance(settings, loaded)
  })
  useSettingsStore.subscribe((state, previous) => {
    // The settings read at launch replace the defaults at once; later changes fade.
    if (state.settings.appearance !== previous.settings.appearance) {
      applyAppearance(state.settings, previous.loaded)
    }
    // Switching the preset after launch clears any prior drag override so it takes effect at once.
    if (
      previous.loaded &&
      state.settings.appearance.conversationWidth !== previous.settings.appearance.conversationWidth
    ) {
      setThreadWidth(null)
    }
    if (state.settings.general.language !== previous.settings.general.language) {
      applyLanguage(state.settings.general.language)
    }
  })
  window.kettu.settings.onChanged((settings) => useSettingsStore.setState({ settings }))
  const settings = await window.kettu.settings.get()
  useSettingsStore.setState({ settings, loaded: true })
  applyAppearance(settings)
  applyLanguage(settings.general.language)
}

/** 当前是否启用了减少动态效果（应用设置或操作系统偏好）。 */
export function prefersReducedMotion(): boolean {
  return (
    useSettingsStore.getState().settings.appearance.reduceMotion === 'always' ||
    prefersSystemReducedMotion()
  )
}

/** 响应式订阅减少动态效果状态（合并应用内设置与系统 `prefers-reduced-motion`）。 */
export function usePrefersReducedMotion(): boolean {
  const always = useSettingsStore((s) => s.settings.appearance.reduceMotion === 'always')
  const systemReduced = useSyncExternalStore(
    subscribeReducedMotion,
    prefersSystemReducedMotion,
    () => false,
  )
  return always || systemReduced
}
