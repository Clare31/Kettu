# 插件系统：QuickJS 沙箱、权限与 Plugin API

<cite>
**本文引用文件**
- [index.ts](file://src/plugin-host/index.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [engine.ts](file://src/plugin-host/engine.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [README.md](file://packages/plugin-api/README.md)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)
- [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心概念与数据模型](#核心概念与数据模型)
4. [架构总览](#架构总览)
5. [进程与模块详解](#进程与模块详解)
6. [通信接口与调用语义](#通信接口与调用语义)
7. [安全模型](#安全模型)
8. [界面入口与插件贡献](#界面入口与插件贡献)
9. [排障指南](#排障指南)
10. [子篇指引与结语](#子篇指引与结语)

## 引言

插件系统让第三方代码以**受控脚本**的形式扩展应用能力：每个插件运行在独立的 **Plugin Host 进程**中，并且在该进程内拥有**独立的 QuickJS 实例**（基于 WebAssembly 的脚本引擎）。插件脚本看不到宿主的任何对象，只能通过一组**白名单 Host Functions** 请求宿主能力；每一次进入脚本都会受到时间与内存上限的约束，每一次跨沙箱传值都会受到 JSON 长度上限的约束。

插件通过自己的清单（Manifest）声明它能做什么，包括：贡献给 Agent 的**工具**、**设置 schema**、**存储命名空间**、可订阅的**事件**、**视图**与**面板**、以及 **Bot 通道**。这些声明既决定了插件能被什么唤醒，也决定了它能获得哪些权限。

需要特别说明的边界：

- 插件、其存储与清单都是**本地文件**，位于工作区根目录或用户数据目录，**不存在远端服务**；插件宿主也不会与远端同步任何内容。
- 插件 API 版本为 **1**。在版本 1 之内，调用只会**新增**，不会修改或删除既有语义，因此按版本 1 编写的插件可以长期运行。
- 插件在研究类场景中产生的任何输出都只是辅助信息，**不构成投资建议**。

**本节来源**
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)
- [plugin-host.ts:1-10](file://src/shared/plugin-host.ts#L1-L10)
- [environment.ts:1-10](file://src/plugin-host/environment.ts#L1-L10)

## 项目结构

插件系统由三部分构成：协议与常量、宿主进程实现、面向插件作者的 API 包。

- **协议与常量层**：`src/shared/plugin-host.ts` 定义了宿主与 Agent Host、主进程之间的全部消息类型、限额常量、插件标识校验、错误码与错误类。它是所有参与方的共同契约。
- **宿主进程实现层**：`src/plugin-host/` 下按职责拆分为入口、控制通道与服务、引擎、插件管理、脚本环境、白名单 Host Functions。
- **插件 API 包**：`packages/plugin-api/` 提供类型声明 `index.d.ts`、开发说明 `README.md`，以及一个可直接参考的示例插件（`sample/plugin.json` 与 `sample/sh.kettu/main.js`）。

```mermaid
graph LR
    Index["index.ts<br/>父端口适配与启动"] --> Start["start.ts<br/>控制通道 · 服务 · 请求分发"]
    Start --> Engine["engine.ts<br/>WASM 编译与实例化"]
    Start --> Plugins["plugins.ts<br/>PluginManager 生命周期"]
    Start --> HostFn["host-functions.ts<br/>白名单函数"]
    Plugins --> Env["environment.ts<br/>PluginEnvironment 沙箱"]
    Env --> Engine
    Shared["plugin-host.ts<br/>协议 · 常量 · 错误码"] -.-> Index
    Shared -.-> Start
    Shared -.-> Plugins
    Shared -.-> Env
    Api["plugin-api<br/>index.d.ts · README · sample"] -.-> Env
```

**图表来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:1-255](file://src/plugin-host/start.ts#L1-L255)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [plugins.ts:1-240](file://src/plugin-host/plugins.ts#L1-L240)
- [environment.ts:1-562](file://src/plugin-host/environment.ts#L1-L562)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugin-host.ts:1-189](file://src/shared/plugin-host.ts#L1-L189)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

**本节来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [plugin-host.ts:1-189](file://src/shared/plugin-host.ts#L1-L189)

## 核心概念与数据模型

### 清单（Manifest）

清单是插件的静态契约，每个插件根目录下有一份 `plugin.json`，示例见 [plugin.json](file://packages/plugin-api/sample/plugin.json)，入口脚本示例见 [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)。从宿主与 API 的实际消费方式看，清单承担以下职责：

| 声明类别 | 作用 | 宿主中的体现 |
| --- | --- | --- |
| 插件标识 | 用于权限、激活、状态与存储命名空间的隔离键 | `PluginScript.id`，须匹配标识规则 `^[A-Za-z0-9][A-Za-z0-9._@/-]{0,127}$` |
| 入口脚本 | 插件唯一的打包 JavaScript 文件 | `PluginScript.scriptPath`，宿主用 `readFile` 读取后执行 |
| 激活声明 | 哪些事件名、命令名、面板 id 可以唤醒插件 | `PluginScript.activation`，未声明的触发一律拒绝 |
| 权限 | 允许调用哪些需要授权的 Host Functions | 未经授权的调用以 `permission_denied` 失败 |
| 工具声明 | 插件向 Agent 贡献的工具 | Agent Host 侧在会话中调度，最终经 `call` 进入脚本 |
| 设置 schema | 描述插件设置表单的字段与默认值 | 渲染进程据此生成插件设置表单 |
| 存储命名空间 | 插件读写的本地存储边界 | 以插件 id 为界，插件之间互不可见 |
| 界面贡献 | 插件视图、侧边面板、斜杠命令、主题等 | 由渲染进程呈现，能力调用经宿主桥接 |
| Bot 通道 | `botChannels[].id` 及是否声明 `connection` | 入站消息、回复与连接身份由 API 类型描述 |

一点重要的实现事实：**清单不是远端下发的**。清单、脚本与存储都在本地，宿主只做读取与校验，没有任何远端服务参与。

**本节来源**
- [plugin-host.ts:42-72](file://src/shared/plugin-host.ts#L42-L72)
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)
- [index.d.ts:118-160](file://packages/plugin-api/index.d.ts#L118-L160)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)
- [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)

### 宿主侧的插件描述：PluginScript

宿主并不直接理解完整清单，它只需要三样东西：标识、脚本路径、激活列表。这三者被封装为 `PluginScript`，并在激活请求中随消息传入；`isPluginScript` 会对三者逐项校验，任何一项不合法都视为非法请求。

**本节来源**
- [plugin-host.ts:42-72](file://src/shared/plugin-host.ts#L42-L72)
- [start.ts:60-80](file://src/plugin-host/start.ts#L60-L80)

### 插件状态：PluginStatus

每个插件的运行状态由 `PluginStatus` 表达，并随 `status` 消息推送给 Agent Host：

- `idle`：已登记但脚本未加载（尚未被唤醒，或已卸载）。
- `active`：脚本环境已创建，可以接收调用、事件与钩子。
- `disabled`：在时间窗口内崩溃次数过多，必须被显式启用后才能再次唤醒。
- `crashes`：窗口内的崩溃次数；`reason` 记录最近一次崩溃原因（`deadline` 或 `memory`），对禁用插件而言就是被禁用的原因。

**本节来源**
- [plugin-host.ts:100-125](file://src/shared/plugin-host.ts#L100-L125)
- [plugins.ts:125-140](file://src/plugin-host/plugins.ts#L125-L140)

### 权限模型

权限是“调用级”的：API 声明文件中，每一条需要授权的调用都会在注释里标注它需要的权限，插件必须在清单中声明该权限，否则调用失败并明确指出缺失的权限。宿主侧对应错误码 `permission_denied`，含义是“没有获得该函数所需的权限”。这形成了三段式链路：

1. 清单声明权限 → 2. 用户在设置页阅读并同意 → 3. Agent Host 在应答 Host Function 时据此裁决。

权限同意是**用户可见**的动作，不是脚本可以自行绕过的开关；插件脚本也没有任何直接访问网络或文件系统的原生能力，它只能请求 Host Function。

**本节来源**
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)
- [plugin-host.ts:88-100](file://src/shared/plugin-host.ts#L88-L100)
- [host-functions.ts:1-8](file://src/plugin-host/host-functions.ts#L1-L8)

### 全局 `kettu` 与版本 1

插件脚本看到的全局对象只有 `kettu`、`console`、`setTimeout`、`clearTimeout`、`module` 与 `exports`。其中：

- `kettu.call(name, ...args)` 返回 Promise。它把参数序列化为 JSON 文本，交给宿主；宿主决定在 Plugin Host 本地应答，还是转发给 Agent Host。
- `kettu.on(name, listener)` 注册事件监听，返回一个取消订阅的函数；监听器必须是函数，否则抛出 `TypeError`。
- 所有跨沙箱的值都是**有长度上限的 JSON 文本**，包括参数、返回值、事件载荷与钩子回复。

版本 1 的约束是“只增不改”：新增调用是允许的，改变既有语义或删除调用是不允许的。这让插件作者可以只针对版本 1 编写一次，长期兼容。

**本节来源**
- [environment.ts:60-160](file://src/plugin-host/environment.ts#L60-L160)
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)

## 架构总览

整个链路涉及四个角色：渲染进程（界面）、主进程（进程管理与清单）、Agent Host（会话、工具与权限裁决）、Plugin Host（脚本执行）。Plugin Host 是唯一执行插件脚本的进程，其他进程都不加载插件代码。

```mermaid
graph TB
    Renderer["渲染进程<br/>设置页 · 插件视图 · 侧边面板"]
    Main["主进程<br/>utilityProcess 管理 · 清单读取"]
    Agent["Agent Host 进程<br/>会话 · 工具 · 权限裁决"]
    Host["Plugin Host 进程<br/>src/plugin-host"]
    Engine["QuickJS WASM 引擎<br/>每插件独立 Runtime"]
    Local["本地文件<br/>清单 · 脚本 · 插件存储"]

    Renderer --> Main
    Main -->|"plugin-host:init / ping / shutdown"| Host
    Agent -->|"MessagePort: activate / call / event / hook"| Host
    Host -->|"function-call 转发"| Agent
    Host --> Engine
    Host -->|"readFile 读取脚本"| Local
    Main --> Local
```

**图表来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:200-255](file://src/plugin-host/start.ts#L200-L255)
- [plugin-host.ts:120-175](file://src/shared/plugin-host.ts#L120-L175)

要点说明：

- Plugin Host 通过 Electron 的 `process.parentPort` 接收主进程的控制消息；**整个宿主中只有入口文件使用 Electron**，其余模块保持与 Electron 无关，便于测试与复用。
- Agent Host 不直接启动脚本，它通过一个 `MessagePort` 与 Plugin Host 通信；这个端口以 `plugin-host:connect` 消息传送，宿主在收到后将其适配为统一通道。
- 端口在监听器注册之前收到的消息会排队，因此连接建立瞬间不会丢消息。
- 宿主自身的引擎是**一次编译、多次实例化**：WebAssembly 模块只编译一次，每个插件各实例化一次，因此每个插件拥有各自独立的线性内存。

**本节来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)

## 进程与模块详解

### 入口与父端口适配（index.ts）

入口文件做三件事：启动宿主日志与调试检查器、把 `process.parentPort` 适配为控制通道、把 `plugin-host:connect` 消息中携带的 `MessagePort` 适配为 Agent 通道。

适配后的通道具备四个能力：`send`、`onMessage`、`onClose`、`close`。其中 `onMessage` 在注册监听后会显式调用 `port.start()`，这是“先排队、后投递”的关键；注释也明确说明端口会在启动前缓存到达的消息。

**本节来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)

### 控制通道与服务（start.ts）

`startPluginHost` 负责与主进程的握手与生命周期：

- `plugin-host:init`：读取 `wasmPath` 指向的引擎文件并编译，创建插件服务；初始化只允许进行一次（有 `starting` 守卫）。
- 如果初始化失败，宿主打印错误并 `process.exit(1)`——**没有引擎就无法工作，由启动它的进程负责重启**。
- `plugin-host:ping`：立即回复 `pong`，用于存活探测。
- `plugin-host:shutdown`：卸载全部插件、回复 `stopped`，随后在下一个事件循环退出进程，保证 `stopped` 先发出。
- 如果 Agent Host 的端口在引擎就绪之前到达，会先被暂存（`waiting`），初始化完成后再接入；被替换的旧端口会被关闭。

`createPluginService` 则把“插件管理”和“一条 Agent 端口”绑定起来：

- `connect(next)`：关闭旧端口、清空所有插件、拒绝所有在途的转发调用，然后接入新端口。注释点明原因——新的端口意味着新的 Agent Host，它不知道上一个宿主加载过什么。
- 端口关闭时同样清空插件与在途调用，避免悬挂的 Promise。
- `stop()`：清空插件、拒绝转发、关闭端口。

**本节来源**
- [start.ts:200-255](file://src/plugin-host/start.ts#L200-L255)
- [start.ts:129-202](file://src/plugin-host/start.ts#L129-L202)

### 请求分发（servePort）

`servePort` 是 Agent Host 请求的入口。它对每条消息做两件事：**校验**与**应答**。

- 只有 `requestId` 是安全整数的消息才会被处理；`restore` 与 `function-result` 走独立分支。
- 每个应答都通过 `Promise.resolve().then(run)` 异步执行，成功回 `answer(result)`，失败回 `answer(error)`；成功时 `undefined` 会被规范化为 `null`。
- 参数校验失败统一抛出 `invalid` 错误，包括：非法插件脚本、非法插件 id、非法调用参数、未知请求类型。
- 支持的请求：`activate`、`call`、`event`、`hook`、`deactivate`、`enable`。
- 截止时间语义：`call` 只接受 `before-send` 或默认 `call`；`hook` 只有在明确传入 `call` 时才使用调用截止时间，否则默认走“发送前”截止时间。

`function-result` 是宿主函数转发的回程：按 `callId` 找到对应的待决 Promise，清除计时器，成功则 resolve，失败则用错误消息 reject。找不到对应 `callId` 的回程会被安静丢弃。

**本节来源**
- [start.ts:30-128](file://src/plugin-host/start.ts#L30-L128)

### 引擎（engine.ts）

引擎模块非常薄，但承担了隔离的根基：

- WebAssembly 字节只编译一次，得到模块；
- 每次需要新插件环境时调用 `instantiate()`，返回一个新的 QuickJS 模块实例；
- 每个实例拥有各自的线性内存，互不共享。

正因为如此，“一个插件一个 QuickJS 实例”不是约定，而是结构上的保证。

**本节来源**
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)

### 插件管理（plugins.ts）

`PluginManager` 维护一张插件表，每一项是一个 `Entry`，包含：环境实例、正在进行的加载 Promise、**代次（generation）**、崩溃时间戳列表、崩溃原因、是否禁用。

生命周期方法：

- `activate(plugin, trigger)`：`trigger` 必须出现在 `plugin.activation` 中，否则 `not_declared`；被禁用则 `disabled`；已加载则直接返回；并发激活会复用同一个加载 Promise，避免重复实例化。
- `call` / `event` / `hook`：要求插件处于 `active`，否则 `not_active`；被禁用则 `disabled`。
- `deactivate(pluginId)`：卸载环境，但保留条目与崩溃记录。
- `enable(pluginId)`：仅对已禁用插件生效，清空崩溃计数与原因，使其可以再次唤醒。
- `restore(disabled)`：进程重启后，把上一个进程中已被禁用的插件重新标记为禁用，并校验 id 合法性，避免重启“意外解禁”。
- `status()`：把内部条目映射为对外的 `PluginStatus`，崩溃次数只统计当前窗口内的。
- `clear()`：卸载并彻底遗忘所有插件，用于 Agent Host 断开。

加载过程中的两处关键防护：

1. 读取脚本失败会被包装为 `failed` 并带上原因；脚本超过 8 MiB 直接 `too_large`。
2. 加载是异步的；如果加载期间插件被卸载（代次变化）或被禁用，则丢弃刚创建的环境并返回 `not_active`，避免“已卸载的插件偷偷复活”。

**本节来源**
- [plugins.ts:1-240](file://src/plugin-host/plugins.ts#L1-L240)

### 脚本环境（environment.ts）

`PluginEnvironment` 是沙箱的核心。它负责在引擎里先执行一段引导代码，再执行插件脚本。

**引导阶段建立的全局对象**：

- `module` / `exports`：插件的导出函数从这里被宿主调用；
- `console`：五个方法，`log` 与 `info` 都映射到 `info` 级别；
- `kettu`：`call` 与 `on`，被冻结，脚本无法改写；
- `setTimeout` / `clearTimeout`：计时器由宿主统一管理，不超过待决上限。

**宿主只向脚本暴露五个原生函数**，参数与返回值都是**数字或字符串**：`call`、`settle`、`timer`、`clearTimer`、`log`。脚本拿不到任何宿主对象，引导闭包是唯一持有原生函数的地方。

**执行模型**：

- 每次进入脚本（加载、调用、事件、钩子、计时器、回传结果）都设置一个截止时间；`setInterruptHandler` 在超时后打断执行。
- 一次进入结束后会执行 `executePendingJobs()`，把这些微任务也算在同一个截止时间内，防止通过 Promise 链无限续命。
- 超时记为 `deadline` 崩溃，内存超限记为 `memory` 崩溃；两者都会先释放环境，再回调 `onCrash`。
- 内存上限与栈上限在 Runtime 上设置；内存耗尽会表现为引擎内部错误，环境也能识别出“out of memory”这一特征串。

**调用与回传**：

- 每次调用带一个自增 id 和超时计时器；超时会记录一条 warn 日志（包含等待毫秒数），并以 `timeout` 拒绝。
- 参数先做 JSON 编码并校验长度；回传的结果也校验长度，超长以 `too_large` 拒绝，非 JSON 以 `failed` 拒绝。
- `sync.*` 钩子的载荷上限被放宽到 3 MiB，用于承载较大的密文 Base64 与元数据；其他调用保持 1 MiB。
- 宿主函数的待决数量有上限；参数必须是数组，且长度受消息上限约束。

**事件与钩子的区别**：

- `event` 是“通知”：所有监听器依次被调用，返回的 Promise 被忽略，抛错只记日志；事件本身不返回结果。
- `hook` 是“征求意见”：等待所有监听器返回或 resolve，按注册顺序收集答案；抛错或 reject 的监听器被排除在答案之外，其消息被收集进 `errors`（最多保留 5 条，每条截断到 500 字符），供调用方解释“为什么没人回应”。

**释放**：`dispose()` 幂等，清除所有计时器、以 `crashed` 拒绝所有待决调用，并依次释放入口函数、上下文与运行时；释放失败只记 debug 日志，不会阻止整体回收。

**本节来源**
- [environment.ts:1-562](file://src/plugin-host/environment.ts#L1-L562)
- [environment.ts:220-260](file://src/plugin-host/environment.ts#L220-L260)

### 白名单 Host Functions（host-functions.ts）

`HOST_FUNCTIONS` 是一个被冻结的对象，也就是“在 Plugin Host 本地就能回答的全部函数”。当前只有两个：

- `log`：把文本写入插件日志，非字符串会被 JSON 序列化；
- `echo`：原样返回入参。

规则很明确：**只有这个对象的自有键才会在本地应答；其他一切名字都转发给 Agent Host**，由 Agent Host 用它自己的清单决定是否认识、是否有权限。这个设计把“通用能力”留在 Agent Host，把“宿主自身能力”留在 Plugin Host，权限裁决点因此集中在 Agent Host 一侧。

**本节来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:186-200](file://src/plugin-host/plugins.ts#L186-L200)

### 模块依赖关系

```mermaid
classDiagram
    class PluginManager {
        -Map entries
        +activate(plugin, trigger)
        +call(pluginId, name, args, deadline)
        +event(pluginId, name, payload)
        +hook(pluginId, name, payload, deadline)
        +deactivate(pluginId)
        +enable(pluginId)
        +restore(disabled)
        +status()
        +clear()
        -load(plugin, entry)
        -crashed(id, entry, reason)
    }
    class PluginEnvironment {
        +create(options, source)
        +call(name, args, deadline)
        +hook(name, payload, deadline)
        +event(name, payload)
        +dispose()
        -enter(limitMs, run)
        -dispatch(limitMs, args)
        -hostCall(id, name, json)
        -settle(id, ok, text)
        -crash(reason)
    }
    class Engine {
        +instantiate()
    }
    class HostFunctions {
        +log
        +echo
    }
    PluginManager --> PluginEnvironment : "创建与卸载"
    PluginManager --> Engine : "实例化引擎"
    PluginManager --> HostFunctions : "本地应答或转发"
    PluginEnvironment --> Engine : "newRuntime"
```

**图表来源**
- [plugins.ts:1-240](file://src/plugin-host/plugins.ts#L1-L240)
- [environment.ts:240-330](file://src/plugin-host/environment.ts#L240-L330)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)

## 通信接口与调用语义

### 三类通道

Plugin Host 同时面对两个对端：主进程（控制通道）与 Agent Host（MessagePort）。三个通道的消息类型如下表所示。

| 方向 | 消息类型 | 关键字段 | 语义 |
| --- | --- | --- | --- |
| 主进程 → Plugin Host | `plugin-host:init` | `wasmPath`、可选 `socketPath` | 加载引擎并创建服务，只允许一次 |
| 主进程 → Plugin Host | `plugin-host:connect` | 端口在 transfer list 中 | 接入 Agent Host 的 MessagePort |
| 主进程 → Plugin Host | `plugin-host:ping` | `id` | 存活探测 |
| 主进程 → Plugin Host | `plugin-host:shutdown` | 无 | 卸载全部插件并退出 |
| Plugin Host → 主进程 | `plugin-host:ready` | 无 | 引擎就绪 |
| Plugin Host → 主进程 | `plugin-host:pong` | `id` | 回应探测 |
| Plugin Host → 主进程 | `plugin-host:stopped` | 无 | 已完成卸载 |
| Agent Host → Plugin Host | `activate` | `requestId`、`plugin`、`trigger` | 按声明的触发名加载脚本 |
| Agent Host → Plugin Host | `call` | `requestId`、`pluginId`、`name`、`args`、`deadline` | 调用脚本导出的函数 |
| Agent Host → Plugin Host | `event` | `requestId`、`pluginId`、`name`、`payload` | 通知事件监听器 |
| Agent Host → Plugin Host | `hook` | `requestId`、`pluginId`、`name`、`payload`、可选 `deadline` | 收集监听器答案 |
| Agent Host → Plugin Host | `deactivate` | `requestId`、`pluginId` | 卸载环境但保留记录 |
| Agent Host → Plugin Host | `enable` | `requestId`、`pluginId` | 解除禁用 |
| Agent Host → Plugin Host | `restore` | `disabled[]`（`id`、`reason`） | 继承上一个进程的禁用状态 |
| Agent Host → Plugin Host | `function-result` | `callId`、`result` 或 `error` | Host Function 转发的回程 |
| Plugin Host → Agent Host | `answer` | `requestId`、`result` 或 `error` | 每个请求的唯一应答 |
| Plugin Host → Agent Host | `status` | `plugins[]` | 任何插件状态变化时全量推送 |
| Plugin Host → Agent Host | `function-call` | `callId`、`pluginId`、`name`、`args` | 请求 Agent Host 回答宿主函数 |

**本节来源**
- [plugin-host.ts:120-175](file://src/shared/plugin-host.ts#L120-L175)
- [index.ts:20-38](file://src/plugin-host/index.ts#L20-L38)

### `kettu.call` 的完整路径

```mermaid
sequenceDiagram
    participant Script as "插件脚本"
    participant Env as "PluginEnvironment"
    participant Mgr as "PluginManager"
    participant Serve as "servePort"
    participant Agent as "Agent Host"

    Script->>Env: kettu.call(name, args)
    Env->>Env: JSON 编码并校验 1 MiB 上限
    Env->>Mgr: 调用宿主函数
    alt 白名单函数
        Mgr-->>Env: 本地同步返回
    else 其他函数
        Mgr->>Serve: forward(pluginId, name, args)
        Serve->>Agent: function-call(callId)
        Agent-->>Serve: function-result(callId)
        Serve-->>Mgr: resolve 或 reject
        Mgr-->>Env: 结果或错误
    end
    Env->>Script: settle(id, ok, JSON 文本)
    Script->>Script: Promise resolve 或 reject
```

**图表来源**
- [environment.ts:60-160](file://src/plugin-host/environment.ts#L60-L160)
- [start.ts:129-202](file://src/plugin-host/start.ts#L129-L202)
- [plugins.ts:186-200](file://src/plugin-host/plugins.ts#L186-L200)

调用语义中有几个容易被忽略的细节：

- **两段超时**：脚本内部等待答案有一个“答案超时”（默认 30 秒）；宿主转发给 Agent Host 时另有一个“等待上限”，由 `pluginCallWaitMs` 计算。网络类调用若显式要求更长的 `timeoutMs`，等待上限会随之放宽，但最多 65 秒；`remote.inbox.send` 固定为 120 秒。
- **未知函数**：如果名字既不在本地白名单、Agent Host 也不认识，最终以 `unknown_function` 失败。
- **宿主不可达**：端口不存在时，转发立即被拒绝，错误消息为“宿主函数不可达”；连接被替换或关闭时，所有在途转发都会被拒绝，不会永远悬挂。
- **`kettu.on` 只注册不唤醒**：注册监听本身不会加载插件；插件必须先被某个声明过的触发唤醒，随后事件才会送达。

**本节来源**
- [plugin-host.ts:176-189](file://src/shared/plugin-host.ts#L176-L189)
- [start.ts:129-180](file://src/plugin-host/start.ts#L129-L180)
- [environment.ts:60-160](file://src/plugin-host/environment.ts#L60-L160)

### 事件、钩子与“发送前”截止时间

宿主区分两种时间预算：

- **调用预算**（默认 2000 ms）：用于普通调用、事件、计时器和异步回传，允许插件完成一段合理的异步工作。
- **发送前预算**（默认 500 ms）：用于“马上就要发出去”的路径，例如即将发送的消息与即将弹出的权限请求；这类路径不能久等。

对应地，`hook` 默认使用“发送前”预算，只有调用方显式要求 `deadline: 'call'` 时才使用调用预算。这样设计的目的很直接：宁可不等待某个插件的意见，也不能卡住用户正在进行的发送动作。

**本节来源**
- [plugin-host.ts:5-15](file://src/shared/plugin-host.ts#L5-L15)
- [start.ts:60-100](file://src/plugin-host/start.ts#L60-L100)
- [environment.ts:280-330](file://src/plugin-host/environment.ts#L280-L330)

## 安全模型

### 权限：网络与文件

插件脚本没有原生网络或文件能力，它只能请求 Host Function。需要授权的能力（如网络访问、文件读写）在 API 声明中逐条标注所需权限，并在清单中声明后才能使用；否则得到 `permission_denied`。

网络下载类调用返回的是一个**句柄**而不是无限期的正文：句柄只对本插件有效、只可使用一次、有效期 5 分钟，或在插件脚本被卸载时提前失效。这既限制了数据驻留时间，也避免了插件之间互借句柄。文件与存储都在本地，插件之间以命名空间隔离，不存在远端服务参与。

**本节来源**
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)
- [index.d.ts:60-100](file://packages/plugin-api/index.d.ts#L60-L100)
- [plugin-host.ts:88-100](file://src/shared/plugin-host.ts#L88-L100)

### 限额与隔离

| 限额项 | 取值 | 说明 |
| --- | --- | --- |
| 单次进入脚本 | 2000 ms | 调用、事件、计时器、结果回传共用的执行预算 |
| 发送前路径 | 500 ms | 即将发送的消息、即将展示的权限请求 |
| 答案超时 | 30000 ms | 插件等待自身异步完成的总时长 |
| 网络下载默认超时 | 60000 ms | `network.download` 未指定 `timeoutMs` 时 |
| 转发等待上限 | 65000 ms | 网络类调用可放宽的上限 |
| 流式投递等待 | 120000 ms | `remote.inbox.send` 固定等待 |
| 内存上限 | 64 MiB | Runtime 级内存限制 |
| 栈上限 | 256 KiB | 低于引擎自身实例的栈，防止脚本溢出 |
| 单值消息上限 | 1 MiB 字符 | 双向 JSON 文本 |
| `sync.*` 钩子载荷 | 3 MiB 字符 | 用于承载较大的密文 Base64 |
| 脚本大小 | 8 MiB | 超过即拒绝加载 |
| 待决上限 | 256 | 同时存在的计时器与未答宿主调用 |
| 日志单行 | 8 KiB | 超出截断 |
| 崩溃禁用阈值 | 3 次 / 60 秒 | 达到即禁用 |
| 空闲停机 | 30 秒 | 无活跃插件后进程驻留时间 |
| 存活探测 | 15 秒一次，10 秒超时 | 未按时回应则被终止并重启 |

这些数值全部来自共享协议文件，因此主进程、Agent Host 与 Plugin Host 使用同一套口径。

**本节来源**
- [plugin-host.ts:1-40](file://src/shared/plugin-host.ts#L1-L40)

### 崩溃隔离与重启

隔离是分层实现的：

1. **实例隔离**：每个插件一个 QuickJS Runtime，内存与全局对象不共享；一个插件耗尽内存不会影响另一个。
2. **超时隔离**：中断处理器在超过截止时间时打断脚本，环境随即释放；该次请求以 `crashed` 或 `timeout` 失败，但进程继续服务其他插件。
3. **崩溃计数**：60 秒内崩溃 3 次即被禁用。禁用后不再被任何触发唤醒，直到 Agent Host 显式发送 `enable`。
4. **状态继承**：新进程启动时用 `restore` 接收上一个进程的禁用清单，避免重启导致“崩溃插件被自动解禁”。
5. **进程级自愈**：引擎初始化失败直接 `exit(1)`，交由父进程重启；协议还约定了 ping 探测与空闲停机，由进程管理方执行。

```mermaid
flowchart TD
    A["activate 请求"] --> B{"trigger 已声明?"}
    B -->|否| C["not_declared"]
    B -->|是| D{"插件已禁用?"}
    D -->|是| E["disabled"]
    D -->|否| F{"环境已存在?"}
    F -->|是| G["直接返回"]
    F -->|否| H["读取脚本并校验 8 MiB"]
    H --> I["创建 PluginEnvironment"]
    I --> J{"加载抛错?"}
    J -->|是| K["failed 或 crashed"]
    J -->|否| L["state = active"]
    L --> M{"运行中超过时限或内存?"}
    M -->|否| N["正常应答"]
    M -->|是| O["释放环境并记录崩溃"]
    O --> P{"窗口内达到 3 次?"}
    P -->|是| Q["state = disabled"]
    P -->|否| R["state = idle，可再次唤醒"]
```

**图表来源**
- [plugins.ts:60-140](file://src/plugin-host/plugins.ts#L60-L140)
- [plugins.ts:217-240](file://src/plugin-host/plugins.ts#L217-L240)
- [environment.ts:480-530](file://src/plugin-host/environment.ts#L480-L530)
- [plugin-host.ts:25-40](file://src/shared/plugin-host.ts#L25-L40)

### 边界说明

- 插件只能看到 `PluginStatus` 中的元信息，看不到会话内容；API 中会话信息类型明确排除了“会话里说过什么”。
- 插件之间的存储、句柄、权限互不共享；卸载插件会使其下载句柄失效。
- 与投资相关的场景：插件产生的研究类输出为辅助信息，**不构成投资建议**。

**本节来源**
- [index.d.ts:1-40](file://packages/plugin-api/index.d.ts#L1-L40)
- [index.d.ts:60-100](file://packages/plugin-api/index.d.ts#L60-L100)

## 界面入口与插件贡献

界面层由渲染进程承担，宿主只提供能力与状态。二者的分工可以概括为“状态驱动列表、声明驱动表单、贡献驱动入口”。

### 设置页的插件列表与权限同意

- 列表的数据源是宿主推送的 `status` 消息：每一项包含 `id`、`state`、窗口内崩溃次数与最近原因。因此“已启用/已加载/已禁用”在界面上是一致且实时的。
- 禁用插件在列表中应呈现“因崩溃过多被禁用”的原因，并提供“启用”动作，对应 `enable` 请求。
- 权限同意是安装与启用流程中的显式步骤：界面展示清单声明的权限，用户同意后才允许相关调用通过；不同意时，插件仍可加载，但受限调用会以 `permission_denied` 失败，错误信息会点明缺失的权限。

**本节来源**
- [plugin-host.ts:100-125](file://src/shared/plugin-host.ts#L100-L125)
- [start.ts:60-100](file://src/plugin-host/start.ts#L60-L100)
- [index.d.ts:1-10](file://packages/plugin-api/index.d.ts#L1-L10)

### 插件设置表单

设置表单由清单中的设置 schema 描述，界面据此渲染字段与默认值，并把用户的选择持久化到该插件自己的存储命名空间。这一过程不需要插件脚本参与渲染，因此即使插件处于 `idle`，设置页也能正常展示与编辑。

**本节来源**
- [plugin-host.ts:42-72](file://src/shared/plugin-host.ts#L42-L72)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)

### 插件视图与侧边面板

插件视图与侧边面板是清单声明的界面贡献，在渲染进程中呈现。面板 id 同时可以作为激活触发：当用户首次打开某个面板时，宿主以对应 id 作为 `trigger` 唤醒插件，插件脚本加载后再通过 Host Function 获取所需数据。这样“打开面板”与“脚本加载”是同一套机制，不需要额外的加载入口。

**本节来源**
- [plugin-host.ts:42-60](file://src/shared/plugin-host.ts#L42-L60)
- [plugins.ts:60-80](file://src/plugin-host/plugins.ts#L60-L80)

### 斜杠命令与主题

- **斜杠命令**：命令名属于激活声明的一部分（`activation` 的注释明确列出“事件名、命令名、面板 id”），因此命令被触发时同样走 `activate`，命令处理函数由脚本的导出提供。
- **主题**：作为界面资源类贡献，由渲染进程加载与应用；主题本身不需要脚本常驻，插件脚本只负责提供或声明资源。
- 两者共同体现了“贡献即声明”的原则：界面只承认清单里写过的东西，未声明的命令无法唤起插件，未声明的面板不会出现在插件入口中。

**本节来源**
- [plugin-host.ts:42-60](file://src/shared/plugin-host.ts#L42-L60)
- [index.d.ts](file://packages/plugin-api/index.d.ts)

## 排障指南

### 错误码速查

| 错误码 | 典型触发 | 处置建议 |
| --- | --- | --- |
| `invalid` | 请求结构不合法、插件 id 或脚本描述非法 | 检查调用方参数与清单，确认 id 符合命名规则 |
| `not_declared` | 触发名不在 `activation` 中 | 在清单中补充事件名、命令名或面板 id |
| `not_active` | 插件尚未被唤醒，或加载中被卸载 | 先发送匹配的 `activate`，或检查是否发生并发卸载 |
| `disabled` | 崩溃次数达到阈值 | 修复超时或内存问题后发送 `enable` |
| `crashed` | 本次请求中越过时限或内存上限 | 检查同步死循环、超大对象构造、递归深度 |
| `timeout` | 在答案超时内未回传 | 检查未完成的 Promise、遗漏的宿主调用回程 |
| `too_large` | 参数、返回值或脚本超过上限 | 拆分数据、改用下载句柄、压缩后再传 |
| `unknown_function` | 名字不在本地白名单也不在 Agent Host 清单 | 核对 API 名称与版本，确认能力已实现 |
| `permission_denied` | 未声明或未同意所需权限 | 在清单声明权限，并在设置页完成同意 |
| `unavailable` | Plugin Host 未运行 | 检查进程是否启动、是否被终止后等待重启 |
| `failed` | 插件自身代码抛错、脚本无法读取 | 查看 `plugin:{id}` 前缀日志定位具体错误 |

**本节来源**
- [plugin-host.ts:88-100](file://src/shared/plugin-host.ts#L88-L100)
- [plugins.ts:186-215](file://src/plugin-host/plugins.ts#L186-L215)

### 插件加载失败

依次排查四个环节：

1. **脚本可读性**：读取失败会以 `failed` 返回，消息包含底层原因；确认 `scriptPath` 指向真实存在的文件。
2. **脚本体积**：超过 8 MiB 直接 `too_large`，需要拆分或精简打包产物。
3. **脚本首次执行**：加载阶段抛错会返回 `failed`；如果加载阶段就耗尽时间或内存，则返回 `crashed`。两者的区别在于环境是否已被释放。
4. **加载期间被卸载**：若加载尚未完成插件就被停用或连接被替换，会得到 `not_active`。这属于预期行为，重新激活即可。

宿主在加载成功时会写入一条 `Loaded` 日志；日志前缀统一为 `plugin:{插件 id}`，便于按插件过滤。

**本节来源**
- [plugins.ts:186-215](file://src/plugin-host/plugins.ts#L186-L215)
- [start.ts:210-240](file://src/plugin-host/start.ts#L210-L240)

### 权限被拒

- 如果错误是 `permission_denied`：确认清单已声明该权限，并确认用户已在设置页同意。插件无法自行授予权限。
- 如果错误是 `unknown_function`：这不是权限问题，而是名称根本不存在；核对 API 文档与版本 1 的可用调用。
- 如果错误是 `unavailable`：说明 Plugin Host 未在运行，与权限无关；等待进程重启或检查启动日志。

**本节来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugin-host.ts:88-100](file://src/shared/plugin-host.ts#L88-L100)

### 调用超时

两类超时需要区分：

- **脚本内部答案超时**（默认 30 秒）：宿主记录一条 warn 日志 `"name" did not answer within X ms`，并以 `timeout` 拒绝。常见原因是监听器返回了一个永不完成的 Promise，或在等待一个未回程的宿主调用。
- **转发等待上限**：由 `pluginCallWaitMs` 依据函数名与参数计算。网络调用如果声明了较长的 `timeoutMs`，等待上限会相应放宽（最多 65 秒）；`remote.inbox.send` 固定 120 秒。超过上限时报“未应答”，并清理对应转发记录。

实践建议：不要在钩子里做长耗时网络请求；把重活放到事件或普通调用中；给网络调用显式设置合理的 `timeoutMs`。

**本节来源**
- [environment.ts:280-330](file://src/plugin-host/environment.ts#L280-L330)
- [plugin-host.ts:176-189](file://src/shared/plugin-host.ts#L176-L189)

### 视图白屏

白屏通常不是渲染框架的问题，而是插件侧链路断在了前面。按顺序检查：

1. **状态是否为 `disabled`**：崩溃过多会直接禁用，面板因此没有数据。查看 `reason` 与日志中的“ran past its time limit / used too much memory”记录。
2. **面板触发是否声明**：面板 id 必须出现在 `activation` 中，否则打开面板不会加载脚本，界面拿不到数据。
3. **权限是否缺失**：视图初始化所需的调用若返回 `permission_denied`，界面可能停留在空态。
4. **回传是否过大**：超过 1 MiB 的结果会被 `too_large` 拒绝；应改用下载句柄或分页获取。
5. **脚本是否加载失败**：加载失败时环境不存在，任何调用都会是 `not_active` 或 `failed`。

**本节来源**
- [plugins.ts:217-240](file://src/plugin-host/plugins.ts#L217-L240)
- [environment.ts:380-430](file://src/plugin-host/environment.ts#L380-L430)
- [plugin-host.ts:42-60](file://src/shared/plugin-host.ts#L42-L60)

## 子篇指引与结语

本页是插件系统的总章，负责把“进程、沙箱、权限、协议、安全、界面入口、排障”串成一张完整的图。两处细节请分别参阅子篇：

- **子篇一：插件开发与 Plugin API 参考**。面向插件作者，逐条说明版本 1 的调用、事件、权限标注、清单写法与示例插件。权威来源为 [README.md](file://packages/plugin-api/README.md)、[index.d.ts](file://packages/plugin-api/index.d.ts)、[plugin.json](file://packages/plugin-api/sample/plugin.json) 与 [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)。
- **子篇二：Plugin Host 进程、沙箱与生命周期实现**。面向维护者，深入入口适配、控制通道、引擎实例化、脚本环境与崩溃策略。权威来源为 [index.ts](file://src/plugin-host/index.ts)、[start.ts](file://src/plugin-host/start.ts)、[engine.ts](file://src/plugin-host/engine.ts)、[environment.ts](file://src/plugin-host/environment.ts)、[plugins.ts](file://src/plugin-host/plugins.ts)、[host-functions.ts](file://src/plugin-host/host-functions.ts) 与 [plugin-host.ts](file://src/shared/plugin-host.ts)。

归纳三条设计主线：

1. **能力最小化**：脚本能看到的只有 `kettu`、`console`、计时器与模块导出；宿主只暴露五个“数字与字符串”参数的原生函数，其余一切能力都须经白名单申请。
2. **失败可隔离、可恢复**：每次进入脚本都有预算，越界即释放环境；崩溃计数达到阈值后禁用，且跨进程重启继承禁用状态，避免反复拖垮应用。
3. **契约稳定**：协议、限额与错误码集中在共享模块，版本 1 只增不改。插件、宿主与界面因此可以独立演进，而不破坏彼此。

插件产生的任何研究类输出均为辅助信息，不构成投资建议。

**本节来源**
- [plugin-host.ts:1-189](file://src/shared/plugin-host.ts#L1-L189)
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [environment.ts:1-562](file://src/plugin-host/environment.ts#L1-L562)