import type { Platform } from '@shared/platform'

export const separator = (platform: Platform): '/' | '\\' => (platform === 'win32' ? '\\' : '/')
export const homeStart = (platform: Platform): string => '~' + separator(platform)
export function joinPath(folder: string, name: string, platform: Platform): string {
  return folder + (/[\\/]$/.test(folder) ? '' : separator(platform)) + name
}
