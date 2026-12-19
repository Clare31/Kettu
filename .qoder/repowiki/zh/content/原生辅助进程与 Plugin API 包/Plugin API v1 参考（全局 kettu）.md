# Plugin API v1 参考（全局 kettu）

<cite>
**本文引用的文件**
- [README.md](file://packages/plugin-api/README.md)
- [index.d.ts](file://packages/plugin-api/index.d.ts)
- [package.json](file://packages/plugin-api/package.json)
- [tsconfig.json](file://packages/plugin-api/tsconfig.json)
- [plugin.json](file://packages/plugin-api/sample/plugin.json)
- [main.js](file://packages/plugin-api/sample/sh.kettu/main.js)
- [package.json（根）](file://package.json)
</cite>

## 目录

1. [沙箱契约](#沙箱契约)
2. [权限](#权限)
3. [调用参考](#调用参考)
4. [工具](#工具)
5. [设置](#设置)
6. [事件与钩子](#事件与钩子)
7. [界面表面](#界面表面)
8. [脚本生命周期与限额](#脚本生命周期与限额)
9. [开发与类型校验](#开发与类型校验)
10. [常见问题](#常见问题)
11. [小结](#小结)

## 沙箱契约

插件脚本运行在宿主为其单独创建的 QuickJS 沙箱中。脚本能看到的 Kettu 入口只有全局 `kettu`：`kettu.call(name, ...args)` 返回一个 Promise，解析为对应调用的结果；`kettu.on(name, listener)` 订阅事件，并返回一个用于移除该监听器的函数。Kettu 的窗口、文件系统、项目文件、系统权限、Agent 或 GitHub 凭据、其他插件的数据都无法从脚本直接访问。

沙箱还提供少量基础能力，它们不是 Kettu 的 API 表面，但脚本可以正常使用：

| 全局 | 作用 |
| --- | --- |
| `kettu` | 唯一的 Kettu 调用与事件入口 |
| `console` | 插件自己的日志，每行进入 Kettu 日志并带插件名 |
| `setTimeout` / `clearTimeout` | 定时器与取消定时器，返回数字 id |
| `module` / `exports` | CommonJS 模块对象，用于导出工具函数 |

`index.d.ts` 是 API 的单一事实来源，其中 `KettuCalls` 列出每个调用的参数与返回值，`KettuEvents` 列出每个事件及其 payload；需要权限的调用会在类型注释中写明权限名。版本 1 内只增加调用与事件，不改变、不删除已有条目；会破坏兼容性的变化属于新的 API 版本。插件在 manifest 的 `extensions["sh.kettu"].api` 中声明自己面向的版本，当前为 `1`。

包 `kettu-plugin-api@1.0.0` 是私有的，不发布到公共 registry，与宿主同步演进；它的 `types` 指向 `index.d.ts`。该目录下的类型、README 与示例使用 MIT 许可，插件可以把 `index.d.ts` 复制到自己的仓库；Kettu 其余部分使用 AGPL-3.0。

```mermaid
graph TB
    subgraph Sandbox["QuickJS 沙箱（每个插件独立）"]
        Script["插件脚本<br/>顶层代码与 kettu.on 监听器"]
        KettuGlobal["全局 kettu"]
        Basics["console / setTimeout / clearTimeout / module.exports"]
    end

    subgraph Host["Kettu 宿主"]
        Bridge["调用与事件桥"]
        Registry["清单注册表<br/>permissions / events / tools / views / actions / mentions / links / channels"]
        Store["插件存储 / 设置 / 系统钥匙串"]
        Net["网络出口<br/>域名与地址校验"]
        UI["桌面端与 Web 客户端<br/>声明式视图渲染"]
        MCP["MCP 服务<br/>plugin__tool"]
    end

    Script --> KettuGlobal
    KettuGlobal -->|"kettu.call(name, ...args)"| Bridge
    Bridge -->|"kettu.on 事件"| Script
    Registry --> Bridge
    Bridge --> Store
    Bridge --> Net
    Bridge --> UI
    Bridge --> MCP
```

**图表来源**
- [index.d.ts:1205-1226](file://packages/plugin-api/index.d.ts#L1205-L1226)
- [index.d.ts:1442-1446](file://packages/plugin-api/index.d.ts#L1442-L1446)
- [README.md:1-5](file://packages/plugin-api/README.md#L1-L5)

**章节来源**
- [README.md:1-5](file://packages/plugin-api/README.md#L1-L5)
- [index.d.ts:1205-1226](file://packages/plugin-api/index.d.ts#L1205-L1226)
- [index.d.ts:1442-1446](file://packages/plugin-api/index.d.ts#L1442-L1446)
- [package.json:1-8](file://packages/plugin-api/package.json#L1-L8)

## 权限

插件在 manifest 的 `extensions["sh.kettu"].permissions` 中申请权限。脚本只能使用用户针对当前已安装版本同意的权限所对应的调用；如果调用缺少所需权限，会以一条指名该权限的错误失败。用户按已安装版本逐次同意权限，因此插件升级后新增的权限需要重新获得同意。

| 权限 | 风险 | 可用调用 | 说明 |
| --- | --- | --- | --- |
| `none` | — | `api.version`、`app.locale`、`app.colorMode`、`settings.get`、`settings.secret`、`storage.*`、`random.bytes`、`status.set` | 这些调用不需要在 `permissions` 中声明 |
| `network:<domain>`、`network:*.<domain>` | normal | 对应主机的 `network.fetch`、`network.download` | `network:<domain>` 覆盖该主机；`network:*.<domain>` 覆盖 `<domain>` 下的任意子域 |
| `sessions.summary` | normal | `sessions.list` | 只读取会话摘要信息，不读取会话内容 |
| `sessions.content` | high | `sessions.read` | 读取会话轮次，属于高敏感权限 |
| `sessions.start` | high | `sessions.start`、`sessions.send` | 可以创建会话并向该插件自己创建的会话发送消息 |
| `tools` | normal | manifest `tools` 中声明的工具函数 | 这些函数由 Agent 调用，不是脚本主动调用 |
| `requests.answer` | high | `requests.answer`；以及某条渠道通知告知它的请求所带的命令与路径 | 会把 Agent 请求执行的命令暴露给插件，安装时会明确告知用户 |
| `prompt.attach`、`requests.check` | caution | `session.beforeSend`、`session.permissionRequested`；其中 `prompt.attach` 还覆盖 `@` 引用来源 | 这两个钩子会影响用户消息或工具授权流程，需要谨慎使用 |

补充说明：

- 网络权限默认只允许默认端口的 HTTPS，不跟随重定向，并禁止访问本机或私网地址。
- 类型中还声明了 `network.custom`：当插件在自身的 URL 设置项或 Bot 渠道连接 URL 字段中显式配置了源时，可以放行 `http://`、自定义端口及本机/私网地址，但仍不跟随重定向。
- `index.d.ts` 的 `PluginPermission` 还包含 `bots.bridge`、`kettu.connector` 等扩展权限，它们对应扩展命名空间；本页不展开这些扩展的宿主协议。

权限并不是“脚本能不能运行”的开关，而是“脚本能调用哪些 API”的白名单。即使获得了全部权限，脚本仍然不能执行命令、读取项目文件、申请系统权限、读取 Agent 或 GitHub 凭据、访问其他插件的数据，也不能操作 Kettu 窗口。

**章节来源**
- [README.md:7-20](file://packages/plugin-api/README.md#L7-L20)
- [index.d.ts:394-598](file://packages/plugin-api/index.d.ts#L394-L598)
- [index.d.ts:1236-1242](file://packages/plugin-api/index.d.ts#L1236-L1242)

## 调用参考

### api 与 app

| 调用 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `api.version` | 无 | `number` | 当前 Kettu 支持的最新插件 API 版本 |
| `app.locale` | 无 | `PluginLocale` | 界面语言标签，例如 `en`、`zh-CN`，也可能随语言包扩展为其他字符串 |
| `app.colorMode` | 无 | `'light' \| 'dark' \| null` | 窗口颜色模式；没有窗口时返回 `null` |

这三个调用都不需要权限。

### 设置

| 调用 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `settings.get` | `key: string` | `string \| boolean` | 读取 manifest 声明的非 secret 设置项的当前值；未设置时返回默认值。读取未声明的键或 secret 会失败 |
| `settings.secret` | `key: string` | `string \| null` | 读取 manifest 声明的 secret；尚未设置时返回 `null` |

设置变化通过 `settings.changed` 事件通知脚本。事件 payload 包含 `key`、`secret` 和 `value`；secret 的值不会发送，`value` 为 `null` 且 `secret` 为 `true`，脚本应改用 `settings.secret` 读取。

### 存储、随机数与状态

| 调用 | 参数 | 返回值 | 说明 |
| --- | --- | --- | --- |
| `storage.get` | `key: string` | `unknown` | 读取插件自己的存储；键不存在时返回 `null` |
| `storage.set` | `key: string`、`value: unknown` | `null` | 写入任意 JSON 值；超过配额时失败 |
| `storage.delete` | `key: string` | `null` | 删除一个键 |
| `storage.keys` | 无 | `string[]` | 返回全部键，已排序 |
| `random.bytes` | `length: number` | `string` | 从系统密码学随机源取 1 到 256 字节，输出小写十六进制，长度为 `2 * length` 个字符 |
| `status.set` | `text: string \| null` | `null` | 在插件名称下显示一行状态；`null` 或空字符串清除 |

存储限制：

- 全部存储最多 256 KB JSON。
- 最多 1,000 个键，每个键最多 128 个字符。
- 超过上限时 `storage.set` 失败。
- 存储随插件删除而删除，不随脚本卸载而清空。

`status.set` 的限制：

- 纯文本，最多 120 个字符。
- 换行和连续空格会折叠为一个空格。
- 不改变 Kettu 判断的插件状态（就绪、需要设置、关闭、崩溃后停止等）。
- 不需要权限。

### 网络

| 调用 | 参数 | 返回值 | 权限与限制 |
| --- | --- | --- | --- |
| `network.fetch` | `url: string`、`init?: FetchInit` | `FetchResponse` | 需要 `network:<domain>` 或 `network:*.<domain>`；默认端口 HTTPS，不跟随重定向，禁止本机/私网地址 |
| `network.download` | `url: string`、`init?: DownloadInit` | `DownloadResponse` | 与 `network.fetch` 相同的网络权限规则；执行 GET，单文件最多 10 MB |

`network.fetch` 的细节：

- 方法支持 `GET`、`HEAD`、`POST`、`PUT`、`PATCH`、`DELETE`、`MKCOL`、`PROPFIND`；省略时默认 `GET`。
- `headers` 为字符串键值对；Kettu 自己设置 `Host`、`Content-Length` 等连接头。
- 请求体最多 256 KB，不能用于 `GET` 和 `HEAD`。
- 超时时间单位为毫秒，范围 1,000 到 60,000，默认 20,000。
- 响应包含 `status`、`headers` 和 `body`。
- 响应头名称为小写；同名头多次出现时用 `, ` 连接。
- 响应文本最多 256 KB UTF-8。

`network.download` 的细节：

- 只执行 GET。
- `headers` 可选；Kettu 自己设置 `Host` 等连接头。
- 超时时间范围 1,000 到 60,000 毫秒，默认 60,000。
- 响应包含 `status`、`headers`、`file` 和 `body`。
- 2xx 响应且带响应体时，`file` 为 `{ handle, size }`；其他情况为 `null`。
- 非 2xx 响应会在 `body` 中给出响应体开头的文本，最多 4 KB；2xx 时 `body` 为空字符串。
- 下载体最多 10 MB。
- `handle` 只对下载它的插件有效，只可使用一次，有效期为 5 分钟，或直到该插件的脚本被卸载。
- 一个插件最多同时持有 10 个这样的文件，总计最多 64 MB。
- 下载得到的文件可以通过 `bots.inbound` 的 `files` 字段以 `{ name, handle }` 形式传递；小文件也可以使用 `{ name, base64 }`，但受单次调用 1 MB JSON 的限制。

```mermaid
sequenceDiagram
    participant Script as "插件脚本"
    participant Host as "Kettu 宿主"
    participant Net as "目标主机"
    participant Store as "宿主文件暂存"
    participant Bot as "Bot 路由"

    Script->>Host: kettu.call("network.download", url, init)
    Host->>Host: 校验 network 权限与地址
    Host->>Net: GET url
    Net-->>Host: 状态、响应头、响应体
    Host->>Store: 暂存 2xx 响应体（最多 10 MB）
    Host-->>Script: { status, headers, file: { handle, size }, body }
    Script->>Host: kettu.call("bots.inbound", { files: [{ name, handle }] })
    Host->>Store: 消费 handle
    Host-->>Bot: 投递带附件的入站消息
```

**图表来源**
- [index.d.ts:77-99](file://packages/plugin-api/index.d.ts#L77-L99)
- [index.d.ts:438-452](file://packages/plugin-api/index.d.ts#L438-L452)
- [README.md:48-54](file://packages/plugin-api/README.md#L48-L54)

### 会话

| 调用 | 参数 | 返回值 | 权限与限制 |
| --- | --- | --- | --- |
| `sessions.list` | `options?: { project?: string; includeArchived?: boolean; limit?: number }` | `{ sessions: SessionInfo[] }` | 需要 `sessions.summary`；按最新优先返回侧栏列出的会话 |
| `sessions.read` | `options: { id: string; before?: number; limit?: number }` | `{ total: number; turns: SessionTurn[]; moreBefore: number \| null }` | 需要 `sessions.content`；默认 5 条，最多 20 条，最新优先 |
| `sessions.start` | `options: { prompt: string; project?: string; agent?: string; mode?: string; title?: string }` | `SessionInfo` | 需要 `sessions.start`；在用户的项目中创建会话，省略 `project` 时使用临时文件夹；模式不会宽于 Auto；最多同时 3 个，每天最多 10 个 |
| `sessions.send` | `options: { id: string; text: string }` | `{ id: string; delivered: 'sent' \| 'queued' \| 'steered' \| 'interrupted' }` | 需要 `sessions.start`；只能向该插件自己启动的会话发送消息 |

`SessionInfo` 只包含会话摘要，不包含会话中说过的话：`id`、`title`、`project`、`agent`、`state`、`doing`、`parentId`、`createdAt`、`updatedAt`、`archived`。`state` 取值包括 `starting`、`auth_required`、`ready`、`running`、`awaiting_permission`、`failed`、`closed`；`doing` 表示当前轮次正在做什么，取值包括 `thinking`、`execute`、`read`、`search`、`fetch`、`edit`、`writing`、`compacting`、`approval`、`question`、`working`，轮次之间为 `null`。

`SessionTurn` 包含从 1 开始计数的 `number`、`agent`、`user` 和 `assistant`；过长的文本会从开头截断。

### 授权请求

| 调用 | 参数 | 返回值 | 权限与限制 |
| --- | --- | --- | --- |
| `requests.answer` | `options: { request: string; decision: 'allow_once' \| 'deny'; from?: string }` | `{ request: string; decision: 'allow_once' \| 'deny' }` | 需要 `requests.answer`；只能回答由本插件渠道通知告知过、且仍在等待的普通权限请求 |

`requests.answer` 的行为：

- `request` 是 `channel.notice` 中 `request.id` 给出的请求 id。
- `decision` 只能是 `allow_once` 或 `deny`，永远不能代为“始终允许”。
- 只能回答普通权限请求；问题（question）、计划（plan）以及多步骤命令都不能通过它回答。
- 对没有由本插件渠道通知告知过的请求、已经不再等待的请求，或用户已不再把权限请求发送到该插件渠道的情况，调用会失败。
- `from` 表示用户在哪里给出答案，最多 60 个字符；会话线程会显示该答案由插件转述。

### 工具与视图/动作相关调用

工具不是通过 `kettu.call` 调用的，而是由脚本用 `module.exports` 导出同名函数，供 Agent 通过 MCP 调用。视图、视图动作、Search action、mention 和 link 也不是 `kettu.call`，而是通过 `kettu.on` 注册的钩子来回答：

| 入口 | 注册方式 | 请求 payload | 返回 |
| --- | --- | --- | --- |
| 工具 | `exports.<toolName>` | 按 manifest `tools[].inputSchema` 校验后的一个对象 | 字符串或可 JSON 序列化的值 |
| 视图数据 | `kettu.on('view.data', ...)` | `ViewRequest` | 与视图 `kind` 对应的 `ViewData` |
| 视图动作 | `kettu.on('view.action', ...)` | `ViewActionRequest` | `ViewActionResult` |
| Search action | `kettu.on('action.run', ...)` | `ActionRunRequest` | `ViewActionResult` |
| `@` 搜索 | `kettu.on('mention.search', ...)` | `MentionSearchRequest` | `MentionSearchResult` |
| `@` 内容 | `kettu.on('mention.content', ...)` | `MentionContentRequest` | `MentionContent` |
| 链接卡片 | `kettu.on('link.card', ...)` | `LinkCardRequest` | `LinkCard` |

`view.data`、`view.action`、`action.run` 不需要权限；mention 来源需要 `prompt.attach`；link 的 host 必须被插件的 `network:` 权限覆盖。

**章节来源**
- [index.d.ts:394-598](file://packages/plugin-api/index.d.ts#L394-L598)
- [index.d.ts:24-47](file://packages/plugin-api/index.d.ts#L24-L47)
- [README.md:22-54](file://packages/plugin-api/README.md#L22-L54)

## 工具

一个拥有 `tools` 权限的插件在 manifest 的 `extensions["sh.kettu"].tools` 中列出工具。每个工具包含：

- `name`：工具名。
- `description`：给 Agent 看的说明。
- `inputSchema`：一个 JSON Schema 子集，`type` 为 `object`，`properties` 中每个参数的类型只能是 `string`、`number`、`integer` 或 `boolean`；参数还可以声明 `description`、`enum`、`minimum`、`maximum`。`required` 列出必填参数，`additionalProperties` 为 `false`。

脚本必须导出与工具同名的函数。函数接收一个对象作为参数，Kettu 会先按声明的 schema 校验；函数返回 Agent 要读的文本：字符串直接使用，其他值会作为 JSON 发送。

Kettu 把工具以 `<plugin>__<tool>` 的形式暴露给每个 Agent 的 MCP 服务。Agent 调用工具时，Kettu 会像对待其他工具一样走 Agent 审批流程。如果脚本抛错、崩溃或超过时间限制，Kettu 会把错误作为工具结果回答给 Agent，Agent 不会无限等待。插件被关闭或移除后，工具立即从 MCP 服务撤下；Agent 只能在插件开启时调用。

注意：`tools` 权限控制的是“这些工具可以被 Agent 调用”，不是脚本主动调用工具；脚本本身不能直接调用自己的工具函数，除非在脚本内部以普通函数方式复用。

**章节来源**
- [README.md:22-28](file://packages/plugin-api/README.md#L22-L28)
- [index.d.ts:1187-1203](file://packages/plugin-api/index.d.ts#L1187-L1203)
- [index.d.ts:1253-1269](file://packages/plugin-api/index.d.ts#L1253-L1269)

## 设置

manifest 的 `extensions["sh.kettu"].settings` 声明设置项，支持以下类型：

| 类型 | 说明 |
| --- | --- |
| `boolean` | 开关 |
| `string` | 短文本 |
| `select` | 选项，使用 `options` 列出候选项 |
| `secret` | 敏感值，保存在系统钥匙串 |
| `url` | URL 文本 |

每个设置项包含 `key`、`type`、`title`（支持单语言字符串或按语言标签映射的文案），可选 `description`、`default`、`options`、`required`。

规则：

- `default` 可以是字符串或布尔值，但 `secret` 类型不允许配置默认值。
- `select` 类型使用 `options` 提供候选项，每项包含 `value` 和 `title`。
- `required: true` 只适用于 `string`、`url`、`secret`。当必填项为空时，Kettu 会把插件显示为“需要设置”，并在插件页面提示用户填写。
- secret 保存在系统钥匙串中，界面只显示“已设置”或“未设置”，不会显示具体值。
- 脚本用 `settings.get` 读取普通设置，用 `settings.secret` 读取 secret；`settings.get` 对 secret 会失败。
- 设置变化时脚本收到 `settings.changed`；secret 的 `value` 为 `null`，`secret` 为 `true`。
- 插件页面在 Marketplace 中展示这些设置；Agent 可以修改除 secret 以外的设置项。

**章节来源**
- [README.md:30-40](file://packages/plugin-api/README.md#L30-L40)
- [index.d.ts:1240-1251](file://packages/plugin-api/index.d.ts#L1240-L1251)
- [index.d.ts:402-407](file://packages/plugin-api/index.d.ts#L402-L407)

## 事件与钩子

### 事件投递规则

- 插件必须在 `extensions["sh.kettu"].events` 中列出它要接收的事件，并持有该事件所需的权限；`app.locale` 与 `app.colorMode` 例外，它们不需要在 `events` 中声明。
- 事件只来自用户正在使用的会话，不会来自 Routine 的运行、工作流步骤的会话或子 Agent 的会话。
- 没有 `sessions.content` 权限时，插件看不到会话中说过的话；与会话内容相关的事件字段会被省略或替换为通用文本。
- 事件按发生顺序发送；除钩子外，Kettu 不等待监听器完成。
- 钩子监听器必须在规定时间内返回；超时的监听器会被跳过。

### 完整事件索引

| 事件 | 权限/声明 | payload | 说明 |
| --- | --- | --- | --- |
| `app.locale` | 无；无需声明 | `{ locale: PluginLocale }` | 界面语言变化 |
| `app.colorMode` | 无；无需声明 | `{ colorMode: 'light' \| 'dark' }` | 窗口颜色模式变化 |
| `settings.changed` | 无需权限；在 `events` 声明 | `{ key: string; secret: boolean; value: string \| boolean \| null }` | 设置项被用户或 Agent 修改；secret 的 `value` 为 `null` |
| `session.started` | `sessions.summary` | `{ session: SessionInfo }` | 一个会话进入侧栏 |
| `session.beforeSend` | `prompt.attach` | `{ sessionId: string; session?: SessionInfo; text?: string }` | 500 ms 钩子；用户消息即将发送给 Agent 时触发 |
| `session.permissionRequested` | `requests.check` | `{ sessionId: string; session?: SessionInfo; request: { tool: string; kind: ToolKind; command: string \| null; paths: string[] } }` | 500 ms 钩子；Agent 请求使用工具、在询问用户之前触发 |
| `session.toolFinished` | `sessions.summary` | `{ session: SessionInfo; kind: ToolKind; status: 'completed' \| 'failed'; title?: string }` | 工具调用完成或失败；`title` 需要 `sessions.content` |
| `session.turnEnded` | `sessions.summary` | `{ session: SessionInfo; outcome: StopReason \| 'error'; durationMs: number }` | 一轮结束 |
| `session.needsUser` | `sessions.summary` | `{ session: SessionInfo; reason: 'permission' \| 'error' }` | 有请求或错误等待用户处理 |
| `session.pullRequestChanged` | `sessions.summary` | `{ session: SessionInfo; pullRequest: PullRequestInfo; previous: { state; failing } \| null }` | 会话中的 PR 被打开，或状态/检查结果变化；刚打开时 `previous` 为 `null` |
| `task.stepStarted` | `sessions.summary` | `TaskStepInfo` | 工作流任务的一个步骤开始工作 |
| `task.stepEnded` | `sessions.summary` | `TaskStepInfo` | 工作流任务的一个步骤结束 |
| `autofix.changed` | `sessions.summary` | `AutoFixWatchInfo` | AutoFix 监视的 phase 或状态变化 |
| `channel.notice` | 无权限；声明 `channels` | `ChannelNotice` | 用户把某类 Kettu 通知发送到插件渠道；监听器超过 2 秒会被停止 |
| `view.data` | 无 | `ViewRequest` | 打开或刷新视图；第一个返回数据的监听器生效，最长 30 秒 |
| `view.action` | 无 | `ViewActionRequest` | 视图中的动作被运行 |
| `action.run` | 无 | `ActionRunRequest` | Search action 被运行 |
| `mention.search` | `prompt.attach`；声明 `mentions` | `MentionSearchRequest` | 用户在输入框输入 `@`；3 秒内未完成则跳过 |
| `mention.content` | `prompt.attach`；声明 `mentions` | `MentionContentRequest` | 含 mention 的消息即将发送；5 秒内未完成则告知 Agent 该项被省略 |
| `link.card` | link 声明；host 被 `network:` 权限覆盖 | `LinkCardRequest` | 回复中出现匹配链接；3 秒内未完成则保持普通链接 |
| `botChannel.start` | `bots.bridge` | `{ channel: string; connection?: BotChannelConnectionRef }` | 开始维护连接 |
| `botChannel.stop` | `bots.bridge` | `{ channel: string; connection?: string }` | 停止连接 |
| `botChannel.reply` | `bots.bridge` | `BotChannelReplyEvent` | 把 Bot 回复或 Routine 失败提醒送回平台 |
| `botChannel.test` | `bots.bridge` | `{ channel: string; connection?: BotChannelConnectionRef; draft?: boolean }` | 检查连接的钩子 |
| `network.ws.open` | `network` 权限 | `{ id: string }` | 托管 WebSocket 已打开 |
| `network.ws.message` | `network` 权限 | `{ id: string; data: string; encoding: 'text' \| 'base64' }` | 收到 WebSocket 消息 |
| `network.ws.close` | `network` 权限 | `{ id: string; code: number; reason: string }` | WebSocket 关闭 |
| `network.ws.error` | `network` 权限 | `{ id: string; message: string }` | WebSocket 错误 |
| `remote.message` | `remote.stream` | `{ fromHostId: string; channel: string; payload: unknown }` | 扩展命名空间事件 |
| `sync.getStatus` | 声明 `syncBackend` | `Record<string, never>` | 同步后端状态查询 |
| `sync.listItems` | 声明 `syncBackend` | `SyncBackendListRequest` | 增量拉取密文对象索引 |
| `sync.getItem` | 声明 `syncBackend` | `SyncBackendGetRequest` | 拉取单个密文对象 |
| `sync.putItem` | 声明 `syncBackend` | `SyncBackendPutRequest` | 写入单个密文对象 |
| `sync.deleteItem` | 声明 `syncBackend` | `SyncBackendDeleteRequest` | 删除单个密文对象并写墓碑 |
| `sync.resetVault` | 声明 `syncBackend` | `Record<string, never>` | 重置同步库并递增代次 |

表中 `botChannel.*`、`network.ws.*`、`remote.message` 与 `sync.*` 属于 `index.d.ts` 中的扩展命名空间；它们需要相应的清单声明与权限，本页不展开其宿主协议细节。

### 两个 500 ms 钩子

`session.beforeSend`：

- 需要 `prompt.attach`。
- 在用户写的消息即将发送给 Agent 时触发，此时 Kettu 自身的命令已经展开；Agent 自己的命令不会触发。
- 监听器可以返回 `{ attach: Attachment[] }`，把内容附加到消息上；用户写的内容永远不会被改写，线程会在消息下方显示每个插件的附件。
- 监听器必须在 500 ms 内完成（包括插件加载时间），否则被跳过，Kettu 不等待。
- 发送到正在运行的轮次中的消息不会触发该钩子。
- `text` 只在有 `sessions.content` 时提供，最多 100,000 个字符；`session` 只在有 `sessions.summary` 时提供。
- 一个插件最多贡献 5 个附件、总计 32,000 个字符。

`session.permissionRequested`：

- 需要 `requests.check`。
- 在 Agent 请求使用工具、Kettu 询问用户之前触发。
- 监听器只能返回 `{ deny: string }` 来拒绝请求，并在会话线程中说明原因；返回其他值、抛错或超时都不会放行或拒绝，请求继续交给用户处理。
- 在 Full access 模式下不会发送，因为 Agent 不会询问。
- 不会为问题、计划或 MCP 服务器的请求发送，因为这些请求不授权任何操作。
- 同样受 500 ms 限制。

**章节来源**
- [README.md:77-89](file://packages/plugin-api/README.md#L77-L89)
- [index.d.ts:992-1203](file://packages/plugin-api/index.d.ts#L992-L1203)

## 界面表面

### 视图

manifest 的 `extensions["sh.kettu"].views` 声明视图。每个视图包含：

- `id`：视图标识。
- `kind`：`list`、`detail`、`form` 或 `actions`。
- `title`：按语言提供的标题。
- 可选 `description` 和 `icon`。
- 可选 `pane` 或 `page`。

声明视图的插件必须有脚本。打开视图会唤醒脚本，脚本通过 `view.data` 钩子返回与 `kind` 对应的数据；用户运行视图中的动作时，脚本通过 `view.action` 钩子收到请求。这两个钩子都不需要权限。Kettu 校验返回值，并用自己的组件在桌面端和 Web 客户端绘制；脚本只提供数据，不负责绘制。

| `kind` | 数据 |
| --- | --- |
| `list` | `rows`，每行包含标题、副标题、图标、徽章、末尾数字和动作；可带 `empty` |
| `detail` | 标题、副标题、图标、徽章、字段和一个 Markdown `body` |
| `form` | 开关、选项和文本字段，以及一个 `submit` 动作 |
| `actions` | 一段文本（保留换行）和运行脚本动作的按钮 |

所有视图都可以带 `scope`（上下文栏，最多 4 段、每段最多 80 个字符）和 `actions`（底部按钮，最多 12 个）。

视图数据的限制：

- `list` 的 `rows` 超过 200 行时，多出的行被丢弃。
- 每行 `id` 在列表内唯一，最多 128 个字符；`title` 最多 200 个字符；`subtitle` 最多 300 个字符，保留换行并最多显示三行；`badges` 最多 4 个；`end` 最多 40 个字符；`actions` 最多 4 个，第一个在点击行时运行，全部出现在行菜单中。
- `detail` 的 `fields` 最多 50 个，每个值最多 500 个字符，保留换行；`body` 是最多 20,000 个字符的纯 Markdown，不绘制 HTML。
- `form` 最多 30 个字段；`choice` 的选项最多 50 个；`text` 的 `maxLength` 最多 2,000，省略时为 500；`required` 的文本为空时表单不能提交；`submit` 动作不能打开另一个视图；视图中的每个动作都会收到表单值。
- `actions` 的 `text` 最多 500 个字符，保留换行；动作数量为 1 到 12 个，每行一个。
- `ViewAction` 的 `label` 最多 60 个字符，`description` 最多 200 个字符，`confirm` 最多 300 个字符；同一个列表中动作 `id` 唯一，最多一个 `primary`；`destructive` 动作运行前会要求确认；`open` 会跳到同一插件的另一个视图而不运行脚本。
- 文本超限会被截断；行数超过 200 会被丢弃；其他列表超过自身限制会被拒绝。未知图标会被忽略，后续版本新增的未知字段会被忽略。

如果返回结构不符合要求、脚本抛错，或脚本在 30 秒内没有完成，该视图会显示为错误，其他界面不受影响。脚本抛出的错误会以纯文本显示，最多 300 个字符，因此抛出的 `Error` 应说明用户可以做什么。请求在到达脚本之前就失败时，会显示相应的失败信息，而不是“插件未运行”。

### pane 与 page

- `pane: true`：视图同时成为侧边面板标签页。侧边面板以视图标题和插件图标列出它，打开后作为当前会话面板的标签页，绘制方式与普通视图相同。打开 pane 会像 `view.data` 一样唤醒脚本；插件被关闭或移除后，pane 显示该视图的错误。
- `page: true`：视图只绘制在 Marketplace 中插件自己的页面上，不会出现在会话中，适合展示插件状态、测试或连接情况。
- 一个视图不能同时是 pane 和 page，两者互斥。
- 插件页面还会把 Search actions 作为按钮列在视图旁边。

### Search actions

manifest 的 `extensions["sh.kettu"].actions` 声明 Search action。每个动作包含 `id`、按语言提供的 `title`（最多 60 个字符），可选 `description` 和 `icon`。Search 会把它们放在以插件命名的独立分组中。

运行 Search action 会唤醒脚本并调用 `action.run` 监听器；该监听器不需要权限，返回值语义与 `view.action` 相同：

| 返回值 | 含义 |
| --- | --- |
| 无返回值 | 动作成功 |
| `{ notice: string }` | 显示一条通知 |
| `{ error: string }` | 拒绝该动作，并显示脚本给出的原因 |
| `{ open: { view, params? } }` | 打开插件的一个 pane；从 Search 运行时，该视图必须是 manifest 标记为 `pane` 的视图，并会在当前会话的侧边面板中打开 |

声明 Search action 的插件必须有脚本。

### mentions

manifest 的 `extensions["sh.kettu"].mentions` 声明输入框 `@` 菜单的来源。每个来源包含 `id`、按语言提供的 `title`，可选 `icon`。声明来源需要 `prompt.attach` 权限和脚本。

- 用户输入 `@` 会唤醒脚本；脚本通过 `mention.search` 返回最多 20 项，多出的项被丢弃。
- 菜单会把它们放在插件自己的分组中，与项目文件并列，并且不会等待结果。
- 每个 `MentionItem` 包含 `id`（最多 128 个字符）、`title`（最多 200 个字符）、可选 `subtitle`（最多 300 个字符，使用代码字体）、`end`（最多 40 个字符）、`icon` 和 `word`。
- `word` 是写入消息中 `@` 后面的词，只允许字母和数字，中间可以出现 `.`、`_`、`#`、`/` 和 `-`，最多 40 个字符；省略或不可用时，Kettu 会用 `id` 或 `title` 生成。
- 被选中的项会写成 `@word`，并显示为 chip。
- 消息发送时，脚本通过 `mention.content` 返回 Agent 要读的文本，会话线程会在消息下方把它显示为插件的附件。
- `MentionContent.text` 最多 16,000 个字符，`title` 最多 200 个字符；一条消息最多包含 10 个 mention 项，合计最多 48,000 个字符。
- `mention.search` 超过 3 秒会被跳过；`mention.content` 超过 5 秒未回答时，Agent 会被告知该项被省略。
- 如果 `mention.search` 的监听器抛错且没有任何监听器返回项，菜单会以纯文本显示错误信息，最多 300 个字符。

### links

manifest 的 `extensions["sh.kettu"].links` 声明链接类型。每个类型包含 `id`、`patterns`，可选 `icon`。pattern 的形式是 `https://host/path`：

- 路径段可以是字面量。
- `*` 匹配任意一个路径段。
- `{name}` 匹配一个路径段，并把匹配到的值以解码后的形式告诉脚本。
- 末尾的 `**` 匹配剩余路径。
- host 可以是具体名称，也可以是 `*.name`。
- pattern 只能命名插件持有 `network:` 权限的 host，因此插件只会获知它有权连接的主机上的地址。

回复中出现被 pattern 命中的链接时，脚本通过 `link.card` 回答卡片。第一个返回卡片的监听器生效；在回答之前或没有回答时，链接保持原样。卡片包含：

- `template`：布局模板，取值为 `summary`、`grid`、`media-row`、`media-banner` 或 `reference`，省略时默认 `summary`。
- `label`：最多 60 个字符，用于行内显示短地址，例如 issue key。
- `end`：最多 40 个字符，在卡片头部右对齐，例如时间或版本。
- `title`：必填，最多 200 个字符。
- `subtitle`：最多 300 个字符。
- `icon`、`badges`（最多 4 个，第一个作为头部状态，其余作为标签）、`fields`（最多 4 个）、`body`（最多 400 个字符的纯文本）、`media`、`footer`。
- `media.alt` 最多 160 个字符；`footer.text` 与 `footer.secondary` 最多 80 个字符，`footer.tag` 最多 40 个字符。

图片规则：

- `media.src` 和 `footer.image` 可以是 base64 PNG/JPEG/WebP 的 `data:` URL，最大 512 KB。
- 也可以是 `https://` URL，但其 host 必须被插件的网络权限覆盖；Kettu 会在宿主上抓取、按 magic bytes 校验并转码。
- 校验失败或超时的图片会被静默省略，不会让整张卡片失败；`footer.image` 缺失或失败时，Kettu 会用 `footer.text` 画一个圆形字母标记。

`link.card` 超过 3 秒会被跳过，链接保持普通样式；监听器抛错时链接也保持普通样式，其错误信息以纯文本在悬停时显示，最多 300 个字符。`match` 中的每个 `{name}` 值最多 200 个字符。

### channels

manifest 的 `extensions["sh.kettu"].channels` 声明单向通知渠道。每个渠道包含 `id`、按语言提供的 `title`，可选 `description`。

- 在设置中插件自己的页面上，用户选择哪些类型的 Kettu 通知发送到每个渠道；默认不发送任何类型。
- 通知以 `channel.notice` 事件到达脚本，包含渠道、通知类型和标题。
- 通知类型 `NoticeKind` 包括 `permission`、`turnEnded`、`error`、`routines`、`planLimits`。
- `ChannelNotice.title` 最多 200 个字符；`text` 可选，最多 500 个字符。
- 只有拥有 `sessions.content` 时，通知的具体内容以及它所指的会话才会提供；没有该权限时，标题只是该类型的通用标题。计划限制和暂停的 Routine 始终有自己的标题与内容。
- 拥有 `requests.answer` 时，普通权限请求的 `request` 会包含 `id`、`tool`、`kind`、`command` 和 `paths`，标题会是会话的标题；问题、计划或多步骤命令没有 `request`，不能通过该方式回答。
- 投递在插件自己的队列中等待，并受一次调用的时间限制约束；慢渠道不会阻塞 Kettu 自身的通知。监听器超过 2 秒会被停止。

**章节来源**
- [README.md:91-206](file://packages/plugin-api/README.md#L91-L206)
- [index.d.ts:600-939](file://packages/plugin-api/index.d.ts#L600-L939)
- [index.d.ts:1261-1310](file://packages/plugin-api/index.d.ts#L1261-L1310)

## 脚本生命周期与限额

第一次唤醒插件的东西会把脚本加载到沙箱：manifest 声明的事件、视图、Search action、mention 来源、link 类型、工具或通知渠道。加载会从头执行脚本，因此监听器之外的顶层代码每次加载都会重新运行。加载后，沙箱在调用之间保持加载状态，保留变量和尚未触发的定时器，直到发生以下情况之一：

- 插件被关闭、移除、更新、回滚，或从其文件夹重载。
- 脚本超过限制：一次调用、监听器或定时器回调运行太久而没有让出（2 秒；两个必须在 500 ms 内回答的钩子为 500 ms），或内存超过 64 MB。脚本因此被停止；一分钟内发生三次这样的停止，插件会被关闭，直到用户重新开启。
- Kettu 的插件宿主或 Agent 宿主重启，例如应用退出、更新或崩溃。

脚本不会因为空闲而被卸载；定时器既不会让脚本保持加载，也不会让脚本被卸载：Kettu 只会在没有脚本加载时停止插件宿主。因此，使用 `setTimeout` 轮询的脚本可以依赖“在上述情况发生前保持加载”，但不能依赖更多。它的定时器和内存中的一切会随沙箱消失，而任何监听器都无法提前得知；被卸载的脚本只有在它声明的某个触发器再次唤醒时才会重新运行。

因此，需要持续运行的脚本应遵循以下模式：

1. 把恢复所需的状态写入 `storage`。
2. 在声明的触发器（事件、视图、动作、mention、link、工具或渠道）中启动定时器。
3. 脚本加载时从 `storage` 读取状态并恢复。

一个脚本最多持有 256 个待触发的定时器和 256 个尚未回答的调用。

```mermaid
flowchart TD
    Trigger["声明触发器被唤醒"] --> Load["从头执行脚本"]
    Load --> Ready["沙箱保留变量与定时器"]
    Ready --> Call["调用 / 事件 / 定时器回调"]
    Call --> Limit{"超时或内存超过 64 MB？"}
    Limit -->|否| Ready
    Limit -->|是| Stop["停止脚本"]
    Stop --> Count{"一分钟内第三次？"}
    Count -->|否| Wait["等待下一次唤醒"]
    Count -->|是| Off["关闭插件，直到用户重新开启"]
    Ready --> Unload{"关闭 / 移除 / 更新 / 回滚 / 重载 / 宿主重启？"}
    Unload -->|是| Wait
```

**图表来源**
- [README.md:56-75](file://packages/plugin-api/README.md#L56-L75)
- [index.d.ts:1205-1226](file://packages/plugin-api/index.d.ts#L1205-L1226)

**章节来源**
- [README.md:56-75](file://packages/plugin-api/README.md#L56-L75)
- [index.d.ts:1205-1226](file://packages/plugin-api/index.d.ts#L1205-L1226)

## 开发与类型校验

### tsconfig 配置

`packages/plugin-api/tsconfig.json` 用 TypeScript 检查示例脚本是否符合 API 类型：

| 选项 | 值 | 作用 |
| --- | --- | --- |
| `target` | `ES2022` | 以 ES2022 为编译目标 |
| `lib` | `["ES2022"]` | 只加载 ES2022 标准库，不引入 DOM 或 Node 类型 |
| `types` | `[]` | 不自动加载 `@types` 包 |
| `module` | `CommonJS` | 与沙箱的 `module` / `exports` 导出方式一致 |
| `strict` | `true` | 开启严格类型检查，提前发现 `null` / `undefined` 问题 |
| `allowJs` | `true` | 允许 TypeScript 处理 JavaScript 文件 |
| `checkJs` | `true` | 对 JavaScript 文件进行类型检查 |
| `noEmit` | `true` | 只检查，不输出编译结果 |
| `skipLibCheck` | `false` | 连声明文件也一起检查 |
| `files` | `["index.d.ts"]` | 把 API 声明作为唯一的根类型文件 |
| `include` | `["sample/**/*.js"]` | 把示例脚本纳入检查 |

示例脚本使用 `// @ts-check` 和三斜线引用 `index.d.ts`，让编辑器也能获得类型提示。

### 根脚本

根 `package.json` 提供两个与插件 API 类型检查相关的脚本：

- `typecheck:plugin-api`：使用 `tsc -p` 按 `packages/plugin-api/tsconfig.json` 做完整类型检查。
- `typecheck:fast:plugin-api`：使用 `tsgo` 做更快的类型检查，适合日常开发。

README 中的 `pnpm typecheck` 也会检查示例脚本；发布前应确保两种检查都通过。

### 示例 manifest

`sample/plugin.json` 是一个完整插件 `session-digest` 的清单，逐项含义如下：

| 字段 | 示例值 | 说明 |
| --- | --- | --- |
| `$schema` | Agent Plugins 1.0.0 schema | 清单使用的 schema |
| `name` | `session-digest` | 插件名 |
| `version` | `1.0.0` | 插件版本 |
| `description` | 统计工作中的会话并把数量发到 webhook，同时向 Agent 提供数量、拒绝递归删除、在视图中显示数量 | 插件简介 |
| `extensions["sh.kettu"].format` | `1` | 扩展格式版本，目前固定为 1 |
| `script` | `./sh.kettu/main.js` | 打包后的 QuickJS 沙箱脚本相对路径，必须以 `./` 开头 |
| `api` | `1` | 脚本请求的插件 API 主版本；声明脚本时必填 |
| `permissions` | `sessions.summary`、`prompt.attach`、`requests.check`、`network:hooks.example.com` | 申请的权限 |
| `events` | `session.beforeSend`、`session.permissionRequested` | 需要唤醒脚本的钩子 |
| `mentions` | `states` | `@` 来源，带中英文标题和图标 |
| `links` | `state` | 识别 `https://hooks.example.com/digest/{state}` 并显示卡片 |
| `views` | `states`（list，pane）、`state`（detail）、`label`（form）、`post`（actions，pane） | 四种视图各一个 |
| `actions` | `show-states`、`post-now` | 两个 Search action，前者打开 pane |

这个示例没有声明 `tools` 或 `settings`；需要工具或设置时，按前文说明添加对应字段。

### 示例脚本

`sample/sh.kettu/main.js` 展示了 `kettu.on` 与 `kettu.call` 的典型用法：

- 顶部使用 `// @ts-check` 和 `/// <reference path="../../index.d.ts" />` 获得类型检查。
- `exports.digest` 调用 `sessions.list`（`limit: 100`），按 `state` 统计会话数量；`exports.post` 把统计结果序列化为 JSON，通过 `network.fetch` 以 POST 发到 `https://hooks.example.com/digest`，并返回状态码。
- `kettu.on('app.locale', ...)` 在界面语言变化时写入日志。
- `kettu.on('session.beforeSend', ...)` 返回一个附件，把当前统计结果附加到用户消息；附件标题为 `Working sessions`。
- `kettu.on('session.permissionRequested', ...)` 检查请求命令，若包含 `rm -rf` 则返回 `deny` 及原因。
- `kettu.on('view.data', ...)` 根据 `view` 和 `params` 返回四种视图的数据：`states` 列表行、`state` 详情字段与 Markdown、`label` 表单字段与提交按钮、`post` 文本与动作按钮。
- `kettu.on('view.action', ...)` 对 `post` 和 `save` 返回通知，对其他动作返回错误。
- `kettu.on('action.run', ...)` 对 `show-states` 返回 `open` 到 `states` pane，对 `post-now` 返回通知，对其他动作返回错误。
- `kettu.on('mention.search', ...)` 按查询过滤状态，返回 `items`。
- `kettu.on('mention.content', ...)` 返回选中状态的会话数量文本和标题。
- `kettu.on('link.card', ...)` 返回 `summary` 模板的卡片，包含标签、末尾文字、徽章和字段。

由于顶层代码每次加载都会重新运行，示例中的 `kettu.on` 注册和 `exports` 赋值会在每次唤醒时重新执行；监听器本身不应假设上一次加载的内存状态仍然存在，需要持久化的数据应放入 `storage`。

**章节来源**
- [tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)
- [package.json:1-8](file://packages/plugin-api/package.json#L1-L8)
- [plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)
- [main.js:1-122](file://packages/plugin-api/sample/sh.kettu/main.js#L1-L122)
- [README.md:208-224](file://packages/plugin-api/README.md#L208-L224)

## 常见问题

| 问题 | 原因与处理 |
| --- | --- |
| 调用被拒绝，错误指名某个权限 | 该调用所需的权限没有在 `extensions["sh.kettu"].permissions` 中声明，或用户没有对当前已安装版本同意该权限。把权限加入 manifest，重新安装/升级并让用户同意。 |
| 类型版本与宿主 API 版本不匹配 | 插件在 manifest 中用 `api: 1` 声明面向的版本。`kettu-plugin-api@1.0.0` 不发布，类型与宿主同步演进；请使用与宿主匹配的 `index.d.ts`，并确认 Kettu 仍列出该 API 版本。 |
| secret 未设置，插件显示“需要设置” | 该 secret 设置了 `required: true`，但用户尚未填写。`settings.secret` 会返回 `null`；不要用 `settings.get` 读取 secret，它对 secret 会失败。 |
| 视图返回结构不符，视图显示错误 | 返回的数据必须与声明的 `kind` 匹配。检查必填字段、列表上限和文本长度：`rows` 超过 200 会被丢弃，其他列表超过自身限制会被拒绝，文本会被截断。未知图标和未知字段会被忽略。 |
| 钩子超时被跳过 | `session.beforeSend` 和 `session.permissionRequested` 必须在 500 ms 内完成；其他钩子也有各自时限（`mention.search` 3 秒、`mention.content` 5 秒、`link.card` 3 秒、`view.data` 30 秒、`channel.notice` 2 秒）。超时后：消息不带该附件、权限请求交给用户、mention 被告知省略、链接保持普通样式。 |
| 脚本抛错信息不可读 | Kettu 只把脚本错误消息以纯文本显示，最多 300 个字符。抛出 `Error` 时应写明用户能做什么，避免只抛对象或空错误。 |
| 下载句柄失效 | `network.download` 的 `handle` 只对下载它的插件有效，只能使用一次，5 分钟后或脚本卸载后失效；一个插件最多持有 10 个文件、总计 64 MB。需要再次使用时重新下载，并在有效期内传给 `bots.inbound`。 |
| mention 或链接卡片没有出现 | `mention.search` 的菜单不会等待结果，超过 3 秒会被跳过；`link.card` 超过 3 秒或抛错时链接保持普通样式。检查监听器是否在时限内返回，以及 link 的 host 是否被 `network:` 权限覆盖。 |

## 小结

Plugin API v1 的核心是“一个沙箱、一个全局入口、一份类型声明”。`index.d.ts` 定义了全部调用、事件、manifest 结构和限制；README 解释了权限、生命周期与界面表面的行为。开发插件时，应以 `api: 1` 声明版本、在 manifest 中精确申请权限、用 `kettu.on` 回答钩子、用 `kettu.call` 执行受限操作，并把持久状态放入 `storage`，以便脚本在沙箱被卸载后仍能恢复。版本 1 内只增不改不删，升级时新增的调用和权限会与宿主同步演进。