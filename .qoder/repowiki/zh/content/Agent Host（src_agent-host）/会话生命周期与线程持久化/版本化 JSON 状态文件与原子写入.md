# 版本化 JSON 状态文件与原子写入

<cite>
**本文引用的文件**
- [storage.ts](file://src/agent-host/storage.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [prepared.ts](file://src/agent-host/prepared.ts)
- [settings-file.ts](file://src/agent-host/settings-file.ts)
- [host.ts](file://src/agent-host/host.ts)
- [storage.test.ts](file://src/agent-host/storage.test.ts)
- [sqlite.test.ts](file://src/agent-host/sqlite.test.ts)
- [agent-options.ts](file://src/agent-host/agent-options.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [bots.ts](file://src/shared/bots.ts)
- [project-icon.ts](file://src/shared/project-icon.ts)
- [project-scripts.ts](file://src/shared/project-scripts.ts)
- [routines.ts](file://src/shared/routines.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
</cite>

## 目录

1. [设计目标：为什么索引类状态不用 SQLite](#设计目标为什么索引类状态不用-sqlite)
2. [与线程数据库章节的边界](#与线程数据库章节的边界)
3. [storage.ts 的核心抽象](#storagets-的核心抽象)
4. [文件清单与归属](#文件清单与归属)
5. [完整示例：一次 v1→v2 迁移与损坏文件恢复](#完整示例一次-v1v2-迁移与损坏文件恢复)
6. [磁盘满：从错误码到用户可见提示](#磁盘满从错误码到用户可见提示)
7. [并发与一致性](#并发与一致性)
8. [排障指南](#排障指南)
9. [测试策略](#测试策略)
10. [性能取舍](#性能取舍)
11. [结论](#结论)

## 设计目标：为什么索引类状态不用 SQLite

agent-host 的持久化分为两类，它们服务于完全不同的访问模式：

| 维度 | 版本化 JSON（本页对象） | 线程数据库（另章对象） |
| --- | --- | --- |
| 数据形态 | 一份几百字节到几兆的「整份」状态：项目列表、会话索引、授权答案、账号与限额、例程 | 增长的、可切片的、需要检索的实体：会话消息、工具输出等大对象 |
| 访问方式 | 启动读一次、变更时整份重写 | 分页读取、条件查询、全文搜索、多表事务 |
| 升级方式 | `version` 字段 + 逐级纯函数迁移 | 由数据库层自己的 schema 演进负责 |
| 失败语义 | 写临时文件再 rename，失败时旧文件保持完整 | 事务提交或回滚 |
| 谁适合 | 人可读、可 diff、可拷贝备份、可跨版本搬运 | 体量大、需要索引与原子多行写入 |

选择 JSON 的理由并非「SQLite 不好」，而是这些状态具有三个硬性需求：**可读**（出问题时用户和开发者能直接打开看）、**可备份**（拷贝一个文件即完成备份，不需要导出工具）、**可跨版本升级**（把旧文件搬到新版本上，由迁移函数就地升级，而不是依赖数据库驱动的兼容层）。SQLite 与 JSON 在这里是互补关系：同一个 `userData/state` 目录下既有 `threads.db`、`usage.db`，也有一批 `.json`，前者承担体量与检索，后者承担索引与配置。

另一个隐含目标是**写入语义简单**：整份重写 + rename 替换，使「一次写入要么完全生效、要么完全没发生」成为可以逐条推理的性质，而不需要读者理解事务隔离级别。

## 与线程数据库章节的边界

本页只讨论 agent-host 中「除线程数据库之外的全部持久化形态」，两者边界如下：

- **线程数据库**：`userData/state/threads.db`、`userData/state/usage.db`，由 `sqlite.ts` 一侧负责，覆盖消息体、分页、搜索与事务。它的测试入口是 `sqlite.test.ts`，详细行为属于线程数据库章节。
- **版本化 JSON**：`userData/state/*.json` 以及 `state/prepared-sessions.json`，由 `storage.ts` 的 `JsonFile` 与 `prepared.ts`/`agent-options.ts` 等工厂函数负责。
- **唯一的交点**是磁盘满判定：`disk-full.ts` 同时识别 Node.js 文件系统错误（`ENOSPC`/`EDQUOT`）与线程库错误（`SQLITE_FULL` 及 `ThreadStoreError` 的 `code: 'full'`）。因此它是两种持久化共用的「故障词汇表」，但本页只在「写 JSON 失败」这一侧展开。

**本节源码**
- [host.ts:1521-1523](file://src/agent-host/host.ts#L1521-L1523)
- [host.ts:1954-1958](file://src/agent-host/host.ts#L1954-L1958)
- [disk-full.ts:29-55](file://src/agent-host/disk-full.ts#L29-L55)
- [sqlite.test.ts](file://src/agent-host/sqlite.test.ts)

## storage.ts 的核心抽象

`storage.ts` 的开篇注释即定义了这个模块的契约：*宿主的 JSON 文件在加载时迁移、以原子方式写入并做去抖*。整个模块由四块组成：纯函数迁移器、原子写盘原语、`JsonFile` 类、以及一组「文件 → 解析器」的工厂函数。

```mermaid
graph TB
    Host["host.ts 构造阶段"] --> Factories["工厂函数<br/>projectsFile / sessionsFile / preparedFile ..."]
    Factories --> JsonFile["JsonFile 实例"]
    JsonFile --> Migrate["migrate 纯函数"]
    JsonFile --> Writer["writeFileAtomic<br/>临时文件 + fsync + rename"]
    Writer --> RenameRetry["renameWithRetry<br/>EPERM/EACCES/EBUSY 重试"]
    Writer --> Notify["notifyStorageWrite"]
    JsonFile --> Emit["onWrite 监听器"]
    Notify --> Observers["observeStorageWrites<br/>按 root 过滤"]
    Emit --> Observers
    Observers --> Host
    DiskFull["disk-full.ts<br/>isDiskFullError"] --> Host
```

**图表源码**
- [storage.ts:83-180](file://src/agent-host/storage.ts#L83-L180)
- [storage.ts:225-400](file://src/agent-host/storage.ts#L225-L400)
- [storage.ts:2043-2070](file://src/agent-host/storage.ts#L2043-L2070)
- [disk-full.ts:29-55](file://src/agent-host/disk-full.ts#L29-L55)
- [host.ts:2724-2732](file://src/agent-host/host.ts#L2724-L2732)

### JsonFile 的构造参数

`JsonFileOptions<T>` 把「一个受管状态文件」需要声明的全部信息收在一个对象里：

| 参数 | 必填 | 作用 | 实践取值 |
| --- | --- | --- | --- |
| `file` | 是 | 目标文件的绝对路径 | 由工厂函数用 `userDataPath` 拼出，如 `state/projects.json` |
| `version` | 是 | 当前代码理解的格式版本（正整数） | 多数文件为 1，`project-mcp.json` 为 3，`project-hooks.json` 为 2 |
| `migrations` | 是 | `{ n: (data) => data }`，把版本 n 升到 n+1；没有历史格式时传空对象 | 见文末版本与迁移常量 |
| `parse` | 是 | 校验并归一化数据；返回 `T` 表示通过，返回 `string` 表示「不合法」并附带原因 | 校验失败的信息会进入损坏恢复流程 |
| `empty` | 是 | 文件缺失、损坏或来自更高版本时返回的初始状态 | 必须自带正确的 `version` |
| `log` | 是 | `LogFn`，接收 `info`/`warn`/`error` 与消息 | 迁移、损坏、写失败都会经此上报 |
| `debounceMs` | 否 | 去抖窗口，缺省 500ms | 关键事实用 0，索引用 2000 |
| `compact` | 否 | 不缩进序列化，用于体量大且频繁重写的文件 | 会话索引用 `true` |
| `serialize` | 否 | 落盘结构与 `parse` 输入结构不一致时使用 | 不常用 |
| `serializeRaw` | 否 | 直接返回完整 JSON 文本，跳过 `JSON.stringify`，用于局部增量序列化 | `sessionsFile` 支持透传 |
| `retryMs` | 否 | 首次重试等待，缺省 5000ms，此后逐次翻倍 | 测试中常用 20ms |
| `now` | 否 | 注入时钟，决定损坏备份文件名的时间戳 | 测试固定为某个 UTC 时刻 |
| `writeFile` | 否 | 替换默认的 `writeFileAtomic`，供测试注入「磁盘满」等失败 | 测试里抛出带 `code: 'ENOSPC'` 的错误 |
| `onWrite` | 否 | 每次写尝试结束后的回调，接收 `StorageWriteOutcome` | 与 `observeStorageWrites` 互补 |

类实例对外暴露的可观察状态有四个：`file`、`readOnly`（是否因文件来自更高版本而禁写）、`status`（`missing | ok | migrated | corrupt | newer`）、`backupPath`（损坏恢复时旧文件被移到的位置）。此外 `setSerializeRaw` 允许运行时替换原始序列化器，`onWrite` 返回退订函数，`flush`/`flushWritten` 用于退出前强制落盘并得知最后一次写入是否成功。

**本节源码**
- [storage.ts:182-238](file://src/agent-host/storage.ts#L182-L238)
- [storage.ts:239-400](file://src/agent-host/storage.ts#L239-L400)

### migrate() 与 MigrationResult

`migrate(raw, current, migrations)` 是一个不触碰文件系统的纯函数，返回三种结果：

| 结果 | 触发条件 | 调用方的处理 |
| --- | --- | --- |
| `{ kind: 'ok', data, from }` | 版本合法且 ≤ 当前版本，逐级迁移全部成功 | `from === current` 记为 `ok`，否则记为 `migrated` 并回写升级结果 |
| `{ kind: 'newer', version }` | 文件版本大于代码理解的版本 | 置 `readOnly = true`，返回空状态，本运行期拒绝一切写入 |
| `{ kind: 'invalid', reason }` | 不是 JSON 对象、`version` 缺失或非正整数、某一级迁移缺失 | 进入损坏恢复流程，旧文件被改名保存 |

几条容易忽略的约束：

- 顶层必须是**对象**；数组、`null`、原始值一律 `invalid`。
- `version` 必须是**大于等于 1 的整数**；`1.5`、`0`、字符串都不接受。
- 迁移按 `version → current` 顺序逐级执行，每一步的产物都会强制写入 `version: v + 1`，因此每一步只需关心「上一版长什么样」，无需知道最终版本号。
- 缺失中间步骤会产生可读的 `no migration from version N`，而不是静默跳过——这正是「跨版本可诊断」的来源。

```mermaid
flowchart TD
    Start(["load()"]) --> ReadFile["读取 file"]
    ReadFile -->|"ENOENT"| Missing["status = missing<br/>返回 empty()"]
    ReadFile -->|"其他读错误"| Throw["向上抛出"]
    ReadFile -->|"读到文本"| ParseJson["JSON.parse"]
    ParseJson -->|"失败"| Recover["recover(reason)"]
    ParseJson -->|"成功"| Migrate["migrate(raw, version, migrations)"]
    Migrate -->|"newer"| Newer["readOnly = true<br/>status = newer<br/>返回 empty()"]
    Migrate -->|"invalid"| Recover
    Migrate -->|"ok"| Validate["parse(data)"]
    Validate -->|"返回 string"| Recover
    Validate -->|"返回 T"| StatusCheck{"from == version ?"}
    StatusCheck -->|"是"| Ok["status = ok"]
    StatusCheck -->|"否"| Migrated["status = migrated<br/>log info<br/>save(parsed)"]
    Recover --> Backup["rename 到 corrupt-时间戳.json"]
    Backup --> Corrupt["status = corrupt<br/>记录 backupPath<br/>log error<br/>返回 empty()"]
```

**图表源码**
- [storage.ts:262-320](file://src/agent-host/storage.ts#L262-L320)
- [storage.ts:83-105](file://src/agent-host/storage.ts#L83-L105)

### 原子写入：临时文件 + rename

`writeFileAtomic(file, contents)` 的顺序是刻意固定的：

1. `mkdir(dirname, { recursive: true })`，保证 `state/` 目录存在；
2. 以 `'w'` 打开 `<file>.tmp`；
3. 写入 UTF-8 内容；
4. `handle.sync()` 把数据刷到磁盘（不只写进页缓存）；
5. 关闭句柄；
6. `renameWithRetry(tmp, file)` 用临时文件替换正式文件；
7. 通知观察者成功。

任一步失败，会 `rm(tmp, { force: true })` 清理临时文件、通知失败、再抛出。关键性质是：**正式文件只在第 6 步被整体替换**，所以第 6 步之前任何失败都不会截断旧内容。测试用「把 `${file}.tmp` 做成一个目录」来强制写失败，并断言旧内容原样保留。

所有序列化路径都会在末尾补一个换行：`JSON.stringify` 结果、`compact` 结果、以及 `serializeRaw` 的自定义文本都一样，方便 `diff` 与人工编辑。

`renameWithRetry` 只对 `EPERM`、`EACCES`、`EBUSY` 重试，最多 5 次尝试，间隔 50/100/150/200ms。这组错误码对应的正是 Windows 上杀毒软件、索引器或编辑器短时间持有目标文件句柄的情形。

**本节源码**
- [storage.ts:108-180](file://src/agent-host/storage.ts#L108-L180)
- [storage.test.ts:118-140](file://src/agent-host/storage.test.ts#L118-L140)

### 去抖、串行化与重试

`JsonFile` 用一个可变槽位加一条 Promise 链实现「合并 + 串行」：

- `save(data, options?)` 只更新 `pending`，并按 `delayMs ?? debounceMs ?? 500` 安排定时器。若已有更晚触发的定时器，会被缩短到更早的时间；若已有更早的定时器，则保留原计划（内容仍是最后一次 `save` 的值）。这使「低优先级保存 8 秒、随后关键保存 2 秒」能提前落盘，而反向情况不会被推迟。
- `writePending()` 取出 `pending` 后立即清空，序列化并挂到 `this.writing` 链尾。因此同一文件在进程内**永远不会有两个并发写**，即使上一次写入仍在 `sync`。
- 写失败时把数据放回 `pending ??= data`（若期间已有更新值则保留更新值），并调用 `retryLater()`。
- `retryLater()` 的等待为 `min(retryMs * 2^failures, 60000)`，并且不会与去抖定时器重复排程；定时器调用 `unref`，避免在无其他工作时把进程钉住。
- `flushWritten()` 取消去抖定时器并立刻尝试写入，返回最后一次写是否落盘；`flush()` 是其不关心结果的版本。

```mermaid
flowchart TD
    Save["save(data, {delayMs})"] --> ReadOnly{"readOnly?"}
    ReadOnly -->|"是"| Drop["丢弃，不排队"]
    ReadOnly -->|"否"| Pending["pending = data"]
    Pending --> HasTimer{"已有定时器?"}
    HasTimer -->|"无"| Arm["安排定时器"]
    HasTimer -->|"有且新到期时间更晚"| Keep["保留原定时器"]
    HasTimer -->|"有且新到期时间更早"| Rearm["清除并重排"]
    Arm --> Fire["writePending()"]
    Keep --> Fire
    Rearm --> Fire
    Fire --> Serialize["serializeRaw 或 JSON.stringify<br/>补末尾换行"]
    Serialize --> Chain["挂到 writing 链尾（串行）"]
    Chain -->|"成功"| Success["failures = 0<br/>emit ok"]
    Chain -->|"失败"| Fail["log error<br/>emit 失败<br/>pending 回填<br/>retryLater()"]
    Fail --> Backoff["min(retryMs * 2^failures, 60000)"]
    Backoff --> Fire
```

**图表源码**
- [storage.ts:320-400](file://src/agent-host/storage.ts#L320-L400)
- [storage.ts:205-213](file://src/agent-host/storage.ts#L205-L213)

### 写结果可观测性：LogFn、StorageWriteOutcome 与根观察者

写入结果有三条并行通道，职责不同：

| 通道 | 类型 | 粒度 | 典型用途 |
| --- | --- | --- | --- |
| `LogFn` | `(level, message) => void` | 文本日志 | 迁移、损坏、`Could not write` |
| `JsonFile.onWrite` | `(StorageWriteOutcome) => void` | 单个文件 | 组件只关心自己的状态文件 |
| `observeStorageWrites(rootDir, listener)` | 返回退订函数 | 某个根目录下所有状态文件 | 宿主统一判断「是不是磁盘满」并提示用户 |

`StorageWriteOutcome` 的形状是 `{ file, ok, error? }`。根观察者按路径归属过滤：只有位于注册根目录之内的写入才会送达，避免多个宿主（例如测试中并行实例）互相串扰。若通过 `writeFile` 注入了自定义写盘函数，`JsonFile` 会额外补一次通知，保证观察者不会因为绕过默认实现而失明；默认实现本身已经在 `writeFileAtomic` 内通知，不会重复上报。

**本节源码**
- [storage.ts:66-145](file://src/agent-host/storage.ts#L66-L145)
- [storage.ts:340-380](file://src/agent-host/storage.ts#L340-L380)
- [disk-full.ts:18-22](file://src/agent-host/disk-full.ts#L18-L22)

### 「版本高于当前」时的只读策略

当文件版本大于代码版本时，`JsonFile` 采取**只读且不覆盖**策略：

1. `readOnly = true`，`status = 'newer'`；
2. 记录一条 `warn`：文件名、文件版本、代码版本，并明确「本次运行不保存改动」；
3. `load()` 返回 `empty()`，让应用以空状态继续工作；
4. 之后所有 `save()` 直接返回，不进入 `pending`，也不会触发重试。

选择「运行期只用内存、绝不回写」而不是「尝试降级解读」，是因为新版本可能写入旧版本无法无损表达的字段。一旦旧版本把降级后的结构写回，用户在新版本里的数据就真的丢了。测试用一个 `version: 9` 且带 `future: true` 的文件验证：加载后 `readOnly` 为真，`flush()` 之后文件字节完全未变。

### 为什么迁移必须可单测

迁移被定义为 `(data) => data` 的纯函数，只依赖入参，不读文件、不取时间、不访问日志。这带来三个直接后果：

- 可以在测试里用字面量构造任意跨版本夹具，无需真实磁盘；
- `migrate` 本身可被穷举测试：每一级、缺级、版本过高、版本非法、非对象输入；
- 生产代码与测试共享同一实现，不存在「测试里跑的是另一套迁移」。

工厂函数中 `migrations` 的注释也写明了约定：**每新增一个版本，就在这里加一步迁移，并补一个测试**。

**本节源码**
- [storage.ts:70-105](file://src/agent-host/storage.ts#L70-L105)
- [storage.ts:961-1023](file://src/agent-host/storage.ts#L961-L1023)
- [storage.test.ts:85-116](file://src/agent-host/storage.test.ts#L85-L116)

## 文件清单与归属

下列清单以 `storage.ts` 中的解析器与工厂函数为索引（外加 `prepared.ts` 的一个文件）。未在此列出的路径不作为本页结论；宿主构造阶段注入的其他 store 只列工厂名，确切文件名以对应模块实现为准。

### 由 storage.ts 解析器索引的状态文件

| 文件（相对 `userDataPath`） | 工厂 | 解析器 | 版本 | 迁移 | 去抖 |
| --- | --- | --- | --- | --- | --- |
| `state/projects.json` | `projectsFile` | `parseProjectsFile` | 1 | 无 | 默认 500ms |
| `state/sessions.json` | `sessionsFile` | `parseSessionsFile` | 1 | 无 | 2000ms，`compact` |
| `state/running-sessions.json` | `runningSessionsFile` | `parseRunningSessionsFile` | 1 | 无 | 0 |
| `state/returned.json` | `returnedFile` | `parseReturnedFile` | 1 | 无 | 0 |
| `state/project-mcp.json` | `projectMcpFile` | `parseProjectMcpFile` | 3 | 1→2、2→3 | 0 |
| `state/project-hooks.json` | `projectHooksFile` | `parseProjectHooksFile` | 2 | 1→2 | 0 |
| `state/agents.json` | `agentsFile` | `parseAgentsFile` | 1 | 无 | 默认 500ms |
| `state/agent-updates.json` | `agentUpdatesFile` | `parseAgentUpdatesFile` | 1 | 无 | 默认 500ms |
| `state/agent-processes.json` | `agentProcessesFile` | `parseAgentProcessesFile` | 1 | 无 | 0 |
| `state/agent-providers.json` | `agentProvidersFile` | `parseAgentProvidersFile` | 1 | 无 | 默认 500ms |
| `state/routines.json` | `routinesFile` | `parseRoutinesFile` | 1 | 无 | 默认 500ms |
| `state/acp-registry.json` | `registryListingFile` | `parseRegistryListingFile` | 1 | 无 | 默认 500ms |
| `state/harness-manifest.json` | `harnessManifestFile` | `parseHarnessManifestFile` | 1 | 无 | 默认 500ms |
| `state/prepared-sessions.json` | `preparedFile`（`prepared.ts`） | `parsePreparedFile` | 1 | 无 | 默认 500ms |

「去抖 0」不是疏忽：这些文件记录的是「一旦丢失会导致错误行为」的事实——返回未接收的消息、用户对 MCP 服务器的拒绝、对项目 hooks 的拒绝、正在运行的 agent 进程、正在执行的回合快照。注释给出的理由分别是：退出后可能丢消息、拒绝丢失会导致下次仍然启动或运行、漏记的进程后续宿主无法停止。

**本节源码**
- [storage.ts:2043-2297](file://src/agent-host/storage.ts#L2043-L2297)
- [storage.ts:2299-2397](file://src/agent-host/storage.ts#L2299-L2397)
- [storage.ts:2096-2152](file://src/agent-host/storage.ts#L2096-L2152)
- [prepared.ts:10-53](file://src/agent-host/prepared.ts#L10-L53)

### prepared-sessions.json

`state/prepared-sessions.json` 保存的是「为新建会话预先打开、但尚未被采用或移除」的 agent 会话记录：`agentId`、`acpSessionId`、`cwd` 三个字段。它的价值在**崩溃之后**：新启动的宿主读到上一任留下的记录，可以主动移除这些孤儿会话，而不是让它们永久占用 agent 侧资源。

`PreparedRecords` 负责内存态与落盘的衔接：`load()` 把文件内容当作 leftover，`add`/`remove` 立即触发保存，`takeLeftovers(agentId)` 保证每个 agent 的遗留记录只被交付一次，`flush()` 供退出时收尾。解析时对每条记录做宽松过滤（`agentId` 合法、两个字符串字段存在），不合法条目直接丢弃而不是让整份文件损坏——因为这些记录本身就是「可放弃」的清理线索。

**本节源码**
- [prepared.ts:10-107](file://src/agent-host/prepared.ts#L10-L107)

### 设置类文件：agent 自有配置与 Kettu 状态的区别

`settings-file.ts` 处理的是 **agent 自己的 settings 文件**（例如某个 harness 的配置文件），它刻意没有使用 `JsonFile`：

- 不版本化：文件的主人是 agent，而不是 Kettu，Kettu 不能擅自改结构；
- 读不懂就报错：JSON 无效或顶层不是对象时抛出带有 i18n 文案的错误，而不是「备份后重建」——因为重建会抹掉用户手写的内容；
- 写回整份：读取为对象、修改后整体写回，未触碰的键原样保留；
- 临时文件名带进程号（`<file>.kettu-<pid>.tmp`，权限 `0o600`），写完后 rename 覆盖，成功与失败都会通过 `notifyStorageWrite` 进入同一套观察通道。

一个实现差异值得记录：这里的 rename 是**直接调用**，没有经过 `renameWithRetry`。因此 Windows 上若 agent 配置目录被外部程序占用，设置写入会立即失败，而 `state/*.json` 会获得最多 5 次重试。排障时应把这两类文件区分对待。

与之相对，`host.ts` 中由 `agentOptionsFile`（见 `agent-options.ts`）注入的 state 文件才属于本页的版本化 JSON 体系，遵循 `version + parse + empty` 的规则；测试中 `parseAgentOptionsFile` 被用来验证布尔类选项的 `default`/`true`/`false` 三态、`defaultValue`、`idleOnly`、`indicator` 等元数据在往返后不丢失。

**本节源码**
- [settings-file.ts:1-56](file://src/agent-host/settings-file.ts#L1-L56)
- [agent-options.ts](file://src/agent-host/agent-options.ts)
- [storage.test.ts:24-52](file://src/agent-host/storage.test.ts#L24-L52)

### 项目、脚本、图标与排序、置顶

`state/projects.json` 是 `ProjectsFile`：`version: 1`、`projects: ProjectRecord[]`，以及若干「不属于任何项目」的排序状态。`ProjectRecord` 中与本页直接相关的字段包括：

| 字段 | 含义 | 解析处理 |
| --- | --- | --- |
| `path` / `name` | 项目根目录与显示名 | 必填字符串 |
| `customName` | 名称是否由用户指定（而非目录名推导） | 原样保留 |
| `icon` | 自定义图标（内置图标 + 颜色，或 emoji） | 经 `parseProjectIcon` 归一化 |
| `folders` | 关联的额外本地源目录 | 去空、去重、排除主路径 |
| `scripts` | 项目级一键脚本列表 | 经 `parseProjectScripts` 归一化 |
| `addedAt` / `lastOpenedAt` / `pinnedAt` / `archivedAt` | 时间线 | 必须是有限非负数 |
| `order` | 用户拖动后的位置 | 原样保留 |
| `sessionSort` / `sessionOrder` | 该项目内的会话排序模式与手工顺序 | 由 `isSessionSortMode` 判定 |

文件顶层还保存 `pinnedSessionSort`、`pinnedSessionOrder`、`pinnedProjectOrder`、`noProjectPinnedAt`、`noProjectSessionSort`、`noProjectSessionOrder`，即「置顶分组」与「无项目分组」的排序与置顶状态。排序模式与上限来自 `@shared/agent-host`（`isSessionSortMode`、`isPinnedSessionSortMode`、`MAX_SESSION_ORDER`、`MAX_PINNED_PROJECT_ORDER`），因此非法枚举值不会写进文件。

会话自身的置顶与归档属于另一份文件：`SessionRecord.pinnedAt`、`archivedAt` 保存在 `state/sessions.json` 中；`leftSubSessions` 记录「单独归档时被留在列表里的子会话」，用于恢复时把它们放回原位。

**本节源码**
- [storage.ts:407-464](file://src/agent-host/storage.ts#L407-L464)
- [storage.ts:1029-1180](file://src/agent-host/storage.ts#L1029-L1180)
- [storage.ts:1596-1735](file://src/agent-host/storage.ts#L1596-L1735)
- [project-icon.ts](file://src/shared/project-icon.ts)
- [project-scripts.ts](file://src/shared/project-scripts.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)

### Agent 账号、选项与模型服务商绑定

| 文件 | 内容 | 解析要点 |
| --- | --- | --- |
| `state/agents.json` | 每个 agent 最近一次上报的账号、限额、`initialize` 能力快照、是否由 Kettu 交付 API key、登录方式 | 账号 `kind` 只能是 `account`/`api_key`/`external`/`gateway`；限额状态为 `ok`/`warning`/`reached`；不合法项被丢弃而不是让整份文件损坏 |
| `state/agent-providers.json` | 每个 agent 的第三方模型服务商绑定（主模型、快/子代理模型、上下文窗口）、默认选择（官方或某服务商） | 顶层形状不合法会返回错误字符串并触发损坏恢复；重复的 `providerId` 只保留第一个 |
| `state/agent-updates.json` | 每个 agent 最近一次更新检查的结果、被用户跳过的版本、最近一次启动的版本 | 缺失 `attemptedAt` 的旧文件用 `checkedAt` 兜底 |
| `state/agent-processes.json` | 尚未被观察到退出的 agent 进程（`pid`、`startedAt`、`seenAt`） | 去抖 0，避免漏记 |

`agent-providers.json` 在解析时还会**主动丢弃**旧版本可能残留的终端相关字段，只保留纯静态直写配置（`enabled`、`backedUp`），这属于「解析即归一化」而非版本迁移——因为文件的 `version` 没有变化，只是字段集合收窄。

**本节源码**
- [storage.ts:683-775](file://src/agent-host/storage.ts#L683-L775)
- [storage.ts:1855-2000](file://src/agent-host/storage.ts#L1855-L2000)
- [storage.ts:2299-2397](file://src/agent-host/storage.ts#L2299-L2397)
- [agent-providers.ts](file://src/shared/agent-providers.ts)

### Routines、Bot 交付与 Marketplace/MCP 状态

**Routines**：`state/routines.json` 保存例程列表。解析器对每个字段做严格校验（ID 格式、名称/提示词长度、选项数量与长度、触发器必须是 `schedule`、权限范围、时间限制、保留的运行会话数、只读根目录条数与长度且不得含 `\0`），任何一个例程不合法就整份文件判为损坏并走恢复流程——这是与「宽松丢弃」相反的取舍，因为一个半可信的例程可能按错误时间或错误权限自动运行。

**Bot 交付**：Bot 相关状态没有独立文件，而是嵌在会话索引里。`SessionRecord` 的字段包括 `bot`（`BotSessionRef`，经 `botRefOf` 校验）、`botContext`、`botDelivery`（经 `parseBotDelivery` 校验后才保留）、`botModeChosen`、`botTurnRestore`。解析时 `parseBotDelivery` 返回空则整个字段被丢弃，会话本身仍保留。这保证了「交付进度」这类跨主机协作信息即使被污染，也不会污染整个会话索引。

**Marketplace / MCP 状态**：`state/project-mcp.json` 与 `state/project-hooks.json` 是按文件夹路径键索引的「授权答案库」，两者都有真实的版本迁移：

| 文件 | 迁移 | 原因 |
| --- | --- | --- |
| `project-mcp.json` v1→v2 | 把按键名保存的 `use`/`skip` 搬到 `named` | 仓库可以在命令不变的情况下改变行为，按名授权不再安全 |
| `project-mcp.json` v2→v3 | 把旧的摘要答案搬到 `earlier`，`servers` 清空 | 旧摘要没有包含变量与请求头的值，而它们会改变实际运行内容 |
| `project-hooks.json` v1→v2 | 把每个文件夹的值包成 `{ 'claude-code': value }` | 过去答案只属于 Claude Code，现在每个 harness 各自保存 |

两个文件的解析都采用「单条答案不合法就丢弃该条」的策略：丢掉一条只会导致下次再问一次，而不会阻止应用启动。

除上述两个文件外，宿主还从 `userDataPath` 注入了一批与目录、市场、MCP 路由相关的 store（`catalogFile`、`bundlesFile`、`skillsCatalogFile`、`answersFile`、`toolsFile`、`seenMcpFile`、`suggestionsFile` 等），以及 `state/mcp-calls` 目录用于 MCP 调用记录。它们的确切文件名由各自模块决定，本页不据名称推定路径。

**本节源码**
- [storage.ts:776-892](file://src/agent-host/storage.ts#L776-L892)
- [storage.ts:935-960](file://src/agent-host/storage.ts#L935-L960)
- [storage.ts:973-1023](file://src/agent-host/storage.ts#L973-L1023)
- [storage.ts:1736-1783](file://src/agent-host/storage.ts#L1736-L1783)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [bots.ts](file://src/shared/bots.ts)
- [routines.ts](file://src/shared/routines.ts)
- [host.ts:1323-1400](file://src/agent-host/host.ts#L1323-L1400)
- [host.ts:1472-1500](file://src/agent-host/host.ts#L1472-L1500)
- [host.ts:3138-3140](file://src/agent-host/host.ts#L3138-L3140)

### A 股相关状态：本页只覆盖 parseStockMemory 参与的那一部分

A 股的**股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘**，保存在**工作区根目录或用户数据目录**下的本地 JSON/Markdown 文件中，由主进程的文件仓库读写（`src/main/ashare-stocks.ts`、`src/main/ashare-actions.ts`，以及 `src/agent-host/ashare/` 下的 agent 侧逻辑）。它们**不存在远端服务**，也不经过本章的 `JsonFile` 版本机制，本页**不修改、不描述也不约束**这些文件的格式。

本章与 A 股唯一的接触点是：`storage.ts` 从 `@shared/stock-memory` 引入 `parseStockMemory`，并在解析 `state/sessions.json` 时，若某条会话带有 `stockMemory` 字段，就用它做一次归一化，同时保留可选的 `stockMemoryRevision` 字符串。也就是说：

- **归属**：这是「会话索引里的一个附属快照」，与会话标题、分支、置顶时间同级；
- **职责**：`storage.ts` 只负责「这份快照能否安全读回」，不定义其业务含义，也不负责档案/预案/论点/摘要的正式读写；
- **边界**：若要改动股票记忆的数据结构，应改 `stock-memory.ts` 与主进程文件仓库，而不是改本章的版本迁移。

所有涉及研究数据的输出都**仅存在于本地文件，不构成投资建议**。

**本节源码**
- [storage.ts:1-3](file://src/agent-host/storage.ts#L1-L3)
- [storage.ts:471-475](file://src/agent-host/storage.ts#L471-L475)
- [storage.ts:1665-1675](file://src/agent-host/storage.ts#L1665-L1675)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)

## 完整示例：一次 v1→v2 迁移与损坏文件恢复

下面用一个假想的 `state/notes.json` 说明「一份完整配置」应当包含什么，以及它在三种输入下的行为。示例不引入仓库中不存在的文件，只复用 `notes` 这个名字便于叙述。

### 配置清单

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| `file` | `<userDataPath>/state/notes.json` | 由工厂函数用 `path.join(userDataPath, 'state', 'notes.json')` 构造 |
| `version` | `2` | 当前代码只理解 v2 |
| `migrations` | `{ 1: 步骤一 }` | 步骤一：把 v1 的 `list: string[]` 改写为 `notes: { text: string }[]`，并移除 `list` |
| `parse` | 校验 `notes` 为对象数组且每项 `text` 为非空字符串 | 失败返回中文原因字符串 |
| `empty` | `{ version: 2, notes: [] }` | 注意 `version` 必须是 2，否则下次启动会被误判为旧文件 |
| `log` | 宿主统一日志 | 迁移与损坏都会落在同一通道 |
| `debounceMs` | `500`（缺省即可） | 该文件变更不频繁 |
| `retryMs` | `5000`（缺省即可） | 首次失败 5s 后重试，之后 10s、20s……上限 60s |
| `now` | 真实时钟（生产） | 测试中注入固定时刻以断言备份文件名 |

### 情形一：正常的 v1 文件

1. `load()` 读到 `{ "version": 1, "list": ["a"] }`；
2. `JSON.parse` 成功，`migrate` 返回 `{ kind: 'ok', from: 1, data: { version: 2, notes: [{ text: 'a' }] } }`；
3. `parse` 通过，`status` 置为 `migrated`；
4. 打印一条 `info`：「Migrated notes.json from version 1」；
5. 调用 `save(parsed)`，500ms 后（或退出时 `flush`）把 v2 内容写回，旧文件被 rename 替换。

由此得到一条重要性质：**迁移结果会在下一次安静窗口自动落盘**，无需用户操作；即使进程在落盘前崩溃，下次启动也只是重复一次同样的迁移，因为迁移是幂等的纯函数。

### 情形二：文件损坏（JSON 截断或校验失败）

1. 读到不完整文本，`JSON.parse` 抛错，`load()` 调用 `recover('it is not valid JSON')`；
2. `corruptName(file, now())` 生成 `notes.json.corrupt-2026-10-20T12-00-00-000Z.json`（ISO 时间中的 `:` 与 `.` 被替换为 `-`，保证在 Windows 上也是合法文件名）；
3. 旧文件被 rename 到该备份名，`status = 'corrupt'`，`backupPath` 记录备份位置；
4. 打印 `error`：「notes.json could not be read (...); it was moved to ... and Kettu started from an empty state」；
5. 返回 `empty()`，应用以空状态启动，下一次 `save` 会创建一个全新的 v2 文件。

「校验失败」走的是完全相同的路径：当 `parse` 返回字符串时，reason 就是那条字符串，而不是「不是 JSON」。这解释了为什么排障时应当先看日志里的括号内容，再决定是修 JSON 还是修字段。

### 情形三：文件来自更高版本

1. `migrate` 返回 `{ kind: 'newer', version: 3 }`；
2. `readOnly = true`，`status = 'newer'`；
3. 打印 `warn`：「notes.json has version 3, newer than this app understands (2); it is left untouched and changes are not saved this run」；
4. 返回 `empty()`；此后所有 `save` 静默丢弃，`flush` 不会改写文件。

**本节源码**
- [storage.ts:83-105](file://src/agent-host/storage.ts#L83-L105)
- [storage.ts:207-320](file://src/agent-host/storage.ts#L207-L320)
- [storage.ts:320-400](file://src/agent-host/storage.ts#L320-L400)
- [storage.test.ts:142-200](file://src/agent-host/storage.test.ts#L142-L200)

```mermaid
sequenceDiagram
    participant App as "调用方"
    participant JF as "JsonFile"
    participant FS as "文件系统"
    participant Log as "LogFn"
    participant Obs as "根观察者"

    App->>JF: load()
    JF->>FS: readFile(file)
    FS-->>JF: v1 文本
    JF->>JF: migrate(v1 -> v2)
    JF->>JF: parse(data)
    JF->>Log: info "Migrated ... from version 1"
    JF->>JF: save(parsed) 去抖 500ms
    JF->>FS: 写 file.tmp 并 sync
    JF->>FS: rename(file.tmp, file)
    JF->>Obs: { file, ok: true }

    App->>JF: load() 损坏文件
    JF->>FS: readFile(file)
    FS-->>JF: 截断文本
    JF->>JF: recover("not valid JSON")
    JF->>FS: rename(file, file.corrupt-时间戳.json)
    JF->>Log: error "could not be read"
    JF-->>App: empty()
```

**图表源码**
- [storage.ts:262-320](file://src/agent-host/storage.ts#L262-L320)
- [storage.ts:166-180](file://src/agent-host/storage.ts#L166-L180)
- [storage.test.ts:181-200](file://src/agent-host/storage.test.ts#L181-L200)

## 磁盘满：从错误码到用户可见提示

`disk-full.ts` 是一个不依赖任何存储实现的小模块，只回答一个问题：**这个错误是不是「没空间了」**。

### 识别规则

| 层次 | 判据 |
| --- | --- |
| 字符串 | `ENOSPC`、`EDQUOT`、`SQLITE_FULL`，以及多语言人类可读文本：「no space left on device」「not enough space on (the) disk」「there is not enough space on the disk」「database or disk is full」「disk (is) full」 |
| 错误对象 `code` | 字符串且属于 `{ ENOSPC, EDQUOT }` |
| 线程库专有 | `code === 'full'` 且 `name` 为 `ThreadStoreError` 或 `ThreadDbError` |
| SQLite 扩展码 | `errcode` 为数字且低 8 位等于 13（`SQLITE_FULL`） |
| 消息文本 | `message` 命中上述文本模式 |
| 因果链 | 沿 `cause` 向下最多 **6 层**；遇到自引用立即停止 |

6 层上限的作用是防止异常链成环或异常深导致判定本身成为故障源；`record.cause === current` 的自引用检查是同一目的的兜底。

```mermaid
flowchart TD
    Start(["isDiskFullError(error)"]) --> Loop{"depth < 6 且值非空?"}
    Loop -->|"否"| False["返回 false"]
    Loop -->|"是"| Type{"类型"}
    Type -->|"string"| Text["isDiskFullText"]
    Type -->|"非对象"| False
    Type -->|"对象"| Code{"code 属于 ENOSPC/EDQUOT?"}
    Code -->|"是"| True["返回 true"]
    Code -->|"否"| Thread{"code == full 且 name 为线程库错误?"}
    Thread -->|"是"| True
    Thread -->|"否"| Errcode{"errcode & 0xff == 13?"}
    Errcode -->|"是"| True
    Errcode -->|"否"| Msg{"message 命中文本模式?"}
    Msg -->|"是"| True
    Msg -->|"否"| Cause{"cause 与自身相同?"}
    Cause -->|"是"| False
    Cause -->|"否"| Next["current = cause，depth++"]
    Next --> Loop
```

**图表源码**
- [disk-full.ts:1-55](file://src/agent-host/disk-full.ts#L1-L55)

### 写出失败时发生了什么

一次失败的写入在 `JsonFile` 中留下四个可观察事实：

1. **旧文件完好**：`writeFileAtomic` 只在最后一步 rename，失败路径会删除 `.tmp`，正式文件从未被截断。这就是「写入未发生」的确切含义——不是「可能写了一半」，而是「一个字节都没变」。
2. **数据仍在内存**：`pending ??= data` 让待写内容保留，`retryLater()` 按指数退避重试。
3. **日志可见**：`error` 级日志形如 `Could not write <绝对路径>: <错误消息>`。
4. **观察者可见**：`StorageWriteOutcome` 以 `ok: false` 携带原始 `error` 送达 `onWrite` 与根观察者，宿主可据此用 `isDiskFullError` 区分「磁盘满」与「权限/占用」等其他原因。

宿主在启动时对 `userDataPath` 注册了根观察者，注释明确其目的是「监听 `sessions.json`、`agent-processes.json` 等状态文件上的 ENOSPC」。因此用户可见提示的链路是：写失败 → `notifyStorageWrite` → 根观察者 → 宿主通知层。提示应同时说明两件事：**这次改动没有落盘**，以及**释放空间后会自动重试**（退避上限 60 秒）。

需要特别提醒的是：磁盘满时**不是单一文件失败**。同一个根目录下的所有状态文件、以及线程数据库的写入都会失败，`SQLITE_FULL` 也会被同一函数识别。因此提示应当是全局性的，而不是「某个文件保存失败」。

**本节源码**
- [storage.ts:146-180](file://src/agent-host/storage.ts#L146-L180)
- [storage.ts:340-390](file://src/agent-host/storage.ts#L340-L390)
- [disk-full.ts:18-55](file://src/agent-host/disk-full.ts#L18-L55)
- [host.ts:2724-2732](file://src/agent-host/host.ts#L2724-L2732)
- [storage.test.ts:251-320](file://src/agent-host/storage.test.ts#L251-L320)

## 并发与一致性

### 同一进程内的读者与写者

- 写者之间**严格串行**：所有写入都挂在同一条 `writing` Promise 链上，前一次 `sync` 完成之前不会开始下一次。
- 读者不受写者影响：`load()` 只读正式文件，不读 `.tmp`，因此永远看不到「写了一半」的内容。
- 去抖窗口内的多次 `save` 合并为一次写，只有最后一个值会落盘——这正是去抖的语义，不是缺陷。

### 跨进程与半写状态

| 场景 | 实际行为 | 影响 |
| --- | --- | --- |
| 崩溃发生在写 `.tmp` 期间 | 正式文件未变，`.tmp` 残留 | 数据回到上一次成功写入；残留文件不影响加载，但会占空间，可安全删除 |
| 崩溃发生在 rename 之后 | 新内容完整生效 | 无损失 |
| 崩溃发生在去抖窗口内 | `pending` 从未落盘 | **最后一次改动丢失**，见下节取舍 |
| 两个进程同时写同一文件 | 没有文件锁；各自用固定的 `<file>.tmp` | rename 是最后写者胜；固定临时名可能互相覆盖，因此不鼓励双实例共享同一 `userDataPath` |
| 损坏恢复时 rename 失败 | `recover` 未捕获 rename 异常 | 加载阶段直接抛错，属于应当被看见的启动故障，而不是静默重建 |

### Windows 上被占用的文件

`renameWithRetry` 针对 `EPERM`/`EACCES`/`EBUSY` 做最多 5 次、总时长约 500ms 的重试，覆盖杀毒软件扫描、索引器、编辑器临时持有句柄的典型窗口。超过这个窗口仍失败时：

- 写入记为失败，`pending` 保留，走指数退避；
- 用户会看到 `Could not write` 日志与失败通知；
- 旧文件保持完整。

如前所述，`settings-file.ts` 的 `writeTextAtomic` 没有走这条重试路径，这是排障时需要区分的第二个写入家族。

### 去抖窗口内崩溃：一个显式的取舍

| 文件 | 去抖 | 最坏情况下的损失 |
| --- | --- | --- |
| `sessions.json` | 2000ms | 丢失最近 2 秒内的会话元数据变更（标题、置顶、分支等） |
| `projects.json`、`agents.json`、`routines.json` 等 | 500ms | 丢失最近 0.5 秒内的配置变更 |
| `returned.json`、`project-mcp.json`、`project-hooks.json`、`agent-processes.json`、`running-sessions.json` | 0 | 提交后立即写，几乎不丢 |

这个取舍的理由是写放大：`sessions.json` 的任何一条会话变化都会重写整份索引，若每次变更都同步刷盘，在会话数量大时会显著拖慢 UI 线程侧的调用方。用一个 2 秒窗口把 N 次变更合并成 1 次 `fsync + rename`，是这里最重要的一处性能设计；而对「丢了会导致错误行为」的事实（如用户刚点的「拒绝启动该 MCP 服务器」），则明确选择 0 去抖。

配合 `serializeRaw` 与 `compact`，`sessions.json` 的写路径还能进一步降低开销：前者允许调用方提供「局部增量序列化」的完整 JSON 文本，跳过整棵对象的 `JSON.stringify`；后者去掉缩进，减少字节数。两者都不改变原子性——文本仍由 `writeFileAtomic` 落盘，末尾仍补换行。

**本节源码**
- [storage.ts:215-400](file://src/agent-host/storage.ts#L215-L400)
- [storage.ts:2137-2210](file://src/agent-host/storage.ts#L2137-L2210)
- [storage.ts:146-165](file://src/agent-host/storage.ts#L146-L165)
- [settings-file.ts:38-56](file://src/agent-host/settings-file.ts#L38-L56)
- [storage.test.ts:320-420](file://src/agent-host/storage.test.ts#L320-L420)

## 排障指南

### 症状一：日志出现 `could not be read`

**日志形态**：`<文件名> could not be read (<原因>); it was moved to <备份名> and Kettu started from an empty state`。

**定位步骤**：

1. 在 `userData/state/` 下找 `*.corrupt-*.json`，文件名中的时间戳就是出事时刻；
2. 看括号里的原因：`it is not valid JSON` 是语法损坏；`missing or invalid version` 是版本字段坏了；其他文本来自该文件自己的 `parse`，说明是字段级不合法；
3. 用 JSON 校验器打开备份，确认是「整份截断」还是「个别字段类型错了」；
4. 若只是个别字段错，修好字段、保留 `version`，按「手工修复」流程放回；若整份截断，通常只能接受重建，并从 `.corrupt` 文件中人工抢救需要的条目。

### 症状二：日志出现 `newer than this app understands`

**含义**：这台机器上的应用比写入该文件的版本旧。**不要**通过删文件来解决，那会丢掉新版本写入的数据。

**定位步骤**：

1. 确认是否降级过应用，或 `userDataPath` 是否被新旧两个版本共享；
2. 若必须用旧版本继续工作，先把整个 `state/` 目录复制一份作为备份；
3. 用新版本打开一次，或手工把 `version` 改成旧版本能理解的值（仅当确认新字段可丢弃时），再启动旧版本；
4. 旧版本运行期间**不会**写这个文件，所以这期间的所有改动都不会保存——这是设计使然，应在操作前告知用户。

### 症状三：文件被重置 / 设置为默认值

**区分两个家族**：

| 家族 | 表现 | 处理 |
| --- | --- | --- |
| `state/*.json` | 出现 `.corrupt-*` 备份，`status` 曾为 `corrupt` | 从备份抢救数据；若备份不存在，说明文件是被删除而非损坏，检查是否有外部清理工具 |
| agent 自有 settings | 抛错「不是 JSON 对象」等 i18n 文案，文件**未被改动** | 手工修正 JSON；Kettu 不会覆盖读不懂的配置 |

若 `agent-options` 类文件表现为「选项回到默认」，优先检查该 state 文件是否在启动时被判为损坏并重建——日志里一定有一条 `could not be read`。

### 症状四：改动没有落盘

**定位步骤**：

1. 看是否有 `Could not write <path>: <message>`；
2. 看 `flushWritten()` 的返回值（退出路径会用到）；
3. 检查目标目录是否可写、是否被其他进程以独占方式打开（Windows 上尤其常见）；
4. 检查同目录是否有 `<file>.tmp` 残留：有则说明上次写入在 rename 前失败，残留可安全删除；
5. 若多个文件同时失败，用 `isDiskFullError` 判断是否为磁盘满。

### 症状五：磁盘满导致所有写入失败

**定位步骤**：

1. 日志中同时出现 `ENOSPC`（文件）与 `SQLITE_FULL`（线程库），说明是整机/整卷空间耗尽，而非单文件问题；
2. 释放空间后无需重启：失败的数据仍在 `pending`，退避定时器会在下一个窗口重试（上限 60 秒）；
3. 若已退出应用，`pending` 随进程消失，只能依赖最后一次成功写入的内容；
4. 检查 `.tmp` 与 `.corrupt-*` 是否堆积——它们本身也可能占用可观空间。

### 手工修复的安全流程

1. **先停应用**，避免修复过程中被 rename 覆盖；
2. **整目录备份** `userData/state/`（这是本页设计目标的直接收益：拷贝即备份）；
3. 从 `.corrupt-*` 中取一份副本到工作区，**不要**直接编辑备份本身；
4. 修正 JSON，确认顶层是对象、`version` 为不超过当前代码版本的正整数；
5. 用「写临时文件 → rename」的方式放回（多数编辑器的原地保存也能满足，但务必避免「先清空再写」）；
6. 启动并检查日志：期望看到 `Migrated ...` 或没有任何异常，而不是新的 `could not be read`；
7. 确认应用能正常列出既有数据后，再删除多余备份。

**本节源码**
- [storage.ts:262-320](file://src/agent-host/storage.ts#L262-L320)
- [storage.ts:166-180](file://src/agent-host/storage.ts#L166-L180)
- [settings-file.ts:11-36](file://src/agent-host/settings-file.ts#L11-L36)
- [disk-full.ts:24-55](file://src/agent-host/disk-full.ts#L24-L55)

## 测试策略

### storage.test.ts 的覆盖点

`storage.test.ts` 用 `mkdtemp` 建立临时目录，按四组展开：

| 组 | 覆盖点 |
| --- | --- |
| `migrate` | 从 v1 逐级跑到 v3；当前版本数据原样返回；`newer`（文件版本更高）；非对象、缺 `version`、`1.5` 等非法输入；缺失中间步骤报 `no migration from version 1` |
| `writeFileAtomic` | 自动创建目录且不残留临时文件；第二次写入后目录里只有一个文件；写失败时旧内容保持 |
| `JsonFile` | 文件缺失返回 `empty` 且 `status = 'missing'`；去抖窗口内多次保存合并为一次；窗口到期自动写；损坏文件被改名、日志、`backupPath` 与时间戳格式；校验失败同样算损坏；`flushWritten` 的 true/false；失败后自动重试成功；更高版本文件被只读保护；ENOSPC 同时送达 `onWrite` 与根观察者且不串到其他根；`serializeRaw` 跳过 `JSON.stringify` 并保留末尾换行且仍原子落盘；分级 `delayMs` 的缩短/不推迟/`flush` 立即落盘 |
| 宿主文件 | 会话索引往返与路径断言；逐字段校验（`titleSource`、`agentId`、`origin` 等）；限额续跑的 `continuesAt` 三态；`cancelledLimit` 的合法/畸形；`leftSubSessions`；`earlier`/`carry`；Bot 等待消息的 `level`；队列 `from` 与完成报告元数据；`agent-options` 的布尔三态与元数据 |

### 如何构造跨版本迁移夹具

推荐两种方式，都基于「迁移是纯函数」这一事实：

1. **直接测 `migrate`**：写一个字面量 `raw`（例如 `{ version: 1, list: ['a'] }`）与一张 `migrations` 表（v1 步骤把 `list` 转成 `items`，v2 步骤删除 `list`），断言 `{ kind: 'ok', from: 1, data: {...} }`。这样无需文件系统，测试执行快、失败信息精确。
2. **测工厂产出**：在临时目录用 `JsonFile` 加载一份旧格式文件，断言 `status === 'migrated'`，并断言迁移后落盘内容。为排除时间影响，注入 `now: () => Date.UTC(...)`，使损坏备份名可预测；`vi.waitFor` 用来等待 `sync` 完成，避免在忙碌的 CI 上误报。

对于「没有历史格式」的文件（多数 `version: 1`），迁移表是空对象；**新增版本时才加入第一级迁移并同时补一个测试**，是仓库内明确写下的约定。

### sqlite.test.ts 的位置

`sqlite.test.ts` 与 `storage.test.ts` 同处 `src/agent-host`，是线程数据库侧的测试入口，覆盖消息存储、分页与查询等行为，不属于本页的版本化 JSON 面；其细节归入线程数据库章节。两侧唯一共享的判定是 `disk-full.ts`——因此磁盘满相关用例只需在其中一侧验证「错误识别」，另一侧验证「识别后如何反应」。跨版本迁移夹具不应放进 `sqlite.test.ts`，因为「版本 + 迁移」这套机制只在 `JsonFile` 上存在。

**本节源码**
- [storage.test.ts:85-116](file://src/agent-host/storage.test.ts#L85-L116)
- [storage.test.ts:118-140](file://src/agent-host/storage.test.ts#L118-L140)
- [storage.test.ts:142-420](file://src/agent-host/storage.test.ts#L142-L420)
- [storage.test.ts:424-620](file://src/agent-host/storage.test.ts#L424-L620)
- [sqlite.test.ts](file://src/agent-host/sqlite.test.ts)

## 性能取舍

| 设计 | 收益 | 代价 / 缓解 |
| --- | --- | --- |
| 整份重写 | 逻辑简单，读路径无需增量合并 | 写放大；用去抖合并、`compact` 与 `serializeRaw` 缓解 |
| 每次写都 `sync` | 崩溃时不会留下「已 rename 但内容仍在页缓存」的窗口 | 每次写入多一次刷盘；靠合并写把频次压下来 |
| 去抖 2 秒（会话索引） | 大量小变更合并为一次写 | 崩溃可能丢最近 2 秒；关键事实改用 0 去抖 |
| 指数退避重试 | 瞬时占用、权限抖动可自愈 | 磁盘满时会持续重试；靠 60 秒上限与用户提示收敛 |
| 损坏即改名重建 | 应用永远能启动，不会卡在坏文件上 | 需要用户从 `.corrupt-*` 人工抢救；因此日志必须写清备份名 |
| 更高版本只读 | 绝不破坏新版本数据 | 旧版本本次运行的改动全部不保存，必须在提示中说明 |

除 `sessions.json` 外，其余状态文件的体积通常在 KB 级，去抖 500ms 已足够；`running-sessions.json` 额外限制最多 200 条并按会话 ID 去重合并，避免异常情况下无限增长。`projects.json` 在解析阶段对 `folders` 做去空去重、对 `sessionOrder` 等数组做去重，既减少字节数，也避免后续逻辑处理重复项。

**本节源码**
- [storage.ts:2096-2170](file://src/agent-host/storage.ts#L2096-L2170)
- [storage.ts:320-400](file://src/agent-host/storage.ts#L320-L400)
- [storage.ts:1029-1180](file://src/agent-host/storage.ts#L1029-L1180)

## 结论

agent-host 的版本化 JSON 层建立在一个很小的不变量集合上：

1. **一份文件一个版本号，升级由纯函数逐级完成**——因此可测、可推理、可跨版本搬运；
2. **写入 = 临时文件 + `fsync` + `rename`**——因此「失败即未发生」，永远不会留下半份文件；
3. **读取 = 解析 → 迁移 → 校验**，任何一步失败都把旧文件改名保存并从空状态继续，应用不会因一份坏配置而无法启动；
4. **写入被去抖、串行化并指数退避**，用可控的「最后一小段改动可能丢失」换取写放大与 UI 抖动的大幅下降，而对不可丢失的事实使用零去抖；
5. **失败可观测**：`LogFn`、`onWrite` 与按根目录过滤的观察者三条通道，加上 `isDiskFullError` 的统一判定，使「磁盘满」这类全局故障能被识别为全局故障。

它与线程数据库的分工是清晰的：SQLite 承担体量、分页、搜索与事务，JSON 承担索引、配置、授权答案与可读可备份的状态；两者通过 `disk-full.ts` 共享同一套故障词汇。A 股的股票档案、交易预案、研究论点、研究摘要等研究数据始终保存在工作区根目录或用户数据目录的本地文件中，由主进程文件仓库读写，本章只在会话索引里保留一份经 `parseStockMemory` 归一化的记忆快照，**不定义也不修改其格式**。所有这些研究数据**仅存在于本地文件，不构成投资建议**。

**本节源码**
- [storage.ts:1-400](file://src/agent-host/storage.ts#L1-L400)
- [disk-full.ts:1-55](file://src/agent-host/disk-full.ts#L1-L55)
- [prepared.ts:10-53](file://src/agent-host/prepared.ts#L10-L53)
- [storage.test.ts:85-420](file://src/agent-host/storage.test.ts#L85-L420)