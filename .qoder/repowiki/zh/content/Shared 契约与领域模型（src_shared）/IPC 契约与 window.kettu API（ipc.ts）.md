# IPC 契约与 window.kettu API（ipc.ts）

<cite>
**本文引用的文件**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/preload/ipc.ts](file://src/preload/ipc.ts)
- [src/preload/index.d.ts](file://src/preload/index.d.ts)
- [src/preload/port-client.ts](file://src/preload/port-client.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)
- [src/main/ipc.test.ts](file://src/main/ipc.test.ts)
- [src/main/subframes.ts](file://src/main/subframes.ts)
- [src/main/renderer.ts](file://src/main/renderer.ts)
- [src/main/window.ts](file://src/main/window.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)
- [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)
- [src/shared/artifact-runtime/page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts)
- [src/shared/attachments.ts](file://src/shared/attachments.ts)
- [src/shared/attention.ts](file://src/shared/attention.ts)
- [src/shared/browser.ts](file://src/shared/browser.ts)
- [src/shared/control.ts](file://src/shared/control.ts)
- [src/shared/debug.ts](file://src/shared/debug.ts)
- [src/shared/editors.ts](file://src/shared/editors.ts)
- [src/shared/file-access.ts](file://src/shared/file-access.ts)
- [src/shared/host-control.ts](file://src/shared/host-control.ts)
- [src/shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [src/shared/island.ts](file://src/shared/island.ts)
- [src/shared/locale.ts](file://src/shared/locale.ts)
- [src/shared/marketplace.ts](file://src/shared/marketplace.ts)
- [src/shared/media.ts](file://src/shared/media.ts)
- [src/shared/native-plugins.ts](file://src/shared/native-plugins.ts)
- [src/shared/notification-sounds.ts](file://src/shared/notification-sounds.ts)
- [src/shared/platform.ts](file://src/shared/platform.ts)
- [src/shared/settings.ts](file://src/shared/settings.ts)
- [src/shared/signins.ts](file://src/shared/signins.ts)
- [src/shared/theme.ts](file://src/shared/themes.ts)
- [src/shared/thread.ts](file://src/shared/thread.ts)
- [src/shared/tray.ts](file://src/shared/tray.ts)
- [src/shared/agent-host.ts](file://src/shared/agent-host.ts)
- [src/shared/agent-providers.ts](file://src/shared/agent-providers.ts)
- [src/shared/providers.ts](file://src/shared/providers.ts)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [src/renderer/src/features/ashare/](file://src/renderer/src/features/ashare/)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构中的位置](#项目结构中的位置)
3. [核心组成部分](#核心组成部分)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [四类契约与聚合命名空间](#四类契约与聚合命名空间)
   - [通道命名约定与领域分组](#通道命名约定与领域分组)
   - [Preload：窄接口与零泄漏](#preload窄接口与零泄漏)
   - [Main：注册、校验与托盘面板限制](#main注册校验与托盘面板限制)
   - [错误语义、超时、取消与清理](#错误语义超时取消与清理)
   - [应用级类型与领域归属](#应用级类型与领域归属)
   - [完整示例：新增一个 invoke 通道](#完整示例新增一个-invoke-通道)
   - [完整示例：新增一个事件通道](#完整示例新增一个事件通道)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [常见坑与排错指南](#常见坑与排错指南)
9. [结论](#结论)
10. [附录：通道速查表](#附录通道速查表)

## 引言

`src/shared/ipc.ts`（约 1180 行）是 Kettu 桌面端 **渲染进程（Renderer）与主进程（Main）之间通信的单一事实来源**。它做三件事：

1. 用 TypeScript 接口把「每条通道接受什么参数、返回什么结果、推送什么载荷」写成可被编译器检查的契约；
2. 用 `KettuApi` 描述预加载脚本（Preload）挂到 `window.kettu` 上的**唯一对外形状**；
3. 顺带承载若干**应用级共享类型**（`AppInfo`、`QuitRequest`、`AppCommand` 等），它们不属于任何单一领域文件。

需要先划清章节边界，避免读者混淆：

| 通信路径 | 承载内容 | 归属章节 |
| --- | --- | --- |
| Renderer ↔ Main | 本文件全部 `invoke` / `send` / 事件通道 | **本章（IPC 契约）** |
| Renderer ↔ Agent Host | 长驻 `MessagePort` 上的方法调用（`HOST_METHODS`） | 《Host 方法契约》 |
| Renderer ↔ Agent Host | 端口上的请求/响应与超时、重连 | 《Port RPC》 |

也就是说：**IPC 只服务 Renderer ↔ Main**。`window.kettu` 上确实存在 `agents`、`providers`、`agentProviders` 三个命名空间，但它们的方法体走的是预加载脚本里的 `PortClient` 与 `requestHost(...)`，而不是 `ipcMain`；只有 `agent-host:restart` 这一个成员例外地走 `invoke`。这一细节在 [src/preload/index.ts:1-18](file://src/preload/index.ts#L1-L18) 与 [src/preload/index.ts:380-432](file://src/preload/index.ts#L380-L432) 中有直接体现。

股票相关术语在本章统一为：股票档案、板块、交易预案、研究论点、研究摘要、大盘复盘、身位、会话阶段。**注意：股票档案、交易预案、研究论点、研究摘要都是工作区根目录或用户数据目录下的本地 JSON/Markdown 文件，不存在远端服务；任何研究输出均不构成投资建议。**

## 项目结构中的位置

`ipc.ts` 位于 `src/shared/`，这意味着它同时被三个编译目标引用：渲染进程（`tsconfig.web.json`）、预加载与主进程（`tsconfig.node.json`）。它的依赖几乎全是 `import type`，**在运行时零副作用**，因此可以被前端构建与 Node 侧构建共同消费。

```mermaid
graph TB
  subgraph Renderer["渲染进程 - 页面"]
    Page["页面组件与 stores"]
  end
  subgraph Preload["预加载脚本 - 隔离世界"]
    Api["window.kettu 实现"]
    IpcLib["invoke / send / subscribe"]
  end
  subgraph Main["主进程"]
    IpcRegistry["ipcMain 注册与校验"]
    Services["设置、主题、浏览器、股票档案 等服务"]
  end
  subgraph Host["Agent Host 进程"]
    HostMethods["HOST_METHODS 方法"]
  end
  Page --> Api
  Api --> IpcLib
  IpcLib -->|"ipcRenderer.invoke / send"| IpcRegistry
  IpcRegistry --> Services
  IpcRegistry -->|"webContents.send 推送事件"| IpcLib
  Api -->|"MessagePort - Port RPC 另章"| HostMethods
```

**图表源码**
- [src/shared/ipc.ts:270-838](file://src/shared/ipc.ts#L270-L838)
- [src/preload/index.ts:1-18](file://src/preload/index.ts#L1-L18)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)

**本节源码**
- [src/shared/ipc.ts:1-62](file://src/shared/ipc.ts#L1-L62)
- [src/preload/index.ts:420-432](file://src/preload/index.ts#L420-L432)

## 核心组成部分

文件内容自上而下分为四层，阅读时建议按此顺序：

| 层次 | 内容 | 约略位置 |
| --- | --- | --- |
| 第一层 | 应用级类型与若干事件载荷（`AppInfo`、`ActionReport`、`DefaultBrowser`、`SiteIconEvent`、`LoginItemStatus`、`UnsavedFile`、`QuitRequest`、`RunningWork`、`AllowedSites`、`AppCommand`、`ArtifactOpenResult`、`Artifact*Event`、`ArtifactPngPage`、`ForwardedKey`、`PageRect`） | [src/shared/ipc.ts:64-268](file://src/shared/ipc.ts#L64-L268) |
| 第二层 | `IpcInvokeContract` 与三个类型工具 | [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698) |
| 第三层 | `IpcEventContract`、`IpcSendContract`、`HostResetEvent`、`PreloadEventContract` | [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838) |
| 第四层 | `KettuApi`：`window.kettu` 的完整形状 | [src/shared/ipc.ts:730-1182](file://src/shared/ipc.ts#L730-L1182) |

**本节源码**
- [src/shared/ipc.ts:64-268](file://src/shared/ipc.ts#L64-L268)
- [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698)
- [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838)
- [src/shared/ipc.ts:730-1182](file://src/shared/ipc.ts#L730-L1182)

## 架构总览

一次 `invoke` 调用的完整链路，包含了本文件定义的契约、预加载的错误规范化、以及主进程的三道闸门：

```mermaid
sequenceDiagram
  participant Page as "页面"
  participant Bridge as "window.kettu 命名空间"
  participant Preload as "preload/ipc.ts"
  participant Main as "main/ipc.ts handle"
  participant Service as "领域服务"
  Page->>Bridge: 调用命名空间方法
  Bridge->>Preload: 通道名与参数
  Preload->>Main: ipcRenderer.invoke
  Main->>Main: whenSettled 等待子框架提交
  Main->>Main: isTrusted 与 mayUse 判定
  Main->>Main: 参数个数校验与逐参数运行时校验
  Main->>Service: 执行领域逻辑
  Service-->>Main: 结果或抛出错误
  Main-->>Preload: 结果或 Electron 包装后的错误
  Preload->>Preload: 剥离 remote method 前缀
  Preload-->>Bridge: 结果或仅含 message 的错误
  Bridge-->>Page: Promise 结算
```

**图表源码**
- [src/preload/ipc.ts:13-51](file://src/preload/ipc.ts#L13-L51)
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)

## 详细组件分析

### 四类契约与聚合命名空间

`ipc.ts` 用四个接口把通信方向切得干干净净，再加一个 `KettuApi` 把「页面看到的形状」聚合起来。

| 契约 | 数据方向 | 语义 | 配套类型工具 |
| --- | --- | --- | --- |
| `IpcInvokeContract` | Renderer → Main → Renderer | 一问一答。每个键的值为 `{ args: [...], result: T }`，`args` 是**元组**而不是数组，从而保留每个参数的名字与类型 | `IpcInvokeChannel = keyof IpcInvokeContract`、`IpcInvokeArgs<C>`、`IpcInvokeResult<C>` |
| `IpcEventContract` | Main → Renderer | 主进程主动推送的状态或通知，单向、无返回值 | `IpcEventChannel = keyof IpcEventContract` |
| `IpcSendContract` | Renderer → Main | 单向发送，不等答复，因此没有 `result`，值就是参数元组本身 | 直接以 `keyof IpcSendContract` 约束 |
| `PreloadEventContract` | Main → Preload | 只到预加载脚本、**永不下发给页面**的两条内部通道 | 无公开工具，仅供 `preload/ipc.ts` 内部使用 |
| `KettuApi` | Preload → Renderer | `window.kettu` 的完整形状：标量属性 + 方法 + 订阅方法 + 三个 Port RPC 命名空间 | — |

元组写法带来一个容易忽视但很有价值的约束：`IpcInvokeArgs<C>` 展开后正好是 `invoke(channel, ...args)` 的可变参数列表，所以预加载里的转发函数**只要参数顺序错位、多传或漏传，编译期就会报错**。`IpcInvokeResult<C>` 同理约束返回值。

`KettuApi` 顶部的标量成员也值得单列：

| 成员 | 含义 |
| --- | --- |
| `platform: Platform` | 页面所在设备的系统，决定快捷键修饰键，来自 [src/shared/platform.ts](file://src/shared/platform.ts) |
| `client: 'desktop' \| 'web'` | 桌面窗口还是浏览器中的 Web 客户端（后者没有主进程），桌面预加载固定写 `'desktop'` |
| `hosted?`、`relayPage?`、`clientVersion?` | 类型层面为其他客户端形态预留的可选标记，桌面端不设置 |
| `hostPlatform(): Platform` | 页面所展示路径所属主机的系统；桌面端与 `platform` 相同 |
| `systemLocale: Locale` | 由系统语言挑选的界面语言，类型来自 [src/shared/locale.ts](file://src/shared/locale.ts) |

`KettuApi` 中还有一批**可选成员**（`genui?`、`setPageVisibility?`、`syncColorMode?`、`onFullScreen?`、`onWindowFocus?`），它们表达的是「不同客户端/平台可能不提供」。桌面预加载会全部实现，渲染进程因此应当在调用处做存在性判断，而不是假设 `window.kettu.genui` 必然存在。

**本节源码**
- [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698)
- [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838)
- [src/shared/ipc.ts:730-760](file://src/shared/ipc.ts#L730-L760)

### 通道命名约定与领域分组

通道名统一采用 **`domain:verb`**（领域前缀 + 动作），动作用 kebab-case；需要修饰时写成 `domain:verb-noun`（如 `browser:set-devtools`、`native-plugins:set-enabled`）。前缀的领域划分大致对应 `KettuApi` 的命名空间，但**并不一一同名**，这一点必须记住：

| 通道前缀（kebab-case） | `window.kettu` 命名空间（camelCase） | 说明 |
| --- | --- | --- |
| `dialog:` | `dialogs` | 通道单数、命名空间复数 |
| `login-item:` | `loginItem` | 连字符 ↔ 驼峰 |
| `native-plugins:` | `nativePlugins` | 连字符 ↔ 驼峰 |
| `sign-ins:` | `signIns` | 连字符 ↔ 驼峰 |
| `artifact:` / `genui:` | `artifacts` / `genui` | 通道单数、聚合命名空间复数 |
| `attachments:pick` 不存在 | `attachments.pick` | 实际映射到 `dialog:add-attachments` |

按领域列出代表性通道：

| 领域 | 代表性通道 | 参数 → 结果 | 类别 |
| --- | --- | --- | --- |
| 股票档案 `ashare-stocks:` | `ashare-stocks:get-root` | `[]` → `StocksRootInfo`（工作区根目录信息） | invoke |
| | `ashare-stocks:choose-root` | `[]` → `ChooseStocksRootResult \| null`（取消为 null） | invoke（原生对话框） |
| | `ashare-stocks:scan-root` | `[]` → `DiscoveredStockProject[]` | invoke |
| | `ashare-stocks:ensure-market` | `[]` → `CreateStockProjectResult` | invoke |
| | `ashare-stocks:create` | `[input]` → `CreateStockProjectResult` | invoke |
| | `ashare-stocks:read-meta-batch` | `[paths]` → `Record<string, StockProjectMeta>` | invoke（批量） |
| | `ashare-stocks:update-meta` | `[projectPath, patch]` → `StockProjectMeta` | invoke |
| | `ashare-stocks:set-sector-pinned` | `[sector, pinned]` → `string[]`（置顶后的板块列表） | invoke |
| | `ashare-stocks:add-custom-sector` / `remove-custom-sector` | `[sector]` → `string[]`（自定义板块） | invoke |
| | `ashare-stocks:read-plan-batch` / `write-plan` / `delete-plan` / `undo-plan` | `[paths]` / `[projectPath, input]` / `[projectPath]` / `[undoId]` → `StockTradePlan` 系列（交易预案） | invoke |
| | `ashare-stocks:read-thesis-batch` / `write-thesis` / `delete-thesis` / `undo-thesis` | → `StockThesis` 系列（研究论点） | invoke |
| | `ashare-stocks:sync-chat` | `[input]` → `string`（把会话内容同步进股票档案） | invoke |
| | `ashare-stocks:undo-role` | `[undoId]` → `StockProjectMeta` | invoke |
| | `ashare-stocks:lookup-code` | `[code]` → `StockLookupResult \| null` | invoke |
| | `ashare-stocks:changed` | 载荷 `AshareStocksChangeEvent` | **事件** |
| 应用 `app:` | `app:get-info` | `[]` → `AppInfo` | invoke |
| | `app:default-browser` | `[]` → `DefaultBrowser` | invoke |
| | `app:capture-rect` | `[rect]` → `Uint8Array \| null` | invoke（截图字节） |
| | `app:respond-quit` | `[id, answer]` → `void`（`answer` 可为 `'background'` / `'when-idle'`） | invoke |
| | `app:command` / `app:attention` / `app:shortcut` | `AppCommand` / `AttentionNotice` / `ForwardedKey` | **事件** |
| | `app:confirm-quit` / `app:confirm-quit-resolved` | `QuitRequest` / `number` | **事件** |
| | `app:set-unsaved` / `app:page-visibility` / `app:close-window` / `app:quit-shortcut` | 单向 | **send** |
| 设置 `settings:` | `settings:get` / `settings:update` | `[]` → `SettingsFile` / `[patch]` → `SettingsFile` | invoke |
| | `settings:add-agent` / `rename-agent` / `set-agent-color` / `set-agent-shared-config` / `remove-agent` | 多参数 → `AgentId` 或 `void` | invoke |
| | `settings:changed` | `SettingsFile` | **事件** |
| 主题 `themes:` | `themes:get` / `install` / `replace` / `remove` / `export` / `reveal` / `catalog` / `install-catalog` | 见契约；`install` 可能返回冲突令牌供 `replace` 使用 | invoke |
| | `themes:changed` | `ThemesState` | **事件** |
| 头像 `avatars:` | `avatars:load` | `[url]` → `string \| null`（`data:` URL） | invoke |
| 对话框 `dialog:` | `dialog:open-project` / `choose-scratch-root` / `choose-repository` / `choose-agent-binary` / `choose-agent-folder` / `choose-mcpb-file` | 返回路径或 `null` | invoke |
| | `dialog:export-conversation` / `export-usage` / `export-bot` | 返回写入路径或 `false`（用户取消） | invoke |
| | `dialog:add-attachments` | `[kind, defaultPath]` → `GrantedAttachment[]` | invoke |
| 附件 `attachments:` | `attachments:grant` | `[paths]` → `(GrantedAttachment \| null)[]` | invoke |
| | `attachments:clipboard-files` | `[pastedPath]` → `GrantedAttachment[] \| null` | invoke |
| 诊断/调试 `diagnostics:` `debug:` | `diagnostics:clear-verbose`、`debug:get`、`debug:restart` | 返回 `void` / `DebugStatus` | invoke |
| | `diagnostics:actions`（`ActionReport[]`）、`perf:interactive` | 单向 | **send** |
| | `debug:changed` | `DebugStatus` | **事件** |
| 系统外壳 `shell:` | `shell:show-data-folder` / `show-item` / `open-file` | `[path]` 必须是绝对路径 | invoke |
| 编辑器 `editors:` | `editors:list` / `open` / `choose` | → `EditorList` / `void` / `EditorApp \| null` | invoke |
| 媒体 `media:` | `media:copy-image` / `save-as` / `reveal` / `open-external` | `[source]` / `[url]` | invoke |
| 通知 `notifications:` | `test` / `preview-sound` | → `boolean` | invoke |
| 刘海岛 `island:` | `island:status` / `island:retry` | → `IslandState` / `void` | invoke |
| | `island:changed` | `IslandState` | **事件** |
| 原生插件 `native-plugins:` | `list` / `install` / `uninstall` / `set-enabled` / `check-updates` / `update` / `rollback` / `restart` | → `NativePluginRecord` 或列表 | invoke |
| | `native-plugins:changed` | `NativePluginsSnapshot` | **事件** |
| 制品 `artifact:` | `open` / `close` / `thumbnail` / `part-thumbnail` / `open-external` / `reveal` / `export` / `export-as` / `import` / `png` / `page-image` | 见契约；取消类用 `false` 而非抛错 | invoke |
| | `artifact:blocked` / `stopped` / `frame-failed` / `navigated` / `selected` / `page-error` | 六种页面事件载荷 | **事件** |
| GenUI `genui:` | `open-frame` / `close-frame` | `[html]` → URL / `[url]` → `void` | invoke |
| 市场 `marketplace:` | `set-keys` / `set-agent-env` | → `MarketKeyState` / `void` | invoke |
| 浏览器 `browser:` | `show` / `hide` / `close` / `new-tab` / `select-tab` / `close-tab` / `revoke-tab` / `navigate` / `open-link` / `back` / `forward` / `reload` / `stop` / `open-external` | 绝大多数 `[sessionId]` 起步 | invoke |
| | `bounds` / `page-size` / `set-annotate` / `find` / `stop-find` / `focus-page` / `set-devtools` / `devtools-bounds` | 几何、搜索与调试面板 | invoke |
| | `console-errors` / `clear-console-errors` / `freeze` / `thaw` / `capture` / `take-over` / `hand-back` / `release-takeover` / `answer-ask` / `answer-origin` | 控制权与快照 | invoke |
| | `allowed-sites` / `remove-allowed-site` / `clear-data` / `site-icons` / `load-site-icon` / `site-opened` | 站点策略与图标 | invoke |
| | `external-status` / `external-test` / `external-disconnect` / `external-session-state` / `set-session-engine` / `external-*` 系列 | 外部 Chrome 自动连接 | invoke |
| | `browser:state` / `external-state` / `opened` / `annotated` / `find-result` / `console-errors` / `site-icon` / `external-notice` | 状态与进度 | **事件** |
| | `browser:sessions` / `browser:active-session` | 单向同步 | **send** |
| 登录态搬运 `sign-ins:` | `sources` / `sites` / `bring` / `cancel` / `brought` / `remove` / `offer` | → `SignInSource[]` / `SignInSite[]` / `SignInResult` 等 | invoke |
| | `sign-ins:changed` | `BroughtSite[]` | **事件** |
| 全盘访问 `file-access:` | `status` / `open-settings` / `start-app-drag` | → `FileAccessStatus` / `void` / `boolean` | invoke |
| 托盘面板 `tray:` | `tray:switch` / `save-widgets` / `limits-due` | → `void` / `string[]` | invoke（**仅面板**） |
| | `tray:open` / `quit` / `hide` / `resize` | 单向 | **send**（**仅面板**） |
| | `tray:shown` / `tray:hidden` | `null` 载荷，纯信号 | **事件** |
| Agent Host `agent-host:` | `agent-host:restart` | `[]` → `void` | invoke |
| | `agent-host:connect` | 单向，请求 Main 下发端口 | **send** |
| | `agent-host:port` / `agent-host:reset` | Preload 专属 | **预加载事件** |

关于「哪些是长事件通道、哪些走 invoke」，可以提炼成三条判据：

1. **需要回答的走 invoke**：任何要拿返回值、要感知失败、要等待落盘的操作。
2. **只要“告诉 Main 一声”的走 send**：可见性上报、未保存清单、性能打点、浏览器会话集合同步、托盘面板的显示/隐藏/改高。
3. **Main 主动告知的走事件**：状态快照（`settings:changed`、`themes:changed`、`island:changed`、`browser:state`、`native-plugins:changed`）、进度（`browser:find-result`）、用户动作（`app:command`、`app:shortcut`、`browser:annotated`）、以及生命周期信号（`tray:shown` / `tray:hidden`）。

一个值得单独讲的完整回合是「退出确认」，它把四种契约都用上了：Main 推 `app:confirm-quit`（事件，带 `QuitRequest`）→ 页面用 `app:respond-quit`（invoke，带 `id` 与答案）→ 页面缺席时预加载替它发 `app:confirm-quit-unhandled`（send）→ Main 再推 `app:confirm-quit-resolved`（事件）关闭对话框。`id` 贯穿始终，正是防止「回答串了窗口」的关键。

**本节源码**
- [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698)
- [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838)
- [src/preload/index.ts:16-40](file://src/preload/index.ts#L16-L40)

### Preload：窄接口与零泄漏

预加载脚本的职责被压到极小：**只把 `KettuApi` 的一个对象字面量挂到 `window.kettu`，绝不把 `ipcRenderer`、`process`、`webUtils` 或任何 Node 模块交给页面**。

| 关注点 | 做法 | 证据 |
| --- | --- | --- |
| 唯一出口 | 文件末尾一次 `contextBridge.exposeInMainWorld('kettu', api)` | [src/preload/index.ts:432](file://src/preload/index.ts#L432) |
| 类型收口 | `const api: KettuApi = { ... }`，形状与共享契约逐项对应 | [src/preload/index.ts:102-420](file://src/preload/index.ts#L102-L420) |
| 通道调用 | 全部经由本目录的 `invoke` / `send` / `subscribe` 三个泛型包装，页面永远看不到通道名之外的 Electron 对象 | [src/preload/ipc.ts:13-51](file://src/preload/ipc.ts#L13-L51) |
| 文件路径 | 丢弃/粘贴的文件靠 `webUtils.getPathForFile` 在预加载内取路径，页面只能提交 `File`，**无法自造路径** | [src/preload/index.ts:84-99](file://src/preload/index.ts#L84-L99) |
| 系统语言 | 从启动参数 `--kettu-system-locale=` 读取，不在页面侧暴露 `process.argv` | [src/preload/index.ts:62-70](file://src/preload/index.ts#L62-L70) |
| 平台 | `platform` 直接取 `process.platform`，`client` 固定 `'desktop'` | [src/preload/index.ts:103-106](file://src/preload/index.ts#L103-L106) |
| 事件订阅 | 每个通道只有一个 `ipcRenderer.on`，向 `Set` 里的多个监听者扇出 | [src/preload/ipc.ts:30-51](file://src/preload/ipc.ts#L30-L51) |
| 订阅清理 | 每个 `onXxx` 返回 `unsubscribe` 函数 | [src/preload/ipc.ts:45-51](file://src/preload/ipc.ts#L45-L51) |

几个「手工特判」的事件值得注意，它们的存在正是为了解决「事件早于订阅」：

| 事件 | 特判方式 | 结果 |
| --- | --- | --- |
| `app:confirm-quit` | 自己维护 `quitListeners`，无人监听时回发 `app:confirm-quit-unhandled` | Main 改用原生对话框，不会永远等待 |
| `app:command` | 无人监听时按最多 9 条排队，首个订阅者注册时立即补发 | 通知/菜单触发的命令不会丢 |
| `window:fullscreen` | 缓存 `lastFullScreen`，新订阅者立即收到一次 | 避免 `did-finish-load` 早于订阅导致初始态缺失 |
| `window:focus` | 同上，缓存 `lastFocused` | 新订阅者立即拿到当前焦点态 |

其余事件没有缓存——这是有意的：它们都是「状态快照」，页面挂载时应当用对应的 `invoke` 主动拉一次基线，而不是指望重放。

**本节源码**
- [src/preload/index.ts:1-130](file://src/preload/index.ts#L1-L130)
- [src/preload/index.ts:130-432](file://src/preload/index.ts#L130-L432)
- [src/preload/ipc.ts:1-81](file://src/preload/ipc.ts#L1-L81)

### Main：注册、校验与托盘面板限制

主进程把「谁能调、调什么、参数对不对」拆成三层，全部集中在 `src/main/ipc.ts` 的入口辅助函数里。

#### 第一层：发送者可信度

`isTrusted(event)` 同时要求六个条件成立：

| 条件 | 作用 |
| --- | --- |
| `event.senderFrame !== null` | 必须有具体框架 |
| `frame === event.sender.mainFrame` | **只允许主框架**，子框架（含制品页、GenUI 页）一律不允许直接调 Main |
| `!isOverlay(event.sender)` | 覆盖层窗口不允许 |
| `isRendererUrl(frame.url)` | 地址必须是应用自己的页面 |
| `!isRevoked(event.sender)` | 被撤销访问权的窗口（Host 重置后）不允许，直到重载 |
| `BrowserWindow.fromWebContents(event.sender) !== null` | 窗口必须仍然存在 |

`whenSettled(event, run)` 在其上再加一层时序保护：若该页面还有子框架未提交，则先等提交完成再判定，从而避免「导航中途的窗口」在旧地址与新的框架状态之间钻空子。被挂起的调用与消息仍按到达顺序执行。

#### 第二层：通道白名单（托盘面板）

`mayUse(event, channel)` 先排除覆盖层与 DevTools 内容，然后判断发送者是否为托盘面板（`isPanel(sender)` 或页面路由为 `tray`）。普通窗口可用全部通道；**面板只能用 `PANEL_CHANNELS` 里列出的少量通道**：

`settings:get`、`themes:get`、`island:status`、`agent-host:connect`、`agent-host:restart`、`tray:open`、`tray:quit`、`tray:hide`、`tray:resize`、`tray:switch`、`tray:save-widgets`、`tray:limits-due`。

“面板只有这些”被**同时**落实在两处：面板自己的预加载不暴露别的接口，并且 Main 无论如何都会拒绝其余通道——所以即使面板页面被改坏或伪造消息，也越不过这一层。判断依据刻意取自「窗口归属 + 页面路由」而不是页面自报身份，因为页面可以用 `history.pushState` 改地址。

#### 第三层：参数个数与运行时校验

`handle(channel, arity, handler)` 注册每条 invoke 通道，并在调用处理器前依次完成：可信判定 → 面板白名单 → **参数个数严格相等** → 记录 `log.debug(channel)` → 以 `{ window, event }` 作为 `Caller` 交给处理器。`on(channel, handler)` 用于 send 通道，做前两项判定，失败只记 `log.warn`（单向消息无法回话）。

参数个数校验是「元组契约」在运行时的投影：**可选参数必须在预加载里先归一化**，不能靠“少传一个”来表达缺省。预加载确实逐处这样做了：`sheet ?? null`、`options ?? null`、`defaultPath = null`、`check-updates` 的 `id ?? null`。

真正的类型安全来自一串显式校验函数，它们只接受 `unknown`：

| 校验器 | 适用 | 规则要点 |
| --- | --- | --- |
| `sessionId` | 所有浏览器通道的会话号 | 非空字符串、≤ 256 字符、不含 `\0` |
| `browserTabId` | 内建浏览器标签 | 必须匹配 Main 自己命名的 `t…` 形式 |
| `externalTargetId` / `externalInstanceId` | 外部 Chrome 目标与扩展实例 | 限定字符集与长度 |
| `browserUrl` | 导航类参数 | 先 `new URL` 解析，再限定 `http:` / `https:`，≤ 8192 字符 |
| `browserBounds` | 页面矩形 | 五个有限数字、0–100000、四舍五入 |
| `browserFindText` / `browserFindOptions` / `browserDevToolsMode` | 页内搜索与 DevTools | 与共享常量/类型守卫对齐 |
| `pageRect` | `app:capture-rect` | 四个有限数字，宽高至少 1 |
| `browserOrigin` / `originRequestId` / `originDecision` | 站点授权 | 必须是与 `originOf` 结果相同的「协议+主机+端口」，请求号为正整数，答案限定三种 |
| `absolutePath` | `shell:*` | ≤ 4096 字符、不含 `\0`、必须绝对路径 |
| `controlAgent` | 浏览器面板上的「身位」药丸 | 校验 agent id、名字长度、颜色 |
| `harnessId` | 新增/选择 agent | 必须是已知 harness |
| `parseCreateStockProjectInput`、`parseStockTradePlanInput`、`parseUpdateStockProjectPatch`、`parseSyncStockChatInput`、`stockPathArg`、`stockPathsArg` | 股票档案、交易预案、研究论点、会话同步 | 股票档案类参数由专用解析函数与路径校验器处理，而不是裸传字符串 |

最后一条尤其重要：股票档案的读写发生在**用户工作区根目录**，路径与输入结构都来自页面，必须逐个字段解析。这些解析器集中在 [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)，共享侧的结构定义在 [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)。

「拒绝未登记通道」由 Electron 自身兜底：`ipcMain.handle` 只为显式注册的通道建立处理器，未注册的通道没有处理器可执行；而**已注册但不在 `PANEL_CHANNELS` 中的通道**，则由 `mayUse` 拒绝。

```mermaid
flowchart TD
  Call["invoke 通道到达"] --> Settled{"有子框架待提交"}
  Settled -->|"是"| Wait["等待提交完成"]
  Settled -->|"否"| Trusted{"isTrusted"}
  Wait --> Trusted
  Trusted -->|"否"| Reject["抛出 Rejected 错误"]
  Trusted -->|"是"| Panel{"发送者是托盘面板"}
  Panel -->|"是"| Allowed{"通道在 PANEL_CHANNELS"}
  Allowed -->|"否"| Reject
  Allowed -->|"是"| Arity{"参数个数严格相等"}
  Panel -->|"否"| Arity
  Arity -->|"否"| ArgError["抛出参数个数错误"]
  Arity -->|"是"| Validate["逐参数运行时校验"]
  Validate -->|"失败"| Throw["抛出字段级错误"]
  Validate -->|"通过"| Run["执行处理器"]
```

**图表源码**
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)
- [src/main/ipc.ts:233-440](file://src/main/ipc.ts#L233-L440)

**本节源码**
- [src/main/ipc.ts:1-140](file://src/main/ipc.ts#L1-L140)
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)
- [src/main/ipc.ts:233-440](file://src/main/ipc.ts#L233-L440)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)

### 错误语义、超时、取消与清理

#### invoke 抛错如何序列化

Electron 会把主进程的异常改写成形如 `Error invoking remote method 'x': Error: 原文` 的字符串。预加载的 `invoke` 用一条正则把包装前缀剥掉，再以 `new Error(原文, { cause })` 重新抛出：

- 渲染进程拿到的 `error.message` **就是 Main 写的那句话**（例如 `Rejected "browser:navigate" call from untrusted sender`、`A browser URL must be http or https`），便于直接展示或写日志；
- 原始错误对象只保留在 `cause` 里，**自定义错误类、附加字段、原始堆栈都到不了页面**；
- 因此凡是「可预期的失败」，契约选择用**结果类型表达**而不是抛错：`ArtifactOpenResult` 的 `{ failed: 'not_found' | 'unavailable' | 'preview_only' }`、主题安装返回的冲突令牌、各导出通道返回 `false` 表示用户取消、`* | null` 表示「没有」。

这条分工必须遵守：**可预期 → 结果；不可预期/越权 → 抛错**。

#### 超时与取消

`ipcRenderer.invoke` 本身**没有内置超时**，预加载的 `invoke` 也没有加计时器。这不是遗漏，而是分层的结果：

- 与 Main 的交互几乎都是本地操作（读写文件、开对话框、调原生接口），超时判断交给具体业务更准确；
- 真正需要「限时」的是与 Agent Host 的 long-running 请求，那部分由 `PortClient` 承担——预加载构造它时传入了 `limitMs: hostRequestLimit`（定义在 [src/shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)）并把 `lazy` 设为 `false`，属于《Port RPC》一章的范围；
- 用户可见的「取消」以**显式通道**暴露，而不是中断 Promise：登录态搬运有 `sign-ins:cancel`（说明是等待钥匙串的那一步），退出流程有 `app:respond-quit` 的 `'background'` / `'when-idle'` 两种答案。

#### 订阅清理

`subscribe(channel)` 的返回值是 `(listener) => unsubscribe`。实现上：

- 每个通道只调用一次 `ipcRenderer.on`，避免页面反复订阅触发 Node 的监听器数量告警；
- 监听者放在 `Set` 中，`unsubscribe` 就是 `delete`；
- 单个监听者抛错会被捕获并 `console.error`，**不会影响同通道的其他监听者**，也不会把异常抛回 Electron 的事件循环。

### 窗口销毁、重载与访问撤销

| 场景 | 契约层面的表现 | 依据 |
| --- | --- | --- |
| 窗口已销毁 | `isTrusted` 中 `BrowserWindow.fromWebContents(...) === null` 使所有调用被拒 | [src/main/ipc.ts:141-154](file://src/main/ipc.ts#L141-L154) |
| 页面导航中子框架未就绪 | `whenSettled` 挂起调用，待提交完成后再判定 | [src/main/ipc.ts:160-168](file://src/main/ipc.ts#L160-L168) |
| Host 崩溃并被 Main 撤销 IPC | `HostResetEvent.revoked` 为真，窗口在重载前所有调用均被拒 | [src/shared/ipc.ts:822-838](file://src/shared/ipc.ts#L822-L838) |
| 窗口重载 | 预加载重新执行，`ipcRenderer.on` 重新登记；`app:command` 的排队与 `window:fullscreen`/`window:focus` 的缓存也随预加载重置 | [src/preload/index.ts:26-60](file://src/preload/index.ts#L26-L60) |
| Host 崩溃但未撤销 | `agent-host:reset` 让 `PortClient` 重建连接，页面逻辑不需要关心 IPC 层 | [src/preload/ipc.ts:55-81](file://src/preload/ipc.ts#L55-L81) |

#### 事件通道不得承载方法结果

这是本契约最容易破的一条规矩，判定标准很简单：**如果一个载荷是为了回答某个请求而存在，它就应该作为 `invoke` 的 `result` 返回，而不是用事件回传。**

文件中的正面样板：

- `browser:find` 通过 invoke 返回 Electron 的请求号，`browser:find-result` 只推送「进度/清除」这类多次发生的通知；
- `settings:update` 直接返回新的 `SettingsFile`，`settings:changed` 只用于告知**其他**订阅方；
- `browser:external-share-tab` 用 invoke 返回新的 `ExternalBrowserSessionState`，`browser:external-state` 只做持续同步。

事件通道用事件回传结果会带来三个具体问题：无法把结果与请求配对（尤其同一通道并发）、没有失败语义、页面刷新后结果彻底丢失。

**本节源码**
- [src/preload/ipc.ts:13-81](file://src/preload/ipc.ts#L13-L81)
- [src/preload/index.ts:12-18](file://src/preload/index.ts#L12-L18)
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)
- [src/shared/ipc.ts:822-838](file://src/shared/ipc.ts#L822-L838)

### 应用级类型与领域归属

`ipc.ts` 既是契约，也顺带定义了一批**没有更自然归属地**的应用级类型。判断规则是：跨进程、跨领域、且描述「整个应用/窗口」的概念放这里；描述单一领域实体的类型放领域文件，此处只 `import type`。

#### 定义在 ipc.ts 的应用级类型

| 类型 | 含义 | 关键字段 |
| --- | --- | --- |
| `AppInfo` | 应用标识与运行信息，用于「关于」与缺陷报告 | `name`、`version`、`system`、`userDataPath`、可选 `logsPath`、`isPackaged` |
| `ActionReport` | 写入操作日志的「用户做了什么」，只含 id、计数、开关，**不是正文** | `at`、`name`、可选 `data`（仅原始值） |
| `DefaultBrowser` | 系统默认浏览器名称与 PNG 图标，未知为 null | `name`、`icon` |
| `SiteIconMap` / `SiteIconEvent` | 站点图标映射与增量变更（`set` / `removed` / `cleared` / `link`） | `origin`、`icon` |
| `LoginItemStatus` | 能否注册登录项，以及 macOS 是否需要用户批准 | `available`、`requiresApproval` |
| `UnsavedFile` | 文件面板中仍有未保存编辑的文件，按项目与相对路径标识 | `projectPath`、`path` |
| `QuitRequest` | Main 请求窗口确认退出/更新重启/关闭时携带的全部上下文 | `id`、`reason`（`quit`/`update`/`restart`/`close`）、`sessions`、`terminals`、`unsaved`、`keepRunning`、`whenIdle` |
| `RunningWork` | 一次重启会中断哪些工作，供更新对话框展示；可选 `systemdCgroupKill` 说明 Linux 服务下的额外终止 | `sessions`、`terminals` |
| `AllowedSites` | 某项目永久允许 agent 打开的来源，供设置页展示 | `projectPath`、`origins` |
| `AppCommand` | Main 发给页面的命令联合类型（菜单、通知、快捷键） | `open-project`、`open-settings`、`open-session`、`go-back`、`quit-hint`、`close`、`window-hidden` 等 |
| `ArtifactOpenResult` | 打开制品帧的结果：URL 或三种失败原因 | `url` / `failed` |
| `ArtifactBlockedEvent` / `StoppedEvent` / `FrameFailedEvent` / `NavigatedEvent` / `SelectedEvent` / `PageErrorEvent` | 制品页面的六类事件载荷 | `origin`、`url`、`status`、`message`、`reload` |
| `ArtifactPngPage` | 制品页面中「一页」的定位与尺寸 | `page`、`width`、`height` |
| `ForwardedKey` | 制品帧内按下、由 Main 转发的应用快捷键 | `key`、`code`、修饰键、可选 `repeat`、`browserSession` |
| `PageRect` | 页面坐标系下的矩形 | `x`、`y`、`width`、`height` |
| `HostResetEvent` | Host 重置载荷，`failed` 与可选 `revoked` | 见上 |
| `AddAgentOptions` | 新增 agent 时的可选配置 | `sharedConfig` |

`AppCommand` 的联合分支值得单独看一眼，因为它记录了「菜单/通知能对页面做什么」的完整清单：新建会话、打开设置（可带 section 与 row）、移除设备、确认调试重启、切换侧栏、打开会话/概览请求/任务/例行任务/用量/制品/市场/更新、前进后退、显示历史、退出提示倒计时、关闭（可指定浏览器）、窗口隐藏/恢复。这类命令全部是**通知性质**，没有返回值，正好落在事件契约里。

#### 归属到领域文件的类型

| 类型 | 归属文件 |
| --- | --- |
| `BusySession`、`BusyTerminal` | [src/shared/host-control.ts](file://src/shared/host-control.ts)（被 `QuitRequest`、`RunningWork` 引用） |
| `AttentionNotice` | [src/shared/attention.ts](file://src/shared/attention.ts) |
| `SettingsFile`、`SettingsPatch`、`AgentColor` | [src/shared/settings.ts](file://src/shared/settings.ts) |
| `Locale` | [src/shared/locale.ts](file://src/shared/locale.ts) |
| `Platform` | [src/shared/platform.ts](file://src/shared/platform.ts) |
| `AgentId`、`HarnessId` | [src/shared/thread.ts](file://src/shared/thread.ts) |
| `ControlAgent`、`ControlOutcome` | [src/shared/control.ts](file://src/shared/control.ts) |
| `DebugStatus` | [src/shared/debug.ts](file://src/shared/debug.ts) |
| `EditorApp`、`EditorList` | [src/shared/editors.ts](file://src/shared/editors.ts) |
| `FileAccessStatus` | [src/shared/file-access.ts](file://src/shared/file-access.ts) |
| `IslandState` | [src/shared/island.ts](file://src/shared/island.ts) |
| `MarketKeysPatch`、`MarketKeyState` | [src/shared/marketplace.ts](file://src/shared/marketplace.ts) |
| `CarriedMedia` | [src/shared/media.ts](file://src/shared/media.ts) |
| `NotificationSoundPreset` | [src/shared/notification-sounds.ts](file://src/shared/notification-sounds.ts) |
| `GrantedAttachment` | [src/shared/attachments.ts](file://src/shared/attachments.ts) |
| `NativePluginId`、`NativePluginRecord`、`NativePluginsSnapshot` | [src/shared/native-plugins.ts](file://src/shared/native-plugins.ts) |
| `BroughtSite`、`SignInChoice`、`SignInOffer`、`SignInRequest`、`SignInResult`、`SignInSite`、`SignInSource` | [src/shared/signins.ts](file://src/shared/signins.ts) |
| `TraySwitch`、`TraySwitchAction`、`TrayTarget`、`TrayWidgetItem` | [src/shared/tray.ts](file://src/shared/tray.ts) |
| `ArtifactImportKind`、`ArtifactImportResult`、`ThumbnailPage`、`ThumbnailPart` | [src/shared/artifacts.ts](file://src/shared/artifacts.ts) |
| `ArtifactExportFormat` | [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts) |
| `PageErrorMessage`、`SelectMessage` | [src/shared/artifact-runtime/page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts) |
| `AgentsApi` | [src/shared/agent-host.ts](file://src/shared/agent-host.ts) |
| `ProvidersApi` | [src/shared/providers.ts](file://src/shared/providers.ts) |
| `AgentProvidersApi` | [src/shared/agent-providers.ts](file://src/shared/agent-providers.ts) |
| 股票档案、板块、交易预案、研究论点相关输入/结果 | [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts) |

#### 三组「看起来像应用级、其实是领域级」的类型

- **制品页面事件**：`ArtifactBlockedEvent` 等虽然定义在 `ipc.ts`，但它们描述的是「制品帧的异常」，只服务 `artifact:*` 事件通道；真正与制品业务模型有关的类型（导入种类、缩略图分片、导出格式、页面消息）都在 [src/shared/artifacts.ts](file://src/shared/artifacts.ts)、[src/shared/artifact-types.ts](file://src/shared/artifact-types.ts) 与 [src/shared/artifact-runtime/page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts)。
- **SignIn 类型**：`sign-ins:*` 通道的所有载荷都从 [src/shared/signins.ts](file://src/shared/signins.ts) 引入；`ipc.ts` 只负责把它们组合成参数与返回值。
- **Tray 类型**：`tray:switch` 的两个参数、`tray:save-widgets` 的控件数组、`tray:open` 的目标，全部来自 [src/shared/tray.ts](file://src/shared/tray.ts)；面板专属的通道限制则写在 `main/ipc.ts` 的白名单里。

渲染进程消费这些类型的典型入口是股票相关功能与状态仓库，例如 [src/renderer/src/features/ashare/](file://src/renderer/src/features/ashare/) 与 [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)；它们只依赖 `window.kettu` 与共享类型，不直接接触 Electron。

**本节源码**
- [src/shared/ipc.ts:64-268](file://src/shared/ipc.ts#L64-L268)
- [src/shared/ipc.ts:1-62](file://src/shared/ipc.ts#L1-L62)
- [src/shared/ipc.ts:730-1182](file://src/shared/ipc.ts#L730-L1182)

### 完整示例：新增一个 invoke 通道

下面以「新增一个 invoke 通道」为例走完全流程。示例通道名 `example:roundtrip` 仅用于说明，仓库中并不存在；真实实现请对照同类通道（如 `avatars:load`、`editors:open`）的写法。

```mermaid
flowchart LR
  A["1 共享契约 IpcInvokeContract"] --> B["2 main/ipc.ts 注册并校验"]
  B --> C["3 面板是否需要授权"]
  C --> D["4 preload 暴露 invoke"]
  D --> E["5 KettuApi 与全局声明"]
  E --> F["6 renderer 调用"]
  F --> G["7 主进程测试"]
```

**图表源码**
- [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698)
- [src/main/ipc.ts:203-231](file://src/main/ipc.ts#L203-L231)
- [src/preload/index.ts:102-420](file://src/preload/index.ts#L102-L420)

| 步骤 | 位置 | 要做的事 | 检查点 |
| --- | --- | --- | --- |
| 1 | [src/shared/ipc.ts:269-698](file://src/shared/ipc.ts#L269-L698) 的 `IpcInvokeContract` | 增加一条 `'example:roundtrip': { args: [input: SomeInput]; result: SomeResult }`。若 `SomeInput`/`SomeResult` 已属于某个领域，**从领域文件 `import type`**，不要在本文件重写一遍 | `args` 必须是元组；结果中的「可预期失败」用联合类型或 `false`/`null` 表达 |
| 2 | [src/main/ipc.ts](file://src/main/ipc.ts) 的注册区 | 用 `handle('example:roundtrip', 1, handler)` 注册；`arity` 必须等于元组长度 | 处理器首个参数是 `Caller`（含 `window` 与 `event`），其后才是页面传参 |
| 3 | 同上，处理器内部 | 对每个参数调用或复用校验器（字符串长度、绝对路径、枚举、URL 协议……），**不要相信 TS 类型**；股票档案相关参数交给专用解析函数 | 校验失败抛 `Error`，消息要能直接给人看 |
| 4 | 同上，`PANEL_CHANNELS` | 只有当托盘面板确实需要时才加入；否则保持拒绝 | 加了白名单等于扩大了面板的攻击面 |
| 5 | [src/preload/index.ts:102-420](file://src/preload/index.ts#L102-L420) | 在对应命名空间写 `roundtrip: (input) => invoke('example:roundtrip', input)`；可选参数先归一化为 `?? null` | 只出现通道名与普通值，绝不暴露 `ipcRenderer` |
| 6 | [src/shared/ipc.ts:730-1182](file://src/shared/ipc.ts#L730-L1182) 的 `KettuApi` | 增加同名方法签名；若是新命名空间，还要同步预加载的 `api` 对象与 [src/preload/index.d.ts](file://src/preload/index.d.ts) 的全局声明 | 签名与契约推导出的 `IpcInvokeArgs/Result` 一致，否则页面调用处会出现类型错位 |
| 7 | 渲染进程 | 通过 `window.kettu.<namespace>.roundtrip(...)` 调用，错误按 `error.message` 处理 | 不要假设错误类型或附加字段 |
| 8 | [src/main/ipc.test.ts](file://src/main/ipc.test.ts) | 补三类用例：未信任发送者被拒、参数不合法被拒、正常路径返回预期值 | 参数个数不匹配也值得单独覆盖 |

为什么第 3 步不能省：TypeScript 只在编译期存在，**页面里一行 `as any`、一次 `JSON.parse`、一个被攻破的制品页，都能绕过全部静态类型**。`ipc.ts` 的元组只是让「诚实代码」少犯错；真正拦住恶意输入的是 `main/ipc.ts` 里那批只接受 `unknown` 的校验函数——它们连长度上限、`\0` 字符、URL 协议、绝对路径这些细节都写死了。

### 完整示例：新增一个事件通道

| 步骤 | 位置 | 要做的事 | 检查点 |
| --- | --- | --- | --- |
| 1 | [src/shared/ipc.ts:700-800](file://src/shared/ipc.ts#L700-L800) 的 `IpcEventContract` | 增加 `'example:changed': SomeState` | 载荷必须可结构化克隆：无函数、无类实例、无句柄 |
| 2 | Main 侧 | 由持有窗口的代码通过 `webContents.send` 推送；`main/ipc.ts` 的 `Caller.window` 与 `BrowserWindow.fromWebContents` 是常用入口 | 只推「状态/通知」，不推「某次调用的结果」 |
| 3 | [src/preload/index.ts:62-82](file://src/preload/index.ts#L62-L82) | 用 `const onExampleChanged = subscribe('example:changed')` 建一个扇出器 | 一个通道只建一个 `ipcRenderer.on` |
| 4 | [src/preload/index.ts:102-420](file://src/preload/index.ts#L102-L420) | 在命名空间里加 `onChanged: onExampleChanged` | 返回的必须是 `unsubscribe` |
| 5 | [src/shared/ipc.ts:730-1182](file://src/shared/ipc.ts#L730-L1182) | 在 `KettuApi` 中声明 `onChanged(listener): () => void` | 与其它 `onXxx` 命名保持一致 |
| 6 | 渲染进程 | 挂载时**先用 invoke 拉一次基线**，再订阅增量；卸载时调用 `unsubscribe` | 不要依赖事件重放——只有 `app:command`、`window:fullscreen`、`window:focus` 做了特殊缓存 |
| 7 | 测试 | 覆盖「订阅后收到」「退订后不再收到」「监听者抛错不影响他人」 | 后两条正好验证 `subscribe` 的 `Set` 与 `try/catch` 行为 |

**本节源码**
- [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838)
- [src/preload/index.ts:41-82](file://src/preload/index.ts#L41-L82)
- [src/preload/ipc.ts:29-51](file://src/preload/ipc.ts#L29-L51)

## 依赖分析

`ipc.ts` 的依赖方向是**单向且类型化**的：它只 `import type` 领域文件，领域文件从不反过来依赖它（`AgentsApi`/`ProvidersApi`/`AgentProvidersApi` 也是被引入的一方）。这保证了「契约在最上层、模型在下层」的结构不会被循环依赖破坏。

```mermaid
graph LR
  Ipc["shared/ipc.ts"]
  Ipc --> Ashare["shared/ashare-stocks.ts"]
  Ipc --> Artifacts["shared/artifacts.ts"]
  Ipc --> ArtifactTypes["shared/artifact-types.ts"]
  Ipc --> PageMessages["shared/artifact-runtime/page-messages.ts"]
  Ipc --> Attachments["shared/attachments.ts"]
  Ipc --> Browser["shared/browser.ts"]
  Ipc --> Settings["shared/settings.ts"]
  Ipc --> SignIns["shared/signins.ts"]
  Ipc --> Tray["shared/tray.ts"]
  Ipc --> NativePlugins["shared/native-plugins.ts"]
  Ipc --> Island["shared/island.ts"]
  Ipc --> AgentHost["shared/agent-host.ts"]
  Ipc --> Providers["shared/providers.ts"]
  Ipc --> AgentProviders["shared/agent-providers.ts"]
  PreloadIndex["preload/index.ts"] --> Ipc
  PreloadIpc["preload/ipc.ts"] --> Ipc
  MainIpc["main/ipc.ts"] --> Ipc
  PreloadIndex --> PortClient["preload/port-client.ts"]
  PortClient --> AgentHost
  RendererStocks["renderer/stores/stocks.ts"] --> Ipc
```

**图表源码**
- [src/shared/ipc.ts:1-62](file://src/shared/ipc.ts#L1-L62)
- [src/preload/index.ts:1-18](file://src/preload/index.ts#L1-L18)
- [src/preload/ipc.ts:1-11](file://src/preload/ipc.ts#L1-L11)
- [src/main/ipc.ts:1-80](file://src/main/ipc.ts#L1-L80)

耦合特点：

| 关系 | 性质 | 风险 |
| --- | --- | --- |
| `ipc.ts` → 领域文件 | 纯类型引用，构建后消失 | 低。但领域文件若引入 Node 专属类型，会把污染传导出去 |
| `preload/*` → `ipc.ts` | 值无关，只做类型约束 | 低 |
| `main/ipc.ts` → `ipc.ts` | 同上，另加 `IpcInvokeResult` 约束处理器返回值 | 低 |
| `KettuApi` → `AgentsApi` / `ProvidersApi` / `AgentProvidersApi` | 形状复用，实现走 Port RPC | 中。读者容易误以为它们也是 `ipcMain` 通道 |
| `preload/index.ts` → `PortClient` | 运行时依赖 | 中。Host 生命周期问题会被误判成 IPC 问题 |

## 性能考量

| 维度 | 现状 | 说明 |
| --- | --- | --- |
| 事件扇出 | 每通道一个 `ipcRenderer.on` | 订阅 100 次也只有 1 个 Node 监听器，避免触发监听器上限告警 |
| 调用日志 | `handle` 内 `log.debug(channel)` | debug 级别，正常运行时几乎零成本 |
| 参数校验 | 全部是同步的字段检查 | 在 IPC 调度线程内完成，但都是 O(1)/O(n) 的小规模运算 |
| 批量读取 | `ashare-stocks:read-meta-batch`、`read-plan-batch`、`read-thesis-batch` 接受路径数组 | 一次往返代替 N 次，股票档案列表页尤其受益 |
| 大载荷 | 截图类返回 `Uint8Array`（`app:capture-rect`、`browser:capture`），快照返回 `string \| null` | 用二进制而非 base64 字符串，减少一次膨胀；但大图仍是跨进程复制，需控制尺寸 |
| 订阅清理 | `unsubscribe` 直接 `Set.delete` | 页面卸载不清理会累积闭包，长会话下内存缓慢增长 |
| 排队上限 | `app:command` 最多保留 9 条 | 防止页面长时间未订阅时无界增长 |
| 超时 | IPC 层无超时 | 长请求的限时在 Port RPC 层，避免两处计时器互相矛盾 |

## 常见坑与排错指南

| 现象 | 可能原因 | 定位与修复 |
| --- | --- | --- |
| 页面报 `Rejected "x" call from untrusted sender` | 发送者子框架、覆盖层、DevTools、非应用地址、窗口已销毁，或窗口被撤销访问权 | 检查调用是否发生在制品/GenUI 子框架内；若是 Host 撤销后，需重载窗口 |
| 托盘面板调用失败 | 通道不在 `PANEL_CHANNELS` | 要么改用面板已授权的通道，要么明确评估后加入白名单 |
| `"x" takes 1 argument(s), got 2` | 预加载多传了可选参数，或页面绕过预加载直传 | 可选参数在预加载归一化为 `null`，保持 `arity` 与元组长度一致 |
| 报 `A browser URL must be http or https` 等字段级错误 | 参数未过运行时校验 | 按错误消息修正输入；不要改校验器放宽规则 |
| 编译通过、运行时字段缺失 | 只在 `IpcInvokeContract` 改了形状，忘了同步 `KettuApi` 或 [src/preload/index.d.ts](file://src/preload/index.d.ts) | 三处必须一起改：契约、`KettuApi`、预加载实现 |
| 页面能拿到 `error.message` 但没有堆栈/错误码 | `invoke` 只保留消息并剥离 Electron 包装 | 需要结构化失败时，把失败写进 `result` 的联合类型 |
| 窗口重载后事件「丢了一次」 | 事件不重放 | 挂载时先 `invoke` 拉基线；只有 `app:command`、`window:fullscreen`、`window:focus` 有缓存 |
| `shared/ipc.ts` 在 Web 构建里报 Node 类型缺失 | 把 `Buffer`、`node:path`、`NodeJS.*` 等带进了共享层 | 共享层只用 `Uint8Array`、`ArrayBuffer`、普通对象；路径处理留在 Main |
| 同一概念出现两份定义、互不兼容 | 在 `ipc.ts` 里重写了领域类型 | 一律 `import type` 领域文件；`ipc.ts` 只定义应用级与页面事件载荷 |
| 事件里回传了某次调用的结果 | 违反「事件不承载方法结果」 | 改为 `invoke` 返回；事件只保留状态与通知 |
| 长会话内存持续增长 | 订阅未 `unsubscribe` | 在组件卸载/路由离开时调用返回的退订函数 |

关于「把 Node 专属类型引入 shared」这一点，文件本身给出了正确示范：跨进程传输的二进制一律写成 `Uint8Array` 与 `ArrayBuffer`（`app:capture-rect`、`browser:capture`、`dialog:export-bot`），而不是 `Buffer`。共享层被三个编译目标同时消费，任何 Node 内建类型都会在渲染进程侧失效。

**本节源码**
- [src/main/ipc.ts:141-231](file://src/main/ipc.ts#L141-L231)
- [src/main/ipc.ts:173-201](file://src/main/ipc.ts#L173-L201)
- [src/preload/ipc.ts:9-27](file://src/preload/ipc.ts#L9-L27)
- [src/preload/index.ts:16-82](file://src/preload/index.ts#L16-L82)

## 结论

`src/shared/ipc.ts` 用四个方向和一组类型工具，把 Renderer 与 Main 之间的通信收敛成一份可编译、可审查、可测试的契约：

- **契约层**用元组保留参数名，让预加载的转发函数在编译期就被检查；
- **实现层**在 `preload/ipc.ts` 里把 Electron 的包装错误剥成纯消息，在 `main/ipc.ts` 里用「可信判定 → 面板白名单 → 参数个数 → 逐字段校验」四道闸门接管运行时安全；
- **语义层**明确区分「可预期失败走结果、越权与意外走抛错」，并坚持事件只承载状态与通知、不承载方法结果；
- **边界层**严守 IPC 只服务 Renderer ↔ Main：与 Agent Host 的方法调用走 `MessagePort`，分别由《Host 方法契约》与《Port RPC》两章描述。

新增任何一条通道，代价都很低——但这套廉价的前提是**三处同步**：契约、主进程注册与校验、预加载暴露。漏掉任何一处，轻则类型错位，重则把未校验的输入直接放进主进程，尤其是会读写工作区根目录的股票档案、交易预案与研究论点通道。最后再强调一次：股票档案与研究产出均为本地文件，不涉及任何远端服务，也不构成投资建议。

## 附录：通道速查表

### 事件通道一览

| 通道 | 载荷 | 触发场景 |
| --- | --- | --- |
| `ashare-stocks:changed` | `AshareStocksChangeEvent` | 股票档案结构变化 |
| `settings:changed` | `SettingsFile` | 设置被任何窗口改写 |
| `themes:changed` | `ThemesState` | 主题安装/移除/目录刷新 |
| `app:command` | `AppCommand` | 菜单、通知、快捷键 |
| `app:attention` | `AttentionNotice` | 前台窗口的会话回合结束/失败/等待 |
| `app:confirm-quit` | `QuitRequest` | 退出/更新/关闭需要确认 |
| `app:confirm-quit-resolved` | `number` | 确认框已失效，可关闭 |
| `app:shortcut` | `ForwardedKey` | 制品帧内的应用快捷键 |
| `window:fullscreen` | `boolean` | 原生全屏态变化 |
| `window:focus` | `boolean` | 窗口焦点变化 |
| `artifact:blocked` / `stopped` / `frame-failed` / `navigated` / `selected` / `page-error` | 对应六种载荷 | 制品帧的异常、导航与页面交互 |
| `island:changed` | `IslandState` | 刘海岛开关状态 |
| `native-plugins:changed` | `NativePluginsSnapshot` | 原生插件列表/下载/运行状态 |
| `browser:state` | `BrowserState` | 会话浏览器状态 |
| `browser:external-state` | `ExternalBrowserSessionState` | 外部 Chrome 会话状态 |
| `browser:external-notice` | `ExternalBrowserNotice` | 共享/暂存/收回/拒绝标签的轻提示 |
| `browser:opened` | `{ sessionId }` | agent 首次打开某会话的页面 |
| `browser:annotated` | `BrowserElementAnnotatedEvent` | 标注模式下用户点选元素 |
| `browser:find-result` | `BrowserFindResult` | 页内搜索进度 |
| `browser:console-errors` | `BrowserConsoleErrorsEvent` | 控制台错误更新 |
| `browser:site-icon` | `SiteIconEvent` | 站点图标增删清 |
| `sign-ins:changed` | `BroughtSite[]` | 已搬运登录态变化 |
| `tray:shown` / `tray:hidden` | `null` | 托盘面板显示/隐藏 |
| `debug:changed` | `DebugStatus` | 调试模式变化 |

### 单向发送通道一览

| 通道 | 参数 | 用途 |
| --- | --- | --- |
| `agent-host:connect` | `[]` | 请求 Main 下发 Host 端口 |
| `perf:interactive` | `[]` | 交互性打点 |
| `diagnostics:actions` | `ActionReport[]` | 批量写入操作日志 |
| `app:confirm-quit-unhandled` | `[id]` | 页面无监听者，改用原生对话框 |
| `app:set-unsaved` | `UnsavedFile[]` | 同步未保存文件清单 |
| `app:page-visibility` | `[hidden]` | 按窗口控制推送节拍 |
| `window:color-mode` | `['light' \| 'dark']` | Windows 上对齐标题栏符号色 |
| `app:close-window` | `[]` | 关闭发送者窗口 |
| `app:quit-shortcut` | `[]` | Ctrl+Q 二次按键退出流程 |
| `browser:sessions` | `[sessionIds]` | 仍存在的会话集合 |
| `browser:active-session` | `[active]` | 当前聚焦会话，供扩展定位 |
| `tray:open` / `tray:quit` / `tray:hide` / `tray:resize` | 目标 / `[]` / `[]` / `[height]` | 托盘面板专属 |

### Preload 专属事件

| 通道 | 载荷 | 说明 |
| --- | --- | --- |
| `agent-host:port` | 无 JSON 载荷；`MessagePort` 在事件的 `ports` 中传递 | 建立 Port RPC 连接 |
| `agent-host:reset` | `HostResetEvent` | Host 崩溃或被撤销访问权 |

**本节源码**
- [src/shared/ipc.ts:700-838](file://src/shared/ipc.ts#L700-L838)
- [src/preload/ipc.ts:53-81](file://src/preload/ipc.ts#L53-L81)
- [src/main/ipc.ts:173-201](file://src/main/ipc.ts#L173-L201)