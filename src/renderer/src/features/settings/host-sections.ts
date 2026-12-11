import {
  openSettings,
  openSettingsItem,
  openSettingsRow,
  useViewStore,
  type SettingsSection,
} from '@renderer/stores/view'
export const openHostSettings: (hostId: string | null) => void = () => {
  openSettings(useViewStore.getState().settings.section ?? 'agents')
}
export function openHostSettingsItem(
  _hostId: string | null,
  section: SettingsSection,
  item: string | null,
): void {
  openSettingsItem(section, item)
}
export function openHostSettingsRow(
  _hostId: string | null,
  section: SettingsSection,
  item: string | null,
  row: string,
): void {
  openSettingsRow(section, item, row)
}
export const FAVORITE_MODELS_ROW = 'favorite-models'
