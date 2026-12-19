# Artifacts 渲染层、查看器与导出

<cite>
**本文引用的文件**
- [artifacts-page.tsx](file://src/renderer/src/features/artifacts/artifacts-page.tsx)
- [artifact-card.tsx](file://src/renderer/src/features/artifacts/artifact-card.tsx)
- [artifact-viewer.tsx](file://src/renderer/src/features/artifacts/artifact-viewer.tsx)
- [viewer-shell.tsx](file://src/renderer/src/features/artifacts/viewer-shell.tsx)
- [viewer-shell-context.ts](file://src/renderer/src/features/artifacts/viewer-shell-context.ts)
- [viewer-modes.ts](file://src/renderer/src/features/artifacts/viewer-modes.ts)
- [viewer-tools.tsx](file://src/renderer/src/features/artifacts/viewer-tools.tsx)
- [viewer-bar.tsx](file://src/renderer/src/features/artifacts/viewer-bar.tsx)
- [viewer-states.tsx](file://src/renderer/src/features/artifacts/viewer-states.tsx)
- [viewer-parts.tsx](file://src/renderer/src/features/artifacts/viewer-parts.tsx)
- [change-pill.tsx](file://src/renderer/src/features/artifacts/change-pill.tsx)
- [page-frame.tsx](file://src/renderer/src/features/artifacts/page-frame.tsx)
- [frame-link.ts](file://src/renderer/src/features/artifacts/frame-link.ts)
- [page-sheet.tsx](file://src/renderer/src/features/artifacts/page-sheet.tsx)
- [document-sheet.tsx](file://src/renderer/src/features/artifacts/document-sheet.tsx)
- [deck-sheet.tsx](file://src/renderer/src/features/artifacts/deck-sheet.tsx)
- [workbook-sheet.tsx](file://src/renderer/src/features/artifacts/workbook-sheet.tsx)
- [canvas-editor.tsx](file://src/renderer/src/features/artifacts/canvas-editor.tsx)
- [present-stage.tsx](file://src/renderer/src/features/artifacts/present-stage.tsx)
- [deck-present.tsx](file://src/renderer/src/features/artifacts/deck-present.tsx)
- [canvas-present.tsx](file://src/renderer/src/features/artifacts/canvas-present.tsx)
- [compare-dock.tsx](file://src/renderer/src/features/artifacts/compare-dock.tsx)
- [tool-parts.tsx](file://src/renderer/src/features/artifacts/tool-parts.tsx)
- [use-switcher.tsx](file://src/renderer/src/features/artifacts/use-switcher.tsx)
- [side-list.tsx](file://src/renderer/src/features/artifacts/side-list.tsx)
- [side-list-model.ts](file://src/renderer/src/features/artifacts/side-list-model.ts)
- [artifacts-virtual.ts](file://src/renderer/src/lib/artifacts-virtual.ts)
- [use-in-view.ts](file://src/renderer/src/features/artifacts/use-in-view.ts)
- [thumbnails.ts](file://src/renderer/src/features/artifacts/thumbnails.ts)
- [artifact-tile.tsx](file://src/renderer/src/features/artifacts/artifact-tile.tsx)
- [artifact-menu.tsx](file://src/renderer/src/features/artifacts/artifact-menu.tsx)
- [model.ts](file://src/renderer/src/features/artifacts/model.ts)
- [kinds.ts](file://src/renderer/src/features/artifacts/kinds.ts)
- [keys.ts](file://src/renderer/src/features/artifacts/keys.ts)
- [anchors.ts](file://src/renderer/src/features/artifacts/anchors.ts)
- [comment-threads.ts](file://src/renderer/src/features/artifacts/comment-threads.ts)
- [use-comments.ts](file://src/renderer/src/features/artifacts/use-comments.ts)
- [comment-pop.tsx](file://src/renderer/src/features/artifacts/comment-pop.tsx)
- [comment-send.ts](file://src/renderer/src/features/artifacts/comment-send.ts)
- [comments-card.tsx](file://src/renderer/src/features/artifacts/comments-card.tsx)
- [pages-card.tsx](file://src/renderer/src/features/artifacts/pages-card.tsx)
- [use-versions.ts](file://src/renderer/src/features/artifacts/use-versions.ts)
- [version-history.tsx](file://src/renderer/src/features/artifacts/version-history.tsx)
- [sheet-save.ts](file://src/renderer/src/features/artifacts/sheet-save.ts)
- [save-back.ts](file://src/renderer/src/features/artifacts/save-back.ts)
- [unsaved.ts](file://src/renderer/src/features/artifacts/unsaved.ts)
- [export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [page-errors.ts](file://src/renderer/src/features/artifacts/page-errors.ts)
- [page-error-handoff.ts](file://src/renderer/src/features/artifacts/page-error-handoff.ts)
- [frame-failures.ts](file://src/renderer/src/features/artifacts/frame-failures.ts)
- [use-frame-params.ts](file://src/renderer/src/features/artifacts/use-frame-params.ts)
- [use-artifact.ts](file://src/renderer/src/features/artifacts/use-artifact.ts)
- [use-workbook.ts](file://src/renderer/src/features/artifacts/use-workbook.ts)
- [use-doc-paragraphs.ts](file://src/renderer/src/features/artifacts/use-doc-paragraphs.ts)
- [use-canvas-doc.ts](file://src/renderer/src/features/artifacts/use-canvas-doc.ts)
- [use-deck.ts](file://src/renderer/src/features/artifacts/use-deck.ts)
- [use-change-walk.ts](file://src/renderer/src/features/artifacts/use-change-walk.ts)
- [change-walk.ts](file://src/renderer/src/features/artifacts/change-walk.ts)
- [use-doc-actions.ts](file://src/renderer/src/features/artifacts/use-doc-actions.ts)
- [canvas-controls.ts](file://src/renderer/src/features/artifacts/canvas-controls.ts)
- [use-present-agents.ts](file://src/renderer/src/features/artifacts/use-present-agents.ts)
- [canvas-sheets.ts](file://src/renderer/src/features/artifacts/canvas-sheets.ts)
- [preview-only.tsx](file://src/renderer/src/features/artifacts/preview-only.tsx)
- [artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)
- [artifact-pick.ts](file://src/renderer/src/stores/artifact-pick.ts)
- [artifact-attachments.ts](file://src/renderer/src/features/session/composer/artifact-attachments.ts)
- [artifacts.ts](file://src/renderer/src/stores/artifacts.ts)
- [artifact-viewer.ts](file://src/renderer/src/stores/artifact-viewer.ts)
- [artifact-kept.ts](file://src/renderer/src/stores/artifact-kept.ts)
- [artifact-unsaved.ts](file://src/renderer/src/stores/artifact-unsaved.ts)
- [artifact-writing.ts](file://src/renderer/src/stores/artifact-writing.ts)
- [artifact-deck.ts](file://src/renderer/src/stores/artifact-deck.ts)
- [artifact-page-width.ts](file://src/renderer/src/stores/artifact-page-width.ts)
- [main-area.tsx](file://src/renderer/src/features/shell/main-area.tsx)
- [side-panel-area.tsx](file://src/renderer/src/features/shell/side-panel-area.tsx)
- [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [artifacts-shared.ts](file://src/shared/artifacts.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [artifact-params.ts](file://src/shared/artifact-params.ts)
- [artifact-document-anchors.ts](file://src/shared/artifact-document-anchors.ts)
- [artifact-canvas.ts](file://src/shared/artifact-canvas.ts)
- [artifact-positions.ts](file://src/shared/artifact-positions.ts)
- [artifact-office-file.ts](file://src/shared/artifact-office-file.ts)
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [mount.tsx](file://src/renderer/src/viewers/common/mount.tsx)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [viewers.ts](file://src/main/viewers.ts)
- [print.ts](file://src/main/print.ts)
</cite>

## 目录

1. [引言](#引言)
2. [一、界面结构](#一界面结构)
3. [二、独立查看器](#二独立查看器)
4. [三、状态管理](#三状态管理)
5. [四、评论与批注](#四评论与批注)
6. [五、导出与打印](#五导出与打印)
7. [六、性能与可达性](#六性能与可达性)
8. [七、示例：从会话卡片到导出](#七示例从会话卡片到导出)
9. [八、新增一种查看器类型](#八新增一种查看器类型)
10. [九、排障](#九排障)
11. [十、契约—实现—测试对照表](#十契约实现测试对照表)
12. [结论](#结论)

## 引言

本文面向三类读者：参与 Artifacts 界面开发的工程师、需要扩展独立查看器的开发者，以及遇到导出、打印或查看器空白问题的使用者。文档以仓库现有实现为准，覆盖渲染层、独立查看器、状态管理、评论批注、导出打印、性能与可达性，并给出可操作的使用路径与排障清单。

需要先说明两处与常见描述不同的实现事实，后文均按代码处理：

1. **查看器的模式只有三种**：`ViewerMode` 的类型是 `view`、`comment`、`edit`。用户所说的“演示”“对比”“画布”并不是第四、第五种模式：演示由 `DeckPresent`、`CanvasPresent`、`PresentStage` 承担；对比由变更游走（`use-change-walk`、`change-walk`）与 `CompareDock` 承担；画布是 canvas 类产物的页面、相机、选中与适配状态，位于 `ViewerState` 之中。
2. **“侧边列表 + 主区域”分布在两处**：产出品页 `artifacts-page.tsx` 本体是全宽卡片网格；侧边列表是会话侧面板里的 Artifacts 标签 `side-list.tsx`。两者都可以打开同一个 `ArtifactViewer`，但挂载位置不同。

所有 Artifact 的档案、版本、缩略图与页面内容都来自本机的 Artifact 存储，由主进程/agent-host 读取本地文件提供；渲染层不做远端拉取，也不存在远端服务依赖。

**章节来源**
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)
- [viewer-modes.ts:1-24](file://src/renderer/src/features/artifacts/viewer-modes.ts#L1-L24)
- [artifacts-page.tsx:1-200](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L1-L200)
- [side-list.tsx:1-120](file://src/renderer/src/features/artifacts/side-list.tsx#L1-L120)

## 一、界面结构

### 1.1 列表与主区域：产出品页、侧边列表与会话预览

产出品页与查看器都由主区域的 `main-area.tsx` 懒加载：`ArtifactsPage` 渲染卡片网格，`ArtifactViewer` 以 `where="main"` 占据主区域。会话侧面板则由 `side-panel-area.tsx` 懒加载 `ArtifactsListPane` 与另一个 `ArtifactViewer`，后者以 `where="panel"` 出现在面板的预览标签中。

```mermaid
graph TB
    subgraph 主区域
        AP["ArtifactsPage 卡片网格"]
        AV["ArtifactViewer where=main"]
    end
    subgraph 会话侧面板
        SL["ArtifactsListPane 侧边列表"]
        PV["ArtifactViewer where=panel"]
    end
    subgraph 渲染层状态
        AS["stores/artifacts.ts"]
        VS["stores/artifact-viewer.ts"]
        US["stores/artifact-unsaved.ts"]
        KS["stores/artifact-kept.ts"]
    end
    AP --> AS
    SL --> AS
    AP --> AV
    SL --> PV
    AV --> VS
    PV --> VS
    AV --> US
    PV --> US
    AV --> KS
```

**图表来源**
- [main-area.tsx:29-30](file://src/renderer/src/features/shell/main-area.tsx#L29-L30)
- [main-area.tsx:216-225](file://src/renderer/src/features/shell/main-area.tsx#L216-L225)
- [side-panel-area.tsx:54-59](file://src/renderer/src/features/shell/side-panel-area.tsx#L54-L59)
- [side-panel-area.tsx:388-393](file://src/renderer/src/features/shell/side-panel-area.tsx#L388-L393)

产出品页的结构可以按 DOM 与组件顺序理解：

- **外壳与滚动**：`k-arts-shell` 包住 `k-arts-scroll`，页面的滚动位置记录在模块级变量 `scrolledTo` 中，从查看器返回时恢复，并把焦点交还给原卡片。
- **页头**：标题、说明、`MakeRow`（新建入口）、`SectionHead`（类型标签 `Tabs`、`FilterButton`、`ArrangeMenu`、`SearchField`、多选按钮与导入菜单）。
- **筛选与提示**：已选筛选项以 chips 显示；`onlyChanged` 行提示“自上次打开后的变更”；底部是“最近删除”抽屉 `k-arts__bin-box`。
- **卡片网格**：`k-arts__cards--virtual` 与 `k-arts__vrow` 组成虚拟网格；分组标题、分组复选框、折叠状态都参与布局。
- **批量操作**：选中后出现 `k-arts__bulk-bar`，支持所选范围与回收站两种操作条。
- **空态/加载态/无结果**：`k-arts__empty`、`k-arts__grid`（带 `aria-busy`）与 `k-arts__none` 分别承担。

打开查看器时，页面用 `growInto(pageOf(id), viewerArea(), ...)` 让卡片页面“长入”查看器，再调用 `openArtifact`；返回时用 `shrinkFrom` 做反向动画，并把焦点还给 `[data-artifact-card]`。这条动画链只依赖 DOM 查询与 `useArtifactsStore.opened`，不改变数据层。

侧边列表 `side-list.tsx` 的职责不同：它以“会话 / 项目 / 本机 / 所有主机”等范围组织紧凑行，范围模型来自 `side-list-model.ts`；单击在面板预览标签中打开，双击“保留”，行可以拖入输入框成为引用，输入框的 `+` 菜单可一次挑选多个附件。超过 9 行时范围会显示搜索框。侧边列表与产出品页共用 `artifactListShown` 的“列表正在显示”计数，从而在可见时跟随主机变更重新读取。

**章节来源**
- [artifacts-page.tsx:1-200](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L1-L200)
- [artifacts-page.tsx:200-399](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L200-L399)
- [artifacts-page.tsx:1080-1199](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L1080-L1199)
- [side-list.tsx:1-120](file://src/renderer/src/features/artifacts/side-list.tsx#L1-L120)
- [side-list-model.ts](file://src/renderer/src/features/artifacts/side-list-model.ts)

### 1.2 会话中的卡片与变更提示

`ArtifactCard` 是会话与产出品页共用的卡片。它用 `form` 区分四种形态：产出品页的 `tile`、会话中“新建”的 `created`、会话中“更新”的 `updated`、以及“删除”的 `deleted`。卡片本身是 `memo` 组件，避免列表或流式事件导致整体重绘。

卡片的可视化与数据源有明确的取舍：

- **缩略图**：先用 `usePartThumbnails(id)` 判断该 Artifact 是否按“部分”（如幻灯片页、画布页）提供缩略图；能画部分就用 `usePartThumbnail(id, still, part, inView)` 只画一张，否则回退到整份 `useStill`。失败时使用 `{ state: 'failed' }` 作为占位结果。
- **深色主题**：文档类型在深色下优先使用 `DarkDocument`，其缩略图跟随主题；部分缩略图若本身是“区块”则不再二次换肤。
- **变更**：`useChanges(id, seenFrom, version, inView)` 只在卡片进入视口时请求“自上次看到以来”的变更；未看到过则从 `seen` 起算，形成卡片上的变更摘要。
- **写作位置**：`useWritingPlace(id)` 与 `summary.writing` 决定“正在写哪里”；若没有实时位置，则回退到该版本最后修改的第一个位置。
- **菜单与删除**：卡片在标题旁提供更多菜单，删除后的卡片在产出品页仍可“永久删除”，在会话中只提供“恢复”。
- **多选**：产出品页通过 `selection` 传入选中态与切换回调，支持 Cmd/Ctrl 与 Shift 的区间选择。
- **延迟提示**：`page.tip` 采用 700ms 延迟打开，避免鼠标扫过时频繁创建提示内容。

需要特别澄清：`change-pill.tsx` 并不是会话卡片的一部分。会话卡片通过 `changes` 插槽接收“变更摘要”节点；`ChangePill` 是查看器内容顶部的胶囊，负责显示“哪些页/哪些帧/多少单元格在哪个版本发生了变化”，并提供前后游走按钮与“稍后版本又改过”的提示。

```mermaid
flowchart TD
    Card["ArtifactCard"] --> Form{"form"}
    Form -->|tile| Tile["产出品页卡片"]
    Form -->|created| Created["会话新建卡片"]
    Form -->|updated| Updated["会话更新卡片"]
    Form -->|deleted| Deleted["会话删除卡片"]
    Card --> InView{"useInView 是否可见"}
    InView -->|否| Idle["不请求缩略图/变更/回复"]
    InView -->|是| Part{"是否按部分提供缩略图"}
    Part -->|是| PartThumb["usePartThumbnail"]
    Part -->|否| Whole["整份缩略图 useStill"]
    Tile --> Changes["useChanges 变更摘要"]
    Changes --> ViewSlot["changes 插槽"]
    ViewSlot --> Pill["查看器中的 ChangePill"]
```

**图表来源**
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [change-pill.tsx:1-119](file://src/renderer/src/features/artifacts/change-pill.tsx#L1-L119)

**章节来源**
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [change-pill.tsx:1-119](file://src/renderer/src/features/artifacts/change-pill.tsx#L1-L119)
- [thumbnails.ts](file://src/renderer/src/features/artifacts/thumbnails.ts)
- [use-in-view.ts](file://src/renderer/src/features/artifacts/use-in-view.ts)
- [artifact-tile.tsx](file://src/renderer/src/features/artifacts/artifact-tile.tsx)

### 1.3 查看器外壳：ArtifactShell 与插槽

`viewer-shell.tsx` 提供与产物类型无关的查看器外壳。它接收：顶部栏 `bar`、内容布局 `layout`（`float` 覆盖内容 / `beside` 给卡片让位）、地面 `ground`（点阵或纯色）、左卡 `left`、右卡 `right`、扩展态 `expanded`、右上角 `corner`、左上角 `start` 与主体 `children`。

外壳的关键机制：

- **尺寸测量**：用 `ResizeObserver` 记录宽度，配合 `tierOf` 得到宽度档位；窄档下左右卡互斥，右卡打开会折叠左卡。
- **插槽传送门**：`ViewerSlot` 通过 `createPortal` 把子节点送到 `left`、`leftHead`、`right`、`dock`、`pill`、`corner` 等目标节点；每个类型只负责产出内容，不关心最终落点。
- **返回层与 Esc**：`useBackLayer` 与键盘监听让弹出式左卡、右卡在 Esc 或点击内容后关闭，且不会抢走输入框的按键。
- **内边距计算**：`layout === 'beside'` 时给卡片留出实际空间；`float` 时只移动适配与外壳装饰，不遮挡内容命中区域；右卡在窄档时把底部空间让给 dock。
- **上下文**：`viewer-shell-context.ts` 定义 `EDGE`、`LEFT_W`、`RIGHT_W`、`TIGHT_PX`、`LABELLED_PX`、`tierOf`、`useShell` 等常量与读取方式，承载在 `viewer-shell.css` 中的布局变量。

```mermaid
graph LR
    Shell["ArtifactShell"] --> Bar["bar 顶部栏"]
    Shell --> Left["left 左卡"]
    Shell --> Right["right 右卡"]
    Shell --> Dock["dock 底部操作区"]
    Shell --> Pill["pill 顶部胶囊"]
    Shell --> Corner["corner 右上角"]
    Shell --> Start["start 左上角"]
    Shell --> Content["children 内容"]
    Slot["ViewerSlot 传送门"] --> Left
    Slot --> Right
    Slot --> Dock
    Slot --> Pill
    Slot --> Corner
    Slot --> Start
```

**图表来源**
- [viewer-shell.tsx:1-200](file://src/renderer/src/features/artifacts/viewer-shell.tsx#L1-L200)
- [viewer-shell-context.ts](file://src/renderer/src/features/artifacts/viewer-shell-context.ts)

**章节来源**
- [viewer-shell.tsx:1-200](file://src/renderer/src/features/artifacts/viewer-shell.tsx#L1-L200)
- [viewer-shell-context.ts](file://src/renderer/src/features/artifacts/viewer-shell-context.ts)

### 1.4 模式切换：view / comment / edit 与“演示、对比、画布”的归属

`viewer-modes.ts` 是模式集合的唯一来源：

| 产物类型 | 可用模式（按菜单顺序） |
| --- | --- |
| `document` | `edit`、`view` |
| `canvas` | `view`、`comment`、`edit` |
| `web` | `view`、`comment`、`edit` |
| `slides` | `view`、`comment`、`edit` |
| `sheet` | `view`、`comment`、`edit` |

文档没有 `comment` 模式，是因为“选中文本即可评论”的交互在 `view` 与 `edit` 下都能发生；实时网页、幻灯片、表格与画布则需要一个明确的 `comment` 模式，让一次点击只表达一个意图。`shownMode` 会把类型不支持的模式回退为 `view`，避免切换产物后出现非法状态。

需求中常说的五种“模式”，在代码中的映射是：

| 用户可见的说法 | 代码实现 | 说明 |
| --- | --- | --- |
| 预览 | `ViewerMode = 'view'` | 内容以只读方式呈现 |
| 编辑 | `ViewerMode = 'edit'` | 进入编辑/选择，文档与表格可写 |
| 演示 | `DeckPresent`、`CanvasPresent`、`PresentStage` | 独立的舞台，不是 `ViewerMode` |
| 对比 | `CompareDock`、`useChangeWalk`、`change-walk` | 围绕变更游走，不是 `ViewerMode` |
| 画布 | `ViewerState.page`、`opened`、`fit`、`selection` 与 `CanvasEditor` | 页面/相机状态，不是 `ViewerMode` |

```mermaid
flowchart TD
    Kind["产物类型"] --> Modes["KIND_MODES"]
    Modes --> Doc{"是否 document"}
    Doc -->|是| EditView["edit / view"]
    Doc -->|否| Live["view / comment / edit"]
    Modes --> Shown["shownMode"]
    Shown --> Fallback{"类型是否支持"}
    Fallback -->|否| View["回退为 view"]
    Fallback -->|是| Keep["保留该模式"]
```

**图表来源**
- [viewer-modes.ts:1-24](file://src/renderer/src/features/artifacts/viewer-modes.ts#L1-L24)
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)

**章节来源**
- [viewer-modes.ts:1-24](file://src/renderer/src/features/artifacts/viewer-modes.ts#L1-L24)
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)

### 1.5 查看器工具栏与顶栏

`viewer-bar.tsx` 负责顶栏与面包屑：`ViewerBar`、`PageCrumb`、`ViewerCorner`，以及 `BarFiles`、`BarPage`、`BarProps`、`PanelPlace` 等类型。`ViewerCorner` 放在内容右上角，主区域显示模式切换，侧面板还会显示“更多”。

`viewer-tools.tsx` 负责工具栏内容的组装：查看器从它取得 `useViewerTools`、`canvasContent` 与 `ToolContent` 类型，再通过 `ViewerSlot` 把工具放进外壳的 `dock` 或 `pill`。这样，同一套工具在主区域与侧面板、在不同宽度档位下都能复用，而不需要为每个宿主重写。

`tool-parts.tsx` 提供工具按钮与分组的通用零件，`use-switcher.tsx` 管理工具之间的切换状态，`viewer-tools.css` 负责视觉与响应式折叠。工具栏的可见项随模式与产物类型变化：例如 canvas 的工具由 `canvasContent` 提供，文档/表格/幻灯片的工具由各自的 hook 提供，最终都归一到 `ToolContent`。

**章节来源**
- [viewer-bar.tsx](file://src/renderer/src/features/artifacts/viewer-bar.tsx)
- [viewer-tools.tsx](file://src/renderer/src/features/artifacts/viewer-tools.tsx)
- [tool-parts.tsx](file://src/renderer/src/features/artifacts/tool-parts.tsx)
- [use-switcher.tsx](file://src/renderer/src/features/artifacts/use-switcher.tsx)

### 1.6 各类型承载组件

`ArtifactViewer` 先根据摘要与内容判定类型：`summary.type` 为 `document`、`slides`、`sheet`，或没有类型且不是 canvas 的网页；随后把内容分派给对应承载组件。下表给出各组件负责的交互与数据源。

| 组件 | 承载对象 | 数据源 | 主要交互 |
| --- | --- | --- | --- |
| `page-frame.tsx` / `page-sheet.tsx` | 实时网页（web） | 页面的 HTML 入口 `ARTIFACT_ENTRY`、`isHtmlPath`、页面错误 handoff | iframe 页面、页面切换、frame 链接、加载与失败态、页面评论 |
| `document-sheet.tsx` | 文档（document） | `DOCUMENT_ENTRY`、`DocKept`、`use-doc-paragraphs`、`use-doc-actions` | 阅读/编辑、段落选择、内联评论、保存回写 |
| `deck-sheet.tsx` | 演示文稿（slides） | `useDeck`、`slideName`、`stores/artifact-deck.ts` | 幻灯片切换、备注、内联评论、进入演示 |
| `workbook-sheet.tsx` | 表格（sheet） | `useWorkbook` | 单元格编辑、公式栏、区域变更、保存 |
| `canvas-editor.tsx` | 画布（canvas） | `use-canvas-doc`、`staticCanvas`、`CanvasControls`、`canvas-model` | 画布页面、帧选择、相机、缩放、批注 |
| `present-stage.tsx` | 演示舞台 | `use-present-agents`、舞台 CSS | 演示时的当前页与观众层 |
| `deck-present.tsx` / `canvas-present.tsx` | 演示入口 | 对应的 deck/canvas 数据 | 把内容送入舞台 |
| `compare-dock.tsx` | 对比条 | `use-change-walk`、`change-walk` | 在变更之间前后移动、查看“当时的版本” |

`page-frame.tsx` 还导出 `Waiting`，供查看器在页面尚未就绪时显示等待；`frame-link.ts` 负责“链接到某个 frame”的语义，`frame-failures.ts` 与 `page-errors.ts` 负责错误收集与展示，`page-error-handoff.ts` 负责把错误交给会话或修复入口。`artifact-iframe.tsx` 是把 iframe 生命周期封装起来的底层组件。

`document-sheet.tsx` 与 `deck-sheet.tsx` 共享一个判断：是否支持“内联评论线程”。`comment-threads.ts` 的 `canInlineDocThread` 与 `canInlineDeckThread` 决定评论是贴在文本/幻灯片上，还是只能出现在右侧评论卡中。`workbook-sheet.tsx` 的公式栏在内容末尾保留模式状态；`canvas-editor.tsx` 则把 `CanvasStates`、`CanvasControls`、`useCanvasState`、`canvas-sheets` 组合成可切页、可缩放、可选帧的画布。

**章节来源**
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)
- [page-frame.tsx](file://src/renderer/src/features/artifacts/page-frame.tsx)
- [frame-link.ts](file://src/renderer/src/features/artifacts/frame-link.ts)
- [page-sheet.tsx](file://src/renderer/src/features/artifacts/page-sheet.tsx)
- [document-sheet.tsx](file://src/renderer/src/features/artifacts/document-sheet.tsx)
- [deck-sheet.tsx](file://src/renderer/src/features/artifacts/deck-sheet.tsx)
- [workbook-sheet.tsx](file://src/renderer/src/features/artifacts/workbook-sheet.tsx)
- [canvas-editor.tsx](file://src/renderer/src/features/artifacts/canvas-editor.tsx)
- [present-stage.tsx](file://src/renderer/src/features/artifacts/present-stage.tsx)
- [deck-present.tsx](file://src/renderer/src/features/artifacts/deck-present.tsx)
- [canvas-present.tsx](file://src/renderer/src/features/artifacts/canvas-present.tsx)
- [comment-threads.ts](file://src/renderer/src/features/artifacts/comment-threads.ts)
- [artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)

## 二、独立查看器

### 2.1 目录与启动约定

独立查看器位于 `src/renderer/src/viewers`，按 `common`、`document`、`sheet`、`slides` 四个目录组织。它把同一套内容组件放进一个不依赖主窗口 React 树的页面里，用于在独立窗口或独立 origin 中展示 Artifact。

启动约定分为两层：

- **`common/boot.ts`**：启动入口。它负责读取启动参数、准备主题与语言环境，并调用挂载函数。它是“页面脚本”与“React 应用”之间的边界。
- **`common/mount.tsx`**：挂载层。它创建 React 根、渲染入口组件，并在页面卸载时销毁根。三个入口共用它，避免各写一套根管理。

这种分层的直接结果是：独立页面不能直接读取渲染层的 Zustand store，因此主题、语言、Artifact 标识、版本、以及可能的 frame/页面定位都必须从启动参数进入；`use-frame-params.ts` 负责解析这些参数，参数值的类型由 `shared/artifact-params.ts` 的 `ParamValue` 约束。

**章节来源**
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [mount.tsx](file://src/renderer/src/viewers/common/mount.tsx)
- [use-frame-params.ts](file://src/renderer/src/features/artifacts/use-frame-params.ts)
- [artifact-params.ts](file://src/shared/artifact-params.ts)

### 2.2 三个入口如何取数

`document`、`sheet`、`slides` 三个入口的职责是“选择承载组件 + 提供数据”。它们不复制业务逻辑，而是复用渲染层的取数约定：

- `use-source` 负责把启动参数中的 Artifact 来源解析为可读取的来源描述（本机路径、版本、入口文件等）。
- `use-content` 负责按来源取回该版本的内容，并把加载中、失败、空内容等状态交给承载组件。
- 入口再根据类型渲染 `DocumentSheet`、`WorkbookSheet` 或 `DeckSheet`，与主窗口中的同名组件保持一致。

因此，独立查看器的内容与主窗口内容同源：都来自本机 Artifact 存储的同一版本文件，不存在另一套远端数据。差异只在外壳、主题/语言注入方式与可用的宿主能力上。

**章节来源**
- [document-sheet.tsx](file://src/renderer/src/features/artifacts/document-sheet.tsx)
- [workbook-sheet.tsx](file://src/renderer/src/features/artifacts/workbook-sheet.tsx)
- [deck-sheet.tsx](file://src/renderer/src/features/artifacts/deck-sheet.tsx)
- [use-artifact.ts](file://src/renderer/src/features/artifacts/use-artifact.ts)

### 2.3 构建产出：out/viewers 与 parts.json

独立查看器由 `vite.viewers.config.mts` 单独构建，产物落在 `out/viewers`。构建不是“一个页面打一个包”这么简单：为了让主进程按语言与查看器名称挑选文件，`tools/build/viewer-parts.ts` 会生成 `parts.json` 清单。

`parts.json` 的作用是把“查看器名称、语言、实际文件”三者对应起来。缺少它，主进程就无法知道某个 origin 下应该加载哪些脚本、样式或语言分片，表现为查看器空白或只加载了外壳。构建链路的职责可以概括为：

| 阶段 | 文件 | 产出/职责 |
| --- | --- | --- |
| 多入口构建 | `vite.viewers.config.mts` | 生成 `out/viewers` 下的页面与资源 |
| 清单生成 | `tools/build/viewer-parts.ts` | 生成 `parts.json`，登记查看器与语言分片 |
| 运行时挑选 | `src/main/viewers.ts` | 读取清单，为每个 origin 挑选待加载文件 |
| 页面打开 | `src/main/viewers.ts` 的 `viewerBase` / `viewerPage` | 给出资源基址与页面入口 |

**章节来源**
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [viewers.ts](file://src/main/viewers.ts)

### 2.4 主进程 ViewerFiles 与 URL 契约

主进程的 `viewers.ts` 用 `ViewerFiles` 描述“一个查看器需要哪些文件”。挑选逻辑以查看器名称与语言清单为索引：

| 契约项 | 作用 | 使用要点 |
| --- | --- | --- |
| `name` | 查看器标识 | 与构建入口、`parts.json` 中的名称对齐；新增查看器时必须同步 |
| `languages` | 语言清单 | 按当前界面语言选择对应语言分片；缺失会导致字体/语法高亮或文案缺失 |
| `aliases` | 别名 | 兼容旧名称、语言代码别名或不同入口写法 |
| `viewerBase` | 资源基址 | 每个 origin 下查看器资源的根路径 |
| `viewerPage` | 页面入口 | 具体要加载的查看器页面 |

“为每个 origin 挑选文件”意味着同一份构建产物可能通过不同的 origin 提供，主进程必须根据请求来源映射到正确的基址，再把页面入口与语言分片组合成可加载的 URL。这里有两个常见误区：

1. 只登记了 `name` 而没有登记语言，页面能打开但字体或高亮缺失；
2. `parts.json` 存在但文件没有随该 origin 提供，主进程能算出路径却取不到文件，最终白屏。

**章节来源**
- [viewers.ts](file://src/main/viewers.ts)

### 2.5 主题、语言与参数的传递

独立查看器与主窗口不共享 DOM，也不共享渲染层 store。因此它采用“参数注入”的方式共享环境：

- **主题**：启动参数携带明暗/主题标识，`boot.ts` 在挂载前应用，避免首帧闪烁；承载组件内部的深色判断仍由自身的主题 hook 完成。
- **语言**：启动参数携带界面语言，`boot.ts` 先初始化 i18n 再挂载；语言分片由主进程按 `languages/aliases` 选择。
- **Artifact 参数**：包括 Artifact 标识、版本、入口文件、frame/页面定位等，由 `use-frame-params.ts` 解析，类型受 `ParamValue` 约束。
- **页面定位**：文档锚点使用 `DOCUMENT_ENTRY` 与 `shared/artifact-document-anchors.ts`；画布的分页/分帧提示使用 `shared/artifact-canvas.ts`；位置语义使用 `shared/artifact-positions.ts`。

如果独立窗口出现“无主题”或“语言不生效”，首先要检查启动参数是否真的传入 `boot.ts`，其次检查 `parts.json` 是否登记了对应语言分片，最后检查 `viewerBase` 是否指向了正确的 origin。

**章节来源**
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [mount.tsx](file://src/renderer/src/viewers/common/mount.tsx)
- [use-frame-params.ts](file://src/renderer/src/features/artifacts/use-frame-params.ts)
- [artifact-document-anchors.ts](file://src/shared/artifact-document-anchors.ts)
- [artifact-canvas.ts](file://src/shared/artifact-canvas.ts)
- [artifact-positions.ts](file://src/shared/artifact-positions.ts)

## 三、状态管理

### 3.1 列表与选择：stores/artifacts.ts

`stores/artifacts.ts` 是 Artifacts 列表与会话选择的中心。它的状态可以分成四组：

| 状态组 | 字段 | 说明 |
| --- | --- | --- |
| 列表 | `list`、`deleted`、`hidden`、`hostsRead`、`awayLists` | 已读到的产物、回收站、其它账号隐藏项、已读主机、离线主机缓存 |
| 读取 | `error` | 本机读取失败的原因；其它主机失败只记日志 |
| 筛选 | `filter`、`kindFilter`、`projectFilter`、`agentFilter`、`statusFilter`、`onlyChanged` | 页面筛选，查看器打开期间保留，返回时还原 |
| 交互 | `openedAt`、`opened`、`foldedGroups`、`binOpen`、`importFailed`、`dialog`、`paneSelection` | 打开记录、返回焦点、分组折叠、回收站展开、导入失败、对话框、侧面板选中 |

读取路径是“按主机聚合”的：每个主机的 `list`、`deleted`、`hidden` 先写入模块级 `lists`，再由 `publish()` 合并成 store 中的列表。`publish()` 会按 `updatedAt` 排序、按 `deletedAt` 排序、合并隐藏集合，并在被隐藏的产物仍出现在对话框或面板选中中时清除它们。`artifactStanding` 则根据列表、回收站、隐藏集合与已读主机判断一个产物是 `live`、`deleted`、`erased` 还是 `hidden`，避免“还没读完就误报消失”。

事件处理有三条明确通路：

- `artifacts.seen`：`markSeen` 直接把版本号写回列表，不重新读取；
- `artifacts.writing`：交给 `artifact-writing.ts`，用于“代理正在写哪里”的实时提示；
- 其它 `artifacts.*`：广播给 `onArtifactEvent` 的监听者，宿主再按需重新读取。

`artifactListShown` 是“列表可见计数”：页面或面板显示时加一、离开时减一；只有可见时才跟随变更重新读取，不可见时把主机标记为 stale，等下次显示再读。`artifactsChanged`、`artifactsHostOpened`、`artifactsHostClosed`、`artifactsAccountChanged` 分别处理本机变更、其它主机加入、主机离开与账号切换。`markArtifactOpened` 会把打开时间写入 localStorage，供“自上次打开后的变更”使用。

```mermaid
flowchart TD
    Read["read(hostId)"] --> Parallel["并发读取 list / deleted / hidden"]
    Parallel --> Lists["写入模块级 lists"]
    Lists --> Publish["publish() 合并多主机"]
    Publish --> Store["useArtifactsStore.setState"]
    Store --> UI["产出品页 / 侧边列表 / 查看器"]
    Event["artifacts.* 事件"] --> Seen["artifacts.seen -> markSeen"]
    Event --> Writing["artifacts.writing -> receiveWriting"]
    Event --> Listeners["其它事件 -> onArtifactEvent"]
    Seen --> Publish
    Writing --> UI
    Visible["artifactListShown(true)"] --> Read
    Hidden["artifactListShown(false)"] --> Stale["标记 stale，等待再次显示"]
```

**图表来源**
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)
- [artifacts.ts:221-489](file://src/renderer/src/stores/artifacts.ts#L221-L489)

**章节来源**
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)
- [artifacts.ts:221-489](file://src/renderer/src/stores/artifacts.ts#L221-L489)
- [artifact-writing.ts](file://src/renderer/src/stores/artifact-writing.ts)

### 3.2 查看器状态：stores/artifact-viewer.ts

查看器状态按 Artifact 标识存放，默认值集中在 `VIEWER_DEFAULTS`。它的字段覆盖了“跨展开、恢复、聊天与宽度档位变化”仍需保留的内容：

| 字段 | 含义 |
| --- | --- |
| `mode` | `view`、`comment`、`edit` |
| `left` | 左卡开关；`null` 表示跟随宽度档位 |
| `right` | 右卡：`comments`、`history`、`tweaks`，或 `null` |
| `version` | 正在查看的历史版本；`null` 表示最新 |
| `page` | 画布当前页；`null` 表示第一页 |
| `opened` | 以阅读尺寸打开的 frame；单文件画布时为页索引 |
| `file` | 网页当前 HTML 文件；`null` 表示入口文件 |
| `selection` | 画布上选中的 frame |
| `pagesFilter` | 页面卡过滤：`all`、`changed`、`comments` |
| `fit` | 打开 frame 的尺寸：`auto`、`screen`、`width`、`actual` |

`useViewerState(id, pick)` 是一个窄选择器：调用方只订阅自己需要的字段，而不是整个查看器状态。`setViewerState` 在写入前比较每个字段，如果全部相同就返回原状态，避免流式更新造成无意义的重渲染。

相机不放在 store 中，而是放在模块级 `cameras` 与 `before` 两个 Map 里，并以 `id + 页面` 为键。原因是相机每帧都在动，放进 React 状态会导致整棵查看器重绘。`savedCamera`、`saveCamera`、`cameraBeforeOpen`、`keepCameraBeforeOpen` 提供读写；`openCanvasFrame` 在打开 frame 时同时设置页、frame 与选中。`clearArtifactViewerState` 在产物被隐藏或窗口清理时删除对应状态与相机缓存。

```mermaid
classDiagram
    class ViewerState {
        +ViewerMode mode
        +boolean|null left
        +RightCard|null right
        +number|null version
        +string|null page
        +string|null opened
        +string|null file
        +string[] selection
        +PagesFilter pagesFilter
        +FitMode fit
    }
    class ViewerCamera {
        +number x
        +number y
        +number z
        +boolean fitted
    }
    class ArtifactViewerStore {
        +Record byId
    }
    ArtifactViewerStore --> ViewerState : "按 id 保存"
    ViewerState --> ViewerCamera : "相机单独缓存"
```

**图表来源**
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)

**章节来源**
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)

### 3.3 保留/常驻：stores/artifact-kept.ts

`artifact-kept.ts` 提供 `keptPerArtifact` 工厂，用于保存“每个产物各自的显示选择”，例如网页的布局宽度、页面宽度等。它的行为是：

- 值保存在当前设备的 localStorage 中；
- 最多保留 200 个产物，最近选择的排在后，超出时淘汰最久未选的；
- 读回时用 `valid` 校验，非法值丢弃；
- 写入有 300ms 防抖，避免拖动宽度时频繁落盘；
- 等于默认值的选项不会被存储，从而保持存储精简。

这不是“收藏/保留”语义，而是“每个产物的本地偏好”。真正把 Artifact 保留在侧面板标签中的状态由 `side-list.tsx` 与视图层负责，二者不要混淆。

**章节来源**
- [artifact-kept.ts:1-44](file://src/renderer/src/stores/artifact-kept.ts#L1-L44)
- [side-list.tsx:1-120](file://src/renderer/src/features/artifacts/side-list.tsx#L1-L120)

### 3.4 未保存编辑：stores/artifact-unsaved.ts

`artifact-unsaved.ts` 保存“用户做了但没有保存成功”的修改，目的是让编辑器再次显示这次修改并允许重试。它支持四种变更：

| 类型 | 关键字段 | 用途 |
| --- | --- | --- |
| `element` | `page`、`path`、`src`、`fields`、`version`、`error` | 画布/页面元素的属性修改 |
| `params` | `frame`、`values`、`version`、`error` | frame 参数修改 |
| `document` | `kept` | 文档编辑的保留内容 |
| `slides` | `kept[]` | 幻灯片的保留内容 |

每个变更有一个“槽位”键：元素用 `element:页:路径:源位置`，参数用 `params:frame`，文档与幻灯片用类型名。这样同一产物可以有多个互不覆盖的未保存修改。store 只存在内存中，窗口关闭即丢失；`keepUnsaved` 写入，`dropUnsaved` 在保存或放弃后删除，`unsavedAt` 与 `unsavedOf` 供编辑器读取。

由于 `element` 与 `params` 都带 `version`，切换版本时不会把旧版本上的修改误套到新版本；但界面必须显式处理“当前版本之外还有未保存修改”的情况，否则用户会以为修改丢了。

**章节来源**
- [artifact-unsaved.ts:1-86](file://src/renderer/src/stores/artifact-unsaved.ts#L1-L86)

### 3.5 窄选择器如何避免流式更新导致整体重渲染

Artifacts 的流式更新频率很高：代理写作位置、版本标记、变更列表都会持续进入。渲染层用四层手段把影响限制在最小范围：

1. **按字段订阅**：产出品页对 `filter`、`kindFilter`、`projectFilter` 等逐项使用选择器；查看器用 `useViewerState(id, pick)` 只订阅需要的字段。多字段组合时使用 `useShallow`，避免对象字面量造成每次渲染都“看似变化”。
2. **按 id 分片**：查看器状态是 `byId` 映射，一个产物的模式或版本变化不会让另一个产物的查看器重渲染。
3. **组件 memo 与可见性门槛**：`ArtifactCard` 是 `memo` 组件；缩略图、变更、回复、目录等请求都以 `useInView` 为前置条件。卡片不在视口时，流式事件不会触发额外请求。
4. **写入前比较**：`setViewerState` 在字段全部相同时返回原状态；`markSeen` 只在版本确实更新时替换列表；`publish()` 只在合并结果变化时更新 store。

这三者叠加后，流式更新通常只会替换列表数组的引用或某个产物的一个字段，页面不会整体重绘。

**章节来源**
- [artifacts-page.tsx:1-200](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L1-L200)
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)
- [artifacts.ts:221-489](file://src/renderer/src/stores/artifacts.ts#L221-L489)

### 3.6 保存回写与版本切换

保存回写有三条路径，分别对应不同的产物与目标：

- **表格保存**：`sheet-save.ts` 负责工作簿的保存流程，把 `WorkbookSheet` 的编辑结果写回当前版本；保存成功清除对应未保存槽位。
- **回写外部文件/项目**：`save-back.ts` 负责把版本写回被打开的 Office 文件或项目文件夹。`stores/artifacts.ts` 中 `ArtifactDialog` 的 `saveBack` 携带 `file: ArtifactOfficeFile`、`sync`（是否持续同步）与 `changed`（文件是否被外部改动）；`saveToProject` 携带项目路径与已同步文件，供用户确认覆盖。`shared/artifact-office-file.ts` 定义外部文件的结构。
- **未保存重试**：`unsaved.ts` 的 `mayLeave` 在离开查看器或切换版本前询问；`artifact-unsaved.ts` 保存失败原因，编辑器据此再次显示修改。

版本切换由 `useVersions(id, head)` 与 `version-history.tsx` 配合完成。`useVersions` 返回版本列表与读取错误；历史卡在右卡 `right: 'history'` 中显示。用户选择旧版本后，查看器把 `version` 写入 `ViewerState`，`ArtifactViewer` 通过 `useArtifact(id, picked)` 取对应内容，并用 `earlier` 判断当前是否低于最新版本。恢复旧版本为最新时调用 `restoreVersion(id, version, baseVersion)`，由宿主写入一个新版本，而不是改写历史。

```mermaid
sequenceDiagram
    participant U as "用户"
    participant V as "ArtifactViewer"
    participant S as "artifact-viewer store"
    participant H as "use-versions / version-history"
    participant B as "save-back / sheet-save"
    participant N as "artifact-unsaved store"

    U->>V: 在历史卡选择版本
    V->>N: mayLeave 检查未保存修改
    alt 有未保存修改
        N-->>V: 提示保存或放弃
    end
    V->>S: setViewerState(version)
    V->>H: useVersions 读取版本列表
    H-->>V: 版本内容
    U->>V: 编辑并保存
    V->>B: 保存回写
    alt 保存成功
        B-->>N: dropUnsaved
    else 保存失败
        B-->>N: keepUnsaved(error, version)
    end
```

**图表来源**
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)
- [artifact-unsaved.ts:1-86](file://src/renderer/src/stores/artifact-unsaved.ts#L1-L86)
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)

**章节来源**
- [use-versions.ts](file://src/renderer/src/features/artifacts/use-versions.ts)
- [version-history.tsx](file://src/renderer/src/features/artifacts/version-history.tsx)
- [sheet-save.ts](file://src/renderer/src/features/artifacts/sheet-save.ts)
- [save-back.ts](file://src/renderer/src/features/artifacts/save-back.ts)
- [unsaved.ts](file://src/renderer/src/features/artifacts/unsaved.ts)
- [artifact-office-file.ts](file://src/shared/artifact-office-file.ts)

## 四、评论与批注

评论系统围绕 `CommentAnchor` 组织，`shared/artifact-comments.ts` 定义锚点类型。一个锚点要么指向文档中的文本/段落，要么指向画布或网页中的某个 frame/页面元素；侧面板选中元素时，`PaneSelection` 会把锚点与“其它同时选中的 frame”一起交给会话输入框，作为上下文附件。

主要模块的职责如下：

| 模块 | 职责 |
| --- | --- |
| `anchors.ts` | `anchorOf` 生成单个锚点，`anchorsOfGroup` 处理一组选中；负责把界面元素映射为可持久化的锚点 |
| `comment-threads.ts` | 判断文档/幻灯片是否支持内联线程：`canInlineDocThread`、`canInlineDeckThread` |
| `use-comments.ts` | 读取与提交评论，按当前版本与锚点解析评论位置 |
| `comment-pop.tsx` | 评论弹出层与输入 |
| `comment-send.ts` | 提交评论的动作封装 |
| `comments-card.tsx` | 右卡中的评论列表 |
| `pages-card.tsx` | 画布/多页产物的页面列表，支持“只看有评论的页” |

查看器把评论放在三种位置：

1. **右卡**：`ViewerState.right = 'comments'`，评论列表与线程在 `comments-card.tsx` 中呈现，不遮挡内容。
2. **页面卡过滤**：`PagesFilter = 'comments'`，页面/帧列表只显示带评论的项。
3. **内联线程**：文档与幻灯片在支持时把线程贴在文本或幻灯片旁；画布与网页则依赖 frame 锚点定位。

版本与评论的关系由“锚点 + 当前版本”共同决定。锚点本身记录的是元素/文本位置，`use-comments` 在当前版本内容上解析它；当用户切换到评论所属版本之外的版本时，界面需要明确提示“该评论属于旧版本”，并允许用户跳到对应版本查看，而不是把评论错误地贴到新版本的同名元素上。这一提示的文案位于 `artifacts` 国际化命名空间，判定逻辑在 `use-comments` 与 `anchors` 中，具体分支以源码为准。

**章节来源**
- [artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [anchors.ts](file://src/renderer/src/features/artifacts/anchors.ts)
- [comment-threads.ts](file://src/renderer/src/features/artifacts/comment-threads.ts)
- [use-comments.ts](file://src/renderer/src/features/artifacts/use-comments.ts)
- [comment-pop.tsx](file://src/renderer/src/features/artifacts/comment-pop.tsx)
- [comment-send.ts](file://src/renderer/src/features/artifacts/comment-send.ts)
- [comments-card.tsx](file://src/renderer/src/features/artifacts/comments-card.tsx)
- [pages-card.tsx](file://src/renderer/src/features/artifacts/pages-card.tsx)
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)

## 五、导出与打印

### 5.1 导出路径

查看器内的导出入口是 `ArtifactExport`（`export-button.tsx`），由 `ArtifactViewer` 放进外壳的工具栏/操作区。导出不是纯前端下载，它跨越三段：

1. **渲染层**：`export-button.tsx` 收集当前产物、版本、页面尺寸与导出选项，形成导出请求；失败时通过 `toast` 提示，错误文本经 `errorMessage` 归一化。
2. **构建期资源**：独立查看器与导出所需的页面模板、样式和语言资源由 `vite.viewers.config.mts` 与 `tools/build/viewer-parts.ts` 产出，位于 `out/viewers` 与 `parts.json`。如果这些资源缺失，导出页面会出现排版错位或样式丢失。
3. **主进程**：`src/main/print.ts` 负责打印/导出窗口与打印样式。它决定最终页面的分页、背景、字体与打印边距。

| 导出路径 | 入口 | 责任 |
| --- | --- | --- |
| 查看器内导出 | `export-button.tsx` 的 `ArtifactExport` | 收集选项、发起导出、提示失败 |
| 独立查看器导出 | `viewers/document`、`viewers/sheet`、`viewers/slides` 入口 | 以同一版本内容渲染可打印页面 |
| 打印/落盘 | `src/main/print.ts` | 打印窗口、打印样式、最终输出 |

**关于支持格式**：格式枚举以 `export-button.tsx` 的分支与 `print.ts` 的实现为准。本文不臆列扩展名，避免与当前代码不一致；维护时应以这两个文件中的实际分支作为唯一来源。

### 5.2 限制

- **导出输入是版本内容**：相机位置、选中帧、未保存编辑、临时筛选都不属于版本内容。未保存编辑必须先保存，否则不会出现在导出结果中。
- **页面尺寸影响排版**：网页与文档的页面宽度由 `stores/artifact-page-width.ts` 保存的每产物偏好决定；导出前应确认当前宽度与目标纸张一致。
- **字体与语言分片**：导出页面的字体、语法高亮与文案依赖 `parts.json` 中登记的语言分片；缺失时会出现字体回退或高亮丢失。
- **打印样式独立于屏幕样式**：屏幕上的悬浮卡、胶囊、工具栏不会进入打印结果；若打印样式未随独立查看器加载，会出现“屏幕上正常、打印错位”。

### 5.3 缩略图生成与失效

缩略图链路分为三层：

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 渲染层请求 | `thumbnails.ts`、`use-in-view.ts` | `useThumbnail` 取整份缩略图，`usePartThumbnail` 取某页/某帧，`Thumbnail` 表示成功/失败状态 |
| 部分切片 | `part-thumbnails.ts`（主进程） | 按幻灯片页、画布页等“部分”生成切片 |
| 卡片展示 | `artifact-card.tsx`、`artifact-tile.tsx` | 选择部分或整份、深色换肤、失败占位 |

缩略图的失效条件可以明确列举：

- **版本变化**：请求键包含版本，`still` 改变就重新请求；
- **部分集合变化**：`usePartThumbnails(id)` 返回的部分集合变化后，旧切片不再匹配；
- **产物被永久删除**：`standing === 'erased'` 时不再请求；
- **主题变化**：文档在深色下改用 `DarkDocument`，不再复用浅色整份图；
- **生成失败**：返回 `failed` 后卡片回退到占位或整份图；
- **不可见**：`inView` 为假时不发起请求，避免列表滚动时大量生成。

### 5.4 导出失败时的提示

导出失败通过 `toast` 呈现，文案来自 `artifacts` 命名空间；技术错误由 `errorMessage` 转成可读文本。用户应依次检查：当前版本是否可读、`out/viewers` 是否完整、`print.ts` 是否可用、目标路径是否有写权限。若失败发生在独立查看器内，还要检查 `parts.json` 与语言分片是否随该 origin 提供。

**章节来源**
- [export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [print.ts](file://src/main/print.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [thumbnails.ts](file://src/renderer/src/features/artifacts/thumbnails.ts)
- [artifact-page-width.ts](file://src/renderer/src/stores/artifact-page-width.ts)
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [artifact-tile.tsx](file://src/renderer/src/features/artifacts/artifact-tile.tsx)

## 六、性能与可达性

### 6.1 大列表、大文档与大表格

- **产出品网格虚拟化**：`lib/artifacts-virtual.ts` 提供 `buildVirtualGridLayout`、`computeColumns`、`estimateCardHeight`、`findVisibleRange`、`resolveCardFocusTarget`。页面缓存上次测量的网格宽度、视口高度与单卡高度，切回产出品页时首帧即可精准虚拟化，避免跳动。回收站超过 24 项时也会启用虚拟网格，防止大批量删除后展开卡顿。
- **文档分段**：`use-doc-paragraphs` 按段落组织内容，`use-doc-actions` 负责编辑动作，避免一次性渲染整份文档。
- **表格**：`use-workbook` 管理工作簿数据与编辑范围，`workbook-sheet` 按需渲染单元格。
- **幻灯片与画布**：`use-deck`、`use-canvas-doc`、`canvas-sheets` 提供页/帧级数据；`pages-card` 只渲染页面列表与当前页的缩略信息。
- **缩略图与目录**：都受 `useInView` 控制，不在视口就不请求；`useOutline` 只对幻灯片/画布在可见时读取目录。

### 6.2 iframe 懒加载与 use-in-view

卡片与缩略图以 `useInView` 作为请求门槛；页面帧的加载由 `page-frame.tsx` 与 `artifact-iframe.tsx` 承担，`Waiting` 表示尚未就绪。`frame-link.ts` 负责 frame 级链接，避免为了定位一个 frame 而加载整份页面的所有帧。加载失败的帧由 `frame-failures.ts` 记录，`page-errors.ts` 汇总，`page-error-handoff.ts` 提供“交给会话/修复”的出口。

### 6.3 演示模式下的渲染预算

演示由 `present-stage.tsx` 统一承载，`deck-present.tsx` 与 `canvas-present.tsx` 只负责把对应内容送入舞台。`use-present-agents.ts` 管理演示时的代理光标/观众层，使舞台只渲染当前页与必要的叠加层，而不是把整份文档的所有页同时挂到 DOM。这样在长文档或多页画布上进入演示时，首帧开销与内存占用都可控。

### 6.4 键盘、焦点与状态

- **页面级快捷键**：产出品页支持 `Cmd/Ctrl+F` 聚焦搜索、`Cmd/Ctrl+A` 在全选模式下全选、`Esc` 退出全选或清空筛选；按键处理会跳过可编辑元素与已打开的设置/对话框。
- **查看器快捷键**：`keys.ts` 提供 `isEditable` 与 `modeKey` 等判断，避免在输入框内触发查看器动作；`useBackLayer` 让 Esc 优先关闭最上层的卡或面板。
- **焦点管理**：卡片网格只有一个 Tab 停靠点（由 `tabbable` 决定）；从查看器返回时聚焦原卡片；弹出式左卡/右卡关闭后焦点回到触发按钮。
- **可访问性**：变更胶囊使用 `role="status"` 与 `aria-label`；列表加载态使用 `aria-busy`；筛选结果行使用 `aria-live`；按钮均有 `aria-label` 或可见文本；`aria-pressed` 表示多选状态。

### 6.5 加载、空与失败状态

| 状态 | 组件/文件 | 表现 |
| --- | --- | --- |
| 加载中 | `viewer-states.tsx` 的 `SkeletonRows`、`StageNote` | 骨架行与舞台提示，避免空白 |
| 空查看器 | `viewer-parts.tsx` 的 `ViewerEmpty` | 无内容时的空态 |
| 页面加载 | `page-frame.tsx` 的 `Waiting` | 页面尚未就绪的等待态 |
| 页面错误 | `page-errors.ts`、`page-error-handoff.ts` | 汇总页面错误，提供复制与交给会话 |
| frame 失败 | `frame-failures.ts`、`frame-link.ts` | 记录失败 frame，避免整页失败 |
| 内容预览 | `preview-only.tsx` | 只读预览，不允许编辑 |
| 画布独立文档 | `use-canvas-doc.ts` 的 `staticCanvas` | 单文件画布的静态读取 |

**章节来源**
- [artifacts-virtual.ts](file://src/renderer/src/lib/artifacts-virtual.ts)
- [use-in-view.ts](file://src/renderer/src/features/artifacts/use-in-view.ts)
- [use-doc-paragraphs.ts](file://src/renderer/src/features/artifacts/use-doc-paragraphs.ts)
- [use-workbook.ts](file://src/renderer/src/features/artifacts/use-workbook.ts)
- [use-canvas-doc.ts](file://src/renderer/src/features/artifacts/use-canvas-doc.ts)
- [use-deck.ts](file://src/renderer/src/features/artifacts/use-deck.ts)
- [canvas-sheets.ts](file://src/renderer/src/features/artifacts/canvas-sheets.ts)
- [present-stage.tsx](file://src/renderer/src/features/artifacts/present-stage.tsx)
- [use-present-agents.ts](file://src/renderer/src/features/artifacts/use-present-agents.ts)
- [keys.ts](file://src/renderer/src/features/artifacts/keys.ts)
- [viewer-states.tsx](file://src/renderer/src/features/artifacts/viewer-states.tsx)
- [viewer-parts.tsx](file://src/renderer/src/features/artifacts/viewer-parts.tsx)
- [page-errors.ts](file://src/renderer/src/features/artifacts/page-errors.ts)
- [page-error-handoff.ts](file://src/renderer/src/features/artifacts/page-error-handoff.ts)
- [frame-failures.ts](file://src/renderer/src/features/artifacts/frame-failures.ts)
- [preview-only.tsx](file://src/renderer/src/features/artifacts/preview-only.tsx)

## 七、示例：从会话卡片到导出

下面的路径以“会话中的卡片”为起点，走完打开、切换版本、评论、导出四步，并列出每步的状态变化。

| 步骤 | 用户操作 | 状态变化 | 主要文件 |
| --- | --- | --- | --- |
| 1. 打开 | 点击会话中 `updated` 形态的卡片 | `ArtifactsStore.opened` 记录来源卡片；视图层打开主区域或面板；`ArtifactViewer` 挂载；`markArtifactOpened` 写入打开时间 | `artifact-card.tsx`、`stores/artifacts.ts`、`artifact-viewer.tsx` |
| 2. 切换版本 | 打开右侧历史卡，选择旧版本 | `ViewerState.right = 'history'`；选择后 `version` 变为旧版本；`useVersions` 提供版本列表；若此前的编辑未保存，`mayLeave` 先询问 | `version-history.tsx`、`use-versions.ts`、`artifact-unsaved.ts` |
| 3. 添加评论 | 切到 `comment` 模式，选中文本/元素并提交 | 生成 `CommentAnchor`；`use-comments` 提交并刷新线程；右卡显示评论；页面卡可按 `comments` 过滤 | `anchors.ts`、`use-comments.ts`、`comment-pop.tsx`、`comments-card.tsx` |
| 4. 导出 | 点击导出按钮，选择选项 | `ArtifactExport` 收集当前版本与页面尺寸；主进程 `print.ts` 生成结果；失败时 `toast` 提示 | `export-button.tsx`、`print.ts`、`artifact-page-width.ts` |

```mermaid
sequenceDiagram
    participant Card as "会话卡片"
    participant Page as "ArtifactsPage"
    participant View as "视图层"
    participant Viewer as "ArtifactViewer"
    participant State as "stores"
    participant Export as "ArtifactExport"

    Card->>Page: 点击卡片
    Page->>View: openArtifact
    View->>Viewer: 挂载 where=main 或 panel
    Viewer->>State: markArtifactOpened / setViewerState
    Viewer->>Viewer: 按 version 取内容
    Viewer->>State: 历史卡选择版本
    Viewer->>State: comment 模式与锚点
    Viewer->>Export: 导出当前版本
    Export-->>Viewer: 成功或失败提示
```

**图表来源**
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [artifacts-page.tsx:200-399](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L200-L399)
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)

**章节来源**
- [artifact-card.tsx:1-240](file://src/renderer/src/features/artifacts/artifact-card.tsx#L1-L240)
- [artifacts-page.tsx:200-399](file://src/renderer/src/features/artifacts/artifacts-page.tsx#L200-L399)
- [artifact-viewer.tsx:1-200](file://src/renderer/src/features/artifacts/artifact-viewer.tsx#L1-L200)
- [version-history.tsx](file://src/renderer/src/features/artifacts/version-history.tsx)
- [export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)

## 八、新增一种查看器类型

新增查看器类型不是“只加一个组件”，而是要同时打通类型识别、模式、内容读取、缩略图、导出与独立构建。推荐按以下顺序改动：

| 顺序 | 需要改动的文件/位置 | 改动内容 |
| --- | --- | --- |
| 1 | `src/shared/artifacts.ts`、`src/shared/artifact-files.ts` | 增加新的产物类型、入口文件约定与摘要字段 |
| 2 | `src/renderer/src/features/artifacts/model.ts`、`kinds.ts` | `artifactKind` 识别新类型，补充图标与名称 |
| 3 | `viewer-modes.ts` | 声明新类型可用的 `ViewerMode` 列表 |
| 4 | 新建承载组件（如 `xxx-sheet.tsx` 与 CSS） | 负责内容渲染、编辑、评论锚点与保存 |
| 5 | `artifact-viewer.tsx` | 按 `summary.type` 分派到新组件，接入外壳、工具、右卡 |
| 6 | `viewer-tools.tsx`、`tool-parts.tsx` | 提供该类型的工具栏内容，保持 `ToolContent` 契约 |
| 7 | `thumbnails.ts`、`part-thumbnails.ts` | 定义整份与部分缩略图的请求键与失效条件 |
| 8 | `export-button.tsx`、`src/main/print.ts` | 增加导出分支与打印样式 |
| 9 | `src/renderer/src/viewers/<kind>/` | 新建独立入口，复用 `common/boot.ts` 与 `common/mount.tsx` |
| 10 | `vite.viewers.config.mts` | 把新入口加入多入口构建 |
| 11 | `tools/build/viewer-parts.ts` | 在 `parts.json` 登记新查看器与语言分片 |
| 12 | `src/main/viewers.ts` | 在 `ViewerFiles` 中登记 `name`、`languages`、`aliases`、`viewerBase`、`viewerPage` |
| 13 | `stores/artifact-unsaved.ts` | 若支持编辑，增加新的未保存变更类型或复用现有类型 |
| 14 | 测试与检查 | 复用 `artifacts-isolation.test.ts` 的隔离思路，补充构建产物检查 |

其中第 10 到 12 步最容易被遗漏：只改渲染层时，主窗口内可能正常，但独立查看器会空白；只改构建不改 `ViewerFiles` 时，主进程找不到文件；只改 `name` 不改 `languages/aliases` 时，字体与语法高亮会缺失。

**章节来源**
- [viewer-modes.ts:1-24](file://src/renderer/src/features/artifacts/viewer-modes.ts#L1-L24)
- [viewer-tools.tsx](file://src/renderer/src/features/artifacts/viewer-tools.tsx)
- [thumbnails.ts](file://src/renderer/src/features/artifacts/thumbnails.ts)
- [export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [viewers.ts](file://src/main/viewers.ts)
- [artifact-unsaved.ts:1-86](file://src/renderer/src/stores/artifact-unsaved.ts#L1-L86)

## 九、排障

### 9.1 查看器空白

**现象**：查看器外壳出现，但内容区域全空；或独立查看器只显示背景。

**原因与检查**：

- `out/viewers` 未构建或构建不完整；
- `parts.json` 缺失、路径不对，主进程无法解析待加载文件；
- 文件没有随该 origin 提供，`viewerBase` 指向的目录不可读；
- `ViewerFiles` 中没有登记该查看器名称。

**处理**：重新执行独立查看器构建，确认 `out/viewers` 与 `parts.json` 同时存在；检查 `src/main/viewers.ts` 中的 `name`、`viewerBase`、`viewerPage`；确认该 origin 能直接请求到页面入口与资源。

### 9.2 字体或语法高亮缺失

**现象**：内容能显示，但字体回退、代码块没有高亮、文案缺少翻译。

**原因**：语言分片未在 `parts.json` 或 `ViewerFiles.languages/aliases` 中登记，或当前界面语言对应的别名缺失。

**处理**：在 `tools/build/viewer-parts.ts` 中登记语言分片，在 `src/main/viewers.ts` 中补齐 `languages` 与 `aliases`，重新构建并核对 `parts.json`。

### 9.3 导出排版错位

**现象**：导出结果的分页、宽度、表格列宽与屏幕不一致。

**检查顺序**：

1. 当前产物的页面宽度偏好（`stores/artifact-page-width.ts`）是否与目标纸张一致；
2. `export-button.tsx` 收集的版本与页面是否正确；
3. `out/viewers` 中的打印样式是否完整；
4. 字体是否随语言分片加载。

**处理**：先调整页面宽度并重新导出；若仍错位，检查打印样式是否被独立查看器加载，以及主进程 `print.ts` 的分页设置。

### 9.4 打印样式丢失

**现象**：屏幕上正常，打印预览没有背景、边框或分页。

**原因**：打印样式未随独立查看器构建，或 `print.ts` 打开的是未加载样式的页面。

**处理**：确认 `vite.viewers.config.mts` 的入口包含打印所需样式；确认 `print.ts` 使用的页面与主窗口同源；不要依赖屏幕专用的悬浮卡样式。

### 9.5 独立窗口无主题或语言不生效

**现象**：独立查看器是浅色/默认语言，即使主窗口是深色/中文。

**原因**：启动参数没有传入 `boot.ts`；`boot.ts` 在挂载前没有应用主题/语言；或语言分片未登记。

**处理**：检查打开独立查看器的调用方是否传入主题与语言；检查 `use-frame-params.ts` 的解析；检查 `parts.json` 的语言清单与 `ViewerFiles.aliases`。

### 9.6 iframe 白屏与 CSP 冲突

**现象**：网页类型的内容区域白屏，控制台出现 CSP 或跨源错误。

**检查**：`page-frame.tsx` 与 `artifact-iframe.tsx` 的 URL 是否指向该 origin 可访问的页面；`frame-link.ts` 是否指向存在的 frame；`page-errors.ts` 是否记录了加载错误；`frame-failures.ts` 是否有失败帧。

**处理**：确保页面与资源来自同一可访问 origin；避免在 CSP 中禁止查看器所需的脚本/样式；若只是某个 frame 失败，使用 frame 级错误提示，而不是整页重载。

### 9.7 未保存编辑在切换版本时丢失

**现象**：编辑失败后切换到历史版本，再切回最新版本，修改不见了。

**原因**：未保存修改只存在内存中的 `artifact-unsaved.ts`，并以“槽位 + 版本”为键；切换版本后编辑器读取的是当前版本的槽位，旧版本的修改不会自动显示。

**处理**：在切换版本前通过 `unsaved.ts` 的 `mayLeave` 提示保存/放弃；保存失败时保留 `keepUnsaved` 记录，并在编辑器顶部显示重试入口；不要通过刷新窗口来“保留”未保存修改，因为窗口关闭会清空该 store。

**章节来源**
- [viewers.ts](file://src/main/viewers.ts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [print.ts](file://src/main/print.ts)
- [export-button.tsx](file://src/renderer/src/features/artifacts/export-button.tsx)
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [page-frame.tsx](file://src/renderer/src/features/artifacts/page-frame.tsx)
- [page-errors.ts](file://src/renderer/src/features/artifacts/page-errors.ts)
- [frame-failures.ts](file://src/renderer/src/features/artifacts/frame-failures.ts)
- [artifact-unsaved.ts:1-86](file://src/renderer/src/stores/artifact-unsaved.ts#L1-L86)
- [unsaved.ts](file://src/renderer/src/features/artifacts/unsaved.ts)

## 十、契约—实现—测试对照表

下表把本文涉及的契约、实现位置与现有验证方式放在一起。并非每条契约都有自动化测试；没有测试的行以“构建检查/人工验证”标注，便于后续补齐。

| 契约 | 实现 | 测试/验证 |
| --- | --- | --- |
| 每种产物只提供其支持的模式，不支持时回退 `view` | `viewer-modes.ts` 的 `KIND_MODES`、`shownMode` | 人工切换类型与模式；`viewer-modes.ts` 的类型约束 |
| 查看器状态按产物隔离，隐藏产物时清理 | `stores/artifact-viewer.ts` 的 `byId`、`clearArtifactViewerState` | `artifacts-isolation.test.ts` 的清理与模式断言 |
| 列表按主机聚合，事件可增量更新 | `stores/artifacts.ts` 的 `read`、`publish`、`markSeen` | `artifacts-isolation.test.ts` 与多主机场景人工验证 |
| 列表只在可见时跟随变更 | `artifactListShown`、`artifactsChanged` | 页面/面板切换与主机断连场景人工验证 |
| 未保存修改按槽位与版本保存，保存后清除 | `stores/artifact-unsaved.ts` 的 `keepUnsaved`、`dropUnsaved` | 手动制造保存失败并重试 |
| 卡片只对可见项请求缩略图/变更/目录 | `artifact-card.tsx` 的 `useInView` 门槛 | 长列表滚动性能与网络/调用日志检查 |
| 缩略图按版本与部分失效 | `thumbnails.ts`、`artifact-card.tsx` | 切换版本、删除产物、切换主题后人工验证 |
| 评论锚点可定位到文档/页面元素 | `anchors.ts`、`use-comments.ts`、`shared/artifact-comments.ts` | 文档/画布评论定位人工验证 |
| 旧版本评论在切换版本时提示 | `use-comments.ts`、`version-history.tsx` | 切版本后查看评论提示的人工验证 |
| 独立查看器由多入口构建并生成清单 | `vite.viewers.config.mts`、`tools/build/viewer-parts.ts` | 构建后检查 `out/viewers` 与 `parts.json` |
| 主进程按名称与语言挑选文件 | `src/main/viewers.ts` 的 `ViewerFiles`、`viewerBase`、`viewerPage` | 打开独立查看器并检查加载文件 |
| 独立查看器接收主题/语言/Artifact 参数 | `viewers/common/boot.ts`、`mount.tsx`、`use-frame-params.ts` | 深色/中文/英文环境人工验证 |
| 导出由渲染层发起、主进程打印 | `export-button.tsx`、`src/main/print.ts` | 导出与打印预览人工验证；失败 toast 检查 |
| 页面尺寸影响导出排版 | `stores/artifact-page-width.ts` | 调整宽度后导出对比 |
| 演示只渲染当前舞台 | `present-stage.tsx`、`deck-present.tsx`、`canvas-present.tsx` | 长文档进入演示的首帧与内存检查 |
| 错误有加载/空/失败三态 | `viewer-states.tsx`、`viewer-parts.tsx`、`page-errors.ts`、`frame-failures.ts` | 断网/坏文件/坏 frame 场景人工验证 |
| 快捷键不会在输入框内误触发 | `keys.ts` 的 `isEditable`、页面按键处理 | 搜索框/编辑器内按键人工验证 |

**章节来源**
- [artifacts-isolation.test.ts:21](file://src/renderer/src/stores/artifacts-isolation.test.ts#L21)
- [artifacts-isolation.test.ts:94-105](file://src/renderer/src/stores/artifacts-isolation.test.ts#L94-L105)
- [artifacts.ts:1-220](file://src/renderer/src/stores/artifacts.ts#L1-L220)
- [artifact-viewer.ts:1-149](file://src/renderer/src/stores/artifact-viewer.ts#L1-L149)
- [artifact-unsaved.ts:1-86](file://src/renderer/src/stores/artifact-unsaved.ts#L1-L86)
- [viewer-modes.ts:1-24](file://src/renderer/src/features/artifacts/viewer-modes.ts#L1-L24)
- [viewers.ts](file://src/main/viewers.ts)
- [print.ts](file://src/main/print.ts)

## 结论

Artifacts 的渲染层可以概括为“一个查看器、两处宿主、三种模式、四个状态仓”：

- **两处宿主**：主区域的产出品页 + 查看器，以及会话侧面板的侧边列表 + 预览查看器；两者复用同一个 `ArtifactViewer` 与同一套外壳。
- **三种模式**：`view`、`comment`、`edit`；演示、对比、画布是各自独立的状态与舞台，不应被误认为第四、第五种模式。
- **四个状态仓**：`artifacts.ts` 管列表与选择，`artifact-viewer.ts` 管查看器状态与相机，`artifact-kept.ts` 管每产物本地偏好，`artifact-unsaved.ts` 管未保存修改。
- **一条构建链**：`vite.viewers.config.mts` 产出 `out/viewers`，`tools/build/viewer-parts.ts` 产出 `parts.json`，主进程 `viewers.ts` 按名称与语言为每个 origin 挑选文件；导出再由 `export-button.tsx` 与 `print.ts` 完成。

所有渲染内容都来自本机的 Artifact 存储：界面读取本地档案与版本文件，查看器与缩略图不依赖远端服务。排障时应优先检查“构建产物是否完整、清单是否登记、origin 是否可读、参数是否传入”，这四项能覆盖绝大多数空白、缺字体、无主题与导出错位问题。