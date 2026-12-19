import { parseStockMemory, validStockSources, MAX_STOCK_MEMORY } from '@shared/stock-memory'
import type { McpImportChoice } from '@shared/mcp-discovery'
// Hand-written guards for every request on the agent host port. A validator returns a fresh
// params object with only the known fields, or throws `invalid_params` before anything runs.

import { START_MODE_CHARS } from '@shared/agents'
import {
  isPinnedSessionSortMode,
  isSessionSortMode,
  MAX_PINNED_MODELS,
  MAX_PINNED_PROJECT_ORDER,
  MAX_SESSION_ORDER,
  PINNED_NO_PROJECT_KEY,
  THOUGHT_TRANSLATE_MAX_CHARS,
  type AgentInstallMethod,
  type HostMethod,
  type HostParams,
  type PinnedSessionSortMode,
} from '@shared/agent-host'
import { COMMENT_CHARS, THREAD_ID, type CommentAnchor } from '@shared/artifact-comments'
import { artifactPathProblem, isHtmlPath } from '@shared/artifact-files'
import { DOCUMENT_ENTRY } from '@shared/artifact-document-anchors'
import {
  checkedStyle,
  EDIT_TEXT_CHARS,
  SNIPPET_CHARS,
} from '@shared/artifact-runtime/page-messages'
import { ARTIFACT_ID, ARTIFACT_TITLE_CHARS, longer } from '@shared/artifacts'
import { EXPORT_FORMATS, type ArtifactExportFormat } from '@shared/artifact-types'
import { CanvasError, parseCanvasOps, type CanvasOp } from '@shared/canvas-doc'
import { PARAMS_MAX, type ParamValue } from '@shared/artifact-params'
import { parseArtifactPosition } from '@shared/artifact-positions'
import { projectFileProblem } from '@shared/artifact-project-file'
import { officeFileProblem } from '@shared/artifact-office-file'
import {
  BOT_AVATAR_MIME_TYPES,
  BOT_DESCRIPTION_CHARS,
  BOT_MAX_AUTHORIZED_HOSTS,
  BOT_MAX_GRANTS,
  BOT_MAX_TARGETS,
  BOT_NAME_CHARS,
  BOT_ROLE_CHARS,
  BOT_MAX_PRIVATE_EXCEPTIONS,
  BOT_WEBHOOK_AUTH_HEADER_CHARS,
  BOT_WEBHOOK_ID_RE,
  BOT_WEBHOOK_INSTRUCTION_CHARS,
  BOT_WEBHOOK_NAME_CHARS,
  BOT_WEBHOOK_URL_CHARS,
  isBotAuthorizedHost,
  isBotGrant,
  isBotGrantLevel,
  isBotWebhookAuthMode,
  normalizeBotAvatar,
  isBotHandle,
  isBotHostProjectMode,
  isBotSessionRef,
  isBotTargetMode,
  isBotTargetRef,
  isBotUnassignedTargetPolicy,
  normalizeBotChannelConfig,
  BOT_CHANNEL_REPLY_CHARS,
  BOT_CHAT_TITLE_CHARS,
  normalizeBotChannels,
  parseBotChannelProject,
  normalizeBotCreatedBy,
  normalizeBotLimits,
  BOT_SPACE_ADD_MAX_BYTES,
  type BotAvatarMimeType,
  type BotChannelBindingPatch,
  type BotChannelConfig,
  type BotChanges,
  type BotChatStart,
  type BotDraft,
  type BotGrant,
  type BotGrantLevel,
  type BotHostProjectMode,
  type BotTargetAccessDecision,
  type BotWebhookInput,
} from '@shared/bots'
import {
  isStockSessionPhase,
  isValidTradeDate,
  STOCK_SESSION_PHASES,
  type StockSessionDateMeta,
  type StockSessionPhase,
} from '@shared/ashare-stocks'
import { isBotDeliveryAction, parseBotDelivery } from '@shared/bot-delivery'
import { type BrowserOriginDecision } from '@shared/browser'
import {
  isBotChannelReplyLength,
  isBotChannelReplySend,
  parseBotChannelKey,
} from '@shared/plugin-bot-channels'
import { isControlOutcome, isSurfaceAccessDecision } from '@shared/control'
import { FILE_READ_LIMIT, fileReadLimit } from '@shared/files'
import {
  FOLDER_NAME_MAX_CHARS,
  folderNameErrorMessage,
  validateFolderName,
} from '@shared/folder-name'
import { GENUI_KEY_PATTERN, GENUI_LIMITS, validateGenUiState } from '@shared/genui'
import { DECISION_LIMITS } from '@shared/decision'
import type { TurnUndoFileDigest } from '@shared/turn-undo'
import {
  isMemoryScope,
  MEMORY_BODY_CHARS,
  MEMORY_DESCRIPTION_CHARS,
  MEMORY_ID,
  MEMORY_TITLE_CHARS,
  type MemoryDraft,
  type MemoryScope,
} from '@shared/memory'
import {
  catalogSkillId,
  SKILL_NAME,
  skillRepositoryId,
  type ExternalSkillConflictStrategy,
  type SkillSource,
} from '@shared/marketplace'
import { MAX_TOOLS_OFF } from '@shared/mcp-insight'
import { isTerminalTarget, type McpTerminalTarget } from '@shared/mcp-terminal'
import { isWorkflowPermissionMode, type WorkflowPermissionMode } from '@shared/permission-modes'
import { LISTING_ID } from '@shared/local-metadata'
import type { Platform } from '@shared/platform'
import {
  MAX_WORKFLOW_STEPS,
  PICK_REASON_CHARS,
  WORKFLOW_FILE_BYTES,
  WORKFLOW_ID_CHARS,
  TASK_NOTE_CHARS,
  TASK_TEXT_CHARS,
  TASK_TITLE_CHARS,
  isPace,
  isStepPick,
  type StepPick,
  type TaskStepModelPolicy,
} from '@shared/workflow'
import type { ClockRequest, ClockZone } from '@shared/usage'
import {
  isPermissionScope,
  isSchedule,
  isTimeLimit,
  isKeptRunSessions,
  DEFAULT_KEPT_RUN_SESSIONS,
  ROUTINE_ID,
  ROUTINE_NAME_CHARS,
  ROUTINE_OPTION_CHARS,
  ROUTINE_OPTION_LIMIT,
  ROUTINE_PATH_CHARS,
  ROUTINE_READ_ROOTS_LIMIT,
  PROMPT_CHARS,
  type RoutineChanges,
  type RoutineDraft,
  type RoutineOption,
} from '@shared/routines'
import { ATTACHMENT_BYTES, ATTACHMENT_LIMIT, PROMPT_BYTES, THUMB_CHARS } from '@shared/attachments'
import type { RemoteStarterRef } from '@shared/host-dispatch'
import {
  QUEUED_COMMENTS_TEXT,
  isAgentId,
  isQueuedComments,
  parseFromSession,
  type AgentId,
  type ContentRef,
  type FormValues,
  type FromSession,
  type QuestionAnswer,
  type UserContent,
} from '@shared/thread'
import { FORM_FIELDS, FORM_KEY_CHARS } from './elicitation'
import { invalidParams } from './errors'
import { t } from './i18n'
import { bundleToken } from './marketplace/bundles'
import { TASK_ID } from './workflow/model'
import { isCompletablePath } from './path-completion'
import { isAbsolutePath } from './paths'
import {
  PLUGIN_ID,
  PLUGIN_SECRET_BYTES,
  PLUGIN_SETTING_CHARS,
  PLUGIN_SETTING_KEY,
  PLUGIN_TOKEN,
  type PluginSource,
} from '@shared/plugins'
import {
  PLUGIN_CHANNEL_ID,
  PLUGIN_NOTICE_KINDS,
  isPluginNoticeKind,
  type PluginNoticeKind,
} from '@shared/plugin-channels'
import {
  PLUGIN_ACTION_ID,
  PLUGIN_VIEW_ID,
  PLUGIN_VIEW_LIMITS,
  type PluginFormValues,
  type PluginViewParams,
} from '@shared/plugin-views'
import { PLUGIN_REF_ID, PLUGIN_REF_LIMITS } from '@shared/plugin-refs'
import {
  parseFormValues,
  parseParams as parseViewParams,
  ViewDataError,
} from './plugin-runtime/view-data'
import { validateProjectIcon, type ProjectIcon } from '@shared/project-icon'
import { validateProjectScripts, type ProjectScript } from '@shared/project-scripts'
import { MAX_PROJECT_FOLDERS, PROJECT_NAME_MAX } from './projects'
import { TITLE_CHARS } from './session-tools'
import { SHEET_LIMITS, type SheetResults } from '@shared/artifact-sheet'
import {
  validateApiKeyValue,
  validateProviderCreate,
  validateProviderId,
  validateProviderSyncApply,
  validateProviderTest,
  validateProviderUpdate,
} from './providers/validate'
import {
  validateAgentProviderAgentParam,
  validateAgentProviderDisconnect,
  validateAgentProviderImport,
  validateAgentProviderSetDefault,
  validateAgentProvidersSetSelected,
  validateAgentProviderUpdateBinding,
  validateOptionalSessionProvider,
  validateProvidersDiscover,
} from './providers/agent-validate'

function stockMemory(raw: unknown) {
  const memory = parseStockMemory(raw)
  if (!memory) throw invalidParams('Invalid stock memory')
  return memory
}
const ID_CHARS = 256
const ACP_ID_CHARS = 1_024
const TURN_UNDO_TOOL_LIMIT = 500
const TURN_UNDO_DIGEST_LIMIT = 1_000
const TURN_UNDO_PATH_CHARS = 4_096
const SHA256_HEX = /^[0-9a-f]{64}$/
// Windows extended-length paths go up to 32,767 characters.
const PATH_CHARS = 32_767
const TEXT_CHARS = 4_096
// A remote Bot work session's delivery note: the role file and a few lines around it.
const BOT_CONTEXT_CHARS = 24_000
// A terminal tab's name as a message carries it: its process title or the name the user gave.
const TERMINAL_NAME_CHARS = 256
// A side question and the passage it quotes, which a hidden session gets with carried context.
const SIDE_QUESTION_CHARS = 32_000
const SIDE_QUOTE_CHARS = 16_000
const URL_CHARS = 2_048
const PROMPT_ITEMS = 1_000
// Sessions with a draft, which the one-time removal keeps.
const KEPT_SESSIONS = 10_000
// Sessions one archive or delete may take at once, as a selection in the sidebar can.
const STAKED_SESSIONS = 10_000
// The panes a split view shows at most, which a window reports as in front.
const SHOWN_SESSIONS = 9
// The Marketplace's search, which the registry matches against server names.
const MARKET_QUERY_MIN = 3
const MARKET_QUERY_MAX = 100
// What a search of the conversations takes: a few words.
const SEARCH_QUERY_CHARS = 200
// What a bundle's install form sends for its arguments: values by user_config key.
const BUNDLE_VALUES = 64
const BUNDLE_KEY = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/
const BUNDLE_VALUE_CHARS = 16_384
// Attachments the drafts name, checked once at launch.
const HELD_ATTACHMENTS = 100_000
const INSTALL_METHODS: ReadonlySet<unknown> = new Set<AgentInstallMethod['id']>([
  'archive',
  'brew',
  'script',
  'winget',
  'npm',
])

type Fields = Record<string, unknown>

// A request's byte ranges; a request holds a few dozen lines at most.
const RAW_HANDLE_CHARS = 16_384

function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fields(params: unknown): Fields {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) {
    throw invalidParams('params must be an object')
  }
  return params as Fields
}

function none(params: unknown): void {
  if (params === undefined || params === null) return
  if (Object.keys(fields(params)).length > 0) throw invalidParams('This method takes no params')
}

function string(o: Fields, key: string, max: number): string {
  const value = o[key]
  if (typeof value !== 'string') throw invalidParams(`${key} must be a string`)
  if (value.length === 0) throw invalidParams(t('validate.empty', { key }))
  if (value.length > max) throw invalidParams(t('validate.tooLong', { key, max }))
  return value
}

function optionalString(o: Fields, key: string, max: number): string | undefined {
  return o[key] === undefined ? undefined : string(o, key, max)
}

function botChannelKeyField(o: Fields): string {
  const channelKey = string(o, 'channelKey', 160)
  if (!parseBotChannelKey(channelKey)) {
    throw invalidParams('channelKey must be a plugin Bot channel key')
  }
  return channelKey
}

