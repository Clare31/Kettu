import { WORKFLOW_FILE_BYTES, type WireWorkflowEntry } from '@shared/workflow'
import { toast } from '@renderer/components/ui/toast'
import { errorMessage } from '@renderer/lib/host'
import { i18n } from '@renderer/lib/i18n'
import { useHostScope, type HostScope } from '@renderer/stores/host-scope'
import { useHostWorkflows, useWorkflowsStore } from '@renderer/stores/workflows'
import { openMarketplace } from '@renderer/stores/view'
import { itemKey } from './model'
import { WORKFLOW_FILE_KB } from './workflow-model'

// Bound to the namespace only: each call reads the language shown at the time.
const tm = i18n.getFixedT(null, 'marketplace')

/** The workflows of the host the page shows, as last read. */
export function useWorkflows() {
  const { hostId } = useHostScope()
  return useHostWorkflows(hostId)
}

/** 切换工作流在新建会话与 Agent 建议中的启用/隐藏状态（#2853）。 */
export async function setWorkflowEnabled(
  scope: HostScope,
  workflowId: string,
  enabled: boolean,
): Promise<void> {
  try {
    await scope.request('workflows.setEnabled', { workflowId, enabled })
    await retryWorkflows(scope)
  } catch (error) {
    toast(tm('workflow.toggleFailed', { error: errorMessage(error) }), undefined, {
      tone: 'warning',
    })
  }
}

/**
 * 复制上游/内置/插件工作流为可自由编辑的本地副本，并立即在工作流编辑器中打开，
 * 避免直接篡改受上游更新跟踪的源文件。
 */
export async function duplicateWorkflow(
  scope: HostScope,
  entry: WireWorkflowEntry,
  openEditor: (workflowId: string, hostId: string | null) => void,
): Promise<void> {
  try {
    const read = await scope.request('workflows.read', { workflowId: entry.id })
    if (!read.text) {
      throw new Error(tm('workflow.file.gone'))
    }
    const copySuffix = tm('workflow.copySuffix')
    const copiedText = /^name:\s*(.+)$/m.test(read.text)
      ? read.text.replace(/^name:\s*(.+)$/m, (_match, raw: string) => {
          const trimmed = raw.trim()
          const unquoted =
            (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))
              ? trimmed.slice(1, -1)
              : trimmed
          const nextName = `${unquoted} ${copySuffix}`.replace(/"/g, '\\"')
          return `name: "${nextName}"`
        })
      : read.text
    const saved = await scope.request('workflows.save', { text: copiedText, approve: true })
    await retryWorkflows(scope)
    toast(tm('toast.workflowDuplicated', { name: saved.entry.name }), undefined, {
      tone: 'success',
    })
    openEditor(saved.entry.id, scope.hostId)
  } catch (error) {
    toast(tm('toast.duplicateFailed', { error: errorMessage(error) }), undefined, {
      tone: 'warning',
    })
  }
}

export function retryWorkflows(scope: HostScope): Promise<void> {
  return useWorkflowsStore.getState().load(scope.hostId)
}

/** Asks for a workflow file through the page's own file picker; null when the user closes it. */
function pickWorkflowFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.yaml,.yml'
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => resolve(null), { once: true })
    input.click()
  })
}

/** Shows the workflow just added, read again first so its page finds it. */
export async function showAdded(scope: HostScope, entry: WireWorkflowEntry): Promise<void> {
  await retryWorkflows(scope)
  openMarketplace({ item: itemKey({ kind: 'workflow', id: entry.id }), tab: 'workflow' })
}

/**
 * Picks a .yaml file, reads it here and hands its text to the host, which keeps it unapproved:
 * `added`, why it failed, or `closed` when the picker was closed.
 */
export async function addWorkflowFile(
  scope: HostScope,
): Promise<'added' | 'closed' | { error: string }> {
  const file = await pickWorkflowFile()
  if (!file) return 'closed'
  if (!/\.ya?ml$/i.test(file.name)) return { error: i18n.t('marketplace:workflow.add.notYaml') }
  if (file.size > WORKFLOW_FILE_BYTES) {
    return { error: i18n.t('marketplace:workflow.add.tooLarge', { size: WORKFLOW_FILE_KB }) }
  }
  try {
    const text = await file.text()
    const entry = await scope.request('workflows.add', { kind: 'file', name: file.name, text })
    await showAdded(scope, entry)
    return 'added'
  } catch (error) {
    return { error: errorMessage(error) }
  }
}

/** The Add menu's file item: a failure shows as a toast, since no dialog is open. */
export function addWorkflowFromFile(scope: HostScope): void {
  void addWorkflowFile(scope).then((result) => {
    if (typeof result === 'object') {
      toast(i18n.t('marketplace:workflow.add.failed', { error: result.error }), undefined, {
        tone: 'warning',
      })
    }
  })
}
