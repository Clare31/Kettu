import { FolderOpenIcon, MoreHorizontalIcon, RefreshIcon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'
import { errorMessage } from '@renderer/lib/host'
import { useStocksStore } from '@renderer/stores/stocks'

export function StocksRootMenu() {
  const { t } = useTranslation('sidebar')
  const root = useStocksStore((state) => state.rootInfo?.rootPath)
  const report = (error: unknown) => toast(errorMessage(error), undefined, { tone: 'warning' })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="ui-as-chat-row__tool"
            title={root ?? t('stock.root.title')}
            aria-label={t('stock.root.title')}
          />
        }
      >
        <Glyph icon={MoreHorizontalIcon} size={15} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-80">
        <DropdownMenuLabel className="max-w-72 truncate" title={root}>
          {root ?? t('stock.root.title')}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void useStocksStore.getState().chooseRoot().catch(report)}>
          <Glyph icon={FolderOpenIcon} />
          {t('stock.root.choose')}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!root}
          onClick={() => {
            if (root) void window.kettu.shell.showItem(root).catch(report)
          }}
        >
          <Glyph icon={FolderOpenIcon} />
          {t('stock.root.reveal')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void useStocksStore.getState().initStocks().catch(report)}>
          <Glyph icon={RefreshIcon} />
          {t('stock.root.rescan')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
