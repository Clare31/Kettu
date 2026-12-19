# Routines：定时任务、权限范围与运行历史

<cite>
**本文引用的文件**
- [routines.ts](file://src/shared/routines.ts)
- [schedule.ts](file://src/shared/schedule.ts)
- [agents.ts](file://src/shared/agents.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [scheduler.ts](file://src/agent-host/routines/scheduler.ts)
- [manager.ts](file://src/agent-host/routines/manager.ts)
- [scope.ts](file://src/agent-host/routines/scope.ts)
- [tools.ts](file://src/agent-host/routines/tools.ts)
- [calls.ts](file://src/agent-host/routines/calls.ts)
- [hooks.ts](file://src/agent-host/routines/hooks.ts)
- [storage.ts](file://src/agent-host/storage.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [manager.test.ts](file://src/agent-host/routines/manager.test.ts)
- [scope.test.ts](file://src/agent-host/routines/scope.test.ts)
- [routines-page.tsx](file://src/renderer/src/features/routines/routines-page.tsx)
- [routine-page.tsx](file://src/renderer/src/features/routines/routine-page.tsx)
- [routine-menu.tsx](file://src/renderer/src/features/routines/routine-menu.tsx)
- [window-routines.ts](file://src/renderer/src/features/routines/window-routines.ts)
- [routines.ts](file://src/renderer/src/stores/routines.ts)
- [routine-change-entry.tsx](file://src/renderer/src/features/session/entries/routine-change-entry.tsx)
- [routines.json](file://src/shared/locales/zh-CN/routines.json)
- [host.json](file://src/shared/locales/zh-CN/host.json)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构中的 Routines](#项目结构中的routines)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [数据模型](#数据模型)
7. [通信接口](#通信接口)
8. [错过触发、并发与失败处理](#错过触发并发与失败处理)
9. [安全模型](#安全模型)
10. [依赖分析](#依赖分析)
11. [性能考虑](#性能考虑)
12. [排障指南](#排障指南)
13. [结论](#结论)
14. [附录：三列速查表](#附录三列速查表)

## 引言

Routine 是 Kettu 中"按计划自动开始一次独立会话"的任务单元。它把一段提示词、一个目标代理（Agent）、一组模型选项、一个计划（一次性、间隔、每周或 cron）以及一份可无人值守执行的权限范围组合在一起；到点后，宿主为该 Routine 启动一个新会话，把提示词原样发给代理，并把这一轮的结果、耗时、用量、改动文件与会话摘要记录为一次"运行"（Run）。

Routine 在本机落地：任务定义保存在用户数据目录的 JSON 文件中，运行记录保存在线程存储（线程数据库）中，没有任何远端服务参与。所有运行、历史与结果都留在本机，界面只通过宿主 RPC 读取。研究类提示词产出的内容仅是任务输出，不构成投资建议。

代理接入可能随版本更替而停用。对这类历史记录，Routine 的边界是**读取旧记录，但不自动运行**：任务文件仍可正常读取，条目以停用状态进入内存；只有用户把目标改为当前受支持的代理后，才能重新启用或立即运行。

本章覆盖：Routine 的入口与界面、调度器与管理器等进程模块、数据模型、通信接口、错过触发的补偿逻辑、并发上限与通知、无人值守场景下的安全边界、已停用代理的处理，以及常见故障的排查路径。

## 项目结构中的 Routines

Routine 相关代码按"共享类型 / 宿主实现 / 渲染界面"三层分布：

```mermaid
graph TB
    subgraph Shared["共享层 src/shared"]
        SR["routines.ts 类型、常量与校验"]
        SC["schedule.ts 计划计算"]
        SA["agents.ts 当前与历史 AgentId 判定"]
        PM["permission-modes.ts 会话权限预设"]
        LC["locales/zh-CN/routines.json 与 host.json 文案"]
    end
    subgraph Host["宿主层 src/agent-host"]
        RT["routines/tools.ts 代理工具"]
        RM["routines/manager.ts 生命周期与 CRUD"]
        RS["routines/scheduler.ts 单一计时器调度"]
        RSC["routines/scope.ts 路径与权限收敛"]
        RC["routines/calls.ts 运行记录调用"]
        RH["routines/hooks.ts 会话钩子"]
        STG["storage.ts routines 文件解析"]
        VA["validate.ts RPC 参数校验"]
    end
    subgraph Renderer["渲染层 src/renderer"]
        RP["routines/routines-page.tsx 列表"]
        RD["routines/routine-page.tsx 详情与历史"]
        RMENU["routines/routine-menu.tsx 行内菜单"]
        RW["routines/window-routines.ts 窗口入口"]
        ST["stores/routines.ts 状态仓库"]
        CE["session/entries/routine-change-entry.tsx 会话内变更条目"]
    end
    SR --> RM
    SR --> RT
    SA --> RM
    SA --> STG
    SC --> RS
    PM --> RM
    LC --> RP
    RP --> ST
    RD --> ST
    RMENU --> ST
    RW --> ST
    ST --> VA
    VA --> RM
    RM --> RS
    RM --> RSC
    RM --> RC
    RM --> RH
    RM --> STG
    RT --> RM
    CE --> ST
```

**图表源码**
- [routines.ts:1-203](file://src/shared/routines.ts#L1-L203)
- [manager.ts:1-220](file://src/agent-host/routines/manager.ts#L1-L220)
- [scheduler.ts:1-100](file://src/agent-host/routines/scheduler.ts#L1-L100)
- [scope.ts:1-60](file://src/agent-host/routines/scope.ts#L1-L60)
- [storage.ts:776-889](file://src/agent-host/storage.ts#L776-L889)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)
- [tools.ts:54-72](file://src/agent-host/routines/tools.ts#L54-L72)
- [calls.ts:1-51](file://src/agent-host/routines/calls.ts#L1-L51)
- [hooks.ts:1-69](file://src/agent-host/routines/hooks.ts#L1-L69)

各模块职责概览：

| 模块 | 位置 | 职责 |
| --- | --- | --- |
| 共享类型与校验 | [routines.ts](file://src/shared/routines.ts) | 定义 Routine、Schedule、Run、视图、常量，并提供对存储读回值的结构校验 |
| 计划计算 | [schedule.ts](file://src/shared/schedule.ts) | 计算下一次触发、区间内触发次数，并校验计划字段 |
| 代理标识判定 | [agents.ts](file://src/shared/agents.ts) | `isAgentId` 判定当前可用代理；`isStoredAgentId` 兼容历史与已停用接入 |
| 调度器 | [scheduler.ts](file://src/agent-host/routines/scheduler.ts) | 单一计时器、到点派发、休眠/时钟跳变补偿、套餐限额暂停 |
| 管理器 | [manager.ts](file://src/agent-host/routines/manager.ts) | 任务 CRUD、运行生命周期、并发队列、历史分页、通知、已停用代理收敛 |
| 权限收敛 | [scope.ts](file://src/agent-host/routines/scope.ts) | 判断权限请求是否落在项目与授权根目录内，映射各代理的提问模式 |
| 代理工具 | [tools.ts](file://src/agent-host/routines/tools.ts) | 暴露给代理的 MCP 工具：列出、创建、修改、删除、立即运行 |
| 运行记录调用 | [calls.ts](file://src/agent-host/routines/calls.ts) | 线程存储中运行记录的新增、分页、统计、清理 |
| 会话钩子 | [hooks.ts](file://src/agent-host/routines/hooks.ts) | 会话创建、轮次开始/结束、等待审批、会话消失的回调契约 |
| 任务文件解析 | [storage.ts](file://src/agent-host/storage.ts) | 读取 routines JSON；`routineOf` 用 `isStoredAgentId` 接受历史代理 id |
| RPC 校验 | [validate.ts](file://src/agent-host/validate.ts) | `routines.*` 入参的类型与边界校验 |
| 渲染界面 | [routines-page.tsx](file://src/renderer/src/features/routines/routines-page.tsx) 等 | 列表、创建/编辑表单、启停开关、运行历史与结果查看 |

**本节源码**
- [routines.ts:1-308](file://src/shared/routines.ts#L1-L308)
- [manager.ts:211-243](file://src/agent-host/routines/manager.ts#L211-L243)
- [storage.ts:781-889](file://src/agent-host/storage.ts#L781-L889)
- [tools.ts:54-72](file://src/agent-host/routines/tools.ts#L54-L72)

## 核心组件

### 概念模型

一个 Routine 包含四类要素：

- **计划**：`Schedule` 有四种形态——一次性（`once`，本地日期时间）、间隔（`every`，5 至 720 分钟）、每周（`weekly`，指定星期与本地时间）、cron（`cron`，五段表达式，本地时间）。
- **执行目标**：`agentId`、`options`（模型、模型配置与思考等级等选项值）、`projectPath`（为空时使用该 Routine 自己的空白草稿目录）。
- **权限范围**：`scope`（`read` / `edit` / `commands` 三档，加 `web` 开关）、可选的 `permissionMode`（复用四档工作流权限预设）、`readRoots`（项目外只读与搜索的额外文件夹）。
- **无人值守约束**：`timeLimitMinutes`、`keptRunSessions`、`enabled`、`checkedThrough`（记账水位）。

`agentId` 有两个判定口径：日常创建与运行要求它通过 `isAgentId`，即当前仍受支持的代理；存储读取时则允许 `isStoredAgentId`，以便历史文件中曾使用、后来停用的接入仍能被解析出来。凡是能读入但当前不可用的条目，载入后一律以 `enabled: false` 存在，不会自动开始新运行。

关键源码位置：[routines.ts:20-76](file://src/shared/routines.ts#L20-L76)、[agents.ts:175-194](file://src/shared/agents.ts#L175-L194)。

### 入口与界面

- **Routines 列表**：由 [routines-page.tsx](file://src/renderer/src/features/routines/routines-page.tsx) 渲染。列表项的数据来自 `RoutineView`，包含状态（`on` / `off` / `done` / `paused`）、下次运行时间、套餐限额暂停信息、当前运行、最近一次运行、未查看的失败与结束计数，以及历史运行数与会话数。因代理已停用而载入的任务通常显示为 `off`；若它是一次性任务且已有结束运行，则显示为 `done`。两种情况下 `nextRunAt` 都为空。
- **创建 / 编辑表单**：由 [routine-page.tsx](file://src/renderer/src/features/routines/routine-page.tsx) 承载。表单字段与代理工具侧暴露的设置项一致：名称、提示词、计划、代理、模型/努力程度、项目目录、额外可读文件夹、权限范围与联网开关、权限预设、是否允许派生子会话、单次时间上限。表单可修改已停用任务的其他字段；只有把代理换成受支持项后，启用才会成功。
- **启用开关**：由 `Routine.enabled` 承载，通过更新接口提交；重新开启或修改计划时，`checkedThrough` 会被重置为当前时间，因此不会补跑关闭或旧计划期间的时间。对目标代理已停用的任务，提交 `enabled: true` 会被宿主拒绝。
- **行内操作**：由 [routine-menu.tsx](file://src/renderer/src/features/routines/routine-menu.tsx) 提供启用/停用、立即运行、编辑、删除等入口；窗口级入口封装在 [window-routines.ts](file://src/renderer/src/features/routines/window-routines.ts)，状态由 [stores/routines.ts](file://src/renderer/src/stores/routines.ts) 统一维护。
- **运行历史与结果**：管理器的 `runsOf` 按"最新在前"分页返回 `RunView`，每页 `RUNS_PAGE = 50` 条，并返回上一页游标 `older`。每条记录可展开查看会话摘要、停止原因、错误、输出（最多 64 KB）、token 用量与改动文件；`markSeen` 用于清除未读标记。
- **会话内的变更条目**：[routine-change-entry.tsx](file://src/renderer/src/features/session/entries/routine-change-entry.tsx) 在会话时间线中呈现代理发起 Routine 变更（创建、修改、删除、运行）的卡片结果。
- **文案**：界面与通知文案来自 [routines.json](file://src/shared/locales/zh-CN/routines.json)；宿主侧"接入已停用，请选择受支持的接入后继续。"来自 [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)。

**本节源码**
- [routines.ts:136-203](file://src/shared/routines.ts#L136-L203)
- [manager.ts:489-496](file://src/agent-host/routines/manager.ts#L489-L496)
- [manager.ts:1280-1301](file://src/agent-host/routines/manager.ts#L1280-L1301)
- [tools.ts:114-198](file://src/agent-host/routines/tools.ts#L114-L198)

## 架构总览

Routine 的运行由宿主内的一条闭环驱动：调度器判断"到点"，管理器决定"现在能否跑"，会话管理器创建会话并回报轮次事件，管理器把状态写入线程存储并推送视图。

```mermaid
graph LR
    subgraph Renderer["渲染进程"]
        UI["Routines 页面 / 侧边栏 / 会话条目"]
        Store["stores/routines.ts"]
    end
    subgraph Host["代理宿主"]
        RPC["RPC 校验层 validate.ts"]
        MGR["RoutinesManager"]
        SCH["RoutineScheduler 单计时器"]
        SCP["scope.ts 路径收敛"]
        TLS["RoutineTools MCP 工具"]
        HK["会话钩子"]
        AGT["agents.ts 当前 / 历史 AgentId"]
    end
    subgraph Persistence["本地持久化"]
        JSON[("用户数据目录 routines JSON")]
        DB[("线程存储 运行记录")]
    end
    subgraph Services["宿主服务"]
        SES["会话管理器"]
        AG["代理 / 套餐限额"]
    end
    UI --> Store
    Store --> RPC
    RPC --> MGR
    MGR --> SCH
    SCH --> MGR
    MGR --> SCP
    MGR --> DB
    MGR --> JSON
    MGR --> SES
    MGR --> AGT
    SES --> HK
    HK --> MGR
    MGR --> AG
    TLS --> MGR
    TLS --> RPC
    MGR --> UI
    AG --> SCH
```

**图表源码**
- [manager.ts:116-220](file://src/agent-host/routines/manager.ts#L116-L220)
- [manager.ts:280-330](file://src/agent-host/routines/manager.ts#L280-L330)
- [scheduler.ts:96-140](file://src/agent-host/routines/scheduler.ts#L96-L140)
- [hooks.ts:22-69](file://src/agent-host/routines/hooks.ts#L22-L69)
- [validate.ts:3379-3406](file://src/agent-host/validate.ts#L3379-L3406)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)

两个持久化位置的分工：

- **任务定义**：以 `{ version: 1, routines: [...] }` 的结构写入用户数据目录中的 JSON 文件；读取时若文件损坏或版本更新，会记录一个"问题"对象（原因与备份路径）并在列表页提示。单条历史任务的代理已停用不会令文件判定为损坏，因为解析器接受 `isStoredAgentId`。
- **运行记录**：写入线程存储；管理器通过 [calls.ts](file://src/agent-host/routines/calls.ts) 的 `put` / `page` / `stats` / `beyond` / `active` / `clearSession` / `markSeen` / `remove` 调用读写。

**本节源码**
- [manager.ts:211-243](file://src/agent-host/routines/manager.ts#L211-L243)
- [manager.ts:1348-1375](file://src/agent-host/routines/manager.ts#L1348-L1375)
- [storage.ts:781-889](file://src/agent-host/storage.ts#L781-L889)
- [calls.ts:16-51](file://src/agent-host/routines/calls.ts#L16-L51)

## 详细组件分析

### 调度器：单计时器、去重与套餐限额暂停

调度器只维护一个计时器，且每次等待最多 60 秒（`MAX_DELAY`），因此系统时钟跳变或休眠恢复能在约一分钟内被发现并重新计算。

核心行为：

1. **启动与刷新**：`start()` 首次求值；任务新增、修改、删除或运行结束后调用 `refresh()` 重新布置计时器。
2. **到点求值**：`evaluate()` 先清除旧计时器，再处理已结束的暂停区间，然后对每个启用任务用 `occurrencesBetween(schedule, checkedThrough, now)` 求区间内的触发点。停用任务在遍历时直接跳过。
3. **先记账再派发**：先调用 `accounted(last)` 把水位推进到最后一个到期时间，再调用 `due(first, trigger, count)` 派发一次运行。这样同一时间点不会被重复派发。
4. **补偿判定**：首次启动或休眠恢复后的第一轮（`first` / `gapped`）以及区间内触发次数大于 1 时，触发器记为 `catch-up`，并以 `count` 表示这一次运行代表多少个计划时间。
5. **暂停语义**：某代理某模型的套餐窗口接近上限（≥ 90% 已用，或已触达）时，该模型的 Routine 被暂停；暂停期间到点的时间只跳过、不补跑。暂停结束时间到达后，根据最新限额决定解除还是延续；没有重置时间的窗口按 1 小时处理。
6. **配额新鲜度**：限额读数超过 10 分钟（`LIMITS_FRESH_MS`）即视为过期，计划运行开始前会重新读取一次。

```mermaid
flowchart TD
    Start(["启动 / 计时器到点 / 休眠恢复"]) --> Clear["清除旧计时器"]
    Clear --> Now["读取墙钟时间"]
    Now --> SkipPaused["为已结束的暂停区间补记被跳过的时间"]
    SkipPaused --> EndPauses["结束到期暂停并按最新限额续期或解除"]
    EndPauses --> Routines["遍历启用中的 Routine"]
    Routines --> Gap{"首次启动或休眠后？"}
    Gap -->|是| Occur["occurrencesBetween 求区间内触发点"]
    Gap -->|否| Occur
    Occur --> Found{"存在到期时间？"}
    Found -->|否| Arm["重新设定计时器：最多等待 60 秒"]
    Found -->|是| Account["先推进 checkedThrough 到最后一个到期时间"]
    Account --> Due["派发一次运行，携带首个时间、触发类型与计数"]
    Due --> Arm
```

**图表源码**
- [scheduler.ts:96-201](file://src/agent-host/routines/scheduler.ts#L96-L201)
- [scheduler.ts:250-277](file://src/agent-host/routines/scheduler.ts#L250-L277)

限额暂停的辅助判断位于 `holdingWindow()`：忽略已过重置时间的窗口，取"持有时间最长"的窗口作为暂停依据。

**本节源码**
- [scheduler.ts:20-35](file://src/agent-host/routines/scheduler.ts#L20-L35)
- [scheduler.ts:96-201](file://src/agent-host/routines/scheduler.ts#L96-L201)
- [scheduler.ts:203-315](file://src/agent-host/routines/scheduler.ts#L203-L315)

### 管理器：载入、CRUD、运行生命周期与队列

管理器是 Routine 的状态中心，内存中维护任务表、活跃运行表、会话到运行的映射、排队顺序、最近跳过记录、限额读取时间等。

#### 任务载入与已停用代理

载入是"兼容读取、运行收敛"的分界点：

- **文件解析宽松**：`routineOf()` 对 `agentId` 使用 `isStoredAgentId`，接受当前代理、旧版本的接入 id 以及历史账号形式。只要结构合法，单条旧代理记录不会让整个 routines 文件被判为损坏；解析失败才会把文件移走并列出一个问题对象。
- **内存中强制停用**：管理器 `load()` 逐条检查 `isAgentId`；不通过的条目以 `{ ...routine, enabled: false }` 放入内存。原记录的其他字段（包括历史 `agentId`、提示词、计划、权限范围与历史水位）都保留。载入本身不会仅因停用而重写文件；下一次保存会把停用状态写回。
- **不自动运行**：停用条目不会被调度器遍历，也不会产生补跑；`checkedThrough` 保留原值但不再推进。列表视图按停用状态计算，`nextRunAt` 为空。
- **可编辑、不可直接启用**：名称、提示词、计划、范围等仍可更新；但请求把 `enabled` 设为 `true` 时，管理器用合并后的 `next.agentId` 再做 `isAgentId` 检查，失败即抛 `invalid_params`，消息键为 `agent.retiredSelect`（"……接入已停用，请选择受支持的接入后继续。"）。
- **立即运行同样拒绝**：`runNow()` 在忙碌与停止判断之前先检查代理，已停用代理直接抛 `invalid_params`，不会创建运行记录。
- **创建不接受停用代理**：`routines.create` 的 RPC 校验使用 `isAgentId`，因此不能新建指向已停用代理的任务。

```mermaid
flowchart TD
    A["读取 routines JSON"] --> B{"routineOf: isStoredAgentId 通过？"}
    B -->|否| C["整份文件判为损坏并移走"]
    B -->|是| D["逐条载入内存"]
    D --> E{"isAgentId 通过？"}
    E -->|是| F["保持文件中的 enabled"]
    E -->|否| G["强制 enabled:false，保留其他字段"]
    G --> H["列表显示 off 或 done，nextRunAt 为空"]
    H --> I{"update enabled:true？"}
    I -->|是| J["invalid_params: agent.retiredSelect"]
    I -->|否，仅改其他字段| K["保存停用任务"]
    H --> L{"runNow？"}
    L -->|是| M["invalid_params: agent.retiredSelect"]
```

**图表源码**
- [storage.ts:781-798](file://src/agent-host/storage.ts#L781-L798)
- [storage.ts:880-889](file://src/agent-host/storage.ts#L880-L889)
- [manager.ts:211-230](file://src/agent-host/routines/manager.ts#L211-L230)
- [manager.ts:377-383](file://src/agent-host/routines/manager.ts#L377-L383)
- [manager.ts:457-465](file://src/agent-host/routines/manager.ts#L457-L465)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)

边界可以概括为：**旧记录读得进来、保留得住，但不会自动跑；要恢复运行，必须先把目标代理改为受支持的代理。**

#### 任务 CRUD 与状态

- **创建**：解析并规范化项目目录与额外可读文件夹，生成 `r-` 加 12 位十六进制 id，名称缺省时取提示词首行截断到 60 字符，初始 `enabled: true`，`checkedThrough` 置为当前时间。RPC 层要求 `agentId` 通过 `isAgentId`，已停用代理无法用于创建。
- **更新**：逐字段合并；名称缺省规则同样适用；`readRoots`、`botId`、`permissionMode`、`allowSubsessions` 为空时被删除而非存空值；重新启用或改计划会重置水位；减少保留会话数会立即触发回收。若合并后的 `agentId` 不被 `isAgentId` 接受，`enabled: true` 直接失败；只改其他字段或先改 `agentId` 则不受影响。因为检查发生在合并之后，可以在同一次更新里同时换成受支持的代理并启用。
- **删除**：分页找出所有带会话的运行，逐个删除会话（失败只记警告），清理内存中的运行与队列，删除运行记录与任务文件条目，广播移除事件。
- **立即运行**：若该任务已有活跃运行则返回"忙碌"错误；宿主正在停止时同样拒绝；否则以 `manual` 触发器进入启动流程。代理已停用优先于这些判断，直接拒绝。
- **取消运行**：排队中的直接出队并记为 `cancelled`；已开始的设置 `cancelled` 意图并停止计时器，若尚未绑定会话则交给启动流程在会话创建后取消。已有会话时请求会话取消，并在请求返回后调用 `finishIfSessionIdle()`：会话不存在或其摘要状态不处于 `running` / `starting` / `awaiting_permission` 时立即结算为 `cancelled`；会话仍处于活动状态时才等待 `turnEnded` 收尾。
- **历史与已读**：`runsOf` 分页并附带会话摘要；`markSeen` 清除未读计数并刷新视图。

视图状态由 `viewOf()` 计算：`enabled` 为假时区分 `done`（一次性任务已用尽计划）与 `off`；启用且处于限额暂停时为 `paused`；否则为 `on`。停用条目不会计算暂停。`nextRunAt` 在关闭、完成或暂停时为空。

#### 运行生命周期

```mermaid
sequenceDiagram
    participant SCH as "调度器"
    participant MGR as "管理器"
    participant AG as "代理限额"
    participant SES as "会话管理器"
    participant DB as "线程存储"
    participant UI as "界面与通知"

    SCH->>MGR: scheduled(routineId, at, trigger, count)
    MGR->>MGR: 检查 enabled / 已有活跃运行 / 限额持有
    alt 已停用
        MGR-->>SCH: 直接返回，不派发
    else 重叠或限额
        MGR->>DB: put(状态 skipped, 原因 overlap 或 plan_limit)
        MGR-->>UI: run 事件 + 视图更新
    else 可以运行
        MGR->>MGR: launch 生成 run，按并发决定 queued 或 starting
        MGR->>AG: 限额过期时读取最新限额
        MGR->>SES: createRun(提示词, 权限范围, 模式, 选项)
        SES-->>MGR: sessionCreated(sessionId)
        MGR->>DB: put(sessionId)
        SES-->>MGR: turnStarted
        MGR->>DB: put(running)
        SES-->>MGR: waiting(true) 时可进入 waiting 并提醒
        SES-->>MGR: turnEnded(结果)
        MGR->>DB: put(最终状态, 输出, 用量, 改动文件)
        MGR-->>UI: attention(routine-ended)
    end
```

**图表源码**
- [manager.ts:505-521](file://src/agent-host/routines/manager.ts#L505-L521)
- [manager.ts:690-727](file://src/agent-host/routines/manager.ts#L690-L727)
- [manager.ts:736-820](file://src/agent-host/routines/manager.ts#L736-L820)
- [manager.ts:1026-1068](file://src/agent-host/routines/manager.ts#L1026-L1068)
- [hooks.ts:22-45](file://src/agent-host/routines/hooks.ts#L22-L45)

运行状态机：

```mermaid
stateDiagram-v2
    [*] --> queued : "并发已满"
    [*] --> starting : "有空位"
    [*] --> skipped : "重叠或限额"
    queued --> starting : "startNext 出队"
    queued --> cancelled : "用户取消排队"
    starting --> running : "会话轮次开始"
    starting --> failed : "创建会话失败"
    starting --> skipped : "限额在读限额后命中"
    starting --> waiting : "权限请求"
    running --> waiting : "权限请求"
    waiting --> running : "请求已答复"
    running --> succeeded : "stopReason 为 end_turn"
    running --> failed : "存在错误或其它停止原因"
    running --> cancelled : "用户取消"
    running --> timed_out : "达到时间上限"
    waiting --> timed_out : "达到时间上限"
    waiting --> cancelled : "用户取消"
    running --> interrupted : "宿主停止或会话消失"
    waiting --> interrupted : "宿主停止"
    starting --> interrupted : "宿主停止"
    succeeded --> [*]
    failed --> [*]
    timed_out --> [*]
    cancelled --> [*]
    interrupted --> [*]
    skipped --> [*]
```

**图表源码**
- [routines.ts:102-163](file://src/shared/routines.ts#L102-L163)
- [manager.ts:747-820](file://src/agent-host/routines/manager.ts#L747-L820)
- [manager.ts:848-900](file://src/agent-host/routines/manager.ts#L848-L900)
- [manager.ts:1026-1114](file://src/agent-host/routines/manager.ts#L1026-L1114)

生命周期中的关键细节：

- **启动前复检**：计划运行先确认任务仍启用；已停用条目直接返回。若被限额持有，直接转为 `skipped` 并写明原因；若限额读数过期，先读取一次，再复检并可能再次跳过。立即运行不受暂停拦截，因为这是用户主动发起，但仍受已停用代理检查约束。
- **会话归属**：会话创建后立即写回 `sessionId`，并以 `RoutineRef`（任务 id、运行 id、触发器、计划时间）标记该会话。会话消失在索引中时，活跃运行以 `interrupted` 结算，已结束的运行仅清除 `sessionId`。
- **等待审批**：进入 `waiting` 时暂停累计工作时间，但保留总超时计时器；同时发送权限提醒。答复后回到 `running` 并继续累计。
- **时间上限与超时收尾**：总超时按从 `startedAt` 起的墙钟时间计算，包含等待审批的时间，避免无限挂起；`workingMs` 则只统计实际工作时段。`arm()` 将剩余墙钟时间换算为定时器，到期调用 `reachLimit()`：先标记 `timed_out` 意图并停止计时器；若尚未绑定会话则直接结算为 `timed_out`，否则请求 `sessions.cancel(sessionId)`。请求返回后调用 `finishIfSessionIdle()`：会话不存在，或会话摘要存在且其状态不处于 `running` / `starting` / `awaiting_permission` 时，立即结算为 `timed_out`，避免空闲会话不再产生 `turnEnded` 导致运行记录悬挂；若会话仍在活动状态，则等待 `turnEnded` 到达，由 `timed_out` 意图优先结算。若取消请求本身抛错，记录警告并直接结算为 `timed_out`。
- **取消收尾**：`cancelRun()` 对排队中的运行直接出队并结算为 `cancelled`；对已开始的运行设置 `cancelled` 意图并停止计时器，若尚未绑定会话则交由启动流程在会话创建后取消。已有会话时请求 `sessions.cancel(sessionId)`，随后同样调用 `finishIfSessionIdle()`：会话不存在，或会话摘要存在且其状态不处于 `running` / `starting` / `awaiting_permission` 时立即结算为 `cancelled`，不再等待不会到来的 `turnEnded`；会话仍在活动状态时才由后续 `turnEnded` 按会话结果收尾。取消请求抛错时同样记录警告并直接结算为 `cancelled`。
- **一次性任务**：计划时间被记账后即关闭；无论运行成功、失败还是跳过，只要触发器不是 `manual`，都会在结算时关闭。
- **跳过合并**：同一原因、连续的跳过会合并为一条记录并累加 `count`，直到出现一次真实运行才断开。
- **宿主停止**：`shutdown()` 把所有进行中的运行标记为 `interrupted`，落盘并等待写入完成；下次启动时，存储中仍处于活跃状态的运行同样会被标记为中断，不会恢复。

**本节源码**
- [manager.ts:211-230](file://src/agent-host/routines/manager.ts#L211-L230)
- [manager.ts:244-496](file://src/agent-host/routines/manager.ts#L244-L496)
- [manager.ts:505-521](file://src/agent-host/routines/manager.ts#L505-L521)
- [manager.ts:626-735](file://src/agent-host/routines/manager.ts#L626-L735)
- [manager.ts:821-900](file://src/agent-host/routines/manager.ts#L821-L900)
- [manager.ts:1026-1114](file://src/agent-host/routines/manager.ts#L1026-L1114)
- [manager.ts:1198-1265](file://src/agent-host/routines/manager.ts#L1198-L1265)
- [manager.ts:1280-1301](file://src/agent-host/routines/manager.ts#L1280-L1301)

### 权限范围：路径收敛与最小授权

`scope.ts` 负责回答两个问题：这次权限请求是否落在 Routine 的授权范围内；如果可以自动批准，应该选择哪个选项。

- **级别到工具种类**：`read` 允许读、搜索、思考与抓取；`edit` 追加编辑、删除、移动；`commands` 再追加命令执行。`fetch` 还额外要求联网开关为开。
- **路径判定**：请求中的每个位置都会被规范化为绝对路径键；相对路径以项目目录为基准；必须位于项目目录内（写操作还禁止 `.git`），或位于显式授权的写根目录内；读与搜索还可位于额外可读文件夹内。
- **额外读根**：`readRoots` 只用于读与搜索，不授予写权限；数量上限为 20，创建与更新时会规范化、按平台规则去重并保持顺序。
- **越权保护**：默认拒绝；`scopeAnswer()` 只会选择一次性批准（`allow_once`），**永远不会**选择 `allow_always`，因为后者会写进代理自身设置、在本次运行结束后仍然生效。
- **提问模式映射**：`askingModeForScope()` 把级别映射为各代理的非完全访问模式（例如 Codex 的 `read-only` / `workspace-write`、OpenCode 的 `plan` / `build`），未知代理返回空，交由会话默认行为处理。

权限判定流程：

```mermaid
flowchart TD
    Req(["权限请求"]) --> Kind{"工具种类在该级别允许？"}
    Kind -->|否| Deny["拒绝：等待用户或保持挂起"]
    Kind -->|是| Fetch{"是抓取且联网关闭？"}
    Fetch -->|是| Deny
    Fetch -->|否| Reading{"是读或搜索且允许项目外读取？"}
    Reading -->|是| Allow["自动批准：仅选一次性批准"]
    Reading -->|否| HasLoc{"请求是否带路径？"}
    HasLoc -->|否| NoPath{"是思考、抓取或命令？"}
    NoPath -->|是| Allow
    NoPath -->|否| Deny
    HasLoc -->|是| Each["逐个规范化路径"]
    Each --> InProject{"在项目内？"}
    InProject -->|是且非写 .git| Allow
    InProject -->|是且写 .git| Deny
    InProject -->|否| InWriteRoot{"在授权写根内？"}
    InWriteRoot -->|是且非写 .git| Allow
    InWriteRoot -->|否| InReadRoot{"在额外读根内且为读或搜索？"}
    InReadRoot -->|是| Allow
    InReadRoot -->|否| Deny
```

**图表源码**
- [scope.ts:36-119](file://src/agent-host/routines/scope.ts#L36-L119)
- [scope.ts:121-135](file://src/agent-host/routines/scope.ts#L121-L135)

未在范围内自动批准的请求不会失败丢弃，而是让运行进入 `waiting`，并发送权限提醒；若无人值守且长期无人答复，最终由时间上限收束。

**本节源码**
- [scope.ts:9-31](file://src/agent-host/routines/scope.ts#L9-L31)
- [scope.ts:44-119](file://src/agent-host/routines/scope.ts#L44-L119)
- [manager.ts:766-798](file://src/agent-host/routines/manager.ts#L766-L798)

### 代理工具：暴露给 Agent 的管理能力

`tools.ts` 把 Routine 管理能力作为 MCP 工具提供给代理：

| 工具 | 是否询问 | 作用 |
| --- | --- | --- |
| `list_routines` | 从不询问 | 列出宿主上的 Routine 及其状态、计划、权限与运行概览 |
| `create_routine` | 必须在卡片中等待用户确认 | 创建 Routine，未给名称时取提示词首行，未给代理时用当前会话的代理，未给项目时用当前会话的项目 |
| `update_routine` | 必须确认 | 修改计划、提示词、范围、权限预设、时间上限或启用状态等 |
| `delete_routine` | 必须确认 | 删除 Routine 及其保留的会话 |
| `run_routine` | 必须确认 | 立即运行一次（`manual` 触发器） |

这些询问即使在完全访问模式下也照旧执行，因为 Routine 之后会在无人看管时自行消耗用户额度；卡片等待上限为 10 分钟，超时则什么也不发生。工具参数与表单保持一致：计划支持四种形态，cron 表达式最长 200 字符，间隔限 5 至 720 分钟，每周至少一天且不能重复，时间格式为 `HH:mm`；权限范围默认 `read`、联网默认关闭；时间上限取自 `15/30/60/120/240` 分钟。Routine 只保留模型、模型配置与思考等级三类选项。

工具走与管理器相同的规则：`create_routine` 的代理必须是当前可用代理；对已停用代理的旧任务，`update_routine` 可以修改其他设置，但带 `enabled: true` 的请求会收到宿主错误；`run_routine` 会被拒绝，代理应在回复中说明需要先选择受支持的接入。

**本节源码**
- [tools.ts:54-72](file://src/agent-host/routines/tools.ts#L54-L72)
- [tools.ts:85-198](file://src/agent-host/routines/tools.ts#L85-L198)
- [tools.ts:206-280](file://src/agent-host/routines/tools.ts#L206-L280)
- [tools.ts:593-870](file://src/agent-host/routines/tools.ts#L593-L870)
- [validate.ts:882-920](file://src/agent-host/validate.ts#L882-L920)

## 数据模型

```mermaid
classDiagram
    class Routine {
        +string id
        +string name
        +string prompt
        +AgentId agentId
        +string projectPath
        +string[] readRoots
        +string botId
        +RoutineOption[] options
        +Schedule schedule
        +PermissionScope scope
        +string permissionMode
        +bool allowSubsessions
        +int timeLimitMinutes
        +int keptRunSessions
        +bool enabled
        +number checkedThrough
        +number createdAt
        +number updatedAt
    }
    class Schedule {
        +string kind
        +string at
        +int minutes
        +int from
        +int[] days
        +string time
        +string expression
    }
    class PermissionScope {
        +string level
        +bool web
    }
    class RoutineOption {
        +string id
        +string value
    }
    class RoutineRun {
        +string id
        +string routineId
        +string trigger
        +number scheduledFor
        +int count
        +string status
        +string reason
        +string sessionId
        +int workingMs
        +object error
        +string output
        +string[] changedFiles
        +bool seen
    }
    class RoutineView {
        +string state
        +number nextRunAt
        +object pause
        +RoutineRun activeRun
        +RoutineRun lastRun
        +object unseen
        +int runs
        +int sessions
    }
    class RunView {
        +SessionSummary session
    }
    Routine --> Schedule
    Routine --> PermissionScope
    Routine --> RoutineOption
    RoutineView --> RoutineRun
    RoutineRun <|-- RunView
```

**图表源码**
- [routines.ts:20-203](file://src/shared/routines.ts#L20-L203)

### Routine

| 字段 | 含义与约束 |
| --- | --- |
| `id` | `r-` 加 12 位十六进制，校验正则固定 |
| `name` | 用户命名，或提示词首行截断到 60 字符；上限 120 字符 |
| `prompt` | 每次运行原样发送，上限 100000 字符 |
| `agentId` | 目标代理。创建与运行要求 `isAgentId`；存储读取接受 `isStoredAgentId`，读取到的旧或已停用代理会令条目以 `enabled:false` 载入 |
| `projectPath` | 项目目录；为空时使用用户数据目录下 `scratch/routine-<id>` 空白目录（权限 0700） |
| `readRoots` | 项目外只读与搜索的额外文件夹，最多 20 个，路径上限 4096 字符 |
| `botId` | 可选，指定后由 Bot 角色承载运行（记忆、告警等） |
| `options` | 模型、模型配置、思考等级的选项值，最多 20 项，值上限 200 字符 |
| `trigger` | 当前仅 `schedule`，内含 `Schedule` |
| `scope` | 三档级别加联网开关，默认 `read` 且不联网 |
| `permissionMode` | 可选的跨 harness 会话权限预设；为空时沿用范围门控 |
| `allowSubsessions` | 是否允许运行中派生会话，默认关闭；开启后仍受本 Routine 权限上限约束 |
| `timeLimitMinutes` | `15/30/60/120/240`，默认 60 |
| `keptRunSessions` | 保留会话的最近运行数：`10/25/50/100/200`，默认 100 |
| `enabled` | 启用开关；已停用代理的条目载入时强制为假 |
| `checkedThrough` | 记账水位：此时间之前的计划时间均已运行、跳过或补偿 |

### Schedule

| 形态 | 字段 | 约束 |
| --- | --- | --- |
| 一次性 | `at` | 本地 `YYYY-MM-DDTHH:mm`；用尽后自动关闭 |
| 间隔 | `minutes`、`from` | 5 至 720 分钟，从某个时刻起算 |
| 每周 | `days`、`time` | 0 为周日，1 至 7 天且不重复；`HH:mm` 本地时间 |
| cron | `expression` | 五段本地时间表达式，非空且不超过 200 字符 |

### RoutineRun 与运行结果

- **触发器**：`schedule`（正常到点）、`catch-up`（错过后的补偿）、`manual`（立即运行）。
- **计数**：`count` 表示本次运行代表多少个计划时间；补偿或连续跳过时大于 1。
- **错误原因**：`reason` 只有两种——`overlap`（该任务已有活跃运行）与 `plan_limit`（套餐限额暂停）；`error` 对象保存消息与可选详情；`stopReason` 保存会话给出的停止原因。
- **结果字段**：输出上限 64 KB，`changedFiles` 为相对项目的改动路径，`usage` 为 token 计数，`workingMs` 不含等待审批的时间。
- **会话关联**：跳过记录与已删除会话的记录 `sessionId` 为空。

### 校验函数

共享层为存储读回值提供逐字段校验：计划、权限范围、时间上限、保留数、运行状态、触发器、运行记录；不合法时拒绝，避免损坏数据进入内存与调度。管理器的 `agentId` 校验分两层：任务文件解析用 `isStoredAgentId` 兼容历史代理；进入调度与 RPC 操作时用 `isAgentId` 要求当前可用代理。

**本节源码**
- [routines.ts:20-163](file://src/shared/routines.ts#L20-L163)
- [routines.ts:165-203](file://src/shared/routines.ts#L165-L203)
- [routines.ts:207-308](file://src/shared/routines.ts#L207-L308)
- [storage.ts:781-798](file://src/agent-host/storage.ts#L781-L798)
- [manager.ts:211-230](file://src/agent-host/routines/manager.ts#L211-L230)

## 通信接口

渲染进程经 preload 桥调用宿主的 `routines.*` RPC；入参在 [validate.ts](file://src/agent-host/validate.ts) 中统一校验，任务 id 按固定正则验证。代理 id 在校验层使用 `isAgentId`，因此入站请求不能直接指向已停用代理。

| 接口 | 入参 | 结果 | 说明 |
| --- | --- | --- | --- |
| `routines.list` | 无 | 任务视图数组与文件问题 | 按创建时间升序 |
| `routines.create` | Routine 草稿（名称、提示词、计划、代理、选项、项目、读根、范围、权限预设、子会话开关、时间上限、保留数） | 新建的 `RoutineView` | 初始启用，水位为当前时间；代理必须通过 `isAgentId` |
| `routines.update` | `routineId` 与变更字段，含 `enabled` | 更新后的 `RoutineView` | 启用/停用与改计划都走这里，没有单独的启停 RPC；已停用代理的条目只可改其他字段，`enabled:true` 抛 `invalid_params`（`agent.retiredSelect`） |
| `routines.delete` | `routineId` | 无 | 删除任务、运行记录与保留会话 |
| `routines.runNow` | `routineId` | 新的运行记录 | 代理已停用先抛 `invalid_params`（`agent.retiredSelect`）；否则已有活跃运行时返回忙碌错误 |
| `routines.cancelRun` | `runId` | 无 | 排队中直接取消并结算为 `cancelled`；已开始则请求会话取消，若会话不存在或已离开 `running` / `starting` / `awaiting_permission` 则立即结算 |
| `routines.runs` | `routineId`、可选游标 `before` | `RunPage`（运行视图与上一页游标） | 最新在前，每页 50 条 |
| `routines.markSeen` | `routineId` | 无 | 清除未查看计数并刷新视图 |

除请求/响应外，宿主还向界面推送事件：任务变化、任务移除、运行状态变化、是否有运行在工作、注意力提醒（运行结束、错误、权限）、套餐限额暂停公告。视图推送做了去重：序列化后与上次相同则不重复发送。

**本节源码**
- [validate.ts:3379-3406](file://src/agent-host/validate.ts#L3379-L3406)
- [manager.ts:60-80](file://src/agent-host/routines/manager.ts#L60-L80)
- [manager.ts:457-496](file://src/agent-host/routines/manager.ts#L457-L496)
- [manager.ts:1218-1254](file://src/agent-host/routines/manager.ts#L1218-L1254)
- [manager.ts:279-496](file://src/agent-host/routines/manager.ts#L279-L496)
- [manager.ts:1300-1370](file://src/agent-host/routines/manager.ts#L1300-L1370)
- [calls.ts:16-51](file://src/agent-host/routines/calls.ts#L16-L51)

## 错过触发、并发与失败处理

### 休眠、时钟跳变与错过触发

- **等待上限**：调度器每次最多等待 60 秒，因此休眠或改系统时间后，最迟约一分钟就会重新按墙钟求值。
- **睡眠/唤醒**：挂起时清除计时器并标记出现间隙；唤醒后立即求值，所有到点时间以一次 `catch-up` 运行代表，`count` 记录被合并的次数。
- **暂停区间**：套餐限额暂停期间到点的时间不会被补跑；暂停结束前的区间由 `skipPausedSpans()` 记账并生成跳过记录，暂停结束后仍照常推进水位。
- **开关与改计划不补跑**：重新启用或修改计划会把水位重置为当前时间，避免把关闭期间的时间补跑。
- **已停用代理不补跑**：这类条目载入即停用，调度器不会遍历；即使 `checkedThrough` 很旧，也不会生成 `catch-up`。之后把代理换成受支持项并启用时，水位重置为当前时间，同样不补旧时间。
- **一次性任务收尾**：当水位已越过其唯一时间点时，即使宿主在运行中停止，加载阶段也会把该任务关闭。

### 并发上限

全局同时工作的运行不超过 2 个（`WORKING_RUNS`），其余进入 `queued` 队列；任一运行结算后由 `startNext()` 依次出队。另有两条更细的去重规则：

- 同一 Routine 已有活跃运行时，新到点的时间被记为 `overlap` 跳过，而不是并行再开一个。
- 限额暂停开始时，队列中属于该代理该模型的计划运行会被转为 `plan_limit` 跳过。

### 失败、重试与通知

- **失败判定**：有错误即 `failed`；超时意图优先为 `timed_out`；`stopReason` 为 `end_turn` 才算 `succeeded`；为 `cancelled` 记取消；其余停止原因按失败处理。
- **超时与取消的即时结算**：取消或超时请求发出后，若会话不存在或其摘要状态已不处于 `running` / `starting` / `awaiting_permission`，管理器会在请求返回时直接按 `timed_out` 或 `cancelled` 结算，不再等待不会到来的 `turnEnded`；只有会话仍处于活动状态时才等待后续轮次结束事件。请求本身抛错时也会记录警告并直接结算。
- **不自动重试**：实现中没有失败重试路径。失败与超时只留下记录与通知，后续是否再运行取决于下一次计划时间；错过的时间则以合并的 `catch-up` 运行补上一次。
- **通知**：成功时推送"运行结束"提醒并带输出首行；失败或超时时推送带错误消息的提醒。权限请求进入等待时推送权限提醒。套餐限额暂停按窗口只公告一次。归属 Bot 的任务在结算时另行通知 Bot 侧，失败或超时还会告警已配对的即时通讯。
- **中断**：宿主停止、会话消失或上次崩溃遗留的活跃记录都结算为 `interrupted`，并标记为未查看。

**本节源码**
- [scheduler.ts:20-35](file://src/agent-host/routines/scheduler.ts#L20-L35)
- [scheduler.ts:119-277](file://src/agent-host/routines/scheduler.ts#L119-L277)
- [manager.ts:211-243](file://src/agent-host/routines/manager.ts#L211-L243)
- [manager.ts:328-400](file://src/agent-host/routines/manager.ts#L328-L400)
- [manager.ts:505-521](file://src/agent-host/routines/manager.ts#L505-L521)
- [manager.ts:690-820](file://src/agent-host/routines/manager.ts#L690-L820)
- [manager.ts:1026-1145](file://src/agent-host/routines/manager.ts#L1026-L1145)
- [manager.ts:1198-1265](file://src/agent-host/routines/manager.ts#L1198-L1265)

## 安全模型

Routine 在无人看管的情况下运行，安全策略以"最小权限 + 显式收敛"为核心：

1. **默认最窄**：新任务默认 `read` 且不联网；工具描述明确建议选择"能完成工作的最窄范围"。
2. **路径不许越界**：读写与命令的位置必须落在项目目录或显式授权的根目录内；写操作禁止 `.git`；相对路径以项目为基准；路径键按平台规则规范化后比较，避免 `..` 或分隔符差异绕过。
3. **额外读根只读**：`readRoots` 仅授予读与搜索，数量与长度都有上限；创建与更新时会规范化并去重。
4. **永久批准被禁止**：自动批准只选一次性选项，绝不写入代理的"始终允许"设置，避免无人值守场景把授权永久扩大。
5. **越权即挂起**：超出范围的请求不会静默失败，而是进入 `waiting` 并发提醒，由时间上限兜底。
6. **已停用代理不可恢复自动执行**：文件里的旧代理记录可以读取与保留，但载入即停用；`update` 的 `enabled:true` 与 `runNow` 都以 `agent.retiredSelect` 拒绝。必须由用户在表单中显式选择当前受支持的代理，才能重新开启或立即运行。
7. **代理改任务必须人工确认**：创建、修改、删除、立即运行都要在卡片中等待用户确认，完全访问模式也不例外；列表操作只读、无需确认。
8. **Bot 任务再收窄**：归属 Bot 的运行不使用任务级权限预设与额外读根，始终受 Bot 自身的范围沙箱约束；写操作可改为隔离的 Git 工作树。
9. **子会话受限**：即使允许派生子会话，子会话也被限制在本任务的权限上限内。
10. **私有草稿目录**：没有项目目录时使用 `scratch/routine-<id>`，以 `0700` 权限创建。
11. **入参与数据校验**：RPC 参数按类型与长度校验；从存储读回的任务与运行记录也有结构校验，避免损坏文件扩大行为面。存储层与运行层的代理判定分开，既不让旧文件整体报废，也不让旧代理进入调度。

**本节源码**
- [scope.ts:36-135](file://src/agent-host/routines/scope.ts#L36-L135)
- [tools.ts:54-72](file://src/agent-host/routines/tools.ts#L54-L72)
- [manager.ts:211-230](file://src/agent-host/routines/manager.ts#L211-L230)
- [manager.ts:377-383](file://src/agent-host/routines/manager.ts#L377-L383)
- [manager.ts:457-465](file://src/agent-host/routines/manager.ts#L457-L465)
- [manager.ts:871-1000](file://src/agent-host/routines/manager.ts#L871-L1000)
- [storage.ts:781-889](file://src/agent-host/storage.ts#L781-L889)
- [routines.ts:207-308](file://src/shared/routines.ts#L207-L308)

## 依赖分析

```mermaid
graph TD
    Shared["shared/routines.ts"] --> Manager["routines/manager.ts"]
    Shared --> Tools["routines/tools.ts"]
    Shared --> Scheduler["routines/scheduler.ts"]
    Shared --> Scope["routines/scope.ts"]
    Schedule["shared/schedule.ts"] --> Scheduler
    Schedule --> Manager
    Modes["shared/permission-modes.ts"] --> Manager
    Agents["shared/agents.ts"] --> Manager
    Agents --> Store["agent-host/storage.ts"]
    Manager --> Scheduler
    Manager --> Scope
    Manager --> Calls["routines/calls.ts"]
    Manager --> Hooks["routines/hooks.ts"]
    Tools --> Manager
    Tools --> Shared
    Validate["validate.ts"] --> Manager
    Modes --> Tools
```

**图表源码**
- [manager.ts:1-60](file://src/agent-host/routines/manager.ts#L1-L60)
- [scheduler.ts:1-20](file://src/agent-host/routines/scheduler.ts#L1-L20)
- [scope.ts:1-10](file://src/agent-host/routines/scope.ts#L1-L10)
- [tools.ts:1-53](file://src/agent-host/routines/tools.ts#L1-L53)
- [storage.ts:781-798](file://src/agent-host/storage.ts#L781-L798)

耦合关系上的几个特点：

- **单向依赖**：共享层不依赖宿主；管理器依赖调度器、权限收敛、会话钩子、运行记录调用与代理限额接口；代理工具只调用管理器，不直接操作存储。
- **接口隔离**：管理器通过 `RoutineSessions`、`RoutineAgents`、`RoutineBotBridge` 三个接口使用外部能力，便于替换与测试；调度器通过 `RoutineClock` 抽象时间与计时器。
- **双层代理判定**：存储解析使用 `isStoredAgentId`，管理器载入、更新启用与立即运行使用 `isAgentId`。这让文件兼容性与运行安全性各自独立。
- **测试覆盖**：[manager.test.ts](file://src/agent-host/routines/manager.test.ts) 覆盖管理器与 Bot 协作等路径，包括取消或超时在空闲会话上不等待 `turnEnded` 而立即结算；[scope.test.ts](file://src/agent-host/routines/scope.test.ts) 覆盖路径与范围判定。
- **无跨进程互斥**：任务定义是本地 JSON，运行记录在本机线程存储，没有加锁或租约机制；同一用户数据目录被多个宿主进程同时打开时，调度不保证全局唯一。

**本节源码**
- [manager.ts:106-180](file://src/agent-host/routines/manager.ts#L106-L180)
- [hooks.ts:50-69](file://src/agent-host/routines/hooks.ts#L50-L69)
- [manager.test.ts:821-847](file://src/agent-host/routines/manager.test.ts#L821-L847)
- [scope.test.ts](file://src/agent-host/routines/scope.test.ts)

## 性能考虑

- **单计时器**：所有任务共用一个计时器，最坏每 60 秒求值一次，任务数增加时每轮遍历成本线性增长；`refresh()` 在任务变化时重排，而不是为每个任务创建独立计时器。
- **停用条目的低成本**：已停用代理的旧记录只占内存与一次遍历判断，不参与计时器候选与补偿计算，也不会产生运行记录。
- **视图去重**：视图发送前会序列化比较，只有真正变化才推送；但每次推送都要查询运行统计（计数、未读、最近与活跃运行），任务很多时列表刷新会带来成比例的数据库查询。
- **写入顺序**：视图推送前会等待未完成的运行写入，保证计数与记录一致；这会让高频运行时的推送略有延迟。
- **分页与裁剪**：历史每页 50 条；每次运行开始后按 `keptRunSessions` 裁剪超出保留数的会话，删除旧会话的开销与超出数量相关。
- **输出上限**：单次输出最多 64 KB，避免长输出撑大运行记录与界面。
- **限额读取节流**：同一代理的限额读取同一时间只进行一次，且读数有 10 分钟新鲜期，减少对代理状态的频繁查询。
- **调度精度**：60 秒上限意味着在休眠或时钟跳变后最多约一分钟才补偿，这是精度与代价之间的折中。

**本节源码**
- [scheduler.ts:20-35](file://src/agent-host/routines/scheduler.ts#L20-L35)
- [scheduler.ts:250-270](file://src/agent-host/routines/scheduler.ts#L250-L270)
- [manager.ts:551-567](file://src/agent-host/routines/manager.ts#L551-L567)
- [manager.ts:1002-1025](file://src/agent-host/routines/manager.ts#L1002-L1025)
- [manager.ts:1300-1347](file://src/agent-host/routines/manager.ts#L1300-L1347)
- [routines.ts:156-163](file://src/shared/routines.ts#L156-L163)

## 排障指南

### 任务未触发

按以下顺序检查：

1. **是否启用**：`enabled` 为假时调度器直接跳过；一次性任务在时间用尽后会自动关闭，显示为 `done`。
2. **目标代理是否已停用**：历史任务使用已停用接入时，载入即被强制 `enabled:false`，列表通常显示 `off`，`nextRunAt` 为空。这是有意为之的边界——旧记录可读，但不会自动运行。
3. **是否被限额暂停**：视图为 `paused` 时，代理的某个套餐窗口已接近或触达上限；查看暂停窗口、已用百分比与重置时间，必要时等待重置或切换模型。
4. **水位是否被重置**：改计划或重新启用会把水位设为当前时间，旧时间不会补跑。
5. **计划是否未来才到**：`nextRunAt` 为空说明关闭、完成或暂停；有值则核对本地时区与计划格式。
6. **宿主是否刚启动**：首次求值会扫描水位到当前时间之间的所有触发点，若有到期时间会立即派发。
7. **宿主是否已停止**：停止后调度器不再启动新运行。

### 无法启用或立即运行：接入已停用

- **启用被拒**：提交 `enabled:true` 时收到 `invalid_params`，消息为"……接入已停用，请选择受支持的接入后继续。"说明任务里的 `agentId` 仍是旧代理。在编辑表单（或同一次 `routines.update`）里先把代理改为当前受支持项，再启用。
- **立即运行被拒**：`routines.runNow` 同样先检查代理，会在忙碌/停止判断之前抛错；改正代理后可立即运行。
- **旧任务仍可保留**：不要为了消除报错而删除任务；它的提示词、计划、权限范围与历史运行都还在。只改代理并选择启用即可，水位会重置为当前时间，因此停用期间的时间不会被补跑。
- **文件未整体判坏**：列表仍能显示该任务，说明 `routineOf` 已通过 `isStoredAgentId`。若整份文件损坏，列表会显示问题与备份位置，那是另一类故障。

### 重复触发

- **看起来重复的跳过记录**：连续同原因的跳过会合并为一条并累加计数，历史里可能看到计数大于 1 的单条记录；这表示多个计划时间被合并，不是重复运行。
- **补偿运行**：休眠恢复后，多个错过的时间由一个 `catch-up` 运行代表，查看其 `count` 与首个计划时间。
- **同一 Routine 不会并行**：已有活跃运行时新到点会记为 `overlap` 跳过。
- **多宿主实例**：任务文件是本地 JSON，没有跨进程锁；若同一用户数据目录被两个宿主进程同时打开，两边可能各自调度。检查是否存在重复启动的实例。

### 历史为空

- 运行记录存在线程存储中，任务定义存在于 JSON 文件；若线程存储未打开，管理器会返回空统计，运行写入也会被静默跳过，历史就会显示为空。
- 任务刚创建尚无运行是正常现象；一次性任务被跳过的记录也会出现在历史中，但 `sessionId` 为空。
- 若宿主在运行写入前退出，该次运行可能只留下中断记录；下次启动会把遗留的活跃记录标记为 `interrupted`。
- 检查日志中是否有"无法存储某次运行"或线程库未打开的警告。

### 运行被权限拒绝或长期等待

- **范围过窄**：`read` 不允许写；写入 `.git` 始终被拒；命令执行需要 `commands`。
- **路径不在授权内**：项目外路径需要加入额外可读文件夹（仅读与搜索）或由调用方提供的写根；相对路径按项目解析，不符合预期时改用绝对路径核对。
- **联网关闭**：抓取与联网搜索要求 `web` 为开。
- **未答复的审批**：超出范围的请求会让运行进入 `waiting` 而非失败；界面应显示权限提醒，答复后继续，否则最终超时。
- **Bot 任务**：Bot 归属的运行不使用任务级权限预设与额外读根，不能靠提高任务权限绕过 Bot 沙箱。
- **子会话**：未开启 `allowSubsessions` 时派生调用会失败；开启后仍受本任务权限上限约束。
- **文件损坏**：任务文件损坏或版本过新时，列表会显示问题与备份位置，此时任务不会被调度；单条旧代理记录不属于此类。

### 取消或超时后仍显示运行中

- **先确认会话状态**：当前实现在 `sessions.cancel()` 返回后调用 `finishIfSessionIdle()`，仅当会话不存在，或会话摘要存在且其状态不处于 `running` / `starting` / `awaiting_permission` 时才立即结算。若会话仍处于这些活动状态，运行继续显示为进行中是正常等待 `turnEnded`。
- **排队中的运行**：`cancelRun()` 会直接出队并按 `cancelled` 结算，不应进入等待轮次结束的分支。
- **会话摘要不可用**：若会话存在但摘要为空，管理器无法判断其为空闲，会继续等待 `turnEnded` 或会话消失事件；此时核对会话索引与会话管理器的状态回报。
- **取消请求失败**：`sessions.cancel()` 抛错时，取消路径直接结算为 `cancelled`，超时路径直接结算为 `timed_out`，同时记录警告；检查日志中的 "Could not stop the run" 提示。
- **记录已离开进行中但无结果**：确认是否由 `sessionGone` 结算为 `interrupted`；该状态表示会话在运行期间离开索引，不是超时或取消。

**本节源码**
- [manager.ts:211-243](file://src/agent-host/routines/manager.ts#L211-L243)
- [manager.ts:377-383](file://src/agent-host/routines/manager.ts#L377-L383)
- [manager.ts:457-465](file://src/agent-host/routines/manager.ts#L457-L465)
- [manager.ts:497-550](file://src/agent-host/routines/manager.ts#L497-L550)
- [manager.ts:645-735](file://src/agent-host/routines/manager.ts#L645-L735)
- [manager.ts:766-847](file://src/agent-host/routines/manager.ts#L766-L847)
- [manager.ts:1218-1254](file://src/agent-host/routines/manager.ts#L1218-L1254)
- [scope.ts:62-119](file://src/agent-host/routines/scope.ts#L62-L119)
- [tools.ts:114-198](file://src/agent-host/routines/tools.ts#L114-L198)
- [storage.ts:781-889](file://src/agent-host/storage.ts#L781-L889)
- [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)

## 结论

Routine 把"定时"与"独立会话"结合在一起：调度器用单一计时器按墙钟推进，管理器以水位记账保证同一时间只派发一次，并以全局 2 个并发槽位与队列控制资源；权限侧以三档范围、路径收敛与"只选一次性批准"确保无人值守时的最小授权；运行记录与结果保存在本机线程存储，历史按页读取、按保留数裁剪。错过触发以合并的补偿运行处理，暂停期间只跳过不补跑，失败不自动重试而是记录并通知。取消与超时路径在请求会话取消后检查会话是否已空闲或消失，若不再活动便立即结算，避免等待不会到来的 `turnEnded` 而让运行记录悬挂。

代理接入停用后，边界是明确的：存储层用 `isStoredAgentId` 保证旧文件不会整体判坏，管理器载入时用 `isAgentId` 把不可用条目收敛为 `enabled:false`；这类任务**可以读取、可以保留、可以修改其他设置，但不会自动运行**，启用与立即运行都会被 `agent.retiredSelect` 拒绝，直到用户显式选择受支持的代理。理解这几个边界——水位、暂停、范围、并发、运行收尾与已停用代理——就能快速定位绝大多数"不触发、重复、历史为空、被拒绝或卡在进行中"的问题。

**本节源码**
- [manager.ts:211-230](file://src/agent-host/routines/manager.ts#L211-L230)
- [manager.ts:377-383](file://src/agent-host/routines/manager.ts#L377-L383)
- [manager.ts:457-465](file://src/agent-host/routines/manager.ts#L457-L465)
- [manager.ts:1218-1254](file://src/agent-host/routines/manager.ts#L1218-L1254)
- [scheduler.ts:96-277](file://src/agent-host/routines/scheduler.ts#L96-L277)
- [scope.ts:62-119](file://src/agent-host/routines/scope.ts#L62-L119)
- [storage.ts:781-798](file://src/agent-host/storage.ts#L781-L798)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)

## 附录：三列速查表

### 表一 数据模型

| 对象 | 关键字段 | 约束与说明 |
| --- | --- | --- |
| Routine | `id`、`name`、`prompt`、`agentId`、`projectPath`、`readRoots`、`options`、`trigger`、`scope`、`permissionMode`、`allowSubsessions`、`timeLimitMinutes`、`keptRunSessions`、`enabled`、`checkedThrough` | id 为 `r-` 加 12 位十六进制；名称上限 120，提示词上限 100000；读根最多 20；选项最多 20；项目为空时用私有草稿目录；`agentId` 读取接受 `isStoredAgentId`，运行要求 `isAgentId`，否则载入为停用 |
| Schedule | `kind`、`at`、`minutes`、`from`、`days`、`time`、`expression` | `once` 用本地 `YYYY-MM-DDTHH:mm`；`every` 为 5 至 720 分钟；`weekly` 为 0 至 6 的不重复星期加 `HH:mm`；`cron` 为不超过 200 字符的五段表达式 |
| RoutineRun | `id`、`routineId`、`trigger`、`scheduledFor`、`count`、`status`、`reason`、`sessionId`、`startedAt`、`endedAt`、`workingMs`、`stopReason`、`error`、`output`、`usage`、`changedFiles`、`seen` | `trigger` 为 `schedule` / `catch-up` / `manual`；`reason` 为 `overlap` / `plan_limit`；输出上限 64 KB；`workingMs` 不含等待审批 |
| RoutineView | `state`、`nextRunAt`、`pause`、`activeRun`、`lastRun`、`unseen`、`runs`、`sessions` | 状态为 `on` / `off` / `done` / `paused`；关闭、完成、暂停时下次运行时间为空；已停用代理的条目通常为 `off`，一次性且已结束则为 `done` |

**本节源码**
- [routines.ts:20-203](file://src/shared/routines.ts#L20-L203)
- [manager.ts:1280-1301](file://src/agent-host/routines/manager.ts#L1280-L1301)

### 表二 通信接口

| 接口 | 入参与结果 | 说明 |
| --- | --- | --- |
| `routines.list` | 无 → 任务视图数组与文件问题 | 按创建时间升序；文件损坏或版本过新时带问题信息 |
| `routines.create` | 草稿 → `RoutineView` | 初始启用；水位为当前时间；名称可由提示词首行生成；代理必须通过 `isAgentId` |
| `routines.update` | id 与变更字段（含 `enabled`）→ `RoutineView` | 启停、改计划、改范围、改时间上限、减少保留数都在此接口；已停用代理的条目改其他字段可以，`enabled:true` 抛 `invalid_params`（`agent.retiredSelect`） |
| `routines.delete` | id → 无 | 同时删除运行记录与保留会话 |
| `routines.runNow` | id → 运行记录 | 代理已停用先抛 `invalid_params`；否则已有活跃运行或宿主停止时返回忙碌 |
| `routines.cancelRun` | runId → 无 | 排队直接取消并结算；已开始则请求会话取消，会话不存在或已不处于 `running` / `starting` / `awaiting_permission` 时立即结算为 `cancelled` |
| `routines.runs` | id 与可选游标 → 运行视图分页 | 最新在前，每页 50 条 |
| `routines.markSeen` | id → 无 | 清除未查看计数 |

**本节源码**
- [validate.ts:3379-3406](file://src/agent-host/validate.ts#L3379-L3406)
- [manager.ts:457-496](file://src/agent-host/routines/manager.ts#L457-L496)
- [calls.ts:16-51](file://src/agent-host/routines/calls.ts#L16-L51)

### 表三 排障速查

| 现象 | 可能原因 | 处理建议 |
| --- | --- | --- |
| 到点不运行 | 未启用、一次性已完成、目标接入已停用、被限额暂停、水位被重置、宿主已停止 | 查看视图状态与下次运行时间；停用代理的条目需先换代理；核对暂停窗口与重置时间；确认是否刚改过计划 |
| 无法开启或立即运行，提示接入已停用 | 任务仍指向已停用代理；载入时被强制 `enabled:false`，启用与 `runNow` 都以 `agent.retiredSelect` 拒绝 | 在编辑表单或同一次更新中先把 `agentId` 改为受支持代理；再启用或立即运行；水位会重置，旧时间不补跑 |
| 出现重复记录 | 连续跳过被合并计数、休眠后补偿运行、多宿主实例各自调度 | 查看记录的 `count` 与触发器；确认没有重复启动的宿主进程 |
| 历史为空 | 线程存储未打开、任务刚创建、宿主在写入前退出 | 检查线程库与日志警告；确认是否只在 JSON 中留有任务定义 |
| 运行被拒或卡在等待 | 范围级别不足、写 `.git`、路径在授权外、联网关闭、Bot 任务不能提权、未开启子会话 | 选择足够但最窄的范围；把目录加入额外读根；确认审批提醒并答复；调整 Bot 或子会话设置 |
| 超时/取消后仍显示进行中 | 会话仍处于 `running` / `starting` / `awaiting_permission`，`turnEnded` 尚未到达；会话摘要不可用；取消请求尚未返回 | 核对会话摘要状态并等待 `turnEnded`；确认会话索引可用；检查取消请求的警告日志，必要时重新发起取消 |
| routines 文件被判定损坏 | 结构字段缺失或越界；旧代理记录本身不会触发（解析使用 `isStoredAgentId`） | 查看列表中的问题原因与备份路径；修复结构或从备份恢复，不要误删仍有价值的旧代理任务 |

**本节源码**
- [manager.ts:457-475](file://src/agent-host/routines/manager.ts#L457-L475)
- [manager.ts:497-550](file://src/agent-host/routines/manager.ts#L497-L550)
- [manager.ts:645-735](file://src/agent-host/routines/manager.ts#L645-L735)
- [manager.ts:1218-1254](file://src/agent-host/routines/manager.ts#L1218-L1254)
- [scope.ts:62-119](file://src/agent-host/routines/scope.ts#L62-L119)
- [tools.ts:114-198](file://src/agent-host/routines/tools.ts#L114-L198)
- [storage.ts:781-889](file://src/agent-host/storage.ts#L781-L889)