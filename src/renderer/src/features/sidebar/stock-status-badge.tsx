import { ArrowDown01Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { isStockStatus, STOCK_STATUSES, type StockStatus } from '@shared/ashare-stocks'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'
import { errorMessage } from '@renderer/lib/host'
import { useStocksStore } from '@renderer/stores/stocks'

export function StockStatusBadge({
  projectPath,
  status,
  inlineInButton = false,
}: {
  projectPath: string
  status: StockStatus
  inlineInButton?: boolean
}) {
  const { t } = useTranslation('sidebar')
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
        <DropdownMenuItem onClick={() => useStocksStore.getState().openEditDialog(projectPath)}>
          <Glyph icon={PencilEdit02Icon} />
          {t('stock.edit')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
