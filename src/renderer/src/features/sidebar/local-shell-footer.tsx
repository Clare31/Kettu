import { useEffect } from 'react'
import { ComputerIcon, Settings01Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { Icon, type AppShellProps } from '@renderer/components/affect/app-shell'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import { setSettingsDot, useUpdatesStore } from '@renderer/stores/updates'
import { openSettings, useViewStore } from '@renderer/stores/view'
import { LocalMenu } from './local-shell-menu'

export function useLocalShellFooter(): Pick<AppShellProps, 'user' | 'userMenu' | 'userAction'> {
  const { t } = useTranslation('sidebar')
  const settingsOpen = useViewStore((s) => s.settings.open)
  const attention = useUpdatesStore((s) => s.settingsDot)
  const settingsShortcut = useFormattedShortcut('settings')

  useEffect(() => {
    if (settingsOpen) setSettingsDot(false)
  }, [settingsOpen])

  return {
    user: {
      name: t('account.selfHosted'),
      mark: (
        <span className="ui-as-user__initials">
          <Icon icon={ComputerIcon} size={12} />
        </span>
      ),
    },
    userMenu: (close) => <LocalMenu close={close} />,
    userAction: {
      icon: Settings01Icon,
      label: attention ? t('account.settingsAttention') : t('account.settings'),
      shortcut: settingsShortcut,
      onClick: () => openSettings(),
      dot: attention,
    },
  }
}
