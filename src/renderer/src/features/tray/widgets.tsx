// The menu bar panel widgets (across all supported sizes and edge states), the Host Down
// banner, and the built-in 340px Add Widget drawer.

import { useContext } from 'react'
import Alert02Icon from '@hugeicons/core-free-icons/Alert02Icon'
import AlignBoxTopCenterIcon from '@hugeicons/core-free-icons/AlignBoxTopCenterIcon'
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon'
import ArrowUpRight01Icon from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import ComputerIcon from '@hugeicons/core-free-icons/ComputerIcon'
import DarkModeIcon from '@hugeicons/core-free-icons/DarkModeIcon'
import Moon02Icon from '@hugeicons/core-free-icons/Moon02Icon'
import PencilEdit02Icon from '@hugeicons/core-free-icons/PencilEdit02Icon'
import PieChartIcon from '@hugeicons/core-free-icons/PieChartIcon'
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon'
import StackStarIcon from '@hugeicons/core-free-icons/StackStarIcon'
import Store01Icon from '@hugeicons/core-free-icons/Store01Icon'
import Sun03Icon from '@hugeicons/core-free-icons/Sun03Icon'
import TimeScheduleIcon from '@hugeicons/core-free-icons/TimeScheduleIcon'
import VolumeHighIcon from '@hugeicons/core-free-icons/VolumeHighIcon'
import VolumeOffIcon from '@hugeicons/core-free-icons/VolumeOffIcon'
import type { IconSvgElement } from '@hugeicons/react'
import {
  matchingTrayPreset,
  TRAY_WIDGET_CATALOG,
  type TrayPage,
  type TrayPresetId,
  type TraySwitch,
  type TrayWidgetItem,
  type TrayWidgetKind,
  type TrayWidgetSize,
} from '@shared/tray'
import { PlanRings } from '@renderer/components/plan-rings'
import { TurnDots } from '@renderer/features/session/turn-dots'
import { Glyph } from '@renderer/features/shell/glyph'
import { windowPace } from '@renderer/features/usage/plan-cards'
import { shownPercent, type LimitLevel, type LimitView } from '@renderer/lib/plan-limit'
import { agoText, amountText, clockTime, untilText, windowLabel } from './format'
import { t } from './i18n'
import { Mark } from './mark'
import {
  islandAction,
  islandTile,
  LIMITS_FADE_MS,
  limitsView,
  routineMark,
  routinesSummary,
  trayPages,
  type LimitCell,
} from './model'
import { ControllerContext, PanelApiContext, useTip } from './context'
import { useTrayStore } from './store'

const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ')

const PAGE_ICON: Record<TrayPage, IconSvgElement> = {
  routines: TimeScheduleIcon,
  artifacts: StackStarIcon,
  marketplace: Store01Icon,
}

const WIDGET_ICON = {
  'new-session': PencilEdit02Icon,
  'open-kettu': ComputerIcon,
  pages: Store01Icon,
  island: AlignBoxTopCenterIcon,
  sound: VolumeHighIcon,
  theme: DarkModeIcon,
  limits: PieChartIcon,
  routines: TimeScheduleIcon,
}

function sizeChip(size: TrayWidgetSize): string {
  return size === '4x2-bars' ? t('widgets.sizeBars') : size.replace('x', '×')
}

function percentText(percent: number, view: LimitView): string {
  return t(view === 'left' ? 'limits.left' : 'limits.used', {
    percent: shownPercent(percent, view),
  })
}

const PERCENT_CLASS: Record<LimitLevel, string> = {
  ok: 'tray-limit-pct',
  warn: 'tray-limit-pct--warn',
  bad: 'tray-limit-pct--bad',
}

/* ===== Action Widgets ===== */

