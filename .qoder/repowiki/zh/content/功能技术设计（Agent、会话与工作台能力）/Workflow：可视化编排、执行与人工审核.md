# Workflow：可视化编排、执行与人工审核

<cite>
**本文引用的文件**
- [workflow.ts](file://src/shared/workflow.ts) — 工作流、步骤、结果、任务、轮次、审批、交付物的共享类型与限制常量
- [workflow-ast.ts](file://src/shared/workflow-ast.ts) — 无损 YAML AST 编辑与实时校验
- [workflow-diff.ts](file://src/shared/workflow-diff.ts) — 已审批版本与新版本之间的安全差异
- [engine.ts](file://src/agent-host/workflow/engine.ts) — 任务执行引擎、状态机、启动校验与重启恢复
- [model.ts](file://src/agent-host/workflow/model.ts) — 任务、轮次、等待步骤、通道的持久化记录与读取校验
- [graph.ts](file://src/agent-host/workflow/graph.ts) — 流程图查询：出边推导、回边计数键、同构判断
- [format.ts](file://src/agent-host/workflow/format.ts) — 宿主侧工作流结构与图校验
- [library.ts](file://src/agent-host/workflow/library.ts) — 工作流库条目、审批、Pin 与 Auto 选人
- [tools.ts](file://src/agent-host/workflow/tools.ts) — 暴露给 Agent 的工作流查看、建议、创建、报告与选人工具
- [views.ts](file://src/agent-host/workflow/views.ts) — 任务视图、摘要、需要用户的状态聚合
- [picks.ts](file://src/agent-host/workflow/picks.ts) — 步骤执行者的解析、校验与跨审查避让
- [prompts.ts](file://src/agent-host/workflow/prompts.ts) — 步骤提示词、提醒、续跑与结构化报告
- [suggestions.ts](file://src/agent-host/workflow/suggestions.ts) — 会话内工作流建议卡片
- [host-agents.ts](file://src/agent-host/workflow/host-agents.ts) — 工作流选项与宿主 Agent 选项合并
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts) — 步骤完成报告处理
- [permission-modes.ts](file://src/shared/permission-modes.ts) — 任务级权限策略与各 Harness 模式映射
- [agents.ts](file://src/shared/agents.ts) — 接入 ID、停用接入与 `isAgentId` / `isStoredAgentId`
- [errors.ts](file://src/agent-host/errors.ts) — `invalid_params` 等 RPC 错误构造
- [workflow-editor.tsx](file://src/renderer/src/features/workflows/workflow-editor.tsx) — 画布/分屏/YAML 三视图编辑器
- [editor-dag-canvas.tsx](file://src/renderer/src/features/workflows/editor-dag-canvas.tsx) — 基于 `@xyflow/react` 的 DAG 画布
- [step-inspector.tsx](file://src/renderer/src/features/workflows/step-inspector.tsx) — 步骤属性与流程设置检查器
- [yaml-pane.tsx](file://src/renderer/src/features/workflows/yaml-pane.tsx) — CodeMirror 6 YAML 源文本面板
- [workflows.ts](file://src/renderer/src/stores/workflows.ts) — 按主机缓存工作流列表与设置的 store
- [host.json](file://src/shared/locales/zh-CN/host.json) — `agent.retiredSelect` 等宿主侧中文文案
- [package.json](file://tools/workflow/package.json) — 发布、签名与清单构建脚本，不是运行时工作流能力
</cite>

## 目录
1. [概念与定位](#1-概念与定位)
2. [模块与进程布局](#2-模块与进程布局)
3. [数据模型](#3-数据模型)
4. [架构总览](#4-架构总览)
5. [画布编辑器与 YAML AST](#5-画布编辑器与-yaml-ast)
6. [执行引擎](#6-执行引擎)
7. [人工审核与审批管线](#7-人工审核与审批管线)
8. [失败、重试与断点](#8-失败重试与断点)
9. [通信接口与事件](#9-通信接口与事件)
10. [安全边界](#10-安全边界)
11. [排障指南](#11-排障指南)
12. [性能与容量](#12-性能与容量)
13. [结语](#13-结语)
14. [附录：三张速查表](#14-附录三张速查表)

## 1. 概念与定位

工作流（Workflow）是 Kettu 中“把一项需求跑完”的多步骤编排。它用一张有向图表达流程：**节点**是步骤（Step），**边**是步骤的结果去向（Outcome）；边可以并行指向多个后续节点，也可以指回自身或更早的节点形成“打回”（回边）。任务（Task）是一次具体需求的运行实例；每个 Agent 步骤在自己的会话中执行，因此一个任务会展开成多个轮次（Round）。

当前实现与常见编排系统存在五点需要明确的差异：

1. **Agent 节点**：`WorkflowStep.by = 'agent'`，由某个 Agent 在其独立会话中执行。`WORKFLOW_STEP_HARNESSES` 直接取当前 `HARNESS_IDS`，不包含已停用接入；因此只有当前受支持的 Harness 能执行新步骤。[workflow.ts:22-27](file://src/shared/workflow.ts#L22-L27)
2. **人工节点与人工审核**：`by = 'you'` 表示由人完成的步骤；`youReview = true` 表示 Agent 交稿后必须由人批准，批准前它的出边不会被跟随；`interactive` 可选地允许步骤与用户多轮自由对话后再上报完成。
3. **工具动作**：当前格式没有独立的“工具节点”类型。工具以 `StepTools` 的形式挂在步骤上，声明该步骤会话可用的 MCP 服务器与 Skills；工具是否可用由宿主按名称校验，缺失时该步骤会被阻塞。
4. **子工作流**：`format: 1` 不提供嵌套子工作流节点。复用通过工作流库条目、插件、市场安装，以及 Agent 生成的草稿与建议卡片完成，而不是在一个工作流内部调用另一个工作流。
5. **接入生命周期**：新建任务只接受当前可用的 Agent ID（`isAgentId`）；读取历史任务、轮次、Pin、origin 与 stepModel 时使用 `isStoredAgentId`，因此指向已停用接入的历史记录仍可载入，但不会被当作可启动的新步骤。启动与重启恢复的具体规则见第 6、8、10 节。

因此，本文所说的 DAG 是“带受控回边的前向图”：前向边只指向更晚的步骤，回边触发重做并计入次数；引擎只沿着声明的边走，不跳步、不自行判断内容质量。

数据传递也不是通用键值变量表。节点之间传递的是：**结果名（Outcome name）**用于选路，**文档 Artifact 版本**、**备注（note）**与**交付物（Deliverable）**用于携带产物。理解这一点是排查“变量为空”的关键。

> 说明：工作流可能被用于生成研究摘要、复盘等文本产物，这些只是步骤的文档或交付物，不构成投资建议。

**本节源码**
- [workflow.ts:1-200](file://src/shared/workflow.ts#L1-L200)
- [workflow.ts:201-600](file://src/shared/workflow.ts#L201-L600)
- [agents.ts:120-194](file://src/shared/agents.ts#L120-L194)
- [graph.ts](file://src/agent-host/workflow/graph.ts)

## 2. 模块与进程布局

工作流横跨共享类型层、Agent Host 执行层、渲染层与构建工具层。

| 层次 | 位置 | 职责 |
| --- | --- | --- |
| 共享契约 | `src/shared/workflow.ts` | 工作流、步骤、结果、任务、轮次、审批、建议卡片、交付物的类型与限制常量 |
| 共享身份 | `src/shared/agents.ts` | 当前接入与停用接入的 ID 校验：`isAgentId` / `isStoredAgentId` |
| 共享编辑 | `src/shared/workflow-ast.ts` | 无损 YAML AST 解析、节点级补丁、实时结构校验 |
| 共享安全差异 | `src/shared/workflow-diff.ts` | 已审批版本与新版本的步骤/工具/审核门/目标主机差异与风险标记 |
| Agent Host 执行 | `src/agent-host/workflow/engine.ts` | 任务状态机、并发调度、报告/选人/审核/重试/取消、启动与重启恢复 |
| 持久化模型 | `src/agent-host/workflow/model.ts` | 任务记录、轮次记录、等待记录、通道记录的存储结构与读取校验 |
| 图与校验 | `graph.ts`、`format.ts` | 前向可达性、回边键、同构判断；结构与图合法性校验 |
| 库与 Pin | `src/agent-host/workflow/library.ts` | 工作流文件、库条目、审批哈希、Pin、Auto 设置 |
| 选人策略 | `picks.ts`、`host-agents.ts` | 默认/锁定/Pin 策略、可用性检查、跨审查避让、选项合并 |
| 提示词 | `prompts.ts`、`completion-report.ts` | 步骤提示、提醒、续跑、结构化报告与完成报告解析 |
| Agent 工具 | `tools.ts`、`suggestions.ts` | `list_workflows`、`suggest_workflow`、`create_workflow`、步骤报告与选人，以及建议卡片 |
| 视图 | `views.ts` | `TaskView` / `TaskSummary`、需要用户的状态聚合、可 Pin 判断 |
| 渲染层编辑器 | `src/renderer/src/features/workflows/*` | `workflow-editor.tsx`、`editor-dag-canvas.tsx`、`step-inspector.tsx`、`yaml-pane.tsx` |
| 渲染层数据 | `src/renderer/src/stores/workflows.ts` | 按主机读取并缓存 `workflows.list` 与 `workflows.settings` |
| 文案 | `src/shared/locales/zh-CN/host.json` | `agent.retiredSelect` 等宿主侧消息 |
| 构建工具 | `tools/workflow/**` | 原生插件清单、macOS 签名/装订、发布同步等，不是 Agent 可见的工作流工具 |

需要特别区分两个“tools”：`src/agent-host/workflow/tools.ts` 才是暴露给 Agent 的工作流创建/建议/报告/选人能力；`tools/workflow/` 是发布流水线脚本目录。

```mermaid
graph TB
    subgraph "渲染层"
        Editor["workflow-editor.tsx<br/>画布 / 分屏 / YAML"]
        Canvas["editor-dag-canvas.tsx<br/>@xyflow/react"]
        Inspector["step-inspector.tsx<br/>步骤属性 / 流程设置"]
        Yaml["yaml-pane.tsx<br/>CodeMirror 6"]
        Store["stores/workflows.ts<br/>按主机缓存库"]
    end

    subgraph "共享契约"
        Types["workflow.ts"]
        AST["workflow-ast.ts"]
        Diff["workflow-diff.ts"]
        Agents["agents.ts<br/>isAgentId / isStoredAgentId"]
    end

    subgraph "Agent Host"
        Engine["TaskEngine<br/>engine.ts"]
        Model["任务/轮次记录<br/>model.ts"]
        Graph["图查询<br/>graph.ts"]
        Format["结构校验<br/>format.ts"]
        Library["库与审批<br/>library.ts"]
        Picks["选人策略<br/>picks.ts"]
        Tools["Agent 工具<br/>tools.ts"]
        Views["任务视图<br/>views.ts"]
    end

    Editor --> Canvas
    Editor --> Inspector
    Editor --> Yaml
    Editor --> AST
    Editor --> Types
    Store -.-> Library
    Engine --> Model
    Engine --> Graph
    Engine --> Picks
    Engine --> Library
    Tools --> Library
    Library --> Format
    Model --> Agents
    Types --> Agents
    Engine --> Types
    Views --> Model
```

**图表来源**
- [workflow.ts](file://src/shared/workflow.ts)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [agents.ts:120-194](file://src/shared/agents.ts#L120-L194)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [workflow-editor.tsx:1-100](file://src/renderer/src/features/workflows/workflow-editor.tsx#L1-L100)
- [editor-dag-canvas.tsx:1-60](file://src/renderer/src/features/workflows/editor-dag-canvas.tsx#L1-L60)
- [step-inspector.tsx:1-80](file://src/renderer/src/features/workflows/step-inspector.tsx#L1-L80)
- [yaml-pane.tsx:1-60](file://src/renderer/src/features/workflows/yaml-pane.tsx#L1-L60)
- [stores/workflows.ts:1-80](file://src/renderer/src/stores/workflows.ts#L1-L80)

**本节源码**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [engine.ts:616-918](file://src/agent-host/workflow/engine.ts#L616-L918)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [package.json](file://tools/workflow/package.json)

## 3. 数据模型

源码使用 `Workflow`、`WorkflowStep`、`WorkflowOutcome` 表达编排，使用 `TaskRecord`、`RoundRecord` 表达运行。下表给出文档术语与代码类型的对应关系，避免混淆。

| 文档概念 | 代码类型 | 说明 |
| --- | --- | --- |
| 工作流 | `Workflow` | `format: 1`、名称、描述、`when`、语言包、`sendBackLimit`、有序步骤数组（首个为起点） |
| 步骤 | `WorkflowStep` | `id`、`name`、`prompt`、`by`、`handIn`、`outcomes`、`youReview`、`interactive`、`hint`、`reviewOf`、`tools`、`role`、`host`、`project` |
| 边 | `WorkflowOutcome` | `name`、`to: string[]`、`end: TaskEnd \| null`、`limit: number \| null` |
| 运行 | `TaskRecord` / `TaskView` | 任务级记录与对外视图；包含工作流快照、Pin、轮次、等待、通道、箭头计数、备注、origin、权限策略、stepModel、结束信息 |
| 步骤运行 | `RoundRecord` / `RoundView` | 某一步骤的一次执行；`state`、执行者、会话、分支、结果、文档、交付物、打回、卡住、合并 |
| 等待节点 | `WaitingRecord` / `WaitingView` | 已被箭头到达但尚未启动的步骤；记录到达通道、打回信息、阻塞原因、选人者 |
| 交付物 | `StepDeliverable` / `TaskDeliverable` | 步骤交出的文件或链接；任务层聚合拉取请求、文档与步骤交付物 |

关键约束（来自共享常量）：

- 工作流格式版本 `WORKFLOW_FORMAT = 1`；文件上限 256 KB。
- 单工作流最多 30 个步骤；单步骤最多 8 个结果；单步骤最多 20 个工具。
- 默认回边次数 3，最多可扩展到 20。
- 单个任务同时最多 3 个步骤会话工作；宿主级同时工作步骤可在 1–12 之间设置，默认 6。
- 步骤 ID 匹配 `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`，最长 40；结果名最长 60；工具名最长 128。
- 任务 ID 形如 `t-` 加 12 位十六进制，并在创建时校验。[model.ts:30](file://src/agent-host/workflow/model.ts#L30)

### 3.1 身份校验：读取用 stored，新建用 active

身份校验在共享层分成两条路径。`isStepPick(value, stored = false)` 在 `stored = false` 时使用 `isAgentId`，在 `stored = true` 时使用 `isStoredAgentId`；`isTaskStepModelPolicy` 也把 `stored` 透传给它的 `locked` pick。[workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)

| 场景 | 代码位置 | 实际校验 | 结果 |
| --- | --- | --- | --- |
| 任务记录 `first.agentId` | `taskRecordOf` | `isStoredAgentId` | 指向停用接入的历史任务仍可载入 |
| 轮次 `RoundRecord.by` | `isRound` | `isStepPick(value.by, true)` | 历史轮次仍可载入 |
| 任务 `pins` | `taskRecordOf` | `isStepPick(pick, true)` | 旧 Pin 不被丢弃 |
| 任务 `origin` | `taskRecordOf` | `isStepPick(value.origin, true)` | 历史来源信息仍可载入 |
| 任务 `stepModel` | `taskRecordOf` | `isTaskStepModelPolicy(value.stepModel, true)` | `locked` pick 可为停用接入 |
| 预选（`ahead`） | `isHeld` | `isStepPick(value.by, true)` | 历史预选仍可载入 |
| 阻塞原因 `BlockedReason.agentId` | `isBlocked` | `isStoredAgentId` | 历史 `limit` / `unusable` 原因仍可载入 |
| 工作流库 `pins` | `parseWorkflowsFile` | `isStepPick(pick, true)` | 旧 Pin 保留，避免历史文件丢数据 |

这些读取路径集中在 [model.ts:244-252](file://src/agent-host/workflow/model.ts#L244-L252)、[model.ts:303-375](file://src/agent-host/workflow/model.ts#L303-L375) 与 [model.ts:420-446](file://src/agent-host/workflow/model.ts#L420-L446)；库侧 Pin 的读取在 [library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)。

`isStoredAgentId` 接受当前 Harness、`RETIRED_HARNESS_IDS` 中的停用 Harness，以及 `deepseek`、`codebuddy`、`zcode` 和多 Agent Harness 的附加 Agent；`isAgentId` 只接受当前 `HARNESS_IDS` 与多 Agent Harness 的附加 Agent。[agents.ts:175-194](file://src/shared/agents.ts#L175-L194)

因此，“stored 模式”只表示**历史记录可读**，不表示该接入可以执行新步骤。新建任务时的 active 校验见第 6.2 节；运行中轮次在重启时的处理见第 6.5 节与第 8.3 节。

```mermaid
erDiagram
    WORKFLOW ||--o{ STEP : "包含"
    STEP ||--o{ OUTCOME : "声明"
    OUTCOME }o--o{ STEP : "指向含回边"
    STEP ||--o{ TOOL_REF : "声明 MCP/Skills"
    WORKFLOW ||--o{ LOCALE : "语言包"
    WORKFLOW_ENTRY ||--|| WORKFLOW : "引用"
    TASK ||--o{ ROUND : "多次步骤运行"
    STEP ||--o{ ROUND : "实例化"
    TASK ||--o{ WAITING : "等待启动"
    ROUND ||--o{ DELIVERABLE : "交付"
    TASK ||--o{ LANE : "工作通道"
    TASK ||--o{ NOTE : "备注"

    WORKFLOW {
      string id
      number format
      string name
      string description
      number sendBackLimit
    }
    STEP {
      string id
      string name
      string by
      string handIn
      boolean youReview
      boolean interactive
      string role
      string host
      string project
    }
    OUTCOME {
      string name
      string to
      string end
      number limit
    }
    WORKFLOW_ENTRY {
      string id
      string source
      string hash
      string approval
      boolean enabled
    }
    TASK {
      string id
      string status
      string workflowHash
      string projectPath
      number createdAt
      number endedAt
    }
    ROUND {
      string id
      string stepId
      number n
      string state
      string sessionId
      string outcome
      string branch
      boolean asking
    }
    WAITING {
      string stepId
      number since
      string arrivals
      string blocked
    }
    DELIVERABLE {
      string kind
      string title
      string path
      string url
    }
```

**图表来源**
- [workflow.ts:1-200](file://src/shared/workflow.ts#L1-L200)
- [workflow.ts:201-600](file://src/shared/workflow.ts#L201-L600)
- [model.ts:30-180](file://src/agent-host/workflow/model.ts#L30-L180)

### 3.2 轮次状态

`RoundState` 取值包括 `queued`、`starting`、`working`、`picking`、`reviewing`、`person`、`stuck`、`done`、`stopped`。界面颜色与状态对应：`done` 绿色、`running` 橙色、`needs_you` 琥珀色、`error` 红色，其余灰色。

`stuck.reason` 才是更细的失败原因，`start_failed` 是其中一个值，不是独立的 `RoundState`。当重启发现某活动轮次的执行者为停用接入时，引擎会把轮次置为 `stuck`，并写入 `stuck.reason = 'start_failed'` 与本地化详情。

```mermaid
stateDiagram-v2
    [*] --> queued : "箭头到达或启动"
    queued --> starting : "获得会话额度"
    starting --> working : "步骤会话就绪"
    queued --> person : "人工步骤"
    working --> picking : "报告已接受，等待选人"
    working --> reviewing : "交稿等待人工审核"
    working --> person : "转人工处理"
    reviewing --> done : "审核通过并沿箭头推进"
    reviewing --> working : "打回重做"
    person --> done : "人工完成并推进"
    picking --> done : "选人完成并推进"
    queued --> stuck : "重启时接入已停用"
    starting --> stuck : "重启时接入已停用"
    working --> stuck : "未报告、会话异常或接入已停用"
    picking --> stuck : "未选人、连续被拒或接入已停用"
    stuck --> queued : "重试"
    working --> stopped : "取消或流程终止"
    queued --> stopped : "取消"
    done --> [*]
    stopped --> [*]
```

**图表来源**
- [workflow.ts:300-360](file://src/shared/workflow.ts#L300-L360)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)

**本节源码**
- [workflow.ts:1-200](file://src/shared/workflow.ts#L1-L200)
- [workflow.ts:201-600](file://src/shared/workflow.ts#L201-L600)
- [model.ts:30-446](file://src/agent-host/workflow/model.ts#L30-L446)
- [graph.ts](file://src/agent-host/workflow/graph.ts)

## 4. 架构总览

整体数据流分为三条主链：

1. **编辑链**：画布或文本编辑 → 无损 YAML AST → 实时校验（`WorkflowAstView.problems`）→ 保存契约（`WorkflowSaveParams`）→ 库条目与审批哈希。
2. **执行链**：启动任务 → 验证默认/来源 Agent 是否为当前可用接入 → 引擎解析工作流与首步执行者 → 创建步骤会话 → Agent 通过工具报告/选人 → 引擎校验并沿箭头推进 → 人工审核节点阻塞或放行。
3. **反馈链**：引擎通过事件把任务视图变化、任务移除、需要用户提醒推给客户端；客户端再刷新运行面板、侧栏与卡片。

```mermaid
graph LR
    subgraph "编辑与审批"
        A["画布编辑"] --> B["YAML AST"]
        B --> C["结构与图校验"]
        C --> D["保存/审批<br/>SHA-256 哈希"]
        D --> E["工作流库条目"]
    end

    subgraph "执行"
        E --> F["TaskEngine.start"]
        F --> G{"默认/来源 Agent<br/>通过 isAgentId?"}
        G -->|"否"| H["invalid_params<br/>agent.retiredSelect"]
        G -->|"是"| I["步骤会话<br/>Agent Harness"]
        I --> J["report / pick"]
        J --> K["引擎校验与推进"]
        K --> L{"人工审核?"}
        L -->|"是"| M["等待用户批准"]
        M -->|"批准"| K
        L -->|"否"| N["沿出边到下一节点"]
    end

    subgraph "反馈"
        K --> O["TaskEvents"]
        O --> P["运行面板/侧栏/卡片"]
    end
```

**图表来源**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [engine.ts:868-918](file://src/agent-host/workflow/engine.ts#L868-L918)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [workflow.ts:601-866](file://src/shared/workflow.ts#L601-L866)

**本节源码**
- [engine.ts:616-918](file://src/agent-host/workflow/engine.ts#L616-L918)
- [library.ts](file://src/agent-host/workflow/library.ts)
- [format.ts](file://src/agent-host/workflow/format.ts)

## 5. 画布编辑器与 YAML AST

### 5.1 权威格式是 YAML，画布是它的视图

工作流的权威存储是 `format: 1` 的 YAML 文本。编辑器采用“无损 AST”策略：每一次可视化修改只补丁目标 YAML 节点，而不是把整份文件重新序列化。这样能保留注释、键顺序、`locales`、`when`、`tools`、`role`、并行 `to: [...]`、多结果与每个结果自己的 `limit`，以及跨主机 `host` / `project` 声明。

渲染层的实际结构如下：

- `workflow-editor.tsx` 是无损三视图编排器：**画布 | 分屏 | YAML**。原始 YAML 是唯一真实来源；表单与顶栏读取即时解析视图，仅对重型 DAG 画布做延迟渲染。[workflow-editor.tsx:1-2](file://src/renderer/src/features/workflows/workflow-editor.tsx#L1-L2)
- `editor-dag-canvas.tsx` 是基于 `@xyflow/react` 与 `layoutFlow` 的交互式 DAG 画布，支持并排并行分支、汇合圆点、多出口分支与琥珀色退回轨道。[editor-dag-canvas.tsx:1-4](file://src/renderer/src/features/workflows/editor-dag-canvas.tsx#L1-L4)
- `step-inspector.tsx` 是右侧双 Tab 检查器：**步骤属性**与**流程设置**。步骤属性包含名称、步骤 ID、执行方式与交付物、提示词、出口路由、高级区（模型提示、审阅、工具/角色、跨主机）；流程设置承载简介、适用场景、全局退回上限、来源与多语言保留状态。[step-inspector.tsx:1-5](file://src/renderer/src/features/workflows/step-inspector.tsx#L1-L5)
- `yaml-pane.tsx` 是 CodeMirror 6 的 YAML 源文本面板，提供行号、缩进、搜索与报错点击定位。[yaml-pane.tsx:1-2](file://src/renderer/src/features/workflows/yaml-pane.tsx#L1-L2)
- 工作流列表由库条目驱动，渲染层通过 `stores/workflows.ts` 按主机读取并缓存 `workflows.list` 与 `workflows.settings`。[stores/workflows.ts:1-80](file://src/renderer/src/stores/workflows.ts#L1-L80)

关于“YAML/JSON 视图”：当前编辑器只有画布、分屏与 YAML 三种视图，**YAML 是唯一保存格式**（保存参数明确接收原始 `format: 1` YAML 文本）。JSON 若作为查看或传输表示，并不构成独立的持久化模型。

### 5.2 AST 解析与安全限制

解析器在读取时执行一系列硬性限制：

- 文件字节数不得超过 256 KB；
- 使用 `yaml` 的 `parseDocument`，关闭自定义标签、开启唯一键与字符串键、静默日志；
- **禁止 YAML 别名（alias）**，避免别名环与难以审计的引用；
- 根节点必须是映射（mapping）；
- 语法错误以首条错误/警告返回给调用方。

返回给编辑器的检查结果分为两种：

- `WorkflowAstView`：格式化元信息、语言包数量、是否含注释、步骤列表、用于 DAG 布局的“尽力而为”`workflow` 快照，以及实时 `problems`；
- `WorkflowAstInspection`：`view` 或 `syntaxError` 二选一。

即使草稿存在悬空引用，`WorkflowAstView.workflow` 仍尽量给出可布局的快照，避免画布在编辑中途完全失去结构；真正的“可运行”判断仍由宿主 `format.ts` 与库审批决定。

### 5.3 步骤 ID 的实时校验

编辑步骤 ID 时会调用 `validateStepIdCandidate`，返回四类错误之一：`empty`、`length`、`format`、`duplicate`。这能防止逐字符改写时破坏全表引用。结果名与工具名也各有长度和字符集限制。

### 5.4 默认模板

编辑器提供一份默认 YAML 模板（`defaultWorkflowYaml`），其结构直接体现了推荐用法：

- `plan`：人工交稿类型（`hand_in: document`），开启 `you_review: true`，完成后去 `implement`；
- `implement`：普通实现步骤，完成后去 `review`；
- `review`：结果类型（`hand_in: outcome`），声明 `review_of: [implement]`，`Done` 结束任务，`Needs changes` 指回 `implement` 形成受控回边。

这份模板同时是“Agent 步骤 + 人工审核 + 跨审查 + 回边重做”的最小完整示例。

### 5.5 编辑到保存的流程

```mermaid
flowchart TD
    Start(["打开编辑器"]) --> Load["读取 YAML 文本"]
    Load --> Parse{"语法可解析?"}
    Parse -->|"否"| Syntax["返回 syntaxError"]
    Parse -->|"是"| View["生成 AST 视图与 problems"]
    View --> Edit{"用户修改?"}
    Edit -->|"画布/检查器"| Patch["仅补丁目标 AST 节点"]
    Edit -->|"文本"| Replace["替换文本并重新解析"]
    Patch --> Revalidate["重新校验结构/图"]
    Replace --> Revalidate
    Revalidate --> Valid{"problems 为空?"}
    Valid -->|"否"| Show["标出 at 路径与原因"]
    Valid -->|"是"| Save["保存为库条目"]
    Save --> Approve{"立即批准?"}
    Approve -->|"是"| Approved["记录 SHA-256 审批"]
    Approve -->|"否"| Pending["保持 pending/changed"]
    Approved --> End(["可启动任务"])
    Pending --> End
    Show --> End
    Syntax --> End
```

**图表来源**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow.ts:201-330](file://src/shared/workflow.ts#L201-L330)

**本节源码**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow.ts:201-330](file://src/shared/workflow.ts#L201-L330)
- [workflow-editor.tsx:1-100](file://src/renderer/src/features/workflows/workflow-editor.tsx#L1-L100)
- [editor-dag-canvas.tsx:1-60](file://src/renderer/src/features/workflows/editor-dag-canvas.tsx#L1-L60)
- [step-inspector.tsx:1-80](file://src/renderer/src/features/workflows/step-inspector.tsx#L1-L80)
- [yaml-pane.tsx:1-60](file://src/renderer/src/features/workflows/yaml-pane.tsx#L1-L60)

## 6. 执行引擎

### 6.1 引擎的职责边界

`TaskEngine` 的注释与实现都强调一个原则：**只有引擎能移动任务**。步骤 Agent 通过 Kettu 工具上报，引擎只检查“该有的东西在不在”，从不评判内容质量；它只沿工作流声明的箭头走，不跳步。谁来做某个步骤由用户 Pin 或上一个 Agent 挑选，引擎只验证这个选择是否成立。

引擎依赖一组最小接口，便于测试与替换：

- `TaskSessions`：创建步骤会话、发送消息（可排队、可唤醒可中断等待）、取消、撤回待答请求、删除、判断是否存在、判断是否走结构化报告；
- `TaskDocuments`：检查某会话是否在某个时间点之后写入了文档版本、读取未关闭评论、把跨主机报告落盘为本机文档；
- `TaskRemoteBridge`：本机 ID/名称、跨主机调用、事件需要开关、超时覆盖。

### 6.2 启动任务

`start()` 的关键步骤如下：[engine.ts:868-918](file://src/agent-host/workflow/engine.ts#L868-L918)

1. 解析工作流：来自库条目，或调用方已在卡片上批准的 `ResolvedWorkflow`；
2. 解析项目路径，取第一个步骤作为起点；
3. 计算首步的目标主机：任务 Pin 优先于工作流 Pin，再优先于步骤声明；本地别名或本机名称视为本机；
4. 解析任务级 `stepModel` 与默认步骤策略：`stepModel.mode = 'auto'` 时覆盖为 Auto；否则使用宿主默认 `WorkflowDefaultStepAgent`（默认 `session`）；
5. 解析 `origin`：从会话启动时取该会话的 Agent 与选项；从新建会话页主动发起且未切 Auto 时，取托盘所选 Agent/自定义模型/Effort；
6. **停用接入校验**：如果 `defaultStepAgent.mode === 'pinned'` 且其 `agentId` 不被 `isAgentId` 接受，或者 `defaultStepAgent.mode === 'session'` 且 `origin.agentId` 不被 `isAgentId` 接受，则抛出 `invalidParams(t('agent.retiredSelect', { agent }))`。这会形成 `HostError`，RPC 错误码为 `invalid_params`；[errors.ts:22-24](file://src/agent-host/errors.ts#L22-L24)
7. 捕获任务级权限意图：显式 `permissionMode`、Codex 计划模式映射为询问、或继承发起会话的有效模式；
8. 解析首步执行者：显式 Pin/角色 > 任务级锁定策略 > 宿主默认策略（`auto`/`session`/`pinned`）；
9. 若需要 Auto 选人，则从“未禁用、未缺失、Harness 可运行步骤、允许 Auto、当前无阻塞”的池中选择，优先无 API Key 的订阅型 Agent；
10. 若存在跨主机步骤，刷新目标主机；
11. 生成 `TaskRecord`：锁定工作流快照与哈希、记录 `origin`、Pin、权限策略、`stepModel`、`ignorePlanLimits`、主通道；
12. 在串行锁内 `activate` 首步、`advance`、持久化、`pump` 调度。

停用接入校验发生在捕获权限意图之前，也在创建 `TaskRecord`、`activate` 与 `pump` 之前。因此失败时不会留下“半启动”的任务，也不会创建步骤会话。`agent.retiredSelect` 的中文文案为：

> `{{agent}} 接入已停用，请选择受支持的接入后继续。`
> [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)

### 6.3 等待、汇合与推进

- `activate()` 把被箭头到达的步骤放入 `waiting`，记录到达通道；同一通道重复到达不会重复添加。
- `joinReady()` 用 `forwardReach()` 判断：只要还有活跃轮次或等待步骤能够通过前向边到达该节点，就说明分支尚未全部汇合，节点继续等待。前向边只指向更晚步骤，因此该推导不会成环；回边被视为“重做”，不参与前向可达。
- 汇合后的并行分支位于不同通道（lane），每个通道可有自己的 worktree；结束时若需要合并，冲突会以 `end_merge` 的形式交给人处理。
- 并发上限：单任务最多 3 个步骤会话同时工作；宿主级同时工作步骤数由 `WORKING_STEP_LIMITS`（1–12）控制，默认 6。

### 6.4 报告与选人

步骤 Agent 的“完成”不是结束会话就自动成立，而是通过报告/选人工具提交，引擎逐项检查：

- 报告检查包括：步骤仍开放、问题已答、结果名有效、备注、文档、交付物、已提交、已合并、选人；
- 选人检查包括：步骤有效、Agent 有效、被允许、模型、思考层级、工具、限额、审查约束；
- 检查结果以 `CheckLine` 列表返回，最后一行 `CheckNext` 告诉调用方接下来是进入审核、开始选人、启动后续步骤、等待其他分支、转人工、结束、重试还是卡住。

连续 3 次选人被拒（`MAX_PICK_REFUSALS`）后，任务进入等待用户处理的状态，而不是无限循环。

报告调用有默认 30 秒超时（`DEFAULT_REPORT_TIMEOUT_MS`），可被取消；超时/取消会产生 `ReportAbortError`，错误码为 `timeout` 或 `cancelled`。引擎会持有在途报告的取消句柄，关闭时统一中止，避免“迟到的提交”推进状态机。

### 6.5 持久化与恢复

任务记录存放在线程数据库中（`model.ts` 明确其为 Agent Host 在 thread database 中保存的记录），引擎在内存中维持 `tasks`、按会话索引的 `bySession`、按“主机:会话”索引的 `byRemoteSession`。读取记录时会校验字段形状，并容忍旧版本缺失的可选字段。

读取阶段使用 stored 身份校验：`first.agentId`、`pins`、`origin`、`stepModel`、`RoundRecord.by`、预选 `ahead` 与阻塞原因中的 `agentId` 都允许已停用接入。因此，历史任务不会因为接入停用而整条记录被丢弃或读不出来。[model.ts:420-446](file://src/agent-host/workflow/model.ts#L420-L446)

`load()` 的恢复逻辑按以下顺序处理处于 `running` 的任务：[engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)

1. 未答的权限/问题卡片存在于内存，重启后清空 `asking`；
2. **停用接入检查**：若 `round.by` 存在、`round.hostId` 为空、`!isAgentId(round.by.agentId)`，且状态为 `starting`、`working`、`picking` 或 `queued`，引擎调用 `stick(round, 'start_failed', t('agent.retiredSelect', { agent: round.by.agentId }))`，保存任务并 `continue`。该轮次直接成为 `stuck`，`stuck.reason = 'start_failed'`，**不会**再尝试创建会话、重新排队或发送续跑提示；
3. 处于 `starting` 的轮次回到 `queued`，重新创建会话；
4. 处于 `working`/`picking` 且未被套餐限额挂起的轮次，若会话仍在则发送续跑提示；若会话 ID 丢失则标记为 `start_failed`；带 `hostId` 的跨主机轮次延迟到启动后异步对账；
5. 交互式步骤若重启前已在等待用户自由回复，则保持等待，绝不误发催促；
6. 之后统一 `pump()` 调度。

停用接入检查排在第 2 步，位于 `starting → queued` 和第 4 步续跑之前，因此命中后不会被后续分支重新启动。`hostId` 非空的跨主机轮次不参与该检查，由跨主机对账路径处理。

```mermaid
sequenceDiagram
    participant UI as "渲染层"
    participant H as "Agent Host"
    participant E as "TaskEngine"
    participant L as "工作流库"
    participant S as "步骤会话"

    UI->>H: 启动任务(TaskStart)
    H->>E: start(params)
    E->>L: resolve(workflowId) / pins()
    L-->>E: 工作流快照、来源、哈希、Pin
    E->>E: 解析默认步骤策略与 origin
    alt 默认 pinned 或 session origin 为停用接入
        E-->>UI: invalid_params + agent.retiredSelect
    else 通过 isAgentId
        E->>E: 解析首步执行者与权限策略
        E->>S: createStep(...)
        S-->>E: 会话摘要
        E-->>UI: TaskView(初始)
        S->>E: report_step(outcome, note, document, deliverables)
        E->>E: 校验报告/完成报告
        alt 需要人工审核
            E-->>UI: 事件: needs-you(review)
            UI->>E: review(...)
        else 需要选人
            E->>E: checkPick + 选择下一个执行者
        end
        E->>E: 沿出边 activate 后续步骤
        E-->>UI: 事件: changed(TaskView)
    end
```

**图表来源**
- [engine.ts:616-918](file://src/agent-host/workflow/engine.ts#L616-L918)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [picks.ts](file://src/agent-host/workflow/picks.ts)
- [prompts.ts](file://src/agent-host/workflow/prompts.ts)
- [library.ts](file://src/agent-host/workflow/library.ts)

### 6.6 暴露给 Agent 的创建与修改能力

`tools.ts` 把工作流能力做成 Agent 可调用的工具，并在 `suggestions.ts` 中转换成会话内卡片。工具名常量集中定义在 [tools.ts:41-47](file://src/agent-host/workflow/tools.ts#L41-L47)：

- `list_workflows`：列出可用工作流；
- `suggest_workflow`：建议用某个工作流启动任务；
- `create_workflow`：写出为一个需求定制的工作流，并以“保存”为用途的建议卡片呈现；
- 步骤报告工具与选人工具（`REPORT_TOOL`、`PICK_TOOL`）：只发给步骤会话，用于提交报告与选择后续执行者。

建议卡片的来源有三类：库条目、市场条目、会话内草稿。卡片的“开始”流程按顺序执行：连接需要登录的工具、把市场工作流加入库、安装缺少的 MCP/Skill、最后批准卡片所画的工作流并启动任务。`WorkflowSuggestion.answer` 记录等待、启动中、失败、已启动、已拒绝、已保存、未保存等状态。

**本节源码**
- [engine.ts:616-918](file://src/agent-host/workflow/engine.ts#L616-L918)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [tools.ts:1-120](file://src/agent-host/workflow/tools.ts#L1-L120)
- [views.ts:1-100](file://src/agent-host/workflow/views.ts#L1-L100)
- [suggestions.ts](file://src/agent-host/workflow/suggestions.ts)
- [completion-report.ts](file://src/agent-host/workflow/completion-report.ts)
- [host-agents.ts](file://src/agent-host/workflow/host-agents.ts)

## 7. 人工审核与审批管线

### 7.1 两层“审批”

工作流有两条不同但相互衔接的审批线：

1. **工作流内容审批（库级）**：`WorkflowApproval` 只有 `approved`、`pending`、`changed` 三种。审批以文件 SHA-256 哈希命名版本，`ApprovedWorkflow` 保存批准时的 YAML 文本、解析结果与时间。文件在批准后发生变化会变成 `changed`。只有“启用、可解析、无问题、已批准”的工作流才可用于新任务（旧宿主遗留的 `official` 也视为可用）。
2. **步骤人工审核（运行级）**：`youReview` 或 `by: you` 构成“审核门”。Agent 交稿后，轮次进入 `reviewing` 或 `person`，任务列表把它计入 `needs`（需要用户），侧栏显示琥珀色提醒；在用户批准之前，该步骤的出边不会被跟随，因此下游节点保持等待。

这两层管线共享同一套“先批准、再推进”的语义：卡片上的“开始”项会在启动任务前批准卡片所画的工作流；步骤审核则批准具体交付内容。

### 7.2 阻塞如何发生

- `RoundState.reviewing`：交稿已收到，等待人审；`RoundView.document` 指向文档版本，`sentBack` 保存打回信息与未关闭评论。
- `RoundState.person`：人工步骤本身在等人完成，不创建 Agent 会话。
- `TaskNeed.kind`：`review`、`person`、`asking`（会话在问权限/问题/计划）、`blocked`、`stuck`、`end_merge`。侧栏与运行面板据此聚合“需要你”的数量与种类。
- `joinReady()` 保证下游汇合节点不会在审核分支尚未完成时提前启动；审核门实质上是一个未完成的活跃轮次，因此会阻塞所有经由前向边可达的后续节点。

### 7.3 打回与跨审查

- 审核打回使用 `SentBack`：记录发送者、结果名（审核打回为 `null`）、备注、未关闭评论、由 Agent 还是人发起、当前次数与上限。文档的未关闭评论会一并交给被审步骤的 Agent。
- `reviewOf` 声明该步骤审查哪些步骤。引擎会尽量避免审查者与被审者使用同一 Agent 与同一模型：先找不同 Agent，再找同一 Agent 的不同模型；若本机只有一个可用模型，则放行并在原因中说明。这由 `applyCrossReviewAvoidance()` 实现。
- 回边次数由工作流级 `sendBackLimit` 或结果级 `limit` 控制；审核打回单独使用 `步骤#review` 计数键。

```mermaid
flowchart TD
    Work["Agent 交稿 report_step"] --> Check{"报告检查通过?"}
    Check -->|"否"| Refuse["返回 CheckNext=retry/stop/stuck"]
    Check -->|"是"| Gate{"该步 youReview 或 by=you?"}
    Gate -->|"否"| Advance["沿出边推进"]
    Gate -->|"是"| Need["进入 reviewing/person<br/>发布 needs-you"]
    Need --> Human{"用户决定"}
    Human -->|"批准"| Advance
    Human -->|"打回"| Back["生成 SentBack<br/>携带评论与次数"]
    Back --> Count{"超过回边上限?"}
    Count -->|"否"| Redo["重做同一轮次"]
    Count -->|"是"| Stuck["stuck: send_back_limit"]
    Stuck --> Retry["用户 Retry 或扩展上限"]
    Retry --> Redo
```

**图表来源**
- [workflow.ts:201-600](file://src/shared/workflow.ts#L201-L600)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [graph.ts](file://src/agent-host/workflow/graph.ts)

### 7.4 版本变更时的安全差异与 Pin 保留

`diffWorkflows(prev, next, pins)` 在“已批准快照”和“候选修订”之间计算结构化差异：

- 元信息变化：名称、描述、`when`、回边上限；
- 步骤新增、删除、修改，修改项细到名称、提示词、执行者、交稿类型、审核开关、交互开关、结果、工具、角色、主机、项目、审查范围、提示；
- 工具变化：新增/移除的 MCP 与 Skills；
- 风险标记：`new_tools`、`review_gate_removed`、`remote_host_changed`、`prompt_changed`；
- Pin 保留情况：仍为 Agent 步骤的 Pin 保留，步骤被删除或改为人工的 Pin 丢弃。

工作流库读取旧 Pin 时使用 stored 模式：`parseWorkflowsFile` 对每个 `pick` 调用 `isStepPick(pick, true)`，因此即使 Pin 指向已停用的接入，也不会在重新加载 `state/workflows.json` 时被静默删除。[library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)

这是一项历史数据保护：Pin 文件仍完整保留，便于审计与展示；但它不放宽新任务的执行条件。新建任务时，默认 pinned Agent 与 session origin 仍要通过 `isAgentId`；被解析为步骤执行者时也要经过既有的启动/选人可用性检查。若希望继续运行，应把 Pin 改为受支持的 Agent，而不是删除库文件。

这使“升级工作流”不只是一个文本 diff，而是一次可审计的安全审查：新增工具、移除审核门、改变目标主机、改变提示词都会被显式标出。

**本节源码**
- [workflow.ts:180-330](file://src/shared/workflow.ts#L180-L330)
- [workflow-diff.ts](file://src/agent-host/workflow/workflow-diff.ts)
- [library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)
- [picks.ts](file://src/agent-host/workflow/picks.ts)

## 8. 失败、重试与断点

### 8.1 卡住的原因

`StuckReason` 是排障的第一入口：

| 原因 | 含义 | 典型处理 |
| --- | --- | --- |
| `send_back_limit` | 回边已达到允许次数 | Retry 以增加额外次数，或扩展上限 |
| `no_report` | 会话结束但没有报告，且已提醒一次 | 在步骤会话中继续对话或 Retry |
| `no_pick` | 会话结束但没有完成选人 | 重新选人或由用户 Pin |
| `picks_refused` | 连续 3 次选人不成立 | 检查可用 Agent/模型/工具/限额 |
| `session_gone` | 步骤会话被删除 | Retry 重建会话 |
| `start_failed` | 会话无法启动（含重启前未落盘、跨主机桥不可用、或重启时发现执行者为停用接入） | 检查 Harness/Agent/目标主机，改选受支持接入后 Retry |
| `merge_failed` | 结束合并冲突或失败 | 由人解决冲突后继续 |

当 `start_failed` 来自停用接入时，`stuck.detail` 为 `agent.retiredSelect` 的本地化文本；此时任务记录仍在，历史仍可查看，但引擎不会自动尝试启动该轮次。

### 8.2 重试与恢复操作

引擎提供多种“人工纠偏”动作，均返回最新 `TaskView`：

- `retry(taskId, stepId, note)`：把步骤重新排队，记录 `retryNote`，并通过任务级 `extra` 计数允许越过回边上限；
- `extendSendBackLimit(taskId, stepId)`：只扩展该步骤的回边额度；
- `reopenRound(taskId, roundId, note)`：重新打开已停止的轮次，让用户补充要求；
- `clearAsking(taskId, roundId)`：清除遗留的待答状态，防止界面一直显示“正在询问”；
- `runLocal(taskId, stepId)`：把原本跨主机/不可用的步骤改为本机执行；
- `pinStep(taskId, stepId, pick | null)`：为步骤固定执行者，或清除固定；
- `answer(...)`：回答权限、问题或计划请求；
- `note(taskId, text)`：追加任务备注，供后续步骤参考；
- `cancel(taskId)`：取消任务并停止其会话。

若某轮次因停用接入被置为 `start_failed`，用户应先通过 `pinStep` 或宿主默认策略选择一个受支持的 Agent，再调用 `retry`。直接 Retry 而仍保留停用接入，会再次落回 `start_failed`。

### 8.3 断点语义

“断点”在本实现中不是保存任意指令指针，而是**每一步状态变更后持久化 + 启动时按状态恢复**：

- `starting` 被视为未完成启动，重启后回到 `queued`；
- `working`/`picking` 会收到续跑提示（普通或结构化报告模式）；
- 被套餐限额挂起的轮次记录 `limited`，等额度恢复或用户重试；
- 交互式步骤的 `awaitingUser` 在重启后保持，不会被误催；
- 跨主机轮次在启动后异步对账，避免把仍在目标主机上运行的步骤误判为失败；
- 因重启被标记为卡住的跨主机轮次会在重连后自动恢复。

停用接入的恢复是一条例外于“自动续跑”的规则：

1. 恢复先清空 `asking`；
2. 若活动轮次的 `round.by` 指向停用接入、没有 `hostId`，且状态为 `queued`/`starting`/`working`/`picking`，立即置为 `stuck` + `start_failed`，并跳过该轮次；
3. 之后的 `starting → queued`、会话续跑、交互式等待等逻辑都不会再处理该轮次；
4. 用户显式 Retry 并更换执行者后，才会重新进入调度。

因此，这一行为不是“丢失运行记录”，而是把不可执行的活跃轮次转成可人工纠正的卡住状态。已完成的历史任务与历史轮次不受影响，因为读取阶段使用 stored 身份校验。

另外，引擎维护 `resumedFromStuck`：被用户消息重新唤醒、但本轮没有推进状态的轮次，会回到原先的卡住状态，而不是停留在“工作但无进展”。

**本节源码**
- [workflow.ts:300-430](file://src/shared/workflow.ts#L300-L430)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [prompts.ts](file://src/agent-host/workflow/prompts.ts)
- [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)

## 9. 通信接口与事件

### 9.1 保存与校验

- `WorkflowSaveParams`：`workflowId?`（覆盖已有条目）、`text`（原始 YAML）、`approve?`（解析无格式错误时立即批准）；
- `WorkflowSaveResult`：最新库条目、保存后的文本、问题列表；
- `WorkflowAddSource`：从 URL 或本地文件加入；
- `WorkflowAstInspection`：编辑器实时检查结果（视图或语法错误）；
- `WorkflowProblem`：`at` 为类似 `steps[2].outcomes[0].to` 的路径，`message` 为原因。

### 9.2 运行、审核与取消

`TaskEngine` 对客户端暴露的方法构成运行接口：

| 方法 | 作用 |
| --- | --- |
| `list()` / `get(taskId)` | 任务摘要列表 / 单个任务完整视图 |
| `start(params, from?, resolved?)` | 启动任务；默认 pinned Agent 或 session origin 为停用接入时抛 `invalid_params` |
| `report(...)` | 步骤 Agent 提交完成报告 |
| `pick(sessionId, picks)` | 步骤 Agent 选人 |
| `review(...)` | 人工审核批准/打回 |
| `answer(...)` | 回答会话中的权限/问题/计划 |
| `retry(...)` / `extendSendBackLimit(...)` | 重试 / 扩展回边额度 |
| `cancel(taskId)` / `delete(taskId)` | 取消 / 删除任务 |
| `note(...)` / `pinStep(...)` | 追加备注 / 固定执行者 |
| `runLocal(...)` / `reopenRound(...)` / `clearAsking(...)` | 改本机执行 / 重开轮次 / 清理询问 |
| `ignorePlanLimits(...)` | 跳过本地套餐限额预检 |
| `pastRuns(workflowId)` | 运行次数与中位耗时 |
| `toolsOf(ref)` / `refOf(sessionId)` | 步骤工具 / 会话所属任务引用 |

`start` 的停用接入错误使用 `invalidParams` 构造，`invalidParams(message)` 返回 `new HostError('invalid_params', message)`；消息取自 `agent.retiredSelect`，并带上导致失败的 `agent` 值。[errors.ts:22-24](file://src/agent-host/errors.ts#L22-L24)

### 9.3 事件订阅

引擎通过 `TaskEvents` 向外广播三类事件：

- `changed(view: TaskView)`：任务状态或视图变化；
- `removed(taskId)`：任务被删除；
- `attention(task, 'needs-you' | 'ended')`：需要用户或任务结束的提醒。

跨主机场景另有 `HostBridgeEvent`，由跨主机桥接转发轮次状态；引擎在需要时通过 `onEventsNeeded(boolean)` 开关订阅，避免无跨主机任务时持续占用通道。发送给步骤会话的消息有四种投递结果：`sent`、`steered`、`queued`、`dropped`，并可携带“投递成功/被丢弃”的回调；对于阻塞在可中断等待（如计时器）的轮次，可以请求唤醒。

```mermaid
sequenceDiagram
    participant C as "客户端"
    participant E as "TaskEngine"
    participant S as "步骤会话"
    participant D as "文档服务"

    C->>E: start(TaskStart)
    alt 停用接入
        E-->>C: invalid_params(agent.retiredSelect)
    else 校验通过
        E-->>C: TaskView
        S->>E: report(document, outcome, deliverables)
        E->>D: written(artifactId, sessionId, since)
        D-->>E: ok / not_found / not_document / not_written
        E-->>C: changed(TaskView)
        C->>E: review(approve)
        E->>S: 发送后续步骤/打回消息
        E-->>C: attention(needs-you / ended)
        C->>E: cancel(taskId)
        E->>S: cancel(sessionId)
        E-->>C: changed(TaskView)
    end
```

**图表来源**
- [engine.ts:868-918](file://src/agent-host/workflow/engine.ts#L868-L918)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [workflow.ts:330-430](file://src/shared/workflow.ts#L330-L430)
- [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)

**本节源码**
- [workflow.ts:330-430](file://src/shared/workflow.ts#L330-L430)
- [engine.ts](file://src/agent-host/workflow/engine.ts)
- [views.ts:1-100](file://src/agent-host/workflow/views.ts#L1-L100)
- [errors.ts:22-24](file://src/agent-host/errors.ts#L22-L24)

## 10. 安全边界

### 10.1 权限模式是任务级，不是节点级

这是实现与直觉最容易冲突的地方，必须以代码为准：

- `TaskStart.permissionMode` 可取显式模式或 `'inherit'`；
- 引擎在启动时解析出 `TaskPermissionPolicy`，并写入任务记录；
- 每个步骤会话在创建时接收同一份已解析策略（`TaskStepCreate.permission`）；
- Codex 的协作“计划”模式会被映射为询问模式；
- 发起会话启动的任务默认继承该会话的有效权限模式；新建会话启动的任务使用选项中的模式或默认值。

因此，“节点权限模式”在现有实现中应理解为**任务级权限策略在所有节点上生效**。真正的节点级控制是：执行者 Pin（Agent/模型/思考层级）、角色（`role`）、目标主机/项目（`host`/`project`）、声明的工具集合（`tools`）以及审查约束（`reviewOf`）。

### 10.2 命令执行边界

- 工作流 YAML **不包含可执行命令**。`prompt` 是给 Agent 的指令，不是 shell 脚本；实际的命令执行发生在各 Harness 的会话中，受任务权限策略约束。
- Agent 工具只暴露工作流查看、建议、创建、报告与选人等能力；工作流不能借助 YAML 直接调用任意工具。
- 步骤工具必须在文件中声明，且名称要在宿主上真实存在；缺失的工具会让步骤以 `blocked: tools` 停在等待状态，而不是静默降级。
- 跨主机执行要求目标主机已配对、在线且能找到项目路径；否则出现 `host_offline` 或 `host_unknown` 阻塞。
- 每个步骤在独立会话中运行，并落在任务主通道或并行通道的 worktree 中；这构成文件系统层面的工作边界。
- YAML 禁止别名、限制 256 KB、限制步骤/结果/工具数量；语言包查表使用自有属性检查，避免 `constructor` 之类的键污染原型。

### 10.3 审批即安全门

- 只有 `approved`（或旧版 `official`）且无问题、已启用的工作流可启动任务；
- 文件哈希与“上次批准内容”绑定，未批准的变化显示为 `changed`；
- 版本差异会显式标记“新增工具”“移除审核门”“改变目标主机”“修改提示词”，这些正是安全敏感变更；
- 建议卡片的“开始”会先批准卡片所画的精确版本，再启动任务，避免“显示的”和“运行的”不一致。

### 10.4 停用接入的生命周期

停用接入通过四条规则同时满足“历史可审计”与“新任务不执行”：

1. **新任务拒绝**：启动时默认 pinned Agent 或 session origin 未通过 `isAgentId`，直接抛 `invalid_params` + `agent.retiredSelect`，不会创建任务记录或步骤会话；
2. **重启不启动**：`load()` 发现活动轮次的 `round.by` 为停用接入、无 `hostId` 且状态为 `queued`/`starting`/`working`/`picking` 时，置为 `stuck` + `start_failed`，不尝试启动；
3. **历史可读**：任务记录、轮次、Pin、origin、stepModel 与预选使用 stored 身份校验，历史任务仍能载入；
4. **库 Pin 保留**：工作流库读取 Pin 使用 `isStepPick(pick, true)`，避免因接入停用而丢失历史 Pin。

这套规则也解释了为什么“旧 Pin 还在”和“任务无法启动”可以同时成立：Pin 是历史数据，启动是新的执行决策。

**本节源码**
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)
- [engine.ts:868-918](file://src/agent-host/workflow/engine.ts#L868-L918)
- [library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)
- [workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)

## 11. 排障指南

### 11.1 图校验失败

按以下顺序定位：

1. **语法层**：`syntaxError` 是否给出首条错误？文件是否超过 256 KB？根是否为映射？是否使用了 YAML 别名？
2. **格式层**：`WorkflowProblem.at` 给出精确路径（如 `steps[2].outcomes[0].to`）。常见原因：步骤 ID 不符合正则或重复、结果名超长、工具名非法、步骤/结果/工具数量超限、`to` 指向不存在的步骤、首个步骤不存在。
3. **可用性层**：即使无问题，`approval` 不是 `approved`、`enabled` 为 `false` 或 `workflow` 为 `null` 都不能启动；`usableWorkflow()` 是对应的判定函数。
4. **回边层**：回边目标必须是自身或更早步骤；次数超过 `sendBackLimit`/结果级 `limit` 会被视为 `send_back_limit` 卡住，而不是校验错误。

编辑器的 `workflow` 快照是“尽量可布局”的，因此能画出图不代表能运行；以 `problems` 与宿主 `format.ts` 为准。

### 11.2 节点卡住

先看 `RoundView.stuck.reason` 与 `TaskNeed`，再决定动作：

- `no_report`/`no_pick`：通常只是会话结束未调用工具；进入步骤会话继续，或 Retry；引擎已提醒过一次。
- `picks_refused`：检查候选 Agent 是否禁用/缺失、模型是否不可用、思考层级是否不被支持、工具是否缺失、套餐限额是否耗尽。
- `send_back_limit`：Retry（增加额外次数）或扩展上限；同时确认打回理由是否真的能通过上一轮解决。
- `session_gone`/`start_failed`：Retry 重建会话；跨主机场景检查主机在线与项目路径。若 `start_failed` 的详情是 `agent.retiredSelect`，说明执行者是停用接入，必须先改选受支持的 Agent。
- `merge_failed`：属于结束合并阶段，需要人工解决冲突后再继续。

### 11.3 变量传递为空

工作流没有通用变量表，因此“为空”要按数据载体分别排查：

| 载体 | 可能为空的原因 | 排查点 |
| --- | --- | --- |
| 结果名（选路） | 上游报告的结果名与当前步骤声明的结果不一致，或箭头目标悬空 | `outcomeOf()` 会去空格并忽略大小写匹配；检查 `outcomes[].name` 与 `to` |
| 文档 | 上游未在该时间点之后写入文档版本 | `TaskDocuments.written()` 返回 `not_found`/`not_document`/`not_written` |
| 备注 | 上游没有提交 note，或任务备注达到 50 条上限 | `sentBack.note`、`TaskNote[]` |
| 交付物 | 步骤未声明或未上交，或数量超过 10 条 | `StepDeliverable[]`、长度限制 |
| 工具 | 声明的 MCP/Skill 未安装/未启用 | `BlockedReason.kind = 'tools'` 的 `missing` |
| 下游启动 | 汇合分支尚未全部到达 | `joinReady()` 与 `forwardReach()` |
| 跨主机产物 | 跨主机报告未落盘为本机文档 | `TaskDocuments.createFromRemote()` |

### 11.4 运行记录缺失

- 运行历史由任务记录推导；`pastRuns()` 只统计 `status = 'done'` 且 `endedAt` 非空的任务，因此取消（`cancelled`）、丢弃（`dropped`）不会进入耗时统计。[engine.ts:842-852](file://src/agent-host/workflow/engine.ts#L842-L852)
- 若任务刚重启：`starting` 会回到队列，`working`/`picking` 会续跑；此时“看不到进展”可能是一轮尚未完成，而不是记录丢失。
- 若任务被删除，记录随删除消失；`draftIds()`/`writtenDraft()` 只保留 Agent 草稿任务对应的 ID。
- 若某个轮次在重启前尚未落盘会话，它会被标记为 `start_failed`，需要在界面中显式 Retry，而不是自动恢复。
- 若任务记录中的 Agent 已停用，记录本身仍会载入，因为读取使用 `isStoredAgentId`；只有“仍处于活动状态且需要重启”的轮次会被置为 `start_failed`。已完成的任务不会被改写。
- 运行面板与侧栏读取的是 `TaskView`/`TaskSummary`，由 `views.ts` 从 `TaskRecord`/`RoundRecord` 投影；`needsOf()` 决定“需要你”的种类。

### 11.5 接入已停用（`agent.retiredSelect`）

这是与历史数据最容易被误判的一类问题：

| 现象 | 触发位置 | 原因 | 处理 |
| --- | --- | --- | --- |
| 启动任务立即失败，RPC 返回 `invalid_params` | `TaskEngine.start` | 宿主默认步骤策略为 `pinned` 且 `agentId` 已停用；或 `session` 模式的 `origin.agentId` 已停用 | 在托盘/默认策略/Pin 中改选受支持的 Agent，或从使用受支持 Agent 的会话重新发起 |
| 重启后任务显示卡住，`stuck.reason = start_failed` | `TaskEngine.load` | 活动轮次的 `round.by` 指向停用接入，且没有 `hostId`，状态为 `queued`/`starting`/`working`/`picking` | 用 `pinStep` 改选受支持 Agent 后 `retry` |
| 工作流库中仍有旧 Pin，但任务不能用它执行 | `parseWorkflowsFile` | 库 Pin 以 stored 模式保留，避免历史文件丢数据 | 更新 Pin；不要通过删除 `state/workflows.json` 来“修复” |
| 历史任务仍能看到，但无法继续某一步 | `taskRecordOf` / `isRound` | 读取使用 stored 模式，历史可载入 | 查看记录可以，继续执行需换用受支持 Agent |

错误文案为“`{{agent}} 接入已停用，请选择受支持的接入后继续。`”。这里的“接入”是宿主对 Harness/Agent 集成的称呼，不是工作流步骤本身。若同一个工作流中其他步骤仍使用受支持 Agent，无需重建整个工作流；先修正默认策略或该步骤的 Pin，再重试即可。

**本节源码**
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [workflow.ts:90-130](file://src/shared/workflow.ts#L90-L130)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)
- [engine.ts:842-852](file://src/agent-host/workflow/engine.ts#L842-L852)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)
- [views.ts:1-100](file://src/agent-host/workflow/views.ts#L1-L100)
- [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)

## 12. 性能与容量

- **串行化变更**：引擎用一条 Promise 链作为非重入串行锁，所有状态变更依次执行；支持超时与取消感知的排队，避免迟到的提交推进状态机。
- **两级并发控制**：单任务最多 3 个步骤会话并发，宿主级最多 1–12 个（默认 6），防止一个任务占满所有空闲会话。
- **跨主机延迟启动**：跨主机目标发现与对账在启动后异步进行，启动阶段不等待跨主机 IPC；目标列表有缓存与超时覆盖。
- **报告超时**：默认 30 秒，超时即中止，避免某个 Agent 卡住整个推进链。
- **容量硬上限**：256 KB 文件、30 步、8 结果/步、20 工具/步、20 次回边上限、50 条任务备注、10 个交付物/步、20,000 字符步骤提示、2,000 字符描述、120 字符标题。
- **统计成本**：`pastRuns()` 在内存任务集合上过滤并排序，适合常规规模；运行历史越长，排序成本线性增长。
- **编辑器成本**：无损 AST 只补丁目标节点，避免整文件重排；但每次修改仍会重新解析与校验，超大文件会接近 256 KB 上限。
- **身份校验成本**：stored/active 校验都是字符串与正则判断，读取历史任务时不会因停用接入额外扫描或重建数据。

**本节源码**
- [engine.ts:842-852](file://src/agent-host/workflow/engine.ts#L842-L852)
- [workflow.ts:1-90](file://src/shared/workflow.ts#L1-L90)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)

## 13. 结语

Kettu 的工作流不是“任意脚本编排器”，而是一套**受审批约束、带人工审核门、以 Agent 会话为执行单元**的流程系统：

- 编排层用无损 YAML AST 保证可审计、可回写；
- 执行层用单一引擎状态机保证“只沿声明的边走、只检查交付是否存在”；
- 审批层用哈希绑定内容，用安全差异暴露工具、审核门、主机与提示词变化；
- 运行层用轮次、等待、卡住、重试与断点恢复，把长流程变成可观察、可纠偏的任务；
- 接入生命周期把“历史可读”和“新任务可执行”分开：读取用 `isStoredAgentId`，新建用 `isAgentId`，避免了因停用接入而丢失历史，也避免了重启后继续启动不可用的步骤。

理解“节点类型只有 Agent 与人工、工具是步骤属性、数据靠结果名与交付物传递、权限是任务级、停用接入只保留历史不可新启”这五点，就能解释绝大多数使用与排障现象。

## 14. 附录：三张速查表

### 表一：数据模型速查

| 概念 | 代码类型/位置 | 关键字段 | 备注 |
| --- | --- | --- | --- |
| 工作流 | `Workflow`（`workflow.ts`） | `format`、`name`、`description`、`when`、`locales`、`sendBackLimit`、`steps` | 首个步骤为起点 |
| 步骤 | `WorkflowStep` | `id`、`name`、`prompt`、`by`、`handIn`、`outcomes`、`youReview`、`interactive`、`hint`、`reviewOf`、`tools`、`role`、`host`、`project` | `by` 仅 `agent`/`you` |
| 边 | `WorkflowOutcome` | `name`、`to[]`、`end`、`limit` | 回边指向自身或更早步骤 |
| 工具声明 | `StepTools` | `mcp[]`、`skills[]` | 名称需在宿主存在 |
| 库条目 | `WorkflowEntry` | `source`、`workflow`、`problems`、`approval`、`hash`、`origin`、`file`、`pins`、`enabled` | `usableWorkflow()` 判定可启动性 |
| 审批快照 | `ApprovedWorkflow` | `hash`、`text`、`workflow`、`approvedAt`、`changedAt` | 旧记录可能无文本 |
| 任务（运行） | `TaskRecord`（`model.ts`） | `id`、`workflow`、`workflowHash`、`status`、`rounds`、`waiting`、`lanes`、`arrows`、`extra`、`ahead`、`notes`、`origin`、`pins`、`stepModel`、`permission`、`ending` | 持久化于线程数据库；读取用 stored 身份校验 |
| 轮次（步骤运行） | `RoundRecord` / `RoundView` | `state`、`by`、`sessionId`、`lane`、`outcome`、`document`、`deliverables`、`sentBack`、`stuck`、`asking`、`merge` | 状态含 9 种；`start_failed` 是 `stuck.reason` |
| 等待节点 | `WaitingRecord` / `WaitingView` | `stepId`、`arrivals`、`blocked`、`picker` | 汇合与阻塞信息 |
| 交付物 | `StepDeliverable` / `TaskDeliverable` | `kind`、`title`、`detail`、`path`/`url`/`artifactId` | 任务层含拉取请求与文档 |
| 建议卡片 | `WorkflowSuggestion` | `purpose`、`source`、`workflow`、`hash`、`approves`、`tools`、`answer` | 启动前批准精确哈希 |
| 身份校验 | `isStepPick(value, stored)` / `isAgentId` / `isStoredAgentId` | `stored=false` 用于新建，`stored=true` 用于读取 | 历史容忍停用接入，新任务拒绝 |

### 表二：接口与事件速查

| 能力 | 方法/类型 | 主要输入 | 主要输出/行为 |
| --- | --- | --- | --- |
| 保存 | `WorkflowSaveParams` / `WorkflowSaveResult` | `workflowId?`、YAML `text`、`approve?` | 条目、文本、问题列表 |
| 校验 | `WorkflowAstInspection` / `WorkflowAstView` | YAML 文本 | `view` 或 `syntaxError`；`problems` 带 `at` 路径 |
| 加入 | `WorkflowAddSource` | URL 或文件文本 | 新库条目 |
| 列表 | `TaskEngine.list()` | 无 | `TaskSummary[]` |
| 读取 | `TaskEngine.get(taskId)` | 任务 ID | `TaskView` |
| 启动 | `TaskEngine.start(...)` | `TaskStart`、来源会话、已解析工作流 | 初始 `TaskView`；停用接入抛 `invalid_params` |
| 启动错误 | `invalidParams(...)` → `HostError('invalid_params')` | `agent.retiredSelect` 与 `agent` | 不创建任务、不启动会话 |
| 报告 | `TaskEngine.report(...)` | 结果、备注、文档、交付物 | `ReportResult` 与检查行 |
| 选人 | `TaskEngine.pick(...)` | 选人列表 | `PickResult` 与检查行 |
| 审核 | `TaskEngine.review(...)` | 批准/打回与评论 | 最新 `TaskView` |
| 回答 | `TaskEngine.answer(...)` | 权限/问题/计划答案 | 最新 `TaskView` |
| 重试 | `TaskEngine.retry(...)` | 步骤 ID、备注 | 重排队并允许越过回边上限；需先更换停用执行者 |
| 扩展回边 | `TaskEngine.extendSendBackLimit(...)` | 步骤 ID | 提高该步骤回边额度 |
| 取消 | `TaskEngine.cancel(taskId)` | 任务 ID | 停止会话并更新任务 |
| 删除 | `TaskEngine.delete(taskId)` | 任务 ID | 移除记录 |
| 备注 | `TaskEngine.note(...)` | 文本 | 追加任务备注 |
| 固定执行者 | `TaskEngine.pinStep(...)` | `StepPick` 或 `null` | 设置/清除 Pin；可用于替换停用接入 |
| 改本机 | `TaskEngine.runLocal(...)` | 任务/步骤 ID | 本机重跑 |
| 重开轮次 | `TaskEngine.reopenRound(...)` | 轮次 ID、备注 | 复活已停止轮次 |
| 清理询问 | `TaskEngine.clearAsking(...)` | 任务/轮次 ID | 解除遗留待答 |
| 跳过限额预检 | `TaskEngine.ignorePlanLimits(...)` | 任务/步骤 ID | 本次运行跳过本地套餐预检 |
| 运行统计 | `TaskEngine.pastRuns(...)` | 工作流 ID | 次数与中位耗时 |
| 步骤工具 | `TaskEngine.toolsOf(ref)` | 会话任务引用 | `StepTools` 或 `null` |
| 事件：变化 | `TaskEvents.changed` | `TaskView` | 客户端刷新 |
| 事件：移除 | `TaskEvents.removed` | 任务 ID | 客户端移除行 |
| 事件：提醒 | `TaskEvents.attention` | 摘要、`needs-you`/`ended` | 通知需要用户或已结束 |

### 表三：排障速查

| 症状 | 可能原因 | 证据点 | 处理 |
| --- | --- | --- | --- |
| 图校验失败 | 语法错误、超 256 KB、别名、根非映射 | `syntaxError`、解析限制 | 修正 YAML；移除别名；拆分文件 |
| 路径型问题 | 步骤 ID 非法/重复、结果名超长、工具名非法、`to` 悬空 | `WorkflowProblem.at` | 按 `at` 定位并修正 |
| 工作流不可启动 | 未批准、已禁用、解析失败、有问题 | `usableWorkflow()` | 重新批准/启用并修复问题 |
| 节点卡住 `no_report` | 会话结束未调用报告工具 | `stuck.reason` | 继续对话或 Retry |
| 节点卡住 `no_pick` | 会话结束未完成选人 | `stuck.reason` | 重新选人或 Pin |
| 节点卡住 `picks_refused` | Agent/模型/工具/限额不成立 | `CheckLine`、`BlockedReason` | 修复候选或等待限额重置 |
| 节点卡住 `send_back_limit` | 回边次数用尽 | `arrows`、`extra` | Retry 或扩展上限 |
| 节点卡住 `session_gone`/`start_failed` | 会话丢失、无法启动、执行者为停用接入 | `stuck.reason`、`stuck.detail` | Retry；若为 `agent.retiredSelect` 先改选受支持 Agent |
| 启动即失败 `agent.retiredSelect` | 默认 pinned Agent 或 session origin 为停用接入 | `engine.start`、`host.json` | 改选受支持 Agent/来源后重新启动 |
| 重启后 `start_failed` 且详情为 retiredSelect | 活动轮次 `round.by` 为停用接入且无 `hostId` | `engine.load`、`model.ts` | 改 Pin 后 Retry；历史记录无需删除 |
| 旧 Pin 仍在但无法执行 | 库 Pin 以 stored 模式保留 | `library.parseWorkflowsFile` | 更新 Pin，不要删除历史文件 |
| 目标主机不可达 | 目标主机离线/未知 | `BlockedReason.host_offline/host_unknown` | 恢复配对与在线状态，或改本机 |
| 结果传递为空 | 结果名不匹配或目标悬空 | `outcomeOf()` 匹配规则、`to` | 统一结果名并修正目标 |
| 文档为空 | 上游未在时间点后写入版本 | `written()` 返回码 | 检查文档写入与时间窗口 |
| 下游未启动 | 汇合分支未全部到达 | `joinReady()` | 等待/完成其他分支 |
| 运行记录缺失 | 任务非 `done`、已删除、未重启恢复 | `pastRuns()` 过滤、`load()` 恢复 | 查看任务状态并 Retry；停用接入记录仍可读 |
| 审核不推进 | 审核门未批准或评论未关闭 | `RoundState.reviewing`、`SentBack` | 批准/打回并处理评论 |
| 合并失败 | 结束合并冲突 | `end_merge`、`merge.error` | 人工解决冲突后继续 |

**本节源码**
- [workflow.ts:1-200](file://src/shared/workflow.ts#L1-L200)
- [workflow.ts:201-600](file://src/shared/workflow.ts#L201-L600)
- [workflow.ts:601-866](file://src/shared/workflow.ts#L601-L866)
- [workflow.ts:842-869](file://src/shared/workflow.ts#L842-L869)
- [agents.ts:175-194](file://src/shared/agents.ts#L175-L194)
- [model.ts:303-446](file://src/agent-host/workflow/model.ts#L303-L446)
- [engine.ts:616-705](file://src/agent-host/workflow/engine.ts#L616-L705)
- [engine.ts:842-918](file://src/agent-host/workflow/engine.ts#L842-L918)
- [library.ts:180-191](file://src/agent-host/workflow/library.ts#L180-L191)
- [graph.ts](file://src/agent-host/workflow/graph.ts)
- [views.ts:1-100](file://src/agent-host/workflow/views.ts#L1-L100)
- [host.json:434-436](file://src/shared/locales/zh-CN/host.json#L434-L436)