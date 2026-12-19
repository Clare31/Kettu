# Artifacts、插件与 Marketplace 契约

<cite>
**本文引用的文件**
- [artifacts.ts](file://src/shared/artifacts.ts)
- [artifact-types.ts](file://src/shared/artifact-types.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [artifact-policy.ts](file://src/shared/artifact-policy.ts)
- [artifact-page.ts](file://src/shared/artifact-page.ts)
- [artifact-canvas.ts](file://src/shared/artifact-canvas.ts)
- [artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [artifact-document.ts](file://src/shared/artifact-document.ts)
- [artifact-slides.ts](file://src/shared/artifact-slides.ts)
- [artifact-sheet.ts](file://src/shared/artifact-sheet.ts)
- [artifact-office-file.ts](file://src/shared/artifact-office-file.ts)
- [artifact-links.ts](file://src/shared/artifact-links.ts)
- [plugins.ts](file://src/shared/plugins.ts)
- [plugin-views.ts](file://src/shared/plugin-views.ts)
- [plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)
- [plugin-refs.ts](file://src/shared/plugin-refs.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [plugins.ts（插件宿主）](file://src/plugin-host/plugins.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [marketplace.ts](file://src/shared/marketplace.ts)
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [mcp-terminal.ts](file://src/shared/mcp-terminal.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [external-mcp.ts](file://src/shared/external-mcp.ts)
- [mcp-command.ts](file://src/shared/mcp-command.ts)
- [mcp-fingerprint.ts](file://src/shared/mcp-fingerprint.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [完整示例](#完整示例)
7. [边界声明](#边界声明)
8. [依赖分析](#依赖分析)
9. [性能考量](#性能考量)
10. [常见问题与故障排查](#常见问题与故障排查)
11. [结论](#结论)
12. [附录：常量速查](#附录常量速查)

## 引言

Kettu 的扩展能力分成三条彼此独立、又共用同一套共享契约的通道：

- **Artifacts（成品）**：一种本地保存的、带版本的内容单元，可以是网页、画布、文档、幻灯片或表格。它既是智能体写作的产物，也是用户浏览、评论、编辑与导出的对象。
- **插件**：遵循 Agent Plugins 格式的包，安装一次后其技能、MCP 服务器、命令、角色、工作流、主题、视图、频道等条目可被所有智能体使用。插件脚本运行在独立插件宿主进程的隔离引擎中。
- **Marketplace 与 MCP**：插件的来源与应用内 MCP 服务器的发现、检查、安装、切换与恢复，包含终端计划与漂移检测、外部 MCP 状态与工具变更审阅。

本文的目标是把这三类契约的**标识规则、数据形状、限制、权限与状态机**讲清楚，并给出两个可直接照做的扩展路径。文中所有契约常量与类型均来自 `src/shared` 下的共享模块；它们被主进程、渲染进程、智能体宿主与插件宿主共同引用，因此改动一处即会同时影响四个进程的行为。

契约的共同设计原则是：**只信任可校验的形状，不信任写入者的自述**。文件路径要逐段校验，变更要由内容比较得出，权限要按声明与用户同意双重判定，跨进程消息一律先解析再分发。

## 项目结构

契约代码集中在共享层，运行时分布在插件宿主，界面与进程集成在各自的目录：

```mermaid
graph TB
  subgraph "共享契约 src/shared"
    A1["artifacts.ts 与 artifact-*.ts"]
    A2["plugins.ts 与 plugin-*.ts"]
    A3["marketplace.ts 与 mcp-*.ts"]
  end
  subgraph "宿主 src"
    B1["agent-host 智能体宿主"]
    B2["plugin-host 插件宿主"]
    B3["main 主进程"]
    B4["preload 桥"]
    B5["renderer 渲染进程"]
  end
  subgraph "脚本 API"
    C1["packages/plugin-api"]
  end
  A1 --> B1
  A2 --> B1
  A3 --> B1
  A1 --> B3
  A2 --> B2
  B1 --> B2
  B2 --> C1
  B3 --> B4
  B4 --> B5
```

**图表源码**
- [artifacts.ts:1-25](file://src/shared/artifacts.ts#L1-L25)
- [plugins.ts:11-45](file://src/shared/plugins.ts#L11-L45)
- [plugin-host.ts:1-30](file://src/shared/plugin-host.ts#L1-L30)

三条通道的文件分工如下：

| 目录或文件 | 职责 |
|---|---|
| `src/shared/artifacts.ts` | 成品标识、引用、导入结果、摘要、内容、版本、缩略图与冲突状态 |
| `src/shared/artifact-*.ts` | 类型定义、文件策略、CSP 与沙箱、页面服务、画布、变更、评论、文档、幻灯片、表格、Office 文件、链接 |
| `src/shared/plugins.ts` | 插件标识与格式、权限、设置、工具、清单内容、安装计划、已安装状态 |
| `src/shared/plugin-*.ts` | 视图、频道、Bot 频道、主题、引用（链接与提及）、插件宿主消息、流总线 |
| `src/shared/marketplace.ts` | Marketplace 条目（MarketServer/MarketSkill）与 MCP 规格 |
| `src/shared/mcp-*.ts` | 发现与检查、终端计划与漂移、切换与恢复、外部状态、命令与指纹 |
| `src/plugin-host/*` | 插件宿主进程、引擎、白名单宿主函数、环境与启动 |
| `packages/plugin-api/index.d.ts` | 插件脚本可见的 API 类型声明 |

**本节源码**
- [artifacts.ts:1-25](file://src/shared/artifacts.ts#L1-L25)
- [plugins.ts:1-45](file://src/shared/plugins.ts#L1-L45)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

## 核心组件

三类契约的核心数据类型可以用一张类图概括。它们全部是纯数据类型或纯函数，不持有运行时状态，因此可以安全地被各进程复用。

```mermaid
classDiagram
    class ArtifactSummary {
        +string id
        +string title
        +string project
        +boolean scratch
        +string sessionId
        +number version
        +number pages
        +boolean canvas
        +number files
        +number size
        +number createdAt
        +number updatedAt
        +number deletedAt
        +string[] editing
        +string type
        +number seen
        +string projectFile
        +ArtifactOfficeFile officeFile
    }

    class ArtifactContent {
        +string title
        +number version
        +string html
        +ArtifactFileInfo[] files
        +ArtifactTypeInfo type
        +boolean strict
        +number seen
    }

    class VersionSummary {
        +number version
        +number createdAt
        +string author
        +string note
        +number size
    }

    class ArtifactConsentAsk {
        +string requestId
        +string artifactId
        +string title
        +string project
        +string capability
        +string agent
    }

    class ArtifactConsentRow {
        +string artifactId
        +string title
        +string project
        +string[] capabilities
        +string agent
    }

    class RuntimeMessage {
        +number v
        +string id
        +string kind
        +string cap
        +string op
        +unknown args
    }

    class RuntimeAnswer {
        +number v
        +string id
        +boolean ok
        +unknown value
        +RuntimeError error
        +unknown event
        +boolean done
    }

    class PluginContents {
        +string name
        +string title
        +string version
        +PluginSkill[] skills
        +PluginServer[] servers
        +PluginSetting[] settings
        +PluginTool[] tools
        +PluginViewDecl[] views
        +PluginMentionDecl[] mentions
        +PluginLinkDecl[] links
        +PluginChannelDecl[] channels
        +PluginBotChannelDecl[] botChannels
        +string[] warnings
    }

    class InstalledKettuPlugin {
        +string id
        +boolean development
        +boolean enabled
        +string revision
        +string origin
        +PluginContents contents
        +PluginHeldUpdate held
        +string updateError
        +string scriptState
        +string status
    }

    ArtifactSummary --> ArtifactContent : "打开时加载"
    ArtifactContent --> VersionSummary : "版本列表另取"
    ArtifactConsentAsk --> ArtifactConsentRow : "允许后落账"
    RuntimeMessage --> RuntimeAnswer : "一问一答"
    PluginContents --> InstalledKettuPlugin : "安装后固化"
```

**图表源码**
- [artifacts.ts:86-210](file://src/shared/artifacts.ts#L86-L210)
- [artifact-capabilities.ts:44-100](file://src/shared/artifact-capabilities.ts#L44-L100)
- [artifact-capabilities.ts:155-191](file://src/shared/artifact-capabilities.ts#L155-L191)
- [plugins.ts:409-500](file://src/shared/plugins.ts#L409-L500)
- [plugins.ts:500-560](file://src/shared/plugins.ts#L500-L560)

## 架构总览

三类扩展共享同一条信任边界：**渲染进程只发请求，智能体宿主裁定，主进程提供来源与协议，插件宿主执行脚本**。下图展示请求从页面或插件到实际执行者的路径。

```mermaid
graph TB
  subgraph "渲染进程"
    U1["Artifacts 查看器与画布"]
    U2["插件页、侧栏面板与 Marketplace"]
  end
  subgraph "preload"
    P1["受控 IPC 桥"]
  end
  subgraph "主进程"
    M1["artifact 协议与来源"]
    M2["窗口与 IPC 路由"]
  end
  subgraph "智能体宿主"
    H1["artifacts.* 服务"]
    H2["marketplace 与 MCP 服务"]
    H3["kettu.use 运行时裁定"]
  end
  subgraph "插件宿主"
    X1["引擎容器 每插件一个"]
    X2["白名单宿主函数"]
  end
  subgraph "本地磁盘"
    D1["成品文件与版本"]
    D2["插件包与配置"]
  end
  U1 --> P1
  U2 --> P1
  P1 --> M2
  M2 --> M1
  M1 --> H1
  M2 --> H2
  H1 --> H3
  H1 --> D1
  H2 --> D2
  H2 --> X1
  X1 --> X2
```

**图表源码**
- [artifact-page.ts:1-50](file://src/shared/artifact-page.ts#L1-L50)
- [plugin-host.ts:1-30](file://src/shared/plugin-host.ts#L1-L30)
- [plugins.ts:1-20](file://src/shared/plugins.ts#L1-L20)
- [plugins.ts（插件宿主）](file://src/plugin-host/plugins.ts)

两个关键架构约束：

1. **成品数据全部落在本地**：成品与其版本、评论、备注都是本地文件（工作区根目录或用户数据目录中的 JSON/Markdown），不存在远端存储服务；引用中的 host 前缀只用于区分同一台机器上的不同宿主标识，而不是网络地址。
2. **插件代码永不进入渲染进程**：插件脚本只在插件宿主中运行，渲染进程只拿到结构化数据，由 Kettu 自己的组件绘制。插件对系统的访问必须经过白名单宿主函数。

## 详细组件分析

### Artifacts 契约

#### 标识、引用与标题

成品的标识是 `art_` 加 26 位 Crockford base32（ULID），前 10 位编码创建时间；引用则在标识前加一个可选的 32 位十六进制宿主标识与冒号。

| 常量或函数 | 形态 | 语义 |
|---|---|---|
| `ARTIFACT_ID` | `/^art_[0-9A-HJKMNP-TV-Z]{26}$/` | 成品标识，禁止字母 I、L、O、U |
| `ARTIFACT_REF` | `/^(?:([0-9a-f]{32}):)?(art_...)$/` | 宿主限定引用；前缀可省略 |
| `artifactRef(hostId, id)` | `hostId === null ? id : hostId:id` | 本机成品不加前缀 |
| `parseArtifactRef(ref)` | `{ hostId, id }` 或 `null` | 非字符串、形状不符一律 `null` |
| `ARTIFACT_TITLE_CHARS` | `120` | 标题上限，按码点计数 |
| `NO_SESSION` | `''` | 用户导入成品没有创建会话 |

`hostId` 的语义是"另一台宿主"，而不是远端服务；本机成品的 `hostId` 为 `null`。解析函数只做形状校验，不判断该宿主是否存在——存在性由持有引用的服务自行裁决。

标题长度使用专门的 `longer()` 函数按**码点**计数，而不是 UTF-16 单元，以与 JSON Schema 的 `maxLength` 语义一致；这一点对含 emoji 或中文扩展区字符的标题尤其重要。

**本节源码**
- [artifacts.ts:8-30](file://src/shared/artifacts.ts#L8-L30)
- [artifacts.ts:68-75](file://src/shared/artifacts.ts#L68-L75)

```mermaid
flowchart TD
  A["窗口要引用一个成品"] --> B{"是本机成品?"}
  B -->|是| C["artifactRef(null, id) 得到 art_..."]
  B -->|否| D["artifactRef(hostId, id) 得到 hostId:art_..."]
  C --> E["parseArtifactRef"]
  D --> E
  E --> F{"匹配 ARTIFACT_REF?"}
  F -->|否| G["返回 null，调用方拒绝"]
  F -->|是| H["返回 hostId 与 id"]
  H --> I["服务按 hostId 选择宿主视图"]
```

**图表源码**
- [artifacts.ts:8-25](file://src/shared/artifacts.ts#L8-L25)

#### 导入结果与失败原因

`artifact:import` 向用户索取一个 HTML 文件，或一个含 `index.html` 的文件夹（`ArtifactImportKind` 为 `file` 或 `folder`）。返回值是三种之一：新成品标识、失败原因、或 `null`（用户取消）。

| 失败原因 | 含义 |
|---|---|
| `too_large` | 单个文件或整个导入超过体积限制 |
| `too_many` | 文件数超过一个版本可容纳的数量 |
| `no_index` | 文件夹中没有 `index.html` |
| `bad_canvas` | 画布结构不合法 |
| `bad_name` | 文件名不符合成品路径规则 |
| `not_utf8` | HTML 不是 UTF-8 |
| `unreadable` | 读取失败 |
| `unavailable` | 智能体宿主当前无法接收 |

**本节源码**
- [artifacts.ts:32-54](file://src/shared/artifacts.ts#L32-L54)

#### 内容、版本与文件策略

`ArtifactSummary` 是列表与卡片使用的聚合视图，包含所属项目（或"无项目"的临时目录标志 `scratch`）、展示会话、最新版本号、页数、是否画布、文件数与字节数、创建与更新时间、删除时间、正在编辑的会话、类型、已读版本、同步的项目文件与来源 Office 文件。

`ArtifactContent` 是打开单个版本时取回的内容：标题、版本号、入口页 HTML、文件清单、类型信息、是否严格隔离（`strict`）与已读版本。类型成品（文档、幻灯片、表格）的 `html` 为空，因为它的"页面"是内置查看器；画布文档也可能没有单一入口页。

`VersionSummary` 用于版本列表：版本号、创建时间、作者（会话标识；`null` 代表用户本人）、备注、字节数。`ArtifactFileInfo` 描述版本内单个文件：路径、字节数、服务用的 MIME 类型，以及可选的哈希——同一文件在不同版本中哈希相同，这是变更比较的基础。

`ArtifactSession` 描述"此刻正在使用该成品的会话"：是否编辑、最后动作（`read`/`write`/`draw`/`move`）、焦点（文件、元素起始标签偏移、画布页），以及该轮写入暂扣的内容 `held`。`ArtifactWriting` 则精确到一次工具调用：调用标识、落点、路径、已写文本、被替换文本、是否仍在进行，以及落点的可读名称。`ArtifactPiece` 把"一句改动"定位到画布帧（`frame`）、文档小节（`section`）、幻灯片（`slide`）或整体（`whole`）。

删除的成品在"最近删除"中保留 `ARTIFACT_KEEP_DELETED_MS`（30 天）。若某版本的存储文件已在宿主上消失且无法重新读取，错误数据里的 `reason` 为 `CONTENT_MISSING`（`content_missing`）。

文件策略由 `artifact-files.ts` 统一裁定，宿主、客户端、导出与缩略图共用：

| 常量或规则 | 值 | 说明 |
|---|---|---|
| `ARTIFACT_ENTRY` | `index.html` | 每个版本必有的入口 |
| `ARTIFACT_RESERVED` | `_kettu` | Kettu 自用前缀，成品文件不得使用 |
| `INLINE_FILE_BYTES` | 5 MiB | 工具调用内联写入的单文件上限 |
| `DISK_FILE_BYTES` | 20 MiB | 从磁盘读取的单文件上限 |
| `VERSION_BYTES` | 64 MiB | 一个版本所有文件总量 |
| `VERSION_FILES` | 256 | 一个版本的文件数 |
| `ARTIFACT_PATH_CHARS` | 512 | 路径总长 |
| 单段长度 | 255 | 每段文件名上限 |
| 拒绝字符 | 控制字符与 `\ : * ? " < > |` | 保证在各平台可导出 |
| 段规则 | 非空、非 `.`/`..`、不以点或空格结尾 | 防穿越与跨平台歧义 |

`artifactPathProblem(path)` 返回人类可读的问题描述或 `null`；`caseClash(paths)` 检出仅大小写不同的路径对（大小写不敏感磁盘会把它们合并，因此宁可拒绝）；`artifactFileType(path)` 按扩展名给出 MIME，未知扩展名一律 `application/octet-stream`；`isTextType(type)` 判断是否可当作文本读写；`isHtmlPath(path)` 判断是否 HTML。

**本节源码**
- [artifacts.ts:77-220](file://src/shared/artifacts.ts#L77-L220)
- [artifact-files.ts:1-126](file://src/shared/artifact-files.ts#L1-L126)

#### 类型成品：文档、幻灯片、表格与 Office 摘要

类型成品只有三种：`document`、`slides`、`sheet`。每种都有自己的内容文件与图片目录：

| 类型 | 内容文件 | 格式版本 | 导出格式 | 查看器入口 |
|---|---|---|---|---|
| `document` | `document.md` | 1 | docx、pdf、md | `_kettu/viewer/document` |
| `slides` | `slides.json` | 1 | pptx、pdf | `_kettu/viewer/slides` |
| `sheet` | `workbook.json` | 1 | xlsx、csv、pdf | `_kettu/viewer/sheet` |

图片统一放在 `images/`，文档与幻灯片只接受 png/jpg/jpeg/gif 四种浏览器、Word 与 PowerPoint 都能显示的格式。导出格式通过 `EXPORT_FORMATS`、`EXPORT_EXTENSIONS`、`EXPORT_TYPES` 三张表约束，`isExportFormat(type, value)` 防止界面请求某类型不支持的格式。

`ArtifactTypeInfo` 记录类型名与内容格式版本；`CURRENT_FORMATS` 是新成品写入的版本；`VIEWER_ENTRIES` 保留每个历史格式的查看器入口，使内容无法迁移到新格式的旧成品仍可显示。`viewerPage()` 生成替代入口的页面：它只接受受检的 `base`（形如若干 `../`），把 `ViewerConfig`（类型、格式、版本、入口、语言）写成 `kettu-viewer` JSON 脚本，再加载对应 CSS 与模块脚本。`viewerBase(version)` 给出回到源根的正确相对层级。

文档以 GFM Markdown 解析，`markdownBlocks` 给出顶层块的位置与种类，`blockMarks` 标出列表符号、标题井号、引用符号与任务框这些"不算文字的标记"，`fenceLanguages` 汇总围栏代码语言，`markdownImages` 解析行内与引用式图片并给出所在行。幻灯片以 `slides.json` 描述：9 种版式、亮/暗两套主题、16:9 与 4:3 两种比例，每页可附带备注、手工摆放的 `boxes` 与自由元素 `elements`；`LIMITS` 限制 200 页、标题 200 字、正文 1500 字、每页 12 个要点、每页 60 个元素等。表格以 `workbook.json` 描述：单元格值/公式/样式、按区域应用的格式、列宽行高、合并、冻结窗格、筛选与图表；`SHEET_LIMITS` 限制 64 个工作表、10000 行、256 列、20 万单元格、32767 字文本、8192 字公式、20 个图表等。查看器与导出共用同一解析结果，工作表侧在此之上给出计算后的**工作表结果（SheetResults）**，供网格绘制、公式显示与导出取值。

`ArtifactOfficeFile` 描述"成品由项目里的哪个 Office 文件打开而来"，在摘要中以 `officeFile` 出现；`projectFile` 则记录与项目同步的 Markdown 文件（相对项目根）。两者都可能为 `null`，在旧宿主中可能整个字段缺省。

**本节源码**
- [artifact-types.ts:1-144](file://src/shared/artifact-types.ts#L1-L144)
- [artifact-document.ts:1-134](file://src/shared/artifact-document.ts#L1-L134)
- [artifact-slides.ts:1-200](file://src/shared/artifact-slides.ts#L1-L200)
- [artifact-sheet.ts:1-200](file://src/shared/artifact-sheet.ts#L1-L200)
- [artifact-office-file.ts](file://src/shared/artifact-office-file.ts)

#### 变更：从内容反推，而不是采信写入者

`ArtifactChanges` 是五种互斥形状的联合，按成品形态选择：

| 形状 | 适用 | 内容 |
|---|---|---|
| `frames` | 画布 | 变化的帧（id、名称、文件） |
| `files` | 网页或无法细分的成品 | 变化的路径列表 |
| `sections` | 文档 | 变化的小节、段落与位置 |
| `slides` | 幻灯片 | 变化的页号与标题 |
| `ranges` | 表格 | 按工作表与区域的变更 |

比较算法先算 `changedPaths(before, after)`：它要求两个版本的文件都带哈希，否则返回 `null`（无法比较）；结果顺序为"后一版本中新增或改动"再"前一版本中删除"。随后按优先级判定：若后一版本含画布文档文件，则以帧为单位；若类型为文档且内容文件变化，则比较小节与段落；幻灯片比较页；表格比较单元格区域；都不成立时退回 `files`。

`documentSections(markdown)` 把 Markdown 切成"标题 + 其后内容"的小节，标题 slug 重复时追加 `-1`、`-2`；首个标题之前的文本也作为一节（`heading` 与 `slug` 为 `null`）。`ChangedPassage` 额外给出后一版本中的位置、前一版本中对应位置（`before`）以及可跨版本定位的段落引用，使界面能把新旧文字并排显示。

```mermaid
flowchart TD
  S["比较两个版本"] --> P["changedPaths"]
  P -->|缺哈希| N["返回 null：无法判断"]
  P -->|无变化| N2["返回 null：无变更"]
  P -->|有变化| C["得到变化文件集合"]
  C --> F{"后一版本含画布文档?"}
  F -->|是且帧有变化| RF["frames"]
  F -->|否| T{"类型为文档且内容文件变化?"}
  T -->|是| RS["sections"]
  T -->|否| L{"类型为幻灯片?"}
  L -->|是| RL["slides"]
  L -->|否| B{"类型为表格?"}
  B -->|是| RR["ranges"]
  B -->|否| FF["files"]
```

**图表源码**
- [artifact-changes.ts:1-140](file://src/shared/artifact-changes.ts#L1-L140)
- [artifact-changes.ts:150-210](file://src/shared/artifact-changes.ts#L150-L210)
- [artifact-links.ts](file://src/shared/artifact-links.ts)

#### 评论与锚点

评论以"线程"为单位挂在成品上，独立于版本。标识是 `thr_` 加 ULID；正文上限 4000 字；一个成品最多 1000 个线程，一个线程最多 200 条评论。作者是 `{ person, session }`：`session` 为 `null` 表示人写的，非 `null` 表示该人的智能体代写。

`CommentAnchor` 是评论指向的位置：

- `version`：偏移量所属版本；新版本会移动它，或把它标为 `missing`；
- `path`：元素所在的 HTML 文件；
- `page`：画布页的阅读顺序序号与名称，单页时为 `null`；
- `offset`：元素起始标签在文件中的偏移，页面本身或脚本生成的元素为 `null`；
- `tag`：元素标签名；
- `text`：元素文本开头，仅作展示；
- `missing`：新版本中找不到匹配元素，线程停留在页面上。

锚点中的文本与页面信息来自页面自报，属于**可能为假的数据**，因此契约要求只以纯文本展示，永不作为 HTML 注入。

辅助判定函数把"待发送""未发送草稿""已有历史""已答复"区分开：`isPending` 表示线程打开且自用户最后一句话后未发送；`isCommentUnsent` 优先使用每条评论自己的 `sentAt`，旧宿主没有该字段时退回"最后一条评论"的启发式；`hasThreadHistory` 判断线程是否已与智能体共享过内容；`isAnswered` 判断除首条外是否有智能体回复。

**本节源码**
- [artifact-comments.ts:1-99](file://src/shared/artifact-comments.ts#L1-L99)

#### 画布

画布状态与事件只为"正在被编辑的画布"服务：

- `CanvasState`：最新版本号、宿主已应用变更的序号 `seq`、当前文档 `doc`（旧画布或非画布为 `null`）、是否旧格式 `legacy`。
- `CanvasEvent`：客户端提交的操作按宿主应用顺序回放（带 `client` 与 `clientSeq` 供发送者去重），或在别处产生新版本后直接下发整份文档与版本号。
- `CanvasOp`：操作的具体形状由画布文档模块定义，契约只负责按序传输与序号对齐。
- `CANVAS_SPLIT_NOTE`：旧画布第一次被修改时拆分为画布格式的版本备注，客户端据此识别迁移。

```mermaid
sequenceDiagram
  participant A as "客户端 A"
  participant H as "智能体宿主"
  participant B as "客户端 B"
  A->>H: 请求 artifacts.canvas
  H-->>A: CanvasState 版本 序号 文档 是否旧格式
  A->>H: 提交一批操作
  H->>H: 应用操作并使序号加一
  H-->>A: CanvasEvent 带 client 与 clientSeq
  H-->>B: CanvasEvent 带新序号
  B->>H: 发现版本来自别处
  H-->>B: CanvasEvent 下发整份文档与新版本
```

**图表源码**
- [artifact-canvas.ts:1-33](file://src/shared/artifact-canvas.ts#L1-L33)

#### 页面运行时与能力白名单

页面通过 `kettu.use` 请求能力。契约把"版本声明了什么"与"用户同意了什么"分开：

- `DECLARED_CAPABILITIES`：`db`、`files`、`sample`。版本只能声明这三者；`parseDeclaration` 去重、排序，并对未知项返回问题描述。
- `CONSENT_CAPABILITIES`：`files`、`sample`。只有这两项需要用户逐成品同意；`db` 不需要同意，但仍必须声明。
- `isStrictDeclaration`：声明中含 `files` 或 `sample` 时返回真。原因是页面若能读外部内容，就可能把读到的内容拼进 CDN URL 带出去，因此必须切断外部加载。
- `RUNTIME_VERSION` 为 1，`RUNTIME_VERSIONS` 为 `[1]`；`RUNTIME_PATH` 为 `/_kettu/v1`；单条消息上限 `RUNTIME_MESSAGE_BYTES` 为 8 MiB。

运行时消息与应答：

| 类型 | 形状 | 说明 |
|---|---|---|
| `use` | `{ v, id, kind:'use', cap }` | 申请能力，成功返回可用的 `ops` |
| `call` | `{ v, id, kind:'call', cap, op, args }` | 一次性调用 |
| `stream` | `{ v, id, kind:'stream', cap, op, args }` | 流式调用，多个 `event` 后以 `done` 结束 |
| `cancel` | `{ v, id, kind:'cancel' }` | 取消 |
| 成功 | `{ v, id, ok:true, value }` | 结果 |
| 失败 | `{ v, id, ok:false, error }` | 错误码与说明 |
| 事件 | `{ v, id, event }` | 流中的一个事件 |
| 结束 | `{ v, id, done:true }` | 流结束 |

错误码共九个：`not_declared`、`not_allowed`、`unsupported`、`invalid`、`too_large`、`rate_limited`、`conflict`、`not_found`、`failed`。`parseRuntimeMessage` 只校验形状（版本为正整数、消息 id 符合 `[A-Za-z0-9_.:-]{1,64}`、能力名符合 `[a-z][a-z0-9_]{0,31}`、操作名符合 `[a-z][A-Za-z0-9_]{0,31}`），"这个版本还答不答"由宿主决定。`isLastAnswer` 用于判断非流应答已结束；`isRuntimeAnswer` 供主进程与 Web 客户端中继时二次校验。

同意流程由 `ArtifactConsentAsk` 承载：请求标识、成品标识、标题、项目、能力、以及 `sample` 能力使用的智能体。用户允许后写入 `ArtifactConsentRow`：成品、标题、项目、已允许能力列表、当前可回答 `sample` 的智能体（无则 `null`）。设置页的"成品权限"列表直接读取这些行。

```mermaid
sequenceDiagram
  participant P as "页面运行时"
  participant H as "kettu.use 裁定"
  participant C as "客户端同意界面"
  participant R as "主进程与 Web 中继"
  P->>R: postMessage 能力请求
  R->>H: 转发到 RUNTIME_PATH
  H->>H: 解析消息并核对声明
  alt 未声明该能力
    H-->>P: not_declared
  else 需要同意且尚未同意
    H->>C: ArtifactConsentAsk
    C-->>H: 允许或拒绝
    H-->>P: not_allowed 或 UseValue
  else db 能力
    H-->>P: UseValue 含可用操作
  end
  P->>H: call 或 stream
  H-->>P: RuntimeAnswer 结果 事件 或错误
```

**图表源码**
- [artifact-capabilities.ts:44-150](file://src/shared/artifact-capabilities.ts#L44-L150)
- [artifact-capabilities.ts:155-191](file://src/shared/artifact-capabilities.ts#L155-L191)

**能力白名单与主进程来源策略的关系**：白名单决定"页面能问什么"，来源策略决定"页面在哪跑、能加载什么"。两者的连接点是声明：

1. 声明含 `files` 或 `sample` 时，宿主以严格模式提供页面：CSP 去掉所有 CDN，只留自身源、`data:` 与 `blob:`，使读到的外部内容无法经 URL 外泄；Web 客户端对应使用 `strict` 沙箱外壳。
2. 声明只有 `db` 时，页面仍可用 CDN，但 `kettu.use` 只开放数据库操作；`files`/`sample` 的调用会被判为 `not_declared`。
3. 无论声明如何，`ARTIFACT_PERMISSIONS_POLICY` 一律禁用摄像头、麦克风、定位、屏幕捕获、USB、串口、HID、蓝牙、MIDI、支付、剪贴板读写与全屏。
4. 运行时路径只存在于成品自身源上；`parseServed` 会拒绝 `_kettu` 下除查看器之外的任何路径，因此页面无法借保留路径访问别的东西。

**本节源码**
- [artifact-capabilities.ts:1-42](file://src/shared/artifact-capabilities.ts#L1-L42)
- [artifact-policy.ts:1-70](file://src/shared/artifact-policy.ts#L1-L70)

#### 策略、沙箱与阻止事件

页面策略在三层生效，每层的"阻止"表现不同：

| 层 | 机制 | 阻止表现 |
|---|---|---|
| 页面策略层 | `ARTIFACT_CSP` / `ARTIFACT_STRICT_CSP`、Permissions-Policy、iframe `sandbox` | 浏览器直接拒绝加载或调用，宿主收不到事件 |
| 运行时层 | `parseRuntimeMessage`、声明核对、同意核对 | 返回结构化 `RuntimeError` |
| 安装层 | `PluginPlan.blocked`、MCP 检查结果 | 界面禁用安装按钮并给出原因 |

桌面端的帧沙箱是 `ARTIFACT_FRAME_SANDBOX`：`allow-scripts allow-same-origin allow-forms allow-downloads`——页面可在自身源上运行脚本、可下载，但不弹窗、不移动应用外框、不阻塞于 `alert()`。Web 客户端的帧是 `WEB_ARTIFACT_FRAME_SANDBOX`：去掉 `allow-same-origin`，且宿主以不透明源提供，避免同源越权。

CSP 由 `policy()` 生成：`default-src 'none'`，脚本允许自身、内联、`eval`、`blob:` 与 CDN；样式允许自身、内联与 CDN；字体允许自身、`data:` 与 CDN；图片允许自身、`data:`、`blob:` 与 CDN；媒体允许自身、`data:`、`blob:`；连接允许自身与 CDN；worker 允许自身与 `blob:`；帧只允许自身；表单提交与 `base-uri` 受限。严格版把 CDN 部分置空，其余不变。

Web 客户端另外提供三种沙箱外壳：`default`、`strict`、`viewer`，路径分别是 `/_kettu/frame`、`/_kettu/frame-strict`、`/_kettu/frame-viewer`；查看器静态资源前缀为 `/_kettu/viewer/`。外壳使用 `sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals` 指令与独立 CSP，避免继承宿主页面的策略。外壳页面本身只是引导器：它等待父窗口按 URL 片段中的 nonce 投递组装好的 HTML 与只读虚拟文件系统的 MessagePort，校验来源与 nonce 后才写入文档。

**本节源码**
- [artifact-policy.ts:16-139](file://src/shared/artifact-policy.ts#L16-L139)
- [artifacts.ts:56-66](file://src/shared/artifacts.ts#L56-L66)

#### 页面服务与版本寻址

成品源上的文件按版本寻址：`/_kettu/v/<版本>/<路径>`，路径逐段 URL 编码；入口页所在版本决定相对路径的解析，因此页面内的相对引用自然留在同一版本。`parseServed(pathname, params)` 负责反向解析：

- 必须以 `/` 开头且能正确解码；
- 版本段必须是 `1` 至 9 位正整数；
- `_kettu` 下除查看器前缀外的路径一律拒绝；
- 以 `/` 结尾的路径补 `index.html`；
- 仅入口页接受 `page=<组>.<序>` 查询参数，且只允许一个，组为 0 或正整数，序号为正整数。

`servedHtml` 是唯一改动所服务 HTML 的地方：给每个开始标签打上偏移标记（供评论锚点使用），在页面自身脚本与策略之前注入页面运行时，并在请求单页时追加只显示该页的样式。`withRuntime` 会把运行时脚本插在 doctype 之后（若有），并以 `</` 转义避免 JSON 提前闭合脚本；运行时执行后自行移除脚本节点。`pageStyle` 用受检整数生成 `:nth-child(... of [data-page])` 与 `[data-page-group]` 选择器；`withStyle` 把样式插到 `</head>` 前，没有 head 时插到 `<body>` 前或 doctype 之后。

**本节源码**
- [artifact-page.ts:1-142](file://src/shared/artifact-page.ts#L1-L142)

#### 缩略图

缩略图统一以 1280×800 绘制，四周留 64 像素，最多布局 500 页。`parseThumbnailPart` 接受五种"局部缩略图"请求：画布帧（id 1–64 位 `[A-Za-z0-9_-]`）、幻灯片（1–10000）、整套主题（亮/暗）、工作表页（0–63）、文档小节（slug 由字母、数字、下划线与连字符组成，可带主题），以及 HTML 文件（必须同时通过 `artifactPathProblem` 与 `isHtmlPath`）。对象键的数量与组合被严格限制，多余字段一律判为不合法。`fitThumbnail` 按所有页的包围盒等比缩放并居中。

**本节源码**
- [artifacts.ts:218-300](file://src/shared/artifacts.ts#L218-L300)

#### 冲突状态

当 `artifacts.*` 请求以 `conflict` 失败时，错误数据携带 `ArtifactState`：最新版本号、是否在"最近删除"、被他人改动的文件列表（写操作因基线过期被拒时），以及因智能体正在写入而被暂扣的会话与片段（直接编辑被拒时）。界面据此提示"重新载入""另存为新版本"或"等待该轮结束"。

**本节源码**
- [artifacts.ts:300-324](file://src/shared/artifacts.ts#L300-L324)

### 插件契约

#### 标识、格式与正则约束

插件属于 Agent Plugins 格式，Kettu 自己的内容放在该格式的客户端命名空间 `sh.kettu` 下：清单 `extensions` 中的这一项，以及包内顶层的 `sh.kettu/` 目录。Kettu 只读取 `PLUGIN_FORMAT = 1` 的这一项；脚本可申请的 API 版本为 `PLUGIN_API_VERSIONS = [1]`。

| 常量 | 正则或值 | 用途 |
|---|---|---|
| `PLUGIN_NAMESPACE` | `sh.kettu` | 清单命名空间与目录名 |
| `PLUGIN_FORMAT` | `1` | 唯一读取的清单格式 |
| `PLUGIN_API_VERSIONS` | `[1]` | 脚本可申请的 API 版本 |
| `PLUGIN_ID` | `/^p[0-9a-f]{12}$/` | 已安装插件标识 |
| `PLUGIN_NAME` | `/^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]{0,62}[a-z0-9])?$/` | 格式规定的包名 |
| `PLUGIN_ITEM_NAME` | `/^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,62}[A-Za-z0-9])?$/` | `sh.kettu/` 子目录条目名，也是 `mcp.json` 中服务器名 |
| `PLUGIN_TOKEN` | 标准 UUID 十六进制形式 | 检查与安装之间暂存的包凭证 |
| `PLUGIN_SETTING_KEY` | `/^[a-z][a-zA-Z0-9_]{0,63}$/` | 设置键 |
| `PLUGIN_TOOL_NAME` | `/^[a-z][a-z0-9_]{0,23}$/` | 脚本内工具名 |
| `PLUGIN_TOOL_LISTED` | `/^[a-z0-9_]{1,24}__[a-z][a-z0-9_]{0,23}$/` | Kettu MCP 服务上列出的工具名 |

包名禁止连续 `--` 与 `..`，首尾必须是字母或数字；条目名允许大写与点、下划线、连字符，但首尾同样受限。工具在 MCP 服务上的名字是"插件短名 + `__` + 工具名"，短名由插件名转小写、非字母数字折成下划线、去掉首尾下划线并截到 24 位得到；若为空则用 `plugin`。

`plugin:` 前缀用于宿主设置中的条目标识与"启动者"标识：`pluginItemId(pluginId, name)` 生成 `plugin:<id>:<name>`，`pluginStarter(pluginId)` 生成 `plugin:<id>`，`isPluginStarter` 判断会话的 `startedBy` 是插件而非父会话，`pluginItem` 反向解析并同时校验插件标识与条目名。

**本节源码**
- [plugins.ts:11-90](file://src/shared/plugins.ts#L11-L90)
- [plugins.ts:90-120](file://src/shared/plugins.ts#L90-L120)

#### 清单内容与 `sh.kettu/` 目录约定

`PluginContents` 是"检查包时读到、安装前不运行任何东西"的结果：名称、展示名、描述、版本、作者、主页、仓库、许可证、按语言的标题与描述、声明支持的 Kettu 语义化版本范围、图标（数据 URL）、技能、MCP 服务器，以及命令、角色、工作流、主题、模板五类条目；还有脚本入口与申请的 API 版本、权限、事件、设置、工具、视图、动作、提及、链接、频道、Bot 频道、可移植钩子标志与警告列表。

| `PLUGIN_FOLDERS` | 含义 |
|---|---|
| `commands` | 命令 |
| `roles` | 角色 |
| `workflows` | 工作流 |
| `themes` | 主题 |
| `templates` | 模板 |

每个条目可以是文件，也可以是带该类型自有文件的文件夹；`PluginItem` 记录条目名、可选标题、描述与包内路径。技能以文件夹形式给出（`PluginSkill`），MCP 服务器由 `mcp.json` 声明（`PluginServer`：名称、`stdio`/`streamable-http`/`sse` 类型、命令行或 URL）。脚本只有一个打包好的 JavaScript 文件，`PluginContents.script` 记录入口与申请的 API 版本，没有脚本时为 `null`。

未知清单字段与读不出的条目不会被静默忽略，而是进入 `warnings`，在检查页展示。

```mermaid
graph LR
  M["plugin.json"] --> X["extensions 下的 sh.kettu 格式 1"]
  M --> SK["技能文件夹"]
  M --> MC["mcp.json"]
  X --> V["视图与动作"]
  X --> CH["通知频道与 Bot 频道"]
  X --> TH["sh.kettu/themes 主题"]
  X --> RF["链接与提及声明"]
  X --> ST["设置与工具声明"]
```

**图表源码**
- [plugins.ts:217-260](file://src/shared/plugins.ts#L217-L260)
- [plugins.ts:409-470](file://src/shared/plugins.ts#L409-L470)
- [plugin-views.ts:132-200](file://src/shared/plugin-views.ts#L132-L200)
- [plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)

#### 权限、事件与风险

`PLUGIN_PERMISSIONS` 是固定权限白名单：`sessions.summary`、`tools`、`prompt.attach`、`requests.check`、`sessions.content`、`requests.answer`、`sessions.start`、`bots.bridge`、`network.custom`、`kettu.connector`、`remote.hosts`、`remote.stream`、`remote.forward`。除此之外还允许 `network:<域名>`，域名可带前导 `*.` 表示子域；`isPluginPermission` 校验两者，`networkDomain` 取出域名，`domainCovers` 判断某主机名是否被覆盖（通配只覆盖子域，不覆盖域名本身）。

`PLUGIN_HOOK_EVENTS` 规定清单可声明的 Kettu 事件，以及接收它所需的权限。其中 `session.beforeSend` 与 `session.permissionRequested` 是有返回值、可影响流程的钩子，其余只作通知。

| 事件 | 所需权限 |
|---|---|
| `session.started` | `sessions.summary` |
| `session.beforeSend` | `prompt.attach` |
| `session.permissionRequested` | `requests.check` |
| `session.toolFinished` | `sessions.summary` |
| `session.turnEnded` | `sessions.summary` |
| `session.needsUser` | `sessions.summary` |
| `session.pullRequestChanged` | `sessions.summary` |
| `task.stepStarted` | `sessions.summary` |
| `task.stepEnded` | `sessions.summary` |

风险等级用于同意卡片的着色：

| 权限 | 风险 |
|---|---|
| `sessions.summary`、`tools`、`remote.hosts` | 正常 |
| `prompt.attach`、`requests.check` | 谨慎 |
| `sessions.content`、`requests.answer`、`sessions.start`、`bots.bridge`、`network.custom`、`kettu.connector`、`remote.stream`、`remote.forward` | 高 |

`describePermission` 把权限转成同意卡片所需的三部分：风险、名称文案键、描述文案键，以及填参（网络权限带上按声明原样的域名，含 `*.`）。文案键位于 `plugin.permission.<名称>.name` 与 `.description`，网络权限用 `network` 或 `networkSubdomains`。

**本节源码**
- [plugins.ts:80-145](file://src/shared/plugins.ts#L80-L145)
- [plugins.ts:145-215](file://src/shared/plugins.ts#L145-L215)

#### 设置

设置支持五种类型：`boolean`、`string`、`select`、`secret`、`url`。每条设置可有按语言的标题与描述（`titles`/`descriptions`），`select` 有选项列表，`required: true` 表示插件离开它无法工作。

`effectiveSetting(setting, stored)` 决定"此刻生效的值"：机密永远返回 `null`（值只存在密钥库中）；布尔取存储值、默认值，否则 `false`；文本与 URL 取存储值、默认值，否则空串；选择取合法存储值、合法默认值，否则第一项。存储值只要不符合声明就被忽略，因此清单收紧选项时不会保留非法旧值。`checkSetting` 在写入时校验：机密不能经普通设置写入；布尔必须是布尔；文本不得超过 `PLUGIN_SETTING_CHARS`（2048）；URL 先去空白，不得超过上限，空串允许，非空必须是合法 `http(s)://` 或 `ws(s)://` 且不得内嵌凭据；选择必须是选项之一。

`missingSettings` 找出"必填但为空"的设置：机密看是否已设置，文本与 URL 去空白后为空即缺失。它直接支撑 `PluginState`：未启用为 `off`；脚本因反复崩溃被停用为 `error`；有必填缺失为 `needsSetup`；否则 `ready`。脚本自己设置的状态行不会改变这个判定。

**本节源码**
- [plugins.ts:260-360](file://src/shared/plugins.ts#L260-L360)
- [plugins.ts:560-600](file://src/shared/plugins.ts#L560-L600)

#### 工具与数量上限

插件工具是脚本导出的同名函数：接收一个对象参数，返回智能体阅读的文本。工具的输入结构只支持 JSON Schema 的一个子集：`type` 为 `object`，`properties` 的每项为 `string`、`number`、`integer` 或 `boolean`，可带描述、字符串枚举、最小值与最大值；`required` 列出必填项；`additionalProperties` 固定为 `false`，因此调用不得带多余参数。

| 常量 | 上限 |
|---|---|
| `PLUGIN_TOOL_LIMITS.tools` | 16 个工具 |
| `PLUGIN_TOOL_LIMITS.arguments` | 每个工具 16 个参数 |
| `PLUGIN_TOOL_LIMITS.description` | 1000 字符 |
| `PLUGIN_TOOL_LIMITS.enumValues` | 每个枚举 64 项 |
| `PLUGIN_TOOL_LIMITS.enumChars` | 每个枚举值 200 字符 |
| `PLUGIN_STORAGE_LIMITS.bytes` | 插件自有存储合计 256 KiB |
| `PLUGIN_STORAGE_LIMITS.keys` | 最多 1000 个键 |
| `PLUGIN_STORAGE_LIMITS.keyChars` | 每个键 128 字符 |
| `PLUGIN_SETTING_CHARS` | 文本与 URL 设置 2048 字符 |
| `PLUGIN_SECRET_BYTES` | 机密 8192 字节 |
| `PLUGIN_STATUS_CHARS` | 状态行 120 字符 |

状态行由 `pluginStatusText` 归一：把连续空白与控制字符折成单个空格并去首尾，超过 120 字符抛错，空串视为清除。`toolTrigger(tool)` 生成唤醒令牌 `tool:<名称>`。

**本节源码**
- [plugins.ts:28-60](file://src/shared/plugins.ts#L28-L60)
- [plugins.ts:360-409](file://src/shared/plugins.ts#L360-L409)
- [plugins.ts:600-618](file://src/shared/plugins.ts#L600-L618)

#### 视图、动作与限制

视图格式版本为 `PLUGIN_VIEW_FORMAT = 1`，只增字段，因此 Kettu 会忽略不认识的字段。视图有四种：`list`、`detail`、`form`、`actions`。脚本通过事件回答数据：`view.data` 提供数据，`view.action` 处理视图内动作，`action.run` 执行搜索动作。

`PluginViewDecl` 在清单中声明：标识（`/^[a-z][a-z0-9-]{0,39}$/`）、种类、按语言的标题（至少一种）、可选描述、图标、`pane`（作为侧栏标签打开）与 `page`（只在插件自己的页面显示，不能与 `pane` 同用）。`PluginActionDecl` 声明搜索列出的动作，标题与描述按语言给出，受 `actionLabel` 与 `actionDescription` 长度限制。

唤醒令牌分别是 `view:<id>`（`viewTrigger`）与 `action:<id>`（`actionTrigger`）。图标只能取自 34 个内置名称（如 `alert`、`chart`、`branch`、`rocket`、`tag`），不认识的图标被省略；色调为 `neutral`、`info`、`success`、`warning`、`danger`。

视图内容的限制集中在 `PLUGIN_VIEW_LIMITS`，其中关键项：

| 项 | 上限 | 超限行为 |
|---|---|---|
| `views` | 每插件 16 个视图 | 声明被拒 |
| `searchActions` | 每插件 24 个动作 | 声明被拒 |
| `params` / `paramValue` | 8 个参数 / 每个 200 字符 | 拒绝 |
| `rows` / `rowId` | 200 行 / 128 字符 | 多余行被丢弃并在列表底部说明 |
| `title` / `subtitle` / `end` | 200 / 300 / 40 | 文本被截断 |
| `badges` / `rowActions` | 4 / 4 | 拒绝 |
| `actions` / `actionLabel` / `actionDescription` | 12 / 60 / 200 | 拒绝或截断 |
| `body` | 20000 | 拒绝 |
| `fields` / `formFields` | 50 / 30 | 拒绝 |
| `notice` / `error` | 300 | 截断 |

行内动作可以执行脚本动作，也可以带 `open` 直接跳到同一插件的另一视图（携带参数），后者不触发脚本。动作可标 `primary`（一个视图至多一个）、`destructive` 与确认文案 `confirm`。

**本节源码**
- [plugin-views.ts:8-35](file://src/shared/plugin-views.ts#L8-L35)
- [plugin-views.ts:60-130](file://src/shared/plugin-views.ts#L60-L130)
- [plugin-views.ts:132-200](file://src/shared/plugin-views.ts#L132-L200)

#### 频道、Bot 频道、主题、链接与提及

- **通知频道**：`PluginChannelDecl` 与 `PluginNoticeKind` 定义插件可发送的通知类别；用户在某频道启用哪些类别记录在已安装插件的 `channelKinds` 中，按频道 id 存一组类别。
- **Bot 频道**：`PluginBotChannelDecl` 声明双向频道；其中的自定义 URL 必须通过 `customUrlOrigin` 校验（协议与来源合法、不得内嵌凭据），与设置中的 URL 规则一致。
- **主题**：`sh.kettu/themes` 下的条目，与命令、角色、工作流、模板同属可被其他功能直接读取的资源；`PluginResource` 为它们补上插件标识、插件名、插件对象与宿主上的文件路径，命令名需由插件名限定。
- **链接**：`PluginLinkDecl` 声明"回复中的哪类链接应被绘制成引用"，渲染进程据此把文本链接升级为可点击的引用卡片。
- **提及**：`PluginMentionDecl` 声明编辑器 `@` 菜单的来源；没有 `prompt.attach` 权限时该声明为空，也就是说提及不是纯展示功能，而是需要权限的写入输入通道。

**本节源码**
- [plugins.ts:409-470](file://src/shared/plugins.ts#L409-L470)
- [plugins.ts:600-618](file://src/shared/plugins.ts#L600-L618)
- [plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [plugin-refs.ts](file://src/shared/plugin-refs.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)

#### 安装、更新与已安装状态

安装来源有三种：本地文件夹（开发时使用，带 `plugin.json`）、GitHub 仓库或其子文件夹、Kettu Marketplace 的条目（按当前版本）。检查阶段产出 `PluginPlan`：暂存凭证 `token`、来源、`contents`、将替换的已安装插件、`blocked`（安装按钮为何不可用）、被跳过的技能 `skipped`（同名技能已被其他来源占用）。此时没有任何内容被安装、也没有任何脚本运行。

已安装插件 `InstalledKettuPlugin` 记录：标识、来源、是否开发态、是否启用、安装与更新时间、提交或列表版本、来源串（Marketplace 为 `@<发布者>/<slug>`）、清单内容、已保留的技能/服务器/工作流标识、回滚所需的上一版本、暂扣更新 `held`、最近一次检查更新的错误、被跳过的技能、各设置当前值、已设置的机密键（只记键不记值）、各频道启用的类别、脚本状态、状态行以及工具分发给哪些智能体。

更新不是自动应用的：新版本若新增脚本或申请更多权限，会进入 `PluginHeldUpdate`（版本、修订、是否含脚本、新增权限、全部声明权限、发现时间），等待用户确认。`pluginViewRevision(plugin)` 把 `updatedAt`、启用状态、设置值、已设置机密键拼成指纹，使视图在设置变更后刷新——即使旧宿主没有因设置变更而更新 `updatedAt`。

**本节源码**
- [plugins.ts:470-540](file://src/shared/plugins.ts#L470-L540)
- [plugins.ts:540-560](file://src/shared/plugins.ts#L540-L560)

#### 插件宿主消息与生命周期

插件宿主是独立进程，每个插件在自己的引擎中运行，只有智能体宿主通过一个端口与它通信。契约中的时限与限额：

| 常量 | 值 | 含义 |
|---|---|---|
| `PLUGIN_CALL_DEADLINE_MS` | 2000 | 一次进入脚本的执行时限 |
| `PLUGIN_BEFORE_SEND_DEADLINE_MS` | 500 | 消息即将发送、权限即将展示等不可久等路径 |
| `PLUGIN_ANSWER_TIMEOUT_MS` | 30 秒 | 等待宿主函数答案的总时长 |
| `PLUGIN_DOWNLOAD_TIMEOUT_MS` | 60 秒 | 下载未指定超时时的默认值 |
| `PLUGIN_INBOX_SEND_WAIT_MS` | 120 秒 | 流式投递的等待上限 |
| 网络等待上限 | 65 秒 | 由请求自身超时加余量推出，不超过此值 |
| `PLUGIN_MEMORY_LIMIT_BYTES` | 64 MiB | 单插件内存 |
| `PLUGIN_STACK_LIMIT_BYTES` | 256 KiB | 调用栈 |
| `PLUGIN_MESSAGE_LIMIT_CHARS` | 1 MiB | 单次跨沙箱 JSON |
| `PLUGIN_SYNC_MESSAGE_LIMIT_CHARS` | 3 MiB | 同步后端钩子载荷 |
| `PLUGIN_SCRIPT_LIMIT_BYTES` | 8 MiB | 脚本体积 |
| `PLUGIN_PENDING_LIMIT` | 256 | 同时挂起的定时器与未答调用 |
| `PLUGIN_LOG_LINE_CHARS` | 8 KiB | 单条日志 |
| `PLUGIN_CRASH_LIMIT` / `PLUGIN_CRASH_WINDOW_MS` | 3 次 / 60 秒 | 超过即停用 |
| `PLUGIN_HOST_IDLE_STOP_MS` | 30 秒 | 无活动插件后进程保留时间 |
| `PLUGIN_HOST_PING_INTERVAL_MS` / `TIMEOUT_MS` | 15 秒 / 10 秒 | 心跳与无响应重启 |

消息分三组：

- **智能体宿主 → 插件宿主**：`activate`（脚本与唤醒令牌）、`call`（函数名、参数、时限类别）、`event`（通知）、`hook`（可返回答案的事件）、`deactivate`、`enable`、`restore`（进程重启后需要保持停用的插件）、`function-result`（宿主函数结果或错误）。
- **插件宿主 → 智能体宿主**：`answer`（成功或 `PluginError`）、`status`（所有插件状态快照）、`function-call`（插件调用宿主不自答的函数）。
- **主进程 → 插件宿主**：`plugin-host:init`（引擎 WASM 路径与本地套接字）、`plugin-host:connect`（随消息传递智能体宿主端口）、`plugin-host:ping`、`plugin-host:shutdown`；反向有 `ready`、`pong`、`stopped`。

`PluginErrorCode` 共十一种：`invalid`、`not_declared`、`not_active`、`disabled`、`crashed`、`timeout`、`too_large`、`unknown_function`、`permission_denied`、`unavailable`、`failed`。它们把"请求本身有问题""没声明唤醒条件""没被唤醒""崩溃太多被停用""本次请求中越限""超时""值过大""没有这个宿主函数""没有该权限""宿主未运行""插件代码抛出异常"逐一区分开，便于界面精确提示。`PluginStatus` 给出每个插件的状态（`idle`/`active`/`disabled`）、窗口内崩溃次数与最后一次崩溃原因（`deadline` 或 `memory`）。

插件脚本的描述 `PluginScript` 含标识、打包后的脚本路径与唤醒列表（事件名、命令名、面板 id、`tool:`、`view:`、`action:`）；`isPluginScript` 在跨进程传递前校验形状。`pluginCallWaitMs(name, args)` 决定等待多久：`remote.inbox.send` 用 120 秒；`network.fetch` 与 `network.download` 取请求中的 `timeoutMs`（下载缺省 60 秒）加 5 秒，并夹在 30 秒与 65 秒之间；其余一律 30 秒。

```mermaid
stateDiagram-v2
    state "空闲" as Idle
    state "已加载" as Active
    state "已停用" as Disabled
    [*] --> Idle
    Idle --> Active : "收到唤醒令牌"
    Active --> Active : "调用 事件 钩子"
    Active --> Idle : "无待处理且空闲超时"
    Active --> Disabled : "窗口内崩溃达上限"
    Disabled --> Active : "用户重新启用"
```

**图表源码**
- [plugin-host.ts:4-32](file://src/shared/plugin-host.ts#L4-L32)
- [plugin-host.ts:60-113](file://src/shared/plugin-host.ts#L60-L113)
- [plugin-host.ts:115-160](file://src/shared/plugin-host.ts#L115-L160)
- [plugin-host.ts:160-189](file://src/shared/plugin-host.ts#L160-L189)

插件宿主自身由若干模块组成：`start.ts` 负责启动与端口交接，`environment.ts` 为每个插件准备受限运行环境，`engine.ts` 提供 WebAssembly 引擎与内存/栈边界，`plugins.ts` 载入清单、脚本与视图声明并维护插件状态，`host-functions.ts` 实现白名单宿主函数并执行权限判定。脚本 API 的可见类型由 `packages/plugin-api/index.d.ts` 给出。

**本节源码**
- [plugins.ts（插件宿主）](file://src/plugin-host/plugins.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

### Marketplace 与 MCP 契约

#### 列表、发现与检查

Marketplace 的条目分为服务器与技能两类：`MarketServer` 描述可安装的 MCP 服务器（来源、连接方式与展示信息），`MarketSkill` 描述可安装的技能包；两者安装后分别转成 `McpSpec`（服务器规格）与插件/技能条目。插件的 `PluginSource` 也能直接指向 Marketplace 列表（`kind: 'kettu'` 带列表 id），安装时以列表当前版本为修订号，来源串为 `@<发布者>/<slug>`。

发现与检查由 `McpDiscovery` 与 `McpCheck` 承担：前者描述"发现了什么"（候选项及其来源），后者描述"检查结论"（能否安装、为何不能、与现状的差异）。检查不只校验形状，还比较工具声明与已有状态，因此工具集合的变化会成为需要用户审阅的差异，而不是静默覆盖。

**本节源码**
- [marketplace.ts](file://src/shared/marketplace.ts)
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [plugins.ts:217-240](file://src/shared/plugins.ts#L217-L240)

#### 安装计划、终端计划与漂移

安装分两步：先形成安装计划，再落地。`McpTerminalPlan` 描述计划在终端要执行的命令序列及其预期结果；实际执行时若环境与计划不符（例如已有同名服务器、版本或命令不同、配置文件被手工改动），即为漂移（`Drift`）。偏离计划（`OffPlan`）描述"当前实际做法不在计划内"的情况，需要重新规划或由用户显式确认，而不是继续按旧计划执行。

技能侧对应的是 Skill 终端行：每一步命令与其输出各成一行，界面按行展示安装进度与失败原因，便于用户判断停在哪一步。

**本节源码**
- [mcp-terminal.ts](file://src/shared/mcp-terminal.ts)
- [mcp-command.ts](file://src/shared/mcp-command.ts)
- [marketplace.ts](file://src/shared/marketplace.ts)

#### 切换与恢复、外部 MCP 状态

`McpSwitchTarget` 描述要切换到的目标（某服务器或某组配置），`McpRestore` 描述如何回到切换前的状态。切换只在目标通过检查后执行，并保留恢复信息；恢复是显式动作，不会因为应用重启而自动发生。

`external-mcp.ts` 负责"外部 MCP 状态"：Kettu 之外配置或运行的 MCP 服务器，其存在、可达性与配置来源需要单独呈现，不能与 Kettu 自己管理的服务器混为一谈。

**本节源码**
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [external-mcp.ts](file://src/shared/external-mcp.ts)

#### 安全约束与状态机

安装与连接的安全约束是硬性的：只接受 HTTPS 端点（本机回环除外），安装前对包内容计算校验和/指纹并与发现结果比对（`mcp-fingerprint.ts`），不一致即拒绝；服务器声明的工具在安装后发生变化时必须先审阅再应用。

```mermaid
stateDiagram-v2
    state "已发现" as Discovered
    state "已检查" as Checked
    state "待确认" as Pending
    state "已安装" as Installed
    state "已连接" as Connected
    state "已停用" as Cancelled
    state "漂移" as Drift
    state "已恢复" as Restored
    [*] --> Discovered
    Discovered --> Checked : "检查通过"
    Discovered --> Cancelled : "HTTPS 或校验和不符"
    Checked --> Pending : "生成安装计划"
    Pending --> Installed : "用户确认"
    Pending --> Cancelled : "用户取消"
    Installed --> Connected : "连接并握手"
    Connected --> Installed : "断开"
    Installed --> Drift : "现状与计划不符"
    Drift --> Pending : "重新规划"
    Connected --> Restored : "按恢复信息回到上一目标"
```

**图表源码**
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [mcp-terminal.ts](file://src/shared/mcp-terminal.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [mcp-fingerprint.ts](file://src/shared/mcp-fingerprint.ts)

## 完整示例

以下两个示例只描述契约层面的改动点与顺序，不给出代码。

### 示例一：新增一种 Artifact 运行时能力 `export`

目标：让成品页面在用户同意后，把自身当前版本的文件导出到用户选择的文件夹。

1. **能力名**：`export`。它符合能力名正则 `^[a-z][a-z0-9_]{0,31}$`，并加入 `DECLARED_CAPABILITIES`；由于它会向成品之外写数据，同时加入 `CONSENT_CAPABILITIES`，使 `isConsentCapability` 认识它。
2. **请求与应答类型**：沿用现有协议，不新增消息种类。`use` 成功后返回的 `UseValue.ops` 列出三个操作：`pick`（选择目标文件夹）、`save`（写入一个文件）、`state`（查询剩余容量）。请求仍走 `call`/`stream`/`cancel`；单条消息不得超过 `RUNTIME_MESSAGE_BYTES`；错误复用 `not_allowed`、`too_large`、`invalid`、`conflict`、`failed`、`unsupported`。
3. **同意行**：`ArtifactConsentAsk.capability` 的类型从两项扩为三项，`ArtifactConsentRow.capabilities` 记录 `export`；`sample` 专用的 `agent` 字段在 `export` 上恒为 `null`。同意卡片文案需要与既有权限文案并列，展示"可把成品文件写入你选择的文件夹"。
4. **调度与策略**：在 `kettu.use` 的裁定处新增 `export` 分支，先核对声明，再核对同意行，然后按操作分发；`pick` 只允许一次并返回受检的文件夹句柄，`save` 的路径必须通过 `artifactPathProblem`，字节数受 `INLINE_FILE_BYTES` 与单次调用上限约束；`isStrictDeclaration` 不因 `export` 改变，因为它不回读外部内容，CSP 仍由 `files`/`sample` 决定；`ARTIFACT_PERMISSIONS_POLICY` 与帧沙箱不需要改动。
5. **viewer 调用**：页面先 `kettu.use('export')` 取 `ops`，在用户手势后调用 `pick`，再按文件清单逐个 `save`；每个应答用 `isLastAnswer` 判断是否结束；旧宿主返回 `not_declared` 时页面隐藏导出入口，实现降级。
6. **注册点**：`artifact-capabilities.ts`（能力与同意清单）、智能体宿主的运行时裁定与操作实现、主进程的成品协议中继、渲染进程的同意界面与"成品权限"列表、Web 客户端的中继校验（`isRuntimeAnswer`）。协议版本 `RUNTIME_VERSIONS` 保持 `[1]`：新增操作不破坏旧页面，只有消息形状变化才需要升版本。

**本节源码**
- [artifact-capabilities.ts:1-42](file://src/shared/artifact-capabilities.ts#L1-L42)
- [artifact-capabilities.ts:44-150](file://src/shared/artifact-capabilities.ts#L44-L150)
- [artifact-capabilities.ts:155-191](file://src/shared/artifact-capabilities.ts#L155-L191)
- [artifact-files.ts:28-55](file://src/shared/artifact-files.ts#L28-L55)
- [artifact-policy.ts:32-44](file://src/shared/artifact-policy.ts#L32-L44)

```mermaid
flowchart TD
  A["清单声明加入 export"] --> B["页面 use 得到 pick save state"]
  B --> C{"用户已同意?"}
  C -->|否| D["发送 ArtifactConsentAsk"]
  D -->|拒绝| E["not_allowed，页面隐藏入口"]
  D -->|允许| F["写入 ArtifactConsentRow"]
  C -->|是| F
  F --> G["pick 选择文件夹"]
  G --> H["save 逐个写入文件"]
  H --> I["校验路径与体积后返回 RuntimeAnswer"]
```

**图表源码**
- [artifact-capabilities.ts:1-42](file://src/shared/artifact-capabilities.ts#L1-L42)
- [artifact-capabilities.ts:155-191](file://src/shared/artifact-capabilities.ts#L155-L191)
- [artifact-files.ts:28-55](file://src/shared/artifact-files.ts#L28-L55)

### 示例二：新增插件视图 `release-notes` 并在宿主注册

目标：插件在侧栏增加一个"发布说明"面板，按版本列出条目。

1. **清单声明**：在 `extensions` 的 `sh.kettu` 项中加入一个视图：`id` 为 `release-notes`（符合 `^[a-z][a-z0-9-]{0,39}$`），`kind` 为 `detail`，`title` 至少给出一种语言（建议 `en` 与 `zh-CN`），`icon` 取内置名称如 `tag`，`pane: true` 使其成为侧栏标签。注意 `pane` 与 `page` 互斥；若只想在插件自己的页面显示，则用 `page: true`。
2. **脚本侧**：监听 `view.data`，当被问及 `release-notes` 时返回 `detail` 结构（正文不超过 `PLUGIN_VIEW_LIMITS.body`，徽章不超过 4 个，行内动作不超过 4 个）；按钮走 `view.action`。脚本的激活列表加入 `view:release-notes`，宿主才会为打开该视图唤醒它。
3. **宿主注册**：插件宿主载入清单时解析 `views` 并放入 `PluginContents.views`；打开视图时以 `viewTrigger('release-notes')` 唤醒脚本，经 `host-functions.ts` 的白名单通道取数据，数据按 `PLUGIN_VIEW_LIMITS` 校验、截断或拒绝。渲染进程只按 `kind` 选择内置组件绘制，`pane` 决定挂到侧栏标签，`page` 决定只在插件页出现。
4. **刷新与状态**：视图若依赖插件设置，使用 `pluginViewRevision` 作为指纹，设置值或机密集合变化时自动重取；插件处于 `needsSetup` 时，视图应提示补齐必填设置，而不是展示空数据。
5. **失败处理**：数据超限时宿主返回 `invalid` 或 `too_large`；图标名不在白名单时被省略；视图 id 或参数键不符合正则时，该声明在校验阶段即被拒绝，不会进入已安装内容。

```mermaid
sequenceDiagram
  participant U as "用户"
  participant R as "渲染进程视图注册表"
  participant H as "插件宿主"
  participant S as "插件脚本"
  U->>R: 打开侧栏面板
  R->>H: 请求该视图的数据
  H->>H: 解析清单中的视图声明
  H->>S: 以 view:release-notes 唤醒
  S-->>H: 返回 detail 数据
  H->>H: 按限制校验与截断
  H-->>R: 结构化数据
  R-->>U: 用内置组件绘制
```

**图表源码**
- [plugin-views.ts:60-130](file://src/shared/plugin-views.ts#L60-L130)
- [plugin-views.ts:132-200](file://src/shared/plugin-views.ts#L132-L200)
- [plugins.ts（插件宿主）](file://src/plugin-host/plugins.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [plugins.ts:560-600](file://src/shared/plugins.ts#L560-L600)

## 边界声明

- **本文不描述已移除的插件管理方法**。宿主中由 `REMOVED_PLUGIN_METHODS` 明确列出的旧管理接口不属于现行契约；脚本与界面都不得调用它们，文档也不为其提供用法。
- **插件脚本只能经白名单宿主函数访问系统**。脚本无法直接读文件、起进程或联网；它只能调用插件宿主提供的函数，而每个函数都要求相应权限，未声明的函数名返回 `unknown_function`，缺权限返回 `permission_denied`。
- **成品数据全部在本地**。成品、版本、评论与备注是本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录；引用中的宿主前缀只区分宿主标识，不是网络地址，也不存在远端成品服务。
- **插件来源有限且显式**。只有本地文件夹、GitHub 仓库或子目录、Marketplace 列表三种；Marketplace 安装按列表当前版本固定修订号，来源串为 `@<发布者>/<slug>`。
- **运行时能力不是任意 RPC**。页面能用的能力与操作由版本声明、用户同意与宿主实现三者共同决定；未声明即 `not_declared`，未同意即 `not_allowed`，宿主未实现即 `unsupported`。

**本节源码**
- [plugin-host.ts:60-113](file://src/shared/plugin-host.ts#L60-L113)
- [plugins.ts:217-240](file://src/shared/plugins.ts#L217-L240)
- [artifact-capabilities.ts:1-42](file://src/shared/artifact-capabilities.ts#L1-L42)

## 依赖分析

共享契约是依赖图的根：它不导入任何进程模块，只依赖少量第三方解析器（Markdown 解析）与同层模块。因此主进程、渲染进程、智能体宿主与插件宿主都能安全引用它。

```mermaid
graph LR
  A["artifacts.ts"] --> B["artifact-types.ts"]
  A --> C["artifact-files.ts"]
  A --> D["artifact-links.ts"]
  A --> E["artifact-office-file.ts"]
  F["artifact-changes.ts"] --> G["artifact-document.ts"]
  F --> H["artifact-sheet.ts"]
  F --> I["artifact-slides.ts"]
  F --> D
  J["artifact-page.ts"] --> C
  J --> K["artifact-source.ts"]
  J --> B
  L["plugins.ts"] --> M["plugin-views.ts"]
  L --> N["plugin-channels.ts"]
  L --> O["plugin-bot-channels.ts"]
  L --> P["plugin-refs.ts"]
  L --> Q["marketplace.ts"]
  R["plugin-host.ts"] --> S["插件宿主进程"]
  R --> T["智能体宿主"]
```

**图表源码**
- [artifacts.ts:1-6](file://src/shared/artifacts.ts#L1-L6)
- [artifact-changes.ts:1-10](file://src/shared/artifact-changes.ts#L1-L10)
- [artifact-page.ts:1-10](file://src/shared/artifact-page.ts#L1-L10)
- [plugins.ts:3-9](file://src/shared/plugins.ts#L3-L9)
- [plugin-host.ts:1-2](file://src/shared/plugin-host.ts#L1-L2)

耦合方向是单向的：契约不感知进程，进程之间只通过消息类型（`AgentToPluginHost`、`PluginHostToAgent`、`MainToPluginHost`）与请求路径（`kettu.use`）交互；界面依赖的类型均可在共享层找到，不需要跨层导入实现。

**本节源码**
- [plugin-host.ts:115-160](file://src/shared/plugin-host.ts#L115-L160)
- [plugins.ts:1-20](file://src/shared/plugins.ts#L1-L20)

## 性能考量

- **变更比较只读必要文件**：`compareVersions` 先由哈希筛出变化文件，只在类型内容文件确实变化时才解析 Markdown、幻灯片或工作簿；缺哈希时直接放弃细粒度比较，避免把整份内容读进内存做不可靠的推断。
- **画布走操作增量**：客户端提交操作，宿主按序应用并广播，避免每次编辑下发整份文档；只有版本来自别处时才下发整份文档。
- **缩略图有硬上限**：500 页、1280×800、留白 64，`fitThumbnail` 一次遍历求包围盒，复杂度线性。
- **解析成本受内容上限约束**：Markdown 用 GFM 解析器逐块遍历；表格限制 20 万单元格、幻灯片限制 200 页、文档图片仅四种格式，避免恶意或误写内容拖垮解析。
- **插件运行时严格配额定**：单次调用 2 秒、消息 1 MiB、脚本 8 MiB、内存 64 MiB、栈 256 KiB、挂起 256；网络等待最多 65 秒；崩溃 3 次/60 秒即停用，避免一个插件拖慢整个宿主。
- **空闲回收与心跳**：无活动插件 30 秒后进程退出；15 秒心跳、10 秒无响应即重启，降低僵死进程长期占用资源的风险。
- **视图指纹避免全量刷新**：`pluginViewRevision` 只拼装四个字段，设置或机密变化时精确触发重取，不必重扫全部插件。

**本节源码**
- [artifact-changes.ts:96-140](file://src/shared/artifact-changes.ts#L96-L140)
- [artifacts.ts:218-260](file://src/shared/artifacts.ts#L218-L260)
- [plugin-host.ts:4-32](file://src/shared/plugin-host.ts#L4-L32)
- [plugins.ts:560-600](file://src/shared/plugins.ts#L560-L600)

## 常见问题与故障排查

### 问题一：标识正则不匹配导致安装失败

**现象**：检查阶段就失败，或安装按钮一直不可用，提示清单字段不合法。

**排查顺序**：

1. 插件包名必须匹配 `PLUGIN_NAME`：只能小写字母、数字、`-`、`.`，首尾必须是字母或数字，不能出现 `--` 或 `..`。
2. `sh.kettu/` 下的条目名必须匹配 `PLUGIN_ITEM_NAME`：允许大写与 `._-`，但首尾必须是字母或数字，总长不超过 64。
3. 已安装插件标识是 `p` 加 12 位小写十六进制，不能自造。
4. 暂存凭证必须是标准 UUID 形式；手工构造的 token 会被判为无效。
5. 成品标识是 `art_` 加 26 位 Crockford base32，禁止出现 I、L、O、U；评论线程是 `thr_` 加同样的 26 位。
6. 视图 id 必须匹配 `^[a-z][a-z0-9-]{0,39}$`；工具名必须匹配 `^[a-z][a-z0-9_]{0,23}$`。

**本节源码**
- [plugins.ts:17-45](file://src/shared/plugins.ts#L17-L45)
- [artifacts.ts:8-25](file://src/shared/artifacts.ts#L8-L25)
- [artifact-comments.ts:11-12](file://src/shared/artifact-comments.ts#L11-L12)
- [plugin-views.ts:60-90](file://src/shared/plugin-views.ts#L60-L90)

### 问题二：Artifact 引用跨 Host 冲突

**现象**：两个宿主上出现相同成品标识，打开时串台，或评论/编辑落到错误对象。

**原因与处理**：

- 本机成品引用不带前缀，只有"另一个宿主"才加 `hostId:`；生成引用时必须用 `artifactRef(hostId, id)`，不能自行拼接或剥离前缀。
- `parseArtifactRef` 只返回形状合法的引用；`hostId` 为 `null` 表示本机，绝不能把 `null` 当成"未知"而回退到默认宿主。
- 缓存与去重键必须使用完整引用（宿主 + id），只按 id 去重会把两个宿主的成品合并。

**本节源码**
- [artifacts.ts:8-25](file://src/shared/artifacts.ts#L8-L25)

### 问题三：插件超限

**现象**：安装被拒、工具调用被拒、设置保存失败或脚本被停用。

**对应上限**：

| 症状 | 检查项 |
|---|---|
| 工具未出现在列表中 | 工具数超过 16、参数超过 16、描述超过 1000 字符、枚举超过 64 项或单项超过 200 字符 |
| 存储写入失败 | 合计超过 256 KiB、键超过 1000 个、单键超过 128 字符 |
| 设置保存失败 | 文本或 URL 超过 2048 字符；URL 不是合法 `http(s)`/`ws(s)` 或含凭据 |
| 机密保存失败 | 超过 8192 字节 |
| 状态行不显示 | 超过 120 字符或含换行/控制字符（会被折叠，超长则抛错） |
| 调用超时或被停用 | 单次调用超过 2 秒、消息超过 1 MiB、内存超过 64 MiB、60 秒内崩溃 3 次 |

**本节源码**
- [plugins.ts:28-60](file://src/shared/plugins.ts#L28-L60)
- [plugins.ts:260-360](file://src/shared/plugins.ts#L260-L360)
- [plugin-host.ts:4-32](file://src/shared/plugin-host.ts#L4-L32)

### 问题四：MCP 终端计划漂移未提示

**现象**：按计划执行后配置与预期不符，或安装了却连不上。

**原因与处理**：

- 计划与现状不一致时会产生 `Drift`；若实际动作不在计划内（`OffPlan`），必须重新规划并让用户确认，不能沿用旧计划继续执行。
- 安装前应完成 `McpCheck`：HTTPS、指纹/校验和、工具声明差异都要通过；工具集合变化必须走审阅。
- 切换与恢复是显式动作：`McpSwitchTarget` 记录目标，`McpRestore` 记录回退信息；不要假设重启会自动恢复。
- 若服务器来自 Kettu 之外，先看 `external-mcp.ts` 给出的外部状态，再判断是否是本应用管理范围内的配置。

**本节源码**
- [mcp-terminal.ts](file://src/shared/mcp-terminal.ts)
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [external-mcp.ts](file://src/shared/external-mcp.ts)

### 其他常见错误码

| 错误码 | 出现位置 | 含义与处理 |
|---|---|---|
| `not_declared` | 运行时、插件宿主 | 版本未声明该能力，或清单未声明唤醒条件；补声明或隐藏入口 |
| `not_allowed` | 运行时 | 用户未同意；引导至同意卡片 |
| `unsupported` | 运行时 | 宿主未实现该操作；降级 |
| `invalid` / `too_large` | 运行时、插件宿主 | 形状或体积不合法；按限制裁剪 |
| `rate_limited` | 运行时 | 调用过频；退避重试 |
| `conflict` | 运行时、成品服务 | 版本或写入冲突；读 `ArtifactState` 后重载或另存 |
| `content_missing` | 成品错误数据 | 版本文件已从宿主消失；不可恢复，提示重新生成 |
| `not_active` / `disabled` / `crashed` | 插件宿主 | 未唤醒、被停用或本次请求越限；检查触发与限额 |
| `unknown_function` / `permission_denied` | 插件宿主 | 宿主函数不在白名单或缺权限 |
| `unavailable` | 插件宿主、导入 | 宿主未运行；等待或重启 |
| `failed` | 插件宿主 | 插件自身代码抛错；查看日志行 |

**本节源码**
- [artifact-capabilities.ts:72-150](file://src/shared/artifact-capabilities.ts#L72-L150)
- [plugin-host.ts:60-113](file://src/shared/plugin-host.ts#L60-L113)
- [artifacts.ts:77-84](file://src/shared/artifacts.ts#L77-L84)
- [artifacts.ts:300-324](file://src/shared/artifacts.ts#L300-L324)

## 结论

三类扩展契约的共同点是"先校验、再执行"：标识与引用有严格正则，文件路径逐段检查，变更由内容比较得出，能力先声明再同意，插件先检查再安装，MCP 先规划再执行。它们的分工也很清晰——共享层只定义形状，智能体宿主做裁定与状态管理，主进程提供来源与协议，插件宿主在独立引擎中执行脚本。

理解这四条边界，就能安全地扩展系统：

1. 想给成品页面新能力，改 `artifact-capabilities.ts` 的声明与同意清单，并在宿主裁定处实现操作；不要绕过 `kettu.use`。
2. 想给插件加界面，只声明数据形状与视图，绘制交给 Kettu 自己的组件；脚本永远不进入渲染进程。
3. 想接入新服务器或技能，走发现、检查、计划、确认、安装、连接的状态机；漂移必须重新规划。
4. 任何新字段都应保持向后兼容：旧宿主缺字段时按缺省处理，新宿主遇到旧页面时以错误码降级，而不是崩溃。

**本节源码**
- [artifact-capabilities.ts:1-42](file://src/shared/artifact-capabilities.ts#L1-L42)
- [plugins.ts:11-45](file://src/shared/plugins.ts#L11-L45)
- [plugin-host.ts:160-189](file://src/shared/plugin-host.ts#L160-L189)

## 附录：常量速查

### Artifacts 常量

| 常量 | 值 |
|---|---|
| `ARTIFACT_TITLE_CHARS` | 120 |
| `NO_SESSION` | 空串 |
| `ARTIFACT_KEEP_DELETED_MS` | 30 天 |
| `CONTENT_MISSING` | `content_missing` |
| `THUMBNAIL_WIDTH` / `HEIGHT` | 1280 / 800 |
| `THUMBNAIL_INSET` | 64 |
| `THUMBNAIL_PAGES` | 500 |
| `ARTIFACT_ENTRY` | `index.html` |
| `ARTIFACT_RESERVED` | `_kettu` |
| `INLINE_FILE_BYTES` | 5 MiB |
| `DISK_FILE_BYTES` | 20 MiB |
| `VERSION_BYTES` | 64 MiB |
| `VERSION_FILES` | 256 |
| `ARTIFACT_PATH_CHARS` | 512 |
| `COMMENT_CHARS` | 4000 |
| `THREADS_PER_ARTIFACT` | 1000 |
| `COMMENTS_PER_THREAD` | 200 |
| `RUNTIME_VERSION` | 1 |
| `RUNTIME_PATH` | `/_kettu/v1` |
| `RUNTIME_MESSAGE_BYTES` | 8 MiB |

### 插件常量

| 常量 | 值 |
|---|---|
| `PLUGIN_NAMESPACE` | `sh.kettu` |
| `PLUGIN_FORMAT` | 1 |
| `PLUGIN_API_VERSIONS` | `[1]` |
| `PLUGIN_SETTING_CHARS` | 2048 |
| `PLUGIN_SECRET_BYTES` | 8192 |
| `PLUGIN_STATUS_CHARS` | 120 |
| `PLUGIN_TOOL_LIMITS.tools` | 16 |
| `PLUGIN_TOOL_LIMITS.arguments` | 16 |
| `PLUGIN_STORAGE_LIMITS.bytes` | 256 KiB |
| `PLUGIN_CALL_DEADLINE_MS` | 2000 |
| `PLUGIN_BEFORE_SEND_DEADLINE_MS` | 500 |
| `PLUGIN_ANSWER_TIMEOUT_MS` | 30000 |
| `PLUGIN_MEMORY_LIMIT_BYTES` | 64 MiB |
| `PLUGIN_MESSAGE_LIMIT_CHARS` | 1 MiB |
| `PLUGIN_CRASH_LIMIT` | 3 |
| `PLUGIN_CRASH_WINDOW_MS` | 60000 |

**本节源码**
- [artifacts.ts:27-30](file://src/shared/artifacts.ts#L27-L30)
- [artifacts.ts:77-84](file://src/shared/artifacts.ts#L77-L84)
- [artifacts.ts:218-230](file://src/shared/artifacts.ts#L218-L230)
- [artifact-files.ts:1-18](file://src/shared/artifact-files.ts#L1-L18)
- [artifact-comments.ts:4-12](file://src/shared/artifact-comments.ts#L4-L12)
- [artifact-capabilities.ts:6-18](file://src/shared/artifact-capabilities.ts#L6-L18)
- [plugins.ts:11-45](file://src/shared/plugins.ts#L11-L45)
- [plugin-host.ts:4-32](file://src/shared/plugin-host.ts#L4-L32)