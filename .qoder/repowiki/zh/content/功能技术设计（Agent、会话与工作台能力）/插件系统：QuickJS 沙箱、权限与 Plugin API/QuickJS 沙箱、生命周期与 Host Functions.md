# QuickJS 沙箱、生命周期与 Host Functions

<cite>
**本文引用的文件**
- [index.ts](file://src/plugin-host/index.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [plugins.test.ts](file://src/plugin-host/plugins.test.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [storage.ts](file://src/agent-host/plugin-runtime/storage.ts)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [own-api.ts](file://src/agent-host/plugin-runtime/own-api.ts)
- [client.test.ts](file://src/agent-host/plugin-runtime/client.test.ts)
- [files.test.ts](file://src/agent-host/plugin-runtime/files.test.ts)
</cite>

## 目录

1. [引言](#1-引言)
2. [项目结构与插件宿主位置](#2-项目结构与插件宿主位置)
3. [核心组件](#3-核心组件)
4. [架构总览](#4-架构总览)
5. [详细组件分析](#5-详细组件分析)
   - 5.1 [启动与握手：UtilityHost、start.ts 与 index.ts](#51-启动与握手utilityhoststartts-与-indexts)
   - 5.2 [沙箱模型：engine.ts 与 environment.ts](#52-沙箱模型enginets-与-environmentts)
   - 5.3 [生命周期与事件：PluginManager、事件总线与 Hooks](#53-生命周期与事件pluginmanager事件总线与-hooks)
   - 5.4 [Host Functions 白名单与权限模型](#54-host-functions-白名单与权限模型)
   - 5.5 [资源限制与隔离](#55-资源限制与隔离)
   - 5.6 [示例走查：成功调用、抛错与启停影响](#56-示例走查成功调用抛错与启停影响)
6. [依赖分析](#6-依赖分析)
7. [性能考量](#7-性能考量)
8. [排障指南](#8-排障指南)
9. [结论](#9-结论)
10. [附录：常量与错误码速查](#10-附录常量与错误码速查)

---

## 1. 引言

插件运行时把「不可信的插件脚本」与「拥有完整 Node.js 能力的宿主」拆成两个进程：

- **插件宿主进程（plugin-host）**：以 Electron utility process 形式被拉起，内部为每个插件创建独立的 QuickJS（编译为 WebAssembly）实例。脚本只能看见 `kettu`、`console`、`setTimeout`、`clearTimeout`、`module`、`exports` 这几样东西，看不见 `process`、`require`、`fetch`、`Buffer`、`WebAssembly` 等任何宿主对象。
- **Agent Host 进程（agent-host）**：真正实现 storage、network、sessions、bots 等能力，并通过一条 `MessagePort` 向插件宿主下发「激活 / 调用 / 事件 / 钩子 / 停用 / 启用」请求，同时接收插件主动发起的 host function 调用。

本文面向需要**运维、排障与扩展插件能力**的开发者，逐层说明：

1. 进程如何被拉起、`start.ts` 与 `index.ts` 各管什么、两端消息的方向与生命周期；
2. QuickJS 沙箱如何创建、注入什么、销毁时机；
3. `PluginManager` 的状态机、事件与 Hooks 的注册与触发顺序、失败传播策略；
4. 两层 host function 白名单（插件宿主内的 `log`、`echo`，以及 agent-host 的 `createPluginApi` 目录）、权限声明与拒绝方式；
5. 单次调用时限、内存、载荷体积等硬限制，插件崩溃的隔离范围与熔断策略；
6. 可运行的调用走查、启停对进行中会话与工具调用的影响，以及常见故障的定位路径。

> 证据边界说明：插件宿主进程（`src/plugin-host`）自身的 host function 白名单只有 `log` 与 `echo`；storage、network、download、bots、connector、sessions 等能力位于 `src/agent-host/plugin-runtime`，通过 `function-call` 转发后在 agent-host 内执行。该目录还包含 `hooks.ts`、`tools.ts`、`views.ts`、`view-data.ts`、`files.ts`、`sessions-api.ts`、`refs.ts`、`ref-data.ts`、`installed.ts`、`card-images.ts`、`channels.ts`、`client.ts`、`network.ts`、`ws.ts` 等模块，它们共用同一 `PluginApiCall` 契约。本文逐项核实的是 `functions.ts` 的组装结果、`own-api.ts` 的 storage 段、`call.ts` 的权限判定以及 `storage.ts` 的持久化实现；未读取到的具体调用名不会在本文中被臆造。

---

## 2. 项目结构与插件宿主位置

插件运行时代码分布在两个位置：

| 位置 | 角色 | 关键文件 |
|---|---|---|
| `src/plugin-host/` | 独立工具进程，唯一执行插件脚本的地方 | `index.ts`（进程入口）、`start.ts`（初始化与请求分发）、`plugins.ts`（插件管理）、`environment.ts`（沙箱环境）、`engine.ts`（QuickJS 编译）、`host-functions.ts`（进程内白名单）、`plugins.test.ts`（测试） |
| `src/agent-host/plugin-runtime/` | 宿主能力实现，回答被转发的 host function | `functions.ts`（调用目录组装）、`call.ts`（权限判定）、`storage.ts`（插件自有 KV 存储）、`own-api.ts`（storage 等自有能力调用）、`network.ts` / `ws.ts` / `files.ts` / `sessions-api.ts` 等 |
| `src/shared/` | 两个进程共同遵守的协议与常量 | `plugin-host.ts`（消息类型、错误码、限制常量、`pluginCallWaitMs`） |

`src/plugin-host` 只有 7 个文件，边界非常清晰：**除 `index.ts` 之外没有文件接触 Electron**，因此 `start.ts`、`plugins.ts`、`environment.ts` 都可以在纯 Node.js + WebAssembly 环境下直接单测（`plugins.test.ts` 正是这样做的）。

```mermaid
graph TB
    subgraph MainSide["主进程侧"]
        UH["UtilityHost<br/>拉起工具进程 / 心跳 / 强杀"]
    end
    subgraph PluginProcess["plugin-host 工具进程"]
        IDX["index.ts<br/>parentPort 与 MessagePort 适配"]
        ST["start.ts<br/>init / 请求分发 / 转发等待"]
        PM["plugins.ts<br/>PluginManager"]
        ENV["environment.ts<br/>PluginEnvironment"]
        ENG["engine.ts<br/>WASM 编译与实例"]
        HF["host-functions.ts<br/>log / echo"]
    end
    subgraph AgentProcess["agent-host 进程"]
        PR["plugin-runtime/functions.ts<br/>createPluginApi"]
        PA["plugin-runtime/own-api.ts<br/>storage.*"]
        CL["plugin-runtime/call.ts<br/>missingPermission"]
        PST["plugin-runtime/storage.ts<br/>storage.json"]
    end
    UH -->|"plugin-host:init / connect / ping / shutdown"| IDX
    IDX --> ST
    ST --> PM
    PM --> ENV
    ENV --> ENG
    PM --> HF
    PM -->|"function-call"| PR
    PR --> PA
    PR --> CL
    PA --> PST
```

**图表源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:50-131](file://src/plugin-host/start.ts#L50-L131)
- [plugins.ts:44-131](file://src/plugin-host/plugins.ts#L44-L131)
- [functions.ts:92-149](file://src/agent-host/plugin-runtime/functions.ts#L92-L149)

**本节源码**
- [index.ts:1-12](file://src/plugin-host/index.ts#L1-L12)
- [start.ts:1-31](file://src/plugin-host/start.ts#L1-L31)
- [plugin-host.ts:1-3](file://src/shared/plugin-host.ts#L1-L3)

---

## 3. 核心组件

| 组件 | 源码位置 | 职责 | 对外契约 |
|---|---|---|---|
| `startPluginHost` | [start.ts:203-255](file://src/plugin-host/start.ts#L203-L255) | 接收控制通道消息；加载 WASM；创建服务；缓存握手前到达的端口；响应心跳与关闭 | `StartedPluginHost.connect(port)` |
| `createPluginService` | [start.ts:133-201](file://src/plugin-host/start.ts#L133-L201) | 管理「当前端口 + PluginManager + 转发中的调用」；端口更换时清空全部状态 | `connect` / `stop` |
| `servePort` | [start.ts:50-131](file://src/plugin-host/start.ts#L50-L131) | 逐条校验 `AgentToPluginHost` 消息，用 `requestId` 回 `answer`；处理 `restore` 与 `function-result` | 协议层校验与错误归一化 |
| `PluginManager` | [plugins.ts:44-240](file://src/plugin-host/plugins.ts#L44-L240) | 插件条目的加载、激活、停用、启用、崩溃计数与状态广播 | `activate` / `call` / `event` / `hook` / `deactivate` / `enable` / `restore` / `status` / `clear` |
| `PluginEnvironment` | [environment.ts:255-562](file://src/plugin-host/environment.ts#L255-L562) | 单个插件的 QuickJS 运行时、全局注入、JSON 跨界、期限中断、崩溃判定 | `create` / `call` / `hook` / `event` / `dispose` |
| `loadEngine` / `Engine` | [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24) | 每进程编译一次 WASM 模块，按插件实例化 | `instantiate()` |
| `HOST_FUNCTIONS` | [host-functions.ts:18-22](file://src/plugin-host/host-functions.ts#L18-L22) | 插件宿主自己回答的 host function 全集 | `log`、`echo` |
| `createPluginApi` | [functions.ts:69-149](file://src/agent-host/plugin-runtime/functions.ts#L69-L149) | agent-host 侧调用目录，每项声明权限与实现 | `Record<string, PluginApiCall>` |
| `PluginStorage` | [storage.ts:17-120](file://src/agent-host/plugin-runtime/storage.ts#L17-L120) | 插件自有 KV 文件，整文件原子替换、按插件串行化写 | `get` / `keys` / `set` / `delete` / `forget` |
| `missingPermission` | [call.ts:22-42](file://src/agent-host/plugin-runtime/call.ts#L22-L42) | 计算一次调用缺少的权限名 | 返回权限名或 `null` |

**本节源码**
- [start.ts:33-48](file://src/plugin-host/start.ts#L33-L48)
- [plugins.ts:17-42](file://src/plugin-host/plugins.ts#L17-L42)
- [environment.ts:17-58](file://src/plugin-host/environment.ts#L17-L58)

---

## 4. 架构总览

整体是「控制面 + 数据面」双通道结构：

- **控制面**：主进程 ↔ 插件宿主，走 `process.parentPort`。只用于 `init`（给 WASM 路径）、`connect`（转移 MessagePort）、`ping/pong`、`shutdown/stopped`。
- **数据面**：agent-host ↔ 插件宿主，走被转移进来的 `MessagePort`。承载插件请求与 `status`、`function-call` 回调。
- **能力面**：插件脚本 ↔ 插件宿主，只通过 5 个原生函数（`call`、`settle`、`timer`、`clearTimer`、`log`）传递数字与字符串。

```mermaid
sequenceDiagram
    participant Main as "主进程 UtilityHost"
    participant IDX as "index.ts"
    participant ST as "start.ts"
    participant Agent as "agent-host"
    participant PM as "PluginManager"
    participant Env as "PluginEnvironment"

    Main->>IDX: "plugin-host:init { wasmPath }"
    IDX->>ST: "初始化回调"
    ST->>ST: "readFile(wasm) + loadEngine"
    ST->>Main: "plugin-host:ready"
    Agent->>Main: "提供 MessagePort（转移列表）"
    Main->>IDX: "plugin-host:connect + ports[0]"
    IDX->>ST: "host.connect(channel(port))"
    ST->>PM: "connect：清空旧状态并挂载端口"
    Agent->>ST: "activate / call / event / hook"
    ST->>PM: "校验后分发"
    PM->>Env: "创建或进入沙箱"
    Env-->>PM: "结果或 PluginRequestError"
    PM-->>Agent: "answer { requestId, result | error }"
    PM-->>Agent: "status（每次状态变化）"

    loop "心跳"
        Main->>IDX: "plugin-host:ping { id }"
        IDX-->>Main: "plugin-host:pong { id }"
    end

    Main->>IDX: "plugin-host:shutdown"
    IDX->>ST: "service.stop()"
    ST-->>Main: "plugin-host:stopped"
    IDX->>IDX: "setImmediate(process.exit(0))"
```

**图表源码**
- [index.ts:27-38](file://src/plugin-host/index.ts#L27-L38)
- [start.ts:203-255](file://src/plugin-host/start.ts#L203-L255)
- [start.ts:139-201](file://src/plugin-host/start.ts#L139-L201)
- [plugin-host.ts:122-164](file://src/shared/plugin-host.ts#L122-L164)

**本节源码**
- [plugin-host.ts:100-164](file://src/shared/plugin-host.ts#L100-L164)

---

## 5. 详细组件分析

### 5.1 启动与握手：UtilityHost、start.ts 与 index.ts

#### 5.1.1 职责划分

| 文件 | 负责 | 不负责 |
|---|---|---|
| `index.ts` | 进程入口；启动日志与调试检查器；把 `process.parentPort` 包装成控制通道；把转移进来的 `MessagePortMain` 包装成 `PortChannel`；识别 `plugin-host:connect` 并转交 | 不解析业务请求，不碰插件 |
| `start.ts` | 加载 WASM、创建 `PluginService` 与 `PluginManager`；校验并分发 `AgentToPluginHost`；维护「转发中的 host function」表；处理 `ping` 与 `shutdown` | 不直接执行插件脚本，不直接实例化 QuickJS |
| `plugins.ts` | 作为端口消息的处理方，决定加载/停用/启用与状态广播 | 不处理控制面消息 |
| `engine.ts` | 编译 WASM 与按插件实例化 | 不注入全局对象 |

`index.ts` 的注释明确指出：它是插件宿主中**唯一**使用 Electron 的文件，其余文件可以在纯 Node 环境下测试。

**本节源码**
- [index.ts:1-12](file://src/plugin-host/index.ts#L1-L12)
- [start.ts:1-32](file://src/plugin-host/start.ts#L1-L32)

#### 5.1.2 端口适配

`index.ts` 中的 `channel()` 把 `MessagePortMain` 适配成统一的 `PortChannel`：

- `send` → `port.postMessage`
- `onMessage` → 先注册 `message` 监听，再调用 `port.start()`。注释说明端口会在启动前排队，因此不会丢失在监听器挂上之前到达的消息。
- `onClose` / `close` 一一对应。

这一步很关键：**先挂监听再 start**，否则握手后的第一条 `activate` 可能被丢弃。

**本节源码**
- [index.ts:13-25](file://src/plugin-host/index.ts#L13-L25)

#### 5.1.3 初始化顺序与「先握手后建服务」

`startPluginHost` 用 `service`、`starting`、`waiting` 三个变量处理时序竞争：

1. `plugin-host:init` 到达时，若 `starting` 已为真则忽略，保证只初始化一次；
2. `init` 读取 `wasmPath` 指向的字节，`loadEngine` 编译后创建 `PluginService`；
3. 如果 `connect` 早于 `init` 完成，端口被暂存在 `waiting`；`init` 完成后立即 `service.connect(waiting)`；
4. `init` 失败时打印 `Plugin host failed to start:` 并 `process.exit(1)`。源码注释说明：没有引擎宿主无法工作，**由启动它的进程负责重启**；
5. 初始化成功后向主进程回 `plugin-host:ready`。

`connect` 的规则是：服务已就绪就立即接入；否则替换 `waiting`（旧端口先 `close`）。

**本节源码**
- [start.ts:203-245](file://src/plugin-host/start.ts#L203-L245)

#### 5.1.4 消息方向与生命周期

控制面消息（主进程 ↔ 插件宿主）：

| 方向 | 消息 | 语义 |
|---|---|---|
| 主 → 宿主 | `plugin-host:init { wasmPath, socketPath? }` | 提供引擎 WASM 路径；`socketPath` 用于 Node.js 下监听本地套接字（桌面端由主进程给出） |
| 主 → 宿主 | `plugin-host:connect` | 消息体不带端口，真正的 `MessagePort` 在转移列表中 |
| 主 → 宿主 | `plugin-host:ping { id }` | 心跳 |
| 主 → 宿主 | `plugin-host:shutdown` | 优雅关闭 |
| 宿主 → 主 | `plugin-host:ready` | 引擎加载完成，可以接入端口 |
| 宿主 → 主 | `plugin-host:pong { id }` | 心跳应答 |
| 宿主 → 主 | `plugin-host:stopped` | 已卸载全部插件并关闭端口 |

数据面消息（agent-host ↔ 插件宿主）：

| 方向 | 消息 | 说明 |
|---|---|---|
| Agent → 宿主 | `activate { requestId, plugin, trigger }` | `plugin` 必须是合法 `PluginScript`；`trigger` 必须在清单声明的激活项中 |
| Agent → 宿主 | `call { requestId, pluginId, name, args, deadline }` | 调用脚本导出的函数；`deadline` 为 `call` 或 `before-send` |
| Agent → 宿主 | `event { requestId, pluginId, name, payload }` | 投递事件，不等待回答 |
| Agent → 宿主 | `hook { requestId, pluginId, name, payload, deadline? }` | 投递钩子并收集各监听器返回值与错误 |
| Agent → 宿主 | `deactivate / enable { requestId, pluginId }` | 卸载 / 解除熔断 |
| Agent → 宿主 | `restore { disabled: [{ id, reason }] }` | 进程重启后恢复「此前已被禁用」的插件，避免重启即复活 |
| Agent → 宿主 | `function-result { callId, result }` 或 `{ callId, error }` | 回答插件发起的 host function |
| 宿主 → Agent | `answer { requestId, result }` 或 `{ requestId, error }` | 每个请求的应答；`undefined` 结果统一成 `null` |
| 宿主 → Agent | `status { plugins }` | 每次状态变化推送全量插件状态 |
| 宿主 → Agent | `function-call { callId, pluginId, name, args }` | 转发插件宿主不认识的 host function |

**本节源码**
- [plugin-host.ts:100-164](file://src/shared/plugin-host.ts#L100-L164)
- [start.ts:50-131](file://src/plugin-host/start.ts#L50-L131)

#### 5.1.5 就绪、心跳、停止与强杀

- **就绪**：以 `plugin-host:ready` 为界。收到之前到达的端口会被暂存，收到之后直接接入。
- **心跳**：宿主只负责在收到 `plugin-host:ping` 时回 `plugin-host:pong`。`src/shared/plugin-host.ts` 定义 `PLUGIN_HOST_PING_INTERVAL_MS = 15_000`（15 秒一次）与 `PLUGIN_HOST_PING_TIMEOUT_MS = 10_000`（10 秒无应答即被杀死并重启），执行方是拉起该进程的主进程侧。
- **空闲退出**：`PLUGIN_HOST_IDLE_STOP_MS = 30_000`，注释语义为「没有活跃插件时进程再驻留 30 秒」，以便刚被唤醒的插件还能找到它。
- **优雅停止**：`plugin-host:shutdown` → `service.stop()`（卸载全部插件、丢弃转发中的调用、关闭端口）→ 回 `plugin-host:stopped` → `setImmediate(process.exit(0))`，保证 `stopped` 先发出。
- **强杀**：心跳超时或 `init` 失败后由主进程终止并重启；插件宿主自身在 `init` 失败时也会主动 `exit(1)`。
- **端口断开**：端口的 `close` 事件会触发 `manager.clear()` 与 `dropForwarded()`，并把 `port` 置空；之后任何转发都返回「`The host function cannot be reached`」。

**本节源码**
- [plugin-host.ts:20-29](file://src/shared/plugin-host.ts#L20-L29)
- [start.ts:245-255](file://src/plugin-host/start.ts#L245-L255)
- [start.ts:169-201](file://src/plugin-host/start.ts#L169-L201)

#### 5.1.6 端口更换：一个新 agent-host 就是一张白纸

`connect` 的实现顺序是「关旧端口 → `manager.clear()` → 丢弃转发中的调用 → 挂新端口 → 注册 `onClose`」。源码注释说明原因：**新端口意味着新的 agent-host，它对上一个宿主加载过什么一无所知**。

因此重连后：

- 已加载的插件全部回到 `idle`；
- 已禁用的插件由 agent-host 通过 `restore` 重新标记；
- 尚未回答的 host function 调用全部以「`The host function cannot be reached`」失败；
- 插件内尚未回答的调用全部以 `crashed` 失败。

**本节源码**
- [start.ts:169-201](file://src/plugin-host/start.ts#L169-L201)

#### 5.1.7 请求校验与错误归一化

`servePort` 对每条消息做防御式校验，校验失败统一抛 `PluginRequestError({ code: 'invalid' })`：

| 消息 | 校验点 |
|---|---|
| `activate` | `isPluginScript(plugin)` 且 `trigger` 是字符串 |
| `call` | `isPluginId(pluginId)`、`name` 是字符串、`args` 是数组 |
| `event` / `hook` | `isPluginId(pluginId)`、`name` 是字符串 |
| `deactivate` / `enable` | `isPluginId(pluginId)` |
| `function-result` | `callId` 必须是安全整数 |
| 其他请求 | 抛 `invalid: Unknown request` |
| `requestId` | 不是安全整数则静默丢弃 |

`PluginScript` 的校验规则为：`id` 满足插件 ID 正则（以字母或数字开头，长度 1–128，允许 `.`、`_`、`@`、`/`、`-`），`scriptPath` 为非空字符串，`activation` 为字符串数组。

错误归一化由 `asError` 完成：`PluginRequestError` 保留原始 `code`，其他异常一律 `code: 'failed'`。

**本节源码**
- [start.ts:33-131](file://src/plugin-host/start.ts#L33-L131)
- [plugin-host.ts:30-49](file://src/shared/plugin-host.ts#L30-L49)

---

### 5.2 沙箱模型：engine.ts 与 environment.ts

#### 5.2.1 引擎：一次编译，多次实例化

`engine.ts` 只有 24 行，但决定了隔离的粒度：

- 使用 `quickjs-emscripten-core` 的 `newVariant` 与来自 `@jitl/quickjs-wasmfile-release-sync` 的 WASM 变体；
- `loadEngine(wasm)` 先用 `WebAssembly.compile` 编译字节，再包装成 `Engine`；
- `Engine.instantiate()` 每次调用 `newQuickJSWASMModuleFromVariant(compiled)`，即**每个插件一份独立的 QuickJS 模块实例**，彼此不共享线性内存。

源码注释点明：模块每进程编译一次，实例每插件创建一次，所以每个插件有自己的线性内存。

由于 Node 的类型定义没有 `WebAssembly` 全局，`engine.ts` 里有一处显式的局部声明，这是实现细节而非能力暴露（脚本内 `typeof WebAssembly` 仍为 `undefined`）。

**本节源码**
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)

#### 5.2.2 `PluginEnvironment.create` 的创建步骤

```mermaid
flowchart TD
    A["instantiate() 取出 QuickJS 模块"] --> B["newRuntime()"]
    B --> C["setMemoryLimit(memoryBytes)"]
    C --> D["setMaxStackSize(stackBytes)"]
    D --> E["newContext()"]
    E --> F["setInterruptHandler(() => self.current?.overdue())"]
    F --> G["newObject() 承载 5 个原生函数"]
    G --> H["evalCode(BOOTSTRAP, 'kettu:bootstrap')"]
    H --> I["callFunction(boot, undefined, native) 得到 entry"]
    I --> J["释放 boot 与 native 句柄"]
    J --> K["构造 PluginEnvironment 并赋给 self.current"]
    K --> L["enter(callMs) 中 evalCode(source, 'plugin.js')"]
    L --> M{"加载抛错或超限?"}
    M -->|"否"| N["返回环境实例"]
    M -->|"是"| O["dispose() 并抛 failed 或 crashed"]
```

关键顺序说明：

1. 中断处理器在环境对象构造之前就装好，靠 `self.current` 间接引用，这样 `overdue()` 在脚本运行期间可用；
2. 5 个原生函数（`call`、`settle`、`timer`、`clearTimer`、`log`）被放进一个临时对象 `native`，只传给 bootstrap 闭包，**不保留在全局对象上**；
3. bootstrap 只返回一个入口函数，宿主之后所有进入脚本的动作都通过它；
4. 脚本加载在 `callMs` 期限内执行，若脚本顶层就死循环会被中断；
5. 加载失败时若环境已被释放（说明是超限崩溃）抛 `crashed`，否则抛 `failed`，消息形如「`The plugin's script failed to load: ...`」。

**图表源码**
- [environment.ts:262-318](file://src/plugin-host/environment.ts#L262-L318)
- [engine.ts:14-24](file://src/plugin-host/engine.ts#L14-L24)

**本节源码**
- [environment.ts:255-318](file://src/plugin-host/environment.ts#L255-L318)

#### 5.2.3 全局对象注入清单

bootstrap 在沙箱内构建了一套极小的 CommonJS 风格运行面：

| 注入项 | 行为 |
|---|---|
| `module` / `exports` | 提供 `module.exports` 对象并同步到全局；插件通过给 `exports` 挂函数来暴露能力 |
| `console` | `Object.freeze` 后的对象，仅 `log`、`info`、`warn`、`error`、`debug` 五个方法；`log` 与 `info` 都映射为 `info` 级别 |
| `kettu.call(name, ...args)` | 返回 Promise；内部 `JSON.stringify(args)` 后调用 `native.call(id, String(name), json)`；等待宿主 `settle` |
| `kettu.on(name, listener)` | 注册事件/钩子监听器，返回取消订阅函数；`listener` 不是函数时抛 `TypeError` |
| `setTimeout(callback, ms, ...args)` | 登记到宿主，返回数字 id；`clearTimeout(id)` 仅在计时器仍存在时通知宿主 |
| `clearTimeout(id)` | 取消计时器并从本地表删除 |

注意事项：

- `console` 与 `kettu` 都被 `Object.freeze`，插件不能给它们加属性或替换方法；
- 计时器不是沙箱内实现，而是**登记到宿主**（`native.timer`），到点后宿主重新进入脚本执行回调。因此清理由宿主统一完成，沙箱销毁时不会留下游离计时器；
- 没有注入 `setInterval`、`setImmediate`、`queueMicrotask` 等额外调度能力；
- `module.exports` 只有在是对象时才会被当作导出表：`call` 分支要求 `typeof exported === 'object'` 且 `Object.hasOwn(exported, name)`。若插件把 `module.exports` 赋成函数，调用会得到「`The plugin exports no function "..."`」；
- 脚本内 `Function('return this')() === globalThis` 成立，但 `globalThis.process`、`require`、`fetch`、`Buffer`、`WebAssembly` 一律为 `undefined`（测试对此有逐项断言）。

**本节源码**
- [environment.ts:68-234](file://src/plugin-host/environment.ts#L68-L234)
- [plugins.test.ts:83-137](file://src/plugin-host/plugins.test.ts#L83-L137)

#### 5.2.4 值如何跨界

所有跨界值都以 **JSON 文本** 形式通过 `native` 函数传递：

- 参数方向：`kettu.call` 里 `JSON.stringify(args)`，`undefined` 序列化结果被替换为 `"null"`；
- 返回值方向：宿主 `encode(value)` 序列化为文本后再 `dispatch('result', ...)`；
- 钩子返回值：脚本内 `json({ answers, errors })` 序列化后 `native.settle(id, 1, text)`；
- 宿主侧收到文本后用 `JSON.parse` 重建对象。

这条设计带来两个安全收益：

1. **原型污染不跨界**：插件返回 `{"__proto__": {...}}` 这类文本时，宿主侧 `JSON.parse` 只会产生自有属性，不会污染宿主 `Object.prototype`。`plugins.test.ts` 专门验证了这一点；
2. **体积可计量**：字符数即上限，超限在进入沙箱或回传沙箱时就能拒绝，无需解析完整对象。

**本节源码**
- [environment.ts:406-412](file://src/plugin-host/environment.ts#L406-L412)
- [environment.ts:495-530](file://src/plugin-host/environment.ts#L495-L530)
- [plugins.test.ts:114-128](file://src/plugin-host/plugins.test.ts#L114-L128)

#### 5.2.5 `environment.ts` 提供的宿主能力与被刻意隐藏的 Node 能力

`EnvironmentOptions` 只给沙箱四类宿主能力：

| 能力 | 用途 |
|---|---|
| `callHost(name, args)` | 把脚本的 `kettu.call` 交给 `PluginManager`；命中进程内白名单就本地回答，否则转发到 agent-host |
| `log(level, text)` | `console` 代理的落点，最终写到 `plugin:<id>` 日志通道 |
| `onCrash(reason)` | 发生 `deadline` 或 `memory` 崩溃时通知管理器 |
| `limits` | 覆盖默认限制（测试注入小额度用） |

被刻意不暴露的能力包括：

- 进程与环境：`process`、`require`、`module` 之外的模块解析、`Buffer`；
- 网络：`fetch`、`XMLHttpRequest`、WebSocket 构造器；
- 文件与系统：`fs`、`path`、`net`、`child_process`；
- 底层运行时：`WebAssembly`；
- 密码学：脚本只有 `Math.random`，需要强随机必须调用 `random.bytes` host function（`functions.ts` 注释明确说明这一动机）；
- 全局的宿主函数对象：测试断言全局属性名中不出现 `native` 或 `__` 前缀。

**本节源码**
- [environment.ts:50-58](file://src/plugin-host/environment.ts#L50-L58)
- [functions.ts:20-36](file://src/agent-host/plugin-runtime/functions.ts#L20-L36)
- [plugins.test.ts:95-112](file://src/plugin-host/plugins.test.ts#L95-L112)

#### 5.2.6 实例在启停、崩溃、重新加载时的创建与销毁

| 场景 | 行为 |
|---|---|
| 激活（首次） | `PluginManager.activate` → `load` → `readScript` → 检查 8 MiB 上限 → `PluginEnvironment.create` → 记录 `entry.environment` → 日志 `Loaded` → 广播 `status` |
| 激活（已加载） | `activate` 直接返回，不重复加载 |
| 并发激活 | `entry.loading ??= ...` 合并为一次加载；完成后清空 |
| 停用 | `deactivate` → `unload`：`generation++`、`environment.dispose()`、置空；条目保留崩溃历史 |
| 重新加载（热重载） | 本进程不监听脚本文件变化；要重新加载必须显式 `deactivate` 再 `activate`。`generation` 机制保证「加载途中被停用」的旧加载被丢弃并以 `not_active` 失败 |
| 崩溃 | `enter()` 发现中断或 OOM → `crash(reason)` → 幂等 `dispose()` → `onCrash` → 管理器置空环境并累加崩溃计数 |
| 端口更换 / 关闭 / 进程停止 | `manager.clear()` 对每个条目执行 `unload`，随后清空条目表 |

`dispose()` 是幂等的：先置 `disposed`，清理所有宿主定时器，把所有未回答的调用以 `crashed`（「The plugin has stopped」）拒绝，然后依次释放入口函数、上下文、运行时；释放过程中出现的异常只以 `debug` 级别记录，因为实例无论如何都会被丢弃。

**本节源码**
- [environment.ts:384-406](file://src/plugin-host/environment.ts#L384-L406)
- [plugins.ts:160-213](file://src/plugin-host/plugins.ts#L160-L213)
- [plugins.ts:128-132](file://src/plugin-host/plugins.ts#L128-L132)

---

### 5.3 生命周期与事件：PluginManager、事件总线与 Hooks

#### 5.3.1 状态机（与「安装」的边界）

先纠正一个常见误解：**`PluginManager` 不负责安装包解压、清单解析或市场下载**。它接收的是已经解析好的 `PluginScript`（`id`、`scriptPath`、`activation`）。安装相关的 `installed.ts` 位于 `plugin-runtime`，不属于本进程的状态机。

因此本进程只有三个状态：

| 状态 | 判定条件 | 含义 |
|---|---|---|
| `idle` | 未禁用且 `environment === null` | 已知但未加载 |
| `active` | 未禁用且 `environment !== null` | 脚本已加载，可接收 call/event/hook |
| `disabled` | `entry.disabled === true` | 一分钟内崩溃达到阈值，等待 `enable` |

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> active : "activate 且 trigger 已在清单声明"
    active --> active : "重复 activate（不重载）"
    idle --> disabled : "restore 标记此前已禁用"
    active --> disabled : "60 秒内第 3 次崩溃"
    active --> idle : "deactivate"
    disabled --> idle : "enable"
    idle --> idle : "deactivate（无环境可卸）"
    note right of disabled
        reason 为 deadline 或 memory
    end note
```

**图表源码**
- [plugins.ts:50-131](file://src/plugin-host/plugins.ts#L50-L131)
- [plugin-host.ts:90-99](file://src/shared/plugin-host.ts#L90-L99)

**本节源码**
- [plugins.ts:44-132](file://src/plugin-host/plugins.ts#L44-L132)

#### 5.3.2 每个操作的精确语义

| 操作 | 前置校验 | 行为 | 失败错误码 |
|---|---|---|---|
| `activate(plugin, trigger)` | `plugin.activation.includes(trigger)` | 已禁用 → 拒绝；已加载 → 空操作；否则合并加载 | `not_declared`、`disabled`、`failed`、`too_large`、`crashed`、`not_active` |
| `call(pluginId, name, args, deadline)` | 必须已激活且未禁用 | 进入沙箱调用导出函数 | `disabled`、`not_active`、`failed`、`timeout`、`too_large`、`crashed` |
| `event(pluginId, name, payload)` | 同上 | 同步派发给监听器，不等待回答 | `disabled`、`not_active`、`failed`、`crashed` |
| `hook(pluginId, name, payload, deadline)` | 同上 | 收集每个监听器的返回值与错误 | 同上 |
| `deactivate(pluginId)` | 条目存在 | 卸载并广播状态 | 无（不存在则静默） |
| `enable(pluginId)` | 条目存在且已禁用 | 清除 `disabled`、`crashes`、`reason`，广播状态 | 无 |
| `restore(disabled[])` | `id` 合法 | 先卸载再标记禁用，写入历史原因，广播一次 | 非法 id 跳过 |
| `clear()` | 无 | 卸载全部并清空条目 | 无 |
| `status()` | 无 | 汇总 `state` 与「最近 60 秒内崩溃次数」 | 无 |

`activate` 的加载路径还有一个细节：脚本读取失败 → `failed`；字节数超过 `PLUGIN_SCRIPT_LIMIT_BYTES`（8 MiB）→ `too_large`；创建环境出错 → 原样上抛，并以 `error` 级别记录原因。

**本节源码**
- [plugins.ts:50-131](file://src/plugin-host/plugins.ts#L50-L131)
- [plugins.ts:166-213](file://src/plugin-host/plugins.ts#L166-L213)

#### 5.3.3 事件总线：一个 `Set` 同时服务事件与钩子

脚本侧的 `kettu.on(name, listener)` 与宿主侧的 `event` / `hook` 共用一个按名字索引的监听器表：

- 注册：`listeners` 是 `Map<string, Set<listener>>`；
- 顺序：`Set` 保持插入顺序；
- 去重：同一个函数注册两次只保留一份；
- 取消：返回的函数会从对应 `Set` 删除；
- 快照：派发前复制成数组，避免监听器在派发过程中增删导致遍历异常。

「事件」与「钩子」的区别不在注册方式，而在**是否等待回答**：

| 维度 | 事件 `event` | 钩子 `hook` |
|---|---|---|
| 宿主是否等待 | 否，同步派发后立即返回 | 是，等待 `Promise.allSettled` |
| 监听器返回值 | 丢弃 | 按注册顺序放进 `answers` |
| 监听器抛错 | 仅 `console` 代理写 `error` 日志 | 收集到 `errors`，同时写日志 |
| 期限 | `PLUGIN_CALL_DEADLINE_MS`（2 秒） | 默认 `before-send`（500 毫秒），可指定 `call`（2 秒） |
| 回答等待 | 无 | `before-send` 500 毫秒 / `call` 30 秒 |

需要强调：**跨插件的执行顺序不在本进程**。`hook` 消息每次只带一个 `pluginId`，因此「启动钩子先给谁、工具调用前后按什么顺序串行」由 agent-host 侧的 `hooks.ts` 与调用方决定；插件宿主只保证单个插件内部的插入顺序。

**本节源码**
- [environment.ts:97-119](file://src/plugin-host/environment.ts#L97-L119)
- [environment.ts:329-344](file://src/plugin-host/environment.ts#L329-L344)
- [plugin-host.ts:51-60](file://src/shared/plugin-host.ts#L51-L60)

#### 5.3.4 钩子的执行模型与失败传播

单个钩子的完整流程：

1. 宿主 `dispatch(['hook', id, name, payloadText], beforeSendMs 或 callMs)` 进入脚本；
2. bootstrap 取出该名字的监听器列表，逐个调用并用 `Promise.resolve(...)` 包装；
3. 同步抛错立即记录；内存耗尽（`InternalError: out of memory`）则直接重新抛出，使整次进入判定为崩溃；
4. `Promise.allSettled` 汇总：成功项按顺序压入 `answers`（`undefined` 变成 `null`），失败项压入 `errors` 并写日志；
5. 结果序列化为 `{ answers, errors }`，`native.settle(id, 1, text)` 回传；
6. 若序列化失败（例如返回值里有循环引用），`fail(id, error)` 回传失败。

失败传播策略可以概括为：

| 失败类型 | 传播范围 |
|---|---|
| 监听器同步抛错 / Promise 拒绝 | 只影响该监听器；其他监听器继续；错误进入 `errors`（**最多保留 5 条，每条截断到 500 字符**）并写 `error` 日志 |
| 监听器返回值无法 JSON 序列化 | 整次钩子以 `failed` 结束 |
| 钩子回答超过体积上限 | 以 `too_large` 结束 |
| 同步死循环 / 超时 | 整次进入被中断 → 环境销毁 → `onCrash('deadline')` |
| 内存耗尽 | 环境销毁 → `onCrash('memory')` |
| 等待回答超时 | 调用侧 `timeout`；沙箱不销毁 |

`event` 的失败策略更宽松：单个监听器抛错只写日志，`event` 本身仍返回成功；只有 OOM 会升级为崩溃。这符合「事件是通知，钩子是协作」的定位。

**本节源码**
- [environment.ts:160-215](file://src/plugin-host/environment.ts#L160-L215)
- [environment.ts:329-344](file://src/plugin-host/environment.ts#L329-L344)
- [environment.ts:514-546](file://src/plugin-host/environment.ts#L514-L546)

#### 5.3.5 内建可投递事件

`functions.ts` 定义了会投递给已加载插件的事件名：`app.locale`、`app.colorMode`、`settings.changed`。它们的语义是「对应调用的值发生变化时投递」，即语言切换、明暗模式切换与设置变更。

**本节源码**
- [functions.ts:24-25](file://src/agent-host/plugin-runtime/functions.ts#L24-L25)

---

### 5.4 Host Functions 白名单与权限模型

#### 5.4.1 两层白名单

插件脚本能调用的名字由两层组成：

```mermaid
flowchart TD
    S["脚本 kettu.call(name, ...args)"] --> H["PluginEnvironment.hostCall"]
    H --> V{"pending < 256 且 args ≤ 1 MiB 且为数组?"}
    V -->|"否"| E1["同步抛错，Promise 拒绝"]
    V -->|"是"| L{"Object.hasOwn(HOST_FUNCTIONS, name)?"}
    L -->|"是"| LOCAL["插件宿主本地回答<br/>log / echo"]
    L -->|"否"| F["转发 function-call 到 agent-host"]
    F --> Q{"agent-host 有同名调用?"}
    Q -->|"否"| E2["拒绝：No host function"]
    Q -->|"是"| P{"missingPermission 为空?"}
    P -->|"否"| E3["拒绝：permission_denied + 权限名"]
    P -->|"是"| R["执行 run(context, args)"]
    R --> A["回答 function-result"]
    LOCAL --> A
    A --> SET["settle 回沙箱"]
    SET --> S
```

**图表源码**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [environment.ts:495-530](file://src/plugin-host/environment.ts#L495-L530)
- [functions.ts:69-149](file://src/agent-host/plugin-runtime/functions.ts#L69-L149)
- [call.ts:22-42](file://src/agent-host/plugin-runtime/call.ts#L22-L42)

**本节源码**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [start.ts:152-168](file://src/plugin-host/start.ts#L152-L168)

#### 5.4.2 插件宿主内白名单：`log` 与 `echo`

`HOST_FUNCTIONS` 是一个冻结对象，注释说明它就是「全集」：**不在这里的名字一律走转发**。

| 调用 | 参数处理 | 返回值 | 备注 |
|---|---|---|---|
| `log(text)` | 非字符串时 `JSON.stringify`，仍失败则 `'undefined'`；以 `info` 级别写出 | `null` | 受 8 KiB 单行截断 |
| `echo(value)` | 原样返回 | `value ?? null` | 仅用于测试与自检 |

`PluginManager` 在构造环境时决定路由：`Object.hasOwn(functions, name)` 为真走本地，否则调用 `options.forward`。

**本节源码**
- [host-functions.ts:10-22](file://src/plugin-host/host-functions.ts#L10-L22)
- [plugins.ts:166-200](file://src/plugin-host/plugins.ts#L166-L200)

#### 5.4.3 转发等待与超时

`forward` 的每次调用都会：

1. 生成自增 `callId`；
2. 用 `pluginCallWaitMs(name, args)` 计算等待上限并起定时器；
3. 记入 `forwarded` 表并发送 `function-call`；
4. 收到 `function-result` 时清定时器并结算；
5. 超时则删除记录并拒绝，消息为 `"<name>" did not answer`。

`pluginCallWaitMs` 的规则：

| 场景 | 等待上限 |
|---|---|
| 普通调用 | `PLUGIN_ANSWER_TIMEOUT_MS` = 30 000 ms |
| `network.download` 未给 `timeoutMs` | 以 `PLUGIN_DOWNLOAD_TIMEOUT_MS` = 60 000 ms 为基准，再加 5 000 余量 |
| `network.fetch` / `network.download` 给了合法 `timeoutMs` | `min(65 000, max(30 000, timeoutMs + 5 000))` |
| 其他任意名字 | 30 000 ms（`storage.get` 即便传了 `timeoutMs` 也不会延长，测试对此有断言） |

端口断开或更换时，`dropForwarded()` 会清掉全部定时器并以「`The host function cannot be reached`」拒绝。

**本节源码**
- [plugin-host.ts:166-189](file://src/shared/plugin-host.ts#L166-L189)
- [start.ts:141-201](file://src/plugin-host/start.ts#L141-L201)
- [files.test.ts:277](file://src/agent-host/plugin-runtime/files.test.ts#L277)

#### 5.4.4 权限判定

`PluginApiCall` 的契约是 `{ permission, run(context, args) }`，`context` 含 `pluginId` 与「已安装版本声明、用户已同意的权限列表」。

`missingPermission` 的规则：

| `permission` 值 | 判定 |
|---|---|
| `null` | 不需要权限，直接通过 |
| `'network'` | 必须拥有 `network.custom` 或任意 `network:<domain>`；否则返回缺失名 `'network:<domain>'` |
| 其他字符串 | 必须精确出现在授权列表中，否则返回该字符串 |

`grantedDomains` 负责把 `network:<domain>` 形式的权限抽取成域名列表，供网络实现做域名策略。

未声明权限时的拒绝链路：

1. agent-host 查到调用但 `missingPermission` 非空；
2. 返回 `{ code: 'permission_denied', message: <缺失的权限名> }`；
3. 插件宿主把它转成脚本侧 `Error(message)`；
4. 脚本只能看到字符串消息，**看不到 `code`**；`code` 只对 agent-host 可见。

**本节源码**
- [call.ts:1-43](file://src/agent-host/plugin-runtime/call.ts#L1-L43)
- [environment.ts:495-530](file://src/plugin-host/environment.ts#L495-L530)

#### 5.4.5 已核实的调用目录

下表来自 `createPluginApi` 的返回对象与 `own-api.ts` 的 storage 段。「权限」列是源码中声明的值；「不可用」表示依赖未注入时该调用会抛「`<name> is unavailable in this host`」。

| 调用 | 权限 | 参数要点 | 返回 | 失败情形 |
|---|---|---|---|---|
| `api.version` | 无 | 无 | 最新的 `PLUGIN_API_VERSIONS` 元素 | 无 |
| `app.locale` | 无 | 无 | 当前语言 | 无 |
| `app.colorMode` | 无 | 无 | `light` / `dark` / `null`（无窗口环境） | 无 |
| `random.bytes` | 无 | 长度必须是 1–256 的整数 | 小写十六进制字符串（长度 2×n） | 长度非法 |
| `network.fetch` | `network` | `url`、可选 `init`（含 `timeoutMs`） | 响应 | 缺少域名权限、超时、回答过大 |
| `network.download` | `network` | `url`、可选 `init`（含 `timeoutMs`，默认 60 秒） | 下载结果，由 files 认领 | 未注入 `files` 时不可用；权限或超时 |
| `network.ws.open` / `send` / `close` | `network` | 由 `ws.ts` 定义 | 由 `ws.ts` 定义 | 未注入 `ws` 时不可用 |
| `requests.answer` | 由 `relayCall` 声明 | 由通道实现定义 | 把回答交给 `channels.answer` | 通道失败 |
| `storage.get` | 见 5.4.6 | `key` | 值或 `null` | key 非字符串或超长 |
| `storage.set` | 见 5.4.6 | `key`、`value` | `null` | key 非法、键数超限、总字节超限 |
| `storage.delete` | 见 5.4.6 | `key` | `null` | key 非法 |
| `storage.keys` | 见 5.4.6 | 无 | 排序后的键数组 | 存储文件损坏时按空处理 |
| `bots.list` / `inbound` / `channelStatus` / `credentials` | `bots.bridge` | `options` / `message` | 由 `bots` 实现定义 | 未注入 `bots` 时不可用 |
| `connector.session` | `kettu.connector` | 无 | `{ signedIn, connectorUrl, hostId, accessToken }` | 未注入 `connector` 时不可用 |
| `sessions.*` | 由 `sessions-api.ts` 声明 | 由该文件定义 | 由该文件定义 | 由该文件定义 |

补充说明：

- `network.fetch` 与 `network.download` 支持自定义传输与自定义域名：`customOrigins(pluginId)` 给出额外允许的源，`customTransport` / `customBinaryTransport` 可替换默认实现；
- `network.download` 的产物归属由 `deps.files` 管理，`bots.inbound` 在投递前会调用 `deps.files?.claimFiles(pluginId, message)`，确保文件句柄只被对应插件认领；
- `api.version` 的契约是「同一主版本内只增不改不删」，因此插件可以按返回的版本号做能力探测。

**本节源码**
- [functions.ts:38-149](file://src/agent-host/plugin-runtime/functions.ts#L38-L149)
- [own-api.ts:44-59](file://src/agent-host/plugin-runtime/own-api.ts#L44-L59)

#### 5.4.6 storage 的命名空间、配额与持久化

`storage.*` 由 `own-api.ts` 声明并调用 `PluginStorage`，其行为等价于「每个插件一个命名空间」：

| 维度 | 实现 |
|---|---|
| 命名空间 | 以 `pluginId` 隔离；文件位于该插件自己的目录下，文件名为 `storage.json` |
| 键 | 必须是字符串，长度 1 到 `PLUGIN_STORAGE_LIMITS.keyChars`；调用侧统一用 `key(args, 'The storage key')` 校验，非字符串或空串直接报错 |
| 键数量 | 写入后键数不得超过 `PLUGIN_STORAGE_LIMITS.keys` |
| 总大小 | 写入后 `JSON.stringify` 的字节数不得超过 `PLUGIN_STORAGE_LIMITS.bytes` |
| 读取 | 文件不存在返回空；不是 JSON 或不是对象时记录 `warn` 并按空处理 |
| 写入 | 整文件替换：先写 `storage.json.tmp`，再 `renameWithRetry` 原子改名；失败时删除临时文件并通知写入失败 |
| 并发 | 按插件串行化：每个插件的写操作排在同一个 Promise 队列后执行，避免互相覆盖 |
| 删除 | 过滤掉目标键后整体重写 |
| 卸载 | `forget(pluginId)` 释放内存中的缓存与队列 |
| 插件被移除后写入 | 目录已不存在，写入会失败而不会重建目录；源码注释明确这是有意行为 |

权限方面，`client.test.ts` 的期望表把 `storage.get`、`storage.set`、`storage.delete`、`storage.keys` 记为 `null`（不需要额外权限），因为这些数据属于插件自身且位于插件目录内。

**本节源码**
- [storage.ts:17-120](file://src/agent-host/plugin-runtime/storage.ts#L17-L120)
- [own-api.ts:44-59](file://src/agent-host/plugin-runtime/own-api.ts#L44-L59)
- [client.test.ts:509-512](file://src/agent-host/plugin-runtime/client.test.ts#L509-L512)

#### 5.4.7 settings / tools / UI 通知 / session / ref 的核实结果

需求中提到的若干能力，在本次核实的源码范围内情况如下：

| 能力类别 | 核实结果 |
|---|---|
| settings | **未核实到独立的 `settings.*` 调用签名**；可核实的是事件 `settings.changed`（见 `PLUGIN_EVENTS`）。`own-api.ts` 本次读取到的片段（第 44–59 行）只覆盖 `storage.*`，因此本文不臆造 settings 的读写参数与 schema |
| tools 调用 | `plugin-runtime/tools.ts` 存在，但本次未读取其调用名与参数；它们若出现在 `createPluginApi` 的结果中，会沿用同一 `permission + run` 契约与同一权限拒绝链路 |
| UI 通知 | 本次未核实到独立的通知调用；视图相关实现位于 `views.ts` / `view-data.ts`，本文不展开其签名 |
| files / 下载 | 已核实：`network.download` 依赖 `files`；`bots.inbound` 通过 `claimFiles` 认领文件 |
| session | 已核实：`sessionCalls(deps.sessions)` 被合并进目录；具体调用名与参数由 `sessions-api.ts` 定义 |
| ref 数据 | `refs.ts` / `ref-data.ts` 存在于同目录，本次未读取其调用签名 |

对扩展者的实用结论：**任何未在 agent-host 目录中注册的名字都会得到「No host function」错误**。因此判断某个能力是否存在，最可靠的方法是查看 `createPluginApi` 的返回对象，而不是参考文档或旧版插件示例。

**本节源码**
- [functions.ts:92-149](file://src/agent-host/plugin-runtime/functions.ts#L92-L149)
- [plugins.test.ts:160-170](file://src/plugin-host/plugins.test.ts#L160-L170)

---

### 5.5 资源限制与隔离

#### 5.5.1 限制清单

| 限制 | 常量 | 值 | 生效位置 |
|---|---|---|---|
| 单次进入脚本（call / event / timer / 结果回传） | `PLUGIN_CALL_DEADLINE_MS` | 2 000 ms | 中断处理器 + `enter()` |
| 不允许久等的路径（消息即将发送、权限请求即将展示） | `PLUGIN_BEFORE_SEND_DEADLINE_MS` | 500 ms | `request(quick)` |
| 等待插件给出答案的总时长 | `PLUGIN_ANSWER_TIMEOUT_MS` | 30 000 ms | `request` 的宿主定时器 |
| 下载默认等待 | `PLUGIN_DOWNLOAD_TIMEOUT_MS` | 60 000 ms | `pluginCallWaitMs` |
| 网络等待上限 | 内部常量 | 65 000 ms | `pluginCallWaitMs` |
| 单插件内存 | `PLUGIN_MEMORY_LIMIT_BYTES` | 64 MiB | `runtime.setMemoryLimit` |
| 单插件栈 | `PLUGIN_STACK_LIMIT_BYTES` | 256 KiB | `runtime.setMaxStackSize` |
| 单值跨界体积 | `PLUGIN_MESSAGE_LIMIT_CHARS` | 1 048 576 字符 | `encode` / `hostCall` / `settle` |
| `sync.*` 钩子载荷 | `PLUGIN_SYNC_MESSAGE_LIMIT_CHARS` | 3 145 728 字符 | `request` 对 `hook` 且名字以 `sync.` 开头时放宽 |
| 脚本文件 | `PLUGIN_SCRIPT_LIMIT_BYTES` | 8 MiB | `load()` |
| 计时器与未回答 host 调用 | `PLUGIN_PENDING_LIMIT` | 各 256 | `startTimer` / `hostCall` |
| 单行日志 | `PLUGIN_LOG_LINE_CHARS` | 8 192 字符 | `guestLog`、错误文本 |
| 崩溃熔断 | `PLUGIN_CRASH_LIMIT` / `PLUGIN_CRASH_WINDOW_MS` | 3 次 / 60 000 ms | `crashed()` |

`sync.*` 放宽的原因写在源码注释里：同步后端钩子需要承载最大 2 MiB 密文的 Base64 表示及其元数据。

**本节源码**
- [plugin-host.ts:5-29](file://src/shared/plugin-host.ts#L5-L29)
- [environment.ts:40-48](file://src/plugin-host/environment.ts#L40-L48)
- [environment.ts:346-382](file://src/plugin-host/environment.ts#L346-L382)

#### 5.5.2