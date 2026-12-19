# Zustand 状态与数据流

<cite>
**本文引用的文件**
- [bootstrap.ts](file://src/renderer/src/app/bootstrap.ts)
- [host.ts](file://src/renderer/src/lib/host.ts)
- [frame-batch.ts](file://src/renderer/src/stores/frame-batch.ts)
- [sessions.ts](file://src/renderer/src/stores/sessions.ts)
- [threads.ts](file://src/renderer/src/stores/threads.ts)
- [pending-sessions.ts](file://src/renderer/src/stores/pending-sessions.ts)
- [view.ts](file://src/renderer/src/stores/view.ts)
- [idle-release.ts](file://src/renderer/src/stores/idle-release.ts)
- [host-scope.ts](file://src/renderer/src/stores/host-scope.ts)
- [host-switch.ts](file://src/renderer/src/stores/host-switch.ts)
- [hosts.ts](file://src/renderer/src/stores/hosts.ts)
- [projects.ts](file://src/renderer/src/stores/projects.ts)
- [connection.ts](file://src/renderer/src/stores/connection.ts)
- [agents.ts](file://src/renderer/src/stores/agents.ts)
- [agent-options.ts](file://src/renderer/src/stores/agent-options.ts)
- [agent-providers.ts](file://src/renderer/src/stores/agent-providers.ts)
- [providers.ts](file://src/renderer/src/stores/providers.ts)
- [agent-switch.ts](file://src/renderer/src/stores/agent-switch.ts)
- [artifacts.ts](file://src/renderer/src/stores/artifacts.ts)
- [artifact-viewer.ts](file://src/renderer/src/stores/artifact-viewer.ts)
- [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [media-grants.test.ts](file://src/renderer/src/stores/media-grants.test.ts)
- [marketplace.ts](file://src/renderer/src/stores/marketplace.ts)
- [mcp.ts](file://src/renderer/src/stores/mcp.ts)
- [plugin-refs.ts](file://src/renderer/src/stores/plugin-refs.ts)
- [kettu-commands.ts](file://src/renderer/src/stores/kettu-commands.ts)
- [kettu-roles.ts](file://src/renderer/src/stores/kettu-roles.ts)
- [workflows.ts](file://src/renderer/src/stores/workflows.ts)
- [workflow-suggestions.ts](file://src/renderer/src/stores/workflow-suggestions.ts)
- [routines.ts](file://src/renderer/src/stores/routines.ts)
- [tasks.ts](file://src/renderer/src/stores/tasks.ts)
- [board.ts](file://src/renderer/src/stores/board.ts)
- [bots.ts](file://src/renderer/src/stores/bots.ts)
- [bot-panel.ts](file://src/renderer/src/stores/bot-panel.ts)
- [usage.ts](file://src/renderer/src/stores/usage.ts)
- [debug.ts](file://src/renderer/src/stores/debug.ts)
- [diagnostics.ts](file://src/renderer/src/stores/diagnostics.ts)
- [stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [stock-memory.ts](file://src/renderer/src/stores/stock-memory.ts)
- [attachments.ts](file://src/renderer/src/stores/attachments.ts)
- [browser.ts](file://src/renderer/src/stores/browser.ts)
- [file-reviews.ts](file://src/renderer/src/stores/file-reviews.ts)
- [find.ts](file://src/renderer/src/stores/find.ts)
- [memory.ts](file://src/renderer/src/stores/memory.ts)
- [themes.ts](file://src/renderer/src/stores/themes.ts)
- [prompt-stash.ts](file://src/renderer/src/stores/prompt-stash.ts)
- [quit-hint.ts](file://src/renderer/src/stores/quit-hint.ts)
- [settings.ts](file://src/renderer/src/stores/settings.ts)
- [session-browser-tabs.ts](file://src/renderer/src/stores/session-browser-tabs.ts)
- [viewers.ts](file://src/renderer/src/stores/viewers.ts)
- [bounded-map.ts](file://src/renderer/src/lib/bounded-map.ts)
- [use-same-list.ts](file://src/renderer/src/lib/use-same-list.ts)
- [port-client.ts](file://src/renderer/src/preload/port-client.ts)
- [grants.ts](file://src/renderer/src/features/session/media/grants.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts](file://src/shared/thread.ts)
- [actions.ts](file://src/renderer/src/app/actions.ts)
- [file-hover-cache.ts](file://src/renderer/src/features/files/file-hover-cache.ts)
- [use-inbox-requests.ts](file://src/renderer/src/features/overview/use-inbox-requests.ts)
</cite>

## 目录

1. [引言](#引言)
2. [状态分层总览](#状态分层总览)
3. [三条数据来源](#三条数据来源)
4. [更新模式与选择器](#更新模式与选择器)
5. [多 Host 状态隔离](#多-host-状态隔离)
6. [生命周期与清理](#生命周期与清理)
7. [性能与排障](#性能与排障)
8. [新增 Store 的规范](#新增-store-的规范)
9. [小结](#小结)

## 引言

渲染层不是数据的“所有者”，而是数据的“副本持有者”。会话、线程、项目、Artifacts、工作流、Bot、用量等信息都由 Agent Host 产生，渲染层通过 `bootstrap.ts` 注册的事件回调接收推送，用一组按领域拆分的 Zustand Store 保存可渲染状态，再由 React 组件通过细粒度选择器订阅。渲染层自身还维护大量纯 UI 状态，例如分屏布局、浮层、展开状态、面板宽度与输入框高度，这些状态不经过 Host，也不写入远端。

理解这条数据流，重点在于四个问题：状态放在哪个 Store、数据从哪里来、更新如何合并、清理由谁负责。下文按这四层展开，并在涉及多 Host 时说明当前实现的真实边界：仓库保留了 `host-scope.ts` 与 `host-switch.ts` 作为主机作用域的模块边界，但 `lib/host.ts` 的当前实现把 `hostAt` 收敛为 `host`，会话/附件/Artifact 的主机映射函数恒返回 `null`，因此本构建在传输层是“本机 Host 单连接”，而 `hostId` 仍作为数据形状贯穿各 Store 的动作参数，为多主机隔离保留了契约。

## 状态分层总览

### 领域分组与职责表

`src/renderer/src/stores/` 下约有 80 个 Store 模块（不含测试文件）。它们不是按页面拆分的，而是按“数据生命周期与订阅粒度”拆分。下表按领域归组，同一行的多个 Store 共享一个职责边界。

| 领域 | Store | 主要职责 |
| --- | --- | --- |
| 会话与线程 | sessions、threads、pending-sessions、frame-batch | `sessions` 保存会话摘要索引与派生视图；`threads` 保存每个会话的线程副本、分页与补丁序列；`pending-sessions` 表示启动期尚未落位的会话；`frame-batch` 负责同帧补丁与摘要的统一提交。 |
| 布局与导航 | view、back-layers、overlays、reveal、session-selection、surface-tabs、surface-pill、side-chat、plugin-surfaces、plugin-panes、session-browser-tabs、viewers、viewer、browser-proxy-state、web-host、window-host、web-previews、composer-height、board-width、thread-width | 分屏布局、主视图、返回层、浮层栈、侧聊、插件面板与表面、会话内浏览器标签、查看器、窗口/网页宿主、宽度与高度等纯 UI 状态。 |
| 项目与主机 | projects、hosts、host-scope、host-switch、connection | 项目列表、置顶、归档、无项目分组；主机清单与主机作用域；Host 连接状态。 |
| Agent 与模型 | agents、agent-options、agent-providers、providers、agent-switch、sign-ins、sign-in-notice、sign-in-end-notice、thought-translations | Agent 状态与移除、模型选项、模型提供方、Agent 切换、登录态与登录提示、思考翻译。 |
| Artifacts | artifacts、artifact-viewer、artifact-deck、artifact-unsaved、artifact-writing、artifact-walk、artifact-kept、artifact-doc-size、artifact-page-width、artifact-pick | Artifact 列表与事件、查看器状态、演示/走查、未保存标记、写作状态、保留状态、文档尺寸、页宽与选取状态。 |
| 内容生态 | marketplace、mcp、plugin-refs、kettu-commands、kettu-roles、site-icons | 市场发现与连接、MCP 检查与工具、插件引用、插件命令、角色与站点图标缓存。 |
| 自动化与协作 | workflows、workflow-suggestions、routines、tasks、board、bots、bot-panel、reply-comments | 工作流与建议、定时任务、任务与看板、Bot 列表/请求/频道/目标、Bot 面板与回复评论。 |
| 用量与诊断 | usage、debug、diagnostics、updates | Token/用量统计、调试模式、诊断信息与更新提示。 |
| A 股 | stocks、stock-memory | 股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等视图状态；跨会话的股票记忆与身位、会话阶段等上下文。 |
| 其他 | attachments、browser、file-reviews、find、memory、themes、prompt-stash、quit-hint、idle-release、settings | 附件、内嵌浏览器、文件审阅、查找、记忆、主题、提示词暂存、退出提示、空闲释放信号与设置。 |

**章节来源**
- [bootstrap.ts:1-115](file://src/renderer/src/app/bootstrap.ts#L1-L115)
- [sessions.ts:784-985](file://src/renderer/src/stores/sessions.ts#L784-L985)
- [threads.ts:83-115](file://src/renderer/src/stores/threads.ts#L83-L115)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [view.ts](file://src/renderer/src/stores/view.ts)
- [idle-release.ts](file://src/renderer/src/stores/idle-release.ts)

### “一个领域一个 Store”的取舍

这种拆分方式的核心收益是订阅粒度。React 组件只订阅自己关心的 Store，某个领域的写入不会让另一个领域的组件重新计算选择器。例如会话列表的标题心跳只影响 `sessions`，线程流式补丁只影响 `threads`，面板宽度变化只影响宽度 Store。测试也可以按领域隔离：Artifacts 的隔离契约、媒体授权契约、Web 预览契约都各自拥有测试文件。

代价是跨领域一致性需要显式协调。仓库把协调点集中到两个地方：`bootstrap.ts` 的 `onHostEvent` 负责“事件到 Store”的路由，`frame-batch.ts` 负责“同一帧内跨 Store 的提交顺序”。这也意味着新增一种 Host 事件时，必须同时修改接收 Store 与 `onHostEvent`，否则事件会被静默丢弃。

“一个领域一个 Store”并不等于“一个文件只做一件事”。`sessions.ts` 接近 1900 行，仍是单一会话领域 Store：它内部用 `WeakMap` 缓存派生索引、用结构化比较避免无意义写入、用增量索引更新保持未受影响的数组引用。巨型 Store 的规避原则不是机械限制行数，而是：

- 一个 Store 只拥有一个领域的主数据，不把布局、网络连接、Artifacts 混进会话 Store；
- 派生数据（按项目分组、置顶树、活动树、运行计数）以纯函数和缓存形式存在，不引入额外的可写状态；
- 跨 Store 的写入不在 Store 内部互相调用，而由组合根 `bootstrap.ts` 编排；
- 需要按帧合并的写入统一交给 `frame-batch.ts`，避免多个 Store 各自调度 `requestAnimationFrame`。

### 与需求清单的核对

需求中提到的 `swarm` 在当前 `stores/` 目录中不存在，协作编排由 `workflows`、`workflow-suggestions`、`routines`、`tasks`、`board`、`bots`、`bot-panel` 承担。需求中的 `media-grants` 也不是一个 Store：媒体授权的实现在 `features/session/media/grants.ts`，`stores/` 下只有其契约测试 `media-grants.test.ts`。本文按仓库实际保留的模块描述，避免把不存在的 Store 写成已实现能力。

**章节来源**
- [bootstrap.ts:1-115](file://src/renderer/src/app/bootstrap.ts#L1-L115)
- [sessions.ts:560-758](file://src/renderer/src/stores/sessions.ts#L560-L758)
- [media-grants.test.ts](file://src/renderer/src/stores/media-grants.test.ts)
- [grants.ts](file://src/renderer/src/features/session/media/grants.ts)

## 三条数据来源

渲染层的数据只有三类来源：Host 推送、主动请求、本地 UI 状态。三者的写入路径不同，但最终都落到按领域拆分的 Store。

```mermaid
flowchart TB
    subgraph "数据来源"
        EV["HostEvent 推送"]
        REQ["window.kettu.agents.request"]
        UI["本地 UI 操作"]
    end
    subgraph "接入层"
        BOOT["bootstrap.onHostEvent"]
        HOSTLIB["lib/host.ts"]
    end
    subgraph "状态层"
        STORES["按领域拆分的 Zustand Stores"]
        BATCH["frame-batch 合帧调度"]
    end
    subgraph "渲染层"
        COMP["React 组件与选择器"]
    end
    EV --> BOOT
    REQ --> HOSTLIB
    UI --> STORES
    BOOT --> STORES
    BOOT --> BATCH
    HOSTLIB --> STORES
    BATCH --> STORES
    STORES --> COMP
```

**图表来源**
- [bootstrap.ts:130-290](file://src/renderer/src/app/bootstrap.ts#L130-L290)
- [host.ts:1-65](file://src/renderer/src/lib/host.ts#L1-L65)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [sessions.ts:784-985](file://src/renderer/src/stores/sessions.ts#L784-L985)

### HostEvent 推送

`bootstrap()` 在启动时调用 `window.kettu.agents.onEvent` 注册唯一的事件入口，回调直接进入 `onHostEvent(event, hostId = null)`。这个函数是一个大的 `switch` 路由表，按事件前缀分发到各 Store 的接收函数。常见的分发关系如下：

| 事件 | 接收方 | 行为 |
| --- | --- | --- |
| `session.patches` | `threads.receiveBatch` | 把补丁批次交给线程副本与合帧调度。 |
| `session.summary` | `frame-batch.enqueueSessionSummary`、`sessions.upsert` | 合并同一帧内的摘要，再批量 `upsertMany`。 |
| `session.removed` | 多个清理函数与 `sessionRemoved` | 联合清理摘要、视图、标签、媒体、预览缓存与主机映射。 |
| `session.viewers` / `browser.tabs` | `viewers.receiveViewers`、`session-browser-tabs.receiveSessionBrowserTabs` | 更新查看者与会话浏览器标签。 |
| `projects.changed` | `projects.setAll`、`setNoProject` | 按 `hostId` 替换该主机的项目列表。 |
| `agent.status` / `agent.removed` | `agents.setOne` / `remove`，或 `hostAgentChanged` / `hostAgentRemoved` | 本机事件直接写入，其他主机走主机级分支。 |
| `routine.*`、`bot.*`、`task.*`、`idleRelease.changed` | 对应 Store 的 `receive` / `removed` / `receiveRun` | 按 `hostId` 写入自动化与 Bot 状态。 |
| `workflows.changed` / `workflows.suggestion` | `workflows.changed`、`workflow-suggestions.receive` | 工作流变更与建议。 |
| `artifacts.*` | `receiveArtifactEvent`、`artifactsChanged` | Artifact 列表、查看器与同步停止。 |
| `providers.changed` / `plugins.changed` | `providers`、`marketplace`、`refreshHostPlugins` | 模型提供方与插件生态刷新。 |
| `settings.open` | `openCatalogRow` | 打开设置中的目录行，其他主机走其自己的设置界面。 |
| `environment.changed` | `agents.setState` | 环境信息。 |

`onHostEvent` 的尾部还有一层“通用接收器”：`receiveArtifactEvent`、`receiveAgentProviderHostEvent`、`memoryChanged`、`marketplace` 的若干分支。它们不参与主 `switch`，用于处理 Artifact、模型提供方与市场检查等较长的事件族。

**章节来源**
- [bootstrap.ts:130-290](file://src/renderer/src/app/bootstrap.ts#L130-L290)
- [sessions.ts:981-984](file://src/renderer/src/stores/sessions.ts#L981-L984)
- [agents.ts](file://src/renderer/src/stores/agents.ts)
- [projects.ts](file://src/renderer/src/stores/projects.ts)
- [marketplace.ts](file://src/renderer/src/stores/marketplace.ts)

### 主动请求

主动请求走 `lib/host.ts` 的 `host(method, params)`，它直接调用 `window.kettu.agents.request`。这个桥接由 preload 的 `port-client.ts` 通过 `MessagePort` 转发给 Agent Host，返回类型由 `HostMethod`、`HostParams`、`HostResult` 约束。启动时的 `loadSessionState()`、`loadAgents()`、`loadHostModelProviders(null)`，以及重连后的 `loadHostState()`，都通过这条路径拉取数据。

错误处理集中在 `errorMessage`：它把 `window_revoked`、`host_restarted`、`timeout` 等端口错误码翻译成可读文案，并识别“来自不可信发送方”的 IPC 拒绝。Store 只需要保存错误字符串，不需要理解底层端口协议。

写操作通常采用“先乐观更新、失败再回滚”的模式。`markSessionUnread` 会先取消该会话的挂起摘要，再写入乐观的 `attention`，请求失败且乐观值仍成立时才回滚。`archiveNow` 与 `deleteNow` 同样先改本地视图，再返回一个“Host 结果回调”，由调用方根据真实结果决定是否恢复。`deleteNow` 还用 `Symbol` 作为删除令牌，避免过期的回滚覆盖新的删除。

**章节来源**
- [host.ts:1-65](file://src/renderer/src/lib/host.ts#L1-L65)
- [bootstrap.ts:330-360](file://src/renderer/src/app/bootstrap.ts#L330-L360)
- [bootstrap.ts:455-490](file://src/renderer/src/app/bootstrap.ts#L455-L490)
- [sessions.ts:985-1045](file://src/renderer/src/stores/sessions.ts#L985-L1045)
- [port-client.ts](file://src/renderer/src/preload/port-client.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)

### 本地 UI 状态

布局、返回层、浮层、展开状态、面板宽度、输入框高度、查找框、提示词暂存、退出提示等都属于本地 UI 状态。它们的共同特点是：不需要 Host 确认，不写入远端，通常在窗口生命周期内有效。`view` 保存主视图与分屏布局，`back-layers` 保存返回栈，`overlays` 保存浮层，`composer-height`、`board-width`、`thread-width` 保存尺寸，`plugin-surfaces`、`plugin-panes`、`surface-tabs` 保存插件界面状态。

这类状态也会触发副作用，但副作用仍在渲染层内。例如 `bootstrap()` 订阅 `useViewStore`，布局变化时调用 `showFront()` 重新上报前台会话；订阅 `useBotsStore`，Bot 的主会话、聊天、未读变化时也调用 `showFront()`。这些订阅是应用级生命周期，不随组件卸载而取消。

**章节来源**
- [bootstrap.ts:522-570](file://src/renderer/src/app/bootstrap.ts#L522-L570)
- [view.ts](file://src/renderer/src/stores/view.ts)
- [host.ts:1-65](file://src/renderer/src/lib/host.ts#L1-L65)

### session.patches 的批量合帧流程

线程补丁的处理链路是：Host 推送 `session.patches` → `onHostEvent` 调用 `threads.receiveBatch(batch)` → `receiveBatch` 把批次放入按会话维护的队列，并调用 `scheduleFlushFor` → 帧到达时 `flushFrame()` 先执行线程冲刷，再提交摘要。

```mermaid
sequenceDiagram
    participant Host as "Agent Host"
    participant Preload as "preload/port-client.ts"
    participant Boot as "bootstrap.onHostEvent"
    participant Threads as "threads.receiveBatch"
    participant Batch as "frame-batch"
    participant Sessions as "sessions.upsertMany"
    Host->>Preload: "session.patches(batch)"
    Preload->>Boot: "HostEvent"
    Boot->>Threads: "receiveBatch(batch)"
    Threads->>Batch: "scheduleFrameFlush()"
    Host->>Preload: "session.summary(summary)"
    Preload->>Boot: "HostEvent"
    Boot->>Batch: "enqueueSessionSummary()"
    Batch->>Threads: "threadFlush()"
    Batch->>Sessions: "summaryCommit(summaries)"
    Note over Threads,Sessions: "同一帧内先补丁、后摘要、最后回合结束副作用"
```

**图表来源**
- [bootstrap.ts:137-157](file://src/renderer/src/app/bootstrap.ts#L137-L157)
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [sessions.ts:981-984](file://src/renderer/src/stores/sessions.ts#L981-L984)

`receiveBatch` 内部的关键规则如下：

- 同一会话已有排队批次且序号连续时，把新批次合并到上一条，并用 `coalescePatches` 裁剪可合并的补丁；合并后仍超过 `MAX_QUEUED_PATCHES`（1000）就丢弃队列并标记重同步。
- 序号出现缺口时，不再尝试拼接，直接丢弃该会话的旧队列并标记重同步；下一次冲刷会改为拉取快照。
- 全局队列长度达到 `MAX_QUEUED_BATCHES`（256）时同样标记重同步，防止事件风暴把内存撑爆。
- 每个会话最多保留 `MAX_PENDING_BATCHES`（128）条等待快照的批次；快照到达前到达的补丁不会无限堆积。
- 冲刷通道按会话是否在分屏中、是否紧急、页面是否隐藏来区分：分屏内会话、紧急补丁、隐藏页面走帧通道；纯后台会话走 `BACKGROUND_FLUSH_MS`（300 毫秒）的低频定时器。

```mermaid
flowchart TD
    Start["receiveBatch(batch)"] --> Schedule["按会话选择帧通道或 300ms 后台定时器"]
    Schedule --> Resync{"该会话等待快照?"}
    Resync -->|是| Drop["丢弃补丁"]
    Resync -->|否| Last{"已有排队批次?"}
    Last -->|是| Seq{"序号连续?"}
    Seq -->|是| Coalesce["合并并裁剪补丁"]
    Seq -->|否| MarkResync["清空排队并标记重同步"]
    Last -->|否| Limit{"超过补丁或批次上限?"}
    Limit -->|是| MarkResync
    Limit -->|否| Enqueue["入队"]
    Coalesce --> Wait["等待 rAF 冲刷"]
    Enqueue --> Wait
    Drop --> End["结束"]
    MarkResync --> End
```

**图表来源**
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [threads.ts:235-248](file://src/renderer/src/stores/threads.ts#L235-L248)

页面隐藏时浏览器会暂停 `requestAnimationFrame`，因此 `frame-batch` 额外订阅页面可见性：窗口恢复可见时立即冲刷积压帧，不必等待下一次动画帧。没有 `requestAnimationFrame` 的环境（例如单元测试）则直接同步冲刷，保证测试不会挂起。

**章节来源**
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [thread.ts](file://src/shared/thread.ts)

### session.summary 的合帧节流

会话摘要不走线程队列，而是走 `frame-batch` 的 `enqueueSessionSummary`。它用 `Map<sessionId, SessionSummary>` 做“同一帧内按会话去重、保留最新值”的合并；这不是固定时间窗口的节流，而是以动画帧为粒度的合帧节流。

```mermaid
flowchart TD
    In["enqueueSessionSummary(summary)"] --> Prev["读取待提交值或 Store 当前值"]
    Prev --> Turn{"是否从运行态转为非运行态?"}
    Turn -->|是| KeepEnd["单独记录回合结束回调"]
    Turn -->|否| Merge["直接覆盖待提交值"]
    KeepEnd --> Merge
    Merge --> RAF{"存在 rAF 且页面可见?"}
    RAF -->|否| Immediate["立即冲刷摘要"]
    RAF -->|是| Schedule["安排下一帧统一冲刷"]
    Immediate --> Commit["summaryCommit 批量 upsertMany"]
    Schedule --> Flush["flushSummaries"]
    Flush --> Commit
    Commit --> Ended["逐条执行回合结束回调"]
```

**图表来源**
- [frame-batch.ts:58-124](file://src/renderer/src/stores/frame-batch.ts#L58-L124)
- [sessions.ts:981-984](file://src/renderer/src/stores/sessions.ts#L981-L984)

其策略要点：

- 逐条检测 `running → non-running` 的跃迁。即使同一会话在同一帧内先收到“结束”、再收到“已结束”的最新摘要，回合结束的副作用也不会被吞掉，因为 `pendingTurnEnded` 单独保存了这条回调。
- 摘要提交通过 `registerSummaryFrameHandlers` 注册的 `summaryCommit` 执行，最终调用 `sessions.upsertMany` 一次性提交，避免每条摘要触发一次 React 渲染。
- 没有 `requestAnimationFrame` 或页面隐藏时，立即提交，保证测试、后台文件失效与媒体失效不被挂起。
- `cancelPendingSummary` 与 `cancelPendingSummariesWhere` 用于删除、归档、整表覆盖之前撤销待提交摘要，避免旧摘要回写“复活”已删除的会话。

**章节来源**
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [sessions.ts:784-940](file://src/renderer/src/stores/sessions.ts#L784-L940)

## 更新模式与选择器

### set 函数按领域收窄

每个 Store 的 `set` 只修改自己拥有的键，不跨 Store 写入。`sessions.upsertMany` 是最典型的例子：它先遍历待写入摘要，跳过与现有值结构化相等的项；只有确实发生变化时才克隆 `byId`，否则直接返回原状态。`remove` 在会话与标题再生标记都不存在时返回原状态；`setRegeneratingTitle` 在值未变化时也返回原状态。这种“无变化不提交”的写法，配合 Zustand 的引用比较，可以显著减少订阅者重算。

`setAll` 则按主机收敛：它先取消该主机尚未提交的挂起摘要，再保留不属于该主机的会话，把新列表合并进来。对于本机（`hostId = null`），它还会保留已打开的定时任务与任务步骤会话，直到收到明确的 `session.removed`，避免“列表不收录但视图仍打开”的会话被瞬间抹掉。

**章节来源**
- [sessions.ts:784-875](file://src/renderer/src/stores/sessions.ts#L784-L875)
- [sessions.ts:1376-1450](file://src/renderer/src/stores/sessions.ts#L1376-L1450)

### 写操作幂等

幂等性主要依靠三层机制：

1. **结构化相等**：`sameSummary` 通过 `sameJsonValue` 比较两个摘要，忽略 `undefined` 键与键顺序，因此 Host 重复推送同一摘要不会改变 `byId` 的引用。
2. **早退**：`keepWatched` 在分屏会话列表完全相同时直接返回，不重建观看集合；`upsertMany` 在全部条目相等时不产生新对象；`remove` 在目标不存在时返回原状态。
3. **令牌与快照**：`archiveNow` 用时间戳标记乐观归档，`deleteNow` 用 `Symbol` 令牌标记删除批次，Host 结果回来时只处理仍属于当前批次的条目，避免旧回调覆盖新操作。

`markSessionUnread` 还体现了“乐观写入必须可回滚”的约束：只有在当前值仍是本次写入的乐观值时才回滚，避免覆盖期间到达的 Host 推送。

**章节来源**
- [sessions.ts:120-160](file://src/renderer/src/stores/sessions.ts#L120-L160)
- [sessions.ts:892-980](file://src/renderer/src/stores/sessions.ts#L892-L980)
- [sessions.ts:985-1045](file://src/renderer/src/stores/sessions.ts#L985-L1045)
- [threads.ts:692-711](file://src/renderer/src/stores/threads.ts#L692-L711)

### 细粒度选择器与引用稳定

`sessions.ts` 导出了一批“O(1) 派生值”函数，例如 `runningByHostKey`、`activeBrowserIdsOf`、`remotePersistedSummaries`、`pinnedSummaries`、`projectSummaries`。它们读取的是挂在 `byId` 上的 `WeakMap<SessionIndex>`，只在 `byId` 对象被替换时失效。这样组件可以订阅一个字符串键或稳定数组，而不必在 selector 里做全量过滤。

`updateIndexForUpsert` 进一步保证“单条会话心跳”不会重建所有派生数组：当项目、父级、来源、归档、置顶、Bot、Agent、注意力等结构字段未变化时，它只替换受影响的列表项，并让未受影响的数组保持原引用。项目树、临时会话树、置顶树等缓存按需失效，而不是全部清空。

组件侧使用 `useSameList` 保持列表引用，避免每次渲染都产生新数组；需要浅比较对象时使用 `useShallow` 一类工具。选择器应返回原始值、稳定引用或预先导出的派生函数结果，避免在 selector 内创建新对象或新数组，否则每次 Store 更新都会触发该组件重渲染。

**章节来源**
- [sessions.ts:466-575](file://src/renderer/src/stores/sessions.ts#L466-L575)
- [sessions.ts:600-758](file://src/renderer/src/stores/sessions.ts#L600-L758)
- [sessions.ts:1454-1492](file://src/renderer/src/stores/sessions.ts#L1454-L1492)
- [use-same-list.ts](file://src/renderer/src/lib/use-same-list.ts)

### threads 的增量订阅

`keepWatched(sessionIds)` 是线程副本的“观看集合”入口。它先记录布局已就绪，再比较新的分屏会话列表与旧的置顶集合：新进入分屏、但尚未有副本的会话会调用 `focusSession` 建立订阅；如果新进入的会话已有排队补丁或重同步标记，则立即清掉后台定时器、切换到帧通道，保证切回分屏时补丁立刻可见。最后调用 `dropUnwatched` 淘汰超出窗口的副本。

`rewatchAll` 用于 Host 重连后重新订阅观看集合，并接受一个过滤谓词。`bootstrap()` 在连接恢复时调用 `rewatchAll((sessionId) => sessionHost(sessionId) === null)`，只重新订阅属于本机的会话。`forgetSession` 则用于清空某个会话的副本与缓冲，是线程侧的清理入口。

**章节来源**
- [threads.ts:692-711](file://src/renderer/src/stores/threads.ts#L692-L711)
- [threads.ts:859-888](file://src/renderer/src/stores/threads.ts#L859-L888)
- [bootstrap.ts:492-520](file://src/renderer/src/app/bootstrap.ts#L492-L520)

### view 的布局不变式

从调用点可以观察到 `view` 的几条布局不变式：

- `layoutSessions(state.layout)` 枚举布局中所有窗格的会话，包括被折叠的窗格。它用于 `keepWatched`，保证“分屏里出现过的会话都保持订阅”。
- `shownLayoutSessions(state)` 只返回当前真正位于前台的会话，隐藏或被 Artifact 覆盖的窗格不计入。它用于 `sessions.show` 上报与 Bot 前台判断。
- `openSession(sessionId, projectPath)` 把会话放入布局并成为主视图；启动恢复时先 `resetLayout` 再 `openSession`，保证“新会话”视图与恢复会话不会叠加成两个主视图。
- `openArtifact(id, options)` 在现有主视图之上打开 Artifact；如果启动时已经恢复了 Artifact 查看器，`finishLaunch` 会把它重新打开在恢复后的布局之上，避免查看器被启动视图覆盖。
- `closeHiddenArtifacts` 与 `clearArtifactViewerState` 在 Artifacts 被隐藏时同步关闭查看器，保证布局中的 Artifact 视图不会指向已隐藏的内容。

这些函数共同维持“布局是唯一导航事实源”的约束：任何会话或 Artifact 的显示都必须先经过 `view`，其他 Store 不直接决定主视图。

**章节来源**
- [bootstrap.ts:373-425](file://src/renderer/src/app/bootstrap.ts#L373-L425)
- [bootstrap.ts:540-570](file://src/renderer/src/app/bootstrap.ts#L540-L570)
- [view.ts](file://src/renderer/src/stores/view.ts)

### idle-release 的释放策略

`idle-release` 由 Host 的 `idleRelease.changed` 事件驱动，按 `hostId` 保存状态；`loadHostState()` 在每次全量加载时调用 `reload(null)` 重新拉取本机状态。从接线看，它提供的是“哪些会话可以释放”的信号，而不是直接删除会话数据；真正的副本淘汰仍由 `threads.dropUnwatched` 执行。这种分工避免空闲释放与分屏展示发生竞争：分屏中的会话始终被 `pinned` 保护，只有后台、非运行中的副本才会被回收。

**章节来源**
- [bootstrap.ts:228-231](file://src/renderer/src/app/bootstrap.ts#L228-L231)
- [bootstrap.ts:330-340](file://src/renderer/src/app/bootstrap.ts#L330-L340)
- [idle-release.ts](file://src/renderer/src/stores/idle-release.ts)
- [threads.ts:767-832](file://src/renderer/src/stores/threads.ts#L767-L832)

### bounded-map 与缓存上限

`bounded-map.ts` 提供有界映射容器，用于给按会话或按条目的缓存设置上限，避免长时间运行后无限增长。线程 Store 还维护一组显式上限：

| 上限 | 值 | 作用 |
| --- | --- | --- |
| `KEEP_WATCHED_DESKTOP` | 8 | 桌面端保留的最近观看会话数。 |
| `MAX_KEEP_WATCHED_DESKTOP` | 12 | 运行中会话的硬上限。 |
| `KEEP_WATCHED_WEB` | 1 | Web 客户端只保留一个观看副本。 |
| `MAX_BACKGROUND_REPLICA_ENTRIES` | 280 | 后台长会话的历史条目超过此值时优先释放。 |
| `MAX_QUEUED_PATCHES` | 1000 | 单会话排队补丁上限，超过则转为快照重同步。 |
| `MAX_QUEUED_BATCHES` | 256 | 全局排队批次数上限。 |
| `MAX_PENDING_BATCHES` | 128 | 单会话等待快照的批次数上限。 |
| `BACKGROUND_FLUSH_MS` | 300 | 后台会话的低频冲刷间隔。 |
| `FRESH_FOR_MS` | 1000 | 新条目入场动画的标记有效期。 |
| `OLDER_RETRY_MS` / `OLDER_RETRY_MAX_MS` | 2 秒 / 60 秒 | 向上加载失败后的重试退避。 |

这些上限不是“尽量不超”，而是“超过就降级”：补丁队列超限转为快照，副本超限按 LRU 释放，历史分页失败按指数退避。降级路径保证事件风暴或长时间运行时，渲染层仍然可用。

**章节来源**
- [threads.ts:76-120](file://src/renderer/src/stores/threads.ts#L76-L120)
- [threads.ts:235-248](file://src/renderer/src/stores/threads.ts#L235-L248)
- [threads.ts:767-832](file://src/renderer/src/stores/threads.ts#L767-L832)
- [bounded-map.ts](file://src/renderer/src/lib/bounded-map.ts)

## 多 Host 状态隔离

### hostId 的语义

`onHostEvent(event, hostId = null)` 的第二个参数区分了两种来源：

- `null` 表示“本机 Agent Host”，也就是当前电脑上的 Host；
- 显式 `hostId` 表示“另一台主机的 Host”，事件可能由本机代为接收，也可能来自远端连接。

两者在分发上的差异如下：

| 事件 | `hostId = null` | 显式 `hostId` |
| --- | --- | --- |
| `session.summary` | 进入本机会话列表 | 通过 `receivePrepared(summary, hostId)` 或会话自身的主机归属处理 |
| `projects.changed` | `setAll(projects, null)` | `setAll(projects, hostId)`，只替换该主机项目 |
| `agent.status` | `useAgentsStore.setOne` | `hostAgentChanged(hostId, status)` |
| `agent.removed` | `useAgentsStore.remove` | `hostAgentRemoved(hostId, agentId)` |
| `agent.options` | `receiveAgentOptions(options, null)` | `receiveAgentOptions(options, hostId)` |
| `routine.*` / `bot.*` / `task.*` | 写入本机对应 Store | 以 `hostId` 为键写入主机分区 |
| `idleRelease.changed` | `receive(null, state)` | `receive(hostId, state)` |
| `session.removed` | 清理本地映射 | 额外调用 `forgetSessionHost(sessionId)` |
| `settings.open` | 打开本机设置目录行 | 交给该主机自己的设置界面 |
| `providers.changed` | `receiveProvidersChanged(null)` | 不进入本机提供方刷新分支 |

`session.patches` 不携带 `hostId` 参数，因为补丁批次本身带有 `sessionId`，会话到主机的归属由 `sessionHost` / `hostOfPath` 推导。这也是为什么删除会话时必须同步清理主机映射，否则后续补丁会找不到归属。

**章节来源**
- [bootstrap.ts:130-290](file://src/renderer/src/app/bootstrap.ts#L130-L290)
- [host.ts:1-65](file://src/renderer/src/lib/host.ts#L1-L65)
- [sessions.ts:1084-1092](file://src/renderer/src/stores/sessions.ts#L1084-L1092)

### host-scope、host-switch 与 hostAt 的真实边界

仓库保留了 `host-scope.ts` 与 `host-switch.ts`，作为“主机作用域”和“主机切换”的模块边界；`hosts.ts` 保存主机清单与元数据。它们与 `connection.ts` 一起构成多主机能力的外围。

但在当前 `lib/host.ts` 的实现中，传输层已经收敛为单主机：

- `hostAt(hostId, method, params)` 忽略 `hostId`，直接调用 `host(method, params)`；
- `sessionHost`、`attachmentHost`、`artifactHost`、`routineHost`、`taskHost`、`botHost` 等映射函数恒返回 `null`；
- `learnSessionHosts`、`learnArtifactHost`、`learnAttachmentHost`、`forgetSessionHost` 等学习/遗忘函数是空实现；
- `toHost` / `fromHost` 不做任何路由转换。

因此，本构建中“多 Host 隔离”主要体现为**数据形状与契约**：各 Store 的接收函数接受 `hostId`，事件负载携带 `hostId`，项目与会话的归属可以从路径推导；但真正的跨主机传输与分区保存在当前构建中并未启用。阅读代码时不应把 `hostAt` 理解为“已经按 hostId 路由”，而应把它视为未来多主机接入的兼容层。

**章节来源**
- [host.ts:1-65](file://src/renderer/src/lib/host.ts#L1-L65)
- [host-scope.ts](file://src/renderer/src/stores/host-scope.ts)
- [host-switch.ts](file://src/renderer/src/stores/host-switch.ts)
- [hosts.ts](file://src/renderer/src/stores/hosts.ts)
- [connection.ts](file://src/renderer/src/stores/connection.ts)

### 切换 Host 时需要重建的 Store

连接状态由 `connection.ts` 的 `agentHost` 字段表示。`bootstrap()` 订阅 `agents.onConnection`，在状态变化时执行不同的重建动作：

- `resuming`：Host 仍保留会话，直接返回，不重新读取；
- 非 `connected`：标记断线，清空本机会话浏览器标签；
- 从断线恢复为 `connected`：先重新打开浏览器标签，再执行 `removeEmptySessions`、`loadHostState`、`artifactsChanged`、`refreshHostPlugins`、`marketPluginsChanged`、`suggestionsHostOpened`、`inboxHostOpened`、`hostRestarted`、`rewatchAll` 与 `showFront`。

`loadHostState()` 本身会重建：`idle-release` 重新加载、Artifacts 刷新、项目列表、会话列表、定时任务、Bot、任务、Agent 选项、Agent 列表与模型提供方。`refreshHostPlugins` 会重新加载插件命令、角色、表面与引用。也就是说，切换/重连后需要重建的是“与 Host 数据相关的 Store”，而布局、宽度、浮层等纯 UI Store 不重建；它们只通过 `showFront` 与 `rewatchAll` 重新对齐。

```mermaid
stateDiagram-v2
    [*] --> connecting
    connecting --> connected
    connected --> resuming : "断线但保留会话"
    resuming --> connected
    connected --> failed
    failed --> connected : "restart 或 reload"
```

**图表来源**
- [bootstrap.ts:455-520](file://src/renderer/src/app/bootstrap.ts#L455-L520)
- [bootstrap.ts:330-360](file://src/renderer/src/app/bootstrap.ts#L330-L360)
- [connection.ts](file://src/renderer/src/stores/connection.ts)

### 隔离契约测试

`artifacts-isolation.test.ts` 与 `media-grants.test.ts` 是隔离契约的可执行文档：

- Artifacts 隔离测试关注同一 Artifact 标识在不同主机上下文下不会互相覆盖，查看器状态、选取状态与保留状态不会串台；
- 媒体授权测试关注会话删除、摘要更新与补丁到达时，媒体授权与预览缓存按会话失效，不会把某个会话的授权泄漏给另一个会话或另一个主机。

结合 `bootstrap.ts` 的清理顺序可以看到这些契约的运行时落点：`session.removed` 同时调用 `forgetSessionMedia` 与 `invalidateFilePreviewCache`，摘要到达时调用 `invalidateMediaForSession`。新增按会话缓存时，应仿照这两个测试的断言方式，覆盖“跨主机不串、删除后不留”。

**章节来源**
- [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [media-grants.test.ts](file://src/renderer/src/stores/media-grants.test.ts)
- [bootstrap.ts:158-172](file://src/renderer/src/app/bootstrap.ts#L158-L172)
- [grants.ts](file://src/renderer/src/features/session/media/grants.ts)

## 生命周期与清理

`session.removed` 是渲染层最关键的联合清理点。它不是一个 Store 的私有事件，而是会话在多个 Store 中的“拆除通知”。

```mermaid
flowchart LR
    Removed["session.removed"] --> Cancel["cancelPendingSummary"]
    Removed --> Inbox["forgetInboxSession"]
    Removed --> Viewers["forgetViewers"]
    Removed --> Tabs["forgetSessionBrowserTabs"]
    Removed --> Media["forgetSessionMedia"]
    Removed --> Preview["invalidateFilePreviewCache"]
    Removed --> Model["preparedRemoved / sessionRemoved"]
    Removed --> HostMap["forgetSessionHost"]
```

**图表来源**
- [bootstrap.ts:158-172](file://src/renderer/src/app/bootstrap.ts#L158-L172)
- [frame-batch.ts:76-85](file://src/renderer/src/stores/frame-batch.ts#L76-L85)
- [actions.ts](file://src/renderer/src/app/actions.ts)

各清理函数的职责如下：

| 清理动作 | 所在模块 | 作用 |
| --- | --- | --- |
| `cancelPendingSummary` | frame-batch | 取消该会话尚未提交的摘要与回合结束回调，防止删除后旧摘要回写。 |
| `forgetInboxSession` | features/overview | 清掉收件箱中该会话的观察状态与建议。 |
| `forgetViewers` | viewers | 清掉该会话的查看者列表。 |
| `forgetSessionBrowserTabs` | session-browser-tabs | 清掉该会话的内嵌浏览器标签。 |
| `forgetSessionMedia` | features/session/media/grants | 撤销该会话的媒体授权与缓存。 |
| `invalidateFilePreviewCache` | features/files/file-hover-cache | 让该会话的文件预览缓存失效。 |
| `preparedRemoved` / `sessionRemoved` | features/session/new-session/prepared、app/actions | 区分“预备会话”与普通会话，后者从布局与会话模型中移除。 |
| `forgetSessionHost` | lib/host | 删除其他主机会话的主机映射；本机会话不需要。 |

> 注意：`sessionRemoved` 是视图与会话层的聚合入口；线程副本的清理由 `threads.forgetSession` 负责。`bootstrap.ts` 只负责在 `session.removed` 分支按顺序调用这些入口，而不把清理逻辑散落到各组件。

为什么必须集中处理？因为任何一个引用遗漏都会造成悬挂状态：

- 挂起摘要若不清，会在删除后把旧摘要写回 `sessions.byId`，形成“幽灵会话”；
- 查看者、标签、媒体授权与文件预览缓存都以 `sessionId` 为键，不清就会随会话数量增长而泄漏；
- 布局中的会话若不通过 `sessionRemoved` 移除，`view` 会继续显示一个不存在的会话；
- 主机映射若不清，后续补丁或附件请求会路由到错误的 Host。

`preparedRemoved` 的存在还说明了一个边界：预备会话在第一条消息之前属于“新会话”流程，不能走普通会话的删除语义，否则会把正在创建的新会话误删。

**章节来源**
- [bootstrap.ts:158-172](file://src/renderer/src/app/bootstrap.ts#L158-L172)
- [frame-batch.ts:76-85](file://src/renderer/src/stores/frame-batch.ts#L76-L85)
- [actions.ts](file://src/renderer/src/app/actions.ts)
- [viewers.ts](file://src/renderer/src/stores/viewers.ts)
- [session-browser-tabs.ts](file://src/renderer/src/stores/session-browser-tabs.ts)
- [file-hover-cache.ts](file://src/renderer/src/features/files/file-hover-cache.ts)
- [use-inbox-requests.ts](file://src/renderer/src/features/overview/use-inbox-requests.ts)

与此相关的还有 `session.returned`：它调用 `takeReturnedMessages(sessionId, hostId)`，把“返回的消息”重新并入会话，而不是当作新会话处理。`session.viewers` 与 `browser.tabs` 则在会话存活期间持续更新，不涉及清理。

## 性能与排障

### 常见症状与处理

| 症状 | 常见原因 | 处理方式 |
| --- | --- | --- |
| 整个会话列表在单条心跳后重渲染 | 直接替换 `byId` 或让 selector 返回新数组 | 使用 `upsertMany` 单条写入；选择器返回 `runningByHostKey` 等稳定键；列表用 `useSameList`。 |
| 后台多个 Agent 输出时主线程抖动 | 每个补丁都触发一次 rAF 或 Store 写入 | 依赖 `receiveBatch` 的合批与 `BACKGROUND_FLUSH_MS`；不要绕过 `frame-batch` 直接写线程副本。 |
| 流式输出时摘要“跳回旧状态” | 删除/归档后旧摘要回写 | 在删除、归档、整表覆盖前调用 `cancelPendingSummary` / `cancelPendingSummariesWhere`。 |
| 长会话内存持续增长 | 后台副本与历史分页无上限 | 依赖 `dropUnwatched` 的 280 条目阈值与 LRU；必要时缩短观看集合。 |
| 切换会话后补丁延迟 | 后台会话走 300ms 定时器 | 分屏内会话会被 `pinned`，`scheduleFlushFor` 自动切换到帧通道；确认布局已上报。 |
| 页面隐藏后恢复，界面短暂空白 | rAF 被暂停 | `frame-batch` 在页面恢复可见时立即冲刷积压帧。 |
| 删除会话后仍看到查看者/标签 | 清理函数遗漏 | 检查 `session.removed` 分支是否覆盖所有按 `sessionId` 建键的 Store。 |
| 升级后旧 Store 形状导致异常 | 持久化状态未迁移 | 检查 `settings` 与持久化辅助模块的版本迁移；不要假设 Store 形状跨版本稳定。 |

**章节来源**
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [threads.ts:767-832](file://src/renderer/src/stores/threads.ts#L767-L832)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [sessions.ts:784-875](file://src/renderer/src/stores/sessions.ts#L784-L875)

### 整对象替换与选择器陷阱

最常见的性能问题不是“Store 太大”，而是“替换了整个对象却没有必要”。`sessions.setAll` 会整体替换 `byId`，因此挂在旧对象上的 `WeakMap` 索引会失效，所有依赖派生索引的选择器都会重算。批量加载时这是合理的；单条更新时应走 `upsertMany`，让 `updateIndexForUpsert` 尽量保持未受影响的数组引用。

第二个陷阱是 selector 返回新对象。例如在 selector 内做 `Object.values(byId).filter(...)`，每次 Store 更新都会得到新数组，组件必然重渲染。正确做法是使用模块导出的派生函数，或订阅稳定的字符串键（如 `runningByHostKey`）与稳定数组（如 `activeBrowserIdsOf`）。

第三个陷阱是把“本地 UI 状态”和“Host 状态”混在一个 Store。宽度、展开状态的变化频率很高，如果与会话列表放在一起，会让会话组件跟着重渲染。按领域拆分 Store 的首要目的就是隔离这种高频低价值更新。

**章节来源**
- [sessions.ts:466-575](file://src/renderer/src/stores/sessions.ts#L466-L575)
- [sessions.ts:600-758](file://src/renderer/src/stores/sessions.ts#L600-L758)
- [use-same-list.ts](file://src/renderer/src/lib/use-same-list.ts)

### 事件风暴下的批处理

事件风暴来自两个方向：多个 Agent 同时流式输出，以及大量工具事件与摘要事件交错。渲染层的应对是分层的：

- 线程补丁先按会话合并，序号连续才拼接，超过上限直接转为快照；
- 后台会话不参与每帧刷新，改用 300ms 定时器；
- 摘要按会话去重，只保留最新值，但保留回合结束回调；
- 提交顺序固定为“线程补丁 → 摘要 → 回合结束副作用”，避免跨 Store 撕裂；
- 页面隐藏时暂停 rAF，恢复时统一冲刷。

这套机制的目标不是“不丢事件”，而是“在丢事件时能通过快照恢复”。因此 `resync` 不是错误路径，而是正常的降级路径。

**章节来源**
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [thread.ts](file://src/shared/thread.ts)

### 卸载与泄漏

Store 本身是模块级单例，不会随组件卸载而消失；会泄漏的是“模块级 Map/Set/数组”和“订阅”。线程 Store 在 `clearSessionBuffers` 中清理 `pending`、`fresh`、`sending`、`resync` 与排队批次，在 `forgetSession` 中清理副本；`dropUnwatched` 在淘汰副本时也会调用 `clearSessionBuffers`。`session.removed` 则清理其他 Store 中按会话建键的缓存。

组件侧订阅必须在卸载时取消。`bootstrap.ts` 中的 `useViewStore.subscribe` 与 `useBotsStore.subscribe` 是应用级订阅，生命周期与窗口一致；`import.meta.hot.dispose` 则负责在热更新时取消 A 股变更订阅，避免开发期重复注册。组件内使用 `useStore(selector)` 时由 Zustand 自动管理订阅；如果手写 `subscribe`，应返回并调用取消函数。

**章节来源**
- [threads.ts:712-725](file://src/renderer/src/stores/threads.ts#L712-L725)
- [threads.ts:834-888](file://src/renderer/src/stores/threads.ts#L834-L888)
- [bootstrap.ts:522-570](file://src/renderer/src/app/bootstrap.ts#L522-L570)
- [bootstrap.ts:477-490](file://src/renderer/src/app/bootstrap.ts#L477-L490)

### DevTools 中的观察实践

- 用 `useXxxStore.getState()` 在控制台取快照，比较操作前后的 `byId`、`replicas` 引用是否变化；引用未变说明写入被早退。
- 用 `useXxxStore.subscribe(selector, callback)` 只监听关心的切片，打印旧值与新值，定位“谁在写”。
- 在 React Profiler 中按组件查看重渲染原因；如果某个列表在单条心跳后重渲染，优先检查 selector 是否返回新数组。
- 观察 `replicas` 的键数量与每个副本的 `state.order.length`，判断是否触发 `dropUnwatched` 的 280 条目阈值。
- 观察 `sessions.byId` 的键数量与 `loaded`、`error`，区分“加载失败”与“列表为空”。
- 若启用了 Zustand 的 devtools 中间件，可用时间旅行回放状态变化；未启用时，`subscribe` 日志同样能定位事件来源。

**章节来源**
- [sessions.ts:784-875](file://src/renderer/src/stores/sessions.ts#L784-L875)
- [threads.ts:83-120](file://src/renderer/src/stores/threads.ts#L83-L120)
- [debug.ts](file://src/renderer/src/stores/debug.ts)

## 新增 Store 的规范

新增一个 Store 时，建议遵循以下约定，以保持与现有代码的可预测性一致。

| 约定 | 要求 |
| --- | --- |
| 文件位置 | 放在 `src/renderer/src/stores/`，使用 kebab-case 文件名；测试放在同目录的 `*.test.ts`。 |
| Store 命名 | 使用 `useXxxStore`，通过 `create<XxxStore>()(...)` 创建；接口名使用 `XxxStore`。 |
| 领域动作 | 在模块顶层导出领域动作函数，例如 `receiveXxx`、`upsertXxx`、`applyXxx`、`removeXxx`、`xxxChanged`，让 `bootstrap.ts` 无需 React 即可调用。 |
| 事件接收 | 如果事件可能来自其他主机，接收函数必须接受 `hostId` 参数，并按 `hostId` 分区保存；本机事件使用 `null`。 |
| 选择器 | 导出纯函数选择器，返回原始值或稳定引用；避免在 selector 内创建新对象/数组；必要时提供 `useSameList` 包装。 |
| 合帧 | 如果写入频率高（流式、心跳、批量事件），接入 `frame-batch` 的 `registerThreadFrameFlush` 或 `registerSummaryFrameHandlers`，不要自行调度 `requestAnimationFrame`。 |
| 清理 | 提供 `forgetXxx` / `clearXxx`，并在 `bootstrap.ts` 的 `session.removed` 或主机重连路径中调用；按 `sessionId` 建键的缓存必须可清理。 |
| 幂等 | 写入前做结构化比较或早退；乐观写入必须可回滚，并用令牌/快照防止旧回调覆盖新状态。 |
| 测试 | 在 `*.test.ts` 中断言：同一输入重复写入不改变引用；不同 `hostId` 不串台；删除后缓存与订阅被清理；批量写入只产生一次提交。 |
| 边界 | 不在 Store 内直接写另一个 Store；跨领域协调放在 `bootstrap.ts` 或专门的编排模块。 |

参考现有实现：`sessions.ts` 展示了派生索引与结构化相等，`threads.ts` 展示了观看集合、队列上限与缓冲清理，`frame-batch.ts` 展示了跨 Store 的提交顺序，`artifacts-isolation.test.ts` 与 `media-grants.test.ts` 展示了隔离契约的断言方式。

**章节来源**
- [sessions.ts:784-985](file://src/renderer/src/stores/sessions.ts#L784-L985)
- [threads.ts:83-120](file://src/renderer/src/stores/threads.ts#L83-L120)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)
- [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [media-grants.test.ts](file://src/renderer/src/stores/media-grants.test.ts)

### A 股 Store 的特殊约定

`stocks` 与 `stock-memory` 服务于 A 股研究场景：股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等都以本地 JSON/Markdown 文件为数据源，位于工作区根目录或用户数据目录，不存在远端服务。渲染层通过 `window.kettu.ashareStocks.onChanged` 接收外部变更，再调用 `applyExternalChange` 写入 Store；项目列表变化时会节流刷新股票档案，设置加载完成后初始化股票数据。

`stock-memory` 保存跨会话的股票记忆与身位、会话阶段等上下文。涉及研究论点、研究摘要与交易预案的输出仅为研究记录，不构成投资建议。新增 A 股相关 Store 时，应继续遵循“本地文件 + 事件同步”的模式，不引入远端依赖。

**章节来源**
- [bootstrap.ts:477-520](file://src/renderer/src/app/bootstrap.ts#L477-L520)
- [stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [stock-memory.ts](file://src/renderer/src/stores/stock-memory.ts)

## 小结

渲染层的数据流可以概括为：Host 是事实源，`bootstrap.onHostEvent` 是唯一事件入口，按领域拆分的 Zustand Store 是可渲染副本，`frame-batch` 是跨 Store 的提交调度器，`sessions`/`threads` 的派生索引与观看集合控制重渲染与内存，`session.removed` 是集中清理点。

“一个领域一个 Store”换来了订阅隔离与可测试性，代价是跨领域协调必须显式写在组合根；多 Host 能力在当前构建中保留为数据形状与模块边界，`hostAt` 与主机映射函数尚未真正路由；线程副本与缓存通过明确的上限和降级路径保证事件风暴下的可用性。新增 Store 时，只要遵守命名、事件接收、选择器、合帧与清理这五条约定，就能融入现有数据流而不会制造新的悬挂引用或全局重渲染。

**章节来源**
- [bootstrap.ts:1-606](file://src/renderer/src/app/bootstrap.ts#L1-L606)
- [sessions.ts:784-985](file://src/renderer/src/stores/sessions.ts#L784-L985)
- [threads.ts:527-611](file://src/renderer/src/stores/threads.ts#L527-L611)
- [frame-batch.ts:1-124](file://src/renderer/src/stores/frame-batch.ts#L1-L124)