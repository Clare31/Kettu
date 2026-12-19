# Host 控制消息与跨 Host 调度（host-control / host-dispatch / host-load）

<cite>
**本文引用的文件**
- [host-control.ts](file://src/shared/host-control.ts)
- [host-dispatch.ts](file://src/shared/host-dispatch.ts)
- [host-load.ts](file://src/shared/host-load.ts)
- [host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [idle-release.ts](file://src/shared/idle-release.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [utility-host.ts](file://src/main/utility-host.ts)
- [restart-policy.ts](file://src/main/restart-policy.ts)
- [agent-host.ts（Main）](file://src/main/agent-host.ts)
- [start.ts（Agent Host）](file://src/agent-host/start.ts)
- [index.ts（Agent Host 入口）](file://src/agent-host/index.ts)
- [host.ts（Agent Host 实例）](file://src/agent-host/host.ts)
- [driver.ts（HostedContext）](file://src/agent-host/driver.ts)
</cite>

## 目录

1. [引言](#1-引言)
2. [契约在系统架构中的位置](#2-契约在系统架构中的位置)
3. [MainToHost 逐项说明](#3-maintohost-逐项说明)
4. [HostToMain 的方向与配对规则](#4-hosttomain-的方向与配对规则)
5. [生命周期编排：UtilityHost](#5-生命周期编排utilityhost)
6. [跨 Host 调度：host-dispatch](#6-跨-host-调度host-dispatch)
7. [负载、空闲释放与请求时限](#7-负载空闲释放与请求时限)
8. [安全、脱敏与运行时校验](#8-安全脱敏与运行时校验)
9. [完整扩展示例](#9-完整扩展示例)
10. [常见排障](#10-常见排障)
11. [结论](#11-结论)

## 1. 引言

本文件描述的是 **Main 与 Agent Host 之间的控制平面契约**，即 `src/shared/host-control.ts` 中定义的 `MainToHost` / `HostToMain` 两个联合类型，以及围绕它们的监督、握手、请求应答、跨 Host 调度与限额规则。

需要先澄清一个容易混淆的边界：

- **控制平面**：Main 的监管器通过 Electron 的 `utilityProcess` 向 Agent Host 子进程投递消息，Host 用同一父端口回复。这些消息包括启动参数、密钥下发、环境通知、宿主生命周期事件，以及少量"Main 请 Host 代查"的请求。它们是**进程监管与宿主级消息**，不是 Renderer 可以直接调用的 Host 方法。
- **窗口数据面**：Renderer 通过窗口的 `MessagePort` 调用 `HostMethod`（`sessions.*`、`projects.*`、`files.*` 等）。`host-request-limits.ts` 约束的正是这一层每个方法的等待时限。

控制平面只负责"把进程拉起来、把状态喂给它、把少量宿主级问题问清楚"；真正的业务数据流走窗口端口。理解这一点，才能正确理解 `requestId` / `callId` 的配对规则，以及为什么很多控制消息**没有**错误应答。

**章节源码**
- [host-control.ts:53-157](file://src/shared/host-control.ts#L53-L157)
- [host-control.ts:265-403](file://src/shared/host-control.ts#L265-L403)
- [host-request-limits.ts:1-11](file://src/shared/host-request-limits.ts#L1-L11)
- [utility-host.ts:31-62](file://src/main/utility-host.ts#L31-L62)

## 2. 契约在系统架构中的位置

Main 侧的 `AgentHost` 类持有一个 `UtilityHost<MainToHost, HostToMain>` 实例，负责 fork 子进程、投递 `host:init`、等待 `host:ready`、向窗口分发端口，并在崩溃时按退避策略重启。Host 侧的入口文件 `src/agent-host/index.ts` 把 Electron 的父端口与 `MessagePort` 适配成 `ControlChannel` / `PortChannel`，再交给 `startAgentHost()` 组装成 Host 实例。

```mermaid
graph TB
    subgraph "Main 主进程"
        AH["AgentHost 监管器<br/>main/agent-host.ts"]
        UH["UtilityHost<br/>utility-host.ts"]
        RP["RestartPolicy<br/>restart-policy.ts"]
        DISP["跨 Host 调度契约<br/>host-dispatch.ts"]
    end
    subgraph "Agent Host 工具进程"
        IDX["入口 index.ts<br/>父端口与端口适配"]
        START["start.ts<br/>MainToHost 分发"]
        HOST["AgentHost 实例<br/>host.ts"]
        WORKERS["线程 Worker<br/>thread / usage"]
    end
    subgraph "窗口"
        PRE["preload 端口桥"]
        REN["renderer"]
    end
    AH --> UH
    UH --> RP
    UH -->|"host:init 与 startMessages"| START
    IDX --> START
    START --> HOST
    HOST --> WORKERS
    HOST -->|"host:ready、事件、Host 发起的请求"| UH
    UH -->|"agent-host:port / agent-host:reset"| PRE
    PRE --> REN
    AH --> DISP
```

**图表源码**
- [agent-host.ts:453-504](file://src/main/agent-host.ts#L453-L504)
- [utility-host.ts:100-163](file://src/main/utility-host.ts#L100-L163)
- [utility-host.ts:326-354](file://src/main/utility-host.ts#L326-L354)
- [index.ts:1-51](file://src/agent-host/index.ts#L1-L51)
- [start.ts:44-110](file://src/agent-host/start.ts#L44-L110)

三个文件的分工可以概括为：

| 文件 | 职责 | 关键点 |
|---|---|---|
| `src/shared/host-control.ts` | 定义两个方向的全部消息形状 | `MainToHost` 是 Main 写入 Host 的消息并集；`HostToMain` 是 Host 回写 Main 的消息并集 |
| `src/shared/host-dispatch.ts` | 定义跨 Host 的目标、桥接调用、应答与事件类型 | 只描述"目标是谁、能问什么、失败怎么表达"，不包含进程监管 |
| `src/shared/host-load.ts` | 定义被观察时才读取的整机负载结构 | 租约、读取间隔、阈值、不可信报文的校验函数 |
| `src/shared/host-request-limits.ts` | 定义窗口调用 HostMethod 的等待上限 | 30 秒、120 秒、无限三种档位，外加少量特例 |

**章节源码**
- [host-control.ts:53-157](file://src/shared/host-control.ts#L53-L157)
- [host-control.ts:265-403](file://src/shared/host-control.ts#L265-L403)
- [host-dispatch.ts:9-47](file://src/shared/host-dispatch.ts#L9-L47)
- [host-load.ts:5-18](file://src/shared/host-load.ts#L5-L18)
- [host-request-limits.ts:3-11](file://src/shared/host-request-limits.ts#L3-L11)

## 3. MainToHost 逐项说明

`MainToHost` 是 Main 写入 Host 的消息全集，按用途分为四组：**启动与连接**、**设置与密钥**、**请求—应答**、**环境通知**。它不包含 Renderer 可调用的业务方法。

### 3.1 启动与连接

#### host:init

`host:init` 是唯一的启动消息，必须在任何其他需要 Host 实例的消息之前到达。Host 侧对它有两道硬约束：**重复到达直接忽略并记警告**；**在它之前到达的实例级消息会被丢弃并记警告**。

| 字段 | 类型 | 含义与约束 |
|---|---|---|
| `userDataPath` | `string` | 用户数据根目录。Host 的数据库、日志、制品等状态都在其下；开发模式下还派生 `harnesses` 子目录，与正式安装隔离 |
| `appVersion` | `string` | 应用版本，用于日志、展示与协议兼容判断 |
| `platform` | `Platform` | 运行平台，决定路径形态与平台分支 |
| `isPackaged` | `boolean` | 是否打包运行。开发模式下 `fakeAgentPath` 有默认值、可开启流量镜像，并使用独立的 harness 目录 |
| `nodeRuntime` | `{ command, env }` | 供 Host 启动需要用户 Node.js 的组件（如会话路由器）时使用的命令与环境变量 |
| `fakeAgentPath` | `string \| null` | 假 Agent 入口。开发模式默认指向仓库内 `tools/fake-agent/main.ts`；打包后仅当环境变量显式指定时存在，否则为 `null` |
| `threadWorkerPath` | `string` | 线程存储 Worker 的入口路径，Host 用它构造 `Worker` |
| `usageWorkerPath` | `string` | 用量统计 Worker 的入口路径 |
| `sessionRouterPath` | `string` | 会话路由器入口。Main 传入的是**解包后的路径**，因为用户的 Node.js 无法读取 `app.asar` 内部 |
| `mcpBridgePath` | `string \| null`（可选） | MCP 桥接可执行文件。打包时位于 `resources/helpers`，开发时位于 `out/helpers` |
| `mcpCommandPath` | `string \| null`（可选） | MCP 命令相关的可选辅助路径 |
| `settings` | `HostSettings` | 初始设置快照。后续变更通过 `host:settings` 整体推送 |
| `userAgent` | `string`（可选） | 网络请求标识，桌面端形如 `Kettu/版本 (平台; 架构)` |
| `canResolveSystemProxy` | `boolean`（可选） | 声明 Main 是否具备解析系统代理的能力；为真时 Host 才能可靠地发起 `host:resolve-proxy` |
| `hasMainBrowser` | `boolean`（可选） | 声明 Main 是否具备主浏览器能力；桌面端启动时固定为 `true` |
| `isDesktopApp` | `boolean`（可选） | 是否为桌面应用形态；桌面端固定为 `true` |

当前控制消息**不包含任何 CLI 宿主 bundle 路径**。Main 构造 `host:init` 时只放入上述字段，`startAgentHost()` 也只把 `sessionRouterPath`、`mcpBridgePath`、`mcpCommandPath` 等实际使用的路径传给 `AgentHost.start()`；`HostOptions`、`HostedContext` 与 `AgentManager` 都不再接收或传递此类 bundle 路径。构造初始化消息或读取 `host:init` 时，不应再按旧契约添加或访问这个已移除的字段。

**顺序约束**：

1. `host:init` 必须最先投递，且只受理一次。
2. `UtilityHost` 在投递 `host:init` 之后，会紧接着投递 `startMessages()` 给出的启动状态（见 3.2 与 3.4）。
3. 在 `host:init` 之前到达的 `host:settings`、`host:market-keys` 等会等待 Host 实例出现；端口类消息（`host:connect`、`host:plugin-port`）则会在没有 Host 实例时**直接关闭端口**。
4. `host:init` 失败会让 Host 进程以退出码 1 结束，由 Main 的监管器按退避策略重启。

`host:init` 的实际构造与消费位置分别在 Main 的初始化消息工厂和 Host 的 `init()` 函数中；后者把参数映射为 `AgentHost.start()` 的选项，并在开发模式下补上独立的 harness 目录。

**章节源码**
- [host-control.ts:53-72](file://src/shared/host-control.ts#L53-L72)
- [agent-host.ts:453-475](file://src/main/agent-host.ts#L453-L475)
- [start.ts:49-84](file://src/agent-host/start.ts#L49-L84)
- [driver.ts:88-107](file://src/agent-host/driver.ts#L88-L107)
- [host.ts:1977-1992](file://src/agent-host/host.ts#L1977-L1992)

#### host:connect

`host:connect` 把一条窗口的 `MessagePort` 交给 Host，并声明该端口属于哪个窗口、只接收哪些事件。

| 字段 | 类型 | 含义 |
|---|---|---|
| `windowId` | `number` | 窗口标识。由 `BrowserWindow.fromWebContents(...).id` 得出；Main 自用的"刘海岛"端口用 `-1` |
| `events` | `readonly string[]`（可选） | 事件过滤集合。缺省表示接收全部事件；数组中的非字符串项会被过滤掉 |

投递方式比较特殊：消息本体走父端口，端口本身作为 transferable 一并传递。Host 入口在把消息交给通用分发器之前就拦截了它，先取出端口再调用 `host.connect(port, events, windowId)`。`events` 只影响该端口后续收到的 `HostEvent`，不影响控制平面的其他消息。

**重连语义**：每次 `connect` 都创建新的 `MessageChannelMain`，窗口拿到新的 port2，Host 拿到 port1。窗口重载后必须重新发起连接请求，不能复用旧端口；旧端口在 Host 崩溃或主动撤销时会被重置事件通知。

**章节源码**
- [host-control.ts:73](file://src/shared/host-control.ts#L73)
- [agent-host.ts:495-497](file://src/main/agent-host.ts#L495-L497)
- [agent-host.ts:545-556](file://src/main/agent-host.ts#L545-L556)
- [index.ts:39-49](file://src/agent-host/index.ts#L39-L49)
- [start.ts:425-434](file://src/agent-host/start.ts#L425-L434)
- [utility-host.ts:326-343](file://src/main/utility-host.ts#L326-L343)

### 3.2 设置与密钥

#### host:settings

整份 `HostSettings` 的替换式推送，用于设置变更后的同步。它不是增量补丁；Host 收到后以新快照整体替换。启动时的初始值来自 `host:init.settings`，因此 `host:settings` 只承担"运行中变更"。

#### host:market-keys

按来源分发的密钥与凭据集合。它一次推送整份密钥库，Host 侧整体替换；Host 重启时由 `startMessages()` 自动重放。

| 字段 | 类型 | 来源/含义 |
|---|---|---|
| `values` | `Record<string, Record<string, string>>` | Marketplace 的键值库，按服务分组 |
| `oauth` | `Record<string, string>`（可选） | OAuth 相关令牌，按服务标识 |
| `agentEnv` | `Record<string, Record<string, string>>`（可选） | 各 Agent 的环境变量注入值 |
| `pluginSecrets` | `Record<string, Record<string, string>>`（可选） | 各插件的密钥 |
| `botWebhookSecrets` | `Record<string, string>`（可选） | Bot Webhook 密钥，按条目 |
| `botChannelSecrets` | `Record<string, Record<string, string>>`（可选） | Bot 渠道密钥，按连接分组 |
| `providerKeys` | `Record<string, string>`（可选） | 模型服务商密钥，按服务商标识 |
| `providerKeysPlainText` | `boolean`（可选） | 声明 `providerKeys` 是否为明文形式，供 Host 按同一编码处理 |
| `backupKey` | `string`（可选） | MCP 密钥库的备份/封存密钥 |

这些字段只经控制通道从 Main 流向 Host，**不经过 Renderer**，也不应出现在日志里。Host 侧对格式不正确的整条消息会记警告并忽略；`providerKeys`、Webhook 与渠道密钥中的非字符串值会被过滤掉。

A 股相关数据（股票档案、板块、概念、交易预案、研究论点、研究摘要）由 Host 侧的 A 股工具调用读写，均落在工作区根目录或用户数据目录下的本地 JSON / Markdown 文件中，不存在远端服务。相关研究输出**不构成投资建议**。

**章节源码**
- [host-control.ts:74-86](file://src/shared/host-control.ts#L74-L86)
- [agent-host.ts:476-494](file://src/main/agent-host.ts#L476-L494)
- [start.ts:143-159](file://src/agent-host/start.ts#L143-L159)
- [host.ts:4803-4870](file://src/agent-host/host.ts#L4803-L4870)

### 3.3 请求—应答族

控制平面里的"请求—应答"分成两个方向，用不同的关联字段：

- Main 向 Host 提问，Host 用**同一个 `requestId`** 在对应的 `host:*` 消息里回答。
- Host 向 Main 提问，Main 用**同一个 `callId`** 在对应的 `*-result` 消息里回答。

#### Main 发起、Host 应答

| 请求（MainToHost） | 应答（HostToMain） | 用途与要点 |
|---|---|---|
| `host:busy-request { requestId }` | `host:busy { requestId, sessions }` | 查询正在工作的会话清单及后台工作量。Main 侧超时后返回空数组 |
| `host:external-mcp-status-request { requestId, rotateToken? }` | `host:external-mcp-status { requestId, status }` | 查询外部 MCP 状态；`rotateToken` 要求顺带轮换令牌 |
| `host:grant { requestId, grants }` | `host:granted { requestId }` | 把附件授权（路径与类型）交给 Host；Main 等到应答后才让 Renderer 看到授权，保证顺序。Host 侧会逐条校验 `grantId`/`path`/`kind` |
| `host:artifact-content-request { requestId, id, version }` | `host:artifact-content { requestId, result }` | 读取某个制品版本的清单与文件元数据；`version` 为 `null` 表示最新版 |
| `host:artifact-list-request { requestId }` | `host:artifact-list { requestId, result }` | 列出全部制品（含回收站） |
| `host:artifact-import-request { requestId, path, project }` | `host:artifact-import { requestId, result }` | 把用户选择的文件导入为制品 |
| `host:artifact-export-request { requestId, id, version, format, sheet?, results? }` | `host:artifact-export { requestId, result }` | 把指定版本转换为目标格式；表格类可指定工作表与计算结果 |
| `host:artifact-runtime { requestId, artifactId, message }` | `host:artifact-runtime-answer { requestId, answer }`（可多条，最后一条为结束） | 制品运行时消息通道；`artifactId` 必须匹配 `ARTIFACT_ID` 规则 |
| `host:artifact-runtime-cancel { requestId }` | 无独立应答 | 取消正在进行的运行时流；Main 侧删除回调后不再关心后续应答 |
| `host:browser-origin-ask { requestId, sessionId, origin }` | 先由 Host 展示，再由 `host:browser-origin-answer { requestId, decision }` 结束 | 新来源访问的确认流程，两端都可以给出最终决定 |
| `host:browser-waiting { callId, waiting }` | 无 | 告知某个浏览器调用正在等待新来源，使其自身的时限覆盖这段等待 |

#### Host 发起、Main 应答

| Host 的请求（HostToMain） | Main 的应答（MainToHost） | 用途 |
|---|---|---|
| `host:browser-call { callId, sessionId, tool, args, projectPath, allowTab? }` | `browser-result { callId, result?, error? }` | 请 Main 代为操作浏览器 |
| `host:trash-call { callId, paths }` | `trash-result { callId, error }` | 删除到回收站 |
| `host:reveal-path { callId, path, isDirectory }` | `reveal-path-result { callId, ok }` | 在文件管理器中显示路径 |
| `host:open-browser { callId, url }` | `open-browser-result { callId, ok }` | 用系统浏览器打开链接 |
| `host:resolve-proxy { callId, url }` | `proxy-result { callId, proxy }` | 请 Main 解析该地址应使用的代理 |
| `host:settings-call { callId, call }` | `settings-result { callId, answer }` | 读写设置。`call` 为读取或带补丁的变更；应答为快照或错误 |
| `host:ashare-call { callId, call }` | `ashare-result { callId, answer }` | A 股相关工具调用（股票档案、板块、概念、交易预案、研究论点等），应答类型来自 `ashare-stocks.ts`。相关研究输出均为本地文件，**不构成投资建议** |
| `host:plugin-secret { callId, pluginId, key, value }` | `plugin-secret-result { callId, error }` | 读写插件密钥 |
| `host:bot-webhook-secret { callId, entryId, value }` | `bot-webhook-secret-result { callId, error }` | 读写 Bot Webhook 密钥 |
| `host:bot-channel-secret { callId, connectionId, values }` | `bot-channel-secret-result { callId, error }` | 读写 Bot 渠道密钥 |
| `host:provider-key { callId, providerId, value }` | `provider-key-result { callId, error }` | 读写模型服务商密钥 |
| `host:decision-render { callId, target }` | `decision-render-result { callId, pngBase64, width?, height? }` | 渲染决策预览图；失败时 `pngBase64` 为 `null` |
| `host:file-access-probe { callId }` | `file-access-probe-result { callId, status }` | 探测磁盘访问权限状态 |
| `host:file-access-pick-copy { callId, sessionId, defaultPath, destDir }` | `file-access-pick-copy-result { callId, copied?, cancelled?, error? }` | 让用户选文件并复制到目标目录 |
| `host:file-access-copy-protected { callId, sourcePath, destDir }` | `file-access-copy-protected-result { callId, copiedPath, error? }` | 复制受保护文件 |
| `host:file-access-reopen { callId, sessionId, entryId, paths, access, source }` | `file-access-reopen-result { callId, ok, error? }` | 重新打开此前授权过的文件访问 |
| `host:mcp-install { callId, entries }` | `mcp-install-result { callId, error }` | 执行 MCP 安装 |
| `host:mcp-backup-key { callId }` | `mcp-backup-key-result { callId, error }` | 获取 MCP 备份密钥 |
| `host:browser-origin-decide { sessionId, requestId, decision }` | 由 `host:browser-origin-answer` 收尾 | Host 侧给出新来源决定 |

#### 只有请求、没有业务应答的通知

以下消息在 `MainToHost` 中出现，但不产生 `HostToMain` 的配对应答，属于"告知"或"命令"：

`host:power`（挂起/恢复）、`host:color-mode`（明暗模式）、`host:battery`（是否使用电池）、`host:log-level`（日志等级与详细记录）、`host:permission-answer`（通知栏里的"允许一次"）、`host:window-pace`（窗口补丁节流间隔）、`host:plugin-port`（转交插件 Host 端口）、`host:browser-handed-back`、`host:browser-tabs`、`host:browser-tabs-sync`、`host:shutdown`。

其中 `host:log-level` 直接在 Host 进程内设置日志模块，不要求 Host 实例已创建；`host:plugin-port` 与 `host:connect` 一样携带端口，由入口文件优先拦截。

**章节源码**
- [host-control.ts:87-157](file://src/shared/host-control.ts#L87-L157)
- [host-control.ts:265-403](file://src/shared/host-control.ts#L265-L403)
- [start.ts:160-424](file://src/agent-host/start.ts#L160-L424)
- [agent-host.ts:847-1305](file://src/main/agent-host.ts#L847-L1305)

### 3.4 环境通知

这类消息把 Main 观察到的环境变化同步给 Host，使其不必自己轮询：

| 消息 | 载荷 | 触发场景 |
|---|---|---|
| `host:power` | `state: 'suspend' \| 'resume'` | 系统睡眠/唤醒，供例程的调度计时器校正 |
| `host:color-mode` | `mode: 'light' \| 'dark'` | 系统或用户的明暗模式变化 |
| `host:battery` | `onBattery: boolean` | 是否切换到电池供电；Host 自己也会读，但 Windows 上依赖 Main 告知 |
| `host:log-level` | `level: 'debug' \| 'info'`、`verbose: boolean` | 设置中的日志等级与详细记录开关 |
| `host:permission-answer` | `sessionId`、`requestId`、`optionId` | 用户从通知直接"允许一次"，让 Host 按窗口同样的方式应答权限请求 |
| `host:window-pace` | `windowId`、`paceMs` | 每个桌面窗口的补丁节流间隔；Host 重启后 Main 会重放 |
| `host:shutdown` | 无 | 退出流程；Host 清理后回 `host:stopped` 再退出 |

启动时的环境状态由 `startMessages()` 一次性补发：Marketplace 密钥、明暗模式、已知电池状态、浏览器标签快照、各窗口的节流间隔。这解释了为什么 Host 重启后不需要 Renderer 重新推送这些信息。

**章节源码**
- [host-control.ts:111-157](file://src/shared/host-control.ts#L111-L157)
- [agent-host.ts:476-494](file://src/main/agent-host.ts#L476-L494)
- [start.ts:350-424](file://src/agent-host/start.ts#L350-L424)

## 4. HostToMain 的方向与配对规则

`HostToMain` 是 Host 写回 Main 的消息全集，主要承担三类职责：**生命周期信号**、**状态通知**、**需要 Main 代做的请求**。

### 4.1 生命周期信号

| 消息 | 含义 |
|---|---|
| `host:ready` | 握手完成。`UtilityHost` 只接受状态为 `starting` 时的这一条，收到后清掉就绪定时器、把状态置为 `ready`、给等待中的窗口分发端口 |
| `host:stopped` | 优雅退出前的最后一条。它把 `cleanStop` 置为真，随后的进程退出不会被当作崩溃 |
| `host:first-start` | 首次启动时上报已安装的 harness 列表 |
| `host:agent-processes` | 当前 Agent 子进程（`agentId`、`pid`、`startedAt`）快照 |

### 4.2 状态通知

- **会话事件**：`host:sessions-ended`、`host:artifacts-changed`、`host:seen`、`host:busy-changed`（附带运行/等待计数）、`host:routines-working`、`host:bot-work-working`。
- **活动快照**：`host:live-activity`，包含运行中、出错、已结束、限额与等待元信息。
- **注意力**：`host:attention` 是一个带判别字段的联合，覆盖权限请求、回合结束、错误、例程结束/暂停、套餐限额、任务需要你/任务结束等场景；可附带声音场景、允许一次的选项、请求详情与"是否在前台"。
- **提示**：`host:sound`、`host:badge`、`host:waiting`。
- **Marketplace/OAuth**：`host:market-oauth`。
- **插件**：`host:plugin-host`（请 Main 启停插件 Host）、`host:plugin-themes`、`host:plugin-state`（权限与标题快照）。
- **服务端口**：`host:service-port`，上报本机服务端口与外部端口。
- **浏览器与媒体**：`host:browser-turn-ended`、`host:browser-ask-answer`、`host:media-grant`、`host:media-revoke`。
- **MCP**：`host:mcp-install`、`host:mcp-backup-key`，等待 Main 的 `callId` 应答。

### 4.3 配对规则

配对不是靠全局 ID 空间，而是靠**按消息族分开的映射表**：

1. Main 为每一类请求维护独立的计数器与回调表。例如忙碌查询有 `busyRequests` 与 `nextBusyId`，制品内容有 `contentRequests` 与 `nextContentId`，导入、导出、列表、运行时各有一套。
2. Host 原样回传 `requestId`；Main 在自己的映射表中找到回调并删除条目。由于不同族的 ID 空间互不相交，即使数值相同也不会串线。
3. Host 发起的请求同理：Host 生成 `callId`，Main 在 `*-result` 中带回同一个 `callId`。
4. 浏览器相关消息会复用同一次调用的 `callId`（例如 `host:browser-waiting` 与 `browser-result`），以便 Main 调整这一次调用的等待上限。
5. 超时或发送失败时，Main 删除映射并用保守值完成 Promise，避免窗口永久等待；Host 不会重发，也不会主动补答。
6. 取消只有少数请求支持：制品运行时用 `host:artifact-runtime-cancel` 结束流；窗口节流用 `paceMs = 0` 清除；其余请求依靠超时兜底。

常见的 Main 侧等待上限包括：附件授权约 5 秒；制品内容、列表、导入约 10 秒；制品导出约 120 秒。忙碌查询由调用方传入超时。Host 退出时，`exited(clean)` 会把所有未完成请求用空数组、`failed`、`null` 或 `UNAVAILABLE` 等保守值完成并清空映射。

```mermaid
sequenceDiagram
    participant W as "窗口"
    participant M as "Main 监管器"
    participant S as "UtilityHost"
    participant H as "Agent Host"
    W->>M: "请求制品内容"
    M->>M: "分配 requestId，登记回调与定时器"
    M->>S: "post host:artifact-content-request"
    S->>H: "父端口转交"
    H->>H: "读取制品并校验参数"
    H-->>S: "host:artifact-content 带同一 requestId"
    S->>M: "receive() 分发"
    M->>M: "按 requestId 取回调并清定时器"
    M-->>W: "结果，或超时后的 failed"
```

**图表源码**
- [agent-host.ts:605-621](file://src/main/agent-host.ts#L605-L621)
- [agent-host.ts:659-681](file://src/main/agent-host.ts#L659-L681)
- [agent-host.ts:1155-1170](file://src/main/agent-host.ts#L1155-L1170)
- [agent-host.ts:1280-1305](file://src/main/agent-host.ts#L1280-L1305)
- [start.ts:265-360](file://src/agent-host/start.ts#L265-L360)
- [utility-host.ts:236-278](file://src/main/utility-host.ts#L236-L278)

**章节源码**
- [host-control.ts:265-403](file://src/shared/host-control.ts#L265-L403)
- [agent-host.ts:847-1305](file://src/main/agent-host.ts#L847-L1305)

## 5. 生命周期编排：UtilityHost

`UtilityHost` 是 Main 侧对单个 utility 子进程的监督器。它不关心业务，只负责：fork、投递初始化、等待就绪、分发端口、崩溃退避、停止与强杀，并保留最近 100 条事件供诊断。

### 5.1 状态机

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> starting : "start() 派生进程"
    starting --> ready : "收到 host:ready"
    starting --> waiting : "进程异常退出"
    ready --> waiting : "崩溃"
    waiting --> starting : "退避计时结束"
    waiting --> failed : "崩溃次数超限"
    failed --> starting : "用户手动 restart()"
    ready --> stopping : "stop() 发送 host:shutdown"
    starting --> stopping : "stop()"
    waiting --> stopped : "stop() 取消重启"
    stopping --> stopped : "进程退出"
    stopped --> [*]
```

**图表源码**
- [utility-host.ts:14-22](file://src/main/utility-host.ts#L14-L22)
- [utility-host.ts:100-163](file://src/main/utility-host.ts#L100-L163)
- [utility-host.ts:280-324](file://src/main/utility-host.ts#L280-L324)

### 5.2 关键常量

| 常量 | 值 | 作用 |
|---|---|---|
| `READY_TIMEOUT_MS` | 20 000 | 派生后 20 秒内没有 `host:ready`，直接杀掉；随后按崩溃路径处理 |
| `STOP_TIMEOUT_MS` | 6 000 | 发送 `host:shutdown` 后最多等 6 秒 |
| `KILL_GRACE_MS` | 2 000 | 调用 `kill()` 后再等 2 秒，仍未退出则在非 Windows 平台发 `SIGKILL` |
| `HISTORY_LIMIT` | 100 | 事件历史保留条数 |

`RestartPolicy` 的默认参数是：首次延迟 0.5 秒，逐次翻倍，上限 30 秒；健康运行 60 秒后重置延迟；120 秒内崩溃 5 次即放弃，进入 `failed`，只有用户手动重启才会恢复。

**章节源码**
- [utility-host.ts:59-62](file://src/main/utility-host.ts#L59-L62)
- [restart-policy.ts:14-49](file://src/main/restart-policy.ts#L14-L49)

### 5.3 启动与握手顺序

1. `start()` 在非关闭、非 `waiting`、非 `failed`、且无子进程时调用 `spawn()`。
2. `spawn()` 用 `utilityProcess.fork(modulePath, [], { serviceName, stdio: 'pipe', env })` 派生进程，环境里合并日志与调试检查变量；派生失败直接记 `crash` 并进入退避。
3. 派生成功后立刻投递 `initMessage()`，即 `host:init`；紧接着逐条投递 `startMessages()`。
4. 同时启动 20 秒就绪定时器。若超时，杀掉子进程；退出处理器会把它当作崩溃并安排重启。
5. 收到 `host:ready` 后：清理定时器、状态置 `ready`、通知重启策略"已健康"、把等待中的窗口逐个分发端口、调用 `onReady` 回调。若状态已经不是 `starting`，则忽略这条就绪。
6. 收到 `stoppedType`（`host:stopped`）时只把 `cleanStop` 置真，等待随后的退出事件。

```mermaid
sequenceDiagram
    participant Main as "Main 监管器"
    participant Sup as "UtilityHost"
    participant Host as "Agent Host 进程"
    participant Win as "窗口 preload"
    Main->>Sup: "start()"
    Sup->>Host: "fork"
    Sup->>Host: "host:init"
    Sup->>Host: "startMessages：market-keys、color-mode、battery、tabs-sync、window-pace"
    Host->>Host: "AgentHost.start()"
    Host-->>Sup: "host:ready"
    Sup->>Sup: "状态 ready，刷新待连接窗口"
    Win->>Main: "请求连接"
    Main->>Sup: "connect(webContents)"
    Sup->>Win: "agent-host:port 携带 port2"
    Sup->>Host: "host:connect{windowId, events} 携带 port1"
    Host->>Host: "AgentHost.connect(port, events, windowId)"
```

**图表源码**
- [utility-host.ts:201-305](file://src/main/utility-host.ts#L201-L305)
- [agent-host.ts:453-504](file://src/main/agent-host.ts#L453-L504)
- [start.ts:44-110](file://src/agent-host/start.ts#L44-L110)

### 5.4 端口分发与重连

- 窗口在 `connect(webContents)` 时被加入客户端集合，并监听 `destroyed` 以便清理。
- 三种情形：状态 `ready` 立即分发；状态 `starting` 放入 `pendingConnects` 并确保启动；状态 `failed` 只发送失败重置，不分发端口。
- `handOff()` 为每个窗口新建 `MessageChannelMain`：窗口收到 `<channel>:port` 与 port2，Host 收到 `host:connect` 与 port1。若窗口正在崩溃或已经销毁，跳过；若给窗口投递失败（例如帧正在消失），只记警告，窗口重新加载后会再次请求。
- `revoke()` 删除待连接记录并发送带 `revoked: true` 的重置；窗口只有再次请求连接才能拿回端口。
- 崩溃或安排重启时，`resetClients(false)` 通知所有窗口"连接已断"；放弃重启时 `resetClients(true)` 带上失败标记。
- 这就是"窗口重载后事件丢失"的根源：控制平面**不缓存**事件，也不自动重放事件；重载后的窗口必须重新请求端口并按需重新声明 `events` 过滤集合。Main 会重放的只有它自己掌握的启动状态（密钥、明暗模式、电池、标签、窗口节流）。

### 5.5 停止与强杀

`stop()` 先把 `shutDown` 置真并取消待执行的重启计时器，清空待连接窗口；若没有子进程则直接置 `stopped`。否则发送 `host:shutdown` 并等待退出，最多 6 秒；超时后调用 `child.kill()`，再等 2 秒；仍未退出则在非 Windows 平台对 PID 发送 `SIGKILL`。`kill()` 本身只允许在 `ready` 状态调用，用于"停止响应"的进程。

退出处理根据 `stopping`/`shutDown` 区分：正常停止只记 `exit`；其余情况记 `crash` 并进入退避。`stoppedType` 是否先到，决定日志里是否标注"干净停止"。

**章节源码**
- [utility-host.ts:123-163](file://src/main/utility-host.ts#L123-L163)
- [utility-host.ts:166-217](file://src/main/utility-host.ts#L166-L217)
- [utility-host.ts:280-354](file://src/main/utility-host.ts#L280-L354)

## 6. 跨 Host 调度：host-dispatch

`host-dispatch.ts` 只定义类型，不包含实现。它解决的问题是：一个 Agent Host 里的会话，如何把工作交给**本地另一个项目**或**另一台配对 Host**，以及失败如何表达。

### 6.1 目标模型

| 类型 | 作用 |
|---|---|
| `HostBridgeTarget` | 一个可分发的目标。`hostId` 为 `null` 表示本地 Host；`self` 标记是否就是当前 Host；`online` 表示可达性；`projects` 与 `agents` 是目标端上报的清单；`load` 提供 CPU、内存与工作会话数，未知时为 `null` |
| `HostTargetProject` | 目标上的一个项目：绝对路径与显示名 |
| `HostTargetAgent` | 目标上的一个 Agent：标识、名称、harness、是否就绪、状态（就绪/需登录/安装中/未安装/失败）、是否支持 MCP |
| `RemoteStarterRef` | "是哪个 Host 上的哪个会话启动了我"。目标端据此**禁止再次跳转**，保证跨 Host 委派只发生一跳 |

`RemoteAgentCatalog*`、`RemoteRoleEntry`、`RemoteToolOption`、`RemoteSessionInspect`、`RemoteHistoryTurn` 等类型描述目标端的 Agent 目录、角色、模式选项、会话检查结果与历史格式，供跨 Host 的列表、检查与消息投递使用。

### 6.2 本地与配对 Host 的差异

| 维度 | 本地 Host | 配对 Host |
|---|---|---|
| `hostId` | `null` | 非空字符串 |
| `self` | `true` | `false` |
| 可达性 | 恒为在线 | 由 `online` 与 `host_online` / `host_offline` 事件决定 |
| 项目来源 | 本地项目列表 | 对端上报的项目清单 |
| Agent 来源 | 本地目录 | 对端目录（含状态与能力） |
| 新建会话 | 直接创建 | 通过 `create_session` 并携带 `remoteStartedBy` |
| 进一步跳转 | 不涉及 | 由 `RemoteStarterRef` 阻断，目标端不再转发 |

### 6.3 桥接调用与应答

`HostBridgeCall` 是 Agent Host 向 Main（或配对 Host 的桥接层）发起的调用集合：列目标、列 Agent、列会话、检查会话、读历史、新建会话、发送消息、停止、归档、取消归档、重命名、标记已读。

`HostBridgeAnswer` 只有两种形态：成功携带数据，失败携带错误码与消息。错误码为 `offline`、`not_found`、`conflict`、`failed`，分别对应目标不可达、对象不存在、状态冲突与一般失败。把失败显式建模，而不是抛异常，能让发起方区分"目标暂时离线"与"请求本身非法"。

`HostBridgeEvent` 是反向推送：`host_online`、`host_offline`、`session_update`、`session_removed`。它们让发起方维护目标清单与会话摘要的新鲜度。

`ACTIVE_DISPATCH_STATUSES` 定义了"已分发但仍算运行中"的会话状态集合：`starting`、`running`、`awaiting_permission`。这用于统计与 UI 呈现，避免把已结束的委派继续计入活动数。

### 6.4 手动跨 Host 委派

`RemoteDispatchParams` 描述一次手动委派：来源会话、目标 Host（本地为 `null`）、目标项目（`null` 表示临时目录）、目标 Agent、任务预览文本、完整首条提示、权限模式（四种之一，包含完全访问）、是否使用独立工作树、界面语言。

`HostBridgeCreateSessionParams` 描述真正落到目标端的建会话参数：Agent、项目路径、选项、提示内容、工作树、角色、标题、语言、来源标记，以及 `remoteStartedBy`。

安全上的关键点：

1. **一跳原则**：由另一台 Host 的会话启动的会话，其 `remoteStartedBy` 会让目标端拒绝继续转发，避免委派链无限延伸。
2. **显式目标**：所有调用都必须带 `hostId`（本地用 `null` 明确表示），不存在"猜一个可用目标"的隐式行为。
3. **失败可辨**：离线、不存在、冲突、失败四类错误分开返回，调用方不会把离线误判为请求非法。
4. **仅配对互信**：类型注释明确"本地 Host 或一台配对 Host 作为分发目标；配对 Host 彼此开放"。信任边界是配对关系本身，而不是任意网络地址。

```mermaid
graph LR
    A["Agent Host 中的会话"] --> B["HostBridgeCall"]
    B --> C["本地 Host：hostId 为 null"]
    B --> D["配对 Host：hostId 非空"]
    C --> E["HostBridgeAnswer"]
    D --> E
    D --> F["RemoteStarterRef：只允许一跳"]
    E --> G["成功数据，或 offline / not_found / conflict / failed"]
    D --> H["HostBridgeEvent：上线、离线、会话更新、会话移除"]
```

**图表源码**
- [host-dispatch.ts:9-47](file://src/shared/host-dispatch.ts#L9-L47)
- [host-dispatch.ts:184-229](file://src/shared/host-dispatch.ts#L184-L229)

**章节源码**
- [host-dispatch.ts:49-136](file://src/shared/host-dispatch.ts#L49-L136)
- [host-dispatch.ts:138-182](file://src/shared/host-dispatch.ts#L138-L182)
- [host-dispatch.ts:184-229](file://src/shared/host-dispatch.ts#L184-L229)

## 7. 负载、空闲释放与请求时限

### 7.1 HostLoad：按需读取、只给主人、不落盘

`host-load.ts` 的注释给出了三条设计原则：**只在有客户端观察时读取**、**只发给该 Host 的客户端**、**从不持久化**。它不是后台常驻采样器。

| 常量/类型 | 说明 |
|---|---|
| `LOAD_LEASE_MS = 30_000` | 一次 `host.load.watch` 的租约时长；到期后停止读取，除非客户端再次请求 |
| `LOAD_READ_MS = 2_000` | 观察期间每 2 秒读取并推送一次 |
| `DISK_WARN_BYTES` / `DISK_CRITICAL_BYTES` | 磁盘剩余 10 GB 转黄、2 GB 转红（十进制单位，与 Finder 一致） |
| `BATTERY_WARN_PERCENT` / `BATTERY_CRITICAL_PERCENT` | 电池 20% 转黄、10% 转红 |
| `HostBattery` | 百分比（Windows 可能未知）、是否充电、是否使用电池、剩余分钟数 |
| `HostPowerLoad` | 整机功率、CPU 封装功率、电池功率与方向；无可靠读数时为 `null` |
| `HostLoad` | 读取时间、CPU 百分比与核数、内存已用/总量/状态、磁盘、磁盘 IO、网络、电池、功率、是否容器 |

`parseHostPowerLoad()` 对来自不可信来源的功率报文做严格校验：必须是对象、每个瓦数必须是非负有限数、至少有一个可靠读数、电池方向必须是三个枚举值之一，否则整体返回 `null`。`primaryPowerReading()` 只选择"整机功率优先，其次 CPU 功率"，**不会**把单独的电池功率提升为整机读数。

内存状态字段 `memory.state` 的类型 `MemoryState` 来自 `idle-release.ts`，即由空闲释放模块统一界定"内存压力"的判定口径。空闲释放动作本身通过 `sessions.idleRelease` 这项 Host 方法触发，等待上限为 30 秒（见下一节）；它与按需负载观察一起，构成"没有观察者就不持续消耗资源"的策略。

### 7.2 host-request-limits：等待上限，而不是并发闸门

这个文件只做一件事：为每个 `HostMethod` 声明窗口最多等多久。它**不**限制并发数，也**不**限制报文体积。这一点必须说清楚，否则容易误以为它是限流器。

| 档位 | 值 | 适用 |
|---|---|---|
| `HOST_MS` | 30 000 | Host 从自身状态、文件、数据库即可回答的请求 |
| `AGENT_MS` | 120 000 | 需要等待 Agent（必要时先启动）、harness 程序、git 或网络服务的请求 |
| `NONE` | `null` | 长操作，按实际耗时等待：安装、登录、git 网络操作、插件检查更新等 |
| 特例 | `5 * AGENT_MS` | `sessions.summarizeStock`（个股研究摘要），给研究型长任务更宽的窗口 |
| 特例 | `10 * 60_000` | `fileAccess.pickFile`，等待用户选择文件，最长 10 分钟 |

`hostRequestLimit(method)` 对未登记的方法返回 `null`，即"不限时"。这保证新增方法不会因为漏登记而被误杀，但也意味着新方法应主动评估是否需要登记。

**关于并发与体积的真实约束**：控制平面是一个子进程的顺序消息流；每个窗口只有一条端口；`UtilityHost.post()` 在无子进程或正在停止时直接返回失败，不做重试。请求体量依靠运行时结构校验（见第 8 节）和"控制消息只携带标识、路径、版本、标志等元数据"这一设计来约束——文件内容通过制品请求按需读取，而不是塞进控制消息。真正限制节奏的是 `host:window-pace` 的每窗口节流与 `host.load.watch` 的租约，而不是这份时限表。

```mermaid
flowchart TD
    Start(["host.load.watch"]) --> Lease["建立 30 秒租约"]
    Lease --> Poll["每 2 秒读取整机负载"]
    Poll --> Send["仅推送给该 Host 的客户端"]
    Send --> Alive{"租约仍有效？"}
    Alive -->|"是"| Poll
    Alive -->|"否"| Stop["停止读取，不持久化"]
    Stop --> End(["等待下一次 watch"])
```

**图表源码**
- [host-load.ts:5-8](file://src/shared/host-load.ts#L5-L8)
- [host-load.ts:59-123](file://src/shared/host-load.ts#L59-L123)
- [host-load.ts:125-164](file://src/shared/host-load.ts#L125-L164)

**章节源码**
- [host-load.ts:20-57](file://src/shared/host-load.ts#L20-L57)
- [host-load.ts:125-164](file://src/shared/host-load.ts#L125-L164)
- [host-request-limits.ts:3-11](file://src/shared/host-request-limits.ts#L3-L11)
- [host-request-limits.ts:13-495](file://src/shared/host-request-limits.ts#L13-L495)
- [host-request-limits.ts:489-495](file://src/shared/host-request-limits.ts#L489-L495)
- [idle-release.ts](file://src/shared/idle-release.ts)

## 8. 安全、脱敏与运行时校验

### 8.1 密钥只走控制通道

`host:market-keys`、`host:plugin-secret`、`host:bot-webhook-secret`、`host:bot-channel-secret`、`host:provider-key`、`host:settings-call` 等携带敏感值的消息，只在 Main 与 Host 之间流转。Renderer 通过窗口端口看到的是业务结果，而不是这些原始值。Host 重启时，Main 在 `startMessages()` 中重放整份密钥库，避免 Host 因重启而丢失凭据。

A 股相关文件同样是本地产物：股票档案、交易预案、研究论点、研究摘要均位于工作区根目录或用户数据目录，由 Host 侧工具读写，不需要远端服务。任何研究输出都**不构成投资建议**。

### 8.2 禁止写入日志

`UtilityHost` 会把子进程的 stdout 逐行转到 `console.log`，把 stderr 逐行转到 `log.warn`。因此 Host 自己必须保证：**任何密钥、令牌、明文服务商密钥都不得写入标准输出、标准错误或自身日志**。控制消息本身也不应在日志里整体打印；日志只记录消息类型、请求标识与结果类别。

### 8.3 参数必须运行时校验

Host 入口按消息分支做结构校验；校验失败时通常**直接丢弃**，不抛异常、不回错误。常见规则包括：

| 校验点 | 规则 |
|---|---|
| 数值标识 | 带 `callId` 的应答与多数带 `requestId` 的请求要求 `Number.isSafeInteger(...)`；少数查询请求在入口不再重复校验，由 Host 实例按自身逻辑处理 |
| 布尔字段 | `typeof value === 'boolean'` |
| 字符串字段 | `typeof value === 'string'`，部分要求非空 |
| 附件授权 | `grantId` 为字符串、`path` 为字符串、`kind` 为 `file` 或 `folder`，并逐条过滤 |
| 制品标识 | 必须匹配 `ARTIFACT_ID` 正则 |
| 浏览器来源决定 | 必须是 `session`、`project`、`deny`、`timeout` 之一 |
| 标签同步 | 逐会话调用 `parseSessionBrowserTabs`，任一会话非法则整条丢弃 |
| 事件过滤 | 非字符串项被过滤掉 |
| 功率报文 | 由 `parseHostPowerLoad` 严格校验 |
| 重复初始化 | `host:init` 第二次到达只记警告 |
| 提前到达 | 在 `host:init` 之前的实例级消息记警告并丢弃 |

Main 侧对 Host 回传的结果同样校验 `callId` 与关键字段，非法结果不会进入回调表。

### 8.4 初始化失败即退出

`AgentHost.start()` 是一个 Promise。若它拒绝，Host 入口会打印错误并调用 `process.exit(1)`。这会让监管器看到非正常退出，从而进入崩溃退避；如果初始化问题持续存在，120 秒内累计 5 次崩溃后进入 `failed`，等待用户手动重启。这是一种"宁可显式失败，也不带着半初始化状态服务会话"的策略。

```mermaid
flowchart TD
    Init["收到 host:init"] --> Dup{"已经初始化？"}
    Dup -->|"是"| Warn["记警告并忽略"]
    Dup -->|"否"| Start["AgentHost.start()"]
    Start --> Ok{"启动成功？"}
    Ok -->|"是"| Ready["发送 host:ready"]
    Ok -->|"否"| Exit["打印错误并以退出码 1 结束"]
    Exit --> Crash["监管器按崩溃处理"]
    Crash --> Backoff{"120 秒内崩溃达 5 次？"}
    Backoff -->|"否"| Restart["退避后重启"]
    Backoff -->|"是"| Failed["进入 failed，等待用户重启"]
    Restart --> Init
```

**图表源码**
- [start.ts:49-84](file://src/agent-host/start.ts#L49-L84)
- [utility-host.ts:201-324](file://src/main/utility-host.ts#L201-L324)
- [restart-policy.ts:14-49](file://src/main/restart-policy.ts#L14-L49)

**章节源码**
- [host-control.ts:74-86](file://src/shared/host-control.ts#L74-L86)
- [start.ts:160-424](file://src/agent-host/start.ts#L160-L424)
- [agent-host.ts:847-1305](file://src/main/agent-host.ts#L847-L1305)
- [utility-host.ts:356-370](file://src/main/utility-host.ts#L356-L370)
- [host-load.ts:59-108](file://src/shared/host-load.ts#L59-L108)

## 9. 完整扩展示例

下面两个示例都遵循同一个原则：**类型先改、生产端再改、消费端最后改、校验与超时同步补齐**。

### 9.1 示例一：给 host:init 增加一个字段并在 Host 启动处消费

目标：增加 `configEpoch`，让 Host 知道当前配置快照的代数，用于缓存失效判断。

| 步骤 | 文件与位置 | 修改内容 |
|---|---|---|
| 1 | `src/shared/host-control.ts`，`host:init` 分支（第 54-72 行） | 增加可选字段 `configEpoch?: number`。设为可选，避免任何调用方遗漏时编译失败 |
| 2 | `src/main/agent-host.ts`，初始化消息工厂（第 453-475 行） | 在 `host:init` 对象里填入 `configEpoch`，值来自 Main 持有的配置版本或依赖注入 |
| 3 | `src/agent-host/start.ts`，`init()`（第 49-84 行） | 读取该字段，做 `typeof === 'number' && Number.isSafeInteger(...)` 校验；非法时回退到 0 并记警告，或按"必需字段"处理并退出 |
| 4 | `src/agent-host/host.ts`，`HostOptions` 与 `AgentHost.start()` | 增加同名字段并在实例中保存，供缓存键或日志使用 |
| 5 | 测试 | 用捕获到的 `HostToMain` 消息验证启动路径，确认字段被消费且非法值不会导致半初始化 |

顺序上的注意点：

- `host:init` 只受理一次，因此**不能**用"再发一次 init"来更新 `configEpoch`。运行中变更应走 `host:settings` 之类的独立消息，或接受"下次重启才生效"。
- 新字段如果影响 `startMessages()` 的内容，必须在 `startMessages()` 生成之前就可用；`UtilityHost` 的投递顺序是 init → startMessages，不能颠倒。
- 如果字段是必需项且缺失会导致错误行为，优先在启动阶段显式失败（退出码 1），让监管器的重启与 `failed` 状态把问题暴露出来，而不是静默使用错误配置。
- 不要借这个示例重新引入已移除的 CLI 宿主 bundle 路径字段。当前 `host:init`、`HostOptions`、`HostedContext` 与 `AgentManager` 的路径参数只覆盖会话路由器与 MCP 桥接等实际使用的入口。

```mermaid
sequenceDiagram
    participant M as "Main 初始化消息工厂"
    participant S as "UtilityHost"
    participant H as "Host init()"
    participant A as "AgentHost.start()"
    M->>M: "读取 configEpoch"
    M->>S: "initMessage 返回 host:init"
    S->>H: "投递 host:init"
    H->>H: "校验数值合法性"
    H->>A: "把 configEpoch 传入启动选项"
    A-->>H: "启动完成"
    H-->>S: "host:ready"
```

**图表源码**
- [host-control.ts:54-72](file://src/shared/host-control.ts#L54-L72)
- [agent-host.ts:453-475](file://src/main/agent-host.ts#L453-L475)
- [start.ts:49-84](file://src/agent-host/start.ts#L49-L84)

### 9.2 示例二：为一类请求增加 requestId 应答

目标：新增"读取 Host 当前主题"的请求 `host:theme-request`，Host 用 `host:theme-answer` 回传 `requestId` 与模式。可以把它当作所有 `requestId` 配对的模板（现有 `host:busy-request` / `host:busy` 就是同构实现）。

| 步骤 | 文件与位置 | 修改内容 |
|---|---|---|
| 1 | `src/shared/host-control.ts`，`MainToHost` | 增加 `{ type: 'host:theme-request'; requestId: number }` |
| 2 | `src/shared/host-control.ts`，`HostToMain` | 增加 `{ type: 'host:theme-answer'; requestId: number; mode: 'light' \| 'dark' }` |
| 3 | `src/agent-host/start.ts`，消息分发 | 增加分支：先校验 `requestId` 是安全整数，再用 `withHost` 调用 Host 实例方法 |
| 4 | `src/agent-host/host.ts` | 增加实例方法，读取当前模式并通过 `this.options.send()` 回写同一条 `requestId` 的应答 |
| 5 | `src/main/agent-host.ts` | 增加 `themeRequests: Map<number, 回调>` 与 `nextThemeId`；公开方法负责分配 ID、登记回调、启动定时器、`post` 请求。`post` 返回 false 时立即用保守值完成并删除条目 |
| 6 | `src/main/agent-host.ts`，`receive()` | 增加 `host:theme-answer` 分支：校验 `requestId` 与 `mode`，取回调、清定时器、删除条目、完成 Promise |
| 7 | 测试 | 验证：正常应答、超时应答、非法 ID 被丢弃、Host 未就绪时的默认值 |

实现要点：

- **不要**把这条请求登记到 `host-request-limits.ts`。那份表约束的是窗口 → Host 的 `HostMethod`，而控制平面的超时由 Main 侧请求表自己的定时器负责，两者不是一回事。
- 每个消息族使用**独立的计数器与映射表**，不要复用 `busyRequests` 的 ID 空间，否则不同族的迟到应答可能误命中。
- 超时后必须删除映射条目；迟到的应答找不到回调会被安全忽略，不会造成重复完成。
- 应答校验失败时不要"尽量解析"，直接丢弃；否则会把损坏的载荷带进 UI。
- 如果需要取消，参照制品运行时的做法：新增一个带同一 `requestId` 的取消消息，Main 删除回调并发送取消；Host 停止后续分片。

```mermaid
sequenceDiagram
    participant C as "调用方（Main 内部）"
    participant M as "Main 请求表"
    participant S as "UtilityHost"
    participant H as "Host 实例"
    C->>M: "theme(timeoutMs)"
    M->>M: "分配 requestId，登记回调与定时器"
    M->>S: "post host:theme-request"
    S->>H: "转交"
    H->>H: "读取当前模式"
    H-->>S: "host:theme-answer 带同一 requestId"
    S->>M: "receive 分发"
    M->>M: "校验并取回调，清定时器"
    M-->>C: "模式，或超时后的默认值"
```

**图表源码**
- [host-control.ts:87-157](file://src/shared/host-control.ts#L87-L157)
- [host-control.ts:265-403](file://src/shared/host-control.ts#L265-L403)
- [start.ts:300-360](file://src/agent-host/start.ts#L300-L360)
- [host.ts:3470-3476](file://src/agent-host/host.ts#L3470-L3476)
- [agent-host.ts:605-621](file://src/main/agent-host.ts#L605-L621)
- [agent-host.ts:1145-1150](file://src/main/agent-host.ts#L1145-L1150)

## 10. 常见排障

### 10.1 Host 无法就绪

| 检查项 | 说明 |
|---|---|
| 事件历史 | 监管器保留最近 100 条 `start` / `ready` / `exit` / `crash` / `restart-scheduled` / `failed` / `user-restart`。先看是否根本没有 `ready` |
| 20 秒就绪超时 | 没有 `host:ready` 会在 20 秒后被杀；日志会出现"超时未就绪即杀掉"的告警 |
| 初始化失败 | `AgentHost.start()` 拒绝会以退出码 1 结束。查看 stderr 转发出来的错误 |
| 重复初始化 | `host:init` 第二次到达会被忽略；如果第一次的参数是错的，第二次不会修正 |
| 路径问题 | Worker、会话路由器、MCP 桥接路径来自 `host:init`；路径不存在会在启动阶段暴露。注意路由器必须使用解包后的路径。当前契约没有 CLI 宿主 bundle 路径字段，若仍按旧字段构造初始化消息，会出现类型错误或运行时字段缺失 |
| 崩溃预算 | 120 秒内 5 次崩溃后进入 `failed`，不会再自动重启，只能通过 `restart()` 恢复 |

### 10.2 requestId 无应答

| 可能原因 | 证据与处理 |
|---|---|
| 载荷未通过校验 | Host 入口对多数非法 `requestId`、非法字段直接丢弃且不回错误。逐项对照第 8.3 节的校验规则 |
| Host 未就绪 | Main 的多数请求在 `state !== 'ready'` 时直接返回保守值，不会真正发送 |
| 发送失败 | `post()` 在无子进程或正在停止时返回 false；Main 应立即完成 Promise 并删除映射 |
| 超时日志 | Main 会记录类似"在 N 毫秒内没有收到应答"的告警；结合该日志定位是哪一族请求 |
| 迟到应答 | 超时后映射已删除，迟到应答被忽略；这是预期行为，不是丢消息 |

### 10.3 初始化顺序错误

| 现象 | 原因 | 处理 |
|---|---|---|
| 日志出现"在 host:init 之前收到消息" | 实例级消息早于初始化 | 确保 `host:init` 是第一投递项；`startMessages` 只能排在它之后 |
| 端口刚拿到就被关闭 | `host:connect` 或 `host:plugin-port` 在 Host 实例出现前到达 | 等 `host:ready` 后再请求连接；或依赖 `pendingConnects` 在就绪后补发 |
| 设置为默认值 | 只发了 `host:settings` 而没在 `host:init` 里带初始设置 | 初始化必须携带完整 `HostSettings` |
| 密钥缺失 | Host 重启后没有重放 | 确认 `startMessages()` 包含 `host:market-keys`，且 Main 在重连后推送了最新整份密钥库 |

### 10.4 窗口重载后事件丢失

| 现象 | 原因 | 处理 |
|---|---|---|
| 重载后收不到事件 | 控制平面不缓存、不重放事件；旧端口已随页面销毁 | 页面重新请求连接，重新声明 `events` 过滤集合 |
| 收到"连接已断/已撤销" | Host 崩溃或主动 `revoke` | 重新请求端口；不要复用旧端口 |
| 重载后部分事件缺失 | `events` 过滤集合没有包含这些事件 | 检查传给 `host:connect` 的过滤列表 |
| Host 重启后窗口静默 | 重启期间所有客户端被重置 | 监听重置事件并重连；Main 会自动重放密钥、模式、电池、标签与窗口节流 |
| 主窗口之外的端口异常 | Main 自用端口使用 `windowId = -1` | 不要把 `-1` 当作普通窗口处理 |

### 10.5 其他常见问题

- **停止卡住**：6 秒内未退出会 `kill()`，再等 2 秒仍未退出则 `SIGKILL`；日志会记录"未在时限内退出，正在强杀"。
- **密钥出现在日志里**：检查 Host 是否把控制消息整体打印；stdout/stderr 都会被 Main 转发。
- **负载面板一直空白**：确认有客户端在观察（`host.load.watch`），租约只有 30 秒；没有观察者时不会读取。
- **功率读数缺失**：`HostPowerLoad` 只在存在可靠读数时出现；不可信报文会被 `parseHostPowerLoad` 整体拒绝。
- **A 股研究结果**：股票档案、交易预案、研究论点、研究摘要均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录；相关输出**不构成投资建议**。

**章节源码**
- [utility-host.ts:14-62](file://src/main/utility-host.ts#L14-L62)
- [utility-host.ts:100-324](file://src/main/utility-host.ts#L100-L324)
- [start.ts:86-110](file://src/agent-host/start.ts#L86-L110)
- [agent-host.ts:605-700](file://src/main/agent-host.ts#L605-L700)
- [host-load.ts:5-8](file://src/shared/host-load.ts#L5-L8)

## 11. 结论

`host-control.ts` 定义的是**进程监管与宿主级消息**，而不是 Renderer 可调用的 Host 方法。它的设计可以归纳为五点：

1. **单一启动消息**：`host:init` 承载全部启动参数，只受理一次；启动失败即退出，把问题交给监督器。当前启动参数只包含工作区路径、版本、平台、Node 运行时、Worker / 会话路由器 / MCP 桥接路径、设置与少量能力声明，不再包含已移除的 CLI 宿主 bundle 路径。
2. **两个关联字段**：Main 问 Host 用 `requestId`，Host 问 Main 用 `callId`；每个消息族独立计数、独立映射，迟到的应答安全丢弃。
3. **监督器负责韧性**：20 秒就绪超时、0.5 秒起翻倍至 30 秒的退避、120 秒 5 次崩溃后停止自动重启、6 秒优雅停止加 2 秒强杀宽限。
4. **端口即连接**：`host:connect` 每次分发新的 `MessagePort`；窗口重载必须重连；控制平面不缓存事件。
5. **安全默认值**：密钥只走控制通道、不写日志、参数运行时校验、初始化失败显式退出。

`host-dispatch.ts` 把跨 Host 委派建模为"目标清单 + 桥接调用 + 可辨错误 + 事件推送"，并用 `RemoteStarterRef` 把委派限制在一跳以内；`host-load.ts` 用租约与按需读取避免常驻采样；`host-request-limits.ts` 用三档等待上限防止窗口被无响应的 Host 永久挂住——它限制的是等待时间，而不是并发或报文体积。

理解这四者的边界，就能在扩展控制平面时不破坏握手顺序、不混淆 `requestId` 与 `callId`、不把密钥带进日志，也能在 Host 无法就绪或窗口重连时快速定位问题。