# Bot、工作流、例行任务、用量、记忆与协作领域模型

<cite>
**本文引用文件**
- [bots.ts](file://src/shared/bots.ts)
- [bot-grants.ts](file://src/shared/bot-grants.ts)
- [bot-mcp-grants.ts](file://src/shared/bot-mcp-grants.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [bot-needs-you.ts](file://src/shared/bot-needs-you.ts)
- [bot-open-targets.ts](file://src/shared/bot-open-targets.ts)
- [bot-session-mentions.ts](file://src/shared/bot-session-mentions.ts)
- [bot-settings-sections.ts](file://src/shared/bot-settings-sections.ts)
- [bot-sidebar-state.ts](file://src/shared/bot-sidebar-state.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [routines.ts](file://src/shared/routines.ts)
- [usage.ts](file://src/shared/usage.ts)
- [memory.ts](file://src/shared/memory.ts)
- [board.ts](file://src/shared/board.ts)
- [swarm.ts](file://src/shared/swarm.ts)
- [session-groups.ts](file://src/shared/session-groups.ts)
- [attention.ts](file://src/shared/attention.ts)
- [pending-requests.ts](file://src/shared/pending-requests.ts)
- [files.ts](file://src/shared/files.ts)
- [attachments.ts](file://src/shared/attachments.ts)
- [browser.ts](file://src/shared/browser.ts)
- [signins.ts](file://src/shared/signins.ts)
- [control.ts](file://src/shared/control.ts)
- [file-access.ts](file://src/shared/file-access.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
</cite>

## 目录
1. [引言](#引言)
2. [领域模型总览](#领域模型总览)
3. [Bot 领域模型](#bot-领域模型)
4. [工作流领域模型](#工作流领域模型)
5. [例行任务领域模型](#例行任务领域模型)
6. [用量领域模型](#用量领域模型)
7. [记忆领域模型](#记忆领域模型)
8. [协作与运行时模型](#协作与运行时模型)
9. [依赖关系分析](#依赖关系分析)
10. [完整实现示例](#完整实现示例)
11. [边界与范围](#边界与范围)
12. [常见问题](#常见问题)
13. [结论](#结论)

## 引言

本文描述 Kettu 中与自动化、Bot 和协作相关的共享领域模型。这些模型集中在 `src/shared` 目录，是主进程、预加载层、智能体宿主、插件宿主、渲染层与工具链共同依赖的"契约层"：同一份类型与纯函数既用于持久化校验，也用于界面渲染与运行时决策。

对非技术读者，可以把这一层理解为"业务规则词典"：

- 定义"一个 Bot 能做什么、做到什么程度"（授权等级、目标电脑、渠道、Webhook）。
- 定义"一次 Bot 工作从哪来、现在处于什么状态、结果如何交付"（请求、状态机、投递与回执）。
- 定义"任务如何被编排"（工作流图、任务节点、交付物、差异）。
- 定义"何时自动运行"（例行任务）、"消耗了多少"（用量）、"记住了什么"（记忆）。
- 定义"人和多个智能体如何协作"（看板、群组、关注信号、待处理请求）。

需要强调三点边界：

1. 本文只覆盖当前仓库实际保留的代码契约；已移除的终端、文件树、远端 Host、Daemon 与自动更新能力不在本文描述范围内。
2. Bot 档案、记忆、用量记录、工作流与例行任务配置均为本地文件或本地状态，不依赖远端服务。
3. 如果工作区中存在股票档案、交易预案、研究论点或研究摘要，它们同样是本地 JSON/Markdown 文件，相关内容不构成投资建议。

## 领域模型总览

下图展示共享契约层与各运行层之间的关系。箭头表示"依赖/消费"，不代表网络调用。

```mermaid
graph TB
    subgraph "插件层"
        Plugin["插件声明 Bot 频道"]
    end
    subgraph "共享契约层 src/shared"
        Bots["bots.ts 与 bot-* 模块"]
        Workflow["workflow.ts / workflow-ast.ts / workflow-diff.ts"]
        Routine["routines.ts"]
        Usage["usage.ts"]
        Memory["memory.ts"]
        Collab["board.ts / swarm.ts / session-groups.ts / attention.ts / pending-requests.ts"]
        RuntimeCommon["files.ts / attachments.ts / browser.ts / signins.ts / control.ts / file-access.ts / permission-modes.ts"]
    end
    subgraph "主进程 src/main"
        Main["持久化、调度、IPC、权限结算"]
    end
    subgraph "运行时 src/agent-host"
        Agent["会话、任务与工具执行"]
    end
    subgraph "界面 src/renderer"
        UI["Bot 页、工作流编辑器、用量与记忆视图"]
    end
    subgraph "预加载 src/preload"
        Preload["类型安全的桥接"]
    end
    Plugin --> Bots
    Bots --> Main
    Workflow --> Main
    Routine --> Main
    Memory --> Main
    Usage --> Main
    Collab --> Main
    Bots --> Agent
    Workflow --> Agent
    Memory --> Agent
    Bots --> UI
    Workflow --> UI
    Usage --> UI
    Memory --> UI
    Collab --> UI
    RuntimeCommon --> UI
    Main --> Preload
    Preload --> UI
```

**图表源码**
- [bots.ts](file://src/shared/bots.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [routines.ts](file://src/shared/routines.ts)
- [usage.ts](file://src/shared/usage.ts)
- [memory.ts](file://src/shared/memory.ts)
- [pending-requests.ts](file://src/shared/pending-requests.ts)

这些模块的共同设计原则是：

- **纯类型与纯函数优先**：共享层不直接访问磁盘或网络，便于主进程、渲染层与测试共用同一套判定。
- **判别联合（discriminated union）表达状态**：例如 Bot 授权、请求状态、待处理事项、投递步骤，都通过 `kind` 或状态字段区分，避免"字段组合爆炸"。
- **解析与规范化分离**：外部输入先经过 `isXxx`/`parseXxx`/`normalizeXxx`，再进入领域对象，坏数据被丢弃而不是污染状态。
- **旧字段只做兼容读取**：如 `authorizedHosts`、`targetMode`、`scope`、`mainSessionId` 仍可能出现在视图中，但真实来源是新字段或派生计算结果。

**本节源码**
- [bots.ts:1-30](file://src/shared/bots.ts#L1-L30)
- [bot-grants.ts:1-24](file://src/shared/bot-grants.ts#L1-L24)
- [bot-needs-you.ts:1-20](file://src/shared/bot-needs-you.ts#L1-L20)
- [bot-sidebar-state.ts:1-12](file://src/shared/bot-sidebar-state.ts#L1-L12)

## Bot 领域模型

### Bot、BotView 与对话模型

`Bot` 是持久化在 `<用户数据目录>/bots/<botId>/bot.json` 中的配置对象，`ROLE.md` 保存角色说明。`BotView` 是发送给客户端的完整视图，在 `Bot` 之上叠加角色正文、派生授权视图与实时聚合计数。

| 字段分组 | 代表字段 | 说明 |
|---|---|---|
| 身份 | `id`、`name`、`handle`、`description`、`avatar` | `handle` 为小写唯一标识，用于 @ 提及与渠道路由；头像支持折纸预设、字母牌与本地图片三种形态 |
| 运行 | `agentId`、`model`、`effort` | 指定驱动 Bot 主对话的智能体与模型参数 |
| 授权 | `grants`、`limits`、`paused`、`chatLevel` | `grants` 是资源级授权；`limits` 是防跑飞限额；`chatLevel` 是新对话默认等级 |
| 对话 | `mainSessionId`、`defaultChatId`、`chats` | 多对话模型；`mainSessionId` 为兼容旧客户端而镜像默认对话的会话 |
| 渠道与触发 | `channels`、`webhooks` | 外部渠道绑定与 Webhook 入口 |
| 协作 | `notify`、`collab` | 通知开关、是否接受其他 Bot 交接、是否私有 |
| 来源与活跃 | `createdBy`、`lastWorkAt`、`idleDismissedAt`、`unread` | 创建溯源、最近工作、空闲提醒忽略、未读标记 |
| 时间 | `createdAt`、`updatedAt` | 创建与更新时间 |

`BotView` 额外提供：

- `roleMarkdown` 与 `roleHash`：角色正文及其 SHA-256 哈希，用于写回时做冲突保护。
- `authorizedHosts`、`targetMode`、`targets`、`scope`、`ownerPermissionMode`：由 `grants` 派生的兼容视图。
- `status`、`unread`、`activeCount`、`needsYouCount`、`pendingHostCount`、`todayCount`、`memoryCount`、`lastActivityAt`：实时聚合。
- `webhookBaseUrl`、`webhookSource`、`webhookDeliveries`：Webhook 地址与最近调用。
- `channelReplies`、`handoffs`、`grantAsks`、`pausedCalls`：等待主人发送的群回复、交接链、授权卡、暂停期间被拒的调用。

`BotStatus` 的视觉优先级在类型注释中写作 `needs_you > running > paused > idle`；侧栏实时计算则在 Bot 暂停时直接返回 `paused`，其余情况按 `needs_you > running > idle` 判定。两处语义需要一起理解：暂停是用户显式动作，优先级最高；在未暂停时，"需要你"优先于"运行中"。

对话模型如下：

| 对话类型 | `kind` | 是否可作为默认对话 | 说明 |
|---|---|---|---|
| 主对话 | `main` | 是 | 每个 Bot 的核心协调对话 |
| 用户新开对话 | `user` | 是 | 用户手动创建的独立对话 |
| 渠道对话 | `channel` | 否 | 外部渠道私聊或群聊；群聊属于"外部对话" |

关键规则：

- 每个对话都是独立的 `bot_main` 会话，拥有自己的上下文；Bot 的角色、记忆、工作区、授权与任务列表由所有对话共享。
- 默认对话只从"未归档的 `main`/`user` 对话"中选；渠道对话永不成为默认对话。
- 默认对话的解析顺序为：显式 `defaultChatId` → 与 `mainSessionId` 对应的未归档对话 → 旧数据中的 `main` 对话 → 最近更新的未归档个人对话。
- 渠道对话通过"渠道键 + 平台聊天 ID"定位，重新连接后仍能找回同一条对话。
- 私聊渠道对话（`direct` 为真）不视为"外部对话"；群聊或主题对话属于外部对话，按入口上限运行，不能交接给其他 Bot，只能通过主人的确认卡写入记忆。
- 对话等级由 `botChatLevel` 计算：先取对话自身等级或 Bot 的 `chatLevel`（缺省为 `commands`），再按对话上限夹取。外部对话的上限来自渠道绑定的 `maxLevel`，缺省为 `read`；其他对话上限为 `full`。

`BotSessionRef` 是会话摘要上携带的 Bot 归属元数据：

| 字段 | 含义 |
|---|---|
| `botId` | 所属 Bot |
| `role` | `main` 表示 Bot 协调对话，`work` 表示派发工作或外部工作 |
| `requestId` | 关联的 Bot 请求 |
| `visibility` | `bot_private` 或 `project`，决定会话在项目视图中的可见性 |
| `sourceKind` | 触发来源；外部来源会触发记忆写入确认 |
| `homeHostId`、`botName`、`botHandle` | 展示与路由辅助信息 |

`botSessionTitle` 会把 Bot 名称与标题组合成"名称 · 标题"的形式，名称优先使用 Bot 当前名称，而不是会话创建时的旧名称。

**本节源码**
- [bots.ts:76-93](file://src/shared/bots.ts#L76-L93)
- [bots.ts:826-1104](file://src/shared/bots.ts#L826-L1104)
- [bots.ts:1188-1292](file://src/shared/bots.ts#L1188-L1292)
- [bots.ts:1802-1830](file://src/shared/bots.ts#L1802-L1830)

### 授权模型：BotGrantLevel、入口上限与目标策略

Bot 的授权不是单一开关，而是"资源 + 等级 + 入口上限 + 会话上限"的组合。

`BotGrantLevel` 有四个等级，排序从低到高：

| 等级 | 排序 | 可做的事 | 映射到 `PermissionScope.level` | 项目内是否需要独立工作树 |
|---|---|---|---|---|
| `read` | 0 | 只读查看 | `read` | 否 |
| `write` | 1 | 修改文件，不执行命令 | `edit` | 是 |
| `commands` | 2 | 修改文件并执行命令 | `commands` | 是 |
| `full` | 3 | 不受限 | 不映射（`full` 自身） | 是 |

补充规则：

- Bot 自己的工作区默认以 `commands` 等级运行（`BOT_WORKSPACE_LEVEL`）。
- 在 Bot 自己的工作区、或授权的非项目额外文件夹中运行时不创建独立工作树；项目内的非只读工作才需要工作树。
- `scopeOfLevel` 生成的权限范围总是 `web: true`，因为网络访问不是授权等级的一部分，Web 访问始终开启。

`BotGrant` 是判别联合：

| `kind` | 关键字段 | 语义 |
|---|---|---|
| `project` | `hostId`、`path`、`name`、`level` | 授权某个已登记项目 |
| `folder` | `hostId`、`path`、`name`、`level` | 授权某个非项目文件夹 |
| `mcp_tool` | `server`、`tool`、`grantedAt` | 只授权一个具体的 MCP 工具 |

`hostId` 为 `null` 表示 Bot 所在的这台电脑。授权总数上限为 `BOT_MAX_GRANTS`（200）。规范化时会：

- 丢弃格式不合法的授权；
- 去除多余空白；
- 同一资源只保留最后一条（后写覆盖先写）；
- 超过上限的新授权被丢弃。

目标策略由三层构成：

| 概念 | 取值 | 说明 |
|---|---|---|
| 目标模式 | `local`、`selected`、`all` | 新 Bot 默认 `local`，只允许本机已登记项目 |
| 电脑项目模式 | `all_projects`、`selected_projects` | 指定某台电脑是全部项目还是选中项目 |
| 额外文件夹访问 | `read`、`write` | 新添加额外文件夹默认只读 |
| 未授权目标策略 | `ask`、`deny` | 默认 `ask`，弹出即时授权卡 |

额外文件夹在加入前会做安全检查，拒绝码包括：非法路径、非绝对路径、根目录、系统目录、用户主目录、密钥目录、Kettu 数据目录、不存在、不是目录、电脑离线、电脑不存在、检查失败。这样可以防止 Bot 被授权到高危位置。

授权判定的核心函数：

| 函数 | 作用 |
|---|---|
| `grantLevelForTarget` | 计算某个项目或文件夹实际获得的最高等级；一次性授权没有等级时按只读处理 |
| `highestGrantLevel` | 返回所有项目/文件夹授权中的最高等级 |
| `minGrantLevel` | 取多个等级中的最低值，用于层层夹取 |
| `entryCeiling` | 计算一次工作的入口上限 |
| `botChatCeiling` | 计算一个对话的上限 |
| `botChatLevel` | 计算对话实际运行等级并夹取 |
| `botTurnLevel` | 计算 Bot 在用户会话中发一句话时允许的等级，并判断是否需要降级 |
| `grantNotHeldBy` / `widerGrantIndices` | 判断提议的授权是否超出持有者自身权限，用于交接与创建 Bot 时的越权提示 |
| `botWorktreeForLevel` | 判断某等级是否需要独立工作树 |

入口上限的规则非常关键：

| 入口 | 上限 |
|---|---|
| 主人本人（主对话、@ 提及） | `full` |
| 用户自己的例行任务 | `full` |
| 其他 Bot 或会话交接 | 调用方等级 |
| 外部渠道 | 渠道或 Webhook 配置的 `maxLevel`，缺省 `read` |
| Webhook | Webhook 配置的 `maxLevel`，缺省 `read` |

因此"外部渠道默认只读"不是靠 UI 约束，而是 `entryCeiling` 的缺省值。用户可以在渠道或 Webhook 上显式放开到更高等级，但不会超过 Bot 自身的资源授权。

下图展示一次 Bot 工作从入口到执行的等级夹取流程。

```mermaid
flowchart TD
    Start(["收到一次 Bot 工作请求"]) --> Entry{"入口类型"}
    Entry -->|"主人或例行任务"| Full["入口上限 = full"]
    Entry -->|"外部渠道或 Webhook"| External["入口上限 = 配置的 maxLevel，缺省 read"]
    Entry -->|"其他 Bot 交接"| Handoff["入口上限 = 调用方等级"]
    Full --> ChatCheck{"是否外部群聊对话"}
    External --> ChatCheck
    Handoff --> ChatCheck
    ChatCheck -->|"是"| ChatExternal["对话上限 = 渠道 maxLevel，缺省 read"]
    ChatCheck -->|"否"| ChatFull["对话上限 = full"]
    ChatExternal --> GrantLookup["查找目标授权与一次性授权"]
    ChatFull --> GrantLookup
    GrantLookup --> Covered{"目标被授权覆盖"}
    Covered -->|"否"| Policy{"未授权目标策略"}
    Policy -->|"ask"| AskCard["弹出即时授权卡"]
    Policy -->|"deny"| Deny["拒绝"]
    Covered -->|"是"| Compose["取入口上限、对话上限、资源授权的较低者"]
    AskCard --> Compose
    Compose --> Turn{"是否在用户现有会话中发言"}
    Turn -->|"是"| Clamp["按会话模式再夹取"]
    Turn -->|"否"| Worktree["按等级决定是否创建工作树"]
    Clamp --> Worktree
    Worktree --> Run(["进入请求队列或执行"])
```

**图表源码**
- [bot-grants.ts:25-80](file://src/shared/bot-grants.ts#L25-L80)
- [bot-grants.ts:176-275](file://src/shared/bot-grants.ts#L176-L275)
- [bots.ts:263-392](file://src/shared/bots.ts#L263-L392)
- [bots.ts:1006-1063](file://src/shared/bots.ts#L1006-L1063)

**本节源码**
- [bots.ts:263-392](file://src/shared/bots.ts#L263-L392)
- [bots.ts:631-723](file://src/shared/bots.ts#L631-L723)
- [bots.ts:1006-1063](file://src/shared/bots.ts#L1006-L1063)
- [bot-grants.ts:25-80](file://src/shared/bot-grants.ts#L25-L80)
- [bot-grants.ts:82-142](file://src/shared/bot-grants.ts#L82-L142)
- [bot-grants.ts:176-312](file://src/shared/bot-grants.ts#L176-L312)

### MCP 工具级授权

除项目与文件夹外，Bot 还可以只授权"某个 MCP 服务器的某个具体工具"。这类授权不产生通配权限，也不会把"代码执行"或"批量调用"折叠成永久授权。

授权身份是 `server + tool` 的精确组合。解析器接受以下形式：

| 输入形式 | 示例 | 说明 |
|---|---|---|
| 直接 MCP 工具名 | `mcp__server__tool` | 最常见形式 |
| 冒号形式 | `server: tool` | 仅在工具类型为 `other` 时解析，避免把 URL 误判为服务器名 |
| Kettu 网关转发 | `call_kettu_tool` | 仅当它转发到第三方 MCP 服务器时才算；转发到 Kettu 内置工具不算 |
| 单工具路由器 | `call_tool`、`invoke_tool` 等 | 必须能从参数中解析出一个具体目标工具 |

被明确拒绝的形式：

| 形式 | 原因 |
|---|---|
| `run_code`、`execute_code`、`eval`、`code_mode` 等 | 可执行任意代码，不能变成永久通配授权 |
| `call_tools`、`batch_call`、`multi_tool_use`、`parallel_call` 等 | 一次调用多个工具，无法绑定到单一身份 |
| 带 `tools`、`calls`、`batch`、`steps`、`code`、`script` 等批量载荷的路由调用 | 可能隐藏多工具行为 |
| Kettu 自身内置工具 | 由 Kettu 的权限卡与授权等级管理，不走 Bot MCP 授权 |
| 通配符或无法解析出具体工具的路由调用 | 无法保证"只授权一个工具" |

`BotGrant` 中的 `mcp_tool` 与项目授权共享 `BOT_MAX_GRANTS` 上限。`grantNotHeldBy` 与 `widerGrantIndices` 会检查提议者是否自身持有该 MCP 工具授权，从而在"Bot 建议创建另一个 Bot"时提示越权。

**本节源码**
- [bot-mcp-grants.ts:1-259](file://src/shared/bot-mcp-grants.ts#L1-L259)
- [bot-grants.ts:314-357](file://src/shared/bot-grants.ts#L314-L357)
- [bots.ts:367-395](file://src/shared/bots.ts#L367-L395)

### 渠道、绑定与插件 Bot 频道

Bot 可以接入插件提供的外部聊天渠道。这里有三层对象，必须区分：

| 层 | 对象 | 作用 |
|---|---|---|
| 渠道声明 | `BotChannelView` | 插件声明的全局频道快照：名称、图标、能力、如何 @、缺少哪些必填设置 |
| 主机级配置 | `BotChannelConfig` | 跨所有 Bot 共享的配置：是否启用、默认 Bot、主人账号、是否允许群提及、允许的群列表 |
| Bot 级绑定 | `BotChannelBinding` | 单个 Bot 在该渠道上的开关、回复方式、回复长度、路由范围、最高等级、起始智能体、工作项目 |

`BotChannelBinding` 的关键字段：

- `enabled`：是否对该 Bot 启用。
- `replyMode`：群聊回复如何回到渠道；缺省时先审阅再发送。私聊始终直接发送。
- `replyLength`：回复长度策略；群聊缺省为摘要。
- `scope`：渠道自定义的路由范围，例如代码托管平台的 `owner/repo`。
- `maxLevel`：该渠道允许的最高授权等级，缺省 `read`，用户可按需放开。
- `start`：新对话使用的智能体、模型、推理强度与权限模式。
- `project`：群聊工作所在的电脑与项目；缺省使用 Bot 自己的工作区。

`BotChannelBindingPatch` 用于局部更新：给出的字段替换旧值；`start` 或 `project` 传 `null` 表示清除。这种"三态"（未提供 / 提供值 / 显式清除）是变更接口的关键约定。

渠道运行模式由 `channelModeOf` 决定：缺少 `mode` 的旧主机按 `shared` 处理，即所有 Bot 共享一个连接；新主机可以按 Bot 建立独立连接。

插件 Bot 频道的接入链路如下：

```mermaid
sequenceDiagram
    participant Plugin as "插件 Bot 频道"
    participant Host as "主进程"
    participant Bot as "Bot 渠道绑定"
    participant Req as "BotRequest"
    participant Client as "桌面或移动客户端"
    Plugin->>Host: "声明频道能力、设置字段与主人身份规则"
    Host->>Bot: "生成 BotChannelView，并按 channelKey 建立绑定"
    Host->>Client: "广播渠道快照与连接状态"
    Plugin->>Host: "收到外部消息或事件"
    Host->>Bot: "解析 channelKey、chatId、threadId、发送者"
    Bot->>Req: "创建 source.kind 为 channel 的请求"
    Req->>Host: "按入口上限、渠道 maxLevel 与资源授权夹取等级"
    Host-->>Plugin: "通过投递回执返回结果或等待群回复审阅"
```

渠道连接状态由 `BotChannelConnectionState` 表示：`off`、`connecting`、`connected`、`reconnecting`、`error`。每个 Bot 的独立连接还会展示：

- `identity`：平台侧身份，例如机器人账号或应用 ID。
- `fields`：非机密的凭据字段，仅用于展示。
- `set`：已设置的凭据键名，绝不包含凭据值。
- `active`：渠道已启用且凭据齐全。
- `conflict`：平台报告同一机器人账号在别处也在收消息。
- `owners`：被配对为"主人"的账号。
- `pairingCode`：6 位配对码及过期时间。
- `groups`：机器人被提及的群及其状态：`joined`、`declined`、`asking`。

群状态中的 `asking` 表示机器人在某个群被提及，但还在等主人决定是否加入；此时会记录提问者、原文与时间。

安全约定：

- 渠道凭据不写入 `bot.json` 明文，秘密保存在本机密钥存储中。
- `BotChannelView` 只暴露非机密字段与"已设置的键名"。
- 发送者标签仅用于展示，绝不用于鉴权；鉴权只认配对后的主人账号 ID。

**本节源码**
- [bots.ts:90-262](file://src/shared/bots.ts#L90-L262)
- [bots.ts:101-124](file://src/shared/bots.ts#L101-L124)
- [bots.ts:127-199](file://src/shared/bots.ts#L127-L199)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)

### BotRequest 与状态机

`BotRequest` 是主电脑上记录的一次 Bot 工作派发。它既用于在线派发，也用于目标电脑离线时的待处理项。

主要字段分组：

| 分组 | 代表字段 | 说明 |
|---|---|---|
| 身份 | `id`、`botId`、`title`、`prompt` | 请求标识、所属 Bot、标题与提示词 |
| 来源 | `source` | 来源种类与路由信息 |
| 目标 | `targetHostId`、`targetHostName`、`targetPlatform`、`projectPath`、`projectName` | 目标电脑与项目；`null` 表示本机 |
| 目标类型 | `workspace`、`extraFolder`、`folderAccess` | Bot 工作区、额外文件夹及其访问级别 |
| 执行 | `agentId`、`model`、`effort`、`scope`、`permissionMode`、`level`、`worktree`、`branch`、`sessionId` | 实际执行参数与会话 |
| 授权 | `once`、`requestedMode`、`serviceTier`、`repositories` | 一次性授权、显式模式、服务等级、多仓库选择 |
| 状态 | `status`、`summary`、`error`、`dedupKey` | 生命周期、结果摘要、去重键 |
| 时间 | `createdAt`、`startedAt`、`endedAt`、`workedMs` | 创建、开始、结束与实际工作时长 |
| 等待 | `waitingSince`、`waitingUserSince`、`askedAt`、`releasedAt` | 等电脑、等用户、卡片时间、释放槽位时间 |
| 中断 | `cutAt`、`reconnectedAt`、`interruptions` | 电脑断开与重连 |
| 重试 | `taskId`、`attempt`、`supersededBy` | 同一任务的多轮尝试 |
| 排队 | `waitsFor`、`waitsForWriter`、`queuedSince`、`queueAt` | 前置依赖、同目录写入等待、排队时间与插队位置 |
| 原位执行 | `inPlace` | 不使用工作树，直接修改文件夹 |
| 升级 | `waitingTitle`、`escalatedEntryId`、`escalatedSessionId` | 等待用户时卡片所在会话 |
| 交付 | `delivery` | 代码变更的投递与回执 |

状态取值：

| 状态 | 含义 | 是否占用并发槽位 | 是否属于工作状态集合 |
|---|---|---|---|
| `received` | 已接收，尚未排队或派发 | 否 | 是 |
| `queued` | 排队等待槽位 | 否 | 是 |
| `waiting_host` | 等待目标电脑上线，一天后过期 | 否 | 否 |
| `running` | 正在运行 | 是 | 是 |
| `waiting_user` | 等待用户审批 | 是 | 是 |
| `approval_timeout` | 审批超时，槽位已释放，但卡片仍开启 | 否 | 否 |
| `delivered` | 完成并投递 | 否 | 否 |
| `failed` | 失败 | 否 | 否 |
| `cancelled` | 取消 | 否 | 否 |
| `expired` | 过期 | 否 | 否 |

终态集合为 `delivered`、`failed`、`cancelled`、`expired`。工作集合为 `received`、`queued`、`running`、`waiting_user`。

状态流转示意：

```mermaid
stateDiagram-v2
    [*] --> received
    received --> queued : 进入队列
    received --> waiting_host : 目标电脑离线
    waiting_host --> queued : 目标电脑上线
    queued --> running : 获得并发槽位
    queued --> cancelled : 用户取消
    queued --> expired : 排队超过 24 小时
    running --> waiting_user : 请求用户审批
    waiting_user --> running : 用户批准
    waiting_user --> approval_timeout : 超过 30 分钟
    approval_timeout --> running : 用户稍后批准
    approval_timeout --> expired : 超过 24 小时
    running --> delivered : 完成并交付
    running --> failed : 执行失败
    running --> cancelled : 用户取消
    delivered --> [*]
    failed --> [*]
    cancelled --> [*]
    expired --> [*]
```

来源种类与入口上限直接相关：

| `source.kind` | 来源 | 是否属于"主人来源" | 入口上限 |
|---|---|---|---|
| `main` | Bot 主对话或用户的普通会话 | 是 | `full` |
| `mention` | 在普通会话中 @ 提及 Bot | 是 | `full` |
| `routine` | 用户自己的例行任务 | 是 | `full` |
| `handoff` | 其他 Bot 或会话交接 | 否 | 调用方等级 |
| `channel` | 外部聊天渠道 | 否 | 渠道 `maxLevel`，缺省 `read` |
| `webhook` | 外部 Webhook | 否 | Webhook `maxLevel`，缺省 `read` |

`BotRequestSource` 还携带路由所需的外部信息：`channelKey`、`channelTitle`、`channelShortLabel`、`deliveryId`、`chatId`、`threadId`、`messageId`、`senderLabel`、`webhookId`、`webhookKey`、`handoffId`、`routineId`、`runId`、`asked`、`externalUrl`、`repliedAt`。其中 `senderLabel` 只用于展示，不参与鉴权。

排队与配额规则：

- 单个 Bot 队列上限为 `BOT_QUEUE_MAX`（20）；更多请求不会被接收。
- 排队超过 `BOT_QUEUE_EXPIRE_MS`（24 小时）会过期。
- 排队顺序由 `queueAt`（被用户置顶时）或 `createdAt` 决定，`compareBotQueue` 按此排序。
- `waitsFor` 表示在某个前置工作完成前不占槽位；若前置工作未完成即结束，则本次失败。
- `waitsForWriter` 表示同一文件夹内已有原位写入工作，必须等它结束。
- 每日限额只统计"已开始或尚未终态"的请求；排队中被取消、从未开始的请求不计入。
- 审批释放槽位的时限为 `BOT_APPROVAL_RELEASE_MS`（30 分钟）；卡片最长保留 `BOT_APPROVAL_EXPIRE_MS`（24 小时）。
- 等待目标电脑上线的请求在 `waitingSince` 之后一天过期。
- 每个 Bot 最多保留 `BOT_KEPT_TRIGGERED_SESSIONS`（100）个触发类工作会话。

审批展示与路由：

- `isBotRequestAwaitingApproval` 在请求未归档、状态为 `waiting_user`，或状态为 `approval_timeout` 但仍有升级卡片时返回真。
- `resolveBotWorkPermissionDisplay` 决定审批卡是"就地渲染"还是"Bot 正在处理"。
- 若 Bot 与工作会话不在同一台电脑，审批响应会发往 `escalatedSessionId`，由 Bot 所在电脑统一结算并发槽位与已持有答案。
- 若 Bot 列表已加载但仍找不到请求，则允许就地审批，避免跨电脑未连接时卡死。

多次尝试：

- `taskId` 指向任务的首次尝试；`attempt` 从 2 开始；`supersededBy` 指向取代它的后续尝试。
- `groupBotAttempts` 把同一任务的最新尝试作为主行，把历史尝试挂在下面，按尝试序号倒序展示。
- 只有最新尝试被视为结果，避免返工后误命中旧的终态记录。

**本节源码**
- [bots.ts:1399-1612](file://src/shared/bots.ts#L1399-L1612)
- [bots.ts:1613-1755](file://src/shared/bots.ts#L1613-L1755)
- [bots.ts:1422-1462](file://src/shared/bots.ts#L1422-L1462)
- [bot-grants.ts:227-275](file://src/shared/bot-grants.ts#L227-L275)

### BotDelivery：投递与回执

`BotDelivery` 描述"工作会话检查完自己的改动后，如何把改动交付出去"。它只描述交付，不描述工作本身。

步骤按固定顺序推进：

| 步骤 | 含义 | 可携带信息 |
|---|---|---|
| `push` | 推送分支 | 无额外字段 |
| `pr` | 创建或更新合并请求 | `pr` 编号 |
| `ci` | 等待检查 | `passed` 与 `total` |
| `merge` | 合并 | `into` 目标分支 |
| `cleanup` | 清理工作树 | 无额外字段 |

每一步的状态为 `todo`、`running`、`done`、`failed`。`orderedSteps` 会按固定顺序重排，保证展示稳定。

`BotDelivery` 字段：

| 字段 | 含义 |
|---|---|
| `summary` | 一行交付摘要，最多 200 字符 |
| `checks` | 交付前运行的检查项，最多 8 项，每项含名称、是否通过、数量 |
| `checksMs` | 检查耗时 |
| `rule` | 角色文件为该项目给出的交付规则，最多 300 字符；没有规则时为 `null` |
| `steps` | 规则要求的步骤 |
| `base` | 变更切出的基线分支 |
| `added`、`removed`、`files` | 变更统计 |
| `held` | 用户要求先不要合并 |
| `choice` | 用户选择：`discard`、`push_pr`、`merge` |
| `cleanedAt` | 合并或丢弃后清理工作树的时间 |
| `empty` | 工作树没有留下改动，无可交付内容 |
| `stoppedAt` | 回合结束时仍有步骤未完成，改动仍在工作树中 |
| `reportedAt` | 上报时间 |

交付卡允许的动作是：

- `discard`：丢弃改动。
- `push_pr`：推送并创建合并请求。
- `merge`：合并。
- `hold`：暂缓合并。
- `continue`：继续推进后续步骤。

"等待用户"的判定：

- 角色文件没有给出规则时，改动留在工作树里，等待用户选择。
- 规则步骤中某一步失败，或回合结束时仍有步骤未完成，则视为受阻。
- 用户主动 `hold` 的合并步骤不算"遗留未做"。
- 已合并、已清理、已丢弃或空改动都不会被视为受阻。

```mermaid
flowchart TD
    Report(["工作会话结束并上报"]) --> Checks["记录检查项与摘要"]
    Checks --> Rule{"角色文件是否给出交付规则"}
    Rule -->|"否"| Wait["保留工作树，等待用户选择"]
    Rule -->|"是"| Steps["按 push、pr、ci、merge、cleanup 推进"]
    Steps --> Blocked{"某步失败或回合结束时仍未完成"}
    Blocked -->|"是"| Stuck["标记受阻并进入 Needs you"]
    Blocked -->|"否"| Clean["合并或丢弃后清理工作树"]
    Wait --> Choice["discard、push_pr、merge 或 hold"]
    Choice --> Clean
```

回执与渠道：

- 交付结果写入 `BotRequest.delivery`，成为请求结果的一部分。
- 渠道请求的最终摘要会按渠道绑定的回复方式回到外部聊天；群聊缺省"先审阅再发送"，等待主人发送的回复会出现在 `BotChannelReplyWait`，并计入 Needs you 的 `channel_reply`。
- 外部渠道回复的最大字符数为 `BOT_CHANNEL_REPLY_CHARS`（20,000）。

**本节源码**
- [bot-delivery.ts:1-217](file://src/shared/bot-delivery.ts#L1-L217)
- [bots.ts:1327-1341](file://src/shared/bots.ts#L1327-L1341)
- [bots.ts:1596-1612](file://src/shared/bots.ts#L1596-L1612)

### Needs you 聚合

Bot 的"需要你"不是一个简单计数，而是把多个来源合并成统一列表，并区分"必须决策"与"可以批量忽略"。

聚合项种类：

| `kind` | 来源 | 可批量忽略 |
|---|---|---|
| `request_waiting_user` | 请求等待用户审批 | 否 |
| `request_delivery` | 交付等待用户选择 | 否 |
| `request_approval_timeout` | 审批超时但卡片仍开启 | 是 |
| `request_failed` | 当天失败且未归档 | 是 |
| `channel_reply` | 群聊回复等待主人发送 | 否 |
| `channel_group` | 机器人被拉入群，等待主人决定 | 否 |
| `grant_ask` | 会话中请求未授权的项目或电脑 | 否 |
| `chat_waiting` | 对话会话等待权限或输入 | 否 |
| `workflow_needs_you` | Bot 发起的工作流需要用户 | 否 |

安全不变量：

- 只有"未归档、未被取代"的 `approval_timeout`，以及"当天失败"的 `failed` 请求可以被批量忽略。
- 审批、提问、交付选择、授权卡、渠道回复、群邀请、等待中的对话与工作流，永远不能被批量忽略。
- 聚合器会记录已经被具体条目覆盖的会话，避免再生成一条泛化的"对话等待"重复行。
- 输出同时给出 `actionableCount`、`dismissibleCount`、`total` 与可安全忽略的请求 ID 列表。

```mermaid
flowchart TD
    Inputs["请求、渠道回复、群邀请、授权卡、会话等待、工作流"] --> Classify["按 kind 分类"]
    Classify --> Actionable["需要用户决策：不可批量忽略"]
    Classify --> Dismissible["可忽略提醒：仅当天失败与审批超时"]
    Actionable --> Ordered["统一排序后的列表"]
    Dismissible --> Ordered
    Ordered --> Counts["actionableCount、dismissibleCount、total"]
    Dismissible --> Ids["可安全忽略的请求 ID"]
```

侧栏实时状态会把这些信号与实时会话状态结合：

- 输入包括打开的对话、对话会话摘要、工作会话摘要、Bot 发起的工作流任务、是否存在乐观发送、用户是否离开。
- 用户离开时，实时工作状态归零，状态回落到 `paused` 或 `idle`。
- 有等待中的对话或工作流时，`liveWaitingCount` 增加。
- 最终状态取 `bot.needsYouCount` 与实时等待数的较大值，再按"暂停 → 需要你 → 运行中 → 空闲"的顺序判定。
- `collectBotWorkflowTasks` 会从 Bot 主会话、所有对话会话、所有工作请求的会话中收集工作流任务。
- `resolveTaskBotOwner` 通过会话元数据、Bot 对话列表、请求记录三级回查，判断某个工作流任务由哪个 Bot 创建。

**本节源码**
- [bot-needs-you.ts:1-160](file://src/shared/bot-needs-you.ts#L1-L160)
- [bot-sidebar-state.ts:1-194](file://src/shared/bot-sidebar-state.ts#L1-L194)

### 打开目标、文件归属与浏览器可见性

Bot 页面里"打开文件"或"显示文件夹"不是简单地交给系统，而是先判断文件归属：

| 解析结果 | 含义 |
|---|---|
| `bot-space` / `bot-space-folder` | 文件严格位于 Bot 工作区内，转到 Bot 文件视图内联预览 |
| `default-app` / `file-manager` | 本机外部文件，交给系统默认应用或文件管理器 |
| `unsupported-remote` | 无法在本机直接打开的外部文件，返回明确路径而不是无响应 |

关键安全规则：

- 工作区相对路径会拒绝空路径、`.` 与 `..` 段，防止路径穿越。
- 带 `kettu-host:` 前缀的路径会先拆出电脑 ID，再比较路径；不同电脑的路径不会互相包含。
- Windows 路径在比较时统一斜杠并忽略大小写；其他平台区分大小写。
- 工作会话匹配会同时检查项目路径、工作树路径、工作树当前目录、各子仓库路径与请求的项目路径。

内置浏览器的可见性规则也在这一层判定：`bot-open-targets.ts` 使用 `activeBrowserControl` 与浏览器状态，决定某个 Bot 对话中内置浏览器是否可显示、是否可控。这样可以把"文件打开"和"浏览器打开"统一到同一套归属判断中。

**本节源码**
- [bot-open-targets.ts:1-200](file://src/shared/bot-open-targets.ts#L1-L200)
- [browser.ts](file://src/shared/browser.ts)

### 会话引用（@ 提及）

Bot 对话的输入框可以 @ 引用项目会话，让 Bot 通过工具读取该会话或向其发消息。

| 概念 | 说明 |
|---|---|
| 内联标记 | `[[session:<id>]]`，在编辑器中显示为会话芯片 |
| 单条消息上限 | `SESSION_MENTION_LIMIT`（12）个不同会话 |
| 授权过滤 | 只有 Bot 授权覆盖的项目会话才会出现在 @ 菜单 |
| 电脑视角 | `hostId` 为 `null` 表示 Bot 所在电脑；否则是另一台已配对电脑 |
| 结构化提示 | 发送时序列化为带 `sessionId`、`projectPath`、`hostId`、`hostName` 的条目，供 `get_session`、`read_session_history`、`send_message` 精确使用 |
| 回读 | 已发送的用户消息可再次解析出会话引用，用于线程芯片展示 |

候选会话会先经过授权过滤：使用 `grantLevelForTarget` 与等级排序，确保只展示 Bot 真正能访问的项目。过滤还会排除当前会话、已归档会话、临时草稿与不可用项，并按更新时间与状态排序。

**本节源码**
- [bot-session-mentions.ts:1-170](file://src/shared/bot-session-mentions.ts#L1-L170)
- [bot-grants.ts:195-225](file://src/shared/bot-grants.ts#L195-L225)

### 设置分区、侧栏状态与变更审阅

Bot 设置是一个单页滚动布局，包含 8 个分区：

| 分区 | 内容 |
|---|---|
| `role` | 角色与记忆 |
| `model` | 智能体、模型、推理强度 |
| `access` | 资源授权 |
| `callers` | 调用方、触发器、协作 |
| `notifications` | 通知 |
| `limits` | 限额 |
| `computer` | 所在电脑与系统信息 |
| `lifecycle` | 生命周期操作 |

旧页面键会映射到新分区，例如 `resources` 映射到 `access`，`triggers`、`entries`、`collab` 映射到 `callers`，`system`、`advanced` 映射到 `computer`，`brain` 映射到 `role`。滚动监听默认以距顶部 96 像素为锚点，滚到底部时选中最后一个分区。

变更审阅是 Bot 自我管理的安全边界：

| 概念 | 说明 |
|---|---|
| `BotChangeAction` | `create`、`update`、`delete`、`role_edit`，永远需要用户确认卡 |
| `BotCardFields` | 确认卡展示的 Bot 字段快照，包括名称、标识、头像、智能体、授权、目标、范围、限额与角色正文 |
| `BotChangeFailReason` | 可本地化的失败原因：标识被占用、标识非法、名称非法、智能体不可用、文件夹不安全、未找到、角色冲突 |
| `BotChangeOutcome` | 完成、拒绝、过期、结束、失败 |
| `expectedRoleHash` | 写入 `ROLE.md` 时的预期基准哈希，与磁盘不一致则拒绝覆盖 |
| `widerGrantIndices` | 提议者自身不持有的授权索引，UI 需要明确提示越权 |
| `keepSessions` | 删除 Bot 时是否保留历史工作会话，默认保留 |

外部群聊对话不能直接改记忆，只能通过主人的确认卡写入；这与 `BotSessionRef.sourceKind` 的"外部来源触发记忆确认"约定一致。

**本节源码**
- [bot-settings-sections.ts:1-75](file://src/shared/bot-settings-sections.ts#L1-L75)
- [bots.ts:1832-1884](file://src/shared/bots.ts#L1832-L1884)
- [bots.ts:1343-1397](file://src/shared/bots.ts#L1343-L1397)
- [bots.ts:1802-1830](file://src/shared/bots.ts#L1802-L1830)

### 容量、配额与并发

这些常量决定了系统的"安全上限"，也是排查"为什么没有运行"的第一手依据。

| 常量 | 值 | 作用 |
|---|---|---|
| `BOT_MAX_GRANTS` | 200 | 单个 Bot 的授权条数上限 |
| `BOT_MAX_TARGETS` | 100 | 目标条目上限 |
| `BOT_MAX_EXTRA_FOLDERS` | 50 | 额外文件夹上限 |
| `BOT_MAX_AUTHORIZED_HOSTS` | 50 | 授权电脑上限 |
| `BOT_MAX_CHATS` | 500 | 单个 Bot 保留的对话数（含归档） |
| `BOT_QUEUE_MAX` | 20 | 单个 Bot 的队列上限 |
| `BOT_KEPT_TRIGGERED_SESSIONS` | 100 | 保留的触发类工作会话数 |
| `BOT_MAX_WEBHOOKS` | 20 | Webhook 条目上限 |
| `BOT_WEBHOOK_DELIVERIES_KEPT` | 20 | 保留的 Webhook 调用记录 |
| `BOT_PAUSED_CALLS_KEPT` | 20 | 暂停期间被拒调用保留数 |
| `BOT_PAUSED_CALL_KEEP_MS` | 24 小时 | 被拒调用保留时长 |
| `BOT_APPROVAL_RELEASE_MS` | 30 分钟 | 等待审批时释放槽位的时限 |
| `BOT_APPROVAL_EXPIRE_MS` | 24 小时 | 审批卡最长保留时间 |
| `BOT_QUEUE_EXPIRE_MS` | 24 小时 | 排队过期时间 |
| `BOT_SPACE_TEMP_KEEP_MS` | 7 天 | Bot 空间临时文件保留时间 |
| `BOT_MAX_CONCURRENT_MIN/MAX` | 1 / 20 | 单 Bot 并发上限范围 |
| `BOT_MAX_DAILY_MIN/MAX` | 1 / 500 | 单 Bot 每日派发上限范围 |
| `BOT_MAX_ROUNDS_MIN/MAX` | 1 / 50 | 无人值守来回轮次范围 |
| `BOT_GLOBAL_CONCURRENT_MIN/MAX` | 1 / 50 | 整机并发上限范围 |
| `BOT_IDLE_DAYS` | 30 天 | 空闲提醒阈值 |
| `BOT_AVATAR_MAX_BYTES` | 64 KB | 头像大小上限 |
| `BOT_WORKSPACE_READ_MAX_BYTES` | 512 KB | 工作区文件读取上限 |
| `BOT_SPACE_ADD_MAX_BYTES` | 25 MB | 拖入 Bot 空间的单文件上限 |
| `BOT_MOVE_MAX_BYTES` | 20 MB | 移动文件上限 |
| `BOT_EXPORT_MAX_BYTES` | 200 MB | 导出上限 |
| `BOT_NAME_CHARS` | 60 | 名称字符上限 |
| `BOT_DESCRIPTION_CHARS` | 240 | 描述字符上限 |
| `BOT_ROLE_CHARS` | 20,000 | 角色正文上限 |
| `BOT_CHAT_TITLE_CHARS` | 120 | 对话标题上限 |
| `BOT_HANDOFF_TITLE_CHARS` | 80 | 交接标题上限 |
| `BOT_CHANNEL_REPLY_CHARS` | 20,000 | 渠道回复字符上限 |
| `BOT_MAX_PRIVATE_EXCEPTIONS` | 50 | 私有 Bot 的例外列表上限 |

**本节源码**
- [bots.ts:766-785](file://src/shared/bots.ts#L766-L785)
- [bots.ts:1413-1446](file://src/shared/bots.ts#L1413-L1446)
- [bots.ts:1292-1296](file://src/shared/bots.ts#L1292-L1296)
- [bots.ts:1920-1966](file://src/shared/bots.ts#L1920-L1966)

## 工作流领域模型

### 任务节点、交付物与权限模式

工作流（Workflow）把一个较大目标拆成可执行的任务节点。`workflow.ts` 定义持久化的任务模型，`workflow-ast.ts` 定义编辑器使用的图结构，`workflow-diff.ts` 定义两版图之间的差异。

`TaskSummary` 是工作流在会话与侧栏中的摘要行，已被 Bot 的聚合逻辑直接使用，包含：

| 字段 | 含义 |
|---|---|
| `title` | 任务标题 |
| `status` | 运行状态，例如 `running` |
| `archivedAt` | 归档时间 |
| `needsYou` | 是否需要用户介入 |
| `from.sessionId` | 发起任务所在的会话，用于回溯到 Bot |

任务节点的核心概念：

| 概念 | 作用 |
|---|---|
| 任务节点 | 图中的一个执行步骤，包含提示词、执行者与依赖关系 |
| `TaskDeliverable` | 节点应交付的产物描述，用于完成判定与向下一步交接，而不是仅凭一段文本判断完成 |
| 权限模式 | 节点执行时允许的工具与文件操作范围，来自 `permission-modes.ts` 的 `WorkflowPermissionMode` |
| 默认步骤 Agent | 当节点未显式指定执行者时，工作流提供的默认步骤 Agent，保证任意节点都能解析出执行者 |

权限模式与 Bot 授权等级通过 `ModeRank` 对接：

- 等级 4 对应完全访问。
- 等级 2 与 3 对应"可编辑/可执行命令"一类的中间层。
- 更低等级按只读处理。
- `null` 表示 Kettu 无法判级；此时只有持有 `full` 授权的 Bot 才能保持原模式，否则必须降级。

Bot 创建的工作流任务会出现在 Needs you 聚合与侧栏实时状态中；`resolveTaskBotOwner` 通过会话元数据、Bot 对话与请求记录反查归属。

**本节源码**
- [workflow.ts](file://src/shared/workflow.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [bot-grants.ts:242-275](file://src/shared/bot-grants.ts#L242-L275)
- [bot-needs-you.ts:20-60](file://src/shared/bot-needs-you.ts#L20-L60)
- [bot-sidebar-state.ts:150-194](file://src/shared/bot-sidebar-state.ts#L150-L194)

### 图结构与校验

`workflow-ast.ts` 是"可编辑的图"的共享表示，供渲染层的可视化编辑器与主进程共同使用。它负责：

- 用节点与连线表达任务步骤及其依赖。
- 为节点提供稳定的标识，使差异比较与增量更新可靠。
- 提供校验函数：在保存前检查图是否可执行。
- 把校验错误定位到具体节点或连线，供编辑器即时提示。

校验的职责边界是"结构合法性"，而不是"运行结果正确性"。典型检查包括：标识重复或缺失、连线指向不存在的节点、非法环路、必填字段缺失、节点数量或嵌套深度超限。通过这些检查后，图才允许被保存或启动。

**本节源码**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow.ts](file://src/shared/workflow.ts)

### 差异模型

`workflow-diff.ts` 比较两个图版本，输出结构化的差异：

| 差异类型 | 含义 |
|---|---|
| 新增节点 | 新版本中存在、旧版本中不存在 |
| 删除节点 | 旧版本中存在、新版本中不存在 |
| 修改节点 | 标识相同但字段发生变化 |
| 新增连线 | 新增依赖关系 |
| 删除连线 | 移除依赖关系 |

差异模型的价值：

- 编辑器可以判断"是否真的有改动"，避免无意义保存。
- 支持撤销/重做与增量应用。
- 主进程可以只针对变化部分做校验与持久化。
- 测试可以断言"某次编辑只改变了一个节点"，而不是比较整张图。

**本节源码**
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)

### 与 Renderer 可视化编辑器的契约

三个文件的职责可以概括为：

| 文件 | 角色 |
|---|---|
| `workflow-ast.ts` | 编辑器眼中的"图"：节点、连线、校验 |
| `workflow-diff.ts` | 两次编辑之间的"变化" |
| `workflow.ts` | 运行时与持久化眼中的"任务"：节点、交付物、权限模式、默认 Agent |

```mermaid
graph LR
    Editor["渲染层可视化编辑器"] -->|"读取与编辑"| AST["workflow-ast.ts 图结构"]
    Editor -->|"保存前比较"| Diff["workflow-diff.ts 差异"]
    AST -->|"校验"| Valid["结构化校验结果"]
    Diff -->|"应用到"| Task["workflow.ts 任务节点"]
    Task -->|"序列化"| Store["本地任务持久化"]
    Store -->|"重新加载"| Main["主进程与执行器"]
    Main -->|"回传状态"| Editor
```

契约要点：

- 编辑器不得绕过 `workflow-ast.ts` 的校验直接写任务。
- 差异必须基于稳定标识计算，不能依赖数组下标。
- 运行时只信任已校验的图；未通过校验的图不能启动。
- 交付物与权限模式属于任务语义，不能只存在于编辑器本地状态。

**图表源码**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [workflow.ts](file://src/shared/workflow.ts)

**本节源码**
- [workflow.ts](file://src/shared/workflow.ts)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)

## 例行任务领域模型

例行任务（Routine）让 Bot 或工作流按计划自动运行。`routines.ts` 定义调度、时间限制、权限范围与路径约束。

核心概念：

| 概念 | 作用 |
|---|---|
| `Schedule` | 描述何时触发：时间、重复规则与时区语义 |
| `TimeLimitMinutes` | 单次运行的工作时长上限（分钟） |
| `PermissionScope` | 本次运行允许的权限范围，包含等级与是否允许 Web |
| `ROUTINE_READ_ROOTS_LIMIT` | 一次例行任务最多声明的读取根目录数量 |
| 路径字符上限 | 每个声明路径允许的最大字符数，超长会被拒绝 |

`PermissionScope` 是例行任务与 Bot 授权之间的桥梁：

- 它包含 `level` 与 `web` 两部分。
- `isPermissionScope` 用于外部输入校验。
- Bot 授权中的非 `full` 等级会映射为 `PermissionScope.level`：`write` 映射为 `edit`，`read` 与 `commands` 保持不变。
- 反过来，`edit` 映射回 `write`。
- `scopeOfLevel` 总是把 `web` 置为真，因为网络访问不是授权等级的一部分。

运行与记录：

- 到点触发时，系统创建一次运行记录，至少与 `routineId` 和 `runId` 关联。
- 由例行任务发起的 Bot 请求，其 `source.kind` 为 `routine`，并携带 `routineId`、`runId`。
- 例行任务属于"主人来源"，入口上限为 `full`；但实际运行仍受 `PermissionScope` 与 Bot 资源授权限制。
- 例行任务会话的 `origin` 为 `routine`，在统计电脑工作会话数时会被排除，避免自动任务把负载指标抬高。
- 用户手动触发复用同一套校验、运行记录与权限范围，不会额外放宽权限。
- `TimeLimitMinutes` 计的是实际工作时长；等待用户审批、等待电脑上线、排队时间不计入。这一语义与 Bot 请求中的 `workedMs` 一致。

```mermaid
flowchart TD
    Schedule["Schedule 到点"] --> Validate{"路径、读取根目录与权限范围校验"}
    Manual["用户手动触发"] --> Validate
    Validate -->|"失败"| Reject["拒绝并记录原因"]
    Validate -->|"通过"| Run["创建运行记录 runId"]
    Run --> Scope["应用 PermissionScope"]
    Scope --> Session["创建 origin 为 routine 的会话"]
    Session --> Execute["执行任务"]
    Execute --> Record["写回运行状态与 BotRequest.source"]
    Record --> Done(["完成或失败"])
```

时区与时间限制的正确理解：

- `Schedule` 的触发时间按本机本地时区解释，不是 UTC；跨时区使用时需要重新核对。
- `TimeLimitMinutes` 是"工作预算"，不是"墙钟截止时间"；排队、等待审批、等待电脑都不消耗预算。
- 读取根目录数量与路径长度是声明期限制，不是运行期动态放宽的条件。

**本节源码**
- [routines.ts](file://src/shared/routines.ts)
- [bot-grants.ts:25-80](file://src/shared/bot-grants.ts#L25-L80)
- [bots.ts:1463-1505](file://src/shared/bots.ts#L1463-L1505)
- [bots.ts:1779-1800](file://src/shared/bots.ts#L1779-L1800)

## 用量领域模型

`usage.ts` 定义会话与模型的用量统计。它回答三个问题：用了多少 token、花了多少钱、哪些用量无法定价。

核心类型：

| 类型 | 作用 |
|---|---|
| `UsageFigures` | 一组用量数字的汇总，是展示与导出的基础 |
| `TokenParts` | 把 token 拆成不同部分，例如输入、输出与缓存相关部分 |
| `DayUsage` | 按天聚合的用量 |
| `ModelUsage` | 按模型聚合的用量 |
| `UsageSummaryFilter` | 用量摘要的筛选条件，例如时间范围与模型 |

三个容易误解的字段：

| 字段 | 正确含义 |
|---|---|
| `cost` 为 `null` | 表示"价格未知"，不是 0。可能因为模型未收录价格表、缺少某项价格，或该记录无法定价。汇总时不能把 `null` 当作 0 相加，否则会低估成本 |
| `cacheSaved` | 缓存命中带来的估算节省，不是实际扣费；它用于展示优化效果，不能从总成本中直接扣除两次 |
| `unpricedTokens` | 没有价格的 token 数量；它提示"还有多少用量没有计入成本"，是补价格表的信号 |

成本计算与价格表工具的关系：

- `usage.ts` 只消费价格数据，不在共享层维护价格表。
- 价格表由仓库的用量工具维护（`tools/usage` 目录），用于生成或更新模型价格。
- 新增模型时，如果价格表没有对应条目，`cost` 会是 `null`，同时 `unpricedTokens` 增加；界面应显示"未知"而不是"0 元"。
- 汇总时只对已知价格求和，并单独展示未定价 token 数，避免"看起来免费"的假象。

```mermaid
flowchart LR
    Events["会话用量事件"] --> Parts["TokenParts 拆分输入、输出与缓存部分"]
    Parts --> Price["价格表"]
    Price -->|"有价格"| Cost["cost 为数值"]
    Price -->|"无价格"| Null["cost 为 null 并累计 unpricedTokens"]
    Parts --> Cache["cacheSaved 估算"]
    Cost --> Agg["UsageFigures、DayUsage、ModelUsage"]
    Null --> Agg
    Cache --> Agg
    Filter["UsageSummaryFilter"] --> Agg
```

**本节源码**
- [usage.ts](file://src/shared/usage.ts)

## 记忆领域模型

记忆（Memory）让 Bot 在不同会话之间保留稳定知识。`memory.ts` 定义三层记忆、条目结构、草稿、作用域、来源与写入状态。

三层记忆：

| 层 | 作用 | 优先级 |
|---|---|---|
| 项目层（project） | 与某个项目绑定的知识 | 最高 |
| Bot 层（bot） | 某个 Bot 专属的记忆 | 中 |
| 全局层（global） | 跨项目、跨 Bot 的通用偏好 | 最低 |

优先级为 **项目 > Bot > 全局**。当同一主题在多层都有条目时，项目层覆盖 Bot 层，Bot 层覆盖全局层；只有高层没有匹配项时才回落到低层。这样既能让项目规则压过通用偏好，也能让 Bot 保持自己的长期人设。

核心类型：

| 类型 | 作用 |
|---|---|
| `MemoryEntry` | 一条已保存的记忆 |
| `MemoryDraft` | 尚未写入的草稿，用于确认或编辑 |
| `MemoryScope` | 记忆作用域，决定写入哪一层 |
| `MemorySource` | 记忆来源，例如主人、Bot 自身、外部会话 |
| `MemoryWriteStatus` | 写入状态，例如待确认、已写入、被拒绝 |
| `MemoryAction` | 可执行的记忆动作，例如新增、修改、删除 |

限制：

- `memory.ts` 以 `MEMORY_*` 常量族限制条目长度、条目数量、草稿大小等，防止记忆无限膨胀。
- 超限写入应被拒绝或要求用户裁剪，而不是静默截断后保存。
- 记忆文件是本地 JSON/Markdown，位于工作区根目录或用户数据目录，不存在远端存储。

写入流程：

- 外部渠道或外部会话提出的记忆写入不会直接落盘，而是在会话中生成确认卡（`BotMemoryProposal`），等待用户回答。
- `BotSessionRef.sourceKind` 会标记外部来源，渲染层据此触发记忆写入确认。
- 用户确认后，按 `MemoryScope` 写入对应层级；拒绝则保留原状。
- `BotView.memoryCount` 展示 Bot 层条目数量，便于用户判断 Bot 是否"记了太多东西"。

```mermaid
flowchart TD
    Read["为本轮上下文读取记忆"] --> Project{"项目层有匹配条目"}
    Project -->|"是"| UseProject["采用项目层"]
    Project -->|"否"| Bot{"Bot 层有匹配条目"}
    Bot -->|"是"| UseBot["采用 Bot 层"]
    Bot -->|"否"| Global{"全局层有匹配条目"}
    Global -->|"是"| UseGlobal["采用全局层"]
    Global -->|"否"| None["不注入记忆"]
```

**本节源码**
- [memory.ts](file://src/shared/memory.ts)
- [bots.ts:1945-1966](file://src/shared/bots.ts#L1945-L1966)
- [bots.ts:1802-1830](file://src/shared/bots.ts#L1802-L1830)
- [bots.ts:1239-1292](file://src/shared/bots.ts#L1239-L1292)

## 协作与运行时模型

除了 Bot 与工作流，共享层还定义了一组协作与运行时契约。它们不直接执行任务，而是为界面、聚合器与调度器提供统一的数据形状。

| 文件 | 职责 | 关键概念 |
|---|---|---|
| [board.ts](file://src/shared/board.ts) | 跨会话看板的投影模型：把会话与任务组织成可排序、可分组、可展示的卡片与列 | 看板列、卡片、排序与分组 |
| [swarm.ts](file://src/shared/swarm.ts) | 多智能体协作的计划与结果模型：成员、分工、依赖与汇总 | 群体计划、成员、汇总 |
| [session-groups.ts](file://src/shared/session-groups.ts) | 会话分组与排序：把大量会话按项目、Bot 或自定义规则聚合 | 分组、顺序、折叠状态 |
| [attention.ts](file://src/shared/attention.ts) | 关注信号：把"等待审批、失败、未读、需要你"等状态归一化并排序 | 关注级别、信号来源 |
| [pending-requests.ts](file://src/shared/pending-requests.ts) | 待处理请求的判别联合：每种请求携带自己的载荷与结算方式 | 请求种类、载荷、结算 |
| [files.ts](file://src/shared/files.ts) | 文件与目录条目的共享模型：路径、类型、大小、时间 | 文件条目、目录条目 |
| [attachments.ts](file://src/shared/attachments.ts) | 消息附件的描述与校验：类型、大小、来源 | 附件、限制 |
| [browser.ts](file://src/shared/browser.ts) | 浏览器状态与控制面：标签、当前控制、外部会话状态 | `activeBrowserControl`、浏览器状态 |
| [signins.ts](file://src/shared/signins.ts) | 智能体提供商登录态与登录流程的共享契约 | 登录状态、登录结束 |
| [control.ts](file://src/shared/control.ts) | 控制面（`ControlSurface`）的共享契约：把可发起的控制能力描述成稳定表面 | `ControlSurface` |
| [file-access.ts](file://src/shared/file-access.ts) | 文件访问模式（`FileAccessMode`）：把只读、可写等文件级策略独立表达 | `FileAccessMode` |
| [permission-modes.ts](file://src/shared/permission-modes.ts) | 权限模式与等级排序：`WorkflowPermissionMode` 与 `ModeRank` | 权限模式、等级 |

这些模块之间的关系可以概括为：

- `pending-requests.ts` 是"待处理事项"的底层联合；`bot-needs-you.ts` 是它在 Bot 场景下的聚合器之一。
- `attention.ts` 把会话与待处理请求的关注信号归一化，供侧栏、看板与通知使用。
- `session-groups.ts` 与 `board.ts` 负责"如何组织展示"，不改变底层状态。
- `swarm.ts` 负责"多个智能体如何分工"，其成员任务最终仍落到会话与工作流。
- `files.ts`、`attachments.ts`、`browser.ts`、`signins.ts` 提供运行时通用能力。
- `control.ts` 与 `file-access.ts` 把"控制"与"文件访问"从权限模式中解耦，避免一个枚举承担过多语义。
- `permission-modes.ts` 是 Bot 授权、工作流任务与用户会话之间的共同语言。

```mermaid
graph TB
    Pending["pending-requests.ts 待处理请求"] --> Attention["attention.ts 关注信号"]
    Sessions["会话集合"] --> Groups["session-groups.ts 分组"]
    Sessions --> Attention
    Attention --> Board["board.ts 看板投影"]
    Groups --> Board
    Pending --> Needs["bot-needs-you.ts 聚合"]
    Needs --> Board
    Workflow["workflow.ts 任务"] --> Needs
    Swarm["swarm.ts 多智能体计划"] --> Workflow
    Files["files.ts 与 attachments.ts"] --> Sessions
    Browser["browser.ts"] --> Sessions
    Control["control.ts 控制面"] --> Sessions
    Permissions["permission-modes.ts"] --> Workflow
    Permissions --> Sessions
```

**图表源码**
- [pending-requests.ts](file://src/shared/pending-requests.ts)
- [attention.ts](file://src/shared/attention.ts)
- [session-groups.ts](file://src/shared/session-groups.ts)
- [board.ts](file://src/shared/board.ts)
- [swarm.ts](file://src/shared/swarm.ts)
- [bot-needs-you.ts:1-120](file://src/shared/bot-needs-you.ts#L1-L120)

**本节源码**
- [board.ts](file://src/shared/board.ts)
- [swarm.ts](file://src/shared/swarm.ts)
- [session-groups.ts](file://src/shared/session-groups.ts)
- [attention.ts](file://src/shared/attention.ts)
- [pending-requests.ts](file://src/shared/pending-requests.ts)
- [files.ts](file://src/shared/files.ts)
- [attachments.ts](file://src/shared/attachments.ts)
- [browser.ts](file://src/shared/browser.ts)
- [signins.ts](file://src/shared/signins.ts)
- [control.ts](file://src/shared/control.ts)
- [file-access.ts](file://src/shared/file-access.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)

## 依赖关系分析

共享层内部并不是完全独立的，存在明确的单向依赖。下图展示主要导入关系。

```mermaid
graph TB
    Bots["bots.ts"] --> Delivery["bot-delivery.ts"]
    Bots --> Perm["permission-modes.ts"]
    Bots --> Routine["routines.ts"]
    Bots --> PluginCh["plugin-bot-channels.ts"]
    Bots --> Agents["agents.ts"]
    Grants["bot-grants.ts"] --> Bots
    Grants --> Perm
    Grants --> Routine
    Mcp["bot-mcp-grants.ts"] --> McpCall["mcp-call.ts"]
    Needs["bot-needs-you.ts"] --> Bots
    Needs --> Delivery
    Needs --> Workflow["workflow.ts"]
    Needs --> Host["agent-host.ts"]
    Sidebar["bot-sidebar-state.ts"] --> Bots
    Sidebar --> Workflow
    Sidebar --> Host
    Open["bot-open-targets.ts"] --> Bots
    Open --> Browser["browser.ts"]
    Open --> Host
    Mentions["bot-session-mentions.ts"] --> Bots
    Mentions --> Grants
    Mentions --> Host
    Settings["bot-settings-sections.ts"]
```

依赖原则：

- `bots.ts` 是核心聚合点，依赖其他 Bot 子模块的**类型**，而不是反向依赖它们的运行时函数。
- `bot-grants.ts` 依赖 `bots.ts` 的类型与规范化函数，形成"核心类型 → 授权计算"的清晰方向。
- `bot-needs-you.ts`、`bot-sidebar-state.ts`、`bot-open-targets.ts` 依赖 `agent-host.ts` 的会话摘要类型，属于"上层聚合"，不会被核心类型反向引用。
- `bot-session-mentions.ts` 同时依赖授权计算与会话摘要，是"授权 + UI 候选"的交叉点。
- `bot-settings-sections.ts` 是纯 UI 逻辑，不依赖会话或授权，因此可以被渲染层单独测试。
- 大多数跨模块导入使用 `import type`，避免运行时代码环；即便存在类型环，也不会造成初始化顺序问题。

耦合与内聚：

- **高内聚**：每个 `bot-*` 文件只负责一个关注点，例如投递、需求聚合、打开目标、会话引用、设置分区。
- **低耦合**：授权计算不直接读写磁盘；需求聚合不直接发请求；侧栏状态不直接持久化。
- **可测试性**：这些模块大多是纯函数，测试可以直接构造输入并断言输出。
- **可演进性**：新增渠道、投递步骤或需求类型时，通常只需扩展判别联合与对应分支，不必改动核心请求结构。

**本节源码**
- [bots.ts:1-30](file://src/shared/bots.ts#L1-L30)
- [bot-grants.ts:1-17](file://src/shared/bot-grants.ts#L1-L17)
- [bot-needs-you.ts:1-20](file://src/shared/bot-needs-you.ts#L1-L20)
- [bot-sidebar-state.ts:1-12](file://src/shared/bot-sidebar-state.ts#L1-L12)
- [bot-open-targets.ts:1-12](file://src/shared/bot-open-targets.ts#L1-L12)
- [bot-session-mentions.ts:1-15](file://src/shared/bot-session-mentions.ts#L1-L15)
- [bot-settings-sections.ts:1-5](file://src/shared/bot-settings-sections.ts#L1-L5)

## 完整实现示例

以下示例展示"如何安全地扩展当前契约"。示例中的新字段或新枚举值是假设名称，步骤与约束来自现有代码结构。

### 示例一：新增一个 Routine 字段并贯穿校验

假设要给例行任务增加 `notifyOnFailure`（失败时通知）字段。

| 步骤 | 位置 | 要做什么 |
|---|---|---|
| 1 | `routines.ts` | 在例行任务类型中加入字段；明确缺省值；在解析/校验函数中只接受布尔值，缺失时回落缺省值 |
| 2 | `routines.ts` | 如果字段影响调度或运行，确保 `Schedule`、`TimeLimitMinutes`、`PermissionScope` 的校验顺序不被破坏 |
| 3 | 主进程持久化 | 读取旧 JSON 时缺失字段使用缺省值；写入时只保存合法值；不要因为字段非法而丢弃整个例行任务 |
| 4 | IPC 入参 | 创建与更新请求都接受该字段；更新时区分"未提供"与"显式关闭" |
| 5 | 运行记录 | 在运行开始时把字段快照进本次运行，避免用户中途修改影响正在运行的任务 |
| 6 | 渲染层表单 | 增加开关与说明文案；保存前做本地校验；失败时定位到该字段 |
| 7 | 多语言文案 | 在设置与通知相关文案中加入标签与帮助文本 |
| 8 | 测试 | 覆盖：旧数据缺省值、非法类型、显式关闭、运行中修改不影响已开始运行 |

流程上，字段必须"从类型到 UI 再到运行快照"完整闭环：

```mermaid
flowchart TD
    Type["routines.ts 类型与缺省值"] --> Parse["解析与校验"]
    Parse --> Persist["主进程持久化与旧数据兼容"]
    Persist --> IPC["创建与更新入参"]
    IPC --> UI["渲染层表单与提示"]
    UI --> Snapshot["运行开始时快照"]
    Snapshot --> Run["执行与通知"]
    Run --> Test["测试覆盖"]
```

需要避免的错误：

- 只在 UI 加字段，主进程解析时丢弃，导致"保存成功但没生效"。
- 更新接口把"未提供"当成 `false`，用户无法区分"没改"和"关闭"。
- 运行中直接读取最新配置，导致长时间任务的行为在运行途中改变。
- 字段没有上限或类型校验，坏数据进入持久化文件后反复引发解析异常。

**本节源码**
- [routines.ts](file://src/shared/routines.ts)
- [bots.ts:1463-1505](file://src/shared/bots.ts#L1463-L1505)

### 示例二：为 Bot 增加一种授权等级

假设要在 `write` 与 `commands` 之间增加 `review`，含义是"可写文件并运行只读检查命令，但不能执行任意命令"。

| 步骤 | 位置 | 要做什么 |
|---|---|---|
| 1 | `bots.ts` | 在 `BOT_GRANT_LEVELS` 中按顺序插入新等级；数组顺序会直接影响 UI 选项顺序 |
| 2 | `bot-grants.ts` | 在 `RANK` 中给出排序值；必须与 `bots.ts` 的 `LEVEL_RANK` 完全一致 |
| 3 | `bots.ts` | 更新 `LEVEL_RANK`；这是对话等级夹取使用的第二份排序表 |
| 4 | `bot-grants.ts` | 更新 `scopeLevelOf` 与 `grantLevelOfScope`；如果 `PermissionScope` 没有对应等级，需要扩展 `routines.ts` 的等级联合与 `isPermissionScope` |
| 5 | `bots.ts` | 检查 `botChatLevel`、`botChatCeiling` 的夹取逻辑；新等级必须能被正确比较 |
| 6 | `bot-grants.ts` | 检查 `botWorktreeForLevel`：非 `read` 等级在项目中需要工作树；工作区与额外文件夹不需要 |
| 7 | `bot-grants.ts` | `grantLevelForTarget`、`grantNotHeldBy`、`widerGrantIndices` 会自动使用新排序，但仍需补测试 |
| 8 | 渲染层与文案 | 更新等级名称、说明、颜色或图标；`BOT_GRANT_LEVELS` 驱动下拉选项 |
| 9 | 迁移 | 旧 JSON 中的未知等级会被 `isBotGrantLevel` 丢弃；需要确认这是期望行为，必要时提供迁移映射 |
| 10 | 测试 | 覆盖：等级排序、范围映射、对话夹取、工作树决策、越权提示、旧数据丢弃 |

```mermaid
flowchart TD
    A["BOT_GRANT_LEVELS 增加新等级"] --> B["bot-grants.ts 的 RANK"]
    A --> C["bots.ts 的 LEVEL_RANK"]
    B --> D["scopeLevelOf 与 grantLevelOfScope 映射"]
    C --> E["botChatLevel 与上限夹取"]
    D --> F["PermissionScope 与 routines 校验"]
    E --> G["UI 文案与选项顺序"]
    F --> H["旧数据未知等级处理"]
    G --> H
    H --> I["授权、夹取、工作树与越权测试"]
```

最容易出错的地方：

- 两份排序表只改了一份，导致授权等级与对话等级判断不一致。
- `full` 在权限范围映射中被特殊处理；新等级不能误用 `full` 的分支。
- 忘记 `web` 始终为真，误把网络访问当成新等级的专属能力。
- 新等级在 UI 中排错位置，用户以为它比 `commands` 更高或更低。

**本节源码**
- [bots.ts:367-395](file://src/shared/bots.ts#L367-L395)
- [bots.ts:1051-1063](file://src/shared/bots.ts#L1051-L1063)
- [bot-grants.ts:25-80](file://src/shared/bot-grants.ts#L25-L80)
- [bot-grants.ts:277-312](file://src/shared/bot-grants.ts#L277-L312)
- [routines.ts](file://src/shared/routines.ts)

### 示例三：新增一种 PendingRequest 类型

假设新增 `routine_approval`：例行任务因权限范围过大，需要用户批准后才能运行。

| 步骤 | 位置 | 要做什么 |
|---|---|---|
| 1 | `pending-requests.ts` | 在判别联合中加入新 `kind`，携带请求 ID、会话 ID、创建时间、载荷与结算所需字段 |
| 2 | `pending-requests.ts` | 定义该类型的过期语义与可执行动作；动作必须幂等 |
| 3 | 聚合器 | 在 Bot 场景下增加对应的 `BotNeedsYouKind`，并映射到统一列表 |
| 4 | 安全规则 | 该类型属于"必须决策"，`dismissible` 必须为 `false`，不能进入批量忽略 ID 列表 |
| 5 | 主进程 | 在例行任务触发时创建待处理项；批准后继续运行；拒绝后记录终态 |
| 6 | 结算 | 处理重复点击、过期后点击、跨电脑路由与会话已归档的情况 |
| 7 | 渲染层 | 增加卡片、按钮与说明；显示例行任务名称、权限范围与风险 |
| 8 | 多语言 | 增加标题、正文、批准/拒绝按钮与失败提示 |
| 9 | 测试 | 覆盖：聚合计数、不可批量忽略、重复结算、过期、拒绝后不运行 |

```mermaid
flowchart LR
    New["新增 PendingRequest 变体"] --> Union["pending-requests.ts 判别联合"]
    Union --> Agg["聚合器增加 BotNeedsYouKind"]
    Agg --> Safety["标记为不可批量忽略"]
    Union --> Settle["结算动作与状态落库"]
    Union --> Card["渲染层卡片"]
    Card --> User["用户批准或拒绝"]
    User --> Settle
    Settle --> Resume["批准后继续，拒绝后终止"]
```

需要避免的错误：

- 把新类型标成可忽略，导致用户的例行任务在无提示的情况下被批量清除。
- 结算不幂等，用户重复点击导致任务运行两次。
- 过期时间与卡片展示不一致，界面还显示可操作但后端已拒绝。
- 批准后没有重新校验权限范围，运行时使用了过期配置。

**本节源码**
- [pending-requests.ts](file://src/shared/pending-requests.ts)
- [bot-needs-you.ts:1-160](file://src/shared/bot-needs-you.ts#L1-L160)
- [routines.ts](file://src/shared/routines.ts)

## 边界与范围

为避免误导，以下内容明确不在本文范围内：

- 已移除的终端、文件树、远端 Host、Daemon 与自动更新能力。本文不描述它们的接口、状态或迁移方式。
- 任何需要远端服务才能成立的 Bot、记忆、用量或工作流行为。当前契约中的 Bot 档案、记忆、用量记录、工作流与例行任务均为本地文件或本地状态。
- 已废弃但仍被兼容读取的字段的"新用法"。例如 `authorizedHosts`、`targetMode`、`scope`、`mainSessionId` 主要用于旧客户端兼容，真实来源是 `grants`、`chats` 与派生计算。
- 研究结论或投资建议。若使用工作区中的股票档案、交易预案、研究论点或研究摘要，它们都是本地 JSON/Markdown 文件；相关内容不构成投资建议。

阅读代码时的建议：

- 以 `src/shared` 的类型与纯函数为"事实来源"，不要只根据界面行为推断规则。
- 看到 `isXxx`、`parseXxx`、`normalizeXxx` 时，优先阅读它们，因为它们定义了"什么数据可以进入系统"。
- 看到 `@deprecated` 或"旧客户端"注释时，先确认新字段，再决定是否需要兼容逻辑。
- 涉及权限时，同时检查入口上限、对话上限、资源授权与会话模式四层，不要只看其中一个。

## 常见问题

### 为什么 Bot 的授权范围看起来比预期更宽？

常见原因不是授权等级本身，而是多层上限没有同时生效：

- 外部渠道缺省 `maxLevel` 是 `read`，如果用户显式放开到 `full`，入口上限就会变成 `full`。
- Bot 的 `chatLevel` 只影响新对话，已有对话可能保留更高等级。
- 项目授权可能覆盖了整个目录，而不是单个文件。
- 一次性授权（`allow_once`）可能在当前会话内临时扩大范围。
- 其他 Bot 交接的上限是调用方等级，调用方权限高时，接收方也会获得较高上限。

排查顺序：先看 `entryCeiling`，再看对话上限，再看 `grantLevelForTarget`，最后看会话模式夹取。若是"Bot 提议创建另一个 Bot"的场景，检查 `widerGrantIndices` 是否提示越权。

### Schedule 的时区与 TimeLimitMinutes 到底怎么算？

- `Schedule` 按本机本地时区解释触发时间，不是 UTC；跨时区或修改系统时区后需要重新核对。
- `TimeLimitMinutes` 是实际工作时长预算，不包含排队、等待审批、等待电脑上线的时间。
- 审批释放槽位、排队过期、卡片过期是不同机制：前者 30 分钟，后两者各 24 小时。
- 例行任务属于主人来源，入口上限为 `full`，但仍受 `PermissionScope` 与 Bot 资源授权限制，不会因为"自动运行"而突破资源边界。

### 为什么用量里的成本是 null，而不是 0？

`cost` 为 `null` 表示"无法定价"，不是"免费"。可能原因包括：

- 模型未收录在价格表中。
- 某项 token 类型没有单独价格。
- 历史记录缺少定价所需信息。

正确处理方式是：汇总时跳过 `null`，单独展示 `unpricedTokens`，并提示用户或维护者补充价格表。把 `null` 当 0 会让总成本被低估，也会掩盖价格表缺口。`cacheSaved` 是估算节省，不是实际扣费，不能重复从成本中扣除。

### Memory 的层级优先级为什么和我预期相反？

正确优先级是 **项目 > Bot > 全局**。项目规则最具体，应该压过 Bot 的通用偏好；Bot 的长期人设又应该压过全局默认。若发现全局条目覆盖了项目条目，通常是：

- 写入时 `MemoryScope` 选错层。
- 读取时没有按优先级合并，而是简单拼接。
- 同一条目被写入了多层，且没有去重策略。

另外，外部会话写入记忆需要用户确认；如果确认卡被拒绝，记忆不会落盘。

### 为什么外部群聊里的 Bot 不能直接写记忆或交接？

外部群聊属于"外部对话"，其中的文本来自他人，不能等同于主人的指令。因此：

- 入口上限按渠道 `maxLevel`，缺省只读。
- 不能交接给其他 Bot。
- 记忆写入只能通过主人的确认卡。
- 回复可能需要主人审阅后再发送，尤其是群聊。

私聊渠道对话不在此列；它不属于"外部对话"，但仍受入口上限与资源授权约束。

### 为什么审批超时后任务还在"需要你"里？

`approval_timeout` 表示任务已经释放并发槽位，但审批卡仍然开启，等待用户稍后处理。它属于可批量忽略的提醒，但不会自动继续运行。卡片最长保留 24 小时；超过后任务过期。若用户批准，任务会重新进入运行流程。

### 为什么同一个任务出现了多条记录？

同一任务的多轮尝试会共享 `taskId`，后续尝试带 `attempt` 与 `supersededBy`。`groupBotAttempts` 只把最新尝试作为主行，历史尝试折叠在下面。只有最新尝试被视为结果。若看到多条并列，通常是 `taskId` 没有正确继承，或旧数据缺少 `supersededBy`。

### 为什么 MCP 工具授权无法覆盖某个工具？

可能因为该调用无法解析为"单一具体工具"：

- 它是 `run_code`、`eval` 等代码执行工具。
- 它是批量调用或多工具路由。
- 它转发到 Kettu 内置工具，而不是第三方 MCP 服务器。
- 路由器参数中缺少明确的目标工具。

这些情况被有意拒绝，避免把"任意代码执行"变成永久授权。需要用户逐次审批，或改用具体工具。

## 结论

Kettu 的自动化与协作领域模型可以概括为四条主线：

1. **Bot 是受多层上限约束的执行者**：资源授权决定"能碰什么"，入口上限决定"谁让它做"，对话上限决定"在哪做"，会话模式决定"当前能做到哪一步"。四层同时生效，缺一不可。
2. **请求是状态机，不是一次性调用**：`BotRequest` 用明确状态表达排队、等待电脑、等待用户、审批超时、交付与失败；配额、槽位、重试与去重都围绕这个状态机展开。
3. **交付与需求是两条闭环**：`BotDelivery` 负责"改动如何出去"，Needs you 聚合负责"人需要在哪里介入"；两者通过请求与卡片连接。
4. **工作流、例行任务、用量与记忆共享同一套契约**：图结构与校验保护编辑器，例行任务复用权限范围，用量区分"未知成本"与"零成本"，记忆按项目 > Bot > 全局解析。

扩展这些模型时，最重要的不是新增字段，而是保持三条不变量：**权限只能收窄不能悄悄放宽、未知状态必须显式表达、外部输入必须先校验再落盘**。只要这三条不被破坏，新增授权等级、Routine 字段或待处理请求类型都可以在现有结构内安全完成。