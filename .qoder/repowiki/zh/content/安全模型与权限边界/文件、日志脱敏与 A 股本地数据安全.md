# 文件、日志脱敏与 A 股本地数据安全

<cite>
**本文档引用的文件**
- [SECURITY.md](file://SECURITY.md)
- [ashare-stocks.ts（shared）](file://src/shared/ashare-stocks.ts)
- [ashare-stocks.ts（main）](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [redact.ts](file://src/shared/log/redact.ts)
- [redact.test.ts](file://src/shared/log/redact.test.ts)
- [process-log.ts](file://src/shared/log/process-log.ts)
- [requests.ts](file://src/shared/log/requests.ts)
- [diagnostics.ts](file://src/main/diagnostics.ts)
- [app-log.ts](file://src/main/app-log.ts)
</cite>

> **边界声明（请先阅读）**
>
> - Kettu 的 A 股能力是**本地优先**的：股票档案、交易预案、研究论点、研究摘要、大盘复盘都以本地 JSON/Markdown 文件保存，没有远端存储、同步或账户体系。
> - Kettu **不连接券商、不读取资金账户、不代下单、不发送交易指令**。
> - 交易预案、研究论点、研究摘要与大盘复盘**仅供研究参考，不构成投资建议**，也不构成任何收益承诺。
> - 文件中的行情、涨停、板块等记录是**历史快照**，不能当作实时行情使用；实时判断必须以券商或交易所的正式行情为准。
> - 唯一的对外网络请求发生在新增股票档案时查询股票名称（公开行情接口，仅取名称，2.5 秒超时，失败则回退为代码），不涉及账户、持仓、券商或下单。除此之外，档案与研究输出不出本机。

## 目录

1. [本地数据全景](#本地数据全景)
2. [A 股文件安全专项](#a-股文件安全专项)
3. [Agent 侧写入边界](#agent-侧写入边界)
4. [日志脱敏](#日志脱敏)
5. [诊断包边界](#诊断包边界)
6. [免责与边界声明](#免责与边界声明)
7. [风险清单与加固检查表](#风险清单与加固检查表)
8. [安全问题报告渠道](#安全问题报告渠道)
9. [附录：关键上限速查](#附录关键上限速查)

## 本地数据全景

理解 Kettu 的数据安全，先要理解两条落盘边界：**用户数据目录**（Electron 的 `userData`）与**用户选择的工作区根目录**。前者由应用管理，后者由用户拥有、可以直接用文件管理器打开。A 股能力把"可读、可带走、可审阅"的研究资料放在工作区，把应用配置、日志与运行状态放在用户数据目录。

```mermaid
graph TB
    subgraph "工作区根目录（默认 ~/Documents/KettuStocks）"
        Archive["股票档案目录"]
        Meta[".kettu-stock.json"]
        Plan["plan-latest.json 与 plans/日期.md"]
        Thesis["thesis.json 与 research-note.md"]
        Chats["chats/会话导出.md"]
    end
    subgraph "用户数据目录 userData"
        Config["ashare-stocks-config.json"]
        Logs["logs 日志目录"]
        Marker["running 运行标记"]
        Dumps["崩溃转储"]
        AppState["应用设置与项目状态"]
        Threads["线程数据库"]
        Artifacts["产物存储"]
    end
    Config --> Archive
    Archive --> Meta
    Archive --> Plan
    Archive --> Thesis
    Archive --> Chats
```

**图表来源**
- [ashare-stocks.ts（main）:1-45](file://src/main/ashare-stocks.ts#L1-L45)
- [ashare-stocks.ts（main）:237-300](file://src/main/ashare-stocks.ts#L237-L300)
- [ashare-stocks.ts（shared）:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [app-log.ts:95-200](file://src/main/app-log.ts#L95-L200)

### 两条落盘边界

| 数据类别 | 落盘位置 | 形式 | 说明 |
|---|---|---|---|
| 应用设置、窗口与项目状态 | 用户数据目录 | 由主进程设置/状态模块维护 | 与工作区分离，不随档案目录移动 |
| 线程数据库 | 用户数据目录 | 由 agent-host 会话层维护 | 存放会话线程；本章不展开其内部表结构 |
| Artifacts（产物） | 用户数据目录或工作区 | 由 agent-host 产物层维护 | 会话产出的文件类结果 |
| 运行日志 | `app.getPath('logs')`，自定义数据目录时为 `<userData>/logs` | 每行一条 JSON，写入前脱敏 | 含主进程、各 host 的轮转日志 |
| 运行标记 | `<userData>/running` | 文本（PID 与版本） | 用于判断上次是否异常退出 |
| 崩溃转储 | Electron 崩溃转储目录 | 二进制转储 | 仅留在本机，不上传 |
| A 股配置 | `<userData>/ashare-stocks-config.json` | JSON | 工作区根目录、置顶板块、自定义板块 |
| A 股档案与预案 | 工作区根目录下的档案目录 | JSON + Markdown | 见下一节的文件布局 |

设置、线程与产物由各自模块决定具体文件名，本章聚焦可核对的落盘边界，不复述它们的内部结构。

### A 股工作区文件布局

一个股票档案目录以 `.kettu-stock.json` 作为存在性标记；主进程在任何写入前都会断言该文件存在且是普通文件，因此没有档案元数据的目录不会被当成工作区。

| 文件或目录 | 相对工作区的位置 | 写入方式 | 作用 |
|---|---|---|---|
| `.kettu-stock.json` | 档案目录根 | JSON 原子写 | 股票/大盘档案元数据，也是工作区判定依据 |
| `plan-latest.json` | 档案目录根 | JSON 原子写 | 最新交易预案的结构化版本 |
| `plans/<交易日>.md` | `plans/` 子目录 | 文本原子写 | 人类可读的交易预案；文件名来自已校验的交易日 |
| `thesis.json` | 档案目录根 | JSON 原子写 | 研究论点的结构化版本 |
| `research-note.md` | 档案目录根 | 文本原子写 | 研究论点的导出阅读版，直接编辑不会自动写回 |
| `chats/<日期>-<阶段>-<标题>-<标记>.md` | `chats/` 子目录 | 文本原子写 | 会话导出；同一会话的旧文件会被清理 |
| `ashare-stocks-config.json` | 用户数据目录 | JSON 原子写 | 工作区根路径、置顶板块、自定义板块 |

**章节来源**
- [ashare-stocks.ts（shared）:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [ashare-stocks.ts（main）:207-235](file://src/main/ashare-stocks.ts#L207-L235)
- [ashare-stocks.ts（main）:717-800](file://src/main/ashare-stocks.ts#L717-L800)
- [ashare-stocks.ts（main）:802-880](file://src/main/ashare-stocks.ts#L802-L880)

### "文件即数据"的动机与责任

选择本地文件而不是嵌入式数据库，换来了四点好处：用户可以直接打开、搜索、备份和迁移；Agent 可以用普通文件读取工具理解上下文；数据结构不需要迁移脚本；应用退出后数据仍然可读。代价也同样明确：

- **默认明文**。JSON 与 Markdown 没有字段级加密，任何能读该目录的进程或备份系统都能读到研究内容。
- **没有访问控制**。文件权限完全依赖操作系统；Kettu 不提供账户、角色或服务端鉴权。
- **没有完整性保护**。用户或其他程序可以直接编辑文件，应用只能在读取时重新校验结构。
- **备份与同步会放大暴露面**。放进云盘、Git 仓库或自动备份后，研究内容会离开本机。
- **路径就是信任边界**。工作区根目录由用户选择，路径校验、符号链接与并发写入都必须由应用自己负责。

因此，"本地优先"不是"无需安全"，而是把安全责任从服务端转移到了**应用的文件操作**与**用户的环境**之间。

**章节来源**
- [ashare-stocks.ts（main）:93-205](file://src/main/ashare-stocks.ts#L93-L205)
- [ashare-stocks.ts（shared）:1-20](file://src/shared/ashare-stocks.ts#L1-L20)

## A 股文件安全专项

### 工作区根目录的选择与校验

默认根目录是用户文档目录下的 `KettuStocks`；用户可以在设置中选择其他绝对路径。选择结果写入 `ashare-stocks-config.json` 的 `rootPath`，之后所有档案扫描、创建与查找都以该路径为起点。

```mermaid
flowchart TD
    Start["读取配置或接收选择"] --> Parse["stockPathArg 校验"]
    Parse --> Valid{"字符串、非空、≤4096、无 NUL、绝对路径？"}
    Valid -->|否| Reject["拒绝并报错"]
    Valid -->|是| Resolve["resolve 规范化"]
    Resolve --> Ensure["mkdir 递归创建"]
    Ensure --> Lstat{"lstat 是目录？"}
    Lstat -->|否| Reject
    Lstat -->|是| Real["realpath 解析真实路径"]
    Real --> Save["写入配置 rootPath"]
```

**图表来源**
- [ashare-stocks.ts（main）:74-91](file://src/main/ashare-stocks.ts#L74-L91)
- [ashare-stocks.ts（main）:123-165](file://src/main/ashare-stocks.ts#L123-L165)
- [ashare-stocks.ts（main）:237-300](file://src/main/ashare-stocks.ts#L237-L300)

关键点：

- `stockPathArg` 要求**绝对路径**，长度不超过 4096，包含 NUL 字符直接拒绝，然后统一 `resolve`。
- `directory()` 在创建后使用 `lstat` 判断是否为目录，再用 `realpath` 取得真实路径；符号链接形式的末级目录不会通过 `isDirectory()`。
- 配置读取失败时回退到默认根目录，而不是让应用无法启动；这是可用性优先的选择，但也意味着损坏的配置不会显式报错。

**章节来源**
- [ashare-stocks.ts（main）:74-121](file://src/main/ashare-stocks.ts#L74-L121)
- [ashare-stocks.ts（main）:207-300](file://src/main/ashare-stocks.ts#L207-L300)

### 相对路径解析、路径穿越与符号链接防护

写入流程可以概括为"先解析、再断言、后加锁"：

```mermaid
flowchart TD
    Start["收到 projectPath"] --> Type{"字符串、≤4096、无 NUL？"}
    Type -->|否| Reject["拒绝"]
    Type -->|是| Abs{"绝对路径？"}
    Abs -->|否| Reject
    Abs -->|是| Resolve["resolve 规范化"]
    Resolve --> Lstat{"lstat 是目录？"}
    Lstat -->|否| Reject
    Lstat -->|是| Real["realpath 解析真实路径"]
    Real --> Meta{"存在 .kettu-stock.json 且为普通文件？"}
    Meta -->|否| Reject
    Meta -->|是| Lock["按路径串行化"]
    Lock --> Write["临时文件 wx 创建后 rename"]
```

**图表来源**
- [ashare-stocks.ts（main）:74-121](file://src/main/ashare-stocks.ts#L74-L121)
- [ashare-stocks.ts（main）:123-205](file://src/main/ashare-stocks.ts#L123-L205)

已经具备的防护：

1. **绝对路径强制**。相对路径、空字符串、超长路径和含 NUL 的路径在主进程入口被拒绝。
2. **`realpath` 归一化**。工作区路径在加锁前解析为真实路径，减少 `..` 与重复分隔符带来的歧义。
3. **元数据断言**。`mutate` 在执行业务回调前断言 `.kettu-stock.json` 存在且为普通文件，随机目录不能成为写入目标。
4. **文件级符号链接拒绝**。`assertFile` 使用 `lstat`，目标文件若是指向别处的符号链接，`isFile()` 为假而报错；原子写也不会跟随链接覆盖。
5. **删除有更强的边界**。删除档案时额外检查最终路径的父目录必须等于根目录，并拒绝符号链接目录，避免误删根目录之外的内容。
6. **扫描只看向一级子目录**。扫描根目录时只接受非点号开头的目录，并读取其中的元数据，不递归进入任意深度。

仍然存在的边界问题：

- **中间路径分量可能是符号链接**。`realpath` 会把工作区解析到根目录之外；写入流程没有像删除流程那样断言"最终目录的直接父目录等于根目录"。因此，一个位于根目录内、但中间分量指向外部的路径仍可能被解析并写入。
- **`projectPath` 直传分支缺少根目录包含断言**。带股票代码时目标由根目录扫描得出；不带代码时，主进程只验证"绝对路径 + 合法元数据"，不验证它是否位于根目录之下。详见第 3 节与风险清单。
- **外部编辑器不受约束**。任何本机进程都可以直接修改 JSON/Markdown，应用只能在读取时重新解析并拒绝非法结构。

**章节来源**
- [ashare-stocks.ts（main）:74-205](file://src/main/ashare-stocks.ts#L74-L205)
- [ashare-stocks.ts（main）:302-335](file://src/main/ashare-stocks.ts#L302-L335)
- [ashare-stocks.ts（main）:430-470](file://src/main/ashare-stocks.ts#L430-L470)

### 文件名白名单与受控片段

A 股文件不使用用户自由输入的原始文本作为文件名，而是采用**固定文件名 + 受控片段**：

- 固定文件名：`.kettu-stock.json`、`plan-latest.json`、`thesis.json`、`research-note.md`。
- 档案目录名：`<六位代码>-<标题片段>`；标题片段为空时回退为代码。
- 大盘工作区：固定为 `MARKET-大盘复盘`。
- 预案文件：`plans/<交易日>.md`，交易日必须是 `YYYY-MM-DD` 且通过日期有效性校验。
- 会话导出：`<交易日>-<阶段-><标题片段>-<会话标记>.md`；会话标记取会话 ID 中字母数字的最后 8 位并转小写，少于 4 位则拒绝导出。

`segment()` 会把 `/ \ : * ? " < > |` 与空白替换为 `-`，合并连续 `-`，去掉首尾的点、连字符与空格，并截断到指定长度。这既避免了路径分隔符注入，也避免了隐藏文件或空文件名。

**章节来源**
- [ashare-stocks.ts（main）:337-365](file://src/main/ashare-stocks.ts#L337-L365)
- [ashare-stocks.ts（main）:367-420](file://src/main/ashare-stocks.ts#L367-L420)
- [ashare-stocks.ts（main）:620-715](file://src/main/ashare-stocks.ts#L620-L715)
- [ashare-stocks.ts（shared）:690-760](file://src/shared/ashare-stocks.ts#L690-L760)

### 原子写入：临时文件加 rename

所有 JSON 与 Markdown 都通过同一条写入路径落盘：

1. `assertFile(path)` 确认目标不是目录、不是符号链接。
2. 在同目录创建 `<目标名>.<UUID>.tmp`，以 `wx` 独占标志写入，避免覆盖已存在的临时文件。
3. 写入成功后 `rename` 到目标名。同一文件系统内的 `rename` 是原子替换，读者不会看到半截 JSON。
4. `finally` 中删除临时文件；文件已不存在时忽略 `ENOENT`，其他错误继续抛出。

这条路径解决的是**写入撕裂**，不解决**多写者竞争**：两个进程同时写同一目标时，最后一次 `rename` 生效，前一次内容被覆盖。

**章节来源**
- [ashare-stocks.ts（main）:123-165](file://src/main/ashare-stocks.ts#L123-L165)

### 并发写入序列化

主进程用一张 `Map` 维护"路径 → 最后一个 Promise"的串行链：

- 所有变更按解析后的路径排队；Windows 上按小写路径比较，避免大小写差异绕过串行化。
- `mutate` 同时锁住调用方传入的路径和 `realpath` 后的真实目录；两者相同时只锁一次。
- 新建档案按 `upsert:<根目录>:<代码>` 单独排队，避免同一代码被并发创建成两份。
- 队列中的任务失败不会污染后续任务；失败后链会继续执行。

局限：

- **只在单个进程内有效**。两个 Kettu 实例、或一个 Kettu 加一个外部编辑器，不受这把锁约束。
- **不能防止最后写入者覆盖**。串行化保证顺序，不保证合并；后写的内容仍会覆盖先写的内容。
- **锁表是内存态**。进程重启后锁表清空，但磁盘上可能仍有多写者。

**章节来源**
- [ashare-stocks.ts（main）:167-205](file://src/main/ashare-stocks.ts#L167-L205)
- [ashare-stocks.ts（main）:480-535](file://src/main/ashare-stocks.ts#L480-L535)

### 撤销操作

交易预案、研究论点与身位修改都支持"撤销一次"。撤销记录只保存在主进程内存中：

```mermaid
stateDiagram-v2
    [*] --> Written
    Written --> UndoAvailable : "rememberUndo，最多 128 条"
    UndoAvailable --> Restored : "当前内容仍等于写入值"
    UndoAvailable --> Rejected : "内容已被改动"
    UndoAvailable --> Forgotten : "同一目录再次写入"
    Restored --> [*]
    Rejected --> [*]
    Forgotten --> [*]
```

**图表来源**
- [ashare-stocks.ts（main）:882-975](file://src/main/ashare-stocks.ts#L882-L975)

- 每个目录只保留最近一次可撤销记录；同目录的新写入会让旧的撤销记录失效。
- 撤销前会比较当前文件内容与"当时写入的内容"；不一致时报"内容已变化"，不会盲目回滚。
- 撤销表最多 128 条，超出后删除最早的一条。
- 撤销记录不落盘，应用重启后自然失效；这是"单步、短时"设计，不是版本历史。

**章节来源**
- [ashare-stocks.ts（main）:882-975](file://src/main/ashare-stocks.ts#L882-L975)
- [ashare-stocks.ts（main）:977-1050](file://src/main/ashare-stocks.ts#L977-L1050)

### 交易预案：交易日校验与休市日拒绝

交易预案的输入校验分两层：结构校验与交易日校验。

- 结构上必须是版本 1，`tradeDate` 为合法日期，`updatedAt` 为安全整数，买点与止损点必须是字符串，且至少有一个非空触发条件。
- 文本上限：买点 400、止损 400、支撑位 80、压力位 80、仓位上限 80、失效条件 400、补充纪律 1500 字符。
- 交易日校验调用 `isAshareTradingDay`：返回 `false` 时抛出 `${tradeDate} 为休市日，请选择交易日。`；周末直接判为休市；未收录年份返回 `null`。

`null` 的含义是"日历未覆盖，无法确认"，输入校验只拒绝明确的 `false`，因此跨出已收录年份的日期会被接受，但预案状态会显示为"交易日待确认"。当前内置日历覆盖 2026-01-01 至 2026-12-31，来源标注为 SSE/SZSE 2026；跨年后必须更新日历表，否则所有新日期都会退化为"待确认"。

预案状态由 `evaluatePlanDateStatus` 计算：

| 状态 | 含义 | 触发条件 |
|---|---|---|
| 有效 | 目标交易日就是下一个交易日 | 日历已确认且日期相等 |
| 待生效 | 目标日在未来 | 日历已确认且日期更晚 |
| 已过目标日 | 目标日已过去 | 早于下一个交易日 |
| 交易日待确认 | 无法确认是否开市 | 日历未覆盖或下一个交易日未确认 |
| 休市日，预案不适用 | 明确休市 | `isAshareTradingDay` 返回 `false` |

**章节来源**
- [ashare-stocks.ts（shared）:143-205](file://src/shared/ashare-stocks.ts#L143-L205)
- [ashare-stocks.ts（shared）:690-805](file://src/shared/ashare-stocks.ts#L690-L805)

### 研究摘要与研究论点的上限

"研究摘要"不是对会话正文的摘要，而是从本地研究论点生成的短文本：`formatStockThesisSummary` 取核心逻辑、关键分歧、失效条件，以及按日期倒序的**最近 2 条**时间线条目。因此它的信息量由研究论点本身的上限决定。

研究论点的硬上限：

| 字段 | 上限 |
|---|---|
| 核心逻辑 `coreLogic` | 500 字符，必填 |
| 关键分歧 `keyDivergence` | 400 字符 |
| 失效条件 `invalidation` | 400 字符 |
| 详细笔记 `details` | 4000 字符，允许换行 |
| 时间线条目 `summary` | 每条 200 字符 |
| 时间线条目数量 | 30 条 |

Agent 写入研究论点时使用补丁语义：只允许 `coreLogic`、`keyDivergence`、`invalidation`、`timeline`、`details` 五个字段；空补丁被拒绝；时间线按"日期 + 摘要"去重后合并；详细笔记默认追加而不是覆盖；合并结果会再次走完整校验，因此合并后超过 30 条时间线会被拒绝，而不是静默截断。

与本地上限相关的还有会话导出的量级限制：单次最多 1000 轮、单条 Markdown 最多 200,000 字符、合计最多 10,000,000 字符；读取档案时每批最多 500 个路径，分页读取每页最多 100 条。这些限制保证研究上下文不会无限膨胀。

**章节来源**
- [ashare-stocks.ts（shared）:211-300](file://src/shared/ashare-stocks.ts#L211-L300)
- [ashare-stocks.ts（main）:620-660](file://src/main/ashare-stocks.ts#L620-L660)
- [ashare-stocks.ts（main）:930-975](file://src/main/ashare-stocks.ts#L930-L975)
- [ashare-actions.ts:36-105](file://src/main/ashare-actions.ts#L36-L105)

### 为什么需要"Shared 校验 + Main 落盘"双层校验

这不是重复劳动，而是两个不同的信任位置：

- **Shared 层**是纯函数：字段白名单、文本上限、控制字符、股票代码、状态枚举、交易日、工具调用形状。它能在渲染进程、preload 与 agent-host 中复用，让错误在进入主进程前就以可读消息返回。
- **Main 层**是唯一持有文件系统权限的一层：绝对路径、`realpath`、`lstat`、元数据存在性、目录/文件类型、并发锁、原子写。它还必须在**读取时**重新解析文件，因为磁盘上的内容可能被外部程序改写。

只做 Shared 校验不够：Shared 代码运行在不可信的一侧，调用方可以绕过它直接发 IPC，或者直接编辑文件。只做 Main 校验也不够：错误会在跨进程后才暴露，Agent 拿不到清晰的修正提示，而且 Shared 与 Main 容易产生规则漂移。两层使用同一组常量和解析函数，才能让"上限"与"拒绝原因"保持一致。

需要特别说明的差异：Shared 对 `projectPath` 只检查字符串长度与 NUL，**不检查是否绝对路径**；绝对路径检查发生在 Main 的 `stockPathArg`。这不是遗漏，而是因为 Shared 不依赖 `node:path`，把平台相关的路径语义留在主进程。

**章节来源**
- [ashare-stocks.ts（shared）:42-125](file://src/shared/ashare-stocks.ts#L42-L125)
- [ashare-stocks.ts（shared）:525-660](file://src/shared/ashare-stocks.ts#L525-L660)
- [ashare-stocks.ts（main）:47-121](file://src/main/ashare-stocks.ts#L47-L121)

## Agent 侧写入边界

Agent 通过 `runAshareToolCall` 写入 A 股数据。它的顺序是：先校验，再定位目标，再落盘，最后广播变更事件。

```mermaid
sequenceDiagram
    participant A as "Agent"
    participant V as "validateAshareToolCall"
    participant R as "runAshareToolCall"
    participant T as "targetOf"
    participant M as "mutate"
    participant W as "writeAtomically"
    A->>V: "AshareToolCall"
    V-->>A: "非法则抛出可读错误"
    V->>R: "规范化后的调用"
    R->>R: "从配置读取工作区根目录"
    R->>T: "根目录 + projectPath + code"
    T->>M: "解析出的档案目录"
    M->>M: "realpath 与元数据断言"
    M->>W: "串行化后原子写入"
    W-->>M: "临时文件 rename"
    R-->>A: "ok、data、undoId"
```

**图表来源**
- [ashare-actions.ts:1-35](file://src/main/ashare-actions.ts#L1-L35)
- [ashare-stocks.ts（main）:167-205](file://src/main/ashare-stocks.ts#L167-L205)

约束与行为：

1. **先校验再执行**。任何字段、代码、日期、上限不合法都会在触碰文件前失败；异常被统一捕获为 `{ ok: false, error }`，不会把堆栈或本地路径回传给模型。
2. **根目录由应用决定**。工具调用不能提交根目录；根目录始终来自 `ashare-stocks-config.json` 或默认文档目录。`set_hot_sectors` 甚至不需要读取根目录。
3. **按代码寻址是强约束**。当调用携带股票代码时，目标由 `findStockArchive` 在根目录内扫描得出；同一代码存在多份档案时直接拒绝，不修改任何一份。新增档案也只能落在根目录下。
4. **大盘工作区固定在根目录下**。`MARKET` 代码会映射到根目录内的 `MARKET-大盘复盘`，不接受外部路径。
5. **写入前仍有元数据门槛**。即使路径来自模型，目标目录也必须已有合法的 `.kettu-stock.json`，否则 `mutate` 拒绝执行。
6. **写入后广播**。档案、热门板块、身位、预案、研究论点的变更事件在落盘后广播；写失败时不会产生"成功"事件。

需要如实说明的残余缺口：**当调用不带股票代码、只带 `projectPath` 时**，`targetOf` 直接读取该路径的元数据，随后在该路径写入；主进程没有再次断言"该目录位于工作区根目录之下"。因此，"Agent 绝对不能越过工作区根目录"目前只在**按代码寻址**与**删除**路径上成立，在 `projectPath` 直传路径上应视为待加固项。实际影响被两点收窄：目标目录必须已有合法档案元数据；写入仍受原子写与文件类型检查保护。但这不是完整的根目录隔离。

**章节来源**
- [ashare-actions.ts:1-209](file://src/main/ashare-actions.ts#L1-L209)
- [ashare-stocks.ts（main）:430-535](file://src/main/ashare-stocks.ts#L430-L535)
- [ashare-stocks.ts（main）:977-1050](file://src/main/ashare-stocks.ts#L977-L1050)

## 日志脱敏

### 脱敏规则

脱敏函数 `createRedactor` 的目标是"日志可以发给别人看，而不泄漏密钥和用户名"。它按三类输入工作：调用方登记的已知密钥、常见密钥形状、用户主目录。

| 目标 | 规则 | 结果 |
|---|---|---|
| PEM 私钥 | 匹配 `BEGIN ... PRIVATE KEY` 到 `END` 或文本结尾 | 整段替换为 `<redacted>`，截断的私钥也会被吞掉 |
| Bearer / Basic 凭证 | 方案名后至少 8 位的令牌 | 保留方案名，值替换 |
| Authorization 头 | `authorization` / `proxy-authorization` 的 `:` 或 `=` 值 | 保留头名，值替换；已由 Bearer/Basic 处理的不重复 |
| OpenAI 风格 API Key | `sk-` 开头、至少 16 位 | 整体替换 |
| GitHub Token | `ghp_`、`gho_`、`ghu_`、`ghs_`、`ghr_`、`github_pat_` | 整体替换 |
| AWS Key | `AKIA` / `ASIA` 加 16 位大写字母数字 | 整体替换 |
| JWT | `eyJ...` 三段式 | 整体替换 |
| URL 中的密码 | `scheme://user:password@host` 的密码段 | 保留用户名与 `@`，密码替换 |
| 密钥类命名的值 | 名称含 `api_key`、`secret`、`token`、`password`、`pwd`、`credential`、`private_key`、`access_key` 等，后接 `=` 或 `:` | 值替换；纯数字、布尔、`null`、`undefined`、`none`、星号与已脱敏值保留 |
| 已知密钥值 | 调用方通过 `secrets` 提供的字符串，长度至少 8 | 全文替换 |
| 用户主目录 | 纯路径、JSON 转义形式、Windows 正斜杠形式、URL 编码形式 | 替换为 `~`，且只匹配完整路径段，`/Users/ann` 不会误伤 `/Users/anna` |

需要明确的边界：

- **没有通用的 Cookie 规则**。`Cookie:` 请求头本身不在匹配范围内；其中形如 `session_token=...` 的键值会因"密钥类命名"规则被掩码，但普通 Cookie 名不会。
- **URL 查询参数只覆盖"密钥类命名"**。`?token=...`、`?api_key=...` 会被掩码；`?q=...`、`?page=...` 不会。URL 中的 userinfo 密码有单独规则。
- **绝对路径只处理主目录**。`/etc/...`、挂载点、项目目录中不以主目录开头的部分保持原样。
- **值太短不掩码**。已知密钥少于 8 位会被跳过，避免把普通单词整篇替换。

**章节来源**
- [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103)

### 测试覆盖的用例

`redact.test.ts` 用固定主目录 `/Users/ann` 覆盖了以下行为：

| 用例 | 验证点 |
|---|---|
| API Key、GitHub Token、AWS Key、JWT | 五类密钥全部消失，恰好产生 6 段脱敏标记 |
| Authorization 与 Bearer | `Bearer`、`authorization=`、JSON 中的 `Basic` 都被掩码 |
| 密钥类命名但保留计数 | `OPENAI_API_KEY`、`password`、`client_secret` 被掩码；`inputTokens`、`maxTokens` 保持原值 |
| 对象或数组不整体吞掉 | `apiKey` 对象、`tokens` 数组保留结构，内部 `api_key` 被掩码，脱敏后的 JSON 仍可解析 |
| URL 密码 | `https://ann:pa55word@...` 只掩码密码 |
| 截断的私钥 | 没有 `END` 也能整段掩码 |
| 已知密钥按值匹配 | 长值被掩码，短值 `short` 保留 |
| 主目录整段替换 | `/Users/ann` 变 `~`，`/Users/anna` 不变 |
| 主目录的 URL 编码 | `%2FUsers%2Fann` 变 `~`，大小写十六进制都能匹配 |
| Windows 主目录 | 纯路径、JSON 双反斜杠、`file://` 与百分号编码都能替换 |

**章节来源**
- [redact.test.ts:1-95](file://src/shared/log/redact.test.ts#L1-L95)

### 采集阶段的过滤点

日志有两条入口：通用日志写入与请求动作记录。请求记录在**采集阶段**就先做一次结构化裁剪，避免正文进入日志。

`requests.ts` 的规则：

- **文本只留长度**。字符串参数若不是 ID 或枚举，写成 `<N chars>`；提示词、路径、搜索词都不会以原文出现。
- **密钥类键直接省略**。键名匹配 `key|token|secret|passw|credential` 且不是 ID 时，值写成 `<omitted>`。
- **ID 与枚举保留**。键名匹配 `id` 结尾或属于 `agentId`、`method`、`mode`、`status` 等枚举集合，且长度不超过 128，才保留原值。
- **ID 数组最多列 20 个**。超出部分写成 `<N more>`；普通数组只写 `<N items>`；对象只写 `<object>`。
- **高频读方法降级**。以 `get`、`list`、`read`、`watch` 等动作结尾的方法归为读操作，通常以 debug 级别记录，避免轮询刷屏。
- **终端输入不记录**。`terminals.input` 与 `terminals.ack` 被明确排除，键盘输入永远不进入日志。

**章节来源**
- [requests.ts:1-150](file://src/shared/log/requests.ts#L1-L150)

### 脱敏发生在写入前，而不是展示前

`process-log.ts` 的写入链路是：组装记录 → `JSON.stringify` → `redact` → 写入轮转文件。也就是说，**磁盘上的日志行本身已经是脱敏后的内容**，不是等到界面展示时才处理。

```mermaid
flowchart LR
    Call["业务调用 writeLog 或 sideLog"] --> Level{"级别通过且未被限流"}
    Level -->|否| Drop["丢弃并累计计数"]
    Level -->|是| Record["组装 JSON 记录"]
    Record --> Truncate["超长消息截断到 64KB"]
    Truncate --> Serialize["JSON.stringify"]
    Serialize --> Redact["createRedactor 脱敏"]
    Redact --> File["RotatingFile 落盘"]
```

**图表来源**
- [process-log.ts:180-235](file://src/shared/log/process-log.ts#L180-L235)
- [process-log.ts:237-300](file://src/shared/log/process-log.ts#L237-L300)

链路细节：

- 默认脱敏器使用当前用户主目录，并读取进程内登记的密钥集合；`addLogSecret` 最多保留 256 个值，最新的优先。
- 每条记录写入前都会整体脱敏，包括错误堆栈、`data` 字段与第三方库通过 `console` 打印的内容。
- 请求记录在进入 `writeLog` 前已经做过一次结构化裁剪，因此是"采集裁剪 + 写入脱敏"两道处理。
- 子进程（agent-host、工具宿主）通过环境变量继承日志目录与级别，读取后立即删除这些变量，避免把它们传给 Agent 启动的 shell。
- 单来源每分钟最多 600 行，单条消息最多 64KB；超出后截断并记录原长度。
- 日志按 10MB × 5 份轮转，目录总量上限 500MB；详细记录单独放在 `verbose-` 前缀文件中，保留更短。
- 崩溃转储只留在本机，崩溃上报明确关闭上传。

一个容易被忽略的细节：开启 `echo`（开发运行或父进程要求）时，**控制台回显使用的是未脱敏的原始消息**，而文件内容仍然经过脱敏。终端输出不属于日志文件，因此不要把开发终端的滚动缓冲当作已脱敏材料。

**章节来源**
- [process-log.ts:1-70](file://src/shared/log/process-log.ts#L1-L70)
- [process-log.ts:100-140](file://src/shared/log/process-log.ts#L100-L140)
- [process-log.ts:180-300](file://src/shared/log/process-log.ts#L180-L300)
- [process-log.ts:302-397](file://src/shared/log/process-log.ts#L302-L397)
- [app-log.ts:95-200](file://src/main/app-log.ts#L95-L200)

## 诊断包边界

主进程的诊断对象是一个**元数据快照**，不是会话导出。`mainDiagnostics` 收集：

| 分类 | 字段 |
|---|---|
| 应用 | 名称、版本、是否打包 |
| 运行时 | Electron、Chrome、Node、V8 版本 |
| 系统 | 平台、架构、操作系统版本 |
| 环境 | `PATH`、`SHELL` |
| 启动 | 从启动到可交互的毫秒数 |
| Agent Host | 主机状态与监管事件历史 |

它**不收集**：会话正文、提示词、模型回复、API Key、Token、Cookie、A 股档案内容、交易预案与研究论点。

需要如实指出的两点：

1. **这个函数不做脱敏**。它只挑选字段，`PATH` 与 `SHELL` 是原始环境变量字符串，未经 `createRedactor` 处理。若 `PATH` 中包含用户名目录或私有工具路径，诊断内容会原样带出这些路径。日志文件的脱敏不会自动覆盖诊断对象。
2. **导出链路不能假设"诊断已脱敏"**。在已核对的主进程构造点，没有看到对诊断对象的二次脱敏；因此任何新增字段都应先按"可能被公开粘贴"的标准审查，避免把会话文本、密钥或完整路径加入诊断。

崩溃转储与诊断是两件事：转储是本地二进制文件，启动时明确设置不上传；诊断是结构化字段，是否分享由用户决定。二者都不应包含密钥。

**章节来源**
- [diagnostics.ts:1-27](file://src/main/diagnostics.ts#L1-L27)
- [app-log.ts:95-135](file://src/main/app-log.ts#L95-L135)

## 免责与边界声明

本节把产品边界写成可核对的承诺，避免读者把研究工具误当成交易工具。

1. **无远端研究服务**。股票档案、交易预案、研究论点、研究摘要与大盘复盘都保存在本地 JSON/Markdown 文件中；没有账户、云端同步、团队共享或服务端存档。把工作区放进云盘或 Git 仓库是用户自己的选择，随之产生的暴露风险也由该选择带来。
2. **不连接券商、不下单**。Kettu 不读取资金账户、不持有交易权限、不生成可执行的委托指令，也不对接任何券商接口。交易预案中的"买点""止损""仓位上限"只是研究记录。
3. **研究输出不构成投资建议**。交易预案、研究论点、研究摘要与大盘复盘均由用户或 Agent 根据本地资料整理，可能存在错误、过时或片面；它们不构成证券投资咨询意见，不承诺收益，也不代替持牌机构的建议。
4. **历史数据不是实时行情**。档案中的涨停、板块、身位、日期状态都是写入时的快照；`planDateLabel` 只判断"预案相对下一个交易日"的状态，不代表当前盘口。实时判断必须以交易所或券商的正式行情为准。
5. **名称查询是唯一对外请求**。新增股票档案时，应用可能向公开行情接口请求股票名称，只解析名称字段，2.5 秒超时，失败则用代码作为名称；该请求不携带账户、持仓或研究内容。
6. **本地文件由用户负责保管**。应用不加密档案内容，也不阻止外部程序读取；磁盘加密、目录权限、备份范围与共享对象由用户控制。

**章节来源**
- [ashare-stocks.ts（main）:1052-1089](file://src/main/ashare-stocks.ts#L1052-L1089)
- [ashare-stocks.ts（shared）:690-805](file://src/shared/ashare-stocks.ts#L690-L805)
- [app-log.ts:95-135](file://src/main/app-log.ts#L95-L135)

## 风险清单与加固检查表

### 高风险项

| 风险 | 检查方法 | 修复与加固建议 | 代码依据 |
|---|---|---|---|
| 档案明文存储敏感研究内容 | 打开工作区中的 `plan-latest.json`、`thesis.json`、`research-note.md`，确认是否为可直接阅读的明文 | 开启全盘加密；限制工作区目录权限；不要把密钥、账户口令、个人信息写进笔记字段；共享前手动审查 | [ashare-stocks.ts（main）:717-880](file://src/main/ashare-stocks.ts#L717-L880) |
| 日志泄漏密钥 | 在日志目录搜索 `sk-`、`ghp_`、`AKIA`、`eyJ`、`Authorization`、主目录路径；运行脱敏测试 | 在密钥进入进程时调用 `addLogSecret`；不要拼接未登记的动态密钥；把 Cookie 与自定义鉴权头加入脱敏规则或采集阶段排除 | [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103) |
| 路径穿越或符号链接逃逸 | 构造一个位于根目录之外、但含合法 `.kettu-stock.json` 的目录，用不带代码的 `projectPath` 发起预案/研究论点写入；再测试中间分量为符号链接的路径 | 在 `mutate`/`targetOf` 中增加"`realpath` 后必须是根目录的直接子目录"断言；对 `projectPath` 直传分支强制根目录包含检查 | [ashare-actions.ts:1-35](file://src/main/ashare-actions.ts#L1-L35) |
| 并发写覆盖 | 同时启动两个实例写同一档案；或写入时用外部编辑器修改同一文件 | 单实例运行；跨进程文件锁；写入前比较版本号或修改时间；把"最后写入者覆盖"写进用户提示 | [ashare-stocks.ts（main）:167-205](file://src/main/ashare-stocks.ts#L167-L205) |
| 上限缺失或被绕过 | 直接编辑 `thesis.json` 把时间线加到 30 条以上、把 `details` 加到 4000 字符以上，再打开界面 | 读取时保持严格解析并显式报错；新增字段必须同时加入 Shared 常量与 Main 校验；不要把上限只放在界面上 | [ashare-stocks.ts（shared）:1-20](file://src/shared/ashare-stocks.ts#L1-L20) |

### 中低风险项

| 风险 | 检查方法 | 修复与加固建议 | 代码依据 |
|---|---|---|---|
| 撤销记录只存在内存 | 修改预案后重启应用，再尝试撤销 | 在界面明确"撤销仅限本次运行"；如需长期回滚，应另做版本文件而不是扩大内存表 | [ashare-stocks.ts（main）:882-930](file://src/main/ashare-stocks.ts#L882-L930) |
| 诊断包含原始 `PATH`/`SHELL` | 打开诊断内容，检查是否出现用户名目录或私有工具路径 | 导出前对诊断对象做一次 `createRedactor`；或只保留布尔化的环境信息 | [diagnostics.ts:1-27](file://src/main/diagnostics.ts#L1-L27) |
| 交易日历只覆盖 2026 | 把预案日期设为 2027 年，观察状态是否为"交易日待确认" | 每年更新 `closuresByYear`；跨年前发布提醒；不要让"待确认"被误读为"可交易" | [ashare-stocks.ts（shared）:690-760](file://src/shared/ashare-stocks.ts#L690-L760) |
| Cookie 未被专门脱敏 | 在测试日志中写入 `Cookie: sid=...`，检查是否残留 | 在采集阶段排除 Cookie 头；或增加 Cookie 解析规则，逐项掩码 | [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103) |
| 开发终端回显未脱敏 | 以 echo 模式运行，观察 stdout 是否出现原始密钥 | 开发环境避免打印真实密钥；把 echo 视为调试通道而非分享材料 | [process-log.ts:180-235](file://src/shared/log/process-log.ts#L180-L235) |
| 外部编辑破坏结构 | 手动把 `plan-latest.json` 改成非法 JSON，再打开界面 | 读取失败应显式提示并保留原文件；提供备份或"另存为"恢复路径 | [ashare-stocks.ts（main）:717-800](file://src/main/ashare-stocks.ts#L717-L800) |
| 重复档案导致写入拒绝 | 在根目录放两个同代码目录，观察新增/更新行为 | 保留"拒绝修改任何一份"的行为；提供重复目录提示，由用户合并 | [ashare-stocks.ts（main）:430-535](file://src/main/ashare-stocks.ts#L430-L535) |

### 发布前自检清单

- [ ] 新增的 A 股字段同时出现在 Shared 白名单、文本上限与 Main 写入路径中。
- [ ] 新增的任何路径参数都经过"绝对路径 + 无 NUL + `realpath` + 根目录包含"四步检查。
- [ ] 新增的文件写入使用 `writeAtomically`，不直接 `writeFile` 覆盖目标。
- [ ] 新增的密钥来源调用 `addLogSecret`，并有对应的脱敏测试用例。
- [ ] 新增的诊断字段通过"如果被公开粘贴"审查。
- [ ] 研究输出界面保留"不构成投资建议"和"历史数据非实时行情"的提示。
- [ ] 交易日历在跨年前更新，并验证休市日拒绝消息仍然清晰。
- [ ] 任何新的远端请求都在文档中明确说明目的、数据范围与失败回退。

## 安全问题报告渠道

依据仓库根目录的 `SECURITY.md`：

| 项目 | 说明 |
|---|---|
| 报告方式 | 通过 GitHub 的私密漏洞报告（Security advisories）提交 |
| 不应使用 | 公开 issue、pull request 或 discussion |
| 支持版本 | 只有最新发布版本会获得安全修复 |
| 响应 | 维护者会阅读每一份报告并回复 |
| 修复与披露 | 确认的漏洞会在新版本中修复，并随版本发布安全公告 |

报告时建议附上：受影响的版本与应用平台、可复现步骤、涉及的文件或功能、实际影响（读到什么、写到什么、是否需要本地用户权限）。如果必须提供日志或诊断内容，请先自行删除密钥、Cookie、会话正文与个人路径；仓库提供的脱敏函数可以作为第一道处理，但它不保证覆盖所有自定义格式。

**章节来源**
- [SECURITY.md:1-11](file://SECURITY.md#L1-L11)

## 附录：关键上限速查

| 常量或位置 | 值 | 作用 |
|---|---|---|
| `MAX_THESIS_TIMELINE_ITEMS` | 30 | 研究论点时间线条目上限 |
| `THESIS_TEXT_LIMITS.coreLogic` | 500 | 核心逻辑上限 |
| `THESIS_TEXT_LIMITS.keyDivergence` | 400 | 关键分歧上限 |
| `THESIS_TEXT_LIMITS.invalidation` | 400 | 失效条件上限 |
| `THESIS_TEXT_LIMITS.details` | 4000 | 详细笔记上限 |
| `THESIS_TEXT_LIMITS.entrySummary` | 200 | 单条时间线上限 |
| `PLAN_TEXT_LIMITS.buyTrigger` | 400 | 买点描述上限 |
| `PLAN_TEXT_LIMITS.stopLossTrigger` | 400 | 止损描述上限 |
| `PLAN_TEXT_LIMITS.supportLevel` | 80 | 支撑位上限 |
| `PLAN_TEXT_LIMITS.resistanceLevel` | 80 | 压力位上限 |
| `PLAN_TEXT_LIMITS.positionLimit` | 80 | 仓位上限描述上限 |
| `PLAN_TEXT_LIMITS.invalidation` | 400 | 预案失效条件上限 |
| `PLAN_TEXT_LIMITS.notes` | 1500 | 补充纪律上限 |
| `MAX_PINNED_SECTORS` | 50 | 置顶板块上限 |
| `MAX_CUSTOM_SECTORS` | 100 | 自定义板块上限 |
| `MAX_STOCK_CONCEPTS` | 10 | 单只股票概念上限 |
| `MAX_STOCK_UPSERT_ITEMS` | 20 | 单次批量新增/更新上限 |
| 角色快照 | 1000 | 单档案的会话身位快照上限 |
| 会话导出 | 1000 轮 / 单条 200,000 / 合计 10,000,000 字符 | 会话导出量级上限 |
| 档案读取 | 每批 500 个路径 / 每页 100 条 | 批量读取与分页上限 |
| 撤销表 | 128 条 | 单进程撤销记录上限 |
| 日志 | 单条 64KB / 单来源每分钟 600 行 / 单文件 10MB × 5 / 目录 500MB | 日志容量与速率上限 |

**章节来源**
- [ashare-stocks.ts（shared）:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [ashare-stocks.ts（shared）:143-205](file://src/shared/ashare-stocks.ts#L143-L205)
- [ashare-stocks.ts（main）:620-660](file://src/main/ashare-stocks.ts#L620-L660)
- [process-log.ts:1-40](file://src/shared/log/process-log.ts#L1-L40)