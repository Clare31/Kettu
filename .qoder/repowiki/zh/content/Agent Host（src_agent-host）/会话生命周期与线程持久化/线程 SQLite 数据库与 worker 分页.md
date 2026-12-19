# 线程 SQLite 数据库与 worker 分页

<cite>
**本文引用的文件**
- [worker.ts](file://src/agent-host/threads/worker.ts#L1-L13)
- [protocol.ts](file://src/agent-host/threads/protocol.ts#L1-L129)
- [db.ts](file://src/agent-host/threads/db.ts#L98-L124)
- [store.ts](file://src/agent-host/threads/store.ts#L1-L200)
- [service.ts](file://src/agent-host/threads/service.ts)
- [model.ts](file://src/agent-host/threads/model.ts)
- [digest.ts](file://src/agent-host/threads/digest.ts)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [origins.ts](file://src/agent-host/threads/origins.ts)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [sqlite.ts](file://src/agent-host/sqlite.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)
- [indexer.ts](file://src/agent-host/search/indexer.ts)
- [reads.ts](file://src/agent-host/search/reads.ts)
- [db.test.ts](file://src/agent-host/threads/db.test.ts)
- [runtime-db.test.ts](file://src/agent-host/threads/runtime-db.test.ts)
- [store.test.ts](file://src/agent-host/threads/store.test.ts)
- [digest.test.ts](file://src/agent-host/threads/digest.test.ts)
- [origins.test.ts](file://src/agent-host/threads/origins.test.ts)
</cite>

## 目录

1. [本章导读](#本章导读)
2. [初学者概览](#初学者概览)
3. [整体架构](#整体架构)
4. [数据库模式](#数据库模式)
5. [条目编码：KTGZ、媒体外置与读取还原](#条目编码ktgz媒体外置与读取还原)
6. [分页、窗口与摘要](#分页窗口与摘要)
7. [协议](#协议)
8. [传输与零拷贝](#传输与零拷贝)
9. [存储模型与消息来源](#存储模型与消息来源)
10. [运行时数据](#运行时数据)
11. [事务、错误与故障恢复](#事务错误与故障恢复)
12. [测试策略](#测试策略)
13. [常见问题](#常见问题)
14. [小结](#小结)

## 本章导读

线程数据库把每个会话的全部条目放进同一个 SQLite 文件，并按「页」读取。`node:sqlite` 是同步 API，因此数据库连接只存在于 agent-host 的 worker 线程中，宿主事件循环从不执行查询。理解这一点，就理解了本章大部分设计取舍。

本章按两层组织：

| 读者 | 建议阅读顺序 | 关注点 |
| --- | --- | --- |
| 初学者 | 初学者概览 → 整体架构 → 分页与摘要 → 常见问题 | 为什么放进 worker、一次翻页发生了什么、出错时用户看到什么 |
| 维护者 | 数据库模式 → 条目编码 → 协议 → 传输 → 事务与故障 → 测试 | 表结构与索引、KTGZ 编解码、请求/回复契约、零拷贝边界、恢复语义 |

## 初学者概览

### 三个角色

可以把线程数据库想成一间只能一个人进的档案室：

- **宿主线程（agent-host 主线程）**：像前台，负责接收读取与写入请求、维护 Promise、把结果交给上层。前台不会亲自冲进档案室翻箱倒柜。
- **worker 线程**：像专职档案员，独占 SQLite 文件，按到达顺序处理请求。所有同步查询都在这里发生。
- **SQLite 文件**：像档案室本身，保存线程、条目、大媒体字节、产物元数据与运行时数据。

```mermaid
flowchart LR
    Caller["调用方：会话读取与写入"] --> Store["ThreadStore：宿主侧 Promise 封装"]
    Store --> Writer["writer 槽位"]
    Store --> Reader["reader 槽位：只读连接"]
    Writer --> Service["service.ts：按到达顺序处理请求"]
    Service --> Db["ThreadDb"]
    Db --> File[("SQLite 文件：schema 17")]
    Service --> Index["搜索索引 Indexer 与 IndexReads"]
    Reader --> Db
```

**图表来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [store.ts:1-200](file://src/agent-host/threads/store.ts#L1-L200)
- [db.ts:1079-1252](file://src/agent-host/threads/db.ts#L1079-L1252)
- [service.ts](file://src/agent-host/threads/service.ts)

### 为什么必须放进 worker

`node:sqlite` 的 `DatabaseSync` 没有异步版本。一次大页读取、一次迁移、一次 WAL 检查点都会**同步阻塞**调用它的线程。如果放在宿主线程：

- 正在流式输出的会话会停顿；
- IPC、定时器、窗口消息全部排队；
- 用户会看到界面「卡住」，而不是「加载中」。

worker 线程有自己的事件循环。宿主只做两件事：`postMessage` 发请求，等待 `ThreadReply` 解析 Promise。即使数据库查询很慢，宿主仍然可以继续推送流式内容、处理其他会话。

### 一次翻页的五个动作

1. 调用方请求「某会话、某位置之前的一页」。
2. `ThreadStore` 给请求编号，把 `ThreadRequest` 发给 writer worker，并保存一个待兑现的 Promise。
3. worker 里的 `service.ts` 按到达顺序调用 `ThreadDb.page()`。
4. `ThreadDb` 先用主键索引找到该页起点所在「回合」的起点，再按主键区间读取条目；必要时解码 KTGZ、还原大媒体、在 worker 内做摘要裁剪。
5. worker 回传 `ThreadReply`；`ThreadStore` 按编号兑现 Promise，调用方拿到 `ThreadPage`。

### 术语表

| 术语 | 含义 |
| --- | --- |
| 线程 | 一个会话的完整条目序列，对应 `threads` 一行与若干 `entries` 行 |
| 条目 | 一条用户消息、助手回复、思考、工具调用、计划、回合结束标记等 |
| 回合 | 由「开启该回合的条目」的 `pos` 标识的一组连续条目，记录在 `entries.turn` |
| 页 | 至少回退 60 条、最多 500 条的一段条目，起点对齐到回合开头 |
| 窗口 | 最近若干回合的主体内容，加上更早「轻量条目」的 id 与位置清单 |
| 摘要 | 在 worker 内对超大输入/输出/差异做裁剪，避免把数 MB 原文搬到宿主 |
| blob | 会话内的大媒体字节，按 SHA-256 去重存放 |
| KTGZ | 超大工具条目的压缩存储前缀：`KTGZ:` + base64(gzip(JSON)) |

## 整体架构

### 宿主侧：ThreadStore

`store.ts` 是宿主侧唯一的数据库门面。它不碰 SQLite，只维护 worker 槽位与 Promise：

- `ThreadWorker` 抽象出 `postMessage`、`onMessage`、`onExit`、`terminate`，使测试可以用同线程的假 worker 替换真实线程。
- `nodeThreadWorker()` 把 Node 的 `Worker` 适配成上述接口，并把 `error` 事件保存下来，在 `exit` 时合并成一次失败通知。
- `ThreadStoreError` 同时携带英文 `english` 与本地化后的 `message`：英文给日志和代理，本地化文本给用户；它还携带 `code`、可选的 `data`（产物状态）以及可翻译的消息描述。
- 槽位分 `writer` 与 `reader`。每个槽位有一个 worker、一张「请求编号 → Promise」的待办表、一个 `ready` Promise 和一个「已退役」标记。
- 纯只读的域操作按白名单路由到 reader：产物 `list/get/versions/threads/hiddenIds/briefs`、运行时 `declaration/dataGet/dataList/dataQuery/dataCollections/consentOf/consents`、例程 `page/stats/active`、任务 `all`。
- 一分钟内停止超过 3 次的 worker 不再自动重启，避免崩溃循环拖垮宿主。

**章节来源**
- [store.ts:1-200](file://src/agent-host/threads/store.ts#L1-L200)

### worker 侧：service 与 ThreadDb

`worker.ts` 只有十几行：取 `parentPort` 与 `workerData`，调用 `startThreadService()`，把返回的闭包挂到 `message` 事件上。回复若带 transfer 列表，就用 `postMessage(reply, transfer)` 零拷贝发送；否则普通发送。

`service.ts` 是「可在测试线程中直接运行」的处理器：

- `startThreadService(workerData, reply)` 返回一个按**到达顺序**处理请求的闭包，因此同一 worker 内不存在并发查询。
- 它负责发送 `ready`（带 `ThreadDbStatus`）、`log`、`error` 回复。
- 它区分 writer 与 reader 模式；reader 只读页、大纲与字节，不建库、不迁移。
- 它持有搜索索引 `Indexer` / `IndexReads`，用 `threadMarks()` 与 `messagesIn()` 让索引跟上线程变化。
- 它记录 `recoveries` 计数，供上层知道「这次运行中数据库被移走过几次」。

`ThreadDb` 是真正的数据库所有者：

- `status` 记录打开结果；`recoveries` 记录恢复次数；`reader` 标记只读连接。
- 所有公开方法都经过 `guard()` 或 `must()`：数据库未打开时，读返回回退值，写抛出 `unavailable`。
- `attempt()` 把底层异常翻译成 `ThreadDbError` 的 `code`，再由 service 翻译成 `ThreadReply.error`，最后在宿主侧变成 `ThreadStoreError`。

```mermaid
classDiagram
    class ThreadWorker {
        +postMessage(request)
        +onMessage(listener)
        +onExit(listener)
        +terminate()
    }
    class ThreadWorkerFactory {
        <<interface>>
        +create(data) ThreadWorker
    }
    class ThreadStoreError {
        +string english
        +string code
        +ArtifactState data
    }
    class ThreadDbError {
        +string code
        +ArtifactState data
        +HostMessage text
    }
    class ThreadDb {
        +ThreadDbStatus status
        +number recoveries
        +open(file, log, now, contentDir)
        +openReader(file, log)
        +page(sessionId, before, reach, images, digest)
        +tail(sessionId, from, images, digest)
        +entry(sessionId, entryId, images)
        +load(sessionId)
        +loadEncoded(sessionId, chunkTargetBytes)
        +windowEncoded(sessionId, linkless, chunkTargetBytes)
        +write(sessionId, change)
        +remove(sessionIds)
        +blob(sessionId, hash)
        +mentions(sessionId, text)
        +close(checkpoint)
    }
    class ThreadService {
        +startThreadService(data, reply) handle
    }
    ThreadWorkerFactory --> ThreadWorker : "创建"
    ThreadDb --> ThreadDbError : "抛出"
    ThreadService --> ThreadDb : "独占调用"
    ThreadStoreError --> ThreadWorker : "由回复翻译"
```

**图表来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [store.ts:1-120](file://src/agent-host/threads/store.ts#L1-L120)
- [db.ts:1079-1252](file://src/agent-host/threads/db.ts#L1079-L1252)
- [service.ts](file://src/agent-host/threads/service.ts)

**章节来源**
- [worker.ts:1-13](file://src/agent-host/threads/worker.ts#L1-L13)
- [store.ts:1-200](file://src/agent-host/threads/store.ts#L1-L200)
- [db.ts:1079-1252](file://src/agent-host/threads/db.ts#L1079-L1252)
- [service.ts](file://src/agent-host/threads/service.ts)

## 数据库模式

### 打开、版本与迁移

`ThreadDb.open()` 先递归创建父目录，再打开文件。打开结果有五种状态：

| 状态 | 含义 | 数据库是否可用 |
| --- | --- | --- |
| `ok` | 文件存在且版本正好是当前版本 | 是 |
| `created` | 新建了空库并写入完整 schema | 是 |
| `recovered` | 文件损坏，旧文件被移走，新建空库 | 是（空库） |
| `newer` | 文件版本高于本应用理解的版本 | 否，本次运行不读不写 |
| `unavailable` | 没有打开，或 store 已关闭 | 否 |

打开流程：

1. 读取 `PRAGMA user_version`。
2. 若版本大于 `SCHEMA_VERSION`（17），关闭连接，`status = 'newer'`，记录警告，后续读操作走回退值，写操作报 `unavailable`。
3. 若版本为 0，先设置 `auto_vacuum = INCREMENTAL` 与 WAL，再在一个事务里执行完整 schema 并把 `user_version` 设为 17，`status = 'created'`。
4. 若版本在 1 到 16 之间，按顺序拼接缺失迁移，在一个事务里执行到 17。
5. 设置 `journal_mode = WAL`、`synchronous = NORMAL`、`foreign_keys = ON`、`busy_timeout = 5000`、负值 `cache_size`（约 32 MiB 缓存）与内存临时表；`mmap_size` 为 256 MiB，平台不支持时静默忽略。
6. 预编译全部语句。

`openReader()` 是另一条路径：它要求文件版本**正好**是 17，设置 `query_only = ON` 与 `busy_timeout`，不创建、不迁移、不移走文件。版本不符时直接失败，由 store 重新询问 writer。这保证 reader 永远不会在背后改动数据库。

```mermaid
flowchart TD
    Start["ThreadDb.open(file)"] --> Open{"打开并读取 user_version"}
    Open -->|"CORRUPT 或 NOTADB"| Recover["移走 .db 与 -wal/-shm<br/>必要时移走内容目录<br/>status=recovered"]
    Recover --> Reconnect["重新 connect"]
    Open -->|"版本 大于 17"| Newer["status=newer<br/>本次不读写"]
    Open -->|"版本 等于 0"| Create["建 schema 17<br/>写入 user_version<br/>status=created"]
    Open -->|"版本 1 到 16"| Migrate["逐版本迁移到 17"]
    Open -->|"版本 等于 17"| Ok["status=ok"]
    Create --> Pragmas["WAL、NORMAL、foreign_keys、busy_timeout、mmap"]
    Migrate --> Pragmas
    Ok --> Pragmas
    Reconnect --> Pragmas
    Pragmas --> Ready["预编译语句，数据库可用"]
```

**图表来源**
- [db.ts:1151-1236](file://src/agent-host/threads/db.ts#L1151-L1236)
- [db.ts:477-506](file://src/agent-host/threads/db.ts#L477-L506)

### 迁移历史

| 版本 | 内容 |
| --- | --- |
| 1 | 初始的 `threads`、`entries`、`blobs` |
| 2 | 产物 `artifacts` 与 `artifact_versions` |
| 3 | 例程运行 `routine_runs` |
| 4 | 大纲标题 `outline_titles` |
| 5 | 多文件产物 `artifact_files`，旧版本的单一文件迁为 `index.html` |
| 6 | 产物评论 `artifact_threads`、`artifact_comments` |
| 7 | 运行时数据表 `artifact_runtime`、`artifact_data`、`artifact_data_totals`、`artifact_consents` |
| 8 | 产物类型 `artifact_types` |
| 9 | 工作流任务 `workflow_tasks` |
| 10 | 消息来源 `origins`，并从既有用户消息回填 |
| 11 | 编辑暂存区 `set_aside` |
| 12 | 产物已读位置 `artifacts.seen`，既有产物视为已读 |
| 13 | 把缓存 token 从输入 token 中拆出，修正重复计数 |
| 14 | 产物归属账号 `artifacts.owner_account_id` |
| 15 | 评论级发送标记 `artifact_comments.sent_at/sent_to` |
| 16 | 内部自动修复监视表 `autofix_watches` |
| 17 | 清理已停用的 computer 类条目及其暂存项 |

**章节来源**
- [db.ts:126-475](file://src/agent-host/threads/db.ts#L126-L475)
- [db.ts:477-506](file://src/agent-host/threads/db.ts#L477-L506)

### 表清单

| 表 | 主键 | 关键列 | 关系与说明 |
| --- | --- | --- | --- |
| `threads` | `session_id` | `agent_id`、`acp_session_id`、`session_json`、`next_pos`、`updated_at` | 每会话一行；`session_json` 是存储视图；`next_pos` 是下一个可用位置 |
| `entries` | `session_id, pos` | `turn`、`entry_id`、`kind`、`json` | 外键指向 `threads`，`ON DELETE CASCADE`；分页的主战场 |
| `blobs` | `session_id, hash` | `mime`、`data` | 大媒体字节；`hash` 为 SHA-256；随线程级联删除 |
| `set_aside` | `session_id, pos` | `entry_id`、`json` | 编辑从消息处摘下的条目，等待「放回」或下一次发送丢弃 |
| `outline_titles` | `session_id, pos` | `title` | 大纲标题，按用户消息位置保存；级联删除 |
| `artifacts` | `id` | `project`、`title`、`head`、`session_id`、`created_at`、`updated_at`、`deleted_at`、`seen`、`owner_account_id` | 不引用 `threads`，删除会话不删除产物 |
| `artifact_versions` | `artifact_id, n` | `size`、`pages`、`author`、`note`、`created_at` | 外键指向 `artifacts`，级联删除 |
| `artifact_files` | `artifact_id, n, path` | `hash`、`size` | 外键指向对应版本；`hash` 索引用于内容回收 |
| `artifact_types` | `artifact_id, n` | `type`、`format` | 类型化产物的版本类型；无行表示普通产物 |
| `artifact_threads` | `artifact_id, id` | `anchor`、`created_at`、`resolved_at`、`sent_at`、`sent_to` | 产物评论线程；随产物级联删除 |
| `artifact_comments` | `artifact_id, thread_id, n` | `person`、`session_id`、`body`、`created_at`、`sent_at`、`sent_to` | 外键指向评论线程，级联删除 |
| `artifact_runtime` | 由运行时模块定义 | 运行时声明与状态 | 见「运行时数据」 |
| `artifact_data` | 由运行时模块定义 | 运行时数据记录 | 见「运行时数据」 |
| `artifact_data_totals` | 由运行时模块定义 | 聚合合计 | 见「运行时数据」 |
| `artifact_consents` | 由运行时模块定义 | 授权记录 | 见「运行时数据」 |
| `routine_runs` | `routine_id, seq` | `run_id`、`session_id`、`status`、`json` | 不引用 `threads`；`run_id` 唯一 |
| `workflow_tasks` | `task_id` | `project_path`、`status`、`updated_at`、`json` | 工作流任务记录；不引用 `threads` |
| `origins` | `session_id, seq` | `text`、`json` | 消息来源；不引用 `threads`，整线程重写后仍保留 |

```mermaid
erDiagram
    THREADS {
        text session_id PK
        text agent_id
        text acp_session_id
        text session_json
        integer next_pos
        integer updated_at
    }
    ENTRIES {
        text session_id PK
        integer pos PK
        integer turn
        text entry_id
        text kind
        text json
    }
    BLOBS {
        text session_id PK
        text hash PK
        text mime
        blob data
    }
    SET_ASIDE {
        text session_id PK
        integer pos PK
        text entry_id
        text json
    }
    OUTLINE_TITLES {
        text session_id PK
        integer pos PK
        text title
    }
    ARTIFACTS {
        text id PK
        text project
        text title
        integer head
        text session_id
        integer seen
        text owner_account_id
    }
    ARTIFACT_VERSIONS {
        text artifact_id PK
        integer n PK
        integer size
        integer pages
        text author
    }
    ARTIFACT_FILES {
        text artifact_id PK
        integer n PK
        text path PK
        text hash
        integer size
    }
    ARTIFACT_TYPES {
        text artifact_id PK
        integer n PK
        text type
        integer format
    }
    ARTIFACT_THREADS {
        text artifact_id PK
        text id PK
        text anchor
        integer resolved_at
    }
    ARTIFACT_COMMENTS {
        text artifact_id PK
        text thread_id PK
        integer n PK
        text person
        text body
    }
    ROUTINE_RUNS {
        text routine_id PK
        integer seq PK
        text run_id
        text session_id
        text status
        text json
    }
    WORKFLOW_TASKS {
        text task_id PK
        text project_path
        text status
        integer updated_at
        text json
    }
    ORIGINS {
        text session_id PK
        integer seq PK
        text text
        text json
    }
    THREADS ||--o{ ENTRIES : 拥有
    THREADS ||--o{ BLOBS : 拥有
    THREADS ||--o{ SET_ASIDE : 拥有
    THREADS ||--o{ OUTLINE_TITLES : 拥有
    ARTIFACTS ||--o{ ARTIFACT_VERSIONS : 拥有
    ARTIFACT_VERSIONS ||--o{ ARTIFACT_FILES : 包含
    ARTIFACT_VERSIONS ||--o{ ARTIFACT_TYPES : 标注
    ARTIFACTS ||--o{ ARTIFACT_THREADS : 承载
    ARTIFACT_THREADS ||--o{ ARTIFACT_COMMENTS : 包含
```

**图表来源**
- [db.ts:126-318](file://src/agent-host/threads/db.ts#L126-L318)
- [db.ts:319-475](file://src/agent-host/threads/db.ts#L319-L475)
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)

### STRICT 与 WITHOUT ROWID 的取舍

`STRICT` 让每列只接受声明的类型，绑定错误类型会直接失败，而不是被 SQLite 悄悄转换。这对「JSON 文本」「整数位置」「媒体字节」三类数据尤其重要：位置必须是整数，媒体必须是 BLOB，文本不能被当成数字。

`WITHOUT ROWID` 用在那些**主键就是访问路径**的表上：

- `entries` 的主键是 `(session_id, pos)`，分页正好按这个顺序做区间扫描，省掉「二级索引 → rowid → 表」的间接跳转。
- `blobs` 按 `(session_id, hash)` 点查，`set_aside`、`outline_titles`、`artifact_versions`、`artifact_files`、`artifact_types`、`routine_runs`、`workflow_tasks`、`origins` 同理。
- 代价是二级索引必须把完整主键作为行定位符：`entries_by_id` 与 `entries_by_kind` 都会重复携带 `(session_id, pos)`。因为分页是绝对主路径，这个代价可以接受。

`threads` 与 `artifacts` 是单列主键、行数相对少、列较多，使用普通 rowid 表加 `STRICT`，避免把整行塞进主键 B 树。

**章节来源**
- [db.ts:126-318](file://src/agent-host/threads/db.ts#L126-L318)

### turn、pos 与主键区间

`pos` 是会话内单调递增的位置。新增条目时，`next_pos` 取「已有最大值」与「本条位置 + 1」的较大者。

`turn` 不是回合编号，而是**开启该回合的条目的位置**。写入新条目时由 `turnOf()` 计算：

- 如果该条目本身开启回合（例如用户消息、接管标记），`turn = pos`；
- 否则继承前一条的 `turn`。

这样带来两个直接好处：

1. 一页只要从某个回合的起点开始，后续条目全部满足 `pos >= turn`，可以用一个主键区间读完整个回合，不需要额外的回合表或 `GROUP BY`。
2. 「最近 60 条中最早的那个 `turn`」就是该页应回退到的回合起点；再叠加 500 条硬下限，既能尽量保持回合完整，又能防止单个超大回合撑爆内存。

**章节来源**
- [db.ts:126-156](file://src/agent-host/threads/db.ts#L126-L156)
- [db.ts:2091-2164](file://src/agent-host/threads/db.ts#L2091-L2164)

### 索引、级联与保留策略

| 索引 | 列 | 用途 |
| --- | --- | --- |
| `entries_by_id` | `session_id, entry_id` | 按条目 id 定位、写入时校验位置冲突 |
| `entries_by_kind` | `session_id, kind, pos` | 按类型读取、回合结束费用、来源回填、提及检查 |
| `artifacts_by_project` | `project, updated_at` | 产物列表 |
| `artifacts_by_owner` | `owner_account_id` | 账号可见性过滤 |
| `artifact_files_by_hash` | `hash` | 内容回收与引用检查 |
| `routine_runs_by_id` | `run_id` | 运行记录去重 |
| `idx_autofix_project`、`idx_autofix_phase` | 对应列 | 内部自动修复监视 |

级联与保留：

- 删除 `threads` 行会级联删除 `entries`、`blobs`、`set_aside`、`outline_titles`。
- `origins` 没有外键，因此整线程重写不会丢来源；`remove()` 会显式删除它。
- `artifacts`、`routine_runs`、`workflow_tasks` 不引用线程，删除会话后仍保留。
- 删除产物会级联删除它的版本、文件、类型、评论线程与评论。
- 整线程重写（`replace`）会先删除 `threads` 行，再重新插入；被条目命名的 blob 和用户消息位置的标题会在删除前手动保留。
- `foreign_keys = ON` 是级联生效的前提，连接建立时必须设置。

**章节来源**
- [db.ts:126-318](file://src/agent-host/threads/db.ts#L126-L318)
- [db.ts:1065-1252](file://src/agent-host/threads/db.ts#L1065-L1252)
- [db.ts:2091-2207](file://src/agent-host/threads/db.ts#L2091-L2207)

### 示例 SQL 语义

写入一条新条目时，语义如下（`:turn` 由 `turnOf()` 在 JS 侧算好）：

```sql
INSERT INTO entries (session_id, pos, turn, entry_id, kind, json)
VALUES (:session_id, :pos, :turn, :entry_id, :kind, :json);
```

分页读取分三步，语义如下：

```sql
-- 1. 最近 60 条覆盖到的各回合中，最早的回合起点
SELECT MIN(turn) FROM (
  SELECT turn FROM entries
  WHERE session_id = :session_id AND pos < :before
  ORDER BY pos DESC
  LIMIT 60
);

-- 2. 最多回退 500 条的硬下限
SELECT pos FROM entries
WHERE session_id = :session_id AND pos < :before
ORDER BY pos DESC
LIMIT 1 OFFSET 499;

-- 3. 按主键区间读取整页
SELECT pos, json FROM entries
WHERE session_id = :session_id
  AND pos >= :from
  AND pos < :before
ORDER BY pos;
```

`before` 为空时用「大于所有位置」的哨兵值，表示最新一页。第 1 步保证页从回合开头开始；第 2 步保证不会因为一个超大回合读出超过 500 条；第 3 步是纯主键区间扫描。

**章节来源**
- [db.ts:702-760](file://src/agent-host/threads/db.ts#L702-L760)
- [db.ts:1388-1462](file://src/agent-host/threads/db.ts#L1388-L1462)
- [db.ts:2091-2164](file://src/agent-host/threads/db.ts#L2091-L2164)

## 条目编码：KTGZ、媒体外置与读取还原

### KTGZ 压缩

超大工具输出是线程文件膨胀的主要来源。写盘前，`encodeStoredEntryJson()` 按以下规则决定是否压缩：

1. 只有 `kind === 'tool'` 的条目参与；
2. JSON 长度必须达到 `COMPRESS_TOOL_MIN_CHARS = 16 KiB`；
3. JSON 中不能包含 `"blob"` 引用；
4. 用 gzip 级别 3 压缩后再 base64；
5. 只有编码后长度**小于原文的 85%** 才采用，否则保留明文。

```mermaid
flowchart TD
    A["storedJson 生成明文 JSON"] --> B{"kind 是 tool"}
    B -->|"否"| Plain["原样写入 TEXT 列"]
    B -->|"是"| C{"长度达到 16 KiB"}
    C -->|"否"| Plain
    C -->|"是"| D{"包含 blob 引用"}
    D -->|"是"| Plain
    D -->|"否"| E["gzip 级别 3 后 base64<br/>加前缀 KTGZ:"]
    E --> F{"编码后小于原文 85%"}
    F -->|"是"| Compressed["写入 KTGZ 文本"]
    F -->|"否"| Plain
```

示例：一条 20,000 字符的工具 JSON，gzip 后约 3,000 字节，base64 后约 4,000 字符，加上前缀约 4,007 字符，小于 17,000 字符（85%），因此采用 KTGZ。若 gzip 后仍有 17,000 字节，base64 会膨胀到约 22,700 字符，超过阈值，则保留明文，避免「压缩后更大」。

解码由 `decodeStoredEntryJson()` 完成：

- 不是字符串 → `null`；
- 不以 `KTGZ:` 开头 → 原样返回；
- 否则 base64 解码后 gunzip，再按 UTF-8 转字符串；
- 任何一步失败都返回 `null`，不抛异常。

调用方把 `null` 视为「该条不可解析」：单条读取返回空，分页返回空，整线程编码返回空，并记录日志。这样一条损坏的压缩行不会让 worker 崩溃。

维护提示：KTGZ 行对 SQLite 的 `json_extract` 等 JSON 函数是不透明的。任何需要条目内容的 SQL 路径（提及检查、来源回填、搜索抽取）只能看到明文行；需要内容时应先在 JS 侧解码。压缩只用于工具条目，用户与助手消息保持明文，正是为了让这些路径继续可用。

**章节来源**
- [db.ts:98-124](file://src/agent-host/threads/db.ts#L98-L124)
- [db.ts:2067-2089](file://src/agent-host/threads/db.ts#L2067-L2089)

### 媒体外置与 ImageMode

大媒体不放进 `entries.json`，而是移到 `blobs`：

- 参与外置的类型是 `image`、`audio`、`video`。
- 判断依据是引用上的 base64 `data` 字符串长度是否超过 `INLINE_MEDIA_LIMIT = 32 KiB`。注意这是 base64 字符长度，实际字节数约为其四分之三。
- 超过阈值时，对解码后的字节做 SHA-256，按 `(session_id, hash)` 插入 `blobs`，引用改为携带 `blob` 哈希并删除 `data`。
- 同一会话内相同字节自然去重；插入使用 `INSERT OR IGNORE`。

读取时由 `ImageMode` 决定：

| 模式 | 图片 | 音频/视频 |
| --- | --- | --- |
| `refs` | 只保留 `{kind, mimeType, blob}`，并检查 blob 是否存在；缺失时降级为 `unsupported` 并告警 | 仍取回字节并内联为 base64 |
| `inline` | 取回 blob，写入 base64 `data`，删除 `blob` 字段 | 同左 |

这样，列表与分页默认用 `refs`，避免把大图搬进宿主；需要直接渲染字节的客户端才用 `inline`。

**章节来源**
- [db.ts:496-514](file://src/agent-host/threads/db.ts#L496-L514)
- [db.ts:1332-1386](file://src/agent-host/threads/db.ts#L1332-L1386)
- [db.ts:2067-2089](file://src/agent-host/threads/db.ts#L2067-L2089)
- [model.ts](file://src/agent-host/threads/model.ts)

### 读取还原

`entryOf()` 是读取单条的核心：

1. 解码 KTGZ；
2. JSON 解析；
3. 遍历所有携带 `blob` 的引用，按 `ImageMode` 还原或降级；
4. 校验条目结构；
5. 清理历史 Bot 上下文前缀。

任何一步失败都返回 `null`，由上层决定是「这一页读不出来」还是「这一条跳过」。整线程读取时，主条目不可解析会让整次读取失败；暂存区条目不可解析则只跳过该条，保证线程仍能打开。

**章节来源**
- [db.ts:1332-1386](file://src/agent-host/threads/db.ts#L1332-L1386)
- [db.ts:1847-1874](file://src/agent-host/threads/db.ts#L1847-L1874)

## 分页、窗口与摘要

### page 的取页算法

`page(sessionId, before, reach, images, digest)` 的行为：

1. `bound = before ?? 哨兵`。
2. 如果调用方给了 `reach` 且 `reach < bound`，先找 `reach` 所在回合的 `turn`，页起点取 `min(turn, reach)`，并且**不施加 500 条上限**。这用于「从某个已知位置向前补一页」。
3. 否则，查最近 60 条的 `MIN(turn)` 作为起点。
4. 若没有任何条目，返回空页：`from` 为 `before` 或 `next_pos`，`older` 为空。
5. 查「向前第 500 条」的位置作为硬下限；`from = max(回合起点, 硬下限)`。
6. 按 `[from, bound)` 主键区间读取，逐条解码。
7. `older`：若 `from` 之前还有条目，则为 `from`，否则为空。
8. `plan`：若 `from` 之前存在最近的计划条目，则一并返回，供界面继续展示计划卡片。
9. 若 `digest` 为真，在 worker 内对每条做摘要，并在结果上标记 `digested: true`。

```mermaid
flowchart TD
    P["page(sessionId, before, reach)"] --> B["bound = before 或哨兵"]
    B --> R{"给了 reach 且 reach 小于 bound"}
    R -->|"是"| T["找 reach 所在回合<br/>start = min(turn, reach)"]
    R -->|"否"| S["最近 60 条的 MIN(turn) 作为 start"]
    S --> E{"存在 start"}
    E -->|"否"| Empty["空页：from 取 before 或 next_pos<br/>older 为空"]
    E -->|"是"| F["第 500 条向前的 pos 作为下限<br/>from = max(start, 下限)"]
    T --> Q
    F --> Q["按主键区间读取 pos 与 json"]
    Q --> D["KTGZ 解码、blob 还原、可选摘要"]
    D --> O["older 与 plan 一起返回"]
```

**图表来源**
- [db.ts:1388-1462](file://src/agent-host/threads/db.ts#L1388-L1462)

### ThreadPage、ThreadHead 与 ThreadWrite

| 类型 | 主要字段 | 说明 |
| --- | --- | --- |
| `ThreadHead` | `agentId`、`acpSessionId` | 线程属于哪个代理、对应哪个代理会话 |
| `ThreadPage` | `head`、`session`、`entries`、`from`、`older`、`plan`、`digested` | 一页的完整结果；`older` 是继续向前翻的游标 |
| `ThreadWrite` | `head`、`session`、`entries`、`blobs`、`cut`、`replace`、`setAside` | 一次写入的完整意图；`replace` 表示整线程重写 |
| `PositionedEntry` | `pos`、`entry` | 带位置的条目 |
| `StoredThread` | `head`、`session`、`entries`、`setAside`、可选窗口信息 | 整线程读取结果 |
| `StoredSession` | 见「存储模型」 | 会话的存储视图 |

`ThreadWrite.session` 可以省略：省略时沿用已存的 `session_json`；若线程不存在则使用 `EMPTY_SESSION`。`cut` 表示删除该位置及之后的条目；`setAside` 表示重写暂存区；`replace` 表示先删整行再重写。

**章节来源**
- [db.ts:1290-1462](file://src/agent-host/threads/db.ts#L1290-L1462)
- [db.ts:2091-2164](file://src/agent-host/threads/db.ts#L2091-L2164)
- [model.ts](file://src/agent-host/threads/model.ts)

### tail 与 window

- `tail(sessionId, from, images, digest)`：从 `from` 到末尾读一整段，用于「渲染器已经持有前文，只补最新内容」。
- `window(sessionId, linkless)`：只为最近一段建立窗口。`windowStart()` 从最新往前扫，累计到至少 `PAGE_LIMIT` 条且至少 `WINDOW_TURNS` 个回合时，取这些回合中最早的 `turn` 作为窗口起点；线程不够长则返回 0，表示整线程。
- 窗口之前只读取「轻量条目」（非 `agent`、`thought`、`tool`），其余条目不读正文，只把它们的 `entry_id` 与 `pos` 放进 `left` 清单。这样宿主仍知道更早有哪些条目，需要时再按 id 单取。
- 若线程可能含有旧版产物链接，除非调用方声明 `linkless`，否则退化为整线程读取，避免窗口切分漏掉链接。

**章节来源**
- [db.ts:504-531](file://src/agent-host/threads/db.ts#L504-L531)
- [db.ts:1455-1493](file://src/agent-host/threads/db.ts#L1455-L1493)
- [db.ts:1875-1934](file://src/agent-host/threads/db.ts#L1875-L1934)

### 摘要

摘要在 worker 内完成，目的是避免把数 MB 的原始工具输出跨线程结构化复制，也避免宿主主线程做昂贵的差异比较。

| 常量 | 值 | 作用 |
| --- | --- | --- |
| `DIGEST_INPUT_BYTES` | 2 KiB | 保留的工具输入头部 |
| `DIGEST_OUTPUT_BYTES` | 1 KiB | 保留的工具输出头部 |
| `DIGEST_DIFF_BYTES` | 8 KiB | 保留的差异文本头部 |
| `DIFF_WORK` | 2,000,000 | 差异比较的工作量上限，超过则不再做精细 diff |

规则：

- 内联卡片不摘要：权限、计划、问题、引导、工作流这五类卡片保持完整，因为它们本身就是交互所需的结构化内容。
- 摘要只作用于大文本，不改变条目类型与其它字段。
- `markPageDigested` / `isPageDigested` 用 `WeakSet` 按页对象身份做幂等标记：同一页即使被多次处理，也只摘要一次。
- 带摘要的结果会标记 `digested: true`，渲染器据此知道内容已裁剪，不再自行做差异计算。

**章节来源**
- [digest.ts](file://src/agent-host/threads/digest.ts)
- [db.ts:1388-1428](file://src/agent-host/threads/db.ts#L1388-L1428)
- [digest.test.ts](file://src/agent-host/threads/digest.test.ts)

## 协议

### 启动数据与数据库状态

worker 启动时接收 `ThreadWorkerData`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `file` | 字符串 | SQLite 文件路径 |
| `contentDir` | 字符串或空 | 产物 HTML 等内容目录；为空时不能写产物 |
| `reader` | 布尔，可选 | 只读模式；不建库、不迁移 |

`ThreadDbStatus` 的五个值见「数据库模式」小节。`ready` 回复携带它，宿主据此决定是否降级。

### 错误码

| 错误码 | 含义 | 写入是否发生 |
| --- | --- | --- |
| `corrupt` | 文件损坏，已被替换为空库；所有线程丢失 | 旧库被移走，新库为空 |
| `conflict` | 写入与已存内容不符，什么也没改；产物则是不在调用假设的状态 | 未发生 |
| `unavailable` | 数据库未打开，或 store 已关闭 | 未发生 |
| `not_found` | 找不到产物或版本 | 未发生 |
| `deleted` | 产物在「最近删除」中 | 未发生 |
| `invalid` | 产物数据写入不适用 | 未发生 |
| `too_large` | 产物数据放不下 | 未发生 |
| `full` | 磁盘没有空间，写入未发生 | 未发生 |

`conflict` 对产物会额外携带 `ArtifactState`（版本号与是否已删除），让宿主刷新后重试；对线程则意味着应整线程重写。

### 请求操作全集

| 类别 | 操作 | 关键参数 | 作用 |
| --- | --- | --- | --- |
| 分页读取 | `page` | `sessionId`、`before`、`from`、`images`、`digest` | 读取一页 |
| 分页读取 | `tail` | `sessionId`、`from`、`images`、`digest` | 读取到末尾 |
| 分页读取 | `entry` | `sessionId`、`entryId`、`images` | 按 id 取单条 |
| 分页读取 | `head` | `sessionId` | 只取线程头 |
| 分页读取 | `latestTurnReply` | `sessionId` | 最近一回合的回复 |
| 分页读取 | `titleEntries` | `sessionId` | 生成标题所需的条目 |
| 分页读取 | `byKind` | `sessionId`、`kind` | 按类型读取 |
| 分页读取 | `history` | `sessionId`、`before`、`limit`、`cutAt` | 编辑历史 |
| 整体读取 | `load` | `sessionId` | 整线程（可能分片） |
| 整体读取 | `window` | `sessionId`、`linkless` | 最近窗口 |
| 写入 | `write` | `sessionId`、`change` | 写入新/改条目、blob、cut、replace、暂存区 |
| 写入 | `remove` | `sessionIds` | 删除线程并回收空间 |
| 写入 | `setOutlineTitles` | `sessionId`、`titles` | 写入大纲标题 |
| 写入 | `putOrigin` | `sessionId`、`origin` | 追加消息来源 |
| 媒体 | `blob` | `sessionId`、`hash` | 取媒体字节 |
| 检索 | `mentions` | `sessionId`、`text` | 线程是否提及某路径 |
| 大纲 | `outline` | `sessionId` | 用户消息大纲 |
| 用量 | `usages` | `sessionIds` | 批量读取用量与费用 |
| 搜索 | `search` | `words` | 全局搜索 |
| 搜索 | `find` | `sessionId`、`words`、`limit` | 会话内查找 |
| 搜索 | `snippets` | `words`、`picks` | 取搜索片段 |
| 产出 | `outputs` | `sessionId`、`accountId` | 会话卡片与产物引用 |
| 来源 | `origins` | `sessionId` | 读取消息来源 |
| 产物 | `artifact` | `call` | 产物域调用 |
| 运行时 | `runtime` | `call` | 运行时数据调用 |
| 例程 | `routine` | `call` | 例程调用 |
| 任务 | `task` | `call` | 工作流任务调用 |
| 生命周期 | `close` | 无 | 收尾并停止 |

### 回复与大线程分片

`ThreadReply` 有五种：

- `ready`：携带数据库状态；
- `recovered`：数据库损坏后已新建，reader 需要重新打开；
- `log`：级别与消息；
- `result`：请求编号、结果值，可选 `encoding: 'thread-load'`；
- `error`：请求编号、英文消息、错误码、可选的产物状态与本地化消息。

整线程读取有两种载荷：

1. **小线程**：直接返回解析好的 `StoredThread`，不占 transfer。
2. **大线程**：返回 `EncodedThreadLoad`，其中 `entryChunks` 是若干独立的 UTF-8 字节缓冲，每片本身都是一个合法 JSON 数组 `[PositionedEntry, ...]`；`entryCount` 是条目总数；`setAside` 是暂存区；`window` 可选，记录窗口起点与更早条目清单。

分片目标约 2 MiB。这样 worker 侧不需要同时持有「行数组 + 解码数组 + 拼接字符串」，宿主侧也能逐片解析、逐片释放，避免 V8 因单个巨型字符串内存溢出。

**章节来源**
- [protocol.ts:1-129](file://src/agent-host/threads/protocol.ts#L1-L129)
- [db.ts:1875-2025](file://src/agent-host/threads/db.ts#L1875-L2025)

### 请求与回复示例

翻页请求：

```json
{
  "id": 7,
  "op": "page",
  "sessionId": "session-123",
  "before": null,
  "from": null,
  "images": "refs",
  "digest": true
}
```

对应的普通回复：

```json
{
  "type": "result",
  "id": 7,
  "value": {
    "head": { "agentId": "claude", "acpSessionId": "acp-1" },
    "session": { "...": "存储视图" },
    "entries": ["..."],
    "from": 1200,
    "older": 1200,
    "plan": null,
    "digested": true
  }
}
```

大线程读取的回复形状：

```json
{
  "type": "result",
  "id": 8,
  "encoding": "thread-load",
  "value": {
    "sessionId": "session-123",
    "head": { "agentId": "claude", "acpSessionId": "acp-1" },
    "session": { "...": "存储视图" },
    "entryChunks": ["若干 Uint8Array"],
    "entryCount": 4200,
    "setAside": []
  }
}
```

`entryChunks` 中的缓冲区会作为 transfer 列表发送，接上就是零拷贝交接。

## 传输与零拷贝

### 阈值

`TRANSFER_THRESHOLD_BYTES = 16 KiB`。整线程编码时：

- 总条目字节小于 16 KiB 且只有一片：直接解析成对象返回；
- 否则返回原始分片，由 worker 以 transfer 发送。

### 可转移缓冲区的判定

`detachableBuffer` 通过三项检查确认「这个视图独占其底层 `ArrayBuffer`」：底层确实是 `ArrayBuffer`、视图完整覆盖该缓冲区、且该缓冲区可以安全独占。任何一项不满足，就退回显式拷贝。

`prepareTransferable` 的关键职责是处理 Node 的 **Buffer slab**：小 Buffer 常来自共享内存池，多个 Buffer 视图共享同一个 `ArrayBuffer`。若直接把其中一个放进 transfer 列表，结构化克隆后的 detach 会让底层缓冲区失效，其他视图变成零长度或访问报错。因此对共享 slab 必须显式复制到独立缓冲区，再转移副本。

worker 侧 `sealUtf8Chunk()` 会把分片的所有字节复制进一个新的 `Uint8Array`，天然拥有独占的 `ArrayBuffer`，因此可以安全转移。

### 宿主侧解析

`decodeThreadLoad()` 在宿主侧逐片处理：

- 每解析完一片，就把该槽位置为空缓冲区，尽早释放；
- 片与片之间通过 `setImmediate` 让出事件循环，长线程不会一次性占满宿主；
- 逐条校验 `pos` 与条目结构，清理历史 Bot 上下文；
- 条目总数必须与 `entryCount` 一致，否则视为解析失败。

**章节来源**
- [transfer.ts](file://src/agent-host/threads/transfer.ts)
- [db.ts:1935-2025](file://src/agent-host/threads/db.ts#L1935-L2025)
- [store.ts:100-180](file://src/agent-host/threads/store.ts#L100-L180)

## 存储模型与消息来源

### StoredSession

`threads.session_json` 保存会话的存储视图。主要字段：

| 字段 | 作用 |
| --- | --- |
| `title` | 会话标题与大纲显示 |
| `config` | 代理配置快照 |
| `commands` | 当前可用命令 |
| `usage` | token 与费用 |
| `subagent` | 子代理信息 |
| `context` | 上下文窗口与压缩状态 |
| `sideChat` | 侧边会话状态 |
| `speed` | 速度/模式选择 |
| `lastRequest` | 最后一次请求（可能未完成） |
| `turnCache` | 回合级缓存 |
| `swarm` | 多代理/集群状态 |

`EMPTY_SESSION` 是线程首次写入且没有提供会话视图时的兜底。

`storedSession` 在落盘前做两件事：

1. 剥离仍处于「待确认」状态的配置变更，避免把未提交的界面草稿写进数据库；
2. 剥离未完成的 `lastRequest`，避免重启后被误认为仍有请求在途。

这样磁盘上的会话视图始终是「已提交、可恢复」的状态。读取时 `parseStoredSession` 再校验结构；解析失败会记录错误并把该线程视为不可用，而不是把半个对象交给上层。

**章节来源**
- [model.ts](file://src/agent-host/threads/model.ts)
- [db.ts:1290-1331](file://src/agent-host/threads/db.ts#L1290-L1331)
- [db.ts:2091-2164](file://src/agent-host/threads/db.ts#L2091-L2164)

### 消息来源

线程可能包含「不是用户亲手发的」消息：设备转发、审批、自动代理等。`origins` 表记录这些来源，保证从代理自身历史重建线程时仍能恢复「谁发的消息」。

- `StoredOrigin` 保存来源文本与结构化 JSON。
- `originOf` 从条目的 `from`、`device`、`approval`、`kettu` 等字段提取来源。
- `originText` 生成可读描述。
- `restoredOrigins` 在重建线程时把来源重新挂回消息。
- 表结构为 `(session_id, seq)`，`seq` 由当前最大值加一生成。
- 没有外键，因此整线程重写不会丢来源；删除线程时由 `remove()` 显式删除。
- 迁移 10 会从既有用户消息回填来源：借助 `entries_by_kind` 只扫描用户消息，避免在大库里解析每一条条目。

**章节来源**
- [origins.ts](file://src/agent-host/threads/origins.ts)
- [db.ts:282-304](file://src/agent-host/threads/db.ts#L282-L304)
- [db.ts:1668-1694](file://src/agent-host/threads/db.ts#L1668-L1694)
- [origins.test.ts](file://src/agent-host/threads/origins.test.ts)

## 运行时数据

运行时数据由 `runtime-db.ts` 管理，迁移 7 创建以下四张表：

| 表 | 作用 |
| --- | --- |
| `artifact_runtime` | 每个产物的运行时声明与状态 |
| `artifact_data` | 产物写入的运行时数据记录 |
| `artifact_data_totals` | 数据聚合与合计 |
| `artifact_consents` | 用户授权记录 |

要点：

- `RUNTIME_VERSION` 标识运行时数据格式版本。声明与产物的版本序号（`seq`）绑定；若调用假设的版本或序号与库中不符，返回 `conflict`。
- 冲突会携带 `ArtifactState`（当前版本号与是否已删除），宿主据此刷新产物状态后重试，而不是盲目覆盖。
- `prepareRuntime` / `declarationAt` / `putDeclaration` 负责声明的准备、读取与写入；运行时语句按数据库连接懒加载。
- `runtime(call)` 按调用名分发；只读操作（声明读取、数据读取/列表/查询/集合、授权读取）可以路由到 reader，写入留在 writer。
- 运行时表不参与线程级联删除；产物被彻底删除时由产物域统一清理。

**章节来源**
- [runtime-db.ts](file://src/agent-host/threads/runtime-db.ts)
- [db.ts:319-475](file://src/agent-host/threads/db.ts#L319-L475)
- [db.ts:2885-2907](file://src/agent-host/threads/db.ts#L2885-L2907)
- [protocol.ts:60-95](file://src/agent-host/threads/protocol.ts#L60-L95)
- [runtime-db.test.ts](file://src/agent-host/threads/runtime-db.test.ts)

## 事务、错误与故障恢复

### transaction()

`sqlite.ts` 的 `transaction()` 提供最小的 `BEGIN` / `COMMIT` / `ROLLBACK` 包装：正常结束提交，异常回滚并重新抛出。

一个必须注意的边界：**磁盘满时，SQLite 可能已经自行结束事务**。此时再执行 `ROLLBACK` 会得到「没有活动事务」之类的错误。正确做法是忽略回滚本身的失败，保留最初的写入错误，再把它翻译成 `full`。否则真正的磁盘满原因会被回滚错误掩盖。

### 错误翻译

`attempt()` 把底层异常映射为线程错误码：

| 底层情况 | 识别方式 | 线程错误码 |
| --- | --- | --- |
| 数据库损坏 | `SQLITE_CORRUPT`（11）或 `SQLITE_NOTADB`（26） | `corrupt`；writer 会先恢复 |
| 约束冲突 | `SQLITE_CONSTRAINT`（19） | `conflict` |
| 磁盘满 | `SQLITE_FULL`（13）、`ENOSPC`、或 `SQLITE_IOERR`（10）且剩余空间低于 64 MiB | `full` |
| 数据库未打开 | guard 发现无连接 | 读回退，写 `unavailable` |
| 其它 | 原样抛出 | 由上层记录 |

`disk-full.ts` 提供 `isDiskFullError` / `isDiskFullText` 判定以及 `StorageWriteOutcome` 结果类型，让上层能区分「写入成功」「磁盘已满」「其它失败」。`LOW_SPACE_BYTES = 64 MiB` 是「I/O 错误是否应视为磁盘满」的阈值。

### 写入流程与冲突

```mermaid
flowchart TD
    W["write(sessionId, change)"] --> T["BEGIN"]
    T --> R{"replace"}
    R -->|"是"| K["保留被条目命名的 blob 与用户消息标题<br/>DELETE threads 行，级联删除条目"]
    R -->|"否"| U
    K --> U["UPSERT threads，更新 next_pos 与 updated_at"]
    U --> B["插入保留的与新给的 blob"]
    B --> C{"指定 cut"}
    C -->|"是"| Cut["DELETE entries 从 cut 起"]
    C -->|"否"| I
    Cut --> I["逐条写入：已存在则校验位置并 UPDATE<br/>新条目计算 turn 后 INSERT"]
    I --> S{"指定 setAside"}
    S -->|"是"| SA["重写暂存区并回收无用 blob 与标题"]
    S -->|"否"| Commit
    SA --> Commit["COMMIT"]
    Commit --> Ok["成功"]
    T -.->|"任一步异常"| RB["ROLLBACK；回滚失败也保留原始错误"]
    RB --> Map{"错误类型"}
    Map -->|"约束"| Conflict["conflict：整线程重写"]
    Map -->|"磁盘满"| Full["full：写入未发生"]
    Map -->|"损坏"| Corrupt["recover 后报 corrupt"]
```

关键语义：

- 同一 `entry_id` 已存在但位置不同 → `conflict`，什么也不改。宿主应带上完整线程与 `replace: true` 重写。
- 新条目的位置已被别的条目占用 → 主键约束失败，同样翻译为 `conflict`。
- `replace` 先删 `threads` 行，级联清空条目、blob、标题与暂存区；随后手动恢复「被新条目命名的 blob」和「仍然对应用户消息的标题」。
- `setAside` 重写时，会回收不再被任何条目或暂存项命名的 blob，并删除不再对应用户消息的标题。
- `remove` 在事务里删除线程与来源，然后执行有界的增量回收（200 页），避免批量删除时长时间搬页阻塞 writer。

**图表来源**
- [db.ts:2091-2207](file://src/agent-host/threads/db.ts#L2091-L2207)
- [sqlite.ts](file://src/agent-host/sqlite.ts)

### 损坏恢复

`recover()` 会：

1. 尽力关闭损坏的连接；
2. 用时间戳把 `.db`、`-wal`、`-shm` 一起改名为 `.corrupt-<时间>`；
3. 若配置了内容目录，也尝试把内容目录整体移走，避免下一次清理把「没有记录引用的文件」全部扫掉；移动失败则本次运行禁用清扫；
4. `status = 'recovered'`，`recoveries++`；
5. 重新 `connect()` 建空库。

reader 不会恢复文件：它只把 `corrupt` 报告给 store，由 writer 负责移走并重建。这样只有一个连接会改动文件系统。

### 版本过新

`newer` 状态下数据库连接被关闭：

- 读操作走 guard 的回退值（空页、空列表、空映射）；
- 写操作抛出 `unavailable`；
- 文件和 WAL 保持原样，不做任何迁移或降级。

这是为了防止旧版应用把新版 schema 改坏。正确做法是升级应用，而不是强行打开。

### worker 崩溃

worker 退出时，store 的 `onExit` 会收到错误或退出码：

- 该槽位所有待办 Promise 以 `unavailable` 拒绝；
- 槽位被标记为退役，下一次请求可能重新创建 worker；
- 一分钟内超过 3 次退出的 worker 不再自动重启，避免崩溃循环；
- 新 worker 重新打开数据库，`ready` 会给出 `ok`、`created`、`recovered` 或 `newer`；
- reader 崩溃后重新打开只读连接；若 writer 已恢复出新库，reader 需要重新打开才能看到新文件。

**章节来源**
- [db.ts:1151-1283](file://src/agent-host/threads/db.ts#L1151-L1283)
- [db.ts:581-623](file://src/agent-host/threads/db.ts#L581-L623)
- [store.ts:1-200](file://src/agent-host/threads/store.ts#L1-L200)
- [sqlite.ts](file://src/agent-host/sqlite.ts)
- [disk-full.ts](file://src/agent-host/disk-full.ts)

## 测试策略

| 测试文件 | 覆盖重点 |
| --- | --- |
| `db.test.ts` | schema 与迁移、分页/尾部/窗口、KTGZ 往返与损坏容错、媒体外置、写入冲突、级联删除、损坏恢复 |
| `runtime-db.test.ts` | 运行时四表、版本与序号、声明读写、授权、冲突携带产物状态 |
| `store.test.ts` | Promise 路由、请求编号、`ready`/`log`/`error` 回复、英文与本地化消息、worker 退出与重启策略 |
| `digest.test.ts` | 四个阈值、内联卡片不摘要、`WeakSet` 幂等标记 |
| `origins.test.ts` | `originOf`、`originText`、`restoredOrigins`、迁移回填 |

测试不需要真的启动 `worker_threads`。`ThreadWorker` 是接口，`ThreadStoreOptions.createWorker` 是工厂：测试可以返回一个「同线程假 worker」：

- `postMessage` 直接调用 `startThreadService()` 返回的闭包；
- `onMessage` 把监听器保存下来，service 的回复回调直接调用它；
- `onExit` 保存监听器，测试可手动触发；
- `terminate` 直接兑现。

这样既能验证完整的协议与 Promise 链路，又能用内存或临时文件数据库，避免线程启动开销与不稳定。

**章节来源**
- [store.ts:1-120](file://src/agent-host/threads/store.ts#L1-L120)
- [service.ts](file://src/agent-host/threads/service.ts)
- [db.test.ts](file://src/agent-host/threads/db.test.ts)
- [runtime-db.test.ts](file://src/agent-host/threads/runtime-db.test.ts)
- [store.test.ts](file://src/agent-host/threads/store.test.ts)
- [digest.test.ts](file://src/agent-host/threads/digest.test.ts)
- [origins.test.ts](file://src/agent-host/threads/origins.test.ts)

## 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 流式输出时界面周期性卡顿 | 在宿主线程直接打开 `DatabaseSync`，同步查询阻塞事件循环 | 数据库只在 worker 中打开；宿主只通过 `ThreadStore` 发请求 |
| 一页条目数远超 60，或前后页重复/漏条 | 只按条数切页，没有对齐 `turn` 起点；下一页游标没用 `from` | 用最近 60 条的 `MIN(turn)` 作为起点，`older`/`before` 使用 `from`；依赖 500 条硬下限 |
| 数据库文件持续膨胀 | 压缩后仍写入，或压缩了短文本/blob 条目；base64 本身有 33% 膨胀 | 只在工具条目、达到 16 KiB、不含 blob 引用时压缩，并坚持「小于原文 85%」才采用 |
| 单行过大、分页读取变慢或内存飙升 | 大图/音频/视频仍内联在 JSON 中 | 超过 32 KiB base64 的媒体外置到 `blobs`，按 SHA-256 去重；分页默认 `refs` |
| worker 崩溃后请求立刻失败 | 槽位待办被以 `unavailable` 拒绝；一分钟内崩溃超过 3 次不再重启 | 查看 `log` 与 `recoveries`；检查数据库完整性与磁盘空间；修复后重新打开 |
| 提示数据库版本过新、无法读写 | `user_version` 大于 17，应用进入 `newer` 状态 | 升级应用；不要用旧版强行迁移；保留 `.db` 与 WAL 备份 |
| 提示导入/解密失败或条目不可解析 | KTGZ base64/gzip 损坏，解码返回 `null` | 单条损坏不会崩溃，但该页/该线程读取会失败；从备份恢复或删除损坏条目 |
| 转移后其他视图变成空或报错 | 把共享 Buffer slab 的切片直接放进 transfer 列表，detach 破坏了其他视图 | 让 `prepareTransferable` 对共享 slab 显式拷贝；只转移独占的 `ArrayBuffer` |
| 写入报 `conflict`，什么也没改 | 条目 id 已存在于其他位置，或新位置被占用；产物状态与调用假设不符 | 线程：读取最新线程后整线程重写（`replace: true`）；产物：按 `ArtifactState` 刷新后重试 |
| 提及检查或搜索找不到超大工具内容 | KTGZ 行对 SQLite JSON 函数不透明 | 需要内容时先在 JS 侧解码；不要把依赖 `json_extract` 的查询当作唯一判定 |

**章节来源**
- [db.ts:98-124](file://src/agent-host/threads/db.ts#L98-L124)
- [db.ts:1388-1462](file://src/agent-host/threads/db.ts#L1388-L1462)
- [db.ts:2067-2207](file://src/agent-host/threads/db.ts#L2067-L2207)
- [store.ts:1-200](file://src/agent-host/threads/store.ts#L1-L200)
- [transfer.ts](file://src/agent-host/threads/transfer.ts)

## 小结

线程数据库的设计可以浓缩为四句话：

1. **同步 API 放进独立线程**：`node:sqlite` 只在 worker 中打开，宿主事件循环永不执行查询；store 用请求编号与 Promise 把消息变成可等待的调用。
2. **按回合对齐、按主键区间读取**：`turn` 记录回合起点，分页先找回合起点，再用 `(session_id, pos)` 主键区间读取；60 条保证体验，500 条防止失控。
3. **大内容分层存放**：超大工具条目用 KTGZ 压缩，大媒体用 blob 外置，整线程用约 2 MiB 分片加零拷贝传输，摘要在 worker 内完成。
4. **失败有明确语义**：损坏就移走重建，版本过新就不读不写，冲突就整线程重写，磁盘满就保证「写入未发生」；reader 只读且从不改动文件。

对初学者，记住「前台不進档案室」即可理解为什么要有 worker；对维护者，重点在于 `turn` 与 `pos` 的关系、KTGZ 的 85% 门槛、传输的独占缓冲区前提，以及每一种错误码背后「到底改没改」的承诺。