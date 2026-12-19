# 数据模型、SQLite 与文件存储

<cite>
**本文引用的文件**
- [storage.ts](file://src/agent-host/storage.ts)
- [sqlite.ts](file://src/agent-host/sqlite.ts)
- [db.ts](file://src/agent-host/threads/db.ts)
- [model.ts](file://src/agent-host/threads/model.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [storage.ts](file://src/shared/storage.ts)
- [thread.ts](file://src/shared/thread.ts)
- [routines.ts](file://src/shared/routines.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [artifacts.ts](file://src/shared/artifacts.ts)
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [stocks.ts](file://src/renderer/src/stores/stocks.ts)
</cite>

## 目录

1. [引言](#引言)
2. [存储总体布局](#存储总体布局)
3. [实体关系全景](#实体关系全景)
4. [线程 SQLite 数据库](#线程-sqlite-数据库)
5. [JSON 状态文件](#json-状态文件)
6. [A 股文件格式与字段上限](#a-股文件格式与字段上限)
7. [迁移路径与版本管理建议](#迁移路径与版本管理建议)
8. [备份与恢复流程](#备份与恢复流程)
9. [性能考量](#性能考量)
10. [故障排查](#故障排查)
11. [结论](#结论)

## 引言

Kettu 的数据层并不依赖单一数据库，而是按“读写特征”分成两类载体：

- **会话线程**：条目数量大、按位置顺序读取、需要分页与全文检索式扫描，放在**单个 SQLite 文件**中，并由独立的线程 worker 同步执行。
- **其余状态**：项目、会话视图、例程定义、Bot 元数据、A 股股票档案、交易预案、研究论点、研究摘要等，放在**版本化的 JSON / Markdown 文件**中，采用“临时文件 + 原子替换”的写入方式。

两类载体共享同一个原则：**版本号随文件一起保存，加载时迁移，遇到更高版本只读不写，遇到损坏则旁置旧文件并从空状态启动**。

本文面向两类读者：希望理解“数据到底存在哪里、删除会话后什么还在”的产品与测试人员，以及需要修改表结构、增加迁移或排查写盘失败的开发者。A 股相关的研究摘要、研究论点与交易预案均为本地文件，不依赖外部服务；相关研究输出仅供研究参考，**不构成投资建议**。

## 存储总体布局

数据层可以分成四个层次：

1. **实体与关系层**：会话、线程、条目、项目、产物、例程、工作流任务、Bot、Token 用量、A 股档案等。
2. **线程 SQLite 层**：`threads.db`，承载会话的全部条目、媒体 blob、产物版本、例程运行记录、运行时声明与调用记录等。
3. **JSON 状态文件层**：宿主自己的状态文件，按版本迁移、防抖写入、原子替换、失败重试。
4. **A 股文件层**：工作区根目录或用户数据目录下的 JSON / Markdown 文件，以 `src/shared` 中的校验器为唯一权威。

```mermaid
graph TB
    subgraph "渲染进程"
        UI["会话界面 / 侧边栏 / A 股面板"]
        STORE["stocks.ts 状态仓库"]
    end

    subgraph "宿主进程"
        HOST["agent-host 主循环"]
        JSONFILE["JsonFile 状态文件管理"]
        ASHARE["A 股文件读写与动作处理"]
    end

    subgraph "线程 worker"
        WORKER["线程 worker"]
        DB["ThreadDb"]
    end

    subgraph "本机磁盘"
        THREADS[("threads.db")]
        CONTENT[("产物内容目录")]
        STATE[("JSON 状态文件")]
        AStock[("A 股 JSON / Markdown")]
    end

    UI --> STORE
    STORE --> HOST
    HOST --> JSONFILE
    HOST --> ASHARE
    HOST -->|"请求 / 分片结果"| WORKER
    WORKER --> DB
    DB -->|"node:sqlite 同步调用"| THREADS
    DB --> CONTENT
    JSONFILE --> STATE
    ASHARE --> AStock
```

**图表来源**
- [db.ts:1-120](file://src/agent-host/threads/db.ts#L1-L120)
- [storage.ts:1-140](file://src/agent-host/storage.ts#L1-L140)
- [storage.ts:1-10](file://src/shared/storage.ts#L1-L10)

**章节来源**
- [db.ts:1-20](file://src/agent-host/threads/db.ts#L1-L20)
- [storage.ts:1-140](file://src/agent-host/storage.ts#L1-L140)
- [storage.ts:1-10](file://src/shared/storage.ts#L1-L10)

## 实体关系全景

### 实体清单与主键

| 实体 | 载体 | 主键 | 关联方式 | 删除语义 |
| --- | --- | --- | --- | --- |
| 会话 Session | JSON 状态文件 | `id` | `projectPath` 逻辑关联项目 | 删除会话记录不删除产物、例程运行、工作流任务与 A 股文件 |
| 线程 Thread | `threads` 表 | `session_id` | 与 Session 同值 | 删除线程级联删除条目、媒体、大纲标题、暂存条目 |
| 线程条目 ThreadEntry | `entries` 表 | `(session_id, pos)` | 外键指向 `threads` | `ON DELETE CASCADE` |
| 媒体 Blob | `blobs` 表 | `(session_id, hash)` | 外键指向 `threads` | `ON DELETE CASCADE` |
| 项目 Project | JSON 状态文件 | `path` | 会话通过路径字符串归属 | 仅移除项目记录，磁盘目录不动 |
| 产物 Artifact | `artifacts` 表 | `id` | `session_id` 仅作记录，**无外键** | 软删除 `deleted_at`；删除会话不删除产物 |
| 产物版本 ArtifactVersion | `artifact_versions` 表 | `(artifact_id, n)` | 外键指向 `artifacts` | `ON DELETE CASCADE` |
| 产物版本文件 ArtifactFile | `artifact_files` 表 | `(artifact_id, n, path)` | 外键指向版本 | `ON DELETE CASCADE` |
| 例程 Routine | JSON 状态文件 | 例程标识 | 运行记录通过 `routine_id` 关联 | 例程定义与运行记录相互独立 |
| 例程运行 RoutineRun | `routine_runs` 表 | `(routine_id, seq)` | `run_id` 唯一；`session_id` 可空且**无外键** | 删除会话后运行记录仍保留 |
| 工作流任务 WorkflowTask | `workflow_tasks` 表 | `task_id` | `project_path` 逻辑关联 | 删除步骤会话后任务记录仍保留 |
| Bot / BotRequest | 宿主状态文件 | 各自标识 | 会话记录中的 `bot` 字段逻辑关联 | 与线程库独立 |
| 会话用量 TurnUsage | 内嵌于 `threads.session_json`、`turn_end` 条目与 `routine_runs.json` | 所属记录 | 无独立表 | 随宿主记录保存或删除 |
| 股票档案 StockProjectMeta | 本地 JSON / Markdown | 股票标识 | 文件之间以股票标识关联 | 与线程库完全独立 |
| 交易预案 StockTradePlan | 本地 JSON / Markdown | 预案标识 | 指向股票档案 | 与线程库完全独立 |
| 研究论点 StockThesis | 本地 JSON / Markdown | 论点标识 | 含时间线 | 与线程库完全独立 |
| 研究摘要 StockMemory | 本地 JSON / Markdown，并可作为会话快照 | 股票标识 | 会话可携带 `stockMemory` 快照 | 与线程库完全独立 |

### 关系图

```mermaid
erDiagram
    PROJECT ||--o{ SESSION : "路径归属"
    SESSION ||--|| THREAD : "同一 session_id"
    THREAD ||--o{ ENTRY : "按 pos 顺序"
    THREAD ||--o{ BLOB : "按 hash 存媒体"
    SESSION ||--o{ ARTIFACT : "创建者记录（无外键）"
    ARTIFACT ||--o{ ARTIFACT_VERSION : "版本 n"
    ARTIFACT_VERSION ||--o{ ARTIFACT_FILE : "文件 path"
    ARTIFACT_VERSION ||--o| ARTIFACT_TYPE : "类型与格式"
    ARTIFACT ||--o{ ARTIFACT_THREAD : "评论线程"
    ARTIFACT_THREAD ||--o{ ARTIFACT_COMMENT : "评论 n"
    ROUTINE ||--o{ ROUTINE_RUN : "运行 seq"
    BOT ||--o{ BOT_REQUEST : "请求"
    SESSION ||--o{ TURN_USAGE : "turn_end 内嵌"

    SESSION {
        text id PK
        text projectPath
        text origin
        int updatedAt
    }
    THREAD {
        text session_id PK
        text agent_id
        text acp_session_id
        int next_pos
    }
    ENTRY {
        text session_id PK
        int pos PK
        int turn
        text entry_id
        text kind
        text json
    }
    BLOB {
        text session_id PK
        text hash PK
        text mime
        blob data
    }
    ARTIFACT {
        text id PK
        text project
        text session_id
        int head
        int deleted_at
    }
    ARTIFACT_VERSION {
        text artifact_id PK
        int n PK
        int size
        int pages
    }
    ARTIFACT_FILE {
        text artifact_id PK
        int n PK
        text path PK
        text hash
    }
    ROUTINE_RUN {
        text routine_id PK
        int seq PK
        text run_id
        text session_id
        text status
    }
    WORKFLOW_TASK {
        text task_id PK
        text project_path
        text status
        text json
    }
    TURN_USAGE {
        int input
        int output
        int thought
        int cacheRead
        int cacheWrite
    }
    STOCK_PROJECT_META {
        text stock_id
        text name
    }
    STOCK_TRADE_PLAN {
        text plan_id
        text stock_id
    }
    STOCK_THESIS {
        text thesis_id
        text stock_id
    }
    STOCK_MEMORY {
        text stock_id
        text summary
    }
```

**图表来源**
- [db.ts:88-200](file://src/agent-host/threads/db.ts#L88-L200)
- [db.ts:200-300](file://src/agent-host/threads/db.ts#L200-L300)
- [storage.ts:380-470](file://src/agent-host/storage.ts#L380-L470)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)

### 生命周期与删除语义

几个容易误解的行为需要明确：

- **删除会话后，产物仍然保留**。`artifacts.session_id` 只是“谁创建了它”的记录，没有外键约束；`artifacts` 与 `threads` 之间不存在级联关系。产物列表通过 `project` 与当前账号可见性筛选，而不是通过会话是否存在筛选。
- **删除会话后，例程运行记录仍然保留**。`routine_runs.session_id` 可空且没有外键，运行历史属于例程本身。
- **删除会话后，工作流任务记录仍然保留**。`workflow_tasks` 只保存任务的结构化 JSON，不引用线程。
- **A 股文件完全独立于线程库**。股票档案、交易预案、研究论点、研究摘要都是本地文件，删除会话不会影响它们；反过来，删除这些文件也不会破坏已保存的会话，只是会话中的研究摘要快照可能仍在。
- **条目的级联删除是明确的**。`entries`、`blobs`、`outline_titles`、`set_aside` 都通过外键 `ON DELETE CASCADE` 跟随 `threads` 删除。
- **`origins` 没有外键**，因此级联不会自动清理它；删除会话时是否清理由显式语句决定（代码中提供 `deleteOrigins`）。
- **产物是软删除**。`artifacts.deleted_at` 标记删除时间，列表查询区分“未删除”和“已删除”，内容文件由内容目录的清扫逻辑回收。

会话本身还携带一批“运行视图”字段：`origin` 区分用户、子代理、例程、任务、Bot 主会话与 Bot 工作会话；`routine`、`task`、`bot` 分别记录归属；`stockMemory` 与 `stockMemoryRevision` 保存 A 股研究摘要快照及其修订号。这些字段都随会话记录一起保存，不进入 SQLite 线程表。

**章节来源**
- [db.ts:88-220](file://src/agent-host/threads/db.ts#L88-L220)
- [db.ts:220-300](file://src/agent-host/threads/db.ts#L220-L300)
- [storage.ts:430-583](file://src/agent-host/storage.ts#L430-L583)
- [routines.ts](file://src/shared/routines.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)

## 线程 SQLite 数据库

### 文件位置与打开流程

线程库是单个 SQLite 文件，由宿主把路径传给 `ThreadDb.open`；测试中以 `<目录>/state/threads.db` 构造该路径，说明它位于宿主的状态目录下。产物文件的字节不放在数据库里，而是放在单独的**内容目录**中，按内容哈希命名；打开连接时必须同时给出内容目录，否则产物无法写入。

打开流程分为四种情况：

1. **文件不存在**：创建目录后新建数据库，`PRAGMA user_version = 0`，写入完整架构并把版本设为 `SCHEMA_VERSION`。
2. **版本低于当前**：按顺序执行迁移脚本，在**一个事务**内完成所有步骤并更新 `user_version`。
3. **版本高于当前**：把状态标记为 `newer`，记录警告，本次运行**既不读也不写**线程与产物。
4. **文件损坏**：把数据库文件连同 `-wal`、`-shm` 一起改名旁置，必要时把内容目录也旁置，然后从空数据库重新开始。

只读打开（`openReader`）是另一条路径：它要求文件已经由写入连接创建并迁移到当前版本，使用 `PRAGMA query_only = ON`，不创建、不迁移、不旁置；版本不匹配时直接失败。这适合“另一个连接负责写入、本连接只读”的场景。

**章节来源**
- [db.ts:1060-1160](file://src/agent-host/threads/db.ts#L1060-L1160)
- [db.ts:1160-1280](file://src/agent-host/threads/db.ts#L1160-L1280)
- [db.test.ts:40-50](file://src/agent-host/threads/db.test.ts#L40-L50)

### SCHEMA_VERSION 与迁移

代码中 `SCHEMA_VERSION = 17`。迁移以 `PRAGMA user_version` 为准，映射表按“目标版本号”索引；新建数据库时，从基础表结构开始顺序拼接所有迁移脚本，得到当前版本的完整架构（`schemaAt`）。

| 版本 | 迁移内容 | 说明 |
| --- | --- | --- |
| 2 | 产物与产物版本 | 建立 `artifacts`、`artifact_versions` 与项目索引 |
| 3 | 例程运行 | 建立 `routine_runs` 与 `run_id` 唯一索引 |
| 4 | 大纲标题 | 建立 `outline_titles` |
| 5 | 多文件产物版本 | 建立 `artifact_files`，把旧的单文件 `hash` 迁为 `index.html`，再删除旧列 |
| 6 | 产物评论 | 建立评论线程与评论表 |
| 7 | 运行时声明/调用 | 建立运行时相关表（`RUNTIME_TABLES`） |
| 8 | 产物类型 | 建立 `artifact_types` |
| 9 | 工作流任务 | 建立 `workflow_tasks` |
| 10 | 消息来源 | 建立 `origins`，并从历史用户条目回填 |
| 11 | 暂存条目 | 建立 `set_aside` |
| 12 | 产物已读版本 | 增加 `artifacts.seen`，旧产物按当前 `head` 视为已读 |
| 13 | Token 缓存拆出输入 | 修正把缓存 token 重复计入输入的历史数据 |
| 14 | 产物归属账号 | 增加 `owner_account_id` 与索引 |
| 15 | 评论发送状态 | 增加每条评论的 `sent_at`、`sent_to` 并回填 |
| 16 | 自动修复监视 | 建立 `autofix_watches` 与其项目、阶段索引 |
| 17 | 清理已移除的条目类型 | 删除特定 `kind` 的条目与暂存条目 |

版本 17 是一个“删除型迁移”，使用 `json_valid` 保护 JSON 提取，避免损坏行导致迁移失败。版本 13 用 `json_extract` 判断缓存是否已经包含在输入中，只有在“总数能对上”时才做减法，属于可重复执行的数据修正。

**章节来源**
- [db.ts:1-20](file://src/agent-host/threads/db.ts#L1-L20)
- [db.ts:300-430](file://src/agent-host/threads/db.ts#L300-L430)
- [db.ts:430-480](file://src/agent-host/threads/db.ts#L430-L480)

### STRICT 表与 WITHOUT ROWID 的使用

所有表都声明为 `STRICT`，列类型被强制校验，避免历史数据把整数写成文本、把布尔写成任意字符串。`STRICT` 与 SQLite 的弱类型默认行为不同，写入错误类型会直接报错，这使“解析失败”尽早暴露在写入端，而不是延迟到读取端。

复合主键且按主键范围扫描的表使用 `WITHOUT ROWID`：

- `entries`：主键 `(session_id, pos)`，按会话和位置连续读取；
- `blobs`：主键 `(session_id, hash)`；
- `artifact_versions`、`artifact_files`、`artifact_types`；
- `artifact_threads`、`artifact_comments`；
- `routine_runs`、`outline_titles`、`set_aside`、`origins`、`workflow_tasks`。

`WITHOUT ROWID` 让行直接存放在主键 B 树上，省去额外的 rowid 索引；对于 `entries` 这种“按 `(session_id, pos)` 做范围扫描”的访问模式，分页读取只需要一次主键范围定位。`threads` 与 `artifacts` 保留 rowid 表，因为它们的查询更多是按单列主键或二级索引查找。

**章节来源**
- [db.ts:88-200](file://src/agent-host/threads/db.ts#L88-L200)
- [db.ts:200-300](file://src/agent-host/threads/db.ts#L200-L300)

### 主要表结构

#### `threads`

每个会话一行，保存会话视图的 JSON 与条目位置游标：

- `session_id TEXT PRIMARY KEY`
- `agent_id TEXT NOT NULL`
- `acp_session_id TEXT NOT NULL`
- `session_json TEXT NOT NULL`
- `next_pos INTEGER NOT NULL`
- `updated_at INTEGER NOT NULL`

`session_json` 是会话视图的快照（标题、配置、命令、用量、子代理、上下文、侧聊、速度、最后一次请求、缓存合计等），由 `parseStoredSession` 校验。它使会话在智能体连接之前也能显示。`next_pos` 是下一条目的位置，`updated_at` 用于产物链接缓存等按会话失效的判断。

#### `entries`

会话的全部条目，按位置排序：

- `session_id` 外键指向 `threads`，`ON DELETE CASCADE`
- `pos INTEGER`：会话内单调递增的位置
- `turn INTEGER`：开启该条目所属回合的条目位置
- `entry_id TEXT`：条目自身标识
- `kind TEXT`：条目类型（用户、智能体、思考、工具、计划、回合结束等）
- `json TEXT`：条目内容
- 主键 `(session_id, pos)`，`STRICT, WITHOUT ROWID`

`turn` 是反规范化字段：它把“回合边界”编码进索引，使分页可以从任意位置反推到回合起点，而不需要额外扫描。`kind` 与 `pos` 的组合索引支撑按类型倒序读取（例如最近的回合结束、最近的计划、最近的产物写入）。

#### `blobs`

会话内的媒体字节：

- `session_id` 外键指向 `threads`，`ON DELETE CASCADE`
- `hash TEXT`：内容哈希
- `mime TEXT`
- `data BLOB`
- 主键 `(session_id, hash)`，`STRICT, WITHOUT ROWID`

当条目的内联媒体超过 `INLINE_MEDIA_LIMIT`（32 KiB 的 base64 数据）时，字节被移入 `blobs`，条目中只保留 `blob` 哈希引用。读取时可以选择“只给引用”或“内联恢复字节”；若哈希不存在，会记录警告并把该媒体降级为不支持的占位。

#### 产物相关表

- `artifacts`：`id` 主键、`project`、`title`、`head`（当前版本号）、`session_id`、`created_at`、`updated_at`、`deleted_at`、`seen`、`owner_account_id`。
- `artifact_versions`：主键 `(artifact_id, n)`，记录 `size`、`pages`、`author`、`note`、`created_at`。
- `artifact_files`：主键 `(artifact_id, n, path)`，记录每个版本每个路径的内容哈希与大小；`hash` 有独立索引，用于判断某个内容是否仍被引用。
- `artifact_types`：主键 `(artifact_id, n)`，记录类型名与格式版本；没有行表示普通产物。
- `artifact_threads` 与 `artifact_comments`：评论线程与评论，线程按 `artifact_id` 级联，评论按 `(artifact_id, thread_id)` 级联；评论数量上限由 `src/shared/artifact-comments.ts` 中的常量控制。

`head` 与 `artifact_versions.n` 之间是**逻辑外键**，数据库没有声明约束；写入新版本时需要同时更新 `head`，这两步在同一个事务中完成。

#### `routine_runs`

- `routine_id TEXT`、`seq INTEGER`、`run_id TEXT`、`session_id TEXT`、`status TEXT`、`json TEXT`
- 主键 `(routine_id, seq)`，`STRICT, WITHOUT ROWID`
- `run_id` 唯一索引

`status` 用于筛选“已结束但未读”的运行；`json` 保存完整运行记录，包含 Token 用量。`session_id` 可以为空，且没有外键，因此删除会话不会删除运行历史。

#### `outline_titles`

- `session_id` 外键指向 `threads`，`ON DELETE CASCADE`
- `pos`、`title`
- 主键 `(session_id, pos)`

它保存消息大纲中用户消息的标题，读取用户消息时左连接取标题，避免每次重新截断文本。

#### `origins`

- `session_id`、`seq`、`text`、`json`
- 主键 `(session_id, seq)`，无外键

记录“不是用户发送”的消息来源，按加入顺序保存，用于从智能体自身历史重建线程时恢复这些标记。写入整条线程时保留该表；删除会话时不会自动级联，需要显式删除。

#### `set_aside`

- `session_id` 外键指向 `threads`，`ON DELETE CASCADE`
- `pos`、`entry_id`、`json`
- 主键 `(session_id, pos)`

保存“从某条消息编辑后暂时取下”的条目，直到下一次发送丢弃或用户恢复。

#### `workflow_tasks`

- `task_id TEXT PRIMARY KEY`
- `project_path TEXT NOT NULL`
- `status TEXT NOT NULL`
- `updated_at INTEGER NOT NULL`
- `json TEXT NOT NULL`
- `STRICT, WITHOUT ROWID`

工作流任务的全部轮次、泳道、箭头都在一个 JSON 记录中，只有智能体宿主写入；它不引用线程，因此步骤会话删除后任务仍在。

#### `autofix_watches`

版本 16 引入，按 PR 记录自动修复状态：`pr_url` 主键，项目路径、仓库、分支、阶段、最近提交、最近评审、触发摘要、推送提交、失败次数、尝试次数、停止原因、摘要、会话、是否隔离工作树、更新时间；并为项目路径与阶段建立索引。它不对线程建立外键。

#### 运行时声明/调用表

版本 7 引入运行时相关表，由 `runtime-db.ts` 统一提供表定义、声明写入与调用读取语句。`db.ts` 只引用 `RUNTIME_TABLES` 与若干封装函数，把运行时数据的细节隔离在独立模块中。这样运行时协议演进时，线程库只需要增加一次迁移，不需要在主表中增加列。

**章节来源**
- [db.ts:60-120](file://src/agent-host/threads/db.ts#L60-L120)
- [db.ts:120-220](file://src/agent-host/threads/db.ts#L120-L220)
- [db.ts:220-300](file://src/agent-host/threads/db.ts#L220-L300)
- [db.ts:300-430](file://src/agent-host/threads/db.ts#L300-L430)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [model.ts:20-60](file://src/agent-host/threads/model.ts#L20-L60)

### 索引

| 索引 | 表 | 列 | 用途 |
| --- | --- | --- | --- |
| `entries_by_id` | `entries` | `(session_id, entry_id)` 唯一 | 按条目标识定位位置 |
| `entries_by_kind` | `entries` | `(session_id, kind, pos)` | 按类型倒序读取，例如最近的回合结束、计划、产物写入、用量 |
| `artifacts_by_project` | `artifacts` | `(project, updated_at)` | 项目内产物列表按更新时间排序 |
| `artifacts_by_owner` | `artifacts` | `(owner_account_id)` | 按账号过滤可见产物 |
| `routine_runs_by_id` | `routine_runs` | `(run_id)` 唯一 | 按运行标识查找 |
| `artifact_files_by_hash` | `artifact_files` | `(hash)` | 判断内容哈希是否仍被引用 |
| `idx_autofix_project` | `autofix_watches` | `(project_path)` | 按项目筛选自动修复监视 |
| `idx_autofix_phase` | `autofix_watches` | `(phase)` | 按阶段筛选 |

`entries` 的主键本身已经覆盖 `(session_id, pos)` 的范围扫描；`entries_by_kind` 则服务“只看某一类条目”的查询，避免扫描全部条目。

**章节来源**
- [db.ts:88-200](file://src/agent-host/threads/db.ts#L88-L200)
- [db.ts:260-290](file://src/agent-host/threads/db.ts#L260-L290)

### 分页读取

线程库不为“一次读完整条会话”设计，而是按页读取。三个常量决定页的边界：

- `PAGE_ENTRIES = 60`：至少回看 60 个条目；
- `PAGE_LIMIT = 500`：单页最多 500 个条目；
- `WINDOW_TURNS = 3`：内存至少完整保留最近 3 个回合。

读取时先用 `pageStart` 在“指定位置之前的若干行”中求 `MIN(turn)`，得到回合起点；再用 `pageFloor` 按偏移取一个下界；最后用 `range` 读取 `pos >= start AND pos < end` 的主键范围。`windowStart` 则从最新行倒序计数，当条目数和回合数都达到阈值时返回起点；如果整条会话不够长，起点为 0。

这种设计让“打开一条很长会话”只触碰最近的若干页，而不是把几十万条 JSON 全部解析。`model.ts` 中另有 `pageStart` 的注释说明：页至少回看 `PAGE_ENTRIES` 个条目，然后延伸到它们所在回合的起点，除非该回合超过 `PAGE_LIMIT`。

读取结果的传输也按分片处理：`loadEncoded` 以约 2 MiB 为目标把条目封口成独立 JSON 数组，避免 worker 与宿主之间出现巨型连续字符串；分片使用可转移的 `Uint8Array`，减少拷贝。

**章节来源**
- [model.ts:20-30](file://src/agent-host/threads/model.ts#L20-L30)
- [model.ts:360-370](file://src/agent-host/threads/model.ts#L360-L370)
- [model.ts:515-535](file://src/agent-host/threads/model.ts#L515-L535)
- [db.ts:480-620](file://src/agent-host/threads/db.ts#L480-L620)

### gzip 压缩

工具条目的 JSON 往往包含大段命令输出或文件内容。写入时，满足以下条件的条目会被透明压缩：

- `kind` 为 `tool`；
- JSON 长度不小于 16 KiB；
- JSON 中不包含 `"blob"` 引用（说明没有外联媒体）；
- 压缩后字符串长度小于原长度的 85%。

压缩格式为 `KTGZ:` 前缀加 gzip（级别 3）后的 base64。读取时若前缀存在则解压；解压失败返回空值，条目被当作不可解析并记录错误。该方案保持 `STRICT` 的 `TEXT` 列兼容：历史明文行不需要迁移，新旧行可以共存。选择 85% 阈值是为了避免“压缩后更大”的极端情况。

**章节来源**
- [db.ts:20-60](file://src/agent-host/threads/db.ts#L20-L60)

### 事务边界

SQLite 连接是同步的，事务封装在 `src/agent-host/sqlite.ts`：

- `BEGIN`；
- 执行回调；
- 成功则 `COMMIT`；
- 失败则 `ROLLBACK`，如果回滚本身失败（例如磁盘满导致 SQLite 已经自行结束事务），保留第一个错误。

线程库在以下位置使用事务：

- **建库与迁移**：一条 `BEGIN; ... PRAGMA user_version = N; COMMIT;` 语句完成；
- **整条线程写入**：条目、线程头、媒体、大纲标题等在同一事务中落盘；
- **产物写入**：新版本、版本文件、类型行与 `head` 更新在同一事务中；
- **例程运行写入**：运行记录与状态更新在同一事务中；
- **批量清理与恢复**：暂存条目、来源记录、产物删除等成组操作。

事务边界的原则是“一个逻辑变更要么全部可见，要么全部不可见”。例如产物新版本必须先写 `artifact_versions` 与 `artifact_files`，再更新 `artifacts.head`；如果分两步提交，读者可能看到 `head` 指向一个不存在的版本。

**章节来源**
- [sqlite.ts:1-21](file://src/agent-host/sqlite.ts#L1-L21)
- [db.ts:1240-1300](file://src/agent-host/threads/db.ts#L1240-L1300)
- [db.ts:1660-1720](file://src/agent-host/threads/db.ts#L1660-L1720)
- [db.ts:2060-2120](file://src/agent-host/threads/db.ts#L2060-L2120)

### worker 中同步执行 SQLite

`node:sqlite` 的 API 是同步的：一次查询会阻塞调用线程直到磁盘返回。如果直接在宿主主线程执行，长会话分页、产物列表或搜索扫描会阻塞事件循环，导致窗口无响应、IPC 延迟、定时器漂移。

因此线程库整体运行在**线程 worker** 中。`db.ts` 顶部明确写明：“`node:sqlite` 是同步的，所以这里运行在线程 worker 中，绝不运行在宿主事件循环上。”宿主通过消息请求 worker，worker 完成读取或写入后返回结果；耗时的 gzip 压缩、JSON 解析、分片封口也在 worker 内完成。宿主只处理消息与结果，不直接触碰数据库句柄。

```mermaid
sequenceDiagram
    participant UI as "渲染进程"
    participant HOST as "宿主 agent-host"
    participant WORKER as "线程 worker"
    participant DB as "ThreadDb"
    participant SQL as "threads.db"

    UI->>HOST: 请求会话线程页
    HOST->>WORKER: 加载指定会话与位置
    WORKER->>DB: pageStart / pageFloor / range
    DB->>SQL: 主键范围查询
    SQL-->>DB: 行结果
    DB-->>WORKER: 解码 KTGZ、恢复媒体
    WORKER->>WORKER: 按 2 MiB 封口分片
    WORKER-->>HOST: 分片 JSON 数组
    HOST-->>UI: 渲染线程页
```

**图表来源**
- [db.ts:1-20](file://src/agent-host/threads/db.ts#L1-L20)
- [db.ts:480-620](file://src/agent-host/threads/db.ts#L480-L620)
- [model.ts:20-30](file://src/agent-host/threads/model.ts#L20-L30)

**章节来源**
- [db.ts:1-20](file://src/agent-host/threads/db.ts#L1-L20)
- [db.ts:480-620](file://src/agent-host/threads/db.ts#L480-L620)

### PRAGMA 与连接配置

每次连接都会设置：

| PRAGMA | 值 | 作用 |
| --- | --- | --- |
| `journal_mode` | `WAL` | 读写并发、崩溃恢复 |
| `synchronous` | `NORMAL` | 在 WAL 下兼顾安全与写入速度 |
| `foreign_keys` | `ON` | 启用外键级联 |
| `busy_timeout` | `5000` | 等待锁最多 5 秒 |
| `cache_size` | `-32000` | 约 32 MiB 页缓存 |
| `temp_store` | `MEMORY` | 临时表放内存，减少落盘抖动 |
| `mmap_size` | `268435456` | 只读内存映射上限 256 MiB，不支持时静默忽略 |
| `auto_vacuum` | `INCREMENTAL` | 仅在建库、第一张表创建前设置 |

只读连接额外设置 `query_only = ON`，防止误写。

**章节来源**
- [db.ts:1080-1160](file://src/agent-host/threads/db.ts#L1080-L1160)

### 错误分类与损坏恢复

线程库把 SQLite 的原始错误映射为四类：

| 错误码 | 触发条件 | 处理 |
| --- | --- | --- |
| `unavailable` | 数据库尚未打开 | 返回兜底值或抛出“未打开” |
| `corrupt` | `SQLITE_CORRUPT` 或 `SQLITE_NOTADB` | 写入连接旁置损坏文件并重建；只读连接只报错 |
| `conflict` | `SQLITE_CONSTRAINT` | 作为约束冲突返回 |
| `full` | `SQLITE_FULL`、`ENOSPC`，或 `SQLITE_IOERR` 且磁盘剩余不足 64 MiB | 作为磁盘满返回 |

损坏恢复的步骤：

1. 尝试关闭连接（关闭失败也继续）；
2. 用 ISO 时间戳生成后缀，把 `threads.db`、`threads.db-wal`、`threads.db-shm` 一起改名；
3. 如果配置了内容目录，把内容目录也改名为 `内容目录.corrupt-<时间戳>`；若移动失败，则本次运行禁用内容清扫，避免误删；
4. 记录错误日志；
5. 重新连接，创建空数据库。

状态值 `recovered` 与计数 `recoveries` 会保留在实例上，便于宿主提示用户。只读连接不会旁置文件，它把损坏抛给调用方，由写入连接负责真正恢复。

**章节来源**
- [db.ts:480-560](file://src/agent-host/threads/db.ts#L480-L560)
- [db.ts:560-620](file://src/agent-host/threads/db.ts#L560-L620)
- [db.ts:1180-1240](file://src/agent-host/threads/db.ts#L1180-L1240)

## JSON 状态文件

### JsonFile 的生命周期

宿主的状态文件统一由 `JsonFile<T>` 管理。构造参数包括：

- `file`：文件路径；
- `version` 与 `migrations`：版本号与迁移函数表；
- `parse`：把原始对象解析为强类型，返回字符串表示校验失败；
- `empty`：文件缺失或损坏时的空状态；
- `log`：日志函数；
- `debounceMs`：防抖延时，默认 500 ms；
- `compact`：大文件频繁重写时不缩进；
- `serialize` / `serializeRaw`：序列化钩子；
- `retryMs`：失败重试的首次等待，默认 5 秒；
- `now`、`writeFile`、`onWrite`：测试注入点。

实例上暴露 `status`、`readOnly`、`backupPath`，并提供 `save`、`flush`、`flushWritten`、`onWrite`。

```mermaid
stateDiagram-v2
    [*] --> missing
    missing --> ok : "读到有效文件"
    missing --> migrated : "版本较旧并完成迁移"
    missing --> corrupt : "JSON 无效或校验失败"
    missing --> newer : "版本高于当前"
    ok --> ok : "后续保存"
    migrated --> ok : "迁移后写回"
    corrupt --> corrupt : "已旁置，等待人工处理"
    newer --> newer : "只读，不写盘"
```

**图表来源**
- [storage.ts:122-200](file://src/agent-host/storage.ts#L122-L200)
- [storage.ts:200-330](file://src/agent-host/storage.ts#L200-L330)
- [storage.ts:330-390](file://src/agent-host/storage.ts#L330-L390)

**章节来源**
- [storage.ts:122-200](file://src/agent-host/storage.ts#L122-L200)

### 版本迁移

`migrate(raw, current, migrations)` 的规则：

- 原始值必须是 JSON 对象，不能是数组或 `null`；
- `version` 必须是大于等于 1 的整数；
- 如果 `version > current`，返回 `newer`，文件保持原样，本次运行只读；
- 如果某个中间版本没有迁移函数，返回 `invalid`；
- 否则从文件版本逐级执行到当前版本，每一步都把 `version` 设为 `v + 1`。

迁移函数是纯函数：输入一个对象，返回升级后的新对象，不修改入参。这样可以在单元测试中逐版本验证。迁移完成后，`JsonFile` 会把升级后的数据重新保存一次，使磁盘上的版本号同步到当前版本。

如果迁移返回 `invalid`，`JsonFile` 不会尝试“猜测”数据，而是走损坏处理：把文件旁置，从空状态启动。这是有意的保守策略——半迁移的数据比空数据更危险。

**章节来源**
- [storage.ts:50-90](file://src/agent-host/storage.ts#L50-L90)
- [storage.ts:280-330](file://src/agent-host/storage.ts#L280-L330)

### 原子替换

写入流程是经典的“临时文件 + 刷盘 + 改名”：

1. 确保父目录存在；
2. 以写模式打开 `<file>.tmp`；
3. 写入 UTF-8 内容；
4. 调用 `handle.sync()` 把数据刷到磁盘；
5. 关闭句柄；
6. 用 `renameWithRetry` 把临时文件改名为目标文件；
7. 通知观察者写入成功。

任何一步失败，都会尝试删除临时文件，通知观察者失败，并把错误抛给调用方。`rename` 在同一文件系统内是原子操作，因此读者要么看到旧文件，要么看到新文件，不会看到“写了一半的 JSON”。

序列化时会统一追加一个换行符；如果使用 `serializeRaw`，则跳过 `JSON.stringify`，由调用方直接给出完整 JSON 文本，适合局部增量序列化缓存。

**章节来源**
- [storage.ts:95-122](file://src/agent-host/storage.ts#L95-L122)
- [storage.ts:390-440](file://src/agent-host/storage.ts#L390-L440)

### 重试

`renameWithRetry` 针对 Windows 上扫描器或索引器短暂占用句柄的情况，对 `EPERM`、`EACCES`、`EBUSY` 做有限重试：最多 5 次尝试（首次加 4 次重试），等待时间依次为 50、100、150、200 毫秒。其他错误立即抛出。

写入失败后的重试由 `JsonFile` 自己负责：

- 失败时保留待写数据（如果后续没有新的保存覆盖它）；
- 计算延时 `min(retryMs * 2^failures, 60000)`，默认首次 5 秒，之后 10、20、40、60 秒封顶；
- 定时器调用 `unref()`，不阻止进程退出；
- 成功后把连续失败计数清零。

同一时刻只有一个写入在飞：`writing` Promise 串行化所有写盘，避免两次 `rename` 竞争同一个临时文件。

**章节来源**
- [storage.ts:75-100](file://src/agent-host/storage.ts#L75-L100)
- [storage.ts:390-470](file://src/agent-host/storage.ts#L390-L470)

### 防抖

`save` 不是立即写盘，而是调度一次防抖写入：

- 保存最新的待写数据；
- 默认延时 500 ms；
- 如果已有定时器，且新延时更短，则取消旧定时器、提前写入；
- 如果新延时更长或相同，则保留旧定时器。

这允许调用方对“用户连续输入标题”这类高频变更使用较长防抖，对“即将退出”使用 `delayMs: 0` 立即落盘。`flush()` 会等待在飞写入；`flushWritten()` 返回最后一次写入是否成功，适合退出前检查。

**章节来源**
- [storage.ts:350-390](file://src/agent-host/storage.ts#L350-L390)
- [storage.ts:440-470](file://src/agent-host/storage.ts#L440-L470)

### 损坏处理

加载时的判定顺序：

1. `readFile` 返回 `ENOENT`：状态 `missing`，返回空状态；
2. `JSON.parse` 失败：进入损坏处理；
3. `migrate` 返回 `newer`：状态 `newer`，只读，返回空状态；
4. `migrate` 返回 `invalid`：进入损坏处理；
5. `parse` 返回字符串：进入损坏处理；
6. 否则状态为 `ok` 或 `migrated`。

损坏处理会：

- 用 `corruptName(file, now)` 生成备份名，时间戳中的 `:` 与 `.` 替换为 `-`，保证跨平台合法；
- 把原文件改名到备份路径；
- 记录 `status = 'corrupt'` 与 `backupPath`；
- 记录错误日志，说明文件被旁置、应用从空状态启动；
- 返回空状态。

备份文件不会被自动删除，用户可以事后检查或手工恢复。

**章节来源**
- [storage.ts:122-160](file://src/agent-host/storage.ts#L122-L160)
- [storage.ts:280-350](file://src/agent-host/storage.ts#L280-L350)

### 写入观察与磁盘满处理

宿主可以在某个根目录上注册写入观察者：

- `observeStorageWrites(rootDir, listener)` 返回取消订阅函数；
- `notifyStorageWrite(file, ok, error)` 只在文件位于该根目录下时通知；
- 判断使用 `path.resolve` 与 `path.relative`，排除根目录自身与越界路径；
- 观察者按根目录隔离，避免并发测试宿主互相串扰。

每次写入成功或失败都会产生 `StorageWriteOutcome`。JSON 文件在两种情况下都会通知：使用默认的 `writeFileAtomic` 时由原子写入函数通知；注入自定义 `writeFile` 时由 `JsonFile` 自己通知，保证不重复也不遗漏。

磁盘满的最终判别集中在 `src/agent-host/disk-full.ts`：它提供 `isDiskFullError` 与 `StorageWriteOutcome` 类型。JSON 写入本身不特殊处理 `ENOSPC`，而是走“保留待写数据 + 指数退避重试 + 通知观察者”的路径；SQLite 写入则把 `SQLITE_FULL`、`ENOSPC` 或“I/O 错误且剩余空间不足 64 MiB”统一映射为 `full`，让上层可以提示用户释放空间。

**章节来源**
- [storage.ts:100-150](file://src/agent-host/storage.ts#L100-L150)
- [storage.ts:390-440](file://src/agent-host/storage.ts#L390-L440)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [db.ts:540-600](file://src/agent-host/threads/db.ts#L540-L600)

### 状态文件中的实体

JSON 状态文件承载的实体包括：

- **项目**：`ProjectRecord` 以 `path` 为标识，记录名称、自定义名称标记、图标、附加源目录、添加/打开/置顶/归档时间、排序、会话排序模式、项目脚本；`ProjectsFile` 还保存“无项目”分组与置顶分组的排序状态。
- **会话**：`SessionRecord` 保存智能体、ACP 会话标识、项目路径、Scratch 标记、归属项目、授权目录快照、标题与标题来源、时间戳、父会话、来源、例程/任务/Bot 引用、权限策略、队列、缓存、模型、服务商、工作树、最后回合、回退记录、A 股研究摘要快照等。
- **例程**：例程定义由 `src/shared/routines.ts` 校验，包含名称、选项、路径、读取根、提示词长度等上限；运行记录在 SQLite 中。
- **工作流**：会话记录中的 `task` 引用指向 `workflow_tasks` 中的任务；任务本身只保存 JSON。
- **Bot**：会话记录中的 `bot`、`botContext`、`botDelivery` 字段保存 Bot 归属、跨机上下文与交付状态；Bot 请求的来源类型由 `src/shared/bots.ts` 校验。
- **Token 用量**：会话的 `session_json.usage`、`turn_end` 条目的 `$.usage`、例程运行的 `json.$.usage` 三处保存；`src/shared/turn-usage.ts` 提供从回合样本估算成本、判断成本是否有效的辅助函数。

**章节来源**
- [storage.ts:470-583](file://src/agent-host/storage.ts#L470-L583)
- [routines.ts](file://src/shared/routines.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [thread.ts](file://src/shared/thread.ts)

## A 股文件格式与字段上限

### 文件布局

A 股数据全部是本地文件，保存在**工作区根目录**或**用户数据目录**，以 JSON 或 Markdown 形式组织。它们与线程 SQLite 完全解耦：

- 股票档案（`StockProjectMeta`）：记录股票名称、代码、备注等基础信息；
- 交易预案（`StockTradePlan`）：记录交易计划、方向、价位、止损、仓位、理由等；
- 研究论点（`StockThesis`）：记录论点正文与时间线；
- 研究摘要（`StockMemory`）：记录研究结论、来源会话、大盘复盘、身位、会话阶段等上下文；
- 板块与概念：置顶板块、自定义板块、概念及其成分。

主进程负责读写这些文件，渲染进程通过状态仓库 `src/renderer/src/stores/stocks.ts` 读取并展示，动作通过 `src/main/ashare-actions.ts` 处理。`src/main/ashare-stocks.ts` 是文件落盘与加载的实现位置。所有读写都是本机文件操作，不依赖外部服务。

### 校验权威与字段上限

字段上限**不在本文复制具体数值**，以免文档与源码常量漂移。唯一权威是 `src/shared` 中的校验器：

| 约束类别 | 校验位置 | 说明 |
| --- | --- | --- |
| 股票档案字段 | `src/shared/ashare-stocks.ts` | 名称、代码、备注等字段的必填规则与字符上限 |
| 交易预案字段 | `src/shared/ashare-stocks.ts` | 预案标题、标的、方向、价位、止损、仓位、理由等字段的字符上限 |
| 研究论点时间线 | `src/shared/ashare-stocks.ts` | 时间线条目数量与单条文本长度上限 |
| 置顶板块数量 | `src/shared/ashare-stocks.ts` | 置顶板块的数量上限 |
| 自定义板块数量 | `src/shared/ashare-stocks.ts` | 自定义板块的数量上限 |
| 板块成分数量 | `src/shared/ashare-stocks.ts` | 单个板块可包含的股票数量上限 |
| 概念数量 | `src/shared/ashare-stocks.ts` | 概念数量与名称长度上限 |
| 批量写入条数 | `src/shared/ashare-stocks.ts` | 单次批量操作的条目数上限 |
| 研究摘要字数 | `src/shared/stock-memory.ts` | 研究摘要正文的字符上限 |
| 研究摘要来源会话数 | `src/shared/stock-memory.ts` | 来源会话列表的数量上限 |
| @ 提及解析 | `src/shared/ashare-mentions.ts` | 提示词中股票提及的识别与数量约束 |

修改上限时必须同时修改校验器、主进程写入路径与界面提示，三者保持一致；否则会出现“界面允许输入、落盘被拒”或“旧文件无法再次通过校验”的问题。

### 会话中的研究摘要快照

会话记录可以携带 `stockMemory` 与 `stockMemoryRevision`：前者是研究摘要的快照，后者是修订标识。加载会话状态时，`src/agent-host/storage.ts` 调用 `parseStockMemory` 校验快照；校验失败会按状态文件的损坏/迁移流程处理。这样做的目的是让会话在恢复时保持与当时一致的 A 股研究上下文，同时避免每次启动都重新读取全部文件。

快照不是权威数据源：权威数据仍在工作区根目录或用户数据目录的 A 股文件中；会话快照只是“当次对话看到的版本”。

> 研究摘要、研究论点、交易预案等均为研究辅助材料，仅供研究参考，**不构成投资建议**。

**章节来源**
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [storage.ts:1-40](file://src/agent-host/storage.ts#L1-L40)

## 迁移路径与版本管理建议

### 现有迁移路径

两种载体都采用“线性版本号 + 单步迁移”：

- **SQLite**：`PRAGMA user_version` 从 0 到 17；新库通过 `schemaAt(17)` 重放全部迁移；旧库在一个事务内依次执行 `MIGRATIONS[version+1]` 到 `MIGRATIONS[17]`。
- **JSON**：文件内 `version` 字段；`migrate` 从文件版本逐级执行到当前版本；每一步都是纯函数。

### 版本管理建议

1. **只追加，不修改历史迁移**。已经发布的迁移脚本是数据契约的一部分；修改它会让不同用户得到不同的中间状态。
2. **版本号连续**。JSON 迁移如果缺少中间版本，`migrate` 会返回 `invalid` 并把文件旁置；SQLite 则会把缺失步骤当作空字符串，导致架构不完整。因此每次提升版本都必须有对应迁移。
3. **迁移必须幂等或只执行一次**。SQLite 迁移由 `user_version` 保证只执行一次；JSON 迁移由版本号保证。删除型迁移（如版本 17）应使用 `json_valid` 等保护，避免半损坏行中断整个升级。
4. **在事务中迁移**。SQLite 的建库与升级都是一条 `BEGIN ... COMMIT`；JSON 的迁移结果在内存完成后才写回，写回失败会走重试。
5. **保护降级**。更高版本的文件只读、不覆盖：SQLite 标记 `newer` 后本次运行不读不写；JSON 标记 `newer` 后 `save` 直接返回。这样旧版本应用不会把新数据“降级写坏”。
6. **用 `schemaAt(n)` 做回归测试**。对每个历史版本构造数据库，验证升级到当前版本后的表、索引与关键查询。
7. **A 股文件保持向后可读**。新增字段应允许缺失；删除字段前应先经过一个“只读兼容”周期；上限调整要同时考虑旧文件是否仍能通过校验。
8. **发布前备份**。升级前复制状态文件、`threads.db` 及其 `-wal`、`-shm`，以及产物内容目录；这样即使迁移失败也可以回退。

**章节来源**
- [db.ts:300-480](file://src/agent-host/threads/db.ts#L300-L480)
- [db.ts:1160-1200](file://src/agent-host/threads/db.ts#L1160-L1200)
- [storage.ts:50-90](file://src/agent-host/storage.ts#L50-L90)
- [storage.ts:280-330](file://src/agent-host/storage.ts#L280-L330)

## 备份与恢复流程

### 需要备份的内容

| 内容 | 位置 | 说明 |
| --- | --- | --- |
| 线程数据库 | 状态目录下的 `threads.db` | 会话条目、媒体、产物元数据、例程运行、工作流任务 |
| WAL 与共享内存 | `threads.db-wal`、`threads.db-shm` | 与主库一起复制，否则可能丢失最近提交 |
| 产物内容 | 内容目录 | 按哈希命名的产物文件字节 |
| JSON 状态文件 | 状态目录 | 项目、会话视图、例程定义、Bot 元数据等 |
| A 股文件 | 工作区根目录或用户数据目录 | 股票档案、交易预案、研究论点、研究摘要 |
| 用户自有目录 | `.kettu` 下的 `agents`、`harnesses` | 应用数据目录之外、卸载后仍保留的用户内容 |

`src/shared/storage.ts` 定义了用户自有目录的名称：`.kettu`、`agents`、`harnesses`。这些目录与宿主自己的数据目录分开，备份时应一并考虑。

### 一致性备份

最稳妥的做法是**退出应用后复制**，让 `flush()` 完成所有防抖写入。若必须在运行中备份：

- 不要只复制 `threads.db`；WAL 模式下最近的提交可能在 `-wal` 中；
- 同时复制 `-wal` 与 `-shm`，或者使用 SQLite 的在线备份能力生成一致快照；
- 复制 JSON 文件时忽略 `.tmp` 临时文件；
- 复制产物内容目录时保持哈希文件名不变。

### 恢复流程

1. 停止应用，确保没有进程持有数据库句柄；
2. 将现有状态目录整体移走，作为回退点；
3. 恢复 JSON 状态文件、`threads.db`、`-wal`、`-shm` 与产物内容目录；
4. 删除任何不属于该数据库的残留 `-wal`、`-shm`，避免 SQLite 用错误的日志重放；
5. 启动应用，观察日志：
   - `Migrated ...` 表示迁移成功；
   - `is damaged ... moved to ...` 表示数据库损坏并被旁置；
   - `could not be read ... moved to ...` 表示 JSON 文件损坏并被旁置；
   - `has schema version ... newer than this app understands` 表示版本过高，本次只读；
6. 打开会话列表、产物预览与 A 股面板，确认数据完整；
7. 若发现损坏，保留 `.corrupt-*` 文件与内容目录的 `.corrupt-*` 副本，再做人工分析。

### 损坏后的恢复选项

- **数据库损坏**：旁置文件包括 `threads.db.corrupt-<时间戳>`、对应的 `-wal`、`-shm`，以及 `内容目录.corrupt-<时间戳>`。可以把旁置文件作为候选，用 SQLite 工具做完整性检查后再决定是否替换回去。
- **JSON 损坏**：旁置文件名为 `<原文件名>.corrupt-<ISO 时间戳>.json`；应用从空状态启动。修复后的文件可以手工放回，应用下次启动会重新加载并迁移。
- **磁盘满**：先释放空间；JSON 写入会在退避后自动重试，SQLite 写入会返回 `full` 并提示用户。若应用已退出，未落盘的数据可能只存在于内存中，需要在释放空间后重新操作。

**章节来源**
- [storage.ts:95-150](file://src/agent-host/storage.ts#L95-L150)
- [storage.ts:280-350](file://src/agent-host/storage.ts#L280-L350)
- [db.ts:1160-1240](file://src/agent-host/threads/db.ts#L1160-L1240)
- [storage.ts:1-10](file://src/shared/storage.ts#L1-L10)

## 性能考量

| 机制 | 作用 |
| --- | --- |
| WAL + `synchronous = NORMAL` | 读写并发，减少每次提交的 fsync 开销 |
| 32 MiB 页缓存 | 长会话反复分页时减少磁盘读取 |
| `temp_store = MEMORY` | 临时表与排序放内存，降低落盘抖动 |
| 256 MiB mmap | 只读映射减少页复制，不支持时自动回退 |
| `WITHOUT ROWID` 复合主键 | 按 `(session_id, pos)` 范围扫描只走一棵 B 树 |
| `entries_by_kind` | 按类型读取最近记录，避免全表扫描 |
| 反规范化 `turn` 列 | 分页时直接定位回合起点 |
| 工具条目 gzip | 大段命令输出压缩后落盘，减少 I/O 与数据库体积 |
| 32 KiB 媒体阈值 | 小媒体内联、大媒体按哈希去重存 blob |
| 2 MiB 分片 | 避免 worker 与宿主之间传递巨型字符串 |
| `instr(entries.json, ?)` 前置短路 | 对不含 JSON 转义字符的查询先做廉价的子串判断，跳过大量 JSON 解析 |
| 产物链接结果 LRU（128 条） | 按 `(sessionId, updated_at)` 命中，避免重复扫描回复 |
| 防抖 + 串行写 | 合并高频 JSON 变更，避免并发改名竞争 |

这些优化共同服务于两个目标：**打开长会话要快**，**频繁的小状态变更不能拖慢主循环**。前者靠分页、索引与缓存；后者靠 worker 隔离、防抖与原子写。

[本节为通用性能说明，不需要源码引用]

## 故障排查

| 现象 | 可能原因 | 处理建议 |
| --- | --- | --- |
| 启动后会话列表为空，日志出现 `is damaged` | 数据库损坏，已被旁置 | 查找 `threads.db.corrupt-*`，用 SQLite 工具检查后决定是否恢复 |
| 某个 JSON 状态丢失，出现 `.corrupt-*.json` | JSON 解析失败或校验失败 | 检查备份文件，修复后放回；应用会重新加载并迁移 |
| 日志出现 `newer than this app understands` | 文件来自更高版本应用 | 升级应用，或恢复旧版本备份；本次运行不会覆盖文件 |
| 保存失败并反复重试 | 磁盘满、权限不足或文件被占用 | 释放空间、检查权限；`EPERM`/`EACCES`/`EBUSY` 会做有限重试 |
| 产物图片显示“媒体缺失” | `blobs` 中对应哈希不存在 | 检查内容目录与数据库是否来自同一次备份 |
| 产物列表为空但数据库有记录 | 内容目录未随数据库恢复，或 `head` 指向缺失版本 | 恢复内容目录；检查 `artifact_versions` 与 `artifact_files` 是否一致 |
| 只读连接报 schema 版本不匹配 | 写入连接尚未完成迁移，或应用版本不一致 | 先让写入连接完成迁移，再打开只读连接 |
| A 股文件保存被拒绝 | 超过 shared 校验器定义的字段或数量上限 | 按校验错误提示缩减内容；不要绕过校验直接写文件 |
| 批量写入部分失败 | 批量操作未整体校验或中途失败 | 检查 `src/main/ashare-actions.ts` 的调用路径与错误提示 |

**章节来源**
- [db.ts:540-620](file://src/agent-host/threads/db.ts#L540-L620)
- [db.ts:1180-1240](file://src/agent-host/threads/db.ts#L1180-L1240)
- [storage.ts:75-150](file://src/agent-host/storage.ts#L75-L150)
- [storage.ts:280-350](file://src/agent-host/storage.ts#L280-L350)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)

## 结论

Kettu 的数据层用“两套载体、一套版本纪律”解决了不同读写特征的冲突：

- **线程走 SQLite**：`STRICT` 保证类型，`WITHOUT ROWID` 让按位置分页只走主键 B 树，`turn` 反规范化让回合起点可直接定位，工具条目 gzip 与媒体 blob 控制体积，worker 隔离让同步 SQLite 不阻塞宿主事件循环。
- **状态走 JSON**：版本化迁移、临时文件 + fsync + rename 的原子替换、指数退避重试、按根目录隔离的写入观察，以及损坏旁置，保证“要么旧数据、要么新数据”，不会留下半个文件。
- **生命周期刻意解耦**：删除会话保留产物、例程运行与工作流任务；A 股文件完全独立于线程库。理解这一点，才能正确设计清理、备份与恢复流程。
- **A 股上限以 shared 校验为准**：字段、数量、批量条数、研究摘要字数与来源会话数都由 `src/shared` 定义，主进程与界面应共同遵守，研究输出不构成投资建议。

迁移与备份的核心建议是：只追加迁移、保持版本连续、升级前备份、恢复时连同 WAL 与内容目录一起恢复，并把 `.corrupt-*` 文件视为可分析的证据而不是垃圾。