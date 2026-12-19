# Agent 目录与协议驱动

<cite>
**本文引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [connection.ts](file://src/agent-host/connection.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [zcode.ts](file://src/agent-host/agents/zcode.ts)
- [fake-agent.ts](file://src/agent-host/agents/fake-agent.ts)
- [host-basics.test.ts](file://src/agent-host/integration/host-basics.test.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
</cite>

## 目录

1. 引言：三层模型的由来
2. 项目结构与三层模型的位置
3. 核心组件
4. 架构总览
5. 详细组件分析
6. 依赖分析
7. 新增 Agent 的最小改动清单
8. 新增协议驱动的最小改动清单
9. 章节拆分建议：目录安装与协议适配
10. 性能与可靠性考量
11. 故障排查
12. 结论

## 引言：三层模型的由来

Kettu 要面对几十个形态各异的编码智能体：有的以 npm 包形式安装，有的以系统命令形式存在，有的把 SDK 直接加载进宿主进程，有的则运行一个只提供 HTTP/JSON-RPC 的服务端。如果让会话、标题、报告、工作区等业务代码直接认识每一种智能体，代码会迅速退化成一张无法维护的条件分支网。

Kettu 的解法是把这件事拆成三层：

1. **Agent 定义（catalog）**——用一份纯数据描述“这个产品是谁、怎么启动、怎么检测、优先说哪种协议”。所有定义集中在 `src/agent-host/agents/` 下的 50 个模块里，由 `catalog.ts` 统一注册。
2. **协议驱动（driver）**——把“启动进程”和“建立连接”抽象成 `AgentDriver`，由 `drivers.ts` 用一张 `DRIVERS` 表把九种协议映射到具体驱动实现。业务代码只问“给我这个智能体的驱动”，不关心它背后是子进程 stdio 还是宿主内的 SDK。
3. **连接（connection）**——`AgentConnection` 是驱动产出的统一能力面，会话生命周期、回合推进、权限请求、分支与回退、后台任务、上下文直读等能力都在这里声明；会话代码只依赖它。

本页是这一章的总览。按照文档规划，本章需要拆成两个子篇章分别展开：**子篇章一“Agent 目录与安装”**讲定义字段、注册表、检测与安装路线；**子篇章二“协议适配与连接”**讲驱动契约、九种协议实现与连接能力协商。本页负责把两端的边界、数据流与扩展点讲清楚。

## 项目结构与三层模型的位置

三层模型对应的文件都位于 `src/agent-host/` 根目录及其子目录：

- `catalog.ts`（约 1450 行）是**注册中心**：集中 import `agents/` 下约 50 个定义模块，再导出目录重建函数、检测入口、启动规格类型与共享辅助函数。
- `driver.ts` 是**抽象契约**：定义传输通道、驱动上下文、`ProcessDriver` 与 `HostedDriver`。
- `drivers.ts` 是**映射表**：`DRIVERS` 把 `acp`、`acp-folders`、`claude-sdk`、`cline-sdk`、`codex-app-server`、`dsh-sdk`、`opencode-server`、`pi-rpc`、`zcode-cli` 九种协议绑定到具体驱动，并提供 `preferredProtocol`、`protocolFor`、`driverOf`。
- `connection.ts` 是**能力契约**：`AgentConnection` 与配套类型（`SessionTarget`、`ConnectionHooks`、`AgentInit`、`PermissionRequest` 等）。
- `harness-manifest.ts` 是**版本规则来源**：按 Kettu 版本给出推荐版本、可用范围、损坏版本、首选接口回退与放行规则。
- `agents.ts` 是**编排者**：启动、检测、选协议、取驱动、建立连接、初始化握手都在这里串起来。

```mermaid
flowchart TB
    subgraph CAT["定义层：catalog.ts"]
        DEFS["agents/ 下约 50 个 AgentDefinition 模块"]
        BUILD["buildCatalog() 目录重建"]
        DETECT["detectAgent() 检测"]
        SPEC["LaunchSpec 启动规格"]
    end
    subgraph DRV["驱动层：driver.ts 与 drivers.ts"]
        PICK["preferredProtocol / protocolFor / driverOf"]
        TABLE["DRIVERS 九项映射表"]
        PROCESS["ProcessDriver 进程驱动"]
        HOSTED["HostedDriver 宿主驱动"]
    end
    subgraph CONN["连接层：connection.ts"]
        API["AgentConnection 会话与回合契约"]
        TYPES["SessionTarget / ConnectionHooks / AgentInit"]
    end
    MANIFEST["harness-manifest.ts 版本规则"]
    MANAGER["agents.ts 智能体管理器"]
    MANIFEST --> PICK
    DEFS --> BUILD
    BUILD --> MANAGER
    DEFS --> DETECT
    DETECT --> SPEC
    SPEC --> MANAGER
    MANAGER --> PICK
    PICK --> TABLE
    TABLE --> PROCESS
    TABLE --> HOSTED
    PROCESS --> API
    HOSTED --> API
    API --> TYPES
    API --> MANAGER
```

**图表源码**
- [catalog.ts:363-402](file://src/agent-host/catalog.ts#L363-L402)
- [drivers.ts:16-70](file://src/agent-host/drivers.ts#L16-L70)
- [driver.ts:82-123](file://src/agent-host/driver.ts#L82-L123)
- [connection.ts:583-620](file://src/agent-host/connection.ts#L583-L620)
- [harness-manifest.ts:186-235](file://src/agent-host/harness-manifest.ts#L186-L235)
- [agents.ts:1859-1875](file://src/agent-host/agents.ts#L1859-L1875)

**本节源码**
- [catalog.ts:1-88](file://src/agent-host/catalog.ts#L1-L88)
- [catalog.ts:145-169](file://src/agent-host/catalog.ts#L145-L169)
- [drivers.ts:1-27](file://src/agent-host/drivers.ts#L1-L27)

## 核心组件

### catalog.ts：约 1450 行的定义注册中心

`catalog.ts` 的头部注释把自身定位说得很直接：它承载“每个内置智能体共享的东西”——类型、启动与检测辅助函数，以及 `agents/` 下“一模块一智能体”的清单。

它承担四类职责：

1. **类型中枢**：`LaunchKind`、`AgentProtocol`、`PreferredProtocol`、`AgentDefinition`、`LaunchSpec`、`Detection`、`AdapterPlan`、`UnusedProgram`、`ModelNote` 等都在此定义，定义模块只 import 类型，不 import 实现，避免循环依赖。
2. **注册表**：逐行 import 50 个定义模块，原样再导出（注释说明“重新导出，使定义仍可从列出它的目录读取”），并用 `buildCatalog(fakeAgentPath)` 生成数组。
3. **检测入口**：`detectAgent()` 是“不启动也能知道能不能跑”的唯一入口，返回 `available`、`not-installed`、`node-missing`、`node-outdated` 四类状态之一。
4. **共用辅助**：`protocolOf()`、`displayCommand()`、`packageDir()`、`programRange()`、`configFolders()`、`carriesAgents()`、`modelNoteOf()`、`binaryProgramOf()`、`userProgramFound()` 等。

`buildCatalog()` 的顺序是有意义的：数组以 Claude Code、Codex、OpenCode、Pi 开头，随后是其余内置智能体。`fakeAgent` 是工厂函数而非常量，只有当主进程传入脚本路径时才被 `push` 进目录，因此测试环境可以完全不带假智能体。

**本节源码**
- [catalog.ts:1-88](file://src/agent-host/catalog.ts#L1-L88)
- [catalog.ts:145-169](file://src/agent-host/catalog.ts#L145-L169)
- [catalog.ts:304-306](file://src/agent-host/catalog.ts#L304-L306)
- [catalog.ts:308-402](file://src/agent-host/catalog.ts#L308-L402)
- [catalog.ts:420-445](file://src/agent-host/catalog.ts#L420-L445)
- [catalog.ts:591-673](file://src/agent-host/catalog.ts#L591-L673)

### driver.ts：启动与连接的抽象

`driver.ts` 的核心判断只有一句话：**进程驱动**通过 Kettu 为智能体启动的那一个进程的 stdio 说话；**宿主驱动**运行在 agent host 内部，自己按需 `spawn`（例如每个会话一个 CLI），并把每个进程登记到该智能体的进程树中，这样空闲停止、重启、退出或崩溃都能一并停掉它们。

它定义了三组契约：

- **传输**：`StdioTransport`（stdin/stdout）与 `MessageTransport`（可读写的消息流，供测试与开发在同一进程内运行智能体），合称 `AgentTransport`。
- **上下文**：`DriverContext` 提供定义、连接钩子、启动规格、环境、home 目录、平台与主进程 PID；`HostedContext` 在此基础上追加 `spawn`、`currentCli`、`cliVersion`、`kettuDir`、`nodeRuntime`、`clineHostPath`、`claudeSettingsDir`、`folderConfigOff` 等宿主能力。
- **驱动**：`ProcessDriver.connect(transport, context)` 与 `HostedDriver.connect(context)`，两者都可选实现 `restoreConfig()`（在不启动智能体的前提下升级已存配置），也都可以声明 `reads`，让宿主在智能体尚未启动时就知道连接是否支持直读限额、上下文或上下文估算。

`AgentDriver` 就是二者的联合类型，`kind` 字段决定管理器走哪条启动路径。

**本节源码**
- [driver.ts:1-35](file://src/agent-host/driver.ts#L1-L35)
- [driver.ts:37-80](file://src/agent-host/driver.ts#L37-L80)
- [driver.ts:82-123](file://src/agent-host/driver.ts#L82-L123)

### connection.ts：会话与回合能力的统一契约

`connection.ts` 的头注释明确了它的地位：无论智能体说哪种协议，会话、智能体与报告代码**只使用这一层**，由各协议的驱动去实现。

`AgentConnection` 的能力可以按职责分组理解：

| 能力组 | 主要成员 | 说明 |
| --- | --- | --- |
| 生命周期 | `closed`、`isClosed`、`close()`、`initialize()` | 初始化返回 `AgentInit`，其中携带协议版本、名称、版本与一整套能力开关 |
| 登录与账户 | `authenticate()`、`readAuthStatus?()`、`logout()` | 可选的登录状态刷新，登录客户端负责打开链接与取消 |
| 会话生命周期 | `newSession()`、`loadSession()`、`resumeSession()`、`forkSession()`、`closeSession()`、`deleteSession()`、`listSessions()`、`copySession?()` | 打开、重放、恢复、分叉、关闭、删除、列举、复制 |
| 分支与回退 | `canRewind?()`、`rewindSession?()`、`stageRewind?()`、`unstageRewind?()`、`listBranches?()`、`switchBranch?()` | 原生分支树读取与切换，以及“把编辑退回到某条消息”的两阶段暂存 |
| 回合 | `register()`、`unregister()`、`reopen()`、`rootOf()`、`prompt()`、`collect()`、`steer()`、`cancel()` | 把某会话的更新路由到 `SessionTarget`，并支持回合中注入消息 |
| 后台任务 | `stopTask?()`、`cancelTaskPrompt?()`、`taskOutput?()`、`taskLog?()` | 停止任务、为无独立进程的任务构造取消指令、分段读取日志 |
| 辅助问答 | `sideQuestion?()`、`injectHistory?()`、`sampleNextMessage?()`、`answerQuestion?()` | 旁路提问、追加历史、单次下一条消息建议、隐藏会话单问单答 |
| 模式与配置 | `setMode()`、`setConfigOption()`、`defaultMode?()`、`offersFullAccess?()`、`setPromptSuggestionsPaused?()` | 权限模式、配置项、建议暂停 |
| 隐藏会话 | `hiddenSessions`、`unpromptedSessions`、`allowsKettuTools?`、`removeHidden()` | Kettu 自用会话能否创建、能否无痕删除 |
| 直读 | `readLimits?()`、`readContext?()`、`readContextEstimates?()`、`request?()` | 由智能体自身回答限额与上下文构成；缺失时宿主改走报告命令 |
| 子代理 | `loadStandaloneSubagent?()`、`ensureSubagentLoaded?()` | 在临时子进程回放子代理，或在父进程内按需加载 |

配套类型同样重要：`SessionTarget` 是“活会话”递给连接的能力集合（应用更新、请求权限、发送消息、读取智能体文件与项目文件）；`ConnectionHooks` 是连接向宿主回报的钩子（流量、账户、登录结束时间、模型提供方、认证状态、日志）；`PermissionRequest` 与 `PermissionAnswer` 定义权限卡片的数据与答复形态；`AgentInit.capabilities` 则是一张细粒度的能力清单（加载、列举、恢复、分叉、关闭、删除、标题来源、登出、登录状态、注入、回退、回退含文件等）。

异常方面，`AgentRequestError` 携带 `auth_required`、`agent_error`、`closed` 三种类别，另有 `RewindPointMissingError` 与 `SideQuestionUnsupported` 表示能力缺口。

**本节源码**
- [connection.ts:1-30](file://src/agent-host/connection.ts#L1-L30)
- [connection.ts:32-75](file://src/agent-host/connection.ts#L32-L75)
- [connection.ts:77-150](file://src/agent-host/connection.ts#L77-L150)
- [connection.ts:174-243](file://src/agent-host/connection.ts#L174-L243)
- [connection.ts:583-821](file://src/agent-host/connection.ts#L583-L821)

### drivers.ts：协议到驱动的映射表

`drivers.ts` 只有 70 行，却是整个协议层的中枢。它的内容分为四块：

1. `DRIVERS`：类型是 `Readonly<Record<AgentProtocol, AgentDriver>>`，键是九种协议，值是九个驱动常量。由于 `Record` 要求穷尽联合类型，任何新增协议只要没登记，TypeScript 就会报错——这是一个刻意设计的“编译期清单”。
2. `DriverOverrides`：`protocols` 可按智能体 id 覆盖协议（注释举的例子是“把假 ACP 智能体放在另一个 id 下”），`drivers` 可按协议覆盖驱动实现，测试因此无需改动生产表。
3. `preferredProtocol()`：判断“能不能走首选接口”，不能则返回 `null`，由调用方回落到定义自身的协议。
4. `protocolFor()` 与 `driverOf()`：前者按“显式选择 → 覆盖表 → 定义协议（缺省 acp）”的优先级求协议；后者再用覆盖表或 `DRIVERS` 求出驱动。

**本节源码**
- [drivers.ts:16-35](file://src/agent-host/drivers.ts#L16-L35)
- [drivers.ts:37-70](file://src/agent-host/drivers.ts#L37-L70)

### harness-manifest.ts：版本规则与首选协议的裁决依据

清单文件 `harnesses.json` 由下载服务签名，内容只包含版本、范围与哈希；某一智能体“是什么、从哪里来”仍留在目录里。一条 `HarnessRule` 的字段直接参与协议选择：

| 字段 | 含义 | 对协议选择的影响 |
| --- | --- | --- |
| `kettu` | 该规则适用的 Kettu 版本范围 | 决定哪条规则被选中（第一条命中的规则） |
| `supported` | 可正常工作的版本范围 | `usable()` 判断用户程序是否可用 |
| `recommended` | 推荐版本 | 安装向导与版本选择 |
| `broken` | 明确不可用的版本或范围 | 命中即判为损坏 |
| `fallback` | 首选接口不可用的版本范围 | `heldBack()` 命中时禁用首选协议 |
| `preferred` | 超出目录 `checked` 范围但仍可走首选接口的版本 | `letThrough()` 命中时允许首选协议 |
| `sha256` | 各平台归档的哈希 | 安装校验 |

配套函数各司其职：`ruleFor()` 按 Kettu 版本取规则，`isBroken()` 判损坏，`usable()` 判可用，`heldBack()` 判回退，`letThrough()` 判放行，`inNpmRange()` 是带预发布版本的 semver 判断。签名校验 `verifyManifest()` 同时验证载荷大小、base64url 字符、Ed25519 签名、序列号是否过期；`fetchManifest()` 则负责带超时抓取，并对重定向、非 2xx、超大响应分别给出可诊断的英文原因。

**本节源码**
- [harness-manifest.ts:1-60](file://src/agent-host/harness-manifest.ts#L1-L60)
- [harness-manifest.ts:120-203](file://src/agent-host/harness-manifest.ts#L120-L203)
- [harness-manifest.ts:204-253](file://src/agent-host/harness-manifest.ts#L204-L253)

## 架构总览

三层模型在运行时的配合可以概括为一条主干：**检测 → 决定协议 → 取驱动 → 建连接 → 初始化握手 → 交给会话层**。

```mermaid
sequenceDiagram
    participant MGR as "agents.ts 管理器"
    participant CAT as "catalog.ts 目录与检测"
    participant MAN as "harness-manifest.ts 规则"
    participant MAP as "drivers.ts 映射"
    participant DRV as "具体驱动"
    participant CONN as "AgentConnection"
    MGR->>CAT: "detectAgent(def, ctx)"
    CAT-->>MGR: "Detection（available 或不可用原因）"
    MGR->>MAN: "ruleFor(manifest, harnessId, kettuVersion)"
    MAN-->>MGR: "HarnessRule 或 null"
    MGR->>MAP: "preferredProtocol(def, version, rule, failed)"
    MAP-->>MGR: "协议或 null"
    MGR->>MAP: "driverOf(def, overrides, chosen)"
    MAP-->>MGR: "AgentDriver"
    alt "进程驱动"
        MGR->>DRV: "connect(未启动进程的 stdio 传输, DriverContext)"
    else "宿主驱动"
        MGR->>DRV: "connect(HostedContext 含 spawn 与 currentCli)"
    end
    DRV-->>MGR: "AgentConnection"
    MGR->>CONN: "initialize(appVersion, signal)"
    CONN-->>MGR: "AgentInit 与 capabilities"
    MGR->>CONN: "后续会话与回合调用"
```

**图表源码**
- [agents.ts:1859-1875](file://src/agent-host/agents.ts#L1859-L1875)
- [agents.ts:2288-2345](file://src/agent-host/agents.ts#L2288-L2345)
- [catalog.ts:1097-1119](file://src/agent-host/catalog.ts#L1097-L1119)
- [drivers.ts:37-70](file://src/agent-host/drivers.ts#L37-L70)
- [connection.ts:583-620](file://src/agent-host/connection.ts#L583-L620)

从静态依赖看，三层之间是单向的：定义模块只依赖 `catalog.ts` 的类型；`drivers.ts` 依赖 `catalog.ts`、`driver.ts`、`harness-manifest.ts` 与九个驱动实现；驱动实现依赖 `connection.ts` 的类型；`agents.ts` 站在最上层同时使用目录、映射与连接，绝不反过来被底层依赖。

```mermaid
graph LR
    AGENTSFILES["agents/ 定义模块"] --> CAT["catalog.ts"]
    CAT --> MAN["harness-manifest.ts"]
    CAT --> INSTALL["安装器与 CLI 探测模块"]
    DRIVERS["drivers.ts"] --> CAT
    DRIVERS --> MAN
    DRIVERS --> DRV["driver.ts"]
    DRIVERS --> IMPL["九个协议驱动实现"]
    IMPL --> CONN["connection.ts"]
    DRV --> CONN
    MANAGER["agents.ts"] --> CAT
    MANAGER --> DRIVERS
    MANAGER --> DRV
    MANAGER --> CONN
```

**图表源码**
- [catalog.ts:1-88](file://src/agent-host/catalog.ts#L1-L88)
- [drivers.ts:1-14](file://src/agent-host/drivers.ts#L1-L14)
- [driver.ts:1-12](file://src/agent-host/driver.ts#L1-L12)
- [connection.ts:1-30](file://src/agent-host/connection.ts#L1-L30)
- [agents.ts:263-263](file://src/agent-host/agents.ts#L263-L263)

## 详细组件分析

### AgentDefinition：一份定义要回答的四个问题

`AgentDefinition` 的字段很多，但按“产品身份、启动方式、检测方式、协议偏好”四类归纳就清晰了。

| 类别 | 代表字段 | 说明 |
| --- | --- | --- |
| 产品身份 | `id`、`name`、`registryId`、`reportsAccount`、`modelNotes` | `id` 是 `HarnessId`；`registryId` 用于 ACP Registry 的安装与命名；`modelNotes` 描述 Kettu 已知的模型价格与适用场景 |
| 启动方式 | `launch`、`env`、`addedEnv`、`requiresNode`、`requiresUv`、`installs`、`cli` | `launch` 决定启动形态；`cli` 描述“用户自己的 CLI 才能真正运行”的适配器 |
| 检测方式 | `install`、`limitsReason`、`movedAccounts`、`configVariable`、`configFlag`、`mcpConfig` | `install.hint` 与 `install.url` 驱动安装提示；`configVariable`/`configFlag` 决定是否能为该智能体分配独立配置目录 |
| 协议偏好 | `protocol`、`preferred` | `protocol` 缺省为 `acp`；`preferred` 声明“能走就走”的首选接口与其 `checked` 版本范围 |
| 能力声明 | `pageSignIns`、`sharesSignIn`、`keySignIn`、`terminalSignIn`、`mcpServersByName`、`toolGateway`、`defersMcpTools`、`readsContext`、`contextEstimates` | 这些标志不改变协议，但改变宿主如何组织登录、MCP 工具暴露与上下文直读 |

三个实例可以说明字段的取舍差异：

- `CLAUDE_CODE`：声明 `protocol: 'claude-sdk'`，`launch` 是 `package` 且 `library: true`（驱动把入口模块加载进宿主，用户 Node.js 只负责 npm 安装），带 `fromVendor` 与 `updates: '~0.3.314'` 限定更新范围；同时声明 `installs` 的多条安装路线、`cli`、`configVariable`、`mcpConfig`、`defersMcpTools` 与四条 `modelNotes`。
- `ZCODE`：声明 `protocol: 'zcode-cli'`，`launch` 是 `binary`，注释明确“通过 `zcode-cli` 宿主驱动”复用其 OAuth 订阅登录与多账号隔离目录；带 `sharesSignIn`、`pageSignIns`、`limitsReason`、`mcpConfig`。
- `fakeAgent`：一个工厂函数，用 `node-script` 启动传入的脚本，协议不写即默认 `acp`，并声明 `pageSignIns`，专供端到端测试。

**本节源码**
- [catalog.ts:171-269](file://src/agent-host/catalog.ts#L171-L269)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [zcode.ts:1-28](file://src/agent-host/agents/zcode.ts#L1-L28)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)

### LaunchKind：四种启动形态

`LaunchKind` 是定义层的“启动方式枚举”，四种形态覆盖了 Kettu 遇到的全部安装与运行场景：

| 形态 | 关键字段 | 运行方式 |
| --- | --- | --- |
| `package` | `package`、`perSession`、`library`、`fromVendor`、`minimum`、`updates`、`args`、`env`、`command`、`installedAt` | 从 npm 装进数据目录，用用户的 Node.js 运行；`perSession` 走会话路由，每个会话一个适配器进程；`library` 不运行进程，由驱动把入口模块加载进宿主；`command` 描述用户自己安装的同名命令，在版本满足 `updates` 与 `minimum` 且清单不拦阻时优先运行 |
| `binary` | `command`、`args`、`perSession`、`sessionFlag`、`sessionArgs` | 直接运行系统命令；`perSession` 时由会话路由在会话自己的目录里启动，并按需追加会话标志 |
| `uvx` | `package`、`args`、`minimum` | 以 `uvx <package>==<version> <args>` 运行，首次使用才安装 |
| `node-script` | `script` | 用 Electron 自带的 Node.js 运行脚本，机器上无需另装 Node.js |

`displayCommand()` 负责把定义翻译成“给人看的命令行”，`packageSpec()`、`librarySpec()`、`installedSpec()` 负责翻译成真正可执行的 `LaunchSpec`。`LaunchSpec` 里还有两个值得注意的字段：`program` 指向会话路由背后真正的可执行文件（避免把 Node/Electron 运行时当成智能体程序），`cli` 记录传给 SDK 或由驱动自己运行的用户 CLI。

**本节源码**
- [catalog.ts:96-143](file://src/agent-host/catalog.ts#L96-L143)
- [catalog.ts:447-530](file://src/agent-host/catalog.ts#L447-L530)
- [catalog.ts:591-673](file://src/agent-host/catalog.ts#L591-L673)

### 检测：detectAgent 的决策顺序

`detectAgent()` 的注释直接给出了优先级：**先看设置里挑选的程序，再看用户自己安装的同名命令，最后才看 Kettu 自己的安装**。这对“package”和“uvx”两类智能体生效；对 `binary` 智能体则先找用户 CLI，再找 PATH 或 Kettu 安装。

```mermaid
flowchart TD
    START(["detectAgent(def, ctx)"]) --> CHOSEN{"设置里挑了程序且为 package 或 uvx？"}
    CHOSEN -->|"是"| EXEC{"可执行且不是桌面 GUI？"}
    EXEC -->|"否"| UNUSABLE["not-installed：程序不可用"]
    EXEC -->|"是"| HASCLI{"定义带 cli？"}
    HASCLI -->|"否"| OWN["按用户程序生成 LaunchSpec"]
    HASCLI -->|"是"| INSTALL
    CHOSEN -->|"否"| PKGCMD{"package 且带 command 且无 cli？"}
    PKGCMD -->|"是"| USERPROG{"找到版本合规的用户命令？"}
    USERPROG -->|"是"| OWN
    USERPROG -->|"否，但找到不可用版本"| INSTALLWARN["记录 unused 后继续检测安装"]
    PKGCMD -->|"否"| INSTALL
    INSTALLWARN --> INSTALL
    INSTALL["detectInstall：Kettu 安装或 PATH 程序"] --> KIND{"launch.kind"}
    KIND -->|"package"| NODECHK{"Node.js 与 npm 满足要求？"}
    NODECHK -->|"缺失"| NODEMISS["node-missing"]
    NODECHK -->|"过旧"| NODEOLD["node-outdated"]
    NODECHK -->|"满足"| ROUTER{"perSession 且无会话路由？"}
    ROUTER -->|"是"| NOROUTER["not-installed：无路由"]
    ROUTER -->|"否"| AVAIL
    KIND -->|"binary"| AVAIL
    KIND -->|"uvx"| AVAIL
    KIND -->|"node-script"| AVAIL
    AVAIL["available：spec 可为 null，等待首次安装"] --> END(["返回 Detection"])
    UNUSABLE --> END
    NODEMISS --> END
    NODEOLD --> END
    NOROUTER --> END
```

**图表源码**
- [catalog.ts:1097-1119](file://src/agent-host/catalog.ts#L1097-L1119)
- [catalog.ts:976-1020](file://src/agent-host/catalog.ts#L976-L1020)
- [catalog.ts:1035-1095](file://src/agent-host/catalog.ts#L1035-L1095)

`Detection` 的四类状态语义不同：`available` 未必带 `spec`（package 智能体在固定版本安装完成前为 `null`，由启动流程触发安装）；`not-installed`、`node-missing`、`node-outdated` 都带 `detail` 与结构化的 `reason`，便于界面给出可操作的提示。`userProgramFound()` 用来区分“用户自己装的程序”与“Kettu 装在数据目录里的程序”，判断依据是程序路径是否落在 `kettuDir` 之内。

**本节源码**
- [catalog.ts:532-590](file://src/agent-host/catalog.ts#L532-L590)
- [catalog.ts:591-673](file://src/agent-host/catalog.ts#L591-L673)

### 协议选择：preferredProtocol、protocolFor 与 driverOf

这是三层模型的“决策核心”，三个函数各管一件事：

- `preferredProtocol()` 回答“这次启动能不能走首选接口”，返回协议或 `null`。
- `protocolFor()` 回答“这次启动实际说哪种协议”，优先级为：显式传入的 `chosen` → `overrides.protocols[id]` → 定义协议（`protocolOf()`，缺省 `acp`）。
- `driverOf()` 回答“该用哪个驱动”，优先级为：`overrides.drivers[protocol]` → `DRIVERS[protocol]`。

`preferredProtocol()` 的四个拒绝条件必须同时理解，才不会把“首选没生效”误判成缺陷：

1. 定义没有 `preferred`；
2. 程序版本未知（`version === null`）；
3. 这个版本上一次走首选接口已经失败（`failed === version`）；
4. 版本既不在 `checked` 范围内，也没有被清单的 `preferred` 规则放行；或者被清单的 `fallback` 规则拦下。

```mermaid
flowchart TD
    S(["preferredProtocol(def, version, rule, failed)"]) --> P{"定义有 preferred？"}
    P -->|"否"| N["返回 null：用定义协议"]
    P -->|"是"| V{"version 非 null？"}
    V -->|"否"| N
    V -->|"是"| F{"failed 等于当前版本？"}
    F -->|"是"| N
    F -->|"否"| C{"在 checked 范围内或 letThrough 放行？"}
    C -->|"否"| N
    C -->|"是"| H{"heldBack 命中 fallback？"}
    H -->|"是"| N
    H -->|"否"| OK["返回 preferred.protocol"]
```

**图表源码**
- [drivers.ts:37-70](file://src/agent-host/drivers.ts#L37-L70)
- [harness-manifest.ts:204-217](file://src/agent-host/harness-manifest.ts#L204-L217)

集成测试把这些边界写成了可执行的规格：OpenCode 在 `2.3.2`、`2.4.1` 上首选 `opencode-server`，在 `2.0.32`、`3.0.0` 和版本未知时返回 `null`；清单 `preferred: '>=2.3.4 <3.0.1'` 能放行 `2.3.4` 与 `3.0.1`，`fallback: '3.0.1'` 又会把 `3.0.1` 拦下；上一次在该版本失败后不再首选；Cline 在 `3.0.74` 与 `3.1.0` 上首选 `cline-sdk`，`3.0.73` 与 `4.0.0` 则回落。测试同时确认 `protocolFor(OPENCODE, {}, null)` 得到 `acp`，`driverOf(OPENCODE).kind` 为 `process`，而 `opencode-server` 的驱动为 `hosted`。

**本节源码**
- [host-basics.test.ts:73-125](file://src/agent-host/integration/host-basics.test.ts#L73-L125)

### agents.ts 的编排：从启动到初始化

管理器把三层串起来的方式并不复杂，但顺序很关键：

1. 若定义不可用或没有 `spec`，先 `detect()`；仍不可用则抛出 `agent_unavailable`，并带上 `state` 与 `reason`。
2. `start()` 中若 `spec` 为 `null`，先安装包；随后**每次启动都重新计算** `slot.protocol = preferredProtocol(...)`，因此版本变化、清单变化或上一次失败都会影响本次选择。
3. 进入 `launch()` 后调用 `connect()`：`driverOf()` 取驱动；进程驱动先经启动器 `launch()` 拿到 stdio 传输，并把 PID 登记到进程树；宿主驱动则新建 `HostedRun`，把 `spawn`、`currentCli`、`nodeRuntime`、`kettuDir`、`clineHostPath`、`claudeSettingsDir`、`folderConfigOff` 一并交给驱动。
4. `initialize()` 与“进程提前退出”和“初始化超时”三者竞速；成功后缓存能力集（`ownTitles` 不入状态文件，因为它随握手返回），再按需读取登录状态、执行开户与 key 登录等智能体特有步骤。
5. 失败时先让首选协议“让位”（`leavePreferred` 后再用定义协议启动一次），再回退到上一个曾成功运行的安装版本（`fallBack`）；两者都不行才记录失败状态。
6. `restoreConfig()` 也走驱动：`driver(slot).restoreConfig?.()`，因此配置升级逻辑与协议实现同处一地。

```mermaid
stateDiagram-v2
    [*] --> "检测"
    "检测" --> "不可用" : "Detection 非 available"
    "不可用" --> [*] : "抛出 agent_unavailable"
    "检测" --> "安装"
    "安装" --> "选择协议" : "得到 LaunchSpec"
    "选择协议" --> "连接"
    "连接" --> "初始化"
    "初始化" --> "就绪" : "AgentInit 返回"
    "初始化" --> "首选让位" : "启动失败且有 preferred"
    "首选让位" --> "连接" : "改用定义协议"
    "初始化" --> "版本回退" : "仍失败且有旧版本"
    "版本回退" --> "连接"
    "版本回退" --> "失败" : "无旧版本"
    "失败" --> [*]
    "就绪" --> [*]
```

**图表源码**
- [agents.ts:1859-1919](file://src/agent-host/agents.ts#L1859-L1919)
- [agents.ts:2085-2150](file://src/agent-host/agents.ts#L2085-L2150)
- [agents.ts:2288-2345](file://src/agent-host/agents.ts#L2288-L2345)
- [agents.ts:2233-2237](file://src/agent-host/agents.ts#L2233-L2237)

### 驱动清单与协议差异

九个驱动常量分别由各协议目录导出，`drivers.ts` 只负责登记：

| 协议 | 驱动常量 | 典型连接方式 |
| --- | --- | --- |
| `acp` | `ACP_DRIVER` | 进程驱动，说智能体进程的 stdio |
| `acp-folders` | `ACP_FOLDERS_DRIVER` | 进程驱动，按会话目录启动，并可注入关闭目录配置的环境变量 |
| `claude-sdk` | `CLAUDE_SDK_DRIVER` | 宿主驱动（定义为 `library`，入口模块加载进宿主） |
| `cline-sdk` | `CLINE_SDK_DRIVER` | 宿主驱动（需要 `clineHostPath` 指向运行 SDK 的进程包） |
| `codex-app-server` | `CODEX_DRIVER` | 由 `codex/driver.ts` 实现决定，管理器对它有单独处理分支 |
| `dsh-sdk` | `DSH_DRIVER` | 宿主驱动 |
| `opencode-server` | `OPENCODE_SERVER_DRIVER` | 宿主驱动（集成测试断言 `kind` 为 `hosted`） |
| `pi-rpc` | `PI_DRIVER` | 宿主驱动（依赖 `nodeRuntime` 与 `kettuDir` 写入扩展） |
| `zcode-cli` | `ZCODE_DRIVER` | 宿主驱动（定义注释称其为“宿主驱动”） |

`acp-folders` 的差异体现在两处：目录里用 `FOLDER_PER_SESSION` 标志让每个会话的进程在自己的目录启动；定义可用 `folderConfigOff` 提供一组环境变量，或在启动前把文件写进 `adaptersDir/.extensions/<id>` 目录，再由 `HostedContext.folderConfigOff` 传入。

**本节源码**
- [drivers.ts:1-27](file://src/agent-host/drivers.ts#L1-L27)
- [driver.ts:60-123](file://src/agent-host/driver.ts#L60-L123)
- [catalog.ts:88-95](file://src/agent-host/catalog.ts#L88-L95)
- [catalog.ts:471-484](file://src/agent-host/catalog.ts#L471-L484)
- [agents.ts:2288-2300](file://src/agent-host/agents.ts#L2288-L2300)

### 用 overrides 做测试替换

`DriverOverrides` 是三层模型对测试最友好的设计：不改目录、不改 `DRIVERS`，就能替换协议或驱动。典型用法有三类：

- 把 `fakeAgent` 定义放到另一个 id 下，并用 `protocols` 指定它说 `acp`，从而在真实 UI 路径里跑假智能体。
- 用 `drivers` 把某个协议替换成内存驱动，在 `MessageTransport` 上直接收发消息，不启动任何进程。
- 在断言协议选择逻辑时，只调用 `preferredProtocol` / `protocolFor` / `driverOf` 三个纯函数，不触发任何 I/O。

**本节源码**
- [drivers.ts:29-35](file://src/agent-host/drivers.ts#L29-L35)
- [driver.ts:13-35](file://src/agent-host/driver.ts#L13-L35)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)
- [host-basics.test.ts:12-12](file://src/agent-host/integration/host-basics.test.ts#L12-L12)

## 依赖分析

三层模型的依赖关系可以画成两个方向：**定义向类型收敛，运行向契约收敛**。

```mermaid
classDiagram
    class AgentDefinition {
        +HarnessId id
        +string name
        +string registryId
        +AgentProtocol protocol
        +PreferredProtocol preferred
        +LaunchKind launch
        +Record env
    }
    class PreferredProtocol {
        +AgentProtocol protocol
        +string checked
    }
    class AgentDriver {
        <<union>>
    }
    class ProcessDriver {
        +kind process
        +reads DirectReads
        +restoreConfig(config, legacy) ConfigOption[]
        +connect(transport, context) AgentConnection
    }
    class HostedDriver {
        +kind hosted
        +reads DirectReads
        +restoreConfig(config, legacy) ConfigOption[]
        +connect(context) AgentConnection
    }
    class AgentConnection {
        +boolean isClosed
        +Promise closed
        +initialize(appVersion) AgentInit
        +newSession(cwd, options) OpenedSession
        +prompt(sessionId, blocks) PromptResult
        +register(sessionId, target) void
    }
    AgentDefinition --> PreferredProtocol : "可选声明"
    AgentDriver <|-- ProcessDriver
    AgentDriver <|-- HostedDriver
    ProcessDriver --> AgentConnection : "产出"
    HostedDriver --> AgentConnection : "产出"
```

**图表源码**
- [catalog.ts:145-269](file://src/agent-host/catalog.ts#L145-L269)
- [driver.ts:82-123](file://src/agent-host/driver.ts#L82-L123)
- [connection.ts:583-620](file://src/agent-host/connection.ts#L583-L620)

几点值得强调的耦合设计：

- **定义模块不 import 驱动**：`agents/*.ts` 只引用 `catalog.ts` 的类型，因此新增智能体不会牵连任何协议实现。
- **映射表强制穷尽**：`Record<AgentProtocol, AgentDriver>` 让“新增协议忘了登记驱动”在编译期暴露，而不是运行期才出现 `undefined.connect`。
- **清单不反向依赖目录**：`harness-manifest.ts` 只处理版本、范围与哈希，并引入签名校验、受限读取与代理抓取模块；它不知道任何智能体的业务含义。
- **连接层零业务依赖**：`connection.ts` 只引用共享类型（账户、上下文、线程配置项、计划限额等）与少量宿主内类型（shell、映射器、提供方启动规格），保证任何驱动都能独立实现它。

**本节源码**
- [catalog.ts:1-88](file://src/agent-host/catalog.ts#L1-L88)
- [drivers.ts:1-27](file://src/agent-host/drivers.ts#L1-L27)
- [harness-manifest.ts:1-20](file://src/agent-host/harness-manifest.ts#L1-L20)

## 新增 Agent 的最小改动清单

新增一个内置智能体，绝大多数情况下**只需要动定义层**，因为默认协议 `acp` 的驱动已经存在。

1. **新建定义模块**：在 `src/agent-host/agents/` 下新增一个文件，导出一个 `AgentDefinition` 常量。必须提供 `id`（类型为 `HarnessId`）、`name`、`registryId`、`launch`、`install.hint` 与 `install.url`；按产品实际情况补充 `protocol`、`preferred`、`cli`、`configVariable`、`mcpConfig`、`modelNotes`、`reportsAccount`、`pageSignIns`、`limitsReason` 等可选字段。可参考 `CLAUDE_CODE`（package + library + 多安装路线）与 `ZCODE`（binary + 宿主驱动 + 共享登录）两种不同风格。
2. **在 `catalog.ts` 登记**：顶部按字母序 import；在再导出块中加入常量，保证“定义仍可从列出它的目录读取”；在 `buildCatalog()` 的数组中放到合适位置（数组顺序即目录顺序，前四位是 Claude Code、Codex、OpenCode、Pi）。
3. **登记共享 id**：`AgentDefinition.id` 的类型来自 `@shared/thread` 的 `HarnessId`，新 id 必须先在该类型中存在，否则定义无法通过类型检查。
4. **确认安装形态**：`package` 需要可用的 `registryId` 与版本选择信息；`binary` 需要 `command`；`uvx` 需要包名与最低版本；`node-script` 需要脚本路径。若 Kettu 负责安装，还需要 `installs` 或适配器探测所需字段（`cli`、`fromVendor`、`minimum`、`updates` 等）。
5. **补齐文案键**：`install.hint`、`install.notice`、`movedAccounts` 的 `audience`/`refused` 都是 `HostKey`，需要在宿主的 i18n 文案中存在。
6. **判断是否需要首选协议**：若该产品提供比默认 ACP 更合适的接口，先确认 `DRIVERS` 中已有对应协议，再写 `preferred: { protocol, checked }`；`checked` 应覆盖已验证的版本范围。
7. **补测试**：在 `agents.test.ts` 或 `integration/host-basics.test.ts` 中增加定义字段、检测结果与协议选择的断言；纯逻辑断言无需启动进程。
8. **通常不需要改驱动**：只有该产品需要新协议，或需要 `restoreConfig` 之类的协议级迁移时，才进入下一节。

**本节源码**
- [catalog.ts:1-88](file://src/agent-host/catalog.ts#L1-L88)
- [catalog.ts:171-269](file://src/agent-host/catalog.ts#L171-L269)
- [catalog.ts:308-402](file://src/agent-host/catalog.ts#L308-L402)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [zcode.ts:1-28](file://src/agent-host/agents/zcode.ts#L1-L28)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [host-basics.test.ts:73-125](file://src/agent-host/integration/host-basics.test.ts#L73-L125)

## 新增协议驱动的最小改动清单

新增一种协议，需要同时动“枚举、实现、映射”三处，并验证连接契约的覆盖度。

1. **扩展协议枚举**：在 `catalog.ts` 的 `AgentProtocol` 联合类型中加入新值。这一步会立刻让 `DRIVERS` 的类型检查失败，从而强制完成第 3 步。
2. **实现驱动模块**：在 `src/agent-host/<协议目录>/driver.ts` 导出一个驱动常量，形状必须满足 `ProcessDriver` 或 `HostedDriver`：
   - 进程驱动实现 `kind: 'process'` 与 `connect(transport, context)`，从 `StdioTransport` 读取字节流并按协议分帧；
   - 宿主驱动实现 `kind: 'hosted'` 与 `connect(context)`，在需要时用 `spawn` 启动进程（进程会被登记进进程树，随智能体停止而停止），并可用 `currentCli` 重新定位用户 CLI；
   - 两者都可声明 `reads`（`limits`、`context`、`contextEstimates`），让宿主在启动前就知道能否直读；也可实现 `restoreConfig()` 升级已存配置。
3. **登记到 `DRIVERS`**：在 `drivers.ts` import 驱动常量并写入映射表。`Record<AgentProtocol, AgentDriver>` 会保证九项（或未来更多项）齐全。
4. **把定义指向新协议**：在目标 `AgentDefinition` 上写 `protocol: '<新协议>'`，或用 `preferred: { protocol: '<新协议>', checked: '<范围>' }` 让它成为“能走就走”的首选。前者是唯一协议，后者保留定义协议作为回落。
5. **实现 `AgentConnection`**：至少覆盖 `initialize`、`authenticate`、`logout`、`newSession`、`loadSession`、`resumeSession`、`forkSession`、`closeSession`、`deleteSession`、`listSessions`、`register`、`unregister`、`reopen`、`rootOf`、`prompt`、`collect`、`steer`、`cancel`、`setMode`、`setConfigOption`、`removeHidden` 及两个隐藏会话布尔值；其余能力按协议实际支持情况选择性实现，并通过 `AgentInit.capabilities` 如实上报，宿主据此决定回退策略（例如缺少 `readContext` 时改走报告命令）。
6. **处理权限与错误**：把协议侧的权限请求翻译成 `PermissionRequest`，把答复映射为 `PermissionAnswer`；错误尽量归类到 `AgentRequestError` 的 `auth_required`、`agent_error`、`closed` 三类，能力缺口用专门错误类型表达。
7. **补测试**：用 `DriverOverrides.drivers` 替换驱动做单元测试；用 `MessageTransport` 在同一进程内驱动协议状态机；如需端到端验证，可借 `fakeAgent` 的 `node-script` 形态。
8. **检查清单交互**：若新协议承载的是某个既有产品，确认 `preferredProtocol` 的 `checked` 范围与清单的 `preferred`/`fallback` 规则一致，避免出现“目录说能走、清单说不能走”的分歧。

**本节源码**
- [catalog.ts:145-169](file://src/agent-host/catalog.ts#L145-L169)
- [driver.ts:37-123](file://src/agent-host/driver.ts#L37-L123)
- [drivers.ts:16-70](file://src/agent-host/drivers.ts#L16-L70)
- [connection.ts:583-821](file://src/agent-host/connection.ts#L583-L821)
- [harness-manifest.ts:204-217](file://src/agent-host/harness-manifest.ts#L204-L217)

## 章节拆分建议：目录安装与协议适配

本页只做总览，真正的实现细节必须拆开讲，否则“定义字段”和“协议语义”会互相淹没。建议的拆分边界如下。

**子篇章一：Agent 目录与安装**
- `AgentDefinition` 逐字段语义与四类归纳；
- `LaunchKind` 四种形态与 `LaunchSpec` 的生成（`displayCommand`、`packageSpec`、`librarySpec`、`installedSpec`）；
- `detectAgent()` 的决策顺序与 `Detection` 四类状态；
- 安装路线：包安装、二进制安装、归档安装、uvx 安装、用户 CLI 复用；
- 版本选择与清单规则（`usable`、`broken`、`recommended`、`minimum`、`updates`、`fromVendor`）；
- 配置目录隔离（`configVariable`、`configFlag`、`configFolders`、`carriesAgents`）；
- 检测失败的诊断信息与 `UnusedProgram`（找到了但不能用的用户程序）；
- 新增 Agent 的完整清单与测试方式。

**子篇章二：协议适配与连接**
- `AgentDriver` 两种形态与传输抽象；
- 九个驱动的实现差异（ACP、ACP 按目录、Claude SDK、Cline SDK、Codex app-server、DSH SDK、OpenCode server、Pi RPC、ZCode CLI）；
- `AgentConnection` 的能力分组与可选方法语义；
- `AgentInit.capabilities` 与宿主的降级策略；
- 首选协议裁决：`preferredProtocol`、清单 `preferred`/`fallback`、失败让位与版本回退；
- 权限请求、登录、隐藏会话、子代理等跨协议语义；
- 用 `DriverOverrides` 与 `MessageTransport` 做协议测试；
- 新增协议驱动的完整清单。

两个子篇章共同引用本页的“三层模型”图与“检测 → 选协议 → 取驱动 → 建连接”主流程，避免重复叙述。

## 性能与可靠性考量

- **目录是纯数据**：`buildCatalog()` 每次调用只生成数组，不持有可变状态；`configFolders()` 只遍历目录与设置，适合在启动与设置变更时重复执行。
- **检测结果会被缓存**：管理器在槽位上保存 `detection`，启动前只在缺失或不可用时重新检测；`DetectContext.probeCli` 可选，测试环境可以完全跳过 CLI 探测。
- **协议选择只发生在启动时**：`preferredProtocol` 在每次 `start()` 时重算，`driverOf` 在每次取驱动时解析，二者都是常量级查表，不进入回合热路径。
- **进程归属清晰**：进程驱动的子进程由启动器管理并把 PID 登记进进程树；宿主驱动的每个进程都经 `spawn` 记录，空闲停止、重启、退出或崩溃时能整棵树一起停止，避免孤儿进程。
- **会话级路由而非全局广播**：连接把更新按会话 id 路由到 `SessionTarget`，`register` 会先补发早到的更新，`reopen` 让已关闭会话的更新等待下一次注册。这让多会话并发时不必做全量扫描。
- **直读能力前置声明**：`DirectReads` 让宿主在启动前就知道能否直读限额与上下文，减少“先启动再发现不支持”的无效开销；不支持时改走报告命令或隐藏会话。
- **清单拉取有边界**：载荷上限 128 KiB、响应上限为其两倍、超时与重定向拒绝、签名与序列号校验，任何一项不满足都返回结构化原因而不是部分可用的数据。

**本节源码**
- [catalog.ts:363-445](file://src/agent-host/catalog.ts#L363-L445)
- [driver.ts:37-80](file://src/agent-host/driver.ts#L37-L80)
- [connection.ts:640-700](file://src/agent-host/connection.ts#L640-L700)
- [harness-manifest.ts:60-118](file://src/agent-host/harness-manifest.ts#L60-L118)
- [harness-manifest.ts:219-253](file://src/agent-host/harness-manifest.ts#L219-L253)

## 故障排查

| 现象 | 可能原因 | 排查方向 |
| --- | --- | --- |
| 启动报 `agent_unavailable`，`state` 为 `not-installed` | 程序未安装、安装路径不可执行、选中的是桌面 GUI 应用、或 package 智能体尚无可用版本 | 查看 `Detection.detail` 与 `reason.kind`（`cannot-run`、`needs-npm`、`no-version`），确认 `install.url` 与安装路线 |
| `state` 为 `node-missing` | 未找到 Node.js，或找到但 `--version` 无法读取；library 形态只需 Node.js 来安装 | 区分 `detect.nodeMissing` 与 `detect.nodeToInstall` 两种提示，检查 `requiresNode` |
| `state` 为 `node-outdated` | Node.js 版本低于 `requiresNode` | 对比 `detail` 中的要求版本与实测版本 |
| `perSession` 智能体提示无路由 | 运行环境缺少会话路由程序 | 确认启动规格是否带 `sessionRouterPath`，此项在打包构建中始终存在 |
| 首选协议没有生效 | 版本未知、版本超出 `checked`、被清单 `fallback` 拦下、或该版本上次已失败 | 用 `preferredProtocol` 的四个拒绝条件逐条核对；检查 `slot.preferredFailed` |
| 首选协议启动失败但随后恢复 | 管理器先“让位”到定义协议，再回退到上一个成功版本 | 查看诊断事件中的启动命令与版本变化，确认回退符合预期 |
| 初始化超时或“就绪前退出” | 智能体握手慢、进程直接崩溃、stderr 有错误 | 查看 `initializeMs` 超时设置、进程退出信息与最近几行 stderr |
| 清单不可用 | 签名不成立、载荷过大、序列号过期、HTTP 非 2xx、发生重定向 | 错误原因由 `verifyManifest` 与 `fetchManifest` 给出，逐项对照 |
| 用户自己的程序“找到了但没用” | 版本不在 `updates`/`minimum` 范围，或被清单判为不可用 | 查看 `UnusedProgram.why` 的 `unusable`、`range`、`manifest` 三种原因 |
| 假智能体没有出现在目录里 | 未传入 `fakeAgentPath` | `buildCatalog()` 只在收到脚本路径时才 `push` 假智能体 |

**本节源码**
- [catalog.ts:555-673](file://src/agent-host/catalog.ts#L555-L673)
- [catalog.ts:1035-1119](file://src/agent-host/catalog.ts#L1035-L1119)
- [agents.ts:1860-1890](file://src/agent-host/agents.ts#L1860-L1890)
- [agents.ts:2092-2140](file://src/agent-host/agents.ts#L2092-L2140)
- [harness-manifest.ts:120-160](file://src/agent-host/harness-manifest.ts#L120-L160)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)

## 结论

Kettu 的 Agent 体系之所以能容纳几十个差异巨大的产品，靠的不是“大而全的适配器”，而是三层职责的严格切分：

- **定义层**把产品差异收敛成数据：`AgentDefinition` 回答身份、启动、检测与协议偏好，`catalog.ts` 作为注册中心统一 import、再导出与建目录，检测逻辑 `detectAgent()` 让“能不能跑”在不启动的前提下可回答。
- **驱动层**把运行差异收敛成两个契约：`ProcessDriver` 说子进程的 stdio，`HostedDriver` 在宿主内自行 `spawn`；`DRIVERS` 用穷尽式 `Record` 保证九种协议都有归属，`DriverOverrides` 让测试可以整体替换协议或驱动。
- **连接层**把能力差异收敛成一个接口：`AgentConnection` 声明会话、回合、权限、分支、任务、直读等能力，能力缺口通过可选方法与 `AgentInit.capabilities` 如实暴露，宿主据此选择降级路径。

协议选择本身是一套可解释的规则：`protocolFor` 决定“这次说哪种协议”，`preferredProtocol` 决定“能不能走更合适的接口”，`harness-manifest.ts` 的 `preferred`/`fallback` 规则与 `checked` 范围共同构成判据，失败还会触发让位与版本回退。理解了这条链路，新增一个智能体通常只是“加一个定义模块 + 三处登记”，新增一种协议则是“扩枚举 + 写驱动 + 登记映射 + 实现连接”，两者的成本都清晰可控。

正因为两端的内容都足够厚，本章必须拆成“Agent 目录与安装”和“协议适配与连接”两个子篇章：前者讲“怎么找到、怎么装、怎么判断可用”，后者讲“怎么启动、怎么说协议、怎么暴露能力”。本页作为总览，负责把三层模型的边界、主流程与扩展点固定下来，供两个子篇章共同引用。