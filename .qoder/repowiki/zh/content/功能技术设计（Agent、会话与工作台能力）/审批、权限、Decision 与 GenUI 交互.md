# 审批、权限、Decision 与 GenUI 交互

<cite>
**本文引用文件**
- [pending-requests.ts](file://src/shared/pending-requests.ts)
- [decision.ts](file://src/shared/decision.ts)
- [genui.ts](file://src/shared/genui.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [thread.ts](file://src/shared/thread.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [requests.ts](file://src/shared/log/requests.ts)
- [command-safety.ts](file://src/agent-host/command-safety.ts)
- [elicitation.ts](file://src/agent-host/elicitation.ts)
- [question-answers.ts](file://src/agent-host/question-answers.ts)
- [tools.ts（Decision）](file://src/agent-host/decision/tools.ts)
- [tools.ts（GenUI）](file://src/agent-host/genui/tools.ts)
- [tools.ts（设置）](file://src/agent-host/settings/tools.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [tools.ts（记忆）](file://src/agent-host/memory/tools.ts)
- [topics.ts](file://src/agent-host/guide/topics.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [host.ts](file://src/agent-host/host.ts)
- [host-feed.ts](file://src/main/island/host-feed.ts)
- [settings-change-entry.tsx](file://src/renderer/src/features/session/entries/settings-change-entry.tsx)
- [mcp-change-entry.tsx](file://src/renderer/src/features/session/entries/mcp-change-entry.tsx)
- [memory-entry.tsx](file://src/renderer/src/features/session/entries/memory-entry.tsx)
- [session-requests.test.ts](file://src/agent-host/integration/session-requests.test.ts)
- [work-session-readonly.test.ts](file://src/agent-host/bots/work-session-readonly.test.ts)
- [sessions.test.ts](file://src/agent-host/sessions.test.ts)
- [command-safety.test.ts](file://src/agent-host/command-safety.test.ts)
- [permission-modes.test.ts](file://src/shared/permission-modes.test.ts)
- [genui.test.ts](file://src/shared/genui.test.ts)
- [session-decision.test.ts](file://src/agent-host/decision/session-decision.test.ts)
- [tools.test.ts（设置）](file://src/agent-host/settings/tools.test.ts)
- [service.test.ts（记忆）](file://src/agent-host/memory/service.test.ts)
- [bot-main-permissions.test.ts](file://src/agent-host/bots/bot-main-permissions.test.ts)
</cite>

## 目录

1. [价值与边界](#价值与边界)
2. [入口与界面](#入口与界面)
3. [进程与模块](#进程与模块)
4. [数据模型](#数据模型)
5. [通信接口](#通信接口)
6. [安全与错误](#安全与错误)
7. [测试与排障](#测试与排障)
8. [契约、实现与测试对照表](#契约实现与测试对照表)

## 价值与边界

审批与决策机制解决的问题很具体：Agent 在执行命令、写文件、访问路径或调用外部服务之前，必须把“想做什么、为什么、可能有什么风险”交给用户确认；用户的回答必须回到同一个会话、同一个待处理项，并让等待中的回合继续运行。整个闭环都以会话线程中的条目为载体，因此事后可以从线程记录中追溯“谁在什么时候、在哪个界面、回答了什么”。

对于风险较低的配置类动作——普通设置项、已有 MCP 服务器或工具的开关、全局记忆写入——并非一律弹卡片。在符合条件的交互式会话中，这些动作会直接生效，并在会话线程中留下一条可撤销（Undo）的记录；不符合条件时（只读/计划模式、委托/后台/外部会话等）仍走卡片确认。安全边界设置与 MCP 新增服务器不属于直接生效范围，始终要求用户确认。

本章只描述当前代码中实际存在的审批与决策机制，覆盖权限审批、问题回答、计划审批、MCP 引导表单、Decision 卡片、GenUI 表单与控制步骤，以及设置、MCP、记忆工具的确认与直接生效规则。它不描述终端执行能力或任何远端执行服务；所有待处理项都由本机 Agent Host 持有，回答也由本机 Host 结算。本文涉及的研究与配置类输出仅为本地记录，不构成投资建议。

这一闭环由五个角色共同完成：

| 角色 | 在闭环中的职责 | 关键位置 |
|---|---|---|
| Agent / MCP 工具 | 发起权限请求、问题、表单、Decision、GenUI 卡片，或调用设置/MCP/记忆工具 | `request_decision`、`render_ui`、`change_settings`、`add_mcp_server`、`switch_mcp_servers`、`remember/update_memory/forget_memory` 与各执行器的权限事件 |
| Agent Host | 生成并持有待处理条目，判定直接生效范围，校验回答，结算并唤醒回合 | 会话线程、`directConfigAccess` 与 `permissions.respond` 等方法 |
| 统一投影 | 把线程条目归一化为“等待用户处理”的请求列表 | `pending-requests.ts` |
| Renderer / 面板 | 渲染权限卡片、命令预览、Diff、问题卡、Decision 与 GenUI，以及设置/MCP/记忆变更行 | 会话线程、集中式 requests 面板、菜单栏与刘海岛 |
| 用户 | 选择允许/拒绝、作答、挑选选项、提交表单，或撤销直接生效的配置变更 | 卡片按钮、选项、输入框与线程中的 Undo |

```mermaid
flowchart TB
    subgraph AgentSide["Agent 与工具侧"]
        A1["权限事件"]
        A2["提问请求"]
        A3["MCP 引导表单"]
        A4["request_decision"]
        A5["render_ui"]
        A6["control ask"]
        A7["设置 / MCP 开关 / 记忆工具"]
    end

    subgraph HostSide["Agent Host"]
        P["待处理条目"]
        D["directConfigAccess 判定"]
        L["直接变更线程行"]
        R["sessions.requests 快照"]
        V["参数校验"]
        S["首答结算与幂等"]
        W["唤醒回合"]
    end

    subgraph ViewSide["Renderer 与系统面板"]
        C["会话线程卡片"]
        Q["集中式 requests 面板"]
        I["菜单栏与刘海岛"]
        U["线程内的 Undo"]
    end

    A1 --> P
    A2 --> P
    A3 --> P
    A4 --> P
    A5 --> P
    A6 --> P
    A7 --> D
    D -->|直接生效| L
    D -->|需要确认| P
    P --> R
    R --> C
    R --> Q
    R --> I
    C --> V
    Q --> V
    V --> S
    S --> W
    S --> P
    L --> U
```

**图表来源**
- [agent-host.ts:2392-2402](file://src/shared/agent-host.ts#L2392-L2402)
- [agent-host.ts:3078-3147](file://src/shared/agent-host.ts#L3078-L3147)
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564)
- [tools.ts（设置）:678-798](file://src/agent-host/settings/tools.ts#L678-L798)
- [mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)
- [tools.ts（记忆）:535-560](file://src/agent-host/memory/tools.ts#L535-L560)
- [host-feed.ts:275-290](file://src/main/island/host-feed.ts#L275-L290)

### 关键术语

| 术语 | 含义 |
|---|---|
| 待处理项 | 线程中仍在等待用户回答的条目，例如带 `permission` 的工具条目、`decision` 条目、等待确认的设置/MCP 卡片或处于 `waiting` 的 `genui` 条目 |
| 权限请求 | Agent 请求允许一次或始终允许某次工具调用；回答以选项 id 表示 |
| 问题卡片 | Agent 通过一次提问携带多个问题，支持多选、自由文本与秘密输入 |
| 计划审批 | 权限请求的一种，卡片展示计划 Markdown 与上一版计划 |
| MCP 引导表单 | MCP 服务器经 Agent 请求用户填写表单，字段来自 JSON Schema |
| Decision 卡片 | Kettu 的 `request_decision` 视觉决策，2–4 个带预览的选项 |
| GenUI 卡片 | Kettu 的 `render_ui` 内联交互界面，分为被动探索与阻塞确认 |
| 权限模式 | 控制 Agent 在何种范围内自动批准，按 1–4 档由窄到宽排序 |
| 直接生效范围 | `directConfigAccess()` 判定可免弹卡片应用普通设置、已有 MCP 开关与全局记忆的会话范围 |
| 直接生效行 | 直接应用后在会话线程中留下的 `settings_change`、`mcp_change` 或 `memory` 行，带 Undo |

**本节来源**
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)
- [thread.ts:2140-2330](file://src/shared/thread.ts#L2140-L2330)
- [decision.ts:1-120](file://src/shared/decision.ts#L1-L120)
- [genui.ts:1-100](file://src/shared/genui.ts#L1-L100)
- [permission-modes.ts:1-60](file://src/shared/permission-modes.ts#L1-L60)

## 入口与界面

用户在会话线程里看到的每一张“等待卡”或“可撤销行”，本质上都对应线程中的一个条目。界面不是独立的数据源：它通过 `sessions.requests` 读取当前仍在等待的条目快照，通过会话补丁接收条目状态变化。这样，切换窗口、重开面板或在另一个设备上查看时，看到的是同一组待处理项。

### 卡片类型与线程条目

| 界面元素 | 对应线程条目 | 用户看到的内容 | 用户动作 |
|---|---|---|---|
| 权限请求卡片 | `tool` 条目的 `permission` | 工具类型、标题、涉及路径、命令原文、Agent 对命令的说明、风险标记与原因 | 选择允许一次、始终允许、拒绝一次或始终拒绝 |
| 命令预览 | `tool` 条目的 `rawInput` 与 `description` | 将要执行的命令文本，以及 Agent 用自然语言解释它做什么 | 结合风险标签决定是否允许 |
| 文件 Diff | 工具结果的 `ToolContent` 中 `type: "diff"` | 文件路径、修改前后文本、Hunk 列表与行号 | 审阅后允许或拒绝 |
| 问题卡片 | `tool` 条目的 `permission.questions` | 每个问题的标题、正文、选项、是否多选、是否允许自由文本 | 勾选选项、输入文本 |
| 计划审批 | `tool` 条目的 `permission.plan` | 计划 Markdown 与上一版计划 | 批准、要求修改或拒绝 |
| MCP 表单 | `tool` 条目的 `permission.elicitation` | 服务器名、说明与若干字段；或一个可打开的网页地址 | 填写字段或打开页面 |
| 控制步骤卡片 | `control_ask` 条目 | Agent 请用户在某个界面上完成的步骤及目标 | 完成或跳过 |
| Decision 卡片 | `decision` 条目 | 标题、上下文 Markdown、2–4 个带预览的选项、比较方式 | 选中一个、要求改版或选择都不选 |
| GenUI 表单卡 | `genui` 条目 | 标题、声明式节点或沙箱 HTML、状态 | 修改本地状态、提交、关闭 |
| 等待态卡片 | `decision.status === "waiting"` 或 `genui.status === "waiting"` | 仍在等待的提示 | 回答后卡片结算 |
| 站点来源卡 | `browser_origin` 条目 | 请求访问的站点来源 | 允许或拒绝 |
| 文件访问卡 | `file_access` 条目 | 需要访问的路径与访问方式 | 允许或拒绝 |
| Bot 升级卡 | `bot_work_request` 条目 | 工作会话上报的权限、提问、计划或表单请求 | 在主对话回答，Host 转发回工作会话 |
| 设置确认卡 / 设置变更行 | `settings_change` 条目 | 每行设置的名称、变更前后值；`asked` 为真时是确认卡，否则是已生效的变更行 | 点击 Change / Don't change，或在已生效行上撤销 |
| MCP 变更卡 / 变更行 | `mcp_change` 条目 | 新增的服务器，或每条服务器/Agent/项目/工具开关的启停变化 | 确认、拒绝，或在已生效的开关行上撤销 |
| 记忆写入行 / 提案卡 | `memory` 条目 | 写入层（global/bot/project）、动作、标题与内容预览 | 直接写入行可撤销；提案卡可接受或拒绝 |

`bot_work_request` 是一条特殊但重要的入口：工作会话中的请求会在所属 Bot 的主对话里显示，卡片保留 `workSessionId`、工作会话标题、工具标题与工具类型、路径、原始输入、权限请求与原因。用户在 Bot 主对话中回答后，Host 通过内部应答方法把结果送回工作会话。这样用户不必在两个会话之间来回切换，但线程仍能准确记录请求来源。

**本节来源**
- [thread.ts:1609-1657](file://src/shared/thread.ts#L1609-L1657)
- [thread.ts:1742-1787](file://src/shared/thread.ts#L1742-L1787)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)
- [thread.ts:2140-2330](file://src/shared/thread.ts#L2140-L2330)
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [agent-host.ts:2380-2402](file://src/shared/agent-host.ts#L2380-L2402)
- [agent-host.ts:2630-2669](file://src/shared/agent-host.ts#L2630-L2669)
- [settings-change-entry.tsx:110-270](file://src/renderer/src/features/session/entries/settings-change-entry.tsx#L110-L270)
- [mcp-change-entry.tsx:210-480](file://src/renderer/src/features/session/entries/mcp-change-entry.tsx#L210-L480)
- [memory-entry.tsx:40-210](file://src/renderer/src/features/session/entries/memory-entry.tsx#L40-L210)

### 集中式 requests 面板与刘海岛

`sessions.requests` 返回三样东西：仍在等待的线程条目、每个条目开始等待的时间 `askedAt`、以及等待用户启动的工作流建议 `suggestions`。会话摘要中的 `permissionCount` 统计的就是这些等待项；会话关闭后，该会话不再返回待处理条目。

统一投影 `pendingRequest()` 把条目映射为更小的“请求”视图：

| 投影类型 | 来源条目 | 出现条件 | 说明 |
|---|---|---|---|
| `tool` | `tool` | 条目带 `permission` | 普通工具审批 |
| `tool` | `bot_work_request` | 条目带 `permission` | 复用工具审批模型，并附带 `workSessionId` |
| `origin` | `browser_origin` | `decision === null` | 站点来源尚未回答 |
| `file_access` | `file_access` | `source === "tool"` 且 `outcome === null` | 路径访问尚未结算 |
| `step` | `control_ask` | `outcome === null` | 用户步骤尚未完成 |
| `decision` | `decision` | `status === "waiting"` | 视觉决策等待回答；在刘海岛上只作提醒 |
| `other` | `genui` 或其他等待条目 | `genui.status === "waiting"` 或默认分支 | 只有窗口能回答的卡片 |

菜单栏与刘海岛直接使用这个投影：`pendingRequests(visibleEntries)` 把可见条目压平成请求列表。Decision 卡片在岛上只显示提醒，真正回答仍在窗口内完成；GenUI 被归入“其他”，因为它的交互只有窗口能承载。

**本节来源**
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [agent-host.ts:2392-2402](file://src/shared/agent-host.ts#L2392-L2402)
- [host-feed.ts:275-290](file://src/main/island/host-feed.ts#L275-L290)

## 进程与模块

审批与决策跨越 Agent、Host、Renderer 与系统面板四层。需要注意的是，Host 中的“待处理项”是线程条目的状态，而 `pending-requests.ts` 是给面板使用的只读投影；两者不是两套数据，而是同一份线程状态的两个视图。设置、MCP 与记忆工具先经过 `directConfigAccess` 判定：符合条件的会话直接应用并写入可撤销的线程行，否则生成待处理卡片。

```mermaid
flowchart LR
    subgraph AgentLayer["Agent 层"]
        AG["执行器与 MCP 工具"]
        DT["DecisionTools"]
        GT["GenUiTools"]
        CS["command-safety"]
        EL["elicitation"]
        QA["question-answers"]
        ST["SettingsTools"]
        MT["McpTools"]
        MM["MemoryTools"]
    end

    subgraph HostLayer["Host 层"]
        SS["会话线程与待处理条目"]
        DC["directConfigAccess"]
        SR["sessions.requests"]
        PR["permissions.respond"]
        CA["control.answerAsk"]
        GN["genui.saveState / submit / dismiss"]
        DN["decisions.answer / undo"]
        BW["sessions.toolRespondPermission"]
        SA["settings.answerChange / undoChange"]
        MA["market.answerMcpChange / undoMcpChange"]
        ME["sessions.answerMemory / undoMemory"]
        VD["validate 参数校验"]
    end

    subgraph RenderLayer["Renderer 与面板"]
        TH["线程卡片与变更行"]
        RP["requests 面板"]
        IS["菜单栏与刘海岛"]
    end

    AG --> SS
    DT --> SS
    GT --> SS
    ST --> DC
    MT --> DC
    MM --> DC
    DC -->|直接生效| SS
    DC -->|需要确认| SS
    CS --> AG
    EL --> SS
    QA --> SS
    SS --> SR
    SR --> TH
    SR --> RP
    SR --> IS
    TH --> VD
    RP --> VD
    IS --> VD
    VD --> PR
    VD --> CA
    VD --> GN
    VD --> DN
    VD --> BW
    VD --> SA
    VD --> MA
    VD --> ME
    PR --> SS
    CA --> SS
    GN --> SS
    DN --> SS
    BW --> SS
    SA --> SS
    MA --> SS
    ME --> SS
```

**图表来源**
- [tools.ts（Decision）:1-200](file://src/agent-host/decision/tools.ts#L1-L200)
- [tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200)
- [command-safety.ts:1-200](file://src/agent-host/command-safety.ts#L1-L200)
- [elicitation.ts:1-200](file://src/agent-host/elicitation.ts#L1-L200)
- [question-answers.ts:1-91](file://src/agent-host/question-answers.ts#L1-L91)
- [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564)
- [host.ts:1117-1126](file://src/agent-host/host.ts#L1117-L1126)
- [host.ts:1215-1225](file://src/agent-host/host.ts#L1215-L1225)
- [host.ts:1737-1744](file://src/agent-host/host.ts#L1737-L1744)
- [agent-host.ts:2380-2402](file://src/shared/agent-host.ts#L2380-L2402)
- [agent-host.ts:2740-2785](file://src/shared/agent-host.ts#L2740-L2785)
- [agent-host.ts:3078-3147](file://src/shared/agent-host.ts#L3078-L3147)
- [validate.ts:1330-1340](file://src/agent-host/validate.ts#L1330-L1340)

### 模块职责

| 模块 | 职责 | 关键导出或行为 |
|---|---|---|
| `shared/pending-requests.ts` | 将线程条目投影为面板可用的等待请求 | `PendingRequest`、`pendingRequest()`、`pendingRequests()` |
| `shared/thread.ts` | 定义权限、问题、表单、Decision、GenUI、设置/MCP/记忆条目与工具结果的数据结构 | `PendingPermission`、`PendingQuestion`、`QuestionAnswer`、`PermissionKind`、`SettingsChangeEntry`、`McpChangeEntry`、`MemoryWriteEntry`、`isMemoryProposal()` |
| `shared/decision.ts` | Decision 的格式、状态、限制、校验与回退 Markdown | `DECISION_WAIT_MS`、`DECISION_UNDO_GRACE_MS`、`DecisionSnapshot`、`DecisionAnswer` |
| `shared/genui.ts` | GenUI 的格式、节点白名单、沙箱策略与限制 | `GENUI_LIMITS`、`GENUI_SANDBOX_CSP`、`GENUI_NODE_TYPES` |
| `shared/permission-modes.ts` | 权限模式排序、跨执行器继承与 Bot 上限校验 | `MODE_RANKS`、`permissionModeRank()`、`effectiveModeOf()` |
| `shared/settings-catalog.ts` | 设置项目录与“是否总是询问”的判定 | `asksAlways()` |
| `agent-host/command-safety.ts` | 判定 shell 命令是否可用于“始终允许”规则 | `commandSteps()`、`unsafeCommand()`、`riskyRequest()` |
| `agent-host/elicitation.ts` | 把 MCP 表单的 JSON Schema 转成卡片字段，并校验提交值 | `formFields()`、`isWebUrl()` |
| `agent-host/question-answers.ts` | 校验与格式化提问回答 | `checkAnswers()`、`answeredQuestions()`、`questionsResult()` |
| `agent-host/decision/tools.ts` | 暴露 `request_decision` 工具并管理阻塞等待 | `DecisionTools`、`DECISION_TOOL_NAMES` |
| `agent-host/genui/tools.ts` | 暴露 `render_ui` 工具并管理被动/阻塞交互 | `GenUiTools`、`GENUI_TOOL_NAMES` |
| `agent-host/settings/tools.ts` | 暴露 `find_settings`、`open_settings`、`change_settings`；判定直接生效或卡片确认，并支持 Undo | `SETTINGS_TOOLS`、`SETTINGS_WAIT_MS`、`SettingsTools` |
| `agent-host/marketplace/mcp-tools.ts` | 暴露 `list_mcp_servers`、`read_mcp_server`、`check_mcp_server`、`add_mcp_server`、`switch_mcp_servers`；新增始终确认，开关可直效 | `MCP_TOOLS`、`MCP_ASKING_TOOLS`、`MCP_WAIT_MS`、`McpTools` |
| `agent-host/memory/tools.ts` | 暴露 `list_memories`、`read_memory`、`remember`、`update_memory`、`forget_memory`；决定全局记忆直写或提案 | `MEMORY_TOOLS`、`MemoryTools`、`mustPropose()` |
| `agent-host/guide/topics.ts` | 向 Agent 说明设置与 MCP 工具何时直接生效、何时询问 | `settings`、`mcp` 主题文本 |
| `agent-host/validate.ts` | 校验 Host 方法参数，包括权限应答 | `permissionResponseParams()` 与方法映射 |
| `agent-host/sessions.ts` | 真正结算待处理项、判定直接配置访问、记录回答来源设备、返回幂等错误 | `directConfigAccess()`、`ALREADY_ANSWERED` 处理与线程补丁 |
| `agent-host/host.ts` | 把会话能力注入设置、MCP、记忆工具 | `directAccess`、`directSwitch`、`directGlobal` 接线 |
| `main/island/host-feed.ts` | 把等待请求送入刘海岛/菜单栏 | `pendingRequests(visibleEntries)` |

### 权限请求的回答时序

下面这条时序描述了最常见的“工具审批”路径。Agent 的请求先变成线程条目，Renderer 通过快照和补丁看到它；用户回答后，Host 校验参数、判定是否首答，再把回答交回 Agent。

```mermaid
sequenceDiagram
    participant Agent as "Agent 进程"
    participant Host as "Agent Host"
    participant Store as "会话线程"
    participant UI as "Renderer 与面板"

    Agent->>Host: "权限请求：requestId、选项、问题或表单"
    Host->>Host: "生成 PendingPermission 并做参数校验"
    Host->>Store: "entry.add 或 entry.update 补丁"
    Store-->>UI: "PatchBatch 更新线程"
    UI->>Host: "sessions.requests 读取快照"
    Host-->>UI: "entries、askedAt、suggestions"
    UI->>UI: "渲染权限卡片、命令预览、Diff、问题卡"
    UI->>Host: "permissions.respond(optionId | answers | values)"
    Host->>Host: "校验参数并判定是否首答"
    alt 首次回答
        Host->>Agent: "回传回答并唤醒回合"
        Host->>Store: "entry.update：结果、状态与设备"
        Store-->>UI: "补丁：卡片结算并移除"
    else 重复回答
        Host-->>UI: "not_found，data.reason = ALREADY_ANSWERED"
    end
```

**图表来源**
- [agent-host.ts:2775-2785](file://src/shared/agent-host.ts#L2775-L2785)
- [agent-host.ts:1089-1092](file://src/shared/agent-host.ts#L1089-L1092)
- [thread.ts:2214-2235](file://src/shared/thread.ts#L2214-L2235)
- [thread.ts:2380-2400](file://src/shared/thread.ts#L2380-L2400)
- [sessions.ts:8185-8200](file://src/agent-host/sessions.ts#L8185-L8200)
- [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520)

### Decision 的阻塞等待

Decision 工具既可以是“发卡即返回”的非阻塞模式，也可以是“最多等待 10 分钟”的阻塞模式。阻塞模式下，工具调用会持有一个等待结果；用户回答、撤回、超时或回合结束都会让这个等待结束，并把结构化结果返回给 Agent。

```mermaid
sequenceDiagram
    participant Agent as "Agent"
    participant Tool as "DecisionTools"
    participant Store as "Host 线程"
    participant UI as "Renderer"

    Agent->>Tool: "request_decision(title, context, options, wait)"
    Tool->>Tool: "严格校验、解析预览、生成回退 Markdown"
    alt 新建卡片
        Tool->>Store: "create：decision 条目 status = waiting"
    else 带 id
        Tool->>Store: "update：version + 1"
    end
    Store-->>UI: "decision 卡片与状态"
    UI->>Store: "decisions.answer(kind, optionId, note)"
    Store->>Store: "1.2 秒撤销宽限期"
    Store-->>Tool: "answered、withdrawn、expired 或 ended"
    Tool-->>Agent: "结构化结果与下一步提示"
```

**图表来源**
- [tools.ts（Decision）:1-200](file://src/agent-host/decision/tools.ts#L1-L200)
- [tools.ts（Decision）:200-599](file://src/agent-host/decision/tools.ts#L200-L599)
- [decision.ts:1-120](file://src/shared/decision.ts#L1-L120)
- [agent-host.ts:3118-3132](file://src/shared/agent-host.ts#L3118-L3132)

### GenUI 的被动与阻塞路径

GenUI 工具有两种模式：`spec` 使用受限的声明式节点，`html` 使用沙箱微应用；交互模式则分为 `passive` 与 `blocking`。被动模式下的状态变化只保存在本地，提交会触发一个新的回合；阻塞模式会等待用户提交或关闭，然后让等待中的工具调用返回。

```mermaid
flowchart TD
    A["render_ui 调用"] --> B{"mode"}
    B -->|spec| C["校验节点白名单、键名与资源上限"]
    B -->|html| D["校验 HTML 与沙箱 CSP"]
    C --> E{"interaction"}
    D --> E
    E -->|passive| F["active 卡片：本地状态"]
    E -->|blocking| G["waiting 卡片：阻塞等待"]
    F --> H["genui.saveState：只保存状态"]
    F --> I["genui.submit：触发被动回合"]
    G --> J["genui.submit 或 genui.dismiss"]
    J --> K["结算阻塞等待，工具调用返回"]
    I --> K
```

**图表来源**
- [tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200)
- [genui.ts:1-100](file://src/shared/genui.ts#L1-L100)
- [agent-host.ts:3091-3117](file://src/shared/agent-host.ts#L3091-L3117)

### 设置、MCP 与记忆工具的确认路径

这三个工具族共用同一套判定思路：先确定调用者会话是否具备直接配置访问权，再看动作本身是否属于始终确认的范围。

```mermaid
flowchart TD
    S["change_settings / switch_mcp_servers / remember|update_memory|forget_memory"] --> T{"动作类型"}
    T -->|add_mcp_server| C1["始终卡片确认（任意模式）"]
    T -->|安全边界设置 asksAlways| C1
    T -->|MCP 工具/服务器开关| D1{"!external 且 directConfigAccess？"}
    T -->|普通设置| D1
    T -->|全局记忆| D2{"!external 且 directGlobal？"}
    T -->|项目记忆| WR["直接写入并留可撤销行"]
    T -->|Bot 记忆| E{"requiresConfirmation？"}
    D1 -->|是| WR2["直接应用并留可撤销行"]
    D1 -->|否| C2["卡片确认，等待 10 分钟"]
    D2 -->|是| WR2
    D2 -->|否| C2
    E -->|是| C2
    E -->|否| WR2
    C1 --> W["重复调用复用同一卡片"]
    C2 --> W
```

**图表来源**
- [tools.ts（设置）:44-49](file://src/agent-host/settings/tools.ts#L44-L49)
- [tools.ts（设置）:771-798](file://src/agent-host/settings/tools.ts#L771-L798)
- [settings-catalog.ts:2095-2105](file://src/shared/settings-catalog.ts#L2095-L2105)
- [mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)
- [mcp-tools.ts:47-58](file://src/agent-host/marketplace/mcp-tools.ts#L47-L58)
- [tools.ts（记忆）:535-560](file://src/agent-host/memory/tools.ts#L535-L560)
- [host.ts:1741-1744](file://src/agent-host/host.ts#L1741-L1744)

### 命令风险分类

`command-safety.ts` 的目标不是精确执行命令，而是判断“这条命令能否被纳入始终允许规则”。它的策略非常保守：只要无法完整、可信地读懂命令，就当作不安全；因为错误地判为“安全”会把一条危险命令永久写进允许规则，而错误地判为“不安全”最多只是让用户多点一次允许。

```mermaid
flowchart TD
    S["命令文本"] --> P["commandSteps 解析"]
    P --> N{"可完整解析？"}
    N -->|否| U["不安全"]
    N -->|是| L["逐步骤检查"]
    L --> V{"变量赋值在允许列表？"}
    V -->|否| U
    V -->|是| D{"命令名属于破坏性集合？"}
    D -->|是| U
    D -->|否| O{"开放前缀且后续仍可改变执行？"}
    O -->|是| U
    O -->|否| Q{"工具类型"}
    Q -->|delete| R["标记 Risky"]
    Q -->|execute 且命令缺失或不安全| R
    Q -->|其他| OK["不标记 Risky"]
    U --> R
```

解析器按 `&&`、`||`、`;` 与 `|` 切分命令，并拒绝以下文本：变量展开、命令替换、子 shell、分组、重定向、通配符、后台任务、注释、换行、未闭合引号与空步骤。单引号内按字面处理；双引号内遇到 `$`、反引号、`!` 或控制字符就判定为不可读。PowerShell 下反斜杠是字面量，因此单独按 PowerShell 规则解析。

变量赋值只允许 `CI`、`NODE_ENV`、`DEBUG`、`PORT`、`HOST`、`TZ`、`LANG` 等纯传值变量，以及 `VITE_*`、`NEXT_PUBLIC_*`、`REACT_APP_*`、`PUBLIC_*`；像 `PATH`、`HOME`、`LD_PRELOAD`、`GIT_*`、`NODE_OPTIONS` 这类可能改变加载或执行的变量会被判为不安全。破坏性集合覆盖删除、权限变更、进程终止、磁盘格式化与提权等命令，例如 `rm`、`rmdir`、`unlink`、`shred`、`dd`、`mkfs`、`diskutil`、`rimraf`、`del`、`remove-item`、`sudo`、`su`、`pkexec`、`chmod`、`chown`、`kill`、`killall`、`pkill`、`taskkill`、`stop-process`。

`riskyRequest()` 的规则更直接：`delete` 一律视为 Risky；`execute` 在没有命令文本或命令不安全时视为 Risky；其他工具类型不会仅因这条规则被标记。对于“允许某个前缀”的规则，`unsafeCommandPrefix()` 会检查前缀最后一步是否仍然开放；对于 exec 策略的 argv 前缀，`unsafeArgvPrefix()` 要求每个词都是普通词，且步骤本身安全。

**本节来源**
- [command-safety.ts:1-200](file://src/agent-host/command-safety.ts#L1-L200)
- [command-safety.test.ts](file://src/agent-host/command-safety.test.ts)

### 问题与表单

问题卡片直接承载 Agent 的提问。`PendingQuestion` 包含标题、问题正文、是否多选、选项、是否允许自由文本、是否为秘密输入。回答以 `QuestionAnswer` 表示：问题序号、选中的选项下标与可选文本。

`checkAnswers()` 会拒绝这些情况：问题序号不存在、同一问题被回答两次、同一选项被选两次、选项下标不存在、问题不允许文本却收到文本、回答为空、单选问题给了多个选择。`answerWords()` 会按回答中的下标升序取出选项标签，再追加用户输入的文本；`answeredQuestions()` 记录每个问题是否回答，秘密问题的答案只保留“已回答”标记，不保留内容。`questionsResult()` 在没有回答时把结果视为拒绝一次，在有回答时视为允许一次，并使用合成选项 id `answers`。

MCP 表单则来自 JSON Schema。`formFields()` 把对象属性转换为卡片字段，最多 100 个字段、键名最长 200 字符；支持字符串、数字、整数、布尔与字符串数组。字符串支持 `email`、`uri`、`date`、`date-time` 格式；枚举可用 `enum` 与 `enumNames`，也可用 `oneOf` 的 `const` 与 `title`；数组使用 `items.enum` 或 `items.anyOf`。一旦遇到无法表示的嵌套对象、未知格式或非对象 schema，函数返回 `null`，调用方就不会生成表单卡片。URL 类型的引导只接受 `http` 或 `https` 地址。

**本节来源**
- [question-answers.ts:1-91](file://src/agent-host/question-answers.ts#L1-L91)
- [thread.ts:2280-2330](file://src/shared/thread.ts#L2280-L2330)
- [elicitation.ts:1-200](file://src/agent-host/elicitation.ts#L1-L200)

### 权限模式与自动批准范围

权限模式回答的问题是：在什么范围内，Agent 可以不问用户就行动。`permission-modes.ts` 把可排序的执行器的模式映射到 1–4 档：1 档在改动前询问，4 档从不再询问。跨执行器的工作流权限档位是 `ask`、`accept-edits`、`auto`、`full-access`。任务开始时可以捕获一份任务级权限策略，来源标记为显式选择或从源会话继承。

| 执行器 | 1 档 | 2 档 | 3 档 | 4 档 |
|---|---|---|---|---|
| `claude-code` | `plan`、`default`、`dontAsk` | `acceptEdits` | `auto` | `bypassPermissions` |
| `codex` | `read-only` | `workspace-write` | `agent` | `agent-full-access` |
| `deepseek` | `plan`、`read-only` | `workspace-write` | 无 | `danger-full-access` |
| `antigravity` | `default`、`plan` | `accept-edits` | `auto` | 全访问常量 |
| `grok` | `plan`、`default` | 无 | `auto` | `bypassPermissions` |
| `pi` | `default`、`plan` | `accept-edits` | `auto` | `full-access` |
| `omp` | `default`、`plan` | 无 | `auto` | `full-access` |

未排序的执行器不参与这张档位表。`effectiveModeOf()` 从会话配置中读取当前模式，并返回选项 id、值与是否处于计划模式；如果配置里有一个待重启的全访问升级，它会把待生效值也当作有效值；Codex 的 `collaboration_mode` 为 `plan` 时同样视为计划模式。

Kettu 还定义了两个合成选项：会话级“始终允许”的 `__kettu_allow_session__`，以及 Bot 级持久 MCP 授权的 `__kettu_allow_bot_mcp__`。会话级“始终允许”可以作为一次性的门禁，也可以转换成某个模式选项的修改。Bot 对话入口的上限则由 `botModeAllowedByCeiling()` 校验：`read` 最多 1 档，`write` 最多 2 档，`commands` 最多 3 档，`full` 不设限；全访问模式在非 `full` 上限下一律不被允许。

**本节来源**
- [permission-modes.ts:1-200](file://src/shared/permission-modes.ts#L1-L200)
- [permission-modes.test.ts](file://src/shared/permission-modes.test.ts)

### 直接配置生效范围（directConfigAccess）

设置、MCP 开关与全局记忆的“免弹卡片直接生效”不再只由 Full access 决定，而由 `SessionManager.directConfigAccess(sessionId)` 统一判定。该方法返回 `true` 需同时满足：

| 条件 | 说明 |
|---|---|
| 会话在线且未在关闭中 | 已关闭或正在关闭的会话没有线程行可留，也不直接生效 |
| 当前不是非用户回合 | 当存在进行中的回合且不是用户发起的回合（`live.turn && !live.userTurn`）时返回 `false` |
| 不是派生或远程启动的会话 | 有 `parentId`、`startedBy` 或 `remoteStartedBy` 的会话返回 `false` |
| 来源是用户会话或归属主来源的 Bot 主对话 | `origin === 'user'`，或 `origin === 'bot_main'` 且该 Bot 的 `sourceKind` 未设置或为 `main`；外部会话返回 `false` |
| 模式不是只读或计划模式 | 通过 `effectiveModeOf()` 检查，`planning` 为真或值为只读模式时不满足；没有有效模式配置时视为满足 |

Host 在三处把该判定注入工具：

| 工具族 | Host 注入 | 直接生效对象 | 仍走卡片确认的情形 |
|---|---|---|---|
| 设置（`SETTINGS_TOOLS`：`find_settings`、`open_settings`、`change_settings`） | `directAccess: (sessionId) => sessions.directConfigAccess(sessionId)` | 普通设置行 | `directAccess` 为假，或本次变更包含 `asksAlways()` 判定的安全边界行 |
| MCP（`MCP_TOOLS`：`list_mcp_servers`、`read_mcp_server`、`check_mcp_server`、`add_mcp_server`、`switch_mcp_servers`） | `directSwitch: (sessionId) => sessions.directConfigAccess(sessionId)` | `switch_mcp_servers`：已有服务器/Agent/项目/工具的开关 | `add_mcp_server` 在任何模式下始终确认；`switch_mcp_servers` 在外部会话或 `directConfigAccess` 为假时确认 |
| 记忆（`MEMORY_TOOLS`：`list_memories`、`read_memory`、`remember`、`update_memory`、`forget_memory`） | `directGlobal: (caller) => !caller.external && sessions.directConfigAccess(caller.sessionId)` | 全局记忆写入（`directGlobal` 为真） | 全局记忆在 `directGlobal` 为假时走提案；Bot 记忆由 `requiresConfirmation`（外部 Bot 会话）决定是否提案；项目记忆始终直接写入 |

**本节来源**
- [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564)
- [host.ts:1120-1126](file://src/agent-host/host.ts#L1120-L1126)
- [host.ts:1220-1224](file://src/agent-host/host.ts#L1220-L1224)
- [host.ts:1741-1744](file://src/agent-host/host.ts#L1741-L1744)
- [tools.ts（设置）:771-790](file://src/agent-host/settings/tools.ts#L771-L790)
- [mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)
- [tools.ts（记忆）:535-560](file://src/agent-host/memory/tools.ts#L535-L560)
- [bot-main-permissions.test.ts:100-136](file://src/agent-host/bots/bot-main-permissions.test.ts#L100-L136)

## 数据模型

所有待处理项都挂在会话线程上，因此第一层身份是 `sessionId`；具体条目用 `entryId` 定位，权限请求另用 `requestId` 关联回答。Bot 升级请求额外携带 `workSessionId`，用于说明它来自哪个工作会话。回答本身不携带独立的“回合 id”，它通过所属会话与条目回到正在等待的那次工具调用。

```mermaid
classDiagram
    class PendingRequest {
        +string kind
        +string entryId
    }

    class PendingPermission {
        +string requestId
        +PermissionOption[] options
        +PendingQuestion[] questions
        +Plan plan
        +PendingElicitation elicitation
        +boolean risky
        +string risk
        +string reason
    }

    class PermissionOption {
        +string id
        +string name
        +PermissionKind kind
        +string description
        +boolean preferred
        +boolean note
    }

    class PendingQuestion {
        +string header
        +string question
        +boolean multiSelect
        +boolean allowsText
        +boolean secret
    }

    class QuestionAnswer {
        +number question
        +number[] choices
        +string text
    }

    class PendingElicitation {
        +string kind
        +string server
        +string message
    }

    class FormField {
        +string key
        +string title
        +boolean required
        +string type
    }

    class DecisionSnapshot {
        +number version
        +string title
        +string context
        +DecisionOption[] options
        +string compare
        +string status
        +DecisionAnswer answer
        +string fallbackMarkdown
        +number at
    }

    class DecisionOption {
        +string id
        +string label
        +string summary
        +string then
        +boolean recommended
        +string role
        +DecisionOptionPreview preview
    }

    class DecisionAnswer {
        +string kind
        +string optionId
        +string optionLabel
        +string note
        +number answeredAt
        +boolean pendingDispatch
    }

    class GenUiCard {
        +string mode
        +string interaction
        +string status
        +GenUiState state
    }

    class SettingsChangeEntry {
        +string id
        +SettingChangeItem[] items
        +boolean asked
        +number expiresAt
        +SettingsChangeOutcome outcome
    }

    class McpChangeEntry {
        +string id
        +string action
        +McpAddServer server
        +McpSwitchItem[] items
        +McpRestore[] restore
        +number expiresAt
        +McpChangeOutcome outcome
    }

    class MemoryWriteEntry {
        +string id
        +string layer
        +string action
        +string memoryId
        +string status
        +string undo
        +MemoryDraft draft
    }

    PendingRequest --> PendingPermission
    PendingRequest --> DecisionSnapshot
    PendingRequest --> GenUiCard
    PendingPermission --> PermissionOption
    PendingPermission --> PendingQuestion
    PendingPermission --> PendingElicitation
    PendingElicitation --> FormField
    PendingQuestion --> QuestionAnswer
    DecisionSnapshot --> DecisionOption
    DecisionSnapshot --> DecisionAnswer
```

**图表来源**
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [thread.ts:1609-1657](file://src/shared/thread.ts#L1609-L1657)
- [thread.ts:1742-1787](file://src/shared/thread.ts#L1742-L1787)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)
- [thread.ts:2214-2330](file://src/shared/thread.ts#L2214-L2330)
- [decision.ts:1-160](file://src/shared/decision.ts#L1-L160)
- [genui.ts:60-200](file://src/shared/genui.ts#L60-L200)

### 权限与提问字段

`PendingPermission` 的核心字段是 `requestId` 与 `options`。选项包含 id、显示名、`PermissionKind`、描述、是否默认选中与是否需要备注；`PermissionKind` 只有四种：`allow_once`、`allow_always`、`reject_once`、`reject_always`。`questions` 存在时表示这不是普通的允许/拒绝，而是一次提问；此时 `options` 会保存第一个问题的选项，供不认识 `questions` 的旧客户端降级使用。

`plan` 保存计划 Markdown 与上一版计划；`elicitation` 保存 MCP 服务器的表单或网页请求；`risky` 是旧版布尔风险标记，`risk` 是新的三档等级 `safe`、`risky`、`destructive`，存在时优先于 `risky`；`reason` 是主进程给出的解释，例如 Auto 模式为何仍要求确认。

问题选项只包含标签与描述，选项下标就是回答中的选择值。秘密问题的答案不会进入线程记录，只留下“已回答”的布尔值。

### 设置、MCP 与记忆条目

- `SettingsChangeEntry`（`kind: 'settings_change'`）：记录一次设置变更的 `items`（每行的 id、位置、名称、前后值、可选警告与设置页跳转位置）、`asked`、`expiresAt` 与 `outcome`。直接生效时 `asked` 为 `false`、`expiresAt` 为 `null`、`outcome` 为 `{ kind: 'changed' }`；卡片确认时 `asked` 为 `true`，`outcome` 可能为 `changed`（含 `undone` 或 `stale`）、`declined`、`expired`、`ended` 或 `failed`。[thread.ts:1609-1657](file://src/shared/thread.ts#L1609-L1657)
- `McpChangeEntry`（`kind: 'mcp_change'`）：`action` 为 `add` 或 `switch`。新增时 `server` 保存待添加服务器；开关时 `items` 保存每条开关变化，`restore` 保存撤销所需的回滚信息。直接应用开关时 `expiresAt` 为 `0`、`outcome` 为 `{ kind: 'done' }`；卡片确认时等待用户回答并在 `outcome` 中记录结果。[thread.ts:1742-1787](file://src/shared/thread.ts#L1742-L1787)
- `MemoryWriteEntry`（`kind: 'memory'`）：记录 `layer`（`project`、`bot`、`global`）、`action`（`remember`、`update`、`forget`）、`memoryId`、`title`、`status`、`undo` 与 `draft`。直接写入时为 `written`（可撤销后变为 `undone`）；确认提案时为 `proposed`（随后为 `accepted` 或 `declined`）。[thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)

判断记忆条目是不是“提案”的 `isMemoryProposal()` 只检查 `status` 是否为 `proposed`、`accepted` 或 `declined`，不再按 `layer` 判断；`isMemoryStep()` 则是它的反义，用于把直接写入行渲染成步骤卡。[thread.ts:2085-2097](file://src/shared/thread.ts#L2085-L2097)

### Decision 数据与限制

Decision 的格式版本是 1，状态有 `waiting`、`answered`、`withdrawn`、`expired`。回答类型有 `pick`、`revise`、`none`：`pick` 选中一个选项，`revise` 要求改版并必须带备注，`none` 表示都不选。回答可以记录作答时间、作答设备与 `pendingDispatch`；`pendingDispatch` 用于 1.2 秒撤销宽限期，在此期间撤销不会把回答发送给会话。

每个选项必须提供 id、标签、摘要、选中后的下一步说明与预览。预览必须且只能是三种之一：`{ artifact, frame }`、`{ image }` 或 `{ html }`。预览结果会记录 Artifact id 与锁定版本、图片或 HTML 的 blob 哈希、MIME 类型、渲染出的 PNG 回退图以及宽高。Decision 的比较方式有 `swipe`、`side`、`flip`；未指定时，两个选项默认 `swipe`，三到四个选项默认 `side`。

| Decision 限制 | 值 |
|---|---|
| 选项数量 | 2–4 |
| 卡片 id | 128 字符 |
| 选项 id | 64 字符 |
| 标题 | 160 字符 |
| 上下文 | 16,384 字符 |
| 选项标签 | 120 字符 |
| 选项摘要 | 240 字符 |
| 下一步说明 | 500 字符 |
| 备注 | 4,000 字符 |
| 帧 id | 128 字符 |
| 图片路径 | 1,024 字符 |
| 图片大小 | 10 MB |
| HTML 大小 | 与 GenUI 的 256 KB 上限一致 |
| 历史保留 | 20 条 |
| 默认 HTML 预览尺寸 | 720 × 480 |
| 阻塞等待 | 10 分钟 |
| 撤销宽限 | 1.2 秒 |

### GenUI 数据与限制

GenUI 的格式版本是 1，模式有 `spec` 与 `html`，交互有 `passive` 与 `blocking`，状态有 `active`、`waiting`、`submitted`、`dismissed`、`error`。状态键必须匹配 `^[a-zA-Z_][a-zA-Z0-9_.-]{0,63}$`。声明式节点白名单包含布局、文本、指标、徽章、进度、键值、提示、表格、图表、滑块、数字输入、文本输入、开关、分段、下拉、单选组、复选组、日期选择与按钮等 23 种类型；不在白名单内的节点不会被渲染。

| GenUI 限制 | 值 |
|---|---|
| 标题 | 120 字符 |
| 副标题 | 240 字符 |
| `spec` 负载 | 128 KB |
| `html` 负载 | 256 KB |
| 高度 | 160–680 px，默认 360 px |
| 状态大小 | 32 KB |
| 状态键数量 | 64 |
| 节点总数 | 120 |
| 嵌套深度 | 8 |
| 单节点子项 | 40 |
| 选项数 | 50 |
| 标签页 | 8 |
| 键值项 | 30 |
| 表格列 | 12 |
| 表格行 | 200 |
| 表格筛选 | 8 |
| 图表数据点 | 60 |
| 底部动作 | 4 |
| 文本长度 | 4,000 字符 |
| 标签长度 | 160 字符 |
| 表达式长度 | 256 字符 |
| 摘要长度 | 300 字符 |
| HTML 帧总大小 | 512 KB |

GenUI 的 HTML 微应用使用严格离线 CSP：默认不允许任何来源，脚本与样式只允许内联，图片只允许 `data:` 与 `blob:`，字体只允许 `data:`，连接、表单提交、基础 URI、子帧与对象一律禁止。表达式由纯 AST 求值器处理，不执行任意代码。

**本节来源**
- [thread.ts:1609-1657](file://src/shared/thread.ts#L1609-L1657)
- [thread.ts:1742-1787](file://src/shared/thread.ts#L1742-L1787)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)
- [thread.ts:2214-2330](file://src/shared/thread.ts#L2214-L2330)
- [decision.ts:1-160](file://src/shared/decision.ts#L1-L160)
- [genui.ts:1-200](file://src/shared/genui.ts#L1-L200)
- [elicitation.ts:1-40](file://src/agent-host/elicitation.ts#L1-L40)

## 通信接口

Host 暴露的审批与决策方法可以分为三类：读取待处理项、回答某个具体卡片或写回答案、以及撤销直接生效的配置行。大多数回答方法返回 `void`，Renderer 先做乐观更新，再通过线程补丁得到最终状态；Decision 的回答会返回回答时间与撤销截止时间。

| 方法 | 参数 | 返回值 | 语义 |
|---|---|---|---|
| `sessions.requests` | `sessionId` | `entries`、`askedAt?`、`suggestions?` | 读取会话中仍在等待的条目快照；关闭的会话不返回条目 |
| `permissions.respond` | `sessionId`、`requestId`、`optionId?`、`note?`、`answers?`、`values?` | `void` | 回答权限、问题或 MCP 表单；`optionId`、`answers`、`values` 三者按卡片类型取其一 |
| `control.answerAsk` | `sessionId`、`entryId`、`outcome` | `void` | 回答用户步骤卡片；首次回答生效 |
| `genui.saveState` | `sessionId`、`entryId`、`state` | `void` | 只保存 GenUI 本地状态，不唤醒 Agent |
| `genui.submit` | `sessionId`、`entryId`、`action`、`label?`、`summary?`、`state`、`payload?` | `void` | 提交 GenUI 动作；结算阻塞等待或触发被动回合 |
| `genui.dismiss` | `sessionId`、`entryId` | `void` | 关闭阻塞 GenUI 卡片，让等待回合继续 |
| `genui.promote` | `sessionId`、`entryId` | `{ artifactId, version }` | 把内联 GenUI 提升为带版本的 Artifact |
| `decisions.answer` | `sessionId`、`entryId`、`kind`、`optionId?`、`note?` | `{ answeredAt, undoUntil }` | 回答 Decision；首次回答生效 |
| `decisions.undo` | `sessionId`、`entryId` | `{ dispatched }` | 撤销最近一次 Decision 回答；宽限期内取消派发，之后发送撤销通知 |
| `sessions.toolRespondPermission` | `sessionId`、`requestId`、`optionId?`、`note?`、`answers?`、`values?` | `{ permissionResult }` | Bot 或升级请求的内部回传，把回答送回工作会话 |
| `browser.answerOrigin` | `sessionId`、`entryId`、`decision` | `void` | 回答站点来源卡片；首次回答生效 |
| `settings.answerChange` | `sessionId`、`entryId`、`decision`（`change` / `keep`） | `void` | 回答 `change_settings` 的设置确认卡；首次回答生效 |
| `settings.undoChange` | `sessionId`、`entryId` | `void` | 撤销直接生效或已确认的设置行；某行之后又被修改时返回 `conflict` |
| `market.answerMcpChange` | `sessionId`、`entryId`、`decision`（`confirm` / `decline`） | `void` | 回答 MCP 新增或开关确认卡；首次回答生效 |
| `market.undoMcpChange` | `sessionId`、`entryId` | `void` | 撤销直接生效的 MCP 开关行；其中一项之后又被修改时拒绝 |
| `sessions.answerProjectMcp` | `sessionId`、`entryId`、`decision` | `void` | 回答会话目录声明的 MCP 服务器卡片 |
| `sessions.answerProjectHooks` | `sessionId`、`entryId`、`decision` | `void` | 回答项目钩子卡片 |
| `sessions.answerMemory` | `sessionId`、`entryId`、`decision`（`MemoryDecision`） | `void` | 回答全局/Bot 记忆写入提案；首次回答生效，`remember` 接受后真正写入 |
| `sessions.undoMemory` | `sessionId`、`entryId` | `void` | 撤销直接写入的记忆行；若条目已被改动则拒绝 |
| `sessions.answerBotTargetAccess` | `sessionId`、`entryId`、`decision` | `void` | 回答 Bot 的目标访问授权卡片 |

### 参数校验与错误结构

`validate.ts` 中的 `permissionResponseParams()` 负责校验 `permissions.respond` 的参数，并在方法表中注册。这样，卡片传来的选项、备注、问题回答或表单值在到达会话逻辑之前就会被检查。参数不合法时，Host 返回参数错误，而不是把半成品回答交给 Agent。

重复回答使用一个稳定的错误原因：当另一个窗口或设备已经回答过，`permissions.respond` 与 `browser.answerOrigin` 会返回 `not_found`，其 `data.reason` 为 `ALREADY_ANSWERED`；`data.device` 说明抢先回答的设备，宿主窗口回答时为 `null`。这不是普通的“找不到”，而是告诉界面“这张卡片已经被结算，请按已结算处理”。

### 幂等与去重

幂等由 Host 的“首答生效”保证，而不是由界面保证。多个窗口、多个设备或主对话与工作会话同时提交时，只有第一个回答会真正结算条目；后到者会收到 `ALREADY_ANSWERED`。工作会话集成测试验证了两个方向：在工作会话中就地回答后，从主对话再次点击会收到 `ALREADY_ANSWERED`；反过来，从主对话回答后，工作会话也会同步消卡并拒绝再次回答。

Decision 与 GenUI 另有自己的去重手段。阻塞中的 Decision 如果再次以 `{ id }` 调用，不会新建卡片，而是继续等待原卡片，并提示 Agent 不要重复发卡；Decision 的更新会递增版本号，撤回会清除等待任务；会话回合结束时，Host 会清理该会话的阻塞任务。GenUI 在会话内按条目跟踪等待任务，`turnEnded` 时同样清理。线程侧则通过 `entryId` 去重：同一张卡片只应有一个待处理项。

设置与 MCP 工具也有“重复调用复用同一卡片”的语义。`change_settings` 按行 id 与目标值排序后生成稳定键（`key`），`switch_mcp_servers` / `add_mcp_server` 同样对相同参数生成稳定键；同一会话中若已有同键任务等待，后续调用不会新建第二张卡片，而是加入原任务的等待。单次调用最多等待 `CONTROL_WAIT_MS`（20 秒）后返回“用户尚未回答”，并提示 Agent 用相同参数再次调用；卡片本身最长等待 10 分钟（`SETTINGS_WAIT_MS` / `MCP_WAIT_MS`），超时视为未发生任何变更。

窗口等待 Host 应答也有一层上限。`host-request-limits.ts` 为每个 Host 方法定义等待时间：来自 Host 自身状态的请求通常 30 秒，需要等待 Agent 或外部程序的请求 120 秒，长操作不设上限。超时后窗口收到 `timeout` 错误，而不是无限等待。审批卡片本身的等待上限则由 Decision 与 GenUI 各自的 10 分钟规则约束。

**本节来源**
- [agent-host.ts:1675-1682](file://src/shared/agent-host.ts#L1675-L1682)
- [agent-host.ts:1735-1743](file://src/shared/agent-host.ts#L1735-L1743)
- [agent-host.ts:2380-2402](file://src/shared/agent-host.ts#L2380-L2402)
- [agent-host.ts:2740-2785](file://src/shared/agent-host.ts#L2740-L2785)
- [agent-host.ts:3078-3147](file://src/shared/agent-host.ts#L3078-L3147)
- [agent-host.ts:3159-3184](file://src/shared/agent-host.ts#L3159-L3184)
- [agent-host.ts:1089-1092](file://src/shared/agent-host.ts#L1089-L1092)
- [validate.ts:1330-1340](file://src/agent-host/validate.ts#L1330-L1340)
- [validate.ts:4080-4090](file://src/agent-host/validate.ts#L4080-L4090)
- [host-request-limits.ts:1-200](file://src/shared/host-request-limits.ts#L1-L200)
- [tools.ts（设置）:281-297](file://src/agent-host/settings/tools.ts#L281-L297)
- [tools.ts（设置）:678-798](file://src/agent-host/settings/tools.ts#L678-L798)
- [mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)
- [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520)
- [work-session-readonly.test.ts:1183-1230](file://src/agent-host/bots/work-session-readonly.test.ts#L1183-L1230)

## 安全与错误

审批机制的安全性来自三层：进入待处理项之前的输入约束，回答时的参数与状态校验，以及命令与界面本身的保守策略。任何一层都不假设 Agent 或界面是可信的。

### 请求超时、回合结束与会话关闭

| 情况 | 代码中的表现 | 用户应看到的结果 |
|---|---|---|
| Decision 阻塞超过 10 分钟 | 工具结果为 `expired` | 卡片不再等待，Agent 收到“未在 10 分钟内回答”的结果 |
| GenUI 阻塞超过 10 分钟 | 工具结果为 `expired` | 卡片关闭，等待中的调用返回 |
| 设置确认卡超过 10 分钟 | 卡片结果 `expired`，工具返回“用户未在 10 分钟内回答，没有变更” | 卡片结算为未发生变更 |
| MCP 确认卡超过 10 分钟 | 卡片结果 `expired`，工具返回“未在 10 分钟内回答，没有执行” | 卡片结算为未发生变更 |
| 回合在回答前结束 | 工具结果为 `ended` | 卡片结算，后续不能再回答 |
| 会话已关闭 | `sessions.requests` 不返回条目 | 面板不再显示该会话的待处理项 |
| 窗口等待 Host 超时 | 窗口收到 `timeout` 错误 | 界面停止等待并提示失败，而不是一直转圈 |
| 另一个窗口或设备已回答 | `not_found`，`data.reason = ALREADY_ANSWERED` | 界面应按“已结算”移除卡片，而不是显示为失败 |

Decision 的“结束”有两个来源：回合结束与会话关闭。工具在阻塞等待中会同时观察回答、撤回、超时与回合结束；回合结束时返回 `ended`，并清理该会话的任务。GenUI 的阻塞等待同理，关闭动作会让等待调用以 `dismissed` 结束。设置与 MCP 的等待则在收到拒绝、超时或回合结束时分别以 `declined`、`expired`、`ended` 结算，均不产生任何变更。

### 重复回答与来源设备

重复回答不会覆盖第一个答案。Host 在结算时会记录真实回答来源设备；工作会话的审批一旦在主对话、总览或任意设备上完成，其他界面晚到的点击都会返回 `ALREADY_ANSWERED`，并带上抢先设备的信息。测试明确要求这种“精准返回”而不是笼统失败。

这也解释了常见的“卡片不消失”问题：如果界面只在成功时移除卡片，而把 `ALREADY_ANSWERED` 当成普通错误，卡片就会留在屏幕上。正确的处理是把 `ALREADY_ANSWERED` 视为“已被他人结算”，立即按已结算状态清理，并等待或主动重新拉取 `sessions.requests`。

### 直接生效与 Undo 的安全边界

直接生效只覆盖低风险且可撤销的配置动作，并附带明确边界：

| 边界 | 行为 |
|---|---|
| 资格判定 | 只有 `directConfigAccess()` 为真且非外部会话时才直接生效；不合格会话一律走卡片 |
| 安全边界设置始终询问 | `asksAlways()` 为真时即使具备直接访问权也不直写：`access === 'ask'` 的行一律询问；`access === 'raise'` 的行在使用数值语义且放宽限制（数值增大或 `null` 解除上限）时询问，收紧限制不询问 |
| 总是询问的设置举例 | Tool 描述列出的远程访问、计算机使用、密码、外部浏览器访问、默认启动模式与更新下载源等安全边界设置 |
| MCP 新增服务器始终确认 | `add_mcp_server` 在任何模式下（包括 Full access）都等待用户卡片确认，因为新服务器会以用户权限被所有 Agent 使用 |
| MCP 开关可直接生效 | 仅 `switch_mcp_servers` 对已存在的库服务器/工具开关在 `directAccess` 合格时直接应用，并保留 `restore` 以便撤销 |
| 全局记忆直写边界 | `mustPropose()` 对 `global` 层返回 `caller.external || !directGlobal`；只读/计划、委托、后台与外部会话仍生成确认提案；外部会话尝试写 global 时 `propose()` 直接报错并建议改用 `project` 层 |
| Bot 记忆 | Bot 层在 `requiresConfirmation`（外部 Bot 会话）为真时提案，否则直接写入 |
| 项目记忆 | `mustPropose()` 对 `project` 层始终返回 `false`，直接写入并留 Undo |
| 设置与 MCP 的原子性 | 一次调用的多行变更/多个开关全部成功或全部不做；任一行校验失败则整次拒绝 |
| 撤销冲突 | 撤销前核对当前值是否仍等于变更后的值，若期间被再次修改则拒绝撤销（设置返回 `conflict`，MCP 报 `McpStaleUndo`） |

**本节来源**
- [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564)
- [settings-catalog.ts:2095-2105](file://src/shared/settings-catalog.ts#L2095-L2105)
- [tools.ts（设置）:771-798](file://src/agent-host/settings/tools.ts#L771-L790)
- [mcp-tools.ts:47-58](file://src/agent-host/marketplace/mcp-tools.ts#L47-L58)
- [mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)
- [tools.ts（记忆）:535-560](file://src/agent-host/memory/tools.ts#L535-L560)
- [host.ts:4428-4441](file://src/agent-host/host.ts#L4428-L4441)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)

### 恶意选项与输入注入

Decision 与 GenUI 都不信任 Agent 传来的结构。

| 风险 | 防护 |
|---|---|
| 未知参数字段 | `request_decision` 与 `render_ui` 都维护允许键集合，未知键直接拒绝 |
| 选项过多或文案过长 | 选项 2–4 个，id、标题、上下文、标签、摘要、备注均有字符上限 |
| 预览类型混淆 | 预览必须且只能指定 Artifact 帧、图片或 HTML 之一 |
| 图片伪造 | 通过魔数识别 PNG、JPEG、WebP、GIF、SVG，记录 blob 哈希、MIME 与尺寸，图片有 10 MB 上限 |
| Artifact 版本漂移 | 预览记录 Artifact 版本，卡片锁定该版本 |
| HTML 逃逸 | GenUI HTML 使用离线 CSP，禁止网络连接、表单提交、子帧与对象；大小有上限 |
| 表达式执行任意代码 | 使用纯 AST 求值器，表达式长度受限，不做动态求值 |
| 节点类型注入 | 只渲染 23 种白名单节点，状态键必须匹配受限模式 |
| 表单字段不可表示 | `formFields()` 返回 `null`，不生成卡片，而不是渲染半可信表单 |
| 秘密答案泄漏 | 秘密问题只保留“已回答”，不保留回答内容 |
| 设置工具越权 | `change_settings` 不接受密钥、路径与动作类行；密钥的值永不离开 Host，只返回“已设置/未设置” |
| MCP 工具携带密钥 | `add_mcp_server` 只接受环境变量/请求头引用或留空由用户填写，携带密钥实值的调用被拒绝 |

**本节来源**
- [tools.ts（Decision）:1-200](file://src/agent-host/decision/tools.ts#L1-L200)
- [tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200)
- [genui.ts:1-100](file://src/shared/genui.ts#L1-L100)
- [elicitation.ts:1-200](file://src/agent-host/elicitation.ts#L1-L200)
- [tools.ts（设置）:1-20](file://src/agent-host/settings/tools.ts#L1-L20)
- [mcp-tools.ts:1-20](file://src/agent-host/marketplace/mcp-tools.ts#L1-L20)

### 命令绕过

命令安全的判断原则是“读不懂就不安全”。因此，只要命令包含变量展开、命令替换、子 shell、分组、重定向、通配符、后台执行、注释、换行或未闭合引号，就不会被纳入“始终允许”。变量赋值只允许白名单中的纯传值变量；`PATH`、`HOME`、`LD_PRELOAD`、`NODE_OPTIONS` 等会改变加载或执行的变量会被拒绝。破坏性命令与提权命令无论参数如何都视为不安全。

这套策略直接决定 `request_decision` 之外的另一条重要边界：`riskyRequest()` 会把删除类工具与“无命令文本或不安全命令”的执行类工具标为 Risky；Risky 请求只能由用户单次允许，不应被持久化为“始终允许”。对于前缀规则，`unsafeCommandPrefix()` 还会检查前缀最后一步是否仍然开放，防止 `pnpm dev:*` 这类规则把后续危险命令一起放行。

### 权限模式与自动批准

权限模式决定“哪些请求根本不会出现卡片”。1 档会在任何改动前询问；2 档允许编辑但仍对更高风险动作询问；3 档自动批准大部分工作区操作；4 档不再询问。跨执行器的工作流档位与各执行器原生模式的映射见上一节的表。

Bot 入口还有额外上限：`read`、`write`、`commands`、`full` 分别对应最多 1、2、3、4 档。全访问模式在非 `full` 上限下不被允许；未排序的执行器在 `read` 上限下只允许 `plan`、`read-only`、`ask`、`default` 这类只读或询问模式。这个上限在会话启动时与运行期都由 Host 权威执行，Renderer 只做乐观显示。

需要区分的是：权限模式控制的是 Agent 执行工具（如执行命令、写文件）时的审批档位；而设置、MCP 开关与全局记忆是否免卡片直接生效，由 `directConfigAccess()` 单独判定，两者都受只读/计划模式与外部会话边界的约束，但并非由 Full access 档位单独决定。

**本节来源**
- [sessions.ts:8185-8200](file://src/agent-host/sessions.ts#L8185-L8200)
- [sessions.ts:4200-4210](file://src/agent-host/sessions.ts#L4200-L4210)
- [agent-host.ts:1089-1092](file://src/shared/agent-host.ts#L1089-L1092)
- [decision.ts:1-200](file://src/shared/decision.ts#L1-L200)
- [genui.ts:1-100](file://src/shared/genui.ts#L1-L100)
- [tools.ts（Decision）:1-200](file://src/agent-host/decision/tools.ts#L1-L200)
- [tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200)
- [elicitation.ts:1-200](file://src/agent-host/elicitation.ts#L1-L200)
- [command-safety.ts:1-200](file://src/agent-host/command-safety.ts#L1-L200)
- [permission-modes.ts:1-200](file://src/shared/permission-modes.ts#L1-L200)
- [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564)
- [host-request-limits.ts:1-200](file://src/shared/host-request-limits.ts#L1-L200)

### 审计与日志

Host 的请求日志按“动作记录”处理：方法和参数会被归纳为 id、选项、数字与开关；提示词、路径、搜索词等文本只记录长度，密钥、令牌与凭据字段直接省略。这样既能审计“谁请求了什么方法、带了哪些选项”，又不会把用户输入或秘密写进日志。对于审批闭环，这意味着回答动作与请求动作都可追踪，但卡片里的自由文本不会原样进入日志。

**本节来源**
- [requests.ts:1-100](file://src/shared/log/requests.ts#L1-L100)

## 测试与排障

审批与决策的测试分为四层：纯函数校验、工具层行为、Host 结算与幂等、以及窗口级集成。仓库的 fake-agent 测试替身用于构造 Agent 侧事件，集成测试则用窗口客户端驱动完整的“请求—快照—回答—补丁”流程。测试不只验证成功路径，还专门验证重复回答、反向同步、竞态与直接生效范围。

### 如何构造审批场景

1. 启动带 fake-agent 的 Host，创建一个会话并打开线程。
2. 让 fake-agent 发出权限请求或提问事件，等待线程出现带 `permission` 的条目。
3. 通过窗口客户端调用 `sessions.requests`，确认条目出现在返回列表中，并带有 `askedAt`。
4. 调用 `permissions.respond`，分别覆盖 `optionId`、`answers` 与 `values` 三种回答形态。
5. 再次调用同一请求，确认返回 `not_found` 且 `data.reason` 为 `ALREADY_ANSWERED`。
6. 对 `bot_work_request` 场景，先在主对话回答，再从工作会话回答，验证双向同步与后到者被拒绝。

集成测试中的 `session-requests.test.ts` 明确覆盖了“在 bot_work 上就地回答、双向同步与幂等”的路径；`work-session-readonly.test.ts` 覆盖了“记录来源设备、晚到回答返回 `ALREADY_ANSWERED`”与并发竞态。`sessions.test.ts` 则验证点击卡片后条目自动结算为 `ended`、发送 `entry.update` 补丁并清空“需要你”的标记。

设置与记忆的直接生效范围由专门测试覆盖：

- `settings/tools.test.ts`：`directAccess` 为真时普通设置直接应用、不调用 `ask`、写入 `recorded` 线程行并可通过 `undo` 恢复；`directAccess` 为假时调用 `ask` 且值不变；安全边界设置（如 `browser.isolate-tabs`）即使 `directAccess` 为真也仍调用 `ask` 且不写 `recorded`。
- `memory/service.test.ts`：`directGlobal` 为真时全局记忆的 `remember`、`update_memory`、`forget_memory` 直接写入且可撤销，不调用 `proposed`；`directGlobal` 为假时写入生成一个提案、不落盘。
- `bots/bot-main-permissions.test.ts`：验证 `directConfigAccess` 在归属主来源的 Bot 主对话中为真，切到 `plan` 后为假，外部 Bot 主对话为假，Codex 的 `read-only` 模式会话为假。

### 复现“卡片不消失”

“卡片不消失”通常不是渲染问题，而是状态没有按契约结算。可以按下面顺序排查：

| 检查项 | 判断方法 | 处理 |
|---|---|---|
| 条目是否仍在等待 | 调用 `sessions.requests`，看该 `entryId` 是否仍返回 | 不在列表中说明 Host 已结算，界面应移除 |
| 权限条目是否还有 `permission` | 查看线程条目 | `permission` 为 `null` 时不应再显示审批卡 |
| 问题/表单是否已结算 | 查看 `permissionResult` 或条目状态 | 已结算的条目应显示结果，而不是继续等待 |
| Decision 状态 | 查看 `status` | 只有 `waiting` 才算待处理；`answered`、`withdrawn`、`expired` 都不应显示为等待 |
| GenUI 状态 | 查看 `status` | 只有 `waiting` 才算待处理；`submitted`、`dismissed`、`error`、`active` 都不应显示为等待 |
| 控制步骤是否已结束 | 查看 `outcome` | 非 `null` 表示已结束 |
| 文件访问是否已结束 | 查看 `outcome` 与 `source` | 只有工具发起且未结束的才进入请求列表 |
| 设置变更是否仍等待 | 查看 `settings_change` 的 `outcome` 与 `asked` | `outcome` 非 `null` 已结算；`asked` 为 `false` 表示直接生效行，应显示 Undo 而非确认卡 |
| MCP 变更是否仍等待 | 查看 `mcp_change` 的 `outcome` 与 `expiresAt` | `outcome` 非 `null` 已结算；`expiresAt === 0` 为直接生效行 |
| 记忆条目是否为提案 | 用 `isMemoryProposal()` 判断 | 仅 `proposed`/`accepted`/`declined` 是提案卡；`written`/`undone` 是直接写入行，应显示 Undo |
| 是否收到 `ALREADY_ANSWERED` | 查看应答错误数据 | 视为已结算并移除卡片，不要显示为失败 |
| 是否收到结算补丁 | 查看 `entry.update` 与 `session.update` | 补丁缺失时重新拉取快照 |
| 会话是否已关闭 | 查看 `sessions.requests` 是否为空 | 关闭会话不应再显示待处理项 |
| Bot 升级卡是否双向同步 | 对比主对话与工作会话的条目 | 以 Host 的结算状态为准，晚到者按已结算处理 |

如果 `decisions.answer` 返回成功但卡片仍在，重点检查两件事：第一，回答是否在 1.2 秒撤销宽限内被 `decisions.undo` 撤销；第二，`entry.update` 补丁是否到达界面。如果 GenUI 卡片在提交后仍显示等待，检查 `genui.submit` 是否真的结算了阻塞等待，以及 `genui.dismiss` 是否被用于关闭而非提交。如果设置或 MCP 卡片在回答后仍在，检查对应 `answerChange` / `answerMcpChange` 是否结算了条目，以及重复调用是否命中了同一 `key` 的旧任务而非新开卡片。

**本节来源**
- [session-requests.test.ts:120-135](file://src/agent-host/integration/session-requests.test.ts#L120-L135)
- [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520)
- [work-session-readonly.test.ts:695-760](file://src/agent-host/bots/work-session-readonly.test.ts#L695-L760)
- [sessions.test.ts:17830-17845](file://src/agent-host/sessions.test.ts#L17830-L17845)
- [pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89)
- [agent-host.ts:2380-2402](file://src/shared/agent-host.ts#L2380-L2402)
- [tools.test.ts（设置）:40-66](file://src/agent-host/settings/tools.test.ts#L40-L66)
- [service.test.ts（记忆）:560-646](file://src/agent-host/memory/service.test.ts#L560-L646)
- [bot-main-permissions.test.ts:100-136](file://src/agent-host/bots/bot-main-permissions.test.ts#L100-L136)
- [thread.ts:2063-2097](file://src/shared/thread.ts#L2063-L2097)

## 契约、实现与测试对照表

| 契约 | 实现 | 测试 |
|---|---|---|
| `sessions.requests` 返回等待条目、`askedAt` 与工作流建议；关闭会话不返回条目 | [agent-host.ts:2392-2402](file://src/shared/agent-host.ts#L2392-L2402)、[pending-requests.ts:1-89](file://src/shared/pending-requests.ts#L1-L89) | [session-requests.test.ts:120-135](file://src/agent-host/integration/session-requests.test.ts#L120-L135) |
| `permissions.respond` 接受 `optionId`、`answers` 或 `values`，并可带备注；首次回答生效 | [agent-host.ts:2775-2785](file://src/shared/agent-host.ts#L2775-L2785)、[validate.ts:1330-1340](file://src/agent-host/validate.ts#L1330-L1340)、[sessions.ts:4200-4210](file://src/agent-host/sessions.ts#L4200-L4210) | [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520) |
| 重复回答返回 `not_found`，`data.reason` 为 `ALREADY_ANSWERED`，并带来源设备 | [agent-host.ts:1089-1092](file://src/shared/agent-host.ts#L1089-L1092)、[sessions.ts:8185-8200](file://src/agent-host/sessions.ts#L8185-L8200) | [work-session-readonly.test.ts:695-760](file://src/agent-host/bots/work-session-readonly.test.ts#L695-L760)、[work-session-readonly.test.ts:1183-1230](file://src/agent-host/bots/work-session-readonly.test.ts#L1183-L1230) |
| 点击卡片后条目结算为 `ended`，发送 `entry.update` 补丁并清空“需要你” | [sessions.ts:4200-4210](file://src/agent-host/sessions.ts#L4200-L4210) | [sessions.test.ts:17830-17845](file://src/agent-host/sessions.test.ts#L17830-L17845) |
| 问题回答校验：问题不得重复、选项不得重复、单选不得多选、文本仅在允许时接受 | [question-answers.ts:1-91](file://src/agent-host/question-answers.ts#L1-L91) | [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520) |
| MCP 表单字段来自 JSON Schema；不可表示时返回 `null`；URL 仅接受 http/https | [elicitation.ts:1-200](file://src/agent-host/elicitation.ts#L1-L200)、[thread.ts:2236-2290](file://src/shared/thread.ts#L2236-L2290) | [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520) |
| `request_decision` 支持 2–4 个选项、阻断 10 分钟、`{ id }` 继续等待、撤回与版本递增 | [tools.ts（Decision）:1-200](file://src/agent-host/decision/tools.ts#L1-L200)、[tools.ts（Decision）:200-599](file://src/agent-host/decision/tools.ts#L200-L599)、[decision.ts:1-120](file://src/shared/decision.ts#L1-L120) | [session-decision.test.ts](file://src/agent-host/decision/session-decision.test.ts) |
| `decisions.answer` 返回 `answeredAt` 与 `undoUntil`；`decisions.undo` 在宽限期内取消派发 | [agent-host.ts:3118-3132](file://src/shared/agent-host.ts#L3118-L3132)、[decision.ts:15-17](file://src/shared/decision.ts#L15-L17) | [session-decision.test.ts](file://src/agent-host/decision/session-decision.test.ts) |
| `render_ui` 支持 `spec`/`html`、`passive`/`blocking`；状态键、节点与资源受上限约束 | [tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200)、[genui.ts:1-100](file://src/shared/genui.ts#L1-L100) | [genui.test.ts](file://src/shared/genui.test.ts) |
| `genui.saveState` 不唤醒 Agent；`genui.submit` 结算阻塞等待或触发被动回合；`genui.dismiss` 关闭等待 | [agent-host.ts:3091-3117](file://src/shared/agent-host.ts#L3091-L3117)、[tools.ts（GenUI）:1-200](file://src/agent-host/genui/tools.ts#L1-L200) | [genui.test.ts](file://src/shared/genui.test.ts) |
| 命令安全：无法完整解析即不安全；破坏性命令与敏感变量赋值判为不安全；删除类请求标记 Risky | [command-safety.ts:1-200](file://src/agent-host/command-safety.ts#L1-L200) | [command-safety.test.ts](file://src/agent-host/command-safety.test.ts) |
| 权限模式按 1–4 档排序；Bot 上限映射 `read/write/commands/full`；全访问在非 `full` 上限下被拒绝 | [permission-modes.ts:1-200](file://src/shared/permission-modes.ts#L1-L200) | [permission-modes.test.ts](file://src/shared/permission-modes.test.ts) |
| `directConfigAccess` 仅对交互式用户会话及归属主来源的 Bot 主对话、非只读/计划模式、非外部/派生会话返回真 | [sessions.ts:27550-27564](file://src/agent-host/sessions.ts#L27550-L27564) | [bot-main-permissions.test.ts:100-136](file://src/agent-host/bots/bot-main-permissions.test.ts#L100-L136) |
| `change_settings` 普通设置在直接访问时应用并写可撤销行，否则卡片确认；安全边界行始终询问；10 分钟等待、重复调用复用同卡 | [tools.ts（设置）:44-49](file://src/agent-host/settings/tools.ts#L44-L49)、[tools.ts（设置）:678-798](file://src/agent-host/settings/tools.ts#L678-L798)、[settings-catalog.ts:2095-2105](file://src/shared/settings-catalog.ts#L2095-L2105) | [tools.test.ts（设置）:40-66](file://src/agent-host/settings/tools.test.ts#L40-L66) |
| `add_mcp_server` 始终卡片确认；`switch_mcp_servers` 在直接访问时应用并留 Undo，否则卡片；10 分钟等待、重复调用复用同卡 | [mcp-tools.ts:47-58](file://src/agent-host/marketplace/mcp-tools.ts#L47-L58)、[mcp-tools.ts:487-510](file://src/agent-host/marketplace/mcp-tools.ts#L487-L510)、[host.ts:1220-1224](file://src/agent-host/host.ts#L1220-L1224) | [topics.ts:461-467](file://src/agent-host/guide/topics.ts#L461-L467) |
| 全局记忆在 `directGlobal` 为真时直写并可撤销，否则生成提案；外部会话拒绝写 global；`isMemoryProposal` 只看状态 | [tools.ts（记忆）:535-560](file://src/agent-host/memory/tools.ts#L535-L560)、[thread.ts:2085-2097](file://src/shared/thread.ts#L2085-L2097)、[host.ts:1741-1744](file://src/agent-host/host.ts#L1741-L1744) | [service.test.ts（记忆）:560-646](file://src/agent-host/memory/service.test.ts#L560-L646) |
| Bot 工作会话的权限/提问/计划/表单请求在主对话显示，并通过内部应答回传 | [thread.ts:1860-1890](file://src/shared/thread.ts#L1860-L1890)、[pending-requests.ts:38-62](file://src/shared/pending-requests.ts#L38-L62)、[agent-host.ts:2647-2660](file://src/shared/agent-host.ts#L2647-L2660) | [session-requests.test.ts:397-520](file://src/agent-host/integration/session-requests.test.ts#L397-L520)、[work-session-readonly.test.ts:1183-1230](file://src/agent-host/bots/work-session-readonly.test.ts#L1183-L1230) |

**本节来源**
- [agent-host.ts:2392-2402](file://src/shared/agent-host.ts#L2392-L2402)
- [agent-host.ts:2740-2785](file://src/shared/agent-host.ts#L2740-L2785)
- [agent-host.ts:3078-3147](file://src/shared/agent-host.ts#L3078-L3147)
- [decision/tools.ts](file://src/agent-host/decision/tools.ts)
- [genui/tools.ts](file://src/agent-host/genui/tools.ts)
- [command-safety.ts](file://src/agent-host/command-safety.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [question-answers.ts](file://src/agent-host/question-answers.ts)
- [elicitation.ts](file://src/agent-host/elicitation.ts)
- [settings/tools.ts](file://src/agent-host/settings/tools.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [memory/tools.ts](file://src/agent-host/memory/tools.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [topics.ts](file://src/agent-host/guide/topics.ts)
- [session-requests.test.ts](file://src/agent-host/integration/session-requests.test.ts)
- [work-session-readonly.test.ts](file://src/agent-host/bots/work-session-readonly.test.ts)
- [sessions.test.ts](file://src/agent-host/sessions.test.ts)
- [tools.test.ts（设置）](file://src/agent-host/settings/tools.test.ts)
- [service.test.ts（记忆）](file://src/agent-host/memory/service.test.ts)
- [bot-main-permissions.test.ts](file://src/agent-host/bots/bot-main-permissions.test.ts)