import { useId, useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowRight01Icon, File02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { stepName, type WireWorkflowEntry } from '@shared/workflow'
import { Icon } from '@renderer/components/affect/app-shell'
import { Button } from '@renderer/components/affect/button'
import { Dialog, DialogClose } from '@renderer/components/ui/dialog'
import { SetButton, SettingSwitch } from '@renderer/features/settings/controls'
import {
  DIALOG_MONO_FIELD,
  SettingsDialogBody,
  SettingsDialogContent,
  SettingsDialogFooter,
  SettingsDialogHeader,
  SettingsField,
} from '@renderer/features/settings/settings-dialog'
import { errorMessage } from '@renderer/lib/host'
import { currentLocale } from '@renderer/lib/i18n'
import { useHostScope } from '@renderer/stores/host-scope'
import { openMarketplace, type MarketplaceTab } from '@renderer/stores/view'
import { itemKey } from './model'
import {
  addWorkflowFile,
  retryWorkflows,
  setWorkflowEnabled,
  showAdded,
  useWorkflows,
} from './workflow-actions'
import {
  InstalledCheck,
  ItemRow,
  KettuMark,
  KindTag,
  QuietNote,
  SkeletonRows,
  StepsCount,
  StepsLine,
} from './rows'
import {
  flowGroups,
  githubRepo,
  isWorkflowFileUrl,
  kettuPublisher,
  waitsForYou,
  workflowDescription,
  workflowMatches,
  workflowName,
  workflowState,
  type WorkflowState,
} from './workflow-model'
import { workflowSubject } from './tile-art'
import { ItemTile } from './tiles'
import { PluginByline } from './plugin-ui'

export function WorkflowByline({ entry }: { entry: WireWorkflowEntry }) {
  const { t } = useTranslation('marketplace')
  const origin = entry.origin
  const kettu = kettuPublisher(entry)
  if (kettu) {
    return (
      <>
        <span className="k-workflow-by">{kettu}</span>
        <KettuMark />
      </>
    )
  }
  if (origin?.kind === 'plugin') return <PluginByline origin={origin} />
  const text =
    origin?.kind === 'github'
      ? t('workflow.by.github', { owner: githubRepo(origin.url)?.split('/')[0] ?? 'GitHub' })
      : entry.source === 'file'
        ? t('workflow.by.file')
        : entry.source === 'agent'
          ? t('workflow.by.agent')
          : t('workflow.by.you')
  return <span className="k-workflow-by">{text}</span>
}

/** What keeps a workflow from starting tasks, as a pill at its row's end or its page's top. */
export function WorkflowStateBadge({ state }: { state: Exclude<WorkflowState, 'ready'> }) {
  const { t } = useTranslation('marketplace')
  return (
    <span
      className="k-workflow-state"
      data-tone={state === 'pending' || state === 'changed' ? 'wait' : 'bad'}
      title={t(`workflow.stateTitle.${state}`)}
    >
      {t(`workflow.state.${state}`)}
    </span>
  )
}

/** The line of a workflow whose file does not read: why. */
function rowLine(entry: WireWorkflowEntry): string | null {
  return entry.problems[0]?.message ?? null
}

export function WorkflowRow({
  entry,
  tab,
  fresh,
}: {
  entry: WireWorkflowEntry
  tab: MarketplaceTab
  fresh?: boolean
}) {
  const { i18n } = useTranslation('marketplace')
  const locale = i18n.language
  const name = workflowName(entry, locale)
  const state = workflowState(entry)
  const workflow = entry.workflow
  const open = () => openMarketplace({ item: itemKey({ kind: 'workflow', id: entry.id }), tab })
  return (
    <ItemRow
      title={name}
      subject={workflowSubject(entry)}
      meta={
        <>
          <KindTag kind="workflow" />
          <span className="k-mkt-publisher">
            <WorkflowByline entry={entry} />
          </span>
          {workflow && <StepsCount count={workflow.steps.length} />}
        </>
      }
      line={workflow ? workflowDescription(entry, locale) : rowLine(entry)}
      extra={
        workflow ? (
          <StepsLine
            names={flowGroups(workflow).map((group) =>
              group.map((step) => stepName(workflow, step.id, locale)).join(' + '),
            )}
            waits={flowGroups(workflow)
              .filter((group) => group.some(waitsForYou))
              .map((group) => group.map((step) => stepName(workflow, step.id, locale)).join(' + '))}
          />
        ) : undefined
      }
      fresh={fresh}
      onOpen={open}
      end={
        state === 'ready' ? (
          <InstalledCheck name={name} onOpen={open} />
        ) : (
          <WorkflowStateBadge state={state} />
        )
      }
    />
  )
}

function InstalledWorkflowRow({ entry }: { entry: WireWorkflowEntry }) {
  const { t, i18n } = useTranslation('marketplace')
  const scope = useHostScope()
  const locale = i18n.language
  const name = workflowName(entry, locale)
  const state = workflowState(entry)
  const workflow = entry.workflow
  const enabled = entry.enabled !== false
  const [toggling, setToggling] = useState(false)
  const open = () =>
    openMarketplace({ item: itemKey({ kind: 'workflow', id: entry.id }), tab: 'installed' })
  const desc = workflow ? workflowDescription(entry, locale) : rowLine(entry)

  const toggle = async (next: boolean) => {
    setToggling(true)
    try {
      await setWorkflowEnabled(scope, entry.id, next)
    } finally {
      setToggling(false)
    }
  }

  return (
    <div className="k-v2-mgmt-row" data-dim={!enabled ? '' : undefined}>
      <ItemTile subject={workflowSubject(entry)} />
      <button type="button" className="k-v2-mgmt-row__main" onClick={open}>
        <span className="k-v2-mgmt-row__top">
          <span className="k-v2-mgmt-row__title">{name}</span>
          {state !== 'ready' && <WorkflowStateBadge state={state} />}
        </span>
        <span className="k-v2-mgmt-row__facts">
          <WorkflowByline entry={entry} />
          {workflow && <StepsCount count={workflow.steps.length} />}
          {!enabled && <span>{t('installed.off')}</span>}
        </span>
        {desc && <span className="k-v2-mgmt-row__desc">{desc}</span>}
      </button>
      <div className="k-v2-mgmt-end">
        <span className="k-v2-slot-switch">
          <SettingSwitch
            label={t('listing.switch', { name })}
            checked={enabled}
            disabled={toggling}
            onChange={(next) => void toggle(next)}
          />
        </span>
        <span className="k-v2-slot-chev">
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('mcp.openNamed', { name })}
            onClick={open}
          >
            <Icon icon={ArrowRight01Icon} size={15} />
          </Button>
        </span>
      </div>
    </div>
  )
}

