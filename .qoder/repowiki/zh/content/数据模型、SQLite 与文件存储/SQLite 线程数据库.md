# SQLite 线程数据库

<cite>
**本文引用的文件**
- [db.ts](file://src/agent-host/threads/db.ts)
- [model.ts](file://src/agent-host/threads/model.ts)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [store.ts](file://src/agent-host/threads/store.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [origins.ts](file://src/agent-host/threads/origins.ts)
- [digest.ts](file://src/agent-host/threads/digest.ts)
- [sqlite.ts](file://src/agent-host/sqlite.ts)
- [messages.ts](file://src/agent-host/search/messages.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排查指南](#排查指南)
9. [结论](#结论)

## 引言

线程数据库是整个应用「会话历史」的本地持久化底座：每个会话（线程）的头信息、逐条消息条目、图片与音视频等媒体、以及会话产出的制品（artifact）、例程运行记录、工作流任务、消息来源标记等，全部落在同一个 SQLite 文件中。它被设计为**只读分页 + 追加写入**的工作负载：界面一次只取一页，写入以「条目批次」为单位提交，因此数据库在长时间使用后仍能保持稳定的读取延迟。

本章围绕 `src/agent-host/threads/` 目录展开，重点回答四个问题：

- 数据放在哪里、以什么方式被打开与升级；
- 每张表的职责、主键与索引为什么这样设计；
- 分页读取、透明压缩与事务边界如何工作；
- 当数据库损坏、版本过新、搜索索引不一致或体积膨胀时该如何处置。

需要强调的是：线程库、制品、预案与研究论点等数据均为**本地 JSON/Markdown 文件与本地 SQLite 文件**，不存在任何远端存储服务；本章描述的能力完全在本机完成。

## 项目结构

线程数据库的实现集中在 `src/agent-host/threads/`，各模块职责如下。

| 模块 | 职责 |
| --- | --- |
| `db.ts` | 数据库实现主体：schema 定义与迁移、`ThreadDb` 类、分页读取、写入、制品/例程/任务/运行时子接口、压缩与恢复 |
| `model.ts` | 存储层类型与常量：`PAGE_ENTRIES`、`PAGE_LIMIT`、`WINDOW_TURNS`、`INLINE_MEDIA_LIMIT`、`StoredThread`/`ThreadPage`/`ThreadWrite`、`mapRefs`、`parseStoredSession`、`turnOf` 等 |
| `runtime-db.ts` | 制品运行时子库：`RUNTIME_TABLES`（`artifact_runtime`、`artifact_data`、`artifact_data_totals`、`artifact_consents`）、`prepareRuntime`、`putDeclaration`、`declarationAt`、`runtimeCall` |
| `protocol.ts` | worker 协议：`ThreadRequest`、`ThreadReply`、`EncodedThreadLoad`、`ThreadDbStatus`、`ThreadErrorCode` |
| `service.ts` | 可测试的纯逻辑层，把协议请求翻译为对 `ThreadDb` 的调用 |
| `transfer.ts` | 大条目零拷贝回传：`Transferable` 封装、分片阈值 `TRANSFER_THRESHOLD_BYTES` |
| `worker.ts` | `node:worker_threads` 工作线程入口，持有 `DatabaseSync` 并同步执行所有数据库操作 |
| `store.ts` | 线程存储门面：对外提供线程读写 API，并协调搜索索引与数据库的一致性 |
| `origins.ts` | 消息来源（`StoredOrigin`、`MessageOrigin`、`originOf`）的字段定义与解析 |
| `digest.ts` | 工具条目摘要裁剪（`digestEntry`），用于客户端支持摘要时的传输瘦身 |
| `side-chat.ts` | 线程相关的侧聊数据读写辅助 |

除上述目录外，线程库还依赖三个外部协作点：`src/agent-host/sqlite.ts` 提供事务助手，`src/agent-host/search/messages.ts` 提供搜索条目抽取（`indexedMessage`/`IndexedMessage`），`src/agent-host/artifacts/content.ts` 负责制品内容文件在磁盘上的搬运与清理，`src/agent-host/disk-full.ts` 用于识别磁盘写满。

```mermaid
graph TB
    subgraph "宿主进程"
        HOST["Agent Host 事件循环"]
        STORE["store.ts 线程存储门面"]
        SEARCH["search/messages.ts 搜索索引"]
    end

    subgraph "工作线程"
        WORKER["worker.ts"]
        SERVICE["service.ts 纯逻辑"]
        DB["db.ts ThreadDb"]
        RUNTIME["runtime-db.ts 运行时子库"]
    end

    subgraph "本地磁盘"
        FILE["userData 下的线程库文件"]
        IDX["同目录的搜索索引文件"]
        CONTENT["制品内容目录"]
    end

    HOST --> STORE
    STORE --> WORKER
    WORKER --> SERVICE
    SERVICE --> DB
    DB --> RUNTIME
    DB --> FILE
    DB --> CONTENT
    STORE --> SEARCH
    SEARCH --> IDX
    HOST --> SEARCH
```

**图表源码**
- [db.ts:1-2](file://src/agent-host/threads/db.ts#L1-L2)
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [store.ts](file://src/agent-host/threads/store.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)

**本节源码**
- [db.ts:1-2](file://src/agent-host/threads/db.ts#L1-L2)
- [model.ts](file://src/agent-host/threads/model.ts)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)

## 核心组件

### 数据库文件位置

线程库由宿主在启动时以文件路径传入 `ThreadDb.open(file, log, now, contentDir)`：`file` 是**位于 Electron `userData` 目录下的线程库文件**，`contentDir` 是制品内容文件所在目录。打开前会以递归方式创建父目录，因此首次运行即可落盘。

与线程库**同一目录**还存放着**搜索索引文件**。索引不是数据库内的表，而是独立文件，因此它的生命周期、重建方式与数据库文件彼此独立；这也决定了排查时必须先判断「库坏了」还是「索引旧了」。

`ThreadDb.openReader(file, log)` 提供了一个只读模式：它以 `PRAGMA query_only = ON` 打开同一文件，**从不创建、从不迁移、也不把损坏文件挪走**，一旦发现 schema 版本不等于 `SCHEMA_VERSION` 就直接抛错。它存在的意义是让读取方（例如另一个连接）在写入方负责恢复的前提下安全读取线程。

**本节源码**
- [db.ts:1085-1146](file://src/agent-host/threads/db.ts#L1085-L1146)

### schema 版本：`SCHEMA_VERSION = 17` 与 `PRAGMA user_version`

数据库把自身的 schema 版本写进 SQLite 内置的 `PRAGMA user_version`，应用侧的期望值常量是 `SCHEMA_VERSION = 17`。启动时的比较逻辑分为四支：

1. `version > SCHEMA_VERSION`：版本过新。连接立即关闭，`status` 置为 `newer`，并记录一条警告：本次运行既不读也不写线程与制品。此时内部的语句表与连接均为空，读取走 `guard` 的兜底返回值，写入走 `must` 抛出 `unavailable`。
2. `version === 0`：全新数据库。先设置 `auto_vacuum = INCREMENTAL`（该选项必须在建表之前生效），再切到 WAL，然后在**一个事务**中执行完整 schema 并写入 `PRAGMA user_version = 17`，`status` 置为 `created`。
3. `version < SCHEMA_VERSION`：需要升级。把 `MIGRATIONS[version+1 … 17]` 的 SQL 依次拼接，在**单个 `BEGIN … COMMIT`** 中执行，并同事务写入新的 `user_version`。任何一步失败都整体回滚，避免出现「改了一半」的半版本库。
4. `version === SCHEMA_VERSION`：什么都不做，直接进入正常的 PRAGMA 配置。

```mermaid
flowchart TD
    Open["打开线程库文件"] --> ReadVer["读取 PRAGMA user_version"]
    ReadVer --> Cmp{"与 SCHEMA_VERSION=17 比较"}
    Cmp -->|"大于 17"| Newer["status = newer<br/>关闭连接<br/>本次运行不读不写"]
    Cmp -->|"等于 17"| Ready["配置 PRAGMA 并准备语句"]
    Cmp -->|"等于 0"| Fresh["auto_vacuum=INCREMENTAL<br/>journal_mode=WAL"]
    Fresh --> FreshTx["单事务：完整 schema + user_version=17"]
    Cmp -->|"小于 17"| Mig["拼接 MIGRATIONS 片段"]
    Mig --> MigTx["单事务：逐版本升级 + user_version=17"]
    FreshTx --> Ready
    MigTx --> Ready
    Ready --> Prepared["status = created / ok"]
```

**图表源码**
- [db.ts:1148-1195](file://src/agent-host/threads/db.ts#L1148-L1195)
- [db.ts:430-492](file://src/agent-host/threads/db.ts#L430-L492)

`schemaAt(version)` 是一个纯函数：从 `THREADS` 基础 schema 出发，把 `2..version` 的迁移片段依次累加，就能得到「在该版本新建数据库时应有的样子」。这让「新建」与「升级」共用同一套定义，减少两条路径漂移的可能。

迁移键与内容对应关系如下（键即目标版本号）：

| 版本 | 迁移内容 |
| --- | --- |
| 2 | 制品：`artifacts`、`artifact_versions` |
| 3 | 例程运行：`routine_runs` |
| 4 | 消息大纲标题：`outline_titles` |
| 5 | 制品文件表 `artifact_files`（每版本多文件），并从 `artifact_versions` 删除旧 `hash` 列 |
| 6 | 制品评论：`artifact_threads`、`artifact_comments` |
| 7 | 运行时子库 `RUNTIME_TABLES` |
| 8 | 制品类型：`artifact_types` |
| 9 | 工作流任务：`workflow_tasks` |
| 10 | 消息来源：`origins`，并回填历史非用户消息 |
| 11 | 撤销暂存：`set_aside` |
| 12 | 制品已读版本 `artifacts.seen` |
| 13 | 口径修正：把缓存 token 从输入中扣除（`threads.session_json` 与 `routine_runs.json`） |
| 14 | 制品归属账号 `artifacts.owner_account_id` 与索引 |
| 15 | 评论逐条发送标记 `sent_at`/`sent_to`，并回填历史 |
| 16 | 自动修复监视：`autofix_watches` 及其索引 |
| 17 | 数据清理：删除已下线条目类型（`computer_app`、`computer_setup` 及对应 `control_note`） |

**本节源码**
- [db.ts:40-52](file://src/agent-host/threads/db.ts#L40-L52)
- [db.ts:196-492](file://src/agent-host/threads/db.ts#L196-L492)

### STRICT 与 WITHOUT ROWID 的选型

所有表都声明为 `STRICT`，即列类型被严格约束为 SQLite 认可的整数/实数/文本/BLOB，写入时不会发生「字符串悄悄变成数字」这类隐式转换。对以 JSON 文本为主的线程库来说，这能在早期就把类型错误暴露出来，而不是让损坏的数据潜伏到读取阶段。

在 STRICT 之上，以**复合主键**为主的数据表进一步使用 `WITHOUT ROWID`：

- 复合主键本身就是聚簇索引，表数据按 `(session_id, pos)`、`(session_id, hash)`、`(artifact_id, n, path)` 等顺序物理存放，因此「按主键连续区间取一页」就是一次顺序扫描，不需要再通过隐藏 `rowid` 做二次寻址；
- 省去隐藏 `rowid` 列与其独立 B-tree，减少每行的额外存储与索引维护成本；
- 复合外键（如 `artifact_files` 引用 `artifact_versions`）可以直接建立在主键上，级联删除由主键完成。

相比之下，`threads`、`artifacts`、`autofix_watches` 采用单列文本主键并保留 `rowid`。这类表要么行数较少（会话头、制品头、监视项），要么需要按多个二级索引排序检索，保留 `rowid` 并不会带来可观的额外开销，反而简化了维护。

**本节源码**
- [db.ts:130-200](file://src/agent-host/threads/db.ts#L130-L200)
- [db.ts:209-225](file://src/agent-host/threads/db.ts#L209-L225)
- [db.ts:432-475](file://src/agent-host/threads/db.ts#L432-L475)

### 连接期 PRAGMA 配置

数据库打开并确认版本可用后，统一施加以下配置：

| PRAGMA | 取值 | 作用 |
| --- | --- | --- |
| `journal_mode` | `WAL` | 读写并发友好，读不阻塞写；关闭时可做检查点截断 |
| `synchronous` | `NORMAL` | 在 WAL 下取得耐久性与吞吐的平衡 |
| `foreign_keys` | `ON` | 让 `ON DELETE CASCADE` 真正生效（条目、媒体、评论随主表清理） |
| `busy_timeout` | `5000` | 只读连接与写连接并存时，锁等待 5 秒而非立刻失败 |
| `cache_size` | `-32000` | 约 32 MiB 页缓存，降低超长会话反复读盘的抖动 |
| `temp_store` | `MEMORY` | 临时表与排序放内存 |
| `mmap_size` | `268435456` | 约 256 MiB 只读内存映射；平台或文件系统不支持时静默回退 |
| `query_only` | `ON`（仅 `openReader`） | 只读连接绝不写入 |
| `auto_vacuum` | `INCREMENTAL`（仅新建时） | 允许后续用小步 `incremental_vacuum` 回收空间 |

**本节源码**
- [db.ts:1064-1070](file://src/agent-host/threads/db.ts#L1064-L1070)
- [db.ts:1121-1190](file://src/agent-host/threads/db.ts#L1121-L1190)

## 架构总览

`node:sqlite` 的 `DatabaseSync` 是**同步 API**：一次查询会阻塞调用线程直到返回。若把它放在 Agent Host 的主事件循环上，长会话的一次大页读取就会卡住整个宿主。因此线程库被整体放进 `worker_threads` 工作线程：宿主只收发消息，阻塞发生在 worker 线程内部。

```mermaid
sequenceDiagram
    participant Host as "Agent Host 事件循环"
    participant Worker as "worker.ts 工作线程"
    participant Service as "service.ts 纯逻辑"
    participant Db as "db.ts ThreadDb"
    participant Sqlite as "DatabaseSync"

    Host->>Worker: ThreadRequest（读取页 / 写入 / 制品 / 例程 / 任务）
    Worker->>Service: 分派请求
    Service->>Db: 调用对应方法
    Db->>Sqlite: 同步执行 SQL / 事务
    Sqlite-->>Db: 行数据
    Db-->>Service: StoredThread / ThreadPage / 结果对象
    Service-->>Worker: ThreadReply
    alt 大条目且超过阈值
        Worker->>Host: Transferable + 分片原始 JSON（零拷贝）
    else 普通条目
        Worker->>Host: 结构化 ThreadReply
    end
```

**图表源码**
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [db.ts:503-560](file://src/agent-host/threads/db.ts#L503-L560)

这一设计的三个要点：

- **协议先行**：`protocol.ts` 定义 `ThreadRequest`/`ThreadReply` 的请求—应答形状，以及 `EncodedThreadLoad`（编码后的线程装载结果）与 `ThreadDbStatus`（`ok`/`created`/`newer`/`recovered` 等运行状态）和 `ThreadErrorCode`（`corrupt`/`conflict`/`full`/`unavailable` 等错误码）。宿主与 worker 之间不传递类实例，只传递可结构化克隆的普通对象。
- **逻辑可测**：`service.ts` 承载不依赖线程原语的纯逻辑，便于单元测试直接调用；真正的 SQL 全部收敛在 `db.ts`。
- **大对象零拷贝**：`transfer.ts` 把超过 `TRANSFER_THRESHOLD_BYTES` 的条目改为 `Transferable` 回传，避免把数 MB 字符串在线程间复制一遍；`db.ts` 中的 `loadEncoded()` 以约 2 MiB 为目标分片，把流式结果封成「独立 JSON 数组分片」，每一片都基于独占的 `ArrayBuffer`（`sealUtf8Chunk`），因此可直接转移所有权。

**本节源码**
- [db.ts:503-560](file://src/agent-host/threads/db.ts#L503-L560)
- [db.ts:1875-1930](file://src/agent-host/threads/db.ts#L1875-L1930)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)

## 详细组件分析

### 表关系总览

```mermaid
erDiagram
    threads ||--o{ entries : "session_id 级联删除"
    threads ||--o{ blobs : "session_id 级联删除"
    threads ||--o{ outline_titles : "session_id 级联删除"
    threads ||--o{ set_aside : "session_id 级联删除"
    artifacts ||--o{ artifact_versions : "artifact_id 级联删除"
    artifacts ||--o{ artifact_threads : "artifact_id 级联删除"
    artifact_versions ||--o{ artifact_files : "artifact_id, n 级联删除"
    artifact_versions ||--o{ artifact_types : "artifact_id, n 级联删除"
    artifact_threads ||--o{ artifact_comments : "artifact_id, thread_id 级联删除"

    threads {
        TEXT session_id PK
        TEXT agent_id
        TEXT acp_session_id
        TEXT session_json
        INTEGER next_pos
        INTEGER updated_at
    }
    entries {
        TEXT session_id PK
        INTEGER pos PK
        INTEGER turn
        TEXT entry_id
        TEXT kind
        TEXT json
    }
    blobs {
        TEXT session_id PK
        TEXT hash PK
        TEXT mime
        BLOB data
    }
    artifacts {
        TEXT id PK
        TEXT project
        TEXT title
        INTEGER head
        TEXT session_id
        INTEGER deleted_at
        INTEGER seen
        TEXT owner_account_id
    }
    artifact_versions {
        TEXT artifact_id PK
        INTEGER n PK
        INTEGER size
        INTEGER pages
        TEXT author
        TEXT note
        INTEGER created_at
    }
    artifact_files {
        TEXT artifact_id PK
        INTEGER n PK
        TEXT path PK
        TEXT hash
        INTEGER size
    }
    artifact_threads {
        TEXT artifact_id PK
        TEXT id PK
        TEXT anchor
        INTEGER resolved_at
        INTEGER sent_at
    }
    artifact_comments {
        TEXT artifact_id PK
        TEXT thread_id PK
        INTEGER n PK
        TEXT person
        TEXT session_id
        TEXT body
    }
    artifact_types {
        TEXT artifact_id PK
        INTEGER n PK
        TEXT type
        INTEGER format
    }
    routine_runs {
        TEXT routine_id PK
        INTEGER seq PK
        TEXT run_id
        TEXT session_id
        TEXT status
        TEXT json
    }
    outline_titles {
        TEXT session_id PK
        INTEGER pos PK
        TEXT title
    }
    workflow_tasks {
        TEXT task_id PK
        TEXT project_path
        TEXT status
        INTEGER updated_at
        TEXT json
    }
    origins {
        TEXT session_id PK
        INTEGER seq PK
        TEXT text
        TEXT json
    }
    set_aside {
        TEXT session_id PK
        INTEGER pos PK
        TEXT entry_id
        TEXT json
    }
    autofix_watches {
        TEXT pr_url PK
        TEXT project_path
        TEXT phase
    }
```

**图表源码**
- [db.ts:130-200](file://src/agent-host/threads/db.ts#L130-L200)
- [db.ts:196-225](file://src/agent-host/threads/db.ts#L196-L225)
- [db.ts:226-291](file://src/agent-host/threads/db.ts#L226-L291)
- [db.ts:293-340](file://src/agent-host/threads/db.ts#L293-L340)
- [db.ts:432-475](file://src/agent-host/threads/db.ts#L432-L475)

### threads：会话头

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT 主键 | 会话标识，全库唯一 |
| `agent_id` | TEXT | 产生该会话的代理类型 |
| `acp_session_id` | TEXT | ACP 协议侧会话标识，用于与代理进程对接 |
| `session_json` | TEXT | 会话视图快照（`StoredSession`），含用量与费用等汇总信息 |
| `next_pos` | INTEGER | 下一个可用位置，追加写入时单调递增 |
| `updated_at` | INTEGER | 最后修改时间，搜索索引据此判断是否需要重建 |

写入通过 `upsertThread` 完成：以 `session_id` 冲突时更新其余列，因此「写整条线程」是幂等的。读取时 `headOf`/`headOfWithMark` 会解析 `session_json`，解析失败则记录错误并当作「无此线程」，避免一条坏快照拖垮整页。

`threads.updated_at` 还有第二个用途：`threadMarks()` 一次性取出全部 `(session_id, updated_at)`，构成搜索索引的「对账清单」。

**本节源码**
- [db.ts:130-145](file://src/agent-host/threads/db.ts#L130-L145)
- [db.ts:878-905](file://src/agent-host/threads/db.ts#L878-L905)
- [db.ts:1554-1562](file://src/agent-host/threads/db.ts#L1554-L1562)

### entries：消息条目与「按轮次的连续主键区间」

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT | 所属会话，外键到 `threads`，`ON DELETE CASCADE` |
| `pos` | INTEGER | 会话内单调位置 |
| `turn` | INTEGER | 该条目所属轮次的**起始位置**（即开启该轮的那条条目的 `pos`） |
| `entry_id` | TEXT | 条目稳定标识，便于按 id 定位 |
| `kind` | TEXT | 条目种类（`user`/`agent`/`tool`/`thought`/`turn_end`/`plan`/`artifact`/`genui`/`decision` 等） |
| `json` | TEXT | 条目完整 JSON |

主键为 `(session_id, pos)`。由于 `turn` 记录的是「开启该轮的条目的位置」，同一轮的所有条目在位置上必然连续，于是**一页等于一段连续主键区间**：只要知道区间起点，就能用一次范围扫描取完，而不需要 `WHERE turn = ?` 之类的过滤。这是本 schema 最重要的性能约定。

两个索引各有明确用途：

- `entries_by_id` 是 `(session_id, entry_id)` 的**唯一索引**，支撑「按条目 id 取一条」「按 id 建映射」等需求，并保证同一会话内 id 不重复；
- `entries_by_kind` 是 `(session_id, kind, pos)` 索引，支撑「只取某类条目」的扫描。它被多处在读取时显式 `INDEXED BY` 指定，例如只读用户消息回填 `origins`、只取 `turn_end` 汇总费用、按 id 建表等；对超大库而言，这使「只关心用户消息」的查询不必解析全部条目。

**本节源码**
- [db.ts:145-162](file://src/agent-host/threads/db.ts#L145-L162)
- [db.ts:236-266](file://src/agent-host/threads/db.ts#L236-L266)

#### 分页读取：`PAGE_ENTRIES` / `PAGE_LIMIT` / `WINDOW_TURNS`

分页常量定义在 `model.ts`，语义如下：

| 常量 | 语义 |
| --- | --- |
| `PAGE_ENTRIES` | 单页最少回退的条目数；实际还会继续回退到这些条目所在轮次的起点 |
| `PAGE_LIMIT` | 单页条目数的硬上限，超出部分留给下一页 |
| `WINDOW_TURNS` | 编码装载（`windowEncoded`）时最多覆盖的轮次数 |

`page(sessionId, before, reach, images, digest)` 的流程是：

1. `before` 为空时用 `END = Number.MAX_SAFE_INTEGER` 表示「取最新一页」；
2. 若传入 `reach` 且小于 `before`，先用 `turnFrom` 找到该位置所属轮次的起点，从轮次起点开始取，且**不截断**；
3. 否则用 `pageStart` 在「`pos < before` 的最近 `PAGE_ENTRIES` 条」中取 `MIN(turn)` 作为起点，再用 `pageFloor` 取「偏移 `PAGE_LIMIT - 1` 的位置」作为下限，两者取较大者，保证要么覆盖到轮次起点、要么不超页上限；
4. 用 `range` 执行 `pos >= from AND pos < before ORDER BY pos` 的范围扫描；
5. `older` 由 `previous` 判断是否还有更早条目；`plan` 只在最新计划条目位于本页之前时附上，让界面能显示「当前生效的预案」而不必单独请求。

`windowEncoded` 则面向「宿主已经持有尾部窗口」的场景：`windowStart()` 从新到旧扫描，累计条目数达到 `PAGE_LIMIT` 且轮次数达到 `WINDOW_TURNS` 时返回该轮起点；若线程本身不够长则返回 0，表示从头开始。这样一次装载的边界既受条目数约束，也受轮次数约束，避免「一轮里塞了几百条工具输出」时窗口异常膨胀。

**本节源码**
- [db.ts:503-535](file://src/agent-host/threads/db.ts#L503-L535)
- [db.ts:1389-1477](file://src/agent-host/threads/db.ts#L1389-L1477)
- [db.ts:1896-1930](file://src/agent-host/threads/db.ts#L1896-L1930)
- [model.ts](file://src/agent-host/threads/model.ts)

#### 条目解码：媒体还原与摘要裁剪

`entryOf()` 负责把一行 `json` 变成可用的条目对象：

- 先经过透明解压（见后文「大 JSON 压缩」）；
- 再遍历条目中的引用，若引用带有 `blob` 哈希，则根据 `images` 模式处理：`refs` 模式只保留哈希引用（适合渲染层按需取字节），`inline` 模式则从 `blobs` 取出 BLOB 并转成 base64 内联；找不到对应 BLOB 时记录警告并降级为 `unsupported`；
- 最后做一次 `isThreadEntry` 校验，并清洗历史遗留的 Bot 上下文前缀。

任何一条条目解析失败都会导致整页返回 `null`——这是刻意的「整页一致」策略：宁可让界面显示读取失败并触发恢复流程，也不返回一页缺条目的残缺历史。

`digest` 为真时，`pageOf` 在 worker 线程内直接对工具条目调用 `digestEntry` 做摘要裁剪，把「数 MB 原始输出 + 主线程 Myers diff」的成本留在 worker 内，并通过 `digested: true` 告知宿主本页已裁剪。

**本节源码**
- [db.ts:1305-1370](file://src/agent-host/threads/db.ts#L1305-L1370)
- [db.ts:1389-1428](file://src/agent-host/threads/db.ts#L1389-L1428)
- [digest.ts](file://src/agent-host/threads/digest.ts)

### blobs：媒体字节

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT | 所属会话，级联删除 |
| `hash` | TEXT | 内容哈希，与 `session_id` 组成主键 |
| `mime` | TEXT | MIME 类型 |
| `data` | BLOB | 原始字节 |

媒体采用「**小内联、大外置**」策略：小于 `INLINE_MEDIA_LIMIT` 的媒体直接以 base64 放在条目 JSON 中，避免一次查询多取一张小图；超过阈值的媒体写入 `blobs`，条目中只保留 `{ kind, mimeType, blob: <hash> }` 形式的引用。由于键是 `(session_id, hash)`，同一会话内相同内容天然去重；写入使用 `INSERT OR IGNORE`，重复上传不会产生重复行。

删除媒体前，`namesBlob` 会先检查 `entries.json` 中是否仍出现该哈希字符串（哈希是 64 位十六进制，几乎不会与其他文本碰撞），只有确认无人引用才真正 `DELETE`。这构成一个轻量的引用计数替代方案。

**本节源码**
- [db.ts:162-176](file://src/agent-host/threads/db.ts#L162-L176)
- [db.ts:860-875](file://src/agent-host/threads/db.ts#L860-L875)
- [db.ts:2166-2188](file://src/agent-host/threads/db.ts#L2166-L2188)
- [model.ts](file://src/agent-host/threads/model.ts)

### artifacts / artifact_versions / artifact_files

制品体系与线程体系**解耦**：`artifacts` 不引用 `threads`，因此删除会话不会连带删除制品；制品只记录「由哪个会话创建/更新」（`session_id`）以及当前头版本 `head`。

| 表 | 主键 | 关键列 | 说明 |
| --- | --- | --- | --- |
| `artifacts` | `id` | `project`、`title`、`head`、`session_id`、`created_at`、`updated_at`、`deleted_at`、`seen`、`owner_account_id` | 制品头；`deleted_at` 支持软删除；`seen` 记录已读版本；`owner_account_id` 为空的制品视为「本地无归属」，对所有账号可见 |
| `artifact_versions` | `(artifact_id, n)` | `size`、`pages`、`author`、`note`、`created_at` | 版本元数据；v5 起不再持有单文件 `hash` |
| `artifact_files` | `(artifact_id, n, path)` | `hash`、`size` | 每版本多文件；`path` 为版本内路径，`hash` 指向内容文件 |

`artifact_files` 通过复合外键 `(artifact_id, n)` 引用 `artifact_versions` 并级联删除，而 `artifact_files_by_hash` 索引让「按内容哈希反查哪些版本引用它」成为一次索引查找——这正是垃圾回收与去重的依据。v5 迁移把旧版本的单 `hash` 搬进 `artifact_files` 的入口路径（`ARTIFACT_ENTRY`），随后删除 `artifact_versions.hash` 列，使「单文件版本」无缝变成「一个文件的版本」。

制品的实际字节存放在 `contentDir`，由 `artifacts/content.ts` 的 `putContent`/`moveContent`/`removeContent`/`sweepContent` 管理；数据库只保存哈希与大小。这种「元数据入库、内容落文件」的分离，使得大文件不会撑大数据库页，也便于在恢复时整体搬移。

> 说明：`owner_account_id` 的设计意图是「纯本地无归属制品永不被后登录的账号认领」——历史行的该列为 NULL，旧版本发布归属在启动时另行回填。

**本节源码**
- [db.ts:162-192](file://src/agent-host/threads/db.ts#L162-L192)
- [db.ts:209-225](file://src/agent-host/threads/db.ts#L209-L225)
- [db.ts:342-362](file://src/agent-host/threads/db.ts#L342-L362)
- [content.ts](file://src/agent-host/artifacts/content.ts)

### artifact_threads / artifact_comments / artifact_types

| 表 | 主键 | 说明 |
| --- | --- | --- |
| `artifact_threads` | `(artifact_id, id)` | 制品上的评论串：`anchor` 为锚点 JSON，`created_at`、`resolved_at`、`sent_at`、`sent_to` 记录生命周期与发送去向 |
| `artifact_comments` | `(artifact_id, thread_id, n)` | 评论逐条：`person` 作者、`session_id` 代理回复所属会话、`body` 内容；v15 增加逐条 `sent_at`/`sent_to` |
| `artifact_types` | `(artifact_id, n)` | 类型化版本的 `type` 与内容格式 `format`；无该行的版本即普通制品 |

评论与版本彼此独立：版本可以不断迭代，评论串保留在制品上，随制品一并删除。v15 的回填逻辑优先从线程级发送元数据继承，其次从「同一评论串中更晚出现的代理回复」推断，从而让历史草稿与已发送评论可以区分开。

**本节源码**
- [db.ts:226-260](file://src/agent-host/threads/db.ts#L226-L260)
- [db.ts:262-277](file://src/agent-host/threads/db.ts#L262-L277)
- [db.ts:364-430](file://src/agent-host/threads/db.ts#L364-L430)

### routine_runs：例程运行

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `routine_id` | TEXT | 例程标识，与 `seq` 组成主键 |
| `seq` | INTEGER | 该例程内自增序号，决定分页与「最近运行」顺序 |
| `run_id` | TEXT | 单次运行标识，唯一索引 |
| `session_id` | TEXT | 可空；运行产生的会话 |
| `status` | TEXT | 状态（成功、失败、超时、取消、中断等） |
| `json` | TEXT | 运行详情快照 |

与制品类似，`routine_runs` **不引用 `threads`**，因此会话被删除后运行记录仍在。`routine_runs_by_id` 是 `run_id` 的唯一索引，保证同一个运行不会被写两次；`routinePage` 按 `(routine_id, seq)` 区间分页，`beyond` 用于「保留最近 N 条、删除更早记录」的清理，`markSeen` 与 `stats` 则基于 `json_extract(json, '$.seen')` 与状态集合统计未读。

**本节源码**
- [db.ts:192-200](file://src/agent-host/threads/db.ts#L192-L200)
- [db.ts:2919-3044](file://src/agent-host/threads/db.ts#L2919-L3044)

### outline_titles：消息大纲标题

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT | 所属会话，级联删除 |
| `pos` | INTEGER | 对应**用户消息**的位置 |
| `title` | TEXT | 大纲标题 |

主键 `(session_id, pos)` 与 `entries` 的位置体系对齐，因此读取大纲时可以直接把标题表与用户消息做左连接：`userMessages` 查询即 `entries`（`kind = 'user'`，排除系统注入与审批类消息）左连 `outline_titles`，并把文本截断到 `OUTLINE_TEXT` 长度。`putTitle` 使用 `ON CONFLICT ... DO UPDATE` 实现幂等改名；`userAt` 先确认该位置确实是一条用户消息，避免给非用户条目挂标题。

**本节源码**
- [db.ts:196-207](file://src/agent-host/threads/db.ts#L196-L207)
- [db.ts:1695-1707](file://src/agent-host/threads/db.ts#L1695-L1707)
- [db.ts:740-790](file://src/agent-host/threads/db.ts#L740-L790)

### workflow_tasks：工作流任务

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `task_id` | TEXT 主键 | 任务标识 |
| `project_path` | TEXT | 所属项目路径 |
| `status` | TEXT | 任务状态 |
| `updated_at` | INTEGER | 更新时间，列表按其排序 |
| `json` | TEXT | 任务完整定义（轮次、泳道、箭头等） |

该表同样不引用 `threads`，任务的某一步会话消失后任务记录仍在。写入使用 upsert，`allTasks` 按 `updated_at` 升序返回全部任务，`deleteTask` 删除单条。

**本节源码**
- [db.ts:279-291](file://src/agent-host/threads/db.ts#L279-L291)
- [db.ts:3068-3111](file://src/agent-host/threads/db.ts#L3068-L3111)

### origins：非用户消息的来源

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT | 会话 |
| `seq` | INTEGER | 追加序号 |
| `text` | TEXT | 该消息的纯文本 |
| `json` | TEXT | 去掉条目外壳后的来源负载 |

线程可能被「按代理自身历史重建」覆盖，此时 Kettu 标记为「非用户发送」的消息会丢失；`origins` 独立于 `threads` 保存这些消息，因此重写整条线程时它们仍在。`putOrigin` 以 `MAX(seq) + 1` 追加，读取按 `seq` 升序。

v10 迁移一次性回填历史数据：它通过 `entries_by_kind` 只扫描 `kind = 'user'` 的行，用 `json_extract` 判断条目是否带有 `from`/`device`/`approval`/`kettu` 标记，再把内容里的文本片段聚合进 `text`，并用 `json_remove` 去掉条目外壳写入 `json`。这次迁移是「索引选型即性能设计」的典型体现：若没有 `(session_id, kind, pos)` 索引，超大库升级将不得不解析每一条条目。

**本节源码**
- [db.ts:293-320](file://src/agent-host/threads/db.ts#L293-L320)
- [db.ts:1668-1694](file://src/agent-host/threads/db.ts#L1668-L1694)
- [origins.ts](file://src/agent-host/threads/origins.ts)

### set_aside：编辑撤销暂存

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | TEXT | 会话，级联删除 |
| `pos` | INTEGER | 条目原位置 |
| `entry_id` | TEXT | 条目标识 |
| `json` | TEXT | 被移出的条目原文 |

当用户从某条消息处「编辑并重发」时，该位置之后的条目会被移出主表暂存在这里，并保持原有位置以便原样放回。下一次发送会清空暂存（`clearSetAside`），「放回」则按位置写回。它引用 `threads` 并级联删除，保证会话删除时不会留下孤儿条目。

**本节源码**
- [db.ts:322-333](file://src/agent-host/threads/db.ts#L322-L333)
- [db.ts:860-880](file://src/agent-host/threads/db.ts#L860-L880)

### autofix_watches：自动修复监视

该表以 `pr_url` 为主键，记录项目路径、仓库归属、分支、阶段、最近一次头提交、最近评审 id、触发摘要、已推送提交、失败/尝试计数、暂停原因、摘要、关联会话、是否隔离工作树以及更新时间。它额外建立 `idx_autofix_project`（按项目路径）与 `idx_autofix_phase`（按阶段）两个索引，用于「某项目下有哪些监视」和「处于某阶段的有哪些」。该表在 v16 引入，采用 STRICT 但保留 rowid。

**本节源码**
- [db.ts:432-475](file://src/agent-host/threads/db.ts#L432-L475)

### runtime-db.ts：制品的运行时子库

`runtime-db.ts` 以 `RUNTIME_TABLES` 的形式定义四张表，并作为 v7 迁移加入主库（也包含在 `schemaAt(17)` 中）：

| 表 | 作用 |
| --- | --- |
| `artifact_runtime` | 制品运行时的声明：该制品以何种运行时/能力版本被解释 |
| `artifact_data` | 运行时数据项 |
| `artifact_data_totals` | 运行时数据的汇总（合计） |
| `artifact_consents` | 用户对运行时能力的同意（Consent）持久化 |

该模块导出 `prepareRuntime`（准备语句集）、`putDeclaration`（写入声明）、`declarationAt`（读取指定声明）、`runtimeCall`（统一入口）以及 `RUNTIME_VERSION`（来自共享的 `artifact-capabilities`）。`ThreadDb.runtime(call)` 是这些能力对 worker 暴露的唯一入口，所有写操作同样经由主库的事务助手提交。

**本节源码**
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [db.ts:2891-2918](file://src/agent-host/threads/db.ts#L2891-L2918)

### 大 JSON 的透明压缩

工具条目常常包含数十 KB 到数 MB 的命令输出。为了在不改变 `STRICT TEXT` 列类型、也不破坏历史明文行的前提下减小体积，写入路径引入透明压缩：

- **仅针对工具条目**：其他种类一律保留明文；
- **长度门槛**：JSON 字符数不少于 16 KB（`COMPRESS_TOOL_MIN_CHARS = 16 * 1024`）；
- **排除媒体引用**：若 JSON 中包含 `"blob"` 字段（说明条目引用外部媒体，可能已被压缩优化过路径）则跳过；
- **编码方式**：UTF-8 字节 → gzip（级别 3，偏向速度）→ base64 → 加前缀 `KTGZ:`；
- **收益门槛**：编码后长度必须小于原长度的 85%，否则保留明文——避免「压了反而更大」的负收益。

读取时 `decodeStoredEntryJson` 检查前缀：无前缀按明文返回；有前缀则 base64 解码并 gunzip；**解压失败返回 `null`**，该条目随即被视为不可解析，整页返回 `null`，由上层触发损坏处理。这条「失败即空」的路径保证了不会把损坏的压缩数据当作正常 JSON 交给界面。

```mermaid
flowchart TD
    Write["写入工具条目 JSON"] --> IsTool{"kind 是 tool 吗"}
    IsTool -->|"否"| Plain["按明文写入"]
    IsTool -->|"是"| Len{"长度 ≥ 16KB"}
    Len -->|"否"| Plain
    Len -->|"是"| HasBlob{"含 \"blob\" 引用"}
    HasBlob -->|"是"| Plain
    HasBlob -->|"否"| Gzip["gzip(level=3) + base64"]
    Gzip --> Gain{"编码后 < 原长 85%"}
    Gain -->|"否"| Plain
    Gain -->|"是"| Ktgz["加 KTGZ: 前缀写入"]
    Read["读取条目"] --> Prefix{"以 KTGZ: 开头"}
    Prefix -->|"否"| Parse["按明文 JSON 解析"]
    Prefix -->|"是"| Gunzip["base64 解码 + gunzip"]
    Gunzip --> Ok{"解压成功"}
    Ok -->|"否"| Fail["返回 null（整页判为不可解析）"]
    Ok -->|"是"| Parse
```

**图表源码**
- [db.ts:52-128](file://src/agent-host/threads/db.ts#L52-L128)
- [db.ts:1305-1335](file://src/agent-host/threads/db.ts#L1305-L1335)

### 事务边界

事务助手来自 `src/agent-host/sqlite.ts` 的 `transaction(db, run)`，`ThreadDb.transaction()` 仅是薄封装。明确的事务边界有三类：

1. **写入批次**：一次 `ThreadWrite`（会话头 upsert、条目插入/更新、媒体写入、大纲标题、来源追加、暂存清理等）在单个事务内完成，保证「头已更新但条目未落」的中间态不会出现。
2. **schema 迁移**：新建库与逐版本升级都显式使用 `BEGIN … COMMIT`，并把 `PRAGMA user_version` 写入放在同一事务内，从而使版本号永远不会先于结构生效，也不会结构生效而版本号未更新。
3. **批量删除**：会话删除（`remove`）、制品彻底删除（`eraseArtifact`）、制品过期清理（`purgeArtifacts`）、例程清理、任务删除等，均在事务中成批执行，随后按需调用 `PRAGMA incremental_vacuum(200)` 小步回收空间。

此外，`close(checkpoint = true)` 在没有只读连接时会执行 `PRAGMA wal_checkpoint(TRUNCATE)`，把 WAL 内容合并回主库并截断 WAL 文件；这是「关闭后数据库文件不应残留巨大 `-wal`」的保障。

```mermaid
sequenceDiagram
    participant Caller as "调用方"
    participant Db as "ThreadDb"
    participant Tx as "sqlite.ts transaction"
    participant Sql as "DatabaseSync"

    Caller->>Db: write(sessionId, change)
    Db->>Tx: transaction(db, run)
    Tx->>Sql: BEGIN
    Tx->>Sql: upsert threads
    Tx->>Sql: insert/update entries
    Tx->>Sql: insert blobs（OR IGNORE）
    Tx->>Sql: 大纲标题 / 来源 / 暂存
    alt 全部成功
        Tx->>Sql: COMMIT
        Tx-->>Db: 成功
    else 任一失败
        Tx->>Sql: ROLLBACK
        Tx-->>Db: 抛出（映射为 conflict/full/corrupt）
    end
    Db-->>Caller: 返回
```

**图表源码**
- [db.ts:2091-2165](file://src/agent-host/threads/db.ts#L2091-L2165)
- [db.ts:2189-2210](file://src/agent-host/threads/db.ts#L2189-L2210)
- [sqlite.ts](file://src/agent-host/sqlite.ts)

### worker 与协议：阻塞隔离、零拷贝回传

`worker.ts` 通过 `node:worker_threads` 启动工作线程，并在其中创建 `ThreadDb`。由于 `DatabaseSync` 同步执行，**所有 SQL 阻塞都发生在这个 worker 线程上**，Agent Host 的事件循环只负责收发消息，因此即使某次读取要解析数 MB 的条目，界面与代理通信也不会被卡住。

`protocol.ts` 定义的消息契约包含：

| 类型 | 作用 |
| --- | --- |
| `ThreadRequest` | 宿主 → worker 的请求（读页、读条目、写入、制品、例程、任务、运行时等） |
| `ThreadReply` | worker → 宿主的应答（结果或带错误码的失败） |
| `EncodedThreadLoad` | 编码后的线程装载结果：可以是**原始分片 JSON**，也可以是已解析的线程对象 |
| `ThreadDbStatus` | 数据库运行状态（正常、新建、版本过新、已恢复等） |
| `ThreadErrorCode` | 错误分类：`corrupt`、`conflict`、`full`、`unavailable` 等 |

`service.ts` 把请求翻译为 `ThreadDb` 方法调用，自身保留为可单元测试的纯逻辑；`transfer.ts` 负责大对象的传输策略：

- 当编码结果小于 `TRANSFER_THRESHOLD_BYTES` 时，直接作为普通对象随消息返回；
- 超过阈值时，改以 `Transferable`（`ArrayBuffer` 所有权转移）回传，避免结构化克隆的整段复制；
- `db.ts` 的 `loadEncoded()` 以约 2 MiB 为单分片目标（`LOAD_CHUNK_TARGET_BYTES`），用 `[`、`,`、`]` 字节拼装出若干个**独立的 JSON 数组分片**；`sealUtf8Chunk()` 把分片复制进独占的 `Uint8Array`，确保其底层 `ArrayBuffer` 可以被转移而不是共享；
- 接收端对每个分片调用 `parseEncodedChunkEntries()`：先 `JSON.parse`，再逐条校验 `pos` 与 `isThreadEntry`，并清洗历史 Bot 上下文；任一分片解析失败即判定整次装载失败并记录错误。

这一组合解决了一个实际问题：超长会话的整体 JSON 可能有几十 MB，若一次性序列化成单个字符串，worker 与宿主两侧都会出现巨型连续内存分配；分片 + 转移把峰值内存压到「一个分片」的量级。

**本节源码**
- [db.ts:503-560](file://src/agent-host/threads/db.ts#L503-L560)
- [db.ts:1875-1930](file://src/agent-host/threads/db.ts#L1875-L1930)
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)

### 与搜索索引的协同

搜索索引是**同目录下的独立文件**，其内容来自 `entries` 中可检索的条目。数据库侧为此提供了两个原语：

- `threadMarks()`：返回所有会话的 `(session_id, updated_at)`，作为对账清单；
- `messagesIn(sessionId, from, to)`：取指定位置区间内 `kind ∈ {user, agent, tool, thought, genui, decision}` 的条目，并按 `search/messages.ts` 的 `indexedMessage` 抽取为可索引消息。

因此索引维护可以做成增量对账：以 `threadMarks` 为准，凡是索引中缺失或 `updated_at` 落后的会话，用 `messagesIn` 重新抽取该会话的消息写入索引；数据库删除会话时，`remove()` 之后索引侧按同一批 `session_id` 清理。由于 `updated_at` 只在真正写入时变化，这一对账在无变化时几乎零成本。

**本节源码**
- [db.ts:1554-1601](file://src/agent-host/threads/db.ts#L1554-L1601)
- [messages.ts](file://src/agent-host/search/messages.ts)
- [store.ts](file://src/agent-host/threads/store.ts)

### 错误分类

`ThreadDbError` 携带 `code`、可选的 `ArtifactState` 以及给用户看的 `text`（`HostMessage`，由宿主按当前语言渲染）。`attempt()` 负责把底层异常归一化：

| 底层信号 | 映射结果 | 处理 |
| --- | --- | --- |
| `SQLITE_CORRUPT`(11) / `SQLITE_NOTADB`(26) | `corrupt` | 写连接调用 `recover()` 并抛错；只读连接只抛错，把文件交给写连接处理 |
| `SQLITE_CONSTRAINT`(19) | `conflict` | 唯一键/外键冲突 |
| `SQLITE_FULL`(13)，或 `SQLITE_IOERR`(10) 且剩余空间低于 64 MiB，或 `ENOSPC` 类错误 | `full` | 磁盘空间不足 |
| 数据库未打开（`newer` 状态） | `unavailable` | 读写均不可用 |

剩余空间判断通过 `statfsSync` 读取所在目录的可用块数与块大小；若读取失败则保守地不认定为磁盘满。

**本节源码**
- [db.ts:566-625](file://src/agent-host/threads/db.ts#L566-L625)
- [db.ts:1247-1320](file://src/agent-host/threads/db.ts#L1247-L1320)
- [disk-full.ts](file://src/agent-host/disk-full.ts)

### 其它读取辅助

| 方法 | 作用 |
| --- | --- |
| `entry(sessionId, entryId)` | 按稳定 id 取单条，适用于「跳转到某条消息」 |
| `usages(sessionIds)` | 批量读取用量：有协议实报费用时标记为 `reported`，缺失时按各轮 `turn_end.usage.costUsd` 估算兜底 |
| `outline(sessionId)` | 用户消息 + 标题的大纲 |
| `head` / `latestTurnReply` | 会话头与最近一轮回复 |
| `titleEntries` / `byKind` / `history` | 按用途取条目集合 |
| `outputs(sessionId, accountId)` | 会话产出摘要：最多 50 条引用（`OUTPUT_REFERENCES`）、最近回复截断到 600 字符（`OUTPUT_REPLY`），链接按正则抽取；结果按 `(sessionId, updated_at)` 缓存在容量 128 的 LRU 中 |
| `mentions(sessionId, text)` | 判断文本是否在某条目中被提及；对不含 JSON 转义字符的查询先用 `instr` 短路，避免无谓的 JSON 解析 |

**本节源码**
- [db.ts:1460-1700](file://src/agent-host/threads/db.ts#L1460-L1700)
- [db.ts:1602-1666](file://src/agent-host/threads/db.ts#L1602-L1666)
- [db.ts:2177-2188](file://src/agent-host/threads/db.ts#L2177-L2188)

## 依赖分析

线程库对上层与外部模块的依赖可概括为「单向、无环」：

```mermaid
graph LR
    PROTOCOL["protocol.ts 协议类型"] --> SERVICE["service.ts"]
    SERVICE --> DB["db.ts"]
    MODEL["model.ts 类型与常量"] --> DB
    RUNTIME["runtime-db.ts"] --> DB
    ORIGINS["origins.ts"] --> DB
    DIGEST["digest.ts"] --> DB
    SQLITE["sqlite.ts transaction"] --> DB
    SEARCH["search/messages.ts"] --> DB
    CONTENT["artifacts/content.ts"] --> DB
    DISKFULL["disk-full.ts"] --> DB
    TRANSFER["transfer.ts"] --> WORKER["worker.ts"]
    DB --> WORKER
    SERVICE --> WORKER
    WORKER --> STORE["store.ts"]
```

**图表源码**
- [db.ts:1-50](file://src/agent-host/threads/db.ts#L1-L50)
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [store.ts](file://src/agent-host/threads/store.ts)

依赖要点：

- `model.ts` 是纯类型与常量层，被 `db.ts` 大量导入（分页参数、媒体阈值、存储对象构造与解析），不反向依赖数据库；
- `db.ts` 导入 `runtime-db.ts` 的表定义与语句工厂，把运行时子库视为同一连接内的扩展，避免第二个数据库文件；
- `db.ts` 导入 `search/messages.ts` 的 `indexedMessage`/`IndexedMessage`，只做「消息抽取」，不直接写索引，从而把索引实现留在搜索模块；
- `db.ts` 导入 `artifacts/content.ts`，在恢复时搬移内容目录、在删除时清理内容文件；
- `digest.ts` 只依赖条目类型，被 `pageOf` 的可选摘要路径调用，保持「传输瘦身」与「存储格式」解耦。

## 性能考量

1. **聚簇主键 + 范围扫描**：`entries` 的主键即数据存放顺序，一页就是一段连续区间；这使分页无需额外排序或过滤，复杂度与页内条目数成线性关系。
2. **轮次边界对齐**：`turn` 记录轮次起点，保证「一页不会把一轮从中间切断」，避免界面渲染半轮对话而触发二次请求。
3. **两级页界**：`pageStart` 保证回退到轮次起点，`pageFloor` 保证不超过 `PAGE_LIMIT`，二者取较大值，兼顾语义完整与传输体积。
4. **压缩与去重**：工具条目 gzip 后通常显著缩小；媒体按 `(session_id, hash)` 去重，重复粘贴同一张图不会重复占空间。
5. **只读连接与内存映射**：`openReader` 以 `query_only` + 5 秒 `busy_timeout` 与写连接共存；`mmap_size` 在支持的平台上把只读页映射进地址空间，减少系统调用。
6. **显式索引选择**：关键查询通过 `INDEXED BY entries_by_kind` / `entries_by_id` 钉死计划，避免统计信息变化导致「全表解析 JSON」。
7. **JSON 解析短路**：`mentionsFast` 对不含引号、反斜杠与控制字符的查询文本先用 `instr(entries.json, ?)` 过滤，只有可能命中的行才进入 `json_each`。
8. **传输优化**：大条目走 `Transferable`，分片约 2 MiB，解析在接收端逐片进行，峰值内存受分片大小约束。
9. **空间回收**：新建库设置 `auto_vacuum = INCREMENTAL`，批量删除后调用 `incremental_vacuum(200)`，避免一次性全库重建；关闭时 `wal_checkpoint(TRUNCATE)` 防止 WAL 长期膨胀。
10. **可观测缓存**：`outputs()` 的链接扫描结果以 128 条为上限按 `(sessionId, updated_at)` 缓存，会话一有写入即自然失效。

需要提醒的是，`entries.json` 是整条条目的完整快照，同一轮内工具输出多时单行可能很大；虽然压缩缓解了体积，但**解析成本与单行大小成正比**，因此分页与摘要裁剪（`digestEntry`）是控制成本的关键手段。

## 排查指南

### 数据库损坏：`recovered` 状态

当打开或执行时遇到 `SQLITE_CORRUPT`/`SQLITE_NOTADB`，写连接会执行 `recover()`：

1. 尝试关闭连接（关闭失败也继续）；
2. 以当前时间生成时间戳（ISO 字符串中的 `:` 与 `.` 替换为 `-`），把主文件、`-wal`、`-shm` **一起**重命名为 `<文件名>.corrupt-<时间戳>` 系列，保证三者仍成套；
3. 若配置了内容目录，把整个制品内容目录搬到 `<内容目录>.corrupt-<时间戳>`；若搬移失败，则把 `sweeps` 置为假，本次运行**不执行内容清理**，避免把仍被损坏记录引用的文件当成孤儿删除；
4. 记录一条错误日志，说明已挪走并「线程与制品从空开始」；
5. `status` 置为 `recovered`，`recoveries` 计数加一，然后重新 `connect()` 创建全新库。

排查建议：

- 先确认 `status` 是否为 `recovered`、`recoveries` 是否大于 0；
- 在原目录查找 `*.corrupt-*` 文件与内容目录副本，它们是唯一可抢救的数据；
- 不要删除 `-wal`/`-shm` 后单独保留主文件再打开，这会让未检查点的事务丢失；
- 若只读连接报 `corrupt`，属预期：它不会自行恢复，恢复由写连接完成，随后重新请求即可。

**本节源码**
- [db.ts:1085-1120](file://src/agent-host/threads/db.ts#L1085-L1120)
- [db.ts:1205-1245](file://src/agent-host/threads/db.ts#L1205-L1245)
- [db.ts:1290-1320](file://src/agent-host/threads/db.ts#L1290-L1320)

### 版本过新（`newer`）

若 `user_version` 大于 17，说明该文件由更新版本的应用创建。当前实现的选择是**拒绝服务而非冒险降级**：连接被关闭，`status = newer`，本次运行对线程与制品既不读也不写，读取得到兜底值、写入得到 `unavailable`。

处置建议：

- 升级到能够识别该 schema 版本的应用版本后再打开；
- 不要手工把 `PRAGMA user_version` 改小：较高版本可能已删除列或改写语义（例如 v5 删除 `artifact_versions.hash`、v17 清理条目），强行降级会造成迁移脚本重复执行或数据被误删；
- 若确实需要旧版本可用，应从备份恢复与旧版本匹配的库文件，或使用新版本导出后再在旧环境重建；
- 单独的只读连接在版本不匹配时会直接报错，这也是「不要用旧代码窥视新库」的保护。

**本节源码**
- [db.ts:1121-1146](file://src/agent-host/threads/db.ts#L1121-L1146)
- [db.ts:1148-1170](file://src/agent-host/threads/db.ts#L1148-L1170)

### 搜索索引与数据库不一致

典型症状：历史里明明有某段对话，搜索却找不到；或已删除的会话仍出现在搜索结果中。原因是索引文件与数据库文件彼此独立，任何一次异常退出、恢复重建或版本切换都可能让二者错位。

重建思路（复用现有原语）：

1. 用 `threadMarks()` 取出数据库中全部 `(session_id, updated_at)`；
2. 与索引中记录的会话标记比对：缺失的会话、`updated_at` 更旧的会话都需要重建；
3. 对每个待重建会话，用 `messagesIn(sessionId, from, to)` 按位置区间抽取可检索条目（`user`/`agent`/`tool`/`thought`/`genui`/`decision`），经 `indexedMessage` 归一化后写入索引；
4. 索引中存在但 `threadMarks` 中不存在的会话，视为已删除，直接从索引移除；
5. 若索引文件本身损坏或格式升级，直接删除索引文件后执行一次全量重建即可——索引是派生数据，不承载唯一信息。

注意：数据库恢复（`recovered`）后线程从空开始，此时应清空索引，否则会残留大量指向不存在会话的条目。

**本节源码**
- [db.ts:1554-1601](file://src/agent-host/threads/db.ts#L1554-L1601)
- [messages.ts](file://src/agent-host/search/messages.ts)
- [store.ts](file://src/agent-host/threads/store.ts)

### 体积膨胀定位

数据库文件或内容目录异常增大时，可按以下顺序排查：

| 现象 | 可能原因 | 处置 |
| --- | --- | --- |
| 主库文件很大，`-wal` 也很大 | 长时间未检查点、进程异常退出 | 正常关闭触发 `wal_checkpoint(TRUNCATE)`；确认没有残留只读连接阻止截断 |
| 删除大量会话后文件不缩小 | `auto_vacuum` 未生效或尚未回收 | 确认新建库时已设置 `INCREMENTAL`；批量删除后会调用 `incremental_vacuum(200)`，可多次触发以渐进回收 |
| 单个会话占用巨大 | 工具输出条目很多且未压缩 | 检查工具条目是否 ≥16 KB、是否因包含 `"blob"` 而跳过压缩；必要时用摘要模式（`digest`）读取以降低传输 |
| 媒体重复占用 | 媒体以 base64 内联在 JSON 中，或历史遗留重复 BLOB | 超过 `INLINE_MEDIA_LIMIT` 的媒体应外置到 `blobs`；同会话同哈希由 `(session_id, hash)` 去重 |
| 制品很大 | 内容文件本身大，而非数据库 | 数据库仅存哈希与大小；检查 `contentDir` 与 `artifact_files_by_hash` 的引用关系，确认无孤儿文件 |
| 例程记录无限增长 | `routine_runs` 未按保留策略清理 | 使用 `beyond` 找出超出保留数量的运行并删除 |
| 已软删除的制品仍占空间 | 只设置了 `deleted_at` | 使用彻底删除路径（`eraseArtifact`）或按时间 `purgeArtifacts`，随后回收空间 |

定位技巧：

- 先区分「主库大」还是「内容目录大」——前者看 `entries.json` 与 `blobs`，后者看制品版本；
- 统计各表行数与平均行宽时，可利用 `entries_by_kind` 快速按种类计数，避免全表解析；
- 检查 `sqlite` 侧是否有长期未完成的 WAL（`-wal` 与主库同量级）通常意味着缺少检查点而非数据膨胀。

**本节源码**
- [db.ts:196-225](file://src/agent-host/threads/db.ts#L196-L225)
- [db.ts:2189-2210](file://src/agent-host/threads/db.ts#L2189-L2210)
- [db.ts:2607-2655](file://src/agent-host/threads/db.ts#L2607-L2655)
- [db.ts:3113-3125](file://src/agent-host/threads/db.ts#L3113-L3125)
- [db.ts:1064-1070](file://src/agent-host/threads/db.ts#L1064-L1070)

### 常见错误码速查

| 错误码 | 含义 | 用户可见后果 | 建议 |
| --- | --- | --- | --- |
| `unavailable` | 数据库未打开（版本过新或尚未初始化完成） | 无法读写线程 | 升级应用或等待初始化完成 |
| `corrupt` | 文件损坏或不是数据库 | 触发恢复，历史从空开始 | 保留 `.corrupt-*` 文件用于抢救 |
| `conflict` | 唯一键/外键冲突 | 单次写入失败 | 检查是否重复插入同一 `entry_id`、`run_id`、`pr_url` |
| `full` | 磁盘空间不足 | 写入失败 | 清理磁盘；确认剩余空间低于 64 MiB 时会被判为满 |

**本节源码**
- [db.ts:566-625](file://src/agent-host/threads/db.ts#L566-L625)
- [db.ts:1247-1320](file://src/agent-host/threads/db.ts#L1247-L1320)

## 结论

线程数据库是一个「单文件、多表、以主键区间为分页单位」的本地存储系统。它的核心决策可以归纳为四条：

- **版本即契约**：`SCHEMA_VERSION = 17` 与 `PRAGMA user_version` 严格对齐，新建与升级共用 `schemaAt()` 与 `MIGRATIONS`，迁移在单事务内完成；版本过新时宁可停用也不降级。
- **主键即布局**：`entries` 的 `(session_id, pos)` 主键配合 `turn` 起点，使「一轮 = 一段连续区间」，分页退化为范围扫描；`WITHOUT ROWID` 省去隐藏 rowid，`STRICT` 拒绝隐式类型转换。
- **同步库、异步边界**：`DatabaseSync` 的阻塞被隔离在 worker 线程，`protocol.ts` 定义消息、`service.ts` 承载纯逻辑、`transfer.ts` 用 `Transferable` 与约 2 MiB 分片实现大条目零拷贝回传。
- **可恢复、可对账**：损坏时整组文件与内容目录一起挪走并进入 `recovered`；搜索索引通过 `threadMarks`/`messagesIn` 与数据库对账重建；空间通过增量回收、检查点、压缩与媒体去重控制。

需要再次说明：线程库、制品、预案、研究论点与研究摘要等均为本地文件，不存在远端服务；任何由代理产出的研究类内容仅供研究参考，**不构成投资建议**。