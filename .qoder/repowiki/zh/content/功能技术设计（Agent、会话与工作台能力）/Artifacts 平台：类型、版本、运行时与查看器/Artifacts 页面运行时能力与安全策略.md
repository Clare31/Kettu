# Artifacts 页面运行时能力与安全策略

<cite>
**本文引用的文件**
- [artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [content.ts](file://src/shared/artifact-runtime/content.ts)
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts)
- [page-errors.ts](file://src/shared/artifact-runtime/page-errors.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)
- [runtime.ts](file://src/main/artifacts/runtime.ts)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [index.ts](file://src/main/artifacts/index.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)
- [content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [files.ts](file://src/main/artifacts/files.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [data.ts](file://src/agent-host/artifacts/runtime/data.ts)
- [data-tools.ts](file://src/agent-host/artifacts/runtime/data-tools.ts)
- [sample-capability.ts](file://src/agent-host/artifacts/runtime/sample-capability.ts)
- [capability.ts](file://src/agent-host/artifacts/types/capability.ts)
- [artifact-iframe.tsx](file://src/renderer/src/features/artifacts/artifact-iframe.tsx)
- [artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)
- [artifact-viewer.tsx](file://src/renderer/src/features/artifacts/artifact-viewer.tsx)
- [artifact-viewer.ts](file://src/renderer/src/stores/artifact-viewer.ts)
- [page-messages.test.ts](file://src/shared/artifact-runtime/page-messages.test.ts)
- [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)
- [page-errors.test.ts](file://src/shared/artifact-runtime/page-errors.test.ts)
- [protocol.test.ts](file://src/main/artifacts/protocol.test.ts)
- [policy.test.ts](file://src/main/artifacts/policy.test.ts)
- [guards.test.ts](file://src/main/artifacts/guards.test.ts)
- [files-capability.test.ts](file://src/agent-host/artifacts/runtime/files-capability.test.ts)
- [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构与相关模块](#项目结构与相关模块)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   1. [能力清单与命名空间](#能力清单与命名空间)
   2. [调用链路与校验点](#调用链路与校验点)
   3. [Consent 授权](#consent-授权)
   4. [来源隔离与策略](#来源隔离与策略)
   5. [iframe 与查看器沙箱](#iframe-与查看器沙箱)
   6. [安全边界小结](#安全边界小结)
   7. [扩展清单：新增一项页面能力](#扩展清单新增一项页面能力)
   8. [最小能力骨架示例](#最小能力骨架示例)
   9. [排障指南](#排障指南)
6. [契约—实现—测试对照](#契约实现测试对照)
7. [性能与资源考量](#性能与资源考量)
8. [结论](#结论)

## 引言

Artifacts 页面是运行在受控 `kettu-artifact` 来源下的 HTML，它可以借助页面运行时暴露的 `kettu.use(cap)` 向宿主申请能力。能力不会直接以 Node API、文件系统或数据库句柄的形式出现，而是被包装成**冻结的命名空间**：页面只能看到宿主明确回答“允许”的操作（op），每次调用都要经过消息校验、来源识别、Consent 授权与 Guard 检查，最后才落到 Agent Host 中的实际实现。

本文面向两类读者：

- 需要为 Artifacts 页面**新增一项能力**的开发者：需要知道声明、构建命名空间、实现分发、补充 Consent 文案与测试的完整顺序。
- 排查“**页面被拦截 / 能力不可用**”的开发者：需要知道每一层的校验点、超时与错误码含义。

需要强调的边界：Artifacts 页面**没有远端数据源**，所有能力均在本机受限执行；页面不能访问 Node，不能跨 Artifact 读取数据，任何能力调用都必须经过 Consent 与 Guard。涉及研究输出（研究摘要、大盘复盘等）时，页面展示的内容不构成投资建议。

## 项目结构与相关模块

与本文直接相关的代码分布如下：

- `src/shared/`：页面与宿主共享的契约。`artifact-capabilities.ts` 定义版本、能力清单、线协议、错误码与 Consent 数据结构；`artifact-runtime/` 下是页面侧运行时（`runtime.ts`）、命名空间构建器（`capabilities.ts`）、`content` 能力（`content.ts`）与页面消息校验（`page-messages.ts`、`page-errors.ts`）。
- `src/main/`：Electron 主进程。`artifacts/origins.ts` 注册自定义协议与每 Artifact 独立来源；`protocol.ts` 提供版本化文件；`policy.ts` 生成响应头；`guards.ts` 做导航/下载/弹窗/提交检查；`runtime.ts` 中继 `POST /_kettu/v1`；`index.ts` 负责接线；`files.ts`、`content-cache.ts`、`thumbnails.ts` 提供内容与缩略图。
- `src/agent-host/artifacts/runtime/`：真正的能力实现与分发。`dispatcher.ts` 按能力与操作分发；`calls.ts` 连接中继；`consent.ts` 处理授权；`db-capability.ts`、`files-capability.ts`、`sample-capability.ts` 是具体能力；`data.ts`、`data-tools.ts` 是宿主侧数据与工具层。
- `src/renderer/src/features/artifacts/`：查看器与宿主桥。`artifact-iframe.tsx` 创建沙箱 frame，`artifact-host.ts`、`artifact-viewer.tsx`、`stores/artifact-viewer.ts` 维护视图状态。

```mermaid
graph TB
    subgraph "页面侧"
        Page["Artifact HTML 页面"]
        Runtime["页面运行时 kettu.use"]
        NS["冻结命名空间"]
    end
    subgraph "主进程"
        Scheme["kettu-artifact 协议"]
        Proto["protocol.ts 版本化文件"]
        Policy["policy.ts 响应头"]
        Guards["guards.ts 导航与下载检查"]
        Relay["runtime.ts 中继"]
    end
    subgraph "Agent Host"
        Dispatcher["dispatcher.ts 分发"]
        Consent["consent.ts 授权"]
        Impl["db / files / sample / content 实现"]
    end
    Page --> Runtime
    Runtime --> NS
    NS -->|"POST /_kettu/v1"| Scheme
    Scheme --> Proto
    Proto --> Policy
    Scheme --> Relay
    Relay --> Dispatcher
    Dispatcher --> Consent
    Consent --> Impl
    Guards -.-> Scheme
```

**图表来源**
- [origins.ts](file://src/main/artifacts/origins.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [runtime.ts](file://src/main/artifacts/runtime.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)

## 核心组件

### 共享契约：版本、能力与线协议

`artifact-capabilities.ts` 是整个机制的“宪法”，页面、主进程、Web 客户端与 Agent Host 都从它取类型和常量：

- 运行时版本为 `RUNTIME_VERSION = 1`，宿主仍应答的版本集合是 `RUNTIME_VERSIONS = [1]`。版本声明与应答版本分离：页面消息里的版本只要是 ≥1 的整数即可通过形状校验，是否仍被应答由宿主决定。
- 页面可声明的能力只有 `db`、`files`、`sample`（`DECLARED_CAPABILITIES`）。`content` 是独立命名空间，只提供给“由类型生成的 Artifact”的查看器，不在声明列表中。
- 需要用户逐 Artifact 授权的能力是 `files` 与 `sample`（`CONSENT_CAPABILITIES`）。`isConsentCapability` 用它在运行时收窄类型。
- `isStrictDeclaration`：只要声明了 `files` 或 `sample`，该 Artifact 就属于“严格声明”，页面只能从自身来源加载资源。原因是能读取外部内容的页面可能把读到的东西拼进 CDN URL 发出去。
- `parseDeclaration` 对声明做去重、排序与长度限制（不超过声明项数量的两倍），非法项返回 `{ problem }` 说明原因。
- 线协议路径为 `RUNTIME_PATH = '/_kettu/v1'`；单条页面消息的 JSON 上限为 `RUNTIME_MESSAGE_BYTES = 8 * 1024 * 1024`；消息 id 匹配 `^[A-Za-z0-9_.:-]{1,64}$`，能力名匹配 `^[a-z][a-z0-9_]{0,31}$`，操作名匹配 `^[a-z][A-Za-z0-9_]{0,31}$`。
- 错误码共 9 个：`not_declared`、`not_allowed`、`unsupported`、`invalid`、`too_large`、`rate_limited`、`conflict`、`not_found`、`failed`。`RuntimeError` 的形态固定为 `{ code, message }`，其中 `message` 是给人看的字符串，`code` 是程序判定依据。
- `RuntimeMessage` 有四种：`use`（申请能力）、`call`（单次调用）、`stream`（流式调用）、`cancel`（取消某次流）。`RuntimeAnswer` 有四种：成功值、错误、流事件、结束标记。
- `isRuntimeAnswer` 对“来自宿主、经主进程转发的应答”做形状校验，避免页面侧信任形状不明的对象。
- `isLastAnswer` 的判定是“不是事件即为最后一条”：成功值、错误、`done` 都会终止一次请求。
- `ArtifactConsentAsk` 与 `ArtifactConsentRow` 定义授权询问与设置页展示所需的字段（Artifact 标题、项目、能力、执行 `sample` 的 Agent）。

**本节来源**
- [artifact-capabilities.ts:1-191](file://src/shared/artifact-capabilities.ts#L1-L191)

### 页面运行时：把消息变成 Promise

`artifact-runtime/runtime.ts` 在页面最早阶段运行，做三件事：

1. 在 `window` 上定义不可枚举、不可写、不可配置、冻结的 `kettu`，内容只有 `version` 与 `use`。如果页面脚本先定义了 `kettu`，运行时保留页面自己的定义。
2. 建立唯一的传输通道：桌面端用 `POST /_kettu/v1`，Web 客户端用 `MessagePort`（由客户端注入）。`RuntimeConfig.transport` 明确取值 `'fetch' | 'port'`。
3. 提供编辑器所需的选框/预览/错误上报等页面内交互，这部分与能力调用共用同一条传输。

页面能力调用的等待语义在运行时的 `use` 中实现：请求宿主回答“这个能力有哪些 op”，把回答中的字符串 op 过滤出来，交给命名空间构建器，构建失败或返回空则得到 `null`；同时用 `USE_WAIT_MS = 10_000` 做兜底，超过 10 秒仍未回答就返回 `null`，避免页面永久悬挂。

**本节来源**
- [runtime.ts:1-230](file://src/shared/artifact-runtime/runtime.ts#L1-L230)

### 页面消息校验：两层结构

`artifact-runtime/page-messages.ts` 负责编辑器与页面之间的消息（选点、预览、参数、页面错误等），并给出页面消息的统一上限 `MESSAGE_BYTES = 64 * 1024`（UTF-8 字节）。这比能力请求的 8 MB 小得多，因为它是高频、短小的交互消息。

`parsePageMessage` 的规则是：

- 必须是对象，且 `v === RUNTIME_VERSION`（精确等于 1）；
- `id` 非空且不超过 64 字符，`kind` 是字符串且不超过 32 字符；
- `kind` 以 `select` 或 `preview` 开头 → 交给 `parseSelectMessage`；
- `kind === 'page-error'` → 交给 `parsePageError`（后者还要求路径合法且是 HTML）；
- 其他 `kind` 一律视为能力消息，**只做外层检查后透传**，真正的字段校验由后面的 `parseRuntimeMessage` 完成。

这种分层是刻意的：页面消息是编辑器高频通道，只需挡住明显不合形的输入；能力请求的安全性由更严格的 `parseRuntimeMessage` 与宿主侧判定负责。

当客户端完全没有能力可提供时（例如缩略图 frame），`noCapability` 给出统一降级：`use` 回答 `ok: true, value: null`；其他消息回答 `unsupported`，文案为“Kettu offers no such capability here”。`received` 用于“已收下但无内容可回”的场景。

**本节来源**
- [page-messages.ts:1-14](file://src/shared/artifact-runtime/page-messages.ts#L1-L14)
- [page-messages.ts:629-675](file://src/shared/artifact-runtime/page-messages.ts#L629-L675)
- [page-errors.ts](file://src/shared/artifact-runtime/page-errors.ts)
- [artifact-files.ts](file://src/shared/artifact-files.ts)

### 主进程中继：只读 kind

`src/main/artifacts/runtime.ts` 是主进程的“透明中继”，其注释说明它只读取消息的 `kind`（以及判断严格来源时用到的 `cap`），其余内容原样送给 Agent Host。

关键点：

- `isRuntimeRequest(url)` 只判断 URL 的 pathname 是否等于 `RUNTIME_PATH`，因此来源与 Artifact 的绑定发生在协议处理层，而不是靠消息内容自述。
- `readBody` 以 `RUNTIME_MESSAGE_BYTES` 为上限流式读取；超限立即取消读取并返回 `null`。
- `respondRuntime` 拒绝非 POST（405，附 `Allow: POST`）；非 JSON 返回 `invalid`（400）；超限返回 `too_large`（413）；其余交给 `relayMessage`。
- `relayMessage` 对未知 kind 返回 `invalid`（400）；对 `cancel` 直接回 `ok`（关闭流本身即取消）；没有 relay 时（缩略图等无运行时场景）`use` 回 `null`、其他回 `unsupported`。
- 对 `files` / `sample` 会调用 `relay.reading(artifactId)`，从此该来源不再允许加载 CDN 资源，即使页面自己的策略较宽松。
- 单次调用使用 `ANSWER_WAIT_MS = 60_000` 超时；超时先取消 relay 再回 `failed`，文案为“Kettu took too long to answer.”。
- 流式调用返回 `application/x-ndjson`：每条应答一行 JSON，遇到“最后一条”即关闭流；页面取消或请求中止时通过 `AbortSignal` 调用 relay 的 cancel。
- 所有应答都会被 `stamped` 改写为“页面自己的 id 与版本”，防止宿主侧的 id 与页面请求不匹配。

**本节来源**
- [runtime.ts:1-181](file://src/main/artifacts/runtime.ts#L1-L181)

### Agent Host：分发与实现

`src/agent-host/artifacts/runtime/` 是能力的真正落点：

- `calls.ts` 把主进程的 relay 接到分发器，形成“send → answer 回调”的桥。
- `dispatcher.ts` 按 `cap` 与 `op` 选择实现，并把 `RuntimeError` 统一成应答。
- `db-capability.ts` 实现集合读写、查询与变更订阅；`files-capability.ts` 实现 Artifact 工作区内的文件列举与读取；`sample-capability.ts` 实现向 Agent 提问。
- `content.ts`（共享侧）与宿主侧的类型能力配合，为“由类型生成的 Artifact”提供 `content.read` / `content.write`。
- `data.ts` 与 `data-tools.ts` 是宿主侧的数据访问与工具层，服务于能力实现和 Agent 工具调用，**不是页面可直接声明的能力**。
- `consent.ts` 负责授权询问、记录与撤销。
- `types/capability.ts` 描述能力在宿主侧的类型契约。

**本节来源**
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [calls.ts](file://src/agent-host/artifacts/runtime/calls.ts)
- [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts)
- [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)
- [sample-capability.ts](file://src/agent-host/artifacts/runtime/sample-capability.ts)
- [data.ts](file://src/agent-host/artifacts/runtime/data.ts)
- [data-tools.ts](file://src/agent-host/artifacts/runtime/data-tools.ts)
- [capability.ts](file://src/agent-host/artifacts/types/capability.ts)

## 架构总览

下面的时序图描述一次 `kettu.use('files')` 加一次 `files.read` 的完整链路。每一步都对应一个明确的校验点。

```mermaid
sequenceDiagram
    participant Page as "Artifact 页面"
    participant RT as "页面运行时"
    participant Main as "主进程 runtime.ts"
    participant Host as "Agent Host dispatcher.ts"
    participant Consent as "consent.ts"
    participant Impl as "files-capability.ts"

    Page->>RT: "kettu.use('files')"
    RT->>Main: "POST /_kettu/v1 {kind:'use', cap:'files'}"
    Main->>Main: "isRuntimeRequest + readBody 上限校验"
    Main->>Host: "relay.send(artifactId, message)"
    Host->>Host: "parseRuntimeMessage 形状校验"
    Host->>Consent: "检查该 Artifact 的 files 授权"
    alt "尚未授权"
        Consent-->>Page: "ArtifactConsentAsk（界面弹窗）"
        Consent->>Consent: "记录或拒绝"
    end
    Host-->>Main: "{ok:true, value:{ops:[...]}}"
    Main-->>RT: "stamped 应答（JSON）"
    RT->>RT: "capabilityNamespace + only(ops) + freeze"
    RT-->>Page: "冻结命名空间"
    Page->>RT: "ns.read('a.txt')"
    RT->>Main: "{kind:'call', cap:'files', op:'read', args}"
    Main->>Main: "files 触发 reading() 收紧来源策略"
    Main->>Host: "relay.send"
    Host->>Impl: "read(path, as)"
    Impl-->>Host: "文本或 base64"
    Host-->>Main: "{ok:true, value}"
    Main-->>RT: "JSON 应答"
    RT-->>Page: "Promise resolve"
```

**图表来源**
- [runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [runtime.ts](file://src/main/artifacts/runtime.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)

## 详细组件分析

### 能力清单与命名空间

#### CapabilityTransport 的 call 与 stream

`capabilities.ts` 把命名空间与传输解耦，只依赖一个极小的接口：

- `call(cap, op, args)`：发送一次请求，成功时以应答的 `value` 兑现，失败时以 `RuntimeError` 形状的错误拒绝。
- `stream(cap, op, args, onEvent, onEnd?)`：每个事件交给 `onEvent`；结束时调用一次 `onEnd`，正常结束传 `null`，异常结束传错误对象；返回值是取消函数。

`call` / `stream` 的语义由页面运行时实现（见上一节），因此命名空间层不需要知道传输是 fetch 还是 port。

#### only(ops)：只暴露宿主已授权的操作

`only(ops, all)` 是“最小暴露面”的核心：

- 遍历命名空间候选函数表；
- 只保留名字出现在 `ops` 集合中的函数；
- 用 `Object.freeze` 冻结结果。

这意味着宿主可以通过“回答哪些 op”来精确控制页面能看到什么，页面即使知道某个操作名也调用不到未授权的方法。`capabilityNamespace(cap, ops, transport)` 是入口：`content` 走独立构建器；`db` / `files` / `sample` 走 `BUILDERS` 表；未知能力返回 `null`。

#### db 能力

`db` 命名空间的操作与参数约定：

| 操作 | 参数 | 说明 |
|---|---|---|
| `get` | `collection, id` | 读取单条记录 |
| `set` | `collection, id, value, opts?` | 写入；`opts.baseVersion` 存在时作为乐观并发条件 |
| `update` | `collection, id, patch, opts?` | 局部更新；同样支持 `baseVersion` |
| `delete` | `collection, id, opts?` | 删除；同样支持 `baseVersion` |
| `list` | `collection, opts?` | `opts` 取 `after`、`limit` |
| `query` | `collection, opts?` | `opts` 取 `where`、`orderBy`、`limit` |
| `collections` | 无 | 列出集合名 |
| `watch` | `watch(onChange)` 或 `watch(collection, onChange)` | 流式订阅；没有函数监听器时抛 `TypeError` |

`baseVersion` 的处理集中在内部 `base` 辅助函数：只有显式给出时才加入参数，`undefined` 不会污染请求。

#### files 能力

| 操作 | 参数 | 说明 |
|---|---|---|
| `list` | `path?` | 省略时传空字符串，表示工作区根 |
| `read` | `path, opts?` | `opts.as === 'bytes'` 时请求 base64，否则请求文本 |

`read` 的字节分支会在页面内把 base64 解码为 `Uint8Array` 返回；文本分支直接返回 `value.text`。这是页面能拿到的唯一文件访问方式，且被限制在该 Artifact 的工作区范围内。

#### sample 能力

`sample.ask(prompt, opts?)` 是一个把流包装成 Promise 的适配器：

- `opts` 支持 `format`、`images`、`onText`、`signal`；
- 文本增量事件以 `type: 'text'` 交给 `onText`；
- `type: 'answer'` 记录最终答案：`format === 'json'` 取 `json` 字段，否则取 `text`；
- 流结束时若无答案，以 `failed` + “The agent gave no answer.” 拒绝；
- `signal` 为 `AbortSignal` 时，中止会调用取消函数并以 `failed` + “The question was cancelled.” 拒绝；若传入时已中止则立即生效。

#### content 能力

`content` 不属于声明列表，只在类型查看器中出现，操作固定为 `read` 与 `write`：

- `read(version)` 返回 `{ type, format, version, head, entry, text, files }`，其中 `head` 是最新版本，只有最新版本可写。
- `write(baseVersion, text, files?)` 基于最新版本产生一个新版本；`files` 用于在 `images/` 下新增图片（路径 + base64）。
- `contentNamespace` 要求 `ops` 同时包含 `read` 与 `write`，否则返回 `null`；返回对象同样被冻结。

**本节来源**
- [capabilities.ts:1-140](file://src/shared/artifact-runtime/capabilities.ts#L1-L140)
- [content.ts:1-58](file://src/shared/artifact-runtime/content.ts#L1-L58)

#### RuntimeError 的形态

所有失败都以 `{ code, message }` 表达。`code` 的语义如下：

| code | 含义 | 页面侧典型表现 |
|---|---|---|
| `not_declared` | 该版本没有声明此能力 | `use` 得到 `null`，或调用被拒 |
| `not_allowed` | 已声明但用户未授权 / 被拒绝 | 调用 reject，应显示占位而不是报错崩溃 |
| `unsupported` | 能力或操作不存在（含跨版本已删除的 op） | 调用 reject |
| `invalid` | 消息或参数形状不合法 | 调用 reject |
| `too_large` | 消息超过 8 MB | 请求被 413 拒绝 |
| `rate_limited` | 调用过于频繁 | 调用 reject，可退避重试 |
| `conflict` | 版本冲突（如 `baseVersion` 过期） | 调用 reject，应提示刷新 |
| `not_found` | 目标记录或文件不存在 | 调用 reject |
| `failed` | 其他执行失败（含超时、流异常结束） | 调用 reject |

页面侧的错误对象由运行时 `failure()` 构造：`message` 取宿主文案，`code` 取宿主 code，缺省为 `failed`。因此页面可以用 `err.code` 做分支，用 `err.message` 展示文本。

**本节来源**
- [artifact-capabilities.ts:60-105](file://src/shared/artifact-capabilities.ts#L60-L105)
- [runtime.ts:150-230](file://src/shared/artifact-runtime/runtime.ts#L150-L230)

### 调用链路与校验点

#### 页面发起

页面只能通过 `kettu.use(cap)` 获得命名空间，随后调用命名空间方法。调用会被运行时转换为 `{ v, id, kind: 'call' | 'stream', cap, op, args }` 并发送。id 由页面运行时自增生成（形如 `k1`、`k2`），只用于匹配应答。

#### 第一道校验：页面消息上限

`page-messages.ts` 的 `MESSAGE_BYTES = 64 * 1024` 约束编辑器通道的页面消息；能力请求走 8 MB 的 `RUNTIME_MESSAGE_BYTES`。两者目的不同：前者防止高频小消息被异常放大，后者允许一次传入文档或带图片的提问。

#### 第二道校验：parsePageMessage

`parsePageMessage` 只接受 `v === 1`、合法 `id`、长度受限的 `kind`。`select*` / `preview*` 与 `page-error` 进入专用解析；其余透传为能力消息。这一层不校验 `cap` / `op` / `args`，因为编辑器消息与能力消息共用入口，而能力消息的严格校验在共享契约层完成。

#### 第三道校验：主进程入口

主进程 `respondRuntime`：

1. 方法必须为 POST，否则 405；
2. `readBody` 以 8 MB 为限，超限 413 `too_large`；
3. JSON 解析失败 400 `invalid`；
4. 若消息不是能力 kind，交给编辑器处理；
5. 否则进入 `relayMessage`。

`relayMessage` 再检查 kind 是否属于能力集合，并识别 `cancel`。对 `files` / `sample` 调用 `relay.reading(artifactId)`，把该来源标记为“会读取外部内容”，后续资源加载按严格策略执行。

#### 第四道校验：Agent Host

`dispatcher.ts` 收到消息后使用共享的 `parseRuntimeMessage` 校验：版本为 ≥1 整数、id 匹配正则、`cap` 与 `op` 匹配命名规则、`args` 缺省为 `null`。随后按 `cap` / `op` 查表分发；未找到对应实现返回 `unsupported`；声明不包含该能力返回 `not_declared`；Consent 未通过返回 `not_allowed`。

#### 第五道校验：具体实现

- `db-capability.ts` 校验集合名、id、分页与查询参数，处理 `baseVersion` 冲突（`conflict`）。
- `files-capability.ts` 校验路径落在 Artifact 工作区内，拒绝目录穿越；读取失败返回 `not_found` 或 `failed`。等待用户授权的时长由 `CONTENT_WAIT_MS` 约束（定义在宿主的授权/内容路径中），超时同样以错误结束而不是无限等待。
- `sample-capability.ts` 校验提示词与图片大小，向选定 Agent 发起会话并以流式事件返回。

#### 回传路径

结果是逐层原样回传的：

1. 实现返回 `RuntimeAnswer`；
2. `calls.ts` 通过 relay 的 answer 回调上抛；
3. 主进程对单次调用 `stamped` 后以 JSON 返回；对流式调用写入 NDJSON（每行一条）；
4. 页面运行时 `request` / `streamed` 解析；
5. `CapabilityTransport` 转成 Promise 或事件回调；
6. 命名空间方法把结果交给页面。

主进程的 `stamped` 会强制把 `v` 与 `id` 改回页面请求的值，因此页面不需要信任宿主侧的标识。

#### Promise 与流的语义

```mermaid
flowchart TD
    Start(["stream 开始"]) --> Send["发送 kind:'stream' 消息"]
    Send --> Wait{"收到应答"}
    Wait -->|"含 event"| OnEvent["调用 onEvent"]
    OnEvent --> Wait
    Wait -->|"done:true"| OnEndNull["onEnd(null)"]
    Wait -->|"ok:false"| OnEndErr["onEnd(error)"]
    Wait -->|"连接关闭且未 done"| Failed["failed: The stream ended"]
    OnEndNull --> Stop(["结束"])
    OnEndErr --> Stop
    Failed --> Stop
    Cancel(["页面调用 cancel"]) --> Abort["删除等待项 + 发送 cancel / abort fetch"]
    Abort --> Stop
```

**图表来源**
- [runtime.ts:90-160](file://src/shared/artifact-runtime/runtime.ts#L90-L160)
- [runtime.ts:92-181](file://src/main/artifacts/runtime.ts#L92-L181)

`call` 的语义更简单：`ok === true` 时以 `value` 兑现，否则抛出带 `code` 的错误。

流式调用有三条终止路径，页面必须都处理：

- 正常 `done` → `onEnd(null)`；
- 错误 → `onEnd(error)`；
- 连接意外结束 → 运行时补一条 `failed` + “The stream ended”。

取消函数的行为：在 port 传输下删除等待项并发送 `cancel`；在 fetch 传输下中止请求。主进程收到 `cancel` 会回 `ok`，并将流的读取端关闭。

**本节来源**
- [page-messages.ts:629-675](file://src/shared/artifact-runtime/page-messages.ts#L629-L675)
- [runtime.ts:1-230](file://src/shared/artifact-runtime/runtime.ts#L1-L230)
- [runtime.ts:1-181](file://src/main/artifacts/runtime.ts#L1-L181)

### Consent 授权

授权以 **Artifact 为单位**，以 **能力为维度**：

- 需要授权的能力是 `files` 与 `sample`；`db` 不需要弹窗，因为它只访问该 Artifact 自己的数据空间。
- 触发条件包括：某能力在该 Artifact 上**首次使用**（`use` 或第一次实际 op）；**敏感操作**（读取工作区文件、向 Agent 提问）在授权记录缺失或已撤销时再次确认；**跨 Artifact 的数据访问**不会沿用另一个 Artifact 的授权，因为授权键是 `artifactId`。
- 询问内容由 `ArtifactConsentAsk` 提供：`requestId`、`artifactId`、`title`、`project`、`capability`、`agent`。提示文案使用 Artifact 标题与项目文件夹的最后一段，并说明将执行什么能力；`sample` 还会说明由哪个 Agent 回答问题（无可用 Agent 时为 `null`）。
- 持久化范围：按 Artifact 记录允许的能力列表，并在“设置 › Artifacts”中以 `ArtifactConsentRow` 展示（标题、项目、能力、当前 Agent）。撤销即从该行移除对应能力。
- 拒绝后的降级：
  - 宿主在 `use` 回答中省略该 op，或直接回答 `null`，命名空间因此缺省；
  - 若页面仍尝试调用，返回 `not_allowed`；
  - 页面应显示占位与“去设置中授权”的提示，而不是把错误当成崩溃。对 `files` 可以显示“无法读取工作区文件”，对 `sample` 可以显示“问答不可用”。

```mermaid
stateDiagram-v2
    [*] --> 未询问
    未询问 --> 已授权 : "用户同意"
    未询问 --> 已拒绝 : "用户拒绝"
    已授权 --> 已撤销 : "设置中移除"
    已拒绝 --> 未询问 : "再次调用时重新询问"
    已撤销 --> 未询问 : "再次调用时重新询问"
    已授权 --> 已授权 : "后续调用直接放行"
```

**图表来源**
- [artifact-capabilities.ts:130-191](file://src/shared/artifact-capabilities.ts#L130-L191)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)

`isStrictDeclaration` 与 Consent 联动：一旦声明了 `files` / `sample`，该 Artifact 就按严格来源加载，避免“页面读到本地内容后通过 CDN 外带”。

**本节来源**
- [artifact-capabilities.ts:1-60](file://src/shared/artifact-capabilities.ts#L1-L60)
- [artifact-capabilities.ts:160-191](file://src/shared/artifact-capabilities.ts#L160-L191)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)

### 来源隔离与策略

#### 自定义协议与独立来源

`origins.ts` 注册 `kettu-artifact` 协议，并赋予它 `standard`、`secure`、`supportFetchAPI`、`stream`、`codeCache` 特权：

- `standard` 让 URL 具备正常的 origin 语义，从而可以做同源判断与存储分区；
- `secure` 让它被视为安全上下文，`fetch`、`crypto` 等 API 可用；
- `supportFetchAPI` 允许页面用 `fetch` 访问自身来源（这正是能力传输 `POST /_kettu/v1` 的基础）；
- `stream` 支持流式响应（NDJSON 流式能力依赖它）；
- `codeCache` 允许缓存编译后的脚本，改善重复加载性能。

每个 Artifact 拥有**独立 origin**，因此也拥有独立的 localStorage、IndexedDB、Cache Storage。两个 Artifact 之间不存在共享存储，这是“不能跨 Artifact 读取”的第一层保障。`artifactHost` 负责从请求的 origin/host 还原 `artifactId`，主进程再用它绑定 relay 与 Consent 记录。

#### protocol.ts：只提供当前版本

`protocol.ts` 是协议处理器，服务 `/_kettu/v/<version>/<path>` 形式的路径（页面运行时也用该正则识别版本）：

- 只提供**当前版本**的文件；历史版本的路径不再可读，避免页面读到已被替换的内容。
- 拒绝目录穿越：任何越出该版本目录的路径都不返回内容。
- 未知路径不返回目录列表，也不回退到其他文件。
- 当内容尚未就绪或已被淘汰时返回 **503**，表示“该版本当前不可用”，页面应把它当作暂时性失败。
- 与 `content-cache.ts`、`files.ts` 配合，从本地内容缓存/工作区读取字节；`thumbnails.ts` 负责缩略图帧（该场景没有能力中继）。

#### policy.ts：响应头

`artifactHeaders(reading)` 生成统一响应头，`reading` 参数表示该来源是否会读取外部内容（由 `relay.reading` 在首次 `files` / `sample` 时置为严格）：

- CSP：限制脚本、样式、连接与图片来源；严格模式下不允许远端 CDN；
- `frame-ancestors`：只允许应用自身嵌入，防止被外部页面套框；
- `X-Content-Type-Options: nosniff`：阻止内容类型嗅探；
- 其他基础头用于隔离与缓存控制。

主进程在 JSON 与 NDJSON 应答上也复用 `artifactHeaders(true)`，确保能力响应同样带上策略头。

#### guards.ts：检查点

`guards.ts` 在窗口/框架层做最后一道拦截：

- **frame 提交超时**：在限定时间内未完成提交的 frame 会被中止，避免加载悬挂；
- **导航拦截**：阻止 frame 导航到非 Artifact 来源，防止页面把自身带到不受控站点；
- **下载拦截**：取消页面发起的下载；
- **弹窗/新窗口拦截**：拒绝 `window.open` 类行为。

失败时该次加载/动作被中止，窗口保持空白或错误态，不会呈现未经策略化的内容；具体处置分支集中在 `guards.ts`。

```mermaid
flowchart TD
    Nav(["frame 开始加载"]) --> Origin{"来源是 kettu-artifact?"}
    Origin -->|"否"| Block["拦截并中止"]
    Origin -->|"是"| Commit{"提交超时?"}
    Commit -->|"是"| Abort["中止加载，窗口留空"]
    Commit -->|"否"| Header["应用 artifactHeaders"]
    Header --> Serve["protocol.ts 提供当前版本文件"]
    Serve --> Ok(["页面运行"])
    Block --> End(["结束"])
    Abort --> End
```

**图表来源**
- [origins.ts](file://src/main/artifacts/origins.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)

**本节来源**
- [origins.ts](file://src/main/artifacts/origins.ts)
- [protocol.ts](file://src/main/artifacts/protocol.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [guards.ts](file://src/main/artifacts/guards.ts)
- [index.ts](file://src/main/artifacts/index.ts)
- [content-cache.ts](file://src/main/artifacts/content-cache.ts)
- [files.ts](file://src/main/artifacts/files.ts)
- [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)

### iframe 与查看器沙箱

Artifact 页面始终运行在 iframe 中，而不是应用主文档里：

- `artifact-iframe.tsx` 创建 frame，配置 `sandbox` 与 `allow` 列表，并把页面消息的通道（channel）与 frame 绑定；
- `artifact-host.ts` 负责“宿主—frame”的桥接，包括向 frame 发送驱动消息、接收选点与能力消息；
- `artifact-viewer.tsx` 与 `stores/artifact-viewer.ts` 维护当前 Artifact、版本、页面参数与选中状态。

原则是：**能力不通过放宽 iframe 的 `allow` 列表获得**。新增能力应走 `kettu.use` 的消息通道，而不是给 frame 增加更多浏览器权限。这样即使页面被替换，它也只能拿到当前 Artifact 被授权的 op。

**本节来源**
- [artifact-iframe.tsx](file://src/renderer/src/features/artifacts/artifact-iframe.tsx)
- [artifact-host.ts](file://src/renderer/src/features/artifacts/artifact-host.ts)
- [artifact-viewer.tsx](file://src/renderer/src/features/artifacts/artifact-viewer.tsx)
- [artifact-viewer.ts](file://src/renderer/src/stores/artifact-viewer.ts)

### 安全边界小结

| 边界 | 实现方式 |
|---|---|
| 页面不能访问 Node | 页面运行在 `kettu-artifact` 自定义协议的 iframe 中，没有 Node 集成与预加载桥；能力只能经消息通道申请 |
| 不能跨 Artifact 读取 | 每个 Artifact 独立 origin 与独立存储；`protocol.ts` 只服务当前版本；`artifactHost` 把来源绑定到唯一 `artifactId`；Consent 以 `artifactId` 为键 |
| 能力必须经 Consent | `files` / `sample` 逐 Artifact 授权；未授权返回 `not_allowed`，`use` 不回该 op |
| 调用必须经 Guard | 导航、下载、弹窗、提交超时都在 `guards.ts` 拦截；响应头由 `policy.ts` 统一施加 |
| 参数不进入主进程日志 | 主进程中继只读取 `kind`（严格来源判断时读取 `cap`），请求体原样转发，不解析参数；宿主侧日志以 `cap` / `op` 与错误码定位，提示词、文件内容等敏感参数不落日志 |

需要再次强调：Artifacts 页面没有远端数据源，所有能力都在本机受限执行；页面展示的研究摘要、大盘复盘等研究输出不构成投资建议。

**本节来源**
- [runtime.ts:1-30](file://src/main/artifacts/runtime.ts#L1-L30)
- [origins.ts](file://src/main/artifacts/origins.ts)
- [artifact-capabilities.ts:1-60](file://src/shared/artifact-capabilities.ts#L1-L60)

### 扩展清单：新增一项页面能力

新增能力时按以下顺序改动，任何一步缺失都会导致“页面能看到但调用不通”或“调用了但被拦截”：

1. **声明契约**：在 `artifact-capabilities.ts` 中新增能力名、op 列表与参数/返回值类型；若需要用户授权，加入 `CONSENT_CAPABILITIES` 并更新 `isConsentCapability`；若会读取外部内容，确认 `isStrictDeclaration` 的判定是否需要包含它。共享层只放类型、常量与纯校验函数，不放实现。
2. **构建命名空间**：在 `artifact-runtime/capabilities.ts` 的 `BUILDERS` 中注册构建器，内部用 `only(ops, {...})` 暴露操作，用 `transport.call` / `transport.stream` 转发；返回值必须可冻结。若该能力只给类型查看器使用，改为在 `content.ts` 这类独立命名空间中实现，并让 `capabilityNamespace` 走独立分支。
3. **实现并注册分发**：在 `agent-host/artifacts/runtime/` 新增实现文件，校验参数、访问本机数据、返回 `RuntimeAnswer`；在 `dispatcher.ts` 中把 `cap` / `op` 注册到该实现，并确保未知 op 返回 `unsupported`、未声明返回 `not_declared`。
4. **Consent 文案与判定**：在 `consent.ts` 中补充触发条件（首次使用、敏感 op、跨 Artifact）与提示文案，使用 `ArtifactConsentAsk` 的字段生成可读文本；拒绝时返回 `not_allowed`，并保证 `use` 不再回该 op。
5. **主进程策略**：若能力会读取外部内容，确认 `relayMessage` 中是否需要像 `files` / `sample` 一样调用 `relay.reading`；如需新的响应头或来源规则，改 `policy.ts` 而不是在页面里放宽。
6. **页面使用与降级**：页面先 `kettu.use(cap)`，为 `null` 或缺少 op 的情况准备占位；调用处按 `err.code` 分支处理 `not_allowed` / `conflict` / `not_found`。
7. **测试**：至少覆盖四类——
   - 消息与命名空间：`page-messages.test.ts`、`runtime.test.ts` 的既有模式；
   - 分发与实现：仿照 `files-capability.test.ts`，测参数校验、错误码与流式结束；
   - 策略与守卫：`policy.test.ts`、`guards.test.ts`；
   - 隔离：`artifacts-isolation.test.ts`、`account-isolation.test.ts` 验证不跨 Artifact、不跨账户。

**本节来源**
- [artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [consent.ts](file://src/agent-host/artifacts/runtime/consent.ts)
- [policy.ts](file://src/main/artifacts/policy.ts)
- [files-capability.test.ts](file://src/agent-host/artifacts/runtime/files-capability.test.ts)

### 最小能力骨架示例

下面是一个**示意性**骨架（不是仓库现有代码的拷贝），展示“声明 → 命名空间 → 分发 → 页面使用”的最小闭环。真实实现应沿用各文件的既有风格与错误码。

```ts
// 1) 共享契约：新增能力名与 op
export const DECLARED_CAPABILITIES = ['db', 'files', 'sample', 'notes'] as const

// 2) 页面命名空间：只暴露宿主回答的 op
function notes(ops: ReadonlySet<string>, transport: CapabilityTransport): Namespace {
  return only(ops, {
    get: (id: string) => transport.call('notes', 'get', { id }),
    put: (id: string, text: string) => transport.call('notes', 'put', { id, text }),
  })
}

// 3) 宿主实现：校验参数并返回 value 或 RuntimeError
async function handleNotes(op: string, args: unknown): Promise<unknown> {
  if (op === 'get') {
    const { id } = args as { id?: unknown }
    if (typeof id !== 'string') throw { code: 'invalid', message: 'id 必须是字符串' }
    return readLocalNote(id) // 本机读取，失败抛 not_found
  }
  if (op === 'put') return writeLocalNote(args)
  throw { code: 'unsupported', message: `未知操作 ${op}` }
}

// 4) 分发注册：dispatcher 中把 notes 的 op 指到 handleNotes

// 5) 页面使用：处理 null 与错误码
const ns = await kettu.use('notes')
if (!ns) showPlaceholder('笔记能力不可用')
else {
  try { const note = await ns.get('today') } 
  catch (err) { showError(err.code === 'not_allowed' ? '未授权' : '读取失败') }
}
```

**本节来源**
- [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts)
- [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)

### 排障指南

| 现象 | 可能原因 | 排查与处理 |
|---|---|---|
| `kettu.use` 返回 `null` | 能力未声明；Consent 未记录或被撤销；当前 frame 无 relay（缩略图）；超过 `USE_WAIT_MS`（10 秒） | 检查版本声明与 Consent 行；确认不是缩略图帧；观察是否有 10 秒延迟 |
| 调用 reject 且 `code = not_allowed` | 用户拒绝或撤销了该能力的授权 | 引导用户到“设置 › Artifacts”重新授权；页面显示占位 |
| 调用 reject 且 `code = not_declared` | 版本没有声明该能力 | 检查 `parseDeclaration` 的结果与版本记录 |
| 调用 reject 且 `code = unsupported` | 跨版本页面调用了已删除的 op，或宿主未注册该 op | 对齐页面运行时版本与 `RUNTIME_VERSIONS`；检查 `dispatcher.ts` 注册表 |
| 调用在 60 秒后 `failed`“Kettu took too long to answer.” | 单次调用超过 `ANSWER_WAIT_MS`；Consent 等待过久 | 检查 `consent.ts` 与 `CONTENT_WAIT_MS` 路径；确认弹窗是否被遮挡 |
| 流收不到 `onEnd` | 页面提前卸载、连接被中止、宿主未发送 `done` | 运行时会在连接结束时补 `failed`；确保页面在卸载时调用取消函数并忽略后续回调 |
| 页面被 CSP 拦截 | 声明了 `files` / `sample` 后进入严格来源，远端 CDN 被禁 | 移除远端依赖，或把资源改为本版本内文件 |
| 页面被 frame guard 拦截 | 导航到非 Artifact 来源、提交超时、尝试下载或弹窗 | 检查 `guards.ts` 日志；避免页面内导航与 `window.open` |
| 缩略图里调用能力无效 | 缩略图帧无 relay | 属预期行为：`use` 回 `null`，其他回 `unsupported`；能力只在查看器中可用 |
| 收到 413 | 消息超过 8 MB | 减小文档或图片体积；分批传输 |
| 页面卸载竞态导致 Promise 悬挂 | 请求发出后 frame 被销毁 | 在页面卸载时取消流；调用方对 `failed` 做兜底 |

**本节来源**
- [runtime.ts:40-230](file://src/shared/artifact-runtime/runtime.ts#L40-L230)
- [runtime.ts:92-181](file://src/main/artifacts/runtime.ts#L92-L181)
- [page-messages.ts:650-675](file://src/shared/artifact-runtime/page-messages.ts#L650-L675)
- [guards.ts](file://src/main/artifacts/guards.ts)

## 契约—实现—测试对照

| 契约 | 实现 | 测试 |
|---|---|---|
| `kettu.use` 与能力声明 | [artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)、[runtime.ts](file://src/shared/artifact-runtime/runtime.ts) | [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts) |
| `CapabilityTransport.call/stream` 与 `only(ops)` | [capabilities.ts](file://src/shared/artifact-runtime/capabilities.ts) | [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts) |
| 页面消息形状与 `MESSAGE_BYTES` | [page-messages.ts](file://src/shared/artifact-runtime/page-messages.ts) | [page-messages.test.ts](file://src/shared/artifact-runtime/page-messages.test.ts) |
| 页面错误上报 | [page-errors.ts](file://src/shared/artifact-runtime/page-errors.ts) | [page-errors.test.ts](file://src/shared/artifact-runtime/page-errors.test.ts) |
| `POST /_kettu/v1` 中继与超时 | [runtime.ts](file://src/main/artifacts/runtime.ts) | [page-messages.test.ts](file://src/shared/artifact-runtime/page-messages.test.ts) |
| 能力分发 | [dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)、[calls.ts](file://src/agent-host/artifacts/runtime/calls.ts) | [files-capability.test.ts](file://src/agent-host/artifacts/runtime/files-capability.test.ts) |
| `db` 能力 | [db-capability.ts](file://src/agent-host/artifacts/runtime/db-capability.ts) | [account-isolation.test.ts](file://src/agent-host/artifacts/account-isolation.test.ts) |
| `files` 能力与 Consent | [files-capability.ts](file://src/agent-host/artifacts/runtime/files-capability.ts)、[consent.ts](file://src/agent-host/artifacts/runtime/consent.ts) | [files-capability.test.ts](file://src/agent-host/artifacts/runtime/files-capability.test.ts) |
| `sample` 能力 | [sample-capability.ts](file://src/agent-host/artifacts/runtime/sample-capability.ts) | [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts) |
| `content` 独立命名空间 | [content.ts](file://src/shared/artifact-runtime/content.ts) | [runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts) |
| 独立来源与协议 | [origins.ts](file://src/main/artifacts/origins.ts)、[protocol.ts](file://src/main/artifacts/protocol.ts) | [protocol.test.ts](file://src/main/artifacts/protocol.test.ts) |
| 响应头策略 | [policy.ts](file://src/main/artifacts/policy.ts) | [policy.test.ts](file://src/main/artifacts/policy.test.ts) |
| 导航/下载/弹窗/提交守卫 | [guards.ts](file://src/main/artifacts/guards.ts) | [guards.test.ts](file://src/main/artifacts/guards.test.ts) |
| 跨 Artifact 隔离 | [origins.ts](file://src/main/artifacts/origins.ts)、[artifact-iframe.tsx](file://src/renderer/src/features/artifacts/artifact-iframe.tsx) | [artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts) |
| 内容缓存与文件服务 | [content-cache.ts](file://src/main/artifacts/content-cache.ts)、[files.ts](file://src/main/artifacts/files.ts) | [protocol.test.ts](file://src/main/artifacts/protocol.test.ts) |
| 缩略图无运行时 | [thumbnails.ts](file://src/main/artifacts/thumbnails.ts)、[runtime.ts](file://src/main/artifacts/runtime.ts) | [protocol.test.ts](file://src/main/artifacts/protocol.test.ts) |

## 性能与资源考量

- **两级消息上限**：编辑器消息 64 KB，能力消息 8 MB。前者保护高频通道，后者允许整篇文档或带图片提问。主进程 `readBody` 会在超限时立即取消读取，避免把超大请求全部缓冲进内存。
- **流式而非轮询**：`sample` 与 `db.watch` 使用流式应答，NDJSON 逐行下发，页面边收边处理，减少首字节等待。
- **超时分层**：页面 `use` 10 秒兜底，主进程单次回答 60 秒，Consent 另有 `CONTENT_WAIT_MS`。分层超时避免某一层无限等待拖垮整体。
- **来源缓存与代码缓存**：`kettu-artifact` 协议启用 `stream` 与 `codeCache`，静态文件与编译脚本可被缓存；`protocol.ts` 只服务当前版本，天然避免旧版本缓存膨胀。
- **冻结命名空间**：`Object.freeze` 开销集中在 `use` 时一次，之后每次调用只是消息往返，不产生额外对象分配。
- **主进程中继的零解析**：只读 `kind`（与严格来源判断所需的 `cap`），不反序列化参数结构，降低主进程 CPU 与日志敏感信息暴露面。

## 结论

Artifacts 页面能力体系的核心是“**契约在共享层、执行在宿主、授权在用户、隔离在来源**”：

- `artifact-capabilities.ts` 用一份共享契约统一了版本、消息、错误与 Consent 的数据形状；
- `capabilities.ts` 用 `only(ops)` 与冻结命名空间把“宿主允许什么”精确映射为“页面能看到什么”；
- 主进程只做透明中继与超时控制，真正的业务判定在 Agent Host 的 `dispatcher.ts` 与各能力实现里；
- `origins.ts`、`protocol.ts`、`policy.ts`、`guards.ts` 从来源、文件、响应头、window 行为四个层面提供隔离；
- Consent 以 Artifact 为单位记录，拒绝后通过“命名空间缺省 + `not_allowed` + 页面占位”平稳降级。

扩展新能力时，按“声明 → 命名空间 → 分发实现 → Consent → 策略 → 页面降级 → 测试”的顺序推进，并始终记住：页面不能访问 Node，不能跨 Artifact 读取，所有调用都必须经过 Consent 与 Guard；Artifacts 页面没有远端数据源，能力均在本机受限执行，研究类输出不构成投资建议。