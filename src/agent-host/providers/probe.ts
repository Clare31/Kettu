// Connectivity testing and `/v1/models` synchronization for model providers and local gateways.

import {
  isLocalEndpoints,
  isModelReasoningLevel,
  isProviderProtocol,
  providerProtocols,
  type ModelReasoningLevel,
  type ProviderAuthKind,
  type ProviderDiscoveredModel,
  type ProviderEndpoints,
  type ProviderProbeMode,
  type ProviderProtocol,
} from '@shared/providers'
import { createRedactor } from '@shared/log/redact'
import type { ProviderConnectionTestResult, ProviderProtocolProbes } from '@shared/agent-providers'
import type { Fetch } from '../proxy-fetch'
import { readLimited } from '../registry'

const PROBE_TIMEOUT_MS = 15_000
const MAX_MODELS_RESPONSE_BYTES = 2 * 1024 * 1024
const MAX_ERROR_BODY_BYTES = 4 * 1024
const ANTHROPIC_VERSION = '2023-06-01'
const INSUFFICIENT_BALANCE =
  /insufficient[_\s-]?(?:account[_\s-]?)?(?:balance|quota|credit)|quota[_\s-]?exceeded|out of credits|pre-?deduct.*quota|\u4f59\u989d\u4e0d\u8db3|\u989d\u5ea6\u4e0d\u8db3|\u9884\u6263\u8d39\u989d\u5ea6\u5931\u8d25/i

