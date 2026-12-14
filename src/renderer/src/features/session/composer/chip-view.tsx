import { useEffect, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert02Icon,
  BrowserIcon,
  BubbleChatIcon,
  Cancel01Icon,
  ChartIncreaseIcon,
  GlobalIcon,
  Layers01Icon,
  PlugSocketIcon,
  QuoteDownIcon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import { SiteIconImage } from '@renderer/components/site-icon-image'
import { BotAvatar } from '@renderer/features/bots/bot-avatar'
import { useAshareStockPath } from '@renderer/features/ashare/ashare-mentions'
import { ProjectPathContext } from '@renderer/features/files/file-refs'
import { FileTypeIcon } from '@renderer/features/files/file-type-icon'
import { cn } from '@renderer/lib/utils'
import { loadSiteIcons, useSiteIcon } from '@renderer/stores/site-icons'
import { useStocksStore } from '@renderer/stores/stocks'
import { shortLinkPath, type EditorChip as Chip } from './chips'
import { Glyph } from '@renderer/features/shell/glyph'

/** How a chip stands: as typed, under the pointer, chosen in the text, or naming what is gone. */
export type ChipState = 'default' | 'selected'

/**
 * A chip as the composer and the thread draw it: raised in the card's white with an icon that
 * says what it is, 24 px high in the composer and 22 px in a sent message (`surface`), whose
 * lines are tighter. The command is no box: text in the control blue, without an icon.
 */
export function ChipView({
  chip,
  state = 'default',
  surface = false,
}: {
  chip: Chip
  state?: ChipState
  surface?: boolean
}) {
  const missing =
    chip.kind !== 'command' &&
    chip.kind !== 'skill' &&
    chip.kind !== 'link' &&
    chip.kind !== 'quote' &&
    chip.kind !== 'session' &&
    chip.kind !== 'ashare' &&
    !!chip.missing
  return (
    <span
      data-chip={chip.kind}
      className={cn(
        // Use a 20 px line-height inside the 22/24 px chip so `truncate` (`overflow: hidden`) never
        // clips glyph descenders (`g`, `j`, `p`, `q`, `y`) or taller CJK fallback metrics.
        'relative inline-flex items-center align-middle text-ui leading-5 whitespace-nowrap text-primary transition-[background-color,border-color,box-shadow] duration-(--duration-fast)',
        chip.kind === 'command'
          ? 'max-w-65 gap-1.25 font-medium text-control-on'
          : chip.kind === 'quote'
            ? cn(
                '-top-px mx-0.5 h-6 max-w-62 gap-1.25 rounded-md border pr-1.25 pl-1.75 text-[12.5px] leading-5',
                chip.quote.entryId ? 'cursor-pointer' : 'cursor-default',
                state === 'selected'
                  ? 'border-transparent bg-[color-mix(in_srgb,var(--control-on)_6%,var(--bg-subtle))] shadow-[0_0_0_1.5px_var(--control-on)]'
                  : 'border-default bg-subtle hover:border-strong hover:bg-hover',
              )
            : cn(
                '-top-px mx-0.5 max-w-80 gap-1.5 rounded-[7px]',
                chip.kind === 'bot' ? 'pr-2 pl-1' : 'pr-2 pl-1.5',
                surface ? 'h-5.5' : 'h-6',
                missing
                  ? 'text-tertiary outline-1 -outline-offset-1 outline-border-strong outline-dashed'
                  : state === 'selected'
                    ? 'bg-[color-mix(in_srgb,var(--control-on)_6%,var(--bg-raised))] shadow-[0_0_0_1.5px_var(--control-on)]'
                    : chip.kind === 'bot' || chip.kind === 'session' || chip.kind === 'ashare'
                      ? 'bg-[color-mix(in_srgb,var(--control-on)_9%,var(--bg-raised))] shadow-[0_0_0_0.5px_color-mix(in_srgb,var(--control-on)_34%,var(--border-default)),var(--elevation-raised)] hover:shadow-[0_0_0_0.5px_color-mix(in_srgb,var(--control-on)_52%,var(--border-strong)),var(--elevation-raised)]'
                      : chip.kind === 'skill'
                        ? 'bg-[color-mix(in_srgb,var(--control-on)_6%,var(--bg-raised))] shadow-[0_0_0_0.5px_color-mix(in_srgb,var(--control-on)_28%,var(--border-default)),var(--elevation-raised)] hover:shadow-[0_0_0_0.5px_color-mix(in_srgb,var(--control-on)_45%,var(--border-strong)),var(--elevation-raised)]'
                        : 'bg-raised shadow-[0_0_0_0.5px_var(--border-default),var(--elevation-raised)] hover:shadow-[0_0_0_0.5px_var(--border-strong),var(--elevation-raised)]',
              ),
      )}
    >
      <ChipBody chip={chip} missing={missing} surface={surface} />
    </span>
  )
}

/** The site's icon where Kettu's browser recorded one, which is never fetched for a chip. */
function SiteIcon({ url }: { url: string }) {
  const icon = useSiteIcon(url)
  useEffect(loadSiteIcons, [])
  if (!icon) return <Glyph icon={GlobalIcon} className="size-3.5 shrink-0 text-tertiary" />
  return <SiteIconImage src={icon} className="size-3.5 shrink-0 rounded-sm object-contain" />
}

function LinkBody({ chip }: { chip: Extract<Chip, { kind: 'link' }> }) {
  return (
    <>
      {chip.local ? (
        <span className="grid size-3.5 shrink-0 place-items-center rounded-sm bg-control-on-tint text-control-on">
          <Glyph icon={BrowserIcon} className="size-2.25" />
        </span>
      ) : (
        <SiteIcon url={chip.url} />
      )}
      <span className="min-w-0 truncate">
        <span className="font-medium">{chip.host}</span>
        <span className="text-secondary">{shortLinkPath(chip.host, chip.path)}</span>
      </span>
    </>
  )
}

function QuoteBody({ chip }: { chip: Extract<Chip, { kind: 'quote' }> }) {
  const { t } = useTranslation('composer')
  return (
    <>
      <Glyph icon={QuoteDownIcon} className="size-3 shrink-0 text-tertiary" />
      <span className="min-w-0 truncate">{chip.label}</span>
      <button
        type="button"
        tabIndex={-1}
        data-chip-remove=""
        aria-label={t('chips.removeQuote')}
        className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-tertiary transition-colors hover:bg-selected hover:text-primary"
      >
        <Glyph icon={Cancel01Icon} className="size-2.75" />
      </button>
    </>
  )
}

function SessionBody({
  chip,
  surface,
}: {
  chip: Extract<Chip, { kind: 'session' }>
  surface: boolean
}) {
  const { t } = useTranslation('composer')
  return (
    <>
      <Glyph icon={BubbleChatIcon} className="size-3.25 shrink-0 text-control-on" />
      <span className="min-w-0 truncate font-medium text-primary">{chip.label}</span>
      {chip.session.projectName && (
        <span className="max-w-24 shrink-0 truncate text-caption text-tertiary">
          {chip.session.projectName}
        </span>
      )}
      {!surface && (
        <button
          type="button"
          tabIndex={-1}
          data-chip-remove=""
          aria-label={t('chips.removeSession')}
          className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-tertiary transition-colors hover:bg-selected hover:text-primary"
        >
          <Glyph icon={Cancel01Icon} className="size-2.75" />
        </button>
      )}
    </>
  )
}

function AshareBody({
  chip,
  surface,
}: {
  chip: Extract<Chip, { kind: 'ashare' }>
  surface: boolean
}) {
  const { t } = useTranslation('composer')
  const ref = chip.ashare
  const path = useAshareStockPath(ref.kind === 'stock' ? ref.code : null)
  const name = useStocksStore((state) => (path ? state.metaByPath[path]?.name : undefined))
  return (
    <>
      <Glyph
        icon={ref.kind === 'stock' ? ChartIncreaseIcon : Layers01Icon}
        className="size-3.25 shrink-0 text-control-on"
      />
      <span className="min-w-0 truncate font-medium text-primary">{name ?? chip.label}</span>
      {ref.kind === 'stock' ? (
        <span className="shrink-0 font-mono text-caption text-tertiary">{ref.code}</span>
      ) : (
        <span className="shrink-0 text-caption text-tertiary">
          {t(ref.group ? 'ashare.group' : 'ashare.sector')}
        </span>
      )}
      {!surface && (
        <button
          type="button"
          tabIndex={-1}
          data-chip-remove=""
          aria-label={t('ashare.remove')}
          className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-tertiary transition-colors hover:bg-selected hover:text-primary"
        >
          <Glyph icon={Cancel01Icon} className="size-2.75" />
        </button>
      )}
    </>
  )
}

function ChipBody({ chip, missing, surface }: { chip: Chip; missing: boolean; surface: boolean }) {
  if (chip.kind === 'quote') return <QuoteBody chip={chip} />
  if (chip.kind === 'session') return <SessionBody chip={chip} surface={surface} />
  if (chip.kind === 'ashare') return <AshareBody chip={chip} surface={surface} />
  if (chip.kind === 'command') {
    return (
      <span>
        <span className="text-control-on/55">/</span>
        {chip.name}
      </span>
    )
  }
  if (chip.kind === 'skill') {
    return (
      <>
        <Glyph icon={SparklesIcon} className="size-3.25 shrink-0 text-control-on" />
        <span className="min-w-0 truncate font-medium text-primary">{chip.name}</span>
      </>
    )
  }
  if (chip.kind === 'bot' && chip.bot) {
    return (
      <>
        <BotAvatar
          avatar={chip.bot.avatar}
          name={chip.bot.name}
          botId={chip.bot.id}
          size={surface ? 14 : 16}
        />
        <span className="min-w-0 truncate font-medium text-primary">{chip.bot.name}</span>
      </>
    )
  }
  if (chip.kind === 'link') return <LinkBody chip={chip} />
  if (chip.kind === 'plugin') {
    return (
      <>
        <Glyph icon={PlugSocketIcon} className="size-3.25 shrink-0 text-tertiary" />
        <span className="min-w-0 truncate">
          <span className="font-medium">{chip.label}</span>
          {chip.name && chip.name !== chip.label && (
            <span className="ml-1.5 text-tertiary">{chip.name}</span>
          )}
        </span>
      </>
    )
  }
  return (
    <>
      {missing ? (
        <Glyph icon={Alert02Icon} className="size-3.25 shrink-0 text-warning" />
      ) : chip.kind === 'image' && chip.thumb ? (
        <img
          src={chip.thumb}
          alt=""
          draggable={false}
          className="size-4 shrink-0 rounded-[3px] object-cover shadow-[inset_0_0_0_0.5px_var(--border-default)]"
        />
      ) : chip.kind === 'folder' ? (
        <FileTypeIcon
          path={(chip.path ?? chip.label).replace(/\/+$/, '')}
          folder
          className="size-3.5 shrink-0"
        />
      ) : chip.kind === 'page' ? (
        <Glyph icon={GlobalIcon} className="size-3.25 shrink-0 text-tertiary" />
      ) : (
        <FileTypeIcon path={chip.path ?? chip.label} className="size-3.5 shrink-0" />
      )}
      <span className={cn('min-w-0 truncate', missing && 'line-through decoration-border-strong')}>
        {chip.label}
      </span>
      {chip.lines && <span className="shrink-0 text-tertiary">:{chip.lines}</span>}
    </>
  )
}

export function RenderedChip({
  chip,
  state,
  projectPath,
  onRendered,
}: {
  chip: Chip
  state: ChipState
  projectPath: string | null
  onRendered: () => void
}) {
  useLayoutEffect(onRendered)
  return (
    <ProjectPathContext value={projectPath}>
      <ChipView chip={chip} state={state} />
    </ProjectPathContext>
  )
}
