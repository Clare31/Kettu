# A 股 Agent 集成：上下文注入、研究快照与工具链

<cite>
**本文引用的文件**
- [context.ts](file://src/agent-host/ashare/context.ts)
- [prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [memory.ts](file://src/agent-host/ashare/memory.ts)
- [tools.ts](file://src/agent-host/ashare/tools.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-mentions.ts（渲染层）](file://src/renderer/src/features/ashare/ashare-mentions.ts)
</cite>

> 研究输出仅供研究参考，不构成投资建议。

## 目录

1. [引言与范围](#引言与范围)
2. [术语基线](#术语基线)
3. [模块位置与 Agent Host 装配](#模块位置与-agent-host-装配)
4. [上下文注入链路](#上下文注入链路)
5. [快照机制](#快照机制)
6. [工具链](#工具链)
7. [跨进程数据流](#跨进程数据流)
8. [研究摘要](#研究摘要)
9. [本地文件与边界](#本地文件与边界)
10. [合规与安全边界](#合规与安全边界)
11. [排障指引](#排障指引)
12. [交叉引用](#交叉引用)
13. [结语](#结语)

## 引言与范围

A 股能力在 Kettu 中并不是一个独立的后端服务，而是由「本地档案文件 + 共享校验层 + Agent Host 上下文与工具 + 主进程文件仓库 + 渲染层界面」共同组成的一条闭环。本章从 Agent Host 的视角出发，说明三件事：

- Agent 在每一轮对话中究竟「看到」了哪些 A 股信息，这些信息如何从工作区根目录的本地文件聚合、裁剪并注入上下文；
- Agent 通过哪些工具写回档案、预案、身位与研究论点，工具参数如何被校验，结果如何落到本地文件并广播给界面；
- 研究快照与研究摘要在其中扮演什么角色，为什么历史判断不允许被后来的信息改写。

本章是「索引与链路说明」性质：界面布局、交互细节、档案列表样式、会话条与对话框等内容，请参阅 A 股功能技术设计专章；字段级数据模型请参阅数据模型章；路径与会话标识的安全约束请参阅安全章；常见错误请参阅排障章。

> 研究输出仅供研究参考，不构成投资建议。

## 术语基线

A 股相关的全部术语以中文优先，文档、界面文案与提示词中不混用英文别称；代码标识符、常量名与文件名保持英文原样。下表给出统一口径。

| 中文术语 | 主要代码标识符 | 含义与承载位置 |
| --- | --- | --- |
| 股票档案 | `StockProjectMeta`、`STOCK_META_FILE`（`.kettu-stock.json`） | 一只个股或一个大盘工作区的元数据，位于工作区根目录下的档案目录中 |
| 工作区根目录 | `StocksRootInfo.rootPath`、`isDefault` | 存放全部档案目录的本地根目录，可由用户选择 |
| 板块 | `sector`、`pinnedSectors`、`MAX_PINNED_SECTORS`、`MAX_CUSTOM_SECTORS` | 档案的主交易题材；可置顶或自定义，用于侧边栏与提及候选 |
| 概念 | `concepts`、`MAX_STOCK_CONCEPTS` | 板块之外的次级题材或行业标签 |
| 交易预案 | `StockTradePlan`、`STOCK_PLAN_FILE`（`plan-latest.json`） | 面向某一目标交易日的条件化计划，含买点、止损、支撑压力、仓位与失效条件 |
| 研究论点 | `StockThesis`、`STOCK_THESIS_FILE`（`thesis.json`） | 长期核心逻辑、关键分歧、失效条件、时间线与详细笔记 |
| 身位 | `StockRole`、`currentRole`、`roleSnapshots`、`STOCK_ROLE_PRESETS` | 个股在题材中的角色定位，如总龙头、情绪先锋、中军、补涨、套利 |
| 会话阶段 | `StockSessionPhase`、`inferBeijingSessionPhase` | 盘前、盘中、盘后、事件等阶段标记，用于会话归档与提示词描述 |
| 研究摘要 | `StockMemory`、`MAX_STOCK_MEMORY`、`MAX_STOCK_SOURCES` | 由选定会话压缩得到的可编辑长期摘要，含来源会话列表与编辑标记 |
| 大盘复盘 | `kind: 'market'`、`code: 'MARKET'`、`MARKET` 工具目标 | 大盘工作区及其盘后复盘内容，与个股档案共用同一套文件结构 |
| 提及令牌 | `[[ashare:<id>]]`、`ASHARE_TOKEN_RE` | 在输入框中引用股票、板块或分组的内联令牌，发送后被展开为可引用档案 |

补充口径：

- 档案状态统一为「持仓中、重点观察、跟踪、已清仓」，对应 `holding`、`watching`、`tracking`、`closed`；界面与提示词只使用中文状态名。
- 提及分组统一为「持仓中、重点观察、最近、未分类」，对应 `holding`、`watching`、`recent`、`unclassified`。
- 大盘相关表述统一为「大盘复盘」「大盘工作区」，不使用其他英文别称。
- 预案状态统一为「有效、待生效、已过目标日、交易日待确认、休市日，预案不适用」，由 `PLAN_STATUS_LABELS` 提供。

**章节来源**
- [ashare-stocks.ts:1-19](file://src/shared/ashare-stocks.ts#L1-L19)
- [ashare-stocks.ts:31-38](file://src/shared/ashare-stocks.ts#L31-L38)
- [ashare-stocks.ts:126-193](file://src/shared/ashare-stocks.ts#L126-L193)
- [ashare-stocks.ts:200-308](file://src/shared/ashare-stocks.ts#L200-L308)
- [ashare-stocks.ts:779-812](file://src/shared/ashare-stocks.ts#L779-L812)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [ashare-mentions.ts:11-49](file://src/shared/ashare-mentions.ts#L11-L49)

## 模块位置与 Agent Host 装配

A 股能力横跨五个进程或层次，各自职责清晰：

| 层次 | 主要位置 | 职责 |
| --- | --- | --- |
| Agent Host | `src/agent-host/ashare/context.ts`、`prompt.ts`、`snapshot.ts`、`tools.ts`、`memory.ts` | 组装每轮上下文、维护历史快照、暴露工具定义、生成研究摘要 |
| 共享层 | `src/shared/ashare-stocks.ts`、`ashare-mentions.ts`、`stock-memory.ts` | 类型、常量、解析与校验、提及令牌、摘要约束，被主进程与渲染层共同复用 |
| 主进程 | `src/main/ashare-stocks.ts`、`src/main/ashare-actions.ts` | 档案目录与本地文件的读写仓库；工具的执行落地；变更事件广播 |
| 预加载桥 | `src/preload` 中的 `window.kettu.ashareStocks` | 把渲染层的档案、预案、论点、置顶板块等请求转为主进程调用 |
| 渲染层 | `src/renderer/src/features/ashare/`、`features/sidebar/stock-*`、`stores/stocks.ts` | 提及菜单、研究摘要对话框、会话条、档案侧边栏与本地缓存 |

Agent Host 的装配入口是 `src/agent-host/host.ts`。A 股子服务在该文件的会话装配段接入，装配关系体现为四个接入点：

- 会话开始或新一轮对话时，把工作区路径、会话 ID、是否首轮、上一轮上下文状态、研究摘要及其版本号交给 `prepareStockContext`，由它返回本轮的注入文本与新的状态；
- 把 `ASHARE_TOOLS` 注册进工具清单，并把 `parseAshareToolCall` 作为该组工具的入参解析器，解析器会自动注入当前工作区路径与会话 ID；
- 工具实际执行落在主进程的 A 股动作模块，Agent Host 只负责把规范化后的调用交给执行方并回传结果；
- 生成研究摘要时，使用当前会话模型回调作为 `ask` 函数，调用 `compressNotes`。

```mermaid
graph TB
    subgraph Renderer["渲染层"]
        R1["features/ashare 提及与摘要"]
        R2["features/sidebar/stock-* 档案列表"]
        R3["stores/stocks.ts 本地缓存"]
    end
    subgraph Preload["预加载桥"]
        P1["window.kettu.ashareStocks"]
    end
    subgraph Main["主进程"]
        M1["ashare-stocks.ts 文件仓库"]
        M2["ashare-actions.ts 工具落地"]
    end
    subgraph Host["Agent Host"]
        H0["host.ts 会话装配"]
        H1["ashare/context.ts"]
        H2["ashare/prompt.ts"]
        H3["ashare/snapshot.ts"]
        H4["ashare/tools.ts"]
        H5["ashare/memory.ts"]
    end
    subgraph Shared["共享层"]
        S1["ashare-stocks.ts 类型与校验"]
        S2["ashare-mentions.ts 提及令牌"]
        S3["stock-memory.ts 摘要约束"]
    end
    Files[("工作区根目录本地文件")]
    R1 --> R3
    R2 --> R3
    R3 --> P1
    P1 --> M1
    P1 --> M2
    M1 --> S1
    M2 --> S1
    M1 --> Files
    M2 --> Files
    M2 -->|"变更事件"| P1
    H0 --> H1
    H0 --> H4
    H0 --> H5
    H1 --> H2
    H1 --> H3
    H1 --> S2
    H4 --> S1
    H5 --> S2
    H5 --> S3
    H4 --> M2
```

**图表来源**
- [context.ts:10-73](file://src/agent-host/ashare/context.ts#L10-L73)
- [prompt.ts:18-132](file://src/agent-host/ashare/prompt.ts#L18-L132)
- [snapshot.ts:28-87](file://src/agent-host/ashare/snapshot.ts#L28-L87)
- [tools.ts:39-210](file://src/agent-host/ashare/tools.ts#L39-L210)
- [memory.ts:10-83](file://src/agent-host/ashare/memory.ts#L10-L83)
- [ashare-stocks.ts:456-464](file://src/shared/ashare-stocks.ts#L456-L464)
- [ashare-mentions.ts:97-131](file://src/shared/ashare-mentions.ts#L97-L131)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)

## 上下文注入链路

### 读取与聚合

`prepareStockContext` 是每轮注入的唯一入口，接收工作区路径、会话 ID、是否首轮、上一轮状态、研究摘要文本与摘要版本号。其处理顺序为：

1. 通过 `readCurrentStock` 读取当前档案。它要求路径是目录，读取 `.kettu-stock.json` 并解析为 `StockProjectMeta`；预案与论点分别读取，文件不存在视为「无」，读取或解析异常视为「读取失败」，二者在后续文案中区分处理。
2. 通过 `sessionSnapshot` 读取或写入会话快照，只有「首轮且没有上一轮状态」时才允许落盘。
3. 从档案的 `roleSnapshots` 中取出当前会话专属身位，用于覆盖快照中的身位，保证「当时的身位」而不是「现在被覆盖后的身位」。
4. 用 `stockFacts` 分别生成「当时的事实行」与「当前的事实行」。
5. 与上一轮状态逐行比较，只把发生变化的行注入；完全无变化时返回空结果，避免重复占用上下文。
6. 首次注入时使用完整的工作区提示词 `buildAshareWorkspacePrompt`，后续注入只给出「以下各项替代旧值」的变更行。

上下文状态结构包含三项：当前事实行数组、首次历史文本、以及可选的摘要版本号。版本号用于判断用户是否更换或移除了研究摘要，从而决定是否重新注入摘要或提示停止引用旧摘要。

### 增量与全量

注入文本由若干可选区块按固定顺序拼接：

- 北京时间与「历史行情只反映采集时点」的提醒；
- 用户选择的历史研究摘要，或「已移除历史研究摘要」的提示；
- 仅在首次或历史变化时出现的「本次会话首次研究时」区块，内容可能是当时的完整事实、与会话身位相关的一行摘要，或「无当时的快照，请勿用最新档案推断过去」的警告；
- 「最新股票档案」全量区块或「股票档案更新」变更区块。

当档案读取失败且此前没有任何状态时，上下文不会被注入；若此前有状态，则给出一句提示，说明先前的状态、预案与长期研究笔记需要重新核实。

判断「是否有变化」的规则是行级比较：当前事实行与上一轮同位置的行不一致即视为变化。这意味着只要预案日期标签、板块、身位、备注或研究论点摘要中任一项发生改变，都会触发一次增量注入。

```mermaid
flowchart TD
    A["会话开始或新回合"] --> B["prepareStockContext"]
    B --> C{"readCurrentStock 是否成功"}
    C -->|否| C1["无历史时返回空<br/>有历史时提示待核实"]
    C -->|是| D["sessionSnapshot 读取或写首次快照"]
    D --> E["读取会话专属身位"]
    E --> F["stockFacts 生成当时与当前事实"]
    F --> G{"与上一轮状态比较"}
    G -->|无变化| G1["返回空，不注入"]
    G -->|首次| H["拼接北京时间、摘要与完整档案"]
    G -->|有变化| I["拼接变更行"]
    H --> J["buildAshareWorkspacePrompt 包裹上下文区块"]
    I --> J
    J --> K["注入本轮 Agent 上下文"]
```

**图表来源**
- [context.ts:10-73](file://src/agent-host/ashare/context.ts#L10-L73)
- [prompt.ts:18-132](file://src/agent-host/ashare/prompt.ts#L18-L132)

### 提示词模板与角色约束

`stockFacts` 负责把档案转成高密度事实行，覆盖：

- 标的代码、名称、状态与当日日期；日期同时标注盘前、盘中、午间休市、盘后或休市，以及交易日是否已由日历确认；
- 主板块与关联概念；
- 当前身位及其原因；
- 档案备注；
- 预案摘要，包括预案交易日与状态标签、超预期买点、不及预期止损、支撑、压力、仓位上限、失效条件与备注；没有预案显示「无预案」，读取失败显示「预案读取失败，请重新核实」；
- 一句约束「仅标为有效的预案适用于当前目标交易日」；
- 研究论点摘要，包括核心逻辑、关键分歧、失效条件与最近两条时间线；没有时显示「无长期研究笔记」，读取失败显示「长期研究笔记读取失败」。

`buildAshareWorkspacePrompt` 用 `<ashare-trading-context>` 区块包裹上述事实，并按档案类型追加不同的角色约束：

- 个股档案：定位为 A 股个股研究助手，解释短线与波段走势，涨跌幅带正负号，多标的对比可用表格；更新板块、身位或预案时必须调用对应工具，不得手工改写档案或预案文件。
- 大盘档案：定位为 A 股大盘研究助手，以 15 分钟盘后复盘为主，聚焦情绪周期、主线轮动、连板梯队与次日竞价；同步热门主线、添加自选或保存大盘策略预案时使用对应工具，预案目标为 `MARKET`。

两类档案共享的行为约束包括：用投研语言描述进展，避免代码路径与编程术语；只有用户要求时才写入；长期研究笔记是有日期的判断，新核实的事实优先；提交研究笔记时只发送变更字段，详细笔记与演变记录追加保存并保留原有手写内容；优先使用已提供的档案，缺失或可能变化时再查询；批量筛选使用紧凑视图并按偏移翻页，单股详查才用具体代码；历史行情不能当作实时数据；写入工具未直接列出时先查工具指南再调用。

`readAshareWorkspacePrompt` 则提供一次性的工作区提示词读取能力，用于不经过会话状态的场景。

**章节来源**
- [prompt.ts:18-132](file://src/agent-host/ashare/prompt.ts#L18-L132)
- [ashare-stocks.ts:779-812](file://src/shared/ashare-stocks.ts#L779-L812)

### 提及机制

提及机制把用户在输入框中引用的股票、板块或分组，转换成 Agent 可以理解的结构化档案区块。

共享层的规则如下：

- 令牌格式为双方括号包裹的 `ashare` 前缀加引用 ID，ID 仅允许字母、数字、下划线与连字符；
- 引用分为两类：股票引用包含代码、交易所符号与名称；板块引用包含板块名，可选分组名或最近访问的代码列表；
- 分组引用仅允许「持仓中、重点观察、最近、未分类」四类；「最近」分组携带最多 8 个代码；
- 引用去重按「股票代码、分组、板块名」三种键进行；
- 一次展开最多处理 12 个引用；单个板块最多展开 12 只股票；一次对话总共最多展开 20 只股票，且先为具名股票预留名额，再处理板块引用；
- 板块匹配会同时检查主板块、当前身位题材与概念，因此同一只股票可能通过多个维度被命中。

序列化结果是一个 `<referenced-ashare-archives>` 区块，包含：引用范围清单、每项的展示数量与缺失标记、一份 JSON 形式的引用索引、持仓说明，以及每只被展开档案的标题、状态、主线、身位、概念、备注、预案摘要与研究笔记摘要。生成时会做安全处理：换行与控制字符被压平，尖括号被替换为全角字符，避免破坏上下文结构。持仓说明会明确「持仓中」等状态只是用户档案标签，不代表真实券商账户的持仓数量或成本。

渲染层的职责是把用户操作变成令牌：

- 草稿级提及列表保存在一个按草稿键索引的本地状态中，并同步写入草稿持久化模块，页面恢复时可重新水合；
- 新增提及时先解析当前文本中仍然有效的引用，再按去重键追加；超过 12 个引用时拒绝新增；成功时返回需要插入文本的令牌串；
- 候选列表来自 `stores/stocks.ts` 的档案、预案与论点缓存，以及置顶板块与自定义板块；
- 候选板块按「所含股票的最高状态优先级、股票数量、拼音顺序」排序；拼音首字母由本地排序器推导，并对「银行」「重庆」「长」等做了特殊处理；
- 「最近」分组根据会话记录中该档案最近出现的时间排序。

```mermaid
sequenceDiagram
    participant User as "用户输入"
    participant Renderer as "渲染层提及模块"
    participant Shared as "共享提及模块"
    participant Prompt as "上下文组装"
    User->>Renderer: 选择股票或板块
    Renderer->>Renderer: 校验上限并生成令牌
    Renderer-->>User: 插入令牌文本
    User->>Prompt: 发送消息
    Prompt->>Shared: 查找令牌并按 ID 解析引用
    Shared->>Shared: 去重、匹配板块与分组
    Shared->>Shared: 在总名额内展开档案
    Shared-->>Prompt: 引用范围清单与档案区块
    Prompt-->>User: 携带结构化档案的上下文
```

**图表来源**
- [ashare-mentions.ts:11-49](file://src/shared/ashare-mentions.ts#L11-L49)
- [ashare-mentions.ts:71-131](file://src/shared/ashare-mentions.ts#L71-L131)
- [ashare-mentions.ts:133-222](file://src/shared/ashare-mentions.ts#L133-L222)
- [ashare-mentions.ts:224-320](file://src/shared/ashare-mentions.ts#L224-L320)
- [ashare-mentions.ts（渲染层）:19-95](file://src/renderer/src/features/ashare/ashare-mentions.ts#L19-L95)
- [ashare-mentions.ts（渲染层）:97-200](file://src/renderer/src/features/ashare/ashare-mentions.ts#L97-L200)

**章节来源**
- [ashare-mentions.ts:224-320](file://src/shared/ashare-mentions.ts#L224-L320)
- [ashare-mentions.ts（渲染层）:163-200](file://src/renderer/src/features/ashare/ashare-mentions.ts#L163-L200)

## 快照机制

### 写入

会话快照保存在档案目录下的 `snapshots` 子目录中，文件名是会话 ID 的 SHA-256 十六进制摘要加 `.json` 后缀。写入过程遵循「先写临时文件、再原子发布」：

1. 首轮时创建 `snapshots` 目录，并确认它确实是目录；
2. 生成随机临时文件名，复制当前档案元数据并移除其中的会话身位映射，避免把「现在覆盖后的身位」带进历史快照；
3. 以「仅创建」标志和 `0o600` 权限写入版本号、会话 ID、当前元数据、预案、论点与采集时间；
4. 使用硬链接把临时文件发布为最终文件名；如果目标已存在，忽略该错误，从而保证重试不会覆盖上一轮已经写好的快照；
5. 最后删除临时文件。

读取单个 JSON 时有两条硬约束：必须是普通文件，且大小不超过 4 MiB，否则直接判定为无效。

### 读取与失效

读取快照时会做一组严格校验，任一项不满足即返回空：

- 版本号必须为 1；
- 快照中的会话 ID 必须与请求的会话 ID 一致；
- 元数据必须能解析为合法档案；
- 元数据中的股票代码必须与当前档案代码一致；
- 采集时间必须是有限数值。

论点在快照中是可选项：字段缺失或为 `null` 时记为「无」，解析失败时记为「读取失败」，但不会因此丢弃整个快照。预案同样区分「缺失」「显式为空」「解析结果」三种情况。

由于所有异常都被捕获并转换为空值，快照失效不会阻断对话，只会退化为「没有当时快照」的提示。

### 为什么不能改写早期判断

历史快照的意义在于保留「当时的判断」，因此整条链路有三重约束：

- 上下文注入时明确要求「保留当时判断，不用后来的信息改写」，并提示历史行情只反映采集时点；
- 首次研究时若没有快照，会明确输出「无当时的快照，请勿用最新档案推断过去」，而不是拿最新档案冒充历史；
- 研究摘要的压缩指令同样要求「禁止用后来结果改写早期判断」，并要求保留分歧、数值与判断反转。

如果允许用后续信息改写早期快照，Agent 会误以为自己在过去就已知晓后来的结果，从而产生后见之明偏差，研究复盘也会失去可信度。

```mermaid
stateDiagram-v2
    [*] --> 无快照
    无快照 --> 已创建: "首轮且无上一轮状态"
    已创建 --> 有效: "版本、会话、代码、时间校验通过"
    已创建 --> 无效: "任一校验失败"
    有效 --> 已注入: "作为首次历史注入"
    无效 --> 视为缺失: "按无快照处理"
    视为缺失 --> 已注入: "提示不得用最新档案推断过去"
    已创建 --> 保留旧快照: "重试命中已存在"
    保留旧快照 --> 有效
```

**图表来源**
- [snapshot.ts:15-87](file://src/agent-host/ashare/snapshot.ts#L15-L87)
- [context.ts:35-70](file://src/agent-host/ashare/context.ts#L35-L70)
- [memory.ts:49-83](file://src/agent-host/ashare/memory.ts#L49-L83)

**章节来源**
- [snapshot.ts:15-87](file://src/agent-host/ashare/snapshot.ts#L15-L87)
- [context.ts:35-70](file://src/agent-host/ashare/context.ts#L35-L70)

## 工具链

### 工具清单

`ASHARE_TOOLS` 暴露六个工具，工具名同时作为共享层判别联合类型的取值：

| 工具 | 主要入参 | 校验要点 | 落盘位置 | 结果与事件 |
| --- | --- | --- | --- | --- |
| `read_stock_archives` | 代码、板块、状态、视图、偏移、每页数量、是否含备注 | 视图仅允许紧凑、标准、完整；完整视图与含备注都需要单个代码；紧凑视图不得含备注；偏移为非负安全整数；每页数量 1 至 100 | 只读，不落盘 | 返回档案列表；紧凑视图每页 30 条，按偏移继续直到为空 |
| `upsert_stock_archives` | 条目数组与可选置顶板块 | 条目 1 至 20 个且必须有六位代码；名称不超过 60 字；板块不超过 40 字；概念不超过 10 个；状态必须为四类之一；备注不超过 300 字；板块列表去重且不超过 50 个 | 每只股票的 `.kettu-stock.json`，必要时创建档案目录 | 档案变更事件，携带新增路径；描述中说明名称缺省时会尝试查询 |
| `set_hot_sectors` | 置顶列表与取消置顶列表 | 两者至少一个非空；同一板块不能同时置顶与取消；每个列表不超过 50 个；板块名需去空白、去控制字符且不超过 40 字 | 板块配置 `ashare-stocks-config.json` | 热门板块变更事件 |
| `set_stock_research_role` | 代码、作用域、身位对象或空值 | 作用域仅允许「档案、会话、两者」；身位必须包含题材与角色，原因不超过 300 字；传空值表示清除；代码缺省时指向当前工作区；会话 ID 需符合安全字符集 | 档案的当前身位与/或 `roleSnapshots`，写入 `.kettu-stock.json` | 身位变更事件，附带撤销标识 |
| `save_stock_trade_plan` | 代码或 `MARKET`、清除标志、预案对象 | 预案必须含交易日、超预期买点与不及预期止损，且至少一个触发条件非空；交易日必须是交易日，否则返回中文休市提示；清除时不得同时提供预案；代码仅允许六位代码或 `MARKET` | `plan-latest.json` | 预案变更事件，附带撤销标识；明确不下单 |
| `save_stock_research_note` | 代码或 `MARKET`、清除标志、论点补丁 | 补丁至少包含一个字段；新建笔记必须提供核心逻辑；时间线最多 30 条，每条日期加不超过 200 字的摘要；清除时不得同时提供笔记 | 结构化论点 `thesis.json`，可读笔记 `research-note.md` | 论点变更事件，附带撤销标识 |

所有写入工具都会由解析器注入当前工作区路径；身位工具还会注入会话 ID。这样 Agent 无法通过参数伪造工作区或会话。

### 校验入口

解析流程分为两步。第一步在 Agent Host 侧：`parseAshareToolCall` 拒绝非对象、数组以及包含保留字段（工具种类、工作区路径、会话 ID）的入参，然后把工具名作为种类、把当前工作区与会话注入，交给共享层的 `validateAshareToolCall`。第二步是共享层校验，按工具类型逐项检查字段白名单、类型、长度、枚举与组合约束，并返回规范化的调用对象。

共享层校验的公共规则包括：

- 未知字段会报错，并在错误信息中列出允许字段；
- 六位代码必须与推断出的交易所一致，允许带交易所后缀但必须匹配；
- 文本字段拒绝控制字符，多行字段仅允许换行符；
- 板块名去空白后不能为空，且不能含控制字符；
- 工作区路径不能超过 4096 字符且不能含空字符；
- 会话 ID 必须匹配安全字符集，且不能命中对象原型上的属性名。

主进程执行时还会再次使用共享层的解析函数，例如预案输入解析、论点补丁解析与档案元数据解析，以保证磁盘上的数据与工具入参采用同一套约束。

### 返回结果

工具执行结果统一采用「成功携带数据、失败携带错误文本」的结构。失败文本会直接回传给 Agent，使其能够自我纠正参数，而不是静默失败。写入类工具还会产生变更事件，事件包含类型、摘要、可选的变更类型与撤销标识；界面据此刷新缓存并提供撤销入口。

### 新增工具的同步点

新增一个 A 股工具需要同步四处代码：

- 在 `ASHARE_TOOLS` 中登记名称、描述与 JSON Schema；
- 在共享层的工具调用联合类型与 `validateAshareToolCall` 中增加分支、字段白名单与规范化逻辑；
- 在主进程的工具执行函数中实现落盘、变更事件与撤销语义；
- 在主进程与共享层的测试中补充参数校验、落盘结果与事件断言。仓库内已有 `src/shared/ashare-stocks.test.ts` 与 `src/agent-host/ashare/prompt.test.ts` 等相关测试文件，可作为对照。

```mermaid
sequenceDiagram
    participant Agent as "Agent 会话"
    participant Host as "Agent Host 工具层"
    participant Tools as "ashare 工具定义"
    participant Shared as "共享校验层"
    participant Main as "主进程动作模块"
    participant FS as "本地文件"
    Agent->>Host: 工具名与参数
    Host->>Tools: 解析入参
    Tools->>Tools: 拒绝保留字段
    Tools->>Shared: 校验并规范化
    Shared-->>Tools: 规范化调用
    Tools-->>Host: 注入工作区与会话 ID
    Host->>Main: 执行工具
    Main->>Shared: 二次解析与约束检查
    Main->>FS: 原子写入文件
    Main-->>Host: 成功数据或错误文本
    Host-->>Agent: 工具结果
    Main-->>Host: 变更事件
```

**图表来源**
- [tools.ts:18-210](file://src/agent-host/ashare/tools.ts#L18-L210)
- [ashare-stocks.ts:415-475](file://src/shared/ashare-stocks.ts#L415-L475)
- [ashare-stocks.ts:477-600](file://src/shared/ashare-stocks.ts#L477-L600)
- [ashare-stocks.ts:126-193](file://src/shared/ashare-stocks.ts#L126-L193)

**章节来源**
- [tools.ts:39-210](file://src/agent-host/ashare/tools.ts#L39-L210)
- [ashare-stocks.ts:415-600](file://src/shared/ashare-stocks.ts#L415-L600)
- [ashare-stocks.ts:1-19](file://src/shared/ashare-stocks.ts#L1-L19)

## 跨进程数据流

### 界面到文件

渲染层不需要了解文件结构，它只与预加载桥交互。典型链路如下：

1. `features/ashare` 与 `features/sidebar/stock-*` 从 `stores/stocks.ts` 读取档案、预案、论点、置顶板块与自定义板块；
2. 用户操作通过 `window.kettu.ashareStocks` 发起，由预加载桥转为主进程调用；
3. 主进程的 A 股文件仓库负责定位工作区根目录、读取或写入档案目录，并在写入前调用共享层校验；
4. 写入完成后，主进程广播 `AshareStocksChangeEvent`，事件类型覆盖档案、热门板块、身位、预案与论点；
5. 预加载桥把事件转给渲染层，`stores/stocks.ts` 更新对应缓存，界面选择器随之刷新。

事件结构包含三个可选信息：新增的档案路径、撤销标识、撤销类型。界面对身位、预案与论点的写入可以据此提供撤销能力。

### Agent 会话闭环

Agent 侧是同一个文件系统的另一个使用者：

1. Agent Host 在每轮开始时调用上下文准备逻辑，读取档案、预案、论点与快照，生成注入文本；
2. 模型决定调用某个 A 股工具，Host 解析并注入工作区与会话信息，再交给主进程执行；
3. 主进程校验后写入本地文件，并向 Host 返回成功数据或错误文本；
4. Host 把结果回传给模型，模型据此决定下一步；
5. 与此同时，主进程广播变更事件，界面即时反映 Agent 的写入结果。

这条闭环保证「Agent 看到的」与「界面看到的」始终来自同一份本地文件，不存在第二份远端副本。

```mermaid
sequenceDiagram
    participant UI as "渲染层"
    participant Store as "档案缓存"
    participant Preload as "预加载桥"
    participant Main as "主进程"
    participant Shared as "共享校验层"
    participant FS as "工作区根目录文件"
    participant Agent as "Agent Host"
    UI->>Store: 读取档案、预案与论点
    UI->>Preload: 用户操作
    Preload->>Main: 调用文件仓库
    Main->>Shared: 校验与解析
    Shared-->>Main: 规范化数据
    Main->>FS: 写入 JSON 或 Markdown
    Main-->>Preload: 变更事件
    Preload-->>Store: 广播更新
    Store-->>UI: 刷新展示
    Agent->>Main: 工具调用
    Main->>FS: 写入本地文件
    Main-->>Agent: 工具结果
    Main-->>Preload: 变更事件
```

**图表来源**
- [context.ts:10-73](file://src/agent-host/ashare/context.ts#L10-L73)
- [tools.ts:194-210](file://src/agent-host/ashare/tools.ts#L194-L210)
- [ashare-stocks.ts:456-464](file://src/shared/ashare-stocks.ts#L456-L464)
- [ashare-mentions.ts（渲染层）:97-113](file://src/renderer/src/features/ashare/ashare-mentions.ts#L97-L113)

**章节来源**
- [ashare-stocks.ts:456-464](file://src/shared/ashare-stocks.ts#L456-L464)
- [tools.ts:194-210](file://src/agent-host/ashare/tools.ts#L194-L210)

## 研究摘要

### 来源与抽取

研究摘要由「选定的来源会话」生成。渲染层传入来源会话记录、该会话的对话条目以及被选中的会话 ID 集合。抽取规则如下：

- 用户消息只取文本片段，且排除审批、内部标记与转发消息；文本中的提及令牌会在进入摘要前被解析掉，避免把令牌原样带入摘要；
- Agent 消息只取已结束流式输出的 Markdown 内容；
- 每条记录都附带北京时间；条目自身带时间则精确标注，否则标注为近似时间；
- 如果来源会话已存在一份人工编辑过的旧摘要，且旧摘要的全部来源会话仍被选中，则把旧摘要作为「修正」追加到输入末尾。

### 压缩与上限

压缩前会排序、去重，并检查总量。约束如下：

- 输入超过约 25.6 万字符时直接报错，要求减少会话数量；
- 否则按 3.2 万字符切块，尽量在换行边界切分，避免截断句子；
- 多块时逐块压缩，再合并最终压缩；单块时直接在最终阶段处理；
- 如果存在修正文本，则在最终压缩时一并传入；
- 每次模型输出都必须非空且不超过摘要上限 1.6 万字符，否则报错；
- 没有可用文本时直接报错。

压缩指令要求：用简体中文输出可编辑的纯文本摘要；按北京时间标注日期、时间与阶段；在每个时间点分别记录当时已知事实、用户观点、AI 判断及依据、预期与验证条件、后续变化与尚未验证的问题；保留分歧、数值与判断反转；禁止用后来结果改写早期判断；合并重复信息且人工修订优先；标明不确定或缺失信息；不推断未提供的图片内容；不新增投资建议；限 1800 字。

### 数据结构与状态

研究摘要的数据结构包含三项：来源会话 ID 列表、摘要文本、是否经过人工编辑。约束为：来源列表 1 至 40 个、不能重复、每个 ID 不超过 256 字符；文本去空白后不能为空且不超过 1.6 万字符；编辑标记必须是布尔值。解析函数对不合格数据直接返回空，避免脏数据进入上下文。

摘要状态字段取四个值：待生成、已编辑、已同步、失败。界面据此区分「模型刚生成」「用户改过」「已落盘」「生成失败」等情况。

```mermaid
flowchart TD
    A["选定来源会话"] --> B["抽取用户与 Agent 文本"]
    B --> C["解析提及令牌并标注北京时间"]
    C --> D{"存在已编辑旧摘要"}
    D -->|是且来源仍选中| D1["追加修正文本"]
    D --> E["排序并去重"]
    E --> F{"超过 25.6 万字符"}
    F -->|是| F1["报错并提示减少会话"]
    F -->|否| G["按 3.2 万字符切块"]
    G --> H["逐块压缩"]
    H --> I["合并并最终压缩"]
    I --> J{"非空且不超过 1.6 万字符"}
    J -->|否| J1["报错摘要长度无效"]
    J -->|是| K["可编辑摘要"]
    K --> L{"用户是否手动修改"}
    L -->|是| L1["标记已编辑"]
    L -->|否| L2["保留原始状态"]
```

**图表来源**
- [memory.ts:10-83](file://src/agent-host/ashare/memory.ts#L10-L83)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [ashare-mentions.ts:97-116](file://src/shared/ashare-mentions.ts#L97-L116)

**章节来源**
- [memory.ts:10-83](file://src/agent-host/ashare/memory.ts#L10-L83)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)

## 本地文件与边界

A 股全部数据都是工作区根目录或用户数据目录下的本地文件，不存在远端服务、不下单、不连接券商。

| 文件 | 位置 | 用途 |
| --- | --- | --- |
| `.kettu-stock.json` | 各档案目录，工作区根目录之下 | 股票档案元数据，含种类、代码、名称、状态、创建日期、板块、概念、备注、当前身位与会话身位映射 |
| `plan-latest.json` | 各档案目录 | 最新交易预案，按目标交易日生效；其他日期的预案仅用于回顾或待核实 |
| `thesis.json` | 各档案目录 | 结构化研究论点，含核心逻辑、关键分歧、失效条件、时间线、详细笔记、更新者标记 |
| `research-note.md` | 各档案目录 | 可读的研究笔记，详细笔记与演变记录追加保存，保留原有手写内容 |
| `snapshots/<sha256>.json` | 各档案目录下的 `snapshots` 子目录 | 会话首次研究时的历史快照，文件名由会话 ID 的 SHA-256 摘要决定 |
| `ashare-stocks-config.json` | 工作区根目录 | 置顶板块与自定义板块配置，上限分别为 50 与 100 |
| 研究摘要 | 会话记录内部，由来源会话 ID 列表与摘要文本组成 | 选定会话的可编辑长期摘要，不属于档案目录 |

边界说明：

- 所有写入都发生在本地文件系统，工具描述明确「不下单」，因此不存在委托、成交或账户同步；
- 档案中的「持仓中」是用户自建标签，不代表券商账户的真实持仓数量或成本；提及区块会主动声明这一点；
- 历史行情与历史判断只反映采集时点，涨跌与结论都可能已经变化，使用前应重新核实；
- 交易日判断依赖内置日历，日历未覆盖的年份会标记为「交易日待确认」，不会假装已确认；
- 工作区根目录可以是默认位置，也可以是用户选择的目录，档案发现与切换以根目录为准。

**章节来源**
- [ashare-stocks.ts:1-19](file://src/shared/ashare-stocks.ts#L1-L19)
- [ashare-stocks.ts:126-193](file://src/shared/ashare-stocks.ts#L126-L193)
- [ashare-stocks.ts:200-308](file://src/shared/ashare-stocks.ts#L200-L308)
- [ashare-stocks.ts:705-812](file://src/shared/ashare-stocks.ts#L705-L812)
- [snapshot.ts:28-87](file://src/agent-host/ashare/snapshot.ts#L28-L87)
- [ashare-mentions.ts:224-320](file://src/shared/ashare-mentions.ts#L224-L320)

## 合规与安全边界

合规方面：

- 研究输出仅供研究参考，不构成投资建议；提示词明确要求不新增投资建议，摘要指令同样要求不新增投资建议；
- 预案是条件化研究计划，不是交易指令；工具层面不存在下单能力；
- 历史行情、历史判断与快照都只反映采集时点，不得当作实时数据使用。

安全方面：

- 工具入参拒绝保留字段，工作区路径与会话 ID 只能由 Host 注入，防止模型伪造写入目标；
- 工作区路径限制长度并禁止空字符；会话 ID 使用严格字符集并拒绝原型属性名；
- 快照文件权限为仅所有者可读写，重试时不会覆盖既有快照；
- 读取 JSON 时限制为普通文件且不超过 4 MiB，避免异常文件拖垮进程；
- 文本字段拒绝控制字符，提及区块序列化时压平换行并替换尖括号，降低上下文注入风险；
- 会话身位映射数量有上限，避免元数据无限膨胀；
- 写入类事件携带撤销标识，用户可以回退误写。

更完整的权限模型、数据边界与威胁分析请参阅安全章；字段级的版本与兼容策略请参阅数据模型章。

**章节来源**
- [tools.ts:194-210](file://src/agent-host/ashare/tools.ts#L194-L210)
- [ashare-stocks.ts:466-600](file://src/shared/ashare-stocks.ts#L466-L600)
- [snapshot.ts:15-87](file://src/agent-host/ashare/snapshot.ts#L15-L87)
- [ashare-mentions.ts:224-320](file://src/shared/ashare-mentions.ts#L224-L320)

## 排障指引

| 现象或错误文本 | 可能原因 | 处理建议 |
| --- | --- | --- |
| 「当前档案读取失败，先前的状态、预案和长期研究笔记待核实。」 | 档案目录不是目录、元数据缺失或无法解析 | 检查档案目录与 `.kettu-stock.json`，确认工作区根目录正确 |
| 「无当时的快照，请勿用最新档案推断过去。」 | 首轮未成功写入快照，或快照校验失败 | 确认 `snapshots` 目录可写；不要用最新档案替代历史判断 |
| 「Invalid stock file」 | 快照或档案文件不是普通文件，或超过 4 MiB | 检查文件类型与大小，清理异常文件 |
| 「Invalid A-share tool arguments」 | 入参不是对象，或包含工具种类、工作区路径、会话 ID 等保留字段 | 由 Host 注入这些字段，模型侧不要自行提供 |
| 「Unexpected stock field」 | 传入了未声明的字段 | 按错误提示中的允许字段列表修正 |
| 「Expected a six-digit stock code」 | 代码不是六位数字，或与交易所后缀不匹配 | 使用六位代码，必要时带正确交易所后缀 |
| 「Invalid stock project path」 | 工作区路径过长或含空字符 | 使用 Host 注入的当前工作区 |
| 「Invalid stock session ID」 | 会话 ID 含非法字符或命中原型属性名 | 使用合法会话 ID，不要手工构造 |
| 「Expected 1 to 20 stock items」 | 批量写入条目数量越界 | 拆分批次，每批 1 至 20 条 |
| 「Expected distinct sectors to pin or unpin」 | 置顶与取消置顶均为空，或同一板块同时出现 | 至少提供一个列表，并保证两者不相交 |
| 「Full notes require a single stock code」 | 完整视图或含备注但没有指定单个代码 | 指定代码后再请求完整内容 |
| 「Compact view excludes notes」 | 紧凑视图同时要求包含备注 | 去掉备注参数，或改用标准视图 |
| 「Invalid archive view / offset / limit」 | 视图枚举错误，或偏移、每页数量越界 | 视图取紧凑、标准、完整；每页数量 1 至 100，偏移非负 |
| 「A trade plan requires a trigger」 | 买点与止损均为空 | 至少填写一个触发条件 |
| 「某日期 为休市日，请选择交易日。」 | 预案目标日不是交易日 | 选择最近的交易日 |
| 「Core logic is required」 | 新建研究论点未提供核心逻辑 | 补充核心逻辑后再保存 |
| 「Empty research note patch」 | 研究论点补丁没有任何有效字段 | 至少提交一个变更字段 |
| 「No text available in selected conversations」 | 选定会话没有可用文本 | 更换或增加来源会话 |
| 「Too much text. Select fewer conversations.」 | 摘要输入超过约 25.6 万字符 | 减少来源会话，或分次生成 |
| 「Invalid research summary length」 | 模型输出为空或超过 1.6 万字符 | 重试生成，或减少来源内容 |
| 界面未刷新 | 变更事件未到达或缓存未订阅 | 检查预加载桥通道与档案缓存的订阅关系 |

更多跨模块排障步骤请参阅排障章。

**章节来源**
- [context.ts:22-34](file://src/agent-host/ashare/context.ts#L22-L34)
- [snapshot.ts:15-87](file://src/agent-host/ashare/snapshot.ts#L15-L87)
- [tools.ts:18-210](file://src/agent-host/ashare/tools.ts#L18-L210)
- [ashare-stocks.ts:493-600](file://src/shared/ashare-stocks.ts#L493-L600)
- [memory.ts:52-83](file://src/agent-host/ashare/memory.ts#L52-L83)

## 交叉引用

- **A 股功能技术设计专章**：档案列表、会话条、研究摘要对话框、研究论点对话框、档案上下文弹窗、提示词模板与股价刷新等界面细节，由该章完整展开；本章只保留与 Agent 上下文和工具相关的索引。
- **数据模型章**：`StockProjectMeta`、`StockTradePlan`、`StockThesis`、`StockMemory`、提及引用结构、变更事件与撤销标识的字段级定义、版本号与兼容策略，请在该章查阅。
- **安全章**：工作区路径与会话 ID 的校验、保留字段防伪造、快照文件权限与大小限制、文本控制字符处理与上下文注入防护，请在该章查阅。
- **排障章**：本章给出的错误文本与处理建议是排障章的入口索引；完整的日志定位、事件追踪与界面状态排查，请在该章查阅。
- **Agent Host 架构章**：`host.ts` 的会话生命周期、工具注册表与上下文注入时机，请在该章查阅。

## 结语

A 股 Agent 集成的核心设计是「一份本地文件、两层校验、三个视角」：本地文件是唯一事实来源；共享层与主进程各自校验，保证 Agent 与界面写入同构；Agent Host、主进程与渲染层从各自视角读取同一份数据。上下文注入通过行级差异与首次快照，让模型既不重复消耗上下文，也不丢失历史判断；工具链通过保留字段防伪造与严格白名单，把模型的写入限制在可控范围内；研究摘要则把长对话压缩为可编辑、可追溯的长期记忆。

> 研究输出仅供研究参考，不构成投资建议。