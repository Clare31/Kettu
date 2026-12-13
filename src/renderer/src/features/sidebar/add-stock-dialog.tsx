import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  isValidTradeDate,
  parseConceptInputText,
  parseStockCode,
  STOCK_ROLE_PRESETS,
  STOCK_STATUSES,
  todayTradeDate,
  type StockProjectMeta,
  type StockStatus,
} from '@shared/ashare-stocks'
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
import { stockConceptsForSector, stockSectorKey, useStocksStore } from '@renderer/stores/stocks'

export function AddStockDialog() {
  const adding = useStocksStore((state) => state.addDialogOpen)
  const defaultSector = useStocksStore((state) => state.addDefaultSector)
  const path = useStocksStore((state) => state.editingPath)
  const meta = useStocksStore((state) => (path ? state.metaByPath[path] : undefined))
  const close = useStocksStore((state) => state.closeStockDialog)
  return (
    <Dialog
      open={adding || path !== null}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      {(adding || path) && (
        <StockForm
          key={`${path ?? 'new'}:${defaultSector ?? ''}`}
          path={path}
          meta={meta}
          defaultSector={defaultSector}
          close={close}
        />
      )}
    </Dialog>
  )
}

function StockForm({
  path,
  meta,
  defaultSector,
  close,
}: {
  path: string | null
  meta?: StockProjectMeta
  defaultSector: string | null
  close: () => void
}) {
  const { t } = useTranslation(['sidebar', 'common'])
  const id = useId()
  const [code, setCode] = useState(meta?.code ?? '')
  const [name, setName] = useState(meta?.name ?? '')
  const [status, setStatus] = useState<StockStatus>(meta?.status ?? 'watching')
  const currentSector = meta ? stockSectorKey(meta) : ''
  const [sector, setSector] = useState(meta ? currentSector : (defaultSector ?? ''))
  const originalConceptsText = meta?.concepts?.join('、') ?? ''
  const [conceptsText, setConceptsText] = useState(originalConceptsText)
  const [roleText, setRoleText] = useState(meta?.currentRole?.role ?? '')
  const [roleReason, setRoleReason] = useState(meta?.currentRole?.reason ?? '')
  const [note, setNote] = useState(meta?.note ?? '')
  const [createdDate, setCreatedDate] = useState(meta?.createdDate ?? todayTradeDate())
  const [querying, setQuerying] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const manualName = useRef(Boolean(meta))
  const queryVersion = useRef(0)
  const currentCode = useRef(code)
  const parsed = parseStockCode(code)
  const nextSector = sector.trim()
  const trimmedRole = roleText.trim()
  const roleTheme = nextSector || meta?.currentRole?.theme || ''
  const roleNeedsSector = Boolean(trimmedRole && !roleTheme)
  const concepts = (
    conceptsText === originalConceptsText
      ? (meta?.concepts ?? [])
      : parseConceptInputText(conceptsText)
  ).filter((concept) => concept !== nextSector)
  useEffect(() => {
    const version = ++queryVersion.current
    const parsedCode = parseStockCode(code)
    let cancelled = false
    if (path || !parsedCode) return
    const timer = setTimeout(() => {
      setQuerying(true)
      void useStocksStore
        .getState()
        .lookupCode(parsedCode.code)
        .then((result) => {
          if (cancelled || version !== queryVersion.current || currentCode.current !== code) return
          if (result && !manualName.current) setName(result.name)
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled && version === queryVersion.current) setQuerying(false)
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      cancelled = true
    }
  }, [code, path])

  const valid =
    (path !== null || parsed !== null) &&
    name.trim().length > 0 &&
    isValidTradeDate(createdDate) &&
    !roleNeedsSector
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || saving) return
    setSaving(true)
    setError(null)
    const currentRole = trimmedRole
      ? {
          theme: roleTheme,
          role: trimmedRole,
          ...(roleReason.trim() ? { reason: roleReason.trim() } : {}),
        }
      : undefined
    try {
      if (path) {
        await useStocksStore.getState().updateStock(path, {
          name,
          status,
          createdDate,
          ...(nextSector !== currentSector ? { sector } : {}),
          concepts: stockConceptsForSector(concepts, nextSector, currentSector),
          note,
          ...(currentRole ? { currentRole } : meta?.currentRole ? { currentRole: null } : {}),
        })
      } else {
        const result = await useStocksStore.getState().createStock({
          kind: 'stock',
          code: parsed!.code,
          name,
          status,
          createdDate,
          sector,
          ...(concepts.length ? { concepts } : {}),
          note,
          ...(currentRole ? { currentRole } : {}),
        })
        if (result.reused) {
          useStocksStore.getState().openEditDialog(result.path)
          toast(t('stock.reused'))
          return
        }
      }
      toast(t(path ? 'stock.updated' : 'stock.created'), undefined, { tone: 'success' })
      close()
    } catch (error) {
      setError(errorMessage(error))
      setSaving(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-112 max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{t(path ? 'stock.edit' : 'stock.add')}</DialogTitle>
        <DialogDescription>{t('stock.form.description')}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229))
            event.preventDefault()
        }}
      >
        {meta?.kind !== 'market' && (
          <label className="grid gap-1 text-small" htmlFor={`${id}-code`}>
            {t('stock.form.code')}
            <div className="flex items-center gap-2">
              <Input
                id={`${id}-code`}
                value={code}
                disabled={path !== null}
                inputMode="numeric"
                autoFocus={!path}
                maxLength={9}
                placeholder="600519"
                onChange={(event) => {
                  currentCode.current = event.target.value
                  ++queryVersion.current
                  setCode(event.target.value)
                  setQuerying(false)
                  if (!manualName.current) setName('')
                }}
              />
              {parsed && <span className="kettu-stock-status">{parsed.exchange}</span>}
            </div>
          </label>
        )}
        <label className="grid gap-1 text-small" htmlFor={`${id}-name`}>
          {t('stock.form.name')}
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={60}
            onChange={(event) => {
              manualName.current = true
              setName(event.target.value)
            }}
          />
          {querying && (
            <span className="text-caption text-secondary" role="status">
              {t('stock.form.lookup')}
            </span>
          )}
        </label>
        <div className="grid gap-1">
          <span className="text-small">{t('stock.form.status')}</span>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('stock.form.status')}>
            {STOCK_STATUSES.map((value) => (
              <Button
                key={value}
                type="button"
                size="xs"
                variant={status === value ? 'secondary' : 'ghost'}
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
              >
                {t(`stock.status.${value}`)}
              </Button>
            ))}
          </div>
        </div>
        <label className="grid gap-1 text-small" htmlFor={`${id}-date`}>
          {t('stock.form.createdDate')}
          <Input
            id={`${id}-date`}
            type="date"
            value={createdDate}
            onChange={(event) => setCreatedDate(event.target.value)}
          />
        </label>
        {meta?.kind !== 'market' && (
          <>
            <label className="grid gap-1 text-small" htmlFor={`${id}-sector`}>
              {t('stock.form.sector')}
              <Input
                id={`${id}-sector`}
                value={sector}
                maxLength={40}
                onChange={(event) => setSector(event.target.value)}
              />
            </label>
            <label className="grid gap-1 text-small" htmlFor={`${id}-concepts`}>
              {t('stock.form.concepts')}
              <Input
                id={`${id}-concepts`}
                value={conceptsText}
                placeholder={t('stock.form.conceptsPlaceholder')}
                onChange={(event) => setConceptsText(event.target.value)}
              />
              {concepts.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {concepts.map((concept) => (
                    <span key={concept} className="kettu-stock-concept-pill" title={concept}>
                      <span className="truncate">{concept}</span>
                    </span>
                  ))}
                </span>
              )}
            </label>
            <div className="grid gap-1 text-small">
              <label htmlFor={`${id}-role`}>{t('stock.form.role')}</label>
              <div className="flex flex-wrap gap-1" role="group" aria-label={t('stock.form.role')}>
                {STOCK_ROLE_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="xs"
                    variant={trimmedRole === preset ? 'secondary' : 'ghost'}
                    aria-pressed={trimmedRole === preset}
                    onClick={() => setRoleText(trimmedRole === preset ? '' : preset)}
                  >
                    {preset}
                  </Button>
                ))}
              </div>
              <Input
                id={`${id}-role`}
                maxLength={40}
                value={roleText}
                placeholder={t('stock.form.rolePlaceholder')}
                onChange={(event) => setRoleText(event.target.value)}
              />
              {roleNeedsSector && (
                <span className="text-caption text-(--danger)">
                  {t('stock.form.roleNeedsSector')}
                </span>
              )}
              {trimmedRole && (
                <Input
                  maxLength={300}
                  value={roleReason}
                  aria-label={t('stock.form.roleReasonPlaceholder')}
                  placeholder={t('stock.form.roleReasonPlaceholder')}
                  onChange={(event) => setRoleReason(event.target.value)}
                />
              )}
            </div>
          </>
        )}
        <label className="grid gap-1 text-small" htmlFor={`${id}-note`}>
          {t('stock.form.note')}
          <Input
            id={`${id}-note`}
            value={note}
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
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
          <Button type="submit" disabled={!valid || saving}>
            {t(saving ? 'stock.saving' : 'stock.save')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
