# AgentConnection 连接契约

<cite>
**本文引用的文件**
- [connection.ts](file://src/agent-host/connection.ts)
- [session-updates.ts](file://src/agent-host/session-updates.ts)
- [folder-connections.ts](file://src/agent-host/folder-connections.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [catalog.ts](file://src/agent-host/catalog.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [thread.ts](file://src/shared/thread.ts)
- [acp/driver.ts](file://src/agent-host/acp/driver.ts)
- [acp/acp-metrics.ts](file://src/agent-host/acp/acp-metrics.ts)
- [opencode/folders.ts](file://src/agent-host/opencode/folders.ts)
- [folder-holds.ts](file://src/agent-host/folder-holds.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [agents/gemini.ts](file://src/agent-host/agents/gemini.ts)
- [agents/kilo.ts](file://src/agent-host/agents/kilo.ts)
- [agents/qwen.ts](file://src/agent-host/agents/qwen.ts)
</cite>

## 目录
1. [为什么只有一个接口](#为什么只有一个接口)
2. [契约总体格局](#契约总体格局)
3. [能力分组逐组详解](#能力分组逐组详解)
4. [可选方法与能力协商](#可选方法与能力协商)
5. [SessionTarget：驱动与线程之间的唯一写入口](#sessiontarget驱动与线程之间的唯一写入口)
6. [权限请求与答复类型](#权限请求与答复类型)
7. [PromptBlock 与提示块映射](#promptblock-与提示块映射)
8. [ConnectionHooks：诊断与未使用消息追踪](#connectionhooks诊断与未使用消息追踪)
9. [从 mapper 输出到线程补丁](#从-mapper-输出到线程补丁)
10. [folder 级连接复用与 acp-folders 双进程模型](#folder-级连接复用与-acp-folders-双进程模型)
11. [典型调用序列](#典型调用序列)
12. [排障指南](#排障指南)
13. [结论](#结论)

## 为什么只有一个接口

`src/agent-host/connection.ts` 的文件头注释把设计目标写得很直白：这是一个「到运行中智能体的连接，无论它说哪种协议」，而「会话、智能体与报告代码只用它；每种协议的驱动实现它」。也就是说，跨协议的统一能力面就是 `AgentConnection`，会话层不出现任何针对具体 Harness 的分支判断，协议差异被完整地关在驱动里。

支撑这一点的是九种协议驱动：`acp`、`acp-folders`、`claude-sdk`、`cline-sdk`、`codex-app-server`、`dsh-sdk`、`opencode-server`、`pi-rpc`、`zcode-cli`，每种协议在 `DRIVERS` 表中对应一个 `AgentDriver`。会话层只拿到驱动产出的 `AgentConnection`，因此「九种协议共用一个接口」不是抽象口号，而是注册表层面的事实。

能做到这一点，靠三条机制：

1. **数据面统一**：提示以 `PromptBlock[]` 进入，更新以 `MapperOutput`（`patches` + `effects`）出来，权限以 `PermissionRequest` 进入、`PermissionAnswer` 出来，全部是 Kettu 自己的类型。
2. **能力面协商**：不同 Harness 能力并不对等，`initialize` 返回的 `AgentInit.capabilities` 声明「有没有」，可选成员用 `?` 标记「这一版没有」，调用方据此走等价路径，而不是按协议名判断。
3. **装饰器保持接口**：当某个 Harness 需要双进程模型时，`FolderConnections` 以同一个 `AgentConnection` 接口把两条连接包成一条，会话层无感。

```mermaid
graph TB
    subgraph "会话与报告层"
        SessionLayer["会话层 sessions.ts"]
        ReportLayer["报告与用量读取"]
    end

    subgraph "统一契约"
        Contract["AgentConnection"]
        Target["SessionTarget"]
        Hooks["ConnectionHooks"]
    end

    subgraph "协议驱动"
        Acp["acp"]
        AcpFolders["acp-folders"]
        Claude["claude-sdk"]
        Cline["cline-sdk"]
        Codex["codex-app-server"]
        Dsh["dsh-sdk"]
        OpenCode["opencode-server"]
        Pi["pi-rpc"]
        Zcode["zcode-cli"]
    end

    subgraph "Harness 进程"
        Proc1["子进程或服务"]
        Proc2["同一可执行文件"]
    end

    SessionLayer --> Contract
    ReportLayer --> Contract
    Contract --> Target
    Contract --> Hooks
    Contract --> Acp
    Contract --> AcpFolders
    Contract --> Claude
    Contract --> Cline
    Contract --> Codex
    Contract --> Dsh
    Contract --> OpenCode
    Contract --> Pi
    Contract --> Zcode
    AcpFolders --> Proc2
    Acp --> Proc1
    Claude --> Proc1
    Cline --> Proc1
    Codex --> Proc1
    Dsh --> Proc1
    OpenCode --> Proc1
    Pi --> Proc1
    Zcode --> Proc1
```

**图示来源**
- [connection.ts:1-4](file://src/agent-host/connection.ts#L1-L4)
- [drivers.ts:16-26](file://src/agent-host/drivers.ts#L16-L26)
- [catalog.ts:147](file://src/agent-host/catalog.ts#L147)

**章节来源**
- [connection.ts:1-4](file://src/agent-host/connection.ts#L1-L4)
- [drivers.ts:1-26](file://src/agent-host/drivers.ts#L1-L26)

## 契约总体格局

`AgentConnection` 的成员并不是平铺的清单，而可以按职责分成八组。下表是总览，后续各节逐组展开。

| 分组 | 关注对象 | 成员数量 | 是否全部必选 |
| --- | --- | --- | --- |
| 生命周期 | 连接本身的存在与关闭、握手、登录 | 7 个方法 + 4 个只读标记 | 否，`readAuthStatus` 与三个能力标记可选 |
| 会话 | 打开、加载、恢复、分叉、关闭、删除、列举、复制 | 10 个方法（含两个子代理扩展） | 否，`copySession`、两个子代理方法可选 |
| 回退与分支 | 会话内对话切点与原生分支 | 6 个方法 + 1 个只读标记 | 全部可选 |
| 回合 | 提示、注入、取消、后台任务、旁问、历史注入 | 10 个方法 | 否，任务与旁问类可选 |
| 配置 | 权限模式与配置项 | 2 个方法 + 2 个可选探询 | 否 |
| 隐藏会话 | 为 Kettu 自用而开的会话 | 3 个只读标记 + 2 个方法 | 否，`answerQuestion` 可选 |
| 上报 | 限额、上下文、协议原生请求 | 4 个方法 | 全部可选 |
| 路由 | 把某会话的更新交给某个目标 | 4 个方法 | 是 |

需要特别指出：`register`/`unregister`/`reopen`/`rootOf` 虽不在业务语义分组中，却是「驱动把更新送达线程」的必经通道——没有它，`SessionTarget.apply` 无从被调用。

**章节来源**
- [connection.ts:595-821](file://src/agent-host/connection.ts#L595-L821)

## 能力分组逐组详解

### 生命周期

负责连接建立、身份与关闭。语义上最容易被误读的是 `closed`：它是**任一方向关闭即 settle** 的 Promise，而不是一个「我们主动关掉了」的通知。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `closed` | `readonly closed: Promise<void>` | 连接关闭后 settle，无论关闭来自 Kettu 还是 Harness 一侧。 |
| `isClosed` | `readonly isClosed: boolean` | 与 `closed` 同源的同步快照，用于调用前的快速判断。 |
| `close()` | `close(): void` | 请求关闭；不返回 Promise，关闭结果由 `closed` 表达。 |
| `initialize` | `initialize(appVersion: string, signal?: AbortSignal): Promise<AgentInit>` | 握手并协商能力；`appVersion` 供 Harness 记录客户端版本，`signal` 可中止握手。 |
| `authenticate` | `authenticate(methodId: string, client?: SignInClient): Promise<void>` | 按 `AgentInit.authMethods` 中某个方法登录；`SignInClient` 提供 `openLink(url)` 与 `signal`，即「登录页开在哪里」与「取消」。 |
| `readAuthStatus` | `readAuthStatus?(options?: { force?: boolean }): Promise<void>` | 可选；主动让 Harness 回报认证状态（状态最终经 `ConnectionHooks.authState` 流出）。 |
| `logout` | `logout(): Promise<void>` | 退出登录；`capabilities.logout` 声明是否支持。 |
| `ownInstructions` | `readonly ownInstructions?: boolean` | 只读能力标记：是否吃 `SessionOptions.memory` 并写进会话自身指令。 |
| `systemPromptAppend` | `readonly systemPromptAppend?: boolean` | 是否接受 `SessionOptions.systemPromptAppend` 且不把它留在会话消息里；仅 `newSession` 生效。 |
| `reportsBack` | `readonly reportsBack?: boolean` | 后台工作结束后，Harness 会不会自己起一个回合来汇报。 |

`AgentInit` 除了 `capabilities`，还带 `name`、`version`、`protocolVersion?`、`authMethods: AuthMethodInfo[]`，以及 `raw`——原始能力声明，专供诊断用。`AuthMethodInfo` 的 `type` 区分 `agent`（由驱动代跑）、`terminal`（跑一条命令）、`env`（读环境变量），并允许显式给出 `command`/`args`/`env`。

**章节来源**
- [connection.ts:187-320](file://src/agent-host/connection.ts#L187-L320)
- [connection.ts:598-632](file://src/agent-host/connection.ts#L598-L632)

### 会话

这一组决定「会话生命周期」在 Kettu 侧的统一表达。关键区分是 `loadSession` 与 `resumeSession`：前者**重放历史到目标**，后者**不重放**。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `newSession` | `newSession(cwd, options?): Promise<OpenedSession>` | 新开会话，返回 Harness 自己的 `sessionId`、`config` 与 `harnessVersion?`；分叉时还带 `refs` 映射旧提示 id → 新 id。 |
| `loadSession` | `loadSession(sessionId, cwd, options?): Promise<SessionSetup>` | 重新打开并**重放**历史到已注册的目标。 |
| `resumeSession` | `resumeSession(sessionId, cwd, options?): Promise<SessionSetup>` | 重新打开但**不重放**，用于线程已有内容、只需接上进程的场景。 |
| `forkSession` | `forkSession(sessionId, cwd, options?, point?: ForkPoint): Promise<OpenedSession>` | 从既有会话派生新会话；`point` 仅在 `capabilities.forkAtMessage` 为真时被采纳。 |
| `closeSession` | `closeSession(sessionId): Promise<void>` | 结束 Harness 侧的会话（不删除历史）。 |
| `deleteSession` | `deleteSession(sessionId): Promise<void>` | 删除 Harness 侧会话记录。 |
| `listSessions` | `listSessions(cwd: string \| null, cursor: string \| null): Promise<{ sessions: ListedSession[]; nextCursor: string \| null }>` | 分页列举；`cwd` 为 `null` 表示「跨所有文件夹」，需 `capabilities.listAllSessions`。 |
| `copySession` | `copySession?(sessionId, cwd): Promise<string>` | 可选；不打开原会话，直接把它的内容写成新 id。 |
| `loadStandaloneSubagent` | `loadStandaloneSubagent?(sessionId, cwd, options?): Promise<SessionSetup>` | 可选；在**独立临时子进程**里单条回放已结束的历史子代理，不挂入父会话、不级联加载下级；调用方回放落盘后应立刻 `closeSession` 回收。 |
| `ensureSubagentLoaded` | `ensureSubagentLoaded?(childId, parentId, quiet?): Promise<void>` | 可选；在父会话同一底层进程内按需加载子代理，已就绪则幂等返回。 |

`ListedSession` 的字段只有 `sessionId`、`title`、`updatedAt`、`cwd`，刻意保持最小：标题如何产生由 `capabilities.ownTitles`（`'sent'` 或 `'listed'`）决定，Kettu 在两种来源之间做取舍。

**章节来源**
- [connection.ts:280-300](file://src/agent-host/connection.ts#L280-L300)
- [connection.ts:641-692](file://src/agent-host/connection.ts#L641-L692)

### 回退与分支

「从某条消息编辑」在两个层次上落地：**切对话**（rewind）与**切原生分支**（branches）。前者对 ACP 类 Harness 通用，后者是 Pi 这类自带分支树的 Harness 专有。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `canRewind` | `canRewind?(sessionId, cwd): Promise<boolean>` | 不打开会话即可询问；即便 Harness 支持 `rewind`，老会话也可能不支持。 |
| `rewindsOpen` | `readonly rewindsOpen?: boolean` | 只读标记：`rewindSession` 只对已打开的会话生效。 |
| `rewindSession` | `rewindSession?(sessionId, cwd, point: RewindPoint, title: string \| null): Promise<RewoundSession>` | 在 `RewindPoint` 之前切断对话；返回值可能是原 id、新 id，或 `''`（切点之前没有任何内容）。 |
| `stageRewind` | `stageRewind?(sessionId, cwd, point): Promise<void>` | 配合 `capabilities.rewindFiles`：先把「切点之后被改动的文件」暂存回滚，再由 `rewindSession` 提交。 |
| `unstageRewind` | `unstageRewind?(sessionId, cwd): Promise<void>` | 撤销暂存并归还被回滚的文件。 |
| `listBranches` | `listBranches?(sessionId, cwd, preferredLeafId?): Promise<SessionBranchesResult>` | 读取原生分支树，会话是否活跃均可。 |
| `switchBranch` | `switchBranch?(sessionId, cwd, branchId, options?, beforeReplay?): Promise<{ setup: SessionSetup; branches: SessionBranchesResult }>` | 切换活跃分支；原生切换成功、即将重放目标分支之前回调 `beforeReplay`，供宿主先清空线程。 |

`RewindPoint` 的三个字段体现了「id 优先、文本兜底」的通用策略：`ref`（Harness 自己的提示 id，可能为 `null`）、`text`（找不到 id 时用的原文）、`occurrence`（同文本第几次出现，1 起算）。`ForkPoint` 用同样的三元组描述分叉终点，只不过对象是智能体消息。

当 Harness 的历史里找不到该提示时，驱动应抛 `RewindPointMissingError`——它是 `AgentRequestError` 的子类，`kind` 固定为 `'agent_error'`，让上层能把「切点丢失」与普通协议错误区分开又不脱离统一错误模型。

**章节来源**
- [connection.ts:302-340](file://src/agent-host/connection.ts#L302-L340)
- [connection.ts:694-745](file://src/agent-host/connection.ts#L694-L745)
- [connection.ts:360-395](file://src/agent-host/connection.ts#L360-L395)

### 回合

回合组是「一次用户输入」到「一次停止原因」的完整路径，也是唯一会产生 `PromptResult` 的地方。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `prompt` | `prompt(sessionId, prompt: readonly PromptBlock[], sent?: (ref: string) => void, options?: PromptOptions): Promise<PromptResult>` | 发起一个回合。`sent` 在 Harness 给出提示 id 时回调，供回退使用；`PromptOptions.interSession` 标记「会话间消息或子代理完成汇报」，让把普通输入当回合边界的 Harness 将其保留在当前回合内。 |
| `collect` | `collect(sessionId, text): Promise<string[]>` | 向「没有线程展示」的会话发一条提示，按顺序返回每个智能体消息的文本；其它更新丢弃。典型用途是报告生成。 |
| `steer` | `steer(sessionId, prompt, options?): Promise<'injected' \| 'promptRequired'>` | 向正在运行的回合注入消息；无回合在跑时返回 `promptRequired`（消息仍归 Kettu 管），由调用方决定是否改为 `prompt`。 |
| `cancel` | `cancel(sessionId): Promise<void>` | 停止当前回合。 |
| `stopTask` | `stopTask?(sessionId, taskId): Promise<void>` | 停止一个后台任务；Harness 不上报后台任务时不存在。 |
| `cancelTaskPrompt` | `cancelTaskPrompt?(sessionId, taskId): string \| null` | 对没有独立 OS 进程的后台任务（如定时任务），构造「请求智能体自行取消该任务」的指令文本。 |
| `taskOutput` | `taskOutput?(sessionId, taskId): Promise<{ output: string; truncated: boolean }>` | 读后台任务输出的**尾部**，上限 8 KiB。 |
| `taskLog` | `taskLog?(sessionId, taskId, options?: { maxBytes?: number; beforeOffset?: number }): Promise<TaskLogResult>` | 按字节偏移分段读完整日志，供居中日志弹窗分页与 Live Tail。 |
| `sideQuestion` | `sideQuestion?(sessionId, ask: SideQuestion, events: SideAnswerEvents, signal): Promise<SideAnswer>` | 在会话对话「旁边」提问，不进入该会话历史；版本不支持时应以 `SideQuestionUnsupported` 拒绝，便于上层降级。 |
| `injectHistory` | `injectHistory?(sessionId, messages: readonly HistoryMessage[]): Promise<boolean>` | 把更早的消息注入模型可见历史（在下一回合之前）；返回 `false` 表示这一版不支持，宿主改为随提示发送。 |

`PromptResult` 把「这一回合发生了什么」压缩为可移植字段：`stopReason`（限定在 `end_turn`/`max_tokens`/`max_turn_requests`/`refusal`/`cancelled` 五种）、`tokens`、按模型拆分的 `models`、可选的 `turnId`，以及可选的 `markerSuggestion`（从隐藏的回复尾部标记中提取的下一句建议）。`SideAnswer` 则额外带 `synthetic`，用于区分「真答案」与「拿说明代替答案」。

**章节来源**
- [connection.ts:490-535](file://src/agent-host/connection.ts#L490-L535)
- [connection.ts:769-838](file://src/agent-host/connection.ts#L769-L838)

### 配置

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `setMode` | `setMode(sessionId, modeId): Promise<void>` | 切换权限模式（只接受 Harness 声明的 id）。 |
| `setConfigOption` | `setConfigOption(sessionId, optionId, value: string \| boolean): Promise<ConfigOption[]>` | 写一个配置项并返回**新的完整配置列表**；宿主用返回值整体替换，而不是增量猜测。 |
| `defaultMode` | `defaultMode?(cwd): Promise<string>` | 不打开会话就读出「设置里没指定时，这个目录的新会话默认用什么模式」。 |
| `offersFullAccess` | `offersFullAccess?(): boolean` | 这条**活连接**当前是否支持 Full access；之所以是连接级而非能力表级，是因为它可能随进程状态变化。 |
| `setPromptSuggestionsPaused` | `setPromptSuggestionsPaused?(sessionId, paused): Promise<void>` | 会话不可见时暂停/恢复 Harness 侧的后置建议。 |
| `sampleNextMessage` | `sampleNextMessage?(sessionId, prompt, signal, expectedTurnId?): Promise<SampleNextMessageResult \| null>` | 一次性采样「用户下一句可能说什么」，不分叉线程、不改提示前缀；不支持/被中止/无匹配回合时返回 `null`。 |

配置项的替换语义由 `session-updates.ts` 的 `mergeConfig` 补足：新列表会整体替换旧列表，但合成的旧式模式项（`SYNTHETIC_MODE_ID`）在 Harness 尚未给出 `mode` 类配置前会被保留在最前。

**章节来源**
- [connection.ts:803-830](file://src/agent-host/connection.ts#L803-L830)
- [session-updates.ts:160-178](file://src/agent-host/session-updates.ts#L160-L178)

### 隐藏会话

隐藏会话指「Kettu 自己要用、但没有线程展示给用户」的会话，`HiddenPurpose` 列出全部用途：`options`（读配置项）、`limits`（读限额）、`context`（读上下文构成）、`titles`（生成标题）、`sample`（采样下一句）、`side`（旁问）、`suggest`（建议）。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `hiddenSessions` | `readonly hiddenSessions: boolean` | 能否开隐藏会话并「无痕」删除；`initialize` 之后才确定。 |
| `unpromptedSessions` | `readonly unpromptedSessions: boolean` | 能否开「只读不提示」的隐藏会话（如读菜单选项）；凡 `hiddenSessions` 为真处即为真。 |
| `allowsKettuTools` | `readonly allowsKettuTools?: boolean` | Kettu 在 `autoAllow` 中列出的工具是否免询问；缺失即表示 Harness 会照常询问。 |
| `removeHidden` | `removeHidden(sessionId, log: (message: string) => void): Promise<void>` | 删除隐藏会话并丢弃其迟到更新；会话仍开着时的失败通过 `log` 上报。 |
| `answerQuestion` | `answerQuestion?(dir, prompt: readonly PromptBlock[], onText, signal): Promise<string>` | 在 `dir` 下开一个自带隐藏会话回答单问：无工具、无 MCP、无钩子、无设置、不留历史，文本边到边回调 `onText`；`signal` 取消。 |

当 `hiddenSessions` 为假时，调用方必须回退：`readLimits` 退化为「在隐藏会话里跑 Harness 的上报命令」，而若连隐藏会话都没有，则只能给出「无数据」而不是假数据。

**章节来源**
- [connection.ts:530-534](file://src/agent-host/connection.ts#L530-L534)
- [connection.ts:832-870](file://src/agent-host/connection.ts#L832-L870)

### 上报

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `readLimits` | `readLimits?(): Promise<PlanLimit[]>` | 由 Harness 自己回答套餐用量；缺失时宿主改为在隐藏会话里跑上报命令。 |
| `readContext` | `readContext?(sessionId, cwd, options): Promise<ContextBreakdown \| null>` | 由 Harness 自己回答「什么填满了上下文」；缺失时宿主改为在会话的隐藏分叉里跑上报命令。 |
| `readContextEstimates` | `readContextEstimates?(sessionId, cwd): Promise<ContextEstimates>` | 上下文构成的估算值，用于 Harness 不提供精确读数的场景。 |
| `request` | `request?<T>(method: string, params?: unknown): Promise<T>` | 在**任何会话之外**发一条该协议的原生请求，取只有这个 Harness 才有的数据。这是契约里唯一的「协议逃生口」，仍以泛型返回值保持类型安全。 |

**章节来源**
- [connection.ts:872-890](file://src/agent-host/connection.ts#L872-L890)

## 可选方法与能力协商

`connection.ts` 里大量 `?` 不是「懒得实现」，而是契约的第一等设计：**不同 Harness 能力不对等，缺失必须可被静态表达**。两层机制配合：

1. **类型层**：可选方法缺失时，调用方在编译期必须写分支（`if (connection.forkSession)`），强制思考回退路径。
2. **运行层**：`initialize` 返回的 `AgentInit.capabilities` 声明布尔能力，宿主在握手后据此决定走哪条路径，并可把结果缓存/持久化。

`capabilities` 的主要字段：

| 字段 | 含义 | 缺失/为假时的回退 |
| --- | --- | --- |
| `loadSession` | 能否重新打开并重放历史 | 只能把线程当作既有内容继续，或走本地记录 |
| `resumeSession` | 能否在**不重放**的前提下重开 | 退化为 `loadSession`（会重放），或要求用户重开会话 |
| `listSessions` | 能否列举 Harness 侧会话 | 走本地线程库的会话列表 |
| `listAllSessions` | `listSessions(null, …)` 是否真能跨文件夹 | 只按已知 `cwd` 逐个列举 |
| `closeSession` / `deleteSession` | 能否关闭/删除 Harness 侧会话 | 仅在 Kettu 侧标记结束，历史保留 |
| `forkSession` | 能否派生新会话 | 退化为「新会话 + 注入历史」 |
| `forkAtMessage` | 分叉能否精确到某条消息 | 忽略 `ForkPoint`，从会话末尾分叉 |
| `ownTitles` | 标题由 Harness 发送（`sent`）还是仅能通过列举拿到（`listed`） | `null` 时由 Kettu 自己写标题 |
| `logout` | 是否支持退出登录 | 隐藏登出入口 |
| `authStatus` | 是否支持主动刷新认证状态 | 依赖 `authState` 钩子被动更新 |
| `steering` | 是否支持向运行中回合注入 | `steer` 直接返回 `promptRequired` |
| `rewind` / `rewindFiles` | 能否切对话 / 同时回滚文件 | 隐藏「从消息编辑」；有 `rewind` 无 `rewindFiles` 时只切对话 |
| `branches` | 是否有原生分支树 | 隐藏分支 UI |
| `additionalDirectories` | 能否授予 `cwd` 之外的目录 | 只允许工作目录 |
| `mcpHttp` / `mcpSse` / `mcpStdio` | 支持哪几种 MCP 传输 | 只下发被支持的服务 |
| `mcpMergesSameName` | 同名服务器是「按键合并」还是「整体替换」 | 库内服务器避开该名称 |
| `prompt` | 提示能力（`PromptCapabilities`） | 按能力裁剪块类型 |

除了能力表，还有一组「按会话询问」的可选方法（`canRewind`、`defaultMode`、`offersFullAccess`），它们无法在握手时定论——同一 Harness 的不同会话、不同进程状态答案可能不同。

**章节来源**
- [connection.ts:187-278](file://src/agent-host/connection.ts#L187-L278)
- [connection.ts:632-640](file://src/agent-host/connection.ts#L632-L640)
- [connection.ts:692-700](file://src/agent-host/connection.ts#L692-L700)

## SessionTarget：驱动与线程之间的唯一写入口

`SessionTarget` 由**宿主为每个活跃会话注册**，驱动只持有它。它的存在解决了两个边界问题：驱动不该直接改线程状态；驱动也不该直接弹权限卡。

| 成员 | 签名 | 语义 |
| --- | --- | --- |
| `context` | `context(): MapperContext` | 取本次映射所需的只读上下文：`thread`、`replaying`、`cancelling`、`scope`、`now`、`nextId()`（下一个 `e:<n>`）、`sessionIdFor(agentId)`（Harness id → Kettu id）。 |
| `apply` | `apply(output: MapperOutput): void` | **唯一写入口**：把补丁与副作用交给宿主落地。 |
| `requestPermission` | `requestPermission(request: PermissionRequest, signal: AbortSignal): Promise<PermissionAnswer>` | 等待用户答复；智能体撤回请求时以 `signal.reason` 拒绝。 |
| `hasPermissionPlugins` | `hasPermissionPlugins?(): boolean` | 会话是否存在订阅 `session.permissionRequested` 预检钩子的插件；用于「未装插件会话 0 开销跳过」。 |
| `checkPermissionPlugin` | `checkPermissionPlugin?(request, signal): Promise<PermissionAnswer \| null>` | 自动放行前的插件预检：插件**可否决但不能批准**；未否决返回 `null`，否决则记录插件拒绝条目并返回拒绝答复。 |
| `send` | `send(text, options?: { approval?: true; now?: true }): void` | 以用户自己的消息发送。`approval` 表示这是某张卡片已展示的答复（如计划批准），线程不再绘制；`now` 表示运行中的回合按「注入消息」处理，而不是等回合结束。 |
| `requeue` | `requeue?(texts: readonly string[]): void` | 把 Harness 从自己队列里退回的未发送消息，放回会话队列**前端并暂停**，与「停止回合」留下的状态一致。 |
| `startMode` | `startMode(): string \| null` | 设置中「该智能体新会话起始权限模式」，无则 `null`。 |
| `readAgentFile` | `readAgentFile?(path): Promise<string \| null>` | 读 Harness 为其会话保存在自己目录里的文件（如计划文件）；读不到返回 `null`。 |
| `readProjectFile` | `readProjectFile?(path): Promise<string \| null>` | 按 Files 面板的规则读工作目录内的文件；不在目录内、不存在或非文本均返回 `null`。 |
| `hasSubagent` | `hasSubagent?(acpSessionId): boolean` | 宿主是否已登记/持久化该子代理（即使已从活跃内存卸载）。 |
| `prepareSubagent` | `prepareSubagent?(acpSessionId): Promise<void>` | 重放历史子代理前，把它从本地持久化恢复到活跃内存并注册目标，确保**增量更新接续既有历史位置且不重放旧消息**。 |

三条不变量值得强调：

- **`MapperOutput` 只能经 `apply` 落到条目。** `PermissionRequest.output` 虽然自身也是 `MapperOutput`（用于「新增或更新该请求所属的工具条目」），宿主仍会把它交给同一套落盘路径（`sessions.ts` 的 `applyOutput`），不存在第二条旁路。
- **驱动不持有线程引用。** 它只通过 `context()` 读快照，通过 `apply()` 提改动，因此重放、取消、批处理都能在宿主一侧统一控制。
- **插件钩子是可插拔的加速路径。** `hasPermissionPlugins` 让「没有任何插件」的会话完全绕过预检，避免每个权限请求都走一遍插件运行时。

```mermaid
classDiagram
    class AgentConnection {
        +Promise~void~ closed
        +boolean isClosed
        +initialize(appVersion, signal) AgentInit
        +newSession(cwd, options) OpenedSession
        +loadSession(sessionId, cwd, options) SessionSetup
        +resumeSession(sessionId, cwd, options) SessionSetup
        +forkSession(sessionId, cwd, options, point) OpenedSession
        +prompt(sessionId, blocks, sent, options) PromptResult
        +steer(sessionId, blocks, options) string
        +cancel(sessionId) void
        +setMode(sessionId, modeId) void
        +setConfigOption(sessionId, optionId, value) ConfigOption[]
        +register(sessionId, target) void
        +unregister(sessionId, target, options) void
    }

    class SessionTarget {
        +context() MapperContext
        +apply(output) void
        +requestPermission(request, signal) PermissionAnswer
        +send(text, options) void
        +startMode() string
        +prepareSubagent(acpSessionId) void
    }

    class MapperOutput {
        +Patch[] patches
        +MapperEffect[] effects
    }

    class PermissionRequest {
        +string toolCallId
        +string toolEntryId
        +MapperOutput output
        +string risk
        +boolean nonBlocking
    }

    class SessionOptions {
        +McpServer[] mcpServers
        +string hidden
        +boolean projectTrusted
        +SessionMemory memory
        +string systemPromptAppend
        +AbortSignal signal
    }

    AgentConnection --> SessionTarget : "注册并路由更新"
    AgentConnection --> MapperOutput : "产出"
    AgentConnection --> PermissionRequest : "发起"
    SessionTarget --> MapperOutput : "唯一落盘入口"
    AgentConnection --> SessionOptions : "打开会话时传入"
```

**图示来源**
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [connection.ts:27-72](file://src/agent-host/connection.ts#L27-L72)
- [connection.ts:536-561](file://src/agent-host/connection.ts#L536-L561)
- [connection.ts:595-821](file://src/agent-host/connection.ts#L595-L821)

**章节来源**
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [sessions.ts:10405-10415](file://src/agent-host/sessions.ts#L10405-L10415)
- [sessions.ts:11490-11500](file://src/agent-host/sessions.ts#L11490-L11500)

## 权限请求与答复类型

`PermissionRequest` 是跨协议权限语义的收敛点：ACP 的 `session/request_permission`、Claude 的审批、Codex 的审批、Pi 的自定义钩子，最终都被压成同一张结构。

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| `toolCallId` | `string` | 协议级工具调用 id。 |
| `toolEntryId` | `string` | 该工具条目在 Kettu 线程里的 id（通常是 `e:<n>`）；权限卡与工具条目一一对应。 |
| `output` | `MapperOutput` | 「新增或更新该请求所属的工具条目」的补丁与副作用。 |
| `options` | `PendingPermission['options']` | 可选项列表；每个选项可带「是否接受备注」的语义。 |
| `questions` | `PendingQuestion[]?` | 一次询问的多个问题，一起作答；此时 `options` 降级为「没有 questions 能力的客户端」的兜底。 |
| `plan` | `string?` | 待批准的计划（Markdown）；宿主把它编号并纳入会话的计划列表。 |
| `elicitation` | `PendingElicitation?` | MCP 服务器的请求：要填的表单（用 `values` 作答）或要打开的页面。 |
| `shell` | `Shell?` | 命令运行所处的 shell，非 POSIX 时给出。 |
| `risk` | `'safe' \| 'risky' \| 'destructive'?` | 权限卡风险等级；高危或破坏性操作显式标红且**禁止永久放行**。 |
| `reason` | `string?` | 面向用户的拦截原因（例如 Auto 模式下解释为何仍需审批）。 |
| `mcpTool` | `{ server: string; tool: string; rawInput?: unknown }?` | 权威 MCP 来源，用于跨 Harness 的 Bot 级持久化 MCP 工具授权。 |
| `nonBlocking` | `true?` | 智能体**不等待**答复：回合可以继续或结束，卡片留到用户作答或会话关闭。 |

`PermissionAnswer` 是四支联合类型，对应四种答复形态：

| 分支 | 形态 | 用于 |
| --- | --- | --- |
| 选项答复 | `{ optionId: string; note?: string }` | 普通允许/拒绝；`note` 仅在选项接受备注且用户确实写了时设置 |
| 问题答复 | `{ answers: QuestionAnswer[] }` | `questions` 存在时 |
| 表单答复 | `{ values: FormValues }` | `elicitation` 为表单时 |
| 取消 | `'cancelled'` | 用户关闭卡片或会话关闭 |

`optionAnswer(answer)` 是收敛函数：把任意 `PermissionAnswer` 压成 `OptionAnswer`——已经是取消或带 `optionId` 的原样返回，否则一律视为 `'cancelled'`。它存在的理由是「没有 questions、也没有表单的请求只能收到一个选项」，驱动不该在每个协议里重复写这段判断，也不该把「问题答复」误当成某个选项。

**章节来源**
- [connection.ts:27-72](file://src/agent-host/connection.ts#L27-L72)
- [connection.ts:25525-25600](file://src/agent-host/sessions.ts#L25525-L25600)

## PromptBlock 与提示块映射

`PromptBlock` 是「提示内容」的跨协议表达，四种形态对应四种语义：

| 形态 | 字段 | 说明 |
| --- | --- | --- |
| `text` | `text` | 纯文本，包括命令展开后的文本与各种「提示语」块。 |
| `image` | `mimeType`、`data`（base64）、`uri?` | 图片；`data` 由宿主读存储字节后编码，`uri` 可选（用于协议支持引用时）。 |
| `resource_link` | `uri`、`name`、`mimeType?`、`size?` | 指向外部资源的链接，不内联内容。 |
| `resource` | `resource: { uri, mimeType, text }` | 内联资源文本，供支持该形态的协议使用。 |

`promptBlocks(content)` 负责把 `UserContent[]` 映射为 `PromptBlock[]`，规则如下：

| 输入 | 输出 | 备注 |
| --- | --- | --- |
| `ref.kind === 'plugin'` 的条目 | 直接过滤，不产生块 | 插件引用由宿主另行处理，不进入提示 |
| `text` 且带 `command` | `{ type: 'text', text: command.sent }` | 命令按它展开后的**已发送文本**走，而不是用户看到的命令字面量 |
| `text` 无命令 | `{ type: 'text', text }` | |
| `image` 且带 `data` | `{ type: 'image', mimeType, data }` | 宿主读存储字节并自行发送，正常路径不会缺 `data` |
| `image` 缺 `data` | `{ type: 'text', text: mimeType }` | 降级为文本，见排障一节 |
| `link` | `{ type: 'resource_link', uri, name }` | |
| `terminal` | `{ type: 'text', text: terminalNotice(terminalId, name) }` | 告诉模型「用户共享了这个终端」以及 `terminal_read`/`terminal_input` 的用法 |
| `page` | `{ type: 'text', text: pageNotice(name) }` | 告诉模型用 `browser_tabs` 找到并选中该标签页 |
| `device` | `{ type: 'text', text: deviceNotice(deviceId, name) }` | 告诉模型用设备工具操作该设备 |
| `attachment` | `{ type: 'text', text: attachment.name }` | 宿主在发送前已把附件转成图片与链接，正常不会走到 |
| `audio` / `video` | `{ type: 'text', text: mimeType }` | 只有智能体会发送音视频，提示不会携带 |
| 其它 | `{ type: 'text', text: ref.label }` | 兜底 |

`terminalNotice`/`pageNotice`/`deviceNotice` 这三个生成器把「共享资源」翻译成模型能直接照做的指令句，而不是裸 id——这是「同一界面引用在不同 Harness 上行为一致」的关键。另有 `skillNotice(names)`，在提示选中的是 Kettu 技能时生成「请先用 `read_skill` 读取」的说明。

```mermaid
flowchart TD
    Start(["promptBlocks(content)"]) --> Filter["过滤 ref.kind 为 plugin 的条目"]
    Filter --> Loop{"逐条映射"}
    Loop --> IsText{"是 text?"}
    IsText -->|是| Cmd{"带 command?"}
    Cmd -->|是| UseSent["输出 command.sent 文本块"]
    Cmd -->|否| UseText["输出 text 文本块"]
    IsText -->|否| Kind{"ref.kind"}
    Kind -->|image| HasData{"含 data?"}
    HasData -->|是| Image["输出 image 块，base64 data"]
    HasData -->|否| ImageText["降级为 mimeType 文本块"]
    Kind -->|link| Link["输出 resource_link 块"]
    Kind -->|terminal| Term["输出 terminalNotice 文本块"]
    Kind -->|page| Page["输出 pageNotice 文本块"]
    Kind -->|device| Device["输出 deviceNotice 文本块"]
    Kind -->|attachment| Attach["输出附件名文本块"]
    Kind -->|audio 或 video| Media["输出 mimeType 文本块"]
    Kind -->|其它| Label["输出 ref.label 文本块"]
    UseSent --> Next{"还有条目?"}
    UseText --> Next
    Image --> Next
    ImageText --> Next
    Link --> Next
    Term --> Next
    Page --> Next
    Device --> Next
    Attach --> Next
    Media --> Next
    Label --> Next
    Next -->|是| Loop
    Next -->|否| Done(["返回 PromptBlock 数组"])
```

**图示来源**
- [connection.ts:430-500](file://src/agent-host/connection.ts#L430-L500)

**章节来源**
- [connection.ts:428-500](file://src/agent-host/connection.ts#L428-L500)

## ConnectionHooks：诊断与未使用消息追踪

`ConnectionHooks` 是驱动向宿主「旁路汇报」的通道。它不参与主线数据流——主线永远是 `SessionTarget`——但它是排障与状态同步的唯一来源。

| 钩子 | 签名 | 用途 |
| --- | --- | --- |
| `traffic` | `traffic(direction: 'in' \| 'out', message: unknown): void` | 每条进出报文；调试日志与协议抓包的入口。 |
| `account` | `account(account: AgentAccount): void` | 账号信息更新（套餐、来源等）。 |
| `signInEnds` | `signInEnds?(at: number): void` | 存储型订阅登录的最晚到期时间，来自回合结果。 |
| `modelProviders` | `modelProviders?(providers: ModelProvider[]): void` | 由 Harness 自行登录各服务商时（如 Pi）列出可选模型来源。 |
| `signInShown` | `signInShown?(method: string \| null): void` | 答复里展示的登录方法名（如按套餐命名），`null` 表示不展示。 |
| `authState` | `authState?(state: 'authenticated' \| 'unauthenticated' \| 'not_required' \| 'unknown'): void` | 认证状态变化；`readAuthStatus` 未实现时，UI 只能靠它被动刷新。 |
| `ignored` | `ignored(sessionId: string \| null, what: string): void` | **未使用消息追踪**：Harness 发来了 Kettu 不消费的东西，记下会话与内容摘要。 |
| `accountRefused` | `accountRefused?(): void` | 厂商把该账号迁移到别的 Harness，Harness 拒绝此账号。 |
| `isBusy` | `isBusy?(): boolean` | 当前账号是否有忙碌会话，使「另起 CLI 探针（如 `agy -p /skills`）」不安全。 |
| `log` | `log(level: 'info' \| 'warn' \| 'error', message: string, data?: Record<string, unknown>): void` | 结构化日志。 |

诊断输出的来源因此非常明确：`traffic` 回答「协议上到底发生了什么」，`ignored` 回答「我们漏掉了什么」，`log` 回答「驱动自己认为出了什么问题」，`raw`（`AgentInit.raw`）回答「Harness 自称有什么能力」。四者合起来足以定位绝大多数「能力声称支持但实际不工作」的问题。

还有一条与钩子并行的映射级观测：`MapperEffect` 中的 `{ kind: 'ignored'; variant; detail }` 让 mapper 在把协议事件翻译成 Kettu 语义时，也能记录无法映射的变体，而不必抛错中断回合。

**章节来源**
- [connection.ts:133-160](file://src/agent-host/connection.ts#L133-L160)
- [session-updates.ts:70-110](file://src/agent-host/session-updates.ts#L70-L110)

## 从 mapper 输出到线程补丁

`session-updates.ts` 是「协议事件 → Kettu 语义」的公共工具箱，所有 mapper 都产出同一种结构：

- **`MapperOutput`**：`patches: Patch[]`（线程增量）与 `effects: MapperEffect[]`（宿主需要执行的副作用）。
- **`Patch`**：`entry.add`、`entry.appendText`、`entry.appendOutput`、`entry.update`、`session.update`、`thread.reset`、`thread.truncate`。
- **`MapperEffect`**：`subagent`、`limit`、`limits-allowed`、`extra-usage`、`title`、`ignored`、`tool`（`started`/`ended`）、`background`、`backgroundRunning`、`scheduled`、`waitingBackground`、`interruptibleWait`、`suggestion`、`tasks`、`agentTurn`（`started`/`joined`/`ended`/`failed`）、`request`、`artifactWrite`、`contextRefresh`、`replayImage`。

### 增量更新

`applyPatches` 以「按需拷贝」实现增量：只有当某个 patch 真要写 `byId` 或 `order` 时才复制一次，未受影响的条目保持引用不变——这正是渲染层「按条目选择器只重渲染变化项」的基础。`entry.add` 若 id 已存在只替换不重复入列；`entry.appendText` 与 `entry.appendOutput` 只追加；`entry.update` 做浅合并，并在 `rawInput` 被显式更新时清掉 `rawInputDigest`。宿主自用的状态另有 `applyPatchInPlace`，避免 N 条重放退化为 O(N²)。

`thread.reset` 专门服务 `loadSession` 的历史重放：重放前清空，才开始灌入。

### 去重

去重发生在三个位置，都是「同一语义可能被协议重复表达」的对策：

1. **条目 id 稳定化**：`messageEntryId` 用 `m:<messageId>` 作为 id；若该 id 已被另一种 `kind` 占用（同一 message id 既用于思考又用于正文），退化为 `m:<messageId>#<kind>`，避免互相覆盖。
2. **标题去重**：`repeatsFirstMessage` 判断「标题只是首条用户消息的重复或截断」，`titleWithoutAhead`/`withoutAhead` 剥掉 Kettu 注入的 `<kettu-guide>`/`<kettu-memory>`/`<kettu-role>`/`<kettu-workspace>`/`<kettu-bot-context>`/`<kettu-bot-mention>` 前置块，`isPreambleSummaryTitle` 识别「模型把前置块总结成了标题」（如 `Kettu Memory Guide`）并丢弃，同时用「首条消息本身提到 kettu 则放行」避免误杀。
3. **工具副作用去重**：`toolEffects` 只在状态「由非活跃变为活跃」时发 `started`、由「未结束变为结束」时发 `ended`，因此同一工具的重放更新不会重复触发宿主副作用。

批量层面，宿主在发送给设备前会合并队列中的补丁（`coalescePatches`），慢设备拿到的是「从首个 seq 到当前 seq」的合并批，而不是逐条堆积。

### 工具条目与思考条目的收敛

`addEntry` 在新增条目之前先 `closeThoughts`：把仍在流式输出、且不是当前条目的思考条目收尾（`streaming: false` 并结算 `durationMs`）。这保证「工具开始或正文开始」时，前一段思考不会永远停留在「正在思考」。`MapperContext.scope` 里的 `thoughts`/`thoughtStarts` 保存首块到达时间，正是为了让交错的尾块也能算出正确时长。

### 子代理历史接续

子代理相关的能力在三处协同：

- **会话层入口**：`hasSubagent`（是否已登记/持久化）、`prepareSubagent`（重放前从本地持久化恢复到活跃内存并注册目标）、`ensureSubagentLoaded`（在父进程内按需加载）、`loadStandaloneSubagent`（独立临时进程单条回放）。
- **mapper 输出**：`{ kind: 'subagent', sessionId, title?, description?, canCancel?, state?, worktree?, swarmMember? }`——省略字段表示不变，`null` 表示清除，与子代理规范一致；`state` 区分 `running`/`requires_action`/`idle`（含 `stopReason`、`error`、`tokens`）/`unknown`/`cleared`。
- **历史接续**：`prepareSubagent` 的存在就是为了「增量更新接续既有历史位置且不重复回放旧消息」。若直接重放，子代理的旧消息会二次出现；因此顺序必须是「先恢复到活跃内存并注册目标 → 再让父进程推送增量」。

### 限额与用量

`mapRateLimits` 把协议限流事件映射为 `PlanLimit`，并处理三件事：窗口别名（`seven_day_overage_included` → `seven_day_fable`）、`utilization` 小数到百分比的取整、`resetsAt` 秒/毫秒的自动识别。`rateLimitEffects` 则保证副作用顺序：先发「额外用量结束」，再发各窗口，再发「恢复允许」，最后发「额外用量开始」——这样事件里刚报告的窗口不会被自己的「开始」覆盖掉。`coverWithExtraUsage` 把「计划整体拒绝但额外用量放行」表达为窗口上的 `extraUsage: true`。

**章节来源**
- [session-updates.ts:20-170](file://src/agent-host/session-updates.ts#L20-L170)
- [session-updates.ts:200-360](file://src/agent-host/session-updates.ts#L200-L360)
- [session-updates.ts:460-540](file://src/agent-host/session-updates.ts#L460-L540)
- [session-updates.ts:590-680](file://src/agent-host/session-updates.ts#L590-L680)
- [thread.ts:2388-2400](file://src/shared/thread.ts#L2388-L2400)
- [thread.ts:2734-2830](file://src/shared/thread.ts#L2734-L2830)
- [sessions.ts:3700-3830](file://src/agent-host/sessions.ts#L3700-L3830)
- [sessions.ts:8880-8900](file://src/agent-host/sessions.ts#L8880-L8900)

## folder 级连接复用与 acp-folders 双进程模型

有些 Harness 的**一个进程**会把「文件夹自己的配置」应用到它服务的**每个**会话，而开关只有「全部开/全部关」。Kettu 的解法不是按会话重启进程，而是跑两条连接：

- `held`：关闭文件夹配置的连接，常驻。
- `open`：不带该开关的连接，只在用户允许某文件夹的自身设置生效（`options.projectTrusted`）时才创建。

两者读写同一批存储会话，因此一个会话通过「重新 attach」就能在两者之间迁移。

```mermaid
graph TB
    Caller["会话层"]
    Wrapper["FolderConnections<br/>实现 AgentConnection"]
    Held["held 连接<br/>关闭文件夹配置"]
    Open["open 连接<br/>启用文件夹配置"]
    Store[("同一批存储会话")]
    ProcA["进程 A"]
    ProcB["进程 B"]

    Caller --> Wrapper
    Wrapper -->|"始终存在"| Held
    Wrapper -->|"按需创建"| Open
    Held --> ProcA
    Open --> ProcB
    ProcA --> Store
    ProcB --> Store
```

**图示来源**
- [folder-connections.ts:1-10](file://src/agent-host/folder-connections.ts#L1-L10)
- [folder-connections.ts:32-120](file://src/agent-host/folder-connections.ts#L32-L120)

### 委托规则：哪些走 held，哪些走具体会话所在连接

`FolderConnections` 的构造函数把可选成员的「存在性」在包装层复刻一遍：只有底层有该方法，包装层才暴露它。委托方向分两类：

| 类别 | 成员 | 去向 |
| --- | --- | --- |
| 进程级、与具体会话无关 | `readAuthStatus`、`answerQuestion`、`readLimits`、`request`、`initialize`、`authenticate`、`logout`、`listSessions`、`copySession`（以会话 id 决定） | `held` 或 `of(sessionId)` |
| 会话级 | `canRewind`、`rewindSession`、`stageRewind`、`unstageRewind`、`stopTask`、`cancelTaskPrompt`、`taskOutput`、`taskLog`、`sideQuestion`、`injectHistory`、`readContext`、`readContextEstimates` | `of(sessionId)` |

`of(sessionId)` 的判定顺序是：先查 `on` 映射（会话由哪条连接打开/加载），再问 `open` 的 `has?` 回调，最后用 `open.rootOf(id)` 处理「子代理 id 与父会话 id 不同」的情况；都不匹配则落到 `held`。

`attachOn` 保证**同一会话不会同时在两条连接里运行**：把会话交给一条连接时，若另一条也持有它，就先 `closeSession`（失败忽略）。

### 注册与关闭的细节

- `register` 会把目标**同时**注册到 `held` 与 `open`，因为「在第二条连接上恢复的会话会先注册」。
- `connectionFor` 懒创建 `open`：初始化失败则关闭它并抛出；成功则把已有目标全部补注册；`open.closed` 触发时关闭整个包装层（其会话随它结束）。
- `close()` 同时关闭 `open`（若有）与 `held`；`closed` 取 `held.closed`，`isClosed` 取 `held.isClosed`。
- `loadStandaloneSubagent` 在底层没有该能力时退化为 `loadSession`，这样包装层不必要求底层一定实现扩展方法。

### 与 acp-folders 的关系

`acp-folders` 是一个**协议标识**，不是另一套报文：它表示「用 ACP 驱动、但需要文件夹级双进程模型」。`DRIVERS` 表中 `acp-folders` 对应 `ACP_FOLDERS_DRIVER`，而该驱动用 `FolderConnections` 包裹 ACP 连接。catalog 中 `acp-folders` 的说明也点明「在用户允许文件夹自身设置生效之前，用它来跑」以及「谁负责写那些把配置关掉的文件」；`folder-holds.ts` 正是负责在被开关控制的进程里写这些文件，`driver.ts` 中的环境则负责「把文件夹自身配置关掉」。Gemini、Kilo、Qwen 等智能体在目录中以 `protocol: 'acp-folders'` 声明自己走这条路；`agents.ts` 中 `protocol === 'acp' || protocol === 'acp-folders'` 的分支说明两者共享 ACP 实现。

OpenCode 也复用同一套模型，但不是 `acp-folders`：`opencode/folders.ts` 定义 `OpenCodeFolders extends FolderConnections<OpenCodeConnection>`，通过继承覆写少量行为，接口仍是 `AgentConnection`。这正是「装饰器保持契约」的收益——会话层不需要知道背后是一条还是两条进程。

**章节来源**
- [folder-connections.ts:1-200](file://src/agent-host/folder-connections.ts#L1-L200)
- [folder-connections.ts:200-311](file://src/agent-host/folder-connections.ts#L200-L311)
- [drivers.ts:16-26](file://src/agent-host/drivers.ts#L16-L26)
- [acp/driver.ts:1-40](file://src/agent-host/acp/driver.ts#L1-L40)
- [opencode/folders.ts:1-20](file://src/agent-host/opencode/folders.ts#L1-L20)
- [catalog.ts:145-182](file://src/agent-host/catalog.ts#L145-L182)
- [folder-holds.ts:1-10](file://src/agent-host/folder-holds.ts#L1-L10)
- [driver.ts:105-115](file://src/agent-host/driver.ts#L105-L115)
- [agents.ts:4938-4945](file://src/agent-host/agents.ts#L4938-L4945)
- [agents/gemini.ts:8-14](file://src/agent-host/agents/gemini.ts#L8-L14)
- [agents/kilo.ts:7-13](file://src/agent-host/agents/kilo.ts#L7-L13)
- [agents/qwen.ts:9-15](file://src/agent-host/agents/qwen.ts#L9-L15)

## 典型调用序列

一次「提示 → 权限 → apply → 回合结束」的完整往返，涉及的接口只有 `prompt`、`requestPermission`、`apply` 与返回的 `PromptResult`。

```mermaid
sequenceDiagram
    participant Caller as "会话层"
    participant Conn as "AgentConnection"
    participant Driver as "协议驱动与 mapper"
    participant Target as "SessionTarget"
    participant Harness as "Harness 进程"

    Caller->>Conn: prompt(sessionId, promptBlocks(content), sent, options)
    Conn->>Driver: 按协议编码提示
    Driver->>Harness: 发送提示
    Harness-->>Driver: 工具调用与权限请求
    Driver->>Target: apply(权限相关的 patches 与 effects)
    Driver->>Target: requestPermission(request, signal)
    Target->>Target: hasPermissionPlugins 预检
    Target-->>Driver: PermissionAnswer
    Driver->>Harness: 答复（optionAnswer 收敛后）
    Harness-->>Driver: 流式文本与思考增量
    Driver->>Target: apply(entry.appendText 等增量补丁)
    Driver->>Target: apply(工具条目更新与 tool 副作用)
    Harness-->>Driver: 回合结束与用量
    Driver->>Target: apply(agentTurn ended 与限额 effects)
    Driver-->>Conn: PromptResult
    Conn-->>Caller: stopReason 与 tokens
    Note over Caller,Harness: 若卡片为 nonBlocking，回合可先结束，卡片留到作答或会话关闭
```

**图示来源**
- [connection.ts:769-790](file://src/agent-host/connection.ts#L769-L790)
- [connection.ts:77-131](file://src/agent-host/connection.ts#L77-L131)
- [sessions.ts:10405-10415](file://src/agent-host/sessions.ts#L10405-L10415)
- [sessions.ts:25525-25560](file://src/agent-host/sessions.ts#L25525-L25560)

连接自身的状态迁移则简单得多，但「`closed` 由任一方触发」这一条必须在图里明确：

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Initializing : "initialize(appVersion)"
    Initializing --> Ready : "AgentInit 返回"
    Initializing --> Closed : "signal 中止或握手失败"
    Ready --> Ready : "newSession / loadSession / prompt"
    Ready --> Closing : "close() 或 Harness 退出"
    Closing --> Closed : "closed 兑现"
    Closed --> [*]
    note right of Closed
        closed 在任一方向关闭时兑现
        isClosed 同步反映同一事实
    end note
```

**图示来源**
- [connection.ts:598-620](file://src/agent-host/connection.ts#L598-L620)

## 排障指南

### `closed` 与 `isClosed` 的竞态

**症状**：调用方检查 `isClosed === false` 后立刻 `prompt`，却收到 `AgentRequestError`（`kind: 'closed'`）。

**原因**：`isClosed` 只是同步快照，检查与使用之间 Harness 可能已退出；`closed` 是「任一方向关闭即 settle」，包括对端崩溃。

**处理**：把 `isClosed` 当提示而非锁；真正需要确定性的场景应 `await connection.closed` 或依赖 `AgentRequestError` 的 `kind`。`FolderConnections` 的写法可作参考：它用 `open && !open.isClosed` 做快速判断，但仍以 `close()` 与 `closed.then` 兜底。

**定位**：`ConnectionHooks.log` 的 `warn`/`error` 与 `traffic` 的最后几条报文。

### `nonBlocking` 权限卡在会话关闭时残留

**症状**：用户关闭会话后，权限卡仍显示，点击无反应或报错。

**原因**：`nonBlocking: true` 表示智能体不等待答复，卡片会一直留到「用户作答或会话关闭」。若关闭路径没有统一清理，卡片就成了孤儿。

**处理**：会话关闭应以 `'cancelled'` 收敛所有未决请求（宿主内部对非常驻会话即用 `requestPermission: () => Promise.resolve('cancelled')` 的静默目标）；自定义目标在收到中止信号后必须让 `requestPermission` 以 `signal.reason` 拒绝，而不是悬挂。

**定位**：检查 `requestPermission` 是否遵守 `signal`；检查关闭路径是否遍历了未决卡片。

### `forkSession` 在无 `forkAtMessage` 的 Harness 上降级

**症状**：从某条消息分叉后，新会话包含了分叉点之后的内容。

**原因**：`forkSession(..., point)` 的 `point` 只在 `capabilities.forkAtMessage` 为真时被采纳（注释明确说「只有部分适配器接受，ACP 之外」）。能力为假时，`point` 被忽略，等价于「从会话末尾分叉」。

**处理**：UI 应依据 `forkAtMessage` 决定是否展示「从这条消息分叉」；不支持时改为「新会话 + 注入历史」或直接禁用该入口，而不是静默给出错误结果。

**定位**：`initialize` 返回的 `AgentInit.capabilities.forkAtMessage`，以及 `raw` 中 Harness 的原始声明。

### 图片提示缺少 `data` 被降级为文本

**症状**：用户发的截图在模型侧「变成了一个 MIME 类型字符串」。

**原因**：`promptBlocks` 对 `image` 引用要求 `'data' in ref`；缺失时降级为 `{ type: 'text', text: ref.mimeType }`。正常路径由宿主读存储字节并编码 base64，所以出现该症状意味着「引用存在但字节没取到」——例如附件尚未落盘、存储读取失败，或调用方绕过了宿主的发送前处理。

**处理**：在发送前确保图片字节可读；若确实无法读取，应在 UI 上明确「图片未发送」，而不是让模型收到一个 `image/png` 字面量。

**定位**：`promptBlocks` 的 `image` 分支是唯一的降级点；结合 `log` 查看是否为存储读取失败。

### `readAuthStatus` 未实现时 UI 状态不刷新

**症状**：用户在外部完成登录后，Kettu 的登录态仍是旧的。

**原因**：`readAuthStatus` 是可选方法；缺失时宿主无法主动拉取状态，只能等待 `ConnectionHooks.authState` 被动推送。若 Harness 只在特定时机（如回合结果）推送，UI 就会滞后。

**处理**：驱动应在 `initialize`、`authenticate` 完成后、以及收到认证相关协议事件时都调用 `authState`；UI 侧在「用户点了已登录」等场景应提供手动刷新入口。反之，若 `readAuthStatus` 存在但 `capabilities.authStatus` 为假，说明该方法对当前 Harness 版本无效。

**定位**：`capabilities.authStatus` 与 `ConnectionHooks.authState` 的调用时机。

### 其它可预期的错误

| 错误 | 触发条件 | 处理建议 |
| --- | --- | --- |
| `AgentRequestError`（`auth_required`） | Harness 需要重新登录 | 跳到登录流程，勿重试同一请求 |
| `AgentRequestError`（`closed`） | 连接已关闭 | 重新建立连接并 `register` |
| `RewindPointMissingError` | 回退点不在 Harness 历史中（回合失败未记录、或历史被外部改动） | 提示用户该点不可回退，或退化为「从末尾继续」 |
| `SideQuestionUnsupported` | 该版本没有旁问能力 | 隐藏旁问入口，或改为普通提示 |
| `thread.truncate` 抛 `UnknownEntryError`（非 partial 状态） | 切点条目不在当前分片 | 先拉取包含该条目的分片再重放 |

**章节来源**
- [connection.ts:27-72](file://src/agent-host/connection.ts#L27-L72)
- [connection.ts:302-340](file://src/agent-host/connection.ts#L302-L340)
- [connection.ts:360-395](file://src/agent-host/connection.ts#L360-L395)
- [connection.ts:430-470](file://src/agent-host/connection.ts#L430-L470)
- [folder-connections.ts:120-150](file://src/agent-host/folder-connections.ts#L120-L150)
- [sessions.ts:17605-17630](file://src/agent-host/sessions.ts#L17605-L17630)
- [thread.ts:2760-2810](file://src/shared/thread.ts#L2760-L2810)

## 结论

`AgentConnection` 之所以能让会话层「只依赖一个接口服务九种协议」，靠的不是把所有协议强行同构，而是三条克制的设计：

1. **数据面只有 Kettu 类型**：提示是 `PromptBlock[]`，更新是 `MapperOutput`，权限是 `PermissionRequest`/`PermissionAnswer`，消费方永远面向语义而非报文。
2. **能力面显式协商**：`AgentInit.capabilities` 表达「有没有」，可选成员 `?` 表达「这一版有没有」，每个缺失都有定义好的等价路径，因此协议差异不会泄漏成会话层里的 `if (protocol === ...)`。
3. **写入口唯一**：`SessionTarget.apply` 是补丁落到条目的唯一通道，`requestPermission` 是权限交互的唯一通道；`FolderConnections` 证明即便底层变成双进程，这个契约也不必变。

在此基础上，`session-updates.ts` 提供了跨协议复用的增量、去重与子代理接续规则，`ConnectionHooks` 提供了诊断与「未使用消息」的可观测性。掌握这两条主线与一个写入口，就掌握了整个 Agent Host 的连接契约。

**免责声明**：本文档描述的是软件架构与实现契约，不构成任何投资建议。涉及 A 股相关功能（股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等）时，其输出均为本地 JSON/Markdown 文件，不存在远端服务，亦不构成投资建议。