/** Optional usage drill-down filter: allows '' (unknown model / no project), rejects NUL. */
function optionalUsageFilterValue(o: Fields, key: string, max: number): string | undefined {
  const value = o[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw invalidParams(`${key} must be a string`)
  if (value.length > max) throw invalidParams(t('validate.tooLong', { key, max }))
  if (value.includes('\0')) throw invalidParams(`${key} must not contain a NUL character`)
  return value
}

const LANGUAGE_TAG = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/

function languageTag(o: Fields): string {
  const value = string(o, 'language', 35)
  if (!LANGUAGE_TAG.test(value)) throw invalidParams('language must be a language tag')
  return value
}

function optionalLanguageTag(o: Fields): string | undefined {
  return o.language === undefined ? undefined : languageTag(o)
}

function agentId(o: Fields, key = 'agentId'): AgentId {
  const value = string(o, key, ID_CHARS)
  if (!isAgentId(value)) throw invalidParams(t('agent.unknown', { agent: value }))
  return value
}

function nonNegInt(o: Fields, key: string): number {
  const value = o[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw invalidParams(`${key} must be a non-negative integer`)
  }
  return value
}

function terminalTarget(o: Fields): McpTerminalTarget {
  const value = string(o, 'target', ID_CHARS)
  if (!isTerminalTarget(value)) throw invalidParams('target is not an agent or an app')
  return value
}

const CONFIG_VALUES = 64

/** Config values by option id, as `sessions.setConfigOption` takes them one at a time. */
function configValues(value: unknown): Record<string, string | boolean> {
  const o = fields(value)
  const entries = Object.entries(o)
  if (entries.length > CONFIG_VALUES)
    throw invalidParams(`options holds more than ${CONFIG_VALUES}`)
  const values: Record<string, string | boolean> = {}
  for (const [id, v] of entries) {
    if (id.length === 0 || id.length > ID_CHARS) throw invalidParams('An option id is too long')
    if (
      typeof v === 'boolean' ||
      (typeof v === 'string' && v.length > 0 && v.length <= TEXT_CHARS)
    ) {
      values[id] = v
    } else {
      throw invalidParams(`options.${id} must be 1 to ${TEXT_CHARS} characters or a boolean`)
    }
  }
  return values
}

// An ask holds a few questions; Codex's schema sets no bound, so this is generous.
const ASK_QUESTIONS = 20
const ASK_CHOICES = 100
const ANSWER_CHARS = 10_000

/** The answers to an ask's questions; their fit to the questions is checked where those are known. */
function questionAnswers(value: unknown): QuestionAnswer[] {
  if (!Array.isArray(value) || value.length > ASK_QUESTIONS) {
    throw invalidParams(`answers must be an array of at most ${ASK_QUESTIONS} answers`)
  }
  return value.map((item: unknown, index) => {
    const at = `answers[${index}]`
    const o = fields(item)
    const { choices, text } = o
    if (!Array.isArray(choices) || choices.length > ASK_CHOICES) {
      throw invalidParams(`${at}.choices must be an array of at most ${ASK_CHOICES} choices`)
    }
    if (text !== undefined && (typeof text !== 'string' || text.length > ANSWER_CHARS)) {
      throw invalidParams(`${at}.text must be a string of at most ${ANSWER_CHARS} characters`)
    }
    return {
      question: position(o, 'question'),
      choices: choices.map((choice: unknown) => position({ choice }, 'choice')),
      ...(text === undefined ? {} : { text }),
    }
  })
}

const NOTE_CHARS = 4_000
const FORM_TEXT_CHARS = 10_000
const FORM_LIST_ITEMS = 100
const FORM_LIST_ITEM_CHARS = 1_000

/** A note sent with an option, such as what to change in a plan; empty means none. */
function noteText(value: unknown): string {
  if (typeof value !== 'string' || value.length > NOTE_CHARS) {
    throw invalidParams(`note must be a string of at most ${NOTE_CHARS} characters`)
  }
  return value
}

/** A form's values by field key; their fit to the form is checked where the form is known. */
function formValues(value: unknown): FormValues {
  if (!isRecord(value)) throw invalidParams('values must be an object')
  const entries = Object.entries(value)
  if (entries.length > FORM_FIELDS) {
    throw invalidParams(`values holds more than ${FORM_FIELDS} fields`)
  }
  return Object.fromEntries(
    entries.map(([key, v]): [string, FormValues[string]] => {
      if (key.length === 0 || key.length > FORM_KEY_CHARS) {
        throw invalidParams(`A field key must be 1 to ${FORM_KEY_CHARS} characters`)
      }
      const at = `values.${key}`
      if (typeof v === 'string') {
        if (v.length > FORM_TEXT_CHARS) {
          throw invalidParams(`${at} is longer than ${FORM_TEXT_CHARS} characters`)
        }
        return [key, v]
      }
      if (typeof v === 'boolean') return [key, v]
      if (typeof v === 'number') {
        if (!Number.isFinite(v)) throw invalidParams(`${at} must be a finite number`)
        return [key, v]
      }
      if (
        Array.isArray(v) &&
        v.length <= FORM_LIST_ITEMS &&
        v.every((item) => typeof item === 'string' && item.length <= FORM_LIST_ITEM_CHARS)
      ) {
        return [key, [...(v as string[])]]
      }
      throw invalidParams(
        `${at} must be text, a number, true or false, or a list of at most ${FORM_LIST_ITEMS} texts of at most ${FORM_LIST_ITEM_CHARS} characters`,
      )
    }),
  )
}

function absolutePath(o: Fields, key: string, platform: Platform): string {
  const value = string(o, key, PATH_CHARS)
  if (value.includes('\0')) throw invalidParams(`${key} contains a NUL character`)
  if (!isAbsolutePath(value, platform)) throw invalidParams(`${key} must be an absolute path`)
  return value
}

function hostFsPath(o: Fields, key: string, platform: Platform): string {
  const value = string(o, key, PATH_CHARS).trim()
  if (value.length === 0) throw invalidParams(`${key} must be a non-empty path`)
  if (value.includes('\0')) throw invalidParams(`${key} contains a NUL character`)
  if (value === '~' || value.startsWith('~/') || value.startsWith('~\\')) return value
  if (!isAbsolutePath(value, platform))
    throw invalidParams(`${key} must be an absolute path or ~/...`)
  return value
}

function hostFsPaths(o: Fields, key: string, platform: Platform): string[] {
  const value = o[key]
  if (!Array.isArray(value) || value.length === 0 || value.length > FILE_OPERATION_PATHS) {
    throw invalidParams(`${key} must be a list of 1 to ${FILE_OPERATION_PATHS} paths`)
  }
  return value.map((_, index) => hostFsPath(value as unknown as Fields, String(index), platform))
}

function relativePath(o: Fields, key: string, platform: Platform): string {
  const value = string(o, key, PATH_CHARS)
  if (value.includes('\0')) throw invalidParams(`${key} contains a NUL character`)
  if (isAbsolutePath(value, platform) || value.startsWith('/') || value.startsWith('\\')) {
    throw invalidParams(`${key} must be a relative path`)
  }
  return value
}

// The rows a file operation takes at once, as many as a selection in the tree may hold.
const FILE_OPERATION_PATHS = 10_000

function relativePaths(o: Fields, key: string, platform: Platform): string[] {
  const value = o[key]
  if (!Array.isArray(value) || value.length === 0 || value.length > FILE_OPERATION_PATHS) {
    throw invalidParams(`${key} must be a list of 1 to ${FILE_OPERATION_PATHS} paths`)
  }
  return value.map((_, index) => relativePath(value as unknown as Fields, String(index), platform))
}

/** A folder of the project, relative to it; '' is the project's own. */
function relativeFolder(o: Fields, key: string, platform: Platform): string {
  return o[key] === '' ? '' : relativePath(o, key, platform)
}

/** 校验 Bot 专属工作域的相对路径：禁止 NUL、绝对路径以及任何 `..` 穿越段。 */
function botWorkspacePath(o: Fields, key: string, platform: Platform): string {
  const value = relativePath(o, key, platform)
  if (value.split(/[\\/]/).includes('..')) {
    throw invalidParams(`${key} must stay inside Bot workspace`)
  }
  return value
}

/** 可选的 Bot 专属工作域相对路径（省略或空字符串表示工作域根目录）。 */
function optionalBotWorkspacePath(o: Fields, key: string, platform: Platform): string | undefined {
  if (o[key] === undefined || o[key] === '') return undefined
  return botWorkspacePath(o, key, platform)
}

// An agent's pinned models, each a value its model option takes, in their order.
function modelValues(o: Fields, key: string): string[] {
  const value = o[key]
  if (!Array.isArray(value) || value.length > MAX_PINNED_MODELS) {
    throw invalidParams(`${key} must be an array of at most ${MAX_PINNED_MODELS} models`)
  }
  const models = value.map((model: unknown, index) => {
    const at = `${key}[${index}]`
    return string({ [at]: model }, at, TEXT_CHARS)
  })
  if (new Set(models).size !== models.length) throw invalidParams(`${key} names a model twice`)
  return models
}

const WORKFLOW_ID = /^[a-z0-9][a-z0-9-]{0,63}$/
const WORKFLOW_HASH = /^[0-9a-f]{64}$/

function workflowId(o: Fields): string {
  const value = string(o, 'workflowId', WORKFLOW_ID_CHARS)
  if (!WORKFLOW_ID.test(value)) throw invalidParams('workflowId is not a workflow id')
  return value
}

function taskId(o: Fields): string {
  const value = string(o, 'taskId', 20)
  if (!TASK_ID.test(value)) throw invalidParams('taskId is not a task id')
  return value
}

function stepId(o: Fields): string {
  return string(o, 'stepId', 64)
}

function optionalNote(o: Fields, key: string, max: number): string | undefined {
  const value = o[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw invalidParams(`${key} must be a string`)
  if (value.length > max) throw invalidParams(`${key} is longer than ${max} characters`)
  return value
}

function stepPickOf(value: unknown): StepPick | null {
  if (value === null) return null
  if (!isStepPick(value))
    throw invalidParams('pick must name an agent, a model or null and an effort or null')
  const host = typeof value.host === 'string' ? value.host.trim() || null : value.host
  const project = typeof value.project === 'string' ? value.project.trim() || null : value.project
  return {
    agentId: value.agentId,
    model: value.model,
    effort: value.effort,
    ...(host !== undefined ? { host } : {}),
    ...(project !== undefined ? { project } : {}),
  }
}

function stepPicks(value: unknown): Record<string, StepPick> {
  const o = fields(value)
  const entries = Object.entries(o)
  if (entries.length > MAX_WORKFLOW_STEPS)
    throw invalidParams(`pins holds more than ${MAX_WORKFLOW_STEPS}`)
  const out: Record<string, StepPick> = {}
  for (const [key, pick] of entries) {
    if (key.length > 64) throw invalidParams('A pin names a step id that is too long')
    const checked = stepPickOf(pick)
    if (checked) out[key] = checked
  }
  return out
}

function optionalWorkflowPermissionMode(o: Fields): WorkflowPermissionMode | 'inherit' | undefined {
  const value = o.permissionMode
  if (value === undefined) return undefined
  if (value === 'inherit' || isWorkflowPermissionMode(value)) return value
  throw invalidParams('permissionMode must be inherit, ask, accept-edits, auto or full-access')
}

function optionalTaskStepModelPolicy(o: Fields): TaskStepModelPolicy | undefined {
  const value = o.stepModel
  if (value === undefined) return undefined
  const policy = fields(value)
  if (policy.mode === 'auto') return { mode: 'auto' }
  if (policy.mode === 'locked') {
    const pick = stepPickOf(policy.pick)
    if (!pick) throw invalidParams('stepModel.pick must name an agent, model and effort')
    if (pick.model !== null && pick.model.trim() === '') {
      throw invalidParams('stepModel.pick.model must not be empty')
    }
    return {
      mode: 'locked',
      pick: {
        ...pick,
        model: pick.model !== null ? pick.model.trim() : null,
        effort: pick.effort !== null ? pick.effort.trim() || null : null,
      },
    }
  }
  throw invalidParams('stepModel must be { mode: "auto" } or { mode: "locked", pick }')
}

function taskStart(value: unknown, platform: Platform): HostParams<'tasks.start'> {
  const o = fields(value)
  const pace = o.pace === undefined ? 'balanced' : o.pace
  if (!isPace(pace)) throw invalidParams('pace must be quick, balanced or thorough')
  const title = optionalString(o, 'title', TASK_TITLE_CHARS)
  const paceReason = optionalNote(o, 'paceReason', PICK_REASON_CHARS)
  const from = o.from === undefined ? undefined : { sessionId: sessionId(fields(o.from)) }
  const permissionMode = optionalWorkflowPermissionMode(o)
  const stepModel = optionalTaskStepModelPolicy(o)
  const language = optionalLanguageTag(o)
  const autoAgent = optionalFlag(o, 'autoAgent')
  const ignorePlanLimits = optionalFlag(o, 'ignorePlanLimits')
  return {
    projectPath: absolutePath(o, 'projectPath', platform),
    workflowId: workflowId(o),
    text: string(o, 'text', TASK_TEXT_CHARS),
    ...(title === undefined ? {} : { title }),
    pace,
    ...(paceReason === undefined ? {} : { paceReason }),
    agentId: agentId(o),
    ...(autoAgent === undefined ? {} : { autoAgent }),
    options: configValues(o.options ?? {}),
    ...(permissionMode === undefined ? {} : { permissionMode }),
    ...(stepModel === undefined ? {} : { stepModel }),
    ...(ignorePlanLimits === undefined ? {} : { ignorePlanLimits }),
    ...(o.pins === undefined ? {} : { pins: stepPicks(o.pins) }),
    ...(from ? { from } : {}),
    ...(language === undefined ? {} : { language }),
  }
}

const SUGGESTION_ID = /^wfs-[a-z2-7]{12}$/
const SUGGESTION_ANSWERS: ReadonlySet<unknown> = new Set([
  'start',
  'decline',
  'another',
  'reconsider',
  'save',
  'not_save',
])

function suggestionId(o: Fields): string {
  const id = string(o, 'id', 16)
  if (!SUGGESTION_ID.test(id)) throw invalidParams('id must name a workflow card')
  return id
}

function answerSuggestion(value: unknown): HostParams<'workflows.answerSuggestion'> {
  const o = fields(value)
  if (!SUGGESTION_ANSWERS.has(o.answer)) {
    throw invalidParams('answer must be start, decline, another, reconsider, save or not_save')
  }
  const permissionMode = optionalWorkflowPermissionMode(o)
  const stepModel = optionalTaskStepModelPolicy(o)
  const language = optionalLanguageTag(o)
  return {
    id: suggestionId(o),
    answer: o.answer as HostParams<'workflows.answerSuggestion'>['answer'],
    ...(o.agentId === undefined ? {} : { agentId: agentId(o) }),
    ...(o.options === undefined ? {} : { options: configValues(o.options) }),
    ...(permissionMode === undefined ? {} : { permissionMode }),
    ...(stepModel === undefined ? {} : { stepModel }),
    ...(language === undefined ? {} : { language }),
  }
}

function workflowAddSource(value: unknown): HostParams<'workflows.add'> {
  const o = fields(value)
  if (o.kind === 'url') return { kind: 'url', url: string(o, 'url', URL_CHARS) }
  if (o.kind === 'file') {
    return {
      kind: 'file',
      name: string(o, 'name', 255),
      text: string(o, 'text', WORKFLOW_FILE_BYTES),
    }
  }
  throw invalidParams('kind must be url or file')
}

function workflowSave(value: unknown): HostParams<'workflows.save'> {
  const o = fields(value)
  const approve = optionalFlag(o, 'approve')
  return {
    ...(o.workflowId === undefined ? {} : { workflowId: workflowId(o) }),
    text: string(o, 'text', WORKFLOW_FILE_BYTES),
    ...(approve === undefined ? {} : { approve }),
  }
}

function workflowSettingsChange(value: unknown): HostParams<'workflows.setSettings'> {
  const o = fields(value)
  const suggest = optionalFlag(o, 'suggest')
  let autoPick: Partial<Record<AgentId, boolean | null>> | undefined
  if (o.autoPick !== undefined) {
    const entries = Object.entries(fields(o.autoPick))
    if (entries.length > 64) throw invalidParams('autoPick names too many agents')
    autoPick = {}
    for (const [id, allowed] of entries) {
      if (!isAgentId(id)) throw invalidParams(t('agent.unknown', { agent: id }))
      if (allowed !== null && typeof allowed !== 'boolean') {
        throw invalidParams('autoPick values must be true, false or null')
      }
      autoPick[id] = allowed
    }
  }
  return { ...(suggest === undefined ? {} : { suggest }), ...(autoPick ? { autoPick } : {}) }
}

function position(o: Fields, key: string): number {
  const value = o[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw invalidParams(`${key} must be a position, a whole number from 0`)
  }
  return value
}

function time(o: Fields, key: string): number {
  const value = o[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw invalidParams(`${key} must be a time in ms, a whole number from 0`)
  }
  return value
}

// Fifty years of days, past any history an agent keeps.
const USAGE_DAYS = 18_263

function dayStarts(o: Fields): number[] {
  const value = o.dayStarts
  if (!Array.isArray(value) || value.length > USAGE_DAYS + 1) {
    throw invalidParams(`dayStarts must be an array of at most ${USAGE_DAYS + 1} times`)
  }
  const days = value.map((day: unknown, index) => {
    if (typeof day !== 'number' || !Number.isSafeInteger(day) || day < 0) {
      throw invalidParams(`dayStarts[${index}] must be a time in ms`)
    }
    return day
  })
  if (days.some((day, index) => index > 0 && day <= days[index - 1]!)) {
    throw invalidParams('dayStarts must ascend')
  }
  return days
}

function range(o: Fields): { from: number; to: number } {
  const from = time(o, 'from')
  const to = time(o, 'to')
  if (to < from) throw invalidParams('to must not be before from')
  return { from, to }
}

// Two changes of the clocks a year over fifty years, with room to spare.
const CLOCK_ZONES = 256
// UTC offsets run from -12:00 to +14:00, in quarter hours.
const QUARTER_MS = 900_000
const OFFSET_MIN = -720
const OFFSET_MAX = 840

function clock(value: unknown): ClockRequest {
  const o = fields(value)
  const { from, to } = range(o)
  if (!Array.isArray(o.zones) || o.zones.length === 0 || o.zones.length > CLOCK_ZONES) {
    throw invalidParams(`clock.zones must be a list of 1 to ${CLOCK_ZONES} zones`)
  }
  const zones = o.zones.map((zone: unknown, index): ClockZone => {
    const z = fields(zone)
    const start = time(z, 'from')
    if (start % QUARTER_MS !== 0) {
      throw invalidParams(`clock.zones[${index}].from must begin a quarter hour`)
    }
    const offset = z.offset
    if (
      typeof offset !== 'number' ||
      !Number.isInteger(offset) ||
      offset % 15 !== 0 ||
      offset < OFFSET_MIN ||
      offset > OFFSET_MAX
    ) {
      throw invalidParams(
        `clock.zones[${index}].offset must be quarter hours from ${OFFSET_MIN} to ${OFFSET_MAX} minutes`,
      )
    }
    return { from: start, offset }
  })
  if (zones.some((zone, index) => index > 0 && zone.from <= zones[index - 1]!.from)) {
    throw invalidParams('clock.zones must ascend')
  }
  if (zones[0]!.from > from) throw invalidParams('clock.zones must start at or before clock.from')
  return { from, to, zones }
}

function routineId(o: Fields, key = 'routineId'): string {
  const value = string(o, key, ID_CHARS)
  if (!ROUTINE_ID.test(value)) throw invalidParams(`${key} is not a routine id`)
  return value
}

/** A routine's option values, by id. */
function routineOptions(value: unknown): RoutineOption[] {
  if (!Array.isArray(value) || value.length > ROUTINE_OPTION_LIMIT) {
    throw invalidParams(`options must be a list of at most ${ROUTINE_OPTION_LIMIT}`)
  }
  return value.map((item: unknown, index) => {
    if (!isRecord(item)) throw invalidParams(`options[${index}] must be an object`)
    const option = fields(item)
    const id = string(option, 'id', ROUTINE_OPTION_CHARS)
    const v = option.value
    if (!(typeof v === 'boolean' || (typeof v === 'string' && v.length <= ROUTINE_OPTION_CHARS))) {
      throw invalidParams(
        `options[${index}].value must be a boolean or at most ${ROUTINE_OPTION_CHARS} characters`,
      )
    }
    return { id, value: v }
  })
}

function routineTrigger(value: unknown): {
  kind: 'schedule'
  schedule: import('@shared/routines').Schedule
} {
  if (!isRecord(value) || value.kind !== 'schedule' || !isSchedule(value.schedule)) {
    throw invalidParams('trigger must be a schedule')
  }
  return { kind: 'schedule', schedule: value.schedule }
}

function routineScope(value: unknown): import('@shared/routines').PermissionScope {
  if (!isPermissionScope(value)) throw invalidParams('scope must be a permission scope')
  return value
}

function routineTimeLimit(value: unknown): import('@shared/routines').TimeLimitMinutes {
  if (!isTimeLimit(value)) throw invalidParams('timeLimitMinutes is not a time limit')
  return value
}

function routineKeptRunSessions(value: unknown): import('@shared/routines').KeptRunSessions {
  if (!isKeptRunSessions(value)) throw invalidParams('keptRunSessions is not one of the choices')
  return value
}

function routineProjectPath(o: Fields, platform: Platform): string | null {
  return o.projectPath === null ? null : absolutePath(o, 'projectPath', platform)
}

/** 校验定时任务的额外可读文件夹列表（必须为合法的本机绝对路径数组，且不超过上限）。 */
function routineReadRoots(value: unknown, platform: Platform): string[] {
  if (!Array.isArray(value)) throw invalidParams('readRoots must be a list of folder paths')
  if (value.length > ROUTINE_READ_ROOTS_LIMIT) {
    throw invalidParams(`readRoots may have at most ${ROUTINE_READ_ROOTS_LIMIT} folders`)
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.length === 0 || item.length > ROUTINE_PATH_CHARS) {
      throw invalidParams(`readRoots[${index}] must be a non-empty folder path`)
    }
    if (item.includes('\0')) throw invalidParams(`readRoots[${index}] contains a NUL character`)
    if (!isAbsolutePath(item, platform)) {
      throw invalidParams(`readRoots[${index}] must be an absolute path`)
    }
    return item
  })
}

function routineDraft(value: unknown, platform: Platform): RoutineDraft {
  const o = fields(value)
  const name = o.name === undefined ? '' : o.name
  if (typeof name !== 'string' || name.length > ROUTINE_NAME_CHARS) {
    throw invalidParams(t('validate.routineName', { max: ROUTINE_NAME_CHARS }))
  }
  if (typeof o.prompt !== 'string' || o.prompt.trim() === '' || o.prompt.length > PROMPT_CHARS) {
    throw invalidParams(t('validate.routinePrompt', { max: PROMPT_CHARS }))
  }
  let permissionMode: WorkflowPermissionMode | null | undefined
  if (o.permissionMode !== undefined) {
    if (o.permissionMode === null) {
      permissionMode = null
    } else if (isWorkflowPermissionMode(o.permissionMode)) {
      permissionMode = o.permissionMode
    } else {
      throw invalidParams('permissionMode must be ask, accept-edits, auto, full-access or null')
    }
  }
  const allowSubsessions = optionalFlag(o, 'allowSubsessions')
  const readRoots = o.readRoots === undefined ? undefined : routineReadRoots(o.readRoots, platform)
  return {
    name,
    prompt: o.prompt,
    agentId: agentId(o),
    projectPath: routineProjectPath(o, platform),
    ...(readRoots === undefined ? {} : { readRoots }),
    ...(o.botId === undefined
      ? {}
      : {
          botId: o.botId === null || o.botId === '' ? null : string(o, 'botId', ID_CHARS),
        }),
    options: routineOptions(o.options),
    trigger: routineTrigger(o.trigger),
    scope: routineScope(o.scope),
    ...(permissionMode === undefined ? {} : { permissionMode }),
    ...(allowSubsessions === undefined ? {} : { allowSubsessions }),
    timeLimitMinutes: routineTimeLimit(o.timeLimitMinutes),
    // Clients older than the setting send none.
    keptRunSessions:
      o.keptRunSessions === undefined
        ? DEFAULT_KEPT_RUN_SESSIONS
        : routineKeptRunSessions(o.keptRunSessions),
  }
}

/** The fields of a draft an update may change, each only when named. */
function routineChanges(value: unknown, platform: Platform): RoutineChanges {
  const o = fields(value)
  const known = new Set([
    'name',
    'prompt',
    'agentId',
    'projectPath',
    'readRoots',
    'botId',
    'options',
    'trigger',
    'scope',
    'permissionMode',
    'allowSubsessions',
    'timeLimitMinutes',
    'keptRunSessions',
    'enabled',
  ])
  for (const key of Object.keys(o)) {
    if (!known.has(key)) throw invalidParams(`Unknown change "${key}"`)
  }
  const changes: RoutineChanges = {}
  if (o.name !== undefined) {
    if (typeof o.name !== 'string' || o.name.length > ROUTINE_NAME_CHARS) {
      throw invalidParams(t('validate.routineName', { max: ROUTINE_NAME_CHARS }))
    }
    changes.name = o.name
  }
  if (o.prompt !== undefined) {
    if (typeof o.prompt !== 'string' || o.prompt.trim() === '' || o.prompt.length > PROMPT_CHARS) {
      throw invalidParams(t('validate.routinePrompt', { max: PROMPT_CHARS }))
    }
    changes.prompt = o.prompt
  }
  if (o.agentId !== undefined) changes.agentId = agentId(o)
  if (o.projectPath !== undefined) changes.projectPath = routineProjectPath(o, platform)
  if (o.readRoots !== undefined) changes.readRoots = routineReadRoots(o.readRoots, platform)
  if (o.botId !== undefined) {
    changes.botId = o.botId === null || o.botId === '' ? null : string(o, 'botId', ID_CHARS)
  }
  if (o.options !== undefined) changes.options = routineOptions(o.options)
  if (o.trigger !== undefined) changes.trigger = routineTrigger(o.trigger)
  if (o.scope !== undefined) changes.scope = routineScope(o.scope)
  if (o.permissionMode !== undefined) {
    if (o.permissionMode === null) {
      changes.permissionMode = null
    } else if (isWorkflowPermissionMode(o.permissionMode)) {
      changes.permissionMode = o.permissionMode
    } else {
      throw invalidParams('permissionMode must be ask, accept-edits, auto, full-access or null')
    }
  }
  if (o.allowSubsessions !== undefined) {
    changes.allowSubsessions = flag(o, 'allowSubsessions')
  }
  if (o.timeLimitMinutes !== undefined)
    changes.timeLimitMinutes = routineTimeLimit(o.timeLimitMinutes)
  if (o.keptRunSessions !== undefined)
    changes.keptRunSessions = routineKeptRunSessions(o.keptRunSessions)
  if (o.enabled !== undefined) changes.enabled = flag(o, 'enabled')
  return changes
}

/** Validates an optional string field with a maximum length. */
function boundedText(o: Fields, key: string, max: number): string {
  const value = o[key]
  if (typeof value !== 'string' || value.length > max) {
    throw invalidParams(`${key} must be a string of at most ${max} characters`)
  }
  return value
}

function webhookId(o: Fields): string {
  const value = string(o, 'webhookId', 64)
  if (!BOT_WEBHOOK_ID_RE.test(value)) throw invalidParams('webhookId must name a webhook entry')
  return value
}

/** Highest grant level an external entry (webhook or channel) may reach. */
function externalMaxLevel(value: unknown): Exclude<BotGrantLevel, 'full'> {
  if (value !== 'read' && value !== 'write' && value !== 'commands') {
    throw invalidParams('maxLevel must be read, write or commands')
  }
  return value
}

/** A webhook entry's fields; `partial` lets each be left out, as a change does. */
function botWebhookInput(raw: unknown, partial: boolean): Partial<BotWebhookInput> {
  const o = fields(raw)
  const out: Partial<BotWebhookInput> = {}
  if (!partial || o.name !== undefined) out.name = string(o, 'name', BOT_WEBHOOK_NAME_CHARS)
  if (!partial || o.instruction !== undefined) {
    out.instruction = string(o, 'instruction', BOT_WEBHOOK_INSTRUCTION_CHARS)
  }
  if (o.maxLevel !== undefined) out.maxLevel = externalMaxLevel(o.maxLevel)
  if (o.callbackUrl !== undefined) {
    out.callbackUrl =
      o.callbackUrl === null ? null : boundedText(o, 'callbackUrl', BOT_WEBHOOK_URL_CHARS)
  }
  if (o.enabled !== undefined) out.enabled = flag(o, 'enabled')
  if (o.authMode !== undefined) {
    if (!isBotWebhookAuthMode(o.authMode)) {
      throw invalidParams('authMode must be signature, token or none')
    }
    out.authMode = o.authMode
  }
  if (o.authHeader !== undefined) {
    out.authHeader =
      o.authHeader === null ? null : boundedText(o, 'authHeader', BOT_WEBHOOK_AUTH_HEADER_CHARS)
  }
  if (o.project !== undefined) {
    if (o.project === null) {
      out.project = null
    } else {
      const project = parseBotChannelProject(o.project)
      if (!project) throw invalidParams('project must name a project with its path')
      out.project = project
    }
  }
  return out
}

/** Validates a Bot's whole list of grants. */
function botGrants(value: unknown): BotGrant[] {
  if (!Array.isArray(value) || value.length > BOT_MAX_GRANTS || !value.every(isBotGrant)) {
    throw invalidParams(`grants must be a list of at most ${BOT_MAX_GRANTS} valid grants`)
  }
  return value
}

function botChatStart(value: unknown): BotChatStart {
  const o = fields(value)
  for (const key of Object.keys(o)) {
    if (key !== 'agentId' && key !== 'model' && key !== 'effort' && key !== 'mode') {
      throw invalidParams(`Unknown chat start option "${key}"`)
    }
  }
  return {
    ...(o.agentId === undefined ? {} : { agentId: agentId(o) }),
    ...(o.model === undefined ? {} : { model: o.model === null ? null : string(o, 'model', 200) }),
    ...(o.effort === undefined
      ? {}
      : { effort: o.effort === null ? null : string(o, 'effort', 200) }),
    ...(o.mode === undefined ? {} : { mode: o.mode === null ? null : string(o, 'mode', 200) }),
  }
}

function grantLevel(value: unknown): BotGrantLevel {
  if (!isBotGrantLevel(value)) throw invalidParams('level must be read, write, commands or full')
  return value
}

/** Validates input parameters for creating a Bot. */
function botDraft(value: unknown): BotDraft {
  const o = fields(value)
  const name = string(o, 'name', BOT_NAME_CHARS)
  const handle = string(o, 'handle', 32).toLowerCase()
  if (!isBotHandle(handle)) {
    throw invalidParams('handle must start with a letter or digit and use a-z, 0-9, -, _')
  }
  const description =
    o.description === undefined ? undefined : boundedText(o, 'description', BOT_DESCRIPTION_CHARS)
  const avatar = o.avatar === undefined ? undefined : normalizeBotAvatar(o.avatar)
  if (avatar === null) throw invalidParams('avatar is invalid')
  if (
    o.authorizedHosts !== undefined &&
    (!Array.isArray(o.authorizedHosts) ||
      o.authorizedHosts.length > BOT_MAX_AUTHORIZED_HOSTS ||
      !o.authorizedHosts.every(isBotAuthorizedHost))
  ) {
    throw invalidParams('authorizedHosts must be a list of valid computer/project permissions')
  }
  if (
    o.unassignedTargetPolicy !== undefined &&
    !isBotUnassignedTargetPolicy(o.unassignedTargetPolicy)
  ) {
    throw invalidParams('unassignedTargetPolicy must be ask or deny')
  }
  if (o.targetMode !== undefined && !isBotTargetMode(o.targetMode)) {
    throw invalidParams('targetMode must be local, selected, or all')
  }
  if (
    o.targets !== undefined &&
    (!Array.isArray(o.targets) ||
      o.targets.length > BOT_MAX_TARGETS ||
      !o.targets.every(isBotTargetRef))
  ) {
    throw invalidParams('targets must be a list of valid computer/project references')
  }
  if (o.scope !== undefined && !isPermissionScope(o.scope)) {
    throw invalidParams('scope is invalid')
  }
  let ownerPermissionMode: WorkflowPermissionMode | null | undefined
  if (o.ownerPermissionMode !== undefined) {
    if (o.ownerPermissionMode === null) {
      ownerPermissionMode = null
    } else if (isWorkflowPermissionMode(o.ownerPermissionMode)) {
      ownerPermissionMode = o.ownerPermissionMode
    } else {
      throw invalidParams(
        'ownerPermissionMode must be ask, accept-edits, auto, full-access or null',
      )
    }
  }
  const limits =
    o.limits === undefined
      ? undefined
      : normalizeBotLimits(fields(o.limits) as Partial<BotDraft['limits']>)
  const roleMarkdown =
    o.roleMarkdown === undefined ? undefined : boundedText(o, 'roleMarkdown', BOT_ROLE_CHARS)
  const createdBy = o.createdBy === undefined ? undefined : normalizeBotCreatedBy(o.createdBy)
  if (o.createdBy !== undefined && !createdBy) {
    throw invalidParams('createdBy is invalid')
  }
  return {
    name,
    handle,
    ...(description === undefined ? {} : { description }),
    ...(avatar ? { avatar } : {}),
    agentId: agentId(o),
    ...(o.model === undefined ? {} : { model: o.model === null ? null : string(o, 'model', 200) }),
    ...(o.effort === undefined
      ? {}
      : { effort: o.effort === null ? null : string(o, 'effort', 200) }),
    ...(o.chatLevel === undefined ? {} : { chatLevel: grantLevel(o.chatLevel) }),
    ...(o.grants === undefined ? {} : { grants: botGrants(o.grants) }),
    ...(o.authorizedHosts === undefined ? {} : { authorizedHosts: o.authorizedHosts }),
    ...(o.unassignedTargetPolicy === undefined
      ? {}
      : { unassignedTargetPolicy: o.unassignedTargetPolicy }),
    ...(o.targetMode === undefined ? {} : { targetMode: o.targetMode }),
    ...(o.targets === undefined ? {} : { targets: o.targets }),
    ...(o.scope === undefined ? {} : { scope: o.scope }),
    ...(ownerPermissionMode === undefined ? {} : { ownerPermissionMode }),
    ...(limits === undefined ? {} : { limits }),
    ...(roleMarkdown === undefined ? {} : { roleMarkdown }),
    ...(createdBy ? { createdBy } : {}),
  }
}

