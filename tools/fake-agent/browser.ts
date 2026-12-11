// The browser scenario: opens a page through Kettu's browser tools, waitFor its request for a
// new site to be answered, then reports what the call answered. The screenshots use it to show a
// new site's card and bar while it waits.

import type { McpServer } from '@agentclientprotocol/sdk/unstable'
import type { Scenario, Turn } from './turn.ts'

interface CallResult {
  text: string
  isError: boolean
}

type Call = (name: string, args: Record<string, unknown>) => Promise<CallResult>

export function kettu(servers: readonly McpServer[]): Extract<McpServer, { type: 'http' }> | null {
  for (const server of servers) {
    if ('type' in server && server.type === 'http' && server.name.startsWith('kettu')) {
      return server
    }
  }
  return null
}

export async function say(turn: Turn, text: string): Promise<void> {
  await turn.send({
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text },
    messageId: turn.messageId(),
  })
}

/**
 * `/open-site <url>` opens a site in the browser, which asks the user first for one it may not
 * open. The reply says how the call ended: the page it opened, or why the user's refusal kept it
 * from opening.
 */
export const openSite: Scenario = async (turn) => {
  const server = kettu(turn.session.mcpServers)
  const url = turn.text.trim() || 'https://example.com/'
  if (!server) {
    await say(turn, 'This session has no browser.')
    return 'end_turn'
  }
  const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
    import('@modelcontextprotocol/sdk/client/index.js'),
    import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
  ])
  const client = new Client({ name: 'fake-agent', version: '0.1.0' })
  const headers = Object.fromEntries(server.headers.map((h) => [h.name, h.value]))
  await client.connect(
    new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers } }),
  )
  const callId = `open-site-${turn.session.turns}`
  await turn.send({
    sessionUpdate: 'tool_call',
    toolCallId: callId,
    title: `mcp__${server.name}__browser_navigate`,
    kind: 'fetch',
    status: 'in_progress',
    rawInput: { url },
    locations: [],
    content: [],
  })
  const call: Call = async (name, args) => {
    const result = await client.callTool({ name, arguments: args })
    const content = result.content as { type: string; text?: string }[]
    return {
      text: content.find((block) => block.type === 'text')?.text ?? '',
      isError: result.isError === true,
    }
  }
  const opened = await call('browser_navigate', { url })
  await turn.send({
    sessionUpdate: 'tool_call_update',
    toolCallId: callId,
    status: opened.isError ? 'failed' : 'completed',
    content: [{ type: 'content', content: { type: 'text', text: opened.text } }],
  })
  await say(turn, opened.text)
  return 'end_turn'
}

/** The shortest tool time limit of the harnesses, Codex's for an MCP call. */
const CALL_LIMIT_MS = 60_000
const MAX_WAIT_MS = 120_000

type Step = { wait: number } | { name: string; args: Record<string, unknown> }

function splitCalls(text: string): string[] {
  const out: string[] = []
  const escapes: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' }
  let part = ''
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (inString) {
      if (c === '\\') part += c + (text[++i] ?? '')
      else {
        if (c === '"') inString = false
        part += escapes[c] ?? c
      }
    } else if (c === ';' && /\s/.test(text[i - 1] ?? '') && /\s/.test(text[i + 1] ?? '')) {
      out.push(part.trim())
      part = ''
    } else {
      if (c === '"') inString = true
      part += c
    }
  }
  out.push(part.trim())
  return out
}

function steps(text: string, first: string): Step[] | string {
  const out: Step[] = []
  for (const part of text.trim() ? splitCalls(text.trim()) : [first]) {
    const [, name = first, rest = ''] = /^(\S*)\s*([\s\S]*)$/.exec(part) ?? []
    if (name === 'wait') {
      const ms = rest ? Number(rest.split(/\s+/)[0]) : NaN
      if (!Number.isFinite(ms) || ms < 0) return 'A wait takes milliseconds, such as wait 5000.'
      out.push({ wait: Math.min(ms, MAX_WAIT_MS) })
      continue
    }
    try {
      const args = rest ? (JSON.parse(rest) as Record<string, unknown>) : {}
      out.push({ name: name || first, args })
    } catch {
      return 'The arguments must be JSON, such as {"url":"https://example.com/"}.'
    }
  }
  return out
}

/**
 * `/browser <tool> [arguments] ; wait <ms> ; ...` calls Kettu's browser tools in turn, as an agent
 * would, each shown as a tool call. A call that answers that the user has the page is made again,
 * under the same row, until it goes through; each call gives up after Codex's 60 s, so a long
 * takeover shows that the calls return in time.
 */
export const browser: Scenario = async (turn) => {
  const server = kettu(turn.session.mcpServers)
  const plan = steps(turn.text, 'browser_snapshot')
  if (typeof plan === 'string') {
    await say(turn, plan)
    return 'end_turn'
  }
  if (!server) {
    await say(turn, 'This session has no browser.')
    return 'end_turn'
  }
  const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
    import('@modelcontextprotocol/sdk/client/index.js'),
    import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
  ])
  const client = new Client({ name: 'fake-agent', version: '0.1.0' })
  const headers = Object.fromEntries(server.headers.map((h) => [h.name, h.value]))
  await client.connect(
    new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers } }),
  )
  const replies: string[] = []
  for (const [i, step] of plan.entries()) {
    if (turn.signal.aborted) break
    if ('wait' in step) {
      await turn.sleep(step.wait)
      continue
    }
    const callId = `browser-${turn.session.turns}-${i}`
    await turn.send({
      sessionUpdate: 'tool_call',
      toolCallId: callId,
      title: `mcp__${server.name}__${step.name}`,
      kind: 'fetch',
      status: 'in_progress',
      rawInput: step.args,
      locations: [],
      content: [],
    })
    let text: string
    let failed: boolean
    let calls = 0
    for (;;) {
      calls += 1
      // Stop cancels the call that waits, as an agent's harness does.
      const result = await client
        .callTool({ name: step.name, arguments: step.args }, undefined, {
          timeout: CALL_LIMIT_MS,
          signal: turn.signal,
        })
        .catch((error: unknown) => {
          if (turn.signal.aborted) return null
          throw error
        })
      if (!result) {
        text = 'Stopped.'
        failed = true
        break
      }
      const content = result.content as { type: string; text?: string }[]
      text = content.find((block) => block.type === 'text')?.text ?? ''
      failed = result.isError === true
      const code = (result.structuredContent as { code?: string } | undefined)?.code
      if (!failed || code !== 'user_has_control' || turn.signal.aborted) break
    }
    await turn.send({
      sessionUpdate: 'tool_call_update',
      toolCallId: callId,
      status: failed ? 'failed' : 'completed',
      content: [{ type: 'content', content: { type: 'text', text } }],
    })
    replies.push(`${step.name} (${calls} call${calls === 1 ? '' : 's'}): ${text.slice(0, 600)}`)
  }
  await client.close()
  await say(turn, replies.join('\n\n') || 'Nothing was called.')
  return 'end_turn'
}
