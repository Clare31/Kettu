# Plugin Host（src/plugin-host）

<cite>
**本文引用文件**
- [engine.ts](file://src/plugin-host/engine.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [index.ts](file://src/plugin-host/index.ts)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugins.test.ts](file://src/plugin-host/plugins.test.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [call.ts](file://src/agent-host/plugin-runtime/call.ts)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [README.md](file://packages/plugin-api/README.md)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [最小插件完整调用链](#最小插件完整调用链)
7. [安全与性能注意事项](#安全与性能注意事项)
8. [依赖分析](#依赖分析)
9. [故障排查指南](#故障排查指南)
10. [结论](#结论)
11. [附录：常量与协议速查](#附录常量与协议速查)

## 简介

Plugin Host 是 Kettu 中一个**独立的 Electron 工具进程（Utility Process）**，只做一件事：在自己的进程里执行插件脚本。脚本运行在 **QuickJS（编译为 WebAssembly）** 沙箱中，每个插件拥有独立的引擎实例与线性内存。插件进程不与页面直接相连，也不把页面或主进程当作脚本执行请求的可信来源：页面无法连接它；主进程只能通过受限的控制消息（初始化、心跳、关闭）与它对话；插件的激活、调用、事件、钩子等请求必须经 **Agent Host 的 MessagePort** 送达，并逐条做形状校验。

该进程的职责边界非常清晰：

- **执行脚本**：加载插件的一个打包 JavaScript 文件，运行脚本顶层代码，并按需调用脚本导出的函数或监听器。
- **隔离能力**：脚本只能看到 `kettu`、`console`、`setTimeout`、`clearTimeout`、`module`、`exports`；没有 `require`、`fs`、`process`、`fetch`、`Buffer`、`WebAssembly` 等宿主能力。
- **受控跨界**：脚本与宿主之间的每个值都以 JSON 文本跨界，且有大小上限；每次进入脚本都有截止时间。
- **不拥有业务能力**：工具、设置、存储、网络下载、事件、视图、Bot 通道等能力不在插件进程内实现，而是由 Agent Host 的插件 API 白名单应答；插件进程只保留极少数本地宿主函数，其余按名称转发。
- **崩溃隔离与恢复**：单个插件超时或内存超限只会销毁该插件的环境，其他插件不受影响；崩溃次数在窗口内达到上限后插件被禁用，直到被重新启用。

**本节源码**
- [plugin-host.ts:1-8](file://src/shared/plugin-host.ts#L1-L8)
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [environment.ts:1-15](file://src/plugin-host/environment.ts#L1-L15)

## 项目结构

`src/plugin-host` 只有 7 个文件，但层次分明：入口、服务编排、插件管理器、沙箱环境、脚本引擎、宿主函数，以及一组覆盖隔离、限额与崩溃语义的测试。

```mermaid
flowchart TB
    Index["index.ts<br/>Electron 工具进程入口"] --> Start["start.ts<br/>控制通道、服务与端口"]
    Start --> Plugins["plugins.ts<br/>PluginManager 插件管理器"]
    Plugins --> Env["environment.ts<br/>单个插件的沙箱环境"]
    Env --> Engine["engine.ts<br/>QuickJS WebAssembly 引擎"]
    Start --> HostFunctions["host-functions.ts<br/>本地宿主函数白名单"]
    Plugins --> HostFunctions
    Index --> Shared["shared/plugin-host.ts<br/>协议、常量、错误码"]
    Start --> Shared
    Plugins --> Shared
    Env --> Shared
    Tests["plugins.test.ts<br/>隔离与限额测试"] --> Plugins
    Tests --> Engine
    Tests --> HostFunctions
```

**图表源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:1-19](file://src/plugin-host/start.ts#L1-L19)
- [plugins.ts:1-19](file://src/plugin-host/plugins.ts#L1-L19)
- [environment.ts:1-22](file://src/plugin-host/environment.ts#L1-L22)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.test.ts:1-30](file://src/plugin-host/plugins.test.ts#L1-L30)

各文件职责如下：

| 文件 | 职责 | 关键点 |
| --- | --- | --- |
| `index.ts` | 工具进程入口 | 唯一使用 Electron 的文件；适配父端口与 Agent Host 的 `MessagePort`；启动日志与调试检查器 |
| `start.ts` | 服务编排 | 校验 Agent 消息、应答请求、转发宿主函数调用、处理初始化/心跳/关闭、端口替换 |
| `plugins.ts` | 插件生命周期 | 按激活条件加载、调用、事件/钩子、卸载、崩溃计数、禁用与恢复 |
| `environment.ts` | 单插件沙箱 | 创建 QuickJS 运行时、注入 5 个原生函数、安装 `kettu`/`console`/定时器、截止时间与内存约束、结果序列化 |
| `engine.ts` | 引擎装配 | 进程内只编译一次 WASM；每个插件实例化一个独立 QuickJS 模块 |
| `host-functions.ts` | 本地宿主函数 | 仅 `log` 与 `echo`；未命中的名称转发给 Agent Host |
| `plugins.test.ts` | 行为测试 | 验证沙箱暴露面、激活条件、调用/事件/定时器、超时/内存、崩溃禁用与恢复 |

**本节源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:1-19](file://src/plugin-host/start.ts#L1-L19)
- [plugins.ts:1-19](file://src/plugin-host/plugins.ts#L1-L19)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)

## 核心组件

### 1. 引擎：进程内编译一次，插件间实例隔离

`engine.ts` 把 QuickJS 的 WebAssembly 字节编译成一个模块，然后暴露 `instantiate()`。`loadEngine` 只做一次 `WebAssembly.compile`，之后每个插件调用 `instantiate()` 都会得到**全新的 QuickJS 模块实例**，因而拥有独立的线性内存。该文件还显式声明了 Node 类型中缺失的 `WebAssembly` 全局，避免类型层面的裸引用。

**本节源码**
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)

### 2. 环境：一个插件一个沙箱

`environment.ts` 是安全边界的核心。`PluginEnvironment.create` 会：

1. 从引擎实例化一个新的运行时；
2. 设置内存上限与最大栈；
3. 创建上下文；
4. 安装中断处理器（用于截止时间）；
5. 在引擎内注入 5 个只接受数字与字符串的原生函数；
6. 在引擎内执行引导脚本（bootstrap），得到唯一的入口函数；
7. 在同一个截止时间内执行插件源码；
8. 任一步失败就销毁环境并抛出带错误码的请求错误。

脚本最终能看到的全局对象只有 `kettu`、`console`、`setTimeout`、`clearTimeout`、`module`、`exports`；原生函数对象在引导完成后即被释放，不会残留在脚本的全局对象上。

**本节源码**
- [environment.ts:272-314](file://src/plugin-host/environment.ts#L272-L314)
- [environment.ts:61-233](file://src/plugin-host/environment.ts#L61-L233)

### 3. 插件管理器：加载、启动、停止与崩溃恢复

`PluginManager` 维护 `id → Entry` 的映射。每个 `Entry` 记录：

- 当前环境（或空）；
- 正在进行的加载 Promise（防止重复加载）；
- `generation`：每次卸载或崩溃递增，用来丢弃“加载途中已被卸载”的旧结果；
- 崩溃时间戳列表；
- 最后一次崩溃原因；
- 是否被禁用。

`activate` 只有在触发字符串出现在插件清单声明的激活列表中时才加载；`call`、`event`、`hook` 要求插件已经处于活跃状态；`deactivate` 卸载但保留记录；`enable` 清除禁用状态；`restore` 恢复此前已禁用的插件；`clear` 在 Agent Host 更换或消失时彻底清空。

**本节源码**
- [plugins.ts:21-56](file://src/plugin-host/plugins.ts#L21-L56)
- [plugins.ts:58-122](file://src/plugin-host/plugins.ts#L58-L122)
- [plugins.ts:124-171](file://src/plugin-host/plugins.ts#L124-L171)
- [plugins.ts:173-211](file://src/plugin-host/plugins.ts#L173-L211)
- [plugins.ts:213-240](file://src/plugin-host/plugins.ts#L213-L240)

### 4. 本地宿主函数：只有两个自有键

`host-functions.ts` 导出的 `HOST_FUNCTIONS` 是一个冻结对象，只有：

- `log`：把脚本传入的文本写入插件日志；非字符串值先做 JSON 序列化；
- `echo`：原样返回第一个参数（缺省为 `null`）。

这个对象就是“本地白名单”的全部。管理器在调用宿主函数时先判断名称是否为该对象的自有键：命中则在插件进程内回答；未命中则携带插件 id、名称和参数转发给 Agent Host。换句话说，**工具、设置、存储、下载、事件、视图、Bot 通道等能力并不在 `src/plugin-host` 内实现**，而是 Agent Host 侧插件 API 白名单的职责；插件进程只负责把调用安全地送出去。

**本节源码**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:189-198](file://src/plugin-host/plugins.ts#L189-L198)

## 架构总览

Plugin Host 位于主进程与 Agent Host 之间，但只与 Agent Host 建立“插件请求”通道。主进程持有控制通道，Agent Host 持有插件调用通道；页面不参与直接通信。

```mermaid
graph TB
    subgraph MainSide["主进程与页面"]
        MainControl["parentPort 控制通道<br/>init / ping / shutdown"]
        AgentHost["Agent Host"]
        Renderer["页面渲染进程"]
    end

    subgraph PluginHostProcess["Plugin Host 工具进程"]
        Entry["index.ts<br/>端口适配"]
        Service["start.ts<br/>服务与请求分发"]
        Manager["plugins.ts<br/>PluginManager"]
        EnvA["插件 A 的 QuickJS 实例"]
        EnvB["插件 B 的 QuickJS 实例"]
        LocalFns["HOST_FUNCTIONS<br/>log / echo"]
        Proto["shared/plugin-host.ts<br/>消息类型与限额"]
    end

    MainControl -->|"plugin-host:init / ping / shutdown"| Entry
    Entry -->|"ready / pong / stopped"| MainControl
    AgentHost -->|"activate / call / event / hook / deactivate / enable / restore"| Service
    Service -->|"answer / status / function-call"| AgentHost
    Renderer -.->|"不直接连接插件进程"| PluginHostProcess
    Service --> Manager
    Manager --> EnvA
    Manager --> EnvB
    EnvA --> LocalFns
    EnvB --> LocalFns
    EnvA -->|"未命中本地白名单"| Service
    EnvB -->|"未命中本地白名单"| Service
    Service --> Proto
    Manager --> Proto
    EnvA --> Proto
```

**图表源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:21-126](file://src/plugin-host/start.ts#L21-L126)
- [start.ts:141-206](file://src/plugin-host/start.ts#L141-L206)
- [plugins.ts:50-171](file://src/plugin-host/plugins.ts#L50-L171)
- [environment.ts:248-314](file://src/plugin-host/environment.ts#L248-L314)
- [plugin-host.ts:132-189](file://src/shared/plugin-host.ts#L132-L189)

这个架构有三个重要含义：

1. **页面不可直达**：插件脚本永远不在渲染进程执行，渲染进程也不能向插件进程发消息。
2. **主进程只做控制**：主进程通过 `parentPort` 发送初始化、心跳与关闭；插件调用必须由 Agent Host 通过专用端口送达。
3. **能力在边界外**：真正的文件、网络、设置、存储、Bot 等能力由 Agent Host 实现，并受权限检查；插件进程只负责执行与隔离。

**本节源码**
- [index.ts:12-38](file://src/plugin-host/index.ts#L12-L38)
- [start.ts:208-255](file://src/plugin-host/start.ts#L208-L255)

## 详细组件分析

### engine.ts：一次编译、多次实例化

`loadEngine(wasm)` 接收引擎的 WebAssembly 字节，先编译为模块，再用变体构造器包装，返回一个只包含 `instantiate()` 的对象。每个插件在创建环境时调用一次 `instantiate()`，因此：

- WASM 编译成本由整个进程分摊一次；
- 每个插件的运行时、上下文与内存彼此独立；
- 某个插件的内存增长不会侵占另一个插件的线性内存。

该文件不依赖 Electron，也不依赖插件管理器，便于在测试中直接加载。

**本节源码**
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [plugins.test.ts:12-23](file://src/plugin-host/plugins.test.ts#L12-L23)

### environment.ts：沙箱的创建、进入与销毁

#### 创建流程

创建环境时按顺序完成以下动作：

1. 合并默认限额与调用方覆盖的限额；
2. 实例化引擎并创建运行时；
3. 设置内存上限与最大栈；
4. 创建上下文；
5. 安装中断处理器：当中断发生时，检查当前环境是否已超过截止时间；
6. 创建原生对象，注入 `call`、`settle`、`timer`、`clearTimer`、`log` 五个函数；
7. 执行引导脚本，得到入口函数；
8. 释放引导函数与原生对象句柄；
9. 构造环境对象并登记为“当前环境”；
10. 在调用截止时间内执行插件源码；
11. 如果执行失败，判断是崩溃还是普通加载失败，销毁环境后抛出错误。

这些原生函数只接受数字与字符串：`call` 接收调用 id、名称、参数 JSON；`settle` 接收 id、成功标志、结果 JSON；定时器接收 id 与毫秒数；日志接收级别与文本。脚本无法通过它们拿到任何宿主对象引用。

**本节源码**
- [environment.ts:272-314](file://src/plugin-host/environment.ts#L272-L314)
- [environment.ts:24-59](file://src/plugin-host/environment.ts#L24-L59)

#### 引导脚本（bootstrap）构建的脚本世界

引导脚本在插件源码之前运行，负责把宿主函数包装成脚本可用的 API：

- `module` 与 `exports`：脚本顶层的导出入口；
- `console`：冻结对象，`log`/`info` 映射到 info，`warn`/`error`/`debug` 分别映射；参数格式化后交给原生日志函数；
- `kettu.call(name, ...args)`：为每次调用分配递增 id，保存 resolve/reject，把参数序列化为 JSON 后交给原生 `call`；如果原生调用立即抛错，则删除挂起项并 reject；
- `kettu.on(name, listener)`：校验监听器必须是函数；按事件名维护监听器集合；返回取消订阅函数；
- `setTimeout` / `clearTimeout`：校验回调、分配 id、把毫秒数交给原生定时器；返回 id；清除时同时删除脚本侧记录并通知原生侧；
- 入口函数：接收 `kind` 与至多三个附加参数，按 `result`、`timer`、`event`、`hook`、`call` 分支处理。

其中 `kettu.call` 与 `kettu.on` 是脚本唯一的能力入口；`kettu` 与 `console` 都被冻结，脚本不能替换方法。

**本节源码**
- [environment.ts:61-233](file://src/plugin-host/environment.ts#L61-L233)

#### 入口函数的五个分支

| 分支 | 触发来源 | 行为 |
| --- | --- | --- |
| `result` | 宿主函数有了答案 | 按 id 找到挂起的 `kettu.call`，成功则 `JSON.parse` 后 resolve，失败则用错误文本 reject |
| `timer` | 宿主定时器到期 | 找到脚本侧回调并执行；执行前删除定时器记录 |
| `event` | 宿主投递事件 | 逐个调用监听器；监听器抛错记录错误日志；返回 Promise 的监听器若 reject 也记录日志 |
| `hook` | 宿主调用可应答事件 | 收集所有监听器的返回值或 Promise 结果；用 `Promise.allSettled` 汇总；把答案数组与错误数组一起序列化后回传；最多保留 5 条错误，每条截断到 500 字符 |
| `call` | 宿主调用脚本导出函数 | 从 `module.exports` 的自有属性中取函数；非函数则回传失败；执行函数并等待其结果；结果序列化后回传；执行或序列化失败则回传错误 |

`hook` 分支的回传失败会先尝试把错误告诉宿主；如果错误结果本身也无法序列化，则通过原生 `settle` 发送失败。内存耗尽不会被当作普通监听器错误吞掉，而是重新抛出，让环境按崩溃处理。

**本节源码**
- [environment.ts:145-230](file://src/plugin-host/environment.ts#L145-L230)
- [environment.ts:57-59](file://src/plugin-host/environment.ts#L57-L59)

#### 请求、事件与超时

`call` 与 `hook` 都走 `request`：

- 已销毁的环境直接拒绝，错误码为 `crashed`；
- 序列化参数时按限额检查长度；`sync.*` 钩子允许更大的消息上限（3 MiB），以承载密文 Base64 与元数据；
- 根据 `quick` 选择等待答案的时长：`before-send` 使用 500 ms 的短等待，其他使用 30 秒；
- 为请求设置定时器；超时后删除挂起项、记录警告并拒绝，错误码为 `timeout`；
- 通过 `dispatch` 进入脚本，入口执行失败时立即用 `failed` 拒绝。

`event` 是单向投递：进入脚本执行监听器，若入口失败则抛出 `crashed` 或 `failed`。`hook` 与 `call` 的区别在于它把“答案数组 + 错误数组”作为返回值，而不是单个值。

**本节源码**
- [environment.ts:316-383](file://src/plugin-host/environment.ts#L316-L383)
- [plugin-host.ts:10-20](file://src/shared/plugin-host.ts#L10-L20)

#### 截止时间、内存与错误隔离

每次进入脚本（调用、事件、钩子、定时器回调、结果投递、加载源码）都经过 `enter`：

1. 若环境已销毁，返回“插件已停止”；
2. 重置中断标志；
3. 记录截止时间 = 当前时间 + 限额；
4. 执行入口；
5. 执行运行时挂起的 Promise 作业（微任务），仍在同一个截止时间内；
6. 恢复无限截止时间；
7. 如果中断处理器触发，销毁环境并上报 `deadline` 崩溃；
8. 如果检测到内存耗尽，销毁环境并上报 `memory` 崩溃；
9. 否则返回错误文本或 `null`。

内存耗尽有两种识别路径：引擎在接收参数时直接抛出（通常意味着内存已满），或脚本抛出的错误文本等于 `InternalError: out of memory`。一旦确认，整个环境被销毁，但只影响该插件。

销毁时：

- 标记已销毁，防止重入；
- 清除所有宿主定时器；
- 对所有未完成的调用以 `crashed` 拒绝；
- 依次释放入口函数、上下文、运行时；
- 释放失败只记录 debug 日志，因为引擎实例会随进程或插件一起丢弃。

**本节源码**
- [environment.ts:403-465](file://src/plugin-host/environment.ts#L403-L465)
- [environment.ts:377-401](file://src/plugin-host/environment.ts#L377-L401)
- [environment.ts:467-488](file://src/plugin-host/environment.ts#L467-L488)

```mermaid
flowchart TD
    Enter["进入脚本：call / event / hook / timer / result / 加载"] --> Deadline["设置 deadline = now + limitMs"]
    Deadline --> Run["执行入口函数"]
    Run --> Jobs["执行挂起的 Promise 作业"]
    Jobs --> Interrupted{"中断处理器触发？"}
    Interrupted -->|"是"| CrashDeadline["销毁环境并上报 deadline"]
    Interrupted -->|"否"| Memory{"检测到内存耗尽？"}
    Memory -->|"是"| CrashMemory["销毁环境并上报 memory"]
    Memory -->|"否"| Result["返回错误文本或 null"]
    CrashDeadline --> Crashed["当前请求以 crashed 结束"]
    CrashMemory --> Crashed
    Result --> Ok["正常结果或 failed"]
```

**图表源码**
- [environment.ts:433-465](file://src/plugin-host/environment.ts#L433-L465)
- [environment.ts:403-407](file://src/plugin-host/environment.ts#L403-L407)

#### 宿主函数调用的落地

脚本调用 `kettu.call` 后，原生侧 `hostCall` 执行：

1. 检查未完成的宿主调用数量是否达到上限（默认 256）；
2. 检查参数 JSON 长度是否超过 1 MiB；
3. 解析 JSON，并要求结果必须是数组；
4. 增加未完成计数；
5. 异步调用 `options.callHost(name, args)`；
6. 成功时把结果序列化为 JSON；失败时取错误文本；
7. 通过 `dispatch` 把 `result` 投递回脚本；
8. 投递失败只记录错误日志，避免把宿主异常抛进引擎。

如果结果无法 JSON 序列化（例如循环引用或 BigInt），`encode` 会抛出错误，最终以失败答案回到脚本；如果结果超过大小上限，则同样失败。`settle` 在收到脚本的答案后还会再次检查长度并 `JSON.parse`，解析失败会以“答案不是 JSON”拒绝。

**本节源码**
- [environment.ts:501-534](file://src/plugin-host/environment.ts#L501-L534)
- [environment.ts:409-415](file://src/plugin-host/environment.ts#L409-L415)

#### 定时器与日志

定时器在宿主侧维护独立映射：

- 定时器数量达到上限（256）时拒绝创建；
- 延迟被限制在 1 毫秒到 `2^31 - 1` 毫秒之间，非有限数按 0 处理后抬到 1；
- 到期后删除记录并通过入口函数执行脚本回调；
- 清除时同时清理宿主定时器与记录。

日志级别只接受 `debug`、`info`、`warn`、`error`，其他级别按 info 处理；单行过长时截断并追加省略号。

**本节源码**
- [environment.ts:536-562](file://src/plugin-host/environment.ts#L536-L562)

### plugins.ts：插件的加载、启动、停止与崩溃恢复

#### 激活条件

`activate` 首先检查触发字符串是否在 `plugin.activation` 中；不在则抛出 `not_declared`。随后：

- 若条目已禁用，抛出 `disabled`；
- 若环境已存在，直接返回（幂等）；
- 否则复用或创建正在加载的 Promise，实现单飞加载；
- 等待加载完成。

加载完成后，管理器检查 `generation` 是否仍是加载开始时的值，以及是否在加载途中被禁用；如果不一致，销毁新环境并抛出 `not_active`，避免“卸载后又被旧加载复活”。

**本节源码**
- [plugins.ts:58-70](file://src/plugin-host/plugins.ts#L58-L70)
- [plugins.ts:173-211](file://src/plugin-host/plugins.ts#L173-L211)

#### 加载过程

加载过程包括：

1. 读取脚本文本；读取失败抛出 `failed`；
2. 检查脚本字节数是否超过 8 MiB，超过则抛出 `too_large`；
3. 创建 `PluginEnvironment`，并把宿主函数解析器传入：
   - 如果名称是 `HOST_FUNCTIONS` 的自有键，直接在插件进程内执行；
   - 否则调用 `forward(pluginId, name, args)` 交给 Agent Host；
4. 记录 `Loaded` 日志；
5. 广播状态变化。

任何创建失败都会先写错误日志再抛出，Agent Host 会把错误码与消息转成应答。

**本节源码**
- [plugins.ts:173-211](file://src/plugin-host/plugins.ts#L173-L211)

#### 崩溃计数与禁用

崩溃回调 `crashed` 做以下事情：

1. 递增 `generation`，让任何在途加载失效；
2. 清空当前环境；
3. 记录崩溃原因（`deadline` 或 `memory`）；
4. 只保留崩溃窗口（60 秒）内的旧记录，再追加当前时间；
5. 如果窗口内崩溃次数达到 3 次，标记禁用并写错误日志；
6. 否则只记录“已停止”的错误日志；
7. 广播状态。

状态查询会实时过滤窗口外的崩溃记录，因此“一分钟内 3 次”是滑动窗口语义，而不是累计次数。

**本节源码**
- [plugins.ts:213-240](file://src/plugin-host/plugins.ts#L213-L240)
- [plugin-host.ts:24-27](file://src/shared/plugin-host.ts#L24-L27)

#### 停止、启用与恢复

- `deactivate`：卸载环境，但保留条目与崩溃历史；
- `enable`：清除禁用标志、崩溃列表和原因，使插件可再次被激活；
- `restore`：接收 Agent Host 在进程重启后送来的“此前已禁用”列表，把对应条目卸载并标记禁用，防止重启把本应禁用的插件重新启用；
- `clear`：卸载所有插件并清空映射，用于 Agent Host 端口更换或断开。

**本节源码**
- [plugins.ts:93-138](file://src/plugin-host/plugins.ts#L93-L138)

### host-functions.ts 与两层白名单

#### 第一层：插件进程内的自有键

`HOST_FUNCTIONS` 只有 `log` 与 `echo`。命中时：

- `log` 把文本按 info 写入插件日志，非字符串先 JSON 序列化；
- `echo` 返回参数本身或 `null`。

这两个函数不访问文件、网络、设置或其他插件数据，因此可以在插件进程内安全回答。名称判断使用自有属性检查，避免原型链上的名称被误认为白名单函数。

**本节源码**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:192-195](file://src/plugin-host/plugins.ts#L192-L195)

#### 第二层：Agent Host 的插件 API 白名单

未命中本地键的名称会以 `function-call` 消息转发给 Agent Host。Agent Host 侧的插件 API 是一个冻结的调用表，每个调用声明所需权限，并在执行前检查调用方插件是否获得了该权限。调用表包括：

- `api.version`、`app.locale`、`app.colorMode`、`random.bytes` 等无权限调用；
- `network.fetch`、`network.download` 与 WebSocket 调用，需要 `network` 类权限；
- `requests.answer`，用于中继可应答请求；
- 会话相关调用；
- `bots.list`、`bots.inbound`、`bots.channelStatus`、`bots.credentials`，统一需要 `bots.bridge` 权限；
- `connector.session`，需要 `kettu.connector` 权限；
- `ownCalls` 提供的插件自身调用（设置、存储等）。

这套表就是文档中所说的“工具、设置、存储、下载、事件、视图、Bot 通道”能力的真正宿主落点。需要特别区分：

| 能力 | 在宿主侧的落点 | 权限 | 关键行为 |
| --- | --- | --- | --- |
| 工具 | 脚本导出的同名函数 + Agent Host 的工具集成 | `tools` | 清单列出工具名、描述与参数；Agent 调用时经 `PluginManager.call` 进入脚本；脚本抛错、崩溃或超时都会作为工具错误返回给 Agent |
| 设置 | 插件 API 的 `ownCalls`（`settings.get`、`settings.secret`） | 无 | 清单声明开关、选项、短文本与密钥；密钥存放在系统钥匙串；变更通过 `settings.changed` 事件通知 |
| 存储 | 插件 API 的 `ownCalls`（`storage.get`、`storage.set`、`storage.delete`、`storage.keys`） | 无 | 每个插件独立的 JSON 存储，上限 256 KB、1,000 个键；插件移除时一并删除 |
| 下载 | `network.download` | `network` | 正文保存在宿主，脚本得到一次性文件句柄；句柄 5 分钟内有效，最多 10 个文件、合计 64 MB |
| 事件 | 共享事件列表 + Agent Host 的 `event` / `hook` 消息 | 视事件而定 | `app.locale`、`app.colorMode`、`settings.changed` 等；钩子监听器需在 500 ms 内应答，否则被跳过 |
| 视图 | `view.data`、`view.action` 钩子 | 无 | 脚本只提供数据，由 Kettu 用自身组件绘制；数据由宿主校验；视图请求的等待上限为 30 秒 |
| Bot 通道 | `bots.*` 与 `requests.answer` | `bots.bridge` / `requests.answer` | 机器人消息入站、通道状态、凭据读取与可应答请求中继 |

这里的“工具”不是脚本主动调用的宿主函数，而是脚本导出的函数被 Agent 调用；它仍然经过同一个插件管理器的 `call` 路径，因此同样受到截止时间、内存和错误隔离约束。

**本节源码**
- [functions.ts:21-45](file://src/agent-host/plugin-runtime/functions.ts#L21-L45)
- [functions.ts:90-149](file://src/agent-host/plugin-runtime/functions.ts#L90-L149)
- [README.md:1-200](file://packages/plugin-api/README.md#L1-L200)
- [index.d.ts:1-200](file://packages/plugin-api/index.d.ts#L1-L200)

#### 参数校验发生在哪些层

插件调用的参数来自脚本，必须逐层校验：

| 层 | 校验内容 |
| --- | --- |
| `start.ts` | 请求 id 与调用 id 必须是安全整数；`activate` 的插件描述必须通过 `isPluginScript`；`call` 必须是合法插件 id、字符串名称与数组参数；`event`/`hook` 必须是合法插件 id 与字符串名称；未知消息类型返回 `invalid` |
| `environment.ts` | 宿主函数参数 JSON 必须是数组；参数长度不得超过 1 MiB；未完成调用不得超过 256；结果序列化不得超过调用允许的上限；`settle` 的答案必须可被 JSON 解析；日志级别必须在白名单内 |
| `call.ts` | 每个插件 API 调用声明权限；缺少权限时返回具体权限名；`network` 类权限按域名或 `network.custom` 判断 |
| 插件 API 各实现 | 每个调用的 `run` 必须自行校验参数形状与取值范围；例如随机字节长度必须是 1 到 256 的整数；网络超时被限制在 1,000 到 60,000 毫秒 |

**本节源码**
- [start.ts:53-126](file://src/plugin-host/start.ts#L53-L126)
- [environment.ts:501-534](file://src/plugin-host/environment.ts#L501-L534)
- [call.ts:1-43](file://src/agent-host/plugin-runtime/call.ts#L1-L43)
- [functions.ts:28-45](file://src/agent-host/plugin-runtime/functions.ts#L28-L45)
- [index.d.ts:45-55](file://packages/plugin-api/index.d.ts#L45-L55)

```mermaid
flowchart TD
    Call["kettu.call(name, args)"] --> Size{"参数 JSON 超限？"}
    Size -->|"是"| ErrSize["失败：参数过大"]
    Size -->|"否"| Pending{"未完成调用达到 256？"}
    Pending -->|"是"| ErrPending["失败：等待答案的调用过多"]
    Pending -->|"否"| Local{"name 是 HOST_FUNCTIONS 的自有键？"}
    Local -->|"是"| RunLocal["插件进程内回答 log / echo"]
    Local -->|"否"| Forward["function-call 转发给 Agent Host"]
    Forward --> Perm{"权限满足？"}
    Perm -->|"否"| ErrPerm["失败：permission_denied"]
    Perm -->|"是"| RunAgent["Agent Host 插件 API 校验参数并执行"]
    RunAgent --> Answer["function-result 返回"]
    RunLocal --> Answer
    Answer --> Encode{"结果可序列化且未超限？"}
    Encode -->|"否"| ErrSer["失败：failed 或 too_large"]
    Encode -->|"是"| Dispatch["dispatch('result', ...) 回到引擎"]
    Dispatch --> Resolve["kettu.call 的 Promise resolve"]
```

**图表源码**
- [environment.ts:501-534](file://src/plugin-host/environment.ts#L501-L534)
- [plugins.ts:189-198](file://src/plugin-host/plugins.ts#L189-L198)
- [start.ts:158-171](file://src/plugin-host/start.ts#L158-L171)
- [functions.ts:109-149](file://src/agent-host/plugin-runtime/functions.ts#L109-L149)
- [call.ts:22-43](file://src/agent-host/plugin-runtime/call.ts#L22-L43)

### start.ts：请求分发与转发

#### Agent 端口的请求处理

`servePort` 为每条请求分配 `requestId`，统一用 Promise 包装执行结果：

- 成功：发送 `answer`，结果为空时归一化为 `null`；
- 失败：把 `PluginRequestError` 转换成 `{ code, message }`，其他错误归为 `failed`。

消息处理顺序：

1. 非对象消息直接忽略；
2. `restore`：如果 `disabled` 是数组，交给管理器恢复禁用状态；
3. `function-result`：调用 id 必须是安全整数；有错误则把转发中的 Promise 拒绝，否则 resolve 结果；
4. 其余请求必须有安全整数的 `requestId`；
5. 按类型校验并分发到 `activate`、`call`、`event`、`hook`、`deactivate`、`enable`；
6. 未知类型返回 `invalid`。

对于 `call` 与 `hook`，截止时间参数只接受声明的两个值，其他值会落到默认值，避免脚本或上游传入任意字符串。

**本节源码**
- [start.ts:21-50](file://src/plugin-host/start.ts#L21-L50)
- [start.ts:53-126](file://src/plugin-host/start.ts#L53-L126)

#### 宿主函数转发

`createPluginService` 维护一张“转发中的调用”表：

- 每次转发分配递增的 `callId`；
- 等待时长由 `pluginCallWaitMs` 根据名称与参数计算：
  - `remote.inbox.send` 使用 120 秒；
  - `network.fetch` 与 `network.download` 至少 30 秒，若调用方要求更长超时则在此基础上加 5 秒，最多 65 秒；
  - 其他调用使用 30 秒；
- 超时后删除记录并拒绝，错误消息指出该名称未应答；
- 向 Agent Host 发送 `function-call`；
- 收到 `function-result` 后清理定时器并 resolve 或 reject。

端口断开或替换时，所有转发中的调用都会被拒绝，避免悬挂。

**本节源码**
- [start.ts:128-206](file://src/plugin-host/start.ts#L128-L206)
- [plugin-host.ts:161-189](file://src/shared/plugin-host.ts#L161-L189)

#### 服务生命周期与端口替换

`createPluginService` 的 `connect` 具有“换端口即换 Agent Host”的语义：

1. 关闭旧端口；
2. 清空所有插件（旧 Agent Host 的加载状态不再可信）；
3. 丢弃所有转发中的调用；
4. 记录新端口；
5. 监听新端口的关闭事件；如果关闭的仍是当前端口，则清空端口、插件与转发；
6. 在新端口上开始服务；
7. 状态变化通过新端口广播。

`stop` 会清空插件、丢弃转发并关闭端口。

**本节源码**
- [start.ts:178-205](file://src/plugin-host/start.ts#L178-L205)

#### 进程初始化、心跳与关闭

`startPluginHost` 监听控制通道：

- `plugin-host:init`：只处理一次；读取 WASM 文件，加载引擎，创建服务；如果此时已有等待中的 Agent 端口则立即连接；发送 `plugin-host:ready`；初始化失败则打印错误并以状态码 1 退出，由启动它的进程重启；
- `plugin-host:ping`：立即回复 `plugin-host:pong`，携带原 id；
- `plugin-host:shutdown`：停止服务，发送 `plugin-host:stopped`，在下一个事件循环退出进程，确保消息有机会发出。

在服务尚未创建时到达的 Agent 端口会先被暂存；初始化完成后自动接入。新端口到来时会关闭旧端口，保证同一时间只有一个 Agent Host 通道。

**本节源码**
- [start.ts:208-255](file://src/plugin-host/start.ts#L208-L255)

### index.ts：唯一接触 Electron 的入口

`index.ts` 做四件事：

1. 启动进程日志与调试检查器；
2. 取得 `process.parentPort`；
3. 把 Electron 的 `MessagePortMain` 适配为通用的 `PortChannel`：发送用 `postMessage`，接收用 `message` 事件，关闭用 `close`；
4. 启动插件宿主，并把父端口消息分流：
   - `plugin-host:connect` 从传输列表中取出第一个端口，交给宿主连接；
   - 其他消息原样交给控制通道处理。

端口在监听器安装前会缓存消息，因此 Agent Host 在端口启动前的发送不会丢失。这个文件之外，插件宿主不依赖 Electron，便于在测试中直接实例化管理器与环境。

**本节源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)

### 插件生命周期状态机

对外可见的状态只有三种：`idle`（空闲）、`active`（活跃）、`disabled`（禁用）。加载中不是对外状态，而是条目内部的 Promise。

```mermaid
stateDiagram-v2
    state "空闲 idle" as Idle
    state "加载中" as Loading
    state "活跃 active" as Active
    state "禁用 disabled" as Disabled

    [*] --> Idle
    Idle --> Loading : "activate 且 trigger 已声明"
    Loading --> Active : "脚本加载成功"
    Loading --> Idle : "读取失败 / 语法错误 / 加载超时 / 加载期内存超限"
    Active --> Idle : "deactivate / 崩溃 / 端口重连清空"
    Idle --> Disabled : "60 秒窗口内第 3 次崩溃"
    Active --> Disabled : "60 秒窗口内第 3 次崩溃"
    Disabled --> Idle : "enable 清除计数"
    Idle --> [*] : "clear"
    Active --> [*] : "clear"
    Disabled --> [*] : "clear"
```

**图表源码**
- [plugins.ts:58-122](file://src/plugin-host/plugins.ts#L58-L122)
- [plugins.ts:124-171](file://src/plugin-host/plugins.ts#L124-L171)
- [plugins.ts:213-240](file://src/plugin-host/plugins.ts#L213-L240)
- [plugin-host.ts:112-130](file://src/shared/plugin-host.ts#L112-L130)

关键语义：

- **加载期崩溃**：脚本顶层死循环或加载期内存超限同样会触发崩溃计数，状态回到空闲，下一次被触发时重新加载。
- **普通异常不是崩溃**：脚本抛出的业务异常、深递归导致的栈错误会作为 `failed` 返回，环境仍然可用；只有超时与内存耗尽销毁环境。
- **崩溃隔离**：一个插件崩溃时，另一个插件的环境与状态不受影响；测试明确验证了这一点。
- **重启后的禁用保持**：Agent Host 在新进程连接后通过 `restore` 把此前禁用的插件重新标记为禁用；加载中的旧结果由 `generation` 丢弃。
- **定时器不保活**：定时器不会让插件保持加载；插件被卸载后，其定时器与内存一并消失。脚本若需长期运行，应在被声明触发的代码里重新建立定时器，并把恢复所需数据写入 `storage`。

**本节源码**
- [plugins.test.ts:261-324](file://src/plugin-host/plugins.test.ts#L261-L324)
- [README.md:75-110](file://packages/plugin-api/README.md#L75-L110)

### 消息协议

Agent Host 与插件进程之间只有一条端口，所有请求都带 `requestId` 或 `callId`。

| 方向 | 消息 | 作用 |
| --- | --- | --- |
| Agent → Plugin Host | `activate` | 携带插件描述与触发字符串，要求加载脚本 |
| Agent → Plugin Host | `call` | 调用脚本导出的函数，携带插件 id、名称、参数数组、截止时间类型 |
| Agent → Plugin Host | `event` | 向脚本监听器投递单向事件 |
| Agent → Plugin Host | `hook` | 向监听器投递可应答事件，返回答案数组与错误数组 |
| Agent → Plugin Host | `deactivate` | 卸载插件 |
| Agent → Plugin Host | `enable` | 解除禁用 |
| Agent → Plugin Host | `restore` | 恢复进程重启前的禁用列表 |
| Agent → Plugin Host | `function-result` | 回答插件发起的宿主函数调用 |
| Plugin Host → Agent | `answer` | 对 `requestId` 的成功结果或错误 |
| Plugin Host → Agent | `status` | 插件状态列表，状态变化时广播 |
| Plugin Host → Agent | `function-call` | 插件调用未命中本地白名单的宿主函数 |
| 主进程 → 插件进程 | `plugin-host:init` | 指定 WASM 路径并初始化 |
| 主进程 → 插件进程 | `plugin-host:connect` | 传递 Agent Host 的端口 |
| 主进程 → 插件进程 | `plugin-host:ping` | 心跳 |
| 主进程 → 插件进程 | `plugin-host:shutdown` | 关闭 |
| 插件进程 → 主进程 | `plugin-host:ready` / `pong` / `stopped` | 初始化完成、心跳应答、已停止 |

**本节源码**
- [plugin-host.ts:132-159](file://src/shared/plugin-host.ts#L132-L159)
- [plugin-host.ts:92-130](file://src/shared/plugin-host.ts#L92-L130)

## 最小插件完整调用链

下面以一个最小插件为例：清单声明它在某个事件发生时被唤醒，脚本导出一个 `ping` 函数，并在函数里调用本地宿主函数 `echo`。这条链路覆盖了“清单 → 激活 → 加载 → 执行 → 调用宿主函数 → JSON 返回”的全过程；测试中也用同样的结构验证了真实行为。

### 步骤 1：清单声明激活条件与导出

插件清单声明一个或多个激活来源（事件名、命令名、面板 id 等），并声明所需权限。脚本顶层通过 `module.exports` 导出函数。Agent Host 在收到对应事件时，从已安装插件中构造插件描述：id、脚本路径、激活列表。

### 步骤 2：Agent Host 发送激活请求

Agent Host 通过端口发送 `activate`，携带插件描述与触发字符串。插件进程侧：

1. `servePort` 校验请求 id 为安全整数；
2. 校验插件描述通过 `isPluginScript`；
3. 校验触发字符串是字符串；
4. 交给 `PluginManager.activate`。

### 步骤 3：管理器校验激活条件

管理器检查触发字符串是否在插件声明的激活列表中：

- 不在：返回 `not_declared`，脚本不会被读取；
- 在：检查是否已禁用、是否已加载；
- 未加载：开始单飞加载。

### 步骤 4：读取并检查脚本

管理器读取脚本文件，检查字节数是否超过 8 MiB。读取失败或超限都会返回错误，且不会创建引擎实例。

### 步骤 5：创建沙箱并执行脚本顶层

`PluginEnvironment.create` 实例化一个独立的 QuickJS 模块，设置内存与栈上限，创建上下文，安装中断处理器与 5 个原生函数，执行引导脚本，再执行插件源码。整个加载过程处于 2 秒的调用截止时间内。若脚本顶层抛错，加载失败；若顶层死循环或耗尽内存，则按 `deadline` / `memory` 崩溃处理。

### 步骤 6：状态广播

加载成功后，管理器把环境挂到条目上，写入 `Loaded` 日志，并通过 `status` 消息广播 `active`。Agent Host 此时可以调用脚本导出的函数。

### 步骤 7：Agent Host 调用导出函数

Agent Host 发送 `call`，携带插件 id、函数名、参数数组与截止时间类型。插件进程校验后进入 `PluginManager.call`，再进入 `PluginEnvironment.call`：

1. 参数被序列化为 JSON，检查是否超过 1 MiB；
2. 设置等待答案的定时器（默认 30 秒）；
3. 通过入口函数执行 `call` 分支。

### 步骤 8：脚本执行并调用 `kettu.call('echo', ...)`

入口函数从 `module.exports` 的自有属性中取出 `ping`，执行它。脚本内部调用 `kettu.call('echo', value)`：

1. 引导脚本分配调用 id，把 resolve/reject 存入挂起表；
2. 把参数数组序列化为 JSON；
3. 调用原生 `call(id, 'echo', json)`；
4. 原生侧检查未完成调用数与参数大小；
5. 解析 JSON 并要求是数组；
6. 命中本地白名单 `echo`，直接得到返回值；
7. 把返回值序列化为 JSON；
8. 通过入口函数把 `result` 投递回脚本；
9. 引导脚本按 id 找到挂起项，`JSON.parse` 后 resolve。

### 步骤 9：导出函数的返回值回到宿主

`ping` 返回一个对象（例如 `{ pong: value }`）。引导脚本等待其 Promise 落定，把结果序列化为 JSON，通过原生 `settle(id, 1, json)` 回传。宿主 `settle`：

1. 检查答案长度是否超过该调用允许的上限；
2. `JSON.parse` 成功则 resolve 给 `call` 的等待者；
3. 失败则以 `failed` 拒绝，消息说明答案不是 JSON。

### 步骤 10：Agent Host 收到应答

`servePort` 把结果包装为 `answer` 消息发回 Agent Host；如果过程中出现超时、崩溃、权限或大小错误，则发送带错误码的 `answer`。

```mermaid
sequenceDiagram
    participant Agent as "Agent Host"
    participant Port as "start.ts / 端口"
    participant Mgr as "PluginManager"
    participant Env as "PluginEnvironment"
    participant Boot as "引导脚本与插件源码"
    participant Local as "HOST_FUNCTIONS"

    Agent->>Port: activate(plugin, trigger)
    Port->>Port: 校验 requestId 与插件描述
    Port->>Mgr: activate(plugin, trigger)
    Mgr->>Mgr: 检查 activation 是否声明 trigger
    Mgr->>Mgr: readScript 并检查 8 MiB 上限
    Mgr->>Env: PluginEnvironment.create(source)
    Env->>Env: 实例化引擎、设置内存与栈、创建上下文
    Env->>Boot: 执行引导脚本
    Env->>Boot: 在 2 秒内执行插件源码
    Mgr->>Port: status(active)
    Port-->>Agent: answer + status

    Agent->>Port: call(pluginId, ping, args)
    Port->>Mgr: call
    Mgr->>Env: call(name, args, deadline)
    Env->>Boot: dispatch('call', id, name, json)
    Boot->>Boot: 取 exports.ping 并执行
    Boot->>Env: native.call(id, echo, json(args))
    Env->>Local: echo 返回值
    Local-->>Env: 结果
    Env->>Boot: dispatch('result', id, 1, json)
    Boot-->>Boot: resolve kettu.call
    Boot-->>Env: native.settle(id, 1, json(结果))
    Env-->>Mgr: resolve 结果
    Mgr-->>Port: 结果
    Port-->>Agent: answer(result)
```

**图表源码**
- [start.ts:53-126](file://src/plugin-host/start.ts#L53-L126)
- [plugins.ts:58-70](file://src/plugin-host/plugins.ts#L58-L70)
- [plugins.ts:173-211](file://src/plugin-host/plugins.ts#L173-L211)
- [environment.ts:272-314](file://src/plugin-host/environment.ts#L272-L314)
- [environment.ts:316-375](file://src/plugin-host/environment.ts#L316-L375)
- [environment.ts:501-534](file://src/plugin-host/environment.ts#L501-L534)
- [plugins.test.ts:120-200](file://src/plugin-host/plugins.test.ts#L120-L200)

### 如果调用的是非本地函数

把 `echo` 换成未在本地白名单中的名称（例如测试里的 `agent.double`）时，链路在步骤 8 分叉：

1. 插件进程未命中自有键，向 Agent Host 发送 `function-call`，携带 `callId`、插件 id、名称与参数；
2. Agent Host 在插件 API 白名单中查找名称并检查权限；
3. 命中且授权后执行，结果或错误通过 `function-result` 返回；
4. 插件进程按 `callId` 找到转发项，清理定时器并 resolve/reject；
5. 结果再按步骤 8 的 `result` 分支回到脚本。

转发等待时间由 `pluginCallWaitMs` 决定：普通调用 30 秒，网络下载或抓取可按调用方要求的超时延长，最多 65 秒；流式文件投递为 120 秒。任何未命中的名称都会以错误返回脚本，而不会静默成功。

**本节源码**
- [start.ts:158-171](file://src/plugin-host/start.ts#L158-L171)
- [plugins.test.ts:201-240](file://src/plugin-host/plugins.test.ts#L201-L240)
- [plugin-host.ts:161-189](file://src/shared/plugin-host.ts#L161-L189)

### `kettu.on` 在宿主侧的落地

脚本注册监听器时，引导脚本按事件名维护集合，并返回取消订阅函数。宿主侧有两种投递方式：

- **单向事件**：Agent Host 发送 `event`，管理器调用环境的 `event`，入口函数进入 `event` 分支，逐个执行监听器；监听器抛错或 Promise reject 只记录错误日志，不会让宿主收到异常；内存耗尽会被重新抛出，按崩溃处理。
- **可应答钩子**：Agent Host 发送 `hook`，入口函数进入 `hook` 分支，并行执行所有监听器，用 `Promise.allSettled` 汇总；成功的返回值进入 `answers`，失败的拒绝原因进入 `errors`（最多 5 条，每条截断到 500 字符）；整体序列化后回传。钩子默认使用 500 ms 的 `before-send` 截止时间；调用方可指定 `call` 截止时间，用于允许更长的处理。

注册时若监听器不是函数，引导脚本会抛出类型错误；监听器集合是快照式遍历，执行期间取消订阅不会影响本轮已开始的监听器列表。`kettu.on` 没有权限概念，权限在事件来源与宿主侧决定：插件只有在清单中声明事件并持有相应权限时才会收到事件。

**本节源码**
- [environment.ts:100-175](file://src/plugin-host/environment.ts#L100-L175)
- [environment.ts:377-383](file://src/plugin-host/environment.ts#L377-L383)
- [plugins.ts:80-91](file://src/plugin-host/plugins.ts#L80-L91)
- [README.md:110-130](file://packages/plugin-api/README.md#L110-L130)

## 安全与性能注意事项

### 1. 脚本死循环

每次进入脚本都有截止时间，中断处理器会在超时后打断执行。覆盖范围包括：

- 导出函数调用；
- 事件监听器；
- 钩子监听器；
- 定时器回调；
- Promise 微任务；
- 脚本顶层加载；
- 宿主函数结果投递。

超时后环境被销毁，当前请求以 `crashed` 结束，并记录 `deadline` 崩溃原因。若一分钟内累计 3 次，插件被禁用。一个插件的死循环不会阻塞其他插件；测试验证了另一个插件在同一时刻仍能正常调用。

**本节源码**
- [environment.ts:403-465](file://src/plugin-host/environment.ts#L403-L465)
- [plugins.test.ts:240-300](file://src/plugin-host/plugins.test.ts#L240-L300)

### 2. 内存耗尽

每个插件有 64 MiB 的线性内存上限与 256 KiB 的栈上限。内存耗尽时：

- 如果引擎在接收参数时抛出，直接判定为内存崩溃；
- 如果脚本抛出 `InternalError: out of memory`，同样判定为内存崩溃；
- 环境被销毁，当前请求以 `crashed` 结束；
- 其他插件的内存与状态不受影响。

深递归通常先触发栈错误，被视为脚本自身的 `failed`，环境仍可继续使用；这与内存耗尽导致的崩溃不同。

**本节源码**
- [plugin-host.ts:11-16](file://src/shared/plugin-host.ts#L11-L16)
- [environment.ts:449-488](file://src/plugin-host/environment.ts#L449-L488)
- [plugins.test.ts:300-324](file://src/plugin-host/plugins.test.ts#L300-L324)

### 3. 跨插件数据泄漏

隔离由多层保证：

- **引擎隔离**：每个插件实例化独立的 QuickJS 模块与运行时，线性内存不共享；
- **全局对象隔离**：脚本只能看到六个允许的全局名称；没有 `process`、`require`、`fetch`、`Buffer`、`WebAssembly`；通过 `Function('return this')()` 得到的仍是沙箱自己的全局对象；
- **原生对象不落地**：5 个原生函数所在的 `native` 对象在引导完成后释放，只有引导闭包持有它，不会出现在脚本全局属性中；
- **只走 JSON**：所有跨界值都是 JSON 文本，宿主对象没有可被脚本篡改的引用；脚本污染自己的原型不会影响宿主；
- **自有属性检查**：导出函数与宿主函数名称都通过自有属性判断，避免原型链上的名称（如 `toString`）被误调用；
- **按插件记账**：转发调用携带 `pluginId`，Agent Host 按插件授权与隔离存储、下载句柄和 Bot 凭据；
- **状态最小化**：状态广播只包含 id、状态、崩溃次数与原因，不泄露脚本内容或其他插件数据。

**本节源码**
- [plugins.test.ts:120-200](file://src/plugin-host/plugins.test.ts#L120-L200)
- [environment.ts:272-314](file://src/plugin-host/environment.ts#L272-L314)
- [plugins.ts:124-132](file://src/plugin-host/plugins.ts#L124-L132)

### 4. 超时设置的分工

需要区分三种时间：

| 时间 | 默认值 | 作用 |
| --- | --- | --- |
| 单次进入脚本的截止时间 | 2,000 ms | 一次调用、事件、定时器、结果投递或加载最多同步运行多久；超时即崩溃 |
| 即将发送/权限提示路径 | 500 ms | 不允许久等的钩子路径；超时被跳过或按短等待处理 |
| 等待插件答案 | 30,000 ms | 跨多个 `await` 的总体等待；只拒绝当前请求，不计崩溃 |
| 网络下载默认等待 | 60,000 ms | `network.download` 未指定超时时的默认值 |
| 流式文件投递 | 120,000 ms | `remote.inbox.send` 的宿主等待 |

测试验证了“永不 resolve 的 Promise”会在短等待后以 `timeout` 结束，但插件仍保持 `active`，不会被计为崩溃。这类超时是请求级失败，不是脚本健康问题。

**本节源码**
- [plugin-host.ts:3-25](file://src/shared/plugin-host.ts#L3-L25)
- [environment.ts:340-375](file://src/plugin-host/environment.ts#L340-L375)
- [plugins.test.ts:221-240](file://src/plugin-host/plugins.test.ts#L221-L240)

### 5. 资源上限与背压

- 未完成的宿主调用最多 256 个；
- 宿主定时器最多 256 个；
- 单次跨界 JSON 默认 1 MiB，`sync.*` 钩子 3 MiB；
- 脚本文件最多 8 MiB；
- 单行日志最多 8 KiB；
- 崩溃窗口为 60 秒，窗口内 3 次即禁用；
- 插件进程在无插件活跃时的空闲停止常量为 30 秒，心跳间隔 15 秒，心跳超时 10 秒。

这些上限把“脚本无限申请资源”转化为可预测的拒绝或崩溃，避免拖垮整个进程。

**本节源码**
- [plugin-host.ts:22-30](file://src/shared/plugin-host.ts#L22-L30)
- [environment.ts:501-517](file://src/plugin-host/environment.ts#L501-L517)
- [environment.ts:536-548](file://src/plugin-host/environment.ts#L536-L548)

### 6. 性能特征

- **编译一次**：WASM 模块在进程内只编译一次，插件加载只做实例化，降低冷启动成本；
- **懒加载**：脚本只在声明的触发条件发生时加载，未触发的插件不占用引擎内存；
- **单飞加载**：并发激活复用同一个加载 Promise，避免重复实例化；
- **JSON 双重编解码**：跨界需要序列化与反序列化，大对象应尽量拆分或控制在 1 MiB 内；
- **状态广播**：每次状态变化发送完整状态列表；插件数量多时属于 O(n) 的轻量消息；
- **转发成本**：需要 Agent Host 能力的调用多一次端口往返与一次 JSON 编解码，适合低频控制面调用，不适合高频大数据流；
- **日志截断**：超长日志在进入宿主前截断，避免日志系统被单个插件拖慢；
- **崩溃即销毁**：异常插件不会带着泄漏的内存继续运行，下一次激活重新加载。

**本节源码**
- [engine.ts:16-24](file://src/plugin-host/engine.ts#L16-L24)
- [plugins.ts:58-70](file://src/plugin-host/plugins.ts#L58-L70)
- [plugins.ts:213-240](file://src/plugin-host/plugins.ts#L213-L240)
- [environment.ts:409-415](file://src/plugin-host/environment.ts#L409-L415)

## 依赖分析

插件宿主内部依赖是单向的：入口依赖服务，服务依赖管理器与宿主函数，管理器依赖环境，环境依赖引擎；共享协议是叶子依赖，不会反向引用宿主。

```mermaid
graph TB
    Index["index.ts"] --> Start["start.ts"]
    Index --> Shared["shared/plugin-host.ts"]
    Start --> Plugins["plugins.ts"]
    Start --> HostFunctions["host-functions.ts"]
    Start --> Engine["engine.ts"]
    Start --> Shared
    Plugins --> Environment["environment.ts"]
    Plugins --> Engine
    Plugins --> HostFunctions
    Plugins --> Shared
    Environment --> Engine
    Environment --> Shared
    Tests["plugins.test.ts"] --> Plugins
    Tests --> Engine
    Tests --> HostFunctions
    Tests --> Shared
    AgentRuntime["agent-host/plugin-runtime/functions.ts"] --> SharedPlugins["shared/plugins"]
    AgentCall["agent-host/plugin-runtime/call.ts"] --> SharedPlugins
    PluginApiTypes["packages/plugin-api/index.d.ts"] -.->|"类型文档"| AgentRuntime
```

**图表源码**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [start.ts:1-19](file://src/plugin-host/start.ts#L1-L19)
- [plugins.ts:1-19](file://src/plugin-host/plugins.ts#L1-L19)
- [environment.ts:1-22](file://src/plugin-host/environment.ts#L1-L22)
- [engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [functions.ts:1-19](file://src/agent-host/plugin-runtime/functions.ts#L1-L19)
- [call.ts:1-6](file://src/agent-host/plugin-runtime/call.ts#L1-L6)

依赖特征：

- **无循环依赖**：共享协议只定义类型、常量与错误类，不导入宿主模块；宿主不导入 Agent Host。
- **测试可直接装配**：测试只依赖引擎、管理器、宿主函数与共享类型，不需要 Electron 或真实端口。
- **外部依赖少**：`quickjs-emscripten-core` 与 QuickJS WASM 变体负责脚本引擎；Node 的文件读取负责脚本与 WASM 加载；Electron 只在入口用于父端口与消息端口类型。
- **协议集中于共享层**：请求/应答、状态、错误码、截止时间类型与限额都在 `shared/plugin-host.ts`，Agent Host 与插件宿主共用同一份定义，减少协议漂移。

**本节源码**
- [engine.ts:1-8](file://src/plugin-host/engine.ts#L1-L8)
- [index.ts:1-10](file://src/plugin-host/index.ts#L1-L10)
- [plugin-host.ts:30-90](file://src/shared/plugin-host.ts#L30-L90)

## 故障排查指南

### 插件无响应

按以下顺序排查：

1. **是否已激活**：若返回 `not_active`，说明触发条件尚未发生，或触发字符串没有在清单的激活列表中声明（后者返回 `not_declared`）。
2. **是否被禁用**：状态为 `disabled` 时，所有调用与激活都会返回 `disabled`；查看崩溃原因与窗口内次数，确认后调用 `enable`。
3. **是否超时**：`timeout` 表示等待答案超时，但插件本身可能仍活跃；检查脚本是否有永不落定的 Promise、等待外部回调或长轮询。
4. **是否崩溃**：`crashed` 表示本次请求期间超时或内存耗尽，环境已被销毁；下一次激活会重新加载。查看日志中的 `plugin:<id>` 记录与崩溃原因。
5. **端口是否连接**：若宿主函数转发失败，错误会指出“无法到达宿主函数”；确认 Agent Host 端口已连接、未被替换，且初始化已完成。
6. **进程是否存活**：心跳无应答或初始化失败会导致进程退出并由启动方重启；重启后所有插件状态清空，禁用列表由 Agent Host 通过 `restore` 恢复。
7. **定时器是否还在**：插件被卸载后定时器一并消失；不要把“定时器未触发”误判为脚本卡死。

**本节源码**
- [plugins.ts:58-70](file://src/plugin-host/plugins.ts#L58-L70)
- [plugins.ts:156-171](file://src/plugin-host/plugins.ts#L156-L171)
- [start.ts:146-171](file://src/plugin-host/start.ts#L146-L171)
- [start.ts:208-255](file://src/plugin-host/start.ts#L208-L255)

### 调用被拒：错误码对照

| 错误码 | 含义 | 常见原因 | 处理建议 |
| --- | --- | --- | --- |
| `invalid` | 请求格式不合法 | requestId 不是安全整数、参数不是数组、插件 id 非法、未知消息类型 | 检查 Agent Host 发送的消息构造 |
| `not_declared` | 清单未声明该触发条件 | 触发字符串不在 `activation` 中 | 在清单中补充激活来源 |
| `not_active` | 插件尚未被唤醒 | 未激活、加载途中被卸载、端口重连清空 | 先发送合法的 `activate` |
| `disabled` | 插件崩溃过多被禁用 | 60 秒内 3 次 `deadline` 或 `memory` | 修复脚本后调用 `enable` |
| `crashed` | 本次请求期间超时或内存耗尽 | 死循环、超大分配、加载期超限 | 检查崩溃原因并优化脚本 |
| `timeout` | 未在等待时间内回答 | 永不落定的 Promise、外部依赖慢 | 缩小等待范围或拆分调用 |
| `too_large` | 值超过跨界上限 | 参数或结果超过 1 MiB（`sync.*` 为 3 MiB）、脚本超过 8 MiB | 精简数据或改用文件句柄 |
| `unknown_function` | 没有同名宿主函数 | 名称拼写错误或能力未在该宿主提供 | 核对插件 API 名称与宿主版本 |
| `permission_denied` | 未获得该调用所需权限 | 清单未声明权限或用户未同意 | 在清单中声明并在插件页授权 |
| `unavailable` | 插件宿主不可用 | 进程未启动、初始化失败或已停止 | 检查进程日志与心跳 |
| `failed` | 脚本自身抛错或结果不可用 | 业务异常、结果不可序列化、答案不是 JSON | 查看脚本错误消息与序列化数据 |

这些错误码由共享协议定义，Agent Host 会把请求错误原样转换为 `{ code, message }`；非请求错误统一归为 `failed`。

**本节源码**
- [plugin-host.ts:66-90](file://src/shared/plugin-host.ts#L66-L90)
- [start.ts:21-50](file://src/plugin-host/start.ts#L21-L50)

### 结果序列化失败

跨界结果必须能表示为 JSON。常见问题与表现：

- **返回 `undefined`**：引导脚本的序列化函数会把 `undefined` 归一化为 `null`，因此脚本会收到 `null`，而不是失败。
- **返回函数、Symbol 或循环引用**：`JSON.stringify` 返回 `undefined` 或抛出异常；导出函数调用会以 `failed` 结束，宿主函数调用也会以失败答案回到脚本。
- **返回 `BigInt`**：无法序列化，按 `failed` 处理。
- **答案不是 JSON**：`settle` 解析失败时以 `failed` 拒绝，消息说明“答案不是 JSON”。
- **答案过大**：`settle` 检查长度，超过该调用允许的上限时以 `too_large` 拒绝。
- **参数过大**：请求发出前即检查，返回 `too_large`，不会进入脚本。
- **宿主函数返回不可序列化值**：`hostCall` 的编码步骤失败，脚本的 `kettu.call` 以错误 reject，而不是拿到半截数据。

**本节源码**
- [environment.ts:409-415](file://src/plugin-host/environment.ts#L409-L415)
- [environment.ts:501-534](file://src/plugin-host/environment.ts#L501-L534)
- [environment.ts:218-227](file://src/plugin-host/environment.ts#L218-L227)

### 崩溃与恢复排查

- **同一插件反复崩溃**：确认是死循环还是内存增长；窗口内 3 次会禁用，日志会写明“ran past its time limit”或“used too much memory”。
- **只有某个插件崩溃**：这是预期隔离行为；其他插件应继续正常工作。若其他插件也异常，检查进程级问题（初始化失败、端口断开、进程退出）。
- **重启后插件仍被禁用**：这是正确的安全语义；Agent Host 通过 `restore` 恢复禁用列表。需要用户显式启用。
- **加载成功但调用立刻失败**：检查导出名称是否存在且为自有属性；原型链上的名称（如 `toString`）不会被当作导出函数。
- **钩子缺少答案**：检查 500 ms 截止时间；被跳过的监听器错误最多保留 5 条，每条 500 字符，查看 `errors` 数组。
- **视图/长任务超时**：视图请求的宿主等待为 30 秒；超过后显示错误，不影响其他视图或插件。

**本节源码**
- [plugins.ts:213-240](file://src/plugin-host/plugins.ts#L213-L240)
- [plugins.test.ts:300-324](file://src/plugin-host/plugins.test.ts#L300-L324)
- [README.md:130-160](file://packages/plugin-api/README.md#L130-L160)

## 结论

Plugin Host 用较小的代码量实现了一个边界清晰、可恢复的脚本执行环境：

- **独立进程 + 独立引擎实例**：每个插件拥有自己的 QuickJS 运行时与线性内存，脚本无法接触宿主对象，也不会互相污染。
- **以 JSON 为唯一跨界形式**：所有参数与结果都经过大小检查和序列化，既能阻止对象引用泄漏，也能把异常转化为可诊断的错误码。
- **双层白名单**：插件进程只保留 `log` 与 `echo`；工具、设置、存储、下载、事件、视图与 Bot 通道由 Agent Host 的插件 API 按权限回答。这一分工避免了在沙箱进程内堆积业务能力，也让权限检查集中在可信宿主侧。
- **明确的时限与配额**：单次进入 2 秒、短路径 500 毫秒、等待答案 30 秒、内存 64 MiB、消息 1 MiB、脚本 8 MiB、未完成调用与定时器各 256 个。
- **可控的失败语义**：业务异常是 `failed`，超时与内存是崩溃；崩溃只销毁单个插件，窗口内 3 次后禁用，重启后仍保持禁用，直到显式启用。
- **可测试性**：除入口外不依赖 Electron，测试直接装配引擎、管理器与环境，覆盖隔离、激活条件、调用/事件/定时器、超时、内存与禁用恢复。

对于插件作者，最重要的实践是：把长期状态写入插件存储，在被声明的触发路径中重建定时器；让每次调用尽快返回；让钩子在 500 毫秒内完成；对可能超过 1 MiB 的数据使用文件句柄而不是直接跨界。对于宿主维护者，最重要的不变量是：**任何进入脚本的路径都必须经过截止时间与配额检查，任何离开脚本的值都必须经过序列化与大小检查，任何宿主能力都必须经过权限白名单。**

## 附录：常量与协议速查

### 限额常量

| 常量 | 值 | 含义 |
| --- | --- | --- |
| `PLUGIN_CALL_DEADLINE_MS` | 2,000 | 单次进入脚本的截止时间 |
| `PLUGIN_BEFORE_SEND_DEADLINE_MS` | 500 | 不允许久等路径的截止时间 |
| `PLUGIN_ANSWER_TIMEOUT_MS` | 30,000 | 等待插件答案的默认上限 |
| `PLUGIN_DOWNLOAD_TIMEOUT_MS` | 60,000 | 下载未指定超时时的默认值 |
| `PLUGIN_INBOX_SEND_WAIT_MS` | 120,000 | 流式文件投递等待 |
| `PLUGIN_MEMORY_LIMIT_BYTES` | 64 MiB | 每个插件的线性内存上限 |
| `PLUGIN_STACK_LIMIT_BYTES` | 256 KiB | 每个插件的最大栈 |
| `PLUGIN_MESSAGE_LIMIT_CHARS` | 1 MiB | 单次跨界 JSON 字符上限 |
| `PLUGIN_SYNC_MESSAGE_LIMIT_CHARS` | 3 MiB | `sync.*` 钩子的跨界上限 |
| `PLUGIN_SCRIPT_LIMIT_BYTES` | 8 MiB | 插件脚本文件上限 |
| `PLUGIN_PENDING_LIMIT` | 256 | 定时器与未应答宿主调用的各自上限 |
| `PLUGIN_LOG_LINE_CHARS` | 8 KiB | 单行日志上限 |
| `PLUGIN_CRASH_LIMIT` | 3 | 窗口内崩溃次数上限 |
| `PLUGIN_CRASH_WINDOW_MS` | 60,000 | 崩溃统计窗口 |
| `PLUGIN_HOST_IDLE_STOP_MS` | 30,000 | 无活跃插件时的空闲停止常量 |
| `PLUGIN_HOST_PING_INTERVAL_MS` | 15,000 | 心跳间隔 |
| `PLUGIN_HOST_PING_TIMEOUT_MS` | 10,000 | 心跳超时 |
| 最大网络等待 | 65,000 | 网络类宿主函数转发的等待上限 |

**本节源码**
- [plugin-host.ts:3-30](file://src/shared/plugin-host.ts#L3-L30)

### 原生函数与脚本全局

| 名称 | 归属 | 参数 | 说明 |
| --- | --- | --- | --- |
| `call` | 原生（宿主） | id、名称、参数 JSON | 发起宿主函数调用 |
| `settle` | 原生（宿主） | id、成功标志、结果 JSON | 回传脚本答案 |
| `timer` | 原生（宿主） | id、毫秒 | 启动宿主定时器 |
| `clearTimer` | 原生（宿主） | id | 清除宿主定时器 |
| `log` | 原生（宿主） | 级别、文本 | 写插件日志 |
| `kettu.call` | 引导脚本 | 名称、参数列表 | 返回 Promise |
| `kettu.on` | 引导脚本 | 名称、监听器 | 返回取消订阅函数 |
| `console` | 引导脚本 | 多参数 | 冻结；映射到日志级别 |
| `setTimeout` / `clearTimeout` | 引导脚本 | 回调、毫秒 / id | 脚本侧定时器 |
| `module` / `exports` | 引导脚本 | — | 脚本导出入口 |

**本节源码**
- [environment.ts:61-233](file://src/plugin-host/environment.ts#L61-L233)
- [environment.ts:280-301](file://src/plugin-host/environment.ts#L280-L301)