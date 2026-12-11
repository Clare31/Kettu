import type { RuntimeAnswer } from './artifact-capabilities'
import type { ArtifactImportResult } from './artifacts'
import type { ArtifactExportFormat, ArtifactTypeInfo, ExportedFile } from './artifact-types'
import type { SheetResults } from './artifact-sheet'
import type { AttachmentGrant } from './attachments'
import type { BrowserOriginAnswer, BrowserOriginDecision, SessionBrowserTab } from './browser'
import type { ControlOutcome } from './control'
import type { ExternalMcpStatus } from './external-mcp'
import type { FileAccessCopiedFile, FileAccessMode, FileAccessStatus } from './file-access'
import type { Locale } from './locale'
import type { McpInstallEntry } from './mcp-discovery'
import type { MediaGrantRecord } from './media'
import type { NotificationSoundScenario } from './notification-sounds'
import type { Platform } from './platform'
import type { PlanLimitNoticeLevel } from './plan-limits'
import type { ReportBuildResult, ReportRequest } from './report'
import type {
  HostSettings,
  ProxySettings,
  SettingsFile,
  SettingsPatch,
  TerminalSettings,
} from './settings'
import type { TerminalCall, TerminalCallAnswer } from './terminal-agent'
import type { AgentId, HarnessId } from './thread'
import type { UpdateResumeSession } from './update-resume'

export type { ReportBuildResult }

export interface BusySession {
  sessionId: string
  agentId: AgentId
  title: string | null
  turnStartedAt: number | null
  background: BackgroundWork | null
}

export interface BackgroundWork {
  commands: string[]
  tasks: string[]
  subagents: string[]
  scheduled: number
  unnamed: boolean
}

export interface BusyCounts {
  running: number
  waiting: number
}

export interface NodeRuntime {
  command: string
  env: Record<string, string>
}

export interface BusyTerminal {
  id: string
  projectPath: string
  title: string
  pid?: number
  background?: boolean
}

