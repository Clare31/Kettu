# 线程 SQLite 与版本化 JSON 存储

<cite>
**本文引用的文件**
- [db.ts](file://src/agent-host/threads/db.ts)
- [model.ts](file://src/agent-host/threads/model.ts)
- [protocol.ts](file://src/agent-host/threads/protocol.ts)
- [worker.ts](file://src/agent-host/threads/worker.ts)
- [service.ts](file://src/agent-host/threads/service.ts)
- [store.ts](file://src/agent-host/threads/store.ts)
- [digest.ts](file://src/agent-host/threads/digest.ts)
- [origins.ts](file://src/agent-host/threads/origins.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [sqlite.ts](file://src/agent-host/sqlite.ts)
- [storage.ts](file://src/agent-host/storage.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [messages.ts](file://src/agent-host/search/messages.ts)
</cite>

## 目录

1. [设计目标与边界](#设计目标与边界)
2. [线程数据库：单文件 SQLite](#线程数据库单文件-sqlite)
3. [打开、创建与损坏恢复](#打开创建与损坏恢复)
4. [模式版本与迁移](#模式版本与迁移)
5. [表结构与职责](#表结构与职责)
6. [分页读取与常量](#分页读取与常量)
7. [压缩、内容哈希与清理](#压缩内容哈希与清理)
8. [事务助手 sqlite.ts](#事务助手-sqlitets)
9. [Worker RPC 与宿主侧边界](#worker-rpc-与宿主侧边界)
10. [辅助模块：摘要、来源、传输与运行时](#辅助模块摘要来源传输与运行时)
11. [版本化 JSON 存储层](#版本化-json-存储层)
12. [数据生命周期](#数据生命周期)
13. [性能建议](#性能建议)
14. [排障指南](#排障指南)
15. [小结](#小结)

## 设计目标与边界

Kettu 的持久化分成两条互相衔接的路径：

- **线程与 Artifact 的结构化数据**放在一个本地 SQLite 文件中，由线程 worker 独占打开。所有会话的条目、大纲标题、媒体字节、Artifact 版本、Routine 运行记录、Workflow 任务和搜索索引状态都落在这里。
- **设置与配置类数据**放在用户数据目录或工作区根目录下的版本化 JSON 文件中，由 `storage.ts` 这一层负责版本迁移、原子写入与错误归类。

两条路径共享两个约束：其一，所有数据都在本地，不存在远端存储服务；其二，写入失败必须可解释，不能让半截数据覆盖掉可用数据。

`db.ts` 开头的注释直接说明了核心设计：**每个会话的条目都存于一个 SQLite 文件，按页读取；`node:sqlite` 是同步 API，因此数据库只在线程 worker 中运行，永远不占用宿主的事件循环。** 这决定了后文的整体结构：宿主侧只发消息、收结果，真正的 `DatabaseSync` 调用全部发生在 worker 线程内。

```mermaid
graph TB
    subgraph HOST["宿主侧 agent-host"]
        STORE["store.ts<br/>线程存储门面"]
        JSON["storage.ts<br/>版本化 JSON 层"]
    end
    subgraph WORKER["线程 worker worker_threads"]
        ENTRY["worker.ts<br/>线程入口"]
        SERVICE["service.ts<br/>请求分发"]
        DB["db.ts<br/>ThreadDb"]
        RT["runtime-db.ts<br/>运行时声明与调用"]
        IDX["search/indexer.ts<br/>搜索索引写入"]
    end
    subgraph DISK["本地磁盘"]
        FILE[("线程数据库<br/>WAL 与 SHM 旁文件")]
        CONTENT["内容目录<br/>按哈希命名"]
        INDEX[("搜索索引文件")]
        JSONFILES["用户数据目录<br/>版本化 JSON"]
    end
    STORE -->|"ThreadRequest"| ENTRY
    ENTRY --> SERVICE
    SERVICE --> DB
    SERVICE --> IDX
    DB --> RT
    DB --> FILE
    DB --> CONTENT
    IDX --> INDEX
    STORE --> JSON
    JSON --> JSONFILES
    SERVICE -.->|"ThreadReply"| STORE
```

**图表来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [protocol.ts:1-129](file://src/agent-host/threads/protocol.ts#L1-L129)
- [service.ts:1-100](file://src/agent-host/threads/service.ts#L1-L100)
- [db.ts:1-2](file://src/agent-host/threads/db.ts#L1-L2)

**章节来源**
- [db.ts:1-2](file://src/agent-host/threads/db.ts#L1-L2)
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [protocol.ts:10-30](file://src/agent-host/threads/protocol.ts#L10-L30)

## 线程数据库：单文件 SQLite

`ThreadDb` 由 `db.ts` 实现，构造函数私有，外部只能通过两个静态入口打开：

| 入口 | 用途 | 行为差异 |
| --- | --- | --- |
| `open(file, log, now, contentDir)` | 写入方打开的正式连接 | 自动创建父目录；版本为 0 时建库；低于当前版本时迁移；文件损坏时移开并重建；可写 Artifact 内容目录 |
| `openReader(file, log)` | 只读连接，供旁路读取线程页、大纲与字节 | 只读打开；不创建、不迁移、不移开文件；版本必须与 `SCHEMA_VERSION` 完全一致，否则直接报错 |

写入方在打开时先 `mkdirSync` 递归创建数据库所在目录，再建立 `DatabaseSync` 连接。Artifact 的字节内容不在数据库里，而是放在 `contentDir` 指向的内容目录；如果没有提供内容目录，Artifact 就无法写入，但线程本身仍可工作。

连接建立后统一施加一组 PRAGMA，形成稳定的读写环境：

| PRAGMA | 作用 |
| --- | --- |
| `journal_mode = WAL` | 允许读写并行，减少写入时的整库阻塞 |
| `synchronous = NORMAL` | 在 WAL 下兼顾安全与吞吐 |
| `foreign_keys = ON` | 让 `entries`、`blobs`、`outline_titles`、`set_aside` 的级联删除真正生效 |
| `busy_timeout = 5000` | 锁冲突时最多等待 5 秒，而不是立刻抛 `SQLITE_BUSY` |
| `cache_size = -32000` | 约 32 MiB 页缓存，降低超长会话反复扫盘的抖动 |
| `temp_store = MEMORY` | 临时表放内存 |
| `mmap_size = 268435456` | 只读内存映射上限约 256 MiB；受限文件系统不支持时静默回退到普通页缓存 |
| `auto_vacuum = INCREMENTAL` | 仅在首次建库、还没有任何表时设置，之后依靠增量回收释放空间 |

只读连接额外设置 `query_only = ON`，从 SQLite 层面保证它绝不会写入文件。

**章节来源**
- [db.ts:1064-1078](file://src/agent-host/threads/db.ts#L1064-L1078)
- [db.ts:1079-1150](file://src/agent-host/threads/db.ts#L1079-L1150)
- [db.ts:1151-1197](file://src/agent-host/threads/db.ts#L1151-L1197)

## 打开、创建与损坏恢复

`connect()` 以 `PRAGMA user_version` 为唯一版本真相，按四种情况分支：

1. **版本为 0**：视为全新数据库。先设置 `auto_vacuum = INCREMENTAL`（该设置只在第一张表出现前有效），再设置 WAL，然后在一个事务里执行 `schemaAt(SCHEMA_VERSION)` 并写入 `user_version`，状态变为 `created`。
2. **版本低于当前版本**：从 `version + 1` 到 `SCHEMA_VERSION` 依次拼接迁移脚本，包在单个 `BEGIN ... COMMIT` 中执行，成功后记录一条迁移日志。
3. **版本等于当前版本**：直接施加运行期 PRAGMA。
4. **版本高于当前应用**：关闭连接，状态设为 `newer`，记一条警告；本次运行既不读也不写线程与 Artifact，避免旧程序破坏新格式。

如果初次连接抛出“损坏”或“不是数据库”类错误，`open()` 会调用 `recover()`：

- 先尽力关闭当前连接（损坏文件可能关闭失败，这不影响后续处理）。
- 用当前时间生成时间戳，把主文件、`-wal`、`-shm` 三个文件成组重命名为 `.corrupt-<时间戳>` 后缀，保证它们仍然配套。
- 如果配置了内容目录，再把内容目录整体移动到 `.corrupt-<时间戳>`；移动失败时把 `sweeps` 置为 `false`，本次运行禁止清理内容文件，避免“记录已丢、字节还在”的情况下把有用的 Artifact 文件全部扫掉。
- 状态设为 `recovered`，`recoveries` 计数加一，然后重新 `connect()` 建一个空库。

```mermaid
flowchart TD
    A["ThreadDb.open"] --> B["递归创建父目录"]
    B --> C["connect：new DatabaseSync"]
    C --> D{"PRAGMA user_version"}
    D -->|"0"| E["设置 auto_vacuum 与 WAL"]
    E --> F["单事务执行 schemaAt 并写 user_version"]
    D -->|"低于 SCHEMA_VERSION"| G["拼接 MIGRATIONS 并单事务执行"]
    D -->|"等于 SCHEMA_VERSION"| H["应用运行期 PRAGMA"]
    D -->|"高于 SCHEMA_VERSION"| I["status = newer，本次不读写"]
    F --> J["WAL、synchronous、foreign_keys、busy_timeout、cache、mmap"]
    G --> J
    H --> J
    J --> K["prepareAll 预编译语句"]
    C -->|"corrupt 或 notadb"| L["recover：关闭连接"]
    L --> M["重命名 file、-wal、-shm 为 .corrupt-时间戳"]
    M --> N["尝试移动内容目录；失败则关闭 sweep"]
    N --> O["status = recovered，recoveries 加一"]
    O --> C
```

**图表来源**
- [db.ts:1086-1150](file://src/agent-host/threads/db.ts#L1086-L1150)
- [db.ts:1151-1237](file://src/agent-host/threads/db.ts#L1151-L1237)

运行期的错误也会被归类处理。`attempt()` 把底层异常翻译成带业务语义的 `ThreadDbError`：

| 底层信号 | 归类 | 含义 |
| --- | --- | --- |
| 结果码 11（`SQLITE_CORRUPT`）或 26（`SQLITE_NOTADB`） | `corrupt` | 文件损坏；写入连接会把文件移开重建，只读连接只上报 |
| 结果码 19（`SQLITE_CONSTRAINT`） | `conflict` | 写入与已存状态冲突，应按整线程重写 |
| 结果码 13（`SQLITE_FULL`） | `full` | 磁盘已满，写入未生效 |
| 结果码 10（`SQLITE_IOERR`）且剩余空间低于 64 MiB | `full` | 通过 `statfsSync` 读 `bavail * bsize` 判断“名为 I/O 错误、实为磁盘满” |
| 数据库未打开 | `unavailable` | 连接不存在，`must()` 直接抛出，`guard()` 返回兜底值 |

磁盘空间判断之所以需要 `statfsSync`，是因为“磁盘满”在不同文件系统上可能表现为 `SQLITE_IOERR` 而不是 `SQLITE_FULL`。代码只在 I/O 错误时做一次轻量的 `statfsSync`，避免每次错误都付出系统调用成本。

**章节来源**
- [db.ts:480-500](file://src/agent-host/threads/db.ts#L480-L500)
- [db.ts:594-620](file://src/agent-host/threads/db.ts#L594-L620)
- [db.ts:1238-1290](file://src/agent-host/threads/db.ts#L1238-L1290)

## 模式版本与迁移

`SCHEMA_VERSION` 当前为 **17**。`schemaAt(version)` 从基础表结构 `THREADS` 出发，依次拼接 2 到目标版本的迁移片段，因此它既能构造“当前最新库”，也能在测试中构造历史版本的库。新库不是“执行一条建库语句”，而是“把历史上所有迁移一次跑完”，这保证了新库与升级库的形状完全一致。

迁移脚本按目标版本号登记在 `MIGRATIONS` 中，每个片段负责一件事：

| 目标版本 | 迁移内容 | 说明 |
| --- | --- | --- |
| 2 | Artifact 主表与版本表 | 建立 `artifacts`、`artifact_versions` 及项目索引 |
| 3 | Routine 运行记录 | 建立 `routine_runs` 与按 `run_id` 的唯一索引 |
| 4 | 大纲标题 | 建立 `outline_titles` |
| 5 | Artifact 多文件 | 建立 `artifact_files`，把旧版单文件迁移为 `index.html`，再删除版本表上的旧 `hash` 列 |
| 6 | Artifact 评论 | 建立评论线程与评论表 |
| 7 | 运行时表 | 追加 `RUNTIME_TABLES`，保存 Artifact 运行时声明 |
| 8 | Artifact 类型 | 建立 `artifact_types`，记录类型名与内容格式 |
| 9 | Workflow 任务 | 建立 `workflow_tasks` |
| 10 | 消息来源 | 建立 `origins`，并从历史 `entries` 反填“非用户发送”的消息 |
| 11 | 编辑暂存 | 建立 `set_aside`，保存被编辑移除的条目 |
| 12 | Artifact 已读 | 给 `artifacts` 增加 `seen` 列，并把既有记录标记为已读 |
| 13 | Token 缓存拆分 | 修正历史 Token 统计中“缓存被重复计入输入”的问题 |
| 14 | Artifact 归属 | 增加 `owner_account_id` 与按归属查询的索引 |
| 15 | 评论逐条发送状态 | 给 `artifact_comments` 增加 `sent_at`、`sent_to`，并从线程级元数据回填 |
| 16 | 自动修复监视 | 建立 `autofix_watches` 及项目、阶段索引 |
| 17 | 历史条目清理 | 删除早期版本遗留、现已不再使用的条目类型，并同步清理 `set_aside` 中的对应行 |

设计上有三点值得注意：

- **迁移与 `user_version` 在同一事务内**。如果某个步骤失败，整个 `BEGIN ... COMMIT` 不会完成，`user_version` 保持旧值，下次启动会从旧版本重新尝试。
- **没有“降级”路径**。遇到更高版本的库，应用选择完全不碰它，而不是尝试猜测结构。
- **表结构统一使用 `STRICT`**。SQLite 默认动态类型容易出现“数字存成文本”这类静默漂移；`STRICT` 让类型错误在写入时立即暴露。带复合主键的条目表、版本表、文件表还额外使用 `WITHOUT ROWID`，让主键本身成为表的存储顺序，省掉隐藏 `rowid`，也让按主键范围读取更直接。

**章节来源**
- [db.ts:120-200](file://src/agent-host/threads/db.ts#L120-L200)
- [db.ts:200-360](file://src/agent-host/threads/db.ts#L200-L360)
- [db.ts:430-478](file://src/agent-host/threads/db.ts#L430-L478)

## 表结构与职责

线程库不是“只存消息”的简单表，而是把会话、Artifact、Routine、Workflow 与来源信息放在同一个文件里，用外键和索引划清边界。

| 表 | 主键 | 关键列 | 职责与边界 |
| --- | --- | --- | --- |
| `threads` | `session_id` | `agent_id`、`acp_session_id`、`session_json`、`next_pos`、`updated_at` | 每个会话一行；`session_json` 保存标题、配置、命令、用量、上下文、侧边对话等会话视图；`next_pos` 是该会话下一个可用条目位置 |
| `entries` | `(session_id, pos)` | `turn`、`entry_id`、`kind`、`json` | 会话条目正文；`pos` 单调递增；`turn` 记录“打开本回合的条目位置”，使“按回合分页”等价于主键范围扫描；唯一索引保证 `entry_id` 在会话内不重复；按 `kind, pos` 的索引支持按类型倒序取最近条目 |
| `blobs` | `(session_id, hash)` | `mime`、`data` | 大块 Base64 媒体（图片、音频、视频）从条目 JSON 中移出，按会话与内容哈希存为 BLOB |
| `outline_titles` | `(session_id, pos)` | `title` | 消息大纲标题，按用户消息位置存储；删除会话时级联删除 |
| `set_aside` | `(session_id, pos)` | `entry_id`、`json` | “从某条消息编辑”时被移出主线程的条目，保留到下一次发送或“放回”为止 |
| `origins` | `(session_id, seq)` | `text`、`json` | 记录 Kettu 标记为“不是用户发送”的消息来源；不设外键，因此整线程重写不会丢来源 |
| `artifacts` | `id` | `project`、`title`、`head`、`session_id`、`deleted_at`、`seen`、`owner_account_id` | Artifact 主记录；`head` 指向当前版本；`deleted_at` 表示软删除；`owner_account_id` 为空表示纯本地无归属 |
| `artifact_versions` | `(artifact_id, n)` | `size`、`pages`、`author`、`note`、`created_at` | 每个版本的元数据；删除 Artifact 时级联 |
| `artifact_files` | `(artifact_id, n, path)` | `hash`、`size` | 每个版本的多文件清单；文件字节按 `hash` 存在内容目录；按 `hash` 建索引便于反向引用检查 |
| `artifact_threads` / `artifact_comments` | 复合主键 | `anchor`、`resolved_at`、`sent_at`、`sent_to`、`body` | Artifact 上的评论线程与逐条评论；与版本表分离，删除 Artifact 时一并删除 |
| `artifact_types` | `(artifact_id, n)` | `type`、`format` | 由类型生成的 Artifact 的内容格式声明；普通 Artifact 没有对应行 |
| `routine_runs` | `(routine_id, seq)` | `run_id`、`session_id`、`status`、`json` | Routine 运行记录；不设外键，因此会话删除后运行历史仍保留；`run_id` 唯一 |
| `workflow_tasks` | `task_id` | `project_path`、`status`、`updated_at`、`json` | Workflow 任务的回合、泳道与箭头整体存为 JSON；不引用线程，步骤会话删除后任务记录仍在 |
| `autofix_watches` | `pr_url` | 阶段、分支、失败次数、会话等 | 自动修复监视状态，按项目与阶段建索引 |

`origins` 的初版迁移值得单独说明：它从历史 `entries` 中找出带来源标记的用户消息，用 `json_each` 取出文本内容拼成 `text`，用 `json_remove` 去掉正文相关字段后保存剩余元数据。迁移通过 `INDEXED BY entries_by_kind` 只扫描 `kind = 'user'` 的行，避免在大库上全表解析 JSON。

`runtime` 相关的表由 `runtime-db.ts` 的 `RUNTIME_TABLES` 在模式版本 7 建立，用于保存 Artifact 运行时的声明与调用记录；它们不参与线程表的外键关系，由 `ThreadDb.runtime(call)` 统一分派。

搜索索引不是单独的 SQLite 表，而是与数据库同目录的索引文件。`messagesIn()` 从 `entries` 中按位置范围取出可搜索类型（`user`、`agent`、`tool`、`thought`、`genui`、`decision`），并用与实时写入相同的提取器生成 `indexedMessage` 记录；索引写入方 `Indexer` 在每次 `write` / `remove` 后增量更新，保证搜索结果与库内内容一致。

```mermaid
erDiagram
    THREADS ||--o{ ENTRIES : "包含"
    THREADS ||--o{ BLOBS : "媒体字节"
    THREADS ||--o{ OUTLINE_TITLES : "大纲标题"
    THREADS ||--o{ SET_ASIDE : "编辑暂存"
    ARTIFACTS ||--o{ ARTIFACT_VERSIONS : "版本"
    ARTIFACT_VERSIONS ||--o{ ARTIFACT_FILES : "文件"
    ARTIFACTS ||--o{ ARTIFACT_THREADS : "评论线程"
    ARTIFACT_THREADS ||--o{ ARTIFACT_COMMENTS : "评论"
    ARTIFACT_VERSIONS ||--o{ ARTIFACT_TYPES : "类型声明"

    THREADS {
        TEXT session_id PK
        TEXT agent_id
        TEXT acp_session_id
        TEXT session_json
        INTEGER next_pos
        INTEGER updated_at
    }
    ENTRIES {
        TEXT session_id PK
        INTEGER pos PK
        INTEGER turn
        TEXT entry_id
        TEXT kind
        TEXT json
    }
    BLOBS {
        TEXT session_id PK
        TEXT hash PK
        TEXT mime
        BLOB data
    }
    OUTLINE_TITLES {
        TEXT session_id PK
        INTEGER pos PK
        TEXT title
    }
    SET_ASIDE {
        TEXT session_id PK
        INTEGER pos PK
        TEXT entry_id
        TEXT json
    }
    ORIGINS {
        TEXT session_id PK
        INTEGER seq PK
        TEXT text
        TEXT json
    }
    ARTIFACTS {
        TEXT id PK
        TEXT project
        TEXT title
        INTEGER head
        TEXT session_id
        INTEGER deleted_at
        INTEGER seen
        TEXT owner_account_id
    }
    ARTIFACT_VERSIONS {
        TEXT artifact_id PK
        INTEGER n PK
        INTEGER size
        INTEGER pages
        TEXT author
        TEXT note
        INTEGER created_at
    }
    ARTIFACT_FILES {
        TEXT artifact_id PK
        INTEGER n PK
        TEXT path PK
        TEXT hash
        INTEGER size
    }
    ROUTINE_RUNS {
        TEXT routine_id PK
        INTEGER seq PK
        TEXT run_id
        TEXT session_id
        TEXT status
        TEXT json
    }
    WORKFLOW_TASKS {
        TEXT task_id PK
        TEXT project_path
        TEXT status
        INTEGER updated_at
        TEXT json
    }
```

**图表来源**
- [db.ts:120-360](file://src/agent-host/threads/db.ts#L120-L360)
- [db.ts:430-478](file://src/agent-host/threads/db.ts#L430-L478)
- [messages.ts](file://src/agent-host/search/messages.ts)

**章节来源**
- [db.ts:120-360](file://src/agent-host/threads/db.ts#L120-L360)
- [db.ts:1581-1601](file://src/agent-host/threads/db.ts#L1581-L1601)
- [db.ts:1668-1694](file://src/agent-host/threads/db.ts#L1668-L1694)
- [messages.ts](file://src/agent-host/search/messages.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)

## 分页读取与常量

线程读取从不“整线程加载后再切”，而是围绕主键范围设计。`model.ts` 中的常量决定了页面形状：

| 常量 | 值 | 作用 |
| --- | --- | --- |
| `PAGE_ENTRIES` | 60 | 一页至少回溯的条目数，用来保证页面不会因为回合边界而过短 |
| `PAGE_LIMIT` | 500 | 一页最多包含的条目数；回合再长也会被截断，避免单页过大 |
| `INLINE_MEDIA_LIMIT` | 32 KiB | Base64 媒体超过该长度就从条目 JSON 移到 `blobs`，按会话与哈希只存一次 |
| `ImageMode` | `refs` / `inline` | 读条目时图片返回“只给哈希引用”还是“带回字节”；默认 `refs` 让宿主按需再取 |
| `WINDOW_TURNS` | 回合窗口 | 计算窗口起点时与 `PAGE_LIMIT` 共同决定向前回溯多远 |
| `LOAD_CHUNK_TARGET_BYTES` | 2 MiB | 大线程 `load` 时每个分片的目标字节数，避免单个巨型字符串 |
| `COMPRESS_TOOL_MIN_CHARS` | 16 KiB | 工具条目启用 gzip 的最小长度 |

分页起点的计算由 `windowStart` 完成：它从最新条目向旧扫描，统计条目数与不同 `turn` 的数量，当“已覆盖 `PAGE_LIMIT` 条且跨过 `WINDOW_TURNS` 个回合”时返回当前最小 `turn`；如果线程本身不够长则返回 0。由于 `turn` 是“该回合第一条条目的位置”，从某个 `turn` 开始读取就等价于一段连续的主键范围，这也是 `entries` 表把 `turn` 单独存一列的原因。

预编译语句覆盖了几类典型读取：

- `pageStart`：取 `pos < before` 的最近若干行中的最小 `turn`。
- `pageFloor`：按 `OFFSET` 取分页下界。
- `range`：按 `pos >= from AND pos < before` 顺序取出区间条目。
- `tailTurns` / `reverseKinds` / `ofKind`：按倒序扫描实现“最近 N 条”“最近某类型”。
- `lightBefore`：读取某位置之前的轻量条目类型，跳过 `agent`、`thought`、`tool` 这些大块内容。

`loadEncoded()` 与 `windowEncoded()` 走另一条路径：它们不返回对象数组，而是把条目分批编码为独立的 UTF-8 JSON 数组分片，每片目标不超过 2 MiB。这样 worker 不需要在内存里拼一个超长字符串，宿主也不需要一次性做结构化克隆。服务层再通过 `prepareTransferable` 把较大的缓冲区以 Transferable 方式零拷贝回传。

**章节来源**
- [model.ts:18-27](file://src/agent-host/threads/model.ts#L18-L27)
- [db.ts:494-548](file://src/agent-host/threads/db.ts#L494-L548)
- [db.ts:702-760](file://src/agent-host/threads/db.ts#L702-L760)
- [db.ts:1373-1428](file://src/agent-host/threads/db.ts#L1373-L1428)
- [db.ts:1847-1935](file://src/agent-host/threads/db.ts#L1847-L1935)

## 压缩、内容哈希与清理

线程条目里的工具输出往往很大，但绝大多数是文本。`encodeStoredEntryJson` 在落盘前做一次有条件的透明压缩：

- 只处理 `kind === 'tool'` 的条目；
- 原始 JSON 必须至少 16 KiB；
- 不含 `"blob"` 字段（带媒体引用的条目压缩收益低，且会破坏按哈希引用的可读性）；
- 用 gzip 级别 3 压缩后转 Base64，加上 `KTGZ:` 前缀；
- 只有压缩结果小于原文的 85% 才采用，否则仍存明文。

读取时 `decodeStoredEntryJson` 看到 `KTGZ:` 前缀就解压；解压失败返回 `null`，调用方把该条目视为无法解析，而不是把损坏的 Base64 当正文。由于压缩结果仍是文本，它完全兼容 `STRICT` 的 `TEXT` 列，也兼容历史明文行，不需要额外的列或标志位。

媒体字节走另一套机制。超过 `INLINE_MEDIA_LIMIT` 的 Base64 数据会从条目里移出，按会话与内容哈希写入 `blobs` 表；条目本身只保留哈希引用。这样同一张图片在多个条目中复用时只占一份空间，而 `ImageMode` 决定读取时是返回引用还是带回字节。

Artifact 的文件字节则放在内容目录，由 `content.ts` 负责：

- `contentHash` 计算内容哈希，文件名即哈希；
- `putContent` 写入内容（同目录临时文件后改名，保证读者不会看到半截文件）；
- `moveContent` 在数据库损坏时把整个内容目录一起移开；
- `removeContent` 删除单个内容文件；
- `sweepContent` 在清理时删除不再被任何记录引用的内容文件。

数据库侧在删除 Blob 前会先用 `namesBlob` 检查 `entries.json` 中是否仍出现该哈希，避免误删仍被条目引用的字节。`recover()` 中如果内容目录移动失败，会把 `sweeps` 置为 `false`，本次运行不做内容清理——这是为了防止“数据库记录已经因损坏丢失，但内容目录还在”时，清理逻辑把仍可恢复的 Artifact 文件当成孤儿全部删除。

**章节来源**
- [db.ts:101-125](file://src/agent-host/threads/db.ts#L101-L125)
- [db.ts:1198-1237](file://src/agent-host/threads/db.ts#L1198-L1237)
- [db.ts:2166-2208](file://src/agent-host/threads/db.ts#L2166-L2208)
- [db.ts:2580-2621](file://src/agent-host/threads/db.ts#L2580-L2621)
- [content.ts](file://src/agent-host/artifacts/content.ts)

## 事务助手 sqlite.ts

`sqlite.ts` 只有一个导出 `transaction(db, run)`，但它是所有多语句写入的一致性基础：

1. 执行 `BEGIN`；
2. 调用 `run()`；
3. 成功则 `COMMIT` 并返回结果；
4. 抛错则尝试 `ROLLBACK`，然后重新抛出原始错误。

关键细节在 `ROLLBACK` 外面那层 `try/catch`：**它不读取 `db.isTransaction`**，因为该属性在 Node 22.16 才提供，直接依赖会让低版本运行时失效。更重要的是，某些错误（例如磁盘满）会让 SQLite 自己结束当前事务；此时再执行 `ROLLBACK` 会抛出“没有活动事务”的二次错误。助手选择忽略回滚失败，保留并抛出最初的业务错误，这样上层看到的永远是“磁盘满”，而不是“回滚失败”。

```mermaid
flowchart TD
    A["transaction(db, run)"] --> B["db.exec BEGIN"]
    B --> C["调用 run()"]
    C -->|成功| D["db.exec COMMIT"]
    D --> E["返回结果"]
    C -->|抛错| F["尝试 db.exec ROLLBACK"]
    F -->|成功| G["重新抛出原始错误"]
    F -->|失败，SQLite 已自行结束事务| G
```

**图表来源**
- [sqlite.ts:1-21](file://src/agent-host/sqlite.ts#L1-L21)

**章节来源**
- [sqlite.ts:1-21](file://src/agent-host/sqlite.ts#L1-L21)
- [db.ts:1284-1290](file://src/agent-host/threads/db.ts#L1284-L1290)

## Worker RPC 与宿主侧边界

线程库的调用链可以概括为：**宿主 store → 消息 → worker 入口 → 服务分发 → ThreadDb**。

`worker.ts` 只有十几行：它取 `parentPort` 与 `workerData`，调用 `startThreadService` 得到一个请求处理函数，并把回复函数包装成“如果存在 Transferable 列表就带转移列表发送，否则普通发送”。主进程在构建时用 `?modulePath` 拿到 worker 入口路径，再通过 `host:init` 把路径交给宿主侧。

`protocol.ts` 定义了双方的全部通信契约：

- `ThreadWorkerData`：数据库文件、内容目录、是否为只读 `reader`。
- `ThreadDbStatus`：`ok`、`created`、`recovered`、`newer`、`unavailable`，描述数据库这次是怎么打开的。
- `ThreadErrorCode`：`corrupt`、`conflict`、`unavailable`、`not_found`、`deleted`、`invalid`、`too_large`、`full`，把 SQLite 与业务错误收敛成稳定枚举。
- `ThreadRequest`：读页、读尾部、按 ID 取条目、取头部、最新回复、标题条目、按类型取、历史、整线程加载、窗口加载、写入、删除、取 Blob、提及检查、大纲、用量、搜索、定位、片段、输出、大纲标题写入、来源读写、Artifact 调用、Runtime 调用、Routine 调用、Task 调用、关闭。
- `ThreadReply`：`ready`、`recovered`、`log`、`result`、`error`；`result` 可带 `encoding: 'thread-load'`，`error` 可带 `data`（Artifact 状态）与 `text`（交给宿主本地化的提示消息）。
- `EncodedThreadLoad`：大线程加载时分片的 UTF-8 JSON 数组缓冲区、条目数、暂存条目与窗口信息。

`service.ts` 承担“打开一次、服务多次”的职责：

- 根据 `reader` 选择 `open` 或 `openReader`，用 `ready` 回复状态；打开失败则记录日志并回复 `unavailable`。
- 在数据库同目录打开搜索索引文件；写入方创建 `SearchIndex` 与 `Indexer` 并启动，只读方只创建读取器。索引打开失败不会让线程库不可用，只是搜索不可用。
- 请求按到达顺序同步处理；`load`、`window`、`blob` 走特殊路径，其余走普通分派。
- `write` 前调用 `indexer.markBefore()`，写入成功后调用 `indexer.written()`；`remove` 后调用 `indexer.removed()`。
- 每次处理完检查 `db.recoveries` 是否变化；变化说明数据库刚被重建，于是通知索引器重建索引，并向宿主发送 `recovered`，让宿主重新打开只读连接。

`store.ts` 是宿主侧的门面：它持有 worker、为每个请求分配 `id`、把回复按 `id` 对应回 Promise，并把 `ThreadReply` 的 `log`、`recovered` 事件转成宿主可消费的事件。协议文件开头的注释明确它是“宿主中的线程存储”，与 worker 共同构成 RPC 两端。

边界规则可以总结为四条：

1. **只有可序列化数据跨线程**。数据库句柄、语句对象、Buffer 视图都不跨线程；大块二进制用 Transferable 转移所有权。
2. **同步调用不回到宿主**。`node:sqlite` 的同步性被完全封装在 worker 内，宿主事件循环不会因为一次大查询而卡住。
3. **顺序由消息队列保证**。同一 worker 内请求按到达顺序处理，写入与随后的读取天然有序。
4. **错误跨线程后仍然是结构化的**。错误码、Artifact 状态、本地化消息分别传递，宿主不需要解析错误字符串。

```mermaid
sequenceDiagram
    participant Store as "store.ts 宿主"
    participant Worker as "worker.ts"
    participant Service as "service.ts"
    participant Db as "ThreadDb db.ts"
    participant Index as "Indexer"
    participant Disk as "SQLite 文件"

    Store->>Worker: postMessage ThreadRequest（op=page, id）
    Worker->>Service: handle(request)
    Service->>Db: page(sessionId, before, from, images, digest)
    Db->>Disk: pageStart、pageFloor、range 预编译语句
    Disk-->>Db: pos 与 json 行
    Db->>Db: 解码 KTGZ、按 ImageMode 处理图片、可选摘要
    Db-->>Service: ThreadPage
    Service-->>Store: ThreadReply result 或 error 加 code

    Store->>Worker: postMessage ThreadRequest（op=write）
    Worker->>Service: handle(request)
    Service->>Index: markBefore(sessionId)
    Service->>Db: write(sessionId, change)
    Db->>Disk: BEGIN、写入、COMMIT
    Service->>Index: written(sessionId, change, before)
    Service-->>Store: result null
```

**图表来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [protocol.ts:10-129](file://src/agent-host/threads/protocol.ts#L10-L129)
- [service.ts:1-170](file://src/agent-host/threads/service.ts#L1-L170)
- [db.ts:1581-1601](file://src/agent-host/threads/db.ts#L1581-L1601)

**章节来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [protocol.ts:1-129](file://src/agent-host/threads/protocol.ts#L1-L129)
- [service.ts:1-200](file://src/agent-host/threads/service.ts#L1-L200)
- [store.ts](file://src/agent-host/threads/store.ts)

## 辅助模块：摘要、来源、传输与运行时

### 条目摘要 digest.ts

`digest.ts` 导出 `digestEntry`。`page` 与 `tail` 请求都带可选的 `digest` 标记：宿主在只需要列表或预览时打开该标记，worker 在返回条目前为每条生成摘要，避免把完整正文搬到宿主再截断。摘要属于“派生数据”，不写回数据库，也不改变条目本身。

### 消息来源 origins.ts

`origins.ts` 定义 `MessageOrigin` 与 `StoredOrigin`，并提供 `originOf`：把带有来源标记的条目转换成可存储的来源记录。数据库侧对应三个操作：

- `origins(sessionId)`：按 `seq` 顺序读出全部来源记录；
- `putOrigin(sessionId, origin)`：以 `MAX(seq) + 1` 追加，保证顺序稳定；
- `deleteOrigins(sessionId)`：随会话删除清理。

`origins` 表刻意不设外键，因此“整线程重写”不会顺手删掉来源；版本 10 的迁移还会从历史条目的 `from`、`device`、`approval`、`kettu` 等字段反填旧数据。

### 跨线程传输 transfer.ts

`transfer.ts` 提供 `TRANSFER_THRESHOLD_BYTES` 与 `prepareTransferable`。前者是“复制还是转移”的阈值：小于阈值的字节留在普通消息里，大于阈值的字节以独立 `ArrayBuffer` 作为 Transferable 发送，接收方直接接管所有权，不再复制。服务层在做大线程加载时会去重同一个 `ArrayBuffer`，避免同一块内存被重复列入转移列表。`db.ts` 在判断“小线程直接解析、大线程编码分片”时也引用了该阈值。

### Artifact 运行时 runtime-db.ts

`runtime-db.ts` 负责 Artifact 运行时的声明与调用：

- `RUNTIME_TABLES`：在模式版本 7 建立运行时声明相关表；
- `prepareRuntime(db)`：为运行时表预编译 `RuntimeStatements`；
- `declarationAt` / `putDeclaration`：按版本读取与写入运行时声明；
- `runtimeCall`：把 `RuntimeCall` 分派到对应语句。

`ThreadDb` 在构造时并不立即准备运行时语句，而是由 `runtimeStatements()` 懒加载，缓存 `db` 与语句组；`runtime(call)` 直接复用缓存，避免每个运行时请求重复准备。运行时表不参与线程外键，删除会话不会影响已保存的运行时声明。

| 模块 | 主要导出 | 在存储链路中的位置 |
| --- | --- | --- |
| `digest.ts` | `digestEntry` | 读页/读尾部时生成条目摘要 |
| `origins.ts` | `originOf`、`StoredOrigin`、`MessageOrigin` | 记录与恢复非用户消息来源 |
| `transfer.ts` | `TRANSFER_THRESHOLD_BYTES`、`prepareTransferable` | 大缓冲区跨线程零拷贝 |
| `runtime-db.ts` | `RUNTIME_TABLES`、`prepareRuntime`、`declarationAt`、`putDeclaration`、`runtimeCall` | Artifact 运行时声明与调用的持久化 |

**章节来源**
- [protocol.ts:60-90](file://src/agent-host/threads/protocol.ts#L60-L90)
- [service.ts:45-110](file://src/agent-host/threads/service.ts#L45-L110)
- [db.ts:1668-1694](file://src/agent-host/threads/db.ts#L1668-L1694)
- [db.ts:2885-2905](file://src/agent-host/threads/db.ts#L2885-L2905)
- [digest.ts](file://src/agent-host/threads/digest.ts)
- [origins.ts](file://src/agent-host/threads/origins.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)

## 版本化 JSON 存储层

并非所有数据都适合放进 SQLite。设置、项目列表、Agent 选项与账号、Service 配置、Marketplace 记录、Routines 配置、Bot 交付状态以及 A 股研究摘要等，都是“整体读取、整体写入”的小型文档，放在 JSON 里更直接。

`storage.ts` 把这类文档统一成版本化文件：

- **版本化**：文件自带版本号；加载时先读版本，再执行对应的迁移，最后交给业务层当前版本的结构。
- **加载时迁移**：迁移只在读取路径发生，写入方永远写当前版本，避免把旧结构再写回磁盘。
- **原子写**：通过 `readFile` / `open` / `rename` / `rm` 这几组文件系统原语实现“写临时文件 → 关闭 → 改名覆盖”。改名在同一目录内是原子的，因此读者要么看到旧文件，要么看到新文件，不会看到半截内容。`writeFileAtomic` 是对这一流程的封装。
- **去抖写入**：频繁的小改动不会每次都落盘，而是在短窗口内合并成一次写入，降低磁盘与主进程开销。
- **显式结果**：写入返回 `StorageWriteOutcome`，调用方能区分“已写入”“被合并”“因磁盘满失败”等结果，而不是靠异常或静默日志猜测。
- **磁盘满识别**：`disk-full.ts` 的 `isDiskFullError` 同时被 SQLite 层与 JSON 层使用，把 `ENOSPC` 等信号统一成“磁盘满”，从而给出可操作的提示。
- **损坏文件处理**：解析失败被归为“损坏”，与“文件不存在”区分开，避免把半截文件当成有效配置继续使用；由于写入是原子替换，损坏通常来自外部修改、磁盘故障或旧版本留下的不兼容结构，而不是本进程写了一半。

```mermaid
flowchart LR
    A["业务层写入"] --> B["去抖合并"]
    B --> C["writeFileAtomic：同目录写临时文件"]
    C --> D{"open 与 rename 成功"}
    D -->|是| E["StorageWriteOutcome 成功，旧文件被替换"]
    D -->|否| F{"isDiskFullError"}
    F -->|是| G["Outcome 标记磁盘满，旧文件仍有效"]
    F -->|否| H["Outcome 标记失败，清理临时文件"]
```

**图表来源**
- [storage.ts](file://src/agent-host/storage.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)

代表性文件可以按用途归类：

| 数据类别 | 形态 | 说明 |
| --- | --- | --- |
| 应用设置 | 版本化 JSON | 主题、语言、快捷键等整体读写 |
| 项目列表 | 版本化 JSON | 工作区根目录下的项目登记 |
| Agent 选项与账号 | 版本化 JSON | 模型选项、账号与登录状态等 |
| Service 配置 | 版本化 JSON | 本地服务相关配置 |
| Marketplace 记录 | 版本化 JSON | 已安装与已启用的扩展信息 |
| Routines 配置 | 版本化 JSON | 定时研究任务的配置；运行历史在 SQLite |
| Bot 交付状态 | 版本化 JSON | 交付目标与最近一次交付结果 |
| A 股研究摘要 | 本地 JSON / Markdown | 位于工作区根目录或用户数据目录；股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、大盘复盘等同样以本地文件保存，不存在远端服务 |

涉及 A 股研究输出时需明确：这些内容只是本地研究记录，**不构成投资建议**。

**章节来源**
- [storage.ts](file://src/agent-host/storage.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)

## 数据生命周期

数据从产生到消失，大致经历写入、归档、删除、压缩与迁移五个阶段。

**写入与更新**

- 会话条目以追加方式写入 `entries`，`next_pos` 递增；`threads.session_json` 保存会话视图。
- “从某条消息编辑”把被移除的条目写入 `set_aside`，下一次发送或“放回”时清理。
- 来源信息追加到 `origins`，顺序由 `MAX(seq) + 1` 保证。
- Artifact 写入先落内容文件（按哈希），再插版本行与文件清单，最后更新 `artifacts.head`。

**归档**

Artifact 的删除是软删除：`deleted_at` 置为时间戳，列表查询分为“在用的”和“最近删除的”。恢复时清空 `deleted_at`。真正清除由 `purgeArtifacts(before)` 负责，它返回删除的 Artifact 数与文件数，并在之后执行内容清理与增量回收。

**删除**

- 删除会话调用 `remove(sessionIds)`：`threads` 行删除后，`entries`、`blobs`、`outline_titles`、`set_aside` 通过外键级联删除；随后执行 `PRAGMA incremental_vacuum(200)` 回收页。
- Artifact 不引用线程，因此删除会话不会删除 Artifact；Routine 运行记录、Workflow 任务、`origins` 同样保留。
- Artifact 的永久删除会级联删除版本、文件清单、评论线程与评论，并清理内容目录中的孤儿文件。

**压缩**

- 工具条目在落盘时按条件 gzip（`KTGZ:` 前缀），读取时透明解压。
- 大媒体从条目移到 `blobs`，同一会话内按哈希去重。
- Artifact 文件按内容哈希存储，同一内容只占一份。
- 数据库使用 `auto_vacuum = INCREMENTAL`，删除后按需增量回收；关闭写入连接时会做 WAL 检查点，把 WAL 折回主文件。

**迁移**

- SQLite 侧以 `user_version` 为准，逐版本执行 `MIGRATIONS`；版本过高则整体停用读写。
- JSON 侧以文件内版本号为准，加载时迁移到当前结构。
- 两者都遵循“迁移要么整体成功、要么保持旧版本”的原则。

## 性能建议

| 建议 | 原因 | 对应实现 |
| --- | --- | --- |
| 始终分页读取 | 避免把整线程搬进内存 | `PAGE_ENTRIES`、`PAGE_LIMIT`、`windowStart` |
| 利用 `turn` 做范围扫描 | 回合分页等价于主键区间 | `entries.turn` 与 `range` 语句 |
| 用 `entries_by_kind` 取最近某类条目 | 避免全表扫描 | `entries_by_kind (session_id, kind, pos)` |
| 批量写入包在事务里 | 减少 WAL 提交次数 | `transaction()` 与迁移的单事务执行 |
| 大对象不要塞进 JSON | 避免解析成本与内存峰值 | `blobs` 表、内容目录、`INLINE_MEDIA_LIMIT` |
| 大文本按需压缩 | 降低磁盘与 I/O | 工具条目 gzip |
| 大线程分片传输 | 避免巨型字符串与结构化克隆 | `LOAD_CHUNK_TARGET_BYTES`、Transferable |
| 只读连接使用 `query_only` | 防止误写并允许并行读 | `openReader` |
| 调大页缓存与 mmap | 降低长会话抖动 | `cache_size`、`mmap_size` |
| 用 `instr` 做前置短路 | 跳过明显不匹配的行再解析 JSON | `mentionsFast` |
| 缓存派生结果 | 避免重复扫描链接 | 以 `(sessionId, updated_at)` 为键的有界 LRU |
| 预览使用摘要 | 不搬运全文 | `digestEntry` 与 `digest` 标记 |

需要权衡的是 `synchronous = NORMAL`：它在 WAL 下提供良好的吞吐，但极端断电情况下可能丢失最后一个事务。对于本地会话记录，这是可接受的取舍；如果对“绝不丢最后一条”有更高要求，应在产品层评估是否改为 `FULL`。

## 排障指南

| 现象 | 可能原因 | 处理方式 |
| --- | --- | --- |
| 报 `SQLITE_BUSY` 或写入长时间等待 | 另一个进程占用同一数据库；长事务未结束；只读连接与写入连接竞争 | 确认没有两个应用实例打开同一文件；避免跨请求持有事务；`busy_timeout` 已设为 5 秒，超时后应关闭并重试，而不是无限重试 |
| 启动日志提示版本高于当前应用 | 新版本写过库后又降级运行 | 状态为 `newer` 时应用不会读写线程；应升级回新版本或先备份再处理，不要手动改 `user_version` |
| 迁移失败 | 迁移步骤中某条 SQL 出错；磁盘空间不足；文件被外部修改 | 迁移在单事务中执行，失败会保持旧版本；检查日志中的迁移版本号与错误，确认空间充足后重启；必要时从备份恢复 |
| 数据库损坏 | 磁盘故障、异常断电、外部工具改写 | 写入连接会把主文件与 `-wal`、`-shm` 成组改名为 `.corrupt-时间戳` 并重建空库；内容目录也会一并移开。保留这些文件以便人工恢复，不要直接删除 |
| JSON 写入后内容没有变化 | 写入被去抖合并；或返回了失败结果 | 检查 `StorageWriteOutcome`；如果是磁盘满，先释放空间再重试；去抖窗口内的多次写入只会落盘最后一次 |
| JSON 文件无法解析 | 外部修改、旧版本结构、磁盘损坏 | 原子写保证不会出现本进程写一半的文件；对损坏文件应保留原文件并从备份恢复，而不是让程序把它当空配置覆盖 |
| 写入报磁盘满 | 卷空间不足；`SQLITE_IOERR` 且剩余空间低于 64 MiB | 事务会回滚，写入未生效；释放空间后重试。不要通过删除数据库来“解决”空间问题 |
| worker 崩溃后线程打不开 | worker 异常退出；数据库处于 WAL 恢复阶段；文件损坏 | 重新启动 worker 即可；SQLite 会在打开时利用 WAL 恢复已提交事务；若仍失败会走损坏恢复流程，服务层会发送 `recovered` 并触发索引重建 |
| 搜索不到刚写入的内容 | 索引未打开；索引重建中 | 搜索索引打开失败只影响搜索，不影响线程；查看日志中的索引错误，必要时让写入方重启以重建索引 |
| 加载超长线程时内存升高 | 单页过大或一次性传输 | 使用 `loadEncoded` 的分片加载、`ImageMode = refs` 避免内联图片、开启 `digest` 只取摘要 |

**章节来源**
- [db.ts:594-620](file://src/agent-host/threads/db.ts#L594-L620)
- [db.ts:1198-1290](file://src/agent-host/threads/db.ts#L1198-L1290)
- [db.ts:1875-1935](file://src/agent-host/threads/db.ts#L1875-L1935)
- [service.ts:20-100](file://src/agent-host/threads/service.ts#L20-L100)
- [protocol.ts:28-60](file://src/agent-host/threads/protocol.ts#L28-L60)
- [sqlite.ts:1-21](file://src/agent-host/sqlite.ts#L1-L21)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [storage.ts](file://src/agent-host/storage.ts)

## 小结

线程库以“一个 SQLite 文件 + 一个线程 worker”解决了三个问题：同步 API 不阻塞宿主、超长会话可分页读取、损坏与磁盘满可被明确识别。它的可靠性来自几条互相配合的规则：`STRICT` / `WITHOUT ROWID` 保证结构稳定；`user_version` 与单事务迁移保证版本一致；WAL、`busy_timeout` 与 `transaction()` 保证并发与回滚语义；损坏文件成组移开、内容目录同步移开、`sweeps` 关闭，保证恢复过程不会扩大损失。

JSON 层则用版本化文件、加载时迁移、临时文件加改名的原子替换、去抖写入与 `StorageWriteOutcome`，把“设置类数据”的写入风险降到最低。两层共享 `isDiskFullError`，因此磁盘满在数据库和配置文件上都会表现为可提示、可重试的明确结果，而不是模糊的 I/O 失败。

对于 A 股相关的研究数据，所有文件都保存在本地工作区根目录或用户数据目录，不存在远端服务；研究摘要、交易预案、研究论点等内容仅供研究记录，**不构成投资建议**。