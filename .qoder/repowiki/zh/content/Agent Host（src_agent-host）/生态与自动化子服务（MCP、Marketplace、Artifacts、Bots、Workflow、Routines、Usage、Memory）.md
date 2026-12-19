# 生态与自动化子服务（MCP、Marketplace、Artifacts、Bots、Workflow、Routines、Usage、Memory）

<cite>
**本文引用的文件**
- [router.ts](file://src/agent-host/mcp-router/router.ts)
- [engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [command.ts](file://src/agent-host/mcp-router/command.ts)
- [answers.ts](file://src/agent-host/mcp-router/answers.ts)
- [tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [jsonrpc.ts](file://src/agent-host/mcp-router/jsonrpc.ts)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [config-backup.ts](file://src/agent-host/config-backup.ts)
- [host.ts](file://src/agent-host/host.ts)
- [storage.ts](file://src/agent-host/storage.ts)
- [catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [registry.ts](file://src/agent-host/marketplace/registry.ts)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [mcp-config.ts](file://src/agent-host/marketplace/mcp-config.ts)
- [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts)
- [mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [mcp-terminal-apps.ts](file://src/agent-host/marketplace/mcp-terminal-apps.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [mcpb.ts](file://src/agent-host/marketplace/mcpb.ts)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [servers.ts](file://src/agent-host/marketplace/servers.ts)
- [skills.ts](file://src/agent-host/marketplace/skills.ts)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [builtin.tsx](file://src/renderer/src/features/marketplace/builtin.tsx)
- [mcp-install.ts](file://src/main/mcp-install.ts)
- [market-keys.ts](file://src/main/market-keys.ts)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts)
- [installed.ts](file://src/agent-host/plugin-runtime/installed.ts)
- [network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [ws.ts](file://src/agent-host/plugin-runtime/ws.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [store.ts](file://src/agent-host/artifacts/store.ts)
- [model.ts](file://src/agent-host/artifacts/model.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [ids.ts](file://src/agent-host/artifacts/ids.ts)
- [tools.ts](file://src/agent-host/artifacts/tools.ts)
- [import.ts](file://src/agent-host/artifacts/import.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [export.ts](file://src/agent-host/artifacts/types/export.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [print.ts](file://src/main/artifacts/print.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [viewers.ts](file://src/main/artifacts/viewers.ts)
- [files.ts](file://src/main/artifacts/files.ts)
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [storage.ts](file://src/agent-host/bots/storage.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [export.ts](file://src/agent-host/bots/export.ts)
- [tools.ts](file://src/agent-host/bots/tools.ts)
- [channel-chats.ts](file://src/agent-host/bots/channel-chats.ts)
- [manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [bot-export.ts](file://src/main/bot-export.ts)
- [model.ts](file://src/agent-host/workflow/model.ts)
- [graph.ts](file://src/agent-host/workflow/graph.ts)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [tools.ts](file://src/agent-host/workflow/tools.ts)
- [library.ts](file://src/agent-host/workflow/library.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [host-agents.ts](file://src/agent-host/workflow/host-agents.ts)
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)
- [calls.ts](file://src/agent-host/routines/calls.ts)
- [tools.ts](file://src/agent-host/routines/tools.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [service.ts](file://src/agent-host/usage/service.ts)
- [model.ts](file://src/agent-host/usage/model.ts)
- [record.ts](file://src/agent-host/usage/record.ts)
- [rows.ts](file://src/agent-host/usage/rows.ts)
- [prices.json](file://src/agent-host/usage/prices.json)
- [index.ts](file://src/agent-host/usage/readers/index.ts)
- [claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [cursor.ts](file://src/agent-host/vendor-usage/cursor.ts)
- [usage-export.ts](file://src/main/usage-export.ts)
- [service.ts](file://src/agent-host/memory/service.ts)
- [tools.ts](file://src/agent-host/memory/tools.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [index-text.ts](file://src/agent-host/memory/index-text.ts)
- [secrets.ts](file://src/agent-host/memory/secrets.ts)
- [config-files.ts](file://src/agent-host/auto-compact/config-files.ts)
- [settings.ts](file://src/agent-host/auto-compact/settings.ts)
- [targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
- [catalog.ts](file://src/agent-host/catalog.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [tool-gateway.ts](file://src/agent-host/tool-gateway.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
</cite>

## 目录
1. [引言](#引言)
2. [总体架构与服务边界](#总体架构与服务边界)
3. [统一小节模板说明](#统一小节模板说明)
4. [MCP 路由器](#mcp-路由器)
5. [应用市场](#应用市场)
6. [内置工具网关与上下文节省](#内置工具网关与上下文节省)
7. [插件运行时与 Plugin Host](#插件运行时与-plugin-host)
8. [Artifacts](#artifacts)
9. [机器人](#机器人)
10. [工作流](#工作流)
11. [例程](#例程)
12. [用量](#用量)
13. [记忆](#记忆)
14. [服务依赖与协作](#服务依赖与协作)
15. [性能考量](#性能考量)
16. [排障指南](#排障指南)
17. [结论](#结论)

## 引言

本页聚焦仓库中与“生态接入”和“自动化”相关的子服务：MCP 路由器、应用市场、内置工具网关、插件运行时与 Plugin Host、Artifacts、机器人、工作流、例程、用量与记忆。它们共同构成 Agent 主流程之外的能力平面：把外部工具接进来，把插件与技能分发出去，把长任务、定时任务和机器人会话编排起来，并记录用量与记忆。

这些服务全部运行在桌面应用本地。服务器目录、插件、技能、Artifact、机器人、工作流、例程、用量与记忆数据都落在本机的工作区根目录或用户数据目录；除用户显式配置的第三方 MCP HTTP 端点外，不存在额外的同步服务。仓库中与 A 股相关的股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等内容同样以本地 JSON/Markdown 文件保存；若机器人、工作流、记忆或 Artifacts 承载这些研究内容，其输出仅为本地研究记录，不构成投资建议。

Agent Host 是这些服务的运行容器，主进程负责窗口、Artifacts 协议、打印、缩略图、市场密钥与导出等需要 Electron 能力的部分，Plugin Host 是插件的隔离执行环境。渲染层通过 preload 桥接触发 Host 操作，不直接访问这些子服务的文件与进程。内置工具网关决定哪些 Kettu 内置工具先声明给 Agent，其余工具通过 `call_kettu_tool` 按需访问，以降低普通 Agent 的上下文占用。

## 总体架构与服务边界

```mermaid
graph TB
  subgraph "界面层"
    UI["渲染层功能页"]
    PRE["preload 桥接"]
  end
  subgraph "Agent Host"
    HOST["host.ts 主机"]
    MCP["MCP 路由器"]
    MARKET["应用市场"]
    GATEWAY["内置工具网关"]
    PLUGIN["插件运行时"]
    ART["Artifacts 服务"]
    BOT["机器人服务"]
    FLOW["工作流引擎"]
    ROUT["例程调度"]
    USAGE["用量服务"]
    MEM["记忆服务"]
    COMPACT["自动压缩"]
  end
  subgraph "主进程"
    PH["plugin-host.ts"]
    ARTM["Artifacts 主进程协作"]
    MKT["mcp-install / market-keys"]
    EXP["usage-export / bot-export"]
  end
  subgraph "Plugin Host"
    PHE["引擎与 Host Functions"]
  end
  subgraph "本地数据"
    J["JSON 状态与配置"]
    SQL["SQLite 用量库"]
    WS["工作区根目录文件"]
    LOG["按天 JSONL 调用记录"]
  end
  UI --> PRE
  PRE --> HOST
  HOST --> MCP
  HOST --> MARKET
  HOST --> GATEWAY
  HOST --> PLUGIN
  HOST --> ART
  HOST --> BOT
  HOST --> FLOW
  HOST --> ROUT
  HOST --> USAGE
  HOST --> MEM
  HOST --> COMPACT
  GATEWAY --> ART
  PLUGIN --> PHE
  PH --> PHE
  ART --> ARTM
  MARKET --> MKT
  MCP --> LOG
  MCP --> J
  MARKET --> J
  MEM --> WS
  USAGE --> SQL
  BOT --> EXP
  USAGE --> EXP
```

**图表来源**
- [host.ts](file://src/agent-host/host.ts)
- [router.ts:1-200](file://src/agent-host/mcp-router/router.ts#L1-L200)
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [tool-gateway.ts:1-68](file://src/agent-host/tool-gateway.ts#L1-L68)
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)

**章节来源**
- [host.ts](file://src/agent-host/host.ts)
- [agents.ts:1363-1372](file://src/agent-host/agents.ts#L1363-L1372)
- [router.ts:1-120](file://src/agent-host/mcp-router/router.ts#L1-L120)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)

## 统一小节模板说明

以下每个服务章节统一按六个部分展开：

| 部分 | 回答的问题 |
|---|---|
| 职责与用户价值 | 这个服务解决什么问题，用户在界面上获得什么能力 |
| Host 方法族与事件 | Agent Host 暴露哪些操作族，服务发出哪些事件或通知 |
| 关键文件 | 代码入口、核心实现与主进程协作点 |
| 数据落点 | 数据写入 SQLite、JSON、Markdown 还是按天 JSONL |
| 与其它服务的交互 | 上下游依赖、工具面与会话面的关系 |
| 安全边界 | 权限、白名单、路径限制、令牌与授权 |
| 常见故障 | 该服务最典型的失败模式与排查入口 |

这样安排便于把“功能说明”和“运行排障”放在同一页内对照阅读。

## MCP 路由器

### 职责与用户价值

MCP 路由器是本机 MCP 服务的统一入口。它为每个已启用的 MCP 服务器提供一条固定的本机路径，Agent 只持有调用方自己的令牌，服务器命令、环境变量、API Key 与 OAuth 令牌都留在 Host 侧。路由器负责：

- 把 Agent 的 MCP 请求转发到命令服务器（stdio 子进程）或外部 HTTP MCP 端点。
- 在旧版与新版的 MCP 协议之间做兼容，使老 Agent 能使用只支持无状态协议的服务器，反之亦然。
- 按会话、文件夹或全局共享服务器实例，并在空闲时停止子进程。
- 在服务器尚未启动时，用上次缓存的 `initialize` 与列表结果先回答 Agent；真正的进程等到第一次真实调用才启动。
- 对不可信来源的服务器执行工具清单变更审查：新增或描述/参数变化的工具先隐藏、拒绝调用，直到用户接受。
- 记录每次工具调用的元数据（服务器、会话、工具名、耗时、字节数、结果），但不记录参数与返回值。

用户价值在于：一次配置即可让多个 Agent 会话复用同一个 MCP 服务器；敏感凭据不进入 Agent 进程；服务器工具被篡改时不会在用户不知情的情况下影响 Agent。

### Host 方法族与事件

Host 通过 `host.ts` 注册这些能力，具体 RPC 名称以 Host 注册表为准；下表按“操作族”归纳：

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 运行状态查询 | 查看服务器是空闲、启动中、运行中、出错还是由 Agent 自行启动 | `state`、`serversChanged` |
| 实例与日志查询 | 列出服务器当前进程/连接、共享范围、启动时间、空闲停止时间与 stderr | `instancesOf`、`logsOf` |
| 连接管理 | 重连某个会话的服务器、按实例 id 停止、调用方令牌结束时清理 | `reconnect`、`stopInstance`、`forget` |
| 会话级开关 | 对单个会话关闭或打开某个服务器，不影响其他会话 | `setSessionOff`、`offIn`、`sessionEnded` |
| 工具变更审查 | 查看新增/变化/移除的工具、逐工具差异、接受变更 | `ToolChanges.changes`、`diff`、`accept` |
| 调用记录查询 | 按服务器、时间与关键字分页读取调用元数据 | `McpCalls.add`、`list`、`prune` |
| 服务器库变更 | 服务器删除、命令/密钥/运行参数变化时停止旧实例并通知 Agent 重新连接 | `serversChanged` |

主要事件与通知：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| `notifications/tools/list_changed` | 工具开关变化、会话级服务器开关、用户接受工具变更、上游服务器自身发出列表变化 | Agent 的 MCP 客户端 |
| 实例状态回调 | 服务器启动成功、启动失败、自行退出 | 服务器详情页与日志 |
| 调用结束回调 | 每次工具调用结束，带结果分类与耗时 | 调用记录与洞察页 |
| 令牌失效与轮换 | 外部 HTTP 服务器返回 401，路由器尝试刷新一次令牌 | 外部 HTTP MCP 端点 |
| 调用方令牌结束 | 会话关闭或令牌撤销 | 关闭该调用方的连接与独占实例 |

**章节来源**
- [router.ts:200-599](file://src/agent-host/mcp-router/router.ts#L200-L599)
- [router.ts:600-923](file://src/agent-host/mcp-router/router.ts#L600-L923)
- [tool-changes.ts:280-478](file://src/agent-host/mcp-router/tool-changes.ts#L280-L478)
- [calls.ts:1-160](file://src/agent-host/mcp-router/calls.ts#L1-L160)

### 关键文件

| 文件 | 职责 |
|---|---|
| [router.ts](file://src/agent-host/mcp-router/router.ts) | 路由入口、路径摘要、调用方校验、HTTP 会话、桥接升级、实例共享、状态与日志 |
| [engine.ts](file://src/agent-host/mcp-router/engine.ts) | `Instance` 与 `Link` 转发、请求 id 重编号、新旧协议兼容、懒启动与策略检查 |
| [transports.ts](file://src/agent-host/mcp-router/transports.ts) | 桥接的行分隔 JSON-RPC 传输、无状态协议的单请求传输与取消 |
| [command.ts](file://src/agent-host/mcp-router/command.ts) | stdio 命令启动、进程组、stderr、EOF 后停止整棵进程树 |
| [answers.ts](file://src/agent-host/mcp-router/answers.ts) | 缓存 `initialize`/`server/discover` 与各列表首页，按规格摘要失效 |
| [tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts) | 已接受工具清单、变更检测、可信来源判定、JSON Schema 规范化 |
| [calls.ts](file://src/agent-host/mcp-router/calls.ts) | 调用元数据按天写入 JSONL、30 天保留、分页查询 |
| [jsonrpc.ts](file://src/agent-host/mcp-router/jsonrpc.ts) | JSON-RPC 消息判定、协议版本与元数据读取 |
| [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts) | 外部 MCP 令牌的读取与轮换协作 |
| [project-mcp.ts](file://src/agent-host/project-mcp.ts) | 项目级 MCP 配置的注册与会话挂接 |
| [config-backup.ts](file://src/agent-host/config-backup.ts) | 配置备份与恢复，保证服务器与密钥配置可回退 |
| [host.ts](file://src/agent-host/host.ts) | 将上述操作注册为 Host 方法 |
| [storage.ts](file://src/agent-host/storage.ts) | JSON 状态文件、写入通知与日志基础设施 |

路径族与常量值得在排障时记住：服务器路径前缀为 `/servers/`，历史 OAuth 代理路径为 `/proxy/`，桥接路径为 `/bridge/`；桥接升级标识为 `kettu-mcp`，并携带 `kettu-cwd`、`kettu-agent`、`kettu-session` 等头。请求体上限 16 MB，单个调用方对单个服务器最多保持 16 个 HTTP 会话，已结束实例的日志最多保留 4 份。

**章节来源**
- [router.ts:1-200](file://src/agent-host/mcp-router/router.ts#L1-L200)
- [engine.ts:1-200](file://src/agent-host/mcp-router/engine.ts#L1-L200)
- [transports.ts:1-120](file://src/agent-host/mcp-router/transports.ts#L1-L120)
- [command.ts:1-120](file://src/agent-host/mcp-router/command.ts#L1-L120)
- [answers.ts:1-120](file://src/agent-host/mcp-router/answers.ts#L1-L120)
- [tool-changes.ts:1-200](file://src/agent-host/mcp-router/tool-changes.ts#L1-L200)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 服务器打开与列表应答 | JSON | 用户数据目录 `state/mcp-answers.json`，由 `Answers` 管理 | 按服务器规格摘要失效；上限 200 个服务器、单条 1 MB |
| 已接受工具与最新工具清单 | JSON | 宿主状态中的工具清单文件，`version: 1` | 随服务器删除；`project:` 前缀的项目服务器保留 |
| 调用元数据 | 按天 JSONL | 宿主状态目录下 `YYYY-MM-DD.jsonl`，写入模式 `0600` | 保留 30 天，单行上限 8192 字节 |
| 实例 stderr | 内存 | `InstanceLog` 环形保留 | 每个服务器保留最近 4 个已结束实例 |
| 外部 MCP 令牌 | 由 Host 管理 | `external-mcp-token.ts` | 401 时轮换一次，失败则要求重新登录 |
| 项目级 MCP 配置 | 项目内配置 | `project-mcp.ts` 注册，路由器按 `project:` 标识 | 随项目与会话挂接 |
| 配置备份 | JSON/备份文件 | `config-backup.ts` | 用户手动或迁移时恢复 |

调用记录只写元数据，不写参数与结果，避免敏感内容二次落盘。

**章节来源**
- [answers.ts:1-120](file://src/agent-host/mcp-router/answers.ts#L1-L120)
- [calls.ts:1-160](file://src/agent-host/mcp-router/calls.ts#L1-L160)
- [tool-changes.ts:1-60](file://src/agent-host/mcp-router/tool-changes.ts#L1-L60)
- [router.ts:600-923](file://src/agent-host/mcp-router/router.ts#L600-L923)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [config-backup.ts](file://src/agent-host/config-backup.ts)

### 与其它服务的交互

```mermaid
sequenceDiagram
    participant A as "Agent 进程"
    participant S as "本机 MCP 服务"
    participant R as "MCP 路由器"
    participant E as "服务器实例"
    participant U as "上游 MCP 服务器"
    A->>S: POST /servers/digest
    S->>S: 校验 Origin、Host 与令牌
    S->>R: handle 请求
    R->>R: 校验该会话是否获授此服务器
    R->>E: 取得或创建实例
    E->>U: initialize 或 server/discover
    U-->>E: 能力与服务器信息
    E-->>R: 兼容转换后的响应
    R-->>A: JSON-RPC 结果
    A->>R: tools/call
    R->>E: 转发调用
    E->>U: tools/call
    U-->>E: 工具结果
    E-->>R: 结果与耗时
    R-->>A: 结果，并记录调用元数据
```

**图表来源**
- [router.ts:200-599](file://src/agent-host/mcp-router/router.ts#L200-L599)
- [engine.ts:1-200](file://src/agent-host/mcp-router/engine.ts#L1-L200)
- [transports.ts:1-120](file://src/agent-host/mcp-router/transports.ts#L1-L120)
- [command.ts:1-120](file://src/agent-host/mcp-router/command.ts#L1-L120)

- 应用市场：提供服务器规格、命令/参数、密钥、OAuth 状态与运行模式；路由器只读取当前库中的服务器。
- 内置工具网关：Kettu 内置 MCP 服务对声明型 Agent 只列出核心工具和 `call_kettu_tool`，其余工具按需调用；当会话把外部 MCP 服务器也放进网关时，路由器仍负责这些服务器的授权、连接、调用与记录，`find_tools` 可同时检索内置工具和网关后的服务器工具。
- 插件运行时：插件可以携带 MCP 服务器；来自插件且固定版本的服务器被视为可信来源。
- Artifacts、工作流、机器人、例程：通过 Agent 会话或工具网关间接使用 MCP 工具；路由器不直接感知这些上层服务。
- 记忆与用量：MCP 调用记录独立于会话用量；用量服务记录模型回合，不混入 MCP 调用元数据。

**章节来源**
- [router.ts:600-923](file://src/agent-host/mcp-router/router.ts#L600-L923)
- [tool-gateway.ts:16-68](file://src/agent-host/tool-gateway.ts#L16-L68)
- [tool-changes.ts:1-140](file://src/agent-host/mcp-router/tool-changes.ts#L1-L140)

### 安全边界

- 本机服务校验 `Origin`、`Host` 与调用方令牌；路由器再次校验该调用方的会话是否获授目标服务器，未获授返回 403。
- 服务器路径是服务器 id 的 SHA-256 摘要前 24 位，不泄露 id，也不需要转义。
- API Key、环境变量与 OAuth 令牌只存在于 Host；Agent 只拿到自己的令牌。
- 命令服务器在调用方会话的文件夹中启动，使用独立进程组；Host 退出时整棵进程树被停止，崩溃遗留由下一次启动回收。
- 不可信来源（非官方注册表条目、手工添加、导入、项目服务器）默认 `hold`：新增或变化的工具在列表中隐藏、按名调用被拒绝，直到用户接受。
- 已接受工具清单按规范化 JSON 比较，避免键顺序造成误报；标准 JSON Schema 元信息会被剥离，空子 Schema 映射与省略等价，`required` 排序去重，但必填项的增删改仍会被检测。
- 请求体上限 16 MB，桥接单行上限 16 MB，调用记录单行上限 8192 字节，避免超大输入拖垮 Host。
- 调用记录不保存参数与返回值；文件权限为 `0600`。

**章节来源**
- [router.ts:1-200](file://src/agent-host/mcp-router/router.ts#L1-L200)
- [tool-changes.ts:1-280](file://src/agent-host/mcp-router/tool-changes.ts#L1-L280)
- [calls.ts:1-120](file://src/agent-host/mcp-router/calls.ts#L1-L120)
- [command.ts:1-120](file://src/agent-host/mcp-router/command.ts#L1-L120)

### 常见故障

- 连接超时：先看服务器状态是否为 `error` 并读取 `reason`，再读实例 stderr 的最后一行；命令不存在、文件夹不存在、未登录外部服务器是最常见原因。
- 工具变更未刷新：确认服务器是否处于 `hold`，是否存在待接受的 `added`/`changed` 工具；接受后路由器会发出 `notifications/tools/list_changed`，若 Agent 未重新列出，可对该会话执行重连。
- 服务器被关闭：会话级开关只影响该会话；文件夹共享令牌只有在所有相关会话都关闭该服务器时才视为关闭。
- 子进程残留：检查实例日志与进程树记录；正常关闭会先 EOF，再停止整棵树并回收遗留进程。

## 应用市场

### 职责与用户价值

应用市场把“发现—配置—安装—校验—运行”串成一条本地流程：

- **目录与搜索**：从官方 MCP Registry 读取应用自带列表中的服务器，缓存一天；用户输入时最多返回 30 条搜索结果，搜索缓存 5 分钟。注册表不可达时回退到已保存目录并说明原因。
- **MCP 发现与安装**：扫描各 Agent 与项目的 MCP 配置文件，列出与本机已安装服务器的差异；支持导入、粘贴配置、MCPB 包与外部终端应用配置。
- **Skills 安装与检查**：把应用列出的技能仓库解包到宿主数据，按天复核；支持从目录、GitHub 文件夹、本地文件夹安装技能，并检查更新。
- **OAuth**：为需要登录的 MCP 服务器完成授权与令牌刷新。
- **Tarball 安装与校验**：从 GitHub 下载仓库压缩包，在内存中读取并校验路径、链接、数量与大小后才写入。
- **内置 Kettu 服务页**：展示内置 MCP 服务的工具分组、开关、`预加载`/`核心` 标签与上下文体积估算，并关联内置技能状态。

用户价值在于：不需要手工编辑每个 Agent 的配置文件，也不需要把密钥复制到多个地方；安装前能看到服务器与技能的内容，安装后有更新检查与来源校验；内置服务页还能帮助用户判断开启哪些工具会占用多少上下文。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 目录读取 | 读取精选分区与服务器卡片，合并注册表条目与应用自带元数据 | `catalog.ts`、`registry.ts` |
| 搜索 | 按关键字查询注册表，带超时、结果上限与短期缓存 | `catalog.ts` |
| 配置发现 | 扫描各 Agent/项目配置，返回服务器行、端点、指纹与错误 | `mcp-discovery.ts`、`mcp-config.ts` |
| 导入与粘贴 | 把发现的服务器或粘贴的 JSON 转为市场服务器规格 | `mcp-config.ts`、`mcp-paste.ts` |
| 外部终端配置 | 读取/写入外部终端应用的 MCP 配置 | `mcp-terminal.ts`、`mcp-terminal-apps.ts` |
| 安装与校验 | 安装 MCP 服务器、MCPB 包，检查可用性 | `mcp-check.ts`、`mcpb.ts`、`mcp-install.ts` |
| OAuth | 启动授权、处理回调、刷新令牌 | `oauth.ts` |
| 技能目录 | 解包技能仓库、读取技能卡片与文件 | `skills.ts`、`skill-catalog.ts` |
| 技能安装/检查 | 从目录、GitHub、本地安装技能，检查更新 | `skills.ts`、`skill-tools.ts` |
| 内置服务清单 | 返回 Kettu 内置 MCP 服务的工具摘要、开关与声明字节数 | `host.ts` 的 `mcpStatus`、`artifacts/service.ts` 的 `toolSummaries()`、`builtin.tsx` |
| 工具入口 | 把市场操作暴露为 Agent 可调用的工具 | `mcp-tools.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 目录刷新 | 缓存过期或用户手动刷新 | 市场首页与搜索 |
| 配置变化 | 配置文件被外部编辑或导入完成 | 发现结果重新计算 |
| OAuth 完成/失败 | 授权回调或令牌刷新结果 | 服务器卡片与路由器 |
| 技能更新可用 | 每日复核发现新提交 | 技能列表与更新提示 |
| 安装完成 | 服务器或技能写入成功 | 服务器库、Agent 会话 |
| 内置工具开关变化 | 用户切换工具或能力组 | 主机设置、内置服务页与新会话工具清单 |

**章节来源**
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [mcp-discovery.ts:1-120](file://src/agent-host/marketplace/mcp-discovery.ts#L1-L120)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [host.ts:6445-6460](file://src/agent-host/host.ts#L6445-L6460)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [builtin.tsx:192-264](file://src/renderer/src/features/marketplace/builtin.tsx#L192-L264)

### 关键文件

| 文件 | 职责 |
|---|---|
| [catalog.ts](file://src/agent-host/marketplace/catalog.ts) | 精选分区、注册表目录缓存、搜索、本地 Figma 端点白名单 |
| [registry.ts](file://src/agent-host/marketplace/registry.ts) | 官方注册表条目读取与列表元数据合并 |
| [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts) | 配置文件读取、差异发现、错误归因、指纹 |
| [mcp-config.ts](file://src/agent-host/marketplace/mcp-config.ts) | 解析配置、导入服务器、识别被禁用的项目条目 |
| [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts) | 粘贴 JSON 配置的解析与转换 |
| [mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts) | 外部终端应用的 MCP 配置入口 |
| [mcp-terminal-apps.ts](file://src/agent-host/marketplace/mcp-terminal-apps.ts) | 受支持终端应用的清单与路径 |
| [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts) | 安装前后的服务器可用性检查 |
| [mcpb.ts](file://src/agent-host/marketplace/mcpb.ts) | MCPB 包的读取与安装 |
| [oauth.ts](file://src/agent-host/marketplace/oauth.ts) | OAuth 授权流程与令牌管理 |
| [servers.ts](file://src/agent-host/marketplace/servers.ts) | 市场服务器与自有服务器的端点归一化 |
| [skills.ts](file://src/agent-host/marketplace/skills.ts) | 技能仓库目录、解包、安装、更新检查、下发 |
| [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts) | 技能仓库规格、许可证、允许工具与分类推断 |
| [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts) | 技能与 Agent 的匹配、会话技能路由 |
| [tarball.ts](file://src/agent-host/marketplace/tarball.ts) | GitHub 地址解析、分支头检查、下载、解压与条目校验 |
| [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts) | 市场相关 Agent 工具 |
| [builtin.tsx](file://src/renderer/src/features/marketplace/builtin.tsx) | 内置 Kettu MCP 服务管理页、分组与单工具开关、上下文体积统计 |
| [mcp-install.ts](file://src/main/mcp-install.ts) | 主进程侧的安装协作 |
| [market-keys.ts](file://src/main/market-keys.ts) | 市场相关密钥与备份密钥 |

**章节来源**
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [mcp-discovery.ts:1-120](file://src/agent-host/marketplace/mcp-discovery.ts#L1-L120)
- [tarball.ts:1-100](file://src/agent-host/marketplace/tarball.ts#L1-L100)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [builtin.tsx:88-102](file://src/renderer/src/features/marketplace/builtin.tsx#L88-L102)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 市场目录 | JSON 缓存 | 宿主状态，`catalog.ts` | 一天；不可达时回退到已保存副本 |
| 搜索结果 | 内存 | `catalog.ts` | 5 分钟，最多 50 条缓存 |
| 发现结果 | 内存/按需计算 | `mcp-discovery.ts` | 配置变化后重算 |
| MCP 配置 | 项目或 Agent 配置文件 | 读取为主，导入时写入 | 随用户配置 |
| 技能仓库副本 | 目录 | 宿主数据中的技能目录 | 每天复核；解包目录有 10 分钟宽限清理 |
| 技能目录索引 | JSON，`version: 2` | `skills.ts` | 记录每个仓库的提交、ETag、目录与技能条目 |
| 内置工具摘要 | 内存派生 | `mcpStatus` → `toolSummaries()` | 按当前工具与全局开关实时计算 |
| 内置服务体积估算 | 内存派生 | `builtin.tsx` 的 `summary` | 随工具开关和技能状态重新计算，不落盘 |
| OAuth 令牌 | Host 管理 | `oauth.ts` | 刷新或撤销 |
| 市场密钥 | 主进程管理 | `market-keys.ts` | 用于签名/加密与备份恢复 |
| 配置备份 | 备份文件 | `config-backup.ts` | 手动或迁移时使用 |

**章节来源**
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [tarball.ts:1-100](file://src/agent-host/marketplace/tarball.ts#L1-L100)
- [market-keys.ts](file://src/main/market-keys.ts)
- [config-backup.ts](file://src/agent-host/config-backup.ts)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [builtin.tsx:192-264](file://src/renderer/src/features/marketplace/builtin.tsx#L192-L264)

### 与其它服务的交互

```mermaid
flowchart TD
  CFG["各 Agent 与项目的 MCP 配置文件"] --> DISC["配置发现与差异计算"]
  DISC --> ROW["发现结果与端点指纹"]
  ROW --> CHOICE{"用户选择"}
  CHOICE -->|导入| IMPORT["配置解析与导入"]
  CHOICE -->|粘贴| PASTE["粘贴配置"]
  CHOICE -->|外部终端| TERM["外部终端应用配置"]
  REG["官方 MCP Registry"] --> CAT["目录缓存与搜索"]
  CAT --> INSTALL["安装与可用性校验"]
  IMPORT --> INSTALL
  PASTE --> INSTALL
  TERM --> INSTALL
  INSTALL --> SERVER["市场服务器规格"]
  SERVER --> ROUTER["MCP 路由器"]
  SERVER --> OAUTH["OAuth 授权"]
  OAUTH --> ROUTER
```

**图表来源**
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [mcp-discovery.ts:1-120](file://src/agent-host/marketplace/mcp-discovery.ts#L1-L120)
- [mcp-config.ts](file://src/agent-host/marketplace/mcp-config.ts)
- [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts)
- [mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)

技能流水线：

```mermaid
flowchart LR
  REPO["应用列出的技能仓库"] --> COPY["解包到宿主数据"]
  COPY --> CAT["技能目录与卡片"]
  LOCAL["GitHub 文件夹或本地文件夹"] --> TAR["下载、解压与条目校验"]
  TAR --> CAT
  CAT --> HAND["会话开始时下发给 Agent"]
  CAT --> CHECK["每日提交检查"]
  CHECK --> CAT
```

**图表来源**
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [tarball.ts:1-100](file://src/agent-host/marketplace/tarball.ts#L1-L100)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)

- MCP 路由器：市场把服务器规格、密钥、OAuth 状态与运行模式交给路由器；路由器按规格摘要判断是否需要重启实例。
- 内置工具网关：内置服务页读取工具摘要中的 `alwaysLoad`、`core`、`off`、`locked` 等标注；工具的声明字节数直接来自 Artifacts 服务的 `toolSummaries()`，用于展示不同 Agent 的上下文体积。
- 插件运行时：插件可携带服务器；固定版本的插件服务器在工具变更审查中视为可信来源。插件工具在服务页的 `plugins` 分组中只读展示，不计入内置服务顶部统计。
- Plugin Host：市场安装的插件由主进程与 Plugin Host 协作加载。
- 记忆：技能与插件说明可作为会话上下文的一部分，但记忆服务不负责技能文件本身。
- 用量：市场不记录模型用量；OAuth 与安装事件不进入用量库。

**章节来源**
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [tool-changes.ts:1-140](file://src/agent-host/mcp-router/tool-changes.ts#L1-L140)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [builtin.tsx:160-264](file://src/renderer/src/features/marketplace/builtin.tsx#L160-L264)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)

### 内置 Kettu 服务页的统计口径

内置服务页读取 `mcpStatus()` 返回的 Kettu 内置 MCP 服务及其 `toolSummaries()` 列表。每个工具摘要包含名称、首句描述、能力分组、是否等待用户确认、声明字节数、当前关闭状态，以及 `alwaysLoad`、`core`、`tiered`、`readOnly`、`locked` 等标注；锁定工具作为协议基础设施单独展示，不纳入可配置工具统计。

页面顶部和右侧栏的统计对象是**可配置的内置工具**：

| 指标 | 统计口径 |
|---|---|
| Claude 预加载 | `_meta['anthropic/alwaysLoad'] === true` 的工具数量与已开启数量，并按这些工具的声明字节估算 token；对应工具行的 `预加载` 标签 |
| 核心工具 | `CORE_TOOLS` 中的工具数量与已开启数量，并按这些工具的声明字节估算 token；对应工具行的 `核心` 标签 |
| 全部启用工具 | 所有已开启的可配置内置工具的声明字节合计估算 token；关闭工具节省的字节以 `totalBytes - onBytes` 估算并显示为负值 |
| 生效内置技能 | 内置技能关联的能力组至少有一个工具开启，且该技能未被禁用 |
| 声明字节 | 来自宿主 `toolSummaries()` 的 `bytes`；旧宿主未返回时按“名称 + 简介 + 480 字节”保守估算 |

统计排除锁定工具、插件分组、网关工具本身、调用结果与对话内容；分组行展示该组已开启工具的字节估算。页面说明还会提示：第三方 Claude 服务使用核心工具列表，实际上下文占用随模型与会话变化，工具开关对新会话生效。

在宿主侧，`toolSummaries()` 的 `bytes` 使用 `declared(tool)` 计算，只序列化实际声明给模型的 `name`、`description`、`inputSchema`，排除 `outputSchema`、`annotations`、`_meta` 等本地元数据；因此页面显示的是发送给模型的工具声明体积，而不是完整工具对象的序列化体积。

**章节来源**
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [tool-gateway.ts:106-109](file://src/agent-host/tool-gateway.ts#L106-L109)
- [agent-host.ts:933-958](file://src/shared/agent-host.ts#L933-L958)
- [builtin.tsx:94-102](file://src/renderer/src/features/marketplace/builtin.tsx#L94-L102)
- [builtin.tsx:160-264](file://src/renderer/src/features/marketplace/builtin.tsx#L160-L264)
- [builtin.tsx:752-770](file://src/renderer/src/features/marketplace/builtin.tsx#L752-L770)
- [builtin.tsx:815-854](file://src/renderer/src/features/marketplace/builtin.tsx#L815-L854)

### 安全边界

- 官方注册表条目只有在 id 符合注册表命名空间且不是导入来源时才被视为可信；社区条目、手工添加与导入条目默认按不可信处理。
- 仅当精选列表中的 id 与 URL 完全匹配时，才允许访问固定的本机 HTTP 端点（例如 Figma Desktop 的本机 MCP 服务）；其他注册表条目仍受公开 HTTPS 地址限制。
- 配置文件读取上限 2 MB；权限不足、非文件、超大、不可读分别归因，不会让一个坏文件拖垮整个发现流程。
- Tarball 下载上限 64 MB、解压后上限 256 MB、超时 120 秒；技能文件夹上限 1000 个文件、50 MB；写入前拒绝链接、越界路径与超限条目。
- GitHub 分支检查使用 ETag 与条件请求，未认证时受每小时 60 次的速率限制；失败时回退为直接下载并在之后再判断提交。
- OAuth 令牌与市场密钥留在 Host/主进程；Agent 只看到服务器能力，不接触令牌。
- 外部终端配置只读写受支持应用的配置文件，不启动内置终端模拟器。
- 内置服务页只能读取宿主返回的摘要并修改工具开关；锁定工具不可单独关闭，工具开关最终由 Host 设置校验并生效。

**章节来源**
- [tool-changes.ts:1-140](file://src/agent-host/mcp-router/tool-changes.ts#L1-L140)
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [mcp-discovery.ts:1-120](file://src/agent-host/marketplace/mcp-discovery.ts#L1-L120)
- [tarball.ts:1-100](file://src/agent-host/marketplace/tarball.ts#L1-L100)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [builtin.tsx:160-189](file://src/renderer/src/features/marketplace/builtin.tsx#L160-L189)

### 常见故障

- 目录为空：检查注册表是否可达；不可达时界面应显示回退目录与原因，而不是空白。
- 发现结果重复：同一配置可能被多个来源声明；`firstOf` 去重与指纹用于合并，检查是否被项目级配置覆盖。
- 安装后路由器仍显示旧配置：服务器规格摘要变化会触发实例重建；若未变化，重连该会话即可。
- 技能更新不出现：检查每日复核是否完成、GitHub 速率限制是否触发、仓库副本的提交与 ETag 是否更新。
- Tarball 被拒绝：查看是链接、越界路径、条目数量还是大小超限；这些校验在写入前执行。
- 内置服务页体积与预期不符：确认是否排除了锁定工具与插件分组；确认 `bytes` 是否来自宿主而不是旧宿主的兜底估算；`outputSchema` 等本地元数据本就不计入模型声明体积；工具开关对新会话生效。

## 内置工具网关与上下文节省

### 职责与用户价值

内置工具网关决定 Kettu 内置 MCP 服务器如何向 Agent 声明工具。不同 Agent 的 MCP 工具加载方式不同，`catalog.ts` 用两个能力声明描述它们：

- `defersMcpTools`：Agent 会按需延迟加载 MCP 工具，因此 Kettu 服务可以一次列出全部工具；带 `toolListing` 的 Claude Code、Codex、Pi 属于这一类。
- `toolGateway`：Agent 会在自身预算内丢弃一部分 MCP 工具，并且无法直接调用被丢弃的工具；Kettu 服务只列出其核心工具和一个运行其余工具的网关。Antigravity 属于这一类。
- 其他 Agent：本身会声明收到的全部工具，因此 Kettu 服务也只先声明核心工具，其余工具通过 `call_kettu_tool` 按需访问。

`agents.ts` 的 `toolListing(agentId)` 统一实现这一策略：带有 `toolGateway` 的 Agent 返回 `core`；带有 `defersMcpTools` 的 Agent 返回 `all`；其余 Agent 返回 `core`。因此当前 `toolListing()` 的返回值只有 `all` 与 `core`，不再对普通 Agent 返回 `tiered`。`tiered` 仍保留在工具列表类型和 Artifacts 服务的授权标记中，但普通声明型 Agent 走 `core` 网关而不是“除延迟工具外全量展示”。

`core` 列表由 `CORE_TOOLS` 和网关工具组成。`CORE_TOOLS` 当前包含 `read_stock_archives`、`read_kettu_guide`、`list_skills`、Artifact 创建与读取工具、`set_plan`、`suggest_next_message`、会话与目标工具、`remember`、`list_workflows`、`browser_navigate`、`request_file_access` 等入口；`suggest_workflow` 不在核心入口中，需要时由 Agent 通过 `call_kettu_tool` 按需调用。对于包含 `report_step` 的工作流步骤会话，`gatewayList()` 改用 `STEP_CORE_TOOLS`，直接声明 `report_step`、`pick_step_agents`、`create_artifact_from_type` 等步骤必需工具，同时仍保留网关；`list_workflows` 与 `suggest_workflow` 不在步骤核心清单中。

当网关会话同时挂有外部 MCP 服务器时，核心清单后附带带 `server` 参数的 `call_kettu_tool` 和 `find_tools`。`call_kettu_tool` 在不传 `arguments` 时先返回工具描述与参数 Schema；`find_tools` 按关键词检索 Kettu 内置工具和网关后的服务器工具，单次最多返回 20 条结果。

使用自定义 Provider 的 Claude Code 是特殊例外：`host.ts` 在给会话挂接 Kettu MCP 服务和生成引导提示时，只要记录带有 `provider` 且 Agent 为 `claude-code`，就强制使用 `core` 列表。原因是第三方自定义 Provider 往往不支持 Anthropic 的 Tool Search `defer_loading` 能力，会回退到每回合全量声明每个 MCP 工具；强制使用核心网关列表后，只有核心工具预先声明，其余启用的 Kettu 工具仍可通过 `call_kettu_tool` 访问。使用内置 Provider 的 Claude Code 仍按 `defersMcpTools` 使用 `all`。

用户价值在于：普通会话不必在首轮为所有工具声明完整 Schema，降低上下文占用；被折叠的工具并未丢失，而是可通过网关读取说明、搜索和调用；`read_stock_archives` 作为核心入口可直接读取股票档案，而其余研究工具可按需获取。相关研究输出仅为本地记录，不构成投资建议。

### Host 方法族与事件

| 操作/策略 | 作用 | 关键实现 |
|---|---|---|
| 能力声明 | 为每个 Agent 声明是否延迟加载 MCP 工具或需要工具网关 | `catalog.ts` 的 `toolGateway`、`defersMcpTools` |
| 列表策略选择 | `toolGateway` 或普通 Agent 返回 `core`，`defersMcpTools` 返回 `all` | `agents.ts` 的 `toolListing()` |
| 会话挂接 | 按列表策略给 Kettu MCP 服务授予 `gateway`/`tiered` 标记，并生成对应引导提示 | `artifacts/service.ts` 的 `servers()`、`folderServers()`、`ownEntry()` |
| 自定义 Provider 覆盖 | 使用自定义 Provider 的 Claude Code 强制使用 `core` 列表，同时作用于服务挂接与引导提示 | `host.ts` 的 `mcp.servers` 与 `mcp.guide` |
| 网关调用 | `call_kettu_tool` 按名称调用未直接声明的工具，或只查询其参数；可附带 `server` 访问网关后的服务器工具 | `tool-gateway.ts`、`artifacts/service.ts` |
| 工具搜索 | 在 Kettu 内置工具与网关后的 MCP 服务器工具中按关键词检索 | `find_tools`、`findTools()` |
| 步骤会话核心列表 | 含 `report_step` 的步骤会话使用 `STEP_CORE_TOOLS`，保证步骤上报与选人工具直接可见 | `tool-gateway.ts` 的 `gatewayList()` |
| 内置工具摘要 | 向市场服务页提供全量主机工具的字节数、关闭状态与 `alwaysLoad`/`core` 标注 | `artifacts/service.ts` 的 `toolSummaries()`、`host.ts` 的 `mcpStatus()` |

主要结果与通知：

| 结果/事件 | 触发条件 | 消费方 |
|---|---|---|
| `tools/list` 过滤结果 | Agent 拉取工具清单，或会话授权带有 `gateway`/`tiered` 标记 | Agent 的 MCP 客户端 |
| 网关调用结果 | Agent 调用 `call_kettu_tool` | 调用方；未知名返回可用工具列表或可用服务器列表 |
| 搜索命中列表 | Agent 调用 `find_tools` | 调用方；附带可用 `call_kettu_tool` 的服务器与工具名 |
| 工具摘要刷新 | 市场或设置页请求内置服务状态 | 内置服务页与设置页 |
| 列表变化 | 工具或能力组开关变化、会话/目录授权变化 | 后续 `tools/list` 与 Agent 重新拉取结果 |

**章节来源**
- [catalog.ts:218-231](file://src/agent-host/catalog.ts#L218-L231)
- [agents.ts:1363-1372](file://src/agent-host/agents.ts#L1363-L1372)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [host.ts:2398-2410](file://src/agent-host/host.ts#L2398-L2410)
- [tool-gateway.ts:1-68](file://src/agent-host/tool-gateway.ts#L1-L68)
- [tool-gateway.ts:106-124](file://src/agent-host/tool-gateway.ts#L106-L124)
- [service.ts:1073-1082](file://src/agent-host/artifacts/service.ts#L1073-L1082)
- [service.ts:1303-1311](file://src/agent-host/artifacts/service.ts#L1303-L1311)

### 关键文件

| 文件 | 职责 |
|---|---|
| [tool-gateway.ts](file://src/agent-host/tool-gateway.ts) | `ToolListing` 类型、`GATEWAY_TOOL`、`FIND_TOOL`、`CORE_TOOLS`、`STEP_CORE_TOOLS`、`gatewayList()`、`tieredList()`、`declared()`、网关输入解析、工具搜索与错误文案 |
| [agents.ts](file://src/agent-host/agents.ts) | `toolListing(agentId)` 与 `toolGateway(agentId)` 等 Agent 能力查询 |
| [catalog.ts](file://src/agent-host/catalog.ts) | `toolGateway` 与 `defersMcpTools` 能力声明及注释 |
| [host.ts](file://src/agent-host/host.ts) | 会话服务挂接、引导提示中对自定义 Provider 的 `core` 覆盖，以及 `mcpStatus()` 输出 |
| [service.ts](file://src/agent-host/artifacts/service.ts) | Kettu 内置 MCP 服务的工具列表、网关调用、`find_tools`、`toolSummaries()` 与 `declared()` 字节统计 |
| [workflow/tools.ts](file://src/agent-host/workflow/tools.ts) | `list_workflows` 与 `suggest_workflow` 不预加载的说明及工作流工具定义 |
| [agent-host.ts](file://src/shared/agent-host.ts) | `McpToolSummary` 结构，含 `bytes`、`alwaysLoad`、`core`、`tiered` 等字段 |
| [builtin.tsx](file://src/renderer/src/features/marketplace/builtin.tsx) | 内置服务页的 `预加载`/`核心` 标签、上下文体积统计与说明 |

**章节来源**
- [tool-gateway.ts:1-180](file://src/agent-host/tool-gateway.ts#L1-L180)
- [agents.ts:1363-1372](file://src/agent-host/agents.ts#L1363-L1372)
- [catalog.ts:218-231](file://src/agent-host/catalog.ts#L218-L231)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [service.ts:2249-2305](file://src/agent-host/artifacts/service.ts#L2249-L2305)
- [workflow/tools.ts:75-88](file://src/agent-host/workflow/tools.ts#L75-L88)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 核心工具集合 | 代码常量 | `tool-gateway.ts` 的 `CORE_TOOLS`、`STEP_CORE_TOOLS` | 随应用版本 |
| 列表策略 | 内存/能力声明 | `agents.ts` 按 Agent 定义计算 `all` 或 `core` | 随 Agent 注册与启动 |
| 会话/目录授权标记 | 内存 | `Grant.gateway`、`Grant.tiered` | 随会话或目录进程结束 |
| 工具摘要与字节数 | 内存派生 | `toolSummaries()` 遍历当前可用工具并用 `declared()` 计算 | 按查询实时计算，不落盘 |
| 内置服务页统计 | 内存派生 | `builtin.tsx` 的 `summary` | 随开关与工具摘要重算，不落盘 |

网关与列表策略不新增独立的持久化文件；工具开关、技能禁用等设置仍保存在主机设置中，工具摘要只是从当前设置和工具定义派生出的视图。

**章节来源**
- [tool-gateway.ts:24-68](file://src/agent-host/tool-gateway.ts#L24-L68)
- [agents.ts:1363-1372](file://src/agent-host/agents.ts#L1363-L1372)
- [service.ts:1073-1082](file://src/agent-host/artifacts/service.ts#L1073-L1082)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [builtin.tsx:192-264](file://src/renderer/src/features/marketplace/builtin.tsx#L192-L264)

### 与其它服务的交互

```mermaid
flowchart TD
  CAT["catalog.ts 的 defersMcpTools / toolGateway 声明"] --> TL["agents.toolListing(agentId)"]
  TL -->|"defersMcpTools"| ALL["all：全量工具清单"]
  TL -->|"toolGateway 或普通 Agent"| CORE["core：CORE_TOOLS + call_kettu_tool"]
  CP["Claude Code + 自定义 Provider"] --> CORE
  CORE --> GW["call_kettu_tool"]
  CORE -.-> FIND["find_tools（网关后有 MCP 服务器时）"]
  GW --> TOOLS["当前会话可用的内置工具 / 网关后的 MCP 服务器工具"]
  STEP["含 report_step 的步骤会话"] --> SC["STEP_CORE_TOOLS + call_kettu_tool"]
  SC --> GW
  ALL --> TOOLS
  TS["artifacts/service.ts toolSummaries()"] --> UI["Marketplace 内置服务页"]
  DECL["declared()：name / description / inputSchema"] --> TS
  TOOLS --> UI
```

**图表来源**
- [catalog.ts:218-231](file://src/agent-host/catalog.ts#L218-L231)
- [agents.ts:1368-1372](file://src/agent-host/agents.ts#L1368-L1372)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [tool-gateway.ts:24-68](file://src/agent-host/tool-gateway.ts#L24-L68)
- [tool-gateway.ts:106-124](file://src/agent-host/tool-gateway.ts#L106-L124)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [builtin.tsx:192-264](file://src/renderer/src/features/marketplace/builtin.tsx#L192-L264)

- MCP 路由器：网关后的外部 MCP 服务器仍由路由器管理授权、实例、调用与变更审查；网关只改变 Kettu 服务声明哪些工具，以及如何把调用路由到未直接声明的工具。
- 应用市场：内置服务页读取 `toolSummaries()` 的声明字节数和 `core`/`alwaysLoad` 标注，展示不同 Agent 的上下文体积；市场不参与列表策略计算。
- Artifacts：Kettu 内置 MCP 服务由 Artifacts 服务承载；Artifact 工具大多位于核心清单中，部分能力通过网关访问。
- 工作流：工作流步骤会话使用 `STEP_CORE_TOOLS`，保证 `report_step` 与 `pick_step_agents` 直接可用；`suggest_workflow` 不在核心清单中，Agent 需要时通过网关调用。
- A 股研究：`read_stock_archives` 是核心入口，便于直接读取股票档案；其余股票研究写入与查询工具按需经网关访问，研究输出不构成投资建议。
- 插件运行时与记忆：`remember` 等记忆入口保留在核心清单中；插件工具在服务页单独成组展示，不计入内置服务页的核心、预加载与全量统计。

**章节来源**
- [tool-gateway.ts:24-68](file://src/agent-host/tool-gateway.ts#L24-L68)
- [service.ts:1073-1082](file://src/agent-host/artifacts/service.ts#L1073-L1082)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [workflow/tools.ts:75-88](file://src/agent-host/workflow/tools.ts#L75-L88)
- [builtin.tsx:160-264](file://src/renderer/src/features/marketplace/builtin.tsx#L160-L264)

### 安全边界

- 网关只能调用当前会话 `tools/list` 可用集合中的工具；按名称调用被禁用的工具组或单工具时，会返回未知工具错误并列出当前可用工具。
- `call_kettu_tool` 的 `server` 参数只能指向当前网关会话实际承载的 MCP 服务器；未获授权的服务器会返回可用服务器列表，不会绕过会议/目录授权。
- `find_tools` 只在核心网关且存在网关后服务器时出现；搜索结果仍通过 `call_kettu_tool` 执行，并受同样的授权与禁用检查。
- 步骤会话使用 `STEP_CORE_TOOLS` 收紧直接声明面，避免步骤会话通过核心清单获得无关的会话编排工具。
- 面向本机外部 Agent 时，Artifacts 服务还会排除 `ASKING_TOOLS`、计划与建议工具、交互卡片工具、`suggest_workflow`、`create_workflow`、步骤工具、Bot 内部工具与需要活跃回合的桌面操控工具等。
- 网关工具声明体积受 Antigravity 的预算约束：核心工具清单和网关控制在 16,800 字节以内，网关本身是最小条目，避免预算不足时先被丢弃。
- 使用自定义 Provider 的 Claude Code 被强制使用 `core` 列表，避免第三方 Provider 不支持 `defer_loading` 时退化为全量 Schema；该覆盖不会放宽工具授权。
- `declared()` 只用于声明体积估算，不改变工具执行校验；`outputSchema` 等本地元数据虽不计入模型体积，仍在本地校验时使用。

**章节来源**
- [tool-gateway.ts:106-180](file://src/agent-host/tool-gateway.ts#L106-L180)
- [service.ts:2249-2305](file://src/agent-host/artifacts/service.ts#L2249-L2305)
- [service.ts:250-310](file://src/agent-host/artifacts/service.ts#L250-L310)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [catalog.ts:218-231](file://src/agent-host/catalog.ts#L218-L231)
- [artifacts/service.test.ts:700-744](file://src/agent-host/artifacts/service.test.ts#L700-L744)

### 常见故障

- 工具没有出现在函数列表：普通 Agent 和网关型 Agent 只直接声明核心工具；使用 `call_kettu_tool` 按名调用，或先用 `find_tools` 搜索；若 `suggest_workflow` 不在列表中，这是预期行为，应按需经网关调用。
- 普通 Agent 仍看到大量工具：确认该 Agent 是否带有 `defersMcpTools`；带该声明的 Claude Code、Codex、Pi 会收到全量清单；若 Claude Code 使用自定义 Provider，`host.ts` 会强制改为 `core`。
- 网关返回“不是当前会话可用的工具”：检查工具或能力组是否被关闭、会话/目录授权是否覆盖该工具；错误文本会列出当前可用工具。
- 网关返回服务器不可用：检查 `server` 名称是否在网关后的服务器列表中，以及该服务器是否已获当前会话授权。
- 网关调用结果缺少结构化输出：网关会在只含 `structuredContent` 的结果后补充文本回退，文本超过 64K 字符会截断；检查调用结果的文本块是否被客户端丢弃。
- 上下文体量估算与工具行字节不一致：确认只统计实际声明的 `name`、`description`、`inputSchema`；`outputSchema` 等本地字段不计入；旧宿主缺少 `bytes` 时前端使用保守兜底估算。
- 智能体声明预算不足：核心清单与网关按 16,800 字节预算控制；挂载大量外部 MCP 服务器时仍可能挤占预算，应减少同时挂载的服务器或通过 `find_tools` / `call_kettu_tool` 按需调用。

**章节来源**
- [tool-gateway.ts:1-180](file://src/agent-host/tool-gateway.ts#L1-L180)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [service.ts:2249-2305](file://src/agent-host/artifacts/service.ts#L2249-L2305)
- [agents.ts:1368-1372](file://src/agent-host/agents.ts#L1368-L1372)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [builtin.tsx:94-102](file://src/renderer/src/features/marketplace/builtin.tsx#L94-L102)

## 插件运行时与 Plugin Host

### 职责与用户价值

插件运行时把第三方插件的能力接到 Agent Host，同时把插件放在独立的 Plugin Host 中执行。插件通过 `kettu.call` 发起 Host 调用，通过 `kettu.on` 订阅事件；Host 只允许白名单内的 Host Functions，插件不能直接访问任意文件、任意网络地址或任意内部模块。

用户价值在于：插件可以扩展工具、视图、面板、频道、网络请求、存储与生命周期钩子，但权限边界清晰；插件崩溃或越权不会直接破坏 Agent Host。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 调用入口 | `kettu.call` 把插件调用送到 Plugin Host，再转到 Host Functions | `call.ts`、`client.ts`、`host-functions.ts` |
| 事件订阅 | `kettu.on` 订阅 Host 事件与插件生命周期事件 | `hooks.ts`、`index.d.ts` |
| Host Functions 白名单 | 只允许注册过的方法；未知方法直接拒绝 | `host-functions.ts` |
| 视图与面板 | 插件视图、视图数据、卡片图片 | `views.ts`、`view-data.ts`、`card-images.ts` |
| 频道 | 插件频道与消息分发 | `channels.ts` |
| 网络 | 受控的网络请求通道 | `network.ts`、`ws.ts` |
| 存储 | 按插件隔离的键值存储 | `storage.ts` |
| 工具与会话 | 插件工具、会话 API、引用数据 | `tools.ts`、`sessions-api.ts`、`refs.ts` |
| 安装与生命周期 | 已安装插件清单、启动与停止 | `installed.ts`、`plugin-host/start.ts`、`main/plugin-host.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 插件加载/卸载 | Plugin Host 启动、安装或禁用插件 | 插件运行时与界面 |
| 工具调用 | Agent 调用插件工具 | 插件实现 |
| 会话事件 | 会话开始、回合结束、消息变化 | 订阅了对应事件的插件 |
| 频道消息 | 插件频道收到消息 | 机器人渠道或插件面板 |
| 视图数据更新 | 插件推送视图数据 | 渲染层 |
| 网络/存储错误 | 请求被拒绝或存储失败 | 插件与错误面板 |

**章节来源**
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [call.ts](file://src/agent-host/plugin-runtime/call.ts) | 插件调用的参数、结果与错误封装 |
| [client.ts](file://src/agent-host/plugin-runtime/client.ts) | Agent Host 与 Plugin Host 之间的端口协议客户端 |
| [functions.ts](file://src/agent-host/plugin-runtime/functions.ts) | 插件侧 Host Function 的注册与调用包装 |
| [hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts) | 生命周期钩子与事件分发 |
| [installed.ts](file://src/agent-host/plugin-runtime/installed.ts) | 已安装插件清单与加载状态 |
| [network.ts](file://src/agent-host/plugin-runtime/network.ts) | 受控网络请求 |
| [storage.ts](file://src/agent-host/plugin-runtime/storage.ts) | 插件隔离存储 |
| [views.ts](file://src/agent-host/plugin-runtime/views.ts) | 插件视图与面板 |
| [channels.ts](file://src/agent-host/plugin-runtime/channels.ts) | 插件频道 |
| [ws.ts](file://src/agent-host/plugin-runtime/ws.ts) | 长连接通道 |
| [engine.ts](file://src/plugin-host/engine.ts) | Plugin Host 执行引擎 |
| [host-functions.ts](file://src/plugin-host/host-functions.ts) | Host Functions 白名单与实现 |
| [start.ts](file://src/plugin-host/start.ts) | Plugin Host 启动与端口 |
| [plugin-host.ts](file://src/main/plugin-host.ts) | 主进程侧插件宿主协作 |
| [index.d.ts](file://packages/plugin-api/index.d.ts) | 插件 API 类型声明，含 `kettu.call` 与 `kettu.on` |

**章节来源**
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 已安装插件 | 清单/目录 | `installed.ts` | 随安装、禁用、卸载变化 |
| 插件存储 | 按插件隔离的键值 | `storage.ts` | 随插件卸载清理 |
| 视图数据 | 内存/会话数据 | `views.ts`、`view-data.ts` | 随视图与会话 |
| 频道消息 | 会话内队列 | `channels.ts` | 随频道会话 |
| 网络请求 | 不持久化 | `network.ts`、`ws.ts` | 请求结束即释放 |
| 钩子注册 | 内存 | `hooks.ts` | 随插件卸载 |

插件数据不写入 MCP 调用记录，也不进入用量库；插件自身的存储与视图数据由插件运行时按插件边界管理。

**章节来源**
- [installed.ts](file://src/agent-host/plugin-runtime/installed.ts)
- [storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [network.ts](file://src/agent-host/plugin-runtime/network.ts)

### 与其它服务的交互

```mermaid
sequenceDiagram
    participant PL as "插件进程"
    participant API as "kettu.call 与 kettu.on"
    participant PH as "Plugin Host"
    participant HF as "Host Functions 白名单"
    participant AH as "Agent Host"
    PL->>API: kettu.call 方法名与参数
    API->>PH: AgentToPluginHost 端口协议
    PH->>HF: 检查方法是否在白名单
    alt 方法允许
        HF->>AH: 转发 Host 调用
        AH-->>HF: 结果或错误
        HF-->>PH: 结果
        PH-->>PL: 调用响应
    else 方法被拒绝
        HF-->>PH: 白名单拒绝
        PH-->>PL: 权限错误
    end
    AH->>API: 事件推送
    API-->>PL: kettu.on 回调
```

**图表来源**
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

- 应用市场：插件是市场分发的对象；插件携带的 MCP 服务器进入路由器，固定版本服务器被视为可信来源；插件工具在内置服务页的插件分组展示，但不计入内置工具统计。
- MCP 路由器：插件服务器的工具调用走同一套路由器策略与调用记录。
- 机器人：插件频道可成为机器人渠道的传输层。
- Artifacts：插件模板与 Artifact 工具可以互相引用。
- 工作流/例程：插件工具可被工作流节点或例程调用，但仍受白名单限制。
- 记忆：插件不直接写记忆文件，只能通过 Host Function 请求记忆服务。

**章节来源**
- [client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [tool-changes.ts:1-140](file://src/agent-host/mcp-router/tool-changes.ts#L1-L140)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [builtin.tsx:160-204](file://src/renderer/src/features/marketplace/builtin.tsx#L160-L204)

### 安全边界

- 插件只能通过 `kettu.call` 访问 Host；每个方法必须存在于 Host Functions 白名单，未注册方法直接拒绝。
- 网络访问由 `network.ts`/`ws.ts` 统一出口，插件不能绕过运行时直接建立任意连接。
- 存储按插件隔离，插件不能读取其他插件的数据。
- 视图与频道只能通过运行时注册的接口推送数据，不能直接操作渲染层 DOM。
- 插件进程与 Agent Host 分离，插件崩溃不会导致 Host 崩溃；Plugin Host 由主进程协作启动与停止。
- 插件工具进入 Agent 工具面时仍受会话工具策略与 MCP 授权约束。

**章节来源**
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)

### 常见故障

- 插件调用被白名单拒绝：检查 `kettu.call` 的方法名是否在 Host Functions 注册表中，参数结构是否符合声明。
- 插件加载失败：查看 Plugin Host 启动日志与已安装清单；插件版本与 API 声明不匹配时会在加载阶段失败。
- 视图空白：检查视图数据是否推送、插件是否已订阅对应会话事件。
- 网络请求失败：确认目标地址是否被网络策略允许；长连接断开时检查 `ws.ts` 的重连状态。
- 插件存储冲突：确认是否在多个视图或会话中并发写同一个键；插件存储按插件隔离，不会与其他插件冲突，但同一插件内部仍需自行串行化。

## Artifacts

### 职责与用户价值

Artifacts 是本地的富内容对象：文档、表格、幻灯片、网页、画布等。它提供元数据与版本、内容存储与哈希、工具入口、运行时能力调度与 Consent、导入导出，以及主进程侧的缩略图、查看器与打印协作。

Artifacts 服务同时承载 Kettu 内置 MCP 服务的工具清单：它决定 `tools/list` 返回哪些工具、如何执行 `call_kettu_tool` 与 `find_tools`，并向市场内置服务页提供工具摘要与声明字节数。

用户价值在于：Agent 生成的富内容不只是一次性消息，而是可版本化、可再次打开、可导出、可打印、可被插件模板复用的本地对象；运行时能力（数据库、文件、示例数据）需要用户授权后才能被 Artifact 使用；内置工具清单则通过核心网关策略减少普通 Agent 的上下文占用。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 创建与更新 | 创建 Artifact、写入内容、生成新版本 | `service.ts`、`store.ts`、`model.ts` |
| 内容与标识 | 内容寻址、哈希、ID 分配 | `content.ts`、`ids.ts` |
| 查询与列表 | 按项目/会话列出 Artifact、读取元数据与版本 | `service.ts`、`store.ts` |
| 工具入口 | 让 Agent 创建、编辑、查询 Artifact | `tools.ts` |
| 内置服务工具清单 | `tools/list` 按 `all`、`core` 或 `tiered` 返回工具；处理 `call_kettu_tool`、`find_tools` | `service.ts`、`tool-gateway.ts` |
| 工具摘要 | 返回全量内置工具摘要、声明字节数、开关与 `alwaysLoad`/`core` 标注 | `service.ts` 的 `toolSummaries()` |
| 运行时能力 | 数据库、文件、示例数据能力的调度 | `runtime/dispatcher.ts`、`db-capability.ts`、`files-capability.ts` |
| Consent | 首次使用能力时请求用户授权，记录允许/拒绝 | `runtime/consent.ts`、`runtime/calls.ts` |
| 导入/导出 | 导入 Markdown/Office 文件，导出为目标格式 | `import.ts`、`types/export.ts` |
| 类型注册 | 文档、表格、幻灯片、网页等类型的读写器注册 | `types/registry.ts` |
| 主进程协作 | 协议、策略、来源校验、文件读写、缩略图、查看器、打印 | `main/artifacts/*` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| Consent 请求 | Artifact 首次调用受限能力 | 用户确认界面 |
| 能力调用结果 | 数据库/文件/示例数据调用结束 | Artifact 运行时与工具 |
| 工具清单变化 | 工具开关、会话或目录授权变化 | Agent 的 `tools/list` |
| 版本创建 | 内容写入成功 | 列表、查看器 |
| 缩略图生成 | 主进程完成渲染 | 列表与卡片 |
| 查看器打开/打印 | 用户操作或工具请求 | 主进程窗口与打印服务 |

**章节来源**
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [store.ts](file://src/agent-host/artifacts/store.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [tool-gateway.ts:1-180](file://src/agent-host/tool-gateway.ts#L1-L180)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)

### 关键文件

| 文件 | 职责 |
|---|---|
| [service.ts](file://src/agent-host/artifacts/service.ts) | Artifact 服务门面：创建、读取、版本、工具与运行时入口；内置 MCP 服务工具列表、网关与工具摘要 |
| [store.ts](file://src/agent-host/artifacts/store.ts) | 元数据与版本存储 |
| [model.ts](file://src/agent-host/artifacts/model.ts) | Artifact 模型与版本结构 |
| [content.ts](file://src/agent-host/artifacts/content.ts) | 内容读写与内容寻址 |
| [ids.ts](file://src/agent-host/artifacts/ids.ts) | Artifact 与版本标识 |
| [tools.ts](file://src/agent-host/artifacts/tools.ts) | Agent 工具入口 |
| [import.ts](file://src/agent-host/artifacts/import.ts) | 外部文件导入 |
| [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts) | 运行时能力授权 |
| [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts) | 能力调用分发 |
| [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts) | 数据库能力 |
| [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts) | 文件能力 |
| [calls.ts](file://src/agent-host/artifacts/runtime/calls.ts) | 能力调用记录与错误封装 |
| [registry.ts](file://src/agent-host/artifacts/types/registry.ts) | 类型读写器注册表 |
| [export.ts](file://src/agent-host/artifacts/types/export.ts) | 导出格式与选项 |
| [tool-gateway.ts](file://src/agent-host/tool-gateway.ts) | 核心工具集合、网关清单、网关调用解析与搜索 |
| [protocol.ts](file://src/main/artifacts/protocol.ts) | 主进程与渲染层/服务之间的 Artifact 协议 |
| [policy.ts](file://src/main/artifacts/policy.ts) | 主进程侧访问策略 |
| [print.ts](file://src/main/artifacts/print.ts) | 打印 |
| [thumbnails.ts](file://src/main/artifacts/thumbnails.ts) | 缩略图生成 |
| [viewers.ts](file://src/main/artifacts/viewers.ts) | 查看器与窗口 |
| [files.ts](file://src/main/artifacts/files.ts) | 主进程文件读写 |

**章节来源**
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [store.ts](file://src/agent-host/artifacts/store.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [tool-gateway.ts:1-180](file://src/agent-host/tool-gateway.ts#L1-L180)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| Artifact 元数据 | JSON/本地存储 | `store.ts`、`model.ts` | 随删除清理 |
| 内容 | 本地内容文件 | `content.ts` | 按内容哈希去重；版本引用 |
| 版本 | 元数据引用 | `store.ts` | 保留历史版本 |
| Artifact 标识 | 本地生成 | `ids.ts` | 稳定标识 |
| 能力授权 | 本地记录 | `consent.ts` | 按能力与作用域 |
| 缩略图 | 缓存文件 | `main/artifacts/thumbnails.ts` | 可重建 |
| 导出文件 | 用户选择位置 | `types/export.ts`、`import.ts` | 用户管理 |
| 打印输出 | 系统打印 | `print.ts` | 不落盘 |
| 内置工具摘要与声明字节 | 内存派生 | `toolSummaries()` 与 `declared()` | 按查询重算，不落盘 |

**章节来源**
- [store.ts](file://src/agent-host/artifacts/store.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [export.ts](file://src/agent-host/artifacts/types/export.ts)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)

### 与其它服务的交互

```mermaid
flowchart TD
  T["Artifact 工具或查看器请求"] --> D["运行时能力分发"]
  D --> C{"该能力已获 Consent？"}
  C -->|否| Q["请求用户授权"]
  Q -->|拒绝| R["返回未授权错误"]
  Q -->|允许| G["记录授权"]
  C -->|是| G
  G --> CAP["数据库/文件/示例数据能力"]
  CAP --> S["写入内容与版本"]
  S --> M["更新元数据与标识"]
  M --> TH["主进程生成缩略图"]
  M --> V["主进程打开查看器或打印"]
```

**图表来源**
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [viewers.ts](file://src/main/artifacts/viewers.ts)
- [print.ts](file://src/main/artifacts/print.ts)

- 内置工具网关：Artifacts 服务的 `tools/list` 根据会话/目录授权上的 `gateway`/`tiered` 标记返回核心清单、全量清单或分层清单；`call_kettu_tool` 与 `find_tools` 也在这里处理。
- 应用市场：`mcpStatus()` 通过 `toolSummaries()` 获取内置工具摘要；市场内置服务页使用 `declared()` 字节数估算 token，并展示 `alwaysLoad`、`core` 等标签。
- MCP 路由器/工具网关：Artifact 工具作为 Agent 工具面的一部分被调用；Artifact 自身也可以引用 MCP 工具的结果；网关后的外部 MCP 服务器调用仍走路由器。
- 插件运行时：插件模板可以创建 Artifact；插件视图可以展示 Artifact；插件工具在工具摘要中归入 `plugins` 组。
- 工作流：工作流节点可以生成或更新 Artifact，完成报告中可引用产物；工作流步骤会话使用 `STEP_CORE_TOOLS`。
- 机器人：机器人回复可以附带 Artifact 链接或导出文件。
- 记忆：记忆保存的是文本与摘要，不保存 Artifact 二进制内容；Artifact 通过标识被引用。

**章节来源**
- [tools.ts](file://src/agent-host/artifacts/tools.ts)
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [service.ts:1073-1082](file://src/agent-host/artifacts/service.ts#L1073-L1082)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)
- [builtin.tsx:192-264](file://src/renderer/src/features/marketplace/builtin.tsx#L192-L264)

### 安全边界

- 运行时能力必须经过 `consent.ts`：未授权的能力调用返回错误，不会静默执行。
- 数据库与文件能力分别由 `db-capability.ts`、`files-capability.ts` 限定作用域；Artifact 不能直接访问任意路径。
- 主进程侧通过 `policy.ts`、`guards`、`origins` 校验来源与访问策略；查看器与打印不绕过策略。
- 内容按内容寻址存储，写入前计算哈希；同一内容不会重复落盘。
- 导入外部 Office/Markdown 文件时经过类型读写器与导入器，避免把不受支持的结构直接写入。
- 账户隔离：Artifact 的读取与写入按账户边界隔离，测试覆盖账户隔离场景。
- 内置 MCP 服务只允许调用当前会话可用的工具；禁用的工具、未授权的服务器和外部 Agent 排除的工具都不能通过 `call_kettu_tool` 绕过。

**章节来源**
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [files.ts](file://src/main/artifacts/files.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [import.ts](file://src/agent-host/artifacts/import.ts)
- [service.ts:2249-2305](file://src/agent-host/artifacts/service.ts#L2249-L2305)
- [service.ts:250-310](file://src/agent-host/artifacts/service.ts#L250-L310)

### 常见故障

- 运行时能力未授权：检查 Consent 记录与当前作用域；拒绝后再次调用仍会被拒绝，需要在授权界面重新允许。
- 缩略图不显示：主进程缩略图生成失败或缓存缺失；删除缓存后可重建。
- 打印空白：查看器尚未完成渲染或打印策略拦截；检查 `print.ts` 与查看器窗口状态。
- 导入失败：文件类型与读写器不匹配，或文件超出限制；查看导入错误与类型注册表。
- 版本冲突：同一 Artifact 被并发写入时以版本号为准；重新读取最新元数据后再写入。
- 工具列表或网关异常：检查会话授权是否带有 `gateway`/`tiered`、工具是否被禁用、外部 MCP 服务器是否真正挂到网关后；需要时让 Agent 重新拉取 `tools/list`。

## 机器人

### 职责与用户价值

机器人把 Agent 会话绑定到外部渠道，使消息可以自动进入会话并把回复投递回渠道。它负责 Bot 会话与渠道绑定、授权与回复模式、投递与回执、Webhook、插件 Bot 通道以及导出。

用户价值在于：同一个 Agent 能力可以同时服务多个渠道；回复、回执与 Webhook 都有本地记录；机器人权限、MCP 授权、工作会话只读与临时配额在投递前被检查。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| Bot 管理 | 创建、更新、启用/停用机器人 | `manager.ts` |
| 渠道绑定 | 绑定渠道与 Bot 会话，维护渠道聊天 | `channels/manager.ts`、`channel-chats.ts` |
| 授权 | 主权限、MCP 授权、角色持久化 | `manager.ts`、`storage.ts` |
| 回复与投递 | 生成回复、投递到渠道、记录回执 | `delivery.ts` |
| Webhook | 接收与校验 Webhook，分发到对应 Bot | `webhooks.ts` |
| 工具入口 | 让 Agent 管理 Bot 或发送消息 | `tools.ts` |
| 导出 | 导出 Bot 会话与记录 | `export.ts`、`bot-export.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 入站消息 | 渠道收到消息 | Bot 会话 |
| 回复投递 | Agent 生成回复 | 渠道与回执记录 |
| 投递失败 | 渠道拒绝或网络错误 | 重试/错误面板 |
| Webhook 到达 | 外部系统回调 | 对应 Bot |
| Bot 权限变化 | 用户修改授权或 MCP 授权 | 后续投递检查 |

**章节来源**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [manager.ts](file://src/agent-host/bots/manager.ts) | Bot 生命周期、授权、会话绑定 |
| [storage.ts](file://src/agent-host/bots/storage.ts) | Bot、渠道绑定与记录的本地存储 |
| [delivery.ts](file://src/agent-host/bots/delivery.ts) | 回复投递与回执 |
| [webhooks.ts](file://src/agent-host/bots/webhooks.ts) | Webhook 接收、校验与分发 |
| [export.ts](file://src/agent-host/bots/export.ts) | Bot 会话导出 |
| [tools.ts](file://src/agent-host/bots/tools.ts) | Agent 侧 Bot 工具 |
| [channel-chats.ts](file://src/agent-host/bots/channel-chats.ts) | 渠道聊天与消息映射 |
| [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts) | 渠道连接与插件 Bot 通道 |
| [bot-export.ts](file://src/main/bot-export.ts) | 主进程导出协作 |

**章节来源**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [storage.ts](file://src/agent-host/bots/storage.ts)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| Bot 定义 | JSON | `storage.ts` | 随删除清理 |
| 渠道绑定 | JSON | `storage.ts`、`channels/manager.ts` | 随解绑清理 |
| 会话映射 | JSON | `channel-chats.ts` | 随会话 |
| 投递与回执 | 本地记录 | `delivery.ts` | 按记录策略保留 |
| Webhook 配置 | JSON | `webhooks.ts` | 随 Bot |
| 导出文件 | 用户选择位置 | `export.ts`、`bot-export.ts` | 用户管理 |

**章节来源**
- [storage.ts](file://src/agent-host/bots/storage.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [export.ts](file://src/agent-host/bots/export.ts)

### 与其它服务的交互

```mermaid
sequenceDiagram
    participant CH as "渠道"
    participant M as "Bot 管理器"
    participant S as "Bot 存储"
    participant D as "投递模块"
    participant W as "Webhook"
    participant P as "插件频道"
    CH->>M: 入站消息
    M->>S: 读取 Bot、会话与授权
    M->>M: 检查主权限、MCP 授权、配额与只读限制
    M->>D: 生成并投递回复
    D->>CH: 发送消息
    D-->>S: 记录回执
    P->>M: 插件 Bot 通道消息
    W->>M: Webhook 回调
    M->>S: 写入事件与结果
```

**图表来源**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [channel-chats.ts](file://src/agent-host/bots/channel-chats.ts)

- Agent 会话：Bot 消息进入会话，回复来自 Agent；Bot 不能绕过会话工具策略。
- 内置工具网关：Bot 工具属于容易改变状态的一类，普通网关会话中通常经 `call_kettu_tool` 按需调用；Bot 自身会话仍保留协作所需工具。
- MCP 路由器：Bot 的 MCP 授权决定其可用的服务器与工具。
- 插件运行时：插件频道作为 Bot 渠道的传输层。
- Artifacts：回复可以附带 Artifact 或导出文件。
- 工作流：Bot 可触发或接收工作流结果。
- 用量：Bot 会话产生的模型回合照常计入用量。

**章节来源**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [tools.ts](file://src/agent-host/bots/tools.ts)
- [service.ts:250-265](file://src/agent-host/artifacts/service.ts#L250-L265)

### 安全边界

- 投递前检查 Bot 主权限、MCP 授权、角色持久化与临时配额；工作会话可设置为只读。
- Webhook 需要校验来源与签名，未通过校验的请求不会进入 Bot 会话。
- 插件 Bot 通道受插件运行时网络与频道白名单约束。
- Bot 存储按 Bot 隔离；导出只包含用户选择的会话与记录。
- 机器人不能直接读取其他 Bot 的授权或渠道绑定。

**章节来源**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [storage.ts](file://src/agent-host/bots/storage.ts)
- [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)

### 常见故障

- 投递失败：检查渠道连接、Bot 权限、MCP 授权、临时配额与只读限制；错误应记录在回执中。
- 回执丢失：确认投递完成后是否写入存储；进程退出前未刷新的记录可能丢失。
- Webhook 不触发：检查签名/来源校验、Bot 是否启用、Webhook 路径是否匹配。
- 插件 Bot 通道无响应：检查插件是否加载、频道是否注册、网络是否被拒绝。
- 导出为空：确认会话映射与导出范围；跨渠道会话需要先建立映射。

## 工作流

### 职责与用户价值

工作流把多步骤任务表达为可执行的图：模型定义 AST，图模块构建 DAG，引擎按依赖执行节点，任务节点调用工具或代理，人工审核节点暂停等待确认，完成后生成完成报告。

用户价值在于：复杂任务可以被保存、复用与观察；失败节点与等待审核的节点在界面上可见；完成报告汇总了每个节点的结果与产物。工作流步骤会话还通过 `STEP_CORE_TOOLS` 直接获得 `report_step`、`pick_step_agents` 等步骤工具，保证步骤协作不被工具网关折叠。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 定义与库 | 保存、读取、列出工作流 | `library.ts`、`model.ts` |
| 图构建 | 从 AST 构建 DAG，检查依赖 | `graph.ts` |
| 执行 | 运行、暂停、恢复、取消 | `engine.ts` |
| 任务节点 | 调用工具、代理或宿主 Agent | `tools.ts`、`host-agents.ts` |
| 人工审核 | 在审核节点暂停，等待确认后继续 | `engine.ts` |
| 完成报告 | 汇总节点状态、输出与错误 | `completion-report.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 节点开始/完成/失败 | 引擎推进 | 工作流视图 |
| 等待审核 | 到达人工审核节点 | 审核界面 |
| 运行完成 | 所有可达节点结束 | 完成报告 |
| 运行取消 | 用户取消或上游中止 | 节点与报告 |

**章节来源**
- [model.ts](file://src/agent-host/workflow/model.ts)
- [graph.ts](file://src/agent-host/workflow/graph.ts)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [model.ts](file://src/agent-host/workflow/model.ts) | 工作流 AST、节点与运行状态类型 |
| [graph.ts](file://src/agent-host/workflow/graph.ts) | DAG 构建、依赖与可达性 |
| [engine.ts](file://src/agent-host/workflow/engine.ts) | 执行引擎、暂停/恢复、节点调度 |
| [tools.ts](file://src/agent-host/workflow/tools.ts) | 工作流 Agent 工具，包括 `list_workflows`、`suggest_workflow`、`report_step`、`pick_step_agents` |
| [library.ts](file://src/agent-host/workflow/library.ts) | 工作流库与持久化 |
| [completion-report.ts](file://src/agent-host/workflow/completion-report.ts) | 完成报告生成 |
| [host-agents.ts](file://src/agent-host/workflow/host-agents.ts) | 宿主 Agent 节点协作 |

**章节来源**
- [model.ts](file://src/agent-host/workflow/model.ts)
- [graph.ts](file://src/agent-host/workflow/graph.ts)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [workflow/tools.ts:75-88](file://src/agent-host/workflow/tools.ts#L75-L88)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 工作流定义 | JSON | `library.ts`、`model.ts` | 随删除清理 |
| 运行状态 | 内存 + 本地记录 | `engine.ts` | 运行结束或取消后归档 |
| 完成报告 | 本地文件/记录 | `completion-report.ts` | 随运行记录保留 |
| 节点输出 | 运行记录 | `engine.ts` | 随运行记录 |

**章节来源**
- [library.ts](file://src/agent-host/workflow/library.ts)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)

### 与其它服务的交互

```mermaid
flowchart TD
  AST["工作流 AST"] --> G["构建 DAG"]
  G --> E["执行引擎"]
  E --> N{"节点类型"}
  N -->|任务| T["调用工具、代理或宿主 Agent"]
  N -->|人工审核| H["暂停等待确认"]
  H -->|确认| E
  H -->|拒绝或取消| X["结束或跳过"]
  T --> E
  E --> R["生成完成报告"]
```

**图表来源**
- [model.ts](file://src/agent-host/workflow/model.ts)
- [graph.ts](file://src/agent-host/workflow/graph.ts)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [tools.ts](file://src/agent-host/workflow/tools.ts)
- [host-agents.ts](file://src/agent-host/workflow/host-agents.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)

- 内置工具网关：普通会话中 `list_workflows` 在核心清单中，`suggest_workflow` 不在核心清单中，需要时经 `call_kettu_tool` 调用；步骤会话使用 `STEP_CORE_TOOLS`，直接声明 `report_step`、`pick_step_agents` 等步骤工具。
- MCP 路由器/工具网关：工作流任务节点通过工具面调用 MCP 工具。
- 插件运行时：插件工具可以作为节点能力。
- Artifacts：节点可以创建或更新 Artifact。
- 机器人：机器人可以触发工作流或接收完成报告。
- 例程：例程可作为定时触发入口。
- 用量：工作流中的模型与工具调用照常记录。

**章节来源**
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [tools.ts](file://src/agent-host/workflow/tools.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [tool-gateway.ts:24-68](file://src/agent-host/tool-gateway.ts#L24-L68)
- [workflow/tools.ts:75-88](file://src/agent-host/workflow/tools.ts#L75-L88)

### 安全边界

- 节点能力受会话工具策略与插件白名单约束；工作流不能绕过 Host Functions 或 MCP 授权。
- 人工审核节点是显式的暂停点，未确认不会继续执行后续节点。
- 工作流定义与运行记录保存在本地；其他节点协作由宿主 Agent 的既有权限控制。
- 完成报告只汇总运行结果，不改变权限。
- 工作流步骤工具在外部 Agent 接入时被排除，避免外部调用绕过 Kettu 的步骤协作与审批边界。

**章节来源**
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [host-agents.ts](file://src/agent-host/workflow/host-agents.ts)
- [service.ts:280-310](file://src/agent-host/artifacts/service.ts#L280-L310)

### 常见故障

- 节点卡住：检查是否在人工审核节点等待、工具调用是否超时、上游节点是否未完成。
- 图无法构建：检查依赖是否成环、节点 id 是否重复、AST 是否合法。
- 完成报告缺失：运行被取消或引擎异常退出时可能没有报告；查看运行记录与日志。
- 节点输出为空：检查工具返回值与节点输入映射。
- 步骤工具未直接出现：确认当前会话是否被识别为工作流步骤会话并带有 `report_step`；步骤会话会使用 `STEP_CORE_TOOLS`，而不是普通 `CORE_TOOLS`。

## 例程

### 职责与用户价值

例程是本地定时任务：用户定义触发计划与执行内容，调度器在应用运行时按计划触发，管理器维护运行记录与启停状态，权限范围（scope）决定例程可以使用哪些会话、文件夹或工具，手动触发允许用户立即运行一次。

用户价值在于：重复性任务不必手工发起；每次运行都有记录；scope 让例程的能力边界清晰。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 定义与启停 | 创建、更新、启用/停用例程 | `manager.ts` |
| 调度 | 计算下一次触发时间并触发运行 | `scheduler.ts` |
| 权限范围 | 校验例程可用的会话/文件夹/工具 | `scope.ts` |
| 运行记录 | 记录开始、结束、错误与手动触发 | `manager.ts` |
| 手动触发 | 立即运行一次 | `tools.ts`、`manager.ts` |
| 调用入口 | 例程调用会话或工具 | `calls.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 计划触发 | 到达下一次触发时间 | 例程运行 |
| 手动触发 | 用户点击运行 | 例程运行 |
| 运行完成/失败 | 执行结束 | 运行记录 |
| 范围拒绝 | scope 不允许 | 运行记录与界面 |

**章节来源**
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)
- [calls.ts](file://src/agent-host/routines/calls.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [scheduler.ts](file://src/agent-host/routines/scheduler.ts) | 定时器、下一次触发时间、并发控制 |
| [manager.ts](file://src/agent-host/routines/manager.ts) | 例程定义、启停、运行记录 |
| [scope.ts](file://src/agent-host/routines/scope.ts) | 权限范围校验 |
| [calls.ts](file://src/agent-host/routines/calls.ts) | 例程调用会话/工具的入口 |
| [tools.ts](file://src/agent-host/routines/tools.ts) | Agent 侧例程工具与手动触发 |

**章节来源**
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 例程定义 | JSON | `manager.ts` | 随删除清理 |
| 调度状态 | 内存 + 记录 | `scheduler.ts` | 应用运行期间 |
| 运行记录 | 本地记录 | `manager.ts` | 按记录策略保留 |
| Scope | 定义的一部分 | `scope.ts` | 随例程 |

**章节来源**
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)

### 与其它服务的交互

```mermaid
stateDiagram-v2
    [*] --> 空闲
    空闲 --> 已排程: "注册计划"
    已排程 --> 运行中: "到达触发时间"
    已排程 --> 运行中: "手动触发"
    运行中 --> 成功: "完成"
    运行中 --> 失败: "错误"
    运行中 --> 跳过: "scope 不允许"
    成功 --> 已排程: "安排下一次"
    失败 --> 已排程: "安排下一次或停用"
    跳过 --> 已排程: "安排下一次"
    已排程 --> 空闲: "停用"
```

**图表来源**
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)

- 会话：例程通过调用入口启动或复用会话。
- 工作流：例程可以作为工作流的定时触发入口。
- 机器人：例程可以触发机器人回复或通知。
- 内置工具网关：例程相关工具在普通网关会话中通常经 `call_kettu_tool` 按需调用；例程启动的会话仍按该 Agent 的列表策略获得工具。
- 记忆：例程可以读写记忆，但仍受 scope 限制。
- 用量：例程触发的模型回合计入用量。

**章节来源**
- [calls.ts](file://src/agent-host/routines/calls.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)
- [service.ts:250-265](file://src/agent-host/artifacts/service.ts#L250-L265)

### 安全边界

- 每次运行前检查 scope；超出范围的会话、文件夹或工具会被拒绝并记录。
- 例程在本地调度，不依赖外部服务；应用未运行时不会触发。
- 手动触发与定时触发走同一套 scope 检查。
- 运行记录包含结果与错误，不包含敏感参数。

**章节来源**
- [scope.ts](file://src/agent-host/routines/scope.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)

### 常见故障

- 未触发：检查应用是否运行、例程是否启用、下一次触发时间是否正确、scope 是否拒绝。
- 重复触发：检查是否有多个实例或多次注册同一计划。
- 运行记录缺失：确认运行是否真正开始；启动前失败可能只记录错误。
- 手动触发无效：检查 scope 与调用入口。

## 用量

### 职责与用户价值

用量服务记录每个会话、模型与回合的用量，使用本地价格表计算费用，通过 worker 写入 SQLite，并从供应商读取接口（`readers/`）与供应商用量模块（`vendor-usage/`）读取账户侧用量，最终在界面与导出中呈现。

用户价值在于：用户可以看到每个会话、模型与回合的 token 与费用；供应商账户用量与本地记录可以对照；用量可以导出。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 回合记录 | 记录会话、模型、回合与 token | `record.ts`、`worker.ts` |
| 聚合查询 | 按会话、模型、回合统计 | `db.ts`、`rows.ts`、`model.ts` |
| 计费 | 读取价格表并计算费用 | `service.ts`、`prices.json` |
| 供应商读取 | 读取各供应商账户用量 | `readers/index.ts`、`readers/claude.ts`、`vendor-usage/readers.ts` |
| 额度与费用 | 汇总额度、剩余与费用 | `service.ts` |
| 导出 | 导出用量报表 | `usage-export.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 回合结束 | Agent 回合完成 | worker 入队 |
| 批量写入 | worker 刷新 | SQLite |
| 供应商用量刷新 | 用户打开用量页或定时读取 | 供应商读取器 |
| 价格缺失 | 模型不在价格表 | 计费回退与提示 |

**章节来源**
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [service.ts](file://src/agent-host/usage/service.ts)
- [readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [db.ts](file://src/agent-host/usage/db.ts) | SQLite 表结构与查询 |
| [worker.ts](file://src/agent-host/usage/worker.ts) | 后台写入队列与批量落库 |
| [service.ts](file://src/agent-host/usage/service.ts) | 用量服务门面、计费与额度 |
| [model.ts](file://src/agent-host/usage/model.ts) | 用量模型与聚合结构 |
| [record.ts](file://src/agent-host/usage/record.ts) | 回合记录结构 |
| [rows.ts](file://src/agent-host/usage/rows.ts) | 行级读写与映射 |
| [prices.json](file://src/agent-host/usage/prices.json) | 模型价格表 |
| [readers/index.ts](file://src/agent-host/usage/readers/index.ts) | 本地供应商用量读取入口 |
| [readers/claude.ts](file://src/agent-host/usage/readers/claude.ts) | Claude 用量读取 |
| [vendor-usage/readers.ts](file://src/agent-host/vendor-usage/readers.ts) | 供应商账户用量读取入口 |
| [vendor-usage/cursor.ts](file://src/agent-host/vendor-usage/cursor.ts) | Cursor 用量读取 |
| [usage-export.ts](file://src/main/usage-export.ts) | 主进程导出 |

**章节来源**
- [db.ts](file://src/agent-host/usage/db.ts)
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [service.ts](file://src/agent-host/usage/service.ts)
- [rows.ts](file://src/agent-host/usage/rows.ts)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 回合用量 | SQLite | `db.ts` | 长期保留，按查询需要清理 |
| 价格表 | JSON | `prices.json` | 随应用版本 |
| 供应商账户用量 | 读取结果 | `readers/`、`vendor-usage/` | 缓存/按需读取 |
| 聚合结果 | 查询结果 | `service.ts`、`rows.ts` | 按需 |
| 导出文件 | 用户选择位置 | `usage-export.ts` | 用户管理 |

SQLite 表的具体结构由 `db.ts` 定义；文档不假设表名，排障时以该文件的建表与迁移逻辑为准。

**章节来源**
- [db.ts](file://src/agent-host/usage/db.ts)
- [prices.json](file://src/agent-host/usage/prices.json)
- [service.ts](file://src/agent-host/usage/service.ts)

### 与其它服务的交互

```mermaid
flowchart LR
  A["会话回合结束"] --> W["worker 入队"]
  W --> DB["SQLite 用量库"]
  P["prices.json"] --> S["计费与聚合服务"]
  DB --> S
  R1["本地供应商读取器"] --> S
  R2["供应商账户读取器"] --> S
  S --> Q["按会话/模型/回合查询"]
  Q --> UI["用量界面"]
  Q --> EX["用量导出"]
```

**图表来源**
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [prices.json](file://src/agent-host/usage/prices.json)
- [service.ts](file://src/agent-host/usage/service.ts)
- [readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [usage-export.ts](file://src/main/usage-export.ts)

- Agent 会话：回合结束时产生用量事件。
- 供应商读取器：本地读取器与账户读取器补充供应商侧数据。
- 工作流/例程/机器人：它们触发的回合同样计入用量。
- 内置工具网关：网关只影响工具声明与调用方式，工具描述和 Schema 的上下文体积估算不计入模型用量库。
- 记忆：自动压缩与提示缓存本身不直接计入模型用量，只有实际模型回合计入。
- 导出：主进程负责把查询结果写成文件。

**章节来源**
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [service.ts](file://src/agent-host/usage/service.ts)
- [readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [cursor.ts](file://src/agent-host/vendor-usage/cursor.ts)

### 安全边界

- 供应商用量读取是只读的；读取器不修改供应商账户。
- 账户凭证由既有登录/存储机制管理，用量读取器不把凭证写入用量库。
- SQLite 只保存用量与计费所需字段，不保存提示词或回复全文。
- 导出只包含用户请求的范围。

**章节来源**
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [db.ts](file://src/agent-host/usage/db.ts)
- [usage-export.ts](file://src/main/usage-export.ts)

### 常见故障

- 统计缺口：worker 未刷新、会话异常结束、模型不在价格表、供应商读取失败都会造成缺口。
- 费用为零：检查 `prices.json` 是否有该模型的价格，以及 token 计数是否写入。
- 供应商用量为空：检查登录状态与读取器错误；部分供应商需要重新登录。
- 导出为空：确认查询范围与导出路径。

## 记忆

### 职责与用户价值

记忆服务维护项目级与会话级记忆：读取入口文件与索引，向 Agent 提供记忆内容，通过记忆工具写入新内容，过滤敏感信息，并在上下文过长时执行自动压缩；提示缓存用于减少重复前缀的模型开销。

用户价值在于：跨会话保留项目约定与历史结论；记忆写入有冲突检查与敏感信息过滤；自动压缩让长会话不至于溢出。

### Host 方法族与事件

| 操作族 | 作用 | 关键实现 |
|---|---|---|
| 读取 | 读取项目/会话记忆与索引 | `service.ts`、`entry-file.ts`、`index-text.ts` |
| 写入 | 通过记忆工具写入、合并与冲突检查 | `tools.ts`、`service.ts` |
| 敏感信息过滤 | 写入前移除密钥、令牌等 | `secrets.ts` |
| 自动压缩 | 按目标与设置压缩记忆/上下文 | `auto-compact/config-files.ts`、`settings.ts`、`targets.ts` |
| 提示缓存 | 复用稳定前缀，减少重复计算 | `prompt-cache.ts` |
| 导入 | 导入既有记忆格式 | `claude-import.ts` |

主要事件：

| 事件 | 触发条件 | 消费方 |
|---|---|---|
| 记忆写入 | Agent 调用记忆工具或用户编辑 | 索引更新 |
| 写入冲突 | 并发修改或版本不一致 | 写入方与错误提示 |
| 自动压缩触发 | 上下文或记忆超过目标 | 压缩流程 |
| 索引更新 | 记忆文件变化 | 后续读取与提示缓存 |

**章节来源**
- [service.ts](file://src/agent-host/memory/service.ts)
- [tools.ts](file://src/agent-host/memory/tools.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [index-text.ts](file://src/agent-host/memory/index-text.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)

### 关键文件

| 文件 | 职责 |
|---|---|
| [service.ts](file://src/agent-host/memory/service.ts) | 记忆读写服务、冲突与一致性 |
| [tools.ts](file://src/agent-host/memory/tools.ts) | Agent 记忆工具 |
| [entry-file.ts](file://src/agent-host/memory/entry-file.ts) | 记忆入口文件与项目/会话定位 |
| [index-text.ts](file://src/agent-host/memory/index-text.ts) | 记忆索引文本生成 |
| [secrets.ts](file://src/agent-host/memory/secrets.ts) | 敏感信息检测与过滤 |
| [config-files.ts](file://src/agent-host/auto-compact/config-files.ts) | 自动压缩的配置文件读取 |
| [settings.ts](file://src/agent-host/auto-compact/settings.ts) | 自动压缩设置 |
| [targets.ts](file://src/agent-host/auto-compact/targets.ts) | 压缩目标与阈值 |
| [prompt-cache.ts](file://src/agent-host/prompt-cache.ts) | 提示缓存 |

**章节来源**
- [service.ts](file://src/agent-host/memory/service.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [index-text.ts](file://src/agent-host/memory/index-text.ts)
- [secrets.ts](file://src/agent-host/memory/secrets.ts)
- [config-files.ts](file://src/agent-host/auto-compact/config-files.ts)

### 数据落点

| 数据 | 形式 | 位置与实现 | 生命周期 |
|---|---|---|---|
| 项目记忆 | Markdown/文本 | 工作区内的项目记忆文件，`entry-file.ts` 定位 | 随项目 |
| 会话记忆 | Markdown/文本 | 用户数据目录下的会话记忆 | 随会话 |
| 记忆索引 | 文本 | `index-text.ts` | 随记忆变化重建 |
| 自动压缩设置 | JSON/配置 | `auto-compact/settings.ts` | 随用户设置 |
| 压缩目标 | 配置 | `auto-compact/targets.ts` | 随设置 |
| 提示缓存 | 内存/缓存 | `prompt-cache.ts` | 按会话与模型 |

**章节来源**
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [index-text.ts](file://src/agent-host/memory/index-text.ts)
- [settings.ts](file://src/agent-host/auto-compact/settings.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)

### 与其它服务的交互

```mermaid
flowchart TD
  S["会话开始"] --> L["读取项目与会话记忆"]
  L --> I["生成或读取索引"]
  I --> C["提示缓存"]
  C --> A["Agent 上下文"]
  A --> T["记忆工具写入"]
  T --> V["冲突检查与敏感信息过滤"]
  V --> F["写入记忆文件"]
  F --> U["更新索引"]
  AC["自动压缩设置与目标"] --> U
  AC --> C
```

**图表来源**
- [service.ts](file://src/agent-host/memory/service.ts)
- [tools.ts](file://src/agent-host/memory/tools.ts)
- [entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [index-text.ts](file://src/agent-host/memory/index-text.ts)
- [secrets.ts](file://src/agent-host/memory/secrets.ts)
- [targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)

- Agent 会话：会话开始时注入记忆，回合中可通过工具写入。
- 自动压缩：上下文接近上限时压缩记忆与历史，目标由设置决定。
- 内置工具网关：`remember` 等记忆入口位于核心工具清单，普通网关会话也能直接看到；记忆内容为空时，只针对已有条目的记忆工具在 `tools/list` 中取消预加载标记，并仍可按需搜索。
- 提示缓存：稳定前缀命中时减少模型输入。
- 工作流/例程/机器人：它们启动的会话同样读取记忆；写入仍走记忆服务。
- Artifacts：Artifact 内容不直接写入记忆，只通过摘要或标识引用。

**章节来源**
- [service.ts](file://src/agent-host/memory/service.ts)
- [targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
- [tool-gateway.ts:28-46](file://src/agent-host/tool-gateway.ts#L28-L46)
- [service.ts:1085-1097](file://src/agent-host/artifacts/service.ts#L1085-L1097)

### 安全边界

- 写入前经过 `secrets.ts`，密钥、令牌等敏感片段不会进入记忆文件。
- 项目记忆与会话记忆分开存放；会话记忆不会自动提升为项目记忆。
- 记忆工具只能通过服务写入，不能直接修改任意文件。
- 自动压缩只处理配置允许的目标，不会压缩用户未授权的文件。
- 提示缓存按会话与模型隔离，避免跨会话泄漏。

**章节来源**
- [secrets.ts](file://src/agent-host/memory/secrets.ts)
- [service.ts](file://src/agent-host/memory/service.ts)
- [settings.ts](file://src/agent-host/auto-compact/settings.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)

### 常见故障

- 写入冲突：并发写入或索引与文件不一致；以最新版本为准重试，必要时重建索引。
- 记忆未生效：检查入口文件是否存在、索引是否更新、会话是否读取了正确的项目。
- 自动压缩过度：检查目标与阈值设置；压缩后关键信息应保留摘要。
- 提示缓存未命中：前缀变化、模型切换或缓存被清理都会导致未命中。
- 记忆工具未直接列出：确认 `remember` 等核心入口是否在核心清单；其他记忆工具需要时通过 `call_kettu_tool` 调用。

## 服务依赖与协作

| 服务 | 依赖 | 被依赖 |
|---|---|---|
| MCP 路由器 | 应用市场、内置工具网关、命令启动器、Host 状态 | Agent 会话、插件工具、Artifacts/工作流/机器人/例程的工具调用 |
| 应用市场 | 官方注册表、GitHub、配置发现、OAuth、主进程密钥 | MCP 路由器、Plugin Host、技能下发、内置服务页 |
| 内置工具网关 | Agent 能力声明、Artifacts 服务、MCP 路由器 | 普通 Agent、自定义 Provider Claude Code、工作流步骤会话、内置服务页 |
| 插件运行时 | Plugin Host、Host Functions、网络与存储 | 机器人渠道、工具面、视图 |
| Artifacts | 内容存储、类型读写器、主进程协议、内置工具网关 | Agent 工具、工作流、机器人、插件模板、内置服务页 |
| 机器人 | 渠道、Bot 存储、Webhook、Agent 会话 | 外部渠道、导出 |
| 工作流 | 图引擎、工具面、宿主 Agent、步骤核心工具 | 例程、机器人、完成报告 |
| 例程 | 调度器、scope、会话调用 | 工作流、机器人、记忆 |
| 用量 | SQLite、价格表、供应商读取器 | 界面、导出 |
| 记忆 | 本地记忆文件、索引、自动压缩 | 所有会话型服务 |

依赖方向总体是“上层自动化服务调用下层能力服务”：机器人、工作流、例程依赖会话与工具面；工具面又依赖 MCP 路由器、内置工具网关、插件运行时与 Artifacts；用量与记忆横切所有会话。内置工具网关位于工具面与 Artifacts/路由器之间，决定首轮声明哪些工具，但不改变底层权限与授权。

## 性能考量

- MCP 服务器采用懒启动：首次真实请求才启动命令进程；在此之前使用缓存的 `initialize` 与列表应答，减少空闲进程。
- 实例按会话、文件夹或全局共享；外部 HTTP MCP 端点按链路共享，避免跨调用方复用连接状态。
- 工具列表最多读取 2000 条；调用记录按天分片并保留 30 天，避免单文件无限增长。
- 普通 Agent 与使用自定义 Provider 的 Claude Code 只先声明核心工具，其余工具经 `call_kettu_tool` 按需获取；带 `defersMcpTools` 的 Agent 获得全量清单；网关后的 MCP 服务器可通过 `find_tools` 按关键词搜索，单次最多 20 条结果，避免一次性展开全部工具 Schema。
- 网关核心清单与网关工具按 16,800 字节预算控制，网关本身是最小条目，降低 Antigravity 等按预算丢弃工具时丢失入口工具的风险。
- `toolSummaries()` 的字节数按 `declared()` 仅统计 `name`、`description`、`inputSchema`，排除 `outputSchema` 等本地元数据，使市场内置服务页的上下文估算贴近实际发送给模型的声明体积。
- 应用市场目录缓存一天，搜索缓存 5 分钟、最多 50 条；注册表不可达时回退到本地副本。
- 技能仓库按天复核，使用分支 ETag 做条件请求；解包目录有 10 分钟宽限清理，避免频繁删除正在使用的文件。
- Tarball 在内存中解压并限制 64 MB 下载、256 MB 解包与 120 秒超时，防止大仓库拖垮 Host。
- 插件运行时把网络、存储与视图数据限制在插件边界内，减少跨插件干扰。
- Artifacts 内容按哈希去重，缩略图可重建；主进程只负责需要 Electron 能力的渲染与打印。
- 用量通过 worker 批量写入 SQLite，避免每个回合同步写盘。
- 记忆索引与提示缓存减少重复读取与重复模型前缀；自动压缩在超过目标时触发，避免上下文溢出。

**章节来源**
- [router.ts:1-200](file://src/agent-host/mcp-router/router.ts#L1-L200)
- [catalog.ts:1-120](file://src/agent-host/marketplace/catalog.ts#L1-L120)
- [skills.ts:1-120](file://src/agent-host/marketplace/skills.ts#L1-L120)
- [tarball.ts:1-100](file://src/agent-host/marketplace/tarball.ts#L1-L100)
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [service.ts](file://src/agent-host/memory/service.ts)
- [agents.ts:1368-1372](file://src/agent-host/agents.ts#L1368-L1372)
- [host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)
- [tool-gateway.ts:24-68](file://src/agent-host/tool-gateway.ts#L24-L68)
- [service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)

## 排障指南

### MCP 连接超时与工具变更未刷新

**现象**：Agent 启动 MCP 服务器时长时间无响应；或服务器工具已变化，但 Agent 仍看到旧工具。

**排查步骤**：

1. 查看服务器状态：空闲、启动中、运行中、出错或由 Agent 自行启动。出错时读取 `reason` 与发生时间。
2. 查看实例 stderr 的最后一行；命令不存在、文件夹不存在、鉴权失败是最常见原因。
3. 检查启动命令与参数、工作目录、环境变量名称；密钥值不会被写入缓存。
4. 外部 HTTP 服务器返回 401 时，路由器会尝试刷新一次令牌；刷新失败会提示需要重新登录应用市场。
5. 检查工具变更是否处于待审：不可信来源的新增或变化工具会出现在 `added`/`changed`，在用户接受前不会出现在列表中，按名调用也会被拒绝。
6. 用户接受后，路由器通知所有相关 Agent `notifications/tools/list_changed`；若 Agent 未重新列出，对该会话执行重连。
7. 检查会话级开关是否关闭了服务器；文件夹共享令牌只有在所有相关会话都关闭时才视为关闭。
8. 若工具位于网关之后，确认网关会话是否已收到新的 `tools/list`；网关只影响声明方式，不会绕开工具变更审查。

**相关实现**：[router.ts:200-599](file://src/agent-host/mcp-router/router.ts#L200-L599)、[tool-changes.ts:280-478](file://src/agent-host/mcp-router/tool-changes.ts#L280-L478)、[command.ts:1-120](file://src/agent-host/mcp-router/command.ts#L1-L120)、[external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)

### 内置工具网关与上下文体积异常

**现象**：普通 Agent 看不到某个工具；或工作流 `suggest_workflow` 不在函数列表；或市场内置服务页显示的 token 体积与预期不一致。

**排查步骤**：

1. 确认 Agent 的列表策略：带 `defersMcpTools` 的 Agent 获得全量工具，`toolGateway` 与普通 Agent 只获得 `CORE_TOOLS` 和 `call_kettu_tool`。
2. 若 Agent 是使用自定义 Provider 的 Claude Code，`host.ts` 会强制使用 `core`；这是为了避免第三方 Provider 回退到全量 Schema，不是加载失败。
3. 普通会话中 `suggest_workflow` 不在 `CORE_TOOLS` 中；让 Agent 先查 `read_kettu_guide` 或 `find_tools`，再用 `call_kettu_tool` 调用；`read_stock_archives` 已作为核心入口直接可见。
4. 调用 `call_kettu_tool` 报未知工具时，按错误返回的可用工具列表检查工具是否被禁用或当前会话/目录授权是否覆盖。
5. 网关后挂有外部 MCP 服务器时，确认使用了带 `server` 参数的网关工具，或通过 `find_tools` 搜索目标服务器与工具。
6. 工作流步骤会话应使用 `STEP_CORE_TOOLS`；确认会话被识别为步骤会话并带有 `report_step`，否则不会切换到步骤核心清单。
7. 核对市场内置服务页统计：它只统计可配置的内置工具，排除锁定工具、插件分组、网关本身、调用结果与对话；字节数只含 `name`、`description`、`inputSchema`，不含 `outputSchema`；旧宿主缺少 `bytes` 时会使用保守兜底；工具开关对新会话生效。

**相关实现**：[tool-gateway.ts:1-180](file://src/agent-host/tool-gateway.ts#L1-L180)、[agents.ts:1363-1372](file://src/agent-host/agents.ts#L1363-L1372)、[catalog.ts:218-231](file://src/agent-host/catalog.ts#L218-L231)、[host.ts:2257-2275](file://src/agent-host/host.ts#L2257-L2275)、[service.ts:1253-1273](file://src/agent-host/artifacts/service.ts#L1253-L1273)、[builtin.tsx:94-102](file://src/renderer/src/features/marketplace/builtin.tsx#L94-L102)

### 插件调用被白名单拒绝

**现象**：插件调用 `kettu.call` 返回权限错误，或插件视图没有数据。

**排查步骤**：

1. 确认方法名是否在 Host Functions 白名单中；未注册的方法会被直接拒绝。
2. 检查参数结构是否符合插件 API 声明；类型不匹配会在调用前失败。
3. 检查插件是否已加载、版本是否与 API 兼容。
4. 网络请求失败时，检查目标地址是否被网络策略允许，长连接是否断开。
5. 存储写入失败时，检查键是否符合插件存储边界。

**相关实现**：[host-functions.ts](file://src/plugin-host/host-functions.ts)、[client.ts](file://src/agent-host/plugin-runtime/client.ts)、[network.ts](file://src/agent-host/plugin-runtime/network.ts)、[storage.ts](file://src/agent-host/plugin-runtime/storage.ts)、[index.d.ts](file://packages/plugin-api/index.d.ts)

### Artifact 运行时能力未授权

**现象**：Artifact 工具调用数据库或文件能力时返回未授权；或首次调用弹出授权但之后仍失败。

**排查步骤**：

1. 检查该能力是否已获 Consent；拒绝后再次调用仍会被拒绝。
2. 检查授权作用域是否覆盖当前 Artifact 与项目。
3. 检查主进程策略与来源校验是否拦截了查看器或打印请求。
4. 文件能力失败时，检查路径是否在允许范围内；数据库能力失败时，检查数据库连接与表结构。
5. 若缩略图或打印异常，检查主进程渲染与查看器窗口状态。

**相关实现**：[consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)、[dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)、[policy.ts](file://src/main/artifacts/policy.ts)、[files.ts](file://src/main/artifacts/files.ts)、[print.ts](file://src/main/artifacts/print.ts)

### Bot 投递失败与回执丢失

**现象**：机器人收到消息但渠道没有回复；或回复已发送但没有回执记录。

**排查步骤**：

1. 检查渠道连接是否正常、Bot 是否启用。
2. 检查 Bot 主权限、MCP 授权、角色持久化、临时配额与工作会话只读限制。
3. 检查投递错误与重试状态；网络错误与渠道拒绝需要区分。
4. 检查回执是否在进程退出前写入；异常退出可能丢失最后一条回执。
5. Webhook 场景检查签名/来源校验与路径映射。

**相关实现**：[manager.ts](file://src/agent-host/bots/manager.ts)、[delivery.ts](file://src/agent-host/bots/delivery.ts)、[webhooks.ts](file://src/agent-host/bots/webhooks.ts)、[storage.ts](file://src/agent-host/bots/storage.ts)、[channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)

### 工作流节点卡住

**现象**：工作流长时间停在某个节点，既不完成也不失败。

**排查步骤**：

1. 确认节点是否为人工审核节点；审核未确认时引擎会暂停。
2. 检查节点调用的工具是否超时、上游节点是否未完成、依赖是否成环。
3. 检查宿主 Agent 是否仍在运行；宿主 Agent 退出可能导致节点等待。
4. 查看运行记录与完成报告是否生成；取消运行后节点状态应结束。
5. 图构建失败时检查 AST 与节点 id。
6. 步骤节点无法上报或选人时，确认步骤会话是否收到 `STEP_CORE_TOOLS` 与 `report_step`，并检查网关调用是否目标工具可用。

**相关实现**：[engine.ts](file://src/agent-host/workflow/engine.ts)、[graph.ts](file://src/agent-host/workflow/graph.ts)、[host-agents.ts](file://src/agent-host/workflow/host-agents.ts)、[completion-report.ts](file://src/agent-host/workflow/completion-report.ts)、[tool-gateway.ts:54-68](file://src/agent-host/tool-gateway.ts#L54-L68)

### 例程未触发

**现象**：到达计划时间，但例程没有运行。

**排查步骤**：

1. 确认应用正在运行；例程在本地调度，应用退出后不会触发。
2. 检查例程是否启用、下一次触发时间是否正确。
3. 检查 scope 是否拒绝当前会话、文件夹或工具。
4. 检查是否重复注册或存在多个运行实例。
5. 使用手动触发验证执行链路；手动触发与定时触发共享 scope 检查。

**相关实现**：[scheduler.ts](file://src/agent-host/routines/scheduler.ts)、[manager.ts](file://src/agent-host/routines/manager.ts)、[scope.ts](file://src/agent-host/routines/scope.ts)、[tools.ts](file://src/agent-host/routines/tools.ts)

### 用量统计缺口

**现象**：某些会话或模型没有出现在用量页，或费用明显偏低。

**排查步骤**：

1. 检查 worker 是否完成批量写入；异常退出可能丢失未刷新的记录。
2. 检查模型是否在价格表中；缺失价格会导致费用为零或回退。
3. 检查 token 计数是否记录；中断的回合可能没有完整用量。
4. 检查供应商读取器是否登录、是否返回错误；账户用量与本地记录可能不同步。
5. 检查导出范围是否覆盖目标时间与会话。

**相关实现**：[worker.ts](file://src/agent-host/usage/worker.ts)、[db.ts](file://src/agent-host/usage/db.ts)、[service.ts](file://src/agent-host/usage/service.ts)、[prices.json](file://src/agent-host/usage/prices.json)、[readers.ts](file://src/agent-host/vendor-usage/readers.ts)、[usage-export.ts](file://src/main/usage-export.ts)

### 记忆写入冲突

**现象**：记忆工具写入失败、内容被覆盖，或索引与文件不一致。

**排查步骤**：

1. 检查是否多个会话同时写同一项目记忆；以最新版本为准重试。
2. 检查入口文件是否存在、索引是否重建。
3. 检查写入内容是否被敏感信息过滤拦截。
4. 检查自动压缩是否在写入期间触发；压缩目标与设置可能导致内容被重写。
5. 提示缓存未命中时检查前缀是否变化、模型是否切换。
6. 记忆工具未直接列出时确认 `remember` 是否在核心工具清单；其他记忆工具需经 `call_kettu_tool` 调用，并检查工具是否被禁用。

**相关实现**：[service.ts](file://src/agent-host/memory/service.ts)、[tools.ts](file://src/agent-host/memory/tools.ts)、[entry-file.ts](file://src/agent-host/memory/entry-file.ts)、[index-text.ts](file://src/agent-host/memory/index-text.ts)、[secrets.ts](file://src/agent-host/memory/secrets.ts)、[targets.ts](file://src/agent-host/auto-compact/targets.ts)、[prompt-cache.ts](file://src/agent-host/prompt-cache.ts)、[tool-gateway.ts:28-46](file://src/agent-host/tool-gateway.ts#L28-L46)

## 结论

生态与自动化子服务把“外部能力接入”和“本地自动化”统一到 Agent Host 的本地能力平面中：

- MCP 路由器以本机回环服务统一承载 stdio 与 HTTP MCP 服务器，凭据留在 Host，工具变更受审查，调用有元数据记录。
- 应用市场负责目录、发现、安装、OAuth、技能与 Tarball 校验，是服务器与技能进入系统的受控入口；内置服务页展示内置工具的开关、预加载/核心标签与声明体积估算。
- 内置工具网关按 Agent 能力声明选择 `all` 或 `core`：普通 Agent 只先声明核心工具，其余通过 `call_kettu_tool` 按需访问；使用自定义 Provider 的 Claude Code 强制使用核心列表；`read_stock_archives` 在核心清单中，`suggest_workflow` 经网关按需调用；声明体积只统计实际发送给模型的 `name`、`description`、`inputSchema`。
- 插件运行时通过 Plugin Host 与 Host Functions 白名单扩展视图、频道、网络、存储与工具，权限边界清晰。
- Artifacts 提供版本化富内容与运行时能力授权，承载内置 MCP 服务工具清单，主进程负责缩略图、查看器与打印。
- 机器人、工作流与例程把会话能力延伸到渠道、多步骤编排与定时执行；用量与记忆横切所有会话型服务。
- 数据以本地 SQLite、JSON、Markdown 与按天 JSONL 为主，不存在额外的同步服务；A 股相关研究内容同样为本地文件，输出不构成投资建议。

排障时应优先检查“权限与 scope → 连接与进程 → 列表策略与存储索引”三层：多数问题不是功能缺失，而是授权未通过、进程未启动、工具仅按策略延迟声明或本地状态未刷新。