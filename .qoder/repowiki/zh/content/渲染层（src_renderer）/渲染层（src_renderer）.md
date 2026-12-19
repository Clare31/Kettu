# 渲染层（src/renderer）

<cite>
**本文引用的文件**
- [main.tsx](file://src/renderer/src/main.tsx)
- [render.tsx](file://src/renderer/src/app/render.tsx)
- [root.tsx](file://src/renderer/src/app/root.tsx)
- [bootstrap.ts](file://src/renderer/src/app/bootstrap.ts)
- [app.tsx](file://src/renderer/src/app/app.tsx)
- [commands.ts](file://src/renderer/src/app/commands.ts)
- [events.ts](file://src/renderer/src/app/events.ts)
- [shortcuts.ts](file://src/renderer/src/app/shortcuts.ts)
- [restore.ts](file://src/renderer/src/app/restore.ts)
- [main-area.tsx](file://src/renderer/src/features/shell/main-area.tsx)
- [view.ts](file://src/renderer/src/stores/view.ts)
- [frame-batch.ts](file://src/renderer/src/stores/frame-batch.ts)
- [themes.ts](file://src/renderer/src/stores/themes.ts)
- [sessions.ts](file://src/renderer/src/stores/sessions.ts)
- [projects.ts](file://src/renderer/src/stores/projects.ts)
- [settings.ts](file://src/renderer/src/stores/settings.ts)
- [overlays.ts](file://src/renderer/src/stores/overlays.ts)
- [stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [layout.ts](file://src/renderer/src/features/split/layout.ts)
- [app-shell.tsx](file://src/renderer/src/components/affect/app-shell.tsx)
- [error-boundary.tsx](file://src/renderer/src/components/ui/error-boundary.tsx)
- [host.ts](file://src/renderer/src/lib/host.ts)
- [platform.ts](file://src/renderer/src/lib/platform.ts)
- [storage.ts](file://src/renderer/src/lib/storage.ts)
- [tokens.css](file://src/renderer/src/styles/tokens.css)
- [globals.css](file://src/renderer/src/styles/globals.css)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [mount.tsx](file://src/renderer/src/viewers/common/mount.tsx)
- [main.tsx（document 查看器）](file://src/renderer/src/viewers/document/main.tsx)
- [stock-session-bar.tsx](file://src/renderer/src/features/ashare/stock-session-bar.tsx)
- [ashare-mentions.ts](file://src/renderer/src/features/ashare/ashare-mentions.ts)
- [stock-chat-sync.tsx](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言

渲染层是 Kettu 的界面运行时，全部由 React 与 TypeScript 编写，运行在 Electron 的渲染进程（Web 客户端复用同一套代码）。它的职责可以概括为四件事：

- **把窗口画出来**：应用外壳（标题带、侧栏、主区域、浮层）由一套自绘的 AppShell 组件承载，窗口外观完全由 CSS 变量和 Tailwind 工具类控制。
- **把状态管起来**：业务状态分散在 `stores/` 下约 80 余个按领域拆分的 Zustand Store 中，组件通过窄选择器只订阅自己关心的字段。
- **把事件接进来**：Host（agent-host）通过 IPC 推送会话、补丁、任务、Bot、例程、Marketplace、A 股档案等事件，`app/bootstrap.ts` 是唯一的总入口。
- **把页面切出来**：没有使用路由库。主区域显示什么，完全由 `stores/view.ts` 中的 `main` 字段决定，`features/shell/main-area.tsx` 用一个分支表在「分屏会话 / 概览 / 产出品 / Marketplace / 任务 / 例程」等 Surface 之间切换。

渲染层不直接访问文件系统或网络凭据，所有能力都通过 preload 暴露的 `window.kettu` 桥接。A 股相关的股票档案、交易预案、研究论点、研究摘要均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务；相关研究输出不构成投资建议。

## 项目结构

渲染层源码位于 `src/renderer/src`，按「应用外壳 → 功能切片 → 状态 → 通用组件 → 通用能力 → 样式」分层；此外还有三份 HTML 入口与一个独立的 Artifacts 查看器构建。

```mermaid
graph TB
    subgraph "HTML 入口"
        IndexHtml["index.html 主窗口"]
        OverlayHtml["overlay.html 全屏遮罩"]
        TrayHtml["tray.html 托盘窗口"]
    end

    subgraph "应用外壳 app/"
        MainEntry["main.tsx 挂载入口"]
        Render["render.tsx createRoot"]
        RootCmp["root.tsx MotionConfig 与错误边界"]
        Bootstrap["bootstrap.ts 启动序列与 Host 事件"]
        AppCmp["app.tsx 顶层装配"]
        Commands["commands.ts 菜单命令"]
        Shortcuts["shortcuts.ts 键盘快捷键"]
        Events["events.ts 应用内事件总线"]
        Restore["restore.ts 启动目标选择"]
    end

    subgraph "功能切片 features/"
        Shell["shell 主区域与外壳"]
        Session["session 会话与输入框"]
        Sidebar["sidebar 侧栏"]
        Settings["settings 设置"]
        Artifacts["artifacts 产出品"]
        Ashare["ashare A 股研究"]
        Others["marketplace / bots / routines / workflows / usage / overview / board / tasks / swarm / split / side-chat"]
    end

    subgraph "状态与能力"
        Stores["stores 约 80 余个 Zustand Store"]
        ComponentsUi["components/ui 基础组件"]
        ComponentsAffect["components/affect 产品组件"]
        Lib["lib 通用能力"]
        Hooks["hooks 通用 Hook"]
        Styles["styles Tailwind 4 与 tokens.css"]
    end

    subgraph "独立构建"
        Viewers["viewers document / sheet / slides"]
    end

    IndexHtml --> MainEntry
    MainEntry --> Bootstrap
    MainEntry --> Render
    Render --> RootCmp
    RootCmp --> AppCmp
    Bootstrap --> Stores
    AppCmp --> Shell
    Shell --> Others
    Session --> Stores
    Sidebar --> Stores
    Ashare --> Stores
    AppCmp --> ComponentsUi
    AppCmp --> ComponentsAffect
    MainEntry --> Styles
    Viewers --> Styles
```

**图表来源**
- [main.tsx:1-9](file://src/renderer/src/main.tsx#L1-L9)
- [bootstrap.ts:1-120](file://src/renderer/src/app/bootstrap.ts#L1-L120)
- [app.tsx:1-130](file://src/renderer/src/app/app.tsx#L1-L130)
- [main-area.tsx:1-90](file://src/renderer/src/features/shell/main-area.tsx#L1-L90)
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)

**章节来源**
- [main.tsx:1-9](file://src/renderer/src/main.tsx#L1-L9)
- [app.tsx:1-130](file://src/renderer/src/app/app.tsx#L1-L130)
- [main-area.tsx:1-90](file://src/renderer/src/features/shell/main-area.tsx#L1-L90)
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)

### 功能切片职责一览

| 目录 | 主要职责 | 典型实现 |
| --- | --- | --- |
| `features/shell` | 主区域分支、标题带、窗口窄屏与抽屉、侧面板布局 | 主区域按 `main.kind` 切换页面；`PageSheet` 统一页面容器 |
| `features/session` | 会话线程、输入框、Markdown 渲染、媒体、草稿与附件 | 与 `threads`、`sessions`、`frame-batch` 配合消费流式补丁 |
| `features/sidebar` | 侧栏列表、分组、搜索、宿主切换、股票侧栏 | 列表与提示卡作为「制造一次」的常量元素传给 AppShell |
| `features/settings` | 设置页与安装窗口 | 首次打开后懒加载并常驻，关闭用自身退场动画 |
| `features/artifacts` | 产出品列表、查看器、版本历史、保存回写 | 与 `stores/artifacts*` 协作，长列表使用虚拟化辅助 |
| `features/ashare` | 股票会话条、上下文浮层、股票标记、交易预案与研究论点对话框 | 依赖 `stores/stocks` 与共享 A 股模型 |
| `features/marketplace` | 插件、技能、MCP、工作流的发现与安装 | 由 `stores/marketplace` 驱动 |
| `features/bots` | Bot 工作台、新建/编辑、聊天切换 | `bot-workbench`、`new-bot-page`、`open-bot-chat` |
| `features/routines` | 例程列表、例程详情、示例与复制草稿 | 页面由 `main.kind === 'routine'` 决定 |
| `features/workflows` | 可视化 / YAML / AI 改写的工作流编辑器 | 对应 `main.kind === 'workflow-editor'` |
| `features/usage` | 用量展示 | 与 `stores/usage` 配合 |
| `features/overview` | 概览页与收件箱请求、决策浮层 | 对应 `main.kind === 'overview'` |
| `features/board` | 看板视图与列宽 | 与 `stores/board`、`board-width` 配合 |
| `features/tasks` | 任务页（流程图 / 时间线） | 任务页可带一个独立侧面板显示交接文档 |
| `features/swarm` | 多智能体协同视图 | 需要解析协调者会话 |
| `features/split` | 分屏布局模型、会话拖拽、新建会话项目归属 | `layout.ts` 提供 panes、focus、resize、prune |
| `features/side-chat` | 侧边聊天聚焦切换 | 与视图 Store 协作 |
| `features/files` | 文件预览、拖拽浮层、悬停缓存 | 与会话媒体授权协作 |
| `features/browser` | 内置浏览器相关对话框与状态 | 桌面端专属部分在 `app.tsx` 中条件渲染 |
| `features/plugin-views` | 插件视图渲染 | 与 `stores/plugin-*` 配合 |
| `features/updates` | 退出确认、命令确认 | 由命令与外壳事件触发 |
| `features/tray` | 托盘窗口界面 | `tray.html` 入口 |
| `features/search` | 全局搜索对话框 | 由 `showSearch` 打开 |
| `features/requests` | 请求类面板 | 侧面板的一种 |
| `features/control-overlay` | 全屏遮罩层上的指针与按住气泡 | `overlay.html` 入口 |
| `features/agents` | 智能体相关界面片段 | 与 `components/agents` 的品牌标记配合 |
| `features/prompt-cache` | 提示词缓存相关展示 | 单文件切片 |

## 核心组件

### 挂载入口与首次渲染

`main.tsx` 只有一条主线：导入全局样式，等待 `bootstrap()` 完成，再把 React 树挂到 `#root`。之所以先等待再渲染，是为了让第一帧就带上用户的语言、字号与配色，避免「先渲染再切主题」的一帧闪烁。

`render.tsx` 用 `createRoot` 挂载 `<Root />` 并开启 `StrictMode`；`root.tsx` 在最外层包两件事：

- `MotionConfig`：当用户选择「减少动效」或系统开启该偏好时，把所有 Motion 动画降级；
- `ErrorBoundary`：以 `root` 为标记，崩溃时提供带重新加载的兜底界面。

**章节来源**
- [main.tsx:1-9](file://src/renderer/src/main.tsx#L1-L9)
- [render.tsx:1-12](file://src/renderer/src/app/render.tsx#L1-L12)
- [root.tsx:1-16](file://src/renderer/src/app/root.tsx#L1-L16)
- [error-boundary.tsx](file://src/renderer/src/components/ui/error-boundary.tsx)
- [settings.ts](file://src/renderer/src/stores/settings.ts)

### 启动序列（bootstrap.ts）

`bootstrap()` 是一个长函数，但步骤非常清晰，可以按「先接事件、再读状态、最后收尾」理解：

1. **标记运行环境**：把 `platform` 与 `window.kettu.client` 写到 `<html>` 的 `data-platform`、`data-client` 上，Windows 滚动条等平台样式据此生效。
2. **订阅 A 股文件变化**：通过 `window.kettu.ashareStocks.onChanged` 把外部文件变化送入 `useStocksStore.applyExternalChange`；同时注册 HMR 清理函数，热更新时先退订，避免重复监听。
3. **订阅 Host 事件**：`agents.onEvent` 统一交给 `onHostEvent` 分发；`agents.onConnection` 把连接状态写入 `connection` Store。连接处于 `resuming` 时不做任何重读，因为 Host 会保留会话。
4. **重连后的补偿**：真正重新连上时，依次清空浏览器标签缓存、清理空会话、重新加载 Host 状态、刷新产出品与插件、刷新建议与收件箱、通知 Host 已重启、重新监听线程，并重新上报前台会话。
5. **跟随前台会话**：订阅视图 Store，调用 `showFront()` 告诉 Host「哪些会话正在前台、窗口是否聚焦」，从而决定别处完成的工作是否标记为未读。Bot 的 Store 变更也会触发同样的上报。
6. **跟随项目列表**：项目列表晚到时触发 `finishLaunch()`；桌面端在项目变化后以 100ms 防抖刷新股票档案；股票根目录就绪后初始化股票 Store。
7. **并行初始化设置与主题**：`initSettings()` 与 `initThemes()` 同时发起，二者决定首帧的语言、字号与颜色；插件主题被卸载时通过 `followUninstalledPluginThemes()` 退出。
8. **桌面端专属能力**：全屏状态、窗口焦点、调试模式、内置浏览器、窗口标题；Web 客户端完全跳过。
9. **恢复草稿与附件**：在任何输入框出现之前恢复附件，避免输入框先渲染再补附件。
10. **读会话状态**：项目、会话、例程、Bot、任务、智能体选项六路并发，使用 `allSettled` 容忍单项失败；智能体列表单独读取并只告警不阻断。
11. **决定启动落点**：`Promise.allSettled([settingsReady, sessionState]).then(finishLaunch)`；
12. **页面可见性**：把遮挡/隐藏状态同步到 DOM 与主进程，驱动按窗口独立的流式补丁节流。
13. **返回**：等设置与主题都落定（成功或失败）后返回，`main.tsx` 随即渲染。

**章节来源**
- [bootstrap.ts:330-606](file://src/renderer/src/app/bootstrap.ts#L330-L606)
- [stocks.ts:1-160](file://src/renderer/src/stores/stocks.ts#L1-L160)
- [projects.ts](file://src/renderer/src/stores/projects.ts)
- [themes.ts](file://src/renderer/src/stores/themes.ts)
- [platform.ts](file://src/renderer/src/lib/platform.ts)
- [host.ts](file://src/renderer/src/lib/host.ts)

```mermaid
sequenceDiagram
    participant Entry as "main.tsx"
    participant Boot as "bootstrap()"
    participant Host as "agent-host 桥"
    participant Settings as "settings Store"
    participant Themes as "themes Store"
    participant Sessions as "sessions / projects"
    participant Launch as "finishLaunch()"
    participant Render as "renderApp()"

    Entry->>Boot: "等待启动"
    Boot->>Host: "agents.onEvent / onConnection"
    Boot->>Host: "ashareStocks.onChanged"
    Boot->>Boot: "标记 data-platform / data-client"
    par 并行读取
        Boot->>Settings: "initSettings()"
        Boot->>Themes: "initThemes()"
    end
    Boot->>Host: "onFullScreen / onWindowFocus / initBrowser"
    Boot->>Host: "读项目、会话、例程、Bot、任务、智能体选项"
    Boot->>Launch: "设置与会话状态落定后决定落点"
    Launch->>Launch: "launchTarget：恢复分屏 / 恢复单会话 / 新建会话"
    Boot-->>Entry: "设置与主题都落定"
    Entry->>Render: "createRoot(#root).render"
    Note over Boot,Render: "render 只看设置与主题；finishLaunch 可稍后完成，不阻塞首帧"
```

**图表来源**
- [main.tsx:1-9](file://src/renderer/src/main.tsx#L1-L9)
- [bootstrap.ts:330-606](file://src/renderer/src/app/bootstrap.ts#L330-L606)
- [restore.ts:1-78](file://src/renderer/src/app/restore.ts#L1-L78)

#### Host 事件分发

`onHostEvent(event, hostId)` 是渲染层与 Host 之间的「总调度台」。它按事件类型把消息送到对应 Store 的 action；`hostId` 为 `null` 表示本机 Host，非空表示另一台已连接电脑的 Host。

| 事件 | 处理结果 |
| --- | --- |
| `session.patches` | 交给线程 Store 的 `receiveBatch`，批量吸收流式补丁 |
| `session.summary` | 预备会话交给「新建会话」；否则交给收件箱观察并进入 `frame-batch` 合并后写入会话 Store |
| `session.removed` | 取消待处理摘要、清理收件箱/查看器/浏览器标签/媒体授权/文件预览缓存，再删除会话 |
| `session.returned` / `session.viewers` / `browser.tabs` | 取回消息、同步查看器、同步浏览器标签 |
| `projects.changed` | 写入项目 Store，含「无项目」分组 |
| `agent.status` / `agent.removed` / `agent.options` / `agents.signInLink` | 本机直接写智能体 Store；他机写入对应主机的分区 |
| `routine.changed` / `routine.removed` / `routine.run` | 例程 Store 的接收、移除、运行记录 |
| `bot.changed` / `bot.removed` / `bot.request` / `bot.memoryProposals` / `bot.channelsChanged` / `bot.targetsChanged` | Bot Store 的各类增量更新 |
| `task.changed` / `task.removed` | 任务 Store |
| `workflows.changed` / `workflows.suggestion` | 工作流 Store 与建议 Store，并同步收件箱 |
| `idleRelease.changed` | 空闲释放状态 |
| `artifacts.*` / `artifacts.syncStopped` | 产出品事件与保存回写停止 |
| `memory.changed` / `plugins.changed` | 记忆变更、插件刷新（命令、角色、面板、引用） |
| `settings.open` | 直接把设置页定位到某个分区与某一行 |
| `environment.changed` | 环境信息 |
| `market.*` | Marketplace 的发现、技能终端、MCP 检查与工具、密钥、连接 |
| `providers.changed` | 模型提供方 |

**章节来源**
- [bootstrap.ts:112-330](file://src/renderer/src/app/bootstrap.ts#L112-L330)

#### 启动落点选择（restore.ts）

`launchTarget()` 在「主区域仍是启动页」的前提下决定三选一：

- 设置关闭了「恢复上次会话」→ 新建会话；
- 保存过分屏布局 → 剪掉已消失的会话，保留仍存在的；若一个会话都不剩则回退；
- 否则回退到上次显示的单个会话，再否则新建会话。

`finishLaunch()` 还会处理一种边界：启动过程中用户已经打开了产出品查看器，此时查看器的返回目标仍是启动页；恢复出的会话会放在查看器之下，避免「回到一个再也离不开的启动页」。

**章节来源**
- [restore.ts:1-78](file://src/renderer/src/app/restore.ts#L1-L78)
- [bootstrap.ts:372-420](file://src/renderer/src/app/bootstrap.ts#L372-L420)
- [layout.ts](file://src/renderer/src/features/split/layout.ts)

### 顶层结构（app.tsx）

`App` 先注册五类全局 Hook，然后铺开整棵浮层树：

- `useKeyboardShortcuts()`：键盘快捷键；
- `useAppCommands()`：来自主进程菜单与通知点击的命令；
- `useAttentionNotices()`：需要提醒的会话与任务；
- `useActionLog()`：记录导航行为，供日志与诊断；
- `useMobileHistory()`：移动端历史返回。

结构上分为「工作台」和「浮层」两层：

| 层 | 内容 | 关键行为 |
| --- | --- | --- |
| 工作台 | `HostBanner` + `AppShell`（标题带、侧栏、主区域） | 设置打开时工作台 `inert`，用 `isolate` 隔离自身层级，避免角标控件盖住全窗口浮层 |
| 设置页 | 懒加载的 `SettingsPage` | 第一次打开后保持挂载，关闭用自身退场动画 |
| 全局浮层 | `LaunchCover`、`QuitConfirm`、`CommandConfirmDialog`、`InstallWindow`、`DebugRestartDialog`、`ArtifactDialogs`、`ArtifactConsentDialog`、`MediaViewer`、`ShortcutsDialog`、`SearchDialog`、`ArchiveConfirmDialog`、`SignInsDialog`、`LinkConfirmHost`、`FileDragOverlay`、`Toaster`、`QuitHint` | 桌面端专属项如调试重启、登录对话框按 `isWeb` 条件渲染 |

`Workbench` 负责窗口框架：

- `AppShell` 来自 `components/affect/app-shell`，以 `chrome="mac"`、无顶部 header、无侧栏卡片的方式承载 Kettu 自己的外观；
- 侧栏列表、提示卡、头部动作、角标控件都在模块级只创建一次，避免框架自身重渲染时连带重渲染这些跟随 Store 的子树；
- 侧栏宽度从本地存储读取并做上下限裁剪，拖动时写入工具栏 Store，停止 300ms 后再落盘；
- 抽屉打开时，若切换到其他页面、打开设置或打开搜索，会自动收起抽屉；
- 窄窗口下侧栏变成覆盖式抽屉，桌面端还会冻结抽屉下方的原生浏览器视图；
- `MainFrame` 在侧栏折叠/展开时做一次「内容宽度先行、列宽随后」的滑行动画，动画结束由 `transitionend` 或 700ms 兜底清理，减少动效偏好下直接跳过。

**章节来源**
- [app.tsx:1-130](file://src/renderer/src/app/app.tsx#L1-L130)
- [app.tsx:130-230](file://src/renderer/src/app/app.tsx#L130-L230)
- [app.tsx:230-309](file://src/renderer/src/app/app.tsx#L230-L309)
- [app-shell.tsx](file://src/renderer/src/components/affect/app-shell.tsx)
- [overlays.ts](file://src/renderer/src/stores/overlays.ts)
- [storage.ts](file://src/renderer/src/lib/storage.ts)

### 主区域与 Surface 切换

渲染层没有路由表，也没有 URL 驱动的页面。主区域显示什么，完全由 `useViewStore().main` 的判别联合决定；`MainArea` 是唯一的分发点：

- 页面用一个 `switch` 式分支表渲染：`overview`、`routines`、`routine`、`bot`、`bot-edit`、`artifacts`、`artifact`、`marketplace`、`workflow-editor`、`task`、`launch`；
- 其他情况进入「会话 / 新建会话」路径，由 `SplitView` 渲染分屏，并由 `SidePanelArea` 决定是否带侧面板；
- 每个分支都包一层 `Suspense`，页面本身通过 `lazy(() => import(...))` 按需加载；
- `ErrorBoundary` 的 `resetKey` 由页面标识拼出（如 `artifact:id`、`marketplace:host:tab:item`），页面切换时自动重置错误状态，恢复动作是打开新建会话；
- `PageSheet` 只是把页面放进统一的纸张容器，保持圆角与裁切一致；
- 当主区域显示的是 Bot 的未归档主对话时，会自动切换到对应 Bot 页面，保证「从任何入口打开都落到同一个对话」。

```mermaid
flowchart TD
    Start(["读取 useViewStore().main"]) --> Kind{"main.kind"}
    Kind -->|"launch"| Launch["启动页 LaunchState"]
    Kind -->|"overview"| Overview["概览页"]
    Kind -->|"routines / routine"| Routines["例程列表或详情"]
    Kind -->|"bot / bot-edit"| Bot["Bot 工作台或新建 Bot"]
    Kind -->|"artifacts"| Artifacts["产出品列表"]
    Kind -->|"artifact"| Viewer["产出品查看器"]
    Kind -->|"marketplace"| Market["Marketplace"]
    Kind -->|"workflow-editor"| Workflow["工作流编辑器"]
    Kind -->|"task"| Task{"任务是否有工作目录"}
    Task -->|"有"| TaskPanel["任务页 + 独立侧面板"]
    Task -->|"无"| TaskPage["任务页"]
    Kind -->|"session / new"| Resolve["解析当前侧面板与项目路径"]
    Resolve --> HasPath{"有可用项目路径"}
    HasPath -->|"是"| SplitSide["SplitView + SidePanelArea"]
    HasPath -->|"否"| SplitOnly["SplitView"]
    Launch --> Sheet["PageSheet 统一纸张容器"]
    Overview --> Sheet
    Routines --> Sheet
    Artifacts --> Sheet
    Viewer --> Sheet
    Market --> Sheet
    Workflow --> Sheet
    TaskPage --> Sheet
    SplitOnly --> Done(["渲染完成"])
    SplitSide --> Done
    Sheet --> Done
    TaskPanel --> Done
    Bot --> Done
```

**图表来源**
- [main-area.tsx:1-303](file://src/renderer/src/features/shell/main-area.tsx#L1-L303)
- [view.ts:40-200](file://src/renderer/src/stores/view.ts#L40-L200)

**章节来源**
- [main-area.tsx:90-303](file://src/renderer/src/features/shell/main-area.tsx#L90-L303)
- [view.ts:40-200](file://src/renderer/src/stores/view.ts#L40-L200)

#### 视图状态模型

`MainView` 是一个判别联合，覆盖启动页、会话、新建会话、概览、例程、Bot、产出品、Marketplace、任务与工作流编辑器；再加上查看器（带 `back` 返回目标）。页面类型 `Page` 则是「在分屏等待时单独显示」的那部分。

几个设计点值得注意：

- **历史步（Step）记录的是「被替换掉的东西」**：页面、被改动的窗格视图、焦点窗格，以及设置页状态；这样后退可以精确还原，而不用重放所有操作。
- **设置页也是历史中的地点**：`HistoryPlace` 把设置分区与条目纳入历史，保证「从设置里点进某个条目再后退」行为一致。
- **侧栏有专用分组键**：`NO_PROJECT_GROUP`、`PINNED_GROUP` 用不可能与真实路径冲突的字符串；`THIS_COMPUTER`、`ONLINE_HOSTS` 表示主机过滤。
- **侧面板是一组枚举**：浏览器、插件面板、请求、产出品、产出品查看器、插件、看板、侧边聊天、Swarm。
- **Marketplace 视图自带来源会话**：从会话侧面板打开列表时记录 `from`，返回时回到那个会话。

**章节来源**
- [view.ts:40-200](file://src/renderer/src/stores/view.ts#L40-L200)

### 快捷键与菜单命令

`useKeyboardShortcuts()` 把窗口级键盘行为集中在一个 `keydown` 监听里，核心策略是「先判断焦点，再判断平台，再判断是否被更上层接管」：

- **输入法保护**：正在组合输入（含 `keyCode === 229`）时不触发业务快捷键，只保留历史键的默认阻止；
- **录制态保护**：用户正在录制自定义快捷键时，任何应用快捷键都不触发；
- **焦点上下文**：区分代码编辑器（Composer）、普通文本输入与其他区域，交给共享的焦点隔离策略判断；
- **平台分工**：macOS 桌面端由原生菜单接管 `Mod+O`、`Mod+N`、`Mod+Shift+N`、`Mod+,`、`Mod+B` 等；Web 端与非 macOS 由页面处理。缩放键只在非 macOS 桌面端由页面处理；置顶与退出键同样只在 Windows/Linux 桌面端由页面接管；
- **固定内置行为**：历史后退/前进、内置浏览器 DevTools、提示词暂存等有独立的判定函数；
- **弹层优先**：弹窗或菜单打开时，某些快捷键让位。

`useAppCommands()` 订阅 `window.kettu.app.onCommand`，把主进程菜单与通知点击翻译成视图操作。命令覆盖：打开项目、新建会话、新建无项目会话、打开设置（可定位分区与行）、切换侧栏、打开会话（含 Bot 主对话与消息定位）、打开概览请求、打开例程、打开用量、打开产出品、打开 Marketplace、打开更新、打开任务、后退/前进、显示历史、关闭（可只关浏览器标签）、退出提示、确认调试重启、窗口隐藏/显示。

`events.ts` 提供一个轻量应用内事件总线：`AppEvent` 覆盖「聚焦输入框、地址栏、关闭侧标签、新建浏览器标签、插入文本、引用片段、提及、命令、发送、滚动到评论/段落/条目、写入草稿、添加附件、打开加号菜单、暂存提示词、会话内查找、浏览器内查找、浏览器 DevTools、消息大纲、拖入附件」等跨组件协作场景；没有共享 Store 的部件通过它解耦。

**章节来源**
- [shortcuts.ts:1-220](file://src/renderer/src/app/shortcuts.ts#L1-L220)
- [commands.ts:1-127](file://src/renderer/src/app/commands.ts#L1-L127)
- [events.ts:1-63](file://src/renderer/src/app/events.ts#L1-L63)

## 架构总览

渲染层处在「主进程 / 预加载 / Host」三者的交汇处：

```mermaid
graph LR
    subgraph "主进程"
        MainProc["窗口、菜单、文件监听、A 股档案读写"]
    end

    subgraph "预加载 preload"
        Bridge["window.kettu 能力桥"]
    end

    subgraph "Host agent-host"
        HostProc["会话、线程、补丁、任务、Bot、例程"]
    end

    subgraph "渲染层"
        Boot["bootstrap 事件订阅"]
        Stores["Zustand Stores"]
        Shell["AppShell 与主区域"]
        Features["功能切片"]
        UI["ui / affect 组件"]
        Viewers["viewers 独立页面"]
    end

    MainProc --> Bridge
    HostProc --> Bridge
    Bridge --> Boot
    Boot --> Stores
    Stores --> Shell
    Stores --> Features
    Features --> UI
    Shell --> UI
    Bridge --> Viewers
    MainProc --> Viewers
```

**图表来源**
- [bootstrap.ts:1-120](file://src/renderer/src/app/bootstrap.ts#L1-L120)
- [bootstrap.ts:330-606](file://src/renderer/src/app/bootstrap.ts#L330-L606)
- [main-area.tsx:1-90](file://src/renderer/src/features/shell/main-area.tsx#L1-L90)

渲染层的关键约束是：**界面不持有业务真相，Store 也不持有界面布局**。Host 事件只写入 Store；页面只读 Store；布局（侧栏宽度、分屏比例、侧面板）由视图 Store 与布局模型管理；两者通过窄选择器连接。

## 详细组件分析

### 状态层：约 80 余个按领域拆分的 Store

`stores/` 下约 82 个文件，按领域而非页面拆分，几个代表性分组如下：

| 领域 | 代表 Store | 说明 |
| --- | --- | --- |
| 视图与布局 | `view`、`back-layers`、`overlays`、`surface-tabs`、`surface-pill`、`plugin-panes` | 主区域页面、历史、浮层栈、侧面板页签 |
| 会话与线程 | `sessions`、`threads`、`pending-sessions`、`frame-batch`、`session-selection`、`session-browser-tabs` | 会话列表、流式补丁、待创建会话、摘要合并 |
| 项目与主机 | `projects`、`hosts`、`host-scope`、`host-switch`、`connection`、`window-host`、`web-host` | 项目列表、多主机分区、连接状态 |
| 产出品 | `artifacts`、`artifact-viewer`、`artifact-deck`、`artifact-kept`、`artifact-walk`、`artifact-writing` | 列表、查看器、版本走查与写入状态 |
| A 股 | `stocks`、`stock-memory` | 股票档案、交易预案、研究论点、板块与概念 |
| 智能体与模型 | `agents`、`agent-options`、`agent-providers`、`providers`、`mcp` | 智能体清单、选项、模型提供方 |
| Bot / 例程 / 任务 / 工作流 | `bots`、`routines`、`tasks`、`workflows`、`workflow-suggestions`、`idle-release` | 各自领域实体与运行状态 |
| 市场 | `marketplace`、`kettu-commands`、`kettu-roles`、`plugin-refs`、`plugin-surfaces` | Marketplace 与插件能力 |
| 外观与偏好 | `settings`、`settings-store`、`themes`、`composer-height`、`thread-width`、`board-width` | 设置、主题、尺寸偏好 |
| 辅助 | `find`、`reveal`、`quit-hint`、`debug`、`diagnostics`、`updates`、`usage`、`sign-ins` | 查找、定位、提示、诊断、更新、用量、登录 |

**Store 的写法约定**（以 `stocks.ts` 为例）：

- 用 `create<T>()((set, get) => ({...}))` 一次性声明状态与动作；
- 异步动作内部通过 `get()` 读取最新状态，避免闭包过期；
- 非响应式的串行化需求用模块级 Promise 队列（如 `queuePinUpdate`）解决，避免快速连点导致的乱序写入；
- 持久化只存必要的少量字段（如会话日期、折叠的板块），读取时逐条校验，坏数据直接丢弃；
- IPC 调用集中在少数动作里，失败时通过 Toast 与 `errorMessage` 呈现。

**窄选择器控制重渲染**的典型手法：

- `useStocksStore((state) => state.metaByPath[projectPath])`：只关心某个项目路径的档案；
- `useViewStore((s) => s.sidebarCollapsed)`：只关心一个布尔值；
- 条件订阅：`useViewStore((s) => (sessionsShown(s.main) ? s.botPagePanel : null))`，在非会话页面不订阅 Bot 面板，避免无关写入引发级联重渲染；
- 选择器返回稳定引用（空数组、空对象常量），避免每次渲染都产生新引用；
- Store 之外的派生计算结果用 `useMemo` 缓存，依赖项只列真正影响结果的字段。

**章节来源**
- [stocks.ts:1-160](file://src/renderer/src/stores/stocks.ts#L1-L160)
- [view.ts:1-200](file://src/renderer/src/stores/view.ts#L1-L200)
- [main-area.tsx:90-140](file://src/renderer/src/features/shell/main-area.tsx#L90-L140)
- [frame-batch.ts](file://src/renderer/src/stores/frame-batch.ts)

### 组件分层：components/ui 与 components/affect

`components/` 分为四层，职责边界清晰：

| 层 | 目录 | 内容 | 规则 |
| --- | --- | --- | --- |
| 基础件 | `components/ui` | 按钮、对话框、弹出层、下拉、标签页、滚动区、消息滚动器、骨架屏、加载圈、Toast、Tooltip、错误边界等 43 个文件 | 不含业务语义，只处理外观、可访问性与交互原语 |
| 产品件 | `components/affect` | AppShell、聊天输入框、工具调用卡片、命令菜单、模型选择器、设置分区、审批卡片、思考状态、树视图等 34 个文件 | 组合基础件，形成 Kettu 的产品语言 |
| 品牌件 | `components/agents` | 各智能体品牌标记与使用统计点 | 只负责品牌识别 |
| 杂项 | `components/` 根 | 品牌、命令行、复制动作、刷新、分段控件、站点图标等 | 跨功能复用的小件 |

这种分层让「换皮」与「换业务」互不牵扯：主题只改 `ui` 与 CSS token，功能切片只组合 `affect` 与 `ui`。

**章节来源**
- [app.tsx:1-130](file://src/renderer/src/app/app.tsx#L1-L130)
- [app-shell.tsx](file://src/renderer/src/components/affect/app-shell.tsx)
- [error-boundary.tsx](file://src/renderer/src/components/ui/error-boundary.tsx)

### 通用能力：lib 与 hooks

`lib/` 是渲染层的「工具箱」，约 50 个文件，按用途可分为：

- **Host 与平台**：`host.ts`（本机/他机调用、错误信息、会话归属）、`host-paths.ts`、`host-features.ts`、`host-platform.ts`、`platform.ts`、`active-host.ts`、`window-host.ts`；
- **存储与持久化**：`storage.ts`、`persistent-styles.ts`、`session-folder.ts`；
- **快捷键与键盘**：`shortcuts.ts`、`text-field-labels.ts`；
- **格式化与语言**：`format.ts`、`i18n.ts`、`han.ts`、`cn-tables.ts`；
- **性能与缓存**：`artifacts-virtual.ts`（长列表虚拟化）、`bounded-map.ts`（有界缓存）、`async-queue.ts`（串行队列）、`media-blobs.ts`、`media-bytes.ts`；
- **视觉与动效**：`color-mode.ts`、`css-color.ts`、`theme-style.ts`、`motion.ts`、`dust.ts`、`glide-highlight` 相关；
- **交互辅助**：`action-log.ts`、`toast-interaction.ts`、`page-visibility.ts`、`toolbar-fold.ts`、`notification-sound.ts`。

`hooks/` 只有 7 个，都是纯 UI 能力：`use-dark`（暗色判断）、`use-mobile`（移动端视口）、`use-no-hover`（无悬停设备）、`use-scrollbar-gutter`（滚动条占位）、`use-segment-thumb`（分段控件滑块）、`use-token-unit`（token 换算）、`use-limit-view`（限额视图）。把「能写成纯函数」的放 `lib`，把「必须依赖 React 生命周期」的放 `hooks`，是这里的明确分工。

**章节来源**
- [host.ts](file://src/renderer/src/lib/host.ts)
- [platform.ts](file://src/renderer/src/lib/platform.ts)
- [storage.ts](file://src/renderer/src/lib/storage.ts)

### A 股研究切片

A 股能力横跨共享模型、主进程、Host 与渲染层，渲染层负责「展示与操作入口」，读写都由桥接完成。

**状态与数据**（`stores/stocks.ts`）：

- `metaByPath`、`planByPath`、`thesisByPath` 三张按项目路径索引的表，分别对应股票档案、交易预案、研究论点；
- `pinnedSectors`、`customSectors` 维护板块的置顶与自定义顺序；`collapsedSectors` 持久化折叠状态；
- `sessionDates` 按会话记录交易日与会话阶段（盘前、盘中、盘后等），读取时校验日期合法性；
- 对话框状态（新建/编辑股票、新建板块、预案对话框、研究论点对话框）也放在同一个 Store，避免散落；
- `applyExternalChange` 接收主进程文件监听事件，把外部修改（例如用户直接编辑本地 JSON/Markdown）同步回界面；
- 股票档案创建后会注册为项目，保证侧栏与项目列表一致；
- 保存动作失败时以 Toast 提示，成功后可撤销（角色、预案、论点各有撤销入口）。

**输入框集成**（`features/ashare/ashare-mentions.ts`）：

- 草稿与「股票/板块标记」分开存：标记以草稿 ID 为键，写入会话草稿的持久化层；
- 插入标记时用短 token 占位，发送前再展开为结构化引用，避免正文被长文本污染；
- 同一份草稿内去重、限额（`ASHARE_MENTION_LIMIT`），并优先保留仍在正文中被引用的标记；
- 候选板块由股票档案的板块、概念与身位聚合而来，排序考虑股票状态、板块内数量与拼音顺序；
- 拼音首字母不引入字典，而是用 `Intl.Collator('zh-CN-u-co-pinyin')` 与一组边界汉字推导，减少输入框启动成本。

**会话条**（`features/ashare/stock-session-bar.tsx`）：

- 会话顶部显示「板块 · 身位」、研究论点入口、交易预案入口；
- 交易预案显示交易日与状态（活跃、临近、过期等），并每分钟刷新一次以跨过零点；
- 未设置预案时显示「添加预案」，点击打开预案对话框。

**侧栏**（`features/sidebar/stock-*`）：

- `stock-archive-section` 呈现股票档案分组与折叠；
- `stock-status-badge` 统一状态徽标；
- `stock-plan-dialog` 与 `stock-thesis-dialog` 承载交易预案与研究论点编辑；
- `stock-history` 展示历史；
- `stock-research` 汇总研究输出；
- `stock-chat-sync` 负责会话与股票档案之间的联动（`app.tsx` 在工作台顶部常驻挂载）。

股票档案、交易预案、研究论点、研究摘要均落盘为本地文件，位于工作区根目录或用户数据目录；渲染层不访问任何远端服务。界面中的研究输出仅为工具整理结果，不构成投资建议。

**章节来源**
- [stocks.ts:1-160](file://src/renderer/src/stores/stocks.ts#L1-L160)
- [ashare-mentions.ts:1-120](file://src/renderer/src/features/ashare/ashare-mentions.ts#L1-L120)
- [stock-session-bar.tsx:1-80](file://src/renderer/src/features/ashare/stock-session-bar.tsx#L1-L80)
- [stock-chat-sync.tsx](file://src/renderer/src/features/sidebar/stock-chat-sync.tsx)
- [bootstrap.ts:330-380](file://src/renderer/src/app/bootstrap.ts#L330-L380)

### Artifacts 查看器：独立页面运行环境

`viewers/` 不是应用的一部分，而是一组**独立构建、独立运行**的页面运行时。它和主窗口的差异体现在四个方面：

| 维度 | 主窗口 | viewers |
| --- | --- | --- |
| 构建 | 随应用主构建 | `vite.viewers.config.mts` 单独构建，根目录就是 `src/renderer/src/viewers` |
| 产物 | 应用资源 | `out/viewers/`，每个查看器一份脚本与样式，代码分块、CSS 拆分 |
| 路径 | 绝对/别名 | `base: './'`，页面用相对路径加载，因此可以放在任意来源下 |
| 状态 | Zustand Store + Host 事件 | 无 Store、无 Host 事件；只读注入配置与页面自身的少量内存状态 |

**入口与挂载**：

- 三个入口分别对应文档、表格与幻灯片：`viewers/document/main.tsx`、`viewers/sheet/main.tsx`、`viewers/slides/main.tsx`；
- `viewers/common/mount.tsx` 统一读取 `#root` 与页面配置，启动 i18n、设置颜色模式，然后渲染；
- 页面配置写在 `#VIEWER_CONFIG_ID` 元素里，包含类型、格式版本、入口文件、语言；任何字段不合法就直接不渲染，避免半坏页面。

**内容读取策略**（`viewers/common/boot.ts`）：

1. **配置驱动**：从注入的 JSON 读取类型、版本、入口与语言，校验通过才继续；
2. **视图模式**：地址参数 `view=thumbnail` / `view=print` 决定缩略图或打印布局，默认普通视图；
3. **颜色模式**：缩略图会在地址中固定主题；普通页面跟随系统 `prefers-color-scheme`；文档副本默认浅色；
4. **内容能力优先**：如果页面运行时提供 `content` 能力（`window.kettu.use`），就通过它读写；否则退化为 `fetch(entry, { cache: 'no-store' })` 只读展示；
5. **写入错误归一**：把运行时错误转换成 `{ code, message }`，交给界面提示；
6. **打印就绪**：等待字体与图片加载完成，再在根元素标记 `data-ready`，供打印流程判断；
7. **位置记忆**：用 `sessionStorage` 记住幻灯片或阅读位置，重载新版本后可回到原处；不可用的来源直接忽略。

**与主窗口的边界**：查看器不 import 主窗口的 Store、不订阅 Host 事件、不共享 AppShell；它只依赖 `@shared` 的模型与文案、`@renderer` 的少量纯工具和样式 token。这样即使把查看器页面单独打开（例如导出的副本），也能正常显示。

```mermaid
graph TB
    subgraph "主窗口构建"
        AppEntry["index.html + main.tsx"]
        AppStores["Stores 与 Host 事件"]
        AppShell["AppShell 与功能切片"]
        AppEntry --> AppStores
        AppStores --> AppShell
    end

    subgraph "viewers 独立构建 out/viewers"
        Doc["document.js + document.css"]
        Sheet["sheet.js + sheet.css"]
        Slides["slides.js + slides.css"]
        Common["common 挂载与 boot"]
        Doc --> Common
        Sheet --> Common
        Slides --> Common
    end

    Shared["@shared 模型、文案、A 股术语"]
    Style["styles tokens 与 Tailwind"]
    Shared --> AppStores
    Shared --> Common
    Style --> AppShell
    Style --> Common
```

**图表来源**
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)
- [boot.ts:1-148](file://src/renderer/src/viewers/common/boot.ts#L1-L148)
- [mount.tsx:1-18](file://src/renderer/src/viewers/common/mount.tsx#L1-L18)
- [main.tsx（document 查看器）:1-8](file://src/renderer/src/viewers/document/main.tsx#L1-L8)

**章节来源**
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)
- [boot.ts:1-148](file://src/renderer/src/viewers/common/boot.ts#L1-L148)
- [mount.tsx:1-18](file://src/renderer/src/viewers/common/mount.tsx#L1-L18)
- [main.tsx（document 查看器）:1-8](file://src/renderer/src/viewers/document/main.tsx#L1-L8)

### 视觉与交互设计

**Tailwind CSS 4 与 token**：

- 构建使用 `@tailwindcss/vite` 插件（在 viewers 构建中直接可见，主构建同源）；
- 写法上使用 Tailwind 4 的 CSS 变量工具类，例如 `bg-(--bg-app)`、宽度读取 `--side-col` 自定义属性；
- `styles/tokens.css` 汇总颜色、间距、圆角、动效等视觉变量，`theme.css` 负责主题映射，`globals.css` 做全局重置与基础排版；功能级样式分文件加载（会话、合成器、A 股侧栏、Marketplace 等），避免一个巨型样式表；
- AppShell 通过一组语义 class（如 `kettu-frame`、`kettu-band`、`kettu-slide`）承载窗口级形状与动画，业务代码不直接写死像素。

**可访问性**：

- 设置页打开时工作台设 `inert`，键盘与读屏焦点不会落到被遮住的界面；
- 纯装饰元素加 `aria-hidden`（如滑行动画的「翼」）；
- AppShell 的搜索、菜单、缩放、打开侧栏等控件都有可翻译标签，输入框有统一的字段标签工具；
- Tooltip 统一延迟，避免扫过界面时连续弹出；
- 快捷键处理尊重输入法与录制态，并提供平台差异；
- 动效统一走 Motion 的「减少动效」配置，同时判断系统偏好；
- 每个页面与主区域都有错误边界，崩溃时可恢复而不是白屏。

**响应式**：

- 以 760px 作为窄窗口分界，窄窗口下侧栏变成抽屉；
- 手机视口进一步压缩窗格，双栏变单栏；
- 抽屉、侧栏「窥视」、滑动切换与移动端历史返回构成一套手势导航；
- 窗口拖拽区域与原生视图遮挡由 `useOverlayPresence` 统一管理，避免在抽屉下误触拖拽或穿透点击。

**长列表虚拟化**：

- 产出品、侧栏等长列表依赖 `lib/artifacts-virtual.ts` 与滚动容器组件；
- 列表项使用稳定 key 与缓存（`bounded-map`）避免重复计算；
- 图片、站点图标按需加载，悬停预览有独立缓存，会话删除时主动失效。

**流式渲染性能**：

- 流式补丁以 `session.patches` 批量到达，线程 Store 的 `receiveBatch` 一次性合并；
- 会话摘要不逐条直接写 Store，而是进入 `frame-batch` 合并后再 `upsert`，并按会话取消过期任务；
- 页面可见性变化会同步给主进程，用于按窗口独立的补丁节流；
- 主区域与外壳把「跟随 Store 的子树」提升为模块级常量，避免父组件重渲染时连带重建；
- 分支页面全部懒加载，重页面（设置、Marketplace、产出品）只在首次进入时付费。

**章节来源**
- [tokens.css](file://src/renderer/src/styles/tokens.css)
- [globals.css](file://src/renderer/src/styles/globals.css)
- [app.tsx:90-309](file://src/renderer/src/app/app.tsx#L90-L309)
- [frame-batch.ts](file://src/renderer/src/stores/frame-batch.ts)
- [overlays.ts](file://src/renderer/src/stores/overlays.ts)
- [shortcuts.ts:1-220](file://src/renderer/src/app/shortcuts.ts#L1-L220)

### 新增一个 feature 的落地步骤

以「新增一个由 Host 驱动、拥有独立主区域页面与侧栏入口」的功能为例，推荐按四步落地。

#### 第一步：定义 Store

1. 在 `stores/` 新建 `xxx.ts`，用 `create<XxxStore>()((set, get) => ({...}))` 声明状态与动作；
2. 需要持久化的少量字段通过 `lib/storage.ts` 的 `readJson`/`writeJson` 读写，读取时逐条校验；
3. 需要串行化的写操作（如排序、置顶）使用模块级 Promise 队列，避免乱序；
4. 需要跨主机时，所有数据按 `hostId` 分区，并提供 `receive` / `removed` 这类增量动作；
5. 导出窄选择器或选择器辅助函数，禁止组件订阅整个 Store。

可参考 `stores/stocks.ts` 的结构：状态表 + 对话框状态 + 异步动作 + 外部变更入口。

**章节来源**
- [stocks.ts:1-160](file://src/renderer/src/stores/stocks.ts#L1-L160)
- [storage.ts](file://src/renderer/src/lib/storage.ts)

#### 第二步：订阅 Host 事件

1. 在 `src/shared` 的事件类型中新增事件（渲染层只消费类型）；
2. 在 `app/bootstrap.ts` 的 `onHostEvent` 中增加分支，把事件送到新 Store 的 action；本机与他机要区分 `hostId`；
3. 若新功能需要启动即加载，把读取加入 `loadSessionState()` 或 `loadHostState()`，并用 `allSettled` 容忍失败；
4. 若 Host 重连后需要补偿，在 `onConnection` 的「真正重新连上」分支里补一行刷新；
5. 若是主进程文件监听类能力（类似 A 股档案），在 `bootstrap()` 中订阅并在 HMR `dispose` 时退订。

**章节来源**
- [bootstrap.ts:112-330](file://src/renderer/src/app/bootstrap.ts#L112-L330)
- [bootstrap.ts:330-606](file://src/renderer/src/app/bootstrap.ts#L330-L606)

#### 第三步：组装 UI

1. 在 `stores/view.ts` 的 `PageView` 中新增一个 `kind`，并补充 `mainResetKey` 所需的稳定标识；
2. 提供打开函数（如 `openXxx()`），必要时写入历史步；
3. 在 `features/xxx/` 下创建页面组件，默认导出以便 `lazy` 加载；
4. 在 `features/shell/main-area.tsx` 增加 `lazy` 导入与分支，页面统一用 `PageSheet` 包裹；
5. 若页面需要侧面板，使用 `SidePanelArea`；若属于会话内嵌能力，则放进 `features/session` 并通过 `AppEvent` 协作；
6. 侧栏入口、快捷键与菜单命令分别在 `features/sidebar`、`app/shortcuts.ts`、`app/commands.ts` 中接线；
7. 文案放入 `src/shared/locales` 对应命名空间，中文术语统一使用「股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘、工作区根目录」。

**章节来源**
- [view.ts:40-200](file://src/renderer/src/stores/view.ts#L40-L200)
- [main-area.tsx:1-90](file://src/renderer/src/features/shell/main-area.tsx#L1-L90)
- [main-area.tsx:90-303](file://src/renderer/src/features/shell/main-area.tsx#L90-L303)
- [commands.ts:1-127](file://src/renderer/src/app/commands.ts#L1-L127)
- [shortcuts.ts:1-220](file://src/renderer/src/app/shortcuts.ts#L1-L220)

#### 第四步：补测试

1. 把可测试的纯逻辑抽到 `features/xxx/model.ts` 或 Store 的纯函数中；
2. 在源文件旁放 `*.test.ts`，仓库已有 `stores/artifacts-isolation.test.ts`、`stores/media-grants.test.ts`、`stores/web-previews.test.ts` 作为同目录测试范例；
3. 重点覆盖：解析与校验、增量事件合并、跨主机分区、撤销、持久化坏数据、
   Store 之间的隔离；
4. 若涉及跨进程行为，用仓库 `tools/testing` 与 `tools/harness-checks` 的现有能力，而不是在渲染层内伪造 IPC。

**章节来源**
- [stocks.ts:1-160](file://src/renderer/src/stores/stocks.ts#L1-L160)
- [bootstrap.ts:112-330](file://src/renderer/src/app/bootstrap.ts#L112-L330)

## 依赖分析

渲染层的依赖方向是单向的：`shared` → `lib/stores` → `features/components` → `app`，`viewers` 是旁支。

```mermaid
graph TD
    Shared["src/shared 共享类型与 A 股模型"]
    Lib["lib 通用能力"]
    Stores["stores Zustand"]
    Ui["components/ui 基础件"]
    Affect["components/affect 产品件"]
    Features["features 功能切片"]
    App["app 外壳与启动"]
    Viewers["viewers 独立页面"]
    Bridge["preload 的 window.kettu"]

    Shared --> Lib
    Shared --> Stores
    Shared --> Viewers
    Lib --> Stores
    Lib --> Features
    Ui --> Affect
    Ui --> Features
    Affect --> Features
    Stores --> Features
    Features --> App
    Stores --> App
    Bridge --> App
    Bridge --> Viewers
```

**图表来源**
- [bootstrap.ts:1-120](file://src/renderer/src/app/bootstrap.ts#L1-L120)
- [main-area.tsx:1-90](file://src/renderer/src/features/shell/main-area.tsx#L1-L90)
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)

**依赖要点**：

- 渲染层不直接 import Node 模块，宿主能力统一走 `window.kettu`；`lib/host.ts` 把「本机调用」「他机调用」「会话属于哪台主机」封装成少量函数；
- `features` 之间允许通过 Store 与 `AppEvent` 协作，但不允许直接 `import` 另一个 feature 的内部组件（少数明确的组合点除外，如主区域加载页面）；
- `viewers` 只依赖 `shared` 与少量纯工具，刻意不依赖 `stores`，保证可以独立部署与独立打开；
- 别名 `@shared`、`@renderer`、`cn` 在 viewers 构建中单独声明，避免误把主窗口的入口打包进去。

## 性能考量

- **首帧**：先等设置与主题再渲染，避免闪烁；会话数据不阻塞首帧，启动落点在数据到齐后再决定。
- **重渲染**：窄选择器 + 稳定空值 + 条件订阅；外壳的侧栏与主区域元素提升为模块级常量。
- **流式更新**：补丁批量合并、摘要二次合并、按会话取消过期任务、按窗口可见性节流。
- **按需加载**：设置、安装窗口与所有主区域页面都懒加载；设置页加载后常驻以保留状态。
- **长列表**：虚拟化 + 有界缓存 + 按需图片加载；悬停缓存随会话删除主动失效。
- **动画**：滑行动画只在必要路径启用，宽度先算后写避免强制布局，`transitionend` 与超时双保险；减少动效时直接跳过。
- **事件**：`bootstrap` 中所有订阅在 HMR 时按需退订；连接恢复时只做一次补偿刷新，不在 `resuming` 阶段重复读盘。

## 故障排查指南

| 现象 | 可能原因 | 处理方式 |
| --- | --- | --- |
| 启动页一直停留 | 项目列表或会话列表尚未返回 | 项目列表变化会再次触发 `finishLaunch`；检查连接状态与 `loadSessionState` 的失败项 |
| Host 断开后没有数据 | 连接处于 `failed` 且拒绝请求 | `retryHostState` 会尝试重启；`revoked` 状态直接整页重载 |
| 首帧主题/语言不对 | 设置或主题初始化失败 | 两者都用 `allSettled`，失败不会阻塞渲染；检查对应 Store 的 `error` |
| 设置页关闭后仍占位 | 设置页首次加载后常驻 | 属于预期行为；工作台在设置打开时 `inert`，关闭后恢复 |
| 主区域空白 | 页面懒加载失败或渲染崩溃 | 错误边界会显示兜底并提供恢复；`resetKey` 随页面变化自动复位 |
| 侧栏宽度异常 | 本地存储值越界 | 读取后经过 `clampSidebarWidth` 裁剪，拖动结束 300ms 落盘 |
| 快捷键在输入框里误触发 | 焦点上下文判断 | 检查是否为 Composer/文本输入；录制态下所有快捷键被禁用 |
| 股票档案没刷新 | 项目列表未变化或根目录未选择 | 项目变化后 100ms 防抖刷新；根目录未选择时需要先选择工作区根目录 |
| 股票标记超出数量 | 草稿内引用超过限额 | 插入会返回空结果，界面应提示已达到上限 |
| 查看器空白 | 页面配置校验失败 | 检查 `#VIEWER_CONFIG_ID` 的类型、格式、版本、入口、语言字段 |
| 查看器只读 | 没有 `content` 能力 | 退化路径使用 `fetch`，只能展示不能修改，属于预期 |
| 打印缺图 | 图片未加载完成 | 查看器会等待字体与图片后在根元素标记 `data-ready` |

**章节来源**
- [bootstrap.ts:330-420](file://src/renderer/src/app/bootstrap.ts#L330-L420)
- [restore.ts:1-78](file://src/renderer/src/app/restore.ts#L1-L78)
- [main-area.tsx:60-100](file://src/renderer/src/features/shell/main-area.tsx#L60-L100)
- [ashare-mentions.ts:1-120](file://src/renderer/src/features/ashare/ashare-mentions.ts#L1-L120)
- [boot.ts:1-148](file://src/renderer/src/viewers/common/boot.ts#L1-L148)

## 结论

渲染层是一套「无路由、以状态驱动 Surface」的桌面界面运行时：

- **入口极薄**：`main.tsx` → `bootstrap()` → `renderApp()`，首帧只依赖设置与主题；
- **事件集中**：所有 Host 消息从 `bootstrap.ts` 的 `onHostEvent` 进入，分发到按领域拆分的 Store；
- **状态分域**：约 80 余个 Store 覆盖视图、会话、项目、产出品、A 股、Bot、例程、任务、工作流、Marketplace 等，窄选择器控制重渲染；
- **页面可切**：主区域以 `main.kind` 分支渲染，页面懒加载、错误边界按页面复位；
- **外观可控**：Tailwind 4 + `tokens.css` 提供统一的视觉变量，AppShell 承担窗口形状与动效；
- **查看器独立**：`viewers/` 单独构建、独立入口、独立来源策略，只读注入配置，必要时通过内容能力写入。

A 股的股票档案、交易预案、研究论点与研究摘要都以本地文件保存，界面只做展示与操作入口，相关研究输出不构成投资建议。

## 附录

### 附录一：主区域 Surface 与打开方式

| Surface | `main.kind` | 打开来源 |
| --- | --- | --- |
| 启动页 | `launch` | 应用启动 |
| 会话 | `session` | 侧栏、搜索、命令、通知 |
| 新建会话 | `new` | 快捷键、侧栏按钮、命令 |
| 概览 | `overview` | 侧栏导航、概览请求命令 |
| 例程列表/详情 | `routines` / `routine` | 侧栏导航、命令、Bot 设置 |
| Bot 工作台 | `bot` / `bot-edit` | 侧栏、Bot 聊天切换、提案卡 |
| 产出品列表/查看器 | `artifacts` / `artifact` | 侧栏导航、命令、会话附件 |
| Marketplace | `marketplace` | 侧栏导航、命令、会话侧面板 |
| 任务 | `task` | 侧栏任务行、命令 |
| 工作流编辑器 | `workflow-editor` | 工作流入口 |
| 设置 | 独立浮层 | 菜单、命令、快捷键 |

### 附录二：查看器地址参数

| 参数 | 取值 | 作用 |
| --- | --- | --- |
| `view` | `thumbnail` / `print` | 缩略图或打印布局，缺省普通视图 |
| `theme` | `light` / `dark` | 固定颜色模式，缩略图常用 |
| `slide` | 从 1 开始的整数 | 缩略图定位到某张幻灯片 |
| `section` | 文档小节 slug | 缩略图定位到某个小节 |

**章节来源**
- [boot.ts:1-148](file://src/renderer/src/viewers/common/boot.ts#L1-L148)
- [main-area.tsx:90-303](file://src/renderer/src/features/shell/main-area.tsx#L90-L303)
- [view.ts:40-200](file://src/renderer/src/stores/view.ts#L40-L200)