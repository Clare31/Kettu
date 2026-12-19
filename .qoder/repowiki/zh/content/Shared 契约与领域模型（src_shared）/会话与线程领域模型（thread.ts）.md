# 会话与线程领域模型（thread.ts）

<cite>
**本文引用的文件**
- [thread.ts](file://src/shared/thread.ts)
- [thread.test.ts](file://src/shared/thread.test.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [agents.ts](file://src/shared/agents.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [platform.ts](file://src/shared/platform.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [model-requests.ts](file://src/shared/model-requests.ts)
- [prompt-cache.ts](file://src/shared/prompt-cache.ts)
- [providers.ts](file://src/shared/providers.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [turn-phase.ts](file://src/shared/turn-phase.ts)
- [auto-compact.ts](file://src/shared/auto-compact.ts)
- [browser.ts](file://src/shared/browser.ts)
- [control.ts](file://src/shared/control.ts)
- [file-access.ts](file://src/shared/file-access.ts)
- [context.ts](file://src/shared/context.ts)
- [output-speed.ts](file://src/shared/output-speed.ts)
- [memory.ts](file://src/shared/memory.ts)
- [routines.ts](file://src/shared/routines.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [genui.ts](file://src/shared/genui.ts)
- [decision.ts](file://src/shared/decision.ts)
- [swarm.ts](file://src/shared/swarm.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [session-tools.ts](file://src/agent-host/session-tools.ts)
- [host.ts](file://src/agent-host/host.ts)
- [threads/model.ts](file://src/agent-host/threads/model.ts)
- [entries.ts](file://src/agent-host/artifacts/entries.ts)
- [model.ts](file://src/agent-host/workflow/model.ts)
- [library.ts](file://src/agent-host/workflow/library.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [entry.tsx](file://src/renderer/src/features/session/entries/entry.tsx)
- [stock-history-access-entry.tsx](file://src/renderer/src/features/session/entries/stock-history-access-entry.tsx)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构与文件定位](#项目结构与文件定位)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [会话层](#会话层)
   - [线程条目](#线程条目)
   - [增量补丁与线程状态](#增量补丁与线程状态)
   - [校验与不变量](#校验与不变量)
   - [会话状态流转](#会话状态流转)
   - [与周边契约的关系](#与周边契约的关系)
   - [完整示例：新增一种线程条目类型](#完整示例新增一种线程条目类型)
   - [大文件导航策略](#大文件导航策略)
   - [常见问题](#常见问题)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排障指南](#排障指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言

`src/shared/thread.ts` 是 Kettu 自己的**会话与线程领域模型**，由 Agent 宿主（agent-host）与渲染层（renderer）共同使用，总长约 4365 行。它回答三个问题：

- 一个会话当前是什么状态、属于哪个项目、用哪个模型、耗用了多少上下文与费用。
- 线程里出现了什么（用户消息、Agent 回复、推理、工具调用、审批卡、计划、记忆写入、Bot 卡片、GenUI、Decision、历史股票会话读取授权等）。
- 线程如何增量变化（补丁、快照、分页、修订序号），以及如何安全地接受来自 Agent 或磁盘的不可信 JSON。

文件顶部有一条必须强调的边界声明：**本文件从不 import ACP 类型；只有 `src/agent-host/acp/` 下的协议映射层可以 import ACP 类型**。这意味着 ACP 的会话、消息、工具调用等原始结构必须先被映射成 Kettu 自己的类型，才能进入线程模型：

> 该声明位于文件第 1–2 行。

这样做的直接收益是：ACP 协议升级、字段改名或不同 harness 的差异，不会渗透到渲染层；渲染层只面对一组稳定的、带判别字段 `kind` 的领域对象。所有会话、线程、补丁、快照都保存在本地（工作区根目录或用户数据目录中的本地文件与本地 SQLite 线程库），不存在远端线程服务。

线程模型同时也是**历史数据的读取契约**。线程条目里的 Agent 身份（如接管记录、Bot 派发与回执、任务交付、Routine 卡片、跨机委派等）按 `isStoredAgentId` 校验，因此旧线程即使引用已停用 Harness 的 Agent，也能正常载入历史。该兼容只针对**读取既有记录**，并不意味着这些 Agent 仍可被选择、新建或运行。

**章节来源**
- [thread.ts:1-2](file://src/shared/thread.ts#L1-L2)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

## 项目结构与文件定位

`thread.ts` 位于 `src/shared/`，是共享层的“枢纽契约”。它的上下游关系如下：

| 层次 | 目录 | 与 `thread.ts` 的关系 |
| --- | --- | --- |
| 协议映射层 | `src/agent-host/acp/` | 唯一允许 import ACP 类型的位置；把 ACP 事件映射为 Kettu 补丁与条目 |
| Agent 宿主 | `src/agent-host/` | 编排会话、生成 `Patch`/`PatchBatch`、维护宿主侧 `ThreadState`、写入本地线程库、发起 `stock_history_access` 授权等待 |
| 渲染层 | `src/renderer/` | 消费 `SessionView`/`ThreadEntry`，按 `kind` 渲染气泡、卡片、事件行与分隔线 |
| 共享契约 | `src/shared/` | `turn-usage`、`prompt-cache`、`context`、`memory`、`genui`、`decision`、`bots`、`routines`、`workflow`、`control`、`file-access`、`ashare-stocks` 等 |
| 本地存储 | 本地 SQLite 线程库与 Blob 存储 | 分页返回 `SessionSnapshot`/`OlderPage`，按 SHA-256 读取图片等 Blob |

```mermaid
graph TB
    subgraph "渲染层 renderer"
        R1["线程视图"]
        R2["会话视图"]
    end
    subgraph "共享领域模型 src/shared"
        T["thread.ts<br/>会话与线程模型"]
        C["周边契约<br/>turn-usage / prompt-cache / context / memory / genui / bots / routines / workflow / ashare-stocks"]
    end
    subgraph "Agent 宿主 src/agent-host"
        H["会话编排与补丁生成<br/>stock_history_access 授权等待"]
        M["ACP 映射层<br/>唯一 import ACP 类型的位置"]
    end
    subgraph "本地存储"
        S["本地 SQLite 线程库<br/>分页读取"]
        B["Blob 存储<br/>按 SHA-256 读取"]
    end
    R1 --> T
    R2 --> T
    H --> T
    M --> H
    T --> C
    H --> S
    S --> T
    R1 --> B
```

**图表来源**
- [thread.ts:1-4](file://src/shared/thread.ts#L1-L4)
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:2386-2417](file://src/shared/thread.ts#L2386-L2417)

### 设计原则

1. **领域隔离**：线程模型不感知 ACP；协议映射是唯一转换点。
2. **判别联合**：`ThreadEntry` 以 `kind` 判别；每种条目只携带自己需要的字段。
3. **规范化状态**：`ThreadState` 用 `order` + `byId` 存放线程，单个条目变化不影响其他条目对象。
4. **增量补丁**：`Patch` 描述“追加、修改、截断、重置”，避免整线程重传。
5. **防御式解析**：所有来自 Agent 或磁盘的 JSON 都经过 `is*` 守卫或 `parse*` 清洗函数。
6. **重放锚点**：Kettu 自己添加的条目普遍带 `after`，用于会话重放后把卡片放回原位。
7. **向后兼容**：大量可选字段与“旧数据缺省视为某值”的规则，保证旧快照仍可渲染；持久化条目的 Agent 身份用 `isStoredAgentId` 而不是 `isAgentId` 校验，使引用已停用 Harness 的旧线程仍可读取。
8. **只读兼容**：历史记录可载入不等于能力仍存在；新会话、新任务与新步骤选择仍按当前 Agent 校验。
9. **本地授权记录**：Kettu 自己发起的访问授权（如 `surface_access`、`stock_history_access`）是带 `after` 的宿主条目，不是工具调用结果；其中仅供用户本地选择的敏感列表（如历史会话候选）不会发给模型。

**章节来源**
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:2386-2417](file://src/shared/thread.ts#L2386-L2417)
- [thread.ts:2508-2537](file://src/shared/thread.ts#L2508-L2537)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

## 核心组件

| 组件 | 位置 | 职责 |
| --- | --- | --- |
| `SessionView` | 第 147–228 行 | 一个会话的完整可渲染视图：状态、模型、项目、用量、队列、后台任务、侧聊、中断等 |
| `SessionStatus` | 第 131–139 行 | 会话所处阶段：启动、待登录、就绪、运行、等待授权、失败、关闭 |
| `ThreadEntry` | 第 1004–1128 行 | 线程条目的判别联合，覆盖对话、工具、审批、卡片、Bot、GenUI、Decision、历史会话读取授权等 |
| `StockHistoryAccessEntry` 及配套类型 | 第 1400–1490 行 | 股票研究会话中“Agent 请求读取历史股票会话”的本地授权记录、查询与候选结构、答案与撤销原因 |
| `EntryChanges` / `Patch` / `PatchBatch` | 第 2386–2403 行 | 增量变更的字段集合、单条补丁、带 `seq` 的补丁批 |
| `SessionSnapshot` / `OlderPage` | 第 2408–2423 行 | 冷启动与分页读取的契约 |
| `ThreadState` | 第 2508–2512 行 | 渲染/宿主内部使用的规范化线程状态 |
| `applyPatches` / `applyPatchInPlace` | 第 2734–2876 行 | 按顺序应用补丁；前者结构共享，后者供宿主独占状态原地应用 |
| `coalescePatches` | 第 4034–4115 行 | 发送前合并可等价的相邻补丁 |
| `isThreadEntry` 及各 `is*` 守卫 | 第 3053–4100 行 | 对不可信 JSON 做运行时校验；条目内持久化 Agent 身份用 `isStoredAgentId`，`stock_history_access` 有独立分支与辅助守卫 |
| `isStoredAgentId` / `isAgentId` | `agents.ts` 第 164–195 行 | 持久化身份与当前身份的双口径校验；前者允许读取已停用 Harness 的旧记录，后者用于新请求 |

**章节来源**
- [thread.ts:131-228](file://src/shared/thread.ts#L131-L228)
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:1400-1490](file://src/shared/thread.ts#L1400-L1490)
- [thread.ts:2386-2423](file://src/shared/thread.ts#L2386-L2423)
- [thread.ts:2508-2537](file://src/shared/thread.ts#L2508-L2537)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

## 架构总览

线程模型处在“协议事件 → 领域补丁 → 渲染状态”的中轴：

```mermaid
graph LR
    ACP["ACP 事件"] --> MAP["src/agent-host/acp 映射层"]
    MAP --> PATCH["Kettu Patch"]
    PATCH --> BATCH["PatchBatch<br/>sessionId + seq"]
    BATCH --> APPLY["applyPatches"]
    APPLY --> STATE["ThreadState"]
    STATE --> RENDER["渲染层按 kind 分发"]
    STORE["本地线程库"] --> SNAP["SessionSnapshot / OlderPage"]
    SNAP --> STATE
    STATE --> STORE
```

**图表来源**
- [thread.ts:1-2](file://src/shared/thread.ts#L1-L2)
- [thread.ts:2386-2417](file://src/shared/thread.ts#L2386-L2417)
- [thread.ts:2734-2876](file://src/shared/thread.ts#L2734-L2876)

一次典型流程：

1. 协议映射层把 ACP 的 `session/update` 等事件转换为 `entry.add`、`entry.appendText`、`entry.update`、`entry.appendOutput` 或 `session.update`。
2. 宿主按会话聚合为 `PatchBatch`，携带单调 `seq`；慢设备收到的批次可能用 `from` 标记“合并了从 `from` 到 `seq` 的多个批次”。
3. 渲染层按 `seq` 顺序调用 `applyPatches`，得到新的 `ThreadState`；未变化的条目对象被共享，逐条目选择器因此不会被无关补丁触发。
4. 冷启动、会话重放或发现序号缺口时，改用 `SessionSnapshot` 重建状态；`thread.reset` 用于 `session/load` 重放前的清空。
5. 更早的页通过 `OlderPage` 与 `older` 游标读取，再用 `prependEntries` 前插，且自动跳过已存在的 id。
6. 本地线程库负责分页与压缩（例如 gzip）；`thread.ts` 只定义分页游标、条目结构与传输摘要，不包含压缩实现。

宿主自己发起的授权卡（如 `surface_access`、`stock_history_access`）也走同一套补丁通道：先 `entry.add` 插入一张等待中的卡片，用户回答后再 `entry.update` 写入 `decision`，撤销时再 `entry.update` 写入 `revoked` 与 `revokedReason`。

**章节来源**
- [thread.ts:2386-2423](file://src/shared/thread.ts#L2386-L2423)
- [thread.ts:2716-2876](file://src/shared/thread.ts#L2716-L2876)
- [sessions.ts:5385-5462](file://src/agent-host/sessions.ts#L5385-L5462)

## 详细组件分析

### 会话层

#### `SessionView` 全貌

`SessionView` 是一个“会话当前长什么样”的完整快照，而不是持久化实体本身。字段可分为六组：

| 组别 | 字段 | 说明 |
| --- | --- | --- |
| 身份 | `id`、`agentId`、`projectPath`、`acpSessionId`、`parentId`、`origin` | `id` 是 Kettu 自己的 id；ACP 的会话 id 只在单个 Agent 内唯一，因此另存为 `acpSessionId`。`projectPath` 是规范化的绝对路径。`origin` 取 `user`、`subagent`、`routine`、`task`、`bot_main`、`bot_work` |
| 状态 | `status`、`error`、`interrupted`、`heldOutside` | `error` 为 `{ message, detail? }`；`interrupted` 是“运行中的回合被更新、重启或崩溃打断”的持久化标记；`heldOutside` 表示外部程序（如终端）持有该会话 |
| 呈现 | `title`、`config`、`commands`、`provider`、`nextModel` | 标题可为空；`config` 是模型/模式等配置项；`commands` 是斜杠命令；`provider` 表示第三方模型服务商覆盖；`nextModel` 是待生效的模型切换 |
| 用量 | `usage`、`turnStartedAt`、`turnStartUsed`、`lastRequest`、`turnCache`、`cacheDrop`、`speed`、`context` | 见下文“用量与成本” |
| 队列 | `queue`、`queuePaused` | `queue` 是等待当前回合结束的提示，最旧在前；`queuePaused` 在 Stop、回合失败或重启后为真，直到用户恢复 |
| 运行环境 | `background`、`waitingBackground`、`mcpChanged`、`extensionUi`、`sideChat`、`rewound`、`noRewind`、`suggestion`、`swarm`、`subagent`、`routine`、`bot` | 多为临时（Ephemeral）字段；`subagent`、`routine`、`bot` 分别标识子代理、Routine 来源与 Bot 归属 |

**章节来源**
- [thread.ts:131-228](file://src/shared/thread.ts#L131-L228)

#### 会话状态

| 状态 | 含义 |
| --- | --- |
| `starting` | Agent 正在启动，或 `session/new`、`load`、`resume` 正在途中 |
| `auth_required` | 需要用户登录或授权 |
| `ready` | 空闲、可接收新提示 |
| `running` | 一个提示回合正在执行 |
| `awaiting_permission` | 仍在运行，但至少有一个未回答的权限请求 |
| `failed` | 无法启动或恢复，需要用户处理 |
| `closed` | 会话已关闭 |

**章节来源**
- [thread.ts:131-139](file://src/shared/thread.ts#L131-L139)

#### 模型、项目与工作区

- **模型**：`config` 中 `category` 为 `model`、`model_config`、`thought_level` 的选项描述当前模型与推理强度；`provider`（`SessionProviderView`：`providerId`、`model`、`protocol`）表示第三方模型服务商覆盖，缺省或 `null` 表示走默认透传/官方账号；`nextModel` 是已预约、尚未生效的切换；`lastRequest` 提供真实缓存命中率与用量细节；`speed` 表示模型输出速度。
- **项目与工作区**：`projectPath` 是规范绝对路径；`origin` 区分用户会话、子代理、Routine、任务、Bot 主会话与 Bot 工作会话；`parentId` 指向父会话；`routine` 是 `RoutineRef`；`bot` 是 `BotSessionRef`。
- **标题**：`title` 可为空，由渲染层显示占位标题。

**章节来源**
- [thread.ts:141-228](file://src/shared/thread.ts#L141-L228)

#### 用量与成本来源

| 类型 | 关键字段 | 说明 |
| --- | --- | --- |
| `SessionUsage` | `used`、`size`、`cost`、`tokens`、`cache`、`pending` | `used` 是当前上下文窗口已用 token；`size` 是窗口大小；`tokens` 是会话累计；`cache` 是主线程提示缓存；`pending` 表示刚压缩完、等待下一次请求刷新计数 |
| `SessionUsageCost` | `amount`、`currency`、`source`、`partial` | `source` 为 `reported` 时是协议层实报；为 `estimated` 时是按各轮 `turn_end.usage.costUsd` 估算兜底；`partial` 仅在估算且存在无定价轮次或模型时为真 |
| `SessionUsageCostSource` | `reported` / `estimated` | 缺 `source` 的旧数据或旧服务端响应按实报兼容 |
| `TokenTotals` | `total`、`input`、`output`、`thought`、`cacheRead`、`cacheWrite` | `input` 表示既未读缓存也未写缓存的输入；缓存读写单独计数 |
| `PromptCache` | `lastRequestAt`、`ttl` | `ttl` 在 Agent 自身转录提供时才有 |
| `turnCache` | `TurnCacheTotals` | 当前或最近一回合累计的提示缓存总量 |
| `cacheDrop` | `PromptCacheDrop` | 最近完成回合后测得的缓存命中下降；下一回合开始或无下降时为 `null` |
| `turnStartUsed` | 数字 | 运行中回合开始时 `usage.used` 的值，用于计算本回合新增量 |

**关于限流状态**：`thread.ts` 没有定义独立的“速率限制”结构。与限额相关的可见状态由 `notice` 的 `cause`（如 `out_of_credit`）、`SessionUsage.used/size`、`usage.pending`、`queuePaused` 以及失败卡的重试语义共同表达；更细的限额策略不在本文件内。

**章节来源**
- [thread.ts:856-903](file://src/shared/thread.ts#L856-L903)
- [thread.ts:389-428](file://src/shared/thread.ts#L389-L428)

#### 配置项、命令与斜杠命令

- `ConfigOption` 有 `category`（`mode`、`model`、`model_config`、`thought_level`、`other`）、`type`（`select`/`boolean`）、`value`、`choices`、`idleOnly`、`defaultValue`、`indicator`、`pending`。`pending` 为 `PendingConfig`：目标值，以及等待 `turn`、`background` 或 `restarting`。
- `SlashCommand` 有 `name`、`description`、`inputHint`、`kind`（`command` 或可叠加的 `skill`）、`source`（插件、用户目录或 Kettu 自带）。`CommandRun` 记录 Kettu 展开后实际发给 Agent 的文本。

**章节来源**
- [thread.ts:904-1005](file://src/shared/thread.ts#L904-L1005)

#### 临时字段与恢复字段

- `interrupted`：`SessionInterrupted` 记录中断时间、原因（`update`、`restart`、`crash`）、中断时是否在等用户（`waitingForUser`）、是否在等后台任务（`waitingBackground`）以及更新前版本（`fromVersion`）。它是持久化标记，用户恢复、发送新提示、忽略或归档后清除。
- `background`：`BackgroundTaskView` 列表，含 `kind`（`shell`、`monitor`、`workflow`、`other`）、状态、起止时间、摘要、可选 `entryId`、`stopCapability`、`outputReadable`、`schedule`。`backgroundTaskStopCapability` 与 `backgroundTaskOutputReadable` 为旧快照提供回退推断。
- `waitingBackground`：Agent 已结束回复，但因后台命令、定时器或子代理仍在等待，提示通道保持打开。
- `sideChat`：`SideChatView` 带 `route`（`claude`、`codex`、`fork`、`hidden`、`none`）、`answerAgent` 与 `entries`；条目里记录问题、引用、回答、步骤、看到的内容（`SideChatSaw`）。子代理会话没有侧聊。
- `extensionUi`：原生扩展发布的状态行与文本组件（`statuses`、`widgets`，位置 `aboveEditor`/`belowEditor`）。
- `rewound`：从某条消息编辑后暂时搁置的回合数；`noRewind` 表示该 Agent 的旧格式线程不支持切断。
- `swarm`：Swarm 协同全量快照；非 Swarm 会话缺省或 `null`。

**章节来源**
- [thread.ts:229-386](file://src/shared/thread.ts#L229-L386)
- [thread.ts:267-325](file://src/shared/thread.ts#L267-L325)

### 线程条目

#### 判别联合的注册方式

`ThreadEntry` 在第 1004 行开始定义，是一个大型判别联合：每条都有 `kind` 与 `id`，其余字段随 `kind` 变化。它还引用了多个具名条目接口，例如 `TakeoverEntry`、`GitEntry`、`ArtifactEntry`、`BrowserOriginEntry`、`ControlAskEntry`、`ControlNoteEntry`、`SurfaceAccessEntry`、`StockHistoryAccessEntry`、`FileAccessEntry`、`ProjectMcpEntry`、`ProjectHooksEntry`、`ProblemReportEntry`、`MemoryWriteEntry`、`SettingsChangeEntry`、`RoutineChangeEntry`、`McpChangeEntry`、`BotChangeEntry`、`BotTargetAccessEntry`、`BotDispatchEntry`、`BotWorkRequestEntry`、`BotHandoffEntry`、`BotChannelReplyEntry`、`BotReceiptEntry`、`BotNoticeEntry`、`BotEventEntry`、`BotDeliveryEntry`、`TaskDeliveryEntry`、`PluginDenialEntry`、`RemoteDelegationEntry`、`GenUiEntry`、`DecisionEntry`。

`StockHistoryAccessEntry` 与 `SurfaceAccessEntry` 并列出现在联合中，注释写明它是“Kettu 自己的、Agent 请求读取历史股票会话的记录”：

**章节来源**
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:1106](file://src/shared/thread.ts#L1106)

#### 条目分类总表

| 类别 | `kind` | 关键字段 | 渲染位置 |
| --- | --- | --- | --- |
| 用户消息 | `user` | `content: UserContent[]`、`at?`、`steered?`、`from?`、`device?`、`channel?`、`approval?`、`kettu?`、`agentRef?`、`attached?`、`shown?` | 用户气泡；`approval` 由卡片代展，不画气泡；`kettu` 画成 Kettu 自己的事件行 |
| 跨会话来信 | `session_message` | `senderId`、`content` | 会话气泡或来源行 |
| Agent 文本 | `agent` | `markdown`、`attachments: ContentRef[]`、`streaming`、`at?` | Agent 回复气泡，流式增长 |
| 推理 | `thought` | `markdown`、`streaming`、`durationMs?` | 可折叠推理块 |
| 工具调用与结果 | `tool` | `title`、`toolKind`、`status`、`content: ToolContent[]`、`locations`、`permission`、`permissionResult`、`rawInput?`、`description?`、`label?`、`question?`、`planVersion?`、`elicitation?`、`structured?`、`undone?` | 工具卡；命令输出、Diff、附件引用都在卡内 |
| 审批/权限请求 | `tool` 的 `permission` 与 `permissionResult` | `options`、`questions?`、`plan?`、`elicitation?`、`risky?`、`risk?`、`reason?` | 工具卡上的审批区；回答后可折叠为结果行 |
| 问题卡片 | `tool` 的 `question` / `questions` | `PendingQuestion`：`header`、`question`、`multiSelect`、`options`、`allowsText`、`secret` | 问答卡；`permissionResult.questions` 保留每题结果 |
| 计划 | `plan` | `items: PlanItem[]`（`content`、`priority`、`status`、`sessionIds?`） | 计划卡；最新计划也可能在顶栏展示（快照单独携带 `plan`） |
| 压缩 | `compaction` | `status`（`in_progress`、`completed`、`failed`、`cancelled`）、`summary` | 压缩进度/摘要卡 |
| 回合结束 | `turn_end` | `stopReason`、`durationMs`、`after?`、`used?`、`usage?` | 回合底部分隔与用量行 |
| 通知与错误 | `notice` | `severity`、`title`、`description?`、`cause?`、`model?`、`after?`、`configWarning?` | 提示卡；失败卡可带重试/报告问题 |
| 接管 | `takeover` | `agentId`（`isStoredAgentId`）、`turns`、`omitted`、`carried`、`summarize?`、`after` | 接管分隔/事件行 |
| 仓库事件 | `git` | `event`（`commit`、`push`、`branch`、`pull_request`）及对应字段 | 仓库事件行 |
| 产物写入 | `artifact` | `artifactId`、`title`、`action`、`version`、`writes`、`after` | 产物写入行 |
| 站点授权 | `browser_origin` | `requestId`、`origin`、`decision`、`device?`、`after` | 新站点请求卡 |
| 人工步骤 | `control_ask` | `surface`、`step`、`target`、`reason`、`outcome`、`device?`、`after` | 需要人工操作的步骤卡 |
| 控制权交还 | `control_note` | `surface`、`event`（`handed_back`/`used`）、`durationMs`/`name`、`after` | 事件行 |
| 终端/浏览器访问 | `surface_access` | `surface`、`targetId`、`targetName`、`readOnly?`、`passwords?`、`rename?`、`decision`、`expiresAt?`、`revoked?`、`after` | 访问授权卡 |
| 历史会话读取授权 | `stock_history_access` | `query`（`stock`/`tradeDate`/`phase`/`sessionId`/`reason` 可选）、`candidates`、`selectedSessionId?`、`decision`、`revoked?`、`revokedReason?`、`expiresAt?`、`after` | 股票研究会话内的历史会话读取授权卡；`candidates` 只在本地渲染供用户选择 |
| 文件访问 | `file_access` | `source`、`requestId`、`paths`、`access`、`reason`、`hasDirectory`、`outcome`、`copied?`、`reopened?`、`dismissed?`、`after` | macOS 文件访问卡或回退提示卡 |
| 文件夹 MCP | `project_mcp` | `servers`、`items?`、`files?`、`selfRun?`、`notice?`、`decision`、`after` | 文件夹配置授权卡 |
| 文件夹 Hooks | `project_hooks` | `hooks`、`decision`、`after` | 文件夹 Hooks 授权卡 |
| 问题报告 | `problem_report` | `title`、`details`、`error`、`at`、`outcome`、`after` | 问题报告确认卡 |
| 任务交付 | `task_delivery` | `taskId`、`title`、`status`、`steps`、`durationMs`、`deliverables`、`written`（`agentId` 用 `isStoredAgentId`）、`publishAsked?`、`after` | 任务交付卡 |
| 远机委派 | `remote_delegation` | `delegationId`、`phase`、目标主机/会话/Agent 字段（`targetAgentId` 用 `isStoredAgentId`）、`outcome?`、`summary?`、`error?`、`at`、`after` | 委派开始/结果记录行 |
| 设置变更 | `settings_change` | `items: SettingChangeItem[]`、`asked`、`expiresAt`、`outcome`、`device?`、`after` | 设置变更确认卡或结果行 |
| Routine 变更 | `routine_change` | `action`、`routineId`、`routine: RoutineCardFields`（`agentId` 用 `isStoredAgentId`）、`before`、`sessions`、`expiresAt`、`outcome`、`after` | Routine 确认卡 |
| MCP 变更 | `mcp_change` | `action`、`server?`、`items`、`restore?`、`expiresAt`、`outcome`、`after`；`server.agents` 用 `isStoredAgentId` 校验 | MCP 添加/切换卡 |
| 插件拒绝 | `plugin_denial` | `pluginId`、`plugin`、`request`、`reason`、`after` | 插件拒绝事件行 |
| 记忆写入 | `memory` | `layer`、`action`、`memoryId`、`title`、`status`、`undo`、`draft`、`device?`、`after` | 记忆写入卡/步骤卡 |
| GenUI | `genui` | `format`、`mode`、`title`、`interaction`、`status`、`spec?`、`html?`、`height?`、`state`、`submission?`、`fallbackMarkdown?`、`after` | 会话内交互卡 |
| Decision | `decision` | `format`、`version`、`title`、`context`、`options`、`compare`、`blocking`、`status`、`answer`、`history?`、`fallbackMarkdown`、`fallbackImages?`、`at`、`after` | 选项对比卡，支持版本历史 |
| Bot 变更 | `bot_change` | `action`、`botId`、`bot: BotCardFields`、`before`、`sessions`、`proposer?`、`expiresAt`、`outcome`、`after` | Bot 创建/修改/删除确认卡 |
| Bot 目标授权 | `bot_target_access` | `botId`、`botName`、`botHandle`、`hostId`、`hostName`、`platform`、`online`、`requestedProjectPath`、`availableProjects`、`existingProjects`、`level?`、`expiresAt`、`outcome` | Bot 即时授权卡 |
| Bot 派发 | `bot_dispatch` | `requestId`、`botId`、`title`、目标主机/项目、`agentId`（`isStoredAgentId`）、`model`、`branch`、`scope`、`sessionId`、`status`、`summary`、`error` | Bot 主会话中的派发状态卡 |
| Bot 工作请求 | `bot_work_request` | `workSessionId`、`workSessionTitle`、`workAgentId`（`isStoredAgentId`）、`toolTitle`、`toolKind`、`locations`、`permission`、`permissionResult`、`reason?` | Bot 主会话中的升级审批/问题卡 |
| Bot 交接 | `bot_handoff` | `botId`、`botName`、`botHandle`、`botSessionId`、`prompt`、`status`、`summary`、`dispatches?`、`fromBot?`、`title?`、`endedAt?` | 普通会话中的 @Bot 交接行 |
| Bot 渠道回复 | `bot_channel_reply` | `botId`、`replyId`、`channelKey`、`channelTitle`、`chatTitle`、`sendAs`、`ask`、`body`、`state`、`report?`、`by?`、`tookMs?`、`edited?`、`error?` | Bot 渠道会话中的回复卡/行 |
| Bot 回执 | `bot_receipt` | `botId`、`jobs: BotReceiptJob[]`（每个 job 的 `agentId` 用 `isStoredAgentId`） | Bot 主会话中的任务回执表 |
| Bot 外部通知 | `bot_notice` | `botId`、`requestId`、`sourceKind`、`sourceLabel`、`channelKey?`、`senderLabel`、`asked`、`externalUrl?`、`job`（同 `BotReceiptJob`） | 仅用户可见的外部工作通知卡 |
| Bot 事件 | `bot_event` | `botId`、`botName`、`event`（`paused`/`resumed`）、`at` | Bot 主会话中的静音事件行 |
| Bot 交付 | `bot_delivery` | `botId`、`requestId`、`title`、`projectName`、`projectPath`、`targetHostId`、`branch`、`sessionId`、`delivery` | Bot 代码变更交付卡 |
| 子代理 | `subagent` | `sessionId` | 子代理行，可展开到子会话 |
| 会话开始 | `session_started` | `sessionId`、`after` | 会话产物/开始标记 |
| 中断恢复 | `SessionView.interrupted` | `at`、`reason`、`waitingForUser?`、`waitingBackground?`、`fromVersion?` | 恢复提示与分隔线 |
| 侧聊 | `SessionView.sideChat` | `route`、`answerAgent`、`entries` | 侧聊面板，不在主线程气泡中 |
| 附件引用 | `ContentRef` | `kind`、`mimeType`、`data`/`blob`、`size`、`name`、`uri`、`attachment` | 用户气泡或 Agent 气泡内的附件 |

**章节来源**
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:1130-1207](file://src/shared/thread.ts#L1130-L1207)
- [thread.ts:1208-1320](file://src/shared/thread.ts#L1208-L1320)
- [thread.ts:1321-1547](file://src/shared/thread.ts#L1321-L1547)
- [thread.ts:1549-1843](file://src/shared/thread.ts#L1549-L1843)
- [thread.ts:1855-2095](file://src/shared/thread.ts#L1855-L2095)

#### 历史股票会话读取授权（`stock_history_access`）

`stock_history_access` 是股票研究会话里“Agent 想读取另一条历史股票会话”时的授权记录。它**不是工具调用结果**：工具调用由 `tool` 条目表示，而这一个条目记录的是“谁请求、读哪条历史会话、用户如何回答、授权后来是否失效”。它与 `surface_access` 并列——同样是 Kettu 自己的访问授权卡，同样带 `expiresAt`、`revoked` 与 `after`，区别在授权对象是历史股票会话而不是终端或浏览器标签。

类型定义位于第 1400–1446 行：

| 类型 | 字段 | 说明 |
| --- | --- | --- |
| `StockHistoryDecision` | `deny` / `once` / `session` | 用户可给出的三种决定：拒绝、仅本次、本会话内有效 |
| `StockHistoryAnswer` | `StockHistoryDecision` + `timeout` / `cancelled` / `no_match` | 卡片最终结算值的闭合集合 |
| `StockHistoryRevokedReason` | `user` / `model_changed` / `provider_changed` / `account_changed` / `target_deleted` / `target_archived` / `caller_closed` | 已授予的 `session` 授权被收回的原因 |
| `StockHistoryQuery` | `stock?`、`tradeDate?`、`phase?: StockSessionPhase`、`sessionId?`、`reason?` | 全部可选；由宿主按给定条件筛选候选 |
| `StockHistoryCandidate` | `sessionId`、`title`、`stockLabel`、`symbol?`、`tradeDate`、`phase?`、`updatedAt`、`turnCount`、`summary?` | 本地匹配出的候选会话摘要 |
| `StockHistoryAccessEntry` | `kind: 'stock_history_access'`、`id`、`query`、`candidates`、`selectedSessionId?`、`decision`、`revoked?`、`revokedReason?`、`expiresAt?`、`after` | 线程中的授权卡 |

关键语义：

- **`candidates` 仅供本地用户选择，绝不发送给模型。** 源码注释明确写明候选是 “local-only for the user to pick from and are never sent to the model”。模型只会得到最终读取到的那条历史会话内容，候选列表只用于渲染选择卡。
- **`decision` 等待时为 `null`。** 宿主在用户回答后通过 `entry.update` 写入 `deny`/`once`/`session`；请求超时写入 `timeout`，请求被取消写入 `cancelled`，没有匹配到候选时写入 `no_match`。
- **`selectedSessionId`** 是用户最终选中的目标历史会话 id；它会在结算时一并写入，后来也可用于撤销该次授权。
- **`expiresAt`** 是宿主毫秒时间，等于请求时 `Date.now() + waitMs`；未回答到期后由宿主结算为 `timeout`。
- **`revoked` / `revokedReason`** 只在 `decision === 'session'` 的已授予卡片上写入；`once` 是一次性授权，不恢复为可撤销的常驻授权。
- **`after`** 与其它 Kettu 条目一致，是重放锚点，保证会话重放后卡片回到原位。

渲染位置：`src/renderer/src/features/session/entries/entry.tsx` 的 `kind` 分发把 `stock_history_access` 交给 `StockHistoryAccessEntry` 组件；该组件在等待态渲染候选选择与“一次/本会话/拒绝”按钮，在已答态渲染结果行，在撤销后渲染撤销状态，并通过 `sessions.answerStockHistory`、`sessions.revokeStockHistory`、`sessions.searchStockHistoryCandidates` 与宿主交互。

**章节来源**
- [thread.ts:1400-1446](file://src/shared/thread.ts#L1400-L1446)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)
- [entry.tsx:93-98](file://src/renderer/src/features/session/entries/entry.tsx#L93-L98)
- [stock-history-access-entry.tsx:52-120](file://src/renderer/src/features/session/entries/stock-history-access-entry.tsx#L52-L120)

#### 持久化条目中的 Agent 身份

上表中 `takeover`、`task_delivery`、`remote_delegation`、`routine_change`、`mcp_change`、`bot_dispatch`、`bot_work_request`、`bot_receipt` 与 `bot_notice.job` 都可能保存 Agent 身份。这些字段在 `isThreadEntry` 及其辅助守卫中按 `isStoredAgentId` 校验，而不是按当前可用性更强的 `isAgentId` 校验：

- `takeover.agentId`：`isStoredAgentId`。
- `bot_dispatch.agentId` 与 `bot_work_request.workAgentId`：`isStoredAgentId`。
- `remote_delegation.targetAgentId`：`isStoredAgentId`。
- `task_delivery.written.agentId`：`isStoredAgentId`。
- `routine_change.routine.agentId`（以及 `before`）：通过 `isRoutineCardFields` 调用 `isStoredAgentId`。
- `bot_receipt.jobs[].agentId` 与 `bot_notice.job.agentId`：通过 `isBotReceiptJob` 调用 `isStoredAgentId`。
- `mcp_change.server.agents[]`：每个 Agent id 用 `isStoredAgentId`。

`stock_history_access` 不保存 Agent 身份，只保存“调用方会话 → 目标历史会话”的授权关系，因此不涉及 stored/current 双口径。

**章节来源**
- [thread.ts:3326-3336](file://src/shared/thread.ts#L3326-L3336)
- [thread.ts:3491-3539](file://src/shared/thread.ts#L3491-L3539)
- [thread.ts:3613-3652](file://src/shared/thread.ts#L3613-L3652)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

#### 对话内容：`UserContent`、`ContentRef`、`Attachment`

- `UserContent` 只有两种：`text` 与 `ref`。`text` 可带 `command: CommandRun`，表示文本以 Kettu 命令开头并由宿主展开；显示文本仍是用户输入。
- `ContentRef` 覆盖图片、音频、视频、链接、附件、终端、页面、设备、插件项与“不支持”占位。图片既可以是内联 `data`，也可以是 `blob`（线程库中的 SHA-256，经 `sessions.blob` 读取，且只发给声明支持 `IMAGE_REFS_FEATURE` 的客户端）。
- `Attachment` 记录草稿或队列中的附件：`id`、`type`（`image`、`file`、`folder`、`text` 长粘贴）、`name`、`uri`、`mimeType`、`size`、`sent`（发送方式）、`thumb`（224px WebP 缩略图）、`blob`。

**章节来源**
- [thread.ts:2318-2352](file://src/shared/thread.ts#L2318-L2352)

#### 工具调用、审批与问答

`ToolEntry` 是线程里最复杂的条目之一：

| 字段 | 含义 |
| --- | --- |
| `title`、`toolKind` | 工具标题与动作类别：`read`、`edit`、`delete`、`move`、`search`、`execute`、`think`、`fetch`、`switch_mode`、`other` |
| `status` | `pending`、`in_progress`、`completed`、`failed`、`cancelled`；ACP 没有取消状态，由宿主在回合提前结束时设置 |
| `content` | `ToolContent[]`：`markdown`（流式命令输出）、`diff`（含单 Hunk 内联或多 Hunk `hunks`）、`ref`（附件引用） |
| `locations` | 涉及的文件路径与行号 |
| `permission` | `PendingPermission`：`requestId`、`options`、`questions?`、`plan?`、`elicitation?`、`risky?`、`risk?`、`reason?` |
| `permissionResult` | 回答结果：选项 id、类型、来源（`routine`/`task`/`bot`）、设备、插件转发、问题答案、备注、表单字段；或 `cancelled`/`withdrawn`/`null` |
| `rawInput` | 命令或输入的原始文本 |
| `description`、`label` | 命令说明与 Agent 给这段工作起的名字 |
| `question`、`planVersion` | 改问“让用户选答案”而非“允许/拒绝”的问题；计划审批的版本号 |
| `elicitation` | 已回答的 MCP 请求保留的服务器、类型与 URL |
| `structured` | Kettu 工作流工具返回的结构化结果，供卡片绘制 |
| `undone` | 该工具调用产生的文件变更已被“回合撤销” |

审批选项 `PermissionOption` 包含 `id`、`name`、`kind`（`allow_once`、`allow_always`、`reject_once`、`reject_always`）、`description`、`preferred`、`note`。问题 `PendingQuestion` 支持多选、自定义文本与“秘密答案”（不回显、不保存）。

**章节来源**
- [thread.ts:2097-2316](file://src/shared/thread.ts#L2097-L2316)

#### 过程与系统条目

- `plan`：`PlanItem` 含内容、优先级、状态与关联子会话 id；`PlanEntry` 是它的别名。快照会单独携带“最新计划”供顶栏使用。
- `compaction`：压缩进行中、完成、失败或取消，`summary` 可流式追加。
- `turn_end`：`stopReason` 取 `end_turn`、`max_tokens`、`max_turn_requests`、`refusal`、`cancelled`；`durationMs`、`used`、`usage` 记录回合耗时、结束时的上下文与逐模型用量。
- `notice`：严重级别、标题、描述、`cause`、模型、`after`、可选的 `configWarning`。`cause` 可表示 Agent 停止、余额不足、回合失败、报告暂停、更新后恢复成功/受阻以及配置警告。
- `takeover`：另一个 Agent 接管会话，记录已携带的回合数、被省略的回合数与摘要文本；`agentId` 按 `isStoredAgentId` 校验，旧接管记录可随历史载入。
- `git`、`artifact`：Kettu 自己对仓库事件与产物写入的观察记录，不依赖 Agent 回放。
- `plugin_denial`：插件拒绝权限请求，Agent 已被告知。

**章节来源**
- [thread.ts:1164-1253](file://src/shared/thread.ts#L1164-L1253)
- [thread.ts:1180-1231](file://src/shared/thread.ts#L1180-L1231)
- [thread.ts:2354-2368](file://src/shared/thread.ts#L2354-L2368)
- [thread.ts:3326-3336](file://src/shared/thread.ts#L3326-L3336)

#### 人工授权与控制结果

- `browser_origin`：页面请求打开新站点，`decision` 在等待时为 `null`，之后是会话/项目允许、拒绝或超时。
- `control_ask`：Agent 请用户在一个只有人才能操作的界面上完成步骤（登录、验证码、校验）；`outcome` 为 `null` 时等待，之后是完成、跳过或回合结束（`ended`）。
- `control_note`：控制权交还（`handed_back` 带时长）或 Agent 开始使用用户打开的终端（`used` 带名称）。
- `surface_access`：Agent 请求使用用户打开的终端/浏览器标签；`readOnly`、`passwords`、`rename` 是请求约束，`decision`、`expiresAt`、`revoked` 记录结果与撤销。
- `stock_history_access`：Agent 在股票研究会话里请求读取另一条历史股票会话。它是 Kettu 自己的授权记录（`kind` 判别、带 `after` 锚点），**不是工具调用结果**。`query` 是请求条件（`stock`、`tradeDate`、`phase`、`sessionId`、`reason` 均可选），`candidates` 是宿主按条件在本地匹配出的候选（仅供用户选择，不发给模型），`selectedSessionId` 是用户选中的目标；`decision` 取 `deny`/`once`/`session`，等待时为 `null`，超时结算为 `timeout`，取消为 `cancelled`，无匹配为 `no_match`；`revoked` 与 `revokedReason` 记录授权被收回（`user`、`model_changed`、`provider_changed`、`account_changed`、`target_deleted`、`target_archived`、`caller_closed`）；`expiresAt` 是宿主毫秒时间。它与 `surface_access` 并列：同为访问授权卡，同样有 `expiresAt`、`revoked`、`after`，区别在授权对象是历史股票会话。
- `file_access`：`source` 为 `tool`（阻塞式工具调用）或 `fallback`（回合末的 EPERM 提示卡）；`access` 是访问模式，`hasDirectory` 决定是否显示“仅此文件”，`outcome`、`copied`、`reopened`、`dismissed` 记录结果。
- `project_mcp`、`project_hooks`：文件夹自身配置声明的 MCP 服务器或 Hooks，用户未回答前不启动/不生效；`decision` 为这些、全部、跳过或超时。`DeclaredItem` 可表示 hook、plugin、command、env（只露变量名，不露值）、provider、setting。

`stock_history_access` 的宿主流程：`requestStockHistoryAccess` 先检查调用方是否为股票研究会话、是否在同一回合已被拒，再在本地查找候选；若只有唯一候选且已有 `session` 授权则直接放行，否则插入等待卡片、把会话状态置为 `awaiting_permission` 并发起注意提示。用户回答通过 `answerStockHistory`，超时/取消通过 `settleStockHistoryWait`；`revokeStockHistoryGrant` 与 `revokeStockHistoryByProvider` 收回授权并给卡片打上 `revokedReason`。

**章节来源**
- [thread.ts:1321-1506](file://src/shared/thread.ts#L1321-L1506)
- [sessions.ts:5339-5383](file://src/agent-host/sessions.ts#L5339-L5383)
- [sessions.ts:5385-5462](file://src/agent-host/sessions.ts#L5385-L5462)
- [sessions.ts:5464-5520](file://src/agent-host/sessions.ts#L5464-L5520)
- [sessions.ts:5540-5577](file://src/agent-host/sessions.ts#L5540-L5577)

#### 领域动作：记忆、Routine、任务、GenUI、Decision

- `memory`：`layer`（`global`、`project`、`bot`）、`action`（`remember`、`update`、`forget`）、`memoryId`、`title`、`status`（`written`、`undone`、`proposed`、`accepted`、`declined`）、`undo`、`draft`。`isMemoryProposal` 判断是否为需用户确认的提案；`isMemoryStep` 判断是否为立即写入步骤。
- `routine_change`：动作 `create`、`update`、`delete`、`run`；`RoutineCardFields` 包含名称、提示、`Schedule`、项目路径、只读根目录、Agent、模型、推理强度、权限范围、权限模式、是否允许子会话、时限、是否启用。`before` 用于只显示差异。Routine 卡片中的 `agentId` 在读取历史时用 `isStoredAgentId` 校验，因此引用已停用 Harness 的旧 Routine 卡片仍可显示；这不表示该 Routine 现在能重新运行。
- `task_delivery`：任务结束后的交付记录，`deliverables` 为 `TaskDeliverable[]`（`pull_request`、`document`、`file`、`link`），`written` 指明写工作流的 Agent（`agentId` 用 `isStoredAgentId`）。
- `genui`：声明式或内联 HTML 的交互卡；`spec`/`html`、`state`/`initialState`、`submission`、`fallbackMarkdown`、`artifactId`；校验调用 `validateGenUiSpec`/`validateGenUiState`。
- `decision`：选项对比卡；`version` 从 1 开始，每次修订递增并保留 `history`；`blocking` 表示 `wait: true` 的调用正在等；`compare` 为 `swipe`/`side`/`flip`；`fallbackMarkdown` 与 `fallbackImages` 服务旧客户端和手机。

**章节来源**
- [thread.ts:2064-2095](file://src/shared/thread.ts#L2064-L2095)
- [thread.ts:1660-1720](file://src/shared/thread.ts#L1660-L1720)
- [thread.ts:1549-1564](file://src/shared/thread.ts#L1549-L1564)
- [thread.ts:1255-1320](file://src/shared/thread.ts#L1255-L1320)

#### Bot 卡片与请求

Bot 相关条目覆盖一个完整的协作闭环：

| 条目 | 作用 |
| --- | --- |
| `bot_change` | Agent 提议创建、修改、删除 Bot 或编辑 `ROLE.md`；带 `bot` 快照、`before` 差异、`proposer`、过期时间与结果 |
| `bot_target_access` | Bot 请求访问未授权的电脑或项目；列出可用项目、已有授权、请求级别与结果 |
| `bot_dispatch` | Bot 主会话中跟踪本地或跨机派发的会话；含目标主机、项目、Agent、模型、分支、权限范围、状态与摘要。`agentId` 按 `isStoredAgentId` 校验，旧派发记录可载入 |
| `bot_work_request` | 把工作会话的权限/问题/计划/elicitation 升级到 Bot 主会话，用户在那里回答后由 Kettu 转发。`workAgentId` 按 `isStoredAgentId` 校验 |
| `bot_handoff` | 普通会话中通过 `@handle` 把工作交给 Bot，显示提示、状态、摘要、可选派发列表 |
| `bot_channel_reply` | Bot 渠道会话的回复：等待发送、已发送、保留或失败；含群名、发送身份、被回复消息、耗时与编辑标记 |
| `bot_receipt` | 一次 Bot 会话回合派出的任务回执，每行一个 `BotReceiptJob`；每个 job 的 `agentId` 按 `isStoredAgentId` 校验 |
| `bot_notice` | Bot 主会话中“外部工作（评论、Webhook）启动了会话”的仅用户可见卡片；内嵌的 `job` 与 `BotReceiptJob` 同型同校验 |
| `bot_event` | 用户对 Bot 执行暂停/恢复等操作的静音事件行 |
| `bot_delivery` | Bot 的代码变更可交付时显示的卡片，含 `BotDelivery` 与目标主机/分支 |

Bot 授权字段来自 `bots.ts`（如 `BotGrantLevel`、`BotCardFields`、`BotChangeOutcome`、`BotTargetAccessOutcome`、`BotRequestStatus`），`bot_delivery` 的 `delivery` 来自 `bot-delivery.ts`。Bot 回执中保存的 Agent 身份只是历史任务快照；新的 Bot 派发请求仍由当前可用 Agent 校验。

**章节来源**
- [thread.ts:1792-2062](file://src/shared/thread.ts#L1792-L2062)
- [thread.ts:1845-1853](file://src/shared/thread.ts#L1845-L1853)
- [thread.ts:3491-3539](file://src/shared/thread.ts#L3491-L3539)
- [thread.ts:3960-3975](file://src/shared/thread.ts#L3960-L3975)

#### 子代理、侧聊与会话开始

- `subagent` 条目只在父线程里放一个 `sessionId`；子会话自己的 `SessionView` 通过 `origin: 'subagent'`、`parentId` 与 `subagent: SubagentInfo`（描述、可取消性、状态是否已知、停止原因、模型、Swarm 成员）描述。
- `session_started` 是 Agent 通过会话工具启动另一个会话后保留的条目，`after` 用于重放后复位。
- 侧聊不是普通 `ThreadEntry`，而是 `SessionView.sideChat`：`route` 决定回答方式（Claude 自带侧问、Codex 临时分叉、同 Agent 隐藏会话、另一个 Agent 的隐藏会话或不可用），每条 `SideChatEntry` 记录问题、引用、回答、步骤、看到的内容与状态。

**章节来源**
- [thread.ts:267-325](file://src/shared/thread.ts#L267-L325)
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:892-903](file://src/shared/thread.ts#L892-L903)

#### 错误与中断

- **回合级错误**：`notice` 的 `cause` 为 `agent_stopped`、`out_of_credit`、`turn_failed` 时结束回合；`update_resumed`、`update_resume_blocked` 记录更新后的恢复结果；`configWarning` 提供结构化配置警告（`agent: 'codex'`、`impact`、`sources`、`details`、`docsUrl`）。
- **会话级中断**：`SessionView.interrupted` 是持久化标记；`KettuDividerEvent` 的 `resumed` 事件把原因、等待对象与版本带到线程分隔线上。
- **回合停止**：`turn_end.stopReason` 与 `StopReason` 联合表达正常结束、达到 token/请求上限、拒绝或取消。
- **可重试判定**：`outOfCreditTurn`、`retryableTurn`、`trailingRetryableNotice`、`failedTurnRetryContent`、`failedAfterTurnEnd` 等辅助函数用线程顺序判断失败卡是否应显示重试，以及重试应重发哪条用户内容。

**章节来源**
- [thread.ts:2549-2705](file://src/shared/thread.ts#L2549-L2705)
- [thread.ts:472-519](file://src/shared/thread.ts#L472-L519)
- [thread.ts:229-244](file://src/shared/thread.ts#L229-L244)

### 增量补丁与线程状态

#### 补丁类型

| 操作 | 语义 | 约束 |
| --- | --- | --- |
| `entry.add` | 添加一个条目 | 若 id 已存在则替换内容但**不移动**其在 `order` 中的位置；新 id 追加到末尾 |
| `entry.appendText` | 追加 Markdown 文本 | 只适用于 `agent`、`thought`（追加 `markdown`）与 `compaction`（追加 `summary`）；其他 kind 抛错 |
| `entry.appendOutput` | 追加命令输出增量 | 只适用于 `tool`；维护 64 KiB 尾窗与围栏代码块 |
| `entry.update` | 修改条目字段 | `EntryChanges` 不包含 `kind` 与 `id`；浅合并；若给出新的 `rawInput`，会删除旧的 `rawInputDigest` |
| `session.update` | 修改会话视图 | 浅合并 `Partial<SessionView>`；嵌套对象整体替换 |
| `thread.reset` | 清空线程 | 用于 `session/load` 重放前 |
| `thread.truncate` | 从某条目起截断 | 该条目及其后全部删除，语义等同“从这条消息编辑” |

`EntryChanges` 的类型是 `Partial<DistributiveOmit<ThreadEntry, 'kind' | 'id'>>`，即对联合的每个分支分别取“除 kind/id 外的可选字段”，因此不同类型的条目各自得到合法的字段集合。

`stock_history_access` 的授权状态完全由补丁表达：插入用 `entry.add`，回答与撤销用 `entry.update`（`decision`、`selectedSessionId`、`candidates`、`revoked`、`revokedReason`），因此可以与其它更新一起被 `coalescePatches` 安全合并。

**章节来源**
- [thread.ts:2386-2403](file://src/shared/thread.ts#L2386-L2403)

#### 批与修订号

`PatchBatch` 包含 `sessionId`、`seq` 与 `patches`；当一批合并了从 `from` 到 `seq` 的多个批次时，`from` 标记起点（慢设备场景）。补丁本身没有单独的修订号，**顺序由批次 `seq` 保证**。

线程模型中同时存在三种不同意义的“修订”：

| 修订概念 | 所在位置 | 用途 |
| --- | --- | --- |
| 补丁批序号 | `PatchBatch.seq` / `from` | 传输排序、识别合并批次与缺口 |
| 会话更新时间 | `SessionView.updatedAt` | 会话最后变化时间，不是补丁序号 |
| 卡片内容版本 | `DecisionEntry.version` 与 `history` | 同一 Decision 卡被修订时的内容版本 |

**章节来源**
- [thread.ts:2397-2403](file://src/shared/thread.ts#L2397-L2403)
- [thread.ts:1292-1320](file://src/shared/thread.ts#L1292-L1320)

#### 应用顺序与结构共享

`applyPatches` 严格按数组顺序逐条应用，返回新状态，并尽量共享未变化的对象：

- `session` 仅在 `session.update` 后变成新对象。
- `order` 与 `byId` 采用写时复制：第一次需要修改时才整体拷贝。
- 未变化的条目保持原引用，因此按条目选择的状态订阅只会在该条目变化时重渲染。
- 对未知条目的 `appendText`、`appendOutput`、`update` 在普通模式下抛出 `UnknownEntryError`；在 `partial` 模式下跳过，因为该条目可能在更早的页上。
- `thread.truncate` 即使处于 `partial` 模式，目标不在当前页时也会抛错；注释说明随后会以快照跟随游标移动来修正。
- `entry.update` 会通过 `preserveUnchangedTextLineage` 保持文本行号/血缘符号（`entryTextLineage` 的 `WeakMap`），避免流式渲染因为“更新但文本没变”而抖动。

```mermaid
flowchart TD
    Start(["applyPatches 开始"]) --> Loop["按数组顺序遍历 Patch"]
    Loop --> Op{"op 类型"}
    Op -->|"entry.add"| Add["写入 byId；新 id 追加到 order"]
    Op -->|"entry.appendText"| AT["仅 agent / thought / compaction"]
    Op -->|"entry.appendOutput"| AO["仅 tool；维护 64 KiB 尾窗"]
    Op -->|"entry.update"| Up["浅合并 changes；必要时移除 rawInputDigest"]
    Op -->|"session.update"| SU["浅合并 SessionView"]
    Op -->|"thread.reset"| Reset["清空 order 与 byId"]
    Op -->|"thread.truncate"| Tr["删除目标条目及其后全部条目"]
    AT --> Missing{"条目存在？"}
    AO --> Missing
    Up --> Missing
    Missing -->|"否且 partial"| Skip["跳过"]
    Missing -->|"否且非 partial"| Err["抛出 UnknownEntryError"]
    Add --> Next["继续下一个 Patch"]
    AT --> Next
    AO --> Next
    Up --> Next
    SU --> Next
    Reset --> Next
    Tr --> Next
    Skip --> Next
    Next --> Done(["返回新状态"])
```

**图表来源**
- [thread.ts:2734-2876](file://src/shared/thread.ts#L2734-L2876)

#### 宿主侧的原地应用

`applyPatchInPlace` 面向 Agent 宿主自己的 `ThreadState`：它直接写入 `order` 与 `byId`，不整体复制。注释明确说明这是为了避免“N 条条目的重放产生 O(N²)”的开销，而渲染层仍使用 `applyPatches` 以保留结构共享。`session.update` 仍返回新状态对象，`thread.reset` 返回空状态。

**章节来源**
- [thread.ts:2838-2876](file://src/shared/thread.ts#L2838-L2876)

#### 发送前合并

`coalescePatches` 在宿主 flush 前把可等价的相邻补丁合并：

- 同一 id 的连续 `entry.appendText` 合并文本。
- 同一 id 的连续 `entry.appendOutput` 合并文本；合并结果超过两倍 64 KiB 窗口时裁剪到末尾 64 KiB+1 字符，既与逐条应用等价，又避免通道拥堵时内存无限增长。
- `entry.update` 在同一 id 的“最近一次且中间没有其他补丁触碰该条目或截断”的情况下合并字段，后者覆盖前者。
- 连续 `session.update` 合并字段。
- `entry.add`、`thread.reset`、`thread.truncate` 会清除相关的“可合并位置”，保证顺序语义不被破坏。

**章节来源**
- [thread.ts:4034-4115](file://src/shared/thread.ts#L4034-L4115)

#### 快照、分页与线程状态

| 类型 | 字段 | 说明 |
| --- | --- | --- |
| `SessionSnapshot` | `session`、`entries`、`seq`、`older`、`plan` | 冷启动的最新一页；`older` 是读取更早一页的游标；`plan` 是位于本页之前的最新计划，供顶栏使用 |
| `OlderPage` | `entries`、`older` | 更早一页及其新游标 |
| `ThreadState` | `session`、`order: string[]`、`byId: Record<string, ThreadEntry>` | 规范化线程；`order` 决定显示顺序，`byId` 允许 O(1) 定位 |
| `ToolContentDigest` | `of: 'markdown'/'diff'`、`size`、`lines` 等 | 过长工具输出的占位摘要，仅发给声明 `TOOL_DIGESTS_FEATURE` 的设备 |
| `DigestedSnapshot` / `DigestedPage` | 条目类型为 `DigestedThreadEntry` | 上述设备看到的页面；等待审批的调用始终完整；`sessions.entry` 可读取完整条目 |

```mermaid
flowchart LR
    Snapshot["SessionSnapshot<br/>最新一页 + older 游标"] --> State["ThreadState"]
    Older["OlderPage<br/>更早一页 + 新游标"] --> Prepend["prependEntries"]
    Prepend --> State
    State --> Partial["partial 状态<br/>仅最新页"]
    Snapshot --> Plan["plan 单独携带<br/>供顶栏使用"]
```

**图表来源**
- [thread.ts:2408-2428](file://src/shared/thread.ts#L2408-L2428)
- [thread.ts:2451-2507](file://src/shared/thread.ts#L2451-L2507)
- [thread.ts:2508-2537](file://src/shared/thread.ts#L2508-L2537)

`threadFromSnapshot` 按条目顺序建立 `order`，重复 id 只保留第一次的位置、后出现的内容覆盖 `byId`。`prependEntries` 过滤已存在的 id 后前插，因此“先补丁后加载旧页”或“重复加载”不会产生重复条目。

#### 与本地 SQLite 线程库、分页与 gzip 的关系

- **分页**：线程库按页返回 `SessionSnapshot.entries` 与 `older` 游标；渲染层向更早方向翻页时拿 `OlderPage`，再用 `prependEntries`。补丁只作用于已加载窗口；当状态只保留最新页时，使用 `partial` 模式忽略落在旧页上的追加/修改。
- **压缩（gzip）**：`thread.ts` **不包含** gzip 逻辑。压缩属于本地线程库的条目序列化/写入路径；读取时先解压，再交给 `isThreadEntry` 校验。共享模型只暴露分页游标与传输摘要（`ToolContentDigest`、`ToolInputDigest`），不感知具体压缩算法。
- **Blob**：图片与长粘贴的字节保存在线程库的 Blob 存储中，模型只保留 SHA-256（`Attachment.blob`、`ContentRef` 的 `blob`），通过 `sessions.blob` 读取。
- **完整条目**：被摘要化的工具输出可用 `sessions.entry` 读取整条，避免在分页通道里传输超大 Diff。

**章节来源**
- [thread.ts:2408-2507](file://src/shared/thread.ts#L2408-L2507)
- [thread.ts:2716-2732](file://src/shared/thread.ts#L2716-L2732)

### 校验与不变量

#### 守卫函数

| 守卫/解析器 | 位置 | 作用 |
| --- | --- | --- |
| `isThreadEntry` | 第 3259–4100 行 | 顶层判别校验：先要求对象且 `id` 为字符串，再按 `kind` 分支 |
| `isStoredAgentId` | `agents.ts` 第 176–188 行 | 校验持久化 Agent 身份：接受当前/已停用 Harness 及历史 added Agent；只用于读取既有记录 |
| `isAgentId` | `agents.ts` 第 189–195 行 | 校验当前可用 Agent 身份：当前 `HARNESS_IDS` 与当前多 Agent Harness 的 added Agent；用于新请求与选择 |
| `isStockHistoryQuery` | 第 1467–1476 行 | 校验 `stock`/`tradeDate`/`phase`/`sessionId`/`reason` 均可选且类型正确；`phase` 必须在 `STOCK_SESSION_PHASES` 内 |
| `isStockHistoryCandidate` | 第 1478–1490 行 | 校验候选的 `sessionId`、`title`、`stockLabel`、`tradeDate`、`updatedAt`、`turnCount` 必填，`symbol`/`phase`/`summary` 可选；`phase` 同样受 `STOCK_SESSION_PHASES` 约束 |
| `STOCK_HISTORY_ANSWERS` | 第 1448–1455 行 | 校验 `decision` 的闭合集合：`deny`/`once`/`session`/`timeout`/`cancelled`/`no_match` |
| `STOCK_HISTORY_REVOKED_REASONS` | 第 1456–1464 行 | 校验 `revokedReason` 的闭合集合 |
| `STOCK_HISTORY_PHASES` | 第 1465 行 | 由 `STOCK_SESSION_PHASES` 构造，供 `query.phase` 与 `candidate.phase` 校验 |
| `isUserContent` | 第 3089 行附近 | 校验 `text`/`ref` 及可选 `CommandRun` |
| `isContentRef` | 第 2989 行附近 | 校验图片 `data` 或 64 位十六进制 `blob`、音视频、链接、终端、页面、设备、插件项、附件 |
| `isAttachment` | 第 3053 行 | 校验附件类型、发送方式、缩略图与 blob |
| `isToolContent` | 第 3150 行 | 校验 `markdown`、`diff`、`ref`；Diff 的单 Hunk 与多 Hunk 形态互斥 |
| `isDiffHunk` / `isValidDiffHunkList` | 第 3119 行附近 | 校验行号为正整数、Hunk 至少 2 项、严格递增且不重叠、首尾边界标记位置合法 |
| `parseFromSession` | 第 759 行 | 校验跨会话来信来源；**Bot 信息存在但非法时丢弃整个来源**，防止越权 |
| `parseFromChannel` | 第 814 行 | 清洗渠道消息：trim、长度上限、引用文本上限 |
| `parseFromKettuEvent` | 第 528 行 | 清洗 Kettu 事件：限制标签/版本文本长度、拒绝控制字符、枚举校验 |
| `parseFromSessionEnded` | 第 730 行 | 解析回合结束报告，保留不带 round 字段的旧格式 |
| `isMemoryWriteStatus` / `isMemoryDraft` | 第 3218 行附近 | 校验记忆写入状态与草稿 |
| `validateGenUiSpec` / `validateGenUiState` | 来自 `genui.ts` | GenUI 规范与状态校验 |
| `isDecisionOption` / `isDecisionAnswer` / `isDecisionSnapshot` | 来自 `decision.ts` | Decision 选项、答案与历史版本校验 |
| `isRoutineCardFields` | 第 3888–3921 行 | 校验 Routine 的调度、权限范围、权限模式、时限、只读根目录上限；`agentId` 用 `isStoredAgentId` |
| `isStepPick(value, stored = false)` | `workflow.ts` 第 842–858 行 | 校验步骤选择；`stored=true` 接受历史 Agent，默认 `false` 只接受当前 Agent |
| `isTaskStepModelPolicy(value, stored = false)` | `workflow.ts` 第 860–869 行 | 校验任务步骤模型策略；`locked` 分支把 `stored` 传给 `isStepPick` |
| `isBotCardFields`、`isBotGrantLevel`、`isBotChangeOutcome`、`isBotTargetAccessOutcome` | 来自 `bots.ts`，在 `isThreadEntry` 中调用 | Bot 卡片与授权级别校验 |
| `isFileAccessMode`、`isFileAccessOutcome`、`isFileAccessCopiedFile` | 来自 `file-access.ts` | 文件访问结果校验 |
| `isControlSurface`、`isControlStep`、`isControlOutcome` | 来自 `control.ts` | 控制面、步骤与结果校验 |
| `isPermissionScope`、`isSchedule`、`isTimeLimit` | 来自 `routines.ts` | Routine 权限范围与调度校验 |
| `isMcpRestore`、`isMcpSwitchTarget` | 来自 `mcp-switch.ts` | MCP 切换与恢复校验 |
| `isTurnUsage` | 来自 `turn-usage.ts` | `turn_end.usage` 校验 |

`isThreadEntry` 的 `stock_history_access` 分支逐项校验：`query` 走 `isStockHistoryQuery`；`candidates` 必须是数组且每项通过 `isStockHistoryCandidate`；`selectedSessionId` 缺省或字符串；`decision` 为 `null` 或 `STOCK_HISTORY_ANSWERS` 成员；`revoked` 缺省或布尔；`revokedReason` 缺省或 `STOCK_HISTORY_REVOKED_REASONS` 成员；`expiresAt` 缺省或数字；`after` 为 `null` 或字符串。

```mermaid
flowchart TD
    In["未知 JSON"] --> Rec{"是对象且 id 为字符串？"}
    Rec -->|否| Reject["拒绝"]
    Rec -->|是| Kind{"kind 分支"}
    Kind -->|"user"| V1["校验 UserContent 列表与 channel 解析"]
    Kind -->|"agent / thought"| V2["校验 markdown 与 streaming"]
    Kind -->|"tool"| V3["校验 ToolContent、状态、权限记录"]
    Kind -->|"stock_history_access"| V6["校验 query、candidates、decision、revoked、expiresAt"]
    Kind -->|"授权与卡片类"| V4["校验枚举、时间、after 锚点"]
    Kind -->|"genui / decision"| V5["调用专用 validate 与限额"]
    Kind -->|"未知 kind"| Reject
    V1 --> Accept["接受为 ThreadEntry"]
    V2 --> Accept
    V3 --> Accept
    V4 --> Accept
    V5 --> Accept
    V6 --> Accept
```

**图表来源**
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)
- [thread.ts:3053-3258](file://src/shared/thread.ts#L3053-L3258)
- [thread.ts:3485-3499](file://src/shared/thread.ts#L3485-L3499)

#### 关键不变量

1. **`kind` 与 `id` 不可变**：`EntryChanges` 明确排除这两个字段；改变 kind 等于换一种条目，必须删除后新增。
2. **`after` 是重放锚点**：Kettu 自己添加的卡片/事件普遍带 `after: string | null`，表示“Agent 回放里位于它之前的那条条目”。会话重放后据此把卡片放回原位；旧条目可能没有该字段。
3. **`at` 只用于实时消息**：注释说明重放不携带时间；因此不能把 `at` 当作持久化排序键。
4. **`approval` 不是用户气泡**：Kettu 代替用户回答卡片时发送的消息带 `approval: true`；它由卡片代展，用户不可见为普通消息。
5. **`kettu` 不是用户消息**：Kettu 自己发给 Agent 的工作流提示/提醒带 `kettu: true`，渲染为 Kettu 的事件行。
6. **`shown` 只给用户看**：`shown: true` 的消息从未发给 Agent，Agent 回放不会发送它，宿主必须自行保留。
7. **`steered` 是插入运行中回合**：`turnEndedOn` 等判定会跳过带 `steered` 的用户消息，避免把“插入提示”误认为新回合起点。
8. **未知 `kind` 一律拒绝**：`isThreadEntry` 的 `default` 返回 `false`；旧客户端遇到新 kind 会丢弃该条目，因此新增 kind 需要协议能力标记或降级策略。
9. **浅合并语义**：`session.update` 与 `entry.update` 都是浅合并；嵌套对象（如 `usage`、`provider`、`delivery`）必须整体发送，不能只发子字段期望合并。
10. **输出窗口固定**：工具流式输出最多保留 64 KiB 尾窗；合并补丁也遵守同一窗口，避免内存无界增长。
11. **文本血缘稳定**：`entryTextLineage` 在文本未变时保持同一个符号，帮助渲染层判断“这次更新是否真的改了文本”。
12. **持久化身份用 stored 口径**：线程条目、Routine 卡片、任务记录等已存数据中的 Agent 身份用 `isStoredAgentId` 校验，允许旧记录引用已停用 Harness；当前可选择性仍由 `isAgentId` 与默认的 `isStepPick` 决定。
13. **本地候选不外发**：`stock_history_access.candidates` 只用于本地渲染与用户选择，绝不发送给模型；模型最终只拿到被授权读取的那条历史会话内容。
14. **授权答案是闭合集合**：`stock_history_access.decision` 只能是 `deny`/`once`/`session`/`timeout`/`cancelled`/`no_match` 或等待中的 `null`；`phase` 必须属于 `STOCK_SESSION_PHASES`（`pre`、`intraday`、`post`、`event`）。

**章节来源**
- [thread.ts:2386-2386](file://src/shared/thread.ts#L2386-L2386)
- [thread.ts:2734-2876](file://src/shared/thread.ts#L2734-L2876)
- [thread.ts:2956-2966](file://src/shared/thread.ts#L2956-L2966)
- [thread.ts:1448-1490](file://src/shared/thread.ts#L1448-L1490)
- [thread.ts:3485-3499](file://src/shared/thread.ts#L3485-L3499)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)

#### 已停用 Agent 的历史兼容（只读）

`isAgentId` 与 `isStoredAgentId` 是两条不同的身份校验口径：

- `isAgentId` 只接受当前 `HARNESS_IDS`，以及当前多 Agent Harness（`MULTI_AGENT_HARNESSES`）上的 added Agent。
- `isStoredAgentId` 还接受 `RETIRED_HARNESS_IDS` 中的已停用 Harness，以及 `deepseek~…`、`codebuddy~…`、`zcode~…` 与多 Agent Harness 的历史 added Agent；其注释明确用途是“持久化记录的身份校验，包括来自已停用集成的账号”。

因此，用 `isStoredAgentId` 读取线程、任务与 Routine 记录，是为了让旧数据继续可读，而不是恢复这些 Agent 的能力。

| 读取位置 | 实际调用 | 结果 |
| --- | --- | --- |
| `takeover.agentId` | `isStoredAgentId` | 旧接管记录可载入 |
| `bot_dispatch.agentId`、`bot_work_request.workAgentId` | `isStoredAgentId` | 旧 Bot 派发/工作请求可显示 |
| `bot_receipt.jobs[].agentId`、`bot_notice.job.agentId` | `isStoredAgentId` | 旧回执与外部通知可显示 |
| `remote_delegation.targetAgentId` | `isStoredAgentId` | 旧跨机委派记录可显示 |
| `task_delivery.written.agentId` | `isStoredAgentId` | 旧任务交付卡可显示 |
| `routine_change.routine.agentId`、`before` | `isRoutineCardFields` → `isStoredAgentId` | 旧 Routine 确认/结果卡可显示 |
| `mcp_change.server.agents[]` | `isStoredAgentId` | 旧 MCP 变更记录中的 Agent 列表可读取 |
| 工作流库旧 `pins` | `isStepPick(pick, true)` | 旧步骤选择保留 |
| 任务库 `first.agentId`、`origin`、`stepModel`、`pins`、`round.by` | `isStoredAgentId` / `isStepPick(..., true)` / `isTaskStepModelPolicy(..., true)` | 旧任务可载入与继续查看 |
| 新请求中的 `pick`、`pins`、`stepModel` | `stepPickOf` → `isStepPick(value)`（默认 `stored=false`） | 已停用 Agent 被拒绝 |

工作流与任务数据库的具体读取路径如下：

- 工作流库读取 `WorkflowsFile.pins` 时传 `stored = true`，只保留能通过 `isStepPick(pick, true)` 的旧 pin；`autoPick` 的键仍用 `isAgentId` 校验，不在本次放宽范围内。
- 任务库的 `taskRecordOf` 读取 `first.agentId`、`origin`、`stepModel`、`pins` 时使用 stored 口径；`isRound` 校验 `round.by`、`isHeld` 校验 `by`、`isBlocked` 校验 `agentId` 时也传 `true`。这样旧任务即使引用了已停用 Harness 的 Agent，仍能被载入并显示历史。
- 新请求走 `validate.ts` 的 `stepPickOf`，它调用默认 `stored = false` 的 `isStepPick`；`optionalTaskStepModelPolicy` 同样用 `stepPickOf` 校验 locked pick。因此已停用 Agent 不能在新的任务、pin 或 stepModel 中被选中。
- `isTaskStepModelPolicy(value, stored = false)` 在 `locked` 分支把 `stored` 传给 `isStepPick(policy.pick, stored)`，两条守卫的口径始终一致。

**边界**：该兼容只针对**读取既有记录**。它不表示已停用 Agent 仍可被选择、新建、启动或继续运行，也不应被 UI 当作可选能力展示。历史条目中的 Agent 身份只是当时的事实快照；一旦进入新的工作请求，当前 Agent 校验仍然生效。

**章节来源**
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)
- [thread.ts:3326-3336](file://src/shared/thread.ts#L3326-L3336)
- [thread.ts:3491-3539](file://src/shared/thread.ts#L3491-L3539)
- [thread.ts:3613-3652](file://src/shared/thread.ts#L3613-L3652)
- [thread.ts:3888-3921](file://src/shared/thread.ts#L3888-L3921)
- [thread.ts:3960-3975](file://src/shared/thread.ts#L3960-L3975)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [library.ts:183-198](file://src/agent-host/workflow/library.ts#L183-L198)
- [model.ts:435-446](file://src/agent-host/workflow/model.ts#L435-L446)
- [validate.ts:560-584](file://src/agent-host/validate.ts#L560-L584)

#### 信任边界与缺陷观察

- 顶层 `isThreadEntry` 对安全敏感的结构做了较深校验：`channel` 走 `parseFromChannel`、`genui` 走专用 validate、`decision` 校验选项数量与限额、`routine` 校验权限范围、`file_access` 校验结果、`stock_history_access` 校验查询、候选、答案与撤销原因、Bot 走 `bots.ts` 守卫。
- 但部分字段仍是“记录级”校验，例如 `tool.permission.options` 只要求是对象数组，`locations` 只要求是对象数组，`plan.items` 只要求是对象数组。渲染层仍需对这些字段做防御式读取。
- `parseFromSession` 的策略值得注意：只要 `bot` 字段存在却无法通过 `isBotGrantLevel`，整个来源被丢弃，注释解释为“否则可能以比 Bot 允许更宽的权限运行”。这是安全优先的失败关闭策略。
- `isStoredAgentId` 明显比 `isAgentId` 宽松，这是为历史记录服务的读取口径。任何“新建/启动/选择”路径都不应直接复用它；需要可运行 Agent 时应使用 `isAgentId` 或默认 `stored = false` 的 `isStepPick`。
- `stock_history_access` 的作用域同样在宿主侧收窄：只有股票研究会话能发起；外部调用者被拒绝；同一回合同一查询被拒后不再弹出；目标是当前会话时拒绝；`once` 授权按页消费且有上限。

**章节来源**
- [thread.ts:759-789](file://src/shared/thread.ts#L759-L789)
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)
- [session-tools.ts:2140-2265](file://src/agent-host/session-tools.ts#L2140-L2265)

### 会话状态流转

```mermaid
stateDiagram-v2
    [*] --> starting
    starting --> auth_required : 需要登录
    starting --> ready : 会话建立
    starting --> failed : 启动失败
    auth_required --> ready : 登录完成
    ready --> running : 提交提示
    running --> awaiting_permission : 等待授权
    awaiting_permission --> running : 回答授权
    running --> ready : 回合结束
    running --> failed : 回合失败
    ready --> closed : 关闭
    failed --> starting : 重试或恢复
    closed --> [*]
```

| 场景 | 状态表现 | 相关字段 |
| --- | --- | --- |
| 空闲 | `ready` 或 `closed` | 失败卡只在 `ready`/`closed` 时显示重试按钮 |
| 忙碌 | `running` | `turnStartedAt`、`turnStartUsed` 记录本回合起点 |
| 等待用户 | `awaiting_permission` | 至少一个未回答的 `permission`，或等待中的 `stock_history_access` |
| 等待后台 | 仍为 `running` | `waitingBackground: true`，提示通道保持打开 |
| 启动/恢复 | `starting` | `session/new`、`load`、`resume` 在途中 |
| 登录 | `auth_required` | 需要用户完成登录 |
| 失败 | `failed` | `error`，可能伴随失败 `notice` |
| 被中断 | 运行中被标记 | `interrupted.reason`、`waitingForUser`、`waitingBackground` |
| 队列暂停 | 任意 | `queuePaused`，Stop/失败/重启后为真，直到用户恢复 |

“等待”还有一层非状态字段：`waitingBackground` 表示 Agent 已结束回复但仍在等子代理、后台命令或定时器；`heldOutside` 表示外部程序持有会话；`interrupted` 表示上次运行被宿主更新、重启或崩溃打断，需要恢复。

**等待中的授权卡如何结算**：当会话关闭或恢复为离线终态时，`settled` 函数会把仍为 `null` 的授权决定结算为终态。对 `browser_origin`、`surface_access` 与 `stock_history_access`，未回答的 `decision` 会被写成 `timeout`（注释：“A request still waiting went unanswered: its page is gone with the session”）。对 `stock_history_access`，这意味着会话结束时卡片不会永远停在等待态；运行时的请求等待则有独立的 120 秒上限（`STOCK_HISTORY_WAIT_MS`）与 `expiresAt`，到期同样结算为 `timeout`。

**章节来源**
- [thread.ts:131-139](file://src/shared/thread.ts#L131-L139)
- [thread.ts:147-228](file://src/shared/thread.ts#L147-L228)
- [thread.ts:229-244](file://src/shared/thread.ts#L229-L244)
- [threads/model.ts:389-403](file://src/agent-host/threads/model.ts#L389-L403)
- [sessions.ts:1026](file://src/agent-host/sessions.ts#L1026)

### 与周边契约的关系

`thread.ts` 只把周边契约的**类型**嵌入自身，不复制其实现；多数导入是 `import type`，少量是运行时守卫或常量（如 `isTurnUsage`、`isPermissionScope`、`validateGenUiSpec`、`STOCK_SESSION_PHASES`）。

| 契约文件 | 引入内容 | 在线程模型中的落点 |
| --- | --- | --- |
| `ashare-stocks.ts` | `STOCK_SESSION_PHASES`（运行时值）、`StockSessionPhase`（类型） | `stock_history_access.query.phase` 与 `candidates[].phase` 的取值集合；第 4 行导入 |
| `agents.ts` | `AgentId`、`isStoredAgentId` | 会话的 `agentId`、子代理、Bot 工作 Agent、接管 Agent、跨机委派目标 Agent；持久化条目的身份读取允许已停用 Harness 的旧记录，新请求仍用当前身份校验 |
| `bots.ts` | `BotAvatar`、`BotCardFields`、`BotGrantLevel`、`BotChangeOutcome`、`BotTargetAccessOutcome`、`BotProposerInfo`、`BotRequestSourceKind`、`BotSessionRef`、`BotRequestStatus` | 所有 `bot_*` 卡片、`FromBot`、`FromSession.bot`、`SessionView.bot` |
| `bot-delivery.ts` | `BotDelivery`、`parseBotDelivery` | `bot_delivery.delivery` |
| `platform.ts` | `Platform` | Bot 目标授权、Bot 派发中的目标平台 |
| `permission-modes.ts` | `WorkflowPermissionMode` | `RoutineCardFields.permissionMode` |
| `model-requests.ts` | `LastRequest` | `SessionView.lastRequest`，用于真实缓存命中率与用量细节 |
| `prompt-cache.ts` | `PromptCacheDrop`、`TurnCacheTotals` | `SessionView.cacheDrop`、`SessionView.turnCache` |
| `providers.ts` | `ProviderProtocol` | `SessionProviderView.protocol` |
| `turn-usage.ts` | `TurnUsage`、`TurnModelUsage`、`isTurnUsage` | `turn_end.usage`；`SessionUsage.cost` 的估算口径也依赖逐轮用量 |
| `browser.ts` | `BrowserOriginAnswer` | `browser_origin.decision` |
| `control.ts` | `ControlSurface`、`ControlStep`、`ControlOutcome`、`SurfaceAccessAnswer` 及守卫 | `control_ask`、`control_note`、`surface_access` |
| `file-access.ts` | `FileAccessMode`、`FileAccessOutcome`、`FileAccessCopiedFile` 及守卫 | `file_access` |
| `context.ts` | `ContextReport` | `SessionView.context`（临时上下文快照） |
| `output-speed.ts` | `OutputSpeed` | `SessionView.speed` |
| `memory.ts` | `MemoryLayer`、`MemoryAction`、`MemoryDraft`、`MemoryWriteStatus` | `memory` 条目与 `isMemoryProposal`/`isMemoryStep` |
| `routines.ts` | `RoutineRef`、`Schedule`、`PermissionScope`、`TimeLimitMinutes`、路径上限常量及守卫 | `SessionView.routine`、`routine_change`、Bot 派发的 `scope` |
| `settings-catalog.ts` | `CatalogSection`、`SettingScalar` | `settings_change` 的 `SettingChangeItem` |
| `mcp-switch.ts` | `McpRestore`、`McpSwitchTarget` 及守卫 | `mcp_change` |
| `workflow.ts` | `TaskDeliverable` | `task_delivery.deliverables`；步骤选择的 `isStepPick`/`isTaskStepModelPolicy` 由宿主读取路径使用 |
| `genui.ts` | `GenUiSpec`、`GenUiState`、`GenUiSubmission`、`GenUiMode`、`GenUiStatus`、`GenUiInteraction`、`validateGenUiSpec`、`validateGenUiState` | `genui` 条目 |
| `decision.ts` | `DecisionOption`、`DecisionAnswer`、`DecisionSnapshot`、`DecisionStatus`、`DecisionCompareMode`、`DECISION_LIMITS` 及守卫 | `decision` 条目与 `FromKettuEvent.decision_answer` |
| `swarm.ts` | `SwarmSnapshot`、`SwarmMemberInfo` | `SessionView.swarm`、`SubagentInfo.swarmMember` |

**关于 `turn-phase` 与 `auto-compact`**：`thread.ts` 的 import 列表中没有这两个模块。`turn-phase.ts` 反过来依赖 `thread.ts`（消费 `Patch`、`ThreadState`、`ToolEntry`、`ToolKind`），从最新条目推断回合阶段；`auto-compact.ts` 也不被 `thread.ts` 导入。它们的效果以字段形式进入线程模型：会话状态与 `turn_end` 表达回合阶段；`compaction` 条目、`SessionUsage.pending`、`cacheDrop`、`turnCache` 表达压缩与缓存变化。因此阅读线程模型时，应把这两者理解为“上游/下游产生或消费字段的契约”，而不是 `thread.ts` 的直接依赖。

**关于工作流步骤选择**：`thread.ts` 本身只从 `workflow.ts` 引入 `TaskDeliverable`；步骤选择（`StepPick`）的兼容校验发生在 `agent-host`。读取工作流库的 `pins` 与任务库的 `origin`、`stepModel`、`pins`、`round.by` 时传 `stored = true`，以接受历史记录中的已停用 Agent；新请求通过 `validate.ts` 的 `stepPickOf` 调用默认 `stored = false` 的 `isStepPick`，因此已停用 Agent 不能用于新工作。

**关于 `ashare-stocks`**：这是 `thread.ts` 中少有的运行时值导入。`STOCK_SESSION_PHASES` 定义了股票会话阶段（`pre`、`intraday`、`post`、`event`），`stock_history_access` 的查询条件与候选都复用它做校验，避免在多处重复维护阶段枚举。

**章节来源**
- [thread.ts:1-96](file://src/shared/thread.ts#L1-L96)
- [thread.ts:4](file://src/shared/thread.ts#L4)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)
- [thread.test.ts:47-52](file://src/shared/thread.test.ts#L47-L52)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [model.ts:435-446](file://src/agent-host/workflow/model.ts#L435-L446)
- [library.ts:183-198](file://src/agent-host/workflow/library.ts#L183-L198)
- [validate.ts:560-584](file://src/agent-host/validate.ts#L560-L584)

### 完整示例：新增一种线程条目类型

下面以新增一个假设的 `market_review`（大盘复盘卡）为例，说明从类型定义到测试的完整改造路径。该 kind 目前**不存在**，此处只演示扩展方法。仓库中真实的 `stock_history_access` 正是按这条路径加入的：它是宿主发起、带 `after` 的授权卡，并有自己的查询、候选、答案与撤销原因类型。

#### 第一步：定义 kind 与字段

建议字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `kind` | `'market_review'` | 判别字段，字面量 |
| `id` | `string` | 线程内唯一 |
| `market` | `string` | 指数或板块标识；需限制字符集与长度 |
| `name` | `string` | 指数/板块名称 |
| `verdict` | 枚举 | 例如 `watch` / `hold` / `avoid`，必须是闭合联合 |
| `score` | `number` | 有限数，建议限定 0–100 |
| `summary` | `string` | 研究摘要 Markdown |
| `fallbackMarkdown` | `string` | 旧客户端与手机的降级文本 |
| `at` | `number` | 记录时间 |
| `after` | `string \| null` | 重放锚点，必须提供 |
| `device?` | `FromDevice` | 配对设备回答/触发时标注来源 |

字段设计原则：**只放渲染需要的稳定数据**；大图或文件用 `ContentRef`/`Attachment` 的 blob 引用，不把二进制塞进条目。若条目包含“仅供用户本地选择”的敏感列表（如 `stock_history_access.candidates`），要在类型注释中明确写出它不会发送给模型。

#### 第二步：在 `ThreadEntry` 注册

在 `ThreadEntry` 联合中加入 `MarketReviewEntry`。注意联合的顺序不影响判别，但应把新接口放在相关业务条目附近，便于导航。`kind` 必须是新字面量，避免与现有条目冲突。参考 `SurfaceAccessEntry` 与 `StockHistoryAccessEntry` 的并列写法。

#### 第三步：补 `is*` 校验

- 新增 `isMarketReviewEntry`（或内联分支），校验：
  - `market`/`name`/`summary`/`fallbackMarkdown` 是字符串，并限制最大长度；
  - `verdict` 在枚举集合内；
  - `score` 是有限数且在范围内；
  - `at` 是有限数；
  - `after` 是 `null` 或字符串；
  - `device` 若存在，按设备结构校验。
- 在 `isThreadEntry` 的 `switch` 中新增 `case 'market_review'`，返回上述校验结果。
- 若字段来自 Agent 或磁盘，先经过 `parse*` 清洗（trim、截断、拒绝控制字符），再进入 `is*`；不要直接信任 Agent 的字符串。
- 若字段是枚举（如股票阶段），复用集中定义的常量（例如 `STOCK_SESSION_PHASES`），像 `stock_history_access` 那样用常量构造校验集合，避免多处漂移。
- 如果该条目保存 Agent 身份，读取旧记录时应使用 `isStoredAgentId`（与 `takeover`、`task_delivery` 等一致），但不要把它用于新请求的可用性判断。
- 记住默认分支返回 `false`：旧客户端会丢弃未知 kind，因此需要评估是否需要能力标记或降级渲染。

#### 第四步：定义补丁合并规则

| 场景 | 规则 |
| --- | --- |
| 首次出现 | 用 `entry.add`；若同 id 已存在，内容替换但位置不变 |
| 更新结论或评分 | 用 `entry.update`，`changes` 只带要改的字段；`kind`/`id`/`after` 不应修改 |
| 流式摘要 | 若要支持流式，需要把 `summary` 纳入 `appendText` 的 kind 分支；否则用完整的 `entry.update` 替换 `summary` |
| 与相邻更新合并 | `coalescePatches` 会把同一 id 的连续 `entry.update` 合并；新字段无需特殊处理，但嵌套对象必须整体发送 |
| 截断/重置 | `thread.truncate` 与 `thread.reset` 自动覆盖新 kind，无需额外代码 |
| 重放 | 依赖 `after` 锚点；若缺失，重放后卡片可能重复或位置错误 |

**不要**把 `score` 做成“增量数字补丁”；线程模型的数值更新只有整体 `entry.update`。若需要高频更新，考虑在渲染层做节流，而不是发明新补丁 op。授权类条目（如 `stock_history_access`）的 `decision`、`selectedSessionId`、`revoked` 也应以整体字段更新发送。

#### 第五步：在渲染层渲染

- 在线程列表的 `kind` 分发处新增分支，渲染独立卡片组件（参考 `entry.tsx` 中 `stock_history_access` → `StockHistoryAccessEntry`）。
- 卡片应显示 `name`、`market`、`verdict`、`score`、`summary`；提供可访问的文本标签与键盘焦点。
- 旧客户端/手机会读取 `fallbackMarkdown`，因此必须生成稳定的降级文本。
- 侧边栏、通知、搜索或导出若按 kind 过滤，也要加入新分支；用 `grep kind === 'market_review'` 与 `grep 'market_review'` 找全所有分发点。
- 若条目有等待态与已答态（如授权卡），分别渲染两种状态，并在已答后提供撤销等后续动作。
- 不要从渲染层反向依赖 ACP 或 Agent 原始 JSON；渲染层只消费 `MarketReviewEntry`。

#### 第六步：评估数据库 schema 影响

| 评估项 | 结论/建议 |
| --- | --- |
| 条目表结构 | 若线程库以“会话 id + 位置/序号 + kind + payload JSON”存储，新增 kind 通常不需要改表；只需允许新的 kind 值与 payload |
| 索引 | 现有按 `(session_id, pos)` 或 `(session_id, seq)` 的分页索引仍适用；若常按 `market` 查询，再考虑额外索引 |
| 迁移 | 旧库没有该 kind，天然兼容；新库写入后，旧版本客户端会因 `isThreadEntry` 返回 `false` 而丢弃该条目，需要产品层面接受或加能力标记 |
| 压缩 | gzip 在存储写入路径生效，新条目只影响 payload 大小；不要把已压缩的二进制再放进 JSON |
| 分页 | 新条目必须能被 `SessionSnapshot`/`OlderPage` 正常携带；不要引入跨条目共享的可变引用 |
| 摘要 | 若 `summary` 可能很大，考虑沿用工具输出的摘要策略；但条目级摘要需要新的传输能力标记，不能假设旧设备支持 |
| Blob | 图片/附件走 SHA-256 引用，条目只存引用，避免数据库膨胀 |
| Agent 身份 | 若条目持久化 Agent 身份，读取旧数据用 `isStoredAgentId`，新请求仍用 `isAgentId`；不要因为旧记录能载入就恢复选择能力 |
| 本地专有数据 | 若条目带仅本地使用的列表（如历史会话候选），确认它不会被序列化进发给模型的上下文 |

#### 第七步：补测试

在 `thread.test.ts` 中至少覆盖：

1. **守卫**：合法条目通过；缺字段、错误枚举、超长字符串、非法 `after` 被拒绝。
2. **补丁**：`entry.add` → `entry.update` → `coalescePatches` 后结果与逐条应用一致；重复 id 的 `entry.add` 不改变位置。
3. **截断/重置**：`thread.truncate` 删除目标及其后条目；`thread.reset` 清空。
4. **快照与分页**：`threadFromSnapshot` 去重；`prependEntries` 跳过已存在 id。
5. **重放**：带 `after` 的条目在重放后回到正确位置；缺 `after` 的旧条目仍可读取。
6. **兼容**：未知 kind 被 `isThreadEntry` 拒绝；旧数据缺可选字段仍能通过。
7. **Agent 身份**：引用已停用 Harness 的持久化 Agent 与 `StepPick` 能通过 stored 口径读取，但默认口径拒绝。
8. **状态结算**：等待态卡片在会话结束时按 `settled` 结算（如 `stock_history_access.decision` 为 `null` 时变为 `timeout`）。
9. **渲染契约**：若项目有渲染层快照测试，新增卡片的最小快照与 `fallbackMarkdown` 输出。

`thread.test.ts` 已经导入了 `isThreadEntry`、`isToolContent`、`applyPatches`、`applyPatchInPlace`、`coalescePatches`、`threadFromSnapshot`、`prependEntries`、`UnknownEntryError` 等，可直接复用其测试骨架与会话 fixture。宿主的授权流程测试（请求、拒绝、超时、撤销）位于 `sessions.test.ts`，可参考其等待卡片的断言方式。

```mermaid
flowchart LR
    D["定义接口与字段"] --> U["加入 ThreadEntry 联合"]
    U --> G["新增 isMarketReviewEntry 并在 isThreadEntry 分支"]
    G --> P["确认补丁合并语义"]
    P --> R["渲染层按 kind 分发"]
    R --> S["评估存储 schema 与迁移"]
    S --> T["补 thread.test.ts 用例"]
```

**图表来源**
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)
- [thread.test.ts:1-52](file://src/shared/thread.test.ts#L1-L52)

**章节来源**
- [thread.ts:2386-2403](file://src/shared/thread.ts#L2386-L2403)
- [thread.ts:4034-4115](file://src/shared/thread.ts#L4034-L4115)
- [thread.test.ts:1-52](file://src/shared/thread.test.ts#L1-L52)

### 大文件导航策略

`thread.ts` 有 4365 行，按“区段 + 类型标题”跳转比从头阅读高效得多。建议的区段划分：

| 行号区段 | 内容 | 导航提示 |
| --- | --- | --- |
| 1–130 | 文件头、全部 import、`SessionStatus`、`SessionProviderView` | 先确认“不 import ACP”的边界与依赖清单；第 4 行导入 `STOCK_SESSION_PHASES` |
| 131–390 | `SessionView`、`SessionInterrupted`、扩展 UI、侧聊、后台任务 | 查会话字段与临时状态 |
| 389–520 | `QueuedPrompt`、`FromSession`、`FromKettuEvent`、事件解析 | 查跨会话来信与队列来源 |
| 528–855 | `parseFromKettuEvent`、`parseFromHandoff`、`parseFromBot`、`parseFromChannel` | 查清洗与限额 |
| 856–1005 | `SessionUsage`、`TokenTotals`、`SubagentInfo`、`ConfigOption`、`SlashCommand` | 查用量、配置、命令 |
| 1004–1128 | `ThreadEntry` 判别联合 | **条目总入口**；`StockHistoryAccessEntry` 在第 1106 行注册 |
| 1130–1399 | 配置警告、插件附加、拒绝、接管、Git、产物、GenUI、Decision、浏览器、控制、终端/浏览器访问 | 查系统与授权类条目 |
| 1400–1506 | `StockHistory*` 类型与守卫、`FileAccessEntry` | 查历史股票会话读取授权的字段与校验 |
| 1549–1843 | 任务交付、远机委派、设置变更、Routine、MCP、Bot 变更/授权 | 查“动作卡” |
| 1855–2095 | Bot 派发/工作请求/渠道回复/回执/通知/事件/交付/交接、记忆、工具类别 | 查 Bot 闭环与记忆 |
| 2097–2338 | `ToolEntry`、Diff、`ToolContent`、权限、问题、表单、答案、`UserContent`、`ContentRef`、`Attachment` | 查工具与审批最复杂的部分 |
| 2342–2385 | 附件、计划项、Antigravity 内联警告解析 | 查附件与计划 |
| 2386–2507 | `EntryChanges`、`Patch`、`PatchBatch`、`SessionSnapshot`、摘要、`ThreadState` | 查增量协议与分页 |
| 2508–2707 | `ThreadState`、`threadFromSnapshot`、失败/重试判定 | 查线程级查询逻辑 |
| 2708–2966 | `applyPatches`、`applyPatchInPlace`、工具输出截断/围栏/追加 | 查补丁应用与流式输出 |
| 2968–3258 | 文本血缘、基础守卫、`isToolContent` | 查底层校验 |
| 3259–4100 | `isThreadEntry` 全部分支 | 按 kind 搜索校验；`stock_history_access` 分支在第 3485 行，`takeover`、Bot、任务、Routine、MCP 分支用 `isStoredAgentId` |
| 4034–4115 | `coalescePatches` | 查发送前合并 |
| 4116–4365 | 旧 Bot 上下文清理、旧工作回报解析、`sessionReportFrom` | 查历史兼容 |

实用检索方式：

- 找条目定义：搜索 `export interface` 或 `export type`，配合行号跳转。
- 找某 kind 的校验：搜索 `case '<kind>'`。
- 找某字段的写入点：搜索字段名，例如 `after`、`expiresAt`、`fallbackMarkdown`、`revokedReason`。
- 找所有守卫：搜索 `export function is` 与 `function is`。
- 找补丁语义：搜索 `case 'entry.` 与 `case 'thread.`。
- 找兼容逻辑：搜索 `legacy`、`旧`、`older`、`digest`。
- 找已停用 Agent 兼容：搜索 `isStoredAgentId`、`isStepPick(`、`stored = false`；`stored=true` 只应出现在读取路径，新请求保持默认 `false`。
- 找历史股票会话授权：搜索 `StockHistory`、`stock_history_access`、`STOCK_SESSION_PHASES`；宿主侧在 `sessions.ts`，渲染在 `stock-history-access-entry.tsx`。
- 查测试期望：在 `thread.test.ts` 搜索同名函数或 kind；授权流程在 `sessions.test.ts`。

**章节来源**
- [thread.ts:1-4365](file://src/shared/thread.ts#L1-L4365)

### 常见问题

#### 1. 直接把 ACP 原始结构存进线程

**症状**：渲染层出现 `session/update`、`tool_call_update` 等协议字段判断；某个 harness 升级后 UI 崩溃；同一语义在不同 Agent 下字段不同。

**原因**：绕过了 `src/agent-host/acp/` 映射层，把 ACP 的原始 JSON 直接塞进 `ThreadEntry` 或数据库。

**后果**：渲染层与协议强耦合；无法做统一校验；无法保证 `kind`/`id`/`after` 等不变量；测试需要模拟整个协议。

**正确做法**：只在映射层读取 ACP 类型，映射为 Kettu 条目；线程库存储的是 Kettu 类型；渲染层只按 `kind` 分发。新增协议字段时，先扩展映射与领域字段，再加校验与渲染。

**章节来源**
- [thread.ts:1-2](file://src/shared/thread.ts#L1-L2)

#### 2. 补丁乱序导致状态回退

**症状**：Agent 文本突然变短；工具输出重复；卡片状态从“已回答”退回“等待中”；线程末尾出现已删除的条目。

**原因**：多个通道/多个写入者并发发送补丁；接收端未按 `seq` 排序；旧批次晚到；重放前未 `thread.reset`；在 `partial` 状态下错误地抛错或错误地应用旧页补丁。

**排查**：

1. 检查 `PatchBatch.seq` 是否单调、是否有缺口；`from` 是否被正确用于合并批次。
2. 确认同一会话只有一个权威补丁源；渲染层不要自行生成补丁。
3. 会话重放前必须清空（`thread.reset`），否则旧条目会与新回放叠加。
4. 对“条目不在当前页”的补丁，确认使用了 `partial` 语义；对截断操作，确认随后有快照更新游标。
5. 若怀疑状态已损坏，直接请求 `SessionSnapshot` 重建，而不是继续打补丁。

**章节来源**
- [thread.ts:2397-2403](file://src/shared/thread.ts#L2397-L2403)
- [thread.ts:2734-2876](file://src/shared/thread.ts#L2734-L2876)

#### 3. 未做运行时校验导致崩溃

**症状**：某个旧会话一打开就白屏；`undefined.map`、`cannot read property`；某个 Bot 卡片的 `level` 非法导致权限判断异常；历史会话授权卡的 `phase` 非法。

**原因**：把磁盘 JSON 或 Agent 输出直接断言为 `ThreadEntry`；只做了 TypeScript 类型标注，没有运行时守卫；对嵌套数组/对象假设过强。

**正确做法**：

- 入口统一走 `isThreadEntry`；失败时跳过该条目并记录日志，不要让整页崩溃。
- 安全敏感字段走专用解析器：`parseFromSession`（Bot 级别非法则丢弃整个来源）、`parseFromChannel`、`parseFromKettuEvent`、`validateGenUiSpec`、`isDecisionOption`、`isRoutineCardFields`、`isBotGrantLevel`、`isStockHistoryQuery`、`isStockHistoryCandidate`。
- 枚举值复用集中常量，例如股票阶段用 `STOCK_SESSION_PHASES`，避免各处手写字符串。
- 对 `tool.permission.options`、`locations`、`plan.items` 等“记录级”校验字段，渲染层仍要做空值与类型防御。
- 对字符串做长度上限与控制字符检查，避免超长文本或换行注入破坏布局。

**章节来源**
- [thread.ts:528-855](file://src/shared/thread.ts#L528-L855)
- [thread.ts:759-789](file://src/shared/thread.ts#L759-L789)
- [thread.ts:1448-1490](file://src/shared/thread.ts#L1448-L1490)
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)

#### 4. `entry.update` 浅合并导致嵌套对象丢失

**症状**：只更新 `usage.used` 后，`usage.size` 变成 `undefined`；只更新 `provider.model` 后，`provider.providerId` 消失。

**原因**：`entry.update` 与 `session.update` 都是浅合并；传 `{ usage: { used: 1 } }` 会整体替换 `usage`。

**正确做法**：发送完整的嵌套对象；或在宿主侧先读出旧对象再合并后整体发送。不要期待模型做深合并。

**章节来源**
- [thread.ts:2734-2810](file://src/shared/thread.ts#L2734-L2810)

#### 5. 工具输出无限增长或换行丢失

**症状**：长时间运行的命令让线程内存暴涨；流式输出最后一行被吞；合并批次后输出错位。

**原因**：绕过 `entry.appendOutput` 直接拼接字符串；忽略 64 KiB 尾窗；没有维护 `trailingNewline`。

**正确做法**：使用 `appendToolOutput`/`cutToolOutput`/`fenceToolOutput`/`trimToolOutputDelta`；合并补丁由 `coalescePatches` 处理；向旧设备降级时用 `stripToolOutputMeta` 清除内部元数据。

**章节来源**
- [thread.ts:2878-2966](file://src/shared/thread.ts#L2878-L2966)
- [thread.ts:4034-4115](file://src/shared/thread.ts#L4034-L4115)

#### 6. 重放后卡片重复或错位

**症状**：会话恢复后，审批卡、记忆卡、Bot 卡、历史会话授权卡出现两份，或跑到线程末尾。

**原因**：Kettu 自己添加的条目缺少 `after` 锚点，或重放时没有按锚点复位。

**正确做法**：所有宿主添加的卡片都带 `after`；重放前 `thread.reset`；重放结束后按 `after` 把卡片插回。旧数据缺 `after` 时要有兼容清理策略。

**章节来源**
- [thread.ts:1130-1207](file://src/shared/thread.ts#L1130-L1207)
- [thread.ts:2408-2417](file://src/shared/thread.ts#L2408-L2417)

#### 7. 流式文本闪烁

**症状**：Agent 文本每次更新都重新挂载，光标跳动，代码块高亮重置。

**原因**：更新时生成了新的文本血缘；或渲染层用整条线程对象作为 key。

**正确做法**：保持条目 `id` 稳定；使用 `entryTextLineage` 判断文本是否真的变化；按条目选择订阅，利用 `applyPatches` 的结构共享。

**章节来源**
- [thread.ts:2956-2986](file://src/shared/thread.ts#L2956-L2986)

#### 8. 旧线程引用已停用 Agent 时被丢弃

**症状**：升级后打开旧会话，接管记录、Bot 回执、任务交付或 Routine 卡片消失；任务库中的旧 `pins`、`origin`、`stepModel` 或 `round.by` 被清洗掉。

**原因**：读取路径误用了 `isAgentId` 或默认 `stored = false` 的 `isStepPick`；这些校验只接受当前可用 Agent，因此旧记录中的已停用 Harness 身份无法通过。

**正确做法**：

- 线程条目中的持久化 Agent 身份用 `isStoredAgentId` 校验；它接受当前与已停用的 Harness，以及历史 added Agent。
- 读取工作流库 `pins` 时传 `isStepPick(pick, true)`；读取任务库的 `first.agentId`、`origin`、`stepModel`、`pins`、`round.by` 时使用 stored 口径。
- 新请求必须保持当前口径：`stepPickOf` 调用默认 `isStepPick(value)`，未通过说明该 Agent 不能用于新工作。
- 不要把“历史可读”误当成“仍可选择”：UI 不应把已停用 Agent 放回选择列表，也不应允许用它启动新会话。

**章节来源**
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)
- [thread.ts:3326-3336](file://src/shared/thread.ts#L3326-L3336)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [library.ts:183-198](file://src/agent-host/workflow/library.ts#L183-L198)
- [model.ts:435-446](file://src/agent-host/workflow/model.ts#L435-L446)
- [validate.ts:560-584](file://src/agent-host/validate.ts#L560-L584)

#### 9. 把 `stock_history_access` 当成工具结果或把候选发给模型

**症状**：渲染层试图从工具卡里找历史会话授权；模型上下文里出现用户候选列表；卡片在会话关闭后一直等待；撤销后仍能读取。

**原因**：

- `stock_history_access` 是 Kettu 自己的授权条目，不是 `tool` 条目，也不是工具调用的返回值；它由宿主在 `requestStockHistoryAccess` 中插入。
- `candidates` 明确仅供本地用户选择，不发送给模型；模型只能得到最终被授权读取的历史会话内容。
- 授权是短期凭据：`once` 按页消费且有上限，`session` 受模型/服务商/账号变化与目标删除/归档影响；`revokedReason` 记录失效原因。

**正确做法**：

- 在渲染层按 `stock_history_access` 分发，不要混入 `tool` 卡。
- 不要序列化 `candidates` 到模型上下文；只传被选中的历史会话内容。
- 回答走 `sessions.answerStockHistory`，撤销走 `sessions.revokeStockHistory`；不要自行改字段。
- 会话超时/关闭后由 `settled` 把 `decision: null` 结算为 `timeout`；撤销时宿主会写 `revoked` 与 `revokedReason`，渲染层据此显示状态。

**章节来源**
- [thread.ts:1400-1446](file://src/shared/thread.ts#L1400-L1446)
- [threads/model.ts:389-403](file://src/agent-host/threads/model.ts#L389-L403)
- [sessions.ts:5081-5105](file://src/agent-host/sessions.ts#L5081-L5105)
- [sessions.ts:5464-5520](file://src/agent-host/sessions.ts#L5464-L5520)
- [stock-history-access-entry.tsx:52-120](file://src/renderer/src/features/session/entries/stock-history-access-entry.tsx#L52-L120)

## 依赖分析

```mermaid
graph LR
    TH["thread.ts"] --> AS["ashare-stocks.ts<br/>STOCK_SESSION_PHASES"]
    TH --> TU["turn-usage.ts"]
    TH --> PC["prompt-cache.ts"]
    TH --> CX["context.ts"]
    TH --> ME["memory.ts"]
    TH --> GU["genui.ts"]
    TH --> DE["decision.ts"]
    TH --> BO["bots.ts"]
    TH --> RO["routines.ts"]
    TH --> WF["workflow.ts"]
    TH --> CO["control.ts"]
    TH --> FA["file-access.ts"]
    TH --> PM["permission-modes.ts"]
    TH --> MR["model-requests.ts"]
    TH --> BD["bot-delivery.ts"]
    TH --> MS["mcp-switch.ts"]
    TH --> SW["swarm.ts"]
    TH --> AG["agents.ts"]
    TH --> OS["output-speed.ts"]
    TH --> PL["platform.ts"]
    TH --> SC["settings-catalog.ts"]
    TH --> BR["browser.ts"]
    TH --> PR["providers.ts"]
    TP["turn-phase.ts"] --> TH
    AC["auto-compact.ts"] --> TH
    TS["thread.test.ts"] --> TH
    TS --> TU
```

**图表来源**
- [thread.ts:1-96](file://src/shared/thread.ts#L1-L96)
- [turn-phase.ts:1-5](file://src/shared/turn-phase.ts#L1-L5)
- [auto-compact.ts:1-5](file://src/shared/auto-compact.ts#L1-L5)
- [thread.test.ts:1-52](file://src/shared/thread.test.ts#L1-L52)

依赖特征：

- **以类型依赖为主**：大多数周边契约只提供 `type`，不会把实现带入渲染层；少量运行时守卫（`isTurnUsage`、`isPermissionScope`、`validateGenUiSpec`、`parseBotDelivery` 等）是必要的校验入口。
- **一个运行时枚举依赖**：`ashare-stocks.ts` 提供 `STOCK_SESSION_PHASES` 常量与 `StockSessionPhase` 类型，供 `stock_history_access` 的 `phase` 校验使用。
- **无环**：`thread.ts` 依赖更小的契约文件；这些契约不反向依赖 `thread.ts`，避免循环。`turn-phase.ts` 与 `auto-compact.ts` 反过来依赖 `thread.ts`，因此不在 `thread.ts` 的导入列表中。
- **不依赖 ACP**：协议映射层单向依赖 `thread.ts`，而不是相反。
- **身份校验双口径**：`thread.ts` 从 `agents.ts` 导入 `isStoredAgentId` 用于持久化条目；`isAgentId` 仍由 `agents.ts` 导出，供新请求与选择路径使用。工作流库与任务库的读取路径使用 `stored = true`，新请求使用默认 `false`。
- **测试依赖**：`thread.test.ts` 同时导入线程模型与 `turn-usage` 的费用函数（`estimateSessionCostFromTurns`、`hasValidSessionCost`、`resolveSessionUsageCost`、`rollupSessionCosts`），用于验证费用口径。

**章节来源**
- [thread.ts:1-96](file://src/shared/thread.ts#L1-L96)
- [thread.test.ts:47-52](file://src/shared/thread.test.ts#L47-L52)
- [turn-phase.ts:1-5](file://src/shared/turn-phase.ts#L1-L5)
- [auto-compact.ts:1-5](file://src/shared/auto-compact.ts#L1-L5)
- [ashare-stocks.ts:27-28](file://src/shared/ashare-stocks.ts#L27-L28)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

## 性能考量

| 关注点 | 现有机制 | 建议 |
| --- | --- | --- |
| 快照构建 | `threadFromSnapshot` 单次 O(N) | 冷启动一次性构建；不要在每个补丁后重建 |
| 补丁应用（渲染层） | `applyPatches` 写时复制、结构共享 | 按条目选择器订阅；避免把整个 `ThreadState` 作为组件 key |
| 补丁应用（宿主） | `applyPatchInPlace` 原地写入，避免重放 O(N²) | 仅用于宿主独占状态，不要与渲染层共享同一对象 |
| 批量发送 | `coalescePatches` 合并相邻追加/更新 | 在 flush 前合并，减少通道消息数 |
| 流式文本 | `entry.appendText` + 文本血缘 | 高频 token 不要走 `entry.update` 整体替换 |
| 命令输出 | 64 KiB 尾窗 | 超长输出依赖 `sessions.entry` 读取完整内容，分页只传摘要 |
| 分页 | `older` 游标 + `prependEntries` | 不要一次加载全线程；旧页按需读取 |
| 存储压缩 | 线程库写入路径的 gzip | 压缩不进入领域模型；避免重复压缩已压缩数据 |
| 图片/附件 | SHA-256 blob 引用 | 不要把 base64 大图反复放进补丁 |
| 历史会话候选 | 宿主本地匹配，卡片携带候选摘要 | 候选仅供本地渲染；不要随上下文发给模型，避免无谓的 token 与隐私开销 |
| 历史会话授权等待 | 120 秒上限 + `expiresAt` | 超时即结算，避免卡片长期占用等待状态 |
| 线程扫描 | 失败/重试判定为倒序 O(N) | 仅在会话空闲时对末尾页扫描；避免在流式期间频繁调用 |
| 模块体积 | 4365 行单文件 | 编译期成本可接受；阅读时按区段跳转，不要全文检索后再逐行阅读 |
| 身份兼容校验 | `isStoredAgentId` 与 `stored` 参数只是字符串/对象检查 | 读取旧记录时没有额外 I/O；不要为兼容而放宽新请求校验 |

**章节来源**
- [thread.ts:2522-2537](file://src/shared/thread.ts#L2522-L2537)
- [thread.ts:2734-2876](file://src/shared/thread.ts#L2734-L2876)
- [thread.ts:2878-2966](file://src/shared/thread.ts#L2878-L2966)
- [thread.ts:4034-4115](file://src/shared/thread.ts#L4034-L4115)
- [sessions.ts:1026](file://src/agent-host/sessions.ts#L1026)

## 排障指南

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 打开旧会话白屏 | 未通过 `isThreadEntry`，或渲染层假设字段必存在 | 在读取入口过滤非法条目并记录；对 `permission.options`、`locations`、`plan.items` 做空值防御 |
| 线程末尾状态回退 | 补丁乱序或旧批次晚到 | 按 `seq` 排序、检测缺口、必要时请求快照；重放前 `thread.reset` |
| 卡片出现两份 | 缺 `after` 锚点或重放未复位 | 补 `after`；重放后按锚点插回；清理旧数据 |
| 工具输出被截断 | 正常 64 KiB 尾窗 | 用 `sessions.entry` 读取完整条目；确认客户端是否声明摘要能力 |
| 合并补丁后输出错位 | 自定义了合并逻辑 | 使用 `coalescePatches`；不要跨 `entry.add`/`truncate` 合并 |
| 未知 kind 消失 | `isThreadEntry` 默认拒绝 | 升级客户端或增加能力标记；服务端不要假设旧客户端能渲染新 kind |
| Bot 权限异常 | `level` 非法但被保留 | 使用 `parseFromSession`/`isBotGrantLevel`；非法时丢弃整个来源 |
| 旧会话含已停用 Agent 的卡片被丢弃 | 读取路径误用 `isAgentId` 或默认 `stored=false` | 持久化字段使用 `isStoredAgentId`；任务库读取传 `stored=true`；新请求保持默认 |
| 历史会话授权卡一直等待 | 未回答且未超时，或会话未关闭 | 等待 120 秒到期或关闭会话；到期/关闭时 `settled` 把 `decision` 结算为 `timeout` |
| 历史会话授权被撤销后仍可读 | 只改了渲染层，未收回宿主授权 | 通过 `revokeStockHistoryGrant` 收回；检查 `revokedReason` 与宿主 grant 表 |
| 候选列表出现在模型上下文 | 把 `candidates` 序列化进了提示 | 只发送被授权读取的历史会话内容；候选仅本地渲染 |
| 流式文本闪烁 | 文本血缘丢失或整线程重渲染 | 检查 `entryTextLineage` 与选择器粒度 |
| 用量费用为 0 或缺失 | 只有估算来源且部分轮次无定价 | 检查 `SessionUsageCost.source`、`partial` 与逐轮 `turn_end.usage` |
| 会话卡在 `starting` | 启动/恢复失败但未进入 `failed` | 检查 `error`、`interrupted` 与宿主恢复流程 |

调试顺序建议：

1. 先看 `SessionView.status`、`error`、`interrupted`、`queuePaused`，判断是会话级还是条目级问题。
2. 再看 `PatchBatch.seq` 与最后一个成功应用的批次，确认是否有缺口。
3. 用 `isThreadEntry` 对可疑条目单独校验，定位具体失败分支（历史会话授权卡先看 `isStockHistoryQuery`/`isStockHistoryCandidate`）。
4. 若是渲染问题，检查该 kind 的分发与 `fallbackMarkdown`。
5. 若是存储问题，确认分页游标、gzip 解压与 blob 读取是否正常。
6. 若只有旧会话失败，确认持久化 Agent 身份是否走了 `isStoredAgentId`，以及任务读取是否传了 `stored=true`；同时确认新请求没有被错误放宽。
7. 若是历史会话授权问题，检查宿主的等待表、`expiresAt`、`revokedReason` 与 `settled` 结算。

**章节来源**
- [thread.ts:131-139](file://src/shared/thread.ts#L131-L139)
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)
- [thread.ts:2386-2423](file://src/shared/thread.ts#L2386-L2423)
- [threads/model.ts:389-403](file://src/agent-host/threads/model.ts#L389-L403)
- [agents.ts:164-195](file://src/shared/agents.ts#L164-L195)

## 结论

`thread.ts` 是 Kettu 的“领域真相”：它把协议差异挡在 ACP 映射层之外，用判别联合描述线程中的一切，用补丁与快照把增量更新和分页读取统一起来，并用大量运行时守卫守住来自 Agent 与磁盘的不可信输入。

理解这份文件的关键，不是记住 4365 行的每个字段，而是掌握四条主线：

1. **会话层**：`SessionView` + `SessionUsage` + 状态机，回答“现在能不能发、发了会怎样、花了多少”。
2. **条目层**：`ThreadEntry` 的 `kind` 分支，回答“线程里这条东西是什么、画在哪里”。访问授权（`surface_access`、`stock_history_access`）是 Kettu 自己的记录，不是工具调用结果；`stock_history_access` 的候选只在本地面向用户。
3. **变更层**：`Patch`/`PatchBatch`/`ThreadState`/`SessionSnapshot`，回答“如何只更新变化的部分、如何分页、如何重放”。
4. **校验层**：`is*`/`parse*`，回答“这条 JSON 能不能信、信到什么程度”。枚举尽量复用集中常量（如 `STOCK_SESSION_PHASES`）。

此外，历史兼容有明确的只读边界：线程条目、任务与 Routine 记录中的 Agent 身份用 `isStoredAgentId` 读取，使引用已停用 Harness 的旧数据仍能载入；但新请求、新选择和启动路径仍使用 `isAgentId` 或默认 `stored = false` 的 `isStepPick`，因此已停用 Agent 不会被误认为仍可用。

新增条目类型时，只要沿“定义 → 注册 → 校验 → 补丁语义 → 渲染 → 存储评估 → 测试”这条路径推进，并保持 `kind`/`id` 不可变、`after` 锚点完整、未知 kind 有降级策略、敏感列表不外发给模型，就能在不破坏旧客户端与旧数据的前提下扩展线程模型。`stock_history_access` 就是这一路径的完整实例：它把一次历史会话读取请求建模为可等待、可回答、可撤销、可超时结算，并能随历史安全载入的授权卡。

## 附录

### 术语表

| 术语 | 含义 |
| --- | --- |
| 会话（Session） | 用户与某个 Agent 在一个项目中的一次持续交互；由 `SessionView` 描述 |
| 线程（Thread） | 会话内按顺序排列的条目序列；由 `ThreadEntry` 与 `ThreadState` 描述 |
| 条目（Entry） | 线程中的一个元素，以 `kind` 判别 |
| 补丁（Patch） | 对线程或会话的一次增量变更 |
| 补丁批（PatchBatch） | 带 `sessionId` 与 `seq` 的一组补丁 |
| 快照（Snapshot） | 冷启动或恢复时使用的会话 + 最新一页线程 + 游标 |
| 重放锚点（`after`） | Kettu 条目在 Agent 回放中的前一条条目 id |
| 摘要（Digest） | 过长工具输出的占位描述，完整内容用 `sessions.entry` 读取 |
| 摘要设备（`TOOL_DIGESTS_FEATURE`） | 声明自己能读摘要而非完整工具输出的客户端 |
| 部分状态（partial） | 只持有最新页的 `ThreadState`，旧页上的补丁被跳过 |
| 侧聊（Side Chat） | 会话旁边的问答，不属于主线程对话 |
| 子代理（Subagent） | 由父会话启动的子会话，以 `subagent` 条目与 `SubagentInfo` 表示 |
| 已停用 Agent（stored） | 历史记录中引用、但当前不能新建或运行的一种 Agent 身份；由 `isStoredAgentId` 校验，读取旧线程/任务时仍可通过 |
| stored 口径 | `isStepPick(value, stored = true)` 等读取旧记录时的校验方式；允许已停用 Harness，但不表示仍可选择 |
| 历史会话读取授权（`stock_history_access`） | 股票研究会话中 Agent 请求读取另一条历史股票会话的本地授权记录；非工具结果，候选仅本地 |
| 历史会话候选（`candidates`） | 宿主按查询条件在本地匹配出的历史会话摘要，仅供用户选择，绝不发送给模型 |
| 会话阶段（`StockSessionPhase`） | 股票会话阶段 `pre`/`intraday`/`post`/`event`，定义于 `STOCK_SESSION_PHASES` |
| 授权撤销原因（`revokedReason`） | `user`/`model_changed`/`provider_changed`/`account_changed`/`target_deleted`/`target_archived`/`caller_closed` |

### 扩展检查清单

- [ ] 新 `kind` 已加入 `ThreadEntry` 联合。
- [ ] 已新增 `is*` 守卫并在 `isThreadEntry` 中分支。
- [ ] 字符串有长度上限，枚举闭合，数值有限且在范围内。
- [ ] 枚举复用集中常量（如 `STOCK_SESSION_PHASES`），不手写重复集合。
- [ ] 宿主添加的条目带 `after` 锚点。
- [ ] 已明确 `entry.add`/`entry.update`/`entry.appendText` 的适用语义。
- [ ] 渲染层所有按 `kind` 分发的位置都已覆盖。
- [ ] 旧客户端/手机的降级文本已提供。
- [ ] 存储 schema、分页、gzip、blob 影响已评估。
- [ ] 若条目带“仅供本地选择”的列表，已确认它不会被发送给模型。
- [ ] 若条目有等待态，已确认会话结束时 `settled` 会把它结算为终态。
- [ ] 若条目保存 Agent 身份，读取旧记录使用 `isStoredAgentId`，而不是 `isAgentId`。
- [ ] 若读取旧任务/工作流，`pins`、`origin`、`stepModel`、`round.by` 使用 `stored = true`。
- [ ] 新请求仍使用 `isAgentId` 或默认 `stored = false` 的 `isStepPick`，没有因历史兼容而放宽能力。
- [ ] `thread.test.ts` 覆盖守卫、补丁、分页、重放与兼容；宿主流程在 `sessions.test.ts` 覆盖等待、超时与撤销。
- [ ] 未把 ACP 原始结构写入线程或数据库。

**章节来源**
- [thread.ts:1004-1128](file://src/shared/thread.ts#L1004-L1128)
- [thread.ts:1400-1490](file://src/shared/thread.ts#L1400-L1490)
- [thread.ts:2386-2423](file://src/shared/thread.ts#L2386-L2423)
- [thread.ts:3259-4100](file://src/shared/thread.ts#L3259-L4100)
- [threads/model.ts:389-403](file://src/agent-host/threads/model.ts#L389-L403)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [thread.test.ts:1-52](file://src/shared/thread.test.ts#L1-L52)