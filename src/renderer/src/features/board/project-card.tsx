import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown01Icon, Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import type { SessionSummary } from '@shared/agent-host'
import { Button } from '@renderer/components/ui/button'
import { contextSummary, shownUsage } from '@renderer/features/session/composer/context-bar'
import { useHostInfo } from '@renderer/features/session/composer/host-info'
import { NO_PROJECT_ICON } from '@renderer/features/shell/no-project-icon'
import { PaneIcon } from '@renderer/features/shell/panel-button'
import { ProjectMark } from '@renderer/features/shell/project-icon'
import { useTokenUnit } from '@renderer/hooks/use-token-unit'
import { basename, exactCount, tokens } from '@renderer/lib/format'
import { hostOfPath, hostPath } from '@renderer/lib/host-paths'
import { sessionFolder } from '@renderer/lib/session-folder'
import { useBotsStore } from '@renderer/stores/bots'
import { findProjectForSession, projectFolders, useProjectsStore } from '@renderer/stores/projects'
import { useThreadsStore } from '@renderer/stores/threads'
import { Fold } from './row-parts'

/** Shortens `/Users/<name>/...` or `/home/<name>/...` prefixes to `~/...` for compact display. */
function shortenDisplayPath(raw: string): string {
  return raw.replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, '~')
}

/**
 * Expandable project location and context card pinned at the top of the Board pane:
 * - Row 1: project mark, name, host/workspace scope, active git branch, context meter, chevron
 * - Row 2: shortened path, ahead/behind & uncommitted change count
 * - Drawer: full path, workspace details, git status, context breakdown and quick actions
 */
