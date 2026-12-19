# Artifacts 数据模型、版本与存储

<cite>
**本文引用的文件**
- [artifact-types.ts](file://src/shared/artifact-types.ts)
- [artifacts.ts](file://src/shared/artifacts.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [artifact-page.ts](file://src/shared/artifact-page.ts)
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [artifact-links.ts](file://src/shared/artifact-links.ts)
- [artifact-document.ts](file://src/shared/artifact-document.ts)
- [artifact-sheet.ts](file://src/shared/artifact-sheet.ts)
- [artifact-slides.ts](file://src/shared/artifact-slides.ts)
- [artifact-office-file.ts](file://src/shared/artifact-office-file.ts)
- [canvas-doc.ts](file://src/shared/canvas-doc.ts)
- [model.ts](file://src/agent-host/artifacts/model.ts)
- [store.ts](file://src/agent-host/artifacts/store.ts)
- [content.ts](file://src/agent-host/artifacts/content.ts)
- [writing.ts](file://src/agent-host/artifacts/writing.ts)
- [pages.ts](file://src/agent-host/artifacts/pages.ts)
- [ids.ts](file://src/agent-host/artifacts/ids.ts)
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [import.ts](file://src/agent-host/artifacts/import.ts)
- [legacy-owners.ts](file://src/agent-host/artifacts/legacy-owners.ts)
- [project-files.ts](file://src/agent-host/artifacts/project-files.ts)
- [office-summary.ts](file://src/agent-host/artifacts/office-summary.ts)
- [registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [document.ts](file://src/agent-host/artifacts/types/document.ts)
- [slides.ts](file://src/agent-host/artifacts/types/slides.ts)
- [sheet.ts](file://src/agent-host/artifacts/types/sheet.ts)
- [xlsx.ts](file://src/agent-host/artifacts/types/xlsx.ts)
- [xlsx-parts.ts](file://src/agent-host/artifacts/types/xlsx-parts.ts)
- [pptx.ts](file://src/agent-host/artifacts/types/pptx.ts)
- [pptx-import.ts](file://src/agent-host/artifacts/types/pptx-import.ts)
- [docx.ts](file://src/agent-host/artifacts/types/docx.ts)
- [docx-import.ts](file://src/agent-host/artifacts/types/docx-import.ts)
- [export.ts](file://src/agent-host/artifacts/types/export.ts)
- [writes.ts](file://src/agent-host/artifacts/types/writes.ts)
- [capability.ts](file://src/agent-host/artifacts/types/capability.ts)
- [db.ts](file://src/agent-host/threads/db.ts)
- [store.ts（线程存储）](file://src/agent-host/threads/store.ts)
- [content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [files.ts](file://src/main/artifacts/files.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [store.test.ts](file://src/agent-host/artifacts/store.test.ts)
- [service.test.ts](file://src/agent-host/artifacts/service.test.ts)
- [project-files.test.ts](file://src/agent-host/artifacts/project-files.test.ts)
- [tools.test.ts](file://src/agent-host/artifacts/tools.test.ts)
- [account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)
- [artifact-links.test.ts](file://src/shared/artifact-links.test.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能与容量考量](#性能与容量考量)
8. [排障指南](#排障指南)
9. [完整样例：改写页面、生成新版本、缩略图失效、评论留在旧版本](#完整样例改写页面生成新版本缩略图失效评论留在旧版本)
10. [结论](#结论)
11. [附录：契约文件—实现文件—测试文件对照](#附录契约文件实现文件测试文件对照)

## 引言

Artifact 是 Agent 产出的**持久化对象**，而不是会话里的临时附件。它可以是网页、文档、幻灯片、表格、Office/PDF 预览、或多页画布；它拥有独立的 id、标题、所属项目、一串只增不减的版本，以及绑定在某一版本位置上的评论线程。删除会话时，Artifact 不会被删除；删除会话也不会删除 Artifact 的版本与评论。只有当用户把 Artifact 放入「最近删除」并超过保留期，或主动彻底删除时，内容才会被清理。

本文面向两类读者：

- **需要修改 Artifact 结构的开发者**：需要理解共享契约、线程数据库中的表、内容寻址目录，以及版本写入的串行化与冲突规则。
- **初学者**：需要先建立「Artifact 独立于会话」「版本不可变」「内容按哈希去重」三个直觉，再阅读实现细节。

需要强调的边界：Artifact 的记录、版本、文件、评论与缩略图**全部保存在本机**——线程数据库文件与数据目录中的 `artifacts/content/` 目录；不存在远端服务参与 Artifact 的创建、版本读写或评论保存。

## 项目结构

Artifact 相关代码按「共享契约 → 代理宿主实现 → 主进程集成 → 客户端/查看器」分层：

- `src/shared/artifact-*.ts`：类型、路径、页面、评论、变更、引用等纯契约，宿主与客户端共用。
- `src/agent-host/artifacts/`：Artifact 服务、存储、内容寻址、版本写入、导入、账户归属、项目文件同步、类型注册表与各子模型。
- `src/agent-host/threads/db.ts`：线程数据库中的 Artifact 表、迁移与 SQL 语句。
- `src/main/artifacts/`：主进程的文件打开/导出/导入、内容缓存与缩略图生成。
- `src/renderer/src/features/artifacts/` 与查看器运行时：消费上述契约并展示。

```mermaid
graph TB
    subgraph "共享契约层 src/shared"
        T["artifact-types.ts<br/>类型与查看器"]
        A["artifacts.ts<br/>摘要、版本、内容、缩略图"]
        F["artifact-files.ts<br/>入口、路径与 MIME"]
        P["artifact-page.ts<br/>服务路径与页面"]
        C["artifact-comments.ts<br/>评论与锚点"]
        CH["artifact-changes.ts<br/>版本比较与定位"]
        L["artifact-links.ts<br/>引用与位置"]
        CD["canvas-doc.ts<br/>画布文档"]
    end
    subgraph "代理宿主 src/agent-host/artifacts"
        M["model.ts<br/>记录与调用"]
        S["store.ts<br/>读写、冲突、评论"]
        CT["content.ts<br/>内容寻址"]
        W["writing.ts<br/>流式写入定位"]
        SV["service.ts<br/>服务层"]
        IM["import.ts<br/>导入"]
        RG["types/registry.ts<br/>类型注册"]
        PF["project-files.ts<br/>项目文件同步"]
        LO["legacy-owners.ts<br/>旧归属回填"]
    end
    subgraph "线程数据库"
        DB["threads/db.ts<br/>artifacts 等表"]
        TS["threads/store.ts<br/>工作线程存储"]
    end
    subgraph "主进程 src/main/artifacts"
        CC["content-cache.ts<br/>内容缓存"]
        MF["files.ts<br/>打开/导出/导入"]
        TH["thumbnails.ts<br/>缩略图"]
    end
    T --> RG
    A --> M
    F --> CT
    P --> MF
    M --> S
    S --> TS
    TS --> DB
    CT --> DB
    S --> CC
    S --> TH
    CH --> S
    C --> S
    L --> S
    CD --> S
    PF --> S
    LO --> DB
```

**图示来源**
- [artifact-types.ts:7-37](file://src/shared/artifact-types.ts#L7-L37)
- [artifacts.ts:94-205](file://src/shared/artifacts.ts#L94-L205)
- [model.ts:10-114](file://src/agent-host/artifacts/model.ts#L10-L114)
- [store.ts:76-160](file://src/agent-host/artifacts/store.ts#L76-L160)
- [db.ts:155-265](file://src/agent-host/threads/db.ts#L155-L265)

**本节来源**
- [artifact-types.ts:1-144](file://src/shared/artifact-types.ts#L1-L144)
- [db.ts:155-265](file://src/agent-host/threads/db.ts#L155-L265)
- [store.ts:1-30](file://src/agent-host/artifacts/store.ts#L1-L30)

## 核心组件

### 共享契约

- `artifact-types.ts` 定义「类型」这一维：`document`、`slides`、`sheet` 三种内建类型，各自的当前格式号、内容入口文件名、图片目录、可导出格式、查看器入口与页面生成规则。
- `artifacts.ts` 定义 id 形态、导入失败原因、摘要 `ArtifactSummary`、运行时活动、版本摘要、文件信息、内容 `ArtifactContent`、缩略图分片与冲突状态 `ArtifactState`。
- `artifact-files.ts` 定义入口 `index.html`、保留前缀 `_kettu`、单文件/单版本容量限制、路径合法性、MIME 类型，以及「是否为 HTML 路径」的判定。
- `artifact-page.ts` 负责把请求路径解析为「某个版本的某个文件」，并在需要时用查看器页面替代类型化 Artifact 的入口页。
- `artifact-comments.ts`、`artifact-changes.ts`、`artifact-links.ts` 分别承载评论线程与锚点、版本差异与定位命名、Artifact 之间的引用关系。

**本节来源**
- [artifact-types.ts:7-108](file://src/shared/artifact-types.ts#L7-L108)
- [artifacts.ts:8-120](file://src/shared/artifacts.ts#L8-L120)
- [artifact-files.ts:5-60](file://src/shared/artifact-files.ts#L5-L60)
- [artifact-page.ts](file://src/shared/artifact-page.ts)
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [artifact-links.ts](file://src/shared/artifact-links.ts)

### 宿主侧核心

- `model.ts` 定义持久化记录（`ArtifactRecord`、`VersionRecord`、`StoredFile`、`FileChange`）和所有 `ArtifactCalls`：列表、读取、版本列表、创建、写入、恢复、重命名、删除、恢复删除、彻底删除、清理、评论线程与回复/解决/删除。
- `store.ts` 是宿主对外的 Artifact 存储门面：校验访问范围与版本、构造冲突错误、计数观看者、跟踪会话的读/写活动、缓存版本比较、驱动「最近删除」清理。
- `content.ts` 是内容寻址层：SHA-256 哈希、`<hash>.html` 文件、去重写入、临时文件落盘后重命名、清理无引用内容。
- `writing.ts` 解析 Agent 的 `update_artifact` 参数（完整或流式前缀 JSON），判断写入落在哪个文件、哪段文本或哪个画布对象。
- `service.ts` 把工具/端口调用转为存储调用；`import.ts` 处理导入；`project-files.ts` 维护文档 Artifact 与项目文件的同步；`legacy-owners.ts` 在启动时回填历史归属。

**本节来源**
- [model.ts:10-200](file://src/agent-host/artifacts/model.ts#L10-L200)
- [store.ts:46-200](file://src/agent-host/artifacts/store.ts#L46-L200)
- [content.ts:1-138](file://src/agent-host/artifacts/content.ts#L1-L138)
- [writing.ts:118-200](file://src/agent-host/artifacts/writing.ts#L118-L200)
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [import.ts](file://src/agent-host/artifacts/import.ts)
- [project-files.ts](file://src/agent-host/artifacts/project-files.ts)
- [legacy-owners.ts](file://src/agent-host/artifacts/legacy-owners.ts)

## 架构总览

Artifact 的记录与字节分离存放：**记录在线程数据库**，**字节在内容寻址目录**。数据库由线程工作线程独占写入，宿主只读文件；因此版本写入天然串行，内容文件与其数据库行可以按固定顺序落地。

```mermaid
graph LR
    UI["客户端/查看器"] -->|"调用"| SVC["Artifacts 服务"]
    SVC -->|"读写记录"| STORE["ArtifactStore"]
    STORE -->|"提交调用"| WORKER["线程工作线程"]
    WORKER -->|"SQL 事务"| DB["线程数据库<br/>artifacts / artifact_versions / artifact_files ..."]
    WORKER -->|"putContent / removeContent"| CONTENT["内容目录<br/>artifacts/content/aa/&lt;hash&gt;.html"]
    STORE -->|"只读文件"| CONTENT
    MAIN["主进程"] -->|"缓存与缩略图"| CACHE["content-cache.ts / thumbnails.ts"]
    MAIN -->|"打开、导出、导入"| FILES["files.ts"]
    FILES -->|"读取版本文件"| STORE
```

**图示来源**
- [store.ts:1-30](file://src/agent-host/artifacts/store.ts#L1-L30)
- [content.ts:1-45](file://src/agent-host/artifacts/content.ts#L1-L45)
- [db.ts:155-265](file://src/agent-host/threads/db.ts#L155-L265)
- [files.ts:60-110](file://src/main/artifacts/files.ts#L60-L110)

## 详细组件分析

### 1. 类型系统与查看器

#### 1.1 类型判别字段

一个 Artifact 的「类型」不是靠 id 或文件扩展名猜测，而是显式记录：

- 每个**版本**都可能有自己的类型与格式，记录在 `artifact_types(artifact_id, n, type, format)`；没有该行的版本就是普通网页型 Artifact。
- `ArtifactSummary.type` 为 `document | slides | sheet | null`；`null` 表示普通 Web Artifact。
- `canvas` 是独立布尔位：即使最新版本页数更多，也不因此推断为画布；反之，画布文档即使只有一页，`canvas` 也为真。
- `pages` 是入口页面的页数，摘要注释明确「两页或以上是画布」，但 `canvas` 位仍是最终判据。

类型常量与内容入口如下：

| 类型名 | 当前格式 | 内容入口 | 图片目录 | 可导出格式 |
|---|---|---|---|---|
| `document` | 1 | `document.md` | `images/` | `docx`、`pdf`、`md` |
| `slides` | 1 | `slides.json` | `images/` | `pptx`、`pdf` |
| `sheet` | 1 | `workbook.json` | `images/` | `xlsx`、`csv`、`pdf` |

`CURRENT_FORMATS` 决定新 Artifact 写入的格式；`VIEWER_ENTRIES` 按「类型 × 格式」给出查看器入口名，因此旧格式版本的查看器仍被保留，内容未能迁移到新格式的 Artifact 仍可展示。

**本节来源**
- [artifact-types.ts:7-93](file://src/shared/artifact-types.ts#L7-L93)
- [artifacts.ts:94-145](file://src/shared/artifacts.ts#L94-L145)
- [db.ts:253-265](file://src/agent-host/threads/db.ts#L253-L265)

#### 1.2 `VIEWER_PREFIX`、`viewerBase` 与 `viewerPage`

- `ARTIFACT_RESERVED = "_kettu"`：Artifact 源站上 Kettu 自用的路径前缀。任何 Artifact 文件都不得以它开头，避免用户文件与查看器资源、版本路径冲突。
- `VIEWER_PREFIX = "_kettu/viewer/"`：构建后的查看器 CSS/JS 资源所在位置。
- 版本入口位于 `_kettu/v/<n>/` 下。`viewerBase(version)` 返回从入口页回到源站根的相对路径：最新版本为 `""`，带版本号为 `"../../../"`。该值只允许由 `../` 组成的字符串，`viewerPage` 会校验。
- `viewerPage(type, version, locale, base)` 生成替代入口的 HTML：加载 `base + _kettu/viewer/<入口名>.css` 与 `.js`，并在 `<script type="application/json" id="kettu-viewer">` 中写入 `ViewerConfig`（类型、格式、版本、内容入口、语言）。没有对应格式的查看器时返回 `null`，而不是生成坏页面。

```mermaid
flowchart TD
    Start(["请求某个版本的入口"]) --> Typed{"该版本有类型记录？"}
    Typed -->|"否"| Plain["直接提供 index.html 字节"]
    Typed -->|"是"| HasViewer{"该格式有查看器入口？"}
    HasViewer -->|"否"| Plain
    HasViewer -->|"是"| Base{"base 合法？"}
    Base -->|"否"| Plain
    Base -->|"是"| Page["返回查看器 HTML<br/>配置含 type/format/version/entry/locale"]
    Page --> Assets["浏览器加载 _kettu/viewer 资源"]
    Assets --> Reads["查看器读取内容入口<br/>document.md / slides.json / workbook.json"]
```

**图示来源**
- [artifact-types.ts:81-144](file://src/shared/artifact-types.ts#L81-L144)

**本节来源**
- [artifact-types.ts:81-144](file://src/shared/artifact-types.ts#L81-L144)
- [artifact-page.ts](file://src/shared/artifact-page.ts)

#### 1.3 类型注册表与子模型分工

`types/registry.ts` 以类型名为键，把「内容入口、解析器、写入器、导出器、文件布局」注册到一起。调用方只需给出类型与格式，不必散落判断文件名或格式号。其协作关系如下：

| 文件 | 职责边界 |
|---|---|
| `registry.ts` | 按 `ArtifactTypeName` 注册写入器与解析器；解析版本类型、定位内容入口、选择导出实现 |
| `document.ts` | 文档模型：`document.md` 与 `images/`；段落、章节、图片引用 |
| `slides.ts` | 幻灯片模型：`slides.json` 的 deck、页序与标题 |
| `sheet.ts` | 表格模型：`workbook.json`、工作表、单元格与范围 |
| `xlsx.ts` / `xlsx-parts.ts` | xlsx 导入与包内部部件的读取/写出 |
| `pptx.ts` / `pptx-import.ts` | pptx 导入与幻灯片转换 |
| `docx.ts` / `docx-import.ts` | docx 导入与文档转换 |
| `export.ts` | 各类型到 `docx/pdf/md/pptx/xlsx/csv` 的导出构建 |
| `writes.ts` | 把一次写入的变更组合成版本文件差异 |
| `capability.ts` | 版本声明的能力与离线隔离要求 |

共享侧的子模型契约与宿主侧实现分离：`artifact-document.ts`、`artifact-slides.ts`、`artifact-sheet.ts` 负责纯数据解析与定位，`types/*` 负责落盘与转换。画布则使用 `canvas-doc.ts` 的文档格式，页面可以是多个独立 HTML 文件。

**本节来源**
- [registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [document.ts](file://src/agent-host/artifacts/types/document.ts)
- [slides.ts](file://src/agent-host/artifacts/types/slides.ts)
- [sheet.ts](file://src/agent-host/artifacts/types/sheet.ts)
- [xlsx.ts](file://src/agent-host/artifacts/types/xlsx.ts)
- [xlsx-parts.ts](file://src/agent-host/artifacts/types/xlsx-parts.ts)
- [pptx.ts](file://src/agent-host/artifacts/types/pptx.ts)
- [pptx-import.ts](file://src/agent-host/artifacts/types/pptx-import.ts)
- [docx.ts](file://src/agent-host/artifacts/types/docx.ts)
- [docx-import.ts](file://src/agent-host/artifacts/types/docx-import.ts)
- [export.ts](file://src/agent-host/artifacts/types/export.ts)
- [writes.ts](file://src/agent-host/artifacts/types/writes.ts)
- [capability.ts](file://src/agent-host/artifacts/types/capability.ts)
- [artifact-document.ts](file://src/shared/artifact-document.ts)
- [artifact-slides.ts](file://src/shared/artifact-slides.ts)
- [artifact-sheet.ts](file://src/shared/artifact-sheet.ts)
- [canvas-doc.ts](file://src/shared/canvas-doc.ts)

### 2. 核心模型

#### 2.1 `ArtifactSummary` 与 `ArtifactRecord`

`ArtifactSummary` 是列表/卡片视图的权威结构，字段与语义如下：

| 字段 | 含义 |
|---|---|
| `id` | `art_` + 26 位 ULID；前 10 位编码创建时间；由 `ids.ts` 生成 |
| `title` | 标题；创建/重命名时受 `ARTIFACT_TITLE_CHARS = 120` 限制 |
| `project` | 项目文件夹；无项目时是临时草稿文件夹 |
| `scratch` | `project` 是否草稿文件夹 |
| `sessionId` | 它显示的会话：优先最新版本的作者会话，否则创建者；导入的 Artifact 可为 `NO_SESSION`（空串） |
| `version` | 最新版本号（数据库 `head`） |
| `pages` | 最新版本入口页页数 |
| `canvas` | 最新版本是否为画布文档 |
| `files` / `size` | 最新版本文件数与总字节数 |
| `createdAt` / `updatedAt` | 创建时间 / 最新版本时间 |
| `deletedAt` | 「最近删除」时间；未删除为 `null` |
| `editing` | 运行中的回合正在修改它的会话 |
| `writing` | 列表读取时 Agent 正在写入的位置（瞬态） |
| `type` | 类型或 `null` |
| `seen` | 所有者任一设备在查看器中打开过的最新版本；可选 |
| `projectFile` | 与之同步的项目文件相对路径；可选 |
| `officeFile` | 由哪个项目 Office 文件打开；可选 |

数据库记录 `ArtifactRecord` 保留持久字段：`id`、`project`、`title`、`head`、`sessionId`（创建者）、`createdAt`、`updatedAt`、`deletedAt`、`seen`、`ownerAccountId`。`StoredSummary` 是去掉 `scratch` 的摘要，`ArtifactListing` 是去掉 `editing` 的摘要——谁负责补哪一位在 `model.ts` 中写得很清楚。

**本节来源**
- [artifacts.ts:8-145](file://src/shared/artifacts.ts#L8-L145)
- [model.ts:10-44](file://src/agent-host/artifacts/model.ts#L10-L44)
- [ids.ts](file://src/agent-host/artifacts/ids.ts)

#### 2.2 版本记录、主键与哈希

`VersionRecord` 的字段是：`version`、`size`（全部文件字节）、`pages`（入口页页数）、`author`（会话 id，用户为 `null`）、`note`、`createdAt`。

- 主键：`artifact_versions(artifact_id, n)`，复合主键；版本号 `n` 在单个 Artifact 内**单调递增**。
- 「当前版本」不是单独的表，而是 `artifacts.head` 指向的 `n`。
- 版本最初在 `artifact_versions.hash` 里只记一个内容文件；schema 第 5 版迁移把哈希拆到 `artifact_files`，并把旧版本的唯一文件视为 `index.html`，随后删除 `hash` 列。因此**版本不直接持有哈希**，哈希属于「版本 × 路径」这一行。
- `artifact_files(artifact_id, n, path)` 的主键是 `(artifact_id, n, path)`，外键指向 `artifact_versions(artifact_id, n)` 并级联删除；`hash` 上有索引，供按内容查引用。

```mermaid
erDiagram
    artifacts ||--o{ artifact_versions : "拥有版本"
    artifact_versions ||--o{ artifact_files : "包含文件"
    artifact_versions ||--o| artifact_types : "可选类型"
    artifacts ||--o{ artifact_threads : "评论线程"
    artifact_threads ||--o{ artifact_comments : "评论"
    artifacts {
        TEXT id PK
        TEXT project
        TEXT title
        INTEGER head
        TEXT session_id
        INTEGER created_at
        INTEGER updated_at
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
    artifact_types {
        TEXT artifact_id PK
        INTEGER n PK
        TEXT type
        INTEGER format
    }
    artifact_threads {
        TEXT artifact_id PK
        TEXT id PK
        TEXT anchor
        INTEGER created_at
        INTEGER resolved_at
        INTEGER sent_at
        TEXT sent_to
    }
    artifact_comments {
        TEXT artifact_id PK
        TEXT thread_id PK
        INTEGER n PK
        TEXT person
        TEXT session_id
        TEXT body
        INTEGER created_at
    }
```

**图示来源**
- [db.ts:155-265](file://src/agent-host/threads/db.ts#L155-L265)

**本节来源**
- [model.ts:18-44](file://src/agent-host/artifacts/model.ts#L18-L44)
- [db.ts:155-265](file://src/agent-host/threads/db.ts#L155-L265)
- [db.ts:908-960](file://src/agent-host/threads/db.ts#L908-L960)

#### 2.3 内容寻址存储与去重

内容目录的规则由 `content.ts` 固定：

- 文件名是 SHA-256 十六进制哈希；路径为 `<内容目录>/<前两位>/<hash>.html`。即使内容是 JSON、Markdown 或图片，也统一用 `.html` 后缀，这是为了兼容最初「一版本一页面」的命名，保证文件永不改名。
- `contentHash(bytes)` 计算 SHA-256；`putContent(dir, hash, data)` 在目标已存在时**直接返回**，这就是「同一内容不重复落盘」的唯一依据——不是按路径、不是按版本，而是按字节哈希。
- 写入采用「临时文件 → `fsync` → 重命名」：文件一旦存在就是完整内容；崩溃最多留下 `.tmp`，由 `sweepContent` 清理。
- `removeContent` 删除指定哈希；`sweepContent(named)` 删除所有不在「仍被引用哈希集合」中的内容文件以及遗留临时文件，返回删除数量。
- `versionKey(files)` 决定缩略图的键：只有一个文件时直接用该文件哈希；多文件时对「路径 + 哈希」排序后求 SHA-256。版本内容不可变，因此该键稳定；内容变化必然改变键。

`content.ts` 与 `main/artifacts/files.ts` 的分工：

| 模块 | 所在进程 | 职责 |
|---|---|---|
| `content.ts` | 代理宿主 | 内容字节的落盘、去重、删除、扫描；与数据库行同属工作线程的写入序列 |
| `files.ts` | 主进程 | 面向用户：用系统浏览器打开、在文件管理器显示、导出到下载目录、导入文件/文件夹；把版本文件复制到临时目录，并再次校验路径不越界 |

`files.ts` 不会重新定义存储布局：它通过宿主的 `content(id, version)` 取版本文件清单，再用 `placed()` 把每个相对路径拼到目标文件夹，并用 `isInside()` 保证不逃逸；多文件版本导出为文件夹，单文件版本导出为单个 HTML。

**本节来源**
- [content.ts:1-138](file://src/agent-host/artifacts/content.ts#L1-L138)
- [files.ts:30-110](file://src/main/artifacts/files.ts#L30-L110)
- [files.ts:100-230](file://src/main/artifacts/files.ts#L100-L230)

### 3. 文件与页面服务

#### 3.1 入口约定与路径规则

- `ARTIFACT_ENTRY = "index.html"`：每个版本都必须有这个入口页。
- `ARTIFACT_RESERVED = "_kettu"`：Artifact 文件路径不得以它开头。
- 路径必须是相对路径：不得以 `/` 开头，不得含 `..`、空段、反斜杠、控制字符或 Windows 拒绝字符，段长不超过 255，总长不超过 512，段尾不得是点或空格。
- `caseClash()` 拒绝仅大小写不同的两个路径，避免导出到大小写不敏感磁盘时合并成一个文件。
- MIME 由扩展名决定；`isHtmlPath()` 的实现是「该路径的服务类型以 `text/html` 开头」，因此 `.html` 与 `.htm` 都算 HTML 入口/页面。

#### 3.2 多文件 Artifact 的相对路径解析

版本页面在源站上有一个确定的前缀：最新版本在根，历史版本在 `_kettu/v/<n>/`。浏览器按页面 URL 解析 `assets/logo.png` 这类相对引用，于是：

- 最新版本的 `assets/logo.png` → 源站根下的 `assets/logo.png`；
- 版本 3 的同一引用 → `_kettu/v/3/assets/logo.png`。

`artifact-page.ts` 的 `parseServed` 负责把请求路径拆成「版本号（可选）+ 文件路径」，拒绝非法版本前缀与保留路径；`servedHtml` 负责决定返回什么页面：普通 Artifact 返回入口 HTML 字节；类型化 Artifact 的入口由 `viewerPage` 生成的查看器页替代。这样查看器不需要复制内容到别处，历史版本也不需要重写 HTML。

多文件结构：

| 形态 | 入口与文件 | 结构要点 |
|---|---|---|
| 普通 Web Artifact | `index.html` + 任意相对资源 | 单页或站点式多文件；PDF 等静态文件也可作为资源 |
| 画布 | `canvas-doc.ts` 定义的画布文件 + 每页独立 HTML | 页数由 `countPages` 统计；每页可单独作为缩略图分片 |
| 文档 | `document.md` + `images/` | 章节以 slug 标识，段落可定位 |
| 幻灯片 | `slides.json` + `images/` | 页从 1 编号，最多 10000 |
| 表格 | `workbook.json` + `images/` | 工作表从 0 编号，最多 64 |

**本节来源**
- [artifact-files.ts:5-126](file://src/shared/artifact-files.ts#L5-L126)
- [artifact-page.ts](file://src/shared/artifact-page.ts)
- [artifact-types.ts:29-37](file://src/shared/artifact-types.ts#L29-L37)
- [pages.ts](file://src/agent-host/artifacts/pages.ts)
- [canvas-doc.ts](file://src/shared/canvas-doc.ts)
- [artifacts.ts:228-324](file://src/shared/artifacts.ts#L228-L324)

### 4. 评论、变更与引用

#### 4.1 评论线程与锚点

评论与版本分离存放在两张表：

- `artifact_threads(artifact_id, id, anchor, created_at, resolved_at, sent_at, sent_to)`：线程级信息；`anchor` 是该线程定位点的 JSON；`resolved_at` 表示解决；`sent_at/sent_to` 记录发送。
- `artifact_comments(artifact_id, thread_id, n, person, session_id, body, created_at)`：逐条评论；作者可以是人，也可以是会话（`session_id`）。

锚点在创建线程时写入，包含「它在哪个版本被创建」以及定位信息（文件、元素/章节/幻灯片/画布对象等）。锚点以 JSON 原样保存在 `anchor` 列，因此：

- 新版本不会改动旧锚点；评论表也不引用版本表，评论不会随版本创建而消失。
- 查看新版本时，如果锚点指向的位置仍存在，就按位置高亮；如果该位置已被删除或结构改变，锚点保留其原版本信息，查看器回退到「按旧版本定位」或文件级展示，而不是删除评论。
- 只有当 Artifact 被**彻底删除**时，`artifact_threads` 才随 `artifacts` 级联删除，评论再随线程级联删除。

线程与评论都有数量上限（超限返回明确错误），并且「一条评论不能删除自己」等规则在存储层校验。

**本节来源**
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [db.ts:225-251](file://src/agent-host/threads/db.ts#L225-L251)
- [model.ts:120-200](file://src/agent-host/artifacts/model.ts#L120-L200)
- [store.ts:120-160](file://src/agent-host/artifacts/store.ts#L120-L160)

#### 4.2 变更条目与版本对应

`artifact-changes.ts` 提供版本比较与定位命名能力：

- `compareVersions` 产生 `ArtifactChanges`：哪些文件、哪些片段发生了变化。
- 文档相关函数按段落/章节定位（`documentParagraphs`、`documentSections`、`paragraphAt`、`paragraphPlace`），幻灯片按页标题定位（`slideTitle`）。
- `store.ts` 缓存最近 200 组比较结果（`KEPT_CHANGES = 200`），因为版本不可变，同一对版本只需计算一次。
- 冲突时 `ArtifactState.changed` 列出「自 `baseVersion` 以来被他人改过的文件」，让调用方精确重试，而不是整体覆盖。
- Agent 写入进行中时，`ArtifactSession.held` 记录它已写的片段（画布帧、文档章节、幻灯片页或整体）；用户对同一片段的直接编辑会收到 `conflict` 与 `held` 明细，回合结束后才放行。

**本节来源**
- [artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [store.ts:30-45](file://src/agent-host/artifacts/store.ts#L30-L45)
- [store.ts:180-200](file://src/agent-host/artifacts/store.ts#L180-L200)
- [artifacts.ts:300-324](file://src/shared/artifacts.ts#L300-L324)

#### 4.3 Artifact 之间的引用

`artifact-links.ts` 定义引用位置 `ArtifactPlace` 与幻灯片位置等，用于：

- 在文档/画布/幻灯片中记录「指向另一个 Artifact 或其中某一页」的引用；
- 在读取/写入时把引用解析成可导航的目标；
- 在版本变化后仍能按稳定标识找到目标。

引用关系不写入版本内容正文之外的独立数据库表，而是随内容保存，因此复制/导出 Artifact 时引用保持一致。`artifact-links.test.ts` 覆盖引用解析与位置映射。

**本节来源**
- [artifact-links.ts](file://src/shared/artifact-links.ts)
- [artifact-links.test.ts](file://src/shared/artifact-links.test.ts)

### 5. 版本生命周期与冲突处理

#### 5.1 产生新版本的时机

| 时机 | 入口 | 说明 |
|---|---|---|
| Agent 工具写入 | `writing.ts` + `service.ts` | `update_artifact` 支持 `edits`、`files`、`html`、`canvas` 操作；参数可流式到达，按已到达前缀定位 |
| 用户在查看器中保存 | `store.ts` 的直接编辑路径 | 保存会生成新版本；Agent 回合正在写同一片段时被拒绝并返回 `held` |
| 导入/转换 | `import.ts` | 导入 HTML 文件/文件夹，或 xlsx、csv、pptx、docx 转换；创建第一个版本 |
| 画布编辑保存 | `store.ts` 的 `LiveCanvases` | 画布改动先实时广播，安静一段时间后合并为版本；合并结果以 `unchecked` 路径写入 |
| 恢复旧版本 | `restore` 调用 | 把旧版本「再次作为最新」，共享其文件，不复制字节 |

#### 5.2 写入串行化、`baseVersion` 与冲突

```mermaid
flowchart TD
    Start(["写请求"]) --> Reach{"访问范围允许？"}
    Reach -->|"否"| NF["not_found"]
    Reach -->|"是"| Deleted{"在最近删除？"}
    Deleted -->|"是"| DL["deleted / conflict"]
    Deleted -->|"否"| Base{"baseVersion 等于 head？"}
    Base -->|"否"| Conflict["conflict<br/>state.version = 最新版本<br/>state.changed = 变化文件"]
    Base -->|"是"| Unchecked{"路径在 unchecked 中？"}
    Unchecked -->|"是"| Skip["跳过该路径的 base 校验"]
    Unchecked -->|"否"| Serial["进入工作线程串行队列"]
    Skip --> Serial
    Serial --> WriteContent["putContent：按哈希去重落盘"]
    WriteContent --> VersionRow["插入 artifact_versions(n = base + 1)"]
    VersionRow --> FileRows["插入 artifact_files 行"]
    FileRows --> TypeRow["按需插入 artifact_types"]
    TypeRow --> Head["更新 artifacts.head 与 updated_at"]
    Head --> Notify["versioned 通知：缩略图/缓存失效"]
    Notify --> Done(["新版本可见"])
    Conflict --> Retry["调用方重新读取并重试"]
```

关键规则：

- **写入前校验版本**：`write` 的 `baseVersion` 必须是当前 `head`；否则直接抛 `ArtifactError('conflict')`，携带最新版本号、是否已删除、变化文件列表。绝不静默覆盖。
- **串行化**：记录与内容目录由线程工作线程独占，宿主只读；版本行、文件行、`head` 更新在同一工作线程的写入序列中完成，迁移与批量清理使用显式事务（`BEGIN … COMMIT`）。
- **内容先落盘**：`putContent` 先确保字节存在，再写数据库行；崩溃导致的孤儿内容由 `sweepContent` 清理，不会出现「行存在但字节缺失」的常态。
- **`unchecked` 例外**：仅用于「基于最新状态合并」的画布操作等场景；即便如此，写入仍以最新版本为基线，不做历史回填。
- **恢复版本**：`restore` 以 `baseVersion` 校验后把旧版本文件行复制成新的 `n`，共享相同哈希，因此不增加内容字节。
- **账户隔离**：每次调用可携带 `accountId`；归属其他账户的 Artifact 不可见，账户切换会清理本地 watch 与缓存。

**本节来源**
- [store.ts:46-200](file://src/agent-host/artifacts/store.ts#L46-L200)
- [model.ts:86-125](file://src/agent-host/artifacts/model.ts#L86-L125)
- [writing.ts:118-200](file://src/agent-host/artifacts/writing.ts#L118-L200)
- [db.ts:908-960](file://src/agent-host/threads/db.ts#L908-L960)
- [db.ts:1164-1180](file://src/agent-host/threads/db.ts#L1164-L1180)
- [content.ts:63-105](file://src/agent-host/artifacts/content.ts#L63-L105)

### 6. 存储取舍：同库不同表

#### 6.1 为什么与线程数据同库

线程数据库已经具备 WAL、外键、忙碌超时、事务与版本迁移能力；Artifact 的记录需要与评论、类型、版本强一致，且由同一个工作线程写入，因此复用同一数据库最直接：

- `threads`、`entries`、`blobs` 属于会话；`entries`、`blobs` 对 `threads` 有级联外键。
- `artifacts` **不引用 `threads`**；`session_id` 只是一个普通列，表示创建者。因此删除会话不会删除 Artifact。
- Artifact 的版本、文件、类型、评论以 `artifact_id` 为根级联：彻底删除 Artifact 时一并清理，但会话删除不触发。

#### 6.2 表与约束

| 表 | 主键 | 关键约束 | 存储修饰 |
|---|---|---|---|
| `artifacts` | `id` | `project` 索引 `(project, updated_at)` | `STRICT` |
| `artifact_versions` | `(artifact_id, n)` | `artifact_id` 外键级联 | `STRICT, WITHOUT ROWID` |
| `artifact_files` | `(artifact_id, n, path)` | 复合外键指向版本；`hash` 索引 | `STRICT, WITHOUT ROWID` |
| `artifact_types` | `(artifact_id, n)` | 复合外键指向版本 | `STRICT, WITHOUT ROWID` |
| `artifact_threads` | `(artifact_id, id)` | `artifact_id` 外键级联 | `STRICT, WITHOUT ROWID` |
| `artifact_comments` | `(artifact_id, thread_id, n)` | 复合外键指向线程 | `STRICT, WITHOUT ROWID` |

`STRICT` 强制列类型，避免 SQLite 的动态类型把数字/文本混入；`WITHOUT ROWID` 适合复合主键的关联表，减少一次间接寻址并按主键聚簇。数据库连接启用 `foreign_keys = ON`、`journal_mode = WAL`、`synchronous = NORMAL`、`busy_timeout = 5000`。

#### 6.3 迁移与 `user_version`

当前 `SCHEMA_VERSION = 17`。Artifact 相关迁移按顺序包括：

| 版本 | 迁移内容 |
|---|---|
| 2 | 建 `artifacts`、`artifact_versions`（此时版本有 `hash` 列） |
| 5 | 建 `artifact_files`，把旧版本的唯一文件迁为 `index.html`，删除 `artifact_versions.hash` |
| 6 | 建评论线程与评论表 |
| 8 | 建 `artifact_types`（按版本记录类型与格式） |
| 12 | 增加 `artifacts.seen`，并把既有 Artifact 的 `seen` 设为 `head`，使升级不产生「未读」假象 |
| 14 | 增加 `owner_account_id` 与索引 |
| 15 | 评论发送相关列 |

迁移在事务中执行并写入 `PRAGMA user_version`；若数据库版本高于当前应用，则本次运行既不读也不写线程与 Artifact，并记录警告；若数据库损坏，会移动到备份名并以空库启动，同时把内容目录一并移开，避免误清理。

**本节来源**
- [db.ts:134-265](file://src/agent-host/threads/db.ts#L134-L265)
- [db.ts:317-362](file://src/agent-host/threads/db.ts#L317-L362)
- [db.ts:425-450](file://src/agent-host/threads/db.ts#L425-L450)
- [db.ts:1128-1180](file://src/agent-host/threads/db.ts#L1128-L1180)
- [store.ts（线程存储）](file://src/agent-host/threads/store.ts)

#### 6.4 删除会话只解除关联

`ARTIFACTS` 建表注释明确写着：Artifact 不引用线程，所以删除会话会保留 Artifact。实现上：

- 删除会话只级联 `entries`、`blobs`、`outline_titles` 等会话内数据；
- `artifacts.session_id` 保留原创建者；
- 摘要的 `sessionId` 取「最新版本作者，否则创建者」；若作者会话已删除，仍可回到创建者或按项目访问；
- 评论线程不引用会话表，会话删除不影响评论。

#### 6.5 旧归属回填（`legacy-owners`）

`owner_account_id` 为 `NULL` 表示「纯本地、无归属」的 Artifact。迁移不会把历史行直接归给下一个登录账户：

- 既有行初始为 `NULL`；
- `legacy-owners.ts` 在启动时从本机的 `published-artifacts.json` 回填**可靠的**历史归属；
- 认领语句只更新 `owner_account_id IS NULL` 的行，绝不覆盖已有归属；
- 账户隔离查询会排除「属于其他账户」的 Artifact 与文件哈希。

**本节来源**
- [db.ts:155-181](file://src/agent-host/threads/db.ts#L155-L181)
- [db.ts:356-362](file://src/agent-host/threads/db.ts#L356-L362)
- [db.ts:930-960](file://src/agent-host/threads/db.ts#L930-L960)
- [legacy-owners.ts](file://src/agent-host/artifacts/legacy-owners.ts)
- [account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)

#### 6.6 删除、彻底删除与清理

- `delete`：软删除，写 `deleted_at`；重复删除保持原时间；返回是否改变。
- `undelete`：从最近删除恢复。
- `erase`：彻底删除 Artifact，级联删除版本、文件行、类型、评论；然后只删除「不再被任何版本引用」的内容哈希。
- `purge`：删除早于 `before` 的已删除 Artifact，再扫描内容目录删除无引用哈希；每天执行一次（`PURGE_EVERY_MS`），保留期为 30 天（`ARTIFACT_KEEP_DELETED_MS`）；必要时执行增量 vacuum。
- `sweepContent` 同时清理崩溃遗留的临时文件，但不会删除非本系统命名的文件。

**本节来源**
- [store.ts:1-30](file://src/agent-host/artifacts/store.ts#L1-L30)
- [db.ts:2603-2615](file://src/agent-host/threads/db.ts#L2603-L2615)
- [content.ts:107-138](file://src/agent-host/artifacts/content.ts#L107-L138)
- [artifacts.ts:70-92](file://src/shared/artifacts.ts#L70-L92)

### 7. 缩略图与内容缓存

缩略图以 `versionKey` 为键：单文件版本就是文件哈希，多文件版本是「路径 + 哈希」的哈希。由此得到两条规则：

- 版本内容不可变，同一版本号的缩略图可长期复用；
- 新版本只要任一文件变化，`versionKey` 就变化，旧缩略图自然不会命中，不需要「逐条失效」。

主进程的 `content-cache.ts` 缓存已读取的版本内容与预览结果；其键包含 Artifact、版本与内容标识，失效时机为：Artifact 彻底删除、内容缺失、账户切换（存储层在账户变化后清理本地 watch 与缓存）。

缩略图的尺寸与分片由共享契约固定：画布按 1280×800 的缩略图视口、64 像素内边距、最多 500 页布局；分片可以是画布帧、幻灯片页、工作表的表、文档章节（明/暗主题）、或某个 HTML 文件。

**本节来源**
- [content.ts:35-44](file://src/agent-host/artifacts/content.ts#L35-L44)
- [artifacts.ts:216-324](file://src/shared/artifacts.ts#L216-L324)
- [content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [store.ts:76-110](file://src/agent-host/artifacts/store.ts#L76-L110)

## 依赖分析

```mermaid
graph TB
    subgraph "契约"
        T["artifact-types.ts"]
        A["artifacts.ts"]
        F["artifact-files.ts"]
        P["artifact-page.ts"]
        C["artifact-comments.ts"]
        CH["artifact-changes.ts"]
        L["artifact-links.ts"]
    end
    subgraph "宿主"
        M["model.ts"]
        S["store.ts"]
        CT["content.ts"]
        W["writing.ts"]
        SV["service.ts"]
        RG["types/registry.ts"]
        PF["project-files.ts"]
        IM["import.ts"]
    end
    subgraph "数据库"
        DB["threads/db.ts"]
    end
    subgraph "主进程"
        MF["files.ts"]
        CC["content-cache.ts"]
        TH["thumbnails.ts"]
    end
    T --> RG
    T --> S
    A --> M
    A --> S
    F --> CT
    F --> P
    F --> MF
    P --> MF
    C --> S
    C --> DB
    CH --> S
    L --> S
    M --> S
    S --> DB
    S --> CT
    S --> CC
    S --> TH
    SV --> S
    RG --> SV
    W --> S
    IM --> S
    PF --> S
    MF --> S
```

**图示来源**
- [store.ts:1-40](file://src/agent-host/artifacts/store.ts#L1-L40)
- [model.ts:1-20](file://src/agent-host/artifacts/model.ts#L1-L20)
- [db.ts:1-60](file://src/agent-host/threads/db.ts#L1-L60)
- [artifact-types.ts:1-10](file://src/shared/artifact-types.ts#L1-L10)

依赖方向上有一条重要约束：`shared` 不反向依赖宿主或主进程；`store.ts` 不直接写数据库，而是通过线程工作线程的存储接口提交调用；`content.ts` 属于工作线程一侧，宿主只读。这个方向避免了「界面层持有 SQL」与「主进程写内容目录」的耦合。

**本节来源**
- [store.ts:1-30](file://src/agent-host/artifacts/store.ts#L1-L30)
- [content.ts:1-10](file://src/agent-host/artifacts/content.ts#L1-L10)
- [files.ts:1-30](file://src/main/artifacts/files.ts#L1-L30)

## 性能与容量考量

- **去重收益**：内容按字节哈希共享，跨版本、跨 Artifact 都不会重复写同一文件；`restore` 完全不复制字节。数据库侧 `artifact_files` 行按哈希索引，便于清理时判断「是否仍被引用」。
- **版本比较缓存**：最近 200 组 `ArtifactChanges` 常驻，避免重复 diff；版本不可变使缓存无需失效。
- **缩略图键**：`versionKey` 让新版本自动绕过旧缩略图，避免「按 Artifact 失效全部缓存」的开销。
- **容量上限**：单次工具写入的文件 5 MiB，磁盘/导入文件 20 MiB，单版本 64 MiB / 256 个文件，路径 512 字符，标题 120 字符；超出在写入或导入前被拒绝，而不是写入后截断。
- **写入节流**：流式写入位置最多每 80 ms 推送一次，避免高频事件淹没端口。
- **数据库**：WAL + `synchronous = NORMAL` 提升并发读；`busy_timeout = 5000` 缓解锁竞争；`WITHOUT ROWID` 降低复合主键表的存储与查找成本；清理后按需 `incremental_vacuum`。
- **瓶颈**：所有写入由单个工作线程串行，吞吐受最慢的内容落盘限制；这是换取「数据库行与内容文件严格同序」的代价。大文件导入应预期一次明显的同步等待。

## 排障指南

### 8.1 核对顺序

| 症状 | 核对对象 | 判定与处理 |
|---|---|---|
| 版本号跳跃 | `artifacts.head` 与 `artifact_versions` 的最大/最小 `n` | `head` 应等于最大 `n`；若小于最大 `n`，说明 `head` 未更新或被回退；若中间缺号，检查是否发生过彻底删除/清理或手工干预 |
| 内容哈希与文件不一致 | `artifact_files.hash`、内容目录对应 `<hash>.html` | 每个被引用的哈希都应有文件；缺失时读取会返回 `content_missing`，需从备份恢复或重新导入 |
| 内容文件多余 | 内容目录中的哈希与 `artifact_files` 全集 | 未被任何行引用的哈希可安全清理；`sweepContent` 会保留非本系统命名文件 |
| 评论锚点丢失 | `artifact_threads.anchor` 指向的文件/片段 | 锚点 JSON 仍保留创建版本；若目标在新版本不存在，查看器回退到旧版本定位；不要删除线程来「修复」 |
| 缩略图陈旧 | 版本的 `versionKey` 与缓存条目 | 新版本键必变；若仍显示旧图，检查缓存键是否误用 Artifact id 而非版本键 |
| 导入后文件缺失 | 导入失败码与版本文件数 | 对照 `too_large`、`too_many`、`no_index`、`bad_name`、`not_utf8`、`unreadable`、`unavailable` 定位具体原因 |
| 写入被拒 | `ArtifactState.version/deleted/changed/held` | `conflict` 不是错误覆盖：重新读取最新版本后重试；`held` 表示 Agent 回合占用片段，等回合结束 |
| 账户隔离异常 | `owner_account_id` 与调用 `accountId` | `NULL` 表示无归属；认领只发生在空值；不要手工覆盖已有归属 |

### 8.2 可用的诊断信号

- 数据库启动日志：schema 版本高于应用时的警告、迁移成功日志、数据库损坏后被移走的日志、内容目录被移走的日志。
- `ArtifactError` 的三种原因：`not_found`、`deleted`、`conflict`；端口层把后两者统一为 `conflict` 并携带状态数据。
- 版本列表按 `n` 降序返回，可直接观察版本生成顺序。
- 列表查询会统计最新版本文件数并检测画布，可用来核对摘要与明细是否一致。
- 读取失败时 `CONTENT_MISSING` 明确表示「该版本引用的内容文件已不在本机」，重读无法恢复本体。

**本节来源**
- [db.ts:1128-1180](file://src/agent-host/threads/db.ts#L1128-L1180)
- [db.ts:620-640](file://src/agent-host/threads/db.ts#L620-L640)
- [db.ts:908-960](file://src/agent-host/threads/db.ts#L908-L960)
- [content.ts:107-138](file://src/agent-host/artifacts/content.ts#L107-L138)
- [artifacts.ts:38-92](file://src/shared/artifacts.ts#L38-L92)
- [store.ts:46-75](file://src/agent-host/artifacts/store.ts#L46-L75)

## 完整样例：改写页面、生成新版本、缩略图失效、评论留在旧版本

假设某 Artifact 当前 `head = 6`，版本 6 的 `index.html` 哈希为 `H6`，缩略图键为 `H6`；一条评论线程的锚点记录它创建于版本 6 的某个元素。

```mermaid
sequenceDiagram
    participant Agent as "Agent"
    participant W as "writing.ts"
    participant SVC as "Artifacts 服务"
    participant ST as "ArtifactStore"
    participant TW as "线程工作线程"
    participant DB as "SQLite"
    participant C as "content.ts"
    participant M as "主进程缩略图/缓存"
    participant V as "查看器与评论"

    Agent->>W: update_artifact(id, baseVersion=6, edits)
    W-->>Agent: 定位到 index.html 的编辑片段
    Agent->>SVC: 提交写入请求
    SVC->>ST: write(baseVersion=6, changes)
    ST->>ST: 校验 head == 6
    ST->>TW: 串行提交
    TW->>C: putContent(H7, 新字节)
    C-->>TW: 已存在则复用，否则临时文件写盘后重命名
    TW->>DB: 插入 artifact_versions(n=7)
    TW->>DB: 插入 artifact_files(7, index.html, H7)
    TW->>DB: 更新 artifacts.head=7, updated_at
    DB-->>ST: 提交完成
    ST-->>M: versioned(id, 7)
    M->>M: versionKey 变为 H7，旧缩略图不命中
    ST-->>V: comments 不变，锚点仍指向版本 6
    V->>V: 打开版本 7，锚点位置若存在则高亮，否则回退旧版本定位
```

状态变化：

| 项目 | 写入前 | 写入后 |
|---|---|---|
| `artifacts.head` | 6 | 7 |
| 版本行 | 最大 `n = 6` | 新增 `n = 7` |
| 文件行 | 版本 6 的 `index.html → H6` | 新增版本 7 的 `index.html → H7`，旧行保留 |
| 内容目录 | 有 `H6` | 新增 `H7`（若内容相同则复用） |
| 缩略图 | 键 `H6` | 键 `H7`，旧图不再被引用 |
| 评论线程 | 锚点版本 6 | 锚点仍为版本 6，线程不复制到版本 7 |

如何核对：

- 读 `artifacts.head` 应为 7；`artifact_versions` 中 `n` 的最大值应为 7，且版本 6 仍存在。
- 按 `(artifact_id, n, path)` 查 `artifact_files`，版本 7 的入口路径必须存在；其 `hash` 文件应位于内容目录的前两位子目录下。
- 查 `artifact_threads.anchor` 确认其版本字段仍是 6；不要因新版本不存在该元素而删除线程。
- 观察主进程日志/缓存：版本 7 的缩略图应按新 `versionKey` 生成，而不是复用版本 6。
- 若此时代理以 `baseVersion = 6` 再次写入，应收到 `conflict`，状态含 `version = 7`；这是正确行为，不是丢数据。

一个典型的并发冲突：

1. 代理 A 读到 `head = 6`，准备写入。
2. 代理 B 先以 `baseVersion = 6` 提交，成功生成版本 7。
3. 代理 A 以 `baseVersion = 6` 提交，被拒；`ArtifactState.changed` 列出它与版本 6 之间被改的文件。
4. 代理 A 重新读取版本 7，重算编辑，再以 `baseVersion = 7` 提交。

**本节来源**
- [model.ts:86-125](file://src/agent-host/artifacts/model.ts#L86-L125)
- [store.ts:46-75](file://src/agent-host/artifacts/store.ts#L46-L75)
- [content.ts:35-85](file://src/agent-host/artifacts/content.ts#L35-L85)
- [db.ts:908-960](file://src/agent-host/threads/db.ts#L908-L960)
- [artifacts.ts:300-324](file://src/shared/artifacts.ts#L300-L324)

## 结论

Artifact 的模型可以概括为四句话：

1. **Artifact 是独立持久对象**：它不依附会话，删除会话不删 Artifact、版本或评论。
2. **版本只增不改**：`(artifact_id, n)` 复合主键加 `artifacts.head` 指针；`baseVersion` 校验与 `conflict` 返回保证并发写入不静默覆盖。
3. **内容按哈希寻址**：`artifacts/content/<前两位>/<hash>.html` 去重保存；`artifact_files` 把「版本 × 路径」映射到哈希；缩略图以 `versionKey` 为键，新版本自动失效旧图。
4. **全部本地存储**：记录在线程数据库，字节在数据目录；`legacy-owners` 只做本机归属回填；不依赖远端服务即可完成创建、版本、评论、导入导出与清理。

修改 Artifact 结构时，优先改共享契约（`artifact-types.ts`、`artifacts.ts`、`artifact-files.ts`）与 `model.ts` 的调用签名，再同步 `db.ts` 迁移、`registry.ts` 的类型注册、以及文中列出的测试；任何涉及版本的改动都应先问三个问题：**主键是否仍唯一？内容哈希是否仍可共享？旧锚点与旧版本是否仍可读？**

## 附录：契约文件—实现文件—测试文件对照

| 契约文件 | 实现文件 | 测试文件 |
|---|---|---|
| `src/shared/artifact-types.ts` | `src/agent-host/artifacts/types/registry.ts`、`types/document.ts`、`types/slides.ts`、`types/sheet.ts`、`types/export.ts`、`types/writes.ts`、`types/capability.ts` | `store.test.ts`、`tools.test.ts` |
| `src/shared/artifacts.ts` | `src/agent-host/artifacts/model.ts`、`store.ts`、`service.ts` | `store.test.ts`、`service.test.ts` |
| `src/shared/artifact-files.ts` | `src/agent-host/artifacts/content.ts`、`src/main/artifacts/files.ts` | `store.test.ts`、`src/main/artifacts/guards.test.ts` |
| `src/shared/artifact-page.ts` | `src/main/artifacts/files.ts`、`src/main/artifacts/protocol.ts` | `src/main/artifacts/policy.test.ts` |
| `src/shared/artifact-comments.ts` | `src/agent-host/artifacts/store.ts`、`src/agent-host/threads/db.ts` | `store.test.ts` |
| `src/shared/artifact-changes.ts` | `src/agent-host/artifacts/store.ts` | `store.test.ts` |
| `src/shared/artifact-links.ts` | `src/agent-host/artifacts/store.ts` | `artifact-links.test.ts` |
| `src/shared/artifact-document.ts` | `src/agent-host/artifacts/types/document.ts` | `store.test.ts` |
| `src/shared/artifact-slides.ts` | `src/agent-host/artifacts/types/slides.ts`、`types/pptx.ts`、`types/pptx-import.ts` | `tools.test.ts` |
| `src/shared/artifact-sheet.ts` | `src/agent-host/artifacts/types/sheet.ts`、`types/xlsx.ts`、`types/xlsx-parts.ts` | `tools.test.ts` |
| `src/shared/canvas-doc.ts` | `src/agent-host/artifacts/store.ts`（`LiveCanvases`）、`src/agent-host/artifacts/pages.ts` | `store.test.ts` |
| `src/shared/artifact-office-file.ts` | `src/agent-host/artifacts/office-summary.ts`、`src/agent-host/artifacts/project-files.ts` | `project-files.test.ts` |
| 导入契约（`artifact-files.ts` 与 `artifacts.ts` 的失败码） | `src/agent-host/artifacts/import.ts`、`types/docx.ts`、`types/docx-import.ts` | `tools.test.ts` |
| 项目文件同步契约（`ArtifactSummary.projectFile`） | `src/agent-host/artifacts/project-files.ts` | `project-files.test.ts` |
| 归属与隔离契约（`owner_account_id`） | `src/agent-host/artifacts/legacy-owners.ts`、`src/agent-host/threads/db.ts` | `account-isolation.test.ts` |
| id 与引用 | `src/agent-host/artifacts/ids.ts`、`src/shared/artifacts.ts` | `store.test.ts` |
| 表结构与迁移 | `src/agent-host/threads/db.ts`、`src/agent-host/threads/store.ts` | `src/agent-host/threads/db.test.ts`、`src/agent-host/threads/store.test.ts` |
| 内容缓存与缩略图 | `src/main/artifacts/content-cache.ts`、`src/main/artifacts/thumbnails.ts` | `src/main/artifacts/policy.test.ts` |
| 代理工具入口 | `src/agent-host/artifacts/writing.ts`、`src/agent-host/artifacts/service.ts` | `tools.test.ts`、`service.test.ts` |

**本节来源**
- [store.test.ts](file://src/agent-host/artifacts/store.test.ts)
- [service.test.ts](file://src/agent-host/artifacts/service.test.ts)
- [project-files.test.ts](file://src/agent-host/artifacts/project-files.test.ts)
- [tools.test.ts](file://src/agent-host/artifacts/tools.test.ts)
- [account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)
- [artifact-links.test.ts](file://src/shared/artifact-links.test.ts)