export type MainToHost =
  | {
      type: 'host:init'
      userDataPath: string
      appVersion: string
      platform: Platform
      isPackaged: boolean
      nodeRuntime: NodeRuntime
      fakeAgentPath: string | null
      threadWorkerPath: string
      usageWorkerPath: string
      sessionRouterPath: string
      clineHostPath: string
      mcpBridgePath?: string | null
      mcpCommandPath?: string | null
      settings: HostSettings
      userAgent?: string
      canResolveSystemProxy?: boolean
      hasMainBrowser?: boolean
      isDesktopApp?: boolean
    }
  | { type: 'host:connect'; windowId: number; events?: readonly string[] }
  | { type: 'host:settings'; settings: HostSettings }
  | {
      type: 'host:market-keys'
      values: Record<string, Record<string, string>>
      oauth?: Record<string, string>
      agentEnv?: Record<string, Record<string, string>>
      pluginSecrets?: Record<string, Record<string, string>>
      botWebhookSecrets?: Record<string, string>
      botChannelSecrets?: Record<string, Record<string, string>>
      backupKey?: string
      providerKeys?: Record<string, string>
      providerKeysPlainText?: boolean
    }
  | { type: 'mcp-install-result'; callId: number; error: string | null }
  | { type: 'mcp-backup-key-result'; callId: number; error: string | null }
  | { type: 'host:busy-request'; requestId: number }
  | { type: 'host:external-mcp-status-request'; requestId: number; rotateToken?: boolean }
  | { type: 'host:update-resume-request'; requestId: number }
  | {
      type: 'host:report-request'
      requestId: number
      request: ReportRequest
      parent: Record<string, unknown>
      settings: SettingsFile | null
      crashDir: string | null
      screenshot: string | null
    }
  | { type: 'host:grant'; requestId: number; grants: AttachmentGrant[] }
  | { type: 'host:artifact-content-request'; requestId: number; id: string; version: number | null }
  | { type: 'host:artifact-list-request'; requestId: number }
  | {
      type: 'host:artifact-import-request'
      requestId: number
      path: string
      project: string | null
    }
  | { type: 'host:artifact-runtime'; requestId: number; artifactId: string; message: unknown }
  | { type: 'host:artifact-runtime-cancel'; requestId: number }
  | {
      type: 'host:artifact-export-request'
      requestId: number
      id: string
      version: number
      format: ArtifactExportFormat
      sheet?: number
      results?: SheetResults
    }
  | { type: 'host:power'; state: 'suspend' | 'resume' }
  | { type: 'host:color-mode'; mode: 'light' | 'dark' }
  | { type: 'host:battery'; onBattery: boolean }
  | { type: 'host:log-level'; level: 'debug' | 'info'; verbose: boolean }
  | { type: 'host:permission-answer'; sessionId: string; requestId: string; optionId: string }
  | { type: 'browser-result'; callId: number; result?: unknown; error?: unknown }
  | { type: 'terminal-result'; callId: number; answer: TerminalCallAnswer }
  | { type: 'trash-result'; callId: number; error: string | null }
  | { type: 'reveal-path-result'; callId: number; ok: boolean }
  | { type: 'open-browser-result'; callId: number; ok: boolean }
  | { type: 'proxy-result'; callId: number; proxy: string | null }
  | { type: 'settings-result'; callId: number; answer: SettingsCallAnswer }
  | { type: 'plugin-secret-result'; callId: number; error: string | null }
  | { type: 'bot-webhook-secret-result'; callId: number; error: string | null }
  | { type: 'bot-channel-secret-result'; callId: number; error: string | null }
  | { type: 'provider-key-result'; callId: number; error: string | null }
  | { type: 'host:browser-waiting'; callId: number; waiting: boolean }
  | { type: 'host:browser-origin-ask'; requestId: number; sessionId: string; origin: string }
  | { type: 'host:browser-origin-answer'; requestId: number; decision: BrowserOriginAnswer }
  | { type: 'host:browser-handed-back'; sessionId: string; durationMs: number }
  | { type: 'host:browser-tabs'; sessionId: string; tabs: SessionBrowserTab[] }
  | { type: 'host:browser-tabs-sync'; sessions: Record<string, SessionBrowserTab[]> }
  | { type: 'host:terminal-handed-back'; sessionId: string; durationMs: number }
  | { type: 'host:plugin-port' }
  | { type: 'host:window-pace'; windowId: number; paceMs: number }
  | {
      type: 'decision-render-result'
      callId: number
      pngBase64: string | null
      width?: number
      height?: number
    }
  | { type: 'file-access-probe-result'; callId: number; status: FileAccessStatus }
  | {
      type: 'file-access-pick-copy-result'
      callId: number
      copied?: FileAccessCopiedFile
      cancelled?: boolean
      error?: string
    }
  | {
      type: 'file-access-copy-protected-result'
      callId: number
      copiedPath: string | null
      error?: string
    }
  | { type: 'file-access-reopen-result'; callId: number; ok: boolean; error?: string }
  | { type: 'host:shutdown' }

export type SettingFacts = Record<string, string | number | boolean | null>
export interface SettingsSnapshot {
  file: SettingsFile
  desktop: boolean
  facts: SettingFacts
}
export type SettingsCall =
  { kind: 'read' } | { kind: 'change'; patch: SettingsPatch; plugins?: true }
export type SettingsCallAnswer = { result: SettingsSnapshot } | { error: string }

export interface ArtifactContentFile {
  path: string
  file: string
  size: number
}
export type ArtifactContentResult =
  | {
      kind: 'found'
      version: number
      title: string
      key: string
      strict: boolean
      files: ArtifactContentFile[]
      type?: ArtifactTypeInfo | null
      ownerAccountId?: string | null
    }
  | { kind: 'not_found' }
  | { kind: 'failed' }
export type ArtifactExportResult =
  | { kind: 'exported'; title: string; files: ExportedFile[] }
  | { kind: 'not_found' }
  | { kind: 'failed'; message: string }