export function ProjectCard({
  sessionId,
  summary,
}: {
  sessionId: string
  summary: SessionSummary
}) {
  const { t } = useTranslation(['board', 'bots'])
  const tokenUnit = useTokenUnit()
  const foldId = useId()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [rowLayout, setRowLayout] = useState<{ wrapTags: boolean; overflowPx: number }>({
    wrapTags: false,
    overflowPx: 0,
  })
  const row1Ref = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLSpanElement>(null)
  const nameRef = useRef<HTMLSpanElement>(null)
  const nameTrackRef = useRef<HTMLSpanElement>(null)
  const scopeRef = useRef<HTMLSpanElement>(null)
  const scopeTextRef = useRef<HTMLSpanElement>(null)
  const endRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  const isBotMain = summary.origin === 'bot_main'
  const botRef = summary.bot
  const botName = useBotsStore((s) =>
    isBotMain && botRef ? s.byId[botRef.botId]?.name : undefined,
  )
  const resolvedBotName = (botName ?? botRef?.botName ?? '').trim()
  const project = useProjectsStore((s) => findProjectForSession(s.projects, summary))
  const workFolder = sessionFolder(summary)
  const hostId = hostOfPath(workFolder)
  const hostInfo = useHostInfo(hostId)
  const usage = useThreadsStore((s) => s.replicas[sessionId]?.state?.session.usage ?? null)
  const context = useThreadsStore((s) => s.replicas[sessionId]?.state?.session.context ?? null)

  const rawPath = hostPath(workFolder)
  const shortPath = shortenDisplayPath(rawPath)
  const folderName = basename(rawPath)
  const showFolder =
    !summary.scratch &&
    !!project &&
    (projectFolders(project).length > 1 || project.path !== summary.projectPath)

  const projectName = isBotMain
    ? resolvedBotName
      ? t('bots:workbench.spaceNamed', { name: resolvedBotName })
      : t('project.isolatedWorkspace')
    : summary.scratch
      ? t('project.noProject')
      : project
        ? showFolder && folderName !== project.name
          ? `${project.name} · ${folderName}`
          : project.name
        : folderName || rawPath

  const hostScope = hostId === null ? t('project.local') : hostInfo.name || hostId
  const workspaceKind = isBotMain ? t('project.botSpace') : t('project.mainWorkspace')
  const scopeText = isBotMain ? hostScope : `${hostScope} · ${workspaceKind}`
  const workspaceDetail = `${hostScope} · ${workspaceKind}`

  const effectiveUsage = shownUsage(usage, context?.breakdown ?? null)
  const ctxPending = Boolean(effectiveUsage?.pending && effectiveUsage.size > 0)
  const ctx =
    effectiveUsage && effectiveUsage.size > 0 && !ctxPending
      ? contextSummary(effectiveUsage, null)
      : null
  const clampedPercent = ctx ? Math.min(100, Math.max(0, ctx.percent)) : null

  useLayoutEffect(() => {
    const row1 = row1Ref.current
    const mark = markRef.current
    const name = nameRef.current
    const nameTrack = nameTrackRef.current
    const scope = scopeRef.current
    const scopeLabel = scopeTextRef.current
    const end = endRef.current
    if (!row1 || !mark || !name || !nameTrack || !scope || !scopeLabel || !end) return

    const measure = (): void => {
      const rowWidth = Math.floor(row1.getBoundingClientRect().width)
      if (rowWidth <= 0) return
      const gap = parseFloat(getComputedStyle(row1).columnGap) || 0
      const markWidth = Math.ceil(mark.getBoundingClientRect().width)
      const endWidth = Math.ceil(end.getBoundingClientRect().width)
      const nameNatural = Math.ceil(
        Math.max(nameTrack.getBoundingClientRect().width, nameTrack.scrollWidth),
      )
      const scopeStyle = getComputedStyle(scope)
      const scopeWidth = Math.ceil(
        Math.max(scopeLabel.getBoundingClientRect().width, scopeLabel.scrollWidth) +
          (parseFloat(scopeStyle.paddingLeft) || 0) +
          (parseFloat(scopeStyle.paddingRight) || 0),
      )
      const fitsInline = markWidth + nameNatural + scopeWidth + endWidth + 3 * gap <= rowWidth
      const wrapTags = !fitsInline
      const availableForName = wrapTags
        ? Math.max(0, rowWidth - markWidth - endWidth - 2 * gap)
        : Math.max(0, rowWidth - markWidth - scopeWidth - endWidth - 3 * gap)
      const overflowPx = Math.max(0, Math.ceil(nameNatural - availableForName))
      setRowLayout((current) =>
        current.wrapTags === wrapTags && current.overflowPx === overflowPx
          ? current
          : { wrapTags, overflowPx },
      )
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(row1)
    observer.observe(nameTrack)
    observer.observe(scope)
    observer.observe(end)
    return () => observer.disconnect()
  }, [projectName, scopeText, ctx?.percent, ctxPending])

  const nameStyle =
    rowLayout.overflowPx > 0
      ? ({
          '--kb-name-overflow': `${rowLayout.overflowPx}px`,
          '--kb-name-pan-dur': `${Math.max(3.2, Math.min(8, 2 + rowLayout.overflowPx / 28)).toFixed(2)}s`,
        } as CSSProperties)
      : undefined

  return (
    <div
      className="kb-project-card"
      data-open={open}
      data-wrap-tags={rowLayout.wrapTags ? 'true' : undefined}
    >
      <button
        type="button"
        className="kb-project-trigger"
        aria-expanded={open}
        aria-controls={foldId}
        onClick={() => setOpen((current) => !current)}
      >
        <div ref={row1Ref} className="kb-proj-row1">
          <span ref={markRef} className="kb-proj__mark">
            {summary.scratch ? (
              <PaneIcon icon={NO_PROJECT_ICON} size={13} />
            ) : (
              <ProjectMark icon={project?.icon} open size={15} folderSize={16} />
            )}
          </span>
          <span
            ref={nameRef}
            className="kb-proj__name"
            title={projectName}
            data-overflow={rowLayout.overflowPx > 0 ? 'true' : undefined}
            style={nameStyle}
          >
            <span ref={nameTrackRef} className="kb-proj__name-track">
              {projectName}
            </span>
          </span>
          <span className="kb-proj__tags">
            <span ref={scopeRef} className="kb-proj__scope" title={scopeText}>
              <span ref={scopeTextRef} className="kb-proj__scope-text">
                {scopeText}
              </span>
            </span>
          </span>
          <span ref={endRef} className="kb-proj__end">
            {(ctx || ctxPending) && (
              <span
                className="kb-ctx-pill"
                data-level={ctx ? ctx.level : 'ok'}
                data-pending={ctxPending ? '' : undefined}
                title={t(ctxPending ? 'project.contextPendingTitle' : 'project.contextTitle')}
              >
                <span>{ctx ? `${ctx.percent}%` : '—'}</span>
                <span className="kb-meter" aria-hidden>
                  <span
                    className="kb-meter__fill"
                    style={{ width: `${ctx && clampedPercent !== null ? clampedPercent : 0}%` }}
                  />
                </span>
              </span>
            )}
            <PaneIcon icon={ArrowDown01Icon} size={12} className="kb-proj__chev" />
          </span>
        </div>

        {!isBotMain && (
          <div className="kb-proj-row2">
            <span className="kb-proj__path" title={rawPath}>
              {shortPath}
            </span>
          </div>
        )}
      </button>

      <Fold id={foldId} open={open}>
        <div className="kb-project-detail">
          <dl className="kb-facts kb-proj-facts">
            <dt>{t('project.fullPath')}</dt>
            <dd className="kb-proj-mono" title={rawPath}>
              {rawPath}
            </dd>
            <dt>{t('project.workspace')}</dt>
            <dd>{workspaceDetail}</dd>
            {(ctx || ctxPending) && effectiveUsage && (
              <>
                <dt>{t('project.context')}</dt>
                <dd
                  title={
                    ctx
                      ? `${exactCount(ctx.used)} / ${exactCount(ctx.cap)}`
                      : exactCount(effectiveUsage.size)
                  }
                >
                  {ctx
                    ? t('project.contextDetail', {
                        percent: ctx.percent,
                        used: tokens(ctx.used, tokenUnit),
                        cap: tokens(ctx.cap, tokenUnit),
                      })
                    : t('project.contextPendingDetail', {
                        cap: tokens(effectiveUsage.size, tokenUnit),
                      })}
                </dd>
              </>
            )}
          </dl>
          <div className="kb-detail__acts">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                void navigator.clipboard.writeText(rawPath).then(() => setCopied(true))
              }}
            >
              <PaneIcon icon={copied ? Tick02Icon : Copy01Icon} size={12} />
              {t(copied ? 'project.pathCopied' : 'project.copyPath')}
            </Button>
          </div>
        </div>
      </Fold>
    </div>
  )
}
