import { HostChip } from '@renderer/features/session/composer/host-chip'

export function HostMenu({
  hostId,
}: {
  hostId: string | null
  onChoose: (hostId: string | null) => void
}) {
  return <HostChip hostId={hostId} />
}