/** Validates partial update parameters for editing a Bot. */
function botChanges(value: unknown): BotChanges {
  const o = fields(value)
  const known = new Set([
    'name',
    'handle',
    'description',
    'avatar',
    'agentId',
    'model',
    'effort',
    'grants',
    'authorizedHosts',
    'unassignedTargetPolicy',
    'targetMode',
    'targets',
    'scope',
    'ownerPermissionMode',
    'limits',
    'paused',
    'roleMarkdown',
    'expectedRoleHash',
    'chatLevel',
    'notify',
    'collab',
  ])
  for (const key of Object.keys(o)) {
    if (!known.has(key)) throw invalidParams(`Unknown Bot change "${key}"`)
  }
  const changes: BotChanges = {}
  if (o.name !== undefined) changes.name = string(o, 'name', BOT_NAME_CHARS)
  if (o.handle !== undefined) {
    const handle = string(o, 'handle', 32).toLowerCase()
    if (!isBotHandle(handle)) {
      throw invalidParams('handle must start with a letter or digit and use a-z, 0-9, -, _')
    }
    changes.handle = handle
  }
  if (o.description !== undefined) {
    changes.description = boundedText(o, 'description', BOT_DESCRIPTION_CHARS)
  }
  if (o.avatar !== undefined) {
    const avatar = normalizeBotAvatar(o.avatar)
    if (!avatar) throw invalidParams('avatar is invalid')
    changes.avatar = avatar
  }
  if (o.agentId !== undefined) changes.agentId = agentId(o)
  if (o.chatLevel !== undefined) changes.chatLevel = grantLevel(o.chatLevel)
  if (o.model !== undefined) {
    changes.model = o.model === null ? null : string(o, 'model', 200)
  }
  if (o.effort !== undefined) {
    changes.effort = o.effort === null ? null : string(o, 'effort', 200)
  }
  if (o.grants !== undefined) changes.grants = botGrants(o.grants)
  if (o.authorizedHosts !== undefined) {
    if (
      !Array.isArray(o.authorizedHosts) ||
      o.authorizedHosts.length > BOT_MAX_AUTHORIZED_HOSTS ||
      !o.authorizedHosts.every(isBotAuthorizedHost)
    ) {
      throw invalidParams('authorizedHosts must be a list of valid computer/project permissions')
    }
    changes.authorizedHosts = o.authorizedHosts
  }
  if (o.unassignedTargetPolicy !== undefined) {
    if (!isBotUnassignedTargetPolicy(o.unassignedTargetPolicy)) {
      throw invalidParams('unassignedTargetPolicy must be ask or deny')
    }
    changes.unassignedTargetPolicy = o.unassignedTargetPolicy
  }
  if (o.targetMode !== undefined) {
    if (!isBotTargetMode(o.targetMode)) {
      throw invalidParams('targetMode must be local, selected, or all')
    }
    changes.targetMode = o.targetMode
  }
  if (o.targets !== undefined) {
    if (
      !Array.isArray(o.targets) ||
      o.targets.length > BOT_MAX_TARGETS ||
      !o.targets.every(isBotTargetRef)
    ) {
      throw invalidParams('targets must be a list of valid computer/project references')
    }
    changes.targets = o.targets
  }
  if (o.scope !== undefined) {
    if (!isPermissionScope(o.scope)) throw invalidParams('scope is invalid')
    changes.scope = o.scope
  }
  if (o.ownerPermissionMode !== undefined) {
    if (o.ownerPermissionMode === null) {
      changes.ownerPermissionMode = null
    } else if (isWorkflowPermissionMode(o.ownerPermissionMode)) {
      changes.ownerPermissionMode = o.ownerPermissionMode
    } else {
      throw invalidParams(
        'ownerPermissionMode must be ask, accept-edits, auto, full-access or null',
      )
    }
  }
  if (o.limits !== undefined) {
    changes.limits = fields(o.limits) as BotChanges['limits']
  }
  if (o.paused !== undefined) changes.paused = flag(o, 'paused')
  if (o.roleMarkdown !== undefined) {
    changes.roleMarkdown = boundedText(o, 'roleMarkdown', BOT_ROLE_CHARS)
  }
  if (o.expectedRoleHash !== undefined) {
    const hash = string(o, 'expectedRoleHash', 128)
    if (!/^[a-f0-9]{64}$/i.test(hash)) {
      throw invalidParams('expectedRoleHash must be a 64-character hex SHA-256 hash')
    }
    changes.expectedRoleHash = hash.toLowerCase()
  }
  if (o.notify !== undefined) {
    const notify = fields(o.notify)
    const moments = ['waiting', 'done', 'failed'] as const
    for (const key of Object.keys(notify)) {
      if (!(moments as readonly string[]).includes(key)) {
        throw invalidParams(`Unknown notification "${key}"`)
      }
    }
    changes.notify = {}
    for (const key of moments) {
      if (notify[key] !== undefined) changes.notify[key] = flag(notify, key)
    }
  }
  if (o.collab !== undefined) {
    const collab = fields(o.collab)
    for (const key of Object.keys(collab)) {
      if (key !== 'acceptHandoffs' && key !== 'private' && key !== 'exceptions') {
        throw invalidParams(`Unknown collaboration setting "${key}"`)
      }
    }
    changes.collab = {}
    if (collab.acceptHandoffs !== undefined) {
      changes.collab.acceptHandoffs = flag(collab, 'acceptHandoffs')
    }
    if (collab.private !== undefined) changes.collab.private = flag(collab, 'private')
    if (collab.exceptions !== undefined) {
      const list = collab.exceptions
      if (!Array.isArray(list) || list.length > BOT_MAX_PRIVATE_EXCEPTIONS) {
        throw invalidParams('exceptions must be a list of Bot ids.')
      }
      changes.collab.exceptions = list.map((id) => {
        if (typeof id !== 'string' || id.length === 0 || id.length > ID_CHARS) {
          throw invalidParams('exceptions must be a list of Bot ids.')
        }
        return id
      })
    }
  }
  return changes
}

function sessionId(o: Fields): string {
  return string(o, 'sessionId', ID_CHARS)
}

function permissionResponseParams(params: unknown): HostParams<'permissions.respond'> {
  const o = fields(params)
  const base = { sessionId: sessionId(o), requestId: string(o, 'requestId', ID_CHARS) }
  const given = [o.optionId, o.answers, o.values].filter((value) => value !== undefined)
  if (given.length !== 1) throw invalidParams('Give one of optionId, answers and values')
  if (o.note !== undefined && o.optionId === undefined) {
    throw invalidParams('note goes only with optionId')
  }
  if (o.optionId !== undefined) {
    return {
      ...base,
      optionId: string(o, 'optionId', ID_CHARS),
      ...(o.note === undefined ? {} : { note: noteText(o.note) }),
    }
  }
  return o.answers !== undefined
    ? { ...base, answers: questionAnswers(o.answers) }
    : { ...base, values: formValues(o.values) }
}

function optionalFlag(o: Fields, key: string): boolean | undefined {
  const value = o[key]
  if (value !== undefined && typeof value !== 'boolean')
    throw invalidParams(`${key} must be a boolean`)
  return value
}

function flag(o: Fields, key: string): boolean {
  const value = optionalFlag(o, key)
  if (value === undefined) throw invalidParams(`${key} must be a boolean`)
  return value
}

const ORIGIN_DECISIONS: ReadonlySet<unknown> = new Set<BrowserOriginDecision>([
  'session',
  'project',
  'deny',
])

function artifactId(o: Fields): string {
  const value = string(o, 'id', ID_CHARS)
  if (!ARTIFACT_ID.test(value)) throw invalidParams('id is not an artifact id')
  return value
}

function version(o: Fields, key: string): number {
  const value = o[key]
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    throw invalidParams(`${key} must be a version, a whole number from 1`)
  }
  return value
}

const ELEMENT_TAG = /^[a-z][a-z0-9-]{0,31}$/
const PAGE_NAME_CHARS = 200
const MAX_OFFSET = 64 * 1024 * 1024
const SENT_THREADS = 1_000

function htmlPath(o: Fields, key: string): string {
  const value = o[key]
  if (typeof value !== 'string' || artifactPathProblem(value) !== null || !isHtmlPath(value)) {
    throw invalidParams(`${key} must be the path of one of the artifact's HTML files`)
  }
  return value
}

function offset(o: Fields, key: string): number {
  const value = o[key]
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > MAX_OFFSET) {
    throw invalidParams(`${key} must be an offset in the file`)
  }
  return value as number
}

function threadId(o: Fields): string {
  const value = string(o, 'threadId', ID_CHARS)
  if (!THREAD_ID.test(value)) throw invalidParams('threadId is not a thread id')
  return value
}

function commentIndex(o: Fields): number {
  const value = o.commentN
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw invalidParams('commentN must be a non-negative integer')
  }
  return value
}

function commentBody(o: Fields): string {
  const value = o.body
  if (typeof value !== 'string' || value.trim() === '' || longer(value, COMMENT_CHARS)) {
    throw invalidParams(t('validate.commentBody', { max: COMMENT_CHARS }))
  }
  return value
}

/** An anchor's file: one of the artifact's HTML files, or a document's Markdown. */
function anchorPath(o: Fields): string {
  return o.path === DOCUMENT_ENTRY ? DOCUMENT_ENTRY : htmlPath(o, 'path')
}

/** A new thread's anchor: what the page reported, checked and capped; never already missing. */
function commentAnchor(value: unknown): CommentAnchor {
  const o = fields(value)
  let page: CommentAnchor['page'] = null
  if (o.page !== null) {
    const p = fields(o.page)
    const number = p.number
    if (!Number.isSafeInteger(number) || (number as number) < 1 || (number as number) > 9_999) {
      throw invalidParams('anchor.page.number must be a page number')
    }
    if (p.name !== null && (typeof p.name !== 'string' || longer(p.name, PAGE_NAME_CHARS))) {
      throw invalidParams(`anchor.page.name must be text of at most ${PAGE_NAME_CHARS} characters`)
    }
    page = { number: number as number, name: p.name as string | null }
  }
  const tag = o.tag
  if (tag !== null && (typeof tag !== 'string' || !ELEMENT_TAG.test(tag))) {
    throw invalidParams('anchor.tag must be an element name')
  }
  if (typeof o.text !== 'string' || longer(o.text, SNIPPET_CHARS)) {
    throw invalidParams(`anchor.text must be text of at most ${SNIPPET_CHARS} characters`)
  }
  return {
    version: version(o, 'version'),
    path: anchorPath(o),
    page,
    offset: o.offset === null ? null : offset(o, 'offset'),
    tag: tag as string | null,
    text: o.text,
    missing: false,
  }
}

const IMAGE_MIME = /^image\/[a-z0-9][a-z0-9.+-]*$/i
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

function contentRef(value: unknown, at: string): { ref: ContentRef; bytes: number } {
  const o = fields(value)
  switch (o.kind) {
    case 'image': {
      const mimeType = string(o, 'mimeType', ID_CHARS)
      if (!IMAGE_MIME.test(mimeType)) throw invalidParams(`${at}: ${mimeType} is not an image type`)
      const data = o.data
      if (typeof data !== 'string' || data.length === 0 || !BASE64.test(data)) {
        throw invalidParams(`${at}: image data must be base64`)
      }
      return { ref: { kind: 'image', mimeType, data }, bytes: data.length }
    }
    case 'link': {
      const uri = string(o, 'uri', PATH_CHARS)
      const name = string(o, 'name', TEXT_CHARS)
      return { ref: { kind: 'link', uri, name }, bytes: uri.length + name.length }
    }
    case 'terminal': {
      const terminalId = string(o, 'terminalId', ID_CHARS)
      const name = string(o, 'name', TERMINAL_NAME_CHARS)
      return { ref: { kind: 'terminal', terminalId, name }, bytes: terminalId.length + name.length }
    }
    case 'page': {
      const tabId = string(o, 'tabId', ID_CHARS)
      const name = string(o, 'name', TEXT_CHARS)
      return { ref: { kind: 'page', tabId, name }, bytes: tabId.length + name.length }
    }
    case 'device': {
      const deviceId = string(o, 'deviceId', ID_CHARS)
      const name = string(o, 'name', TERMINAL_NAME_CHARS)
      return { ref: { kind: 'device', deviceId, name }, bytes: deviceId.length + name.length }
    }
    case 'plugin': {
      const pluginId = string(o, 'pluginId', ID_CHARS)
      const source = string(o, 'source', ID_CHARS)
      if (!PLUGIN_ID.test(pluginId) || !PLUGIN_REF_ID.test(source)) {
        throw invalidParams(`${at}: pluginId and source must name a mention source`)
      }
      const item = string(o, 'item', PLUGIN_REF_LIMITS.itemId)
      const word = string(o, 'word', PLUGIN_REF_LIMITS.itemWord)
      if (/\s/.test(word)) throw invalidParams(`${at}: word must not hold white space`)
      const name = string(o, 'name', PLUGIN_REF_LIMITS.itemTitle)
      return {
        ref: { kind: 'plugin', pluginId, source, item, word, name },
        bytes: item.length + word.length + name.length,
      }
    }
    case 'attachment': {
      // Only the id counts: the host takes everything else from its own record.
      const id = string(fields(o.attachment), 'id', ID_CHARS)
      return { ref: { kind: 'attachment', attachment: attachmentStub(id) }, bytes: 0 }
    }
    default:
      throw invalidParams(
        `${at}: a prompt can carry images, links, terminals, tabs, plugin items and attachments only`,
      )
  }
}

/** An attachment ref holding only its id, until the host fills it in from its record. */
export function attachmentStub(
  id: string,
): Extract<ContentRef, { kind: 'attachment' }>['attachment'] {
  return {
    id,
    type: 'image',
    name: '',
    uri: null,
    mimeType: null,
    size: null,
    sent: null,
    thumb: null,
    blob: null,
  }
}

const HASH = /^[0-9a-f]{64}$/
const THUMB = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/

/** A thumbnail the renderer made: an image data URL, or null. */
function thumbnail(o: Fields): string | null {
  if (o.thumb === null) return null
  const thumb = string(o, 'thumb', THUMB_CHARS)
  if (!THUMB.test(thumb)) throw invalidParams('thumb must be an image data URL')
  return thumb
}

/** Bytes a renderer hands over, not empty and not too large. */
/** Bytes up to `max`; empty only when `empty`, as an uploaded file may be. */
function memoryDecision(o: Fields): 'remember' | 'skip' {
  if (o.decision !== 'remember' && o.decision !== 'skip') {
    throw invalidParams('decision must be remember or skip')
  }
  return o.decision
}

function bytes(o: Fields, key: string, max: number, empty = false): ArrayBuffer {
  const value = o[key]
  if (!(value instanceof ArrayBuffer)) throw invalidParams(`${key} must be an ArrayBuffer`)
  if (value.byteLength === 0 && !empty) throw invalidParams(`${key} must not be empty`)
  if (value.byteLength > max) throw invalidParams(`${key} is larger than ${max} bytes`)
  return value
}

/** Prompt content: texts, images and links, at most 10 MB in all, and not empty. */
export function promptContent(value: unknown): UserContent[] {
  if (!Array.isArray(value)) throw invalidParams('content must be an array')
  if (value.length > PROMPT_ITEMS)
    throw invalidParams(t('validate.promptItems', { max: PROMPT_ITEMS }))
  const out: UserContent[] = []
  let bytes = 0
  let attachments = 0
  let mentions = 0
  let substance = false
  value.forEach((item: unknown, index) => {
    const at = `content[${index}]`
    const o = fields(item)
    if (o.type === 'text') {
      if (typeof o.text !== 'string') throw invalidParams(`${at}.text must be a string`)
      bytes += Buffer.byteLength(o.text, 'utf8')
      if (o.text.trim() !== '') substance = true
      out.push({ type: 'text', text: o.text })
    } else if (o.type === 'ref') {
      const { ref, bytes: size } = contentRef(o.ref, at)
      bytes += size
      if (ref.kind === 'attachment' && ++attachments > ATTACHMENT_LIMIT) {
        throw invalidParams(t('validate.promptAttachments', { max: ATTACHMENT_LIMIT }))
      }
      if (ref.kind === 'plugin' && ++mentions > PLUGIN_REF_LIMITS.perMessage) {
        throw invalidParams(t('validate.promptMentions', { max: PLUGIN_REF_LIMITS.perMessage }))
      }
      substance = true
      out.push({ type: 'ref', ref })
    } else {
      throw invalidParams(`${at}.type must be text or ref`)
    }
    if (bytes > PROMPT_BYTES) throw invalidParams(t('validate.promptTooLarge'))
  })
  if (!substance) throw invalidParams(t('validate.promptEmpty'))
  return out
}

type Validators = { [M in HostMethod]: (params: unknown) => HostParams<M> }

/** Params that hold at most a `refresh` flag, which skips a cache. */
function marketRead(params: unknown): { refresh?: boolean; cached?: boolean } {
  const o = params === undefined || params === null ? {} : fields(params)
  const refresh = optionalFlag(o, 'refresh')
  const cached = optionalFlag(o, 'cached')
  return {
    ...(refresh === undefined ? {} : { refresh }),
    ...(cached === undefined ? {} : { cached }),
  }
}

// What a report to the Kettu Marketplace says at most, as the service takes it.

/** A server Kettu keeps: a registry name, `manual:` and a UUID, or `kettu:` and a listing id. */
function mcpChoices(params: unknown): { choices: McpImportChoice[] } {
  const { choices } = fields(params)
  if (!Array.isArray(choices) || choices.length === 0 || choices.length > 100) {
    throw invalidParams('Choose between 1 and 100 MCP servers.')
  }
  return {
    choices: choices.map((value: unknown) => {
      const row = fields(value)
      const id = string(row, 'id', ID_CHARS)
      const name = string(row, 'name', 48)
      const sourceId = row.sourceId === undefined ? undefined : string(row, 'sourceId', 64)
      const another = optionalFlag(row, 'another')
      const { agents } = row
      if (agents !== 'all' && (!Array.isArray(agents) || agents.length > 250)) {
        throw invalidParams('Pick all agents or a list of agents.')
      }
      return {
        id,
        name,
        sourceId,
        another,
        agents:
          agents === 'all' ? agents : agents.map((agent: unknown) => agentId({ agentId: agent })),
      }
    }),
  }
}

/** A library server's id of any source; the host looks it up among those it keeps. */
function libraryServerId(o: Fields): string {
  return string(o, 'serverId', ID_CHARS)
}

/** Which of a server's calls to read: metadata only, so nothing here reaches a server. */
function mcpCallQuery(params: unknown): import('@shared/mcp-insight').McpCallQuery {
  const o = fields(params)
  const query: import('@shared/mcp-insight').McpCallQuery = { serverId: libraryServerId(o) }
  const failed = optionalFlag(o, 'failed')
  if (failed !== undefined) query.failed = failed
  if (o.since !== undefined) query.since = time(o, 'since')
  if (o.before !== undefined) query.before = time(o, 'before')
  const text = optionalString(o, 'query', 200)
  if (text !== undefined) query.query = text
  if (o.limit !== undefined) {
    const limit = o.limit
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw invalidParams('limit must be a whole number from 1 to 500')
    }
    query.limit = limit
  }
  return query
}

function marketServerId(o: Fields): string {
  const id = string(o, 'serverId', ID_CHARS)
  if (
    !/^[A-Za-z0-9.-]+\/[A-Za-z0-9._-]+$/.test(id) &&
    !/^manual:[0-9a-f-]{36}$/.test(id) &&
    !(id.startsWith('kettu:') && LISTING_ID.test(id.slice('kettu:'.length)))
  ) {
    throw invalidParams('serverId is not a server Kettu keeps')
  }
  return id
}

// A token as RFC 9110 defines a field name.
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/
const PROBE_HEADERS = 64
const HEADER_VALUE_CHARS = 4_096

/** A URL being added by hand, as the settings would keep it. */
function serverUrl(o: Fields): string {
  const url = string(o, 'url', URL_CHARS)
  const parsed = URL.parse(url)
  if (
    !parsed ||
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    /\s/.test(url)
  ) {
    throw invalidParams('url must be an http or https URL')
  }
  return url
}

/** The headers typed for a server, each named once and on one line, as a request may send them. */
function probeHeaders(raw: unknown): { name: string; value: string }[] {
  if (!Array.isArray(raw) || raw.length > PROBE_HEADERS) {
    throw invalidParams(`headers must list at most ${PROBE_HEADERS} headers`)
  }
  const seen = new Set<string>()
  return raw.map((entry) => {
    const o = fields(entry)
    const name = string(o, 'name', 128)
    if (!HEADER_NAME.test(name)) throw invalidParams('A header name is not a token')
    if (seen.has(name.toLowerCase())) throw invalidParams(`The header ${name} is named twice`)
    seen.add(name.toLowerCase())
    const { value } = o
    if (typeof value !== 'string' || value.length > HEADER_VALUE_CHARS || /[\0\r\n]/.test(value)) {
      throw invalidParams(`The header ${name} must have a value of one line`)
    }
    return { name, value }
  })
}

/** A listing of the Kettu Marketplace, by its opaque id. */
function listingId(o: Fields): string {
  const id = string(o, 'id', ID_CHARS)
  if (!LISTING_ID.test(id)) throw invalidParams('id is not a listing of the Kettu Marketplace')
  return id
}

/** Where a skill to add comes from: the catalog, a github.com URL or a folder on the host. */
function skillSource(value: unknown, platform: Platform): SkillSource {
  const o = fields(value)
  if (o.kind === 'catalog') {
    const id = string(o, 'id', ID_CHARS)
    if (!catalogSkillId(id)) throw invalidParams('id is not a skill of the catalog')
    return { kind: 'catalog', id }
  }
  if (o.kind === 'github') {
    const url = string(o, 'url', URL_CHARS).trim()
    if (!url.startsWith('https://github.com/') || /\s/.test(url)) {
      throw invalidParams('url must be a https://github.com/ address')
    }
    return { kind: 'github', url }
  }
  if (o.kind === 'local') return { kind: 'local', path: absolutePath(o, 'path', platform) }
  if (o.kind === 'kettu') return { kind: 'kettu', id: listingId(o) }
  throw invalidParams('source.kind must be catalog, github, local or kettu')
}

