import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { normalizeSectorName } from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { toast } from '@renderer/components/ui/toast'
import { errorMessage } from '@renderer/lib/host'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'

export function AddSectorDialog() {
  const mode = useStocksStore((state) => state.addSectorDialogMode)
  const close = useStocksStore((state) => state.closeAddSectorDialog)
  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      {mode && <SectorForm key={mode} mode={mode} close={close} />}
    </Dialog>
  )
}

function SectorForm({ mode, close }: { mode: 'hot' | 'regular'; close: () => void }) {
  const { t } = useTranslation(['sidebar', 'common'])
  const id = useId()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const normalized = normalizeSectorName(name)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!normalized || saving) return
    const { pinnedSectors, customSectors, metaByPath, addSector } = useStocksStore.getState()
    const duplicate =
      pinnedSectors.includes(normalized) ||
      (mode === 'regular' &&
        (customSectors.includes(normalized) ||
          Object.values(metaByPath).some(
            (meta) =>
              meta.kind === 'stock' &&
              meta.status !== 'closed' &&
              stockSectorKey(meta) === normalized,
          )))
    if (duplicate) {
      setError(t('stock.sectorForm.duplicate'))
      return
    }
    setSaving(true)
    setError(null)
    try {
      await addSector(normalized, mode)
      close()
      toast(t('stock.sectorAdded', { sector: normalized }), undefined, { tone: 'success' })
    } catch (error) {
      setError(errorMessage(error))
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-112 max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>
          {t(mode === 'hot' ? 'stock.addHotSector' : 'stock.addRegularSector')}
        </DialogTitle>
        <DialogDescription>
          {t(
            mode === 'hot'
              ? 'stock.sectorForm.hotDescription'
              : 'stock.sectorForm.regularDescription',
          )}
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          if (event.nativeEvent.isComposing || event.keyCode === 229) event.preventDefault()
        }}
      >
        <label className="grid gap-1 text-small" htmlFor={id}>
          {t('stock.sectorForm.name')}
          <Input
            id={id}
            value={name}
            maxLength={40}
            autoFocus
            disabled={saving}
            placeholder={t('stock.sectorForm.placeholder')}
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
        </label>
        {error && (
          <p role="alert" className="text-small text-(--danger)">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close} disabled={saving}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" disabled={!normalized || saving}>
            {t(saving ? 'stock.saving' : 'stock.sectorForm.submit')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
