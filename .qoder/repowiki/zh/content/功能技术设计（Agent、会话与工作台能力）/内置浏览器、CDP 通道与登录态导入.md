# 内置浏览器、CDP 通道与登录态导入

<cite>
**本文引用文件**
- [browser.ts](file://src/shared/browser.ts)
- [views.ts](file://src/main/browser/views.ts)
- [tabs.ts](file://src/main/browser/tabs.ts)
- [cdp.ts](file://src/main/browser/cdp.ts)
- [transport.ts](file://src/main/browser/transport.ts)
- [console-errors.ts](file://src/main/browser/console-errors.ts)
- [annotate.ts](file://src/main/browser/annotate.ts)
- [overlay.ts](file://src/main/browser/overlay.ts)
- [origins.ts](file://src/main/browser/origins.ts)
- [policy.ts](file://src/main/browser/policy.ts)
- [site-icons.ts](file://src/main/browser/site-icons.ts)
- [tools.ts](file://src/main/browser/tools.ts)
- [external.ts](file://src/main/browser/external.ts)
- [external-cdp.ts](file://src/main/browser/external-cdp.ts)
- [extension-server.ts](file://src/main/browser/extension-server.ts)
- [native-messaging.ts](file://src/main/browser/native-messaging.ts)
- [service.ts](file://src/main/browser/signins/service.ts)
- [reader.ts](file://src/main/browser/signins/reader.ts)
- [write.ts](file://src/main/browser/signins/write.ts)
- [keychain.ts](file://src/main/browser/signins/keychain.ts)
- [chromium.ts](file://src/main/browser/signins/chromium.ts)
- [firefox.ts](file://src/main/browser/signins/firefox.ts)
- [protocol.ts](file://src/main/browser/signins/protocol.ts)
- [sites.ts](file://src/main/browser/signins/sites.ts)
- [validate.ts](file://src/main/browser/signins/validate.ts)
- [runner.ts](file://src/main/browser/signins/runner.ts)
- [worker.ts](file://src/main/browser/signins/worker.ts)
- [brought.ts](file://src/main/browser/signins/brought.ts)
- [index.ts](file://src/main/browser/signins/index.ts)
- [browser-tabs.ts](file://src/agent-host/browser-tabs.ts)
- [browser-turns.ts](file://src/agent-host/browser-turns.ts)
- [browser-pane.tsx](file://src/renderer/src/features/browser/browser-pane.tsx)
- [address-field.tsx](file://src/renderer/src/features/browser/address-field.tsx)
- [address.ts](file://src/renderer/src/features/browser/address.ts)
- [origin-bar.tsx](file://src/renderer/src/features/browser/origin-bar.tsx)
- [browser-devtools-dock.tsx](file://src/renderer/src/features/browser/browser-devtools-dock.tsx)
- [browser-find-bar.tsx](file://src/renderer/src/features/browser/browser-find-bar.tsx)
- [sign-ins-dialog.tsx](file://src/renderer/src/features/browser/sign-ins-dialog.tsx)
- [sign-in-offer.tsx](file://src/renderer/src/features/browser/sign-in-offer.tsx)
- [sign-in-parts.tsx](file://src/renderer/src/features/browser/sign-in-parts.tsx)
- [sign-in-text.ts](file://src/renderer/src/features/browser/sign-in-text.ts)
- [site-mark.tsx](file://src/renderer/src/features/browser/site-mark.tsx)
- [external-browser-panel.tsx](file://src/renderer/src/features/browser/external-browser-panel.tsx)
</cite>

## 目录
1. [章节定位与边界](#章节定位与边界)
2. [代码组织与入口](#代码组织与入口)
3. [架构总览](#架构总览)
4. [核心组件分析](#核心组件分析)
5. [界面与交互](#界面与交互)
6. [数据模型](#数据模型)
7. [通信接口](#通信接口)
8. [安全设计](#安全设计)
9. [性能与资源管理](#性能与资源管理)
10. [排障指南](#排障指南)
11. [附录：三列表](#附录三列表)
12. [结语](#结语)

## 章节定位与边界

内置浏览器是 Kettu 桌面应用内的受控网页通道：它让 Agent 能打开网页、读取页面、点击与输入、截图并把截图与标注回传给会话，同时让用户在同一会话里用地址栏自行浏览。它只服务于「本机桌面窗口」这一宿主：所有页面由主进程持有的 `WebContentsView` 承载，渲染进程只画外框、标签条与工具栏，并把页面在窗口中的位置回传给主进程。

本章覆盖四类能力：

- **受控访问与标注**：标签模型、导航与来源白名单、元素标注、控制台错误面板。
- **CDP 通道**：主进程通过调试协议驱动页面，也通过它读取控制台错误、执行标注脚本、完成冻结/解冻。
- **外部浏览器登录态导入**：把用户在本机 Chromium 系或 Firefox 系浏览器里的登录态以只读方式读取，写入 Kettu 自己的浏览器会话分区；不向外部浏览器回写任何内容。
- **Agent 桥接**：`agent-host` 侧把浏览器能力登记为 Agent 工具，并做标签列表的裁剪与校验。

边界说明：内置浏览器没有远端服务，也不提供终端或文件树一类能力；外部浏览器通道只连接用户本机的浏览器进程（调试端口或浏览器扩展），不涉及托管式远程浏览器。登录态导入得到的 Cookie 与站点记录只落在本机用户数据目录与 `persist:kettu-browser` 分区。研究相关的浏览与截图仅用于信息整理，不构成投资建议。

**本节来源**
- [views.ts:1-4](file://src/main/browser/views.ts#L1-L4)
- [browser.ts:1-10](file://src/shared/browser.ts#L1-L10)

## 代码组织与入口

浏览器能力在四个进程边界上分工：`src/shared/browser.ts` 定义共享数据模型与限额，`src/main/browser/` 持有页面与协议，`src/renderer/src/features/browser/` 负责界面，`src/agent-host/browser-*.ts` 负责把它们暴露为工具。登录态导入单独收敛在 `src/main/browser/signins/`。

| 目录或文件 | 职责 | 关键符号或入口 |
|---|---|---|
| [browser.ts](file://src/shared/browser.ts) | 共享类型、限额、尺寸计算、工具名与错误码 | `BROWSER_PARTITION`、`PageSize`、`BrowserState`、`BrowserToolName`、`BrowserToolErrorCode` |
| [views.ts](file://src/main/browser/views.ts) | 视图与标签生命周期、导航、标注、截图、冻结/解冻、DevTools | `BrowserViews`、`NoBrowserWindowError`、`NavigateResult` |
| [tabs.ts](file://src/main/browser/tabs.ts) | 纯标签模型与释放策略 | `TabStrip`、`tabsToRelease`、`idleTabsToRelease`、`listTabs`、`tabsText` |
| [policy.ts](file://src/main/browser/policy.ts) | 协议与导航准入 | `BrowserPolicy`、`isAllowedNavigation`、`isHttp` |
| [origins.ts](file://src/main/browser/origins.ts) | 来源白名单存储与判定 | `BrowserOrigins`、`BrowserOriginStore` |
| [cdp.ts](file://src/main/browser/cdp.ts) | 调试协议连接与命令/事件 | 供视图、标注、控制台错误、评测使用 |
| [transport.ts](file://src/main/browser/transport.ts) | CDP 消息传输层 | 连接建立与消息收发 |
| [annotate.ts](file://src/main/browser/annotate.ts) | 元素标注注入脚本与绑定消息 | `ANNOTATE_WORLD`、`ANNOTATE_BINDING`、`sanitizeAnnotatedPayload` |
| [overlay.ts](file://src/main/browser/overlay.ts) | Agent 控制浮层页面 | `PageOverlay` |
| [console-errors.ts](file://src/main/browser/console-errors.ts) | 控制台错误归并与去重 | `appendConsoleError`、`parseCdpConsoleError` |
| [site-icons.ts](file://src/main/browser/site-icons.ts) | 站点图标收集 | 与页面打开回调配合产出 favicon |
| [tools.ts](file://src/main/browser/tools.ts) | 浏览器工具到视图方法的映射 | 承接 Agent 工具调用 |
| [external.ts](file://src/main/browser/external.ts) / [external-cdp.ts](file://src/main/browser/external-cdp.ts) | 用系统默认浏览器打开，或附加外部浏览器调试端口 | 外部打开与附加 |
| [extension-server.ts](file://src/main/browser/extension-server.ts) / [native-messaging.ts](file://src/main/browser/native-messaging.ts) | 浏览器扩展通道与原生消息宿主 | 扩展握手、浏览器身份识别 |
| [signins/](file://src/main/browser/signins/index.ts) | 登录态读取、校验与写入 | `service.ts`、`reader.ts`、`write.ts` 等 |
| [browser-tabs.ts](file://src/agent-host/browser-tabs.ts) / [browser-turns.ts](file://src/agent-host/browser-turns.ts) | 向 Agent 暴露标签能力与回合上下文 | 标签上报、调用转发 |
| [browser-pane.tsx](file://src/renderer/src/features/browser/browser-pane.tsx) | 侧栏浏览器面板 | 标签条、页面外框、尺寸上报 |
| [address-field.tsx](file://src/renderer/src/features/browser/address-field.tsx) / [address.ts](file://src/renderer/src/features/browser/address.ts) | 地址栏与地址规范化 | 输入、跳转、展示 |
| [origin-bar.tsx](file://src/renderer/src/features/browser/origin-bar.tsx) | 新来源的确认条 | 允许、拒绝、记住 |
| [browser-devtools-dock.tsx](file://src/renderer/src/features/browser/browser-devtools-dock.tsx) | DevTools 停靠槽位 | 停靠与分离布局 |
| [browser-find-bar.tsx](file://src/renderer/src/features/browser/browser-find-bar.tsx) | 页内查找条 | 匹配计数与关闭 |
| [sign-ins-dialog.tsx](file://src/renderer/src/features/browser/sign-ins-dialog.tsx) / [sign-in-offer.tsx](file://src/renderer/src/features/browser/sign-in-offer.tsx) | 登录态导入引导 | 浏览器与站点选择、结果提示 |
| [sign-in-parts.tsx](file://src/renderer/src/features/browser/sign-in-parts.tsx) / [sign-in-text.ts](file://src/renderer/src/features/browser/sign-in-text.ts) | 导入界面的构件与文案 | 列表行、状态文案 |
| [site-mark.tsx](file://src/renderer/src/features/browser/site-mark.tsx) | 会话中的站点标识 | 图标与来源展示 |
| [external-browser-panel.tsx](file://src/renderer/src/features/browser/external-browser-panel.tsx) | 外部浏览器连接面板 | 连接状态、标签共享 |

**本节来源**
- [views.ts:5-70](file://src/main/browser/views.ts#L5-L70)
- [tabs.ts:1-30](file://src/main/browser/tabs.ts#L1-L30)
- [browser.ts:1-200](file://src/shared/browser.ts#L1-L200)
- [browser.ts:900-1143](file://src/shared/browser.ts#L900-L1143)

## 架构总览

整个内置浏览器遵循「主进程持有页面、渲染进程持有外框」的分工。页面视图挂在可见主窗口上；当所有桌面窗口都关闭、而 Agent（例如后台例行任务）仍需浏览器时，主进程可创建一个隐藏宿主窗口来承载这些视图，等新窗口出现后再把视图迁入。

```mermaid
graph TB
    subgraph 渲染进程
        Pane["browser-pane.tsx<br/>标签条与页面外框"]
        Address["address-field.tsx / address.ts<br/>地址栏"]
        OriginBar["origin-bar.tsx<br/>来源确认"]
        Devtools["browser-devtools-dock.tsx<br/>DevTools 槽位"]
        Find["browser-find-bar.tsx<br/>页内查找"]
        SigninUI["sign-ins-dialog.tsx / sign-in-offer.tsx<br/>登录态导入"]
        ExternalPanel["external-browser-panel.tsx<br/>外部浏览器面板"]
        SiteMark["site-mark.tsx<br/>站点标识"]
    end

    subgraph 主进程
        Views["views.ts<br/>BrowserViews"]
        Tabs["tabs.ts<br/>TabStrip 与释放策略"]
        Policy["policy.ts / origins.ts<br/>准入与来源白名单"]
        Annotate["annotate.ts / overlay.ts<br/>标注与控制浮层"]
        Console["console-errors.ts<br/>控制台错误归并"]
        CDP["cdp.ts / transport.ts<br/>调试协议"]
        Tools["tools.ts<br/>工具映射"]
        Icons["site-icons.ts<br/>站点图标"]
        External["external.ts / external-cdp.ts<br/>外部浏览器"]
        ExtServer["extension-server.ts / native-messaging.ts<br/>扩展通道"]
        Signins["signins/<br/>登录态读取与写入"]
    end

    subgraph Agent 宿主
        BT["browser-tabs.ts"]
        BTurn["browser-turns.ts"]
    end

    Page["内置页面 WebContentsView<br/>分区 persist:kettu-browser"]
    UserBrowser["用户本机外部浏览器"]

    Pane --> Views
    Address --> Views
    OriginBar --> Policy
    Devtools --> Views
    Find --> Views
    SigninUI --> Signins
    ExternalPanel --> External
    SiteMark --> Icons
    Views --> Tabs
    Views --> Policy
    Views --> Annotate
    Views --> Console
    Views --> CDP
    Views --> Page
    CDP --> Page
    Tools --> Views
    BT --> Tools
    BTurn --> BT
    External --> UserBrowser
    External --> CDP
    ExtServer --> External
    Signins --> Page
    Views --> Icons
```

**图表来源**
- [views.ts:1-70](file://src/main/browser/views.ts#L1-L70)
- [tabs.ts:31-60](file://src/main/browser/tabs.ts#L31-L60)
- [browser.ts:1-60](file://src/shared/browser.ts#L1-L60)

页面所在分区固定为 `persist:kettu-browser`，所有会话共用；每个页面视图都使用沙箱、上下文隔离、禁用 Node 集成、开启 Web 安全的配置，并关闭「导航时抢焦点」，避免后台加载或热更新把用户的输入焦点抢走。内置 DevTools 视图使用另一组同样收紧的偏好设置。

## 核心组件分析

### 标签模型：TabStrip

`TabStrip` 只做账本，不碰页面。它维护一张有序的标签表，并刻意把「面板选中」与「Agent 当前标签」分成两个独立状态：

- `selected`：面板展示哪个标签，由用户选择决定。
- `agent`：Agent 自己的当前标签，用户的切换不会改它；当 Agent 还没有标签时，`agentTarget()` 会把面板选中的标签「认领」为自己的，之后用户再切换也不影响它。
- `opener`：被 `window.open` 打开的弹窗标签排在其打开者之后；弹窗关闭时，打开者重新接管面板与 Agent 的光标。
- `allowed`：用户打开的标签默认 Agent 不能操作，只有用户显式允许后，`usable()` 才为真；否则工具返回 `needs_allow`。

关闭标签时的回落顺序被写死：先回到打开者，其次左邻，再次右邻；Agent 的标签被关掉时回到打开者或清空。这些规则让「用户随手关一个标签」不会打乱 Agent 正在读的页面。

```mermaid
classDiagram
    class TabStrip {
        -list StripTab[]
        -chosen string
        -agentTab string
        -allowed Set
        +tabs readonly
        +selected string
        +agent string
        +size number
        +add(id, how) void
        +select(id) bool
        +usable(id) bool
        +allow(id, allowed) bool
        +byOf(id) string
        +setAgent(id) void
        +agentTarget() string
        +remove(id) void
        +clear() void
    }

    class BrowserViews {
        +show(sessionId, agent, readOnly) void
        +hide(sessionId) void
        +close(sessionId) void
        +newTab(sessionId) string
        +selectTab(sessionId, tabId) void
        +closeTab(sessionId, tabId) void
        +navigate(sessionId, url) void
        +openLink(sessionId, url) void
        +load(sessionId, url) Promise
        +setPageSize(sessionId, mode) Promise
        +setAnnotate(sessionId, enabled) Promise
        +capture(sessionId) Promise
        +freeze(sessionId) Promise
        +thaw(sessionId) Promise
        +setDevTools(sessionId, mode) BrowserDevToolsMode
        +consoleErrors(sessionId) BrowserConsoleError[]
        +setSessions(sessionIds) void
    }

    class Tab {
        +id string
        +sessionId string
        +view WebContentsView
        +lastShown number
        +released boolean
        +annotating boolean
        +devtoolsMode BrowserDevToolsMode
        +consoleErrors BrowserConsoleError[]
    }

    class Browser {
        +sessionId string
        +strip TabStrip
        +bounds BrowserBounds
        +framed boolean
        +shown boolean
        +frozen boolean
        +driving boolean
        +readOnly boolean
    }

    class BrowserViewsDeps {
        +window() BrowserWindow
        +ensureWindow() BrowserWindow
        +send(state) void
        +origins BrowserOriginStore
    }

    BrowserViews --> TabStrip
    BrowserViews --> Browser
    Browser --> TabStrip
    Browser --> Tab
    BrowserViews --> BrowserViewsDeps
```

**图表来源**
- [tabs.ts:31-175](file://src/main/browser/tabs.ts#L31-L175)
- [views.ts:170-236](file://src/main/browser/views.ts#L170-L236)
- [views.ts:277-304](file://src/main/browser/views.ts#L277-L304)
- [views.ts:481-543](file://src/main/browser/views.ts#L481-L543)

标签数量上限分两层：单个会话的标签数由共享常量 `MAX_SESSION_TABS` 约束；所有会话同时常驻的页面由 `MAX_LIVE_TABS`（默认为 4）约束。`listTabs` 与 `tabsText` 把标签翻译成 Agent 可读的行，标记「当前」「已释放」「用户打开、需先询问」，让 Agent 自己知道边界。

**本节来源**
- [tabs.ts:1-257](file://src/main/browser/tabs.ts#L1-L257)
- [browser.ts:300-460](file://src/shared/browser.ts#L300-L460)

### 视图生命周期：BrowserViews

`BrowserViews` 是浏览器的主控类。构造函数接收一组依赖：取当前窗口、按需创建隐藏宿主窗口、把 `BrowserState` 推给渲染进程、查询控制权、判断某个输入是否由 Agent 注入、来源询问与答复回调、标签创建/关闭/重挂调试器等回调。

关键生命周期方法：

| 方法 | 作用 | 备注 |
|---|---|---|
| `show` / `hide` | 面板出现或收起时同步视图可见性、遮罩与节流 | 收起不会销毁页面 |
| `newTab` / `selectTab` / `closeTab` / `close` | 标签增删与整会话关闭 | 关掉最后一个标签等于关闭浏览器 |
| `setBounds` | 接收渲染进程上报的页面矩形 | 小于阈值的瞬时矩形会被忽略 |
| `navigate` / `openLink` | 用户导航与从会话界面打开链接 | 只接受 http/https |
| `load` | 加载地址并等待导航结果 | 有超时 |
| `freeze` / `thaw` / `capture` | 截图冻结、恢复、为消息截图 | 带静态遮罩与超时兜底 |
| `setPageSize` / `resizeAgentTab` | 面板填充、桌面、平板、手机或自定义尺寸 | 尺寸会通过 CDP 注入设备指标 |
| `setAnnotate` | 开关元素标注模式 | 标注脚本在隔离世界执行 |
| `setDevTools` / `toggleDevTools` / `setDevToolsBounds` | DevTools 关闭、停靠、分离 | 停靠视图在窗口间重挂 |
| `findInPage` / `stopFindInPage` | 页内查找 | 结果回传匹配序号与总数 |
| `consoleErrors` / `clearConsoleErrors` | 读取或清空控制台错误 | 每标签上限 50 条 |
| `openExternal` | 交给系统默认浏览器打开 | 与内置页面互不影响 |
| `setSessions` / `endSessions` / `closeAll` | 会话集合同步与退出清理 | 会话消失时释放其浏览器 |

视图的可见性并非只由「面板是否打开」决定：主窗口进入 HTML 全屏（例如视频全屏）时，页面视图、停靠的 DevTools 与控制浮层会临时隐藏并在退出全屏后无损恢复；窗口切换时，视图会从旧窗口摘下再挂到新窗口，避免出现两个宿主同时持有同一视图。

**本节来源**
- [views.ts:350-407](file://src/main/browser/views.ts#L350-L407)
- [views.ts:481-543](file://src/main/browser/views.ts#L481-L543)
- [views.ts:544-780](file://src/main/browser/views.ts#L544-L780)
- [views.ts:865-1070](file://src/main/browser/views.ts#L865-L1070)
- [views.ts:1123-1932](file://src/main/browser/views.ts#L1123-L1932)

### CDP 通道

调试协议是内置浏览器的「神经」：标注脚本注入、隔离世界上下文、设备指标覆盖、控制台错误采集、页内评测都走这条通道。`transport.ts` 负责消息收发，`cdp.ts` 负责命令与事件的封装；视图侧保存每个标签的调试连接状态，当连接迟到或僵死时会重建并通知外部重新启用所需域，而不重复绑定监听器。

几个与协议直接相关的实现要点：

- **输入注入识别**：Agent 通过 CDP 注入的输入与用户真实输入需要区分。视图依赖注入回调判断事件来源，接管期间用户鼠标事件被统一拦截，而 Agent 自身注入的事件放行，避免用户滚动导致 Agent 点错元素。
- **设备模拟**：选择手机或平板尺寸时，页面会被告知触控、移动端 User-Agent 与视口宽度；桌面尺寸则保留真实屏幕信息。像素比在手机与平板上有固定倍数，其余沿用屏幕。
- **键盘快捷键**：页面自身接管了 `Mod+[`、`Mod+]`、`Mod+R`、`Mod+T`、`Mod+F` 与 DevTools 快捷键，非 macOS 平台还接管 `Alt+←/→`，防止网页抢走浏览器级别的操作。
- **控制台错误**：从协议事件解析出错误或未捕获异常，按标签归并、去重计数，并按 100 毫秒的合并窗口推送给渲染进程，避免高频页面把界面刷爆。

```mermaid
sequenceDiagram
    participant Agent as "Agent 工具调用"
    participant Host as "agent-host/browser-tabs"
    participant Tools as "tools.ts"
    participant Views as "BrowserViews"
    participant CDP as "cdp.ts"
    participant Page as "内置页面"

    Agent->>Host: "browser_navigate 或其他工具"
    Host->>Tools: "转发带 callId 的调用请求"
    Tools->>Views: "按会话与工具分派"
    Views->>CDP: "注入脚本 / 设备指标 / 评测"
    CDP->>Page: "执行命令"
    Page-->>CDP: "命令结果与事件"
    CDP-->>Views: "返回结果或错误"
    Views-->>Host: "结构化结果与文本"
    Host-->>Agent: "工具输出"
```

**图表来源**
- [views.ts:409-477](file://src/main/browser/views.ts#L409-L477)
- [views.ts:1192-1320](file://src/main/browser/views.ts#L1192-L1320)
- [console-errors.ts](file://src/main/browser/console-errors.ts)
- [cdp.ts](file://src/main/browser/cdp.ts)

### 外部浏览器与扩展通道

内置浏览器之外，Kettu 还支持用户在本机外部浏览器里操作页面，并通过两种方式把页面交给 Agent：

1. **调试端口附加**：`external-cdp.ts` 连接外部 Chromium 系浏览器的调试端口，`autoconnect-port` 一类逻辑负责寻找可连接的端口。连接在回合空闲后可按设置自动断开（立即、60 秒、5 分钟或仅手动），以减少对用户浏览器的长期占用。
2. **浏览器扩展 + 原生消息**：`extension-server.ts` 与 `native-messaging.ts` 建立扩展与桌面应用的通道，扩展上报标签、共享与收回操作，桌面端回传操作反馈与轻提示。

外部浏览器的身份识别经过了专门加固：优先采信宿主进程识别出的已知品牌，其次采信扩展自报的结构化标识，最后才用显示名推断；泛化的「Google Chrome」名称不会被强行当作 Chrome，以免把 Vivaldi、Arc 等隐去品牌的浏览器标错。共享标签的列表只用于用户自己的选择界面，Agent 看到的标签需要经过共享与附加状态过滤。

`external.ts` 本身提供「用系统默认浏览器打开」的出口：当用户希望脱离受控视图、在熟悉的环境里查看时，视图调用 `openExternal` 转交系统处理，内置页面不受影响。

**本节来源**
- [browser.ts:900-1143](file://src/shared/browser.ts#L900-L1143)
- [external.ts](file://src/main/browser/external.ts)
- [external-cdp.ts](file://src/main/browser/external-cdp.ts)
- [extension-server.ts](file://src/main/browser/extension-server.ts)
- [native-messaging.ts](file://src/main/browser/native-messaging.ts)
- [views.ts:1700-1706](file://src/main/browser/views.ts#L1700-L1706)

### 登录态导入：signins

登录态导入的目标很克制：把用户已经在本机浏览器里登录过的站点，以只读方式「带过来」，写进 Kettu 自己的浏览器分区，从而让内置页面直接处于已登录状态。读取方向是单向的，`signins/` 不回写外部浏览器的存储。

模块按职责拆分：

| 文件 | 职责 |
|---|---|
| [service.ts](file://src/main/browser/signins/service.ts) | 对外提供服务：发起导入、汇总结果、与界面交互 |
| [reader.ts](file://src/main/browser/signins/reader.ts) | 读取编排：从各浏览器存储中取出候选记录 |
| [write.ts](file://src/main/browser/signins/write.ts) | 写入内置浏览器会话分区，完成「导入」 |
| [chromium.ts](file://src/main/browser/signins/chromium.ts) | Chromium 系（Chrome、Edge、Brave、Arc、Vivaldi 等）存储对接 |
| [firefox.ts](file://src/main/browser/signins/firefox.ts) | Firefox 系存储对接 |
| [keychain.ts](file://src/main/browser/signins/keychain.ts) | 在 macOS 上取用系统钥匙串中的解密材料 |
| [protocol.ts](file://src/main/browser/signins/protocol.ts) | 导入通道的消息与记录类型 |
| [sites.ts](file://src/main/browser/signins/sites.ts) | 可导入站点清单与展示信息 |
| [validate.ts](file://src/main/browser/signins/validate.ts) | 对读取到的记录做字段与范围校验 |
| [runner.ts](file://src/main/browser/signins/runner.ts) | 执行一次导入任务 |
| [worker.ts](file://src/main/browser/signins/worker.ts) | 在后台执行单元中完成读取，避免阻塞主进程 |
| [brought.ts](file://src/main/browser/signins/brought.ts) | 记录已带入的站点结果，供界面展示 |
| [index.ts](file://src/main/browser/signins/index.ts) | 模块统一导出 |

导入的边界由三层共同保证：`sites.ts` 限定可选站点范围；`validate.ts` 丢弃不符合字段约束或超出范围的记录；`write.ts` 只写入内置分区。表单与结果提示由 [sign-ins-dialog.tsx](file://src/renderer/src/features/browser/sign-ins-dialog.tsx) 与 [sign-in-offer.tsx](file://src/renderer/src/features/browser/sign-in-offer.tsx) 承担。

```mermaid
flowchart TD
    Open(["打开登录态导入"]) --> Scan["service.ts 扫描本机可用浏览器"]
    Scan --> Pick["用户选择浏览器与站点"]
    Pick --> Read["reader.ts 读取 Cookie 存储"]
    Read --> Enc{"记录已加密?"}
    Enc -->|"是"| Key["keychain.ts 取解密材料"]
    Enc -->|"否"| Check
    Key --> Check["validate.ts 校验字段与站点范围"]
    Check --> Ok{"存在有效记录?"}
    Ok -->|"否"| Empty["提示导入为空"]
    Ok -->|"是"| Write["write.ts 写入内置浏览器分区"]
    Write --> Reload["刷新页面，登录态生效"]
```

**图表来源**
- [service.ts](file://src/main/browser/signins/service.ts)
- [reader.ts](file://src/main/browser/signins/reader.ts)
- [validate.ts](file://src/main/browser/signins/validate.ts)
- [sign-ins-dialog.tsx](file://src/renderer/src/features/browser/sign-ins-dialog.tsx)

### 站点图标与站点标识

页面打开成功后，主进程会把地址与页面声明的图标回传给会话，[site-icons.ts](file://src/main/browser/site-icons.ts) 负责收集与挑选，渲染进程用 [site-mark.tsx](file://src/renderer/src/features/browser/site-mark.tsx) 在会话、链接与标签上展示站点标识。它只做展示，不参与登录态或来源判定。

**本节来源**
- [views.ts:350-407](file://src/main/browser/views.ts#L350-L407)
- [site-icons.ts](file://src/main/browser/site-icons.ts)

### Agent 侧桥接

Agent 通过 `kettu` 工具集访问浏览器，共享层定义了 17 个工具：导航、后退、刷新、快照、点击、输入、按键、滚动、下拉选择、截图、等待、控制台消息、网络请求、评测、询问用户、标签管理、调整尺寸。

会话中的标签会被裁剪成紧凑列表上报给 Agent 宿主：标识、地址、标题都有字符上限，地址只接受 http/https，非法项直接丢弃；列表按顺序比较可避免重复推送。用户打开的标签带有 `allowed` 标记，未允许的标签会以 `needs_allow` 拒绝 Agent 的调用。若回合并非来自桌面应用，工具会明确告诉 Agent 浏览器不可用，并建议用户自行查看或从桌面应用重新发起。

**本节来源**
- [browser.ts:300-460](file://src/shared/browser.ts#L300-L460)
- [browser.ts:700-820](file://src/shared/browser.ts#L700-L820)
- [browser-tabs.ts](file://src/agent-host/browser-tabs.ts)
- [browser-turns.ts](file://src/agent-host/browser-turns.ts)

## 界面与交互

浏览器面板由标签条、地址栏、页面外框与工具区组成。渲染进程不知道页面内容，它只负责把外框矩形上报，主进程据此摆放原生视图；因此页面滚动、焦点与视频播放都不会被 React 重渲染打断。

```mermaid
graph LR
    Strip["标签条<br/>新建、选择、关闭"] --> State["BrowserState<br/>标签、选中、导航状态"]
    Addr["地址栏<br/>输入与跳转"] --> State
    State --> Frame["页面外框<br/>上报 bounds"]
    Frame --> Native["原生页面视图<br/>WebContentsView"]
    Toolbar["工具区<br/>标注、截图、尺寸、查找、DevTools"] --> Native
```

界面要点：

- **标签条**：显示标题、加载状态、站点图标与「已释放」状态；被释放的标签在选中时重新加载。
- **地址栏**：只接受 http/https；地址规范化逻辑在 [address.ts](file://src/renderer/src/features/browser/address.ts) 中，输入框行为在 [address-field.tsx](file://src/renderer/src/features/browser/address-field.tsx) 中。
- **来源确认条**：页面要打开新来源时，[origin-bar.tsx](file://src/renderer/src/features/browser/origin-bar.tsx) 在面板内询问允许或拒绝，并可在超时后自动按拒绝处理。
- **页内查找**：[browser-find-bar.tsx](file://src/renderer/src/features/browser/browser-find-bar.tsx) 展示匹配序号与总数；页面内按 Escape 或发生导航时查找会被清空并关闭。
- **DevTools**：[browser-devtools-dock.tsx](file://src/renderer/src/features/browser/browser-devtools-dock.tsx) 提供停靠槽位；停靠的 DevTools 是原生视图，分离时移入独立窗口，模式在关闭、停靠、分离之间切换。
- **标注与截图**：开启标注后，用户点选的元素会以结构化记录（选择器、标签、角色、可访问名、文本、可见属性、外框与视口）回传；同一页面同一选择器会去重，单条消息最多附带 10 个元素引用。截图会在页面之上先铺一张静态遮罩，避免捕获到半帧或闪烁。
- **控制台错误面板**：错误按级别、文本、地址、行列、堆栈与次数展示，最长保留 50 条；错误在标签切换时随选中标签切换。
- **登录态导入引导**：入口在浏览器面板内，导入向导说明可选浏览器与站点，并在完成后回到页面验证登录状态。

**本节来源**
- [views.ts:740-780](file://src/main/browser/views.ts#L740-L780)
- [views.ts:1389-1528](file://src/main/browser/views.ts#L1389-L1528)
- [views.ts:1529-1665](file://src/main/browser/views.ts#L1529-L1665)
- [browser.ts:460-620](file://src/shared/browser.ts#L460-L620)

## 数据模型

浏览器相关的模型可以分成四组：标签与视图、页面状态、标注与快照、登录态与外部浏览器。所有跨进程传输的类型都做运行时校验，尤其是来自界面的地址、标题与标注字段。

| 模型 | 关键字段 | 约束或语义 |
|---|---|---|
| `StripTab` | `id`、`opener`、`by` | 记录打开者与来源（Agent 或用户） |
| `AddTab` | `after`、`opener`、`select`、`agent` | 决定插入位置与是否成为 Agent 标签 |
| `Tab` | `view`、`hostWindow`、`lastShown`、`released`、`annotating`、`devtoolsMode`、`consoleErrors` | 主进程内部标签状态 |
| `Browser` | `strip`、`bounds`、`framed`、`shown`、`frozen`、`driving`、`readOnly` | 一个会话的浏览器整体状态 |
| `BrowserState` | `tabs`、`selected`、`agentTab`、`url`、`viewport`、`control`、`originRequest`、`consoleErrorCount` | 推送给渲染进程的完整快照 |
| `PageSize` | `name`、`width`、`height`、`mobile` | 桌面 1280×800、平板 768×1024、手机 390×844；自定义边长 320–2560 |
| `BrowserElementAnnotation` | `selector`、`tag`、`role`、`accessibleName`、`text`、`attributes`、`rect`、`viewport` | 标注记录，附带长度上限 |
| `BrowserConsoleError` | `level`、`text`、`url`、`line`、`column`、`stack`、`count` | 单标签最多 50 条，文本/地址/堆栈均有上限 |
| `SessionBrowserTab` | `id`、`url`、`title`、`active`、`by`、`allowed` | 上报给 Agent 宿主的标签视图，字段有长度上限 |
| `BrowserCallRequest` | `callId`、`sessionId`、`tool`、`args`、`projectPath`、`allowTab` | Agent 工具转发请求 |
| `Signin` 记录（`signins/protocol.ts`） | 浏览器、站点、Cookie 字段 | 读取后先校验再写入内置分区 |
| `ExternalBrowserStatus` | `connected`、`browserName`、`port`、`detectedBrowsers`、`extensionInstances`、`nativeHostRegistered` | 外部浏览器连接与检测状态 |
| `ExternalBrowserTabInfo` | `id`、`title`、`url`、`owner`、`shared`、`attached` | 外部浏览器标签共享状态 |

尺寸模型有两个容易混淆的概念：`BrowserBounds` 是页面在窗口中的物理矩形，`PageSize` 是页面自身布局的逻辑尺寸。桌面页会随面板宽度缩放但仍以 1280 像素为基准布局；平板与手机保留固定比例，并在下方留出尺寸标注行。面板矩形小于 120 像素时会被视为瞬时布局，不会标记为已就绪。

**本节来源**
- [browser.ts:1-300](file://src/shared/browser.ts#L1-L300)
- [browser.ts:300-700](file://src/shared/browser.ts#L300-L700)
- [views.ts:170-236](file://src/main/browser/views.ts#L170-L236)
- [views.ts:277-304](file://src/main/browser/views.ts#L277-L304)

## 通信接口

界面与主进程之间传递的是快照和事件，而不是逐个操作页面的指令；Agent 与主进程之间传递的是带编号的调用请求。两种通道互不混用。

| 接口 | 方向 | 说明 |
|---|---|---|
| `send(BrowserState)` | 主进程 → 渲染进程 | 标签列表、选中项、地址、视口、控制权、来源请求、错误计数等整体快照 |
| `originAsked` | 主进程 → 渲染进程或会话卡片 | 页面请求新来源，等待用户答复 |
| `originAnswered` | 双向 | 答复会在面板与来源卡片之间同步，只算一次 |
| `annotated` | 主进程 → 渲染进程 | 用户在标注模式下点选元素 |
| `findResult` | 主进程 → 渲染进程 | 匹配序号、总数、最终更新与关闭标记 |
| `consoleErrors` | 主进程 → 渲染进程 | 选中标签的错误快照 |
| `BrowserCallRequest` / `BrowserCallAnswer` | Agent 宿主 ↔ 主进程 | 以 `callId` 配对，成功返回文本、结构化值与可选图片，失败返回错误码 |
| `checkOrigin` / `answerOrigin` / `allowedSites` / `removeAllowedSite` | 主进程内部与界面 | 来源判定与白名单维护 |
| `list`、`new`、`select`、`close` | Agent 工具 `browser_tabs` | 标签的增删查选 |
| `setSessions` / `endSessions` | 主进程内部 | 会话集合变化时建立或释放浏览器 |
| `openExternal` | 渲染进程 → 主进程 | 交给系统浏览器打开当前页面 |

```mermaid
sequenceDiagram
    participant UI as "浏览器面板"
    participant Views as "BrowserViews"
    participant Store as "origins.ts"
    participant User as "用户"

    UI->>Views: "navigate(url)"
    Views->>Store: "查询项目已允许来源"
    Store-->>Views: "未命中"
    Views-->>UI: "originRequest 快照"
    UI->>User: "展示来源确认条"
    User-->>UI: "允许或拒绝"
    UI->>Views: "answerOrigin(sessionId, requestId, decision)"
    Views->>Store: "允许时写入白名单"
    Views-->>UI: "更新后的 BrowserState"
```

**图表来源**
- [views.ts:544-631](file://src/main/browser/views.ts#L544-L631)
- [views.ts:740-835](file://src/main/browser/views.ts#L740-L835)
- [views.ts:1652-1665](file://src/main/browser/views.ts#L1652-L1665)
- [browser.ts:300-460](file://src/shared/browser.ts#L300-L460)

Agent 调用的一条完整链路如下：Agent 发起工具调用 → `agent-host/browser-tabs.ts` 组织请求并携带会话与项目路径 → 主进程 `tools.ts` 分派 → `BrowserViews` 执行导航、点击或截图 → 结果以文本、结构化值和图片返回。若调用指向用户打开的标签且尚未获准，返回 `needs_allow` 并附带标签信息；若回合不来自桌面应用，返回 `unavailable`。

**本节来源**
- [views.ts:1071-1123](file://src/main/browser/views.ts#L1071-L1123)
- [browser.ts:700-820](file://src/shared/browser.ts#L700-L820)
- [tools.ts](file://src/main/browser/tools.ts)

## 安全设计

浏览器的安全边界集中在「准入、隔离、最小化、可审计」四点：

1. **来源白名单与导航拦截**：所有导航先做协议判定（只允许 http/https），再查项目已允许来源；未命中则暂停导航等待用户答复，超时或拒绝都返回 `not_allowed`。白名单按项目保存，可在界面中逐条移除。页面发起的 `window.open` 同样走来源与标签规则，不会绕过检查。
2. **进程隔离**：页面运行在独立分区、沙箱与上下文隔离环境中，禁用 Node 集成并保持 Web 安全开启；DevTools 视图也使用同样收紧的配置。标注脚本在隔离世界执行，并携带随机令牌校验绑定消息，消息内容经过清洗后才传给上层。
3. **凭据不外泄**：登录态导入只在内存与本机存储之间流转，读取结果不写日志；日志模块只记录浏览器生命周期与错误摘要，不记录 Cookie 值。导入范围由站点清单与校验层共同收窄，写入只发生在内置分区。
4. **控制权与最小授权**：用户打开的标签默认对 Agent 不可见可用，必须显式允许；Agent 接管期间用户鼠标输入被拦截，避免误操作改变页面；只读的 Bot 会话中浏览器同样只读。
5. **外部浏览器风险提示**：连接用户日常浏览器意味着该浏览器的登录态与标签可能被 Agent 触达。外部浏览器面板会明确展示连接状态、共享标签与「仅用户可选」的标签列表，并提供自动断开策略；标签隔离会把未被共享的标签从 Agent 视野中隐藏。

**本节来源**
- [views.ts:544-631](file://src/main/browser/views.ts#L544-L631)
- [views.ts:306-345](file://src/main/browser/views.ts#L306-L345)
- [views.ts:113-134](file://src/main/browser/views.ts#L113-L134)
- [policy.ts](file://src/main/browser/policy.ts)
- [origins.ts](file://src/main/browser/origins.ts)
- [browser.ts:900-1143](file://src/shared/browser.ts#L900-L1143)

## 性能与资源管理

浏览器是内存大户，因此实现里有多层回收与节流：

- **常驻上限与 LRU**：跨会话最多 4 个常驻页面。需要新页面时，先释放最久未展示且未被占用的页面；正在显示、正被 Agent 使用或正在创建的页面不会被释放。
- **空闲释放**：后台隐藏页面空闲超过 10 分钟后释放 `WebContents`，并计算下一次到期时间，避免无意义的定时唤醒；再次选中时自动重载。
- **冻结与解冻**：面板隐藏或标签切换时冻结页面，保留一张静态图作为过渡；恢复时等待新帧与绘制确认，超时则直接显示，保证不卡住界面。
- **截图节流**：截图有 10 秒总时限，遮罩撤除有 250 毫秒兜底，静态帧最多等待 500 毫秒；截图期间共用遮罩，并发请求不会叠加多张。
- **导航与尺寸等待**：导航最长 30 秒；尺寸确认等待 2 秒，避免布局永远等不到回执。
- **后台节流策略**：Agent 驱动期间页面保持正常计时与动画；驱动结束后恢复普通后台页面的节流行为。隐藏 DevTools 槽位设置有最小边长，防止极小布局导致原生视图抖动。
- **事件合并**：控制台错误按 100 毫秒合并推送；错误列表有固定上限，避免长期运行累积。

**本节来源**
- [tabs.ts:1-257](file://src/main/browser/tabs.ts#L1-L257)
- [views.ts:74-110](file://src/main/browser/views.ts#L74-L110)
- [views.ts:1652-1780](file://src/main/browser/views.ts#L1652-L1780)
- [views.ts:740-770](file://src/main/browser/views.ts#L740-L770)

## 排障指南

### CDP 附加失败

表现：外部浏览器显示已检测到但无法连接；或页面操作报超时。常见原因是外部浏览器未以调试端口启动、端口被占用、扩展未完成握手，或回合空闲后按设置自动断开。处理顺序：确认外部浏览器版本与调试端口；查看外部浏览器面板的连接状态与最近错误；切换到扩展通道或重新连接；检查自动断开策略是否设为立即。内置侧则关注调试器重连回调是否被触发，重连后需要重新启用所需域而不是重复绑定监听。

### 页面不渲染

表现：面板打开但页面区域空白。优先检查是否上报了有效矩形：小于 120 像素的矩形会被忽略，浏览器会一直停留在「未就绪」状态并使用默认 1280×800 的离屏尺寸。其次检查是否存在可用宿主窗口：所有桌面窗口关闭且不允许创建隐藏宿主窗口时，操作会抛出「无浏览器窗口」错误。再次检查主窗口是否处于 HTML 全屏，页面视图在此时会临时隐藏。若标签显示「已释放」，选中它会触发重新加载。

### 登录态导入为空

表现：向导完成但没有可导入站点。常见原因：外部浏览器正在运行并锁定 Cookie 数据库；所选浏览器或站点不在支持范围；记录已加密但系统钥匙串未授权访问；校验层因字段缺失或超出范围丢弃了记录；站点清单过滤后为空。处理顺序：关闭外部浏览器后重试、确认系统钥匙串授权、换一个站点或浏览器验证、查看导入结果中的逐站点状态。

### 跨域受限

表现：页面能打开但读取或评测返回受限结果。网页自身的同源策略与沙箱限制不会因浏览器面板而放宽；标注脚本运行在隔离世界，只能读取页面可见信息并按清洗规则回传；部分站点禁止被嵌入或限制自动化访问。处理方式：改用页内可见信息与截图、让用户手动登录或确认、必要时用系统浏览器打开由用户自行核对；不要尝试绕过目标站点的安全策略。

**本节来源**
- [views.ts:135-150](file://src/main/browser/views.ts#L135-L150)
- [views.ts:740-770](file://src/main/browser/views.ts#L740-L770)
- [views.ts:939-1070](file://src/main/browser/views.ts#L939-L1070)
- [browser.ts:120-200](file://src/shared/browser.ts#L120-L200)
- [signins/validate.ts](file://src/main/browser/signins/validate.ts)

## 附录：三列表

### 表 A-1 浏览器工具、能力与典型错误

| 工具 | 能力 | 典型错误码 |
|---|---|---|
| `browser_navigate` / `browser_navigate_back` / `browser_reload` | 导航、后退、刷新 | `not_allowed`、`navigation_failed`、`unavailable` |
| `browser_snapshot` | 读取页面可交互结构 | `no_page`、`timeout` |
| `browser_click` / `browser_type` / `browser_press_key` / `browser_scroll` / `browser_select_option` | 页面交互 | `needs_allow`、`stale_ref`、`user_has_control` |
| `browser_take_screenshot` | 截图并回传图片 | `timeout`、`no_page` |
| `browser_wait_for` | 等待条件成立 | `timeout`、`stopped` |
| `browser_console_messages` / `browser_network_requests` | 读取控制台与网络信息 | `no_page` |
| `browser_evaluate` | 在页面中求值 | `invalid`、`no_page` |
| `browser_ask_user` | 向用户询问 | `stopped`、`unavailable` |
| `browser_tabs` | 列表、新建、选择、关闭标签 | `needs_allow`、`invalid` |
| `browser_resize` | 桌面、平板、手机或自定义尺寸 | `invalid` |

**本节来源**
- [browser.ts:700-820](file://src/shared/browser.ts#L700-L820)

### 表 A-2 主进程关键方法、调用方与作用

| 方法 | 调用方 | 作用 |
|---|---|---|
| `show` / `hide` | 面板与窗口生命周期 | 同步可见性、遮罩与节流 |
| `newTab` / `selectTab` / `closeTab` | 标签条与 Agent 标签工具 | 标签增删选 |
| `navigate` / `openLink` | 地址栏与会话链接 | 用户导航与链接复用 |
| `checkOrigin` / `answerOrigin` | 来源确认条与会话卡片 | 白名单判定与答复 |
| `setAnnotate` | 工具栏 | 开关元素标注 |
| `capture` / `freeze` / `thaw` | 消息截图与面板切换 | 截图与冻结恢复 |
| `setDevTools` | 面板菜单 | 关闭、停靠、分离 |
| `setSessions` / `endSessions` / `closeAll` | 会话集合与退出流程 | 建立或释放浏览器 |

**本节来源**
- [views.ts:544-780](file://src/main/browser/views.ts#L544-L780)
- [views.ts:1389-1780](file://src/main/browser/views.ts#L1389-L1780)
- [views.ts:1891-1932](file://src/main/browser/views.ts#L1891-L1932)

### 表 A-3 时序与阈值、默认值与作用

| 参数 | 默认值 | 作用 |
|---|---|---|
| 常驻页面上限 | 4 | 超出时按最久未展示释放 |
| 空闲释放 | 10 分钟 | 隐藏页面回收内存，选中时重载 |
| 导航超时 | 30 秒 | 防止导航永久挂起 |
| 截图超时 | 10 秒 | 截图总时限 |
| 遮罩撤除 | 250 毫秒 | 恢复视口后等待新帧的兜底 |
| 静态帧等待 | 500 毫秒 | 无帧页面不铺遮罩 |
| 尺寸确认 | 2 秒 | 等待页面确认布局 |
| 控制台合并推送 | 100 毫秒 | 降低高频错误对界面的冲击 |
| 控制台错误上限 | 50 条 | 限制单标签累积 |
| 标注引用上限 | 10 条 | 限制单条消息附带的元素 |
| 来源等待 | 约 2 分钟 | 用户未答复则按拒绝处理 |

**本节来源**
- [tabs.ts:5-9](file://src/main/browser/tabs.ts#L5-L9)
- [views.ts:74-110](file://src/main/browser/views.ts#L74-L110)
- [views.ts:350-407](file://src/main/browser/views.ts#L350-L407)
- [browser.ts:460-620](file://src/shared/browser.ts#L460-L620)

### 表 A-4 故障现象、判据与处置

| 现象 | 判据 | 处置 |
|---|---|---|
| 外部浏览器连不上 | 状态显示检测到但未连接 | 检查调试端口、扩展握手与自动断开设置 |
| 页面空白 | 面板已打开但矩形未就绪或无宿主窗口 | 确认矩形尺寸、打开桌面窗口或允许隐藏宿主窗口 |
| 导入为空 | 向导完成但站点列表为空 | 关闭外部浏览器、确认钥匙串授权与站点范围 |
| 页面操作被拒 | 返回 `needs_allow` 或 `not_allowed` | 请用户允许标签或来源，或改用用户自己查看 |
| 读取受限 | 评测或读取返回限制结果 | 使用可见信息与截图，尊重站点同源策略 |

**本节来源**
- [views.ts:135-150](file://src/main/browser/views.ts#L135-L150)
- [browser.ts:700-820](file://src/shared/browser.ts#L700-L820)

## 结语

内置浏览器把「看网页」拆成三个可控层次：主进程持有页面与协议、渲染进程只画外框、Agent 只看到经过裁剪与授权的标签与结果。标签模型把用户选择与 Agent 光标分离，来源白名单与只读导入把风险收窄到用户明确同意的范围，常驻上限、空闲释放与冻结机制则让长期开着浏览器不至于拖垮应用。理解这四层关系，排障时就能快速定位问题出在准入、视图、协议还是桥接环节。