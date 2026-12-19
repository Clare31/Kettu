# AgentConnection 契约与各协议驱动

<cite>
**本文档引用的文件**
- [connection.ts](file://src/agent-host/connection.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [folder-connections.ts](file://src/agent-host/folder-connections.ts)
- [session-updates.ts](file://src/agent-host/session-updates.ts)
- [acp/driver.ts](file://src/agent-host/acp/driver.ts)
- [acp/negotiate.ts](file://src/agent-host/acp/negotiate.ts)
- [acp/connection.ts](file://src/agent-host/acp/connection.ts)
- [acp/v2/connection.ts](file://src/agent-host/acp/v2/connection.ts)
- [claude/driver.ts](file://src/agent-host/claude/driver.ts)
- [claude/connection.ts](file://src/agent-host/claude/connection.ts)
- [cline/driver.ts](file://src/agent-host/cline/driver.ts)
- [cline/connection.ts](file://src/agent-host/cline/connection.ts)
- [codex/driver.ts](file://src/agent-host/codex/driver.ts)
- [codex/connection.ts](file://src/agent-host/codex/connection.ts)
- [dsh/driver.ts](file://src/agent-host/dsh/driver.ts)
- [dsh/connection.ts](file://src/agent-host/dsh/connection.ts)
- [opencode/driver.ts](file://src/agent-host/opencode/driver.ts)
- [opencode/connection.ts](file://src/agent-host/opencode/connection.ts)
- [pi/driver.ts](file://src/agent-host/pi/driver.ts)
- [pi/connection.ts](file://src/agent-host/pi/connection.ts)
- [zcode/driver.ts](file://src/agent-host/zcode/driver.ts)
- [zcode/connection.ts](file://src/agent-host/zcode/connection.ts)
- [testing/fake-claude-sdk.ts](file://src/agent-host/testing/fake-claude-sdk.ts)
- [testing/fake-app-server.ts](file://src/agent-host/testing/fake-app-server.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件：契约分组详解](#核心组件契约分组详解)
   - [生命周期与认证](#生命周期与认证)
   - [能力标志](#能力标志)
   - [会话管理](#会话管理)
   - [回退与分支](#回退与分支)
   - [路由与 SessionTarget](#路由与-sessiontarget)
   - [回合控制](#回合控制)
   - [隐藏会话与问答](#隐藏会话与问答)
   - [上报与兜底](#上报与兜底)
   - [数据类型](#数据类型)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
   - [驱动的分派方式](#驱动的分派方式)
   - [九种协议驱动对比](#九种协议驱动对比)
   - [FolderConnections 的双进程机制](#folderconnections-的双进程机制)
   - [会话事件映射：MapperContext 与 MapperOutput](#会话事件映射mappercontext-与-mapperoutput)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [扩展与测试指南](#扩展与测试指南)
9. [排障清单](#排障清单)
10. [结论](#结论)

## 引言

`src/agent-host/connection.ts`（约 821 行）是整个 Agent 会话层的**唯一事实来源**：它定义了一个与具体协议无关的 `AgentConnection` 契约，以及所有跨协议流动的 Kettu 类型。会话层（负责回合、线程、权限卡片、子代理、回退、上报等）只依赖这个契约；每一种协议（ACP、Claude Agent SDK、Codex app-server、Cline SDK、DeepSeek Harness、OpenCode server、Pi RPC、ZCode CLI）各写一个驱动去实现它。

这种设计的直接收益是：新增一种智能体协议时，不需要改动会话层；会话层也不需要知道对方说 JSON-RPC、stdio 还是本地 HTTP。协议差异被收束在三个地方——驱动的 `connect` 入口、`AgentInit.capabilities` 声明的能力面，以及各连接对可选方法的实现程度。

需要特别说明：**本层与 A 股能力完全无关**。股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘等能力，由 `shared` 与 `renderer` 侧的本地文件（工作区根目录或用户数据目录下的 JSON/Markdown）实现；`AgentConnection` 不连接任何股票远端服务，也不执行任何交易。研究类输出仅为工具结果，不构成投资建议。

## 项目结构

本层文件围绕“契约 + 驱动 + 共用映射”三层组织：

- 契约层：`connection.ts` 定义 `AgentConnection`、`SessionTarget`、全部数据类型与错误类型。
- 驱动骨架层：`driver.ts` 定义进程驱动与宿主驱动的形态（`ProcessDriver` / `HostedDriver`）、传输（`StdioTransport` / `MessageTransport`）、直读能力（`DirectReads`）与子进程注入点（`HostedContext.spawn`）；`drivers.ts` 建立协议到驱动的注册表并提供 `driverOf()`。
- 协议驱动层：每个子目录一个驱动（`acp/`、`claude/`、`cline/`、`codex/`、`dsh/`、`opencode/`、`pi/`、`zcode/`），入口统一为 `driver.ts`。
- 共用机制：`folder-connections.ts` 提供“一个 harness 两套进程”的复用包装；`session-updates.ts` 定义协议原生事件到 Kettu 线程条目的映射上下文与产物。

```mermaid
flowchart TB
    subgraph "契约与骨架"
        CONTRACT["connection.ts<br/>AgentConnection / SessionTarget / 数据类型"]
        DRIVERDEF["driver.ts<br/>ProcessDriver / HostedDriver / Transport"]
        REGISTRY["drivers.ts<br/>DRIVERS / driverOf / preferredProtocol"]
    end
    subgraph "协议驱动"
        ACP["acp/driver.ts"]
        ACPF["acp-folders<br/>FolderConnections"]
        CLAUDE["claude/driver.ts"]
        CLINE["cline/driver.ts"]
        CODEX["codex/driver.ts"]
        DSH["dsh/driver.ts"]
        OPENCODE["opencode/driver.ts"]
        PI["pi/driver.ts"]
        ZCODE["zcode/driver.ts"]
    end
    subgraph "共用机制"
        MAPPER["session-updates.ts<br/>MapperContext / MapperOutput"]
        FOLDERS["folder-connections.ts"]
    end
    REGISTRY --> ACP
    REGISTRY --> ACPF
    REGISTRY --> CLAUDE
    REGISTRY --> CLINE
    REGISTRY --> CODEX
    REGISTRY --> DSH
    REGISTRY --> OPENCODE
    REGISTRY --> PI
    REGISTRY --> ZCODE
    ACP --> CONTRACT
    ACPF --> FOLDERS
    FOLDERS --> CONTRACT
    CLAUDE --> CONTRACT
    CLINE --> CONTRACT
    CODEX --> CONTRACT
    DSH --> CONTRACT
    OPENCODE --> CONTRACT
    PI --> CONTRACT
    ZCODE --> CONTRACT
    CONTRACT --> MAPPER
```

**图表来源**
- [connection.ts:1-30](file://src/agent-host/connection.ts#L1-L30)
- [driver.ts:14-129](file://src/agent-host/driver.ts#L14-L129)
- [drivers.ts:1-35](file://src/agent-host/drivers.ts#L1-L35)
- [folder-connections.ts:1-20](file://src/agent-host/folder-connections.ts#L1-L20)

**本节来源**
- [connection.ts:1-30](file://src/agent-host/connection.ts#L1-L30)
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)

## 核心组件：契约分组详解

`AgentConnection` 是“一个正在运行的智能体连接”。此处的会话 id 一律是**智能体自己的 id**；每个会话的更新会送到为它注册的目标（`SessionTarget`）。契约按职责可分为八组，下文的“必需”指 TypeScript 类型层面是否带 `?`。

### 生命周期与认证

这组方法管理连接本身与登录状态。注意 `closed`、`isClosed`、`close()`、`initialize`、`authenticate`、`logout` 都是必需的；`readAuthStatus` 是可选增强。

| 方法 | 参数 | 返回 | 是否必需 | 典型实现者支持情况 |
|---|---|---|---|---|
| `closed` | — | `Promise<void>` | 必需 | 全部；双向关闭都会兑现。`FolderConnections` 直接复用 held 连接的 Promise |
| `isClosed` | — | `boolean` | 必需 | 全部；`FolderConnections` 以 held 的状态为准 |
| `close()` | — | `void` | 必需 | 全部；`FolderConnections` 同时关闭 open 与 held |
| `initialize(appVersion, signal?)` | `appVersion: string`，可选 `AbortSignal` | `Promise<AgentInit>` | 必需 | 全部；`FolderConnections` 只初始化 held，open 延迟到首个 `projectTrusted` 会话 |
| `authenticate(methodId, client?)` | `methodId: string`，`SignInClient` | `Promise<void>` | 必需 | 全部实现该签名；对无登录概念的 agent 通常是空操作或直接报错 |
| `readAuthStatus?(options?)` | `{ force?: boolean }` | `Promise<void>` | 可选 | 由具体驱动决定；`FolderConnections` 原样转发 held 的实现 |
| `logout()` | — | `Promise<void>` | 必需 | 全部 |

`initialize` 返回的 `AgentInit` 是能力协商的结果：`protocolVersion`（协议有版本号时）、`name`、`version`、`capabilities`、`authMethods`，以及用于诊断的 `raw`（原始能力对象）。`AuthMethodInfo` 描述一种登录方式：`id`、`name`、`description?`、`type`（`'agent' | 'terminal' | 'env'`）、`envVars?`、可选的 `command`（客户端可自行指定启动程序）以及 `args`、`env`。

`SignInClient` 是登录过程的客户端上下文：`openLink(url)` 把登录页开在发起请求的客户端，`signal` 让用户取消。这使“终端登录”和“浏览器登录”可以共用同一契约。

**本节来源**
- [connection.ts:582-607](file://src/agent-host/connection.ts#L582-L607)
- [connection.ts:159-176](file://src/agent-host/connection.ts#L159-L176)
- [connection.ts:181-227](file://src/agent-host/connection.ts#L181-L227)
- [folder-connections.ts:104-160](file://src/agent-host/folder-connections.ts#L104-L160)

### 能力标志

能力标志分成两类：**驱动的固有形态**（可选字段，`undefined` 表示“没有这个能力”或“不适用”）与**初始化后才可知**的布尔值（必需字段）。

| 标志 | 类型 | 必需性 | 含义 |
|---|---|---|---|
| `ownInstructions?` | `boolean` | 可选 | 驱动是否把 `SessionOptions.memory` 写进会话自身指令；否则宿主在首个提示之前自行发送该文本 |
| `systemPromptAppend?` | `boolean` | 可选 | 是否接受 `SessionOptions.systemPromptAppend` 并把它保留在会话消息之外；只有用该选项创建的会话才有这段文本，宿主会记录是哪一个 |
| `reportsBack?` | `boolean` | 可选 | 后台工作结束后，agent 是否自己开一个回合来汇报 |
| `hiddenSessions` | `boolean` | 必需 | 能否为 Kettu 自身开隐藏会话，并在 agent 历史中无痕移除；`initialize` 应答后才可信 |
| `unpromptedSessions` | `boolean` | 必需 | 能否开“只读不提问”的隐藏会话（如选项菜单）；在 `hiddenSessions` 为真处为真 |
| `allowsKettuTools?` | `boolean` | 可选 | Kettu MCP 服务在 `autoAllow` 中列出的工具能否免询问执行；缺省或 false 表示与其他工具一样询问 |
| `rewindsOpen?` | `boolean` | 可选 | `rewindSession` 是否只能作用于已打开的会话 |

源码中可观察到的取值：Claude 同时打开 `ownInstructions`、`reportsBack`、`hiddenSessions`，并令 `unpromptedSessions` 等于 `hiddenSessions`；Codex 在同类基础上把 `rewindsOpen` 设为 `true`；Cline 与 OpenCode 声明 `ownInstructions = true`；Cline、DSh、Pi 暴露 `allowsKettuTools`；ZCode 声明 `hiddenSessions = false`、`unpromptedSessions = true`，这意味着它可以开只读隐藏会话，但不能无痕删除。ACP 协商层则把这些标志逐个转发给当前选定的 delegate，因此在协商完成前读到的值可能尚未确定。

**本节来源**
- [connection.ts:585-600](file://src/agent-host/connection.ts#L585-L600)
- [connection.ts:770-790](file://src/agent-host/connection.ts#L770-L790)
- [claude/connection.ts:672-686](file://src/agent-host/claude/connection.ts#L672-L686)
- [codex/connection.ts:721](file://src/agent-host/codex/connection.ts#L721)
- [codex/connection.ts:1471-1472](file://src/agent-host/codex/connection.ts#L1471-L1472)
- [codex/connection.ts:3101-3106](file://src/agent-host/codex/connection.ts#L3101-L3106)
- [cline/connection.ts:240](file://src/agent-host/cline/connection.ts#L240)
- [cline/connection.ts:264-275](file://src/agent-host/cline/connection.ts#L264-L275)
- [opencode/connection.ts:523](file://src/agent-host/opencode/connection.ts#L523)
- [opencode/connection.ts:600-605](file://src/agent-host/opencode/connection.ts#L600-L605)
- [dsh/connection.ts:370-381](file://src/agent-host/dsh/connection.ts#L370-L381)
- [pi/connection.ts:441-451](file://src/agent-host/pi/connection.ts#L441-L451)
- [zcode/connection.ts:148-149](file://src/agent-host/zcode/connection.ts#L148-L149)
- [acp/negotiate.ts:330-352](file://src/agent-host/acp/negotiate.ts#L330-L352)

### 会话管理

这组方法覆盖“开、载、恢复、分叉、关、删、列、复制”。`loadSession` 与 `resumeSession` 的差异是本契约最容易被误用的地方：前者**重放历史**到目标，后者**不重放**。

| 方法 | 参数 | 返回 | 是否必需 | 典型实现者支持情况 |
|---|---|---|---|---|
| `newSession(cwd, options?)` | 工作目录、`SessionOptions` | `Promise<OpenedSession>` | 必需 | 全部 |
| `loadSession(sessionId, cwd, options?)` | 会话 id、目录、选项 | `Promise<SessionSetup>` | 必需 | 全部；会重放历史 |
| `loadStandaloneSubagent?(sessionId, cwd, options?)` | 同上 | `Promise<SessionSetup>` | 可选 | ACP；`FolderConnections` 在缺失时回退到 `loadSession` |
| `ensureSubagentLoaded?(childId, parentId, quiet?)` | 子、父会话 id | `Promise<void>` | 可选 | ACP；已就绪时幂等返回 |
| `resumeSession(sessionId, cwd, options?)` | 同上 | `Promise<SessionSetup>` | 必需 | 全部；不重放 |
| `forkSession(sessionId, cwd, options?, point?)` | 可带 `ForkPoint` | `Promise<OpenedSession>` | 必需 | 全部；带 `point` 需要 `forkAtMessage` |
| `closeSession(sessionId)` | 会话 id | `Promise<void>` | 必需 | 全部 |
| `deleteSession(sessionId)` | 会话 id | `Promise<void>` | 必需 | 全部 |
| `listSessions(cwd \| null, cursor \| null)` | 目录或 null、游标或 null | `Promise<{ sessions; nextCursor }>` | 必需 | 全部；`cwd` 为 null 需要 `capabilities.listAllSessions` |
| `copySession?(sessionId, cwd)` | 会话 id、目录 | `Promise<string>` | 可选 | Claude；不打开原会话即可写出副本 |

`OpenedSession` 在 `SessionSetup`（会话的 `ConfigOption[]` 与可选的 `harnessVersion`）之上增加 `sessionId` 与可选的 `refs`（分叉时把旧提示 id 映射到新 id）。`ListedSession` 只包含 agent 自己的会话 id、标题、更新时间和工作目录；分页由 `nextCursor` 驱动。

`loadStandaloneSubagent` 的语义在注释中写得很明确：在独立临时子进程中回放一条已结束的历史子代理，不挂入父会话、不级联加载下级；调用方回放落盘后应立即 `closeSession` 回收临时进程。`ensureSubagentLoaded` 则相反，要求子代理在父会话同一底层进程内就绪。

**本节来源**
- [connection.ts:612-650](file://src/agent-host/connection.ts#L612-L650)
- [connection.ts:229-248](file://src/agent-host/connection.ts#L229-L248)
- [acp/connection.ts:2601-2610](file://src/agent-host/acp/connection.ts#L2601-L2610)
- [acp/connection.ts:2807-2820](file://src/agent-host/acp/connection.ts#L2807-L2820)
- [folder-connections.ts:196-210](file://src/agent-host/folder-connections.ts#L196-L210)
- [claude/connection.ts:1123-1135](file://src/agent-host/claude/connection.ts#L1123-L1135)

### 回退与分支

回退（rewind）回答“从某条消息重新编辑”，分支（branch）回答“同一条会话里的原生分叉树”。两者共享三个点位类型：

- `RewindPoint`：`ref`（agent 为该提示分配的 id，可能为 null）、`text`（agent 找不到 id 时的回退依据）、`occurrence`（在文本相同的用户消息中第几次，1 起）。
- `ForkPoint`：`messageId`（agent 消息自己的 id）、`text`、`occurrence`。
- `RewoundSession`：`sessionId`（可能是原会话，也可能是只保留切点之前内容的新会话；空字符串表示切点前无内容）与可选的 `refs`。

| 方法 | 参数 | 返回 | 是否必需 | 典型实现者支持情况 |
|---|---|---|---|---|
| `canRewind?(sessionId, cwd)` | 会话 id、目录 | `Promise<boolean>` | 可选 | Codex、Claude、Cline、OpenCode、Pi；不打开会话即可询问 |
| `rewindsOpen?` | — | `boolean` | 可选 | Codex 为 `true` |
| `rewindSession?(sessionId, cwd, point, title)` | `RewindPoint`、标题或 null | `Promise<RewoundSession>` | 可选 | 同上；`rewindsOpen` 为真时须先以原选项打开会话 |
| `stageRewind?(sessionId, cwd, point)` | `RewindPoint` | `Promise<void>` | 可选 | OpenCode；需要 `rewindFiles` |
| `unstageRewind?(sessionId, cwd)` | — | `Promise<void>` | 可选 | OpenCode；撤销暂存并归还已收回的文件 |
| `listBranches?(sessionId, cwd, preferredLeafId?)` | 会话 id、目录、首选叶 id | `Promise<SessionBranchesResult>` | 可选 | Pi；活动会话与磁盘存储都可读取 |
| `switchBranch?(sessionId, cwd, branchId, options?, beforeReplay?)` | 分支 id、选项、回调 | `Promise<{ setup; branches }>` | 可选 | Pi；原生切换成功后、重放前调用一次 `beforeReplay` |

能力声明侧对应 `AgentInit.capabilities` 的 `forkAtMessage`、`rewind`、`rewindFiles`、`branches`。`rewindSession` 抛出的 `RewindPointMissingError` 表示 agent 自身历史里找不到该提示——要么它从未被记录（例如失败回合），要么历史在 Kettu 之外被改过。

**本节来源**
- [connection.ts:301-334](file://src/agent-host/connection.ts#L301-L334)
- [connection.ts:645-692](file://src/agent-host/connection.ts#L645-L692)
- [connection.ts:181-227](file://src/agent-host/connection.ts#L181-L227)
- [pi/connection.ts:694-760](file://src/agent-host/pi/connection.ts#L694-L760)
- [opencode/connection.ts:1261-1285](file://src/agent-host/opencode/connection.ts#L1261-L1285)
- [codex/connection.ts:1474-1500](file://src/agent-host/codex/connection.ts#L1474-L1500)

### 路由与 SessionTarget

路由回答两个问题：会话的更新送给谁，以及提前到达的更新放在哪。`register` 除了登记目标，还要**先重放早到的更新**；`unregister` 可以只针对“当前登记的那个目标”生效；`reopen` 让 Kettu 关闭过的会话在下次 `register` 之前继续缓存更新；`rootOf` 把任意 id 归一到它所属的会话。

| 方法 | 参数 | 返回 | 说明 |
|---|---|---|---|
| `register(sessionId, target)` | 会话 id、`SessionTarget` | `void` | 登记并重放 early updates |
| `unregister(sessionId, target?, { unload }?)` | 可选目标、可选卸载标记 | `void` | `unload: true` 只从活跃内存卸载路由，**不**加入永久忽略表，便于子代理再次唤醒 |
| `reopen(sessionId)` | 会话 id | `void` | 让已关闭会话的后续更新像早到更新一样等待下次注册 |
| `rootOf(id)` | 任意 id | `string` | 返回该会话所属根会话；Kettu 有记录时用 Kettu 的，否则用 agent 命名的 |

`SessionTarget` 是连接反向调用会话层的接口：

| 成员 | 签名 | 必需性 | 作用 |
|---|---|---|---|
| `context()` | `(): MapperContext` | 必需 | 取当前映射上下文（线程、是否重放、是否取消中、回合作用域、时钟、id 生成） |
| `apply(output)` | `(MapperOutput): void` | 必需 | 把协议原生事件产生的结果写入线程 |
| `requestPermission(request, signal)` | 见下 | 必需 | 兑现为用户答复；agent 撤回时以 `signal.reason` 拒绝 |
| `hasPermissionPlugins?()` | `(): boolean` | 可选 | 未装权限预检插件的会话可 0 开销跳过 |
| `checkPermissionPlugin?(request, signal)` | 返回 `PermissionAnswer \| null` | 可选 | 自动放行前的插件预检；插件只能拒绝、不能批准 |
| `send(text, { approval?, now? })` | — | 必需 | 以用户身份发文本：能开回合就立即发，否则排在其队列后；`approval` 表示这是卡片上已显示的答复（线程不重绘），`now` 表示运行中的回合像处理“插话”一样接收它 |
| `requeue?(texts)` | `readonly string[]` | 可选 | 把 agent 停止时退回的消息，暂停地放回队列最前 |
| `startMode()` | `(): string \| null` | 必需 | 设置中新会话的权限模式 |
| `readAgentFile?(path)` / `readProjectFile?(path)` | — | 可选 | 读 agent 私有文件 / 读工作目录内文件 |
| `hasSubagent?(acpSessionId)` / `prepareSubagent?(acpSessionId)` | — | 可选 | 子代理登记与按需从持久化恢复，避免重复回放 |

**本节来源**
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [connection.ts:693-711](file://src/agent-host/connection.ts#L693-L711)
- [folder-connections.ts:250-270](file://src/agent-host/folder-connections.ts#L250-L270)

### 回合控制

回合组承担“发提示、插话、取消、后台任务、旁问、注入历史、切模式、切配置、暂停建议、采样下一条”。除 `prompt`、`collect`、`steer`、`cancel`、`setMode`、`setConfigOption` 外，其余均为可选增强。

| 方法 | 参数 | 返回 | 是否必需 | 典型实现者支持情况 |
|---|---|---|---|---|
| `prompt(sessionId, prompt, sent?, options?)` | `PromptBlock[]`、可选 id 回调、`PromptOptions` | `Promise<PromptResult>` | 必需 | 全部；`sent` 让需要回退的 agent 听到自己的提示 id |
| `collect(sessionId, text)` | 文本 | `Promise<string[]>` | 必需 | 全部；隐藏回合只取各条 agent 消息的文本，其余更新丢弃 |
| `steer(sessionId, prompt, options?)` | `PromptBlock[]`、`PromptOptions` | `Promise<'injected' \| 'promptRequired'>` | 必需 | 全部；无运行中回合时返回 `promptRequired`，消息仍归 Kettu |
| `cancel(sessionId)` | 会话 id | `Promise<void>` | 必需 | 全部 |
| `stopTask?(sessionId, taskId)` | — | `Promise<void>` | 可选 | Claude、ACP v2 |
| `cancelTaskPrompt?(sessionId, taskId)` | — | `string \| null` | 可选 | 已读驱动中未见实现；为无独立 OS 进程的后台任务构造取消指令文本 |
| `taskOutput?(sessionId, taskId)` | — | `Promise<{ output; truncated }>` | 可选 | Claude、ACP v2；输出末尾最多 8 KiB |
| `taskLog?(sessionId, taskId, { maxBytes?, beforeOffset? })` | 字节参数 | `Promise<TaskLogResult>` | 可选 | ACP v2；按字节偏移分页，用于日志弹窗与 Live Tail |
| `sideQuestion?(sessionId, ask, events, signal)` | `SideQuestion`、`SideAnswerEvents` | `Promise<SideAnswer>` | 可选 | Codex、Claude；版本不支持时以 `SideQuestionUnsupported` 拒绝 |
| `injectHistory?(sessionId, messages)` | `HistoryMessage[]` | `Promise<boolean>` | 可选 | Codex、DSh、Pi 返回有效结果；Cline 明确返回 false，宿主改为随提示发送 |
| `setMode(sessionId, modeId)` | 模式 id | `Promise<void>` | 必需 | 全部 |
| `setConfigOption(sessionId, optionId, value)` | 布尔或字符串 | `Promise<ConfigOption[]>` | 必需 | 全部；返回最新配置项集合 |
| `setPromptSuggestionsPaused?(sessionId, paused)` | — | `Promise<void>` | 可选 | Claude；会话不在视野内时暂停回合后的建议 |
| `sampleNextMessage?(sessionId, prompt, signal, expectedTurnId?)` | — | `Promise<SampleNextMessageResult \| null>` | 可选 | Codex；一次性采样，不分叉线程、不改提示前缀；不支持/中止/无匹配回合时返回 null |

`PromptResult` 包含 `stopReason`、`tokens`、`models`、可选的 `turnId`（如 Codex 回合 id）与 `markerSuggestion`（从隐藏的回复尾标记中提取的“下一条消息”建议）。`PromptOptions.interSession` 用于跨会话消息与子代理完成报告：某些 harness 把普通用户提示当作回合边界，这个标记让它们留在当前用户回合内。

**本节来源**
- [connection.ts:713-775](file://src/agent-host/connection.ts#L713-L775)
- [connection.ts:475-510](file://src/agent-host/connection.ts#L475-L510)
- [connection.ts:495-502](file://src/agent-host/connection.ts#L495-L502)
- [codex/connection.ts:1543-1660](file://src/agent-host/codex/connection.ts#L1543-L1660)
- [codex/connection.ts:2580-2595](file://src/agent-host/codex/connection.ts#L2580-L2595)
- [cline/connection.ts:685-690](file://src/agent-host/cline/connection.ts#L685-L690)
- [dsh/connection.ts:788](file://src/agent-host/dsh/connection.ts#L788)
- [pi/connection.ts:1597](file://src/agent-host/pi/connection.ts#L1597)
- [acp/v2/connection.ts:1565-1630](file://src/agent-host/acp/v2/connection.ts#L1565-L1630)
- [claude/connection.ts:2462-2545](file://src/agent-host/claude/connection.ts#L2462-L2545)

### 隐藏会话与问答

隐藏会话是 Kettu 自己的“后台通道”：为生成标题、读限额、读上下文、采样下一条、旁问等目的开一个线程不可见的会话。`HiddenPurpose` 明确枚举了用途：`'options' | 'limits' | 'context' | 'titles' | 'sample' | 'side' | 'suggest'`，通过 `SessionOptions.hidden` 传入。

| 方法 | 参数 | 返回 | 必需性 | 说明 |
|---|---|---|---|---|
| `removeHidden(sessionId, log)` | 会话 id、日志回调 | `Promise<void>` | 必需 | 移除隐藏会话并丢弃迟到更新；会话打开期间的失败交给 `log` |
| `answerQuestion?(dir, prompt, onText, signal)` | 目录、`PromptBlock[]`、流式回调、信号 | `Promise<string>` | 可选 | 在 `dir` 里开一个独立隐藏会话来回答：无工具、无 MCP、无钩子、无设置、不留历史；文本边到边推给 `onText`；`signal` 取消 |

`answerQuestion` 是“一次性问答”的最干净形态；在没有它的驱动上，宿主必须退化为隐藏会话 + `collect`，代价更高。

**本节来源**
- [connection.ts:504-506](file://src/agent-host/connection.ts#L504-L506)
- [connection.ts:791-806](file://src/agent-host/connection.ts#L791-L806)
- [claude/connection.ts:2405-2440](file://src/agent-host/claude/connection.ts#L2405-L2440)

### 上报与兜底

上报组让 agent 自己回答“还剩多少额度”“上下文被什么占满”。它们全是可选方法；缺失时宿主走**隐藏会话执行上报命令**的兜底路径——这正是隐藏会话能力重要的原因。

| 方法 | 参数 | 返回 | 是否必需 | 典型实现者支持情况 |
|---|---|---|---|---|
| `readLimits?()` | — | `Promise<PlanLimit[]>` | 可选 | Claude、Codex；缺失时宿主在隐藏会话执行 agent 的上报命令 |
| `request?<T>(method, params?)` | 协议方法名、参数 | `Promise<T>` | 可选 | ACP（含协商层与 v2）、Codex；用于会话之外、只有该 harness 才有的能力 |
| `readContext?(sessionId, cwd, options)` | — | `Promise<ContextBreakdown \| null>` | 可选 | Claude；缺失时宿主在会话的隐藏分叉里执行上报命令 |
| `readContextEstimates?(sessionId, cwd)` | — | `Promise<ContextEstimates>` | 可选 | Codex |

驱动还可以在 `DirectReads` 中提前声明自己“直接读”的能力（`limits`、`context`、`contextEstimates`），让宿主在 agent 启动之前就知道该走直读还是兜底：Claude 声明 `{ limits: true, context: true }`，Codex 声明 `{ limits: true, contextEstimates: true }`。

**本节来源**
- [connection.ts:808-821](file://src/agent-host/connection.ts#L808-L821)
- [driver.ts:30-37](file://src/agent-host/driver.ts#L30-L37)
- [claude/driver.ts:41-48](file://src/agent-host/claude/driver.ts#L41-L48)
- [codex/driver.ts:8-14](file://src/agent-host/codex/driver.ts#L8-L14)
- [claude/connection.ts:3035-3060](file://src/agent-host/claude/connection.ts#L3035-L3060)
- [claude/connection.ts:3136-3160](file://src/agent-host/claude/connection.ts#L3136-L3160)
- [codex/connection.ts:2750-2760](file://src/agent-host/codex/connection.ts#L2750-L2760)
- [codex/connection.ts:3126-3140](file://src/agent-host/codex/connection.ts#L3126-L3140)

### 数据类型

#### 权限与答复

`PermissionRequest` 是权限卡片的完整输入：

| 字段 | 类型 | 作用 |
|---|---|---|
| `toolCallId` / `toolEntryId` | `string` | 定位工具调用与线程中的工具条目 |
| `output` | `MapperOutput` | 新增或更新该请求所属的工具条目 |
| `options` | `PendingPermission['options']` | 卡片选项 |
| `questions?` | `PendingQuestion[]` | 一组要一起回答的问题；`options` 此时服务于不支持问题的客户端 |
| `plan?` | `string` | 待批准的 Markdown 计划，宿主会为它会话内编号 |
| `elicitation?` | `PendingElicitation` | MCP 服务器请求：填表或打开页面 |
| `shell?` | `Shell` | 命令运行所在的非 POSIX shell |
| `risk?` | `'safe' \| 'risky' \| 'destructive'` | 风险等级；高危或破坏性操作显式标红并禁止永久放行 |
| `reason?` | `string` | 面向用户的拦截原因（例如 Auto 模式解释为何仍需审批） |
| `mcpTool?` | `{ server; tool; rawInput? }` | 具体 MCP 工具调用的权威来源，用于 Bot 级持久授权 |
| `nonBlocking?` | `true` | agent 不等待答复：回合继续或结束，卡片保留到用户答复或会话关闭 |

`PermissionAnswer` 是联合类型：`{ optionId; note? }`、`{ answers: QuestionAnswer[] }`、`{ values: FormValues }` 或 `'cancelled'`。`OptionAnswer` 只覆盖“选一个选项”的形态，`optionAnswer()` 会把不属于该形态的答复（问题答案、表单值）折叠为 `'cancelled'`——这是给不支持问答/表单的客户端用的降级语义。

#### 提示内容

`PromptBlock` 有四种线格式：`text`、`image`（`mimeType`、`data`、可选 `uri`）、`resource_link`（`uri`、`name`、可选 `mimeType`/`size`）、`resource`（嵌套 `uri`/`mimeType`/`text`）。`promptBlocks(content)` 把 Kettu 的用户内容转成块：命令按展开后的文本发送；图片按字节发送；链接变 `resource_link`；终端、浏览器页、设备、技能分别变成 `terminalNotice`、`pageNotice`、`deviceNotice`、`skillNotice` 这样的“告知型文本”；插件引用被过滤掉。

#### MCP 服务器

`McpServer` 是两类联合：

- `http` / `sse`：`name`、`url`、`headers`，可选 `autoAllow`（可免询问的工具）、`autoModeAllow`（仅 Auto 模式可回滚的内置工具）、`prompt`（注入 agent 指令的段落）、`secret`（含密钥，绝不能进命令行）、`replaces`（顶替 agent 自身同名服务器）。
- `stdio`：`name`、`command`、`args`、`env`，同样支持 `secret` 与 `replaces`。

#### 记忆、钩子与错误

`SessionMemory` 只有 `text` 一个字段：会话启动时 Kettu 的记忆（两层索引与用法），标记为参考资料。`FolderHooks` 是 `{ hooks: DeclaredHook[]; digest: string }`——摘要在任何改动后都会变化，用于判定“要不要重新征询”。`ProjectHooksGate` 提供两个方法：`hold(cwd, hooks)` 决定是否扣住不跑（没人答复时会在会话线程中询问），`held(cwd, hooks)` 不再询问、只返回是否仍被扣住。

`AgentErrorKind` 是 `'auth_required' | 'agent_error' | 'closed'`。`AgentRequestError` 携带 `kind`、`message`、`code`、`data`、`noticeId`（该失败已发出的通知条目 id，供失败回合原地升级）。`RewindPointMissingError` 是 `agent_error` 的特化。`SideQuestionUnsupported` 表示该版本的 agent 没有旁问能力，必须另寻途径。

#### 会话选项

`SessionOptions` 是会话启动的“总开关”，关键字段可分四类：

- 资源注入：`mcpServers`、`skillRoots`、`localPlugins`、`additionalDirectories`、`providerLaunch`。
- 信任与本地配置：`projectTrusted`、`projectServers`、`projectHooks`、`enforcePermissions`、`officialProviderIsolation`。
- 指令与上下文：`memory`、`promptAhead`、`role`、`workspace`、`botContext`、`systemPromptAppend`（只在 `newSession` 生效）。
- 运行形态：`hidden`、`fullAccess`、`suggestions`、`agySuggestRoute`、`titled`、`branchLeafId`、`afterCleanIdleRelease`、`signal`。

**本节来源**
- [connection.ts:32-74](file://src/agent-host/connection.ts#L32-L74)
- [connection.ts:335-461](file://src/agent-host/connection.ts#L335-L461)
- [connection.ts:463-540](file://src/agent-host/connection.ts#L463-L540)
- [connection.ts:542-580](file://src/agent-host/connection.ts#L542-L580)
- [connection.ts:250-277](file://src/agent-host/connection.ts#L250-L277)

## 架构概览

从运行形态看，驱动只有两种：**进程驱动**（`kind: 'process'`）通过 Kettu 启动的那一个 agent 进程的 stdio 通信；**宿主驱动**（`kind: 'hosted'`）运行在 agent host 内，通过 `HostedContext.spawn` 自行拉起所需进程（例如每个会话一个 CLI）。`spawn` 会把进程登记进 agent 的进程树，使空闲回收、重启、退出、崩溃都能一并停止它。

宿主驱动还拿到一组“环境注入”：`spec`、`env`、`currentCli`、`cliVersion`、`kettuDir`、`nodeRuntime`、`clineHostPath`、`claudeSettingsDir`、`folderConfigOff`——这些正是各协议差异的落点。

```mermaid
flowchart TB
    subgraph "会话层"
        SESS["会话与回合逻辑"]
        TARGET["SessionTarget 实现"]
    end
    IFACE["AgentConnection 契约"]
    SESS -->|"调用方法"| IFACE
    IFACE -->|"回调 context / apply / requestPermission"| TARGET
    subgraph "驱动骨架"
        PROC["ProcessDriver<br/>connect(transport, context)"]
        HOST["HostedDriver<br/>connect(context)"]
    end
    IFACE -.->|"由驱动产生"| PROC
    IFACE -.->|"由驱动产生"| HOST
    PROC --> STDIO["StdioTransport<br/>stdin / stdout"]
    PROC --> MSG["MessageTransport<br/>ReadableStream / WritableStream"]
    HOST --> SPAWN["HostedContext.spawn<br/>登记进进程树"]
    SPAWN --> CLI["每会话或全局 CLI 进程"]
    CLI --> CONN2["具体连接实现"]
    STDIO --> CONN1["具体连接实现"]
    MSG --> CONN1
```

**图表来源**
- [driver.ts:14-31](file://src/agent-host/driver.ts#L14-L31)
- [driver.ts:63-129](file://src/agent-host/driver.ts#L63-L129)
- [folder-connections.ts:36-50](file://src/agent-host/folder-connections.ts#L36-L50)

**本节来源**
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [drivers.ts:1-35](file://src/agent-host/drivers.ts#L1-L35)

## 详细组件分析

### 驱动的分派方式

`drivers.ts` 用 `DRIVERS` 把九个协议键映射到驱动对象：`acp`、`acp-folders`、`claude-sdk`、`cline-sdk`、`codex-app-server`、`dsh-sdk`、`opencode-server`、`pi-rpc`、`zcode-cli`。分派不是硬编码，而是三步：

1. `preferredProtocol(def, version, rule, failed)` 判断 harness 的首选接口是否可用：版本必须落在目录核验过的范围内，或清单规则放行；规则不得拦下该版本；同一版本的启动不得已经失败过。任一不满足则返回 null，走定义自身的协议。
2. `protocolFor(def, overrides, chosen)` 决定最终协议：显式 `chosen` 优先，其次测试覆盖 `overrides.protocols`，最后是目录里的协议。
3. `driverOf(...)` 在 `overrides.drivers` 中找覆盖，否则取 `DRIVERS[protocol]`。

`DriverOverrides` 因此同时支持“把某个 agent 换一种协议”（例如用假 ACP agent 顶替另一个 id）和“把某个协议换成假驱动”——这是单元测试的主要注入点。

```mermaid
flowchart TD
    Start([启动一个 agent]) --> Preferred{"preferredProtocol<br/>版本合格且未被拦下？"}
    Preferred -->|"是"| Chosen["chosen = 首选协议"]
    Preferred -->|"否"| Own["chosen = null"]
    Chosen --> Proto["protocolFor<br/>chosen > overrides.protocols > 目录协议"]
    Own --> Proto
    Proto --> Driver["driverOf<br/>overrides.drivers > DRIVERS[protocol]"]
    Driver --> Kind{"驱动 kind"}
    Kind -->|"process"| P["connect(transport, context)"]
    Kind -->|"hosted"| H["connect(context)"]
```

**图表来源**
- [drivers.ts:16-70](file://src/agent-host/drivers.ts#L16-L70)

**本节来源**
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)

### 九种协议驱动对比

下表的“直读”列对应 `DriverContext` 上的 `reads` 声明；“显著可选能力”只列源码中可确认的实现。

| 协议键 / 驱动 | 形态 | 入口 | 进程或端口模型 | 直读 | 显著可选能力 | 主要坑点 |
|---|---|---|---|---|---|---|
| `acp` / `ACP_DRIVER` | 进程 | `acp/driver.ts` | 宿主为 agent 启动的单个进程，走 stdio；`DualAcpConnection.connect` 自动协商 ACP v2，失败回退 v1 | 未声明 | `request`、`loadStandaloneSubagent`、`ensureSubagentLoaded`；v2 侧另有 `stopTask`、`taskOutput`、`taskLog` | 仅支持 v1 的 agent 会收到 `-32022` 并回退；能力标志随协商后的 delegate 变化，隐藏会话能力要等 `initialize` 后才可信；可用 `KETTU_ACP_PROTOCOL` 强制版本 |
| `acp-folders` / `ACP_FOLDERS_DRIVER` | 宿主 | `acp/driver.ts` + `folder-connections.ts` | 两个 agent 进程：held 带 `folderConfigOff` 环境变量（关闭目录自身配置），open 不带；会话按 `projectTrusted` 分配 | 未声明 | 继承 held 声明的全部可选方法，并按会话转发 | 同一会话在两侧切换时会关闭另一侧；open 自行关闭会连带关闭整个连接；`listSessions` 固定走 held |
| `claude-sdk` / `CLAUDE_SDK_DRIVER` | 宿主 | `claude/driver.ts` | 从安装目录动态 `import` SDK 入口，每个打开会话一个 Claude Code 进程 | `limits`、`context` | `ownInstructions`、`reportsBack`、`hiddenSessions`/`unpromptedSessions`、`rewindSession`、`copySession`、`answerQuestion`、`stopTask`、`taskOutput`、`sideQuestion`、`setPromptSuggestionsPaused`、`readLimits`、`readContext`；`claudeSettingsDir`、账户上报、MCP 工具延迟声明 | SDK 入口必须导出 `query`、`listSessions`、`getSessionInfo`、`getSessionMessages`、`getSubagentMessages`、`deleteSession`、`forkSession`、`resolveSettings`、`filterEscalatingDefaultMode`，缺一个就启动失败 |
| `codex-app-server` / `CODEX_DRIVER` | 进程 | `codex/driver.ts` | `codex app-server`，通过宿主启动进程的 stdio 通信 | `limits`、`contextEstimates` | `rewindsOpen = true`、`canRewind`、`rewindSession`、`sideQuestion`、`sampleNextMessage`、`injectHistory`、`request`、`readLimits`、`readContextEstimates` | 回退要求会话保持打开；`sampleNextMessage` 在不支持、中止或无匹配已完成回合时返回 null |
| `cline-sdk` / `CLINE_SDK_DRIVER` | 宿主 | `cline/driver.ts` | 宿主内一个进程服务该 agent 的全部会话，SDK 由已安装的 `cline` 包与 `clineHostPath` bundle 提供 | 未声明 | `ownInstructions = true`、`hiddenSessions`/`unpromptedSessions`、`allowsKettuTools`、`rewindSession`、`injectHistory`（固定返回 false） | 安装缺 SDK 或运行时加载失败会导致启动失败，随后回退 `cline --acp`；注意 `injectHistory` 的 false 语义 |
| `dsh-sdk` / `DSH_DRIVER` | 宿主 | `dsh/driver.ts` | 每个打开会话一个 `dsh --profile sdk` 子进程 | 未声明 | `hiddenSessions`/`unpromptedSessions`、`allowsKettuTools`、`injectHistory` | 注入历史不生效时宿主改为随提示发送，需按返回的布尔值分支 |
| `opencode-server` / `OPENCODE_SERVER_DRIVER` | 宿主 | `opencode/driver.ts` | `opencode serve` 一个服务；受信目录再起第二个（`OpenCodeFolders`） | 未声明 | `ownInstructions = true`、`hiddenSessions`/`unpromptedSessions`、`stageRewind`/`unstageRewind`/`rewindSession` | 与 `acp-folders` 一样存在双服务路由与会话迁移；暂存回退必须配对撤销 |
| `pi-rpc` / `PI_DRIVER` | 宿主 | `pi/driver.ts` | 每个打开会话一个 `pi --mode rpc` | 未声明 | `listBranches`/`switchBranch`、`rewindSession`、`injectHistory`、`hiddenSessions`/`unpromptedSessions`、`allowsKettuTools`；`SessionOptions.branchLeafId` | `switchBranch` 在原生切换成功后才调 `beforeReplay`，重放会重建线程条目，需按此顺序 |
| `zcode-cli` / `ZCODE_DRIVER` | 宿主 | `zcode/driver.ts` | 由 AgentHost 托管运行 `zcode`，负责登录、登出与流式会话 | 未声明 | 仅实现必需面；`hiddenSessions = false`、`unpromptedSessions = true`、`reopen()` 空实现 | 不能开“无痕移除”的隐藏会话；依赖隐藏会话的上报/采样兜底不可用 |

**本节来源**
- [acp/driver.ts:1-54](file://src/agent-host/acp/driver.ts#L1-L54)
- [acp/negotiate.ts:1-56](file://src/agent-host/acp/negotiate.ts#L1-L56)
- [claude/driver.ts:1-49](file://src/agent-host/claude/driver.ts#L1-L49)
- [codex/driver.ts:1-16](file://src/agent-host/codex/driver.ts#L1-L16)
- [cline/driver.ts:1-11](file://src/agent-host/cline/driver.ts#L1-L11)
- [dsh/driver.ts:1-10](file://src/agent-host/dsh/driver.ts#L1-L10)
- [opencode/driver.ts:1-11](file://src/agent-host/opencode/driver.ts#L1-L11)
- [pi/driver.ts:1-10](file://src/agent-host/pi/driver.ts#L1-L10)
- [zcode/driver.ts:1-9](file://src/agent-host/zcode/driver.ts#L1-L9)
- [pi/connection.ts:694-760](file://src/agent-host/pi/connection.ts#L694-L760)
- [opencode/connection.ts:1261-1285](file://src/agent-host/opencode/connection.ts#L1261-L1285)
- [zcode/connection.ts:148-149](file://src/agent-host/zcode/connection.ts#L148-L149)
- [zcode/connection.ts:443](file://src/agent-host/zcode/connection.ts#L443)

#### ACP 的双栈协商

`DualAcpConnection` 的关键点是“不重启进程、不重发 `initialize`”完成 v2/v1 选择。它先探测对端是否支持 v2（错误码 `-32022` 表示不支持该协议版本，`-32000` 表示需要登录），然后：

- 若为 v2，把已协商的流交给 `AcpV2Connection`；
- 若为 v1，交给 `AcpConnection`；
- 通过 `createHandedStream` 把一个本地可读流包在原始流外，让被委托的 SDK 客户端在本地跑一次标准 `initialize` 握手并立即拿到已协商结果，随后透明转发缓冲消息与实时消息。

因此，同一个 `AgentConnection` 对外表现一致，而 `ownInstructions`、`hiddenSessions`、`request` 等成员都是对当前 delegate 的转发。

```mermaid
sequenceDiagram
    participant Host as "AgentHost"
    participant Dual as "DualAcpConnection"
    participant Wire as "agent 进程（stdio）"
    participant V1 as "AcpConnection（v1）"
    participant V2 as "AcpV2Connection（v2）"
    Host->>Dual: initialize(appVersion, signal)
    Dual->>Wire: 探测 ACP v2
    alt 对端支持 v2
        Wire-->>Dual: 协商结果
        Dual->>V2: 交接已协商的流
        V2-->>Dual: AgentInit
    else 仅支持 v1（-32022）
        Wire-->>Dual: 不支持该版本
        Dual->>V1: 交接已协商的流
        V1-->>Dual: AgentInit
    end
    Dual-->>Host: AgentInit（含 capabilities / authMethods）
    Host->>Dual: prompt(sessionId, promptBlocks(content))
    Dual->>V2: 转发（或转发给 V1）
```

**图表来源**
- [acp/negotiate.ts:1-56](file://src/agent-host/acp/negotiate.ts#L1-L56)
- [acp/negotiate.ts:68-190](file://src/agent-host/acp/negotiate.ts#L68-L190)
- [acp/negotiate.ts:190-210](file://src/agent-host/acp/negotiate.ts#L190-L210)

#### 路由、早到更新与一次提问

下面的时序把契约里最容易混淆的三件事放在一起：注册时重放早到更新、权限请求走 `SessionTarget`、回合结果由 `prompt` 返回。

```mermaid
sequenceDiagram
    participant Sess as "会话层"
    participant Conn as "AgentConnection"
    participant Drv as "协议驱动"
    participant Tgt as "SessionTarget"
    Sess->>Conn: register(sessionId, target)
    Conn->>Tgt: apply(早到的 MapperOutput)
    Sess->>Conn: prompt(sessionId, promptBlocks(content))
    Conn->>Drv: 发送协议请求
    Drv-->>Conn: 原生事件
    Conn->>Tgt: apply(MapperOutput)
    Drv-->>Conn: 需要权限
    Conn->>Tgt: requestPermission(request, signal)
    Tgt-->>Conn: PermissionAnswer
    Conn-->>Sess: PromptResult
```

**图表来源**
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [connection.ts:693-724](file://src/agent-host/connection.ts#L693-L724)

### FolderConnections 的双进程机制

`FolderConnections` 解决的问题非常具体：某个 harness 的一个进程会把“目录自身的配置”应用到它服务的**每一个**会话，且只有一个总开关（`folderConfigOff`）能关掉它。于是宿主维护两组进程：

- **held**：所有会话都关闭目录配置（环境变量里带 `folderConfigOff`）。
- **open**：用户明确允许某目录自己的设置生效（`projectTrusted`）时懒创建，不带该开关。

细节决定正确性：

- 构造时立即创建 held，并把 `closed`、`isClosed`、`hiddenSessions`、`unpromptedSessions`、`allowsKettuTools`、`ownInstructions`、`systemPromptAppend`、`reportsBack`、`rewindsOpen` 接到 held 上。
- **进程级能力**（`readAuthStatus`、`answerQuestion`、`readLimits`、`request`）固定走 held，因为它们不属于任何会话。
- **会话级能力**（`copySession`、`canRewind`、`rewindSession`、`stageRewind`、`unstageRewind`、`stopTask`、`cancelTaskPrompt`、`taskOutput`、`taskLog`、`sideQuestion`、`injectHistory`、`readContext`、`readContextEstimates`）按 `of(sessionId)` 路由到实际运行该会话的连接。
- `register` 同时向 held 与 open 注册，因为“在第二个进程上恢复的会话可能先注册”；`unregister`、`reopen` 同样双发。
- `attachOn` 在会话迁移到另一侧时会 `closeSession` 旧侧，确保同一会话不会被两个进程同时运行。
- 若 open 自己关闭，包装层调用 `close()` 把 held 也关掉——两组进程同生共死。

```mermaid
classDiagram
    class AgentConnection {
        <<interface>>
        +closed
        +isClosed
        +hiddenSessions
        +unpromptedSessions
        +initialize(appVersion, signal)
        +newSession(cwd, options)
        +prompt(sessionId, prompt, sent, options)
        +register(sessionId, target)
        +unregister(sessionId, target, options)
        +rootOf(id)
    }
    class SessionTarget {
        <<interface>>
        +context()
        +apply(output)
        +requestPermission(request, signal)
        +send(text, options)
        +startMode()
    }
    class FolderConnections {
        -held
        -open
        -opening
        -on
        -targets
        +connectionFor(options)
        +of(sessionId)
        +attachOn(sessionId, connection)
    }
    class DualAcpConnection {
        -delegate
        -negotiatedVersion
        -closedFlag
        +connect(transport, context)
    }
    class AcpConnection
    class AcpV2Connection
    class ClaudeConnection
    class CodexConnection
    class PiConnection
    FolderConnections ..|> AgentConnection : "实现"
    DualAcpConnection ..|> AgentConnection : "实现"
    AcpConnection ..|> AgentConnection : "实现（v1）"
    AcpV2Connection ..|> AgentConnection : "实现（v2）"
    ClaudeConnection ..|> AgentConnection : "实现"
    CodexConnection ..|> AgentConnection : "实现"
    PiConnection ..|> AgentConnection : "实现"
    FolderConnections --> AgentConnection : "持有两个"
    DualAcpConnection --> AgentConnection : "转发给 delegate"
    AgentConnection --> SessionTarget : "回调"
```

**图表来源**
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [connection.ts:582-607](file://src/agent-host/connection.ts#L582-L607)
- [folder-connections.ts:30-110](file://src/agent-host/folder-connections.ts#L30-L110)
- [acp/negotiate.ts:190-210](file://src/agent-host/acp/negotiate.ts#L190-L210)

**本节来源**
- [folder-connections.ts:1-311](file://src/agent-host/folder-connections.ts#L1-L311)

### 会话事件映射：MapperContext 与 MapperOutput

协议原生事件不是线程条目。中间那层就是 `session-updates.ts`：每种协议的映射器都针对 Kettu 的会话模型产出两类结果——**补丁**与**宿主需要执行的效果**。

`MapperContext` 提供映射器所需的只读环境：

| 成员 | 类型 | 含义 |
|---|---|---|
| `thread` | `ThreadState` | 当前线程状态 |
| `replaying` | `boolean` | `session/load` 正在把历史重放进线程 |
| `cancelling` | `boolean` | 用户已停止回合，agent 尚未回应其提示 |
| `scope` | `TurnScope` | 回合记账：`planId`、仍在流式输出的思考条目及其起始时间、本回合思考的起始时间 |
| `now` | `number` | 统一时钟 |
| `nextId()` | `() => string` | 生成该会话下一个 `e:<n>` 条目 id |
| `sessionIdFor(sessionId)` | `(string) => string \| null` | 把 agent 的会话 id 换算成 Kettu 的 id |

`MapperOutput` 则是“要写进线程的东西”：补丁 + 效果列表。效果种类覆盖了会话层的全部关注点：子代理状态、计划限额与额外用量、标题、忽略项、工具开始/结束、后台工作与后台运行状态、定时任务数、等待后台、可中断等待、下一条消息建议、后台任务列表、agent 自行开启的回合（started / joined / ended / failed）、请求缓存读写、流式 artifact 写入、上下文刷新、以及重放图片。`SessionTarget.apply(output)` 就是把这份产物落到线程上的入口。

这张图解释了一个常见疑问：为什么 `PermissionRequest` 里既有 `options` 又有 `output`——因为“把工具条目显示出来”和“询问用户”是两件独立的事，前者通过 `MapperOutput` 完成，后者通过卡片完成。

```mermaid
flowchart LR
    Native["协议原生事件<br/>JSON-RPC / SDK 回调"] --> Mapper["各协议映射器"]
    Ctx["MapperContext<br/>thread / replaying / cancelling / scope / nextId / sessionIdFor"] --> Mapper
    Mapper --> Out["MapperOutput<br/>补丁 + 效果"]
    Out --> Target["SessionTarget.apply()"]
    Out --> Perm["PermissionRequest.output"]
    Target --> Thread["ThreadState 线程条目"]
```

**图表来源**
- [session-updates.ts:1-70](file://src/agent-host/session-updates.ts#L1-L70)
- [session-updates.ts:72-140](file://src/agent-host/session-updates.ts#L72-L140)
- [connection.ts:32-60](file://src/agent-host/connection.ts#L32-L60)

**本节来源**
- [session-updates.ts:1-140](file://src/agent-host/session-updates.ts#L1-L140)

## 依赖分析

依赖方向是单向的：`shared` 提供跨进程类型（`ConfigOption`、`ThreadState`、`PlanLimit`、`ContextEstimates` 等），`connection.ts` 只从 `shared` 与少量宿主模块导入类型，驱动目录依赖 `connection.ts` 与 `driver.ts`，`drivers.ts` 再汇总各驱动，最后由 agent host 启动时挑选。

- `connection.ts` 依赖 `@shared/agent-host`、`@shared/context`、`@shared/thread`，以及宿主模块 `command-safety`、`next-message`、`next-message-marker`、`providers/adapters`、`session-updates`。
- `driver.ts` 依赖 `catalog`（`AgentDefinition`、`LaunchSpec`）、`process-tree`（`ProcessId`）、`find-command`（`Env`）与 `connection`。
- `drivers.ts` 依赖九个驱动入口与 `harness-manifest`（版本规则）。
- `folder-connections.ts` 只依赖 `connection` 与 `@shared/thread`，因此可以被 ACP 与 OpenCode 两种“双进程”场景复用。
- `session-updates.ts` 依赖 `@shared/thread` 与 `connection`（`PromptResult`），不反向依赖任何驱动。

没有发现驱动之间互相引用；共享能力通过组合（`FolderConnections` 包装连接）而非继承获得。

```mermaid
flowchart TB
    SHARED["@shared/agent-host<br/>@shared/thread<br/>@shared/context"]
    CONN["connection.ts"]
    SU["session-updates.ts"]
    DRV["driver.ts"]
    CAT["catalog.ts"]
    MAN["harness-manifest.ts"]
    DRS["drivers.ts"]
    FOLD["folder-connections.ts"]
    NINE["九个协议驱动"]
    SHARED --> CONN
    CONN --> SU
    SU --> CONN
    CONN --> DRV
    CAT --> DRV
    DRV --> DRS
    MAN --> DRS
    FOLD --> CONN
    NINE --> CONN
    NINE --> DRV
    DRS --> NINE
    FOLD --> DRS
```

**图表来源**
- [connection.ts:1-30](file://src/agent-host/connection.ts#L1-L30)
- [driver.ts:1-14](file://src/agent-host/driver.ts#L1-L14)
- [drivers.ts:1-26](file://src/agent-host/drivers.ts#L1-L26)
- [folder-connections.ts:1-20](file://src/agent-host/folder-connections.ts#L1-L20)
- [session-updates.ts:1-18](file://src/agent-host/session-updates.ts#L1-L18)

**本节来源**
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)

## 性能考量

- **隐藏会话是真实成本**：`readContext`、`readLimits` 缺失时，宿主必须在隐藏会话（或会话的隐藏分叉）里跑上报命令。声明了 `reads` 的驱动可以完全避免这笔开销；`hiddenSessions = false` 的驱动（如 ZCode）则连兜底都不可用。
- **双进程模型的常驻开销**：`acp-folders` 与 `opencode-server` 在用户首次信任目录后会多一个进程。这是正确性换来的成本，且第二个进程只在需要时懒创建。
- **早到更新占用内存**：`register` 之前到达的更新必须缓存并重放；`unregister({ unload: true })` 只卸载路由、不写入永久忽略表，因此频繁唤醒的子代理不会无限累积。
- **日志读取分页**：`taskOutput` 只取末尾且截断到 8 KiB；`taskLog` 按字节偏移（`maxBytes`、`beforeOffset`）分页，避免一次性把完整运行日志读进内存。
- **列表分页**：`listSessions` 以 `cursor` 翻页，`cwd` 为 null 时依赖 `listAllSessions` 能力，宿主不会为“列出全部”而逐目录暴力枚举。
- **零开销跳过**：`hasPermissionPlugins()` 让未安装权限预检插件的会话跳过插件钩子调用；`ConnectionHooks.isBusy()` 防止在 agent 有忙碌会话时再启动辅助 CLI 探测（例如 `agy -p /skills`）。
- **流式映射**：`MapperOutput` 以增量补丁与效果表达变化，线程侧无需整树重建；`switchBranch` 的回调时机也是为了让重放只发生一次。

**本节来源**
- [connection.ts:742-821](file://src/agent-host/connection.ts#L742-L821)
- [driver.ts:30-37](file://src/agent-host/driver.ts#L30-L37)
- [folder-connections.ts:120-160](file://src/agent-host/folder-connections.ts#L120-L160)
- [session-updates.ts:72-140](file://src/agent-host/session-updates.ts#L72-L140)

## 扩展与测试指南

### 最小可用实现集合

要“跑通一次提问”，会话层实际需要的是：`initialize`、`newSession`、`prompt`、`cancel`、`register`/`unregister`、`close`。这也是新驱动的推荐验证顺序。

但 TypeScript 契约还要求一批不带 `?` 的成员，缺一个都无法通过编译：`closed`、`isClosed`、`hiddenSessions`、`unpromptedSessions`、`logout`、`authenticate`、`loadSession`、`resumeSession`、`forkSession`、`closeSession`、`deleteSession`、`listSessions`、`reopen`、`rootOf`、`collect`、`steer`、`setMode`、`setConfigOption`、`removeHidden`。实践中的做法是：真实实现六件核心事，其余以明确的失败（例如“不支持”）或空实现补齐，并在 `AgentInit.capabilities` 中如实声明，避免宿主误以为能力存在。

可选增强按收益排序：

1. `loadStandaloneSubagent` / `ensureSubagentLoaded`：子代理的正确回放与唤醒。
2. `injectHistory`：避免把历史塞进提示文本。
3. `readLimits` / `readContext` / `readContextEstimates`：消除隐藏会话兜底。
4. `answerQuestion`：一次性问答的最廉价形态。
5. `canRewind` / `rewindSession`（及 `rewindFiles`、`rewindsOpen`）：从消息编辑。
6. `listBranches` / `switchBranch`、`sampleNextMessage`、`sideQuestion`、`taskOutput` / `taskLog` / `stopTask`、`setPromptSuggestionsPaused`、`copySession`：按协议特性逐项添加。

### 用 MessageTransport 写单元测试

`MessageTransport` 是为测试与开发准备的进程内传输：`{ kind: 'messages', stream: { readable, writable }, close() }`，消息是 `unknown`。测试流程是：

1. 构造一个 `DriverContext`（`def`、`hooks` 必填；`spec` 可省，供直接连接用）。
2. 调用 `driver.connect({ kind: 'messages', stream, close }, context)`，得到与真实进程形态完全一致的 `AgentConnection`。
3. 在测试里扮演对端：从 `readable` 读请求，向 `writable` 写应答；`close()` 用于模拟对端断开。
4. 用一个假的 `SessionTarget` 收集 `apply()` 的产物与 `requestPermission()` 的请求，从而断言映射与权限卡片。

宿主驱动无法用 `MessageTransport` 直连，因此项目提供了假实现：`testing/fake-claude-sdk.ts` 模拟 Claude SDK（含 `stopTask`、`setPromptSuggestionsPaused` 等），`testing/fake-app-server.ts` 模拟 Codex app-server 的 `request` 形态。测试通过驱动的工厂参数注入这些假实现（Claude 的 `claudeSdkDriver(load, options)` 就是为此设计）。

### 用 overrides 注入 fake 驱动

`DriverOverrides` 有两个字段：`protocols` 把某个 `AgentId` 改到另一种协议（例如让假 ACP agent 顶着别人的 id 运行）；`drivers` 把某个协议换成假驱动。二者由 `protocolFor` 与 `driverOf` 依次应用，测试不需要改动 `DRIVERS` 常量。若要绕过“首选协议”逻辑，可显式传 `chosen`。

**本节来源**
- [driver.ts:14-31](file://src/agent-host/driver.ts#L14-L31)
- [driver.ts:39-70](file://src/agent-host/driver.ts#L39-L70)
- [drivers.ts:28-70](file://src/agent-host/drivers.ts#L28-L70)
- [claude/driver.ts:34-49](file://src/agent-host/claude/driver.ts#L34-L49)
- [testing/fake-claude-sdk.ts:200-255](file://src/agent-host/testing/fake-claude-sdk.ts#L200-L255)
- [testing/fake-app-server.ts:140-150](file://src/agent-host/testing/fake-app-server.ts#L140-L150)

## 排障清单

| 现象 | 根因 | 处置 |
|---|---|---|
| 回合立即失败，错误种类为 `auth_required` | 登录过期或从未登录；ACP 侧也可能收到 `-32000` | 重新走 `authenticate(methodId, client)`；需要刷新状态时调用 `readAuthStatus({ force: true })`；必要时 `logout()` 后重登 |
| 连接突然不可用，`isClosed` 为真 | 对端退出或主动 `close()`；`FolderConnections` 中任一进程退出都会收敛为整体关闭 | 检查 `closed` 的兑现时机；若属于预期的空闲回收，重连时置 `SessionOptions.afterCleanIdleRelease` 以区别于崩溃 |
| `steer` 返回 `promptRequired` 但消息没发出去 | 没有运行中的回合；`steer` 不会替你开回合，消息仍归 Kettu | 改为 `prompt`；跨会话消息与子代理报告记得带 `PromptOptions.interSession` |
| 载入会话后线程里出现重复条目 | 用了 `loadSession`（会重放）却按 `resumeSession` 预期；或子代理被重复回放 | 纯续接用 `resumeSession`；子代理先查 `hasSubagent`、必要时 `prepareSubagent`，或在独立进程用 `loadStandaloneSubagent` 后立即 `closeSession` |
| 会话卸载后再唤醒，丢失期间更新 | 误用 `unregister` 且没有正确的注册时机；或从未 `reopen` | 卸载用 `{ unload: true }`（仅内存卸载、不入永久忽略表）；Kettu 主动关闭的会话在重新注册前先 `reopen` |
| 读上下文触发一次昂贵的隐藏会话 | 驱动没有 `readContext`，或 `reads.context` 未声明，宿主走了“隐藏分叉跑上报命令”的兜底 | 优先为驱动实现 `readContext`；确认 `hiddenSessions` 为真，否则兜底本身不可用 |
| 权限卡片一直挂着，回合却已结束 | agent 以 `nonBlocking: true` 请求，不等待答复 | 这是设计行为：卡片保留到用户答复或会话关闭；`requestPermission` 的 Promise 仍需在会话关闭时以 `signal.reason` 收尾 |
| 高危操作被“永久放行” | 忽略了 `risk: 'destructive'` 的语义 | 破坏性操作必须禁止永久放行并显式标红；`optionAnswer()` 对问题/表单答复会退化为 `'cancelled'`，不要用它回答非选项请求 |
| 切换分支后线程历史错乱 | `switchBranch` 的 `beforeReplay` 回调时机被误用 | 只在原生切换成功后、重放前调用一次；`listBranches` 可先读树确认目标分支 |
| 回退报 `RewindPointMissingError` | agent 历史中不存在该提示（如失败回合未记录），或历史在 Kettu 之外被改 | 以 `RewindPoint.text` 与 `occurrence` 作为回退依据重试；必要时改用 `canRewind` 预检 |
| 旁问抛 `SideQuestionUnsupported` | 该 agent 版本没有旁问能力 | 降级为隐藏会话 + `collect`，或直接向用户说明不可用 |
| Cline 会话的历史注入似乎没生效 | `injectHistory` 固定返回 false | 这是契约内的正常结果：宿主应改为随下一次提示发送历史 |

**本节来源**
- [connection.ts:250-277](file://src/agent-host/connection.ts#L250-L277)
- [connection.ts:301-334](file://src/agent-host/connection.ts#L301-L334)
- [connection.ts:32-74](file://src/agent-host/connection.ts#L32-L74)
- [connection.ts:612-724](file://src/agent-host/connection.ts#L612-L724)
- [connection.ts:742-821](file://src/agent-host/connection.ts#L808-L821)
- [acp/negotiate.ts:34-36](file://src/agent-host/acp/negotiate.ts#L34-L36)
- [cline/connection.ts:685-690](file://src/agent-host/cline/connection.ts#L685-L690)
- [folder-connections.ts:140-170](file://src/agent-host/folder-connections.ts#L140-L170)

## 结论

`AgentConnection` 把九种异构协议收敛成一个会话层可以盲用的接口，其代价是把复杂度转移到了三个明确的扩展点：驱动入口（如何连上进程或端口）、能力声明（`AgentInit.capabilities` 与能力标志）、可选方法（回退、分支、旁问、采样、日志、上报）。理解这三处，就能判断“某个功能在某个 agent 上为什么可用/不可用”。

对维护者而言，最重要的三条实践是：如实声明能力而不是假装支持；优先实现可选增强以消除隐藏会话兜底；以及在新增驱动时先用 `MessageTransport` 跑通 `initialize → newSession → prompt → cancel → close` 的最小闭环。

最后重申：本章描述的层与 A 股能力无关。股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等均为本地文件能力，不经过任何协议驱动，也不存在股票远端服务或交易执行；文中涉及研究产出的说明均不构成投资建议。