/** Where a plugin comes from: a folder on the host, a github.com URL or a listing. */
function pluginSource(value: unknown, platform: Platform): PluginSource {
  const o = fields(value)
  if (o.kind === 'local') return { kind: 'local', path: absolutePath(o, 'path', platform) }
  if (o.kind === 'github') {
    const url = string(o, 'url', URL_CHARS).trim()
    if (!url.startsWith('https://github.com/') || /\s/.test(url)) {
      throw invalidParams('url must be a https://github.com/ address')
    }
    return { kind: 'github', url }
  }
  if (o.kind === 'kettu') return { kind: 'kettu', id: listingId(o) }
  throw invalidParams('source.kind must be local, github or kettu')
}

function installedPlugin(params: unknown): { pluginId: string } {
  const id = string(fields(params), 'pluginId', ID_CHARS)
  if (!PLUGIN_ID.test(id)) throw invalidParams('pluginId is not a plugin')
  return { pluginId: id }
}

/** The plugin and view a request names, and the parameters the view is opened with. */
function pluginView(params: unknown): { pluginId: string; viewId: string } {
  const o = fields(params)
  const { pluginId } = installedPlugin(params)
  const viewId = string(o, 'viewId', 64)
  if (!PLUGIN_VIEW_ID.test(viewId)) throw invalidParams('viewId is not a view')
  return { pluginId, viewId }
}

function pluginActionRun(params: unknown): HostParams<'plugins.actionRun'> {
  const o = fields(params)
  const { pluginId } = installedPlugin(params)
  const actionId = string(o, 'actionId', 64)
  if (!PLUGIN_ACTION_ID.test(actionId)) throw invalidParams('actionId is not an id')
  return { pluginId, actionId }
}

function viewParams(params: unknown): PluginViewParams {
  try {
    return parseViewParams(fields(params).params, 'params')
  } catch (error) {
    if (error instanceof ViewDataError) throw invalidParams(error.message)
    throw error
  }
}

function refId(o: Fields, key: string): string {
  const value = string(o, key, 64)
  if (!PLUGIN_REF_ID.test(value)) throw invalidParams(`${key} is not an id`)
  return value
}

function pluginViewAction(params: unknown): HostParams<'plugins.viewAction'> {
  const o = fields(params)
  const action = string(o, 'action', 64)
  if (!PLUGIN_ACTION_ID.test(action)) throw invalidParams('action is not an id')
  const row = optionalString(o, 'row', PLUGIN_VIEW_LIMITS.rowId)
  let values: PluginFormValues | undefined
  if (o.values !== undefined) {
    try {
      values = parseFormValues(o.values, 'values')
    } catch (error) {
      if (error instanceof ViewDataError) throw invalidParams(error.message)
      throw error
    }
  }
  return {
    ...pluginView(params),
    params: viewParams(params),
    action,
    ...(row === undefined ? {} : { row }),
    ...(values === undefined ? {} : { values }),
  }
}

function pluginSettingKey(o: Fields): string {
  const key = string(o, 'key', 64)
  if (!PLUGIN_SETTING_KEY.test(key)) throw invalidParams('key is not a setting key')
  return key
}

function pluginChannelKinds(params: unknown): HostParams<'plugins.setChannelKinds'> {
  const o = fields(params)
  const channel = string(o, 'channel', 64)
  if (!PLUGIN_CHANNEL_ID.test(channel)) throw invalidParams('channel is not a channel id')
  const { kinds } = o
  if (!Array.isArray(kinds) || kinds.length > PLUGIN_NOTICE_KINDS.length) {
    throw invalidParams('kinds must be a list of notice kinds')
  }
  for (const kind of kinds as unknown[]) {
    if (!isPluginNoticeKind(kind)) {
      throw invalidParams(`kinds takes only ${PLUGIN_NOTICE_KINDS.join(', ')}`)
    }
  }
  return { ...installedPlugin(params), channel, kinds: kinds as PluginNoticeKind[] }
}

/** The agents a plugin's tools go to: "all", or a list of agent ids. */
function pluginToolAgents(params: unknown): HostParams<'plugins.setToolAgents'> {
  const { agents } = fields(params)
  if (agents === 'all') return { ...installedPlugin(params), agents }
  if (!Array.isArray(agents) || agents.length > 64 || !agents.every(isAgentId)) {
    throw invalidParams('agents must be "all" or a list of agents')
  }
  return { ...installedPlugin(params), agents: [...new Set(agents)] }
}

function pluginToken(params: unknown): { token: string } {
  const token = string(fields(params), 'token', ID_CHARS)
  if (!PLUGIN_TOKEN.test(token)) throw invalidParams('token must name an inspected plugin')
  return { token }
}

// What one import names: each agent's memory of each project, and the entries ticked for global.
const MEMORY_IMPORT_SOURCES = 1_000
const MEMORY_IMPORT_KEYS = 10_000

function memoryScope(value: unknown, platform: Platform): MemoryScope {
  if (!isMemoryScope(value)) {
    throw invalidParams(
      'scope must be { layer: global }, { layer: project, project }, or { layer: bot, botId }',
    )
  }
  if (value.layer === 'global') return { layer: 'global' }
  if (value.layer === 'bot') return { layer: 'bot', botId: value.botId }
  return { layer: 'project', project: absolutePath(value, 'project', platform) }
}

function memoryId(o: Fields, key = 'id'): string {
  const value = o[key]
  if (typeof value !== 'string' || !MEMORY_ID.test(value)) {
    throw invalidParams(`${key} is not a memory id`)
  }
  return value
}

function memoryText(o: Fields, key: string, max: number, blank: boolean): string {
  const value = o[key]
  if (typeof value !== 'string' || longer(value, max) || (!blank && value.trim() === '')) {
    throw invalidParams(`${key} must be ${blank ? 0 : 1} to ${max} characters`)
  }
  return value
}

function memoryDraft(value: unknown): MemoryDraft {
  const o = fields(value)
  return {
    title: memoryText(o, 'title', MEMORY_TITLE_CHARS, false),
    description: memoryText(o, 'description', MEMORY_DESCRIPTION_CHARS, true),
    body: memoryText(o, 'body', MEMORY_BODY_CHARS, true),
  }
}

