import { useTranslation } from 'react-i18next'
import type { AppInfo } from '@shared/ipc'
import { BrandIcon } from '@renderer/components/brand'
import { Skel } from './controls'
import { PageHeader } from './rows'

export function AboutHero({ info }: { info: AppInfo | null }) {
  const { t } = useTranslation('settings')
  return (
    <>
      <PageHeader id="settings-about" title={t('sections.about')}>
        {t('pages.about')}
      </PageHeader>
      <div className="k-about">
        <BrandIcon size={48} />
        <span className="ui-sg-label">
          <b>{info?.name ?? 'Kettu'}</b>
          <small>{t('about.version.description')}</small>
          {info ? (
            <small data-selectable="" className="k-num">
              {t('about.version.line', { version: info.version, system: info.system })}
            </small>
          ) : (
            <Skel width={176} className="mt-1" />
          )}
        </span>
      </div>
    </>
  )
}