function NewSessionWidget({ size, editing }: { size: TrayWidgetSize; editing: boolean }) {
  const api = useContext(PanelApiContext)!
  const onClick = () => {
    if (!editing) api.tray.open({ kind: 'new-session' })
  }
  if (size === '4x1') {
    return (
      <button type="button" onClick={onClick} className="tray-tile tray-click tray-bar-4x1">
        <span className="tray-bar-left">
          <span className="tray-sw-icon">
            <Glyph icon={PencilEdit02Icon} size={15} />
          </span>
          <span className="tray-bar-title">{t('newSession')}</span>
        </span>
        <span className="tray-kbd">⌘N</span>
      </button>
    )
  }
  if (size === '1x1') {
    return (
      <button type="button" onClick={onClick} className="tray-tile tray-click tray-tile-1x1">
        <span className="tray-sw-icon">
          <Glyph icon={PencilEdit02Icon} size={16} />
        </span>
        <span className="tray-mini-label">{t('widgets.newSessionShort')}</span>
      </button>
    )
  }
  return (
    <button type="button" onClick={onClick} className="tray-tile tray-click tray-tile-2x1">
      <span className="tray-sw-icon">
        <Glyph icon={PencilEdit02Icon} size={16} />
      </span>
      <span className="tray-sw-text">
        <span className="tray-sw-title">{t('newSession')}</span>
        <span className="tray-sw-note">
          <span className="tray-mono">⌘N</span>
        </span>
      </span>
    </button>
  )
}

function OpenKettuWidget({ size, editing }: { size: TrayWidgetSize; editing: boolean }) {
  const api = useContext(PanelApiContext)!
  const onClick = () => {
    if (!editing) api.tray.open({ kind: 'app' })
  }
  if (size === '1x1') {
    return (
      <button type="button" onClick={onClick} className="tray-tile tray-click tray-tile-1x1">
        <span className="tray-sw-icon">
          <Glyph icon={ComputerIcon} size={16} />
        </span>
        <span className="tray-mini-label">Kettu</span>
      </button>
    )
  }
  return (
    <button type="button" onClick={onClick} className="tray-tile tray-click tray-tile-2x1">
      <span className="tray-sw-icon">
        <Glyph icon={ComputerIcon} size={16} />
      </span>
      <span className="tray-sw-text">
        <span className="tray-sw-title">{t('openKettu')}</span>
        <span className="tray-sw-note">
          <span className="tray-mono">⌘O</span>
        </span>
      </span>
    </button>
  )
}

