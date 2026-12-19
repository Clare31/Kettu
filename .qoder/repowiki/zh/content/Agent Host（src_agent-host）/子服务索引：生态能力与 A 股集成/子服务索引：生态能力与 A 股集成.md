# 子服务索引：生态能力与 A 股集成

<cite>
**本文档引用的文件**
- [host.ts](file://src/agent-host/host.ts)
- [storage.ts](file://src/agent-host/storage.ts)
- [start.ts](file://src/agent-host/start.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [threads/store.ts](file://src/agent-host/threads/store.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [mcp-router/router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcp-router/engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [mcp-router/transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [mcp-router/calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [mcp-router/tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [mcp-router/answers.ts](file://src/agent-host/mcp-router/answers.ts)
- [marketplace/catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [marketplace/servers.ts](file://src/agent-host/marketplace/servers.ts)
- [marketplace/skills.ts](file://src/agent-host/marketplace/skills.ts)
- [marketplace/mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [marketplace/mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [marketplace/tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [marketplace/oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [marketplace/bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [marketplace/connections.ts](file://src/agent-host/marketplace/connections.ts)
- [marketplace/own-plugins.ts](file://src/agent-host/marketplace/own-plugins.ts)
- [marketplace/plugin-conversions.ts](file://src/agent-host/marketplace/plugin-conversions.ts)
- [marketplace/mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [plugin-runtime/client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [plugin-runtime/call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [plugin-runtime/hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts)
- [plugin-runtime/views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [plugin-runtime/channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugin-runtime/network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [plugin-runtime/storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [plugin-runtime/tools.ts](file://src/agent-host/plugin-runtime/tools.ts)
- [plugin-runtime/installed.ts](file://src/agent-host/plugin-runtime/installed.ts)
- [plugins/manifest.ts](file://src/agent-host/plugins/manifest.ts)
- [plugins/service.ts](file://src/agent-host/plugins/service.ts)
- [plugins/store.ts](file://src/agent-host/plugins/store.ts)
- [plugins/convert.ts](file://src/agent-host/plugins/convert.ts)
- [plugins/mcp.ts](file://src/agent-host/plugins/mcp.ts)
- [plugins/package.ts](file://src/agent-host/plugins/package.ts)
- [plugins/icon.ts](file://src/agent-host/plugins/icon.ts)
- [plugins/theme-index.ts](file://src/agent-host/plugins/theme-index.ts)
- [artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [artifacts/tools.ts](file://src/agent-host/artifacts/tools.ts)
- [artifacts/content.ts](file://src/agent-host/artifacts/content.ts)
- [artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [artifacts/types/registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [artifacts/positions.ts](file://src/agent-host/artifacts/positions.ts)
- [artifacts/project-files.ts](file://src/agent-host/artifacts/project-files.ts)
- [artifacts/writers.ts](file://src/agent-host/artifacts/writers.ts)
- [artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [artifacts/runtime/db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [artifacts/runtime/files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [bots/manager.ts](file://src/agent-host/bots/manager.ts)
- [bots/tools.ts](file://src/agent-host/bots/tools.ts)
- [bots/delivery.ts](file://src/agent-host/bots/delivery.ts)
- [bots/webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [bots/channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [bots/storage.ts](file://src/agent-host/bots/storage.ts)
- [bots/export.ts](file://src/agent-host/bots/export.ts)
- [workflow/engine.ts](file://src/agent-host/workflow/engine.ts)
- [workflow/model.ts](file://src/agent-host/workflow/model.ts)
- [workflow/graph.ts](file://src/agent-host/workflow/graph.ts)
- [workflow/tools.ts](file://src/agent-host/workflow/tools.ts)
- [workflow/completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [workflow/library.ts](file://src/agent-host/workflow/library.ts)
- [workflow/suggestions.ts](file://src/agent-host/workflow/suggestions.ts)
- [workflow/picks.ts](file://src/agent-host/workflow/picks.ts)
- [workflow/host-agents.ts](file://src/agent-host/workflow/host-agents.ts)
- [routines/manager.ts](file://src/agent-host/routines/manager.ts)
- [routines/scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [routines/scope.ts](file://src/agent-host/routines/scope.ts)
- [routines/tools.ts](file://src/agent-host/routines/tools.ts)
- [routines/hooks.ts](file://src/agent-host/routines/hooks.ts)
- [usage/service.ts](file://src/agent-host/usage/service.ts)
- [usage/store.ts](file://src/agent-host/usage/store.ts)
- [usage/worker.ts](file://src/agent-host/usage/worker.ts)
- [usage/readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [usage/readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [usage/readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [usage/readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [usage/manager.ts](file://src/agent-host/usage/manager.ts)
- [usage/db.ts](file://src/agent-host/usage/db.ts)
- [usage/model.ts](file://src/agent-host/usage/model.ts)
- [usage/prices.json](file://src/agent-host/usage/prices.json)
- [memory/service.ts](file://src/agent-host/memory/service.ts)
- [memory/tools.ts](file://src/agent-host/memory/tools.ts)
- [memory/entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [memory/index-text.ts](file://src/agent-host/memory/index-text.ts)
- [memory/secrets.ts](file://src/agent-host/memory/secrets.ts)
- [memory/claude-import.ts](file://src/agent-host/memory/claude-import.ts)
- [auto-compact/config-files.ts](file://src/agent-host/auto-compact/config-files.ts)
- [auto-compact/settings.ts](file://src/agent-host/auto-compact/settings.ts)
- [auto-compact/targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
- [ashare/context.ts](file://src/agent-host/ashare/context.ts)
- [ashare/tools.ts](file://src/agent-host/ashare/tools.ts)
- [ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [ashare/prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [shared/agent-host.ts](file://src/shared/agent-host.ts)
- [shared/host-control.ts](file://src/shared/host-control.ts)
- [shared/plugin-host.ts](file://src/shared/plugin-host.ts)
- [shared/plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [shared/plugins.ts](file://src/shared/plugins.ts)
- [shared/marketplace.ts](file://src/shared/marketplace.ts)
- [shared/mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [shared/routines.ts](file://src/shared/routines.ts)
- [shared/workflow.ts](file://src/shared/workflow.ts)
- [shared/memory.ts](file://src/shared/memory.ts)
- [main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [renderer/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
</cite>

## 目录
1. [本章定位与阅读方式](#本章定位与阅读方式)
2. [子服务全景](#子服务全景)
3. [装配机制：host.ts、线程数据库与 storage.ts](#装配机制hostts线程数据库与-storagets)
4. [生态与自动化子服务](#生态与自动化子服务)
   - [MCP Router](#mcp-router项目级与外部-mcp)
   - [Marketplace](#marketplace)
   - [插件运行时与-plugins-清单](#插件运行时与-plugins-清单)
   - [Artifacts](#artifacts)
   - [Bots](#bots)
   - [Workflow](#workflow)
   - [Routines](#routines)
   - [Usage](#usage)
   - [Memory-与上下文](#memory-与上下文)
5. [A 股 Agent 集成](#a-股-agent-集成)
6. [子服务协作与依赖](#子服务协作与依赖)
7. [常见问题与排查入口](#常见问题与排查入口)
8. [结论](#结论)

## 本章定位与阅读方式

本章是 Agent Host 子服务的**索引页**，不是功能实现说明。它回答四个问题：Agent Host 内有哪些能力域、每个能力域由哪些目录和文件承载、它们通过 `host.ts` 的哪些对象与方法族进入宿主、以及进一步阅读应前往哪一篇功能技术设计专章。

为避免边界混淆，本章按职责拆为两个子章节：

1. **生态与自动化子服务**：MCP Router、Marketplace、插件运行时与 `plugins/` 清单、Artifacts、Bots、Workflow、Routines、Usage、Memory 与上下文。它们主要运行在 Agent Host 进程内，围绕“扩展能力、自动化、记录与上下文”协作。
2. **A 股 Agent 集成**：`ashare/` 下的上下文、工具、快照、记忆与提示模块，以及与主进程、渲染进程共享的股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等本地文件。它涉及跨进程文件仓库与免责声明，必须独立成篇。

“Host 入口方法族”在本文中指两类入口：一类是 `host.ts` 中 `handlers()` 注册的 RPC 方法名（例如 `market.catalog`、`mcp.status`），另一类是宿主直接持有的服务对象及其公开方法（例如 `BotManager`、`TaskEngine`、`MemoryService`）。表中的“关键目录”只列代表文件，完整目录以仓库结构为准。

本章只做索引与边界说明；每个子服务的算法、数据结构、错误处理与性能取舍，由对应的功能技术设计专章承担。A 股相关的研究摘要、研究论点与交易预案均来自本地文件，研究输出不构成投资建议。

## 子服务全景

Agent Host 的子服务并不是彼此独立的微服务，而是由同一个 `AgentHost` 实例装配、共享持久化设施、共享端口与事件总线的模块集合。下图给出本章覆盖的能力域与外部边界。

```mermaid
graph TB
    subgraph HOST["宿主进程 Agent Host"]
        AgentHost["AgentHost（host.ts）"]
        Hub["PortHub 与 handlers()"]
        Threads[("线程数据库 ThreadStore")]
        Store[("storage.ts 本地 JSON")]
        subgraph ECO["生态与自动化子服务"]
            MCP["MCP Router"]
            Market["Marketplace"]
            Plugin["插件运行时与 plugins/ 清单"]
            Artifacts["Artifacts"]
            Bots["Bots"]
            Workflow["Workflow"]
            Routines["Routines"]
            Usage["Usage"]
            Memory["Memory 与上下文"]
        end
        subgraph ASHARE["A 股 Agent 集成"]
            Ashare["上下文、工具、快照、记忆、提示"]
        end
    end
    subgraph OUTSIDE["其他进程与本地文件"]
        Main["主进程与渲染进程"]
        Files[("工作区根目录 / 用户数据目录")]
    end
    AgentHost --> Hub
    Hub --> MCP
    Hub --> Market
    Hub --> Plugin
    Hub --> Artifacts
    Hub --> Bots
    Hub --> Workflow
    Hub --> Routines
    Hub --> Usage
    Hub --> Memory
    Hub --> Ashare
    Artifacts --> Threads
    Bots --> Threads
    Workflow --> Threads
    Routines --> Threads
    Usage --> Store
    Memory --> Store
    Plugin --> Store
    Market --> Store
    MCP --> Store
    AgentHost --> Store
    Ashare --> Files
    Main --> Files
```

**图表来源**
- [host.ts:567-680](file://src/agent-host/host.ts#L567-L680)
- [host.ts:3190-3192](file://src/agent-host/host.ts#L3190-L3192)
- [storage.ts:1-10](file://src/agent-host/storage.ts#L1-L10)

从边界上看，生态与自动化子服务主要解决“如何扩展、如何自动运行、如何记录与回放”；A 股 Agent 集成主要解决“如何把本地股票研究材料组织进模型上下文，并把模型工具调用落到本地文件与主进程动作”。两者共享会话与线程数据，但持久化职责不同，阅读时不应把 A 股文件仓库误认为 Marketplace 或插件生态的一部分。

## 装配机制：host.ts、线程数据库与 storage.ts

### 一个宿主、多个服务对象

`start.ts` 负责在实用进程或 Node.js 环境下启动宿主，真正的装配发生在 `AgentHost` 构造函数中。`host.ts` 顶部注释明确说明：宿主把状态、Agent、会话、Git 与端口装配在一起，`start.ts` 运行它，测试则用假的启动器、Shell 与 Git 在进程内运行它。

宿主按能力域依次构造服务对象。以下仅为装配顺序的代表位置：

- 插件基础能力：`pluginStorage`、`pluginHost`、`pluginTools`、`pluginHooks`、`pluginChannels`、`pluginViews` 在宿主构造前段创建。
- 工具型能力：`routineTools`、`botTools` 依赖会话与机器人管理器后创建。
- Marketplace 与 MCP：`marketCatalog`、`marketConnections`、`mcpCalls`、`mcpAnswers`、`mcpRouter` 在宿主中段创建。
- 内容与记忆：`ownPlugins`、`marketBundles`、`marketSkills`、`artifacts`、`memory`、`workflowLibrary`、`plugins`、`artifactService` 在内容相关区段创建。
- 使用量与统计：`UsageStore` 与 `UsageManager` 在统计区段创建。
- 自动化：`routines`、`bots`、`webhookConnector`、`tasks`、`workflowSuggestions` 在自动化区段创建。
- 端口：`hub = new PortHub({ handlers: this.handlers() })` 把所有 RPC 方法挂到端口上。

```mermaid
sequenceDiagram
    participant Start as "start.ts"
    participant Host as "AgentHost（host.ts）"
    participant Services as "各子服务实例"
    participant Hub as "PortHub"
    participant Client as "主进程 / 渲染进程"
    Start->>Host: 启动宿主
    Host->>Services: 依次 new 服务并注入路径、日志与依赖
    Host->>Hub: new PortHub({ handlers: this.handlers() })
    Client->>Hub: 调用 mcp.*、market.*、artifact* 等方法
    Hub->>Host: 执行 handlers() 中的处理函数
    Host->>Services: 调用服务实例方法
    Services-->>Host: 返回结果或事件
    Host-->>Client: 返回值或通过 hub.send 推送事件
```

**图表来源**
- [host.ts:1-6](file://src/agent-host/host.ts#L1-L6)
- [host.ts:812-975](file://src/agent-host/host.ts#L812-L975)
- [host.ts:1322-1360](file://src/agent-host/host.ts#L1322-L1360)
- [host.ts:1527-1700](file://src/agent-host/host.ts#L1527-L1700)
- [host.ts:2730-3140](file://src/agent-host/host.ts#L2730-L3140)
- [host.ts:3190-3192](file://src/agent-host/host.ts#L3190-L3192)
- [host.ts:6462-6692](file://src/agent-host/host.ts#L6462-L6692)

### handlers() 是子服务的统一入口表

`handlers()` 返回一个字符串到处理函数的映射，是子服务进入宿主的主入口。已能直接观察到的入口族包括：

- `mcp.*`：MCP 状态、重试、外部令牌轮换。
- `market.*`：目录、搜索、密钥状态、MCP 发现与导入、MCP 配置托管、连接与登录、技能、插件列表、Bundle、转换等。
- 会话与任务：`sessions.*` 中的任务停止、任务输出、任务日志、请求列表、股票记忆与摘要等方法，把 Workflow、Routines、A 股能力接入会话。
- 结果回填：`mcpInstallResult`、`mcpBackupKeyResult`、`botChannelSecretResult`、`botWebhookSecretResult`、`pluginSecretResult`、`ashareResult` 等回调，把主进程或渲染进程的异步结果送回对应子服务。
- Artifacts：`artifactContent`、`artifactRuntime`、`artifactRuntimeCancel`、`artifactList`、`artifactExport`、`artifactImport` 等方法构成内容、运行时、导入导出的入口。

这种设计的直接后果是：子服务不直接接触端口协议，而是由 `host.ts` 做参数校验、鉴权上下文与事件转发。阅读某个子服务时，应先在其目录内找到服务对象，再回到 `host.ts` 搜索该对象名与方法名，即可定位完整调用链。

**章节来源**
- [host.ts:6462-6692](file://src/agent-host/host.ts#L6462-L6692)
- [host.ts:4290-4310](file://src/agent-host/host.ts#L4290-L4310)
- [host.ts:5509-5560](file://src/agent-host/host.ts#L5509-L5560)
- [host.ts:5638-5850](file://src/agent-host/host.ts#L5638-L5850)
- [rpc.ts](file://src/agent-host/rpc.ts)

### 共享线程数据库

宿主持有 `ThreadStore`，其注释说明：每个会话的线程按页读取，并运行在独立 Worker 中。Artifacts 的存储注释进一步说明：每个项目的 Artifacts 保存在线程数据库与数据目录中。Bots、Workflow、Routines 通过会话层与任务层使用同一套线程数据，因此它们看到的是同一个会话历史，而不是各自复制一份。

需要区分两种持久化：

1. **线程数据库**：面向会话、消息、条目、任务与 Artifacts 等“线程级”数据，由 `ThreadStore` 及其 Worker 负责分页读取与写入。
2. **本地 JSON 文件**：面向宿主级设置、市场状态、机器人投递、例程定义、记忆设置等“配置与事实”数据，由 `storage.ts` 负责版本迁移、原子写入与防抖。

Usage 是例外：它拥有自己的 `UsageStore`、Worker 与数据库，不占用线程数据库；A 股记忆则以本地 JSON/Markdown 文件为主，线程数据库中保存的是会话侧的股票记忆引用与修订信息。

**章节来源**
- [host.ts:620-626](file://src/agent-host/host.ts#L620-L626)
- [host.ts:632-636](file://src/agent-host/host.ts#L632-L636)
- [threads/store.ts](file://src/agent-host/threads/store.ts)
- [usage/store.ts](file://src/agent-host/usage/store.ts)

### 共享 storage.ts

`storage.ts` 的定位是“宿主的 JSON 文件：带版本、加载时迁移、原子且防抖地写入”。它提供 `migrate` 等纯函数，把版本 `n` 的数据升级到 `n + 1`，并在版本高于当前版本、缺少迁移步骤或文件不是对象时返回明确结果。写入侧还带有可重试错误集合与写入观察者，用于磁盘满、权限与占用等异常的处理。

各子服务通常只拿到 `userDataPath` 与日志函数，然后把文件位置交给 `storage.ts` 中的 `JsonFile` 抽象。例如 MCP 调用记录使用用户数据目录下的 `state/mcp-calls`，MCP 问答使用 `answersFile`，例程与机器人投递则通过共享的存储类型与迁移表读写。

**章节来源**
- [storage.ts:1-10](file://src/agent-host/storage.ts#L1-L10)
- [storage.ts:63-85](file://src/agent-host/storage.ts#L63-L85)
- [storage.ts:100-120](file://src/agent-host/storage.ts#L100-L120)
- [host.ts:1340-1343](file://src/agent-host/host.ts#L1340-L1343)
- [host.ts:134-142](file://src/agent-host/host.ts#L134-L142)

## 生态与自动化子服务

本子章节覆盖九个能力域。总表先给出职责、Host 入口方法族、关键目录与下游文档；随后各小节只说明边界与协作关系，不展开实现细节。

| 子服务 | 职责 | Host 入口方法族 | 关键目录与代表文件 | 下游文档 |
|---|---|---|---|---|
| MCP Router | 统一路由项目级 MCP、市场 MCP 与外部 MCP；管理实例生命周期、传输、调用记录、工具变化与问答 | `mcp.status`、`mcp.retry`、`mcp.rotateExternalToken`、`market.mcpInstances`、`market.mcpCalls`、`market.mcpToolChanges`、`market.acceptMcpTools`、`market.mcpStop` | `mcp-router/`：`router.ts`、`engine.ts`、`transports.ts`、`calls.ts`、`tool-changes.ts`、`answers.ts`；`project-mcp.ts`、`external-mcp-token.ts` | [MCP Router 功能技术设计](./subservice-mcp-router.md) |
| Marketplace | 市场目录、服务器定义、技能、MCP 发现与导入、外部 MCP 配置托管、OAuth、Bundle、连接与自有插件 | `market.catalog`、`market.search`、`market.discoverMcp`、`market.importMcp`、`market.addMcp`、`market.connect`、`market.skills`、`market.addSkill`、`market.ownPlugins`、`market.bundle*` | `marketplace/`：`catalog.ts`、`servers.ts`、`skills.ts`、`mcp-discovery.ts`、`mcp-terminal.ts`、`tarball.ts`、`oauth.ts`、`bundles.ts`、`connections.ts`、`own-plugins.ts`、`plugin-conversions.ts`、`mcp-tools.ts` | [Marketplace 功能技术设计](./subservice-marketplace.md) |
| 插件运行时与 `plugins/` 清单 | 宿主侧插件适配：连接插件宿主、调用、API、钩子、视图、通道、网络、存储、工具与安装态；校验与登记插件清单 | `connectPluginHost`、`pluginSecretResult`，以及宿主持有的 `pluginHost`、`pluginTools`、`pluginHooks`、`pluginViews`、`pluginChannels`、`pluginStorage` | `plugin-runtime/`：`client.ts`、`call.ts`、`functions.ts`、`hooks.ts`、`views.ts`、`channels.ts`、`network.ts`、`storage.ts`、`tools.ts`、`installed.ts`；`plugins/`：`manifest.ts`、`service.ts`、`store.ts`、`convert.ts`、`mcp.ts`、`package.ts`、`icon.ts`、`theme-index.ts` | [插件运行时功能技术设计](./subservice-plugin-runtime.md) |
| Artifacts | 以 `kettu` MCP 服务与页面运行时承载 Artifacts；线程数据库与数据目录双存储；页面权限、内容读写、类型注册、导入导出 | `artifactService`、`artifacts`、`artifactContent`、`artifactRuntime`、`artifactRuntimeCancel`、`artifactList`、`artifactExport`、`artifactImport` | `artifacts/`：`service.ts`、`store.ts`、`tools.ts`、`content.ts`、`runtime/dispatcher.ts`、`runtime/consent.ts`、`types/registry.ts`、`positions.ts`、`project-files.ts`、`writers.ts`、`import.ts`、`runtime/db-capability.ts`、`runtime/files-capability.ts` | [Artifacts 功能技术设计](./subservice-artifacts.md) |
| Bots | 机器人生命周期、面向 Agent 的机器人工具、投递、Webhook、渠道管理、机器人存储与导出 | 宿主持有的 `bots`、`botTools`、`webhookConnector`；`botChannelSecretResult`、`botWebhookSecretResult`；会话侧机器人工作重试 | `bots/`：`manager.ts`、`tools.ts`、`delivery.ts`、`webhooks.ts`、`channels/manager.ts`、`storage.ts`、`export.ts` | [Bots 功能技术设计](./subservice-bots.md) |
| Workflow | 工作流任务引擎、模型与图校验、面向 Agent 的工作流工具、完成报告、工作流库、建议卡片与选型 | 宿主持有的 `tasks`、`workflowLibrary`、`workflowSuggestions`；`sessions.requests` 合并建议；会话任务方法 | `workflow/`：`engine.ts`、`model.ts`、`graph.ts`、`tools.ts`、`completion-report.ts`、`library.ts`、`suggestions.ts`、`picks.ts`、`host-agents.ts` | [Workflow 功能技术设计](./subservice-workflow.md) |
| Routines | 保存例程、按时调度、读取作用域、例程工具、例程会话钩子 | 宿主持有的 `routines`、`routineTools`；例程会话钩子与等待常量 | `routines/`：`manager.ts`、`scheduler.ts`、`scope.ts`、`tools.ts`、`hooks.ts` | [Routines 功能技术设计](./subservice-routines.md) |
| Usage | 用量采集、归一化、持久化、定价、Worker 计算与多代理日志读取 | 宿主持有的 `usage`；`sessions.usages`；限额与计划提示 | `usage/`：`service.ts`、`store.ts`、`worker.ts`、`readers/index.ts`、`readers/claude.ts`、`readers/codex.ts`、`readers/antigravity.ts`、`manager.ts`、`db.ts`、`model.ts`、`prices.json`；`vendor-usage/` 存放厂商用量归一化数据 | [Usage 功能技术设计](./subservice-usage.md) |
| Memory 与上下文 | 用户与项目记忆、记忆工具、入口文件、索引文本、密钥过滤、Claude 记忆导入、自动压缩设置、提示缓存 | 宿主持有的 `memory`；`agents.autoCompact`、`agents.setAutoCompact`；提示缓存 TTL | `memory/`：`service.ts`、`tools.ts`、`entry-file.ts`、`index-text.ts`、`secrets.ts`、`claude-import.ts`；`auto-compact/`：`config-files.ts`、`settings.ts`、`targets.ts`；`prompt-cache.ts` | [Memory 与上下文功能技术设计](./subservice-memory.md) |

### MCP Router（项目级与外部 MCP）

MCP Router 是 MCP 能力的**运行层**。它把三个来源统一到一个路由器：项目自有 MCP（由 `project-mcp.ts` 与项目设置协同）、Marketplace 安装的 MCP（由 `marketplace/` 提供定义与密钥）、以及 `kettu` 暴露给外部的 MCP（由 `external-mcp-token.ts` 管理令牌）。统一之后，会话中的 Agent 不需要区分服务器来源，只需要按工具名调用。

边界上，MCP Router 不负责市场下载、OAuth 登录或配置导入，这些属于 Marketplace；它也不负责界面展示，界面通过 `market.mcpInsight`、`market.mcpInstances`、`market.mcpCalls`、`market.mcpLogs` 等方法读取路由结果。工具列表发生变化时，`tool-changes.ts` 记录变化并由用户确认；调用记录由 `calls.ts` 落到本地，便于排查“工具是否存在、是否被允许、最近一次调用发生了什么”。

```mermaid
flowchart LR
    Session["会话中的 Agent"] --> Router["router.ts 统一路由"]
    Router --> Engine["engine.ts 实例生命周期"]
    Engine --> Transport["transports.ts 传输"]
    Transport --> Servers["项目级 / 市场 / 外部 MCP 服务"]
    Router --> Calls["calls.ts 调用记录"]
    Router --> Changes["tool-changes.ts 工具变化"]
    Changes --> Accept["用户确认后接受工具清单"]
```

**图表来源**
- [mcp-router/router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcp-router/engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [mcp-router/transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [mcp-router/calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [mcp-router/tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [host.ts:1340-1360](file://src/agent-host/host.ts#L1340-L1360)

**章节来源**
- [mcp-router/router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcp-router/engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [mcp-router/transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [mcp-router/calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [mcp-router/tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [mcp-router/answers.ts](file://src/agent-host/mcp-router/answers.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [host.ts:6520-6688](file://src/agent-host/host.ts#L6520-L6688)

### Marketplace

Marketplace 是 MCP、技能与插件的**发现与获取层**。它把“远端目录”和“本地已有配置”拆成不同模块：`catalog.ts` 负责市场目录，`servers.ts` 负责服务器定义与输入，`skills.ts` 负责技能目录与安装，`mcp-discovery.ts` 负责发现本机已有的 MCP 配置并形成可导入条目，`mcp-terminal.ts` 负责外部 MCP 配置的落点、漂移检测、备份与恢复，`tarball.ts` 负责压缩包形式的 Bundle，`oauth.ts` 负责登录流程，`bundles.ts`、`connections.ts`、`own-plugins.ts`、`plugin-conversions.ts` 分别处理 Bundle、连接状态、自有插件与插件转换。

MCP 服务器输入值只保存在内存中的 `marketKeys`，项目自有服务器的输入也只保存在内存中，并在每次附加时重新读取文件。这是 Marketplace 与 MCP Router 的明确分工：Marketplace 决定“装什么、值是什么”，Router 决定“怎么启动、怎么调用”。

Host 入口集中在 `market.*`：目录与搜索、密钥状态、发现与忽略、导入、MCP 配置托管、预览与添加、检查、连接、打开登录、检测登录完成、取消与断开连接、技能列表与仓库、技能添加与文件、技能重载与本地预览、外部技能导入、Bundle 准备、提交与取消、自有插件。具体参数与返回结构由 Marketplace 专章说明。

**章节来源**
- [marketplace/catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [marketplace/servers.ts](file://src/agent-host/marketplace/servers.ts)
- [marketplace/skills.ts](file://src/agent-host/marketplace/skills.ts)
- [marketplace/mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [marketplace/mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [marketplace/tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [marketplace/oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [marketplace/bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [marketplace/connections.ts](file://src/agent-host/marketplace/connections.ts)
- [marketplace/own-plugins.ts](file://src/agent-host/marketplace/own-plugins.ts)
- [marketplace/plugin-conversions.ts](file://src/agent-host/marketplace/plugin-conversions.ts)
- [marketplace/mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [host.ts:6517-6692](file://src/agent-host/host.ts#L6517-L6692)
- [host.ts:676-680](file://src/agent-host/host.ts#L676-L680)

### 插件运行时与 plugins/ 清单

插件能力分为两半：`plugin-runtime/` 是宿主侧适配层，`plugins/` 是插件清单与安装态。插件代码本身运行在独立的插件宿主中，宿主通过端口通道与它通信；`plugin-runtime/client.ts` 负责连接与生命周期，`call.ts` 负责请求与应答，`functions.ts` 定义可暴露给插件的 API，`hooks.ts` 管理钩子，`views.ts` 管理声明式视图，`channels.ts` 管理通道事件，`network.ts` 管理网络访问策略，`storage.ts` 管理插件级持久化，`tools.ts` 负责把插件工具并入会话工具面。

`plugins/` 侧负责“清单与包”：`manifest.ts` 校验插件清单，`service.ts` 提供插件服务，`store.ts` 保存已安装插件，`convert.ts` 负责格式转换，`mcp.ts` 处理插件声明的 MCP，`package.ts` 处理包结构，`icon.ts` 与 `theme-index.ts` 管理图标与主题索引。插件清单是安全与兼容性的第一道边界：没有通过清单校验的包不会进入运行时。

```mermaid
sequenceDiagram
    participant Host as "AgentHost"
    participant Client as "PluginHostClient"
    participant Port as "AgentToPluginHost 端口"
    participant PH as "插件宿主"
    participant Store as "PluginStorage"
    Host->>Client: 创建并连接
    Client->>Port: connectPluginHost 注入通道
    Port->>PH: 转发视图、钩子、通道、网络与存储请求
    PH-->>Port: 返回结果
    Port-->>Client: 回调宿主
    Client->>Store: 读写插件级数据
```

**图表来源**
- [host.ts:812-975](file://src/agent-host/host.ts#L812-L975)
- [host.ts:6120-6124](file://src/agent-host/host.ts#L6120-L6124)
- [plugin-runtime/client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [plugin-runtime/storage.ts](file://src/agent-host/plugin-runtime/storage.ts)

**章节来源**
- [host.ts:812-975](file://src/agent-host/host.ts#L812-L975)
- [host.ts:6120-6124](file://src/agent-host/host.ts#L6120-L6124)
- [host.ts:5553-5556](file://src/agent-host/host.ts#L5553-L5556)
- [plugin-runtime/client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [plugin-runtime/call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [plugin-runtime/hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts)
- [plugin-runtime/views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [plugin-runtime/channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugin-runtime/network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [plugin-runtime/storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [plugin-runtime/tools.ts](file://src/agent-host/plugin-runtime/tools.ts)
- [plugin-runtime/installed.ts](file://src/agent-host/plugin-runtime/installed.ts)
- [plugins/manifest.ts](file://src/agent-host/plugins/manifest.ts)
- [plugins/service.ts](file://src/agent-host/plugins/service.ts)
- [plugins/store.ts](file://src/agent-host/plugins/store.ts)
- [plugins/convert.ts](file://src/agent-host/plugins/convert.ts)
- [plugins/mcp.ts](file://src/agent-host/plugins/mcp.ts)
- [plugins/package.ts](file://src/agent-host/plugins/package.ts)
- [plugins/icon.ts](file://src/agent-host/plugins/icon.ts)
- [plugins/theme-index.ts](file://src/agent-host/plugins/theme-index.ts)

### Artifacts

Artifacts 是“可运行的内容单元”。`service.ts` 把它包装成 `kettu` MCP 服务，使会话中的 Agent 可以通过工具创建、读取、修改与导出 Artifacts；`store.ts` 负责线程数据库与数据目录的双存储；`tools.ts` 定义工具面；`content.ts` 负责内容读写；`runtime/dispatcher.ts` 处理页面运行时的请求分派；`runtime/consent.ts` 记录用户对页面能力的授权；`types/registry.ts` 注册内容类型、格式与导出能力。

外围模块按职责拆分：`positions.ts` 记录设备位置，`project-files.ts` 处理项目文件映射，`writers.ts` 与 `import.ts` 处理导入导出，`runtime/db-capability.ts` 与 `runtime/files-capability.ts` 提供页面可用的数据库与文件能力。这样拆分的目的是让“内容模型”“页面运行时”“类型与导出”彼此独立，新增一种 Artifact 类型时不需要改动 MCP 服务或页面运行时。

Host 入口既包含服务对象（`artifactService`、`artifacts`），也包含结果型 RPC（`artifactContent`、`artifactList`、`artifactExport`、`artifactImport`）和运行时 RPC（`artifactRuntime`、`artifactRuntimeCancel`）。`mcp.retry` 会重新启动 Artifacts 服务并同步外部 MCP，说明 Artifacts 服务本身也是 MCP 拓扑的一部分。

**章节来源**
- [artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [artifacts/tools.ts](file://src/agent-host/artifacts/tools.ts)
- [artifacts/content.ts](file://src/agent-host/artifacts/content.ts)
- [artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [artifacts/types/registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [artifacts/positions.ts](file://src/agent-host/artifacts/positions.ts)
- [artifacts/project-files.ts](file://src/agent-host/artifacts/project-files.ts)
- [artifacts/writers.ts](file://src/agent-host/artifacts/writers.ts)
- [artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [artifacts/runtime/db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [artifacts/runtime/files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [host.ts:624-632](file://src/agent-host/host.ts#L624-L632)
- [host.ts:5638-5850](file://src/agent-host/host.ts#L5638-L5850)
- [host.ts:6693-6702](file://src/agent-host/host.ts#L6693-L6702)

### Bots

Bots 把“会话”变成可被外部渠道持续驱动的机器人。`bots/manager.ts` 管理机器人生命周期与会话绑定，`bots/tools.ts` 暴露机器人工具，`bots/delivery.ts` 负责投递状态与重试，`bots/webhooks.ts` 管理 Webhook 与宿主标识，`bots/channels/manager.ts` 管理渠道连接，`bots/storage.ts` 保存机器人事实，`bots/export.ts` 负责导出。

Bots 与会话层耦合较深：会话携带机器人元数据，机器人工作会话的重试需要先“重新武装”机器人，再调用会话重试；如果启动失败，则回滚机器人状态。Host 入口因此分成三类：宿主对象（`bots`、`botTools`、`webhookConnector`）、密钥回填（`botChannelSecretResult`、`botWebhookSecretResult`）以及会话侧的机器人工作方法。

边界上，渠道协议细节属于 `bots/channels/`，投递只负责“把已生成的内容送出去并记录结果”，不负责生成内容；生成内容仍然由会话中的 Agent 完成。

**章节来源**
- [bots/manager.ts](file://src/agent-host/bots/manager.ts)
- [bots/tools.ts](file://src/agent-host/bots/tools.ts)
- [bots/delivery.ts](file://src/agent-host/bots/delivery.ts)
- [bots/webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [bots/channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [bots/storage.ts](file://src/agent-host/bots/storage.ts)
- [bots/export.ts](file://src/agent-host/bots/export.ts)
- [host.ts:2781-3010](file://src/agent-host/host.ts#L2781-L3010)
- [host.ts:5509-5550](file://src/agent-host/host.ts#L5509-L5550)

### Workflow

Workflow 是“把任务拆成图并驱动多个会话”的编排层。`workflow/engine.ts` 执行任务，`workflow/model.ts` 定义工作流模型，`workflow/graph.ts` 负责图结构与校验，`workflow/tools.ts` 提供面向 Agent 的工作流工具，`workflow/completion-report.ts` 生成完成报告，`workflow/library.ts` 保存工作流库，`workflow/suggestions.ts` 产生会话中的建议卡片，`workflow/picks.ts` 与 `workflow/host-agents.ts` 处理步骤选型与宿主 Agent 映射。

Host 入口包括宿主对象 `tasks`、`workflowLibrary`、`workflowSuggestions`，以及会话方法 `sessions.stopTask`、`sessions.taskOutput`、`sessions.taskLog` 等。`sessions.requests` 会把 `workflowSuggestions.waitingFor(sessionId)` 的结果合并进请求列表，因此建议卡片与权限请求、问答请求共享同一个会话请求面。

边界上，Workflow 不直接运行模型回合，而是通过会话与任务钩子驱动 Agent；它也不负责机器人投递或例程调度，这两者分别由 Bots 与 Routines 负责。

**章节来源**
- [workflow/engine.ts](file://src/agent-host/workflow/engine.ts)
- [workflow/model.ts](file://src/agent-host/workflow/model.ts)
- [workflow/graph.ts](file://src/agent-host/workflow/graph.ts)
- [workflow/tools.ts](file://src/agent-host/workflow/tools.ts)
- [workflow/completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [workflow/library.ts](file://src/agent-host/workflow/library.ts)
- [workflow/suggestions.ts](file://src/agent-host/workflow/suggestions.ts)
- [workflow/picks.ts](file://src/agent-host/workflow/picks.ts)
- [workflow/host-agents.ts](file://src/agent-host/workflow/host-agents.ts)
- [host.ts:288-310](file://src/agent-host/host.ts#L288-L310)
- [host.ts:3045-3140](file://src/agent-host/host.ts#L3045-L3140)
- [host.ts:6728-6732](file://src/agent-host/host.ts#L6728-L6732)

### Routines

Routines 是“按时间或条件重复运行”的自动化层。`routines/manager.ts` 管理例程生命周期与会话，`routines/scheduler.ts` 提供时钟与调度，`routines/scope.ts` 定义读写作用域与路径限制，`routines/tools.ts` 提供例程工具，`routines/hooks.ts` 把例程会话钩子接入会话层。

例程定义使用共享的 `Routine` 类型与限制常量，并存储在 `storage.ts` 管理的版本化 JSON 文件中；例程运行在会话列表中归入例程而不是项目。Host 入口是宿主对象 `routines`、`routineTools` 以及例程会话钩子；`ROUTINE_WAIT_MS` 等等待常量决定工具调用与运行之间的时序。

边界上，Routines 负责“何时运行、以什么范围运行”，不负责具体任务编排；任务可以由 Workflow 或普通会话完成。

**章节来源**
- [routines/manager.ts](file://src/agent-host/routines/manager.ts)
- [routines/scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [routines/scope.ts](file://src/agent-host/routines/scope.ts)
- [routines/tools.ts](file://src/agent-host/routines/tools.ts)
- [routines/hooks.ts](file://src/agent-host/routines/hooks.ts)
- [host.ts:193-194](file://src/agent-host/host.ts#L193-L194)
- [host.ts:2730-2780](file://src/agent-host/host.ts#L2730-L2780)

### Usage

Usage 是“用量与成本的事实层”。`usage/service.ts` 提供聚合服务，`usage/store.ts` 与 `usage/worker.ts` 负责持久化与后台计算，`usage/readers/` 按代理读取日志，`usage/manager.ts` 管理采集生命周期，`usage/db.ts`、`usage/model.ts`、`prices.json` 提供数据库结构、模型与价格。`vendor-usage/` 目录存放厂商原生用量归一化数据。

Usage 使用独立的 Worker 与数据库，不与线程数据库混用；它通过 `sessions.usages` 等服务端方法把会话用量暴露给界面，并通过限额与计划提示参与会话。Host 入口是宿主对象 `usage` 与会话用量方法，而不是 `market.*` 之类的市场入口。

边界上，Usage 只负责“记录与计算”，不负责“阻止模型调用”；是否因限额中断由会话与计划限制层决定。

**章节来源**
- [usage/service.ts](file://src/agent-host/usage/service.ts)
- [usage/store.ts](file://src/agent-host/usage/store.ts)
- [usage/worker.ts](file://src/agent-host/usage/worker.ts)
- [usage/readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [usage/readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [usage/readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [usage/readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [usage/manager.ts](file://src/agent-host/usage/manager.ts)
- [usage/db.ts](file://src/agent-host/usage/db.ts)
- [usage/model.ts](file://src/agent-host/usage/model.ts)
- [usage/prices.json](file://src/agent-host/usage/prices.json)
- [host.ts:1955-1970](file://src/agent-host/host.ts#L1955-L1970)

### Memory 与上下文

Memory 是“跨会话保留的事实与偏好层”。`memory/service.ts` 管理用户与项目记忆，`memory/tools.ts` 提供记忆工具，`memory/entry-file.ts` 维护入口文件，`memory/index-text.ts` 生成索引文本，`memory/secrets.ts` 过滤敏感信息，`memory/claude-import.ts` 导入 Claude 记忆。自动压缩由 `auto-compact/config-files.ts`、`auto-compact/settings.ts`、`auto-compact/targets.ts` 管理配置、设置与目标；`prompt-cache.ts` 管理提示缓存与 TTL。

Host 入口是宿主对象 `memory`，以及 Agent 侧的 `agents.autoCompact`、`agents.setAutoCompact`；`claudeCacheTtl` 等读取器把缓存策略接入宿主。Memory 的存储是本地文件与用户数据目录，不存在远端记忆服务；记忆内容是否进入提示词，由会话的上下文装配与自动压缩策略共同决定。

边界上，Memory 不管理线程消息本身，线程历史由 `ThreadStore` 负责；它也不负责 A 股的股票记忆，股票记忆有独立的 `ashare/memory.ts` 与共享的 `stock-memory.ts`。

**章节来源**
- [memory/service.ts](file://src/agent-host/memory/service.ts)
- [memory/tools.ts](file://src/agent-host/memory/tools.ts)
- [memory/entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [memory/index-text.ts](file://src/agent-host/memory/index-text.ts)
- [memory/secrets.ts](file://src/agent-host/memory/secrets.ts)
- [memory/claude-import.ts](file://src/agent-host/memory/claude-import.ts)
- [auto-compact/config-files.ts](file://src/agent-host/auto-compact/config-files.ts)
- [auto-compact/settings.ts](file://src/agent-host/auto-compact/settings.ts)
- [auto-compact/targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
- [host.ts:1591-1600](file://src/agent-host/host.ts#L1591-L1600)
- [host.ts:271-272](file://src/agent-host/host.ts#L271-L272)

## A 股 Agent 集成

A 股 Agent 集成必须单独成篇，原因有三点：第一，它跨越渲染进程、主进程与 Agent Host，并通过工作区根目录或用户数据目录中的本地文件交换股票档案、交易预案、研究论点与研究摘要；第二，它包含明确的免责声明，研究输出不构成投资建议；第三，它的“事实来源”是本地文件仓库，而不是 Marketplace 目录或插件包。把它并入生态子服务会掩盖这些边界。

```mermaid
flowchart TB
    subgraph RENDERER["渲染进程"]
        UI["A 股界面与会话侧栏"]
        Stocks["stocks 状态仓库"]
    end
    subgraph SHARED["共享契约"]
        Types["股票、提及与记忆类型"]
    end
    subgraph MAIN["主进程"]
        MainStocks["股票数据与文件动作"]
    end
    subgraph AGENT["Agent Host"]
        Context["上下文装配"]
        Tools["A 股工具与结果回填"]
        Snapshot["快照"]
        Memory["股票记忆"]
        Prompt["提示与免责声明"]
    end
    Files[("工作区根目录 / 用户数据目录<br/>股票档案、交易预案、研究论点、研究摘要")]
    UI --> Stocks
    Stocks --> Types
    Types --> MainStocks
    MainStocks --> Files
    Context --> Files
    Snapshot --> Context
    Tools --> Context
    Memory --> Files
    Prompt --> Tools
    Agent --> Files
```

**图表来源**
- [ashare/context.ts](file://src/agent-host/ashare/context.ts)
- [ashare/tools.ts](file://src/agent-host/ashare/tools.ts)
- [ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [ashare/prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [main/ashare-actions.ts](file://src/main/ashare-actions.ts)

| 子模块 | 职责 | 关键文件 | Host 入口 | 下游文档 |
|---|---|---|---|---|
| 上下文装配 | 把股票档案、板块、概念、身位、会话阶段、研究摘要与大盘复盘组织为模型可用的上下文 | `ashare/context.ts` | 会话提示的上下文准备；宿主 `ashareResult` 回填工具结果 | [A 股集成专章：上下文](./subservice-ashare.md#上下文) |
| 工具层 | 定义 A 股工具清单、调用参数与结果分派 | `ashare/tools.ts` | `ashareResult`；会话工具面 | [A 股集成专章：工具](./subservice-ashare.md#工具) |
| 快照 | 提供行情、板块与概念等快照，供上下文与工具复用 | `ashare/snapshot.ts` | 由工具层调用 | [A 股集成专章：快照](./subservice-ashare.md#快照) |
| 股票记忆 | 读写股票记忆、处理修订与摘要 | `ashare/memory.ts` | `sessions.getStockMemory`、`sessions.setStockMemory`、`sessions.summarizeStock` | [A 股集成专章：记忆](./subservice-ashare.md#记忆) |
| 提示与免责声明 | 生成 A 股提示片段，并在研究输出中声明不构成投资建议 | `ashare/prompt.ts` | 会话提示装配 | [A 股集成专章：提示](./subservice-ashare.md#提示) |
| 共享契约 | 股票、提及与记忆的跨进程类型与解析 | `shared/ashare-stocks.ts`、`shared/ashare-mentions.ts`、`shared/stock-memory.ts` | 渲染进程、主进程与 Agent Host 共用 | [A 股集成专章：契约](./subservice-ashare.md#契约) |
| 主进程动作 | 读取与写入本地股票文件，提供主进程侧动作 | `main/ashare-stocks.ts`、`main/ashare-actions.ts` | 主进程 IPC 动作 | [A 股集成专章：主进程](./subservice-ashare.md#主进程) |
| 渲染进程界面 | A 股界面、会话侧栏与股票状态仓库 | `renderer/src/features/ashare/`、`renderer/src/features/sidebar/stock-*`、`renderer/stores/stocks.ts` | 渲染进程状态与界面 | [A 股集成专章：界面](./subservice-ashare.md#界面) |

### 本地文件仓库而非远端服务

股票档案、交易预案、研究论点、研究摘要均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务。Agent Host 的 `ashare/` 模块只读取这些文件并组织上下文，不把研究材料上传到任何服务；主进程负责文件动作，渲染进程负责展示与编辑，共享契约保证三端看到同一份结构。

这种跨进程文件边界意味着：读取失败、文件缺失、结构版本不一致都需要在 A 股专章中单独说明；本章只指出边界，不展开错误码与恢复策略。

**章节来源**
- [ashare/context.ts](file://src/agent-host/ashare/context.ts)
- [ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [renderer/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)

### 统一术语

A 股相关术语在本章及后续专章中统一使用以下写法，不混用英文别称：股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘。这些术语分别出现在上下文装配、工具参数、提示片段与界面文案中；具体字段语义由 A 股专章定义。

### 免责声明

A 股研究相关的摘要、论点、预案与复盘内容仅用于研究记录与信息整理，**不构成投资建议**。Agent Host 不提供交易执行、收益承诺或投资顾问服务；用户应自行判断并承担投资风险。后续 A 股专章在描述研究输出时，必须继续保留这一免责声明。

## 子服务协作与依赖

生态子服务之间的依赖方向可以概括为：Marketplace 提供“可安装项”，MCP Router 提供“运行能力”，插件运行时提供“扩展执行”，Artifacts、Bots、Workflow、Routines 消费会话与线程数据，Usage 记录副作用，Memory 提供跨会话上下文。A 股集成从共享契约与本地文件仓库读取事实，并通过工具层进入会话。

```mermaid
graph LR
    Market["Marketplace"] --> Router["MCP Router"]
    Plugins["plugins/ 清单"] --> Runtime["插件运行时"]
    Router --> Sessions["会话与 Agent"]
    Runtime --> Sessions
    Artifacts --> Threads[("线程数据库")]
    Bots --> Sessions
    Workflow --> Sessions
    Routines --> Sessions
    Usage --> Readers["用量读取器"]
    Memory --> Storage[("storage.ts")]
    PromptCache["prompt-cache.ts"] --> Memory
    AutoCompact["auto-compact/"] --> PromptCache
    Ashare["A 股模块"] --> Shared["共享契约"]
    Shared --> Main["主进程"]
    Main --> Files[("本地文件仓库")]
    Ashare --> Files
```

**图表来源**
- [host.ts:567-680](file://src/agent-host/host.ts#L567-L680)
- [host.ts:1322-1700](file://src/agent-host/host.ts#L1322-L1700)
- [storage.ts:1-10](file://src/agent-host/storage.ts#L1-L10)
- [shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [shared/stock-memory.ts](file://src/shared/stock-memory.ts)

| 共享设施 | 位置 | 主要使用方 | 作用 |
|---|---|---|---|
| ThreadStore | `threads/store.ts`，宿主字段 `threads` | Artifacts、Bots、Workflow、Routines、会话 | 按页读取会话线程，运行在独立 Worker |
| storage.ts | `storage.ts` | Marketplace、MCP、插件、Bots、Routines、Memory 设置 | 版本化、迁移、原子与防抖写入本地 JSON |
| userDataPath | 宿主选项 | 所有子服务 | 提供状态目录与文件落点 |
| PortHub | `rpc.ts`，宿主 `hub` | 所有 RPC 入口 | 方法分派与事件推送 |
| 插件端口 | `plugin-runtime/client.ts`、`shared/plugin-host.ts` | 插件运行时 | 与独立插件宿主通信 |
| 共享契约 | `shared/` 下的类型与解析文件 | 渲染进程、主进程、Agent Host | 保证跨进程结构一致 |

**章节来源**
- [host.ts:567-680](file://src/agent-host/host.ts#L567-L680)
- [host.ts:3190-3192](file://src/agent-host/host.ts#L3190-L3192)
- [storage.ts:63-85](file://src/agent-host/storage.ts#L63-L85)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [threads/store.ts](file://src/agent-host/threads/store.ts)
- [shared/plugin-host.ts](file://src/shared/plugin-host.ts)
- [shared/agent-host.ts](file://src/shared/agent-host.ts)
- [shared/host-control.ts](file://src/shared/host-control.ts)

共享契约是理解跨域协作的捷径：`shared/agent-host.ts` 与 `shared/host-control.ts` 定义宿主参数、事件与控制消息；`shared/marketplace.ts` 定义市场服务器、技能与连接；`shared/mcp-insight.ts` 定义 MCP 运行状态与工具信息；`shared/plugin-host.ts` 与 `shared/plugin-channels.ts` 定义插件宿主与通道事件；`shared/plugins.ts` 定义已安装插件；`shared/routines.ts` 与 `shared/workflow.ts` 定义例程与任务引用；`shared/memory.ts` 定义记忆来源；A 股的三个共享文件定义股票与记忆结构。阅读任一子服务时，先看它依赖哪个共享契约，就能快速判断它与其他子服务的耦合方式。

**章节来源**
- [shared/agent-host.ts](file://src/shared/agent-host.ts)
- [shared/host-control.ts](file://src/shared/host-control.ts)
- [shared/marketplace.ts](file://src/shared/marketplace.ts)
- [shared/mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [shared/plugin-host.ts](file://src/shared/plugin-host.ts)
- [shared/plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [shared/plugins.ts](file://src/shared/plugins.ts)
- [shared/routines.ts](file://src/shared/routines.ts)
- [shared/workflow.ts](file://src/shared/workflow.ts)
- [shared/memory.ts](file://src/shared/memory.ts)
- [shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [shared/stock-memory.ts](file://src/shared/stock-memory.ts)

## 常见问题与排查入口

本节只提供“先看哪里”的索引，不替代各专章的故障处理说明。

| 现象 | 优先查看 | 说明 |
|---|---|---|
| MCP 服务器存在但状态异常 | `mcp-router/router.ts`、`mcp-router/engine.ts`，`mcp.status` | 先区分“定义存在”与“实例启动成功” |
| MCP 工具列表变化后调用失败 | `mcp-router/tool-changes.ts`、`market.mcpToolChanges`、`market.acceptMcpTools` | 变化需要用户确认，未接受时旧工具可能不可用 |
| 看不到 MCP 调用记录 | `mcp-router/calls.ts`、`market.mcpCalls` | 记录落在用户数据目录的状态目录 |
| 市场导入失败或配置落点不对 | `marketplace/mcp-discovery.ts`、`marketplace/mcp-terminal.ts`、`marketplace/tarball.ts` | 区分发现、配置托管与包解析 |
| 技能安装后没有生效 | `marketplace/skills.ts`、`market.skills`、`market.reloadSkill` | 技能目录与重载入口分离 |
| 插件加载但没有界面或事件 | `plugin-runtime/client.ts`、`plugin-runtime/views.ts`、`plugin-runtime/channels.ts`、`plugins/manifest.ts` | 先确认插件宿主连接，再确认清单校验 |
| Artifact 页面请求被拒绝 | `artifacts/runtime/consent.ts`、`artifacts/runtime/dispatcher.ts` | 页面能力需要授权，运行时负责分派 |
| 机器人不回复或投递失败 | `bots/delivery.ts`、`bots/webhooks.ts`、`bots/channels/manager.ts` | 区分生成、投递与渠道连接 |
| 工作流任务卡住 | `workflow/engine.ts`、会话任务方法 | 任务输出与日志通过 `sessions.taskOutput`、`sessions.taskLog` 读取 |
| 例程没有按时运行 | `routines/scheduler.ts`、`routines/scope.ts`、`routines/manager.ts` | 先看时钟与作用域，再看会话是否启动 |
| 用量数字与预期不符 | `usage/readers/`、`usage/model.ts`、`usage/prices.json` | 读取器差异与价格表都会影响结果 |
| 记忆没有进入上下文 | `memory/service.ts`、`memory/entry-file.ts`、`prompt-cache.ts`、`auto-compact/` | 记忆内容、自动压缩与提示缓存共同决定 |
| A 股文件读取失败 | `ashare/context.ts`、`ashare/memory.ts`、`main/ashare-stocks.ts`、`main/ashare-actions.ts` | 先确认工作区根目录或用户数据目录中的文件 |

**章节来源**
- [mcp-router/router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcp-router/engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [mcp-router/calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [mcp-router/tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [marketplace/mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [marketplace/mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [marketplace/tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [marketplace/skills.ts](file://src/agent-host/marketplace/skills.ts)
- [plugin-runtime/client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [plugin-runtime/views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [plugin-runtime/channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugins/manifest.ts](file://src/agent-host/plugins/manifest.ts)
- [artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [bots/delivery.ts](file://src/agent-host/bots/delivery.ts)
- [bots/webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [bots/channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [workflow/engine.ts](file://src/agent-host/workflow/engine.ts)
- [routines/scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [routines/scope.ts](file://src/agent-host/routines/scope.ts)
- [usage/model.ts](file://src/agent-host/usage/model.ts)
- [usage/prices.json](file://src/agent-host/usage/prices.json)
- [memory/service.ts](file://src/agent-host/memory/service.ts)
- [memory/entry-file.ts](file://src/agent-host/memory/entry-file.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
- [ashare/context.ts](file://src/agent-host/ashare/context.ts)
- [ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [main/ashare-actions.ts](file://src/main/ashare-actions.ts)

## 结论

Agent Host 的子服务由 `host.ts` 统一装配，通过 `handlers()` 暴露方法族，通过 `PortHub` 与外部通信，通过线程数据库与 `storage.ts` 共享持久化。生态与自动化子服务解决扩展、编排、投递、统计与上下文问题；A 股 Agent 集成解决本地股票研究材料与跨进程文件仓库问题，并承载免责声明。

阅读建议如下：

1. 先读本章总表，确定目标子服务与其关键目录。
2. 在 `host.ts` 搜索服务对象名或入口方法名，确认装配位置与依赖。
3. 再进入对应功能技术设计专章，阅读其数据结构、状态机、错误处理与性能取舍。
4. 涉及 A 股时，始终以本地 JSON/Markdown 文件为事实来源，并保留“不构成投资建议”的声明。

本章仅作索引与边界说明；细节分别由各功能技术设计专章承担。