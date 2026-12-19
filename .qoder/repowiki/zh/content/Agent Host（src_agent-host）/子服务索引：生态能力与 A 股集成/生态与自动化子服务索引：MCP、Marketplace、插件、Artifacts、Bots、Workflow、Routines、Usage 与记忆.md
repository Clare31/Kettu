# 生态与自动化子服务索引：MCP、Marketplace、插件、Artifacts、Bots、Workflow、Routines、Usage 与记忆

<cite>
**本文档引用的文件**
- [host.ts](file://src/agent-host/host.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [validate.test.ts](file://src/agent-host/validate.test.ts)
- [tool-gateway.ts](file://src/agent-host/tool-gateway.ts)
- [storage.ts](file://src/shared/storage.ts)
- [threads/store.ts](file://src/agent-host/threads/store.ts)
- [threads/db.ts](file://src/agent-host/threads/db.ts)
- [preload/index.ts](file://src/preload/index.ts)
- [mcp-router/router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcp-router/engine.ts](file://src/agent-host/mcp-router/engine.ts)
- [mcp-router/transports.ts](file://src/agent-host/mcp-router/transports.ts)
- [mcp-router/calls.ts](file://src/agent-host/mcp-router/calls.ts)
- [mcp-router/tool-changes.ts](file://src/agent-host/mcp-router/tool-changes.ts)
- [mcp-router/jsonrpc.ts](file://src/agent-host/mcp-router/jsonrpc.ts)
- [mcp-router/answers.ts](file://src/agent-host/mcp-router/answers.ts)
- [marketplace/catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [marketplace/servers.ts](file://src/agent-host/marketplace/servers.ts)
- [marketplace/skills.ts](file://src/agent-host/marketplace/skills.ts)
- [marketplace/skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [marketplace/mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [marketplace/mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [marketplace/tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [marketplace/oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [marketplace/bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [marketplace/connections.ts](file://src/agent-host/marketplace/connections.ts)
- [marketplace/mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [plugin-runtime/client.ts](file://src/agent-host/plugin-runtime/client.ts)
- [plugin-runtime/call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [plugin-runtime/hooks.ts](file://src/agent-host/plugin-runtime/hooks.ts)
- [plugin-runtime/views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [plugin-runtime/channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugin-runtime/network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [plugin-runtime/storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [plugin-runtime/files.ts](file://src/agent-host/plugin-runtime/files.ts)
- [plugin-runtime/tools.ts](file://src/agent-host/plugin-runtime/tools.ts)
- [plugins/manifest.ts](file://src/agent-host/plugins/manifest.ts)
- [plugins/service.ts](file://src/agent-host/plugins/service.ts)
- [plugins/store.ts](file://src/agent-host/plugins/store.ts)
- [artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [artifacts/content.ts](file://src/agent-host/artifacts/content.ts)
- [artifacts/tools.ts](file://src/agent-host/artifacts/tools.ts)
- [artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [artifacts/types/registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [bots/manager.ts](file://src/agent-host/bots/manager.ts)
- [bots/tools.ts](file://src/agent-host/bots/tools.ts)
- [bots/delivery.ts](file://src/agent-host/bots/delivery.ts)
- [bots/webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [bots/channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [bots/storage.ts](file://src/agent-host/bots/storage.ts)
- [workflow/engine.ts](file://src/agent-host/workflow/engine.ts)
- [workflow/model.ts](file://src/agent-host/workflow/model.ts)
- [workflow/graph.ts](file://src/agent-host/workflow/graph.ts)
- [workflow/tools.ts](file://src/agent-host/workflow/tools.ts)
- [workflow/completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [workflow/library.ts](file://src/agent-host/workflow/library.ts)
- [routines/manager.ts](file://src/agent-host/routines/manager.ts)
- [routines/scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [routines/scope.ts](file://src/agent-host/routines/scope.ts)
- [routines/tools.ts](file://src/agent-host/routines/tools.ts)
- [usage/service.ts](file://src/agent-host/usage/service.ts)
- [usage/store.ts](file://src/agent-host/usage/store.ts)
- [usage/db/worker.ts](file://src/agent-host/usage/db/worker.ts)
- [usage/readers](file://src/agent-host/usage/readers)
- [usage/manager.ts](file://src/agent-host/usage/manager.ts)
- [memory/service.ts](file://src/agent-host/memory/service.ts)
- [memory/tools.ts](file://src/agent-host/memory/tools.ts)
- [auto-compact/targets.ts](file://src/agent-host/auto-compact/targets.ts)
- [prompt-cache.ts](file://src/agent-host/prompt-cache.ts)
</cite>

## 目录

1. [引言与阅读方式](#引言与阅读方式)
2. [子服务总览表](#子服务总览表)
3. [逐个索引](#逐个索引)
   1. [MCP Router](#mcp-router)
   2. [Marketplace](#marketplace)
   3. [插件运行时与插件目录](#插件运行时与插件目录)
   4. [Artifacts](#artifacts)
   5. [Bots](#bots)
   6. [Workflow](#workflow)
   7. [Routines](#routines)
   8. [Usage](#usage)
   9. [Memory 与上下文](#memory-与上下文)
4. [装配关系说明](#装配关系说明)
5. [新增子服务的契约同步点](#新增子服务的契约同步点)
6. [本章边界声明](#本章边界声明)
7. [小结](#小结)

## 引言与阅读方式

本章是 Agent Host 生态与自动化能力域的**导航页**：它回答三个问题——有哪些子服务、它们各自挂在哪个 Host 方法族与目录、它们把数据放在哪里。它**不承担实现细节**，每个子服务的具体机制由对应的功能技术设计专章展开；本章只给出入口文件与一句话流程，便于读者先建立地图，再按图索骥。

阅读本章时请把握两条主线。第一条是**渲染进程与宿主的契约线**：所有能力最终都表现为 `src/shared/agent-host.ts` 中 `HOST_METHODS` 列表里的方法名，以及 `HostEvent` 联合类型里的事件；`src/preload/index.ts` 直接以 `HOST_METHODS` 生成预加载 API，`src/agent-host/rpc.ts` 以同一列表构建可调用方法集合，`src/agent-host/validate.ts` 生成的校验器也与之保持一致，测试 `src/agent-host/validate.test.ts` 会断言校验器的键集合与 `HOST_METHODS` 完全相等。第二条是**装配线**：`src/agent-host/host.ts` 的构造器按能力域逐个实例化服务，随后把各域的 `*Tools` 工具集注入 Artifacts 服务，最终由 `PortHub` 统一暴露 RPC 与事件。

本章涉及的“持久化”全部是本地文件或本地数据库：工作区根目录（项目目录）下的 Markdown/JSON 文件，以及用户数据目录（`userDataPath`）下的 JSON、`state/threads.db`、`state/usage.db` 与 `artifacts/content` 等。仓库中不存在远端服务来托管这些数据，阅读时不应假设有云侧存储。

## 子服务总览表

下表按能力域汇总。第三列严格取自 `src/shared/agent-host.ts` 中 `HOST_METHODS` 的**实际前缀**（如 `market.`、`plugins.`、`tasks.`），不按直觉命名；凡是仓库中不存在的前缀一律不列出。

| 子服务名称 | 一句话职责 | Host 方法族（按 `HOST_METHODS` 前缀聚合） | 关键目录 | 持久化位置 | 对应下游功能专章 |
|---|---|---|---|---|---|
| MCP Router | 统一纳管内置、Marketplace 库内、项目级与外部 MCP 服务器，完成连接、工具调用、调用记录与工具集变更审阅 | `mcp.*`（`status`/`retry`/`rotateExternalToken`）；`market.mcpInsight`/`mcpInstances`/`mcpCalls`/`mcpLogs`/`mcpStop`/`mcpToolChanges`/`mcpToolDiff`/`acceptMcpTools`/`answerMcpChange`/`undoMcpChange`；`sessions.mcpServers`/`mcpServer`/`applyMcp`/`answerProjectMcp` | `src/agent-host/mcp-router/` | 调用记录 `state/mcp-calls`；答案与工具变更 JSON；服务器定义本身在设置文件与各 Agent 配置目录 | MCP 路由、连接与工具调用 |
| Marketplace | 提供分类目录检索、MCP 服务器与 Skills 的安装/导入、终端型 MCP 配置读写、OAuth 授权与组合安装（bundle） | `market.*`（`catalog`/`search`/`keys`/`discoverMcp`/`importMcp`/`mcpTerminal*`/`previewMcp`/`addMcp`/`checkMcp`/`connect`/`connections`/`skills*`/`commandsAndRoles`/`bundle*`/`convertFolder`）；`links.preview` | `src/agent-host/marketplace/` | `catalogFile`、`bundlesFile`、`skillsCatalogFile`、Skill/MCP 终端账本、`seenMcpFile`；实际安装结果写入各 Agent 配置目录 | Marketplace 目录与安装流水线 |
| 插件运行时与插件目录 | 承载 Kettu 自有插件的宿主进程通信、Host Function 白名单、事件钩子、视图数据、Bot 渠道、网络与存储能力，并管理清单、启停与持久化 | `plugins.*`（`list`/`inspect`/`install`/`uninstall`/`setEnabled`/`setSetting`/`setSecret`/`setChannelKinds`/`setToolAgents`/`reload`/`checkUpdates`/`applyUpdate`/`rollBack`/`viewData`/`viewAction`/`actionRun`/`refs`/`mentionSearch`/`linkCard`/`resources`） | `src/agent-host/plugin-runtime/`、`src/agent-host/plugins/` | `pluginsFile`（`plugins/store.ts`）、插件主题索引文件、插件安装目录与其资源 | 插件运行时与插件宿主 |
| Artifacts | 提供制品的创建、版本、评论、画布、导出与运行时能力授权，并向 Agent 暴露制品工具 | `artifacts.*`（`list`/`read`/`versions`/`changes`/`restoreVersion`/`comments`/`canvas`/`consent*`/`export` 等） | `src/agent-host/artifacts/` | `artifacts/content` 内容目录 + `state/threads.db` 中的元数据与版本索引 | Artifacts 制品系统 |
| Bots | 编排 Bot 的主会话与工作会话、请求投递、渠道绑定、Webhook 回调与工作区文件 | `bots.*`（`list`/`get`/`create`/`update`/`dispatch`/`deliveryAction`/`channelsList`/`channelBind`/`webhook*`/`workspace*`/`space*` 等） | `src/agent-host/bots/` | `bots/storage.ts` 管理的本地 JSON、`bot-webhooks.json`；会话内容落在会话存储 | Bots 会话编排与渠道 |
| Workflow | 以 DAG 定义工作流库，按步骤驱动多 Agent 任务执行并产出交付报告 | 库与设置 `workflows.*`（`list`/`read`/`save`/`approve`/`settings`/`suggestions` 等）；执行 `tasks.*`（`start`/`review`/`answer`/`retry`/`cancel`/`runLocal`/`saveWorkflow` 等） | `src/agent-host/workflow/` | `workflows/` 与 `workflow-approved/` 目录、`workflowsFile`、`workflow-cards/` 与 `suggestionsFile`；任务记录写入 `state/threads.db` | Workflow 引擎与任务执行 |
| Routines | 定时任务的增删改查、按计划触发运行，并把运行约束限定在声明的权限范围与读取根目录内 | `routines.*`（`list`/`create`/`update`/`delete`/`runNow`/`cancelRun`/`runs`/`markSeen`/`answerChange`） | `src/agent-host/routines/` | `routinesFile`；运行产生的会话与任务记录复用线程数据库 | Routines 定时任务 |
| Usage | 从各 Agent 的本地用量日志聚合用量与额度读数，提供查询、同步与重导入 | `usage.*`（`summary`/`total`/`status`/`sync`/`reimport`/`clearRecord`） | `src/agent-host/usage/` | `state/usage.db`（可选 Worker）与本地日志文件的只读扫描结果 | Usage 用量与额度统计 |
| Memory 与上下文 | 维护项目级与 Bot 级记忆的读写、导入与开关，并配置自动压缩目标与提示缓存策略 | `memory.*`（`overview`/`list`/`save`/`remove`/`moveToGlobal`/`setEnabled`/`importScan`/`import`）；会话侧 `sessions.answerMemory`/`sessions.undoMemory` | `src/agent-host/memory/`、`src/agent-host/auto-compact/`、`src/agent-host/prompt-cache.ts` | `memory/` 目录下的分层 JSON/Markdown；Bot 记忆在 `memory/botFolder` 下 | Memory 与上下文压缩 |

> 说明：`market.plugins`、`market.installPlugin` 等一组方法被定义为 `REMOVED_PLUGIN_METHODS`，宿主对它们一律回以“已不再支持”的错误。这表示 Kettu 不再管理 Claude Code / Codex 的插件市场，相关能力已由 `plugins.*` 下的 Kettu 自有插件体系取代。阅读旧文档时请以该常量为准。

## 逐个索引

### MCP Router

入口是 `src/agent-host/mcp-router/router.ts`：`host.ts` 以 `routedServers()`、`routedKeys()`、命令与请求头解析、登入判定、令牌读取等回调构造 `McpRouter`，因此“哪些服务器归本项目、哪些属于外部或库内共享”的归属判定发生在路由器一侧，而不是在渲染进程。会话侧通过 `sessions.mcpServers` / `sessions.mcpServer` / `sessions.applyMcp` 读取与切换，项目级决策由 `sessions.answerProjectMcp` 回答，答案落在 `mcp-router/answers.ts` 管理的 JSON 中。

`engine.ts` 负责单台服务器的连接与生命周期，`transports.ts` 统一封装传输层（具体支持哪些传输形态以该文件为准），`jsonrpc.ts` 负责 JSON-RPC 报文封装，`calls.ts` 在每次工具调用后写入一条记录（字段包括时间、服务器、会话、Agent、工具名、耗时、字节数与结果状态，错误文本会经掩码处理），记录目录为 `state/mcp-calls`。`tool-changes.ts` 负责检测服务器工具集的增删变化并生成待审阅提示，通过 `market.mcpToolsChanged` 事件推送；接受后由 `market.acceptMcpTools` 落定，无需保留时可用 `market.undoMcpChange` 回退。

该子服务**不直接持有**线程数据库，它把与线程相关的工具条目交由会话层写入 `state/threads.db`；自身的账本与工具变更文件则通过 `shared/storage.ts` 的文件包装器做版本化 JSON 读写。事件族以 `market.mcpCheckChanged`、`market.mcpToolsChanged`、`market.discoveryChanged`、`market.connectionChanged` 为主，会话内的工具调用则通过 `session.patches` 增量同步到前端。

**章节来源**
- [host.ts:1322-1465](file://src/agent-host/host.ts#L1322-L1465)
- [agent-host.ts:3331-3790](file://src/shared/agent-host.ts#L3331-L3790)

### Marketplace

入口分两条：`marketplace/catalog.ts` 提供分类目录与条目模型（`MarketCatalogService`，落盘为 `catalogFile`），`marketplace/servers.ts` 负责 MCP 服务器的安装动作，即把目录条目转换成目标 Agent 可识别的配置；`marketplace/skills.ts` 与 `skill-catalog.ts` 组成 Skills 目录与安装链路（`MarketSkillsService`，落盘为 `skillsCatalogFile`）。`marketplace/bundles.ts` 处理“一次安装一组工具”的组合安装，宿主在启动时会调用其 `sweep()` 清理未完成的安装批次。

发现与终端两条辅助链路值得单独记一笔：`marketplace/mcp-discovery.ts` 扫描本机各 Agent 与项目的 MCP 配置文件，把分散的本地配置汇总成可导入行（结果由 `seenMcpFile` 记录“已提示过”的状态）；`marketplace/mcp-terminal.ts` 则面向“终端型 MCP”，读写这些配置文件并支持计划、漂移检测、开关与备份恢复（账本为 `terminalLedgerFile`）。`marketplace/tarball.ts` 负责归档包的下载解压与校验，`marketplace/oauth.ts` 与 `connections.ts` 承担授权流程与连接状态（令牌、拒绝计数），`mcp-tools.ts` 则把安装与查询能力包装成 Agent 可调用的工具。

该域同样不经手 `threads/db.ts`：它操作的是设置文件与各 Agent 配置目录，目录缓存与账本通过 `shared/storage.ts` 的版本化 JSON 包装器持久化。事件族包括 `market.keysChanged`、`market.discoveryChanged`、`market.skillTerminalChanged`、`market.connectionChanged` 以及 MCP 侧的 `market.mcpCheckChanged`、`market.mcpToolsChanged`；在 Settings 中打开的定位事件为 `settings.open`。

**章节来源**
- [host.ts:1322-1520](file://src/agent-host/host.ts#L1322-L1520)
- [agent-host.ts:3331-3440](file://src/shared/agent-host.ts#L3331-L3440)

### 插件运行时与插件目录

运行时入口是 `src/agent-host/plugin-runtime/client.ts`：`host.ts` 以 `PluginHostClient` 作为宿主与插件脚本之间的客户端，`plugin-runtime/call.ts` 与 `functions.ts` 负责调用分发与 Host Function 白名单——只有白名单内的能力才会真正下发给插件。围绕它还有一组能力适配器：`hooks.ts` 把宿主事件转成插件钩子，`views.ts` 提供插件视图的数据与动作，`channels.ts` 支撑插件的 Bot 渠道，`network.ts` 约束插件可发起的网络访问，`storage.ts` 为插件提供隔离的键值存储，`files.ts` 与 `tools.ts` 分别暴露文件能力与工具注册。

`src/agent-host/plugins/` 目录承担“插件作为产品实体”的职责：`manifest.ts` 解析插件清单（标识、版本、权限、渠道类型等声明），`service.ts`（`PluginsService`）负责安装、启停、设置与密钥、渠道种类、工具归属以及更新与回滚，`store.ts` 负责持久化（`pluginsFile`）。宿主启动序列中会同步插件脚本、刷新主题索引并推送插件状态，插件启用状态变化还会触发 Bot 渠道重新同步。

持久化上，插件主体的清单位于 `pluginsFile`，主题索引位于用户数据目录下的主题索引文件，插件自身资源存放在其安装目录；`threads/db.ts` 不参与插件存储。事件族主要是 `plugins.changed`（已安装插件变化，页面重读）与 `bot.channelsChanged`（渠道状态或配置变化）；插件主题与宿主状态的进程内通知不属于 `HostEvent`，不会出现在 RPC 事件流里。

**章节来源**
- [host.ts:1619-1695](file://src/agent-host/host.ts#L1619-L1695)
- [agent-host.ts:3540-3600](file://src/shared/agent-host.ts#L3540-L3600)

### Artifacts

业务入口是 `src/agent-host/artifacts/service.ts`（`ArtifactService`）：它由 `host.ts` 实例化，并接收大量依赖——工作流库与报告回调、记忆服务、路由、终端、会话、各域工具集（`settingsTools`、`routineTools`、`mcpTools`、`botTools`、`genuiTools`、`decisionTools`、`fileAccessTools`、`pluginTools`），因此它同时是“制品业务门面”和“Agent 工具挂载点”。`store.ts` 负责元数据与版本存取（`ArtifactStore`，配合 `versionSummary`），`content.ts` 负责内容读写，`tools.ts` 把制品能力包装成 Agent 工具。

运行时能力由 `runtime/dispatcher.ts` 调度、`runtime/consent.ts`（`ArtifactConsents`）授权：调度器在分发能力前先询问授权，授权结果按制品与能力记录，撤销后立即失效；`types/registry.ts` 维护制品类型注册表，内容能力通过 `registerContentCapability` 注册。存储上，Artifacts 是少数**直接复用线程数据库**的域：构造 `ArtifactStore` 时传入 `this.threads`，元数据与版本索引落在 `state/threads.db`，二进制与页面内容落在 `artifacts/content`。

事件族最丰富，覆盖列表变化 `artifacts.changed`、版本推进 `artifacts.version`、已读位 `artifacts.seen`、外部改写导致的同步中止 `artifacts.syncStopped`、写入位置 `artifacts.writing`、多端活动 `artifacts.activity`、评论 `artifacts.comments`、画布 `artifacts.canvas`、运行时流 `artifacts.runtime` 以及授权询问与结算 `artifacts.consentAsked` / `artifacts.consentSettled` / `artifacts.consentsChanged`。

**章节来源**
- [host.ts:1520-1595](file://src/agent-host/host.ts#L1520-L1595)
- [host.ts:1696-1955](file://src/agent-host/host.ts#L1696-L1955)
- [agent-host.ts:3856-3880](file://src/shared/agent-host.ts#L3856-L3880)

### Bots

入口是 `src/agent-host/bots/manager.ts`（`BotManager`）：它编排 Bot 主会话与工作会话的创建、消息发送、停止与交接，并聚合 Agent 状态、项目列表、Agent 选项与会话读数。`bots/tools.ts` 暴露面向 Agent 的 Bot 工具（列目标、请求授权、派发工作等），`bots/delivery.ts` 负责把结果投递回请求方（含投递动作与可见性），`bots/webhooks.ts`（`WebhookConnector`）是外部回调入口，`bots/channels/manager.ts` 维护渠道与 Bot 的绑定关系，`bots/storage.ts` 负责 Bot 定义、请求和空间等数据的本地持久化。

Bots 不直接持有线程数据库，而是把会话内容与请求卡片交给会话层写入，自己只保存 Bot 元数据；Webhook 主机标识来自 `bot-webhooks.json`，密钥经宿主转存而不落在明文配置里。渠道插件的事件投递通过插件宿主进行，因此插件启停会触发 `bots.syncChannels()`。

事件族包括 `bot.changed`、`bot.removed`、`bot.request`、`bot.memoryProposals`、`bot.channelsChanged`、`bot.targetsChanged`；Bot 工作会话的权限与中断仍走通用的 `session.patches` / `session.summary` 通道。

**章节来源**
- [host.ts:2781-3045](file://src/agent-host/host.ts#L2781-L3045)
- [agent-host.ts:3880-3910](file://src/shared/agent-host.ts#L3880-L3910)

### Workflow

Workflow 在契约上分成两支，这是阅读时最容易混淆的地方：**工作流库与设置**使用 `workflows.*` 前缀，**执行**使用 `tasks.*` 前缀。`workflow/engine.ts`（`TaskEngine`）是执行引擎，它接收工作流库、会话回调、文档写入回调、Agent 选项解析与事件出口；`workflow/model.ts` 定义任务与步骤的数据模型，`workflow/graph.ts` 负责 DAG 的构建与校验，`workflow/tools.ts` 暴露 Agent 工具，`workflow/completion-report.ts` 汇总交付报告。工作流库本身由 `workflow/library.ts` 管理，安装、审批与建议分别有独立目录与文件。

持久化有三层：定义放在 `workflows/` 与审批目录 `workflow-approved/`（索引在 `workflowsFile`），建议卡片放在 `workflow-cards/`（索引在 `suggestionsFile`），**任务与步骤记录则写入线程数据库**——`TaskEngine` 的 `store` 就是 `threads.task('put'|'all'|'remove')` 的薄封装，因此任务与线程在同一条数据链上。

事件族包括库变化 `workflows.changed`、建议进度 `workflows.suggestion`，以及任务侧 `task.changed` / `task.removed`；步骤开始与结束还会以插件钩子形式发出，供插件观察。

**章节来源**
- [host.ts:3045-3110](file://src/agent-host/host.ts#L3045-L3110)
- [agent-host.ts:3560-3620](file://src/shared/agent-host.ts#L3560-L3620)

### Routines

入口是 `src/agent-host/routines/manager.ts`（`RoutinesManager`）：它持有 `routinesFile` 与线程库引用，向会话层请求“为一次运行创建会话”，并负责增删改查、立即运行、取消与运行历史。`routines/scheduler.ts` 依据下一次运行时间与 Agent 额度决定触发时机，`routines/scope.ts` 定义权限范围与可读取的根目录约束，`routines/tools.ts` 把例程能力包装成 Agent 工具（含等待超时）。

与线程数据库的共享是显式的：构造 `RoutinesManager` 时直接传入 `this.threads`，运行产生的会话摘要与产物通过会话层读写，因此例程运行的痕迹与普通会话一致。持久化主体是 `routinesFile`（版本化 JSON），调度时钟可注入以便测试。

事件族包括 `routine.changed`（例程本体、状态或下次运行时间变化）、`routine.removed`、`routine.run`（运行状态变化）。

**章节来源**
- [host.ts:2730-2780](file://src/agent-host/host.ts#L2730-L2780)
- [agent-host.ts:3331-3790](file://src/shared/agent-host.ts#L3331-L3790)

### Usage

查询入口是 `src/agent-host/usage/service.ts`，聚合门面是 `usage/manager.ts`（`UsageManager`）：它接收存储、读取器列表、本机用量开关与各 Agent 的环境解析，负责启动、同步、重导入与状态广播。`usage/store.ts` 是可选的异步存储（`state/usage.db` + Worker），`usage/db/worker.ts` 在 Worker 内完成聚合，避免阻塞宿主主线程；`usage/readers/` 下是按 Agent 划分的读取适配器，每个适配器只读本地日志并归一化，仓库注册表为 `LOG_READERS`。

Usage 不使用线程数据库，也不写会话内容；它只读本地日志、写自身聚合库，并通过 `usage.changed`（数字变了，页面重读）与 `usage.status`（存储或读取状态）通知前端。跨账号的 Antigravity 日志通过额外目录环境变量区分归属，避免被错记到主账号。

**章节来源**
- [host.ts:1955-1988](file://src/agent-host/host.ts#L1955-L1988)
- [agent-host.ts:3340-3380](file://src/shared/agent-host.ts#L3340-L3380)

### Memory 与上下文

`memory/service.ts`（`MemoryService`）以用户数据目录下的 `memory/` 为根，按“全局 / 项目 / Bot”分层读写记忆，并提供概览、列表、保存、删除、迁移到全局、开关与导入扫描/导入；它监听自身变更并广播 `memory.changed`。`memory/tools.ts` 把这些能力包装成 Agent 工具，宿主在注入工具时会额外判定调用方：外部 Bot 会话需要用户确认，直接配置访问才允许直写全局层，Bot 层写入还会登记为待确认提案。

上下文侧由两处配合：`auto-compact/targets.ts` 定义压缩目标配置，决定何时压缩哪些内容；`prompt-cache.ts` 读取并暴露提示缓存策略（如 TTL），供会话启动参数使用。持久化全部落在 `memory/` 目录下的分层文件与相关配置中，Bot 记忆位于 `memory/botFolder` 下。

事件族以 `memory.changed` 为主，Bot 记忆提案通过 `bot.memoryProposals` 推送；会话中的记忆写入与撤销则通过 `sessions.answerMemory` / `sessions.undoMemory` 以及会话补丁事件回流到前端。

**章节来源**
- [host.ts:1591-1618](file://src/agent-host/host.ts#L1591-L1618)
- [host.ts:1790-1830](file://src/agent-host/host.ts#L1790-L1830)

## 装配关系说明

`host.ts` 的构造器是一条**按域顺序装配**的流水线：先建环境与文件服务，再建 Marketplace 的目录/连接/发现/终端服务，随后是 MCP 路由器、Skills、插件、Artifacts、Memory、Workflow 库、Routines、Bots、Usage 与任务引擎。装配完成后，构造器把 `McpTools`、`BotTools`、`RoutineTools`、`PluginTools`、`GenUiTools`、`DecisionTools`、`FileAccessTools` 等工具集作为依赖传给 `ArtifactService`，由它统一对外呈现“当前会话可用的工具”；`tool-gateway.ts` 与各 `*Tools` 集合共同构成工具网关层的注册与校验入口，`sessions.toolCatalog` / `sessions.toolInspect` 则把工具目录暴露给前端与 Agent。

最后一步是 `new PortHub({ handlers: this.handlers(), validators: createValidators(platform) })`：处理器表实现 `HOST_METHODS` 中的方法，校验器表由同一份方法清单生成，`rpc.ts` 再用 `HOST_METHODS` 构建可调用集合，于是“新增一个方法”在宿主侧必须同时出现在契约、处理器与校验器三处，否则会被 RPC 层拒绝。`preload/index.ts` 不在宿主进程内，它只把 `HOST_METHODS` 作为方法清单生成类型化 API，因此渲染进程的调用面天然与契约同步。

```mermaid
graph TB
    subgraph Client["前端与预加载"]
        Preload["preload/index.ts<br/>以 HOST_METHODS 生成 API"]
        Renderer["渲染进程页面"]
    end

    subgraph Contract["共享契约"]
        SharedContract["shared/agent-host.ts<br/>HOST_METHODS 与 HostEvent"]
        SharedStorage["shared/storage.ts<br/>版本化 JSON 文件包装器"]
    end

    subgraph Host["Agent Host 装配"]
        Hub["PortHub / rpc.ts<br/>按 HOST_METHODS 分派"]
        Validators["validate.ts<br/>参数校验器"]
        HostFile["host.ts 构造器"]
        Gateway["tool-gateway.ts 与各域 Tools"]
        ArtifactSvc["artifacts/service.ts<br/>Agent 工具挂载点"]
    end

    subgraph Domains["生态与自动化子服务"]
        Mcp["mcp-router/"]
        Market["marketplace/"]
        Plugins["plugins/ 与 plugin-runtime/"]
        Artifacts["artifacts/"]
        Bots["bots/"]
        Workflow["workflow/"]
        Routines["routines/"]
        Usage["usage/"]
        Memory["memory/ 与 auto-compact/"]
    end

    subgraph Data["本地持久化"]
        Threads["state/threads.db<br/>threads/store.ts 与 threads/db.ts"]
        UsageDb["state/usage.db"]
        Files["用户数据目录 JSON 与 artifacts/content"]
        ProjectFiles["工作区根目录 Markdown/JSON"]
    end

    Renderer --> Preload
    Preload --> SharedContract
    Preload --> Hub
    Hub --> Validators
    Hub --> HostFile
    HostFile --> Mcp
    HostFile --> Market
    HostFile --> Plugins
    HostFile --> Artifacts
    HostFile --> Bots
    HostFile --> Workflow
    HostFile --> Routines
    HostFile --> Usage
    HostFile --> Memory
    HostFile --> Gateway
    Gateway --> ArtifactSvc
    ArtifactSvc --> Mcp
    ArtifactSvc --> Bots
    ArtifactSvc --> Routines
    ArtifactSvc --> Plugins
    Artifacts --> Threads
    Routines --> Threads
    Workflow --> Threads
    Usage --> UsageDb
    Mcp --> Files
    Market --> ProjectFiles
    Memory --> Files
    HostFile --> SharedStorage
```

**图表来源**
- [host.ts:991-3200](file://src/agent-host/host.ts#L991-L3200)
- [agent-host.ts:3331-3930](file://src/shared/agent-host.ts#L3331-L3930)
- [preload/index.ts:1-20](file://src/preload/index.ts#L1-L20)
- [rpc.ts:1-60](file://src/agent-host/rpc.ts#L1-L60)

关于“共享”的准确边界，需要区分三种情况。**直接共享线程数据库**的只有 Artifacts（`new ArtifactStore({ threads })`）、Routines（`new RoutinesManager({ threads })`）与 Workflow 的任务引擎（`threads.task(...)` 作为 `TaskEngine.store`）；`threads/store.ts` 管理 `state/threads.db` 的读写与内容目录，`threads/db.ts` 提供底层库操作。**间接共享**的是 Bots 与会话相关子服务，它们通过会话层读写线程，自身不碰数据库。**不共享**的是 Usage（独立 `state/usage.db`）与插件、Marketplace（只写 JSON 与 Agent 配置）。所有 JSON 状态都经 `shared/storage.ts` 的文件工厂函数创建（如 `catalogFile`、`skillsCatalogFile`、`routinesFile`、`workflowsFile`、`suggestionsFile`、`pluginsFile`），以统一的版本化写入方式落到用户数据目录，并由 `observeStorageWrites` 监听磁盘写入结果，把磁盘写满等问题统一归到会话提示。

## 新增子服务的契约同步点

新增一个子服务时，需要按以下顺序补齐“契约—装配—校验—界面”四层，缺一层就会出现“前端能编译但调用被拒”或“事件无人接收”的问题：

```mermaid
flowchart TD
    StartNode["确定子服务的方法前缀与参数结果类型"] --> SharedContract["shared/agent-host.ts<br/>HostContract 条目 + HOST_METHODS 追加"]
    SharedContract --> EventUnion["shared/agent-host.ts<br/>HostEvent 追加事件分支"]
    EventUnion --> HostHandlers["host.ts<br/>实例化服务并在 handlers 中实现方法"]
    HostHandlers --> ValidatorsNode["validate.ts<br/>由 createValidators 覆盖新方法"]
    ValidatorsNode --> PreloadNode["preload/index.ts<br/>随 HOST_METHODS 自动获得方法"]
    PreloadNode --> StorageNode["shared/storage.ts<br/>新增文件工厂与持久化目录"]
    StorageNode --> ToolsNode["工具注入<br/>ArtifactService 与 tool-gateway.ts"]
    ToolsNode --> EndNode["渲染进程接入并订阅事件"]
```

**图表来源**
- [agent-host.ts:3331-3930](file://src/shared/agent-host.ts#L3331-L3930)
- [host.ts:3180-3200](file://src/agent-host/host.ts#L3180-L3200)
- [validate.test.ts:35-45](file://src/agent-host/validate.test.ts#L35-L45)
- [preload/index.ts:1-20](file://src/preload/index.ts#L1-L20)

其中有两个容易忽略的细节。第一，`validate.test.ts` 会断言校验器对象的键集合与 `HOST_METHODS` 排序后完全一致，所以“只加契约不加校验”会直接导致测试失败。第二，若子服务需要向 Agent 提供工具，必须把工具集注入 `ArtifactService`（或其替换者）并纳入 `tool-gateway.ts` 的注册范围，同时考虑 `sessions.toolCatalog` 是否要暴露新的工具分类，否则工具存在但 Agent 看不到。

## 本章边界声明

本章是**索引**，不是实现说明：上文对每个子服务只给出入口文件、一句话流程、持久化位置与事件族，具体算法、状态机、错误码与边界条件请阅读对应的功能技术设计专章，本章不重复、也不替代它们。

本章**不描述**当前仓库中并不存在的能力：终端、文件树、远程/远端 Host、Daemon、应用自动更新等均不属于本仓库的现有实现，不应从旧版本文档中沿用。与此相关地，`market.plugins` 一族方法已被标记为移除，Kettu 不再管理 Claude Code / Codex 的插件市场，插件能力统一归入 `plugins.*` 与插件运行时。

本章**不展开 A 股相关能力**：股票档案、板块、概念、交易预案、研究论点、研究摘要等 A 股 Agent 集成内容另见「A 股 Agent 集成」子章节。需要提醒的是，档案、预案、研究论点、研究摘要均为本地 JSON/Markdown 文件，存放在工作区根目录或用户数据目录，不存在远端服务参与；任何由 Agent 生成的研究输出仅供研究参考，不构成投资建议。

## 小结

生态与自动化子服务的共同模式可以概括为三句话：**能力挂在方法前缀上**（`mcp.`、`market.`、`plugins.`、`artifacts.`、`bots.`、`workflows.`/`tasks.`、`routines.`、`usage.`、`memory.`），**状态落在本地文件或本地库上**（`state/threads.db`、`state/usage.db`、`artifacts/content`、用户数据目录 JSON、工作区文件），**装配集中在 `host.ts` 一处**（实例化、工具注入、处理器与校验器）。掌握这三点后，读者可以先用本章定位，再按各专章深入；新增能力时也可据此判断该改契约、改装配还是只改前端。