export interface ArtifactBrief {
  id: string
  version: number
  createdAt: number
  updatedAt: number
  deleted: boolean
  ownerAccountId?: string | null
}
export type ArtifactListResult = { kind: 'listed'; artifacts: ArtifactBrief[] } | { kind: 'failed' }
export interface AgentProcess {
  agentId: AgentId
  pid: number
  startedAt: number
}
export interface AttentionAnswer {
  optionId: string
  name: string
}
export interface AttentionRequest {
  id: string
  allow?: AttentionAnswer
  deny?: AttentionAnswer
  actionKind?: 'execute' | 'edit' | 'review' | 'question'
  diffAdded?: number
  diffRemoved?: number
}
export interface HostActivityRunning {
  sessionId: string
  agentId: string
  title: string
  turnStartedAt: number
  project?: string
  body?: string
  phase?: string
  activityKind?: string
  plan?: { done: number; total: number; current?: string; lastCompleted?: string }
  parentId?: string | null
}
export interface HostActivityRecent {
  sessionId: string
  agentId: string
  title: string
  endedAt: number
  body?: string
  project?: string
  workedMs?: number
  changedFiles?: number
  exitCode?: number
}
export interface HostActivityLimit {
  agentId: string
  label: string
  planLabel?: string
  resetsAt?: number
  pausedSessions?: number
  pausedAt?: number
}
export interface HostActivityWaitingMeta {
  agentId: string
  title: string
  since: number
  project?: string
}
export interface HostActivitySnapshot {
  running: HostActivityRunning[]
  error: HostActivityRecent[]
  ended: HostActivityRecent[]
  limit: HostActivityLimit | null
  waitingMeta: Record<string, HostActivityWaitingMeta>
}
export interface AttentionFront {
  any: boolean
}

export type HostToMain =
  | { type: 'host:market-oauth'; serverId: string; state: string | null }
  | { type: 'host:mcp-install'; callId: number; entries: McpInstallEntry[] }
  | { type: 'host:mcp-backup-key'; callId: number }
  | { type: 'host:ready' }
  | { type: 'host:first-start'; harnesses: HarnessId[] }
  | { type: 'host:agent-processes'; processes: AgentProcess[] }
  | { type: 'host:projects'; paths: string[] }
  | { type: 'host:artifacts-changed' }
  | { type: 'host:sessions-ended'; sessionIds: string[] }
  | { type: 'host:auth-commands'; commands: string[] }
  | {
      type: 'host:attention'
      sessionId: string
      kind: 'permission' | 'turn-ended' | 'error' | 'routine-ended'
      agentId?: AgentId
      changedFiles?: number
      soundScenario?: NotificationSoundScenario
      title: string
      body: string
      allowOnce?: { requestId: string; optionId: string }
      request?: AttentionRequest
      front?: AttentionFront
    }
  | {
      type: 'host:attention'
      kind: 'routine-paused'
      agentId: AgentId
      title: string
      body: string
    }
  | {
      type: 'host:attention'
      kind: 'plan-limit'
      agentId: AgentId
      level: PlanLimitNoticeLevel
      key: string
      usedPercent: number | null
      sessionId?: string
      title: string
      body: string
    }
  | {
      type: 'host:attention'
      kind: 'task-needs-you' | 'task-ended'
      taskId: string
      title: string
      body: string
      sessionId?: string
      front?: AttentionFront
    }
  | { type: 'host:sound'; scenario: NotificationSoundScenario }
  | { type: 'host:badge'; count: number }
  | { type: 'host:waiting'; sessions: Record<string, string[]> }
  | { type: 'host:live-activity'; activity: HostActivitySnapshot }
  | { type: 'host:seen'; sessionId: string }
  | ({ type: 'host:busy-changed' } & BusyCounts)
  | { type: 'host:routines-working'; working: boolean }
  | { type: 'host:bot-work-working'; working: boolean }
  | { type: 'host:busy'; requestId: number; sessions: BusySession[] }
  | { type: 'host:external-mcp-status'; requestId: number; status: ExternalMcpStatus }
  | { type: 'host:update-resume'; requestId: number; sessions: UpdateResumeSession[] }
  | { type: 'host:report'; requestId: number; result: ReportBuildResult }
  | { type: 'host:granted'; requestId: number }
  | { type: 'host:artifact-content'; requestId: number; result: ArtifactContentResult }
  | { type: 'host:artifact-list'; requestId: number; result: ArtifactListResult }
  | { type: 'host:artifact-import'; requestId: number; result: NonNullable<ArtifactImportResult> }
  | { type: 'host:artifact-runtime-answer'; requestId: number; answer: RuntimeAnswer }
  | { type: 'host:artifact-export'; requestId: number; result: ArtifactExportResult }
  | { type: 'host:media-grant'; grant: MediaGrantRecord }
  | { type: 'host:media-revoke'; sessionId: string | null }
  | {
      type: 'host:browser-origin-decide'
      sessionId: string
      requestId: number
      decision: BrowserOriginDecision
    }
  | {
      type: 'host:browser-call'
      callId: number
      sessionId: string
      tool: string
      args: Record<string, unknown>
      projectPath: string
      allowTab?: string
    }
  | { type: 'host:browser-turn-ended'; sessionId: string }
  | { type: 'host:browser-ask-answer'; sessionId: string; outcome: ControlOutcome }
  | { type: 'host:terminal-call'; callId: number; call: TerminalCall }
  | { type: 'host:terminal-turn-ended'; sessionId: string }
  | { type: 'host:trash-call'; callId: number; paths: string[] }
  | { type: 'host:reveal-path'; callId: number; path: string; isDirectory: boolean }
  | { type: 'host:open-browser'; callId: number; url: string }
  | { type: 'host:resolve-proxy'; callId: number; url: string }
  | {
      type: 'host:plugin-secret'
      callId: number
      pluginId: string
      key: string | null
      value: string | null
    }
  | { type: 'host:bot-webhook-secret'; callId: number; entryId: string; value: string | null }
  | {
      type: 'host:bot-channel-secret'
      callId: number
      connectionId: string
      values: Record<string, string> | null
    }
  | { type: 'host:provider-key'; callId: number; providerId: string; value: string | null }
  | { type: 'host:settings-call'; callId: number; call: SettingsCall }
  | { type: 'host:service-port'; port: number | null; externalPort?: number | null }
  | { type: 'host:plugin-host'; run: boolean }
  | { type: 'host:plugin-themes' }
  | {
      type: 'host:decision-render'
      callId: number
      target:
        | { kind: 'html'; html: string; width: number; height: number }
        | { kind: 'artifact'; artifactId: string; version: number; frame: string }
    }
  | {
      type: 'host:plugin-state'
      permissions: Record<string, string[]>
      titles?: Record<string, string>
    }
  | { type: 'host:file-access-probe'; callId: number }
  | {
      type: 'host:file-access-pick-copy'
      callId: number
      sessionId: string
      defaultPath: string
      destDir: string
    }
  | { type: 'host:file-access-copy-protected'; callId: number; sourcePath: string; destDir: string }
  | {
      type: 'host:file-access-reopen'
      callId: number
      sessionId: string
      entryId: string
      paths: string[]
      access: FileAccessMode
      source: 'tool' | 'fallback'
    }
  | { type: 'host:stopped' }