export function InstalledWorkflows({ query, index }: { query: string; index: number }) {
  const { t } = useTranslation('marketplace')
  const scope = useHostScope()
  const { entries, loaded, error } = useWorkflows()
  const locale = currentLocale()
  const shown = entries.filter((entry) => workflowMatches(entry, query, locale))
  if (loaded && query.trim() && shown.length === 0) return null
  return (
    <section className="ui-as-int-section ui-as-rise" style={{ '--i': index } as CSSProperties}>
      <h2 className="ui-as-int-section__title">
        {t('installed.workflows')}
        {shown.length > 0 && <span className="k-mkt-count">{shown.length}</span>}
      </h2>
      {!loaded ? (
        <SkeletonRows rows={2} />
      ) : error && entries.length === 0 ? (
        <QuietNote action={<RetryButton onRetry={() => retryWorkflows(scope)} />}>
          {t('workflow.readFailed', { error })}
        </QuietNote>
      ) : entries.length === 0 ? (
        <p className="k-mkt-section-note">{t('installed.noWorkflows')}</p>
      ) : (
        <div className="k-v2-mgmt-list">
          {shown.map((entry) => (
            <InstalledWorkflowRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </section>
  )
}

function RetryButton({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation('common')
  const [busy, setBusy] = useState(false)
  return (
    <Button
      size="md"
      variant="ghost"
      loading={busy}
      onClick={() => {
        setBusy(true)
        void onRetry().finally(() => setBusy(false))
      }}
    >
      {t('actions.retry')}
    </Button>
  )
}

export function AddWorkflowDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SettingsDialogContent>
        {open && <AddWorkflowForm onDone={() => onOpenChange(false)} />}
      </SettingsDialogContent>
    </Dialog>
  )
}

function AddWorkflowForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation(['marketplace', 'common'])
  const scope = useHostScope()
  const id = useId()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState<'url' | 'file' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const trimmed = url.trim()
  const ready = isWorkflowFileUrl(trimmed)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready || busy) return
    setBusy('url')
    setError(null)
    try {
      const entry = await scope.request('workflows.add', { kind: 'url', url: trimmed })
      await showAdded(scope, entry)
      onDone()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(null)
    }
  }
  const chooseFile = async () => {
    setBusy('file')
    setError(null)
    const result = await addWorkflowFile(scope)
    setBusy(null)
    if (typeof result === 'object') setError(result.error)
    else if (result === 'added') onDone()
  }
  return (
    <form onSubmit={(event) => void submit(event)}>
      <SettingsDialogHeader title={t('workflow.add.title')}>
        {t('workflow.add.description')}
      </SettingsDialogHeader>
      <SettingsDialogBody>
        <SettingsField
          label={t('workflow.add.url')}
          htmlFor={`${id}-url`}
          hint={trimmed && !ready ? t('workflow.add.urlInvalid') : t('workflow.add.urlHint')}
        >
          <input
            id={`${id}-url`}
            className={DIALOG_MONO_FIELD}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            inputMode="url"
            aria-invalid={trimmed && !ready ? true : undefined}
            placeholder={t('workflow.add.urlPlaceholder')}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </SettingsField>
        {error && (
          <p role="alert" className="k-mkt-error" data-selectable="">
            {t('workflow.add.failed', { error })}
          </p>
        )}
      </SettingsDialogBody>
      <SettingsDialogFooter
        start={
          <SetButton
            size="md"
            variant="ghost"
            icon={<Icon icon={File02Icon} size={14} />}
            loading={busy === 'file'}
            disabled={busy !== null}
            onClick={() => void chooseFile()}
          >
            {t('workflow.add.chooseFile')}
          </SetButton>
        }
      >
        <DialogClose render={<SetButton size="md" variant="ghost" />}>
          {t('common:actions.cancel')}
        </DialogClose>
        <SetButton
          size="md"
          variant="primary"
          type="submit"
          loading={busy === 'url'}
          disabled={!ready || busy !== null}
        >
          {t('workflow.add.submit')}
        </SetButton>
      </SettingsDialogFooter>
    </form>
  )
}
