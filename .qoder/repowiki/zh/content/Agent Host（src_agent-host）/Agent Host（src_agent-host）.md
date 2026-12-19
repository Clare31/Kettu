# Agent Host（src/agent-host）

<cite>
**本文引用的文件**
- [index.ts](file://src/agent-host/index.ts)
- [start.ts](file://src/agent-host/start.ts)
- [host.ts](file://src/agent-host/host.ts)
- [catalog.ts](file://src/agent-host/catalog.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)
- [storage.ts](file://src/agent-host/storage.ts)
- [threads/db.ts](file://src/agent-host/threads/db.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
</cite>

## 目录

1. [简介](#简介)
2. [模块结构](#模块结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [入口层：index.ts](#入口层indexts)
   - [握手与生命周期：start.ts](#握手与生命周期startts)
   - [组装中心：host.ts](#组装中心hostts)
   - [注册表与适配器范式](#注册表与适配器范式)
   - [持久化层](#持久化层)
   - [对外方法与事件](#对外方法与事件)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排障指南](#排障指南)
9. [结论](#结论)

## 简介

Agent Host（`src/agent-host`）是本项目运行在 Electron **Utility Process** 中的核心后台服务。它把「智能体目录与探测、会话生命周期、项目与文件、MCP 与市场、Artifacts、Bots、Routines、Workflow、Usage、记忆、A 股工具」等全部本地能力聚合在一个长驻进程里，并通过端口 RPC 为主进程、渲染窗口以及插件宿主提供服务。

它有三个关键事实：

- **进程位置**：由主进程以 Utility Process 方式拉起，`index.ts` 是宿主中**唯一**使用 Electron API 的文件，负责把 Electron 的 `parentPort` / `MessagePort` 适配为宿主内部的通道抽象；其余代码全部是纯 Node.js 逻辑，因此可以在测试中以进程内方式运行。
- **无远端服务**：股票档案、交易预案、研究论点、研究摘要等都是本地 JSON / Markdown 文件，存放在工作区根目录或用户数据目录；宿主本身不依赖任何远端后端。
- **装配式设计**：`host.ts` 是约 7850 行的组装中心（`AgentHost` 类），它不重复实现业务，而是把各领域模块、注册表（`catalog.ts`）、协议驱动（`drivers.ts` / `driver.ts`）、持久化（`storage.ts` / `threads/db.ts`）装配起来，再通过 `HOST_METHODS` 暴露给端口。

本页面向两类读者：想快速定位「某个能力在哪个文件」的开发者，以及需要排查宿主启动、崩溃、超时、数据库锁问题的运维/测试人员。文档不逐行讲解 `host.ts`，而是提供**按领域定位的索引表**。

## 模块结构

`src/agent-host` 采用「少量顶层编排文件 + 大量按领域划分的子目录」组织。顶层文件按职责可分成四类：入口与生命周期、注册表与协议、跨领域服务、工具函数。

```mermaid
graph TB
    subgraph "入口与生命周期"
        IDX["index.ts 端口适配"]
        ST["start.ts 握手与消息路由"]
        HOST["host.ts AgentHost 组装中心"]
    end

    subgraph "注册表与协议"
        CAT["catalog.ts Agent 定义"]
        DRV["drivers.ts 协议驱动注册"]
        DRI["driver.ts AgentDriver 契约"]
        DISP["session-dispatcher.ts 会话分发"]
    end

    subgraph "持久化"
        STO["storage.ts 版本化 JSON"]
        DB["threads/db.ts SQLite"]
    end

    subgraph "领域目录"
        AGENTS["agents/ 每个 Agent 一个定义模块"]
        ACP["acp/ claude/ codex/ cline/ opencode/ pi/ zcode/ dsh/"]
        SESS["sessions/ session-router/"]
        PROJ["projects.ts project-settings.ts project-mcp.ts"]
        FILES["files.ts host-fs.ts files-watch.ts"]
        ART["artifacts/"]
        BOTS["bots/"]
        RT["routines/"]
        WF["workflow/"]
        USG["usage/ vendor-usage/"]
        MEM["memory/"]
        ASH["ashare/"]
        MKT["marketplace/ mcp-router/"]
    end

    IDX --> ST
    ST --> HOST
    HOST --> CAT
    HOST --> DRV
    DRV --> DRI
    HOST --> DISP
    HOST --> STO
    HOST --> DB
    CAT --> AGENTS
    DRV --> ACP
    HOST --> SESS
    HOST --> PROJ
    HOST --> FILES
    HOST --> ART
    HOST --> BOTS
    HOST --> RT
    HOST --> WF
    HOST --> USG
    HOST --> MEM
    HOST --> ASH
    HOST --> MKT
```

**图表来源**
- [index.ts:1-15](file://src/agent-host/index.ts#L1-L15)
- [start.ts:14-50](file://src/agent-host/start.ts#L14-L50)
- [host.ts:1-10](file://src/agent-host/host.ts#L1-L10)
- [catalog.ts:10-60](file://src/agent-host/catalog.ts#L10-L60)
- [drivers.ts:1-20](file://src/agent-host/drivers.ts#L1-L20)
- [threads/db.ts:1-10](file://src/agent-host/threads/db.ts#L1-L10)

主要目录职责如下：

| 目录 / 文件 | 职责 |
|---|---|
| `agents/` | 每个内置 Agent 一个定义模块（`AGORAGENTIC`、`CLAUDE_CODE`、`CODEX`、`GEMINI`、`QODER`、`PI`、`ZCODE` 等），供 `catalog.ts` 汇总 |
| `acp/`、`claude/`、`codex/`、`cline/`、`opencode/`、`pi/`、`zcode/`、`dsh/`、`glm/`、`codebuddy/` | 各协议驱动的实现与协议适配细节 |
| `sessions/`、`session-router/` | 会话内部模型与会话路由 |
| `artifacts/` | Artifacts 存储、版本、运行时、导入导出、评论、画布、授权 |
| `bots/` | Bot 定义、频道、投递、工作区 |
| `routines/` | 定时/周期任务的调度与运行记录 |
| `workflow/` | 工作流库与任务引擎 |
| `usage/`、`vendor-usage/` | 用量记录与各厂商日志解析 |
| `memory/` | 全局/项目记忆服务 |
| `ashare/` | A 股能力的宿主侧实现 |
| `marketplace/`、`mcp-router/` | 市场目录、MCP 服务器发现/安装/路由 |
| `threads/` | 线程数据库、分页模型、worker 协议 |
| `testing/`、`harnesses/` | 测试替身与兼容性清单 |
| `storage.ts` | 版本化 JSON 文件的原子写入与迁移 |
| `host.ts` | 所有领域的装配与对外方法实现 |

**章节来源**
- [catalog.ts:10-60](file://src/agent-host/catalog.ts#L10-L60)
- [host.ts:430-690](file://src/agent-host/host.ts#L430-L690)

## 核心组件

宿主的运行链条可以概括为：**端口适配 → 握手初始化 → 组装 → 分域服务 → 端口回传**。

| 组件 | 文件 | 关键职责 |
|---|---|---|
| 端口适配器 | `index.ts` | 把 `process.parentPort` 与 `MessagePortMain` 包装成 `ControlChannel` / `PortChannel`；路由插件宿主端口与窗口端口 |
| 启动器 | `start.ts` | 处理 `host:init` 等控制消息、创建 `AgentHost`、维护 host Promise、把 `*-result` 回复直投已构造实例、处理关闭与小崩溃兜底 |
| 组装中心 | `host.ts` | `AgentHost` 类：持有全部领域服务、实现 `HOST_METHODS` 中的方法、通过 `PortHub` 广播 `HostEvent` |
| 定义注册表 | `catalog.ts` | `AgentDefinition`、`LaunchKind`、`AgentProtocol`、启动/探测辅助函数 |
| 驱动注册表 | `drivers.ts` | `DRIVERS` 协议到驱动的映射、驱逐（override）、首选协议判定 |
| 驱动契约 | `driver.ts` | `ProcessDriver` / `HostedDriver` 统一抽象、传输层、上下文、存储配置恢复 |
| 会话分发器 | `session-dispatcher.ts` | 跨会话分发、台账持久化、完成/失败报告回传、生命周期编排 |
| JSON 持久化 | `storage.ts` | 版本迁移、原子写、重试、磁盘写观察、去抖 |
| 线程数据库 | `threads/db.ts` | SQLite schema、分页读取、gzip 压缩、事务 |

**章节来源**
- [index.ts:1-51](file://src/agent-host/index.ts#L1-L51)
- [start.ts:52-125](file://src/agent-host/start.ts#L52-L125)
- [host.ts:567-690](file://src/agent-host/host.ts#L567-L690)
- [catalog.ts:127-200](file://src/agent-host/catalog.ts#L127-L200)
- [drivers.ts:16-70](file://src/agent-host/drivers.ts#L16-L70)
- [driver.ts:96-123](file://src/agent-host/driver.ts#L96-L123)
- [storage.ts:57-150](file://src/agent-host/storage.ts#L57-L150)
- [threads/db.ts:103-125](file://src/agent-host/threads/db.ts#L103-L125)

## 架构总览

宿主是「主进程 ↔ 宿主 ↔ 窗口/插件宿主」的星形结构。主进程通过 `host:init` 注入路径、设置与 Node 运行时信息；窗口与插件宿主各自通过 `MessagePort` 连入，由 `PortHub` 统一派发事件。

```mermaid
graph LR
    MAIN["Electron 主进程"] -->|"parentPort / host:init"| IDX["index.ts"]
    IDX -->|"ControlChannel"| ST["start.ts"]
    ST -->|"AgentHost.start(options)"| HOST["AgentHost"]
    HOST --> HUB["PortHub"]
    HUB -->|"PortChannel + 事件白名单"| WIN["渲染窗口"]
    HUB -->|"AgentToPluginHost"| PLUG["插件宿主"]
    HOST --> REG["catalog.ts / drivers.ts"]
    REG --> DRV["ACP / Claude / Codex / Cline / OpenCode / Pi / ZCode / DSH"]
    HOST --> STORE["storage.ts JSON 文件"]
    HOST -->|"Worker"| TDB["threads/db.ts SQLite"]
    HOST -->|"Worker"| UDB["usage 数据库"]
    HOST -->|"host:*-request / *-result"| MAIN
```

**图表来源**
- [index.ts:9-51](file://src/agent-host/index.ts#L9-L51)
- [start.ts:52-100](file://src/agent-host/start.ts#L52-L100)
- [host.ts:567-690](file://src/agent-host/host.ts#L567-L690)
- [drivers.ts:16-30](file://src/agent-host/drivers.ts#L16-L30)
- [threads/db.ts:1-6](file://src/agent-host/threads/db.ts#L1-L6)

### 通信与可靠性设计

- **版本化启动参数**：`start.ts` 只在收到 `host:init` 后创建宿主，重复的 `host:init` 会被记录告警并忽略，避免同一进程出现两个宿主实例。
- **消息早到保护**：在 `host:init` 之前到达的消息会记录 `A message arrived before host:init` 并丢弃，而不是抛错。
- **避免循环死锁**：`*-result` 类回复与 `connectPluginHost` 走 `withCreatedHost`，直接投递给「已构造但 `start()` 尚未完成」的实例，避免启动期等待 IPC 造成死锁。
- **不因单个失败退出**：`unhandledRejection` 只记录堆栈，不结束进程，因为宿主同时服务所有会话。
- **启动失败才退出**：`AgentHost.start()` 整体失败意味着宿主无法持有状态，此时 `process.exit(1)` 交给主进程按退避重启。

**章节来源**
- [start.ts:52-125](file://src/agent-host/start.ts#L52-L125)

## 详细组件分析

### 入口层：index.ts

`index.ts` 只有 51 行，但承担三件事：

1. **初始化日志与调试器**：先启动宿主日志（`startHostLog('agent-host')`）与 Inspector，确保后续所有模块都能写日志。
2. **通道适配**：`channel(port)` 把 `MessagePortMain` 包装成 `PortChannel`，其中 `onMessage` 在注册监听后调用 `port.start()`——端口会缓存启动前到达的消息，因此不会丢消息；`onClose` / `close` 直接映射。
3. **端口分流**：监听 `parentPort` 的 `message` 事件，根据 `MainToHost` 类型分流：
   - `host:plugin-port`：取出 `ports[0]`，交给 `host.connectPluginHost(...)`；
   - `host:connect`：取出端口与可选的 `windowId`，解析 `events` 白名单后交给 `host.connect(...)`；
   - 其他消息交给 `start.ts` 注册的监听器。

窗口端口可以只订阅白名单中的事件（`portEvents` 过滤字符串数组），这既减少了跨进程传输量，也避免了「窗口不需要的事件」被序列化。

**章节来源**
- [index.ts:1-51](file://src/agent-host/index.ts#L1-L51)

### 握手与生命周期：start.ts

`start.ts` 是宿主进程的「协议层」，它不实现业务，只负责把主进程的控制消息翻译成 `AgentHost` 上的方法调用。

```mermaid
sequenceDiagram
    participant Main as "Electron 主进程"
    participant Idx as "index.ts"
    participant Start as "start.ts"
    participant Host as "AgentHost"
    participant Hub as "PortHub"

    Main->>Idx: "host:init (userDataPath, appVersion, nodeRuntime, settings...)"
    Idx->>Start: "ControlChannel 消息"
    Start->>Start: "init() 首次校验"
    Start->>Host: "AgentHost.start(options)"
    Host-->>Start: "onCreated(host)"
    Start->>Host: "updateSettings / setMarketKeys"
    Main->>Idx: "host:connect (MessagePort + events + windowId)"
    Idx->>Host: "connect(port, events, windowId)"
    Host->>Hub: "注册端口与订阅"
    Hub-->>Main: "HostEvent 事件流"
    Main->>Start: "host:shutdown"
    Start->>Host: "shutdown()"
    Host-->>Main: "host:stopped"
    Start->>Start: "setImmediate(() => process.exit(0))"
```

**图表来源**
- [index.ts:27-51](file://src/agent-host/index.ts#L27-L51)
- [start.ts:52-150](file://src/agent-host/start.ts#L52-L150)
- [start.ts:417-435](file://src/agent-host/start.ts#L417-L435)

`start.ts` 的消息可分为四类：

| 类别 | 示例消息 | 处理方式 |
|---|---|---|
| 生命周期 | `host:init`、`host:shutdown`、`host:log-level` | 初始化 / 关闭 / 调整日志级别 |
| 设置与密钥 | `host:settings`、`host:market-keys`、`host:color-mode`、`host:power`、`host:battery` | 转发到对应 setter |
| 请求回执 | `ashare-result`、`settings-result`、`mcp-install-result`、`plugin-secret-result`、`trash-result`、`proxy-result`、`browser-result` 等 | 校验 `callId` 类型后经 `withCreatedHost` 直投 |
| 能力请求 | `host:artifact-*-request`、`host:grant`、`host:busy-request`、`host:browser-*`、`host:permission-answer` | 转发到 `AgentHost` 的对应方法 |

`host:init` 注入的关键参数包括：`userDataPath`、`appVersion`、`platform`、`nodeRuntime`、`fakeAgentPath`、`sessionRouterPath`、`clineHostPath`、`mcpBridgePath`、`mcpCommandPath`、`settings`、`baseEnv`、线程/用量 worker 路径、`canResolveSystemProxy`、`hasMainBrowser`、`isDesktopApp` 等。非打包环境下会把 `harnessesDir` 指向 `userDataPath/harnesses`，使开发运行与已安装应用互不干扰；`KETTU_ACP_LOG=1` 时可镜像 ACP 流量。

**章节来源**
- [start.ts:52-125](file://src/agent-host/start.ts#L52-L125)
- [start.ts:126-435](file://src/agent-host/start.ts#L126-L435)

### 组装中心：host.ts

`host.ts` 的 `AgentHost` 类约 7850 行，是宿主唯一的状态中心。它本身是一个「字段即领域」的对象：每个字段持有一个领域服务，方法则实现 `HOST_METHODS` 中的一组组 RPC。理解它的正确方式不是逐行阅读，而是先建立**领域索引**。

#### HostOptions：启动期注入的依赖

`HostOptions` 把「环境相关」与「可替换依赖」都集中到一处，便于测试注入替身：

| 选项 | 作用 |
|---|---|
| `userDataPath`、`harnessesDir`、`homeDir` | 数据目录、Harness 安装目录、用户主目录 |
| `appVersion`、`platform`、`nodeRuntime` | 版本与运行时信息，供探测与脚本执行 |
| `settings`、`baseEnv`、`send` | 初始设置、基础环境变量、向主进程发送消息 |
| `fakeAgentPath`、`sessionRouterPath`、`clineHostPath`、`mcpBridgePath`、`mcpCommandPath` | 各可执行入口路径；缺失时对应能力降级 |
| `launcher`、`detect`、`protocols`、`drivers` | 启动器、探测器、协议与驱动覆盖（测试用） |
| `threadWorker`、`usageWorker` | 线程库与用量库的 worker 工厂；缺失则对应能力关闭 |
| `agentTimings`、`sessionTimings`、`routineTimings`、`routineClock` | 各类超时与调度时钟 |
| `processControl`、`cacheTtl`、`outside` | 进程树控制、提示缓存寿命、外部会话读取 |
| `accountId`、`canResolveSystemProxy`、`hasMainBrowser`、`isDesktopApp` | 账户与宿主形态能力 |
| `onCreated` | 构造完成后立刻回调，避免 IPC 回复死锁 |

#### 按领域定位索引表

下表是阅读 `host.ts` 的入口：先找到领域，再看它依赖哪个子模块。

| 领域 | 宿主侧成员（字段 / 方法） | 依赖的子模块 | 起始位置 |
|---|---|---|---|
| 设置与账户 | `settings`、`updateSettings`、`setAccount`、`setMarketKeys`、`setColorMode`、`power`、`battery` | `settings/`、`config-backup.ts` | [host.ts:3746-3760](file://src/agent-host/host.ts#L3746-L3760) | 
| 端口与事件 | `hub`、`connect`、`setWindowPace`、`connectPluginHost` | `rpc.ts`、`session-updates.ts` | [host.ts:3705-3720](file://src/agent-host/host.ts#L3705-L3720) |
| Agent 目录与探测 | `agents`（AgentManager）、`env`（EnvironmentService） | `catalog.ts`、`agents.ts`、`agent-details.ts`、`harness-manifest.ts` | [host.ts:567-600](file://src/agent-host/host.ts#L567-L600) |
| Agent 选项与更新 | `agentOptions`、`updates`、`registryListing` | `agent-options.ts`、`agent-updates.ts` | [host.ts:600-620](file://src/agent-host/host.ts#L600-L620) |
| 会话 | `sessions`（SessionManager）、`preparedRecords`、`torn` 相关 | `sessions/`、`prepared.ts`、`session-titles.ts` | [host.ts:620-650](file://src/agent-host/host.ts#L620-L650) |
| 会话分发 | 由 `SessionDispatcher` 承担编排 | `session-dispatcher.ts` | [session-dispatcher.ts:100-200](file://src/agent-host/session-dispatcher.ts#L100-L200) |
| 线程存储 | `threads`（ThreadStore 或 null） | `threads/db.ts`、`threads/model.ts`、`threads/store.ts` | [host.ts:650-670](file://src/agent-host/host.ts#L650-L670) |
| 项目与草稿 | `projects`、`scratch` | `projects.ts`、`project-settings.ts`、`project-hooks.ts`、`project-mcp.ts` | [host.ts:580-600](file://src/agent-host/host.ts#L580-L600) |
| 文件 | `files`、`hostFs`、`fileWatches`、`agentFiles`、`sessionFiles`、`media`、`htmlPreviews` | `files.ts`、`host-fs.ts`、`files-watch.ts`、`session-files.ts`、`media.ts` | [host.ts:690-720](file://src/agent-host/host.ts#L690-L720) |
| MCP 与市场 | `mcpDiscovery`、`mcpTerminal`、`projectServers`、`marketKeys`、`mcpCheckStates` | `marketplace/`、`mcp-router/` | [host.ts:720-760](file://src/agent-host/host.ts#L720-L760) |
| Artifacts | `artifacts`、`artifactService`、`artifactTypes`、`artifactData`、`artifactWriters`、`consents`、`runtimeRequests`、`artifactPositions` | `artifacts/` | [host.ts:650-690](file://src/agent-host/host.ts#L650-L690) |
| Bots | `botWorking`、Bot 相关 RPC（`bots.*`）、Bot 工作区 | `bots/`、`attachments.ts` | [host.ts:690-700](file://src/agent-host/host.ts#L690-L700) |
| Routines | `routines`（RoutinesManager）、`routineClock` | `routines/` | [host.ts:630-650](file://src/agent-host/host.ts#L630-L650) |
| Workflow | `workflowLibrary`、`tasks`、`workflowSuggestions` | `workflow/` | [host.ts:640-660](file://src/agent-host/host.ts#L640-L660) |
| Usage | `usage`（UsageManager）、`usageWorker` | `usage/`、`vendor-usage/` | [host.ts:650-670](file://src/agent-host/host.ts#L650-L670) |
| 记忆 | `memory`（MemoryService） | `memory/` | [host.ts:660-680](file://src/agent-host/host.ts#L660-L680) |
| A 股 | `ashareResult`、`sessions.summarizeStock` / `getStockMemory` / `setStockMemory` | `ashare/`、`@shared/ashare-stocks` | [host.ts:4300-4320](file://src/agent-host/host.ts#L4300-L4320) |
| 浏览器与页面 | `browserCalls`、`browserTurns`、`browserTabs`、`browserSites`、`browserCall` | `browser-tabs.ts`、`browser-turns.ts` | [host.ts:700-720](file://src/agent-host/host.ts#L700-L720) |
| 附件与授权 | `grant`、`answerPermission`、`attachments` | `attachments.ts`、`file-access/` | [host.ts:5632-5640](file://src/agent-host/host.ts#L5632-L5640) |
| 诊断与关闭 | `diagnostics`、`collectDiagnostics`、`shutdown` | `diagnostics.ts` | [host.ts:6316-6400](file://src/agent-host/host.ts#L6316-L6400) |

> A 股相关能力（股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等）只在本地生成与保存，属于研究辅助信息，**不构成投资建议**。

#### 组装中心的三个模式

1. **服务字段 + RPC 方法**：领域服务负责状态与逻辑，`AgentHost` 只做参数校验、权限/授权检查、事件广播。
2. **请求-回执桥接**：宿主需要主进程能力（回收站、定位文件、打开浏览器、代理解析、渲染决策图、文件访问探测）时，生成 `callId`，发送 `HostToMain` 请求，并把 Promise 的 resolver 存进 `Map<number, ...>`，等 `*-result` 回来再 resolve；`start.ts` 负责把回执直投到这些 Map。
3. **广播式事件**：状态变化后由 `PortHub` 向订阅了该事件的端口发送 `HostEvent`，窗口只订阅白名单事件。

**章节来源**
- [host.ts:442-540](file://src/agent-host/host.ts#L442-L540)
- [host.ts:567-720](file://src/agent-host/host.ts#L567-L720)
- [host.ts:3705-3720](file://src/agent-host/host.ts#L3705-L3720)
- [host.ts:4300-4320](file://src/agent-host/host.ts#L4300-L4320)
- [host.ts:6316-6400](file://src/agent-host/host.ts#L6316-L6400)

### 注册表与适配器范式

宿主对「Agent 是什么、怎么启动、用哪种协议说话」采用**注册表 + 适配器**：`catalog.ts` 注册定义，`drivers.ts` 注册协议实现，`driver.ts` 规定统一契约，`session-dispatcher.ts` 负责会话级编排。四者组合后，新增一个 Agent 通常只需新增一个定义模块（必要时再新增一个驱动）。

```mermaid
classDiagram
    class AgentDefinition {
        +HarnessId id
        +string name
        +string registryId
        +AgentProtocol protocol
        +PreferredProtocol preferred
        +LaunchKind launch
        +string requiresNode
        +string requiresUv
        +Record env
        +Record addedEnv
        +install
        +folderConfigOff
        +boolean reportsAccount
    }

    class LaunchKind {
        +package
        +binary
        +uvx
        +node-script
    }

    class AgentProtocol {
        +acp
        +acp-folders
        +claude-sdk
        +cline-sdk
        +codex-app-server
        +dsh-sdk
        +opencode-server
        +pi-rpc
        +zcode-cli
    }

    class AgentDriver {
        +kind
        +reads
        +restoreConfig()
    }

    class ProcessDriver {
        +kind = process
        +connect(transport, context)
    }

    class HostedDriver {
        +kind = hosted
        +connect(context)
    }

    class DRIVERS {
        +Record~AgentProtocol, AgentDriver~
    }

    AgentDefinition --> LaunchKind : "launch"
    AgentDefinition --> AgentProtocol : "protocol"
    AgentDefinition --> AgentDriver : "由 drivers.ts 解析"
    AgentDriver <|-- ProcessDriver
    AgentDriver <|-- HostedDriver
    DRIVERS --> AgentDriver : "注册 9 种协议"
```

**图表来源**
- [catalog.ts:68-260](file://src/agent-host/catalog.ts#L68-L260)
- [driver.ts:96-123](file://src/agent-host/driver.ts#L96-L123)
- [drivers.ts:16-30](file://src/agent-host/drivers.ts#L16-L30)

#### catalog.ts：定义注册表

`catalog.ts` 的职责是「统一所有内置 Agent 的公共结构」：

- `LaunchKind` 描述四种启动方式：

| 类型 | 含义 | 关键字段 |
|---|---|---|
| `package` | 从 npm 安装到数据目录，用用户 Node.js 运行；可 `perSession`、可 `library`（不启动进程，直接加载入口模块）、可 `fromVendor` 与 `updates` | `package`、`args`、`env`、`minimum`、`updates`、`command`、`installedAt` |
| `binary` | 直接运行已安装的程序；可 `perSession`，可按需附加 `sessionFlag` / `sessionArgs` | `command`、`args` |
| `uvx` | 以 `uvx <package>==<version>` 方式首次使用时安装 | `package`、`args`、`minimum` |
| `node-script` | 用 Electron 自带 Node.js 运行脚本，机器无需安装 Node | `script` |

- `AgentProtocol` 目前有 9 种：`acp`、`acp-folders`、`claude-sdk`、`cline-sdk`、`codex-app-server`、`dsh-sdk`、`opencode-server`、`pi-rpc`、`zcode-cli`。
- `PreferredProtocol` 表示「harness 自身提供、且版本满足 `checked` 时可优先使用的接口」，并受兼容性清单（`HarnessRule`）的 `letThrough` / `heldBack` 约束；一旦某版本启动失败，会回退到定义自带的协议。
- `AgentDefinition` 还包含：`folderConfigOff`（关闭文件夹本地配置的环境或写文件方式）、`requiresNode`、`requiresUv`、`env`、`addedEnv`、`install`（安装提示、厂商页面、提示语）、`reportsAccount` 等。
- 常量 `FOLDER_PER_SESSION`、`SESSION_FLAG`、`SESSION_ARG` 是会话路由器使用的参数约定。

#### drivers.ts：驱动注册与协议选择

`DRIVERS` 是一个 `Record<AgentProtocol, AgentDriver>`，把九种协议映射到具体驱动模块（ACP、Claude、Cline、Codex、DSH、OpenCode、Pi、ZCode）。此外提供：

- `DriverOverrides`：测试可以按 Agent 覆盖协议，或替换某个协议的驱动实现。
- `preferredProtocol(def, version, rule, failed)`：只有当版本在 `checked` 范围或清单放行、且未被清单拦下、且该版本没有启动失败记录时，才返回首选协议；否则返回 `null`，走定义自带协议。
- `protocolFor(def, overrides, chosen)`：按「显式选择 → 测试覆盖 → 定义自带」的优先级确定协议。
- `driverOf(...)`：按协议取出驱动，测试覆盖优先。

```mermaid
flowchart TD
    Start(["启动一次 Agent"]) --> HasPreferred{"定义是否有 preferred?"}
    HasPreferred -->|"否"| Own["使用定义自带协议"]
    HasPreferred -->|"是"| VersionKnown{"版本已知?"}
    VersionKnown -->|"否"| Own
    VersionKnown -->|"是"| Failed{"该版本曾启动失败?"}
    Failed -->|"是"| Own
    Failed -->|"否"| Checked{"在 checked 范围或清单放行?"}
    Checked -->|"否"| Own
    Checked -->|"是"| Held{"清单是否拦下该版本?"}
    Held -->|"是"| Own
    Held -->|"否"| Preferred["使用 preferred 协议"]
    Own --> Driver["driverOf 取驱动"]
    Preferred --> Driver
    Driver --> End(["返回 AgentDriver"])
```

**图表来源**
- [drivers.ts:16-70](file://src/agent-host/drivers.ts#L16-L70)
- [catalog.ts:145-200](file://src/agent-host/catalog.ts#L145-L200)

#### driver.ts：统一的 AgentDriver 契约

`driver.ts` 把「如何启动一个 Agent」抽象为两种驱动：

| 驱动 | 运行形态 | 连接方式 |
|---|---|---|
| `ProcessDriver`（`kind: 'process'`） | 宿主的启动器为 Agent 拉起一个进程 | 通过该进程的 stdio 传输（`StdioTransport`）或测试用的消息传输（`MessageTransport`） |
| `HostedDriver`（`kind: 'hosted'`） | 驱动本身运行在宿主内，按需再 spawn 子进程 | `connect(context)` 后由 `initialize` 真正开始，连接自行关闭即视为 Agent 退出 |

配套类型：

- `AgentTransport`：`stdio`（stdin/stdout）或 `messages`（可读可写流），对应真实进程与进程内测试。
- `DirectReads`：声明连接可直接回答的能力（`limits`、`context`、`contextEstimates`），使宿主在 Agent 尚未启动时就能响应部分查询。
- `DriverContext`：定义、连接钩子、启动规格、环境、Agent 自己的 home 目录、平台、进程标识。
- `HostedContext`：在 `DriverContext` 之上增加 `spawn`、`currentCli`、`cliVersion`、`kettuDir`、`nodeRuntime`、`clineHostPath`、`claudeSettingsDir`、`folderConfigOff` 等。
- `HostedSpawn`：宿主为驱动启动子进程的统一入口；子进程会被记录进 Agent 的进程树，从而在空闲停止、重启、退出或崩溃时被一并清理。
- `StoredConfig.restoreConfig`：在不启动 Agent 的前提下升级已存储的配置项（含旧格式），用于版本迁移。

#### session-dispatcher.ts：会话分发与生命周期编排

`SessionDispatcher` 负责「跨会话」层面的编排与台账，构造时接收一组依赖（`SessionDispatcherDeps`），包括：用户数据目录、平台、宿主标识与名称、项目列表、Agent 状态、本地工作会话数、Agent 选项、角色、宿主桥接、事件需求回调、会话标题读取、委派卡片记录、完成报告投递、本地会话创建、日志与时钟。

其内部状态与不变量：

- `LEDGER_VERSION = 1`、`MAX_KEPT_DISPATCHES = 200`：台账有版本号且只保留最近 200 条，防止无限增长。
- `MAX_PREVIEW_CHARS = 200`、`MAX_SUMMARY_CHARS = 320`、`MAX_ERROR_CHARS = 320`：预览、摘要、错误文本统一截断，避免台账膨胀。
- `dispatches`：内存中的台账索引；`saveChain`：串行化落盘，避免并发写。
- `recentSummaries`：短期缓存（15 秒）最近会话摘要，缓解「创建/发送」与「会话更新」之间的竞争。
- `stoppingRemote`：在途停止操作的防重入计数，按来源会话、宿主、会话三元组加锁。
- `eventsNeeded`：是否需要继续转发事件，通过 `onEventsNeeded` 通知主进程。

台账条目 `PersistedRemoteDispatch` 记录：分发类型（`agent` / `manual`）、来源会话、目标宿主与会话、目标项目路径与名称、目标 Agent、标题、是否回报、开始时间、是否观察到活动、基线最后回合时间、是否结算、状态、轮次等。写入使用 `storage.ts` 的 `writeFileAtomic`，因此台账具备原子性与可恢复性。

**章节来源**
- [session-dispatcher.ts:20-40](file://src/agent-host/session-dispatcher.ts#L20-L40)
- [session-dispatcher.ts:42-110](file://src/agent-host/session-dispatcher.ts#L42-L110)
- [session-dispatcher.ts:100-200](file://src/agent-host/session-dispatcher.ts#L100-L200)

### 持久化层

宿主有两套持久化：**版本化 JSON 文件**（设置、台账、记忆、Agent 记录等）与 **SQLite 线程库**（会话条目、Artifacts、运行记录、大纲标题等）。JSON 走 `storage.ts`，SQLite 走 `threads/db.ts` 并在独立 worker 中执行。

```mermaid
graph TB
    subgraph "宿主事件循环"
        J["JSON 文件"] --> M["migrate 版本迁移"]
        M --> V{"版本判断"}
        V -->|"旧版本"| U["逐级 Migration 升级"]
        V -->|"新版本"| N["返回 newer"]
        V -->|"非法"| I["返回 invalid"]
        U --> W["writeFileAtomic: tmp + fsync + rename"]
        W --> R["renameWithRetry: EPERM/EACCES/EBUSY 退避重试"]
        R --> O["notifyStorageWrite 观察者"]
    end

    subgraph "线程 Worker"
        DB["node:sqlite DatabaseSync"]
        T["threads / entries / blobs"]
        A["artifacts / artifact_versions"]
        RR["routine_runs"]
        OT["outline_titles"]
        G["KTGZ gzip+base64 压缩"]
        P["分页: PAGE_ENTRIES / PAGE_LIMIT / WINDOW_TURNS"]
        TX["transaction 事务封装"]
        DB --> T
        DB --> A
        DB --> RR
        DB --> OT
        T --> G
        DB --> P
        DB --> TX
    end
```

**图表来源**
- [storage.ts:57-150](file://src/agent-host/storage.ts#L57-L150)
- [threads/db.ts:103-190](file://src/agent-host/threads/db.ts#L103-L190)

#### storage.ts：版本化 JSON 的原子写入与迁移

`storage.ts` 的核心能力：

1. **版本识别与迁移**：`migrate(raw, current, migrations)` 要求数据是对象且含整数 `version`；版本高于当前返回 `{ kind: 'newer' }`（只读不回写），低于当前则从 `version` 逐级执行 `migrations[v]`，每步把 `version` 置为 `v + 1`；缺少迁移函数返回 `invalid`，非对象或非法版本返回 `invalid`。迁移函数被设计为**纯函数**，可单测。
2. **原子写**：`writeFileAtomic` 先写 `<file>.tmp`，`handle.sync()` 刷盘，再 `rename` 覆盖目标；失败时清理临时文件，并把结果通知观察者。
3. **重试**：`renameWithRetry` 针对 Windows 扫描器/索引器短暂占用句柄的情况，对 `EPERM`、`EACCES`、`EBUSY` 最多重试 5 次，间隔 50ms × (attempt + 1) 递增。
4. **写结果观察**：`observeStorageWrites(rootDir, listener)` 按根目录订阅写结果，`notifyStorageWrite(file, ok, error)` 只通知该根目录下的观察者；用于把磁盘写失败（如磁盘满）反馈到界面。
5. **加载状态**：`LoadStatus` 为 `missing | ok | migrated | corrupt | newer`，让调用方区分「首次运行」「正常」「已迁移」「损坏」「文件来自更新版本」。
6. **文件级策略**：`JsonFileOptions` 提供 `version`、`migrations`、`parse`（返回数据或错误字符串）、`empty`、`log`、`debounceMs`（去抖写）、`compact`（大文件不缩进）、`serialize` / `serializeRaw`（自定义或增量序列化）、`retryMs`（失败写重试退避基数）、`now` 与测试用写实现覆盖。

这套设计的意义：宿主可能在任意时刻被关闭，原子写保证「要么旧内容、要么新内容」，不会出现半截 JSON；`newer` 分支保证降级运行时不会破坏新版本数据。

#### threads/db.ts：SQLite 线程数据库

`threads/db.ts` 的头部注释明确了一个关键约束：`node:sqlite` 是**同步 API**，因此数据库只能跑在线程 worker 里，绝不能占用宿主事件循环。

| 要点 | 实现 |
|---|---|
| Schema 版本 | `SCHEMA_VERSION = 17`，随结构演进递增 |
| 核心表 | `threads`（会话头）、`entries`（按 `(session_id, pos)` 主键、`WITHOUT ROWID`）、`blobs`（按 `(session_id, hash)` 存二进制） |
| 索引 | `entries_by_id` 唯一索引、`entries_by_kind` 便于按类型分页 |
| Artifacts | `artifacts` 与 `artifact_versions` 独立于线程：删除会话不会删除 Artifacts |
| Routine 运行 | `routine_runs` 不引用线程，删除会话仍保留运行记录 |
| 大纲标题 | `outline_titles` 按用户消息位置存储 |
| 严格模式 | 所有表使用 `STRICT`，类型约束更严 |
| 分页 | `PAGE_ENTRIES`、`PAGE_LIMIT`、`WINDOW_TURNS` 控制每次读取的条目数、字节上限与回合窗口；`turn` 列记录「开启该回合的条目位置」，使从回合起点开始的页是一次主键范围扫描 |
| 压缩 | 工具条目 JSON ≥ 16KB 且不含 `"blob"` 引用时，尝试 gzip（level 3）+ base64，加 `KTGZ:` 前缀；仅当压缩后小于原文 85% 才采用，读取时按前缀解压，历史明文行完全兼容 |
| 事务 | 通过 `sqlite.ts` 的 `transaction` 封装写操作 |
| 二进制与内容 | 内容按哈希存储（`putContent` / `moveContent` / `removeContent` / `sweepContent`），媒体 blob 与内联媒体阈值 `INLINE_MEDIA_LIMIT` 协同 |

```mermaid
erDiagram
    threads {
        TEXT session_id PK
        TEXT agent_id
        TEXT acp_session_id
        TEXT session_json
        INTEGER next_pos
        INTEGER updated_at
    }
    entries {
        TEXT session_id FK
        INTEGER pos PK
        INTEGER turn
        TEXT entry_id
        TEXT kind
        TEXT json
    }
    blobs {
        TEXT session_id FK
        TEXT hash PK
        TEXT mime
        BLOB data
    }
    artifacts {
        TEXT id PK
        TEXT project
        TEXT title
        INTEGER head
        TEXT session_id
        INTEGER created_at
        INTEGER updated_at
        INTEGER deleted_at
    }
    artifact_versions {
        TEXT artifact_id FK
        INTEGER n PK
        TEXT hash
        INTEGER size
        INTEGER pages
        TEXT author
        TEXT note
        INTEGER created_at
    }
    routine_runs {
        TEXT routine_id PK
        INTEGER seq PK
        TEXT run_id
        TEXT session_id
        TEXT status
        TEXT json
    }
    threads ||--o{ entries : "包含"
    threads ||--o{ blobs : "包含"
    artifacts ||--o{ artifact_versions : "拥有版本"
```

**图表来源**
- [threads/db.ts:103-125](file://src/agent-host/threads/db.ts#L103-L125)
- [threads/db.ts:127-190](file://src/agent-host/threads/db.ts#L127-L190)
- [storage.ts:57-150](file://src/agent-host/storage.ts#L57-L150)

**章节来源**
- [storage.ts:1-200](file://src/agent-host/storage.ts#L1-L200)
- [threads/db.ts:1-200](file://src/agent-host/threads/db.ts#L1-L200)

### 对外方法与事件

#### HOST_METHODS 分组

`HOST_METHODS` 定义在 `src/shared/agent-host.ts`，是一个 `as const satisfies readonly HostMethod[]` 的常量数组。按前缀可分成以下组：

| 分组 | 方法数量级 | 代表方法 | 说明 |
|---|---|---|---|
| `agents` | 约 45 | `agents.list`、`agents.check`、`agents.install`、`agents.authenticate`、`agents.logout`、`agents.readOptions`、`agents.refreshLimits`、`agents.listSessions` | Agent 目录、探测、安装、登录、限额、选项、会话列举 |
| `mcp` | 3 | `mcp.status`、`mcp.retry`、`mcp.rotateExternalToken` | MCP 状态与外部令牌轮换 |
| `market` | 约 55 | `market.catalog`、`market.search`、`market.connect`、`market.mcpTerminal*`、`market.skills`、`market.addSkill`、`market.bundle*` | 市场目录、搜索、连接、MCP 终端、技能管理 |
| `settings` | 2 | `settings.answerChange`、`settings.undoChange` | 设置变更确认与撤销 |
| `projects` | 12 | `projects.list`、`projects.add`、`projects.update`、`projects.archive`、`projects.pin`、`projects.setSessionSort` | 项目增删改、归档、排序 |
| `paths` | 3 | `paths.complete`、`paths.drives`、`paths.mkdir` | 路径补全、盘符、创建目录 |
| `sessions` | 约 100 | `sessions.create`、`sessions.page`、`sessions.prompt`、`sessions.cancel`、`sessions.fork`、`sessions.rewind`、`sessions.queue`、`sessions.steer`、`sessions.mcpServers`、`sessions.summarizeStock`、`sessions.getStockMemory` | 会话创建、分页、提示、取消、分叉、回退、队列、MCP、A 股摘要与记忆 |
| `host.load` | 2 | `host.load.watch`、`host.load.unwatch` | 仅在客户端观察时读取机器负载 |
| `routines` | 9 | `routines.list`、`routines.runNow`、`routines.cancelRun`、`routines.runs` | 定时任务与运行历史 |
| `bots` | 约 60 | `bots.create`、`bots.dispatch`、`bots.channel*`、`bots.webhook*`、`bots.workspace*`、`bots.memoryProposals` | Bot 定义、投递、频道、Webhook、工作区、记忆提案 |
| `plugins` | 约 24 | `plugins.list`、`plugins.install`、`plugins.reload`、`plugins.setSecret`、`plugins.actionRun` | 插件生命周期与数据视图 |
| `commands` / `roles` / `links` | 3 | `commands.list`、`roles.list`、`links.preview` | 命令、角色、链接预览 |
| `workflows` | 14 | `workflows.list`、`workflows.save`、`workflows.approve`、`workflows.suggestions` | 工作流库与建议卡 |
| `tasks` | 约 20 | `tasks.start`、`tasks.review`、`tasks.answer`、`tasks.cancel`、`tasks.saveWorkflow` | 工作流任务引擎 |
| `permissions` / `attachments` | 7 | `permissions.respond`、`attachments.add`、`attachments.read` | 权限应答与附件 |
| `files` | 14 | `files.list`、`files.read`、`files.search`、`files.write`、`files.upload`、`files.preview` | 文件读写、搜索、上传、预览 |
| `fs` | 9 | `fs.roots`、`fs.listDir`、`fs.stat`、`fs.read`、`fs.write`、`fs.delete` | 宿主文件系统抽象 |
| `media` | 1 | `media.open` | 媒体打开 |
| `usage` | 6 | `usage.summary`、`usage.total`、`usage.sync`、`usage.reimport` | 用量汇总与同步 |
| `artifacts` | 约 45 | `artifacts.list`、`artifacts.read`、`artifacts.versions`、`artifacts.export`、`artifacts.comments`、`artifacts.canvas` | Artifacts 全生命周期 |
| `browser` / `control` / `genui` / `decisions` / `surfaces` | 约 10 | `browser.tabs`、`browser.answerOrigin`、`control.answerAsk`、`genui.submit`、`decisions.answer` | 页面、控制步骤、生成式 UI、决策卡、表面授权 |
| `memory` | 7 | `memory.overview`、`memory.save`、`memory.remove`、`memory.setEnabled` | 记忆浏览与维护 |
| `fileAccess` | 6 | `fileAccess.pickFile`、`fileAccess.probe`、`fileAccess.reopen` | 文件访问授权流程 |
| `providers` | 约 13 | `providers.list`、`providers.create`、`providers.test`、`providers.refreshBalance` | 模型提供商 |
| `agentProviders` | 7 | `agentProviders.listAll`、`agentProviders.setSelected`、`agentProviders.updateBinding` | Agent 与提供商的绑定 |
| `sessions.setProvider` | 1 | `sessions.setProvider` | 会话级提供商切换 |

> 说明：`host.load.watch` / `unwatch` 属于宿主负载订阅；`permissions.respond` 等少量方法不带领域前缀，但仍由 `AgentHost` 实现。

**章节来源**
- [agent-host.ts:3331-3805](file://src/shared/agent-host.ts#L3331-L3805)
- [host.ts:3705-3720](file://src/agent-host/host.ts#L3705-L3720)
- [host.ts:3746-3760](file://src/agent-host/host.ts#L3746-L3760)

#### HostEvent 类型族

`HostEvent` 是宿主发往端口的单向事件联合类型。按语义分组如下：

| 类型族 | 事件 | 含义 |
|---|---|---|
| 会话 | `session.patches`、`session.summary`、`session.removed`、`session.returned`、`session.viewers` | 增量补丁、摘要、删除、返回、查看者 |
| Agent | `agent.status`、`agent.removed`、`agent.options`、`agents.signInLink` | 状态、移除、选项、登录链接 |
| 项目与环境 | `projects.changed`、`environment.changed` | 项目列表、环境信息 |
| 文件 | `files.changed` | 项目文件变化（按项目路径） |
| 用量 | `usage.changed`、`usage.status` | 用量数值与状态 |
| 市场与 MCP | `market.keysChanged`、`market.discoveryChanged`、`market.skillTerminalChanged`、`market.mcpCheckChanged`、`market.mcpToolsChanged`、`market.connectionChanged` | 密钥、发现、终端、检查、工具变化、连接 |
| 设置 | `settings.open` | 打开设置到指定分区/条目/行 |
| 插件与记忆 | `plugins.changed`、`memory.changed` | 列表或开关变化 |
| 空闲释放 | `idleRelease.changed` | 空闲释放状态 |
| 宿主负载 | `host.load` | 负载读数 |
| Artifacts | `artifacts.changed`、`artifacts.version`、`artifacts.seen`、`artifacts.syncStopped`、`artifacts.writing`、`artifacts.activity`、`artifacts.comments`、`artifacts.canvas`、`artifacts.runtime`、`artifacts.consentAsked`、`artifacts.consentSettled`、`artifacts.consentsChanged` | 列表、版本、已读、同步停止、写入位置、活跃度、评论、画布、运行时流、授权询问/结束、授权列表 |
| Routine | `routine.changed`、`routine.removed`、`routine.run` | 任务变化、移除、运行状态 |
| Workflow 与 Task | `task.changed`、`task.removed`、`workflows.changed`、`workflows.suggestion` | 任务与工作流库、建议卡 |
| Bot | `bot.changed`、`bot.removed`、`bot.request`、`bot.memoryProposals`、`bot.channelsChanged`、`bot.targetsChanged` | Bot 定义、请求、记忆提案、频道、目标元数据 |
| 浏览器 | `browser.call`、`browser.originDecided`、`browser.turnEnded`、`browser.askAnswered`、`browser.tabs` | 设备调用、站点决策、回合结束、步骤应答、标签页 |
| Provider | `providers.changed`、`agentProviders.changed` | 提供商与绑定变化 |

`AgentsApi` 则定义了客户端可用的四个入口：`request(method, params)`、`onEvent(listener)`、`onConnection(listener)`、`restart()`。其中 `restart()` 只用于「宿主崩溃过多次」后的重新拉起。

**章节来源**
- [agent-host.ts:3826-3920](file://src/shared/agent-host.ts#L3826-L3920)

### 生命周期状态

宿主从「未初始化」到「就绪」，再到「关闭或崩溃」，状态迁移由 `start.ts` 与主进程共同驱动。

```mermaid
stateDiagram-v2
    [*] --> 未初始化
    未初始化 --> 初始化中 : "host:init"
    初始化中 --> 就绪 : "AgentHost.start 成功"
    初始化中 --> 崩溃 : "start 拒绝 → exit(1)"
    就绪 --> 就绪 : "settings / market-keys / RPC"
    就绪 --> 关闭中 : "host:shutdown"
    关闭中 --> [*] : "host:stopped → exit(0)"
    就绪 --> 崩溃 : "进程级异常"
    崩溃 --> 未初始化 : "主进程退避重启"
```

**图表来源**
- [start.ts:52-125](file://src/agent-host/start.ts#L52-L125)
- [start.ts:417-435](file://src/agent-host/start.ts#L417-L435)

在「未初始化」阶段，端口连接请求会被拒绝并关闭端口（`connect` 返回 false 时 `port.close()`），这是排障时「窗口一直空白」的重要线索。

**章节来源**
- [start.ts:425-435](file://src/agent-host/start.ts#L425-L435)

## 依赖分析

宿主对 `@shared/*` 的依赖非常密集：`HOST_METHODS`、`HostEvent`、`AgentStatus`、`SessionSummary`、`Project`、`Routine`、`BotView`、`ArtifactState` 等类型都来自共享层；这保证了主进程、渲染进程与宿主对同一协议有一致定义。

```mermaid
graph TB
    SHARED["@shared/agent-host 协议与类型"]
    CONTROL["@shared/host-control 主进程控制消息"]
    CHANNEL["@shared/port-channel / port-rpc"]
    THREAD["@shared/thread 线程类型"]
    ASHARE["@shared/ashare-stocks A 股类型"]
    MEM["@shared/stock-memory 记忆解析"]
    ROUTINE["@shared/routines"]
    WORKFLOW["@shared/workflow"]
    BOTS["@shared/bots"]
    ARTIFACT["@shared/artifacts"]

    IDX["index.ts"] --> CONTROL
    IDX --> CHANNEL
    ST["start.ts"] --> SHARED
    ST --> CONTROL
    HOST["host.ts"] --> SHARED
    HOST --> THREAD
    HOST --> ASHARE
    HOST --> ARTIFACT
    DISP["session-dispatcher.ts"] --> ROUTINE
    DISP --> WORKFLOW
    DISP --> BOTS
    STO["storage.ts"] --> MEM
    STO --> ROUTINE
    STO --> THREAD
    DB["threads/db.ts"] --> ARTIFACT
    DB --> THREAD
    DB --> WORKFLOW
```

**图表来源**
- [index.ts:4-9](file://src/agent-host/index.ts#L4-L9)
- [start.ts:2-14](file://src/agent-host/start.ts#L2-L14)
- [host.ts:10-100](file://src/agent-host/host.ts#L10-L100)
- [session-dispatcher.ts:8-36](file://src/agent-host/session-dispatcher.ts#L8-L36)
- [storage.ts:1-55](file://src/agent-host/storage.ts#L1-L55)
- [threads/db.ts:6-60](file://src/agent-host/threads/db.ts#L6-L60)

耦合特征：

- **强内聚**：`catalog.ts` 只依赖各 Agent 定义与少量安装/探测工具，不依赖 `host.ts`，可单独测试。
- **单向下行**：`index.ts → start.ts → host.ts → 领域模块`，领域模块之间通过显式依赖注入协作，避免环形依赖。
- **可替换点**：`launcher`、`detect`、`protocols`、`drivers`、`threadWorker`、`usageWorker`、`processControl`、`onCreated` 等选项让测试可以在不启动真实进程的情况下覆盖关键依赖。
- **工作线程隔离**：SQLite 与用量数据库都在 worker 中执行，宿主只持有代理对象，降低事件循环阻塞风险。

## 性能考量

| 机制 | 目的 | 代价 / 权衡 |
|---|---|---|
| 窗口事件白名单（`events`） | 只把窗口需要的 `HostEvent` 序列化并发送 | 白名单配置错误会导致界面不更新 |
| JSON 去抖写（`debounceMs`） | 减少高频写入磁盘 | 进程被强杀时可能丢失最后一次去抖窗口内的写入 |
| `compact` / `serializeRaw` | 大文件不缩进、支持增量序列化，降低 CPU 与体积 | 需要自定义序列化正确性 |
| 原子写 + `fsync` | 崩溃安全 | 每次写盘有同步开销 |
| SQLite 分页（`PAGE_ENTRIES` / `PAGE_LIMIT`） | 避免一次加载整段会话 | 需要多次往返 |
| 工具条目 gzip（`KTGZ:`） | 显著压缩大工具输出 | 压缩/解压有 CPU 成本，且仅在压缩率 ≥ 15% 时采用 |
| 线程库在 worker | 隔离 `node:sqlite` 同步调用 | 需要跨线程消息传递 |
| 负载监控按需订阅 | `host.load.watch` 才读取机器负载 | 观察者断开后需要及时 `unwatch` |
| 空闲释放（`IdleRelease`） | 按设置与系统内存释放空闲 Claude Code 会话 | 释放后再次使用需重新启动 |
| 分发摘要短缓存（15 秒） | 缓解创建/发送与会话更新竞态 | 缓存期内可能看到稍旧的摘要 |
| 台账上限 200 条 | 防止持久化文件无限增长 | 超出的历史分发不再保留 |

## 排障指南

### 启动失败

| 现象 | 可能原因 | 排查步骤 |
|---|---|---|
| 窗口空白、端口立即关闭 | 消息早于 `host:init` 到达；`connect` 在宿主未就绪时被调用 | 查看日志中是否有 `A message arrived before host:init`；确认主进程先发 `host:init` 再发 `host:connect` |
| 日志出现 `host:init arrived twice; ignored` | 主进程重复初始化 | 检查主进程是否在重启后重复发送初始化；第二个实例不会生效 |
| 进程直接退出（退出码 1） | `AgentHost.start()` 整体失败 | 查看 stderr 中的 `Agent host failed to start:` 堆栈；重点检查 `userDataPath`、worker 路径、Harness 目录是否可写 |
| 插件能力不可用 | `connectPluginHost` 在宿主未构造前到达且宿主最终未创建 | 端口会被关闭；确认插件宿主启动时序晚于 `host:init` |

**章节来源**
- [start.ts:52-125](file://src/agent-host/start.ts#L52-L125)
- [start.ts:425-435](file://src/agent-host/start.ts#L425-L435)

### Host 崩溃

| 现象 | 说明 | 处理 |
|---|---|---|
| 单个 Promise 拒绝但宿主仍运行 | `unhandledRejection` 被捕获并记录 `Unhandled rejection: ...`，不会结束进程 | 依据堆栈定位具体模块；这通常不是进程退出原因 |
| 进程级崩溃（原生崩溃、OOM） | 宿主无法自行恢复 | 由主进程退避重启；客户端可调用 `AgentsApi.restart()`（仅在崩溃过多次后有效） |
| 重启后会话状态不一致 | JSON 采用原子写，线程库有事务，通常不会半写 | 检查 `LoadStatus` 是否为 `corrupt` 或 `newer`；`newer` 表示文件来自更高版本，宿主只读不回写 |
| 重启后线程库不可用 | `threadWorker` 缺失或 worker 启动失败 | 宿主会把 `threads` 设为 `null`，会话仍可运行但不落库；检查 `threadWorkerPath` 与 worker 脚本 |

**章节来源**
- [start.ts:118-125](file://src/agent-host/start.ts#L118-L125)
- [storage.ts:151-200](file://src/agent-host/storage.ts#L151-L200)
- [host.ts:650-670](file://src/agent-host/host.ts#L650-L670)

### 就绪超时

| 现象 | 原因 | 处理 |
|---|---|---|
| 主进程等待「宿主就绪」超时 | `host:init` 未发出、路径错误导致 `start()` 长时间挂起、或 worker 无法创建 | 检查初始化参数是否齐全（`userDataPath`、`threadWorkerPath`、`usageWorkerPath`），确认目录权限与磁盘空间 |
| 启动期 RPC 互相等待 | 启动过程中某个调用又等待 IPC 或唤醒插件 | `start.ts` 已用 `withCreatedHost` 让 `*-result` 与 `connectPluginHost` 直投已构造实例；若仍超时，检查是否有自定义依赖在 `onCreated` 之前阻塞 |
| 插件宿主端口被关闭 | 宿主尚未构造完成 | 确认 `connectPluginHost` 在 `host:init` 之后触发 |
| 首次启动特别慢 | 迁移旧数据、移动 Harness 安装目录、探测 Agent | 查看日志中的迁移与目录移动记录；`moveHarnessInstalls` 在跨卷时会先复制再删除 |

**章节来源**
- [start.ts:101-125](file://src/agent-host/start.ts#L101-L125)
- [host.ts:540-566](file://src/agent-host/host.ts#L540-L566)

### SQLite 锁冲突

`threads/db.ts` 使用 `node:sqlite` 的同步 API，且所有访问都在线程 worker 内完成。锁冲突（如 `SQLITE_BUSY`）通常来自「多个进程/实例同时写同一个数据库文件」或「未提交的长事务」。

| 排查方向 | 建议 |
|---|---|
| 是否有多个宿主实例 | 确认没有两个宿主指向同一个 `userDataPath`；重复 `host:init` 已被忽略，但外部脚本或测试进程可能另起实例 |
| 是否有残留 worker | 进程异常退出后可能留下未释放的句柄；结束残留进程后重启宿主 |
| 事务是否过长 | 检查批量写入是否包在单个事务里；分页读取与写入应分离，避免长时间持有写锁 |
| 写操作是否集中在启动期 | 启动时会做 schema 创建与迁移；大量会话导入会放大锁竞争，建议分批导入 |
| 磁盘是否满 | 磁盘写失败会通过 `notifyStorageWrite` 暴露；`writeFileAtomic` 失败会清理临时文件并抛出 |

补充：JSON 文件的 `renameWithRetry` 只处理 `EPERM` / `EACCES` / `EBUSY`，与 SQLite 的锁是两套机制；若看到的是文件重命名失败，应排查杀毒软件、索引器或同步盘占用，而不是数据库锁。

**章节来源**
- [threads/db.ts:1-6](file://src/agent-host/threads/db.ts#L1-L6)
- [threads/db.ts:103-125](file://src/agent-host/threads/db.ts#L103-L125)
- [storage.ts:90-150](file://src/agent-host/storage.ts#L90-L150)

## 结论

Agent Host 是一个「薄入口 + 厚组装」的 Utility Process 服务：

- **入口极薄**：`index.ts` 只做 Electron 端口适配，`start.ts` 只做握手、依赖注入与消息路由，两者加起来不足 500 行。
- **组装极厚**：`host.ts` 用约 7850 行把 Agent 目录、会话、项目、文件、MCP、Artifacts、Bots、Routines、Workflow、Usage、记忆、A 股等能力装配到一个状态中心，并通过 `HOST_METHODS` / `HostEvent` 形成稳定协议。
- **扩展点清晰**：新增 Agent 主要改 `agents/` 与 `catalog.ts`；新增协议主要改 `drivers.ts` 与对应驱动目录；两者都受 `driver.ts` 的统一契约约束。
- **持久化可靠**：JSON 采用版本迁移 + 原子写 + 重试 + 写结果观察；SQLite 采用独立 worker + 严格 schema + 分页 + gzip + 事务，兼顾崩溃安全与读取性能。
- **可观测性充足**：`start.ts` 对异常消息、重复初始化、未处理拒绝都有日志；`collectDiagnostics` 可在排障时导出诊断包；负载、空闲释放、分发台账等都有明确事件。

排查问题时，建议按「端口是否连上 → `host:init` 是否到达 → `AgentHost.start()` 是否成功 → worker 是否可用 → 具体领域 RPC」的顺序逐层定位，可覆盖绝大多数启动失败、崩溃、超时与数据库锁问题。

> 再次说明：A 股相关的股票档案、交易预案、研究论点、研究摘要等均由本地文件承载，仅供研究参考，**不构成投资建议**。