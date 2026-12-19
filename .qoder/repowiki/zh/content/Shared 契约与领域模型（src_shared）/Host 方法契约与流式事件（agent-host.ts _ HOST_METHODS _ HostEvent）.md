# Host 方法契约与流式事件（agent-host.ts / HOST_METHODS / HostEvent）

<cite>
**本文引用的文件**
- [agent-host.ts](file://src/shared/agent-host.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [thread.ts](file://src/shared/thread.ts)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [host.ts](file://src/agent-host/host.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [port-client.ts](file://src/preload/port-client.ts)
- [index.ts](file://src/preload/index.ts)
- [sessions.ts（渲染进程 Store）](file://src/renderer/src/stores/sessions.ts)
- [session-browser-tabs.ts](file://src/renderer/src/stores/session-browser-tabs.ts)
- [queue-undo.ts](file://src/renderer/src/features/session/queue-undo.ts)
- [host-feed.ts](file://src/main/island/host-feed.ts)
- [rpc.test.ts](file://src/agent-host/rpc.test.ts)
- [host-basics.test.ts](file://src/agent-host/integration/host-basics.test.ts)
</cite>

## 目录

1. [引言](#引言)
2. [文件结构导航](#文件结构导航)
3. [方法族总览](#方法族总览)
4. [HOST_METHODS 白名单与端口调用语义](#host_methods-白名单与端口调用语义)
5. [事件契约](#事件契约)
6. [增量同步：SessionListDelta 与 SessionViewer](#增量同步sessionlistdelta-与-sessionviewer)
7. [完整示例：新增一个 Host 方法与一个 HostEvent](#完整示例新增一个-host-方法与一个-hostevent)
8. [常见问题](#常见问题)
9. [依赖关系与性能考量](#依赖关系与性能考量)
10. [结语](#结语)

## 引言

`src/shared/agent-host.ts` 是渲染进程与 Agent Host 之间唯一的契约来源，全文约 3970 行，同时承担两种职责：

1. **端口方法的类型来源**：`HostContract` 以方法名为键，为每个方法登记 `params` 与 `result`，个别方法还可登记 `deviceResult`；`HostMethod`、`HostParams`、`HostResult`、`DeviceResult` 四个工具类型把这张表变成全链路的编译期约束。
2. **事件流的类型来源**：`HostEvent` 是一个带判别字段 `type` 的联合类型，覆盖会话补丁、状态、项目、文件、用量、市场、产物、插件、记忆、机器人、例程、工作流等所有推送。

本文件不是"实现文件"，而是"契约文件"：真正的参数校验在 `src/agent-host/validate.ts`，分发与错误映射在 `src/agent-host/rpc.ts`，业务处理器在 `src/agent-host/host.ts`，客户端侧的排队与超时在 `src/preload/port-client.ts`，渲染进程只通过 `AgentsApi` 访问。因此正确的阅读方式是**按领域前缀导航 + 按需阅读签名**，而不是逐行通读。本文给出一套可复用的导航策略、方法族地图、白名单语义、事件契约与排障清单。

**股票研究类方法**（`sessions.summarizeStock`、`sessions.getStockMemory`、`sessions.setStockMemory`、`sessions.setStockSessionDate`、`sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates`）只负责读写本地股票档案、研究摘要、会话交易日/阶段归属与历史研究会话读取授权。股票档案、交易预案、研究论点、研究摘要均为工作区根目录或用户数据目录中的本地 JSON / Markdown 文件，不存在远端服务；研究输出不构成投资建议。历史研究会话授权状态仅保存在主机内存中。

## 文件结构导航

### 区域地图

`agent-host.ts` 的结构高度稳定，可以按"导入区 → 契约区 → 工具类型区 → 白名单区 → 增量与事件区 → 客户端 API 区"六段来定位。

| 区域 | 大致行号 | 内容 | 阅读价值 |
| --- | --- | --- | --- |
| 导入区 | 1–约 240 | 从各领域契约文件导入类型，并少量再导出 | 判断某个领域对象定义在哪个文件 |
| 辅助类型区 | 约 186–1503 | `PathCompletion`、`AgentStatus`、`AgentOptions`、`SessionSummary` 等零散类型 | 只在遇到具体载荷类型时查阅 |
| 契约主体 | 1504–3332 | `HostContract`，每个方法一条记录 | 方法签名唯一权威来源 |
| 类型工具 | 3334–3341 | `HostMethod`、`HostParams`、`HostResult`、`DeviceResult` | 理解编译期强制约束 |
| 已移除方法 | 3346–3355 | `REMOVED_PLUGIN_METHODS`（8 个） | 兼容旧客户端的错误语义 |
| 方法白名单 | 3357–3830 | `HOST_METHODS`，`as const satisfies readonly HostMethod[]` | 运行期唯一可调用集合 |
| 增量与查看者 | 3832–3844 | `SessionListDelta`、`SessionViewer` | 列表增量同步与"谁在看" |
| 事件联合 | 3846–3947 | `HostEvent` | 全部推送类型 |
| 任务日志结果 | 3949–3961 | `TaskLogResult` | 后台任务日志分段读取 |
| 客户端 API | 3963–3968 | `AgentsApi` | 渲染进程唯一入口 |

**本节来源**
- [agent-host.ts:1-240](file://src/shared/agent-host.ts#L1-L240)
- [agent-host.ts:1504-3341](file://src/shared/agent-host.ts#L1504-L3341)
- [agent-host.ts:3346-3844](file://src/shared/agent-host.ts#L3346-L3844)
- [agent-host.ts:3846-3968](file://src/shared/agent-host.ts#L3846-L3968)

### 导入区：领域对象从哪来

文件开头按领域成组导入，每一组就是一个"领域契约文件"。这张映射表决定了方法族与类型定义的对应关系：

| 导入来源 | 典型类型 | 对应方法族 |
| --- | --- | --- |
| `./thread` | `SessionSnapshot`、`PatchBatch`、`ThreadEntry`、`SessionStatus`、`SessionUsage`、`StockHistoryCandidate`、`StockHistoryDecision`、`StockHistoryQuery` | `sessions.*`、时序补丁与历史股票研究会话授权 |
| `./stock-memory` | `StockMemory`（`ids`、`text`、`edited`）、`StockMemorySummary`（`ids`、`revision`、`edited`、`status`）、`StockProfileDeliverySummary`、`StockDeliveryStatus`（`pending`、`sent`、`failed`）、`MAX_STOCK_MEMORY`、`MAX_STOCK_SOURCES` | 股票摘要的读取与写入、`SessionSummary.stockMemory`、`SessionSummary.stockProfile` |
| `./ashare-stocks` | `StockSessionDateMeta`（`tradeDate?`、`phase?`）、`StockSessionPhase`、`STOCK_SESSION_PHASES` | `sessions.setStockSessionDate`、`SessionSummary.stockSessionDate` |
| `./marketplace` | `MarketCatalog`、`MarketSearch`、`MarketConnection(s)`、`ConnectStart`、`McpOAuth`、`CatalogServer`、`MarketSkill(s)` | `market.*` |
| `./mcp-discovery`、`./mcp-terminal`、`./mcp-insight`、`./skill-terminal` | `McpDiscovery`、`McpTerminalPlan`、`McpServerInsight`、`McpToolChanges`、`SkillTerminalRow` | `market.*` 的 MCP 与技能子域、`mcp.*` |
| `./bots` | `BotList`、`BotView`、`BotRequest`、`BotChannelView`、`BotMemoryProposal` | `bots.*` |
| `./artifacts`、`./artifact-changes`、`./artifact-canvas`、`./canvas-doc`、`./artifact-capabilities` | `ArtifactSummary`、`ArtifactChanges`、`CanvasEvent`、`CanvasOp`、`ArtifactConsentAsk` | `artifacts.*` |
| `./plugins`、`./plugin-views`、`./plugin-refs`、`./plugin-convert` | `InstalledKettuPlugin`、`PluginViewResult`、`PluginLinkResult`、`PluginConverted` | `plugins.*`、`market.ownPlugins`、`market.convertFolder` |
| `./workflow` | `WireWorkflowEntry`、`WorkflowSaveParams`、`WorkflowSettings`、`TaskView`、`TaskSummary` | `workflows.*`、`tasks.*` |
| `./routines` | `RoutineView`、`RoutineRun`、`RoutineDraft`、`RoutinesProblem` | `routines.*` |
| `./usage` | `UsageSummary`、`UsageTotal`、`UsageStatus`、`UsageScope` | `usage.*` |
| `./memory` | `MemoryOverview`、`MemoryEntry`、`MemoryScope`、`MemoryImportScan` | `memory.*` |
| `./files` | `FileList`、`FileContent`、`FileSearch`、`HostFsListDirResult`、`HostFsStatResult` | `files.*`、`fs.*` |
| `./agent-providers`、`./providers` | `AgentProvidersConfig`、`SessionProviderSwitchResult`、`ProviderConnectionTestResult`、`ProviderProtocolProbes`、`ProviderTestResult`、`ModelProvider`、`ProviderPresetsState` | `agentProviders.*`、`providers.*`、`sessions.setProvider` |
| `./port-rpc` | `PortConnectionState` | `AgentsApi.onConnection` |

其余如 `./project-icon`、`./project-scripts`、`./settings-catalog`、`./swarm`、`./turn-undo`、`./browser`、`./control`、`./host-load`、`./idle-release` 等，分别服务于项目、设置、回退、浏览器与主机负载等少量方法。

**本节来源**
- [agent-host.ts:1-240](file://src/shared/agent-host.ts#L1-L240)
- [stock-memory.ts:1-50](file://src/shared/stock-memory.ts#L1-L50)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)
- [thread.ts:1400-1444](file://src/shared/thread.ts#L1400-L1444)

### 契约主体：一行一个方法

`HostContract` 从第 1504 行开始，到第 3332 行结束，形态统一为：

- 键是带点的字符串字面量，如 `'agents.list'`、`'sessions.create'`；
- 值是一个对象，至少含 `params` 与 `result`，可选含 `deviceResult`；
- `params: void` 表示调用时无需参数，例如 `'agents.list'`、`'projects.list'`、`'mcp.status'`；
- 大量方法附带一两行注释，说明"何时会拒绝""谁可以调用""结果是否包含敏感值"，这些注释是契约语义的重要组成部分。

领域顺序并非严格按字母排列：`agents.*` 在前，随后是 `mcp.*`、`market.*`、`settings.*`、`projects.*`、`paths.*`、`sessions.*` 的基础操作、`routines.*`、`bots.*`、`plugins.*`、`workflows.*`，之后又回到 `sessions.*` 的运行期、工具、队列与归档操作，最后是 `files.*`、`fs.*`、`usage.*`、`artifacts.*`、`memory.*`、`providers.*`、`agentProviders.*`，并以 `sessions.setProvider` 收尾。因此**同一个前缀可能出现在多个不连续区段**，定位时应搜方法名而不是搜前缀区段。

股票研究相关的契约分散在两处 `sessions.*` 区段：

`HostContract` 的检索与上下文区段（约 2442–2463 行）同时包含股票档案与股票会话归属方法：

- `sessions.summarizeStock`：输入 `{ projectPath, ids, correction? }`，返回字符串形式的研究摘要；
- `sessions.getStockMemory`：输入 `sessionId`，返回 `StockMemory | null`；
- `sessions.setStockMemory`：输入 `{ sessionId, memory, revision }`，返回 `void`，以 `revision` 做并发修改校验；
- `sessions.setStockSessionDate`：输入 `{ sessionId, meta: StockSessionDateMeta }`，返回 `void`；`meta` 至少包含 `tradeDate` 或 `phase` 之一。

历史研究会话授权契约位于约 3154–3173 行：

- `sessions.answerStockHistory`：输入 `{ sessionId, entryId, decision: 'deny' | 'once' | 'session', targetSessionId? }`，返回 `void`；
- `sessions.revokeStockHistory`：输入 `{ sessionId, targetSessionId?, entryId? }`，返回 `void`；
- `sessions.searchStockHistoryCandidates`：输入 `{ sessionId, query: StockHistoryQuery }`，返回 `StockHistoryCandidate[]`。

同一区域之后的运行控制契约还包含若干可选扩展：`sessions.show` 的 `focused?: boolean`，`sessions.retry` 的 `resumePartial?: boolean`，以及 `sessions.switchAgent` 的 `recoverTurn?: boolean`。这些可选字段在类型上保持旧客户端兼容，未传时沿用原有默认行为。

**本节来源**
- [agent-host.ts:1504-3332](file://src/shared/agent-host.ts#L1504-L3332)
- [agent-host.ts:1109-1116](file://src/shared/agent-host.ts#L1109-L1116)
- [agent-host.ts:2442-2463](file://src/shared/agent-host.ts#L2442-L2463)
- [agent-host.ts:3154-3173](file://src/shared/agent-host.ts#L3154-L3173)
- [agent-host.ts:1831](file://src/shared/agent-host.ts#L1831)
- [stock-memory.ts:5-25](file://src/shared/stock-memory.ts#L5-L25)
- [ashare-stocks.ts:637-650](file://src/shared/ashare-stocks.ts#L637-L650)

### 用 grep 方法名前缀定位章节

以下检索方式是本章推荐的标准动作（行号会随修订漂移，锚点类型不会）：

| 目标 | 检索模式 | 说明 |
| --- | --- | --- |
| 找契约条目 | `^  '<前缀>\.` | 只匹配两空格缩进的契约键，避开白名单与处理器 |
| 找白名单条目 | `^  '<前缀>\.` 于 3357 行之后 | 与上一条同形，用行号区分区域 |
| 找事件变体 | `type: '<族>\.` | `HostEvent` 每个成员以 `type` 开头 |
| 找实现处理器 | `'<完整方法名>':` 于 `agent-host/host.ts` | 处理器以方法名字面量为键 |
| 找参数校验器 | `'<完整方法名>':` 于 `agent-host/validate.ts` | 校验器以方法名字面量为键 |
| 找请求超时 | `'<完整方法名>':` 于 `shared/host-request-limits.ts` | 超时表以方法名为键 |
| 三处对齐 | 对同一完整方法名全局检索 | 正常应命中契约、白名单、校验器、处理器与超时表 |
| 找类型定义 | `^export (interface\|type) ` + 类型名 | 类型名通常即领域文件中的导出名 |

实践建议：

- 先搜完整方法名（如 `'sessions.setStockSessionDate'`），确认它在契约、白名单、校验器、处理器与超时表都存在；
- 再在 `agent-host/host.ts` 搜同一字面量，确认处理器存在；
- 若只命中两处，说明契约或白名单漏登记，运行期会得到 `unknown_method`；
- 若想列出某族全部方法，搜 `^  'sessions\.` 并同时看 1504–3332 与 3357–3830 两个区间。

**本节来源**
- [agent-host.ts:2442-2463](file://src/shared/agent-host.ts#L2442-L2463)
- [agent-host.ts:3154-3173](file://src/shared/agent-host.ts#L3154-L3173)
- [agent-host.ts:3357-3830](file://src/shared/agent-host.ts#L3357-L3830)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)
- [host.ts:7754-7761](file://src/agent-host/host.ts#L7754-L7761)
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [validate.ts:4660-4714](file://src/agent-host/validate.ts#L4660-L4714)

## 方法族总览

### 通信分层

```mermaid
graph TB
    subgraph Shared["共享契约层"]
        CONTRACT["agent-host.ts<br/>HostContract / HOST_METHODS / HostEvent"]
        LIMITS["host-request-limits.ts<br/>方法超时映射"]
        DOMAIN["领域契约文件<br/>thread / stock-memory / ashare-stocks / marketplace / bots / artifacts ..."]
    end
    subgraph Main["主进程 Agent Host"]
        HUB["PortHub<br/>白名单 / 事件过滤 / 补丁节流"]
        VALIDATOR["validate.ts<br/>参数校验"]
        HOST["方法处理器<br/>业务执行"]
    end
    subgraph Preload["预加载隔离世界"]
        CLIENT["PortClient<br/>排队 / 超时 / 连接状态"]
    end
    subgraph Renderer["渲染进程"]
        STORE["Store 与功能页<br/>缓存合并 / 事件消费"]
    end
    DOMAIN --> CONTRACT
    CONTRACT --> LIMITS
    CONTRACT --> HUB
    CONTRACT --> CLIENT
    LIMITS --> CLIENT
    HUB --> VALIDATOR
    VALIDATOR --> HOST
    HOST --> HUB
    CLIENT --> STORE
    STORE --> CLIENT
```

**图表来源**
- [agent-host.ts:1504-3968](file://src/shared/agent-host.ts#L1504-L3968)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [port-client.ts](file://src/preload/port-client.ts)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)
- [index.ts](file://src/preload/index.ts)

### 方法族表

下表按前缀给出职责、典型方法与结果对象的来源。表中"典型方法"均取自 `HOST_METHODS` 白名单。

| 前缀 | 职责 | 典型方法 | 参数与结果的领域对象来源 |
| --- | --- | --- | --- |
| `agents.` | 枚举、检测、安装、登录、更新、账户与额度、选项读取、模型固定、会话列表 | `agents.list`、`agents.check`、`agents.install`、`agents.authenticate`、`agents.cancelSignIn`、`agents.checkUpdates`、`agents.update`、`agents.details`、`agents.listSessions`、`agents.options`、`agents.pinModel`、`agents.setPinnedModels`、`agents.lightAgents`、`agents.spendReset` | `AgentStatus`、`AgentOptions`、`AgentDetails`、`LightAgent` 等定义在 `agent-host.ts` 或 `./agents`；提供商选择来自 `./agent-providers` |
| `sessions.` | 会话全生命周期：列表、准备、打开、发送、中断、归档、读取、工具、队列、分支与回退、审批应答、股票研究、历史股票研究会话授权 | `sessions.list`、`sessions.create`、`sessions.prepare`、`sessions.open`、`sessions.snapshot`、`sessions.summarizeStock`、`sessions.getStockMemory`、`sessions.setStockMemory`、`sessions.setStockSessionDate`、`sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates`、`sessions.show`、`sessions.prompt`、`sessions.cancel`、`sessions.retry`、`sessions.steer`、`sessions.queue`、`sessions.fork`、`sessions.rewind`、`sessions.undoTurn`、`sessions.archive`、`sessions.delete`、`sessions.switchAgent`、`sessions.setProvider` | `SessionSummary`、`SessionSnapshot`、`ThreadEntry`、`PatchBatch`、`SessionStatus`、`SessionUsage`、`StopReason`、`StockHistoryCandidate` 等来自 `./thread`；股票档案使用 `./stock-memory` 的 `StockMemory`、`StockMemorySummary`；会话归属使用 `./ashare-stocks` 的 `StockSessionDateMeta` |
| `projects.` | 项目清单与排序、归档、置顶、图标与自定义脚本 | `projects.list`、`projects.add`、`projects.update`、`projects.remove`、`projects.archive`、`projects.unarchive`、`projects.pin`、`projects.move`、`projects.setPinnedOrder`、`projects.setSessionSort`、`projects.noProject` | `Project`；图标类型来自 `./project-icon`，脚本类型来自 `./project-scripts` |
| `files.` | 项目文件列表、读写、搜索、上传与预览 | `files.list`、`files.watch`、`files.unwatch`、`files.listFolder`、`files.read`、`files.search`、`files.write`、`files.create`、`files.rename`、`files.copy`、`files.upload`、`files.delete`、`files.preview` | `FileList`、`FileContent`、`FileSearch`、`FileWritten`、`FolderList` 来自 `./files` |
| `mcp.` | Kettu 自身 MCP 服务状态与对外令牌轮换 | `mcp.status`、`mcp.retry`、`mcp.rotateExternalToken` | `McpStatus`（定义于 `agent-host.ts`） |
| `market.` | 市场目录、搜索、MCP 安装与连接、工具变更确认、连接状态、技能、插件清单 | `market.catalog`、`market.search`、`market.connect`、`market.disconnect`、`market.connections`、`market.mcpToolChanges`、`market.acceptMcpTools`、`market.skills`、`market.installPlugin`（已移除） | `MarketCatalog`、`MarketSearch`、`MarketConnection(s)`、`ConnectStart` 来自 `./marketplace`；`McpCheck`、`McpDiscovery` 来自 `./mcp-discovery`；`McpToolChanges`、`McpToolDiff` 来自 `./mcp-insight`；终端类来自 `./mcp-terminal` |
| `artifacts.` | 产物列表、内容与版本、评论、画布、位置、参数、授权、导出 | `artifacts.list`、`artifacts.read`、`artifacts.versions`、`artifacts.changes`、`artifacts.watch`、`artifacts.comments`、`artifacts.canvas`、`artifacts.canvasOps`、`artifacts.consent`、`artifacts.export` | `ArtifactSummary`、`ArtifactContent`、`VersionSummary`、`ArtifactSession` 来自 `./artifacts`；`ArtifactChanges` 来自 `./artifact-changes`；`CanvasEvent`、`CanvasOp` 来自 `./artifact-canvas`、`./canvas-doc` |
| `plugins.` | Kettu 自有插件的安装、启停、设置、视图、引用与更新 | `plugins.list`、`plugins.inspect`、`plugins.install`、`plugins.uninstall`、`plugins.setEnabled`、`plugins.setSetting`、`plugins.setSecret`、`plugins.reload`、`plugins.viewData`、`plugins.viewAction`、`plugins.actionRun`、`plugins.mentionSearch`、`plugins.checkUpdates`、`plugins.rollBack` | `InstalledKettuPlugin`、`PluginPlan`、`PluginSource` 来自 `./plugins`；视图与引用来自 `./plugin-views`、`./plugin-refs` |
| `bots.` | 机器人定义、聊天、分发、频道、工作区、记忆提案 | `bots.list`、`bots.get`、`bots.create`、`bots.update`、`bots.setPaused`、`bots.sendMain`、`bots.dispatch`、`bots.channelsList`、`bots.channelConfigure`、`bots.webhookCreate`、`bots.workspaceList`、`bots.memoryProposals` | `BotList`、`BotView`、`BotRequest`、`BotChannelView`、`BotWorkspaceList`、`BotMemoryProposal` 来自 `./bots` |
| `routines.` | 例程定义、运行与运行记录 | `routines.list`、`routines.create`、`routines.update`、`routines.runNow`、`routines.cancelRun`、`routines.runs`、`routines.markSeen` | `RoutineList`（定义于 `agent-host.ts`）承载 `RoutineView[]` 与可读性故障 `RoutinesProblem`；其余来自 `./routines` |
| `workflows.` | 工作流库、保存与批准、设置、建议卡 | `workflows.list`、`workflows.read`、`workflows.add`、`workflows.save`、`workflows.approve`、`workflows.setEnabled`、`workflows.settings`、`workflows.suggestions`、`workflows.answerSuggestion` | `WireWorkflowEntry`、`WorkflowSaveParams`、`ApprovedWorkflow`、`WorkflowSettings`、`WorkflowSuggestion` 来自 `./workflow` |
| `usage.` | 用量汇总、总量、状态、同步与清理 | `usage.summary`、`usage.total`、`usage.status`、`usage.sync`、`usage.reimport`、`usage.clearRecord` | `UsageSummary`、`UsageTotal`、`UsageStatus`、`UsageScope` 来自 `./usage` |
| `memory.` | Kettu 记忆概览、条目、启停与导入 | `memory.overview`、`memory.list`、`memory.save`、`memory.remove`、`memory.moveToGlobal`、`memory.setEnabled`、`memory.importScan`、`memory.import` | `MemoryOverview`、`MemoryEntry`、`MemoryScope`、`MemoryImportScan` 来自 `./memory` |
| `settings.` | 对会话内"改设置"卡片的应答与撤销 | `settings.answerChange`、`settings.undoChange` | 参数为 `sessionId`、`entryId` 与决策字面量；相关定位类型来自 `./settings-catalog`，条目本身属于 `./thread` |
| `hosts.` | **本版本不存在该前缀** | 无 | 主机级读取由 `host.load.watch` / `host.load.unwatch` 承担，结果类型来自 `./host-load`；主机环境变化通过 `environment.changed` 事件表达 |

紧邻这些主族的还有若干小族，阅读时可当作同一层级处理：

- `paths.`（`complete`、`drives`、`mkdir`）与 `fs.`（`roots`、`listDir`、`stat`、`read`、`write`、`mkdir`、`rename`、`delete`）：前者是路径补全与驱动盘，后者是受控文件系统原语。
- `attachments.`：附件添加、读取、更新、移除与暂存。
- `providers.` 与 `agentProviders.`：模型提供商的增删改查、测试、余额、模型同步、发现与导入，以及 Agent 级绑定与默认项。`providers.test` 的返回类型为 `ProviderConnectionTestResult`：在 `ProviderTestResult` 的基础上增加可选的 `protocols?: ProviderProtocolProbes`（按协议给出 `status: 'ok' | 'unsupported' | 'error'`、`latencyMs`、`httpStatus`、`message`，以及可选的 `errorKind: 'insufficient_balance'`）和顶层可选的 `errorKind?: 'insufficient_balance'`。
- `tasks.`：任务视图、启动、审核、应答、重试、取消与保存为工作流。
- `genui.`、`decisions.`、`fileAccess.`、`browser.`、`control.`、`surfaces.`、`links.`、`commands.`、`roles.`、`media.`、`permissions.`：交互类小族，通常是单个或少量方法。

### `sessions.` 的内部子族

`sessions.` 是最大的族，按行为可再分为九组，检索时可先用方法名中的动词判断归属：

| 子族 | 方法举例 | 语义要点 |
| --- | --- | --- |
| 生命周期 | `list`、`create`、`prepare`、`discard`、`import`、`open`、`rename`、`close`、`pin`、`archive`、`unarchive`、`markUnread`、`delete`、`removeEmpty`、`removeAll`、`takeReturned` | 创建与打开是重操作；`sessions.create` 可携带可选 `stockMemory` 初始化股票档案；`import` 返回可导入会话与游标 |
| 运行控制 | `watch`、`unwatch`、`show`、`prompt`、`attachEarly`、`cancel`、`retry`、`steer`、`sendNow`、`resumeQueue` | 写操作在 `host.ts` 中普遍先调用 `assertUserWritable`；`show` 携带 `focused`，`retry` 携带 `resumePartial`，`switchAgent` 携带 `recoverTurn` |
| 读取与检索 | `snapshot`、`page`、`entry`、`requests`、`outline`、`outlineTitles`、`search`、`find`、`outputs`、`modelRequests*`、`blob`、`context`、`contextEstimates`、`translateThought` | 读取类方法可能触发补丁冲刷，保证快照之后才收到新补丁 |
| 队列 | `queue`、`unqueue`、`restoreUnqueued`、`discardUnqueued` | 排队消息的增删与撤回 |
| 分支与回退 | `fork`、`branches`、`switchBranch`、`rewind`、`putBack`、`previewUndoTurn`、`undoTurn` | `undoTurn` 成功后会通知文件监听，刷新受影响目录 |
| 工具与审批 | `toolCatalog`、`toolInspect`、`toolHistory`、`toolSend`、`toolStop`、`toolMarkRead`、`toolRespondPermission`、`answerProjectMcp`、`answerProjectHooks`、`answerMemory`、`answerBotTargetAccess` | 任何窗口或设备都可作答，先到者生效 |
| 配置与提供商 | `setConfigOption`、`refreshModels`、`applyMcp`、`mcpServers`、`mcpServer`、`setProvider` | `setProvider` 位于契约末尾 |
| 股票档案与摘要 | `summarizeStock`、`getStockMemory`、`setStockMemory`、`setStockSessionDate` | 全部为本地数据；研究输出不构成投资建议；写入需要可写权限与匹配的 `revision`；会话归属更新不触发 Agent |
| 历史股票研究会话授权 | `answerStockHistory`、`revokeStockHistory`、`searchStockHistoryCandidates` | 授权仅在内存中；候选搜索只在本地执行，不发给模型 |

### 股票研究方法的参数、结果与边界

| 方法 | 参数 | 结果 | 主要语义与校验 |
| --- | --- | --- | --- |
| `sessions.summarizeStock` | `{ projectPath: string; ids: string[]; correction?: string }` | `string` | `ids` 必须是合法股票来源列表；`correction` 长度不超过 `MAX_STOCK_MEMORY`（16000）。主机读取各来源快照，汇总研究论点后调用小模型压缩生成研究摘要。研究输出不构成投资建议。超时 `5 * AGENT_MS`（600 秒） |
| `sessions.getStockMemory` | `{ sessionId: string }` | `StockMemory \| null` | 读取本地股票档案；`StockMemory` 为 `{ ids, text, edited }`，`ids` 非空、去重、数量不超过 `MAX_STOCK_SOURCES`（40），`text` 非空且不超过 `MAX_STOCK_MEMORY`。超时 `HOST_MS` |
| `sessions.setStockMemory` | `{ sessionId: string; memory: StockMemory \| null; revision: string }` | `void` | 处理器先调用 `assertUserWritable`；实现还要求会话属于用户来源、不是临时会话、未归档，且 `revision` 等于当前 `stockMemoryRevision ?? ''`，否则以 `invalid_params` 拒绝。写入非空档案会校验股票来源并生成新 `revision`；传 `null` 会清除档案与修订号。超时 `HOST_MS` |
| `sessions.setStockSessionDate` | `{ sessionId: string; meta: StockSessionDateMeta }` | `void` | `meta` 至少含 `tradeDate` 或 `phase` 之一；`tradeDate` 必须是合法的 `YYYY-MM-DD`；`phase` 取 `pre`、`intraday`、`post`、`event`。实现拒绝子代理会话与临时会话，只允许顶层项目会话；值未变化时直接返回，否则持久化并 `touch` 会话。超时 `AGENT_MS` |
| `sessions.answerStockHistory` | `{ sessionId: string; entryId: string; decision: StockHistoryDecision; targetSessionId?: string }` | `void` | `decision` 为 `deny`、`once` 或 `session`。目标条目必须是 `stock_history_access` 卡片且尚未作答；已有答案时返回 `not_found`，`reason` 为 `ALREADY_ANSWERED`。`deny` 记录到当前轮次的同查询拒绝集合；`once` / `session` 必须选定目标会话（只有唯一候选时可省略 `targetSessionId`），目标不能是当前会话且必须仍存在。超时 `AGENT_MS` |
| `sessions.revokeStockHistory` | `{ sessionId: string; targetSessionId?: string; entryId?: string }` | `void` | 给 `targetSessionId` 时撤销该目标的授权并更新相关卡片；只给 `entryId` 且该卡片已有 `selectedSessionId` 时撤销该目标；两者都未给时撤销该调用方全部历史会话授权。撤销原因记为 `user`，授权只存在于内存。超时 `AGENT_MS` |
| `sessions.searchStockHistoryCandidates` | `{ sessionId: string; query: StockHistoryQuery }` | `StockHistoryCandidate[]` | 本地用户专属搜索：`query` 可含 `stock`、`tradeDate`、`phase`、`sessionId`、`reason`；前四项至少一项有值，否则返回空数组。排除调用方自身、已归档、子代理、临时会话与正在准备的会话；按 `updatedAt` 倒序取前 20 条。候选只用于用户选择，不会发给模型。超时 `AGENT_MS` |

`StockHistoryQuery` 的字段为 `{ stock?, tradeDate?, phase?, sessionId?, reason? }`；`StockHistoryCandidate` 为 `{ sessionId, title, stockLabel, symbol?, tradeDate, phase?, updatedAt, turnCount, summary? }`。`StockHistoryDecision` 为 `'deny' | 'once' | 'session'`；完整作答状态还可能是 `'timeout' | 'cancelled' | 'no_match'`。撤销原因包括 `user`、`model_changed`、`provider_changed`、`account_changed`、`target_deleted`、`target_archived`、`caller_closed`。

**股票档案摘要与投递状态：**

`SessionSummary.stockMemory` 现在是可选的 `StockMemorySummary`：

```ts
{
  ids: string[]
  revision: string
  edited: boolean
  status: 'pending' | 'sent' | 'failed'
}
```

- `status` 使用 `StockDeliveryStatus`，只有 `pending`、`sent`、`failed` 三个值。`edited` 是独立的布尔字段，不再编码为状态值；旧页面中的 `edited` / `synced` 状态不应再作为当前协议的发送状态理解。
- `sent`：当前 `stockMemoryRevision` 与本次活动投递的 `sentMemoryRevision` 匹配，表示这一版档案已发送给 Agent。
- `failed`：当前修订号匹配最近一次投递失败记录。
- `pending`：其余情况，表示当前修订号尚未确认送达。
- `revision` 是并发修改校验与投递比对的依据；摘要只在记录存在股票档案时携带该对象。

`SessionSummary.stockProfile` 是可选的 `StockProfileDeliverySummary`，只有任一字段存在时才出现：

- `sentKey`：本次活动投递已发送的股票档案内容键；
- `failedKey`：最近一次投递失败的档案内容键；
- `readFailed: true`：读取当前股票档案失败，因此没有可发送的内容键。

`SessionSummary.stockSessionDate` 是可选的 `StockSessionDateMeta`，表示该会话显式保存的交易日与阶段归属；可能只含 `tradeDate`、只含 `phase`，或两者都有。若未保存，客户端不应假定字段存在；主机在需要归属时会用会话创建时间推导默认交易日与阶段。

**本节来源**
- [agent-host.ts:2442-2463](file://src/shared/agent-host.ts#L2442-L2463)
- [agent-host.ts:3154-3173](file://src/shared/agent-host.ts#L3154-L3173)
- [agent-host.ts:1109-1116](file://src/shared/agent-host.ts#L1109-L1116)
- [stock-memory.ts:1-50](file://src/shared/stock-memory.ts#L1-L50)
- [thread.ts:1400-1444](file://src/shared/thread.ts#L1400-L1444)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)
- [ashare-stocks.ts:637-667](file://src/shared/ashare-stocks.ts#L637-L667)
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [validate.ts:4660-4714](file://src/agent-host/validate.ts#L4660-L4714)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)
- [host.ts:7754-7761](file://src/agent-host/host.ts#L7754-L7761)
- [sessions.ts:3230-3262](file://src/agent-host/sessions.ts#L3230-L3262)
- [sessions.ts:5282-5337](file://src/agent-host/sessions.ts#L5282-L5337)
- [sessions.ts:5464-5509](file://src/agent-host/sessions.ts#L5464-L5509)
- [sessions.ts:5540-5577](file://src/agent-host/sessions.ts#L5540-L5577)
- [sessions.ts:11254-11354](file://src/agent-host/sessions.ts#L11254-L11354)

## HOST_METHODS 白名单与端口调用语义

### 三层强制

方法从"想调用"到"被允许执行"要穿过三道闸门，任何一道缺失都会失败：

1. **类型层**：`HostMethod = keyof HostContract`。`PortHub` 用映射类型 `Handlers` 与 `Validators` 要求"每一个 `HostMethod` 都必须有处理器与校验器"，因此新增契约条目后若忘记实现，TypeScript 直接报错。超时表 `HOST_REQUEST_LIMITS` 也以 `Record<HostMethod, number | null>` 声明，新增方法同样需要登记超时策略。
2. **客户端白名单**：`PortClient` 构造时接收 `methods`，预加载层传入的正是 `HOST_METHODS`。`request` 与 `notify` 在发送前先做 `includes` 判断，不在白名单内立即以 `unknown_method` 拒绝，消息根本不会发出。
3. **服务端白名单**：`PortHub` 在模块加载时把 `HOST_METHODS` 固化为 `Set`，收到请求后再校验一次；不在集合内回 `unknown_method`。

`HOST_METHODS` 以 `as const satisfies readonly HostMethod[]` 声明，这一写法同时保证两件事：数组元素被推断为字面量联合，且每个元素确实存在于 `HostContract`。股票研究相关的七个方法全部登记在白名单中，并分为两个区段：

- 股票档案与摘要：`sessions.summarizeStock`、`sessions.getStockMemory`、`sessions.setStockMemory`、`sessions.setStockSessionDate`；
- 历史股票研究会话授权：`sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates`。

```mermaid
sequenceDiagram
    participant Page as "渲染进程调用方"
    participant Client as "PortClient"
    participant Hub as "PortHub"
    participant Handler as "host.ts 处理器"
    participant Svc as "领域服务"
    Page->>Client: request(method, params)
    Client->>Client: 白名单检查 / 启动超时计时
    alt 方法不在 methods
        Client-->>Page: unknown_method
    else 通过检查
        Client->>Hub: postMessage（request + id）
        alt 属于已移除方法
            Hub-->>Client: unavailable + 移除说明
        else 不在 HOST_METHODS
            Hub-->>Client: unknown_method
        else 正常方法
            Hub->>Handler: 校验参数并分发
            Handler->>Svc: 领域调用
            Svc-->>Handler: 结果
            Handler-->>Hub: result
            Hub-->>Client: response
            Client-->>Page: resolve
        end
    end
```

**图表来源**
- [port-client.ts](file://src/preload/port-client.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [index.ts](file://src/preload/index.ts)
- [agent-host.ts:3357-3830](file://src/shared/agent-host.ts#L3357-L3830)
- [host-request-limits.ts:152-155](file://src/shared/host-request-limits.ts#L152-L155)
- [host-request-limits.ts:445-447](file://src/shared/host-request-limits.ts#L445-L447)

### 未列入即 `unknown_method`

服务端把三种情况分开处理，错误码不同，客户端应对方式也不同：

| 情况 | 错误码 | 产生位置 | 含义 |
| --- | --- | --- | --- |
| 客户端方法表没有 | `unknown_method` | `PortClient.request` / `notify` | 当前预加载版本不认识该方法，通常意味着契约白名单漏登记 |
| 服务端白名单没有 | `unknown_method` | `PortHub.receive` | 主机版本不认识该方法，或契约与白名单不同步 |
| 已移除的插件方法 | `unavailable` | `PortHub.receive` | 方法曾存在但功能已移除，附带本地化的"已移除"说明 |
| 参数无法结构化克隆 | `invalid_params` | `PortClient.post` | 参数含函数、类实例等不可克隆值 |
| 参数校验失败 | `invalid_params` | `PortHub.dispatch` / 校验器 | 校验器抛出的错误会被包装为 `invalid_params` |
| 主机未运行 | `host_restarted` | `PortClient.request` | 连接处于失败态，需要重启主机 |
| 窗口被暂停 | `window_revoked` | `PortClient.request` | 需要重新加载页面 |
| 请求超时 | `timeout` | `PortClient.request` | 超过 `hostRequestLimit(method)` 给出的毫秒上限 |

`REMOVED_PLUGIN_METHODS` 恰好包含 8 个方法：`market.plugins`、`market.pluginDetails`、`market.pluginLogo`、`market.installPlugin`、`market.uninstallPlugin`、`market.setPluginEnabled`、`market.addMarketplace`、`market.removeMarketplace`。它们的管理对象是受管 Claude Code / Codex 插件，Kettu 已不再提供该能力；保留这份清单是为了让旧客户端得到一个**语义明确**的错误，而不是含糊的 `unknown_method`。

**本节来源**
- [agent-host.ts:3334-3355](file://src/shared/agent-host.ts#L3334-L3355)
- [agent-host.ts:3357-3830](file://src/shared/agent-host.ts#L3357-L3830)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [port-client.ts](file://src/preload/port-client.ts)

### 设备与窗口的差异：`deviceResult`

`DeviceResult<M>` 的定义是：若该方法声明了 `deviceResult`，配对的设备端口拿到的是它；否则与窗口相同，退回 `result`。因此：

- **窗口端口**：始终按 `HostResult<M>` 取结果。
- **设备端口**：优先按 `DeviceResult<M>` 取结果，字段可能更少或更保守。
- 是否声明 `deviceResult` 由方法自身决定，类型层不做统一约束；契约注释也会提示某些方法"配对设备不得在本机打开浏览器"之类的限制。

这种设计把"平台差异"下沉到单条契约，而不是在客户端做分支判断；调用方只需按 `AgentsApi.request` 的返回类型消费，差异由主机在服务端裁剪。

**本节来源**
- [agent-host.ts:3334-3341](file://src/shared/agent-host.ts#L3334-L3341)
- [rpc.ts](file://src/agent-host/rpc.ts)

### 参数校验器与超时表

参数校验器集中在 `src/agent-host/validate.ts`：

- `Validators` 映射类型要求每个 `HostMethod` 都有一个 `(params: unknown) => HostParams<M>` 的校验器；
- `createValidators(platform)` 创建整套校验器，`PortHub.dispatch` 在调用处理器之前执行 `validators[method](raw)`，非 `HostError` 的异常统一转成 `invalid_params`。

股票研究相关校验的要点：

- `sessions.create` 校验 `stockMemory` 时调用 `parseStockMemory`，要求 `ids` 合法、`text` 非空且不超长、`edited` 为布尔值；
- `sessions.summarizeStock` 使用 `validStockSources` 校验 `ids`，并把 `correction` 限制为长度不超过 `MAX_STOCK_MEMORY` 的可选字符串；
- `sessions.setStockMemory` 要求 `revision` 是不超过 64 字符的字符串，`memory` 为 `null` 或合法的 `StockMemory`；
- `sessions.setStockSessionDate` 把 `meta` 收窄为 `StockSessionDateMeta`：`tradeDate` 必须是有效日期，`phase` 必须是 `pre` / `intraday` / `post` / `event`，两者至少出现一个；
- `sessions.answerStockHistory` 校验 `decision` 只能是 `deny`、`once`、`session`，`entryId` 与会话 ID 受长度限制，`targetSessionId` 为可选字符串；
- `sessions.revokeStockHistory` 校验可选的 `targetSessionId` 与 `entryId`，两者分别受 ID 长度限制；
- `sessions.searchStockHistoryCandidates` 校验 `query.stock`（≤120）、`query.tradeDate`（≤16 且为有效日期）、`query.phase`（阶段枚举）、`query.sessionId`（会话 ID 长度）与 `query.reason`（≤300）；
- `sessions.show` 要求 `focused` 为布尔值，且 `sessionIds` 数量不超过 9；
- `sessions.retry` 通过 `optionalFlag` 接收 `resumePartial`；
- `sessions.switchAgent` 通过 `optionalFlag` 接收 `recoverTurn`，仅在为真时写入结果；
- `providers.test` 委托 `validateProviderTest` 校验 `ProviderTestInput`，返回结果类型为 `ProviderConnectionTestResult`。

请求超时由 `src/shared/host-request-limits.ts` 统一配置：

| 常量/方法 | 值 | 说明 |
| --- | --- | --- |
| `HOST_MS` | `30_000` 毫秒 | 仅依赖主机自身状态、文件或数据库的读取与轻量写入 |
| `AGENT_MS` | `120_000` 毫秒 | 等待 Agent 启动/响应、Git 或网络服务 |
| `NONE` | `null` | 长时间操作不限时，如安装、登录 |
| `sessions.summarizeStock` | `5 * AGENT_MS`（600 秒） | 需要读取多个股票来源快照并调用小模型生成研究摘要 |
| `sessions.getStockMemory`、`sessions.setStockMemory` | `HOST_MS` | 本地股票档案读写 |
| `sessions.setStockSessionDate` | `AGENT_MS` | 写入会话交易日与阶段归属，并触发会话状态刷新 |
| `sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates` | `AGENT_MS` | 处理历史股票研究会话授权卡片与本地候选搜索 |
| `sessions.create`、`sessions.retry`、`sessions.switchAgent` | `AGENT_MS` | 可能启动或驱动 Agent |
| `sessions.show` | `HOST_MS` | 更新前台展示状态 |
| `providers.test` | `AGENT_MS` | 探测模型服务商协议与连通性 |

`HOST_REQUEST_LIMITS` 的类型是 `Readonly<Record<HostMethod, number | null>>`，因此新增 Host 方法时若忘记补充超时配置，TypeScript 会报错。`hostRequestLimit(method)` 对未知方法返回 `null`。预加载层把 `hostRequestLimit` 作为 `limitMs` 传给 `PortClient`，超时会以 `timeout` 拒绝，晚到的应答被丢弃。

**本节来源**
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [validate.ts:4660-4714](file://src/agent-host/validate.ts#L4660-L4714)
- [stock-memory.ts:9-50](file://src/shared/stock-memory.ts#L9-L50)
- [host-request-limits.ts:152-155](file://src/shared/host-request-limits.ts#L152-L155)
- [host-request-limits.ts:445-447](file://src/shared/host-request-limits.ts#L445-L447)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [port-client.ts](file://src/preload/port-client.ts)

### 预加载层的调用细节

`src/preload/index.ts` 创建一个 `PortClient<HostEvent>`，传入 `label: 'agent host'`、`methods: HOST_METHODS`、`transport: hostTransport('agent-host')`、`lazy: false` 与 `limitMs: hostRequestLimit`，并把 `request` 绑定成 `AgentsApi['request']`。`lazy: false` 表示预加载阶段就申请端口，页面首次调用无需等待连接建立。

`PortClient` 的其余语义：

- 端口未就绪时请求进入队列，端口到达后按序发送；
- `limitMs` 可为每个方法定制超时，超时以 `timeout` 拒绝，晚到的应答被丢弃；
- `notify` 是单向消息，用于延迟敏感场景，没有应答槽位，失败也不抛出；
- `onEvent` 与 `onConnection` 都返回退订函数；`onConnection` 若已有当前状态会立即回调一次；
- `disconnect` 会关闭端口，把未完成请求以 `unavailable` 拒绝。

**本节来源**
- [index.ts](file://src/preload/index.ts)
- [port-client.ts](file://src/preload/port-client.ts)

## 事件契约

### 订阅建立与过滤

窗口或设备建立端口时，主机把通道交给 `PortHub.add`，可同时传入 `events` 与 `windowId`：

- 传了 `events`，`PortHub` 为该端口记录一个 `Set`，`send` 时若事件 `type` 不在集合内就跳过；
- 传了 `windowId`，该端口获得一个 `PatchPacer`，补丁按窗口节奏合并发送，并可通过 `setWindowPace` 动态调整；
- 端口关闭时 `release` 删除窗口映射、释放节流器、删除过滤集合，并回调 `closed(portId)`。

因此**过滤是端口级的、静态的、与端口同生命周期**：订阅建立时决定接收哪些 `type`，没有运行期"追加订阅"的入口；重连意味着新端口，需要重新声明过滤集合。

```mermaid
flowchart TD
    Start(["端口建立"]) --> HasEvents{"传入 events?"}
    HasEvents -->|是| StoreSet["记录过滤集合"]
    HasEvents -->|否| NoFilter["接收全部事件"]
    StoreSet --> HasWindow{"传入 windowId?"}
    NoFilter --> HasWindow
    HasWindow -->|是| MakePacer["创建补丁节流器"]
    HasWindow -->|否| Direct["直接发送"]
    MakePacer --> Ready(["端口就绪"])
    Direct --> Ready
    Ready --> Send{"发送事件"}
    Send --> Filter{"type 在过滤集合内?"}
    Filter -->|否| Drop["丢弃"]
    Filter -->|是| Pace{"有节流器?"}
    Pace -->|是| Enqueue["入队按节奏发送"]
    Pace -->|否| Emit["立即发送"]
    Enqueue --> Close(["端口关闭"])
    Emit --> Close
    Drop --> Close
    Close --> Release["释放过滤集合与节流器"]
```

**图表来源**
- [rpc.ts](file://src/agent-host/rpc.ts)
- [host.ts](file://src/agent-host/host.ts)

另有一个顺序保障：`sessions.open`、`sessions.snapshot`、`sessions.entry`、`sessions.requests` 等读取方法在回复之前会先冲刷对应会话（或全部）的补丁。这样客户端拿到的快照不会被"更早但尚未发出"的补丁穿插，避免出现"快照已含新内容、补丁又追加一遍"的重复。

### 事件族总表

| 族 | 事件 | 载荷 | 消费方应做什么 |
| --- | --- | --- | --- |
| 会话流式补丁 | `session.patches` | `batch: PatchBatch` | 按顺序把补丁应用到该会话缓存，不整页重读。股票档案卡、历史研究会话授权卡的更新也通过该事件送达 |
| 会话摘要 | `session.summary` | `summary: SessionSummary`，可选 `rev`；摘要可携带 `stockMemory`（`ids`、`revision`、`edited`、`status`）、`stockProfile`（`sentKey`、`failedKey`、`readFailed`）与 `stockSessionDate`（`tradeDate`、`phase`） | 更新列表中的会话摘要；用 `rev` 与增量修订对齐，并同步股票档案修订号、投递状态、档案读取状态与会话归属 |
| 会话移除 | `session.removed` | `sessionId`，可选 `rev` | 从列表移除并清理缓存 |
| 会话归还 | `session.returned` | `sessionId: string \| null` | 恢复被"放回"的会话；`null` 表示无具体会话 |
| 查看者 | `session.viewers` | `sessionId`、`viewers: SessionViewer[]` | 更新"还有谁在看"；接收方自身不在列表中 |
| Agent 状态 | `agent.status`、`agent.removed`、`agent.options` | `AgentStatus`、`AgentId`、`AgentOptions` | 更新侧栏状态、移除项、模型与选项菜单 |
| 登录链接 | `agents.signInLink` | `agentId`、`url` | 仅发给发起 `agents.authenticate` 的端口，用于在设备侧打开登录页 |
| 项目 | `projects.changed` | `projects: Project[]`，可选 `noProject` | 整表替换项目缓存；`noProject` 缺失表示主机不支持"无项目"置顶 |
| 环境 | `environment.changed` | `info: EnvironmentInfo` | 刷新环境信息展示 |
| 文件 | `files.changed` | `projectPath` | 仅发给监听该项目文件的端口；重新拉取列表与已读文件 |
| 用量 | `usage.changed`、`usage.status` | 无载荷 / `UsageStatus` | 前者是"数字变了，请重读"，后者直接替换状态 |
| 市场 | `market.keysChanged`、`market.discoveryChanged`、`market.skillTerminalChanged`、`market.mcpCheckChanged`、`market.mcpToolsChanged`、`market.connectionChanged` | 各带 `serverId`、`check`、`changes`、`connection`、`loginId`、`error` 等 | 按需重读对应面板；连接类事件可关闭进行中的连接流程 |
| 设置 | `settings.open` | `section`、`item`、`row` | 在显示该会话的窗口中打开设置并定位到行 |
| 插件 | `plugins.changed` | 无载荷 | 已安装插件发生变化，重新读取列表 |
| 记忆 | `memory.changed` | 无载荷 | 记忆或其开关变化，重新读取 |
| 空闲释放 | `idleRelease.changed` | `IdleReleaseState` | 更新空闲释放状态 |
| 主机负载 | `host.load` | `HostLoad` | 仅发给 `host.load.watch` 过的端口 |
| 产物 | `artifacts.changed`、`artifacts.version`、`artifacts.seen`、`artifacts.syncStopped`、`artifacts.writing`、`artifacts.activity`、`artifacts.comments`、`artifacts.canvas`、`artifacts.runtime`、`artifacts.consentAsked`、`artifacts.consentSettled`、`artifacts.consentsChanged` | 版本号、写入位置、查看者与客户端、`CanvasEvent`、流式应答、授权询问等 | 列表类重读；画布按操作顺序应用；流式应答按 `stream` 匹配；授权事件驱动页面重载 |
| 例程与任务 | `routine.changed`、`routine.removed`、`routine.run`、`task.changed`、`task.removed` | `RoutineView`、`routineId`、`RoutineRun`、`TaskView`、`taskId` | 单项更新或移除，不必整表重读 |
| 工作流 | `workflows.changed`、`workflows.suggestion` | 无载荷 / `WorkflowSuggestion` | 库或设置变化则重读；建议卡按载荷更新 |
| 机器人 | `bot.changed`、`bot.removed`、`bot.request`、`bot.memoryProposals`、`bot.channelsChanged`、`bot.targetsChanged` | `BotView`、`botId`、`BotRequest`、`BotMemoryProposal[]`、`BotChannelView[]` | 单项替换、移除、待办刷新、频道状态刷新 |
| 提供商 | `providers.changed`、`agentProviders.changed` | 无载荷 / `agentId` | 重读提供商配置或该 Agent 的绑定 |
| 浏览器 | `browser.tabs`、`browser.call`、`browser.originDecided`、`browser.turnEnded`、`browser.askAnswered` | 标签页、调用、站点决策、结束与作答 | 标签页替换；其余为请求/应答配对 |

有三类事件刻意设计为"信号事件"：`usage.changed`、`plugins.changed`、`memory.changed`、`workflows.changed`、`providers.changed`、`artifacts.changed`、`bot.targetsChanged` 都无载荷，含义是"你看的那份数据已经过期，请重读"。这样做避免了在事件里复制大对象，代价是消费方必须做去重与节流。

**股票研究没有独立的推送事件。** 会话摘要变化通过 `session.summary` 携带最新的 `stockMemory` / `stockProfile` / `stockSessionDate`；历史研究会话授权卡是线程条目，其作答、选择目标、候选刷新与撤销都通过 `session.patches` 中的 `entry.update` 送达：

- 作答时更新 `decision`、`selectedSessionId` 与可能的 `candidates`；
- 撤销时写入 `revoked: true` 与 `revokedReason`。

因此渲染层只需沿用会话补丁的合并逻辑，不应等待额外的股票专用事件。

**本节来源**
- [agent-host.ts:3846-3947](file://src/shared/agent-host.ts#L3846-L3947)
- [agent-host.ts:1109-1116](file://src/shared/agent-host.ts#L1109-L1116)
- [sessions.ts:3230-3262](file://src/agent-host/sessions.ts#L3230-L3262)
- [sessions.ts:5339-5382](file://src/agent-host/sessions.ts#L5339-L5382)
- [sessions.ts:5081-5105](file://src/agent-host/sessions.ts#L5081-L5105)
- [thread.ts:1438-1444](file://src/shared/thread.ts#L1438-L1444)
- [rpc.ts](file://src/agent-host/rpc.ts)

### 与 `AgentsApi` 的关系

渲染进程只看到 `AgentsApi` 四件事：

- `request(method, params)`：类型安全的调用入口；
- `onEvent(listener)`：返回退订函数；
- `onConnection(listener)`：先给当前状态，再在每次变化时回调；
- `restart()`：仅在主机因反复崩溃而失败后重新启动，其他情况无操作。

事件监听与连接状态监听是两条独立通道：事件不会因为"刚刚重连"而补发，连接状态也不会告诉客户端"漏了哪些事件"。这正是下一节增量同步存在的理由。

**本节来源**
- [agent-host.ts:3963-3968](file://src/shared/agent-host.ts#L3963-L3968)
- [port-client.ts](file://src/preload/port-client.ts)

## 增量同步：SessionListDelta 与 SessionViewer

### `SessionListDelta` 的四个字段

`sessions.list` 的增量结果为 `SessionListDelta`，四个字段语义如下：

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| `revision` | `number` | 主机当前列表修订号，单调递增；客户端保存后作为下次请求的 `since` |
| `full` | `boolean` | 为 `true` 表示已回退全量列表，客户端应以 `changed` 全量替换本地缓存 |
| `changed` | `SessionSummary[]` | `full` 为真时是全部符合条件的会话摘要；否则仅含修订号大于 `since` 的变更会话 |
| `removed` | `string[]` | 修订号大于 `since` 且已删除的会话 ID；`full` 为真时为空数组 |

`changed` 中的每个 `SessionSummary` 都可能携带股票相关字段：

- `stockMemory?: StockMemorySummary`：`ids`、`revision`、`edited`、`status`（`pending` / `sent` / `failed`）；
- `stockProfile?: StockProfileDeliverySummary`：`sentKey`、`failedKey`、`readFailed`；
- `stockSessionDate?: StockSessionDateMeta`：`tradeDate`、`phase`。

客户端合并摘要时应把这些字段一并更新。若某个字段省略，表示该主机不提供该能力，或该会话当前没有对应状态；不得把省略当作"已清空"。

合并规则可以精确表述为：

1. 若 `full === true`：清空本地缓存，用 `changed` 重建；忽略 `removed`（契约保证其为空）。
2. 若 `full === false`：按 `id` 对 `changed` 做插入或覆盖，再删除 `removed` 中列出的 ID。
3. 无论哪种情况，都把 `revision` 保存为新的游标，下次请求带上 `since = revision`。
4. 不得把 `changed` 当作全量——这是最常见的错误；只有 `full` 为真才是全量。
5. `removed` 与 `changed` 可能同时非空：先覆盖再删除，或先删除再覆盖，只要保证同一 ID 不同时出现在两边（契约未承诺互斥，客户端应做防御）。

```mermaid
flowchart TD
    Req(["sessions.list(since)"]) --> Resp["收到 SessionListDelta"]
    Resp --> IsFull{"full 为真?"}
    IsFull -->|是| Replace["用 changed 全量替换缓存"]
    IsFull -->|否| Upsert["按 id 合并 changed"]
    Upsert --> Remove["删除 removed 中的 id"]
    Replace --> Save["保存 revision 作为新 since"]
    Remove --> Save
    Save --> Done(["完成"])
```

**图表来源**
- [agent-host.ts:3832-3844](file://src/shared/agent-host.ts#L3832-L3844)
- [agent-host.ts:1109-1116](file://src/shared/agent-host.ts#L1109-L1116)

### `SessionViewer` 的 host / device 区分

`SessionViewer` 是一个判别联合：

- `{ kind: 'host' }`：主机自身的窗口作为一个查看者；
- `{ kind: 'device'; id: string; name: string }`：一台配对设备，带稳定 ID 与展示名。

`session.viewers` 的语义是"**把该会话放在前端的其他查看者**"：接收方自己的电脑或设备不会出现在列表中。因此 UI 不应把列表长度当作"含自己"的计数，也不应尝试在列表中查找自己。

同一套类型还复用于 `artifacts.activity.clients`，那里在 `SessionViewer` 之上追加 `page` 字段，表示每个查看者停留在产物的哪一页。渲染层可以据此实现"多端同步翻页提示"，但要注意 `artifacts.activity` 是发给所有端口的，接收方需要按 `id` 区分是哪个产物。

**本节来源**
- [agent-host.ts:3832-3844](file://src/shared/agent-host.ts#L3832-L3844)
- [agent-host.ts:3878-3890](file://src/shared/agent-host.ts#L3878-L3890)

## 完整示例：新增一个 Host 方法与一个 HostEvent

以下示例假设新增 `projects.setNote`：参数为 `{ path: string; note: string | null }`，结果为 `void`，用于给项目写一段本地备注。所有步骤都对应仓库中的真实文件位置；示例本身不代表该方法已经存在。

### 新增方法的七步

```mermaid
flowchart LR
    A["1 契约条目<br/>agent-host.ts HostContract"] --> B["2 白名单<br/>HOST_METHODS"]
    B --> C["3 超时<br/>host-request-limits.ts"]
    C --> D["4 参数校验<br/>validate.ts"]
    D --> E["5 处理器<br/>agent-host/host.ts"]
    E --> F["6 客户端调用<br/>PortClient / AgentsApi"]
    F --> G["7 Store 消费与测试"]
```

**图表来源**
- [agent-host.ts:1504-3341](file://src/shared/agent-host.ts#L1504-L3341)
- [agent-host.ts:3357-3830](file://src/shared/agent-host.ts#L3357-L3830)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)

**第 1 步：在 `HostContract` 增加条目。** 位置选在项目族区段，紧跟 `projects.update` 之类的写方法，保持同族相邻。条目形如键 `'projects.setNote'`，值为 `{ params: { path: string; note: string | null }; result: void }`。若该方法对设备要返回更保守的结果，可在此处追加 `deviceResult`。

**第 2 步：加入 `HOST_METHODS`。** 在 3357–3830 行的数组中、`projects.*` 分组内加入同一个字符串。数组声明为 `as const satisfies readonly HostMethod[]`，所以拼写错误会立即在编译期暴露。只有加入这一行，客户端与服务端两侧的白名单才会同时放行。

**第 3 步：登记请求超时。** 在 `src/shared/host-request-limits.ts` 的 `HOST_REQUEST_LIMITS` 中为 `'projects.setNote'` 选择 `HOST_MS`、`AGENT_MS` 或 `NONE`。该表是 `Record<HostMethod, number | null>`，漏写会导致 TypeScript 报错；预加载层的 `PortClient` 会通过 `hostRequestLimit(method)` 自动使用该值。

**第 4 步：补齐参数校验。** `src/agent-host/validate.ts` 的 `createValidators(platform)` 返回 `{ [M in HostMethod]: (params: unknown) => HostParams<M> }`。新增 `'projects.setNote'` 校验器，把 `unknown` 收窄为契约参数：`path` 必须是非空字符串，`note` 必须是字符串或 `null`；非法输入应抛 `invalidParams(...)`。`PortHub.dispatch` 在进入处理器前调用校验器，非 `HostError` 异常会被统一包装为 `invalid_params`。

**第 5 步：在 `src/agent-host/host.ts` 的方法表实现。** 该文件约 6700 行起是处理器表，形如以方法名字面量为键、接收 `(params, { portId })` 的函数；`sessions.*` 的写方法普遍先调用 `sessions.assertUserWritable` 再落到领域服务。新方法应：解构 `path` 与 `note`；调用项目服务写入；成功后通过 `hub.broadcast` 发出项目变化事件（见下）；失败时抛出 `HostError`，由 `toPortError` 转成带错误码的端口错误。

**第 6 步：客户端调用。** 预加载层无需逐方法改动：`PortClient` 的白名单直接引用 `HOST_METHODS`，超时直接引用 `hostRequestLimit`，新增条目自动生效。渲染进程通过 `AgentsApi.request('projects.setNote', { path, note })` 调用，返回类型由 `HostResult<'projects.setNote'>` 推出为 `void`。若在调用侧需要兼容旧主机，可参考既有做法：捕获 `portErrorCode(error) === 'unknown_method'` 后降级而不是报错。

**第 7 步：Store 消费与测试。** 成功的写入应触发 `projects.changed`，由项目 Store 整表替换；也可以新增专用事件（见下）。测试建议放在 `src/agent-host/rpc.test.ts`（白名单、未知方法、已移除方法、错误映射）与 `src/agent-host/integration/host-basics.test.ts`（端到端调用与事件到达）；涉及新校验规则时，同时补充 `src/agent-host/validate.test.ts`。

### 股票研究类新增方法的落地清单

新增一个股票研究方法时，仍沿用上述七步，只是落点不同：

1. **契约**：股票档案与摘要方法放在 `HostContract` 的 `sessions.*` 检索区段；历史研究会话授权方法放在审批/应答区段。
2. **白名单**：股票档案方法加入 3490–3493 附近，授权方法加入 3784–3786 附近。
3. **超时**：在 `HOST_REQUEST_LIMITS` 中按操作性质选择 `HOST_MS`、`AGENT_MS` 或 `5 * AGENT_MS`；当前股票档案读写为 `HOST_MS`，股票会话归属与历史授权为 `AGENT_MS`，研究摘要为 `5 * AGENT_MS`。
4. **校验**：日期使用 `isValidTradeDate`，阶段使用 `isStockSessionPhase`，决策使用显式枚举；所有 ID 与文本都要有长度上限。
5. **处理器**：股票档案与摘要处理器位于 `host.ts` 约 6731–6740 行，历史会话授权处理器位于约 7754–7761 行；领域实现位于 `sessions.ts`。
6. **客户端**：调用方通过 `AgentsApi.request` 直接用方法名字面量，无需改动预加载层。
7. **Store 与测试**：摘要变化通过 `session.summary` 消费，卡片变化通过 `session.patches` 消费；股票授权测试应覆盖"先到先得""唯一候选可省略目标""不能选择当前会话""撤销后再次读取需重新授权"。

**本节来源**
- [agent-host.ts:2442-2463](file://src/shared/agent-host.ts#L2442-L2463)
- [agent-host.ts:3154-3173](file://src/shared/agent-host.ts#L3154-L3173)
- [agent-host.ts:3490-3493](file://src/shared/agent-host.ts#L3490-L3493)
- [agent-host.ts:3784-3786](file://src/shared/agent-host.ts#L3784-L3786)
- [host-request-limits.ts:152-155](file://src/shared/host-request-limits.ts#L152-L155)
- [host-request-limits.ts:445-447](file://src/shared/host-request-limits.ts#L445-L447)
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [validate.ts:4660-4714](file://src/agent-host/validate.ts#L4660-L4714)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)
- [host.ts:7754-7761](file://src/agent-host/host.ts#L7754-L7761)

### 新增 `HostEvent` 的五步

假设新增 `projects.noteChanged`，载荷为 `{ path: string; note: string | null }`。

1. **扩展联合**：在 `HostEvent`（3846–3947 行）中加入 `{ type: 'projects.noteChanged'; path: string; note: string | null }`。判别字段必须是字面量 `type`，否则 `PortHub.send` 的过滤逻辑无法工作。
2. **发送事件**：在写入成功的处理器里用 `hub.broadcast(event)` 广播，或用 `hub.send(portIds, event)` 定向发送；后者会自动应用各端口的 `events` 过滤与窗口节流。
3. **过滤集合**：任何在建立端口时传入 `events` 白名单的订阅方，都必须把新 `type` 加入自己的列表，否则收不到。仓库中已有这种模式：岛屿面板用一份独立的方法白名单做能力裁剪，读取侧再按同一名单判定。
4. **渲染消费**：Store 的 `onEvent` 分支按 `type` 分派；若事件是"信号事件"，只标记过期并触发一次重读，避免高频重读。
5. **测试**：至少覆盖"事件能到达订阅者""未订阅该 type 的端口收不到""重连后新端口重新声明过滤集合"三种情形。

```mermaid
sequenceDiagram
    participant UI as "设置页"
    participant Client as "PortClient"
    participant Hub as "PortHub"
    participant Handler as "projects.setNote 处理器"
    participant Store as "项目 Store"
    UI->>Client: request('projects.setNote', params)
    Client->>Hub: request
    Hub->>Handler: 校验后执行
    Handler->>Handler: 写入本地项目文件
    Handler->>Hub: broadcast(projects.noteChanged)
    Handler-->>Hub: result
    Hub-->>Client: response
    Hub-->>Store: event（按过滤集合）
    Client-->>UI: resolve
    Store->>Store: 合并备注或标记重读
```

**图表来源**
- [agent-host.ts:3846-3947](file://src/shared/agent-host.ts#L3846-L3947)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [host.ts:6731-6740](file://src/agent-host/host.ts#L6731-L6740)
- [host-feed.ts](file://src/main/island/host-feed.ts)

**本节来源**
- [agent-host.ts:1504-3341](file://src/shared/agent-host.ts#L1504-L3341)
- [agent-host.ts:3357-3830](file://src/shared/agent-host.ts#L3357-L3830)
- [agent-host.ts:3846-3947](file://src/shared/agent-host.ts#L3846-L3947)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [port-client.ts](file://src/preload/port-client.ts)

## 常见问题

### 症状：调用返回 `unknown_method`

按可能性从高到低排查：

1. **契约有、白名单无**：只在 `HostContract` 加了条目，忘记加入 `HOST_METHODS`。类型层不会报错（`satisfies` 只校验元素合法性，不校验完整性），但运行期客户端与服务端两份白名单都会拒绝。
2. **白名单有、处理器无**：`Handlers` 映射类型会报错，通常不会漏到运行期；若通过类型断言绕过，则运行期会因缺少处理器失败。
3. **客户端预加载版本旧**：`PortClient` 的白名单来自打包时的 `HOST_METHODS`，页面更新而预加载未更新时会出现"服务端支持、客户端拒绝"。
4. **主机版本旧**：服务端 `Set` 来自主机进程的 `HOST_METHODS`，出现"客户端支持、服务端拒绝"。

仓库中已有正确的兼容处理范式：队列撤回会先判断错误码是否为 `unknown_method`，是则按旧主机降级；浏览器标签页 Store 会记录"哪些主机在当前连接上以 `unknown_method` 回答过"，避免反复重试。新增调用可沿用同一模式。对股票新方法尤其常见：旧主机不认识 `sessions.setStockSessionDate`、`sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates`，调用方应按 `unknown_method` 降级，而不是把它当成业务失败。

**本节来源**
- [port-client.ts](file://src/preload/port-client.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [queue-undo.ts](file://src/renderer/src/features/session/queue-undo.ts)
- [session-browser-tabs.ts](file://src/renderer/src/stores/session-browser-tabs.ts)

### 症状：参数传过去"变形"了

端口消息使用结构化克隆，不是纯 JSON 序列化，但仍然不能传函数、DOM 节点、类实例的方法，也不能依赖原型链。常见坑：

- 传 `undefined` 作为"删除"语义：结构化克隆会保留 `undefined`，但多数校验器只接受显式 `null`，应按契约使用 `null`；
- 传 `Date`、`Map`、`Set`：结构化克隆能复制，但契约通常声明为数字或普通对象，跨版本容易不一致；
- 传不可克隆对象：`postMessage` 抛错，`PortClient` 以 `invalid_params` 拒绝，消息不会到达主机；
- 把校验推迟到业务层：`Validators` 接收的是 `unknown`，必须在入口收窄，否则类型断言会掩盖真实数据问题。

股票相关的具体注意点：

- 股票档案的 `ids` 必须是去重、非空且数量受限的字符串数组，不能把 `undefined` 当作空数组传入；
- `sessions.setStockSessionDate` 的 `meta` 不能传空对象，至少要有 `tradeDate` 或 `phase`；
- `sessions.answerStockHistory` 的 `decision` 必须是三个字面量之一，`targetSessionId` 只有在需要指定目标时才传；
- `sessions.searchStockHistoryCandidates` 的 `query` 如果四个过滤条件全空，会得到空数组，而不是"全部会话"。

**本节来源**
- [port-client.ts](file://src/preload/port-client.ts)
- [validate.ts:2843-2888](file://src/agent-host/validate.ts#L2843-L2888)
- [validate.ts:4660-4714](file://src/agent-host/validate.ts#L4660-L4714)
- [stock-memory.ts:27-50](file://src/shared/stock-memory.ts#L27-L50)

### 症状：`sessions.setStockMemory` 返回 `invalid_params`

先确认错误来源，常见情况有三类：

1. **`revision` 过期**：客户端持有的 `revision` 与主机当前 `stockMemoryRevision ?? ''` 不一致，说明股票档案已被其他窗口或设备改动，必须重新读取 `sessions.getStockMemory` 或最新 `SessionSummary.stockMemory.revision` 后再提交；
2. **会话不可写**：`sessions.assertUserWritable` 会拦截只读的 `bot_work` 会话；实现层面还会拒绝非用户来源、临时会话或已归档会话；
3. **档案内容非法**：`ids` 不满足股票来源规则，或 `text` 超过 `MAX_STOCK_MEMORY`。此时应按契约重新构造 `StockMemory`，或在不需要档案时显式传 `null`。

**本节来源**
- [host.ts:6734-6737](file://src/agent-host/host.ts#L6734-L6737)
- [sessions.ts:11258-11287](file://src/agent-host/sessions.ts#L11258-L11287)
- [validate.ts:2853-2862](file://src/agent-host/validate.ts#L2853-L2862)
- [stock-memory.ts:1-50](file://src/shared/stock-memory.ts#L1-L50)

### 症状：股票档案摘要状态看起来"不对"

当前 `SessionSummary.stockMemory.status` 只有三个值，且 `edited` 是独立字段：

| 观察 | 含义 | 处理 |
| --- | --- | --- |
| `status: 'sent'` | 当前 `revision` 已作为这一版档案发送给 Agent | 正常，无需处理 |
| `status: 'failed'` | 当前 `revision` 的最近一次投递失败 | 检查 `stockProfile.failedKey` 与 `stockProfile.readFailed`；修正档案或来源后重新写入 |
| `status: 'pending'` | 当前 `revision` 尚未确认送达 | 等待下一次轮次，或确认 Agent 是否需要重新启动 |
| `edited: true` | 档案被用户编辑过 | 这是独立标记，不代表同步状态；不要据此推断已发送或已同步 |
| `stockProfile.readFailed: true` | 读取档案失败，没有可发送内容 | 检查工作区根目录或用户数据目录中的档案文件是否可读 |

旧协议中的 `edited` / `synced` 状态值已不再用于 `SessionSummary.stockMemory.status`。若代码仍在比较这些值，应改为读取 `edited` 布尔字段，并用 `pending` / `sent` / `failed` 判断投递状态。

**本节来源**
- [stock-memory.ts:9-25](file://src/shared/stock-memory.ts#L9-L25)
- [agent-host.ts:1109-1116](file://src/shared/agent-host.ts#L1109-L1116)
- [sessions.ts:3230-3262](file://src/agent-host/sessions.ts#L3230-L3262)

### 症状：`sessions.answerStockHistory` 返回 `not_found`

历史研究会话授权卡片可能已经被别的窗口或设备作答。实现会在以下情况返回 `not_found`：

- 目标条目不存在，或不是 `stock_history_access` 卡片；
- 卡片已有 `decision`，或等待槽位已经消失；此时附加 `reason: 'already_answered'`。

处理方式：

1. 不要重试同一个 `entryId`；应先从 `session.patches` 读取该条目的最新状态；
2. 若卡片已作答，按最新 `decision`、`selectedSessionId` 与 `candidates` 更新界面；
3. 若卡片已被撤销，等待新的授权卡片，而不是复用旧卡片；
4. 选择目标时若候选只有一个，可以省略 `targetSessionId`；候选不止一个时必须显式指定，且不能指定当前会话。

**本节来源**
- [sessions.ts:5464-5509](file://src/agent-host/sessions.ts#L5464-L5509)
- [sessions.ts:5339-5382](file://src/agent-host/sessions.ts#L5339-L5382)
- [thread.ts:1400-1444](file://src/shared/thread.ts#L1400-L1444)

### 症状：`sessions.searchStockHistoryCandidates` 返回空数组

常见原因：

- `query` 里的 `stock`、`tradeDate`、`phase`、`sessionId` 全为空，方法直接返回空数组；
- 只按会话 ID 搜索，但该 ID 就是当前会话，或该会话不存在；
- 候选被排除：已归档、子代理、临时会话、正在准备的会话不会出现在结果中；
- 股票条件过窄：代码匹配或标签/标题/文件夹名匹配都不成立；
- 结果被截断：只返回最近更新的前 20 条。

先用更宽的 `stock` 或 `tradeDate` 条件重试，再按 `sessionId` 精确选择。

**本节来源**
- [sessions.ts:5282-5337](file://src/agent-host/sessions.ts#L5282-L5337)
- [validate.ts:4685-4714](file://src/agent-host/validate.ts#L4685-L4714)

### 症状：重连后事件被重复应用

事件只发给**当时已注册**的端口：`PortHub.send` 遍历当前 `ports`，端口关闭即 `release` 并删除过滤集合。由此可得两条实践规则：

1. **重连后先重读，再应用事件**：用 `sessions.list` 的增量结果、`sessions.snapshot` 或各列表方法重建基线，不要假设主机补发了离线期间的事件。
2. **应用事件要幂等**：`session.patches` 可能在"快照冲刷"边界附近与快照内容重叠；`session.summary`、`session.removed` 带 `rev`，可用于判断事件是否已包含在刚应用的全量里。对无载荷的信号事件，只需去抖后重读一次。

涉及股票档案时：

- 若 `session.summary.stockMemory.revision` 比本地旧，不应覆盖较新的本地草稿；
- 投递状态以摘要中的最新 `status` 为准，不要用旧的 `sent` / `failed` 推断当前是否已发送；
- 历史研究会话授权卡是线程条目，撤销和作答都通过补丁到达；重连后应以新的 `session.snapshot` 或补丁基线为准，不要重复应用旧补丁。

**本节来源**
- [rpc.ts](file://src/agent-host/rpc.ts)
- [agent-host.ts:3832-3844](file://src/shared/agent-host.ts#L3832-L3844)
- [sessions.ts:3230-3262](file://src/agent-host/sessions.ts#L3230-L3262)

### 症状：`host_restarted` 之后界面数据全是旧的

`host_restarted` 由 `PortClient` 在连接状态为 `failed` 时直接拒绝，表示主机未运行，而不是方法本身失败。正确处理顺序：

1. 通过 `onConnection` 监听状态变化，进入失败态时停止轮询与写入；
2. 调用 `AgentsApi.restart()` 尝试重启主机（仅在主机因反复崩溃而失败时有效）；
3. 重启成功后新端口建立，`onEvent` 与 `onConnection` 的旧订阅仍然有效，但**数据必须重读**：主机内存中的状态已丢失，继续使用旧缓存会显示已不存在的会话或产物；
4. 若状态是 `revoked`，说明窗口访问被暂停，只能提示用户重新加载页面。

股票相关状态尤其要注意：历史研究会话授权只保存在主机内存中，`host_restarted` 后授权与等待中的卡片都会消失；股票档案本身是本地文件，重新读取 `sessions.getStockMemory` 即可恢复，但会话摘要中的投递状态需要等主机重新计算。

**本节来源**
- [port-client.ts](file://src/preload/port-client.ts)
- [agent-host.ts:3963-3968](file://src/shared/agent-host.ts#L3963-L3968)
- [sessions.ts:2609-2613](file://src/agent-host/sessions.ts#L2609-L2613)

### 症状：某个 Store 在切换主机后串数据

大多数主机 API 的 ID 只在单台主机内唯一。渲染层 Store 普遍以"主机 + 实体 ID"为键，并在合并前判断当前主机是否在已知主机集合中。新增 Store 时应遵循同样规则：缓存键包含主机维度，事件到达时先校验主机仍在集合内，再合并。股票档案与历史会话授权的会话 ID 同样只在单台主机内唯一，不能跨主机复用。

**本节来源**
- [sessions.ts（渲染进程 Store）](file://src/renderer/src/stores/sessions.ts)

## 依赖关系与性能考量

### 依赖方向

```mermaid
graph LR
    SHARED["shared/agent-host.ts<br/>契约 + 白名单 + 事件"]
    LIMITS["shared/host-request-limits.ts<br/>方法超时"]
    RPC["agent-host/rpc.ts"]
    VALIDATE["agent-host/validate.ts"]
    HOST["agent-host/host.ts"]
    PRELOAD["preload/port-client.ts"]
    BRIDGE["preload/index.ts"]
    RENDERER["renderer stores"]
    SHARED --> LIMITS
    SHARED --> RPC
    SHARED --> VALIDATE
    SHARED --> HOST
    SHARED --> PRELOAD
    VALIDATE --> RPC
    RPC --> HOST
    PRELOAD --> BRIDGE
    BRIDGE --> RENDERER
```

依赖方向是单向的：`shared` 不依赖主进程或渲染进程；`agent-host` 与 `preload` 都只依赖 `shared`；渲染进程只依赖预加载暴露的 API。这个方向保证了契约可以被三端同时编译校验，也意味着**任何契约改动都必须同步三端**，否则会在编译期或运行期的白名单处分叉。

**图表来源**
- [agent-host.ts:1-240](file://src/shared/agent-host.ts#L1-L240)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [index.ts](file://src/preload/index.ts)

### 性能要点

- **补丁节流**：窗口端口通过 `PatchPacer` 合并 `session.patches`，节奏可按窗口调整；没有窗口标识的端口直接发送。
- **回复前冲刷**：读取类方法在回复前冲刷对应会话补丁，保证快照与补丁的顺序，代价是一次同步发送。
- **过滤降低扇出**：`events` 白名单在 `send` 的入口处短路，避免把无关事件序列化到每个端口。
- **信号事件优于大载荷**：`usage.changed`、`plugins.changed` 等不携带数据，把"传输成本"换成"一次按需重读"，适合变化频繁但读取昂贵的面板。
- **增量列表优于全量**：`sessions.list` 的 `revision` / `full` / `changed` / `removed` 让常规刷新只传输变化项；只有主机判断无法增量时才回退 `full`。
- **超时可分方法配置**：`hostRequestLimit` 按方法读取 `HOST_REQUEST_LIMITS`；普通主机读取默认 30 秒，依赖 Agent 的请求默认 120 秒，`sessions.summarizeStock` 因需要汇总多个股票来源并调用小模型而放宽到 `5 * AGENT_MS`（600 秒），避免长任务被统一超时误杀。
- **本地候选搜索有界**：`sessions.searchStockHistoryCandidates` 只在本地遍历记录，排除不适用会话后按更新时间倒序取前 20 条，不调用模型，也不触发远端请求。
- **授权状态不落盘**：历史股票研究会话授权只存在于主机内存，避免把临时读取权限持久化；代价是主机重启后需要重新授权。

**本节来源**
- [rpc.ts](file://src/agent-host/rpc.ts)
- [port-client.ts](file://src/preload/port-client.ts)
- [host-request-limits.ts:152-155](file://src/shared/host-request-limits.ts#L152-L155)
- [host-request-limits.ts:445-447](file://src/shared/host-request-limits.ts#L445-L447)
- [agent-host.ts:3832-3844](file://src/shared/agent-host.ts#L3832-L3844)
- [sessions.ts:5282-5337](file://src/agent-host/sessions.ts#L5282-L5337)
- [sessions.ts:2609-2613](file://src/agent-host/sessions.ts#L2609-L2613)

## 结语

`agent-host.ts` 的规模容易让人误以为需要逐行阅读，但它本质上是三张表加一组类型工具：`HostContract` 定义"能调用什么"，`HOST_METHODS` 定义"允许调用什么"，`HostEvent` 定义"会推送什么"。掌握按前缀检索的方法、理解三道白名单闸门、记住增量与事件的正确合并顺序，就可以在几百个方法中快速定位而不迷失。

股票研究能力也遵循同一套契约：股票档案与摘要属于本地文件，投递状态由 `SessionSummary.stockMemory.status`（`pending` / `sent` / `failed`）与独立的 `edited` 布尔字段表达；会话交易日与阶段由 `stockSessionDate` 表达；历史研究会话读取授权由三个 `sessions.*` 方法管理，并通过会话补丁更新卡片。新增能力时的最小闭环始终是同一套：契约条目、白名单、超时配置、校验器、处理器、客户端调用、Store 消费、测试。只要这些位置同步，契约就会在编译期与运行期同时保护整个链路。