import { useTranslation } from 'react-i18next'
import { useThumbnail, type ThumbnailOf } from './thumbnails'

export function PreviewOnly({ summary }: { summary: ThumbnailOf | null }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 overflow-auto p-6 text-center">
      {summary && <Preview summary={summary} />}
      <div className="flex max-w-sm flex-col items-center gap-1">
        <Elsewhere />
      </div>
    </div>
  )
}

function Elsewhere() {
  const { t } = useTranslation('artifacts')
  return (
    <>
      <b className="text-sm font-medium text-primary">{t('viewer.previewOnly.title')}</b>
      <p className="text-xs text-secondary">{t('viewer.previewOnly.body')}</p>
    </>
  )
}

function Preview({ summary }: { summary: ThumbnailOf }) {
  const thumbnail = useThumbnail(summary, true)
  if (thumbnail.state !== 'ready') return null
  return (
    <img
      src={thumbnail.src}
      alt=""
      className="max-h-[60%] max-w-full rounded-lg object-contain shadow-card"
    />
  )
}
