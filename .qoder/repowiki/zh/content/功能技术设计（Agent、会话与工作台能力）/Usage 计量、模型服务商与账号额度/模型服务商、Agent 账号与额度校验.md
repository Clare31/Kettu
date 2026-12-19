# 模型服务商、Agent 账号与额度校验

<cite>
**本文引用的文件**
- [providers.ts](file://src/shared/providers.ts)
- [providers.test.ts](file://src/shared/providers.test.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-providers.test.ts](file://src/shared/agent-providers.test.ts)
- [plan-limits.ts](file://src/shared/plan-limits.ts)
- [agents.ts（共享 Harness 清单）](file://src/shared/agents.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [providers/index.ts](file://src/agent-host/providers/index.ts)
- [providers/library.ts](file://src/agent-host/providers/library.ts)
- [providers/manager.ts](file://src/agent-host/providers/manager.ts)
- [providers/port.ts](file://src/agent-host/providers/port.ts)
- [providers/adapters.ts](file://src/agent-host/providers/adapters.ts)
- [providers/validate.ts](file://src/agent-host/providers/validate.ts)
- [providers/agent-validate.ts](file://src/agent-host/providers/agent-validate.ts)
- [providers/manifest.ts](file://src/agent-host/providers/manifest.ts)
- [providers/presets.json](file://src/agent-host/providers/presets.json)
- [providers/probe.ts](file://src/agent-host/providers/probe.ts)
- [providers/balance.ts](file://src/agent-host/providers/balance.ts)
- [providers/backup.ts](file://src/agent-host/providers/backup.ts)
- [providers/migration.ts](file://src/agent-host/providers/migration.ts)
- [agents.ts（Agent 监督与账号读取）](file://src/agent-host/agents.ts)
- [agent-reports.ts](file://src/agent-host/agent-reports.ts)
- [host.ts](file://src/agent-host/host.ts)
- [vendor-usage/stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [vendor-usage/common.ts](file://src/agent-host/vendor-usage/common.ts)
- [vendor-usage/codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [vendor-usage/antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)
- [antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [model-requests/reader.ts](file://src/agent-host/model-requests/reader.ts)
- [model-requests/pages.ts](file://src/agent-host/model-requests/pages.ts)
- [model-requests/claude.ts](file://src/agent-host/model-requests/claude.ts)
- [model-requests/codex.ts](file://src/agent-host/model-requests/codex.ts)
- [model-requests/pi.ts](file://src/agent-host/model-requests/pi.ts)
- [model-requests/antigravity.ts](file://src/agent-host/model-requests/antigravity.ts)
- [model-requests/acp-messages.ts](file://src/agent-host/model-requests/acp-messages.ts)
- [renderer stores/providers.ts](file://src/renderer/src/stores/providers.ts)
- [providers-section.tsx](file://src/renderer/src/features/settings/providers/providers-section.tsx)
- [add-provider-dialog.tsx](file://src/renderer/src/features/settings/providers/add-provider-dialog.tsx)
- [provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx)
- [provider-detail-dialogs.tsx](file://src/renderer/src/features/settings/providers/provider-detail-dialogs.tsx)
- [providers/helpers.ts](file://src/renderer/src/features/settings/providers/helpers.ts)
- [agent-providers.tsx](file://src/renderer/src/features/settings/agent-providers.tsx)
- [agent-model-providers.tsx](file://src/renderer/src/features/settings/agent-model-providers.tsx)
- [provider-accounts.ts](file://src/renderer/src/features/settings/provider-accounts.ts)
- [subscription-label.ts](file://src/renderer/src/features/settings/subscription-label.ts)
- [plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [update-keys.json](file://src/main/update-keys.json)
- [release-signature.ts](file://src/main/release-signature.ts)
- [log/redact.ts](file://src/shared/log/redact.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)
- [proxy-resolve.ts](file://src/agent-host/proxy-resolve.ts)
- [config-backup.ts](file://src/agent-host/config-backup.ts)
- [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts)
- [providers/adapters.test.ts](file://src/agent-host/providers/adapters.test.ts)
- [providers/manager.test.ts](file://src/agent-host/providers/manager.test.ts)
- [providers/migration.test.ts](file://src/agent-host/providers/migration.test.ts)
- [providers/agent-validate.test.ts](file://src/agent-host/providers/agent-validate.test.ts)
- [vendor-usage/stored-sign-in.test.ts](file://src/agent-host/vendor-usage/stored-sign-in.test.ts)
</cite>

## 目录
1. [引言](#引言)
2. [概念澄清：三类互不相同的对象](#概念澄清三类互不相同的对象)
3. [服务商配置全流程](#服务商配置全流程)
4. [签名预设清单与合并规则](#签名预设清单与合并规则)
5. [连通性与余额](#连通性与余额)
6. [Agent 账号与额度读取](#agent-账号与额度读取)
7. [额度在界面中的呈现](#额度在界面中的呈现)
8. [安全与隐私](#安全与隐私)
9. [排障清单](#排障清单)
10. [契约、实现与测试汇总](#契约实现与测试汇总)

## 引言

本篇聚焦“接入面”：一个模型服务商如何被配置、校验、持久化，并被某个 Agent 的会话实际使用；一个 Agent 自身的登录态与套餐额度如何被读取；套餐限流窗口如何与具体模型匹配并在界面上呈现。计费聚合、价格表与成本计算的细节不在本篇展开，请参见同系列的 usage-metering 篇与父篇《模型接入与用量计量总览》。

需要先明确一个前提：本项目的模型接入是**纯静态直连**架构。Host 不签发网关令牌、不代持网关密钥，也没有由本项目托管的远端服务来转发推理请求；服务商库保存结构化的接入信息，密钥单独进入主进程的加密存储，Agent 进程使用真实上游地址（或用户自建的本机反代）直接发起 HTTP 请求。

> 说明：本篇涉及的模型接入、额度与成本数据仅用于工程说明与工具使用，不构成投资建议。

当前保留的正式 Harness 为 Claude Code、Codex、Pi、Antigravity、Gemini、OMP 六个；`fake-agent` 只用于开发与测试。模型服务商绑定与适配由 Claude Code、Codex、Pi 承担；其余 Harness 的账号与额度读取走各自的连接或本地报告，不声明静态服务商协议。

## 概念澄清：三类互不相同的对象

在排障与阅读界面之前，必须把三件经常被混为一谈的东西拆开：

| 对象 | 归属 | 关键字段/内容 | 是否影响计费 |
| --- | --- | --- | --- |
| ① 模型服务商 `ModelProvider` | Host 服务商库（`providers.json`）+ 主进程加密密钥存储 | 协议端点、`authKind`、模型列表（含模型级 `protocols`）、价格元数据、余额查询 spec | 价格元数据会被用量模块引用，但服务商本身不产生计费 |
| ② Agent 登录态与订阅 | Agent 自身的 Harness | 本机登录文件、订阅套餐、周期用量、重置额度 | 反映厂商侧套餐，不进入本项目账本 |
| ③ Plan Limit 窗口 | 本机按模型家族与窗口作用域匹配出的限流窗口 | 家族（gemini / claude / gpt）、窗口区间、模型/模型池作用域、已用比例 | 仅用于提示与限制，不是计费口径 |

### 模型服务商

服务商数据结构的公开视图集中在共享类型 `ModelProvider` 中，包含身份信息（`id`、`name`、`icon`、`kind`、`presetId`、`followPresetUpdates`）、接入信息（`endpoints`、`authKind`、`headers`）、计费辅助（`currency`、`balanceSpec`、`budget`、模型级 `price`）、运行态（`status`、`balance`）以及模型列表。密钥在公开视图中永远只以 `key.set` 与 `key.last4` 形式出现。模型条目还可以声明 `protocols`，用于限定该模型可用的上游协议；省略时继承服务商的端点。

服务商种类 `ProviderKind` 有四种：`preset`（来自预设）、`custom`（用户自建）、`local`（端点全部为环回地址的本机反代）、`plugin`（插件声明）。协议有三种：`anthropic`、`chat`、`responses`；鉴权方式有三种：`bearer`、`x-api-key`、`none`。

### Agent 登录态与订阅

Claude Code、Codex、Antigravity 等 Harness 会把自己的登录信息与套餐用量存放在本机固定位置，或通过自身连接接口上报。项目对这些信息采取**只读**策略：读取本机已有登录态，不写入、不代持、不上传至 Kettu；需要向厂商查询用量时，凭据只在内存中用于对厂商白名单 HTTPS 端点发起请求，随后丢弃。唯一会写入厂商侧的动作是用户显式触发的 Codex 重置额度花费，它使用幂等请求号，且与登录态读取是两条独立路径。

### Plan Limit 窗口

`plan-limits.ts` 负责把“模型名”与“套餐窗口”匹配。它做的事情与计费无关，核心是识别窗口并把窗口归到对应模型或模型池：

- 对模型名做版本号归一化、小写化，并按非字母数字字符分词；
- 去掉末尾的 `effort` 标记（`low` / `medium` / `high` / `xhigh` / `minimal` / `max` / `thinking`），但仅当剩余核心仍包含非纯数字词时才剥离，避免把只有数字的模型名误删；
- 判定模型家族：`gemini`（含 `orchestrator` + `neon`/`carbon`/`argon`/`hydrogen` 代号）、`claude`（`claude`/`opus`/`sonnet`/`haiku`/`fable`）、`gpt`（`gpt`/`chatgpt`/`openai`/`codex`/`o1`/`o3`/`o4`/`gpt` 加数字等）；
- 解析窗口作用域：例如 `seven_day_fable`、`five_hour_gemini_models`、Codex 专属池窗口，以及 `windowParts()` 解析出的窗口长度、计数与作用域；
- 匹配策略：优先精确匹配具体模型或模型池；有模型作用域的窗口不会跨不相交家族兜底；无作用域的全局窗口（如 `five_hour`、`seven_day`）对所有模型生效；当前模型为空时只保留全局窗口。

匹配结果是一个 `PlanLimit` 窗口：该窗口有额度、有已用比例，用于界面提示“是否接近上限”以及在必要时限制请求，而**不是**成本计算依据。成本由用量模块按服务商模型上的 `price` 元数据独立计算。

`limitsForModel()` 的优先级可以概括为：

1. 有模型列表且名称精确命中的窗口；
2. 有模型列表且作用域分支精确命中的窗口；
3. 有模型列表且家族/模型池重叠的窗口；
4. 明确属于不相交家族的窗口被排除；
5. 无模型作用域的全局窗口始终保留；
6. 当前模型为空时，只保留未声明具体模型或模型池的全局窗口。

`holdingLimit()` 在此之上选出真正会阻止会话继续的窗口：已耗尽且最晚重置的窗口优先；否则取使用率不低于 90% 的窗口，平局时取更晚重置者。`isNonLimitTurnError()` 则把断网、代理、证书、模型参数缺失、鉴权失败与上下文超长排除在“限额耗尽”之外，避免错误地把普通故障标记成额度问题。

```mermaid
flowchart TD
    A["模型 ID 字符串"] --> B["版本号归一化、小写化并按分隔符分词"]
    B --> C["剥离末尾 effort 标记"]
    C --> D{"命中家族关键词?"}
    D -->|gemini / orchestrator| E["gemini 家族窗口"]
    D -->|claude / opus / sonnet / haiku| F["claude 家族窗口"]
    D -->|gpt / o 系列 / codex| G["gpt 家族窗口"]
    D -->|无法判定| H{"窗口是否为全局窗口?"}
    E --> I["按模型/模型池作用域与家族重叠匹配"]
    F --> I
    G --> I
    H -->|是| J["对当前模型生效"]
    H -->|否| K["不匹配或仅保留全局窗口"]
    I --> L["计算已用比例并提示"]
    J --> L
```

**图表来源**
- [plan-limits.ts](file://src/shared/plan-limits.ts)

**章节来源**
- [providers.ts](file://src/shared/providers.ts)
- [plan-limits.ts](file://src/shared/plan-limits.ts)
- [agents.ts（共享 Harness 清单）](file://src/shared/agents.ts)

## 服务商配置全流程

### 职责划分

服务商相关代码分布在四个层次，理解分工可以避免在排障时找错文件：

| 层次 | 文件 | 职责 |
| --- | --- | --- |
| 对外契约 | [providers/index.ts](file://src/agent-host/providers/index.ts) | 定义 `ProviderLibraryService` 接口，并导出库、清单、探测、余额能力 |
| 服务商库 | [providers/library.ts](file://src/agent-host/providers/library.ts) | 增删改查、状态文件读写、清单刷新、余额与模型同步、变更事件 |
| 智能体绑定 | [providers/manager.ts](file://src/agent-host/providers/manager.ts) | 按智能体维护绑定、配置文件直写、只读发现、会话直连装配 |
| 内部端口 | [providers/port.ts](file://src/agent-host/providers/port.ts) | 把服务商库暴露给智能体侧的窄接口，含“永不下发前端”的密钥读取 |

需要特别区分：**服务商的增删改查与状态变更事件由 `library.ts` 中的 `ProviderLibrary` 实现**；`manager.ts` 中的 `AgentProviderManager` 负责“某个智能体绑定了哪个服务商”、是否把配置直写进 Agent 配置文件，以及会话启动时如何装配直连参数。

当前 `AgentProviderManager` 不再维护进程级服务商注入镜像。服务商变更后，渲染层重新拉取脱敏列表；绑定信息在读取时按需取得，会话在启动或切换时通过 `prepareSessionLaunch()` 装配。启动环境中的 `launchEnv` 也只合并 Kettu 为每个 Agent 保存的环境密钥，不叠加技能目录或服务商环境注入：

```ts
launchEnv: (agentId, env) => ({ ...env, ...(this.agentEnvKeys[agentId] ?? {}) })
```

见 [host.ts:2012](file://src/agent-host/host.ts#L2012)。

### 新增服务商的操作路径

1. 在“设置 → Providers”中打开新增弹窗（`add-provider-dialog`），选择预设或自定义；
2. 填写名称、协议端点（`endpoints.chat` / `endpoints.responses` / `endpoints.anthropic` 至少一个）、鉴权方式与密钥、模型条目；
3. 可先执行“测试连接”，`test()` 会把结果写入服务商 `status`，测试结果同时携带逐协议探针 `protocols`；
4. 保存时经 Host RPC 严格校验（`validate.ts`），再由 `ProviderLibrary.create()` 落盘。

新增自定义服务商时，如果只填了一个端点且测试返回 403、404 或 405，弹窗会把同一地址按其它协议再试一次（从 `anthropic` 切换时还会在缺少 `/v1` 的情况下补上 `/v1`）；若回退测试成功且返回 `detectedProtocols`，弹窗会回填对应协议与端点。

```mermaid
flowchart TD
    A["渲染层 add-provider-dialog 提交表单"] --> B["Host RPC 入参校验 validate.ts"]
    B --> C{"选择预设?"}
    C -->|是| D["按 presetId 在生效清单中查找预设"]
    C -->|否| E["按自定义字段构造"]
    D --> F["分配唯一 providerId 并检查数量上限"]
    E --> F
    F --> G["密钥写入主进程加密存储 saveSecretKey"]
    G --> H["结构写入 state/providers.json 原子替换 0600"]
    H --> I["ProviderLibrary 广播变更"]
    I --> J["渲染层重新拉取脱敏列表"]
    I --> K["后续会话按需装配绑定"]
```

**图表来源**
- [validate.ts](file://src/agent-host/providers/validate.ts)
- [library.ts](file://src/agent-host/providers/library.ts)
- [add-provider-dialog.tsx](file://src/renderer/src/features/settings/providers/add-provider-dialog.tsx)

### 状态文件 `providers.json`

服务商结构持久化在用户数据目录下的 `state/providers.json`，文件带 `version: 1` 与 `providers` 数组。写入采用“临时文件 + 重命名”的原子替换，权限为 `0o600`，并通过写队列串行化，避免并发写坏文件。

关键点：

- 文件中**不含任何 API Key**，`StoredProvider` 的注释即声明这一点；
- 读取时会逐条 `sanitizeStored()`：ID 必须匹配 `PROVIDER_ID_RE`，名称非空，端点仅保留三种协议的字符串，非法项丢弃；
- 若端点全部是环回地址，会自动归为 `local`，并默认 `authKind = 'none'`（但用户后续补密钥时会自动切到 `bearer`）；
- 同一 ID 重复出现时只保留第一条。

同名清单缓存文件 `state/providers-manifest.json` 保存 `payload`、`signature` 与 `readAt`，加载时会重新验签，验签失败则忽略缓存、回落到内置预设。

### 增删改查与状态事件

| 操作 | 行为要点 |
| --- | --- |
| `create` | 数量上限检查；预设模式下继承图标、鉴权方式、请求头、币种、余额 spec、预设模型（仅 `recommended` 的模型默认启用）；失败会回滚内存项与密钥 |
| `update` | 端点变化时在 `local` 与 `custom` 之间自动切换；本机服务商清空余额相关字段；支持改名、图标、请求头、币种、预算、模型列表 |
| `setKey` | 密钥写入加密存储并登记日志脱敏；原先 `none` 的本机反代会自动升级为 `bearer` |
| `clearKey` | 清除内存与存储中的密钥、清空余额、更新时间戳 |
| `remove` | 删除结构并**总是**清理对应密钥，即使结构已不存在 |
| `test` | 结果映射为 `connected` / `auth_error` / `unreachable` / `error`，记录 `checkedAt`、`latencyMs`、`error`；返回体还包含协议级探针 `protocols` |
| `syncModels` | 拉取上游模型列表，标记 `missingUpstream`，返回 `added` / `missing` / `unchanged` |
| `applyModelSync` | 按用户选择真正增删模型 |
| `onChange` | 返回取消订阅函数，任何落盘变更都会广播 |

`no_models_endpoint` 在单个测试结果的状态映射中被视为“端点可连通但未暴露模型列表”，因此状态记为 `connected`，而不是错误。需要注意的是，走多协议测试时若所有协议都失败，最终结果会把 `no_models_endpoint` 降级为 `error`，状态也会相应记为 `error`；此时应查看 `protocols` 中每个协议的具体状态。

### `port.ts` 的对外能力

端口只暴露智能体侧真正需要的六类能力：

1. 列出脱敏服务商；
2. 按 ID 获取服务商；
3. 列出预设（用于按端点自动识别）；
4. 读取解密后的真实密钥（**仅 Host 内部进程与配置文件直写使用，永不经 IPC 下发前端**）；
5. 导入发现到的服务商；
6. 订阅变更。

导入路径会做一层语义收敛：发现的密钥存在时保留密钥；`authKind` 缺省时不强行把带密钥的本机反代设为 `none`。

### `adapters.ts`：按协议组装请求

适配器把“服务商 + 绑定 + 协议”翻译成各 Harness 能用的启动配置与配置文件内容：

- **Claude Code**：输出 `ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY`、`ANTHROPIC_MODEL`、小型快速模型、子代理模型、上下文上限等环境变量；需要覆盖用户 `settings.json` 时走 `claudeFlagEnv`（`--settings` 标志级覆盖）。鉴权变量会互相清空，避免 shell 或用户配置中的旧令牌串入本次选择。
- **Codex**：输出 `codexThreadConfig`，包含 `modelProvider`、`model` 与配置对象；按 `authKind` 写入 bearer 或 `x-api-key` 请求头，并强制 `service_tier: 'default'`，避免用户配置里的 `fast` 泄漏到第三方服务商会话。
- **Pi**：输出 `piProvider` 负载（`api` 取 `anthropic-messages` / `openai-completions` / `openai-responses`），经 `KETTU_MODEL_PROVIDERS` 环境变量传入并在扩展加载后删除。Pi 的模型成本在这里固定为 0，实际成本仍由用量模块另行计算。
- **Agent 配置文件直写**：支持 Claude Code `settings.json`、Codex `config.toml`、Pi `models.json`；写入前必须经过 `SealedConfigBackups` 加密备份，清理同样先备份；也支持只读扫描这些配置文件中的第三方服务商与本机反代。
- **上下文窗口**：绑定显式覆盖优先，其次取模型元数据。

适配器解析协议时调用 `requireCompatibleProtocol()`，其内部经过共享函数 `checkHarnessProviderCompatibility()` 判断 `harnessId` 与 `provider.endpoints` 是否兼容；无兼容端点时抛错。

```mermaid
sequenceDiagram
    participant UI as "渲染层表单"
    participant RPC as "Host RPC 校验"
    participant Lib as "ProviderLibrary"
    participant Store as "providers.json / 密钥库"
    participant Mgr as "AgentProviderManager"
    participant Ad as "adapters.ts"
    participant Agent as "Agent 进程"
    participant Up as "上游端点"

    UI->>RPC: 提交服务商字段
    RPC->>Lib: create(校验后的输入)
    Lib->>Store: 写密钥 + 原子写结构
    Lib-->>UI: 返回脱敏视图
    UI->>Mgr: 绑定到智能体并选择模型
    Mgr->>Ad: 组装 SessionProviderLaunchSpec
    Ad-->>Mgr: env / claudeFlagEnv / codexThreadConfig / piProvider
    Mgr-->>Agent: 启动参数与环境
    Agent->>Up: POST /v1/messages、/chat/completions 或 /responses
    Up-->>Agent: 流式响应
```

**图表来源**
- [manager.ts](file://src/agent-host/providers/manager.ts)
- [adapters.ts:233-398](file://src/agent-host/providers/adapters.ts#L233-L398)

#### 自定义 Claude Code Provider 的判定

当会话记录带有 `provider` 且 Harness 是 `claude-code` 时，Host 在组装 MCP 工具列表与 guide 时会将工具列表切换为 `core`，而不是使用该智能体默认的 `toolListing()`。原因是第三方自定义 Claude Code Provider 常不支持 Anthropic Tool Search 的 `defer_loading` beta，容易退化成每轮急切声明全部 MCP 工具 schema；使用 Kettu 的紧凑 `core` 网关列表可以让核心工具预先声明，而其余已启用的 Kettu 工具仍通过 `call_kettu_tool` 可达。`record.provider` 即表示该会话选择了已配置的静态服务商，而非官方登录态。

```mermaid
flowchart TD
    A["会话记录 record"] --> B{"record.provider 存在?"}
    B -->|否| C["使用 agents.toolListing(agentId)"]
    B -->|是| D{"harnessOf(agentId) == claude-code?"}
    D -->|否| C
    D -->|是| E["使用紧凑 core 工具列表"]
    E --> F["MCP servers 与 guide 仅预声明核心工具"]
```

**图表来源**
- [host.ts](file://src/agent-host/host.ts)

#### 协议路由：可用协议与转换上游

共享契约 `shared/agent-providers.ts` 提供按 Harness、模型协议与探针结果选择协议的能力：

- **Harness 原生协议**：`HARNESS_SUPPORTED_PROTOCOLS` 为保留并启用的静态服务商路由声明 `claude-code` → `anthropic`，`codex` → `responses`，`pi` → `anthropic` / `chat` / `responses`；`supportsModelProviders()` 判断 Harness 是否支持模型服务商。Antigravity、Gemini、OMP 不在静态协议表中。
- **探针快照 `ProviderProtocolProbes`**：按协议记录 `ProviderProtocolProbe`，包含 `status: 'ok' | 'unsupported' | 'error'`、`latencyMs`、`httpStatus`、`message`，以及可选的 `errorKind: 'insufficient_balance'`。
- **`usableProviderProtocols()`**：从已配置端点的协议出发，先按模型的 `protocols` 过滤；然后结合探针快照：若任一已配置协议探测为 `ok`，则剔除已知为 `error` 或 `unsupported` 的协议，保留 `ok` 或尚无探针结果的协议；若没有任何协议探测为 `ok`，则保留所有已配置且符合模型协议的协议，避免在还没有成功样本时误删配置。
- **`resolveProviderRoute()`**：先取 Harness 原生支持的协议列表，调用 `usableProviderProtocols()` 得到可用协议；按原生支持顺序找到第一个可用协议即返回 `{ compatible: true, protocol }`。若原生协议都不可用且 `bridgeAvailable` 为真，则尝试通过协议转换桥接：按 Harness 支持顺序调用 `resolveConvertedProtocolProbe()`，命中后返回 `{ compatible: true, protocol, upstream }`。
- **`resolveConvertedProtocolProbe()`**：没有探针快照，或目标协议自身探针已经是 `ok` 时返回 `null`；否则按转换偏好表寻找上游：`anthropic` 偏好 `chat` 再 `responses`，`responses` 偏好 `chat` 再 `anthropic`，`chat` 偏好 `anthropic` 再 `responses`。只有上游在可用协议列表中且探针为 `ok` 时才命中，并带出上游延迟。
- **兼容性判断**：`checkHarnessProviderCompatibility()` 委托 `resolveProviderRoute(harnessId, { endpoints })`；适配器当前通过它只传端点，因此没有探针数据时按配置协议兼容判断。需要探针筛选或桥接时，调用方可传入 `status.protocols`、模型 `protocols` 与 `bridgeAvailable`。

```mermaid
flowchart TD
    A["Harness 原生支持协议"] --> C["resolveProviderRoute"]
    B["provider.endpoints"] --> D["usableProviderProtocols"]
    M["model.protocols"] --> D
    P["status.protocols 探针快照"] --> D
    D --> C
    C --> E{"原生支持协议中有可用项?"}
    E -->|有| F["compatible: protocol"]
    E -->|无| G{"bridgeAvailable?"}
    G -->|否| H["incompatible: availableProtocols + supportedProtocols"]
    G -->|是| I["resolveConvertedProtocolProbe"]
    I -->|命中上游 ok| J["compatible: protocol + upstream"]
    I -->|未命中| H
```

**图表来源**
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-providers.test.ts](file://src/shared/agent-providers.test.ts)
- [adapters.ts](file://src/agent-host/providers/adapters.ts)

### 字段与安全校验

`validate.ts` 对 Host RPC 入参做白名单式校验，`agent-validate.ts` 对“智能体绑定/会话切换”类入参做校验。

| 校验项 | 实现事实 |
| --- | --- |
| 服务商 ID | 必须匹配 `PROVIDER_ID_RE` |
| 端点 URL | 只能是 `http` 或 `https`，长度受限，且**不允许携带用户名/密码** |
| 请求头 | 名称必须符合 HTTP token 字符集，条数、名称长度、值长度均受限，禁止 `CR`/`LF`/`NUL` |
| 币种 | 3–8 位大写字母 |
| 模型 | ID 不得含空白字符；`contextWindow` 必须是正整数或 `null`；`maxOutputTokens` 同理；价格各分量必须为非负数；`protocols` 若提供必须是非空、去重后的合法协议列表且不超过协议数量 |
| 模型清单 | 条数上限来自共享常量 |
| 密钥 | 字节上限 `PROVIDER_MAX_KEY_BYTES` |
| 智能体 ID | 必须是合法的 `AgentId` |
| 绑定模型 | 模型 ID 非空、不含空白；会话上下文上限 `100_000_000` |
| 选择列表 | 最多 `PROVIDER_MAX_COUNT` 项，`providerId` 不得重复 |
| 默认选择 | 只能是 `official` 或 `provider` 两种 `kind` |
| 发现导入 | `discoveredId` 长度上限 256 |

这里需要澄清一个与直觉冲突的点：**服务商端点并不强制 HTTPS**。端点校验允许 `http`（本机反代通常就是 `http://127.0.0.1:PORT`），只有“远程签名清单里的 URL”才强制 HTTPS 且拒绝内嵌凭据；厂商用量查询同样要求 HTTPS。因此界面文案与排障结论不应声称“服务商端点必须 HTTPS”。

`backup.ts` 承担与配置文件直写相关的辅助：BaseURL/模型 ID/令牌校验、请求头清洗、Anthropic 自定义请求头 `ANTHROPIC_CUSTOM_HEADERS` 的序列化/反序列化、密钥末四位脱敏、按端点匹配预设、以及 managed provider 键的推导。`migration.ts` 负责状态文件与历史配置的版本迁移，迁移前后的结构由 `migration.test.ts` 覆盖。

**章节来源**
- [validate.ts](file://src/agent-host/providers/validate.ts)
- [agent-validate.ts](file://src/agent-host/providers/agent-validate.ts)
- [backup.ts](file://src/agent-host/providers/backup.ts)
- [migration.ts](file://src/agent-host/providers/migration.ts)

### 示例一：OpenAI 兼容服务商

假设用户接入一个自建的 OpenAI 兼容网关：

| 字段 | 取值示例 | 说明 |
| --- | --- | --- |
| `id` | `team-gateway` | 不填则由名称/预设 ID 生成 slug 并保证唯一 |
| `name` | `Team Gateway` | 显示名 |
| `kind` | `custom` | 端点非环回地址时为 `custom` |
| `endpoints.chat` | `https://gw.example.com/v1` | 已含版本前缀，探测时会拼成 `/v1/models` |
| `authKind` | `bearer` | 请求头为 `Authorization: Bearer <key>` |
| `models` | `gpt-4o-mini`、`gpt-4.1` | 可在保存时手工填写，或保存后用模型同步导入；也可声明模型级 `protocols` |
| `currency` / `price` | `USD`，输入 0.15 / 输出 0.60（每百万 token） | 仅供用量模块估算 |
| `balanceSpec` | 无（该网关不提供余额接口） | 无 spec 时余额区域显示为空 |

请求链路：渲染层表单 → 校验 → `ProviderLibrary.create()` → 密钥入加密存储、结构入 `providers.json` → 绑定给某智能体 → `AgentProviderManager.prepareSessionLaunch()` → `adapters.ts` 组装启动配置 → Agent 进程直连 `https://gw.example.com/v1/chat/completions`。该协议可由 Pi 使用；若网关同时提供 `responses` 端点，则可由 Codex 使用。Kettu 不签发任何中间令牌。

连通性测试顺序：测试会遍历已配置协议（本例仅 `chat`），先 `GET https://gw.example.com/v1/models`（15 秒超时、响应上限 2 MB）。若返回 404/405/501 或非 JSON/HTML，则记为 `no_models_endpoint`，在该协议探针中映射为 `unsupported`；随后对每个协议发送最小请求 `POST /v1/chat/completions`，请求体只带 `model`（若没有可用模型则可能是空对象 `{}`）。服务端通常返回“缺少 messages”之类的 400/422，这一响应若包含必填字段缺失等校验语义且不像鉴权失败，会被判定为**路由存在**，从而标记该协议 `ok`。若返回 402，或 400/403/422 且正文匹配余额/额度不足语义，则记为 `errorKind: 'insufficient_balance'`，不会被误判成普通鉴权失败。

### 示例二：Anthropic 兼容服务商

| 字段 | 取值示例 | 说明 |
| --- | --- | --- |
| `id` | `claude-proxy` | 可以是本机反代，例如 `http://127.0.0.1:8080` |
| `kind` | `local`（环回地址）或 `custom` | 环回地址自动归为 `local`，默认免鉴权 |
| `endpoints.anthropic` | `http://127.0.0.1:8080` | 不带 `/v1` 时探测会拼成 `/v1/models`、推理为 `/v1/messages` |
| `authKind` | `x-api-key` 或 `bearer` | 本机反代若需令牌，可显式指定；补填密钥会自动从 `none` 切到 `bearer` |
| `headers` | `anthropic-version` 可省略 | 探测与请求会自动补 `anthropic-version: 2023-06-01`（若用户未自定义） |
| `models` | `claude-sonnet-4-5`、`claude-haiku-4-5` | 供选择与上下文窗口使用 |
| 绑定给 Claude Code | 环境变量族 | `ANTHROPIC_BASE_URL`、`ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY`、`ANTHROPIC_MODEL` 等 |

如果选择“同时写入 Agent 配置文件”，Claude Code 的目标是 `settings.json`，Codex 是 `config.toml`，Pi 是 `models.json`；写入前都会生成加密备份，断开绑定时只清理 Kettu 管理的键，不删除用户的其它配置。

## 签名预设清单与合并规则

预设清单是“开箱即用”的服务商模板来源，它的可信度由签名保证，而不是由 HTTPS 单独保证。

### 信封与密钥轮换

- 清单下载地址固定为 `https://download.kettu.sh/providers.json`；
- 信封结构为 `{ payload, signature }`，两者都是 base64url：`payload` 是文档 JSON 的字节，`signature` 是对该字节的 Ed25519 签名；
- 验签公钥来自 `update-keys.json` 中的 `providers` 条目，缺失时回落到 `harnesses`；每套密钥有 `current` 与 `next` 两把，**任一验证通过即接受**，从而支持无感轮换；
- 验签实现由 `release-signature.ts` 提供。

### 校验、上限与回滚保护

| 检查 | 规则 |
| --- | --- |
| 信封类型 | 必须是对象，`payload`/`signature` 为非空 base64url 字符串 |
| 载荷体积 | `payload` ≤ 512 KB |
| 响应体积 | 响应体 ≤ 1 MB（下载时用限长读取） |
| 文档根字段 | `sequence` 必须为正安全整数；`updatedAt`、`pricesAsOf` 必须是非空字符串 |
| 条目上限 | 预设 ≤ 200 条，每个预设模型 ≤ 200 条 |
| URL | 必须是 `https:`，长度 ≤ 2048，且不得含用户名/密码 |
| 币种 | 3–8 位大写字母 |
| 价格 | 输入/输出必填且为非负有限数，缓存读写可选但同样受限 |
| 模型 ID | 非空、≤ 256、不含空白与 `NUL` |
| 请求头 | 名称与值都不得含 `CR`/`LF`/`NUL` |
| 去重 | 预设 ID 重复时后续丢弃；预设内模型 ID 重复则该预设判为非法 |
| 回滚保护 | `manifest.sequence < minSequence` 直接拒绝 |

刷新时的 `minSequence` 取当前生效清单的 `sequence`；加载本地缓存时的 `minSequence` 取内置清单的 `sequence`。这保证“旧的合法签名”不能把已经升级过的清单降级。

```mermaid
flowchart TD
    A["下载 providers.json"] --> B{"HTTP 2xx 且体积合规?"}
    B -->|否| X["刷新失败: 记录 warn 并保留当前清单"]
    B -->|是| C{"信封结构合法?"}
    C -->|否| X
    C -->|是| D{"Ed25519 验签通过 current 或 next?"}
    D -->|否| X
    D -->|是| E{"文档字段与上限校验通过?"}
    E -->|否| X
    E -->|是| F{"sequence >= 当前生效 sequence?"}
    F -->|否| X
    F -->|是| G["写入清单缓存并 applyPresetUpdates"]
    G --> H["对 followPresetUpdates 的服务商合并端点与模型"]
    H --> I["广播并持久化"]
```

**图表来源**
- [manifest.ts](file://src/agent-host/providers/manifest.ts)
- [library.ts](file://src/agent-host/providers/library.ts)

### 离线与签名失败时的可用性

- 下载失败、超时（15 秒）、非 2xx、跳转（`redirect: 'error'`）都只记录一条 `warn` 并返回 `false`，**不阻塞任何配置操作**；
- 生效清单的选择规则是：本地缓存的 `sequence` 大于等于内置清单时用缓存，否则用内置；
- 内置兜底来自随包分发的 `presets.json`；若该文件本身无法解析，则退化为 `sequence: 1` 且预设为空；
- 因此“签名失败/离线”的后果只是拿不到最新预设与最新价格参考，用户已保存的服务商完全不受影响。

### 合并优先级

`mergePresetIntoProvider()` 的合并顺序体现了“用户意志优先”：

1. 端点：预设提供基底，服务商已填写的端点覆盖预设；
2. 模型：以预设模型为骨架遍历；
   - 若用户没有该模型，则新增但**默认停用**（`enabled: false`），避免悄悄扩大可选范围；
   - 若用户标记过 `userModified`，整条保留；
   - 否则用预设元数据刷新，但保留用户原有的启用状态、来源标记与 `missingUpstream` 标记；
3. 预设里已不存在的用户自定义模型：原样保留在末尾；
4. 只有端点或模型序列化结果真的变化，才算“变更”并触发落盘与广播。

**章节来源**
- [manifest.ts](file://src/agent-host/providers/manifest.ts)
- [presets.json](file://src/agent-host/providers/presets.json)
- [update-keys.json](file://src/main/update-keys.json)
- [release-signature.ts](file://src/main/release-signature.ts)

## 连通性与余额

### 探测端点与超时

| 项 | 规则 |
| --- | --- |
| 模型列表 URL | `anthropic`：基址以 `/v1` 结尾则 `+ /models`，否则 `+ /v1/models`；`chat`/`responses`：基址以 `/vN` 结尾则 `+ /models`，否则 `+ /v1/models` |
| 推理 URL | `anthropic` → `/v1/messages`；`chat` → `/chat/completions`；`responses` → `/responses` |
| 默认超时 | 15 秒（`AbortSignal.timeout`） |
| 模型响应上限 | 2 MB；错误体上限 4 KB |
| 鉴权头 | `x-api-key` 或 `Authorization: Bearer`；`anthropic` 协议自动补 `anthropic-version: 2023-06-01`（除非用户自定义） |
| 列表探测目标协议 | `listProviderModels()` 依次取 `chat`、`responses`、`anthropic` 中第一个有地址的协议 |
| 完整测试目标协议 | `testProviderConnection()` 遍历所有已配置端点协议（按 `PROVIDER_PROTOCOLS` 顺序 `anthropic`、`chat`、`responses`） |

### 结果分类

探测只输出有限的几种结果，并尽量把“能连上但没模型列表”与“鉴权失败”“余额不足”区分开：

| 结果 | 触发条件 | 语义 |
| --- | --- | --- |
| `ok` | 列表请求 2xx 且为合法 JSON；或最小推理请求 2xx 非 HTML，或 400/422 校验错误命中“缺少必填字段”且不像鉴权失败 | 连通 |
| `no_models_endpoint` | 列表请求 404 / 405 / 501，或非 JSON（含 HTML）；或推理请求 404 / 405 / 501，或 2xx 且 `content-type` 为 `text/html` | 端点可达，但不提供该协议的 API/模型列表 |
| `auth_error` | 401 / 403 且错误文本不像“余额不足” | 密钥无效、权限不足或登录过期 |
| `error` | 其它非 2xx；或余额错误（402，或 400/403/422 且正文命中余额/额度不足模式） | 服务端拒绝；余额类错误附带 `errorKind: 'insufficient_balance'` |
| `unreachable` | 请求抛出异常（DNS 解析失败、TLS 证书失败、代理连接失败、超时等） | 网络不可达 |

余额类错误有专门识别：`isBalanceError()` 在状态码为 402，或状态码为 400/403/422 且正文匹配 `insufficient balance`、`quota exceeded`、`out of credits`、`余额不足`、`额度不足`、`预扣费额度失败` 等模式时返回真。`listProviderModels()` 与 `probeRoute()` 都会对这类结果显示 `errorKind: 'insufficient_balance'`；`testProviderConnection()` 还会把它带到总结果的 `errorKind` 与对应协议的 `protocols[protocol].errorKind`。

```mermaid
flowchart TD
    S["发起请求"] --> E{"抛异常?"}
    E -->|是| U["unreachable: DNS / 证书 / 代理 / 超时"]
    E -->|否| C{"HTTP 状态"}
    C -->|"401 / 403"| B{"文本像余额不足?"}
    B -->|是| BAL["error + insufficient_balance"]
    B -->|否| AUTH["auth_error"]
    C -->|"402"| BAL
    C -->|"400 / 403 / 422 且含余额语义"| BAL
    C -->|"404 / 405 / 501"| NM["no_models_endpoint"]
    C -->|"2xx 且 HTML"| NM
    C -->|"其它非 2xx"| ERR["error"]
    C -->|"2xx 非 HTML 或校验语义"| OK["ok"]
```

**图表来源**
- [probe.ts](file://src/agent-host/providers/probe.ts)

### 多协议探测与探针结果

当配置了多个协议时，`testProviderConnection()` 会逐个协议执行并收集协议级结果：

1. 按协议取模型列表；若 `probeMode === 'minimal_request'` 则跳过列表请求，直接使用 `modelId` 或已有的 `knownModels`；
2. 对每个协议选择待探测模型：优先使用调用方指定的 `modelId`；否则从该协议发现到的模型或 `knownModels` 中挑选。候选模型会过滤掉嵌入、重排、语音、图像、审核、视频等非聊天模型；显式声明了 `protocols` 的优先；其余候选按协议偏好挑选（`anthropic` 偏好 `claude`，`responses` 偏好 `gpt-` / `o` 系列 / `codex`，`chat` 反之）；
3. 若列表请求已经返回 `insufficient_balance` 或 `unreachable`，直接采用该结果作为此协议结果，不再发最小推理请求；否则向该协议的推理端点发送最小请求；
4. 最小请求故意不带 `messages` 或 `input`，请求体为 `JSON.stringify({ model })`（没有模型时可能是 `{}`）。服务端返回“缺少必填字段”属于**预期结果**，只要错误文本同时不像鉴权失败，就判为路由存在；若响应是 `text/html`，则判定为打到了网页而非 API，归为 `no_models_endpoint`。

每个已配置协议都会在结果的 `protocols` 中留下一条记录：

| 字段 | 说明 |
| --- | --- |
| `status` | 结果 `ok` → `ok`；`no_models_endpoint` → `unsupported`；其余失败 → `error` |
| `latencyMs` | 该协议探测耗时 |
| `httpStatus` | 该协议最后一次 HTTP 状态码，网络异常时为 `null` |
| `message` | 脱敏后的错误或说明文本 |
| `errorKind` | 余额不足时为 `insufficient_balance` |

最终聚合规则：

- 任意一个协议探测成功 → 整体 `outcome = 'ok'`，返回去重后的模型列表、`detectedProtocols` 以及完整的 `protocols`；
- 全部失败 → 整体失败原因按“余额不足 → 鉴权失败 → 其它失败”的优先级取第一个，并继续附带 `protocols`；
- 被选中的失败结果为 `no_models_endpoint` 时，整体降级为 `error`（测试语义上不能把“没有模型列表”当成可用）。

这意味着即使整体测试失败，界面仍可逐个协议展示 `ok` / `unsupported` / `error` 及延迟、HTTP 状态或余额不足提示。探针结果也可以作为 `ProviderProtocolProbes` 交给 `usableProviderProtocols()` 与 `resolveProviderRoute()`，用于过滤已知不可用的协议、保留尚无探针结果的已配置协议，或在存在协议转换桥接时选择上游协议。

### 余额查询

余额由服务商的 `balanceSpec` 描述，通常包含 `reader`（读取器 ID）与可选的 `url`。规则如下：

- 本机服务商（端点全为环回地址）不参与余额查询；
- 无 `balanceSpec` 的服务商不显示余额；
- `refreshBalance()` 是**显式动作**：读取 → 写回 `balance` → 持久化 → 广播；它不会在后台定时轮询；
- `clearKey()` 会同时清空余额，因为余额与凭据强相关；
- 查询失败时不会把失败当作“余额为 0”，`ProviderBalance.error` 记录错误，界面展示错误或“无余额”，并由用户重试。

余额展示按服务商原币种格式化，不做汇率换算。余额、Plan Limit 与成本是三个独立口径：余额反映服务商账户资金，Plan Limit 反映套餐窗口，成本反映本地价格表估算。

**章节来源**
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [balance.ts](file://src/agent-host/providers/balance.ts)
- [library.ts](file://src/agent-host/providers/library.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)

## Agent 账号与额度读取

### 当前读取范围

账号与额度读取只面向保留的 Harness。`HARNESS_IDS` 当前列出 Claude Code、Codex、Pi、Antigravity、Gemini、OMP，以及仅开发用途的 `fake-agent`。不再维护统一的 `harness → reader` 映射表：额度从哪里读，由该 Harness 的连接能力、专用读取器或本地报告决定。

| Harness | 额度/账号来源 | 说明 |
| --- | --- | --- |
| Claude Code | `connection.readLimits()` 与登录态探测 | 官方订阅才读套餐；自定义服务商、API Key 或第三方云厂商无 Anthropic 套餐配额，直接清空限额 |
| Codex | `connection.readLimits()`；另读 ChatGPT 重置额度 | API Key 登录没有 ChatGPT 套餐配额；ChatGPT 登录态从本机 `auth.json` 读取，用于查询重置额度 |
| Antigravity | 本地 `agy usage --json` 或打印模式 `/usage` | 受版本门槛与登录方式约束；独立账号使用独立 HOME 与 token 文件 |
| Gemini | 若连接声明 `readLimits` 则由连接读取 | 没有连接读取能力时不显示额度，不使用静态服务商或 vendor-usage 兜底 |
| OMP | 若连接声明 `readLimits` 则由连接读取 | 同上；未提供读取接口就不展示 |
| Pi | 若连接声明 `readLimits` 则由连接读取 | Pi 的静态服务商只影响请求，不改变套餐额度的来源 |

`vendor-usage` 目录仅保留 Codex 重置额度、Antigravity 用量与共用解析工具；目录中可能还留有已退役 Harness 的报告解析代码，但它不再出现在 Harness 列表，不能作为可用读取入口。`fixtures` 只服务回归测试，不代表当前支持范围。

```mermaid
flowchart TD
    A["刷新额度 refreshLimits"] --> B{"Harness"}
    B -->|Claude Code| C["connection.readLimits / 登录态探测"]
    B -->|Codex| D["app-server 限额 + 本机 ChatGPT 登录读取重置额度"]
    B -->|Antigravity| E["agy usage --json 或打印模式 /usage"]
    B -->|Gemini / OMP / Pi| F{"连接声明 readLimits?"}
    F -->|是| G["由连接读取"]
    F -->|否| H["不显示额度"]
    C --> I["applyVendorUsage：写入账号、限额与余额"]
    D --> I
    E --> I
    G --> I
    I --> J["广播状态到界面"]
```

**图表来源**
- [agents.ts（Agent 监督与账号读取）](file://src/agent-host/agents.ts)
- [vendor-usage/codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [vendor-usage/antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)
- [antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts)

### Claude Code：订阅与自定义服务商

Claude Code 的额度读取首先检查是否配置了自定义账号或自定义入口。配置了自定义服务商、API Key 或第三方云厂商时，不存在 Anthropic 订阅套餐配额，Kettu 直接完成读取并清空限额，不拉起子进程。官方登录态则通过 `connection.readLimits()` 读取窗口；在后台刷新到从未登录的闲置实例时，会先做无副作用的 CLI 探测：已登录订阅或配了自定义入口就自动补齐，未登录则静默跳过，避免误弹“需要登录”。

额度读取成功后会统一交给 `applyVendorUsage()`：写入账号展示信息、更新 `signIn` 为已登录、清除读取错误，并把窗口合并进当前槽位。成功读到厂商配额本身也被视为凭据有效的证据。

### Codex：套餐窗口与重置额度

Codex 的套餐窗口由 app-server 的 `readLimits()` 读取。若已明确未登录，额度会直接收敛为空；若使用 API Key 而没有 ChatGPT 登录，则标记为不支持套餐配额，不显示限额。

Codex 的“重置额度”并不在 app-server 的限额响应里，而是从 Codex CLI 自己使用的 ChatGPT 后端读取：

- 登录态来自 Codex 配置目录中的 `auth.json`，读取其中的 `access_token` 与 `chatgpt_account_id`，不刷新、不落盘；
- 请求发往 `https://chatgpt.com/backend-api/wham` 的 `/usage` 与 `/rate-limit-reset-credits`，并带 `originator: codex_cli_rs` 与 CLI 版本；
- 只有 Harness 版本不低于 `0.170.0` 才会尝试读取重置额度；
- 先读数量，再按需读每个额度的到期时间；数量与列表条目数不一致时，宁可不显示到期时间，也不把错误到期时间配给额度；
- 详情读取超时较短，失败只影响到期时间，不影响已经读到的数量；
- 用户显式花费重置额度时调用 `/rate-limit-reset-credits/consume`，使用 `redeem_request_id` 作为幂等键，避免重复扣减。

这部分实现位于 [vendor-usage/codex.ts](file://src/agent-host/vendor-usage/codex.ts)，由 Agent 监督层在窗口读取后异步补充，重置额度不阻塞窗口展示。

### Antigravity：本机 CLI 用量与套餐

Antigravity 的额度通过本机 `agy` 读取：

- `agy 1.5.22+` 使用独立的 `agy usage --json`；
- 更早但达到 `1.5.9` 的版本回退到 `agy -p "/usage" --output-format json`；
- 版本低于 `1.5.9` 时不读取用量；
- 独立文件 Token 账号在独立 HOME 与独立 token 文件中运行，不与活跃会话共享；默认账号继续使用系统钥匙串；
- 非强制读取在同账号会话忙碌时会延迟，避免 `agy usage` 启动语言服务器并触发会话恢复；
- 登录方式优先取 ACP 应答 `_meta` 中的套餐标识，其次取 Kettu 为 Antigravity 保存的 API Key，最后读取 `~/.gemini/antigravity-cli/cache/acp-auth-state.json` 的 `methodId`；
- 未登录或 API Key 登录时，`/usage` 可能打开浏览器，因此在未知登录方式时先用隐藏 ACP 会话探测，避免误触登录窗口；
- 套餐名称与 Ultra 倍数（`5x` / `20x`）来自 ACP 应答的 `_meta.antigravity.tier`，用于账号卡片的套餐标签。

Antigravity 的配额分池会以 `five_hour_<group>` / `seven_day_<group>` 形式进入 Plan Limit，模型分组由 `agy` 返回的 `groups[].description` 或 `models` 解析。

### 只读定位本机登录与厂商请求

`stored-sign-in.ts` 只做“定位 + 读取 + 发起厂商查询”，不写入、不刷新、不代持。它根据平台与用户目录推导各 Harness 的存储路径，找到登录态后交给对应读取器。`common.ts` 提供共用解析工具：对象/数字/时间归一化、按总额或百分比生成 `PlanLimit`、生成 `ProviderBalance`、以及带字节上限的响应体读取。

`askVendor()` 的安全约束：

- URL 必须为 `https:`，且 origin 必须在调用方声明的白名单内，否则在发送前就拒绝；
- 设置 `redirect: 'error'`，凭据不会跟随跳转去往其它地址；
- 默认超时 10 秒，可按读取场景缩短；
- 401/403 报“未被接受”，其它非 2xx 报状态码，但错误消息不会包含凭据或响应正文；
- 响应体默认上限 64 KB，超过即拒绝读取；
- 仅对成功响应解析 JSON；失败响应不继续读取，避免回显敏感内容。

`readerOpen()` 仍提供通用版本门槛：达到读取器检查过的版本或更高版本才开放；版本为空或过低时不读取。Codex 与 Antigravity 各自还带有专用版本常量。

### 未登录、版本不匹配与接口变更

| 情形 | 展示行为 |
| --- | --- |
| 未登录 | 不显示额度区块，而不是显示 0；需要登录时由 Agent 状态提示登录 |
| 版本低于读取门槛 | 不开放对应读取，界面隐藏该来源的额度；升级 Harness 后重新读取 |
| 接口或字段变更导致解析失败 | 保留上次成功读数并标记失败/陈旧，不把失败当成 0% |
| 读取成功但返回空限额 | 保留之前有效的余额；限额按合并逻辑处理，不凭空清空有效窗口 |
| 自定义服务商/API Key 登录 | 清空套餐限额，因为厂商侧没有对应订阅套餐 |

### 请求记录与实际模型核对

`model-requests` 负责解析各 Agent 自己的会话记录，提取每次请求实际使用的模型，用于核对“以为在用 A 模型，实际请求的是 B”，以及与服务商模型列表交叉验证配置漂移。

- [reader.ts](file://src/agent-host/model-requests/reader.ts) 的 `byHarness()` 按 Harness 分配读取器；当前实现包含 Claude Code、Codex、Pi、Antigravity 以及 ACP 消息读取器。没有记录读取器的 Agent 返回 `null`，表示不保存 Kettu 可读的请求记录。
- [pages.ts](file://src/agent-host/model-requests/pages.ts) 的 `readPageFrom()` 从会话文件末尾向前按块读取，使用各 Agent 自己的 `PageRules` 判断请求边界与回合起点；`parseLines()` 解析完整的 JSON 行，写到一半的行留到下一页。
- 原始请求可通过字节区间重新读取（`readRanges()`），单个请求的原始记录总量上限为 64 MB，并在文件变化或解析失败时给出明确错误。

请求记录只用于展示与核对，不参与额度或成本计算。

**章节来源**
- [agents.ts（Agent 监督与账号读取）](file://src/agent-host/agents.ts)
- [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [common.ts](file://src/agent-host/vendor-usage/common.ts)
- [codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)
- [antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [model-requests/reader.ts](file://src/agent-host/model-requests/reader.ts)
- [model-requests/pages.ts](file://src/agent-host/model-requests/pages.ts)

## 额度在界面中的呈现

界面侧的职责是把三类数据拼到同一张卡片上，但**不混用口径**：

1. **服务商卡片**：`status` 徽标（`unknown` / `connected` / `unreachable` / `auth_error` / `error`）、密钥末四位、模型启用开关、余额与最近一次 `checkedAt`；
2. **协议级探针标签**：服务商详情页会按 `anthropic` / `chat` / `responses` 展示每个已配置端点的探测结果；
3. **模型同步结果**：展示 `added` / `missing` / `unchanged` 三个列表，允许用户逐项应用；`missingUpstream` 标记会立即让界面显示“上游已无此模型”，即使尚未删除；
4. **套餐卡片**：把 `PlanLimit` 窗口映射到具体模型，进度条宽度等于已用比例；`plan-limits.tsx` 与 `plan-cards.ts` 负责卡片分组、窗口排序、重置时间与进度渲染，`subscription-label` 负责订阅名称展示；
5. **账号聚合**：`provider-accounts` 把同一服务商下的账号、套餐、余额聚合成一条摘要，避免在列表里出现重复条目。

### 协议级探针标签

服务商详情页在最近一次连接测试完成后，把测试结果保存在页面状态 `lastProbe`（包含测试时的端点与结果），并在三个协议行上显示逐协议标签：

- 只有端点已配置时才显示端点及探测标签；未配置端点显示 `notOffered`；
- 仅在 `provider.status.state !== 'unknown'` 且 `lastProbe.endpoints[protocol]` 与当前端点一致时展示该协议的探针，避免端点已修改却显示旧结果；
- 测试进行中显示“测试中”；
- 标签由 `protocolProbeLabel()` 映射：

| 探针状态/字段 | 显示 |
| --- | --- |
| `status === 'ok'` 且有 `latencyMs` | 延迟数值 |
| `status === 'ok'` 且无延迟 | 简短“正常” |
| `status === 'unsupported'` | 不支持/未提供 |
| `status === 'error'` 且 `errorKind === 'insufficient_balance'` | 余额不足提示 |
| 其它 `error` | `HTTP <httpStatus>`；无状态码时显示简短失败文案 |

`probe.message` 会作为标签的 `title` 提示。连接测试成功返回 `detectedProtocols` 时，页面还会弹出协议列表提示；失败且带有 `message` 时显示错误信息。注意探针标签来自最近一次测试结果，而不是长期写入 `providers.json` 的字段；刷新页面后不会凭空恢复上一次的逐协议标签。

### 套餐卡片与订阅文案

`plan-limits.tsx` 负责读取各账号的套餐限额并渲染卡片：首次打开时读取当前可见账号的限额；当窗口的重置时间到期时会触发一次补刷并去重；读取失败时保留上次读数并标记为失败态。

`plan-cards.ts` 把 `PlanLimit` 转成卡片与环：

- `usageCards()` 按账号归并卡片，将只上报用量但不提供限额的 Agent 与主动关闭限额读取的 Agent 分别归入 `unreported` 与 `limitsOff`；
- `cardRings()` 过滤掉 `usedPercent === null` 的窗口，按窗口长度与作用域排序；重置时间已过的窗口显示为 0%，并用 `limitLevel()` 决定等级（`reached` 或已用 ≥90% 为 `bad`，≥70% 为 `warn`，其余为 `ok`）；
- `windowParts()` 与 `limitsForModel()` 共同决定窗口属于哪个模型家族、模型或模型池，以及是否对当前模型生效；
- 卡片状态区分 `ready`、`reading`、`notYet`、`failed`，读取失败时不会把失败当作“0%”。

`subscription-label.ts` 负责把套餐层级与产品名拼成可读的订阅文案；`provider-accounts.ts` 负责把服务商账号、套餐与余额聚合成摘要。服务商侧的数据由用量模块汇总后送入渲染层；套餐侧的数据由 `plan-limits.ts` 的匹配结果与 `plan-cards.ts` 的卡片模型提供。两者在界面上并列展示，但一个回答“花了多少”，另一个回答“还剩多少套餐窗口”。

**章节来源**
- [provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx)
- [providers/helpers.ts](file://src/renderer/src/features/settings/providers/helpers.ts)
- [plan-limits.tsx](file://src/renderer/src/features/usage/plan-limits.tsx)
- [plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts)
- [provider-accounts.ts](file://src/renderer/src/features/settings/provider-accounts.ts)
- [subscription-label.ts](file://src/renderer/src/features/settings/subscription-label.ts)
- [plan-limits.ts](file://src/shared/plan-limits.ts)
- [library.ts](file://src/agent-host/providers/library.ts)

## 安全与隐私

| 关注点 | 实现 |
| --- | --- |
| 密钥存放位置 | 主进程加密存储（`saveSecretKey`），**不在** `providers.json` 中 |
| 是否回显 | 公开视图只给 `key.set` 与 `key.last4`；若确以未加密的仅属主文件保存，会带 `plainText` 标记供界面提示风险 |
| 日志脱敏 | 新增/替换密钥时 `addLogSecret`，移除时 `removeLogSecret`；探测错误文本经 `createRedactor` 清洗并截断；错误体解析只取 `error.message` 或顶层 `message` |
| 清单可信度 | Ed25519 双密钥验签、回滚保护、HTTPS 强制、禁止跳转、体积上限 |
| 本机登录态 | 只读定位与解析；凭据仅在内存中用于向厂商列出的 HTTPS 端点查询，随后丢弃；不写入、不记录、不代持、不刷新；重定向被拒绝；唯一写操作是用户显式花费 Codex 重置额度，并使用幂等请求号 |
| URL 安全 | 用户端点拒绝内嵌凭据；清单 URL 额外强制 HTTPS；厂商查询要求 HTTPS + origin 白名单 |
| 请求头安全 | 名称 token 白名单、禁 CR/LF/NUL、条数与长度上限 |
| Agent 配置文件直写 | 写入前必须 `SealedConfigBackups` 加密备份；清理同样先备份；只清理 Kettu 管理的键 |
| 启动环境 | `launchEnv` 只合并 Kettu 为每个 Agent 保存的环境密钥，不叠加技能目录或服务商环境注入 |
| 服务商动作入口 | `agents.providerAction` 直接返回 `noProviders`，不再存在通过该入口隐式注入服务商配置的路径 |
| 代理与证书 | 出站请求通过调用方注入的 `fetch` / `proxyFetch`；代理解析在 `proxy-resolve`；自签证书或代理失败表现为 `unreachable`，错误文本会脱敏后展示；设置中的代理行会直接影响探测与清单刷新 |

需要强调：服务商库没有任何“上传服务商配置”或“云端同步”的能力，所有结构都落在本机用户数据目录。Agent 登录态与额度也只在本机读取和展示。`host.ts` 对自定义 Claude Code Provider 的 `core` 工具列表判定属于本地会话装配逻辑，不涉及把服务商配置发送到外部。

`agents.providerAction` 的当前实现是：

```ts
'agents.providerAction': () => {
  throw invalidParams(t('agent.noProviders'))
},
```

见 [host.ts:6407-6409](file://src/agent-host/host.ts#L6407-L6409)。

**章节来源**
- [library.ts](file://src/agent-host/providers/library.ts)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)
- [log/redact.ts](file://src/shared/log/redact.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)
- [proxy-resolve.ts](file://src/agent-host/proxy-resolve.ts)
- [config-backup.ts](file://src/agent-host/config-backup.ts)
- [host.ts:2012](file://src/agent-host/host.ts#L2012)
- [host.ts:6407-6409](file://src/agent-host/host.ts#L6407-L6409)

## 排障清单

| 现象 | 最可能原因 | 定位文件 | 验证方式 |
| --- | --- | --- | --- |
| 401 / 403 | 密钥错误、协议与鉴权方式不匹配、Agent 登录过期；若 403 正文命中余额语义则可能是余额不足而非密钥错误 | [validate.ts](file://src/agent-host/providers/validate.ts)、[probe.ts](file://src/agent-host/providers/probe.ts)、[provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx)、[stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts) | 执行“测试连接”，查看逐协议标签：`auth_error` 检查 `authKind`、端点与登录态；`error` 且 `insufficient_balance` 按余额问题排查 |
| 429 | 套餐/限流，而非本地成本；探测不会把 429 识别为余额不足 | [plan-limits.ts](file://src/shared/plan-limits.ts)、[probe.ts](file://src/agent-host/providers/probe.ts) | 先看 Plan Limit 窗口是否接近上限；不要用成本面板判断；429 在探测中归为 `error` 并保留服务端原文 |
| 余额不足（402 或 400/403/422 含余额语义） | 服务商账户余额/额度不足，或预扣费失败 | [probe.ts](file://src/agent-host/providers/probe.ts)、[provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx)、[providers/helpers.ts](file://src/renderer/src/features/settings/providers/helpers.ts) | 逐协议结果中应看到 `status: 'error'` 且 `errorKind: 'insufficient_balance'`，界面标签显示余额不足；不要只凭 HTTP 403 判定密钥无效 |
| 代理或自签证书失败 | 代理未启动、代理配置错误、TLS 不被信任 | [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)、[proxy-resolve.ts](file://src/agent-host/proxy-resolve.ts)、[stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts) | 探测结果为 `unreachable`，错误文本含连接类信息；厂商查询失败时检查代理与 HTTPS 要求；临时直连对比 |
| 模型列表为空 | 端点不支持 `/v1/models`；或返回 404/405/501/非 JSON；或 JSON 可解析但没有 `data`/`models` 数组或条目均不合法 | [probe.ts](file://src/agent-host/providers/probe.ts)、[provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx) | 404/405/501 或 HTML/非 JSON 会得到 `no_models_endpoint`，协议标签显示 `unsupported`；合法 JSON 但无模型时列表可能为空而 `outcome` 仍为 `ok`，此时可手工放置一个模型条目继续做最小推理探测 |
| 预设清单签名失败 | 公钥不匹配、载荷被改动、`sequence` 回滚 | [manifest.ts](file://src/agent-host/providers/manifest.ts)、[update-keys.json](file://src/main/update-keys.json) | 日志出现 `Rejected fetched provider manifest` 或 `Ignored cached provider manifest`；检查缓存文件与清单 `sequence` |
| 预设版本回滚被拒 | 缓存或内置清单的 `sequence` 更高 | [manifest.ts](file://src/agent-host/providers/manifest.ts) | 对比 `sequence`，确认不是旧包覆盖新缓存 |
| 额度显示滞后/为上次缓存 | 余额只在显式刷新时更新；套餐读取失败时界面保留上次读数并置灰；未登录时沿用旧值 | [library.ts](file://src/agent-host/providers/library.ts)、[balance.ts](file://src/agent-host/providers/balance.ts)、[plan-cards.ts](file://src/renderer/src/features/usage/plan-cards.ts) | 查看 `checkedAt` / `observedAt`；手动刷新余额；确认登录态仍有效；读取失败时卡片应显示失败态而不是 0% |
| Codex 没有重置额度 | Harness 低于 `0.170.0`，或本机没有 ChatGPT 登录（如 API Key 登录），或版本不匹配 | [vendor-usage/codex.ts](file://src/agent-host/vendor-usage/codex.ts)、[agents.ts](file://src/agent-host/agents.ts) | 检查 Codex 版本与 `auth.json`；升级到受支持版本；确认不是 API Key 登录 |
| Antigravity 额度为空或提示需要登录 | 版本低于 `1.5.9`、登录方式为 API Key/云项目、未登录，或独立账号缺少 token 文件 | [vendor-usage/antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)、[antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts) | 查看 `agy` 版本；确认是 Google 个人/企业套餐登录；独立账号检查 token 文件与 HOME；未知登录方式时先做隐藏会话探测 |
| Gemini / OMP / Pi 没有套餐卡片 | 该 Harness 的连接未提供 `readLimits`，或厂商不提供套餐窗口 | [agents.ts](file://src/agent-host/agents.ts)、[connection.ts](file://src/agent-host/connection.ts) | 这通常不是故障；检查该 Harness 的能力声明与登录态，不要用服务商余额替代套餐额度 |
| 调用 `agents.providerAction` 返回 `noProviders` | 该 RPC 已被收敛为固定报错，不再承载服务商动作 | [host.ts:6407-6409](file://src/agent-host/host.ts#L6407-L6409) | 这是预期行为；服务商操作应走服务商库与按智能体绑定接口，不是该入口 |
| 服务商在 `test()` 后长期 `unknown` | 测试从未成功执行过，而不是“测试通过但没保存” | [library.ts](file://src/agent-host/providers/library.ts) | `test()` 成功后一定会写入 `checkedAt` 与 `latencyMs`；检查测试调用是否真正到达 Host |

补充：当服务商状态长期停留在 `unknown`，说明测试从未成功执行过，而不是“测试通过但没保存”；`test()` 在成功后一定会写入 `checkedAt` 与 `latencyMs`。

**章节来源**
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [manifest.ts](file://src/agent-host/providers/manifest.ts)
- [library.ts](file://src/agent-host/providers/library.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [codex.ts](file://src/agent-host/vendor-usage/codex.ts)
- [antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)
- [provider-detail-page.tsx](file://src/renderer/src/features/settings/providers/provider-detail-page.tsx)
- [providers/helpers.ts](file://src/renderer/src/features/settings/providers/helpers.ts)

## 契约、实现与测试汇总

| 契约 | 实现 | 测试 |
| --- | --- | --- |
| `ModelProvider` 脱敏视图：密钥只暴露 `set`/`last4`，模型可声明 `protocols` | [providers.ts](file://src/shared/providers.ts)、[library.ts](file://src/agent-host/providers/library.ts) | [shared/providers.test.ts](file://src/shared/providers.test.ts)、[providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| 服务商 CRUD 与 `providers.json` 版本 1、原子写、0600 | [library.ts](file://src/agent-host/providers/library.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| 入参白名单校验（URL、请求头、模型、模型协议、币种、上限） | [validate.ts](file://src/agent-host/providers/validate.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| 智能体绑定与会话切换校验 | [agent-validate.ts](file://src/agent-host/providers/agent-validate.ts)、[agent-providers.ts](file://src/shared/agent-providers.ts) | [agent-validate.test.ts](file://src/agent-host/providers/agent-validate.test.ts)、[agent-providers.test.ts](file://src/shared/agent-providers.test.ts) |
| 协议适配：Claude Code / Codex / Pi 的启动配置与兼容协议判断 | [adapters.ts](file://src/agent-host/providers/adapters.ts)、[agent-providers.ts](file://src/shared/agent-providers.ts) | [adapters.test.ts](file://src/agent-host/providers/adapters.test.ts) |
| 探针驱动的可用协议筛选与转换上游 | [agent-providers.ts](file://src/shared/agent-providers.ts) | [agent-providers.test.ts](file://src/shared/agent-providers.test.ts) |
| 按智能体绑定、配置文件直写、只读发现与导入 | [manager.ts](file://src/agent-host/providers/manager.ts)、[port.ts](file://src/agent-host/providers/port.ts) | [manager.test.ts](file://src/agent-host/providers/manager.test.ts) |
| 会话隔离：静态直连不干扰同会话其它进程 | [manager.ts](file://src/agent-host/providers/manager.ts) | [session-isolation.test.ts](file://src/agent-host/providers/session-isolation.test.ts) |
| 状态文件与历史配置迁移 | [migration.ts](file://src/agent-host/providers/migration.ts) | [migration.test.ts](file://src/agent-host/providers/migration.test.ts) |
| 签名清单：Ed25519、双密钥、回滚、体积上限 | [manifest.ts](file://src/agent-host/providers/manifest.ts)、[presets.json](file://src/agent-host/providers/presets.json) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| 预设合并：保留用户修改与启用状态 | [manifest.ts](file://src/agent-host/providers/manifest.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| 连通性探测、逐协议探针与结果分类 | [probe.ts](file://src/agent-host/providers/probe.ts)、[agent-providers.ts](file://src/shared/agent-providers.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts)、[agent-providers.test.ts](file://src/shared/agent-providers.test.ts) |
| 余额查询与显式刷新 | [balance.ts](file://src/agent-host/providers/balance.ts)、[library.ts](file://src/agent-host/providers/library.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| Codex 重置额度与 Antigravity 用量读取 | [vendor-usage/codex.ts](file://src/agent-host/vendor-usage/codex.ts)、[vendor-usage/antigravity.ts](file://src/agent-host/vendor-usage/antigravity.ts)、[antigravity-usage.ts](file://src/agent-host/antigravity-usage.ts) | 由 Agent 监督层与 [stored-sign-in.test.ts](file://src/agent-host/vendor-usage/stored-sign-in.test.ts) 覆盖安全边界 |
| Agent 登录态只读定位与厂商请求白名单 | [stored-sign-in.ts](file://src/agent-host/vendor-usage/stored-sign-in.ts)、[common.ts](file://src/agent-host/vendor-usage/common.ts) | [stored-sign-in.test.ts](file://src/agent-host/vendor-usage/stored-sign-in.test.ts) |
| 请求记录模型解析 | [model-requests/reader.ts](file://src/agent-host/model-requests/reader.ts)、[model-requests/pages.ts](file://src/agent-host/model-requests/pages.ts)、各 Harness 读取器 | 由各读取器与共享契约覆盖 |
| Plan Limit 家族/作用域匹配与提示 | [plan-limits.ts](file://src/shared/plan-limits.ts) | 由共享契约与界面卡片逻辑覆盖 |
| 启动环境只合并 Agent 环境密钥；`providerAction` 固定报 `noProviders` | [host.ts:2012](file://src/agent-host/host.ts#L2012)、[host.ts:6407-6409](file://src/agent-host/host.ts#L6407-L6409) | 由 Host 集成路径覆盖 |

### 测试覆盖点说明

- [shared/providers.test.ts](file://src/shared/providers.test.ts)：共享层的协议、鉴权方式、ID 与字段约束、模型协议合法性等纯函数契约；
- [shared/agent-providers.test.ts](file://src/shared/agent-providers.test.ts)：路由断言——有成功探针时保留已确认协议并排除不可用路由（例如 `codex` 不使用失败的 `responses`）；没有任何成功探针时保留已配置路由；存在转换桥接时 `resolveConvertedProtocolProbe('responses', protocols)` 返回 `{ upstream: 'chat', latencyMs }`，`resolveProviderRoute(..., true)` 返回 `{ compatible: true, protocol: 'responses', upstream: 'chat' }`；
- [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts)：逐协议探针在列表被拒或推理不可用时分别报告 `ok` / `error` / `unsupported`；403 且正文为余额不足时归为 `error` + `insufficient_balance` 而非 `auth_error`；密钥不写入 `providers.json` 且不出现在客户端或错误文本；环回地址服务商不查余额；列表被禁仍继续测试已配置路由且最小请求不带文本；模型同步不覆盖探测结果；
- [adapters.test.ts](file://src/agent-host/providers/adapters.test.ts)：Claude Code / Codex / Pi 的启动配置组装、Agent 配置文件写入/清理、配置发现与导入路径；
- [manager.test.ts](file://src/agent-host/providers/manager.test.ts)：绑定增删改、按智能体保存、配置文件直写、只读发现、导入与 `prepareSessionLaunch` 连续调用；
- [migration.test.ts](file://src/agent-host/providers/migration.test.ts)：旧版本状态文件迁移后的字段与默认值；
- [agent-validate.test.ts](file://src/agent-host/providers/agent-validate.test.ts)：智能体 ID、模型 ID、上下文窗口、重复 `providerId`、默认选择等拒绝路径；
- [stored-sign-in.test.ts](file://src/agent-host/vendor-usage/stored-sign-in.test.ts)：厂商请求的 origin 白名单、HTTPS 强制、拒绝跳转、错误与响应不含凭据、响应体上限，以及 `readerOpen()` 的版本门槛。

以上覆盖点以测试文件的实际断言为准；若实现调整了字段或上限，应同步更新这里列出的对应测试。

### 回链

- 父篇：《模型接入与用量计量总览》——从整体架构看 Renderer、Host、Agent Host 与工具链的分工；
- 姊妹篇：usage-metering（用量计量与成本聚合）——价格表、成本计算、Token 统计与用量数据库的细节。

**章节来源**
- [shared/providers.test.ts](file://src/shared/providers.test.ts)
- [agent-providers.test.ts](file://src/shared/agent-providers.test.ts)
- [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts)
- [adapters.test.ts](file://src/agent-host/providers/adapters.test.ts)
- [manager.test.ts](file://src/agent-host/providers/manager.test.ts)
- [migration.test.ts](file://src/agent-host/providers/migration.test.ts)
- [agent-validate.test.ts](file://src/agent-host/providers/agent-validate.test.ts)
- [stored-sign-in.test.ts](file://src/agent-host/vendor-usage/stored-sign-in.test.ts)