# 插件、Artifacts 与原生扩展

<cite>
**本文档引用的文件**
- [README.md](file://packages/plugin-api/README.md)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)
- [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)
- [engine.ts](file://src/plugin-host/engine.ts)
- [environment.ts](file://src/plugin-host/environment.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [index.ts](file://src/plugin-host/index.ts)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [start.ts](file://src/plugin-host/start.ts)
- [plugins.test.ts](file://src/plugin-host/plugins.test.ts)
- [plugins.ts](file://src/shared/plugins.ts)
- [plugin-host.ts](file://src/shared/plugin-host.ts)
- [plugin-views.ts](file://src/shared/plugin-views.ts)
- [plugin-refs.ts](file://src/shared/plugin-refs.ts)
- [plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)
- [themes.ts](file://src/shared/themes.ts)
- [artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts)
- [page-errors.ts](file://src/shared/artifact-runtime/page-errors.ts)
- [page-errors.test.ts](file://src/shared/artifact-runtime/page-errors.test.ts)
- [page-messages.test.ts](file://src/shared/artifact-runtime/page-messages.test.ts)
- [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)
- [native-plugins.ts](file://src/shared/native-plugins.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [runtime.ts](file://src/main/artifacts/runtime.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [policy.test.ts](file://src/main/artifacts/policy.test.ts)
- [guards.test.ts](file://src/main/artifacts/guards.test.ts)
- [protocol.test.ts](file://src/main/artifacts/protocol.test.ts)
- [manifest.ts](file://src/main/native-plugins/manifest.ts)
- [host.ts](file://src/main/native-plugins/host.ts)
- [ipc.ts](file://src/main/native-plugins/ipc.ts)
- [manifest.test.ts](file://src/main/native-plugins/manifest.test.ts)
- [host.test.ts](file://src/main/native-plugins/host.test.ts)
- [themes.ts](file://src/main/themes.ts)
- [README.md](file://native/browser-host/README.md)
- [README.md](file://native/ios-device/README.md)
- [README.md](file://native/ios-usb-capture/README.md)
- [README.md](file://native/island/README.md)
- [README.md](file://native/mcp-bridge/README.md)
- [page-runtime.ts](file://tools/build/page-runtime.ts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [eslint-plugin.mjs](file://tools/lint/eslint-plugin.mjs)
- [color-literals.mjs](file://tools/lint/color-literals.mjs)
- [build-native-plugins-manifest.mjs](file://tools/workflow/build-native-plugins-manifest.mjs)
- [sign-native-plugin-mac.mjs](file://tools/workflow/sign-native-plugin-mac.mjs)
- [electron-builder.yml](file://electron-builder.yml)
</cite>

## 目录
1. [引言](#引言)
2. [架构总览与安全模型](#架构总览与安全模型)
3. [QuickJS 插件与 Plugin API（版本 1）](#quickjs-插件与-plugin-api版本-1)
4. [Artifacts 页面运行时能力](#artifacts-页面运行时能力)
5. [原生插件与原生辅助程序](#原生插件与原生辅助程序)
6. [主题、命令、角色与 Workflow 节点](#主题命令角色与-workflow-节点)
7. [契约—实现—测试对照表](#契约实现测试对照表)
8. [验收清单](#验收清单)
9. [结论](#结论)

## 引言

本文档面向希望为 Kettu 增加扩展能力的开发者与审阅者，系统性介绍仓库中当前并存的三条相互独立的扩展路径：

1. **QuickJS 插件**：插件以清单（`plugin.json`）和一段打包后的 JavaScript 脚本构成，脚本运行在进程内的 QuickJS/WASM 沙箱中，通过唯一的全局对象 `kettu` 调用宿主能力或监听事件。
2. **Artifacts 页面运行时能力**：Artifacts（演示文稿、文档、工作簿等）的 HTML 页面通过 `kettu.use` 向宿主申请受限能力（如 `db`、`files`、`sample`），运行时脚本由构建侧打包并注入到每个被服务页面。
3. **原生插件与原生辅助程序**：原生插件以签名清单、哈希校验与受限 stdio JSON 帧子进程的方式运行；`native/` 目录下的辅助二进制（`browser-host`、`ios-device`、`ios-usb-capture`、`island`、`mcp-bridge`）作为宿主启动的本地伙伴程序存在。

三条路径共享同一套安全模型：**能力白名单 + 用户同意 + 沙箱隔离**。任何新增能力都必须同时修改三处内容：**契约（类型与清单）—实现（宿主与沙箱）—校验（策略、参数检查与测试）**，三者缺一不可。本文档不描述仓库中不存在的远端插件市场服务或应用自动更新机制；所有插件资源、Artifacts 内容与研究输出均保存在本地工作区根目录或用户数据目录中，研究类输出不构成投资建议。

## 架构总览与安全模型

### 三条扩展路径的进程与边界

```mermaid
graph TB
    subgraph "渲染进程"
        UI["设置页 / 插件页面 / 视图组件"]
        ArtPage["Artifacts 页面（iframe，不可信）"]
    end

    subgraph "主进程"
        MainArtifacts["artifacts/protocol.ts<br/>artifacts/policy.ts<br/>artifacts/guards.ts"]
        MainThemes["main/themes.ts"]
        NativeHost["native-plugins/host.ts<br/>manifest.ts / ipc.ts"]
    end

    subgraph "Agent Host"
        AgentHost["插件生命周期与权限判定<br/>工具暴露 / 事件派发"]
        ArtifactRuntime["主进程侧 Artifacts 运行时中继"]
    end

    subgraph "Plugin Host（工具进程）"
        PluginManager["plugin-host/plugins.ts"]
        Environment["plugin-host/environment.ts<br/>QuickJS 沙箱"]
        HostFunctions["plugin-host/host-functions.ts"]
    end

    subgraph "原生辅助进程"
        Helpers["island / ios-device /<br/>ios-usb-capture / mcp-bridge / browser-host"]
    end

    UI --> AgentHost
    ArtPage --> MainArtifacts
    MainArtifacts --> ArtifactRuntime
    AgentHost <--> PluginManager
    PluginManager --> Environment
    Environment --> HostFunctions
    Environment --> AgentHost
    AgentHost --> NativeHost
    NativeHost --> Helpers
    UI --> MainThemes
```

**图示来源**
- [index.ts:1-38](file://src/plugin-host/index.ts#L1-L38)
- [plugins.ts:1-50](file://src/plugin-host/plugins.ts#L1-L50)
- [protocol.ts:1-60](file://src/main/artifacts/protocol.ts#L1-L60)
- [host.ts:1-60](file://src/main/native-plugins/host.ts#L1-L60)

### 共同的安全原则

| 原则 | QuickJS 插件 | Artifacts 页面 | 原生插件 |
| --- | --- | --- | --- |
| 能力白名单 | 仅 `index.d.ts` 列出的调用与事件；`host-functions.ts` 只保留少量内建函数 | `DECLARED_CAPABILITIES` 与 `capabilityNamespace` 按 op 白名单构建命名空间 | 签名清单声明 `permissions`，宿主逐项校验 |
| 用户同意 | 权限须在清单声明且用户同意；同意界面按风险等级展示 | `CONSENT_CAPABILITIES` 逐项由用户授权并记录 | 安装前校验签名与哈希，运行前校验协议版本 |
| 沙箱隔离 | 每插件独立 QuickJS 线性内存，只暴露 `kettu`、`console`、`module/exports` 等 | iframe 独立 `kettu-artifact://` 来源，CSP 与请求过滤双重限制 | 净化环境变量、受限 stdio JSON 行帧、不开放本地端口 |
| 参数与大小上限 | 消息 1 MB、脚本 8 MB、内存 64 MB 等 | 消息 8 MB、页面消息 64 KB 等 | 清单 512 KiB、二进制 256 MiB、单帧 1 MiB |

**章节来源**
- [plugin-host.ts:1-60](file://src/shared/plugin-host.ts#L1-L60)
- [artifact-capabilities.ts:1-80](file://src/shared/artifact-capabilities.ts#L1-L80)
- [manifest.ts:1-70](file://src/main/native-plugins/manifest.ts#L1-L70)

## QuickJS 插件与 Plugin API（版本 1）

### 脚本模型

插件脚本运行在宿主为其单独创建的沙箱中，只能看到一个全局对象 `kettu`：

- `kettu.call(name, ...args)`：返回一个 Promise，向宿主发起一次调用并解析为结果；未获权限或参数非法时拒绝并返回错误。
- `kettu.on(name, listener)`：订阅宿主事件；返回取消订阅的函数。

除 `kettu` 之外，脚本还能使用沙箱提供的 `console`、`setTimeout`/`clearTimeout`、`module` 与 `exports`，但无法触达宿主对象、无法执行命令、无法读取项目文件、无法申请系统权限、无法读取凭据、无法访问其他插件数据或操作 Kettu 窗口。`index.d.ts` 集中列出所有调用、事件、参数与限制，版本 1 内只新增不删除或修改。

**章节来源**
- [README.md:1-20](file://packages/plugin-api/README.md#L1-L20)
- [index.d.ts:1-25](file://packages/plugin-api/index.d.ts#L1-L25)
- [environment.ts:1-70](file://src/plugin-host/environment.ts#L1-L70)

### 权限表与风险等级

清单在 `extensions["sh.kettu"].permissions` 中声明权限；脚本只能使用用户为当前已安装版本同意的权限对应的调用。缺少权限的调用会失败，错误文本中明确指出所需权限名称。

| 权限 | 风险等级 | 允许的调用 / 能力 |
| --- | --- | --- |
| 无（`none`） | 低 | `api.version`、`app.locale`、`app.colorMode`、`settings.get`、`settings.secret`、`storage.*`、`random.bytes`、`status.set` |
| `network:<domain>`、`network:*.<d>` | normal | 针对该主机或 `<d>` 下任意主机的 `network.fetch`、`network.download` |
| `sessions.summary` | normal | `sessions.list` |
| `sessions.content` | high | `sessions.read` 及会话文本内容 |
| `sessions.start` | high | `sessions.start`、`sessions.send` |
| `tools` | normal | 清单 `tools` 中声明的工具函数，供 Agent 调用 |
| `requests.answer` | high | `requests.answer` 及通道告知的请求命令与路径 |
| `prompt.attach`、`requests.check` | caution | `session.beforeSend`、`session.permissionRequested`；配 `prompt.attach` 时可提供 `@` 来源 |

实现侧在 `src/shared/plugins.ts` 中维护了权限白名单 `PLUGIN_PERMISSIONS`、网络域名正则 `NETWORK_DOMAIN`、事件与权限映射 `PLUGIN_HOOK_EVENTS`、风险表 `PERMISSION_RISK` 以及同意卡片展示文案键 `PERMISSION_TEXT`。除上表基础权限外，仓库还保留了扩展权限常量（例如 `bots.bridge`、`network.custom`、`kettu.connector` 等），同样遵循同一白名单校验与风险分级逻辑；本指南重点阐明版本 1 的核心权限模型。

网络权限支持精确主机与通配子域两种形式：`network:example.com` 仅覆盖 `example.com`，`network:*.example.com` 覆盖其任意子域；`domainCovers` 函数负责判定主机是否被授予的域覆盖，链接声明的 `patterns` 也要受同一网络权限约束。

**章节来源**
- [README.md:5-20](file://packages/plugin-api/README.md#L5-L20)
- [plugins.ts:85-195](file://src/shared/plugins.ts#L85-L195)

### 清单结构

`plugin.json` 中的 Kettu 专属配置位于 `extensions["sh.kettu"]`，样例文件展示了完整用法：

| 字段 | 说明 |
| --- | --- |
| `format` | 固定的 `sh.kettu` 格式版本（当前为 1） |
| `script` | 单个打包后的 JavaScript 脚本路径 |
| `api` | 脚本请求使用的 Plugin API 版本（当前仅 1） |
| `permissions` | 权限字符串数组 |
| `tools` | 工具声明：名称、描述与参数（字符串/数字/整数/布尔，支持枚举与最小/最大值） |
| `settings` | 设置声明：开关、选择、短文本与密钥；`"required": true` 时为空会显示 needs setup |
| `views` | 视图声明：`list`、`detail`、`form`、`actions` 四种，可标记 `pane` 或 `page` |
| `events` | 声明脚本关心的事件，需与权限匹配 |
| `actions` | Search 动作，运行 `action.run` 监听器，无需权限 |
| `mentions` | 输入组合框中 `@` 菜单的来源，需要 `prompt.attach` 与脚本 |
| `links` | 回复中可识别的链接类型及 `pattern`（仅限已有网络权限的主机） |
| `channels` | 通知通道声明，用户在设置页选择发送哪些通知类型 |
| `botChannels` | Bot 通道声明（`bots.bridge` 权限），支持连接凭据、回复模式与能力标志 |

清单与运行时标识均有严格正则约束：插件 ID 为 `p` 加 12 位十六进制，设置键、工具名、视图 ID、通道 ID 等都在 `src/shared/plugins.ts`、`plugin-views.ts`、`plugin-refs.ts`、`plugin-channels.ts` 和 `plugin-bot-channels.ts` 中定义格式与数量上限。

**章节来源**
- [plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)
- [plugins.ts:1-45](file://src/shared/plugins.ts#L1-L45)
- [plugin-views.ts:1-60](file://src/shared/plugin-views.ts#L1-L60)
- [plugin-refs.ts:1-110](file://src/shared/plugin-refs.ts#L1-L110)
- [plugin-channels.ts:1-45](file://src/shared/plugin-channels.ts#L1-L45)
- [plugin-bot-channels.ts:1-90](file://src/shared/plugin-bot-channels.ts#L1-L90)

### 能力细节与上限

| 能力 | 约束与行为 |
| --- | --- |
| `status.set(text)` | 最多 120 字符纯文本，换行与连续空格折叠为一个空格；传 `null` 或空字符串清除；无需权限；不会覆盖宿主判定的插件状态（ready / needs setup / off / crashed） |
| `storage.*` | 每插件最多 256 KB JSON、1,000 个键、单键最多 128 字符；随插件删除而清除 |
| `random.bytes(length)` | 生成 1–256 字节系统密码学随机数，返回小写十六进制（长度为 `2 * length`），无需权限 |
| `network.fetch` | 返回最多 256 KB 的 UTF-8 文本；支持 GET/HEAD/POST/PUT/PATCH/DELETE/MKCOL/PROPFIND；请求超时 1,000–60,000 ms，默认 20,000 ms |
| `network.download` | GET 下载最多 10 MB；返回 `{ status, headers, file }`；句柄一次性、仅限该插件使用、5 分钟有效或脚本卸载即失效；每插件最多同时持有 10 个文件、总计 64 MB |
| `bots.inbound` | 内联 base64 文件计入单次调用 1 MB JSON 上限；每条消息最多 5 个文件，每个 1 字节至 10 MB |
| 消息与调度上限 | 单值跨沙箱 JSON 消息 1 MB；脚本 8 MB；每插件最多 256 个待决定时器与未应答调用 |
| 插件状态与崩溃控制 | 1 分钟内 3 次超限停止后停用，需用户重新启用；宿主持久化停用状态并在重启时恢复 |

**章节来源**
- [README.md:22-140](file://packages/plugin-api/README.md#L22-L140)
- [plugins.ts:20-40](file://src/shared/plugins.ts#L20-L40)
- [plugin-host.ts:1-60](file://src/shared/plugin-host.ts#L1-L60)

### 生命周期与沙箱行为

```mermaid
stateDiagram-v2
    [*] --> Idle: "未加载"
    Idle --> Loading: "事件 / 视图 / 工具 / 搜索动作等触发"
    Loading --> Active: "脚本读取并通过大小检查"
    Loading --> Idle: "读取失败 / 脚本过大"
    Active --> Idle: "plugins.ts 调用 deactivate 卸载"
    Active --> Disabled: "2 秒超时或 64 MB 内存超限，且 1 分钟内达 3 次"
    Active --> Active: "调用间保留变量与定时器"
    Disabled --> Idle: "enable 允许再次唤醒"
    Active --> Active: "生成号递增使在途加载失效"
```

**图示来源**
- [plugins.ts:50-190](file://src/plugin-host/plugins.ts#L50-L190)
- [environment.ts:1-60](file://src/plugin-host/environment.ts#L1-L60)

要点说明：

1. **按需唤醒**：首个事件、视图、Search 动作、mention 来源、link 类型、工具调用、通知通道或 Bot 通道等“清单声明过的触发器”会唤醒插件并加载脚本。`PluginManager.activate` 会核对插件声明的 `activation` 列表，不包含该触发器的请求会被拒绝并返回 `not_declared` 错误。
2. **加载即从头执行**：脚本顶层代码每次加载都会重新执行，因此需要恢复的状态应写入 `storage`，并在加载时读取。
3. **常驻但可随时卸载**：沙箱在调用之间保留变量与定时器，空闲不会卸载脚本；插件被关闭、移除、更新、回滚或从文件夹重载时卸载。每次卸载都会递增 `generation`，让正在进行的旧加载被丢弃。
4. **执行上限**：单次进入脚本（调用、事件、定时器或应答）限时 2 秒；两个需在 500 ms 内答复的钩子（`session.beforeSend`、`session.permissionRequested`）使用 500 ms 上限；内存上限 64 MB，栈上限 256 KB。超限会立即终止环境并触发 `onCrash`，记录崩溃原因 `deadline` 或 `memory`。
5. **宿主重启**：Agent Host 或 Plugin Host 重启（应用退出、崩溃）时所有插件环境被清空；`restore` 消息会恢复此前停用的插件状态，避免重启意外启用。
6. **超时错误返回**：`network.fetch` 与 `network.download` 的等待上限会根据脚本声明的 `timeoutMs` 动态放宽（最高 65 秒），其余转发到 Agent Host 的宿主函数默认 30 秒等待。

**章节来源**
- [plugins.ts:50-240](file://src/plugin-host/plugins.ts#L50-L240)
- [environment.ts:1-60](file://src/plugin-host/environment.ts#L1-L60)
- [start.ts:1-255](file://src/plugin-host/start.ts#L1-L255)
- [plugin-host.ts:1-189](file://src/shared/plugin-host.ts#L1-L189)

### 工具暴露规则

声明了 `tools` 权限的插件在清单 `tools` 中列出工具：名称、描述以及参数对象（仅支持字符串、数字、整数、布尔，字符串可带枚举）。脚本需导出同名函数，接收一个参数对象并返回 Agent 可读的文本。

- 工具以 `<plugin>__<tool>` 的规范名出现在 Kettu 的 MCP 服务上（见 `pluginToolName` 与 `isPluginToolName`），所有 Agent 可见。
- Agent 调用工具时走普通工具审批流程；脚本抛错、崩溃或超时都会以错误结果返回给 Agent，不会导致宿主崩溃。
- 当插件关闭或移除时，其暴露的工具随之消失；工具名、参数数量、描述长度等受 `PLUGIN_TOOL_LIMITS` 限制。

**章节来源**
- [README.md:22-45](file://packages/plugin-api/README.md#L22-L45)
- [plugins.ts:27-35](file://src/shared/plugins.ts#L27-L35)
- [plugins.ts:380-445](file://src/shared/plugins.ts#L380-L445)

### 视图、动作、提及、链接与通知通道

- **视图**：清单 `views` 中每项声明 `id`、`kind`（`list`/`detail`/`form`/`actions`）、多语言 `title` 与可选 `description`、`icon`。打开视图会唤醒脚本，请求 `view.data` 钩子返回对应结构的数据；用户点击动作时进入 `view.action`。视图无需权限。宿主严格校验返回结构并按 `PLUGIN_VIEW_LIMITS` 截断或拒绝：超长文本截断、超过 200 行丢弃多余行、其他列表超限则整份拒绝。`pane: true` 的视图出现在侧边栏并以标签页打开；`page: true` 的视图只出现在插件自身页面（二者互斥）。脚本抛错会以纯文本（最多 300 字符）显示在视图错误区。
- **Search 动作**：清单 `actions` 声明搜索动作，运行 `action.run`，无需权限；返回值可为 `notice`、`error` 或 `open`（打开某个 pane 视图）。
- **提及来源**：`mentions` 需要 `prompt.attach` 与脚本；输入 `@` 触发 `mention.search` 返回最多 20 项，发送消息时通过 `mention.content` 取得附加文本；单条消息最多 10 项、共 48,000 字符。
- **链接类型**：`links` 的 `patterns` 只允许匹配已获 `network:` 权限的主机；匹配后脚本通过 `link.card` 返回卡片结构（`summary`/`grid`/`media-row`/`media-banner`/`reference` 模板），图片需为受限尺寸的 `data:` URL 或已授权网络主机上的 `https://` 图片，宿主校验魔数并转码，失败时静默省略图片。
- **通知通道**：`channels` 声明通道后，用户在设置页选择将哪类 Kettu 通知送到该通道（默认不送）。通知以 `channel.notice` 事件送达，队列化并受单次调用时限约束，慢通道不会阻塞 Kettu 自身的通知；未获 `sessions.content` 时只收到通用标题，不包含会话文本。
- **Bot 通道**：`botChannels` 在具备 `bots.bridge` 权限时声明，支持每 Bot 独立连接凭据、共享应用按 handle 路由、6 位配对绑定与 24 小时去重等约束，并通过 `botChannel.start/stop/reply/test` 等事件与脚本交互。

**章节来源**
- [README.md:95-224](file://packages/plugin-api/README.md#L95-L224)
- [plugin-views.ts:1-130](file://src/shared/plugin-views.ts#L1-L130)
- [plugin-refs.ts:1-130](file://src/shared/plugin-refs.ts#L1-L130)
- [plugin-channels.ts:1-100](file://src/shared/plugin-channels.ts#L1-L100)
- [plugin-bot-channels.ts:1-198](file://src/shared/plugin-bot-channels.ts#L1-L198)

### 新增插件能力的标准步骤

```mermaid
flowchart TD
    Start(["提出新能力"]) --> Type["1. 在 packages/plugin-api/index.d.ts 增加类型与注释（权限名、上限）"]
    Type --> Whitelist["2. 在 src/shared/plugins.ts 与 plugin-host/host-functions.ts 登记白名单、权限与风险"]
    Whitelist --> HostImpl["3. 在 plugin-host 实现宿主函数并做参数校验与上限检查"]
    HostImpl --> UI["4. 在设置页 / 权限同意 UI 展示名称、说明与风险等级"]
    UI --> Tests["5. 补充测试（插件宿主单测；注意 tools/ 目录不允许测试文件）"]
    Tests --> Done(["完成"])
```

**图示来源**
- [index.d.ts:1-20](file://packages/plugin-api/index.d.ts#L1-L10)
- [plugins.ts:85-195](file://src/shared/plugins.ts#L85-L195)
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)

具体说明：

1. **契约先行**：在 `packages/plugin-api/index.d.ts` 增加类型、调用签名、事件与权限注释，保持版本 1 内只增不改的兼容策略。
2. **白名单登记**：在 `src/shared/plugins.ts` 的 `PLUGIN_PERMISSIONS`、`PERMISSION_RISK`、`PERMISSION_TEXT` 以及 `PLUGIN_HOOK_EVENTS` 中登记权限与事件；在 `src/plugin-host/host-functions.ts` 的 `HOST_FUNCTIONS` 中登记可由插件宿主本地直接应答的函数。未在本地登记的调用名会被转发到 Agent Host，由 Agent Host 按其白名单校验并执行。
3. **实现与校验**：在插件宿主或 Agent Host 侧实现函数体，逐项校验参数类型、长度、数值范围与权限，必要时设置等待超时与内存上限。
4. **界面呈现**：同意卡片根据 `describePermission` 返回的风险等级、名称键和描述键展示权限，高风险项在同意界面突出显示。
5. **测试补齐**：在 `src/plugin-host/plugins.test.ts` 或相应模块补充单测；特别注意 `tools/` 目录不允许存放测试文件，测试应放在源码对应的 `*.test.ts` 中。

**章节来源**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:195-230](file://src/shared/plugins.ts#L195-L230)
- [plugins.test.ts:1-40](file://src/plugin-host/plugins.test.ts#L1-L40)

## Artifacts 页面运行时能力

### 运行时结构与消息桥

Artifacts 的 HTML 页面由宿主通过自定义协议 `kettu-artifact` 提供服务，每个 Artifact 拥有独立的来源（origin）。页面运行时脚本由构建侧以 IIFE 形式注入到每个被服务的 HTML 文件开头，仅向页面暴露 `kettu.use(cap)` 以及对编辑预览、选中元素上报等能力。

- `src/shared/artifact-capabilities.ts`：定义 `RUNTIME_VERSION`、可声明能力清单 `DECLARED_CAPABILITIES`（`db`、`files`、`sample`）、需用户同意的能力 `CONSENT_CAPABILITIES`（`files`、`sample`）、消息/应答线协议与错误码解析。
- `src/shared/artifact-runtime/capabilities.ts`：页面侧的 `kettu.use` 命名空间构建器，根据宿主答应的 op 列表裁剪（`only`）并冻结命名空间；目前内建 `db`、`files`、`sample` 与 `content` 能力。
- `src/shared/artifact-runtime/runtime.ts`：页面运行时的核心，负责消息通道（桌面端为同源 `POST /_kettu/v1`，Web 客户端为端口转发）、流式应答、参数解析、编辑选中与预览、以及失败降级。
- `src/shared/artifact-runtime/page-messages.ts`：页面与客户端之间的线格式 v1，定义页面消息（选中、错误上报、锚点同步等）与客户端驱动消息（选择模式、预览、参数下发等），所有来自页面的字段均视作不可信并限制长度与形状。
- `src/main/artifacts/runtime.ts`：主进程中继，读取 `POST /_kettu/v1` 请求体（上限 8 MB），按消息类别转交 Agent Host 或编辑器处理器，流式消息以 NDJSON 逐行返回，单次应答等待 60 秒。
- `src/main/artifacts/protocol.ts`：`kettu-artifact` 协议处理器，解析版本化文件路径、强制同源校验、调用 `respondRuntime`。

**章节来源**
- [artifact-capabilities.ts:1-191](file://src/shared/artifact-capabilities.ts#L1-L191)
- [capabilities.ts:1-140](file://src/shared/artifact-runtime/capabilities.ts#L1-L140)
- [runtime.ts:1-200](file://src/shared/artifact-runtime/runtime.ts#L1-L200)
- [page-messages.ts:1-200](file://src/shared/artifact-runtime/page-messages.ts#L1-L200)
- [runtime.ts:1-181](file://src/main/artifacts/runtime.ts#L1-L181)
- [protocol.ts:1-200](file://src/main/artifacts/protocol.ts#L1-L200)

### 请求处理时序

```mermaid
sequenceDiagram
    participant Page as "Artifacts 页面（iframe）"
    participant Runtime as "page runtime（IIFE）"
    participant Main as "main/artifacts/runtime.ts"
    participant Host as "Agent Host 能力宿主"

    Page->>Runtime: "kettu.use('db')"
    Runtime->>Main: "POST /_kettu/v1 {kind:'use', cap:'db'}"
    Main->>Host: "转发消息（附带 artifactId）"
    Host-->>Main: "{ok:true, value:{ops:[...]}}"
    Main-->>Runtime: "JSON 应答"
    Runtime-->>Page: "冻结命名空间（仅保留已授权 op）"
    Page->>Runtime: "db.get(collection, id)"
    Runtime->>Main: "POST /_kettu/v1 {kind:'call', op:'get', args}"
    Main->>Host: "转发"
    Host-->>Main: "成功值或错误"
    Main-->>Runtime: "JSON 应答（错误含 code/message）"
    Runtime-->>Page: "resolve / reject"
```

**图示来源**
- [runtime.ts:100-190](file://src/shared/artifact-runtime/runtime.ts#L100-L190)
- [runtime.ts:60-140](file://src/main/artifacts/runtime.ts#L60-L140)
- [capabilities.ts:1-140](file://src/shared/artifact-runtime/capabilities.ts#L1-L140)

### 新增 Artifacts 能力的标准步骤

```mermaid
flowchart TD
    A(["新增页面能力"]) --> B["1. shared/artifact-runtime/capabilities.ts 与 shared/artifact-capabilities.ts 增加类型与 op 白名单"]
    B --> C["2. shared/artifact-runtime/runtime.ts 与 main/artifacts/runtime.ts 实现调度与中继"]
    C --> D["3. main/artifacts/policy.ts 与 guards.ts 增加来源策略、Consent 检查与守卫"]
    D --> E["4. 更新 protocol.ts 的消息与错误处理，并在 page-errors.ts 接入页面错误上报"]
    E --> F["5. 补充 runtime / policy 测试并重新构建 page runtime"]
    F --> G(["完成"])
```

**图示来源**
- [capabilities.ts:1-140](file://src/shared/artifact-runtime/capabilities.ts#L1-L140)
- [runtime.ts:1-181](file://src/main/artifacts/runtime.ts#L1-L181)
- [policy.ts:1-63](file://src/main/artifacts/policy.ts#L1-L63)
- [guards.ts:1-140](file://src/main/artifacts/guards.ts#L1-L140)

每步的落地要点：

1. **类型与白名单**：在 `DECLARED_CAPABILITIES` 或 `ConsentCapability` 中加入新能力，并在 `capabilityNamespace` 的构建器映射中注册；协议解析函数 `parseRuntimeMessage` 会校验 `cap` 名称格式。
2. **调度与中继**：页面运行时通过 `transport.call` 或 `transport.stream` 发送请求，主进程 `relayMessage` 负责超时、取消、错误封装与流式应答；`CAPABILITIES_READING` 集合中的能力（`files`、`sample`）会触发 `relay.reading(artifactId)`，将该 Artifact 切换为严格策略。
3. **来源策略与同意**：`main/artifacts/policy.ts` 中的 `mayRequest` 决定页面可加载的资源（同源、`data:`、`blob:`，以及严格模式下禁止 CDN）；`guards.ts` 的请求过滤与导航守卫阻止页面访问其他来源；需要用户同意的能力应纳入 `CONSENT_CAPABILITIES` 并记录同意状态。
4. **协议与错误**：更新 `protocol.ts` 的版本化路径解析与消息大小限制（页面消息 64 KB、运行时消息 8 MB），以及 `page-errors.ts` 的错误节流与保留策略（每页每秒 10 条、最多保存 100 个页面的最新加载错误）。
5. **测试与重建**：补充 `runtime.test.ts`、`page-messages.test.ts`、`page-errors.test.ts` 以及 `policy.test.ts`、`guards.test.ts`、`protocol.test.ts`；修改页面运行时后必须重新构建 viewers。

**章节来源**
- [artifact-capabilities.ts:1-90](file://src/shared/artifact-capabilities.ts#L1-L90)
- [runtime.ts:55-181](file://src/main/artifacts/runtime.ts#L55-L181)
- [policy.ts:1-63](file://src/main/artifacts/policy.ts#L1-L63)
- [guards.ts:1-200](file://src/main/artifacts/guards.ts#L1-L200)
- [page-errors.ts:1-95](file://src/shared/artifact-runtime/page-errors.ts#L1-L95)

### 安全边界与失败降级

- **协议来源限制**：只能在 `kettu-artifact://<originId>` 上访问对应 Artifact 的文件。`protocol.ts` 的 `runtimeRequest` 会检查请求来源头部，若 `origin` 存在且解析出的 host 与请求 URL 的 host 不一致则直接返回 404；`origins.ts` 中 `ArtifactOrigins` 只为本次运行中打开过的 Artifact 建立来源映射，并按窗口记录打开次数。
- **CSP 与权限策略**：所有 Artifact 响应都附带 `Content-Security-Policy`、`Permissions-Policy`、`Cross-Origin-Resource-Policy: same-origin`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer` 与 `Cache-Control: no-store`。声明了 `files` 或 `sample` 的 Artifact 进入严格模式，页面只能加载自身来源、`data:` 与 `blob:`，不再允许 CDN 资源。
- **iframe 页面不可信假设**：页面消息中的每个字段都在 `page-messages.ts` 中做形状、长度与枚举校验；超过 64 KB 的消息被拒绝，非法 JSON、未知 `kind`、缺少 `type` 的帧都会返回明确错误；页面错误上报受 `PageErrorLog` 限流，避免恶意页面刷爆客户端。
- **参数上限与失败降级**：`use` 请求若对应能力不在宿主允许列表中会返回 `null` 或错误；页面命名空间只保留宿主实际答应的 op，避免暴露会被拒绝的方法；调用失败时页面侧拿到带 `code`（如 `not_declared`、`not_allowed`、`too_large`、`rate_limited`、`conflict`、`not_found`、`failed`）的 `Error`。宿主返回的错误对象会在页面运行时被转换为异常；流式请求在连接断开、未收到最终应答或主动取消时以 `failed` 错误结束，页面应在 `try/catch` 或 `onEnd` 回调中处理并降级显示（例如展示本地旧数据或提示不可用），而不是假定能力始终可用。受限能力尚未同意时，`kettu.use` 会返回 `null`，页面应据此隐藏或禁用依赖该能力的入口。
- **页面可见的错误表现**：页面错误日志只保留每个页面最近一次加载的错误，客户端无需信任页面自报的路径或加载标识；`clear` 会把旧加载标记为已替换，卸载期间迟到的上报不会出现。页面中的编辑器选择消息同样受校验，只有合法形状才会触发 `selected` 回调。

**章节来源**
- [protocol.ts:1-200](file://src/main/artifacts/protocol.ts#L1-L200)
- [policy.ts:1-63](file://src/main/artifacts/policy.ts#L1-L63)
- [guards.ts:1-140](file://src/main/artifacts/guards.ts#L1-L140)
- [origins.ts:1-82](file://src/main/artifacts/origins.ts#L1-L82)
- [page-messages.ts:1-200](file://src/shared/artifact-runtime/page-messages.ts#L1-L200)
- [page-errors.ts:1-95](file://src/shared/artifact-runtime/page-errors.ts#L1-L95)

### 构建侧：page-runtime 与 viewer-parts

- **`tools/build/page-runtime.ts`**：一个 Vite 插件，在虚拟模块 `virtual:kettu-page-runtime` 中调用 Vite 的库模式构建，将页面运行时打包为单文件 IIFE（目标 `es2022`、压缩），并检查产物不含 `</script` 字样，最终以字符串模块导出供服务端在 HTML 开头注入。构建时会把运行时的真实源文件加入 watch 列表，确保改动触发重建。
- **`tools/build/viewer-parts.ts`**：面向类型查看器构建的 Vite 插件，生成 `parts.json`，记录每个 viewer 入口始终加载的文件集合，以及每种代码语言（Shiki 语法高亮）额外需要的分片文件；它识别并排除未使用的 Shiki 主题与 WASM 引擎分片，从而按语言裁剪资源体积，发布时只携带内容用到的语言资源。
- **重要约束**：`viewer-parts.ts` 在 `generateBundle` 阶段工作（仅 `apply: 'build'`），因此修改 `src/shared/artifact-runtime/runtime.ts`、`capabilities.ts` 或 `page-messages.ts` 后，必须重新构建 viewers，否则宿主注入的仍是旧的页面运行时脚本。

**章节来源**
- [page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)
- [viewer-parts.ts:1-86](file://tools/build/viewer-parts.ts#L1-L86)

## 原生插件与原生辅助程序

### 原生插件（Tier 3）契约与生命周期

原生插件是独立分发的受管本地二进制，由主进程按需下载、校验、安装并以受限 stdio JSON 行帧方式守护运行。

- **跨进程类型**（`src/shared/native-plugins.ts`）：
  - 标识与枚举：`NativePluginId`、`NATIVE_PLUGIN_ID_RE`、`NativePluginPlatform`（`darwin`/`win32`/`linux`）、`NativePluginArch`（`arm64`/`x64`）。
  - 清单条目：`NativePluginManifestEntry` 包含 `id`、`name`、`version`、`publisher`、`official`、`runtimeTier: 3`、`category`、`permissions`、`platforms`、`arches`、`binaryName`、`sizeBytes`、`sha256`、`urls`、协议版本区间 `minProtocolVersion`/`maxProtocolVersion`、可选条目级 `signature`、`signingIdentity`、`notarized`、`locales` 等。
  - 签名清单：`SignedReleaseManifest`（绑定应用版本与 Ed25519 签名）与 `SignedNativePluginChannelManifest`（schema v2，独立发布时间线）。
  - 运行时状态：`NativePluginRunState`（`off`/`starting`/`running`/`failed`，失败原因包括 `crashed`、`protocol`、`missing`、`untrusted`）、安装状态 `NativePluginInstallState`、进度 `NativePluginInstallProgress`、权限与展示描述 `NativePluginPermissionInfo`、`NativePluginRecord` 等。
  - 握手帧：`NATIVE_PLUGIN_HANDSHAKE_TYPE = 'kettu.handshake'`，通过 stdio 下发，绝不通过环境变量或命令行参数传递；包含协议版本、插件 ID，以及可选的流总线套接字路径与一次性令牌。

- **清单校验与安装**（`src/main/native-plugins/manifest.ts`）：
  - 验签：用 Ed25519 公钥校验签名清单，签名域分隔前缀 `kettu-native-plugins-manifest-v1\n` 与 `kettu-native-plugin-channel-v1\n` 防止跨用途重放；`canonicalJson` 对 JSON 递归按字典序规范化，确保签名字节稳定。
  - 限制：二进制最大 256 MiB、清单最大 512 KiB、条目最多 64 个；`sha256` 必须为 64 位小写十六进制；版本号经过 `SAFE_VERSION_RE` 校验并禁止 `..`；下载链接必须为无凭据、无控制字符的 HTTPS 地址。
  - 校验项包括：清单签名、目标平台与架构兼容性（`isNativePluginCompatible`）、协议版本区间、二进制 SHA-256 与体积核验、条目级二进制签名（`binaryName\n` + 字节）。
  - 安装：参考 `isSafeVersionSegment`、`isSafeHttpsUrl`、`decodeEd25519Signature` 等导出函数；按版本隔离目录原子落盘，保留上一可用版本并支持 `rollbackNativePluginVersion` 回滚。

- **进程宿主与生命周期**（`src/main/native-plugins/host.ts`）：
  - `ClientNativePluginHost` 负责按操作系统过滤目录、持久化受管状态 `registry.json`、统一安装/卸载/启停/更新/回滚、`checkForUpdates` 与 `update`。
  - 环境净化：`sanitizedNativeEnv` 只保留最小 `PATH`、系统目录以及平台必要的 `HOME`/`TMPDIR` 等，带出用户环境变量、Agent 密钥、API Token 或云凭据会被排除。
  - 子进程守护：`spawnManagedNativeProcess` 使用受限管道；`parseNativeStdioFrame` 校验每行 JSON（≤ 1 MiB、根为对象、`type` 合法并可选择白名单）。崩溃恢复常量：`NATIVE_PLUGIN_MAX_CRASHES = 3`、`NATIVE_PLUGIN_CRASH_WINDOW_MS = 60_000`、`NATIVE_PLUGIN_RESTART_DELAY_MS = 1_000`、`NATIVE_PLUGIN_MAX_BAD_LINES = 5`——1 分钟内崩溃 3 次自动停用，连续收到多条坏行会重启子进程。
  - 首个官方插件为 `sh.kettu.dynamic-island`，与 `native/island` 辅助程序配合。

- **IPC 通道与参数校验**（`src/main/native-plugins/ipc.ts`）：
  - `registerNativePluginIpc` 通过主进程安全注册函数注册 8 个通道：`native-plugins:list`、`install`、`uninstall`、`set-enabled`、`restart`、`check-updates`、`update`、`rollback`。
  - 每个通道声明参数个数（arity），生成时统一经安全门禁（信任来源、权限校验与就绪等待）注册；`nativePluginIdArg` 与 `nativePluginEnabledArg` 对插件 ID 与布尔开关做严格校验，非法参数直接抛出错误。

**章节来源**
- [native-plugins.ts:1-200](file://src/shared/native-plugins.ts#L1-L200)
- [manifest.ts:1-200](file://src/main/native-plugins/manifest.ts#L1-L200)
- [host.ts:1-200](file://src/main/native-plugins/host.ts#L1-L200)
- [ipc.ts:1-62](file://src/main/native-plugins/ipc.ts#L1-L62)

### 原生插件新增步骤

```mermaid
flowchart TD
    S(["新增原生插件"]) --> M["1. 编写清单条目：id、版本、平台/架构、权限、sha256、协议版本区间"]
    M --> H["2. 在 host.ts 中接入宿主生命周期：安装、启动、握手、崩溃恢复与状态持久化"]
    H --> I["3. 在 ipc.ts 注册通道并为每个参数增加校验函数"]
    I --> P["4. 签名与打包：build-native-plugins-manifest.mjs 生成签名清单，sign-native-plugin-mac.mjs 完成 macOS 签名与公证"]
    P --> E["5. 核对 electron-builder.yml 的 extraResources / asarUnpack 配置"]
    E --> R(["6. 落实失败与崩溃恢复：超时、坏帧、连续崩溃停用与回滚"])
```

**图示来源**
- [host.ts:80-200](file://src/main/native-plugins/host.ts#L80-L200)
- [ipc.ts:1-62](file://src/main/native-plugins/ipc.ts#L1-L62)
- [build-native-plugins-manifest.mjs:1-200](file://tools/workflow/build-native-plugins-manifest.mjs#L1-L200)
- [sign-native-plugin-mac.mjs:1-200](file://tools/workflow/sign-native-plugin-mac.mjs#L1-L200)

关键细节：

1. **清单与权限**：在 `NativePluginManifestEntry` 类型允许的字段内声明元数据；`permissions` 使用 `isPluginPermission` 校验（与 QuickJS 插件共享同一权限字符串体系）。条目签名针对 `binaryName\n` + 二进制字节，清单顶层签名针对域名前缀 + `canonicalJson(未签名字段)`，两者均使用发布私钥 `UPDATE_SIGNING_KEY` 对应的 Ed25519 密钥。
2. **签名与打包工具**：
   - `tools/workflow/build-native-plugins-manifest.mjs`：在发版阶段生成 `native-plugins-manifest.json`，读取 `src/main/island/protocol.ts` 中的 `ISLAND_PROTOCOL` 保持协议版本一致，读取 `src/main/update-keys.json` 的 `release.current` 公钥对签名做反向自检，未配置私钥时拒绝产出未签名清单；为二进制计算 SHA-256 并生成 mirror 与 GitHub 双线路 URL。
   - `tools/workflow/sign-native-plugin-mac.mjs`：在 macOS 发版节点上对独立二进制执行 Developer ID 签名与 Apple 公证，支持从环境变量读取 `CSC_LINK` 与 `CSC_KEY_PASSWORD`，在临时 keychain 中导入证书并调用 `codesign`（hardened runtime + 安全时间戳）与 `notarytool`，写出 `signingIdentity`/`notarized` 元数据；`MAC_SIGNED != 'true'` 时保持 ad-hoc 签名并标记 `notarized: false`。
3. **打包配置**：`electron-builder.yml` 中 `extraResources` 将 `out/helpers` 下的 `kettu-island` 放到应用资源目录（`resources/helpers/...`），`asarUnpack` 解包 `out/main/chunks/router-*.js` 等需要在 `app.asar` 外运行的脚本；macOS 的 `extendInfo` 补全相机、麦克风、文件夹等用途说明，供辅助程序请求系统权限时展示。
4. **失败与崩溃恢复**：子进程异常退出按 1 分钟内 3 次的上限自动停用并记录状态；`parseNativeStdioFrame` 对超长帧、非法 JSON、未知消息类型拒绝；`NativePluginErrorCode` 区分 `untrusted`、`integrity`、`network`、`invalid`、`not_found`、`io`；安装失败绝不落盘执行；更新失败可回滚到上一版本。

**章节来源**
- [build-native-plugins-manifest.mjs:1-200](file://tools/workflow/build-native-plugins-manifest.mjs#L1-L200)
- [sign-native-plugin-mac.mjs:1-200](file://tools/workflow/sign-native-plugin-mac.mjs#L1-L200)
- [electron-builder.yml:1-45](file://electron-builder.yml#L1-L45)
- [manifest.ts:1-120](file://src/main/native-plugins/manifest.ts#L1-L120)

### native/ 目录中现有辅助程序

本仓库 `native/` 目录当前仅包含以下五个子项目，本文档只描述当前存在的目录与角色：

| 目录 | 角色 | 调用方 / 交互方式 |
| --- | --- | --- |
| `native/browser-host` | 仅使用标准库的 Rust Native Messaging 桥接程序，为 `sh.kettu.browser` 提供 Chromium 浏览器 Native Messaging Host 能力 | 由 Chromium 浏览器作为 Native Messaging Host 启动；在 `stdin`/`stdout` 与 Kettu 桌面的本地 IPC 套接字之间全双工中继 4 字节小端长度前缀 + UTF-8 JSON 帧（每帧不超过 1 MiB） |
| `native/ios-device` | macOS 命令行工具，通过 CoreDevice 显示服务与 HID 服务串流 iOS 27 及以上物理设备的屏幕并注入触摸、键盘与硬件按键 | 由 Kettu 的设备宿主作为子进程启动，通过 stdio 按“4 字节大端长度 + 标签字节 + 载荷”的帧协议通信；支持 `list` 与 `stream --udid <UDID>` 命令 |
| `native/ios-usb-capture` | macOS 命令行工具，通过 CoreMediaIO 屏幕采集设备捕获 USB 连接的 iPhone/iPad 画面，用 VideoToolbox 编码 H.264 输出，适用于 iOS 27 之前版本 | 由设备宿主启动并保持 `stdin` 管道打开；同样使用带标签的长度前缀帧协议，仅向宿主发送视频与屏幕元数据，不发送输入事件 |
| `native/island` | macOS 灵动岛辅助程序，负责在刘海或菜单栏顶部显示会话进度、请求卡片与通知 | 由 Kettu 主进程在设置中开启 Dynamic Island 后作为子进程启动，经标准输入输出交换 1 MiB 以内的 JSON 行帧；全部界面内容由主进程构建，辅助程序不读文件、不开套接字、不联网、不主动申请系统权限 |
| `native/mcp-bridge` | 把仅支持 stdio 的 MCP 客户端（如 ACP Agent）桥接到 Kettu 本机回环 MCP 服务的转接程序 | 由 Kettu 为每个 MCP 服务交给客户端一组 `kettu-mcp-bridge mcp connect <server> --agent <agent>` 命令，环境变量传入 `KETTU_MCP_URL` 与 `KETTU_MCP_TOKEN`；客户端先以 `kettu-mcp` 协议升级连接，之后双向透传 JSON-RPC 行；仅连接回环地址，拒绝连接时输出一行错误并以状态码 1 退出 |

各辅助程序均通过各自的 `build.mjs`（如 `node native/<name>/build.mjs <目录>`）构建到 `out/helpers`，再由打包配置放入应用的 `helpers` 资源目录。`native/island` 还包含 `generate.mjs` 与 `rasterize.mjs`，在构建时从渲染进程的图标组件生成图片资源。

**章节来源**
- [README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [README.md:1-63](file://native/ios-usb-capture/README.md#L1-L63)
- [README.md:1-101](file://native/island/README.md#L1-L101)
- [README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)

## 主题、命令、角色与 Workflow 节点

### 主题：插件主题与 token 约束

- **插件主题索引**（`src/shared/plugin-themes.ts`）：已启用插件的主题文件记录在数据目录的 `plugin-themes.json` 中，条目形如 `{ id, pluginId, plugin, file }`，主题 ID 为 `<pluginId>--<slug>`，其中 slug 由主题名生成并截断至 46 字符，避免与从文件安装的主题 ID 冲突；`pluginOfTheme` 根据 ID 反查插件 ID。
- **主题加载**（`src/main/themes.ts`）：主进程读取主题文件时按 `THEME_MAX_BYTES` 限制大小、严格 UTF-8 解码并调用共享的 `parseThemeFile` 完整校验；插件主题条目同样经过 ID 前缀、文件路径是否为完整路径、是否重复等校验，不因为来自插件而跳过任何检查。主题文件的 `THEMES_VERSION` 与 `PLUGIN_THEMES_VERSION` 均由类型约束，版本不匹配的条目会被忽略。
- **tokens 约束**：界面颜色只能来自主题 token，不得在渲染层字符串或模板字面量中硬编码颜色。`tools/lint/eslint-plugin.mjs` 中的 `no-color-literals` 规则调用 `tools/lint/color-literals.mjs` 扫描字符串与模板元素中的颜色字面量并报错，提示改用 token。同一插件还包含 `no-unstable-store-selector` 规则，用于拦截 Zustand selector 返回新对象/数组而引发的 React 更新循环问题。

**章节来源**
- [plugin-themes.ts:1-48](file://src/shared/plugin-themes.ts#L1-L48)
- [themes.ts:1-200](file://src/main/themes.ts#L1-L200)
- [eslint-plugin.mjs:1-30](file://tools/lint/eslint-plugin.mjs#L1-L30)
- [color-literals.mjs:1-30](file://tools/lint/color-literals.mjs#L1-L30)

### 命令与角色

命令与角色由 Agent Host 侧注册并持久化，在设置页呈现给用户选择或执行：

- 插件可在清单的 `sh.kettu/commands` 与 `sh.kettu/roles` 子目录中携带命令与角色条目，`PLUGIN_FOLDERS` 定义了包内子目录类型（`commands`、`roles`、`workflows`、`themes`、`templates`），条目名称受 `PLUGIN_ITEM_NAME` 正则约束，宿主持久化时使用 `pluginItemId` 为它们加上 `plugin:<pluginId>:<name>` 前缀，卸载插件时一并清理。
- 新增命令或角色时，必须在 Agent Host 侧校验参数（名称格式、长度上限、引用完整性），并在设置页或对应管理界面正确呈现；与插件绑定的条目通过 `PluginSource` 与来源关系区分于用户自带或其它来源的条目。

**章节来源**
- [plugins.ts:1-80](file://src/shared/plugins.ts#L1-L80)
- [plugins.ts:225-280](file://src/shared/plugins.ts#L225-L280)

### Workflow 节点：AST 契约、执行器与编辑器

Workflow 的共享模型定义在 `src/shared/workflow.ts`，无 YAML 保真 AST 引擎在 `src/shared/workflow-ast.ts`：

- **数据契约**：`Workflow` 包含 `format: 1`、`name`、`description`、`when`、多语言 `locales`、`sendBackLimit` 与有序 `steps`；每个 `WorkflowStep` 有 `id`、`name`、`prompt`、`by`（`agent` 或 `you`）、`handIn`（`document`/`outcome`/`note`）、`outcomes`（含 `to`/`end`/`limit`）、`youReview`、`interactive`、`hint`、`reviewOf`、`tools`（MCP 与 Skills 名称列表）、可选 `role`、跨主机字段 `host`/`project` 等。常量定义上限：最多 30 步、8 个 outcome、20 个工具、默认回退上限 3、最大 20，以及文件大小 256 KB。
- **AST 引擎**：`workflow-ast.ts` 基于 `yaml` 的 `parseDocument` 做无损补丁，保留注释、键顺序、`locales`、`when`、并行 `to: [...]` 数组、多 outcome、每 outcome 的 `limit` 以及跨主机 `host`/`project` 声明；拒绝 YAML 别名（alias），要求根为映射。它导出 `WorkflowAstView`、`WorkflowAstStep`、`validateStepIdCandidate`、`defaultWorkflowYaml` 等，用于编辑器的实时校验与表单补丁。
- **执行链**：共享 AST 契约与 `Workflow` 类型 → Agent Host 执行器按步骤调度任务与会话、校验应用工具和角色、依据 outcome 决定正向流转或回退 → Renderer 编辑器的画布与 step inspector 通过 AST 函数读取和补丁节点，并在每次修改后重新校验。
- **新增节点类型或字段**：必须同时更新四处：`workflow.ts` 与 `workflow-ast.ts` 的 AST 契约与校验；Agent Host 执行器（读取新字段、执行语义与权限检查）；Renderer 编辑器表单（画布显示与 step inspector 输入项）；以及运行记录/校验问题展示（`WorkflowProblem` 的路径与文案）。

**章节来源**
- [workflow.ts:1-200](file://src/shared/workflow.ts#L1-L200)
- [workflow-ast.ts:1-200](file://src/shared/workflow-ast.ts#L1-L200)

## 契约—实现—测试对照表

以下四张表列头固定为「契约文件 / 实现文件 / 测试与校验」，用于在新增或修改扩展能力时逐项核对。

### 插件能力

| 契约文件 | 实现文件 | 测试与校验 |
| --- | --- | --- |
| `packages/plugin-api/index.d.ts`、`packages/plugin-api/README.md` | `src/plugin-host/environment.ts`、`src/plugin-host/plugins.ts`、`src/plugin-host/host-functions.ts`、`src/plugin-host/start.ts` | `src/plugin-host/plugins.test.ts`、`src/shared/plugins.test.ts` |
| `src/shared/plugins.ts`（权限白名单、风险表、设置与工具校验） | `src/plugin-host/host-functions.ts`（本地宿主函数）、Agent Host 侧函数分发 | 权限拒绝文案与上限值测试；`src/shared/plugins.test.ts` |
| `src/shared/plugin-views.ts`、`src/shared/plugin-refs.ts` | 视图/提及/链接数据校验与渲染组件（Renderer） | 视图与引用上限相关单测 |
| `src/shared/plugin-channels.ts`、`src/shared/plugin-bot-channels.ts` | 通知通道事件传递、Bot 通道事件与凭据管理 | 通道限制与事件流程测试 |
| `src/shared/plugin-host.ts`（超时、内存、崩溃窗口常量） | `src/plugin-host/environment.ts`、`src/plugin-host/plugins.ts` | 沙箱超时、内存上限、崩溃停用与恢复测试 |

### Artifacts 能力

| 契约文件 | 实现文件 | 测试与校验 |
| --- | --- | --- |
| `src/shared/artifact-capabilities.ts`（能力清单、消息协议、错误码、同意类型） | `src/main/artifacts/runtime.ts`、`src/shared/artifact-runtime/capabilities.ts` | `src/shared/artifact-runtime/runtime.test.ts`、`src/shared/artifact-runtime/page-messages.test.ts` |
| `src/shared/artifact-runtime/page-messages.ts`（页面消息与驱动消息的形状校验） | `src/shared/artifact-runtime/runtime.ts`（消息桥）、`src/main/artifacts/protocol.ts` | `src/shared/artifact-runtime/page-messages.test.ts`、`src/main/artifacts/protocol.test.ts` |
| `src/shared/artifact-runtime/page-errors.ts`（错误节流与保留策略） | 页面错误上报接入 `src/main/artifacts/protocol.ts` | `src/shared/artifact-runtime/page-errors.test.ts` |
| `src/shared/artifact-policy.ts`（CSP / CDN / 权限策略常量） | `src/main/artifacts/policy.ts`、`src/main/artifacts/guards.ts`、`src/main/artifacts/origins.ts` | `src/main/artifacts/policy.test.ts`、`src/main/artifacts/guards.test.ts` |
| `tools/build/page-runtime.ts`、`tools/build/viewer-parts.ts`（构建契约） | 页面运行时打包注入与 viewer 资源裁剪 | 构建产物检查；修改运行时后必须重新构建 viewers |

### 原生插件

| 契约文件 | 实现文件 | 测试与校验 |
| --- | --- | --- |
| `src/shared/native-plugins.ts`（ID、平台、架构、清单条目、状态与握手帧类型） | `src/main/native-plugins/manifest.ts`（验签、下载、哈希、原子落盘、回滚） | `src/main/native-plugins/manifest.test.ts` |
| `src/shared/plugins.ts` 的 `isPluginPermission`（权限字符串校验） | `src/main/native-plugins/manifest.ts` 清单权限校验 | 权限非法用例测试 |
| `src/shared/native-plugins.ts` 运行时状态与失败原因 | `src/main/native-plugins/host.ts`（进程宿主、环境净化、崩溃守护） | `src/main/native-plugins/host.test.ts` |
| `src/shared/ipc.ts` 通道类型（推断自 `ipc.ts` 引用） | `src/main/native-plugins/ipc.ts`（8 个通道与参数校验） | ID/布尔参数校验与安全门禁测试 |
| `tools/workflow/build-native-plugins-manifest.mjs`、`tools/workflow/sign-native-plugin-mac.mjs` | 发行签名、公证与元数据输出 | 签名自检、未配置私钥拒绝、ad-hoc fallback 校验 |

### 主题、命令与 Workflow 节点

| 契约文件 | 实现文件 | 测试与校验 |
| --- | --- | --- |
| `src/shared/plugin-themes.ts`（插件主题索引格式与 ID 规则） | `src/main/themes.ts`（读取、校验、安装、切换） | 主题解析与索引校验测试 |
| `src/shared/themes.ts`（主题文件格式与校验入口） | `src/main/themes.ts` | 无效 UTF-8、超限、字段非法用例 |
| `src/shared/plugins.ts`（`PLUGIN_FOLDERS`、条目名与持久化 ID 规则） | Agent Host 命令/角色注册与设置页呈现 | 条目名、参数校验与卸载清理测试 |
| `src/shared/workflow.ts`、`src/shared/workflow-ast.ts`（Workflow 与 AST 契约） | Agent Host 执行器、Renderer 编辑器画布与 step inspector | AST 补丁保真、校验问题与执行流程测试 |
| `tools/lint/eslint-plugin.mjs`、`tools/lint/color-literals.mjs`（颜色字面量规则） | 渲染层主题 token 使用约束 | 颜色/token lint 通过；`no-unstable-store-selector` 检查 |

## 验收清单

在提交任何一条扩展路径的改动前，逐项核对以下内容：

- [ ] **权限在类型与宿主两侧一致**：新增权限或能力已同时出现在契约类型与宿主白名单中；`packages/plugin-api/index.d.ts`、`src/shared/plugins.ts`、`src/plugin-host/host-functions.ts` 或 Artifacts/原生插件对应白名单无遗漏。
- [ ] **无权限调用报错文案明确**：未声明或未获同意的权限调用返回错误并指出所需权限名称；错误码覆盖 `permission_denied`、`not_declared` 等语义。
- [ ] **上限值有测试**：`status.set` 120 字符、storage 256 KB / 1,000 键、`random.bytes` 1–256 字节、`network.fetch` 256 KB、`network.download` 10 MB / 5 分钟 / 10 个文件 / 64 MB、`bots.inbound` 1 MB、Artifacts 页面消息 64 KB / 运行时消息 8 MB、原生插件清单与二进制大小、Workflow 步数与文件大小等上限均有对应测试覆盖。
- [ ] **沙箱逃逸路径已排除**：QuickJS 沙箱只暴露 `kettu`、`console` 与有限宿主函数；跨沙箱消息均按大小限制序列化；原生插件环境变量已净化且不开放本地端口；Artifacts 页面无法触达宿主对象。
- [ ] **Artifacts 页面无来源绕过**：`kettu-artifact://` 来源校验、Origin 头校验、CSP/严格模式与请求过滤均生效；页面消息形状与大小校验完整；`files`/`sample` 能力遵循同意记录。
- [ ] **原生插件签名可验证**：清单与二进制签名均可用内置发布公钥验签；SHA-256 与体积校验通过后才落盘；`kettu-native-plugins-manifest-v1` 与 `kettu-native-plugin-channel-v1` 域名前缀防止重放；未配置私钥时不产出未签名清单。
- [ ] **颜色/token lint 通过**：渲染层不含硬编码颜色字面量，ESLint 本地插件规则全部通过。
- [ ] **文档同步**：新增或变更的能力已同步更新 `packages/plugin-api/README.md`、`index.d.ts` 与相关说明文档；修改页面运行时后已重新构建 viewers；测试文件不放在 `tools/` 目录下。

## 结论

Kettu 的三条扩展路径各自独立、边界清晰，却共享同一套“能力白名单 + 用户同意 + 沙箱隔离”的安全模型：QuickJS 插件通过清单声明与权限同意在进程内沙箱中运行；Artifacts 页面通过 `kettu.use` 在不可信 iframe 中按 op 白名单获取能力；原生插件通过签名清单、哈希校验与受限 stdio 守护进程运行，并辅以 `native/` 下的本地辅助程序完成特定系统能力。

维护扩展体系的关键是保持“契约—实现—测试”三列表的一致性：任何新能力都必须先改类型与清单契约，再改宿主实现与参数校验，最后补齐测试并在同意 UI 与文档中体现。只要持续通过验收清单中的权限一致性、上限测试、沙箱隔离、来源限制、签名验证与 lint 检查，就能在不削弱安全边界的前提下扩展 Kettu 的能力。