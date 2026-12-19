# Preload 桥接层（src/preload）

<cite>
**本文引用的文件**
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/preload/index.d.ts](file://src/preload/index.d.ts)
- [src/preload/ipc.ts](file://src/preload/ipc.ts)
- [src/preload/port-client.ts](file://src/preload/port-client.ts)
- [src/preload/port-client.test.ts](file://src/preload/port-client.test.ts)
- [src/preload/attachments.ts](file://src/preload/attachments.ts)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/preload/overlay.ts](file://src/preload/overlay.ts)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/shared/agent-host.ts](file://src/shared/agent-host.ts)
- [src/shared/port-rpc.ts](file://src/shared/port-rpc.ts)
- [src/shared/tray.ts](file://src/shared/tray.ts)
- [src/shared/control.ts](file://src/shared/control.ts)
- [src/shared/attachments.ts](file://src/shared/attachments.ts)
- [src/shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心设计原则](#核心设计原则)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [ipc.ts：invoke / send / subscribe 三件套](#ipcts-invoke--send--subscribe-三件套)
   - [port-client.ts：到 Agent Host 的 MessagePort 连接](#port-clientts到-agent-host-的-messageport-连接)
   - [index.ts：主窗口入口](#indexts主窗口入口)
   - [tray.ts：托盘面板入口（受限通道集）](#trayts托盘面板入口受限通道集)
   - [overlay.ts：Overlay 预加载入口](#overlaytsoverlay-预加载入口)
   - [attachments.ts：附件授权与路径传递](#attachmentsts附件授权与路径传递)
6. [window.kettu 公共接口说明](#windowkettu-公共接口说明)
7. [渲染层调用示例](#渲染层调用示例)
8. [版本同步要求](#版本同步要求)
9. [安全模型与注意事项](#安全模型与注意事项)
10. [常见错误与排查](#常见错误与排查)
11. [性能考量](#性能考量)
12. [结论](#结论)

## 引言

Preload 桥接层是 Electron 应用中唯一同时"看得见主进程（main）"与"看得见页面（renderer）"的代码层。本仓库把它进一步收窄为三件事：

1. **一个命名空间**：任何页面（主窗口、托盘面板、Overlay）都只能通过 `window.kettu` 使用桌面能力，命名空间由 `contextBridge.exposeInMainWorld` 注入。
2. **一套调用语义**：`invoke`（请求/应答）、`send`（单向）、`subscribe`（事件订阅 + 退订函数）覆盖了绝大多数交互；长期存在的、面向上游 Agent Host 的能力则通过 `PortClient` 走 `MessagePort`。
3. **三个入口文件 + 一个附件工具**：`index.ts`（主窗口）、`tray.ts`（托盘面板，受限通道集）、`overlay.ts`（Overlay 页面），以及 `attachments.ts`（文件路径到授权的转换）。

需要强调的是：本文描述的功能全部是**本地能力**。股票档案、交易预案、研究论点、研究摘要等 A 股相关数据均以本地 JSON/Markdown 文件形式保存在工作区根目录或用户数据目录，不存在远端服务；相关研究输出**不构成投资建议**。

## 项目结构

`src/preload` 一共 8 个文件，按职责可以分成三层：入口层（三个窗口各自的 preload）、传输层（`ipc.ts`、`port-client.ts`）、工具层（`attachments.ts`），外加一个全局类型声明（`index.d.ts`）与一份状态机测试（`port-client.test.ts`）。

| 文件 | 职责 | 是否直接调用 `contextBridge` |
| --- | --- | --- |
| `index.ts` | 主窗口 `window.kettu`，模块最全；同时是所有 IPC 通道与 Host 端口的装配点 | 是 |
| `tray.ts` | 托盘面板 `window.kettu`，仅暴露 `TrayPanelApi` 的受限方法集 | 是 |
| `overlay.ts` | Overlay 页面 `window.kettu`，只走 `OVERLAY_CHANNELS` 专用通道 | 是 |
| `ipc.ts` | `invoke` / `send` / `subscribe` / `hostTransport` 四个传输原语 | 否 |
| `port-client.ts` | `PortClient`：端口生命周期、请求队列、超时、错误扁平化 | 否 |
| `attachments.ts` | `filePaths`：把真实 `File` 列表转成路径数组 | 否 |
| `index.d.ts` | 声明 `Window.kettu: KettuApi` | 否 |
| `port-client.test.ts` | 覆盖 `revoked` / `failed` / `disconnect` 三种状态语义 | 否 |

```mermaid
graph TB
    subgraph "页面世界 renderer"
        PAGE["页面代码<br/>window.kettu"]
    end

    subgraph "隔离世界 preload"
        BRIDGE["contextBridge<br/>exposeInMainWorld"]
        MAIN_ENTRY["index.ts 主窗口入口"]
        TRAY_ENTRY["tray.ts 托盘入口"]
        OVERLAY_ENTRY["overlay.ts Overlay 入口"]
        IPC["ipc.ts invoke send subscribe hostTransport"]
        PORT["port-client.ts PortClient"]
        FILES["attachments.ts filePaths"]
    end

    subgraph "主进程 main"
        MAINIPC["ipcMain 处理器与 sender 校验"]
        UTILITY["Agent Host 工具进程"]
    end

    PAGE --> BRIDGE
    BRIDGE --> MAIN_ENTRY
    BRIDGE --> TRAY_ENTRY
    BRIDGE --> OVERLAY_ENTRY
    MAIN_ENTRY --> IPC
    MAIN_ENTRY --> PORT
    MAIN_ENTRY --> FILES
    TRAY_ENTRY --> IPC
    TRAY_ENTRY --> PORT
    OVERLAY_ENTRY --> OVERLAY_CHANNEL["OVERLAY_CHANNELS 专用通道"]
    IPC --> MAINIPC
    OVERLAY_CHANNEL --> MAINIPC
    PORT --> PORTMSG["MessagePort"]
    PORTMSG --> UTILITY
```

**图表源码**
- [index.ts:1-9](file://src/preload/index.ts#L1-L9)
- [index.ts:11-18](file://src/preload/index.ts#L11-L18)
- [index.ts:432](file://src/preload/index.ts#L432)
- [ipc.ts:55-81](file://src/preload/ipc.ts#L55-L81)
- [tray.ts:1-13](file://src/preload/tray.ts#L1-L13)
- [overlay.ts:1-12](file://src/preload/overlay.ts#L1-L12)

**本节源码**
- [index.ts:1-18](file://src/preload/index.ts#L1-L18)
- [ipc.ts:1-12](file://src/preload/ipc.ts#L1-L12)
- [port-client.ts:1-8](file://src/preload/port-client.ts#L1-L8)
- [attachments.ts:1-16](file://src/preload/attachments.ts#L1-L16)

## 核心设计原则

### 窄接口：只暴露"业务函数"，不暴露"能力"

主窗口的 API 是 `KettuApi` 类型的对象字面量，每个成员都是预先绑定好通道的闭包函数。页面拿不到 `ipcRenderer`，因此无法自行拼接通道名去访问未列入 `IpcInvokeContract` / `IpcEventContract` / `IpcSendContract` 的通道。

`index.d.ts` 只有一条全局声明，把 `Window.kettu` 固定为 `KettuApi`；这意味着页面在 TypeScript 层面看到的每一个方法都必须在 `src/shared/ipc.ts` 中有对应声明，否则无法通过类型检查。

### 绝不暴露 ipcRenderer 或 Node 原语

- preload 里唯一从 `electron` 解构出来的是 `contextBridge`、`ipcRenderer`、`webUtils`，三者都只在隔离世界内使用。
- 暴露给页面的"环境信息"只有两个只读值/函数：`platform`（`process.platform`）与 `systemLocale`（从命令行开关 `--kettu-system-locale=` 解析，非法值回落到 `en`）。页面无法获得 `process`、`require`、`Buffer`、`fs` 等原语。
- `MessagePort` 同样不交给页面。`PortClient` 在隔离世界里持有端口，页面只能拿到 `request` / `onEvent` / `onConnection` 三个普通函数；端口对象本身、`postMessage`、`onmessage` 都留在 preload 内部。
- `PreloadEventContract` 专门承载"只发给 preload、永不转发给页面"的消息（`agent-host:port`、`agent-host:reset`），这是端口能够不被页面窃取的结构性保证。

### 契约先行：通道名即类型

所有通道都在 `src/shared/ipc.ts` 里以 `IpcInvokeContract`（通道 → `{ args, result }`）、`IpcEventContract`（通道 → 载荷）、`IpcSendContract`（通道 → 参数元组）集中声明，并由 `IpcInvokeArgs` / `IpcInvokeResult` 两个辅助类型做推导。`ipc.ts` 的 `invoke` 与 `send` 都以 `C extends IpcInvokeChannel` / `keyof IpcSendContract` 约束泛型，因此拼错通道名是编译错误而不是运行时错误。

**本节源码**
- [index.ts:1-18](file://src/preload/index.ts#L1-L18)
- [index.ts:79-83](file://src/preload/index.ts#L79-L83)
- [index.ts:430-432](file://src/preload/index.ts#L430-L432)
- [index.d.ts:1-7](file://src/preload/index.d.ts#L1-L7)
- [ipc.ts:1-12](file://src/preload/ipc.ts#L1-L12)
- [../shared/ipc.ts:271-274](file://src/shared/ipc.ts#L271-L274)
- [../shared/ipc.ts:641-643](file://src/shared/ipc.ts#L641-L643)
- [../shared/ipc.ts:725-737](file://src/shared/ipc.ts#L725-L737)

## 架构总览

Preload 内存在两条独立的传输路径，它们对应两类不同的对端：

| 路径 | 承载 | 对端 | 适用场景 |
| --- | --- | --- | --- |
| `ipcRenderer`（invoke/send/on） | `IpcInvokeContract` / `IpcSendContract` / `IpcEventContract` | 主进程 `ipcMain` | 窗口、设置、主题、对话框、浏览器面板、A 股股票档案读写等 |
| `MessagePort`（经 `PortClient`） | `HOST_METHODS` 方法 + `HostEvent` 事件 | Agent Host 工具进程 | 会话、供应商、代理供应商、流式补丁等长连接场景 |

这种"双通道"是设计上的取舍：主进程负责窗口与系统集成，消息量小但类型繁多；Agent Host 负责会话推理与流式输出，消息量大、生命周期长，用一个专用端口避免所有分片都挤在全局 IPC 上。

```mermaid
graph LR
    subgraph "renderer 页面"
        UI["界面代码"]
    end

    subgraph "preload 隔离世界"
        API["window.kettu"]
        IPC3["invoke / send / subscribe"]
        PC["PortClient"]
    end

    subgraph "main 主进程"
        HANDLERS["ipcMain.handle / ipcMain.on"]
        ROUTER["sender 校验与通道分发"]
    end

    subgraph "agent-host 工具进程"
        METHODS["HOST_METHODS 路由"]
        EVENTS["HostEvent 推送"]
    end

    UI --> API
    API --> IPC3
    API --> PC
    IPC3 --> HANDLERS
    HANDLERS --> ROUTER
    PC -- "MessagePort" --> METHODS
    EVENTS -- "MessagePort" --> PC
```

**图表源码**
- [index.ts:11-18](file://src/preload/index.ts#L11-L18)
- [index.ts:415-424](file://src/preload/index.ts#L415-L424)
- [ipc.ts:14-81](file://src/preload/ipc.ts#L14-L81)
- [port-client.ts:52-107](file://src/preload/port-client.ts#L52-L107)
- [../shared/agent-host.ts:3331](file://src/shared/agent-host.ts#L3331)

## 详细组件分析

### ipc.ts：invoke / send / subscribe 三件套

`ipc.ts` 一共 81 行，提供四个导出：`invoke`、`send`、`subscribe`、`hostTransport`。它是整个 preload 的最小传输层。

#### invoke：请求 / 应答

语义要点：

- 参数为通道名加该通道的参数元组（`IpcInvokeArgs<C>`），返回 `Promise<IpcInvokeResult<C>>`，因此调用方拿到的类型与 `IpcInvokeContract` 声明完全一致。
- 内部对 `ipcRenderer.invoke` 的拒绝做了**错误清洗**：Electron 会把主进程抛出的错误包装成 `Error invoking remote method '<channel>': ...` 的形式，`REMOTE_PREFIX` 正则把这段包装前缀连同形如 `TypeError: ` 的错误类名前缀一并剥离，再用 `new Error(message, { cause: error })` 重新抛出。
- 结果是：页面收到的拒绝理由就是主进程自己写的那句话，不会泄漏通道名实现的细节，也便于 UI 直接展示。
- 注意 `cause` 在跨 `contextBridge` 时不可依赖：页面侧应只读取 `message`（或改用端口错误对象，见下节）。

#### send：单向

- 参数由 `IpcSendContract[C]` 约束，返回 `void`，不产生 Promise，也没有失败回调。
- 用途是高频或"发完即忘"的通道，例如交互性能打点、未保存文件上报、页面可见性、主题翻转时的颜色模式、关闭窗口、浏览器会话集合同步等。
- 由于没有应答，主进程侧的异常只能落在主进程日志里；因此 `send` 通道只用于**幂等、可丢、非关键结果**的消息。

#### subscribe：订阅工厂

- 调用一次 `subscribe(channel)` 会在 preload 内对 `ipcRenderer` 注册**一个**监听器，返回一个"注册监听器"的函数；该函数再返回退订函数 `() => void`。
- 监听器集合用 `Set` 维护，分发时逐个 `try/catch`：某个监听器抛错只会打印 `A "<channel>" listener failed`，不会中断其他监听器，也不会影响主进程。
- 退订只把监听器从 `Set` 中删除；`ipcRenderer` 层的那个通道监听器保持到进程结束。这是刻意的：避免反复增删导致 Node 的监听器数量告警。
- 由此推出一条重要约定：**`subscribe(channel)` 必须在模块初始化时调用一次**（`index.ts` 与 `tray.ts` 都是这么做的），而不是在每个组件挂载时调用；否则每调一次就多一个 `ipcRenderer` 监听器。

#### hostTransport：端口的 IPC 侧

`hostTransport('agent-host')` 把"如何从主进程拿到端口"这件事抽象成三个动作：

- `requestPort()` → `ipcRenderer.send('agent-host:connect')`，向主进程索要端口；
- `onPort(listener)` → 监听 `agent-host:port`，从事件的 `ports` 数组取第一个作为 `ClientPort`；这个通道属于 `PreloadEventContract`，页面永远看不到；
- `onReset(listener)` → 监听 `agent-host:reset`，把 `{ failed, revoked }` 归一化成 `HostResetEvent` 后再交给 `PortClient`。

`hostTransport` 的返回类型是 `PortTransport`，这正是 `PortClient` 的构造依赖，因此更换宿主只需换一个通道名。

**本节源码**
- [ipc.ts:1-12](file://src/preload/ipc.ts#L1-L12)
- [ipc.ts:14-24](file://src/preload/ipc.ts#L14-L24)
- [ipc.ts:26-31](file://src/preload/ipc.ts#L26-L31)
- [ipc.ts:33-53](file://src/preload/ipc.ts#L33-L53)
- [ipc.ts:55-81](file://src/preload/ipc.ts#L55-L81)
- [../shared/ipc.ts:697-722](file://src/shared/ipc.ts#L697-L722)
- [../shared/ipc.ts:725-737](file://src/shared/ipc.ts#L725-L737)

### port-client.ts：到 Agent Host 的 MessagePort 连接

`PortClient` 是 preload 中最复杂的部分（302 行）。它解决四个问题：端口何时建立、无端口时请求怎么办、端口失效如何善后、错误如何穿过 `contextBridge`。

#### 关键类型

| 类型 | 作用 |
| --- | --- |
| `ClientPort` | 只声明用到的四个成员：`postMessage`、`start`、`close`、`onmessage`。preload 没有 DOM 类型，因此自行收窄 |
| `PortTransport` | `requestPort` / `onPort` / `onReset`，由 `hostTransport` 实现 |
| `PortClientOptions` | `label`（错误文案用）、`methods`（白名单）、`transport`、`lazy`、`limitMs(method)` |
| `PortRejection` | 形如 `{ name: 'PortRequestError', code, message, data? }` 的**普通对象** |
| `Queued` | 端口未就绪时排队的两种条目：`request`（带 resolve/reject）与 `notify` |

关于 `PortRejection` 的设计原因在源码注释中写得很明确：`contextBridge` 会丢弃 `Error` 实例的自有属性，如果直接拒绝一个带 `code` 的 `Error`，页面只能看到 `message` 而看不到 `code`。所以这里改为拒绝一个纯对象，页面侧用 `@shared/port-rpc` 提供的 `new PortRequestError(error)` 复原成 `Error`，用 `isPortError` 做类型判定。

#### 状态机

`PortConnectionState` 共四个取值，加上"尚未连接"的 `null`：

- `connected`：端口已挂载，可以收发；
- `reconnecting`：主进程告知宿主重启但未放弃，客户端已重新索要端口；
- `failed`：宿主反复崩溃，主进程放弃拉起，需页面调用 `restart()`；
- `revoked`：主进程撤销了该窗口的 IPC 访问权，直到页面重新加载为止。

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Waiting : "request 或 connect 触发 requestPort"
    Waiting --> Connected : "收到端口并 attach"
    Connected --> Reconnecting : "reset 非 failed 非 revoked"
    Reconnecting --> Connected : "收到新端口"
    Connected --> Failed : "reset failed"
    Connected --> Revoked : "reset revoked"
    Failed --> Connected : "主进程重新拉起后送达新端口"
    Revoked --> [*] : "页面重新加载"
    Connected --> Idle : "disconnect"
    Waiting --> Idle : "disconnect 丢弃迟到端口"
```

**图表源码**
- [port-client.ts:52-73](file://src/preload/port-client.ts#L52-L73)
- [port-client.ts:164-184](file://src/preload/port-client.ts#L164-L184)
- [port-client.ts:199-262](file://src/preload/port-client.ts#L199-L262)
- [port-client.test.ts:52-113](file://src/preload/port-client.test.ts#L52-L113)

#### 请求流程

`request(method, params)` 的判定顺序如下，任何一步失败都会以 `PortRejection` 拒绝：

1. 方法必须是字符串且在 `options.methods` 白名单内，否则 `unknown_method`；
2. 调用 `connect()`（幂等，只发一次 `requestPort`）；
3. 若状态为 `revoked` → `window_revoked`；
4. 若状态为 `failed` → `host_restarted`；
5. 否则构造 Promise，用 `limited()` 包装 resolve/reject；
6. 端口存在则立即 `post`，不存在则入队等待 `attach` 时按序刷出。

```mermaid
flowchart TD
    Start([调用 request]) --> CheckMethod{"方法在白名单内"}
    CheckMethod -->|否| RejectUnknown["拒绝 unknown_method"]
    CheckMethod -->|是| Connect["connect 幂等索要端口"]
    Connect --> CheckRevoked{"状态为 revoked"}
    CheckRevoked -->|是| RejectRevoked["拒绝 window_revoked"]
    CheckRevoked -->|否| CheckFailed{"状态为 failed"}
    CheckFailed -->|是| RejectFailed["拒绝 host_restarted"]
    CheckFailed -->|否| Limited["按方法套用超时 limitMs"]
    Limited --> HasPort{"端口已挂载"}
    HasPort -->|是| Post["postMessage request 带自增 id"]
    HasPort -->|否| Queue["进入 queued 队列"]
    Post --> Clone{"参数可结构化克隆"}
    Clone -->|否| RejectParams["拒绝 invalid_params"]
    Clone -->|是| Wait["等待 response 或 error"]
    Queue --> Wait
    Wait --> Settle([resolve 或 reject])
    RejectUnknown --> Settle
    RejectRevoked --> Settle
    RejectFailed --> Settle
    RejectParams --> Settle
```

**图表源码**
- [port-client.ts:75-95](file://src/preload/port-client.ts#L75-L95)
- [port-client.ts:109-145](file://src/preload/port-client.ts#L109-L145)
- [port-client.ts:186-197](file://src/preload/port-client.ts#L186-L197)
- [port-client.ts:199-221](file://src/preload/port-client.ts#L199-L221)

#### notify：不占应答槽的单向消息

`notify(method, params)` 与 `request` 共享白名单，但不分配 `id`、不进 `inFlight`、不等待应答。状态为 `revoked` / `failed` 时静默丢弃；无端口时入队，`attach` 后先按序发出。注释说明其用途是延迟敏感的输入与流控确认，这类消息"发不出去"比"排队到超时"更可接受。

#### 超时

`limited()` 为每个请求启动一个定时器，时长来自 `options.limitMs(method)`；返回 `null` 表示不设上限。超时发生时：

- 从 `inFlight` 中按 `resolve` 引用相等删除该请求；
- 从队列中过滤掉该请求条目；
- 以 `timeout` 拒绝，文案包含方法名与秒数。

此后宿主若仍回包，`receive` 找不到待处理项会直接忽略，因此不会造成悬挂引用或重复 resolve。

#### 端口挂载与失效

- `attach(port)`：如果当前并未处于"已请求"状态（例如 `disconnect` 之后迟到的端口），立即 `close()` 丢弃；否则先 `dropPort` 掉旧端口（拒绝其所有在途请求），再挂载新端口、`nextId` 重置为 1、绑定 `onmessage`、`start()`、状态置 `connected`、刷出队列。
- `reset({ failed, revoked })`：`revoked` 优先于 `failed`；`revoked` 后该窗口只能靠重新加载恢复；`failed` 后需要页面调用 `window.kettu.agents.restart()`；普通重启则进入 `reconnecting` 并自动重新索要端口。
- `disconnect()`：主动关闭端口、拒绝在途与排队请求（`unavailable`）、状态归空；下一次 `request` 会重新索要端口，并在重新连上时再次广播 `connected`，让页面补读这期间错过的状态。
- `dropPort(message, code)`：解绑 `onmessage`、`close()`、批量拒绝在途请求；默认错误码 `host_restarted`。

#### 回包与事件分发

`receive` 先校验端口身份（防止旧端口迟到消息污染新连接），再按 `type` 分流：

- `event`：遍历 `eventListeners`，每个 `try/catch`，失败打印 `A <label> event listener failed`；
- `response`：按 `id` 取出待处理项并 `resolve`；
- `error`：按 `id` 取出并以 `toError` 转换后 `reject`；
- 未知 `id`：忽略。

`toError` 会校验 `code` 与 `message` 是否为字符串，畸形错误统一变成 `internal` / `The host sent a malformed error`，避免页面收到无法判定的拒绝。

`onConnection(listener)` 会**立即回放**当前状态（如果已存在），使"订阅晚于首次连接"的页面也能拿到一次状态；`onEvent` / `onConnection` 都返回退订函数。

**本节源码**
- [port-client.ts:10-50](file://src/preload/port-client.ts#L10-L50)
- [port-client.ts:75-107](file://src/preload/port-client.ts#L75-L107)
- [port-client.ts:109-145](file://src/preload/port-client.ts#L109-L145)
- [port-client.ts:147-168](file://src/preload/port-client.ts#L147-L168)
- [port-client.ts:170-184](file://src/preload/port-client.ts#L170-L184)
- [port-client.ts:199-302](file://src/preload/port-client.ts#L199-L302)
- [port-client.test.ts:1-113](file://src/preload/port-client.test.ts#L1-L113)

### index.ts：主窗口入口

`index.ts` 是三个入口中面最全的一个，它把 `KettuApi` 的 25 个模块一次性装配完成，并在最后调用 `contextBridge.exposeInMainWorld('kettu', api)`。

#### 端口生命周期：急连接

主窗口的 `PortClient` 配置为 `lazy: false`，即模块一加载就索要端口。理由是主窗口几乎总会用到会话能力，提前建立连接可以避免首个请求被排队；同时 `limitMs` 统一取 `hostRequestLimit(method)`，把"多久算超时"交给 `src/shared/host-request-limits.ts` 集中管理。

`const requestHost = agents.request.bind(agents)` 只绑定一次，`providers` 与 `agentProviders` 两个模块复用同一个函数，避免每个方法都重新绑定。

#### 需要在页面订阅前就存在的四类状态

1. **退出确认**（`app:confirm-quit`）：preload 自己先挂监听器；如果此刻页面上没有任何 `onConfirmQuit` 监听者，就 `send('app:confirm-quit-unhandled', request.id)` 通知主进程改用原生对话框，而不是让应用永远卡在等待里。
2. **应用命令**（`app:command`）：命令可能来自通知或菜单，早于页面订阅（例如"通知点开窗口"这一路径）。preload 用一个最多保留 10 条的缓冲区暂存（`heldCommands.slice(-9)` 加新命令），在第一个监听者注册时立刻回放并清空。
3. **全屏状态**（`window:fullscreen`）：缓存"最后一次"值，新监听者注册时立即回放，解决 `did-finish-load` 早于页面订阅导致初始态丢失。
4. **窗口焦点**（`window:focus`）：同上，缓存并回放。

这四类都属于"状态型事件"而非"增量事件"，因此用缓存 + 回放语义；其余通道则直接由 `subscribe` 在模块初始化时一次性建好监听器（设置、主题、调试、快捷键、注意力提示、产物相关、岛屿、原生插件、浏览器、登录快照等）。

#### 附件相关

- `pathOf` 基于 `webUtils.getPathForFile`，只对真实 `File` 有效；
- `fromFiles` 先经 `filePaths` 校验与取路径，过滤空路径后调用 `invoke('attachments:grant', paths)`，再把授权结果按原下标映射回去（无文件的槽位为 `null`），保证"第几个文件对应第几个授权"不被打乱；
- `fromClipboard` 针对 Chromium 粘贴事件可能带不全文件的情况：取第一个粘贴文件的路径交给 `attachments:clipboard-files`，由主进程在"剪贴板列表确实包含这个文件"时才读取；主进程不认领则回退到 `fromFiles`。

#### 派生订阅

`providers.onChanged` 与 `agentProviders.onChanged` 并非独立事件通道，而是在 `agents.onEvent` 之上做类型过滤：前者匹配 `providers.changed`，后者匹配 `agentProviders.changed` 并把 `agentId` 传给监听者。返回的退订函数就是 `agents.onEvent` 的退订函数，因此不会产生额外的端口监听。

#### 只走 send 的模块

`app.reportInteractive`、`app.setUnsaved`、`app.setPageVisibility`、`app.syncColorMode`、`app.closeWindow`、`app.quitByShortcut`、`diagnostics.recordActions`、`browser.setSessions`、`browser.setActiveSession` 都是单向通道：它们要么高频，要么不需要结果，因此不付出 Promise 成本。

**本节源码**
- [index.ts:11-18](file://src/preload/index.ts#L11-L18)
- [index.ts:20-29](file://src/preload/index.ts#L20-L29)
- [index.ts:31-40](file://src/preload/index.ts#L31-L40)
- [index.ts:42-77](file://src/preload/index.ts#L42-L77)
- [index.ts:79-95](file://src/preload/index.ts#L79-L95)
- [index.ts:97-430](file://src/preload/index.ts#L97-L430)
- [index.ts:432](file://src/preload/index.ts#L432)
- [../shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)

### tray.ts：托盘面板入口（受限通道集）

托盘面板是独立页面，唯一需求是"让共享的设置、主题、语言代码原样跑起来"，因此它**不是**主窗口 API 的子集式复用，而是一份独立装配，类型为 `TrayPanelApi`。

差异点：

| 维度 | 主窗口 | 托盘面板 |
| --- | --- | --- |
| 端口连接 | `lazy: false`（立刻连） | `lazy: true`（首次请求才连） |
| 方法白名单 | `HOST_METHODS` | `TRAY_HOST_METHODS` |
| 断开时机 | 仅页面销毁 | 面板隐藏时主动 `disconnect()` |
| 面 | 25 个模块 | `settings`、`themes`、`island`、`agents`、`tray` |
| 独有通道 | — | `tray:open` / `tray:quit` / `tray:hide` / `tray:resize` / `tray:switch` / `tray:save-widgets` / `tray:limits-due` |

`onHidden` 的处理值得注意：preload 维护一个 `shown` 布尔值，面板隐藏时置 `false` 并调用 `agents.disconnect()`，使宿主不再向隐藏面板推送任何消息；`onHidden(listener)` 在"页面订阅时面板已经隐藏"的情况下用 `queueMicrotask` 立即回调一次，避免页面错过隐藏事件；再次显示后下一次请求会自动重连。

托盘侧的 `agents` 只有 `request` / `onEvent` / `onConnection` / `restart` 四个成员，具体能调哪些方法由 `TRAY_HOST_METHODS` 决定，这是"受限通道集"在运行时的落点。

**本节源码**
- [tray.ts:1-34](file://src/preload/tray.ts#L1-L34)
- [tray.ts:36-77](file://src/preload/tray.ts#L36-L77)
- [../shared/tray.ts:64-70](file://src/shared/tray.ts#L64-L70)
- [../shared/tray.ts:92](file://src/shared/tray.ts#L92)

### overlay.ts：Overlay 预加载入口

Overlay 页面（控制浮层）只需要两样东西：与主窗口一致的设置/主题外观，以及它自己的控制通道。因此它**不使用** `PortClient`、`invoke`、`send`、`subscribe`，而是**直接**操作 `ipcRenderer`，并使用 `src/shared/control.ts` 中的 `OVERLAY_CHANNELS` 常量作为通道名。

结构上：

- `settings.get` / `themes.get` 走 `ipcRenderer.invoke(OVERLAY_CHANNELS.settings / themes)`，返回值直接断言为 `SettingsFile` / `ThemesState`；
- `overlay.request` 是 `ipcRenderer.send(OVERLAY_CHANNELS.request, request)`，单向；
- 本地定义了一个简版 `listen<T>()`，与 `ipc.ts` 的 `subscribe` 形状相同（返回退订函数），但**没有**监听器级 `try/catch`，也没有通道白名单——它只服务于 overlay 自己的固定通道。

这是"按页面裁剪"的直接体现：Overlay 不需要完整的 IPC 契约，只需要 6 个通道（settings、settingsChanged、themes、themesChanged、event、request），因此不为它引入整套类型化传输层，反而降低了耦合。

**本节源码**
- [overlay.ts:1-40](file://src/preload/overlay.ts#L1-L40)
- [overlay.ts:42-54](file://src/preload/overlay.ts#L42-L54)
- [../shared/control.ts:499-520](file://src/shared/control.ts#L499-L520)

### attachments.ts：附件授权与路径传递

这个文件只有 16 行，却是安全边界上最关键的一环。它导出一个函数 `filePaths(files, pathOf)`：

1. 入参必须**是数组**；
2. 长度不得超过 `ATTACHMENT_LIMIT`（来自 `src/shared/attachments.ts`）；
3. 每一项必须 `instanceof File`；
4. 任一条不满足就抛出 `Attachments take a list of at most <limit> files`；
5. 通过校验后，用传入的 `pathOf`（主窗口里是 `webUtils.getPathForFile`）逐个取路径，无对应磁盘文件的项返回空字符串。

为什么要做到 `instanceof File` 这一层？源码注释给出了理由：页面可能传一个"长得像数组、对象上还带 `map` 方法"的伪造值，如果只用鸭子类型判断，页面就能借 `pathOf` 伪造任意路径字符串。这里把"能提供路径的对象"限定为浏览器真正在**拖放、粘贴或文件选择框**中生成的 `File`，页面无法凭空造出一个带路径的 `File`。

```mermaid
sequenceDiagram
    participant Page as "页面"
    participant Preload as "preload index.ts"
    participant Files as "attachments.ts filePaths"
    participant Main as "main attachments:grant"

    Page->>Preload: "fromFiles 或 fromClipboard 传入 File 列表"
    Preload->>Files: "filePaths(files, webUtils.getPathForFile)"
    Files->>Files: "校验数组、数量上限、每项 instanceof File"
    Files-->>Preload: "路径数组，无文件项为空串"
    Preload->>Main: "invoke attachments:grant 仅非空路径"
    Main-->>Preload: "GrantedAttachment 数组"
    Preload-->>Page: "按原下标对齐的授权结果，缺位为 null"
```

**图表源码**
- [attachments.ts:1-16](file://src/preload/attachments.ts#L1-L16)
- [index.ts:79-95](file://src/preload/index.ts#L79-L95)
- [../shared/attachments.ts](file://src/shared/attachments.ts)

除此之外，preload **不做**路径的读写、校验或拼接：路径只是"从 `File` 取出、交给主进程"的一次性搬运，最终授权内容（`GrantedAttachment`）由主进程决定，页面不会因为知道路径字符串而获得文件系统访问权。这是"不泄露文件系统"的实现方式——桥只传身份，不传权限。

## window.kettu 公共接口说明

### 统一约定

| 约定 | 说明 |
| --- | --- |
| 同步值 | `platform`（`Platform`）、`client`（桌面端固定为 `'desktop'`）、`systemLocale`（`Locale`） |
| 同步函数 | `hostPlatform()` 返回宿主系统；桌面端与 `platform` 一致 |
| 请求方法 | 一律返回 `Promise<T>`；`T` 与 `IpcInvokeContract[通道]['result']` 或 `HOST_METHODS` 对应结果一致 |
| 单向方法 | 返回 `void`，不产生 Promise，失败不可观测 |
| 事件订阅 | `onXxx(listener) => () => void`，返回值即退订函数；同名事件多次订阅互不影响 |
| 错误 | `invoke` 失败为 `Error`（消息已清洗）；端口失败为可判定的扁平错误对象，建议用 `isPortError` / `new PortRequestError` 处理 |
| 可选成员 | `genui`、`hosted`、`relayPage`、`clientVersion`、`setPageVisibility`、`syncColorMode`、`onFullScreen`、`onWindowFocus` 为可选，调用前需判空 |

### 主窗口模块一览

| 模块 | 代表方法 | 返回形态 | 事件订阅 |
| --- | --- | --- | --- |
| `ashareStocks` | `getRoot`、`scanRoot`、`readMetaBatch`、`updateMeta`、`readPlanBatch`、`writePlan`、`readThesisBatch`、`writeThesis`、`lookupCode` | `Promise<...>` | `onChanged` |
| `app` | `getInfo`、`captureRect`、`respondQuit`、`setUnsaved`、`reportInteractive`、`closeWindow` | 混合（查询为 Promise，上报为 `void`） | `onConfirmQuit`、`onConfirmQuitResolved`、`onCommand`、`onAttention`、`onShortcut`、`onFullScreen`、`onWindowFocus` |
| `artifacts` | `open`、`thumbnail`、`export`、`exportAs`、`import`、`png`、`pageImage` | `Promise<...>` | `onSelected`、`onBlocked`、`onStopped`、`onFrameFailed`、`onNavigated`、`onPageError` |
| `genui`（可选） | `openFrame`、`closeFrame` | `Promise<string>` / `Promise<void>` | — |
| `marketplace` | `setKeys`、`setAgentEnv` | `Promise<...>` | — |
| `settings` | `get`、`update`、`addAgent`、`renameAgent`、`setAgentColor`、`setAgentSharedConfig`、`removeAgent` | `Promise<...>` | `onChanged` |
| `themes` | `get`、`install`、`replace`、`remove`、`export`、`reveal`、`catalog`、`installCatalog` | `Promise<...>` | `onChanged` |
| `avatars` | `load` | `Promise<string \| null>` | — |
| `loginItem` | `getStatus` | `Promise<LoginItemStatus>` | — |
| `dialogs` | `openProject`、`chooseScratchRoot`、`chooseRepository`、`chooseAgentBinary`、`chooseAgentFolder`、`chooseMcpbFile`、`exportConversation`、`exportUsage`、`exportBot` | `Promise<...>` | — |
| `debug` | `get`、`restart` | `Promise<...>` | `onChanged` |
| `diagnostics` | `clearVerbose` | `Promise<void>` | — |
| `shell` | `showDataFolder`、`showItem`、`openFile` | `Promise<void>` | — |
| `editors` | `list`、`open`、`choose` | `Promise<...>` | — |
| `media` | `copyImage`、`saveAs`、`reveal`、`openExternal` | `Promise<...>` | — |
| `notifications` | `test`、`previewSound` | `Promise<boolean>` | — |
| `island` | `status`、`retry` | `Promise<...>` | `onChanged` |
| `nativePlugins` | `list`、`install`、`uninstall`、`setEnabled`、`checkUpdates`、`update`、`rollback`、`restart` | `Promise<...>` | `onChanged` |
| `fileAccess` | `status`、`openSettings`、`startAppDrag` | `Promise<...>` | — |
| `browser` | `show`、`hide`、`close`、`newTab`、`navigate`、`takeOver`、`handBack`、`capture`、`allowedSites`、`external*` 系列 | 查询为 Promise，`setSessions` / `setActiveSession` 为 `void` | `onState`、`onOpened`、`onAnnotated`、`onFindResult`、`onConsoleErrors`、`onSiteIcon`、`onExternalState`、`onExternalNotice` |
| `signIns` | `sources`、`sites`、`bring`、`brought`、`remove`、`offer` | `Promise<...>` | `onChanged` |
| `attachments` | `pick`、`fromFiles`、`fromClipboard` | `Promise<...>` | — |
| `agents` | `request`、`restart` | `Promise<unknown>` / `Promise<void>` | `onEvent`、`onConnection` |
| `providers` | `list`、`get`、`presets`、`create`、`update`、`setKey`、`clearKey`、`test`、`refreshBalance`、`syncModels`、`discover`、`import` | 经 `requestHost` 走端口，`Promise<...>` | `onChanged`（派生） |
| `agentProviders` | `listAll`、`get`、`setSelected`、`updateBinding`、`disconnect`、`setDefault`、`discover`、`importDiscovered` | 经 `requestHost` 走端口，`Promise<...>` | `onChanged`（派生，携带 `agentId`） |

### 托盘面板与 Overlay 的面

| 入口 | 类型 | 模块 |
| --- | --- | --- |
| 托盘面板 | `TrayPanelApi` | `settings`（`get`/`onChanged`）、`themes`（`get`/`onChanged`）、`island`（`status`/`onChanged`）、`agents`、`tray`（`open`/`quit`/`hide`/`resize`/`toggle`/`saveWidgets`/`limitsDue`/`onShown`/`onHidden`） |
| Overlay | `ControlOverlayApi` | `settings`、`themes`、`overlay`（`onEvent`、`request`） |

### 端口错误码

| 码 | 触发时机 | 页面应对 |
| --- | --- | --- |
| `unknown_method` | 方法不在白名单内 | 检查是否漏传了 `HOST_METHODS` / `TRAY_HOST_METHODS` 中的方法名 |
| `window_revoked` | 主进程撤销窗口 IPC 访问 | 提示用户重新加载页面；不要重试 |
| `host_restarted` | 宿主已不在运行（`failed`）或在途端口被丢弃 | 展示错误并提供 `agents.restart()` |
| `timeout` | 超过 `limitMs` 未应答 | 视为失败，允许用户重试 |
| `unavailable` | `disconnect()` 导致连接主动关闭 | 下一次请求会自动重连 |
| `invalid_params` | 参数无法结构化克隆（如含函数） | 调用方需去掉不可克隆字段 |
| `internal` | 宿主返回了畸形错误对象 | 记录日志，按未知错误处理 |

**本节源码**
- [../shared/ipc.ts:739-1182](file://src/shared/ipc.ts#L739-L1182)
- [../shared/ipc.ts:646-694](file://src/shared/ipc.ts#L646-L694)
- [index.ts:97-430](file://src/preload/index.ts#L97-L430)
- [tray.ts:36-77](file://src/preload/tray.ts#L36-L77)
- [overlay.ts:42-54](file://src/preload/overlay.ts#L42-L54)
- [port-client.ts:48-50](file://src/preload/port-client.ts#L48-L50)
- [port-client.ts:295-302](file://src/preload/port-client.ts#L295-L302)
- [../shared/port-rpc.ts](file://src/shared/port-rpc.ts)

## 渲染层调用示例

以下用调用形态描述，不展开页面实现代码。页面侧的调用点位于 `src/renderer/src`（例如 A 股相关界面在 `src/renderer/src/features/ashare/`、侧栏股票相关组件在 `src/renderer/src/features/sidebar/`、股票状态集中在 `src/renderer/src/stores/stocks.ts`）。

### 会话请求（端口）

调用形态：`window.kettu.agents.request('sessions.list', params)`。

- 返回 `Promise`，成功值是宿主定义的结果；失败时先判 `isPortError(error)`，再按 `code` 分支处理。
- 建议同时订阅 `window.kettu.agents.onConnection(state => ...)`：`state` 为 `'reconnecting'` 时提示"正在重连"，为 `'failed'` 时给出"重启宿主"按钮（`window.kettu.agents.restart()`），为 `'revoked'` 时提示刷新页面。
- 若在组件中发起，记得在卸载时调用 `onConnection` 返回的退订函数，避免状态订阅随组件反复挂载而累积。

### 订阅流式补丁（端口事件）

调用形态：`const off = window.kettu.agents.onEvent(evt => { if (evt.type === ...) ... })`。

- 流式补丁以 `HostEvent` 形式从同一端口推送，页面按 `evt.type` 过滤；`PortClient` 对每个监听器独立 `try/catch`，某个分支抛错不会影响其他订阅者。
- `onEvent` 的返回值就是退订函数，**必须**在组件销毁、会话切换时调用，否则监听器会一直留在 `Set` 中（见"常见错误"中的事件泄漏）。
- 若只需要"供应商变化"，可直接用 `window.kettu.providers.onChanged` / `agentProviders.onChanged`，它们在 preload 内已经完成了 `type` 过滤与 `agentId` 提取。

### 调用 A 股 stocks API（IPC）

调用形态示例：

- 读取股票档案元数据：`window.kettu.ashareStocks.readMetaBatch(paths)`；
- 写入交易预案：`window.kettu.ashareStocks.writePlan(projectPath, input)`；
- 写入研究论点：`window.kettu.ashareStocks.writeThesis(projectPath, input)`；
- 扫描工作区根目录下的股票档案：`window.kettu.ashareStocks.scanRoot()`；
- 代码查询：`window.kettu.ashareStocks.lookupCode(code)`；
- 板块与概念：`getPinnedSectors` / `setSectorPinned` / `getCustomSectors` / `addCustomSector` / `removeCustomSector`；
- 撤销身位调整：`undoRole(undoId)`。

这些方法全部走 `invoke`，参数与返回类型由 `src/shared/ashare-stocks.ts` 定义（`StockProjectMeta`、`StockTradePlan`、`StockThesis`、`StockLookupResult`、`CreateStockProjectInput` 等），拒绝理由是主进程清洗后的错误消息。批量写入后，主进程会推送 `ashare-stocks:changed`，页面用 `window.kettu.ashareStocks.onChanged(off => ...)` 订阅并刷新；订阅同样返回退订函数。

数据载体是本地文件：股票档案、交易预案、研究论点、研究摘要均以本地 JSON/Markdown 保存于工作区根目录或用户数据目录，Preload 只做参数搬运，不存在远端服务，也不会上传这些内容。**研究输出仅供研究参考，不构成投资建议。**

**本节源码**
- [index.ts:99-125](file://src/preload/index.ts#L99-L125)
- [index.ts:415-424](file://src/preload/index.ts#L415-L424)
- [../shared/ipc.ts:272-314](file://src/shared/ipc.ts#L272-L314)
- [../shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [port-client.ts:75-95](file://src/preload/port-client.ts#L75-L95)
- [port-client.ts:263-285](file://src/preload/port-client.ts#L263-L285)

## 版本同步要求

Preload 是"契约"与"实现"的缝合处，因此任何接口变化都必须在同一提交里完成下列同步。**遗漏任一处都会造成编译失败或运行时不可达。**

| 变更类型 | 必须同步的位置 | 不同步的后果 |
| --- | --- | --- |
| 新增/修改 `window.kettu` 成员 | `src/shared/ipc.ts` 的 `KettuApi`（方法签名、注释、可选性） | 页面 `window.kettu.xxx` 类型不存在 |
| 新增 IPC 请求通道 | `src/shared/ipc.ts` 的 `IpcInvokeContract`（`args` / `result`）+ `src/preload/index.ts` 的模块方法 | `invoke` 泛型报错，或通道无处理器 |
| 新增 IPC 事件通道 | `IpcEventContract` + preload 的 `subscribe` 调用（模块初始化时一次） | 事件无法到达页面 |
| 新增单向通道 | `IpcSendContract` + preload 的 `send` 调用 | 同上，且无返回可校验 |
| 新增/修改宿主方法 | `src/shared/agent-host.ts` 的 `HOST_METHODS` 与 `AgentsApi` | 端口侧 `unknown_method`（白名单未包含），或主进程路由缺失 |
| 新增托盘可用方法 | `src/shared/tray.ts` 的 `TRAY_HOST_METHODS` 与 `TrayPanelApi` | 托盘面板调用被白名单拒绝 |
| 新增 Overlay 通道 | `src/shared/control.ts` 的 `OVERLAY_CHANNELS` 与 `ControlOverlayApi` | Overlay 拿不到通道名 |
| 端口协议变化 | `src/preload/ipc.ts` 的 `hostTransport`、`src/shared/port-rpc.ts` 的消息与错误形状 | 端口握手失败，或错误码丢失 |

`src/preload/index.d.ts` 本身只有 `import type { KettuApi } from '@shared/ipc'` 与 `declare global { interface Window { kettu: KettuApi } }` 两部分，因此当 `KettuApi` 的形态改变时它会自动跟随；但**它仍必须被一并检查**，因为它决定了"页面上 `window.kettu` 的类型根"。若把命名空间改名、或为托盘/Overlay 增加独立的全局类型根，则 `index.d.ts` 必须显式修改，否则页面要么看不到、要么看到错误的面。

另外，三个入口共用同一个全局名 `kettu`，但类型分别是 `KettuApi`、`TrayPanelApi`、`ControlOverlayApi`。这意味着"同名不同面"是设计意图：**不要**为了复用而在托盘/Overlay 里补齐主窗口的方法，也不要让主窗口的 `KettuApi` 混入 `tray.*` 通道。

**本节源码**
- [index.d.ts:1-7](file://src/preload/index.d.ts#L1-L7)
- [../shared/ipc.ts:271-314](file://src/shared/ipc.ts#L271-L314)
- [../shared/ipc.ts:641-722](file://src/shared/ipc.ts#L641-L722)
- [../shared/ipc.ts:739-1182](file://src/shared/ipc.ts#L739-L1182)
- [../shared/agent-host.ts:3331](file://src/shared/agent-host.ts#L3331)
- [../shared/tray.ts:64-70](file://src/shared/tray.ts#L64-L70)
- [../shared/control.ts:499-520](file://src/shared/control.ts#L499-L520)
- [index.ts:415-424](file://src/preload/index.ts#L415-L424)
- [tray.ts:36-49](file://src/preload/tray.ts#L36-L49)

## 安全模型与注意事项

### 1. 页面永远拿不到原语

`contextBridge.exposeInMainWorld('kettu', api)` 暴露的是普通对象与函数。`ipcRenderer`、`process`、`require`、`webUtils` 均留在隔离世界；页面能读到的环境信息只有 `platform` 与 `systemLocale` 两个只读值。任何"再加一个 `ipcRenderer` 透传方法"的做法都会破坏整个模型。

### 2. 双重白名单

- **通道白名单**：`KettuApi` 的成员就是页面能触达的全部通道；
- **方法白名单**：端口的 `methods` 数组（`HOST_METHODS` / `TRAY_HOST_METHODS`）在 preload 侧就完成校验，未知方法**不会**被发送给宿主，直接以 `unknown_method` 拒绝。

因此新增能力必须"两处都开"：契约与装配。没有装配的能力，页面即使知道通道名也无法调用。

### 3. sender 校验在主进程

Preload 无法替代主进程的发送者校验。`HostResetEvent.revoked` 的语义说明主进程有权**撤销某个窗口的 IPC 访问权直到它重新加载**；`src/shared/ipc.ts` 中对托盘通道的注释也明确指出这些调用"由主进程从该面板自己的页面取证"。因此：

- 页面若通过非预期途径触发调用，主进程可以拒绝并（或）下发 `revoked`；
- 一旦进入 `revoked`，`PortClient` 会把所有请求直接拒绝为 `window_revoked`，页面唯一出路是刷新。

### 4. 端口不交给页面

`MessagePort` 只在 `PortClient` 内部持有：`ClientPort` 是收窄后的内部接口，`onPort` 回调不向页面暴露，`agent-host:port` 通道属于 `PreloadEventContract`（"只发给 preload"）。这保证了页面无法绕过白名单直接 `port.postMessage`。`attach` 还会在"未请求"状态下 `close()` 迟到端口，防止 `disconnect` 之后仍被旧端口注入消息。

### 5. 附件只传身份，不传权限

`filePaths` 的三重校验（数组、上限、`instanceof File`）阻断了页面"自造路径"的可能；授权结果由主进程返回 `GrantedAttachment`。Preload 不读取文件、不拼接目录、不判断是否存在——它连"文件系统"这个概念都不向页面暴露。

### 6. 错误信息清洗与降噪

- `invoke` 剥离 Electron 的 `Error invoking remote method '...'` 包装，避免页面 UI 出现内部通道名；
- 端口错误被扁平化成 `{ name, code, message, data? }`，跨桥后仍可判定；
- 监听器异常被捕获并只打印日志，防止某个页面的错误监听器中断其他订阅者或阻塞 IPC 回调。

### 7. 事件与缓冲的上界

- 命令缓冲最多保留 10 条（`slice(-9)` + 新条目），不会无限增长；
- 端口在 `disconnect` / `dropPort` 时清空 `inFlight` 与队列，避免悬挂 Promise；
- 全屏/焦点只保留"最后值"，不保留历史序列。

### 8. 不要绕过桥做"便利封装"

在页面侧封装 `window.kettu` 是允许的（例如统一处理 `isPortError`），但不要在页面里重新实现通道名约定、也不要尝试把 `File` 之外的路径字符串传给附件 API。桥的窄接口是有意的：每增加一个"万能方法"，就多一条可被滥用的通路。

**本节源码**
- [index.ts:20-95](file://src/preload/index.ts#L20-L95)
- [index.ts:430-432](file://src/preload/index.ts#L430-L432)
- [ipc.ts:1-53](file://src/preload/ipc.ts#L1-L53)
- [port-client.ts:75-95](file://src/preload/port-client.ts#L75-L95)
- [port-client.ts:199-262](file://src/preload/port-client.ts#L199-L262)
- [attachments.ts:1-16](file://src/preload/attachments.ts#L1-L16)
- [../shared/ipc.ts:725-737](file://src/shared/ipc.ts#L725-L737)

## 常见错误与排查

| 现象 | 可能根因 | 定位与处理 |
| --- | --- | --- |
| `window.kettu` 为 `undefined` | preload 未加载、路径配置错误、页面未开启 `contextIsolation` | 检查窗口 `webPreferences.preload` 指向对应入口；确认页面用的是 `index.ts` 而非 `tray.ts` / `overlay.ts` |
| 调用抛 `Unknown method "..."`，`code: 'unknown_method'` | 方法未加入 `HOST_METHODS` / `TRAY_HOST_METHODS`，或通道未在 `KettuApi` 装配 | 对照 `src/shared/agent-host.ts`、`src/shared/tray.ts` 与 `src/preload/index.ts` 的白名单 |
| 页面调用被拒，主进程日志显示 sender 校验失败 | 主进程判定调用来源不是预期的窗口/页面 | 确认调用发生在正确窗口；这类拒绝可能伴随 `revoked` 复位 |
| 长期 `code: 'host_restarted'` | 宿主处于 `failed`，主进程不再拉起 | 调用 `window.kettu.agents.restart()`；通过 `onConnection` 展示状态 |
| 长期 `code: 'window_revoked'`，且刷新前一直失败 | 该窗口 IPC 被撤销 | 重新加载页面；排查触发撤销的调用 |
| 请求一直挂起直到超时 | 端口尚未建立（队列中）且宿主未应答；或 `limitMs` 返回 `null` 导致无上限 | 订阅 `onConnection` 观察状态；检查 `hostRequestLimit` 是否为该方法返回了限制 |
| 首个请求偶发 "无应答" | 端口在 `attach` 之前入队，宿主尚未就绪 | 属正常排队行为；若持续发生，检查 `agent-host:connect` 是否被主进程处理 |
| `code: 'invalid_params'` | 参数含函数、`MessagePort`、DOM 节点等不可克隆值 | 只传可结构化克隆的纯数据 |
| 错误对象上 `code` 为 `undefined` | 直接 `catch` 了跨桥的 `Error`，丢了自有属性 | 用 `isPortError` 判断，或 `new PortRequestError(error)` 复原 |
| 页面越来越卡、日志里监听器反复触发 | 未调用 `onEvent` / `onConnection` / `subscribe` 返回的退订函数 | 在组件卸载、会话切换时退订；检查是否在渲染函数里重复订阅 |
| `MaxListenersExceededWarning` 或事件重复 | 反复调用 `subscribe(channel)`（每次都会新增一个 `ipcRenderer` 监听器） | 将 `subscribe(channel)` 提升到模块初始化，只调用一次 |
| 托盘面板收不到事件 | 面板隐藏时已 `disconnect()`，且页面在隐藏期间发起订阅 | 显示后重新请求；`onHidden` 在已隐藏时会用微任务回放一次 |
| 托盘面板调用主窗口方法失败 | 托盘只有 `TRAY_HOST_METHODS` 与 `TrayPanelApi` 的面 | 不要跨面板复用方法；需要的能力应加入托盘的受限集 |
| 附件返回 `null` | 文件没有磁盘路径（如内存中生成的 `File`），或主进程未授权 | 属预期：空路径在映射中占位为 `null` |
| 粘贴只带回了部分文件 | Chromium 粘贴事件携带的文件数可能少于剪贴板实际内容 | preload 已改为由主进程按"本粘贴携带文件"读取剪贴板；若仍不全，检查该回退路径 |
| Overlay 监听器抛错导致回调中断 | Overlay 使用本地 `listen`，没有监听器级 `try/catch` | 在 Overlay 侧自行包裹监听逻辑 |

**本节源码**
- [ipc.ts:14-53](file://src/preload/ipc.ts#L14-L53)
- [port-client.ts:75-107](file://src/preload/port-client.ts#L75-L107)
- [port-client.ts:263-302](file://src/preload/port-client.ts#L263-L302)
- [port-client.test.ts:52-113](file://src/preload/port-client.test.ts#L52-L113)
- [attachments.ts:1-16](file://src/preload/attachments.ts#L1-L16)
- [tray.ts:14-34](file://src/preload/tray.ts#L14-L34)
- [overlay.ts:20-40](file://src/preload/overlay.ts#L20-L40)

## 性能考量

- **连接时机**：主窗口 `lazy: false` 换取首请求零排队；托盘 `lazy: true` 避免"用户从未打开面板却拉起了宿主"。
- **隐藏即断开**：托盘隐藏触发 `disconnect()`，宿主不再向不可见页面推送，省掉无效的序列化与 IPC 唤醒；重新显示后首个请求自动重连。
- **一通道一监听器**：`subscribe` 在模块初始化时各建一次 `ipcRenderer` 监听器，页面侧的多订阅只反映为 `Set` 内的函数条目，既不会触碰 Node 的监听器上限，也避免了 `ipcRenderer.on` 的高频增删。
- **按方法超时**：`limitMs` 允许"慢方法给长限、快方法给短限"，超时后立即从 `inFlight` 与队列移除，防止悬挂条目常驻内存。
- **单向消息零 Promise**：页面可见性、交互打点、未保存文件、会话集合同步等高频路径使用 `send`，省去每次调用的 Promise 分配与微任务调度。
- **队列与在途清理**：`dropPort` / `disconnect` / `reset` 都会清空 `inFlight` 并整体拒绝队列，避免宿主重启后旧 Promise 永不结算。
- **状态回放代替重复请求**：全屏、焦点、连接状态都支持"后订阅者立即收到当前值"，页面不必为拿初始态额外发一轮请求。
- **绑定复用**：`requestHost` 只 `bind` 一次，`providers` / `agentProviders` 的方法闭包共享同一函数引用，减小闭包体积。
- **错误路径轻量**：`REMOTE_PREFIX` 用单条正则清洗消息，端口错误用纯对象跨桥，避免构造和序列化复杂错误链。

**本节源码**
- [index.ts:11-18](file://src/preload/index.ts#L11-L18)
- [index.ts:42-77](file://src/preload/index.ts#L42-L77)
- [ipc.ts:14-53](file://src/preload/ipc.ts#L14-L53)
- [port-client.ts:109-145](file://src/preload/port-client.ts#L109-L145)
- [port-client.ts:223-285](file://src/preload/port-client.ts#L223-L285)
- [tray.ts:14-34](file://src/preload/tray.ts#L14-L34)
- [../shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)

## 结论

`src/preload` 是一层"刻意做窄"的桥：

- 三个入口（主窗口、托盘面板、Overlay）各自只暴露自己的面，共用同名命名空间 `window.kettu`，却分别由 `KettuApi`、`TrayPanelApi`、`ControlOverlayApi` 约束；
- 两条传输路径分工清晰——`invoke` / `send` / `subscribe` 面向主进程，`PortClient` 面向 Agent Host 工具进程；
- `PortClient` 用一个显式状态机（`connected` / `reconnecting` / `failed` / `revoked` + `null`）覆盖了"未连、重连、崩溃、被撤销"全部情形，并用队列、超时与扁平化错误把异步复杂度挡在页面之外；
- `attachments.ts` 用 16 行把"路径"变成"身份 + 授权"，页面既无法自造路径，也拿不到文件系统能力；
- 安全边界依赖三件事：不暴露原语、双重白名单、主进程 sender 校验与 `revoked` 撤销。

维护这层时只需记住两条纪律：**任何接口变化都同步 `src/shared/ipc.ts`、`src/shared/agent-host.ts` 与 `src/preload/index.d.ts`（以及对应入口的装配）**；**任何订阅都必须用返回的退订函数收尾**。做到这两点，桥就能在保持窄面的同时稳定扩展。