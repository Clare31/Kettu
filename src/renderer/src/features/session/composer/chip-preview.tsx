import {
  BubbleChatIcon,
  ChartIncreaseIcon,
  GlobalIcon,
  Layers01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { SlashCommand } from '@shared/thread'
import { ASHARE_SECTOR_STOCK_LIMIT, type AshareMentionRef } from '@shared/ashare-mentions'
import { formatStockThesisSummary } from '@shared/ashare-stocks'
import {
  useAshareSectorStocks,
  useAshareStockPath,
} from '@renderer/features/ashare/ashare-mentions'
import { BotAvatar } from '@renderer/features/bots/bot-avatar'
import type { FilePreviewSource } from '@renderer/features/files/file-hover-cache'
import { parseLineRangeText, shouldReadAsText } from '@renderer/features/files/file-hover-model'
import {
  FileHoverPreviewCard,
  type FileHoverPreviewKind,
} from '@renderer/features/files/file-hover-preview'
import { Glyph } from '@renderer/features/shell/glyph'
import { fileUrlPath, relativePath } from '@renderer/lib/format'
import { hostPlatform, isMac } from '@renderer/lib/platform'
import type { DraftAttachment } from '@renderer/stores/attachments'
import { useSettingsStore } from '@renderer/stores/settings'
import { stockSectorKey, useStocksStore } from '@renderer/stores/stocks'
import { defaultDestination } from '../link-open'
import type { EditorChip as Chip } from './chips'
import { commandSourceName } from './command-source'

/** What a chip sends, on hover: scrollable code/image preview, a folder notice, or a link card. */
export function ChipPreview({
  chip,
  item,
  commands,
  agentName,
  sessionId,
  projectPath,
  inSession,
  onOpen,
}: {
  chip: Chip
  item: DraftAttachment | undefined
  commands?: readonly SlashCommand[]
  agentName?: string
  sessionId?: string | null
  projectPath: string | null
  /** A session's composer, whose links may open in its page in Kettu's browser. */
  inSession: boolean
  /** Opens the referenced file/image from the scrollable preview card's header action. */
  onOpen?: (() => void) | null
}) {
  const { t } = useTranslation('composer')
  const thread = useSettingsStore((s) => s.settings.thread)
  if (chip.kind === 'command') return null
  if (chip.kind === 'ashare') {
    return chip.ashare.kind === 'stock' ? (
      <AshareStockPreview reference={chip.ashare} />
    ) : (
      <AshareSectorPreview scope={chip.ashare} />
    )
  }
  if (chip.kind === 'quote') {
    const canJump = Boolean(chip.quote.entryId && onOpen)
    return (
      <div className="w-85 max-w-full px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between gap-3 text-caption text-tertiary">
          <span className="min-w-0 truncate">
            {chip.quote.turnNumber != null
              ? t('chips.quotedTurn', { turn: chip.quote.turnNumber })
              : t('chips.quotedText')}
          </span>
          {canJump && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onOpen?.()}
              className="shrink-0 cursor-pointer text-caption text-tertiary transition-colors hover:text-primary"
            >
              {t('chips.clickToJump')}
            </button>
          )}
        </div>
        <blockquote className="max-h-60 overflow-y-auto border-l-2 border-strong pl-2 text-hint leading-[1.55] whitespace-pre-wrap break-words text-primary">
          {chip.quote.text}
        </blockquote>
      </div>
    )
  }
  if (chip.kind === 'session') {
    return (
      <div className="flex w-76 max-w-full flex-col gap-1.5 p-2.5">
        <div className="flex items-center gap-1.75 text-small">
          <Glyph icon={BubbleChatIcon} className="size-3.5 shrink-0 text-control-on" />
          <span className="min-w-0 flex-1 truncate font-medium text-primary">
            {chip.session.title}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 text-caption text-secondary">
          <div className="truncate">
            <span className="text-tertiary">{t('chips.sessionProject')}: </span>
            <span className="font-mono">{chip.session.projectPath}</span>
          </div>
          {chip.session.hostName && (
            <div className="truncate">
              <span className="text-tertiary">{t('chips.sessionHost')}: </span>
              <span>{chip.session.hostName}</span>
            </div>
          )}
          <div className="truncate">
            <span className="text-tertiary">{t('chips.sessionId')}: </span>
            <span className="font-mono">{chip.session.sessionId}</span>
          </div>
        </div>
        <div className="flex gap-3 text-caption text-tertiary">
          <span>{t('chips.clickToOpen')}</span>
          <span>{t('chips.backspaceRemoves', { key: isMac ? '⌫' : 'Backspace' })}</span>
        </div>
      </div>
    )
  }
  if (chip.kind === 'bot' && chip.bot) {
    return (
      <div className="flex w-72 max-w-full flex-col gap-1.5 p-2.5">
        <div className="flex items-center gap-2 text-small">
          <BotAvatar avatar={chip.bot.avatar} name={chip.bot.name} botId={chip.bot.id} size={24} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-primary">{chip.bot.name}</span>
              <span className="shrink-0 font-mono text-caption text-tertiary">
                @{chip.bot.handle}
              </span>
            </div>
          </div>
        </div>
        {chip.bot.description && (
          <div className="line-clamp-2 text-hint text-secondary">{chip.bot.description}</div>
        )}
        <div className="flex gap-3 text-caption text-tertiary">
          <span>{t('chips.clickToOpen')}</span>
          <span>{t('chips.backspaceRemoves', { key: isMac ? '⌫' : 'Backspace' })}</span>
        </div>
      </div>
    )
  }
  if (chip.kind === 'skill') {
    const entry = commands?.find((c) => c.name === chip.name)
    const source = commandSourceName(entry?.source, t) ?? agentName
    return (
      <div className="flex w-75 max-w-full flex-col gap-1.5 p-2.5">
        <div className="flex items-center gap-1.75 text-small">
          <Glyph icon={SparklesIcon} className="size-3.5 shrink-0 text-control-on" />
          <span className="min-w-0 flex-1 truncate font-medium text-primary">
            <span className="text-tertiary">/</span>
            {chip.name}
          </span>
          {source && <span className="shrink-0 text-caption text-tertiary">{source}</span>}
        </div>
        {entry?.description && <div className="text-hint text-secondary">{entry.description}</div>}
        <div className="text-caption text-tertiary">
          {t('chips.backspaceRemoves', { key: isMac ? '⌫' : 'Backspace' })}
        </div>
      </div>
    )
  }
  if (chip.kind === 'link') {
    return (
      <div className="flex w-75 max-w-full flex-col gap-2 p-3">
        <div className="flex min-w-0 items-center gap-1.75 text-small text-tertiary">
          <Glyph icon={GlobalIcon} className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">
            <b className="font-semibold text-primary">{chip.host}</b>
            {chip.path}
          </span>
        </div>
        <div className="text-hint break-all text-secondary">{chip.url}</div>
        <div className="flex gap-3 text-caption text-tertiary">
          <span>
            {defaultDestination(chip.url, thread, { session: inSession }) === 'session'
              ? t('chips.opensInSession')
              : t('chips.opensInBrowser')}
          </span>
          <span>{t('chips.sentAsLink')}</span>
        </div>
      </div>
    )
  }
  const path =
    chip.path ??
    (item?.attachment?.uri && projectPath
      ? relativePath(fileUrlPath(item.attachment.uri, hostPlatform()) ?? '', projectPath).replace(
          /\\/g,
          '/',
        )
      : chip.label)
  const range = parseLineRangeText(chip.lines)
  const kind: FileHoverPreviewKind = chip.missing
    ? 'missing'
    : chip.kind === 'folder'
      ? 'folder'
      : chip.kind === 'image'
        ? 'image'
        : 'file'
  const isAbs = /^(?:\/|[a-z]:[\\/])/i.test(path)
  const canRead =
    !chip.missing &&
    kind !== 'folder' &&
    !(kind === 'image' && (item?.thumb || chip.thumb)) &&
    (isAbs || (!!projectPath && (!!chip.path || !!item?.attachment?.uri)))
  const source: FilePreviewSource | null = !canRead
    ? null
    : isAbs
      ? sessionId
        ? { kind: 'agent', sessionId, path }
        : null
      : projectPath
        ? { kind: 'project', projectPath, path, asText: shouldReadAsText(path, range) }
        : null
  return (
    <FileHoverPreviewCard
      source={source}
      path={path}
      range={range}
      kind={kind}
      thumb={item?.thumb ?? chip.thumb ?? null}
      size={item?.size ?? null}
      missingMessage={item?.error ?? null}
      onOpen={!chip.missing && kind !== 'folder' ? (onOpen ?? null) : null}
    />
  )
}