function isBalanceError(status: number, text: string): boolean {
  return status === 402 || ([400, 403, 422].includes(status) && INSUFFICIENT_BALANCE.test(text))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

/** Builds the `/models` URL from a protocol base URL. */
export function modelsEndpointUrl(baseUrl: string, protocol: ProviderProtocol): string {
  const base = stripTrailingSlash(baseUrl)
  if (protocol === 'anthropic') {
    return base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`
  }
  if (/\/v\d+$/.test(base)) return `${base}/models`
  return `${base}/v1/models`
}

/** Builds the inference endpoint URL for a protocol probe. */
function inferenceEndpointUrl(baseUrl: string, protocol: ProviderProtocol): string {
  const base = stripTrailingSlash(baseUrl)
  switch (protocol) {
    case 'anthropic':
      return base.endsWith('/v1') ? `${base}/messages` : `${base}/v1/messages`
    case 'chat':
      return `${base}/chat/completions`
    case 'responses':
      return `${base}/responses`
  }
}

export function buildProviderAuthHeaders(
  protocol: ProviderProtocol,
  authKind: ProviderAuthKind,
  apiKey: string | null,
  extraHeaders?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders ?? {}) }
  if (protocol === 'anthropic' && !hasHeader(headers, 'anthropic-version')) {
    headers['anthropic-version'] = ANTHROPIC_VERSION
  }
  if (!apiKey || authKind === 'none') return headers
  if (authKind === 'x-api-key') {
    headers['x-api-key'] = apiKey
  } else {
    headers['Authorization'] = `Bearer ${apiKey}`
  }
  return headers
}

function hasHeader(headers: Record<string, string>, target: string): boolean {
  const lower = target.toLowerCase()
  return Object.keys(headers).some((key) => key.toLowerCase() === lower)
}

function sanitizeErrorText(text: string, apiKey: string | null): string {
  try {
    const body: unknown = JSON.parse(text)
    if (isRecord(body)) {
      const error = isRecord(body.error) ? body.error : body
      if (typeof error.message === 'string') text = error.message
    }
  } catch {
    // Some gateways return plain text.
  }
  const redact = createRedactor({
    secrets: () => (apiKey ? [apiKey] : []),
  })
  return redact(text).slice(0, 500)
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value
  return null
}

function extractDiscoveredModels(body: unknown): ProviderDiscoveredModel[] {
  let list: unknown[] = []
  if (Array.isArray(body)) {
    list = body
  } else if (isRecord(body)) {
    if (Array.isArray(body.data)) list = body.data
    else if (Array.isArray(body.models)) list = body.models
  }
  const seen = new Set<string>()
  const out: ProviderDiscoveredModel[] = []
  for (const item of list) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    const id = item.id.trim()
    if (id.length === 0 || id.length > 256 || /\s|\0/.test(id) || seen.has(id)) continue
    seen.add(id)
    const contextWindow =
      parsePositiveInt(item.context_window) ??
      parsePositiveInt(item.contextWindow) ??
      parsePositiveInt(item.context_length) ??
      parsePositiveInt(item.max_context_length) ??
      parsePositiveInt(item.max_input_tokens) ??
      null
    const maxOutputTokens =
      parsePositiveInt(item.max_output_tokens) ??
      parsePositiveInt(item.maxOutputTokens) ??
      parsePositiveInt(item.max_completion_tokens)
    const name =
      typeof item.display_name === 'string' && item.display_name.trim().length > 0
        ? item.display_name.trim()
        : typeof item.name === 'string' && item.name.trim().length > 0 && item.name.trim() !== id
          ? item.name.trim()
          : undefined
    const reasoning =
      typeof item.reasoning === 'boolean'
        ? item.reasoning
        : typeof item.supports_reasoning === 'boolean'
          ? item.supports_reasoning
          : undefined
    let reasoningLevels: ModelReasoningLevel[] | undefined
    if (
      Array.isArray(item.reasoning_levels) &&
      item.reasoning_levels.every(isModelReasoningLevel)
    ) {
      reasoningLevels = [...new Set(item.reasoning_levels)]
    }
    let protocols: ProviderProtocol[] | undefined
    if (Array.isArray(item.protocols) && item.protocols.every(isProviderProtocol)) {
      const unique = [...new Set(item.protocols)]
      if (unique.length > 0) protocols = unique
    }
    out.push({
      id,
      ...(name ? { name } : {}),
      contextWindow,
      ...(maxOutputTokens !== null ? { maxOutputTokens } : {}),
      ...(reasoning !== undefined ? { reasoning } : {}),
      ...(reasoningLevels ? { reasoningLevels } : {}),
      ...(protocols ? { protocols } : {}),
    })
  }
  return out
}

/** Picks the preferred protocol endpoint to probe `/v1/models` against. */
function pickProbeTarget(
  endpoints: ProviderEndpoints,
): { protocol: ProviderProtocol; baseUrl: string } | null {
  for (const protocol of ['chat', 'responses', 'anthropic'] as const) {
    const url = endpoints[protocol]?.trim()
    if (url) return { protocol, baseUrl: url }
  }
  return null
}

export interface ProbeProviderOptions {
  endpoints: ProviderEndpoints
  authKind: ProviderAuthKind
  headers?: Record<string, string>
  apiKey: string | null
  modelId?: string
  knownModels?: readonly ProviderDiscoveredModel[]
  probeMode?: ProviderProbeMode
  timeoutMs?: number
  fetch?: Fetch
}

export async function listProviderModels(
  options: ProbeProviderOptions,
): Promise<ProviderConnectionTestResult> {
  const isLocal = isLocalEndpoints(options.endpoints)
  const target = pickProbeTarget(options.endpoints)
  if (!target) {
    return {
      outcome: 'error',
      isLocal,
      latencyMs: null,
      models: [],
      httpStatus: null,
      message: 'No protocol endpoint is configured.',
    }
  }

  const started = Date.now()
  const url = modelsEndpointUrl(target.baseUrl, target.protocol)
  const headers = buildProviderAuthHeaders(
    target.protocol,
    isLocal && !options.apiKey ? 'none' : options.authKind,
    options.apiKey,
    options.headers,
  )

  try {
    const response = await (options.fetch ?? fetch)(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(options.timeoutMs ?? PROBE_TIMEOUT_MS),
    })
    const latencyMs = Date.now() - started
    if (response.status === 401 || response.status === 403) {
      const bodyText = (await readLimited(response, MAX_ERROR_BODY_BYTES)) ?? ''
      const balance = isBalanceError(response.status, bodyText)
      return {
        outcome: balance ? 'error' : 'auth_error',
        ...(balance ? { errorKind: 'insufficient_balance' as const } : {}),
        isLocal,
        latencyMs,
        models: [],
        httpStatus: response.status,
        message: sanitizeErrorText(bodyText || `HTTP ${response.status}`, options.apiKey),
      }
    }
    if (response.status === 404 || response.status === 405 || response.status === 501) {
      void response.body?.cancel()
      return {
        outcome: 'no_models_endpoint',
        isLocal,
        latencyMs,
        models: [],
        httpStatus: response.status,
        message: 'Endpoint does not expose /v1/models.',
      }
    }
    if (!response.ok) {
      const bodyText = (await readLimited(response, MAX_ERROR_BODY_BYTES)) ?? ''
      return {
        outcome: 'error',
        ...(isBalanceError(response.status, bodyText)
          ? { errorKind: 'insufficient_balance' as const }
          : {}),
        isLocal,
        latencyMs,
        models: [],
        httpStatus: response.status,
        message: sanitizeErrorText(bodyText || `HTTP ${response.status}`, options.apiKey),
      }
    }
    const text = await readLimited(response, MAX_MODELS_RESPONSE_BYTES)
    if (text === null) {
      return {
        outcome: 'error',
        isLocal,
        latencyMs,
        models: [],
        httpStatus: response.status,
        message: 'Model listing response was too large.',
      }
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      return {
        outcome: 'no_models_endpoint',
        isLocal,
        latencyMs,
        models: [],
        httpStatus: response.status,
        message: 'Model listing endpoint did not return JSON.',
      }
    }
    const models = extractDiscoveredModels(parsed)
    return {
      outcome: 'ok',
      isLocal,
      latencyMs,
      models,
      httpStatus: response.status,
      message: null,
    }
  } catch (error) {
    return {
      outcome: 'unreachable',
      isLocal,
      latencyMs: Date.now() - started,
      models: [],
      httpStatus: null,
      message: isLocal
        ? 'Local gateway is not running or could not be reached.'
        : sanitizeErrorText((error as Error).message, options.apiKey),
    }
  }
}

const NON_CHAT_MODEL =
  /(?:^|[/:_-])(?:embedding|embed|rerank|whisper|tts|dall-e|moderation|sora|bge-|flux)/i

function probeModel(protocol: ProviderProtocol, models: readonly ProviderDiscoveredModel[]) {
  const candidates = models.filter((model) => !NON_CHAT_MODEL.test(model.id))
  const explicit = candidates.find((model) => model.protocols?.includes(protocol))
  if (explicit) return explicit.id
  const pool = candidates.filter((model) => !model.protocols?.length)
  const preferred = pool.find(({ id }) => {
    if (protocol === 'anthropic') return /claude/i.test(id)
    if (protocol === 'responses') return /(?:^|\/)(?:gpt-|o[1-9]|codex)/i.test(id)
    return !/claude/i.test(id)
  })
  return (preferred ?? pool[0])?.id
}

async function probeRoute(
  protocol: ProviderProtocol,
  baseUrl: string,
  options: ProbeProviderOptions,
  model: string | undefined,
): Promise<ProviderConnectionTestResult> {
  const isLocal = isLocalEndpoints({ [protocol]: baseUrl })
  const started = Date.now()
  const headers = buildProviderAuthHeaders(
    protocol,
    options.authKind,
    options.apiKey,
    options.headers,
  )
  try {
    // Omit messages and input. A missing-field response identifies the route without a generation.
    const response = await (options.fetch ?? fetch)(inferenceEndpointUrl(baseUrl, protocol), {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ model }),
      signal: AbortSignal.timeout(options.timeoutMs ?? PROBE_TIMEOUT_MS),
    })
    const status = response.status
    const text = (await readLimited(response, MAX_ERROR_BODY_BYTES)) ?? ''
    const balance = isBalanceError(status, text)
    const denied = status === 401 || status === 403
    const validation =
      (status === 400 || status === 422) &&
      /\b(messages|input|max_tokens|model)\b/i.test(text) &&
      /missing|required|must (?:be|provide|specify)|cannot be empty|expected/i.test(text) &&
      !/unauthorized|forbidden|api[_ -]?key|permission denied|authentication|access denied|invalid token/i.test(
        text,
      )
    const html = response.headers.get('content-type')?.includes('text/html')
    const unsupported = status === 404 || status === 405 || status === 501 || (response.ok && html)
    const ok = !balance && ((response.ok && !html) || validation)
    return {
      outcome: ok
        ? 'ok'
        : balance
          ? 'error'
          : denied
            ? 'auth_error'
            : unsupported
              ? 'no_models_endpoint'
              : 'error',
      ...(balance ? { errorKind: 'insufficient_balance' as const } : {}),
      isLocal,
      latencyMs: Date.now() - started,
      models: [],
      httpStatus: status,
      message: ok ? null : sanitizeErrorText(text || 'HTTP ' + status, options.apiKey),
    }
  } catch (error) {
    return {
      outcome: 'unreachable',
      isLocal,
      latencyMs: Date.now() - started,
      models: [],
      httpStatus: null,
      message: sanitizeErrorText((error as Error).message, options.apiKey),
    }
  }
}

export async function testProviderConnection(
  options: ProbeProviderOptions,
): Promise<ProviderConnectionTestResult> {
  const configured = providerProtocols(options)
  if (!configured.length) return listProviderModels(options)
  const started = Date.now()
  const isLocal = isLocalEndpoints(options.endpoints)
  const listings = new Map<string, ProviderConnectionTestResult>()
  const protocols: ProviderProtocolProbes = {}
  const detectedProtocols: ProviderProtocol[] = []
  const models = new Map<string, ProviderDiscoveredModel>()
  let failure: ProviderConnectionTestResult | undefined
  let authFailure: ProviderConnectionTestResult | undefined
  let balanceFailure: ProviderConnectionTestResult | undefined
  for (const protocol of configured) {
    const baseUrl = options.endpoints[protocol]!.trim()
    const url = `${protocol === 'anthropic' ? 'anthropic:' : ''}${modelsEndpointUrl(baseUrl, protocol)}`
    let listing = listings.get(url)
    if (!listing && options.probeMode !== 'minimal_request') {
      listing = await listProviderModels({ ...options, endpoints: { [protocol]: baseUrl } })
      listings.set(url, listing)
    }
    const model =
      options.modelId ||
      probeModel(protocol, listing?.models ?? []) ||
      probeModel(protocol, options.knownModels ?? [])
    const result =
      listing?.errorKind === 'insufficient_balance' || listing?.outcome === 'unreachable'
        ? listing
        : await probeRoute(protocol, baseUrl, options, model)
    protocols[protocol] = {
      status:
        result.outcome === 'ok'
          ? 'ok'
          : result.outcome === 'no_models_endpoint'
            ? 'unsupported'
            : 'error',
      latencyMs: result.latencyMs,
      httpStatus: result.httpStatus ?? null,
      message: result.message,
      ...(result.errorKind ? { errorKind: result.errorKind } : {}),
    }
    if (result.outcome === 'ok') {
      detectedProtocols.push(protocol)
      for (const item of listing?.models ?? []) models.set(item.id, item)
      continue
    }
    if (result.errorKind === 'insufficient_balance') balanceFailure ??= result
    if (result.outcome === 'auth_error') authFailure ??= result
    failure ??= result
  }
  if (detectedProtocols.length) {
    return {
      outcome: 'ok',
      isLocal,
      latencyMs: Date.now() - started,
      models: [...models.values()],
      message: null,
      detectedProtocols,
      protocols,
    }
  }
  const failed = balanceFailure ?? authFailure ?? failure!
  return {
    ...failed,
    outcome: failed.outcome === 'no_models_endpoint' ? 'error' : failed.outcome,
    protocols,
  }
}
