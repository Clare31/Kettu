import { Alert02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { formatBadgeCount } from '@renderer/features/overview/inbox-model'
import { strongestSignal } from '@renderer/features/routines/model'
import { TurnDots } from '@renderer/features/session/turn-dots'
import { Glyph } from '@renderer/features/shell/glyph'
import { formatShortcut } from '@renderer/lib/platform'
import { cn } from '@renderer/lib/utils'

// What the sidebar menu's rows end with: New session's shortcut, and the Routines mark.

/**
 * Overview nav row end: solid attention pill while requests wait for the user, falling back to
 * the muted ready-to-deliver count; the collapsed rail swaps the pill for a quiet dot.
 */
export function OverviewBadge({ waiting, ready }: { waiting: number; ready: number }) {
  const { t } = useTranslation('overview')
  if (waiting > 0) {
    const label = t('badge.waiting', { count: waiting })
    return (
      <>
        <span className="kettu-overview-badge__pill" title={label}>
          {formatBadgeCount(waiting)}
        </span>
        <span aria-hidden className="kettu-overview-badge__dot" />
      </>
    )
  }
  if (ready > 0) {
    const label = t('badge.ready', { count: ready })
    return (
      <span className="ui-as-side__count" title={label}>
        {formatBadgeCount(ready)}
      </span>
    )
  }
  return null
}

/**
 * 侧边栏条目右侧实时运行状态标记：脉冲圆点 + 实时运行计数。
 * 在折叠窄轨（data-rail）导航行上自动收拢为右上角 6px 脉冲运行圆点。
 */
export function SidebarRunningPill({
  count,
  label,
  railDot = false,
  className,
}: {
  count: number
  label: string
  railDot?: boolean
  className?: string
}) {
  if (count <= 0) return null
  return (
    <>
      <span
        className={cn('kettu-nav-running', className)}
        title={label}
        aria-label={label}
        data-running-count={count}
      >
        <span aria-hidden className="kettu-nav-running__dot" />
        <span className="kettu-nav-running__count">{formatBadgeCount(count)}</span>
      </span>
      {railDot && <span aria-hidden className="kettu-nav-running__rail-dot" />}
    </>
  )
}

/** 定时任务导航行右侧状态标：等待审批计数最高优，实时运行态显示脉冲圆点+计数，兼顾失败与未读提示。 */
export function RoutineSignalMark({
  signal,
  runningCount = 0,
}: {
  signal: NonNullable<ReturnType<typeof strongestSignal>>
  runningCount?: number
}) {
  const { t: tr } = useTranslation('routines')
  const runningLabel = runningCount > 0 ? tr('signal.running', { count: runningCount }) : ''
  if (signal.kind === 'waiting') {
    return (
      <span className="ml-auto inline-flex shrink-0 items-center gap-1.5">
        {runningCount > 0 && (
          <SidebarRunningPill count={runningCount} label={runningLabel} className="ml-0" />
        )}
        <span
          aria-hidden
          className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-attention px-1 text-[11px] leading-none font-semibold text-attention-foreground tabular"
        >
          {formatBadgeCount(signal.count)}
        </span>
      </span>
    )
  }
  if (runningCount > 0) {
    return (
      <span className="ml-auto inline-flex shrink-0 items-center gap-1">
        {signal.kind === 'failed' && (
          <span aria-hidden className="grid size-4 shrink-0 place-items-center">
            <Glyph icon={Alert02Icon} size={14} className="text-danger" />
          </span>
        )}
        <SidebarRunningPill count={runningCount} label={runningLabel} railDot className="ml-0" />
      </span>
    )
  }
  return (
    <span aria-hidden className="ml-auto grid size-4 shrink-0 place-items-center">
      {signal.kind === 'failed' ? (
        <Glyph icon={Alert02Icon} size={14} className="text-danger" />
      ) : signal.kind === 'running' ? (
        <TurnDots phase="working" />
      ) : (
        <span className="size-2 rounded-full bg-current text-tertiary" />
      )}
    </span>
  )
}

const ROW_END = 'ml-auto shrink-0 text-[12px] font-normal text-(--faint) tabular-nums'

/** A row's shortcut, a hint for the eye; the shortcut sheet lists it for everyone. */
export function NavShortcut({ keys }: { keys: string }) {
  return (
    <kbd aria-hidden className={cn('kettu-nav-shortcut font-sans phone:hidden', ROW_END)}>
      {formatShortcut(keys)}
    </kbd>
  )
}