export function createValidators(platform: Platform): Validators {
  const project = (params: unknown): { projectPath: string } => ({
    projectPath: absolutePath(fields(params), 'projectPath', platform),
  })
  const folder = (params: unknown): { path: string } => ({
    path: absolutePath(fields(params), 'path', platform),
  })
  const session = (params: unknown): { sessionId: string } => ({
    sessionId: sessionId(fields(params)),
  })
  const agent = (params: unknown): { agentId: AgentId } => ({ agentId: agentId(fields(params)) })
  const agentWithForce = (params: unknown): { agentId: AgentId; force?: boolean } => {
    const o = fields(params)
    const force = optionalFlag(o, 'force')
    return { agentId: agentId(o), ...(force !== undefined ? { force } : {}) }
  }
  const artifact = (params: unknown): { id: string } => ({ id: artifactId(fields(params)) })
  const queueItem = (params: unknown): { sessionId: string; itemId: string } => {
    const o = fields(params)
    return { sessionId: sessionId(o), itemId: string(o, 'itemId', ID_CHARS) }
  }
  const mediaFile = (o: Fields): { projectPath: string; path: string } => {
    const written = string(o, 'path', PATH_CHARS)
    if (written.includes('\0')) throw invalidParams('path contains a NUL character')
    return { projectPath: absolutePath(o, 'projectPath', platform), path: written }
  }

  return {
    'agents.list': none,
    'agents.check': (params) => {
      const o = params === undefined || params === null ? {} : fields(params)
      return o.agentId === undefined ? {} : { agentId: agentId(o) }
    },
    'agents.reloadEnvironment': none,
    'agents.detectedPrograms': none,
    'agents.environment': none,
    'agents.authenticate': (params) => {
      const o = fields(params)
      return { agentId: agentId(o), methodId: string(o, 'methodId', ID_CHARS) }
    },
    'agents.cancelSignIn': agent,
    'agents.startAgyLogin': agent,
    'agents.finishAgyLogin': (params) => {
      const o = fields(params)
      const code = string(o, 'code', 8192)
      if (!code.trim() || /[\r\n\0]/.test(code)) {
        throw invalidParams('code must be a single-line authorization code or callback URL')
      }
      return { agentId: agentId(o), code }
    },
    'agents.cancelAgyLogin': agent,
    'agents.probeAgyFolder': (params) => {
      const o = fields(params)
      return { folder: absolutePath(o, 'folder', platform) }
    },
    'agents.logout': agent,
    'agents.providerAction': (params) => {
      const o = fields(params)
      const providerId = string(o, 'providerId', ID_CHARS)
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(providerId)) {
        throw invalidParams('providerId contains invalid characters')
      }
      const action = o.action
      if (action !== 'logout' && action !== 'activate' && action !== 'set-key') {
        throw invalidParams('action must be logout, activate or set-key')
      }
      const base = { agentId: agentId(o), providerId, action }
      if (action === 'set-key') {
        if (o.credentialId !== undefined) throw invalidParams('set-key takes no credentialId')
        const key = string(o, 'key', 4096)
        if (/[\r\n\0]/.test(key) || !key.trim()) throw invalidParams('key is invalid')
        return { ...base, action, key }
      }
      if (o.key !== undefined) throw invalidParams('Only set-key accepts a key')
      return { ...base, action, credentialId: string(o, 'credentialId', ID_CHARS) }
    },
    'agents.retry': agent,
    'agents.reinstall': agent,
    'agents.checkUpdates': none,
    'agents.skipUpdate': agent,
    'agents.unskipUpdate': agent,
    'agents.update': agent,
    'agents.updateCli': agent,
    'agents.setApiKey': (params) => {
      const o = fields(params)
      const baseUrl = optionalString(o, 'baseUrl', 2048)
      const model = optionalString(o, 'model', 256)
      return {
        agentId: agentId(o),
        key: string(o, 'key', 4096),
        ...(baseUrl !== undefined ? { baseUrl } : {}),
        ...(model !== undefined ? { model } : {}),
      }
    },
    'agents.clearApiKey': agent,
    'agents.install': (params) => {
      const o = fields(params)
      const method = o.method
      if (method !== undefined && !INSTALL_METHODS.has(method)) {
        throw invalidParams('method must be archive, brew, script, winget or npm')
      }
      return {
        agentId: agentId(o),
        ...(method !== undefined ? { method: method as AgentInstallMethod['id'] } : {}),
      }
    },
    'agents.installOffer': agent,
    'agents.cancelTask': agent,
    'agents.uninstall': (params) => {
      const o = fields(params)
      if (o.removeProgram !== undefined && typeof o.removeProgram !== 'boolean') {
        throw invalidParams('removeProgram must be a boolean')
      }
      return {
        agentId: agentId(o),
        ...(o.removeProgram !== undefined ? { removeProgram: o.removeProgram as boolean } : {}),
      }
    },
    'agents.readOptions': (params) => {
      const o = fields(params)
      return {
        agentId: agentId(o),
        projectPath: o.projectPath === null ? null : absolutePath(o, 'projectPath', platform),
      }
    },
    'agents.readFirstOptions': agent,
    'agents.refreshLimits': agentWithForce,
    'agents.spendReset': (params) => {
      const o = fields(params)
      const creditId = string(o, 'creditId', ID_CHARS)
      if (!/^[\w-]+$/.test(creditId)) throw invalidParams('creditId is not a credit id')
      const requestId = string(o, 'requestId', ID_CHARS)
      // The vendor's idempotency key is a UUID v4, so a retry carries the same one.
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId)
      ) {
        throw invalidParams('requestId must be a UUID v4')
      }
      return { agentId: agentId(o), creditId, requestId }
    },
    'agents.details': agent,
    'agents.claudeSettings': agent,
    'agents.setClaudeSetting': (params) => {
      const o = fields(params)
      const change = fields(o.change)
      if (change.setting === 'promptCacheTtl') {
        const value = change.value
        if (value !== null && value !== '5m' && value !== '1h') {
          throw invalidParams('change.value must be 5m, 1h or null')
        }
        return { agentId: agentId(o), change: { setting: 'promptCacheTtl', value } }
      }
      if (change.setting !== 'autoCompactWindow') {
        throw invalidParams('change.setting must be autoCompactWindow or promptCacheTtl')
      }
      const value = change.value
      if (value !== null && typeof value !== 'number') {
        throw invalidParams('change.value must be a number or null')
      }
      return {
        agentId: agentId(o),
        change: {
          setting: 'autoCompactWindow',
          model: change.model === null ? null : string(change, 'model', 256),
          value,
        },
      }
    },
    'agents.autoCompact': agent,
    'agents.setAutoCompact': (params) => {
      const o = fields(params)
      const change = fields(o.change)
      const value = change.value
      if (value !== null && (typeof value !== 'number' || !Number.isInteger(value))) {
        throw invalidParams('change.value must be a whole number or null')
      }
      return {
        agentId: agentId(o),
        change: { model: change.model === null ? null : string(change, 'model', 256), value },
      }
    },
    'agents.codebuddySettings': agent,
    'agents.setCodebuddySite': (params) => {
      const o = fields(params)
      const change = fields(o.change)
      if (
        change.site !== 'automatic' &&
        change.site !== 'international' &&
        change.site !== 'china'
      ) {
        throw invalidParams('change.site must be international, china or automatic')
      }
      return { agentId: agentId(o), change: { site: change.site } }
    },
    'agents.refreshAccount': (params) => {
      const o = fields(params)
      const force = optionalFlag(o, 'force')
      const afterSignIn = optionalFlag(o, 'afterSignIn')
      return {
        agentId: agentId(o),
        ...(force !== undefined ? { force } : {}),
        ...(afterSignIn !== undefined ? { afterSignIn } : {}),
      }
    },
    'agents.options': none,
    'agents.pinModel': (params) => {
      const o = fields(params)
      return {
        agentId: agentId(o),
        model: string(o, 'model', TEXT_CHARS),
        pinned: flag(o, 'pinned'),
      }
    },
    'agents.setPinnedModels': (params) => {
      const o = fields(params)
      return { agentId: agentId(o), models: modelValues(o, 'models') }
    },
    'agents.lightAgents': none,
    'mcp.status': none,
    'mcp.retry': none,
    'mcp.rotateExternalToken': none,
    'market.catalog': marketRead,
    'market.search': (params) => {
      const query = fields(params).query
      const trimmed = typeof query === 'string' ? query.trim() : ''
      if (
        trimmed.length < MARKET_QUERY_MIN ||
        trimmed.length > MARKET_QUERY_MAX ||
        /\p{Cc}/u.test(trimmed)
      ) {
        throw invalidParams(
          `query must be ${MARKET_QUERY_MIN} to ${MARKET_QUERY_MAX} characters on one line`,
        )
      }
      return { query: trimmed }
    },
    'market.keys': none,
    'market.discoverMcp': none,
    'market.mcpTerminal': none,
    'market.mcpTerminalPlan': (params) => ({ target: terminalTarget(fields(params)) }),
    'market.mcpTerminalOn': (params) => {
      const o = fields(params)
      const planId = string(o, 'planId', 64)
      if (!/^[0-9a-f]{64}$/.test(planId)) throw invalidParams('planId is not a plan')
      return { target: terminalTarget(o), planId }
    },
    'market.mcpTerminalOffPlan': (params) => ({ target: terminalTarget(fields(params)) }),
    'market.mcpTerminalOff': (params) => ({ target: terminalTarget(fields(params)) }),
    'market.mcpTerminalDrift': (params) => ({ target: terminalTarget(fields(params)) }),
    'market.mcpTerminalResolve': (params) => {
      const o = fields(params)
      const choices = fields(o.choices)
      const out: Record<string, 'file' | 'kettu'> = {}
      const names = Object.keys(choices)
      if (names.length > 1000) throw invalidParams('choices names too many entries')
      for (const name of names) {
        const choice = choices[name]
        if (name.length > 256 || (choice !== 'file' && choice !== 'kettu')) {
          throw invalidParams('choices must map entry names to "file" or "kettu"')
        }
        out[name] = choice
      }
      return { target: terminalTarget(o), choices: out }
    },
    'market.mcpTerminalBackups': (params) => ({ target: terminalTarget(fields(params)) }),
    'market.mcpTerminalRestore': (params) => {
      const o = fields(params)
      const backupId = string(o, 'backupId', 64)
      if (!/^[0-9a-f-]{36}$/.test(backupId)) throw invalidParams('backupId is not a backup')
      return { target: terminalTarget(o), backupId }
    },
    'market.dismissMcpNotice': (params) => ({ id: string(fields(params), 'id', ID_CHARS) }),
    'market.importMcp': mcpChoices,
    'market.previewMcp': (params) => ({ text: string(fields(params), 'text', 131072) }),
    'market.addMcp': mcpChoices,
    'market.checkMcp': (params) => ({ serverId: marketServerId(fields(params)) }),
    'market.mcpChecks': none,
    'market.connect': (params) => {
      const o = fields(params)
      const openOnHost = optionalFlag(o, 'openOnHost')
      return {
        serverId: marketServerId(o),
        ...(openOnHost === undefined ? {} : { openOnHost }),
      }
    },
    'market.openConnect': (params) => {
      const loginId = string(fields(params), 'loginId', ID_CHARS)
      if (!/^[0-9a-f-]{36}$/.test(loginId)) throw invalidParams('loginId is not a login of Connect')
      return { loginId }
    },
    'market.detectSignIn': (params) => {
      const o = fields(params)
      return { url: serverUrl(o), headers: probeHeaders(o.headers) }
    },
    'market.cancelConnect': (params) => {
      const loginId = string(fields(params), 'loginId', ID_CHARS)
      if (!/^[0-9a-f-]{36}$/.test(loginId)) throw invalidParams('loginId is not a login of Connect')
      return { loginId }
    },
    'market.disconnect': (params) => ({ serverId: marketServerId(fields(params)) }),
    'market.connections': none,
    'market.mcpInsight': (params) => {
      if (params === undefined || params === null) return {}
      const o = fields(params)
      return o.serverId === undefined ? {} : { serverId: libraryServerId(o) }
    },
    'market.mcpInstances': (params) => ({ serverId: libraryServerId(fields(params)) }),
    'market.mcpCalls': mcpCallQuery,
    'market.mcpLogs': (params) => ({ serverId: libraryServerId(fields(params)) }),
    'market.mcpToolChanges': none,
    'market.mcpToolDiff': (params) => ({ serverId: libraryServerId(fields(params)) }),
    'market.acceptMcpTools': (params) => {
      const o = fields(params)
      const names = o.names
      if (!Array.isArray(names) || names.length > MAX_TOOLS_OFF) {
        throw invalidParams(`names must be a list of at most ${MAX_TOOLS_OFF} tool names`)
      }
      for (const name of names) {
        if (typeof name !== 'string' || name.length === 0 || name.length > 128) {
          throw invalidParams('names must hold tool names of 1 to 128 characters')
        }
      }
      return { serverId: libraryServerId(o), names: [...new Set(names as string[])] }
    },
    'market.mcpStop': (params) => {
      const o = fields(params)
      const instance = string(o, 'instance', 32)
      if (!/^i\d+$/.test(instance)) throw invalidParams('instance is not an instance id')
      return { serverId: libraryServerId(o), instance }
    },
    'market.ownPlugins': (params) => {
      const refresh = optionalFlag(
        params === undefined || params === null ? {} : fields(params),
        'refresh',
      )
      return refresh === undefined ? {} : { refresh }
    },
    'market.skills': marketRead,
    'market.skillRepository': (params) => {
      const o = fields(params)
      const id = string(o, 'id', ID_CHARS)
      if (!skillRepositoryId(id)) throw invalidParams('id is not a repository such as owner/repo')
      const refresh = optionalFlag(o, 'refresh')
      return { id, ...(refresh === undefined ? {} : { refresh }) }
    },
    'market.addSkill': (params) => ({ source: skillSource(fields(params).source, platform) }),
    'market.skillFiles': (params) => {
      const o = fields(params)
      const id = string(o, 'id', ID_CHARS)
      const kind = o.kind
      if (kind !== undefined && kind !== 'installed' && kind !== 'builtin' && kind !== 'local') {
        throw invalidParams('kind must be installed, builtin or local')
      }
      const path = o.path !== undefined ? absolutePath(o, 'path', platform) : undefined
      return {
        id,
        ...(kind !== undefined ? { kind } : {}),
        ...(path !== undefined ? { path } : {}),
      }
    },
    'market.reloadSkill': (params) => ({ id: string(fields(params), 'id', ID_CHARS) }),
    'market.previewLocalSkill': (params) => ({
      path: absolutePath(fields(params), 'path', platform),
    }),
    'market.importExternalSkill': (params) => {
      const o = fields(params)
      const path = absolutePath(o, 'path', platform)
      let agents: 'all' | AgentId[] | undefined
      if (o.agents !== undefined) {
        if (o.agents === 'all') {
          agents = 'all'
        } else if (Array.isArray(o.agents) && o.agents.length <= 64) {
          const list: AgentId[] = []
          for (const item of o.agents) {
            if (typeof item !== 'string' || !isAgentId(item)) {
              throw invalidParams('agents must contain known agent ids')
            }
            list.push(item)
          }
          agents = [...new Set(list)]
        } else {
          throw invalidParams('agents must be "all" or a list of agent ids')
        }
      }
      const conflict = o.conflict
      if (
        conflict !== undefined &&
        conflict !== 'check' &&
        conflict !== 'replace' &&
        conflict !== 'rename'
      ) {
        throw invalidParams('conflict must be check, replace or rename')
      }
      const newName = optionalString(o, 'newName', 64)
      if (newName !== undefined && !SKILL_NAME.test(newName)) {
        throw invalidParams('newName must be a valid skill name')
      }
      return {
        path,
        ...(agents !== undefined ? { agents } : {}),
        ...(conflict !== undefined ? { conflict: conflict as ExternalSkillConflictStrategy } : {}),
        ...(newName !== undefined ? { newName } : {}),
      }
    },
    'market.checkSkillUpdates': (params) => {
      const o = params === undefined || params === null ? {} : fields(params)
      if (o.ids === undefined) return {}
      if (!Array.isArray(o.ids) || o.ids.length > 200) {
        throw invalidParams('ids must be a list of at most 200 skill ids')
      }
      const ids: string[] = []
      for (const raw of o.ids) {
        if (typeof raw !== 'string' || raw.length === 0 || raw.length > ID_CHARS) {
          throw invalidParams('ids must contain valid skill ids')
        }
        ids.push(raw)
      }
      return { ids: [...new Set(ids)] }
    },
    'market.builtinSkills': none,
    'market.skillTerminal': none,
    'market.setSkillTerminal': (params) => {
      const o = fields(params)
      if (typeof o.on !== 'boolean') throw invalidParams('on must be a boolean')
      return { agentId: agentId(o), on: o.on }
    },
    'market.commandsAndRoles': none,
    'settings.answerChange': (params) => {
      const o = fields(params)
      if (o.decision !== 'change' && o.decision !== 'keep') {
        throw invalidParams('decision must be change or keep')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'market.answerMcpChange': (params) => {
      const o = fields(params)
      if (o.decision !== 'confirm' && o.decision !== 'decline') {
        throw invalidParams('decision must be confirm or decline')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'market.undoMcpChange': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'settings.undoChange': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'genui.saveState': (params) => {
      const o = fields(params)
      const checked = validateGenUiState(o.state)
      if (!checked.ok) throw invalidParams(checked.error)
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        state: checked.value,
      }
    },
    'genui.submit': (params) => {
      const o = fields(params)
      const action = string(o, 'action', 64)
      if (!GENUI_KEY_PATTERN.test(action)) {
        throw invalidParams('action must be a valid identifier')
      }
      const checkedState = validateGenUiState(o.state)
      if (!checkedState.ok) throw invalidParams(checkedState.error)
      let payload: Record<string, string | number | boolean | null | string[]> | undefined
      if (o.payload !== undefined) {
        const checkedPayload = validateGenUiState(o.payload)
        if (!checkedPayload.ok) throw invalidParams(checkedPayload.error)
        payload = checkedPayload.value
      }
      const label = optionalString(o, 'label', GENUI_LIMITS.maxLabelChars)
      const summary = optionalString(o, 'summary', GENUI_LIMITS.maxSummaryChars)
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        action,
        state: checkedState.value,
        ...(label !== undefined ? { label } : {}),
        ...(summary !== undefined ? { summary } : {}),
        ...(payload !== undefined ? { payload } : {}),
      }
    },
    'genui.dismiss': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'genui.promote': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'decisions.answer': (params) => {
      const o = fields(params)
      if (o.kind !== 'pick' && o.kind !== 'revise' && o.kind !== 'none') {
        throw invalidParams('kind must be pick, revise, or none')
      }
      const optionId = optionalString(o, 'optionId', DECISION_LIMITS.maxOptionIdChars)
      const note = optionalString(o, 'note', DECISION_LIMITS.maxNoteChars)
      if (o.kind === 'pick' && !optionId) {
        throw invalidParams('optionId is required when kind is pick')
      }
      if (o.kind === 'revise' && (!note || note.trim() === '')) {
        throw invalidParams('note is required when kind is revise')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        kind: o.kind,
        ...(optionId !== undefined ? { optionId } : {}),
        ...(note !== undefined ? { note } : {}),
      }
    },
    'decisions.undo': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'market.bundlePrepareLocal': (params) => ({
      path: absolutePath(fields(params), 'path', platform),
    }),
    'market.bundleCommit': (params) => {
      const o = fields(params)
      if (!bundleToken(o.token)) throw invalidParams('token must name a staged bundle')
      const values = o.values
      if (typeof values !== 'object' || values === null || Array.isArray(values)) {
        throw invalidParams('values must be an object')
      }
      const entries = Object.entries(values)
      if (entries.length > BUNDLE_VALUES) throw invalidParams('values has too many entries')
      for (const [key, value] of entries) {
        if (!BUNDLE_KEY.test(key)) throw invalidParams('values must be keyed by user_config keys')
        if (
          typeof value !== 'string' ||
          value.length > BUNDLE_VALUE_CHARS ||
          value.includes('\0')
        ) {
          throw invalidParams(
            `values.${key} must be a string of at most ${BUNDLE_VALUE_CHARS} characters`,
          )
        }
      }
      return { token: o.token, values: Object.fromEntries(entries) as Record<string, string> }
    },
    'market.bundleCancel': (params) => {
      const o = fields(params)
      if (!bundleToken(o.token)) throw invalidParams('token must name a staged bundle')
      return { token: o.token }
    },
    'market.convertFolder': (params) => ({ path: absolutePath(fields(params), 'path', platform) }),
    'agents.listSessions': (params) => {
      const o = fields(params)
      const cursor = optionalString(o, 'cursor', TEXT_CHARS)
      return {
        agentId: agentId(o),
        projectPath: absolutePath(o, 'projectPath', platform),
        ...(cursor !== undefined ? { cursor } : {}),
        ...(o.allFolders === true ? { allFolders: true } : {}),
      }
    },
    'projects.list': none,
    'projects.add': folder,
    'projects.update': (params) => {
      const o = fields(params)
      const path = absolutePath(o, 'path', platform)
      let name: string | null | undefined
      if (o.name !== undefined) {
        if (o.name === null) {
          name = null
        } else if (typeof o.name === 'string') {
          if (o.name.includes('\0')) throw invalidParams('name contains a NUL character')
          if (o.name.trim().length > PROJECT_NAME_MAX) {
            throw invalidParams(t('project.nameTooLong', { max: PROJECT_NAME_MAX }))
          }
          name = o.name
        } else {
          throw invalidParams('name must be a string or null')
        }
      }
      let folders: string[] | undefined
      if (o.folders !== undefined) {
        if (!Array.isArray(o.folders)) throw invalidParams('folders must be a list')
        if (o.folders.length === 0) throw invalidParams(t('project.atLeastOneFolder'))
        if (o.folders.length > MAX_PROJECT_FOLDERS) {
          throw invalidParams(`folders holds more than ${MAX_PROJECT_FOLDERS}`)
        }
        folders = o.folders.map((item, index) => {
          if (typeof item !== 'string' || item.length === 0) {
            throw invalidParams(`folders[${index}] must be a non-empty string`)
          }
          if (item.length > PATH_CHARS) {
            throw invalidParams(
              t('validate.tooLong', { key: `folders[${index}]`, max: PATH_CHARS }),
            )
          }
          if (item.includes('\0')) throw invalidParams(`folders[${index}] contains a NUL character`)
          if (!isAbsolutePath(item, platform)) {
            throw invalidParams(`folders[${index}] must be an absolute path`)
          }
          return item
        })
      }
      let icon: ProjectIcon | null | undefined
      if (o.icon !== undefined) {
        if (o.icon === null) {
          icon = null
        } else {
          const checked = validateProjectIcon(o.icon)
          if (!checked.ok) throw invalidParams(checked.reason)
          icon = checked.icon
        }
      }
      let scripts: ProjectScript[] | undefined
      if (o.scripts !== undefined) {
        const checked = validateProjectScripts(o.scripts)
        if (!checked.ok) throw invalidParams(checked.reason)
        scripts = checked.scripts
      }
      return {
        path,
        ...(name !== undefined ? { name } : {}),
        ...(folders !== undefined ? { folders } : {}),
        ...(icon !== undefined ? { icon } : {}),
        ...(scripts !== undefined ? { scripts } : {}),
      }
    },
    'projects.remove': folder,
    'projects.archive': folder,
    'projects.unarchive': folder,
    'projects.touch': folder,
    'projects.pin': (params) => {
      const o = fields(params)
      return {
        path: o.path === null ? null : absolutePath(o, 'path', platform),
        pinned: flag(o, 'pinned'),
      }
    },
    'projects.move': (params) => {
      const o = fields(params)
      return {
        path: absolutePath(o, 'path', platform),
        before: o.before === null ? null : absolutePath(o, 'before', platform),
      }
    },
    'projects.setPinnedOrder': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.order) || o.order.length > MAX_PINNED_PROJECT_ORDER) {
        throw invalidParams(`order must be an array of at most ${MAX_PINNED_PROJECT_ORDER} entries`)
      }
      const seen = new Set<string>()
      const order: string[] = []
      for (const entry of o.order) {
        if (
          typeof entry !== 'string' ||
          entry.length === 0 ||
          entry.length > PATH_CHARS ||
          entry.includes('\0')
        ) {
          throw invalidParams('each order entry must be a valid pinned project key')
        }
        const valid =
          entry === PINNED_NO_PROJECT_KEY ||
          /^no-project:[0-9a-f]{32}$/.test(entry) ||
          /^kettu-host:[0-9a-f]{32}:[\s\S]+$/.test(entry) ||
          isAbsolutePath(entry, platform)
        if (!valid) {
          throw invalidParams('each order entry must be an absolute path or pinned folder key')
        }
        if (!seen.has(entry)) {
          seen.add(entry)
          order.push(entry)
        }
      }
      return { order }
    },
    'projects.setSessionSort': (params) => {
      const o = fields(params)
      const pinned = o.pinned === undefined ? undefined : flag(o, 'pinned')
      const rawSort = o.sort
      let sort: PinnedSessionSortMode
      let path: string | null | undefined
      if (pinned === true) {
        if (o.path !== undefined) throw invalidParams('path must be omitted when pinned is true')
        if (!isPinnedSessionSortMode(rawSort)) {
          throw invalidParams('sort must be one of pin, activity, created, name, custom')
        }
        sort = rawSort
      } else {
        if (!isSessionSortMode(rawSort)) {
          throw invalidParams('sort must be one of activity, created, name, custom')
        }
        sort = rawSort
        path = o.path === null ? null : absolutePath(o, 'path', platform)
      }
      let order: string[] | undefined
      if (o.order !== undefined) {
        if (!Array.isArray(o.order) || o.order.length > MAX_SESSION_ORDER) {
          throw invalidParams(`order must be an array of at most ${MAX_SESSION_ORDER} ids`)
        }
        const seen = new Set<string>()
        order = []
        for (const entry of o.order) {
          if (typeof entry !== 'string' || entry.length === 0 || entry.length > 200) {
            throw invalidParams('each order entry must be a non-empty string up to 200 chars')
          }
          if (!seen.has(entry)) {
            seen.add(entry)
            order.push(entry)
          }
        }
      }
      return {
        ...(path !== undefined ? { path } : {}),
        ...(pinned !== undefined ? { pinned } : {}),
        sort,
        ...(order !== undefined ? { order } : {}),
      }
    },
    'projects.noProject': none,
    'paths.complete': (params) => {
      const value = string(fields(params), 'path', PATH_CHARS)
      if (value.includes('\0')) throw invalidParams('path contains a NUL character')
      if (!isCompletablePath(value, platform)) {
        throw invalidParams('path must be an absolute path or start with ~')
      }
      return { path: value }
    },
    'paths.drives': none,
    'paths.mkdir': (params) => {
      const o = fields(params)
      const parent = string(o, 'parent', PATH_CHARS)
      if (parent.includes('\0')) throw invalidParams('parent contains a NUL character')
      if (!isCompletablePath(parent, platform)) {
        throw invalidParams('parent must be an absolute path or start with ~')
      }
      const name = string(o, 'name', FOLDER_NAME_MAX_CHARS)
      const problem = validateFolderName(name, platform)
      if (problem !== null) throw invalidParams(folderNameErrorMessage(problem))
      return { parent, name }
    },
    'sessions.list': (params) => {
      const o = params === undefined || params === null ? {} : fields(params)
      const result: HostParams<'sessions.list'> = {}
      if (o.projectPath !== undefined) {
        result.projectPath = absolutePath(o, 'projectPath', platform)
      }
      if (o.since !== undefined) {
        if (typeof o.since !== 'number' || !Number.isSafeInteger(o.since) || o.since < 0) {
          throw invalidParams('since must be a non-negative safe integer')
        }
        result.since = o.since
      }
      return result
    },
    'sessions.create': (params) => {
      const o = fields(params)
      const parentId = optionalString(o, 'parentId', ID_CHARS)
      const preparedId = optionalString(o, 'preparedId', ID_CHARS)
      const role = optionalString(o, 'role', ID_CHARS)
      const title = optionalString(o, 'title', 160)
      const language = optionalLanguageTag(o)
      const options = o.options === undefined ? undefined : configValues(o.options)
      const provider = validateOptionalSessionProvider(o.provider)
      let scope: import('@shared/routines').PermissionScope | undefined
      if (o.scope !== undefined) {
        if (!isPermissionScope(o.scope)) throw invalidParams('scope is invalid')
        scope = { level: o.scope.level, web: o.scope.web }
      }
      let permissionMode: WorkflowPermissionMode | null | undefined
      if (o.permissionMode !== undefined) {
        if (o.permissionMode === null) {
          permissionMode = null
        } else if (isWorkflowPermissionMode(o.permissionMode)) {
          permissionMode = o.permissionMode
        } else {
          throw invalidParams('permissionMode must be ask, accept-edits, auto, full-access or null')
        }
      }
      let bot: import('@shared/bots').BotSessionRef | undefined
      if (o.bot !== undefined) {
        if (!isBotSessionRef(o.bot) || o.bot.role !== 'work') {
          throw invalidParams('bot must be a valid Bot work session reference')
        }
        if (parentId !== undefined) {
          throw invalidParams('Bot work sessions cannot specify parentId')
        }
        bot = {
          botId: o.bot.botId,
          role: 'work',
          ...(o.bot.requestId !== undefined ? { requestId: o.bot.requestId } : {}),
          ...(o.bot.homeHostId !== undefined ? { homeHostId: o.bot.homeHostId } : {}),
          ...(o.bot.botName !== undefined ? { botName: o.bot.botName } : {}),
          ...(o.bot.botHandle !== undefined ? { botHandle: o.bot.botHandle } : {}),
          ...(o.bot.sourceKind !== undefined ? { sourceKind: o.bot.sourceKind } : {}),
        }
      }
      let from: FromSession | undefined
      if (o.from !== undefined) {
        const parsed = parseFromSession(o.from)
        if (!parsed) throw invalidParams('from must be a valid session origin')
        from = parsed
      }
      let remoteStartedBy: RemoteStarterRef | undefined
      if (o.remoteStartedBy !== undefined) {
        const ref = fields(o.remoteStartedBy)
        const refHostId = string(ref, 'hostId', ID_CHARS)
        const refSessionId = string(ref, 'sessionId', ID_CHARS)
        const refHostName = optionalString(ref, 'hostName', 256)
        remoteStartedBy = {
          hostId: refHostId,
          sessionId: refSessionId,
          ...(refHostName !== undefined ? { hostName: refHostName } : {}),
        }
      }
      const registerProject = optionalFlag(o, 'registerProject')
      // Only for the Bot work a home computer sends: the role file and how to deliver, at most.
      const botContext =
        bot !== undefined ? optionalString(o, 'botContext', BOT_CONTEXT_CHARS) : undefined
      return {
        agentId: agentId(o),
        // null: no project, so the host makes a scratch folder.
        projectPath: o.projectPath === null ? null : absolutePath(o, 'projectPath', platform),
        ...(parentId !== undefined ? { parentId } : {}),
        ...(options !== undefined ? { options } : {}),
        ...(provider !== undefined ? { provider } : {}),
        ...(o.prompt !== undefined ? { prompt: promptContent(o.prompt) } : {}),
        ...(o.stockMemory !== undefined ? { stockMemory: stockMemory(o.stockMemory) } : {}),
        ...(preparedId !== undefined ? { preparedId } : {}),
        ...(role !== undefined ? { role } : {}),
        ...(title !== undefined ? { title } : {}),
        ...(language !== undefined ? { language } : {}),
        ...(scope !== undefined ? { scope } : {}),
        ...(permissionMode !== undefined ? { permissionMode } : {}),
        ...(bot !== undefined ? { bot } : {}),
        ...(botContext ? { botContext } : {}),
        ...(registerProject !== undefined ? { registerProject } : {}),
        ...(from !== undefined ? { from } : {}),
        ...(remoteStartedBy !== undefined ? { remoteStartedBy } : {}),
      }
    },
    'sessions.prepare': (params) => {
      const o = fields(params)
      const parentId = optionalString(o, 'parentId', ID_CHARS)
      const options = o.options === undefined ? undefined : configValues(o.options)
      const provider = validateOptionalSessionProvider(o.provider)
      if (o.replace !== undefined && typeof o.replace !== 'boolean') {
        throw invalidParams('replace must be a boolean')
      }
      return {
        agentId: agentId(o),
        projectPath: o.projectPath === null ? null : absolutePath(o, 'projectPath', platform),
        ...(parentId !== undefined ? { parentId } : {}),
        ...(options !== undefined ? { options } : {}),
        ...(provider !== undefined ? { provider } : {}),
        ...(o.replace === true ? { replace: true } : {}),
      }
    },
    'sessions.discard': (params) => ({ sessionId: sessionId(fields(params)) }),
    'sessions.import': (params) => {
      const o = fields(params)
      return {
        agentId: agentId(o),
        projectPath: absolutePath(o, 'projectPath', platform),
        acpSessionId: string(o, 'acpSessionId', ACP_ID_CHARS),
        ...(o.fork === true ? { fork: true } : {}),
      }
    },
    'sessions.open': session,
    'sessions.snapshot': (params) => {
      const o = fields(params)
      return {
        sessionId: sessionId(o),
        ...(o.from === undefined ? {} : { from: position(o, 'from') }),
      }
    },
    'sessions.page': (params) => {
      const o = fields(params)
      return {
        sessionId: sessionId(o),
        before: position(o, 'before'),
        ...(o.from === undefined ? {} : { from: position(o, 'from') }),
      }
    },
    'sessions.entry': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ACP_ID_CHARS) }
    },
    'sessions.requests': session,
    'sessions.outline': session,
    'sessions.modelRequests': (params) => {
      const o = fields(params)
      // A byte offset into a session file, or OpenCode's base64url cursor.
      const before = optionalString(o, 'before', 1024)
      if (before !== undefined && !/^[A-Za-z0-9_-]+$/.test(before))
        throw invalidParams('before must be a position a page gave')
      return { sessionId: sessionId(o), ...(before === undefined ? {} : { before }) }
    },
    'sessions.modelRequestsOverview': session,
    'sessions.modelRequestRaw': (params) => {
      const o = fields(params)
      const raw = string(o, 'raw', RAW_HANDLE_CHARS)
      if (
        raw !== 'system' &&
        !/^\d+-\d+(,\d+-\d+)*$/.test(raw) &&
        !/^msg_[A-Za-z0-9_]+(,msg_[A-Za-z0-9_]+)*$/.test(raw)
      ) {
        throw invalidParams('raw must name records of a page')
      }
      const full = optionalFlag(o, 'full')
      return { sessionId: sessionId(o), raw, ...(full === undefined ? {} : { full }) }
    },
    'sessions.search': (params) => ({ query: string(fields(params), 'query', SEARCH_QUERY_CHARS) }),
    'sessions.find': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), query: string(o, 'query', SEARCH_QUERY_CHARS) }
    },
    'sessions.outputs': session,
    'sessions.summarizeStock': (params) => {
      const o = fields(params)
      if (!validStockSources(o.ids)) throw invalidParams('Invalid stock sources')
      return {
        ...project(o),
        ids: o.ids,
        correction: optionalString(o, 'correction', MAX_STOCK_MEMORY),
      }
    },
    'sessions.getStockMemory': session,
    'sessions.setStockMemory': (params) => {
      const o = fields(params)
      if (typeof o.revision !== 'string' || o.revision.length > 64)
        throw invalidParams('Invalid stock memory revision')
      return {
        ...session(o),
        memory: o.memory === null ? null : stockMemory(o.memory),
        revision: o.revision,
      }
    },
    'sessions.setStockSessionDate': (params) => {
      const o = fields(params)
      const rawMeta = fields(o.meta)
      const meta: StockSessionDateMeta = {}
      if (rawMeta.tradeDate !== undefined) {
        const tradeDate = string(rawMeta, 'tradeDate', 16)
        if (!isValidTradeDate(tradeDate)) {
          throw invalidParams('meta.tradeDate must be a valid YYYY-MM-DD date')
        }
        meta.tradeDate = tradeDate
      }
      if (rawMeta.phase !== undefined) {
        if (!isStockSessionPhase(rawMeta.phase)) {
          throw invalidParams('meta.phase must be pre, intraday, post or event')
        }
        meta.phase = rawMeta.phase
      }
      if (meta.tradeDate === undefined && meta.phase === undefined) {
        throw invalidParams('meta must include tradeDate or phase')
      }
      return { sessionId: sessionId(o), meta }
    },
    'sessions.outlineTitles': session,
    'sessions.translateThought': (params) => {
      const o = fields(params)
      const text = string(o, 'text', THOUGHT_TRANSLATE_MAX_CHARS)
      if (text.trim() === '') throw invalidParams(t('validate.empty', { key: 'text' }))
      const language = languageTag(o)
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ACP_ID_CHARS),
        text,
        language,
      }
    },
    'sessions.watch': session,
    'sessions.unwatch': session,
    'sessions.show': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.sessionIds)) throw invalidParams('sessionIds must be a list')
      if (o.sessionIds.length > SHOWN_SESSIONS) {
        throw invalidParams(`sessionIds holds more than ${SHOWN_SESSIONS}`)
      }
      if (o.focused !== undefined && typeof o.focused !== 'boolean') {
        throw invalidParams('focused must be a boolean')
      }
      return {
        sessionIds: o.sessionIds.map((value) => sessionId({ sessionId: value })),
        ...(o.focused !== undefined ? { focused: o.focused } : {}),
      }
    },
    'sessions.prompt': (params) => {
      const o = fields(params)
      const language = optionalLanguageTag(o)
      return {
        sessionId: sessionId(o),
        content: promptContent(o.content),
        ...(language !== undefined ? { language } : {}),
      }
    },
    'sessions.attachEarly': session,
    'sessions.cancel': session,
    'sessions.runningWork': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.sessionIds)) throw invalidParams('sessionIds must be a list')
      if (o.sessionIds.length > STAKED_SESSIONS) {
        throw invalidParams(`sessionIds holds more than ${STAKED_SESSIONS}`)
      }
      return {
        sessionIds: o.sessionIds.map((value) => sessionId({ sessionId: value })),
      }
    },
    'sessions.usages': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.sessionIds)) throw invalidParams('sessionIds must be a list')
      if (o.sessionIds.length > STAKED_SESSIONS) {
        throw invalidParams(`sessionIds holds more than ${STAKED_SESSIONS}`)
      }
      return {
        sessionIds: o.sessionIds.map((value) => sessionId({ sessionId: value })),
      }
    },
    'sessions.idleRelease': none,
    'host.load.watch': none,
    'host.load.unwatch': none,
    'sessions.stopTask': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), taskId: string(o, 'taskId', ID_CHARS) }
    },
    'sessions.taskOutput': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), taskId: string(o, 'taskId', ID_CHARS) }
    },
    'sessions.taskLog': (params) => {
      const o = fields(params)
      const maxBytes =
        o.maxBytes === undefined
          ? undefined
          : (() => {
              const v = nonNegInt(o, 'maxBytes')
              if (v < 1024 || v > 512 * 1024) {
                throw invalidParams('maxBytes must be between 1024 and 524288')
              }
              return v
            })()
      const beforeOffset = o.beforeOffset === undefined ? undefined : nonNegInt(o, 'beforeOffset')
      return {
        sessionId: sessionId(o),
        taskId: string(o, 'taskId', ID_CHARS),
        ...(maxBytes !== undefined ? { maxBytes } : {}),
        ...(beforeOffset !== undefined ? { beforeOffset } : {}),
      }
    },
    'sessions.retry': (params) => {
      const resumePartial = optionalFlag(fields(params), 'resumePartial')
      return { ...session(params), ...(resumePartial !== undefined ? { resumePartial } : {}) }
    },
    'sessions.cancelContinue': session,
    'sessions.resumeInterrupted': session,
    'sessions.dismissInterrupted': session,
    'sessions.rewind': (params) => {
      const o = fields(params)
      // An empty composer keeps nothing for Put back.
      const draft = Array.isArray(o.draft) && o.draft.length === 0 ? [] : promptContent(o.draft)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ACP_ID_CHARS), draft }
    },
    'sessions.putBack': session,
    'sessions.previewUndoTurn': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.toolIds) || o.toolIds.length === 0) {
        throw invalidParams('toolIds must be a non-empty list')
      }
      if (o.toolIds.length > TURN_UNDO_TOOL_LIMIT) {
        throw invalidParams(`toolIds must have at most ${TURN_UNDO_TOOL_LIMIT} items`)
      }
      const toolIds = o.toolIds.map((item, idx) => {
        if (typeof item !== 'string' || item === '' || item.length > ACP_ID_CHARS) {
          throw invalidParams(`toolIds[${idx}] must be a non-empty string`)
        }
        return item
      })
      return { sessionId: sessionId(o), toolIds }
    },
    'sessions.undoTurn': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.toolIds) || o.toolIds.length === 0) {
        throw invalidParams('toolIds must be a non-empty list')
      }
      if (o.toolIds.length > TURN_UNDO_TOOL_LIMIT) {
        throw invalidParams(`toolIds must have at most ${TURN_UNDO_TOOL_LIMIT} items`)
      }
      const toolIds = o.toolIds.map((item, idx) => {
        if (typeof item !== 'string' || item === '' || item.length > ACP_ID_CHARS) {
          throw invalidParams(`toolIds[${idx}] must be a non-empty string`)
        }
        return item
      })
      if (!Array.isArray(o.expectedDigests)) {
        throw invalidParams('expectedDigests must be a list')
      }
      if (o.expectedDigests.length > TURN_UNDO_DIGEST_LIMIT) {
        throw invalidParams(`expectedDigests must have at most ${TURN_UNDO_DIGEST_LIMIT} items`)
      }
      const expectedDigests: TurnUndoFileDigest[] = o.expectedDigests.map((raw, idx) => {
        const item = fields(raw)
        if (
          typeof item.path !== 'string' ||
          item.path === '' ||
          item.path.length > TURN_UNDO_PATH_CHARS ||
          item.path.includes('\0')
        ) {
          throw invalidParams(`expectedDigests[${idx}].path must be a valid path string`)
        }
        if (typeof item.exists !== 'boolean') {
          throw invalidParams(`expectedDigests[${idx}].exists must be a boolean`)
        }
        const sha256 = item.sha256
        if (sha256 !== null && (typeof sha256 !== 'string' || !SHA256_HEX.test(sha256))) {
          throw invalidParams(`expectedDigests[${idx}].sha256 must be a sha256 hex digest or null`)
        }
        const size = item.size
        if (
          size !== null &&
          (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0)
        ) {
          throw invalidParams(`expectedDigests[${idx}].size must be a non-negative integer or null`)
        }
        return { path: item.path, exists: item.exists, sha256, size }
      })
      return { sessionId: sessionId(o), toolIds, expectedDigests }
    },
    'sessions.sideAsk': (params) => {
      const o = fields(params)
      const question = string(o, 'question', SIDE_QUESTION_CHARS)
      if (question.trim() === '') throw invalidParams('question must not be blank')
      const quote = optionalString(o, 'quote', SIDE_QUOTE_CHARS)
      return {
        sessionId: sessionId(o),
        question,
        ...(quote === undefined ? {} : { quote }),
        ...(o.agentId === undefined ? {} : { agentId: agentId(o) }),
      }
    },
    'sessions.sideStop': session,
    'sessions.sideClear': (params) => {
      const o = fields(params)
      if (o.undo !== undefined && typeof o.undo !== 'boolean') {
        throw invalidParams('undo must be a boolean')
      }
      return { sessionId: sessionId(o), ...(o.undo === true ? { undo: true } : {}) }
    },
    'sessions.sideAgents': session,
    'sessions.fork': (params) => {
      const o = fields(params)
      const entryId = optionalString(o, 'entryId', ACP_ID_CHARS)
      return {
        sessionId: sessionId(o),
        ...(entryId === undefined ? {} : { entryId }),
      }
    },
    'sessions.branches': session,
    'sessions.switchBranch': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), branchId: string(o, 'branchId', ACP_ID_CHARS) }
    },
    'sessions.switchAgent': (params) => {
      const o = fields(params)
      if (o.summarize !== undefined && typeof o.summarize !== 'boolean') {
        throw invalidParams('summarize must be a boolean')
      }
      const options = o.options === undefined ? undefined : configValues(o.options)
      const provider = validateOptionalSessionProvider(o.provider)
      const language = optionalLanguageTag(o)
      return {
        sessionId: sessionId(o),
        agentId: agentId(o),
        content: promptContent(o.content),
        ...(options !== undefined ? { options } : {}),
        ...(provider !== undefined ? { provider } : {}),
        ...(optionalFlag(o, 'recoverTurn') ? { recoverTurn: true } : {}),
        ...(o.summarize === true ? { summarize: true } : {}),
        ...(language !== undefined ? { language } : {}),
      }
    },
    'sessions.delegateAgents': session,
    'sessions.delegate': (params) => {
      const o = fields(params)
      const mode = optionalString(o, 'mode', START_MODE_CHARS)
      const title = optionalString(o, 'title', TITLE_CHARS)
      if (title !== undefined && title.trim() === '') {
        throw invalidParams('title must not be blank')
      }
      const language = optionalLanguageTag(o)
      return {
        sessionId: sessionId(o),
        agentId: agentId(o),
        content: promptContent(o.content),
        ...(mode !== undefined ? { mode } : {}),
        ...(title !== undefined ? { title } : {}),
        ...(language !== undefined ? { language } : {}),
      }
    },
    'sessions.recordRemoteDelegation': (params) => {
      const o = fields(params)
      const phase = o.phase
      if (phase !== 'started' && phase !== 'report') {
        throw invalidParams('phase must be started or report')
      }
      const targetHostId = o.targetHostId === null ? null : string(o, 'targetHostId', ID_CHARS)
      const targetHostPlatform = optionalString(o, 'targetHostPlatform', 64)
      const targetProjectPath =
        o.targetProjectPath === null ? null : string(o, 'targetProjectPath', PATH_CHARS)
      const targetProjectName =
        o.targetProjectName === null ? null : string(o, 'targetProjectName', 512)
      const promptPreview = optionalString(o, 'promptPreview', 512)
      const summary = optionalString(o, 'summary', TEXT_CHARS)
      const error = optionalString(o, 'error', TEXT_CHARS)
      let outcome: 'completed' | 'stopped' | 'failed' | undefined
      if (o.outcome !== undefined) {
        if (o.outcome !== 'completed' && o.outcome !== 'stopped' && o.outcome !== 'failed') {
          throw invalidParams('outcome must be completed, stopped, or failed')
        }
        outcome = o.outcome
      }
      if (phase === 'report' && outcome === undefined) {
        throw invalidParams('outcome is required when phase is report')
      }
      let at: number | undefined
      if (o.at !== undefined) {
        if (typeof o.at !== 'number' || !Number.isFinite(o.at) || o.at <= 0) {
          throw invalidParams('at must be a positive finite timestamp')
        }
        at = o.at
      }
      return {
        sessionId: sessionId(o),
        delegationId: string(o, 'delegationId', ID_CHARS),
        phase,
        targetHostId,
        targetHostName: string(o, 'targetHostName', 256),
        ...(targetHostPlatform !== undefined ? { targetHostPlatform } : {}),
        targetSessionId: string(o, 'targetSessionId', ID_CHARS),
        targetProjectPath,
        targetProjectName,
        targetAgentId: agentId(o, 'targetAgentId'),
        targetAgentName: string(o, 'targetAgentName', 256),
        targetTitle: string(o, 'targetTitle', 512),
        ...(promptPreview !== undefined ? { promptPreview } : {}),
        ...(outcome !== undefined ? { outcome } : {}),
        ...(summary !== undefined ? { summary } : {}),
        ...(error !== undefined ? { error } : {}),
        ...(at !== undefined ? { at } : {}),
      }
    },
    'sessions.toolCatalog': (params) => {
      if (params === undefined || params === null) return {}
      const o = fields(params)
      return o.agentId === undefined ? {} : { agentId: agentId(o, 'agentId') }
    },
    'sessions.toolInspect': session,
    'sessions.toolHistory': session,
    'sessions.toolSend': (params) => {
      const o = fields(params)
      const text = string(o, 'text', PROMPT_BYTES)
      let from: FromSession | undefined
      if (o.from !== undefined) {
        const parsed = parseFromSession(o.from)
        if (!parsed) throw invalidParams('from must be a valid session origin')
        from = parsed
      }
      if (o.now !== undefined && typeof o.now !== 'boolean') {
        throw invalidParams('now must be a boolean')
      }
      return {
        sessionId: sessionId(o),
        text,
        ...(from !== undefined ? { from } : {}),
        ...(o.now !== undefined ? { now: o.now } : {}),
      }
    },
    'sessions.botSend': (params) => {
      const o = fields(params)
      const from = parseFromSession(o.from)
      if (!from?.bot) throw invalidParams('from must be a valid session origin naming its Bot')
      return { sessionId: sessionId(o), text: string(o, 'text', PROMPT_BYTES), from }
    },
    'sessions.toolStop': (params) => {
      const o = fields(params)
      if (o.cascade !== undefined && typeof o.cascade !== 'boolean') {
        throw invalidParams('cascade must be a boolean')
      }
      return {
        sessionId: sessionId(o),
        ...(o.cascade !== undefined ? { cascade: o.cascade } : {}),
      }
    },
    'sessions.toolArchive': (params) => {
      const o = fields(params)
      const subSessions = optionalFlag(o, 'subSessions')
      return { sessionId: sessionId(o), ...(subSessions === undefined ? {} : { subSessions }) }
    },
    'sessions.toolRename': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), title: o.title === null ? null : string(o, 'title', 200) }
    },
    'sessions.toolMarkRead': session,
    'sessions.toolRespondPermission': (params) => permissionResponseParams(params),
    'sessions.setBotWorkVisibility': (params) => {
      const o = fields(params)
      if (o.visibility !== 'project' && o.visibility !== 'bot_private')
        throw invalidParams('Invalid Bot work visibility')
      return { sessionId: sessionId(o), visibility: o.visibility }
    },
    'sessions.copyBotWork': session,
    'sessions.deleteBotWork': session,
    'sessions.botWorkDelivery': (params) => {
      const o = fields(params)
      const id = sessionId(o)
      if (o.op === 'read') return { sessionId: id, op: 'read' as const }
      if (o.op === 'clean') {
        if (o.why !== 'merged' && o.why !== 'discarded') {
          throw invalidParams('why must be merged or discarded')
        }
        return { sessionId: id, op: 'clean' as const, why: o.why }
      }
      if (o.op === 'sync') {
        const delivery = parseBotDelivery(o.delivery)
        if (!delivery) throw invalidParams('delivery must be a Bot delivery')
        return { sessionId: id, op: 'sync' as const, delivery }
      }
      throw invalidParams('op must be read, sync or clean')
    },
    'sessions.dispatchRemote': (params) => {
      const o = fields(params)
      const originSessionId = string(o, 'originSessionId', ID_CHARS)
      const targetHostId = o.targetHostId === null ? null : string(o, 'targetHostId', ID_CHARS)
      const targetHostName = optionalString(o, 'targetHostName', 256)
      const rawPlatform = optionalString(o, 'targetHostPlatform', 32)
      let targetHostPlatform: Platform | undefined
      if (rawPlatform !== undefined) {
        if (rawPlatform !== 'darwin' && rawPlatform !== 'linux' && rawPlatform !== 'win32') {
          throw invalidParams('targetHostPlatform must be darwin, linux, or win32')
        }
        targetHostPlatform = rawPlatform
      }
      const targetProjectPath =
        o.targetProjectPath === null ? null : string(o, 'targetProjectPath', PATH_CHARS)
      const targetProjectName =
        o.targetProjectName === undefined || o.targetProjectName === null
          ? null
          : string(o, 'targetProjectName', 512)
      const targetAgentName = optionalString(o, 'targetAgentName', 256)
      const taskText = string(o, 'taskText', PROMPT_BYTES)
      const promptText = string(o, 'promptText', PROMPT_BYTES)
      const mode = optionalString(o, 'mode', START_MODE_CHARS)
      const language = optionalLanguageTag(o)
      return {
        originSessionId,
        targetHostId,
        ...(targetHostName !== undefined ? { targetHostName } : {}),
        ...(targetHostPlatform !== undefined ? { targetHostPlatform } : {}),
        targetProjectPath,
        ...(o.targetProjectName !== undefined ? { targetProjectName } : {}),
        targetAgentId: agentId(o, 'targetAgentId'),
        ...(targetAgentName !== undefined ? { targetAgentName } : {}),
        taskText,
        promptText,
        ...(mode !== undefined ? { mode } : {}),
        ...(language !== undefined ? { language } : {}),
      }
    },
    'sessions.context': session,
    'sessions.contextEstimates': session,
    'sessions.queue': (params) => {
      const o = fields(params)
      if (o.comments !== undefined && !isQueuedComments(o.comments)) {
        throw invalidParams(
          `comments must be a count from 1 and a text of 1 to ${QUEUED_COMMENTS_TEXT} characters`,
        )
      }
      const language = optionalLanguageTag(o)
      return {
        sessionId: sessionId(o),
        content: promptContent(o.content),
        ...(o.comments === undefined
          ? {}
          : { comments: { count: o.comments.count, text: o.comments.text } }),
        ...(language !== undefined ? { language } : {}),
      }
    },
    'sessions.runCommand': () => {
      throw invalidParams('Built-in terminals have been removed')
    },
    'sessions.runProjectScript': () => {
      throw invalidParams('Built-in terminals have been removed')
    },
    'sessions.unqueue': (params) => {
      const o = fields(params)
      if (o.holdForUndo !== undefined && typeof o.holdForUndo !== 'boolean') {
        throw invalidParams('holdForUndo must be a boolean')
      }
      return {
        sessionId: sessionId(o),
        itemId: string(o, 'itemId', ID_CHARS),
        ...(o.holdForUndo === true ? { holdForUndo: true } : {}),
      }
    },
    'sessions.restoreUnqueued': queueItem,
    'sessions.discardUnqueued': queueItem,
    'sessions.steer': queueItem,
    'sessions.sendNow': queueItem,
    'sessions.resumeQueue': session,
    'sessions.blob': (params) => {
      const o = fields(params)
      const hash = string(o, 'hash', 64)
      if (!HASH.test(hash)) throw invalidParams('hash must be a SHA-256 in hex')
      return { sessionId: sessionId(o), hash }
    },
    'sessions.setConfigOption': (params) => {
      const o = fields(params)
      const value = o.value
      if (typeof value !== 'boolean' && typeof value !== 'string') {
        throw invalidParams('value must be a string or a boolean')
      }
      if (typeof value === 'string' && (value.length === 0 || value.length > TEXT_CHARS)) {
        throw invalidParams(`value must be 1 to ${TEXT_CHARS} characters`)
      }
      return { sessionId: sessionId(o), optionId: string(o, 'optionId', ID_CHARS), value }
    },
    'sessions.refreshModels': session,
    'sessions.applyMcp': session,
    'sessions.mcpServers': session,
    'sessions.mcpServer': (params) => {
      const o = fields(params)
      const action = o.action
      if (action !== 'reconnect' && action !== 'off' && action !== 'on') {
        throw invalidParams('action must be reconnect, off or on')
      }
      return { sessionId: sessionId(o), serverId: libraryServerId(o), action }
    },
    'sessions.rename': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), title: o.title === null ? null : string(o, 'title', 200) }
    },
    'sessions.regenerateTitle': (params) => {
      const o = fields(params)
      const language = optionalLanguageTag(o)
      return { sessionId: sessionId(o), ...(language === undefined ? {} : { language }) }
    },
    'sessions.close': session,
    'sessions.pin': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), pinned: flag(o, 'pinned') }
    },
    'sessions.archive': (params) => {
      const o = fields(params)
      const subSessions = optionalFlag(o, 'subSessions')
      return { sessionId: sessionId(o), ...(subSessions === undefined ? {} : { subSessions }) }
    },
    'sessions.unarchive': session,
    'sessions.markUnread': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), unread: flag(o, 'unread') }
    },
    'sessions.delete': session,
    'sessions.takeReturned': (params) => {
      const o = fields(params)
      if (o.sessionId === undefined) return {}
      return { sessionId: o.sessionId === null ? null : sessionId(o) }
    },
    'sessions.removeEmpty': (params) => {
      const keep = fields(params).keep
      if (!Array.isArray(keep) || keep.length > KEPT_SESSIONS) {
        throw invalidParams(`keep must be an array of at most ${KEPT_SESSIONS} session ids`)
      }
      return {
        keep: keep.map((id: unknown, index) => {
          if (typeof id !== 'string' || id.length === 0 || id.length > ID_CHARS) {
            throw invalidParams(`keep[${index}] must be a session id`)
          }
          return id
        }),
      }
    },
    'sessions.removeAll': none,
    'routines.list': none,
    'routines.create': (params) => routineDraft(params, platform),
    'routines.update': (params) => {
      const o = fields(params)
      return { routineId: routineId(o), changes: routineChanges(o.changes, platform) }
    },
    'routines.delete': (params) => ({ routineId: routineId(fields(params)) }),
    'routines.runNow': (params) => ({ routineId: routineId(fields(params)) }),
    'routines.answerChange': (params) => {
      const o = fields(params)
      if (o.decision !== 'confirm' && o.decision !== 'decline') {
        throw invalidParams('decision must be confirm or decline')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'routines.cancelRun': (params) => ({ runId: string(fields(params), 'runId', ID_CHARS) }),
    'routines.runs': (params) => {
      const o = fields(params)
      return {
        routineId: routineId(o),
        ...(o.before === undefined ? {} : { before: position(o, 'before') }),
      }
    },
    'routines.markSeen': (params) => ({ routineId: routineId(fields(params)) }),
    'bots.list': none,
    'bots.get': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.show': (params) => {
      const o = fields(params)
      return {
        botId: o.botId === null ? null : string(o, 'botId', ID_CHARS),
        ...(o.chatSessionId === undefined || o.chatSessionId === null
          ? {}
          : { chatSessionId: string(o, 'chatSessionId', ID_CHARS) }),
      }
    },
    'bots.create': (params) => botDraft(params),
    'bots.update': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        changes: botChanges(o.changes),
      }
    },
    'bots.delete': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        ...(o.keepSessions === undefined ? {} : { keepSessions: flag(o, 'keepSessions') }),
      }
    },
    'bots.export': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.setPaused': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), paused: flag(o, 'paused') }
    },
    'bots.sendMain': (params) => {
      const o = fields(params)
      const text = boundedText(o, 'text', TEXT_CHARS)
      const content = o.content === undefined ? undefined : promptContent(o.content)
      if (content === undefined && text.trim() === '') {
        throw invalidParams(t('validate.promptEmpty'))
      }
      return {
        botId: string(o, 'botId', ID_CHARS),
        text,
        ...(content === undefined ? {} : { content }),
        ...(o.sourceSessionId === undefined
          ? {}
          : { sourceSessionId: string(o, 'sourceSessionId', ID_CHARS) }),
        ...(o.sourceHostId === undefined
          ? {}
          : {
              sourceHostId: o.sourceHostId === null ? null : string(o, 'sourceHostId', ID_CHARS),
            }),
        ...(o.start === undefined ? {} : { start: botChatStart(o.start) }),
      }
    },
    'bots.resetMain': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.newChat': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.sendChat': (params) => {
      const o = fields(params)
      const text = boundedText(o, 'text', TEXT_CHARS)
      const content = o.content === undefined ? undefined : promptContent(o.content)
      if (content === undefined && text.trim() === '') {
        throw invalidParams(t('validate.promptEmpty'))
      }
      return {
        botId: string(o, 'botId', ID_CHARS),
        chatId: string(o, 'chatId', ID_CHARS),
        text,
        ...(content === undefined ? {} : { content }),
        ...(o.start === undefined ? {} : { start: botChatStart(o.start) }),
      }
    },
    'bots.archiveChat': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), chatId: string(o, 'chatId', ID_CHARS) }
    },
    'bots.deleteChat': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), chatId: string(o, 'chatId', ID_CHARS) }
    },
    'bots.renameChat': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        chatId: string(o, 'chatId', ID_CHARS),
        title: typeof o.title === 'string' ? o.title.trim().slice(0, BOT_CHAT_TITLE_CHARS) : '',
      }
    },
    'bots.setDefaultChat': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), chatId: string(o, 'chatId', ID_CHARS) }
    },
    'bots.restoreChat': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), chatId: string(o, 'chatId', ID_CHARS) }
    },
    'bots.setChatLevel': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        chatId: string(o, 'chatId', ID_CHARS),
        level: grantLevel(o.level),
      }
    },
    'bots.dispatch': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        targetHostId: o.targetHostId === null ? null : string(o, 'targetHostId', ID_CHARS),
        projectPath: string(o, 'projectPath', PATH_CHARS),
        title: string(o, 'title', 160),
        prompt: string(o, 'prompt', 40_000),
        ...(o.agentId === undefined ? {} : { agentId: agentId(o) }),
        ...(o.model === undefined
          ? {}
          : { model: o.model === null ? null : string(o, 'model', 200) }),
        ...(o.sourceSessionId === undefined
          ? {}
          : { sourceSessionId: string(o, 'sourceSessionId', ID_CHARS) }),
        ...(o.sourceHostId === undefined
          ? {}
          : {
              sourceHostId: o.sourceHostId === null ? null : string(o, 'sourceHostId', ID_CHARS),
            }),
      }
    },
    'bots.retryPending': (params) => ({ requestId: string(fields(params), 'requestId', ID_CHARS) }),
    'bots.cancelRequest': (params) => ({
      requestId: string(fields(params), 'requestId', ID_CHARS),
    }),
    'bots.deliveryAction': (params) => {
      const o = fields(params)
      if (!isBotDeliveryAction(o.action)) throw invalidParams('action is not a delivery action.')
      return { requestId: string(o, 'requestId', ID_CHARS), action: o.action }
    },
    'bots.moveRequest': (params) => {
      const o = fields(params)
      return {
        requestId: string(o, 'requestId', ID_CHARS),
        hostId: o.hostId === null ? null : string(o, 'hostId', ID_CHARS),
      }
    },
    'bots.moveToFront': (params) => ({
      requestId: string(fields(params), 'requestId', ID_CHARS),
    }),
    'bots.moveHome': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), hostId: string(o, 'hostId', ID_CHARS) }
    },
    'bots.archiveDone': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.archiveRequests': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.requestIds) || o.requestIds.length > 200) {
        throw invalidParams('requestIds must be an array of at most 200 request IDs')
      }
      const requestIds: string[] = []
      for (const item of o.requestIds) {
        if (typeof item !== 'string' || item.trim().length === 0 || item.length > ID_CHARS) {
          throw invalidParams('Each requestId must be a non-empty string')
        }
        requestIds.push(item.trim())
      }
      return { requestIds }
    },
    'bots.cleanupRequests': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.requestIds) || o.requestIds.length > 200) {
        throw invalidParams('requestIds must be an array of at most 200 request IDs')
      }
      const requestIds: string[] = []
      for (const item of o.requestIds) {
        if (typeof item !== 'string' || item.trim().length === 0 || item.length > ID_CHARS) {
          throw invalidParams('Each requestId must be a non-empty string')
        }
        requestIds.push(item.trim())
      }
      return { requestIds }
    },
    'bots.unarchiveRequests': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.requestIds) || o.requestIds.length > 200) {
        throw invalidParams('requestIds must be an array of at most 200 request IDs')
      }
      const requestIds: string[] = []
      for (const item of o.requestIds) {
        if (typeof item !== 'string' || item.trim().length === 0 || item.length > ID_CHARS) {
          throw invalidParams('Each requestId must be a non-empty string')
        }
        requestIds.push(item.trim())
      }
      return { requestIds }
    },
    'bots.answerChange': (params) => {
      const o = fields(params)
      if (o.decision !== 'confirm' && o.decision !== 'decline') {
        throw invalidParams('decision must be confirm or decline')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
        ...(o.keepSessions === undefined ? {} : { keepSessions: flag(o, 'keepSessions') }),
        ...(o.createdBotId === undefined
          ? {}
          : { createdBotId: string(o, 'createdBotId', ID_CHARS) }),
      }
    },
    'bots.dismissIdle': (params) => {
      const o = fields(params)
      if (!Array.isArray(o.botIds) || o.botIds.length > 200) {
        throw invalidParams('botIds must be an array of at most 200 Bot IDs')
      }
      const botIds: string[] = []
      for (const item of o.botIds) {
        if (typeof item !== 'string' || item.trim().length === 0 || item.length > ID_CHARS) {
          throw invalidParams('Each botId must be a non-empty string')
        }
        botIds.push(item.trim())
      }
      return { botIds }
    },
    'bots.uploadAvatar': (params) => {
      const o = fields(params)
      const mime = o.mimeType
      if (
        typeof mime !== 'string' ||
        !(BOT_AVATAR_MIME_TYPES as readonly string[]).includes(mime)
      ) {
        throw invalidParams('mimeType must be image/webp, image/png or image/jpeg')
      }
      const dataBase64 = string(o, 'dataBase64', 120_000)
      let crop: { x: number; y: number; scale: number } | undefined
      if (o.crop !== undefined) {
        const c = fields(o.crop)
        if (
          typeof c.x !== 'number' ||
          typeof c.y !== 'number' ||
          typeof c.scale !== 'number' ||
          !Number.isFinite(c.x) ||
          !Number.isFinite(c.y) ||
          !Number.isFinite(c.scale)
        ) {
          throw invalidParams('crop must have numeric x, y and scale')
        }
        crop = { x: c.x, y: c.y, scale: c.scale }
      }
      return {
        botId: string(o, 'botId', ID_CHARS),
        mimeType: mime as BotAvatarMimeType,
        dataBase64,
        ...(crop ? { crop } : {}),
      }
    },
    'bots.readAvatar': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.listTargets': (params) => {
      if (params === undefined || params === null) return undefined
      const o = fields(params)
      const botId = optionalString(o, 'botId', ID_CHARS)
      return botId === undefined ? undefined : { botId }
    },
    'bots.checkFolder': (params) => {
      const o = fields(params)
      const rawPath = string(o, 'path', PATH_CHARS)
      if (!rawPath.trim() || rawPath.includes('\0')) {
        throw invalidParams('path must be a non-empty folder path')
      }
      return {
        hostId: o.hostId === null ? null : string(o, 'hostId', ID_CHARS),
        path: rawPath,
      }
    },
    'bots.handoff': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        sessionId: sessionId(o),
        text: string(o, 'text', TEXT_CHARS),
        ...(o.contextSummary === undefined
          ? {}
          : { contextSummary: boundedText(o, 'contextSummary', 8_000) }),
      }
    },
    'bots.detachSession': (params) => ({ sessionId: sessionId(fields(params)) }),
    'bots.copyAsMySession': (params) => ({ sessionId: sessionId(fields(params)) }),
    'bots.channelsList': none,
    'bots.channelConfigure': (params) => {
      const o = fields(params)
      const channelKey = string(o, 'channelKey', 160)
      if (!parseBotChannelKey(channelKey)) {
        throw invalidParams('channelKey must be a plugin Bot channel key')
      }
      const rawConfig = fields(o.config)
      const normalized = normalizeBotChannelConfig(rawConfig)
      const config: Partial<BotChannelConfig> = {}
      if ('enabled' in rawConfig) config.enabled = normalized.enabled
      if ('defaultBotId' in rawConfig) config.defaultBotId = normalized.defaultBotId
      if ('ownerIds' in rawConfig) config.ownerIds = normalized.ownerIds
      if ('allowGroupMention' in rawConfig) config.allowGroupMention = normalized.allowGroupMention
      if ('allowedChatIds' in rawConfig) config.allowedChatIds = normalized.allowedChatIds
      return { channelKey, config }
    },
    'bots.channelBind': (params) => {
      const o = fields(params)
      const botId = string(o, 'botId', ID_CHARS)
      const channelKey = string(o, 'channelKey', 160)
      if (!parseBotChannelKey(channelKey)) {
        throw invalidParams('channelKey must be a plugin Bot channel key')
      }
      const raw = fields(o.binding)
      const binding: BotChannelBindingPatch = {}
      if ('enabled' in raw) binding.enabled = raw.enabled === true
      if ('replyMode' in raw) {
        // Clients from before group replies could wait sent `summary` or `full`: sent at that length.
        if (isBotChannelReplyLength(raw.replyMode)) {
          binding.replyMode = 'auto'
          binding.replyLength = raw.replyMode
        } else if (isBotChannelReplySend(raw.replyMode)) {
          binding.replyMode = raw.replyMode
        } else {
          throw invalidParams('replyMode must be review_first, auto or kettu_only')
        }
      }
      if ('replyLength' in raw) {
        if (!isBotChannelReplyLength(raw.replyLength)) {
          throw invalidParams('replyLength must be summary or full')
        }
        binding.replyLength = raw.replyLength
      }
      if ('start' in raw) {
        if (raw.start === null) binding.start = null
        else {
          const start = botChatStart(raw.start)
          if (!start.agentId) throw invalidParams('start must name an agent')
          binding.start = start
        }
      }
      if ('project' in raw) {
        if (raw.project === null) binding.project = null
        else {
          const project = parseBotChannelProject(raw.project)
          if (!project) throw invalidParams('project must name a host and a path')
          binding.project = project
        }
      }
      if ('scope' in raw) {
        const normalized = normalizeBotChannels({
          [channelKey]: { enabled: true, scope: raw.scope },
        })
        binding.scope = normalized[channelKey]?.scope ?? []
      }
      if (raw.maxLevel !== undefined) binding.maxLevel = externalMaxLevel(raw.maxLevel)
      return { botId, channelKey, binding }
    },
    'bots.channelTest': (params) => {
      const o = fields(params)
      const botId = optionalString(o, 'botId', ID_CHARS)
      return { channelKey: botChannelKeyField(o), ...(botId ? { botId } : {}) }
    },
    'bots.channelPairStart': (params) => {
      const o = fields(params)
      const botId = optionalString(o, 'botId', ID_CHARS)
      return { channelKey: botChannelKeyField(o), ...(botId ? { botId } : {}) }
    },
    'bots.channelConnect': (params) => {
      const o = fields(params)
      const raw = fields(o.credentials)
      const entries = Object.entries(raw)
      if (entries.length > 16) throw invalidParams('Too many credentials')
      const credentials: Record<string, string> = {}
      for (const [key, value] of entries) {
        if (!/^[a-z][a-zA-Z0-9_]{0,63}$/.test(key) || typeof value !== 'string') {
          throw invalidParams('credentials must be texts by field key')
        }
        if (value.length > 4096) throw invalidParams(`${key} is too long`)
        credentials[key] = value
      }
      return {
        botId: string(o, 'botId', ID_CHARS),
        channelKey: botChannelKeyField(o),
        credentials,
      }
    },
    'bots.channelDisconnect': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), channelKey: botChannelKeyField(o) }
    },
    'bots.channelOwnerUnbind': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        channelKey: botChannelKeyField(o),
        ownerId: string(o, 'ownerId', 200),
      }
    },
    'bots.channelGroupAnswer': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        channelKey: botChannelKeyField(o),
        chatId: string(o, 'chatId', 200),
        join: flag(o, 'join'),
      }
    },
    'bots.channelGroupRemove': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        channelKey: botChannelKeyField(o),
        chatId: string(o, 'chatId', 200),
      }
    },
    'bots.channelReplyAnswer': (params) => {
      const o = fields(params)
      if (o.action !== 'send' && o.action !== 'keep') {
        throw invalidParams('action must be send or keep')
      }
      return {
        botId: string(o, 'botId', ID_CHARS),
        replyId: string(o, 'replyId', ID_CHARS),
        action: o.action,
        ...(o.text === undefined ? {} : { text: string(o, 'text', BOT_CHANNEL_REPLY_CHARS) }),
      }
    },
    'bots.webhookCreate': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        webhook: botWebhookInput(o.webhook, false) as BotWebhookInput,
      }
    },
    'bots.webhookUpdate': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        webhookId: webhookId(o),
        changes: botWebhookInput(o.changes, true),
      }
    },
    'bots.webhookRotate': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), webhookId: webhookId(o) }
    },
    'bots.webhookRemove': (params) => {
      const o = fields(params)
      return { botId: string(o, 'botId', ID_CHARS), webhookId: webhookId(o) }
    },
    'bots.workspaceList': (params) => {
      const o = fields(params)
      const rel = optionalBotWorkspacePath(o, 'path', platform)
      return {
        botId: string(o, 'botId', ID_CHARS),
        ...(rel === undefined ? {} : { path: rel }),
      }
    },
    'bots.workspaceRead': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        path: botWorkspacePath(o, 'path', platform),
      }
    },
    'bots.workspaceClean': (params) => {
      const o = fields(params)
      const rel = optionalBotWorkspacePath(o, 'path', platform)
      return {
        botId: string(o, 'botId', ID_CHARS),
        ...(rel === undefined ? {} : { path: rel }),
      }
    },
    'bots.workspaceReveal': (params) => {
      const o = fields(params)
      const rel = optionalBotWorkspacePath(o, 'path', platform)
      return {
        botId: string(o, 'botId', ID_CHARS),
        ...(rel === undefined ? {} : { path: rel }),
      }
    },
    'bots.spaceList': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.spaceAdd': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        name: string(o, 'name', TEXT_CHARS),
        bytes: bytes(o, 'bytes', BOT_SPACE_ADD_MAX_BYTES),
      }
    },
    'bots.memoryProposals': (params) => ({ botId: string(fields(params), 'botId', ID_CHARS) }),
    'bots.answerMemoryProposal': (params) => {
      const o = fields(params)
      return {
        botId: string(o, 'botId', ID_CHARS),
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: memoryDecision(o),
      }
    },
    'plugins.list': none,
    'plugins.inspect': (params) => ({ source: pluginSource(fields(params).source, platform) }),
    'plugins.install': pluginToken,
    'plugins.discard': pluginToken,
    'plugins.uninstall': installedPlugin,
    'plugins.setEnabled': (params) => ({
      ...installedPlugin(params),
      enabled: flag(fields(params), 'enabled'),
    }),
    'plugins.setSetting': (params) => {
      const o = fields(params)
      const value = o.value
      if (typeof value !== 'boolean' && typeof value !== 'string') {
        throw invalidParams('value must be a text or true or false')
      }
      if (typeof value === 'string' && value.length > PLUGIN_SETTING_CHARS) {
        throw invalidParams(t('validate.tooLong', { key: 'value', max: PLUGIN_SETTING_CHARS }))
      }
      return { ...installedPlugin(params), key: pluginSettingKey(o), value }
    },
    'plugins.setSecret': (params) => {
      const o = fields(params)
      const value = o.value ?? null
      if (value !== null && typeof value !== 'string') {
        throw invalidParams('value must be a text, or null to clear the secret')
      }
      if (value !== null && Buffer.byteLength(value) > PLUGIN_SECRET_BYTES) {
        throw invalidParams(t('validate.tooLong', { key: 'value', max: PLUGIN_SECRET_BYTES }))
      }
      if (value === '') throw invalidParams(t('validate.empty', { key: 'value' }))
      return { ...installedPlugin(params), key: pluginSettingKey(o), value }
    },
    'plugins.setChannelKinds': pluginChannelKinds,
    'plugins.setToolAgents': pluginToolAgents,
    'plugins.reload': installedPlugin,
    'plugins.checkUpdates': (params) =>
      params === undefined || params === null || fields(params).pluginId === undefined
        ? {}
        : installedPlugin(params),
    'plugins.applyUpdate': installedPlugin,
    'plugins.declineUpdate': installedPlugin,
    'plugins.rollBack': installedPlugin,
    'plugins.viewData': (params) => ({ ...pluginView(params), params: viewParams(params) }),
    'plugins.viewAction': pluginViewAction,
    'plugins.actionRun': pluginActionRun,
    'plugins.refs': none,
    'plugins.mentionSearch': (params) => {
      const o = fields(params)
      const query = o.query
      if (typeof query !== 'string' || query.length > PLUGIN_REF_LIMITS.query) {
        throw invalidParams(`query must be text of at most ${PLUGIN_REF_LIMITS.query} characters`)
      }
      return { ...installedPlugin(params), source: refId(o, 'source'), query }
    },
    'plugins.linkCard': (params) => {
      const o = fields(params)
      return {
        ...installedPlugin(params),
        link: refId(o, 'link'),
        url: string(o, 'url', URL_CHARS),
      }
    },
    'links.preview': (params) => ({
      url: string(fields(params), 'url', URL_CHARS),
    }),
    'plugins.resources': (params) => {
      const { kind } = fields(params)
      if (kind !== 'commands' && kind !== 'roles' && kind !== 'themes' && kind !== 'templates') {
        throw invalidParams('kind must be commands, roles, themes or templates')
      }
      return { kind }
    },
    'commands.list': none,
    'roles.list': none,
    'workflows.list': none,
    'workflows.read': (params) => ({ workflowId: workflowId(fields(params)) }),
    'workflows.add': workflowAddSource,
    'workflows.save': workflowSave,
    'workflows.update': (params) => ({ workflowId: workflowId(fields(params)) }),
    'workflows.approve': (params) => {
      const o = fields(params)
      const hash = string(o, 'hash', 64)
      if (!WORKFLOW_HASH.test(hash)) throw invalidParams('hash must be a SHA-256 in hex')
      return { workflowId: workflowId(o), hash }
    },
    'workflows.remove': (params) => ({ workflowId: workflowId(fields(params)) }),
    'workflows.pin': (params) => {
      const o = fields(params)
      return { workflowId: workflowId(o), stepId: stepId(o), pick: stepPickOf(o.pick ?? null) }
    },
    'workflows.setEnabled': (params) => {
      const o = fields(params)
      return { workflowId: workflowId(o), enabled: flag(o, 'enabled') }
    },
    'workflows.settings': none,
    'workflows.setSettings': workflowSettingsChange,
    'workflows.suggestions': (params) => ({ sessionId: sessionId(fields(params)) }),
    'workflows.suggestionFile': (params) => ({ id: suggestionId(fields(params)) }),
    'workflows.answerSuggestion': answerSuggestion,
    'tasks.list': none,
    'tasks.get': (params) => ({ taskId: taskId(fields(params)) }),
    'tasks.sessions': (params) => ({ taskId: taskId(fields(params)) }),
    'tasks.start': (params) => taskStart(params, platform),
    'tasks.review': (params) => {
      const o = fields(params)
      const note = optionalNote(o, 'note', TASK_NOTE_CHARS)
      return {
        taskId: taskId(o),
        roundId: string(o, 'roundId', 64),
        approve: flag(o, 'approve'),
        ...(note === undefined ? {} : { note }),
      }
    },
    'tasks.answer': (params) => {
      const o = fields(params)
      const note = optionalNote(o, 'note', TASK_NOTE_CHARS)
      return {
        taskId: taskId(o),
        roundId: string(o, 'roundId', 64),
        outcome: string(o, 'outcome', 60),
        ...(note === undefined ? {} : { note }),
      }
    },
    'tasks.retry': (params) => {
      const o = fields(params)
      const note = optionalNote(o, 'note', TASK_NOTE_CHARS)
      return { taskId: taskId(o), stepId: stepId(o), ...(note === undefined ? {} : { note }) }
    },
    'tasks.clearAsking': (params) => {
      const o = fields(params)
      return { taskId: taskId(o), roundId: string(o, 'roundId', 64) }
    },
    'tasks.reopenRound': (params) => {
      const o = fields(params)
      const note = optionalNote(o, 'note', TASK_NOTE_CHARS)
      return {
        taskId: taskId(o),
        roundId: string(o, 'roundId', 64),
        ...(note === undefined ? {} : { note }),
      }
    },
    'tasks.runLocal': (params) => {
      const o = fields(params)
      return { taskId: taskId(o), stepId: stepId(o) }
    },
    'tasks.extendSendBackLimit': (params) => {
      const o = fields(params)
      return { taskId: taskId(o), stepId: stepId(o) }
    },
    'tasks.ignorePlanLimits': (params) => {
      const o = fields(params)
      const step = o.stepId === undefined ? undefined : stepId(o)
      const note = optionalNote(o, 'note', TASK_NOTE_CHARS)
      return {
        taskId: taskId(o),
        ...(step === undefined ? {} : { stepId: step }),
        ...(note === undefined ? {} : { note }),
      }
    },
    'tasks.cancel': (params) => ({ taskId: taskId(fields(params)) }),
    'tasks.delete': (params) => ({ taskId: taskId(fields(params)) }),
    'tasks.note': (params) => {
      const o = fields(params)
      return { taskId: taskId(o), text: string(o, 'text', TASK_NOTE_CHARS) }
    },
    'tasks.pin': (params) => {
      const o = fields(params)
      return { taskId: taskId(o), stepId: stepId(o), pick: stepPickOf(o.pick ?? null) }
    },
    'tasks.saveWorkflow': (params) => ({ taskId: taskId(fields(params)) }),
    'tasks.update': (params) => {
      const o = fields(params)
      const title = optionalString(o, 'title', TASK_TITLE_CHARS)
      const pinned = optionalFlag(o, 'pinned')
      const archived = optionalFlag(o, 'archived')
      const unread = optionalFlag(o, 'unread')
      return {
        taskId: taskId(o),
        ...(title === undefined ? {} : { title }),
        ...(pinned === undefined ? {} : { pinned }),
        ...(archived === undefined ? {} : { archived }),
        ...(unread === undefined ? {} : { unread }),
      }
    },
    'permissions.respond': (params) => permissionResponseParams(params),
    'media.open': (params) => {
      const o = fields(params)
      return { ...mediaFile(o), sessionId: sessionId(o) }
    },
    'usage.summary': (params) => {
      const o = fields(params)
      if (o.scope !== 'computer' && o.scope !== 'kettu') {
        throw invalidParams('scope must be computer or kettu')
      }
      const model = optionalUsageFilterValue(o, 'model', 512)
      const project = optionalUsageFilterValue(o, 'project', PATH_CHARS)
      return {
        dayStarts: dayStarts(o),
        ...range(o),
        scope: o.scope,
        ...(o.clock === undefined ? {} : { clock: clock(o.clock) }),
        ...(model === undefined ? {} : { model }),
        ...(project === undefined ? {} : { project }),
      }
    },
    'usage.total': (params) => range(fields(params)),
    'usage.status': none,
    'usage.sync': none,
    'usage.reimport': agent,
    'usage.clearRecord': none,
    'attachments.add': (params) => {
      const o = fields(params)
      const source = fields(o.source)
      return {
        source:
          source.grantId !== undefined
            ? { grantId: string(source, 'grantId', ID_CHARS) }
            : source.projectPath !== undefined
              ? {
                  projectPath: absolutePath(source, 'projectPath', platform),
                  path: relativePath(source, 'path', platform),
                }
              : {
                  bytes: bytes(source, 'bytes', ATTACHMENT_BYTES),
                  mimeType: string(source, 'mimeType', ID_CHARS),
                  name: string(source, 'name', TEXT_CHARS),
                },
        thumb: thumbnail(o),
      }
    },
    'attachments.read': (params) => ({ id: string(fields(params), 'id', ID_CHARS) }),
    'attachments.update': (params) => {
      const o = fields(params)
      let scaled = null
      if (o.scaled !== null) {
        const image = fields(o.scaled)
        scaled = {
          bytes: bytes(image, 'bytes', ATTACHMENT_BYTES),
          mimeType: string(image, 'mimeType', ID_CHARS),
        }
      }
      return { id: string(o, 'id', ID_CHARS), thumb: thumbnail(o), scaled }
    },
    'attachments.remove': (params) => ({ id: string(fields(params), 'id', ID_CHARS) }),
    'attachments.held': (params) => {
      const ids = fields(params).ids
      if (!Array.isArray(ids) || ids.length > HELD_ATTACHMENTS) {
        throw invalidParams(`ids must be an array of at most ${HELD_ATTACHMENTS} attachment ids`)
      }
      return {
        ids: ids.map((id: unknown, index) => {
          if (typeof id !== 'string' || id.length === 0 || id.length > ID_CHARS) {
            throw invalidParams(`ids[${index}] must be an attachment id`)
          }
          return id
        }),
      }
    },
    'files.list': project,
    'files.watch': project,
    'files.unwatch': project,
    'files.listFolder': (params) => {
      const o = fields(params)
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path: relativePath(o, 'path', platform),
      }
    },
    'files.read': (params) => {
      const o = fields(params)
      const asText = optionalFlag(o, 'asText')
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path: relativePath(o, 'path', platform),
        ...(asText === undefined ? {} : { asText }),
      }
    },
    'files.search': (params) => {
      const o = fields(params)
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        query: string(o, 'query', TEXT_CHARS),
      }
    },
    'files.agentFolder': session,
    'files.readAgentFile': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), path: absolutePath(o, 'path', platform) }
    },
    'files.write': (params) => {
      const o = fields(params)
      // An empty file is text too, so `string` does not fit; the host checks the size in bytes.
      if (typeof o.text !== 'string') throw invalidParams('text must be a string')
      const path = relativePath(o, 'path', platform)
      const writeLimit = fileReadLimit(path)
      if (o.text.length > writeLimit) {
        throw invalidParams(
          writeLimit === FILE_READ_LIMIT
            ? t('validate.textTooLarge')
            : t('files.textTooLarge', { bytes: writeLimit }),
        )
      }
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path,
        text: o.text,
        version: o.version === null ? null : string(o, 'version', ID_CHARS),
      }
    },
    'files.create': (params) => {
      const o = fields(params)
      if (o.kind !== 'file' && o.kind !== 'folder')
        throw invalidParams('kind must be file or folder')
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path: relativePath(o, 'path', platform),
        kind: o.kind,
      }
    },
    'files.rename': (params) => {
      const o = fields(params)
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        from: relativePath(o, 'from', platform),
        to: relativePath(o, 'to', platform),
      }
    },
    'files.copy': (params) => {
      const o = fields(params)
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        paths: relativePaths(o, 'paths', platform),
        folder: relativeFolder(o, 'folder', platform),
      }
    },
    'files.upload': (params) => {
      const o = fields(params)
      const source = fields(o.source)
      const replace = optionalFlag(o, 'replace')
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path: relativePath(o, 'path', platform),
        source:
          source.grantId !== undefined
            ? { grantId: string(source, 'grantId', ID_CHARS) }
            : { bytes: bytes(source, 'bytes', ATTACHMENT_BYTES, true) },
        ...(replace === undefined ? {} : { replace }),
      }
    },
    'files.delete': (params) => {
      const o = fields(params)
      const permanently = optionalFlag(o, 'permanently')
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        paths: relativePaths(o, 'paths', platform),
        ...(permanently === undefined ? {} : { permanently }),
      }
    },
    'files.preview': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), path: relativePath(o, 'path', platform) }
    },
    'fs.roots': none,
    'fs.listDir': (params) => {
      const o = fields(params)
      const includeHidden = optionalFlag(o, 'includeHidden')
      let limit: number | undefined
      if (o.limit !== undefined) {
        if (
          typeof o.limit !== 'number' ||
          !Number.isSafeInteger(o.limit) ||
          o.limit < 1 ||
          o.limit > 5_000
        ) {
          throw invalidParams('limit must be an integer between 1 and 5000')
        }
        limit = o.limit
      }
      return {
        path: hostFsPath(o, 'path', platform),
        ...(includeHidden === undefined ? {} : { includeHidden }),
        ...(limit === undefined ? {} : { limit }),
      }
    },
    'fs.stat': (params) => {
      const o = fields(params)
      return { path: hostFsPath(o, 'path', platform) }
    },
    'fs.read': (params) => {
      const o = fields(params)
      const asText = optionalFlag(o, 'asText')
      return {
        path: hostFsPath(o, 'path', platform),
        ...(asText === undefined ? {} : { asText }),
      }
    },
    'fs.write': (params) => {
      const o = fields(params)
      if (typeof o.text !== 'string') throw invalidParams('text must be a string')
      const target = hostFsPath(o, 'path', platform)
      const writeLimit = fileReadLimit(target)
      if (o.text.length > writeLimit) {
        throw invalidParams(
          writeLimit === FILE_READ_LIMIT
            ? t('validate.textTooLarge')
            : t('files.textTooLarge', { bytes: writeLimit }),
        )
      }
      return {
        path: target,
        text: o.text,
        version: o.version === null ? null : string(o, 'version', ID_CHARS),
      }
    },
    'fs.mkdir': (params) => {
      const o = fields(params)
      return { path: hostFsPath(o, 'path', platform) }
    },
    'fs.rename': (params) => {
      const o = fields(params)
      return {
        from: hostFsPath(o, 'from', platform),
        to: hostFsPath(o, 'to', platform),
      }
    },
    'fs.delete': (params) => {
      const o = fields(params)
      const permanently = optionalFlag(o, 'permanently')
      return {
        paths: hostFsPaths(o, 'paths', platform),
        ...(permanently === undefined ? {} : { permanently }),
      }
    },
    'artifacts.list': (params) => {
      const o = params === undefined || params === null ? {} : fields(params)
      const deleted = optionalFlag(o, 'deleted')
      return deleted === undefined ? {} : { deleted }
    },
    'artifacts.hidden': none,
    'artifacts.read': (params) => {
      const o = fields(params)
      return {
        id: artifactId(o),
        ...(o.version === undefined ? {} : { version: version(o, 'version') }),
      }
    },
    'artifacts.file': (params) => {
      const o = fields(params)
      const path = o.path
      if (typeof path !== 'string' || artifactPathProblem(path) !== null) {
        throw invalidParams("path must be a path of one of the artifact's files")
      }
      return { id: artifactId(o), version: version(o, 'version'), path }
    },
    'artifacts.versions': artifact,
    'artifacts.changes': (params) => {
      const o = fields(params)
      const from = version(o, 'from')
      const to = version(o, 'to')
      if (from === to) throw invalidParams('from and to must be two different versions')
      return { id: artifactId(o), from, to }
    },
    'artifacts.rename': (params) => {
      const o = fields(params)
      const title = o.title
      if (typeof title !== 'string' || title.trim() === '' || longer(title, ARTIFACT_TITLE_CHARS)) {
        throw invalidParams(t('validate.artifactTitle', { max: ARTIFACT_TITLE_CHARS }))
      }
      return { id: artifactId(o), title }
    },
    'artifacts.saveToProject': (params) => {
      const o = fields(params)
      const path = o.path
      const problem = typeof path === 'string' ? projectFileProblem(path) : 'must be a string'
      if (problem !== null) throw invalidParams(`path ${problem}`)
      return {
        id: artifactId(o),
        version: version(o, 'version'),
        path: path as string,
        sync: flag(o, 'sync'),
        replace: flag(o, 'replace'),
      }
    },
    'artifacts.stopSync': artifact,
    'artifacts.openOfficeFile': (params) => {
      const o = fields(params)
      const path = relativePath(o, 'path', platform)
      const problem = officeFileProblem(path)
      if (problem !== null) throw invalidParams(`path ${problem}`)
      return {
        projectPath: absolutePath(o, 'projectPath', platform),
        path,
        sync: flag(o, 'sync'),
      }
    },
    'artifacts.officeSummary': (params) => {
      const o = fields(params)
      const path = relativePath(o, 'path', platform)
      const problem = officeFileProblem(path)
      if (problem !== null) throw invalidParams(`path ${problem}`)
      return { projectPath: absolutePath(o, 'projectPath', platform), path }
    },
    'artifacts.saveBack': (params) => {
      const o = fields(params)
      const sync = optionalFlag(o, 'sync')
      const ask = optionalFlag(o, 'ask')
      const replace = optionalFlag(o, 'replace')
      return {
        id: artifactId(o),
        version: version(o, 'version'),
        ...(sync === undefined ? {} : { sync }),
        ...(ask === undefined ? {} : { ask }),
        ...(replace === undefined ? {} : { replace }),
      }
    },
    'artifacts.delete': (params) => {
      const o = fields(params)
      const permanently = optionalFlag(o, 'permanently')
      return { id: artifactId(o), ...(permanently === undefined ? {} : { permanently }) }
    },
    'artifacts.undelete': artifact,
    'artifacts.restoreVersion': (params) => {
      const o = fields(params)
      return {
        id: artifactId(o),
        version: version(o, 'version'),
        baseVersion: version(o, 'baseVersion'),
      }
    },
    'artifacts.watch': artifact,
    'artifacts.unwatch': artifact,
    'artifacts.comments': artifact,
    'artifacts.comment': (params) => {
      const o = fields(params)
      return { id: artifactId(o), anchor: commentAnchor(o.anchor), body: commentBody(o) }
    },
    'artifacts.reply': (params) => {
      const o = fields(params)
      return { id: artifactId(o), threadId: threadId(o), body: commentBody(o) }
    },
    'artifacts.resolve': (params) => {
      const o = fields(params)
      return { id: artifactId(o), threadId: threadId(o), resolved: flag(o, 'resolved') }
    },
    'artifacts.deleteComment': (params) => {
      const o = fields(params)
      return { id: artifactId(o), threadId: threadId(o) }
    },
    'artifacts.deleteCommentMessage': (params) => {
      const o = fields(params)
      return { id: artifactId(o), threadId: threadId(o), commentN: commentIndex(o) }
    },
    'artifacts.repin': (params) => {
      const o = fields(params)
      return { id: artifactId(o), threadId: threadId(o), anchor: commentAnchor(o.anchor) }
    },
    'artifacts.markSent': (params) => {
      const o = fields(params)
      const ids = o.threadIds
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > SENT_THREADS) {
        throw invalidParams(`threadIds must list 1 to ${SENT_THREADS} threads`)
      }
      return {
        id: artifactId(o),
        threadIds: ids.map((value: unknown) => threadId({ threadId: value })),
        sessionId: sessionId(o),
      }
    },
    'artifacts.editElement': (params) => {
      const o = fields(params)
      const style = o.style === null ? null : checkedStyle(o.style)
      if (o.style !== null && !style) {
        throw invalidParams('style may set only the editable properties, to values they take')
      }
      const text = o.text
      if (text !== null && (typeof text !== 'string' || text.length > EDIT_TEXT_CHARS)) {
        throw invalidParams(`text must be text of at most ${EDIT_TEXT_CHARS} characters, or null`)
      }
      if (style === null && text === null) throw invalidParams('Give a style, a text or both')
      return {
        id: artifactId(o),
        baseVersion: version(o, 'baseVersion'),
        path: htmlPath(o, 'path'),
        offset: offset(o, 'offset'),
        style,
        text: text as string | null,
      }
    },
    'artifacts.view': (params) => {
      const o = fields(params)
      const page = o.page
      if (page !== null && (typeof page !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(page))) {
        throw invalidParams('page must be a canvas page id or null')
      }
      return { id: artifactId(o), page: page as string | null }
    },
    'artifacts.seen': (params) => {
      const o = fields(params)
      return { id: artifactId(o), version: version(o, 'version') }
    },
    'artifacts.position': (params) => ({ id: artifactId(fields(params)) }),
    'artifacts.keepPosition': (params) => {
      const o = fields(params)
      const position = parseArtifactPosition(o.position)
      if (!position) {
        throw invalidParams('position must be a place in the artifact, with a canvas page camera')
      }
      return { id: artifactId(o), position }
    },
    'artifacts.setParams': (params) => {
      const o = fields(params)
      const values = o.values
      if (typeof values !== 'object' || values === null || Array.isArray(values)) {
        throw invalidParams('values must be an object of parameter names and values')
      }
      const entries = Object.entries(values as Record<string, unknown>)
      if (entries.length === 0 || entries.length > PARAMS_MAX) {
        throw invalidParams(`values must set 1 to ${PARAMS_MAX} parameters`)
      }
      for (const [name, value] of entries) {
        if (!/^[a-z][a-z0-9-]{0,31}$/.test(name))
          throw invalidParams(`${name} is not a parameter name`)
        if (
          typeof value !== 'boolean' &&
          !(typeof value === 'number' && Number.isFinite(value)) &&
          !(typeof value === 'string' && value.length <= 200)
        ) {
          throw invalidParams(`${name} must be a string, a number or true or false`)
        }
      }
      return {
        id: artifactId(o),
        baseVersion: version(o, 'baseVersion'),
        path: htmlPath(o, 'path'),
        values: values as Record<string, ParamValue>,
      }
    },
    'artifacts.canvas': artifact,
    'artifacts.canvasConvert': artifact,
    'artifacts.canvasOps': (params) => {
      const o = fields(params)
      let ops: CanvasOp[]
      try {
        ops = parseCanvasOps(o.ops)
      } catch (error) {
        if (error instanceof CanvasError) throw invalidParams(error.message)
        throw error
      }
      if (ops.length === 0) throw invalidParams('Give at least one canvas operation')
      const clientSeq = o.clientSeq
      if (typeof clientSeq !== 'number' || !Number.isSafeInteger(clientSeq) || clientSeq < 0) {
        throw invalidParams('clientSeq must be a whole number from 0')
      }
      return { id: artifactId(o), ops, client: string(o, 'client', ID_CHARS), clientSeq }
    },
    'artifacts.consent': (params) => {
      const o = fields(params)
      return { requestId: string(o, 'requestId', ID_CHARS), allow: flag(o, 'allow') }
    },
    'artifacts.consents': none,
    'artifacts.revokeConsent': artifact,
    'artifacts.export': (params) => {
      const o = fields(params)
      const format = o.format
      // The type decides which of them a version takes; the host refuses the others.
      const formats = new Set<unknown>(Object.values(EXPORT_FORMATS).flat())
      if (!formats.has(format)) {
        throw invalidParams(`format must be one of ${[...formats].join(', ')}`)
      }
      const sheet = o.sheet
      if (
        sheet !== undefined &&
        (!Number.isSafeInteger(sheet) ||
          (sheet as number) < 0 ||
          (sheet as number) >= SHEET_LIMITS.sheets)
      ) {
        throw invalidParams(`sheet must be a sheet's index from 0 to ${SHEET_LIMITS.sheets - 1}`)
      }
      const results = o.results
      if (
        results !== undefined &&
        (!Array.isArray(results) ||
          results.length > SHEET_LIMITS.sheets ||
          !results.every((r) => typeof r === 'object' && r !== null && !Array.isArray(r)))
      ) {
        throw invalidParams("results must be a list of each sheet's results by cell")
      }
      return {
        id: artifactId(o),
        version: version(o, 'version'),
        format: format as ArtifactExportFormat,
        ...(sheet !== undefined && { sheet: sheet as number }),
        // Each result is checked against the version's own formula cells when it is written.
        ...(results !== undefined && { results: results as SheetResults }),
      }
    },
    'browser.tabs': (params) => ({ sessionId: sessionId(fields(params)) }),
    'control.answerAsk': (params) => {
      const o = fields(params)
      if (!isControlOutcome(o.outcome)) throw invalidParams('outcome must be done or skipped')
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        outcome: o.outcome,
      }
    },
    'browser.answerOrigin': (params) => {
      const o = fields(params)
      if (!ORIGIN_DECISIONS.has(o.decision)) {
        throw invalidParams('decision must be session, project or deny')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision as BrowserOriginDecision,
      }
    },
    'surfaces.answerAccess': (params) => {
      const o = fields(params)
      if (!isSurfaceAccessDecision(o.decision))
        throw invalidParams('decision must be allow or deny')
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'terminals.revokeAccess': () => {
      throw invalidParams('Built-in terminals have been removed')
    },
    'sessions.answerStockHistory': (params) => {
      const o = fields(params)
      if (o.decision !== 'deny' && o.decision !== 'once' && o.decision !== 'session') {
        throw invalidParams('decision must be deny, once or session')
      }
      const targetSessionId =
        o.targetSessionId === undefined ? undefined : string(o, 'targetSessionId', ID_CHARS)
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
        ...(targetSessionId !== undefined ? { targetSessionId } : {}),
      }
    },
    'sessions.revokeStockHistory': (params) => {
      const o = fields(params)
      const targetSessionId =
        o.targetSessionId === undefined ? undefined : string(o, 'targetSessionId', ID_CHARS)
      const entryId = o.entryId === undefined ? undefined : string(o, 'entryId', ID_CHARS)
      return {
        sessionId: sessionId(o),
        ...(targetSessionId !== undefined ? { targetSessionId } : {}),
        ...(entryId !== undefined ? { entryId } : {}),
      }
    },
    'sessions.searchStockHistoryCandidates': (params) => {
      const o = fields(params)
      const q = fields(o.query)
      const query: {
        stock?: string
        tradeDate?: string
        phase?: StockSessionPhase
        sessionId?: string
        reason?: string
      } = {}
      if (q.stock !== undefined) query.stock = string(q, 'stock', 120)
      if (q.tradeDate !== undefined) {
        const tradeDate = string(q, 'tradeDate', 16)
        if (tradeDate && !isValidTradeDate(tradeDate)) {
          throw invalidParams('tradeDate must be a valid YYYY-MM-DD date')
        }
        if (tradeDate) query.tradeDate = tradeDate
      }
      if (q.phase !== undefined) {
        if (
          typeof q.phase !== 'string' ||
          !(STOCK_SESSION_PHASES as readonly string[]).includes(q.phase)
        ) {
          throw invalidParams('phase must be pre, intraday, post or event')
        }
        query.phase = q.phase as StockSessionPhase
      }
      if (q.sessionId !== undefined) query.sessionId = string(q, 'sessionId', ID_CHARS)
      if (q.reason !== undefined) query.reason = string(q, 'reason', 300)
      return { sessionId: sessionId(o), query }
    },
    'sessions.answerProjectMcp': (params) => {
      const o = fields(params)
      if (o.decision !== 'use' && o.decision !== 'all' && o.decision !== 'skip') {
        throw invalidParams('decision must be use, all or skip')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'sessions.answerProjectHooks': (params) => {
      const o = fields(params)
      if (o.decision !== 'use' && o.decision !== 'all' && o.decision !== 'skip') {
        throw invalidParams('decision must be use, all or skip')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: o.decision,
      }
    },
    'sessions.answerMemory': (params) => {
      const o = fields(params)
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision: memoryDecision(o),
      }
    },
    'sessions.answerBotTargetAccess': (params) => {
      const o = fields(params)
      if (
        o.decision !== 'allow_once' &&
        o.decision !== 'allow_permanent' &&
        o.decision !== 'decline'
      ) {
        throw invalidParams('decision must be allow_once, allow_permanent, or decline')
      }
      const decision: BotTargetAccessDecision = o.decision
      let projectMode: BotHostProjectMode | undefined
      if (o.projectMode !== undefined) {
        if (!isBotHostProjectMode(o.projectMode)) {
          throw invalidParams('projectMode must be all_projects or selected_projects')
        }
        projectMode = o.projectMode
      }
      let projectPaths: string[] | undefined
      if (o.projectPaths !== undefined) {
        if (!Array.isArray(o.projectPaths) || o.projectPaths.length > BOT_MAX_TARGETS) {
          throw invalidParams(`projectPaths must be an array of at most ${BOT_MAX_TARGETS} paths`)
        }
        projectPaths = []
        for (const item of o.projectPaths) {
          if (typeof item !== 'string' || item.trim().length === 0 || item.length > PATH_CHARS) {
            throw invalidParams('projectPaths entries must be non-empty path strings')
          }
          projectPaths.push(item.trim())
        }
      }
      let registerProject: boolean | undefined
      if (o.registerProject !== undefined) {
        if (typeof o.registerProject !== 'boolean') {
          throw invalidParams('registerProject must be a boolean')
        }
        registerProject = o.registerProject
      }
      if (registerProject === true && decision !== 'allow_permanent') {
        throw invalidParams('registerProject requires decision allow_permanent')
      }
      if (
        decision !== 'decline' &&
        (projectMode ?? 'selected_projects') === 'selected_projects' &&
        (!projectPaths || projectPaths.length === 0)
      ) {
        throw invalidParams('Select at least one project when authorizing selected_projects')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        decision,
        ...(projectMode === undefined ? {} : { projectMode }),
        ...(projectPaths === undefined ? {} : { projectPaths }),
        ...(o.level === undefined ? {} : { level: grantLevel(o.level) }),
        ...(registerProject === undefined ? {} : { registerProject }),
      }
    },
    'sessions.undoMemory': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'memory.overview': none,
    'memory.list': (params) => ({ scope: memoryScope(fields(params).scope, platform) }),
    'memory.save': (params) => {
      const o = fields(params)
      if (o.id !== null && o.id !== undefined && typeof o.id !== 'string') {
        throw invalidParams('id must be a memory id or null')
      }
      return {
        scope: memoryScope(o.scope, platform),
        id: o.id === null || o.id === undefined ? null : memoryId(o),
        draft: memoryDraft(o.draft),
      }
    },
    'memory.remove': (params) => {
      const o = fields(params)
      return { scope: memoryScope(o.scope, platform), id: memoryId(o) }
    },
    'memory.moveToGlobal': (params) => {
      const o = fields(params)
      return { project: absolutePath(o, 'project', platform), id: memoryId(o) }
    },
    'memory.setEnabled': (params) => ({ enabled: flag(fields(params), 'enabled') }),
    'memory.importScan': none,
    'memory.import': (params) => {
      const o = fields(params)
      const { sources, global } = o
      if (!Array.isArray(sources) || sources.length > MEMORY_IMPORT_SOURCES) {
        throw invalidParams(`sources must be an array of at most ${MEMORY_IMPORT_SOURCES}`)
      }
      if (!Array.isArray(global) || global.length > MEMORY_IMPORT_KEYS) {
        throw invalidParams(`global must be an array of at most ${MEMORY_IMPORT_KEYS} keys`)
      }
      return {
        sources: sources.map((item: unknown) => {
          const source = fields(item)
          return {
            agentId: agentId(source),
            project: absolutePath(source, 'project', platform),
          }
        }),
        global: global.map((key: unknown) => string({ key }, 'key', ID_CHARS)),
      }
    },
    'fileAccess.decline': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'fileAccess.pickFile': (params) => {
      const o = fields(params)
      const pathValue = optionalString(o, 'path', 4_096)
      const runningSend = o.runningSend
      if (runningSend !== undefined && runningSend !== 'queue' && runningSend !== 'steer') {
        throw invalidParams('runningSend must be "queue" or "steer"')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        ...(pathValue ? { path: pathValue } : {}),
        ...(runningSend ? { runningSend } : {}),
      }
    },
    'fileAccess.probe': (params) => {
      const o = params === undefined || params === null ? {} : fields(params)
      const sid = o.sessionId === undefined ? undefined : sessionId(o)
      const eid = optionalString(o, 'entryId', ID_CHARS)
      return {
        ...(sid !== undefined ? { sessionId: sid } : {}),
        ...(eid !== undefined ? { entryId: eid } : {}),
      }
    },
    'fileAccess.reopen': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'fileAccess.dismissFallback': (params) => {
      const o = fields(params)
      return { sessionId: sessionId(o), entryId: string(o, 'entryId', ID_CHARS) }
    },
    'fileAccess.completeFallback': (params) => {
      const o = fields(params)
      const runningSend = o.runningSend
      if (runningSend !== undefined && runningSend !== 'queue' && runningSend !== 'steer') {
        throw invalidParams('runningSend must be "queue" or "steer"')
      }
      return {
        sessionId: sessionId(o),
        entryId: string(o, 'entryId', ID_CHARS),
        ...(runningSend ? { runningSend } : {}),
      }
    },
    'providers.list': none,
    'providers.get': (params) => ({ providerId: validateProviderId(fields(params).providerId) }),
    'providers.presets': (params) => {
      if (params === undefined || params === null) return undefined
      const o = fields(params)
      const refresh = optionalFlag(o, 'refresh')
      return refresh === undefined ? {} : { refresh }
    },
    'providers.create': validateProviderCreate,
    'providers.update': validateProviderUpdate,
    'providers.setKey': (params) => {
      const o = fields(params)
      return {
        providerId: validateProviderId(o.providerId),
        apiKey: validateApiKeyValue(o.apiKey),
      }
    },
    'providers.clearKey': (params) => ({
      providerId: validateProviderId(fields(params).providerId),
    }),
    'providers.remove': (params) => ({
      providerId: validateProviderId(fields(params).providerId),
    }),
    'providers.test': validateProviderTest,
    'providers.refreshBalance': (params) => ({
      providerId: validateProviderId(fields(params).providerId),
    }),
    'providers.syncModels': (params) => ({
      providerId: validateProviderId(fields(params).providerId),
    }),
    'providers.applyModelSync': validateProviderSyncApply,
    'providers.discover': validateProvidersDiscover,
    'providers.import': validateAgentProviderImport,
    'agentProviders.listAll': none,
    'agentProviders.get': validateAgentProviderAgentParam,
    'agentProviders.setSelected': validateAgentProvidersSetSelected,
    'agentProviders.updateBinding': validateAgentProviderUpdateBinding,
    'agentProviders.disconnect': validateAgentProviderDisconnect,
    'agentProviders.setDefault': validateAgentProviderSetDefault,
    'agentProviders.discover': validateAgentProviderAgentParam,
    'agentProviders.import': validateAgentProviderImport,
    'sessions.setProvider': (params) => {
      const o = fields(params)
      const provider = validateOptionalSessionProvider(o.provider)
      if (provider === undefined) throw invalidParams('provider must be an object or null')
      const sameProtocol = optionalFlag(o, 'sameProtocol')
      return {
        sessionId: sessionId(o),
        provider,
        ...(sameProtocol !== undefined ? { sameProtocol } : {}),
      }
    },
  }
}
