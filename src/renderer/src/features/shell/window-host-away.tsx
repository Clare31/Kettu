import type { ReactNode } from 'react'
export const WindowHostAway: (props: {
  hostId?: string | null
  read: boolean
  className?: string
}) => null = () => null
export function AwayContent({ children }: { away: boolean; children: ReactNode }) {
  return children
}
