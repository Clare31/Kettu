import { platformFamily } from '@shared/platform'
import type { SystemLogoName } from '@renderer/components/system-logo'

export const systemLogoOf = (platform: string): SystemLogoName | null => platformFamily(platform)
