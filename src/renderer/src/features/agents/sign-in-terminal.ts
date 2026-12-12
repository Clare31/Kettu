import type { AgentStatus } from '@shared/agent-host'
import { toast } from '@renderer/components/ui/toast'
import { i18n } from '@renderer/lib/i18n'

export function signInTerminal(_status: AgentStatus, command: string): void {
  void navigator.clipboard.writeText(command).then(
    () => toast(i18n.t('settings:agents.signInCopied')),
    () => toast(i18n.t('settings:agents.signInCopyFailed'), undefined, { tone: 'warning' }),
  )
}

/** The command the agent signs in with in a terminal, when it has one. */
export function terminalSignInCommand(status: AgentStatus): string | null {
  return status.authMethods.find((m) => m.type === 'terminal' && m.command)?.command ?? null
}
