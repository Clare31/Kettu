/** A side pane the user used last, which Mod+W closes a tab of rather than the window. */
export type UsedPane = { kind: 'browser' }

// A tab pressed by the pointer does not take the focus, so the focused element alone cannot tell.
let used: UsedPane | null = null

function paneOf(target: Element | null): UsedPane | null {
  if (target?.closest('[data-browser-panel]')) return { kind: 'browser' }
  return null
}

let panelUsed = false

function track(event: Event): void {
  const target = event.target instanceof Element ? event.target : null
  used = paneOf(target)
  panelUsed = !!target?.closest('[data-side-panel]')
}

document.addEventListener('pointerdown', track, true)
document.addEventListener('focusin', track, true)

function onScreen(): boolean {
  return !!document.querySelector('[data-browser-panel]')
}

/**
 * The side pane the user used last, while it is on screen; else null. A page in the browser pane
 * takes the keyboard focus from the app's own page, so main says when it has it.
 */
export function usedPane(browserFocused = false): UsedPane | null {
  const pane = browserFocused ? ({ kind: 'browser' } as const) : used
  return pane && onScreen() ? pane : null
}

/** Whether the side panel is what the user used last, while it is on screen. */
export function sidePanelUsed(browserFocused = false): boolean {
  return (browserFocused || panelUsed) && !!document.querySelector('[data-side-panel]')
}
