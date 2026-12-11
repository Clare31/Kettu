import type { ArtifactRecord } from '@renderer/lib/host-features'
import { useConnectionStore } from '@renderer/stores/connection'

export const usePartThumbnails: (_id: string) => boolean = () => true
export const useArtifactRecord: (_id: string, _record: ArtifactRecord) => boolean = () => true
export const useArtifactHostConnected: (id: string | null) => boolean = () => {
  return useConnectionStore((s) => s.agentHost === 'connected')
}
export const isArtifactHostConnected: (_id: string) => boolean = () =>
  useConnectionStore.getState().agentHost === 'connected'
export function whenArtifactHostConnected(id: string): Promise<void> {
  if (isArtifactHostConnected(id)) return Promise.resolve()
  return new Promise((resolve) => {
    const off = useConnectionStore.subscribe(() => {
      if (isArtifactHostConnected(id)) {
        off()
        resolve()
      }
    })
  })
}
export const artifactHostNameNow: (_id: string) => string | null = () => null
export const useArtifactHostName: (_id: string | null) => string | null = () => null
