# Plugin API 契约、视图、面板与 Bot 通道

<cite>
**本文引用的文件**
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [README.md](file://packages/plugin-api/README.md)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)
- [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)
- [plugins.ts](file://src/plugin-host/plugins.ts)
- [host-functions.ts](file://src/plugin-host/host-functions.ts)
- [tools.ts](file://src/agent-host/plugin-runtime/tools.ts)
- [views.ts](file://src/agent-host/plugin-runtime/views.ts)
- [view-data.ts](file://src/agent-host/plugin-runtime/view-data.ts)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugin-view.tsx](file://src/renderer/src/features/plugin-views/plugin-view.tsx)
- [plugin-pane.tsx](file://src/renderer/src/features/plugin-views/plugin-pane.tsx)
- [plugin-tile.tsx](file://src/renderer/src/features/plugin-views/plugin-tile.tsx)
- [plugin-mark.tsx](file://src/renderer/src/features/plugin-views/plugin-mark.tsx)
- [plugin-text.ts](file://src/renderer/src/features/plugin-views/plugin-text.ts)
- [plugin-panes.ts](file://src/renderer/src/stores/plugin-panes.ts)
- [plugin-surfaces.ts](file://src/renderer/src/stores/plugin-surfaces.ts)
- [plugin-settings.tsx](file://src/renderer/src/features/marketplace/plugin-settings.tsx)
- [plugin-home.tsx](file://src/renderer/src/features/marketplace/plugin-home.tsx)
- [plugin-actions.ts](file://src/renderer/src/features/marketplace/plugin-actions.ts)
- [plugin-mentions.ts](file://src/renderer/src/features/session/composer/plugin-mentions.ts)
- [plugin-link.tsx](file://src/renderer/src/features/session/markdown/plugin-link.tsx)
- [plugin-channels.tsx](file://src/renderer/src/features/settings/plugin-channels.tsx)
</cite>

## 目录

1. [引言与适用范围](#引言与适用范围)
2. [契约事实来源与版本策略](#契约事实来源与版本策略)
3. [Plugin API v1：全局 kettu 对象](#plugin-api-v1全局-kettu-对象)
4. [Manifest 与权限](#manifest-与权限)
5. [工具与命令](#工具与命令)
6. [设置与存储](#设置与存储)
7. [视图与面板](#视图与面板)
8. [Bot 通道](#bot-通道)
9. [排障指南](#排障指南)
10. [性能与配额](#性能与配额)
11. [结论](#结论)
12. [附录](#附录)

## 引言与适用范围

本章面向**插件作者**，说明 Kettu 插件在运行时能看到的唯一接口、清单声明所能表达的扩展点，以及这些声明如何被宿主、Agent 运行时和渲染层共同消费。阅读本章不需要先理解 Kettu 的全部内部实现，只需记住三条总原则：

1. **脚本只有一个全局对象 `kettu`**。它提供 `kettu.call(名称, ...参数)` 与 `kettu.on(名称, 监听器)` 两件事，除此之外 Kettu 的内部对象不可达。调用与事件的完整清单在 `index.d.ts` 中。
2. **界面是声明式的**。插件脚本只提供数据，从不自行绘制界面；Kettu 用自身组件校验并绘制视图，因此插件自动获得与宿主一致的外观与主题。
3. **一切能力都必须先在清单中声明**。权限、事件、工具、视图、动作、`@` 来源、链接规则、通知渠道、Bot 渠道都写在 `plugin.json` 的 `extensions["sh.kettu"]` 下；未声明的调用会失败，未声明的事件不会送达。

本章覆盖的模块包括 `plugin-host`（沙箱与激活）、`agent-host/plugin-runtime`（工具、视图、Bot 桥接）、`renderer`（视图、面板、设置与渠道界面）以及 `packages/plugin-api`（类型契约与最小示例）。档案、交易预案、研究论点、研究摘要等本地数据属于 A 股模块的范畴，不在本章逐一展开；本章只讨论插件基础设施本身。

## 契约事实来源与版本策略

### 两个权威事实来源

插件作者应把以下两个文件视为契约的唯一事实来源，二者互相补充：

| 来源 | 作用 | 内容特征 |
| --- | --- | --- |
| `index.d.ts` | 机器可读的完整契约 | `KettuCalls` 列出每个调用的参数与返回值；`KettuEvents` 列出每个事件的载荷与权限；`KettuHookResults` 列出钩子可返回的形状；清单类型 `PluginManifest` 与 `KettuPluginExtension` 定义全部字段 |
| `README.md` | 人类可读的规则说明 | 权限与调用的对应表、工具与设置的暴露方式、下载与随机数、脚本生命周期与崩溃策略、视图四种形态、面板与搜索动作、`@` 与链接、通知渠道 |

类型文件开头的注释明确了版本承诺：**在版本 1 之内，调用只会新增，绝不修改或删除**。

**本节源码**
- [index.d.ts:1-4](file://packages/plugin-api/index.d.ts#L1-L4)
- [README.md:1-6](file://packages/plugin-api/README.md#L1-L6)

### 版本 1 的兼容承诺

| 承诺 | 含义 | 对插件作者的影响 |
| --- | --- | --- |
| 只增不改 | v1 内已有调用的名称、参数顺序、返回结构保持不变 | 可以放心依赖已文档化字段 |
| 只增不删 | v1 内不会移除调用或事件 | 不必为“未来被删”做兼容分支 |
| 新增字段可忽略 | 视图数据、链接卡片等新增字段会被旧版本忽略 | 用 `api.version` 判断后再使用新字段 |
| 未知图标被忽略 | `ViewIcon` 之外的图标名不会导致整份数据失败 | 图标名拼错只会少一个图标 |

清单中的 `api` 字段与 `script` 绑定：声明了 `script` 就必须声明 `api`，当前值为 `1`；`format` 固定为 `1`。这构成“脚本请求的接口主版本”。

### 破坏性变更与弃用流程

契约文本**没有**定义运行时的弃用标记、弃用告警或回收期。因此可推导出的唯一可靠结论是：

- 任何破坏性变更都不能发生在 `api: 1` 内，只能通过新的主版本表达；
- 插件侧不应依赖未在 `index.d.ts` 中出现的字段或调用，否则不属于契约保护范围；
- 插件应在需要区分宿主能力时调用 `kettu.call('api.version')`，得到“此 Kettu 支持的最新插件 API 版本”，再决定是否使用较新的可选能力；
- 清单中的 `kettu` 字段可声明所支持的 Kettu 版本范围，用于在安装/加载阶段表达兼容期望。

> 实践建议：把“新增调用”当作可选增强而不是必需依赖。宿主版本较旧时，`kettu.call` 对未知调用会以错误拒绝，插件应捕获并降级，而不是让整个脚本崩溃。

**本节源码**
- [index.d.ts:1-4](file://packages/plugin-api/index.d.ts#L1-L4)
- [index.d.ts:1360-1446](file://packages/plugin-api/index.d.ts#L1360-L1446)
- [README.md:1-6](file://packages/plugin-api/README.md#L1-L6)

### 沙箱边界与脚本生命周期

脚本在宿主的独立沙箱中运行，只有 `kettu` 一个全局对象。它能做的仅限已授予权限的调用和已声明的事件；无论授予什么权限，脚本都不能执行系统命令、读取项目文件、申请系统权限、读取 Agent 或 GitHub 凭据、访问其他插件的数据，也不能操作 Kettu 窗口。

脚本的首次唤醒来自清单声明的某个触发点：事件、视图、搜索动作、`@` 来源、链接类型、工具或通知渠道。加载时脚本从头执行一遍，因此**监听器之外的顶层代码每次加载都会重新运行**。加载后沙箱保持驻留，变量与未完成的定时器都保留，直到发生以下情况之一：

| 卸载原因 | 说明 |
| --- | --- |
| 插件被关闭、移除、更新、回滚或从目录重新加载 | 由用户或安装流程触发 |
| 脚本超过限制 | 一次调用、监听器或定时器回调 2 秒不让出（两个钩子为 500 毫秒），或内存超过 64 MB |
| 一分钟内三次超限 | 插件被停用，直到用户重新开启 |
| 插件宿主或 Agent 宿主重启、退出或崩溃 | 沙箱随进程消失 |

脚本不会因为“空闲”被卸载；定时器既不保持脚本常驻，也不会导致脚本被卸载。一个用 `setTimeout` 轮询的脚本可以依赖“在上述情况发生前保持加载”，但**不能**依赖内存状态跨重启存活：需要恢复的状态应写入 `storage`，并在加载时读回。脚本最多持有 256 个待触发定时器和 256 个尚未应答的调用。

**本节源码**
- [README.md:65-82](file://packages/plugin-api/README.md#L65-L82)
- [plugins.ts:55-75](file://src/plugin-host/plugins.ts#L55-L75)
- [plugins.ts:150-195](file://src/plugin-host/plugins.ts#L150-L195)
- [plugins.ts:205-235](file://src/plugin-host/plugins.ts#L205-L235)

## Plugin API v1：全局 kettu 对象

### 方法签名总览

`kettu` 只有两个方法：

| 方法 | 签名要点 | 返回 | 说明 |
| --- | --- | --- | --- |
| `kettu.call` | `call(name, ...args)`，`name` 必须是 `KettuCalls` 的键，参数与返回类型由该键决定 | `Promise<结果>` | 调用失败时 Promise 拒绝，错误信息会指出缺失的权限或失败原因 |
| `kettu.on` | `on(name, listener)`，`name` 必须是 `KettuEvents` 的键 | 返回一个移除监听器的函数 | 事件监听器按事件语义执行；钩子的返回值参与宿主决策 |

`on` 的类型对钩子做了特殊处理：当事件属于 `KettuHookResults` 时，监听器可返回对应形状或 `Promise`；其他事件的返回值被忽略。示例脚本正是通过这一机制实现 `view.data`、`view.action`、`action.run`、`mention.*`、`link.card` 与两个会话钩子。

**本节源码**
- [index.d.ts:1360-1395](file://packages/plugin-api/index.d.ts#L1360-L1395)

### 调用清单（按功能域）

下表按用途归类 `KettuCalls` 中的调用。权限列来自 `README.md` 的权限表；未标权限的调用属于“无需权限”组。

| 功能域 | 调用 | 权限 | 关键约束 |
| --- | --- | --- | --- |
| 基础 | `api.version` | 无 | 返回宿主支持的最新插件 API 版本 |
| 基础 | `app.locale` | 无 | 返回界面语言标签，可随语言包扩展 |
| 基础 | `app.colorMode` | 无 | 返回 `light`、`dark` 或无窗口时的 `null` |
| 设置 | `settings.get` | 无 | 只读清单声明过的非密文设置；未声明键或密文键会失败 |
| 设置 | `settings.secret` | 无 | 读取清单声明的密文；未设置时返回 `null` |
| 随机 | `random.bytes` | 无 | 1 到 256 字节，返回小写十六进制，长度为 2 倍输入 |
| 状态行 | `status.set` | 无 | 最多 120 字符的纯文本，换行与连续空格折叠；`null` 或空串清除 |
| 存储 | `storage.get` / `storage.set` / `storage.delete` / `storage.keys` | 无 | 任意 JSON；单插件 256 KB、1000 个键；键最长 128 字符；`keys` 返回排序后的全部键 |
| 网络 | `network.fetch` | `network:<domain>` 或 `network.custom` | 默认端口 HTTPS、不跟随重定向、禁止本机与私网地址；响应体最多 256 KB |
| 网络 | `network.download` | 同上 | GET；文件上限 10 MB；句柄一次性、5 分钟、插件独占；单插件最多 10 个文件、共 64 MB |
| 网络 | `network.ws.open` / `send` / `close` | 同上 | 宿主托管 WebSocket，单插件最多 4 条；生命周期由 `network.ws.*` 事件回报 |
| 会话 | `sessions.list` | `sessions.summary` | 返回侧边栏会话摘要，可按项目、归档、数量筛选 |
| 会话 | `sessions.read` | `sessions.content` | 最新优先，默认 5 条、最多 20 条 |
| 会话 | `sessions.start` / `sessions.send` | `sessions.start` | 模式不宽于 Auto；同时最多 3 个、每天最多 10 个；只能给自己启动的会话发消息 |
| 请求 | `requests.answer` | `requests.answer` | 只能回答通知渠道告知的普通权限请求；决策仅 `allow_once` 或 `deny` |
| Bot | `bots.list` / `bots.inbound` / `bots.channelStatus` / `bots.credentials` | `bots.bridge` | 归一化外部消息、查询 Bots、回报连接状态、读取连接凭据 |
| 连接器 | `connector.session` | `kettu.connector` | 返回 Kettu Cloud Connector 的端点、hostId 与令牌 |
| 远程 | `remote.hosts.list` | `remote.hosts` | 已配对主机的脱敏摘要 |
| 远程 | `remote.forward.listPorts` / `open` / `close` / `list` | `remote.forward` | 受控回环端口隧道，隧道归属当前插件 |
| 远程 | `remote.inbox.status` / `send`、`remote.stream.send` | `remote.stream` | 流式文件收件箱与 Tier 2 轻量消息；单条 JSON 不超过 256 KiB |

说明：

- `network.custom` 不是独立调用，而是一个放宽项：允许访问插件 URL 设置项或 Bot 渠道连接 URL 字段中显式配置的源，可支持 `http://`、自定义端口与本机/私网地址，仍不跟随重定向。
- `remote.*` 与 `sync.*` 属于较新的高级能力；作者应使用 `api.version` 探测后再使用，避免在旧宿主上把“未知调用”当作致命错误。

**本节源码**
- [index.d.ts:416-580](file://packages/plugin-api/index.d.ts#L416-L580)
- [README.md:7-24](file://packages/plugin-api/README.md#L7-L24)
- [README.md:51-63](file://packages/plugin-api/README.md#L51-L63)

### 事件与钩子

事件分为三类：**通知型事件**（监听器返回值被忽略）、**钩子事件**（监听器返回值决定宿主行为，且都有截止时间）、**界面事件**（`view.*`、`action.run`、`mention.*`、`link.card`）。

| 事件 | 类别 | 权限 | 唤醒/截止 | 载荷要点 |
| --- | --- | --- | --- | --- |
| `app.locale` | 通知 | 无 | 不需要在 `events` 中声明 | `{ locale }` |
| `app.colorMode` | 通知 | 无 | 同上 | `{ colorMode }` |
| `settings.changed` | 通知 | 无 | 设置被用户或 Agent 修改 | `{ key, secret, value }`；密文的 `value` 为 `null` |
| `session.beforeSend` | 钩子 | `prompt.attach` | 500 毫秒，含插件加载时间 | `sessionId`；只有摘要权限才有 `session`，只有内容权限才有 `text` |
| `session.permissionRequested` | 钩子 | `requests.check` | 500 毫秒 | 只能返回 `deny`；Full access 模式不发送 |
| `session.started` / `toolFinished` / `turnEnded` / `needsUser` / `pullRequestChanged` | 通知 | `sessions.summary` | 会话事件 | 摘要字段；部分标题字段需要 `sessions.content` |
| `task.stepStarted` / `stepEnded`、`autofix.changed` | 通知 | `sessions.summary` | 工作流与自动修复 | 只含流程信息，不含任务正文 |
| `channel.notice` | 通知 | 无（需声明 `channels`） | 2 秒 | 通知的种类、标题、可选正文与可回答的权限请求 |
| `view.data` | 钩子 | 无 | 30 秒 | `{ view, params, locale }`，返回对应 kind 的数据 |
| `view.action` | 钩子 | 无 | 30 秒 | 动作 id、可选行 id、表单值 |
| `action.run` | 钩子 | 无 | 30 秒 | 搜索动作 id |
| `mention.search` | 钩子 | 无（需 `prompt.attach` 与 `mentions`） | 3 秒 | `{ source, query, locale }`，最多 20 项 |
| `mention.content` | 钩子 | 同上 | 5 秒 | 选中项的内容，最多 16,000 字符 |
| `link.card` | 钩子 | 无（域名须在 `network:` 权限内） | 3 秒 | 匹配到的 URL 与命名片段 |
| `botChannel.start` / `stop` / `reply` / `test` | 钩子/通知 | `bots.bridge` | 连接生命周期 | 连接引用、回复事件、草稿凭据测试 |
| `network.ws.open` / `message` / `close` / `error` | 通知 | `network` | WebSocket 生命周期 | 连接 id 与帧数据 |
| `remote.message` | 通知 | `remote.stream` | 同 ID 插件的轻量消息 | 来源主机、频道、载荷 |
| `sync.*` | 钩子 | 清单声明 `syncBackend` | 加密云同步后端 | 密文对象读写，不含明文与主密钥 |

钩子的共同规则：

- **首个返回者生效**。视图与动作取第一个非空答案；会话钩子取第一个有效返回。
- **超时即跳过**。`session.beforeSend` 与 `session.permissionRequested` 超时被跳过，不影响消息或请求本身。
- **异常被降级**。视图/动作中抛出的错误会以脚本自己的消息显示，纯文本截断到 300 字符；`@` 来源与链接卡片同理。
- **事件不保证监听器完成**。除钩子外，宿主不等待监听器；事件按发生顺序投递。

**本节源码**
- [index.d.ts:1000-1180](file://packages/plugin-api/index.d.ts#L1000-L1180)
- [README.md:84-93](file://packages/plugin-api/README.md#L84-L93)

### 返回值与错误语义

调用失败时 Promise 拒绝，错误属于宿主定义的插件请求错误。依据 `views.ts` 对错误的映射与 `tools.ts` 对错误原因的翻译，至少包括以下代码：

| 错误码 | 含义 | 典型触发 |
| --- | --- | --- |
| `not_declared` | 清单没有声明该触发点 | 用未在 `events`、`tools`、`views` 等中声明的名称唤醒插件 |
| `not_active` | 插件尚未被唤醒或已卸载 | 没有触发点唤醒脚本就发起调用 |
| `disabled` | 插件因频繁崩溃被停用 | 一分钟内三次超时或超内存 |
| `failed` | 脚本自身抛出错误或执行失败 | 监听器内的异常 |
| `timeout` | 超过调用时限 | 同步循环不让出 |
| `crashed` | 因时间或内存被宿主主动停止 | 内存超过 64 MB |
| `too_large` | 脚本或数据超过大小上限 | 脚本文件超过宿主限制 |
| `unavailable` | 宿主无法提供该能力 | 宿主重启或运行时不可用 |
| `invalid` | 请求参数或视图数据不合法 | 视图返回不符合 kind 的形状 |

权限缺失的错误会**明确指出缺少哪个权限**，这是插件作者最重要的排障线索。工具调用不会把原始错误直接抛给 Agent：`tools.ts` 会把错误翻译成可读原因（如“the plugin did not answer in time”“the plugin was turned off after it crashed too often”），保证 Agent 永远不会无限等待。

**本节源码**
- [views.ts:55-100](file://src/agent-host/plugin-runtime/views.ts#L55-L100)
- [tools.ts:90-125](file://src/agent-host/plugin-runtime/tools.ts#L90-L125)
- [plugins.ts:105-125](file://src/plugin-host/plugins.ts#L105-L125)

### Host Functions 与沙箱调用分流

`plugin-host` 内部有一张很小的本地 Host Functions 表，当前仅包含 `log` 与 `echo`，并在对象创建时冻结。分流规则是：**名称是本表的自有键就在插件宿主本地应答，否则转发给 Agent 宿主**，由 Agent 宿主从自己的清单中应答。这意味着：

- 本地函数是受控的少量基础设施能力，不是插件可扩展的注册表；
- 绝大多数 `kettu.call` 名称（设置、存储、网络、会话、Bot 等）由 Agent 宿主侧实现；
- 插件无法通过伪造名称获得宿主未实现的函数，未知名最终会以错误返回。

**本节源码**
- [host-functions.ts:1-22](file://src/plugin-host/host-functions.ts#L1-L22)
- [plugins.ts:165-185](file://src/plugin-host/plugins.ts#L165-L185)

## Manifest 与权限

### 清单顶层与 `sh.kettu` 命名空间

`plugin.json` 的顶层遵循 Agent Plugins 约定，Kettu 的扩展全部位于 `extensions["sh.kettu"]`。`sh.kettu` 是**命名空间键**，不是插件 id；插件身份由顶层 `name` 表达。

| 顶层字段 | 必填 | 含义 |
| --- | --- | --- |
| `$schema` | 是 | 清单 schema 地址 |
| `name` | 是 | 插件标识与工具名前缀的来源 |
| `displayName` / `version` / `description` | 否 | 展示与版本信息 |
| `author` / `homepage` / `repository` / `license` / `keywords` | 否 | 元数据 |
| `category` | 否 | 插件目录分类 |
| `extensions["sh.kettu"]` | 否 | Kettu 扩展配置 |

| `sh.kettu` 字段 | 必填 | 含义与校验 |
| --- | --- | --- |
| `format` | 是 | 固定为 `1` |
| `kettu` | 否 | 支持的 Kettu 版本范围，semver 表达式 |
| `category` | 否 | 扩展级分类 |
| `title` / `description` | 否 | 按语言覆盖插件标题与简介 |
| `script` | 条件 | 打包后的沙箱脚本相对路径，必须以 `./` 开头 |
| `api` | 条件 | 声明 `script` 时必填，当前为 `1` |
| `permissions` | 否 | 细粒度权限白名单 |
| `events` | 否 | 需要唤醒脚本的钩子与事件名 |
| `settings` | 否 | 插件主页展示的设置项 |
| `tools` | 否 | 暴露给 Agent 的工具，需要 `tools` 权限 |
| `views` | 否 | 声明式视图，`pane` 或 `page` |
| `actions` | 否 | 搜索/命令面板动作 |
| `mentions` | 否 | 输入框 `@` 来源，需要 `prompt.attach` |
| `links` | 否 | 回复内链识别与悬停卡片，域名须在 `network:` 权限内 |
| `channels` | 否 | 单向通知渠道 |
| `botChannels` | 否 | 双向 Bot 渠道，需要 `bots.bridge` |
| `syncBackend` | 否 | 可插拔 E2EE 同步后端，需要 `script` |

### 校验规则汇总

| 规则 | 依据字段 | 违反后的行为 |
| --- | --- | --- |
| 有 `script` 必须有 `api`，反之 `script` 必须以 `./` 开头 | `script`、`api` | 清单无效，无法加载 |
| `format` 必须为 `1` | `format` | 扩展不被识别 |
| `views`、`actions`、`mentions`、`links` 需要脚本 | 相应字段 | 声明了却没有脚本，相关入口不可用 |
| `pane` 与 `page` 互斥 | `views[]` | 同一视图不能既做会话面板又做插件主页视图 |
| `page: true` 只画在 Marketplace 插件主页 | `views[]` | 不会出现在会话中 |
| `actions` 需要脚本 | `actions` | 搜索动作无法运行 |
| `mentions` 需要 `prompt.attach` | `permissions` | 缺少权限时 `@` 菜单不会出现该来源 |
| `links.patterns` 只允许 `network:` 覆盖的主机 | `permissions` | 不符合的模式不会被识别 |
| `botChannels` 需要 `bots.bridge` | `permissions` | 连接无法建立 |
| `syncBackend` 需要 `script` | `script` | 后端无法注册 |
| `secret` 类型设置不允许默认值 | `settings` | 清单不合法或默认值被忽略 |
| `required` 仅适用于 `string`、`url`、`secret` | `settings` | 为空时插件显示“需要设置” |
| `select` 必须有候选项 | `settings` | 无法渲染选择项 |
| 工具参数仅允许 `string`、`number`、`integer`、`boolean` | `tools` | 其他类型不被支持 |
| 视图 kind 仅允许 `list`、`detail`、`form`、`actions` | `views` | 未知 kind 无法渲染 |
| 图标必须属于 `ViewIcon` 集合 | `views`、`actions`、`links` | 未知图标被静默忽略 |

**本节源码**
- [index.d.ts:1360-1446](file://packages/plugin-api/index.d.ts#L1360-L1446)
- [README.md:95-140](file://packages/plugin-api/README.md#L95-L140)

### 权限声明与 Host Functions 的对应关系

| 权限 | 风险级别 | 授予的调用/能力 |
| --- | --- | --- |
| 无 | — | `api.version`、`app.locale`、`app.colorMode`、`settings.get`、`settings.secret`、`storage.*`、`random.bytes`、`status.set` |
| `network:<domain>` / `network:*.<d>` | 普通 | 该主机或其子域上的 `network.fetch`、`network.download`、`network.ws.*` |
| `network.custom` | 普通 | 放行插件 URL 设置与 Bot 连接 URL 中显式配置的源，含 `http://`、自定义端口、本机/私网 |
| `sessions.summary` | 普通 | `sessions.list` 与会话摘要类事件 |
| `sessions.content` | 高 | `sessions.read` 与会话正文/标题字段 |
| `sessions.start` | 高 | `sessions.start`、`sessions.send` |
| `tools` | 普通 | 清单 `tools` 声明的工具函数 |
| `requests.answer` | 高 | `requests.answer`，以及通知渠道告知的请求命令与路径 |
| `prompt.attach` | 谨慎 | `session.beforeSend` 与 `@` 来源 |
| `requests.check` | 谨慎 | `session.permissionRequested` |
| `bots.bridge` | 高 | `bots.*` 调用与 `botChannel.*` 事件 |
| `kettu.connector` | 高 | `connector.session` |
| `remote.hosts` | 高 | `remote.hosts.list` |
| `remote.forward` | 高 | `remote.forward.*` |
| `remote.stream` | 高 | `remote.inbox.*`、`remote.stream.send`、`remote.message` |

### 未声明权限时的降级行为

| 场景 | 行为 | 是否静默 |
| --- | --- | --- |
| 调用未授予权限的 `kettu.call` | Promise 拒绝，错误指出权限名 | 否 |
| 监听未授予权限的事件 | 事件不会送达，脚本也不会因此被唤醒 | 是（插件侧表现为“回调没来”） |
| 缺少 `sessions.content` | 会话事件仍送达，但标题/正文变为通用文本或缺失字段 | 是（字段级降级） |
| 缺少 `prompt.attach` | `mentions` 来源不可用，`session.beforeSend` 不送达 | 是 |
| 缺少 `tools` 权限 | 清单中的工具不会出现在 Agent 的工具列表 | 是 |
| 缺少 `bots.bridge` | Bot 渠道无法启动或投递 | 否（测试会给出错误） |
| 缺少 `network:` 覆盖 | `network.fetch`/`download`/`ws` 失败；链接模式不被识别 | 否/部分静默 |
| 视图与搜索动作 | 不需要权限，但需要脚本；脚本缺失则不可用 | 否（视图显示错误） |

关键原则：**权限缺失不会“降级为成功”**。调用层面要么成功，要么以具名错误失败；只有字段级内容（如会话标题）会被隐去。

**本节源码**
- [README.md:7-24](file://packages/plugin-api/README.md#L7-L24)
- [README.md:84-93](file://packages/plugin-api/README.md#L84-L93)

### 最小示例：`plugin.json` 与 `sh.kettu/main.js`

示例插件的目录结构如下。`sh.kettu` 目录只是脚本所在位置，与命名空间键同名纯属约定；插件身份仍是清单顶层的 `name`。

```mermaid
graph TB
    ROOT["packages/plugin-api/sample"]
    MANIFEST["plugin.json<br/>顶层元数据 + extensions.sh.kettu"]
    DIR["sh.kettu 目录"]
    SCRIPT["main.js<br/>脚本入口"]
    ROOT --> MANIFEST
    ROOT --> DIR
    DIR --> SCRIPT
```

**图表源码**
- [plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)
- [main.js:1-122](file://packages/plugin-api/sample/sh.kettu/main.js#L1-L122)

示例清单声明了四个权限（`sessions.summary`、`prompt.attach`、`requests.check`、`network:hooks.example.com`）、两个钩子事件、一个 `@` 来源、一条链接规则、四个视图（其中两个是面板）、两个搜索动作。脚本则导出 `digest` 与 `post` 两个函数，并注册以下监听器：

| 监听器 | 示例作用 | 对应契约点 |
| --- | --- | --- |
| `app.locale` | 打印界面语言变化 | 无需声明即可收听的宿主事件 |
| `session.beforeSend` | 把当前会话统计作为附件附加到消息 | 需要 `prompt.attach` |
| `session.permissionRequested` | 拒绝包含递归删除命令的请求 | 需要 `requests.check` |
| `view.data` | 按视图 id 返回 list、detail、form、actions 数据 | 视图钩子 |
| `view.action` | 处理 `post` 与 `save`，返回 `notice` 或 `error` | 动作钩子 |
| `action.run` | 搜索动作打开面板或立即投递 | 搜索动作钩子 |
| `mention.search` / `mention.content` | 提供 `@` 候选项与最终附加文本 | `@` 来源 |
| `link.card` | 为匹配的链接返回摘要卡片 | 链接卡片 |

注意：示例的 `events` 只声明了两个钩子，却监听了 `app.locale`，这说明语言与配色事件**不以 `events` 声明为前提**；需要唤醒脚本的宿主事件才必须列入 `events`。另外，`links.patterns` 的主机 `hooks.example.com` 与 `network:hooks.example.com` 一致，满足“链接主机必须在网络权限内”的规则。

**本节源码**
- [plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)
- [main.js:1-122](file://packages/plugin-api/sample/sh.kettu/main.js#L1-L122)
- [README.md:142-160](file://packages/plugin-api/README.md#L142-L160)

### 打包目录约定

| 约定 | 说明 |
| --- | --- |
| 根目录放 `plugin.json` | 清单必须位于包根 |
| 脚本目录可自定义 | 示例为 `sh.kettu/`，但 `script` 字段决定真实路径 |
| `script` 使用 `./` 相对路径 | 保证沙箱加载路径明确 |
| `main.js` 通过 `exports.<名称>` 导出工具函数 | 工具名必须与清单 `tools[].name` 一致 |
| 类型引用只是编辑期辅助 | 脚本中的 `/// <reference path="../../index.d.ts" />` 不参与运行 |
| 脚本被打包/压缩后交给沙箱 | 宿主只按文本读取并执行 |

## 工具与命令

### 工具声明与参数 schema

工具在清单的 `tools` 中声明，需要 `tools` 权限。每个工具包含名称、描述与可选输入 schema。schema 是 JSON Schema 的受控子集：

| 字段 | 取值 | 说明 |
| --- | --- | --- |
| `inputSchema.type` | 固定 `object` | 参数总是一个对象 |
| `properties` | 每个参数为 `PluginManifestToolArgument` | 支持 `string`、`number`、`integer`、`boolean` |
| `required` | 字符串数组 | 缺少必填参数会返回错误 |
| `additionalProperties` | 固定 `false` | 未声明的参数被拒绝 |
| `enum` | 字符串数组 | 仅对字符串参数生效 |
| `minimum` / `maximum` | 数字 | 仅对数字与整数生效 |
| `description` | 字符串 | 展示给 Agent，帮助其正确调用 |

### 如何暴露给 Agent

宿主把每个工具以 `<plugin>__<tool>` 的形式注册到 Kettu 的 MCP 服务上，对所有 Agent 可见；工具列表**无需加载任何脚本**即可确定，因为声明来自清单。运行时会：

1. 按安装顺序收集已开启插件的工具；
2. 若两个插件生成相同服务名，**先安装者优先**，后者被记录警告并跳过；
3. 按会话的 Agent 过滤：工具元数据可限定“所有 Agent”或特定 Agent 集合；未知会话按“至少有一个 Agent 可用”处理；
4. 以 `title` 和 `description` 告诉 Agent 这是某插件的工具，并在描述中追加插件名。

### 调用链路

```mermaid
flowchart TD
    START(["Agent 调用工具"]) --> LOOKUP["按服务名查找已安装工具"]
    LOOKUP --> FOUND{"找到且插件开启"}
    FOUND -->|否| ERR1["返回错误文本<br/>插件已关闭或移除"]
    FOUND -->|是| SCOPE{"该 Agent 有权使用"}
    SCOPE -->|否| ERR2["返回错误文本<br/>用户未向该 Agent 提供"]
    SCOPE -->|是| CHECK["按清单 schema 校验参数"]
    CHECK --> VALID{"参数合法"}
    VALID -->|否| ERR3["返回具体参数错误"]
    VALID -->|是| ACTIVATE["以工具名作为触发点唤醒插件"]
    ACTIVATE --> CALL["调用脚本导出函数"]
    CALL --> OK{"执行成功"}
    OK -->|是| TEXT["序列化结果并按 100000 字符截断"]
    OK -->|否| ERR4["翻译为可读失败原因"]
    TEXT --> DONE(["返回给 Agent"])
    ERR1 --> DONE
    ERR2 --> DONE
    ERR3 --> DONE
    ERR4 --> DONE
```

**图表源码**
- [tools.ts:14-20](file://src/agent-host/plugin-runtime/tools.ts#L14-L20)
- [tools.ts:35-97](file://src/agent-host/plugin-runtime/tools.ts#L35-L97)
- [tools.ts:150-198](file://src/agent-host/plugin-runtime/tools.ts#L150-L198)
- [plugins.ts:60-70](file://src/plugin-host/plugins.ts#L60-L70)

### 参数校验与结果语义

- 参数不是对象、出现未声明键、缺少必填键、类型不符、`enum` 越界、数值超出 `minimum`/`maximum`，都会得到明确的错误文本，脚本不会被唤醒。
- 脚本收到的参数是**一个已校验的对象**，而不是位置参数数组。
- 返回值可以是字符串，也可以是任意值；非字符串会以 JSON 文本交给 Agent；`null` 视为“完成”。
- 结果超过 100,000 字符时按末尾截断，并附加说明。
- 脚本抛错、崩溃或超时都会变成错误结果，Agent 不会无限等待。
- 插件被关闭或移除后，工具立即从列表中消失。

**本节源码**
- [tools.ts:35-97](file://src/agent-host/plugin-runtime/tools.ts#L35-L97)
- [tools.ts:120-148](file://src/agent-host/plugin-runtime/tools.ts#L120-L148)
- [README.md:26-32](file://packages/plugin-api/README.md#L26-L32)

### 命令面板与搜索动作

v1 **没有**独立的“斜杠命令注册调用”。命令面板/Search 中的插件命令由清单 `actions` 声明，并通过 `action.run` 执行：

| 项目 | 规则 |
| --- | --- |
| 声明 | `actions[]`，含 `id`、按语言的 `title`、可选 `description` 与 `icon` |
| 展示 | Search 中以插件名分组列出 |
| 执行 | 唤醒脚本并调用 `action.run` |
| 返回值 | 与 `view.action` 相同：无返回表示成功，`notice` 显示提示，`error` 拒绝，`open` 打开插件的某个 `pane` 视图 |
| 前置条件 | 插件必须有脚本；动作本身不需要权限 |
| 打开限制 | `open.view` 必须是清单标记为 `pane` 的视图 |

前端装配位于 `plugin-actions.ts`（搜索动作）与 `plugin-home.tsx`（插件主页动作与视图入口）。

**本节源码**
- [README.md:122-140](file://packages/plugin-api/README.md#L122-L140)
- [index.d.ts:1280-1335](file://packages/plugin-api/index.d.ts#L1280-L1335)
- [views.ts:170-200](file://src/agent-host/plugin-runtime/views.ts#L170-L200)
- [plugin-actions.ts](file://src/renderer/src/features/marketplace/plugin-actions.ts)

## 设置与存储

### 设置项类型与校验

| 类型 | 用途 | 默认值 | 特殊规则 |
| --- | --- | --- | --- |
| `boolean` | 开关 | 可选布尔 | 无需额外校验 |
| `string` | 短文本 | 可选字符串 | 可标记必填 |
| `select` | 选项 | 可选字符串 | 必须提供 `options`，每项含 `value` 与按语言的 `title` |
| `secret` | 密文 | **不允许默认值** | 存放于系统钥匙串，只显示“已设置/未设置” |
| `url` | 地址 | 可选字符串 | 可标记必填；与 `network.custom` 配合可放行自定义源 |

通用字段包括 `key`、`title`（单语言字符串或语言映射）、`description`、`required`。`required` 只适用于 `string`、`url`、`secret`；当必填项为空时，插件在界面上呈“需要设置”状态，并在插件主页提示填写。

### 设置页如何渲染为表单

- 设置项绘制在**插件主页**（Marketplace 中的插件页面），而不是会话内；对应前端文件为 `plugin-settings.tsx`，`plugin-home.tsx` 负责页面装配。
- Agent 也可以修改设置（密文除外），因此设置的真实状态以宿主为准，界面只是读写入口。
- 设置被修改后，脚本通过 `settings.changed` 得知；密文事件只告知“改的是哪个键”，值始终为 `null`，需要时用 `settings.secret` 读取。
- 通知渠道的“哪些通知发往哪个渠道”在设置页选择，由 `plugin-channels.tsx` 承担渠道选择界面；默认不选任何种类。

### 存储作用域与配额

| 项目 | 规则 |
| --- | --- |
| 作用域 | 每个插件独立，其他插件不可读写 |
| 值类型 | 任意 JSON；未设置返回 `null` |
| 总量 | 最多 256 KB JSON |
| 键数量 | 最多 1,000 个 |
| 键长度 | 最多 128 字符 |
| 键顺序 | `storage.keys` 返回排序后的数组 |
| 生命周期 | 随插件移除而删除 |
| 超限 | `storage.set` 失败 |

### 读写与迁移注意事项

1. **顶层代码会重复执行**。脚本每次被唤醒加载都会从头运行，写存储的初始化逻辑必须幂等。
2. **不要依赖内存跨重启**。宿主或 Agent 宿主重启会清空沙箱；需要延续的状态必须落盘到 `storage`。
3. **自带 schema 版本**。契约没有内置换存储迁移机制；建议在存储中保留一个版本键，加载时按版本升级，并对缺失字段使用默认值。
4. **设置与存储分工**。用户可见、可修改的配置放 `settings`；插件内部缓存、游标、去重标记放 `storage`。密文只放 `secret` 设置。
5. **迁移时避免半写状态**。先写新键、再删旧键，最后更新版本号；中途失败时旧数据仍可用。
6. **下载句柄不是持久存储**。`network.download` 得到的句柄一次性、5 分钟有效、随脚本卸载失效，不能写入 `storage` 期待以后再用。
7. **大小预算**。把大对象拆分或压缩后再存；超过 256 KB 时 `storage.set` 会失败，应在写入前估算。

**本节源码**
- [index.d.ts:450-500](file://packages/plugin-api/index.d.ts#L450-L500)
- [README.md:26-49](file://packages/plugin-api/README.md#L26-L49)
- [plugin-settings.tsx](file://src/renderer/src/features/marketplace/plugin-settings.tsx)
- [plugin-home.tsx](file://src/renderer/src/features/marketplace/plugin-home.tsx)
- [plugin-channels.tsx](file://src/renderer/src/features/settings/plugin-channels.tsx)

## 视图与面板

### 视图种类与数据形态

视图在清单 `views` 中声明，包含 `id`、`kind`、按语言的 `title`、可选 `description` 与 `icon`；`pane` 与 `page` 互斥。视图不需要权限，但需要脚本。

| kind | 数据 | 主要限制 |
| --- | --- | --- |
| `list` | `rows`、可选 `empty`、上下文 `scope`、底部 `actions` | 超过 200 行丢弃；行标题 200、副标题 300 字符；徽章最多 4 个；行动作最多 4 个 |
| `detail` | `title`、`subtitle`、`icon`、`badges`、`fields`、Markdown `body` | 字段最多 50 个、值 500 字符；正文最多 20,000 字符，不允许 HTML |
| `form` | `fields`、`submit`、底部动作 | 字段最多 30 个；选项最多 50；文本长度默认 500、最大 2,000 |
| `actions` | 一段文本与 1 到 12 个按钮 | 文本最多 500 字符，保留换行 |

通用规则：

- 每个视图可带最多 4 个 `scope` 片段（每段 80 字符）与最多 12 个底部动作。
- 动作 `label` 最多 60 字符；`confirm` 最多 300 字符；`destructive` 动作执行前会确认。
- `open` 动作跳转到同插件的另一个视图，不执行脚本；`params` 最多 8 项、每项 200 字符。
- 同一个列表内动作 `id` 唯一，且最多一个 `primary`。
- `form` 的 `submit` 不允许 `open`；提交时把所有字段值一并交给动作。
- `page: true` 的视图只画在插件主页；`pane: true` 的视图同时成为会话侧边面板标签。

### 渲染链路

```mermaid
graph TB
    USER["用户打开面板或视图"]
    PANE["plugin-pane.tsx<br/>侧边面板外壳"]
    VIEW["plugin-view.tsx<br/>按 kind 绘制"]
    TILE["plugin-tile.tsx<br/>行与卡片"]
    MARK["plugin-mark.tsx<br/>图标与标记"]
    TEXT["plugin-text.ts<br/>文本与截断"]
    SURFACES["plugin-surfaces.ts<br/>可用视图与动作集合"]
    PANES["plugin-panes.ts<br/>打开的面板标签与参数"]
    HOST["views.ts<br/>校验并请求脚本"]
    DATA["view-data.ts<br/>形状校验"]
    SCRIPT["插件脚本 view.data"]

    USER --> PANES
    PANES --> PANE
    SURFACES --> PANES
    PANE --> VIEW
    VIEW --> TILE
    VIEW --> MARK
    VIEW --> TEXT
    VIEW --> HOST
    HOST --> DATA
    HOST --> SCRIPT
    SCRIPT --> HOST
    HOST --> VIEW
```

**图表源码**
- [plugin-view.tsx](file://src/renderer/src/features/plugin-views/plugin-view.tsx)
- [plugin-pane.tsx](file://src/renderer/src/features/plugin-views/plugin-pane.tsx)
- [plugin-tile.tsx](file://src/renderer/src/features/plugin-views/plugin-tile.tsx)
- [plugin-mark.tsx](file://src/renderer/src/features/plugin-views/plugin-mark.tsx)
- [plugin-text.ts](file://src/renderer/src/features/plugin-views/plugin-text.ts)
- [plugin-panes.ts](file://src/renderer/src/stores/plugin-panes.ts)
- [plugin-surfaces.ts](file://src/renderer/src/stores/plugin-surfaces.ts)
- [views.ts:90-125](file://src/agent-host/plugin-runtime/views.ts#L90-L125)
- [view-data.ts](file://src/agent-host/plugin-runtime/view-data.ts)

渲染职责划分：

| 模块 | 职责 |
| --- | --- |
| `plugin-surfaces.ts` | 汇总已安装且开启的插件所提供的视图与动作，作为可打开入口的集合 |
| `plugin-panes.ts` | 维护会话侧边面板中打开的插件标签及其参数；面板消失与恢复时以安装状态为准 |
| `plugin-pane.tsx` | 面板外壳，把视图 id 与参数交给视图渲染器 |
| `plugin-view.tsx` | 按 `kind` 分派到列表、详情、表单、动作四种布局，并处理动作点击与表单提交 |
| `plugin-tile.tsx` | 列表行、卡片等重复单元的呈现 |
| `plugin-mark.tsx` | 图标、徽章与插件标记 |
| `plugin-text.ts` | 文本截断、换行保留与 Markdown/纯文本区分 |

### 宿主侧校验与错误

`views.ts` 的流程是：找到清单声明 → 以 `viewTrigger` 唤醒脚本 → 以 `view.data` 钩子请求 → 取第一个非空答案 → 用 `view-data.ts` 按 kind 校验 → 成功返回数据，失败返回结构化错误。

| 情况 | 宿主返回 | 用户看到 |
| --- | --- | --- |
| 视图 id 未在清单声明 | `not_found` | 该视图不存在 |
| 没有监听器返回数据 | `failed`，附脚本抛出的消息或“未提供视图” | 视图内错误 |
| 数据不符合 kind | `invalid`，附具体原因 | 视图内错误，其他视图不受影响 |
| 脚本超过 30 秒 | `timeout` | 视图内错误 |
| 插件被停用 | `disabled` | 插件已停用 |
| 脚本崩溃 | `crashed` | 插件被停止 |
| 宿主不可用 | `unavailable` | 请求失败，而不是“插件未运行” |
| 脚本抛错 | 脚本自己的消息，截断 300 字符 | 纯文本错误 |

设计要点：**任何插件问题都只影响一个视图或一次动作**，不会让整个窗口失败；错误信息尽量使用脚本自己的话，便于用户采取行动。

### 面板的挂载点

契约明确支持的挂载点有两个：

| 挂载点 | 声明方式 | 打开方式 | 说明 |
| --- | --- | --- | --- |
| 会话侧边面板标签 | `views[].pane: true` | 侧边面板列表；搜索动作的 `open` | 以插件图标与标题展示，打开时唤醒 `view.data` |
| 插件主页 | `views[].page: true` | Marketplace 的插件页面 | 只画在插件自己的页面，用于状态、测试、连接检查 |

v1 契约**没有**提供任意状态栏控件、主区域自定义标签或托盘注册调用。若需要在状态栏附近表达信息，正确方式是 `status.set` 的一行文本（显示在插件名下方），而不是注册 UI 组件。

### 表单交互

表单视图的数据包含 `fields` 与 `submit`。字段有三种：

| 字段类型 | 值类型 | 校验 |
| --- | --- | --- |
| `switch` | 布尔 | 无额外限制 |
| `choice` | 字符串 | 值必须来自 `options` |
| `text` | 字符串 | 可设 `maxLength`（默认 500，最大 2,000）与 `required` |

交互规则：

1. 表单在 `view.data` 返回后渲染，字段 `key` 在表单内唯一；
2. `required` 文本为空时禁止提交；
3. 提交按钮触发 `view.action`，`values` 中开关为布尔、选项与文本为字符串；
4. 动作返回 `notice` 时显示提示；返回 `error` 时拒绝并展示；返回 `open` 时跳转到另一视图；无返回表示成功；
5. 除非动作打开了另一个视图，否则宿主会**重新读取**当前视图，因此表单提交后通常不需要插件主动推送刷新。

### 数据获取与刷新机制

| 触发 | 行为 |
| --- | --- |
| 打开视图或面板 | 调用 `view.data`，每次打开都重新取数 |
| 运行视图动作 | 调用 `view.action`；成功且未 `open` 时重新调用 `view.data` |
| 搜索动作的 `open` | 打开目标面板并触发该视图的 `view.data` |
| 插件被关闭/移除 | 面板显示该视图的错误；面板状态由 `plugin-panes.ts` 与安装状态对齐 |
| 重新开启插件 | 再次打开或刷新视图时唤醒脚本，恢复取数 |
| 插件主动刷新 | 契约没有推送接口；通过动作返回或用户重新打开触发 |

“视图白屏”通常不是渲染层问题，而是 `view.data` 没有返回符合 kind 的数据。见排障章节。

### 样式隔离与主题变量继承

- 插件**不能注入 CSS**，也不能自带组件；界面由宿主组件绘制，因此天然隔离，不会互相污染样式。
- 主题继承是自动的：宿主组件使用当前应用的配色与排版，插件只提供语义信息（`icon`、`badges.tone`、`mono` 等）。
- 颜色语义通过有限集合表达：徽章与链接卡片字段的 `tone` 为 `neutral`、`info`、`success`、`warning`、`danger`。
- 脚本可通过 `app.colorMode` 与 `app.colorMode` 事件得知明暗模式，用于调整**返回数据**（例如选择不同的图片或文案），而不是调整样式。
- 图标必须来自 `ViewIcon` 集合；未知图标被忽略，不会破坏整份数据。
- 链接卡片中的图片只接受 `data:` 的 PNG/JPEG/WebP（≤512 KB）或网络权限覆盖的 `https://` 地址；校验失败的图片被静默省略，不影响卡片其余部分。

> 关于 `plugin-themes.ts`：在本次核对的仓库快照中，渲染层未出现该名称的独立模块；主题继承由宿主组件完成，而不是由插件提供主题文件。插件作者不应假设存在可覆盖 CSS 变量的入口。

### 面板消失与恢复

面板的生命周期与“插件是否安装且开启”绑定：

| 事件 | 处理 |
| --- | --- |
| 插件被关闭 | 打开的面板显示该视图的错误；入口从可用集合中移除 |
| 插件被移除 | 同上，且面板状态不再保留 |
| 插件被重新开启 | 再次打开面板会重新唤醒脚本并取数，之前的内存状态不会恢复 |
| 宿主重启 | 沙箱消失；面板重新打开时按需唤醒脚本 |
| 视图 id 在更新后不存在 | 宿主返回 `not_found`，显示为视图错误 |

恢复策略建议：面板需要延续的状态（筛选条件、游标）应写入 `storage`，并在 `view.data` 中按 `params` 恢复；不要依赖面板组件或脚本内存长期存活。

**本节源码**
- [README.md:95-140](file://packages/plugin-api/README.md#L95-L140)
- [index.d.ts:620-920](file://packages/plugin-api/index.d.ts#L620-L920)
- [views.ts:90-170](file://src/agent-host/plugin-runtime/views.ts#L90-L170)
- [view-data.ts](file://src/agent-host/plugin-runtime/view-data.ts)
- [plugin-view.tsx](file://src/renderer/src/features/plugin-views/plugin-view.tsx)
- [plugin-pane.tsx](file://src/renderer/src/features/plugin-views/plugin-pane.tsx)
- [plugin-panes.ts](file://src/renderer/src/stores/plugin-panes.ts)
- [plugin-surfaces.ts](file://src/renderer/src/stores/plugin-surfaces.ts)

## Bot 通道

### 两种通道的区别

| 通道 | 清单字段 | 方向 | 事件/调用 | 用途 |
| --- | --- | --- | --- | --- |
| 单向通知渠道 | `channels` | Kettu → 插件脚本 | `channel.notice`、`requests.answer` | 把权限请求、回合结束、错误、例程、计划额度等通知送往团队聊天等外部系统 |
| 双向 Bot 渠道 | `botChannels` | 双向 | `bots.*` 调用与 `botChannel.*` 事件 | 把外部平台消息归一化后交给 Kettu 的 Bot 路由器，并把回复送回平台 |

单向渠道不需要 `bots.bridge`；双向渠道需要 `bots.bridge`。单向渠道由用户显式选择“哪些通知发往该渠道”，默认不选任何种类。

### 双向 Bot 渠道的清单字段

| 字段 | 含义 |
| --- | --- |
| `id` | 渠道标识，`bots.inbound` 与 `channelStatus` 用它定位 |
| `title` / `description` | 按语言的展示文案 |
| `shortLabel` | 胶囊或卡片上的短标签，如 `TG`、`FS`、`GH` |
| `capabilities` | 能力标记：`direct`、`group`、`pairing`、`replyModes`、`scopes`、`sharedApp` |
| `howToAsk` | 在平台上呼叫 Bot 的示例模板，如 `@{{handle}} ...` |
| `connection` | 按 Bot 独立配置连接的声明，见下表 |

`connection` 允许一个插件同时运行多个 Bot（每个 Bot 一套凭据），每个连接都有自己的身份：

| 字段 | 含义 |
| --- | --- |
| `noun` | 平台对独立机器人的称谓，如 “bot” 或 “app” |
| `help` | 凭据获取指引，显示在表单下方 |
| `fields` | 凭据字段列表，类型限 `string`、`select`、`secret`、`url`，不支持布尔；统一保存在主机钥匙串 |
| `ownerIdentity` | 发送者身份作用域：`platform` 跨机器人统一账号，`connection` 按连接隔离 |

### 消息接入、授权与投递回执

外部平台消息由插件脚本归一化为 `bots.inbound` 的入参，关键字段如下：

| 字段 | 作用 |
| --- | --- |
| `channel` | 清单 `botChannels[].id` |
| `connection` | 接收消息的连接；在共享应用渠道中用于确定消息归属的 Bot |
| `dedupId` | 平台唯一投递/消息 id，用于 24 小时幂等去重 |
| `chatId` | 会话、私聊或仓库（`owner/repo`） |
| `threadId` / `messageId` | 话题/根消息标识与用于线程回复的消息 id |
| `senderId` / `senderLabel` | 不可变的平台发送者 id 与仅用于展示的标签 |
| `isDirect` | 私聊为真，群组提及或 Webhook 为假 |
| `text` / `chatTitle` / `quoted` | 正文、群名、被引用内容（作为数据，不作为指令） |
| `files` | 最多 5 个文件，每个 1 字节到 10 MB；可用下载句柄或 base64 |
| `botHandle` | 共享应用渠道中已解析的 Bot 句柄 |
| `scope` / `externalUrl` / `deliveryId` | 作用域、外部链接、平台投递引用 |

路由结果 `BotInboundResult` 表示 Kettu 做了什么：

| `action` | 含义 |
| --- | --- |
| `routed` | 已路由给某个 Bot |
| `paired` | 触发了所有者绑定（`/pair`） |
| `command` | 被识别为命令 |
| `ignored` | 被忽略（不满足条件或护栏拦截） |
| `deduped` | 24 小时内重复投递，已去重 |

Kettu 负责 **`/pair` 所有者绑定、24 小时去重、`@handle` 路由与护栏**；插件只负责把平台事件翻译成统一结构，不重复实现这些安全逻辑。`accepted` 与可选的 `botId`、`reason` 让插件知道消息是否被接收。

回复方向使用 `botChannel.reply` 事件。载荷包含渠道、连接、Bot 身份、会话与线程标识、`deliveryId`、回复模式，以及 `{ title?, body, status?, meta? }`。`status` 可取 `accepted`、`running`、`waiting_user`、`done`、`failed`，用于把投递进度或失败原因带回平台。

### 连接生命周期

```mermaid
stateDiagram-v2
    [*] --> Off
    Off --> Connecting : "botChannel.start"
    Connecting --> Connected : "bots.channelStatus connected"
    Connecting --> Error : "bots.channelStatus error"
    Connected --> Reconnecting : "连接中断"
    Reconnecting --> Connected : "恢复"
    Reconnecting --> Error : "重试失败或冲突"
    Connected --> Off : "botChannel.stop"
    Reconnecting --> Off : "botChannel.stop"
    Error --> Off : "botChannel.stop"
    Error --> Connecting : "重新启动"
```

**图表源码**
- [index.d.ts:100-135](file://packages/plugin-api/index.d.ts#L100-L135)
- [index.d.ts:1180-1220](file://packages/plugin-api/index.d.ts#L1180-L1220)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)

生命周期相关调用与事件：

| 名称 | 方向 | 作用 |
| --- | --- | --- |
| `botChannel.start` | 宿主 → 脚本 | 开始维护某个 Bot 的连接，或渠道的共享连接 |
| `botChannel.stop` | 宿主 → 脚本 | 停止连接 |
| `botChannel.test` | 宿主 → 脚本 | 检查连接；`draft` 表示用户正在输入凭据，只有返回 `ok` 且带 `identity` 才会保留 |
| `bots.channelStatus` | 脚本 → 宿主 | 回报 `off`、`connecting`、`connected`、`reconnecting`、`error`，可带 `detail`、`identity`、`conflict` |
| `bots.credentials` | 脚本 → 宿主 | 按清单字段键读取当前连接的凭据，包括测试中的草稿 |
| `bots.list` | 脚本 → 宿主 | 列出该渠道当前启用的 Bots 与默认 Bot |
| `botChannel.reply` | 宿主 → 脚本 | 把 Bot 回复或例程失败告警送回平台 |

`BotChannelTestResult` 中：`ok` 表示可用；`identity` 是平台身份（如 Telegram bot id、飞书 App ID），共享应用渠道还必须唯一，宿主会拒绝另一个 Bot 已使用的身份；`label` 表示设置连接到的对象；`conflict` 表示平台反馈“还有别处在接收这个 Bot 的消息”。

`BotChannelBotSummary` 还包含 `paused`、`isDefault`、`replyMode` 与 `scope`。回复模式 `BotChannelReplyMode` 的取值为 `review_first`、`auto`、`kettu_only`、`summary`、`full`，用于表达该 Bot 的回复策略；插件应把宿主给出的模式原样使用，而不是自行推断。

### 桥接职责

`agent-host/plugin-runtime/channels.ts` 是双向 Bot 渠道的桥接层，其职责是把契约两侧连接起来：

1. **上行**：把脚本的 `bots.inbound`、`bots.channelStatus`、`bots.credentials`、`bots.list` 交给 Kettu 的 Bot 路由与凭据存储；
2. **下行**：把宿主的 `botChannel.start`、`stop`、`reply`、`test` 事件投递给已唤醒的插件脚本；
3. **连接隔离**：按 `channel` 与 `connection` 区分不同 Bot，避免共享应用场景下消息串台；
4. **回执关联**：保留 `deliveryId`、`messageId`、`threadId`，使回复能回到正确的线程；
5. **错误与冲突**：把连接状态与冲突标记回传给脚本，由脚本决定如何提示用户。

渲染侧的通知渠道选择界面位于 `plugin-channels.tsx`；双向 Bot 渠道的配置界面依附于插件主页/设置装配。在本次核对的快照中，未发现名为 `plugin-channels.ts` 或 `plugin-bot-channels.ts` 的独立模块；渠道契约以清单字段与 `bots.*`、`botChannel.*` 为准，界面文件为 `plugin-channels.tsx` 与 `plugin-home.tsx`。

### 单向通知渠道与权限请求

- 清单 `channels` 声明 `id`、按语言的 `title`、可选 `description`。
- 用户在设置页为每个渠道选择接收哪些通知种类；默认全部关闭。
- 通知以 `channel.notice` 到达，包含 `channel`、`kind`（`permission`、`turnEnded`、`error`、`routines`、`planLimits`）、`title`（≤200 字符）、可选 `text`（≤500 字符）与可选的 `request`。
- 没有 `sessions.content` 时，会话类通知的标题使用该种类的通用文本；计划额度与暂停的例程始终带自己的内容。
- 投递在插件队列中等待，并受调用时限约束；慢渠道不会拖慢 Kettu 自身通知。监听器超过 2 秒会被停止。
- 若通知是普通权限请求且插件有 `requests.answer`，`request` 会带 `id`、工具标题、类型、命令与路径；插件可用 `requests.answer` 回传 `allow_once` 或 `deny`。问题、计划或多步命令不能这样回答，且永远不能回传“始终允许”。

**本节源码**
- [README.md:162-175](file://packages/plugin-api/README.md#L162-L175)
- [index.d.ts:580-650](file://packages/plugin-api/index.d.ts#L580-L650)
- [index.d.ts:100-200](file://packages/plugin-api/index.d.ts#L100-L200)
- [index.d.ts:1180-1230](file://packages/plugin-api/index.d.ts#L1180-L1230)
- [channels.ts](file://src/agent-host/plugin-runtime/channels.ts)
- [plugin-channels.tsx](file://src/renderer/src/features/settings/plugin-channels.tsx)

## 排障指南

### API 未定义或脚本没有运行

| 可能原因 | 排查步骤 |
| --- | --- |
| 脚本从未被唤醒 | 确认清单是否有对应触发点（事件、视图、动作、工具、`@`、链接、渠道）；打开一次视图或运行一次动作再看日志 |
| `script` 路径错误或未以 `./` 开头 | 检查清单 `script` 与包内实际路径 |
| 缺少 `api` 或 `format` 不为 `1` | 修正清单；有脚本必须有 `api: 1` |
| 脚本超过宿主大小上限 | 查看宿主日志中的 `too_large` |
| 插件被停用 | 查看状态是否为 `disabled`；一分钟内三次超限会停用，需用户重新开启 |
| 把浏览器/渲染层 API 当作插件 API | 插件沙箱只有 `kettu`；不要使用 `window`、`document`、Node 模块 |
| `../../index.d.ts` 引用被误认为运行依赖 | 它只是编辑期类型辅助，不参与运行 |

### 权限未声明

1. 阅读错误文本——它会指出缺失的权限名；
2. 在 `permissions` 中加入对应项；网络类权限要精确到主机，或使用 `network:*.<domain>` 覆盖子域；
3. 需要 `http://`、自定义端口或本机/私网地址时，声明 `network.custom`，并在插件 URL 设置或 Bot 连接 URL 字段中显式配置该源；
4. 权限是“按已安装版本”由用户同意的；更新插件后若新增权限，需要用户重新确认；
5. 事件没有送达但调用正常时，检查是**事件权限**而非调用权限缺失，例如 `sessions.summary` 与 `sessions.content` 的区别。

### 工具没有出现在会话中

| 检查项 | 说明 |
| --- | --- |
| 是否声明 `tools` 权限 | 没有该权限，工具不会注册 |
| 清单 `tools` 是否有该工具 | 工具列表完全来自清单，不来自运行时注册 |
| 插件是否开启 | 关闭或移除后工具立即消失 |
| 服务名是否冲突 | `<plugin>__<tool>` 与另一个插件重复时，先安装者优先 |
| 当前 Agent 是否被允许 | 工具可限定给特定 Agent；换个 Agent 或在无会话场景验证 |
| 参数是否合法 | 非法参数会返回错误，但工具本身仍在列表里 |
| 脚本是否导出同名函数 | 工具名必须与 `exports.<名称>` 一致 |
| 插件是否被停用 | 频繁超时/超内存会停用，调用返回“已关闭”类错误 |

### 视图白屏或不刷新

1. **确认视图 id**：`view.data` 收到的 `view` 必须与清单 `views[].id` 完全一致；
2. **确认有返回值**：宿主取第一个非空答案；所有监听器都返回 `undefined` 会得到“未提供视图”；
3. **确认形状与 kind 匹配**：`list` 必须有 `rows`；`form` 必须有 `fields` 与 `submit`；`actions` 必须有 `actions`；`detail` 可为空但通常需要标题或字段；
4. **检查限制**：超过 200 行会被丢弃；列表类数据的其他越界会被拒绝，而不是静默裁剪；
5. **检查 30 秒时限**：慢查询会导致 `timeout`；
6. **检查动作返回**：动作返回 `open` 会切换视图；返回 `error` 会拒绝；无返回才会触发重新读取；
7. **检查插件状态**：`disabled`、`crashed`、`unavailable` 都会显示为视图错误；
8. **面板不出现**：确认视图有 `pane: true`，且插件有脚本；`page: true` 的视图不会出现在会话中。

### 主题变量失效或样式异常

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 插件自带颜色不生效 | 契约不允许注入 CSS 或自定义组件 | 使用 `tone` 与 `icon` 等语义字段 |
| 图标不显示 | 图标名不在 `ViewIcon` 集合 | 改用受支持的图标名；未知图标会被忽略 |
| 图片不显示 | 不是 `data:` 的 PNG/JPEG/WebP，或 `https://` 主机不在网络权限内 | 修正格式或补充权限；失败图片会被静默省略 |
| 明暗模式不匹配 | 未监听 `app.colorMode` | 监听事件并按需切换数据 |
| 期望覆盖主题变量 | 不存在这样的入口 | 依赖宿主组件自动继承主题 |

### Bot 消息未投递

按以下顺序排查：

1. **权限与声明**：`botChannels` 是否存在，`bots.bridge` 是否声明；
2. **连接是否启动**：是否收到 `botChannel.start`，是否回报过 `connected`；
3. **凭据是否有效**：用 `botChannel.test` 验证；草稿模式必须返回 `ok` 且带 `identity`；
4. **是否冲突**：`channelStatus` 或 `test` 的 `conflict` 为真，说明另一个地方也在接收同一 Bot 的消息；
5. **是否被去重**：同一 `dedupId` 在 24 小时内重复投递会得到 `deduped`；
6. **是否被路由忽略**：检查 `action` 是否为 `ignored`，以及 `reason`；
7. **作用域是否匹配**：共享应用中的 `scope` 与 Bot 渠道作用域不匹配会被忽略；
8. **文件是否有效**：下载句柄一次性、5 分钟有效、仅限下载它的插件；过期或复用的句柄会让调用失败；base64 文件受单次调用 1 MB JSON 限制；
9. **回复模式**：`review_first` 等模式可能要求先审阅，不会立即外发；
10. **通知渠道未投递**：单向渠道需要在设置页为它勾选通知种类，默认不接收任何通知；监听器超过 2 秒会被停止。

### 其他常见问题

| 现象 | 排查 |
| --- | --- |
| 设置显示“需要设置” | 必填的 `string`、`url` 或 `secret` 为空；在插件主页填写 |
| `settings.get` 失败 | 键未在清单声明，或该键是 `secret`；密文用 `settings.secret` |
| 存储写入失败 | 超过 256 KB 或 1,000 个键，或键超过 128 字符 |
| 轮询停止 | 宿主重启或插件被停用；脚本不会因空闲被卸载，但内存状态会随重启丢失 |
| 会话事件缺少正文 | 只有 `sessions.summary`，没有 `sessions.content` |
| `@` 菜单没有插件来源 | 未声明 `mentions`，或缺少 `prompt.attach` |
| 链接没有卡片 | 主机不在 `network:` 权限内，模式不匹配，或没有监听器在 3 秒内返回 |
| 权限请求无法从外部回答 | 只有普通权限请求可答；问题、计划、多步命令不可答；需要 `requests.answer` |

## 性能与配额

| 资源 | 限制 | 设计建议 |
| --- | --- | --- |
| 单次脚本执行 | 2 秒不让出即停止；钩子 500 毫秒 | 避免同步长循环；把重活拆成异步步骤 |
| 内存 | 64 MB | 流式处理大文本；不要把整份会话读入内存 |
| 崩溃容忍 | 一分钟三次即停用 | 捕获异常并降级，不要让未处理拒绝反复触发 |
| 定时器 | 最多 256 个待触发 | 复用定时器；在卸载前清理 |
| 未完成调用 | 最多 256 个 | 控制并发；为请求设置超时 |
| 网络响应 | 256 KB 文本；下载 10 MB | 大文件用下载句柄，不塞进 JSON |
| 下载缓存 | 10 个文件、64 MB、5 分钟 | 用后即弃；不要长期持有句柄 |
| WebSocket | 单插件 4 条 | 复用连接；用 `network.ws.close` 主动释放 |
| 工具结果 | 100,000 字符 | 返回摘要与定位信息，而不是整份数据 |
| 视图 | 200 行、30 秒、字段/动作数量上限 | 分页或按需打开详情；`view.data` 只取必要数据 |
| 表单 | 30 个字段、选项 50、文本 2,000 | 把复杂编辑拆成多个视图 |
| 存储 | 256 KB、1,000 键 | 只存索引与游标；大对象放外部系统 |
| 会话读取 | 默认 5 条、最多 20 条 | 用 `before` 分页，而不是一次读全 |
| 会话启动 | 同时 3 个、每天 10 个、模式不宽于 Auto | 批量任务要排队并提示用户 |
| `@` 与链接 | 20 项、3 秒、48,000 字符总量 | 菜单只列候选；内容在选中后按需生成 |

**本节源码**
- [README.md:26-49](file://packages/plugin-api/README.md#L26-L49)
- [README.md:51-82](file://packages/plugin-api/README.md#L51-L82)
- [index.d.ts:416-580](file://packages/plugin-api/index.d.ts#L416-L580)
- [tools.ts:14-20](file://src/agent-host/plugin-runtime/tools.ts#L14-L20)

## 结论

本章把插件作者需要遵守的契约归纳为四层：

1. **接口层**：`kettu.call` 与 `kettu.on` 是唯一入口；v1 只增不改不删；权限缺失以具名错误拒绝，而不是静默成功。
2. **声明层**：`plugin.json` 的 `extensions["sh.kettu"]` 决定插件能做什么、会被什么唤醒、在界面上出现什么；`sh.kettu` 是命名空间而不是插件 id。
3. **运行时层**：工具在清单中定义、经 MCP 暴露、由参数校验与超时保护；视图由宿主校验并绘制；Bot 渠道由 `bots.*` 与 `botChannel.*` 桥接，授权、去重与路由由 Kettu 负责。
4. **界面层**：视图是数据而不是组件，主题与样式天然隔离；面板与插件主页是两个明确挂载点；表单通过 `view.action` 提交并在成功后重新取数。

对插件作者的最终建议是：**把契约文本当作唯一依据，把权限当作显式能力开关，把状态放进存储而不是内存，把错误写成用户能照做的句子。** 遵循这四点，插件在宿主重启、版本升级与用户权限变化时都能保持可预期。

## 附录

### 附录 A：调用—权限速查

| 调用 | 权限 |
| --- | --- |
| `api.version`、`app.locale`、`app.colorMode` | 无 |
| `settings.get`、`settings.secret`、`storage.*`、`random.bytes`、`status.set` | 无 |
| `network.fetch`、`network.download`、`network.ws.*` | `network:<domain>` 或 `network.custom` |
| `sessions.list` | `sessions.summary` |
| `sessions.read` | `sessions.content` |
| `sessions.start`、`sessions.send` | `sessions.start` |
| `requests.answer` | `requests.answer` |
| `bots.*` | `bots.bridge` |
| `connector.session` | `kettu.connector` |
| `remote.hosts.list` | `remote.hosts` |
| `remote.forward.*` | `remote.forward` |
| `remote.inbox.*`、`remote.stream.send` | `remote.stream` |

### 附录 B：错误码与用户可见含义

| 错误码 | 建议的插件处理 |
| --- | --- |
| `not_declared` | 检查清单触发点；不要用未声明的名称唤醒 |
| `not_active` | 确保有触发点先唤醒脚本；必要时由视图/动作触发 |
| `disabled` | 提示用户重新开启；修复超时或内存问题 |
| `failed` | 读取脚本自身消息；把错误写给用户看 |
| `timeout` | 缩小工作量或分页；避免同步阻塞 |
| `crashed` | 检查内存与长循环 |
| `too_large` | 减小脚本体积 |
| `unavailable` | 宿主重启或能力不可用，稍后重试 |
| `invalid` | 按 `view-data` 的校验规则修正返回形状 |

### 附录 C：契约与实现路径对照

| 能力 | 契约位置 | 宿主/运行时实现 | 渲染层 |
| --- | --- | --- | --- |
| 调用与事件 | `index.d.ts` 的 `KettuCalls`、`KettuEvents` | `plugins.ts`、`host-functions.ts` | — |
| 权限与清单 | `index.d.ts` 的 `PluginManifest` | `plugins.ts` 的激活检查 | `plugin-home.tsx` |
| 工具 | `tools` 与 `PluginManifestTool` | `tools.ts` | — |
| 视图数据校验 | `ViewData` 系列类型 | `views.ts`、`view-data.ts` | `plugin-view.tsx` |
| 面板 | `views[].pane` | `views.ts` | `plugin-pane.tsx`、`plugin-panes.ts`、`plugin-surfaces.ts` |
| 列表单元与图标 | `ViewRow`、`ViewIcon` | `view-data.ts` | `plugin-tile.tsx`、`plugin-mark.tsx`、`plugin-text.ts` |
| 设置 | `PluginManifestSetting` | 设置存储与 `settings.*` | `plugin-settings.tsx` |
| 通知渠道 | `channels`、`ChannelNotice` | `requests.answer` 等 | `plugin-channels.tsx` |
| Bot 渠道 | `botChannels`、`bots.*`、`botChannel.*` | `channels.ts` | 插件主页/设置装配 |
| `@` 来源 | `mentions`、`mention.*` | 事件桥接 | `plugin-mentions.ts` |
| 链接卡片 | `links`、`link.card` | 事件桥接与主机校验 | `plugin-link.tsx` |
| 搜索动作 | `actions`、`action.run` | `views.ts` | `plugin-actions.ts` |
| 示例 | `plugin.json`、`main.js` | — | — |

> 说明：前端文件的职责按目录与命名归类；契约行为以 `index.d.ts` 与 `README.md` 为准，具体实现细节以对应源码为准。本章不构成任何投资建议。