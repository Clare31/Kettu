export type HostFeature =
  'updates' | 'thumbnails' | 'partThumbnails' | 'pinnedModels' | 'drives' | 'mkdir' | 'diagnostics'
export type ArtifactRecord =
  | 'thumbnails'
  | 'versions'
  | 'text'
  | 'parts'
  | 'documentSheet'
  | 'projectFiles'
  | 'changes'
  | 'repin'
  | 'deleteComment'
  | 'deleteCommentMessage'
export const useHostHas: (_feature: HostFeature) => boolean = () => true
export const useHostHasRecord: (_record: ArtifactRecord) => boolean = () => true
export const whenHostHas = (_feature: HostFeature, start: () => void): void => start()
export const useHostContext = (): { context?: 'web'; host?: string } => ({})
