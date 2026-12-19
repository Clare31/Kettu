# Agent、设置、服务商与外观配置模型

<cite>
**本文档引用的文件**
- [agents.ts](file://src/shared/agents.ts)
- [harness-capabilities.ts](file://src/shared/harness-capabilities.ts)
- [permission-modes.ts](file://src/shared/permission-modes.ts)
- [workflow.ts](file://src/shared/workflow.ts)
- [providers.ts](file://src/shared/providers.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-providers.test.ts](file://src/shared/agent-providers.test.ts)
- [probe.ts](file://src/agent-host/providers/probe.ts)
- [settings.ts](file://src/shared/settings.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [settings.ts（主进程）](file://src/main/settings.ts)
- [themes.ts](file://src/shared/themes.ts)
- [toolbar.ts](file://src/shared/toolbar.ts)
- [tray.ts](file://src/shared/tray.ts)
- [tray-icon.ts](file://src/shared/tray-icon.ts)
- [tray-widgets.ts](file://src/shared/tray-widgets.ts)
- [notification-sounds.ts](file://src/shared/notification-sounds.ts)
- [user-fonts.ts](file://src/shared/user-fonts.ts)
- [locale.ts](file://src/shared/locale.ts)
- [shortcuts.ts](file://src/shared/shortcuts.ts)
- [started-sessions.ts](file://src/shared/started-sessions.ts)
- [external-mcp.ts](file://src/shared/external-mcp.ts)
- [bots.ts](file://src/shared/bots.ts)
- [idle-release.ts](file://src/shared/idle-release.ts)
- [marketplace.ts](file://src/shared/marketplace.ts)
- [redact.ts](file://src/shared/log/redact.ts)
</cite>

## 目录

1. [概述](#概述)
2. [配置分层与存储边界](#配置分层与存储边界)
3. [Agent 身份模型](#agent-身份模型)
4. [模型服务商模型](#模型服务商模型)
5. [设置模型](#设置模型)
6. [设置目录与深链](#设置目录与深链)
7. [外观与系统配置](#外观与系统配置)
8. [完整示例](#完整示例)
9. [常见问题](#常见问题)
10. [结论](#结论)

## 概述

Kettu 的配置体系由四条相互独立、又通过共享契约连接的主线组成：

- **Agent 身份**：`HarnessId` 表示 Kettu 曾经认识的运行器标识；`HARNESS_IDS` 只列出当前启用的 Harness，`RETIRED_HARNESS_IDS` 保存已停用标识。`AgentId` 表示用户实际选择或历史记录中的 Agent。一个 Agent 等于“一个 Harness + 一份独立配置目录”，默认 Agent 的 id 就是 HarnessId，额外添加的 Agent 是 `<harness>~<slug>`。
- **模型服务商**：`providers.ts` 定义跨进程共享的服务商视图（`ModelProvider`、`ProviderPreset`、同步与探测结果），`agent-providers.ts` 定义“某个 Agent 绑定哪个服务商、主模型/快速模型/子代理模型如何映射、新建会话默认走官方账号还是某个服务商”，并负责按 Harness 原生协议、探测结果与桥接能力解析路由。
- **设置**：`settings.ts` 是设置文件的单一事实来源，包含落盘的 `SettingsFile`、主机侧视图 `HostSettings` 与客户端提交的 `SettingsPatch`，以及一整套默认值、规范化函数和向后兼容规则。主进程的 `settings-schema.ts` 负责读取、校验、合并与迁移。
- **外观与系统**：主题、工具栏布局、托盘图标、托盘面板小组件、通知声音、用户字体等外观契约分布在独立模块中，由 `settings.ts` 汇总为 `appearance` 与 `notifications` 两个区块。

所有这些配置都保存在本地：设置文件是工作区根目录或用户数据目录下的 JSON 文档；Agent 的研究摘要、交易预案与研究论点同样只是本地 JSON/Markdown 文件，不存在远端配置服务。涉及研究输出的内容不构成投资建议。

本页说明这些契约的字段语义、校验与迁移原则，并给出“新增一个设置项”和“新增一个服务商预设”的完整落地路径。

## 配置分层与存储边界

配置在代码中分为三层，任何一层都不应越界持有另一层的数据：

| 层次 | 位置 | 职责 | 是否可出现明文密钥 |
| --- | --- | --- | --- |
| 共享契约层 | `src/shared/`（`settings.ts`、`providers.ts`、`agent-providers.ts`、`agents.ts` 等） | 类型、默认值、规范化函数、跨进程 API 接口 | 否 |
| 主进程存储层 | `src/main/`（`settings-schema.ts`、`settings.ts`） | 读写设置文件、加密保存服务商密钥、执行迁移、广播变更 | 是（仅主机侧密钥库） |
| 渲染层 | `src/renderer/` | 展示设置页、提交补丁、渲染主题与工具栏 | 否（只见 `ProviderKeySummary`） |

Agent 宿主进程通过 IPC 获得它需要的配置片段与已解密密钥；共享层只传递“密钥是否已设置、末四位是多少”这样的摘要。服务商变更通过 `ProvidersApi.onChanged` 广播，设置变更通过 `SettingsStore` 的监听器通知主进程与渲染层。

```mermaid
graph TB
    subgraph Shared["src/shared 共享契约层"]
        S["settings.ts<br/>SettingsFile / HostSettings / SettingsPatch"]
        A["agents.ts<br/>HarnessId / AgentId / 守卫"]
        P["providers.ts<br/>ModelProvider / ProviderPreset"]
        AP["agent-providers.ts<br/>绑定与协议路由"]
        CAP["harness-capabilities.ts<br/>能力矩阵"]
        CAT["settings-catalog.ts<br/>设置目录"]
        LOOK["themes / toolbar / tray-icon / tray-widgets /<br/>notification-sounds / user-fonts"]
    end
    subgraph Main["src/main 主进程"]
        SCHEMA["settings-schema.ts<br/>解析、校验、合并、迁移"]
        STORE["settings.ts<br/>设置与服务商持久化"]
        KEYS["主机侧密钥存储"]
        IPC["IPC 通道<br/>settings / providers / host:market-keys"]
    end
    subgraph AgentHost["src/agent-host"]
        HOST["按 Agent 启动的宿主进程"]
    end
    subgraph Renderer["src/renderer"]
        PAGE["设置页"]
        STATE["渲染层状态与选择器"]
    end
    S --> SCHEMA
    A --> SCHEMA
    P --> STORE
    AP --> STORE
    CAP --> PAGE
    CAT --> PAGE
    LOOK --> PAGE
    SCHEMA --> STORE
    STORE --> IPC
    KEYS --> IPC
    IPC --> PAGE
    IPC --> HOST
    PAGE --> STATE
```

**图表来源**
- [settings.ts:1-40](file://src/shared/settings.ts#L1-L40)
- [agents.ts:1-64](file://src/shared/agents.ts#L1-L64)
- [settings-schema.ts:1-145](file://src/main/settings-schema.ts#L1-L145)
- [settings.ts（主进程）:118-190](file://src/main/settings.ts#L118-L190)

**章节来源**
- [settings.ts:1-40](file://src/shared/settings.ts#L1-L40)
- [providers.ts:1-10](file://src/shared/providers.ts#L1-L10)

## Agent 身份模型

### HarnessId、当前 Harness 与已停用 Harness

`HarnessId` 是一个保留历史字面量的联合类型，共 50 个取值。它不再等同于“当前可用的 Harness 列表”：

- `HARNESS_IDS` 是**当前启用**的 Harness，按目录顺序排列，共 7 项：`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`、`fake-agent`。
- `RETIRED_HARNESS_IDS` 是模块内的已停用标识列表，共 43 项，包括 `opencode`、`auggie`、`codebuddy`、`deepagents`、`dimcode`、`dirac`、`glm`、`nova`、`qoder`、`qoder-cn`、`sigit`、`agoragentic`、`autohand`、`copilot`、`qwen`、`grok`、`cline`、`droid`、`bob`、`minimax`、`cursor`、`kimi`、`amp`、`goose`、`kilo`、`hermes`、`muse`、`codewhale`、`deepseek`、`harn`、`kimchi`、`devin`、`cortex-code`、`corust-agent`、`crow-cli`、`junie`、`mistral-vibe`、`poolside`、`stakpak`、`vtcode`、`fast-agent`、`minion`、`zcode`。
- 类型联合保留这些字面量，是为了让旧设置、旧会话、旧研究摘要和旧服务商发现记录仍能通过 TypeScript 编译与解析；**当前 UI 与新建 Agent 流程只使用 `HARNESS_IDS`**。

[agents.ts:4-110](file://src/shared/agents.ts#L4-L110)

围绕 Harness 的分组常量也体现“当前/历史”的区别：

| 常量 | 含义 | 说明 |
| --- | --- | --- |
| `SINGLE_VENDOR_HARNESSES` | 只服务单一模型厂商，或自带内置模型 | 当前包括 `claude-code`、`codex`、`antigravity`、`gemini`、`fake-agent`；也保留已停用的 `deepseek`、`kimi` 等 |
| `MULTI_AGENT_HARNESSES` | 除默认 Agent 外还能再添加 Agent | 当前为 `claude-code`、`codex`、`antigravity` |
| `KEY_ONLY_ADDED_HARNESSES` | 新增 Agent 只能用 API Key 登录 | 目前为已停用的 `codebuddy`，其历史 Agent 仍按此规则识别 |
| `AUTO_AGENT_HARNESSES` | 无需添加即注册默认 Agent | 仅开发用的 `fake-agent` |
| `START_MODE_HARNESSES` | 新会话可选择“起始权限模式” | 当前包括 `claude-code`、`codex`、`antigravity`、`pi`、`omp`；也保留已停用的 `deepseek`、`grok` |

`isMultiVendorAgent(id)` 通过 `harnessOf(id)` 判断，因此对“额外添加的 Agent”与历史 Agent 同样成立。[agents.ts:115-155](file://src/shared/agents.ts#L115-L155)

### AgentId：默认 Agent、额外添加的 Agent 与 stored 身份

`AgentId` 的语法是 `HarnessId` 或 `<harness>~<slug>`：

- **默认 Agent** 直接使用 HarnessId 本身（例如 `claude-code`）。这样，历史会话和设置里记录的 id 无需迁移即可继续命中。
- **额外添加的 Agent** 使用 `~` 分隔，例如 `claude-code~reviewer`。`addedAgentId` 把名称做 NFKD 规范化、转小写、非字母数字替换为 `-`、去掉首尾连字符、截断到 32 个字符，空结果回退为 `agent`；若重复则依次追加 `-2`、`-3`。
- 校验正则要求 Harness 段以小写字母开头、只含小写字母数字和连字符；slug 段以字母数字开头、长度 1–40、只含小写字母数字和连字符。

[agents.ts:159-216](file://src/shared/agents.ts#L159-L216)

关键在于存在两套守卫，它们服务于不同场景：

| 守卫 | 接受范围 | 典型用途 |
| --- | --- | --- |
| `isHarnessId(value)` | 仅 `HARNESS_IDS` 中的当前 Harness | 新建设置、新建 Agent、Agent 注册迁移 |
| `isAgentId(value)` | 当前 HarnessId，或 `<harness>~<slug>` 且 Harness 属于 `MULTI_AGENT_HARNESSES` | 补丁校验、界面可选项、新写入的配置 |
| `isStoredHarnessId(value)` | 当前 Harness 或 `RETIRED_HARNESS_IDS` 中的已停用 Harness | 读取既有设置文件的 `agents` 键、移除历史默认 Agent |
| `isStoredAgentId(value)` | 已存储 HarnessId，或额外添加 Agent；额外添加允许 `MULTI_AGENT_HARNESSES` 以及历史上的 `deepseek`、`codebuddy`、`zcode` | 读取旧设置、旧会话、旧研究摘要、旧 MCP 记录、任务权限策略 |

`isAgentId` 只接受当前 `HARNESS_IDS`，因此 `opencode~reviewer`、`cline` 等历史标识不能用于新写入。`isStoredAgentId` 则允许这些标识继续从磁盘载入，避免旧用户升级后记录被整体丢弃。[agents.ts:163-195](file://src/shared/agents.ts#L163-L195)

```mermaid
flowchart TD
    V["输入 value"] --> H{"isHarnessId 成立?<br/>仅当前 HARNESS_IDS"}
    H -->|是| OK["合法新 AgentId"]
    H -->|否| S{"是字符串?"}
    S -->|否| NO["非法"]
    S -->|是| M{"匹配 harness~slug 正则?"}
    M -->|否| NO
    M -->|是| MULTI{"harness 属于<br/>MULTI_AGENT_HARNESSES?<br/>claude-code / codex / antigravity"}
    MULTI -->|否| NO
    MULTI -->|是| OK
    V2["既有持久化 value"] --> SH{"isStoredHarnessId<br/>或 isStoredAgentId?"}
    SH -->|是| STORED["允许载入"]
    SH -->|否| DROP["丢弃或报告问题"]
```

**图表来源**
- [agents.ts:163-195](file://src/shared/agents.ts#L163-L195)

### Agent 是“Harness + 独立配置目录”

这个产品概念由三部分落地：

1. **配置目录变量**：`CONFIG_VARIABLES` 为支持多 Agent 的 Harness 指定移动配置目录的环境变量——`claude-code` 对应 `CLAUDE_CONFIG_DIR`，`codex` 对应 `CODEX_HOME`；历史标识 `deepseek`、`codebuddy`、`zcode` 仍保留 `DSH_HOME`、`CODEBUDDY_CONFIG_DIR`、`ZCODE_DATA_BASE_DIR`，用于读取旧 Agent 的目录。Google Antigravity 不使用目录变量，而用启动标志与 `sharedConfig` 控制配置共享。
2. **`AddedAgent` 记录**：包含 `id`、`name`、`configDir`（Kettu 新建的目录，或用户通过原生对话框选择的目录）、`created`（Kettu 是否创建了该目录，删除时据此决定是否提供移入回收站）、可选的 `color`，以及 Google Antigravity 专属的 `sharedConfig`（把 `<configDir>/.gemini/config` 链接到 `~/.gemini/config`，让全局规则、技能与 MCP 配置共享，同时保持登录与会话隔离）。
3. **按 Harness 的默认 Agent 设置**：`SettingsFile.agents` 以 HarnessId 为键，记录 `name`（自定义展示名，缺省回退 Harness 原名）、`binaryPath`、`configDir`（历史遗留的默认 Agent 自定义目录）、`hidden`、`enabled`、`uninstalled` 等。

[settings.ts:482-530](file://src/shared/settings.ts#L482-L530)

**Agent 颜色**只用于“额外添加的 Agent”的标记圆点：`AGENT_COLORS` 提供 teal、violet、amber、rose、green、slate 六种；`agentColor(agents, id)` 优先返回显式颜色，否则按该 Agent 在列表中的位置取模；`nextAgentColor` 选第一个尚未被占用的颜色。默认 Agent 没有颜色（返回 `null`），所以旧文件缺少 `color` 字段也能正常工作。读取 `addedAgents` 时，缺失或未知颜色会按当前位置补成默认颜色并保留下来，避免删除上方 Agent 后颜色漂移。[settings.ts:500-520](file://src/shared/settings.ts#L500-L520)、[settings-schema.ts:2219-2265](file://src/main/settings-schema.ts#L2219-L2265)

**模型固定相关字段**有两类落点，含义不同：

- **会话级固定**：`AgentProviderBinding` 的 `mainModel` 必填，`fastModel` 与 `subagentModel` 省略或为 `null` 时跟随 `mainModel`，`contextWindow` 可显式覆盖模型预设。
- **系统任务级固定**：`LightModel` 与 `ThinkingTranslationModel` 的 `pinned` 模式保存 `agentId` 与 `model`，表示“所有轻量任务/思考翻译固定用这个 Agent 的这个模型”；`small`、`session`、`follow` 则分别表示使用小模型、跟随会话、跟随通用设置。

[settings.ts:160-187](file://src/shared/settings.ts#L160-L187)、[agent-providers.ts:17-30](file://src/shared/agent-providers.ts#L17-L30)

**Codebuddy 站点**：`takesCodebuddySettings(id)` 判断是否为 Codebuddy 的 Agent 页；`CODEBUDDY_SITE_VARIABLE`（`CODEBUDDY_INTERNET_ENVIRONMENT`）是设置 `env` 中决定站点的变量；`CODEBUDDY_SITES` 只暴露 `international` 与 `china` 两个选项，分别写入 `external` 与 `internal`（国际站点必须显式写入，因为变量未设置时会跟随电脑上共享的登录状态，而那份登录可能在中国站点）。企业版、iOA 与私有部署需要手工配置，不在选项内。`CODEBUDDY_SHELL_OVERRIDES` 列出优先级高于 Kettu 写入文件的 Shell 变量：`CODEBUDDY_AUTH_TOKEN` 与 `WORKBUDDY_CONFIG_DIR`。虽然 Codebuddy 已停用，历史 Codebuddy Agent 仍会通过这些函数识别并展示其站点设置。[agents.ts:290-330](file://src/shared/agents.ts#L290-L330)

**起始模式与完全访问**：`START_MODE_HARNESSES` 中的 Agent 可为新会话指定权限模式；`isStartMode` 限制模式字符串非空且不超过 `START_MODE_CHARS`（64）。`FULL_ACCESS_MODES` 汇总各 Harness 中“从不询问”的模式名，Antigravity 的全权模式常量为 `dangerously-skip-permissions`。Claude Code 的自动压缩窗口范围为 `AUTO_COMPACT_MIN`（100000）至 `AUTO_COMPACT_MAX`（1000000）token；`canonicalClaudeModel` 去掉上下文后缀与日期后转小写，用于匹配 `modelSettings` 的键。`KNOWN_CLAUDE_MODELS` 提供设置页建议的 Claude 模型条目。[agents.ts:219-288](file://src/shared/agents.ts#L219-L288)

**排序**：`sortAgentIds` 以 `HARNESS_IDS` 的目录顺序排序，同一 Harness 的默认 Agent 排在最前。已停用标识不在当前目录中，通常只出现在历史记录展示里。[agents.ts:324-333](file://src/shared/agents.ts#L324-L333)

### 能力矩阵与停用 Harness 的降级

`HARNESS_CAPABILITIES` 的键类型是 `Partial<Record<HarnessId, HarnessCapabilityMap>>`，当前只为启用的 Harness 提供详细能力：`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`、`fake-agent`。能力项固定为 12 项：`steering`、`rewind`、`fileRewind`、`fork`、`imageInput`、`mcp`、`additionalDirectories`、`contextBreakdown`、`usageHistory`、`planLimits`、`sideChat`、`workflowsAndRoutines`。

[harness-capabilities.ts:12-40](file://src/shared/harness-capabilities.ts#L12-L40)、[harness-capabilities.ts:171-225](file://src/shared/harness-capabilities.ts#L171-L225)

未收录的 Harness（包括所有已停用标识）不会导致解析失败：

- `harnessCapabilities(id)` 返回 `undefined`。
- `resolveHarnessCapabilities(id, runtime?)` 对每一项取 `map?.[capId] ?? UNAVAILABLE`，即整张清单统一降级为 `unavailable`；只有运行时可观察到的 `steering` 等少数项可能被 `refineWithRuntime` 升级。
- `summarizeHarnessCapabilities` 仍可统计 supported/partial/unavailable/total。

[harness-capabilities.ts:228-311](file://src/shared/harness-capabilities.ts#L228-L311)

### 任务权限策略与工作流中的 stored 身份

任务级权限与工作流步骤也面向持久化记录，因此使用 stored 校验：

- `isTaskPermissionPolicy(value)` 对可选的 `agentId` 使用 `isStoredAgentId`，允许历史任务的权限快照保留已停用 Agent。
- `isStepPick(value, stored = false)` 在 `stored` 为真时用 `isStoredAgentId`，否则用 `isAgentId`；`isTaskStepModelPolicy(value, stored = false)` 同样传递该开关。新计划仍按当前身份校验。

[permission-modes.ts:333-350](file://src/shared/permission-modes.ts#L333-L350)、[workflow.ts:838-858](file://src/shared/workflow.ts#L838-L858)

```mermaid
classDiagram
    class HarnessId {
        <<union>>
        50 个字面量
    }
    class HARNESS_IDS {
        当前 7 个
    }
    class RETIRED_HARNESS_IDS {
        已停用 43 个
    }
    class AgentId {
        <<union>>
        HarnessId 或 harness~slug
    }
    class AddedAgent {
        +AgentId id
        +string name
        +string configDir
        +boolean created
        +AgentColor color
        +boolean sharedConfig
    }
    HarnessId --> HARNESS_IDS : "当前使用"
    HarnessId --> RETIRED_HARNESS_IDS : "仅历史读取"
    AgentId --> HarnessId : "默认 Agent 即 HarnessId"
    AddedAgent --> AgentId
```

**图表来源**
- [agents.ts:4-110](file://src/shared/agents.ts#L4-L110)
- [settings.ts:482-497](file://src/shared/settings.ts#L482-L497)

## 模型服务商模型

### 协议、端点与模型描述

服务商契约集中在 `providers.ts`，它是 main、agent-host、preload 与客户端共同引用的“视图层”定义。文件头明确约定：**密钥永不出现在这些视图中，客户端只收到被掩码的密钥状态**。

| 概念 | 取值 | 说明 |
| --- | --- | --- |
| `ProviderProtocol` | `anthropic`、`chat`、`responses` | 上游 API 形态 |
| `ProviderEndpoints` | 按协议可选的 URL | 精确到 API 版本段（如 `/v1`、`/anthropic`） |
| `ProviderAuthKind` | `bearer`、`x-api-key`、`none` | 上游鉴权方式 |
| `ProviderKind` | `preset`、`custom`、`local`、`plugin` | 服务商来源 |
| `ProviderPresetCategory` | `official`、`coding_plan`、`aggregator` | 预设分类 |
| `ProviderModelSource` | `preset`、`synced`、`custom` | 模型条目的来源 |
| `ModelReasoningLevel` | `none`、`low`、`medium`、`high`、`xhigh`、`max` | 推理强度，按升序排列 |
| `ProviderConnectionState` | `unknown`、`connected`、`unreachable`、`auth_error`、`error` | 连接状态 |
| `ProviderTestOutcome` | `ok`、`no_models_endpoint`、`auth_error`、`unreachable`、`error` | 连接测试结论 |
| `ProviderProbeMode` | `models`、`minimal_request` | 探测方式：列模型或发最小请求 |

`ProviderModel` 的要点：`id` 是不带 `<provider>/` 前缀的上游模型 id；`contextWindow` 为 `null` 表示未知、等待用户填写；`protocols` 省略时继承服务商端点；`price` 为 `null` 表示未定价；`enabled` 决定是否出现在会话模型菜单；`recommended` 用于预设安装引导；`missingUpstream` 表示最近一次同步已在上游看不到；`userModified` 保护用户编辑不被预设清单更新覆盖。`ModelPrice` 使用服务商自有币种（ISO 4217），不做汇率换算。

[providers.ts:1-102](file://src/shared/providers.ts#L1-L102)

`ProviderKeySummary` 是唯一对外暴露的密钥形态：`set` 表示是否已配置，`last4` 为末四位（长度不足 `PROVIDER_MIN_MASKED_KEY_LEN` 即 8 时为 `null`），`plainText` 标记密钥是否存放在仅属主可读的未加密文件中。`maskKeyLast4` 是统一掩码函数。

[providers.ts:63-70](file://src/shared/providers.ts#L63-L70)、[providers.ts:423-433](file://src/shared/providers.ts#L423-L433)

### 预设清单与预设状态

| 类型 | 字段 | 用途 |
| --- | --- | --- |
| `ProviderPreset` | `id`、`name`、`icon`、`category`、`currency`、`keyUrl`、`isCodingPlan`、`endpoints`、`authKind`、`headers`、`balance`、`models` | 单个内置预设的完整描述 |
| `ProviderPresetManifest` | `sequence`、`updatedAt`、`pricesAsOf`、`presets` | 打包/下发的清单文件 |
| `ProviderPresetsState` | `sequence`、`updatedAt`、`pricesAsOf`、`source`、`presets` | 运行时状态；`source` 为 `bundled`（随包内置）或 `cached`（本地缓存的较新清单） |

`balance` 由 `ProviderBalanceSpec` 描述：`reader` 指向内置余额读取器（如 deepseek、openrouter、siliconflow），`url` 可覆盖余额端点。`keyUrl` 用于引导用户去控制台创建 API Key。[providers.ts:106-156](file://src/shared/providers.ts#L106-L156)

### 配置、测试、同步、发现、导入的输入输出

`ProvidersApi` 是主机暴露给客户端的服务商接口，输入输出如下：

| 方法 | 输入 | 输出 | 语义 |
| --- | --- | --- | --- |
| `list()` | — | `ModelProvider[]` | 列出全部已配置服务商 |
| `get(id)` | 服务商 id | `ModelProvider \| null` | 单个服务商 |
| `presets({refresh})` | 可选强制刷新 | `ProviderPresetsState` | 取预设清单及其来源 |
| `create(input)` | `ProviderCreateInput` | `ModelProvider` | 新建；`id` 省略时按 `presetId` 或 `name` 生成 |
| `update(id, patch)` | `ProviderUpdatePatch` | `ModelProvider` | 局部更新（名称、图标、端点、鉴权、请求头、预算、模型列表等） |
| `setKey(id, key)` / `clearKey(id)` | 明文密钥（仅此一处） | `ModelProvider` | 由主机加密保存或清除 |
| `remove(id)` | id | 无 | 删除服务商 |
| `test(input)` | `ProviderTestInput` | `ProviderTestResult`（主机实现为 `ProviderConnectionTestResult`） | 连接测试，可测已配置服务商，也可测未保存的端点组合 |
| `refreshBalance(id)` | id | `ProviderBalance \| null` | 重新拉取余额 |
| `syncModels(id)` | id | `ProviderSyncModelsResult` | 拉取 `/v1/models` 并计算新增、缺失、未变 |
| `applyModelSync(input)` | `ProviderSyncApplyInput` | `ModelProvider` | 应用同步结果（勾选新增、删除缺失） |
| `discover(input)` | 可限定 `agentId` | `DiscoveredConfigProvider[]` | 只读扫描 Agent 配置文件，发现第三方服务商或本地反代 |
| `import(input)` | `ProviderImportInput` | `ProviderImportResult` | 把发现项转成正式服务商，并可选同时绑定 Agent |
| `onChanged(listener)` | 回调 | 取消订阅函数 | 服务商变更广播 |

`ProviderTestResult` 除结论外还携带 `detectedProtocols`、`isLocal`、`latencyMs`、`models`（`ProviderDiscoveredModel[]`）、`message`、`httpStatus`。`agent-providers.ts` 在其上扩展出 `ProviderConnectionTestResult`：新增可选的按协议探测映射 `protocols?: ProviderProtocolProbes` 与可选的 `errorKind?: 'insufficient_balance'`。`ProviderProtocolProbe` 描述单个协议的探测结论，包含 `status`（`ok`、`unsupported`、`error`）、`latencyMs`、`httpStatus`、`message` 与可选的 `errorKind: 'insufficient_balance'`；`ProviderProtocolProbes` 是 `Partial<Record<ProviderProtocol, ProviderProtocolProbe>>`。

[providers.ts:158-190](file://src/shared/providers.ts#L158-L190)、[providers.ts:245-320](file://src/shared/providers.ts#L245-L320)、[agent-providers.ts:148-158](file://src/shared/agent-providers.ts#L148-L158)

主机侧 `testProviderConnection` 会逐个探测服务商已配置的端点协议：`models` 模式先尝试列模型，随后对每个协议发最小请求，或按 `probeMode: 'minimal_request'` 直接发最小请求；它把结果映射为协议探针（`ok` → `ok`，`no_models_endpoint` → `unsupported`，其余失败 → `error`），并在至少一个协议成功时返回 `outcome: 'ok'`、`detectedProtocols` 与完整的 `protocols` 映射，否则返回优先级最高的失败结果（余额不足 > 鉴权失败 > 其他失败）并附带 `protocols`。这些探针结果既用于连接测试界面，也可作为路由决策的输入。[probe.ts:391-459](file://src/agent-host/providers/probe.ts#L391-L459)

`ProviderSyncModelsResult` 的四个集合——`added`、`missing`、`unchanged` 与 `upstreamCount`——让界面可以逐项确认，而不是一次性覆盖用户的模型列表。

**安全边界**：`ProviderCreateInput.apiKey` 与 `ProviderTestInput.apiKey` 是唯一允许出现明文密钥的入参；它们只在主机进程与上游之间流转。`ModelProvider.headers` 只允许非敏感自定义请求头。主机把密钥加密保存在自己的存储中，并在需要时通过 `host:market-keys` 通道下发给 agent-host；shared 的 `ModelProvider`、`ProviderPresetsState`、`DiscoveredConfigProvider` 结构中不存在任何明文密钥字段。日志侧另有 `src/shared/log/redact.ts` 负责脱敏。

```mermaid
classDiagram
    class ModelProvider {
        +string id
        +string name
        +ProviderKind kind
        +string presetId
        +boolean followPresetUpdates
        +ProviderEndpoints endpoints
        +ProviderAuthKind authKind
        +ProviderKeySummary key
        +ProviderModel[] models
        +ProviderStatus status
    }
    class ProviderKeySummary {
        +boolean set
        +string last4
        +boolean plainText
    }
    class ProviderModel {
        +string id
        +number contextWindow
        +ModelPrice price
        +boolean enabled
        +ProviderModelSource source
    }
    class ProviderPreset {
        +string id
        +string name
        +ProviderPresetCategory category
        +ProviderEndpoints endpoints
        +ProviderPresetModel[] models
    }
    class ProviderPresetsState {
        +number sequence
        +string source
        +ProviderPreset[] presets
    }
    class ProviderTestResult {
        +ProviderTestOutcome outcome
        +ProviderDiscoveredModel[] models
    }
    class ProviderConnectionTestResult {
        +ProviderProtocolProbes protocols
        +string errorKind
    }
    ModelProvider --> ProviderKeySummary
    ModelProvider --> ProviderModel
    ProviderPresetsState --> ProviderPreset
    ProviderConnectionTestResult --|> ProviderTestResult
```

**图表来源**
- [providers.ts:1-200](file://src/shared/providers.ts#L1-L200)
- [agent-providers.ts:148-158](file://src/shared/agent-providers.ts#L148-L158)

### 上限与校验常量

服务商与模型的所有上限都集中在 `providers.ts` 末尾，便于主机与界面共用同一套判断：

| 常量 | 值 | 约束对象 |
| --- | --- | --- |
| `PROVIDER_ID_RE` | `^[a-z0-9][a-z0-9_-]{0,63}$` | 服务商 id |
| `PROVIDER_MAX_COUNT` | 128 | 服务商总数 |
| `PROVIDER_MAX_MODELS` | 500 | 单个服务商的模型数 |
| `PROVIDER_MAX_HEADERS` | 32 | 自定义请求头数量 |
| `PROVIDER_MAX_NAME_CHARS` | 128 | 服务商名称 |
| `PROVIDER_MAX_MODEL_ID_CHARS` | 256 | 模型 id |
| `PROVIDER_MAX_URL_CHARS` | 2048 | 端点 URL |
| `PROVIDER_MAX_KEY_BYTES` | 8192 | 密钥字节数 |
| `PROVIDER_MAX_HEADER_NAME_CHARS` | 128 | 请求头名 |
| `PROVIDER_MAX_HEADER_VALUE_CHARS` | 4096 | 请求头值 |
| `PROVIDER_MIN_MASKED_KEY_LEN` | 8 | 低于此长度不显示末四位 |

配套守卫：`isProviderProtocol`、`isProviderAuthKind`、`isModelReasoningLevel`；本地网关判定：`isLoopbackHost`（`localhost`、`::1`、`*.localhost`、127.0.0.0/8）、`isLoopbackUrl`（仅 http/https）、`isLocalEndpoints`（所有已配置端点都指向环回地址）；协议解析：`providerProtocols` 与 `modelProtocols`（模型显式协议与服务商可用协议的交集）。[providers.ts:380-433](file://src/shared/providers.ts#L380-L433)

### 按 Agent 的服务商绑定

`agent-providers.ts` 只处理“纯静态直连上游（或用户自建本地反代）”的绑定关系，不引入内置本地网关概念。

| 类型 | 关键字段 | 用途 |
| --- | --- | --- |
| `AgentProviderBinding` | `providerId`、`mainModel`、`fastModel?`、`subagentModel?`、`contextWindow?` | 一个 Agent 绑定一个服务商及模型角色映射 |
| `AgentProvidersConfig` | `bindings`、`defaultSelection?` | 每个 Agent 持久化的服务商配置 |
| `AgentDefaultProviderChoice` | `{kind:'official', model?}` 或 `{kind:'provider', providerId, model?}` | 新建会话默认来源 |
| `AgentProviderSelectionInput` | `providerId`、`mainModel?`、`fastModel?`、`subagentModel?`、`contextWindow?` | 批量设置已选服务商 |
| `AgentProviderBindingUpdateInput` | 同上并增加 `terminal?` | 更新单个绑定 |
| `SessionProviderTarget` | `{kind:'official'}` 或 `{kind:'provider', providerId, protocol, model}` | 会话当前激活目标 |
| `ProviderSwitchMode` | `in-place`、`same-protocol`、`handoff` | 切换策略 |
| `PendingProviderSwitch` | 目标、目标名称与模型、模式、原因、切换前目标与模型 | 下一轮生效的预约切换，可撤销 |

`AgentProvidersApi` 提供 `listAll()`、`get(agentId)`、`setSelected()`、`updateBinding()`、`disconnect()`、`setDefault()`、`discover()`、`importDiscovered()` 与 `onChanged()`。注意它与 `ProvidersApi` 的分工：前者管理“Agent 到服务商”的关系，后者管理“服务商本身”。[agent-providers.ts:15-100](file://src/shared/agent-providers.ts#L15-L100)、[agent-providers.ts:343-373](file://src/shared/agent-providers.ts#L343-L373)

### 协议兼容与路由

`HARNESS_SUPPORTED_PROTOCOLS` 的类型是 `Partial<Record<HarnessId, readonly ProviderProtocol[]>>`，当前只为启用的 Harness 提供明确协议：

| Harness | 原生协议 |
| --- | --- |
| `claude-code` | `anthropic` |
| `codex` | `responses` |
| `pi` | `anthropic`、`chat`、`responses` |
| `opencode`（已停用，条目保留给历史 Agent） | `anthropic`、`chat`、`responses` |

其余 Harness 未收录，`supportedProtocolsForHarness` 返回空数组，`supportsModelProviders` 因此为 `false`。[agent-providers.ts:106-120](file://src/shared/agent-providers.ts#L106-L120)

路由契约由探测类型与四个纯函数组成：

| 类型或函数 | 作用 |
| --- | --- |
| `ProviderProtocolProbe` | 单个协议的探测结论：`status` 为 `ok`、`unsupported` 或 `error`，并携带 `latencyMs`、`httpStatus`、`message` 与可选的 `errorKind: 'insufficient_balance'` |
| `ProviderProtocolProbes` | 以 `ProviderProtocol` 为键的稀疏映射；`resolveProviderRoute` 从 `provider.status?.protocols` 读取它 |
| `PROTOCOL_CONVERSION_PREFERENCE` | 协议转换偏好：`anthropic` 依次尝试 `chat`、`responses`；`responses` 依次尝试 `chat`、`anthropic`；`chat` 依次尝试 `anthropic`、`responses` |
| `resolveConvertedProtocolProbe(protocol, probes?, available?)` | 为某个协议寻找可用于转换的成功上游；无探针或该协议自身已探测成功时返回 `null`，否则按偏好顺序返回第一个位于 `available` 内且探测状态为 `ok` 的上游及其 `latencyMs` |
| `usableProviderProtocols(endpoints, probes?, model?)` | 计算服务商当前可用协议：先取 `PROVIDER_PROTOCOLS` 顺序中有非空端点的协议；若模型声明了非空 `protocols` 则只保留交集；若这些已配置协议中至少有一个探针为 `ok`（`observed` 为真），则排除探针为 `unsupported` 或 `error` 的协议，未探测（`undefined`）或 `ok` 的保留；若没有任何成功探针，则不按探针过滤，保留全部已配置协议，避免旧数据或全失败状态把路由误清空 |
| `resolveProviderRoute(harnessId, provider, model?, bridgeAvailable?)` | 先计算 `supported` 与 `available`，按 Harness 原生协议顺序返回第一个可用协议 `{compatible:true, protocol}`；若无原生匹配且 `bridgeAvailable` 为真，则按 `supported` 顺序对每个协议调用 `resolveConvertedProtocolProbe`，找到即返回 `{compatible:true, protocol, upstream}`；否则返回 `{compatible:false, availableProtocols, supportedProtocols}` |

`resolveProviderRoute` 的 `provider` 参数只需要 `endpoints`，并可携带 `status?: (Partial<ProviderStatus> & { protocols?: ProviderProtocolProbes }) | null`；`model` 参数只需要 `protocols`，用于限制该模型可走的协议；`bridgeAvailable` 默认为 `false`，只有调用方明确具备协议转换桥接能力时才会走转换回退。转换回退要求探针映射存在、目标协议自身未被确认为 `ok`，且转换候选协议同时满足“已配置”“未被模型排除”“探针成功”三个条件。

`checkHarnessProviderCompatibility(harnessId, endpoints)` 不再自行遍历端点，而是直接委托给 `resolveProviderRoute(harnessId, { endpoints })`。因为该兼容性封装只传入端点，它等价于“无探针、无模型协议限制、未启用桥接”的原生路由结果；需要让探针结果、模型协议或 bridge 回退参与决策的场景，应直接调用 `resolveProviderRoute` 并传入 `provider.status?.protocols`、模型与 `bridgeAvailable`。`agent-providers.test.ts` 覆盖了三条路由保证：已确认成功的端点保留、失败端点被排除（`opencode` 走 `chat`，`codex` 因 `responses` 不可用而失败）；没有任何成功探针时保留已配置路由；具备 bridge 时用已探测成功的上游协议完成转换（例如 `codex` 以 `responses` 对接、`upstream` 为 `chat`）。

[agent-providers.ts:122-223](file://src/shared/agent-providers.ts#L122-L223)、[agent-providers.test.ts:1-51](file://src/shared/agent-providers.test.ts#L1-L51)

```mermaid
flowchart TD
    START["resolveProviderRoute(harnessId, provider, model, bridgeAvailable)"]
    START --> SUP["supported = supportedProtocolsForHarness(harnessId)"]
    SUP --> USABLE["usableProviderProtocols<br/>取有非空端点的协议<br/>按模型 protocols 取交集<br/>有成功探针时排除失败协议"]
    USABLE --> LOOP{"按 Harness 原生顺序<br/>找到 available 中协议?"}
    LOOP -->|是| OK["compatible: true<br/>返回 protocol"]
    LOOP -->|否| BR{"bridgeAvailable?"}
    BR -->|否| FAIL["compatible: false<br/>返回 availableProtocols 与 supportedProtocols"]
    BR -->|是| CONV{"按 supported 顺序<br/>resolveConvertedProtocolProbe 找到<br/>可用的成功上游?"}
    CONV -->|是| OKB["compatible: true<br/>返回 protocol + upstream"]
    CONV -->|否| FAIL
```

**图表来源**
- [agent-providers.ts:122-223](file://src/shared/agent-providers.ts#L122-L223)
- [agent-providers.test.ts:1-51](file://src/shared/agent-providers.test.ts#L1-L51)
- [probe.ts:391-459](file://src/agent-host/providers/probe.ts#L391-L459)

### 会话中切换服务商

`classifyProviderSwitch` 决定“已开始的会话换服务商时”如何衔接，规则按优先级如下：

1. 尚未产生回合（`hasTurns` 为假）→ `in-place` 原地切换。
2. 官方 ↔ 官方，或同一 `providerId` 内部换模型 → `in-place`。
3. 跨越“官方订阅”与“第三方服务商”边界：`claude-code` 与 `codex` → `handoff`，原因为 `official-boundary`；其他 Harness → `same-protocol`。
4. 协议不同 → `handoff`，原因为 `protocol`。
5. 服务商标记思考签名不兼容 → `handoff`，原因为 `thinking-format`。
6. `claude-code` 使用过带签名思考块的模型且更换了服务商 → `handoff`，原因为 `thinking-format`。
7. 其余 → `same-protocol`，下一轮生效。

[agent-providers.ts:232-273](file://src/shared/agent-providers.ts#L232-L273)

```mermaid
flowchart TD
    A["classifyProviderSwitch"] --> B{"已有回合?"}
    B -->|否| IP["in-place"]
    B -->|是| C{"官方↔官方 或 同一服务商?"}
    C -->|是| IP
    C -->|否| D{"涉及官方边界?"}
    D -->|是| E{"claude-code 或 codex?"}
    E -->|是| H1["handoff: official-boundary"]
    E -->|否| SP["same-protocol"]
    D -->|否| F{"协议不同?"}
    F -->|是| H2["handoff: protocol"]
    F -->|否| G{"思考格式不兼容?"}
    G -->|是| H3["handoff: thinking-format"]
    G -->|否| I{"claude-code 用过思考<br/>且换服务商?"}
    I -->|是| H3
    I -->|否| SP
```

**图表来源**
- [agent-providers.ts:232-273](file://src/shared/agent-providers.ts#L232-L273)

### 配置发现与导入

`DiscoveredConfigProvider` 是“只读扫描 Agent 配置文件”的脱敏结果，不包含明文密钥。重要字段：

| 字段 | 含义 |
| --- | --- |
| `id` | 智能体作用域内稳定的发现项标识，用于导入 |
| `agentId` / `harnessId` | 发现来源 |
| `sourceFile` / `sourceFileName` | 主机上的绝对路径与用于展示的短文件名（如 `settings.json`、`config.toml`） |
| `protocol` / `baseUrl` / `hostLabel` | 协议与地址；`hostLabel` 是域名加路径摘要 |
| `endpointField` / `keyField` | 记录地址、密钥的环境变量或配置键名 |
| `authKind` / `keyFound` / `keyLast4` | 推断的鉴权方式与脱敏密钥信息（绝不因本机地址强行清零） |
| `headers` | 配置中声明的额外请求头（仅键与非敏感值） |
| `isLocal` | 地址是否指向环回 |
| `model` / `modelField` / `fastModel` / `subagentModel` / `contextWindow` | 发现的模型角色信息 |
| `configKey` | 在配置表中的原始键名（如 Codex 的 `model_providers.<key>`） |
| `matchedPresetId` / `matchedPresetName` | 按地址匹配到的预设 |
| `matchedProviderId` / `matchedProviderName` | Kettu 服务商库中已存在的同地址条目 |

导入时 `ProviderImportInput` 要求 `agentId`、`discoveredId`、`name`，`bindAgent` 默认 true；`ProviderImportResult` 返回新建的 `provider` 与 `agentId`，而 `AgentProviderImportResult` 额外返回更新后的 `AgentProvidersConfig`。[providers.ts:270-365](file://src/shared/providers.ts#L270-L365)、[agent-providers.ts:343-373](file://src/shared/agent-providers.ts#L343-L373)

```mermaid
sequenceDiagram
    participant U as "用户"
    participant R as "渲染层"
    participant H as "主机 providers 接口"
    participant F as "Agent 配置文件"
    participant UP as "上游服务商"
    U->>R: "打开 Agent 设置页"
    R->>H: "discover({agentId})"
    H->>F: "只读解析配置"
    F-->>H: "地址/模型/键名与脱敏密钥"
    H-->>R: "DiscoveredConfigProvider[]"
    U->>R: "选择条目并导入"
    R->>H: "import({agentId, discoveredId, name, bindAgent})"
    H->>H: "创建 ModelProvider 并绑定 Agent"
    H-->>R: "ProviderImportResult"
    U->>R: "点击测试连接"
    R->>H: "test({providerId, probeMode})"
    H->>UP: "列模型或最小请求"
    UP-->>H: "状态码与模型列表"
    H-->>R: "ProviderConnectionTestResult"
```

**图表来源**
- [providers.ts:270-365](file://src/shared/providers.ts#L270-L365)
- [agent-providers.ts:343-373](file://src/shared/agent-providers.ts#L343-L373)

### 展示辅助

`CONTEXT_WINDOW_PRESETS` 提供常用上下文档位（64K、128K、200K、256K、400K、1M）；`formatContextTokens` 输出 `128K`、`1M` 这样的紧凑标签；`formatProviderBalance` 按原币种输出（`CNY`/`RMB` 显示 `¥`，`USD` 显示 `$`，未知币种显示为“数值 + 代码”），不做换算；`isProviderUnreachable` 只把 `unreachable` 视为不可达。模型菜单用 `kettu-provider:` 前缀编码服务商选项，`encodeProviderModelChoice` 对 `providerId` 做 URI 编码、模型 id 原样保留，`decodeProviderModelChoice` 负责解回并拒绝对应非法输入。[agent-providers.ts:276-343](file://src/shared/agent-providers.ts#L276-L343)

## 设置模型

### SettingsFile、HostSettings、SettingsPatch 的分工

| 类型 | 方向 | 内容 | 使用方 |
| --- | --- | --- | --- |
| `SettingsFile` | 落盘/读取 | 带 `version: 1` 的完整设置文档，所有区块都在这里 | 主进程存储层 |
| `HostSettings` | 主机 → 客户端 | 主机侧的设置快照，包含由主机计算或持有的主机级区块与派生状态 | preload 暴露给渲染层与 agent-host |
| `SettingsPatch` | 客户端 → 主机 | 只包含要修改字段的部分补丁；数组型字段整段替换，主机按默认值补全并规范化后落盘、广播 | 设置页、Agent 提议修改设置 |

三者不可混用：渲染层不应直接构造完整 `SettingsFile`，否则会覆盖未知的新字段；主机也不能把内部字段塞进共享的明文结构。`parseSettingsFile` 从 `DEFAULT_SETTINGS` 克隆开始，缺字段取默认、非法值报告并回退默认、未知键忽略；版本高于 `SETTINGS_VERSION` 时标记为 `readOnly`，本次运行的修改不落盘。[settings-schema.ts:2046-2100](file://src/main/settings-schema.ts#L2046-L2100)

`SettingsFile` 的顶层区块：

| 区块 | 主要字段 | 说明 |
| --- | --- | --- |
| `initialSetup` | `done` | 主机首次启动流程是否已完成 |
| `general` | 语言、默认 Agent、发送键、运行中发送策略、恢复上次会话、新会话列表、退出确认、登录启动、后台驻留、托盘图标、会话标题、提示建议、限额后继续、Agent 密码、项目文档同步、轻量模型、上游标题本地化、标题约束、思考翻译模型、scratch 根目录 | 通用行为 |
| `thread` | 大纲摘要、缓存下降提示、引导式提问、工具自动展开与深度、思考块展开、回合后折叠、链接确认、链接打开位置、按站点固定打开位置、网页预览 | 会话阅读体验 |
| `browser` | 默认引擎、标签隔离、历史兼容字段、空闲分离、独立代理 | 内置浏览器 |
| `appearance` | 主题与配色、应用图标、托盘样式与颜色、字号、代码字号、会话宽度、代码块换行/展开、动效、缩放、置顶、侧栏悬停、关闭最后标签、侧栏顺序与隐藏、工具栏三段、托盘小组件、字体、思考强度控件 | 外观 |
| `notifications` | 权限、回合结束、错误、例行任务、更新、套餐限额、声音、声音时机、分场景声音、角标、灵动岛与样式 | 通知 |
| `agents` | 按 Harness 的名称、可执行文件、配置目录、隐藏、启用、卸载标记 | 默认 Agent 设置 |
| `addedAgents` / `disabledAgents` | 额外添加的 Agent 列表与已关闭的 Agent | Agent 生命周期 |
| `proxy` | `environment` 或 `custom`（含 `url`、`noProxy`、`applyToBrowser`） | 全局代理 |
| `mcp.kettu` | `off`、`external?`、`disabledGroups?`、`disabledTools?` | 内置 MCP 的主机级开关 |
| `marketplace` | `mcp`、`skills`、`disabledBuiltinSkills?` | 市场安装物 |
| `startModes` | 按 Agent 的起始权限模式 | 新会话起始状态 |
| `idleSessions` | 空闲释放设置 | Claude Code 空闲释放 |
| `workflow` | 开关、最大工作步数、默认步 Agent、自定义模型、模型档位 | Workflow |
| `startedSessions` | 会话可启动子会话的范围 | 会话工具上限 |
| `bots` | 全局并发上限与 Agent 交接开关 | Bot |
| `privacy` | `hideAccount` | 仅保留以让旧文件仍可解析，加载时会关闭 |
| `diagnostics` | `verboseUntil` | 详细日志截止时间 |
| `usage` | 是否读取本机日志、侧栏用量行、限额展示方式、token 单位 | 用量 |
| `shortcuts` | `overrides` | 只保存偏离默认值的快捷键覆写 |

[settings.ts:210-365](file://src/shared/settings.ts#L210-L365)、[settings-schema.ts:2046-2200](file://src/main/settings-schema.ts#L2046-L2200)

`general.lightModel`、`general.thinkingTranslationModel`、`startModes`、`workflow.defaultStepAgent`、`appearance.fonts`、`appearance.alwaysOpenIn`、工具栏与侧栏数组、`trayWidgets` 都属于“整体替换”语义——补丁里给了就整段替换，不做逐项合并；`notifications.sounds` 是例外，按场景合并。`startModes` 的补丁中，值为 `null` 表示删除该 Agent 的起始模式。[settings-schema.ts:1815-1830](file://src/main/settings-schema.ts#L1815-L1830)

### 默认值与“主进程补全”原则

`DEFAULT_SETTINGS` 是设置文件的基线。已确认的通用默认值包括：

| 字段 | 默认值 |
| --- | --- |
| `general.language` | `system` |
| `general.defaultAgent` | `null`（每次在新会话页选择） |
| `general.sendKey` | `enter` |
| `general.runningSend` | `queue` |
| `general.restoreLastSession` | `true` |
| `general.newSessionList` | `sessions` |
| `general.confirmQuitWhileRunning` | `true` |
| `general.openAtLogin` | `false` |
| `general.background` | `false` |
| `general.trayIcon` | `true` |
| `general.sessionTitles` | `true` |
| `general.promptSuggestions` | `true` |
| `general.continueAfterLimit` | `true` |
| `general.agentPasswords` | `false` |
| `general.documentProjectFiles` | `false` |
| `general.lightModel` | `{ mode: 'small' }` |
| `general.thinkingTranslationModel` | `{ mode: 'follow' }` |
| `general.localizeUpstreamTitles` | `true` |
| `general.sessionTitleConstraints` | 空字符串 |
| `general.scratchRoot` | `null` |
| `appearance.theme` | `system` |
| `appearance.colorTheme` | `BUILTIN_THEME_ID`（`kettu`） |
| `appearance.trayIconStyle` | `null`（按平台解析） |
| `appearance.trayIconColor` | `#FA5615` |
| `notifications.soundTiming` | `background` |

其他模块也各自声明默认值，并由设置加载流程合并：`DEFAULT_NOTIFICATION_SOUNDS`（通知声音默认预设）、`DEFAULT_TRAY_WIDGETS`（托盘小组件）、`DEFAULT_TRAY_ICON_COLOR` 与 `defaultTrayIconStyle()`（托盘图标）、`DEFAULT_EXTERNAL_MCP_SETTINGS`（内置 MCP 对外开放）、`DEFAULT_BOT_GLOBAL_SETTINGS`（Bot）、`DEFAULT_STARTED_LIMITS`（会话启动上限）、`DEFAULT_WORKING_STEPS` 与 `DEFAULT_WORKFLOW_STEP_AGENT`（Workflow）、`DEFAULT_BROWSER_PROXY`（内置浏览器代理）。

[settings.ts:725-780](file://src/shared/settings.ts#L725-L780)

默认值不是“展示用的建议”，而是**迁移契约**：旧文件缺少某字段时，读取结果必须等于新增字段的默认值；否则用户升级后会遇到 `undefined` 导致的界面异常。

### 规范化函数

`settings.ts` 在类型之外提供了一组纯函数，负责“把外部输入变成可信值”。它们是设置页、主机存储与测试共用的唯一入口。

| 函数 | 作用 | 关键规则 |
| --- | --- | --- |
| `isToolbarItem` / `isToolbarHideableItem` / `isToolbarItemList` / `isToolbarHiddenList` | 工具栏项守卫 | 一律拒绝 `terminal` |
| `normalizeToolbarSettings(left, right, hidden)` | 工具栏归一 | 先走 `toolbar.normalizeToolbarSettings`，再过滤掉 `terminal` |
| `isToolbarPartition(left, right)` | 左右分组是否构成完整分区 | 合并后长度等于 `TOOLBAR_ITEMS` 且每项恰好出现 |
| `isDefaultToolbar(layout, {includePin})` | 是否等于默认布局 | `includePin` 可忽略 `pin` 项 |
| `normalizeSessionTitleConstraints(value)` | 标题约束清洗 | 换行/制表转空格、去控制字符、压缩空白、去首尾、按 Unicode 码点截断到 500 |
| `isSessionTitleConstraints(value)` | 标题约束校验 | 长度、无控制字符、无首尾空白 |
| `readSidebarPages(value)` | 侧栏页列表 | 去重并丢弃未知页 |
| `readSidebarOrder(value)` | 侧栏顺序 | 缺页按默认顺序“插到它前一个页之后” |
| `normalizeAppIcon(value)` | 应用图标 | 接受旧别名 `default` 并映射为 `kettu` |
| `normalizeTrayIconStyle` / `resolveTrayIconStyle` / `normalizeTrayIconColor` | 托盘图标样式与颜色 | `null` 按平台解析：Windows 用 brand，macOS/Linux 用 auto |
| `isAgentColor` | Agent 颜色守卫 | 六种取值 |
| `checkCustomProxyUrl(raw)` | 代理地址校验 | 拒绝含空白的地址；SOCKS 带账号密码返回 `socks-credentials`；协议白名单 http/https/socks/socks4/socks5 |
| `resolveEffectiveBrowserProxy(global, browser)` | 内置浏览器代理决策 | `direct` 强制直连；`custom` 用浏览器独立代理；`follow` 时仅当全局自定义且开启 `applyToBrowser` 才走全局，否则跟随系统 |
| `isValidInboxMinFreeBytes(value)` | 收件箱预留空间 | 0 至 1 TiB 的安全整数 |

[settings.ts:42-115](file://src/shared/settings.ts#L42-L115)、[settings.ts:188-205](file://src/shared/settings.ts#L188-L205)、[settings.ts:630-720](file://src/shared/settings.ts#L630-L720)

语言设置类型来自 `locale.ts`（`LanguageSetting`、`Locale`）；快捷键覆写类型来自 `shortcuts.ts`（`CustomShortcutOverrides`）；已启动会话上限类型来自 `started-sessions.ts`；内部 MCP 分组类型来自 `kettu-builtin.ts`（`KettuBuiltinGroup`）；市场条目来自 `marketplace.ts`（`MarketServer`、`MarketSkill`）。

### 身份校验：当前可写与历史可读

`settings-schema.ts` 在读取既有文件时把 Agent 字段的校验器换成了 `isStoredAgentId`，而在补丁校验中仍使用 `isAgentId`。这是本次身份模型的核心规则：

| 位置 | 使用的守卫 | 结果 |
| --- | --- | --- |
| `parseSettingsFile` 的 `SECTION_FIELDS` 检查 | `isStoredAgentId` | `general.defaultAgent`、`lightModel`/`thinkingTranslationModel` 的 pinned `agentId`、`workflow.defaultStepAgent`、`workflow.customModels` 键均可保留已停用 ID |
| `agents` 对象键 | `isStoredHarnessId` | 历史 Harness 的名称、路径、启用/卸载标记仍可载入；未知键忽略 |
| `addedAgents` | `isStoredAgentId` 且 `!isDefaultAgent(id)` | 历史额外 Agent 可载入；重复 id 或目录被丢弃 |
| `disabledAgents` | `readAgentIds` → `isStoredAgentId` | 已保存的禁用列表可保留已停用 ID |
| `mcp.kettu.off` | `readAgentIds` → `isStoredAgentId` | 已保存的 MCP 关闭列表可保留已停用 ID |
| `startModes` 文件读取 | `isStoredAgentId` + `isStartMode` | 历史 Agent 的起始模式可载入；非起始模式 Harness 的条目被报告并丢弃 |
| MCP 来源的 `agentId` | `isStoredAgentId` | 历史来源记录仍可解析 |
| 任务权限策略 | `isStoredAgentId` | 权限快照可保留历史 Agent |
| 工作流步骤 `stored` 模式 | `isStoredAgentId` | 既有步骤模型策略可保留历史 Agent |
| 补丁中的 `mcp.kettu.off` / `disabledAgents` | `checkAgentIds(value, path, existing)` | 仅当 ID 同时是 `isAgentId`，或 `isStoredAgentId` 且已存在于当前列表时才允许；**不能新加入已停用 ID** |
| 补丁中的 `startModes` | `isAgentId` + `takesStartMode` | 不能为已停用 Agent 新写起始模式 |
| 市场条目的 served agents（补丁） | `checkAgentIds`（无 existing） | 只能使用当前 `isAgentId` |
| 移除 Agent | `isStoredHarnessId` | 历史默认 Agent 也能被正确识别并注销 |
| Agent 注册迁移 | `isHarnessId` / `HARNESS_IDS` | 只把当前 Harness 重新注册为默认 Agent；已停用标识不会复活 |

[settings-schema.ts:701-717](file://src/main/settings-schema.ts#L701-L717)、[settings-schema.ts:769-800](file://src/main/settings-schema.ts#L769-L800)、[settings-schema.ts:1055-1070](file://src/main/settings-schema.ts#L1055-L1070)、[settings-schema.ts:1541-1551](file://src/main/settings-schema.ts#L1541-L1551)、[settings-schema.ts:1980-2010](file://src/main/settings-schema.ts#L1980-L2010)、[settings-schema.ts:2080-2200](file://src/main/settings-schema.ts#L2080-L2200)、[settings-schema.ts:2219-2280](file://src/main/settings-schema.ts#L2219-L2280)、[settings-schema.ts:2363-2373](file://src/main/settings-schema.ts#L2363-L2373)

`checkAgentIds` 的具体规则是：遍历数组，要求每个 id 满足 `isAgentId(id)`，或满足 `isStoredAgentId(id) && existing.includes(id)`；同一 id 出现两次则报错。因此历史列表可以在用户修改其他项时原样保留，但删除后再尝试重新添加已停用 ID 会被拒绝。[settings-schema.ts:701-717](file://src/main/settings-schema.ts#L701-L717)

```mermaid
flowchart TD
    R["读取设置文件"] --> P{"JSON 可解析?"}
    P -->|否| D["使用 DEFAULT_SETTINGS"]
    P -->|是| V{"版本有效?"}
    V -->|否| D
    V -->|是| M["历史字段处理<br/>privacy 关闭 / 旧别名映射 / 遗留枚举"]
    M --> ST["stored 校验<br/>isStoredAgentId / isStoredHarnessId"]
    ST --> N["规范化<br/>工具栏 / 侧栏 / 托盘 / 字体 / 代理"]
    N --> F["按默认值补全缺失字段"]
    F --> H["生成 HostSettings 并广播"]
    D --> H
```

**图表来源**
- [settings-schema.ts:2046-2200](file://src/main/settings-schema.ts#L2046-L2200)
- [settings-schema.ts:2219-2373](file://src/main/settings-schema.ts#L2219-L2373)
- [settings.ts:725-780](file://src/shared/settings.ts#L725-L780)

### 语言、主题、快捷键、通知声音、字体与上限

- **语言**：`general.language` 使用 `LanguageSetting`，可跟随系统；`localizeUpstreamTitles` 决定是否为非英文界面本地化上游英文标题。
- **主题**：`appearance.theme` 只取 `system`、`light`、`dark`，用于挑选主题变体；`appearance.colorTheme` 保存已安装主题 id，缺省为 `themes.ts` 导出的 `BUILTIN_THEME_ID`（`kettu`）。
- **快捷键**：`shortcuts.overrides` 只记录与默认值不同的绑定，整体替换；默认值在 `shortcuts.ts` 中维护。
- **通知声音**：`notifications.sound` 总开关，`soundTiming` 在“仅后台播放”和“总是播放”之间选择，`sounds` 是 `NotificationSoundMap`（按场景的预设），更新时按场景合并而非整表覆盖；默认值来自 `notification-sounds.ts`。
- **用户字体**：`appearance.fonts` 为 `UserFonts`，按角色（`USER_FONT_ROLES`）保存字体族；某角色留空即沿用主题字体；键名与 CJK 处理由 `user-fonts.ts` 提供（`USER_FONT_KEYS`、`cjkFontKey`、`isFontFamilyName`、`MAX_FONT_FAMILY_CHARS`）。
- **已启动会话限制**：`startedSessions` 控制会话通过 Kettu 会话工具能启动到多深，默认 `DEFAULT_STARTED_LIMITS`；`idleSessions` 控制 Claude Code 空闲会话在“视野外/视野内”分别多少分钟后释放。
- **外部 MCP 与 Bot**：`mcp.kettu.external` 是可选的 `ExternalMcpSettings`，缺失时按 `DEFAULT_EXTERNAL_MCP_SETTINGS` 处理；`mcp.kettu.off` 按 Agent 关闭整套内置 MCP，`disabledGroups`/`disabledTools` 做组级与单工具裁剪。`bots` 为 `BotGlobalSettings`（主机级并发上限与 Agent 交接开关）。

[settings.ts:213-300](file://src/shared/settings.ts#L213-L300)、[notification-sounds.ts:1-85](file://src/shared/notification-sounds.ts#L1-L85)、[user-fonts.ts](file://src/shared/user-fonts.ts)、[started-sessions.ts](file://src/shared/started-sessions.ts)

### 设置迁移与向后兼容原则

从 `settings.ts`、`settings-schema.ts` 与主进程加载流程可以归纳出以下必须遵守的原则：

1. **新字段一律可选或带默认值**。例如 `agentRegistrationVersion?: 1`、`mcp.kettu.external?`、`disabledGroups?`、`disabledTools?`、`marketplace.disabledBuiltinSkills?`、`AddedAgent.color?`。读取时缺省即取默认，不做“不存在就报错”。
2. **保留历史字段以让旧文件可解析**。`privacy.hideAccount` 的注释明确说明“保留它是为了让旧文件仍能解析，加载时会把它关掉”；`browser.autoTakeOverOnInteract` 标注为历史兼容字段；`RelayChoice` 注释说明它为旧主机或旧客户端的补丁/文件迁移而保留。
3. **提供别名与容错解析**。`normalizeAppIcon` 接受旧的 `default` 并映射为 `kettu`；`readSidebarPages` 丢弃未来版本新增的未知页而不是整体失败；`readSidebarOrder` 把缺失页按默认顺序补回。
4. **历史身份可读、不可新增**。文件读取使用 `isStoredAgentId`/`isStoredHarnessId`；补丁与新建流程使用 `isAgentId`/`isHarnessId`。`checkAgentIds` 只允许已存在的列表保留已停用 ID，避免“升级后能读、但用户一编辑就丢数据”，同时阻止已停用标识被重新引入。
5. **Agent 注册迁移只复活当前 Harness**。`migrateAgentRegistration` 用 `isHarnessId` 与 `HARNESS_IDS` 判断历史使用情况；已停用 Harness 的设置条目可以留在文件里，但不会被重新注册为默认 Agent。
6. **派生值可在读取时计算，而不写入文件**。`AddedAgent.color` 缺失时由 `agentColor` 按位置推导；`agentColor` 因此对旧文件保持稳定。
7. **数组字段整段替换，映射字段按需合并**。侧栏顺序、工具栏、托盘小组件、字体、`alwaysOpenIn`、`startModes` 等整体替换，避免“删除项”无法表达；`notifications.sounds` 按场景合并，便于只改一个场景。
8. **未知值回退默认而非抛异常**。所有枚举守卫（`isSidebarPage`、`isCodeSize`、`isConversationWidth`、`isTokenUnit`、`isEffortControl`、`isIslandStyle` 语义、`isAppIcon`、`isAgentColor`）都返回布尔值，由调用方决定回退。
9. **版本号保持不变时也必须能读旧文件**。`version` 固定为 `1`，迁移靠“补默认 + 规范化 + 别名 + stored 校验”完成；只有结构性变更才引入新的版本或迁移步骤。

[settings.ts:210-365](file://src/shared/settings.ts#L210-L365)、[settings-schema.ts:2046-2100](file://src/main/settings-schema.ts#L2046-L2100)、[settings.ts（主进程）:34-115](file://src/main/settings.ts#L34-L115)

```mermaid
flowchart TD
    R["读取设置文件"] --> P{"JSON 可解析?"}
    P -->|否| D["使用 DEFAULT_SETTINGS"]
    P -->|是| M["历史字段处理<br/>privacy 关闭 / 旧别名映射 / 遗留枚举"]
    M --> N["stored 身份校验<br/>已停用 Harness 与 Agent 仍可读"]
    N --> F["按默认值补全缺失字段"]
    F --> V["枚举与范围校验<br/>非法值回退默认"]
    V --> H["生成 HostSettings 并广播"]
    D --> H
    N --> REG["Agent 注册迁移<br/>只处理当前 HARNESS_IDS"]
```

**图表来源**
- [settings.ts:210-365](file://src/shared/settings.ts#L210-L365)
- [settings-schema.ts:2046-2200](file://src/main/settings-schema.ts#L2046-L2200)
- [settings.ts（主进程）:34-115](file://src/main/settings.ts#L34-L115)

**章节来源**
- [settings.ts:1-40](file://src/shared/settings.ts#L1-L40)
- [settings.ts:117-300](file://src/shared/settings.ts#L117-L300)
- [settings.ts:461-740](file://src/shared/settings.ts#L461-L740)
- [settings-schema.ts:2046-2373](file://src/main/settings-schema.ts#L2046-L2373)
- [settings.ts（主进程）:118-190](file://src/main/settings.ts#L118-L190)

## 设置目录与深链

`settings-catalog.ts` 把“设置页长什么样”抽象成可被程序引用的目录，而不是散落在渲染组件里的 JSX。目录同时被设置页与 Kettu 的设置工具读取，因此“加一行到页面”与“让 Agent 能看到这一行”是同一个动作。[settings-catalog.ts:1-5](file://src/shared/settings-catalog.ts#L1-L5)

目录采用 `section` + `CatalogEntry` 的结构，条目内部再通过 `row` 与可选的 `item` 定位：

| 层级 | 字段 | 作用 |
| --- | --- | --- |
| section | `section` | 设置页的一级分组，如 `general`、`appearance`、`agents`、`providers`、`harnesses`、`memory`、`notifications`、`browser`、`advanced`、`about` |
| row | `row` | 行在页面上的稳定 id，用于搜索滚动、高亮与深链定位 |
| item | `item?: 'agent' \| 'harness' \| 'plugin'` | 该行属于某个 Agent、Harness 或插件的子页；插件行以 `pluginId:key` 命名 |
| target | `target?(item)` | 行实际显示在另一处时，返回 `{item, row}` 重定向 |

`CatalogEntry` 的其余元数据决定“这一行是什么、怎么读、怎么改”：

| 字段 | 含义 |
| --- | --- |
| `name` / `description` / `keywords` | 文案键或按平台变化的文案；搜索结果与帮助说明复用同一套键 |
| `kind` | `switch`、`choice`、`number`、`text`、`path`、`secret`、`list`、`info`、`action` |
| `access` | `read`（Agent 只读）、`change`（按会话模式可改）、`ask`（总是询问）、`raise`（调高总是询问，调低按模式） |
| `part` | `host`（所有主机）或 `desktop`（桌面应用自身、窗口或电脑） |
| `warning` | 总是询问或调高时在卡片上展示的提示 |
| `options` / `min` / `max` / `nullable` / `chars` | 选项、数值边界、可空与文本长度 |
| `normalize` / `check` | 文本设置在校验前归一，并在 `get` 读回时保持一致 |
| `get(file, item)` | 从 `SettingsFile` 读取值；`patch(value, file, item)` 生成 `SettingsPatch` |
| `store: 'plugin'` | 值存于插件自己的记录，而非设置文件 |
| `on(ctx, item)` | 当前平台、桌面能力或已安装 Agent 下该行是否存在 |

[settings-catalog.ts:44-195](file://src/shared/settings-catalog.ts#L44-L195)

目录的价值在于三点：

1. **深链**：设置页按 `section`、`row`（以及 `item`）定位并滚动高亮对应行，而不是让用户自己找。帮助文档、错误提示、引导流程可以链接到同一套 id；典型入口是携带这些 id 的 `settings.open` 深链。
2. **Agent 提议修改设置**：设置工具读取同一批 `CatalogEntry`，按 `access` 判断能否修改，并通过 `get`/`patch` 读写；Agent 无法伪造任意字段路径，真正写入仍走 `SettingsPatch`，由主机校验后落盘。
3. **可搜索与可测试**：设置页的搜索、跳转、空状态、权限说明都从目录生成；新增设置项时如果忘记登记，深链与搜索就会“查无此项”。

```mermaid
flowchart TD
    SRC["触发方<br/>帮助链接 / 错误提示 / Agent 提议"] --> EV["settings.open(section, row, item?)"]
    EV --> RES["settings-catalog 解析定位"]
    RES --> OK{"目录中存在且 on(ctx) 为真?"}
    OK -->|否| FALL["回退到分组顶部<br/>并记录诊断"]
    OK -->|是| PAGE["打开设置页并滚动高亮"]
    PAGE --> EDIT["用户修改"]
    EDIT --> PATCH["提交 SettingsPatch"]
    PATCH --> HOST["主机校验、规范化、落盘"]
    HOST --> BCAST["广播变更"]
    AGENT["Agent 设置工具"] --> ENTRY["读取 CatalogEntry<br/>access / get / patch"]
    ENTRY --> PATCH
```

**图表来源**
- [settings-catalog.ts:44-195](file://src/shared/settings-catalog.ts#L44-L195)

**章节来源**
- [settings-catalog.ts:1-195](file://src/shared/settings-catalog.ts#L1-L195)

## 外观与系统配置

### 主题与应用图标

- `themes.ts` 定义主题文件格式 `THEME_FORMAT = 1`、内置主题 id `BUILTIN_THEME_ID = 'kettu'` 与亮/暗模式 `THEME_MODES`；`appearance.colorTheme` 保存选中的主题 id，`appearance.theme` 只决定使用该主题的亮色还是暗色变体。[themes.ts:1-10](file://src/shared/themes.ts#L1-L10)
- `appearance.appIcon` 从 `APP_ICONS` 中取值：六款经典图标（`kettu`、`ink`、`paper`、`orange-flat`、`ink-sheets`、`paper-sheets`）加九款折纸图标（`origami-kettu`、`origami-warm`、`origami-orange`、`origami-ink`、`origami-paper`、`origami-night`、`origami-sage`、`origami-indigo`、`origami-rose`）。旧值 `default` 通过 `normalizeAppIcon` 归一为 `kettu`。
- `appearance.reduceMotion` 取 `system` 或 `always`；`appearance.zoom` 限制在 `ZOOM_LEVELS`（0.8、0.9、1、1.1、1.25、1.5）内。
- 文本相关：`textSize` 为 small/default/large，`codeSize` 为 small/default/large，`conversationWidth` 为 standard/wide，`codeBlockWrap` 与 `codeBlockExpand` 控制代码块，`effortControl` 在 `dial` 与 `segments` 之间选择思考强度控件样式。

[settings.ts:532-570](file://src/shared/settings.ts#L532-L570)

### 工具栏布局

`toolbar.ts` 维护工具栏项集合与默认左右分组；`settings.ts` 在其上做了一层“产品化裁剪”：`TOOLBAR_ITEMS` 与 `TOOLBAR_HIDEABLE_ITEMS` 都会过滤掉 `terminal`，因此旧版本保存过 `terminal` 的布局在读取后不会再把该项渲染出来，也不会被 `isToolbarPartition` 判为完整分区。

| 字段 | 语义 |
| --- | --- |
| `toolbarLeft` | 左侧按钮，按顺序，整体替换 |
| `toolbarRight` | 右侧按钮，按顺序，整体替换 |
| `toolbarHidden` | 被用户隐藏的项（允许包含历史项） |
| `ToolbarSide` | 从 `toolbar.ts` 重导出，表示左/右分组 |

`isToolbarPartition` 要求左右合并后恰好覆盖全部 `TOOLBAR_ITEMS`；`isDefaultToolbar` 用于“恢复默认”按钮的可用状态判断，并可通过 `includePin` 决定是否把 `pin` 计入比较。[settings.ts:42-115](file://src/shared/settings.ts#L42-L115)

### 托盘图标、托盘面板与托盘契约

| 模块 | 契约 | 说明 |
| --- | --- | --- |
| `tray-icon.ts` | `TRAY_ICON_STYLES`、`TrayIconStyle`、`DEFAULT_TRAY_ICON_COLOR`、`defaultTrayIconStyle()`、`normalizeTrayIconStyle`、`resolveTrayIconStyle`、`normalizeTrayIconColor` | 样式为 `auto`、`brand`、`app-icon`、`white`、`black`、`color`；`trayIconStyle` 为 `null` 时按平台解析：Windows 用 brand，macOS/Linux 用 auto；`trayIconColor` 归一为 `#RRGGBB`，默认 `#FA5615`，仅在样式为 `color` 时生效 |
| `tray-widgets.ts` | `TrayWidgetItem`、`DEFAULT_TRAY_WIDGETS`、`cloneTrayWidgets` | `appearance.trayWidgets` 保存面板小组件的顺序与尺寸，整体替换；默认值需克隆使用，避免共享引用被修改 |
| `tray.ts` | 托盘菜单与托盘交互的共享契约 | 与 `general.trayIcon`（是否显示）和 `general.background`（关闭最后窗口后是否继续驻留）配合 |

[tray-icon.ts:1-160](file://src/shared/tray-icon.ts#L1-L160)、[tray-widgets.ts](file://src/shared/tray-widgets.ts)、[tray.ts](file://src/shared/tray.ts)

### 通知声音

`notifications.sounds` 是 `NotificationSoundMap`，按以下五个场景各自映射到一个声音预设：

| 场景 | 含义 | 默认预设 |
| --- | --- | --- |
| `approval` | 需要用户批准或确认 | `glass` |
| `turnEnded` | 回合结束 | `pop` |
| `bot` | Bot 相关通知 | `tink` |
| `subtask` | 子任务通知 | `none` |
| `error` | 错误通知 | `basso` |

可播放预设为 `glass`、`pop`、`tink`、`chime`、`basso`，另加 `none` 表示静音。`DEFAULT_NOTIFICATION_SOUND_TIMING` 为 `background`，语义是“仅在后台播放”或“总是播放”。更新时按场景合并，因此新增场景不会清空用户已有的其他选择；读取旧文件时 `normalizeNotificationSounds` 会以默认值补齐缺失场景。[notification-sounds.ts:1-85](file://src/shared/notification-sounds.ts#L1-L85)

`notifications` 区块还包含权限、回合结束、错误、例行任务、更新、套餐限额等**是否通知**的布尔开关，以及角标、灵动岛与样式；这些开关不等同于上面的声音场景，二者分别控制“是否提醒”和“用哪个声音”。

### 用户字体

`user-fonts.ts` 定义可配置的字体角色与键名：`USER_FONT_ROLES` 列出角色，`USER_FONT_KEYS` 列出持久化键，`UserFontKey`/`UserCjkFontKey` 区分拉丁与中日韩字体，`cjkFontKey(key)` 给出某角色对应的 CJK 键，`isFontFamilyName` 与 `MAX_FONT_FAMILY_CHARS` 负责校验长度与合法性。`appearance.fonts` 整体替换；某角色缺失时保留主题自带字体。[user-fonts.ts](file://src/shared/user-fonts.ts)

```mermaid
graph TB
    TH["themes.ts<br/>主题 id 与 BUILTIN_THEME_ID"]
    TB["toolbar.ts<br/>工具栏项与默认左右分组"]
    TI["tray-icon.ts<br/>样式/颜色/平台解析"]
    TW["tray-widgets.ts<br/>面板小组件"]
    TR["tray.ts<br/>托盘菜单契约"]
    NS["notification-sounds.ts<br/>五个场景与预设"]
    UF["user-fonts.ts<br/>字体角色与 CJK 键"]
    SET["settings.ts appearance / notifications"]
    TH --> SET
    TB --> SET
    TI --> SET
    TW --> SET
    TR --> SET
    NS --> SET
    UF --> SET
```

**图表来源**
- [settings.ts:262-341](file://src/shared/settings.ts#L262-L341)
- [themes.ts:1-10](file://src/shared/themes.ts#L1-L10)
- [tray-icon.ts:1-160](file://src/shared/tray-icon.ts#L1-L160)
- [notification-sounds.ts:1-85](file://src/shared/notification-sounds.ts#L1-L85)

**章节来源**
- [settings.ts:213-365](file://src/shared/settings.ts#L213-L365)
- [themes.ts:1-10](file://src/shared/themes.ts#L1-L10)
- [toolbar.ts](file://src/shared/toolbar.ts)
- [tray-icon.ts:1-160](file://src/shared/tray-icon.ts#L1-L160)
- [notification-sounds.ts:1-85](file://src/shared/notification-sounds.ts#L1-L85)

## 完整示例

### 示例一：新增一个设置项

以“外观新增一个布尔开关”为例，完整落地需要七个步骤，任何一步缺失都会造成“能存不能读”“能读不能找”或“旧用户升级崩溃”。

| 步骤 | 位置 | 要做什么 | 验收标准 |
| --- | --- | --- | --- |
| 1. 定义字段与默认值 | `src/shared/settings.ts` 的 `SettingsFile` 与 `DEFAULT_SETTINGS` | 在对应区块加字段（新字段优先可选），并在默认值对象中给出与旧行为一致的默认 | 旧文件缺失该字段时读取结果等于默认值 |
| 2. 写规范化/校验 | `src/shared/settings.ts` | 若是枚举，增加 `isXxx` 守卫；若是自由文本，增加 `normalizeXxx`（去控制字符、截断、去首尾空白）；数组字段明确“整段替换” | 非法值不会进入 `HostSettings`，而是回退默认 |
| 3. 登记设置目录 | `src/shared/settings-catalog.ts` | 在对应 section 下新增 `CatalogEntry`，给稳定的 `row` id 与 `kind`、`access`、`get`、`patch`；若只在某平台/某类 Agent 出现，补 `on` | 深链能定位并高亮该行，搜索能命中，Agent 设置工具能读到 |
| 4. 主进程解析与迁移 | `src/main/settings-schema.ts`、`src/main/settings.ts` | 若字段需要自定义校验，加入 `SECTION_FIELDS` 或专用解析器；若涉及 Agent，读取路径用 `isStoredAgentId`，补丁路径用 `isAgentId`；必要时更新 `hostSettings` 与 `changedSections` | 从上一版本设置文件升级后无 `undefined`；已停用身份可读但不可新增 |
| 5. 设置页渲染 | `src/renderer/` 设置页 | 从目录读取行定义并渲染控件，写入通过 `SettingsPatch` 提交，不直接改完整文件 | 修改后即时生效且重启后保持 |
| 6. 补测试 | 与 `settings.ts`、`settings-schema.ts`、`settings-catalog.ts` 相邻的测试文件 | 覆盖：缺字段取默认、非法值回退、整段替换语义、深链定位、已停用 Agent 的可读/不可新增 | 测试在旧版样例文件上通过 |
| 7. 更新说明 | 文档与默认值表 | 在设置说明中补充新项的语义与默认值 | 用户可理解该开关的作用 |

关键判断点：

- 如果新项会影响 Agent 行为，考虑放在 `general` 还是按 Agent 存储（例如 `agents[harness]`、`startModes`）。
- 如果新项引用 AgentId，必须明确两个方向：**磁盘读取**用 `isStoredAgentId`，**新写入/补丁**用 `isAgentId`。对于列表型补丁，沿用 `checkAgentIds(value, path, existing)`，让已存在的已停用 ID 保留、新加入的已停用 ID 被拒绝。
- 如果新项是“列表顺序”或“可删除集合”，必须整段替换，否则无法表达删除。
- 如果新项有平台差异（如托盘样式），默认值用 `null` 并在读取时按平台解析，而不是在文件里写死平台值。
- 如果新项来自 Agent 提议，必须通过目录的 `row` 与 `access` 引用，不允许 Agent 直接拼字段路径；真正写入仍生成 `SettingsPatch`，交给 `settings-schema.ts` 校验。

```mermaid
sequenceDiagram
    participant Dev as "开发者"
    participant SH as "shared/settings.ts"
    participant CAT as "shared/settings-catalog.ts"
    participant MAIN as "主进程 settings-schema"
    participant UI as "设置页"
    Dev->>SH: "新增字段与默认值"
    Dev->>SH: "新增守卫/规范化函数"
    Dev->>CAT: "登记 CatalogEntry（section / row / get / patch）"
    Dev->>MAIN: "解析、stored 校验与迁移"
    Dev->>UI: "渲染控件并提交 SettingsPatch"
    UI->>MAIN: "settings 补丁"
    MAIN->>SH: "校验与规范化"
    MAIN-->>UI: "广播 HostSettings"
    Dev->>Dev: "补充迁移、深链与 stored 身份测试"
```

**图表来源**
- [settings.ts:210-365](file://src/shared/settings.ts#L210-L365)
- [settings-schema.ts:2046-2200](file://src/main/settings-schema.ts#L2046-L2200)
- [settings-catalog.ts:44-195](file://src/shared/settings-catalog.ts#L44-L195)

### 示例二：新增一个服务商预设

新增预设不是“加一个界面卡片”，而是更新一份带版本与价格日期的清单。

| 步骤 | 位置 | 要点 |
| --- | --- | --- |
| 1. 构造 `ProviderPreset` | 预设清单（`ProviderPresetManifest.presets`） | 必填 `id`、`name`、`icon`、`category`、`endpoints`、`authKind`、`models`；`id` 必须匹配 `PROVIDER_ID_RE` |
| 2. 选择分类 | `ProviderPresetCategory` | `official` 官方、`coding_plan` 编程套餐、`aggregator` 聚合商；编程套餐同时设 `isCodingPlan` |
| 3. 声明端点 | `ProviderEndpoints` | 每个协议一条 URL，精确到版本段；只填实际支持的协议 |
| 4. 声明鉴权 | `ProviderAuthKind` | `bearer`、`x-api-key` 或 `none`；本地反代通常为 `none` |
| 5. 声明模型 | `ProviderPresetModel[]` | `contextWindow` 未知时写 `null`；`reasoning` 为真时给 `reasoningLevels`；`price` 用原币种，未定价写 `null`；`recommended` 用于引导 |
| 6. 可选余额与引导 | `ProviderBalanceSpec`、`keyUrl` | `reader` 必须是已内置的读取器；`keyUrl` 指向控制台创建 Key 的页面 |
| 7. 版本与价格日期 | 清单头部 | `sequence` 递增，更新 `updatedAt` 与 `pricesAsOf`，客户端才能判断缓存是否过期 |
| 8. 验证 | 加载与测试 | `presets({refresh:true})` 后 `source` 应为 `bundled` 或 `cached`；`test` 返回的 `ProviderConnectionTestResult` 中 `outcome` 应为 `ok`、`detectedProtocols` 与 `protocols` 应反映各协议的探测结果；对目标 Harness 调用 `resolveProviderRoute` 验证原生可路由或仅在 `bridgeAvailable` 时通过 `upstream` 转换；发现流程应能通过地址匹配到 `matchedPresetId` |

注意事项：

- 预设更新不能覆盖用户修改：模型上的 `userModified` 与“跟随预设更新”（`followPresetUpdates`）共同决定是否合并。
- 预设被删除或改名时，已创建的 `ModelProvider.presetId` 可能悬空；读取时应容忍，并让服务商继续以自身端点工作。
- 预设数量与模型数量受 `PROVIDER_MAX_COUNT`、`PROVIDER_MAX_MODELS` 约束；超限应在导入前拒绝，而不是截断。
- `HARNESS_SUPPORTED_PROTOCOLS` 是 `Partial<Record<HarnessId, ...>>`：只有明确收录的 Harness 才有原生协议；新增 Harness 时若不补表，路由会得到空 `supported` 列表，不会误判为兼容。

**章节来源**
- [providers.ts:106-156](file://src/shared/providers.ts#L106-L156)
- [providers.ts:380-400](file://src/shared/providers.ts#L380-L400)
- [agent-providers.ts:106-223](file://src/shared/agent-providers.ts#L106-L223)

## 常见问题

| 现象 | 根因 | 排查与修复 |
| --- | --- | --- |
| 旧用户升级后设置页空白、开关点不动 | 新字段没有默认值，读取得到 `undefined` | 在 `DEFAULT_SETTINGS` 或对应模块默认常量中补默认；读取路径统一走“默认值 + 补丁”合并 |
| 深链打开设置页却停在顶部 | 新设置项未在 `settings-catalog.ts` 登记，或 `on(ctx)` 在当前平台返回假 | 补 `section`/`row` 与稳定 id；为深链加测试，断言目标行存在 |
| 日志或诊断包中出现 API Key | 把密钥写进了可序列化的共享结构或请求头 | 密钥只存在于主机侧存储；对外只用 `ProviderKeySummary`；确认 `providers.ts` 的视图无明文字段，并依赖 `redact.ts` 脱敏 |
| 旧版 `opencode`、`cline`、`deepseek` 设置仍能显示，但无法新建对应 Agent | `isStoredAgentId`/`isStoredHarnessId` 允许历史读取，`isAgentId`/`isHarnessId` 只接受当前 `HARNESS_IDS` | 这是预期行为：保留历史记录，不复活已停用 Harness；新 Agent 请选择当前 Harness |
| 补丁里保留已停用 Agent 报错 | `checkAgentIds` 只允许 `isStoredAgentId` 且已存在于当前列表的 id | 删除该 id 或原样保留；不能把已停用 id 新加入数组 |
| 已停用 Agent 的起始模式能从旧文件载入，但补丁写入失败 | 文件读取用 `isStoredAgentId` + `isStartMode`，补丁校验用 `isAgentId` + `takesStartMode` | 历史值可以保留；不要为新写入选择已停用 Agent |
| 历史 `opencode~x` 这类额外 Agent 载入失败 | `isStoredAgentId` 的额外 Agent 仅允许 `MULTI_AGENT_HARNESSES` 以及历史上的 `deepseek`、`codebuddy`、`zcode` | 确认所属 Harness；已停用且不在允许列表中的额外 Agent 无法恢复 |
| Agent 注册迁移后历史 Harness 不见了 | `migrateAgentRegistration` 只用 `isHarnessId`/`HARNESS_IDS` | 历史条目仍保留在设置文件中，但不会被重新注册为默认 Agent；这是避免已停用 Harness 复活的预期行为 |
| 未收录 Harness 的能力页整页显示不可用 | `HARNESS_CAPABILITIES` 是 `Partial<Record<HarnessId, ...>>`，解析时缺失项统一取 `UNAVAILABLE` | 若该 Harness 仍在 `HARNESS_IDS`，补能力矩阵；已停用 Harness 不需要补 |
| 工具栏里残留 `terminal` 项 | 旧版本保存过该值 | `TOOLBAR_ITEMS`、`isToolbarItem`、`normalizeToolbarSettings` 已统一过滤；不要单独在界面层再放行 |
| 侧栏顺序在升级后错乱 | 新增页面没有出现在旧文件的顺序数组里 | `readSidebarOrder` 会把缺失页插到默认前驱之后；新增页面同时更新 `SIDEBAR_PAGES` |
| 托盘图标颜色不生效 | `trayIconStyle` 不是 `color` | `trayIconColor` 仅在 `color` 样式下使用；`null` 样式按平台解析为 brand 或 auto |
| 删除后的工具栏按钮又回来了 | 补丁对数组做了逐项合并 | 工具栏、侧栏、字体、托盘小组件等必须整段替换 |
| 服务商测试显示“连接成功”但会话报协议不兼容 | 服务商只上报了某个协议成功，而 Harness 的原生协议不可用且未提供 bridge | 用 `resolveProviderRoute` 的结果提示用户：传入 `provider.status?.protocols`、模型与 `bridgeAvailable`，检查 `compatible` 或转换后的 `upstream` 是否可用；`checkHarnessProviderCompatibility` 仅按端点判断，不含探针与桥接信息 |
| 已有成功探针时某个端点被路由排除 | `usableProviderProtocols` 在至少一个已配置协议探针为 `ok` 时，会排除 `unsupported` 或 `error` 的协议 | 重新执行连接测试刷新 `protocols` 探针；若上游临时故障导致全部探针失败，`observed` 为假时仍保留已配置路由 |
| 服务商余额显示为 `0.00` 而不是原币种 | 余额 `total` 为 `null` 或币种未知 | `formatProviderBalance` 在 `total` 为 `null` 时返回 `null`；未知币种会显示“数值 + 代码” |
| 余额不足被当成普通连接错误 | 上游返回余额错误，但调用方没有读取 `errorKind` | 检查 `ProviderConnectionTestResult.errorKind` 与协议探针上的 `errorKind: 'insufficient_balance'`，主机侧会在余额错误时显式标记 |
| 预设价格更新后用户自定义价格丢失 | 合并逻辑未尊重 `userModified` | 仅当模型未被用户修改且服务商开启 `followPresetUpdates` 时合并预设值 |
| 旧设置文件无法解析 | 历史字段被直接删除 | 保留字段并忽略（如 `privacy`），或提供别名映射（如 `default` → `kettu`） |

**章节来源**
- [agents.ts:163-195](file://src/shared/agents.ts#L163-L195)
- [settings.ts:42-115](file://src/shared/settings.ts#L42-L115)
- [settings.ts:210-365](file://src/shared/settings.ts#L210-L365)
- [settings-schema.ts:701-717](file://src/main/settings-schema.ts#L701-L717)
- [settings-schema.ts:2080-2200](file://src/main/settings-schema.ts#L2080-L2200)
- [harness-capabilities.ts:171-311](file://src/shared/harness-capabilities.ts#L171-L311)
- [providers.ts:380-433](file://src/shared/providers.ts#L380-L433)
- [agent-providers.ts:122-223](file://src/shared/agent-providers.ts#L122-L223)

## 结论

Kettu 的配置模型可以概括为五条不可违反的规则：

1. **身份先于配置**：`HARNESS_IDS` 是当前可用的 Harness 目录，`RETIRED_HARNESS_IDS` 只服务于历史读取；`AgentId` 是“默认即 HarnessId、新增即 `harness~slug`”的扩展。新写入使用 `isAgentId`/`isHarnessId`，既有记录读取使用 `isStoredAgentId`/`isStoredHarnessId`。
2. **历史可读、不可复活**：`parseSettingsFile`、已保存禁用列表、MCP off、`startModes`、`addedAgents`、MCP 来源、任务权限策略与工作流 stored 模式都接受已停用标识；补丁通过 `checkAgentIds` 只允许既有条目保留这些 id，Agent 注册迁移也只在当前 `HARNESS_IDS` 中重建默认 Agent。
3. **服务商视图不含秘密**：`providers.ts` 只承载可展示的服务商状态、模型与价格；密钥在主机侧加密保存，经 `host:market-keys` 下发给 agent-host，shared 的明文结构里没有它的位置。
4. **设置是“默认值 + 补丁 + 规范化”**：`SettingsFile` 是落盘事实，`HostSettings` 是主机视图，`SettingsPatch` 是客户端意图；旧文件的兼容靠可选字段、默认值、别名、stored 校验与读取时规范化，而不是靠破坏性迁移。
5. **外观与目录都是契约**：主题、工具栏、托盘、通知声音、字体各有独立模块与默认值；设置目录提供稳定的 `section`/`row`/`item` 坐标，让深链、搜索与 Agent 提议修改设置都落在可验证的条目上。

服务商路由也遵循同一套“显式契约”思路：`resolveProviderRoute` 先按 Harness 原生协议与端点、模型协议、探测结果计算可用协议；只有在调用方明确具备 bridge 能力时，才按 `PROTOCOL_CONVERSION_PREFERENCE` 用已探测成功的上游协议做转换回退。`HARNESS_SUPPORTED_PROTOCOLS` 是部分映射，未收录的 Harness 不会获得原生协议；`checkHarnessProviderCompatibility` 只保留端点级兼容判断，并将逻辑委托给同一实现。

新增设置项或服务商预设时，按本页的两条示例路径执行，并优先补迁移测试、深链测试、stored 身份测试与路由测试——这些测试能捕获绝大多数“旧用户升级异常”“找不到设置项”“已停用 Agent 被误复活”与“协议误判”的问题。