# Shared 契约与领域模型（src/shared）

<cite>
**本文引用的文件**
- [package.json](file://src/shared/package.json)
- [tsconfig.json](file://src/shared/tsconfig.json)
- [runtime.d.ts](file://src/shared/runtime.d.ts)
- [ipc.ts](file://src/shared/ipc.ts)
- [host-control.ts](file://src/shared/host-control.ts)
- [port-channel.ts](file://src/shared/port-channel.ts)
- [port-rpc.ts](file://src/shared/port-rpc.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts](file://src/shared/thread.ts)
- [thread.test.ts](file://src/shared/thread.test.ts)
- [settings.ts](file://src/shared/settings.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [agents.ts](file://src/shared/agents.ts)
- [artifacts.ts](file://src/shared/artifacts.ts)
- [artifact-types.ts](file://src/shared/artifact-types.ts)
- [plugins.ts](file://src/shared/plugins.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [routines.ts](file://src/shared/routines.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [usage.ts](file://src/shared/usage.ts)
- [memory.ts](file://src/shared/memory.ts)
- [locale.ts](file://src/shared/locale.ts)
- [i18next.d.ts](file://src/shared/i18next.d.ts)
- [locales/en/app.json](file://src/shared/locales/en/app.json)
- [locales/zh-CN/app.json](file://src/shared/locales/zh-CN/app.json)
- [locales/en/settings.json](file://src/shared/locales/en/settings.json)
- [locales/zh-CN/settings.json](file://src/shared/locales/zh-CN/settings.json)
- [log/redact.ts](file://src/shared/log/redact.ts)
- [log/redact.test.ts](file://src/shared/log/redact.test.ts)
- [log/process-log.ts](file://src/shared/log/process-log.ts)
- [log/requests.ts](file://src/shared/log/requests.ts)
- [debug.ts](file://src/shared/debug.ts)
- [browser.ts](file://src/shared/browser.ts)
- [control.ts](file://src/shared/control.ts)
- [file-access.ts](file://src/shared/file-access.ts)
- [genui.ts](file://src/shared/genui.ts)
- [decision.ts](file://src/shared/decision.ts)
- [prompt-cache.ts](file://src/shared/prompt-cache.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
</cite>

## 目录

1. [引言](#引言)
2. [包的定位与运行环境约束](#包的定位与运行环境约束)
3. [项目结构](#项目结构)
4. [核心组件](#核心组件)
5. [架构总览](#架构总览)
6. [详细组件分析](#详细组件分析)
7. [契约变更流程](#契约变更流程)
8. [大文件导航策略](#大文件导航策略)
9. [依赖分析](#依赖分析)
10. [性能考量](#性能考量)
11. [故障排查指南](#故障排查指南)
12. [结论](#结论)

## 引言

`src/shared` 是 Kettu 桌面应用的**共享契约包**，以 workspace 包 `@kettu/shared` 的形式被六个运行实体同时依赖：Main 主进程、Preload 预加载脚本、Agent Host 智能体宿主、Plugin Host 插件宿主、Renderer 渲染进程，以及 `tools` 下的构建、测试与检查脚本。

它的职责不是“放一些公共函数”，而是充当**接口与领域模型的单一事实来源**：

- 任何跨进程传递的数据结构，只在 `src/shared` 中定义一次；
- 任何进程如果需要理解“会话”“线程条目”“工具调用”“交易预案”“Bot 投递”等概念，都从同一份类型定义出发；
- 传输信封（端口 RPC）、窗口桥（IPC）、宿主控制消息（Main ↔ Host）、能力方法表（`HOST_METHODS`）与领域模型分层组织，互不混淆。

这意味着修改 `src/shared` 等同于修改系统的“合同”。一旦契约变化，所有依赖方必须在同一改动中同步，否则类型检查或运行时校验会立即暴露不一致。

需要特别说明的是：股票档案、交易预案、研究论点、研究摘要等 A 股研究产物全部是**本地 JSON / Markdown 文件**，位于工作区根目录或用户数据目录，不存在远端服务；相关研究输出仅为本地记录，**不构成投资建议**。

## 包的定位与运行环境约束

`src/shared` 的运行环境被**刻意限制**：它不能假设自己运行在 Node.js 中，也不能假设自己运行在浏览器 DOM 中，因为同一份代码会被主进程、utility process（Agent Host、Plugin Host）、Electron 渲染进程内的 preload，以及纯 Node 的 `tools` 脚本加载。

### 约束清单

| 约束 | 证据位置 | 对开发的直接影响 |
| --- | --- | --- |
| 只提供 ES2025 语言能力 | [tsconfig.json:4-6](file://src/shared/tsconfig.json#L4-L6) | `lib` 仅含 `ES2025`，不能使用 `window`、`document`、`fs`、`path` 等 |
| 不注入任何环境类型包 | [tsconfig.json:7](file://src/shared/tsconfig.json#L7) | `types: []`，从根本上阻断 `@types/node` 泄漏 |
| 只依赖纯 JavaScript 库 | [package.json:10-14](file://src/shared/package.json#L10-L14) | 依赖仅 `@lezer/markdown`、`@noble/hashes`、`perfect-freehand`，三者均不绑定运行环境 |
| 类型定义由自带声明补足 | [runtime.d.ts](file://src/shared/runtime.d.ts) | 以最小的全局声明替代 Node / DOM 类型，保证各运行时都能编译 |
| Node 专属实现被排除 | [tsconfig.json:26-33](file://src/shared/tsconfig.json#L26-L33) | `log/**`、`socket-port.ts`、`node-runtime.ts`、`antigravity-config-link.ts` 不参与共享类型检查 |
| 工件页面内运行时单独排除 | [tsconfig.json:34](file://src/shared/tsconfig.json#L34) | `artifact-runtime/runtime.ts` 运行在工件的页面环境中，不进入共享编译单元 |
| 测试文件不参与发布检查 | [tsconfig.json:27](file://src/shared/tsconfig.json#L27) | `**/*.test.ts` 被排除，类型检查只覆盖契约本体 |
| 统一路径别名 | [tsconfig.json:21-23](file://src/shared/tsconfig.json#L21-L23) | `@shared/*` 映射到包根，各进程使用一致导入路径 |
| 严格模块语义 | [tsconfig.json:14-16](file://src/shared/tsconfig.json#L14-L16) | `strict`、`verbatimModuleSyntax`、`isolatedModules` 强制使用 `import type`，避免把类型当值导入 |

这套约束带来的结果是：**共享包天然可序列化、可跨进程、可在任意 JS 运行时求值**。任何试图在 shared 中引入 `fs`、`os`、`process` 或 DOM API 的改动，都会在 `pnpm typecheck` 阶段失败，而不是等到打包或运行时才暴露。

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)

## 项目结构

`src/shared` 采用“扁平契约文件 + 少量子目录”的组织方式：顶层文件按领域名词命名（`thread.ts`、`bots.ts`、`ashare-stocks.ts`…），测试文件与实现文件并排存放；只有语言包、日志、工件页面运行时这三类天然成组的内容放入子目录。

```mermaid
graph TB
    Root["src/shared"]
    Root --> Locales["locales/<br/>en 与 zh-CN 各 32 个命名空间"]
    Root --> Log["log/<br/>脱敏、进程日志、请求日志、调试检查"]
    Root --> Runtime["artifact-runtime/<br/>工件页面内的运行时、页面消息与错误"]
    Root --> Ipc["ipc.ts<br/>窗口桥契约"]
    Root --> HostControl["host-control.ts<br/>Main 与 Host 控制消息"]
    Root --> Port["port-channel.ts / port-rpc.ts<br/>端口与 RPC 信封"]
    Root --> AgentHost["agent-host.ts<br/>HostContract / HOST_METHODS / HostEvent"]
    Root --> Thread["thread.ts<br/>会话与线程模型"]
    Root --> Domain["领域契约<br/>settings / agents / artifacts / plugins / routines / workflow / bots / usage / memory"]
    Root --> Ashare["A 股契约族<br/>ashare-stocks / ashare-mentions / stock-memory"]
    Root --> Tests["*.test.ts<br/>契约校验与回归测试"]
```

**图表来源**
- [tsconfig.json:26-34](file://src/shared/tsconfig.json#L26-L34)
- [agent-host.ts:1-200](file://src/shared/agent-host.ts#L1-L200)
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)

在命名上有三条稳定约定：

1. **领域名词即文件名**：`settings.ts` 承载设置模型，`bots.ts` 承载 Bot 模型，`routines.ts` 承载例行任务模型。
2. **同一领域允许拆成多个文件**：工件领域拆为 `artifacts.ts`、`artifact-types.ts`、`artifact-*` 系列；Bot 领域拆为 `bots.ts`、`bot-delivery.ts`、`bot-grants.ts` 等。
3. **测试与契约同目录**：`thread.test.ts`、`ashare-stocks.test.ts`、`log/redact.test.ts` 紧邻被测文件，便于在改动契约时同步补测。

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [agent-host.ts:1-200](file://src/shared/agent-host.ts#L1-L200)

## 核心组件

按“契约族”划分，`src/shared` 包含七个互相支撑的部分：

| 契约族 | 主要文件 | 承担的问题 |
| --- | --- | --- |
| IPC（窗口桥） | [ipc.ts](file://src/shared/ipc.ts) | Renderer 与 Main 之间每个 `invoke` 通道、事件通道、单向消息，以及 `window.kettu` 的完整 API 形状 |
| Host 控制 | [host-control.ts](file://src/shared/host-control.ts) | Main 与 Agent Host 之间的启动、配置、密钥、请求/应答与宿主状态上报 |
| 端口 RPC | [port-channel.ts](file://src/shared/port-channel.ts)、[port-rpc.ts](file://src/shared/port-rpc.ts) | 所有 MessagePort 上的统一信封、错误码、连接状态与错误类型 |
| Renderer ↔ Host 能力契约 | [agent-host.ts](file://src/shared/agent-host.ts) | `HostContract` 方法表、`HOST_METHODS` 运行时白名单、`HostEvent` 事件联合、`AgentsApi` 调用面 |
| 领域模型 | [thread.ts](file://src/shared/thread.ts) 及同目录领域文件 | 会话、线程、工具调用、审批、Bot、Workflow、Memory、A 股、设置、工件、插件、用量等 |
| 语言包 | `locales/en`、`locales/zh-CN` | 两套语言资源按命名空间一一对应，配合 [locale.ts](file://src/shared/locale.ts) 与 [i18next.d.ts](file://src/shared/i18next.d.ts) 提供类型化键名 |
| 日志与脱敏 | [log/redact.ts](file://src/shared/log/redact.ts)、[log/process-log.ts](file://src/shared/log/process-log.ts) | 敏感信息脱敏规则、进程日志与请求日志的共享常量 |

## 架构总览

从依赖方向看，`src/shared` 内部呈现清晰的分层：**领域模型位于底层**，`agent-host.ts`、`ipc.ts`、`host-control.ts` 在此之上描述“谁能调用什么”，`port-rpc.ts` 与 `port-channel.ts` 则提供与业务无关的传输封装。

```mermaid
graph TB
    subgraph Transport["传输封装层"]
        PC["port-channel.ts<br/>PortChannel / ControlChannel"]
        PR["port-rpc.ts<br/>ToPort / FromPort / PortError"]
    end
    subgraph Control["进程控制层"]
        HC["host-control.ts<br/>MainToHost / HostToMain"]
    end
    subgraph Bridge["窗口桥层"]
        IPC["ipc.ts<br/>IpcInvokeContract / IpcEventContract / KettuApi"]
    end
    subgraph Capability["能力契约层"]
        AH["agent-host.ts<br/>HostContract / HOST_METHODS / HostEvent"]
    end
    subgraph Domain["领域模型层"]
        TH["thread.ts<br/>会话与线程"]
        DOM["settings / agents / artifacts / plugins<br/>ashare / routines / workflow / bots / usage / memory"]
    end
    subgraph Assets["资源与运维"]
        LOC["locales/en 与 locales/zh-CN"]
        LOG["log/ 脱敏与日志常量"]
    end
    IPC --> AH
    IPC --> DOM
    AH --> PR
    AH --> TH
    HC --> TH
    HC --> DOM
    PR --> PC
    TH --> DOM
    LOC --> DOM
```

**图表来源**
- [ipc.ts:1-74](file://src/shared/ipc.ts#L1-L74)
- [host-control.ts:1-45](file://src/shared/host-control.ts#L1-L45)
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [agent-host.ts:1-150](file://src/shared/agent-host.ts#L1-L150)
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)

### 两条主通道

系统存在两条性质不同的通道，理解它们的差别是理解整个契约体系的前提：

1. **窗口桥（IPC）**：Renderer 通过 preload 暴露的 `window.kettu` 与 Main 通信。请求/应答用 `ipcRenderer.invoke`，主进程主动通知用事件通道。这里传递的是“桌面外壳能力”：窗口、对话框、主题、设置、工件缩略图等。
2. **端口（MessagePort）**：Renderer 直接与 Agent Host 对话，preload 只负责把 MessagePort 转交过去。这里传递的是“智能体能力”：方法调用以 `{type:'request', id, method, params}` 信封发送，宿主以 `{type:'response'}`、`{type:'error'}` 或 `{type:'event'}` 回应。

```mermaid
sequenceDiagram
    participant R as "Renderer 窗口"
    participant P as "Preload"
    participant M as "Main 主进程"
    participant H as "Agent Host"
    R->>P: "调用 window.kettu.app.getInfo()"
    P->>M: "ipcRenderer.invoke 通道 app:get-info"
    M-->>P: "AppInfo"
    P-->>R: "Promise 解析"
    M-->>P: "事件通道 settings:changed"
    P-->>R: "onChanged 回调"
    R->>P: "window.kettu.agents.request(method, params)"
    P->>H: "端口信封 request：id / method / params"
    H-->>P: "端口信封 response 或 error"
    H-->>P: "端口信封 event：HostEvent"
    P-->>R: "Promise 结果 / onEvent 监听器"
```

**图表来源**
- [ipc.ts:271-737](file://src/shared/ipc.ts#L271-L737)
- [ipc.ts:739-1182](file://src/shared/ipc.ts#L739-L1182)
- [port-rpc.ts:20-77](file://src/shared/port-rpc.ts#L20-L77)
- [agent-host.ts:3933-3940](file://src/shared/agent-host.ts#L3933-L3940)

## 详细组件分析

### IPC 契约（ipc.ts）

`ipc.ts` 共约 1180 行，是 Main 与 Renderer 之间唯一的窗口级合同。它用五个接口把“通道名 → 参数 → 返回值”全部类型化：

| 契约 | 位置 | 方向 | 用途 |
| --- | --- | --- | --- |
| `IpcInvokeContract` | [ipc.ts:271-639](file://src/shared/ipc.ts#L271-L639) | Renderer → Main，请求/应答 | 每个 `invoke` 通道的 `args` 元组与 `result` 类型 |
| `IpcInvokeChannel` / `IpcInvokeArgs` / `IpcInvokeResult` | [ipc.ts:641-643](file://src/shared/ipc.ts#L641-L643) | 类型工具 | 以通道名为键派生参数与返回值，preload 与页面共享同一推导 |
| `IpcEventContract` | [ipc.ts:645-694](file://src/shared/ipc.ts#L645-L694) | Main → Renderer，单向推送 | 设置变更、主题变更、窗口焦点、浏览器状态、菜单命令等 |
| `IpcSendContract` | [ipc.ts:696-722](file://src/shared/ipc.ts#L696-L722) | Renderer → Main，不等待应答 | 页面可见性、未保存文件清单、性能交互标记等 |
| `PreloadEventContract` | [ipc.ts:732-736](file://src/shared/ipc.ts#L732-L736) | Main → Preload，不进入页面 | `agent-host:port` 的 MessagePort 转交与 `agent-host:reset` 重置通知 |
| `KettuApi` | [ipc.ts:738-1182](file://src/shared/ipc.ts#L738-L1182) | preload 暴露面 | `window.kettu` 的分组方法、订阅函数与只读属性 |

此外，`ipc.ts` 还定义了若干跨通道复用的外壳类型：`AppInfo`、`ActionReport`、`QuitRequest`、`RunningWork`、`AppCommand`、`AllowedSites`，以及工件页面的各类事件负载（`ArtifactBlockedEvent`、`ArtifactNavigatedEvent`、`ArtifactPageErrorEvent` 等），集中在 [ipc.ts:75-260](file://src/shared/ipc.ts#L75-L260)。

#### KettuApi 的分组结构

`window.kettu` 按业务域分组，每组的方法与同名的 `invoke` 通道一一对应：

| 分组 | 起始位置 | 典型内容 |
| --- | --- | --- |
| `ashareStocks` | [ipc.ts:754](file://src/shared/ipc.ts#L754) | 股票档案、板块、交易预案、研究论点的读写与撤销，`onChanged` 订阅 |
| `app` | [ipc.ts:781](file://src/shared/ipc.ts#L781) | 应用信息、默认浏览器、区域截图、退出确认、全屏与焦点订阅 |
| `artifacts` | [ipc.ts:808](file://src/shared/ipc.ts#L808) | 工件打开/关闭、缩略图、导出、页面图像 |
| `genui` | [ipc.ts:877](file://src/shared/ipc.ts#L877) | 隔离的 GenUI 页面框架打开与释放 |
| `marketplace` | [ipc.ts:885](file://src/shared/ipc.ts#L885) | 市场目录、密钥状态与服务连接 |
| `settings` | [ipc.ts:893](file://src/shared/ipc.ts#L893) | 读取与部分更新设置 |
| `themes` | [ipc.ts:912](file://src/shared/ipc.ts#L912) | 主题安装、替换、移除、导出与目录 |
| `avatars` / `loginItem` | [ipc.ts:931](file://src/shared/ipc.ts#L931) | 头像加载、登录项状态 |
| `dialogs` | [ipc.ts:938](file://src/shared/ipc.ts#L938) | 选择项目、仓库、智能体程序与附件 |
| `debug` / `diagnostics` | [ipc.ts:964](file://src/shared/ipc.ts#L964) | 调试状态、重启调试、诊断动作上报 |
| `shell` / `editors` / `media` | [ipc.ts:975](file://src/shared/ipc.ts#L975) | 显示数据目录、外部编辑器、媒体复制与另存 |
| `notifications` / `island` | [ipc.ts:1002](file://src/shared/ipc.ts#L1002) | 通知测试、声音预览、灵动岛状态 |
| `nativePlugins` | [ipc.ts:1016](file://src/shared/ipc.ts#L1016) | 原生插件列表、安装、启停、更新与回滚 |
| `fileAccess` | [ipc.ts:1028](file://src/shared/ipc.ts#L1028) | 文件访问探测与授权结果 |
| `browser` | [ipc.ts:1034](file://src/shared/ipc.ts#L1034) | 内嵌浏览器状态、标签、查找、控制台错误、标注 |
| `signIns` | [ipc.ts:1156](file://src/shared/ipc.ts#L1156) | 登录选择、登录请求与结果 |
| `attachments` | [ipc.ts:1167](file://src/shared/ipc.ts#L1167) | 附件授权与剪贴板文件授权 |

这种“一个 `invoke` 通道 + 一个 `KettuApi` 方法”的镜像关系，使得 preload 几乎只是机械转发；真正的约束来自类型：如果通道参数改了而 `KettuApi` 没改，或反之，TypeScript 会立即报错。

**章节来源**
- [ipc.ts:75-260](file://src/shared/ipc.ts#L75-L260)
- [ipc.ts:271-643](file://src/shared/ipc.ts#L271-L643)
- [ipc.ts:645-737](file://src/shared/ipc.ts#L645-L737)
- [ipc.ts:739-1182](file://src/shared/ipc.ts#L739-L1182)

### Host 控制契约（host-control.ts）

`host-control.ts` 描述 Main 与 Agent Host 之间的**控制面**，与 Renderer 通过端口调用的**能力面**（`agent-host.ts`）相互独立。它由两个大联合类型组成：

| 联合类型 | 位置 | 方向 | 形态 |
| --- | --- | --- | --- |
| `MainToHost` | [host-control.ts:43-159](file://src/shared/host-control.ts#L43-L159) | Main → Host | 启动参数、窗口连接、设置推送、密钥下发、以 `requestId` / `callId` 标识的请求 |
| `HostToMain` | [host-control.ts:267-404](file://src/shared/host-control.ts#L267-L404) | Host → Main | 就绪通知、注意力事件、忙碌统计、工件/浏览器/设置调用、宿主停止 |

请求/应答通过两类关联键配对：

- **`requestId`**：用于“宿主向 Main 要一个结果”的场景，如忙碌会话列表、工件内容、工件列表、工件导入、工件运行时回答、附件授权、浏览器来源询问、外部 MCP 状态。
- **`callId`**：用于“宿主请求 Main 执行一次动作并回报”的场景，如回收站、揭示路径、打开浏览器、解析代理、设置调用、A 股工具调用、文件访问探测。

#### 启动与连接

`host:init` 一次性下发宿主运行所需的全套上下文：用户数据目录、应用版本、平台、是否打包、Node 运行时路径、各辅助入口路径（线程 worker、用量 worker、会话路由、Cline 宿主、MCP 桥接）、初始设置与可选的 UA/代理能力标记。`host:connect` 则把一个窗口接到宿主上，并允许声明它只关心的事件列表，从而避免无关事件穿透到不关心它们的窗口。

#### 状态上报

`HostActivitySnapshot` 把宿主侧的实时活动压缩成一份快照：运行中的会话、出错与已结束的会话、限额状态、等待元数据；配合 `BusySession`、`BusyCounts`、`AgentProcess`，Main 可以在不轮询宿主的情况下维护托盘、菜单栏与通知。

```mermaid
sequenceDiagram
    participant M as "Main 主进程"
    participant H as "Agent Host"
    M->>H: "host:init：路径 / 设置 / Node 运行时"
    M->>H: "host:connect：windowId 与事件过滤"
    H-->>M: "host:ready"
    M->>H: "host:settings：设置变更"
    M->>H: "host:market-keys：密钥轮换"
    H->>M: "host:settings-call 请求读取或修改设置"
    M-->>H: "settings-result"
    H->>M: "host:attention：权限请求 / 轮次结束 / 限额"
    H->>M: "host:live-activity：实时活动快照"
    M->>H: "host:shutdown"
    H-->>M: "host:stopped"
```

**图表来源**
- [host-control.ts:43-159](file://src/shared/host-control.ts#L43-L159)
- [host-control.ts:160-266](file://src/shared/host-control.ts#L160-L266)
- [host-control.ts:267-404](file://src/shared/host-control.ts#L267-L404)

**章节来源**
- [host-control.ts:1-45](file://src/shared/host-control.ts#L1-L45)
- [host-control.ts:43-159](file://src/shared/host-control.ts#L43-L159)
- [host-control.ts:160-266](file://src/shared/host-control.ts#L160-L266)
- [host-control.ts:267-404](file://src/shared/host-control.ts#L267-L404)

### 端口 RPC 与通道（port-channel.ts、port-rpc.ts）

这两个文件刻意保持极薄，因为它们承载的是“任何宿主、任何载体都成立”的通信规则。

#### 通道抽象

`PortChannel` 描述“一个客户端到宿主的一条端口”：可以发送 JSON 值、注册消息监听、注册关闭监听、关闭端口；并且明确规定**在监听器注册之前到达的消息会排队等待**。`ControlChannel` 描述“宿主回到启动它的进程”的控制链路。二者合起来覆盖桌面应用中的 MessagePort，以及 Node.js 下通过 `fork` 的 IPC 和本地套接字承载的同类通信。

#### RPC 信封

| 类型 | 位置 | 说明 |
| --- | --- | --- |
| `ToPort` | [port-rpc.ts:24-26](file://src/shared/port-rpc.ts#L24-L26) | 客户端发往宿主：`request`（带 `id`、`method`、`params`）或 `notify`（无应答） |
| `FromPort` | [port-rpc.ts:28-31](file://src/shared/port-rpc.ts#L28-L31) | 宿主回给客户端：`response`、`error` 或 `event` |
| `PortError` | [port-rpc.ts:18-24](file://src/shared/port-rpc.ts#L18-L24) | 统一错误载荷：`code`、面向用户的 `message`、可选的英文 `log` 与附带 `data` |
| `PortConnectionState` | [port-rpc.ts:40](file://src/shared/port-rpc.ts#L40) | 端口生命周期状态 |
| `PortRequestError` | [port-rpc.ts:43-52](file://src/shared/port-rpc.ts#L43-L52) | 到达渲染进程后保留 `code` 与 `data` 的 `Error` 子类 |
| `isPortError` / `portErrorCode` | [port-rpc.ts:54-77](file://src/shared/port-rpc.ts#L54-L77) | 结构判定与错误码提取工具 |

错误码本身就是一份“失败语义字典”，可分为四组：

| 分组 | 错误码 | 含义 |
| --- | --- | --- |
| 调用方问题 | `invalid_params`、`unknown_method`、`not_found`、`busy`、`restricted`、`forbidden` | 参数不合法、方法不存在、目标缺失、宿主繁忙、权限受限、角色不允许 |
| 智能体与依赖 | `agent_unavailable`、`auth_required`、`agent_error`、`git_error`、`conflict` | 智能体不可用、需要登录、智能体报错、版本控制冲突 |
| 宿主生命周期 | `host_restarted`、`window_revoked`、`unavailable`、`host_offline`、`timeout` | 宿主重启、窗口 IPC 被撤销、服务不可用、目标宿主离线、等待超时 |
| 兜底 | `internal` | 未归类的内部错误 |

`PortConnectionState` 的取值把“连接质量”显式化：`connected` 表示可用；`reconnecting` 表示宿主重启或会话丢失，界面需要重新读取；`resuming` 表示连接中断但宿主保留了会话；`failed` 表示已放弃；`revoked` 表示 Main 撤销了该窗口的 IPC 访问，直到窗口重载。

```mermaid
flowchart TD
    Start["端口收到一条 FromPort 消息"] --> Kind{"消息类型"}
    Kind -->|"response"| Resolve["按 id 解析对应 Promise"]
    Kind -->|"error"| Wrap["构造 PortRequestError<br/>保留 code 与 data"]
    Kind -->|"event"| Emit["派发给 onEvent 监听器"]
    Wrap --> Caller{"调用方处理"}
    Caller -->|"host_restarted"| Reconnect["进入 reconnecting，重新读取界面状态"]
    Caller -->|"window_revoked"| Revoked["进入 revoked，等待窗口重载"]
    Caller -->|"timeout"| Retry["提示超时，由用户重试"]
    Caller -->|"其他"| Show["按 message 展示用户可读错误"]
```

**图表来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)

**章节来源**
- [port-channel.ts:1-17](file://src/shared/port-channel.ts#L1-L17)
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)

### Renderer ↔ Host 契约（agent-host.ts）

`agent-host.ts` 约 3940 行，是整个共享包中最大的能力契约文件。它的设计可以概括为“**一份对象类型 + 一份运行时名单 + 一组事件 + 一个调用门面**”：

| 构件 | 位置 | 作用 |
| --- | --- | --- |
| `HostContract` | [agent-host.ts:1505-3306](file://src/shared/agent-host.ts#L1505-L3306) | 以方法名为键，声明每个方法的 `params` 与 `result`；个别方法另有 `deviceResult` 供配对设备使用 |
| `HostMethod` / `HostParams` / `HostResult` / `DeviceResult` | [agent-host.ts:3308-3316](file://src/shared/agent-host.ts#L3308-L3316) | 从 `HostContract` 派生方法名、参数、返回值与设备侧返回值 |
| `REMOVED_PLUGIN_METHODS` | [agent-host.ts:3319-3329](file://src/shared/agent-host.ts#L3319-L3329) | 已不再支持的插件管理方法名单，宿主统一以“已移除”错误回应 |
| `HOST_METHODS` | [agent-host.ts:3331-3815](file://src/shared/agent-host.ts#L3331-L3815) | 运行时可调用的方法白名单，与 `HostContract` 的键一一对应 |
| `HostEvent` | [agent-host.ts:3816-3932](file://src/shared/agent-host.ts#L3816-L3932) | 宿主主动推送的事件联合，覆盖会话、智能体、项目、工件、例行任务、Bot、浏览器等 |
| `AgentsApi` | [agent-host.ts:3933-3940](file://src/shared/agent-host.ts#L3933-L3940) | 渲染进程实际持有的门面：`request`、`onEvent`、`onConnection`、`restart` |

#### 命名空间与方法表

方法名以点号前缀分段，形成稳定的命名空间：`agents.*` 覆盖智能体探测、登录、安装、更新、限额与配置；`mcp.*` 覆盖 MCP 状态、令牌轮换与外部 MCP；`market.*` 覆盖市场目录、搜索、MCP 发现与切换、连接管理；`sessions.*` 覆盖会话级操作（例如 `sessions.setProvider` 切换模型服务商）。`HOST_METHODS` 数组按命名空间顺序排列，便于人工比对，也便于测试检查“契约键集合 = 运行时名单集合”。

`HOST_METHODS` 是运行时白名单，而不是类型装饰：即使某个方法名在 `HostContract` 中存在，只要没有进入 `HOST_METHODS`，宿主端的分发就可能以 `unknown_method` 拒绝。因此**新增方法必须同时改三处**：`HostContract`、`HOST_METHODS`、宿主端实现。

#### 事件契约

`HostEvent` 采用“领域前缀 + 动作”的命名方式，典型类别包括：

| 事件族 | 代表事件 | 用途 |
| --- | --- | --- |
| 会话 | `session.patches`、`session.summary`、`session.removed`、`session.returned`、`session.viewers` | 线程增量补丁、摘要更新、会话移除与观看者变化 |
| 智能体 | `agent.status`、`agent.removed`、`agent.options`、`agents.signInLink` | 状态刷新、选项读取结果、登录链接下发 |
| 项目与环境 | `projects.changed`、`environment.changed`、`files.changed` | 项目列表、环境信息、文件变更通知 |
| 用量与负载 | `usage.changed`、`usage.status`、`host.load`、`idleRelease.changed` | 用量刷新、用量状态、宿主负载、空闲释放 |
| 市场与 MCP | `market.keysChanged`、`market.discoveryChanged`、`market.mcpTerminalChanged`、`market.connectionChanged` | 密钥、发现、切换与连接状态 |
| 工件 | `artifacts.changed`、`artifacts.version`、`artifacts.seen`、`artifacts.writing`、`artifacts.activity`、`artifacts.comments`、`artifacts.canvas`、`artifacts.runtime` | 工件列表、版本、写入位置、协作活动、评论、画布与运行时流 |
| 例行任务与工作流 | `routine.changed`、`routine.removed`、`routine.run`、`task.changed`、`workflows.changed`、`workflows.suggestion` | 例行任务、任务交付卡片与工作流建议 |
| Bot | `bot.changed`、`bot.removed`、`bot.request`、`bot.memoryProposals`、`bot.channelsChanged`、`bot.targetsChanged` | Bot 定义、待办请求、记忆提案与渠道状态 |
| 浏览器 | `browser.call`、`browser.originDecided`、`browser.turnEnded`、`browser.askAnswered`、`browser.tabs` | 页面调用、来源决策、轮次结束、卡片答复与标签同步 |
| 服务商 | `providers.changed`、`agentProviders.changed` | 模型服务商与智能体服务商绑定变化 |

这套设计的价值在于：渲染进程只需要维护一个 `onEvent` 监听器，按 `type` 分发即可；而事件负载全部来自共享类型，宿主不需要知道界面如何渲染。

**章节来源**
- [agent-host.ts:1-200](file://src/shared/agent-host.ts#L1-L200)
- [agent-host.ts:1505-3316](file://src/shared/agent-host.ts#L1505-L3316)
- [agent-host.ts:3319-3815](file://src/shared/agent-host.ts#L3319-L3815)
- [agent-host.ts:3816-3940](file://src/shared/agent-host.ts#L3816-L3940)

### 领域模型（thread.ts 与同族文件）

#### 会话与线程总模型

`thread.ts` 约 4256 行，是共享包第二大文件，也是“Kettu 自己的会话与线程模型”。它的文件头明确了一个关键设计：**它从不导入 ACP 类型，只有 `src/agent-host/acp/` 中的映射器才接触 ACP**。这保证了领域模型与具体智能体协议解耦。

| 模型层 | 代表类型 | 位置 | 说明 |
| --- | --- | --- | --- |
| 会话状态 | `SessionStatus` | [thread.ts:131-139](file://src/shared/thread.ts#L131-L139) | `starting`、`auth_required`、`ready`、`running`、`awaiting_permission`、`failed`、`closed` |
| 会话视图 | `SessionView` | [thread.ts:147-228](file://src/shared/thread.ts#L147-L228) | 会话 id、智能体、项目路径、状态、标题、模型服务商、配置项、命令、用量 |
| 会话快照 | `SessionSnapshot` / `OlderPage` | [thread.ts:2408-2427](file://src/shared/thread.ts#L2408-L2427) | 首屏快照与向前分页 |
| 线程状态 | `ThreadState` | [thread.ts:2508-2514](file://src/shared/thread.ts#L2508-L2514) | 以 `order` 与 `byId` 维护条目顺序与索引 |
| 线程条目 | `ThreadEntry` | [thread.ts:1007-1129](file://src/shared/thread.ts#L1007-L1129) | 所有条目的可辨识联合，按 `kind` 区分 |
| 补丁 | `Patch` / `PatchBatch` / `EntryChanges` | [thread.ts:2386-2403](file://src/shared/thread.ts#L2386-L2403) | 单条目的字段增量与批量投递 |
| 来源标记 | `FromSession`、`FromSessionEnded`、`FromKettuEvent`、`FromHandoff`、`FromBot`、`FromChannel` | [thread.ts:430-855](file://src/shared/thread.ts#L430-L855) | 谁发起了这次轮次、交接了什么、来自哪个 Bot 或渠道 |

`SessionUsage`、`TokenTotals`、`SubagentInfo`、`ConfigOption`、`SlashCommand` 等类型把“用量、子智能体、配置项、斜杠命令”纳入同一模型，使渲染进程可以用统一的组件渲染不同智能体的会话。

#### 线程条目的家族

`ThreadEntry` 是一个大型可辨识联合，覆盖了会话中可能出现的一切内容。按领域可归为以下家族：

| 家族 | 代表接口 | 位置 |
| --- | --- | --- |
| 用户消息与附件 | `UserContent`、`Attachment` | [thread.ts:2318-2352](file://src/shared/thread.ts#L2318-L2352) |
| 计划 | `PlanItem`、`PlanEntry` | [thread.ts:2354-2406](file://src/shared/thread.ts#L2354-L2406) |
| 工具调用 | `ToolEntry`、`ToolKind`、`ToolContent`、`DiffHunk` | [thread.ts:2097-2212](file://src/shared/thread.ts#L2097-L2212) |
| 审批与问答 | `PendingPermission`、`PermissionOption`、`PendingQuestion`、`PendingElicitation`、`FormField` | [thread.ts:2214-2316](file://src/shared/thread.ts#L2214-L2316) |
| 版本控制 | `GitEntry` | [thread.ts:1208-1231](file://src/shared/thread.ts#L1208-L1231) |
| 工件 | `ArtifactEntry`、`ArtifactAction` | [thread.ts:1232-1254](file://src/shared/thread.ts#L1232-L1254) |
| GenUI 与决策 | `GenUiEntry`、`DecisionEntry`、`DecisionFallbackImage` | [thread.ts:1255-1320](file://src/shared/thread.ts#L1255-L1320) |
| 浏览器来源 | `BrowserOriginEntry` | [thread.ts:1321-1338](file://src/shared/thread.ts#L1321-L1338) |
| 控制与面访问 | `ControlAskEntry`、`ControlNoteEntry`、`SurfaceAccessEntry` | [thread.ts:1339-1402](file://src/shared/thread.ts#L1339-L1402) |
| 文件访问 | `FileAccessEntry` | [thread.ts:1403-1427](file://src/shared/thread.ts#L1403-L1427) |
| 项目 MCP / Hooks | `ProjectMcpEntry`、`ProjectHooksEntry` | [thread.ts:1428-1506](file://src/shared/thread.ts#L1428-L1506) |
| 问题报告 | `ProblemReportEntry` | [thread.ts:1507-1548](file://src/shared/thread.ts#L1507-L1548) |
| 任务交付与委派 | `TaskDeliveryEntry`、`RemoteDelegationEntry` | [thread.ts:1549-1609](file://src/shared/thread.ts#L1549-L1609) |
| 设置变更 | `SettingsChangeEntry`、`SettingChangeItem` | [thread.ts:1610-1659](file://src/shared/thread.ts#L1610-L1659) |
| 例行任务 | `RoutineChangeEntry`、`RoutineCardFields` | [thread.ts:1660-1720](file://src/shared/thread.ts#L1660-L1720) |
| MCP 变更 | `McpChangeEntry`、`McpSwitchItem` | [thread.ts:1721-1791](file://src/shared/thread.ts#L1721-L1791) |
| Bot | `BotChangeEntry`、`BotDispatchEntry`、`BotReceiptEntry`、`BotHandoffEntry` 等 | [thread.ts:1792-2063](file://src/shared/thread.ts#L1792-L2063) |
| 记忆写入 | `MemoryWriteEntry` | [thread.ts:2064-2096](file://src/shared/thread.ts#L2064-L2096) |
| 插件挂载与拒答 | `PluginAttached`、`PluginDenialEntry`、`TakeoverEntry` | [thread.ts:1164-1207](file://src/shared/thread.ts#L1164-L1207) |

每种条目都配套 `EntryChanges = Partial<DistributiveOmit<ThreadEntry, 'kind' | 'id'>>`，让补丁可以只表达“某个字段变了”，而无需重发整条记录。

#### 工具调用与审批

工具模型分为“调用摘要”与“内容分片”：

- `ToolKind` 与 `ToolEntry` 描述一次工具调用的身份、状态与内容；
- `ToolContent` 描述内容分片，`DiffHunk` 描述代码差异；
- `ToolContentDigest`、`ToolInputDigest`、`DigestedToolEntry` 提供“只保留摘要、丢弃大块内容”的传输形态，用于大历史会话的首屏加载。

审批模型覆盖三种交互：权限选项（允许一次/总是允许/拒绝）、问题（单选/多选/表单）与引导式表单（`FormField`、`FormChoice`、`FormValues`、`AnsweredField`）。`PermissionKind` 与 `StopReason` 以固定枚举表达结果，避免各进程自行拼字符串。

#### 补丁应用与线程状态

线程更新不是“重发整个列表”，而是“发送补丁 + 客户端合并”。`applyPatches` 在 `ThreadState` 上按 id 定位条目、合并字段、维护顺序；`coalescePatches` 在应用前合并同一目标的连续补丁，减少重复计算。对于确实不存在的条目，抛出 `UnknownEntryError`，而不是静默创建。

```mermaid
classDiagram
    class SessionView {
        +string id
        +AgentId agentId
        +string projectPath
        +SessionStatus status
        +string title
    }
    class ThreadState {
        +string[] order
        +Record byId
    }
    class PatchBatch {
        +Patch[] patches
    }
    class Patch {
        +string id
        +EntryChanges changes
    }
    class ToolEntry {
        +ToolKind kind
        +ToolContent[] content
    }
    class PendingPermission {
        +string requestId
        +PermissionOption[] options
    }
    class SessionSnapshot {
        +SessionView[] sessions
        +ThreadEntry[] entries
    }
    SessionView --> SessionSnapshot : "参与快照"
    SessionSnapshot --> ThreadState : "恢复为线程状态"
    ThreadState o-- ToolEntry : "包含条目"
    PatchBatch --> Patch : "批量投递"
    Patch --> ThreadState : "按 id 应用"
    ToolEntry --> PendingPermission : "可能触发审批"
```

**图表来源**
- [thread.ts:131-228](file://src/shared/thread.ts#L131-L228)
- [thread.ts:1007-1129](file://src/shared/thread.ts#L1007-L1129)
- [thread.ts:2097-2316](file://src/shared/thread.ts#L2097-L2316)
- [thread.ts:2386-2514](file://src/shared/thread.ts#L2386-L2514)

```mermaid
flowchart TD
    Start["收到 PatchBatch"] --> Coalesce["coalescePatches 合并连续补丁"]
    Coalesce --> Loop{"还有待应用补丁?"}
    Loop -->|"是"| Locate["在 ThreadState 的 byId 中定位条目"]
    Locate --> Exists{"条目存在?"}
    Exists -->|"否"| Unknown["抛出 UnknownEntryError"]
    Exists -->|"是"| Merge["把 EntryChanges 合并进条目"]
    Merge --> IsNew{"是否为新增条目?"}
    IsNew -->|"是"| Insert["写入 order 与 byId"]
    IsNew -->|"否"| Keep["保留原有顺序"]
    Insert --> Loop
    Keep --> Loop
    Loop -->|"否"| Done["返回新的 ThreadState"]
```

**图表来源**
- [thread.ts:2386-2403](file://src/shared/thread.ts#L2386-L2403)
- [thread.ts:2515-2538](file://src/shared/thread.ts#L2515-L2538)
- [thread.ts:2716-2877](file://src/shared/thread.ts#L2716-L2877)
- [thread.ts:4034-4115](file://src/shared/thread.ts#L4034-L4115)

#### 运行时校验

`thread.ts` 不仅定义类型，还在边界处做结构校验：`isAttachment`、`isUserContent`、`isDiffHunk`、`isToolContent`、`isThreadEntry`。其中 `isThreadEntry` 覆盖全部条目种类，是文件中最长的函数之一，从 [thread.ts:3259](file://src/shared/thread.ts#L3259) 一直延伸到约 4030 行。它的存在意义是：宿主与渲染进程之间、持久化与恢复之间传递的都是 `unknown` 数据，必须在进入模型前完成校验。

**章节来源**
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)
- [thread.ts:131-228](file://src/shared/thread.ts#L131-L228)
- [thread.ts:1007-1720](file://src/shared/thread.ts#L1007-L1720)
- [thread.ts:2097-2514](file://src/shared/thread.ts#L2097-L2514)
- [thread.ts:2716-2877](file://src/shared/thread.ts#L2716-L2877)
- [thread.ts:3053-3258](file://src/shared/thread.ts#L3053-L3258)
- [thread.ts:3259-4034](file://src/shared/thread.ts#L3259-L4034)

### 设置、智能体、工件与插件模型

这四组契约共同支撑“桌面外壳 + 智能体能力”的配置面：

| 文件 | 承载内容 | 关键导出 |
| --- | --- | --- |
| [settings.ts](file://src/shared/settings.ts) | 设置文件、部分更新、宿主设置与智能体颜色 | `SettingsFile`、`SettingsPatch`、`HostSettings`、`AgentColor` |
| [settings-catalog.ts](file://src/shared/settings-catalog.ts) | 设置界面的目录分区与标量值类型 | `CatalogSection`、`SettingScalar` |
| [agents.ts](file://src/shared/agents.ts) | 智能体 id、harness id、内置 harness 常量与判定函数 | `AgentId`、`HarnessId`、`HARNESS_IDS`、`isHarnessId`、`harnessOf` 等 |
| [artifacts.ts](file://src/shared/artifacts.ts) | 工件摘要、内容、会话、写入位置与导入结果 | `ArtifactSummary`、`ArtifactContent`、`ArtifactSession`、`ArtifactImportResult` |
| [artifact-types.ts](file://src/shared/artifact-types.ts) | 工件导出格式与类型信息 | `ArtifactExportFormat`、`ArtifactTypeInfo` |
| [plugins.ts](file://src/shared/plugins.ts) | 已安装插件、插件计划、资源与来源 | `InstalledKettuPlugin`、`PluginPlan`、`PluginResource`、`PluginSource` |

这些文件的共同特点是**纯数据 + 纯判定函数**：不含 IO，不含运行时副作用，因此可以被主进程、宿主与渲染进程同时引用。

**章节来源**
- [settings.ts](file://src/shared/settings.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [agents.ts](file://src/shared/agents.ts)
- [artifacts.ts](file://src/shared/artifacts.ts)
- [artifact-types.ts](file://src/shared/artifact-types.ts)
- [plugins.ts](file://src/shared/plugins.ts)

### A 股契约族（ashare-stocks.ts、ashare-mentions.ts、stock-memory.ts）

A 股能力是本仓库的领域重点，其共享契约由三个文件组成：

| 文件 | 职责 | 关键导出 |
| --- | --- | --- |
| [ashare-stocks.ts](file://src/shared/ashare-stocks.ts) | 股票档案、板块、交易预案、研究论点的模型与工具调用载荷 | `StockProjectMeta`、`StockTradePlan`、`StockThesis`、`StocksRootInfo`、`AshareToolCall`、`AshareToolAnswer`、`AshareStocksChangeEvent` |
| [ashare-mentions.ts](file://src/shared/ashare-mentions.ts) | 会话正文中的股票提及识别 | 提及解析与匹配函数（由单元测试覆盖） |
| [stock-memory.ts](file://src/shared/stock-memory.ts) | 股票研究记忆与研究摘要的模型 | 研究记忆条目与摘要读写所需的类型 |

保存位置与边界必须明确：

- 股票档案、交易预案、研究论点、研究摘要都是**本地 JSON / Markdown 文件**，位于**工作区根目录**或**用户数据目录**；
- 不存在远端服务，也没有网络接口承担这些数据的存储；
- 界面与文档中的 A 股术语统一为：**股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘**，不混用英文别称；
- 所有研究输出（研究论点、研究摘要、大盘复盘等）仅为本地研究记录，**不构成投资建议**。

#### IPC 通道组织

`ipc.ts` 以 `ashare-stocks:` 前缀组织这些能力，可以按用途分组：

| 用途 | 通道 |
| --- | --- |
| 根目录与扫描 | `ashare-stocks:get-root`、`ashare-stocks:choose-root`、`ashare-stocks:scan-root`、`ashare-stocks:ensure-market` |
| 创建与删除 | `ashare-stocks:create`、`ashare-stocks:delete` |
| 股票档案元数据 | `ashare-stocks:read-meta-batch`、`ashare-stocks:update-meta`、`ashare-stocks:undo-role` |
| 板块与自定义板块 | `ashare-stocks:get-pinned-sectors`、`set-sector-pinned`、`get-custom-sectors`、`add-custom-sector`、`remove-custom-sector` |
| 交易预案 | `ashare-stocks:read-plan-batch`、`write-plan`、`delete-plan`、`undo-plan` |
| 研究论点 | `ashare-stocks:read-thesis-batch`、`write-thesis`、`delete-thesis`、`undo-thesis` |
| 会话同步与代码查询 | `ashare-stocks:sync-chat`、`ashare-stocks:lookup-code` |
| 变更事件 | `ashare-stocks:changed` |

`KettuApi.ashareStocks` 对上述通道逐项镜像，并提供 `onChanged` 订阅，界面无需自行轮询。

```mermaid
graph LR
    UI["Renderer 的 A 股界面"] --> API["KettuApi.ashareStocks"]
    API --> IPC["ashare-stocks 开头的 IPC 通道"]
    IPC --> MAIN["Main 的 A 股实现"]
    MAIN --> LOCAL["本地文件<br/>工作区根目录或用户数据目录"]
    AGENT["Agent Host 的 A 股工具"] --> HC["host:ashare-call 与 ashare-result"]
    HC --> MAIN
    MENTION["ashare-mentions.ts<br/>正文提及识别"] --> UI
    MEMORY["stock-memory.ts<br/>研究摘要模型"] --> MAIN
    TEST["ashare-stocks.test.ts<br/>契约回归"] --> MAIN
```

**图表来源**
- [ipc.ts:271-320](file://src/shared/ipc.ts#L271-L320)
- [ipc.ts:754-780](file://src/shared/ipc.ts#L754-L780)
- [host-control.ts:43-159](file://src/shared/host-control.ts#L43-L159)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)

**章节来源**
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [stock-memory.ts](file://src/shared/stock-memory.ts)
- [ipc.ts:271-320](file://src/shared/ipc.ts#L271-L320)

### 例行任务、工作流、Bot、记忆与用量

| 文件 | 承载内容 | 关键导出 |
| --- | --- | --- |
| [routines.ts](file://src/shared/routines.ts) | 例行任务的草稿、视图、运行记录、调度与权限范围 | `RoutineDraft`、`RoutineView`、`RoutineRun`、`Schedule`、`PermissionScope`、`ROUTINE_PATH_CHARS`、`ROUTINE_READ_ROOTS_LIMIT` |
| [workflow.ts](file://src/shared/workflow.ts) | 工作流与任务交付模型 | `TaskDeliverable` 及工作流建议相关类型 |
| [bots.ts](file://src/shared/bots.ts) | Bot 定义、渠道绑定、授权等级、请求与空间 | `BotView`、`BotChannelView`、`BotRequest`、`BotGrantLevel`、`BotSessionRef` |
| [bot-delivery.ts](file://src/shared/bot-delivery.ts) | Bot 工作投递动作与解析 | `BotDelivery`、`BotDeliveryAction`、解析函数 |
| [memory.ts](file://src/shared/memory.ts) | 记忆条目、草稿、范围与导入结果 | `MemoryEntry`、`MemoryDraft`、`MemoryScope`、`MemoryOverview` |
| [usage.ts](file://src/shared/usage.ts) | 用量读数与状态 | `UsageStatus` 等 |

这些契约与 `HostEvent` 中的 `routine.changed`、`task.changed`、`workflows.changed`、`bot.changed`、`memory.changed`、`usage.status` 等事件严格配套：事件负载类型直接来自这些文件，宿主无需在推送时另行组装形状。

**章节来源**
- [routines.ts](file://src/shared/routines.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [memory.ts](file://src/shared/memory.ts)
- [usage.ts](file://src/shared/usage.ts)
- [agent-host.ts:3816-3932](file://src/shared/agent-host.ts#L3816-L3932)

### 语言包（locales/en 与 locales/zh-CN）

界面文案不属于“进程间协议”，但属于“共享资源契约”：同一个键必须在两套语言中同时存在，否则界面会出现回退或空白。

| 构件 | 位置 | 作用 |
| --- | --- | --- |
| 语言枚举 | [locale.ts](file://src/shared/locale.ts) | `Locale` 类型，供 `KettuApi.systemLocale` 与设置使用 |
| i18next 类型增强 | [i18next.d.ts](file://src/shared/i18next.d.ts) | 让 `t()` 的键名获得类型检查，缺失键在编译期暴露 |
| 英文资源 | [locales/en/app.json](file://src/shared/locales/en/app.json)、[locales/en/settings.json](file://src/shared/locales/en/settings.json) 等 32 个命名空间 | 英文文案 |
| 中文资源 | [locales/zh-CN/app.json](file://src/shared/locales/zh-CN/app.json)、[locales/zh-CN/settings.json](file://src/shared/locales/zh-CN/settings.json) 等 32 个命名空间 | 简体中文文案，键集合与英文一一对应 |

命名空间按界面域拆分：`app`、`settings`、`session`、`sidebar`、`composer`、`artifacts`、`bots`、`browser`、`routines`、`tasks`、`usage`、`viewers`、`marketplace`、`plugin-views`、`tray`、`updates`、`web` 等。两套目录的文件名完全一致，便于逐命名空间比对。

需要注意：`i18next` 在 shared 中是 **devDependency**，只用于类型，不进入运行时依赖；真正的 i18next 运行时由使用方提供。

**章节来源**
- [locale.ts](file://src/shared/locale.ts)
- [i18next.d.ts](file://src/shared/i18next.d.ts)
- [locales/en/app.json](file://src/shared/locales/en/app.json)
- [locales/zh-CN/app.json](file://src/shared/locales/zh-CN/app.json)
- [locales/en/settings.json](file://src/shared/locales/en/settings.json)
- [locales/zh-CN/settings.json](file://src/shared/locales/zh-CN/settings.json)
- [package.json:15-18](file://src/shared/package.json#L15-L18)

### 日志与脱敏常量

日志相关代码位于 `src/shared/log/`，其定位是“多个进程共享的日志语义”，而不是某个进程的日志实现：

| 文件 | 作用 |
| --- | --- |
| [log/redact.ts](file://src/shared/log/redact.ts) | 敏感信息脱敏规则与常量，所有进程写日志前共用同一套判定 |
| [log/redact.test.ts](file://src/shared/log/redact.test.ts) | 脱敏规则的回归测试，防止规则改动导致泄漏 |
| [log/process-log.ts](file://src/shared/log/process-log.ts) | 进程日志的共享格式与写入约定 |
| [log/requests.ts](file://src/shared/log/requests.ts) | 请求日志的共享结构 |
| [debug.ts](file://src/shared/debug.ts) | 调试状态模型，配合 `debug:get`、`debug:changed` 使用 |

需要强调的边界是：`log/**` 面向 Node 运行时（文件写入、轮转），因此被 [tsconfig.json:28-29](file://src/shared/tsconfig.json#L28-L29) 从共享类型检查中排除。这不代表它不属于共享资源，而是代表它**不能出现在浏览器侧的类型图中**。脱敏规则本身必须保持纯函数化，才能被两侧同时引用。

**章节来源**
- [log/redact.ts](file://src/shared/log/redact.ts)
- [log/redact.test.ts](file://src/shared/log/redact.test.ts)
- [log/process-log.ts](file://src/shared/log/process-log.ts)
- [log/requests.ts](file://src/shared/log/requests.ts)
- [debug.ts](file://src/shared/debug.ts)
- [tsconfig.json:26-33](file://src/shared/tsconfig.json#L26-L33)

### 其他被复用的领域契约

线程与宿主契约依赖一批“小组件式”的领域文件，它们各自只负责一个概念：

| 文件 | 概念 |
| --- | --- |
| [browser.ts](file://src/shared/browser.ts) | 内嵌浏览器状态、标签、来源决策与标注事件 |
| [control.ts](file://src/shared/control.ts) | 控制面步骤、表面、访问决策与结果 |
| [file-access.ts](file://src/shared/file-access.ts) | 文件访问模式、结果与复制记录 |
| [genui.ts](file://src/shared/genui.ts) | GenUI 规范、状态、交互与提交 |
| [decision.ts](file://src/shared/decision.ts) | 决策卡片的选项、快照与答案 |
| [prompt-cache.ts](file://src/shared/prompt-cache.ts) | 提示缓存丢弃原因与轮次缓存汇总 |
| [turn-usage.ts](file://src/shared/turn-usage.ts) | 单轮用量与模型用量 |

这些文件被 `thread.ts` 直接引用，构成线程条目中“交互型内容”的类型基础。

**章节来源**
- [browser.ts](file://src/shared/browser.ts)
- [control.ts](file://src/shared/control.ts)
- [file-access.ts](file://src/shared/file-access.ts)
- [genui.ts](file://src/shared/genui.ts)
- [decision.ts](file://src/shared/decision.ts)
- [prompt-cache.ts](file://src/shared/prompt-cache.ts)
- [turn-usage.ts](file://src/shared/turn-usage.ts)
- [thread.ts:20-105](file://src/shared/thread.ts#L20-L105)

## 契约变更流程

修改共享契约的正确顺序是固定的：**先改 shared → 同步实现 → 同步类型声明 → 补测试**。顺序颠倒会导致“实现先行、契约滞后”，最终出现各进程各写一份形状的退化。

```mermaid
flowchart LR
    A["1 修改 src/shared 中的契约"] --> B["2 同步实现：Agent Host / Main / Renderer"]
    B --> C["3 同步类型声明：IPC 通道、HostContract、preload 暴露面"]
    C --> D["4 补测试：thread.test.ts、ashare-stocks.test.ts 等"]
    D --> E["5 运行 @kettu/shared 的类型检查"]
```

**图表来源**
- [package.json:7-9](file://src/shared/package.json#L7-L9)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [thread.test.ts](file://src/shared/thread.test.ts)

### 示例一：新增一个 HOST_METHODS 方法

假设要新增一个名为 `agents.readSomething` 的宿主方法。完整改动应覆盖以下步骤：

1. **在 `HostContract` 中声明方法**  
   在 [agent-host.ts:1505-3306](file://src/shared/agent-host.ts#L1505-L3306) 的 `HostContract` 里增加一个以方法名为键的条目，写明 `params` 与 `result`；如果该方法还需要给配对设备返回不同形状，额外声明 `deviceResult`，`DeviceResult` 会自动取用。参数尽量使用共享包中已有的领域类型，避免 `unknown` 或内联匿名结构。
2. **把方法名加入 `HOST_METHODS`**  
   在 [agent-host.ts:3331-3815](file://src/shared/agent-host.ts#L3331-L3815) 的 `HOST_METHODS` 数组中加入同一字符串，并按命名空间顺序放置。`HOST_METHODS` 是运行时白名单，缺失会导致宿主以 `unknown_method` 拒绝调用（错误码定义见 [port-rpc.ts:4-16](file://src/shared/port-rpc.ts#L4-L16)）。
3. **在宿主端实现分发**  
   在 Agent Host 的方法分发处增加该方法的处理器，返回 `HostResult` 对应的形状；如果方法需要 Main 配合（例如读写设置、访问密钥、操作文件），同时在 [host-control.ts](file://src/shared/host-control.ts) 增加一对 `MainToHost` / `HostToMain` 消息，并用新的 `requestId` 或 `callId` 关联。
4. **同步类型声明**  
   渲染进程通过 `AgentsApi.request(method, params)` 调用，类型会自动从 `HostMethod`、`HostParams`、`HostResult` 推导；如果这个能力还要通过 `window.kettu` 暴露给页面，则需在 [ipc.ts](file://src/shared/ipc.ts) 的 `IpcInvokeContract` 与 `KettuApi` 中同步增加对应通道与方法。
5. **补测试**  
   至少覆盖：方法名存在于 `HOST_METHODS`、参数形状被宿主接受、错误路径返回正确 `PortErrorCode`。若方法改变事件推送，还需覆盖 [thread.ts](file://src/shared/thread.ts) 中相关事件负载。
6. **执行类型检查**  
   运行 shared 包的 `typecheck` 脚本，确认没有因 `verbatimModuleSyntax` 或 `noUnusedLocals` 导致的导入问题。

一个反向示例是 `REMOVED_PLUGIN_METHODS`：当某组方法不再支持时，保留名字并让宿主统一返回“已移除”错误，比直接删除更安全，因为旧版界面仍可能持有这些方法名。

### 示例二：新增一个线程条目类型

假设要新增一种“研究摘要卡”条目。完整改动应覆盖以下步骤：

1. **定义条目接口**  
   在 [thread.ts:1007-1129](file://src/shared/thread.ts#L1007-L1129) 附近定义新的 `XxxEntry` 接口，包含 `kind`、`id` 与业务字段；字段尽量复用已有领域类型，不要重复定义同义结构。
2. **加入 `ThreadEntry` 联合**  
   把新接口加入 `ThreadEntry` 联合。由于 `EntryChanges` 使用 `DistributiveOmit<ThreadEntry, 'kind' | 'id'>` 生成，加入联合后补丁类型会自动获得该条目的字段集合，无需手写补丁结构。
3. **更新结构校验**  
   在 [thread.ts:3259-4034](file://src/shared/thread.ts#L3259-L4034) 的 `isThreadEntry` 中增加对应分支，校验 `kind` 与必填字段；否则来自宿主或持久化的 `unknown` 数据会被错误接受或错误拒绝。
4. **同步宿主产生端与渲染消费端**  
   在 Agent Host 侧产生该条目，在渲染进程的线程列表中加入渲染分支；若条目需要出现在摘要、搜索或折叠逻辑中，同步更新对应判定函数。
5. **补测试**  
   在 [thread.test.ts](file://src/shared/thread.test.ts) 中增加：合法条目通过校验、缺字段被拒绝、补丁可正确合并、`coalescePatches` 行为符合预期。
6. **检查兼容性**  
   如果是新增 `kind`，旧版本客户端遇到未知 `kind` 时应走 `UnknownEntryError` 或降级展示；如果修改已有条目的字段形状，应通过可选字段与默认值保持向后兼容。

**章节来源**
- [thread.ts:1007-1129](file://src/shared/thread.ts#L1007-L1129)
- [thread.ts:2386-2403](file://src/shared/thread.ts#L2386-L2403)
- [thread.ts:3259-4034](file://src/shared/thread.ts#L3259-L4034)
- [agent-host.ts:1505-3316](file://src/shared/agent-host.ts#L1505-L3316)
- [agent-host.ts:3331-3815](file://src/shared/agent-host.ts#L3331-L3815)
- [host-control.ts:43-404](file://src/shared/host-control.ts#L43-L404)
- [thread.test.ts](file://src/shared/thread.test.ts)

## 大文件导航策略

`agent-host.ts` 约 3940 行、`thread.ts` 约 4256 行，直接通读成本很高。推荐按“导出符号 + 领域锚点”定位，而不是按行号盲翻。

### agent-host.ts 导航表

| 目标 | 锚点 | 大致区间 |
| --- | --- | --- |
| 查看它依赖哪些领域契约 | 文件头部的 `import type` 列表 | [1-200](file://src/shared/agent-host.ts#L1-L200) |
| 智能体状态、安装、账号、限额模型 | `AgentStatus`、`AgentAccount`、`PlanLimit` | [264-806](file://src/shared/agent-host.ts#L264-L806) |
| 智能体选项与各类 harness 设置 | `AgentOptions`、`ClaudeSettings`、`AutoCompactSettings`、`CodebuddySettings` | [807-1000](file://src/shared/agent-host.ts#L807-L1000) |
| 方法契约主体 | `interface HostContract` | [1505-3306](file://src/shared/agent-host.ts#L1505-L3306) |
| 方法名与返回类型派生 | `HostMethod`、`HostParams`、`HostResult`、`DeviceResult` | [3308-3316](file://src/shared/agent-host.ts#L3308-L3316) |
| 已移除方法 | `REMOVED_PLUGIN_METHODS` | [3319-3329](file://src/shared/agent-host.ts#L3319-L3329) |
| 运行时白名单 | `HOST_METHODS` | [3331-3815](file://src/shared/agent-host.ts#L3331-L3815) |
| 事件联合 | `HostEvent` | [3816-3932](file://src/shared/agent-host.ts#L3816-L3932) |
| 调用门面 | `AgentsApi` | [3933-3940](file://src/shared/agent-host.ts#L3933-L3940) |

### thread.ts 导航表

| 目标 | 锚点 | 大致区间 |
| --- | --- | --- |
| 会话状态与视图 | `SessionStatus`、`SessionView` | [131-228](file://src/shared/thread.ts#L131-L228) |
| 来源标记 | `FromSession`、`FromSessionEnded`、`FromKettuEvent`、`FromHandoff`、`FromBot`、`FromChannel` | [430-855](file://src/shared/thread.ts#L430-L855) |
| 用量与缓存 | `SessionUsage`、`PromptCache`、`TokenTotals`、`SubagentInfo` | [856-903](file://src/shared/thread.ts#L856-L903) |
| 配置项与命令 | `ConfigOption`、`SlashCommand` | [904-1006](file://src/shared/thread.ts#L904-L1006) |
| 条目联合 | `ThreadEntry` | [1007-1129](file://src/shared/thread.ts#L1007-L1129) |
| 各类条目 | 按 `kind` 命名的接口 | [1130-2100](file://src/shared/thread.ts#L1130-L2100) |
| 工具与审批 | `ToolEntry`、`ToolContent`、`PendingPermission`、`PendingQuestion` | [2097-2354](file://src/shared/thread.ts#L2097-L2354) |
| 补丁与快照 | `EntryChanges`、`Patch`、`PatchBatch`、`SessionSnapshot` | [2386-2427](file://src/shared/thread.ts#L2386-L2427) |
| 线程状态与补丁应用 | `ThreadState`、`applyPatches`、`coalescePatches` | [2508-2877](file://src/shared/thread.ts#L2508-L2877) |
| 工具输出裁剪 | `TOOL_OUTPUT_LIMIT` 及相关函数 | [2878-2960](file://src/shared/thread.ts#L2878-L2960) |
| 结构校验 | `isAttachment`、`isToolContent`、`isThreadEntry` | [3053-4034](file://src/shared/thread.ts#L3053-L4034) |
| 兼容与收尾 | `coalescePatches`、`stripLegacyBotContext`、`sessionReportFrom` | [4034-4256](file://src/shared/thread.ts#L4034-L4256) |

导航时优先搜索**导出符号名**，而不是业务词汇；这两个文件的导出名高度稳定，重命名成本很高，因此比注释更可靠。

**章节来源**
- [agent-host.ts:1-200](file://src/shared/agent-host.ts#L1-L200)
- [agent-host.ts:1505-3940](file://src/shared/agent-host.ts#L1505-L3940)
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)
- [thread.ts:131-2960](file://src/shared/thread.ts#L131-L2960)
- [thread.ts:3053-4256](file://src/shared/thread.ts#L3053-L4256)

## 依赖分析

`src/shared` 内部的依赖方向是单向收敛的：**领域文件只依赖更底层的领域文件**，能力契约依赖领域模型，传输封装不依赖任何业务。`thread.ts` 是最主要的汇聚点，它引用智能体、Bot、记忆、GenUI、决策、控制、文件访问、提示缓存、轮次用量等类型，但自身不被这些文件反向引用。

```mermaid
graph LR
    TH["thread.ts"] --> AGENTS["agents.ts"]
    TH --> BOTS["bots.ts"]
    TH --> BOTD["bot-delivery.ts"]
    TH --> MEM["memory.ts"]
    TH --> GENUI["genui.ts"]
    TH --> DEC["decision.ts"]
    TH --> CTRL["control.ts"]
    TH --> FA["file-access.ts"]
    TH --> PROMPT["prompt-cache.ts"]
    TH --> TU["turn-usage.ts"]
    TH --> ROUT["routines.ts"]
    TH --> SC["settings-catalog.ts"]
    TH --> BR["browser.ts"]
    AH["agent-host.ts"] --> TH
    AH --> AS["ashare-stocks.ts"]
    IPC["ipc.ts"] --> AH
    IPC --> AS
    IPC --> ART["artifacts.ts"]
    HC["host-control.ts"] --> AS
    HC --> ART
    HC --> TH
    LOC["locales 与 locale.ts"] --> IPC
    LOG["log/redact.ts"] --> HC
```

**图表来源**
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)
- [agent-host.ts:1-200](file://src/shared/agent-host.ts#L1-L200)
- [ipc.ts:1-74](file://src/shared/ipc.ts#L1-L74)
- [host-control.ts:1-45](file://src/shared/host-control.ts#L1-L45)

### 外部依赖

| 依赖 | 类型 | 用途 | 是否进入运行时 |
| --- | --- | --- | --- |
| `@lezer/markdown` | 运行时 | Markdown 结构解析（提及、行内代码、折叠等） | 是 |
| `@noble/hashes` | 运行时 | 纯 JS 哈希，用于指纹与摘要 | 是 |
| `perfect-freehand` | 运行时 | 画布笔迹平滑 | 是 |
| `i18next` | 仅类型 | 语言包键名类型增强 | 否 |
| `typescript` | 开发 | 类型检查 | 否 |

由于运行时依赖全部是纯 JS 库，shared 可以被任意进程安全加载，不会因为缺少 Node 原生模块而在渲染进程报错。

### 进程依赖关系

```mermaid
graph TB
    Shared["@kettu/shared"]
    Main["src/main"] --> Shared
    Preload["src/preload"] --> Shared
    AgentHost["src/agent-host"] --> Shared
    PluginHost["src/plugin-host"] --> Shared
    Renderer["src/renderer"] --> Shared
    Tools["tools"] --> Shared
    Shared --> Pure["纯 JS 依赖<br/>@lezer/markdown / @noble/hashes / perfect-freehand"]
```

**图表来源**
- [package.json:10-18](file://src/shared/package.json#L10-L18)

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [thread.ts:1-130](file://src/shared/thread.ts#L1-L130)

## 性能考量

共享契约本身不执行重活，但它的形状直接决定跨进程流量与界面渲染成本，因此有几处刻意的性能设计：

1. **类型导入零成本**  
   `verbatimModuleSyntax` 强制类型导入写成 `import type`，编译后完全擦除。`ipc.ts` 与 `agent-host.ts` 顶部的大段导入只是类型引用，不会把领域文件打进运行时包。

2. **补丁优于快照**  
   会话更新走 `PatchBatch`，而不是每次重发完整 `ThreadState`。对于长会话，这能把一次更新的负载从“整段历史”降到“若干字段变化”。`coalescePatches` 还会在应用前合并同一目标的连续补丁，减少重复合并。

3. **摘要化传输**  
   当内容过大时，使用 `ToolContentDigest`、`ToolInputDigest`、`DigestedToolEntry`、`DigestedSnapshot`、`DigestedPage`，只保留渲染所需的摘要字段。这是首屏加载与历史分页的关键。

4. **工具输出硬上限**  
   `TOOL_OUTPUT_LIMIT` 定义为 64 KiB，配合 `cutToolOutput`、`fenceToolOutput`、`trimToolOutputDelta`、`stripToolOutputMeta`、`appendToolOutput` 控制单次工具输出的体积，避免一次命令输出撑爆线程快照与 IPC 消息。

5. **事件过滤**  
   `host:connect` 允许窗口声明只关心的 `events` 列表，宿主据此裁剪推送范围；`AgentsApi.onEvent` 只注册一个监听器，按 `type` 分发，减少跨端口消息数量。

6. **原地更新与不可变更新并存**  
   `applyPatches` 返回新的 `ThreadState`，适合 React 风格的不可变更新；`applyPatchInPlace` 提供原地版本，适合高频追加场景。选择哪一个取决于调用方是否需要引用相等性。

7. **类型检查成本**  
   两个超大文件（`agent-host.ts` 约 3940 行、`thread.ts` 约 4256 行）加上 `isThreadEntry` 这样的大型联合校验，会使 `pnpm typecheck` 有一定耗时。把纯 Node 的 `log/**`、运行时专用的 `artifact-runtime/runtime.ts` 排除在共享编译单元之外，可以显著减少不必要的类型推导。

8. **语言包按命名空间拆分**  
   32 个命名空间允许使用方只加载当前界面需要的资源，而不是一次性加载全部文案；键名类型化则在编译期避免拼写错误带来的运行时回退。

**章节来源**
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [thread.ts:2386-2514](file://src/shared/thread.ts#L2386-L2514)
- [thread.ts:2878-2960](file://src/shared/thread.ts#L2878-L2960)
- [thread.ts:2429-2507](file://src/shared/thread.ts#L2429-L2507)
- [agent-host.ts:3933-3940](file://src/shared/agent-host.ts#L3933-L3940)
- [host-control.ts:43-60](file://src/shared/host-control.ts#L43-L60)

## 故障排查指南

| 现象 | 可能原因 | 排查与修复 |
| --- | --- | --- |
| 调用宿主方法返回 `unknown_method` | 方法已加入 `HostContract`，但漏加 `HOST_METHODS`；或宿主端没有分发分支 | 对照 [agent-host.ts:3331-3815](file://src/shared/agent-host.ts#L3331-L3815) 的方法名单与宿主实现，补齐后重新构建 |
| 调用返回 `invalid_params` | 参数形状与 `HostContract` 声明不一致，或传入了不可序列化的值 | 检查 `params` 是否只含 JSON 可表达的类型；避免 `Date`、`Map`、类实例 |
| 调用返回 `host_restarted` 或界面陷入 `reconnecting` | 宿主重启，旧会话状态失效 | 按 `PortConnectionState` 语义重新读取界面状态；必要时调用 `AgentsApi.restart()` |
| 调用返回 `window_revoked` | Main 撤销了该窗口的 IPC 访问 | 需要窗口重载才能恢复；排查是否有未授权的子框架发起调用 |
| 调用返回 `timeout` | 窗口停止等待，宿主未在时限内应答 | 检查宿主是否被长任务阻塞；必要时拆分为异步事件 + 轮询读取 |
| 补丁应用抛出 `UnknownEntryError` | 补丁引用了本地不存在的条目 id | 通常是客户端漏收了新增条目；重新拉取快照或分页，确认 `ThreadState` 与宿主一致 |
| `pnpm typecheck` 报找不到 `fs`、`path`、`process` | 在 shared 中引入了 Node 专属 API | 把实现移动到 `src/main` 或 `src/agent-host`，shared 只保留类型与纯函数；参考 [tsconfig.json:4-8](file://src/shared/tsconfig.json#L4-L8) |
| 在 shared 中误用 `window`、`document` | 引入了 DOM 专属 API | 同上，shared 的 `lib` 只有 `ES2025`，DOM 能力必须留在渲染进程 |
| 界面文案显示键名或空白 | 只改了一套语言，另一套缺键 | 对照 `locales/en` 与 `locales/zh-CN` 的同名文件逐键比对；`i18next.d.ts` 的键名类型可提前暴露问题 |
| A 股界面读不到档案 / 预案 / 论点 | 工作区根目录未选择或文件不存在 | 检查 `ashare-stocks:get-root`、`ashare-stocks:scan-root` 的返回；确认文件位于工作区根目录或用户数据目录 |
| A 股撤销无效 | 撤销 id 已过期或已被消费 | 撤销通道（`undo-role`、`undo-plan`、`undo-thesis`）返回 `null` 表示无可撤销内容 |
| 线程条目在旧客户端显示异常 | 新增了 `kind`，旧客户端不识别 | 保证 `isThreadEntry` 的拒绝路径可降级；避免修改既有条目的必填字段 |
| 日志中出现敏感信息 | 脱敏规则未覆盖新字段 | 在 [log/redact.ts](file://src/shared/log/redact.ts) 补充规则，并在 [log/redact.test.ts](file://src/shared/log/redact.test.ts) 增加用例 |

**章节来源**
- [port-rpc.ts:1-77](file://src/shared/port-rpc.ts#L1-L77)
- [agent-host.ts:3308-3940](file://src/shared/agent-host.ts#L3308-L3940)
- [thread.ts:2515-2538](file://src/shared/thread.ts#L2515-L2538)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [log/redact.ts](file://src/shared/log/redact.ts)
- [log/redact.test.ts](file://src/shared/log/redact.test.ts)
- [i18next.d.ts](file://src/shared/i18next.d.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)

## 结论

`src/shared` 不是一个普通的工具目录，而是 Kettu 多进程架构的**宪法**：

- 它以 workspace 包 `@kettu/shared` 的形式，被 Main、Preload、Agent Host、Plugin Host、Renderer 与 `tools` 共同依赖；
- 它刻意限制运行环境（仅 ES2025、无 Node/DOM 类型、仅纯 JS 依赖），保证契约可以在任何进程安全加载；
- 它按契约族分层：`port-rpc` / `port-channel` 管传输，`host-control` 管进程控制，`ipc` 管窗口桥，`agent-host` 管能力面，`thread` 与各领域文件管模型；
- 它用 `HostContract` + `HOST_METHODS` + `HostEvent` 把“能调什么、会推什么”变成可检查的事实；
- 它用 `Patch` + `ThreadState` + 结构校验把“增量更新”和“数据可信”同时解决；
- 它把 A 股的股票档案、板块、概念、交易预案、研究论点、研究摘要、大盘复盘等概念固化为共享类型，并明确这些数据只存在于本地 JSON / Markdown 文件，不涉及远端服务。

修改契约时，请坚持“先改 shared → 同步实现 → 同步类型声明 → 补测试”的顺序，并把 `agent-host.ts` 与 `thread.ts` 当作按领域索引的字典，而不是需要通读的长文。最后再次提示：仓库中的全部 A 股研究输出均为本地记录，**不构成投资建议**。