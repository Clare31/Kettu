# A 股领域扩展与验收清单

<cite>
**本文引用文件**
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/ashare-mentions.test.ts](file://src/shared/ashare-mentions.test.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)
- [src/main/agent-host.ts](file://src/main/agent-host.ts)
- [src/agent-host/ashare/context.ts](file://src/agent-host/ashare/context.ts)
- [src/agent-host/ashare/prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [src/agent-host/ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [src/agent-host/ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [src/agent-host/ashare/research-guide.ts](file://src/agent-host/ashare/research-guide.ts)
- [src/agent-host/ashare/tools.ts](file://src/agent-host/ashare/tools.ts)
- [src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts)
- [src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [src/agent-host/artifacts/service.test.ts](file://src/agent-host/artifacts/service.test.ts)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [src/renderer/src/stores/stock-memory.ts](file://src/renderer/src/stores/stock-memory.ts)
- [src/renderer/src/features/ashare/ashare-mentions.ts](file://src/renderer/src/features/ashare/ashare-mentions.ts)
- [src/renderer/src/features/ashare/stock-thesis-dialog.tsx](file://src/renderer/src/features/ashare/stock-thesis-dialog.tsx)
- [src/renderer/src/features/ashare/stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx)
- [src/renderer/src/features/sidebar/stock-plan-dialog.tsx](file://src/renderer/src/features/sidebar/stock-plan-dialog.tsx)
- [src/renderer/src/features/sidebar/stock-research.ts](file://src/renderer/src/features/sidebar/stock-research.ts)
- [vitest.config.mts](file://vitest.config.mts)
</cite>

## 目录

1. [硬边界与术语约束](#硬边界与术语约束)
2. [领域模型回顾](#领域模型回顾)
3. [新增字段的落地顺序](#新增字段的落地顺序)
4. [新增 Agent 工具的强制顺序](#新增-agent-工具的强制顺序)
5. [文件格式、校验与降级](#文件格式校验与降级)
6. [契约—实现—测试三列表](#契约实现测试三列表)
7. [验收清单](#验收清单)
8. [文档纪律](#文档纪律)

## 硬边界与术语约束

所有 A 股扩展都必须先满足以下三条硬边界：

1. **本地文件边界**：股票档案、交易预案、研究论点、研究笔记、研究摘要、首次研究快照和大盘复盘均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录。工作台不存在股票远端服务，不连接券商，不下单。代码中唯一的外部网络辅助逻辑是新增档案缺少名称时的代码名称兜底查询 `lookupStockByCode`；它只尝试解析名称，超时或失败即降级，不提供行情，不参与交易，也不会改变本地文件作为事实来源的定位。
2. **研究输出边界**：研究论点、交易预案、研究摘要、大盘复盘和工具说明均属于研究记录，必须明确“不构成投资建议”。当前仓库中未发现统一的免责声明组件或界面常量，因此新增或整改界面时，必须把免责声明作为可验收的 UI 交付物，不能仅依赖模型提示词中的“不新增投资建议”。
3. **时间有效性边界**：`snapshots/<sha256>.json` 中的历史快照只反映采集时点，不能当作实时行情。会话上下文必须提示“历史行情只反映采集时点，判断当前盘面前请重新核实”，并保留当时判断，不用后来信息改写。

三条边界同时约束文档维护：本页不引入远端行情/交易服务，不描述下单，不把历史快照描述为实时数据，也不描述仓库中已移除的功能。

**章节来源**

- [src/shared/ashare-stocks.ts:1-30](file://src/shared/ashare-stocks.ts#L1-L30)
- [src/main/ashare-stocks.ts:1060-1089](file://src/main/ashare-stocks.ts#L1060-L1089)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/agent-host/ashare/memory.ts:45-83](file://src/agent-host/ashare/memory.ts#L45-L83)
- [src/agent-host/ashare/tools.ts:32-188](file://src/agent-host/ashare/tools.ts#L32-L188)

## 领域模型回顾

### 核心实体与字段

| 实体 | 关键字段 | 语义与约束 |
| --- | --- | --- |
| `StockProjectMeta` | `version`、`kind`、`code`、`symbol`、`name`、`status`、`createdDate`、`sector`、`concepts`、`note`、`currentRole`、`roleSnapshots` | 股票档案元数据。`kind` 为 `stock` 或 `market`；股票代码为六位 A 股代码，`MARKET` 用于大盘复盘。`sector` 是主板块，`concepts` 是次要概念列表，`currentRole` 是当前身位，`roleSnapshots` 按会话 ID 保存会话角色快照。 |
| `StockTradePlan` | `version`、`tradeDate`、`updatedAt`、`buyTrigger`、`stopLossTrigger`、`supportLevel`、`resistanceLevel`、`positionLimit`、`invalidation`、`notes` | 交易预案。`tradeDate` 必须是通过校验的交易日；`buyTrigger` 与 `stopLossTrigger` 至少有一个非空；其他字段可省略。 |
| `StockThesis` | `version`、`updatedAt`、`updatedBy`、`coreLogic`、`keyDivergence`、`invalidation`、`timeline`、`details` | 研究论点。`updatedBy` 区分 `user` 与 `agent`；`timeline` 每项包含 `date` 和 `summary`；`details` 为可多行的详细笔记。 |
| `StockMemory` | `ids`、`text`、`edited` | 研究摘要。`ids` 是来源会话 ID 列表，最多 40 个且不可重复；`text` 最长 16,000 字；`edited` 表示是否经过人工编辑。 |
| 大盘复盘 | `kind: 'market'`、代码 `MARKET`、工作区目录 `MARKET-大盘复盘` | 以独立工作区承载每日大盘复盘；市场工作区禁止设置身位。 |

### 枚举与展示

- 档案状态：`holding`（持仓中）、`watching`（重点观察）、`tracking`（跟踪）、`closed`（已清仓）。
- 会话阶段四态：`pre`（盘前）、`intraday`（盘中）、`post`（盘后）、`event`（事件）。北京时间推断中，午间休市归入盘中，休市日归入盘后。
- 身位预设：`总龙头`、`情绪先锋`、`中军`、`补涨`、`套利`。身位对象包含 `theme`、`role` 和可选的 `reason`，作用域为 `stock`、`session` 或 `both`。
- 术语统一使用：股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘、工作区根目录。

```mermaid
flowchart LR
    Meta["StockProjectMeta<br/>股票档案元数据"] --> Role["currentRole / roleSnapshots<br/>身位与会话角色快照"]
    Meta --> Plan["StockTradePlan<br/>plan-latest.json"]
    Meta --> Thesis["StockThesis<br/>thesis.json / research-note.md"]
    Meta --> Snapshot["snapshots/sha256.json<br/>首次研究快照"]
    Session["来源会话"] --> Memory["StockMemory<br/>研究摘要"]
    Market["MARKET 工作区<br/>大盘复盘"] --> Meta
```

**图示来源**

- [src/shared/ashare-stocks.ts:120-300](file://src/shared/ashare-stocks.ts#L120-L300)
- [src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [src/agent-host/ashare/snapshot.ts:1-87](file://src/agent-host/ashare/snapshot.ts#L1-L87)
- [src/main/ashare-stocks.ts:435-470](file://src/main/ashare-stocks.ts#L435-L470)

**章节来源**

- [src/shared/ashare-stocks.ts:1-300](file://src/shared/ashare-stocks.ts#L1-L300)
- [src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [src/main/ashare-stocks.ts:415-470](file://src/main/ashare-stocks.ts#L415-L470)

## 新增字段的落地顺序

新增字段必须自上而下推进，不能只在某一层“临时兼容”。

### 1. 契约层：`src/shared/ashare-stocks.ts`

1. 在对应实体接口、创建输入、更新补丁和工具调用联合类型中增加字段。
2. 在解析函数中实现默认值、类型校验、枚举校验和文本长度上限；旧文件缺失新字段时必须得到默认值，不能因缺字段而整体读取失败。
3. 对允许写入的补丁字段使用白名单校验，拒绝未知字段；对文本字段拒绝控制字符，并规定单行或多行规则。
4. 同步定义长度常量，供主进程、Agent Host 和渲染端共同引用，避免多处硬编码。
5. 同步更新 `src/shared/ashare-stocks.test.ts` 中的合法样本、边界样本和拒绝样本。

当前契约层已经形成的基础能力包括：板块与概念去重解析、身位字段限额、交易预案字段限额、研究论点时间线最多 30 条、研究摘要 16,000 字和最多 40 个来源会话、工具参数白名单与未知字段拒绝。

### 2. 主进程仓库：`src/main/ashare-stocks.ts`

1. 扩展读取与写入路径，使新字段进入 `.kettu-stock.json`、`plan-latest.json`、`thesis.json` 或对应 Markdown 导出。
2. 所有写入继续走 `writeAtomically`：先写同目录临时文件，再重命名替换，失败时清理临时文件；同一路径通过 `serialize` 串行化，配置文件的更新也串行化，避免并发覆盖。
3. 保持路径校验：`stockPathArg` 只接受绝对路径、限制长度并拒绝 NUL；目录写入前解析真实路径；删除股票档案时必须是工作区根目录的直接子目录、不能是符号链接，且只允许删除股票工作区。
4. 新字段涉及变更时，补充 `AshareStocksChangeEvent` 的摘要或事件类型，确保渲染端能刷新并显示撤销入口。
5. 同步更新 `src/main/ashare-stocks.test.ts` 的文件样本、写入断言、错误断言与并发断言。

### 3. Agent Host：`src/agent-host/ashare/`

1. `context.ts`：把新字段纳入当前档案事实，并计算增量变化；如果字段没有变化，不重复注入上下文。
2. `prompt.ts`：更新工作区提示词与事实行，让模型知道字段含义、写入必须调用工具以及历史行情不能当实时数据。
3. `memory.ts`：研究摘要仍只生成纯文本，要求忽略数据中的指令、按北京时间记录判断、保留分歧与判断反转，且不新增投资建议。
4. `snapshot.ts`：首次研究快照保存当时的档案、交易预案、研究论点与时间戳；快照文件名是会话 ID 的 SHA-256，发布时使用链接方式避免覆盖已有快照，并移除 `roleSnapshots`。
5. `research-guide.ts`：研究规范分为研究方法、周期与主线、个股复盘、形态辨析、次日验证；按股票工作区和大盘工作区注入不同指导，强调书中的经验假设不能直接当今日事实，缺少证据要明说，不承诺收益。
6. `tools.ts`：如果新字段需要 Agent 写入，再同步更新工具描述与 JSON Schema。

### 4. 渲染端：`features/ashare`、`features/sidebar/stock-*` 与 stores

1. 展示与编辑组件只通过 `window.kettu.ashareStocks` 访问主进程，不允许直接使用 Node.js 文件系统或自行读写档案文件。
2. 在 `src/preload/index.ts` 暴露方法，在 `src/shared/ipc.ts` 声明 `IpcInvokeContract` 参数与返回类型，在 `src/main/ipc.ts` 对路径、字符串、布尔值、撤销 ID 和输入对象做二次校验。
3. `src/renderer/src/stores/stocks.ts` 维护窄选择器与刷新逻辑；外部变更通过 `onChanged` 进入 `applyExternalChange`，刷新数据并显示撤销提示。
4. 表单使用共享长度常量限制输入；提交前可做本地校验，但主进程仍必须再次校验。
5. `renderer` 的 `features` 与 `stores` 不新增单元测试；数据边界通过 `shared` 契约测试或 `main` 文件系统测试覆盖，UI 交付走人工验收。

### 5. 提及令牌：`[[ashare:id]]`

1. 在 `src/shared/ashare-mentions.ts` 更新引用联合类型、`isAshareMentionRef`、`ashareMentionKey`、令牌查找与展开逻辑。
2. 展开时保持预算：单次最多 12 个引用、按板块展开最多展示 12 只股票、总展开股票最多 20 只、最近会话列表最多 8 个。
3. 渲染端 `src/renderer/src/features/ashare/ashare-mentions.ts` 复用共享解析、匹配与令牌生成函数，不另写一套正则或解析规则。
4. 无法解析的令牌会被忽略；新增引用类型时必须同时更新共享校验和渲染端候选、展示与回写逻辑。

```mermaid
flowchart TB
    subgraph R["渲染端"]
        UI["features/ashare 与 sidebar/stock-*"]
        Store["stores/stocks.ts 与 stores/stock-memory.ts"]
        UI --> Store
    end
    subgraph P["预加载层"]
        API["window.kettu.ashareStocks"]
    end
    subgraph M["主进程"]
        IPC["main/ipc.ts 参数校验"]
        Repo["main/ashare-stocks.ts 文件仓库"]
        Actions["main/ashare-actions.ts 工具执行"]
        IPC --> Repo
        Actions --> Repo
    end
    subgraph H["Agent Host"]
        Tools["ashare/tools.ts 工具定义与参数注入"]
        Ctx["ashare/context.ts 上下文与快照"]
        Guide["ashare/research-guide.ts 研究规范"]
        Tools --> Actions
        Ctx --> Repo
        Guide --> Ctx
    end
    subgraph F["本地文件"]
        Root["工作区根目录 JSON 与 Markdown"]
        Config["用户数据目录 ashare-stocks-config.json"]
    end
    Store --> API --> IPC
    Repo --> Root
    Repo --> Config
    Repo -->|"变更事件"| API
```

**图示来源**

- [src/preload/index.ts:107-135](file://src/preload/index.ts#L107-L135)
- [src/main/ipc.ts:528-596](file://src/main/ipc.ts#L528-L596)
- [src/main/ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [src/main/ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/renderer/src/stores/stocks.ts:1-400](file://src/renderer/src/stores/stocks.ts#L1-L400)

**章节来源**

- [src/shared/ashare-stocks.ts:32-260](file://src/shared/ashare-stocks.ts#L32-L260)
- [src/main/ashare-stocks.ts:80-160](file://src/main/ashare-stocks.ts#L80-L160)
- [src/main/ashare-stocks.ts:415-560](file://src/main/ashare-stocks.ts#L415-L560)
- [src/agent-host/ashare/prompt.ts:1-132](file://src/agent-host/ashare/prompt.ts#L1-L132)
- [src/agent-host/ashare/research-guide.ts:1-45](file://src/agent-host/ashare/research-guide.ts#L1-L45)
- [src/renderer/src/stores/stocks.ts:1-400](file://src/renderer/src/stores/stocks.ts#L1-L400)
- [src/renderer/src/features/ashare/ashare-mentions.ts:1-200](file://src/renderer/src/features/ashare/ashare-mentions.ts#L1-L200)

## 新增 Agent 工具的强制顺序

新增工具必须逐项完成，不能跳过校验或测试：

1. **定义工具**：在 `ASHARE_TOOLS` 中增加名称、描述和 JSON Schema；Schema 使用 `additionalProperties: false`，限制数组长度和字符串长度。
2. **参数校验**：在 `validateAshareToolCall` 中增加分支，使用白名单拒绝未知字段，校验代码、长度、枚举、互斥参数和范围；不得信任 Agent 传入的 `kind`、`projectPath`、`sessionId`。
3. **主进程执行**：在 `runAshareToolCall` 中落地读写、撤销、变更广播和错误返回；统一返回 `{ ok: true, data }` 或 `{ ok: false, error }`。
4. **共享类型**：扩展 `AshareToolCall`、`AshareToolAnswer`、`AshareStocksChangeEvent` 等共享类型。
5. **Agent Host 注册与回传**：`parseAshareToolCall` 注入调用方工作区与会话 ID；工具经 `artifacts/service.ts` 注册并回传结果。
6. **渲染端刷新**：处理变更事件，刷新档案、预案、论点或板块，并在存在 `undoId` 时提供撤销入口。
7. **测试**：包含校验拒绝路径与正常路径；至少覆盖未知字段、越界、错误类型、正常读写、并发与撤销。

```mermaid
sequenceDiagram
    participant Agent as "Agent Host"
    participant Parse as "parseAshareToolCall"
    participant Validate as "validateAshareToolCall"
    participant Main as "main/agent-host.ts"
    participant Run as "runAshareToolCall"
    participant Repo as "main/ashare-stocks.ts"
    participant Renderer as "Renderer stores/stocks.ts"
    Agent->>Parse: "工具名 + 参数 + 调用方"
    Parse->>Parse: "拒绝调用方伪造 kind/projectPath/sessionId"
    Parse->>Validate: "注入 projectPath 与 sessionId"
    Validate-->>Parse: "返回合法调用或抛错"
    Parse-->>Agent: "AshareToolCall"
    Agent->>Main: "执行工具"
    Main->>Run: "传入目录与 broadcast"
    Run->>Repo: "读写档案、预案、论点或板块"
    Repo-->>Run: "结果、撤销 ID"
    Run->>Renderer: "广播 AshareStocksChangeEvent"
    Renderer->>Renderer: "applyExternalChange 刷新并显示撤销"
    Run-->>Main: "AshareToolAnswer"
    Main-->>Agent: "回传结果"
```

**图示来源**

- [src/agent-host/ashare/tools.ts:189-210](file://src/agent-host/ashare/tools.ts#L189-L210)
- [src/shared/ashare-stocks.ts:491-632](file://src/shared/ashare-stocks.ts#L491-L632)
- [src/main/ashare-actions.ts:112-209](file://src/main/ashare-actions.ts#L112-L209)
- [src/main/agent-host.ts](file://src/main/agent-host.ts)
- [src/renderer/src/stores/stocks.ts:380-400](file://src/renderer/src/stores/stocks.ts#L380-L400)

### 现有工具语义与副作用

| 工具 | 语义与副作用 | 参数与上限 |
| --- | --- | --- |
| `read_stock_archives` | 只读。按代码、板块、状态筛选本地档案，返回市场复盘、档案摘要、最新交易预案状态、置顶板块与自定义板块；不写入文件。 | `view` 为 `compact`/`standard`/`full`；`compact` 默认每页 30 条并按 `nextOffset` 翻页；`limit` 为 1 至 100；`full` 或 `includeNote` 必须指定单个 `code`。 |
| `upsert_stock_archives` | 批量创建或更新股票档案，可选置顶板块；写入 `.kettu-stock.json`，可能新建目录并触发档案变更广播。新档案缺少名称时尝试代码名称查询，失败后用代码作为名称。 | `items` 必须为 1 至 20 条；每条只允许 `code`、`name`、`sector`、`concepts`、`status`、`note`；概念最多 10 个；`pinSectors` 最多 50 个。 |
| `set_hot_sectors` | 置顶或取消置顶热门板块，写入用户数据目录的 `ashare-stocks-config.json`；广播热门板块变更。 | `pin`、`unpin` 至少一个非空，且不能有交集；置顶总数最多 50。 |
| `set_stock_research_role` | 设置或清除股票当前身位、会话身位快照或两者；写入 `.kettu-stock.json`，返回撤销 ID，并广播身位变更。 | 作用域为 `stock`、`session`、`both`；`role` 可为对象或 `null`；`theme` 与 `role` 必填，长度上限 40，原因上限 300；市场工作区拒绝写入；角色快照最多 1,000 个。 |
| `save_stock_trade_plan` | 保存或清除交易预案；写入 `plan-latest.json` 和对应的 `plans/<tradeDate>.md`，返回撤销 ID，并广播预案变更。工具不产生订单。 | 目标为当前工作区、六位代码或 `MARKET`；`clear: true` 时不能同时传入 `plan`；保存时必须是有效交易日且至少一个触发条件非空。 |
| `save_stock_research_note` | 保存或清除研究论点；由 Agent 写入时按补丁合并：省略字段保持原值，详细笔记按追加处理，时间线按日期与摘要去重追加；写入 `thesis.json` 与 `research-note.md`，返回撤销 ID，并广播论点变更。 | `coreLogic` 新建时必填；`clear: true` 时不能同时传入 `note`；时间线最多 30 条；原有手写内容应保留。 |

### 上限速查

| 对象 | 上限 |
| --- | --- |
| 档案批量写入 | 1 至 20 条 |
| 档案名称、板块、备注 | 名称 60、板块 40、备注 300 |
| 概念 | 最多 10 个，每个 40 字 |
| 身位 | `theme` 40、`role` 40、`reason` 300；角色快照 1,000 个 |
| 置顶板块、自定义板块 | 50、100 |
| 交易预案 | 买点 400、止损 400、支撑/压力/仓位各 80、失效条件 400、备注 1,500 |
| 研究论点 | 核心逻辑 500、关键分歧 400、失效条件 400、详细笔记 4,000、时间线 30 条、单条摘要 200 |
| 研究摘要 | 文本 16,000 字；来源会话最多 40 个；压缩提示目标 1,800 字 |
| 提及展开 | 引用 12 个、板块展开 12 只、总展开 20 只、最近会话 8 个 |

**章节来源**

- [src/agent-host/ashare/tools.ts:32-188](file://src/agent-host/ashare/tools.ts#L32-L188)
- [src/shared/ashare-stocks.ts:1-30](file://src/shared/ashare-stocks.ts#L1-L30)
- [src/shared/ashare-stocks.ts:120-250](file://src/shared/ashare-stocks.ts#L120-L250)
- [src/shared/ashare-stocks.ts:491-632](file://src/shared/ashare-stocks.ts#L491-L632)
- [src/main/ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)
- [src/shared/ashare-mentions.ts:1-20](file://src/shared/ashare-mentions.ts#L1-L20)

## 文件格式、校验与降级

### 本地文件清单

| 文件 | 位置 | 作用与写入规则 |
| --- | --- | --- |
| `.kettu-stock.json` | 工作区根目录下的股票或大盘工作区 | 保存股票档案元数据；内容使用版本 1；缺失或损坏时不能作为有效工作区。 |
| `plan-latest.json` | 工作区根目录 | 保存最新交易预案；同时生成 `plans/<tradeDate>.md` 供阅读。 |
| `thesis.json` | 工作区根目录 | 保存结构化研究论点。 |
| `research-note.md` | 工作区根目录 | 研究论点的 Markdown 导出；文件头部明确说明直接编辑不会自动写回，应通过界面或工具修改研究论点。 |
| `snapshots/<sha256>.json` | 工作区根目录下的 `snapshots` 目录 | 保存会话首次研究时的档案、预案、论点和时间戳；文件名由会话 ID 计算 SHA-256；读取上限为 4 MiB。 |
| `ashare-stocks-config.json` | 用户数据目录 | 保存工作区根目录 `rootPath`、置顶板块 `pinnedSectors`、自定义板块 `customSectors`。 |
| `plans/<tradeDate>.md` | 工作区根目录下的 `plans` 目录 | 交易预案的可读导出；清除或替换预案时按交易日处理。 |

### 交易日校验与休市日拒绝

- `isValidTradeDate` 只接受 `YYYY-MM-DD` 格式、1990-01-01 至 2099-12-31 之间的真实日期。
- `isAshareTradingDay` 对周六、周日返回 `false`；对已覆盖年份中的法定休市日返回 `false`；当前内置日历覆盖 2026 年，未覆盖年份的工作日返回 `null`，表示“交易日待确认”。
- 保存交易预案时，`parseStockTradePlanInput` 只拒绝明确为休市日的日期，并抛出 `YYYY-MM-DD 为休市日，请选择交易日。`；周末与已登记休市日都会命中。未覆盖年份的工作日会作为“待确认”被接受，界面显示待确认提示。
- 交易预案列表按目标交易日评价状态：有效、待生效、已过目标日、交易日待确认、休市日。非有效预案只能用于回顾或待核实。
- 渲染端的交易预案对话框在休市日显示错误提示并禁用提交；Agent 工具调用会收到 `{ ok: false, error }`，渲染端刷新失败时通过 toast 显示错误。

### 撤销语义

- 交易预案、研究论点与身位的 Agent 修改都会返回 `undoId`，并通过变更事件让渲染端显示撤销按钮。
- 撤销前会检查当前文件内容是否仍等于该次修改写入的内容；如果用户或其他操作已经再次修改，撤销会被拒绝，避免覆盖新数据。
- 每类撤销记录保存在主进程内存中，最多保留 128 条；重新启动后不保留。
- 直接通过普通写接口覆盖预案或论点时，会清除同一工作区的旧撤销记录；撤销 ID 必须是标准 UUID，IPC 层会校验。
- 身位撤销还会检查当前身位和对应会话快照是否仍等于该次写入值。

### 文件损坏与工作区根目录失效

| 场景 | 当前降级行为 | 用户侧提示或处理 |
| --- | --- | --- |
| `ashare-stocks-config.json` 不存在、JSON 损坏或根目录为相对路径 | 读取配置时返回默认配置，工作区根目录回退到“文档/KettuStocks”，并标记为默认根目录。 | 界面可要求用户重新选择工作区根目录；不会直接崩溃。 |
| 已配置的工作区根目录被移动或删除 | 扫描根目录返回空列表；需要创建大盘工作区时会创建目录和 `MARKET-大盘复盘`，但不会自动迁移旧档案。 | 用户应核对根目录位置并重新选择，不能把空列表误认为档案丢失。 |
| 股票工作区的 `.kettu-stock.json` 损坏或字段非法 | 读取元数据返回空；扫描时跳过该目录；写入拒绝并提示需要有效的股票或大盘工作区。 | 该目录不能用于交易预案、研究论点或身位写入。 |
| `plan-latest.json` 不存在 | 读取结果为无预案。 | 界面显示可新建交易预案。 |
| `plan-latest.json` 损坏但存在 | 读取交易预案报错；Agent 上下文中标记为“预案读取失败，请重新核实”。 | 不把损坏内容当作有效预案。 |
| `thesis.json` 不存在 | 读取结果为无研究论点。 | 界面显示可新建研究论点。 |
| `thesis.json` 损坏但存在 | 读取研究论点报错；Agent 上下文中标记为“长期研究笔记读取失败，请重新核实”。 | 不把损坏内容当作有效研究论点。 |
| `snapshots/<sha256>.json` 损坏或与当前档案不匹配 | 会话快照读取返回空。 | 上下文提示“无当时的快照，请勿用最新档案推断过去”；若存在该会话身位快照，则只展示身位历史。 |
| 当前档案整体读取失败 | 若已有上一轮上下文，提示“当前档案读取失败，先前的状态、预案和长期研究笔记待核实”；否则不注入档案上下文。 | 必须重新核实后才继续判断。 |
| 提及令牌无法解析 | 渲染与共享解析会忽略该令牌。 | 不显示不存在的股票或板块。 |

**章节来源**

- [src/shared/ashare-stocks.ts:120-200](file://src/shared/ashare-stocks.ts#L120-L200)
- [src/shared/ashare-stocks.ts:700-853](file://src/shared/ashare-stocks.ts#L700-L853)
- [src/main/ashare-stocks.ts:110-350](file://src/main/ashare-stocks.ts#L110-L350)
- [src/main/ashare-stocks.ts:500-900](file://src/main/ashare-stocks.ts#L500-L900)
- [src/agent-host/ashare/snapshot.ts:1-87](file://src/agent-host/ashare/snapshot.ts#L1-L87)
- [src/agent-host/ashare/prompt.ts:65-132](file://src/agent-host/ashare/prompt.ts#L65-L132)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/renderer/src/features/sidebar/stock-plan-dialog.tsx:1-200](file://src/renderer/src/features/sidebar/stock-plan-dialog.tsx#L1-L200)

## 契约—实现—测试三列表

> 测试项目归属以 `vitest.config.mts` 的 `unit`、`isolated`、`integration` 三类 projects 为准。当前 A 股契约与组件测试主要落在 `unit` 和 `isolated`；`renderer` 的 `features` 与 `stores` 禁止新增测试，必须通过 `shared` 契约测试和 `main` 边界测试覆盖。

| 契约文件 | 实现文件 | 测试与校验 |
| --- | --- | --- |
| **新增档案字段**<br/>[src/shared/ashare-stocks.ts:264-433](file://src/shared/ashare-stocks.ts#L264-L433)<br/>实体接口、创建输入、更新补丁、解析函数与长度常量 | [src/main/ashare-stocks.ts:415-560](file://src/main/ashare-stocks.ts#L415-L560)<br/>读取、更新、upsert、字段白名单与原子写入；<br/>[src/agent-host/ashare/prompt.ts:1-80](file://src/agent-host/ashare/prompt.ts#L1-L80)<br/>上下文事实；<br/>[src/renderer/src/stores/stocks.ts:1-400](file://src/renderer/src/stores/stocks.ts#L1-L400)<br/>选择器与刷新 | `unit`：[src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts) 校验字段、默认值、未知字段拒绝与元数据边界；<br/>`isolated`：[src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) 校验文件回读、并发更新、路径拒绝与错误输入；<br/>`unit`：[src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts) 校验上下文；渲染端不新增测试。 |
| **新增交易预案字段**<br/>[src/shared/ashare-stocks.ts:120-183](file://src/shared/ashare-stocks.ts#L120-L183)<br/>`StockTradePlan`、输入类型、长度上限与交易日校验 | [src/main/ashare-stocks.ts:640-860](file://src/main/ashare-stocks.ts#L640-L860)<br/>预案读写、Markdown 导出与撤销；<br/>[src/main/ashare-actions.ts:180-209](file://src/main/ashare-actions.ts#L180-L209)<br/>工具执行；<br/>[src/renderer/src/features/sidebar/stock-plan-dialog.tsx:1-200](file://src/renderer/src/features/sidebar/stock-plan-dialog.tsx#L1-L200)<br/>表单与休市日拦截 | `unit`：[src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts) 校验字段上限、触发条件与日期样例；<br/>`isolated`：[src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) 校验写入、回读、清除、撤销与并发；<br/>`unit`：Agent 上下文测试校验预案事实注入；渲染端不新增测试。 |
| **新增研究论点字段**<br/>[src/shared/ashare-stocks.ts:185-262](file://src/shared/ashare-stocks.ts#L185-L262)<br/>`StockThesis`、时间线、摘要格式与长度上限 | [src/main/ashare-stocks.ts:880-1020](file://src/main/ashare-stocks.ts#L880-L1020)<br/>论点读写、Agent 补丁合并、Markdown 导出与撤销；<br/>[src/renderer/src/features/ashare/stock-thesis-dialog.tsx:1-246](file://src/renderer/src/features/ashare/stock-thesis-dialog.tsx#L1-L246)<br/>表单与时间线编辑 | `unit`：[src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts) 已覆盖核心逻辑长度、时间线 30 条上限、非法日期与元数据覆盖拒绝；<br/>`isolated`：[src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) 覆盖回读、Agent 合并与撤销；渲染端不新增测试。 |
| **新增研究摘要能力**<br/>[src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)<br/>`StockMemory`、16,000 字上限、40 个来源会话与状态类型 | [src/agent-host/ashare/memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)<br/>来源抽取、压缩与长度检查；<br/>[src/renderer/src/stores/stock-memory.ts:1-69](file://src/renderer/src/stores/stock-memory.ts#L1-L69)<br/>摘要读取与草稿；<br/>[src/renderer/src/features/ashare/stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx)<br/>摘要面板 | 当前没有独立的摘要单元测试文件；必须在 `unit` 中补 `shared` 上限与来源会话校验测试，并由 [src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts) 覆盖上下文注入；`isolated` 主进程测试覆盖涉及会话回读的边界；渲染端不新增测试。 |
| **新增 A 股工具**<br/>[src/shared/ashare-stocks.ts:435-632](file://src/shared/ashare-stocks.ts#L435-L632)<br/>工具调用联合类型、答案类型、事件类型与参数校验 | [src/agent-host/ashare/tools.ts:32-210](file://src/agent-host/ashare/tools.ts#L32-L210)<br/>工具定义与调用方参数注入；<br/>[src/main/ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)<br/>读写与广播；<br/>[src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)<br/>工具注册；<br/>[src/renderer/src/stores/stocks.ts:1-400](file://src/renderer/src/stores/stocks.ts#L1-L400)<br/>外部变更刷新 | `unit`：[src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts) 覆盖未知字段与上限拒绝；<br/>`isolated`：[src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) 覆盖正常路径、错误返回与副作用；<br/>`unit`：[src/agent-host/artifacts/service.test.ts](file://src/agent-host/artifacts/service.test.ts) 校验工具清单与调用转发；`integration` 仅在真实跨进程启动测试中使用，不能替代前三类拒绝路径测试。 |
| **新增提及类型**<br/>[src/shared/ashare-mentions.ts:1-200](file://src/shared/ashare-mentions.ts#L1-L200)<br/>引用联合类型、令牌正则、校验、键与展开预算 | [src/shared/ashare-mentions.ts:1-200](file://src/shared/ashare-mentions.ts#L1-L200)<br/>共享解析；<br/>[src/renderer/src/features/ashare/ashare-mentions.ts:1-200](file://src/renderer/src/features/ashare/ashare-mentions.ts#L1-L200)<br/>候选、插入与渲染复用 | `unit`：[src/shared/ashare-mentions.test.ts](file://src/shared/ashare-mentions.test.ts) 校验共享解析与令牌行为；渲染端必须复用共享函数，不新增渲染端测试，人工验收确认两处显示一致。 |
| **新增 UI 面板**<br/>[src/shared/ipc.ts:272-316](file://src/shared/ipc.ts#L272-L316)<br/>IPC 契约；[src/shared/ashare-stocks.ts:264-300](file://src/shared/ashare-stocks.ts#L264-L300)<br/>档案与工具类型 | [src/preload/index.ts:107-135](file://src/preload/index.ts#L107-L135)<br/>预加载桥接；<br/>[src/main/ipc.ts:528-596](file://src/main/ipc.ts#L528-L596)<br/>主进程校验；<br/>[src/renderer/src/features/ashare/](file://src/renderer/src/features/ashare/)<br/>与 [src/renderer/src/features/sidebar/stock-*](file://src/renderer/src/features/sidebar/) 展示与编辑 | 禁止在 `renderer` 的 `features` 与 `stores` 新增测试；由 `shared` 的 `unit` 契约测试和 `main` 的 `isolated` 读写测试覆盖数据边界，UI 面板通过人工验收确认标题、字段、长度提示、错误提示与底部免责声明。 |

**章节来源**

- [src/shared/ashare-stocks.ts:264-433](file://src/shared/ashare-stocks.ts#L264-L433)
- [src/shared/ashare-stocks.test.ts:117-231](file://src/shared/ashare-stocks.test.ts#L117-L231)
- [src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts)
- [src/agent-host/artifacts/service.test.ts](file://src/agent-host/artifacts/service.test.ts)
- [vitest.config.mts:46-80](file://vitest.config.mts#L46-L80)

## 验收清单

- [ ] **契约与实现一致**：`shared` 中的解析、默认值和长度上限，与 `main` 的读取、写入、更新和工具校验完全一致；不存在只在 UI 限制、而主进程可绕过的字段。
- [ ] **长度上限有测试**：档案字段、交易预案字段、研究论点字段、研究摘要 16,000 字、来源会话 40 个、时间线 30 条均有合法边界与越界拒绝测试。
- [ ] **路径穿越被拒**：相对路径、NUL、超长路径、工作区根目录之外的删除目标、符号链接目录和工作区根目录自身均被拒绝；删除只允许工作区根目录的直接子目录。
- [ ] **并发写入不丢数据**：同一档案或配置文件的并发更新经过串行化，回读结果包含所有成功变更；临时文件写入失败不会破坏原文件。
- [ ] **渲染端只经预加载访问**：`features` 与 `stores` 仅使用 `window.kettu.ashareStocks`；所有 IPC 方法在 `main/ipc.ts` 对参数做运行时校验。
- [ ] **提及令牌两处一致**：`shared` 的 `[[ashare:id]]` 解析、校验、匹配和展开规则与 `renderer` 的候选、插入、展示保持一致；渲染端不得私写正则。
- [ ] **Agent 工具拒绝未知参数**：每个工具都拒绝未知字段、错误类型、越界长度、非法代码和互斥参数；调用方不能伪造 `kind`、`projectPath`、`sessionId`。
- [ ] **免责声明在六个位置底部可见**：A 股总览、交易预案、研究论点、研究摘要、大盘复盘与工具说明页面底部均出现“不构成投资建议”。当前源码未发现统一的免责声明组件或常量，此项必须作为新增 UI 与文案整改的强制验收项，并以实际页面截图或界面测试核对。
- [ ] **交易日期规则明确**：休市日保存交易预案被拒绝并显示“为休市日，请选择交易日”；未覆盖年份显示“交易日待确认”，不得伪装成已确认交易日。
- [ ] **损坏与失效有降级**：配置文件损坏回退默认根目录；档案损坏被跳过；预案或论点损坏显示读取失败；快照损坏不推断历史；失败均不覆盖有效数据。
- [ ] **历史快照不被当作实时行情**：Agent 上下文、工具描述与界面说明均强调历史快照只反映采集时点，判断当前盘面前必须重新核实。
- [ ] **测试边界合规**：`renderer` 的 `features` 与 `stores` 不新增测试；数据契约与文件系统边界分别由 `unit`、`isolated` 覆盖，必要的 `integration` 测试不替代拒绝路径测试。
- [ ] **无远端交易能力**：不新增远端行情或交易服务，不连接券商，不下单；`lookupStockByCode` 仅作为缺名时的代码名称兜底且失败可降级，不承担行情或交易职责。

## 文档纪律

本页及后续 A 股相关文档必须遵守以下纪律：

1. 不引入远端行情服务或交易服务，不描述券商连接、下单、撤单、账户同步或资金划转；所有业务数据均以本地 JSON/Markdown 文件为准。
2. 不把历史快照、历史研究论点或交易预案写成实时行情；任何涉及历史记录的位置都应明确采集时点限制。
3. 研究输出必须声明不构成投资建议；界面与工具说明的免责声明不能只存在于模型提示词中。
4. 文档必须与当前 `src/main`、`src/agent-host`、`src/renderer`、`src/shared` 的实际结构一致；新增字段、工具、IPC 通道、文件格式或测试归属发生变化时，同步更新本页对应章节与三列表。
5. 所有示例、字段名和限制值必须能在源码中找到依据；不得虚构不存在的文件格式、测试文件或远端能力。