export function AshareStockPreview({
  reference,
  previewOnly = false,
}: {
  previewOnly?: boolean
  reference: Omit<Extract<AshareMentionRef, { kind: 'stock' }>, 'id'>
}) {
  const { t } = useTranslation(['composer', 'sidebar', 'session'])
  const path = useAshareStockPath(reference.code)
  const meta = useStocksStore((state) => (path ? state.metaByPath[path] : undefined))
  const plan = useStocksStore((state) => (path ? state.planByPath[path] : undefined))
  const thesis = useStocksStore((state) => (path ? state.thesisByPath[path] : undefined))
  return (
    <div className="grid w-76 max-w-full gap-1.5 p-2.5 text-caption text-secondary">
      <div className="flex items-center gap-2 text-small">
        <Glyph icon={ChartIncreaseIcon} className="size-3.5 shrink-0 text-control-on" />
        <span className="min-w-0 flex-1 truncate font-medium text-primary">
          {meta?.name ?? reference.name}
        </span>
        <span className="shrink-0 font-mono text-tertiary">
          {meta?.symbol ?? reference.symbol ?? reference.code}
        </span>
      </div>
      {meta ? (
        <>
          <div>
            {[
              t(`sidebar:stock.status.${meta.status}`),
              stockSectorKey(meta),
              meta.currentRole?.role,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <div>
            {plan
              ? t('session:stockContext.planDate', { date: plan.tradeDate })
              : t('ashare.noPlan')}
          </div>
          <div className="line-clamp-5 wrap-anywhere">
            {thesis ? formatStockThesisSummary(thesis) : t('ashare.noThesis')}
          </div>
          {!previewOnly && <span className="text-tertiary">{t('ashare.clickToEdit')}</span>}
        </>
      ) : (
        <span>{t('ashare.missing')}</span>
      )}
    </div>
  )
}

function AshareSectorPreview({ scope }: { scope: Extract<AshareMentionRef, { kind: 'sector' }> }) {
  const { t } = useTranslation('composer')
  const stocks = useAshareSectorStocks(scope)
  const names = stocks.slice(0, ASHARE_SECTOR_STOCK_LIMIT).map(({ name }) => name)
  return (
    <div className="grid w-76 max-w-full gap-1.5 p-2.5 text-caption text-secondary">
      <div className="flex items-center gap-2 text-small">
        <Glyph icon={Layers01Icon} className="size-3.5 shrink-0 text-control-on" />
        <span className="min-w-0 flex-1 truncate font-medium text-primary">{scope.sector}</span>
        <span className="shrink-0 text-tertiary">
          {t('ashare.stockCount', { total: stocks.length })}
        </span>
      </div>
      <span className="line-clamp-5 wrap-anywhere">
        {names.length ? names.join(t('ashare.separator')) : t('ashare.emptySector')}
      </span>
      {stocks.length > names.length && (
        <span className="text-tertiary">
          {t('ashare.shown', { shown: names.length, total: stocks.length })}
        </span>
      )}
    </div>
  )
}
