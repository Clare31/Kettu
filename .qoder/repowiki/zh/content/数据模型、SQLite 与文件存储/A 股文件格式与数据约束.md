# A 股文件格式与数据约束

<cite>
**本文引用的文件**
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/agent-host/ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [src/agent-host/ashare/context.ts](file://src/agent-host/ashare/context.ts)
</cite>

## 目录

1. [引言](#引言)
2. [目录布局](#目录布局)
3. [股票档案：`.kettu-stock.json`](#股票档案kettu-stockjson)
4. [交易预案：`plan-latest.json` 与 `plans/<tradeDate>.md`](#交易预案plan-latestjson-与-planstradedatemd)
5. [研究论点：`thesis.json` 与研究摘要导出](#研究论点thesisjson-与研究摘要导出)
6. [身位、板块与概念](#身位板块与概念)
7. [全部上限一览](#全部上限一览)
8. [枚举与排序](#枚举与排序)
9. [校验行为](#校验行为)
10. [写入安全、并发与撤销](#写入安全并发与撤销)
11. [会话快照与工作区配置](#会话快照与工作区配置)
12. [故障排查](#故障排查)
13. [结语与本地数据声明](#结语与本地数据声明)

## 引言

本章说明「股票档案」在磁盘上的确切形态，以及所有写入都必须通过的校验规则。规则以 `src/shared/ashare-stocks.ts` 与 `src/shared/stock-memory.ts` 中的导出常量和解析函数为唯一依据；主进程 `src/main/ashare-stocks.ts` 负责在落盘时执行这些规则，并额外承担路径安全检查、原子写入、并发串行化与撤销记录。

对使用者而言，可以把它理解为三层约定：第一层是「文件放在哪里、叫什么名字」；第二层是「每个 JSON 里允许出现哪些字段、字段有多长、文本能否换行」；第三层是「写入失败时会发生什么」。三层都遵守同一个原则：宁可将不合规的档案视为不存在，也不让半截数据污染工作区。

## 目录布局

工作区根目录下，每只股票独占一个目录。目录名由「六位代码 + 规范化后的名称」组成，例如 `600519-贵州茅台`；名称中的路径分隔符、空白和 Windows 保留字符会被替换为连字符，并截断到 40 个字符。若名称清理后为空，则退化为仅使用代码。大盘复盘工作区使用固定目录名 `MARKET-大盘复盘`。

目录内部的文件职责如下：

| 文件或目录 | 常量 | 用途 | 是否必需 |
| --- | --- | --- | --- |
| `.kettu-stock.json` | `STOCK_META_FILE` | 股票档案元数据，决定该目录是否被识别为有效档案 | 必需，缺失则该目录被忽略 |
| `plan-latest.json` | `STOCK_PLAN_FILE` | 当前有效的交易预案（结构化） | 可选 |
| `plans/<tradeDate>.md` | 无独立常量 | 面向人阅读的交易计划，按交易日命名 | 随预案生成 |
| `thesis.json` | `STOCK_THESIS_FILE` | 研究论点（结构化） | 可选 |
| `research-note.md` | `STOCK_RESEARCH_NOTE_FILE` | 研究论点的可读导出，Kettu 自动生成 | 随研究论点生成 |
| `snapshots/<sha256(sessionId)>.json` | 无独立常量 | 会话首次进入该档案时的研究快照 | 可选，首次会话创建 |
| `chats/` | 无独立常量 | 会话导出目录，写入 Markdown 记录 | 创建档案时自动建立 |

用户数据目录下另有一个 `ashare-stocks-config.json`，保存「工作区根目录」以及置顶板块、自定义板块配置。它不属于任何单只股票，因此不放在工作区根目录内。

```mermaid
graph TD
    Root["工作区根目录"] --> StockDir["股票目录<br/>code-名称"]
    Root --> MarketDir["MARKET-大盘复盘<br/>kind=market"]
    StockDir --> Meta[".kettu-stock.json<br/>股票档案"]
    StockDir --> Plan["plan-latest.json<br/>当前交易预案"]
    StockDir --> Plans["plans/交易日.md<br/>人类可读交易计划"]
    StockDir --> Thesis["thesis.json<br/>研究论点"]
    StockDir --> Note["research-note.md<br/>研究摘要导出"]
    StockDir --> Snap["snapshots/sha256(sessionId).json<br/>会话首次快照"]
    StockDir --> Chats["chats/会话导出.md"]
    UserData["用户数据目录"] --> Config["ashare-stocks-config.json<br/>根目录与板块配置"]
```

**图表源码**
- [src/shared/ashare-stocks.ts:1-5](file://src/shared/ashare-stocks.ts#L1-L5)
- [src/main/ashare-stocks.ts:57-57](file://src/main/ashare-stocks.ts#L57-L57)
- [src/main/ashare-stocks.ts:344-380](file://src/main/ashare-stocks.ts#L344-L380)
- [src/main/ashare-stocks.ts:482-500](file://src/main/ashare-stocks.ts#L482-L500)
- [src/main/ashare-stocks.ts:730-747](file://src/main/ashare-stocks.ts#L730-L747)
- [src/main/ashare-stocks.ts:786-798](file://src/main/ashare-stocks.ts#L786-L798)
- [src/agent-host/ashare/snapshot.ts:26-53](file://src/agent-host/ashare/snapshot.ts#L26-L53)

**本节源码**
- [src/shared/ashare-stocks.ts:1-5](file://src/shared/ashare-stocks.ts#L1-L5)
- [src/main/ashare-stocks.ts:344-350](file://src/main/ashare-stocks.ts#L344-L350)
- [src/main/ashare-stocks.ts:352-380](file://src/main/ashare-stocks.ts#L352-L380)
- [src/main/ashare-stocks.ts:482-500](file://src/main/ashare-stocks.ts#L482-L500)
- [src/main/ashare-stocks.ts:177-203](file://src/main/ashare-stocks.ts#L177-L203)

## 股票档案：`.kettu-stock.json`

`.kettu-stock.json` 是目录的「身份证」。只有它能被 `parseStockProjectMeta` 成功解析，该目录才会出现在档案列表中。

### 字段定义

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `version` | 数字字面量 | 是 | 必须严格等于 `1`，否则档案被视为无效 |
| `kind` | `'stock' \| 'market'` | 是 | `stock` 必须搭配六位股票代码；`market` 必须搭配代码 `MARKET` |
| `code` | 字符串 | 是 | 股票为六位数字（可带 `.SH` / `.SZ` / `.BJ` 后缀，且后缀必须与代码推断出的交易所一致）；大盘为固定的 `MARKET` |
| `symbol` | 字符串或 `null` | 是 | 由 `code` 推导：股票为 `<code>.<exchange>`，大盘必须为 `null`；与推导值不一致则档案被忽略 |
| `name` | 字符串 | 是 | 去除首尾空白后不得为空，长度不超过 60 个字符 |
| `status` | 枚举 | 是 | 只能是 `holding`、`watching`、`tracking`、`closed` |
| `createdDate` | 字符串 | 是 | `YYYY-MM-DD`，年份限定在 1990–2099，且必须是真实存在的日期；不要求是交易日 |
| `sector` | 字符串 | 否 | 去除首尾空白后不超过 40 个字符，禁止控制字符；为空时字段不写入 |
| `concepts` | 字符串数组 | 否 | 最多 10 项，每项不超过 40 个字符并禁止控制字符；自动去重；与 `sector` 同名的概念会被移除 |
| `note` | 字符串 | 否 | 不超过 300 个字符，单行，不允许换行；为空时字段不写入 |
| `currentRole` | 身位对象 | 否 | 仅 `kind=stock` 允许；结构见「身位、板块与概念」 |
| `roleSnapshots` | 以会话 ID 为键的对象 | 否 | 最多 1000 条；键必须通过会话 ID 校验，值必须通过身位校验；写入路径仅允许股票工作区 |

交易所推断规则是固定的：六位代码以 `6` 或 `5` 开头归上海，以 `0`、`3`、`1` 开头归深圳，以 `4`、`8` 或 `92` 开头归北京。工具调用中的代码参数比档案更严格——必须是「纯六位数字」，不能带交易所后缀。

大盘复盘使用 `kind=market` 与 `code=MARKET`，`symbol` 固定为 `null`，并且任何身位写入都会被拒绝。大盘目录的默认名称是「大盘每日复盘」，首次创建时状态为 `watching`。

### 档案校验流程

```mermaid
flowchart TD
    Start["读取 .kettu-stock.json"] --> ParseJson["JSON.parse"]
    ParseJson -->|解析失败| Null["返回 null<br/>目录被忽略"]
    ParseJson --> Version{"version 等于 1？"}
    Version -->|否| Null
    Version -->|是| Input["parseCreateStockProjectInput<br/>kind / code / name / status / createdDate<br/>sector / concepts / note / currentRole"]
    Input -->|抛出错误| Null
    Input --> Symbol{"symbol 与 code 推导一致？"}
    Symbol -->|否| Null
    Symbol -->|是| Snap{"roleSnapshots 不超过 1000 条<br/>且键与值均合法？"}
    Snap -->|否| Null
    Snap -->|是| Ok["返回 StockProjectMeta"]
```

**图表源码**
- [src/shared/ashare-stocks.ts:327-409](file://src/shared/ashare-stocks.ts#L327-L409)
- [src/main/ashare-stocks.ts:294-309](file://src/main/ashare-stocks.ts#L294-L309)

**本节源码**
- [src/shared/ashare-stocks.ts:290-409](file://src/shared/ashare-stocks.ts#L290-L409)
- [src/shared/ashare-stocks.ts:683-699](file://src/shared/ashare-stocks.ts#L683-L699)
- [src/main/ashare-stocks.ts:294-342](file://src/main/ashare-stocks.ts#L294-L342)
- [src/main/ashare-stocks.ts:482-500](file://src/main/ashare-stocks.ts#L482-L500)

## 交易预案：`plan-latest.json` 与 `plans/<tradeDate>.md`

交易预案是一份「针对某个交易日的计划」。结构化数据写在 `plan-latest.json`，同一份内容会同时导出为 `plans/<tradeDate>.md` 供人阅读。保存时先写 Markdown，再写 JSON；删除时两者一起清理。`plans/` 目录按日期累积，删除预案只会清理当前 `plan-latest.json` 对应的那一个日期文件。

### 字段定义

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `version` | 数字字面量 | 是 | 必须为 `1` |
| `tradeDate` | 字符串 | 是 | 必须是合法日期（1990–2099） |
| `updatedAt` | 数字 | 是 | 安全整数，范围 0 到 `8_640_000_000_000_000`，由写入方自动生成 |
| `buyTrigger` | 字符串 | 是（可为空串） | 不超过 400 个字符，单行；与 `stopLossTrigger` 至少有一个非空 |
| `stopLossTrigger` | 字符串 | 是（可为空串） | 不超过 400 个字符，单行；与 `buyTrigger` 至少有一个非空 |
| `supportLevel` | 字符串 | 否 | 不超过 80 个字符，单行；为空则不写入 |
| `resistanceLevel` | 字符串 | 否 | 不超过 80 个字符，单行；为空则不写入 |
| `positionLimit` | 字符串 | 否 | 不超过 80 个字符，单行；为空则不写入 |
| `invalidation` | 字符串 | 否 | 不超过 400 个字符，单行；为空则不写入 |
| `notes` | 字符串 | 否 | 不超过 1500 个字符，**允许换行**；为空则不写入 |

人类可读的 `plans/<tradeDate>.md` 固定包含：标题（名称 + 交易日 + 交易计划）、标的、更新时间，以及「超预期买点」「不及预期止损」「支撑位」「压力位」「仓位上限」「失效条件」「补充纪律」七个段落；未填写的段落显示为「未设置」。

### 休市日拒绝

写入前，`parseStockTradePlanInput` 会调用交易日判断。若 `isAshareTradingDay` 明确返回 `false`（周六、周日，或内置休市日清单中的日期），则抛出「`<日期>` 为休市日，请选择交易日。」。若该年份尚未内置休市日清单，函数返回 `null`，此时**不会**拒绝写入，而是把预案标记为「交易日待确认」。

内置日历覆盖 2026-01-01 至 2026-12-31，来源标注为 `SSE/SZSE 2026`；其他年份只能依据「周末规则」判断，工作日一律视为待确认。

**本节源码**
- [src/shared/ashare-stocks.ts:117-191](file://src/shared/ashare-stocks.ts#L117-L191)
- [src/shared/ashare-stocks.ts:701-706](file://src/shared/ashare-stocks.ts#L701-L706)
- [src/shared/ashare-stocks.ts:733-776](file://src/shared/ashare-stocks.ts#L733-L776)
- [src/main/ashare-stocks.ts:690-747](file://src/main/ashare-stocks.ts#L690-L747)

## 研究论点：`thesis.json` 与研究摘要导出

`thesis.json` 保存长期研究论点；`research-note.md` 是它的只读导出，由 Kettu 自动重写。导出文件开头会明确提示：直接编辑该 Markdown 不会写回 `thesis.json`，修改必须通过 Kettu 研究论点完成。

### 字段定义

| 字段 | 类型 | 必填 | 约束 |
| --- | --- | --- | --- |
| `version` | 数字字面量 | 是 | 必须为 `1` |
| `updatedAt` | 数字 | 是 | 安全整数，上限为 `8_640_000_000_000_000` 减去 8 小时（为时区留出余量） |
| `updatedBy` | 枚举 | 是 | 只能是 `user` 或 `agent` |
| `coreLogic` | 字符串 | 是 | 去除首尾空白后不得为空，不超过 500 个字符，单行 |
| `keyDivergence` | 字符串 | 否 | 不超过 400 个字符，单行；为空则不写入 |
| `invalidation` | 字符串 | 否 | 不超过 400 个字符，单行；为空则不写入 |
| `details` | 字符串 | 否 | 不超过 4000 个字符，**允许换行**；为空则不写入 |
| `timeline` | 数组 | 否 | 最多 30 条；每条只允许 `date` 与 `summary` 两个字段，`date` 必须是合法日期，`summary` 去除空白后非空且不超过 200 个字符 |

时间线条目采用「日期 + 摘要」的扁平结构，不包含作者、来源等额外字段；出现未知字段会被当作非法。

`research-note.md` 的导出结构固定为：标题、自动导出提示、更新时间、「核心逻辑」「关键分歧」「失效条件」「演变记录」「详细笔记」。其中「演变记录」按 `- 日期 摘要` 逐条列出。

智能体写入研究论点时使用「补丁」语义：允许不带 `coreLogic` 的局部更新，但补丁不能为空；空的时间线会被删除。合并时，新的 `details` 若不以既有内容开头，会追加在旧内容之后；时间线条目按「日期 + 摘要」去重后追加。合并完成后仍会重新走一遍完整校验，因此 30 条上限、4000 字符上限依旧生效。

**本节源码**
- [src/shared/ashare-stocks.ts:193-271](file://src/shared/ashare-stocks.ts#L193-L271)
- [src/main/ashare-stocks.ts:771-811](file://src/main/ashare-stocks.ts#L771-L811)
- [src/main/ashare-stocks.ts:908-925](file://src/main/ashare-stocks.ts#L908-L925)

## 身位、板块与概念

「身位」描述一只股票在当下题材中的角色，由 `theme`（题材）、`role`（角色）和可选的 `reason`（原因）组成。

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| `theme` | 是 | 去除空白后非空，不超过 40 个字符，单行 |
| `role` | 是 | 去除空白后非空，不超过 40 个字符，单行 |
| `reason` | 否 | 不超过 300 个字符，单行；为空则不写入 |

身位对象同样使用字段白名单，只接受上述三个键。身位有两个落点：

- `currentRole`：档案级身位，写入 `.kettu-stock.json`；
- `roleSnapshots`：按会话 ID 保存的身位快照，用于「当时的判断」，最多 1000 条。

身位的作用域由 `StockRoleScope` 控制：`stock` 只写档案级身位，`session` 只写会话快照，`both` 同时写两处。大盘工作区没有身位，任何身位写入都会失败。更新板块时，如果旧身位的 `theme` 与新板块不一致，会被自动改为新板块名称，避免「身位题材」与「档案板块」长期冲突。

内置身位预置值为：`总龙头`、`情绪先锋`、`中军`、`补涨`、`套利`。这些是界面提供的快捷选项，落盘时仍是普通的 `theme` / `role` 文本，不限制只能取这五个值。

### 板块与概念

板块名和概念名共用同一套文本规范化规则：去除首尾空白、非空、不超过 40 个字符、禁止控制字符（包括 C0 控制符与 127–159 的 C1 控制符）。`sector` 是单值；`concepts` 是数组，最多 10 项，解析时会去重，并把与 `sector` 同名的概念移除，避免同一概念在两层重复出现。

用户输入的概念文本支持以中文逗号、英文逗号、顿号、分号或空白分隔；该输入路径会截取前 10 项，而直接提交数组的路径在超过 10 项时会报错，而不是静默截断。

置顶板块保存在用户配置中，最多 50 个；自定义板块最多 100 个。置顶与取消置顶的集合必须非空且互不重叠。

**本节源码**
- [src/shared/ashare-stocks.ts:32-39](file://src/shared/ashare-stocks.ts#L32-L39)
- [src/shared/ashare-stocks.ts:57-88](file://src/shared/ashare-stocks.ts#L57-L88)
- [src/shared/ashare-stocks.ts:105-115](file://src/shared/ashare-stocks.ts#L105-L115)
- [src/main/ashare-stocks.ts:205-259](file://src/main/ashare-stocks.ts#L205-L259)
- [src/main/ashare-stocks.ts:538-570](file://src/main/ashare-stocks.ts#L538-L570)
- [src/main/ashare-stocks.ts:978-1036](file://src/main/ashare-stocks.ts#L978-L1036)

## 全部上限一览

下表把所有硬性上限集中列出。除特别说明外，长度均按 JavaScript 字符串长度计算，并在校验「原始值」时判断上限，之后再去除首尾空白。

| 常量或规则 | 上限 | 作用对象 |
| --- | --- | --- |
| `MAX_THESIS_TIMELINE_ITEMS` | 30 | 研究论点时间线条目数 |
| `THESIS_TEXT_LIMITS.coreLogic` | 500 | 核心逻辑 |
| `THESIS_TEXT_LIMITS.keyDivergence` | 400 | 关键分歧 |
| `THESIS_TEXT_LIMITS.invalidation` | 400 | 失效条件 |
| `THESIS_TEXT_LIMITS.details` | 4000 | 详细笔记（可换行） |
| `THESIS_TEXT_LIMITS.entrySummary` | 200 | 时间线条目摘要 |
| `STOCK_ROLE_LIMITS.theme` | 40 | 身位题材 |
| `STOCK_ROLE_LIMITS.role` | 40 | 身位角色 |
| `STOCK_ROLE_LIMITS.reason` | 300 | 身位原因 |
| `PLAN_TEXT_LIMITS.buyTrigger` | 400 | 买点触发条件 |
| `PLAN_TEXT_LIMITS.stopLossTrigger` | 400 | 止损触发条件 |
| `PLAN_TEXT_LIMITS.supportLevel` | 80 | 支撑位 |
| `PLAN_TEXT_LIMITS.resistanceLevel` | 80 | 压力位 |
| `PLAN_TEXT_LIMITS.positionLimit` | 80 | 仓位上限 |
| `PLAN_TEXT_LIMITS.invalidation` | 400 | 预案失效条件 |
| `PLAN_TEXT_LIMITS.notes` | 1500 | 预案补充纪律（可换行） |
| `MAX_PINNED_SECTORS` | 50 | 置顶板块数 |
| `MAX_CUSTOM_SECTORS` | 100 | 自定义板块数 |
| `MAX_STOCK_CONCEPTS` | 10 | 单只股票概念数 |
| `MAX_STOCK_UPSERT_ITEMS` | 20 | 一次批量新增/更新档案的条目数 |
| `MAX_STOCK_MEMORY` | 16000 | 历史研究摘要文本长度 |
| `MAX_STOCK_SOURCES` | 40 | 研究摘要引用的来源条数 |
| `roleSnapshots` 条数 | 1000 | 档案内会话身位快照 |
| 板块/概念名 | 40 个字符 | 单个名称，且禁止控制字符 |
| 档案名称 | 60 个字符 | `name` |
| 档案备注 | 300 个字符 | `note` |
| 会话 ID | 200 个字符 | `sessionId`，且首字符必须是字母或数字 |

此外还有若干与具体写入通道相关的限制：档案路径最长 4096 个字符且必须是绝对路径；批量读取最多 500 个路径；快照文件最大 4 MiB；会话导出单个回合最多 200000 个字符、总量最多 10000000 个字符；撤销记录最多保留 128 条。

### 历史研究摘要

`stock-memory.ts` 定义的是「历史研究摘要」：一组被选中的来源 ID、摘要正文，以及是否被用户编辑过。

| 字段 | 约束 |
| --- | --- |
| `ids` | 非空数组，最多 40 项；每项必须是去除空白后非空的字符串，长度不超过 256；不得重复 |
| `text` | 去除空白后非空，长度不超过 16000 |
| `edited` | 必须是布尔值 |

该解析函数在失败时返回 `undefined`，不会抛错；调用方据此把摘要视为不可用。摘要状态类型为 `pending`、`edited`、`synced`、`failed`。

**本节源码**
- [src/shared/ashare-stocks.ts:6-17](file://src/shared/ashare-stocks.ts#L6-L17)
- [src/shared/ashare-stocks.ts:132-140](file://src/shared/ashare-stocks.ts#L132-L140)
- [src/shared/stock-memory.ts:1-33](file://src/shared/stock-memory.ts#L1-L33)
- [src/main/ashare-stocks.ts:100-103](file://src/main/ashare-stocks.ts#L100-L103)
- [src/shared/ashare-stocks.ts:466-475](file://src/shared/ashare-stocks.ts#L466-L475)

## 枚举与排序

### 档案状态

| 值 | 排序权重 | 说明 |
| --- | --- | --- |
| `holding` | 0 | 持仓 |
| `watching` | 1 | 观察 |
| `tracking` | 2 | 跟踪 |
| `closed` | 3 | 已结束 |

档案列表按「大盘优先 → 状态权重 → 代码字典序」排序。也就是说，`MARKET` 永远排在最前，其后依次是持仓、观察、跟踪、已结束。

### 会话阶段

| 值 | 含义 |
| --- | --- |
| `pre` | 盘前 |
| `intraday` | 盘中 |
| `post` | 盘后 |
| `event` | 事件驱动 |

根据北京时间推断阶段时，非交易日统一归为 `post`，午间休市归为 `intraday`。

### 项目类型

| 值 | 代码要求 | 符号 | 身位 |
| --- | --- | --- | --- |
| `stock` | 六位股票代码 | `<code>.<SH\|SZ\|BJ>` | 允许 |
| `market` | 固定 `MARKET` | `null` | 禁止 |

### 预案日期状态

读取预案时会根据当前北京时间推导其日期状态，用于界面展示：

| 状态 | 展示文案 | 判定条件 |
| --- | --- | --- |
| `active` | 有效 | 预案日期等于下一个交易日 |
| `upcoming` | 待生效 | 预案日期晚于下一个交易日 |
| `expired` | 已过目标日 | 预案日期早于下一个交易日 |
| `unconfirmed` | 交易日待确认 | 日期非法，或该年份日历未覆盖，或下一交易日尚未确认 |
| `closed` | 休市日，预案不适用 | 预案日期明确为休市日 |

**本节源码**
- [src/shared/ashare-stocks.ts:18-30](file://src/shared/ashare-stocks.ts#L18-L30)
- [src/shared/ashare-stocks.ts:675-681](file://src/shared/ashare-stocks.ts#L675-L681)
- [src/shared/ashare-stocks.ts:727-731](file://src/shared/ashare-stocks.ts#L727-L731)
- [src/shared/ashare-stocks.ts:769-853](file://src/shared/ashare-stocks.ts#L769-L853)
- [src/main/ashare-stocks.ts:482-500](file://src/main/ashare-stocks.ts#L482-L500)

## 校验行为

### 档案解析失败不是崩溃

`parseStockProjectMeta` 的外层包裹了 `try/catch`，任何解析错误都会转成 `null`。这意味着：

- `version` 不是 `1`、`kind` 非法、代码与 `symbol` 不匹配、日期非法、身位非法、`roleSnapshots` 超过 1000 条，都会让该档案「消失」，而不是让整个应用报错；
- JSON 语法错误同样返回 `null`；
- 扫描工作区时，只有解析成功的目录才会进入列表；
- 批量读取会按路径逐个吞掉错误，坏档案不会影响其他档案；
- 如果同一个六位代码存在两份有效档案，系统会直接拒绝操作并提示先核对目录，不会擅自选择其中一份。

需要注意一个细节：读取档案时，解析器只挑出已知字段再交给通用校验，因此**顶层多余键不会导致读取失败**；但任何已知字段不合法都会整体返回 `null`。相反，所有写入输入（新建、更新补丁、交易预案、研究论点、身位、工具调用）都使用字段白名单，出现未知字段会直接报错。这样既能容忍历史文件中的无关键，又能阻止新写入携带拼写错误或未定义字段。

### 文本规范化

所有文本字段共用一套规则：

- 必须是字符串；
- 长度不得超过限制；
- 禁止 C0 控制字符（码位小于 32）；只有明确标记为「多行」的字段允许换行符（码位 10）；
- 禁止 127–159 的 C1 控制字符；
- 通过校验后去除首尾空白；
- 可选字段去除空白后为空时，不写入该键，而不是写入空串。

因此 `details` 和预案的 `notes` 可以换行，但制表符、回车符仍会被拒绝；其余文本字段（包括档案备注）不能换行。长度上限在去除空白之前判断，所以「前后各留大量空格」不能绕过限制。

### 交易预案的额外拒绝

除字段级约束外，交易预案还有两条整体规则：

- `buyTrigger` 与 `stopLossTrigger` 至少有一个非空，否则视为「没有触发条件的预案」；
- 明确处于休市日的日期被拒绝写入，并返回可直接展示的中文提示。

读取预案时不会重新检查「是否为交易日」，只校验结构，因此历史预案即使对应已过去的日期也能正常展示，并通过日期状态标记为「已过目标日」。

### 未知字段与工具调用

智能体工具调用同样先经过白名单校验：读取档案的视图只允许 `compact`、`standard`、`full`；`full` 必须指定单只股票代码；`compact` 不允许附带备注；分页大小限制在 1–100；批量新增档案必须提供 1–20 条；置顶与取消置顶的板块集合必须非空且不重叠。任何不满足的调用都会返回错误，而不是被部分执行。

**本节源码**
- [src/shared/ashare-stocks.ts:41-103](file://src/shared/ashare-stocks.ts#L41-L103)
- [src/shared/ashare-stocks.ts:142-191](file://src/shared/ashare-stocks.ts#L142-L191)
- [src/shared/ashare-stocks.ts:374-409](file://src/shared/ashare-stocks.ts#L374-L409)
- [src/shared/ashare-stocks.ts:491-624](file://src/shared/ashare-stocks.ts#L491-L624)
- [src/main/ashare-stocks.ts:294-342](file://src/main/ashare-stocks.ts#L294-L342)

## 写入安全、并发与撤销

### 路径安全

所有接受路径的入口都会先经过 `stockPathArg`：必须是字符串、非空、长度不超过 4096、不包含 NUL 字符、且必须是绝对路径；通过后会解析为规范路径。批量路径最多 500 个。随后 `directory` 会做真正的目录校验，并使用 `realpath` 解析符号链接，避免通过链接把写入引到工作区之外。

档案文件本身也有保护：写入前会检查目标是否为普通文件；如果目标已存在但是目录或其他特殊文件，直接报错。删除股票目录时，还会要求该目录必须是工作区根目录的直接子目录、不是符号链接、且档案类型为 `stock`，防止误删大盘工作区或工作区之外的内容。

### 原子写入

所有 JSON 与 Markdown 都通过「同目录临时文件 + rename」落盘：

1. 在目标路径旁生成带随机 UUID 的临时文件名；
2. 以 `wx`（仅新建）标志写入，避免覆盖他人临时文件；
3. 使用 `rename` 原子替换目标；
4. 无论成功失败，都在 `finally` 中清理临时文件。

这样即使在写入过程中断电或进程退出，目标文件仍是「旧的完整版本」或「新的完整版本」，不会出现半截 JSON。JSON 统一以两空格缩进并追加换行，便于人工查看与版本管理。

### 并发串行化

进程内维护一张「键 → Promise」的串行化表。同一个键上的变更会排队执行，后一个变更等待前一个完成；不同键之间互不阻塞。键的选取规则是：

- 一般读写使用解析后的目录路径；Windows 下路径会转为小写后再比较；
- 新建或批量更新同一只股票时，使用 `upsert:<工作区根目录>:<六位代码>`，保证「先查找是否已有档案、再创建」不会并发重复；
- 配置文件更新使用配置文件自身的路径作为键。

如果传入路径与 `realpath` 解析后的真实目录不同，还会再对真实目录加一层同样的串行化，避免「符号链接路径」和「真实路径」被当成两个不同的锁。

### 交易预案的写入与撤销

交易预案的保存流程会同时记录「写入前的预案」和「写入前的 Markdown」，因此撤销不仅能恢复 JSON，也能恢复人类可读文件。

```mermaid
sequenceDiagram
    participant User as "调用方"
    participant Main as "主进程 ashare-stocks"
    participant Shared as "共享校验"
    participant FS as "文件系统"

    User->>Main: saveStockPlanWithUndo(projectPath, input)
    Main->>Shared: parseStockTradePlanInput(input)
    Shared->>Shared: 字段白名单 + 文本上限 + 日期格式
    alt 明确为休市日
        Shared-->>Main: 抛出「休市日，请选择交易日」
        Main-->>User: 返回错误，不写任何文件
    else 校验通过
        Shared-->>Main: 返回带 version 与 updatedAt 的预案
        Main->>Main: mutate + serialize（目录锁）
        Main->>FS: 读取旧预案与旧 Markdown
        Main->>FS: 写 plans/交易日.md
        Main->>FS: 写 plan-latest.json
        Main->>Main: rememberUndo（最多 128 条）
        Main-->>User: 返回 plan 与 undoId
    end
```

**图表源码**
- [src/shared/ashare-stocks.ts:142-191](file://src/shared/ashare-stocks.ts#L142-L191)
- [src/main/ashare-stocks.ts:145-168](file://src/main/ashare-stocks.ts#L145-L168)
- [src/main/ashare-stocks.ts:861-906](file://src/main/ashare-stocks.ts#L861-L906)

撤销记录保存在内存中，进程重启后失效。每次保存场景下的撤销会先清理同一目录的旧记录，只保留最近一次；全局最多 128 条，超出后淘汰最早的一条。执行撤销时会再次读取当前文件，并与「当初写入的内容」比较；如果文件在期间被其他操作改动，撤销会被拒绝，避免覆盖新的修改。角色身位的撤销也遵循同样的「先比较、后恢复」原则，并按目录与作用域清理旧记录。

普通保存（不经过撤销包装）会主动清理该目录已有的撤销记录，因为此时旧记录已经不再对应当前状态。

存档写入同样先写 Markdown 再写 JSON；删除研究论点时两个文件一起删除。研究论点的智能体合并、用户整体替换都走同一条带撤销的通道。

**本节源码**
- [src/main/ashare-stocks.ts:87-168](file://src/main/ashare-stocks.ts#L87-L168)
- [src/main/ashare-stocks.ts:417-439](file://src/main/ashare-stocks.ts#L417-L439)
- [src/main/ashare-stocks.ts:441-480](file://src/main/ashare-stocks.ts#L441-L480)
- [src/main/ashare-stocks.ts:707-724](file://src/main/ashare-stocks.ts#L707-L724)
- [src/main/ashare-stocks.ts:800-811](file://src/main/ashare-stocks.ts#L800-L811)
- [src/main/ashare-stocks.ts:826-859](file://src/main/ashare-stocks.ts#L826-L859)
- [src/main/ashare-stocks.ts:927-965](file://src/main/ashare-stocks.ts#L927-L965)
- [src/main/ashare-stocks.ts:1038-1056](file://src/main/ashare-stocks.ts#L1038-L1056)

## 会话快照与工作区配置

### 会话首次研究快照

快照只在一个会话**第一次**读取该档案时创建；后续回合只读取，不再覆盖。文件名是会话 ID 的 SHA-256 十六进制串加 `.json`，因此同一会话重复进入也只会得到同一份「当时的研究状态」。

快照内容包含：

| 字段 | 说明 |
| --- | --- |
| `version` | 固定为 `1` |
| `id` | 原始会话 ID，用于回读时校验 |
| `meta` | 当时的档案元数据；写入时会剥离 `roleSnapshots`，避免把「全会话身位表」固化进历史 |
| `plan` | 当时的交易预案，可能为 `null` 或未定义 |
| `thesis` | 当时的研究论点，可能为 `null` 或未定义 |
| `at` | 快照时间戳（毫秒） |

写入采用「临时文件 + 硬链接」：先以 `0600` 权限、`wx` 标志写临时文件，再通过 `link` 发布为正式文件；如果正式文件已存在（`EEXIST`），说明已有更早的快照，直接保留旧文件。这样即使在重试场景下也不会覆盖第一次的判断。临时文件随后删除。

读取时会严格校验：版本必须为 `1`、`id` 必须与请求一致、`meta` 必须可解析且代码一致、`at` 必须是可转换为有效时间戳的数字。研究论点解析失败会被标记为「未知」而不是让整个快照失效；预案解析失败则会让整份快照不可用。快照目录必须是真实目录，若 `snapshots` 是符号链接则直接放弃，不跟随链接读取或写入。单个快照文件超过 4 MiB 会被拒绝。

```mermaid
sequenceDiagram
    participant Host as "智能体会话"
    participant Ctx as "prepareStockContext"
    participant Snap as "sessionSnapshot"
    participant FS as "文件系统"

    Host->>Ctx: 首次回合（first=true, previous 为空）
    Ctx->>Snap: sessionSnapshot(path, id, current, true)
    Snap->>FS: 创建 snapshots 目录
    Snap->>FS: 写临时文件（wx, 0600）
    Snap->>FS: link 到 sha256(id).json
    alt 正式文件已存在
        FS-->>Snap: EEXIST，保留旧快照
    end
    Snap->>FS: 删除临时文件
    Snap->>FS: 读取正式快照
    Snap->>Snap: 校验 meta / thesis / plan
    Snap-->>Ctx: 快照或 null
    Ctx-->>Host: 历史状态描述
```

后续回合（`first=false`）只读取已有快照；若快照不存在或不可用，上下文会明确提示「无当时的快照，请勿用最新档案推断过去」，而不会用最新档案冒充历史。

**图表源码**
- [src/agent-host/ashare/snapshot.ts:13-87](file://src/agent-host/ashare/snapshot.ts#L13-L87)
- [src/agent-host/ashare/context.ts:26-49](file://src/agent-host/ashare/context.ts#L26-L49)

**本节源码**
- [src/agent-host/ashare/snapshot.ts:13-87](file://src/agent-host/ashare/snapshot.ts#L13-L87)
- [src/agent-host/ashare/context.ts:26-56](file://src/agent-host/ashare/context.ts#L26-L56)

### 工作区配置

`ashare-stocks-config.json` 位于用户数据目录，结构固定为：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `version` | 数字 | 必须为 `1`，否则整份配置按默认值处理 |
| `rootPath` | 字符串 | 工作区根目录，必须是绝对路径 |
| `pinnedSectors` | 字符串数组 | 置顶板块，最多 50 个 |
| `customSectors` | 字符串数组 | 自定义板块，最多 100 个 |

读取配置时任何解析错误都会回退到「仅含版本号的默认配置」，不会阻止应用启动。写入配置使用配置文件路径作为并发键，读—改—写整体串行执行，避免两个界面操作互相覆盖。置顶与自定义板块的增删都会重新执行名称规范化与数量上限检查。

**本节源码**
- [src/main/ashare-stocks.ts:57-59](file://src/main/ashare-stocks.ts#L57-L59)
- [src/main/ashare-stocks.ts:177-259](file://src/main/ashare-stocks.ts#L177-L259)
- [src/main/ashare-stocks.ts:261-292](file://src/main/ashare-stocks.ts#L261-L292)

## 故障排查

| 现象 | 可能原因 | 处理方式 |
| --- | --- | --- |
| 目录存在但档案列表不显示 | `version` 不是 1；`kind`/`code`/`status` 非法；`symbol` 与代码推导不一致；`createdDate` 非法；`roleSnapshots` 超过 1000 条；JSON 语法错误 | 按「档案字段」表逐项核对；`.kettu-stock.json` 必须位于工作区根目录的直接子目录中 |
| 提示「存在多份档案」 | 同一六位代码在两个目录中都有有效档案 | 人工确认哪一份为准，删除或修正另一份；系统不会自动选择 |
| 保存预案提示「休市日」 | 日期是周末，或命中 2026 年内置休市日 | 改为交易日；其他年份只会按周末判断，工作日显示「交易日待确认」 |
| 保存文本提示「Invalid text」 | 超长；包含制表符/回车符；在不允许换行的字段中使用了换行；包含 127–159 控制字符 | 删除控制字符；只有 `details` 与预案 `notes` 允许换行 |
| 概念保存失败 | 数组超过 10 项，或某项超过 40 个字符 | 精简到 10 项以内；改用逗号分隔的输入框会自动截取前 10 项 |
| 大盘工作区无法设置身位 | `kind=market` 明确禁止身位 | 身位只能设置在股票档案上 |
| 撤销提示「已无法撤销」 | 进程已重启；记录被同目录的新写入清理；全局超过 128 条被淘汰；文件在期间被改动 | 重新编辑；不要在外部同时修改同一文件 |
| 快照提示「无当时的快照」 | 该会话不是首次回合；`snapshots` 是符号链接；快照超过 4 MiB；快照校验失败 | 保留真实 `snapshots` 目录；不要手工编辑快照文件 |
| 手工修改 `research-note.md` 后没有生效 | 该文件是只读导出，Kettu 不会回读 | 通过研究论点编辑入口修改 `thesis.json` |
| 手工修改 `plan-latest.json` 后界面异常 | 预案读取要求 `version=1`、合法日期、安全整数时间戳、至少一个触发条件 | 按字段表修正；必要时删除该文件后重新保存 |

**本节源码**
- [src/shared/ashare-stocks.ts:142-191](file://src/shared/ashare-stocks.ts#L142-L191)
- [src/shared/ashare-stocks.ts:327-409](file://src/shared/ashare-stocks.ts#L327-L409)
- [src/main/ashare-stocks.ts:382-411](file://src/main/ashare-stocks.ts#L382-L411)
- [src/main/ashare-stocks.ts:771-798](file://src/main/ashare-stocks.ts#L771-L798)
- [src/agent-host/ashare/snapshot.ts:20-87](file://src/agent-host/ashare/snapshot.ts#L20-L87)

## 结语与本地数据声明

这套格式的核心思路可以概括为三句话：**档案是目录的身份证，校验失败就当作不存在；文本有明确上限且拒绝控制字符；所有写入都经过路径检查、临时文件替换与按目录串行化。** 交易预案与研我们论点还额外提供内存级撤销，但撤销只在当前进程内有效，并且会拒绝覆盖期间发生的新修改。

需要特别强调：所有档案、交易预案、研究论点和研究摘要均为本地文件，不存在远端服务、不下单、不构成投资建议，历史数据只反映采集时点。研究输出仅供个人复盘与研究记录使用，不能替代独立判断。新建股票档案时可选地查询行情接口以补全名称，该查询只影响显示名称，失败时回退为代码，不参与档案存储，也不改变「本地文件」这一事实。