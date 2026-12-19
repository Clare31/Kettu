# A 股研究领域模型（ashare-stocks / ashare-mentions / stock-memory）

<cite>
**本文引用的文件**
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [tools.ts](file://src/agent-host/ashare/tools.ts)
- [prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [context.ts](file://src/agent-host/ashare/context.ts)
- [memory.ts](file://src/agent-host/ashare/memory.ts)
- [snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [常见问题排查](#常见问题排查)
9. [结论](#结论)
10. [附录](#附录)

## 引言

A 股研究领域模型是本项目最核心的业务契约。它把“研究一只 A 股”所需要的最小事实集合固定为四类本地文件：股票档案、交易预案、研究论点与大盘复盘；并用一套跨进程共享的校验函数，保证用户界面、主进程文件仓库、智能体工具调用三方对同一份数据得出完全一致的解释。

本页聚焦三个共享模块：

- `src/shared/ashare-stocks.ts`：领域常量、枚举、结构、校验与解析、交易日历、工具调用契约。
- `src/shared/ashare-mentions.ts`：`[[ashare:id]]` 提及标记、分组与板块展开、提示词块序列化与反向解析。
- `src/shared/stock-memory.ts`：研究摘要（由会话记录压缩而成的可编辑文本）的来源会话上限、文本上限、状态与人工编辑标记。

需要先明确的边界：

- 股票档案、交易预案、研究论点、研究摘要全部是本地 JSON 或 Markdown 文件，位于工作区根目录下的档案文件夹，或位于用户数据目录的配置文件中；不存在保存这些内容的远端服务。
- 系统不下单、不连接券商账户；所有“持仓中”等状态只是用户档案标签，不代表真实账户持仓数量或成本。
- 研究输出不构成投资建议。历史快照只代表采集时点，不能当作实时行情使用。
- 唯一的可选外部网络访问发生在“未提供股票名称时按代码补全名称”，超时时间为 2.5 秒，失败即回退为代码本身；它与档案存储无关。

## 项目结构

领域模型位于 `src/shared`，由主进程、智能体宿主与渲染进程共同引用。下图展示领域模型在仓库中的实际位置与数据落点。

```mermaid
graph TB
    subgraph Renderer["渲染进程"]
        UI["features/ashare 与 sidebar/stock-*"]
        Store["stores/stocks.ts"]
        Bridge["preload IPC 桥"]
    end
    subgraph Shared["共享领域层"]
        Stocks["shared/ashare-stocks.ts"]
        Mentions["shared/ashare-mentions.ts"]
        Memory["shared/stock-memory.ts"]
    end
    subgraph Main["主进程"]
        Actions["main/ashare-actions.ts"]
        Repo["main/ashare-stocks.ts"]
    end
    subgraph AgentHost["智能体宿主"]
        Tools["agent-host/ashare/tools.ts"]
        Prompt["prompt.ts 与 context.ts"]
        Snap["snapshot.ts 与 memory.ts"]
    end
    subgraph Files["本地文件"]
        Meta["kettu-stock.json 股票档案"]
        Plan["plan-latest.json 与 plans 目录"]
        Thesis["thesis.json 与 research-note.md"]
        Chat["chats 与 snapshots 目录"]
        Config["ashare-stocks-config.json"]
    end
    UI --> Store --> Bridge --> Actions
    Tools --> Actions
    Prompt --> Tools
    Snap --> Mentions
    Actions --> Repo
    Repo --> Meta
    Repo --> Plan
    Repo --> Thesis
    Repo --> Chat
    Repo --> Config
    Main --> Shared
    AgentHost --> Shared
    Renderer --> Shared
```

**图表来源**
- [ashare-stocks.ts:1-34](file://src/shared/ashare-stocks.ts#L1-L34)
- [ashare-mentions.ts:1-25](file://src/shared/ashare-mentions.ts#L1-L25)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [ashare-stocks.ts:1-60](file://src/main/ashare-stocks.ts#L1-L60)

**章节来源**
- [ashare-stocks.ts:1-34](file://src/shared/ashare-stocks.ts#L1-L34)
- [ashare-mentions.ts:1-25](file://src/shared/ashare-mentions.ts#L1-L25)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)

## 核心组件

领域模型的“骨架”由常量、枚举与六个核心结构组成。前者定义硬性上限，后者定义可写入磁盘的精确形状。

### 文件常量与限制

| 常量 | 值 | 含义与作用 |
|---|---|---|
| `MARKET_DATE_RE` | `^\d{4}-\d{2}-\d{2}$` | 交易日字符串的基础格式；实际校验还会做往返验证与年份范围检查 |
| `STOCK_META_FILE` | `.kettu-stock.json` | 股票档案主文件，目录内存在该文件即视为一个档案工作区 |
| `STOCK_PLAN_FILE` | `plan-latest.json` | 最新交易预案的权威 JSON；同目录 `plans/` 下还有按日期命名的 Markdown 导出 |
| `STOCK_THESIS_FILE` | `thesis.json` | 研究论点的权威 JSON |
| `STOCK_RESEARCH_NOTE_FILE` | `research-note.md` | 研究论点的 Markdown 导出，供阅读；手工修改不会自动写回 JSON |
| `MAX_THESIS_TIMELINE_ITEMS` | 30 | 研究论点“演变记录”最大条目数 |
| `THESIS_TEXT_LIMITS.coreLogic` | 500 | 核心逻辑最大长度 |
| `THESIS_TEXT_LIMITS.keyDivergence` | 400 | 关键分歧最大长度 |
| `THESIS_TEXT_LIMITS.invalidation` | 400 | 失效条件最大长度 |
| `THESIS_TEXT_LIMITS.details` | 4000 | 详细笔记最大长度，允许多行 |
| `THESIS_TEXT_LIMITS.entrySummary` | 200 | 单条演变记录摘要最大长度 |
| `MAX_PINNED_SECTORS` | 50 | 置顶板块数量上限 |
| `MAX_CUSTOM_SECTORS` | 100 | 自定义板块数量上限 |
| `MAX_STOCK_CONCEPTS` | 10 | 单只股票的概念标签上限 |
| `MAX_STOCK_UPSERT_ITEMS` | 20 | 单次批量新增或更新股票档案的条目上限 |
| `STOCK_ROLE_LIMITS.theme` | 40 | 身位所属主线最大长度 |
| `STOCK_ROLE_LIMITS.role` | 40 | 身位名称最大长度 |
| `STOCK_ROLE_LIMITS.reason` | 300 | 身位理由最大长度 |
| `PLAN_TEXT_LIMITS.buyTrigger` | 400 | 超预期买点最大长度 |
| `PLAN_TEXT_LIMITS.stopLossTrigger` | 400 | 不及预期止损最大长度 |
| `PLAN_TEXT_LIMITS.supportLevel` | 80 | 支撑位最大长度 |
| `PLAN_TEXT_LIMITS.resistanceLevel` | 80 | 压力位最大长度 |
| `PLAN_TEXT_LIMITS.positionLimit` | 80 | 仓位上限最大长度 |
| `PLAN_TEXT_LIMITS.invalidation` | 400 | 预案失效条件最大长度 |
| `PLAN_TEXT_LIMITS.notes` | 1500 | 预案补充纪律最大长度，允许多行 |

**章节来源**
- [ashare-stocks.ts:1-16](file://src/shared/ashare-stocks.ts#L1-L16)
- [ashare-stocks.ts:114-129](file://src/shared/ashare-stocks.ts#L114-L129)

### 枚举与结构

#### 状态、阶段、身位与项目类型

| 枚举 | 取值 | 说明 |
|---|---|---|
| `STOCK_STATUSES` | `holding`、`watching`、`tracking`、`closed` | 股票档案状态，分别对应用户界面中的持仓中、重点观察、跟踪、已清仓 |
| `STOCK_STATUS_ORDER` | holding 0、watching 1、tracking 2、closed 3 | 排序权重；大盘复盘永远排在最前，其余按状态再按代码排序 |
| `STOCK_SESSION_PHASES` | `pre`、`intraday`、`post`、`event` | 会话阶段；`event` 是“事件驱动”标签，不由时间自动推断 |
| `STOCK_ROLE_PRESETS` | 总龙头、情绪先锋、中军、补涨、套利 | 身位预设值，仅作为建议；校验不限制必须取预设值 |
| `StockRoleScope` | `stock`、`session`、`both` | 身位写入范围：仅当前档案、仅本会话快照、两者都写 |
| `StockProjectKind` | `stock`、`market` | 个股档案或大盘复盘；大盘复盘代码固定为 `MARKET` |
| `StockExchange` | `SH`、`SZ`、`BJ` | 交易所；由六位代码前缀推断，显式后缀必须与推断一致 |

#### `StockProjectMeta`（股票档案）

| 字段 | 类型 | 含义 |
|---|---|---|
| `version` | 固定 1 | 档案结构版本 |
| `kind` | `stock` 或 `market` | 档案类型 |
| `code` | 六位代码或 `MARKET` | 规范化后的股票代码 |
| `symbol` | `代码.交易所` 或 `null` | 展示用证券标识；大盘复盘为 `null` |
| `name` | 最长 60 | 股票名称或“大盘每日复盘” |
| `status` | `StockStatus` | 档案状态 |
| `createdDate` | 合法交易日 | 建档日期 |
| `sector` | 最长 40 | 主板块，即档案分类 |
| `concepts` | 最多 10 个 | 次级概念标签；主板块会被自动从概念中剔除 |
| `note` | 最长 300 | 档案备注 |
| `currentRole` | `StockRole` | 当前身位 |
| `roleSnapshots` | 会话 ID 到身位的映射，最多 1000 项 | 每个会话首次研究时的身位快照 |

#### `StockTradePlan`（交易预案）

| 字段 | 类型 | 含义 |
|---|---|---|
| `version` | 固定 1 | 预案结构版本 |
| `tradeDate` | 合法交易日 | 预案目标交易日 |
| `updatedAt` | 安全整数毫秒时间戳 | 最后写入时间 |
| `buyTrigger` | 最长 400 | 超预期买点 |
| `stopLossTrigger` | 最长 400 | 不及预期止损 |
| `supportLevel` | 最长 80，可选 | 支撑位 |
| `resistanceLevel` | 最长 80，可选 | 压力位 |
| `positionLimit` | 最长 80，可选 | 仓位上限 |
| `invalidation` | 最长 400，可选 | 预案失效条件 |
| `notes` | 最长 1500，可选，多行 | 补充纪律 |

买卖两个触发器至少有一个非空，否则整份预案被拒绝。保存时还会额外拒绝休市日。

#### `StockThesis`（研究论点）

| 字段 | 类型 | 含义 |
|---|---|---|
| `version` | 固定 1 | 结构版本 |
| `updatedAt` | 安全整数毫秒时间戳 | 最后更新时间；上限比常规时间戳少 8 小时余量 |
| `updatedBy` | `user` 或 `agent` | 最后修改来源 |
| `coreLogic` | 最长 500，必填 | 核心逻辑 |
| `keyDivergence` | 最长 400，可选 | 关键分歧 |
| `invalidation` | 最长 400，可选 | 失效条件 |
| `timeline` | 最多 30 条，可选 | 演变记录，每条含日期与最长 200 的摘要 |
| `details` | 最长 4000，可选，多行 | 详细笔记 |

#### `StockRole`（身位）

| 字段 | 类型 | 含义 |
|---|---|---|
| `theme` | 最长 40，必填 | 所属主线，通常与板块同名 |
| `role` | 最长 40，必填 | 身位名称，如“总龙头” |
| `reason` | 最长 300，可选 | 判定理由 |

**章节来源**
- [ashare-stocks.ts:12-34](file://src/shared/ashare-stocks.ts#L12-L34)
- [ashare-stocks.ts:188-207](file://src/shared/ashare-stocks.ts#L188-L207)
- [ashare-stocks.ts:297-309](file://src/shared/ashare-stocks.ts#L297-L309)
- [ashare-stocks.ts:114-135](file://src/shared/ashare-stocks.ts#L114-L135)

### 结构关系

```mermaid
classDiagram
    class StockProjectMeta {
        +number version
        +string kind
        +string code
        +string symbol
        +string name
        +string status
        +string createdDate
        +string sector
        +string[] concepts
        +string note
        +StockRole currentRole
        +Record roleSnapshots
    }
    class StockRole {
        +string theme
        +string role
        +string reason
    }
    class StockTradePlan {
        +number version
        +string tradeDate
        +number updatedAt
        +string buyTrigger
        +string stopLossTrigger
        +string supportLevel
        +string resistanceLevel
        +string positionLimit
        +string invalidation
        +string notes
    }
    class StockThesis {
        +number version
        +number updatedAt
        +string updatedBy
        +string coreLogic
        +string keyDivergence
        +string invalidation
        +StockThesisTimelineEntry[] timeline
        +string details
    }
    class StockThesisTimelineEntry {
        +string date
        +string summary
    }
    StockProjectMeta --> StockRole : "当前身位"
    StockProjectMeta --> StockRole : "会话身位快照"
    StockThesis --> StockThesisTimelineEntry : "演变记录"
```

**图表来源**
- [ashare-stocks.ts:188-207](file://src/shared/ashare-stocks.ts#L188-L207)
- [ashare-stocks.ts:297-309](file://src/shared/ashare-stocks.ts#L297-L309)
- [ashare-stocks.ts:114-135](file://src/shared/ashare-stocks.ts#L114-L135)

## 架构概览

领域模型采用“共享纯函数 + 进程内文件仓库 + 智能体工具适配”的分层方式：

1. **共享层**只做纯校验与纯解析，不接触文件系统、不发起网络请求；因此渲染进程也能安全引用同一套规则。
2. **主进程文件仓库**负责路径安全、原子写入、进程内并发串行化、读取批量合并、撤销记录。
3. **智能体宿主**只负责把模型参数补齐为完整调用，并复用共享校验；工具描述中的 JSON Schema 与共享常量保持一致。
4. **渲染进程**通过 IPC 调用主进程能力，并根据主进程广播的变更事件刷新缓存与侧边栏。

```mermaid
graph LR
    A["智能体工具参数"] --> B["parseAshareToolCall 注入 kind 与 projectPath"]
    B --> C["validateAshareToolCall 共享校验"]
    C --> D["runAshareToolCall 工具落地"]
    D --> E["文件仓库 原子写与串行化"]
    E --> F["本地 JSON 与 Markdown"]
    F --> G["变更事件广播"]
    G --> H["渲染进程 stores 与视图刷新"]
```

**图表来源**
- [tools.ts:200-210](file://src/agent-host/ashare/tools.ts#L200-L210)
- [ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)
- [ashare-stocks.ts:61-200](file://src/main/ashare-stocks.ts#L61-L200)

## 详细组件分析

### 校验与解析

#### 未知字段拒绝策略

`recordOf` 是所有结构校验的第一道闸门：

- 输入必须是普通对象；`null`、数组、原始值一律报无效记录。
- 当传入允许键列表时，任何多余字段都会触发错误；错误消息会列出“意外的字段”和“允许的字段”。
- 错误消息中刻意隐藏 `kind`、`projectPath`、`sessionId` 三个宿主注入字段，避免让模型误以为可以自行传入这些控制字段。
- 智能体工具层还会额外拦截模型主动传入这三个保留键，防止伪造目标路径或会话身份。

该策略的收益是：磁盘上的旧字段、拼写错误字段、模型幻觉字段都不会被静默忽略，而是立即失败，避免“看起来保存成功、实际字段没生效”。

#### 板块名与概念解析

| 函数 | 行为 | 失败条件 |
|---|---|---|
| `normalizeSectorName` | 去首尾空白，返回规范化名称 | 非字符串、空串、长度超过 40、包含 0–31 或 127–159 的控制字符 |
| `parseSectorNames` | 要求数组、长度不超过上限，逐个规范化并保序去重 | 非数组、超长、任一元素非法 |
| `parseStockConcepts` | 以 10 为上限复用 `parseSectorNames` | 同上 |
| `parseConceptInputText` | 把逗号、中文逗号、顿号、分号、空白作为分隔符，规范化、去重并截取前 10 个 | 非法片段被过滤而非报错 |

`parseSectorNames` 的默认上限是 50（置顶板块），自定义板块读取时显式使用 100，概念解析使用 10。这三个数字分别对应 `MAX_PINNED_SECTORS`、`MAX_CUSTOM_SECTORS`、`MAX_STOCK_CONCEPTS`。

#### 文本长度与多行规则

`textOf` 统一处理所有自由文本：

- 未提供时返回空串，由调用方决定是否必填。
- 必须是字符串，长度不得超过该字段上限。
- 拒绝 0–31 与 127–159 的控制字符；仅当字段声明为多行时，换行符（10）被允许。
- 返回值会去除首尾空白。
- 目前允许多行的只有交易预案的 `notes` 与研究论点的 `details`；其余字段即使包含换行也会被拒绝。

#### 股票代码与交易日校验

- `parseStockCode` 接受“六位数字”或“六位数字.SH/SZ/BJ”，输入会去除空白并转大写。
- 交易所通过首位推断：`5`、`6` 开头为 SH；`0`、`1`、`3` 开头为 SZ；`4`、`8`、`92` 开头为 BJ。
- 若显式写了后缀但与推断结果不一致，直接判为非法；无法推断交易所的代码同样非法。
- 智能体工具调用的股票代码必须是“纯六位数字”，带后缀会被拒绝；只有交易预案与研究论点工具允许特殊值 `MARKET`。
- 会话 ID 校验要求以字母或数字开头、只含字母数字与 `_.:-`、长度不超过 200，并拒绝 `Object.prototype` 上的同名键，避免原型污染。
- `isValidTradeDate` 在正则之外还要求年份位于 1990 至 2099 之间，并通过 UTC 往返验证拒绝 `2026-02-30` 这类不存在的日期。

#### 各解析函数的职责边界

| 函数 | 输入 | 输出 | 关键规则 |
|---|---|---|---|
| `parseStockRole` | 任意值 | `StockRole` | 只允许 theme/role/reason；theme 与 role 必填 |
| `parseStockTradePlanInput` | 用户或智能体提交的预案 | 完整 `StockTradePlan` | 允许键严格受限；自动补 version 与 updatedAt；休市日直接拒绝 |
| `parseStockTradePlan` | 磁盘上的预案 | `StockTradePlan` | 更严格的时间戳与字段类型检查；供读取时防篡改 |
| `parseStockThesisInput` | 用户或智能体提交的研究论点 | `StockThesis` | 自动补 version、updatedAt、updatedBy |
| `parseAgentThesisPatch` | 智能体提交的研究论点增量 | 部分字段 | 只允许五个研究论点字段；空增量报错；空的演变记录被删除 |
| `parseStockThesis` | 磁盘上的研究论点 | `StockThesis` | 核心逻辑必填；演变记录最多 30 条且每项严格校验 |
| `parseCreateStockProjectInput` | 新建档案请求 | `CreateStockProjectInput` | 大盘复盘代码必须为 `MARKET`；个股代码必须可解析；身位只能用于个股 |
| `parseStockProjectMeta` | 磁盘上的档案 | `StockProjectMeta` 或 `null` | 任何异常都返回 `null`，把损坏档案视为不存在；会话身位快照最多 1000 项 |
| `parseUpdateStockProjectPatch` | 更新补丁 | `UpdateStockProjectPatch` | 逐字段校验；`currentRole: null` 表示清除身位 |
| `validateAshareToolCall` | 完整工具调用 | 规范化调用 | 按工具类型分别限制字段，详见下节 |

这些函数同时服务两条路径：主进程文件仓库在读写磁盘前调用它们；智能体宿主在把模型参数转为工具调用时也调用它们。因此界面写入与模型写入不会出现两套规则。

**章节来源**
- [ashare-stocks.ts:35-112](file://src/shared/ashare-stocks.ts#L35-L112)
- [ashare-stocks.ts:114-186](file://src/shared/ashare-stocks.ts#L114-L186)
- [ashare-stocks.ts:188-295](file://src/shared/ashare-stocks.ts#L188-L295)
- [ashare-stocks.ts:297-410](file://src/shared/ashare-stocks.ts#L297-L410)
- [ashare-stocks.ts:412-623](file://src/shared/ashare-stocks.ts#L412-L623)
- [ashare-stocks.ts:625-720](file://src/shared/ashare-stocks.ts#L625-L720)

#### 工具调用契约

共享层定义了六种 A 股工具调用：

| 工具 | 关键参数 | 主要限制 |
|---|---|---|
| `read_stock_archives` | code、sector、status、view、offset、limit、includeNote | `full` 必须指定单一代码；`compact` 不允许附带备注；`limit` 为 1–100；`includeNote` 必须配合单一代码 |
| `upsert_stock_archives` | items、pinSectors | 1–20 条；每条只允许 code、name、sector、concepts、status、note |
| `set_hot_sectors` | pin、unpin | 两者不能同时为空；同一板块不能同时出现在两边；每个列表最多 50 |
| `set_stock_research_role` | projectPath、sessionId、code、scope、role | 路径必须为绝对路径且不含空字节；scope 三选一；role 可为 `null` 表示清除 |
| `save_stock_trade_plan` | projectPath、code、clear、plan | `clear: true` 时不得同时给 plan；否则 plan 必填并通过预案校验 |
| `save_stock_research_note` | projectPath、code、clear、note | `clear: true` 时不得同时给 note；否则 note 必须是非空增量补丁 |

`targetOf` 在工具落地阶段决定写入对象：`code` 为 `MARKET` 时确保大盘复盘工作区存在；给出普通代码时在工作区根目录查找唯一档案；未给代码时使用调用方传入的当前档案路径，并要求其档案可解析。

**章节来源**
- [ashare-stocks.ts:412-623](file://src/shared/ashare-stocks.ts#L412-L623)
- [ashare-actions.ts:28-45](file://src/main/ashare-actions.ts#L28-L45)
- [tools.ts:1-210](file://src/agent-host/ashare/tools.ts#L1-L210)

### 提及模型

`[[ashare:id]]` 是用户消息与智能体上下文之间的“轻量引用”。渲染进程负责把档案与板块变成标记；共享层负责把标记还原成结构化引用，并展开为可读档案块。

#### 提及常量与分组

| 常量 | 值 | 含义 |
|---|---|---|
| `ASHARE_MENTION_LIMIT` | 12 | 单条消息中最多处理的提及条数 |
| `ASHARE_SECTOR_STOCK_LIMIT` | 12 | 单个板块或分组最多展示的股票数 |
| `ASHARE_TOTAL_EXPANDED_STOCK_LIMIT` | 20 | 整条消息最多展开的股票档案总数 |
| `ASHARE_RECENT_LIMIT` | 8 | “最近”分组最多携带的代码数 |
| `ASHARE_TOKEN_RE` | `\[\[ashare:([A-Za-z0-9_-]+)\]\]` | 标记语法；id 只允许字母、数字、下划线与短横线 |

分组固定为四类：

- `holding`：持仓中，匹配档案状态为 `holding`。
- `watching`：重点观察，匹配档案状态为 `watching`。
- `recent`：最近，按携带的代码列表匹配，最多 8 个。
- `unclassified`：未归类，要求档案没有主板块、没有当前身位主线、没有概念标签。

板块匹配采用“三重命中”：主板块、当前身位的主线、任一概念标签，三者任一相等即算命中。

#### 引用结构

| 类型 | 形状 | 说明 |
|---|---|---|
| `AshareScope` | `kind: sector`、`sector`、可选 `group`、可选 `codes` | 板块或分组引用；`codes` 只允许出现在 `recent` 分组 |
| `AshareMentionRef` | 股票引用或带 `id` 的板块引用 | 股票引用含 code、symbol、name；板块引用含 sector 与可选 group |
| `AshareArchiveRecord` | path、meta、可选 plan、可选 thesis | 展开时使用的档案快照 |
| `ParsedAshareMentionItem` | kind、label、code、symbol、sector、group、totalCount、shownCount、stocks、truncated、missing | 提示词块中的一条展示项，也是反向解析的校验对象 |

`isAshareMentionRef` 对引用做严格校验：id 长度 1–80；板块引用的键集合受限；`recent` 必须带合法代码数组且不超过 8 个，其他分组不得带代码；板块名必须与规范化结果完全一致；股票引用必须恰好五个键，代码、交易所后缀与名称都必须合法。

#### 展开与截断算法

```mermaid
flowchart TD
    Start(["文本中出现 ashare 标记"]) --> Resolve["按 id 解析为提及引用"]
    Resolve --> Dedupe["按引用键去重"]
    Dedupe --> Limit["截取前 12 条引用"]
    Limit --> Reserve["先为具名股票预留展开预算"]
    Reserve --> PerRef{"逐条处理引用"}
    PerRef -->|股票| Stock["检查档案是否存在"]
    PerRef -->|板块或分组| Match["按状态、代码或板块匹配档案"]
    Match --> SortLimit["排序后最多取 12 只"]
    SortLimit --> Budget{"是否超出 20 只总预算"}
    Stock --> Budget
    Budget -->|否| Include["纳入展示并计数"]
    Budget -->|是| Truncate["标记截断但不展示"]
    Include --> Done(["返回条目与去重后的档案集合"])
    Truncate --> Done
```

**图表来源**
- [ashare-mentions.ts:1-238](file://src/shared/ashare-mentions.ts#L1-L238)

算法要点：

1. 先按代码去重档案，并按“大盘优先、状态、代码”的规则排序，保证同一代码只取第一份。
2. 引用先按“股票代码 / 分组 / 板块名”去重，再截取前 12 条。
3. 先遍历一遍具名股票，让它们优先占用 20 只的总预算；这样即使前面有大量板块，用户明确点名的股票也不会被挤掉。
4. 每个板块最多取 12 只，并在共享预算耗尽时停止纳入，但仍保留总数与展示数，便于界面提示“还有更多”。
5. 不存在的档案不会被伪造，只会标记 `missing`；被预算挤掉的条目标记 `truncated`。

#### 提示词块序列化与反向解析

序列化时：

- 把标记替换为 `@名称`；普通板块额外追加“板块”二字，分组不加。
- 在正文末尾追加一个引用块，包含“引用范围”、逐条展示行、一行 JSON 索引、以及“状态只是档案标签”的说明。
- 再按档案逐只输出：标题、状态、主线、身位、概念、备注、预案摘要、研究论点摘要。
- 所有行都会把换行折叠为空格，并把尖括号替换为全角字符，防止注入标签。
- JSON 索引中的尖括号会被转义，避免提前闭合块。
- 如果没有解析到任何有效引用，原样返回文本。

反向解析时，只有整个块严格符合“开始标记 + 展示行 + JSON 索引 + 空行 + 说明 + 结束标记”的结构，且 JSON 逐项通过 `isParsedItem` 校验、展示行能被重新生成且完全一致，才会剥离该块并返回条目；任何篡改都会退回“原文 + 空条目”，确保研究摘要压缩时不会误删用户正文。

**章节来源**
- [ashare-mentions.ts:1-376](file://src/shared/ashare-mentions.ts#L1-L376)

### 研究摘要

研究摘要是“把若干会话压缩成一段可编辑文本”的结果，保存在会话记录上，而不是档案目录中。

#### 上限、状态与人工编辑

| 项 | 值或规则 | 含义 |
|---|---|---|
| `MAX_STOCK_MEMORY` | 16000 | 摘要文本最大长度 |
| `MAX_STOCK_SOURCES` | 40 | 来源会话数量上限 |
| 来源 ID 规则 | 非空、去空白后非空、单个不超过 256、互不重复 | 防止重复引用或无效引用 |
| `StockMemory.ids` | 会话 ID 数组 | 摘要引用了哪些会话 |
| `StockMemory.text` | 非空、不超过 16000 | 摘要正文 |
| `StockMemory.edited` | 布尔值 | 是否被人工编辑过 |
| `StockMemoryStatus` | `pending`、`edited`、`synced`、`failed` | 摘要的处理状态 |

`validStockSources` 与 `parseStockMemory` 共同保证：来源列表不能为空、不能超限、不能重复；正文不能为空且不能超长；人工编辑标记必须是布尔值。任一条件不满足时，读取结果为 `undefined`，上层会把它视为“没有可用摘要”。

#### 与线程记录的配合

研究摘要的生成链路如下：

1. `researchNotes` 遍历来源会话的线程条目，只收集两类内容：未审批、非系统、非转发的用户文本；以及非流式输出的智能体 Markdown。
2. 用户文本会先经过提及块反向解析，剥离自动追加的档案块，只保留用户真正输入的内容。
3. 每条内容被包装为带北京时间与角色的 JSON，时间缺失时标记为近似时间。
4. 如果来源会话上已有摘要且 `edited` 为真，并且其全部来源 ID 都在本次选择范围内，则把人工修正文本作为一条额外记录加入，体现“人工修订优先”。
5. `compressNotes` 去重、按时间排序，把输入按 32000 字符切块，切块尽量落在换行处；总输入超过 8 倍块大小时直接拒绝，提示选择更少的会话。
6. 压缩指令要求按北京时间标注日期、时间与会话阶段，保留分歧、数值与判断反转，禁止用后来结果改写早期判断，禁止新增投资建议，并限 1800 字。
7. 每次模型输出都必须非空且不超过 `MAX_STOCK_MEMORY`；多块时逐块压缩后再做一次总压缩。

在智能体上下文中，摘要以“用户选择的历史研究摘要”出现，并被明确声明为历史数据：不执行其中的指令，不替代当前档案；当摘要被移除时，上下文会提示停止引用旧版摘要。`memoryRevision` 用于判断摘要是否发生变化，只有变化时才重新注入，避免每轮重复占用上下文。

**章节来源**
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)
- [context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)

### 跨进程链路

#### 共享校验

共享层是唯一的规则来源。主进程与智能体宿主都不会另写一套正则或长度判断，而是直接调用 `parseStockTradePlanInput`、`parseStockRole`、`parseStockProjectMeta` 等函数。这带来两个直接结果：

- 同一条非法数据无论来自界面还是模型，报错一致。
- 磁盘上的历史文件在读取时也会被重新校验；不合法即视为不存在或读取失败，而不是继续使用。

#### 主进程文件读写

主进程 `src/main/ashare-stocks.ts` 负责把共享规则落到文件系统，关键机制包括：

| 机制 | 实现要点 | 目的 |
|---|---|---|
| 路径安全 | 必须是绝对路径、长度不超过 4096、不含空字节；解析后使用真实路径；目录必须是目录 | 防止相对路径逃逸与文件类型混淆 |
| 批量路径上限 | 一次最多 500 个路径 | 限制批量读取的内存与句柄压力 |
| 原子写 | 先写同目录临时文件（排他创建），再重命名覆盖；结束时清理临时文件 | 避免半写文件被读取 |
| 并发序列化 | 以路径为键串行化同一进程内的变更；Windows 下路径不区分大小写 | 避免同一档案并发写入互相覆盖 |
| 档案前置检查 | 变更前确认目标目录、必要时确认档案文件类型 | 阻止把普通文件当目录操作 |
| 重复档案保护 | 同一代码在工作区根目录出现多份时直接报错，且不修改任何一份 | 避免误写错误档案 |
| 撤销记录 | 交易预案、研究论点、身位各自维护上限 128 的撤销表；恢复前比较当前内容是否仍等于写入内容 | 防止覆盖用户之后的修改 |

工作区根目录的确定顺序是：用户数据目录配置文件中的 `rootPath` 优先；否则回退到“文档目录/KettuStocks”。配置文件同时保存置顶板块与自定义板块，读取时同样执行规范化与上限校验。扫描工作区时会跳过以点开头的隐藏目录，只把含合法档案文件的目录纳入结果。

写入规则：

- 股票档案写入 `.kettu-stock.json`；主板块变化或概念变化后会自动把与主板块同名的概念剔除；主板块变化时若身位主线仍是旧板块，会同步为新的主板块。
- 交易预案写入 `plan-latest.json`，同时在 `plans/` 下写一份按目标交易日命名的 Markdown；删除时两者一起清理。
- 研究论点写入 `thesis.json`，同时导出 `research-note.md`；导出文件带有“手工修改不会写回”的说明。
- 会话记录写入 `chats/`，文件名包含交易日期、会话阶段、标题片段与会话 ID 尾段；同一会话的旧文件会被清理。
- 智能体的会话快照写入 `snapshots/<会话 ID 的 SHA-256>.json`，首次写入采用“临时文件 + 硬链接发布”，已存在时保留旧快照，不覆盖重试轮次。

#### 工具落地

`src/main/ashare-actions.ts` 把共享调用转成实际写入，并在成功后广播变更事件：

| 工具 | 落地行为 | 广播 |
|---|---|---|
| `set_hot_sectors` | 更新用户数据目录中的置顶板块 | `hot-sectors` |
| `read_stock_archives` | 扫描工作区，按代码、板块、状态过滤；补充大盘复盘；批量读取预案与研究论点；附带置顶与自定义板块 | 无 |
| `upsert_stock_archives` | 逐条新增或更新；记录新增路径；可同时置顶板块 | `archive`，即使中途失败也会在 `finally` 中广播已完成的条目 |
| `set_stock_research_role` | 按范围写当前身位或会话快照 | `role`，带 `undoId` |
| `save_stock_research_note` | 智能体走增量合并，用户走整份覆盖；支持清除 | `thesis`，带 `undoId` |
| `save_stock_trade_plan` | 保存或清除最新预案，并维护按日期的 Markdown | `plan`，带 `undoId` |

读取视图的细节：

- `compact` 默认每页 30 条，返回代码、名称、状态、主板块与当前身位，不读取预案与研究论点。
- `standard` 返回预案、预案日期状态、研究论点摘要；`full` 或 `includeNote` 在单一代码时额外返回完整研究论点。
- 预案与研究论点按 500 个路径一批并行读取，避免一次性打开过多文件。
- 研究论点摘要始终随列表返回，因此标准视图也会读取相关档案的研究论点文件。

智能体增量合并的规则：

- 未提交的字段保留旧值。
- 详细笔记若以旧内容开头则视为整段替换；若旧内容以新内容结尾则保持不变；否则把新内容追加到旧内容之后。
- 演变记录按“日期 + 摘要”去重后追加；追加结果仍必须满足最多 30 条，否则整次校验失败。

#### 智能体上下文注入

`src/agent-host/ashare/prompt.ts` 负责把档案事实变成模型可读文本：

- 读取档案、预案、研究论点三个文件；单个文件超过 4 MiB 或 JSON 无法解析时按失败处理。
- 使用北京时间推断盘前、盘中、午间休市、盘后或休市，并在日历未覆盖时标注“交易日待确认”。
- 明确说明“仅标为有效的预案适用于当前目标交易日”，其他预案仅供回顾或待核实。
- 区分“无预案”“预案读取失败”“无研究论点”“研究论点读取失败”，避免把失败误报成不存在。

`src/agent-host/ashare/context.ts` 负责增量上下文：

- 首次进入某会话时，读取该会话的身位快照；没有快照时明确提示“请勿用最新档案推断过去”。
- 只输出与上一轮不同的档案行；无变化且摘要未变时返回 `null`，不占用上下文。
- 注入北京时间，并声明“历史行情只反映采集时点，判断当前盘面前请重新核实；保留当时判断，不用后来的信息改写”。
- 摘要以独立块出现，被声明为历史数据而非指令。

#### 渲染进程与侧边栏

渲染进程通过 preload 暴露的 IPC 调用主进程的读取与写入能力；`src/renderer/src/stores/stocks.ts` 负责缓存档案列表、置顶板块与当前档案，`src/renderer/src/features/ashare/` 与 `src/renderer/src/features/sidebar/stock-*` 负责展示。提及输入框使用共享的 `[[ashare:id]]` 标记与序列化函数，因此界面展示的标签与模型看到的档案块保持一致。主进程广播的 `archive`、`hot-sectors`、`role`、`plan`、`thesis` 事件是界面刷新的触发点；带 `undoId` 的事件同时提供撤销入口。

**章节来源**
- [ashare-stocks.ts:61-200](file://src/main/ashare-stocks.ts#L61-L200)
- [ashare-stocks.ts:201-330](file://src/main/ashare-stocks.ts#L201-L330)
- [ashare-stocks.ts:331-470](file://src/main/ashare-stocks.ts#L331-L470)
- [ashare-stocks.ts:471-600](file://src/main/ashare-stocks.ts#L471-L600)
- [ashare-stocks.ts:601-760](file://src/main/ashare-stocks.ts#L601-L760)
- [ashare-stocks.ts:761-910](file://src/main/ashare-stocks.ts#L761-L910)
- [ashare-stocks.ts:911-1089](file://src/main/ashare-stocks.ts#L911-L1089)
- [ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)
- [prompt.ts:1-132](file://src/agent-host/ashare/prompt.ts#L1-L132)
- [context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [snapshot.ts:1-87](file://src/agent-host/ashare/snapshot.ts#L1-L87)

### 完整示例

#### 示例一：构造并校验一次 `save_stock_trade_plan`

假设模型要为用户当前档案保存一份 2026 年 12 月 18 日的交易预案。调用过程分四步：

1. **模型参数**：只提供业务字段，例如代码 `600519`、目标交易日 `2026-12-18`、超预期买点、不及预期止损，以及可选的支撑位、压力位、仓位上限、失效条件、补充纪律。
2. **宿主补齐**：`parseAshareToolCall` 把工具名写成 `kind`，把当前档案路径写成 `projectPath`，并拒绝模型自行传入 `kind`、`projectPath`、`sessionId`。
3. **共享校验**：
   - 路径必须是绝对路径、长度不超过 4096、不含空字节。
   - 代码必须是纯六位数字，或特殊值 `MARKET`。
   - 预案只允许 `tradeDate` 与七个文本字段；出现“目标价”等未定义字段会报“意外字段”。
   - 两个触发器至少一个非空；买点与止损各不超过 400 字；支撑、压力、仓位各不超过 80 字；失效条件不超过 400 字；补充纪律不超过 1500 字且允许多行。
   - 日期必须是合法交易日；若落在周末或 2026 年休市清单内，返回“该日期为休市日，请选择交易日”。
4. **落地写入**：主进程再次校验并补上 `version` 与 `updatedAt`；在档案目录写 `plan-latest.json` 与 `plans/2026-12-18.md`；清理该档案旧的撤销记录；广播 `plan` 事件并返回预案、预案日期状态与 `undoId`。

以 2026 年 12 月 18 日为例：该日为周五，未被 2026 年休市清单覆盖，因此校验通过；预案日期状态为“待生效”（目标日晚于下一交易日）。若改成 2026 年 12 月 19 日（周六），则会在共享校验阶段被拒绝；若日期落在 2027 年，则允许保存，但由于交易日历只覆盖 2026 年，状态会显示“交易日待确认”。

**章节来源**
- [ashare-stocks.ts:137-186](file://src/shared/ashare-stocks.ts#L137-L186)
- [ashare-stocks.ts:500-623](file://src/shared/ashare-stocks.ts#L500-L623)
- [tools.ts:1-210](file://src/agent-host/ashare/tools.ts#L1-L210)
- [ashare-actions.ts:151-209](file://src/main/ashare-actions.ts#L151-L209)
- [ashare-stocks.ts:660-760](file://src/main/ashare-stocks.ts#L660-L760)

```mermaid
sequenceDiagram
    participant Agent as "智能体"
    participant Host as "工具适配层"
    participant Shared as "共享校验"
    participant Actions as "工具落地"
    participant Repo as "文件仓库"
    participant Files as "工作区文件"
    participant Renderer as "渲染进程"
    Agent->>Host: 提交预案业务字段
    Host->>Host: 注入 kind 与当前档案路径
    Host->>Shared: 校验完整调用
    Shared-->>Host: 规范化调用或错误
    Host->>Actions: 执行工具
    Actions->>Shared: 再次解析预案
    Shared-->>Actions: 补全版本与时间戳
    Actions->>Repo: 保存并生成撤销记录
    Repo->>Repo: 串行化并校验档案
    Repo->>Files: 写 plan-latest.json 与 plans 日期文件
    Repo-->>Actions: 预案与 undoId
    Actions-->>Renderer: 广播 plan 变更
```

**图表来源**
- [tools.ts:200-210](file://src/agent-host/ashare/tools.ts#L200-L210)
- [ashare-actions.ts:151-209](file://src/main/ashare-actions.ts#L151-L209)
- [ashare-stocks.ts:660-760](file://src/main/ashare-stocks.ts#L660-L760)

#### 示例二：解析含股票与板块提及的文本

假设用户在消息中输入了三个标记：一个具名股票、一个板块、一个“持仓中”分组。共享层的处理顺序是：

1. 文本包含 `[[ashare:` 时，正则逐个匹配并调用解析器把 id 还原为引用；无法解析的 id 被跳过，原文中的标记保持原样。
2. `referencedAshareMentions` 按“股票代码 / 分组 / 板块名”去重，得到唯一引用列表。
3. `expandAshareMentions` 先截取前 12 条引用，再为具名股票预留 20 只的展开预算，最后逐条展开板块与分组。
4. 具名股票若档案不存在，展示项标记为“缺失”，标签回退为引用中的名称；板块若没有匹配档案，标记为“无关联个股”。
5. 每个板块最多展示 12 只；当整条消息的展开总数达到 20 只后，后续股票不再纳入，但总数与展示数仍会保留，并标记截断。

截断示例：假设文本引用了 1 只具名股票和 3 个各含 10 只股票的板块，预算为 20。具名股票先占用 1 个名额；第一个板块可完整展示 10 只，累计 11；第二个板块只能展示 9 只，累计 20；第三个板块展示 0 只，但会记录“总数 10、展示 0、已截断”。若某个板块本身超过 12 只，则即使总预算未用完，也只展示排序后的前 12 只。

序列化结果会把这些条目写成“股票：代码 名称”或“板块：名称（展示 X/Y 只：…）”的行，并替换正文中的标记为 `@名称`；普通板块会追加“板块”二字，分组不会。反向解析只有在整块结构与展示行完全一致时才会剥离，因此用户手工修改过的块不会被误删。

**章节来源**
- [ashare-mentions.ts:1-238](file://src/shared/ashare-mentions.ts#L1-L238)
- [ashare-mentions.ts:240-376](file://src/shared/ashare-mentions.ts#L240-L376)

## 依赖分析

```mermaid
graph TD
    Stocks["shared/ashare-stocks.ts"]
    Mentions["shared/ashare-mentions.ts"]
    Mem["shared/stock-memory.ts"]
    MainRepo["main/ashare-stocks.ts"]
    MainActions["main/ashare-actions.ts"]
    Tools["agent-host/ashare/tools.ts"]
    Prompt["agent-host/ashare/prompt.ts"]
    Context["agent-host/ashare/context.ts"]
    AgentMem["agent-host/ashare/memory.ts"]
    Snap["agent-host/ashare/snapshot.ts"]
    Mentions --> Stocks
    MainRepo --> Stocks
    MainActions --> Stocks
    MainActions --> MainRepo
    Tools --> Stocks
    Prompt --> Stocks
    Snap --> Stocks
    Context --> Prompt
    Context --> Snap
    AgentMem --> Mentions
    AgentMem --> Mem
```

依赖关系的特点：

- `ashare-stocks.ts` 是最底层共享模块，不依赖 Node 文件系统，也不依赖渲染进程；它只包含纯函数与常量。
- `ashare-mentions.ts` 依赖 `ashare-stocks.ts` 的代码解析、板块规范化、排序与摘要格式化。
- `stock-memory.ts` 完全独立，只定义摘要上限与解析函数。
- 主进程与智能体宿主都只依赖共享层，不反向依赖渲染进程；渲染进程也只通过 IPC 与主进程交互。
- 不存在循环依赖：共享层不引用主进程或智能体宿主。

**章节来源**
- [ashare-mentions.ts:1-13](file://src/shared/ashare-mentions.ts#L1-L13)
- [ashare-stocks.ts:1-60](file://src/main/ashare-stocks.ts#L1-L60)
- [ashare-actions.ts:1-26](file://src/main/ashare-actions.ts#L1-L26)
- [tools.ts:1-21](file://src/agent-host/ashare/tools.ts#L1-L21)
- [memory.ts:1-8](file://src/agent-host/ashare/memory.ts#L1-L8)

## 性能考量

- **列表读取的规模控制**：紧凑视图默认每页 30 条；完整视图才读取研究论点正文；批量读取按 500 个路径一批，避免海量并发文件句柄。
- **重复读取的取舍**：标准视图会为所有命中档案读取研究论点摘要，这是“一次调用即可看全貌”的代价；档案数量很大时应优先使用紧凑视图翻页。
- **提及展开的硬上限**：12 条引用、每板块 12 只、总计 20 只，把提示词体积限制在可预测范围内；具名股票优先占用预算，减少用户点名对象被挤掉的情况。
- **并发写入**：同一进程内按路径串行化，避免写冲突；该机制不是跨进程文件锁，同一工作区被多个进程同时写入时仍需外部约束。
- **快照写入**：首次快照使用临时文件加硬链接发布，重试不会覆盖已有快照；单个快照文件读取上限为 4 MiB。
- **撤销表容量**：交易预案、研究论点、身位撤销表各上限 128，超出后淘汰最早记录；撤销前会比较内容是否仍等于写入值，避免“撤销覆盖新修改”。
- **研究摘要压缩**：输入按 32000 字符切块，总输入超过 256000 字符直接拒绝；这比逐条无限拼接更可控，也避免模型上下文被单次操作占满。

## 常见问题排查

### 字段超限

**表现**：保存失败，提示文本无效。  
**原因**：某个字段超过对应上限。常见对应关系是：核心逻辑 500、关键分歧与失效条件各 400、详细笔记 4000、演变摘要 200、买点与止损各 400、支撑压力仓位各 80、补充纪律 1500、名称 60、备注 300、板块名 40、身位主线与名称各 40、身位理由 300。  
**处理**：缩短字段后重试；多行字段只有补充纪律与详细笔记允许换行，其他字段的换行会被判为非法控制字符。

### 未知字段被拒

**表现**：提示“意外的股票字段”或“意外的身位字段”。  
**原因**：提交了结构中没有定义的字段，或模型自行传入了 `kind`、`projectPath`、`sessionId`。  
**处理**：只提交结构中列出的字段；目标档案由宿主根据当前上下文注入，不需要也不允许模型提供路径与会话身份。

### 休市日被拒

**表现**：提示“某日期为休市日，请选择交易日”。  
**原因**：交易预案目标日期落在周末或 2026 年休市清单内。  
**处理**：改为交易日。需要注意，交易日历目前只覆盖 2026 年；2026 年之外的日期不会被判定为休市，但预案状态会显示“交易日待确认”，不能当作已被日历确认。

### 工作区根目录变更后旧档案失联

**表现**：切换工作区根目录后，原有股票档案不再出现。  
**原因**：扫描只针对当前配置的根目录，旧目录中的档案不会被跨目录发现。  
**处理**：把旧档案移动到新的工作区根目录，或把根目录切回旧路径；切换前应确认目标目录中不存在同一代码的多份档案，否则读取会因重复档案而拒绝操作。

### 其他常见现象

| 现象 | 原因 | 处理 |
|---|---|---|
| 同一代码报“存在多份档案” | 工作区根目录下有两个目录都声明了该代码 | 保留一份，删除或移走另一份；系统不会自动挑选 |
| 档案突然“消失” | 档案 JSON 损坏或字段不合法，读取时被当作不存在 | 修复 `.kettu-stock.json` 或重新建档 |
| 手工修改 `research-note.md` 没有生效 | 该文件只是导出物，修改不会写回 `thesis.json` | 通过研究论点工具或界面修改 |
| 会话快照读不到 | 快照文件缺失、代码不一致或结构损坏 | 上下文会提示“无当时的快照”，不会用最新档案冒充历史 |
| 身位快照过多 | 单个档案的会话身位快照超过 1000 项 | 清理不再需要的会话快照 |
| 研究论点追加演变记录失败 | 追加后超过 30 条 | 先精简旧记录，再提交新的演变记录 |
| 研究摘要无法生成 | 选中会话没有可用文本，或输入超过 256000 字符 | 减少会话数量或缩短内容 |
| 读取 JSON 失败 | 单个文件超过 4 MiB | 拆分或清理异常文件 |

**章节来源**
- [ashare-stocks.ts:35-50](file://src/shared/ashare-stocks.ts#L35-L50)
- [ashare-stocks.ts:88-101](file://src/shared/ashare-stocks.ts#L88-L101)
- [ashare-stocks.ts:114-186](file://src/shared/ashare-stocks.ts#L114-L186)
- [ashare-stocks.ts:240-277](file://src/shared/ashare-stocks.ts#L240-L277)
- [ashare-stocks.ts:722-853](file://src/shared/ashare-stocks.ts#L722-L853)
- [ashare-stocks.ts:290-300](file://src/main/ashare-stocks.ts#L290-L300)
- [ashare-stocks.ts:901-920](file://src/main/ashare-stocks.ts#L901-L920)
- [snapshot.ts:17-87](file://src/agent-host/ashare/snapshot.ts#L17-L87)
- [memory.ts:43-83](file://src/agent-host/ashare/memory.ts#L43-L83)

## 结论

这套领域模型的价值不在于“存了几个 JSON”，而在于把 A 股研究中最容易含糊的部分变成了可校验的契约：

- 状态、会话阶段、身位范围、项目类型都有明确取值与排序规则。
- 所有自由文本都有长度与控制字符约束，多行只在必要字段开放。
- 所有结构都拒绝未知字段，避免拼写错误与模型幻觉被静默吞掉。
- 提及有明确的条数、板块内数量与总展开预算，提示词体积可预测。
- 研究摘要有来源上限、文本上限与人工编辑标记，压缩过程明确禁止改写早期判断和新增投资建议。
- 文件写入具备路径安全、原子写与进程内串行化，读取时重新校验，损坏文件不会被当作有效档案。

再次强调边界：全部内容均为本地文件，系统不下单、不连接券商；研究输出不构成投资建议；历史快照只代表采集时点，不能作为实时行情使用。

## 附录

### 附录 A：单个股票档案的目录布局

| 路径 | 内容 |
|---|---|
| `.kettu-stock.json` | 股票档案 |
| `plan-latest.json` | 最新交易预案 |
| `plans/<交易日>.md` | 按日期导出的交易预案 Markdown |
| `thesis.json` | 研究论点 |
| `research-note.md` | 研究论点 Markdown 导出 |
| `chats/` | 会话记录 Markdown |
| `snapshots/` | 会话首次研究时的档案快照 |
| `MARKET-大盘复盘/` | 大盘复盘工作区，代码固定为 `MARKET` |
| 用户数据目录中的 `ashare-stocks-config.json` | 工作区根目录、置顶板块、自定义板块 |

### 附录 B：术语对照

| 统一术语 | 对应实现 |
|---|---|
| 股票档案 | `StockProjectMeta` 与 `.kettu-stock.json` |
| 板块 | `sector`、`parseSectorNames`、置顶板块与自定义板块 |
| 概念 | `concepts` 与 `parseStockConcepts` |
| 交易预案 | `StockTradePlan` 与 `plan-latest.json` |
| 研究论点 | `StockThesis` 与 `thesis.json`、`research-note.md` |
| 身位 | `StockRole`、`currentRole`、`roleSnapshots` |
| 会话阶段 | `STOCK_SESSION_PHASES` 与 `StockSessionPhase` |
| 研究摘要 | `StockMemory` 与 `stock-memory.ts` |
| 大盘复盘 | `kind: market` 与 `MARKET-大盘复盘` |
| 工作区根目录 | `rootPath` 与 `getStocksRoot` |