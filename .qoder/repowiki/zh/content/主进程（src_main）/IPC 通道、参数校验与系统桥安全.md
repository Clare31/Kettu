# IPC 通道、参数校验与系统桥安全

<cite>
**本文引用的文件**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)
- [src/main/events.ts](file://src/main/events.ts)
- [src/main/permissions.ts](file://src/main/permissions.ts)
- [src/main/subframes.ts](file://src/main/subframes.ts)
- [src/main/request-filter.ts](file://src/main/request-filter.ts)
- [src/main/attachments.ts](file://src/main/attachments.ts)
- [src/main/grant-requests.ts](file://src/main/grant-requests.ts)
- [src/main/file-access.ts](file://src/main/file-access.ts)
- [src/main/media.ts](file://src/main/media.ts)
- [src/main/media-actions.ts](file://src/main/media-actions.ts)
- [src/main/settings-call.ts](file://src/main/settings-call.ts)
- [src/main/action-records.ts](file://src/main/action-records.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/preload/ipc.ts](file://src/preload/ipc.ts)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/preload/attachments.ts](file://src/preload/attachments.ts)
- [src/main/tray-panel.ts](file://src/main/tray-panel.ts)
- [src/main/window.ts](file://src/main/window.ts)
- [src/main/renderer.ts](file://src/main/renderer.ts)
- [src/main/menu.ts](file://src/main/menu.ts)
- [src/shared/browser.ts](file://src/shared/browser.ts)
- [src/shared/agents.ts](file://src/shared/agents.ts)
- [src/shared/thread.ts](file://src/shared/thread.ts)
- [src/shared/settings.ts](file://src/shared/settings.ts)
- [src/shared/control.ts](file://src/shared/control.ts)
- [src/shared/notification-sounds.ts](file://src/shared/notification-sounds.ts)
- [src/shared/tray.ts](file://src/shared/tray.ts)
- [src/shared/attachments.ts](file://src/shared/attachments.ts)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [src/renderer/src/features/ashare](file://src/renderer/src/features/ashare)
- [src/renderer/src/features/sidebar/stock-sidebar.ts](file://src/renderer/src/features/sidebar/stock-sidebar.ts)
</cite>

## 目录

1. [引言：为什么 IPC 是唯一的系统桥](#引言为什么-ipc-是唯一的系统桥)
2. [通道契约：shared/ipc.ts 的四类声明](#通道契约sharedipcts-的四类声明)
3. [通道声明、主进程处理器与结果类型对照表](#通道声明主进程处理器与结果类型对照表)
4. [注册流程：registerIpcHandlers、registerTrayIpc 与 registerSignInIpc](#注册流程registeripchandlersregistertrayipc-与-registersigniniipc)
5. [参数校验模式详解](#参数校验模式详解)
6. [受信 sender 判定、子帧防护与会话权限](#受信-sender-判定子帧防护与会话权限)
7. [事件推送：events.ts 是主进程向页面推送的唯一出口](#事件推送eventsts-是主进程向页面推送的唯一出口)
8. [附件授权与文件访问](#附件授权与文件访问)
9. [Host 设置请求、操作记录与原生插件通道](#host-设置请求操作记录与原生插件通道)
10. [A 股系列处理器及其位置](#a-股系列处理器及其位置)
11. [架构与依赖关系总览](#架构与依赖关系总览)
12. [排障指南](#排障指南)
13. [安全清单与结论](#安全清单与结论)

## 引言：为什么 IPC 是唯一的系统桥

Kettu 的渲染层页面运行在隔离环境中，页面本身既拿不到 Node.js 的模块，也拿不到 Electron 的 `ipcRenderer` 原始对象。页面唯一能触达主进程能力的入口，是预加载脚本暴露的 `window.kettu` 对象；它的形状由共享契约 `KettuApi` 精确描述。所有真正的跨进程调用最终都汇聚到 `src/main/ipc.ts`：这个文件注册了主窗口、托盘面板与登录态三组通道，并把每一个调用都先经过「受信发送方判定 → 通道白名单 → 参数个数校验 → 参数类型校验」四道闸门。

这种设计带来两个直接后果：

- **能力是枚举出来的，而不是推断出来的。** 页面无法通过拼接字符串调用任意通道；`IpcInvokeContract` 中的键构成唯一允许集合，新增能力必须同时修改共享契约、主进程处理器和预加载白名单。
- **失败是显式的。** 主进程不会静默忽略非法参数，而是抛出带有明确文本的错误；预加载再剥掉 Electron 包装的 `Error invoking remote method '...'` 前缀，让渲染层看到干净的原始错误信息。

> 说明：本仓库中股票档案、交易预案、研究论点、研究摘要均为本地 JSON / Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务。任何研究输出均不构成投资建议。

**本节来源**
- [src/shared/ipc.ts:693-1182](file://src/shared/ipc.ts#L693-L1182)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)

## 通道契约：shared/ipc.ts 的四类声明

共享契约文件用四个接口把「页面能做什么」写死成类型：

| 契约接口 | 方向 | 语义 | 关键类型 |
|---|---|---|---|
| `IpcInvokeContract` | 渲染层 → 主进程，等待返回值 | 每个 `ipcRenderer.invoke` 通道的参数元组与结果类型 | `IpcInvokeChannel`、`IpcInvokeArgs<C>`、`IpcInvokeResult<C>` |
| `IpcEventContract` | 主进程 → 渲染层，单向通知 | 页面 `subscribe` 的事件负载 | `IpcEventChannel` |
| `IpcSendContract` | 渲染层 → 主进程，不等待应答 | 投递即忘的消息 | 通道到参数元组的映射 |
| `PreloadEventContract` | 主进程 → 预加载，不转发给页面 | 只给预加载的事件（含 MessagePort 与重置） | `agent-host:port`、`agent-host:reset` |

`IpcInvokeChannel`、`IpcInvokeArgs`、`IpcInvokeResult` 三个派生类型是整条链路的「单一事实来源」：主进程的 `handle()` 包装器、预加载的 `invoke()`、渲染层的 `window.kettu` 都由它们推导，所以任何通道改名或参数错位都会在编译期暴露。

契约中还定义了几个横跨多章的结构：

- **`AppInfo`**：应用名、版本、系统与架构描述、用户数据目录、日志目录（可能缺省）、是否打包。它同时被 `app:get-info` 与设备侧的 `host.info` 复用。
- **`PageRect`**：页面坐标系（CSS 像素）下的矩形，字段为 `x`、`y`、`width`、`height`，语义与 `getBoundingClientRect` 一致，用于 `app:capture-rect` 截取窗口局部。
- **`UnsavedFile`**：`projectPath` 与 `path` 两个字段，表示仍有未保存编辑的文件；渲染层通过 `app:set-unsaved` 持续上报，主进程据此在退出、重启或关闭窗口时决定是否询问。

**本节来源**
- [src/shared/ipc.ts:84-116](file://src/shared/ipc.ts#L84-L116)
- [src/shared/ipc.ts:260-266](file://src/shared/ipc.ts#L260-L266)
- [src/shared/ipc.ts:268-596](file://src/shared/ipc.ts#L268-L596)
- [src/shared/ipc.ts:598-690](file://src/shared/ipc.ts#L598-L690)

## 通道声明、主进程处理器与结果类型对照表

下表按能力域把 `IpcInvokeContract` 的通道、`src/main/ipc.ts` 中的处理器归属（直接内联还是委托给子系统）与契约声明的结果类型放在一起。表中「委托对象」即 `IpcDeps` 注入的依赖，例如 `SettingsStore`、`BrowserViews`、`Artifacts`、`NativePluginIpcHost`。

### 应用、生命周期与诊断

| 通道 | 主进程处理器 | 结果类型 |
|---|---|---|
| `app:get-info` | `appInfo()` | `AppInfo` |
| `app:default-browser` | `defaultBrowser(app)` | `DefaultBrowser` |
| `app:capture-rect` | 内联：按缩放因子裁剪后 `capturePage` | `Uint8Array \| null` |
| `app:respond-quit` | `quit.respond(id, answer)` | `void` |
| `login-item:status` | `loginItemStatus()` | `LoginItemStatus` |
| `debug:get` / `debug:restart` | `debugStatus()` / `quit.restart(...)` | `DebugStatus` / `void` |
| `diagnostics:clear-verbose` | `clearVerboseRecords()` | `void` |
| `shell:show-data-folder` / `shell:show-item` / `shell:open-file` | `shell.openPath` / `shell.showItemInFolder` / `openLocalFile` | `void` |

### 设置、代理、主题与头像

| 通道 | 主进程处理器 | 结果类型 |
|---|---|---|
| `settings:get` / `settings:update` | `SettingsStore`，更新前校验 scratch 根目录 | `SettingsFile` |
| `settings:add-agent` | `agentFolders.add(...)` | `AgentId` |
| `settings:rename-agent` / `settings:remove-agent` | `AgentFolders` | `void` |
| `settings:set-agent-color` | `settings.colorAgent(...)` | `void` |
| `settings:set-agent-shared-config` | `agentFolders.setSharedConfig(...)` | `void` |
| `themes:get/install/replace/remove/export/reveal/catalog/install-catalog` | `ThemeStore` 与 `theme-dialogs` | `ThemesState`、`ThemeInstallResult`、`CatalogState`、`void`、`string \| null` |
| `avatars:load` | `Avatars.load(url)` | `string \| null` |

### 对话框、导出与附件

| 通道 | 主进程处理器 | 结果类型 |
|---|---|---|
| `dialog:open-project` | 原生目录对话框 | `string \| null` |
| `dialog:choose-scratch-root` / `dialog:choose-repository` | 原生目录对话框 | `string \| null` |
| `dialog:choose-agent-binary` | 校验 harness 后选择可执行程序并写回设置 | `string \| null` |
| `dialog:choose-agent-folder` | 选择或创建配置目录，`agentFolders.remember` | `string \| null` |
| `dialog:choose-mcpb-file` | 过滤 `.mcpb` 的文件对话框 | `string \| null` |
| `dialog:export-conversation` / `dialog:export-usage` / `dialog:export-bot` | 导出辅助模块 | `string \| false` |
| `dialog:add-attachments` | `grantPaths(...)` | `GrantedAttachment[]` |
| `attachments:grant` | `grantPaths(...)` | `(GrantedAttachment \| null)[]` |
| `attachments:clipboard-files` | `grantClipboardFiles(...)` | `GrantedAttachment[] \| null` |

### 媒体、通知、灵动岛、原生插件与制品

| 通道 | 主进程处理器 | 结果类型 |
|---|---|---|
| `media:copy-image` / `media:save-as` / `media:reveal` / `media:open-external` | `media-actions` + `MediaGrants` | `void` / `boolean` |
| `notifications:test` / `notifications:preview-sound` | `notifyTest` / `previewNotificationSound` | `boolean` |
| `island:status` / `island:retry` | `IslandBridge` | `IslandState` / `void` |
| `native-plugins:*`（8 个） | `registerNativePluginIpc(handle, host)` | `NativePluginRecord` / `NativePluginRecord[]` |
| `artifact:open` / `artifact:close` | `Artifacts.open/close(event.sender, ...)` | `ArtifactOpenResult` / `void` |
| `genui:open-frame` / `genui:close-frame` | `GenUiFrames` | `string` / `void` |
| `artifact:thumbnail` / `artifact:part-thumbnail` | `Artifacts` | `string \| null` |
| `artifact:export` / `artifact:export-as` | `Artifacts` | `string \| false` |
| `artifact:page-image` / `artifact:png` | `Artifacts.png` / `savePng` | `string \| null` / `boolean` |
| `artifact:import` | `Artifacts.import` | `ArtifactImportResult` |
| `marketplace:set-keys` / `marketplace:set-agent-env` | `MarketKeys` | `MarketKeyState` / `void` |

### 浏览器（内置与外接 Chrome）

| 通道组 | 代表通道 | 结果类型 |
|---|---|---|
| 显示与生命周期 | `browser:show`、`browser:hide`、`browser:close` | `void` |
| 标签页 | `browser:new-tab`、`browser:select-tab`、`browser:close-tab`、`browser:revoke-tab` | `string \| null` / `void` |
| 布局与导航 | `browser:bounds`、`browser:navigate`、`browser:open-link`、`browser:back/forward/reload/stop`、`browser:open-external` | `void` |
| 页面尺寸 | `browser:page-size` | `void` |
| 标注与查找 | `browser:set-annotate`、`browser:find`、`browser:stop-find`、`browser:focus-page` | `boolean` / `number` / `void` |
| 开发者工具 | `browser:set-devtools`、`browser:devtools-bounds` | `BrowserDevToolsMode` / `void` |
| 控制台错误 | `browser:console-errors`、`browser:clear-console-errors` | `BrowserConsoleError[]` / `void` |
| 冻结与截图 | `browser:freeze`、`browser:thaw`、`browser:capture` | `string \| null` / `void` / `Uint8Array \| null` |
| 接管与问答 | `browser:take-over`、`browser:hand-back`、`browser:release-takeover`、`browser:answer-ask`、`browser:answer-origin` | `void` |
| 站点策略 | `browser:allowed-sites`、`browser:remove-allowed-site`、`browser:clear-data` | `AllowedSites[]` / `void` |
| 站点图标 | `browser:site-icons`、`browser:load-site-icon`、`browser:site-opened` | `SiteIconMap` / `void` |
| 外接浏览器 | `browser:external-status`、`browser:external-session-state`、`browser:set-session-engine`、`browser:external-share-tab`、`browser:external-ping-instance` 等 | `ExternalBrowserStatus`、`ExternalBrowserSessionState`、`ExternalChromeTabChoice[]`、`ExternalExtensionPingResult` |

### 登录态、文件访问、托盘与 A 股

| 通道组 | 代表通道 | 结果类型 |
|---|---|---|
| 登录态 | `sign-ins:sources`、`sign-ins:sites`、`sign-ins:bring`、`sign-ins:cancel`、`sign-ins:brought`、`sign-ins:remove`、`sign-ins:offer` | `SignInSource[]`、`SignInSite[]`、`SignInResult`、`BroughtSite[]`、`void`、`SignInOffer \| null` |
| 文件访问 | `file-access:status`、`file-access:open-settings`、`file-access:start-app-drag` | `FileAccessStatus`、`void`、`boolean` |
| 托盘面板 | `tray:switch`、`tray:save-widgets`、`tray:limits-due` | `void`、`void`、`string[]` |
| A 股 | 23 个 `ashare-stocks:*` 通道 | 见第 10 节 |

**本节来源**
- [src/shared/ipc.ts:268-592](file://src/shared/ipc.ts#L268-L592)
- [src/main/ipc.ts:607-1110](file://src/main/ipc.ts#L607-L1110)

## 注册流程：registerIpcHandlers、registerTrayIpc 与 registerSignInIpc

三个注册函数分工明确，但共用同一套安全闸门：

- **`registerIpcHandlers`**：主窗口页面的全部通道。它首先调用 `registerAshareStocksIpc()`，再逐个注册应用、设置、主题、对话框、附件、制品、浏览器等通道，最后注册若干 `on(...)` 投递型消息。其依赖以 `IpcDeps` 注入，包括 `SettingsStore`、`AgentFolders`、`ThemeStore`、`Avatars`、`AgentHost`、`Artifacts`、`GenUiFrames`、`BrowserViews`、`ExternalBrowserManager`、`SiteIcons`、`MediaGrants`、`MarketKeys`、`QuitFlow`、灵动岛桥、`NativePluginIpcHost` 以及可选的页面可见性回调。
- **`registerTrayIpc`**：托盘面板自己的少数通道。它在通用闸门之外再叠加 `panel.owns(event.sender)`，确保调用来自面板自己的页面。
- **`registerSignInIpc`**：把用户本机浏览器的登录态带入 Kettu 浏览器的通道，所有参数先经过 `signins/validate` 的校验函数。

```mermaid
sequenceDiagram
    participant Page as "渲染层页面"
    participant Preload as "预加载 window.kettu"
    participant Main as "ipc.ts handle()"
    participant Gate as "whenSettled + isTrusted + mayUse"
    participant Handler as "具体处理器"
    Page->>Preload: "调用 kettu.settings.update(patch)"
    Preload->>Main: "ipcRenderer.invoke('settings:update', patch)"
    Main->>Gate: "帧是否已定型？发送方是否可信？通道是否可用？"
    Gate-->>Main: "trusted=true, mayUse=true"
    Main->>Main: "校验参数个数 arity"
    Main->>Handler: "settings.update(patch)"
    Handler-->>Main: "SettingsFile"
    Main-->>Preload: "resolve(SettingsFile)"
    Preload-->>Page: "Promise 完成"
    Note over Gate: "任一条件不满足则抛出 Rejected 错误"
```

**图表来源**
- [src/main/ipc.ts:152-232](file://src/main/ipc.ts#L152-L232)
- [src/preload/ipc.ts:10-33](file://src/preload/ipc.ts#L10-L33)

`handle()` 包装器的行为值得单独说明：

1. 它在 `ipcMain.handle` 内部调用 `whenSettled`，把「帧尚未定型」的调用延迟到所有子帧提交之后再执行。
2. 未通过 `isTrusted` 或 `mayUse` 时抛 `Rejected "<channel>" call from untrusted sender`。
3. 参数个数必须严格等于注册时声明的 `arity`，否则抛 `"<channel>" takes N argument(s), got M`。这意味着契约里标为「可选」的参数在调用时也必须占位（传 `undefined`），例如 `browser:find` 注册为 3 个参数，即使 `options` 可省略。
4. 校验通过后写一条 `debug` 级日志，再调用处理器，并把 `BrowserWindow` 与原始事件打包成 `Caller` 交给处理器。

`on()` 包装器用于 `IpcSendContract`：不返回结果，未受信时只写 `warn` 日志而不是抛错——因为投递方拿不到应答，抛错没有意义。

**本节来源**
- [src/main/ipc.ts:104-232](file://src/main/ipc.ts#L104-L232)
- [src/main/ipc.ts:607-1110](file://src/main/ipc.ts#L607-L1110)
- [src/main/ipc.ts:1112-1180](file://src/main/ipc.ts#L1112-L1180)

## 参数校验模式详解

主进程不信任渲染层的任何输入。校验分成三类：**共享谓词**、**长度/取值上限常量**、**专用解析函数**。

### 共享谓词与枚举校验

| 校验项 | 来源模块 | 使用位置 | 约束 |
|---|---|---|---|
| `isAgentId` | `shared/agents` | `controlAgent()` 校验页面胶囊里的代理 id | 必须是已知代理 id |
| `isHarnessId` | `shared/thread` | `harnessId()` 包装器、`dialog:choose-agent-binary` | 未知 harness 抛出 `Unknown harness "..."` |
| `isAgentColor` | `shared/settings` | `controlAgent()` 的 `dot` 字段、`settings:set-agent-color` | 只能是预定义颜色；`null` 表示无圆点 |
| `isBrowserDevToolsMode` | `shared/browser` | `browserDevToolsMode()` | 只允许 closed / docked / detached |
| `isControlOutcome` | `shared/control` | `browser:answer-ask` | 只允许 done / skipped |
| `isNotificationSoundPreset` | `shared/notification-sounds` | `notificationSoundPresetArg()` | 未知预设抛出 `Unknown notification sound preset "..."` |
| `isTraySwitch` / `isTraySwitchAction` | `shared/tray` | `tray:switch` | 开关与动作都必须是已知枚举成员 |
| `isTrayTarget` | `shared/tray` | `tray:open` | 目标必须是允许集合之一 |
| `isTrayWidgetList` | `shared/tray` | `tray:save-widgets` | 必须是合法的小组件列表 |
| `PANE_PAGE_SIZE_MODES` | `shared/browser` | `browser:page-size` | 只允许 fit / desktop / tablet / phone |
| `SESSION_BROWSER_ENGINES` | `shared/browser` | `browser:set-session-engine` | 只允许 builtin / extension / autoconnect |

两个常量与一个交叉约束尤其重要：

- **`BROWSER_FIND_TEXT_MAX_CHARS`**：页内查找文本的最大长度。`browserFindText()` 同时拒绝非字符串、超长与含 NUL 字符的输入。
- **`ATTACHMENT_LIMIT`**：一次附件授权的最大路径数量。`attachmentPaths()` 先检查数组长度，再逐个用 `absolutePath()` 校验，避免一次调用塞入海量路径。
- **只读会话与浏览器引擎的交叉约束**：若 `browserViews.isReadOnly(page)` 为真且引擎不是 `builtin`，抛 `Isolated Bot sessions must use Kettu built-in browser`。这既校验枚举，也校验会话策略。

### 数值与字符串边界

| 常量 / 规则 | 值 | 作用 |
|---|---|---|
| `SESSION_ID_MAX_CHARS` | 256 | 会话 id 长度上限，同时禁止空串与 NUL |
| `URL_MAX_CHARS` | 8192 | 浏览器 URL、头像 URL、origin 的长度上限 |
| `BOUNDS_MAX` | 100000 | 矩形与边界坐标上限，并要求有限数、非负 |
| `SHOW_ITEM_MAX_CHARS` | 4096 | 文件管理器定位路径的长度上限 |
| `AGENT_NAME_MAX_CHARS` | 200 | 页面胶囊代理名长度上限 |
| `UNSAVED_MAX_FILES` | 1000 | 未保存文件列表上限，超限直接判定为非法形状 |
| `browserTabId` | `/^t[0-9]{1,15}$/` | 标签页 id 必须是主进程自己命名的形式 |
| `externalTargetId` | `/^[A-Za-z0-9._:-]{1,160}$/` | 外接 Chrome 目标 id |
| `externalInstanceId` | `/^[A-Za-z0-9._-]{1,128}$/` | 外接扩展实例 id |
| 撤销 id | UUID v4 正则 | `ashare-stocks:undo-*` 只接受主进程发放的撤销 id |
| `projectPathArg` | `kettu-host:` 前缀或绝对路径 | 兼容远程主机路径写法，同时限制长度与 NUL |

### 浏览器 URL 与边界的专项校验

- `browserUrl()` 先做长度检查，再用 `new URL()` 解析，只放行 `http:` 与 `https:`，并把结果规范化为 `url.href`。任何 `file:`、`javascript:`、`data:` 地址都会在进入浏览器子系统之前被拒绝。
- `browserBounds()` 要求五个数字（x、y、width、height、radius）全部有限、非负且不超过上限，并统一四舍五入为整数。
- `pageRect()` 要求四个数字且宽高至少为 1 像素，避免 `app:capture-rect` 触发零面积截图。
- `browserOrigin()` 用 `originOf()` 重新计算后要求与输入完全一致，防止把带路径的 URL 冒充 origin。
- 会话 id 校验内联在 `sessionId()` 中：类型、非空、长度上限、禁止 NUL，四项缺一不可。

### 附件、未保存文件与路径形状

- `absolutePath()`：字符串、非空、长度上限、无 NUL、必须是绝对路径。
- `unsavedFiles()`：与抛错型校验不同，它对形状不符直接返回 `null`，上层写一条 `Rejected "app:set-unsaved" with malformed files` 警告后丢弃——因为这是高频上报，不值得让页面收到异常。
- `attachmentPaths()`：数组 + 数量上限 + 逐项绝对路径。
- `clipboardUriList()`：只读取剪贴板中的 `text/uri-list`，没有该类型即视为「粘贴的不是文件」。

### 托盘面板通道为何被限制在有限集合

`PANEL_CHANNELS` 是一个显式白名单，只包含 `settings:get`、`themes:get`、`island:status`、`agent-host:connect`、`agent-host:restart`、`tray:open`、`tray:quit`、`tray:hide`、`tray:resize`、`tray:switch`、`tray:save-widgets`、`tray:limits-due`。原因有三层：

1. **能力最小化**：面板是一个常驻的小窗口，只需要读取少量状态、上报自身尺寸并处理开关；它不需要打开浏览器、写设置、导出文件或访问 A 股档案。
2. **判定不依赖 URL**：`mayUse()` 通过 `isPanel(event.sender)` 或 `rendererPage(url) === 'tray'` 识别面板，并明确注释——页面可以用 `history.pushState` 改 URL，所以不能只信 URL。
3. **双重保险**：面板自己的预加载只暴露这些方法，主进程仍然对白名单之外的通道返回 `false`。即使面板页面被注入脚本，也无法越过主进程这一侧。

**本节来源**
- [src/main/ipc.ts:167-201](file://src/main/ipc.ts#L167-L201)
- [src/main/ipc.ts:234-482](file://src/main/ipc.ts#L234-L482)
- [src/main/ipc.ts:944-1035](file://src/main/ipc.ts#L944-L1035)
- [src/main/ipc.ts:1112-1180](file://src/main/ipc.ts#L1112-L1180)

## 受信 sender 判定、子帧防护与会话权限

### isTrusted：五个条件同时成立

`isTrusted(event)` 是整条链路的根。只有以下条件全部为真，调用才可能被接受：

1. `event.senderFrame` 非空；
2. 该帧就是 `event.sender.mainFrame`——被嵌入的 iframe、异常子帧因此无法借用宿主窗口的 IPC；
3. 发送方不是覆盖层窗口（`!isOverlay(event.sender)`）；
4. 帧的 URL 通过 `isRendererUrl()`，即确实是本应用自己的页面；
5. 该窗口的 IPC 未被撤销（`!isRevoked(event.sender)`）；
6. 能从 `webContents` 反查到 `BrowserWindow`。

第 2 条是阻止「被嵌入页面借用 IPC」的关键：即便某个 iframe 与主页面同源，只要它不是 `mainFrame`，调用就会被判为不可信。第 4 条则把开发工具页面、外部网页与覆盖层一并排除。

### whenSettled 与子帧定型

仅看 `senderFrame` 还不够：页面可能正处于多帧提交过程中，此时 `senderFrame` 的归属会短暂变化。`whenSettled()` 调用 `subframes.ts` 的 `framesSettled(sender)`：

- 若返回 `null`，说明没有待定帧，立即以 `isTrusted(event)` 执行；
- 若返回 Promise，则等所有帧提交完成后再重新判定，并按调用到达顺序串行起跑。

这样既避免了「在帧切换瞬间误判发送方」，也保证被延迟的调用与消息不会被后来的调用插队。

### mayUse 与通道白名单

`mayUse(event, channel)` 在 `isTrusted` 之外再加一层「这个发送方能不能用这个通道」：

- 覆盖层、开发者工具 contents、以及 `rendererPage(url) === 'overlay'` 的页面一律返回 `false`；
- 面板页面（`isPanel` 或 `page === 'tray'`）只允许 `PANEL_CHANNELS`；
- 其余页面允许全部通道。

`subframes.ts` 与 `request-filter.ts` 共同承担「异常子帧无法借用 IPC」的防守面：前者提供帧定型与撤销状态（`isRevoked`、`hasPendingFrame`），后者在请求与导航层面过滤非主框架、被嵌入页面的请求，使它们无法借宿主窗口的身份触达主进程。`permissions.ts` 的 `restrictPermissions` 则把默认会话的权限收敛到最小集合，并配合 `isRevoked` / `hasPendingFrame` 让新会话在帧定型前不会获得宽泛能力。

```mermaid
flowchart TD
    Start(["ipcMain.handle 收到调用"]) --> Settled{"存在待定子帧？"}
    Settled -->|"是"| Wait["等待 framesSettled"]
    Settled -->|"否"| Trust
    Wait --> Trust{"isTrusted？"}
    Trust -->|"否"| Reject["抛出 Rejected from untrusted sender"]
    Trust -->|"是"| Use{"mayUse(channel)？"}
    Use -->|"否"| Reject
    Use -->|"是"| Arity{"参数个数 == arity？"}
    Arity -->|"否"| ArityError["抛出 takes N argument(s)"]
    Arity -->|"是"| Validate["处理器内部参数校验"]
    Validate -->|"失败"| TypeError["抛出具体校验错误"]
    Validate -->|"通过"| Run["执行处理器并返回结果"]
```

**图表来源**
- [src/main/ipc.ts:135-232](file://src/main/ipc.ts#L135-L232)

### 撤销：window 级熔断

`HostResetEvent` 中的 `revoked?: boolean` 描述了一种强处置：主进程撤销该窗口的 IPC 访问权限，直到页面重新加载；而 Host 本身可能仍在运行。预加载把 `agent-host:reset` 事件转交给页面时，会保留 `failed` 与 `revoked` 两个标志位。由于 `isTrusted` 检查 `isRevoked`，一旦撤销生效，该窗口的所有通道都会被统一拒绝——这是比逐通道禁用更彻底的熔断。

**本节来源**
- [src/main/ipc.ts:135-201](file://src/main/ipc.ts#L135-L201)
- [src/shared/ipc.ts:686-690](file://src/shared/ipc.ts#L686-L690)
- [src/preload/ipc.ts:63-80](file://src/preload/ipc.ts#L63-L80)
- [src/main/subframes.ts](file://src/main/subframes.ts)
- [src/main/request-filter.ts](file://src/main/request-filter.ts)
- [src/main/permissions.ts](file://src/main/permissions.ts)

## 事件推送：events.ts 是主进程向页面推送的唯一出口

`src/main/events.ts` 只有几十行，却承担了「主进程 → 页面」方向的全部门禁。它导出三个函数：

- **`sendEvent(webContents, channel, payload)`**：最小单元。先检查 `webContents.isDestroyed()`，未销毁才 `send`，避免向已关闭窗口投递导致异常。
- **`broadcast(channel, payload)`**：遍历 `BrowserWindow.getAllWindows()` 逐个投递，并尊重 `limitBroadcasts()` 设置的通道限制。限制表是一个 `WeakMap<WebContents, ReadonlySet<IpcEventChannel>>`；某个页面只订阅少数广播时（例如菜单栏面板在显示期间），可以把它限定在这些通道上，传 `null` 解除。
- **`sendCommand(command)`**：先把主窗口带到前台（`showMainWindow()`），若页面仍在加载主框架，则挂在 `did-finish-load` 之后补发 `app:command`；否则立即发送。这保证了菜单命令不会在页面尚未就绪时丢失。

### 实际使用的事件示例

| 事件通道 | 负载类型 | 语义 |
|---|---|---|
| `browser:state` | `BrowserState` | 会话浏览器的标签、选中项、控制权等整体状态 |
| `browser:site-icon` | `SiteIconEvent` | 站点图标的新增、移除、清空或为链接补载 |
| `browser:annotated` | `BrowserElementAnnotatedEvent` | 用户在标注模式下选中页面元素，供编辑器引用 |
| `browser:find-result` | `BrowserFindResult` | 页内查找的匹配进度或清除通知 |
| `browser:console-errors` | `BrowserConsoleErrorsEvent` | 选中标签页的控制台错误更新 |
| `browser:opened` | `{ sessionId }` | 代理首次导航打开了会话页面，面板可以显示 |
| `browser:external-state` | `ExternalBrowserSessionState` | 外接 Chrome 的会话状态 |
| `browser:external-notice` | `ExternalBrowserNotice` | 扩展共享、暂存、收回或拒绝标签的轻提示 |
| `sign-ins:changed` | `BroughtSite[]` | 从其他浏览器带入的登录态发生变化 |
| `app:command` | `AppCommand` | 菜单或通知下发的命令（打开项目、新会话、打开设置、切换侧栏、退出提示等） |
| `app:confirm-quit` | `QuitRequest` | 退出、更新重启、关闭前需要页面确认 |
| `app:attention` | `AttentionNotice` | 前台窗口的会话轮次结束、失败或等待用户 |
| `settings:changed` | `SettingsFile` | 设置写入后广播新值 |
| `themes:changed` | `ThemesState` | 主题目录变化 |
| `ashare-stocks:changed` | `AshareStocksChangeEvent` | 股票档案、预案、论点、研究摘要等本地文件变化 |
| `native-plugins:changed` | `NativePluginsSnapshot` | 原生插件列表、下载进度或运行状态 |
| `window:focus` / `window:fullscreen` | `boolean` | 窗口焦点与 macOS 全屏态 |
| `tray:shown` / `tray:hidden` | `null` | 菜单栏面板显示或隐藏 |

```mermaid
sequenceDiagram
    participant Main as "主进程模块"
    participant Events as "events.ts"
    participant W1 as "主窗口 webContents"
    participant W2 as "菜单栏面板 webContents"
    Main->>Events: "broadcast('browser:state', state)"
    Events->>Events: "遍历所有 BrowserWindow"
    Events->>W1: "sendEvent('browser:state')"
    Events->>W2: "limitBroadcasts 不含该通道则跳过"
    Main->>Events: "sendCommand({kind:'open-settings'})"
    Events->>W1: "showMainWindow() 并等待 did-finish-load"
    Events->>W1: "sendEvent('app:command')"
```

**图表来源**
- [src/main/events.ts:1-43](file://src/main/events.ts#L1-L43)
- [src/shared/ipc.ts:598-650](file://src/shared/ipc.ts#L598-L650)

预加载一侧的 `subscribe()` 对每个通道只注册一次 `ipcRenderer.on`，再用一个 `Set` 把负载分发给页面里的多个监听者。这样重复订阅不会触发 Node 的监听器上限；单个监听器抛错也只记录日志，不会中断其他监听器。

**本节来源**
- [src/main/events.ts:1-43](file://src/main/events.ts#L1-L43)
- [src/preload/ipc.ts:35-61](file://src/preload/ipc.ts#L35-L61)

## 附件授权与文件访问

附件不是「给一个路径就能读」。主进程采用**显式授权**模型：只有用户主动选择、拖入或粘贴的文件，才会被转换为 `GrantedAttachment` 并交给 `AgentHost`。

### 三条授权入口

| 入口 | 触发方式 | 主进程函数 | 结果 |
|---|---|---|---|
| `dialog:add-attachments` | 页面调起文件/文件夹选择框 | `grantPaths(result.filePaths, agentHost.grant)` | `GrantedAttachment[]` |
| `attachments:grant` | 页面把拖放或粘贴得到的路径交给主进程 | `grantPaths(attachmentPaths(paths), ...)` | `(GrantedAttachment \| null)[]` |
| `attachments:clipboard-files` | 文件管理器里复制文件后粘贴 | `grantClipboardFiles(pastedPath, uriList, ...)` | `GrantedAttachment[] \| null` |

三者的共同点是：路径先经过形状校验（绝对路径、非空、无 NUL、长度上限、数量上限），然后才调用 `grantPaths` / `grantClipboardFiles`，最终把授权结果登记到 `AgentHost`。渲染层拿到的 `GrantedAttachment` 是授权凭证，而不是可随意使用的裸路径。

`src/preload/attachments.ts` 负责把浏览器侧的 `File` 对象转换为路径候选：`fromFiles(files)` 处理拖放，`fromClipboard(files)` 处理粘贴；后者在剪贴板没有 `text/uri-list` 时回退到粘贴自身的文件列表。没有磁盘文件支撑的项会得到 `null`，由上层剔除。

`src/main/attachments.ts` 还包含两类更底层的操作：

- **`pickAndCopyFile`**：用户选中某些位于受保护位置的文件后，先把文件复制到应用可控的暂存位置，再对该副本授权，避免后续读取被系统权限拦截。
- **`copyProtectedAttachmentInMain`**：上述复制在主进程内完成，页面不参与文件搬运，也就无法借机读取未授权目录。

`GrantRequests`（`src/main/grant-requests.ts`）是授权请求的登记结构：主进程记录「谁在什么时候请求了哪些路径」，在授予、拒绝、窗口关闭或会话结束时按记录回收，避免授权无限累积。

### 授权生命周期

```mermaid
stateDiagram-v2
    [*] --> 用户选择
    用户选择 --> 形状校验 : "对话框、拖放或粘贴"
    形状校验 --> 已拒绝 : "非绝对路径、含 NUL、超限"
    形状校验 --> 已复制 : "受保护位置需复制副本"
    已复制 --> 已授权
    形状校验 --> 已授权 : "直接登记 GrantPaths"
    已授权 --> 使用中 : "AgentHost 读取"
    使用中 --> 已撤销 : "窗口关闭、会话结束或显式撤销"
    已拒绝 --> [*]
    已撤销 --> [*]
```

**图表来源**
- [src/main/ipc.ts:760-796](file://src/main/ipc.ts#L760-L796)
- [src/main/ipc.ts:432-482](file://src/main/ipc.ts#L432-L482)
- [src/main/attachments.ts](file://src/main/attachments.ts)
- [src/main/grant-requests.ts](file://src/main/grant-requests.ts)

### 媒体授权（MediaGrants）

媒体文件走另一套凭证：`MediaGrants` 记录主进程签发过的媒体 URL。`media:copy-image`、`media:save-as`、`media:reveal`、`media:open-external` 都要求 URL 仍在授权集合中；`media:open-external` 还先经 `grantedPath()` 把 URL 解析成真实路径，再用 `shell.openPath` 打开。这样页面只能操作自己曾展示过的媒体，无法凭任意 URL 探测本机文件。

### macOS 完全磁盘访问

`file-access:status` 调用 `fullDiskAccessStatus()`，用一个全新的子进程做只读探测，避免把「本进程是否有权限」误当成「应用是否被授权」。`file-access:open-settings` 打开系统设置的「隐私与安全性 › 完全磁盘访问」页面；`file-access:start-app-drag` 发起对运行中 `Kettu.app` 包的原生拖拽，方便用户直接拖进设置列表。

**本节来源**
- [src/main/ipc.ts:760-796](file://src/main/ipc.ts#L760-L796)
- [src/main/ipc.ts:855-870](file://src/main/ipc.ts#L855-L870)
- [src/main/ipc.ts:1010-1016](file://src/main/ipc.ts#L1010-L1016)
- [src/main/media.ts](file://src/main/media.ts)
- [src/main/media-actions.ts](file://src/main/media-actions.ts)
- [src/main/file-access.ts](file://src/main/file-access.ts)
- [src/preload/attachments.ts](file://src/preload/attachments.ts)

## Host 设置请求、操作记录与原生插件通道

### settings-call.ts：Host 设置请求的应答层

设置有两个方向：渲染层通过 `settings:get` / `settings:update` 读写；Host 侧（Agent 宿主）也需要读取同一份设置。`src/main/settings-call.ts` 承担后者——把 Host 发来的设置请求应答到主进程持有的 `SettingsStore` 上。它不注册任何 `ipcMain.handle` 通道，因此不会出现在 `IpcInvokeContract` 中，也不会扩大渲染层的攻击面：设置的真实写入点仍然只有 `settings:update` 这一处，并且在那里额外做了 scratch 根目录的磁盘安全校验、写入了 `settings.update` 操作日志。

这种拆分的关键意义是：**Host 与渲染层共享同一份设置，但不共享权限**。Host 是主进程的子进程/受控侧，渲染层是不可信输入源；两者若共用通道，就必须为渲染层单独降权，反而更容易出错。

### action-records.ts：操作记录

渲染层通过 `diagnostics:actions`（`IpcSendContract`）批量上报用户操作。主进程调用 `parseActionBatch(actions, Date.now())`，得到 `records` 与 `rejected` 两个结果：

- 合法记录逐条写入 `action` 日志，并附加窗口 id 与 ISO 时间；
- 被拒绝的记录只汇总一条警告：`Rejected N action record(s) from a window`。

`ActionReport` 的结构被刻意限制为 `at`、`name` 与只含 `string | number | boolean | null` 的 `data`——记录的是「id、计数与开关」，永远不包含用户输入的文本。`settings:update` 也会单独写一条 `settings.update` 日志，作为设置变更的审计线索。

`diagnostics:clear-verbose` 在详细记录仍开启时拒绝删除，错误为 `Turn detailed records off before deleting them`，避免用户在排查过程中把正在采集的证据删掉。

### native-plugins/ipc.ts：原生插件通道

`registerNativePluginIpc(handle, nativePlugins)` 复用了 `ipc.ts` 的 `handle()` 包装器，因此原生插件的 8 个通道自动继承同一套受信判定、通道白名单与参数个数校验：

| 通道 | 结果 |
|---|---|
| `native-plugins:list` | `NativePluginRecord[]` |
| `native-plugins:install` / `uninstall` | `NativePluginRecord` |
| `native-plugins:set-enabled` | `NativePluginRecord` |
| `native-plugins:check-updates` | `NativePluginRecord[]` |
| `native-plugins:update` / `rollback` / `restart` | `NativePluginRecord` |

状态变化通过 `native-plugins:changed` 事件推送 `NativePluginsSnapshot`。这种「注册函数接收 `handle` 作为参数」的模式值得在新增子系统时沿用：子系统不直接触碰 `ipcMain`，而是使用宿主注入的受控注册器，安全策略集中在 `ipc.ts` 一处。

**本节来源**
- [src/main/settings-call.ts](file://src/main/settings-call.ts)
- [src/main/ipc.ts:740-770](file://src/main/ipc.ts#L740-L770)
- [src/main/ipc.ts:1088-1110](file://src/main/ipc.ts#L1088-L1110)
- [src/main/action-records.ts](file://src/main/action-records.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)
- [src/shared/ipc.ts:90-98](file://src/shared/ipc.ts#L90-L98)

## A 股系列处理器及其位置

A 股通道没有散落在 `registerIpcHandlers` 的主干里，而是集中在 `registerAshareStocksIpc()`，并在 `registerIpcHandlers` 的第一行被调用。这样做的结果是：A 股功能的通道、参数解析与错误文本自成一体，但仍走同一套 `handle()` 闸门。

处理器内部对参数做了专门的解析：

- `undoIdArg()`：只接受 UUID v4 形式，防止伪造撤销 id。
- `stockPathArg()` / `stockPathsArg()`：校验股票档案路径，批量读取时限制路径列表。
- `parseCreateStockProjectInput`、`parseUpdateStockProjectPatch`、`parseStockTradePlanInput`、`parseSyncStockChatInput`：分别解析创建档案、更新元数据、写入交易预案与同步会话的输入。
- `ashare-stocks:lookup-code`：代码必须是字符串、长度不超过 32、不含 NUL。

23 个通道覆盖：根目录的读取与选择、板块置顶与自定义板块、档案的扫描/创建/删除/批量读元数据/更新元数据、会话同步、交易预案的批量读/写/删/撤销、研究论点的批量读/写/删/撤销、以及股票代码查询。所有档案、预案、论点、研究摘要都落在本地 JSON / Markdown 文件上，不存在远端同步；变更通过 `ashare-stocks:changed` 事件通知渲染层。

渲染层侧的入口集中在 `src/renderer/src/stores/stocks.ts`、`src/renderer/src/features/ashare/` 与侧栏的 `stock-*` 组件；共享层则由 `src/shared/ashare-stocks.ts`、`src/shared/ashare-mentions.ts` 与 `src/shared/stock-memory.ts` 提供类型、提及解析与记忆结构。A 股功能的完整数据模型、文件布局与交互流程见「A 股工作区」专章。

> 声明：文中涉及的研究摘要、交易预案与研究论点均为本地记录工具的输出，不构成投资建议。

**本节来源**
- [src/main/ipc.ts:524-605](file://src/main/ipc.ts#L524-L605)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)

## 架构与依赖关系总览

```mermaid
graph TB
    subgraph Page["渲染层"]
        P1["主窗口页面"]
        P2["菜单栏面板页面"]
    end
    subgraph Preload["预加载"]
        L1["index.ts 暴露 window.kettu"]
        L2["ipc.ts invoke / send / subscribe"]
        L3["tray.ts 面板白名单"]
        L4["attachments.ts 文件转路径"]
    end
    subgraph Contract["共享契约"]
        C1["IpcInvokeContract"]
        C2["IpcEventContract"]
        C3["IpcSendContract"]
        C4["KettuApi"]
    end
    subgraph Main["主进程"]
        M1["ipc.ts handle / on"]
        M2["registerIpcHandlers"]
        M3["registerTrayIpc"]
        M4["registerSignInIpc"]
        M5["events.ts sendEvent / broadcast / sendCommand"]
        M6["permissions.ts restrictPermissions"]
        M7["subframes.ts framesSettled / isRevoked"]
        M8["request-filter.ts"]
        M9["attachments.ts / grant-requests.ts"]
        M10["settings-call.ts / action-records.ts"]
        M11["native-plugins/ipc.ts"]
        M12["ashare-stocks.ts 处理器"]
    end
    P1 --> L1
    P2 --> L3
    L1 --> L2
    L2 --> C1
    L1 --> C4
    L2 --> M1
    L3 --> M1
    M1 --> M6
    M1 --> M7
    M1 --> M8
    M2 --> M1
    M3 --> M1
    M4 --> M1
    M2 --> M12
    M2 --> M9
    M2 --> M10
    M2 --> M11
    M1 --> M5
    M5 --> C2
    C3 --> M1
```

**图表来源**
- [src/main/ipc.ts:104-232](file://src/main/ipc.ts#L104-L232)
- [src/main/ipc.ts:524-1180](file://src/main/ipc.ts#L524-L1180)
- [src/main/events.ts:1-43](file://src/main/events.ts#L1-L43)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)
- [src/shared/ipc.ts:268-690](file://src/shared/ipc.ts#L268-L690)

依赖方向是单向的：渲染层依赖预加载，预加载依赖共享契约，主进程依赖共享契约与各子系统。共享层不依赖 Electron，因此同一份契约也能被 Web 客户端（`client: 'web'`）复用；此时 `window.kettu` 的桌面专属方法可以缺省。

### 不向渲染层暴露 Node 与 ipcRenderer

- 页面拿到的只有 `window.kettu`，其形状由 `KettuApi` 定义；没有 `require`、没有 `process`、没有 `ipcRenderer`。
- 预加载的 `invoke()` 内部调用 `ipcRenderer.invoke`，但只返回结果或抛出去掉包装前缀的错误，从不把 `ipcRenderer` 本身挂到 `window` 上。
- 预加载的 `subscribe()` 用一个内部 `Set` 管理监听器，页面无法通过它移除别人的监听，也无法拿到 `event` 对象（因此拿不到 `senderFrame`、`ports` 等原始信息）。
- `agent-host:port` 的 `MessagePort` 只交给预加载的传输层（`hostTransport`），页面侧只看到封装后的 `ClientPort`。

**本节来源**
- [src/shared/ipc.ts:693-1182](file://src/shared/ipc.ts#L693-L1182)
- [src/preload/ipc.ts:10-81](file://src/preload/ipc.ts#L10-L81)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/preload/tray.ts](file://src/preload/tray.ts)
- [src/main/renderer.ts](file://src/main/renderer.ts)
- [src/main/window.ts](file://src/main/window.ts)
- [src/main/tray-panel.ts](file://src/main/tray-panel.ts)
- [src/main/menu.ts](file://src/main/menu.ts)

## 排障指南

### 通道无响应

| 可能原因 | 观察点 | 处理 |
|---|---|---|
| 调用被延迟在待定子帧之后 | 日志中出现通道名之前有明显停顿 | 等待帧定型；检查是否有页面正在导航或插入 iframe |
| 发送方不是主框架 | 页面内嵌 iframe 调用了宿主 API | 改由主页面调用；子帧不具备 IPC 资格 |
| 通道未在 `IpcInvokeContract` 声明 | 预加载的 `invoke()` 类型报错 | 同步共享契约、主进程处理器与预加载白名单 |
| 面板调用了白名单之外的通道 | `mayUse` 返回 `false` | 把能力交给主窗口，或显式扩展 `PANEL_CHANNELS` |
| 窗口 IPC 已被撤销 | 页面收到 `agent-host:reset` 且 `revoked=true` | 重新加载页面后再试 |
| 页面处于覆盖层或开发者工具 | `isOverlay` / `isDevToolsContents` 为真 | 从主窗口页面发起调用 |

### 参数被拒绝

| 错误文本 | 含义 | 修正 |
|---|---|---|
| `"<channel>" takes N argument(s), got M` | 参数个数与注册的 `arity` 不符 | 即使参数在契约中可选，也要占位传 `undefined` |
| `A session id must be a string of 1 to 256 characters` | 会话 id 为空、超长或含 NUL | 使用主进程给出的会话 id |
| `A browser URL must be http or https` | 试图打开非 http(s) 地址 | 在渲染层先规范化地址 |
| `A browser tab id must be a tab main named` | 标签页 id 不符合 `t<数字>` | 使用 `browser:new-tab` 返回的 id |
| `A page size must be fit, desktop, tablet or phone` | 尺寸不在 `PANE_PAGE_SIZE_MODES` | 使用枚举值 |
| `A session browser engine must be builtin, extension or autoconnect` | 引擎不在 `SESSION_BROWSER_ENGINES` | 使用枚举值 |
| `Isolated Bot sessions must use Kettu built-in browser` | 只读会话试图切换外接浏览器 | 只读会话固定使用内置浏览器 |
| `A find query must be a string of at most N characters` | 查找文本超长或含 NUL | 截断或清洗文本 |
| `Attachments take a list of at most N paths` | 超过 `ATTACHMENT_LIMIT` | 分批授权 |
| `A path must be absolute` | 传入了相对路径 | 由对话框或预加载提供绝对路径 |
| `Unknown notification sound preset "..."` | 声音预设不在白名单 | 使用 `NotificationSoundPreset` 成员 |
| `Unknown harness "..."` | harness id 非法 | 使用 `HarnessId` 成员 |

预加载会剥掉 Electron 的 `Error invoking remote method '<channel>':` 前缀，所以页面看到的 `error.message` 就是上表中的文本，可直接用于提示或断言。

### 托盘面板调用被拒

症状：面板里的按钮无反应，或控制台出现 `Rejected "tray:switch" call from untrusted sender`。

检查顺序：

1. `panel.owns(event.sender)` 是否为真——面板可能在重建后换了 `webContents`；
2. 通道是否在 `PANEL_CHANNELS` 中（例如面板不能调用 `browser:*`、`settings:update`）；
3. 面板是否误用了主窗口的预加载脚本；
4. `tray:switch` 的开关与动作是否都通过 `isTraySwitch` / `isTraySwitchAction`；
5. `tray:save-widgets` 的列表是否满足 `isTrayWidgetList`；
6. `tray:limits-due` 的键是否通过 `limitKeys`，否则抛 `"tray:limits-due" takes a list of account keys`。

### 附件无法读取

| 现象 | 原因 | 处理 |
|---|---|---|
| 拖放后得到 `null` | 该 `File` 在磁盘上没有对应文件（如纯内存文件） | 让用户改用文件选择框 |
| 粘贴图片无效 | 剪贴板没有 `text/uri-list`，`attachments:clipboard-files` 返回 `null` | 图片走媒体通道，不要走附件通道 |
| 授权成功但读取失败 | 文件位于受保护目录，副本尚未生成 | 确认 `pickAndCopyFile` / `copyProtectedAttachmentInMain` 的复制路径 |
| 重启后旧路径失效 | 授权随窗口/会话生命周期回收 | 重新选择文件并授权 |
| 媒体打不开 | URL 不在 `MediaGrants` 中 | 只能操作主进程签发过的媒体 URL |
| 完全磁盘访问探测为未授权 | macOS TCC 未允许 | 调用 `file-access:open-settings`，或使用 `file-access:start-app-drag` 把应用拖入列表 |

### 权限弹窗不出现

| 期望的弹窗 | 实际路径 | 排查 |
|---|---|---|
| 选择文件/目录 | `dialog:*` 通道 | 确认调用发生在主窗口（面板不可用），且 `window` 非空 |
| 系统登录态钥匙串授权 | `sign-ins:bring` | 确认 macOS 上系统授权未被拒绝；`sign-ins:cancel` 可中止等待 |
| 完全磁盘访问 | `file-access:open-settings` | 该通道只负责打开设置页，不会自动弹窗 |
| 通知权限 | `notifications:test` | 返回 `false` 表示系统不支持或权限未授予，不会静默成功 |
| 退出确认 | `app:confirm-quit` 事件 | 若页面未注册监听，需主动发 `app:confirm-quit-unhandled`，主进程才会改用原生对话框 |

**本节来源**
- [src/main/ipc.ts:203-232](file://src/main/ipc.ts#L203-L232)
- [src/main/ipc.ts:234-482](file://src/main/ipc.ts#L234-L482)
- [src/main/ipc.ts:1112-1180](file://src/main/ipc.ts#L1112-L1180)
- [src/preload/ipc.ts:10-33](file://src/preload/ipc.ts#L10-L33)
- [src/main/attachments.ts](file://src/main/attachments.ts)
- [src/main/file-access.ts](file://src/main/file-access.ts)

## 安全清单与结论

### 新增通道时必须同步的三处

1. **共享契约**：在 `IpcInvokeContract`（或 `IpcEventContract` / `IpcSendContract`）中声明通道名、参数元组与结果类型。`IpcInvokeChannel` 会自动收录。
2. **主进程处理器**：在 `registerIpcHandlers`（或对应的注册函数）中用 `handle(channel, arity, handler)` 注册，并在处理器内对每个不可信参数调用现有校验器或新增专用解析函数。
3. **预加载白名单**：在 `src/preload/index.ts` 暴露的 `KettuApi` 方法中增加转发；若属于面板能力，还要同步 `src/preload/tray.ts` 与 `PANEL_CHANNELS`。

只改其中一处会造成三种典型故障：只加契约会「类型存在但运行时无处理器」；只加处理器会「页面永远调不到」；只加预加载会「编译期报错或运行时被主进程拒绝」。

### 边界原则

- 渲染层永远不接触 Node、`ipcRenderer`、`webContents`、`senderFrame` 或 `MessagePort` 原始对象。
- 所有 invoke 调用都必须通过 `isTrusted`、`mayUse`、参数个数与参数类型四道检查；所有 send 调用同样经过 `isTrusted` 与 `mayUse`，只是失败时记录警告。
- 事件只能从 `events.ts` 三个函数发出；不要在其他模块直接调用 `webContents.send`，否则会绕过 `limitBroadcasts` 与销毁检查。
- 文件能力只通过「用户主动选择 → 形状校验 → 授权登记」获得；授权是有生命周期的凭证，不是永久路径。
- 子系统（原生插件、A 股等）接收宿主注入的 `handle`，不自行注册 `ipcMain`，以保证安全策略只有一处实现。

掌握这四条，就能在不扩大攻击面的前提下为 Kettu 增加新的桌面能力。

**本节来源**
- [src/main/ipc.ts:104-232](file://src/main/ipc.ts#L104-L232)
- [src/shared/ipc.ts:268-690](file://src/shared/ipc.ts#L268-L690)
- [src/main/events.ts:1-43](file://src/main/events.ts#L1-L43)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)