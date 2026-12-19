# A 股界面、侧栏档案与研究视图、大盘复盘

<cite>
**本文引用的文件**
- [stock-archive-section.tsx](file://src/renderer/src/features/sidebar/stock-archive-section.tsx)
- [stocks-root-menu.tsx](file://src/renderer/src/features/sidebar/stocks-root-menu.tsx)
- [add-stock-dialog.tsx](file://src/renderer/src/features/sidebar/add-stock-dialog.tsx)
- [add-sector-dialog.tsx](file://src/renderer/src/features/sidebar/add-sector-dialog.tsx)
- [stock-plan-dialog.tsx](file://src/renderer/src/features/sidebar/stock-plan-dialog.tsx)
- [stock-thesis-dialog.tsx](file://src/renderer/src/features/ashare/stock-thesis-dialog.tsx)
- [session-phase-control.tsx](file://src/renderer/src/features/sidebar/session-phase-control.tsx)
- [stock-session-bar.tsx](file://src/renderer/src/features/ashare/stock-session-bar.tsx)
- [stock-context-popover.tsx](file://src/renderer/src/features/ashare/stock-context-popover.tsx)
- [stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx)
- [stock-prompt-templates.tsx](file://src/renderer/src/features/ashare/stock-prompt-templates.tsx)
- [stock-chat-sync.tsx](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx)
- [stock-research.ts](file://src/renderer/src/features/sidebar/stock-research.ts)
- [stock-history.tsx](file://src/renderer/src/features/sidebar/stock-history.tsx)
- [stock-status-badge.tsx](file://src/renderer/src/features/sidebar/stock-status-badge.tsx)
- [ashare-mentions.ts（渲染层）](file://src/renderer/src/features/ashare/ashare-mentions.ts)
- [ashare.css](file://src/renderer/src/features/ashare/ashare.css)
- [stock-sidebar.css](file://src/renderer/src/features/sidebar/stock-sidebar.css)
- [stocks.ts（状态仓库）](file://src/renderer/src/stores/stocks.ts)
- [stock-memory.ts（状态仓库）](file://src/renderer/src/stores/stock-memory.ts)
- [ashare-stocks.ts（共享类型）](file://src/shared/ashare-stocks.ts)
- [ashare-mentions.ts（共享解析）](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts（共享解析）](file://src/shared/stock-memory.ts)
- [agent-host.ts（共享类型）](file://src/shared/agent-host.ts)
- [sessions.ts（Agent 宿主）](file://src/agent-host/sessions.ts)
- [index.ts（预加载桥）](file://src/preload/index.ts)
- [ipc.ts（IPC 通道）](file://src/shared/ipc.ts)
- [zh-CN/session.json](file://src/shared/locales/zh-CN/session.json)
- [en/session.json](file://src/shared/locales/en/session.json)
- [zh-CN/sidebar.json](file://src/shared/locales/zh-CN/sidebar.json)
</cite>

## 目录

1. [引言](#引言)
2. [渲染层结构总览](#渲染层结构总览)
3. [组件地图](#组件地图)
4. [核心状态仓库：stocks.ts 与 stock-memory.ts](#核心状态仓库stocksts-与-stock-memoryts)
5. [数据同步与广播机制](#数据同步与广播机制)
6. [详细组件分析](#详细组件分析)
7. [完整操作路径：从侧栏到 Agent 广播刷新](#完整操作路径从侧栏到-agent-广播刷新)
8. [大盘复盘：MARKET 工作区](#大盘复盘market-工作区)
9. [提及菜单与 [[ashare:id]] 令牌](#提及菜单与-ashareid-令牌)
10. [免责声明与其界面位置](#免责声明与其界面位置)
11. [排障指南](#排障指南)
12. [性能建议](#性能建议)
13. [结论](#结论)

## 引言

本文聚焦 Kettu（本仓库）中 **A 股研究功能的渲染层**，也就是用户真正看到并操作的那一部分界面：侧栏里的股票档案分组、板块折叠、对话框、会话阶段控制、研究摘要面板、提及菜单与大盘复盘视图。它面向两类读者——希望理解界面如何搭建的开发者，以及只想知道"按钮在哪里、点下去会发生什么"的使用者。

需要先厘清一个基本事实：A 股功能是**完全本地**的。股票档案、交易预案、研究论点、研究摘要都是工作区根目录或用户数据目录下的本地 JSON / Markdown 文件（`.kettu-stock.json`、`plan-latest.json`、`thesis.json`、`research-note.md`），系统**不连接券商、不下单、不提供行情远端服务**，也不存在远端研究服务。界面上呈现的一切内容都来自本地文件与主进程扫描，Agent 的写入同样落回这些文件。因此本文所描述的所有"刷新"都是本地文件变更后的界面增量更新，而不是网络同步。

同时，所有研究输出（交易预案、研究论点、研究摘要、大盘复盘）**仅供研究参考，不构成投资建议**。这一免责声明在界面多处出现，本文最后一节会逐一定位。

本文覆盖的模块包括：`src/renderer/src/features/ashare/`、`src/renderer/src/features/sidebar/stock-*`、`src/renderer/src/stores/stocks.ts`、`src/renderer/src/stores/stock-memory.ts`、`src/shared/ashare-stocks.ts`、`src/shared/ashare-mentions.ts`、`src/shared/stock-memory.ts` 以及 `src/preload/index.ts` 中的 `window.kettu.ashareStocks` 桥接。

## 渲染层结构总览

A 股界面横跨三个层次：共享类型与校验（`src/shared`）、主进程服务与 IPC（`src/main`、`src/preload`）、渲染层组件与状态仓库（`src/renderer`）。下图展示渲染层内部各组件、状态仓库与预加载桥之间的关系。

```mermaid
graph TB
    subgraph "侧栏 features/sidebar"
        Archive["StockArchiveSection 档案分组"]
        RootMenu["StocksRootMenu 工作区根目录菜单"]
        AddStock["AddStockDialog 新建/编辑档案"]
        AddSector["AddSectorDialog 新建板块"]
        PlanDialog["StockPlanDialog 交易预案"]
        PhaseCtl["SessionPhaseControl 会话阶段"]
        ChatSync["StockChatSync 会话同步"]
        Research["StockViews / stock-research 研究视图"]
        History["stock-history 历史"]
        Badge["StockStatusBadge 状态徽标"]
    end

    subgraph "A 股功能 features/ashare"
        Thesis["StockThesisDialog 研究论点"]
        SessionBar["StockSessionBar 股票会话条"]
        Popover["StockContextPopover 上下文浮层"]
        Memory["MemoryPanel / MemoryDialog 研究摘要"]
        Templates["StockPromptTemplates 提示词模板"]
        Mentions["ashare-mentions 令牌解析"]
    end

    subgraph "状态仓库 stores"
        StocksStore["useStocksStore"]
        MemoryStore["useStockMemory"]
    end

    subgraph "桥接 preload"
        Bridge["window.kettu.ashareStocks"]
    end

    Archive --> StocksStore
    RootMenu --> StocksStore
    AddStock --> StocksStore
    AddSector --> StocksStore
    PlanDialog --> StocksStore
    Thesis --> StocksStore
    PhaseCtl --> StocksStore
    ChatSync --> Bridge
    ChatSync --> StocksStore
    Memory --> StocksStore
    Memory --> MemoryStore
    SessionBar --> StocksStore
    Popover --> StocksStore
    Popover --> MemoryStore
    Templates --> Mentions
    StocksStore --> Bridge
    StocksStore -->|"onChanged 订阅"| Bridge
```

**图来源**
- [stock-archive-section.tsx:225-321](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L225-L321)
- [stocks.ts:180-467](file://src/renderer/src/stores/stocks.ts#L180-L467)
- [index.ts:107-138](file://src/preload/index.ts#L107-L138)

渲染层的组织方式属于**按功能特性划分**（feature-based）：与股票相关的一切集中在 `features/sidebar/` 与 `features/ashare/` 两个目录，样式拆分为 `stock-sidebar.css` 与 `ashare.css`，共享的领域模型与校验集中在 `src/shared/ashare-stocks.ts`，从而保证主进程、Agent 宿主与渲染层使用同一套类型与限制（如 `PLAN_TEXT_LIMITS`、`MAX_STOCK_CONCEPTS`、`STOCK_STATUS_ORDER`）。

**本节来源**
- [stocks.ts:1-47](file://src/renderer/src/stores/stocks.ts#L1-L47)
- [ashare-stocks.ts:1-40](file://src/shared/ashare-stocks.ts#L1-L40)

## 组件地图

下表汇总了本文要逐个说明的组件、其所在文件与主要职责。所有组件都可视为"订阅 `useStocksStore` 的窄选择器 + 通过 `window.kettu.ashareStocks` 发起调用"的组合。

| 组件 | 文件 | 职责 | 主要数据来源 |
|---|---|---|---|
| 股票档案分组 | `stock-archive-section.tsx` | 按板块/状态分组渲染档案，含大盘与已结束分组 | `metaByPath`、`pinnedSectors`、`customSectors` |
| 工作区根目录菜单 | `stocks-root-menu.tsx` | 显示/切换工作区根目录、在访达中显示、重新扫描 | `rootInfo`、`chooseRoot()`、`initStocks()` |
| 新建/编辑档案对话框 | `add-stock-dialog.tsx` | 创建或编辑股票档案字段 | `createStock`、`updateStock` |
| 新建板块对话框 | `add-sector-dialog.tsx` | 新建热点板块或普通板块 | `addSector` |
| 交易预案对话框 | `stock-plan-dialog.tsx` | 编辑并保存买点/止损等预案 | `planByPath`、`savePlan` |
| 研究论点对话框 | `stock-thesis-dialog.tsx` | 编辑核心逻辑、分歧、失效条件与时间线 | `thesisByPath`、`saveThesis` |
| 会话阶段控制 | `session-phase-control.tsx` | 切换会话所属交易日与阶段 | `sessionDates`、`setSessionDate` |
| 股票会话条 | `stock-session-bar.tsx` | 会话顶部展示股票身份、身位、预案与入口 | `metaByPath`、`planByPath`、`thesisByPath` |
| 上下文浮层 | `stock-context-popover.tsx` | 展示基础档案与对话记忆的发送状态及快捷入口 | `metaByPath`、`planByPath`、`thesisByPath`、`useStockMemory` |
| 研究摘要面板 | `stock-memory.tsx` | 展示来源会话、研究摘要、编辑徽标与发送状态 | `useStockMemory`、`sessionDates` |
| 提示词模板 | `stock-prompt-templates.tsx` | 预置研究提示词，插入提及令牌 | `ashare-mentions` |
| 股票会话同步 | `stock-chat-sync.tsx` | 同步会话内容、会话日期归属到宿主 | `window.kettu.ashareStocks.syncChat`、`sessions.setStockSessionDate` |
| 研究视图与历史 | `stock-history.tsx`、`stock-research.ts` | 档案视图容器与历史记录 | `StockViews` |
| 状态徽标 | `stock-status-badge.tsx` | 展示持仓/观察/跟踪/已结束状态 | `StockStatus` |

**本节来源**
- [stock-archive-section.tsx:225-321](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L225-L321)
- [stocks.ts:48-138](file://src/renderer/src/stores/stocks.ts#L48-L138)

## 核心状态仓库：stocks.ts 与 stock-memory.ts

### useStocksStore 的状态结构

`useStocksStore` 是所有侧栏与对话框组件的"单一事实来源"。它的状态可分为四类：

| 类别 | 字段 | 说明 |
|---|---|---|
| 加载状态 | `loaded`、`error`、`rootInfo` | 是否完成首次加载、错误字符串、根目录信息 |
| 数据映射 | `metaByPath`、`planByPath`、`thesisByPath` | 以项目路径为键的档案、预案、论点映射 |
| 板块与偏好 | `pinnedSectors`、`customSectors`、`collapsedSectors`、`closedExpanded` | 热点板块、自定义板块、折叠状态、已结束分组展开 |
| 对话框与会话阶段 | `addDialogOpen`、`editingPath`、`planDialogPath`、`thesisDialogPath`、`addSectorDialogMode`、`sessionDates` | 哪个对话框打开、编辑哪个档案、会话所属交易日与阶段 |

这种"映射 + 打开路径"的设计让组件只需读取 `planDialogPath === project.path` 即可决定是否渲染对话框，无需额外的可见性状态，也让删除档案时能顺带关闭指向被删路径的对话框。

**本节来源**
- [stocks.ts:48-110](file://src/renderer/src/stores/stocks.ts#L48-L110)

### 关键方法与 IPC 对应关系

store 的每个方法几乎都对应一个 `window.kettu.ashareStocks` 或宿主方法调用。下表列出主要方法及其底层通道：

| store 方法 | 底层调用 | IPC / 宿主通道 |
|---|---|---|
| `initStocks()` | `getRoot`、`ensureMarket`、`scanRoot`、`readMetaBatch` 等 | `ashare-stocks:get-root`、`ensure-market`、`scan-root`、`read-meta-batch` |
| `refreshForProjects(paths)` | `readMetaBatch`、`readPlanBatch`、`readThesisBatch` | `ashare-stocks:read-meta-batch` 等 |
| `createStock(input)` | `create` | `ashare-stocks:create` |
| `updateStock(path, patch)` | `updateMeta` | `ashare-stocks:update-meta` |
| `deleteStock(path)` | `delete` | `ashare-stocks:delete` |
| `savePlan(path, input)` | `writePlan` | `ashare-stocks:write-plan` |
| `saveThesis(path, input)` | `writeThesis` | `ashare-stocks:write-thesis` |
| `lookupCode(code)` | `lookupCode` | `ashare-stocks:lookup-code` |
| `chooseRoot()` | `chooseRoot`、`ensureMarket`；用返回的 `discovered` 注册项目 | `ashare-stocks:choose-root`、`ensure-market` |
| `applyExternalChange(event)` | `readSectors`、`refreshForProjects`、`undoRole/Plan/Thesis` | `ashare-stocks:changed` 事件后处理 |
| `toggleSectorPinned(sector)` | `setSectorPinned` | `ashare-stocks:set-sector-pinned` |
| `addSector(sector, mode)` | `setSectorPinned` 或 `addCustomSector` | `set-sector-pinned` / `add-custom-sector` |
| `removeEmptySector(sector)` | `removeCustomSector`、`setSectorPinned` | `remove-custom-sector` / `set-sector-pinned` |
| `setSessionDate(id, meta)` | 先写本地，再推送宿主 | `sessions.setStockSessionDate` |
| `hydrateSessionDate(id, meta)` | 仅写本地 `sessionDates` 与 `localStorage` | 无 |
| `ensureSessionDate(id, createdAt)` | 缺阶段时用 `hydrateSessionDate` 补齐推断值 | 无 |

`chooseRoot` 并不只是一个选择器调用：它拿到 `{ rootPath, discovered }` 后更新 `rootInfo`，调用 `ensureMarket` 确保 MARKET 工作区存在，把 `[market, ...result.discovered]` 交给 `registerProjects`，最后调用 `refreshForProjects(localPaths())`。`scanRoot` 是 `initStocks` 的路径；`chooseRoot` 使用的是主进程返回的 `discovered` 列表。切换根目录时 store **不逐项清空**旧映射，而是用本次批量读取结果整体替换 `metaByPath`、`planByPath`、`thesisByPath`；如果旧项目仍在 `useProjectsStore` 的本地路径集合中，它仍会被重新读取，排障时不要假设 `chooseRoot` 会删除旧项目记录。

**本节来源**
- [stocks.ts:160-330](file://src/renderer/src/stores/stocks.ts#L160-L330)
- [index.ts:107-138](file://src/preload/index.ts#L107-L138)

### useStockMemory 状态仓库

研究摘要面板使用独立的状态仓库 `@renderer/stores/stock-memory`。`useStockMemory({ projectPath, sessionId, draftKey })` 同时读取三类数据：

| 返回值 | 来源 | 说明 |
|---|---|---|
| `info` | `useSessionsStore.byId[sessionId].stockMemory` | 宿主侧摘要摘要信息：`ids`、`revision`、`edited`、`status` |
| `profileInfo` | `useSessionsStore.byId[sessionId].stockProfile` | 基础档案发送信息：`sentKey`、`failedKey`、`readFailed` |
| `draft` | `useStockDrafts[draftKey]` | 无会话或未落盘时的本地草稿 |
| `edited` | `info?.edited ?? draft?.edited ?? false` | **独立字段**，表示摘要正文是否被手工编辑过 |
| `status` | `StockMemoryDeliveryStatus` | `pending` / `sent` / `failed`，无 `info` 且无 `draft` 时派生为 `empty` |
| `memory` | `draft ??` 按 `revision` 命中的宿主摘要 | 当前展示的摘要正文 |
| `mode` | 内部状态 | `select` / `edit` / `closed`；有可选来源且无草稿时默认 `select` |

摘要内容结构由共享模块 `@shared/stock-memory` 定义：`ids`（来源会话 ID 列表）、`text`（摘要正文）、`edited`（是否被用户手工修改），并受 `MAX_STOCK_MEMORY`（16000 字符）与 `MAX_STOCK_SOURCES`（40 个来源）限制。`MemoryDialog` 在无 `sessionId` 时通过 `setStockDraft(draftKey, value)` 暂存草稿，这就是"对话框关闭时草稿保留策略"在摘要场景下的实现。

**本节来源**
- [stock-memory.ts（状态仓库）:18-70](file://src/renderer/src/stores/stock-memory.ts#L18-L70)
- [stock-memory.ts（共享解析）:1-23](file://src/shared/stock-memory.ts#L1-L23)

### 发送状态：profileInfo、edited 与 StockMemoryDeliveryStatus

发送状态不再把"已手动编辑"混进投递状态，而是拆成两条独立信息：

- **基础档案状态**由 `StockContextPopover` 在渲染时计算。它先用 `stockProfileKeyOf(meta, plan ?? null, now, thesis ?? null)` 得到当前档案键；`sentKey` 与当前键相等时为 `sent`；否则 `readFailed` 为真或 `failedKey` 与当前键相等时为 `failed`；其余为 `pending`。没有 `sessionId` 时直接为 `pending`。
- **对话记忆状态**直接使用 `useStockMemory` 返回的 `status`。宿主 `SessionSummary.stockMemory.status` 的推导规则是：当前投递记录中的 `sentMemoryRevision` 等于摘要 `revision` 时为 `sent`；否则 `stockFailure.memoryRevision` 等于 `revision` 时为 `failed`；否则为 `pending`。渲染层再补充 `empty`：当既没有宿主摘要信息、也没有本地草稿时显示 `empty`。
- **`edited` 是独立字段**。`edited` 为真时，`MemoryPanel` 在"研究摘要"标题行显示"已手动编辑"徽标；它不会改变发送状态，也不会把状态变成过去的 `edited` / `synced`。

```mermaid
flowchart LR
    Facts["档案 / 预案 / 研究论点 / 当前日期阶段"] --> Key["stockProfileKeyOf"]
    Key --> Compare{"与 sentKey 相等?"}
    Compare -->|是| Sent["已发送"]
    Compare -->|否| FailedCheck{"readFailed 或 failedKey 相等?"}
    FailedCheck -->|是| Failed["发送失败"]
    FailedCheck -->|否| Pending["待发送"]
    HostStatus["宿主 StockMemorySummary.status"] --> Mem["对话记忆状态"]
    None["无宿主摘要且无草稿"] --> Empty["未选择"]
```

**图来源**
- [stock-context-popover.tsx:44-58](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L44-L58)
- [stock-memory.ts（状态仓库）:58-70](file://src/renderer/src/stores/stock-memory.ts#L58-L70)
- [sessions.ts:3231-3243](file://src/agent-host/sessions.ts#L3231-L3243)
- [ashare-stocks.ts:952-958](file://src/shared/ashare-stocks.ts#L952-L958)

`stockProfileKeyOf` 的输入包含 `now`，而 `StockSessionBar` 每分钟刷新一次 `now` 并传给浮层。因此即使档案文本没有变化，`now` 进入新的交易日或会话阶段后，当前档案键也会变化，基础档案状态会回到"待发送"，直到下一次普通消息重新附加当前档案。这正是"变化随下一条普通消息生效"的状态表现。

**本节来源**
- [stock-context-popover.tsx:25-58](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L25-L58)
- [stock-session-bar.tsx:38-55](file://src/renderer/src/features/ashare/stock-session-bar.tsx#L38-L55)
- [ashare-stocks.ts:952-958](file://src/shared/ashare-stocks.ts#L952-L958)

## 数据同步与广播机制

### 订阅与增量刷新

渲染层并不知道主进程或 Agent 何时修改了文件。它的同步依赖一条单向链路：主进程在写盘后广播 `ashare-stocks:changed` 事件，预加载桥通过 `onChanged` 暴露订阅，store 的 `applyExternalChange` 处理该事件。

```mermaid
sequenceDiagram
    participant Agent as "Agent 宿主"
    participant Main as "主进程"
    participant Preload as "preload 桥"
    participant Store as "useStocksStore"
    participant UI as "侧栏与对话框"
    participant Toast as "Toast 提示"

    Agent->>Main: 写入 plan-latest.json / thesis.json
    Main->>Preload: 广播 ashare-stocks:changed
    Preload->>Store: onChanged(listener) 触发
    Store->>Store: applyExternalChange(event)
    Store->>Store: registerProjects(addedPaths)
    Store->>Main: getPinnedSectors / getCustomSectors
    Store->>Main: readMetaBatch / readPlanBatch / readThesisBatch
    Main-->>Store: 返回最新批量数据
    Store->>UI: set() 更新 metaByPath / planByPath / thesisByPath
    Store->>Toast: toast(summary, 撤销按钮)
    UI-->>UI: 窄选择器组件重渲染
```

**图来源**
- [stocks.ts:392-420](file://src/renderer/src/stores/stocks.ts#L392-L420)
- [index.ts:120-121](file://src/preload/index.ts#L120-L121)

`applyExternalChange` 的实现要点有三：

1. 若事件带 `addedPaths`（例如 Agent 新建了档案），先 `registerProjects` 把新路径加入 `useProjectsStore`，否则侧栏根本不会渲染它。
2. 用 `Promise.allSettled` 并行执行"重新读取板块偏好"与"刷新本地路径数据"，任一失败不会阻断另一个，但失败会写入 `error` 供界面显示"不可用"与重试按钮。
3. 无论成功与否都弹出 `toast(summary)`，若事件带 `undoId`，toast 附带"撤销"按钮，点击后调用 `undoRole` / `undoPlan` / `undoThesis`，再刷新并提示成功。

**本节来源**
- [stocks.ts:392-430](file://src/renderer/src/stores/stocks.ts#L392-L430)

### 增量刷新的分块与竞态防护

`refreshForProjects` 不是"全量重扫"，而是**按路径分块批量读取**：每 500 个路径一组，并行调用 `readMetaBatch`、`readPlanBatch`、`readThesisBatch`，最后用 `Object.assign({}, ...)` 合并成三张新映射表。它使用模块级 `refreshVersion` 计数器：进入时 `++refreshVersion` 记录版本，返回后若 `version !== refreshVersion` 说明期间又发起了更新，直接丢弃本次结果。这避免了"旧请求晚到覆盖新数据"的经典竞态。

切换工作区根目录时，`chooseRoot` 更新 `rootInfo`、确保 MARKET 并注册 `result.discovered`，随后调用 `refreshForProjects(localPaths())`。三张映射表被本次读取结果整体替换，因此界面看到的是重建后的本地路径视图；旧项目是否消失取决于它是否仍在 `useProjectsStore` 的本地项目集合中。同时 `++refreshVersion` 出现在每次写操作（`createStock`、`updateStock`、`savePlan`、`saveThesis` 等）之后，保证写操作的本地更新不会被并发刷新覆盖。

**本节来源**
- [stocks.ts:27-35](file://src/renderer/src/stores/stocks.ts#L27-L35)
- [stocks.ts:191-216](file://src/renderer/src/stores/stocks.ts#L191-L216)
- [stocks.ts:283-295](file://src/renderer/src/stores/stocks.ts#L283-L295)

### 乐观更新与回滚

A 股渲染层并未对所有操作采用**乐观更新**，而是按操作性质区分：

- **板块置顶 `toggleSectorPinned` 是乐观更新**：先本地翻转 `pinnedSectors`，再调用主进程持久化；若持久化失败，恢复到翻转前的快照，并以 `warning` 语气 toast「置顶失败」。所有置顶类操作通过 `queuePinUpdate` 串行化（`pinQueue` 链），避免快速连点时后发请求覆盖先前结果。
- **档案创建/更新/预案/论点保存是"成功后再写本地"**：先 `await` 主进程写入，成功后才 `set` 更新映射并 `++refreshVersion`。若主进程拒绝（例如休市日、字段超长），异常向上抛出，由对话框捕获并就地展示错误，本地映射保持不变，因此不需要回滚。
- **`removeEmptySector` 不是乐观的**：先请求主进程，成功后 `set` 新列表；失败时 toast「移除板块失败」并附带错误详情。

这种区分体现了一个原则：**界面偏好（置顶、折叠）值得乐观以保持手感，业务数据（档案、预案、论点）必须以后端校验为准**。因为共享层的 `parseStockTradePlanInput` 会拒绝休市日与非交易日，`parseStockTradePlan` 会拒绝空触发条件与超长文本，乐观更新只会造成"看起来成功、实际被拒"的错觉。

**本节来源**
- [stocks.ts:340-390](file://src/renderer/src/stores/stocks.ts#L340-L390)
- [stocks.ts:230-265](file://src/renderer/src/stores/stocks.ts#L230-L265)
- [ashare-stocks.ts:151-185](file://src/shared/ashare-stocks.ts#L151-L185)

### 会话日期归属：本地优先、宿主回写与去重

会话的交易日与阶段有两个存放位置：渲染层本地 `sessionDates`（持久化到 `localStorage` 键 `kettu:stock-session-dates:v1`）与宿主 `SessionSummary.stockSessionDate`。`SessionSummary` 新增的 `stockSessionDate` 是可选的部分字段 `{ tradeDate?, phase? }`，允许只保存日期或只保存阶段。

`resolveStockSessionAttribution(saved, createdAt)` 的规则是：

1. `saved.tradeDate` 合法时使用该值，否则用 `tradeDateFromEpoch(createdAt)` 按创建时间推导交易日。
2. `saved.phase` 合法时使用该值，否则用 `inferBeijingSessionPhase(new Date(createdAt))` 按北京时间推断阶段。

因此它既能接受完整保存值，也能在字段缺失时补齐，并且对同一 `createdAt` 是确定性的。

`StockChatSync` 在每次会话、线程或股票状态变化时遍历本地股票会话，处理日期归属：

- **本地没有记录、宿主有 `stockSessionDate`**：用宿主元信息与 `createdAt` 调 `resolveStockSessionAttribution`，再通过 `stocks.hydrateSessionDate` 只写入本地。
- **本地有记录**：同时解析宿主与本地归属（都以 `createdAt` 补齐），比较 `tradeDate` 与 `phase`；不一致时**以本地为准**，调用 `sessions.setStockSessionDate` 回写宿主。回写使用 `syncedSessionDates` 去重，避免重复请求；失败时移除去重键以便下次重试。
- **无论哪种情况**：随后调用 `stocks.ensureSessionDate(summary.id, summary.createdAt)` 补全缺失阶段。

```mermaid
flowchart TD
    Local{"本地 sessionDates 有记录?"}
    Local -->|否| Host{"宿主 stockSessionDate 存在?"}
    Host -->|是| Hydrate["resolveStockSessionAttribution<br/>hydrateSessionDate 仅本地"]
    Host -->|否| Infer["ensureSessionDate 按 createdAt 推断<br/>经 hydrateSessionDate 仅本地"]
    Local -->|是| Compare{"解析后的本地与宿主一致?"}
    Compare -->|否| WriteBack["以本地为准<br/>sessions.setStockSessionDate 回写并去重"]
    Compare -->|是| Skip["不写入"]
    Hydrate --> Ensure["ensureSessionDate 补全阶段"]
    Infer --> Ensure
    WriteBack --> Ensure
    Ensure --> Sync["syncChat 携带 tradeDate / phase"]
```

**图来源**
- [stock-chat-sync.tsx:68-101](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L68-L101)
- [stocks.ts:296-332](file://src/renderer/src/stores/stocks.ts#L296-L332)
- [ashare-stocks.ts:632-671](file://src/shared/ashare-stocks.ts#L632-L671)
- [agent-host.ts:1108-1116](file://src/shared/agent-host.ts#L1108-L1116)

三种 store 方法的分工必须区分：

- `setSessionDate(id, meta)` 是**用户显式修改**：校验交易日与阶段后，写本地存储、更新 store，并 fire-and-forget 调用 `sessions.setStockSessionDate` 推送宿主。
- `hydrateSessionDate(id, meta)` 是**仅本地注入**：校验并去重后只写本地存储与 store，不推送宿主。
- `ensureSessionDate(id, createdAt)` 在已有阶段时直接返回；否则以已有交易日或 `todayTradeDate(now)` 加推断阶段调用 `hydrateSessionDate`。因此**自动推断出的日期/阶段不会立即写回宿主**，只有用户显式修改或 `StockChatSync` 发现本地与宿主不一致时才会回写。

**本节来源**
- [stocks.ts:296-332](file://src/renderer/src/stores/stocks.ts#L296-L332)
- [stock-chat-sync.tsx:68-101](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L68-L101)

### 对话框关闭的草稿策略

不同对话框的草稿策略不一致，需要按组件分别理解：

- **交易预案 / 研究论点**：以 `planDialogPath` / `thesisDialogPath` 作为"打开"信号。关闭时 store 将路径置空（`closePlanDialog` / `closeThesisDialog`），组件卸载。是否保留未保存内容取决于组件内部是否把编辑值提升到 store 或本地持久化——共享层只校验，不负责草稿。重新打开时会重新读取 `planByPath` / `thesisByPath` 中的已保存版本。
- **新建/编辑档案**：`openEditDialog(path)` 会先把 `addDialogOpen` 置 false 再设置 `editingPath`，`closeStockDialog` 同时清空两者，因此关闭即丢弃未提交的输入；但校验失败时对话框**不会关闭**，错误就地显示，用户输入得以保留。
- **研究摘要**：`MemoryDialog` 在提交前若校验或保存失败，会 `setError` 并保持打开，用户已生成的文本不丢失；无会话场景下通过 `setStockDraft` 写入草稿键，使摘要能在对话框之外暂存。摘要保存成功后 `edited` 作为独立字段写回，发送状态则由宿主与本地草稿重新推导。

**本节来源**
- [stocks.ts:306-330](file://src/renderer/src/stores/stocks.ts#L306-L330)
- [stock-memory.tsx:120-175](file://src/renderer/src/features/ashare/stock-memory.tsx#L120-L175)

## 详细组件分析

### 侧栏股票档案分组（StockArchiveSection）

**视觉结构**：整个区块是一个 `<section>`，`aria-label` 取自 `stock.archive`。顶部标签行左侧是"股票档案"标题，右侧是"新建档案"按钮与 `StocksRootMenu`。主体按以下顺序渲染：大盘项目（`kind === 'market'`）→ 热点板块组 → 其他板块组 → 可折叠的"已结束"分组。

```mermaid
flowchart TD
    Start["StockArchiveSection 渲染"] --> Loaded{"loaded?"}
    Loaded -->|否| Skeleton["显示骨架屏"]
    Loaded -->|是| Error{"error?"}
    Error -->|是| Alert["role=alert 提示不可用 + 重试按钮"]
    Error -->|否| Views["StockViews 视图容器"]
    Views --> Markets["大盘项目列表"]
    Views --> Hot["热点板块组"]
    Views --> Regular["其他板块组"]
    Views --> Closed{"存在已结束档案?"}
    Closed -->|是| ClosedToggle["已结束折叠分组"]
    Closed -->|否| End["结束"]
```

**图来源**
- [stock-archive-section.tsx:262-321](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L262-L321)

**分组算法**：`groupActiveBySector` 先把状态非 `closed` 的个股按 `stockSectorKey(meta)` 分桶。`stockSectorKey` 的取值优先级是"当前身位主题 > `sector` > 空字符串"。桶内记录 `minOrder`（取 `STOCK_STATUS_ORDER` 最小值，即持仓优先）与 `hasHolding`。排序规则依次为：有名称的板块优先（空键"未分类"排最后）、状态序更靠前优先、条目数更多优先、最后按 `zh-Hans-CN` 本地化比较板块名。热点组由 `pinnedSectors` 驱动，允许"置顶了但还没有档案"的空板块；普通组由"有名称且未置顶"的板块加上 `customSectors` 中尚未出现的自定义空板块组成，"未分类"桶（空键）固定追加在最后。

**交互状态**：每个板块行是一个带 `aria-expanded` 的按钮，点击调用 `toggleSectorCollapsed(key)`，折叠状态写入 `localStorage` 键 `kettu:stock-collapsed-sectors:v1`。板块行右侧有三个工具按钮：空板块时出现"移除板块"（`removeEmptySector`）、置顶/取消置顶（`toggleSectorPinned`）、在该板块内新建档案（`openAddDialog(key)`，会把板块名作为默认值）。板块内为空时显示"空板块"占位与一个内联"添加"按钮。

**主要 props**：`projects`（来自 `useProjectsStore` 的项目列表）与 `renderProject`（渲染单行的回调）。组件本身**不接收数据映射**，而是通过 `useStocksStore` 的窄选择器读取 `metaByPath`、`loaded`、`error`、`closedExpanded`、`pinnedSectors`、`customSectors`。计算档案列表时，它只保留"在 `metaByPath` 中且 `hostOfPath(path) === null`（本地路径）"的项目，因此宿主路径不会混入 A 股档案。

**加载/空态/错误态**：`loaded === false` 时显示两条骨架；`error` 非空时显示 `role="alert"` 的"不可用"文案与"重试"按钮（调用 `initStocks()`）；正常但某组为空时显示对应的空组文案（如 `stock.emptyHotSectors`）；已结束分组默认折叠，标题带计数。

**可访问性**：所有图标按钮均提供 `title` 与 `aria-label`；折叠按钮使用 `aria-expanded`；板块名使用 `truncate` + `title` 防止溢出丢失信息；分组标题使用 `<h3>`。

**本节来源**
- [stock-archive-section.tsx:26-95](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L26-L95)
- [stock-archive-section.tsx:97-223](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L97-L223)
- [stock-archive-section.tsx:225-321](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L225-L321)
- [stocks.ts:452-467](file://src/renderer/src/stores/stocks.ts#L452-L467)

### 工作区根目录菜单（StocksRootMenu）

该菜单嵌在档案区块标题行右侧，负责展示当前工作区根目录（`rootInfo`）并提供三个操作：选择根目录、在访达中显示当前根目录、重新扫描。点击"选择根目录"调用 `chooseRoot()`，成功时返回 `{ rootPath, discovered }`，store 随即更新 `rootInfo`、确保 MARKET 存在、注册新发现的项目并刷新数据；失败会以 warning toast 显示错误。选择"在访达中显示"调用 `window.kettu.shell.showItem(root)`；选择"重新扫描"调用 `initStocks()`，后者会重新 `getRoot`、`ensureMarket`、`scanRoot` 并批量读取。这是"切换根目录"和"重新扫描"的主要入口，也是排障时首先检查的位置。

**本节来源**
- [stocks-root-menu.tsx:17-58](file://src/renderer/src/features/sidebar/stocks-root-menu.tsx#L17-L58)
- [stocks.ts:283-295](file://src/renderer/src/stores/stocks.ts#L283-L295)

### 新建/编辑档案对话框（AddStockDialog）

**视觉结构**：一个 `Dialog`，字段包括代码、名称、状态、建仓/关注日期、板块、概念（最多 `MAX_STOCK_CONCEPTS` 个）、备注与当前身位。编辑模式下标题变为"编辑档案"，并预填 `metaByPath[editingPath]`。代码输入触发 `lookupCode` 做本地名称补全（不联网，仅依赖本地/内置映射）。

**交互状态**：提交按钮在保存期间进入忙碌态并禁用；提交成功后调用 `closeStockDialog()`；失败时对话框保持打开并显示错误，字段不丢失。概念输入由共享的 `parseConceptInputText` 按中英文逗号、顿号、分号、空白切分并去重截断，因此"输入了 20 个概念只保存了 10 个"是预期行为。

**校验联动**：共享层 `parseCreateStockProjectInput` 要求 `kind` 为 `stock` 或 `market`、状态合法、日期为有效交易日、名称非空且不超过 60 字符；个股必须有六位代码，`market` 必须使用 `MARKET` 代码；并且**只有个股允许设置身位**（`currentRole`），否则抛错。这意味着在界面上给大盘项目填身位会被拒绝。

**props 与 store**：组件本身无外部 props，全部通过 store 的 `addDialogOpen`、`addDefaultSector`、`editingPath` 与 `createStock` / `updateStock` / `closeStockDialog` 驱动。

**本节来源**
- [stocks.ts:306-315](file://src/renderer/src/stores/stocks.ts#L306-L315)
- [ashare-stocks.ts:328-400](file://src/shared/ashare-stocks.ts#L328-L400)

### 新建板块对话框（AddSectorDialog）

由 `addSectorDialogMode`（`'hot'` 或 `'regular'`）控制打开。热点模式调用 `setSectorPinned(sector, true)` 并把返回的完整置顶列表写回 `pinnedSectors`；普通模式调用 `addCustomSector` 并写回 `customSectors`。两者都通过 `queuePinUpdate` 串行化。板块名经共享的 `normalizeSectorName` 校验：去空白后非空、长度不超过 40、不含控制字符。这解释了为何某些含特殊控制符的名称会被拒绝。

**本节来源**
- [stocks.ts:316-336](file://src/renderer/src/stores/stocks.ts#L316-L336)
- [ashare-stocks.ts:54-67](file://src/shared/ashare-stocks.ts#L54-L67)

### 交易预案对话框（StockPlanDialog）

**视觉结构**：由 `planDialogPath` 控制。核心字段是"买点触发"`buyTrigger` 与"止损触发"`stopLossTrigger`（必填其至少一项），可选字段包括支撑位、压力位、仓位上限、失效条件与备注。默认交易日为 `todayTradeDate()`。

**校验与拒绝**：保存时主进程使用 `parseStockTradePlanInput`：字段集合必须恰好是 `tradeDate` 加 `PLAN_TEXT_LIMITS` 的键；`tradeDate` 必须是交易日，否则报错"`YYYY-MM-DD` 为休市日，请选择交易日"；`buyTrigger` 与 `stopLossTrigger` 不能同时为空；各字段长度上限为 400 / 400 / 80 / 80 / 80 / 400 / 1500。因此"预案保存被拒"的两种典型原因在界面层就能被识别：**选择了休市日**，或**文本超长**。

**状态与保存**：`savePlan` 成功后才把返回的 `StockTradePlan` 写入 `planByPath` 并 `++refreshVersion`，失败则抛出由对话框展示，映射不变。保存成功后，浮层用于比较的当前档案键会因 `plan ?? null` 变化而改变，基础档案发送状态回到"待发送"，直到下一条普通消息重新附加档案。删除走 `deletePlan`，成功后从映射中移除。

**本节来源**
- [stocks.ts:266-282](file://src/renderer/src/stores/stocks.ts#L266-L282)
- [ashare-stocks.ts:137-215](file://src/shared/ashare-stocks.ts#L137-L215)

### 研究论点对话框（StockThesisDialog）

由 `thesisDialogPath` 控制，编辑 `StockThesis` 的 `coreLogic`（必填，≤500）、`keyDivergence`（≤400）、`invalidation`（≤400）、`details`（≤4000，多行）与 `timeline`（最多 `MAX_THESIS_TIMELINE_ITEMS` = 30 条，每条为交易日 + ≤200 字符摘要）。保存时 `saveThesis` 写入 `thesis.json` 并更新 `thesisByPath`；论点带有 `updatedBy`（`user` / `agent`）以区分来源，界面上可据此提示"由 Agent 更新"。由于 `stockProfileKeyOf` 也把研究论点纳入档案键，保存论点同样会把基础档案状态置为待发送。

**本节来源**
- [stocks.ts:246-265](file://src/renderer/src/stores/stocks.ts#L246-L265)
- [ashare-stocks.ts:190-290](file://src/shared/ashare-stocks.ts#L190-L290)
- [stock-context-popover.tsx:44-58](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L44-L58)

### 会话阶段控制（SessionPhaseControl）与股票会话条（StockSessionBar）

**会话阶段控制**：四个阶段常量 `STOCK_SESSION_PHASES` 为 `pre`（盘前）、`intraday`（盘中）、`post`（盘后）、`event`（事件）。`SessionPhaseControl` 展示当前交易日与阶段，阶段下拉只列出 `pre` / `intraday` / `post`，选择后调用 `setSessionDate(id, { tradeDate, phase })`；用户显式修改会同时写本地并推送宿主。下拉中的"编辑日期"打开 `SessionDateDialog`。显示值优先取 `sessionDates[id]`，缺失日期时用 `sessionTradeDate`，缺失阶段时用 `inferBeijingSessionPhase(createdAt)` 推断，避免旧会话显示空白。

**股票会话条**：位于会话顶部，用 `metaByPath[projectPath]` 展示股票名称、代码与当前身位（`stockSectorKey(meta)` + `meta.currentRole?.role`）。它同时提供状态徽标、交易预案按钮、研究论点按钮与 `StockContextPopover`；`now` 每分钟刷新，供预案日期状态与档案发送状态计算使用。当档案缺失时整个会话条不渲染。

**本节来源**
- [session-phase-control.tsx:20-96](file://src/renderer/src/features/sidebar/session-phase-control.tsx#L20-L96)
- [stock-session-bar.tsx:16-136](file://src/renderer/src/features/ashare/stock-session-bar.tsx#L16-L136)
- [stocks.ts:296-332](file://src/renderer/src/stores/stocks.ts#L296-L332)

### 上下文浮层（StockContextPopover）

悬浮在档案行或会话标题上，读取 `metaByPath`、`planByPath`、`thesisByPath` 与 `useStockMemory`，展示当前档案、交易预案、研究论点的摘要，并提供"编辑档案""编辑/添加预案""记录/编辑研究论点"入口（分别调用 `openEditDialog`、`openPlanDialog`、`openThesisDialog`）。它不发起写操作，失败态仅表现为数据缺失时的降级文案。

**发送状态区**：浮层顶部新增两列整体状态，左列"基础档案"、右列"对话记忆 · N"，分别由 `DeliveryStatusRow` 渲染 `role="status"` 与 `data-sync`。基础档案状态按前述 `stockProfileKeyOf` 规则计算；对话记忆状态直接来自 `useStockMemory().status`，无摘要且无草稿时显示"未选择"。在"基础档案"标签页内，标题行也再次显示基础档案的发送状态，方便用户在查看字段时直接看到当前档案是否已发送。

**预览文案**：浮层底部固定展示"变化随下一条普通消息附加。股票会话默认隔离通用项目记忆；已发给模型的内容及外部 Agent 原生记忆无法彻底清除。以 / 开头的命令不会触发股票增量更新。"该文案与 `stockMemory.sendHint` 共同声明：发送状态只汇总基础档案与对话记忆两项整体状态，修改只影响后续对话，已发送或写入外部 Agent 原生记忆的内容无法彻底清除。

**可访问性**：浮层触发器带 `title` 与 `aria-label`，标签页 `TabsList` 带 `aria-label`，两个状态都是 `role="status"`；来源行、编辑按钮均为可聚焦按钮。

**本节来源**
- [stock-context-popover.tsx:25-117](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L25-L117)
- [stock-context-popover.tsx:144-164](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L144-L164)
- [stock-context-popover.tsx:238-248](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L238-L248)
- [zh-CN/session.json:60-86](file://src/shared/locales/zh-CN/session.json#L60-L86)

### 研究摘要面板（MemoryPanel / MemoryDialog）

**MemoryPanel** 是摘要的只读展示区：

- **来源标题行**：左侧"记忆来源"，中间是发送状态徽标（`role="status"`、`data-sync={status}`），右侧"管理来源"按钮。状态为 `empty` 时显示"未选择"，否则显示"待发送 / 已发送 / 发送失败"。发送状态已经移到来源标题行，不再放在摘要正文区域。
- **来源列表**：每条来源按 `sessionTradeDate` 的本地归属显示"交易日 · 阶段 · 北京时间"，点击可跳转到该会话（`openSession`）；来源已被删除时按钮禁用并显示"来源已移除"。
- **摘要标题行**：显示"研究摘要"；若 `edited` 为真，额外显示独立的"已手动编辑"徽标；右侧"编辑"按钮切到编辑模式。`edited` 与发送状态互不影响。
- **摘要正文**：`white-space: pre-wrap` 的纯文本，可选中复制；正文下方显示 `stockMemory.sendHint`，说明保存或移除后随下一条普通消息生效，且已发送内容无法彻底清除。
- **空态**：没有 `memory` 时显示空态文案"未继承其他对话。可从同一标的选择研究记录。"；此时状态徽标仍可能显示"未选择"（无宿主摘要且无草稿）或"待发送"（有草稿但尚未发送）。

**MemoryDialog** 是选择来源与编辑正文的对话框。它做三件事：

1. **筛选候选来源**：从 `useSessionsStore` 中取同项目、`origin === 'user'`、未 prepared、未归档且非当前会话的行，按交易日分组（`Map.groupBy` + `sessionTradeDate`），便于用户按"哪天的盘后"挑选。
2. **生成摘要**：调用 `host('sessions.summarizeStock', { projectPath, ids, correction })`。若原摘要被手工编辑过且所选来源未变，会把旧文本作为 `correction` 传入，让摘要"在既有版本上修订"而非重写。
3. **保存**：有 `sessionId` 时调用 `host('sessions.setStockMemory', { sessionId, memory, revision })`，否则写草稿 `setStockDraft(draftKey, value)`；成功后才关闭，失败则显示错误并保持打开。保存的 `edited` 由"是否手动改写文本"决定，作为独立字段随摘要一起落盘。

**加载/空态/错误态**：`MemoryPanel` 在 `state.loading` 时显示骨架，`state.error` 时显示 `role="alert"`；`MemoryDialog` 的保存/生成失败会在对话框内显示错误并保持打开。

**可访问性**：状态用 `role="status"` 播报；来源行是 `<button>` 且带 `disabled` 与 `focus-ring`；正文区域 `select-text` 允许复制；正文字数受 `MAX_STOCK_MEMORY` 限制。

**本节来源**
- [stock-memory.tsx:54-140](file://src/renderer/src/features/ashare/stock-memory.tsx#L54-L140)
- [stock-memory.tsx:141-413](file://src/renderer/src/features/ashare/stock-memory.tsx#L141-L413)
- [stock-memory.ts（状态仓库）:18-70](file://src/renderer/src/stores/stock-memory.ts#L18-L70)
- [stock-memory.ts（共享解析）:1-23](file://src/shared/stock-memory.ts#L1-L23)

### 提示词模板（StockPromptTemplates）与股票会话同步（StockChatSync）

**提示词模板**提供预置的研究提示词（如盘后复盘、个股研究），点击后把文本插入输入框，并可附带 `[[ashare:id]]` 令牌以把具体股票或板块注入上下文。模板文本本身是静态的，但插入的令牌需要能被解析器 `resolve`，否则渲染时不会变成可点击的提及。

**股票会话同步**在会话内容或归属变化时把会话同步给宿主。`StockChatSync` 订阅 `useSessionsStore`、`useThreadsStore` 与 `useStocksStore`（`metaByPath`、`sessionDates`），只处理非 scratch、非 subagent、本地路径且已有股票档案的会话。它先完成上文的会话日期归属（本地缺失时从宿主补全、本地与宿主不一致时以本地为准回写并去重），再在会话不在运行/等待授权、线程副本已就绪且没有流式 Agent 消息时，以 600ms 防抖构造同步输入，调用 `window.kettu.ashareStocks.syncChat({ projectPath, sessionId, title, tradeDate, phase, agentName, turns })`（IPC 通道 `ashare-stocks:sync-chat`）。`turns` 中的用户消息会先经过 `parseAshareMentionsPrompt` 去掉提及令牌，确保宿主拿到的是纯文本会话记录。它是"界面会话"与"本地档案文件"之间的粘合层。

**本节来源**
- [stock-chat-sync.tsx:49-194](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L49-L194)
- [index.ts:127-128](file://src/preload/index.ts#L127-L128)
- [stock-prompt-templates.tsx](file://src/renderer/src/features/ashare/stock-prompt-templates.tsx)

### 研究视图与历史（StockViews / stock-research / stock-history）

`StockViews` 是档案区块内的视图容器，包裹大盘、板块、已结束三组内容，并在 `renderProject` 之上提供"研究视图 / 历史记录"的切换外壳。`stock-research.ts` 负责研究视图的数据组织（把档案与预案、论点聚合为视图模型），`stock-history.tsx` 负责历史会话与变更的展示。它们共同决定了"侧栏点开一只股票后看到什么"。

**本节来源**
- [stock-archive-section.tsx:296-320](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L296-L320)

### 状态徽标（StockStatusBadge）

状态取值固定为 `holding`（持仓）、`watching`（观察）、`tracking`（跟踪）、`closed`（已结束），顺序由 `STOCK_STATUS_ORDER` 决定（持仓 0、观察 1、跟踪 2、已结束 3）。徽标用 tone 区分语义：持仓在板块标题上以 `danger` 强调显示"持仓"，条数徽标用 `neutral`。徽标本身无交互，仅承载语义，因此没有加载/错误态。

**本节来源**
- [ashare-stocks.ts:17-28](file://src/shared/ashare-stocks.ts#L17-L28)
- [stock-archive-section.tsx:100-125](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L100-L125)

## 完整操作路径：从侧栏到 Agent 广播刷新

下面把用户目标中的完整路径拆成七步，每步标注**界面组件 → store 方法 → IPC 通道**。这是理解整个 A 股渲染层最直观的线索。

```mermaid
sequenceDiagram
    participant U as "用户"
    participant Sidebar as "StockArchiveSection"
    participant SessionBar as "StockSessionBar"
    participant Dialog as "StockPlanDialog"
    participant Store as "useStocksStore"
    participant Preload as "window.kettu.ashareStocks"
    participant Main as "主进程"
    participant Agent as "Agent 宿主"

    U->>Sidebar: 1. 点击侧栏一只股票
    Sidebar->>Store: 读取 metaByPath[path]
    U->>SessionBar: 2. 查看档案与身位
    SessionBar->>Store: 读取 metaByPath / currentRole
    U->>Sidebar: 3. 打开交易预案
    Sidebar->>Store: openPlanDialog(path)
    Store-->>Dialog: planDialogPath 变化后渲染
    U->>Dialog: 4. 修改买点/止损
    Dialog->>Store: savePlan(path, input)
    Store->>Preload: writePlan(path, input)
    Preload->>Main: ashare-stocks:write-plan
    Main-->>Store: 返回 StockTradePlan
    Store->>Store: planByPath 更新 + 版本号自增
    Store-->>SessionBar: 当前档案键变化，状态回到待发送
    U->>Agent: 5. 让 Agent 更新预案
    Agent->>Main: 通过工具写入 plan-latest.json
    Main->>Preload: 广播 ashare-stocks:changed
    Preload->>Store: onChanged 监听器
    Store->>Store: applyExternalChange(event)
    Store->>Preload: readPlanBatch 等
    Store-->>Dialog: 6. 映射刷新，界面重渲染
    Store->>U: 7. toast 摘要 + 撤销按钮
```

**图来源**
- [stocks.ts:266-282](file://src/renderer/src/stores/stocks.ts#L266-L282)
- [stocks.ts:392-420](file://src/renderer/src/stores/stocks.ts#L392-L420)
- [index.ts:107-138](file://src/preload/index.ts#L107-L138)

逐步说明：

| 步骤 | 用户动作 | 涉及组件 | store 方法 | IPC 通道 |
|---|---|---|---|---|
| 1 | 在侧栏点击一只股票 | `StockArchiveSection` → `renderProject` 行 | 无写操作，读取 `metaByPath` | 无 |
| 2 | 查看档案与身位 | `StockSessionBar`、`StockContextPopover`、`StockStatusBadge` | 读取 `metaByPath`、`sessionDates`、`useStockMemory` | 无 |
| 3 | 点击"打开交易预案" | `StockPlanDialog` 挂载 | `openPlanDialog(path)` | 无 |
| 4 | 修改买点/止损并保存 | `StockPlanDialog` | `savePlan(path, input)` | `ashare-stocks:write-plan` |
| 5 | 让 Agent 更新预案 | Agent 宿主工具调用 | 无（由主进程处理） | Agent → 主进程 → 本地文件 |
| 6 | 界面收到广播并刷新 | 所有订阅组件 | `applyExternalChange(event)` → `refreshForProjects` | `ashare-stocks:changed` 事件 + `read-plan-batch` 等 |
| 7 | 看到变更摘要与撤销 | Toast 组件 | `undoPlan(undoId)`（若点击撤销） | `ashare-stocks:undo-plan` |

关键细节：

- 第 4 步与第 6 步走的是**两条不同链路**。用户保存是"请求-响应"式（`invoke` 返回后本地 `set`），Agent 修改是"广播-订阅"式（`onChanged` 触发后批量重读）。两条链路最终都落到 `planByPath` 的更新，因此界面表现一致，但只有第 6 步会弹出带撤销按钮的 toast。
- 第 4 步保存成功后，`planByPath` 立即更新，但**基础档案的"已发送"状态不会立即保持**：`StockContextPopover` 用新的预案重新计算 `stockProfileKeyOf`，与旧 `sentKey` 不再相等，状态变为"待发送"。用户发送下一条普通消息后，宿主重新附加档案并更新 `sentKey`，浮层才显示"已发送"。以 `/` 开头的命令不会触发股票增量更新，因此不会推进该状态。
- 会话日期归属与同步是并行的另一条链路：`StockChatSync` 在本地缺失时从宿主 `stockSessionDate` 补全，在本地与宿主不一致时以本地为准回写宿主；用户通过 `SessionPhaseControl` 改阶段时，`setSessionDate` 立即写本地并推送宿主。

**本节来源**
- [stocks.ts:180-282](file://src/renderer/src/stores/stocks.ts#L180-L282)
- [stocks.ts:392-430](file://src/renderer/src/stores/stocks.ts#L392-L430)
- [stock-context-popover.tsx:44-58](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L44-L58)
- [stock-chat-sync.tsx:68-101](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L68-L101)

## 大盘复盘：MARKET 工作区

### MARKET 的定位

`MARKET` 是 `StockProjectKind` 取值为 `'market'` 的特殊项目，代码固定为 `MARKET`，`symbol` 为 `null`。它与个股的根本区别在于：**大盘工作区描述的是市场整体（指数、情绪、资金），而不是某只股票**。因此共享层强制"`kind === 'market'` 时 `currentRole` 必须不存在"——大盘没有"身位"这个概念，给大盘设置身位会被 `parseCreateStockProjectInput` 拒绝。这条约束就是"复盘与个股档案边界不混用个股状态与身位"在代码层面的落地。`stockProfileFacts` 对 `market` 只生成"标的：A 股大盘每日复盘 + 日期"与预案行，不输出个股状态、板块、概念或身位，也印证了二者上下文的边界。

在侧栏展示上，`StockArchiveSection` 把 `kind === 'market'` 的项目单独提取为 `markets` 列表，**排在最前面、位于所有板块组之前**，不参与板块分桶、不参与热点/普通板块排序、也不受板块折叠影响。个股则按状态分组、按板块分桶。这就是 MARKET 在侧栏的展示差异：它是"置顶的独立条目"，而非某个板块的成员。

**本节来源**
- [stock-archive-section.tsx:240-262](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L240-L262)
- [ashare-stocks.ts:343-400](file://src/shared/ashare-stocks.ts#L343-L400)
- [ashare-stocks.ts:889-940](file://src/shared/ashare-stocks.ts#L889-L940)

### 通过 ensureMarket 创建

MARKET 工作区不需要用户手工新建。`initStocks()` 与 `chooseRoot()` 在拿到根目录后都会调用 `window.kettu.ashareStocks.ensureMarket()`（IPC `ashare-stocks:ensure-market`），返回 MARKET 项目的路径，再与扫描/发现结果一起交给 `registerProjects` 注册进 `useProjectsStore`。`initStocks` 使用 `scanRoot()` 的发现结果，`chooseRoot` 使用选择器返回的 `result.discovered`。因此"根目录已就绪但侧栏没有大盘"通常意味着 `ensureMarket` 失败或根目录不可写。

```mermaid
flowchart TD
    Init["initStocks / chooseRoot"] --> GetRoot["getRoot / chooseRoot"]
    GetRoot --> Ensure["ensureMarket"]
    Ensure --> Scan["scanRoot 或 result.discovered"]
    Scan --> Register["registerProjects 市场 + 发现项"]
    Register --> Refresh["refreshForProjects(localPaths)"]
    Refresh --> Render["侧栏渲染 markets 列表"]
```

**图来源**
- [stocks.ts:160-190](file://src/renderer/src/stores/stocks.ts#L160-L190)
- [stocks.ts:283-295](file://src/renderer/src/stores/stocks.ts#L283-L295)

### 盘后复盘内容如何组织

MARKET 工作区**复用与个股完全相同的三份本地文件结构**，但语义不同：

- **研究论点（`thesis.json`）** 承载复盘的"判断层"：`coreLogic` 写当日主线轮动与情绪判断，`keyDivergence` 写分歧点，`invalidation` 写失效条件，`timeline` 按交易日累积"连板梯队"的演变（每条为交易日 + 摘要，最多 30 条），`details` 存放较长的复盘正文（如次日竞价观察要点）。`updatedBy` 记录是用户还是 Agent 写入。
- **交易预案（`plan-latest.json`）** 承载复盘的"执行层"：`buyTrigger` 可写"满足何种情绪/指数条件才参与"，`stopLossTrigger` 写"何种信号出现则退出"，`positionLimit` 写整体仓位上限，`notes` 写次日竞价的观察清单。注意预案仍要求 `tradeDate` 为**交易日**，休市日无法保存。
- **研究摘要（`stock-memory`）** 可由多个盘后会话生成，来源会话按交易日分组，正好对应"每个交易日一份复盘"。来源的交易日优先使用本地会话日期归属，缺失时按 `createdAt` 推断。

这套组织方式的要点是：**盘后复盘的内容以"交易日"为时间轴组织**，主线轮动与连板梯队通常记录在论点的时间线中，次日竞价条件记录在预案的触发条件与备注中，而个股档案继续只描述个股自身。二者共享同一套文件格式与校验规则，但**不共享状态、不混用身位**：界面上的大盘条目不展示个股身位，共享层禁止其 `currentRole`，`stockProfileFacts` 也不会把个股状态写进大盘上下文。

**本节来源**
- [ashare-stocks.ts:137-215](file://src/shared/ashare-stocks.ts#L137-L215)
- [ashare-stocks.ts:190-290](file://src/shared/ashare-stocks.ts#L190-L290)
- [ashare-stocks.ts:889-940](file://src/shared/ashare-stocks.ts#L889-L940)
- [stock-memory.tsx:120-160](file://src/renderer/src/features/ashare/stock-memory.tsx#L120-L160)

## 提及菜单与 [[ashare:id]] 令牌

### 令牌语法与解析

提及以 `[[ashare:<id>]]` 形式写在输入框中，正则 `ASHARE_TOKEN_RE = /\[\[ashare:([A-Za-z0-9_-]+)\]\]/g` 负责匹配，`id` 只允许字母、数字、下划线与短横。`findAshareMentionTokens(text, resolve)` 扫描文本并用 `resolve(id)` 把 `id` 映射为 `AshareMentionRef`；解析不到时该令牌被丢弃（不渲染成提及，保留原文本），这就是"输入了令牌但没出现提及菜单"的最常见原因——`resolve` 返回 `null`。

引用分为两类：

| 类型 | 字段 | 说明 |
|---|---|---|
| 个股 | `kind: 'stock'`、`id`、`code`、`symbol`、`name` | 指向单只股票，`code` 必须是六位代码，`name` 需满足名称校验 |
| 板块/分组 | `kind: 'sector'`、`id`、`sector`、可选 `group`、可选 `codes` | `group` 可为 `holding/watching/recent/unclassified`；`recent` 需附最多 8 个代码 |

**本节来源**
- [ashare-mentions.ts:12-120](file://src/shared/ashare-mentions.ts#L12-L120)

### 展开为上下文

`expandAshareMentions(refs, archives)` 把引用展开成"要注入上下文的具体档案集合"：

1. 先按代码去重并排序，只保留 `kind === 'stock'` 的档案。
2. 引用本身去重后最多保留 `ASHARE_MENTION_LIMIT`（12）个。
3. **优先为具名个股预占名额**，再让板块消耗剩余名额，总展开股票数上限为 `ASHARE_TOTAL_EXPANDED_STOCK_LIMIT`（20），单板块最多展示 `ASHARE_SECTOR_STOCK_LIMIT`（12）。
4. 超出上限时标记 `truncated`，档案已不存在时标记 `missing`。

被截断或缺失的条目仍会显示在提及菜单中，但以不同样式区分，避免用户误以为"选了多少就注入了多少"。`matchesAshareScope` 决定板块/分组如何匹配档案：`holding`/`watching` 按状态、`recent` 按代码列表、`unclassified` 要求既无板块也无声位主题也无概念、其余按 `matchesAshareSector` 匹配板块名或身位主题或概念。

**本节来源**
- [ashare-mentions.ts:139-230](file://src/shared/ashare-mentions.ts#L139-L230)

### 点击跳转与上下文注入

在输入框中，被解析出的令牌渲染为可点击的提及芯片：点击后可跳转到对应档案（打开预案/论点或定位侧栏条目），并确保该档案被纳入本次会话的上下文。由于 `referencedAshareMentions` 会对文本中出现且可解析的令牌去重后返回引用列表，发送消息时这些引用会被展开并注入。渲染层自身的 `features/ashare/ashare-mentions.ts` 负责把共享解析结果转成 React 片段，样式由 `ashare.css` 提供。`StockChatSync` 同步用户消息时会用 `parseAshareMentionsPrompt` 去掉令牌，使宿主看到的是纯文本。

**本节来源**
- [ashare-mentions.ts:122-138](file://src/shared/ashare-mentions.ts#L122-L138)
- [stock-chat-sync.tsx:13-36](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L13-L36)
- [stock-prompt-templates.tsx](file://src/renderer/src/features/ashare/stock-prompt-templates.tsx)

## 免责声明与其界面位置

所有研究输出**仅供研究参考，不构成投资建议**。系统**不连接券商、不下单、不提供行情远端服务**，档案、预案、论点、摘要均为本地文件。免责提示在以下界面位置出现，且口径必须保持一致：

| 界面位置 | 组件 | 出现时机 |
|---|---|---|
| 档案详情 | `StockContextPopover` / 研究视图 | 展示档案与预案摘要时；浮层底部预览文案同时说明发送状态、记忆隔离与不可彻底清除 |
| 交易预案对话框 | `StockPlanDialog` | 打开编辑预案时 |
| 研究摘要面板 | `MemoryPanel`（正文下方 `sendHint`）与 `MemoryDialog` | 展示或编辑摘要时；明确的 `stockMemory.sendHint` 文案 |
| 大盘复盘视图 | MARKET 项目的论点/预案视图 | 查看复盘内容时 |

当前的研究摘要与上下文预览文案明确写出：

- 变化随下一条普通消息生效，以 `/` 开头的命令不会触发股票增量更新。
- 股票会话默认隔离通用项目记忆。
- 已发给模型的内容及写入外部 Agent 原生记忆的内容无法彻底清除。

需要强调：这些提示不是装饰，而是产品对"研究工具"定位的声明。界面不会给出买卖建议、不会显示实时行情、不会代下任何委托。任何看起来像"操作建议"的内容都来自用户自己或 Agent 写入的本地研究文本。

**本节来源**
- [stock-memory.tsx:96-114](file://src/renderer/src/features/ashare/stock-memory.tsx#L96-L114)
- [stock-context-popover.tsx:238-248](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L238-L248)
- [zh-CN/session.json:60-86](file://src/shared/locales/zh-CN/session.json#L60-L86)
- [en/session.json:60-86](file://src/shared/locales/en/session.json#L60-L86)

## 排障指南

下表按"现象 → 可能原因 → 排查方法"组织，所有原因都能在前述代码中找到对应机制。

| 现象 | 可能原因 | 排查方法 |
|---|---|---|
| 档案列表不刷新 | `onChanged` 未订阅；或写入后没有触发 `applyExternalChange` | 检查 `window.kettu.ashareStocks.onChanged` 是否被注册；确认 `applyExternalChange` 未被异常中断；点击重试或重新扫描 |
| 切换工作区根目录后旧档案仍在 | `chooseRoot` 只注册 `result.discovered`，不删除 `useProjectsStore` 中已有的本地项目；`refreshForProjects(localPaths())` 会继续读取这些路径 | 确认旧项目是否仍应在项目集合中；不要假设切换根目录会逐项清空映射 |
| 档案列表整体为空 | `hostOfPath(path) !== null` 导致被过滤，或 `metaByPath` 无对应键 | 确认项目是本地路径；确认 `scanRoot` 能发现 `.kettu-stock.json`；点击"重试"触发 `initStocks` |
| 对话框字段丢失 | 关闭即清空（`closeStockDialog` 同时清 `editingPath`）；或校验失败后误关闭 | 校验失败时对话框本应保持打开，检查错误是否被上抛；确认未在失败路径调用了关闭 |
| 预案保存被拒 | 所选 `tradeDate` 为休市日；或文本超长（400/400/80/80/80/400/1500）；或买点与止损同时为空 | 改用交易日；缩短字段；至少填一个触发条件 |
| 论点保存被拒 | `coreLogic` 为空或超过 500 字；时间线条目超过 30；条目摘要超过 200 或日期非法 | 检查必填项与时间线 |
| 复盘工作区无法创建 | 根目录不可写，或 MARKET 已存在但未被注册 | 检查根目录权限；确认 `ensureMarket` 返回值被 `registerProjects` 接收 |
| 提及菜单不出现 | 令牌语法错误（非 `[[ashare:...]]`）；`id` 含非法字符；`resolve` 找不到对应引用（供应商/档案未加载） | 检查令牌格式与 `id` 字符集；确认档案已在 `metaByPath` 中 |
| 板块置顶失败 | 持久化调用抛错（超出上限 50 / 100，或名称非法） | 查看 toast 中的错误详情；确认板块名经 `normalizeSectorName` 可通过 |
| 摘要来源显示"缺失" | 来源会话已被删除或归档 | 重新生成摘要并选择现存会话 |
| 基础档案一直显示"待发送" | 当前档案键与 `sentKey` 不一致：预案/论点/档案被修改，或 `now` 进入新的交易日/阶段；也可能尚无普通消息发送 | 发送一条普通消息让宿主重新附加档案；确认不是以 `/` 开头的命令；检查 `sentKey` 是否为旧键 |
| 基础档案显示"发送失败" | 宿主读取档案失败（`readFailed`）或 `failedKey` 与当前键相等 | 修复 `.kettu-stock.json` 后发送普通消息；读取失败时宿主会清除旧 `sentKey` |
| 对话记忆显示"未选择" | 宿主的 `stockMemory` 不存在，且本地也没有草稿 | 在"管理来源"中选择会话并生成或手动填写摘要；草稿存在时应显示"待发送"而不是"未选择" |
| 发送状态与"已手动编辑"混淆 | `edited` 是独立字段，不会改变 `pending/sent/failed/empty` | 检查摘要标题行的"已手动编辑"徽标；发送状态只看 `useStockMemory().status` 或浮层两列状态 |
| 会话日期在宿主缺失 | 旧会话没有 `stockSessionDate`；或自动推断只写本地 | `StockChatSync` 会从宿主补全或在本地缺失时推断；自动推断经 `hydrateSessionDate`，不会立即写回宿主 |
| 本地与宿主会话日期不一致 | 本地 `sessionDates` 与宿主 `stockSessionDate` 解析结果不同 | 以本地为准通过 `sessions.setStockSessionDate` 回写；检查 `syncedSessionDates` 是否因失败被清理后重试 |
| 用户改阶段后宿主没变化 | `setSessionDate` 的宿主推送是 fire-and-forget，失败被吞掉 | 检查宿主调用是否报错；重新选择阶段会再次推送；本地显示仍以 `sessionDates` 为准 |

**本节来源**
- [stocks.ts:392-430](file://src/renderer/src/stores/stocks.ts#L392-L430)
- [stocks.ts:296-332](file://src/renderer/src/stores/stocks.ts#L296-L332)
- [stock-context-popover.tsx:44-58](file://src/renderer/src/features/ashare/stock-context-popover.tsx#L44-L58)
- [stock-chat-sync.tsx:68-101](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L68-L101)
- [ashare-stocks.ts:137-215](file://src/shared/ashare-stocks.ts#L137-L215)
- [ashare-mentions.ts:54-120](file://src/shared/ashare-mentions.ts#L54-L120)
- [stock-memory.tsx:54-140](file://src/renderer/src/features/ashare/stock-memory.tsx#L54-L140)

## 性能建议

A 股列表在长期使用后可能累积数百个档案，每个档案又带预案与论点，因此性能优化集中在"减少读取量"与"减少重渲染"两点。

1. **窄选择器订阅**：`StockArchiveSection` 已按字段订阅（`metaByPath`、`loaded`、`error`、`closedExpanded`、`pinnedSectors`、`customSectors`），`SectorRow` 只订阅自己键的 `collapsedSectors[key]`。新增组件时应沿用这一模式，避免订阅整个 store 造成任何字段变化都触发重渲染。
2. **批量读取分块**：`refreshForProjects` 以 500 为块并行读取，避免一次性传递上千路径导致 IPC 负载过大；如需调整，应保持"分块 + 版本号丢弃过期结果"的结构。
3. **大列表虚拟化**：当前侧栏按板块分组渲染，单板块内条目很多时可考虑仅虚拟化折叠展开后的条目区，而非整个区块，以保留分组标题的稳定布局。
4. **避免整树重渲染**：`metaByPath`、`planByPath`、`thesisByPath` 在刷新时会整体替换为新对象。若组件在渲染期做昂贵派生（如全量排序、全文摘要格式化），应使用 memo 缓存或以路径为键派生，避免每次广播都重算整棵树。发送状态计算是轻量的局部推导，不应额外发起 IPC。
5. **摘要正文的渲染成本**：`MemoryPanel` 正文允许 `white-space: pre-wrap` 且最长 16000 字符，属于纯文本渲染，成本可控；来源会话列表使用 `useSameList` 做列表相等性比较，可减少无关会话变化引发的重渲染。
6. **会话同步的去抖与去重**：`StockChatSync` 对每个会话使用 600ms 定时器、签名比较与串行写入，避免线程每次更新都调用 `syncChat`；会话日期回写还有 `syncedSessionDates` 去重。调整同步逻辑时应保留这两层保护。
7. **置顶/板块操作的串行化**：`queuePinUpdate` 已避免并发写冲突；不要在外部绕过队列直接调用 `setSectorPinned`。

**本节来源**
- [stock-archive-section.tsx:225-321](file://src/renderer/src/features/sidebar/stock-archive-section.tsx#L225-L321)
- [stocks.ts:191-216](file://src/renderer/src/stores/stocks.ts#L191-L216)
- [stock-memory.tsx:54-140](file://src/renderer/src/features/ashare/stock-memory.tsx#L54-L140)
- [stock-chat-sync.tsx:49-194](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx#L49-L194)

## 结论

A 股渲染层是一个"本地文件驱动、广播订阅同步、窄选择器渲染"的界面系统。它把复杂度留在了共享层（`ashare-stocks.ts` 的类型与校验、`ashare-mentions.ts` 的令牌解析、`stock-memory.ts` 的摘要结构），让组件本身只负责两件事：把 `useStocksStore` 的映射渲染成可分组、可折叠、可访问的侧栏与对话框；把用户操作翻译成 `window.kettu.ashareStocks` 的调用。同步的可靠性来自两条互补链路——用户操作用请求-响应，Agent 改动用广播-订阅，两者最终都归一到同一组映射，并借助版本号与撤销机制保证一致性。

发送状态是界面可解释性的另一层：基础档案通过 `stockProfileKeyOf` 与 `sentKey` 比较，对话记忆通过宿主的 `stockMemory.status` 推导；`edited` 独立为"已手动编辑"徽标，`empty` 独立为"未选择"，状态更细但不会混淆。会话日期则采用"本地优先"：`resolveStockSessionAttribution` 优先使用合法保存值，缺失时按 `createdAt` 推导交易日与北京时间阶段；`StockChatSync` 用宿主元信息补全本地、用本地值回写不一致的宿主并去重，而 `hydrateSessionDate` / `ensureSessionDate` 保证自动推断只写本地。界面明确提示变化随下一条普通消息生效，股票会话默认隔离通用项目记忆，已发送内容无法彻底清除。

大盘复盘不是独立模块，而是复用同一套档案/预案/论点/摘要结构、以 `MARKET` 项目为载体的特殊工作区：它在侧栏置顶展示，通过 `ensureMarket` 自动创建，在数据层面被禁止携带个股身位，`stockProfileFacts` 也不会把个股状态写进大盘上下文，从而在"市场判断"与"个股研究"之间划出清晰边界。

最后再重申一次产品定位：界面中的全部研究输出仅供研究参考，不构成投资建议；系统不连接券商、不下单、不提供行情远端服务，所有档案、预案、论点与摘要都是本地的、可被用户与 Agent 共同编辑的文件。