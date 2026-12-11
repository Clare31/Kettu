import type { Session, WebContents } from 'electron'

// 仅放行应用主窗口主帧实际使用的权限：剪贴板读写、本地字体枚举，以及原生 `<video controls>`
// 进入 HTML 全屏（`'fullscreen'`，不含无需用户交互的 `'automatic-fullscreen'`）。
const ALLOWED_PERMISSIONS: ReadonlySet<string> = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
  'local-fonts',
  'fullscreen',
])

export interface PermissionContext {
  /** The URL of the frame that asks, when Electron knows it. */
  url: string | undefined
  isMainFrame: boolean
}

/**
 * Whether a web permission is granted: only the clipboard ones and the installed fonts, and only
 * to the app's own page, in its main frame. Everything else, such as notifications, media and
 * geolocation, is denied.
 */
export function isPermissionAllowed(
  permission: string,
  context: PermissionContext,
  isOwnUrl: (url: string | undefined) => boolean,
): boolean {
  return context.isMainFrame && isOwnUrl(context.url) && ALLOWED_PERMISSIONS.has(permission)
}

/**
 * Denies every permission the app does not need. Electron grants all of them to a session that
 * has no handler, and the check handler is the one the web APIs ask first. A page the frame guard
 * does not trust now, as while a new frame is pending, gets nothing; nor does an artifact's frame,
 * which is never the app's page.
 */
export function restrictPermissions(
  session: Session,
  isOwnUrl: (url: string | undefined) => boolean,
  isFramed: (webContents: WebContents) => boolean,
): void {
  session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    callback(
      !isFramed(webContents) &&
        isPermissionAllowed(
          permission,
          { url: details.requestingUrl, isMainFrame: details.isMainFrame },
          isOwnUrl,
        ),
    )
  })
  session.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    return (
      webContents !== null &&
      !isFramed(webContents) &&
      isPermissionAllowed(
        permission,
        { url: details.requestingUrl ?? requestingOrigin, isMainFrame: details.isMainFrame },
        isOwnUrl,
      )
    )
  })
  // Devices (USB, HID, serial) are never granted, whatever was chosen before.
  session.setDevicePermissionHandler(() => false)
}
