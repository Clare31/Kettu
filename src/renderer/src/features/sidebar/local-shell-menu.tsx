import {
  ComputerIcon,
  KeyboardIcon,
  Moon02Icon,
  PaintBoardIcon,
  Settings01Icon,
  Sun03Icon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { Icon } from '@renderer/components/affect/app-shell'
import { ProfileMenu, type ProfileMenuItem } from '@renderer/components/affect/profile-menu'
import { SegmentedControl } from '@renderer/components/affect/segmented-control'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import { useAppInfo } from '@renderer/lib/use-app-info'
import { useOverlayPresence } from '@renderer/stores/overlays'
import { useSettingsStore } from '@renderer/stores/settings'
import { openSettings, showShortcuts } from '@renderer/stores/view'

const THEMES = ['system', 'light', 'dark'] as const
type Theme = (typeof THEMES)[number]

const THEME_ICONS = { system: ComputerIcon, light: Sun03Icon, dark: Moon02Icon } as const

function MenuIcon({ icon }: { icon: Parameters<typeof Icon>[0]['icon'] }) {
  return <Icon icon={icon} size={16} />
}

function ColorMode() {
  const { t } = useTranslation('sidebar')
  const theme = useSettingsStore((s) => s.settings.appearance.theme)
  const choose = (next: Theme) =>
    void useSettingsStore
      .getState()
      .update({ appearance: { theme: next } })
      .catch((error: unknown) => console.warn('Could not change the theme', error))
  return (
    <div className="kettu-theme-row">
      <span className="ui-pmc__icon">
        <MenuIcon icon={PaintBoardIcon} />
      </span>
      <span className="kettu-theme-row__label">{t('account.theme')}</span>
      <SegmentedControl<Theme>
        aria-label={t('account.theme')}
        variant="tray"
        size="sm"
        value={theme}
        onChange={choose}
        options={THEMES.map((value) => ({
          value,
          icon: <Icon icon={THEME_ICONS[value]} size={14} />,
          ariaLabel: t(`account.themes.${value}`),
        }))}
      />
    </div>
  )
}

export function LocalMenu({ close }: { close: () => void }) {
  const { t } = useTranslation('sidebar')
  const info = useAppInfo()
  const settingsShortcut = useFormattedShortcut('settings')
  const shortcutsKey = useFormattedShortcut('showShortcuts')
  useOverlayPresence(true, { dismissible: true })

  const then = (run: () => void) => () => {
    close()
    run()
  }

  const items: ProfileMenuItem[] = [
    {
      id: 'mode',
      label: t('account.theme'),
      control: <ColorMode />,
    },
    {
      id: 'settings',
      label: t('account.settings'),
      icon: <MenuIcon icon={Settings01Icon} />,
      shortcut: settingsShortcut,
      divider: true,
      onSelect: then(() => openSettings()),
    },
    {
      id: 'shortcuts',
      label: t('account.shortcuts'),
      icon: <MenuIcon icon={KeyboardIcon} />,
      shortcut: shortcutsKey,
      onSelect: then(() => showShortcuts(true)),
    },
  ]

  const subtitle = info
    ? `Kettu ${info.version} · ${t('account.selfHosted')}`
    : t('account.selfHosted')

  return (
    <div role="presentation" className="kettu-account">
      <ProfileMenu
        className="kettu-account__card"
        name={t('account.selfHosted')}
        email={subtitle}
        avatar={
          <span className="kettu-account__avatar">
            <Icon icon={ComputerIcon} size={18} />
          </span>
        }
        items={items}
        labels={{ menu: t('account.settings') }}
      />
    </div>
  )
}
