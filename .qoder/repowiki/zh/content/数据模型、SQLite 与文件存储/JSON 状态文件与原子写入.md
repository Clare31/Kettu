# JSON 状态文件与原子写入

<cite>
**本文引用的文件**
- [storage.ts](file://src/agent-host/storage.ts)
- [storage.test.ts](file://src/agent-host/storage.test.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [validate.ts](file://src/agent-host/validate.ts)
- [ashare/memory.ts](file://src/agent-host/ashare/memory.ts)
- [json-file.ts](file://src/main/json-file.ts)
- [settings.ts](file://src/main/settings.ts)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [projects.ts](file://src/agent-host/projects.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [routines.json](file://src/shared/locales/zh-CN/routines.json)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [状态目录与文件清单](#状态目录与文件清单)
   - [会话记录中的股票研究摘要](#会话记录中的股票研究摘要)
   - [版本常量、迁移表与文件工厂](#版本常量迁移表与文件工厂)
   - [migrate 的三种结果](#migrate-的三种结果)
   - [writeFileAtomic 的写盘步骤](#writefileatomic-的写盘步骤)
   - [JsonFile 的防抖、串行化与重试](#jsonfile-的防抖串行化与重试)
   - [损坏处理与恢复](#损坏处理与恢复)
   - [写入观察者与磁盘满判定](#写入观察者与磁盘满判定)
   - [设置文件与 A 股配置的独立位置](#设置文件与-a-股配置的独立位置)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [备份与恢复流程](#备份与恢复流程)
10. [新增状态文件的接入步骤](#新增状态文件的接入步骤)
11. [结语](#结语)

## 引言

Kettu 把「应用重启后仍然需要记得的东西」保存在一组本地 JSON 文件里：最近打开的项目、会话索引（含会话关联的股票研究摘要）、正在运行的会话快照、智能体进程表、定时任务、项目级 MCP 与 hooks 授权、智能体服务商绑定等。这些文件不是散落在代码各处的随手写入，而是统一落在用户数据目录的 `state/` 子目录下，由同一套「版本号 + 迁移 + 原子写入 + 防抖 + 重试」的基础设施托管，入口集中在 [storage.ts](file://src/agent-host/storage.ts)。

本章解释四件事：

1. `state/` 目录里都有哪些文件、各自保存什么、版本号是多少；
2. 为什么读取时要先经过 `migrate()`，以及它的三种结果分别意味着什么；
3. `writeFileAtomic()` 如何保证「写一半崩溃也不会破坏旧文件」，以及 Windows 索引器占用句柄时如何重试；
4. `JsonFile<T>` 如何在防抖、失败重试、损坏备份、磁盘满提示之间协作，并给出备份恢复与新增状态文件的接入步骤。

需要强调的是：本章涉及的所有状态文件（包括 A 股相关的股票档案、交易预案、研究论点、研究摘要等研究产物）都是**本地 JSON / Markdown 文件**，位于用户数据目录或工作区根目录，**不存在远端服务**；A 股研究输出仅供研究参考，**不构成投资建议**。

## 项目结构

状态文件的代码分布很集中：

- `src/agent-host/storage.ts`：本章的主角。包含 `migrate()`、`Migration`/`MigrationResult` 类型、`JsonFile<T>` 类、`writeFileAtomic()`、`renameWithRetry()`、写入观察者、损坏文件命名，以及全部 `state/*.json` 的类型、解析器与工厂函数；其中 `parseSessionsFile()` 通过 `parseStockMemory()` 校验会话记录里可选的股票研究摘要。
- `src/shared/stock-memory.ts`：股票研究摘要 `StockMemory` 的类型、长度上限常量（`MAX_STOCK_MEMORY`、`MAX_STOCK_SOURCES`）与校验函数 `validStockSources()`、`parseStockMemory()`，供存储加载、IPC 参数校验、A 股摘要压缩与渲染层共用。
- `src/agent-host/disk-full.ts`：`StorageWriteOutcome` 与磁盘满判定（ENOSPC / EDQUOT / SQLITE_FULL）。
- `src/main/json-file.ts`：主进程侧更早的 JSON 工具，包含 `readJsonFile()`、`quarantineFile()`、带 `mode` 的 `writeFileAtomic()` 与 `JsonFileWriter`；`settings.json` 由它写入。
- `src/main/settings.ts`：`SettingsStore`，负责 `settings.json` 的读取、校验、隔离与原子写入。
- `src/main/ashare-stocks.ts`：A 股配置 `ashare-stocks-config.json` 的读写，位于用户数据目录根（不在 `state/` 内）。

下面的目录结构图把「文件放在哪里」与「由谁写入」对应起来：

```mermaid
flowchart TB
    UD["用户数据目录 userDataPath"] --> ST["state 子目录"]
    UD --> SET["settings.json"]
    UD --> AS["ashare-stocks-config.json"]
    ST --> PJ["projects.json 版本 1"]
    ST --> SS["sessions.json 版本 1"]
    ST --> RS["running-sessions.json 版本 1"]
    ST --> RT["returned.json 版本 1"]
    ST --> AG["agents.json 版本 1"]
    ST --> AP["agent-processes.json 版本 1"]
    ST --> PM["project-mcp.json 版本 3"]
    ST --> PH["project-hooks.json 版本 2"]
    ST --> RO["routines.json 版本 1"]
    ST --> AR["acp-registry.json 版本 1"]
    ST --> HM["harness-manifest.json 版本 1"]
    ST --> AU["agent-updates.json 版本 1"]
    ST --> APV["agent-providers.json 版本 1"]
    SET --> SW["SettingsStore 与 JsonFileWriter"]
    AS --> AW["updateConfig 与 writeAtomically"]
    ST --> JF["JsonFile 与 writeFileAtomic"]
```

**图表来源**
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [settings.ts:101-200](file://src/main/settings.ts#L101-L200)
- [ashare-stocks.ts:57-203](file://src/main/ashare-stocks.ts#L57-L203)

**本节来源**
- [storage.ts:1-10](file://src/agent-host/storage.ts#L1-L10)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [json-file.ts:1-60](file://src/main/json-file.ts#L1-L60)
- [settings.ts:101-112](file://src/main/settings.ts#L101-L112)
- [ashare-stocks.ts:57-58](file://src/main/ashare-stocks.ts#L57-L58)

## 核心组件

状态层由五个职责明确的部件组成：

| 组件 | 位置 | 职责 |
| --- | --- | --- |
| `Migration` / `MigrationResult` / `migrate()` | [storage.ts:79-109](file://src/agent-host/storage.ts#L79-L109) | 纯函数式的版本升级与结果分类（`ok` / `newer` / `invalid`） |
| `writeFileAtomic()` | [storage.ts:160-186](file://src/agent-host/storage.ts#L160-L186) | 写 `<file>.tmp` → `sync()` → 重命名覆盖；失败清理临时文件 |
| `renameWithRetry()` | [storage.ts:145-158](file://src/agent-host/storage.ts#L145-L158) | 针对 Windows 索引器占用句柄的 EPERM / EACCES / EBUSY 重试 |
| `JsonFile<T>` | [storage.ts:220-413](file://src/agent-host/storage.ts#L220-L413) | 加载、校验、迁移、防抖保存、失败重试、损坏隔离、写入通知 |
| `observeStorageWrites()` / `notifyStorageWrite()` | [storage.ts:124-143](file://src/agent-host/storage.ts#L124-L143) | 按根目录订阅每一次状态写盘的成败，配合 `StorageWriteOutcome` 汇报 |

此外，`corruptName()`（[storage.ts:210-214](file://src/agent-host/storage.ts#L210-L214)）负责生成跨平台安全的损坏副本文件名，`MAX_RETRY_MS = 60_000`（[storage.ts:205-206](file://src/agent-host/storage.ts#L205-L206)）为失败重试的等待上限。

主进程侧还有一套更简单的 `JsonFileWriter`（[json-file.ts:76-141](file://src/main/json-file.ts#L76-L141)），它只做「防抖 + 原子写 + 重试」，不理解版本号与迁移，专供 `settings.json`、窗口状态、浏览器来源等文件使用。

**本节来源**
- [storage.ts:79-214](file://src/agent-host/storage.ts#L79-L214)
- [json-file.ts:15-141](file://src/main/json-file.ts#L15-L141)
- [disk-full.ts:20-24](file://src/agent-host/disk-full.ts#L20-L24)

## 架构总览

所有 `state/*.json` 都走同一条流水线：调用方拿到一个 `JsonFile<T>` 实例 → `load()` 触发读取、JSON 解析、版本迁移、业务校验 → 内存里修改 → `save()` 进入防抖窗口 → 定时器到期后串行落到 `writeFileAtomic()` → 成功后通过观察者上报 `StorageWriteOutcome`。任何一步失败都不会让「旧文件」消失，而是保留待写值并指数退避重试。

```mermaid
graph TB
    subgraph "调用方"
        HOST["agent-host 宿主与会话管理器"]
        PROJ["Projects 项目列表"]
    end
    subgraph "状态层"
        JF["JsonFile 实例"]
        MIG["migrate 与迁移表"]
        PARSER["parse 校验器"]
    end
    subgraph "落盘层"
        WFA["writeFileAtomic"]
        RWR["renameWithRetry"]
        FS[("本地文件系统")]
    end
    subgraph "可观测性"
        OBS["observeStorageWrites 观察者"]
        DF["disk-full 判定"]
    end
    HOST --> JF
    PROJ --> JF
    JF --> MIG
    JF --> PARSER
    JF --> WFA
    WFA --> RWR
    RWR --> FS
    WFA --> OBS
    OBS --> DF
```

**图表来源**
- [storage.ts:124-186](file://src/agent-host/storage.ts#L124-L186)
- [storage.ts:220-413](file://src/agent-host/storage.ts#L220-L413)
- [projects.ts:1-30](file://src/agent-host/projects.ts#L1-L30)
- [disk-full.ts:1-56](file://src/agent-host/disk-full.ts#L1-L56)

**本节来源**
- [storage.ts:124-413](file://src/agent-host/storage.ts#L124-L413)
- [sessions.ts:2740-2760](file://src/agent-host/sessions.ts#L2740-L2760)

## 详细组件分析

### 状态目录与文件清单

`state/` 目录由各个工厂函数用 `path.join(userDataPath, 'state', '<name>.json')` 拼出，因此其位置固定在用户数据目录之下。下表按「写入紧迫程度」排列，并给出每份文件的版本与防抖策略：

| 文件 | 版本 | 防抖 | 语义 |
| --- | --- | --- | --- |
| `projects.json` | `PROJECTS_VERSION = 1` | 默认 500 ms | 最近打开的项目列表（路径、名称、图标、附加源码目录、置顶/归档、会话排序与项目级脚本），以及「无项目」分组的排序信息 |
| `sessions.json` | `SESSIONS_VERSION = 1` | 2 000 ms，`compact` | 全部会话索引：标题、分支、工作树、置顶/归档、排队提示、权限策略、服务商视图、上次回合状态，以及可选的股票研究摘要 `stockMemory` 与 `stockMemoryRevision` |
| `running-sessions.json` | 1 | 0（立即写） | 当前活跃回合的快照（`sessionId`、`startedAt`、是否等待用户、是否等待后台任务），并记录 `gracefulShutdown` 以区分正常退出与崩溃 |
| `returned.json` | `RETURNED_VERSION = 1` | 0（立即写） | 已写入磁盘、需要呈现给用户的消息集合；关机前刚落下的消息不能丢 |
| `agents.json` | `AGENTS_VERSION = 1` | 默认 500 ms | 各智能体的启用与本地配置入口 |
| `agent-processes.json` | `AGENT_PROCESSES_VERSION = 1` | 0（立即写） | 智能体启动的进程表（`pid`、`startedAt`、`seenAt`），供下一次宿主启动时清理遗留进程；解析时上限 10 000 条 |
| `project-mcp.json` | `PROJECT_MCP_VERSION = 3` | 0（立即写） | 按文件夹记录「该目录声明的 MCP 服务器是否允许启动」，以内容摘要为键；丢失一次拒绝会导致下次错误启动服务器 |
| `project-hooks.json` | `PROJECT_HOOKS_VERSION = 2` | 0（立即写） | 按文件夹、按 harness 记录目录自有配置（hooks、插件、命令、环境变量）的「使用 / 跳过」决定 |
| `routines.json` | `ROUTINES_VERSION = 1` | 默认 500 ms | 定时任务列表；读取失败时用户会看到「已另存为某备份文件」的提示 |
| `acp-registry.json` | `REGISTRY_LISTING_VERSION = 1` | 默认 500 ms | ACP 注册表列表缓存（`readAt` 时间与过滤后的 `agents`） |
| `harness-manifest.json` | `HARNESS_MANIFEST_VERSION = 1` | 默认 500 ms | harness 清单缓存（`readAt`、`payload`、`signature`） |
| `agent-updates.json` | `AGENT_UPDATES_VERSION = 1` | 默认 500 ms | 各智能体的更新检查结果缓存（`agents` 映射） |
| `agent-providers.json` | 1 | 默认 500 ms | 各智能体的第三方服务商绑定（主模型、快速模型、子代理模型、上下文窗口、终端直写开关）与默认选择；`legacyMigrated` 标记旧配置是否已迁移 |

版本常量与迁移表集中在同一段代码里（[storage.ts:961-1035](file://src/agent-host/storage.ts#L961-L1035)），便于「新增一个版本」和「新增一步迁移」总是一起出现。工厂函数从 `projectsFile()` 开始一直排到 `agentProvidersFile()`（[storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)）。

`running-sessions.json` 与 `sessions.json` 的关系值得单独说明：会话管理器维护一个心跳定时器，在有用户回合进行时持续刷新运行快照（[sessions.ts:2650-2660](file://src/agent-host/sessions.ts#L2650-L2660)）；而 `sessions.json` 因为「任何一个会话变化都会重写整份索引」，所以用 2 秒防抖合并写入，并结合增量序列化降低开销（[storage.ts:2153-2170](file://src/agent-host/storage.ts#L2153-L2170)、[sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)）。

另外，`state/agent-options.json` 也是状态目录中的一份索引（`settings.ts` 在迁移智能体注册信息时会读取它，[settings.ts:50-88](file://src/main/settings.ts#L50-L88)），它不在本章的主清单里，但遵守同样的「版本号为 1、解析失败即报错」约定。

**本节来源**
- [storage.ts:900-1035](file://src/agent-host/storage.ts#L900-L1035)
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [sessions.ts:2650-2660](file://src/agent-host/sessions.ts#L2650-L2660)
- [sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)
- [settings.ts:50-88](file://src/main/settings.ts#L50-L88)
- [agent-host.ts:1470-1490](file://src/shared/agent-host.ts#L1470-L1490)
- [routines.json:10-16](file://src/shared/locales/zh-CN/routines.json#L10-L16)

### 会话记录中的股票研究摘要

`sessions.json` 中的每条 `SessionRecord` 除了会话索引字段外，还新增了两个可选字段（[storage.ts:471-473](file://src/agent-host/storage.ts#L471-L473)）：

```ts
stockMemory?: StockMemory
stockMemoryRevision?: string
```

它们的数据结构、长度上限与校验逻辑统一来自 `@shared/stock-memory`（[stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)）：

| 字段 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `ids` | `string[]` | 1–40 项（`MAX_STOCK_SOURCES = 40`）、每项为非空字符串且长度 ≤256、所有 id 互不重复 | 生成该摘要时所选研究来源（来源会话）的 id 列表 |
| `text` | `string` | 去除首尾空白后非空，且长度 ≤16000（`MAX_STOCK_MEMORY = 16000`） | 可编辑的纯文本研究摘要正文 |
| `edited` | `boolean` | 必须为布尔值 | 用户是否手动修订过摘要；`true` 时生成新摘要会保留人工修订作为纠偏 |
| `stockMemoryRevision` | `string`（可选） | 字符串即保留 | 摘要版本号（UUID），用于判断客户端持有的摘要与当前记录是否一致、以及是否需要向股票上下文重新注入 |

**持久化形态与关系**

- 股票研究摘要**不是独立文件**，而是作为每个会话记录的一个可选属性，内嵌在本地 `state/sessions.json` 的 `sessions` 数组中；随会话索引一起走 `JsonFile<SessionsFile>` 的 2 000 ms 防抖、`compact` 与增量序列化流程。它仍属于用户数据目录下的本地 JSON 文件，不存在远端服务；研究摘要是研究输出，不构成投资建议。
- `StockMemory` 的类型别名由 `storage.ts` 直接导入（`import { parseStockMemory, type StockMemory } from '@shared/stock-memory'`，[storage.ts:3](file://src/agent-host/storage.ts#L3)）。`@shared/stock-memory` 是「单一事实来源」：`storage.ts` 用它做加载校验，`validate.ts` 用 `parseStockMemory()` 校验 `sessions.create` 与 `sessions.setStockMemory` 的 IPC 参数（[validate.ts:221-225](file://src/agent-host/validate.ts#L221-L225)、[validate.ts:2745](file://src/agent-host/validate.ts#L2745)、[validate.ts:2848-2855](file://src/agent-host/validate.ts#L2848-L2855)），`ashare/memory.ts` 用 `MAX_STOCK_MEMORY` 限制生成摘要长度（[ashare/memory.ts:59-79](file://src/agent-host/ashare/memory.ts#L59-L79)），渲染层的摘要界面则共用同一组上限常量。
- 会话管理器写入摘要时调用 `setStockMemory()`：先核对 `origin`、`scratch`、归档状态与 `stockMemoryRevision`，再写入 `stockMemory` 并赋予新的 `randomUUID()` 版本号，或删除摘要与版本号；随后触发会话索引保存（[sessions.ts:10260-10278](file://src/agent-host/sessions.ts#L10260-L10278)）。新建会话或接管预备会话时也会在有 `stockMemory` 的情况下写入同样的字段与版本号（[sessions.ts:12700-12701](file://src/agent-host/sessions.ts#L12700-L12701)、[sessions.ts:13736-13739](file://src/agent-host/sessions.ts#L13736-L13739)）。
- 对外摘要 `SessionSummary.stockMemory` 只暴露 `ids`、`revision` 与由记录推导出的 `status`（`synced` / `failed` / `edited` / `pending`），不把正文随会话列表广播（[agent-host.ts:1111-1117](file://src/shared/agent-host.ts#L1111-L1117)、[sessions.ts:3148-3163](file://src/agent-host/sessions.ts#L3148-L3163)）；界面需要正文时通过 `sessions.getStockMemory` 读取。
- 摘要正文会进入股票上下文：`prepareStockContext()` 接收 `memory`（`stockMemory.text`）与 `memoryRevision`（[sessions.ts:3437-3444](file://src/agent-host/sessions.ts#L3437-L3444)），回合开始时比较已发送上下文的 `memoryRevision` 与记录中的 `stockMemoryRevision`，不同则重新注入（[sessions.ts:21294-21296](file://src/agent-host/sessions.ts#L21294-L21296)）。当 `edited` 为真且所选来源包含旧摘要来源时，`researchNotes()` 会把旧摘要作为人工修正并入生成输入（[ashare/memory.ts:40-44](file://src/agent-host/ashare/memory.ts#L40-L44)）。

**加载时的校验与丢弃策略**

`parseSessionsFile()` 在解析每条会话记录时，只有当 `item.stockMemory` 存在时才执行以下处理（[storage.ts:1671-1677](file://src/agent-host/storage.ts#L1671-L1677)）：

1. 用 `parseStockMemory(item.stockMemory)` 校验结构：`ids` 必须是 1–40 个互不重复、非空且长度 ≤256 的字符串；`text` 必须是非空（trim 后）且长度 ≤16000 的字符串；`edited` 必须是布尔值。任何一项不满足都返回 `undefined`。
2. `stockMemoryRevision` 仅在值为字符串时保留。

这里有两个关键设计点：

- **非法摘要只丢摘要，不让整份 `sessions.json` 变「损坏」**：`parseSessionsFile()` 对缺失/非法摘要不会返回错误字符串，因此不会触发整文件的 `recover()` 备份；校验失败的摘要内容被丢弃（解析结果为 `undefined`，等同于没有摘要），会话的其余字段照常加载。这与把 `sessions` 数组本身或会话必需字段判为非法时整文件进入损坏恢复形成对比。
- **可选字段无需升级版本号**：`SESSIONS_VERSION` 仍为 1、`SESSIONS_MIGRATIONS` 仍为空表；旧版 `sessions.json` 没有这两个字段时照常加载，新版本写入时把摘要一并序列化即可，不需要迁移步骤。

`stock-memory.ts` 的校验函数如下（[stock-memory.ts:12-34](file://src/shared/stock-memory.ts#L12-L34)），加载与入口校验共用同一实现，因此磁盘上的旧数据、过期数据或手工改坏的数据都无法绕过长度与形状限制进入内存：

```mermaid
flowchart TD
    Start(["parseStockMemory 接收原始值"]) --> IsObj{"是否为对象"}
    IsObj -->|否| Drop["返回 undefined（丢弃摘要）"]
    IsObj -->|是| Ids{"ids 为 1–40 项、非空且 ≤256、互不重复"}
    Ids -->|否| Drop
    Ids -->|是| Text{"text 为字符串、非空且 ≤16000"}
    Text -->|否| Drop
    Text -->|是| Edited{"edited 为布尔值"}
    Edited -->|否| Drop
    Edited -->|是| Keep["返回 StockMemory: ids/text/edited"]
```

**图表来源**
- [stock-memory.ts:12-34](file://src/shared/stock-memory.ts#L12-L34)
- [storage.ts:1671-1677](file://src/agent-host/storage.ts#L1671-L1677)

**本节来源**
- [storage.ts:471-473](file://src/agent-host/storage.ts#L471-L473)
- [storage.ts:1596-1680](file://src/agent-host/storage.ts#L1596-L1680)
- [storage.ts:2153-2170](file://src/agent-host/storage.ts#L2153-L2170)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [validate.ts:221-225](file://src/agent-host/validate.ts#L221-L225)
- [sessions.ts:3148-3163](file://src/agent-host/sessions.ts#L3148-L3163)
- [sessions.ts:10260-10278](file://src/agent-host/sessions.ts#L10260-L10278)
- [ashare/memory.ts:40-44](file://src/agent-host/ashare/memory.ts#L40-L44)

### 版本常量、迁移表与文件工厂

每份文件都由三部分共同定义：

1. **一个数字常量**（如 `PROJECTS_VERSION = 1`）与该文件类型里写死的 `version` 字面量；
2. **一张迁移表**（`Record<number, Migration>`），键是「源版本」，值是把该版本数据升级到下一版的纯函数；
3. **一个 `parse` 校验器**，接收 `Record<string, unknown>`，返回强类型数据或一段错误说明字符串。

以 `project-mcp.json` 为例，版本从 1 走到 3 有两步迁移（[storage.ts:979-1016](file://src/agent-host/storage.ts#L979-L1016)）：第 1 步把「按服务器名记录」的旧答案搬进 `named` 字段，第 2 步把「摘要未包含变量与请求头值的旧服务器答案」搬进 `earlier` 字段，等待下一次看到该服务器时接管。`project-hooks.json` 的第 1 步则把「只属于 Claude Code 的答案」包进 `claude-code` 这一层，使结构变为「文件夹 → harness → 答案」。这两处迁移都只做数据搬移、不访问文件系统，因此可以在单测里直接调用。

`agent-providers.json` 是一个特殊案例：它的解析器要求 `version` 必须等于当前版本，否则直接返回「形状非法」（[storage.ts:2360-2375](file://src/agent-host/storage.ts#L2360-L2375)）。这是因为该文件尚未产生历史版本，任何版本不符都说明数据来源可疑，交给损坏恢复流程比静默迁移更安全。

工厂函数的形状高度一致（[storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)）：指定 `file`、`version`、`migrations`、`parse`、`empty`、`log`，再按需覆盖 `debounceMs`、`compact`、`serializeRaw`。`projects.json` 的工厂被 `Projects` 类持有（`file: JsonFile<ProjectsFile>`，[projects.ts:20-30](file://src/agent-host/projects.ts#L20-L30)）；`project-mcp.json` 则由一个专门的类包装，构造函数直接接收 `JsonFile<ProjectMcpFile>`（[project-mcp.ts:18-24](file://src/agent-host/project-mcp.ts#L18-L24)）。

**本节来源**
- [storage.ts:961-1035](file://src/agent-host/storage.ts#L961-L1035)
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [projects.ts:1-30](file://src/agent-host/projects.ts#L1-L30)
- [project-mcp.ts:18-30](file://src/agent-host/project-mcp.ts#L18-L30)

### migrate 的三种结果

`migrate(raw, current, migrations)` 是纯函数，签名与返回类型见 [storage.ts:79-109](file://src/agent-host/storage.ts#L79-L109)。它先做形状检查，再按版本号逐级调用迁移步骤，最后给出三种结果之一：

| 结果 | 触发条件 | 调用方的处理 |
| --- | --- | --- |
| `{ kind: 'ok', data, from }` | 文件是对象、`version` 是 ≥1 的整数、且不高于当前版本，所有中间迁移步骤都存在 | 继续交给 `parse`；若 `from` 小于当前版本，说明发生过迁移，`JsonFile` 会记一条日志并立即安排一次保存把新格式写回 |
| `{ kind: 'newer', version }` | 文件版本高于当前应用理解的版本 | 标记 `readOnly = true`，记录警告，返回空状态，本次运行**不覆盖**该文件 |
| `{ kind: 'invalid', reason }` | 不是 JSON 对象、`version` 缺失或不是正整数、或某个中间版本缺少迁移步骤 | 进入损坏恢复：把原文件移到带时间戳的 `.corrupt-*.json`，以空状态启动 |

这三条路径在测试中被逐一覆盖（[storage.test.ts:70-110](file://src/agent-host/storage.test.ts#L70-L110)）：从版本 1 连续迁移到 3 会得到 `from: 1` 且 `data.version === 3`；当前版本的数据原样返回；版本 4 高于当前 3 时返回 `newer`；`{}`、`[]`、`1.5` 与缺少步骤的表都返回 `invalid`，其中缺少步骤时错误信息明确指出「no migration from version N」。

```mermaid
flowchart TD
    Start(["migrate 入口"]) --> IsObject{"是普通对象且非数组"}
    IsObject -->|否| Invalid["invalid: 不是 JSON 对象"]
    IsObject -->|是| HasVersion{"version 是大于等于 1 的整数"}
    HasVersion -->|否| Invalid2["invalid: version 缺失或非法"]
    HasVersion -->|是| Newer{"version 高于当前版本"}
    Newer -->|是| NewerResult["newer: 交给只读处理"]
    Newer -->|否| Loop{"还有下一个版本的迁移步骤"}
    Loop -->|有| Step["执行纯函数 step 并写入 version + 1"]
    Step --> Loop
    Loop -->|没有| Missing{"该版本的步骤存在"}
    Missing -->|否| Invalid3["invalid: 缺少该版本迁移"]
    Missing -->|是| Done["ok: 返回 data 与 from"]
```

**图表来源**
- [storage.ts:79-109](file://src/agent-host/storage.ts#L79-L109)
- [storage.test.ts:70-110](file://src/agent-host/storage.test.ts#L70-L110)

`Migration` 被定义为 `(data: Record<string, unknown>) => Record<string, unknown>`，注释明确写着「Pure, so it can be unit-tested」（[storage.ts:79-80](file://src/agent-host/storage.ts#L79-L80)）。纯函数化带来三个直接好处：

- 迁移逻辑不需要真实文件、不需要临时目录，也不依赖时钟；
- 每一步都返回**新对象**（调用方用展开语法复制后再覆盖 `version`），不会原地篡改输入，测试可以同时断言「输入未变」与「输出正确」；
- 迁移与解析解耦：`migrate` 只保证「结构版本正确」，字段级容错交给 `parse`，职责边界清晰。

**本节来源**
- [storage.ts:79-109](file://src/agent-host/storage.ts#L79-L109)
- [storage.test.ts:67-110](file://src/agent-host/storage.test.ts#L67-L110)

### writeFileAtomic 的写盘步骤

`writeFileAtomic(file, contents)` 位于 [storage.ts:160-186](file://src/agent-host/storage.ts#L160-L186)，其核心思想是「先写一个临时文件，把它真正刷到磁盘，再用重命名一次性替换目标」。重命名在同一文件系统内是原子操作，因此外部观察者只会看到「旧文件」或「新文件」，不会看到写了一半的内容。

```mermaid
flowchart TD
    Start(["writeFileAtomic 开始"]) --> Mkdir["递归创建父目录"]
    Mkdir --> Open["以写入模式打开 file.tmp"]
    Open --> Write["写入 UTF-8 内容"]
    Write --> Sync["handle.sync 刷到磁盘"]
    Sync --> Close["关闭句柄"]
    Close --> Rename["renameWithRetry 覆盖目标文件"]
    Rename --> Ok["notifyStorageWrite 成功"]
    Rename -->|"EPERM / EACCES / EBUSY 且未超过 4 次"| Wait["等待 50 乘 尝试次数 毫秒后重试"]
    Wait --> Rename
    Rename -->|"其他错误或次数用尽"| Cleanup["rm 强制删除临时文件"]
    Write -->|"任意异常"| Cleanup
    Sync -->|"任意异常"| Cleanup
    Open -->|"任意异常"| Cleanup
    Cleanup --> Fail["notifyStorageWrite 失败并抛出"]
```

**图表来源**
- [storage.ts:145-186](file://src/agent-host/storage.ts#L145-L186)

逐步拆解：

1. **写 `<file>.tmp`**：临时文件与目标同目录，保证重命名不会跨设备。写入前先 `mkdir` 父目录，因此首次启动时 `state/` 不存在也不需要额外准备。
2. **`handle.sync()` 落盘**：只调用 `writeFile` 只意味着数据进入了操作系统缓存，断电仍可能丢失；`sync()` 把文件内容真正刷到磁盘后再关闭句柄。
3. **`renameWithRetry()` 覆盖目标**：在 Windows 上，杀毒扫描器或搜索索引器可能短暂持有目标文件的句柄，导致 `rename` 抛出 `EPERM`、`EACCES` 或 `EBUSY`。`RETRYABLE` 集合只包含这三种错误码，最多重试 4 次，等待时间按 `50 × (attempt + 1)` 递增；非瞬时错误（如路径不存在、权限根因）立即抛出，不做无意义的等待。
4. **失败清理临时文件**：无论是打开、写入、同步还是重命名失败，都会执行 `rm(tmp, { force: true })` 并忽略清理本身的错误，再调用 `notifyStorageWrite(file, false, error)` 上报后抛出。下次写入会重新创建临时文件，不会把半截内容误当成有效状态。

主进程侧的 `writeFileAtomic()`（[json-file.ts:41-64](file://src/main/json-file.ts#L41-L64)）思路一致，但有三处差异：多了可选的 `mode` 参数（用于 0o600 这类私有文件，先 `chmod` 再写数据）；重命名重试上限是 5 次、退避为 `20 × (attempt + 1)` 毫秒；失败时不会主动删除临时文件（下一次写入会覆盖同名 `.tmp`）。它不调用 `notifyStorageWrite`，因为观察者机制属于 agent-host 状态层。

| 维度 | `agent-host/storage.ts` | `main/json-file.ts` |
| --- | --- | --- |
| 调用方 | 全部 `state/*.json` | `settings.json`、窗口状态、浏览器来源等 |
| 临时文件名 | `<file>.tmp` | `<file>.tmp` |
| 是否 fsync | 是 | 是 |
| 重命名重试 | 4 次，50 ms 递增 | 5 次，20 ms 递增 |
| 失败清理临时文件 | 是 | 否 |
| 写入观察者 | `notifyStorageWrite` | 无 |
| 可选文件权限 | 无 | 有 `mode` 参数 |

**本节来源**
- [storage.ts:145-186](file://src/agent-host/storage.ts#L145-L186)
- [json-file.ts:41-64](file://src/main/json-file.ts#L41-L64)
- [storage.test.ts:112-135](file://src/agent-host/storage.test.ts#L112-L135)

### JsonFile 的防抖、串行化与重试

`JsonFile<T>` 是状态层的门面（[storage.ts:220-413](file://src/agent-host/storage.ts#L220-L413)）。它对外只暴露少量方法：`load()`、`save()`、`flush()`、`flushWritten()`、`onWrite()`、`setSerializeRaw()`；对外只暴露少量状态：`status`、`readOnly`、`backupPath`。

#### 加载：五种状态

`load()` 先读文件：`ENOENT` 记为 `missing` 并返回 `empty()`；JSON 解析失败、`migrate` 返回 `invalid`、`parse` 返回字符串，三者都走 `recover()`；`migrate` 返回 `newer` 时置 `readOnly` 并返回空状态；其余情况按 `from` 是否等于当前版本记为 `ok` 或 `migrated`。`migrated` 还会触发一次 `save()`，把升级后的结构写回磁盘。

#### 防抖：合并同一窗口内的多次修改

`save(data, options)` 把值放进 `pending`，并在 `debounceMs`（默认 500 ms）后触发写入（[storage.ts:321-345](file://src/agent-host/storage.ts#L321-L345)）。同一窗口内的多次调用只会保留最后一个值，因此「连续改十次标题」只产生一次写盘。实现上还维护了 `timerDueAt`：如果已存在一个更晚触发的定时器，而调用方要求更短的 `delayMs`，就把定时器提前，以支持「平时防抖、关键时刻尽快落盘」的分级策略。

不同文件选择了不同的防抖档位，这反映了数据丢失的代价：`running-sessions.json`、`returned.json`、`project-mcp.json`、`project-hooks.json`、`agent-processes.json` 全部使用 `debounceMs: 0`（[storage.ts:2137-2234](file://src/agent-host/storage.ts#L2137-L2234)），因为「崩溃前最后一条消息」「刚做出的拒绝决定」「刚启动的进程」一旦丢失就会造成错误行为；`sessions.json` 用 2 000 ms，因为它写入频繁且体积大；其余文件使用默认 500 ms。

#### 串行化：同一文件永远只有一个写在跑

`this.writing` 是一条 Promise 链，每次写入都排在前一次之后（[storage.ts:355-400](file://src/agent-host/storage.ts#L355-L400)）。这让「防抖到期」和「人工 `flush()`」不会并发写同一路径；即使真的出现两次写，后一次也会等前一次结束后再开始，避免两个 `.tmp` 互相覆盖。

#### 失败处理与二次重试

写入失败时：

- 记录错误日志；
- 若注入了自定义 `writeFile`，在此处补发一次 `notifyStorageWrite(file, false, error)`（默认情况下由 `writeFileAtomic` 自己发）；
- 通过 `emitWrite` 通知本文件的订阅者；
- 用 `this.pending ??= data` 保留待写值——如果这期间用户又改出了更新的值，就保留新值、丢弃旧值；
- 调用 `retryLater()` 安排重试。

`retryLater()` 计算 `min(retryMs × 2^failures, MAX_RETRY_MS)`，`retryMs` 默认 5 000 ms，`MAX_RETRY_MS` 为 60 000 ms，因此等待序列大致是 5 s、10 s、20 s、40 s、60 s、60 s……，直到写入成功（`failures` 清零）或被更新的值替代。定时器调用了 `unref()`，不会阻止进程退出。

#### flush 与退出

`flush()` 等待当前写队列清空；`flushWritten()` 会取消尚未触发的防抖定时器，立即写入 `pending`，并返回「最后一次写是否真正到达磁盘」的布尔值。会话管理器在退出路径上依赖它：先让 `running-sessions.json` 以「正常关闭」的语义落盘，再停止进程。测试里也验证了 `flushWritten()` 的返回值能区分成功与失败（[storage.test.ts:196-230](file://src/agent-host/storage.test.ts#L196-L230)）。

```mermaid
sequenceDiagram
    participant Caller as "调用方"
    participant JF as "JsonFile"
    participant WFA as "writeFileAtomic"
    participant FS as "文件系统"
    participant Obs as "写入观察者"
    Caller->>JF: save 数据
    JF->>JF: 更新 pending 并重置防抖定时器
    Note over JF: 防抖窗口内多次 save 只保留最后值
    JF->>WFA: 定时器到期写入
    WFA->>FS: 写 file.tmp 并 sync
    WFA->>FS: renameWithRetry 覆盖目标
    alt 重命名遇到瞬时占用
        WFA->>WFA: 等待并重试最多 4 次
    end
    WFA-->>Obs: notifyStorageWrite 成功或失败
    alt 写入失败
        JF->>JF: 保留 pending 并 retryLater
    else 写入成功
        JF->>JF: failures 归零
    end
    JF-->>Caller: flushWritten 返回是否成功
```

**图表来源**
- [storage.ts:220-413](file://src/agent-host/storage.ts#L220-L413)
- [storage.ts:145-186](file://src/agent-host/storage.ts#L145-L186)
- [storage.test.ts:136-230](file://src/agent-host/storage.test.ts#L136-L230)

**本节来源**
- [storage.ts:220-413](file://src/agent-host/storage.ts#L220-L413)
- [storage.ts:2137-2234](file://src/agent-host/storage.ts#L2137-L2234)
- [storage.test.ts:136-230](file://src/agent-host/storage.test.ts#L136-L230)

### 损坏处理与恢复

「损坏」在本状态层里有三种来源，处理方式完全一致：

1. 文件不是合法 JSON；
2. `migrate()` 返回 `invalid`（不是对象、版本缺失或非法、迁移步骤缺失）；
3. 迁移成功但 `parse()` 返回错误说明（字段类型不对、必需字段缺失、条目超限等）。

注意，像 `sessions.json` 中可选的 `stockMemory` 这类字段级容错不在此列：`parseSessionsFile()` 只用 `parseStockMemory()` 丢弃非法的摘要内容，不返回错误字符串，因此不会把整份会话文件判为损坏；只有文件级或会话必需字段非法才会进入下面的恢复流程。

`corruptName(file, at)` 负责生成副本名（[storage.ts:210-214](file://src/agent-host/storage.ts#L210-L214)）：把 `at` 转成 ISO 字符串，再把 `:` 和 `.` 替换为 `-`，得到 `<file>.corrupt-2026-10-20T12-00-00-000Z.json` 这样在任何平台都合法的名字。测试明确断言了该命名结果（[storage.test.ts:170-182](file://src/agent-host/storage.test.ts#L170-L182)）。

`recover()` 的动作是：重命名原文件为备份 → 把 `status` 设为 `corrupt` → 记录 `backupPath` → 写一条错误日志（包含失败原因与备份文件名）→ 返回 `empty()`。这意味着应用不会因为一份坏文件而无法启动，用户也不会丢失任何字节——数据只是被挪到了旁边。定时任务的用户提示正是这个流程的产物：「routines.json 已另存为某备份文件，没有丢失任何内容」（[routines.json:10-16](file://src/shared/locales/zh-CN/routines.json#L10-L16)）。

主进程的 `settings.json` 采用同一思路，但实现是不同的函数：`parseSettingsFile` 先把非法值回退为默认值并收集问题列表，随后 `SettingsStore.load()` 用 `quarantineFile()` 把原文件移动到带时间戳的 `.corrupt-<timestamp>.json`，再保存修复后的设置（[settings.ts:160-190](file://src/main/settings.ts#L160-L190)、[json-file.ts:26-33](file://src/main/json-file.ts#L26-L33)）。如果这份 `settings.json` 来自更新版本（`readOnly` 为真），则既不改写也不隔离，只记录警告并让本次运行的修改不落盘（[settings-schema.ts:2185-2195](file://src/main/settings-schema.ts#L2185-L2195)）。

需要提醒的是：`recover()` 中的重命名如果本身失败（例如目录只读），错误会向上抛出，`load()` 随之失败。这是有意的——在无法挪走坏文件的情况下，静默地以空状态继续运行会让「下一次写入覆盖坏文件」变得更容易。

**本节来源**
- [storage.ts:210-214](file://src/agent-host/storage.ts#L210-L214)
- [storage.ts:298-320](file://src/agent-host/storage.ts#L298-L320)
- [storage.test.ts:160-190](file://src/agent-host/storage.test.ts#L160-L190)
- [settings.ts:160-190](file://src/main/settings.ts#L160-L190)
- [json-file.ts:26-33](file://src/main/json-file.ts#L26-L33)
- [settings-schema.ts:2185-2195](file://src/main/settings-schema.ts#L2185-L2195)
- [routines.json:10-16](file://src/shared/locales/zh-CN/routines.json#L10-L16)

### 写入观察者与磁盘满判定

写入结果通过两种互补的方式被观察：

- **模块级观察者**：`observeStorageWrites(rootDir, listener)` 注册一个「只关心某个根目录下文件」的监听器，返回取消订阅函数；`notifyStorageWrite(file, ok, error)` 用 `isWithinRoot()`（基于 `path.relative`）判断该文件是否属于观察者的根目录，再分发 `StorageWriteOutcome`（[storage.ts:124-143](file://src/agent-host/storage.ts#L124-L143)）。按根目录隔离的意义在注释里写明：并发运行的多个测试宿主不会互相串扰。
- **文件级订阅**：`JsonFile.onWrite(listener)` 只关心某一份文件的每次写入尝试；构造参数 `onWrite` 等价于立即订阅。会话管理器在拿到 `sessions.json`、`running-sessions.json`、`returned.json` 等实例后，统一用一个小工具订阅它们的写入结果（[sessions.ts:2740-2760](file://src/agent-host/sessions.ts#L2740-L2760)）。

`StorageWriteOutcome` 的形状是 `{ file, ok, error? }`（[disk-full.ts:20-24](file://src/agent-host/disk-full.ts#L20-L24)）。消费方拿到失败结果后，用 `isDiskFullError()` 判断「是不是磁盘满了」：它沿着 `cause` 链最多追六层，同时识别 Node.js 的 `ENOSPC` / `EDQUOT`、SQLite 的 `errcode & 0xff === 13`、`ThreadStoreError` / `ThreadDbError` 的 `code === 'full'`，以及「no space left on device」「database or disk is full」等文本模式（[disk-full.ts:26-56](file://src/agent-host/disk-full.ts#L26-L56)）。纯文本版本 `isDiskFullText()` 用于检查智能体输出里出现的同类提示。

会话管理器正是靠这条链路在任一状态文件写盘失败时展示磁盘满提醒（[sessions.ts:9295-9310](file://src/agent-host/sessions.ts#L9295-L9310)）。这条设计把「底层写失败」与「用户可见的原因」分开：`writeFileAtomic` 只负责如实上报错误码，`disk-full.ts` 负责把五花八门的错误归一成一种可操作的提示。

**本节来源**
- [storage.ts:124-143](file://src/agent-host/storage.ts#L124-L143)
- [disk-full.ts:1-56](file://src/agent-host/disk-full.ts#L1-L56)
- [sessions.ts:2740-2760](file://src/agent-host/sessions.ts#L2740-L2760)
- [sessions.ts:9295-9310](file://src/agent-host/sessions.ts#L9295-L9310)

### 设置文件与 A 股配置的独立位置

`settings.json` 与 `ashare-stocks-config.json` 都**不在** `state/` 目录里，而是直接位于用户数据目录根：

- **`settings.json`**：由 `SettingsStore` 持有（[settings.ts:101-120](file://src/main/settings.ts#L101-L120)），版本常量 `SETTINGS_VERSION = 1`（[settings-schema.ts:139](file://src/main/settings-schema.ts#L139)）。它不使用 `JsonFile<T>`，而是用 `readJsonFile()` 读取、`parseSettingsFile()` 校验并合并默认值、用 `JsonFileWriter` 防抖写入。合法性与兼容性判断在 `parseSettingsFile` 里完成：来自更新版本的文件会得到 `readOnly`，本次运行只读。非法文件被 `quarantineFile()` 挪走后，应用以「修复后的默认值」继续运行。
- **`ashare-stocks-config.json`**：文件名常量定义在 [ashare-stocks.ts:57](file://src/main/ashare-stocks.ts#L57)，由调用方传入的 `userDataDir` 拼出完整路径。它保存股票工作区根目录、置顶板块与自定义板块等 A 股界面配置；所有修改都经过 `updateConfig()` 的「读取 → 修改 → 写入」串行化流程，写入使用带 UUID 临时文件名的 `writeAtomically()`（[ashare-stocks.ts:128-203](file://src/main/ashare-stocks.ts#L128-L203)），而不是 `state/` 使用的固定 `.tmp` 方案。读取失败时回退到默认配置；当配置中没有 `rootPath` 时，工作区默认落在「文档目录/KettuStocks」。

A 股业务数据本身（股票档案、交易预案、研究论点、研究摘要等）是工作区根目录下的本地 JSON / Markdown 文件，由 A 股模块管理，不属于 `state/` 的全局索引；其中与会话绑定的股票研究摘要正文则内嵌在 `sessions.json` 的会话记录里（见[会话记录中的股票研究摘要](#会话记录中的股票研究摘要)）。它们同样不存在远端服务，且研究输出不构成投资建议。

| 文件 | 位置 | 写入器 | 版本字段 | 损坏处理 |
| --- | --- | --- | --- | --- |
| `settings.json` | 用户数据目录根 | `JsonFileWriter` | `SETTINGS_VERSION = 1` | `quarantineFile` 隔离后保存修复值 |
| `ashare-stocks-config.json` | 用户数据目录根 | `updateConfig` + `writeAtomically` | 无显式版本号 | 读取失败回退默认值 |
| `state/*.json` | 用户数据目录/state | `JsonFile` + `writeFileAtomic` | 每份文件独立版本 | `recover` 生成 `.corrupt-时间戳.json` |

**本节来源**
- [settings.ts:101-200](file://src/main/settings.ts#L101-L200)
- [settings-schema.ts:135-145](file://src/main/settings-schema.ts#L135-L145)
- [json-file.ts:15-40](file://src/main/json-file.ts#L15-L40)
- [ashare-stocks.ts:57-58](file://src/main/ashare-stocks.ts#L57-L58)
- [ashare-stocks.ts:128-280](file://src/main/ashare-stocks.ts#L128-L280)

## 依赖分析

状态层刻意保持「低依赖、高内聚」：`storage.ts` 只依赖 Node.js 的文件系统与 `path`、若干 `@shared/*` 解析器与类型（包括 `@shared/stock-memory` 的 `parseStockMemory` 与 `StockMemory` 类型）、`disk-full.ts` 的结果类型，以及 `versions.ts` 的版本判断。它不依赖 Electron，也不依赖宿主的具体业务，因此可以被单测直接驱动。

```mermaid
graph LR
    SH["@shared 解析器与类型（含 stock-memory）"]
    ST["agent-host/storage.ts"]
    DF["agent-host/disk-full.ts"]
    JH["agent-host/host 与会话管理器"]
    PJ["agent-host/projects.ts"]
    PM["agent-host/project-mcp.ts"]
    SS["main/settings.ts"]
    JF["main/json-file.ts"]
    AS["main/ashare-stocks.ts"]
    SH --> ST
    DF --> ST
    ST --> JH
    ST --> PJ
    ST --> PM
    JF --> SS
    JF --> AS
```

**图表来源**
- [storage.ts:1-60](file://src/agent-host/storage.ts#L1-L60)
- [disk-full.ts:1-24](file://src/agent-host/disk-full.ts#L1-L24)
- [projects.ts:1-30](file://src/agent-host/projects.ts#L1-L30)
- [project-mcp.ts:18-30](file://src/agent-host/project-mcp.ts#L18-L30)
- [settings.ts:1-25](file://src/main/settings.ts#L1-L25)
- [json-file.ts:1-15](file://src/main/json-file.ts#L1-L15)
- [ashare-stocks.ts:1-58](file://src/main/ashare-stocks.ts#L1-L58)

几个值得注意的耦合点：

- `storage.ts` 把「解析器」当作构造参数传入，而不是在内部硬编码。因此新增文件只需要提供一个 `parse`，不需要改动 `JsonFile` 本身。
- `parseStockMemory()` 被存储加载与会话入口校验共同复用：磁盘数据与 IPC 参数走同一套 `ids` / `text` / `edited` 规则，避免两处约束漂移。
- `JsonFile` 的 `writeFile` 选项允许测试注入失败的文件写入器，这是模拟 `ENOSPC` 等错误的关键入口；注释明确说明该选项就是为这类测试准备的（[storage.ts:198-203](file://src/agent-host/storage.ts#L198-L203)）。
- 两个原子写实现（`storage.ts` 与 `json-file.ts`）彼此独立。它们共享相同的设计模式，但没有任何代码层面的依赖，因此修改 `state/` 的重试策略不会影响 `settings.json` 的写入。
- `ashare-stocks.ts` 使用自己的 `writeAtomically` 与 `mutations` 串行表，与 `state/` 的 `JsonFile` 完全解耦，体现了「全局索引」与「功能配置」两类数据的分层。

**本节来源**
- [storage.ts:1-60](file://src/agent-host/storage.ts#L1-L60)
- [storage.ts:187-203](file://src/agent-host/storage.ts#L187-L203)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [json-file.ts:1-15](file://src/main/json-file.ts#L1-L15)
- [ashare-stocks.ts:55-60](file://src/main/ashare-stocks.ts#L55-L60)

## 性能考量

状态层的性能设计围绕「减少写放大」与「避免阻塞退出」两点：

1. **防抖合并**：`sessions.json` 的任何一次修改都会重写整份索引，因此用 2 000 ms 防抖把一段时间内的多次改动合并为一次写入；普通文件默认 500 ms。需要「立刻落盘」的五份文件把防抖设为 0，用少量额外 I/O 换正确性（[storage.ts:2137-2234](file://src/agent-host/storage.ts#L2137-L2234)）。
2. **增量序列化**：`sessions.json` 支持 `serializeRaw`，只对脏记录执行序列化，输出与全量序列化逐字节等价（[sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)）。`compact` 选项则去掉缩进，减少体积。股票研究摘要作为会话记录的一部分一并受益于这套合并与增量序列化。
3. **摘要长度上限**：`MAX_STOCK_MEMORY = 16000` 与 `MAX_STOCK_SOURCES = 40` 限制了单条会话记录中摘要的体积，避免 `sessions.json` 因异常长的摘要膨胀（[stock-memory.ts:1-2](file://src/shared/stock-memory.ts#L1-L2)）。
4. **串行写入**：每条写链都是一个 Promise，天然避免同一文件的并发写造成的临时文件竞争；代价是写入延迟会累积，但这被防抖大幅稀释。
5. **重试退避上限**：`MAX_RETRY_MS = 60 000` 保证长期失败（例如磁盘满）时仍会周期性重试，且不会在短时间内制造高频失败日志。
6. **定时器 `unref()`**：重试定时器不会阻止进程退出，避免「磁盘满 → 重试定时器 → 应用退不掉」的死锁式体验。
7. **fsync 的成本**：每次写入都 `sync()` 会带来真实的磁盘延迟，但这是「崩溃后旧文件仍完整」的前提；测试注释也提醒，忙碌的 Windows 跑一次同步写可能远超 50 ms（[storage.test.ts:150-160](file://src/agent-host/storage.test.ts#L150-L160)）。

**本节来源**
- [storage.ts:205-413](file://src/agent-host/storage.ts#L205-L413)
- [storage.ts:2137-2234](file://src/agent-host/storage.ts#L2137-L2234)
- [stock-memory.ts:1-2](file://src/shared/stock-memory.ts#L1-L2)
- [sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)
- [storage.test.ts:150-160](file://src/agent-host/storage.test.ts#L150-L160)

## 故障排查指南

| 现象 | 可能原因 | 排查与处理 |
| --- | --- | --- |
| 某份状态「清空了」，目录下出现 `xxx.json.corrupt-<时间戳>.json` | 文件不是合法 JSON、版本非法或字段校验失败 | 打开备份核对内容；修复后改名为原文件，重启让 `migrate` 与 `parse` 重新校验 |
| 日志出现「has version N, newer than this app understands」，本次修改没有保存 | 状态文件来自更新版本的应用 | 升级应用；确认不要用旧版本继续操作，以免本次修改丢失 |
| 日志出现「Could not write …」，界面提示磁盘满 | `ENOSPC` / `EDQUOT` / SQLite FULL | 释放磁盘空间；写入会自动指数退避重试，空间恢复后无需手动干预 |
| Windows 上偶发 `EPERM` / `EACCES` / `EBUSY` | 杀毒扫描器或搜索索引器短暂占用目标文件 | 系统已自动重试 4 次；持续失败需将用户数据目录加入扫描排除项 |
| 退出后 `running-sessions.json` 仍显示会话在运行 | 上次为崩溃而非正常关闭 | 该文件正是用来识别这种情况的；正常退出路径会写 `gracefulShutdown`，崩溃不会 |
| `settings.json` 被隔离，设置回到默认 | 设置文件结构非法 | 查看同目录的 `.corrupt-<时间戳>.json`，把需要的字段手工合并回新文件 |
| 某个会话的股票研究摘要消失，但会话本身仍在 | `sessions.json` 中的 `stockMemory` 未通过 `parseStockMemory()` 校验（`ids` 为空/超过 40/重复、`text` 为空或超过 16000 字、`edited` 非布尔） | 摘要被单独丢弃而非整文件损坏；重新选择来源生成摘要，或修正备份中的字段后改回 |
| A 股工作区找不到 | `ashare-stocks-config.json` 中的 `rootPath` 失效 | 应用会回退到「文档目录/KettuStocks」；重新选择工作区根目录即可 |

**本节来源**
- [storage.ts:263-320](file://src/agent-host/storage.ts#L263-L320)
- [storage.ts:145-186](file://src/agent-host/storage.ts#L145-L186)
- [storage.ts:1671-1677](file://src/agent-host/storage.ts#L1671-L1677)
- [stock-memory.ts:12-34](file://src/shared/stock-memory.ts#L12-L34)
- [disk-full.ts:26-56](file://src/agent-host/disk-full.ts#L26-L56)
- [settings.ts:120-190](file://src/main/settings.ts#L120-L190)
- [ashare-stocks.ts:261-280](file://src/main/ashare-stocks.ts#L261-L280)

## 备份与恢复流程

状态文件是纯本地文件，备份即「复制目录」，但顺序与校验很重要：

1. **退出前 flush**：通过正常退出路径让应用关闭。会话管理器会在退出时把待写数据落盘，并以 `gracefulShutdown` 语义写入 `running-sessions.json`；`flushWritten()` 的返回值可用于判断最后一次写是否真的到达磁盘。`sessions.json` 中 2 秒防抖窗口内的会话（包括刚更新的股票研究摘要）也会在这一步写入。
2. **复制目录**：应用退出后，复制整个 `state/` 目录；同时把用户数据目录根下的 `settings.json` 与 `ashare-stocks-config.json` 一并复制，避免「会话在、设置没在」的错位。工作区根目录下的 A 股研究产物（股票档案、交易预案、研究论点、研究摘要）也需要单独备份，它们不在用户数据目录内。
3. **恢复后校验版本号**：把备份放回原路径后启动应用。`JsonFile.load()` 会依次执行解析、`migrate` 与 `parse`：同版本记为 `ok`；旧版本记为 `migrated` 并自动写回；更高版本记为 `newer` 并进入只读；非法数据被移到 `.corrupt-*`。启动日志中「Migrated xxx.json from version N」是迁移成功的直接证据。`sessions.json` 内的 `stockMemory` 是可选字段，恢复旧备份（没有该字段）时照常加载，非法摘要只被丢弃。
4. **必要时手工执行迁移**：如果备份太旧、跨越了多个版本，优先让应用自己完成迁移（这正是迁移表存在的意义）。只有在迁移步骤缺失或数据本身需要人工判断时，才在**备份副本**上手工编辑：把 `version` 改到目标版本、按迁移表的语义补齐字段，然后再次启动校验。切勿在应用运行期间直接编辑 `state/` 文件，否则正在内存中的旧值会在下一次防抖写入时覆盖手工修改。
5. **验证**：检查是否产生了新的 `.corrupt-*` 文件、`status` 是否停在 `corrupt`，以及关键列表（项目、会话、定时任务）是否恢复；涉及股票研究摘要时，可确认会话的摘要来源与正文是否随 `sessions.json` 一同恢复（摘要为研究参考，不构成投资建议）。

```mermaid
flowchart TD
    Quit["正常退出并 flush"] --> Copy["复制 state 目录与根目录配置"]
    Copy --> Restore["放回用户数据目录"]
    Restore --> Load["启动时逐文件 load"]
    Load --> Same{"版本相同"}
    Same -->|是| OK["status 为 ok"]
    Same -->|否| Older{"版本更旧"}
    Older -->|是| Mig["自动迁移并写回"]
    Older -->|是且缺步骤| Manual["在备份副本上手工补迁移"]
    Same -->|"版本更新"| ReadOnly["只读并记录警告"]
    Load -->|"解析失败"| Corrupt["移到 corrupt 备份并以空状态启动"]
```

**图表来源**
- [storage.ts:263-320](file://src/agent-host/storage.ts#L263-L320)
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [settings.ts:101-200](file://src/main/settings.ts#L101-L200)

**本节来源**
- [storage.ts:263-320](file://src/agent-host/storage.ts#L263-L320)
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [settings.ts:101-200](file://src/main/settings.ts#L101-L200)
- [ashare-stocks.ts:195-280](file://src/main/ashare-stocks.ts#L195-L280)

## 新增状态文件的接入步骤

新增一份 `state/xxx.json` 需要七步，顺序与现有文件完全一致：

1. **定义版本常量与类型**：在 `storage.ts` 的版本区新增 `export const XXX_VERSION = 1`，并让接口中的 `version` 使用字面量类型（参考 `ProjectsFile`、`RunningSessionsFile` 的写法，[storage.ts:500-520](file://src/agent-host/storage.ts#L500-L520)、[storage.ts:908-921](file://src/agent-host/storage.ts#L908-L921)）。
2. **编写 `parse` 校验器**：接收 `Record<string, unknown>`，返回强类型或字符串错误；对列表设置上限、过滤非法条目、去重（参考 `parseAgentProcessesFile` 的 10 000 条上限与 `parseRunningSessionsFile` 的 200 条上限，[storage.ts:2023-2110](file://src/agent-host/storage.ts#L2023-L2110)）。若记录里包含类似 `stockMemory` 的可选嵌套结构，可像 `parseSessionsFile()` 那样用共享的纯校验函数做**字段级容错**：非法时只丢弃该字段（返回 `undefined`），不要把整份文件判为损坏。
3. **编写迁移表**：以「源版本」为键，写纯函数；若当前是首版，写一个空的 `Readonly<Record<number, Migration>>` 并加注释「每个未来版本在此加一步，并配测试」（参考 [storage.ts:973-978](file://src/agent-host/storage.ts#L973-L978)）。同时为每一步补 `migrate` 单测，覆盖 `ok` / `newer` / `invalid` 三种结果。新增可选字段通常无需升版本号，但变更已有字段语义时必须升版本并补迁移。
4. **实例化 `JsonFile`**：写一个 `xxxFile(userDataPath, log)` 工厂，`file` 固定为 `path.join(userDataPath, 'state', 'xxx.json')`，传入 `version`、`migrations`、`parse`、`empty`、`log`；按数据丢失代价决定 `debounceMs`（关键数据用 0，普通索引用默认 500 或更长），大文件考虑 `compact` 与 `serializeRaw`。
5. **在宿主装配**：在宿主或会话管理器初始化时调用工厂、`await load()`，并把实例保存到对应的服务对象中（参考 `Projects` 持有 `JsonFile<ProjectsFile>` 的方式，[projects.ts:20-30](file://src/agent-host/projects.ts#L20-L30)）。
6. **注册写入观察**：若该文件参与磁盘满提示或写入统计，用 `onWrite()` 或 `observeStorageWrites(rootDir, listener)` 订阅；消费 `StorageWriteOutcome` 时用 `isDiskFullError()` 分类，而不是自己解析错误码。
7. **补单测**：至少覆盖「缺失文件返回空状态」「防抖窗口内只写最后值」「损坏文件被移到 `.corrupt-*` 且状态为 `corrupt`」「写入失败保留待写值并重试」「迁移的三条路径」，以及字段级丢弃（如非法 `stockMemory` 被丢弃但会话记录保留）。可直接复用 `storage.test.ts` 中的临时目录与日志收集辅助（[storage.test.ts:50-70](file://src/agent-host/storage.test.ts#L50-L70)、[storage.test.ts:136-230](file://src/agent-host/storage.test.ts#L136-L230)）。

一个容易被忽略的细节：如果新文件需要 `serializeRaw`，要保证「增量序列化」的输出与「全量 `JSON.stringify`」逐字节等价，否则同一份数据在不同路径下会写出不同内容，进而让 `migrate`/`parse` 的行为变得难以复现。`sessions.json` 的做法是把增量序列化作为可注入能力交给调用方（[storage.ts:2153-2170](file://src/agent-host/storage.ts#L2153-L2170)），并在会话管理器侧维护脏记录集合（[sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)）。

**本节来源**
- [storage.ts:961-1035](file://src/agent-host/storage.ts#L961-L1035)
- [storage.ts:1596-1680](file://src/agent-host/storage.ts#L1596-L1680)
- [storage.ts:2023-2110](file://src/agent-host/storage.ts#L2023-L2110)
- [storage.ts:2043-2397](file://src/agent-host/storage.ts#L2043-L2397)
- [stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [projects.ts:20-30](file://src/agent-host/projects.ts#L20-L30)
- [storage.test.ts:50-110](file://src/agent-host/storage.test.ts#L50-L110)
- [storage.test.ts:136-230](file://src/agent-host/storage.test.ts#L136-L230)
- [sessions.ts:11350-11365](file://src/agent-host/sessions.ts#L11350-L11365)

## 结语

Kettu 的状态层把「可靠的本地持久化」拆成了几个可以独立验证的小问题：版本如何前进（纯函数迁移）、写入如何不破坏旧数据（临时文件 + fsync + 重命名）、失败如何自愈（指数退避重试）、坏数据如何不拖垮启动（隔离为带时间戳的损坏副本）、问题如何被用户感知（写入观察者 + 磁盘满判定）。每个 `state/*.json` 只是把版本常量、迁移表、解析器和防抖参数组合进同一个 `JsonFile<T>`，新增文件因此是一项低风险的机械工作。

会话记录中的股票研究摘要遵循同一原则：作为 `sessions.json` 的可选字段本地持久化，结构、上限与校验集中在 `@shared/stock-memory`，加载时由 `parseStockMemory()` 严格校验、非法即丢弃，不会污染整份会话索引。理解这条流水线后，排查「设置丢失」「状态被清空」「磁盘满后无法保存」这类问题会变得直接：先看是否产生 `.corrupt-*` 备份，再看日志中的版本与写入错误，最后才考虑手工干预。A 股相关的配置与研究产物同样遵循「本地文件、可备份、可校验」的原则，研究输出仅供参考，不构成投资建议。