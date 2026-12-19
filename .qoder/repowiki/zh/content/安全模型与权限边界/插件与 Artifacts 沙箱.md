# 插件与 Artifacts 沙箱

<cite>
**本文档引用的文件**
- [index.ts](file://src/plugin-host/index.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [own-api.ts](file://src/agent-host/plugin-runtime/own-api.ts)
- [sessions-api.ts](file://src/agent-host/plugin-runtime/sessions-api.ts)
- [ws.ts](file://src/agent-host/plugin-runtime/ws.ts)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [files.ts](file://src/agent-host/plugin-runtime/files.ts)
- [manifest.ts](file://src/agent-host/plugins/manifest.ts)
- [plugins.ts](file://src/shared/plugins.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [index.ts](file://src/main/artifacts/index.ts)
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [manifest.ts](file://src/main/native-plugins/manifest.ts)
- [host.ts](file://src/main/native-plugins/host.ts)
- [ipc.ts](file://src/main/native-plugins/ipc.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
</cite>

## 目录

1. [引言](#引言)
2. [设计总览：两套沙箱与同一条“能力白名单”原则](#设计总览两套沙箱与同一条能力白名单原则)
3. [插件沙箱：进程、引擎与运行环境](#插件沙箱进程引擎与运行环境)
4. [Host Functions 白名单](#host-functions-白名单)
5. [资源限制与生命周期](#资源限制与生命周期)
6. [插件 Manifest 与权限同意](#插件-manifest-与权限同意)
7. [Artifacts 页面安全](#artifacts-页面安全)
8. [页面运行时能力](#页面运行时能力)
9. [原生插件](#原生插件)
10. [常见问题排查](#常见问题排查)
11. [沙箱加固检查表](#沙箱加固检查表)
12. [结语](#结语)

## 引言

Kettu 中存在两套彼此独立、但设计思想高度一致的运行时隔离机制：

- **插件沙箱**：第三方插件以单个 bundled JavaScript 文件的形式运行在一个独立的 Electron Utility Process 中，每个插件拥有一个独立的 QuickJS（编译为 WebAssembly）实例。脚本只能通过全局 `kettu.call` 与 `kettu.on` 与宿主交互，所有能力都必须显式登记在“能力白名单”中。
- **Artifacts 沙箱**：由模型或插件生成的 HTML/页面在 `artifact://` 自定义协议下加载，来源、导航、外链、下载、权限请求与页面能力（`kettu.use`）逐项受控，默认拒绝未声明的能力。

两者共享同一条安全原则：**默认拒绝、显式声明、跨越边界的每一次调用都要经过校验、限额与超时**。插件侧体现为“Host Functions 白名单 + 权限字段”，Artifacts 侧体现为“来源策略 + 能力登记表 + Consent”。

需要说明的是：插件、Artifacts 页面、研究类输出均保存在本地（工作区根目录或用户数据目录），不存在远端服务；涉及研究、行情等输出不构成投资建议。

## 设计总览：两套沙箱与同一条“能力白名单”原则

从进程与模块层次看，插件沙箱由四层构成：主进程负责拉起与监管 Utility Process；Utility Process 内部由 `PluginManager` 管理插件生命周期、`PluginEnvironment` 承载单个 QuickJS 实例；脚本侧只见到极小的全局对象；真正的业务能力由 Agent Host 以白名单函数表回答。Artifacts 沙箱则由主进程的协议注册、来源与策略、WebContents 级拦截器，以及页面侧的能力登记与调度层构成。

```mermaid
graph TB
    subgraph "Electron 主进程"
        MainEntry["主进程入口<br/>main/index.ts"]
        Supervisor["插件宿主监管<br/>main/plugin-host.ts"]
        ArtifactReg["artifact 协议注册<br/>artifacts/protocol.ts"]
        ArtifactPolicy["来源与策略<br/>artifacts/origins.ts<br/>artifacts/policy.ts"]
        ArtifactGuards["WebContents 拦截<br/>artifacts/guards.ts"]
        NativeHost["原生插件宿主<br/>native-plugins/host.ts"]
    end

    subgraph "Plugin Host（独立 Utility Process）"
        HostBootstrap["进程入口与通道适配<br/>plugin-host/index.ts"]
        HostStart["请求服务与端口管理<br/>plugin-host/start.ts"]
        Manager["插件管理<br/>plugin-host/plugins.ts"]
        Env["单个插件运行环境<br/>plugin-host/environment.ts"]
        Engine["QuickJS 引擎<br/>plugin-host/engine.ts"]
        LocalFns["进程内函数<br/>plugin-host/host-functions.ts"]
    end

    subgraph "Agent Host"
        ApiTable["能力白名单表<br/>plugin-runtime/functions.ts"]
        RuntimeMods["network / storage / tools<br/>views / sessions / ws / channels"]
    end

    subgraph "Artifacts 页面"
        ArtifactDoc["artifact:// 页面"]
        CapTable["能力登记表<br/>shared/artifact-runtime/capabilities.ts"]
        Dispatcher["能力调度层<br/>shared/artifact-runtime/runtime.ts"]
    end

    MainEntry --> Supervisor
    Supervisor --> HostBootstrap
    HostBootstrap --> HostStart
    HostStart --> Manager
    Manager --> Env
    Env --> Engine
    Env --> LocalFns
    Manager -->|"未知函数转发"| ApiTable
    ApiTable --> RuntimeMods
    ArtifactReg --> ArtifactDoc
    ArtifactPolicy --> ArtifactReg
    ArtifactGuards --> ArtifactDoc
    ArtifactDoc --> CapTable
    CapTable --> Dispatcher
    NativeHost --> MainEntry
```

**图示来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:1-255](file://src/plugin-host/start.ts#L1-L255)
- [plugins.ts:1-240](file://src/plugin-host/plugins.ts#L1-L240)
- [environment.ts:1-562](file://src/plugin-host/environment.ts#L1-L562)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [functions.ts:1-149](file://src/agent-host/plugin-runtime/functions.ts#L1-L149)

**本节来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [plugin-host.ts:1-189](file://src/shared/plugin-host.ts#L1-L189)
- [functions.ts:1-149](file://src/agent-host/plugin-runtime/functions.ts#L1-L149)

## 插件沙箱：进程、引擎与运行环境

### Utility Process 定位

Plugin Host 是一个独立进程，职责被严格收窄为“运行插件脚本，并只通过一个端口被 Agent Host 访问”。这一点在共享契约文件开头即有明确表述：它是运行插件脚本的进程，每个脚本在自己的引擎里，只有一个端口供 Agent Host 访问，其他任何组件都不连接它。

`src/plugin-host/index.ts` 是该进程的入口，也是整个 `plugin-host` 目录中**唯一使用 Electron API 的文件**：它把 Electron 的 `parentPort` 与从主进程传来的 `MessagePort` 适配成内部使用的 `ControlChannel` / `PortChannel`。这意味着进程内部的引擎、管理器、运行环境全部与 Electron 解耦，便于测试与替换。

**本节来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [plugin-host.ts:1-5](file://src/shared/plugin-host.ts#L1-L5)

### 每个插件一个 QuickJS 实例

`engine.ts` 负责脚本引擎：QuickJS 以 WebAssembly 形式提供，**每个进程只编译一次**，但**每个插件实例化一次**，因此每个插件拥有自己独立的线性内存。

```mermaid
classDiagram
    class Engine {
        +instantiate() QuickJSWASMModule
    }
    class PluginManager {
        -Map entries
        +activate(plugin, trigger) void
        +call(pluginId, name, args, deadline) unknown
        +event(pluginId, name, payload) void
        +hook(pluginId, name, payload, deadline) PluginHookReply
        +deactivate(pluginId) void
        +enable(pluginId) void
        +restore(disabled) void
        +status() PluginStatus[]
        +clear() void
    }
    class PluginEnvironment {
        -EnvironmentLimits limits
        -Map calls
        -Map timers
        +create(options, source) PluginEnvironment
        +call(name, args, deadline) unknown
        +hook(name, payload, deadline) PluginHookReply
        +event(name, payload) void
        +dispose() void
        -hostCall(id, name, json) void
        -settle(id, ok, text) void
        -enter(limitMs, run) string
        -crash(reason) void
    }
    PluginManager --> PluginEnvironment : "每个插件一个"
    PluginEnvironment --> Engine : "instantiate()"
```

**图示来源**
- [engine.ts:13-24](file://src/plugin-host/engine.ts#L13-L24)
- [plugins.ts:50-240](file://src/plugin-host/plugins.ts#L50-L240)
- [environment.ts:246-562](file://src/plugin-host/environment.ts#L246-L562)

**本节来源**
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)

### 运行环境裁剪

`environment.ts` 的文件头注释直接给出了运行环境的设计边界：脚本**看不到任何宿主对象**，它只得到 `kettu`、`console`、`setTimeout`、`clearTimeout`、`module` 与 `exports`；这些全局对象由一段在引擎内部执行的 bootstrap 构建，而 bootstrap 只依赖五个只收发数字与字符串的宿主函数。

由此可以逐项确认运行环境的裁剪结果：

| 裁剪项 | 表现 | 依据 |
| --- | --- | --- |
| 无 `require` | 运行环境不注入 CommonJS 的 `require`，脚本不能加载 Node 模块 | bootstrap 只定义 `module`/`exports` 对象，不提供加载函数 |
| 无 Node 内置模块 | 无 `fs`、`path`、`net`、`child_process` 等；需要这些能力只能走白名单函数 | 脚本侧全局对象清单中不含任何 Node API |
| 无 `process` | 不能读取环境变量、不能退出进程、不能访问 `process.parentPort` | 同上 |
| 受限 `console` | `console` 被冻结，`log`/`info`/`warn`/`error`/`debug` 全部转为宿主日志，单行按长度截断 | 见“资源限制”一节的日志长度常量 |
| 受控定时器 | `setTimeout`/`clearTimeout` 由宿主维护计时表，未声明的回调不被注入 | bootstrap 中的定时器桥接 |
| 冻结的 `kettu` | `kettu` 被 `Object.freeze`，只有 `call` 与 `on` 两个方法 | bootstrap 中的 `globalThis.kettu` 定义 |
| 无网络安全直连 | 脚本没有 `fetch`/`XMLHttpRequest`，网络能力必须显式走 `network.*` | 全局对象清单中无网络 API |

脚本与宿主之间**每一个值都以 JSON 文本跨越边界**，且长度受上限约束；**每一次进入脚本都带截止时间**。这两点是后续所有限额机制的根基。

**本节来源**
- [environment.ts:1-245](file://src/plugin-host/environment.ts#L1-L245)

### 脚本的入口与全局对象

脚本的加载方式是：先执行 bootstrap，得到一个唯一的入口函数（entry），随后在同一个截止时间内 `evalCode` 脚本源码。脚本把需要被宿主调用的函数挂在 `module.exports` 上；宿主按名字进入脚本时，若导出对象上没有该名字的成员或它不是函数，会返回“插件没有导出该函数”的错误，而不是抛出宿主侧异常。

事件与钩子的分发也在这段 bootstrap 内完成：

- `kettu.on(name, listener)` 注册监听器，返回取消注册函数；监听器必须是函数，否则抛 `TypeError`。
- 事件同名监听器按注册顺序遍历，单个监听器抛错会被记录日志但不影响其他监听器；返回 Promise 的监听器，其拒绝也会被捕获。
- 钩子（hook）会收集所有监听器的返回值/决议值，并按注册顺序返回；抛错或拒绝的监听器被排除在答案之外，其消息被收集为 `errors`，最多保留 5 条、每条截断到 500 字符。
- 内存耗尽错误（`InternalError: out of memory`）不会被当作普通监听器异常吞掉，而是继续向上抛出，触发崩溃处理。

**本节来源**
- [environment.ts:56-245](file://src/plugin-host/environment.ts#L56-L245)
- [environment.ts:246-340](file://src/plugin-host/environment.ts#L246-L340)

## Host Functions 白名单

### 两级白名单

插件的宿主函数调用先经过 **Plugin Host 内的进程内函数表**，未命中的名字才会被转发给 **Agent Host 的能力表**。`host-functions.ts` 的注释明确说明：这个对象就是完整清单，任何不是它自有键的名字都会转到 Agent Host，由 Agent Host 用自己的一份清单回答。

因此实际存在两级默认拒绝：

1. 进程内表未命中 → 转发；
2. Agent Host 表未命中 → 返回 `unknown_function`；
3. 命中但插件缺少该函数声明的权限 → 返回 `permission_denied`；
4. 端口不存在或已断开 → 返回 `unavailable`（宿主函数不可达）。

```mermaid
flowchart TD
    Start(["脚本调用 kettu.call(name, ...)"]) --> Local{"名字在进程内函数表中"}
    Local -->|"是"| RunLocal["在 Plugin Host 内执行"]
    Local -->|"否"| Port{"Agent Host 端口可用"}
    Port -->|"否"| Unavailable["失败：unavailable"]
    Port -->|"是"| Forward["发送 function-call 给 Agent Host"]
    Forward --> Known{"名字在 Agent Host 能力表中"}
    Known -->|"否"| Unknown["失败：unknown_function"]
    Known -->|"是"| Perm{"插件已获得该权限"}
    Perm -->|"否"| Denied["失败：permission_denied"]
    Perm -->|"是"| Execute["执行能力并返回结果"]
    RunLocal --> Serialize["结果序列化为 JSON 并校验长度"]
    Execute --> Serialize
    Serialize --> Back["以 result 消息回送入脚本"]
    Back --> Resolve(["Promise 决议"])
    Unavailable --> Reject(["Promise 拒绝"])
    Unknown --> Reject
    Denied --> Reject
```

**图示来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:180-222](file://src/plugin-host/plugins.ts#L180-L222)
- [start.ts:148-200](file://src/plugin-host/start.ts#L148-L200)
- [functions.ts:87-149](file://src/agent-host/plugin-runtime/functions.ts#L87-L149)

**本节来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [start.ts:148-200](file://src/plugin-host/start.ts#L148-L200)

### 进程内函数

Plugin Host 自带的函数极少，且全部不触达外部资源：

| 函数 | 参数处理 | 返回值 | 权限 |
| --- | --- | --- | --- |
| `log` | 第一个参数为字符串则直接使用，否则 `JSON.stringify`，仍失败则记为 `undefined` | `null` | 无 |
| `echo` | 透传第一个参数 | 原值，缺省为 `null` | 无 |

这种“几乎空表”的设计是有意为之：**Plugin Host 进程本身不持有任何业务权限**，所有需要用户数据、网络或系统资源的能力都必须回到 Agent Host 的能力表中接受权限校验。

**本节来源**
- [host-functions.ts:13-22](file://src/plugin-host/host-functions.ts#L13-L22)

### Agent Host 能力表

Agent Host 的能力表由 `createPluginApi` 组装并冻结。表中每一项都是“权限 + 执行体”的组合，权限为 `null` 表示公开能力，其余字符串即所需权限。表在构建时冻结，运行期不可增删。

| 能力 | 权限 | 行为与约束 |
| --- | --- | --- |
| `api.version` | 无 | 返回当前支持的最新 API 版本 |
| `app.locale` | 无 | 返回界面语言 |
| `app.colorMode` | 无 | 返回明暗模式；无窗口环境（如后台宿主）为 `null` |
| `random.bytes` | 无 | 返回十六进制随机字节；长度必须是 1–256 的整数，否则抛错 |
| `network.fetch` | `network` | HTTPS 请求；支持自定义来源与自定义传输实现 |
| `network.download` | `network` | 下载并落为可领取文件；默认超时 60 秒；不可用时整体替换为报错实现 |
| `network.ws.open` / `send` / `close` | `network` | WebSocket 打开、发送、关闭；无 WebSocket 依赖时替换为“不可用”实现 |
| `requests.answer` | 由 `channels.ts` 的转发实现声明 | 回答被转发的请求 |
| `bots.list` / `bots.inbound` / `bots.channelStatus` / `bots.credentials` | `bots.bridge` | 机器人通道的列表、入站消息、通道状态、连接凭据 |
| `connector.session` | `kettu.connector` | 取得连接器会话信息（登录态、连接地址、宿主标识、访问令牌） |
| 插件自身能力（设置、存储、工具、视图等） | 各自声明 | 由 `own-api.ts` 的 `ownCalls` 合入同一张表 |
| 会话相关能力 | 各自声明 | 由 `sessions-api.ts` 的 `sessionCalls` 合入同一张表 |

能力表的组装方式说明了“可插拔依赖”的约定：网络、WebSocket、文件、机器人桥、连接器等依赖都是可选的。当某个依赖没有注入时，对应函数仍然存在于表中，但执行体会抛出“在此宿主中不可用”，因此调用方得到的是明确的失败，而不是 `undefined` 之类的静默异常。

除函数调用外，宿主还会向已加载插件推送三类事件：`app.locale`、`app.colorMode`、`settings.changed`；插件通过 `kettu.on` 订阅。

**本节来源**
- [functions.ts:1-149](file://src/agent-host/plugin-runtime/functions.ts#L1-L149)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [network.ts](file://src/agent-host/plugin-runtime/network.ts)
- [own-api.ts](file://src/agent-host/plugin-runtime/own-api.ts)
- [sessions-api.ts](file://src/agent-host/plugin-runtime/sessions-api.ts)
- [ws.ts](file://src/agent-host/plugin-runtime/ws.ts)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [files.ts](file://src/agent-host/plugin-runtime/files.ts)

### 参数校验与序列化约束

参数与返回值在两个方向上都受同一套约束，这套约束在 `PluginEnvironment` 的宿主函数实现中集中体现：

1. **必须是参数列表**：脚本传入的 JSON 必须解析为数组，否则抛出“参数必须是列表”。
2. **入参长度上限**：参数字符串超过消息上限直接拒绝，避免大对象拖垮进程。
3. **并发上限**：同时等待回答的宿主调用数达到上限时，新的调用直接抛 “Too many calls wait for an answer”。
4. **返回值必须可 JSON 序列化**：`undefined` 归一化为 `null`；超过上限的结果拒绝；回送文本不是合法 JSON 时，脚本侧 Promise 以 `failed` 拒绝。
5. **同步钩子的更大上限**：名字以 `sync.` 开头的钩子允许更大的载荷上限（3 MiB），用于承载约 2 MiB 密文经 Base64 编码后的内容，其余调用保持 1 MiB。
6. **超长日志截断**：脚本日志单行超过 8 KiB 时截断并追加省略号。

这些规则共同保证：**没有任何值可以在不做长度检查的情况下跨越沙箱边界**。

**本节来源**
- [environment.ts:342-400](file://src/plugin-host/environment.ts#L342-L400)
- [environment.ts:470-562](file://src/plugin-host/environment.ts#L470-L562)
- [plugin-host.ts:6-32](file://src/shared/plugin-host.ts#L6-L32)

### 拒绝路径

所有失败都被归一化为带错误码的 `PluginRequestError`，并通过消息契约回传给 Agent Host。错误码清单及其含义如下：

| 错误码 | 含义 | 典型触发 |
| --- | --- | --- |
| `invalid` | 请求本身格式不合法 | 请求字段缺失、类型错误、未知请求类型 |
| `not_declared` | 清单未声明用于唤醒插件的东西 | 触发名不在 `activation` 列表中 |
| `not_active` | 还没有任何东西唤醒插件 | 未激活就调用、加载过程中被卸载 |
| `disabled` | 崩溃过于频繁而被禁用 | 一分钟内达到崩溃上限 |
| `crashed` | 本次请求中越界并被停止 | 超时或内存超限 |
| `timeout` | 未在时限内回答 | 脚本迟迟不决议 |
| `too_large` | 跨越边界的值超限 | 入参、返回值或脚本体积超限 |
| `unknown_function` | 没有同名的宿主函数 | 白名单未命中 |
| `permission_denied` | 插件没有该函数所需权限 | 清单 `permissions` 缺失对应项 |
| `unavailable` | 插件宿主未运行 | 端口断开、转发超时 |
| `failed` | 插件自身代码抛错 | 脚本异常、结果非 JSON |

**本节来源**
- [plugin-host.ts:66-126](file://src/shared/plugin-host.ts#L66-L126)
- [start.ts:37-130](file://src/plugin-host/start.ts#L37-L130)

## 资源限制与生命周期

### 限额表

所有跨进程共享的限额集中定义在 `src/shared/plugin-host.ts`，便于两端对齐：

| 常量 | 值 | 作用 |
| --- | --- | --- |
| `PLUGIN_CALL_DEADLINE_MS` | 2000 | 一次进入脚本（调用、事件、定时器、回送答案）的执行上限 |
| `PLUGIN_BEFORE_SEND_DEADLINE_MS` | 500 | 不能被阻塞等待的路径（消息发送前、权限弹窗展示前）的执行上限 |
| `PLUGIN_ANSWER_TIMEOUT_MS` | 30000 | 一次调用等待插件回答的总时长（跨越插件内部所有 `await`） |
| `PLUGIN_DOWNLOAD_TIMEOUT_MS` | 60000 | `network.download` 未指定 `timeoutMs` 时的默认响应等待 |
| `PLUGIN_INBOX_SEND_WAIT_MS` | 120000 | 流式文件投递 `remote.inbox.send` 的宿主等待上限 |
| `PLUGIN_MEMORY_LIMIT_BYTES` | 64 MiB | 单个插件引擎的内存上限 |
| `PLUGIN_STACK_LIMIT_BYTES` | 256 KiB | 单插件栈上限（低于引擎自身 WebAssembly 实例的栈，避免溢出） |
| `PLUGIN_MESSAGE_LIMIT_CHARS` | 1 MiB | 单值跨边界的 JSON 字符上限 |
| `PLUGIN_SYNC_MESSAGE_LIMIT_CHARS` | 3 MiB | `sync.*` 钩子的载荷上限 |
| `PLUGIN_SCRIPT_LIMIT_BYTES` | 8 MiB | 插件脚本文件体积上限 |
| `PLUGIN_PENDING_LIMIT` | 256 | 单个插件同时持有的定时器数与未回答调用数上限 |
| `PLUGIN_LOG_LINE_CHARS` | 8 KiB | 单条脚本日志的字符上限 |
| `PLUGIN_CRASH_LIMIT` | 3 | 窗口内达到该次数即禁用插件 |
| `PLUGIN_CRASH_WINDOW_MS` | 60000 | 崩溃统计窗口 |
| `PLUGIN_HOST_IDLE_STOP_MS` | 30000 | 无活跃插件后进程保留时长，便于再次唤醒 |
| `PLUGIN_HOST_PING_INTERVAL_MS` | 15000 | 主进程心跳间隔 |
| `PLUGIN_HOST_PING_TIMEOUT_MS` | 10000 | 心跳超时后判定进程失效并重启 |

主进程侧的拉起、心跳与空闲回收由 `src/main/plugin-host.ts` 承担；进程内部的这些常量只定义“应该怎样”，实际是否重启由监管方决定。

**本节来源**
- [plugin-host.ts:6-32](file://src/shared/plugin-host.ts#L6-L32)
- [plugin-host.ts](file://src/main/plugin-host.ts)

### 超时与中断

执行超时不是事后检测，而是**引擎级中断**：

- 每次进入脚本前设置截止时间 `performance.now() + limitMs`；
- 引擎的中断处理器在每个指令间隙检查是否超期，超期即返回中断信号；
- 进入脚本后还会执行其排队的微任务（pending jobs），**同一个截止时间覆盖脚本与其排队的异步作业**；
- 一旦被中断，运行环境立即 `dispose` 并上报 `deadline` 崩溃原因，本次请求以 `crashed` 或“运行超过时限并被停止”描述失败。

等待回答的超时与执行超时是两层：执行超时限制单次进入，回答超时限制整次调用。对于 500 ms 的“不可阻塞”路径，等待回答的时间也同步收紧。

**本节来源**
- [environment.ts:402-470](file://src/plugin-host/environment.ts#L402-L470)
- [environment.ts:342-400](file://src/plugin-host/environment.ts#L342-L400)

### 崩溃隔离与重启

崩溃隔离的粒度是“单个插件”：

- 内存超限由引擎的 `setMemoryLimit` 触发，栈超限由 `setMaxStackSize` 触发；宿主额外通过识别 `InternalError: out of memory` 判定内存崩溃；
- 引擎抛出的内存错误不会被监听器错误吞掉，而是继续上抛，确保被记录为崩溃；
- 崩溃时运行环境被释放，`PluginManager` 将该条目的 `environment` 置空、递增代数（generation）、记录崩溃时间并保留原因；
- 同一插件在 60 秒窗口内崩溃达到 3 次即被标记为禁用，直到被显式启用；
- 未被禁用的插件在下一次触发时会被重新加载，即“重启”是**按需重新实例化**，而不是复用已损坏的引擎；
- 进程整体失效（心跳超时）时，由主进程杀掉并重启 Plugin Host；重启后会收到“此前已被禁用的插件列表”，保证重启不会把因崩溃被禁用的插件重新启用。

```mermaid
stateDiagram-v2
    [*] --> Idle : "进程就绪"
    Idle --> Active : "activate 且触发名已声明"
    Active --> Idle : "deactivate 或端口更换"
    Active --> Idle : "崩溃后被卸载"
    Active --> Disabled : "窗口内崩溃达到上限"
    Disabled --> Idle : "enable 后清空崩溃记录"
    Active --> Active : "再次进入脚本（受截止时间约束）"
```

**图示来源**
- [plugins.ts:50-240](file://src/plugin-host/plugins.ts#L50-L240)
- [environment.ts:402-470](file://src/plugin-host/environment.ts#L402-L470)
- [plugin-host.ts:128-160](file://src/shared/plugin-host.ts#L128-L160)

**本节来源**
- [plugins.ts:180-240](file://src/plugin-host/plugins.ts#L180-L240)
- [environment.ts:246-340](file://src/plugin-host/environment.ts#L246-L340)

### 启停顺序

Plugin Host 的启动与关闭由主进程控制通道驱动，顺序如下：

1. 主进程发送 `plugin-host:init`，携带引擎 WebAssembly 文件路径；进程读取并编译引擎，编译成功后回复 `plugin-host:ready`。
2. 若引擎启动失败（例如文件缺失或损坏），进程打印错误并 `exit(1)`，由启动它的主进程负责重启。
3. Agent Host 的端口通过 `plugin-host:connect` 以消息端口形式传入；进程入口把它适配为内部通道并交给 `startPluginHost`。
4. 如果 `init` 尚未完成，端口先被暂存；初始化完成后立即接上，避免消息丢失。
5. 关闭时主进程发送 `plugin-host:shutdown`，进程停止服务、清空所有插件、关闭端口、回复 `plugin-host:stopped`，并在消息发出后退出。

端口更换的语义也被明确定义：**新端口意味着新的 Agent Host**，因此旧端口关闭、所有插件清空、所有待转发的宿主函数拒绝。端口自身关闭时同样执行清空，防止插件在“无人认领”的状态下继续存活。

**本节来源**
- [start.ts:202-255](file://src/plugin-host/start.ts#L202-L255)
- [start.ts:148-200](file://src/plugin-host/start.ts#L148-L200)
- [index.ts:12-38](file://src/plugin-host/index.ts#L12-L38)

### Agent Host ↔ Plugin Host 的消息契约

`src/shared/plugin-host.ts` 定义了全部消息类型，任何一侧的越界字段都不会被接受：

| 方向 | 消息 | 说明 |
| --- | --- | --- |
| Agent Host → Plugin Host | `activate` | 携带插件脚本描述（id、脚本路径、激活触发名列表）与触发名 |
| Agent Host → Plugin Host | `call` | 调用插件导出函数，携带参数与截止类型（`call` / `before-send`） |
| Agent Host → Plugin Host | `event` | 投递事件，不等待返回值 |
| Agent Host → Plugin Host | `hook` | 投递钩子并收集监听器答案；`deadline` 可指定为 `call` 以放宽容忍时间 |
| Agent Host → Plugin Host | `deactivate` / `enable` | 卸载 / 解除禁用 |
| Agent Host → Plugin Host | `restore` | 恢复“进程启动前已被禁用”的插件列表 |
| Agent Host → Plugin Host | `function-result` | 对 `function-call` 的回答（成功或错误） |
| Plugin Host → Agent Host | `answer` | 对每个 `requestId` 的唯一回答（成功或错误） |
| Plugin Host → Agent Host | `status` | 插件状态变化时推送全量状态 |
| Plugin Host → Agent Host | `function-call` | 插件调用了进程内函数表未命中的名字 |
| 主进程 → Plugin Host | `plugin-host:init` / `connect` / `ping` / `shutdown` | 控制通道消息 |
| Plugin Host → 主进程 | `plugin-host:ready` / `pong` / `stopped` | 控制通道回应 |

接口层面还有两道硬约束：插件标识必须匹配既定字符集与长度；脚本描述必须包含合法的 id、非空脚本路径与字符串数组形式的激活触发名。任何不满足的请求都返回 `invalid`，而不是进入管理器。

转发调用的等待时长由 `pluginCallWaitMs` 决定：`remote.inbox.send` 固定为 120 秒；`network.fetch` 与 `network.download` 若显式声明了 `timeoutMs`，则在其基础上多留 5 秒，下限 30 秒，上限 65 秒；其余一律 30 秒。

```mermaid
sequenceDiagram
    participant Script as "插件脚本"
    participant Env as "PluginEnvironment"
    participant Mgr as "PluginManager"
    participant Host as "Plugin Host 端口"
    participant Agent as "Agent Host 能力表"

    Script->>Env: "kettu.call('network.fetch', ...)"
    Env->>Env: "JSON 编码并校验长度"
    Env->>Mgr: "callHost(name, args)"
    Mgr->>Mgr: "查进程内函数表"
    Mgr->>Host: "function-call（未命中）"
    Host->>Agent: "转发调用"
    Agent->>Agent: "权限校验后执行"
    Agent-->>Host: "function-result"
    Host-->>Mgr: "决议 Promise"
    Mgr-->>Env: "返回值"
    Env->>Env: "编码并校验长度"
    Env->>Script: "result 消息回送"
    Script-->>Script: "Promise 决议"
    Note over Env,Agent: "任一步骤超时或越界都会以带错误码的失败结束"
```

**图示来源**
- [plugin-host.ts:128-189](file://src/shared/plugin-host.ts#L128-L189)
- [start.ts:37-130](file://src/plugin-host/start.ts#L37-L130)
- [plugins.ts:180-222](file://src/plugin-host/plugins.ts#L180-L222)
- [environment.ts:342-400](file://src/plugin-host/environment.ts#L342-L400)
- [functions.ts:87-149](file://src/agent-host/plugin-runtime/functions.ts#L87-L149)

**本节来源**
- [plugin-host.ts:33-52](file://src/shared/plugin-host.ts#L33-L52)
- [plugin-host.ts:162-189](file://src/shared/plugin-host.ts#L162-L189)

## 插件 Manifest 与权限同意

### 封闭清单

插件清单 `plugin.json` 采用“封闭字段集”策略：顶层字段、Kettu 扩展字段、设置、视图、动作、提及、链接、通道、机器人通道各有自己的允许字段集合。**未知的顶层字段会被报告并忽略；其他任何不符合格式的内容都会直接拒绝整个包，并给出原因**。

清单解析还会校验：支持的 `$schema` 版本、版本号范围是否为合法 semver、文本长度上限、语言标签格式、列表长度上限，以及包内路径是否可能逃逸出包目录。包内路径必须以 `./` 开头、不得包含路径分隔符异常字符或控制字符、不得出现空段、`.` 或 `..`，并会拒绝 Windows 保留设备名。这是“不信任插件输入”的第一道闸门。

**本节来源**
- [manifest.ts:1-200](file://src/agent-host/plugins/manifest.ts#L1-L200)

### 权限字段与函数对应

权限不是装饰性元数据，而是与能力表逐项对应的开关：

| 清单字段 | 与权限的关系 | 说明 |
| --- | --- | --- |
| `permissions` | 权限名称数组，按统一校验函数过滤 | 运行时逐调用校验；缺失即 `permission_denied` |
| `tools` | 仅在声明 `tools` 权限时保留 | 未获授权时工具声明被丢弃 |
| `mentions` | 仅在持有 `prompt.attach` 时保留 | 输入框 `@` 菜单的提及来源 |
| `botChannels` | 需要 `bots.bridge` | 双向机器人通道 |
| `events` | 取值必须是受支持的钩子事件名 | 决定哪些事件可以唤醒脚本 |
| `api` | 必须是受支持的 API 版本 | 决定脚本可用的调用集合 |
| `script` | 包内相对路径 | 指向唯一打包脚本文件 |

对应到运行时，权限检查发生在 Agent Host 回答调用之前：能力表中的每一项都携带自己的权限名（或 `null`），调用方插件没有被授予该权限时不会执行到执行体。这种“权限跟着函数走”的布局，使得新增能力时**必须同时声明权限**，否则要么默认拒绝，要么在评审中被显式标注为公开能力。

**本节来源**
- [manifest.ts:90-140](file://src/agent-host/plugins/manifest.ts#L90-L140)
- [functions.ts:87-149](file://src/agent-host/plugin-runtime/functions.ts#L87-L149)
- [plugins.ts](file://src/shared/plugins.ts)

### v1 API 的稳定性约束

`functions.ts` 的文件头给出了明确的兼容承诺：**在同一个主版本内，调用只增不改、不删**。配套机制包括：

- 能力表在构建时 `Object.freeze`，运行期不可被插件或第三方代码篡改；
- `api.version` 返回当前支持的最新版本号，插件可据此做能力探测；
- 清单的 `api` 字段与共享的版本常量表对齐，版本不匹配的包不会被接受；
- `packages/plugin-api/index.d.ts` 作为对外发布的类型声明，是 v1 契约的公开表述，插件作者据此获得参数与返回值的静态检查。

因此对插件作者而言，合理的做法是：调用前判断 `api.version`，对可选能力做“存在即使用”的探测，而不要假设所有能力在任何宿主中都可执行——可选依赖缺失时，能力存在但会返回“不可用”。

**本节来源**
- [functions.ts:1-26](file://src/agent-host/plugin-runtime/functions.ts#L1-L26)
- [plugins.ts](file://src/shared/plugins.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

## Artifacts 页面安全

Artifacts 是另一套沙箱：页面内容不可信，因此**不能给它 Node 权限，也不能让它自由访问网络与导航**。安全职责被拆成四个协作模块：协议、来源、策略、拦截。

### artifact:// 协议与来源策略

`src/main/artifacts/protocol.ts` 负责注册并处理 `artifact://` 自定义协议：只有经该处理器解析的内容才能以该来源出现在页面中，从而把“可加载内容”与“任意本地/网络资源”区分开。配套的 `files.ts`、`content-cache.ts`、`thumbnails.ts`、`viewers.ts`、`print.ts` 等模块负责内容读取、缓存、缩略图、查看器与打印等具体服务，但都围绕同一个协议入口。

`origins.ts` 负责把每个 Artifact 归属到一个**稳定来源标识**，使后续的策略判断、Consent 记录与能力授权都以“来源”为单位，而不是以一次页面加载为单位。`policy.ts` 则承载来源策略：哪些来源可以加载哪些资源、是否可以发起跨域请求、是否可以嵌入外部内容，均在此集中判定。

```mermaid
flowchart TD
    Load(["页面请求 artifact 内容"]) --> Proto["artifact:// 协议处理器"]
    Proto --> Origin["来源归一化"]
    Origin --> Policy{"来源策略是否允许"}
    Policy -->|"否"| Deny["拒绝加载"]
    Policy -->|"是"| Serve["返回受管内容"]
    Serve --> Nav{"发生导航请求"}
    Nav -->|"页面内允许"| GuardOk["放行"]
    Nav -->|"外部地址"| External["按拦截规则处理"]
    Serve --> Perm{"页面请求敏感权限"}
    Perm -->|"未授权"| Consent["进入 Consent 流程"]
    Consent -->|"拒绝"| DenyPerm["保持拒绝"]
    Consent -->|"允许一次"| Once["仅本次有效"]
    Consent -->|"持久允许"| Persist["记录到来源授权"]
```

**图示来源**
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [index.ts](file://src/main/artifacts/index.ts)

**本节来源**
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [index.ts](file://src/main/artifacts/index.ts)

### guards 的拦截规则

`src/main/artifacts/guards.ts` 在 WebContents 层逐项拦截，把“页面想做的事”与“策略允许的事”对齐：

| 拦截对象 | 处理原则 |
| --- | --- |
| 页面内导航 | 只允许停留在受管来源内；跨来源导航被阻止或按策略转为外部打开 |
| 外链（`window.open`、目标为新窗口的链接） | 不交给页面自行打开，转由系统浏览器处理，避免在受信窗口内承载不受控内容 |
| 下载 | 需通过来源策略判定；不受信来源的下载被拒绝 |
| 权限请求 | 页面声明式权限请求默认不直接授予，必须经过 Consent 或策略白名单 |

拦截器的价值在于它**不依赖页面自律**：即使页面里有恶意脚本，导航、外链、下载与权限也会在到达 Chromium 之前被主进程改写或阻断。这是“默认拒绝”在 Artifacts 侧的具体落点。

**本节来源**
- [guards.ts](file://src/main/artifacts/guards.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)

### Consent 流程

Artifacts 的 Consent 是**按来源 + 按能力**的授权，语义分两档：

- **一次性授权**：仅对当前页面/会话有效，页面刷新或关闭后失效；
- **持久授权**：写入该来源的授权记录，后续同一来源的同一能力不再重复询问。

拒绝即拒绝，页面不能通过重复请求绕过；页面侧拿到的只是失败结果。需要强调的是，Consent 只解决“用户是否同意”，不解决“实现是否安全”——即使已授权，能力仍要经过参数校验与限额，这两层是独立的。

**本节来源**
- [guards.ts](file://src/main/artifacts/guards.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)

## 页面运行时能力

Artifacts 页面通过 `kettu.use` 申请宿主能力。`src/shared/artifact-runtime/capabilities.ts` 是**能力登记表**，`runtime.ts` 是**调度层**：登记表回答“有哪些能力、参数与返回是什么、需要什么 Consent”，调度层回答“这次调用该交给谁执行、结果如何回传”。

新增一个能力必须同时完成四件事，缺一即不可用：

1. **登记能力**：在 `capabilities.ts` 中登记名称、参数与返回值形状、所需的 Consent 描述；
2. **声明 Consent**：明确该能力是一次性授权还是可持久授权，以及拒绝时的失败形态；
3. **实现 Dispatcher**：在 `runtime.ts` 的调度分派中接上真正的主进程执行路径；
4. **补齐类型**：让页面侧与宿主侧对同一个能力名有一致的类型约束。

任何一环缺失都会导致同一类现象：页面里 `kettu.use('xxx')` 得到 `undefined`，或调用后立即失败。这不是“能力悄悄降级”，而是**能力压根没有进入登记表或没有分派器**。因此排查 Artifacts 能力问题，第一步永远是核对这四处是否同步。

```mermaid
flowchart LR
    Page["页面调用 kettu.use(name)"] --> Table{"能力已登记"}
    Table -->|"否"| Undef["返回 undefined"]
    Table -->|"是"| Consent{"该来源已授权"}
    Consent -->|"否"| Ask["发起 Consent"]
    Ask -->|"拒绝"| Fail["调用失败"]
    Ask -->|"允许"| Dispatch
    Consent -->|"是"| Dispatch{"存在 Dispatcher"}
    Dispatch -->|"否"| Fail
    Dispatch -->|"是"| Run["执行并返回结果"]
```

**图示来源**
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)

**本节来源**
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)

## 原生插件

原生插件（`native/` 目录下的宿主组件，如浏览器宿主、灵动岛、iOS 设备桥、USB 采集、MCP 桥接等）与脚本插件共享同一套“先声明、再校验”的思路，但校验点位于主进程：

- `src/main/native-plugins/manifest.ts` 负责读取与校验原生插件的清单，其中**权限声明是清单的一部分**，未经声明的能力不会被授予；
- `src/main/native-plugins/host.ts` 是宿主侧的执行与校验入口，在启动组件或处理请求前核对清单、权限与来源，不符合即拒绝；
- `src/main/native-plugins/ipc.ts` 定义与渲染进程之间的通道，所有请求都必须经过宿主校验，不能由渲染进程直连原生组件。

这套结构与脚本插件的区别只在“执行体是本地组件而非 QuickJS 脚本”，安全模型一致：**能力来自声明，声明经过校验，调用经过宿主**。

**本节来源**
- [manifest.ts](file://src/main/native-plugins/manifest.ts)
- [host.ts](file://src/main/native-plugins/host.ts)
- [ipc.ts](file://src/main/native-plugins/ipc.ts)

## 常见问题排查

### 插件调用被拒

| 现象 | 可能原因 | 排查步骤 |
| --- | --- | --- |
| 报 `unknown_function` | 函数名不在两级白名单中（拼写错误、版本过旧） | 对照 Agent Host 能力表核对名称；确认 `api.version` 是否支持该能力 |
| 报 `permission_denied` | 清单 `permissions` 未声明对应权限 | 检查 `permissions` 是否包含 `network`、`bots.bridge`、`kettu.connector` 等；重新安装或启用使权限声明生效 |
| 报 `not_active` | 插件尚未被唤醒，或加载中被卸载 | 确认触发名是否在 `activation` 中；检查是否存在并发卸载 |
| 报 `not_declared` | 触发名未在清单中声明 | 在清单的 `events` / 命令 / 面板标识中补齐 |
| 报 `disabled` | 窗口内崩溃达到上限 | 查看状态中的崩溃次数与原因；修复后显式启用并清空记录 |
| 报 `timeout` | 脚本未在时限内决议 | 检查是否存在无限循环、未 `await` 的挂起逻辑；注意 500 ms 的“不可阻塞”路径 |
| 报 `too_large` | 入参、返回或脚本超过上限 | 检查是否把大对象整体传入；必要时分批；`sync.*` 有更高上限但仍有边界 |
| 报 `unavailable` | Plugin Host 未运行或端口已断开 | 查看主进程日志与心跳；确认进程是否因初始化失败退出 |

**本节来源**
- [plugin-host.ts:66-126](file://src/shared/plugin-host.ts#L66-L126)
- [functions.ts:87-149](file://src/agent-host/plugin-runtime/functions.ts#L87-L149)
- [plugins.ts:50-120](file://src/plugin-host/plugins.ts#L50-L120)

### Artifacts 页面白屏或跨域失败

1. **确认协议是否命中**：页面地址是否确实经由 `artifact://` 处理器解析；协议未注册或路径不存在时，页面会直接加载失败。
2. **确认来源是否被策略允许**：`origins.ts` 归一化出的来源若不在策略白名单内，资源加载与请求会被拒绝，表现为“脚本加载失败”或“接口 0 状态”。
3. **确认跨域请求**：页面发起的请求必须经过来源策略判定；被策略拒绝时不会真正发出，控制台通常只看到失败而不见网络记录。
4. **确认拦截器行为**：若是外链或新窗口，`guards.ts` 会将其转交系统浏览器，页面内表现为“没有打开新窗口”，这属于预期行为。
5. **确认下载**：下载被拒绝时检查来源策略，而不是检查网络。

**本节来源**
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)

### 能力未登记导致 undefined

1. 在 `capabilities.ts` 中检索能力名，确认**已登记**；
2. 确认该能力在 `runtime.ts` 的分派逻辑中有对应分支，否则表现为“已登记但调用失败”；
3. 确认 Consent 声明存在，且当前来源的授权状态符合预期（一次性授权在刷新后失效是正常的）；
4. 确认类型声明已同步，避免页面侧用了能力名但参数形状不匹配；
5. 若四项都齐全仍为 `undefined`，检查页面加载的运行时版本与宿主版本是否一致。

**本节来源**
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)

## 沙箱加固检查表

| 检查项 | 插件沙箱 | Artifacts 沙箱 |
| --- | --- | --- |
| **默认拒绝** | 进程内函数表近乎为空；未命中的名字转发后仍按 Agent Host 白名单判定；未知函数返回 `unknown_function` | 未登记的能力不返回可调用对象；导航、外链、下载、权限请求默认不放行 |
| **显式声明** | 能力自带权限名；清单 `permissions` 必须声明；工具、提及、机器人通道都有对应的权限前置条件 | 来源必须被策略允许；能力必须在登记表与调度层同时存在 |
| **超时必设** | 单次进入 2 秒、不可阻塞路径 500 毫秒、整次调用 30 秒；转发调用有独立等待上限；心跳超时后重启进程 | 页面能力调用必须经过调度层，不得在页面内自建长驻通道绕过 |
| **不信任页面/脚本输入** | 参数必须是数组、长度受限、结果必须可 JSON 序列化；清单路径禁止逃逸；脚本体积受限；栈与内存受限 | 页面能力参数与返回均需校验；外链不交给页面自行打开；Consent 不能替代参数校验 |
| **隔离失败** | 单插件崩溃只影响自身；崩溃次数触发禁用；进程失效由主进程重启并恢复禁用列表 | 协议、来源、策略、拦截分层，单点失效不扩大到其他页面 |
| **可观测** | 状态变化推送全量状态；崩溃原因与次数可见；脚本日志分级并截断 | 失败以拒绝呈现，不以静默降级呈现 |

**本节来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:130-160](file://src/plugin-host/plugins.ts#L130-L160)
- [environment.ts:470-562](file://src/plugin-host/environment.ts#L470-L562)
- [manifest.ts:1-200](file://src/agent-host/plugins/manifest.ts#L1-L200)
- [guards.ts](file://src/main/artifacts/guards.ts)

## 结语

插件与 Artifacts 是两条不同的执行路径，却收敛到同一套安全语言：能力必须被点名登记，权限必须被显式声明，跨界数据必须被计量与校验，每次进入都必须有截止时间，任何一处失败都以明确的拒绝而不是静默降级收场。

对插件作者而言，这意味着先查权限、再看版本、最后才是实现；对 Artifacts 页面作者而言，这意味着先登记能力四件套，再谈功能；对维护者而言，这意味着新增能力的成本被有意提高——而这正是沙箱能够长期可信的原因。