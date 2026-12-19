# MCP Router：传输、握手、调用与工具变更

<cite>
**本文档引用的文件**
- [router.ts](file://src/agent-host/mcp-router/router.ts)
- [transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [jsonrpc.ts](file://src/agent-host/mcp-router/jsonrpc.ts)
- [calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [answers.ts](file://src/agent-host/mcp-router/answers.ts)
- [tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [command.ts](file://src/agent-host/mcp-router/command.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [mcp-fingerprint.ts](file://src/shared/mcp-fingerprint.ts)
- [mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [agents.ts](file://src/shared/agents.ts)
- [host.ts](file://src/agent-host/host.ts)
- [marketplace.ts](file://src/shared/marketplace.ts)
- [router.test.ts](file://src/agent-host/mcp-router/router.test.ts)
- [engine.test.ts](file://src/agent-host/mcp-router/engine.test.ts)
- [transports.test.ts](file://src/agent-host/mcp-router/transports.test.ts)
- [calls.test.ts](file://src/agent-host/mcp-router/calls.test.ts)
- [tool-changes.test.ts](file://src/agent-host/mcp-router/tool-changes.test.ts)
- [answers.test.ts](file://src/agent-host/mcp-router/answers.test.ts)
- [command.test.ts](file://src/agent-host/mcp-router/command.test.ts)
</cite>

## 目录

1. [概述](#概述)
2. [在 Agent Host 中的位置与信任边界](#在-agent-host-中的位置与信任边界)
3. [项目结构](#项目结构)
4. [核心组件](#核心组件)
5. [架构总览](#架构总览)
6. [详细组件分析](#详细组件分析)
7. [一次完整调用：时序与示例报文](#一次完整调用时序与示例报文)
8. [超时、消息大小与取消](#超时消息大小与取消)
9. [多服务器、同名工具与故障隔离](#多服务器同名工具与故障隔离)
10. [排障清单](#排障清单)
11. [契约—实现—测试对照](#契约实现测试对照)
12. [结论](#结论)

## 概述

MCP Router 是 Agent Host 内部的一个**回环（loopback）MCP 服务**。它把用户在工作区里配置或从 Marketplace 安装的 MCP 服务器，按服务器维度暴露为独立的 HTTP 路径，供 Claude、Codex、ACP 等代理访问。代理只持有**调用方 token**；服务器的凭据、环境变量值和上游 OAuth token 始终留在 Router 内部，不会下发给代理。

Router 的职责可以概括为四件事：

- **接入鉴权**：前置 HTTP 服务检查 `Origin`、`Host` 与调用方 token，Router 再校验该调用方是否被授予了目标服务器。
- **协议桥接**：把有状态 Streamable HTTP、HTTP Upgrade 后的按行 JSON-RPC、以及无状态协议三种接入形态，统一成上游服务器能理解的请求。
- **生命周期与记录**：按共享范围启动、复用、空闲停止子进程或上游连接，记录每次工具调用的元数据与实例 stderr 日志。
- **工具信任**：对来源不受信任的服务器，工具定义一旦相对用户已接受的内容发生变化，就从列表中移除并拒绝调用，直到用户重新审阅。

关键路径是 `http://127.0.0.1:<port>/servers/<digest>`，桥接路径使用 `http://127.0.0.1:<port>/bridge/...` 并以 `Upgrade: kettu-mcp` 切换到按行传输。`<digest>` 是服务器 id 的 SHA-256 前 24 位十六进制，不泄露原始 id，也不需要转义。

调用记录以按天分文件的 JSONL 持久化。读取历史时，`calls.ts` 用 `isStoredAgentId` 校验 `agentId`，因此已停用 Harness 产生的旧记录仍能被读出并保留在历史中；这项兼容只作用于读取，不改变 Router 的授权、也不意味着已停用 Agent 能重新发起调用。

**章节来源**
- [router.ts:1-60](file://src/agent-host/mcp-router/router.ts#L1-L60)
- [calls.ts:1-30](file://src/agent-host/mcp-router/calls.ts#L1-L30)

## 在 Agent Host 中的位置与信任边界

Router 并不直接监听端口。Agent Host 中的回环 HTTP 服务先完成三道检查：

1. `Origin` 是否来自允许的来源；
2. `Host` 是否为本地回环地址；
3. 调用方 token 是否有效。

通过后，服务把请求交给 `McpRouter.handle` 或 `McpRouter.upgrade`，并传入一个已经解析好的 `RouterCaller`。`RouterCaller` 包含：

| 字段 | 含义 |
| --- | --- |
| `key` | token 的摘要；同一会话派生的进程共享这个 key |
| `sessionId` | 调用方所属会话；文件夹级 token 可能为多个会话共享 |
| `folder` | 进程的启动目录，通常是会话工作区或它的 worktree |
| `servers` | 该会话被授予的服务器 id 集合 |
| `sessions` | 文件夹级 token 覆盖的会话集合（可选） |
| `terminal` | 来自代理或应用自身配置文件的桥接来源，含代理 id 与可选应用标识 |

因此，**Router 不重新验证 token**，它信任前置服务给出的 `RouterCaller`，并在此基础上做第二层授权：路径对应的服务器必须存在、处于启用状态、且在该调用方的 `servers` 集合中，否则返回 `403`。凭据与上游 token 只存在于 Router 依赖注入的回调里（例如取命令、取请求头、取 OAuth token），不会出现在任何发给代理的报文中。

**章节来源**
- [router.ts:41-100](file://src/agent-host/mcp-router/router.ts#L41-L100)
- [router.ts:300-340](file://src/agent-host/mcp-router/router.ts#L300-L340)

## 项目结构

MCP Router 的源码集中在 `src/agent-host/mcp-router/`，每个文件承担一个清晰职责，并与 `src/shared/` 中的共享类型和常量配合。

```mermaid
graph TB
    subgraph "Agent Host 回环服务"
        Service["HTTP 服务<br/>校验 Origin、Host、token"]
        Router["McpRouter<br/>路径、授权、会话、生命周期"]
    end

    subgraph "Router 内部模块"
        Transports["transports.ts<br/>LineTransport / StatelessTransport"]
        JsonRpc["jsonrpc.ts<br/>消息判别与双时代元数据"]
        Engine["engine.ts<br/>Instance / Link 转发"]
        Command["command.ts<br/>子进程启动与 stderr"]
        Answers["answers.ts<br/>握手与列表答案缓存"]
        ToolChanges["tool-changes.ts<br/>工具信任与变更"]
        Calls["calls.ts<br/>调用记录 JSONL"]
    end

    subgraph "宿主注入"
        Market["marketplace.ts<br/>服务器档案与运行设置"]
        Insight["mcp-insight.ts<br/>常量与日志/状态类型"]
        Agents["agents.ts<br/>当前与已停用 Agent 身份"]
        Fingerprint["mcp-fingerprint.ts<br/>工具指纹"]
        ProjectMcp["project-mcp.ts<br/>项目级服务器注册"]
    end

    Service --> Router
    Router --> Transports
    Router --> JsonRpc
    Router --> Engine
    Router --> Answers
    Router --> ToolChanges
    Router --> Calls
    Engine --> Command
    Router --> Market
    Router --> Insight
    Calls --> Agents
    ToolChanges --> Fingerprint
    ProjectMcp --> Market
```

**图表来源**
- [router.ts:1-120](file://src/agent-host/mcp-router/router.ts#L1-L120)
- [engine.ts:1-120](file://src/agent-host/mcp-router/engine.ts#L1-L120)
- [transports.ts:1-30](file://src/agent-host/mcp-router/transports.ts#L1-L30)
- [calls.ts:1-30](file://src/agent-host/mcp-router/calls.ts#L1-L30)

**章节来源**
- [router.ts:1-120](file://src/agent-host/mcp-router/router.ts#L1-L120)
- [engine.ts:1-120](file://src/agent-host/mcp-router/engine.ts#L1-L120)

## 核心组件

| 组件 | 源码位置 | 职责 |
| --- | --- | --- |
| `McpRouter` | `router.ts` | 路径解析、调用方授权、HTTP 会话管理、桥接 Upgrade、实例创建与日志保留 |
| `LineTransport` | `transports.ts` | Upgrade 后按行分隔的 JSON-RPC，双向流式，限制单行 16 MB |
| `StatelessTransport` | `transports.ts` | 每个 HTTP 请求独立响应，可先以事件流返回进度再给结果 |
| `Instance` | `engine.ts` | 一条到上游服务器的连接：子进程或 HTTP/SSE 会话；负责握手、空闲停止、请求编号重写 |
| `Link` | `engine.ts` | 一个代理到该实例的连接；负责 era 识别、工具过滤、拒绝策略、调用结果判定 |
| `Answers` | `answers.ts` | 缓存 `initialize`/`server/discover` 与列表首页答案，导出 `specDigest` |
| `ToolChanges` | `tool-changes.ts` | 记录用户已接受的工具定义，检测新增/变更，决定 `hold` 或 `note` |
| `McpCalls` | `calls.ts` | 每次调用写一行 JSONL，按天分文件，保留 30 天；读取时用 `isStoredAgentId` 兼容已停用 Harness 的历史 `agentId` |
| `startCommand` | `command.ts` | 按给定命令、参数、环境在指定目录启动子进程并回传 stderr |

**章节来源**
- [router.ts:200-300](file://src/agent-host/mcp-router/router.ts#L200-L300)
- [engine.ts:30-130](file://src/agent-host/mcp-router/engine.ts#L30-L130)
- [transports.ts:10-30](file://src/agent-host/mcp-router/transports.ts#L10-L30)
- [answers.ts:1-30](file://src/agent-host/mcp-router/answers.ts#L1-L30)
- [calls.ts:1-170](file://src/agent-host/mcp-router/calls.ts#L1-L170)
- [tool-changes.ts:1-30](file://src/agent-host/mcp-router/tool-changes.ts#L1-L30)

## 架构总览

下图展示从代理到上游服务器、再到记录与日志的完整链路。Router 只做“会话内的授权代理”，上游可以是 stdio 子进程，也可以是 HTTP/SSE 服务器。

```mermaid
graph LR
    Agent["代理<br/>Claude / Codex / ACP"]
    Service["回环 HTTP 服务<br/>Origin、Host、token"]
    Router["McpRouter"]
    Link["Link<br/>每个代理一条"]
    Instance["Instance<br/>每个共享范围一条"]
    Stdio["stdio 子进程"]
    Http["上游 HTTP / SSE"]
    Answers["Answers 缓存"]
    Tools["ToolChanges"]
    Calls["McpCalls"]
    Logs["实例 stderr 日志"]

    Agent -->|"POST /servers/{digest}"| Service
    Agent -->|"Upgrade: kettu-mcp"| Service
    Service --> Router
    Router --> Link
    Link --> Instance
    Instance --> Stdio
    Instance --> Http
    Instance --> Answers
    Link --> Tools
    Link --> Calls
    Router --> Logs
```

**图表来源**
- [router.ts:300-520](file://src/agent-host/mcp-router/router.ts#L300-L520)
- [engine.ts:200-360](file://src/agent-host/mcp-router/engine.ts#L200-L360)
- [engine.ts:600-760](file://src/agent-host/mcp-router/engine.ts#L600-L760)

## 详细组件分析

### 路由、会话与桥接接入

#### 路径与服务器解析

`serverDigest(serverId)` 计算 `sha256(serverId)` 并截取前 24 位；`serverPath(serverId)` 返回 `/servers/<digest>`。`serverAt(path)` 同时识别新的 `/servers/` 与旧的 `/proxy/` 前缀，按 digest 在宿主提供的服务器列表中查找。`McpRouter.owns(path)` 让前置服务判断一个路径是否属于 Router。

`handle` 的检查顺序是：

1. 路径能否解析到服务器；
2. 服务器是否 `on`；
3. 调用方的 `servers` 集合是否包含该服务器；
4. 进入 `engine` 方法处理请求。

任一失败分别返回 `404`、`404`、`403`。`engine` 内部再把异常映射为 `413`（请求体过大）、`400`（JSON 语法错误）或 `500`。

#### 有状态 HTTP 会话

请求头带 `mcp-session-id` 时，Router 在 `sessions` 中查找会话，并校验会话的 `callerKey` 与 `serverId` 是否匹配；不匹配返回 `404 Session not found`。匹配则刷新 `at` 并交给 `StreamableHTTPServerTransport.handleRequest`。

没有会话头时：

- 非 `POST` 返回 `405`，并带 `Allow: POST`；
- 否则读取请求体，识别数组或单条消息；
- 只要其中有一条 `initialize`，就创建新会话；
- 否则判断是否为无状态协议消息；
- 都不是则返回 `400`，提示必须先 `initialize`。

`openSession` 在创建新会话前，会找出同一调用方、同一服务器的所有会话，按 `at` 升序排列，关闭最旧的若干个，使该调用方对该服务器**最多保留 16 个会话**（`SESSIONS_PER_CALLER = 16`）。新会话“挤掉”旧会话，而不是拒绝新会话。

#### 桥接 Upgrade

`upgrade` 由前置服务在 token 校验后调用。它按名称在服务器列表中查找启用的服务器：

- 找不到且调用方来自应用/代理配置文件：转入 `upgradeEmpty`，返回一个**没有任何工具、资源、提示**的“空服务器”，避免客户端启动失败；
- 找不到且不是该来源：返回 `404`；
- 找到但未被授予：同样区分来源，应用/代理桥接转入空服务器，会话桥接返回 `403`；
- 通过后写出 `101 Switching Protocols`，`Upgrade: kettu-mcp`，把剩余字节 `head` 推入 `LineTransport`，并建立 `Link`。

桥接请求必须携带 `kettu-cwd` 与 `kettu-agent` 头；会话内启动的桥接还会带 `kettu-session`。这些头由前置服务用于构造 `RouterCaller`，缺失时在进入 Router 之前就会被拒绝。

`upgradeEmpty` 会对 `initialize`、`tools/list`、`resources/list`、`resources/templates/list`、`prompts/list`、`ping` 返回空结果，其余方法返回 `-32601`。它让“文件里残留但已被关闭”的服务器配置不会拖垮代理启动。

**章节来源**
- [router.ts:50-70](file://src/agent-host/mcp-router/router.ts#L50-L70)
- [router.ts:270-340](file://src/agent-host/mcp-router/router.ts#L270-L340)
- [router.ts:341-430](file://src/agent-host/mcp-router/router.ts#L341-L430)
- [router.ts:445-520](file://src/agent-host/mcp-router/router.ts#L445-L520)

### 三种传输形态

#### 有状态 Streamable HTTP

每个 `(调用方 key, 服务器 id)` 最多 16 个会话，由 SDK 的 `StreamableHTTPServerTransport` 承载。会话建立时用 `randomUUID()` 生成 id，登记在 `sessions` 中；传输关闭时删除登记并关闭对应的 `Link`。

这种形态适合标准 MCP 客户端：`initialize` 建立会话，后续请求带 `mcp-session-id`，响应可以是普通 JSON，也可以是事件流。

#### `LineTransport`

`LineTransport` 用于 `Upgrade: kettu-mcp` 之后的连接：

- 上行：`data` 事件写入 `StringDecoder('utf8')`，再按 `\n` 切分；`\r` 会被去掉；空行忽略；每行必须是合法 JSON，且通过 `readMessage` 校验。
- 跨块字符：HTTP Upgrade 后的 socket 不允许 `setEncoding`，字符可能被拆到两个 chunk，因此用 `StringDecoder` 保留不完整的多字节序列。
- 大小限制：`MAX_LINE_BYTES = 16 * 1024 * 1024`。当缓冲区超过限制且其中没有换行时，触发错误并销毁 socket。
- 下行：每条消息序列化后追加 `\n` 写出。
- 半开连接：监听 `end` 并主动 `close`，避免客户端关闭写端后连接一直悬挂。
- `push(head)`：把 Upgrade 请求本身携带的剩余字节在流开始前送入解析。

#### `StatelessTransport`

`StatelessTransport` 对应无状态协议，每个 HTTP 请求独立：

- `deliver` 收到通知：立即返回 `202`，把消息交给上层。
- `deliver` 收到请求：把 `id` 与响应对象登记到 `waiting`；响应被关闭时，合成一条 `notifications/cancelled`，因为关闭 HTTP 响应就是无状态协议的取消方式。
- `send` 收到响应：若此前已经以事件流模式写出过内容，则以 `event: message` 结束；否则返回 `200 application/json`。
- `send` 收到非响应消息（例如进度通知）：第一次会切换为 `text/event-stream`，带 `Cache-Control: no-cache` 与 `X-Accel-Buffering: no`，随后逐条写出事件。这允许“先返回进度，再返回结果”。

**章节来源**
- [transports.ts:10-100](file://src/agent-host/mcp-router/transports.ts#L10-L100)
- [transports.ts:100-155](file://src/agent-host/mcp-router/transports.ts#L100-L155)
- [router.ts:386-445](file://src/agent-host/mcp-router/router.ts#L386-L445)

### JSON-RPC 消息与双时代协议

`jsonrpc.ts` 定义并区分 MCP 的两个时代：

| 常量 | 值 | 含义 |
| --- | --- | --- |
| `LEGACY_VERSION` | `2025-11-25` | 以 `initialize` 开头的有状态协议 |
| `MODERN_VERSION` | `2026-07-28` | 无状态协议，每个请求在 `_meta` 中声明版本 |
| `META_VERSION` | `io.modelcontextprotocol/protocolVersion` | 请求的协议版本 |
| `META_CAPABILITIES` | `io.modelcontextprotocol/clientCapabilities` | 客户端能力 |
| `META_CLIENT` | `io.modelcontextprotocol/clientInfo` | 客户端信息 |
| `META_SERVER` | `io.modelcontextprotocol/serverInfo` | 服务器信息 |
| `META_SUBSCRIPTION` | `io.modelcontextprotocol/subscriptionId` | 新协议事件流的订阅标识 |

消息判别规则：

- `readMessage` 要求 `jsonrpc === "2.0"`，`params` 若存在必须是对象；
- 有 `method` 且无 `id`：通知；
- 有 `method` 且有合法 `id`：请求；
- 无 `method`：响应，且 `result` 与 `error` 必须恰好存在一个；
- 批量数组不会被当作单条消息接受。

`requestEra` 根据 `initialize` 或 `params._meta` 中的版本判断时代。`refusesLegacy` 检查 `initialize` 的错误数据里是否声明只支持 `MODERN_VERSION`，用于自动回退到无状态握手。

错误码：`-32601` 方法不存在、`-32602` 参数无效、`-32603` 内部错误、`-32000` 服务器不可用（Router 自定义，用于上游无法连接或启动）。

`LIST_METHODS` 定义四类列表；`LIST_CHANGED` 把上游的列表变更通知映射到需要失效的列表。`sharedMethod` 规定共享实例只允许 `ping`、`completion/complete`、`tools/*`、`resources/*`、`prompts/*`，避免某个代理改变所有人的连接状态（例如日志级别）。

**章节来源**
- [jsonrpc.ts:20-153](file://src/agent-host/mcp-router/jsonrpc.ts#L20-L153)

### 实例与链路：Engine 的转发模型

#### `Instance` 与共享范围

一个 `Instance` 是一条到上游服务器的连接。共享范围由服务器类型与运行设置决定：

| 共享范围 | 触发条件 | 实例 key 维度 |
| --- | --- | --- |
| `link` | `spec.type === "http"` | 每个 `Link` 独立 |
| `folder` | stdio 且运行模式为 `folder` | 每个工作区目录 |
| `all` | stdio 且运行模式为 `all` | 全局一个，目录用宿主 home |
| `session` | 其他 stdio | 每个调用方 key |

实例带有：

- `spec`：服务器运行内容的摘要，用于绑定缓存答案；
- `lazy`：stdio 实例可以延迟到第一次真实请求才启动；
- `idleMs`：stdio 实例的空闲停止时间；HTTP 实例为 `null`，不按空闲停止；
- `startMs`：握手超时；
- `open()`：由 Router 注入，负责真正启动子进程或建立上游连接；
- `listed`、`status`、`ended` 回调：把工具列表、启动状态、结束事件回报给 Router。

#### 启动与握手

`ensure` 保证实例只启动一次。`start` 的流程是：

1. 调用 `open()` 得到 `Upstream`（传输 + stderr 读取器）；
2. 绑定 `onmessage`、`onerror`、`onclose`；
3. 启动传输；
4. 在 `startMs` 内完成握手；超时错误为“服务器名 + did not answer in N s”；
5. 成功后记录 `startedAt`，清空失败原因。

失败原因会优先识别 `ENOENT` 为 `Command not found`，否则附上 stderr 的最后一行（`lastLine` 截断到 300 字符）。

握手根据链路时代选择：

- 旧协议链路：发送 `initialize`，携带客户端声明的版本、能力与客户端信息；
- 新协议链路且非共享实例：先发送 `server/discover` 探测，等待时间取 `min(5 秒, startMs / 2)`；失败则回退 `initialize`；
- 旧链路先 `initialize`，如果服务器以“只支持新协议”拒绝，则再尝试 `server/discover`。

接受结果时，实例记录 `era` 与 `init`，写入 `Answers.opened`；旧协议还会向上游发送 `notifications/initialized`。新协议会设置传输的协议版本。

#### 请求编号重写与结果封装

代理的请求进入 `Link`，`Link` 交给 `Instance.forward`。实例为每个转发请求分配自己的 `id`（`nextId++`），并记录“实例 id → 原链路 id”的映射，因此不同链路之间永远看不到彼此的请求编号。

- 列表请求的第一页会被标记为 `keeps`，其结果写入 `Answers.listed`；
- `tools/call` 更新 `lastCallAt`；
- 进度 token 会被改写成实例自己的 token，返回时再映射回原链路；
- 当上游是新协议、链路是旧协议时，请求会补上 `_meta` 中的版本、能力与客户端信息；
- 响应返回时，`tools/list` 结果先经过 `Link.filterTools` 去掉被关闭或被暂扣的工具，再按需要补成新协议的 `resultType: "complete"` 与服务器元数据。

#### 反向请求：elicitation、sampling 与 `input_required`

上游服务器也可能向客户端发请求，例如 elicitation（请求用户补充信息）或 sampling（请求模型生成）。`Instance.serverRequest` 的处理是：

- `ping` 直接由 Router 回答；
- 其他请求通过 `target()` 选择一个链路：
  - `folder`/`all` 共享实例只有在恰好一个链路有未完成请求时才转发，否则无法确定归属；
  - 非共享实例优先选最后一个有未完成请求的链路，否则选最近活跃的链路；
- 新协议链路不能回答旧式服务器请求，返回 `-32601`；
- 旧协议链路通过 `Link.request` 收到请求并回答。

新协议的 `input_required` 结果对旧客户端不可读。`inputRequired` 会把 `inputRequests` 中的每一项转换成旧协议的请求发给链路，收集回答后，带上 `inputResponses` 与 `requestState` 重新发起原调用；某项没有回答时默认 `{ action: "decline" }`。

#### 上游通知

`serverNotification` 处理三类通知：

- `notifications/progress`：把实例 token 换回链路 token 后只发给对应链路；
- `notifications/cancelled`：让链路把它发出的、对应上游请求的等待项取消；
- 列表变更：先让 `Answers.stale` 删除失效缓存，再通知所有链路；共享实例只放行 `notifications/resources/updated`，避免一个代理的资源变更干扰所有人。

#### 空闲停止与结束

`touch()` 刷新活跃时间并按 `idleMs` 安排检查。空闲检查只有在没有未完成转发、也没有链路在等待回答时才停止实例。`stop` 会结束所有未完成请求（以 `-32000` 回答），关闭传输；`closed` 表示上游自行退出，会把 stderr 最后一行写进状态与日志。

**章节来源**
- [engine.ts:30-130](file://src/agent-host/mcp-router/engine.ts#L30-L130)
- [engine.ts:200-360](file://src/agent-host/mcp-router/engine.ts#L200-L360)
- [engine.ts:360-600](file://src/agent-host/mcp-router/engine.ts#L360-L600)
- [engine.ts:600-760](file://src/agent-host/mcp-router/engine.ts#L600-L760)

### `Link`：工具过滤、拒绝与调用结果

`Link` 是单个代理到实例的连接。它从第一条请求判断时代：

- `initialize` → 旧协议；
- `_meta` 中有协议版本 → 新协议；
- 否则按旧协议处理。

`Link` 维护：

- `open`：链路发出、尚未回答的请求 id；
- `asked`：发给链路的请求及其回答回调；
- `calls`：尚未结束的 `tools/call`，用于生成 `CallOutcome`。

#### 列表过滤

`filterTools` 调用 `withoutTools`，去掉满足以下任一条件的工具：

- `policy.toolOff(name)`：该工具被全局关闭；
- `policy.heldTool(tool)` 非空：该工具是新增或被修改，等待用户接受。

#### 调用拒绝

`refusal` 在任何转发之前执行：

- 服务器对该会话关闭，且请求不是空列表可回答的方法：拒绝；
- `tools/call` 的工具被关闭：拒绝；
- 工具是新增：提示用户必须先接受；
- 工具已变更：提示用户必须接受变更。

拒绝使用 `-32602`，并把该次调用标记为 `refused`，因此最终调用结果不是 `error`，而是 `refused`。

当服务器对会话关闭时，四类列表请求返回空列表，而不是报错，这样代理仍能正常启动与展示。

#### 结果判定：`CallOutcome`

调用结束时，`Link.ended` 生成：

| 字段 | 说明 |
| --- | --- |
| `tool` | 工具名，最长保留 128 字符 |
| `at` | 调用开始时间 |
| `ms` | 耗时 |
| `bytes` | 结果或错误的 JSON 字节数 |
| `result` | `ok`、`tool-error`、`error`、`refused`、`cancelled` |
| `error` | 非 `ok` 时的错误文本 |

判定规则：

- 没有响应，且原因是客户端取消 → `cancelled`；
- 没有响应 → `error`；
- 有 JSON-RPC `error`，且此前被本地策略拒绝 → `refused`；
- 有 JSON-RPC `error` → `error`；
- 结果 `isError === true` → `tool-error`；
- 其他 → `ok`。

**章节来源**
- [engine.ts:760-1001](file://src/agent-host/mcp-router/engine.ts#L760-L1001)
- [engine.ts:100-130](file://src/agent-host/mcp-router/engine.ts#L100-L130)

### 命令拼装与子进程

`RouterDeps.command(server)` 返回 `ServerCommand`（`command`、`args`、`env`）或一个字符串错误。字符串表示“无法启动”，例如某个 key 没有值；Router 会把它作为失败原因。

stdio 服务器启动前还会检查 `folder` 是否存在且为目录，不存在则报错。随后调用 `startCommand`：

- 传入服务器名、命令、工作目录、进程依赖；
- `quitting()` 让子进程随宿主退出而结束；
- stderr 通过回调追加到实例日志，并只保留最后 `MCP_STDERR_BYTES` 字节。

`command.ts` 本身不负责读取 Marketplace 配置或拼装参数；命令、参数与环境由宿主注入的 `RouterDeps.command` 组装，`command.ts` 负责进程生命周期与输出捕获。

**章节来源**
- [router.ts:650-700](file://src/agent-host/mcp-router/router.ts#L650-L700)
- [command.ts](file://src/agent-host/mcp-router/command.ts)

### 调用记录：`calls.ts`

每次经过 Router 的工具调用写一行 JSONL，按 UTC 日期分文件，保留 30 天（`MCP_CALL_DAYS`）。

记录只包含元数据，**不包含参数和返回值**。`callLine` 只保留白名单字段：

- `at`、`serverId`、`sessionId`、`agentId`；
- `tool`（截断到 128 字符）、`ms`、`bytes`、`result`；
- 非 `ok` 时的 `error`（压缩空白并截断到 `MCP_CALL_ERROR_CHARS`）；
- 没有会话时，才保留 `folder`（最多 1024 字符）与 `app`。

`McpCalls.add` 通过串行 Promise 保证写入顺序；写入前创建目录、每天清理一次过期文件、以 `0600` 权限追加，并通知存储层。写入失败只记日志，不向调用方抛错。

`list` 支持按服务器、起始时间、结束时间、失败过滤与工具名子串查询，默认每页大小受 `MCP_CALLS_PAGE` 限制，结果按时间倒序。

#### 读取时的行校验与历史 `agentId` 兼容

`readLine` 把无法确认来源的行当作“不是 Kettu 写的”而丢弃：空行、超过 8192 字节的行、非 JSON、非对象、`at`/`serverId`/`tool`/`ms`/`bytes` 类型不对、`result` 不在五种枚举内的行都会返回 `null`。`folder` 只在 `sessionId === null` 且为字符串时保留；`app` 还会经过 `terminalApp` 校验，不合法时只省略该字段，不影响同一行的其余内容。

`agentId` 的校验是这一读取路径的兼容点：

- `agentId` 为 `null` 是允许的（例如应用自身文件发起的桥接没有 Agent）；
- 非 `null` 时，`readLine` 调用 `isStoredAgentId(agentId)`，而不是运行时的 `isAgentId`。

`isStoredAgentId` 接受当前 `HARNESS_IDS` 与 `RETIRED_HARNESS_IDS` 中的 Harness id；对 `<harness>~<slug>` 形式的附加 Agent，还接受 `deepseek`、`codebuddy`、`zcode` 以及 `MULTI_AGENT_HARNESSES`（`claude-code`、`codex`、`antigravity`）下的 id。因此：

- 已停用 Harness 的普通 Agent id（如 `opencode`）仍能通过校验；
- 已停用 Harness 下曾经创建的附加 Agent（如 `deepseek~old`）也能通过校验；
- 这些既有日志不会被当作损坏行丢弃，而会继续出现在历史调用中。

需要区分写入与读取：新调用记录由宿主在调用结束时写入，`agentId` 取自当前会话的 Agent，或桥接头指定的 Agent（可能为 `null`，见 [host.ts:1358-1366](file://src/agent-host/host.ts#L1358-L1366)）；读取端点只展示已落盘的记录。`isStoredAgentId` 兼容**不参与** Router 的鉴权、会话授予、服务器路径或工具开关，也**不表示**已停用 Harness 的 Agent 仍能发起新的 MCP 调用。它只是让历史工具日志在集成下线后仍可读。

真正无法识别的 `agentId`（既非当前也非已停用 Harness）仍会使整行被丢弃。

> **与目标描述的差异**：`calls.ts` 只负责调用记录，不负责实例 stderr 日志。`McpServerLog` 与“每个服务器保留最近 4 份已结束实例日志”（`ENDED_LOGS = 4`）由 `router.ts` 实现；`logsOf` 返回实例 id、服务器 id、会话 id、目录、是否运行中与 stderr 文本。

**章节来源**
- [calls.ts:1-29](file://src/agent-host/mcp-router/calls.ts#L1-L29)
- [calls.ts:35-54](file://src/agent-host/mcp-router/calls.ts#L35-L54)
- [calls.ts:56-88](file://src/agent-host/mcp-router/calls.ts#L56-L88)
- [calls.ts:101-129](file://src/agent-host/mcp-router/calls.ts#L101-L129)
- [calls.ts:133-170](file://src/agent-host/mcp-router/calls.ts#L133-L170)
- [agents.ts:56-64](file://src/shared/agents.ts#L56-L64)
- [agents.ts:66-111](file://src/shared/agents.ts#L66-L111)
- [agents.ts:175-196](file://src/shared/agents.ts#L175-L196)
- [mcp-insight.ts:143-166](file://src/shared/mcp-insight.ts#L143-L166)
- [router.ts:54-64](file://src/agent-host/mcp-router/router.ts#L54-L64)
- [router.ts:560-580](file://src/agent-host/mcp-router/router.ts#L560-L580)
- [router.ts:840-870](file://src/agent-host/mcp-router/router.ts#L840-L870)

### 答案缓存与 `specDigest`

`answers.ts` 缓存每个命令服务器最后一次的：

- `initialize` 结果（旧协议）或 `server/discover` 结果（新协议）；
- 四类列表的第一页。

缓存以 `serverId + specDigest` 为键。`specDigest` 的计算只包含“运行什么”：

- stdio：命令、参数、环境变量**名称**、可选 runtime；
- HTTP：URL 与传输类型。

它**不包含环境变量的值**。因此轮换一个 key 的值不会让缓存失效；只有命令、参数或环境变量名称变化才会重新开始。

限制：

- 单个服务器缓存最多 1 MB（`MAX_ANSWER_BYTES`），超过则不缓存；
- 最多保留 200 个服务器（`MAX_ANSWER_SERVERS`），超出时淘汰最旧的；
- 服务器被删除时，`keep` 会清理对应条目；
- 上游发出列表变更通知时，`stale` 删除对应列表，下一次重新请求。

缓存的用途是让 stdio 实例“惰性启动”：代理可以先完成 `initialize` 与 `tools/list`，而不必等子进程真正启动；第一次真实调用才启动进程。HTTP 服务器不缓存握手答案，因为它本身就需要连接。

> **与目标描述的差异**：elicitation/sampling 类反向请求不在 `answers.ts` 中处理，而在 `engine.ts` 的 `Instance.serverRequest`、`Link.request` 与 `inputRequired` 中转发。`answers.ts` 的职责是握手与列表答案缓存，并导出 `specDigest`。

**章节来源**
- [answers.ts:1-159](file://src/agent-host/mcp-router/answers.ts#L1-L159)
- [engine.ts:500-600](file://src/agent-host/mcp-router/engine.ts#L500-L600)

### 工具变更与信任

#### 记录内容

`tool-changes.ts` 为每个服务器保存：

- `accepted`：用户已接受的工具定义，按名称索引；
- `latest`：服务器最近一次列出的工具定义；
- `since`：第一次出现未接受内容的时间。

第一次看到某个服务器的工具列表（添加服务器时或升级后）会被视为用户已接受。之后：

- 新增的工具 → `added`；
- 描述或参数变化的工具 → `changed`；
- 两者都等待用户审阅。

#### 信任判定

`toolGuard(server)` 返回：

| 结果 | 条件 | 行为 |
| --- | --- | --- |
| `by-agent` | stdio 且运行模式为 `agent` | 由代理自己运行，Router 不拦截 |
| `note` | 受信来源 | 默认放行，但变更仍需提示 |
| `hold` | 其他来源 | 变更的工具从列表移除，调用被拒绝，直到用户接受 |

受信来源包括：

- Marketplace 注册表条目：id 匹配 `REGISTRY_ID` 且不是导入的；
- 插件服务器：运行插件目录内的程序，或通过 `npx`/`bunx`/`uvx`/`pnpx` 运行**精确版本**的包。

社区列表、手工添加、导入的服务器、项目级服务器都属于不受信来源，默认 `hold`。

#### 指纹与规范化

工具定义通过 `src/shared/mcp-fingerprint.ts` 生成指纹，与用户已接受的定义比对。为了让“语义相同但写法不同”不被误判为变更，`tool-changes.ts` 还做 JSON Schema 规范化：

- 对象键排序；
- 剥离标准 `$schema` 声明，避免任意文本藏进 `$schema` 绕过摘要；
- 空的 `properties`、`patternProperties`、`$defs`、`definitions`、`dependentSchemas` 视为省略；
- 空的 `required` 视为省略，字符串数组去重排序；
- `items` 支持单 Schema 与元组数组；
- `dependencies` 的值可以是 Schema 或属性名数组；
- 其他子 Schema 关键字递归规范化。

#### 变更后的行为

当服务器工具发生变化：

- 不受信服务器：变更工具从 `tools/list` 结果中移除；`tools/call` 命中时返回 `-32602`，说明必须先接受；
- 受信服务器：工具仍可见，但 Router 会提示变更；
- 用户接受后，下一次列表恢复显示，调用放行；
- `heldChanged(serverId)` 会让该服务器的链路重新列举；如果某个链路正在处理 `tools/list` 响应，则跳过它，避免自我打断。

`serversChanged` 还会检测 `toolsOff` 的变化；工具开关变化也会触发列表变更通知。

**章节来源**
- [tool-changes.ts:1-100](file://src/agent-host/mcp-router/tool-changes.ts#L1-L100)
- [tool-changes.ts:100-200](file://src/agent-host/mcp-router/tool-changes.ts#L100-L200)
- [router.ts:520-570](file://src/agent-host/mcp-router/router.ts#L520-L570)
- [router.ts:780-870](file://src/agent-host/mcp-router/router.ts#L780-L870)
- [mcp-fingerprint.ts](file://src/shared/mcp-fingerprint.ts)

### 项目级服务器与开关语义

项目级服务器由 `project-mcp.ts` 在会话挂载时注册进同一份服务器列表，id 以 `PROJECT_SERVER = "project:"` 开头。Router 只看到扁平的 `servers()` 列表，并按 id 的 digest 生成独立路径，因此：

- 项目级服务器与全局服务器**并存**，不会因为同名而互相覆盖；
- 每个服务器有独立的路径、实例 key 与工具集合；
- 项目级服务器默认属于不受信来源，工具变更会被 `hold`。

一个服务器对某个调用方是否可见，由四层条件共同决定：

1. **全局启停**：`server.on`；关闭时路径返回 `404`；
2. **会话授予**：`RouterCaller.servers`；未授予返回 `403`；
3. **会话级关闭**：`setSessionOff(sessionId, serverId, off)`；关闭后列表为空、调用被拒绝；
4. **工具级关闭**：`server.toolsOff`；该工具从列表移除，调用被拒绝。

`setSessionOff` 只影响指定会话；如果调用方是文件夹级 token，则只有当它覆盖的所有会话都关闭该服务器时，才视为关闭。每次开关变化都会对该服务器相关的链路发出 `notifications/tools/list_changed`，让代理重新列举。会话结束时 `sessionEnded` 清理该会话的关闭记录。

> 说明：`project-mcp.ts` 负责把项目配置转换为服务器条目并注册；Router 侧的可见行为由上述四层条件决定，不存在按名称合并工具的步骤。

**章节来源**
- [router.ts:840-895](file://src/agent-host/mcp-router/router.ts#L840-L895)
- [router.ts:520-560](file://src/agent-host/mcp-router/router.ts#L520-L560)
- [tool-changes.ts:40-80](file://src/agent-host/mcp-router/tool-changes.ts#L40-L80)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)

## 一次完整调用：时序与示例报文

下面的时序覆盖：连接建立 → `initialize` / `notifications/initialized` → 列工具 → 调用工具 → 结果与 `CallOutcome` → 记录与日志可见。

```mermaid
sequenceDiagram
    participant Agent as "代理"
    participant Service as "回环服务"
    participant Router as "McpRouter"
    participant Link as "Link"
    participant Inst as "Instance"
    participant Up as "上游服务器"
    participant Answers as "Answers"
    participant Calls as "McpCalls"
    participant Logs as "实例日志"

    Agent->>Service: "POST /servers/{digest} initialize"
    Service->>Service: "校验 Origin、Host、token"
    Service->>Router: "handle(req, res, caller, path)"
    Router->>Router: "解析服务器并检查授予"
    Router->>Link: "openSession 或桥接建立 Link"
    Link->>Inst: "initialize"
    Inst->>Answers: "读取缓存的握手答案"
    alt "缓存命中"
        Answers-->>Inst: "era 与 init"
    else "需要启动"
        Inst->>Up: "initialize 或 server/discover"
        Up-->>Inst: "结果"
        Inst->>Answers: "opened 写入缓存"
    end
    Inst-->>Link: "legacyInit 或 modernDiscover"
    Link-->>Agent: "initialize 结果"
    Agent->>Router: "notifications/initialized"
    Router->>Up: "notifications/initialized（旧协议）"

    Agent->>Router: "tools/list"
    Router->>Link: "请求"
    Link->>Inst: "forward"
    Inst->>Up: "tools/list（实例 id）"
    Up-->>Inst: "工具列表"
    Inst->>Answers: "listed 写入首页"
    Inst-->>Link: "结果"
    Link->>Link: "filterTools 去掉关闭或暂扣项"
    Link-->>Agent: "过滤后的工具列表"

    Agent->>Router: "tools/call"
    Router->>Link: "记录 calls 中的 tool 与时间"
    Link->>Inst: "forward"
    Inst->>Up: "tools/call（实例 id）"
    Up-->>Inst: "结果或 JSON-RPC error"
    Inst-->>Link: "响应"
    Link->>Link: "生成 CallOutcome"
    Link->>Calls: "add(record)"
    Link-->>Agent: "结果或错误"
    Router->>Logs: "stderr 尾部持续累积"
```

**图表来源**
- [router.ts:300-520](file://src/agent-host/mcp-router/router.ts#L300-L520)
- [engine.ts:300-520](file://src/agent-host/mcp-router/engine.ts#L300-L520)
- [engine.ts:760-1001](file://src/agent-host/mcp-router/engine.ts#L760-L1001)
- [answers.ts:90-159](file://src/agent-host/mcp-router/answers.ts#L90-L159)
- [calls.ts:101-129](file://src/agent-host/mcp-router/calls.ts#L101-L129)

### 示例报文

以下为结构示意，省略了无关字段与具体业务内容。

**1. `initialize` 请求**

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {},
    "clientInfo": { "name": "example-agent", "version": "0.0.0" }
  }
}
```

Router 会用一个旧协议结果回答，版本取“客户端请求版本”与服务器版本中较早的一个，并在能力中补上 `tools.listChanged`。随后客户端发送 `notifications/initialized`。

**2. `tools/list` 响应片段**

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "tools": [
      {
        "name": "search",
        "description": "示例工具",
        "inputSchema": { "type": "object" }
      }
    ]
  }
}
```

如果服务器被本会话关闭，结果是空列表；如果某工具被关闭或被暂扣，它不会出现在这里。

**3. `tools/call` 参数**

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": { "name": "search", "arguments": { "query": "example" } }
}
```

**4. 工具自身报错（`isError` 结果）**

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": { "isError": true, "content": [] }
}
```

这表示**调用成功到达工具，但工具返回了错误**；`CallOutcome.result` 为 `tool-error`。

**5. 协议层错误（JSON-RPC error）**

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "error": { "code": -32000, "message": "服务器不可用" }
}
```

这表示请求没有被工具正常处理，例如上游无法启动或连接失败；`CallOutcome.result` 为 `error`。若是本地策略拒绝（工具关闭或待接受），错误码为 `-32602`，结果为 `refused`。

**6. 调用记录**

```json
{
  "at": 0,
  "serverId": "example/server",
  "sessionId": "session-id",
  "agentId": "claude-code",
  "tool": "search",
  "ms": 12,
  "bytes": 42,
  "result": "ok"
}
```

记录不含参数与返回值；失败时额外带 `error`，没有会话时才带 `folder` 与 `app`。`agentId` 可以为 `null`；读取历史时，非 `null` 的 `agentId` 通过 `isStoredAgentId` 校验，因此已停用 Harness 的旧记录仍会保留。

## 超时、消息大小与取消

### 超时

- 实例启动与握手：由服务器运行设置中的 `startSeconds` 决定，错误为“未在 N 秒内回答”；
- 新协议探测：`min(5 秒, startMs / 2)`，避免对旧服务器长时间等待；
- 空闲停止：stdio 实例按 `idleMinutes`，HTTP 实例不按空闲停止；
- 无状态请求没有 Router 层的独立超时；客户端关闭 HTTP 响应即取消。

### 消息大小

| 限制 | 值 | 位置 | 行为 |
| --- | --- | --- | --- |
| HTTP 请求体 | 16 MB | `router.ts` 的 `BODY_BYTES` | 超过抛 `RangeError`，映射为 `413` |
| 桥接单行 | 16 MB | `transports.ts` 的 `MAX_LINE_BYTES` | 缓冲区超限且无换行时销毁连接 |
| 单服务器答案缓存 | 1 MB | `answers.ts` | 超过则不缓存，进程会被真正启动 |
| 单服务器工具集合 | 8 MB / 2000 个 | `tool-changes.ts` | 超出不读回 |
| 调用记录单行 | 8192 字节 | `calls.ts` 的 `readLine` | 读取时丢弃超长或异常行 |
| 实例 stderr | `MCP_STDERR_BYTES` | `mcp-insight.ts` + `router.ts` | 只保留尾部 |

**Router 不对工具结果做主动截断**。16 MB 是请求体与桥接单行的硬边界；结果本身通过 HTTP 或行传输返回，若超过传输能力会表现为连接/请求失败，而不是被静默裁剪。`CallOutcome.bytes` 只记录结果或错误的 JSON 字节数，便于在记录中判断结果规模。

### 取消

- 客户端发送 `notifications/cancelled`：`Link` 删除对应未完成请求，调用结果记为 `cancelled`，`Instance.notify` 把链路 id 换成实例 id 后转发上游；
- 链路关闭：`Instance.detach` 对每条未完成转发向上游发送 `notifications/cancelled`；
- 上游取消：`serverCancelled` 把对应的“服务器向客户端发出的请求”取消；
- 无状态 HTTP：关闭响应会合成 `notifications/cancelled`；
- 桥接超长行：直接销毁 socket，等价于连接级取消。

**章节来源**
- [router.ts:386-445](file://src/agent-host/mcp-router/router.ts#L386-L445)
- [transports.ts:10-60](file://src/agent-host/mcp-router/transports.ts#L10-L60)
- [engine.ts:360-460](file://src/agent-host/mcp-router/engine.ts#L360-L460)
- [engine.ts:600-700](file://src/agent-host/mcp-router/engine.ts#L600-L700)
- [answers.ts:30-45](file://src/agent-host/mcp-router/answers.ts#L30-L45)
- [calls.ts:24-27](file://src/agent-host/mcp-router/calls.ts#L24-L27)

## 多服务器、同名工具与故障隔离

### 服务器维度命名空间

Router 不把多个服务器的工具合并成一张全局表。每个服务器有独立的：

- 路径（`/servers/<digest>`）；
- `Instance`（可能被多个 `Link` 共享）；
- 工具列表、工具开关与信任记录。

因此，两个服务器即使有同名工具，也不会在 Router 内部产生歧义：请求进入哪个路径，就只会在那个服务器的实例中查找工具。代理侧如果只看到一个扁平命名空间，需要由代理或客户端自行加前缀/命名空间；Router 本身不实现名称合并，也不实现跨服务器前缀。

### 工具描述合并

Router 不做描述合并。描述、参数 Schema 与 `isError` 结果都按服务器原样转发；`tools/list` 的过滤只针对关闭或暂扣的工具，不会把另一个服务器的工具混入。

### 调用歧义

`tools/call` 的归属由“请求来自哪个 `Link`、该 `Link` 属于哪个 `Instance`、该实例属于哪个服务器”唯一确定。只有一种情况需要 Router 猜测：上游服务器主动向客户端发请求，而实例被多个链路共享时，`target()` 必须选择一个链路。此时：

- `folder`/`all` 共享实例：只有恰好一个链路有待回答请求才转发，否则拒绝；
- 非共享实例：优先最后一个有待回答请求的链路，否则最近活跃的链路；
- 无法确定时不猜测，返回错误。

### 一个服务器不可用

一个服务器的启动失败、进程退出或 HTTP 连接断开，只影响该服务器的实例：

- 该实例上未完成的请求以 `-32000` 回答；
- 该服务器的状态变为 `error` 或 `idle`；
- 其他服务器的实例、链路与工具列表不受影响；
- 下一次请求会尝试重新启动该实例（“链接保留，下一次请求重新启动”）。

`serversChanged` 也只在服务器的运行内容、共享范围或启用状态变化时停止对应实例，而不会重启全部服务器。

**章节来源**
- [router.ts:300-430](file://src/agent-host/mcp-router/router.ts#L300-L430)
- [engine.ts:360-520](file://src/agent-host/mcp-router/engine.ts#L360-L520)
- [engine.ts:780-900](file://src/agent-host/mcp-router/engine.ts#L780-L900)
- [router.ts:780-830](file://src/agent-host/mcp-router/router.ts#L780-L830)

## 排障清单

| 现象 | 可能原因 | 检查与处理 |
| --- | --- | --- |
| stdio 子进程立即退出 | 命令本身报错、缺少系统依赖、工作目录不存在 | 查看实例 stderr 尾部；日志只保留 `MCP_STDERR_BYTES`，最后一行会进入启动失败原因 |
| 提示“命令找不到” | `command` 不在 `PATH` 中，或包装脚本不存在 | 检查 `RouterDeps.command` 返回的命令与工作区环境；`ENOENT` 会被识别为 `Command not found` |
| 提示缺少 key | 环境变量值为空，`command(server)` 返回字符串错误 | 在 Marketplace 中补齐密钥；命令组装失败不会启动子进程 |
| 握手超时 | 服务器启动慢、首次下载依赖、stdin/stdout 不兼容 | 增大运行设置中的启动秒数；确认服务器输出的是 JSON-RPC 行而不是日志 |
| 工具列表为空 | 服务器被本会话关闭；工具被关闭或暂扣；上游列表本身为空 | 检查会话开关、工具开关与信任状态；关闭服务器时列表按设计返回空数组 |
| 上游 HTTP 返回 401 | OAuth token 过期或未登录 | Router 会取消响应体、调用 `refused(serverId, used)` 续签并重试一次；再次 401 则提示去 Marketplace 登录 |
| 桥接被拒 | 缺少 `kettu-cwd`、`kettu-agent`，或未带 `kettu-session` | 由桥接启动方补全头；前置服务在进入 Router 前拒绝 |
| 会话冲突 | 同一调用方持有过多会话 | Router 每个调用方对每个服务器最多 16 个会话，新会话挤掉最旧的；会话头与调用方/服务器不匹配时为 `404` |
| 请求体过大 | 超过 16 MB | 返回 `413`；桥接单行超过 `MAX_LINE_BYTES` 会直接断链 |
| 结果看似被截断 | 实际是上游返回较少，或客户端/网络中断 | Router 不主动截断结果；检查 `CallOutcome.bytes` 与上游日志 |
| 工具变更后不可用 | 不受信服务器的工具新增或变更 | 在 Marketplace 中审阅并接受；受信服务器会放行但提示变更 |
| 升级后历史调用记录中缺少某些旧行 | 该行的 `agentId` 不属于当前或已停用的 Harness，或该行超过 8192 字节、字段类型不合法 | `readLine` 用 `isStoredAgentId` 读取，已停用 Harness 的记录会保留；真正无法识别的行仍被丢弃。读取兼容不会恢复已停用 Agent 的调用能力 |

> **关于 409 / 406**：当前实现不会返回 `409 Conflict` 或 `406 Not Acceptable`。会话相关失败表现为 `404`（会话不存在或不匹配）、`405`（非 POST）、`400`（未先 `initialize`）、`403`（未授予）或 `413`（请求体过大）。排障时应按这些状态码定位。

**章节来源**
- [router.ts:300-430](file://src/agent-host/mcp-router/router.ts#L300-L430)
- [router.ts:650-730](file://src/agent-host/mcp-router/router.ts#L650-L730)
- [engine.ts:260-360](file://src/agent-host/mcp-router/engine.ts#L260-L360)
- [engine.ts:860-960](file://src/agent-host/mcp-router/engine.ts#L860-L960)
- [transports.ts:20-60](file://src/agent-host/mcp-router/transports.ts#L20-L60)
- [calls.ts:56-88](file://src/agent-host/mcp-router/calls.ts#L56-L88)

## 契约—实现—测试对照

| 契约 | 实现 | 测试 |
| --- | --- | --- |
| 未授予的服务器返回 403；未知/关闭的服务器返回 404 | `router.ts` 的 `handle` | `router.test.ts` |
| 每个调用方对每个服务器最多 16 个会话，新会话挤掉旧会话 | `router.ts` 的 `openSession` | `router.test.ts` |
| 桥接必须使用 `Upgrade: kettu-mcp`；应用/代理桥接可回退为空服务器 | `router.ts` 的 `upgrade`、`upgradeEmpty` | `router.test.ts` |
| 按行 JSON-RPC、跨块字符、16 MB 单行上限、半开连接关闭 | `transports.ts` 的 `LineTransport` | `transports.test.ts` |
| 无状态请求独立响应；可先事件流后结果；关闭响应即取消 | `transports.ts` 的 `StatelessTransport` | `transports.test.ts` |
| JSON-RPC 消息判别、双时代元数据、错误码与列表变更映射 | `jsonrpc.ts` | `engine.test.ts`、`router.test.ts` |
| `initialize` / `server/discover` 握手、版本协商、能力补全、旧新协议回退 | `engine.ts` 的 `Instance.open`、`legacyInit`、`modernDiscover` | `engine.test.ts` |
| 请求编号重写、进度 token 映射、结果封装、反向请求 | `engine.ts` 的 `Instance` 与 `Link` | `engine.test.ts` |
| 工具关闭/暂扣的过滤与 `-32602` 拒绝；五种调用结果判定 | `engine.ts` 的 `Link.filterTools`、`refusal`、`ended` | `engine.test.ts`、`tool-changes.test.ts` |
| 调用记录字段白名单、按天分文件、30 天保留、查询过滤 | `calls.ts` 的 `McpCalls`、`callLine`、`list` | `calls.test.ts` |
| 历史记录读取以 `isStoredAgentId` 接受已停用 Harness 的 `agentId`，不把旧记录当作损坏行 | `calls.ts` 的 `readLine`、`agents.ts` 的 `isStoredAgentId` | `calls.test.ts`（`keeps historical calls from retired agents`） |
| 握手与列表答案缓存、`specDigest` 只含环境变量名 | `answers.ts` 的 `Answers`、`specDigest` | `answers.test.ts` |
| 首次列表视为接受；不受信来源变更后 `hold`；受信来源 `note` | `tool-changes.ts` 的 `toolGuard`、`trustedSource` | `tool-changes.test.ts` |
| 工具指纹与 JSON Schema 归一化，避免误判与注入 | `tool-changes.ts`、`mcp-fingerprint.ts` | `tool-changes.test.ts` |
| 按命令、参数、环境在工作目录启动子进程并捕获 stderr | `command.ts` 的 `startCommand` | `command.test.ts` |

**章节来源**
- [router.ts:300-520](file://src/agent-host/mcp-router/router.ts#L300-L520)
- [transports.ts:10-155](file://src/agent-host/mcp-router/transports.ts#L10-L155)
- [engine.ts:200-1001](file://src/agent-host/mcp-router/engine.ts#L200-L1001)
- [calls.ts:1-170](file://src/agent-host/mcp-router/calls.ts#L1-L170)
- [calls.test.ts:34-39](file://src/agent-host/mcp-router/calls.test.ts#L34-L39)
- [agents.ts:175-187](file://src/shared/agents.ts#L175-L187)
- [answers.ts:1-159](file://src/agent-host/mcp-router/answers.ts#L1-L159)
- [tool-changes.ts:1-200](file://src/agent-host/mcp-router/tool-changes.ts#L1-L200)

## 结论

MCP Router 的核心设计是“**把授权、凭据与生命周期留在 Host 内，把标准 MCP 协议留给代理**”：

- 三种接入形态覆盖标准有状态客户端、桥接的行协议与无状态协议，并在 `jsonrpc.ts` 中统一为可校验的消息模型；
- `Instance` 负责上游连接、握手、共享范围、空闲停止与请求编号隔离；`Link` 负责单个代理的可见性、拒绝策略与调用结果判定；
- 工具信任由 `tool-changes.ts` 与指纹模块共同完成，不受信服务器的新增/变更工具默认不可见、不可调用，受信服务器默认放行但仍提示；
- 调用记录与实例日志分离：`calls.ts` 只写元数据，stderr 由 Router 保留最近若干份已结束实例日志；
- 调用记录读取时用 `isStoredAgentId` 校验 `agentId`，已停用 Harness 的历史记录仍可显示；这仅是历史日志兼容，不改变鉴权、会话授予或调用入口；
- 项目级与全局服务器以独立 id 并存，通过全局启停、会话授予、会话关闭与工具关闭四层条件决定可见性。

需要特别记住的三个实现事实是：**Router 不主动截断工具结果**，16 MB 是请求体与桥接单行的边界；**elicitation/sampling 的反向转发在 `engine.ts`，不在 `answers.ts`**，后者只缓存握手与列表答案；**已停用 Harness 的调用记录仍可读取，但不能据此认为这些 Agent 还能发起新的 MCP 调用**。排查问题时按这些边界与真实的 HTTP 状态码定位，通常能快速缩小范围。