# Utility Process 监管与 Host 适配

<cite>
**本文引用的文件**
- [utility-host.ts](file://src/main/utility-host.ts)
- [restart-policy.ts](file://src/main/restart-policy.ts)
- [agent-host.ts](file://src/main/agent-host.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [plugin-host-watch.ts](file://src/shared/plugin-host-watch.ts)
- [plugin-host.ts（共享消息定义）](file://src/shared/plugin-host.ts)
- [host-control.ts](file://src/shared/host-control.ts)
- [ipc.ts](file://src/shared/ipc.ts)
- [content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [grant-requests.ts](file://src/main/grant-requests.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [market-keys.ts](file://src/main/market-keys.ts)
- [process-tree.ts](file://src/agent-host/process-tree.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [artifact-types.ts](file://src/shared/artifact-types.ts)
- [media.ts](file://src/shared/media.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排查指南](#排查指南)
9. [结论](#结论)
10. [附录：常量与报文速查](#附录常量与报文速查)

## 引言

Kettu 把「Agent Host」和「Plugin Host」放在 Electron 的 Utility Process 中运行：它们与主进程共享一个可执行文件，却拥有独立的进程生命周期，从而把模型会话、插件脚本这类重负载从主进程事件循环里隔离出去。

主进程并不直接管理这些子进程，而是通过 `src/main/utility-host.ts` 中的泛型监管器 `UtilityHost` 统一完成四件事：

1. **生命周期监管**：启动、等待就绪、崩溃退避重启、放弃重启、优雅停止与强制终止。
2. **端口分发**：用 `MessageChannelMain` 为每一个 `WebContents` 建立一条独立的消息通道，页面拿到的是一条 `MessagePort`，而不是共享的全局通道。
3. **未就绪请求排队**：进程尚未 ready 时，页面的连接请求被放入 `pendingConnects`，等 ready 报文到达后一次性兑现。
4. **重启后的重新握手**：通过 `<channel>:reset` 通知页面丢弃旧端口并重新请求，避免页面继续使用已经失效的端口。

在此之上，`AgentHost`（`src/main/agent-host.ts`）和 `PluginHost`（`src/main/plugin-host.ts`）是两个「适配层」：它们把 Host 能力翻译成主进程的具体服务（产物导出导入、浏览器调用、媒体授权、设置调用、密钥写入、A 股工具调用、插件脚本运行等），并把主进程的状态变化推送给 Host。

**阅读边界**：本章只讲主进程侧的「监管与适配」。Agent Host 内部实现、Plugin Host 内部实现、A 股业务细节分别见《Agent Host 模块》《Plugin Host 模块》《A 股专章》，本章不重复。

## 项目结构

与本章相关的模块边界如下：主进程包含两个监管/适配层与若干辅助表，共享层提供报文类型与看门狗，子进程侧则是两个独立入口。

```mermaid
graph TB
    subgraph "主进程 src/main"
        UH["utility-host.ts<br/>泛型 UtilityHost 监管器"]
        RP["restart-policy.ts<br/>退避与崩溃预算"]
        AH["agent-host.ts<br/>AgentHost 适配层"]
        PH["plugin-host.ts<br/>PluginHost 按需启动"]
        CC["artifacts/content-cache.ts<br/>产物内容缓存"]
        GR["grant-requests.ts<br/>授权请求表"]
        AA["ashare-actions.ts<br/>A 股工具调用"]
        MK["market-keys.ts<br/>Marketplace 密钥"]
        PT["../agent-host/process-tree.ts<br/>进程树清理"]
    end
    subgraph "共享 src/shared"
        HC["host-control.ts<br/>MainToHost / HostToMain"]
        PHM["plugin-host.ts<br/>插件 Host 报文与 ping 常量"]
        PHW["plugin-host-watch.ts<br/>ping/pong 看门狗"]
        IPC["ipc.ts<br/>HostResetEvent"]
        AF["artifact-files.ts<br/>artifactPathProblem / VERSION_FILES"]
        AT["artifact-types.ts<br/>导出格式与文件类型"]
        MD["media.ts<br/>媒体令牌与类型"]
        AS["ashare-stocks.ts<br/>A 股变更事件"]
    end
    subgraph "Utility Process 子进程"
        AGT["src/agent-host/index"]
        PLG["src/plugin-host/index"]
    end
    UH --> RP
    AH --> UH
    PH --> UH
    AH --> CC
    AH --> GR
    AH --> AA
    AH --> MK
    AH --> PT
    UH --> IPC
    AH --> HC
    PH --> PHM
    PH --> PHW
    AH --> AF
    AH --> AT
    AH --> MD
    AH --> AS
    UH --> AGT
    UH --> PLG
```

**图表源码**
- [utility-host.ts:1-70](file://src/main/utility-host.ts#L1-L70)
- [agent-host.ts:1-64](file://src/main/agent-host.ts#L1-L64)
- [plugin-host.ts:1-24](file://src/main/plugin-host.ts#L1-L24)
- [plugin-host-watch.ts:1-16](file://src/shared/plugin-host-watch.ts#L1-L16)

各文件职责如下：

| 文件 | 职责 |
| --- | --- |
| `src/main/utility-host.ts` | 唯一的子进程监管实现：fork、就绪超时、端口分发、崩溃重启、停止与终止、历史记录 |
| `src/main/restart-policy.ts` | 指数退避、健康期重置、崩溃窗口与预算，供 `UtilityHost` 调用 |
| `src/main/agent-host.ts` | Agent Host 的主进程侧适配：初始化报文、控制报文路由、产物、授权、密钥、A 股、进程树清理 |
| `src/main/plugin-host.ts` | 按需创建与销毁 Plugin Host，把唯一端口交给 Agent Host |
| `src/shared/plugin-host-watch.ts` | 插件的 ping/pong 看门狗，超时回调触发 kill |
| `src/shared/host-control.ts` | `MainToHost` / `HostToMain` 报文类型定义 |
| `src/shared/plugin-host.ts` | `MainToPluginHost` / `PluginHostToMain` 与 ping 间隔、超时常量 |
| `src/shared/ipc.ts` | 渲染层收到的 `HostResetEvent`（`failed`、可选 `revoked`） |
| `src/main/artifacts/content-cache.ts` | 版本文件清单的短期缓存与请求去重 |
| `src/main/grant-requests.ts` | 附件授权的挂起请求、超时与全部失败 |
| `src/main/ashare-actions.ts` | `runAshareToolCall`：A 股工具调用的主进程实现入口 |
| `src/main/market-keys.ts` | `MarketKeysPush`：Marketplace 密钥、OAuth 登录状态快照 |
| `src/agent-host/process-tree.ts` | `processControl` / `stopTrees`：Host 崩溃后清理遗留进程树 |
| `src/shared/artifact-files.ts` | `artifactPathProblem`、`VERSION_FILES` 的产物文件校验规则 |
| `src/shared/artifact-types.ts` | 导出格式、`ExportedFile` 等类型 |
| `src/shared/media.ts` | 媒体授权记录与令牌校验 |
| `src/shared/ashare-stocks.ts` | A 股本地数据变更事件类型 |

**本节源码**
- [utility-host.ts:16-70](file://src/main/utility-host.ts#L16-L70)
- [agent-host.ts:1-64](file://src/main/agent-host.ts#L1-L64)
- [plugin-host.ts:1-24](file://src/main/plugin-host.ts#L1-L24)

## 核心组件

### 泛型监管器 `UtilityHost`

`UtilityHost<ToChild, FromChild>` 把「子进程监管」抽象成一份配置对象 `UtilityHostConfig`：调用方只需提供消息构造器、就绪/停止报文类型和回调，监管逻辑本身与业务完全解耦。

配置项的实际含义：

| 配置项 | 含义 |
| --- | --- |
| `label` | 日志与调试检查器使用的名称（`agent-host`、`plugin-host`） |
| `channel?` | 端口通道前缀：`<channel>:port` 与 `<channel>:reset`；只有 Agent Host 配置了它 |
| `modulePath` | `utilityProcess.fork` 的入口文件 |
| `serviceName` | 展示给操作系统的服务名（`Kettu Agent Host` / `Kettu Plugin Host`） |
| `initMessage()` | 每次启动最先发送的初始化报文 |
| `startMessages?()` | 紧随 init 发送的状态报文（密钥、配色、电量、浏览器标签、窗口节拍） |
| `connectMessage?(windowId, webContents)` | 把某个页面的端口交给子进程时附带的报文 |
| `shutdownMessage` | `stop()` 时发送的退出请求 |
| `readyType` / `stoppedType` | 就绪与「已干净停止」的报文类型 |
| `onMessage` | 其余所有子进程报文的处理入口 |
| `onReady?` | 每次就绪、且等待页面已拿到端口之后调用 |
| `onExit?(clean)` | 进程消失时调用，崩溃或被 kill 时 `clean` 为 false |

`UtilityHost` 的状态字段、`clients`、`pendingConnects`、`events` 以及三个定时器字段（重启、就绪、退出 Promise）构成全部可变状态；对外只暴露 `state`、`pid`、`history()`。

**本节源码**
- [utility-host.ts:16-93](file://src/main/utility-host.ts#L16-L93)

### 重启策略 `RestartPolicy`

`RestartPolicy` 是纯函数式的决策器：输入「现在」的时间戳，输出「以多少毫秒后重启」或「放弃」。它不持有定时器，也不感知 Electron，因此可被独立测试与复用。

默认参数为：初始延迟 500 ms、最大延迟 30 000 ms、健康期 60 000 ms、最大崩溃次数 5、崩溃窗口 120 000 ms。

**本节源码**
- [restart-policy.ts:1-50](file://src/main/restart-policy.ts#L1-L50)

## 架构总览

下图展示页面、主进程适配层、监管器与两个 Utility Process 之间的实际通道：

```mermaid
graph LR
    subgraph "渲染进程"
        R["页面 WebContents<br/>监听 :port / :reset"]
    end
    subgraph "主进程"
        AH["AgentHost"]
        PHM["PluginHost"]
        UH1["UtilityHost<br/>agent-host"]
        UH2["UtilityHost<br/>plugin-host"]
        CC["ContentCache"]
        GR["GrantRequests"]
    end
    subgraph "子进程"
        AG["Agent Host"]
        PG["Plugin Host"]
    end
    R -->|"IPC connect / revoke"| AH
    AH --> UH1
    PHM --> UH2
    UH1 -->|"agent-host:port（transfer）"| R
    UH1 -->|"agent-host:reset"| R
    UH1 <-->|"host:init / host:connect / 控制报文"| AG
    UH2 <-->|"plugin-host:init / connect / ping"| PG
    PHM -->|"handPort(port2)"| AH
    AH -->|"host:plugin-port"| UH1
    GR --> UH1
    CC -->|"host:artifact-content-request"| UH1
```

**图表源码**
- [utility-host.ts:111-343](file://src/main/utility-host.ts#L111-L343)
- [agent-host.ts:440-505](file://src/main/agent-host.ts#L440-L505)
- [plugin-host.ts:26-78](file://src/main/plugin-host.ts#L26-L78)

关键点：

- **两条独立通道**：Agent Host 面向页面，使用 `agent-host` 前缀；Plugin Host 不面向任何页面，唯一的端口被转交给 Agent Host。
- **端口方向**：`port1` 交给子进程，`port2` 通过 `webContents.postMessage` 交给页面；主进程本身不读写这两条端口。
- **真正的主进程自用端口**：`AgentHost.connectMain()` 为刘海岛（island）创建一条 `windowId = -1` 的端口，直接返回给主进程使用，且只在 ready 状态可用。

**本节源码**
- [agent-host.ts:510-535](file://src/main/agent-host.ts#L510-L535)
- [utility-host.ts:318-343](file://src/main/utility-host.ts#L318-L343)

## 详细组件分析

### `UtilityHost` 状态机

状态类型 `UtilityHostState` 明确列出七个状态：`idle`、`starting`、`ready`、`waiting`、`failed`、`stopping`、`stopped`。`idle` 表示从未启动，`stopped` 是终止态（`shutDown` 被置位后不可再启动）。

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> starting : "start() 或 connect() 触发 spawn()"
    idle --> stopped : "stop()：从未启动，直接置为 stopped"
    starting --> ready : "收到 readyType，且状态仍为 starting"
    starting --> waiting : "进程退出且策略允许重试"
    starting --> failed : "120 s 窗口内第 5 次崩溃"
    starting --> stopping : "stop()：置 shutDown 并发送 shutdownMessage"
    ready --> stopping : "stop()"
    ready --> waiting : "崩溃或被 kill，策略允许重试"
    ready --> failed : "崩溃预算耗尽"
    waiting --> starting : "restartTimer 到期且未 shutDown"
    waiting --> stopped : "stop()：无子进程或已退出"
    failed --> starting : "restart()：用户显式重试"
    failed --> stopped : "stop()"
    stopping --> stopped : "exit 事件到达（含强杀后）"
    stopped --> [*]
```

**图表源码**
- [utility-host.ts:16-58](file://src/main/utility-host.ts#L16-L58)
- [utility-host.ts:95-370](file://src/main/utility-host.ts#L95-L370)
- [restart-policy.ts:19-50](file://src/main/restart-policy.ts#L19-L50)

每个转移的触发条件与副作用：

| 转移 | 触发条件 | 关键副作用 |
| --- | --- | --- |
| `idle → starting` | 调用 `start()`，或页面 `connect()` 时进程未运行 | `cleanStop=false`，记录 `start`，fork 子进程，发送 init 与 startMessages，启动 20 s 就绪计时 |
| `starting → ready` | 收到 `readyType`，并且 `status === 'starting'` | 清除就绪计时、`policy.ready(now)`、记录 `ready`、清空并兑现 `pendingConnects`、调用 `onReady` |
| `starting → waiting` | 未就绪即退出，且崩溃预算未耗尽 | 记录 `crash`，广播 `<channel>:reset {failed:false}`，按退避时间排定重启 |
| `starting → failed` | 未就绪即退出，且崩溃预算耗尽 | 记录 `failed`，清空 `pendingConnects`，广播 `<channel>:reset {failed:true}` |
| `ready → waiting` | 退出事件到达，状态不是 `stopping` 且未 `shutDown` | 记录 `crash`，重置页面端口，排定重启 |
| `ready → failed` | 同上，但预算耗尽 | 页面收到失败重置，只能等待用户重启 |
| `waiting → starting` | 重启定时器到期且未 `shutDown` | 再次 `spawn()`（新进程、新 init、新 startMessages） |
| `failed → starting` | 仅 `restart()`：`policy.reset()`、记录 `user-restart`、重置页面、`spawn()` | 崩溃计数与退避全部清零 |
| `任意 → stopping` | `stop()` 且存在子进程与退出 Promise | 置 `shutDown`、清空重启计时与 `pendingConnects`、发送 `shutdownMessage` |
| `stopping → stopped` | 退出事件到达 | 记录 `exit`，终止态，不再重启 |
| `waiting/failed/idle → stopped` | `stop()` 时没有可等待的子进程 | 立即置 `stopped` |

两个容易误读的细节点：

1. **迟到的 ready 会被忽略**：只有当 `status === 'starting'` 时才接受就绪报文，避免进程在停止或重启流程中被「二次认定」为就绪。
2. **`stoppedType` 不改变状态**：它只把 `cleanStop` 置为 true，真正的状态迁移发生在随后的退出事件里；`cleanStop` 的用途是决定崩溃后是否需要清理遗留进程树。

**本节源码**
- [utility-host.ts:202-297](file://src/main/utility-host.ts#L202-L297)
- [utility-host.ts:299-316](file://src/main/utility-host.ts#L299-L316)

### 关键常量与后果

| 常量 | 值 | 作用与后果 |
| --- | --- | --- |
| `READY_TIMEOUT_MS` | 20 000 | fork 后 20 s 内未收到 ready 就调用 `child.kill()`；随后退出会走崩溃路径并计入崩溃预算 |
| `STOP_TIMEOUT_MS` | 6 000 | `stop()` 发送 `shutdownMessage` 后最多等 6 s |
| `KILL_GRACE_MS` | 2 000 | 超时后 `child.kill()`，再等 2 s；仍未退出则在非 Windows 平台对该 pid 发 `SIGKILL` |
| `HISTORY_LIMIT` | 100 | `history()` 最多保留最近 100 条生命周期事件，超出时从头部裁剪 |

`stop()` 的三段式终止设计，是为了保证「退出应用」不会被一个失去响应的子进程拖住：先请求，再 kill，最后 SIGKILL；而在 macOS/Linux 上，卡死的进程通常不会处理 `SIGTERM`，所以最后一步是必要的。

**本节源码**
- [utility-host.ts:55-58](file://src/main/utility-host.ts#L55-L58)
- [utility-host.ts:162-200](file://src/main/utility-host.ts#L162-L200)

### 方法语义：`start` / `restart` / `connect` / `revoke` / `post` / `kill` / `stop`

| 方法 | 语义 |
| --- | --- |
| `start()` | 幂等启动。已 `shutDown`、已有子进程、处于 `waiting` 或 `failed` 时直接返回，避免与定时器或用户意图冲突 |
| `restart()` | 返回布尔值。**仅**在 `failed` 状态生效：重置策略、记录 `user-restart`、广播 `failed:false` 重置、重新 fork；其他状态一律返回 false |
| `connect(webContents)` | 为页面登记客户端，并按当前状态分流：`ready` 立即发端口；`failed` 只发失败重置；其他状态放入 `pendingConnects` 并尝试启动 |
| `revoke(webContents)` | 先移除待连接项，再发送带 `revoked: true` 的重置事件，明确告知渲染层「端口被收回」 |
| `post(message, transfer?)` | 子进程不存在或正在 `stopping` 时返回 false；否则转发报文与随附端口 |
| `kill()` | **仅**在 `ready` 状态生效：在 macOS/Linux 上对 pid 发 `SIGKILL`，在 Windows 上调用 `child.kill()`。它不是停止，而是「当作崩溃处理」，因此随后会进入 `waiting`/`failed` |
| `stop(timeoutMs?, shutdownMessage?)` | 终态操作：置 `shutDown`、清重启计时、清待连接、发送退出请求，并按 6 s + 2 s 的阶梯终止；此后不会再有重启 |

`kill()` 与 `stop()` 的差异值得特别强调：`kill()` 用于「进程还在但已不响应」的看门狗场景（例如插件 ping 超时），它保留自动重启能力；`stop()` 用于应用退出或彻底关闭能力，`shutDown` 一旦置位，`start()` 与 `restart()` 都不会再工作。

**本节源码**
- [utility-host.ts:95-200](file://src/main/utility-host.ts#L95-L200)

### 端口分发：每个 `WebContents` 一条 `MessageChannelMain`

端口分发只在 `handOff()` 中发生，条件严格：

- 页面未被销毁；
- 子进程存在；
- 配置了 `channel` 与 `connectMessage`（Plugin Host 两者都没有，因此永远不会向页面发端口）；
- 页面没有处于崩溃态（`isCrashed()`），因为崩溃页面加载后会重新请求。

满足条件时，从 `BrowserWindow.fromWebContents(webContents)` 取窗口 id（取不到时为 `-1`），创建一对端口，先把 `port2` 通过 `${channel}:port` 交给页面，再把 `connectMessage(windowId, webContents)` 连同 `port1` 交给子进程。若 `webContents.postMessage` 抛出（页面 frame 正在消失），只记录一条警告并返回，页面稍后会再次请求。

```mermaid
sequenceDiagram
    participant R as "页面 WebContents"
    participant U as "UtilityHost"
    participant H as "Host 子进程"
    R->>U: connect(webContents)（IPC）
    U->>U: clients.add 并注册 once('destroyed')
    alt 状态为 ready
        U->>U: handOff(webContents)
    else 状态为 failed
        U-->>R: agent-host:reset {failed:true}
    else 其他状态
        U->>U: pendingConnects.set(webContents.id)
        U->>H: start() / spawn()
        H-->>U: host:ready
        U->>U: 清空 pendingConnects
        U->>U: 逐个 handOff
    end
    U->>R: agent-host:port（transfer port2）
    U->>H: host:connect（transfer port1）
```

**图表源码**
- [utility-host.ts:111-137](file://src/main/utility-host.ts#L111-L137)
- [utility-host.ts:241-263](file://src/main/utility-host.ts#L241-L263)
- [utility-host.ts:318-333](file://src/main/utility-host.ts#L318-L333)

`connectMain()` 是同一机制的另一种用法：它不经过 `pendingConnects`，只在 `ready` 时创建端口，把 `host:connect`（`windowId = -1`）发给子进程并返回 `port2`；任何一步失败都会关闭两端并返回 null。刘海岛用它拿到一条「像窗口一样」的端口。

**本节源码**
- [agent-host.ts:562-580](file://src/main/agent-host.ts#L562-L580)

### `pendingConnects`：进程未就绪时的连接请求

`pendingConnects` 是一个以 `webContents.id` 为键的 `Map`，它同时承担三件事：

1. **去重**：同一页面在未就绪期间多次请求，只会保留一条记录。
2. **延迟兑现**：`ready` 报文到达时，先复制并清空 Map，再逐个 `handOff`，保证「就绪 → 发端口」之间没有并发插入的窗口。
3. **丢弃语义**：进程失败、`stop()`、页面销毁时都会清理对应项，避免把端口发给已经不存在的页面。

页面销毁的清理发生在 `connect()` 首次登记客户端时注册的 `once('destroyed')` 回调里：同时从 `clients` 与 `pendingConnects` 删除。`handOff` 与 `sendReset` 还会各自再检查一次 `isDestroyed()`，形成双保险。

**本节源码**
- [utility-host.ts:111-146](file://src/main/utility-host.ts#L111-L146)
- [utility-host.ts:241-263](file://src/main/utility-host.ts#L241-L263)

### 端口重置：`<channel>:port` 与 `<channel>:reset`

`sendReset(webContents, failed, revoked)` 通过 `webContents.send(`${channel}:reset`, event)` 把 `HostResetEvent` 发给渲染层：

- 正常重启用：`{ failed: false }`；
- 预算耗尽：`{ failed: true }`；
- 主动收回：`{ failed: true, revoked: true }`。

三类时机：

| 时机 | `failed` | 说明 |
| --- | --- | --- |
| 崩溃后安排重启（`scheduleRestart`，非放弃） | false | 页面应丢弃旧端口，等新进程起来后重新请求 |
| 崩溃预算耗尽（`failed`） | true | 页面应展示失败态，等待用户触发重启 |
| 用户显式 `restart()` | false | 崩溃计数清零后的重新握手 |
| `revoke()` | true（带 `revoked`） | 主进程主动收回端口 |

Host 重启后，旧端口随旧进程一起失效，但渲染层并不自动知道这一点；`<channel>:reset` 就是「请重新握手」的信号。渲染层收到后关闭旧端口、通过 IPC 再次调用 `connect()`，此时监管器要么立即发新端口（已 ready），要么把它排入 `pendingConnects`，等新进程 ready 后兑现。重新握手期间，主进程还会通过 `startMessages` 把密钥、配色、电量、浏览器标签、窗口节拍等状态重新推给新进程，避免重启后出现「端口通了但状态是空的」。

**本节源码**
- [utility-host.ts:299-343](file://src/main/utility-host.ts#L299-L343)
- [agent-host.ts:463-502](file://src/main/agent-host.ts#L463-L502)
- [ipc.ts](file://src/shared/ipc.ts)

### `RestartPolicy`：退避、健康期与崩溃预算

`RestartPolicy` 的三项机制共同防止「崩溃风暴」：

1. **指数退避**：第 n 次重试等待 `min(500 × 2^n, 30 000)` 毫秒，即 0.5 s、1 s、2 s、4 s……最高 30 s。进程反复起不来时，重试频率会被迅速压低。
2. **健康期重置**：`ready()` 记录 `healthySince`；若进程从就绪到崩溃已存活满 60 s，`crashed()` 会先把尝试次数清零，下一次崩溃从 0.5 s 重新开始。这避免了「偶发崩溃累积成永久长延迟」。
3. **崩溃窗口与预算**：每次崩溃先过滤掉 120 s 之前的时间戳，再记录本次；当窗口内累计达到 5 次时返回 `give-up`，监管器进入 `failed`，不再自动重启。

`reset()` 会清空尝试次数、崩溃时间数组与健康起点，只被用户的显式 `restart()` 调用。这是「failed 只接受用户显式 restart」的策略基础：自动路径永远无法清零预算，否则崩溃风暴只会换个节拍继续。

```mermaid
sequenceDiagram
    participant H as "Host 子进程"
    participant U as "UtilityHost"
    participant P as "RestartPolicy"
    participant R as "页面"
    H-->>U: exit(code)
    U->>U: child=null、清就绪计时、onExit(clean)
    U->>P: crashed(now)
    alt 120 s 内累计 5 次
        P-->>U: give-up
        U->>U: status=failed、清 pendingConnects
        U-->>R: :reset {failed:true}
        Note over U: 只有 restart() 能离开 failed
    else 允许重试
        P-->>U: restart {delayMs}
        U->>U: status=waiting、resetClients(false)
        U-->>R: :reset {failed:false}
        U->>U: setTimeout(delayMs) 后 spawn()
    end
```

**图表源码**
- [restart-policy.ts:19-50](file://src/main/restart-policy.ts#L19-L50)
- [utility-host.ts:275-316](file://src/main/utility-host.ts#L275-L316)

### `AgentHost`：主进程侧的 Host 适配层

`AgentHost` 把 `UtilityHost` 包装成一份具体服务集合。它在构造时把 `MainToHost` / `HostToMain` 作为泛型参数，一次性配置好 init、startMessages、connectMessage、shutdownMessage 与各回调。

#### 启动握手：`init` 与 `startMessages`

每次 `spawn()` 都会先发送一条 `host:init`，其内容决定 Host 的运行环境与可用能力：

- 用户数据目录、应用版本、平台、是否打包；
- Node 运行时描述 `electronNodeRuntime()`；
- 假 Agent 路径（打包时读环境变量 `KETTU_FAKE_AGENT`，开发时指向 `tools/fake-agent/main.ts`）；
- 线程 worker、用量 worker、会话路由、Cline Host 的模块路径；
- MCP bridge 可执行文件路径（打包时位于 `resources/helpers`，开发时位于 `out/helpers`）；
- 初始设置、User-Agent，以及 `canResolveSystemProxy`、`hasMainBrowser`、`isDesktopApp` 能力标记。

其中会话路由路径经过 `unpackedPath()` 处理：打包后把 `app.asar` 改写为 `app.asar.unpacked`，因为路由器运行在用户自己的 Node.js 上，读不到 asar 内部。

紧随其后的 `startMessages` 是「进程重启后必须立刻恢复的状态」：

1. `host:market-keys`：Marketplace 密钥与 OAuth 登录快照；
2. `host:color-mode`：当前配色；
3. `host:battery`：仅在能取到电量时发送；
4. `host:browser-tabs-sync`：本地会话的桌面浏览器标签；
5. 每个窗口的 `host:window-pace`：补丁节流间隔。

因为 `startMessages` 在**每次**启动时都会执行，这些状态在 Host 重启后会自动重放；主进程侧还保留 `windowPaces` 字典，确保重放内容不依赖窗口是否仍然存在。

**本节源码**
- [agent-host.ts:440-502](file://src/main/agent-host.ts#L440-L502)
- [agent-host.ts:536-560](file://src/main/agent-host.ts#L536-L560)

#### 控制报文：`MainToHost` 与 `HostToMain`

`MainToHost` 与 `HostToMain` 在 `src/shared/host-control.ts` 中定义；`AgentHost` 实际收发的报文可归为以下几类：

| 方向 | 报文 | 触发/用途 |
| --- | --- | --- |
| 主进程 → Host | `host:init`、`host:settings`、`host:market-keys`、`host:color-mode`、`host:battery`、`host:browser-tabs-sync`、`host:window-pace`、`host:connect`、`host:shutdown` | 初始化、状态推送、端口交接、退出 |
| 主进程 → Host | `host:permission-answer`、`host:power`、`host:log-level`、`host:busy-request`、`host:grant` | 权限答复、休眠/唤醒、日志级别、忙碌查询、附件授权 |
| 主进程 → Host | `host:artifact-content-request`、`host:artifact-list-request`、`host:artifact-import-request`、`host:artifact-export-request`、`host:artifact-runtime`、`host:artifact-runtime-cancel` | 产物读取、列举、导入、导出、运行时调用与取消 |
| 主进程 → Host | `host:plugin-port`、`host:browser-waiting`、`host:browser-handed-back`、`host:browser-tabs`、`host:browser-origin-ask`、`host:browser-origin-answer` | 插件端口、浏览器等待与状态回传 |
| 主进程 → Host | `trash-result`、`reveal-path-result`、`open-browser-result`、`decision-render-result`、`file-access-*-result`、`proxy-result`、`mcp-*-result`、`plugin-secret-result`、`bot-*-result`、`provider-key-result`、`ashare-result`、`settings-result`、`browser-result` | 对 Host 请求的应答 |
| Host → 主进程 | `host:ready`、`host:stopped`、`host:plugin-host`、`host:plugin-themes`、`host:plugin-state`、`host:service-port` | 生命周期、插件需求与状态、产物服务端口 |
| Host → 主进程 | `host:trash-call`、`host:reveal-path`、`host:open-browser`、`host:decision-render` | 桌面动作请求 |
| Host → 主进程 | `host:file-access-probe`、`host:file-access-pick-copy`、`host:file-access-copy-protected`、`host:file-access-reopen` | 文件访问探测、选择复制、受保护复制、重开授权 |
| Host → 主进程 | `host:resolve-proxy`、`host:mcp-install`、`host:mcp-backup-key`、`host:plugin-secret`、`host:bot-webhook-secret`、`host:bot-channel-secret`、`host:provider-key`、`host:market-oauth` | 网络代理、密钥写入、OAuth 登录状态 |
| Host → 主进程 | `host:ashare-call`、`host:settings-call`、`host:browser-call` | A 股工具、设置工具、浏览器工具 |
| Host → 主进程 | `host:artifact-content`、`host:artifact-list`、`host:artifact-import`、`host:artifact-export`、`host:artifact-runtime-answer`、`host:granted` | 对主进程请求的应答 |
| Host → 主进程 | `host:media-grant`、`host:media-revoke`、`host:attention`、`host:sound`、`host:badge`、`host:waiting`、`host:live-activity`、`host:seen`、`host:busy-changed`、`host:busy`、`host:routines-working`、`host:bot-work-working`、`host:agent-processes`、`host:first-start`、`host:artifacts-changed`、`host:sessions-ended`、`host:browser-origin-decide`、`host:browser-turn-ended`、`host:browser-ask-answer` | 媒体授权、通知、角标、忙碌、例行任务、进程树、产物变更、会话结束、浏览器交互结果 |

`host:external-mcp-status` 在 `receive()` 中有分支但当前不执行任何动作；任何未知类型都会记录一条警告后被忽略。所有报文处理都经过 `isSafeInteger`、类型判断等防御性校验，畸形数据不会写入主进程状态。

```mermaid
flowchart TD
    IN["HostToMain 报文"] --> T{"message.type"}
    T -->|"host:browser-call"| B["deps.browser → browser-result"]
    T -->|"host:ashare-call"| A["runAshareToolCall → ashare-result"]
    T -->|"host:settings-call"| S["deps.settingsCall → settings-result"]
    T -->|"host:mcp-install"| M["deps.installMcp → mcp-install-result"]
    T -->|"host:artifact-* 应答"| C["挂起请求 Map 的 resolver"]
    T -->|"host:granted"| G["GrantRequests.answered"]
    T -->|"host:plugin-host"| P["deps.pluginHost(run)"]
    T -->|"host:agent-processes"| PT["记录进程树 pid"]
    T -->|"host:artifacts-changed"| AC["ContentCache.clear()"]
    T -->|"其他通知/状态"| O["deps.onXxx 回调"]
```

**图表源码**
- [agent-host.ts:895-1245](file://src/main/agent-host.ts#L895-L1245)
- [host-control.ts](file://src/shared/host-control.ts)

#### Artifacts：导出、导入与文件校验

产物能力是适配层里校验最密集的部分，主进程不信任 Host 返回的任何结构：

- **导入**：`artifactImport(path, project)` 发送 `host:artifact-import-request`，10 s 内没有答复（`IMPORT_TIMEOUT_MS`）就返回 `unavailable`；Host 未就绪时直接返回 `unavailable`。答复必须匹配 `ARTIFACT_ID`，或 `failed` 属于固定集合：`too_large`、`too_many`、`no_index`、`bad_name`、`not_utf8`、`unreadable`、`unavailable`。
- **导出**：`artifactExport(id, version, format, sheet?, results?)` 发送 `host:artifact-export-request`，超时为 120 s（`EXPORT_TIMEOUT_MS`），因为 Host 可能需要转换整个版本。合法结果只有三种：`not_found`；`failed` 且带 `message`；`exported` 且 `title` 为字符串、文件数为 1 到 `VERSION_FILES`、每个文件的路径都满足 `artifactPathProblem(path) === null` 且 `bytes` 是 `Uint8Array`。不符合结构的结果会被替换为统一的失败结果。
- **内容清单**：`artifactContent(id, version)` 通过 `ContentCache` 请求；答复若为 `found`，要求 `version ≥ 1`、文件数不超过 `VERSION_FILES`、每个路径通过 `artifactPathProblem`、`key` 为 64 位十六进制、`type.format` 在 1 到 1000 之间、`ownerAccountId` 合法。超时为 10 s。
- **列举**：`artifacts()` 要求 `kind === 'listed'` 且数组不超过 1 000 000 项，每项 id 匹配 `ARTIFACT_ID`、版本为正整数、时间戳有限、`deleted` 为布尔值。
- **运行时**：`artifactRuntime()` 把页面的消息转给 Host，答复按流式投递；`isLastAnswer` 为真时自动释放请求；返回的取消函数会发送 `host:artifact-runtime-cancel`。

```mermaid
sequenceDiagram
    participant W as "主进程调用方"
    participant AH as "AgentHost"
    participant H as "Agent Host 子进程"
    W->>AH: artifactExport(id, version, format, sheet?, results?)
    alt Host 未就绪
        AH-->>W: {kind:'failed', message: agentHost.down}
    else 就绪
        AH->>H: host:artifact-export-request
        H-->>AH: host:artifact-export
        AH->>AH: isExportResult 结构校验
        alt 校验失败
            AH-->>W: {kind:'failed'}
        else 超过 120 s 未答复
            AH-->>W: {kind:'failed', message: agentHost.silent}
        else 合法
            AH-->>W: {kind:'exported', title, files}
        end
    end
```

**图表源码**
- [agent-host.ts:261-390](file://src/main/agent-host.ts#L261-L390)
- [agent-host.ts:832-890](file://src/main/agent-host.ts#L832-L890)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [artifact-types.ts](file://src/shared/artifact-types.ts)

#### `ContentCache`：去重与失效

`ContentCache` 以 `${id}/${version ?? 'latest'}` 为键保存「版本文件清单」的 Promise，最多保留 64 条。它的必要性来自 Chromium 的行为：自定义协议上的外部 SVG 会按每个 `<use>` 各取一次，页面可能在短时间内对同一版本发起数百次请求。

实现上有三个细节：

1. **缓存的是 Promise**，因此并发请求会共享同一次往返；
2. **只缓存成功结果**：`kind !== 'found'` 的答复在返回前会把自己从缓存移除，下次重新询问；
3. **失效点**：`host:artifacts-changed` 与 Host 退出都会调用 `clear()`，避免向页面提供已删除或已变更的旧版本。

**本节源码**
- [content-cache.ts:1-39](file://src/main/artifacts/content-cache.ts)
- [agent-host.ts:663-682](file://src/main/agent-host.ts#L663-L682)
- [agent-host.ts:1200-1245](file://src/main/agent-host.ts#L1200-L1245)

#### 授权请求表 `GrantRequests`

附件授权是「主进程必须等 Host 真正持有路径之后才通知渲染层」的场景。`GrantRequests` 用自增 `requestId` 维护挂起请求：

- `request(post)` 注册回调并设置 5 s（`GRANT_TIMEOUT_MS`）超时；
- `post` 返回 false（Host 不存在）时立即以失败结算；
- `answered(requestId)` 在收到 `host:granted` 时成功结算；
- `failAll()` 在 Host 退出时让所有等待方收到统一的「Host 已停止」错误。

`AgentHost.grant()` 在未就绪时直接以 `attachments.hostDown` 拒绝，空数组则立即完成。

**本节源码**
- [grant-requests.ts:1-39](file://src/main/grant-requests.ts)
- [agent-host.ts:700-720](file://src/main/agent-host.ts#L700-L720)

#### A 股工具调用：转交 `runAshareToolCall`

A 股工具调用不经过任何远端服务：Host 发来 `host:ashare-call`，`AgentHost` 把 `callId` 与 `call` 交给 `runAshareToolCall`，并附上用户数据目录、文档目录与广播回调；结果以 `ashare-result` 回传。广播回调最终落到 `deps.broadcastAshareChange`，用于把本地数据变更通知渲染层。

A 股的股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等内容均以本地 JSON/Markdown 文件形式存在（位于工作区根目录或用户数据目录），变更事件类型来自 `src/shared/ashare-stocks.ts`。相关研究输出仅供研究参考，**不构成投资建议**。数据模型、工具集合与界面细节见《A 股专章》，本章只负责把调用安全地转交出去。

**本节源码**
- [agent-host.ts:1058-1070](file://src/main/agent-host.ts#L1058-L1070)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)

#### 浏览器调用

`host:browser-call` 的处理是一个典型的「校验—转交—回传」流程：

1. 校验 `callId` 为安全整数、`sessionId` 与 `tool` 为字符串、`args` 为对象；
2. 调用 `deps.browser`（在构造后注入），并把 `projectPath`、可选 `allowTab` 一并传入；
3. 成功时回传 `browser-result` 携带 `result`，失败时回传 `error`；未注入实现时返回 `no_page`；
4. 调用抛出异常时返回 `invalid`，并记录警告。

此外还提供 `browserWaiting`（让 Host 知道调用正在等待新来源授权）、`browserHandedBack`（用户交还页面）、`browserTabs` / `syncBrowserTabs`（标签同步）、`originAsked` / `originAnswered`（来源询问与答复），以及 `host:browser-origin-decide`、`host:browser-turn-ended`、`host:browser-ask-answer` 三个回调入口。浏览器本身的实现位于 `src/main/browser/`，本章不展开。

**本节源码**
- [agent-host.ts:752-830](file://src/main/agent-host.ts#L752-L830)
- [agent-host.ts:1247-1273](file://src/main/agent-host.ts#L1247-L1273)

#### 媒体授权

`host:media-grant` 的载荷必须通过校验：令牌匹配 `MEDIA_TOKEN`、路径非空且不超过 8192 字符、MIME 类型合法、`sessionId` 为 null 或字符串；通过后才交给 `deps.onMediaGrant`。`host:media-revoke` 接受 null（表示全部撤销）或字符串会话 id。Host 退出时，`AgentHost` 无条件调用 `onMediaRevoke(null)`，确保旧进程授予的文件不会继续被媒体协议读取。

**本节源码**
- [agent-host.ts:1200-1220](file://src/main/agent-host.ts#L1200-L1220)
- [agent-host.ts:1290-1330](file://src/main/agent-host.ts#L1290-L1330)
- [media.ts](file://src/shared/media.ts)

#### 设置调用

`host:settings-call` 是同步转交：调用 `deps.settingsCall(message.call)`，把结果放进 `settings-result`；未注入实现时返回固定错误文案「This build keeps no settings for agents.」。设置的结构与默认值由 `HostSettings` 与主进程设置模块负责，适配层只保证 `callId` 合法。

**本节源码**
- [agent-host.ts:1072-1082](file://src/main/agent-host.ts#L1072-L1082)

#### MCP 安装与密钥写入

Host 侧不直接接触操作系统密钥库，所有敏感值都通过 `callId` 请求主进程写入：

| 报文 | 主进程动作 | 应答 |
| --- | --- | --- |
| `host:mcp-install` | `deps.installMcp(entries)` | `mcp-install-result {error}` |
| `host:mcp-backup-key` | `deps.mcpBackupKey()` | `mcp-backup-key-result {error}` |
| `host:plugin-secret` | `deps.pluginSecret(pluginId, key, value)` | `plugin-secret-result {error}` |
| `host:bot-webhook-secret` | `deps.botWebhookSecret(entryId, value)` | `bot-webhook-secret-result {error}` |
| `host:bot-channel-secret` | `deps.botChannelSecret(connectionId, values)` | `bot-channel-secret-result {error}` |
| `host:provider-key` | `deps.providerKey(providerId, value)` | `provider-key-result {error}` |

约定是「`error === null` 表示已落盘」；未注入实现时返回对应的固定错误，而不是静默成功。

**本节源码**
- [agent-host.ts:1025-1075](file://src/main/agent-host.ts#L1025-L1075)

#### Market Keys

Marketplace 的密钥与 OAuth 状态由主进程的 `market-keys` 模块持有：

- 每次启动通过 `startMessages` 发送 `host:market-keys`；
- 运行期变更通过 `pushMarketKeys(contents)` 发送；
- Host 请求变更 OAuth 状态时发 `host:market-oauth`，由 `deps.onMarketOAuth(serverId, state)` 交回主进程校验。

因此 Host 永远不持久化这些密钥，只持有主进程推送的快照。

**本节源码**
- [agent-host.ts:463-480](file://src/main/agent-host.ts#L463-L480)
- [agent-host.ts:588-596](file://src/main/agent-host.ts#L588-L596)
- [agent-host.ts:1100-1105](file://src/main/agent-host.ts#L1100-L1105)
- [market-keys.ts](file://src/main/market-keys.ts)

#### 进程树清理

Host 可能派生出 Agent 子进程。Host 通过 `host:agent-processes` 上报 `{pid, startedAt}` 列表，`AgentHost` 只接受 `pid > 1` 且时间戳有限的条目。

当 Host 非干净退出（崩溃或被 kill）且存在记录时，`AgentHost` 以 Host 消失时刻为 `seenAt`，调用 `stopTrees(processControl(platform), trees, GRACE_MS)`，在 2 s 宽限后强制清理；清理失败只记录警告。若 Host 是干净停止（`cleanStop` 为 true），则跳过了这一步，因为 Host 已自行结束了它启动的 Agent。

**本节源码**
- [agent-host.ts:1084-1098](file://src/main/agent-host.ts#L1084-L1098)
- [agent-host.ts:1290-1330](file://src/main/agent-host.ts#L1290-L1330)
- [process-tree.ts](file://src/agent-host/process-tree.ts)

#### Host 退出时的整体收尾

`AgentHost.exited(clean)` 是一份完整的「能力降级清单」，按顺序：

1. `deps.pluginHost(false)`：插件 Host 随 Agent Host 一起关闭；
2. 所有忙碌请求返回空数组；
3. 清空插件权限与标题快照，若有变化则通知主进程；
4. `grants.failAll()`、所有内容/导入/导出/列表/运行时请求以失败或空值结算；
5. `contents.clear()`；
6. 撤销全部媒体授权，清空产物服务端口；
7. 例行任务与 Bot 工作状态置 false，角标归零，忙碌计数归零；
8. 调用 `deps.onDown()`；
9. 清理遗留进程树（非干净退出时）。

这一设计保证「Host 不在」时，主进程的其他模块拿到的是一致的安全值，而不是永久挂起的 Promise。

**本节源码**
- [agent-host.ts:1290-1330](file://src/main/agent-host.ts#L1290-L1330)

### `PluginHost`：按需启动

Plugin Host 只在 Agent Host 明确声明「有插件脚本要跑」时存在。`AgentHost` 收到 `host:plugin-host` 后调用 `deps.pluginHost(message.run === true)`，最终落到 `PluginHost.setWanted(run)`。

它的 `UtilityHost` 配置与 Agent Host 有两处关键差异：**没有 `channel`**，**没有 `connectMessage`**。因此它不会向任何页面分发端口；唯一的端口通过 `deps.handPort(port2)` 交给 `AgentHost.pluginPort(port1)`，再由 Agent Host 以 `host:plugin-port` 接收。

```mermaid
sequenceDiagram
    participant AG as "Agent Host 子进程"
    participant AH as "AgentHost"
    participant PH as "PluginHost"
    participant P as "Plugin Host 子进程"
    AG-->>AH: host:plugin-host {run:true}
    AH->>PH: setWanted(true)
    alt 已有实例且 ready
        PH->>AH: handPort(port2)
        AH->>AG: host:plugin-port（transfer port1）
    else 已有实例但未就绪
        PH->>PH: host.restart()（仅 failed 会真正重启）
    else 无实例
        PH->>P: 新建 UtilityHost 并 start()
        P-->>PH: plugin-host:ready
        PH->>PH: watch.start()
        PH->>AH: handPort(port2)
        AH->>AG: host:plugin-port
        loop 每个 ping 间隔
            PH->>P: plugin-host:ping
            P-->>PH: plugin-host:pong
        end
    end
    AG-->>AH: Host 退出
    AH->>PH: setWanted(false)
    PH->>P: plugin-host:shutdown
```

**图表源码**
- [plugin-host.ts:26-78](file://src/main/plugin-host.ts#L26-L78)
- [agent-host.ts:908-915](file://src/main/agent-host.ts#L908-L915)
- [agent-host.ts:750-758](file://src/main/agent-host.ts#L750-L758)

生命周期细节：

- **启动**：第一次需要时创建 `UtilityHost`，`init` 携带 QuickJS 的 wasm 资源路径；就绪后启动看门狗并交端口。
- **重复请求**：已有实例且 ready 时只重新交端口（Agent Host 重启后会再次索要）；未就绪时调用 `restart()`——注意 `UtilityHost.restart()` 只在 `failed` 生效，`starting` 时是空操作，`waiting` 时已有定时重启，因此不会产生重复进程。
- **停止**：`stop()` 先把 `this.host` 置空，再停止看门狗与子进程，避免旧实例的迟到回调影响新实例（`onReady`/`onExit` 里都有 `this.host === host` 判断）。
- **重建**：停止后再次需要时，因为 `this.host` 为 null，会创建一个全新的 `UtilityHost` 并启动，旧进程的端口与状态不会被复用。
- **端口交接失败**：`handPort` 中若 `post` 或 `deps.handPort` 任一失败，两端端口都会关闭，不会泄漏。

#### `PluginHostWatch`：ping/pong 与超时 kill

看门狗是纯定时器逻辑：按 `PLUGIN_HOST_PING_INTERVAL_MS` 周期发送带自增 id 的 `plugin-host:ping`，同一时刻只允许一个未答复的 ping；超过 `PLUGIN_HOST_PING_TIMEOUT_MS` 仍未收到匹配 id 的 `plugin-host:pong`，就停止自身并触发「静默」回调——在 `PluginHost` 中该回调是 `host.kill()`。

`kill()` 会把插件进程当作崩溃处理：SIGKILL（非 Windows）后进入重启流程，最多重试到预算耗尽。这样「脚本卡死」不会表现为「插件永远不响应」，而是「进程被替换、能力短暂不可用」。

```mermaid
stateDiagram-v2
    [*] --> 空闲
    空闲 --> 等待pong : "间隔到期：发送 ping(id)"
    等待pong --> 空闲 : "收到匹配的 pong"
    等待pong --> 已停止 : "超时：stop() + silent() → kill()"
    已停止 --> [*]
    note right of 等待pong : "waitingFor 非空时不再发新 ping"
```

**图表源码**
- [plugin-host-watch.ts:1-46](file://src/shared/plugin-host-watch.ts#L1-L46)
- [plugin-host.ts:17-24](file://src/main/plugin-host.ts#L17-L24)
- [plugin-host.ts:34-52](file://src/main/plugin-host.ts#L34-L52)

### 主进程对外暴露的 Host 服务方法与事件

#### `AgentHost` 方法

| 方法 | 作用 | 未就绪时的行为 |
| --- | --- | --- |
| `state` / `history()` | 当前状态与最多 100 条生命周期历史 | 始终可读 |
| `start()` / `connect()` / `revoke()` | 启动、连接页面、收回端口 | 走监管器规则 |
| `restart()` | 仅 `failed` 生效 | 无操作 |
| `setWindowPace(windowId, paceMs)` / `forgetWindowPace(windowId)` | 设置/清除窗口补丁节拍，并同步给 Host | 记录仍会更新，`post` 失败仅不通知 |
| `connectMain()` | 刘海岛自用端口 | 返回 null |
| `pushSettings` / `pushMarketKeys` / `pushColorMode` | 推送设置、密钥、配色 | `post` 返回 false |
| `answerPermission` / `power` / `battery` / `setLogLevel` | 权限答复、休眠唤醒、电量、日志级别 | `post` 返回 false |
| `busy(timeoutMs)` | 查询忙碌会话 | 立即返回 `[]` |
| `pluginPermissionSnapshot()` | 插件权限与标题副本 | 始终可读 |
| `grant(grants)` | 附件授权，等待 Host 真正持有 | 以 `attachments.hostDown` 拒绝 |
| `artifactContent(id, version)` | 版本文件清单 | `{kind:'failed'}` |
| `artifacts()` | 产物列举 | `null` |
| `artifactRuntime(artifactId, message, answer)` | 页面运行时调用，返回取消函数 | 立即回 `failed` 并返回空取消函数 |
| `artifactImport(path, project)` | 导入产物 | `unavailable` |
| `artifactExport(...)` | 导出产物 | `failed`（`agentHost.down`） |
| `browserWaiting` / `browserHandedBack` / `browserTabs` / `syncBrowserTabs` / `originAsked` / `originAnswered` | 浏览器协作报文 | `post` 返回 false |
| `pluginPort(port)` | 把插件端口转交 Host | 返回 false |
| `stop()` | 优雅停止 | — |

#### `PluginHost` 方法

| 方法 | 作用 |
| --- | --- |
| `setWanted(run)` | 按需启动、重复交端口或停止；`false` 时调用 `stop()` |
| `stop()` | 停止子进程与看门狗，实例置空，后续需要时重建 |

#### 事件

| 事件 | 载体 | 含义 |
| --- | --- | --- |
| `agent-host:port` | `webContents.postMessage` + `MessagePortMain` | 把一个新端口交给页面；页面应立刻开始使用 |
| `agent-host:reset` | `webContents.send` + `HostResetEvent` | 端口失效或能力失败；`failed` 表示是否进入失败态，`revoked` 表示主动收回 |
| `UtilityHostEvent` | `history()` | `start`、`ready`、`exit`、`crash`、`restart-scheduled`、`failed`、`user-restart`，各带时间戳与可选细节 |
| `state` | `AgentHost.state` | 七个生命周期状态之一 |

**本节源码**
- [agent-host.ts:506-890](file://src/main/agent-host.ts#L506-L890)
- [plugin-host.ts:26-78](file://src/main/plugin-host.ts#L26-L78)
- [utility-host.ts:25-31](file://src/main/utility-host.ts#L25-L31)
- [utility-host.ts:345-370](file://src/main/utility-host.ts#L345-L370)

## 依赖分析

主进程模块的依赖方向是单向的：

```mermaid
graph TD
    AH["agent-host.ts"] --> UH["utility-host.ts"]
    PH["plugin-host.ts"] --> UH
    UH --> RP["restart-policy.ts"]
    UH --> IPC["shared/ipc.ts"]
    UH --> DBG["main/debug-mode.ts"]
    UH --> LOG["main/log.ts"]
    AH --> HC["shared/host-control.ts"]
    AH --> CC["artifacts/content-cache.ts"]
    AH --> GR["grant-requests.ts"]
    AH --> AA["ashare-actions.ts"]
    AH --> MK["market-keys.ts"]
    AH --> PT["agent-host/process-tree.ts"]
    AH --> AF["shared/artifact-files.ts"]
    AH --> AT["shared/artifact-types.ts"]
    AH --> MD["shared/media.ts"]
    PH --> PHM["shared/plugin-host.ts"]
    PH --> PHW["shared/plugin-host-watch.ts"]
    PHW --> PHM
```

**图表源码**
- [utility-host.ts:1-14](file://src/main/utility-host.ts#L1-L14)
- [agent-host.ts:1-64](file://src/main/agent-host.ts#L1-L64)
- [plugin-host.ts:1-10](file://src/main/plugin-host.ts#L1-L10)
- [plugin-host-watch.ts:1-6](file://src/shared/plugin-host-watch.ts#L1-L6)

值得注意的耦合点：

- **`UtilityHost` 不依赖任何业务模块**，只依赖 Electron、日志、调试与 `RestartPolicy`，因此可被两条 Host 复用。
- **`AgentHost` 是唯一知道全部业务报文的地方**，依赖面最宽；它通过 `AgentHostDeps` 反向注入能力，主进程在构造时才提供浏览器、设置、密钥等实现，避免循环依赖。
- **`PluginHost` 不依赖 `AgentHost`**：它只接受一个 `handPort` 回调，由主进程的装配代码把 `port2` 转交给 `AgentHost.pluginPort`。
- **模块路径通过 `?modulePath` 导入**，由构建工具解析；MCP bridge 则是运行时可执行文件，开发与打包路径不同。

## 性能考量

- **端口隔离而非广播**：每个页面一条 `MessageChannelMain`，避免所有窗口共用一条通道造成的队头阻塞；`pendingConnects` 按 id 去重，重复请求不会产生多份端口。
- **内容缓存**：`ContentCache` 保留 64 条版本清单，把「同一版本被数百次请求」压缩为一次往返；只缓存成功结果，失败会重新询问，避免把瞬时故障固化。
- **历史有界**：生命周期事件最多 100 条，长时间运行不会无限增长。
- **日志行切分**：`forwardOutput` 按行增量处理 stdout/stderr，保留未完成的尾部片段，避免大块输出被截断。
- **超时分层**：就绪 20 s、内容/列举/导入 10 s、导出 120 s、授权 5 s，分别对应不同量级的操作，既不过早放弃转换，也不让普通请求长期挂起。
- **退避重启**：指数退避把反复崩溃的重试成本快速压低，健康期重置又避免正常长期运行后出现不必要的长延迟。
- **停止阶梯**：6 s 请求 + 2 s 宽限 + SIGKILL，保证退出路径不会被卡死的子进程无限阻塞。
- **崩溃后进程树清理**：只清理 Host 上报过、且 `pid > 1` 的条目，并以 2 s 宽限终止，减少孤儿进程占用资源。

## 排查指南

### Host 未就绪

**表现**：能力调用返回「未就绪」语义值（`artifactContent` 为 `failed`、`artifacts()` 为 null、`busy()` 为 `[]`、`grant()` 被拒绝），或页面收不到端口。

**步骤**：
1. 读取 `AgentHost.state` 与 `history()`，确认当前处于 `starting`、`waiting`、`failed` 还是 `stopping`。
2. 若历史中只有 `start` 而没有 `ready`，检查日志中的 `No ready message within 20000 ms; killing it`——进程在 20 s 内没有完成握手。
3. 检查转发的 stderr（监管器以 `warn` 级别输出）与 Host 自身日志，定位初始化阶段的异常。
4. 核对 `host:init` 依赖的路径是否存在：假 Agent 路径、线程/用量 worker、会话路由（打包后应指向 `app.asar.unpacked`）、MCP bridge 可执行文件。
5. 若 `connect()` 之后长期无端口，确认 `channel` 与 `connectMessage` 均已配置（Plugin Host 不应期待页面端口）。

### Host 崩溃循环

**表现**：`history()` 中反复出现 `crash` 与 `restart-scheduled`，最终出现 `failed`。

**步骤**：
1. 查看 `crash` 事件的 `detail`（退出码）与 `restart-scheduled` 的延迟，确认退避是否按 0.5 s、1 s、2 s……递增。
2. 若 120 s 内累计 5 次崩溃，监管器会进入 `failed` 并停止自动重启；这是预期行为，不是故障。
3. 检查 stderr 中被转发的错误行；注意 `kill()`（例如插件 ping 超时）也会计入崩溃预算。
4. 修复根因后调用 `restart()`：只有它能清零崩溃计数并重新启动；单纯调用 `start()` 在 `failed` 状态下无效。
5. 若日志出现 `Stopping N agent process tree(s) left by the host`，说明崩溃留下了 Agent 子进程，需同时排查其失败原因。

### 端口断开

**表现**：渲染层收到 `agent-host:reset`，或页面上的请求突然全部失败。

**步骤**：
1. 判断 `failed` 字段：`false` 表示 Host 即将重启（`waiting`），`true` 表示预算耗尽或端口被 `revoke`；若同时有 `revoked`，说明是主进程主动收回。
2. 页面应关闭旧端口并通过 IPC 重新调用 `connect()`；确认渲染层没有继续复用旧 `MessagePort`。
3. 若重置后一直拿不到新端口，检查是否处于 `failed`（此时只会收到失败重置，需要用户显式重启）。
4. 若日志出现「Could not hand a port to a page that is going away」，说明 frame 在交接瞬间销毁，属正常竞态，页面重新加载后会再次请求。
5. 若页面崩溃过（`isCrashed()`），监管器会跳过交接，等待页面重新加载后自行请求。

### 插件脚本卡死

**表现**：插件相关能力无响应，但没有明显崩溃日志。

**步骤**：
1. 检查 `PluginHostWatch` 是否已随就绪启动；看门狗只在 `plugin-host:ready` 之后开始 ping。
2. 观察 `plugin-host:ping` 是否有匹配的 `plugin-host:pong`；超时后会触发 `silent()` → `host.kill()`。
3. `kill()` 属于崩溃路径，随后会按退避重启；若反复卡死，最终会进入 `failed`，此时再次 `setWanted(true)` 会触发用户级 `restart()`。
4. 若 Agent Host 重启后插件不可用，检查 `setWanted(true)` 是否在 Agent Host 未就绪时调用——此时端口交接会失败并关闭两端，需要等 Agent Host 就绪后再次请求。
5. 检查 `plugin-host:init` 的 wasm 资源路径是否可读。

### Artifacts 导出失败

**表现**：`artifactExport` 返回 `{kind:'failed', message}`。

**步骤**：
1. 若 `message` 为「Host 不可用」类文案（`agentHost.down`），先按「Host 未就绪」处理。
2. 若日志出现 `No artifact export answer within 120000 ms`，说明 Host 在转换整个版本时超时，答复为 `agentHost.silent`；可缩小导出范围或检查 Host 负载。
3. 若返回结构被判定非法（文件数为 0、超过 `VERSION_FILES`、路径未通过 `artifactPathProblem`、`bytes` 不是 `Uint8Array`），主进程会统一替换为失败结果；检查 Host 侧生成的文件条目。
4. 导入失败时对照固定集合：`too_large`、`too_many`、`no_index`、`bad_name`、`not_utf8`、`unreadable`、`unavailable`，分别对应体积、数量、索引、命名、编码、可读性与能力不可用。
5. 若内容清单异常，检查 `ContentCache` 是否刚被 `host:artifacts-changed` 清空（这属正常失效，会触发一次新的往返）。

## 结论

`UtilityHost` 用一份与业务无关的泛型配置，把「fork、就绪超时、端口分发、崩溃退避、放弃重启、优雅停止、强制终止、历史记录」收拢到一个可复用的监管器里；`RestartPolicy` 以指数退避、健康期重置与崩溃窗口预算，把崩溃风暴转化为可控的有限重试；`failed` 状态只接受用户显式 `restart()`，确保自动恢复不会无限循环。

`AgentHost` 在这套监管之上补齐了初始化、状态重放、产物校验、授权等待、密钥写入、媒体授权、A 股调用转交与进程树清理；`PluginHost` 则以「按需创建、端口转交、ping/pong 看门狗、停止后重建」的方式，把插件脚本隔离在一条独立且可替换的进程里。三者共同构成了主进程侧完整的 Host 监管与适配层，而 Host 的内部实现分别属于《Agent Host 模块》《Plugin Host 模块》，A 股业务细节属于《A 股专章》，本章不再重复。

## 附录：常量与报文速查

### 常量

| 常量 | 值 | 所在文件 |
| --- | --- | --- |
| `READY_TIMEOUT_MS` | 20 000 | 监管器 |
| `STOP_TIMEOUT_MS` | 6 000 | 监管器 |
| `KILL_GRACE_MS` | 2 000 | 监管器 |
| `HISTORY_LIMIT` | 100 | 监管器 |
| `initialDelayMs` | 500 | 重启策略 |
| `maxDelayMs` | 30 000 | 重启策略 |
| `healthyAfterMs` | 60 000 | 重启策略 |
| `maxCrashes` | 5 | 重启策略 |
| `crashWindowMs` | 120 000 | 重启策略 |
| `GRANT_TIMEOUT_MS` | 5 000 | AgentHost |
| `CONTENT_TIMEOUT_MS` | 10 000 | AgentHost |
| `IMPORT_TIMEOUT_MS` | 10 000 | AgentHost |
| `LIST_TIMEOUT_MS` | 10 000 | AgentHost |
| `EXPORT_TIMEOUT_MS` | 120 000 | AgentHost |
| `GRACE_MS` | 2 000 | AgentHost |
| `MAX_STRING` / `MAX_LIST` | 8 192 / 10 000 | AgentHost |
| `MAX_ARTIFACTS` / `MAX_FORMAT` | 1 000 000 / 1 000 | AgentHost |
| `KEPT` | 64 | ContentCache |
| `PLUGIN_HOST_PING_INTERVAL_MS` / `PLUGIN_HOST_PING_TIMEOUT_MS` | 见共享定义 | Plugin Host 看门狗 |

### 渲染层可见事件

| 事件 | 载荷 |
| --- | --- |
| `agent-host:port` | `MessagePortMain`（transfer） |
| `agent-host:reset` | `{ failed: boolean }` 或 `{ failed: boolean, revoked: true }` |

**本节源码**
- [utility-host.ts:55-58](file://src/main/utility-host.ts#L55-L58)
- [restart-policy.ts:7-13](file://src/main/restart-policy.ts#L7-L13)
- [agent-host.ts:209-220](file://src/main/agent-host.ts#L209-L220)
- [content-cache.ts:5-8](file://src/main/artifacts/content-cache.ts#L5-L8)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [ipc.ts](file://src/shared/ipc.ts)