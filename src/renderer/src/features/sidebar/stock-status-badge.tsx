import { memo } from 'react'
import { ArrowDown01Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  isStockStatus,
  STOCK_ROLE_PRESETS,
  STOCK_STATUSES,
  type StockStatus,
} from '@shared/ashare-stocks'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'
import { errorMessage } from '@renderer/lib/host'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'

export const StockStatusBadge = memo(function StockStatusBadge({
  projectPath,
  status,
  inlineInButton = false,
}: {
  projectPath: string
  status: StockStatus
  inlineInButton?: boolean
}) {
  const { t } = useTranslation('sidebar')
  const meta = useStocksStore((state) => state.metaByPath[projectPath])
  const currentSector = meta ? stockSectorKey(meta) : ''
  const secondaryConcepts = (meta?.concepts ?? []).filter((concept) => concept !== currentSector)
  const props = {
    className: 'kettu-stock-status',
    'data-status': status,
    'aria-label': t('stock.changeStatus'),
    title: t('stock.changeStatus'),
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        nativeButton={!inlineInButton}
        render={
          inlineInButton ? (
            <span
              {...props}
              role="button"
              tabIndex={0}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            />
          ) : (
            <button {...props} type="button" />
          )
        }
      >
        {t(`stock.status.${status}`)}
        <Glyph icon={ArrowDown01Icon} size={10} />
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(event) => event.stopPropagation()}>
        <DropdownMenuGroup>
          <DropdownMenuRadioGroup
            value={status}
            onValueChange={(next) => {
              if (!isStockStatus(next) || next === status) return
              void useStocksStore
                .getState()
                .updateStock(projectPath, { status: next })
                .catch((error: unknown) =>
                  toast(errorMessage(error), undefined, { tone: 'warning' }),
                )
            }}
          >
            {STOCK_STATUSES.map((value) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {t(`stock.status.${value}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {meta?.kind === 'stock' && currentSector && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('stock.role.label')}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={meta.currentRole?.role ?? ''}
                onValueChange={(next) => {
                  if (!next) return
                  void useStocksStore
                    .getState()
                    .updateStock(projectPath, {
                      currentRole: {
                        theme: currentSector,
                        role: next,
                        ...(meta.currentRole?.reason ? { reason: meta.currentRole.reason } : {}),
                      },
                    })
                    .then(() => toast(t('stock.roleUpdated', { name: meta.name, role: next })))
                    .catch((error: unknown) =>
                      toast(errorMessage(error), undefined, { tone: 'warning' }),
                    )
                }}
              >
                {[
                  ...(meta.currentRole &&
                  !(STOCK_ROLE_PRESETS as readonly string[]).includes(meta.currentRole.role)
                    ? [meta.currentRole.role]
                    : []),
                  ...STOCK_ROLE_PRESETS,
                ].map((role) => (
                  <DropdownMenuRadioItem key={role} value={role}>
                    {role}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              {meta.currentRole && (
                <DropdownMenuItem
                  onClick={() => {
                    void useStocksStore
                      .getState()
                      .updateStock(projectPath, { currentRole: null })
                      .then(() => toast(t('stock.roleCleared', { name: meta.name })))
                      .catch((error: unknown) =>
                        toast(errorMessage(error), undefined, { tone: 'warning' }),
                      )
                  }}
                >
                  {t('stock.role.clear')}
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {meta && secondaryConcepts.length > 0 && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('stock.switchPrimaryTheme')}</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={currentSector}
                onValueChange={(next) => {
                  if (!next || next === currentSector) return
                  void useStocksStore
                    .getState()
                    .switchStockSector(projectPath, next)
                    .then(() => toast(t('stock.themeSwitched', { name: meta.name, sector: next })))
                    .catch((error: unknown) =>
                      toast(errorMessage(error), undefined, { tone: 'warning' }),
                    )
                }}
              >
                {(currentSector ? [currentSector, ...secondaryConcepts] : secondaryConcepts).map(
                  (concept) => (
                    <DropdownMenuRadioItem key={concept} value={concept}>
                      {concept}
                    </DropdownMenuRadioItem>
                  ),
                )}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => useStocksStore.getState().openEditDialog(projectPath)}>
          <Glyph icon={PencilEdit02Icon} />
          {t('stock.edit')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
})
