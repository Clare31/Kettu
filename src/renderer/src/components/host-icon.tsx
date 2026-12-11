import { ComputerIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { SystemLogo } from './system-logo'
import { systemLogoOf } from '@renderer/lib/host-logo'

export function HostIcon({ platform, className }: { platform: string; className?: string }) {
  const logo = systemLogoOf(platform)
  return logo ? (
    <SystemLogo name={logo} className={className} />
  ) : (
    <HugeiconsIcon
      icon={ComputerIcon}
      size={24}
      strokeWidth={1.9}
      aria-hidden
      className={className}
    />
  )
}