export type MainToTerminalHost =
  | {
      type: 'terminal-host:init'
      platform: Platform
      appVersion: string
      locale: Locale
      settings: TerminalSettings
      proxy?: ProxySettings
      projects: string[]
      authCommands: string[]
    }
  | { type: 'terminal-host:connect'; windowId: number }
  | { type: 'terminal-host:settings'; settings: TerminalSettings }
  | { type: 'terminal-host:proxy'; proxy: ProxySettings }
  | { type: 'terminal-host:locale'; locale: Locale }
  | { type: 'terminal-host:projects'; paths: string[] }
  | { type: 'terminal-host:sessions-ended'; sessionIds: string[] }
  | { type: 'terminal-host:auth-commands'; commands: string[] }
  | { type: 'terminal-host:busy-request'; requestId: number; excludePids?: number[] }
  | { type: 'terminal-host:call'; callId: number; call: TerminalCall }
  | { type: 'terminal-host:turn-ended'; sessionId: string | null }
  | { type: 'terminal-host:shutdown' }

export type TerminalHostToMain =
  | { type: 'terminal-host:ready' }
  | { type: 'terminal-host:busy'; requestId: number; terminals: BusyTerminal[] }
  | { type: 'terminal-host:answer'; callId: number; answer: TerminalCallAnswer }
  | { type: 'terminal-host:handed-back'; sessionId: string; durationMs: number }
  | { type: 'terminal-host:stopped' }
