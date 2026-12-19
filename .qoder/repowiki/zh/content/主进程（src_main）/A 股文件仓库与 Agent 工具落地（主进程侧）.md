# A 股文件仓库与 Agent 工具落地（主进程侧）

<cite>
**本文档引用的文件**
- [main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [main/json-file.ts](file://src/main/json-file.ts)
- [shared/ipc.ts](file://src/shared/ipc.ts)
- [main/agent-host.ts](file://src/main/agent-host.ts)
- [renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts)
- [shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
</cite>

## 目录

1. [引言与边界声明](#引言与边界声明)
2. [模块定位与文件布局](#模块定位与文件布局)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [常见问题排查](#常见问题排查)
9. [结论](#结论)
10. [附录：契约文件—主进程实现—测试对照](#附录契约文件主进程实现测试对照)

## 引言与边界声明

本页说明 A 股研究工作台在**主进程侧**的落地方式：一份本地文件仓库（`src/main/ashare-stocks.ts`）与一层 Agent 工具适配（`src/main/ashare-actions.ts`）。它不重复界面渲染、提示词拼装与 Agent 上下文组织，那部分见 A 股研究工作台专章中的领域模型、Agent 工具与界面说明。

在阅读实现细节之前，必须先明确以下边界，它们决定了本模块"能做什么、不能做什么"：

| 边界项 | 事实 |
| --- | --- |
| 数据形态 | 股票档案、交易预案、研究论点、研究笔记全部是**工作区根目录**下的本地 JSON / Markdown 文件 |
| 根目录配置 | 工作区根目录的选择保存在**用户数据目录**的 `ashare-stocks-config.json` |
| 远端服务 | 不存在股票远端服务、不存在账号体系、不存在云端同步 |
| 交易能力 | 不下单、不连接券商、没有任何委托或持仓接口 |
| 唯一出网调用 | `lookupStockByCode` 以 2.5 秒超时访问腾讯行情接口，**仅用于把六位代码解析成股票名称**，失败即返回 `null`；它不是实时行情服务，也不参与任何交易判断 |
| 合规提示 | 档案、预案、研究论点、研究笔记均为研究者本地记录，**研究输出不构成投资建议** |

本页所有"写入"都只发生在两类位置：用户选定的工作区根目录之内，以及用户数据目录下的配置文件。二者都是本机文件。

## 模块定位与文件布局

主进程侧由两个文件构成一条清晰的单向链路：`ashare-actions.ts` 负责"把 Agent 的工具调用翻译成仓库操作并广播变更"，`ashare-stocks.ts` 负责"真正碰文件的仓库逻辑"。两者之间共享的字段契约、上限常量与工具调用校验全部来自 `src/shared/ashare-stocks.ts`。

```mermaid
graph TB
    subgraph "共享契约层"
        SHARED["shared/ashare-stocks.ts<br/>字段校验 · 上限常量 · 工具调用校验 · 交易日历"]
    end

    subgraph "主进程"
        ACTIONS["main/ashare-actions.ts<br/>targetOf · readArchives · runAshareToolCall"]
        REPO["main/ashare-stocks.ts<br/>路径校验 · 串行化 · 原子写入 · 撤销"]
        AGENTHOST["main/agent-host.ts<br/>工具调用入口与事件广播"]
        JSONFILE["main/json-file.ts<br/>通用 JSON 持久化工具（本模块未复用）"]
    end

    subgraph "用户数据目录"
        CFG["ashare-stocks-config.json<br/>rootPath · pinnedSectors · customSectors"]
    end

    subgraph "工作区根目录"
        META[".kettu-stock.json"]
        PLAN["plan-latest.json + plans/日期.md"]
        THESIS["thesis.json + research-note.md"]
        CHATS["chats/*.md"]
    end

    subgraph "渲染层"
        STORE["stores/stocks.ts<br/>applyExternalChange"]
        IPC["ipc: ashare-stocks:changed"]
    end

    AGENTHOST --> ACTIONS
    ACTIONS --> SHARED
    ACTIONS --> REPO
    REPO --> SHARED
    REPO --> CFG
    REPO --> META
    REPO --> PLAN
    REPO --> THESIS
    REPO --> CHATS
    ACTIONS --> IPC
    IPC --> STORE
```

**图源**
- [main/ashare-stocks.ts:1-59](file://src/main/ashare-stocks.ts#L1-L59)
- [main/ashare-actions.ts:1-35](file://src/main/ashare-actions.ts#L1-L35)
- [shared/ashare-stocks.ts:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [shared/ipc.ts:647](file://src/shared/ipc.ts#L647)
- [renderer/src/stores/stocks.ts:102](file://src/renderer/src/stores/stocks.ts#L102)

**本节来源**
- [main/ashare-stocks.ts:57-59](file://src/main/ashare-stocks.ts#L57-L59)
- [shared/ashare-stocks.ts:1-6](file://src/shared/ashare-stocks.ts#L1-L6)

### 文件常量与目录约定

共享层定义了四个文件名常量，它们同时是"目录即档案"这一约定的判定依据：

| 常量 | 值 | 用途 |
| --- | --- | --- |
| `STOCK_META_FILE` | `.kettu-stock.json` | 档案标记与元数据；缺少它或解析失败的目录不会被识别为档案 |
| `STOCK_PLAN_FILE` | `plan-latest.json` | 当前生效的交易预案（机器可读） |
| `STOCK_THESIS_FILE` | `thesis.json` | 研究论点的机器可读版本 |
| `STOCK_RESEARCH_NOTE_FILE` | `research-note.md` | 研究论点的人类可读导出 |

目录约定为：工作区根目录下每个档案一个子目录；股票目录内含 `.kettu-stock.json`、`chats/`，写入预案后出现 `plans/`、`plan-latest.json`，写入研究论点后出现 `thesis.json`、`research-note.md`；大盘复盘工作区的固定目录名为 `MARKET-大盘复盘`。

**本节来源**
- [shared/ashare-stocks.ts:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [main/ashare-stocks.ts:457-476](file://src/main/ashare-stocks.ts#L457-L476)
- [main/ashare-stocks.ts:730-747](file://src/main/ashare-stocks.ts#L730-L747)
- [main/ashare-stocks.ts:785-797](file://src/main/ashare-stocks.ts#L785-L797)

## 核心组件

仓库层对外暴露的函数可分为八组。下面按组说明"它做什么"以及"它在调用链中的位置"。

### 根目录与配置

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `getStocksRoot(userDataDir, documentsDir?)` | 读取当前工作区根目录 | 配置里存在 `rootPath` 时返回它且 `isDefault=false`；否则回退到 `文档目录/KettuStocks`；配置读取异常时同样回退 |
| `ensureStocksRootDir(rootPath)` | 确保根目录存在 | 委托 `directory(path, true)`：先做绝对路径校验，再 `mkdir -p`，最后 `lstat` 确认是目录并返回 `realpath` |
| `setStocksRoot(userDataDir, chosenPath)` | 切换工作区根目录 | 先确保目录存在，再写入配置文件，随后立即 `scanStocksRoot` 返回 `discovered` |
| `getPinnedSectors` / `updatePinnedSectors` / `setSectorPinned` | 置顶板块 | 读改写都在配置文件的串行队列内完成，置顶数量上限 50 |
| `getCustomSectors` / `addCustomSector` / `removeCustomSector` | 自定义板块 | 名称经 `normalizeSectorName` 归一化，自定义板块数量上限 100 |

配置文件的结构固定为 `version: 1` 加 `rootPath`、`pinnedSectors`、`customSectors` 三个可选字段；任何字段非法都会被忽略而不是让整份配置失效——`readConfig` 在 `try` 中逐字段校验，异常时返回默认配置。根目录路径同样要经过 `stockPathArg`，因此配置文件里也不可能存进相对路径或含 NUL 的路径。

**本节来源**
- [main/ashare-stocks.ts:177-203](file://src/main/ashare-stocks.ts#L177-L203)
- [main/ashare-stocks.ts:205-259](file://src/main/ashare-stocks.ts#L205-L259)
- [main/ashare-stocks.ts:261-292](file://src/main/ashare-stocks.ts#L261-L292)

### 扫描、创建与删除

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `scanStocksRoot(rootPath)` | 枚举根目录下的所有档案 | 根目录不存在返回空数组；忽略以 `.` 开头的目录；逐个读取 `.kettu-stock.json`，失败即跳过；最后按大盘优先、状态顺序、代码排序 |
| `readStockMeta(projectPath)` | 读取单个档案元数据 | 目录校验后解析元数据，JSON 语法错误返回 `null` |
| `readStockMetaBatch(rawPaths)` | 批量读取元数据 | 逐个容错读取，只返回成功项，键为传入路径 |
| `createStockProject(rootPath, rawInput)` | 创建股票档案或大盘工作区 | 大盘走 `ensureMarketWorkspace`；股票在同代码的串行键下先查重，已存在则复用 |
| `findStockArchive(root, code)` | 按代码定位唯一档案 | 命中多份时抛错并明确"未修改任何一份" |
| `deleteStockProject(rootPath, projectPath)` | 删除股票档案 | 只允许删除根目录的**直接子目录**，拒绝符号链接，只允许 `kind === 'stock'` |

`createStockProject` 的复用语义值得注意：若已存在同代码档案且其状态为 `closed`、而本次请求不是 `closed`，则把状态改回请求值后复用；否则原样复用。这避免了用户重新关注一只已关闭股票时产生重复目录。

`createWorkspace` 是创建路径的唯一出口：它先确保根目录，再用"代码-清洗后的名称"拼出子目录名。名称清洗函数 `segment` 会把斜杠、反斜杠、冒号、星号、问号、引号、尖括号、竖线、空白全部替换成 `-`，并把连续 `-` 收缩、去掉首尾 `.-`，最后截断到 40 字符——这是防止目录名穿越的关键。创建前若目标已有元数据，则要求代码与类型完全一致，否则报"档案冲突"。

**本节来源**
- [main/ashare-stocks.ts:294-342](file://src/main/ashare-stocks.ts#L294-L342)
- [main/ashare-stocks.ts:344-392](file://src/main/ashare-stocks.ts#L344-L392)
- [main/ashare-stocks.ts:394-429](file://src/main/ashare-stocks.ts#L394-L429)

### 更新与 upsert

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `upsertStockArchive(rootPath, input, lookup?)` | 按代码创建或更新档案 | 已存在则更新，不存在则用"显式名称 → 名称解析 → 代码本身"的顺序取名，并以当天交易日作为建档日期 |
| `updateStockMeta(projectPath, rawPatch)` | 局部更新元数据 | 角色只允许用于股票档案；空板块/空备注会被删除；板块变化时把概念里与板块同名的一项去掉，并同步身位的主题 |
| `parseUpdateStockProjectPatch(raw)` | 元数据补丁校验 | 允许字段固定为 `name/status/createdDate/sector/concepts/note/currentRole`，其余字段直接拒绝 |

`upsertStockArchive` 的入参先经 `recordOf` 限定为 `code/name/sector/concepts/status/note` 六个键，再拆出代码、其余字段交给补丁校验；随后在 `upsert:<根目录>:<代码>` 这个复合键上串行执行"查重—更新或创建"。它接受一个可注入的 `lookup` 函数，默认就是 `lookupStockByCode`，测试中可以替换掉网络请求。

**本节来源**
- [main/ashare-stocks.ts:431-455](file://src/main/ashare-stocks.ts#L431-L455)
- [main/ashare-stocks.ts:478-550](file://src/main/ashare-stocks.ts#L478-L550)

### 交易预案与撤销

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `readStockPlan` | 读取当前预案 | 先要求元数据有效，再解析 `plan-latest.json`；文件不存在返回 `null` |
| `readStockPlanBatch` | 批量读取预案 | 逐个容错，只返回成功项 |
| `writeStockPlan` | 覆盖写入预案 | 校验后在同目录队列内写入，并清除该目录已有的预案撤销令牌 |
| `deleteStockPlan` | 删除预案 | 按已有预案的交易日删除导出文件，再删除最新预案文件 |
| `saveStockPlanWithUndo` | 保存并返回撤销令牌 | 记录写入前的最新预案与该交易日的 Markdown 原文 |
| `clearStockPlanWithUndo` | 清空并返回撤销令牌 | 同上，写入目标为 `null` |
| `undoStockPlan(undoId)` | 撤销一次预案变更 | 先比对当前内容与当初写入内容是否一致，再恢复 |

预案写入会同时落两个文件：`plans/<交易日>.md`（人类可读，由 `planMarkdown` 生成七个固定小节：超预期买点、不及预期止损、支撑位、压力位、仓位上限、失效条件、补充纪律，空值显示"未设置"）和 `plan-latest.json`（机器可读）。删除时两者一并清理。

**本节来源**
- [main/ashare-stocks.ts:665-747](file://src/main/ashare-stocks.ts#L665-L747)
- [main/ashare-stocks.ts:860-905](file://src/main/ashare-stocks.ts#L860-L905)

### 研究论点（研究笔记）与撤销

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `readStockThesis` | 读取研究论点 | 直接读取 `thesis.json`，不强制要求元数据存在 |
| `readStockThesisBatch` | 批量读取 | 逐个容错 |
| `writeStockThesis(projectPath, rawInput, updatedBy)` | 覆盖写入 | 先写 `research-note.md` 导出，再写 `thesis.json`；随后清除该目录的论点撤销令牌 |
| `deleteStockThesis` | 删除论点 | 两个文件一并删除 |
| `saveStockThesisWithUndo` | 保存并返回令牌 | `updatedBy === 'agent'` 时走"补丁合并"，否则整体覆盖 |
| `clearStockThesisWithUndo` | 清空并返回令牌 | 写入 `null`，恢复时写回旧值 |
| `undoStockThesis(undoId)` | 撤销 | 与预案同样的内容一致性检查 |

Agent 写入研究论点时不是整体覆盖，而是 `mergeAgentNote`：把补丁字段叠加到旧值上；详情字段若既不是旧值的前缀、也不以旧值结尾，则用空行拼接追加；演变记录按"日期 + 摘要"去重后追加。这样 Agent 的增量更新不会把用户此前写的长篇笔记冲掉。导出的 `research-note.md` 顶部有一行明确提示：直接编辑该文件不会自动写回，修改应通过 Kettu 完成。

**本节来源**
- [main/ashare-stocks.ts:749-817](file://src/main/ashare-stocks.ts#L749-L817)
- [main/ashare-stocks.ts:907-964](file://src/main/ashare-stocks.ts#L907-L964)

### 角色（身位）作用域

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `updateStockRole(projectPath, rawRole, scope, sessionId)` | 设置或清除身位 | 校验作用域；只允许股票档案；快照总数上限 1000；返回新元数据与撤销令牌 |
| `undoStockRole(undoId)` | 撤销身位变更 | 校验当前身位/快照是否仍等于当初写入值 |

作用域的语义映射到元数据的两处位置：

| `scope` | 写入位置 | 含义 |
| --- | --- | --- |
| `stock` | `meta.currentRole` | 该股票的当前身位，长期有效 |
| `session` | `meta.roleSnapshots[sessionId]` | 仅该会话阶段的身位快照，互不覆盖 |
| `both` | 两者同时写 | 会话内立即可见，同时沉淀为股票当前身位 |

快照键必须通过 `stockSessionKey` 校验（首字符字母或数字，后续允许字母数字与 `_.:-`，总长不超过 200），这也保证了快照表不会被任意字符串撑大。撤销逻辑按作用域分别比对：非 `session` 作用域比对 `currentRole`，非 `stock` 作用域比对对应会话快照。

**本节来源**
- [main/ashare-stocks.ts:966-1048](file://src/main/ashare-stocks.ts#L966-L1048)
- [shared/ashare-stocks.ts:454-462](file://src/shared/ashare-stocks.ts#L454-L462)

### 会话同步与名称解析

| 函数 | 作用 | 关键行为 |
| --- | --- | --- |
| `syncStockChat(rawInput)` | 把一轮会话导出为 Markdown | 文件名由交易日、阶段、标题、会话短标签组成；写入 `chats/`；清理同一会话的旧文件 |
| `lookupStockByCode(rawCode)` | 代码 → 名称 | 2.5 秒超时；GBK 解码；任何失败返回 `null` |
| `parseTencentQuoteName(rawText, code)` | 解析腾讯返回文本 | 导出以便测试；校验交易所前缀与代码一致、字段内代码一致 |

`syncStockChat` 的会话短标签取会话 ID 中非字母数字字符清除后的末 8 位并转小写，长度不足 4 位直接拒绝。导出文件带 YAML 头部（股票、交易日、阶段、会话 ID、更新时间），正文按"提问 / Agent 名称或回复"分段。写入完成后会扫描 `chats/`，把同标签且头部 `session_id` 相同的旧文件删掉，避免重复导出堆积。

名称解析的成功路径是：`parseStockCode` 推断交易所 → 请求 `qt.gtimg.cn` 对应代码 → 用 `TextDecoder('gbk')` 解码 → 正则匹配 `v_(sh|sz|bj)(\d{6})="..."` → 校验交易所与代码一致 → 取第二个字段作为名称并做 60 字符清洗。**失败、超时、返回非 200、格式不符，一律返回 `null`，调用方回退到用代码当名称**。这条链路只用于建档取名。

**本节来源**
- [main/ashare-stocks.ts:552-663](file://src/main/ashare-stocks.ts#L552-L663)
- [main/ashare-stocks.ts:1050-1089](file://src/main/ashare-stocks.ts#L1050-L1089)

## 架构总览

从 Agent 发起一次工具调用到界面刷新的完整链路如下。注意 `runAshareToolCall` 是整个主进程侧唯一的工具入口，所有错误都被收敛为 `{ ok: false, error }`，不会以异常形式穿透到 Agent 运行时。

```mermaid
sequenceDiagram
    participant Agent as "Agent 运行时"
    participant Host as "agent-host.ts"
    participant Actions as "ashare-actions.ts"
    participant Shared as "shared/ashare-stocks.ts"
    participant Repo as "main/ashare-stocks.ts"
    participant FS as "文件系统"
    participant IPC as "ipc: ashare-stocks:changed"
    participant Store as "stores/stocks.ts"

    Agent->>Host: 调用 save_stock_trade_plan
    Host->>Actions: runAshareToolCall(call, broadcast)
    Actions->>Shared: validateAshareToolCall(call)
    Shared-->>Actions: 通过校验的工具调用
    Actions->>Repo: getStocksRoot(userDataDir, documentsDir)
    Repo-->>Actions: rootPath
    Actions->>Repo: targetOf → findStockArchive / ensureMarketWorkspace
    Repo-->>Actions: 档案 path 与 meta
    Actions->>Repo: saveStockPlanWithUndo(path, plan)
    Repo->>Repo: mutate → serialize(目录键)
    Repo->>FS: plans/日期.md 与 plan-latest.json
    Repo-->>Actions: { plan, undoId }
    Actions->>IPC: broadcast({ kind: "plan", undoId })
    IPC-->>Store: applyExternalChange
    Actions-->>Host: { ok: true, data }
    Host-->>Agent: 工具结果
```

**图源**
- [main/ashare-actions.ts:112-209](file://src/main/ashare-actions.ts#L112-L209)
- [main/ashare-stocks.ts:707-717](file://src/main/ashare-stocks.ts#L707-L717)
- [main/agent-host.ts:155](file://src/main/agent-host.ts#L155)
- [main/agent-host.ts:1073](file://src/main/agent-host.ts#L1073)
- [shared/ipc.ts:647](file://src/shared/ipc.ts#L647)
- [renderer/src/stores/stocks.ts:102](file://src/renderer/src/stores/stocks.ts#L102)

## 详细组件分析

### 路径安全与工作区边界

所有路径入参都要先经过两个校验函数：

| 函数 | 规则 | 错误语义 |
| --- | --- | --- |
| `stockPathArg(raw)` | 必须是字符串、非空、长度 ≤ 4096、不含 NUL、必须是绝对路径；通过后 `resolve` 归一化 | 任一条件不满足统一抛 `A stock project path must be absolute` |
| `stockPathsArg(raw)` | 必须是数组且长度 ≤ 500，逐项走 `stockPathArg` | 超过 500 项抛 `Expected at most 500 project paths` |

4096 上限对应常见文件系统路径上限，NUL 检查用于阻断截断式路径注入（例如 `a\0b` 在底层系统调用中可能被截断为 `a`）。注意错误信息故意不区分"相对路径"与"含 NUL"等具体原因，只给出统一语义，避免把内部拼接细节暴露给 Agent。

但"绝对路径"只是第一道闸门，真正保证写入不越界的是 `mutate` 与 `directory` 的组合：

```mermaid
flowchart TD
    Start(["mutate(路径, 写操作)"]) --> PathCheck["stockPathArg 校验<br/>绝对路径 · 长度 · 无 NUL"]
    PathCheck --> SerializeEntry["serialize(入口路径)"]
    SerializeEntry --> DirCheck["directory: mkdir 可选 · lstat 必须是目录"]
    DirCheck --> Real["realpath 解析真实目录"]
    Real --> Same{"入口路径与真实路径相同?"}
    Same -->|"是"| Apply["apply: 断言 .kettu-stock.json 不是目录"]
    Same -->|"否（符号链接等）"| SerializeReal["serialize(真实路径)"]
    SerializeReal --> Apply
    Apply --> MetaExists{".kettu-stock.json 存在?"}
    MetaExists -->|"否"| Reject["抛出: 需要有效的股票或大盘工作区"]
    MetaExists -->|"是"| Run["执行具体读写"]
    Run --> Atomic["writeAtomically: 临时文件 + rename"]
    Atomic --> End(["完成"])
    Reject --> End
    PathCheck -->|"失败"| End
```

**图源**
- [main/ashare-stocks.ts:87-103](file://src/main/ashare-stocks.ts#L87-L103)
- [main/ashare-stocks.ts:120-168](file://src/main/ashare-stocks.ts#L120-L168)

边界的具体保证方式如下：

1. **新建**只能通过 `createWorkspace`，目录名为 `根目录 + 受控文件夹名`，文件夹名中的路径分隔符已被 `segment` 替换。
2. **更新**通过 `mutate`，必须解析到一个包含 `.kettu-stock.json` 的真实目录，且该文件不能是目录。
3. **删除**由 `deleteStockProject` 额外校验：`realpath` 之后，其父目录必须等于当前根目录的真实路径，并且不能就是根目录本身；符号链接直接拒绝。
4. **配置写入**固定落在 `userDataDir` 下的 `ashare-stocks-config.json`，目录由 `directory(userDataDir, true)` 创建。
5. **读取**同样走 `mutate`（预案、论点的读取），因此读取也参与同目录队列，避免读到"一半新一半旧"的状态。

### 串行化与原子写入

并发安全由两个机制叠加完成。

第一层是 `mutations` 这个 `Map<string, Promise<unknown>>`。`serialize(key, run)` 把上一次同键的 Promise 接上本次任务，并吞掉上一次的失败（`catch(() => {})`），保证队列不会因为一次失败而永久阻塞；任务完成后只有"队尾仍是自己"时才从 Map 删除键，避免误删后来者的 Promise。键在 Windows 上会转小写，从而让大小写不同的同一路径共享队列。

第二层是 `mutate` 的双重键：先按调用方传入的路径排队，解析出 `realpath` 后，如果真实路径与传入路径不同，再在真实路径上排一次队。这样"通过符号链接写入"和"直接写入真实目录"不会各排一条队列而互相踩踏。

写操作还有三种粒度不同的键：

| 键 | 使用者 | 目的 |
| --- | --- | --- |
| 目录绝对路径 | `mutate`、`deleteStockProject` | 同一档案的预案、论点、元数据、会话导出互斥 |
| 真实目录路径 | `mutate` 的二次排队 | 符号链接与真实路径共享互斥 |
| `upsert:<根目录>:<代码>` | `createStockProject`、`upsertStockArchive` | 跨档案的"同代码查重 + 创建"互斥，防止并发建出两份同名档案 |

原子写入由 `writeAtomically` 完成：先 `assertFile` 确认目标不是目录，再写入 `<目标>.<UUID>.tmp`（以 `wx` 独占标志创建，避免覆盖别人的临时文件），随后 `rename` 覆盖目标，最后在 `finally` 里删除临时文件并忽略 `ENOENT`。`writeJson` 只是在其上加了两空格缩进和结尾换行。

与 `src/main/json-file.ts` 的关系需要明确：`ashare-stocks.ts` **没有引入**该通用工具，而是自带 `writeAtomically` / `writeJson`。原因是 A 股仓库需要把自己的路径校验、目录串行化和错误语义绑定在同一处；因此它不与 `json-file.ts` 共享锁、也不共享序列化格式。二者是并列的两套持久化手段，而不是包含关系。

**本节来源**
- [main/ashare-stocks.ts:120-168](file://src/main/ashare-stocks.ts#L120-L168)
- [main/ashare-stocks.ts:413-429](file://src/main/ashare-stocks.ts#L413-L429)
- [main/ashare-stocks.ts:431-455](file://src/main/ashare-stocks.ts#L431-L455)
- [main/json-file.ts](file://src/main/json-file.ts)

### 共享契约：字段校验、文本上限与交易日

`shared/ashare-stocks.ts` 是主进程与渲染层、Agent 侧共同的"唯一事实来源"。它提供三类能力。

**其一，拒绝未知字段。** 共享层的 `recordOf` 在发现多余键时，会把允许的公开字段列进错误信息（并刻意隐藏 `kind`、`projectPath`、`sessionId` 这些内部字段），方便 Agent 自我纠错；主进程层的 `recordOf` 则只报 `Unexpected stock field`。两层都拒绝数组、`null` 和非对象。

**其二，文本与数量上限。** 所有上限集中为常量，任何一处修改都会同时影响主进程校验、Agent 工具校验与界面提示：

| 维度 | 上限 |
| --- | --- |
| 档案名称 | 60 字符 |
| 板块名 | 40 字符 |
| 备注 | 300 字符 |
| 概念数量 | 10 项（单概念 40 字符） |
| 置顶板块 | 50 项 |
| 自定义板块 | 100 项 |
| 单次 upsert 条目 | 20 项 |
| 预案买点/止损/失效条件 | 各 400 字符 |
| 预案支撑/压力/仓位 | 各 80 字符 |
| 预案补充纪律 | 1500 字符（允许多行） |
| 研究论点核心逻辑 | 500 字符 |
| 关键分歧/失效条件 | 各 400 字符 |
| 详细笔记 | 4000 字符（允许多行） |
| 演变记录 | 30 条，单条摘要 200 字符 |
| 身位主题/角色/理由 | 40 / 40 / 300 字符 |
| 会话导出轮次 | 1000 轮，单轮 200000 字符，总计 10 MB |

文本校验还会拒绝控制字符（码点小于 32，多行字段仅放行换行符，以及 127–159 区间的控制字符）。长度按 JavaScript 字符串长度计算，非 ASCII 字符也会被计入。

**其三，交易日与日历。** `isValidTradeDate` 要求 `YYYY-MM-DD` 且落在 1990-01-01 至 2099-12-31，并通过 `Date.parse` 回读校验防止 `2026-02-30` 这类不存在的日期。`isAshareTradingDay` 先排除周六周日，再查内置的 2026 年休市表；**对未被日历覆盖的年份返回 `null` 而不是猜测**，`parseStockTradePlanInput` 只在明确为 `false`（休市）时拒绝写入，`null` 表示"待确认"但仍可保存。`nextTradeDateInfo`、`evaluatePlanDateStatus`、`planDateLabel` 把同一套日历用于"有效 / 待生效 / 已过目标日 / 交易日待确认 / 休市日"的状态判断。

**本节来源**
- [shared/ashare-stocks.ts:1-111](file://src/shared/ashare-stocks.ts#L1-L111)
- [shared/ashare-stocks.ts:128-183](file://src/shared/ashare-stocks.ts#L128-L183)
- [shared/ashare-stocks.ts:236-262](file://src/shared/ashare-stocks.ts#L236-L262)
- [shared/ashare-stocks.ts:694-775](file://src/shared/ashare-stocks.ts#L694-L775)
- [shared/ashare-stocks.ts:823-853](file://src/shared/ashare-stocks.ts#L823-L853)

### 撤销机制

预案、研究论点、角色各自持有一张撤销表，结构一致：

```mermaid
stateDiagram-v2
    [*] --> 无令牌
    无令牌 --> 可撤销 : "写入成功并分配 undoId"
    可撤销 --> 已撤销 : "undo 校验内容未变化"
    可撤销 --> 失效 : "同目录再次写入"
    可撤销 --> 失效 : "超过 128 条被淘汰"
    可撤销 --> 拒绝 : "内容已被改动"
    已撤销 --> [*]
    失效 --> [*]
    拒绝 --> [*]
```

**图源**
- [main/ashare-stocks.ts:819-858](file://src/main/ashare-stocks.ts#L819-L858)
- [main/ashare-stocks.ts:875-905](file://src/main/ashare-stocks.ts#L875-L905)

三条不变量保证撤销不会把文件改回一个"不该存在"的状态：

1. **同目录只保留最近一次**：`rememberUndo` 在登记新令牌前先调用 `forgetUndo` 清掉该目录的旧令牌；普通写入（`writeStockPlan`、`writeStockThesis`、`deleteStockPlan` 等）也会主动清掉同目录令牌。
2. **总量有界**：任何一张撤销表超过 128 条时，淘汰最早插入的一条，避免无限增长。
3. **撤销前比对内容**：读取当前值后与当初写入值做 `JSON.stringify` 比较，不一致则拒绝并提示"自此次编辑后已发生变化"。这防止用户在撤销前手动改过文件、或另一条路径已写入新内容时被静默覆盖。

预案的撤销比其他两类更复杂，因为一次写会动两个文件：撤销对象记录了受影响交易日、写入前该交易日的 Markdown 原文以及写入前的最新预案；恢复时先按需重写或删除 `plans/<交易日>.md`，再恢复或删除 `plan-latest.json`。

角色撤销则按作用域分别校验后再恢复，同一目录下"非会话作用域"或"同一会话"的旧令牌会被主动清理，避免角色令牌与预案令牌一样互相干扰。

### Agent 工具适配层（`ashare-actions.ts`）

#### 调用校验与目标解析

`validateAshareToolCall` 是 Agent 输入的唯一守门人。它先按 `kind` 分支，再用共享层 `recordOf` 限定允许字段，随后逐项校验：

| 工具 | 校验要点 |
| --- | --- |
| `read_stock_archives` | `view` ∈ `compact/standard/full`；`full` 必须带代码；`compact` 不允许 `includeNote`；`offset` 非负整数；`limit` 1–100；`includeNote` 必须带代码；`code` 必须是严格六位；`sector`/`status` 走统一过滤校验 |
| `upsert_stock_archives` | 条目 1–20；每项代码严格六位、名称 ≤60、概念 ≤10、备注 ≤300；`pinSectors` ≤50 |
| `set_hot_sectors` | `pin` 与 `unpin` 不能同时为空，且不能有交集 |
| `set_stock_research_role` | `projectPath` 字符串、≤4096、无 NUL；`scope` ∈ `stock/session/both`；`sessionId` 走会话键校验；`role` 为 `null` 或合法身位 |
| `save_stock_trade_plan` | `clear: true` 且无 `plan` → 清空；`clear` 为其他真值 → 拒绝；无 `plan` → 提示期望完整对象或 `clear: true`；有 `plan` 则完整走预案校验（含休市日检查） |
| `save_stock_research_note` | `clear: true` 且无 `note` → 清空；否则必须给出非空补丁（`parseAgentThesisPatch` 会拒绝空补丁） |

`projectPath` 的校验在共享层只做"字符串、长度、无 NUL"三项，**绝对路径与真实目录的校验留到主进程**，因为共享层需要同时在渲染进程工作，不能依赖 `node:path`。这是一个刻意分层的设计：共享层保证"形状合法"，主进程保证"落点合法"。

`targetOf` 负责把三种目标解析成 `{ path, meta }`：

| 输入 | 解析方式 |
| --- | --- |
| `code === 'MARKET'` | 调用 `ensureMarketWorkspace`，必要时创建 `MARKET-大盘复盘` |
| 具体六位代码 | 调用 `findStockArchive`，找不到就报"档案不存在" |
| 只有 `projectPath` | 读取该目录元数据，读不到就报"需要有效的股票或大盘工作区" |

显式代码优先于路径，这让 Agent 不必先查路径就能按代码操作；只有代码不唯一（根目录下出现两份同代码档案）时才会失败。

#### 档案读取：分页、视图与批量

`readArchives` 的处理顺序是：扫描根目录 → 过滤（只保留股票档案；代码精确匹配；板块匹配档案板块、或身位主题、或概念；状态精确匹配）→ 计算分页 → 按视图返回。

| 视图 | 默认 `limit` | 返回内容 |
| --- | --- | --- |
| `compact` | 30 | 代码、名称、状态、板块、当前身位；不含预案、论点、备注 |
| `standard` | 全部匹配项 | 大盘摘要 + 每只股票摘要（含预案、预案状态、论点摘要、概念） |
| `full` | 全部匹配项 | 在 `standard` 基础上，仅对请求中的那一只股票附带完整研究论点 |

分页返回 `total / offset / nextOffset`，`nextOffset` 为 `null` 表示已经到底。`offset` 与 `limit` 只有在调用方显式传入时才会回显在结果里，避免 Agent 误以为发生了分页。

非紧凑视图会确保大盘工作区存在，并把大盘与当前页股票一起批量读取预案和论点。批量读取按 **500 条一批**切片，每批并行读取预案与论点后合并，这既受 `stockPathsArg` 的 500 上限约束，也避免一次性打开过多文件。每只股票的 `planStatus` 由共享层 `planDateLabel` 根据交易日历计算，`thesisSummary` 由 `formatStockThesisSummary` 生成一行摘要；完整论点只在 `includeNote` 或 `view === 'full'` **且**代码匹配时返回。此外结果总是附带当前置顶板块与自定义板块，供 Agent 在回答中引用。

#### 写入工具与事件广播

写入链路统一遵循"解析目标 → 调用带撤销的仓库函数 → 广播 → 返回 `AshareToolAnswer`"：

| 工具 | 仓库调用 | 事件 `kind` | 返回数据要点 |
| --- | --- | --- | --- |
| `set_hot_sectors` | `updatePinnedSectors` | `hot-sectors` | 更新后的置顶板块 |
| `upsert_stock_archives` | `upsertStockArchive` | `archive` | 每项代码、名称、路径、是否新建；置顶板块 |
| `set_stock_research_role` | `updateStockRole` | `role` | 代码、作用域、角色、`undoId` |
| `save_stock_research_note` | `save/clearStockThesisWithUndo` | `thesis` | 代码、论点摘要、`undoId` |
| `save_stock_trade_plan` | `save/clearStockPlanWithUndo` | `plan` | 代码、完整预案、预案状态、`undoId` |

`AshareStocksChangeEvent` 的字段设计如下：

| 字段 | 类型 | 用途 |
| --- | --- | --- |
| `kind` | `archive / hot-sectors / role / plan / thesis` | 渲染层据此决定刷新哪块状态 |
| `summary` | 字符串 | 面向用户的一句话描述，例如"已保存某股交易计划（2026-06-12）" |
| `addedPaths` | 字符串数组 | 仅档案变更使用，便于界面高亮新增目录 |
| `undoId` | 字符串 | 渲染层据此提供"撤销"入口 |
| `undoKind` | `role / plan / thesis` | 指示 `undoId` 应交给哪个撤销函数 |

广播事件通过 IPC 通道 `ashare-stocks:changed` 到达渲染层，渲染层的订阅入口是 `onChanged`，最终由 `stores/stocks.ts` 的 `applyExternalChange` 消费。这样无论变更来自 Agent 工具还是界面操作后的主进程处理，界面都用同一条路径刷新，不需要各自维护轮询或本地推断。

档案批量 upsert 有一个细节：广播放在 `finally` 中，且只在至少成功处理一项时发出。这意味着即使第 3 项失败导致整体返回 `{ ok: false }`，前两项已落盘的档案仍会通知界面刷新，不会出现"文件已改但界面没反应"的状态漂移。所有异常最终被 `catch` 统一转换成 `{ ok: false, error: message }`。

**本节来源**
- [main/ashare-actions.ts:37-111](file://src/main/ashare-actions.ts#L37-L111)
- [main/ashare-actions.ts:112-209](file://src/main/ashare-actions.ts#L112-L209)
- [shared/ashare-stocks.ts:404-447](file://src/shared/ashare-stocks.ts#L404-L447)
- [shared/ashare-stocks.ts:453-462](file://src/shared/ashare-stocks.ts#L453-L462)
- [shared/ashare-stocks.ts:486-636](file://src/shared/ashare-stocks.ts#L486-L636)
- [shared/ipc.ts:647](file://src/shared/ipc.ts#L647)
- [shared/ipc.ts:762](file://src/shared/ipc.ts#L762)
- [renderer/src/stores/stocks.ts:10](file://src/renderer/src/stores/stocks.ts#L10)
- [renderer/src/stores/stocks.ts:102](file://src/renderer/src/stores/stocks.ts#L102)

## 依赖分析

主进程侧依赖关系简单且无环：`agent-host` 只依赖 `ashare-actions` 的单一入口函数，`ashare-actions` 依赖仓库层的具体函数与共享层的校验函数，仓库层只依赖共享层与 Node 标准库，不反向依赖任何界面代码。

```mermaid
graph LR
    HOST["agent-host.ts"] --> ACT["ashare-actions.ts"]
    ACT --> REPO["main/ashare-stocks.ts"]
    ACT --> SH["shared/ashare-stocks.ts"]
    REPO --> SH
    REPO --> NODE["node:crypto / node:fs/promises / node:os / node:path"]
    REPO -.->|"未引入"| JF["main/json-file.ts"]
    ACT --> IPC["shared/ipc.ts"]
    STORE["stores/stocks.ts"] --> IPC
```

**图源**
- [main/agent-host.ts:18-61](file://src/main/agent-host.ts#L18-L61)
- [main/ashare-actions.ts:1-35](file://src/main/ashare-actions.ts#L1-L35)
- [main/ashare-stocks.ts:1-55](file://src/main/ashare-stocks.ts#L1-L55)
- [shared/ipc.ts:647-762](file://src/shared/ipc.ts#L647-L762)

值得注意的耦合点有三处：

1. **类型与常量单向流动**。仓库层把 `parseCreateStockProjectInput`、`parseStockProjectMeta`、`parseStockTradePlanInput` 原样再导出，方便其他主进程模块与测试直接从仓库模块获取同一份解析器，避免出现"两套校验"。
2. **回调注入**。`upsertStockArchive` 的名称解析以参数形式注入，默认 `lookupStockByCode`；测试可以在不触网的前提下验证创建逻辑。
3. **广播函数注入**。`runAshareToolCall` 不直接持有窗口对象，而是接收 `broadcast` 回调，这使它在单元测试里可以直接收集事件而无需 Electron 环境，主进程测试正是这样做的。

**本节来源**
- [main/ashare-stocks.ts:57-58](file://src/main/ashare-stocks.ts#L57-L58)
- [main/ashare-stocks.ts:431-435](file://src/main/ashare-stocks.ts#L431-L435)
- [main/ashare-actions.ts:112-124](file://src/main/ashare-actions.ts#L112-L124)
- [main/ashare-stocks.test.ts:21-26](file://src/main/ashare-stocks.test.ts#L21-L26)

## 性能考虑

本模块的负载特征是"文件数量多、单文件很小"，因此瓶颈通常在系统调用次数而非 CPU。

- **扫描是全量且无缓存的**。`scanStocksRoot` 每次都要 `readdir` 并对每个子目录读取一次元数据。`findStockArchive` 内部就是一次完整扫描，而 `upsertStockArchive` 每次都会调用它；一次 20 条的批量 upsert 最坏会触发 20 次完整扫描。档案规模较大时，这是最主要的可优化点（可在 `runAshareToolCall` 的批量分支中先扫描一次再复用结果）。
- **并发读没有上限**。扫描阶段用 `Promise.all` 直接展开所有子目录，档案数千时可能瞬时打开大量文件句柄；而写入侧由于按目录串行，实际并发度很低。若遇到 `EMFILE`，优先考虑给扫描加并发闸门。
- **批量读取已做切片**。`readArchives` 以 500 条为批，既符合 `stockPathsArg` 上限，也限制单次并发的文件打开数量。
- **读操作也排队**。预案与论点的读取走 `mutate`，会与同目录写入共享队列。好处是读到的状态一致，代价是在高频写入同一目录时读会被推迟；界面侧应避免对同一档案密集轮询。
- **写入有额外放大**。预案一次写入产生两个文件（Markdown + JSON），研究论点同样两个；原子写入还要额外创建并删除一个临时文件。这是为可读导出与崩溃安全付出的固定成本。
- **撤销表有界**，最多 128 条，不随使用时长增长。
- **网络调用只在建档取名时发生**，且强制 2.5 秒超时，不会拖慢已有档案的更新。

## 常见问题排查

以下现象都可以直接从实现逻辑推出原因，按"现象 → 原因 → 处理"组织。

### 工作区根目录失效

**现象**：所有工具返回 `ENOENT`，或提示需要有效的股票或大盘工作区。
**原因**：`getStocksRoot` 在读到配置中的 `rootPath` 时**直接返回，不检查目录是否存在**。用户把目录移动、删除或放到未挂载的磁盘后，配置仍然指向旧路径。
**处理**：重新选择根目录（`setStocksRoot` 会先 `mkdir -p` 再落盘），或把目录恢复到原路径。注意回退到"文档目录/KettuStocks"只发生在配置读取失败时，配置正常但路径失效并不会自动回退。

**本节来源**
- [main/ashare-stocks.ts:261-292](file://src/main/ashare-stocks.ts#L261-L292)

### 档案扫描为空

**现象**：根目录里明明有文件夹，`scanStocksRoot` 却返回空数组。
**原因**：只识别同时满足三个条件的目录——不是以 `.` 开头、是目录、且 `.kettu-stock.json` 能被 `parseStockProjectMeta` 解析成功。缺少元数据文件、JSON 语法错误、版本号不是 1、代码与符号不匹配、字段超限、角色快照超过 1000 条，任一情况都会让该目录被静默跳过。
**处理**：检查该目录下 `.kettu-stock.json` 是否完整；`readStockMeta` 对语法错误返回 `null` 而不抛错，因此不会给出具体字段位置，需要逐项对照共享层的字段约束。

**本节来源**
- [main/ashare-stocks.ts:294-342](file://src/main/ashare-stocks.ts#L294-L342)
- [shared/ashare-stocks.ts:363-392](file://src/shared/ashare-stocks.ts#L363-L392)

### 写入被拒（越界或非法字段）

**现象**：提示 `A stock project path must be absolute`、`需要有效的股票或大盘工作区`、`Unexpected stock field`、`Invalid stock text` 等。
**原因**：分别对应——路径非绝对/为空/超 4096/含 NUL；目标目录不存在、不是目录、或缺少 `.kettu-stock.json`；补丁里出现不在白名单的字段；文本超长、含控制字符、或必填字段为空白。
**处理**：路径类问题确认传入的是真实存在的档案目录而不是文件；字段类问题对照允许字段表（元数据为 `name/status/createdDate/sector/concepts/note/currentRole`）；文本类问题注意长度按字符计，且不允许制表符等控制字符。

**本节来源**
- [main/ashare-stocks.ts:61-103](file://src/main/ashare-stocks.ts#L61-L103)
- [main/ashare-stocks.ts:158-168](file://src/main/ashare-stocks.ts#L158-L168)
- [main/ashare-stocks.ts:478-510](file://src/main/ashare-stocks.ts#L478-L510)

### 撤销令牌过期

**现象**：提示"此变更已无法撤销"或"自此次编辑后已发生变化"。
**原因**：三种情况——令牌不存在（同目录已发生新写入被清理，或超过 128 条被淘汰）；撤销时发现当前内容与当初写入内容不一致；令牌对应的目录已不存在。
**处理**：撤销只能撤回"最近一次且尚未被改动"的写入。若需要回退更早的状态，只能手工恢复文件内容。渲染层应在收到 `undoId` 后立即展示撤销入口，并在收到新的同 `kind` 事件时把旧入口失效。

**本节来源**
- [main/ashare-stocks.ts:819-858](file://src/main/ashare-stocks.ts#L819-L858)
- [main/ashare-stocks.ts:875-905](file://src/main/ashare-stocks.ts#L875-L905)

### 交易预案被拒（休市日或非法交易日）

**现象**：提示"某日为休市日，请选择交易日"、`Invalid stock date`、`A trade plan requires a trigger`。
**原因**：`parseStockTradePlanInput` 在写入前调用 `isAshareTradingDay`，结果为 `false`（周末或 2026 年休市表命中）时直接拒绝；`isValidTradeDate` 会拦下格式错误或不存在的日期；买点与止损点不能同时为空。
**处理**：换一个交易日；若目标年份不在内置日历覆盖范围内，判断结果是 `null`（待确认）而非拒绝，预案可以保存但状态显示为"交易日待确认"。日历目前仅覆盖 2026 年，跨年后需要更新休市表。

**本节来源**
- [shared/ashare-stocks.ts:128-183](file://src/shared/ashare-stocks.ts#L128-L183)
- [shared/ashare-stocks.ts:729-775](file://src/shared/ashare-stocks.ts#L729-L775)

### 研究论点超长

**现象**：提示 `Invalid text` 或 `Invalid research note timeline`。
**原因**：核心逻辑 500 字符、关键分歧与失效条件各 400、详细笔记 4000、演变记录 30 条且单条摘要 200；超限即拒绝。Agent 追加写详情时也会经过同一套校验，因此旧内容已经接近上限时，继续追加会失败。
**处理**：精简或拆分内容；详情字段允许换行但仍有 4000 字符硬上限。注意 `mergeAgentNote` 在拼接详情时会避免重复——若补丁内容已以旧内容开头或以旧内容结尾，则不会重复追加。

**本节来源**
- [shared/ashare-stocks.ts:8-14](file://src/shared/ashare-stocks.ts#L8-L14)
- [shared/ashare-stocks.ts:236-262](file://src/shared/ashare-stocks.ts#L236-L262)
- [main/ashare-stocks.ts:907-924](file://src/main/ashare-stocks.ts#L907-L924)

### 并发写入丢失

**现象**：两次几乎同时的写入，先写的内容被覆盖。
**原因**：串行化按**路径字符串**分桶。若两次调用使用了不同写法指向同一目录（例如一个带尾部斜杠、一个不带，或一个经由符号链接），在进入 `mutate` 之前不会共享队列；`mutate` 内部会用 `realpath` 做二次排队来缓解符号链接的情况，但"传入路径必须先通过 `stockPathArg` 与目录校验"这一阶段本身并不互斥。
**处理**：调用方尽量使用扫描结果返回的规范化路径；新建与 upsert 走 `upsert:<根目录>:<代码>` 复合键，天然按代码互斥，不会并发出两份同代码档案。同一档案的不同字段更新应合并为一次补丁写入，而不是并发两次。

**本节来源**
- [main/ashare-stocks.ts:145-168](file://src/main/ashare-stocks.ts#L145-L168)
- [main/ashare-stocks.ts:394-411](file://src/main/ashare-stocks.ts#L394-L411)

### 腾讯名称解析超时

**现象**：新建档案的名称显示为六位代码本身。
**原因**：`lookupStockByCode` 使用 `AbortSignal.timeout(2500)`，超时、网络失败、返回非 200、GBK 解码后格式不符、交易所或代码不匹配，任一情况都返回 `null`；`upsertStockArchive` 随后回退为 `patch.name ?? lookup?.name ?? 代码`。
**处理**：这不是错误状态，而是有意的降级——建档不会因为外部接口不可用而失败。稍后通过 `updateStockMeta` 补上名称即可。**不要**把该接口当作行情或交易数据来源，它只服务于名称解析。

**本节来源**
- [main/ashare-stocks.ts:1050-1089](file://src/main/ashare-stocks.ts#L1050-L1089)
- [main/ashare-stocks.ts:447-448](file://src/main/ashare-stocks.ts#L447-L448)

## 结论

主进程侧的 A 股文件仓库是一套"以目录为档案、以 JSON 为主数据、以 Markdown 为导出的本地持久层"。它用四道防线保证安全与一致：共享层的字段与上限校验、主进程的绝对路径与目录归属校验、按目录（及按代码复合键）的 Promise 串行化、临时文件加 `rename` 的原子写入。撤销机制在"可回退"与"不覆盖他人改动"之间取了明确取舍——同目录只保留最近一次，且必须内容未变才允许回退。

Agent 侧只通过一个函数 `runAshareToolCall` 进入，输入先经 `validateAshareToolCall` 收敛，输出统一为 `AshareToolAnswer`，变更通过 `AshareStocksChangeEvent` 广播给渲染层。这使得工具调用、界面刷新与文件状态三者共享同一条事实链路。

最后再次确认边界：本模块不连接券商、不下单、不提供实时行情，唯一出网调用只用于把代码解析成名称且失败即降级；档案、预案、研究论点与研究笔记均为本地文件，**研究输出不构成投资建议**。

## 附录：契约文件—主进程实现—测试对照

| 契约文件 | 主进程实现 | 测试 |
| --- | --- | --- |
| 工具调用结构与字段校验（`AshareToolCall`、`validateAshareToolCall`） | `ashare-actions.ts` 在入口第一步调用校验，拒绝未知字段与越界参数 | [shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)、[main/ashare-stocks.test.ts:21-26](file://src/main/ashare-stocks.test.ts#L21-L26) |
| 路径参数契约（`stockPathArg` / `stockPathsArg`） | `ashare-stocks.ts` 的 `directory`、`mutate`、`deleteStockProject` 逐层落实 | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 文件命名常量（`.kettu-stock.json`、`plan-latest.json`、`thesis.json`、`research-note.md`） | `readMeta`、`putPlan`、`putThesis` 按常量读写，并维护 `chats/`、`plans/` 子目录 | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 档案元数据 schema（`StockProjectMeta`、`parseUpdateStockProjectPatch`） | `createWorkspace`、`updateStockMeta`、`upsertStockArchive` | [shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)、[main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 交易预案 schema 与交易日规则（`parseStockTradePlanInput`、`isAshareTradingDay`） | `writeStockPlan`、`putPlan`、`changePlanWithUndo`、`deleteStockPlan` | [shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)、[main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 研究论点 schema（`parseStockThesis`、`parseAgentThesisPatch`） | `writeStockThesis`、`putThesis`、`mergeAgentNote`、`changeThesisWithUndo` | [shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)、[main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 身位作用域（`StockRoleScope`、`roleSnapshots`） | `updateStockRole`、`undoStockRole`、`setRole` | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 撤销令牌与一致性校验 | `planUndos`、`thesisUndos`、`roleUndos`、`undoStockFile` | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 板块与置顶上限（`MAX_PINNED_SECTORS`、`MAX_CUSTOM_SECTORS`） | `updatePinnedSectors`、`addCustomSector`、`runAshareToolCall` 的热门板块分支 | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 名称解析契约（`StockLookupResult`、`parseTencentQuoteName`） | `lookupStockByCode` 以 2.5 秒超时解析，失败返回 `null` | [main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts) |
| 变更事件（`AshareStocksChangeEvent`）与 IPC 通道 | `runAshareToolCall` 的 `broadcast` 回调 → `ashare-stocks:changed` → 渲染层 `onChanged` / `applyExternalChange` | [main/ashare-stocks.test.ts:445-447](file://src/main/ashare-stocks.test.ts#L445-L447)、[shared/ipc.ts:647-762](file://src/shared/ipc.ts#L647-L762)、[renderer/src/stores/stocks.ts:102](file://src/renderer/src/stores/stocks.ts#L102) |
| Agent 工具声明与提示词 | 由 `agent-host` 侧调用 `runAshareToolCall` 接入；工具清单与话术不在本页展开 | [main/agent-host.ts:1073](file://src/main/agent-host.ts#L1073) |

**交叉链接**：领域模型（代码规则、交易所推断、交易日历与状态顺序）见 A 股研究工作台专章"领域模型"一节，对应 `src/shared/ashare-stocks.ts`；Agent 工具契约与提示词见同章"Agent 工具"一节，对应 `src/agent-host/ashare/tools.ts` 与 `src/agent-host/ashare/prompt.ts`；界面与状态刷新见同章"界面"一节，对应 `src/renderer/src/features/ashare/`、`src/renderer/src/features/sidebar/stock-*` 与 `src/renderer/src/stores/stocks.ts`。

**本节来源**
- [main/ashare-actions.ts:112-209](file://src/main/ashare-actions.ts#L112-L209)
- [main/ashare-stocks.ts:1-59](file://src/main/ashare-stocks.ts#L1-L59)
- [shared/ashare-stocks.ts:1-20](file://src/shared/ashare-stocks.ts#L1-L20)
- [shared/ipc.ts:647-762](file://src/shared/ipc.ts#L647-L762)
- [main/agent-host.ts:1073](file://src/main/agent-host.ts#L1073)
- [main/ashare-stocks.test.ts:445-447](file://src/main/ashare-stocks.test.ts#L445-L447)