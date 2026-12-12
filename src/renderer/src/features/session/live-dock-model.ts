import type { TFunction } from 'i18next'
import type { ActiveControl, ControlAsk } from '@shared/control'
import type { BackgroundTaskView } from '@shared/thread'
import { timeLeft } from '@renderer/lib/format'

export type DockPriority = 1 | 3 | 4 | 5
export type DockTone = 'amber' | 'neutral'

export interface BackgroundWork {
  commands: number
  subagents: number
  monitors: number
  scheduled: number
  reportsBack: boolean
  unnamed: boolean
}

export interface ScheduleHint {
  /** Nearest fire timestamp (ms) when a single one-shot timer is running and no cron runs. */
  fireAt: number | null
  /** Cron expression when a single recurring cron is running and no one-shot timer runs. */
  cron: string | null
}

/** Live Dock 展示的 Swarm 精简状态输入。 */
export interface DockSwarmInput {
  title: string
  activeCount: number
  totalCount: number
  postCount: number
  waitingApprovalCount: number
  latestPost?: { seq: number; agent: string; preview: string } | null
}

export interface DockInput {
  browser: ActiveControl | null
  background: BackgroundWork | null
  hasAgent: boolean
  /** 当前会话存在 Swarm 且右侧 Swarm 面板未打开时传入。 */
  swarm?: DockSwarmInput | null
}

export type DockEntry =
  | {
      key: string
      kind: 'browser-asks'
      priority: 1
      tone: 'amber'
      ask: ControlAsk
    }
  | {
      key: string
      kind: 'browser-you'
      priority: 3
      tone: 'neutral'
    }
  | {
      key: string
      kind: 'browser-agent'
      priority: 4
      tone: 'neutral'
      acting: boolean
    }
  | {
      key: 'swarm'
      kind: 'swarm'
      priority: 4
      tone: 'neutral' | 'amber'
      swarm: DockSwarmInput
    }
  | {
      key: string
      kind: 'background'
      priority: 5
      tone: 'neutral'
      work: BackgroundWork
    }

/**
 * Extracts a live schedule hint for a single running timer or a single running cron task so the
 * dock can show a live countdown or cron expression when only one scheduled item is active.
 */
export function selectScheduleHint(tasks: readonly BackgroundTaskView[] | undefined): ScheduleHint {
  if (!tasks || tasks.length === 0) return { fireAt: null, cron: null }
  let fireAt: number | null = null
  let timerCount = 0
  let cron: string | null = null
  let cronCount = 0
  for (const task of tasks) {
    if (task.status !== 'running' || !task.schedule) continue
    if (task.schedule.mode === 'timer' && task.schedule.fireAt !== undefined) {
      timerCount++
      if (fireAt === null || task.schedule.fireAt < fireAt) fireAt = task.schedule.fireAt
    } else if (task.schedule.mode === 'cron' && task.schedule.cron) {
      cronCount++
      if (cron === null) cron = task.schedule.cron
    }
  }
  if (timerCount === 1 && cronCount === 0) return { fireAt, cron: null }
  if (cronCount === 1 && timerCount === 0) return { fireAt: null, cron }
  return { fireAt: null, cron: null }
}

export interface BackgroundDisplay {
  /** Primary concise label for a full dock row (e.g. "2 sub-agents running"). */
  headline: string
  /** Compact phrase for the Tier 2 summary strip (e.g. "2 sub-agents"). */
  summary: string
  /** Optional secondary hint when the background work reports back on completion. */
  hint: string | null
  /** Whether the display depends on a live countdown timer. */
  hasCountdown: boolean
}

/**
 * Formats background work into concise primary and summary phrases, preserving full support for
 * sub-agents, shell commands, monitors, scheduled timers/crons, and unnamed tasks.
 */
export function formatBackgroundDisplay(
  t: TFunction<'session'>,
  work: BackgroundWork,
  hint: ScheduleHint,
  nowMs?: number,
): BackgroundDisplay {
  const { commands, subagents, monitors, scheduled } = work
  const total = commands + subagents + monitors + scheduled
  const reportsHint = work.reportsBack ? t('stillRunning.reportsBack') : null

  if (total === 0) {
    return {
      headline: t('stillRunning.dockUnnamed'),
      summary: t('stillRunning.summaryUnnamed'),
      hint: reportsHint,
      hasCountdown: false,
    }
  }

  if (monitors === 0 && scheduled === 0) {
    const agents = t('stillRunning.subagents', { count: subagents })
    const shell = t('stillRunning.commands', { count: commands })
    const what =
      commands === 0
        ? agents
        : subagents === 0
          ? shell
          : t('stillRunning.both', { subagents: agents, commands: shell })
    return {
      headline: t('stillRunning.dockRunning', { work: what }),
      summary: what,
      hint: reportsHint,
      hasCountdown: false,
    }
  }

  const parts: string[] = []
  if (subagents > 0) parts.push(t('stillRunning.subagents', { count: subagents }))
  if (commands > 0) parts.push(t('stillRunning.commands', { count: commands }))
  if (monitors > 0) parts.push(t('stillRunning.monitors', { count: monitors }))

  let hasCountdown = false
  if (scheduled === 1 && hint.fireAt !== null) {
    hasCountdown = true
    const left = timeLeft(Math.max(0, hint.fireAt - (nowMs ?? Date.now())))
    parts.push(t('stillRunning.timerLeft', { left }))
  } else if (scheduled > 0) {
    parts.push(
      scheduled === 1 && hint.cron !== null
        ? t('stillRunning.cronExpr', { cron: hint.cron })
        : t('stillRunning.scheduled', { count: scheduled }),
    )
  }

  const what = parts.join(t('stillRunning.listSeparator'))
  return {
    headline: t('stillRunning.dockRunning', { work: what }),
    summary: what,
    hint: reportsHint,
    hasCountdown,
  }
}

export function buildDockEntries(input: DockInput): DockEntry[] {
  const p1: DockEntry[] = []
  const p3: DockEntry[] = []
  const p4: DockEntry[] = []
  const p5: DockEntry[] = []

  const { browser, background, hasAgent, swarm } = input

  if (hasAgent) {
    // Browser
    if (browser) {
      if (browser.kind === 'asks') {
        p1.push({
          key: 'browser:asks',
          kind: 'browser-asks',
          priority: 1,
          tone: 'amber',
          ask: browser.ask,
        })
      } else if (browser.kind === 'you') {
        p3.push({ key: 'browser:you', kind: 'browser-you', priority: 3, tone: 'neutral' })
      } else {
        p4.push({
          key: 'browser:agent',
          kind: 'browser-agent',
          priority: 4,
          tone: 'neutral',
          acting: browser.acting,
        })
      }
    }
  }

  // Swarm 活跃状态条（P4：右侧 Swarm 面板未展开时在输入框上方常驻紧凑入口）
  if (swarm) {
    p4.push({
      key: 'swarm',
      kind: 'swarm',
      priority: 4,
      tone: swarm.waitingApprovalCount > 0 ? 'amber' : 'neutral',
      swarm,
    })
  }

  // Background still-running work (P5)
  if (background) {
    p5.push({
      key: 'background',
      kind: 'background',
      priority: 5,
      tone: 'neutral',
      work: background,
    })
  }

  return [...p1, ...p3, ...p4, ...p5]
}
