# 主进程（src/main）

<cite>
**本文引用文件**
- [index.ts](file://src/main/index.ts)
- [window.ts](file://src/main/window.ts)
- [ipc.ts](file://src/main/ipc.ts)
- [settings.ts](file://src/main/settings.ts)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [json-file.ts](file://src/main/json-file.ts)
- [app-log.ts](file://src/main/app-log.ts)
- [log.ts](file://src/main/log.ts)
- [diagnostics.ts](file://src/main/diagnostics.ts)
- [utility-host.ts](file://src/main/utility-host.ts)
- [restart-policy.ts](file://src/main/restart-policy.ts)
- [agent-host.ts](file://src/main/agent-host.ts)
- [ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [ashare-actions.ts](file://src/main/ashare-actions.ts)
- [tray.ts](file://src/main/tray.ts)
- [tray-panel.ts](file://src/main/tray-panel.ts)
- [tray-logic.ts](file://src/main/tray-logic.ts)
- [tray-image.ts](file://src/main/tray-image.ts)
- [quit.ts](file://src/main/quit.ts)
- [page-recovery.ts](file://src/main/page-recovery.ts)
- [menu.ts](file://src/main/menu.ts)
- [notifications.ts](file://src/main/notifications.ts)
- [window-bounds.ts](file://src/main/window-bounds.ts)
- [window-visibility.ts](file://src/main/window-visibility.ts)
- [renderer.ts](file://src/main/renderer.ts)
- [artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)
- [media.ts](file://src/main/media.ts)
- [genui/frames.ts](file://src/main/genui/frames.ts)
- [browser/views.ts](file://src/main/browser/views.ts)
- [plugin-host.ts](file://src/main/plugin-host.ts)
- [power-save.ts](file://src/main/power-save.ts)
- [i18n.ts](file://src/main/i18n.ts)
- [app-icon.ts](file://src/main/app-icon.ts)
- [permissions.ts](file://src/main/permissions.ts)
- [proxy.ts](file://src/main/proxy.ts)
- [themes.ts](file://src/main/themes.ts)
- [debug-mode.ts](file://src/main/debug-mode.ts)
- [user-data.ts](file://src/main/user-data.ts)
- [windows-session-end.ts](file://src/main/windows-session-end.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构与主进程分层](#项目结构与主进程分层)
3. [核心组件总览](#核心组件总览)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [启动编排（index.ts）](#启动编排indexts)
   - [窗口与界面](#窗口与界面)
   - [系统桥（ipc.ts）](#系统桥ipcts)
   - [设置（settings.ts）](#设置settingsts)
   - [可观测性（运行日志与诊断）](#可观测性运行日志与诊断)
   - [宿主进程监管（UtilityHost 与 AgentHost）](#宿主进程监管utilityhost-与-agenthost)
   - [A 股文件仓库](#a-股文件仓库)
6. [初始化顺序与依赖关系](#初始化顺序与依赖关系)
7. [主进程唯一持有的能力](#主进程唯一持有的能力)
8. [依赖分析](#依赖分析)
9. [性能与资源占用考量](#性能与资源占用考量)
10. [常见问题排查](#常见问题排查)
11. [结论](#结论)
12. [附录：关键常量与通道速查](#附录关键常量与通道速查)

## 引言

主进程是 Kettu 桌面端的“全部原生能力持有者”。渲染进程、托盘面板页、插件宿主与 Agent 宿主都不直接触碰操作系统：窗口、托盘、系统菜单、自定义协议、会话分区与代理、文件系统写入、电源事件、单实例锁、崩溃与日志，全部由 `src/main` 统一实现，并通过受信的 IPC 通道向页面暴露。

本页面向 `src/main` 的职责划分与协作方式，按以下七组组织：

- **启动编排**：`index.ts` 的应用生命周期、单实例、协议注册、主题与语言、窗口创建与页面恢复；
- **窗口与界面**：`window.ts`、菜单、托盘 `tray.ts`、托盘面板 `tray-panel.ts`、通知、电源与退出；
- **系统桥**：`ipc.ts` 的通道注册、参数校验、受信 sender 白名单与托盘面板通道限制；
- **设置**：`settings.ts` 的读取、写入、校验与迁移；
- **可观测性**：`app-log.ts` 与 `diagnostics.ts`；
- **宿主进程监管**：`utility-host.ts` 与 `agent-host.ts` 的主进程侧适配，包括 Artifacts 导入导出与 A 股工具调用转发；
- **A 股文件仓库**：`ashare-stocks.ts` 与 `ashare-actions.ts` 的职责边界（文件格式、界面与工具调用的完整说明见 A 股专章）。

> 说明：股票档案、交易预案、研究论点、研究摘要均为本地 JSON / Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务；相关研究输出不构成投资建议。

## 项目结构与主进程分层

`src/main` 采用“按能力分目录、按职责分文件”的组织方式：

- 顶层单文件即一个能力：`window.ts`、`tray.ts`、`ipc.ts`、`settings.ts`、`app-log.ts`、`quit.ts` 等；
- 复杂能力下沉为目录：`artifacts/`（预览、内容缓存、协议、导出策略）、`browser/`（内置浏览器视图、外部浏览器、站点登录）、`genui/`（生成式界面帧）、`island/`（灵动岛）、`native-plugins/`（原生插件宿主）、`sync/`、`account/`；
- 共享契约放在 `src/shared`，主进程只通过 `@shared/*` 类型与校验函数与渲染进程、预加载、宿主进程对齐；
- 宿主进程代码在 `src/agent-host`，主进程侧只保留监管与消息适配（`utility-host.ts`、`agent-host.ts`）。

```mermaid
graph TB
    subgraph "入口与编排"
        IDX["index.ts 启动编排"]
        IPC["ipc.ts 系统桥"]
    end

    subgraph "窗口与界面"
        WIN["window.ts 窗口"]
        MENU["menu.ts 应用菜单"]
        TRAY["tray.ts 托盘"]
        PANEL["tray-panel.ts 托盘面板"]
        NOTIF["notifications.ts 通知"]
        QUIT["quit.ts 退出流程"]
    end

    subgraph "设置与可观测性"
        SET["settings.ts 设置仓库"]
        SCHEMA["settings-schema.ts 校验与迁移"]
        JSON["json-file.ts 原子 JSON 文件"]
        LOG["app-log.ts 运行日志"]
        DIAG["diagnostics.ts 诊断信息"]
    end

    subgraph "宿主监管"
        UH["utility-host.ts 进程监管"]
        AH["agent-host.ts 宿主适配"]
        TRAYLOGIC["tray-logic.ts 图标配色判断"]
        TRAYIMG["tray-image.ts 图标位图"]
    end

    subgraph "A 股文件仓库"
        AS["ashare-stocks.ts 文件读写"]
        AA["ashare-actions.ts 工具调用"]
    end

    IDX --> WIN
    IDX --> TRAY
    IDX --> IPC
    IDX --> SET
    IDX --> UH
    IDX --> LOG
    TRAY --> PANEL
    TRAY --> TRAYLOGIC
    TRAY --> TRAYIMG
    PANEL --> WIN
    IPC --> SET
    IPC --> AS
    IPC --> AA
    IPC --> WIN
    UH --> AH
    AH --> AS
    AH --> AA
    SET --> SCHEMA
    SET --> JSON
    LOG --> DIAG
```

**图表来源**
- [index.ts:157-459](file://src/main/index.ts#L157-L459)
- [ipc.ts:1-140](file://src/main/ipc.ts#L1-L140)
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)
- [settings.ts:1-200](file://src/main/settings.ts#L1-L200)
- [app-log.ts:1-200](file://src/main/app-log.ts#L1-L200)
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)
- [agent-host.ts:419-600](file://src/main/agent-host.ts#L419-L600)
- [ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [ashare-actions.ts:1-140](file://src/main/ashare-actions.ts#L1-L140)

## 核心组件总览

| 分组 | 文件 | 核心职责 | 对外能力 |
| :--- | :--- | :--- | :--- |
| 启动编排 | `index.ts` | 单实例锁、协议注册、并行读取设置与主题、会话与代理、装配全部服务 | 无直接通道；向各模块注入依赖 |
| 窗口 | `window.ts` | 创建/恢复窗口、窗口集合分类、主题与缩放、可见性追踪 | 主窗口、隐藏浏览器宿主窗口、DevTools 窗口 |
| 菜单 | `menu.ts` | 安装应用菜单、同步“总在最前”勾选、快捷键退出请求 | `installMenu`、`syncAlwaysOnTopMenu`、`requestQuitByShortcut` |
| 托盘 | `tray.ts` | 托盘图标、状态行、右键短菜单、左右键分工 | `KettuTray` 实例 |
| 托盘面板 | `tray-panel.ts` | macOS 菜单栏面板窗口、尺寸与定位、空闲回收 | 面板窗口与 `tray:*` 通道服务端 |
| 系统桥 | `ipc.ts` | 通道注册、受信 sender 判定、参数校验、面板通道白名单 | 全部 `invoke`/`send` 通道 |
| 设置 | `settings.ts` | 读取一次、校验后合并、原子写入、历史迁移 | `SettingsStore` 方法与变更监听 |
| 运行日志 | `app-log.ts` | 日志目录、崩溃转储、意外退出检测、控制台转写 | `openAppLog`、`logsFolder` 等 |
| 诊断 | `diagnostics.ts` | 运行时版本、平台、宿主状态与历史 | `mainDiagnostics` |
| 宿主监管 | `utility-host.ts` | 派生 utility process、端口交接、崩溃退避与重启 | `UtilityHost` 状态机 |
| 宿主适配 | `agent-host.ts` | 初始化消息序列、主进程↔宿主消息路由、Artifacts 与 A 股转发 | `AgentHost` |
| A 股仓库 | `ashare-stocks.ts` | 股票档案/交易预案/研究论点的本地文件读写、根目录配置 | 纯函数式异步 API |
| A 股动作 | `ashare-actions.ts` | 面向 Agent 的工具调用校验、筛选、分页、摘要格式化 | `runAshareToolCall` |

**本节来源**
- [index.ts:157-459](file://src/main/index.ts#L157-L459)
- [ipc.ts:1-140](file://src/main/ipc.ts#L1-L140)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)
- [settings.ts:1-200](file://src/main/settings.ts#L1-L200)
- [app-log.ts:1-200](file://src/main/app-log.ts#L1-L200)
- [diagnostics.ts:1-27](file://src/main/diagnostics.ts#L1-L27)
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)
- [agent-host.ts:1-200](file://src/main/agent-host.ts#L1-L200)
- [ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [ashare-actions.ts:1-140](file://src/main/ashare-actions.ts#L1-L140)

## 架构总览

主进程在结构上是典型的 Electron “单一权威”模型：渲染进程只拿到预加载暴露的窄接口，所有需要原生权限的动作都回流到主进程；两个宿主进程（Agent 宿主、插件宿主）通过 `MessagePort` 与页面通信，但进程的生死、重启与跨域能力（文件、密钥、系统浏览器）仍由主进程代理。

```mermaid
graph TB
    subgraph "系统层"
        OS["macOS / Windows / Linux"]
        FS["本地文件系统"]
        TRAYOS["菜单栏或通知区域"]
        POWER["电源与关机事件"]
    end

    subgraph "主进程"
        BOOT["index.ts 启动编排"]
        IPC["ipc.ts 受信通道"]
        WIN["window.ts 原生窗口"]
        TRAY["tray.ts / tray-panel.ts"]
        SET["settings.ts"]
        LOGS["app-log.ts / diagnostics.ts"]
        UH["utility-host.ts"]
        AH["agent-host.ts"]
        REPO["ashare-stocks.ts / ashare-actions.ts"]
        PROT["自定义协议 artifact / media / genui"]
    end

    subgraph "子进程与页面"
        PAGES["渲染页面与托盘面板页"]
        AGHOST["Agent 宿主 utility process"]
        PLHOST["插件宿主"]
    end

    OS --> BOOT
    FS --> REPO
    TRAYOS --> TRAY
    POWER --> BOOT
    BOOT --> WIN
    BOOT --> TRAY
    BOOT --> IPC
    BOOT --> UH
    BOOT --> PROT
    BOOT --> SET
    BOOT --> LOGS
    PAGES --> IPC
    IPC --> WIN
    IPC --> SET
    IPC --> REPO
    IPC --> AH
    IPC --> TRAY
    UH --> AGHOST
    UH --> PLHOST
    AH --> AGHOST
    AGHOST --> AH
    PROT --> FS
```

**图表来源**
- [index.ts:100-156](file://src/main/index.ts#L100-L156)
- [index.ts:628-812](file://src/main/index.ts#L628-L812)
- [index.ts:922-1168](file://src/main/index.ts#L922-L1168)
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [ipc.ts:1-140](file://src/main/ipc.ts#L1-L140)
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)
- [agent-host.ts:419-600](file://src/main/agent-host.ts#L419-L600)
- [artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)
- [media.ts](file://src/main/media.ts)

## 详细组件分析

### 启动编排（index.ts）

`index.ts` 是全应用的装配点，也是唯一在 `app.whenReady()` 前后都持有全局编排权的地方。它的执行可以分为“模块顶层”“`start()` 前半段”“`start()` 后半段”三层。

#### 顶层：数据目录、单实例与协议

在读取任何数据之前，主进程先确定用户数据目录：模块顶层解析 `--user-data-dir` 开关与 `KETTU_USER_DATA` 环境变量，开发运行由 `user-data.ts` 的 `devUserDataPath` 计算，并调用 `app.setPath('userData', …)`。这一步必须在单实例锁之前完成，因为 Electron 的单实例锁以数据目录为键。

随后：

- 通过 `app.requestSingleInstanceLock(lockData())` 取得单实例身份；第二个实例由 `second-instance` 事件唤醒既有进程；
- 打开应用日志（`openAppLog`），日志级别与是否回显取决于是否打包、是否 `--verbose`、是否调试运行；
- 在应用就绪前注册特权协议方案：`artifactScheme`、`mediaScheme`、`genUiScheme`，对应的处理器分别由 `artifacts/protocol.ts`、`media.ts`、`genui/frames.ts` 提供。

`second-instance` 的处理有两个分支：若参数表明用户请求调试而当前不是调试运行，则向页面发送“确认重启并进入调试”的命令；否则直接调用 `showMainWindow()` 把主窗口带到前台。同时会取消挂起的 Windows 会话结束标记，避免误判为异常退出。

#### `start()` 前半段：并行读取与“首屏即正确”

为了避免白屏与主题闪烁，`start()` 在窗口出现之前并行读取六类数据：设置、窗口状态、应用状态、主题目录、主题来源清单、插件主题，并在 macOS 上探测内置灵动岛 helper 是否可读。窗口随后由 `window.ts` 依据这些状态创建，因此首帧就带有正确的主题、尺寸与位置。

就绪后的固定动作包括：

- `watchProcesses()` 挂接进程与退出事件观察；
- `markRunning()` 写入运行标记，用于下次启动判断上次是否异常结束；
- 设置应用用户模型 ID 与应用图标；
- 限制默认会话的权限，只允许主页面使用；
- 同步“登录时打开”；
- 计算启动模式（是否登录启动、是否后台启动）；
- 解析系统语言并与设置中的语言策略匹配，随后应用图标、主题、缩放、“总在最前”。

语言与主题的应用顺序有明确意图：先 `setLocale`，再做任何需要本地化文案的服务（托盘菜单、通知、宿主提示）；先 `applyTheme`，再创建窗口。

#### `start()` 中段：会话、代理与主题

主进程为不同用途建立独立会话分区，避免 Cookie、缓存与代理互相污染：

- `kettu-themes`：主题目录的网络请求，只在该会话中抓取；
- `kettu-avatars`：贡献者头像；
- `kettu-system-proxy`：固定为系统代理模式且关闭缓存，供宿主与插件查询系统代理（含 PAC 与绕过规则）；
- 内置浏览器使用 `BROWSER_PARTITION` 会话，并通过 `BrowserProxySync` 跟随设置更新代理。

代理认证由 `CustomProxyAuthHandler` 统一接管 `app.on('login')`；若检测到 Chromium 不支持的 SOCKS 用户名密码，会记录明确警告而不是静默失败。`ThemeStore` 负责当前主题、主题切换广播与窗口配色更新，`ThemeCatalog` 负责从主题目录拉取元数据。

#### `start()` 后段：托盘、浏览器、宿主与 IPC

后段按“先界面、再宿主、最后系统桥”的顺序装配：

| 行号区间 | 装配内容 | 说明 |
| :--- | :--- | :--- |
| 约 340-420 | `TrayPanel`（仅 macOS）与 `KettuTray` | 面板依赖“主进程已能回答 IPC”这一前置条件，因此以 `ipcReady` 开关保护 |
| 约 420-470 | 浏览器视图、外部浏览器、浏览器工具 | 通过延迟绑定解决“页面需要宿主、宿主需要页面”的循环依赖 |
| 470 起 | `PluginHost` | 插件宿主在 `will-quit` 时统一停止 |
| 635 起 | `AgentHost` | 注入设置、市场密钥、颜色模式、电池状态、浏览器标签同步等依赖 |
| 763 起 | `Artifacts` | Artifacts 预览、内容缓存与协议处理 |
| 812 起 | `configurePageRecovery` | 页面崩溃后的恢复策略 |
| 922 起 | `registerIpcHandlers` | 主窗口与普通页面的完整通道表 |
| 943 起 | `registerTrayIpc` | 托盘面板专用通道 |
| 974 起 | `will-quit` 清理 | 与 628 行的清理分工，覆盖退出阶段 |
| 1096-1113 | `powerMonitor` | `shutdown`、`suspend`、`on-battery`、`on-ac`、`resume` |
| 1154-1161 | 单实例锁、日志、协议注册 | 位于 `start()` 之外的顶层执行 |

托盘面板的装配顺序值得单独说明：面板页面启动时会读取设置，因此 `TrayPanel` 的 `togglePanel` 在 `ipcReady` 为假时直接返回 `false`，`KettuTray` 据此不弹面板。这避免了“面板已显示但主进程还没有通道可答”的半初始化状态。

```mermaid
sequenceDiagram
    participant Shell as "操作系统"
    participant Boot as "index.ts 顶层"
    participant Start as "start()"
    participant Store as "设置与状态"
    participant UI as "窗口与托盘"
    participant Host as "宿主进程"
    participant Bridge as "IPC 系统桥"

    Shell->>Boot: "启动应用"
    Boot->>Boot: "解析 user-data-dir 并 setPath"
    Boot->>Boot: "requestSingleInstanceLock"
    Boot->>Boot: "openAppLog"
    Boot->>Boot: "registerSchemesAsPrivileged"
    Boot->>Start: "调用 start()"
    Start->>Store: "并行读取 settings / window / app state / themes"
    Start->>Start: "app.whenReady()"
    Start->>Start: "watchProcesses 与 markRunning"
    Start->>Start: "权限限制、语言、图标、主题、缩放"
    Start->>UI: "TrayPanel 与 KettuTray"
    Start->>Host: "PluginHost、AgentHost、Artifacts"
    Start->>UI: "页面恢复配置与窗口"
    Start->>Bridge: "registerIpcHandlers 与 registerTrayIpc"
    Start->>Start: "接入 powerMonitor 与退出清理"
```

**图表来源**
- [index.ts:100-156](file://src/main/index.ts#L100-L156)
- [index.ts:157-459](file://src/main/index.ts#L157-L459)
- [index.ts:460-628](file://src/main/index.ts#L460-L628)
- [index.ts:628-812](file://src/main/index.ts#L628-L812)
- [index.ts:812-974](file://src/main/index.ts#L812-L974)
- [index.ts:974-1168](file://src/main/index.ts#L974-L1168)
- [user-data.ts](file://src/main/user-data.ts)
- [debug-mode.ts](file://src/main/debug-mode.ts)

#### 生命周期事件与“页面恢复”

除 `whenReady` 与 `second-instance` 外，`index.ts` 还覆盖：

- `app.on('login')`：代理认证；
- `app.on('will-quit')`：插件宿主停止、宿主停机、日志刷新；
- `powerMonitor` 的 `shutdown` / `suspend` / `resume`：关机前清理、休眠时通知宿主、恢复时重新同步；
- `windows-session-end.ts` 提供的 Windows 会话结束监听：在系统注销或关机查询阶段移除运行标记，避免下一次启动误报崩溃。

页面恢复由 `page-recovery.ts` 提供 `revivePage`、`watchPage`，`window.ts` 在窗口创建时挂接，`index.ts` 在 812 行调用 `configurePageRecovery` 注入主进程侧策略。恢复的目标是让崩溃的页面重新加载而不是留下空窗口。

**本节来源**
- [index.ts:100-156](file://src/main/index.ts#L100-L156)
- [index.ts:157-459](file://src/main/index.ts#L157-L459)
- [index.ts:460-628](file://src/main/index.ts#L460-L628)
- [index.ts:628-812](file://src/main/index.ts#L628-L812)
- [index.ts:812-974](file://src/main/index.ts#L812-L974)
- [index.ts:974-1168](file://src/main/index.ts#L974-L1168)
- [page-recovery.ts](file://src/main/page-recovery.ts)
- [windows-session-end.ts](file://src/main/windows-session-end.ts)
- [proxy.ts](file://src/main/proxy.ts)
- [themes.ts](file://src/main/themes.ts)
- [i18n.ts](file://src/main/i18n.ts)

### 窗口与界面

#### 原生窗口（window.ts）

`window.ts` 定义了主进程对“窗口”的全部认知，并刻意把窗口分成几类互不干扰的集合：

| 集合 | 判定方式 | 用途 |
| :--- | :--- | :--- |
| 面板窗口 | `panels` 弱集合 + `markPanel` | 托盘面板，不计入主窗口集合，不参与焦点与广播 |
| 隐藏浏览器宿主 | `hiddenBrowserHosts` 弱集合 | 主窗口隐藏或后台时继续承载内置浏览器的 `WebContentsView` |
| DevTools 弹出窗 | `devtoolsWindows` 弱集合 | 从内置浏览器弹出的独立开发者工具窗口 |
| 覆盖层页面 | `overlays` 弱集合 | 页面内的覆盖层，只允许走自己的通道 |
| 普通应用窗口 | `appWindows()` 过滤上述集合 | 主窗口、会话窗口等 |

这一分层直接服务于 IPC 信任判定：`isPanel`、`isOverlay`、`isDevToolsContents` 都在 `ipc.ts` 中被引用，用来拒绝来自非主页面上下文的调用。

窗口配色上，`window.ts` 定义了与渲染端 `tokens.css` 中 `--bg-sidebar` 对齐的背景色（浅色 `#f8f8f8`、深色 `#0e0e10`），在窗口创建与主题切换时先涂背景再加载页面，避免启动白闪或黑闪。Windows 窗口控制按钮的符号颜色也随明暗主题切换，并带有兜底超时（`WIN32_THEME_OVERLAY_FALLBACK_MS`），防止页面未回调时控制按钮停留在旧色调。

窗口状态依赖 `window-bounds.ts`：`DEFAULT_WINDOW_SIZE`、`MIN_WINDOW_SIZE`、`parseWindowState`、`placeWindow` 负责把保存的尺寸与位置放回当前显示器工作区，`WindowStateStore` 负责读写。可见性追踪由 `window-visibility.ts` 提供，用于判断应用是否真正可见，从而决定后台节流与通知策略。

```mermaid
classDiagram
    class WindowStateStore {
        +load(userDataPath) Promise
        +get() SavedWindowState
        +save() void
    }
    class WindowVisibilityTracker {
        +attach() void
        +isVisible() bool
    }
    class BrowserWindow {
        +show() void
        +hide() void
        +focus() void
        +isDestroyed() bool
    }
    class PanelWindow {
        +markPanel() void
        +isPanel() bool
    }
    class HiddenBrowserHost {
        +createHiddenBrowserHostWindow() BrowserWindow
        +isHiddenBrowserHostWindow() bool
    }
    class DevToolsWindow {
        +createDevToolsWindow() BrowserWindow
        +isDevToolsWindow() bool
    }

    WindowStateStore --> BrowserWindow : "提供尺寸与位置"
    WindowVisibilityTracker --> BrowserWindow : "追踪可见性"
    BrowserWindow <|-- PanelWindow : "归类"
    BrowserWindow <|-- HiddenBrowserHost : "归类"
    BrowserWindow <|-- DevToolsWindow : "归类"
```

**图表来源**
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [window-bounds.ts](file://src/main/window-bounds.ts)
- [window-visibility.ts](file://src/main/window-visibility.ts)
- [renderer.ts](file://src/main/renderer.ts)

#### 菜单、托盘与托盘面板

- **应用菜单**：`menu.ts` 负责 `installMenu` 与 `syncAlwaysOnTopMenu`，并在用户通过快捷键请求退出时调用 `requestQuitByShortcut`，把“退出”集中到 `quit.ts` 的流程中。
- **托盘图标**：`tray.ts` 持有 `Tray` 实例。图标在 macOS 菜单栏、Windows 通知区域与 Linux 托盘中保持一致；macOS 左键打开托盘面板、右键打开短菜单；状态不通过图标表达，而由菜单、面板与通知呈现。图标配色需要读取桌面主题：Linux 通过 Freedesktop 门户读取 `color-scheme`，Windows 通过注册表读取任务栏主题与强调色，解析逻辑集中在 `tray-logic.ts`，位图生成集中在 `tray-image.ts`，并带有限量缓存。
- **托盘面板**：`tray-panel.ts` 只服务 macOS。面板宽度固定为 340，定位算法 `panelBounds` 会居中到图标下方，图标靠屏幕底部时翻转到上方，并始终限制在工作区内；页面上报高度后由 `panelHeight` 夹取到允许区间。面板隐藏后窗口与渲染器保留 60 秒（`KEEP_AFTER_HIDE_MS`）以支持快速再次打开，超时后释放；打开时最多等待 3 秒让页面报告高度，超时则按当前高度显示。为避免“点击图标先触发失焦再触发点击”导致面板闪烁，失焦后 300 毫秒内的点击被忽略。`LimitReads` 跨页面存活，用于限制面板的读取频率。
- **面板动作**：`openTrayTarget` 把面板里的目标翻译成主进程动作：显示主窗口、新建会话、打开设置、打开指定设置行、打开 Routines / Artifacts / Marketplace 页面、或打开某个会话。面板的开关与控件读写由 `TrayPanelDeps` 注入，包括退出、切换灵动岛/声音/主题、保存自定义组件列表。

```mermaid
sequenceDiagram
    participant User as "用户"
    participant Tray as "KettuTray"
    participant Panel as "TrayPanel"
    participant Window as "主窗口"
    participant Cmd as "sendCommand"

    User->>Tray: "点击 macOS 菜单栏图标"
    Tray->>Panel: "toggle(iconBounds)"
    Panel->>Panel: "panelBounds 计算位置"
    Panel->>Panel: "等待页面报告高度或 3 秒"
    Panel->>User: "显示面板窗口"
    User->>Panel: "点击目标项"
    Panel->>Window: "showMainWindow() 或 openTrayTarget"
    Panel->>Cmd: "open-session / open-settings 等命令"
    User->>Panel: "面板失焦"
    Panel->>Panel: "隐藏并保留 60 秒"
```

**图表来源**
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)
- [tray-logic.ts](file://src/main/tray-logic.ts)
- [tray-image.ts](file://src/main/tray-image.ts)
- [menu.ts](file://src/main/menu.ts)

#### 通知、电源与退出

- **通知**：`notifications.ts` 提供注意提醒、场景音效、重复提醒合并（`RepeatedNotices`）、测试通知与音效预览。`notification-sound.ts` 单独播放通知音，主进程只在系统允许时播放。
- **电源**：`power-save.ts` 的 `IdleSleepBlocker` 在 Routines 或 Bot 工作期间阻止系统空闲休眠；`index.ts` 把 `powerMonitor` 的电池、交流电、休眠、恢复、关机事件转发给宿主与托盘。
- **退出**：`quit.ts` 的 `QuitFlow` 统一收口退出请求，区分“关闭窗口”和“退出应用”；`app-log.ts` 的 `markCleanExit` 在 `will-quit`、`quit` 与会话结束时移除运行标记并刷新日志，确保下次启动不会误报“上次异常退出”。

**本节来源**
- [notifications.ts](file://src/main/notifications.ts)
- [power-save.ts](file://src/main/power-save.ts)
- [quit.ts](file://src/main/quit.ts)
- [app-log.ts:50-200](file://src/main/app-log.ts#L50-L200)
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)

### 系统桥（ipc.ts）

`ipc.ts` 是主进程唯一对页面开放的入口。它的设计目标不是“注册很多通道”，而是“任何通道都先证明调用者可信”。

#### 受信 sender 判定

`isTrusted(event)` 同时要求：

1. `senderFrame` 非空；`senderFrame` 必须是该 `webContents` 的主框架；
2. 发送者不是覆盖层（`isOverlay`）；
3. 框架 URL 属于应用自己的渲染页面（`isRendererUrl`）；
4. 发送者没有被子框架守卫撤销（`isRevoked`）；
5. 能从 `webContents` 反查到 `BrowserWindow`。

这五条组合起来，意味着即使页面通过 `history.pushState` 改写了 URL，也无法冒充主页面；iframe 在框架提交前发起的调用会被 `whenSettled` 推迟到所有框架落定后再判定。

#### 面板通道白名单

托盘面板是唯一被允许调用主进程的“非主窗口页面”，但它只能使用固定集合：

| 通道 | 用途 |
| :--- | :--- |
| `settings:get` | 读取设置 |
| `themes:get` | 读取主题状态 |
| `island:status` | 读取灵动岛状态 |
| `agent-host:connect` | 连接 Agent 宿主端口 |
| `agent-host:restart` | 重启失败的 Agent 宿主 |
| `tray:open` | 打开目标 |
| `tray:quit` | 退出应用 |
| `tray:hide` | 隐藏面板 |
| `tray:resize` | 上报面板高度 |
| `tray:switch` | 切换灵动岛/声音/主题 |
| `tray:save-widgets` | 保存面板组件 |
| `tray:limits-due` | 读取用量限额 |

`mayUse` 先排除覆盖层与 DevTools，再判断发送者是否属于面板；面板之外的页面不受此白名单限制，但仍受“可信 sender”约束。面板的身份由窗口标记决定，而不是 URL，避免页面自行改写路径绕过。

#### 参数校验与调用约束

`handle()` 与 `on()` 两个包装器统一完成：

- 信任判定与面板限制；
- **参数个数校验**：`invoke` 通道声明 arity，数量不符直接抛错；
- 调试日志：每次调用以通道名记录；
- 返回类型由 `@shared/ipc` 的 `IpcInvokeChannel` / `IpcInvokeResult` 约束。

具体参数校验工具包括：

| 校验器 | 约束 |
| :--- | :--- |
| `harnessId` | 必须是已知的 Agent 标识 |
| `sessionId` | 非空、长度不超过 256、不含 NUL |
| URL 参数 | 长度不超过 8192 |
| 边界参数 | 坐标与尺寸限制在 100000 以内 |
| `stockPathArg` | 必须为绝对路径、长度不超过 4096、不含 NUL |
| `stockPathsArg` | 最多 500 个项目路径，逐项校验 |

#### 依赖注入与三类注册函数

`IpcDeps` 把主进程服务显式传入，避免 `ipc.ts` 反向依赖 `index.ts`：设置、Agent 目录、主题、头像、Agent 宿主、Artifacts、生成式界面帧、浏览器视图、外部浏览器、站点图标、媒体授权、市场密钥、退出流程、灵动岛、原生插件宿主，以及可选的页面可见性回调。

对外提供三个注册入口：

- `registerIpcHandlers(deps)`：主窗口与普通页面的完整通道；
- `registerSignInIpc(signIns)`：站点登录相关通道；
- `registerTrayIpc(trayPanel)`：托盘面板专用通道。

除上表列出的面板通道外，通道按域分组注册：设置读写、浏览器视图与外部浏览器、站点登录、媒体与附件、主题与插件、市场密钥、A 股股票档案与交易预案等。A 股通道直接调用 `ashare-stocks.ts` 的读写函数，并先用 `stockPathArg` / `stockPathsArg` 校验路径。

```mermaid
flowchart TD
    Start(["收到 IPC 调用"]) --> Trusted{"isTrusted 通过"}
    Trusted -->|否| Reject["拒绝并记录警告"]
    Trusted -->|是| Settled["whenSettled 等待框架落定"]
    Settled --> MayUse{"mayUse 允许该通道"}
    MayUse -->|否| Reject
    MayUse -->|是| Arity{"参数个数匹配"}
    Arity -->|否| Reject
    Arity -->|是| Validate["业务参数校验"]
    Validate --> Handler["调用注入的服务处理"]
    Handler --> Result["返回结果"]
```

**图表来源**
- [ipc.ts:1-250](file://src/main/ipc.ts#L1-L250)
- [ashare-stocks.ts:87-110](file://src/main/ashare-stocks.ts#L87-L110)
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [renderer.ts](file://src/main/renderer.ts)

**本节来源**
- [ipc.ts:1-250](file://src/main/ipc.ts#L1-L250)
- [ipc.ts:250-700](file://src/main/ipc.ts#L250-L700)
- [ashare-stocks.ts:87-110](file://src/main/ashare-stocks.ts#L87-L110)

### 设置（settings.ts）

`SettingsStore` 是 `settings.json` 的唯一所有者：启动时读取一次，之后每次修改都经过校验、合并、变更分区计算与原子写入。

#### 读取与容错

加载流程按以下顺序决策：

1. 文件不存在：使用默认设置；
2. 文件可读：`parseSettingsFile` 解析并给出来自新版本的只读标识；
3. 文件损坏：记录问题清单，把原文件隔离（`quarantineFile`），再用默认设置继续，并立即保存；
4. 文件来自更新版本：本次运行只读，日志明确提示“更改不会保存”。

若文件中没有 `initialSetup` 字段，说明是首次引入该字段之前的文件，加载时视为“已完成初始设置”，避免老用户再次看到引导。

#### 迁移

加载阶段执行多项迁移，全部是“幂等且可回退”的：

| 迁移 | 触发条件 | 行为 |
| :--- | :--- | :--- |
| Agent 注册 | 缺少 `agentRegistrationVersion` | 读取 `state/sessions.json`、`state/routines.json`、`state/agent-options.json`，把历史使用过的 Agent 标为启用；索引不可读时保守地启用全部 Agent |
| 隐私字段 | `privacy.hideAccount` 为真 | 清除该字段，避免账号、分享与 Git 名称永久遮蔽且无界面可关 |
| Figma MCP | 目录中的 Figma 远端 OAuth 条目 | 改为 Figma 桌面端本地 MCP 端点，规避远端 DCR 的 403 |

Agent 注册迁移失败时不会删除任何 Agent：它选择“保留全部”，并把错误写入日志。这是有意的安全侧：一次索引损坏不应让用户丢失正在使用的 Agent。

#### 写入与变更通知

- `update(patch)`：先 `validateSettingsPatch`，再 `mergeSettings`，最后 `replace`；
- `replace` 用 `changedSections` 计算变更分区，只有真正变化时才写入并通知监听者；
- 写入由 `json-file.ts` 的 `JsonFileWriter` 调度，支持 `flush()` 等待落盘；
- 监听者异常被隔离，不会中断其他监听者；
- Agent 相关操作有专门方法：设置二进制路径、新增、首次扫描结果、重命名、配色、共享配置、移除、移动配置目录。

`settings-schema.ts` 提供 `parseSettingsFile`、`mergeSettings`、`validateSettingsPatch`、`hostSettings`、`assertSafeScratchRootOnDisk` 等纯函数，并负责把完整设置裁剪为宿主可见的 `HostSettings`。`settings-call.ts` 则把 Agent 的设置工具调用翻译成 `SettingsStore` 操作，保证宿主不能绕过校验直接改文件。

```mermaid
flowchart TD
    Load(["SettingsStore.load"]) --> Exists{"文件存在"}
    Exists -->|否| Defaults["使用默认设置"]
    Exists -->|是| Read["readJsonFile"]
    Read --> Ok{"读取成功"}
    Ok -->|否| Quarantine["隔离损坏文件并记录警告"]
    Quarantine --> Defaults
    Ok -->|是| Parse["parseSettingsFile"]
    Parse --> Newer{"来自更新版本"}
    Newer -->|是| ReadOnly["本次运行只读"]
    Newer -->|否| Migrate["执行迁移：Agent 注册 / 隐私字段 / Figma MCP"]
    Migrate --> Save{"需要保存"}
    Save -->|是| Write["JsonFileWriter 原子写入"]
    Save -->|否| Done["返回仓库实例"]
    Defaults --> Write
    Write --> Done
    ReadOnly --> Done
```

**图表来源**
- [settings.ts:1-200](file://src/main/settings.ts#L1-L200)
- [settings.ts:200-270](file://src/main/settings.ts#L200-L270)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [json-file.ts](file://src/main/json-file.ts)

**本节来源**
- [settings.ts:1-200](file://src/main/settings.ts#L1-L200)
- [settings.ts:200-270](file://src/main/settings.ts#L200-L270)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [json-file.ts](file://src/main/json-file.ts)

### 可观测性（运行日志与诊断）

#### 运行日志（app-log.ts）

`app-log.ts` 负责主进程的“可追溯性”，包括日志目录、崩溃转储、意外退出检测和页面控制台转写。

- **日志目录**：`openAppLog` 在应用启动最早阶段调用。如果本次运行有独立数据目录（开发运行或 `--user-data-dir`），日志写到该目录下的 `logs`，避免污染已安装应用的日志轮转；否则使用 Electron 默认日志路径。日志文件名为 `main`，级别在 `--verbose` 或调试运行时为 `debug`，未打包运行时同时回显到终端。日志开启时启用轮转清理。
- **崩溃转储**：`crashReporter.start` 明确 `uploadToServer: false`，转储只留在本机；`pruneDumps` 最多保留 10 个、且不超过 14 天。
- **意外退出检测**：`markRunning` 在用户数据目录写入 `running` 标记，内容包含进程号与版本；若启动时标记已存在，说明上次未正常退出，记录警告并让界面显示提示。`markCleanExit` 在 `will-quit`、`quit` 与会话结束时同步移除标记并刷新日志。
- **Windows 会话结束**：`markPendingSessionEnd` / `cancelPendingSessionEnd` 与 `windows-session-end.ts` 配合，在系统注销查询阶段提前移除标记，用户取消关机时再恢复，避免误报。
- **进程异常**：`watchProcesses` 监听 `render-process-gone` 与 `child-process-gone`，把原因与退出码写入日志。
- **页面控制台**：`watchConsole` 把页面的 warning / error 转发进主进程日志，并缩短来源路径，便于定位。
- **详细记录**：`applyVerbose` 根据设置的截止时间启用或关闭详细记录，到期自动关闭；`clearVerboseRecords` 只在详细记录关闭时删除对应文件。

`log.ts` 的 `createLogger` 为每个模块创建带名字的日志器，因此日志中能直接看到 `main`、`ipc`、`window`、`tray`、`agent-host`、`settings` 等来源。

#### 诊断信息（diagnostics.ts）

`mainDiagnostics` 汇总诊断包中属于主进程的部分：

| 字段 | 内容 |
| :--- | :--- |
| `app` | 应用名、版本、是否打包 |
| `versions` | Electron、Chrome、Node、V8 版本 |
| `platform` / `arch` / `osVersion` | 平台、架构、系统版本 |
| `environment` | 主进程的 `PATH` 与 `SHELL` |
| `launchToInteractiveMs` | 从启动到可交互的耗时 |
| `agentHost` | 宿主状态与最近事件历史 |

宿主事件历史来自 `utility-host.ts` 的记录（上限 100 条），因此诊断包能回答“宿主何时启动、何时崩溃、是否被用户重启”。

**本节来源**
- [app-log.ts:1-200](file://src/main/app-log.ts#L1-L200)
- [app-log.ts:200-298](file://src/main/app-log.ts#L200-L298)
- [diagnostics.ts:1-27](file://src/main/diagnostics.ts#L1-L27)
- [log.ts](file://src/main/log.ts)
- [windows-session-end.ts](file://src/main/windows-session-end.ts)

### 宿主进程监管（UtilityHost 与 AgentHost）

#### UtilityHost：一个可重启的 utility process

`utility-host.ts` 是通用监管器，被 `AgentHost` 与插件宿主复用。它把“派生、握手、端口交接、崩溃退避、限次重启、停止”封装成状态机：

| 状态 | 含义 |
| :--- | :--- |
| `idle` | 从未启动 |
| `starting` | 已派生，等待 ready 消息 |
| `ready` | 可接收消息与端口 |
| `waiting` | 崩溃后等待重启 |
| `failed` | 崩溃过频，等待用户手动重启 |
| `stopping` | 正在退出 |
| `stopped` | 已退出且不再重启 |

关键行为：

- 启动超时为 20 秒；超过未 ready 视为异常；
- 停止先发送 shutdown 消息，6 秒未退出则 `kill()`，再给 2 秒宽限，仍未退出在 macOS/Linux 上使用 `SIGKILL`；
- 崩溃后由 `restart-policy.ts` 的 `RestartPolicy` 决定退避与是否进入 `failed`；
- 页面通过 `connect` 申请端口，未 ready 时进入待连接队列，ready 后统一交接；`revoke` 主动收回端口并通知页面重置；
- 事件历史最多 100 条，记录 `start`、`ready`、`exit`、`crash`、`restart-scheduled`、`failed`、`user-restart`；
- 子进程环境包含日志级别与调试检查器所需变量，stdout/stderr 被转发到主进程日志。

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> starting : "start"
    starting --> ready : "host:ready"
    starting --> waiting : "崩溃或启动超时"
    waiting --> starting : "退避到期"
    waiting --> failed : "超过重启次数"
    failed --> starting : "用户重启"
    ready --> stopping : "stop"
    stopping --> stopped : "进程退出或强杀"
    ready --> waiting : "崩溃"
    waiting --> stopping : "应用退出"
    starting --> stopping : "应用退出"
```

**图表来源**
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)
- [utility-host.ts:220-370](file://src/main/utility-host.ts#L220-L370)
- [restart-policy.ts](file://src/main/restart-policy.ts)

#### AgentHost：主进程侧的协议适配

`AgentHost` 用 `UtilityHost<MainToHost, HostToMain>` 承载 Agent 宿主。它做三件事：按固定顺序发送初始化消息、把页面端口交给宿主、把宿主请求路由到主进程能力。

初始化消息顺序是协议契约的一部分：

1. `host:init`：完整设置、市场密钥、颜色模式、电池状态、浏览器标签快照、窗口节流参数等；
2. 后续每次启动都会再次发送的状态消息：`host:market-keys`、`host:color-mode`、`host:battery`、`host:browser-tabs-sync`；
3. 页面连接时发送 `host:connect`，可附带事件白名单（托盘面板只收有限事件）；
4. 退出时发送 `host:shutdown`，宿主回 `host:stopped`。

主进程 → 宿主的消息覆盖：设置更新、权限应答、电源状态、电池状态、日志级别、忙碌查询、文件授权、Artifacts 内容请求与运行时调用、浏览器标签与来源询问、插件端口等。宿主 → 主进程的消息则统一在 `receive` 的 `switch` 中处理，主要类别如下：

| 类别 | 代表消息 | 主进程动作 |
| :--- | :--- | :--- |
| 浏览器 | `host:browser-call`、`host:browser-waiting`、`host:browser-handed-back` | 转给浏览器视图或外部浏览器 |
| 插件 | `host:plugin-host`、`host:plugin-themes`、`host:plugin-state` | 插件宿主、主题重读、状态同步 |
| 文件 | `host:trash-call`、`host:reveal-path`、`host:file-access-*` | 回收站、系统文件管理器、全盘访问权限 |
| 密钥 | `host:mcp-install`、`host:mcp-backup-key`、`host:plugin-secret`、`host:bot-*`、`host:provider-key` | 写入系统密钥存储 |
| 渲染 | `host:decision-render` | 在主进程渲染决策卡或 Artifacts 帧的 PNG |
| 网络 | `host:resolve-proxy`、`host:open-browser` | 解析系统代理、在系统浏览器打开经校验的 http/https 链接 |
| 设置 | `host:settings-call`、`host:market-oauth`、`host:first-start` | 经 `settings.ts` 校验后修改设置 |
| A 股 | `host:ashare-call` | `runAshareToolCall` 执行并回 `ashare-result` |
| Artifacts | `host:artifact-content`、`host:artifact-list`、`host:artifact-export`、`host:artifact-import` | 内容查询、列表、导出、导入 |
| 界面反馈 | `host:attention`、`host:sound`、`host:badge`、`host:waiting`、`host:live-activity`、`host:seen`、`host:busy-changed` | 通知、角标、灵动岛、忙碌统计 |
| 生命周期 | `host:sessions-ended`、`host:artifacts-changed`、`host:agent-processes` | 清理会话、刷新 Artifacts、进程树管理 |

**Artifacts 导入导出**由主进程与宿主协作完成：主进程发送 `host:artifact-import-request`（含路径与项目）或 `host:artifact-export-request`（含导出格式），宿主完成转换后回 `host:artifact-import` / `host:artifact-export`。为防宿主卡死，列表与导出都有超时保护，超时后主进程记录警告并返回失败，而不是无限等待。

```mermaid
sequenceDiagram
    participant Page as "页面"
    participant Main as "AgentHost"
    participant Host as "Agent 宿主"

    Main->>Host: "host:init"
    Main->>Host: "host:market-keys / color-mode / battery"
    Main->>Host: "host:browser-tabs-sync"
    Main->>Host: "host:connect 并附带端口"
    Host-->>Main: "host:ready"
    Page->>Main: "请求 Artifacts 列表"
    Main->>Host: "host:artifact-list-request"
    Host-->>Main: "host:artifact-list"
    Main-->>Page: "列表结果"
    Host->>Main: "host:ashare-call"
    Main->>Main: "runAshareToolCall 读写本地文件"
    Main-->>Host: "ashare-result"
    Host->>Main: "host:artifact-export-request"
    Host-->>Main: "host:artifact-export"
```

**图表来源**
- [agent-host.ts:124-220](file://src/main/agent-host.ts#L124-L220)
- [agent-host.ts:419-600](file://src/main/agent-host.ts#L419-L600)
- [agent-host.ts:600-850](file://src/main/agent-host.ts#L600-L850)
- [agent-host.ts:850-1180](file://src/main/agent-host.ts#L850-L1180)
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)

**本节来源**
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)
- [utility-host.ts:220-370](file://src/main/utility-host.ts#L220-L370)
- [restart-policy.ts](file://src/main/restart-policy.ts)
- [agent-host.ts:124-220](file://src/main/agent-host.ts#L124-L220)
- [agent-host.ts:419-600](file://src/main/agent-host.ts#L419-L600)
- [agent-host.ts:600-850](file://src/main/agent-host.ts#L600-L850)
- [agent-host.ts:850-1180](file://src/main/agent-host.ts#L850-L1180)

### A 股文件仓库

A 股能力在主进程中分成两个文件，边界清晰：

- `ashare-stocks.ts`：**文件系统仓库**。它只关心“怎样安全地读写股票档案、交易预案、研究论点、研究摘要与会话记录”，不关心这些数据是界面调用还是 Agent 工具调用；
- `ashare-actions.ts`：**工具调用适配层**。它校验 `AshareToolCall`，按调用意图筛选与分页，把仓库数据整理成工具可读的摘要，然后返回 `AshareToolAnswer`。

#### 文件仓库（ashare-stocks.ts）

仓库的几条硬约束：

| 约束 | 实现方式 |
| :--- | :--- |
| 路径必须绝对且安全 | `stockPathArg` / `stockPathsArg` 校验绝对路径、长度、NUL，批量上限 500 |
| 写入必须原子 | `writeAtomically` 先写临时文件再 `rename`，失败清理临时文件 |
| 同一路径的写操作串行 | `serialize` 以路径为键维护 Promise 队列（Windows 下大小写归一） |
| 只接受普通文件与目录 | `assertFile` / `directory` 用 `lstat` 与 `realpath` 防止符号链接逃逸 |
| 读写函数不依赖 Electron | 全部为纯 Node 文件操作，便于测试与宿主复用 |

仓库的配置是用户数据目录下的 `ashare-stocks-config.json`，保存股票根目录与置顶板块等信息。主要能力分为：

- **根目录与板块**：`getStocksRoot`、`setStocksRoot`、`ensureStocksRootDir`、`getPinnedSectors`、`updatePinnedSectors`、`setSectorPinned`、`getCustomSectors`、`addCustomSector`、`removeCustomSector`；
- **股票档案**：`scanStocksRoot`、`findStockArchive`、`readStockMeta`、`readStockMetaBatch`、`createStockProject`、`deleteStockProject`、`upsertStockArchive`、`updateStockMeta`、`parseUpdateStockProjectPatch`；
- **大盘复盘工作区**：`ensureMarketWorkspace`；
- **交易预案**：`readStockPlan`、`readStockPlanBatch`、`writeStockPlan`、`deleteStockPlan`、`saveStockPlanWithUndo`、`clearStockPlanWithUndo`、`undoStockPlan`；
- **研究论点**：`readStockThesis`、`readStockThesisBatch`、`writeStockThesis`、`deleteStockThesis`、`saveStockThesisWithUndo`、`clearStockThesisWithUndo`、`undoStockThesis`；
- **身位与会话**：`updateStockRole`、`undoStockRole`、`syncStockChat`、`parseSyncStockChatInput`；
- **代码查询**：`lookupStockByCode`、`parseTencentQuoteName`。

撤销能力通过“写入前快照 + 撤销标识”实现，界面可以在删除后恢复交易预案、研究论点或身位。

#### 工具调用适配（ashare-actions.ts）

`runAshareToolCall` 接收用户数据目录、文档目录、调用对象与广播函数，流程为：

1. `validateAshareToolCall` 校验调用结构；
2. 板块类调用（如 `set_hot_sectors`）直接更新置顶板块并广播变更事件；
3. 其余调用先解析股票根目录；
4. 读取类调用（如 `read_stock_archives`）按代码、板块、概念、状态筛选股票档案，支持 `offset` / `limit` 分页与 `compact` / `full` 视图；
5. 批量读取交易预案与研究论点时按 500 个路径分批，避免一次打开过多文件；
6. 输出中包含股票档案摘要、交易预案状态、研究摘要、置顶板块与自定义板块，并在需要时附带大盘复盘工作区信息；
7. 任何异常都转换为 `{ ok: false }` 形式的工具答案，而不是抛出到宿主。

工具调用层不直接拼接文件内容，也不绕过仓库的路径校验；它只组合仓库函数。这是“职责边界”的核心：**仓库保证文件正确，动作层保证语义正确**。

> A 股研究输出（股票档案、交易预案、研究论点、研究摘要、大盘复盘）均由本地文件生成，不构成投资建议。

```mermaid
flowchart TD
    Call(["host:ashare-call"]) --> Validate["validateAshareToolCall"]
    Validate --> IsSector{"板块类调用"}
    IsSector -->|是| Pin["更新置顶板块并广播"]
    IsSector -->|否| Root["getStocksRoot"]
    Root --> IsRead{"读取类调用"}
    IsRead -->|是| Filter["按代码/板块/概念/状态筛选"]
    Filter --> Page["offset / limit 分页"]
    Page --> Summary["拼装档案、预案、论点、研究摘要"]
    IsRead -->|否| Mutate["调用仓库写函数并生成撤销标识"]
    Summary --> Answer["返回 AshareToolAnswer"]
    Mutate --> Answer
    Pin --> Answer
```

**图表来源**
- [ashare-actions.ts:1-140](file://src/main/ashare-actions.ts#L1-L140)
- [ashare-actions.ts:140-209](file://src/main/ashare-actions.ts#L140-L209)
- [ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [ashare-stocks.ts:205-330](file://src/main/ashare-stocks.ts#L205-L330)
- [ashare-stocks.ts:394-520](file://src/main/ashare-stocks.ts#L394-L520)

**本节来源**
- [ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [ashare-stocks.ts:205-330](file://src/main/ashare-stocks.ts#L205-L330)
- [ashare-stocks.ts:394-520](file://src/main/ashare-stocks.ts#L394-L520)
- [ashare-actions.ts:1-140](file://src/main/ashare-actions.ts#L1-L140)
- [ashare-actions.ts:140-209](file://src/main/ashare-actions.ts#L140-L209)
- [ipc.ts:44-80](file://src/main/ipc.ts#L44-L80)
- [agent-host.ts:1070-1080](file://src/main/agent-host.ts#L1070-L1080)

## 初始化顺序与依赖关系

主进程的初始化顺序由“数据先于窗口、界面先于宿主、宿主先于系统桥”三条原则决定。下面的顺序图只表达依赖先后，不代表全部同步点：

```mermaid
flowchart TD
    A["解析数据目录并设置 userData"] --> B["请求单实例锁"]
    B --> C["打开应用日志"]
    C --> D["注册 artifact / media / genui 协议方案"]
    D --> E["并行读取设置、窗口状态、应用状态、主题"]
    E --> F["app.whenReady"]
    F --> G["watchProcesses 与 markRunning"]
    G --> H["语言、图标、主题、缩放、总在最前"]
    H --> I["会话分区与代理同步"]
    I --> J["KettuTray 与 TrayPanel"]
    J --> K["浏览器视图与外部浏览器"]
    K --> L["PluginHost"]
    L --> M["AgentHost"]
    M --> N["Artifacts"]
    N --> O["页面恢复配置"]
    O --> P["registerIpcHandlers"]
    P --> Q["registerTrayIpc 并开放面板"]
    Q --> R["powerMonitor 与退出清理"]
```

**图表来源**
- [index.ts:100-156](file://src/main/index.ts#L100-L156)
- [index.ts:157-459](file://src/main/index.ts#L157-L459)
- [index.ts:460-628](file://src/main/index.ts#L460-L628)
- [index.ts:628-812](file://src/main/index.ts#L628-L812)
- [index.ts:812-974](file://src/main/index.ts#L812-L974)
- [index.ts:974-1168](file://src/main/index.ts#L974-L1168)

主要依赖关系：

- `index.ts` 依赖几乎所有模块，但尽量只通过构造函数注入依赖，避免模块反向导入入口；
- `ipc.ts` 不导入 `index.ts`，只接收 `IpcDeps`；
- `window.ts` 不导入 `ipc.ts`，只提供窗口分类函数供 IPC 判定使用；
- `agent-host.ts` 依赖 `utility-host.ts`、`settings.ts` 的 `HostSettings` 视图、`ashare-actions.ts` 与 `file-access` 等能力；
- `ashare-stocks.ts` 不依赖 Electron，只依赖 `@shared/ashare-stocks` 的解析与常量；
- `ashare-actions.ts` 依赖 `ashare-stocks.ts` 与 `@shared/ashare-stocks` 的校验/格式化函数；
- `app-log.ts` 与 `diagnostics.ts` 彼此不依赖，前者提供事实来源，后者只做汇总。

## 主进程唯一持有的能力

以下能力不出现在渲染进程、预加载或宿主进程中，只由主进程实现：

| 能力 | 主进程实现位置 | 说明 |
| :--- | :--- | :--- |
| 原生窗口与窗口集合 | `window.ts` | 面板、隐藏浏览器宿主、DevTools 窗口的分类与生命周期 |
| 托盘与托盘面板 | `tray.ts`、`tray-panel.ts` | `Tray`、菜单栏面板窗口、图标配色判断 |
| 应用菜单与快捷键退出 | `menu.ts`、`quit.ts` | 菜单安装、总在最前同步、退出收口 |
| 自定义协议 | `index.ts`、`artifacts/protocol.ts`、`media.ts`、`genui/frames.ts` | `artifact`、`media`、`genui` 三种特权方案及处理器 |
| 单实例锁 | `index.ts` | 以数据目录为键，保证同一数据目录只有一个实例 |
| 会话分区与代理 | `index.ts`、`proxy.ts` | 主题、头像、系统代理、内置浏览器各自独立会话 |
| 工作区文件写入 | `ashare-stocks.ts`、`json-file.ts`、`settings.ts` | 原子写入、路径校验、串行队列、设置落盘 |
| 电源与关机 | `index.ts`、`power-save.ts`、`windows-session-end.ts` | 休眠/恢复、空闲阻止、Windows 会话结束 |
| 崩溃与日志 | `app-log.ts` | 日志目录、转储清理、意外退出标记 |
| 宿主进程派生与重启 | `utility-host.ts` | 只有主进程能 fork / kill / restart utility process |
| 系统密钥写入 | `agent-host.ts` 的密钥回调 | 由主进程调用系统密钥存储，宿主只拿结果 |

**本节来源**
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)
- [menu.ts](file://src/main/menu.ts)
- [quit.ts](file://src/main/quit.ts)
- [artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)
- [media.ts](file://src/main/media.ts)
- [genui/frames.ts](file://src/main/genui/frames.ts)
- [proxy.ts](file://src/main/proxy.ts)
- [ashare-stocks.ts:1-160](file://src/main/ashare-stocks.ts#L1-L160)
- [json-file.ts](file://src/main/json-file.ts)
- [power-save.ts](file://src/main/power-save.ts)
- [windows-session-end.ts](file://src/main/windows-session-end.ts)
- [app-log.ts:1-200](file://src/main/app-log.ts#L1-L200)
- [utility-host.ts:1-220](file://src/main/utility-host.ts#L1-L220)

## 依赖分析

```mermaid
graph LR
    IDX["index.ts"] --> WIN["window.ts"]
    IDX --> TRAY["tray.ts"]
    IDX --> IPC["ipc.ts"]
    IDX --> SET["settings.ts"]
    IDX --> AH["agent-host.ts"]
    IDX --> LOG["app-log.ts"]
    IDX --> THEMES["themes.ts"]
    IDX --> PROXY["proxy.ts"]
    IPC --> AS["ashare-stocks.ts"]
    IPC --> AA["ashare-actions.ts"]
    IPC --> WIN
    IPC --> SET
    AH --> UH["utility-host.ts"]
    AH --> AS
    AH --> AA
    TRAY --> PANEL["tray-panel.ts"]
    TRAY --> TLOGIC["tray-logic.ts"]
    TRAY --> TIMG["tray-image.ts"]
    PANEL --> WIN
    SET --> SCHEMA["settings-schema.ts"]
    SET --> JSON["json-file.ts"]
    UH --> POLICY["restart-policy.ts"]
    AH --> GATE["app-icon.ts / permissions.ts / i18n.ts"]
```

**图表来源**
- [index.ts:1-156](file://src/main/index.ts#L1-L156)
- [ipc.ts:1-140](file://src/main/ipc.ts#L1-L140)
- [agent-host.ts:1-120](file://src/main/agent-host.ts#L1-L120)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-panel.ts:1-150](file://src/main/tray-panel.ts#L1-L150)
- [settings.ts:1-40](file://src/main/settings.ts#L1-L40)
- [utility-host.ts:1-40](file://src/main/utility-host.ts#L1-L40)

依赖分析要点：

- **没有循环依赖**：`ipc.ts` 与 `window.ts` 之间是“单向函数引用”，不是模块互相导入；`index.ts` 是唯一装配者。
- **共享契约是稳定的中间层**：所有跨进程类型来自 `@shared/*`，主进程内部模块之间尽量传递窄接口（如 `Pick<IslandBridge, 'state' | 'retry'>`）。
- **宿主协议是显式枚举**：`MainToHost` / `HostToMain` 的联合类型让新增消息必须同时更新两端，减少“消息发了但没人处理”的隐性错误。
- **设置视图隔离**：宿主拿到的是 `HostSettings`，不是完整 `SettingsFile`，避免把密钥、账号等字段暴露给宿主。

## 性能与资源占用考量

| 设计 | 目的 | 代价与取舍 |
| :--- | :--- | :--- |
| 启动时并行读取设置、窗口、主题 | 首帧即带正确主题与尺寸，减少白屏 | 启动阶段有短暂的并行 I/O 峰值 |
| 托盘面板隐藏后保留 60 秒 | 快速再次打开无需重建渲染器 | 最多多占用一个渲染进程一分钟 |
| 面板广播与读取限流 | 关闭状态下不消耗资源 | 打开瞬间可能延后一拍 |
| 隐藏浏览器宿主窗口 | 主窗口后台时内置浏览器不中断 | 多一个不可见窗口对象 |
| 后台节流 2 秒 | 窗口被遮挡时降低流式补丁合并频率 | 后台刷新不够“实时” |
| 宿主事件历史上限 100 | 诊断包体积可控 | 更早事件被丢弃 |
| 崩溃转储最多 10 个、14 天 | 控制磁盘占用 | 老转储无法追溯 |
| 路径级写队列 | 并发写不产生半文件 | 同一路径写入串行，吞吐受限 |
| 批量读取每批 500 | 避免一次打开过多文件 | 大批量读取需要多轮 |
| 设置变更分区计算 | 只通知真正变化的模块 | 需要维护分区映射 |

**本节来源**
- [index.ts:100-156](file://src/main/index.ts#L100-L156)
- [tray-panel.ts:1-60](file://src/main/tray-panel.ts#L1-L60)
- [window.ts:1-180](file://src/main/window.ts#L1-L180)
- [utility-host.ts:1-80](file://src/main/utility-host.ts#L1-L80)
- [app-log.ts:1-80](file://src/main/app-log.ts#L1-L80)
- [ashare-stocks.ts:120-160](file://src/main/ashare-stocks.ts#L120-L160)
- [ashare-actions.ts:1-120](file://src/main/ashare-actions.ts#L1-L120)
- [settings.ts:200-270](file://src/main/settings.ts#L200-L270)

## 常见问题排查

### 启动白屏

1. **先看日志**：主进程日志会记录启动阶段、页面加载与 `render-process-gone`。日志位置见下一节。
2. **确认窗口背景色与渲染端令牌一致**：`window.ts` 的背景色必须与渲染端 `tokens.css` 的 `--bg-sidebar` 对齐（浅色 `#f8f8f8`、深色 `#0e0e10`）。修改主题令牌后若不同步，启动瞬间会看到白块或黑块。
3. **确认页面 URL 被识别**：`ipc.ts` 的信任判定依赖 `renderer.ts` 的 `isRendererUrl`。若自定义协议或开发服务器地址变化，页面会被判为不可信，表现为“界面在但所有操作失败”，而不是纯白屏。
4. **确认页面恢复是否接管**：`page-recovery.ts` 会在页面崩溃后重载；如果恢复反复失败，日志中会出现连续的页面进程退出记录。
5. **检查主题读取**：主题目录或来源文件损坏不会阻止启动，但会回退到内置主题；若窗口出现但内容缺失，优先核对主题与设置加载日志。

### 宿主未就绪

1. **看状态**：宿主状态可能是 `starting`（等待 ready，最多 20 秒）、`waiting`（崩溃后退避）、`failed`（崩溃过频，需用户重启）。
2. **看历史**：诊断信息中的 `agentHost.history` 会给出最近 100 条事件，可区分“启动超时”“崩溃”“用户重启”。
3. **手动恢复**：托盘面板可以通过 `agent-host:restart` 通道请求重启；主窗口内也有对应入口。重启只在 `failed` 状态生效。
4. **检查初始化消息**：若宿主反复重启但每次都能 ready，问题通常在某条 `host:*` 消息的处理上，而不是进程本身。
5. **检查端口交接**：页面未收到端口时不会进入 ready 交互；`UtilityHost` 会在进程 ready 后统一交接待连接队列。

### 托盘图标缺失

1. **检查设置**：托盘可见性由 `general.trayIcon` 控制，关闭后不会创建可见图标。
2. **检查图标位图**：图标由 `tray-image.ts` 生成、`tray-logic.ts` 判断配色；若桌面主题读取失败（Linux 门户不可用、Windows 注册表不可读），会回退到默认配色，极端情况下出现与背景同色的“看不见”图标。
3. **检查平台差异**：托盘面板只在 macOS 创建；其他平台的托盘交互是菜单，不要用面板行为判断图标是否正常。
4. **检查图标资源**：若构建产物缺少托盘图标资源，`Tray` 会创建成功但显示空白；此时日志通常没有错误，需要在打包产物中核对资源目录。

### 诊断日志位置

| 场景 | 位置 |
| :--- | :--- |
| 默认运行 | Electron 日志目录（`app.getPath('logs')`） |
| 开发运行或带 `--user-data-dir` | 该用户数据目录下的 `logs` |
| 崩溃转储 | `app.getPath('crashDumps')`，最多保留 10 个、14 天 |
| 意外退出标记 | 用户数据目录下的 `running` 文件（内容为进程号与版本） |
| 详细记录 | 日志目录中以详细记录前缀命名的文件，关闭详细记录后可清理 |

如果怀疑“上次异常退出”提示误报，检查 `running` 标记是否残留，以及 Windows 会话结束监听是否正确工作。

**本节来源**
- [window.ts:30-60](file://src/main/window.ts#L30-L60)
- [ipc.ts:120-200](file://src/main/ipc.ts#L120-L200)
- [page-recovery.ts](file://src/main/page-recovery.ts)
- [renderer.ts](file://src/main/renderer.ts)
- [tray.ts:1-150](file://src/main/tray.ts#L1-L150)
- [tray-logic.ts](file://src/main/tray-logic.ts)
- [tray-image.ts](file://src/main/tray-image.ts)
- [app-log.ts:100-200](file://src/main/app-log.ts#L100-L200)
- [app-log.ts:200-298](file://src/main/app-log.ts#L200-L298)
- [utility-host.ts:1-80](file://src/main/utility-host.ts#L1-L80)
- [diagnostics.ts:1-27](file://src/main/diagnostics.ts#L1-L27)

## 结论

`src/main` 的架构可以概括为三层：

- **编排层**：`index.ts` 决定“什么时候创建什么”，并保证数据先于窗口、界面先于宿主、宿主先于系统桥；
- **能力层**：窗口、托盘、菜单、协议、设置、日志、宿主监管各自独立，通过窄接口组合；
- **边界层**：`ipc.ts` 用统一的信任判定、参数校验与面板白名单，把所有原生能力收束为可审计的通道。

对使用者而言，这意味着：

- 原生能力只有一处实现，行为可预测；
- 出问题时几乎都能在日志与诊断信息中找到证据；
- 宿主进程的崩溃不会拖垮界面，重启策略与状态历史让恢复可解释；
- A 股数据完全落在本地文件，仓库层保证文件正确，动作层保证语义正确，研究输出不构成投资建议。

## 附录：关键常量与通道速查

### 关键常量

| 常量 | 值 | 所在文件 |
| :--- | :--- | :--- |
| 窗口背景色（浅/深） | `#f8f8f8` / `#0e0e10` | `window.ts` |
| Windows 主题兜底超时 | 800 毫秒 | `window.ts` |
| 托盘面板宽度 | 340 | `tray-panel.ts` |
| 面板与屏幕边缘间距 | 6 / 8 | `tray-panel.ts` |
| 面板失焦后重开保护 | 300 毫秒 | `tray-panel.ts` |
| 面板等待页面高度 | 3000 毫秒 | `tray-panel.ts` |
| 面板隐藏后保留 | 60000 毫秒 | `tray-panel.ts` |
| 宿主启动超时 | 20000 毫秒 | `utility-host.ts` |
| 宿主停止超时 | 6000 毫秒 | `utility-host.ts` |
| 强杀宽限 | 2000 毫秒 | `utility-host.ts` |
| 宿主事件历史上限 | 100 条 | `utility-host.ts` |
| 会话 ID 最大长度 | 256 | `ipc.ts` |
| URL 最大长度 | 8192 | `ipc.ts` |
| 坐标与尺寸上限 | 100000 | `ipc.ts` |
| 股票项目路径批量上限 | 500 | `ashare-stocks.ts` |
| 崩溃转储保留 | 10 个 / 14 天 | `app-log.ts` |
| 后台节流节拍 | 2000 毫秒 | `index.ts` |

**本节来源**
- [window.ts:30-60](file://src/main/window.ts#L30-L60)
- [tray-panel.ts:1-60](file://src/main/tray-panel.ts#L1-L60)
- [utility-host.ts:1-80](file://src/main/utility-host.ts#L1-L80)
- [ipc.ts:200-250](file://src/main/ipc.ts#L200-L250)
- [ashare-stocks.ts:87-110](file://src/main/ashare-stocks.ts#L87-L110)
- [app-log.ts:1-40](file://src/main/app-log.ts#L1-L40)
- [index.ts:100-120](file://src/main/index.ts#L100-L120)

### 托盘面板可用通道

`settings:get`、`themes:get`、`island:status`、`agent-host:connect`、`agent-host:restart`、`tray:open`、`tray:quit`、`tray:hide`、`tray:resize`、`tray:switch`、`tray:save-widgets`、`tray:limits-due`。

**本节来源**
- [ipc.ts:120-160](file://src/main/ipc.ts#L120-L160)