function QuickPagesWidget({ editing }: { editing: boolean }) {
  const api = useContext(PanelApiContext)!
  const order = useTrayStore((s) => s.settings!.appearance.sidebarOrder)
  const hidden = useTrayStore((s) => s.settings!.appearance.sidebarHidden)
  const routines = useTrayStore((s) => s.routines)
  const visible = trayPages(order, hidden)
  const pages: TrayPage[] = visible.length > 0 ? visible : ['routines', 'artifacts', 'marketplace']
  const signal = routineMark(Object.values(routines))

  return (
    <div
      className="tray-tile tray-pages-bar"
      style={{ gridTemplateColumns: `repeat(${pages.length}, minmax(0, 1fr))` }}
      aria-label={t('pages.label')}
    >
      {pages.map((page) => {
        const dotClass =
          page === 'routines' && signal
            ? signal.kind === 'failed'
              ? 'tray-page-dot tray-page-dot--danger'
              : signal.kind === 'unread'
                ? 'tray-page-dot tray-page-dot--accent'
                : 'tray-page-dot'
            : null
        return (
          <button
            key={page}
            type="button"
            className="tray-page-cell"
            onClick={() => {
              if (!editing) api.tray.open({ kind: 'page', page })
            }}
          >
            {dotClass && <span className={dotClass} aria-hidden />}
            <Glyph icon={PAGE_ICON[page]} size={15} />
            <span>{t(`pages.${page}`)}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ===== Shared Switch Surface (unified hover + trailing settings chevron) ===== */

interface SwitchTileView {
  tone: 'off' | 'on' | 'warn' | 'danger' | 'busy'
  icon: IconSvgElement
  title: string
  short: string
  note: string
  noDot?: boolean
  tip?: string | null
  settingRow: TraySwitch
  onActivate(): void
}

function SwitchTile({
  size,
  editing,
  view,
}: {
  size: TrayWidgetSize
  editing: boolean
  view: SwitchTileView
}) {
  const api = useContext(PanelApiContext)!
  const tipHandlers = useTip(`sw-${view.settingRow}`, () => <div>{view.tip}</div>)
  const extraTip = !editing && view.tip ? tipHandlers : {}
  const toneClass =
    view.tone === 'on'
      ? 'is-on'
      : view.tone === 'warn'
        ? 'is-warn'
        : view.tone === 'danger'
          ? 'is-danger'
          : view.tone === 'busy'
            ? 'is-busy'
            : ''

  const handleTileClick = () => {
    if (!editing && view.tone !== 'busy') view.onActivate()
  }

  const iconNode =
    view.tone === 'busy' ? (
      <TurnDots phase="working" className="size-3.5 text-(--tray-accent)" />
    ) : (
      <Glyph icon={view.icon} size={16} />
    )

  if (size === '1x1') {
    return (
      <button
        type="button"
        onClick={handleTileClick}
        className={cx('tray-tile tray-click tray-tile-1x1', toneClass)}
        {...extraTip}
      >
        {!view.noDot && view.tone !== 'busy' && <span className="tray-sw-dot" aria-hidden />}
        <span className="tray-sw-icon">{iconNode}</span>
        <span className="tray-mini-label">{view.short}</span>
      </button>
    )
  }

  return (
    <div
      role="button"
      tabIndex={editing ? -1 : 0}
      onClick={handleTileClick}
      onKeyDown={(e) => {
        if (!editing && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          handleTileClick()
        }
      }}
      className={cx('tray-tile tray-click tray-tile-2x1', toneClass)}
      {...extraTip}
    >
      <span className="tray-sw-icon">{iconNode}</span>
      <span className="tray-sw-text">
        <span className="tray-sw-title">{view.title}</span>
        <span className="tray-sw-note">
          {!view.noDot && view.tone !== 'busy' && <span className="tray-sw-dot" aria-hidden />}
          <span className="tray-sw-note-txt">{view.note}</span>
        </span>
      </span>
      {!editing && (
        <button
          type="button"
          className="tray-gear"
          aria-label={t('widgets.openSetting', { name: view.title })}
          title={t('widgets.openSetting', { name: view.title })}
          onClick={(e) => {
            e.stopPropagation()
            api.tray.open({ kind: 'setting', row: view.settingRow })
          }}
        >
          <Glyph icon={ArrowRight01Icon} size={13} />
        </button>
      )}
    </div>
  )
}

function IslandWidget({ size, editing }: { size: TrayWidgetSize; editing: boolean }) {
  const controller = useContext(ControllerContext)!
  const island = useTrayStore((s) => s.island)
  const enabled = useTrayStore((s) => s.settings!.notifications.island)
  const tile = islandTile(island, enabled)
  const action = islandAction(tile)

  const tone: SwitchTileView['tone'] =
    tile.kind === 'on' ? 'on' : tile.kind === 'failed' ? 'danger' : 'off'
  const note =
    tile.kind === 'on'
      ? t('island.on')
      : tile.kind === 'failed'
        ? t('island.failed')
        : t('island.off')
  const tip = tile.kind === 'failed' ? t(`island.hint.${tile.reason}`) : null

  return (
    <SwitchTile
      size={size}
      editing={editing}
      view={{
        tone,
        icon: AlignBoxTopCenterIcon,
        title: t('island.title'),
        short: tile.kind === 'failed' ? t('widgets.retryShort') : t('widgets.islandShort'),
        note,
        tip,
        settingRow: 'island',
        onActivate: () => controller.toggle('island', action),
      }}
    />
  )
}

function SoundWidget({ size, editing }: { size: TrayWidgetSize; editing: boolean }) {
  const controller = useContext(ControllerContext)!
  const enabled = useTrayStore((s) => s.settings!.notifications.sound)

  return (
    <SwitchTile
      size={size}
      editing={editing}
      view={{
        tone: enabled ? 'on' : 'off',
        icon: enabled ? VolumeHighIcon : VolumeOffIcon,
        title: t('sound.title'),
        short: t('sound.short'),
        note: enabled ? t('sound.on') : t('sound.muted'),
        settingRow: 'sound',
        onActivate: () => controller.toggle('sound', enabled ? 'off' : 'on'),
      }}
    />
  )
}

function ThemeWidget({ size, editing }: { size: TrayWidgetSize; editing: boolean }) {
  const controller = useContext(ControllerContext)!
  const mode = useTrayStore((s) => s.settings!.appearance.theme)
  const icon = mode === 'dark' ? Moon02Icon : mode === 'light' ? Sun03Icon : DarkModeIcon

  return (
    <SwitchTile
      size={size}
      editing={editing}
      view={{
        tone: 'off',
        noDot: true,
        icon,
        title: t('theme.title'),
        short: t(`theme.short.${mode}`),
        note: t(`theme.mode.${mode}`),
        settingRow: 'theme',
        onActivate: () => controller.toggle('theme', 'cycle'),
      }}
    />
  )
}

/* ===== Plan Limits Widget (4x2 rings / 4x2-bars / 4x1 strip + edge states) ===== */

function LimitTip({ cell, view, now }: { cell: LimitCell; view: LimitView; now: number }) {
  return (
    <>
      <div className="tray-tip-head">
        <strong>{cell.name}</strong>
        {cell.plan && <span>{cell.plan}</span>}
      </div>
      {cell.rings.map((ring) => {
        const at = ring.limit.resetsAt
        return (
          <div key={ring.limit.window} className="tray-tip-row">
            <span className="tray-tip-label">{windowLabel(ring.limit)}</span>
            <span className="tray-tip-val tabular">
              {ring.reached ? t('limits.usedUp') : percentText(ring.percent, view)}
            </span>
            <span className="tray-tip-time tabular">
              {/* 重置时刻已过时不再展示倒计时，避免误显示 "in 1m" */}
              {at === null || at <= now
                ? null
                : ring.reached
                  ? t('limits.resetsAt', { time: clockTime(at, now) })
                  : untilText(at, now)}
            </span>
          </div>
        )
      })}
      {cell.balance && (
        <div className="tray-tip-row">
          <span className="tray-tip-val tabular">
            {amountText(cell.balance.amount, cell.balance.currency)}
          </span>
        </div>
      )}
      <div className="tray-tip-foot">{t('limits.clickSettings')}</div>
    </>
  )
}

function AccountRings({ cell, view, now }: { cell: LimitCell; view: LimitView; now: number }) {
  if (cell.rings.length === 0) {
    return (
      <span className="tray-ring-halo">
        <Mark agent={cell.agentId} dot={cell.dot} size={12} />
      </span>
    )
  }
  const many = cell.rings.length > 2
  return (
    <span className="tray-ring-wrap">
      <PlanRings
        size={28}
        stroke={cell.rings.length > 3 ? 1.7 : many ? 1.9 : 2.1}
        gap={cell.rings.length > 3 ? 0.9 : 1.3}
        rings={[...cell.rings].reverse().map((ring) => ({
          id: ring.limit.window,
          percent: shownPercent(ring.percent, view),
          level: ring.level,
          passed: view === 'used' ? windowPace(ring.limit, now)?.passed : null,
        }))}
      />
      <span className="tray-ring-center">
        <Mark agent={cell.agentId} dot={cell.dot} size={many ? 10 : 11} />
      </span>
    </span>
  )
}

function AccountCell({
  cell,
  view,
  now,
  editing,
  onClick,
}: {
  cell: LimitCell
  view: LimitView
  now: number
  editing: boolean
  onClick(): void
}) {
  const tip = useTip(cell.key, () => <LimitTip cell={cell} view={view} now={now} />)
  const top = cell.headline
  return (
    <button type="button" onClick={onClick} className="tray-limit-cell" {...(editing ? {} : tip)}>
      <AccountRings cell={cell} view={view} now={now} />
      <span className="tray-limit-meta">
        <span className="tray-limit-name">{cell.name}</span>
        {!top ? (
          <span className="tray-limit-stat">
            <span className="tray-limit-pct tabular">
              {cell.balance ? amountText(cell.balance.amount, cell.balance.currency) : '—'}
            </span>
          </span>
        ) : top.reached && top.limit.resetsAt !== null ? (
          <span className="tray-limit-stat">
            <span className="tray-limit-pct--bad">
              {t('limits.resets', { time: clockTime(top.limit.resetsAt, now) })}
            </span>
          </span>
        ) : (
          <span className="tray-limit-stat">
            <span className={cx('tabular', PERCENT_CLASS[top.level])}>
              {percentText(top.percent, view)}
            </span>
            <span className="tray-limit-win">{windowLabel(top.limit)}</span>
          </span>
        )}
      </span>
    </button>
  )
}

function AccountBarRow({
  cell,
  view,
  now,
  editing,
  onClick,
}: {
  cell: LimitCell
  view: LimitView
  now: number
  editing: boolean
  onClick(): void
}) {
  const tip = useTip(`bar-${cell.key}`, () => <LimitTip cell={cell} view={view} now={now} />)
  const top = cell.headline
  const pct = top ? Math.min(100, Math.max(0, shownPercent(top.percent, view))) : 0
  const fillCls =
    top?.level === 'bad'
      ? 'tray-limit-fill tray-limit-fill--bad'
      : top?.level === 'warn'
        ? 'tray-limit-fill tray-limit-fill--warn'
        : 'tray-limit-fill'

  return (
    <button
      type="button"
      onClick={onClick}
      className="tray-limit-bar-item"
      {...(editing ? {} : tip)}
    >
      <div className="tray-limit-bar-top">
        <span className="tray-limit-bar-left">
          <Mark agent={cell.agentId} dot={cell.dot} size={11} />
          <span className="tray-limit-bar-name">{cell.name}</span>
        </span>
        <span className="tray-limit-bar-right tabular">
          {!top ? (
            <span className="tray-limit-pct">
              {cell.balance ? amountText(cell.balance.amount, cell.balance.currency) : '—'}
            </span>
          ) : top.reached && top.limit.resetsAt !== null ? (
            <span className="tray-limit-pct--bad">
              {t('limits.resets', { time: clockTime(top.limit.resetsAt, now) })}
            </span>
          ) : (
            <>
              <span className="tray-limit-win" style={{ marginLeft: 0 }}>
                {windowLabel(top.limit)}
              </span>
              <span className={cx('tray-mono', PERCENT_CLASS[top.level])}>
                {percentText(top.percent, view)}
              </span>
            </>
          )}
        </span>
      </div>
      <div className="tray-limit-track">
        <div className={fillCls} style={{ width: `${pct}%` }} />
      </div>
    </button>
  )
}

function AccountMiniCol({
  cell,
  view,
  now,
  editing,
  onClick,
}: {
  cell: LimitCell
  view: LimitView
  now: number
  editing: boolean
  onClick(): void
}) {
  const tip = useTip(`mini-${cell.key}`, () => <LimitTip cell={cell} view={view} now={now} />)
  const top = cell.headline
  const ring = top ? [top] : cell.rings.slice(0, 1)
  return (
    <button type="button" onClick={onClick} className="tray-limit-mini" {...(editing ? {} : tip)}>
      <span className="tray-ring-wrap">
        {ring.length > 0 ? (
          <PlanRings
            size={22}
            stroke={2.2}
            gap={1}
            rings={ring.map((r) => ({
              id: r.limit.window,
              percent: shownPercent(r.percent, view),
              level: r.level,
            }))}
          />
        ) : (
          <span className="tray-ring-halo" style={{ width: 22, height: 22 }} />
        )}
        <span className="tray-ring-center">
          <Mark agent={cell.agentId} dot={cell.dot} size={9} />
        </span>
      </span>
      <span
        className={cx(
          'tray-limit-mini-pct tabular',
          top?.level === 'bad' && 'tray-limit-mini-pct--bad',
        )}
      >
        {top
          ? `${shownPercent(top.percent, view)}%`
          : cell.balance
            ? amountText(cell.balance.amount, cell.balance.currency)
            : '—'}
      </span>
    </button>
  )
}

function PlanLimitsWidget({
  size,
  editing,
  now,
}: {
  size: TrayWidgetSize
  editing: boolean
  now: number
}) {
  const api = useContext(PanelApiContext)!
  const agents = useTrayStore((s) => s.agents)
  const limitView = useTrayStore((s) => s.settings!.usage.limits)
  const limits = limitsView(agents, now)
  const stale = limits.readAt !== null && now - limits.readAt >= LIMITS_FADE_MS

  const openSettings = () => {
    if (!editing) api.tray.open({ kind: 'settings' })
  }

  if (limits.cells.length === 0) {
    if (size === '4x1') {
      return (
        <button type="button" onClick={openSettings} className="tray-tile tray-click tray-bar-4x1">
          <span className="tray-bar-left">
            <span className="tray-sw-icon">
              <Glyph icon={PieChartIcon} size={15} />
            </span>
            <span className="tray-bar-title">{t('limits.emptyTitle')}</span>
          </span>
          <Glyph icon={ArrowUpRight01Icon} size={12} />
        </button>
      )
    }
    return (
      <section className="tray-tile tray-card">
        <div className="tray-card-head" style={{ marginBottom: 4 }}>
          <span className="tray-card-title">{t('limits.title')}</span>
        </div>
        <div className="tray-empty">
          <div>
            <div className="tray-empty-title">{t('limits.emptyTitle')}</div>
            <div className="tray-empty-sub">{t('limits.emptySub')}</div>
          </div>
          <button type="button" className="tray-empty-btn" onClick={openSettings}>
            {t('limits.openSettings')}
          </button>
        </div>
      </section>
    )
  }

  if (size === '4x1') {
    const shown = limits.cells.slice(0, 4)
    return (
      <div
        className="tray-tile tray-limits-strip"
        style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
      >
        {shown.map((cell) => (
          <AccountMiniCol
            key={cell.key}
            cell={cell}
            view={limitView}
            now={now}
            editing={editing}
            onClick={openSettings}
          />
        ))}
      </div>
    )
  }

  return (
    <section className="tray-tile tray-card">
      <div className="tray-card-head">
        <span className="tray-card-head-left">
          <span className="tray-card-title">{t('limits.title')}</span>
          {stale && limits.readAt !== null && (
            <span className="tray-card-age">
              {t('limits.updated', { ago: agoText(limits.readAt, now) })}
            </span>
          )}
        </span>
        <button
          type="button"
          className="tray-card-link"
          onClick={openSettings}
          aria-label={t('limits.openSettings')}
        >
          <Glyph icon={ArrowUpRight01Icon} size={12} />
        </button>
      </div>

      {size === '4x2-bars' ? (
        <div className={cx('tray-limits-bars', stale && 'is-stale')}>
          {limits.cells.map((cell) => (
            <AccountBarRow
              key={cell.key}
              cell={cell}
              view={limitView}
              now={now}
              editing={editing}
              onClick={openSettings}
            />
          ))}
        </div>
      ) : (
        <div className={cx('tray-limits-grid', stale && 'is-stale')}>
          {limits.cells.map((cell) => (
            <AccountCell
              key={cell.key}
              cell={cell}
              view={limitView}
              now={now}
              editing={editing}
              onClick={openSettings}
            />
          ))}
          {limits.more > 0 && (
            <button type="button" onClick={openSettings} className="tray-limit-cell">
              <span className="tray-more-ring tabular">+{limits.more}</span>
              <span className="tray-limit-meta">
                <span className="tray-limit-name">{t('limits.more', { count: limits.more })}</span>
                <span
                  className="tray-limit-stat"
                  style={{ color: 'var(--tray-accent)', fontWeight: 560 }}
                >
                  {t('limits.openSettings')}
                </span>
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/* ===== Routines Widget (4x1 / 2x1, 4 real states) ===== */

function RoutinesWidget({
  size,
  editing,
  now,
}: {
  size: TrayWidgetSize
  editing: boolean
  now: number
}) {
  const api = useContext(PanelApiContext)!
  const routines = useTrayStore((s) => s.routines)
  const summary = routinesSummary(Object.values(routines))
  const openRoutines = () => {
    if (!editing) api.tray.open({ kind: 'page', page: 'routines' })
  }

  const nextText =
    summary.nextRunAt !== null
      ? t('routines.next', { time: clockTime(summary.nextRunAt, now) })
      : null

  const pill =
    summary.kind === 'waiting'
      ? { cls: 'tray-pill tray-pill--fox', text: t('routines.waiting', { count: summary.count }) }
      : summary.kind === 'running'
        ? { cls: 'tray-pill tray-pill--accent', text: t('routines.running') }
        : summary.kind === 'failed'
          ? {
              cls: 'tray-pill tray-pill--danger',
              text: t('routines.failed', { count: summary.count }),
            }
          : {
              cls: 'tray-pill tray-pill--muted',
              text: t('routines.active', { count: summary.activeCount }),
            }

  const iconNode =
    summary.kind === 'running' ? (
      <TurnDots phase="working" className="size-3.5" />
    ) : (
      <Glyph icon={TimeScheduleIcon} size={size === '4x1' ? 15 : 16} />
    )

  const sub =
    summary.kind === 'running'
      ? summary.name
      : summary.kind === 'failed' && summary.name
        ? summary.name
        : (nextText ?? t('routines.noneScheduled'))

  if (size === '4x1') {
    return (
      <button
        type="button"
        onClick={openRoutines}
        className={cx(
          'tray-tile tray-click tray-bar-4x1',
          summary.kind === 'failed' && 'is-danger',
        )}
      >
        <span className="tray-bar-left">
          <span className="tray-sw-icon">{iconNode}</span>
          <span className="tray-bar-title">{t('pages.routines')}</span>
          <span className="tray-bar-sub">{sub}</span>
        </span>
        <span className={pill.cls}>{pill.text}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={openRoutines}
      className={cx('tray-tile tray-click tray-tile-2x1', summary.kind === 'failed' && 'is-danger')}
    >
      <span className="tray-sw-icon">{iconNode}</span>
      <span className="tray-sw-text">
        <span className="tray-sw-title">{t('pages.routines')}</span>
        <span className="tray-sw-note">
          <span
            style={{
              color:
                summary.kind === 'waiting'
                  ? 'var(--tray-fox)'
                  : summary.kind === 'failed'
                    ? 'var(--tray-danger)'
                    : summary.kind === 'running'
                      ? 'var(--tray-accent)'
                      : undefined,
              fontWeight: summary.kind === 'idle' ? undefined : 600,
            }}
          >
            {pill.text}
          </span>
          {summary.kind !== 'running' && nextText && (
            <span className="tray-sw-note-txt">· {nextText}</span>
          )}
        </span>
      </span>
    </button>
  )
}

/* ===== Dispatcher ===== */

export function TrayWidgetView({
  item,
  editing,
  now,
}: {
  item: TrayWidgetItem
  editing: boolean
  now: number
}) {
  switch (item.kind) {
    case 'new-session':
      return <NewSessionWidget size={item.size} editing={editing} />
    case 'open-kettu':
      return <OpenKettuWidget size={item.size} editing={editing} />
    case 'pages':
      return <QuickPagesWidget editing={editing} />
    case 'island':
      return <IslandWidget size={item.size} editing={editing} />
    case 'sound':
      return <SoundWidget size={item.size} editing={editing} />
    case 'theme':
      return <ThemeWidget size={item.size} editing={editing} />
    case 'limits':
      return <PlanLimitsWidget size={item.size} editing={editing} now={now} />
    case 'routines':
      return <RoutinesWidget size={item.size} editing={editing} now={now} />
  }
}

/* ===== Host Down Banner & Built-in 340px Add Widget Drawer ===== */

export function HostDownBar() {
  const api = useContext(PanelApiContext)!
  return (
    <div className="tray-host-down">
      <div className="tray-host-down-left">
        <span className="tray-host-down-icon">
          <Glyph icon={Alert02Icon} size={17} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="tray-host-down-title">{t('hostDown.title')}</div>
          <div className="tray-host-down-sub">{t('hostDown.body')}</div>
        </div>
      </div>
      <button type="button" className="tray-restart-btn" onClick={() => void api.agents.restart()}>
        {t('hostDown.restart')}
      </button>
    </div>
  )
}

export function AddWidgetDrawer({
  items,
  onAdd,
  onPreset,
}: {
  items: readonly TrayWidgetItem[]
  onAdd(kind: TrayWidgetKind): void
  onPreset(preset: TrayPresetId): void
}) {
  const placed = new Set(items.map((x) => x.kind))
  const available = TRAY_WIDGET_CATALOG.filter(
    (meta) => meta.kind in WIDGET_ICON && !placed.has(meta.kind),
  )
  const activePreset = matchingTrayPreset(items)

  return (
    <div className="tray-drawer">
      <div className="tray-drawer-presets">
        <span className="tray-drawer-label">{t('edit.presets')}</span>
        <div className="tray-drawer-preset-btns">
          {(['balanced', 'compact', 'power'] as const).map((id) => (
            <button
              key={id}
              type="button"
              className={cx('tray-preset-btn', activePreset === id && 'is-active')}
              onClick={() => onPreset(id)}
            >
              {t(`edit.preset.${id}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="tray-drawer-list">
        {available.length === 0 ? (
          <div className="tray-drawer-empty">{t('edit.allPlaced')}</div>
        ) : (
          available.map((meta) => (
            <div key={meta.kind} className="tray-drawer-row">
              <div className="tray-drawer-left">
                <span className="tray-sw-icon">
                  <Glyph icon={WIDGET_ICON[meta.kind as keyof typeof WIDGET_ICON]} size={15} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="tray-drawer-name">{t(`catalog.${meta.kind}.name`)}</div>
                  <div className="tray-drawer-sub">{t(`catalog.${meta.kind}.desc`)}</div>
                </div>
              </div>
              <div className="tray-drawer-right">
                <span className="tray-drawer-sizes">{meta.sizes.map(sizeChip).join('·')}</span>
                <button
                  type="button"
                  className="tray-drawer-add"
                  aria-label={t('edit.addWidget', { name: t(`catalog.${meta.kind}.name`) })}
                  onClick={() => onAdd(meta.kind)}
                >
                  <Glyph icon={PlusSignIcon} size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
