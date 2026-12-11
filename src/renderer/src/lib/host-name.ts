import { useTranslation } from 'react-i18next'
export function useThisComputerName(): string {
  const { t } = useTranslation('sidebar')
  return t('hosts.thisComputer')
}
