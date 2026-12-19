# Usage 计量、模型服务商与账号额度

<cite>
**本文引用的文件**
- [db.ts](file://src/agent-host/usage/db.ts)
- [manager.ts](file://src/agent-host/usage/manager.ts)
- [model.ts](file://src/agent-host/usage/model.ts)
- [prices.json](file://src/agent-host/usage/prices.json)
- [record.ts](file://src/agent-host/usage/record.ts)
- [rows.ts](file://src/agent-host/usage/rows.ts)
- [protocol.ts](file://src/agent-host/usage/protocol.ts)
- [store.ts](file://src/agent-host/usage/store.ts)
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [antigravity-subagents.ts](file://src/agent-host/usage/antigravity-subagents.ts)
- [readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [readers/pi.ts](file://src/agent-host/usage/readers/pi.ts)
- [readers/grok.ts](file://src/agent-host/usage/readers/grok.ts)
- [readers/opencode.ts](file://src/agent-host/usage/readers/opencode.ts)
- [antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts)
- [context-usage.ts](file://src/agent-host/codex/context-usage.ts)
- [provider-usage.ts](file://src/agent-host/opencode/provider-usage.ts)
- [usage.ts](file://src/agent-host/pi/usage.ts)
- [usage.ts](file://src/shared/usage.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [usage.json](file://src/shared/locales/zh-CN/usage.json)
- [usage.json](file://src/shared/locales/en/usage.json)
- [usage-export.ts](file://src/main/usage-export.ts)
- [usage.ts](file://src/renderer/src/stores/usage.ts)
- [model.ts](file://src/renderer/src/features/usage/model.ts)
- [merge.ts](file://src/renderer/src/features/usage/merge.ts)
- [series.ts](file://src/renderer/src/features/usage/series.ts)
- [chart.tsx](file://src/renderer/src/features/usage/chart.tsx)
- [breakdown.tsx](file://src/renderer/src/features/usage/breakdown.tsx)
- [activity.tsx](file://src/renderer/src/features/usage/activity.tsx)
- [trend.tsx](file://src/renderer/src/features/usage/trend.tsx)
- [figures.tsx](file://src/renderer/src/features/usage/figures.tsx)
- [plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [spend-reset.tsx](file://src/renderer/src/features/usage/spend-reset.tsx)
- [export.ts](file://src/renderer/src/features/usage/export.ts)
- [plan-usage.ts](file://src/renderer/src/features/sidebar/plan-usage.ts)
- [usage.tsx](file://src/renderer/src/features/session/composer/usage.tsx)
- [usage-freshness.ts](file://src/renderer/src/lib/usage-freshness.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [common.ts](file://src/agent-host/vendor-usage/common.ts)
- [stdio-rpc.ts](file://src/agent-host/vendor-usage/stdio-rpc.ts)
- [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [cursor.ts](file://src/agent-host/vendor-usage/cursor.ts)
- [grok.ts](file://src/agent-host/vendor-usage/grok.ts)
- [codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [manager.ts](file://src/agent-host/providers/manager.ts)
- [adapters.ts](file://src/agent-host/providers/adapters.ts)
- [presets.json](file://src/agent-host/providers/presets.json)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [balance.ts](file://src/agent-host/providers/balance.ts)
- [validate.ts](file://src/agent-host/providers/validate.ts)
- [migration.ts](file://src/agent-host/providers/migration.ts)
- [backup.ts](file://src/agent-host/providers/backup.ts)
- [providers.ts](file://src/shared/providers.ts)
- [providers.ts](file://src/renderer/src/stores/providers.ts)
- [providers-section.tsx](file://src/renderer/src/features/settings/providers/providers-section.tsx)
- [providers-rows.tsx](file://src/renderer/src/features/settings/providers/providers-rows.tsx)
- [update-prices.mjs](file://tools/usage/update-prices.mjs)
- [package.json](file://tools/usage/package.json)
</cite>

**目录**

1. [引言](#引言)
2. [主题在仓库中的位置](#主题在仓库中的位置)
3. [核心概念与数据模型](#核心概念与数据模型)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [通信接口](#通信接口)
7. [价格版本与历史成本重算的取舍](#价格版本与历史成本重算的取舍)
8. [依赖分析](#依赖分析)
9. [性能考量](#性能考量)
10. [排障指南](#排障指南)
11. [结论](#结论)
12. [附录：三张速查表与配套子篇](#附录三张速查表与配套子篇)

## 引言

本工作台同时统计两类用量，它们回答的是两个不同问题：

- **回合级用量（turn-usage）**：本机各 Agent 在一次请求或一个回合里消耗了多少 token、折算多少美元。它按“来源 + Agent + 会话 + 模型 + 时间”记录，用于 Usage 页面的趋势、构成和成本分析，也用于会话内每条回复旁的用量徽标。
- **供应商账号额度（vendor-usage）**：第三方服务商账号的套餐周期、额度与使用情况。它不参与本地成本加总，只用于套餐额度卡片、侧栏提示和额度上限提醒。

两类用量都完全在本机计算与保存：用量数据库、价格表、服务商配置均落在本地；不存在远端用量服务，也不存在把本地账单上传到服务器的流程。

本章是“Usage 与模型服务商”主题的总章，负责说明入口、进程边界、数据模型、接口、价格取舍与排障，并把实现细节分流到两个配套子篇。

## 主题在仓库中的位置

本主题横跨五个进程/层，文件名与职责分布如下：

- **共享层**：`src/shared/usage.ts` 定义汇总、总量、状态、扫描进度、时间范围与 token 分项等公共类型；`src/shared/turn-usage.ts` 定义会话内回合级用量结构；`src/shared/locales/zh-CN/usage.json` 与 `src/shared/locales/en/usage.json` 提供 Usage 界面的中英文文案。
- **Agent 宿主用量目录**：`src/agent-host/usage/` 是核心。`db.ts` 负责 SQLite 表结构、升级、价格关联与聚合查询；`manager.ts` 负责调度扫描、选择每个 Agent 的计数来源并回答页面查询；`model.ts` 定义行、游标、读取器契约与价格匹配；`prices.json` 是价格快照；`record.ts`、`rows.ts` 负责回合记录与行合并；`protocol.ts`、`store.ts`、`worker.ts` 构成宿主与用量 worker 的边界；`readers/` 下按 Agent 拆分日志读取器；`antigravity-subagents.ts` 补齐 Antigravity 子代理的落盘用量。
- **主进程**：`src/main/usage-export.ts` 承担导出能力，把页面选择的区间交给导出流程。
- **渲染层**：`src/renderer/src/stores/usage.ts` 保存页面状态；`src/renderer/src/features/usage/` 由 `model.ts`、`merge.ts`、`series.ts`、`chart.tsx`、`breakdown.tsx`、`activity.tsx`、`trend.tsx`、`figures.tsx`、`export.ts` 等模块组合出 Usage 页面；`plan-cards.ts`、`plan-limits.tsx`、`spend-reset.tsx` 负责套餐额度与周期；`src/renderer/src/features/sidebar/plan-usage.ts` 提供侧栏额度提示；`src/renderer/src/features/session/composer/usage.tsx` 渲染会话内徽标；`src/renderer/src/lib/usage-freshness.ts` 判断数据是否新鲜。
- **供应商额度与服务商配置**：`src/agent-host/vendor-usage/` 通过 `readers.ts` 汇总各供应商的额度读取，`common.ts` 做归一化，`stdio-rpc.ts` 处理基于本地进程的查询，`stored-sign-in.ts` 读取本地已保存的登录态，`cursor.ts`、`grok.ts`、`codex.ts` 等为具体供应商适配。`src/agent-host/providers/` 与 `src/shared/providers.ts`、`src/renderer/src/stores/providers.ts`、`src/renderer/src/features/settings/providers/providers-section.tsx`、`providers-rows.tsx` 共同管理自定义服务商、模型、连通性测试与余额查询。
- **工具**：`tools/usage/update-prices.mjs` 与 `tools/usage/package.json` 维护价格表，生成 `prices.json`。

**章节来源**
- [usage.ts](file://src/shared/usage.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [manager.ts:1-55](file://src/agent-host/usage/manager.ts#L1-L55)
- [model.ts:1-60](file://src/agent-host/usage/model.ts#L1-L60)
- [usage-export.ts](file://src/main/usage-export.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [manager.ts](file://src/agent-host/providers/manager.ts)

## 核心概念与数据模型

### 两个来源与两个统计口径

用量行有两种来源：

- `kettu`：工作台自己在回合结束时写入的记录。
- `log`：从各 Agent 本地日志或本地会话数据库导入的请求级记录。

页面有两个统计口径：

- **本机口径**：`computer` 范围，优先采用日志导入（`log`），没有可用日志时回退到工作台记录（`kettu`）。
- **仅工作台记录口径**：`kettu` 范围，只统计工作台自己记录的回合。

`UsageManager.sources()` 会为每个有数据或正在读取日志的 Agent 计算来源；附加账号（例如 `antigravity~*`）会复用主 harness 的读取器，并在存在对应日志记录时选择 `log`，避免与实时 `kettu` 记录重复统计。这个“来源选择”是理解“为什么某些数字为 0 或翻倍”的关键。

### 时间分桶

数据库把用量按 **15 分钟**（`QUARTER_MS = 900_000`）聚合。原因很直接：世界上所有时区偏移都是 15 分钟的整数倍，因此任意本地自然日都能由若干个完整“刻钟桶”拼成，不需要为每个时区单独存储日界线。

### 金额语义

- 行或桶带 `reported = 1` 时，成本来自 Agent 日志明确报告的值，查询时直接使用，不随价格表变化。
- 未报告成本时，查询阶段用当前价格表按 token 分项计算。
- 价格表匹配不到模型时，成本记为 `null`，并把 token 计入 `unpriced_tokens`，而不是伪造 0 美元。

### 数据模型表

| 模型/结构 | 载体与位置 | 关键字段与内容 | 说明 |
|---|---|---|---|
| UsageRecord（`UsageRow`，持久化为 `usage` 表） | `src/agent-host/usage/model.ts`、`src/agent-host/usage/db.ts` | `key`、`source`、`agent_id`、`session_id`、`project`、`model`、`at`、`input`、`output`、`reasoning`、`cache_read`、`cache_write`、`cache_write_1h`、`turn`、`cost` | 一行代表一次请求，或 Kettu 记录中的一个“回合 × 模型”。`key` 全局唯一，重复导入同一请求不会产生新行；`input` 不含缓存部分；`cache_write_1h` 是 `cache_write` 中按 1 小时缓存计价的部分；`cost` 为空时按价格表估算。 |
| TurnUsage（回合级用量） | `src/shared/turn-usage.ts`、`src/agent-host/usage/record.ts` | 以 `turnEntryId` 为键，包含该回合的 token 分项与成本信息 | 供会话内用量徽标按回合读取。`UsageManager.sessionTurnUsage()` 在数据库不可用时返回空映射，徽标因此降级而不是报错。 |
| 聚合桶 `buckets` | `src/agent-host/usage/db.ts` | `quarter`、`source`、`agent_id`、`model`、`project`、`reported`、`rows`、各 token 分项、`turns`、`cost` | 15 分钟粒度的预聚合结果。`reported` 区分“日志报告成本”和“待用价格估算”，避免把两种金额混在一个桶里。 |
| 读取游标 `cursors` | `src/agent-host/usage/db.ts`、`src/agent-host/usage/model.ts` | `id`、`agent_id`、`size`、`mtime_ns`、`offset`、`tail`、`state`、`seen_at` | 支持增量读取。`tail` 是 `offset` 之前 4 KB 的 32 位哈希，用于发现文件被截断或重写；`state` 保存读取器自己的状态（例如累计值）；`mtime_ns` 可能超过 2^53，因此以 BigInt 读取。 |
| 额度快照（vendor-usage） | `src/agent-host/vendor-usage/readers.ts`、`src/agent-host/vendor-usage/common.ts`、`src/renderer/src/features/usage/plan-cards.ts` | 供应商、套餐周期、额度/用量、登录状态等归一化字段 | 只描述第三方账号的套餐额度，不进入本地 token 成本加总。不同供应商字段差异由 `common.ts` 归一。 |
| 价格条目（`ModelPrice` 与 `PriceList`） | `src/agent-host/usage/model.ts`、`src/agent-host/usage/prices.json` | `input`、`output`、`cacheRead`、`cacheWrite`、`cacheWrite1h`；`PriceList.asOf` 与 `models` 映射 | 单位是“美元 / token”。价格表按 `normalizeModel` 归一后的模型名索引，`asOf` 是快照日期，会通过汇总结果返回给页面。 |

**章节来源**
- [db.ts:1-60](file://src/agent-host/usage/db.ts#L1-L60)
- [db.ts:21-55](file://src/agent-host/usage/db.ts#L21-L55)
- [model.ts:1-60](file://src/agent-host/usage/model.ts#L1-L60)
- [model.ts:60-120](file://src/agent-host/usage/model.ts#L60-L120)
- [record.ts](file://src/agent-host/usage/record.ts)
- [rows.ts](file://src/agent-host/usage/rows.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [common.ts](file://src/agent-host/vendor-usage/common.ts)

## 架构总览

```mermaid
graph TB
    subgraph Renderer["渲染层"]
        UsagePage["Usage 页面"]
        Badge["会话内用量徽标"]
        Quota["套餐额度卡片与侧栏提示"]
        ProviderSettings["设置中的服务商页"]
    end

    subgraph Main["主进程"]
        Bridge["preload 桥接"]
        Exporter["usage-export"]
    end

    subgraph Host["Agent 宿主"]
        Manager["UsageManager"]
        Store["UsageStore"]
        Worker["usage worker"]
        Db[("SQLite：usage / buckets / cursors")]
        Readers["日志 readers"]
        VendorReaders["vendor-usage readers"]
        Providers["providers manager"]
    end

    UsagePage --> Bridge
    Badge --> Bridge
    Quota --> Bridge
    ProviderSettings --> Bridge
    Bridge --> Manager
    Bridge --> VendorReaders
    Bridge --> Providers
    Bridge --> Exporter
    Manager --> Store
    Store --> Worker
    Worker --> Db
    Readers --> Store
    Manager --> Readers
    VendorReaders --> Quota
    Providers --> ProviderSettings
```

架构上有三条独立链路：

1. **回合用量链路**：渲染层查询 → `UsageManager` → `UsageStore` → `usage worker` → SQLite。SQLite 使用同步驱动，因此被放进 worker，避免阻塞宿主事件循环。
2. **日志导入链路**：`UsageManager` 定时调度 `readers/` 下的读取器，读取器通过 `ScanContext` 取游标、提交新行与游标，提交在同一事务中完成。
3. **额度与服务商链路**：`vendor-usage` 只读取第三方账号额度，供套餐卡片与侧栏使用；`providers` 管理自定义服务商、模型、连通性与余额，服务对象是设置页。

**图表来源**
- [manager.ts:1-140](file://src/agent-host/usage/manager.ts#L1-L140)
- [db.ts:1-60](file://src/agent-host/usage/db.ts#L1-L60)
- [store.ts](file://src/agent-host/usage/store.ts)
- [worker.ts](file://src/agent-host/usage/worker.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [manager.ts](file://src/agent-host/providers/manager.ts)
- [usage.ts](file://src/renderer/src/stores/usage.ts)

## 详细组件分析

### 回合级用量的记录、入库与聚合

#### 记录路径

`UsageManager.record()` 接收一批 `UsageRow`，把它们交给 `UsageStore.write()`。这是一条“尽力而为”的路径：写入失败只记录警告，不会中断正在进行的回合。`record.ts` 负责从回合结束事件构造行，`rows.ts` 的 `keepsNewer()` 用于同一键出现多次时保留较新的数据。

`AntigravitySubagentUsageCollector` 是记录路径的特殊分支：它扫描 Antigravity 子代理（含嵌套子代理）落盘的用量，并幂等写入 `source = 'kettu'`，返回按小写 ACP 会话 ID 索引的精确累计值。这样父会话看到的是子代理消耗后的总量，而数据库不会因为重复采集而翻倍。

#### 扫描路径

日志导入由 `UsageManager` 调度：

- 启动后等待 8 秒再执行首次扫描，避免与启动阶段争抢 I/O；之后每 10 分钟扫描一次。定时器调用了 `unref`，不会单独阻止进程退出。
- `sync()` 等待一次完整扫描并把错误抛给调用方；`syncAgents()` 只扫描指定 Agent，并先把附加账号映射回主 harness 的读取器。
- 同一时刻只允许一个扫描任务。完整扫描会加入正在运行的任务；针对指定 Agent 的扫描会排在当前任务之后。
- 关闭“从本机日志统计”时会取消正在进行的扫描；再次开启会重新触发一次扫描。
- `reimport(agentId)` 删除该 Agent 的日志行、清空状态并重新扫描；`clearRecord()` 清空工作台记录和子代理采集状态；`refreshEnvs()` 在 Agent 目录变化后重读环境变量并按需重扫。

扫描结果写入每个 Agent 的日志状态：是否找到日志、上次同步时间、错误信息。`progressed()` 接收扫描进度并立即发布状态，页面的进度条因此能实时更新。

#### 数据库与升级

`db.ts` 当前模式版本为 8。核心表为 `usage`、`buckets`、`cursors`，均为 `STRICT` 且 `WITHOUT ROWID`。升级链保留了多次历史修正：

- 版本 1 增加缓存写入分项与回合计数，并重建 Kettu 桶；
- 版本 2 修正 Pi、DeepSeek、Cline、Gemini、Mistral Vibe、Qoder 等 harness 把缓存计入输入的问题；
- 版本 3 增加“日志报告成本”字段，并把成本维度并入桶主键；
- 版本 4 之前存在 Antigravity `model_placeholder_*` 模型名，版本 5 用静态映射和同会话相邻行纠正；
- 版本 6 纠正附加 Antigravity 账号日志被误记到主账号的问题；
- 版本 7 短暂引入网关表与额外列，版本 8 移除这些结构并重建桶，保留 `kettu` 与 `log` 行。

数据库损坏或不是数据库文件时（SQLite 结果码 11 与 26），`UsageStore` 会走恢复流程，状态可能变为 `recovered`；模式版本高于当前程序时状态为 `newer`，此时页面按不可用处理，避免误读。

#### 查询与聚合

`UsageManager.summary()` 先计算来源映射，再交给 `UsageStore.summary()`。数据库查询做了三件事：

- 以 15 分钟桶为输入，按日、按时钟小时、按模型、按项目汇总；
- 通过临时 `prices` 表关联价格：先精确匹配模型名，再匹配去掉尾部 8 位日期的模型名；
- 分别计算 `cost`、`unpriced_tokens` 与 `cache_saved`。`cache_saved` 表示缓存读取相对普通输入节省的金额。

`projects` 的结果还会经过 `mergeProjects()`：同一 Agent 下因 worktree 而指向同一项目的多行会合并；`isScratch` 标记“无项目”目录；`worktreeProject` 把 worktree 路径映射回所属项目。模型与项目过滤在数据库层完成，项目过滤会先把用户选择的项目名展开成实际存储的原始路径集合。

```mermaid
sequenceDiagram
    participant UI as "Usage 页面"
    participant Manager as "UsageManager"
    participant Store as "UsageStore"
    participant Worker as "usage worker"
    participant Reader as "日志 reader"
    participant Db as "SQLite"

    UI->>Manager: summary(dayStarts, from, to, scope, clock, filter)
    Manager->>Manager: sources(scope) 选择 kettu 或 log
    Manager->>Store: summary(...)
    Store->>Worker: 提交查询
    Worker->>Db: 聚合 buckets 并关联价格
    Db-->>Worker: 日、时钟、模型、项目结果
    Worker-->>Store: UsageSummary
    Store-->>Manager: UsageSummary
    Manager->>Manager: 合并 worktree 项目并附加 sources、first、agents
    Manager-->>UI: 返回汇总与 pricesAsOf

    Note over Manager,Reader: 首次扫描在启动 8 秒后，之后每 10 分钟
    Manager->>Reader: scan(context)
    Reader->>Db: commit(rows, cursor) 单事务
```

**图表来源**
- [manager.ts:56-220](file://src/agent-host/usage/manager.ts#L56-L220)
- [manager.ts:330-430](file://src/agent-host/usage/manager.ts#L330-L430)
- [db.ts:200-330](file://src/agent-host/usage/db.ts#L200-L330)
- [db.ts:500-599](file://src/agent-host/usage/db.ts#L500-L599)
- [store.ts](file://src/agent-host/usage/store.ts)

**章节来源**
- [manager.ts:56-220](file://src/agent-host/usage/manager.ts#L56-L220)
- [manager.ts:220-330](file://src/agent-host/usage/manager.ts#L220-L330)
- [manager.ts:330-430](file://src/agent-host/usage/manager.ts#L330-L430)
- [db.ts:1-130](file://src/agent-host/usage/db.ts#L1-L130)
- [db.ts:200-330](file://src/agent-host/usage/db.ts#L200-L330)
- [db.ts:330-420](file://src/agent-host/usage/db.ts#L330-L420)
- [db.ts:420-520](file://src/agent-host/usage/db.ts#L420-L520)
- [db.ts:520-599](file://src/agent-host/usage/db.ts#L520-L599)
- [record.ts](file://src/agent-host/usage/record.ts)
- [rows.ts](file://src/agent-host/usage/rows.ts)
- [antigravity-subagents.ts](file://src/agent-host/usage/antigravity-subagents.ts)
- [protocol.ts](file://src/agent-host/usage/protocol.ts)
- [worker.ts](file://src/agent-host/usage/worker.ts)

### 日志读取器

`readers/index.ts` 汇总各 Agent 的读取器，当前包括 Claude、Codex、Antigravity、Pi、Grok、OpenCode 等实现，分别位于 `readers/claude.ts`、`readers/codex.ts`、`readers/antigravity.ts`、`readers/pi.ts`、`readers/grok.ts`、`readers/opencode.ts`。此外，Agent 宿主根部还有若干专用辅助模块：`antigravity-usage.ts`、`codex/context-usage.ts`、`opencode/provider-usage.ts`、`pi/usage.ts`，用于解析各自格式中的用量字段。

读取器契约在 `model.ts` 中定义：

- `locations(env, home)` 返回该 Agent 被读取的目录或文件，设置页用它告诉用户“去哪里找日志”。
- `scan(context)` 读取游标之后的新内容，返回是否找到日志。
- `context.env` 是 Agent 自己解析后的环境，因此 `CLAUDE_CONFIG_DIR` 这类变量会被尊重；`context.home`、`context.platform` 用于跨平台定位。
- `context.cursor(id)` 读取游标；`context.commit(rows, cursor)` 在一个事务里写入新行与游标；`context.plan()` 与 `context.done()` 报告本次扫描预计读取的文件数与字节数，供进度展示。

这种设计把“解析格式”和“持久化”分开：读取器只负责产生规范化的 `UsageRow`，去重、分桶、价格匹配全部留给数据库层。游标的 `tail` 哈希还能识别日志被轮转或截断，避免从错误的偏移继续读取。

**章节来源**
- [model.ts:1-60](file://src/agent-host/usage/model.ts#L1-L60)
- [readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [readers/pi.ts](file://src/agent-host/usage/readers/pi.ts)
- [readers/grok.ts](file://src/agent-host/usage/readers/grok.ts)
- [readers/opencode.ts](file://src/agent-host/usage/readers/opencode.ts)
- [antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts)
- [context-usage.ts](file://src/agent-host/codex/context-usage.ts)
- [provider-usage.ts](file://src/agent-host/opencode/provider-usage.ts)
- [usage.ts](file://src/agent-host/pi/usage.ts)

### Usage 页面、会话内徽标与数据新鲜度

Usage 页面由一组职责单一的模块组成：

- `model.ts` 定义页面视图模型与筛选状态；`merge.ts` 合并不同来源或不同 Agent 的行；`series.ts` 把汇总结果转成图表序列；`plot.ts`、`chart.tsx` 负责绘图；`breakdown.tsx` 展示模型/项目构成；`activity.tsx` 与 `trend.tsx` 展示活跃度与趋势；`figures.tsx` 展示关键数字；`time-of-day.tsx` 与 `count.tsx` 提供时段和计数视图；`text.ts` 负责格式化文案。
- `export.ts` 触发页面导出，实际文件生成由主进程的 `usage-export.ts` 完成。
- `plan-cards.ts` 与 `plan-limits.tsx` 展示供应商套餐额度与上限提示；`spend-reset.tsx` 展示套餐周期重置信息。
- `src/renderer/src/stores/usage.ts` 保存查询参数、汇总结果和加载状态；`src/renderer/src/lib/usage-freshness.ts` 根据同步时间判断数据是否过期，避免页面把旧数据当成实时数据。
- 会话内的 `usage.tsx` 按 `turnEntryId` 显示该回合的 token 与成本；当数据库不可用或查询失败时，它拿到的是空映射，因此只显示缺失状态。
- 侧栏的 `plan-usage.ts` 从额度快照中挑选最需要提示的套餐，用于“额度即将用尽”这类轻量提示。

所有界面文案来自 `src/shared/locales/zh-CN/usage.json` 与 `src/shared/locales/en/usage.json`，新增指标时需要同时补齐两种语言。

**章节来源**
- [usage.ts](file://src/renderer/src/stores/usage.ts)
- [model.ts](file://src/renderer/src/features/usage/model.ts)
- [merge.ts](file://src/renderer/src/features/usage/merge.ts)
- [series.ts](file://src/renderer/src/features/usage/series.ts)
- [chart.tsx](file://src/renderer/src/features/usage/chart.tsx)
- [breakdown.tsx](file://src/renderer/src/features/usage/breakdown.tsx)
- [activity.tsx](file://src/renderer/src/features/usage/activity.tsx)
- [trend.tsx](file://src/renderer/src/features/usage/trend.tsx)
- [figures.tsx](file://src/renderer/src/features/usage/figures.tsx)
- [plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [spend-reset.tsx](file://src/renderer/src/features/usage/spend-reset.tsx)
- [export.ts](file://src/renderer/src/features/usage/export.ts)
- [plan-usage.ts](file://src/renderer/src/features/sidebar/plan-usage.ts)
- [usage.tsx](file://src/renderer/src/features/session/composer/usage.tsx)
- [usage-freshness.ts](file://src/renderer/src/lib/usage-freshness.ts)
- [usage.json](file://src/shared/locales/zh-CN/usage.json)
- [usage.json](file://src/shared/locales/en/usage.json)
- [usage-export.ts](file://src/main/usage-export.ts)

### 模型服务商管理

服务商管理解决的是“让工作台知道有哪些模型可用、怎么连、余额多少”，与用量统计相互独立。

- `src/shared/providers.ts` 定义服务商、模型、鉴权方式等共享类型与校验规则；该文件旁边有对应测试，说明校验逻辑是被单测覆盖的。
- `src/agent-host/providers/manager.ts` 是宿主侧入口，负责增删改查、持久化与状态发布；`adapters.ts` 把统一的服务商描述转换成具体协议；`presets.json` 提供内置预设，用户可以在预设基础上改出“自定义服务商”。
- `validate.ts` 校验用户输入与模型配置；`migration.ts` 负责旧配置迁移；`backup.ts` 在写入前保留备份，降低配置损坏风险。
- `probe.ts` 执行连通性测试，`balance.ts` 查询账户余额或额度。设置页的“测试连接”与“查询余额”分别落到这两个模块。
- 渲染侧的 `src/renderer/src/stores/providers.ts` 保存列表与编辑状态，`providers-section.tsx` 组织分区，`providers-rows.tsx` 渲染单行服务商与模型。

服务商配置是“本地配置 + 本地探测”的模型：不会因为配置了某个服务商就自动产生用量记录；只有实际发生回合，`kettu` 才会写入用量行。

**章节来源**
- [providers.ts](file://src/shared/providers.ts)
- [manager.ts](file://src/agent-host/providers/manager.ts)
- [adapters.ts](file://src/agent-host/providers/adapters.ts)
- [presets.json](file://src/agent-host/providers/presets.json)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [balance.ts](file://src/agent-host/providers/balance.ts)
- [validate.ts](file://src/agent-host/providers/validate.ts)
- [migration.ts](file://src/agent-host/providers/migration.ts)
- [backup.ts](file://src/agent-host/providers/backup.ts)
- [providers.ts](file://src/renderer/src/stores/providers.ts)
- [providers-section.tsx](file://src/renderer/src/features/settings/providers/providers-section.tsx)
- [providers-rows.tsx](file://src/renderer/src/features/settings/providers/providers-rows.tsx)

### 供应商账号额度（vendor-usage）

供应商额度链路只回答“这个账号还能用多少”，不参与 token 成本。

- `readers.ts` 是调度入口，按供应商分发到对应适配器；`common.ts` 把不同供应商的响应归一成统一快照。
- `stdio-rpc.ts` 处理需要借助本地进程通信的供应商；`stored-sign-in.ts` 读取本机保存的登录态。仓库中的 fixtures 覆盖了“已登录”“未登录”“当前周期用量”“账单信息”等场景，说明读取器必须显式处理未登录降级。
- `cursor.ts`、`grok.ts`、`codex.ts` 是具体供应商适配的代表；其余供应商各自有独立适配文件，新增供应商时需要同时提供归一化映射和未登录/失败分支。
- 渲染侧由 `plan-cards.ts`、`plan-limits.tsx` 展示额度与上限，`spend-reset.tsx` 展示重置时间，侧栏 `plan-usage.ts` 提供摘要提示。

额度快照与回合用量的边界必须保持清晰：即使额度读取失败，本地 token 统计仍然可用；反过来，额度充足也不代表本地成本为零。

**章节来源**
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [common.ts](file://src/agent-host/vendor-usage/common.ts)
- [stdio-rpc.ts](file://src/agent-host/vendor-usage/stdio-rpc.ts)
- [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [cursor.ts](file://src/agent-host/vendor-usage/cursor.ts)
- [grok.ts](file://src/agent-host/vendor-usage/grok.ts)
- [codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [spend-reset.tsx](file://src/renderer/src/features/usage/spend-reset.tsx)
- [plan-usage.ts](file://src/renderer/src/features/sidebar/plan-usage.ts)

### 价格表与维护工具

`prices.json` 是一份带 `asOf` 日期的价格快照，键是归一化模型名，值是每 token 的输入、输出、缓存读、缓存写与 1 小时缓存写价格。`tools/usage/update-prices.mjs` 从 LiteLLM 的 chat 模型价格中裁剪出工作台需要的条目；`tools/usage/package.json` 提供运行脚本。更新流程是“运行工具 → 审阅差异 → 提交新的 `prices.json`”，没有运行时在线拉价。

模型名归一化由 `model.ts` 的 `normalizeModel()` 完成：

- 转小写、去空白；
- 去掉 `[上下文标签]`；
- 去掉 `openai/` 这类供应商前缀，只保留最后一段；
- 去掉 `minimal`、`low`、`medium`、`high`、`xhigh`、`max`、`none` 等推理强度后缀；
- 去掉尾部 8 位日期（如 `-20250929`）或 `-2026-03-05` 形式日期。

查询阶段的价格匹配有两层：SQL 先精确匹配，再匹配去掉尾部 8 位日期的名字；单行估算函数 `priceFor()` 的降级顺序更完整：

1. 精确匹配；
2. 去掉 8 位日期；
3. 最多三轮去掉尾部变体后缀（推理强度、thinking、路由标记等）；
4. 尝试 `-preview` 版本；
5. 仍无匹配则返回 `null`，成本记为未知。

```mermaid
flowchart TD
    Start["输入规范化模型名"] --> Exact{"价格表精确匹配"}
    Exact -->|命中| Hit["返回该条目"]
    Exact -->|未命中| Date["去掉尾部 8 位日期"]
    Date --> DateHit{"匹配"}
    DateHit -->|命中| Hit
    DateHit -->|未命中| Variant["最多三轮去掉尾部变体后缀"]
    Variant --> VariantHit{"匹配"}
    VariantHit -->|命中| Hit
    VariantHit -->|未命中| Preview{"存在 -preview 条目"}
    Preview -->|是| Hit
    Preview -->|否| Miss["返回 null：计入未定价 token"]
```

成本估算按以下分项相加：输入 token × 输入价；输出与推理 token × 输出价；缓存读取 token × 缓存读价；非 1 小时部分的缓存写 × 缓存写价；1 小时部分的缓存写 × 1 小时缓存写价（没有单独价格时回退到普通缓存写价）。1 小时部分会被限制在 `0` 到 `cacheWrite` 之间，避免脏数据造成负成本。

**图表来源**
- [model.ts:60-183](file://src/agent-host/usage/model.ts#L60-L183)
- [prices.json](file://src/agent-host/usage/prices.json)
- [update-prices.mjs](file://tools/usage/update-prices.mjs)

**章节来源**
- [model.ts:60-183](file://src/agent-host/usage/model.ts#L60-L183)
- [prices.json](file://src/agent-host/usage/prices.json)
- [update-prices.mjs](file://tools/usage/update-prices.mjs)
- [package.json](file://tools/usage/package.json)

## 通信接口

渲染层不直接访问数据库，而是通过主进程与 Agent 宿主暴露的能力完成查询、刷新与导出。下表把本章涉及的能力按“查询、刷新、导出、额度”归类。

| 接口/能力 | 入口 | 输入 | 输出 | 说明 |
|---|---|---|---|---|
| 汇总查询 | `UsageManager.summary` | `dayStarts`、`from`、`to`、`scope`、可选 `clock`、可选过滤（模型、项目） | `UsageSummary`：`days`、`clock`、`models`、`projects`、`sources`、`first`、`agents`、`pricesAsOf` | 页面主查询。项目过滤会先把项目名展开为实际存储路径；数据库不可用时返回空汇总，但仍带 `sources`、`agents` 与价格日期。 |
| 区间总量 | `UsageManager.total` | `from`、`to` | `UsageTotal`：`total`、`byAgent`、`requests`、`turns`、`cost`、`unpricedTokens`、`cacheSaved` | 以本机口径统计。全部 Agent 都未定价时 `cost` 保持 `null`，不会变成 0。 |
| 会话回合用量 | `UsageManager.sessionTurnUsage` | `sessionId`、可选 `turnEntryIds` | `Record<turnEntryId, TurnUsage>` | 供会话内徽标。数据库不可用或读取失败时返回空对象。 |
| 状态与进度 | `UsageManager.status`、`progressed` | 无 | `UsageStatus`：`fromComputer`、`scanning`、`recordSince`、`logs[]`、`unavailable` | `logs[]` 含每个读取器的位置、是否找到、行数、首末时间、同步时间与错误。 |
| 全量刷新 | `UsageManager.sync` | 无 | 完成或抛出扫描错误 | 单飞：如果已有扫描在跑，会加入而不是并发。 |
| 按 Agent 刷新 | `UsageManager.syncAgents` | `agentIds` | 完成 | 附加账号会映射到主 harness 读取器，避免重复扫描。 |
| 重新导入 | `UsageManager.reimport` | `agentId` | 完成或抛出错误 | 删除该 Agent 的日志行并重扫。 |
| 环境刷新 | `UsageManager.refreshEnvs` | 可选 `agentIds` | 完成 | Agent 目录变化后重读环境；开启本机统计时会顺带重扫。 |
| 清空工作台记录 | `UsageManager.clearRecord` | 无 | 完成 | 同时清理 Antigravity 子代理采集状态。 |
| 导出 | `src/main/usage-export.ts` 与 `src/renderer/src/features/usage/export.ts` | 当前查询区间 | 导出文件 | 渲染层触发，主进程生成；建议导出时一并留存 `pricesAsOf` 以便复核。 |
| 额度快照 | `vendor-usage/readers.ts` | 供应商 | 归一化额度快照 | 只服务套餐卡片、上限提示与侧栏；失败不影响本地用量。 |
| 连通性测试 | `providers/probe.ts` | 服务商配置 | 探测结果 | 设置页“测试连接”。 |
| 余额查询 | `providers/balance.ts` | 服务商配置 | 余额/额度结果 | 设置页“查询余额”。 |

**章节来源**
- [manager.ts:140-220](file://src/agent-host/usage/manager.ts#L140-L220)
- [manager.ts:220-330](file://src/agent-host/usage/manager.ts#L220-L330)
- [manager.ts:330-430](file://src/agent-host/usage/manager.ts#L330-L430)
- [manager.ts:430-528](file://src/agent-host/usage/manager.ts#L430-L528)
- [usage.ts](file://src/shared/usage.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [usage-export.ts](file://src/main/usage-export.ts)
- [export.ts](file://src/renderer/src/features/usage/export.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [balance.ts](file://src/agent-host/providers/balance.ts)

## 价格版本与历史成本重算的取舍

这是本章最需要明确的设计取舍：**价格表是单版本快照，历史估算成本会随价格表更新而重算；日志明确报告的成本则被冻结。**

具体机制如下：

- `buckets` 只保存日志报告的成本（`reported = 1` 时写入 `cost`）。未报告成本的桶在数据库中不保存金额，而是在查询时与 `temp.prices` 关联计算。
- 因此更新 `prices.json` 后，所有“未报告成本”的历史区间会用新价格重新计算，旧估算值不会保留。
- 日志报告的成本不会变化，因为它来自 Agent 自己的账单数据，查询时直接采用。
- 汇总结果带 `pricesAsOf`，页面可以显示“按某日价格表估算”。这是复核历史数字的唯一时间锚点。

这种取舍的优点是：

- 模式简单，不需要为每次价格调整回填历史行；
- 价格写错时可以立即修正，不必做数据迁移；
- 不会把“估算”伪装成“账单”，报告值与估算值在桶级别就分开。

代价是：

- 同一历史区间在不同日期导出，金额可能不同；
- 无法精确复现“当时看到的那一版估算”；
- 跨版本对比成本时，差异可能来自价格表而不是实际用量；
- 若模型改名或价格表删除条目，历史区间可能从“已定价”变成“未定价”，表现为成本下降、`unpricedTokens` 上升。

因此推荐的审计做法是：导出时同时保存 `pricesAsOf`、导出区间、`scope` 与筛选条件；如果要长期稳定复现，需要引入“价格版本随行绑定”或“价格快照归档”，当前实现没有这样做。版本 3 的升级说明也明确了这一策略：既有行和桶继续按价格表计价，而不是回填历史报告成本。

**章节来源**
- [db.ts:56-130](file://src/agent-host/usage/db.ts#L56-L130)
- [db.ts:420-520](file://src/agent-host/usage/db.ts#L420-L520)
- [db.ts:500-599](file://src/agent-host/usage/db.ts#L500-L599)
- [model.ts:120-183](file://src/agent-host/usage/model.ts#L120-L183)
- [manager.ts:330-430](file://src/agent-host/usage/manager.ts#L330-L430)

## 依赖分析

```mermaid
graph LR
    SharedUsage["shared/usage 与 shared/turn-usage"]
    PriceJson["usage/prices.json"]
    UsageModel["usage/model"]
    UsageDb["usage/db"]
    UsageManager["usage/manager"]
    UsageStore["usage/store"]
    UsageWorker["usage/worker"]
    Readers["usage/readers"]
    RendererUsage["renderer/stores/usage 与 features/usage"]
    VendorReaders["vendor-usage/readers"]
    ProviderManager["providers/manager"]

    SharedUsage --> RendererUsage
    SharedUsage --> UsageManager
    PriceJson --> UsageModel
    UsageModel --> UsageDb
    UsageModel --> UsageManager
    UsageDb --> UsageStore
    UsageManager --> UsageStore
    UsageStore --> UsageWorker
    Readers --> UsageStore
    UsageManager --> Readers
    VendorReaders --> RendererUsage
    ProviderManager --> RendererUsage
```

依赖方向总体是单向的：

- `shared` 不依赖宿主或渲染层，只提供类型与文案；
- `model.ts` 依赖价格 JSON，向 `db.ts` 与 `manager.ts` 提供行、游标、价格函数；
- `db.ts` 依赖 `model.ts` 与 `shared/usage`，不依赖 manager；
- `manager.ts` 依赖 `store`、`readers`、`shared/usage`，是调度层；
- `store` 与 `worker` 构成进程边界，`manager` 不直接碰 SQLite；
- 渲染层只依赖 `shared` 与通过桥接暴露的接口，不直接依赖宿主内部模块；
- `vendor-usage` 与 `providers` 是两条旁路，依赖 `shared` 与渲染层，但不进入用量数据库。

一个需要注意的耦合点是价格匹配同时存在于 SQL 与 `priceFor()` 两处：SQL 只做“精确 + 去日期”，`priceFor()` 做更完整的后缀降级。两者结果可能不完全一致，排查成本偏差时应同时检查这两条路径。

**图表来源**
- [manager.ts:1-55](file://src/agent-host/usage/manager.ts#L1-L55)
- [model.ts:1-183](file://src/agent-host/usage/model.ts#L1-L183)
- [db.ts:1-60](file://src/agent-host/usage/db.ts#L1-L60)
- [usage.ts](file://src/shared/usage.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [manager.ts](file://src/agent-host/providers/manager.ts)

## 性能考量

- **15 分钟预聚合**：页面查询面对的是桶而不是原始行，数据量随天数增长远慢于逐请求行；日、时钟、模型、项目四个维度都从同一批桶派生。
- **worker 隔离**：SQLite 是同步 API，放在 `usage worker` 中执行，避免长查询或大批量写入阻塞宿主事件循环。
- **单飞扫描**：同一时刻只跑一个扫描，避免多个定时器或手动刷新叠加造成重复 I/O；完整扫描会合并请求，按 Agent 扫描会排队。
- **增量游标**：读取器只处理游标之后的内容，并用 `mtime_ns`、`offset`、`tail` 判断文件是否变化；日志轮转或截断时不会从头重复导入。
- **首扫延迟与低频轮询**：启动后 8 秒首扫、之后 10 分钟一次，是在“尽快出数”和“启动不抢 I/O”之间的折中；定时器 `unref` 不影响进程生命周期。
- **写入尽力而为**：回合记录失败只记警告，不阻塞对话；代价是极端情况下会丢失个别回合，需要通过重新扫描或重新导入补齐。
- **项目过滤的额外查询**：按项目筛选时，`summary()` 会先读取全部已存项目再展开匹配；项目极多时这一步是额外成本，但避免了在 SQL 中做复杂的路径归并。
- **导出成本**：导出通常覆盖较大区间，建议限制区间或复用页面已加载的汇总；导出与页面查询并发时会增加 worker 压力。

## 排障指南

### 排障速查表

| 现象 | 可能原因 | 排查与处理 | 相关位置 |
|---|---|---|---|
| Usage 页面完全没有数据 | 关闭了“从本机日志统计”；首次扫描尚未开始；读取器未找到日志；数据库不可用或模式版本过新；只统计 Kettu 记录且没有回合 | 查看状态中的 `fromComputer`、`logs[].found`、`logs[].error`、`unavailable`；等待首扫 8 秒或手动刷新；核对 `logs[].locations` 是否指向真实目录；必要时重新导入该 Agent | `UsageManager.status`、`countsLogs`、`reimport` |
| 某个 Agent 用量为 0，但确实使用过 | 该 Agent 的读取器没有注册或日志路径受环境变量影响；附加账号未映射到主 harness；日志格式变化导致解析不到 token | 检查 `readers/index.ts` 是否包含该读取器；检查该 Agent 的环境与 `locations`；对附加账号确认 `harnessOf` 映射；查看读取器错误 | `readers/index.ts`、`model.ts` 的 `ScanContext` |
| 用量翻倍 | 附加 Antigravity 账号的 `log` 与 `kettu` 同时计入；重复导入同一请求；子代理用量被父会话和子会话各记一次 | 确认 `sources(scope)` 选择的是 `log` 还是 `kettu`；检查 `key` 是否稳定；确认子代理采集器幂等；必要时清除记录后重新导入 | `UsageManager.sources`、`countsLogs`、`antigravity-subagents.ts` |
| 成本为 0 或为空 | 模型不在价格表；桶被标记为报告成本但值为 0；全部 Agent 都未定价时 `cost` 保持 `null` | 查看 `unpricedTokens` 是否大于 0；检查 `prices.json` 是否包含该归一化模型名；核对 `pricesAsOf`；补充价格后重新查询 | `model.ts` 的 `priceFor`、`db.ts` 的 `PRICE_JOIN` 与 `SUMS` |
| 成本与供应商账单有偏差 | 估算价与套餐价不同；缓存写 1 小时分项缺失；推理 token 计入输出；报告成本与估算成本混用；价格表更新导致历史重算 | 区分 `reported` 与估算；核对缓存读/写、推理分项；确认是否使用 API 列表价而非套餐价；记录导出时的 `pricesAsOf`；必要时以日志报告成本为准 | `model.ts` 的 `estimateRowCost`、`db.ts` 的成本汇总 |
| 历史成本在更新价格表后变化 | 未报告成本的桶在查询时按当前价格表计算，历史不冻结 | 这是预期行为；导出时保存 `pricesAsOf`；如需稳定复现，需要引入价格版本绑定 | `db.ts` 的 `reported` 设计、`prices.json` |
| 套餐额度拉取失败 | 本机未登录或登录态过期；本地 CLI 或 stdio 通道不可用；供应商接口变化；供应商不支持；网络异常 | 重新登录对应供应商；检查 `stored-sign-in.ts` 读取到的登录态；查看 `plan-limits` 的错误提示；用服务商页的连通性测试定位；确认该供应商是否在 `readers.ts` 中有适配 | `vendor-usage/readers.ts`、`stored-sign-in.ts`、`stdio-rpc.ts` |
| 服务商连通性测试失败 | 地址或密钥错误；模型配置不合法；网络不可达；配置迁移后字段缺失 | 用 `providers/validate.ts` 的校验提示逐项修正；检查 `migration.ts` 是否完成迁移；查看 `backup.ts` 是否保留了旧配置；重新执行 `probe.ts` | `providers/validate.ts`、`probe.ts`、`migration.ts`、`backup.ts` |
| 数据库不可用 | 文件损坏；文件不是数据库；模式版本高于程序 | 状态为 `recovered` 表示已恢复；状态为 `newer` 时应升级程序而不是降级数据库；必要时关闭再打开用量存储 | `db.ts` 的 `SQLITE_CORRUPT`、`SQLITE_NOTADB` 处理 |

### 用量为 0 的逐层定位

建议按“设置 → 来源 → 读取器 → 数据库”的顺序排查，而不是直接怀疑统计逻辑：

1. **设置层**：确认“从本机日志统计”是否开启。关闭时本机口径只能依赖 `kettu` 记录，没有记录就是 0。
2. **来源层**：确认当前 `scope`。`kettu` 口径只统计工作台自己写入的回合；如果用户主要使用外部 Agent，应切换到本机口径。
3. **读取器层**：看 `status().logs[]` 中该 Agent 的 `found` 是否为 `false`、`error` 是否有值、`locations` 是否指向真实存在的目录。环境变量（如 `CLAUDE_CONFIG_DIR`）会改变路径。
4. **数据库层**：看 `unavailable` 是否为真。`newer` 表示数据库由更高版本程序创建，当前程序不会强行读取；`recovered` 表示已从损坏中恢复，可能需要重新导入。
5. **时间层**：启动后首扫延迟 8 秒，刚启动就打开页面可能还没有数据；等待首扫完成或手动刷新。

### 成本偏差的核对顺序

成本偏差通常不是单一原因，建议按以下顺序核对：

1. **先看 `unpricedTokens`**：如果大于 0，说明部分模型根本没有价格，成本天然偏低。
2. **再看 `reported` 比例**：日志报告成本与价格表估算混合时，两者口径不同；报告值是供应商账单，估算值是 API 列表价。
3. **核对模型归一化**：同一模型可能因日期后缀、推理强度后缀、供应商前缀而落到不同键；检查 `priceFor` 的降级是否命中了预期条目。
4. **核对缓存分项**：1 小时缓存写与普通缓存写价格可能不同；`cacheWrite1h` 被限制在合法区间内，异常数据会被截断。
5. **核对推理 token**：推理 token 按输出价计费；如果日志把它重复计入输出，成本会偏高。
6. **核对时间**：价格表更新后历史估算会变化，确认对比的两个数字是否使用同一 `pricesAsOf`。

### 额度拉取失败的降级策略

额度链路应当“失败可见、但不拖垮用量”：

- 未登录或登录态过期时，读取器应返回明确的未登录状态，而不是把额度显示为 0；fixtures 中的“已登录/未登录”场景就是为此准备的。
- 本地 CLI 或 stdio 通道不可用时，`stdio-rpc.ts` 的失败应被归一为可读错误，页面展示“暂不可用”，而不是无限加载。
- 某供应商没有适配时，`readers.ts` 不应伪造快照；服务商页的连通性测试与余额查询可以独立验证配置是否正确。
- 额度读取失败不影响回合用量：两条链路解耦，用户仍能看到本地 token 与成本。

**章节来源**
- [manager.ts:220-330](file://src/agent-host/usage/manager.ts#L220-L330)
- [manager.ts:430-528](file://src/agent-host/usage/manager.ts#L430-L528)
- [db.ts:420-470](file://src/agent-host/usage/db.ts#L420-L470)
- [model.ts:120-183](file://src/agent-host/usage/model.ts#L120-L183)
- [readers.ts](file://src/agent-host/vendor-usage/readers.ts)
- [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [stdio-rpc.ts](file://src/agent-host/vendor-usage/stdio-rpc.ts)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [validate.ts](file://src/agent-host/providers/validate.ts)
- [migration.ts](file://src/agent-host/providers/migration.ts)
- [backup.ts](file://src/agent-host/providers/backup.ts)

## 结论

本章的核心结论可以归纳为四点：

1. **两类用量必须分开理解**：回合级 token/成本来自本地记录与日志导入，账号额度来自第三方供应商；前者进数据库，后者只做快照展示。
2. **来源选择决定数字**：`computer` 口径优先日志、回退工作台记录；`kettu` 口径只看工作台记录；附加账号复用主读取器。大多数“为 0”或“翻倍”问题都能在来源映射处找到答案。
3. **价格是单版本快照**：未报告成本在查询时按当前价格表重算，历史估算不冻结；报告成本冻结。要审计就必须保存 `pricesAsOf`，要稳定复现则需要价格版本绑定，而当前实现选择了简单性。
4. **失败要降级**：回合写入失败不阻塞对话，日志扫描失败只记录状态，额度读取失败只影响套餐提示；用量主链路始终可用。

## 附录：三张速查表与配套子篇

### 三张速查表

- **数据模型表**（见[核心概念与数据模型](#核心概念与数据模型)）：`UsageRecord`、`TurnUsage`、聚合桶、游标、额度快照、价格条目。
- **通信接口表**（见[通信接口](#通信接口)）：汇总查询、区间总量、会话回合用量、状态与进度、全量/按 Agent 刷新、重新导入、环境刷新、清空、导出、额度快照、连通性测试、余额查询。
- **排障速查表**（见[排障指南](#排障指南)）：用量为 0、用量翻倍、成本为空、成本偏差、历史成本变化、额度拉取失败、连通性失败、数据库不可用。

### 配套子篇

本章是总章，以下两个子篇展开实现细节：

- **《Usage 计量与成本核算》**：深入 `usage/db.ts` 的表结构与升级链、`usage/manager.ts` 的扫描调度与来源选择、`readers/` 的逐 Agent 解析、`prices.json` 与 `update-prices.mjs` 的价格维护、Usage 页面的图表与导出。适合需要修改统计口径、排查成本偏差或新增日志读取器的读者。
- **《模型服务商与账号额度管理》**：深入 `providers/` 的服务商与模型管理、校验、迁移、备份、连通性测试与余额查询，以及 `vendor-usage/` 的逐供应商额度读取、登录态处理与套餐额度展示。适合需要接入新供应商、调整额度提示或修复登录态问题的读者。