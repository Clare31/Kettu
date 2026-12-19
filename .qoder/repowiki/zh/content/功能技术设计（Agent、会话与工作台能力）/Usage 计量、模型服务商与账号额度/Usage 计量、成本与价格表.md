# Usage 计量、成本与价格表

<cite>
**本文引用的文件**
- [src/shared/usage.ts](file://src/shared/usage.ts)
- [src/shared/turn-usage.ts](file://src/shared/turn-usage.ts)
- [src/agent-host/usage/model.ts](file://src/agent-host/usage/model.ts)
- [src/agent-host/usage/manager.ts](file://src/agent-host/usage/manager.ts)
- [src/agent-host/usage/db.ts](file://src/agent-host/usage/db.ts)
- [src/agent-host/usage/store.ts](file://src/agent-host/usage/store.ts)
- [src/agent-host/usage/worker.ts](file://src/agent-host/usage/worker.ts)
- [src/agent-host/usage/service.ts](file://src/agent-host/usage/service.ts)
- [src/agent-host/usage/protocol.ts](file://src/agent-host/usage/protocol.ts)
- [src/agent-host/usage/rows.ts](file://src/agent-host/usage/rows.ts)
- [src/agent-host/usage/record.ts](file://src/agent-host/usage/record.ts)
- [src/agent-host/usage/lines.ts](file://src/agent-host/usage/lines.ts)
- [src/agent-host/usage/prices.json](file://src/agent-host/usage/prices.json)
- [src/agent-host/usage/readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [src/agent-host/usage/readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [src/agent-host/usage/readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [src/agent-host/usage/readers/opencode.ts](file://src/agent-host/usage/readers/opencode.ts)
- [src/agent-host/usage/readers/pi.ts](file://src/agent-host/usage/readers/pi.ts)
- [src/agent-host/usage/readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [src/agent-host/usage/readers/grok.ts](file://src/agent-host/usage/readers/grok.ts)
- [src/agent-host/usage/antigravity-subagents.ts](file://src/agent-host/usage/antigravity-subagents.ts)
- [src/agent-host/usage/db.test.ts](file://src/agent-host/usage/db.test.ts)
- [src/renderer/src/features/usage/breakdown.tsx](file://src/renderer/src/features/usage/breakdown.tsx)
- [src/renderer/src/features/usage/chart.tsx](file://src/renderer/src/features/usage/chart.tsx)
- [src/renderer/src/features/usage/plot.ts](file://src/renderer/src/features/usage/plot.ts)
- [src/renderer/src/features/usage/series.ts](file://src/renderer/src/features/usage/series.ts)
- [src/renderer/src/features/usage/merge.ts](file://src/renderer/src/features/usage/merge.ts)
- [src/renderer/src/features/usage/model.ts](file://src/renderer/src/features/usage/model.ts)
- [src/renderer/src/features/usage/figures.tsx](file://src/renderer/src/features/usage/figures.tsx)
- [src/renderer/src/features/usage/activity.tsx](file://src/renderer/src/features/usage/activity.tsx)
- [src/renderer/src/features/usage/time-of-day.tsx](file://src/renderer/src/features/usage/time-of-day.tsx)
- [src/renderer/src/features/usage/count.tsx](file://src/renderer/src/features/usage/count.tsx)
- [src/renderer/src/features/usage/text.ts](file://src/renderer/src/features/usage/text.ts)
- [src/renderer/src/features/usage/trend.tsx](file://src/renderer/src/features/usage/trend.tsx)
- [src/renderer/src/features/usage/export.ts](file://src/renderer/src/features/usage/export.ts)
- [src/renderer/src/features/usage/plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [src/renderer/src/features/usage/plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [src/renderer/src/features/usage/spend-reset.tsx](file://src/renderer/src/features/usage/spend-reset.tsx)
- [tools/usage/update-prices.mjs](file://tools/usage/update-prices.mjs)
- [tools/usage/package.json](file://tools/usage/package.json)
- [src/shared/locales/zh-CN/usage.json](file://src/shared/locales/zh-CN/usage.json)
- [src/shared/locales/en/usage.json](file://src/shared/locales/en/usage.json)
</cite>

## 目录

1. [引言](#引言)
2. [概念分层：三类数字](#概念分层三类数字)
3. [采集与落库流程](#采集与落库流程)
4. [数据模型](#数据模型)
5. [价格表与成本计算](#价格表与成本计算)
6. [查询与界面](#查询与界面)
7. [数据保留、性能与边界](#数据保留性能与边界)
8. [排障清单](#排障清单)
9. [契约、实现与验证汇总](#契约实现与验证汇总)
10. [结论](#结论)

## 引言

本专篇说明 Kettu 中「Usage（用量）」这一条完整链路：Agent 在日志里写下 token 计数，宿主把它变成一行数据库记录，数据库再按价格表换算出金额，最后渲染成会话内徽标、Usage 页面上的图表和统计数字。

需要先明确一个前提：Kettu 的用量数据全部来自**本机**——要么是本机 Agent 日志（Claude Code、Codex、OpenCode、Pi、Antigravity、Grok 等），要么是 Kettu 自己在每回合结束时写入的本地记录。用量数据库是位于用户数据目录下的 SQLite 文件（本机文件，不涉及任何远端服务）。相应地，本文涉及的成本数字都是**按公开 API 价目表估算**的参考值，订阅套餐下并不等于实际账单，更不构成任何投资建议。

本文按「概念分层 → 采集落库 → 数据模型 → 价格与成本 → 查询与界面 → 保留与性能 → 排障」的顺序展开，每一层都给出对应的源码位置，便于读者在需要时逐层对照。

## 概念分层：三类数字

初学者最容易混淆的地方在于：Kettu 界面上出现的「token 数」和「金额」其实来自三个完全不同的层次，它们的口径、时效和可信度都不一样。

### 第一层：单回合 token 用量（TurnUsage）

这是最细的一层。每个回合结束时，Agent 通过 ACP 协议上报本回合的 token 计数，Kettu 把这些计数整理成 `TurnUsage`，并写入该回合的 `turn_end` 条目。

`TurnUsage` 由 `models` 数组组成，数组里每个元素是一条 `TurnModelUsage`，对应本回合用过的一个模型。因此「一个回合用了两个模型」会产生两条模型级记录，而不是把两个模型混成一条。字段语义如下：

| 字段 | 含义 |
| --- | --- |
| `model` | 规范化后的模型标识（如 `claude-sonnet-4-6`），未知时为空字符串 |
| `input` | 未命中缓存的输入 token（既非缓存读，也非缓存写） |
| `output` | 输出 token；只有那些把推理单独上报的 harness，才把 `reasoning` 排除在外 |
| `reasoning` | 与输出分开上报的推理 token；已包含在输出里时省略或为 0 |
| `cacheRead` | 从提示词缓存读到的输入 token |
| `cacheWrite` | 写入提示词缓存的输入 token |
| `costUsd` | 按 API 价格计算的该模型美元成本；模型无已知价格时为 `null` |

回合级字段则包括：`costUsd`（本回合已定价模型的金额合计，全部模型都没价格时为 `null`）、`partialCost`（部分模型有价格、部分没有时置为 `true`）、`subscription`（是否跑在订阅账号上，决定金额只是估算）、`pricesAsOf`（所用价目表日期）。

汇总口径由两个函数固定下来。「总量」口径是 `input + output + reasoning + cacheRead + cacheWrite`；「总输入」口径是 `input + cacheRead + cacheWrite`；缓存命中率是 `cacheRead / 总输入`。`src/shared/usage.ts` 里的 `partsTotal` 与 `src/shared/turn-usage.ts` 里的 `summarizeTurnUsage`、`turnModelTotalTokens`、`turnModelCacheHitRate` 共同保证会话内徽标、回合详情页与 Usage 页面使用同一套公式。

**Section sources**
- [src/shared/turn-usage.ts:8-50](file://src/shared/turn-usage.ts#L8-L50)
- [src/shared/turn-usage.ts:97-150](file://src/shared/turn-usage.ts#L97-L150)
- [src/shared/usage.ts:120-140](file://src/shared/usage.ts#L120-L140)
- [src/agent-host/usage/model.ts:78-90](file://src/agent-host/usage/model.ts#L78-L90)

### 第二层：本机日志扫描得到的用量（UsageManager → UsageRow）

第二层是「把本机日志读进数据库」。`UsageManager` 定期扫描各个 Agent 的本地日志或本地数据库，交给对应的 reader 解析，reader 产出 `UsageRow`，由 SQLite 落库。这一层的粒度比 `TurnUsage` 粗：一般是「日志里的一条消息 / 一次请求 / 一次 API 调用」一行，同一回合可能对应多行。

这一层还引入了一个重要概念——**来源（source）**。`UsageRow.source` 只有两个取值：

- `kettu`：Kettu 自己在回合结束时写入的记录（即第一层数据落到第二层数据库里的形态）。
- `log`：从本机 Agent 日志扫描导入的数据。

同一个 Agent 可能同时存在两种来源。`UsageManager.sources(scope)` 负责为每个 Agent 选择「本次展示以哪一层为准」，规则是：只有在 `computer` 范围下、且「从 Computer 读取」开关打开、且该 Agent 的日志确实被找到时，才用 `log`；否则用 `kettu`。这样就避免了「同一份消耗既算日志导入、又算 Kettu 记录」的双重计数。

**Section sources**
- [src/agent-host/usage/model.ts:10-50](file://src/agent-host/usage/model.ts#L10-L50)
- [src/agent-host/usage/manager.ts:352-395](file://src/agent-host/usage/manager.ts#L352-L395)
- [src/agent-host/usage/manager.ts:425-470](file://src/agent-host/usage/manager.ts#L425-L470)

### 第三层：按价格表换算出的成本

第三层是金额。成本计算有两条路径：

1. **日志自带金额**：某些 Agent 的日志里记录了确认过的美元成本，reader 把它写进 `UsageRow.cost`。这种情况直接采用，不再估算。
2. **按价目表换算**：没有自带金额时，用规范化后的模型名在 `PRICES.models` 中查价，按输入、输出、缓存读、缓存写的单价加权求和（见「价格表与成本计算」一节）。

两层金额在数据库层面用 `buckets.reported` 区分：`reported = 1` 表示这一桶是日志自带金额，`reported = 0` 表示这一桶需要按价目表换算。`estimateRowCost` 是单行计算入口，`buildTurnUsage` 是回合级聚合入口。

无论哪条路径，**模型没有价格时一律返回 `null`，绝不伪造 `$0.00`**。这一点在 `estimateRowCost`、`buildTurnUsage` 以及数据库聚合 SQL 三处被反复强调。

**Section sources**
- [src/agent-host/usage/model.ts:129-183](file://src/agent-host/usage/model.ts#L129-L183)
- [src/agent-host/usage/record.ts:140-184](file://src/agent-host/usage/record.ts#L140-L184)
- [src/agent-host/usage/db.ts:583-620](file://src/agent-host/usage/db.ts#L583-L620)

### 三个界面分别读哪一层

| 界面 | 读的数据层 | 说明 |
| --- | --- | --- |
| 会话内用量徽标 | 第一层 `TurnUsage`（经 `sessionTurnUsage` 从数据库按 `turnEntryId` 取回） | 按会话、按回合精确展示；数据库不可用时返回空映射，徽标不显示 |
| Usage 页面 | 第二层 `UsageRow` 聚合后的 `buckets` + 第三层价格换算 | 支持时间范围、项目、Agent、模型筛选；有 `computer` 与 `kettu` 两个范围 |
| 套餐额度（plan limits） | 与本地 token 成本**无关**的另一套数据 | 由 `plan-limits.tsx`、`plan-cards.ts` 呈现，来自账号侧的额度信息，不可与本地 token 成本混为一谈 |

会话内徽标走的是 `UsageManager.sessionTurnUsage(sessionId, turnEntryIds)`，它直接下推到数据库，用 `turnEntryId` 构造主键前缀范围查询。Usage 页面走的是 `store.summary(...)` 与 `store.total(...)`。套餐额度是从账号状态推导出来的另一件事，`src/renderer/src/features/usage/plan-limits.tsx` 和 `plan-cards.ts` 只负责把它渲染成卡片，不参与 token 成本计算。

**Section sources**
- [src/agent-host/usage/manager.ts:177-207](file://src/agent-host/usage/manager.ts#L177-L207)
- [src/agent-host/usage/manager.ts:470-520](file://src/agent-host/usage/manager.ts#L470-L520)
- [src/agent-host/usage/db.ts:640-660](file://src/agent-host/usage/db.ts#L640-L660)

## 采集与落库流程

这一节回答「一行用量数据是怎么从日志进入数据库的」。

### 启动时序与定时器

`UsageManager` 在构造时接收依赖：`store`（数据库的 Promise 封装）、`readers`（各 Agent 的日志 reader）、`fromComputer`（是否从 Computer 读日志的开关）、`platform`、`home`、`env(agentId)`（按 Agent 解析其环境变量）、`isScratch(path)`、`worktreeProject(path)`、`log`、`changed()`、`status()`，以及可注入的 `now` 与 `timings`。

默认时序由 `TIMINGS` 决定：`firstScanMs = 8000`（启动后等 8 秒，让启动过程安顿下来再做首扫），`intervalMs = 10 * 60_000`（此后每 10 分钟轮询一次）。测试可通过 `timings` 覆盖。

`start()` 的行为顺序：

1. `store` 为空时直接标记 `unavailable = true` 并返回。
2. 等待 `store.ready`，把 `unusable(status)`（即 `unavailable` 或 `newer`）写入 `this.unavailable`，然后刷新统计。
3. 读取各 reader 的环境变量，然后 `publish()` 一次状态。
4. 注册 `firstScanMs` 后的首扫定时器。
5. 注册 `intervalMs` 的轮询定时器，并调用 `unref()` 使其不阻止进程退出。

**Section sources**
- [src/agent-host/usage/manager.ts:30-46](file://src/agent-host/usage/manager.ts#L30-L46)
- [src/agent-host/usage/manager.ts:103-130](file://src/agent-host/usage/manager.ts#L103-L130)

### scan 的串行化、取消与合并

`scan(agents?)` 是采集的核心调度器。它有几个关键约束：

- **前置条件**：没有 `store`、`fromComputer` 为假、已 `stopped`、或数据库不可用时，直接返回当前 `scanning` 或 `null`，不会启动新扫描。
- **合并**：若已有扫描在跑，且本次是「全量扫描」（未指定 agents）且未被取消标记，则直接复用正在跑的 Promise，不排队。
- **串行**：本次扫描会接在上一次扫描之后（`(this.scanning ?? Promise.resolve(null)).then(...)`），因此任意时刻至多一个扫描在读写数据库。
- **二次检查**：排队期间开关可能被关闭，所以真正执行前会重新检查 `fromComputer` 与 `stopped`。
- **取消**：`stop()` 或 `setFromComputer(false)` 会设置 `scanCancelled = true` 并调用 `store.cancel()`；worker 侧收到 `cancel` 后 abort 当前扫描的 `AbortController`。
- **错误**：扫描失败会被 `log('warn', ...)` 记录，并把 `Error` 作为 Promise 的结果返回（`sync()` 会把它重新抛出），而不是让 Promise 拒绝。

扫描完成后会依次调用 `applyResults(outcome.results)`（更新每个 Agent 的 `found / syncedAt / error`）与 `refreshStats()`（重读 `SourceStats`）。

**Section sources**
- [src/agent-host/usage/manager.ts:236-285](file://src/agent-host/usage/manager.ts#L236-L285)
- [src/agent-host/usage/manager.ts:130-160](file://src/agent-host/usage/manager.ts#L130-L160)

### ScanProgress 进度上报

扫描进度用 `ScanProgress` 表示，字段为 `files`（计划读取的文件总数）、`bytes`（计划读取的总字节数）、`doneFiles`（已完成文件数）、`doneBytes`（已完成字节数）。

上报路径是：reader 调用 `context.plan(files, bytes)` 声明规模、调用 `context.done(bytes)` 报告完成；`service.ts` 里的 `progressed` 以 `NOTICE_MS = 200` 毫秒节流后，通过 `{ type: 'progress', progress }` 发给宿主；扫描结束时 `progress` 置空并强制 flush 一次。宿主侧 `progressed(progress)` 保存进度并 `publish()`，`UsageStatus.scanning` 即来源于此。

**Section sources**
- [src/shared/usage.ts:100-110](file://src/shared/usage.ts#L100-L110)
- [src/agent-host/usage/service.ts:10-30](file://src/agent-host/usage/service.ts#L10-L30)
- [src/agent-host/usage/service.ts:55-110](file://src/agent-host/usage/service.ts#L55-L110)
- [src/agent-host/usage/manager.ts:330-335](file://src/agent-host/usage/manager.ts#L330-L335)

```mermaid
sequenceDiagram
    participant UI as "Usage 页面"
    participant Mgr as "UsageManager（宿主）"
    participant Store as "UsageStore"
    participant W as "usage worker"
    participant Svc as "startUsageService"
    participant DB as "UsageDb（node:sqlite）"
    participant R as "LogReader"

    Mgr->>Mgr: "start() 注册首扫 8s 与 10min 轮询"
    Mgr->>Store: "scan({agents, envs, home, platform})"
    Store->>W: "postMessage({op:'scan', ...})"
    W->>Svc: "handle(request)"
    Svc->>Svc: "queue = queue.then(run)"
    Svc->>DB: "cursor(id) 读取每个文件的游标"
    Svc->>R: "scan(context)"
    R->>Svc: "plan(files, bytes)"
    Svc-->>Store: "progress 通知（200ms 节流）"
    Store-->>Mgr: "onProgress → progressed()"
    R->>Svc: "commit(rows, cursor)"
    Svc->>DB: "write(rows, cursor) 单事务"
    Svc-->>Store: "changed 通知（1000ms 节流）"
    Store-->>Mgr: "onChanged → rowsChanged()"
    R->>Svc: "done(bytes)"
    R-->>Svc: "返回 found"
    Svc-->>Store: "result: {results, cancelled}"
    Store-->>Mgr: "resolve ScanOutcome"
    Mgr->>Mgr: "applyResults + refreshStats + publish"
    Mgr-->>UI: "UsageStatus / UsageSummary"
```

**Diagram sources**
- [src/agent-host/usage/manager.ts:190-300](file://src/agent-host/usage/manager.ts#L190-L300)
- [src/agent-host/usage/store.ts:95-145](file://src/agent-host/usage/store.ts#L95-L145)
- [src/agent-host/usage/service.ts:55-125](file://src/agent-host/usage/service.ts#L55-L125)
- [src/agent-host/usage/protocol.ts:10-55](file://src/agent-host/usage/protocol.ts#L10-L55)

### 独立线程中的同步 SQLite 事务

`node:sqlite` 的 API 是同步的，在主线程执行会阻塞事件循环。因此数据库操作全部放进一个 `worker_threads` 工作线程：

- `worker.ts` 是入口，从 `workerData.file` 取数据库路径，用 `LOG_READERS` 启动 `startUsageService`，并把返回的处理函数挂到 `port.on('message')`。
- `service.ts` 负责请求分发。`scan` 与 `removeLogs` 走 `queue` 串行执行，其余查询（`summary`、`totals`、`stats`、`projects`、`sessionTurnUsage`）同步执行并立即回包，因此**扫描进行中仍能响应查询**。
- 每次 `commit(rows, cursor)` 都调用 `store.write(rows, cursor)`，把「新增行」与「更新游标」放在同一个事务里，保证「行写入了但游标没推进」或反之的情况不会出现。
- 写入后若行数大于 0，触发 `changed`（1000ms 节流），宿主据此刷新页面。

**Section sources**
- [src/agent-host/usage/worker.ts:1-14](file://src/agent-host/usage/worker.ts#L1-L14)
- [src/agent-host/usage/service.ts:55-125](file://src/agent-host/usage/service.ts#L55-L125)
- [src/agent-host/usage/service.ts:126-213](file://src/agent-host/usage/service.ts#L126-L213)

### 宿主侧的 Promise 封装与重启策略

`UsageStore` 把 worker 的消息协议包装成 Promise API，并承担健壮性职责：

- `ready` 在收到 `{ type: 'ready', status }` 时 settle，暴露数据库打开状态。
- `request()` 为每个请求分配自增 `id`，存入 `pending` 映射；`result` / `error` 回包按 `id` 兑现。
- 若 worker 自行退出（非关闭流程），先以 Reason 拒绝所有 pending，再清空进度；只要重启次数少于 `RESTARTS = 2`，就重新拉起 worker（游标已提交，下一次扫描从断点继续）；超过则记录错误、标记 `unavailable` 并通知宿主。
- `close()` 会先发 `{ op: 'close' }`（让 worker 折叠 WAL、关闭数据库），超过 `closeTimeoutMs`（默认 2000ms）就放弃等待并直接 `terminate()`。
- 若错误信息命中磁盘写满的判定（`isDiskFullText`），会通过 `notifyStorageWrite` 上报告警。

**Section sources**
- [src/agent-host/usage/store.ts:40-145](file://src/agent-host/usage/store.ts#L40-L145)
- [src/agent-host/usage/store.ts:146-200](file://src/agent-host/usage/store.ts#L146-L200)
- [src/agent-host/usage/store.ts:218-248](file://src/agent-host/usage/store.ts#L218-L248)

### 协议一览

worker 消息协议定义在 `protocol.ts`，分为「请求 → 回包」两类。

| 请求 op | 载荷 | 回包 |
| --- | --- | --- |
| `write` | `rows: UsageRow[]` | `result`: 写入行数 |
| `summary` | `dayStarts`、`from`、`to`、`sources`、`clock?`、`filter?` | `result`: `DbSummary` |
| `projects` | 无 | `result`: 去重后的项目路径数组 |
| `totals` | `from`、`to`、`sources` | `result`: 按 Agent 的 token 分项 |
| `sessionTurnUsage` | `sessionId`、`turnEntryIds?` | `result`: `Record<turnEntryId, TurnUsage>` |
| `stats` | 无 | `result`: `SourceStats[]` |
| `scan` | `agents`、`envs`、`home`、`platform` | `result`: `ScanOutcome` |
| `cancel` | 无 | `result: null`，并 abort 当前扫描 |
| `removeLogs` | `agentId` | `result: null`，排队在扫描之后 |
| `clearRecord` | 无 | `result: null` |
| `close` | 无 | `result: null` |

回包类型为 `ready`、`log`、`progress`、`changed`、`result`、`error` 六种。`progress` 与 `changed` 是「广播型」的，不携带 `id`；`result` 与 `error` 携带 `id` 用于兑现对应 Promise。

**Section sources**
- [src/agent-host/usage/protocol.ts:10-55](file://src/agent-host/usage/protocol.ts#L10-L55)

### reader 的输入来源与去重键

每个 reader 实现 `LogReader` 接口：`agentId`、`locations(env, home)`（给设置页展示的路径）、`scan(context)`（返回是否找到日志）。`readers/index.ts` 汇总为 `LOG_READERS`。按目录结构，当前保留的 reader 有 claude、codex、opencode、pi、antigravity、grok 六个。

所有 reader 共享同一套「增量读取」基础设施（`lines.ts`）：

- `openLog(path)` 用 `stat({ bigint: true })` 取 `size` 与 `mtimeNs`；`.zst` 文件走 `zstdSource`，边解压边读，并限制膨胀上限 `MAX_INFLATED = 2^30`。
- `unchanged(cursor, size, mtimeNs)` 判断文件是否完全没变（仅比较 mtime 会漏掉同一时间片内的追加，所以还要比 size）。
- `resumeOffset(source, cursor)` 决定从哪里续读：默认用游标的 `offset`；若 `offset` 超过文件长度，或 `offset` 前 `TAIL_BYTES = 4096` 字节的 SHA-1 前 32 位与游标里的 `tail` 不一致，说明文件被重写，则从 0 重读。
- `eachLine(source, start, line, { contains, signal })` 逐行回调，只处理以换行结束的完整行；末尾没有换行的半行留到下次扫描。`contains` 用于跳过明显无关的行（不解码、不回调）。`signal` 支持中途取消。

去重键统一由 `UsageRow.key` 承担，`usage` 表以 `key` 为主键，因此「同一条请求重复导入」是幂等的。`keepsNewer(stored, next)` 进一步定义了同键冲突时如何取舍：优先保留输出 token 更多的版本（半行被补全），其次保留总 token 更多的版本，再次在被存版本模型未解析而新版本已解析时替换，最后在被存版本无自带金额而新版本有时替换。

结合各 reader 的实现约定，去重键的构成大致如下（`key` 前缀用于区分来源）：

| reader | 输入来源（按 `locations` 约定） | 去重键要点 |
| --- | --- | --- |
| `claude` | Claude Code 的配置目录（受 `CLAUDE_CONFIG_DIR` 等环境变量影响）下的会话 JSONL | 以消息 id 为主，配合会话路径；同一消息被补全时由 `keepsNewer` 决定替换 |
| `codex` | Codex 的 rollout 日志（可能被移动，故游标 `id` 用「能随文件移动而存活的名字」而非绝对路径） | 消息 id + 时间戳；`FileCursor.state` 保存 Codex 自己的累计状态 |
| `opencode` | OpenCode 的本地存储 | 请求/消息 id + 时间戳；该 Agent 的 `output` 不含推理，故 `REASONING_APART` 包含 `opencode` |
| `pi` | Pi 的本地日志 | 消息 id + 会话路径；输入历史上含缓存，故 v2 升级对 `pi` 做了 input 扣减 |
| `antigravity` | Antigravity 的会话数据库 | 步骤 + `gen_metadata` 匹配；占位模型需解析，否则触发 v5 升级重扫 |
| `grok` | Grok 的本地日志 | 消息 id + 时间戳 + 会话路径 |

每个 reader 的游标都记录在 `cursors` 表中（`id`、`agent_id`、`size`、`mtime_ns`、`offset`、`tail`、`state`、`seen_at`），因此「读到哪了」在重启后依然有效。

**Section sources**
- [src/agent-host/usage/model.ts:52-77](file://src/agent-host/usage/model.ts#L52-L77)
- [src/agent-host/usage/lines.ts:1-218](file://src/agent-host/usage/lines.ts#L1-L218)
- [src/agent-host/usage/rows.ts:1-21](file://src/agent-host/usage/rows.ts#L1-L21)
- [src/agent-host/usage/readers/index.ts](file://src/agent-host/usage/readers/index.ts)
- [src/agent-host/usage/readers/claude.ts](file://src/agent-host/usage/readers/claude.ts)
- [src/agent-host/usage/readers/codex.ts](file://src/agent-host/usage/readers/codex.ts)
- [src/agent-host/usage/readers/opencode.ts](file://src/agent-host/usage/readers/opencode.ts)
- [src/agent-host/usage/readers/pi.ts](file://src/agent-host/usage/readers/pi.ts)
- [src/agent-host/usage/readers/antigravity.ts](file://src/agent-host/usage/readers/antigravity.ts)
- [src/agent-host/usage/readers/grok.ts](file://src/agent-host/usage/readers/grok.ts)

```mermaid
flowchart TD
    Start(["openLog 取 size 与 mtimeNs"]) --> Same{"unchanged？"}
    Same -->|"是"| Skip(["跳过该文件"])
    Same -->|"否"| Resume["resumeOffset 校验 tail 哈希"]
    Resume --> TailOk{"tail 匹配？"}
    TailOk -->|"否"| FromZero["从 0 重读"]
    TailOk -->|"是"| FromCursor["从游标 offset 续读"]
    FromZero --> Loop["eachLine 逐完整行回调"]
    FromCursor --> Loop
    Loop --> Parse["reader 解析为 UsageRow"]
    Parse --> Key["按 key 去重；冲突走 keepsNewer"]
    Key --> Commit["commit(rows, cursor)：同一事务"]
    Commit --> Bucket["buckets 累加（UPSERT）"]
    Bucket --> Done(["done(bytes) 上报进度"])
```

**Diagram sources**
- [src/agent-host/usage/lines.ts:120-218](file://src/agent-host/usage/lines.ts#L120-L218)
- [src/agent-host/usage/rows.ts:1-21](file://src/agent-host/usage/rows.ts#L1-L21)
- [src/agent-host/usage/model.ts:52-77](file://src/agent-host/usage/model.ts#L52-L77)

### antigravity-subagents：把子代理用量并入

Antigravity 的子代理（含嵌套子代理）会产生独立的落盘用量。这些用量不属于主 reader 的日志行，因此由 `AntigravitySubagentUsageCollector` 单独采集，并以 `source = 'kettu'` 幂等写入，避免与日志导入重复。

它的接口是 `recordAntigravitySubagents(target)`，返回「按小写 `acpSessionId` 索引的精确累计 `TokenTotals`」。宿主侧做了三重保护：数据库不存在、`unavailable`、或已 `stopped` 时直接返回空对象；采集抛错时只记 `warn` 日志并返回空对象，不中断回合。`setFromComputer(false)` 与 `stop()` 会调用采集器的 `stop()`，`clearRecord()` 会调用 `clear()`。

这种设计意图很明确：子代理消耗是「Kettu 自己观测到的」，不是「日志里读到的」，所以归入 `kettu` 来源；同时用幂等写入与主 reader 的 `log` 来源隔离开。

**Section sources**
- [src/agent-host/usage/manager.ts:70-100](file://src/agent-host/usage/manager.ts#L70-L100)
- [src/agent-host/usage/manager.ts:162-200](file://src/agent-host/usage/manager.ts#L162-L200)
- [src/agent-host/usage/antigravity-subagents.ts](file://src/agent-host/usage/antigravity-subagents.ts)

## 数据模型

### UsageRow

`UsageRow` 是「一条用量」的最小单元，也是 `usage` 表的行结构。

| 字段 | 类型 | 可空 | 含义 |
| --- | --- | --- | --- |
| `key` | `string` | 否 | 跨来源唯一；重复导入同一请求不会改变任何数据 |
| `source` | `'kettu' \| 'log'` | 否 | 来源 |
| `agentId` | `AgentId` | 否 | 所属 Agent（可含 `~` 后缀的附加账号） |
| `sessionId` | `string \| null` | 是 | Agent 自己的会话 id |
| `project` | `string \| null` | 是 | 工作目录，未知时为 `null` |
| `model` | `string` | 否 | 经 `normalizeModel` 规范化；未知时为 `''` |
| `at` | `number` | 否 | 毫秒时间戳：请求时间或回合结束时间 |
| `input` | `number` | 否 | 不含缓存部分的输入 token |
| `output` | `number` | 否 | 输出 token |
| `reasoning` | `number \| null` | 是 | 仅当 Agent 把推理与输出分开上报时才有值 |
| `cacheRead` | `number` | 否 | 缓存读 token |
| `cacheWrite` | `number` | 否 | 缓存写总量（其中 1 小时部分也计入 `cacheWrite1h`） |
| `cacheWrite1h` | `number` | 否 | 1 小时缓存写的部分 |
| `turn` | `number` | 否 | Kettu 的每个回合只有一行置 1，其余为 0 |
| `cost` | `number \| null \| undefined` | 是 | 日志自带的确认美元成本；为空则按 `PRICES` 估算 |

**Section sources**
- [src/agent-host/usage/model.ts:10-44](file://src/agent-host/usage/model.ts#L10-L44)

### FileCursor

| 字段 | 类型 | 可空 | 含义 |
| --- | --- | --- | --- |
| `id` | `string` | 否 | 文件路径，或能随文件移动而存活的名字（Codex rollout） |
| `agentId` | `AgentId` | 否 | 所属 Agent |
| `size` | `number` | 否 | 上次读到的文件大小 |
| `mtimeNs` | `bigint` | 否 | 上次读到的纳秒级修改时间（超过 2^53，故用 BigInt） |
| `offset` | `number` | 否 | 已读完整行的字节偏移 |
| `tail` | `number \| null` | 是 | `offset` 前 4KB 的哈希低 32 位；offset 为 0 时为 `null` |
| `state` | `string \| null` | 是 | reader 私有状态（如 Codex 的运行累计值） |

**Section sources**
- [src/agent-host/usage/model.ts:45-58](file://src/agent-host/usage/model.ts#L45-L58)

### UsageTotal、ProjectUsage 与 UsageSummary

`UsageFigures` 是「token 数字旁边的一组金额与计数」，包含 `requests`（求和的请求行数）、`turns`（Kettu 的回合数，导入日志为 0）、`cost`（有价模型的美元合计，全部无价时为 `null`）、`unpricedTokens`（无价模型的 token 数，不计入任何成本）、`cacheSaved`（缓存读省下的金额：缓存读 token ×（输入价 − 缓存读价））。

`TokenParts` 在 `UsageFigures` 基础上加 `input / output / reasoning / cacheRead / cacheWrite`。

| 类型 | 组成 | 说明 |
| --- | --- | --- |
| `UsageTotal` | `UsageFigures` + `total` + `byAgent` | `total` 是所有行 `partsTotal` 之和；`byAgent` 按 Agent 拆分 token |
| `ProjectUsage` | `TokenParts` + `agentId` + `project` + `scratch` | `project` 可为 `null`（Agent 未记录工作目录）；`scratch` 表示属于「无项目」文件夹 |
| `UsageSummary` | `days`、`clock`、`models`、`projects`、`sources`、`first`、`agents`、`pricesAsOf` | 页面主数据；`first` 是有用量记录的最早四分之一小时，无记录为 `null`；`agents` 是任一口径下有量的 Agent 列表，保证两个范围下 Agent 筛选器一致 |

`DayUsage`、`HourUsage`、`ModelUsage` 都是在 `TokenParts` 上追加少量定位字段（`day` / `hour` / `model`）。`ClockRequest` 描述「按小时分桶」的时间范围与页面所在时区列表（`ClockZone.from` 与 `offset`，offset 为东经分钟数且必为 15 的倍数）。

**Section sources**
- [src/shared/usage.ts:17-70](file://src/shared/usage.ts#L17-L70)
- [src/shared/usage.ts:70-100](file://src/shared/usage.ts#L70-L100)

### SourceStats、UsageDbStatus、ScanProgress、UsageStatus

| 类型 | 字段 | 含义 |
| --- | --- | --- |
| `SourceStats` | `agentId`、`source`、`rows`、`first`、`last` | 某 Agent 在某来源下的行数与本机记录的首末四分之一小时 |
| `UsageDbStatus` | `'ok' \| 'created' \| 'recovered' \| 'newer' \| 'unavailable'` | 数据库打开结果 |
| `ScanProgress` | `files`、`bytes`、`doneFiles`、`doneBytes` | 扫描进度 |
| `UsageStatus` | `fromComputer`、`scanning`、`recordSince`、`logs`、`unavailable` | 设置页与页面顶部所需的状态 |
| `UsageLogStatus` | `agentId`、`locations`、`found`、`rows`、`first`、`last`、`syncedAt`、`error` | 单个 Agent 日志的状态 |

`UsageDbStatus` 的五个取值含义：`ok` 正常打开；`created` 本次新建；`recovered` 原文件损坏被移走后重建；`newer` 文件 schema 版本高于当前 App 能理解的版本；`unavailable` 打不开或 worker 反复失败。

**Section sources**
- [src/agent-host/usage/db.ts:495-520](file://src/agent-host/usage/db.ts#L495-L520)
- [src/shared/usage.ts:100-140](file://src/shared/usage.ts#L100-L140)

### usage.db 的表与索引

当前 `SCHEMA_VERSION = 8`。主要表有三张，全部是 `STRICT` 且 `WITHOUT ROWID`：

1. **`usage`** —— 明细行，主键 `key`；列与 `UsageRow` 一一对应（`cache_write_1h` 对应 `cacheWrite1h`）。二级索引 `usage_by_agent (source, agent_id)`。
2. **`buckets`** —— 预聚合桶，主键 `(quarter, source, agent_id, model, project, reported)`。`quarter` 是 15 分钟粒度（`QUARTER_MS = 900_000`，一天 96 个桶）。列包括 `rows`、`input`、`output`、`reasoning`、`cache_read`、`cache_write`、`cache_write_1h`、`turns`、`cost`，以及 `reported` 标志。桶的写入使用 `ON CONFLICT ... DO UPDATE` 累加。
3. **`cursors`** —— 文件游标，主键 `id`；索引 `cursors_by_agent (agent_id)`。

另外，连接打开时会建一个**临时表** `temp.prices`，把 `PRICES.models` 全部灌进去，供聚合 SQL 做 `LEFT JOIN`。这个临时表随连接生灭，不落盘。

窗口期间还使用 `json_each(?)` 把筛选用的项目数组展开成行，因此筛选 SQL 需要 SQLite 的 JSON1 支持（`node:sqlite` 内置）。

**Section sources**
- [src/agent-host/usage/db.ts:22-70](file://src/agent-host/usage/db.ts#L22-L70)
- [src/agent-host/usage/db.ts:470-495](file://src/agent-host/usage/db.ts#L470-L495)

```mermaid
erDiagram
    USAGE {
        text key PK
        text source
        text agent_id
        text session_id
        text project
        text model
        integer at
        integer input
        integer output
        integer reasoning
        integer cache_read
        integer cache_write
        integer cache_write_1h
        integer turn
        real cost
    }
    BUCKETS {
        integer quarter PK
        text source PK
        text agent_id PK
        text model PK
        text project PK
        integer reported PK
        integer rows
        integer input
        integer output
        integer reasoning
        integer cache_read
        integer cache_write
        integer cache_write_1h
        integer turns
        real cost
    }
    CURSORS {
        text id PK
        text agent_id
        integer size
        integer mtime_ns
        integer offset
        integer tail
        text state
        integer seen_at
    }
    USAGE ||--o{ BUCKETS : "按四分之一小时聚合"
    CURSORS ||--o{ USAGE : "决定续读位置"
```

**Diagram sources**
- [src/agent-host/usage/db.ts:26-70](file://src/agent-host/usage/db.ts#L26-L70)

### schema 不可用（unavailable / newer）时的降级行为

`UsageManager` 用 `unusable(status) => status === 'unavailable' || status === 'newer'` 把这两种状态统一视为「本次运行不可用」，降级路径如下：

- `summary()` 直接返回空摘要（`days`、`clock`、`models`、`projects` 皆为空数组，`first` 仍按统计计算，`pricesAsOf` 仍给出），不抛错。
- `total()` 返回全零且 `cost: null` 的对象，而不是 `cost: 0`。
- `sessionTurnUsage()` 返回空对象，会话内徽标因而没有数字。
- `record()` 与 `recordAntigravitySubagents()` 仍然接受调用但实际不写入；`record()` 在无 store 时直接返回。
- 扫描被 `scan()` 的前置条件拦下，不再尝试读写。
- `status().unavailable` 为真，界面应据此提示用户，而不是显示「用量为 0」。

`newer` 的语义尤其重要：它不是「文件损坏」，而是「这个文件被更新版本的 App 写过，当前版本的 schema 太旧」。此时绝不能降级写入，否则会破坏新版本数据结构；因此 `UsageDb.connect()` 在检测到 `version > SCHEMA_VERSION` 时直接关闭连接并返回 `newer`。

文件损坏（`SQLITE_CORRUPT = 11` 或 `SQLITE_NOTADB = 26`）则走另一条路径：`open()` 捕获后调用 `recover(error)`，把坏文件移到一边并新建空库，状态记为 `recovered`。

**Section sources**
- [src/agent-host/usage/manager.ts:40-42](file://src/agent-host/usage/manager.ts#L40-L42)
- [src/agent-host/usage/manager.ts:398-424](file://src/agent-host/usage/manager.ts#L398-L424)
- [src/agent-host/usage/manager.ts:470-520](file://src/agent-host/usage/manager.ts#L470-L520)
- [src/agent-host/usage/db.ts:713-760](file://src/agent-host/usage/db.ts#L713-L760)

### 版本升级链路

`db.ts` 保留了从 v1 到 v8 的逐级升级逻辑，升级在 `begin` 事务中执行，成功后写入 `PRAGMA user_version`。已实现的升级包括：

- **v1**：补 `cache_write_1h` 与 `turn` 列；删除 Claude Code 的日志行（其 reader 是新版才填 1 小时缓存的）；重建 Kettu 桶。
- **v2**：修正 `pi`、`deepseek`、`cline`、`gemini`、`mistral-vibe`、`qoder`、`qoder-cn` 这些 harness 的输入口径（此前把缓存算进了 input）。
- **v3**：加 `cost` 列，并把 `buckets` 重建为带 `reported` 与 `cost` 的 v4 结构。
- **v5**：解析历史遗留的 `model_placeholder_*` 行，优先用静态映射，其次用同会话相邻模型；重建受影响的日志桶；重置 Antigravity 游标以便重扫。
- **v8**：重建 `buckets` 表，桶的 `quarter` 计算对负时间戳也正确（`CAST((at - 899999) / 900000 AS INTEGER)`），保证 1970 年之前的时间也能正确分桶。

**Section sources**
- [src/agent-host/usage/db.ts:72-140](file://src/agent-host/usage/db.ts#L72-L140)
- [src/agent-host/usage/db.ts:140-180](file://src/agent-host/usage/db.ts#L140-L180)
- [src/agent-host/usage/db.ts:180-250](file://src/agent-host/usage/db.ts#L180-L250)
- [src/agent-host/usage/db.ts:250-300](file://src/agent-host/usage/db.ts#L250-L300)
- [src/agent-host/usage/db.ts:400-470](file://src/agent-host/usage/db.ts#L400-L470)

## 价格表与成本计算

### prices.json 的结构

`prices.json` 是 LiteLLM 聊天模型价目表的裁剪快照，由 `tools/usage/update-prices.mjs` 生成。顶层两个字段：

- `asOf`：快照日期（`YYYY-MM-DD`），会被写进 `UsageSummary.pricesAsOf` 与 `TurnUsage.pricesAsOf`，让用户知道成本是按哪天的价格算的。
- `models`：以 `normalizeModel` 结果为键的对象。每个值是一条 `ModelPrice`：

| 字段 | 含义 |
| --- | --- |
| `input` | 每 token 输入价（美元） |
| `output` | 每 token 输出价 |
| `cacheRead` | 每 token 缓存读价 |
| `cacheWrite` | 每 token 缓存写价 |
| `cacheWrite1h` | 可选；LiteLLM 单独定价的「1 小时缓存写」价格 |

字段单位都是**每 token 的美元数**，而不是「每百万 token」。这一点在核算金额时非常重要。

**Section sources**
- [src/agent-host/usage/model.ts:95-115](file://src/agent-host/usage/model.ts#L95-L115)
- [src/agent-host/usage/prices.json](file://src/agent-host/usage/prices.json)

### 模型名规范化

`normalizeModel(name)` 把各 Agent 五花八门的模型名统一成一个键，步骤依次是：

1. 去空白、转小写。
2. 去掉末尾的方括号标签（如 `[1m]`）。
3. 按 `/` 切分，若末段是推理强度（`minimal / low / medium / high / xhigh / max / none`）则丢弃；取剩余最后一段（去掉了 `openai/` 这类提供商前缀）。
4. 去掉末尾 8 位日期（`-20250929`）或 `-YYYY-MM-DD` 形式的日期后缀。

例如 `Anthropic/claude-sonnet-4-6/high` 会规范成 `claude-sonnet-4-6`，`openai/gpt-5.1[1m]` 会规范成 `gpt-5.1`。

**Section sources**
- [src/agent-host/usage/model.ts:78-93](file://src/agent-host/usage/model.ts#L78-L93)

### 价格查找与未匹配处理

`priceFor(model)` 是单行估算用的查找函数，按顺序尝试：

1. 精确匹配 `PRICES.models[model]`。
2. 截掉末尾 8 位日期后再匹配。
3. 反复剥离末尾的「变体后缀」（`-extra-high`、`-minimal`、`-low`、`-medium`、`-high`、`-xhigh`、`-max`、`-thinking`、`-tiered` 或单个字母），最多 3 次，每次剥离后尝试匹配。
4. 最后尝试 `${base}-preview`。

全部失败返回 `null`。**`null` 意味着「没有价格」，而不是「免费」**。

数据库聚合走的是另一套等价逻辑：`PRICE_JOIN` 先用 `p.model = b.model` 精确连接，再用 `pd.model = substr(b.model, 1, length(b.model) - 9)`（仅当模型名符合 `*-[0-9]{8}`）做去日期连接；`PRICED` 常量判断两者是否有任一命中。这两条路径覆盖了绝大多数实际情况，但注意 SQL 侧只做了「精确 / 去 8 位日期」两种匹配，没有做后缀剥离与 `-preview` 回退——因此**会话内徽标（走 `priceFor`）与 Usage 页面（走 SQL）在同一条边界模型上可能给出略不同的结果**。这是已知的实现差异，排障时值得留意。

**Section sources**
- [src/agent-host/usage/model.ts:115-128](file://src/agent-host/usage/model.ts#L115-L128)
- [src/agent-host/usage/db.ts:540-575](file://src/agent-host/usage/db.ts#L540-L575)

### 单行成本公式

`estimateRowCost(row)` 的分支逻辑：

- 若 `row.cost` 是有限非负数，直接返回它，并标记 `fromPriceList: false`（来自日志实报）。
- 否则查价；无价返回 `{ costUsd: null, fromPriceList: false }`。
- 有价时，先拆分 1 小时缓存写：`write1h = min(max(0, cacheWrite1h), max(0, cacheWrite))`，`write5m = max(0, cacheWrite - write1h)`；1 小时单价取 `price.cacheWrite1h ?? price.cacheWrite`。
- 金额 = `input × 输入价 + (output + reasoning) × 输出价 + cacheRead × 缓存读价 + write5m × 缓存写价 + write1h × 1h 缓存写价`。
- 结果非有限或为负时返回 `null`。

注意 `(output + reasoning)`：当 Agent 把推理与输出分开上报时，推理按输出价计费。这是与「输出已含推理」那类 Agent 保持口径一致的关键。

**Section sources**
- [src/agent-host/usage/model.ts:148-183](file://src/agent-host/usage/model.ts#L148-L183)

### 回合级成本聚合

`buildTurnUsage(rows, { subscription })` 把同一回合的多行（每个模型一行）聚合成 `TurnUsage`：

1. 跳过总 token 为 0 的行。
2. 按规范化模型名分组，累加各分项。
3. 组内只要有任一行无价，就标记 `hasUnpriced`；只要有一行来自价目表，就标记 `fromPriceList`。
4. 汇总 `costUsd`；若有模型无价，则 `partialCost: true`。
5. 按金额降序排序（无价排最后），金额相同按 token 总数降序，再按模型名字典序。
6. `usedPriceList` 为真时写入 `pricesAsOf: PRICES.asOf`。
7. 若所有行都无 token，返回 `null`（而不是一个空对象）。

**Section sources**
- [src/agent-host/usage/record.ts:140-184](file://src/agent-host/usage/record.ts#L140-L184)

### 数据库聚合中的成本表达

`SUMS` 片段是 Usage 页面的核心 SQL。它对每个桶计算：

- `cost`：若 `reported = 1` 直接用桶里存的钱；否则若 `PRICED` 则按公式算；否则 `NULL`。
- `unpriced_tokens`：既非实报又未定价的桶，把全部 token 累加进去，用于提示「这些 token 没算进金额」。
- `cache_saved`：已定价的桶按 `cache_read × (input 价 − cache_read 价)` 累加，即缓存读相对「按输入价计费」省下的钱。

因此 `UsageSummary` 里的 `cost` 字段有一个重要特性：**它是对「有价部分」求和；若结果集里所有行都无价，SQL 的 `SUM` 返回 `NULL`，`parts()` 会把它保持为 `null`**。这正好对应 `UsageFigures.cost` 的「全部无价时为 `null`」语义。

**Section sources**
- [src/agent-host/usage/db.ts:575-620](file://src/agent-host/usage/db.ts#L575-L620)

### update-prices.mjs 的维护流程

价目表不是手工维护的，而是用脚本从上游数据源裁剪生成。`tools/usage/update-prices.mjs` 配合 `tools/usage/package.json` 提供生成命令。典型流程是：

1. 在 `tools/usage` 下运行价格更新脚本（脚本读取上游 LiteLLM 模型清单，筛选聊天模型，转换为 `{ input, output, cacheRead, cacheWrite, cacheWrite1h? }` 的每 token 美元价格，键名经 `normalizeModel` 归一）。
2. 脚本写出 `src/agent-host/usage/prices.json`，并带上当日 `asOf`。
3. 审阅 diff：重点看是否有模型被删除、单价数量级是否合理（每 token 价通常在 `1e-7` 到 `1e-5` 量级）。
4. 提交。由于价格表是构建产物的一部分，提交后所有历史查询都会用新价格重算（见下一小节）。
5. 校验：运行 `src/agent-host/usage/db.test.ts` 中的相关用例；该测试文件覆盖了价格连接、分桶与升级等行为。

**Section sources**
- [tools/usage/update-prices.mjs](file://tools/usage/update-prices.mjs)
- [tools/usage/package.json](file://tools/usage/package.json)
- [src/agent-host/usage/db.test.ts](file://src/agent-host/usage/db.test.ts)

### 价格版本变更对历史成本的影响

当前实现采用的策略是**「写入时不算钱，查询时才算钱」**：

- `usage` 与 `buckets` 表里只存 token 与 `cost`（仅当日志实报时才有值），**不存「按价目表算出的金额」**。
- 每次查询时，`temp.prices` 由当前 `PRICES` 灌入，`SUMS` 现场做乘法。

这带来一个直接后果：**升级价格表会改变所有历史查询的金额**。对同一批 token，昨天的查询结果与今天的查询结果可能不同。这是一种「快照式重算」的反面——即「始终用最新价重算」。

两种策略的取舍：

| 策略 | 优点 | 缺点 |
| --- | --- | --- |
| 查询时按当前价重算（现状） | 不占存储；价格修正能立即惠及历史；无需迁移 | 历史金额会「漂移」；跨时间对比时口径不一致；对账困难 |
| 写入时快照金额 | 历史金额稳定、可审计 | 需要额外列与迁移；价格修正无法回溯；模型名后解析时需补算 |

**推荐做法**：保持现状的「查询时重算」作为默认，同时在 `UsageSummary.pricesAsOf` 与 `TurnUsage.pricesAsOf` 上把「这批数字是按哪天的价格算的」显式暴露给用户（当前实现已经这样做了）。若将来需要审计级的历史稳定性，可以在 `buckets` 的 `reported` 维度之外再加一个「价格版本」维度，把 `pricesAsOf` 落进桶的主键——但这会显著增加桶的数量，需要权衡。

**Section sources**
- [src/agent-host/usage/db.ts:470-495](file://src/agent-host/usage/db.ts#L470-L495)
- [src/agent-host/usage/db.ts:575-620](file://src/agent-host/usage/db.ts#L575-L620)
- [src/shared/usage.ts:88-92](file://src/shared/usage.ts#L88-L92)
- [src/shared/turn-usage.ts:42-50](file://src/shared/turn-usage.ts#L42-L50)

### 多模型会话逐回合成本手算示例

设想一个回合用了两个模型：`claude-sonnet-4-6` 与 `gpt-5.1`。为便于演示，假设价目表（每 token 美元，示意值，实际以 `prices.json` 为准）为：

- `claude-sonnet-4-6`：input `3e-6`、output `1.5e-5`、cacheRead `3e-7`、cacheWrite `3.75e-6`
- `gpt-5.1`：input `1.25e-6`、output `1e-5`、cacheRead `1.25e-7`、cacheWrite `1.25e-6`

该回合的模型级计数假设为：

| 模型 | input | output | reasoning | cacheRead | cacheWrite |
| --- | --- | --- | --- | --- | --- |
| claude-sonnet-4-6 | 2,000 | 800 | 0 | 40,000 | 10,000 |
| gpt-5.1 | 1,500 | 600 | 300 | 20,000 | 0 |

**第一步：算 claude 的成本。**

- 输入：`2,000 × 3e-6 = 0.006`
- 输出：`(800 + 0) × 1.5e-5 = 0.012`
- 缓存读：`40,000 × 3e-7 = 0.012`
- 缓存写：`10,000 × 3.75e-6 = 0.0375`
- 小计：`0.006 + 0.012 + 0.012 + 0.0375 = 0.0675` 美元

**第二步：算 gpt-5.1 的成本。**

- 输入：`1,500 × 1.25e-6 = 0.001875`
- 输出（含推理）：`(600 + 300) × 1e-5 = 0.009`
- 缓存读：`20,000 × 1.25e-7 = 0.0025`
- 缓存写：`0`
- 小计：`0.001875 + 0.009 + 0.0025 = 0.013375` 美元

**第三步：回合合计。** `0.0675 + 0.013375 = 0.080875` 美元。两个模型都有价，因此不设 `partialCost`；`pricesAsOf` 取 `PRICES.asOf`。

**第四步：看缓存命中折价。** claude 的总输入是 `2,000 + 40,000 + 10,000 = 52,000`，缓存命中率 `40,000 / 52,000 ≈ 76.9%`。若这 40,000 个缓存读 token 按输入价计费，需 `40,000 × 3e-6 = 0.12` 美元；实际只花 `0.012` 美元，**节省 0.108 美元**，正是 `cache_saved` 的算法（`cacheRead × (input 价 − cacheRead 价)`）。gpt-5.1 同理：`20,000 × (1.25e-6 − 1.25e-7) = 0.0225` 美元。整个回合实际节省 `0.1305` 美元。

**第五步：看无价模型的影响。** 若把 `gpt-5.1` 换成一个价目表里没有的模型，则 gpt 部分 `costUsd: null`，回合 `costUsd` 仍为 `0.0675`，但同时带 `partialCost: true`，而该模型的 `input + output + reasoning + cacheRead + cacheWrite = 22,400` 个 token 会进入 `unpricedTokens`。界面应显示「部分模型未定价」，而不是把 22,400 token 当成 0 元。

**Section sources**
- [src/agent-host/usage/model.ts:148-183](file://src/agent-host/usage/model.ts#L148-L183)
- [src/agent-host/usage/record.ts:140-184](file://src/agent-host/usage/record.ts#L140-L184)
- [src/shared/usage.ts:17-30](file://src/shared/usage.ts#L17-L30)

## 查询与界面

### 调用路径总览

Usage 页面的数据请求路径是：渲染进程的 store → 预加载暴露的 Host 方法 → 宿主 `UsageManager` → `UsageStore` → worker → `UsageDb`。`UsageManager.summary()` 的参数顺序为 `dayStarts, from, to, scope, clock?, filter?`，返回 `UsageSummary`；`total()` 参数为 `from, to`，返回 `UsageTotal`。

`summary()` 内部做了几件关键的事：

1. 用 `sources(scope)` 决定每个 Agent 本次读哪个来源，并用 `stats` 中「来源匹配」的行算出 `first`。
2. `agentsWithUsage()` 取两个范围下都有量的 Agent，排序后作为统一的 Agent 筛选器候选。
3. 数据库不可用时返回空摘要（但 `sources`、`first`、`agents`、`pricesAsOf` 仍真实）。
4. 有筛选时构造 `DbSummaryFilter`：
   - `filter.model` 直接下推；
   - `filter.project` 特殊处理：空字符串 `''` 映射为「数据库里 `''` 或 `isScratch` 的项目」；非空项目则先对存储的每个项目做 `worktreeProject(raw) || raw` 归一，再与筛选值比较，命中则把原始值列表下推。
   - 若项目筛选没匹配到任何值，直接返回空摘要。
5. 查询回来后，对 `projects` 再做一次「worktree → project」归一并用 `mergeProjects` 合并同名项目（键为 `agentId + \0 + project`），同时补上 `scratch` 标志。

**Section sources**
- [src/agent-host/usage/manager.ts:396-468](file://src/agent-host/usage/manager.ts#L396-L468)
- [src/agent-host/usage/manager.ts:521-528](file://src/agent-host/usage/manager.ts#L521-L528)

### 各文件负责的呈现与数据整形

渲染层 `src/renderer/src/features/usage/` 下每个文件的职责，可以从命名与导出推断出清晰的分工：

| 文件 | 职责 |
| --- | --- |
| `model.ts` | 页面级类型与筛选维度定义（时间范围、项目、Agent、模型），以及把 `UsageSummary` 拆成各视图所需形状的辅助函数 |
| `merge.ts` | 把多次查询结果合并，处理分页/增量加载时的去重与累加 |
| `series.ts` | 把 `days` / `models` / `projects` 转成图表用的序列（x 轴时间、y 轴 token 或金额） |
| `plot.ts` | 坐标系、刻度、比例尺等纯绘图计算（不含 React） |
| `chart.tsx` | 图表容器组件，消费 `series` 与 `plot` 的结果 |
| `trend.tsx` | 趋势视图（按时间的变化） |
| `breakdown.tsx` | 分类拆解视图（按模型 / 项目 / Agent 的占比） |
| `figures.tsx` | 数字卡片（总量、成本、请求数、缓存节省等） |
| `activity.tsx` | 活跃度视图（类似热力图的时间分布） |
| `time-of-day.tsx` | 按本地小时 0–23 的分布视图，消费 `summary.clock` |
| `count.tsx` | 请求数 / 回合数的计数展示 |
| `text.ts` | 文本格式化：数字千分位、金额与币种、百分比、时长等 |
| `export.ts` | 导出功能 |
| `plan-limits.tsx` / `plan-cards.ts` | 套餐额度展示（与本地 token 成本无关） |
| `spend-reset.tsx` | 花费重置周期提示 |

`time-of-day.tsx` 的数据来自 `UsageSummary.clock`，而 `clock` 的分桶在 SQL 里完成：`((quarter + offsetQuarters) % 96) / 4`，即把四分之一小时按页面时区偏移平移后取整到小时。`ClockRequest.zones` 保证跨时区切换时，每个四分之一小时都归入「它开始时所处的本地小时」。

**Section sources**
- [src/agent-host/usage/db.ts:620-650](file://src/agent-host/usage/db.ts#L620-L650)
- [src/shared/usage.ts:66-88](file://src/shared/usage.ts#L66-L88)
- [src/renderer/src/features/usage/model.ts](file://src/renderer/src/features/usage/model.ts)
- [src/renderer/src/features/usage/merge.ts](file://src/renderer/src/features/usage/merge.ts)
- [src/renderer/src/features/usage/series.ts](file://src/renderer/src/features/usage/series.ts)
- [src/renderer/src/features/usage/plot.ts](file://src/renderer/src/features/usage/plot.ts)
- [src/renderer/src/features/usage/chart.tsx](file://src/renderer/src/features/usage/chart.tsx)
- [src/renderer/src/features/usage/trend.tsx](file://src/renderer/src/features/usage/trend.tsx)
- [src/renderer/src/features/usage/breakdown.tsx](file://src/renderer/src/features/usage/breakdown.tsx)
- [src/renderer/src/features/usage/figures.tsx](file://src/renderer/src/features/usage/figures.tsx)
- [src/renderer/src/features/usage/activity.tsx](file://src/renderer/src/features/usage/activity.tsx)
- [src/renderer/src/features/usage/time-of-day.tsx](file://src/renderer/src/features/usage/time-of-day.tsx)
- [src/renderer/src/features/usage/count.tsx](file://src/renderer/src/features/usage/count.tsx)
- [src/renderer/src/features/usage/text.ts](file://src/renderer/src/features/usage/text.ts)

```mermaid
graph TB
    Page["Usage 页面"] --> Model["model.ts：筛选与类型"]
    Page --> Merge["merge.ts：结果合并"]
    Page --> Figures["figures.tsx：数字卡片"]
    Page --> Chart["chart.tsx：图表容器"]
    Page --> Trend["trend.tsx：趋势"]
    Page --> Breakdown["breakdown.tsx：拆解"]
    Page --> Activity["activity.tsx：活跃度"]
    Page --> TOD["time-of-day.tsx：按小时"]
    Page --> Count["count.tsx：计数"]
    Page --> Export["export.ts：导出"]
    Chart --> Series["series.ts：序列整形"]
    Chart --> Plot["plot.ts：坐标与比例"]
    Figures --> Text["text.ts：数字与金额格式"]
    Trend --> Text
    Breakdown --> Text
    Count --> Text
    Page --> Plans["plan-limits.tsx / plan-cards.ts：套餐额度"]
    Model --> Host["Host：summary / total / status"]
    Merge --> Host
```

**Diagram sources**
- [src/renderer/src/features/usage/model.ts](file://src/renderer/src/features/usage/model.ts)
- [src/renderer/src/features/usage/series.ts](file://src/renderer/src/features/usage/series.ts)
- [src/renderer/src/features/usage/plot.ts](file://src/renderer/src/features/usage/plot.ts)
- [src/renderer/src/features/usage/chart.tsx](file://src/renderer/src/features/usage/chart.tsx)
- [src/renderer/src/features/usage/plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)

### 导出格式

`export.ts` 负责把当前视图的数据导出为文件。导出内容以 `UsageSummary` 的结构为基础，包含：

- 元信息：`pricesAsOf`、`from` / `to`、`scope`；
- 总量：`total`、`byAgent`、`requests`、`turns`、`cost`、`unpricedTokens`、`cacheSaved`；
- 分维度明细：`days`、`models`、`projects`、`clock`（若存在）。

导出的字段命名与 `src/shared/usage.ts` 中的类型保持一致，便于外部脚本直接消费。**注意**：`cost` 为 `null` 时必须导出为 `null`（或明确的「未定价」标记），不能写成 `0`，否则会误导下游对账。

**Section sources**
- [src/renderer/src/features/usage/export.ts](file://src/renderer/src/features/usage/export.ts)
- [src/shared/usage.ts:70-100](file://src/shared/usage.ts#L70-L100)

## 数据保留、性能与边界

### 扫描成本控制

扫描开销被几层机制压住：

- **默认 10 分钟一次**，不会因为页面刷新而重新扫描；`sync()` 只在明确需要时触发。
- **增量读取**：游标 + tail 哈希，使「文件没变」时几乎零成本跳过。
- **行级预筛**：`eachLine` 的 `contains` 参数让 reader 只解码含关键字节的行，其余整行跳过。
- **并发控制**：`scan` 串行化，避免多个 reader 同时挤压 worker。
- **进度节流**：`progress` 200ms、`changed` 1000ms，避免通知风暴拖慢扫描本身。
- **取消**：`AbortController` 贯穿 `eachLine` 与 zstd 解压，关闭开关或退出应用时能立即停止。

### 大日志的增量读取

增量读取的关键是「游标 + 尾部哈希」：

- `FileCursor.offset` 记录已读完整行的末尾；半行留到下次。
- `tail` 记录 `offset` 前 4KB 的 SHA-1 前 32 位。文件被截断或重写时，这段字节会变，`resumeOffset` 就返回 0 重读。
- `size` 与 `mtimeNs` 同时比较，避免「同一时间片内追加」被误判为未变。
- `.zst` 日志不能随机定位（解压是流式的），`zstdSource` 每次从头解压但只保留最后两个 chunk，用于 `read` 尾部哈希与最后一行；同时有 `MAX_INFLATED = 2^30` 的上限，防止压缩炸弹。

### 数据清理与删除策略

- `removeLogs(agentId)`：删除该 Agent 的 `usage` 行、`buckets` 桶与 `cursors` 游标，然后重扫。`reimport(agentId)` 就是「先删再扫」的封装。
- `clearRecord()`：清空 Kettu 自己的记录（`source = 'kettu'`），同时清空 Antigravity 子代理采集器的缓存。
- 删除语句支持 `agent_id LIKE ?` 变体，用于清理 `antigravity~*` 这类附加账号。
- 没有自动过期删除：数据保留由用户显式操作决定。`PRAGMA auto_vacuum = INCREMENTAL` 只在首次建库时设置，删除后空间可增量回收。

### 从 Computer 关闭时的行为

`setFromComputer(false)` 的效果是：

- 停止一切扫描（取消进行中的扫描，清空 `scanning`）。
- `sources(scope)` 对 `computer` 范围全部返回 `kettu`，因为 `countsLogs` 在 `fromComputer` 为假时直接返回 `false`。
- 已导入的日志数据**仍然保留在数据库中**，只是不再计入 `computer` 范围的展示；切回 `kettu` 范围也看不到它们（`kettu` 范围本来就只看 `kettu` 来源）。
- 之前的扫描结果（`logs` 状态里的 `found`、`rows`）仍会显示，因为它们来自已落库的数据。
- 重新打开开关时立即触发一次扫描（`if (on) void this.scan()`）。

### 首次启动数字为空的原因

这是最常见也最容易被误判为 bug 的现象。可能原因按概率排序：

1. **首扫还没跑完**。首扫要等 `firstScanMs = 8000`，且大日志可能扫描数分钟。此时 `UsageStatus.scanning` 非空，进度条会动。
2. **`fromComputer` 关闭**。默认只读 Kettu 自己的记录，而新装应用还没有任何回合记录。
3. **数据库 `unavailable` / `newer`**。此时所有查询返回空，但 `status().unavailable` 为真。
4. **reader 认为日志不存在**。`UsageLogStatus.found` 为 `false`，`error` 可能为空——这通常意味着路径解析到了空目录。
5. **时间范围过滤**。页面的默认范围若不含任何数据，也会显示为空。

**Section sources**
- [src/agent-host/usage/manager.ts:103-160](file://src/agent-host/usage/manager.ts#L103-L160)
- [src/agent-host/usage/manager.ts:285-330](file://src/agent-host/usage/manager.ts#L285-L330)
- [src/agent-host/usage/manager.ts:352-395](file://src/agent-host/usage/manager.ts#L352-L395)
- [src/agent-host/usage/lines.ts:120-200](file://src/agent-host/usage/lines.ts#L120-L200)
- [src/agent-host/usage/db.ts:640-680](file://src/agent-host/usage/db.ts#L640-L680)

## 排障清单

下表按「现象 → 可能原因 → 可验证的检查」组织。检查命令均在仓库根目录执行。

### 用量恒为 0

| 可能原因 | 验证方式 |
| --- | --- |
| 「从 Computer 读取」开关关闭 | 打开设置页 Usage 区块，看开关状态；或观察 `UsageStatus.fromComputer` 是否为 `false` |
| reader 版本不匹配（Agent 升级后日志格式变了） | 看 `UsageStatus.logs[i].error` 是否有解析告警；宿主日志里搜索 `Reading <agentId>'s logs failed` |
| 日志路径不存在 | 看 `UsageStatus.logs[i].locations`（设置页会展示），用 `ls` 逐条核对；`found` 为 `false` 且无 `error` 基本就是这个原因 |
| 环境变量不同导致路径解析不同 | reader 用的是「该 Agent 自己的环境」，即 `UsageManagerDeps.env(agentId)`；在设置页确认 Agent 的配置目录，核对 `CLAUDE_CONFIG_DIR` 等变量 |
| 首扫还没跑完 | 看 `UsageStatus.scanning` 是否非空；等待 8 秒首扫延迟加上扫描耗时 |
| 数据库不可用 | 看 `UsageStatus.unavailable`；宿主日志搜索 `Could not open the usage database` |

**Section sources**
- [src/agent-host/usage/manager.ts:470-520](file://src/agent-host/usage/manager.ts#L470-L520)
- [src/agent-host/usage/service.ts:80-120](file://src/agent-host/usage/service.ts#L80-L120)

### 同一回合重复计数

| 可能原因 | 验证方式 |
| --- | --- |
| 同一消耗既有 `log` 又有 `kettu` 来源 | 检查 `sources(scope)` 的判定：`countsLogs(agentId)` 在 `found === null`（本次运行尚未扫描）时会回退到「已有 log 统计则继续用 log」，这个窗口内可能出现短暂重叠 |
| 附加账号（`antigravity~*`）与主 reader 重叠 | 检查 `countsLogs` 对附加账号的分支：需要「主 reader 未失效」且「该附加账号已有 log 统计」才选 log |
| Antigravity 子代理被写了两次 | 子代理走 `source = 'kettu'` 且写入幂等；检查 `antigravity-subagents.ts` 的去重键是否为小写 `acpSessionId` |
| 同一消息因半行被补全后重复插入 | 不应发生：`key` 是主键，重复导入走 `keepsNewer` 替换而非新增；检查该行的 `key` 是否稳定 |

**Section sources**
- [src/agent-host/usage/manager.ts:352-395](file://src/agent-host/usage/manager.ts#L352-L395)
- [src/agent-host/usage/rows.ts:1-21](file://src/agent-host/usage/rows.ts#L1-L21)

### 成本为 0

| 可能原因 | 验证方式 |
| --- | --- |
| 模型名未匹配 | 在 `prices.json` 中搜索该模型名；若不存在，检查 `normalizeModel` 的输出与键名是否一致（大小写、日期后缀、提供商前缀） |
| 价格表缺项 | 同上；`priceFor` 最后会尝试 `-preview`，若仍失败则确实无价 |
| 币种问题 | 当前 `PRICES` 与 `costUsd` 全部以美元计；若上游日志自带的 `cost` 是其他币种，会被直接采用而不换算，这是已知限制 |
| 数值单位误读 | `prices.json` 里是**每 token** 美元价，不是每百万 token；直接相乘即可，不要再除以 1e6 |
| 只有未定价模型 | 此时 `cost` 应为 `null` 而非 `0`；若界面显示 0，属于渲染层把 `null` 当 0 的 bug |

**Section sources**
- [src/agent-host/usage/model.ts:115-183](file://src/agent-host/usage/model.ts#L115-L183)
- [src/agent-host/usage/db.ts:540-575](file://src/agent-host/usage/db.ts#L540-L575)

### 日切与时区导致的分桶错误

| 可能原因 | 验证方式 |
| --- | --- |
| 页面时区与系统时区不一致 | `ClockRequest.zones` 由页面提供，offset 必须是 15 的倍数；检查渲染层构造 zones 的逻辑 |
| 跨时区切换的边界 | SQL 用 `((quarter + offsetQuarters) % 96) / 4`；检查该四分之一小时是否归入了「开始时」的本地小时 |
| 负时间戳 | v8 升级已修正：`CAST((at - 899999) / 900000 AS INTEGER)`；确认数据库已升到 v8（`PRAGMA user_version`） |
| 日界线附近少/多一天 | `dayStarts` 由宿主传入，检查其是否按页面时区生成，且与 `buckets.quarter` 的范围一致 |

**Section sources**
- [src/agent-host/usage/db.ts:620-650](file://src/agent-host/usage/db.ts#L620-L650)
- [src/agent-host/usage/db.ts:400-470](file://src/agent-host/usage/db.ts#L400-L470)
- [src/shared/usage.ts:55-70](file://src/shared/usage.ts#L55-L70)

### worker 报错或 schema 升级失败

| 可能原因 | 验证方式 |
| --- | --- |
| worker 自行退出 | 宿主日志搜索 `Usage: usage worker stopped`（或 `usage.workerStopped` 的本地化文案）；最多自动重启 2 次 |
| 磁盘写满 | 日志含磁盘写满关键词时，`notifyStorageWrite` 会上报；检查用户数据目录所在卷的剩余空间 |
| schema 版本高于应用 | 状态为 `newer`，日志含 `newer than this app understands`；降级安装旧版会触发 |
| 文件损坏 | 状态为 `recovered`，坏文件被移到一边；原数据已不可恢复，可重新扫描日志 |
| 升级中途失败 | 升级在事务中执行，失败会回滚；日志含 `Could not open the usage database` 时，可删除 `usage.db` 后重启（会丢历史但不会卡死） |
| WAL 未折叠导致关闭超时 | 日志含 `did not close in time`；下次启动会自动恢复 |

**Section sources**
- [src/agent-host/usage/store.ts:95-145](file://src/agent-host/usage/store.ts#L95-L145)
- [src/agent-host/usage/store.ts:218-248](file://src/agent-host/usage/store.ts#L218-L248)
- [src/agent-host/usage/db.ts:713-800](file://src/agent-host/usage/db.ts#L713-L800)

```mermaid
stateDiagram-v2
    [*] --> 打开中
    打开中 --> ok : "版本一致"
    打开中 --> created : "version 为 0，建库"
    打开中 --> recovered : "损坏，移走后重建"
    打开中 --> newer : "版本高于当前"
    打开中 --> unavailable : "无法打开或 worker 反复失败"
    ok --> 可用
    created --> 可用
    recovered --> 可用
    newer --> 只读禁用 : "不读不写"
    unavailable --> 只读禁用
    可用 --> 关闭 : "close() 折叠 WAL"
    关闭 --> [*]
```

**Diagram sources**
- [src/agent-host/usage/db.ts:495-760](file://src/agent-host/usage/db.ts#L495-L760)
- [src/agent-host/usage/service.ts:40-55](file://src/agent-host/usage/service.ts#L40-L55)

## 契约、实现与验证汇总

| 契约文件 | 实现文件 | 测试与验证方式 |
| --- | --- | --- |
| `src/shared/usage.ts`（UsageSummary、UsageTotal、TokenParts、ScanProgress、UsageStatus） | `src/agent-host/usage/manager.ts`（`summary`、`total`、`status`、`sources`） | 对照 `db.test.ts` 中的聚合用例；界面检查 `UsageStatus.unavailable` 与 `scanning` |
| `src/shared/turn-usage.ts`（TurnUsage、TurnModelUsage、汇总公式） | `src/agent-host/usage/record.ts`（`buildTurnUsage`、`recordRows`） | 用多模型回合手算比对 `summarizeTurnUsage` 的 `totalTokens` 与 `cacheHitRate` |
| `src/agent-host/usage/model.ts`（UsageRow、FileCursor、normalizeModel、priceFor、estimateRowCost） | `src/agent-host/usage/readers/*`（各 reader 产出 UsageRow） | 用 `prices.json` 手工核对 `priceFor` 的逐级回退；检查 `normalizeModel` 对带前缀/日期的模型名输出 |
| `src/agent-host/usage/protocol.ts`（UsageRequest、UsageReply、ScanRequest、ScanResult） | `src/agent-host/usage/worker.ts`、`src/agent-host/usage/service.ts`、`src/agent-host/usage/store.ts` | 观察 `result` / `error` 的 id 配对；强制 kill worker 验证重启与 `unavailable` 降级 |
| `src/agent-host/usage/db.ts`（SCHEMA_VERSION、SCHEMA、SUMS、PRICE_JOIN） | 同文件 `UsageDb` 类；`src/agent-host/usage/lines.ts` 提供增量读取 | `src/agent-host/usage/db.test.ts`；用 `PRAGMA user_version` 校验升级结果 |
| `src/agent-host/usage/rows.ts`（`keepsNewer` 冲突规则） | `src/agent-host/usage/db.ts` 的 `write` 路径 | 构造「半行补全」「模型后解析」「cost 后到」三种同键更新，验证替换结果 |
| `src/agent-host/usage/prices.json`（价目表快照） | `tools/usage/update-prices.mjs` 生成；`db.ts` 灌入 `temp.prices` | 运行价格更新脚本后审阅 diff；用 `db.test.ts` 的价格连接用例校验 |
| `src/renderer/src/features/usage/*`（页面呈现契约） | 同目录各组件与 `series.ts` / `plot.ts` / `merge.ts` / `text.ts` | 界面切范围（computer / kettu）与筛选（项目 / Agent / 模型）验证 `first`、`agents`、`cost` 是否一致 |
| `src/shared/locales/zh-CN/usage.json`、`src/shared/locales/en/usage.json`（文案） | 渲染层组件与宿主 `t()` 调用