# Artifacts 平台：类型、版本、运行时与查看器

<cite>
**本文引用的文件**
- [src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [src/agent-host/artifacts/tools.ts](file://src/agent-host/artifacts/tools.ts)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/artifacts/model.ts](file://src/agent-host/artifacts/model.ts)
- [src/agent-host/artifacts/entries.ts](file://src/agent-host/artifacts/entries.ts)
- [src/agent-host/artifacts/writing.ts](file://src/agent-host/artifacts/writing.ts)
- [src/agent-host/artifacts/content.ts](file://src/agent-host/artifacts/content.ts)
- [src/agent-host/artifacts/pages.ts](file://src/agent-host/artifacts/pages.ts)
- [src/agent-host/artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [src/agent-host/artifacts/live-canvas.ts](file://src/agent-host/artifacts/live-canvas.ts)
- [src/agent-host/artifacts/ids.ts](file://src/agent-host/artifacts/ids.ts)
- [src/agent-host/artifacts/office-summary.ts](file://src/agent-host/artifacts/office-summary.ts)
- [src/agent-host/artifacts/plugin-templates.ts](file://src/agent-host/artifacts/plugin-templates.ts)
- [src/agent-host/artifacts/sources.ts](file://src/agent-host/artifacts/sources.ts)
- [src/agent-host/artifacts/element-edit.ts](file://src/agent-host/artifacts/element-edit.ts)
- [src/agent-host/artifacts/account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)
- [src/agent-host/artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [src/agent-host/artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [src/agent-host/artifacts/runtime/calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [src/agent-host/artifacts/runtime/files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [src/agent-host/artifacts/runtime/db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [src/agent-host/artifacts/runtime/data.ts](file://src/agent-host/artifacts/runtime/data.ts)
- [src/agent-host/artifacts/types/registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [src/agent-host/artifacts/types/document.ts](file://src/agent-host/artifacts/types/document.ts)
- [src/agent-host/artifacts/types/slides.ts](file://src/agent-host/artifacts/types/slides.ts)
- [src/agent-host/artifacts/types/sheet.ts](file://src/agent-host/artifacts/types/sheet.ts)
- [src/agent-host/artifacts/types/export.ts](file://src/agent-host/artifacts/types/export.ts)
- [src/agent-host/artifacts/types/docx.ts](file://src/agent-host/artifacts/types/docx.ts)
- [src/agent-host/artifacts/types/pptx.ts](file://src/agent-host/artifacts/types/pptx.ts)
- [src/agent-host/artifacts/types/xlsx.ts](file://src/agent-host/artifacts/types/xlsx.ts)
- [src/main/artifacts/index.ts](file://src/main/artifacts/index.ts)
- [src/main/artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)
- [src/main/artifacts/origins.ts](file://src/main/artifacts/origins.ts)
- [src/main/artifacts/policy.ts](file://src/main/artifacts/policy.ts)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)
- [src/main/artifacts/runtime.ts](file://src/main/artifacts/runtime.ts)
- [src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)
- [src/main/artifacts/thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [src/main/artifacts/part-thumbnails.ts](file://src/main/artifacts/part-thumbnails.ts)
- [src/main/artifacts/print.ts](file://src/main/artifacts/print.ts)
- [src/main/artifacts/content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [src/main/artifacts/files.ts](file://src/main/artifacts/files.ts)
- [src/main/artifacts/overview.ts](file://src/main/artifacts/overview.ts)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)
- [src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)
- [src/shared/artifact-files.ts](file://src/shared/artifact-files.ts)
- [src/shared/artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [src/shared/canvas-doc.ts](file://src/shared/canvas-doc.ts)
- [src/shared/artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [src/shared/artifact-policy.ts](file://src/shared/artifact-policy.ts)
- [src/shared/artifact-page.ts](file://src/shared/artifact-page.ts)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/renderer/src/features/artifacts/artifact-card.tsx](file://src/renderer/src/features/artifacts/artifact-card.tsx)
- [src/renderer/src/features/artifacts/change-pill.tsx](file://src/renderer/src/features/artifacts/change-pill.tsx)
- [src/renderer/src/features/artifacts/artifact-viewer.tsx](file://src/renderer/src/features/artifacts/artifact-viewer.tsx)
- [src/renderer/src/features/artifacts/viewer-shell.tsx](file://src/renderer/src/features/artifacts/viewer-shell.tsx)
- [src/renderer/src/features/artifacts/viewer-bar.tsx](file://src/renderer/src/features/artifacts/viewer-bar.tsx)
- [src/renderer/src/features/artifacts/viewer-tools.tsx](file://src/renderer/src/features/artifacts/viewer-tools.tsx)
- [src/renderer/src/features/artifacts/artifact-menu.tsx](file://src/renderer/src/features/artifacts/artifact-menu.tsx)
- [src/renderer/src/features/artifacts/comment-pop.tsx](file://src/renderer/src/features/artifacts/comment-pop.tsx)
- [src/renderer/src/features/artifacts/comment-threads.ts](file://src/renderer/src/features/artifacts/comment-threads.ts)
- [src/renderer/src/features/artifacts/use-comments.ts](file://src/renderer/src/features/artifacts/use-comments.ts)
- [src/renderer/src/features/artifacts/version-history.tsx](file://src/renderer/src/features/artifacts/version-history.tsx)
- [src/renderer/src/features/artifacts/use-versions.ts](file://src/renderer/src/features/artifacts/use-versions.ts)
- [src/renderer/src/features/artifacts/export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [src/renderer/src/features/artifacts/compare-dock.tsx](file://src/renderer/src/features/artifacts/compare-dock.tsx)
- [src/renderer/src/features/artifacts/canvas-editor.tsx](file://src/renderer/src/features/artifacts/canvas-editor.tsx)
- [src/renderer/src/features/artifacts/document-sheet.tsx](file://src/renderer/src/features/artifacts/document-sheet.tsx)
- [src/renderer/src/features/artifacts/deck-present.tsx](file://src/renderer/src/features/artifacts/deck-present.tsx)
- [src/renderer/src/features/artifacts/present-stage.tsx](file://src/renderer/src/features/artifacts/present-stage.tsx)
- [src/renderer/src/features/artifacts/workbook-sheet.tsx](file://src/renderer/src/features/artifacts/workbook-sheet.tsx)
- [src/renderer/src/features/artifacts/page-sheet.tsx](file://src/renderer/src/features/artifacts/page-sheet.tsx)
- [src/renderer/src/features/artifacts/artifacts-page.tsx](file://src/renderer/src/features/artifacts/artifacts-page.tsx)
- [src/renderer/src/features/artifacts/side-list.tsx](file://src/renderer/src/features/artifacts/side-list.tsx)
- [src/renderer/src/features/artifacts/artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)
- [src/renderer/src/features/artifacts/consent-dialog.tsx](file://src/renderer/src/features/artifacts/consent-dialog.tsx)
- [src/renderer/src/features/artifacts/window-artifacts.ts](file://src/renderer/src/features/artifacts/window-artifacts.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
</cite>

## 目录

1. [价值与边界](#价值与边界)
2. [入口与界面](#入口与界面)
3. [进程与模块](#进程与模块)
4. [数据模型](#数据模型)
5. [通信接口](#通信接口)
6. [存储说明](#存储说明)
7. [安全概述](#安全概述)
8. [排障](#排障)
9. [附：三列表](#附三列表)

## 价值与边界

Artifacts 是 Agent 产出的**持久化对象**：一个网页（单文件或多文件）、一份文档、一套幻灯片、一张表格、几页画布，以及以 Office/PDF 形式预览与导出的文件。它与会话中的临时附件有本质区别：

- **有身份**：每个 Artifact 拥有独立 id（`art_` 前缀，由 `ids.ts` 生成），标题、所属项目、创建它的会话、创建与更新时间、已读版本、所属账号都记录在 `ArtifactRecord` 中。
- **有版本**：首次创建即版本 1，每次 `update_artifact` 生成一个新版本；旧版本可以 `restore` 为新版本；版本记录作者（写它的会话标题或 `user`）、备注、页数与总字节数。
- **有评论**：评论线程锚定在页面元素或文档段落上，Agent 可读取、回复、标记已解决。
- **可导出、可打印**：类型声明支持的导出格式由类型实现决定，主进程负责装载查看器、执行导出与打印。
- **可与运行时交互**：页面可以通过运行时能力（`kettu.use`）向宿主请求文件、数据库、数据等能力，并受声明与同意机制约束。

**边界**：Artifact 不是会话的附属物。`ArtifactRecord.sessionId` 只记录"由哪个会话创建"，删除会话不会删除 Artifact，也不会删除其历史版本；Artifacts 的列表、版本、评论由独立的存储与 `ArtifactStore` 维护。所有记录（版本文件、评论、缩略图缓存）都落在**本机**：内容文件位于用户数据目录下的内容目录（`artifacts/content/`），列表与元数据由宿主进程的存储维护，**不存在远端服务**。因此本平台的能力边界是"单机持久化 + 本地协议服务 + 本地查看器"，而不是云端协作。

研究类产出（如研究摘要、研究论点、大盘复盘等）可以以 Artifact 形式保存与版本化，但其内容为研究性文本，**不构成投资建议**。

本节来源
- [src/agent-host/artifacts/model.ts:8-58](file://src/agent-host/artifacts/model.ts#L8-L58)
- [src/agent-host/artifacts/ids.ts](file://src/agent-host/artifacts/ids.ts)
- [src/agent-host/artifacts/store.ts:1-10](file://src/agent-host/artifacts/store.ts#L1-L10)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)

## 入口与界面

Artifacts 在界面层有四个入口，对应四种使用场景：会话内的成果卡片、统一的 Artifacts 面板、独立查看器窗口、以及页面运行时的同意对话框。

### 会话内的 Artifact 卡片与变更提示

Agent 每次成功写入都会在调用它的会话线程中留下一条 `artifact` 条目（`entries.ts`）。条目携带 `artifactId`、`title`、动作（`create` / `update` / `restore` / `delete`）、版本号与 `writes` 计数。同一次对话中对同一 Artifact 的连续写入会**合并到同一条条目**，只把 `version` 与 `writes` 递增，因此界面不会刷出大量重复卡片。

渲染层由 `artifact-card.tsx` 负责卡片主体，`change-pill.tsx` 展示"这一版改了什么"的变更提示；卡片内部按类型呈现：`document-sheet.tsx`（文档）、`deck-present.tsx` 与 `present-stage.tsx`（幻灯片与放映）、`workbook-sheet.tsx`（表格）、`page-sheet.tsx`（网页）。

### Artifacts 侧边面板

`artifacts-page.tsx` 是统一的 Artifacts 列表页，`side-list.tsx` 提供侧边列表与筛选。列表数据来自宿主的 `list` 调用（按项目范围、最新在前、排除"最近删除"），并叠加主进程 `overview.ts` 提供的概览信息。

### 独立查看器窗口

查看器由 `artifact-viewer.tsx` 与 `viewer-shell.tsx` 组成外壳，`viewer-bar.tsx` 提供顶部栏，`viewer-tools.tsx` 提供工具区。独立窗口的入口是 `window-artifacts.ts`，它与 `artifact-host.ts` 一起把渲染层与主进程的查看器装载（`src/main/artifacts/viewers.ts`）对接。查看器加载的构建产物由 `vite.viewers.config.mts` 单独构建。

### 评论与批注

用户在页面或文档上框选后，`comment-pop.tsx` 弹出评论浮层，把选区变成锚点；`use-comments.ts` 拉取与刷新线程，`comment-threads.ts` 维护线程的本地状态。锚点既可以是 HTML 文件中某个元素的偏移与起始文本，也可以是文档中的段落锚点。

### 版本切换与对比

`version-history.tsx` 展示版本列表（版本号、时间、作者、备注、大小），`use-versions.ts` 负责读取与切换；`compare-dock.tsx` 提供版本对比视图。切换版本时查看器重新指向目标版本的内容。

### 导出菜单

`artifact-menu.tsx` 是卡片与查看器的操作菜单（重命名、删除、导出等），`export-button.tsx` 直接触发导出；两者最终调用主进程的导出入口，由类型实现产出目标格式。

### 页面运行时的同意

当页面通过运行时请求超出默认范围的能力时，`consent-dialog.tsx` 在渲染层弹出同意对话框，等待用户决定后再把结果回传宿主。

图表来源
- [src/agent-host/artifacts/entries.ts:132-177](file://src/agent-host/artifacts/entries.ts#L132-L177)
- [src/renderer/src/features/artifacts/artifact-card.tsx](file://src/renderer/src/features/artifacts/artifact-card.tsx)
- [src/renderer/src/features/artifacts/viewer-shell.tsx](file://src/renderer/src/features/artifacts/viewer-shell.tsx)
- [src/renderer/src/features/artifacts/version-history.tsx](file://src/renderer/src/features/artifacts/version-history.tsx)

本节来源
- [src/renderer/src/features/artifacts/artifact-card.tsx](file://src/renderer/src/features/artifacts/artifact-card.tsx)
- [src/renderer/src/features/artifacts/change-pill.tsx](file://src/renderer/src/features/artifacts/change-pill.tsx)
- [src/renderer/src/features/artifacts/artifact-viewer.tsx](file://src/renderer/src/features/artifacts/artifact-viewer.tsx)
- [src/renderer/src/features/artifacts/viewer-bar.tsx](file://src/renderer/src/features/artifacts/viewer-bar.tsx)
- [src/renderer/src/features/artifacts/viewer-tools.tsx](file://src/renderer/src/features/artifacts/viewer-tools.tsx)
- [src/renderer/src/features/artifacts/artifact-menu.tsx](file://src/renderer/src/features/artifacts/artifact-menu.tsx)
- [src/renderer/src/features/artifacts/comment-pop.tsx](file://src/renderer/src/features/artifacts/comment-pop.tsx)
- [src/renderer/src/features/artifacts/comment-threads.ts](file://src/renderer/src/features/artifacts/comment-threads.ts)
- [src/renderer/src/features/artifacts/use-comments.ts](file://src/renderer/src/features/artifacts/use-comments.ts)
- [src/renderer/src/features/artifacts/use-versions.ts](file://src/renderer/src/features/artifacts/use-versions.ts)
- [src/renderer/src/features/artifacts/export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [src/renderer/src/features/artifacts/compare-dock.tsx](file://src/renderer/src/features/artifacts/compare-dock.tsx)
- [src/renderer/src/features/artifacts/canvas-editor.tsx](file://src/renderer/src/features/artifacts/canvas-editor.tsx)
- [src/renderer/src/features/artifacts/document-sheet.tsx](file://src/renderer/src/features/artifacts/document-sheet.tsx)
- [src/renderer/src/features/artifacts/deck-present.tsx](file://src/renderer/src/features/artifacts/deck-present.tsx)
- [src/renderer/src/features/artifacts/present-stage.tsx](file://src/renderer/src/features/artifacts/present-stage.tsx)
- [src/renderer/src/features/artifacts/workbook-sheet.tsx](file://src/renderer/src/features/artifacts/workbook-sheet.tsx)
- [src/renderer/src/features/artifacts/page-sheet.tsx](file://src/renderer/src/features/artifacts/page-sheet.tsx)
- [src/renderer/src/features/artifacts/artifacts-page.tsx](file://src/renderer/src/features/artifacts/artifacts-page.tsx)
- [src/renderer/src/features/artifacts/side-list.tsx](file://src/renderer/src/features/artifacts/side-list.tsx)
- [src/renderer/src/features/artifacts/artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)
- [src/renderer/src/features/artifacts/consent-dialog.tsx](file://src/renderer/src/features/artifacts/consent-dialog.tsx)
- [src/renderer/src/features/artifacts/window-artifacts.ts](file://src/renderer/src/features/artifacts/window-artifacts.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)
- [src/main/artifacts/overview.ts](file://src/main/artifacts/overview.ts)

## 进程与模块

Artifacts 横跨三层进程：Agent Host 提供产出与存储服务，主进程提供协议、来源策略、缩略图、打印与查看器装载，渲染层提供卡片、面板与查看器界面，共享层定义两进程都能用的类型与常量。

```mermaid
graph TB
    subgraph S1["Agent Host 进程"]
        A1["artifacts 服务<br/>kettu MCP 工具端点"]
        A2["ArtifactTools<br/>参数校验与限流"]
        A3["ArtifactStore<br/>版本 评论 活动 画布"]
        A4["线程条目<br/>artifact 卡片记录"]
        A5["类型注册表<br/>document slides sheet"]
        A6["运行时能力<br/>dispatcher consent calls"]
    end
    subgraph S2["主进程"]
        M1["Artifacts 总装<br/>协议 守卫 来源"]
        M2["kettu-artifact 协议"]
        M3["内容缓存与文件"]
        M4["缩略图与概览"]
        M5["类型查看器装载"]
        M6["打印与导出"]
    end
    subgraph S3["渲染层"]
        R1["会话内卡片与变更提示"]
        R2["Artifacts 面板与侧列表"]
        R3["独立查看器窗口"]
        R4["评论 版本 导出菜单"]
    end
    subgraph S4["共享层"]
        H1["Artifact 类型与摘要"]
        H2["评论与页面策略常量"]
        H3["画布文档与能力声明"]
    end
    A1 --> A2 --> A3
    A3 --> A4
    A5 --> A3
    A3 --> M1
    A6 --> M1
    M1 --> M2
    M2 --> M3
    M1 --> M4
    M5 --> R3
    M6 --> R3
    A4 --> R1
    A3 --> R2
    R3 --> R4
    H1 --- A3
    H2 --- M1
    H3 --- A5
```

图表来源
- [src/agent-host/artifacts/service.ts:1-6](file://src/agent-host/artifacts/service.ts#L1-L6)
- [src/agent-host/artifacts/store.ts:76-130](file://src/agent-host/artifacts/store.ts#L76-L130)
- [src/main/artifacts/index.ts:120-232](file://src/main/artifacts/index.ts#L120-L232)
- [src/main/artifacts/protocol.ts:42-80](file://src/main/artifacts/protocol.ts#L42-L80)

### Agent Host 的 artifacts 服务

`service.ts` 是 `kettu` MCP 服务器：在 `127.0.0.1` 上以 Streamable HTTP 与 JSON 响应暴露工具，每个接入会话使用自己的令牌（OpenCode 使用其进程与文件夹的令牌），支持有状态会话以推送通知，并为没有会话 id 的直接请求提供无状态回退。工具本身在 `tools.ts` 中声明与实现：13 个工具覆盖创建、读取、更新、列表、删除、版本、类型、评论；调用者上下文由 `Caller` 描述（会话、项目、工作目录、子代理、外部 MCP 客户端），从而限定"能触达哪些 Artifact"。

`store.ts` 是宿主侧的 ArtifactStore：维护观看计数、正在使用该 Artifact 的会话、流式写入位置的推送节流、画布实时文档、版本对比缓存与"最近删除"的定期清理。它的依赖 `ArtifactStoreDeps` 把"列表变了、有新版本、评论变了、已读版本动了、写入位置变了、没人看了、画布变了、账号切换了"这些事件以回调形式交给上层，这就是**宿主事件通知**的接口面。

`elements-edit.ts`（`element-edit.ts`）提供按元素定位的编辑原语，`writing.ts` 把 Agent 正在流式输出的工具参数前缀解析成"写到第几页、第几段、哪个单元格"的位置，供变更提示与视图定位使用。

### 类型实现

类型注册表 `types/registry.ts` 负责加载与校验类型；内置类型实现分别在 `types/document.ts`、`types/slides.ts`、`types/sheet.ts`；导出格式的判定与转换在 `types/export.ts`；Office 文件的读写由 `types/docx.ts`、`types/pptx.ts`、`types/xlsx.ts` 承担；导入路径在 `import.ts`（读取表格与幻灯片文件），Office 摘要预览在 `office-summary.ts`。插件的起手模板由 `plugin-templates.ts` 提供，`list_artifact_types` 会列出这些模板并标注所属插件。

### 主进程的 artifacts 模块

`index.ts` 中的 `Artifacts` 类把以下职责装配在一起：

- **协议**：`protocol.ts` 注册 `kettu-artifact` 自定义协议（标准、安全、支持 fetch、流式、代码缓存），把某个来源上的请求解析为"该 Artifact 的某个版本文件 / 页面消息 / 运行时能力请求"。
- **来源**：`origins.ts` 为每个 Artifact 计算独立来源 id（id 的 SHA-256 前 26 位十六进制），只服务本次运行中已打开的来源，并按窗口计数"打开了几次"。
- **策略与守卫**：`policy.ts` 生成响应头（CSP、Permissions-Policy、同源资源策略、nosniff、no-referrer、no-store），`guards.ts` 负责帧守卫与请求过滤。
- **内容**：`files.ts` 解析版本与文件，`content-cache.ts` 缓存宿主给出的内容结果，`print.ts` 负责打印。
- **缩略图**：`thumbnails.ts` 在自己的分区里渲染缩略图，`part-thumbnails.ts` 处理分片缩略图，`overview.ts` 汇总面板所需的概览。
- **查看器**：`viewers.ts` 装载类型查看器的构建产物。

### 共享层

`shared/artifacts.ts` 定义 `ArtifactSummary`、状态与保留期等常量；`artifact-comments.ts` 定义评论锚点与线程；`artifact-types.ts` 定义类型名、内容入口与查看器前缀；`artifact-files.ts` 定义入口文件名、路径长度与各类字节上限；`artifact-capabilities.ts` 定义运行时版本与可声明能力；`canvas-doc.ts` 定义画布文件与操作；`artifact-changes.ts` 提供版本差异比较；`artifact-policy.ts` 存放 CDN 白名单与 CSP 文本；`artifact-page.ts` 解析被服务的路径；`ipc.ts` 定义打开结果等跨进程类型。

本节来源
- [src/agent-host/artifacts/service.ts:1-6](file://src/agent-host/artifacts/service.ts#L1-L6)
- [src/agent-host/artifacts/tools.ts:100-155](file://src/agent-host/artifacts/tools.ts#L100-L155)
- [src/agent-host/artifacts/store.ts:76-190](file://src/agent-host/artifacts/store.ts#L76-L190)
- [src/agent-host/artifacts/writing.ts:1-120](file://src/agent-host/artifacts/writing.ts#L1-L120)
- [src/agent-host/artifacts/element-edit.ts](file://src/agent-host/artifacts/element-edit.ts)
- [src/agent-host/artifacts/types/registry.ts](file://src/agent-host/artifacts/types/registry.ts)
- [src/agent-host/artifacts/types/document.ts](file://src/agent-host/artifacts/types/document.ts)
- [src/agent-host/artifacts/types/slides.ts](file://src/agent-host/artifacts/types/slides.ts)
- [src/agent-host/artifacts/types/sheet.ts](file://src/agent-host/artifacts/types/sheet.ts)
- [src/agent-host/artifacts/types/export.ts](file://src/agent-host/artifacts/types/export.ts)
- [src/agent-host/artifacts/types/docx.ts](file://src/agent-host/artifacts/types/docx.ts)
- [src/agent-host/artifacts/types/pptx.ts](file://src/agent-host/artifacts/types/pptx.ts)
- [src/agent-host/artifacts/types/xlsx.ts](file://src/agent-host/artifacts/types/xlsx.ts)
- [src/agent-host/artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [src/agent-host/artifacts/office-summary.ts](file://src/agent-host/artifacts/office-summary.ts)
- [src/agent-host/artifacts/plugin-templates.ts](file://src/agent-host/artifacts/plugin-templates.ts)
- [src/main/artifacts/index.ts:120-232](file://src/main/artifacts/index.ts#L120-L232)
- [src/main/artifacts/origins.ts:8-82](file://src/main/artifacts/origins.ts#L8-L82)
- [src/main/artifacts/policy.ts:15-63](file://src/main/artifacts/policy.ts#L15-L63)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)
- [src/main/artifacts/files.ts](file://src/main/artifacts/files.ts)
- [src/main/artifacts/content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [src/main/artifacts/print.ts](file://src/main/artifacts/print.ts)
- [src/main/artifacts/thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [src/main/artifacts/part-thumbnails.ts](file://src/main/artifacts/part-thumbnails.ts)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)
- [src/shared/artifact-files.ts](file://src/shared/artifact-files.ts)
- [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)
- [src/shared/artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [src/shared/artifact-policy.ts](file://src/shared/artifact-policy.ts)
- [src/shared/artifact-page.ts](file://src/shared/artifact-page.ts)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)

## 数据模型

Artifacts 的核心记录由宿主维护，共享层定义其在两进程之间的形状。

```mermaid
erDiagram
    ARTIFACT {
        string id PK
        string project
        string title
        int head
        string sessionId
        int createdAt
        int updatedAt
        int deletedAt
        int seen
        string ownerAccountId
    }
    VERSION {
        int version PK
        int size
        int pages
        string author
        string note
        int createdAt
    }
    FILE_REF {
        string path
        string hash
        int size
    }
    CONTENT {
        string hash PK
        int size
    }
    COMMENT_THREAD {
        string threadId PK
        boolean resolved
        string anchorPath
        string page
    }
    ARTIFACT ||--o{ VERSION : "拥有版本"
    VERSION ||--o{ FILE_REF : "文件清单"
    FILE_REF }o--|| CONTENT : "按内容哈希共享"
    ARTIFACT ||--o{ COMMENT_THREAD : "评论线程"
```

图表来源
- [src/agent-host/artifacts/model.ts:8-58](file://src/agent-host/artifacts/model.ts#L8-L58)
- [src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [src/agent-host/artifacts/content.ts](file://src/agent-host/artifacts/content.ts)

**Artifact 记录**：`id`、所属项目、标题、`head`（最新版本号）、来源会话、创建/更新时间、`deletedAt`（软删除时间，null 表示未删）、`seen`（所有者打开过的最新版本，null 表示尚未打开）、`ownerAccountId`（所属账号，null 表示未登录时创建的纯本地 Artifact）。`seen` 与 `head` 的分离让"有新版本但用户未看"成为一个明确状态。

**版本记录**：版本号、全部文件的总字节 `size`、入口页的页数 `pages`、作者 `author`（会话标题或 `user`）、备注 `note`、创建时间。版本一旦写入即不再变化。

**文件引用**：每个文件记录相对路径 `path`、内容哈希 `hash`、字节数 `size`。同一份字节被多个版本引用时只存一份（版本恢复即"再次共享其文件"）。

**文件变更**：`FileChange` 表示一个路径上的新内容，`data` 为 null 时表示删除该文件。更新请求以 `baseVersion` 为基准，把变更叠加在基准版本的文件清单上。

**摘要**：`StoredSummary` 是存储所知的摘要（`ArtifactSummary` 去掉 `scratch`），`ArtifactListing` 再去掉 `editing`，用于列表；`VersionSummary` 用于版本列表。

**评论**：`CommentThread` 含线程 id、是否已解决、锚点（文件路径、画布页名、元素标签与偏移及起始文本，或文档段落锚点）。锚点指向**最新版本**；若最新版本已无匹配元素，读取评论时会标记为"已消失"。

**标识**：Artifact id 与线程 id 都有固定的模式约束；`ids.ts` 提供生成函数（含 `ulid`），共享层以 `ARTIFACT_ID`、`THREAD_ID` 的正则做校验。

**画布文档**：画布是一份结构化文档，存于固定文件名 `CANVAS_FILE`，可整体解析/序列化，也可按操作（add/set/remove/order）增量修改；操作数、页面数等受 `CANVAS_LIMITS` 约束。

本节来源
- [src/agent-host/artifacts/model.ts:8-120](file://src/agent-host/artifacts/model.ts#L8-L120)
- [src/agent-host/artifacts/ids.ts](file://src/agent-host/artifacts/ids.ts)
- [src/shared/canvas-doc.ts](file://src/shared/canvas-doc.ts)
- [src/shared/artifact-changes.ts](file://src/shared/artifact-changes.ts)
- [src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)

## 通信接口

Artifacts 的通信面可分成四条链路：Agent 到宿主（MCP 工具）、宿主到主进程（事件通知）、主进程到页面（自定义协议）、页面到宿主（运行时能力）。此外还有渲染层与主进程之间的 IPC。

### Agent 到宿主：MCP 工具

每个附加到会话的 Agent 通过自己的令牌访问 `kettu` 服务，调用 13 个工具。写入类工具共享同一套约束：标题长度、备注长度（`NOTE_CHARS`）、单次编辑条数（`EDITS`）、每分钟写入次数（`WRITES_PER_MINUTE`）、读取分片长度（`READ_CHARS` 默认、`MAX_READ_CHARS` 上限）、列表条数（`LIST_LIMIT` / `LIST_DEFAULT`）。工具失败时返回带代码的错误（`not_found`、`deleted`、`conflict`、`edit_not_found`、`too_large`、`invalid`、`rate_limited`），冲突时附带当前状态，便于 Agent 重新读取后重试。

`artifactWrite` 把一次成功的工具调用翻译成线程写入事件：动作、Artifact id、标题、版本号；`writePatch` 再决定是更新本轮的既有条目还是新增一条，从而驱动界面的卡片与变更提示。

```mermaid
sequenceDiagram
    participant Agent as "Agent 会话"
    participant Svc as "artifacts 服务"
    participant Tools as "ArtifactTools"
    participant Store as "ArtifactStore"
    participant Entries as "线程条目"
    participant Main as "主进程 Artifacts"
    participant View as "查看器界面"
    Agent->>Svc: "update_artifact(id, base_version, files/edits)"
    Svc->>Tools: "解析参数与调用者范围"
    Tools->>Store: "write(...)"
    Store->>Store: "校验 base_version 为最新"
    Store->>Store: "写入内容文件并按哈希去重"
    Store-->>Tools: "新版本号"
    Tools->>Entries: "writePatch(动作, 版本)"
    Store-->>Main: "version / versioned 事件"
    Main-->>View: "重新装载该版本内容"
```

图表来源
- [src/agent-host/artifacts/tools.ts:330-749](file://src/agent-host/artifacts/tools.ts#L330-L749)
- [src/agent-host/artifacts/entries.ts:82-177](file://src/agent-host/artifacts/entries.ts#L82-L177)
- [src/agent-host/artifacts/store.ts:76-130](file://src/agent-host/artifacts/store.ts#L76-L130)
- [src/main/artifacts/index.ts:120-200](file://src/main/artifacts/index.ts#L120-L200)

### 宿主到主进程：事件通知

`ArtifactStoreDeps` 是宿主事件通知的全部接口面：列表变化（`changed`）、某个端口关注的版本更新（`version`）、无论是否有人关注的新版本（`versioned`）、活动/观看状态（`activity`）、评论变化（`comments`）、所有者已读版本前移（`seen`）、写入位置移动（`writing`）、最后一个观看者离开（`unwatched`）、画布编辑（`canvas`）、画布静默阈值（`canvasQuietMs`）、账号切换（`accountChanged`）。主进程据此维护缩略图、概览与查看器状态，渲染层据此刷新卡片、面板与查看器。

### 主进程到页面：自定义协议

主进程注册 `kettu-artifact` 方案，页面地址形如 `kettu-artifact://<origin-id>/<path>`。请求处理分三类：

- **版本文件**：等待宿主给出该版本的内容（`CONTENT_WAIT_MS`），成功则连同安全响应头返回文件；超时返回 503。
- **页面消息**：页面汇报"用户选中了某元素"或"页面脚本出错"，经校验与限流后转发给打开了该来源的窗口（事件 `artifact:selected`、`artifact:page-error`）。
- **运行时能力**：命中运行时请求的路径时交给运行时中继处理。

```mermaid
flowchart TD
    Req["页面请求 kettu-artifact 地址"] --> Parse{"parseRequest 成功?"}
    Parse -->|"否"| R404["404 Not found"]
    Parse -->|"是"| Kind{"请求类别"}
    Kind -->|"页面消息"| Msg["校验后转发选中或错误事件"]
    Kind -->|"运行时能力"| RT["转交运行时中继"]
    Kind -->|"版本文件"| Wait["等待宿主给出内容 (2000 ms)"]
    Wait --> Ready{"内容可用?"}
    Ready -->|"是"| Serve["返回文件与安全响应头"]
    Ready -->|"否"| R503["503 稍后重试"]
```

图表来源
- [src/main/artifacts/protocol.ts:31-130](file://src/main/artifacts/protocol.ts#L31-L130)
- [src/main/artifacts/index.ts:186-232](file://src/main/artifacts/index.ts#L186-L232)

### 页面到宿主：运行时能力（kettu.use）

类型查看器与受信任页面可以调用运行时能力。能力声明由版本携带：`DECLARED_CAPABILITIES` 列出可声明项，`RUNTIME_VERSION` 标明运行时版本，`parseDeclaration` 解析声明，`isStrictDeclaration` 判断是否属于严格声明。页面发出的能力请求沿链路传递：主进程协议 → `src/main/artifacts/runtime.ts` 中继 → 宿主的运行时入口 → `runtime/dispatcher.ts` 分派 → 需要时经 `runtime/consent.ts` 征求同意 → 由 `runtime/files-capability.ts`（文件）、`runtime/db-capability.ts`（数据库）、`runtime/data.ts`（数据读写）等能力实现执行 → 结果以 `RuntimeAnswer` 返回页面。能力调用的声明与调用记录都在 `runtime/calls.ts` 的类型约束下。

### 渲染层与主进程：IPC

渲染层通过共享 IPC 类型与主进程交互：打开 Artifact 的结果类型为 `ArtifactOpenResult`，导入文件的结果为 `ArtifactImportResult`，内容读取与导出分别为 `ArtifactContentResult`、`ArtifactExportResult`。主进程主动推送的事件至少包括 `artifact:selected` 与 `artifact:page-error`。

本节来源
- [src/agent-host/artifacts/tools.ts:69-98](file://src/agent-host/artifacts/tools.ts#L69-L98)
- [src/agent-host/artifacts/tools.ts:330-749](file://src/agent-host/artifacts/tools.ts#L330-L749)
- [src/agent-host/artifacts/service.ts:1-6](file://src/agent-host/artifacts/service.ts#L1-L6)
- [src/agent-host/artifacts/store.ts:76-130](file://src/agent-host/artifacts/store.ts#L76-L130)
- [src/agent-host/artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [src/agent-host/artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [src/agent-host/artifacts/runtime/calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [src/agent-host/artifacts/runtime/files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [src/agent-host/artifacts/runtime/db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [src/agent-host/artifacts/runtime/data.ts](file://src/agent-host/artifacts/runtime/data.ts)
- [src/main/artifacts/protocol.ts:31-130](file://src/main/artifacts/protocol.ts#L31-L130)
- [src/main/artifacts/runtime.ts](file://src/main/artifacts/runtime.ts)
- [src/shared/artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [src/main/artifacts/index.ts:120-232](file://src/main/artifacts/index.ts#L120-L232)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)

## 存储说明

### 版本文件与内容目录

一个版本的文件并不整体落盘为压缩包，而是**逐文件按内容哈希存储**：`content.ts` 提供内容路径与版本键的映射，版本的每个文件由 `StoredFile` 记录路径、哈希与大小；内容字节存于内容目录（`artifacts/content/`）。相同字节在不同版本、不同路径之间只保存一份，因此：

- 版本恢复（把旧版本复制为最新）只是登记一套文件引用，不复制字节；
- 新版本只写入变化的文件；
- 彻底删除时，清理"没有任何版本再引用"的文件。

宿主把版本内容告诉主进程后，主进程的 `content-cache.ts` 按"Artifact + 版本"缓存结果，`files.ts` 负责把文件路径解析到内容目录并做边界检查；内容暂时不可用时以 `CONTENT_MISSING` 标记。

### 来源文件与导入

写入时如果工具参数给出的是工作目录中的文件路径（`source`），宿主通过 `sources.ts` 读取该文件的字节并纳入版本，而不是让页面直接访问工作目录。Office 文件通过 `import.ts` 读入为对应类型的内容；预览摘要由 `office-summary.ts` 生成。插件的起手模板（`plugin-templates.ts`）在创建时被复制为初始文件，随后由 Agent 给出的同路径文件覆盖。

### 画布与会话编辑

画布是持续编辑的对象：`live-canvas.ts` 维护"尚未成为版本"的实时画布文档。用户与 Agent 的改动先进入实时文档，在静默超过 `canvasQuietMs` 后合成为新版本；合成时使用的是最新版本状态，因此这些路径被标记为"不参与基准检查"的写入。

### 保留与清理

删除是**软删除**：Artifact 进入"最近删除"并记录 `deletedAt`，保留 30 天，可恢复；`store.ts` 每 24 小时（`PURGE_EVERY_MS`）清理超期项，并删除不再被任何版本引用的内容文件。`purge` 的返回值会报告清理的 Artifact 数与文件数。版本不可变，因此同两个版本之间的差异比较结果可以在进程内缓存（最多保留 `KEPT_CHANGES` 组）；流式写入的位置推送按 `WRITING_EVERY_MS` 节流。

### 缩略图与概览

缩略图不进入内容目录，而由主进程在独立分区（`THUMBNAIL_PARTITION`）中渲染并写入缩略图目录，`part-thumbnails.ts` 处理多分片场景；`overview.ts` 汇总面板需要的统计信息。所有这些产物都是本机缓存，可重建。

本节来源
- [src/agent-host/artifacts/content.ts](file://src/agent-host/artifacts/content.ts)
- [src/agent-host/artifacts/store.ts:47-63](file://src/agent-host/artifacts/store.ts#L47-L63)
- [src/agent-host/artifacts/store.ts:186-190](file://src/agent-host/artifacts/store.ts#L186-L190)
- [src/agent-host/artifacts/sources.ts](file://src/agent-host/artifacts/sources.ts)
- [src/agent-host/artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [src/agent-host/artifacts/office-summary.ts](file://src/agent-host/artifacts/office-summary.ts)
- [src/agent-host/artifacts/plugin-templates.ts](file://src/agent-host/artifacts/plugin-templates.ts)
- [src/agent-host/artifacts/live-canvas.ts](file://src/agent-host/artifacts/live-canvas.ts)
- [src/agent-host/artifacts/pages.ts](file://src/agent-host/artifacts/pages.ts)
- [src/main/artifacts/content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [src/main/artifacts/files.ts](file://src/main/artifacts/files.ts)
- [src/main/artifacts/thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [src/main/artifacts/part-thumbnails.ts](file://src/main/artifacts/part-thumbnails.ts)
- [src/main/artifacts/overview.ts](file://src/main/artifacts/overview.ts)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)

## 安全概述

以下只给出全景，策略细节与能力清单留给安全子篇。

- **来源隔离**：每个 Artifact 拥有一个由 id 哈希得到的独立来源，且主进程只服务本次运行中"已打开"的来源；窗口对来源的"打开"按次计数，页面重新导航时重置。窗口只能对已打开的来源接收选中与错误事件，其他窗口看不到。
- **来源策略**：所有响应带 CSP、Permissions-Policy、`Cross-Origin-Resource-Policy: same-origin`、`nosniff`、`no-referrer`、`no-store`。默认策略允许固定的 CDN 白名单；当最新版本做出严格声明，或页面在本次运行中请求过越界能力，该来源即切换为严格策略，只允许自身来源与 `data:`/`blob:`。
- **双层执行**：请求过滤器与响应头持有同一条线，页面即便绕过 CSP 也会被过滤器拒绝；会话代理把所有非白名单连接导向一个无人监听的本地端口，从而阻断 WebRTC 等不经过请求过滤的通道；DNS 预取在应用启动前关闭，避免页面以 DNS 查询外泄数据。
- **帧守卫与限流**：`guards.ts` 负责帧的守卫与提交超时；页面消息的上报频率受限（选中 20 次/秒、锚点跟踪 70 次/秒、错误 10 次/秒），防止页面淹没窗口。
- **Consent**：页面请求超出默认范围的能力时，宿主通过同意流程（`runtime/consent.ts` 与界面 `consent-dialog.tsx`）取得用户许可，并在运行时调用记录（`runtime/calls.ts`）中留痕。
- **账号隔离**：Artifact 记录 `ownerAccountId`，宿主以账号为界过滤可见性，账号切换时清空本地观看与缓存；`account-isolation.test.ts` 覆盖该行为。
- **内容即数据**：评论锚点文本、页面上的文字都被当作数据而非指令，读取评论的工具描述明确这一点，降低提示注入风险。

本节来源
- [src/main/artifacts/origins.ts:8-82](file://src/main/artifacts/origins.ts#L8-L82)
- [src/main/artifacts/policy.ts:15-63](file://src/main/artifacts/policy.ts#L15-L63)
- [src/main/artifacts/index.ts:41-81](file://src/main/artifacts/index.ts#L41-L81)
- [src/main/artifacts/index.ts:120-232](file://src/main/artifacts/index.ts#L120-L232)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)
- [src/shared/artifact-policy.ts](file://src/shared/artifact-policy.ts)
- [src/agent-host/artifacts/runtime/consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [src/agent-host/artifacts/runtime/calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [src/agent-host/artifacts/account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)
- [src/renderer/src/features/artifacts/consent-dialog.tsx](file://src/renderer/src/features/artifacts/consent-dialog.tsx)
- [src/agent-host/artifacts/tools.ts:674-700](file://src/agent-host/artifacts/tools.ts#L674-L700)

## 排障

### 页面白屏

按链路从内向外排查：

1. **请求是否进入协议**：页面地址必须是 `kettu-artifact://<26 位十六进制来源 id>/...`。来源 id 不合法或该 Artifact 未在本次运行中打开时，协议直接返回 404（"Not found"）。
2. **是否卡在内容等待**：主进程等待宿主给出该版本内容最多 2 000 ms，超时返回 503。若宿主的内容读取失败或尚未就绪，页面就会表现为长时间空白后失败。
3. **是否被策略拦截**：默认策略只允许白名单 CDN；页面一旦进入严格状态（严格声明或请求过越界能力），外部资源全部被拒。检查浏览器控制台是否有 CSP 或请求过滤导致的资源加载失败，优先改为内联资源或改用 `data:`/`blob:`。
4. **是否有页面脚本错误**：页面报错会通过 `artifact:page-error` 上报（限 10 次/秒），查看查看器是否显示错误状态；帧守卫的提交超时也会切断仍等待的帧。
5. **是否缺少内容文件**：内容缓存以 `CONTENT_MISSING` 标记缺失，通常意味着清理逻辑误删或手工改动了内容目录，需要重新写入一版。

### 版本错乱

1. **基准版本过期**：`update_artifact` 以 `base_version` 为基准，只有它不是最新版本"且被写入的文件自那以后变过"时才拒绝，返回 `conflict` 并带上当前状态。正确处理是重新 `read_artifact` 后再提交。
2. **卡片上的版本不是最新**：`head` 与 `seen` 是两个字段；卡片显示的是最新版本，`seen` 只表示用户打开过的最新版本。若界面提示"有新版本"，属正常状态而非错误。
3. **版本恢复看起来"没变"**：`restore` 是把旧版本的文件引用重新登记为新版本，若字节未变则内容相同，只有版本号推进。
4. **画布改动丢失**：画布改动先进入实时文档，静默超过阈值才成为版本；在静默窗口内关窗或切走可能看不到新版本。
5. **对比结果陈旧**：版本对比结果有进程内缓存（最多 200 组），但版本不可变，缓存内容本身不会错；若怀疑，重开查看器即可重新计算。

### 导出失败

1. **格式不被类型支持**：导出格式必须在类型声明的 `exports` 中（`list_artifact_types` 会列出）。对网页类 Artifact 请求文档格式会直接失败。
2. **查看器未就绪**：主进程需要装载类型查看器的构建产物（`viewers.ts` 与 `vite.viewers.config.mts` 的构建输出）。构建缺失或版本不匹配时导出会失败。
3. **表格工作簿序号越界**：多工作表导出需要指定工作表序号，超出 `SHEET_LIMITS` 允许范围会失败。
4. **打印链路**：打印走 `print.ts`，若导出目标为打印/PDF，需确认打印窗口能正常装载同一版本的页面。
5. **运行时结果缺失**：某些导出需要页面运行时先产出结果，再交给主进程转换；运行时被拒绝或超时会导致导出失败。

本节来源
- [src/main/artifacts/protocol.ts:31-130](file://src/main/artifacts/protocol.ts#L31-L130)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)
- [src/main/artifacts/policy.ts:15-63](file://src/main/artifacts/policy.ts#L15-L63)
- [src/main/artifacts/index.ts:186-232](file://src/main/artifacts/index.ts#L186-L232)
- [src/main/artifacts/content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [src/main/artifacts/print.ts](file://src/main/artifacts/print.ts)
- [src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)
- [src/agent-host/artifacts/store.ts:47-63](file://src/agent-host/artifacts/store.ts#L47-L63)
- [src/agent-host/artifacts/tools.ts:426-470](file://src/agent-host/artifacts/tools.ts#L426-L470)

## 附：三列表

### 表一：Artifacts 工具一览

| 工具 | 作用 | 关键约束 |
|---|---|---|
| `create_artifact` | 创建版本 1，返回 id、页数、链接与可定位位置 | 必填标题；给出 `html` 或含入口文件的 `files`；文本单文件至多 5 MiB，`source` 引用文件至多 20 MiB |
| `read_artifact` | 读取指定版本（默认最新）的元数据与某个文件的文本 | 长文分片返回 `next_offset`；默认 100 000 字符，上限 1 000 000；二进制只列出不返回 |
| `update_artifact` | 以 `base_version` 为基准生成新版本 | `files` 增删改、`edits` 文本替换（最多 50 条）、`canvas` 操作、`capabilities` 声明；仅改标题不产生版本 |
| `list_artifacts` | 列出本项目 Artifact，最新在前，排除已删除 | `query` 至多 200 字符；`limit` 1–200，默认 50 |
| `delete_artifact` | 移入"最近删除" | 用户可恢复，保留 30 天后清理 |
| `list_artifact_versions` | 列出版本（版本号、时间、作者、备注、大小） | 最新在前 |
| `restore_artifact_version` | 把旧版本复制为最新版本 | 需给出 `base_version`；共享文件不复制字节 |
| `list_artifact_types` | 列出可创建的类型与插件模板 | 只读 |
| `read_artifact_type` | 返回某类型的写作指南、参考页或模板附加说明 | 只读；创建前应先阅读 |
| `create_artifact_from_type` | 按类型格式校验后创建 | 需 `type` 与标题；可从插件模板起手 |
| `read_comments` | 读取评论线程（含锚点与评论） | 锚点指向最新版本；可选择包含已解决线程 |
| `reply_comment` | 在线程中回复 | 文本长度受评论上限约束 |
| `resolve_comment` | 标记线程已解决 | 幂等 |

### 表二：核心数据记录字段

| 记录 | 字段 | 说明 |
|---|---|---|
| Artifact | `id` | 唯一标识，`art_` 前缀 |
|  | `project` / `title` | 所属项目与展示标题 |
|  | `head` / `seen` | 最新版本号 / 所有者打开过的最新版本 |
|  | `sessionId` | 创建它的会话（仅溯源，不决定生命周期） |
|  | `createdAt` / `updatedAt` / `deletedAt` | 创建、更新、软删除时间 |
|  | `ownerAccountId` | 所属账号，未登录创建时为 null |
| Version | `version` / `createdAt` | 版本号与写入时间 |
|  | `size` / `pages` | 全部文件总字节 / 入口页页数 |
|  | `author` / `note` | 会话标题或 `user` / 版本备注 |
| StoredFile | `path` / `hash` / `size` | 相对路径 / 内容哈希 / 字节数 |
| FileChange | `path` / `data` | 目标路径 / 新字节，null 表示删除 |
| CommentThread | `threadId` / `resolved` | 线程标识 / 是否已解决 |
|  | 锚点 | 文件路径、画布页名、元素标签与偏移及起始文本，或文档段落锚点 |

### 表三：运行时限制与阈值

| 项 | 值 | 含义 |
|---|---|---|
| `CONTENT_WAIT_MS` | 2 000 ms | 主进程等待宿主给出内容的上限，超时 503 |
| `REMOTE_CONTENT_WAIT_MS` | 30 000 ms | 其他主机来源内容与逐文件的等待上限 |
| `PURGE_EVERY_MS` | 24 小时 | "最近删除"清理周期 |
| 保留期 | 30 天 | 删除后可恢复的时间 |
| `KEPT_CHANGES` | 200 | 版本对比结果的进程内缓存上限 |
| `WRITING_EVERY_MS` | 80 ms | 流式写入位置推送的最小间隔 |
| `WRITES_PER_MINUTE` | 60 | 写入工具的频率上限 |
| `READ_CHARS` / `MAX_READ_CHARS` | 100 000 / 1 000 000 字符 | 读取默认长度 / 上限 |
| `EDITS` | 50 | 单次更新的文本替换条数上限 |
| `NOTE_CHARS` | 200 | 版本备注长度上限 |
| `LIST_LIMIT` / `LIST_DEFAULT` | 200 / 50 | 列表条数上限 / 默认 |
| `PICKS_PER_SECOND` | 20 | 页面"选中"上报频率 |
| `ANCHOR_UPDATES_PER_SECOND` | 70 | 锚点跟踪更新频率 |
| `PAGE_ERRORS_PER_SECOND` | 10 | 页面错误上报频率 |
| 文本 / 源文件 | 5 MiB / 20 MiB | 工具参数中文本与 `source` 引用文件的上限 |
| 版本级上限 | `VERSION_BYTES`、`VERSION_FILES` | 单版本字节与文件数上限，定义于共享文件常量 |

本节来源
- [src/agent-host/artifacts/tools.ts:69-79](file://src/agent-host/artifacts/tools.ts#L69-L79)
- [src/agent-host/artifacts/tools.ts:330-749](file://src/agent-host/artifacts/tools.ts#L330-L749)
- [src/agent-host/artifacts/store.ts:47-49](file://src/agent-host/artifacts/store.ts#L47-L49)
- [src/agent-host/artifacts/store.ts:186-190](file://src/agent-host/artifacts/store.ts#L186-L190)
- [src/main/artifacts/protocol.ts:31-39](file://src/main/artifacts/protocol.ts#L31-L39)
- [src/main/artifacts/index.ts:41-50](file://src/main/artifacts/index.ts#L41-L50)
- [src/shared/artifact-files.ts](file://src/shared/artifact-files.ts)
- [src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)