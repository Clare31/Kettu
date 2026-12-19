# Port RPC、通道抽象与错误模型（port-rpc / port-channel）

<cite>
**本文引用的文件**
- [port-rpc.ts](file://src/shared/port-rpc.ts)
- [port-channel.ts](file://src/shared/port-channel.ts)
- [port-client.ts](file://src/preload/port-client.ts)
- [ipc.ts](file://src/preload/ipc.ts)
- [rpc.ts](file://src/agent-host/rpc.ts)
- [errors.ts](file://src/agent-host/errors.ts)
- [index.ts](file://src/agent-host/index.ts)
- [start.ts](file://src/agent-host/start.ts)
- [host.ts](file://src/agent-host/host.ts)
- [utility-host.ts](file://src/main/utility-host.ts)
- [agent-host.ts](file://src/main/agent-host.ts)
- [index.ts](file://src/plugin-host/index.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [socket-port.ts](file://src/shared/socket-port.ts)
- [port-client.test.ts](file://src/preload/port-client.test.ts)
- [rpc.test.ts](file://src/agent-host/rpc.test.ts)
- [harness.ts](file://src/agent-host/testing/harness.ts)
- [host.ts](file://src/renderer/src/lib/host.ts)
- [bootstrap.ts](file://src/renderer/src/app/bootstrap.ts)
- [host-banner.tsx](file://src/renderer/src/features/shell/host-banner.tsx)
- [requests.ts](file://src/shared/log/requests.ts)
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

## 引言

`src/shared/port-rpc.ts` 只有 77 行，却定义了渲染进程与工具进程之间每一条 `MessagePort` 上的信封；`src/shared/port-channel.ts` 只有 17 行，却把“消息如何到达宿主”从“消息长什么样”中彻底分离出来。两者共同构成 Kettu 中宿主通信的最小协议层：上层负责业务语义，下层只负责把普通数据送过去、把应答送回来、把事件分发出去。

本页覆盖六个方面：消息信封与请求生命周期、完整的错误模型、连接状态、通道抽象与不同载体的实现差异、`PortClient` 与 `PortHub` 的实现细节，以及可测试的内存通道示例。协议层刻意保持很薄：它不承载 Node 对象，不做业务校验，也不承诺事件与应答的先后顺序。本文只讨论进程间通信机制，不构成任何投资建议。

## 项目结构

与 Port RPC 直接相关的代码分布在共享协议、预加载脚本、主进程、Agent Host、Plugin Host 和渲染进程六处。

| 位置 | 职责 |
|---|---|
| `src/shared/port-rpc.ts` | 定义 `ToPort`、`FromPort`、`PortError`、`PortErrorCode`、`PortConnectionState`、`PortRequestError` 与类型守卫 |
| `src/shared/port-channel.ts` | 定义与载体无关的 `PortChannel` 和 `ControlChannel` |
| `src/preload/port-client.ts` | 渲染端客户端：请求表、超时、事件订阅、重连、断开 |
| `src/preload/ipc.ts` | 把 `agent-host:connect`、`agent-host:port`、`agent-host:reset` 适配成 `PortTransport` |
| `src/main/utility-host.ts` | 启动工具进程、转发端口、处理重启与撤销 |
| `src/main/agent-host.ts` | 桌面端 Agent Host 的主进程接线与 `MessageChannelMain` 创建 |
| `src/agent-host/rpc.ts` | `PortHub`：服务端方法分派、错误封装、事件多播与节流 |
| `src/agent-host/errors.ts` | `HostError` 与 `PortError` 之间的转换 |
| `src/agent-host/index.ts` | Agent Host 进程入口，把 `MessagePortMain` 适配成 `PortChannel` |
| `src/plugin-host/index.ts` | Plugin Host 进程入口，把 `MessagePortMain` 适配成 `PortChannel` |
| `src/plugin-host/start.ts` | Plugin Host 的控制通道与服务端消息处理 |
| `src/shared/socket-port.ts` | Node.js 侧的本地 socket 端口实现与长度前缀分帧 |
| `src/preload/port-client.test.ts` | 渲染端连接状态、撤销与断开行为测试 |
| `src/agent-host/rpc.test.ts` | 服务端未知方法、应答与事件过滤测试 |
| `src/agent-host/testing/harness.ts` | `TestPort`：带克隆、待应答表和事件记录的测试端口 |
| `src/renderer/src/lib/host.ts` | 渲染进程通过 `portErrorCode` 判断错误并映射提示 |
| `src/renderer/src/app/bootstrap.ts` | 根据连接状态决定是否重新读取宿主状态 |
| `src/renderer/src/features/shell/host-banner.tsx` | 根据连接状态显示重连、停止或撤销提示 |
| `src/shared/log/requests.ts` | 请求日志的参数摘要、脱敏与读取方法识别 |

```mermaid
graph TB
    subgraph UI["渲染进程"]
        Page["页面"]
        Preload["预加载脚本<br/>PortClient"]
    end
    subgraph MainProcess["主进程"]
        IPC["preload/ipc.ts"]
        DesktopHost["main/agent-host.ts"]
        Supervisor["UtilityHost"]
    end
    subgraph UtilityProcesses["工具进程"]
        Agent["Agent Host<br/>PortHub"]
        Plugin["Plugin Host"]
    end
    subgraph Shared["共享协议"]
        RPC["port-rpc.ts"]
        Channel["port-channel.ts"]
        Socket["socket-port.ts"]
    end
    Page --> Preload
    Preload --> IPC
    IPC --> DesktopHost
    DesktopHost --> Supervisor
    Supervisor --> Agent
    Agent -->|"plugin-host:connect"| Plugin
    Agent --> Channel
    Plugin --> Channel
    Channel --> RPC
    Socket --> Channel
```

**图表来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [port-client.ts:1-302](file://src/preload/port-client.ts#L1-L302)
- [utility-host.ts:106-139](file://src/main/utility-host.ts#L106-L139)
- [agent-host.ts:490-505](file://src/main/agent-host.ts#L490-L505)
- [agent-host/index.ts:14-51](file://src/agent-host/index.ts#L14-L51)
- [plugin-host/index.ts:14-38](file://src/plugin-host/index.ts#L14-L38)
- [socket-port.ts:126-214](file://src/shared/socket-port.ts#L126-L214)

**章节来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [port-client.ts:1-302](file://src/preload/port-client.ts#L1-L302)
- [utility-host.ts:106-139](file://src/main/utility-host.ts#L106-L139)
- [agent-host/rpc.ts:56-195](file://src/agent-host/rpc.ts#L56-L195)
- [plugin-host/index.ts:14-38](file://src/plugin-host/index.ts#L14-L38)

## 核心组件

Port RPC 的核心不是某个类，而是四层契约的叠加。

第一层是**消息契约**。`ToPort` 只允许两种消息：带 `id` 的 `request` 和不带 `id` 的 `notify`；`FromPort` 只允许三种消息：带 `id` 的 `response`、带 `id` 的 `error`，以及不带 `id` 的 `event`。每个字段都是普通值，不携带函数、套接字、进程句柄或类实例。

第二层是**关联契约**。`id` 由客户端生成，服务端原样回传；客户端用 `inFlight` 表把应答与请求配对。`request` 必然产生一个 `response` 或 `error`，`notify` 不分配应答位，`event` 不与任何请求配对，并且可以广播给多个端口。

第三层是**错误契约**。错误不通过抛异常跨进程传递，而是序列化成 `PortError`：稳定的 `code`、面向用户的 `message`、可选的英文 `log` 和可选的 `data`。渲染端再把普通对象恢复成 `PortRequestError`。

第四层是**载体契约**。`PortChannel` 只要求 `send`、`onMessage`、`onClose`、`close` 四个动作；它不关心底层是 Electron 的 `MessagePort`、`child_process.fork` 的 IPC，还是本地 socket。`ControlChannel` 则专门描述“宿主与启动它的进程”之间的控制链路。

**章节来源**
- [port-rpc.ts:4-76](file://src/shared/port-rpc.ts#L4-L76)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [port-client.ts:28-60](file://src/preload/port-client.ts#L28-L60)
- [agent-host/rpc.ts:51-54](file://src/agent-host/rpc.ts#L51-L54)

## 架构总览

桌面端的数据链路分为“控制面”和“数据面”。控制面走工具进程的父端口：主进程发送 `host:init`、`host:settings`、`host:shutdown` 等消息，宿主回送 `host:ready`、`host:stopped`。数据面则为每个窗口创建独立的 `MessageChannelMain`：主进程把一端交给渲染进程的预加载脚本，把另一端交给 Agent Host，之后窗口的请求与事件都走这条端口。

渲染进程看不到端口本身。`PortClient` 运行在预加载脚本的隔离世界里，页面只能通过暴露的 API 发起请求。端口由 `hostTransport` 通过 `agent-host:connect` 申请，主进程用 `agent-host:port` 下发，崩溃或撤销时用 `agent-host:reset` 通知。

Agent Host 与 Plugin Host 之间也有一条端口，但消息体不是 `ToPort`/`FromPort`。Plugin Host 使用自己的 `activate`、`call`、`event`、`hook` 等消息类型；它复用的是 `PortChannel` 的载体抽象，而不是 Port RPC 的信封。这一点在阅读日志和排查“方法名不存在”时非常重要。

```mermaid
sequenceDiagram
    participant Page as "页面"
    participant Client as "PortClient（预加载脚本）"
    participant Transport as "hostTransport"
    participant Main as "主进程"
    participant Hub as "Agent Host PortHub"
    Page->>Client: 调用 request(method, params)
    Client->>Client: 校验方法白名单、分配 id、登记 inFlight
    Client->>Transport: 需要端口时发送 agent-host:connect
    Transport->>Main: 转交连接请求
    Main->>Hub: 创建 MessagePort 并发送 host:connect
    Main-->>Client: 下发 agent-host:port
    Client->>Hub: request(id, method, params)
    Hub->>Hub: 校验方法、参数并执行处理器
    Hub-->>Client: response(id, result) 或 error(id, error)
    Client-->>Page: resolve 或 reject
    Hub-->>Client: event 可在任意时刻到达
```

**图表来源**
- [port-client.ts:62-133](file://src/preload/port-client.ts#L62-L133)
- [ipc.ts:60-81](file://src/preload/ipc.ts#L60-L81)
- [utility-host.ts:312-347](file://src/main/utility-host.ts#L312-L347)
- [agent-host.ts:490-505](file://src/main/agent-host.ts#L490-L505)
- [agent-host/rpc.ts:139-195](file://src/agent-host/rpc.ts#L139-L195)

**章节来源**
- [port-client.ts:191-228](file://src/preload/port-client.ts#L191-L228)
- [ipc.ts:60-81](file://src/preload/ipc.ts#L60-L81)
- [utility-host.ts:106-139](file://src/main/utility-host.ts#L106-L139)
- [agent-host.ts:553-566](file://src/main/agent-host.ts#L553-L566)
- [agent-host/rpc.ts:139-195](file://src/agent-host/rpc.ts#L139-L195)

## 详细组件分析

### 消息信封与请求生命周期

`ToPort` 和 `FromPort` 是协议的全部表面。它们没有版本字段，也没有批次字段；版本差异通过方法名和错误码体现。

| 方向 | 类型 | 字段 | 说明 |
|---|---|---|---|
| 到端口 | `request` | `id`、`method`、`params` | 需要应答的调用；`id` 是客户端生成的关联号 |
| 到端口 | `notify` | `method`、`params` | 单向通知；没有 `id`，不分配应答位 |
| 从端口 | `response` | `id`、`result` | 成功应答；`id` 必须与请求一致 |
| 从端口 | `error` | `id`、`error` | 失败应答；`error` 是 `PortError` |
| 从端口 | `event` | `event` | 单向事件；没有 `id`，可以多播 |

`id` 的生命周期由客户端掌握。`PortClient` 从 1 开始递增，每次更换端口时重置为 1；它把 `Pending` 放入 `inFlight`，收到 `response` 或 `error` 后按 `id` 取出并删除。服务端只检查 `id` 是安全整数，不生成、不改写 `id`。如果响应到达时 `id` 已不在 `inFlight` 中，客户端会直接丢弃它。

`request` 与 `notify` 的差异不只是“要不要回包”：

- `request` 会创建 Promise、登记超时、进入 `inFlight`，并且可以因 `revoked`、`failed` 或超时而拒绝。
- `notify` 不创建 Promise、不登记应答位、不设超时；方法名不在白名单时直接返回，参数不可克隆时也静默丢弃。
- `request` 的方法名不在客户端白名单时，立即以 `unknown_method` 拒绝，不会发出；`notify` 的方法名不在白名单时只是不发送。

协议约定：一个合法的 `request` 在端口保持打开、处理器最终返回的前提下，恰好收到一个 `response` 或一个 `error`。如果处理器永不返回，客户端又没有配置 `limitMs`，调用会一直等待；服务端没有内建的请求截止时间。若请求的方向或 `id` 不合法，`PortHub` 只记录一条警告并返回，不会产生应答。

`event` 不占用 `id`，也不与任何请求绑定。服务端可以广播给所有端口，也可以只发给指定端口；客户端把事件交给所有已注册的监听器。事件与 `response` 的到达顺序没有协议保证，事件甚至可能先于应答到达。

```mermaid
sequenceDiagram
    participant Client as "PortClient"
    participant Port as "PortChannel"
    participant Hub as "PortHub"
    Client->>Port: request(id=7, method, params)
    Port->>Hub: onMessage(data)
    Hub->>Hub: 校验 type、id、method
    Hub-->>Port: event（任意时刻）
    Port-->>Client: 分发事件监听器
    Hub-->>Port: response(id=7, result)
    Port-->>Client: resolve(result)
    Note over Client,Hub: 事件与应答没有先后保证
```

**图表来源**
- [port-rpc.ts:30-37](file://src/shared/port-rpc.ts#L30-L37)
- [port-client.ts:173-182](file://src/preload/port-client.ts#L173-L182)
- [port-client.ts:269-286](file://src/preload/port-client.ts#L269-L286)
- [agent-host/rpc.ts:139-195](file://src/agent-host/rpc.ts#L139-L195)

**章节来源**
- [port-rpc.ts:30-37](file://src/shared/port-rpc.ts#L30-L37)
- [port-client.ts:62-102](file://src/preload/port-client.ts#L62-L102)
- [port-client.ts:173-189](file://src/preload/port-client.ts#L173-L189)
- [port-client.ts:269-286](file://src/preload/port-client.ts#L269-L286)
- [agent-host/rpc.ts:139-195](file://src/agent-host/rpc.ts#L139-L195)

### 错误模型

`PortError` 是跨进程错误的最小公共表示：

| 字段 | 类型 | 必填 | 用途 | 注意 |
|---|---|---|---|---|
| `code` | `PortErrorCode` | 是 | 稳定的机器可读错误码 | 客户端据此决定重试、登录或刷新 |
| `message` | `string` | 是 | 面向用户的说明 | 可以是用户语言 |
| `log` | `string` | 否 | 英文日志信息 | 当 `message` 已本地化时，供日志使用 |
| `data` | `unknown` | 否 | 结构化补充信息 | 例如冲突状态、字段名、资源 id |

`PortErrorCode` 的全部取值可以按语义分组理解：

| 错误码 | 分组 | 语义 | 客户端通常动作 |
|---|---|---|---|
| `invalid_params` | 参数与路由 | 参数不合法，或参数无法被端口克隆 | 修正参数后重试；不要原样重发 |
| `unknown_method` | 参数与路由 | 方法名不在客户端白名单、宿主方法表，或宿主不认识 | 检查拼写与版本 |
| `not_found` | 参数与路由 | 目标资源不存在 | 刷新状态后再决定 |
| `busy` | 状态与并发 | 宿主当前忙，暂时不能接受该操作 | 稍后重试或排队 |
| `conflict` | 状态与并发 | 状态冲突，通常表示调用假设的版本或状态已变化 | 重读状态后再应用 |
| `timeout` | 状态与并发 | 窗口停止等待应答；**宿主从不发送此码** | 由客户端本地产生，提示重试 |
| `restricted` | 权限与设备 | 操作受到策略限制 | 不要循环重试 |
| `forbidden` | 权限与设备 | 对方身份不具备该操作能力，例如设备请求只有窗口能做的事，或相反 | 换正确的入口或身份 |
| `terminal_not_allowed` | 权限与设备 | 设备请求的能力未被所有者允许 | 不要重试，提示权限不足 |
| `window_revoked` | 权限与设备 | 主进程撤销了该窗口的 IPC 访问，直到窗口重新加载 | 重新加载窗口 |
| `auth_required` | 认证 | 需要登录或重新认证 | 展示登录入口 |
| `agent_unavailable` | 运行时 | 所需代理当前不可用 | 检查代理安装或启动状态 |
| `agent_error` | 运行时 | 代理执行失败 | 展示错误与日志 |
| `git_error` | 运行时 | Git 操作失败 | 展示 Git 错误 |
| `host_restarted` | 运行时 | 宿主重启过，或当前没有运行 | 等待重连或手动重启 |
| `host_offline` | 运行时 | 目标宿主当前未连接 | 按不可用处理 |
| `unavailable` | 运行时 | 宿主没有该服务，或该服务当前不可用 | 使用降级路径或刷新 |
| `internal` | 运行时 | 未预期的内部错误 | 记录日志并上报 |

`PortRequestError` 是错误到达渲染端后的 `Error` 形态。`contextBridge` 会丢掉 `Error` 自有属性，因此预加载脚本先返回带 `name: 'PortRequestError'` 的普通对象 `PortRejection`，页面再用 `new PortRequestError(error)` 恢复成 `Error`，保留 `code` 与 `data`。`PortRequestError` 不保留 `log` 字段；`log` 是给宿主日志用的。

两个判断工具的侧重点不同：

- `isPortError` 只检查对象是否具有字符串 `code` 和字符串 `message`，不校验 `code` 是否属于枚举。
- `portErrorCode` 只要对象有字符串 `code` 就返回它，否则返回 `null`。它不要求对象是 `PortError`，因此也能识别普通错误对象。

渲染进程把 `portErrorCode` 别名为 `errorCode`，并根据 `window_revoked`、`host_restarted`、`timeout` 映射本地化提示。预加载脚本的 `toError` 还会把结构不完整的错误统一改写成 `internal`，避免页面拿到半截错误对象。

服务端的错误封装路径很清晰：`HostError` 通过 `toPortError()` 转成 `PortError`，并保留 `data`；校验器抛出的非 `HostError` 会被包装成 `invalid_params`；处理器抛出未知异常则落到 `internal`。`PortHub` 对 `internal` 记录错误堆栈，对非读取方法的失败记录 info 日志，但发给客户端的仍然只是安全的 `message`、`code` 和 `data`。

**章节来源**
- [port-rpc.ts:4-76](file://src/shared/port-rpc.ts#L4-L76)
- [port-client.ts:28-60](file://src/preload/port-client.ts#L28-L60)
- [port-client.ts:301-302](file://src/preload/port-client.ts#L301-L302)
- [errors.ts:1-32](file://src/agent-host/errors.ts#L1-L32)
- [agent-host/rpc.ts:51-54](file://src/agent-host/rpc.ts#L51-L54)
- [agent-host/rpc.ts:197-210](file://src/agent-host/rpc.ts#L197-L210)
- [host.ts:3-65](file://src/renderer/src/lib/host.ts#L3-L65)

### 连接状态

`PortConnectionState` 有五个取值。它们不是“网络状态”，而是“窗口与宿主之间这条端口的关系状态”。

| 状态 | 触发条件 | `PortClient` 的动作 | 客户端页面应采取的动作 |
|---|---|---|---|
| `connected` | 新端口成功挂载；队列被冲刷 | 关闭旧端口、重置 `nextId`、注册 `onmessage`、启动端口、发送排队消息 | 正常请求；如果此前断开过，重新读取宿主状态 |
| `reconnecting` | 宿主重启或会话丢失，但尚未放弃 | 丢弃当前端口，将在途请求以 `host_restarted` 拒绝，保留排队请求并重新申请端口 | 等待自动重连；不要假设旧数据仍然有效 |
| `resuming` | 连接方断开但宿主保留会话 | 共享类型定义该状态；当前 `PortClient.reset` 不产生它 | 不重新读取宿主状态，等待连接恢复 |
| `failed` | 崩溃次数过多，重启策略放弃 | 丢弃端口，排队请求以 `host_restarted` 拒绝；后续请求直接拒绝；不会自动申请端口 | 展示“宿主已停止”，允许用户手动重启 |
| `revoked` | 主进程撤销该窗口的 IPC 访问 | 丢弃端口，排队请求以 `window_revoked` 拒绝；后续请求直接拒绝 | 禁用窗口功能，提示重新加载 |

`revoked` 的优先级高于 `failed`。测试覆盖了同时收到 `failed` 与 `revoked` 的情况：最终状态是 `revoked`，在途请求得到 `window_revoked`，后续请求也得到 `window_revoked`。这保证“窗口被撤销”不会被误报成“宿主崩溃”。

`reconnecting` 与 `failed` 的差异也很关键：`reconnecting` 会保留尚未发出的排队请求，并自动重新申请端口；`failed` 会清空排队请求，并且不再自动申请。用户在主进程侧触发重启后，客户端才会重新进入重连流程。

`resuming` 是“宿主保留会话”的状态。渲染进程的启动逻辑在收到 `resuming` 时直接返回，不重新读取宿主状态；只有从断开状态回到 `connected` 时，才重新加载宿主状态、清理空会话、刷新插件与产物等。宿主横幅把 `reconnecting` 和 `resuming` 都显示为连接中的等待状态，把 `revoked` 显示为需要重新加载窗口，把 `failed` 显示为已停止并提供重启按钮。

```mermaid
stateDiagram-v2
    [*] --> Connected
    Connected --> Reconnecting : "宿主重启或会话丢失"
    Connected --> Failed : "重启策略放弃"
    Connected --> Revoked : "主进程撤销窗口访问"
    Reconnecting --> Connected : "新端口挂载并冲刷队列"
    Failed --> Reconnecting : "用户重启后主进程重新拉起"
    Revoked --> Connected : "窗口重新加载"
    Connected --> Connected : "断开后再次连接"
```

**图表来源**
- [port-rpc.ts:39-47](file://src/shared/port-rpc.ts#L39-L47)
- [port-client.ts:230-252](file://src/preload/port-client.ts#L230-L252)
- [port-client.ts:288-299](file://src/preload/port-client.ts#L288-L299)
- [bootstrap.ts:517-547](file://src/renderer/src/app/bootstrap.ts#L517-L547)
- [host-banner.tsx:25-85](file://src/renderer/src/features/shell/host-banner.tsx#L25-L85)

**章节来源**
- [port-rpc.ts:39-47](file://src/shared/port-rpc.ts#L39-L47)
- [port-client.ts:153-171](file://src/preload/port-client.ts#L153-L171)
- [port-client.ts:191-252](file://src/preload/port-client.ts#L191-L252)
- [port-client.test.ts:39-113](file://src/preload/port-client.test.ts#L39-L113)
- [bootstrap.ts:517-547](file://src/renderer/src/app/bootstrap.ts#L517-L547)
- [host-banner.tsx:25-85](file://src/renderer/src/features/shell/host-banner.tsx#L25-L85)

### 通道抽象与载体实现

`PortChannel` 只有四个成员，但每个成员都带有明确约束：

| 成员 | 语义 | 约束 |
|---|---|---|
| `send(message)` | 向对端发送一个普通值 | 不返回应答；是否成功由载体决定 |
| `onMessage(listener)` | 注册消息监听器 | **监听器设置前到达的消息必须排队等待** |
| `onClose(listener)` | 注册关闭监听器 | 端口关闭后调用；已关闭的载体可以在微任务中补发 |
| `close()` | 主动关闭端口 | 之后不再期望收到消息 |

“先到消息需排队”不是可选优化，而是接口契约。Agent Host 和 Plugin Host 的 `MessagePortMain` 适配器都先注册 `message` 监听，再调用 `port.start()`；socket 实现则维护 `waiting` 数组，在 `onMessage` 注册时把积压消息一次性排空。

`ControlChannel` 更窄：只有 `send` 和 `onMessage`，没有 `close`，也没有应答关联。它描述的是宿主与启动它的进程之间的控制链路，消息通过 `type` 区分，例如 `host:init`、`host:ready`、`host:shutdown`、`plugin-host:ping`、`plugin-host:pong`。控制链路不参与 Port RPC 的 `id` 关联。

不同载体的实现差异如下：

| 场景 | 控制通道 | 数据通道 | 关键实现 |
|---|---|---|---|
| 桌面端渲染进程到 Agent Host | 主进程与工具进程之间的父端口 | 每个窗口独立的 `MessageChannelMain` | 主进程把一端交给预加载脚本，另一端交给 Agent Host；预加载脚本通过 IPC 申请端口 |
| Agent Host 到 Plugin Host | 父端口处理初始化、心跳、关闭 | 从父进程转交的 `MessagePortMain` | Plugin Host 把端口适配成 `PortChannel`，但消息体是 Plugin Host 自己的类型 |
| 主进程自用端口 | 无 | `MessageChannelMain` | Agent Host 可为通知岛等主进程消费者创建 `windowId: -1` 的端口 |
| Node.js 宿主 | `child_process.fork` 的 IPC 或本地 socket | 本地 socket | `socket-port.ts` 用 4 字节大端长度前缀承载 JSON；支持先到消息排队与关闭监听 |
| 配对设备到 Agent Host | 由设备通道自身处理 | 共享 `port-rpc` 信封 | `port-rpc` 注释声明该信封也用于配对设备通道；设备侧连接建立不在 `port-rpc`/`port-channel` 中定义 |

桌面端的关键细节是“页面永远拿不到端口”。`PortClient` 位于预加载脚本的隔离世界，`hostTransport` 只把端口交给 `PortClient`；页面通过上下文桥接调用请求方法。主进程在 `handOff` 中创建 `MessageChannelMain`，把 `port2` 通过 `agent-host:port` 发给页面，把 `port1` 通过 `host:connect` 发给工具进程。若页面正在销毁或已经崩溃，端口不会被下发。

Node.js 侧的 socket 实现有明确的帧格式和上限：每条消息是 4 字节大端长度加该长度的 JSON；带 `ArrayBuffer` 的消息会把长度最高位置位，并在 JSON 之后附带缓冲区。单条消息超过 256 MiB 会直接判定流不可信并销毁连接。关闭后注册的 `onClose` 会在微任务中补发，避免监听者永远等不到关闭事件。

**章节来源**
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [agent-host/index.ts:14-51](file://src/agent-host/index.ts#L14-L51)
- [plugin-host/index.ts:14-38](file://src/plugin-host/index.ts#L14-L38)
- [plugin-host/start.ts:205-255](file://src/plugin-host/start.ts#L205-L255)
- [utility-host.ts:312-347](file://src/main/utility-host.ts#L312-L347)
- [agent-host.ts:553-566](file://src/main/agent-host.ts#L553-L566)
- [socket-port.ts:1-264](file://src/shared/socket-port.ts#L1-L264)
- [port-rpc.ts:1-2](file://src/shared/port-rpc.ts#L1-L2)
- [host.ts:3702-3713](file://src/agent-host/host.ts#L3702-L3713)

### 客户端实现：请求表、超时、事件订阅与重连

`PortClient` 是协议在渲染端的全部实现。它维护七个关键状态：当前端口、连接状态、是否已申请端口、下一个 `id`、`inFlight` 请求表、排队消息、事件监听器集合与连接监听器集合。

请求路径按以下顺序执行：

1. 校验方法名是否在 `methods` 白名单中；不在则立即以 `unknown_method` 拒绝。
2. 需要时触发 `connect()`；如果状态是 `revoked`，立即以 `window_revoked` 拒绝；如果状态是 `failed`，立即以 `host_restarted` 拒绝。
3. 创建带超时的 `Pending`。若没有配置 `limitMs`，则不设超时。
4. 如果已有端口，立即分配 `id`、登记 `inFlight` 并发送；否则放入排队数组。
5. 发送时若参数不可克隆，`postMessage` 抛错，客户端删除 `inFlight` 并以 `invalid_params` 拒绝。

超时是纯客户端行为。计时器触发后，客户端会从 `inFlight` 中删除对应条目，从排队数组中移除尚未发出的请求，然后以 `timeout` 拒绝。之后即使宿主的应答到达，也因为找不到 `Pending` 而被丢弃。`timeout` 永远不会由宿主发送。

事件订阅通过 `onEvent` 注册，返回取消订阅函数。`receive` 收到事件后遍历所有监听器，并逐个捕获异常；一个监听器抛错不会阻止其他监听器。连接订阅通过 `onConnection` 注册；如果当前已有状态，会立即回调一次。

重连由 `reset` 驱动：

- 收到 `revoked`：丢弃端口，将在途请求以 `window_revoked` 拒绝，清空排队请求，状态设为 `revoked`。
- 收到 `failed`：丢弃端口，将在途请求以 `host_restarted` 拒绝，清空排队请求，状态设为 `failed`。
- 普通重启：丢弃端口，将在途请求以 `host_restarted` 拒绝，状态设为 `reconnecting`，重新申请端口；排队请求保留，等新端口挂载后发送。

`dropPort` 是“当前端口作废”的统一入口：清空 `onmessage`、关闭端口、拒绝所有在途请求。它不会碰排队数组；排队请求是否失败由调用方决定。

`disconnect` 是用户主动断开：关闭端口、把在途请求以 `unavailable` 拒绝、清空排队请求、把状态设为 `null`。下一次 `request` 或 `connect` 会重新申请端口。测试确认：断开后若收到迟到的重置或迟到的新端口，客户端不会接受；再次请求时会申请新端口，并再次报告 `connected`，以便页面重新读取错过的事件。

**章节来源**
- [port-client.ts:54-133](file://src/preload/port-client.ts#L54-L133)
- [port-client.ts:135-189](file://src/preload/port-client.ts#L135-L189)
- [port-client.ts:191-299](file://src/preload/port-client.ts#L191-L299)
- [port-client.test.ts:85-113](file://src/preload/port-client.test.ts#L85-L113)
- [ipc.ts:60-81](file://src/preload/ipc.ts#L60-L81)

### 服务端实现：方法分派与错误封装

`PortHub` 是 Agent Host 的服务端。它维护端口表、窗口 id、窗口节拍、事件过滤器与 `PatchPacer`。每个端口注册时得到 `port-N` 形式的标识；带 `windowId` 的端口还会创建事件节流器。

服务端只接受 `type === 'request'` 且 `id` 是安全整数的消息。其他消息只记录一条“invalid request”警告，不会回复。这一设计让协议保持简单，但也意味着发送方必须保证信封正确。

方法分派顺序如下：

1. 如果方法在 `REMOVED_PLUGIN_METHODS` 中，返回 `unavailable`，表示该方法已被移除。
2. 如果方法不在 `HOST_METHODS` 中，返回 `unknown_method`。
3. 调用对应的校验器；校验器抛出的非 `HostError` 会被包装成 `invalid_params`。
4. 记录请求日志，然后调用处理器。
5. 成功返回 `response`；失败返回 `error`。未知异常统一落到 `internal`。

`PortHub` 的 `reply` 会在端口仍然存在时发送应答。对于 `sessions.open`、`sessions.snapshot`、`sessions.older`、`sessions.entry`、`sessions.requests` 这五个方法，成功应答前会先冲刷对应会话的节流事件，避免页面先收到快照应答、后收到旧事件。这是“事件与应答无先后保证”的唯一明确例外。

事件发送有两条路径：`broadcast` 发给所有端口，`send` 发给指定端口。每个端口可以带事件白名单；不在白名单中的事件不会发送。带窗口 id 的端口会经过 `PatchPacer`，按窗口节拍合并或延迟事件；没有节流器的端口直接发送。

**章节来源**
- [agent-host/rpc.ts:42-137](file://src/agent-host/rpc.ts#L42-L137)
- [agent-host/rpc.ts:139-210](file://src/agent-host/rpc.ts#L139-L210)
- [errors.ts:1-32](file://src/agent-host/errors.ts#L1-L32)
- [rpc.test.ts:35-65](file://src/agent-host/rpc.test.ts#L35-L65)

### 日志与调试

请求日志是定位 Port RPC 问题的第一手材料。`PortHub` 用 `portId.id` 作为操作名，把请求放进 `withOperation` 上下文；校验通过后调用 `logRequest` 记录方法与参数摘要。参数摘要不会原样记录文本、路径或搜索词，而是记录长度；密钥类字段会被省略；id、枚举、数字和布尔值会保留。

读取类方法按 debug 级别记录，因为窗口会频繁轮询；非读取方法失败时记录 info。`internal` 错误会记录完整堆栈，但跨进程只发送安全的 `message`、`code` 和 `data`。因此排查“宿主为什么失败”应看宿主日志，排查“页面为什么只看到一句话”应看 `PortError.message` 与 `data`。

定位无应答时，按以下顺序检查：

1. 客户端是否配置了 `limitMs`；没有配置时，无应答会表现为 Promise 永远 pending，而不是 `timeout`。
2. 请求是否真的发出；方法不在 `PortClient.methods` 白名单时会在本地以 `unknown_method` 拒绝。
3. 宿主是否收到合法信封；`type` 不是 `request` 或 `id` 不是安全整数时，`PortHub` 只记警告、不回复。
4. 方法是否在 `HOST_METHODS` 中；不在则返回 `unknown_method`。
5. 方法是否在 `REMOVED_PLUGIN_METHODS` 中；在则返回 `unavailable`，不是 `unknown_method`。
6. 处理器是否真正返回；服务端没有内建截止时间。
7. 端口是否已关闭、被替换或被撤销；在途请求会在 `dropPort` 时以 `host_restarted` 或 `window_revoked` 拒绝。

方法名拼写错误有两种表现：客户端白名单会先拦截，返回本地 `unknown_method`；如果客户端没有限制该方法，宿主会在分派阶段返回 `unknown_method`。两者消息文本相近，但前者不会产生宿主请求日志，后者会出现在 `portId.id` 的操作记录中。

事件顺序问题不要依赖到达顺序。事件可能先于应答；窗口节流会让事件延迟；只有快照类方法会在应答前主动冲刷。判断状态是否正确应使用事件自带的序号或会话标识，而不是“先收到事件还是先收到应答”。

**章节来源**
- [port-client.ts:104-133](file://src/preload/port-client.ts#L104-L133)
- [agent-host/rpc.ts:139-210](file://src/agent-host/rpc.ts#L139-L210)
- [requests.ts:1-126](file://src/shared/log/requests.ts#L1-L126)
- [rpc.test.ts:35-65](file://src/agent-host/rpc.test.ts#L35-L65)

### 完整示例：内存通道

下面给出一个不依赖 Electron 的内存通道实现方案，可用于单元测试。它不提供真实网络，只验证信封、关联、超时和事件分发。

**实现步骤**

1. 创建两个端点，各自持有一个对端端点引用、一个消息监听器、一个关闭监听器和一个等待队列。
2. `send` 先对消息做结构化克隆；如果已经注册监听器，就异步投递；否则放入等待队列。
3. `onMessage` 保存监听器，并同步排空等待队列。这样即使请求在监听器注册前到达，也不会丢失。
4. `onClose` 保存关闭监听器；`close` 标记关闭并通知对端。
5. 客户端使用 `PortClient`，把内存端点包装成 `ClientPort`；服务端使用 `PortHub` 或一个最小分派器，把端点包装成 `PortChannel`。
6. 测试宿主在收到 `request` 后，按 `id` 回送 `response` 或 `error`；也可以主动发送 `event`。
7. 测试结束后关闭两端，确认在途请求被拒绝、监听器被清理。

现有测试已经提供了可复用的骨架：`TestPort` 在发送时执行 `structuredClone`，用待应答表关联 `id`，记录事件并检查补丁序号；`FakePort` 则实现了服务端的最小 `PortChannel`，用于验证未知方法、应答和事件过滤。`PortClient` 的测试夹具则用假的 `PortTransport` 和 `ClientPort` 模拟端口下发、重置与断开。

**一次请求的成功路径**

1. 测试调用 `request('demo.echo', { text: 'hi' })`。
2. 客户端分配 `id = 7`，登记 `inFlight`，通过内存通道发送 `request`。
3. 宿主收到后返回 `response`，`id` 仍为 7，`result` 为任意普通值。
4. 客户端按 `id` 找到 `Pending`，删除条目并 `resolve`。

**一次 `busy` 错误**

宿主在处理请求时发现资源正被占用，可以返回 `error`，`code` 为 `busy`。客户端会得到 `PortRequestError`，其 `code` 为 `busy`，`message` 为宿主给出的用户可读文本。此时不应立即重试，而应提示用户稍后再试或进入排队。`busy` 是业务状态，不是通道故障；端口仍然可用。

**一次 `auth_required` 错误**

宿主在调用代理前发现未登录或凭据失效，可以返回 `error`，`code` 为 `auth_required`。客户端应展示登录入口，而不是循环重试。该错误同样不会关闭端口，后续请求仍可继续。

**一次超时**

1. 客户端为方法配置 `limitMs = 30`。
2. 宿主收到请求后故意不回复。
3. 30 毫秒后，客户端从 `inFlight` 与等待队列中删除该请求，并以 `timeout` 拒绝。
4. 如果宿主随后才回复，客户端因找不到 `id` 而丢弃该应答。

超时只说明“窗口等不及了”，不说明宿主失败。若要区分“宿主崩溃”和“宿主太慢”，应结合连接状态与宿主日志判断。

```mermaid
sequenceDiagram
    participant Test as "测试用例"
    participant Client as "PortClient"
    participant Memory as "内存 PortChannel"
    participant Host as "测试宿主"
    Test->>Client: request("demo.echo", params)
    Client->>Client: 分配 id=7，登记 inFlight
    Client->>Memory: send(request id=7)
    Memory->>Host: onMessage(data)
    Host-->>Memory: send(event)
    Memory-->>Client: onMessage(event)
    Client-->>Test: 事件监听器被调用
    Host-->>Memory: send(error busy)
    Memory-->>Client: onMessage(error id=7)
    Client-->>Test: reject PortRequestError(busy)
    Note over Client,Host: 事件先于应答到达是允许的
```

**图表来源**
- [port-client.ts:62-133](file://src/preload/port-client.ts#L62-L133)
- [port-client.ts:269-286](file://src/preload/port-client.ts#L269-L286)
- [harness.ts:146-174](file://src/agent-host/testing/harness.ts#L146-L174)
- [rpc.test.ts:6-65](file://src/agent-host/rpc.test.ts#L6-L65)
- [port-client.test.ts:1-113](file://src/preload/port-client.test.ts#L1-L113)

**章节来源**
- [port-client.ts:104-133](file://src/preload/port-client.ts#L104-L133)
- [port-client.ts:269-286](file://src/preload/port-client.ts#L269-L286)
- [harness.ts:146-174](file://src/agent-host/testing/harness.ts#L146-L174)
- [rpc.test.ts:6-65](file://src/agent-host/rpc.test.ts#L6-L65)
- [port-client.test.ts:1-113](file://src/preload/port-client.test.ts#L1-L113)

### 协议边界

Port RPC 的边界需要明确，否则很容易把业务问题误判成通道问题。

- **只承载普通值**：信封字段是 JSON 兼容值，不传函数、套接字、进程句柄或类实例。`request` 的参数不可克隆时会在客户端变成 `invalid_params`；`notify` 的参数不可克隆时静默丢弃。
- **不做业务校验**：信封层只检查 `type`、`id` 和方法是否存在；参数由校验器逐方法处理，权限由业务层或网关判断。`restricted`、`forbidden`、`terminal_not_allowed` 等错误码不由 `PortHub` 的路由逻辑产生。
- **事件不保证先后**：事件可以早于、晚于或穿插在应答之间。只有快照类方法在成功应答前主动冲刷事件。
- **`notify` 没有应答**：`PortClient` 提供 `notify`，但采用 `PortHub` 的 Agent Host 在 `receive` 中只接受 `request`；发给它的 `notify` 不会进入业务处理器，也没有错误返回。需要结果或错误时应使用 `request`。
- **Plugin Host 不是 Port RPC**：Plugin Host 复用 `PortChannel`，但消息体是自己的 `activate`、`call`、`event`、`hook` 等类型，不是 `ToPort`/`FromPort`。
- **配对设备共享信封**：`port-rpc` 注释声明该信封也用于配对设备到 Agent Host 的通道；设备如何建立连接、如何认证由该通道自身处理，不在 `port-rpc`/`port-channel` 中定义。
- **服务端没有内建截止时间**：超时是客户端行为。长耗时处理器需要在上层自行控制，或由客户端配置 `limitMs`。

**章节来源**
- [port-rpc.ts:1-37](file://src/shared/port-rpc.ts#L1-L37)
- [port-client.ts:94-102](file://src/preload/port-client.ts#L94-L102)
- [port-client.ts:173-182](file://src/preload/port-client.ts#L173-L182)
- [agent-host/rpc.ts:139-210](file://src/agent-host/rpc.ts#L139-L210)
- [plugin-host/start.ts:32-124](file://src/plugin-host/start.ts#L32-L124)
- [host.ts:3702-3713](file://src/agent-host/host.ts#L3702-L3713)

## 依赖分析

共享层没有反向依赖。`port-rpc.ts` 不导入任何模块；`port-channel.ts` 也不导入任何模块；`socket-port.ts` 只依赖 Node 的 `crypto`、`fs`、`net`、`os`、`path` 和 `port-channel`。

预加载脚本依赖共享的 IPC 类型和 `port-rpc`，但不把端口交给页面。Agent Host 的 `rpc.ts` 依赖共享的 Agent Host 方法表、`PatchPacer`、`port-channel`、`port-rpc`、日志、`HostError` 和 i18n。Agent Host 与 Plugin Host 的 `index.ts` 是各自进程里唯一使用 Electron 的文件，负责把 `MessagePortMain` 适配成 `PortChannel`。

主进程依赖 Electron 的 `utilityProcess` 和 `MessageChannelMain`，并通过 `UtilityHost` 管理工具进程生命周期。渲染进程只依赖预加载脚本暴露的 API，以及 `portErrorCode` 这类共享判断工具。

在已读链路中，依赖方向是单向的：共享协议 ← 预加载/宿主/主进程 ← 渲染页面。没有发现共享层反向依赖宿主或主进程的循环。

```mermaid
graph LR
    RPC["port-rpc.ts"]
    CH["port-channel.ts"]
    PC["preload/port-client.ts"]
    IPC["preload/ipc.ts"]
    HUB["agent-host/rpc.ts"]
    ERR["agent-host/errors.ts"]
    AHIDX["agent-host/index.ts"]
    PHIDX["plugin-host/index.ts"]
    SOCK["socket-port.ts"]
    UH["main/utility-host.ts"]
    MAIN["main/agent-host.ts"]
    PC --> RPC
    PC --> IPC
    HUB --> CH
    HUB --> RPC
    HUB --> ERR
    ERR --> RPC
    AHIDX --> CH
    PHIDX --> CH
    SOCK --> CH
    MAIN --> UH
    MAIN --> AHIDX
```

**图表来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [port-client.ts:3-4](file://src/preload/port-client.ts#L3-L4)
- [ipc.ts:1-12](file://src/preload/ipc.ts#L1-L12)
- [agent-host/rpc.ts:1-14](file://src/agent-host/rpc.ts#L1-L14)
- [agent-host/index.ts:1-18](file://src/agent-host/index.ts#L1-L18)
- [plugin-host/index.ts:1-12](file://src/plugin-host/index.ts#L1-L12)
- [socket-port.ts:1-14](file://src/shared/socket-port.ts#L1-L14)
- [utility-host.ts:1-14](file://src/main/utility-host.ts#L1-L14)

**章节来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [agent-host/rpc.ts:1-14](file://src/agent-host/rpc.ts#L1-L14)
- [agent-host/index.ts:1-18](file://src/agent-host/index.ts#L1-L18)
- [plugin-host/index.ts:1-12](file://src/plugin-host/index.ts#L1-L12)
- [socket-port.ts:1-14](file://src/shared/socket-port.ts#L1-L14)

## 性能考量

Port RPC 的性能主要受四件事影响：消息大小、克隆成本、事件量和超时管理。

- **懒连接**：`PortClient` 的 `lazy` 选项允许第一次请求时才申请端口，未使用宿主不会启动。对启动成本较高的 Agent Host 很重要。
- **请求表是 Map**：按 `id` 查找应答是常数时间。超时触发时，客户端会遍历 `inFlight` 找到对应条目，并从排队数组过滤该请求；并发请求很多时，这是一次线性清理，但只在超时时发生。
- **事件多播有节流**：`PortHub` 支持按窗口设置节拍，`PatchPacer` 可以合并或延迟事件；事件白名单可以避免不需要的事件跨进程。快照类方法会在应答前冲刷事件，保证页面不会先拿到快照、后处理旧事件。
- **消息克隆是主要成本**：每条消息都会跨进程克隆。大参数、大结果和大事件都会增加延迟；`request` 的参数不可克隆时还会直接失败。协议层不做压缩或分片。
- **socket 有硬上限**：本地 socket 的单条消息上限为 256 MiB；超过上限会销毁连接。分帧使用 4 字节长度前缀，接收端维护块队列，适合流式读取，但不适合超大单条消息。
- **工具进程有生命周期上限**：`UtilityHost` 会等待就绪消息、停止时等待退出、必要时强制终止，并在崩溃后按策略重启；放弃后进入 `failed`，不再自动重启。这避免了崩溃循环，但也意味着 `failed` 状态下客户端请求会快速失败。
- **服务端没有截止时间**：请求是否超时完全由客户端决定。长时间运行的处理器应在上层提供进度事件或拆分请求，否则客户端只能等待或超时。

**章节来源**
- [port-client.ts:16-26](file://src/preload/port-client.ts#L16-L26)
- [port-client.ts:104-133](file://src/preload/port-client.ts#L104-L133)
- [agent-host/rpc.ts:89-117](file://src/agent-host/rpc.ts#L89-L117)
- [agent-host/rpc.ts:173-195](file://src/agent-host/rpc.ts#L173-L195)
- [socket-port.ts:1-264](file://src/shared/socket-port.ts#L1-L264)
- [utility-host.ts:84-104](file://src/main/utility-host.ts#L84-L104)
- [utility-host.ts:186-224](file://src/main/utility-host.ts#L186-L224)

## 故障排查指南

| 现象 | 可能原因 | 排查点 | 处理 |
|---|---|---|---|
| 请求 Promise 永远不结束 | 没有配置 `limitMs`，处理器未返回，或端口未真正挂载 | `inFlight` 是否有条目、宿主请求日志、连接状态 | 配置超时；修复处理器；检查端口下发 |
| 立刻收到 `unknown_method`，宿主没有日志 | 方法名不在 `PortClient.methods` 白名单 | 客户端方法表与调用拼写 | 修正方法名或白名单 |
| 宿主返回 `unknown_method` | 方法不在 `HOST_METHODS` | 宿主版本、方法名大小写 | 对齐版本或改用支持的方法 |
| 宿主返回 `unavailable` | 方法在 `REMOVED_PLUGIN_METHODS`，或服务当前不可用 | 是否已移除、宿主是否具备该服务 | 使用替代方法或刷新 |
| 收到 `invalid_params` | 参数不可克隆，或校验器拒绝 | 参数是否包含函数/句柄；`data` 中的字段提示 | 改为普通值；修正参数 |
| 收到 `host_restarted` | 宿主重启、端口被替换，或宿主未运行 | 连接状态、`UtilityHost` 历史 | 等待重连；`failed` 时手动重启 |
| 收到 `window_revoked` | 主进程撤销了窗口 IPC | 宿主横幅、主进程撤销原因 | 重新加载窗口 |
| `notify` 没有任何效果 | 当前 `PortHub` 只处理 `request` | 宿主是否记录 invalid request | 改用 `request`，或由具体宿主实现 notify |
| 事件顺序与预期不符 | 事件与应答无先后保证，或事件被节流 | 事件序号、窗口节拍、是否快照方法 | 使用序号合并状态，不依赖到达顺序 |
| 连接一直处于 `reconnecting` | 新端口未下发、工具进程未就绪 | 主进程端口下发、工具进程就绪日志 | 检查启动错误；必要时重启 |
| 连接处于 `failed` | 崩溃次数过多，重启策略放弃 | `UtilityHost` 历史与宿主日志 | 修复崩溃后手动重启 |

**章节来源**
- [port-client.ts:62-133](file://src/preload/port-client.ts#L62-L133)
- [port-client.ts:230-299](file://src/preload/port-client.ts#L230-L299)
- [agent-host/rpc.ts:139-210](file://src/agent-host/rpc.ts#L139-L210)
- [utility-host.ts:84-104](file://src/main/utility-host.ts#L84-L104)
- [utility-host.ts:293-347](file://src/main/utility-host.ts#L293-L347)
- [host-banner.tsx:25-85](file://src/renderer/src/features/shell/host-banner.tsx#L25-L85)

## 结论

`port-rpc.ts` 和 `port-channel.ts` 把宿主通信拆成了两个非常薄的层次：信封负责“消息是什么”，通道负责“消息怎么过去”。这种拆分让同一套请求、错误、事件和连接状态可以运行在 Electron 的 `MessagePort`、Node.js 的本地 socket，以及未来的其他载体上。

最重要的约束有五条：`request` 必须有 `id` 并且只得到一个应答；`notify` 没有应答位；`event` 不参与关联且可以多播；错误必须用稳定的 `code` 表达；事件与应答没有先后保证。实现上，客户端负责请求表、超时和重连，服务端负责方法分派、参数校验和错误封装；两端都不把业务规则塞进信封层。

理解这些边界后，大多数“宿主没反应”“方法不存在”“事件顺序乱了”的问题都可以快速归类：是信封不合法、方法不匹配、处理器未返回、端口已失效，还是客户端根本没有等到超时。对于 Agent Host 与 Plugin Host 之间的端口，还要记住它们复用的是通道抽象，而不是 Port RPC 信封。