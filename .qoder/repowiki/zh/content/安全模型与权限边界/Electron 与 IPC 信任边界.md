# Electron 与 IPC 信任边界

<cite>
**本文引用的文件**
- [src/main/window.ts](file://src/main/window.ts)
- [src/main/renderer.ts](file://src/main/renderer.ts)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/preload/ipc.ts](file://src/preload/ipc.ts)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/preload/overlay.ts](file://src/preload/overlay.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)
- [src/main/ipc.test.ts](file://src/main/ipc.test.ts)
- [src/main/subframes.ts](file://src/main/subframes.ts)
- [src/main/tray-panel.ts](file://src/main/tray-panel.ts)
- [src/main/attachments.ts](file://src/main/attachments.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)
- [src/main/index.ts](file://src/main/index.ts)
- [src/main/permissions.ts](file://src/main/permissions.ts)
- [src/main/permissions.test.ts](file://src/main/permissions.test.ts)
- [src/main/grant-requests.ts](file://src/main/grant-requests.ts)
- [src/main/file-access.ts](file://src/main/file-access.ts)
- [src/main/request-filter.ts](file://src/main/request-filter.ts)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
</cite>

## 目录

1. [引言：这一层在保护什么](#引言这一层在保护什么)
2. [项目结构：三层信任分区](#项目结构三层信任分区)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [进程信任层级：窗口配置与理由](#进程信任层级窗口配置与理由)
   - [Preload 窄接口设计：window.kettu 的划分](#preload-窄接口设计windowkettu-的划分)
   - [IPC 注册与校验：白名单、handle/on 与参数校验](#ipc-注册与校验白名单handleon-与参数校验)
   - [系统权限与授权](#系统权限与授权)
   - [新增通道的正确姿势](#新增通道的正确姿势)
   - [排障：三类最常见故障](#排障三类最常见故障)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [加固检查表](#加固检查表)
9. [结论](#结论)

## 引言：这一层在保护什么

桌面应用的信任边界不在"用户点不点"，而在**哪一段代码可以决定能力是否生效**。本仓库把这句话拆成三个可执行的规则：

- 渲染进程（Renderer）里跑的页面**永远拿不到 Node 能力**：没有 `nodeIntegration`，没有 `remote`，页面里没有 `ipcRenderer`。
- 页面与主进程之间只有一个**命名空间对象** `window.kettu`，它是 Preload 通过 `contextBridge` 暴露的普通数据与函数集合，通道字符串被关在 Preload 内部。
- 主进程对每一次调用做**来源判定 + 通道白名单 + 参数校验**三件事，三者任意一项不通过就抛错或丢弃，并且不区分"用户点击"与"脚本伪造"。

因此，当你要判断"某个能力该在哪一层放行"时，判断顺序是固定的：能力若需要操作系统或文件系统，只能在主进程实现；页面只能经既有通道请求；如果现有通道不够用，就是**新增一条受校验的通道**，而不是在页面里补一段"更自由"的接口。

> 说明：本章涉及的股票档案、板块、概念、交易预案、研究论点等通道，只读写工作区根目录或用户数据目录下的本地 JSON/Markdown 文件，不连接任何远端服务；相关研究内容不构成投资建议。

## 项目结构：三层信任分区

```mermaid
graph TB
    subgraph R["Renderer 层：无 Node、无 ipcRenderer"]
        IDX["index 页面（主窗口）"]
        TRAY["tray 页面（菜单栏面板）"]
        OVL["overlay 页面（浏览器页上覆盖层）"]
        ART["artifact / genui 等受控框架内容"]
    end
    subgraph P["Preload 层：contextIsolation 下运行"]
        WK["window.kettu 命名空间"]
        PIPC["preload/ipc.ts：invoke / send / subscribe / hostTransport"]
        TPRE["tray 预加载（仅面板通道）"]
        OPRE["overlay 预加载（仅自身通道）"]
    end
    subgraph M["主进程：唯一持有系统能力的一层"]
        WRAP["handle / on 包装器"]
        TRUST["isTrusted + mayUse"]
        VAL["参数校验器"]
        REG["registerIpcHandlers / registerTrayIpc / registerSignInIpc"]
        SYS["dialog / shell / 剪贴板 / 文件 / 权限 / 内置浏览器"]
    end
    IDX --> WK
    ART --> WK
    WK --> PIPC
    PIPC -->|"ipcRenderer.invoke / send"| WRAP
    TRAY --> TPRE
    OVL --> OPRE
    WRAP --> TRUST
    TRUST --> VAL
    VAL --> REG
    REG --> SYS
```

**图表来源**
- [src/main/window.ts:75-165](file://src/main/window.ts#L75-L165)
- [src/main/renderer.ts:44-80](file://src/main/renderer.ts#L44-L80)
- [src/preload/index.ts:1-24](file://src/preload/index.ts#L1-L24)
- [src/preload/ipc.ts:13-81](file://src/preload/ipc.ts#L13-L81)
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)

**章节来源**
- [src/main/renderer.ts:44-80](file://src/main/renderer.ts#L44-L80)
- [src/main/ipc.ts:121-250](file://src/main/ipc.ts#L121-L250)

上层是"页面"，中间是"只暴露函数、不暴露通道"的桥，下层是"每次调用都重新判来源"的主进程。三者之间没有第四条通路：页面不能直接 require 主进程模块，主进程也不信任页面传来的任何窗口标识。

## 核心组件

| 组件 | 位置 | 在信任边界中的职责 |
| --- | --- | --- |
| 窗口与页面标记 | [window.ts:49-165](file://src/main/window.ts#L49-L165) | 定义 `webPreferences`、区分主窗口 / 菜单栏面板 / 浏览器覆盖层 / 内置浏览器隐藏宿主 / 弹出 DevTools 窗口 |
| 页面身份判定 | [renderer.ts:44-105](file://src/main/renderer.ts#L44-L105) | 判断一个 URL 是不是本应用入口页面，供 `isTrusted` 使用 |
| 桥接原语 | [ipc.ts:13-81](file://src/preload/ipc.ts#L13-L81) | `invoke` / `send` / `subscribe` / `hostTransport` 四个封装，通道类型由契约约束 |
| 命名空间 | [index.ts:125-432](file://src/preload/index.ts#L125-L432) | 把主进程能力切成领域子命名空间，页面只见函数不见通道 |
| 注册与守卫 | [ipc.ts:138-250](file://src/main/ipc.ts#L138-L250) | `isTrusted`、`mayUse`、`whenSettled`、`handle`、`on` |
| 校验器集合 | [ipc.ts:252-480](file://src/main/ipc.ts#L252-L480) | 类型、长度、范围、枚举、绝对路径、NUL 字符、URL 协议等 |
| 授权与系统权限 | [permissions.ts](file://src/main/permissions.ts)、[grant-requests.ts](file://src/main/grant-requests.ts)、[file-access.ts](file://src/main/file-access.ts)、[request-filter.ts](file://src/main/request-filter.ts) | 权限状态、授权请求流程、系统级授权、请求拦截 |

**章节来源**
- [src/main/window.ts:49-165](file://src/main/window.ts#L49-L165)
- [src/main/renderer.ts:44-105](file://src/main/renderer.ts#L44-L105)
- [src/preload/ipc.ts:13-81](file://src/preload/ipc.ts#L13-L81)
- [src/preload/index.ts:125-432](file://src/preload/index.ts#L125-L432)
- [src/main/ipc.ts:138-480](file://src/main/ipc.ts#L138-L480)

## 架构总览

一次典型调用跨越四层，每层只做一件可审计的事：

```mermaid
sequenceDiagram
    participant Page as "Renderer 页面"
    participant Pre as "window.kettu"
    participant Wrap as "preload/ipc.ts"
    participant Main as "ipcMain.handle"
    participant Guard as "isTrusted / mayUse"
    participant Valid as "参数校验器"
    participant Handler as "业务处理器"

    Page->>Pre: "kettu.settings.update(patch)"
    Pre->>Wrap: "invoke('settings:update', patch)"
    Wrap->>Main: "ipcRenderer.invoke('settings:update', patch)"
    Main->>Main: "whenSettled 等待子框架落定"
    Main->>Guard: "来源判定 + 通道白名单"
    Guard-->>Main: "trusted / rejected"
    Main->>Main: "参数个数比对"
    Main->>Valid: "逐项校验 patch"
    Valid-->>Main: "通过或抛错"
    Main->>Handler: "settings.update(patch)"
    Handler-->>Page: "结果或错误消息（去掉 Electron 包装前缀）"
```

**图表来源**
- [src/preload/index.ts:155-200](file://src/preload/index.ts#L155-L200)
- [src/preload/ipc.ts:13-34](file://src/preload/ipc.ts#L13-L34)
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)
- [src/main/ipc.ts:620-640](file://src/main/ipc.ts#L620-L640)

**章节来源**
- [src/preload/index.ts:125-200](file://src/preload/index.ts#L125-L200)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)

## 详细组件分析

### 进程信任层级：窗口配置与理由

**主窗口的 `webPreferences`** 是三件套同时打开的典型形态：`preload` 指向打包后的 `../preload/index.js`，`sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`，并通过 `additionalArguments` 只追加一条 `--kettu-system-locale=` 参数（系统语言的"事实"，不是能力）。

| 窗口种类 | sandbox | contextIsolation | nodeIntegration | preload | 额外配置 |
| --- | --- | --- | --- | --- | --- |
| 主窗口 | 开 | 开 | 关 | `../preload/index.js` | `titleBarStyle: hidden`、背景色与主题对齐、`additionalArguments` 传系统语言 |
| 内置浏览器隐藏宿主 | 开 | 开 | 关 | 无 | `show: false`、`focusable: false`、`skipTaskbar: true` |
| 弹出 DevTools 窗口 | 开 | 开 | 关 | 无 | `focusOnNavigation: false` |

三个窗口都选择同一组开关，理由一致：只要有一处允许 `nodeIntegration`，注入到该页面的脚本（例如外部网页、受控框架内容、插件渲染结果）就能直接读写文件系统，前面所有的来源判定都会被绕过。隐藏宿主窗口与 DevTools 窗口虽然不承载业务页面，但仍以同样配置创建，避免"临时窗口"成为降级入口。

**菜单栏面板与覆盖层不在 `appWindows()` 里**。`markPanel` 把面板窗口加入 `panels` 弱集合，`appWindows()`、`appFocused()`、主题与缩放遍历都会跳过它；覆盖层则用 `markOverlay` 以 `WebContents` 为键记录。这种"按对象身份而非 URL 识别"的做法很关键：页面可以用 `history.pushState` 改写地址栏 URL，但改不掉自己的 `WebContents` 身份。

**渲染进程的页面身份由 renderer.ts 判定**：

- 生产环境按 `file:` 绝对路径比对，先解码百分号转义，再按平台决定是否忽略 ASCII 大小写（Windows 盘符大小写差异）；
- 开发环境按 dev server 的 `origin` 比对，再按路径区分 `index` / `tray` / `overlay`；
- `isRendererUrl` 只承认 `index` 与 `tray` 两个页面"可以找主进程说话"，`overlay` 明确排除。

**章节来源**
- [src/main/window.ts:75-100](file://src/main/window.ts#L75-L100)
- [src/main/window.ts:112-142](file://src/main/window.ts#L112-L142)
- [src/main/window.ts:146-165](file://src/main/window.ts#L146-L165)
- [src/main/window.ts:398-440](file://src/main/window.ts#L398-L440)
- [src/main/renderer.ts:44-105](file://src/main/renderer.ts#L44-L105)

### Preload 窄接口设计：window.kettu 的划分

Preload 的入口文件只做四件事：建桥接原语、维护少量"早到消息"缓冲、按领域组装 `api` 对象、最后一次性 `contextBridge.exposeInMainWorld('kettu', api)`。`ipcRenderer` 只作为模块内导入存在，**从未被放进 `api` 对象**。

`api` 的形态由共享契约 `KettuApi` 约束（`const api: KettuApi = { ... }`），命名空间划分如下：

| 子命名空间 | 典型能力 | 通道前缀 | 性质 |
| --- | --- | --- | --- |
| `app` | 应用信息、窗口控制、退出确认、命令订阅 | `app:`、`window:`、`perf:` | 值读取 + 窗口级动作 |
| `ashareStocks` | 股票档案根目录、板块、概念、交易预案、研究论点、聊天同步、撤销 | `ashare-stocks:` | 本地文件读写（不构成投资建议） |
| `settings` / `themes` | 设置读写、主题安装与目录 | `settings:`、`themes:` | 配置写入 |
| `dialog*` / `attachments` | 打开目录、选可执行文件、附件授权 | `dialog:`、`attachments:` | 必须由主进程弹窗产生路径 |
| `shell` / `media` / `editors` | 在文件管理器中显示、图片复制另存、外部编辑器 | `shell:`、`media:`、`editors:` | 高敏感，全部走路径校验与授权 |
| `browser` | 内置浏览器会话、标签、查找、DevTools、外部浏览器接管 | `browser:` | 会话级与标签级授权 |
| `fileAccess` | 系统文件访问状态、跳转系统设置、拖拽应用授权 | `file-access:` | 系统权限摘要 |
| `agents` / `providers` / `agentProviders` | Agent 宿主请求与事件、供应商配置 | MessagePort + `agent-host:` | 端口通道，方法名受白名单约束 |
| `signIns`、`island`、`nativePlugins`、`debug`、`diagnostics`、`notifications`、`artifacts`、`genui`、`marketplace`、`avatars`、`loginItem` | 各自领域 | 同名前缀 | 领域读写 |

**桥接原语只暴露四种形状**（[preload/ipc.ts](file://src/preload/ipc.ts)）：

| 原语 | 用途 | 关键设计 |
| --- | --- | --- |
| `invoke(channel, ...args)` | 有返回值的请求 | 通道泛型受 `IpcInvokeChannel` 约束，参数受 `IpcInvokeArgs` 约束；捕获后**剥掉 Electron 的 `Error invoking remote method '...':` 前缀**，让页面看到主进程自己的错误文案 |
| `send(channel, ...args)` | 无需返回值的通知 | 通道受 `IpcSendContract` 约束，参数逐通道定型 |
| `subscribe(channel)` | 事件订阅 | 每个通道只注册一个 `ipcRenderer.on`，用 `Set` 扇出给页面监听器，单个监听器抛错只 `console.error` 不打断其余监听器；返回取消函数 |
| `hostTransport('agent-host')` | Agent 宿主端口 | 只涉及 `agent-host:connect`、`agent-host:port`、`agent-host:reset` 三条固定通道，通过 `MessagePort` 转移后由 `PortClient` 按 `HOST_METHODS` 白名单发请求 |

**为什么"不导出 ipcRenderer、不导出 channel 字符串"是硬约束**：页面上任何一段被注入的脚本，只要能拿到 `ipcRenderer` 或能自行拼出通道名，就等于拿到了主进程全部通道的通用入口——`isTrusted` 依然会放行，因为它检查的是来源而不是意图。把通道写死在 Preload 的字面量调用里，等价于把"页面能请求的能力集合"固化成一份可评审的清单。

**Preload 内的状态缓冲不破坏边界**：`app:confirm-quit`、`app:command` 在页面尚未订阅时被暂存（命令最多保留最近 9 条），`window:fullscreen`、`window:focus` 保留最后一次值供后订阅者重放；`systemLocale()` 从启动参数读取并用 `isLocale` 校验。这些缓冲都是"把已授权的消息交给页面"，不新增任何主进程入口。

**附件路径不能由页面自报**：`fromFiles` 通过 `webUtils.getPathForFile(file)` 取路径，页面只能交出拖拽、粘贴或文件输入产生的 `File`；拿不到路径的项直接为 `null`。`fromClipboard` 更进一步——只把剪贴板里**实际存在的那一个文件路径**交给主进程，由主进程去读 `text/uri-list`，避免页面构造任意路径。

**章节来源**
- [src/preload/index.ts:1-24](file://src/preload/index.ts#L1-L24)
- [src/preload/index.ts:26-70](file://src/preload/index.ts#L26-L70)
- [src/preload/index.ts:72-130](file://src/preload/index.ts#L72-L130)
- [src/preload/index.ts:125-200](file://src/preload/index.ts#L125-L200)
- [src/preload/index.ts:380-432](file://src/preload/index.ts#L380-L432)
- [src/preload/ipc.ts:13-81](file://src/preload/ipc.ts#L13-L81)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/preload/overlay.ts](file://src/preload/overlay.ts)

### IPC 注册与校验：白名单、handle/on 与参数校验

#### 三个判定函数

`isTrusted(event)` 的判定条件是**全部成立**：

1. `event.senderFrame` 非空；
2. 它就是 `event.sender.mainFrame` —— **子框架一律不算**，防止被嵌入的第三方内容借用宿主页面的信任；
3. `isOverlay(event.sender)` 为假 —— 覆盖层即使显示的 URL 和主窗口一样也不可信；
4. `isRendererUrl(frame.url)` 为真 —— 只承认 `index` 与 `tray` 两个入口页；
5. `!isRevoked(event.sender)` —— 该 `WebContents` 没有因加载过被拒绝的框架而进入撤销态（[subframes.ts](file://src/main/subframes.ts) 负责监视框架创建与导航）；
6. `BrowserWindow.fromWebContents(event.sender)` 非空 —— 事件确实来自本应用的窗口。

`whenSettled(event, run)` 在判定前先看该页面是否有待提交的框架：如果有，就等所有框架落定后再执行 `run(false|true)`。这让"页面刚开始导航到别处、旧脚本仍在发消息"这种时间窗被消除，避免先判来源、后换页面的 TOCTOU。

`mayUse(event, channel)` 是**通道级白名单**：

- 覆盖层、弹出 DevTools 窗口、`overlay` 页面 —— 直接返回假；
- 菜单栏面板（`isPanel(event.sender)`）或 `tray` 页面 —— 只允许 `PANEL_CHANNELS` 中显式列出的 12 条（设置读取、主题读取、岛屿状态、Agent 宿主连接与重启、`tray:` 系列的打开 / 退出 / 隐藏 / 缩放 / 切换 / 保存小组件 / 限额查询）；
- 其他入口页面 —— 不限制具体通道（因为全部通道都是显式注册过的），但仍受 `isTrusted` 约束。

注意 `mayUse` 判断面板时**优先看窗口身份**，再看 URL 页面类型：注释明确说明"页面可以用 `history.pushState` 改 URL"，所以窗口身份才是更可靠的信号。

```mermaid
flowchart TD
    Start(["收到 IPC 事件"]) --> Settle["whenSettled：等待子框架落定"]
    Settle --> Frame{"senderFrame 存在且是 mainFrame"}
    Frame -->|"否"| Reject["抛错或记 warn 并丢弃"]
    Frame -->|"是"| Overlay{"是覆盖层或 DevTools 窗口"}
    Overlay -->|"是"| Reject
    Overlay -->|"否"| Url{"URL 属于 index 或 tray 入口"}
    Url -->|"否"| Reject
    Url -->|"是"| Revoked{"该页面已被撤销信任"}
    Revoked -->|"是"| Reject
    Revoked -->|"否"| HasWindow{"能定位到 BrowserWindow"}
    HasWindow -->|"否"| Reject
    HasWindow -->|"是"| Panel{"是面板或 tray 页面"}
    Panel -->|"是"| Whitelist{"通道在 PANEL_CHANNELS 内"}
    Panel -->|"否"| Arity{"参数个数等于注册值"}
    Whitelist -->|"否"| Reject
    Whitelist -->|"是"| Arity
    Arity -->|"否"| Reject
    Arity -->|"是"| Validate["逐项参数校验"]
    Validate -->|"失败"| Reject
    Validate -->|"通过"| Run["执行处理器"]
```

**图表来源**
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)
- [src/main/renderer.ts:55-80](file://src/main/renderer.ts#L55-L80)
- [src/main/window.ts:49-65](file://src/main/window.ts#L49-L65)

#### handle 与 on 的差别

| 包装器 | 底层 | 失败时的行为 | 适用场景 |
| --- | --- | --- | --- |
| `handle(channel, arity, fn)` | `ipcMain.handle` | **抛错**，错误消息回到页面并被 `invoke` 去掉前缀 | 需要返回值、需要让页面知道被拒 |
| `on(channel, fn)` | `ipcMain.on` | **记 `log.warn` 后静默丢弃**；参数不合法时处理器内部各自返回 | 单向通知、状态上报、无法回传结果的场景 |

两者都先过 `whenSettled` + `isTrusted` + `mayUse`，`handle` 额外做**参数个数精确比对**，错误消息会写明通道名、期望个数与实际个数。

`on` 侧同样逐条校验，例如：

- `app:set-unsaved`：形状不符则记 warn 并丢弃，不写入退出流程；
- `app:page-visibility`：`hidden` 必须是布尔值；
- `window:color-mode`：只接受 `light` / `dark`；
- `browser:sessions`：必须是数组、长度上限 100000、每项是长度受限的字符串；
- `browser:active-session`：`null` 或对象，字段逐个定型并对文本做长度截断；
- `diagnostics:actions`：交给 `parseActionBatch`，被拒条数汇总成一条 warn；
- `app:close-window`、`app:quit-shortcut`：只按 `event.sender` 定位窗口，不接受页面传窗口 ID。

`registerTrayIpc` 再叠一层**面板归属校验**：`tray:switch`、`tray:save-widgets`、`tray:limits-due` 除了通用守卫外，还要求 `panel.owns(event.sender)`，并额外校验参数（切换项与动作枚举、小组件列表、账号键列表）。`registerSignInIpc` 则把登录信息导入的参数统一交给 `validate` 中的校验函数。

`registerNativePluginIpc(handle, ...)` 复用同一个 `handle` 包装器，这意味着原生插件相关的通道自动获得同样的来源判定与参数个数校验，不会因为"在子模块注册"而绕开边界。

#### 参数校验器：类型、长度、枚举

主进程把"页面传入的一切"当作不可信输入，校验器覆盖四类问题：

| 类别 | 代表校验 | 规则要点 |
| --- | --- | --- |
| 标识符 | `sessionId`、`browserTabId`、`externalTargetId`、`externalInstanceId`、`originRequestId`、股票撤销 ID | 长度上限（会话 256）、禁止 NUL、标签 ID 必须是主进程命名过的 `t<数字>`、外部 ID 用受限字符集、请求 ID 必须是正整数安全整数、撤销 ID 必须是 v4 UUID |
| 文本与路径 | `absolutePath`、`projectPathArg`、`browserFindText`、`browserOrigin` | 长度上限（路径 4096、URL 8192、查找 8000 级常量）、禁止 NUL、必须绝对路径、Origin 必须"协议+主机+端口"原样回传、工程路径允许 `kettu-host:` 前缀或绝对路径 |
| 结构化数据 | `browserBounds`、`pageRect`、`browserFindOptions`、`unsavedFiles`、`controlAgent`、`attachmentPaths` | 必须是非数组对象、数值必须是有限数且在 0–100000、矩形宽高至少 1、布尔选项逐个定型、数组长度设上限（附件数量、未保存文件 1000） |
| 枚举 | `browserDevToolsMode`、`originDecision`、`PANE_PAGE_SIZE_MODES`、`SESSION_BROWSER_ENGINES`、通知音预设、`isControlOutcome`、`isTrayTarget` / `isTraySwitch` / `isTraySwitchAction` | 只接受白名单取值，其他一律抛错 |
| URL | `browserUrl` | 必须可解析为绝对 URL，且协议只能是 `http:` / `https:` |

股票相关通道是一组很好的实例：`ashare-stocks:write-plan` 先 `parseStockTradePlanInput` 再写入，`ashare-stocks:update-meta` 先 `parseUpdateStockProjectPatch`，`ashare-stocks:read-meta-batch` / `read-plan-batch` / `read-thesis-batch` 走 `stockPathsArg` 做批量路径校验，`ashare-stocks:create` 走 `parseCreateStockProjectInput`。也就是说"股票档案 / 交易预案 / 研究论点"的写入在进入文件系统之前就被结构化校验拦过一次。

#### 测试覆盖：非法来源与非法参数

`ipc.test.ts` 用假的 `ipcMain`、假的 `WebContents` 与假框架树直接测守卫函数，重点覆盖：

| 测试主题 | 断言要点 |
| --- | --- |
| 子框架被拒后撤销信任 | 页面提交一个被拒的 `about:srcdoc` 框架后 `isTrusted` 变假；整页重新导航后恢复为真 |
| 主进程开出的隔离框架 | `kettu-genui://<32 位哈希>/` 允许；哈希不匹配的同类 URL 撤销信任 |
| 覆盖层永不信任 | URL 改成主页面路径也仍为假；用 `markOverlay` 标记后同样为假 |
| 面板通道矩阵 | `settings:get`、`island:status`、`agent-host:connect`、`tray:` 系列为真；`settings:update`、`shell:open-file`、`genui:*`、`island:retry`、`app:get-info` 等为假 |
| 参数校验器 | 逐个导入并断言 `browserTabId`、`browserFindText`、`browserFindOptions`、`browserDevToolsMode`、`notificationSoundPresetArg` 的拒绝行为 |
| 托盘注册 | 用假面板对象验证 `registerTrayIpc` 的归属校验 |

这份测试的价值在于：它把"信任判定"从"看起来对"变成"可以被反向用例证伪"——新增通道时若把某个面板通道漏进 `PANEL_CHANNELS`，或忘记在 `mayUse` 中排除覆盖层，这类测试会直接失败。

**章节来源**
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)
- [src/main/ipc.ts:252-480](file://src/main/ipc.ts#L252-L480)
- [src/main/ipc.ts:523-590](file://src/main/ipc.ts#L523-L590)
- [src/main/ipc.ts:592-640](file://src/main/ipc.ts#L592-L640)
- [src/main/ipc.ts:1075-1160](file://src/main/ipc.ts#L1075-L1160)
- [src/main/ipc.ts:1163-1222](file://src/main/ipc.ts#L1163-L1222)
- [src/main/ipc.test.ts:118-200](file://src/main/ipc.test.ts#L118-L200)
- [src/main/subframes.ts](file://src/main/subframes.ts)
- [src/main/tray-panel.ts](file://src/main/tray-panel.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)

### 系统权限与授权

系统能力是这条边界上"最贵"的一格：一旦放行，参数校验也救不回来。因此本层把授权拆成"操作系统权限"与"应用内授权"两套机制，并且**都不向页面暴露原始句柄**。

#### 权限状态的读写与平台差异

`src/main/permissions.ts` 是主进程侧的权限集中点，配套 `permissions.test.ts` 固定其行为。Renderer 无法直接查询或修改系统权限：`window.kettu.fileAccess` 只提供三个入口——`status()`、`openSettings()`、`startAppDrag()`，它们分别对应 `file-access:status`、`file-access:open-settings`、`file-access:start-app-drag` 三条通道。页面拿到的是**状态摘要**，不是"设置权限"的能力；跳转由主进程调用系统设置页完成。

平台差异集中在 `src/main/file-access.ts`：完整磁盘访问属于 macOS 的授权模型，`fullDiskAccessStatus()` 读取状态、`openFullDiskAccessSettings()` 打开系统设置对应面板，`startKettuAppDrag(contents)` 接收**事件发送者**并把应用自身作为拖拽对象——这个参数是 `event.sender` 而不是页面传入的字符串，所以页面无法借它去拖别的文件。

#### 授权请求流程

`src/main/grant-requests.ts` 承担"把一次需要用户同意的操作收敛成一次可回答的请求"的职责：请求在主进程排队与裁决，页面只看到**回答入口**而不是授权判断本身。与之配套的领域通道都是"带着主进程发出的请求 ID 回来作答"的形态：

- `browser:answer-origin`：参数是会话 ID、主进程发出的正整数请求 ID、以及 `session` / `project` / `deny` 三选一的决定；
- `browser:answer-ask`：只能回 `done` / `skipped` 这类受控结果；
- `app:respond-quit`：请求 ID + 布尔或 `background` / `when-when-idle` 风格枚举（实现中接受布尔、`background`、`when-idle`）。

请求 ID 由主进程生成并校验（必须是正整数安全整数），页面无法自造一个"已被同意"的 ID。

#### 文件访问的授权粒度

| 授权对象 | 授予方式 | 作用域 | 撤销 / 结束方式 |
| --- | --- | --- | --- |
| 附件路径 | `attachments:grant`（拖拽、粘贴、文件选择）与 `dialog:add-attachments` 弹窗 | 逐条路径，单条消息内有效；路径必须绝对且通过长度与 NUL 校验 | 不持久化，仅随该次授权使用 |
| 剪贴板文件 | `attachments:clipboard-files` | 只接受"剪贴板里确实存在的那一个路径"，主进程自己读 `text/uri-list` | 一次性 |
| 媒体资源 | `mediaGrants`（`copyImage` / `saveMediaAs` / `revealMedia` / `grantedPath`） | 按已授予的媒体来源；`media:open-external` 必须经 `grantedPath` 解析 | 由媒体授权表管理 |
| 网站来源 | `browser:answer-origin` 的 `session` / `project` / `deny` | 会话级或工程级；`browser:allowed-sites` 列出，`browser:remove-allowed-site` 按工程路径 + Origin 移除 | 用户随时可在设置中移除 |
| 标签共享 | `browser:external-share-tab` | 单个外部浏览器标签；`browser:revoke-tab`、`browser:external-revoke-tab` 撤销 | 会话结束或显式撤销 |
| 页面接管 | `browser:take-over` / `browser:hand-back` / `browser:release-takeover` | 会话级；接管期间面板自身的导航、前进后退、缩放等控制被抑制 | 交还或释放接管 |
| 完整磁盘访问 | 系统设置（`file-access:open-settings`） | 整应用级，不按路径 | 系统设置中关闭 |
| 登录信息导入 | `sign-ins:bring` 等 | 站点级；`sign-ins:remove` 移除 | 用户主动移除 |

粒度差异带来的设计结论很直接：**路径级授权绝不升级为应用级授权**。即使页面被骗，它最多只能请求"再问用户一次"，而不能把"已有一个路径的授权"扩成"任意路径可读"。

#### 请求拦截

`src/main/request-filter.ts` 位于主进程的请求路径上，负责在请求真正发出之前做拦截与筛选，使得"是否放行某个请求"的决策不落在页面里。它与内置浏览器、网站来源授权共同构成"网络侧"的边界：页面能发起的请求集合由主进程决定，而不是由页面的脚本决定。

**章节来源**
- [src/main/permissions.ts](file://src/main/permissions.ts)
- [src/main/permissions.test.ts](file://src/main/permissions.test.ts)
- [src/main/grant-requests.ts](file://src/main/grant-requests.ts)
- [src/main/file-access.ts](file://src/main/file-access.ts)
- [src/main/request-filter.ts](file://src/main/request-filter.ts)
- [src/main/ipc.ts:1032-1050](file://src/main/ipc.ts#L1032-L1050)
- [src/main/ipc.ts:990-1030](file://src/main/ipc.ts#L990-L1030)
- [src/main/ipc.ts:676-690](file://src/main/ipc.ts#L676-L690)
- [src/preload/index.ts:290-310](file://src/preload/index.ts#L290-L310)

### 新增通道的正确姿势

新增一条通道必须**四个位置同时改**，缺一处就会出现"要么调不通、要么绕开校验"的问题：

```mermaid
flowchart TD
    A["1. 契约：src/shared/ipc.ts 增加通道与类型"] --> B["2. 主进程：registerIpcHandlers 内 handle/on 注册"]
    B --> C{"菜单栏面板需要吗"}
    C -->|"是"| D["3a. 显式加入 PANEL_CHANNELS"]
    C -->|"否"| E["3b. 不改白名单"]
    D --> F["4. Preload：在对应命名空间加方法"]
    E --> F
    F --> G["5. Renderer：调用 window.kettu 领域方法"]
    G --> H["6. 测试：非法来源与非法参数用例"]
```

**图表来源**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/main/ipc.ts:168-250](file://src/main/ipc.ts#L168-L250)
- [src/preload/index.ts:125-432](file://src/preload/index.ts#L125-L432)

各步骤的要点：

1. **契约先行**：在 `src/shared/ipc.ts` 中把通道加入 `IpcInvokeChannel`（或 `IpcSendContract` / `IpcEventContract`），并定义参数元组与返回值。Preload 的 `invoke` / `send` / `subscribe` 全部由这些类型推导，**类型系统就是第一层白名单**：写错通道名或参数个数在编译期就失败。
2. **主进程注册**：在 `registerIpcHandlers` 里用 `handle(channel, arity, fn)`；若不需要返回值，用 `on(channel, fn)` 并显式处理非法参数（记 warn 后返回）。处理器里**只使用 `event.sender` 定位窗口**，不接受页面传来的窗口 ID。
3. **校验参数**：优先复用既有的 `sessionId`、`absolutePath`、`browserUrl`、枚举判据等；新增领域就新增同风格的小函数，保持"一个参数一个校验函数"的可读性。
4. **面板白名单**：只有当菜单栏面板确实需要时，才把通道名加入 `PANEL_CHANNELS`，并同步在 `ipc.test.ts` 的面板通道矩阵中补一条"其他页面为假"的断言。
5. **Preload 暴露**：在对应子命名空间加方法，调用 `invoke` / `send` / `subscribe`。**不要把通道名做成参数**，也不要把 `ipcRenderer` 挂到 `api` 上。
6. **事件通道**：如果主进程要主动通知页面，在 `IpcEventContract` 里定义载荷，Preload 里用 `subscribe` 拿到订阅函数再挂到命名空间（例如 `browser.onState`）；页面只拿到"订阅函数"，拿不到 `ipcRenderer.on`。

**常见"越权暴露"反例与修复方式**

| 反例 | 为什么危险 | 修复方式 |
| --- | --- | --- |
| Preload 暴露一个通用 `invoke(channel, ...args)` 代理 | 页面可调用任意已注册通道，等于取消 `mayUse` 的领域意图，也让"新增通道需评审"失效 | 逐通道写死字面量方法；通道名只能出现在 Preload 源码里 |
| 暴露 `ipcRenderer`、`require`、`process`、`fs` 包装 | 直接击穿 `contextIsolation` 与 `sandbox` 的全部收益 | 只暴露函数与只读值（如 `platform`、`systemLocale`） |
| 暴露 `shell.openPath(path)` 给页面任填路径 | 任意路径被执行或打开，路径校验形同虚设 | 只提供 `shell:show-item`（显示不执行）与 `shell:open-file`（主进程校验非目录、非可执行） |
| 用 `send` 传大对象且不校验就落盘 | 页面可写入畸形结构，污染设置或退出流程 | 在 `on` 处理器内先校验形状，失败记 warn 丢弃 |
| 让页面自报窗口 ID / 会话 ID 以"定位自己" | 可跨窗口、跨会话操作他人上下文 | 一律用 `event.sender`；会话 ID 走 `sessionId` 校验且只作为主进程内的键 |
| 为菜单栏面板复用主窗口的全量 Preload | 面板页面权限等于主窗口，`PANEL_CHANNELS` 失去意义 | 面板使用自己的预加载（`src/preload/tray.ts`），只暴露 `tray:` 与少量读取 |
| 让覆盖层复用 `window.kettu` | 覆盖层内容是叠在外部网页上的，信任度最低 | 覆盖层使用 `src/preload/overlay.ts`，主进程按 `markOverlay` 直接拒绝 |
| 把"插件执行"做成一条无约束通道 | 插件内容不可控，等于把任意代码执行权交给页面 | 经 `native-plugins/ipc.ts` 复用 `handle` 包装器，逐项校验插件 ID 与动作 |
| 用通配写法一次注册一批通道（如按前缀循环） | 白名单退化为前缀匹配，新增通道不再需要评审 | 一条通道一行注册，`PANEL_CHANNELS` 用显式集合并补测试 |

**章节来源**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/main/ipc.ts:168-250](file://src/main/ipc.ts#L168-L250)
- [src/main/ipc.ts:592-640](file://src/main/ipc.ts#L592-L640)
- [src/main/ipc.ts:1163-1222](file://src/main/ipc.ts#L1163-L1222)
- [src/preload/index.ts:125-432](file://src/preload/index.ts#L125-L432)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/preload/overlay.ts](file://src/preload/overlay.ts)

### 排障：三类最常见故障

#### 1. IPC 调用返回 `undefined`

| 可能原因 | 如何确认 | 修复 |
| --- | --- | --- |
| 通道只在契约里加了，主进程未注册 | 主进程日志中没有该通道的 `debug` 记录（`createLogger('ipc')` 在 `handle` 内会打印通道名） | 在 `registerIpcHandlers`（或对应的 `register*Ipc`）中补注册 |
| Preload 未暴露对应方法 | 页面侧 `window.kettu.<ns>.<fn>` 为 `undefined` 或报"不是函数" | 在对应命名空间加方法；检查 `KettuApi` 是否声明 |
| 处理器本来就返回空 | 例如只读会话下 `browser:new-tab` 返回 `null`、`browser:close-tab` 直接返回 | 属预期行为，页面应据此分支处理 |
| 用了 `send` 通道却等待返回值 | `send` 封装本身无返回值 | 改为 `invoke` 通道，或在主进程另发事件回传 |
| 面板页面调用了非面板通道 | 主进程日志出现 `Rejected "<channel>" call from untrusted sender` | 把该能力移到主窗口，或按需加入 `PANEL_CHANNELS` 并补测试 |

#### 2. `sender` 校验失败

主进程的拒绝消息统一形如 `Rejected "<channel>" call from untrusted sender`（`handle` 抛错）或 `Rejected "<channel>" message from untrusted sender`（`on` 记 warn）。按顺序排查：

1. **是不是子框架在发消息**：`isTrusted` 要求 `senderFrame === sender.mainFrame`。被嵌入内容发出的调用一定失败。
2. **页面是否加载过被拒的框架**：`subframes` 监视到未知框架会让整个 `WebContents` 进入撤销态，直到整页重新导航。
3. **URL 是否属于入口页面**：开发环境看 origin + 路径，生产环境看 `file:` 绝对路径（解码后比较，Windows 忽略 ASCII 大小写）。自定义协议、`about:srcdoc`、`data:` 都不在入口集合内。
4. **是不是覆盖层或弹出 DevTools 窗口**：这两类被显式排除，无论 URL 显示什么。
5. **是不是面板用了主窗口通道**：查 `PANEL_CHANNELS` 与 `panel.owns(event.sender)` 两层；`tray:` 系列还要求窗口归属该面板。
6. **是否在导航过程中发的**：`whenSettled` 会等到框架落定后才判定；若页面此时已切到其它页面，判定会以落定后的结果为准。

#### 3. 权限或参数被拒

- **参数问题**：错误消息会给出具体规则，例如"参数个数不匹配"（写明期望与实到）、"URL 必须是 http 或 https"、"路径必须是绝对路径"、"会话 ID 必须是 1 到 256 个字符"、"标签 ID 必须是主进程命名过的"、"DevTools 模式必须是 closed / docked / detached"。这些消息由 Preload 的 `invoke` 去掉 Electron 包装前缀后原样交给页面，因此**用主进程日志里的同一句话去搜页面日志即可对上**。
- **系统权限问题**：先用 `file-access:status` 读状态，再 `file-access:open-settings` 跳转系统设置；完整磁盘访问是整应用级授权，页面无法自行授予。
- **授权未通过**：来源授权返回 `deny`、标签未被共享、接管未交还，都会表现为"调用成功但无效果"。查 `browser:allowed-sites`、`browser:external-session-state` 等读取通道确认当前授权状态。
- **审计与留痕**：`actionLog`（`createLogger('action')`）记录设置变更与动作批次；`diagnostics:actions` 中畸形记录会被计数并汇总成一条 warn；`subscribe` 中某个页面监听器抛错只会 `console.error`，不影响其他监听器，因此"事件没到"通常是订阅时机问题，可用 `app:command`、`window:fullscreen`、`window:focus` 的缓冲重放机制排除。

**章节来源**
- [src/main/ipc.ts:138-250](file://src/main/ipc.ts#L138-L250)
- [src/main/ipc.ts:592-640](file://src/main/ipc.ts#L592-L640)
- [src/main/ipc.ts:1163-1222](file://src/main/ipc.ts#L1163-L1222)
- [src/main/renderer.ts:55-105](file://src/main/renderer.ts#L55-L105)
- [src/preload/ipc.ts:13-58](file://src/preload/ipc.ts#L13-L58)
- [src/preload/index.ts:26-70](file://src/preload/index.ts#L26-L70)
- [src/main/file-access.ts](file://src/main/file-access.ts)
- [src/main/permissions.ts](file://src/main/permissions.ts)

## 依赖分析

```mermaid
graph LR
    SH["shared/ipc.ts 通道契约"] --> PR["preload/ipc.ts 桥接原语"]
    SH --> PX["preload/index.ts 命名空间"]
    SH --> MI["main/ipc.ts 注册与校验"]
    RD["main/renderer.ts 页面身份"] --> MI
    WD["main/window.ts 窗口身份"] --> MI
    SF["main/subframes.ts 框架监视"] --> MI
    TP["main/tray-panel.ts 面板归属"] --> MI
    MI --> NP["main/native-plugins/ipc.ts"]
    MI --> FA["main/file-access.ts"]
    MI --> AT["main/attachments.ts"]
    MI --> PE["main/permissions.ts"]
    MI --> GR["main/grant-requests.ts"]
    MI --> RF["main/request-filter.ts"]
    IDX["main/index.ts 启动装配"] --> MI
```

**图表来源**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/main/ipc.ts:1-120](file://src/main/ipc.ts#L1-L120)
- [src/main/index.ts](file://src/main/index.ts)
- [src/main/renderer.ts:44-80](file://src/main/renderer.ts#L44-L80)
- [src/main/window.ts:146-165](file://src/main/window.ts#L146-L165)

依赖方向是单向的：共享契约被三层同时引用，`main/ipc.ts` 依赖"身份判定"模块（renderer、window、subframes、tray-panel）与各领域能力模块，但那些模块**不反过来依赖 IPC 层**。这种结构保证了守卫逻辑只有一处，不会因为某个领域模块"顺手自己注册一条通道"而分叉。

**章节来源**
- [src/main/ipc.ts:1-120](file://src/main/ipc.ts#L1-L120)
- [src/preload/index.ts:1-24](file://src/preload/index.ts#L1-L24)
- [src/main/index.ts](file://src/main/index.ts)

## 性能考量

信任边界的实现方式直接影响交互延迟，本层的几个取舍值得注意：

- **通道注册是一次性的**：`handle` / `on` 在启动时静态注册，调用路径上没有"反射查找处理器"的额外开销；通道名是字面量，V8 可以做内联缓存。
- **每个事件通道只挂一个 `ipcRenderer` 监听器**：`subscribe` 用 `Set` 扇出，避免多组件订阅同一通道时触发 Node 的监听器上限告警，也避免 N 个监听器各自处理同一载荷。
- **`whenSettled` 只在有待提交框架时才等待**：绝大多数调用走同步分支（判断后立即执行），不会为每次 IPC 引入额外微任务。
- **事件缓冲有上限**：`app:command` 只保留最近 9 条，`window:fullscreen` / `window:focus` 只保留最后一次值，避免页面长时间未订阅导致内存增长。
- **高频状态上报做长度截断**：`browser:active-session` 对标题与 Agent 名做截断，`browser:sessions` 设数组长度上限，避免一次消息携带过大载荷。
- **批量读取替代逐条读取**：股票档案的元信息、交易预案、研究论点都提供 `read-*-batch` 形式，减少 IPC 往返次数——这是"边界不放松、但边界上的车流要少"的典型做法。
- **`invoke` 的错误消息重写**：去掉 Electron 包装前缀只是一次正则替换，但让页面日志与主进程日志可对齐，降低了排障成本（属于可维护性收益，而非吞吐收益）。

## 加固检查表

| 检查项 | 期望 | 证据位置 |
| --- | --- | --- |
| 所有窗口 `nodeIntegration` 关闭 | 主窗口、隐藏宿主、DevTools 窗口均为 `false` | [window.ts:398-440](file://src/main/window.ts#L398-L440) |
| 所有窗口 `contextIsolation`、`sandbox` 打开 | 三者一致，无例外 | [window.ts:75-142](file://src/main/window.ts#L75-L142) |
| 未使用 `remote` 模块 | Preload 只导入 `contextBridge`、`ipcRenderer`、`webUtils` | [preload/index.ts:1-10](file://src/preload/index.ts#L1-L10) |
| `ipcRenderer` 未暴露给页面 | 仅作为 Preload 模块内导入，`exposeInMainWorld` 只暴露 `kettu` | [preload/index.ts:432](file://src/preload/index.ts#L432) |
| 通道名未作为参数暴露 | 命名空间内全部为字面量通道调用 | [preload/index.ts:125-432](file://src/preload/index.ts#L125-L432) |
| 通道白名单无通配 | 逐条 `handle` / `on` 注册，面板用显式集合 | [ipc.ts:168-250](file://src/main/ipc.ts#L168-L250) |
| 来源判定覆盖子框架、覆盖层、DevTools、撤销态 | `isTrusted` 六项条件齐全 | [ipc.ts:138-160](file://src/main/ipc.ts#L138-L160) |
| 面板与托盘双保险 | `mayUse` 白名单 + `panel.owns(event.sender)` | [ipc.ts:1163-1195](file://src/main/ipc.ts#L1163-L1195) |
| 参数必校验 | 类型、长度、范围、枚举、绝对路径、协议白名单 | [ipc.ts:252-480](file://src/main/ipc.ts#L252-L480) |
| 参数个数精确匹配 | `handle` 内比对并抛出可读错误 | [ipc.ts:217-235](file://src/main/ipc.ts#L217-L235) |
| 窗口身份只取 `event.sender` | 无任何"页面自报窗口 ID"的通道 | [ipc.ts:1075-1160](file://src/main/ipc.ts#L1075-L1160) |
| 敏感能力走授权 | 路径、媒体、网站来源、标签、接管、系统权限均有对应授权与撤销入口 | [file-access.ts](file://src/main/file-access.ts)、[grant-requests.ts](file://src/main/grant-requests.ts)、[permissions.ts](file://src/main/permissions.ts) |
| 请求拦截在主进程 | 请求放行判断不落在页面 | [request-filter.ts](file://src/main/request-filter.ts) |
| 附件路径来自真实文件对象 | `webUtils.getPathForFile`，页面无法自报路径 | [preload/index.ts:112-130](file://src/preload/index.ts#L112-L130) |
| 守卫有反向测试 | 非法来源、非法参数、面板矩阵均有用例 | [ipc.test.ts:118-200](file://src/main/ipc.test.ts#L118-L200) |

**章节来源**
- [src/main/window.ts:75-142](file://src/main/window.ts#L75-L142)
- [src/main/window.ts:398-440](file://src/main/window.ts#L398-L440)
- [src/preload/index.ts:1-10](file://src/preload/index.ts#L1-L10)
- [src/preload/index.ts:112-130](file://src/preload/index.ts#L112-L130)
- [src/main/ipc.ts:138-480](file://src/main/ipc.ts#L138-L480)
- [src/main/ipc.test.ts:118-200](file://src/main/ipc.test.ts#L118-L200)

## 结论

这条边界可以压缩成一句话：**页面只表达意图，主进程决定能力**。

- Renderer 一侧的三件套（`sandbox` / `contextIsolation` / `nodeIntegration: false`）保证了"拿不到 Node"；`src/main/renderer.ts` 与 `src/main/window.ts` 的身份判定保证了"即使拿到通道也未必被认作合法来源"。
- Preload 一侧的窄接口（`window.kettu` + 四个桥接原语）保证了"页面无法自由选择通道"，并且所有通道名只能出现在 Preload 源码里，形成一份可评审的能力清单。
- 主进程一侧的 `isTrusted` + `mayUse` + 参数校验 + 授权流程，保证了"每一次调用都重新判来源、重新判参数"，授权则进一步把危险能力从"一次调用"降解为"一次需要用户同意的请求"。

判断"某个能力该在哪一层放行"的结论因此很稳定：需要操作系统、文件系统、网络或其它进程的能力，**只能在主进程实现**；页面获得的是它的一段受校验、受授权、可撤销的投影。新增能力时按"契约 → 主进程注册 → 参数校验 →（必要时）面板白名单 → Preload 暴露 → 页面调用"推进，并同步补一条非法来源或非法参数的测试，这条边界就会一直有效。