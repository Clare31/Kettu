# Agent 接入：目录、协议驱动、安装检测与账号

<cite>
**本文档引用的文件**
- [shared/agents.ts](file://src/shared/agents.ts)
- [shared/agent-providers.ts](file://src/shared/agent-providers.ts)
- [shared/providers.ts](file://src/shared/providers.ts)
- [shared/agent-host.ts](file://src/shared/agent-host.ts)
- [catalog.ts](file://src/agent-host/catalog.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [codex.ts](file://src/agent-host/agents/codex.ts)
- [pi.ts](file://src/agent-host/agents/pi.ts)
- [antigravity.ts](file://src/agent-host/agents/antigravity.ts)
- [gemini.ts](file://src/agent-host/agents/gemini.ts)
- [omp.ts](file://src/agent-host/agents/omp.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [providers/index.ts](file://src/agent-host/providers/index.ts)
- [providers/balance.ts](file://src/agent-host/providers/balance.ts)
- [providers/agent-validate.ts](file://src/agent-host/providers/agent-validate.ts)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [agents-section.tsx](file://src/renderer/src/features/settings/agents-section.tsx)
- [harness-section.tsx](file://src/renderer/src/features/settings/harness-section.tsx)
- [install-window.tsx](file://src/renderer/src/features/settings/install-window.tsx)
- [harness-install.ts](file://src/renderer/src/features/settings/harness-install.ts)
- [agent-picker.tsx](file://src/renderer/src/features/session/new-session/agent-picker.tsx)
- [default-agent.ts](file://src/renderer/src/features/session/new-session/default-agent.ts)
- [agents.ts](file://src/renderer/src/stores/agents.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
</cite>

## 目录

1. [用户价值与功能边界](#用户价值与功能边界)
2. [入口与界面](#入口与界面)
3. [进程与模块](#进程与模块)
4. [数据模型](#数据模型)
5. [通信接口](#通信接口)
6. [存储与文件](#存储与文件)
7. [安全、错误与恢复](#安全错误与恢复)
8. [账号、模型与许可策略](#账号模型与许可策略)
9. [测试与排障](#测试与排障)
10. [契约文件、实现文件与关键测试文件](#契约文件实现文件与关键测试文件)

---

## 用户价值与功能边界

### 概念辨析：Agent、Harness、Driver

理解「Agent 接入」的第一步，是分清三个经常被混用的名词。它们在本仓库中各有明确定义，对应代码中不同的层次：

| 概念 | 含义 | 在产品中的位置 | 代码中的落点 |
| --- | --- | --- | --- |
| Agent | 产品层可选的智能体条目。当前受支持的是六个 Harness 的默认 Agent，以及 `claude-code`、`codex`、`antigravity` 上由用户新增的多个 Agent。用户看到的是「选择哪个 Agent 来干活」。 | 新建会话菜单、设置页的 Agents 区块 | 每个 Harness 一个定义模块；新增 Agent 记录在设置的 `addedAgents` |
| Harness | Agent 背后的实际运行入口与版本，是真实被启动、被检测、被安装和被升级的可执行程序或包。当前面向用户支持六个：Claude Code、Codex、Pi、Google Antigravity、Gemini CLI、OMP；`fake-agent` 只在开发构建中存在。 | Harness 安装、检测、版本兼容判断 | 定义中的 `launch`、`installs`、`cli`、`registryId` 等字段 |
| Driver | 把不同协议适配成统一会话模型的适配器。它把 Agent 所说的协议翻译成 Kettu 统一的会话交互。 | 对用户基本透明，决定会话如何打开 | `drivers.ts` 中的 `DRIVERS` 与各协议目录下的 `driver` |

可以用一句话概括三者关系：**Agent 是用户的选择，Harness 是被执行的真实程序与版本，Driver 是连接两者的协议翻译层**。同一个 Harness 可以承载多个 Agent，每个新增 Agent 有自己的配置目录；同一个 Driver 也可以服务多个 Harness。

当前 Agent 目录来自 `catalog.ts` 的六个定义模块，`HARNESS_IDS` 则把面向用户的六个 Harness 与仅开发使用的 `fake-agent` 集中列出。[catalog.ts:17-30](file://src/agent-host/catalog.ts#L17-L30) [shared/agents.ts:1-70](file://src/shared/agents.ts#L1-L70)

### 用户价值

- **聚焦受支持 Harness**：Agent 目录不再维护大量并行定义，而是汇总 Claude Code、Codex、Pi、Google Antigravity、Gemini CLI、OMP 六个模块；用户从这些 Harness 的默认 Agent 中选择，或在支持多实例的 Harness 上新增 Agent。
- **可管理的版本与安装**：Kettu 既可以使用用户本机已安装的 CLI，也可以按厂商路线或 Registry 安装自己的副本；安装与升级受兼容清单和版本范围约束，避免选到已知损坏的版本。
- **统一的账号与模型来源**：官方账号登录、API Key、静态模型服务商绑定和新建会话默认来源统一进入设置与服务商库；密钥只在 Host 内部使用。
- **历史记录仍可读**：已停用 Harness 的标识仍被持久化读取入口接受，用于读取历史设置、研究记忆和工具日志，但不会出现在新建会话或新增 Agent 的候选中。

### 功能边界

本章只描述仓库当前保留的 Agent 接入能力。以下能力**不属于**本章范围，也不应据此推断产品行为：

- 不再描述已移除的远端 Host、Daemon 与自动更新功能；本章所有安装、检测和账号操作都在本机 Host 与本地文件中完成。
- Agent 档案、交易预案、研究论点与研究摘要均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务。
- 涉及研究输出时须声明：**相关内容不构成投资建议**。
- 已停用的 Harness 标识不是可新建的 Agent，也不能用于新会话；它们只保留给历史数据读取与兼容校验。

**Section sources**
- [shared/agents.ts:1-160](file://src/shared/agents.ts#L1-L160)
- [catalog.ts:17-60](file://src/agent-host/catalog.ts#L17-L60)
- [catalog.ts:236-255](file://src/agent-host/catalog.ts#L236-L255)

---

## 入口与界面

Agent 接入在界面层分为四个主要入口。它们都通过 Host 方法触发检测、安装、登录与模型刷新，界面本身不直接执行命令。

### 设置 > Agents

设置页的 Agents 区块面向「用哪个 Agent」：

- 展示 Agent 名称、状态、版本、账号与登录方式；
- 触发登录、退出登录、取消登录；
- 管理静态模型服务商绑定、默认来源与模型角色；
- 查看订阅窗口、重置额度和账号迁移提示；
- 新增或移除可在多实例 Harness 上存在的新增 Agent。

账号、登录与模型来源由该区块处理；安装和程序路径不在这里，而是进入 Harnesses 区块。[agents-section.tsx:1-120](file://src/renderer/src/features/settings/agents-section.tsx#L1-L120)

### 设置 > Harnesses

设置页的 Harnesses 区块面向「Harness 本身是否可用」：

- 展示每个 Harness 的程序、版本、当前运行的 CLI 或包、任务状态；
- 触发检查、安装、更新、取消任务和重新检测；
- 展示安装或更新的逐行日志、失败原因和可操作提示；
- 在需要时打开安装窗口。

Harness 安装完成后，界面会重新检测；如果该 Harness 尚未注册默认 Agent，则把它登记为可用的默认 Agent。[harness-section.tsx:1-120](file://src/renderer/src/features/settings/harness-section.tsx#L1-L120) [harness-install.ts:60-130](file://src/renderer/src/features/settings/harness-install.ts#L60-L130)

### 安装窗口

点击 Install 会先打开安装窗口，而不是立即执行命令。窗口通过 `agents.installOffer` 获取可用路线，展示：

- 厂商脚本、Homebrew、WinGet、npm、归档或复制本机程序等路线；
- 将要安装的版本、来源、目标目录、大小和依赖；
- 实际命令行预览与厂商安装指南；
- 哪些路线可用、哪些需要先安装 Node.js 等依赖。

用户确认后，界面才通过 `agents.install` 启动任务；失败重试会沿用失败任务的安装路线。[install-window.tsx:50-180](file://src/renderer/src/features/settings/install-window.tsx#L50-L180) [harness-install.ts:100-176](file://src/renderer/src/features/settings/harness-install.ts#L100-L176)

### 新建会话时的 Agent 选择

新建会话的 Agent 菜单从「已安装、未隐藏、未停用」的 Agent 中列出可启动项；菜单同时展示账号、套餐等级和状态标签。选择 Agent 决定：

- 使用哪个 Harness 定义，进而决定协议与启动方式；
- 是否需要先登录、安装或补充模型服务商；
- 会话默认采用的模型来源。

默认 Agent 由 `general.defaultAgent` 决定；当它不可用时回退到第一个可启动 Agent，未设置时若只有一个可启动 Agent 则自动选择，否则让用户选择。[agent-picker.tsx:120-200](file://src/renderer/src/features/session/new-session/agent-picker.tsx#L120-L200) [default-agent.ts:1-69](file://src/renderer/src/features/session/new-session/default-agent.ts#L1-L69) [stores/agents.ts:484-525](file://src/renderer/src/stores/agents.ts#L484-L525)

**Section sources**
- [agents-section.tsx:1-120](file://src/renderer/src/features/settings/agents-section.tsx#L1-L120)
- [harness-section.tsx:1-120](file://src/renderer/src/features/settings/harness-section.tsx#L1-L120)
- [install-window.tsx:50-180](file://src/renderer/src/features/settings/install-window.tsx#L50-L180)
- [harness-install.ts:60-176](file://src/renderer/src/features/settings/harness-install.ts#L60-L176)
- [stores/agents.ts:484-525](file://src/renderer/src/stores/agents.ts#L484-L525)

---

## 进程与模块

### 总体结构

Agent 接入的实现集中在 `src/agent-host`，向上依赖 `src/shared` 的共享契约，向下由主进程与渲染进程通过 Host 方法/事件协作。

```mermaid
graph TB
    subgraph "渲染进程 Renderer"
        SettingsAgents["设置 > Agents：账号与模型来源"]
        SettingsHarnesses["设置 > Harnesses：安装与更新"]
        NewSession["新建会话 AgentPicker"]
        InstallWindow["安装窗口与任务日志"]
    end

    subgraph "Host 通道"
        HostMethods["agents.* / providers.* / agentProviders.* 方法"]
        HostEvents["agent.status、providers.changed 等事件"]
    end

    subgraph "agent-host 核心"
        Catalog["目录 catalog.ts"]
        Agents["六个定义模块 agents/"]
        Drivers["驱动注册 drivers.ts"]
        DriverImpl["acp / acp-folders / claude-sdk / codex-app-server / pi-rpc"]
        Registry["ACP Registry registry.ts"]
        Manifest["兼容清单 harness-manifest.ts"]
        Versions["版本选择 harness-versions.ts"]
        Installers["binary / archive / adapter / uvx 安装"]
        Detected["CLI 检测 installed-cli.ts"]
        Updates["升级检查 agent-updates.ts"]
        Providers["服务商库 providers/"]
        Manager["AgentProviderManager 绑定与发现"]
    end

    subgraph "shared 契约"
        SharedAgents["agents.ts：HarnessId / AgentId"]
        SharedProviders["agent-providers.ts"]
        SharedProviderTypes["providers.ts"]
        SharedHost["agent-host.ts：AgentStatus / AgentAccount"]
    end

    SettingsAgents --> HostMethods
    SettingsHarnesses --> HostMethods
    NewSession --> HostMethods
    InstallWindow --> HostEvents
    HostMethods --> Catalog
    HostMethods --> Installers
    HostMethods --> Detected
    HostMethods --> Providers
    HostMethods --> Manager
    Catalog --> Agents
    Catalog --> Drivers
    Drivers --> DriverImpl
    Catalog --> Registry
    Catalog --> Manifest
    Catalog --> Versions
    Installers --> Registry
    Installers --> Versions
    Updates --> Registry
    Providers --> SharedProviders
    Manager --> SharedProviders
    Providers --> SharedProviderTypes
    Catalog --> SharedAgents
    Catalog --> SharedHost
```

**图的来源**
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)
- [shared/agents.ts:1-160](file://src/shared/agents.ts#L1-L160)

### 注册机制：目录汇总六个定义

`catalog.ts` 是 Agent 接入的总目录。它从 `agents/` 目录导入六个面向用户的定义常量，再在 `buildCatalog()` 中按固定顺序组成数组：

```ts
const catalog = [CLAUDE_CODE, CODEX, PI, ANTIGRAVITY, GEMINI, OMP]
if (fakeAgentPath) catalog.push(fakeAgent(fakeAgentPath))
```

因此运行时可见的 Agent 列表就是这六个 Harness 的默认 Agent；`fake-agent` 只在主进程传入假 Agent 路径时追加，用于测试与开发工具。[catalog.ts:17-30](file://src/agent-host/catalog.ts#L17-L30) [catalog.ts:236-255](file://src/agent-host/catalog.ts#L236-L255)

目录同时定义共享类型与辅助函数，包括：

- `LaunchKind`：`package`、`binary`、`uvx`、`node-script`；
- `AgentProtocol`：`acp`、`acp-folders`、`claude-sdk`、`codex-app-server`、`pi-rpc` 五项；
- `AgentDefinition`：单条定义的完整字段；
- 辅助函数：`protocolOf`（缺省协议为 `acp`）、`carriesAgents`、`configFolders`、`packageDir`、`displayCommand` 等。

`catalog.ts` 在末尾再导出六个定义常量，因此调用方仍可「从列出它的目录读取定义」，无需直接深入 `agents/`。[catalog.ts:40-110](file://src/agent-host/catalog.ts#L40-L110) [catalog.ts:236-255](file://src/agent-host/catalog.ts#L236-L255)

### 六个受支持 Harness 的定义差异

| Harness | 协议 | 启动方式 | 关键特点 |
| --- | --- | --- | --- |
| Claude Code | `claude-sdk` | `@anthropic-ai/claude-agent-sdk` 作为包载入 Host | 只运行用户的 `claude` CLI；SDK 包由 Kettu 安装，带 `fromVendor` 与版本范围；支持配置目录变量、账号上报、MCP 延迟声明 |
| Codex | `codex-app-server` | `codex app-server` | 只运行用户自己的 `codex`；Kettu 不安装运行副本，但提供厂商安装路线；支持账号上报与 MCP 延迟声明 |
| Pi | `pi-rpc` | `pi --mode rpc` | 只运行用户自己的 `pi`；每会话独立进程；额度由模型服务商管理；支持工具网关 |
| Google Antigravity | `acp` | `agy acp` | 每会话独立进程，按会话目录启动；用 `--gemini-dir` 区分 Agent 配置；支持共享登录、Key 登录、终端登录与精确上下文读取 |
| Gemini CLI | `acp-folders` | `@google/gemini-cli --acp` | npm 包路线；要求 Node.js `>=22`；文件夹信任由独立进程处理；个人账号迁移到 Antigravity |
| OMP | `acp` | `omp acp` | 只运行用户自己的 `omp`；提供脚本与 Homebrew 安装路线；订阅窗口暂未支持 |

[catalog.ts:17-30](file://src/agent-host/catalog.ts#L17-L30) [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81) [codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56) [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34) [antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58) [gemini.ts:1-29](file://src/agent-host/agents/gemini.ts#L1-L29) [omp.ts:1-36](file://src/agent-host/agents/omp.ts#L1-L36)

### 驱动注册：五项协议到适配器

`drivers.ts` 维护一个 `DRIVERS` 表，把每个 `AgentProtocol` 映射到驱动实现：

- `acp` → `ACP_DRIVER`
- `acp-folders` → `ACP_FOLDERS_DRIVER`
- `claude-sdk` → `CLAUDE_SDK_DRIVER`
- `codex-app-server` → `CODEX_DRIVER`
- `pi-rpc` → `PI_DRIVER`

除固定映射外，还有两层选择逻辑：

1. `preferredProtocol`：当定义声明了首选协议及其已验证版本范围时，若版本落在范围内或清单 `preferred` 放行、未被 `fallback` 拦回、且此前在该版本上启动失败，则不采用首选协议，而是回退到定义声明的协议。
2. `protocolFor` / `driverOf`：在首选协议、覆盖项（测试用）与定义默认协议之间做出最终选择，并返回对应驱动。

`DriverOverrides` 允许测试替换某 Agent 的协议或某协议的驱动，而不改动生产注册表。[drivers.ts:14-62](file://src/agent-host/drivers.ts#L14-L62)

### 新增一个 Agent

「新增 Agent」在当前架构下有两种含义，二者路径不同：

1. **在已有 Harness 上新增一个 Agent**：只有仍支持多实例的 `claude-code`、`codex`、`antigravity` 可以这样做。新增记录写入设置的 `addedAgents`，其 id 形如 `<harness>~<slug>`；Host 会通过 `configVariable`（Claude Code、Codex）或 `configFlag`（Antigravity 的 `--gemini-dir`）给它一个独立配置目录。新增 Agent 的校验要求 Harness 属于 `MULTI_AGENT_HARNESSES`，否则 `isAgentId` 与 `withAddedAgent` 都会拒绝。[shared/agents.ts:90-160](file://src/shared/agents.ts#L90-L160) [settings-schema.ts:1870-1885](file://src/main/settings-schema.ts#L1870-L1885)

2. **新增一个 Harness**：需要同时完成三处改动：
   - 在 `src/agent-host/agents/` 新增定义模块，导出 `AgentDefinition`；
   - 在 `catalog.ts` 中导入该定义，加入 `buildCatalog()` 数组，并在末尾再导出；
   - 若复用现有协议，只需在定义中声明 `protocol`；若引入全新协议，则必须在 `AgentProtocol` 枚举中新增取值，并在 `drivers.ts` 的 `DRIVERS` 表中注册对应驱动。

新增 Harness 后，默认 Agent 的注册还受设置中的 `agents`、`addedAgents` 与 `HARNESS_IDS` 约束；面向用户的列表只包含当前受支持的 Harness。[catalog.ts:236-255](file://src/agent-host/catalog.ts#L236-L255) [drivers.ts:1-20](file://src/agent-host/drivers.ts#L1-L20) [shared/agents.ts:60-100](file://src/shared/agents.ts#L60-L100)

**Section sources**
- [catalog.ts:40-110](file://src/agent-host/catalog.ts#L40-L110)
- [catalog.ts:236-255](file://src/agent-host/catalog.ts#L236-L255)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [shared/agents.ts:90-160](file://src/shared/agents.ts#L90-L160)
- [settings-schema.ts:1870-1885](file://src/main/settings-schema.ts#L1870-L1885)

---

## 数据模型

### Agent 定义与启动方式

`AgentDefinition` 是整章的中心数据结构。下表列出关键字段及其作用：

| 字段 | 类型 | 作用 |
| --- | --- | --- |
| `id` | `HarnessId` | Harness 的唯一标识，同时决定其默认配置目录与安装目录 |
| `name` | `string` | 展示名称 |
| `registryId` | `string` | 在 ACP Registry 中的条目 id |
| `protocol` | `AgentProtocol?` | 协议，缺省为 `acp` |
| `preferred` | `PreferredProtocol?` | 首选协议与其已验证版本范围 |
| `launch` | `LaunchKind` | 启动方式 |
| `requiresNode` / `requiresUv` | `string?` | 所需 Node.js / uv 的最低版本 |
| `installs` | `BinaryInstalls?` | 厂商安装路径（Homebrew、脚本、WinGet、npm、归档） |
| `cli` | `AdapterCli?` | 用户本机 CLI 的适配描述 |
| `configVariable` / `configFlag` | 见定义 | 配置目录的迁移方式（变量或命令行标志） |
| `mcpConfig` | `{ project, listCommand? }?` | MCP 配置文件位置 |
| `modelNotes` | `ModelNote[]?` | 已知模型的排序、价格与适用场景备注 |
| `reportsAccount` | `boolean?` | 启动时是否上报账号状态 |
| `movedAccounts` | `MovedAccounts?` | 厂商把账号迁移到另一 Harness 时的提示与替代 |
| `limitsReason` | `LimitsReason?` | 订阅窗口不可用的原因 |
| `readsContext` / `contextEstimates` | `boolean?` | 上下文构成读取与 token 估算能力 |
| `toolGateway` / `defersMcpTools` | `boolean?` | MCP 工具的分层或延迟声明能力 |

`LaunchKind` 有四种形态：

- `package`：从 npm 安装到数据目录，用用户 Node.js 运行；可带 `perSession`、`library`、`fromVendor`、`minimum`、`updates`、`command`、`installedAt`。
- `binary`：直接运行某命令，可带 `perSession`、`sessionFlag`、`sessionArgs`。
- `uvx`：以 `uvx <package>==<version> <args>` 运行，首次使用时安装。
- `node-script`：用 Electron 自带 Node.js 运行脚本，无需机器上有 Node.js。

### 安装路径的四种形态

`BinaryInstalls` 描述厂商安装路径，覆盖四条主要路线：

| 路径 | 关键字段 | 说明 |
| --- | --- | --- |
| binary-install | `brew`、`brewCask`、`script`、`winget`、`npm`、`npmTag`、`ignoreScripts`、`order` | 走 Homebrew、安装脚本、WinGet 或 npm 全局安装在用户机器上 |
| archive-install | `archive`、`fromVendor?`、`minimum?` | 从 ACP Registry 或厂商发布列表下载发布归档，由 Kettu 解压 |
| uvx-install | `uvx.json` 记录、`uvxFetchArgs` | 由 uv 缓存，Kettu 只记录已获取的版本 |
| adapter-install | npm 安装到 `<userData>/agents`，`installed.json` | Kettu 自己的适配器副本，按版本目录隔离 |

`order` 可指定路由优先级，默认在归档存在时归档优先，随后是 macOS/Linux 的 Homebrew 与脚本，最后是 npm。[binary-install.ts:55-125](file://src/agent-host/binary-install.ts#L55-L125) [catalog.ts:40-110](file://src/agent-host/catalog.ts#L40-L110)

### Agent 与 Harness 的身份

`HarnessId` 同时包含当前受支持标识与已停用标识：`HARNESS_IDS` 只列出当前可用的 `claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp` 与开发用 `fake-agent`；`RETIRED_HARNESS_IDS` 保存历史 Harness。两者在读入路径上的区别是：

- `isHarnessId` 只接受当前 Harness，用于新建会话、新增 Agent 等新写入；
- `isStoredHarnessId` 还接受已停用 Harness，用于读取历史设置、研究记忆中的 Agent 归属与工具日志；
- `isStoredAgentId` 进一步接受历史上的新增 Agent id（例如 `deepseek~...`、`codebuddy~...`、`zcode~...`），但 `isAgentId` 只允许当前 Harness 且属于多实例 Harness 的新增 Agent。

因此已停用 Harness 的标识只用于读取历史数据，不能再用于新建会话或新增 Agent。[shared/agents.ts:1-160](file://src/shared/agents.ts#L1-L160) [settings-schema.ts:1615-1645](file://src/main/settings-schema.ts#L1615-L1645)

### 状态与账号模型

Host 通过 `AgentStatus` 把 Agent 的运行时状态提供给界面，关键字段包括：

- `id`、`harnessId`、`isDefault`、`registered`、`hidden`、`disabled`；
- `apiKey: { set, providers } | null`：是否已交给该 Harness API Key，以及是否由服务商库提供；
- `state`、`version`、`package`、`release`、`signIn`、`authMethods`、`canLogout`；
- `account: AgentAccount | null`：Agent 通过 `_auth/status_update` 上报的账号；
- `providers`、`modelProviders`、`balances`、`limits`、`limitsReason`；
- `movedAccounts`、`sharesSignIn`、`isolation`。

`AgentAccount` 的 `kind` 区分 `account`、`api_key`、`external`、`gateway`、`none`，并携带 `label`、`email`、`tier` 与 `signInEnds`。`PlanLimit` 描述订阅窗口、已用比例、重置时间与额外用量状态。[shared/agent-host.ts:264-362](file://src/shared/agent-host.ts#L264-L362) [shared/agent-host.ts:641-709](file://src/shared/agent-host.ts#L641-L709)

### 服务商绑定与默认来源

`AgentProvidersConfig` 按 Agent 持久化：

- `bindings: AgentProviderBinding[]`：每条绑定含 `providerId`、`mainModel`、可选的 `fastModel`、`subagentModel`、`contextWindow` 与终端配置直写开关；
- `defaultSelection: AgentDefaultProviderChoice | null`：新建会话默认使用官方账号，或某个已绑定服务商及其模型。

会话层还有 `SessionProviderTarget` 与 `PendingProviderSwitch`，用于在已开始会话中切换服务商并选择 `in-place`、`same-protocol` 或 `handoff` 衔接方式。[shared/agent-providers.ts:24-110](file://src/shared/agent-providers.ts#L24-L110)

### 协议与路由

静态模型服务商只使用三种上游协议：`anthropic`、`chat`、`responses`。当前 Harness 的原生支持映射是：

- `claude-code` → `anthropic`；
- `codex` → `responses`；
- `pi` → `anthropic`、`chat`、`responses`；
- 其他 Harness 未声明静态服务商协议。

`checkHarnessProviderCompatibility`、`resolveProviderRoute` 与 `PROTOCOL_CONVERSION_PREFERENCE` 用于在会话选择服务商时挑选原生协议或可转换的替代协议。[shared/agent-providers.ts:110-200](file://src/shared/agent-providers.ts#L110-L200) [shared/providers.ts:1-15](file://src/shared/providers.ts#L1-L15)

**Section sources**
- [catalog.ts:40-230](file://src/agent-host/catalog.ts#L40-L230)
- [shared/agents.ts:1-160](file://src/shared/agents.ts#L1-L160)
- [shared/agent-providers.ts:24-200](file://src/shared/agent-providers.ts#L24-L200)
- [shared/agent-host.ts:264-362](file://src/shared/agent-host.ts#L264-L362)
- [binary-install.ts:55-125](file://src/agent-host/binary-install.ts#L55-L125)

---

## 通信接口

Renderer 不直接运行命令；它通过 Host 方法触发操作，Host 再通过事件回传进度与错误。整体是一条「请求—进程—事件」的链路。

```mermaid
sequenceDiagram
    participant UI as "渲染进程界面"
    participant Host as "Host 方法"
    participant Cat as "目录 catalog"
    participant Inst as "安装器"
    participant Reg as "ACP Registry"
    participant Det as "CLI 检测"
    participant Prov as "服务商库"

    UI->>Host: agents.check / agents.installOffer
    Host->>Cat: 读取定义与 launch
    Host->>Det: 查找本机 CLI / 运行时安装
    Det-->>Host: 找到的路径与版本
    Host-->>UI: agent.status 与检测结果

    UI->>Host: agents.install
    Host->>Reg: 拉取 Registry 列表
    Host->>Cat: 选择匹配的发布
    Host->>Inst: 执行安装（下载+校验/解压 或 调厂商路线）
    Inst-->>Host: 进度输出
    Host-->>UI: 任务进度事件
    Inst-->>Host: 完成或失败
    Host-->>UI: 结果与错误事件

    UI->>Host: agents.authenticate / providers.syncModels
    Host->>Prov: 登录、拉取模型列表、读取额度
    Prov-->>Host: 账号与模型状态
    Host-->>UI: agent.status / providers.changed
```

**图的来源**
- [catalog.ts:530-620](file://src/agent-host/catalog.ts#L530-L620)
- [registry.ts:225-269](file://src/agent-host/registry.ts#L225-L269)
- [installed-cli.ts:1-30](file://src/agent-host/installed-cli.ts#L1-L30)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)

### Renderer 使用的 Host 方法

渲染进程通过 Host 按功能域调用方法：

- Agent 状态与检测：`agents.list`、`agents.environment`、`agents.check`、`agents.reloadEnvironment`、`agents.detectedPrograms`、`agents.details`；
- 安装与更新：`agents.installOffer`、`agents.install`、`agents.update`、`agents.updateCli`、`agents.cancelTask`、`agents.checkUpdates`；
- 登录：`agents.authenticate`、`agents.cancelSignIn`，以及 Host 回传的 `agents.signInLink`；
- 服务商库：`providers.list`、`providers.get`、`providers.presets`、`providers.create`、`providers.update`、`providers.setKey`、`providers.clearKey`、`providers.remove`、`providers.test`、`providers.refreshBalance`、`providers.syncModels`、`providers.applyModelSync`、`providers.discover`、`providers.import`；
- Agent 绑定：`agentProviders.listAll`、`agentProviders.get`、`agentProviders.setSelected`、`agentProviders.updateBinding`、`agentProviders.disconnect`、`agentProviders.setDefault`、`agentProviders.discover`、`agentProviders.import`。

以上方法在 Host 的 RPC 表中注册，界面侧由 `stores/agents.ts` 与设置页调用。[host.ts:7737-7769](file://src/agent-host/host.ts#L7737-L7769) [stores/agents.ts:110-170](file://src/renderer/src/stores/agents.ts#L110-L170)

### 事件回传

Host 通过事件让界面更新，而不让界面轮询命令输出：

- `agent.status`：单个 Agent 的状态变化，包括检测结果、安装/更新任务、账号与额度；
- `providers.changed`：服务商库变化；
- `agentProviders.changed`：某 Agent 的绑定或默认来源变化；
- 安装/更新任务的逐行输出由任务对象与设置页日志组件读取，失败以 `task.state === 'failed'` 与错误文本呈现。

界面把这些事件合并进 `byId`、`order`、`details` 与 `taskErrors`，因此设置页和新建会话菜单看到的是同一份 Agent 状态。[stores/agents.ts:100-180](file://src/renderer/src/stores/agents.ts#L100-L180) [harness-section.tsx:100-180](file://src/renderer/src/features/settings/harness-section.tsx#L100-L180)

### 检测

检测由 `installed-cli.ts` 与 `catalog.ts` 的 `detectAgent` 共同完成：

- 在本机 PATH 上查找用户 CLI（Claude Code 的 `claude`、Codex 的 `codex`、Antigravity 的 `agy`、Pi 的 `pi`、OMP 的 `omp`，以及 npm 包 Harness 的命令）；
- 解析为可无 shell 直接启动的文件，运行 `--version` 解析版本；
- 与最老可用版本、`updates` 范围、兼容清单规则比较；
- Windows 下展开最多 3 层 `.cmd` / `.bat` shim，得到可直接启动的 `.exe` / `.com` 或目标文件；
- 非 Windows 下额外查找 `~/.local/bin`、`~/.claude/local`、`~/.gemini/bin` 等厂商安装位置；
- 某些桌面 GUI 应用二进制会被拦截，避免直接启动图形程序。

检测结果以 `Detection` 表示：`available`、`not-installed`、`node-missing`、`node-outdated`，并附带 `reason` 说明不能运行的原因。[installed-cli.ts:420-595](file://src/agent-host/installed-cli.ts#L420-L595) [catalog.ts:535-590](file://src/agent-host/catalog.ts#L535-L590)

### 安装

安装请求进入 `binary-install.ts` 生成安装计划（`InstallPlan`），再按计划执行：

- 归档路线：由 `archive-install.ts` 下载到临时目录、校验 SHA-256、解压、定位程序、最后记录 `installed.json`；
- 厂商路线：通过 brew、脚本、WinGet 或 npm 执行；
- uvx 路线：通过 `uvx` 获取并记录版本；
- 适配器路线：`adapter-install.ts` 用 npm 安装到数据目录。

`installed-cli.ts` 负责事件之后的「用户偏好优先」判断：只有用户 CLI 版本满足范围且未被清单拦回时，才用它替代 Kettu 的副本。[binary-install.ts:125-300](file://src/agent-host/binary-install.ts#L125-L300) [archive-install.ts:1-140](file://src/agent-host/archive-install.ts#L1-L140)

### 登录与模型刷新

登录与模型刷新走服务商库 `providers/`。`ProviderLibraryService` 暴露 `list/get/presets/create/update/setKey/clearKey/remove/test/refreshBalance/syncModels/applyModelSync` 等方法；其中 `getSecretKey` 标注为「仅 Host 内部使用、绝不通过 RPC 暴露」。模型列表同步与连接测试由 `probe.ts` 提供，额度读取由 `balance.ts` 提供，且只对配置了 `balanceSpec` 的静态服务商生效。[providers/index.ts:24-49](file://src/agent-host/providers/index.ts#L24-L49) [providers/balance.ts:1-198](file://src/agent-host/providers/balance.ts#L1-L198)

**Section sources**
- [host.ts:7737-7769](file://src/agent-host/host.ts#L7737-L7769)
- [stores/agents.ts:100-180](file://src/renderer/src/stores/agents.ts#L100-L180)
- [installed-cli.ts:420-595](file://src/agent-host/installed-cli.ts#L420-L595)
- [binary-install.ts:125-300](file://src/agent-host/binary-install.ts#L125-L300)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)

---

## 存储与文件

Agent 接入涉及多类本地文件，全部存放在用户数据目录或工作区根目录，没有远端存储。

```mermaid
graph LR
    UserData["<userData>"]
    AgentsDir["agents/"]
    AdapterVer["<agentId>/<version>/installed.json"]
    ArchiveVer["<agentId>/<version>/installed.json（归档）"]
    Partial["<agentId>/.partial-*"]
    HarnessRoot["~/.kettu/harnesses/<agentId>/uvx.json"]
    Bundled["打包版本 harness-versions.json"]
    Settings["主机设置（agents / addedAgents）"]
    ProviderStore["服务商库与 Agent 绑定文件"]

    UserData --> AgentsDir
    AgentsDir --> AdapterVer
    AgentsDir --> ArchiveVer
    AgentsDir --> Partial
    HarnessRoot --> Bundled
    Settings --> AgentsDir
    ProviderStore --> Settings
```

**图的来源**
- [adapter-install.ts:1-30](file://src/agent-host/adapter-install.ts#L1-L30)
- [archive-install.ts:30-60](file://src/agent-host/archive-install.ts#L30-L60)
- [uvx-install.ts:1-40](file://src/agent-host/uvx-install.ts#L1-L40)
- [shared/agent-providers.ts:24-50](file://src/shared/agent-providers.ts#L24-L50)

### 版本安装目录与 `installed.json`

- 适配器（npm）与归档安装都把每个版本放在 `<userData>/agents/<agentId>/<version>/` 下。
- 一个版本是否「完整」由该目录中的 `installed.json` 决定，而不是目录本身；因此同一版本可以存在两份安装（例如带/不带 CLI）。
- 安装过程先写入带 `.partial-` 前缀的临时目录，成功后重命名；失败时临时目录可被清理，从而保证「版本目录要么完整，要么不存在」。
- `listInstalled` 按版本、再按安装时间排序（新版本优先），`compareInstalls` 定义该排序。

### 归档安装的原子性

`archive-install.ts` 的设计目标是原子：下载到 partial 目录、边写盘边计算 SHA-256、解压、按 Registry 指定的 `cmd` 定位程序（`programPath` 会拒绝绝对路径或逃逸出目录的路径）、最后才写记录。Registry 归档可能是 `.zip`、`.tar.gz`、`.tar.bz2`，也可能是裸可执行文件；因此使用运行时加载的 `decompress`，而不依赖系统 `tar`。[archive-install.ts:60-140](file://src/agent-host/archive-install.ts#L60-L140)

### uvx 版本记录

uvx 路线不复制包，而是让 uv 缓存；Kettu 只在 `~/.kettu/harnesses/<agentId>/uvx.json` 记录「已获取的版本」。记录写入同样是「先写临时文件再 rename」，保证整份或不存在。`uvxFetchArgs` 用 `--from <pkg>==<version> python --version` 先让 uv 拉取，从而避免记录一个 uv 无法获取的版本。[uvx-install.ts:1-53](file://src/agent-host/uvx-install.ts#L1-L53)

### 配置目录与设置

- 默认 Agent 的配置目录由 `agents[harnessId].configDir` 管理；新增 Agent 的配置目录由 `addedAgents[].configDir` 管理。
- Claude Code 与 Codex 使用 `configVariable` 把配置目录移到 Agent 自己的文件夹；Antigravity 使用 `configFlag`（`--gemini-dir`），因此多个 Antigravity Agent 可以并存。
- `configFolders` 只返回真正有独立配置目录的 Agent；默认 Agent 没有配置目录时继续使用 Harness 的默认位置。
- `addedAgents` 的 id 必须是 `<harness>~<slug>`，且 Harness 必须属于 `MULTI_AGENT_HARNESSES`；删除 Agent 不会删除其安装或外部配置。

[settings-schema.ts:1870-2009](file://src/main/settings-schema.ts#L1870-L2009) [catalog.ts:236-275](file://src/agent-host/catalog.ts#L236-L275)

### 打包版本清单

`harness-versions.json` 随应用打包，包含三部分：

- `registry`：Registry 列表快照；
- `kettu`：Kettu 自持版本（按 Harness id），归档型 Harness 还包含各平台的 `archives`；
- `manifest`：兼容清单的签名信封。

`parseBundled` 会校验并只保留合法条目，`BUNDLED` 即本构建打包的版本。[harness-versions.ts:40-115](file://src/agent-host/harness-versions.ts#L40-L115)

**Section sources**
- [adapter-install.ts:1-150](file://src/agent-host/adapter-install.ts#L1-L150)
- [archive-install.ts:30-140](file://src/agent-host/archive-install.ts#L30-L140)
- [uvx-install.ts:1-53](file://src/agent-host/uvx-install.ts#L1-L53)
- [harness-versions.ts:40-115](file://src/agent-host/harness-versions.ts#L40-L115)
- [settings-schema.ts:1870-2009](file://src/main/settings-schema.ts#L1870-L2009)

---

## 安全、错误与恢复

### ACP Registry 的字段白名单与稳定版本约束

`registry.ts` 只读取 Registry 允许的字段，且对关键值做严格校验：

- **列表大小上限**：列表应在 100 KB 量级，超过 `MAX_BYTES`（4 MB）直接判定不是列表；`readLimited` 边读边计数，超限即取消。
- **稳定版本号**：`STABLE_VERSION` 要求 `x.y.z` 的纯数字三段版本；因为该版本会进入安装目录名并触及 uvx 命令行，其他形式一律拒绝。
- **包名格式**：uvx 用 `UVX_PACKAGE`（支持 `==` 或 `@`），npm 用 `NPM_PACKAGE`（支持 scope 与 `@version`）；包名不匹配定义中的包名即拒绝。
- **HTTPS 强制**：归档下载地址必须是 `https:`。
- **SHA-256 校验**：`SHA256` 要求 64 位十六进制；缺少哈希时，除非显式允许 `unhashed`，否则拒绝。归档安装会在下载过程中计算哈希并与期望值比对。
- **归档类型识别**：`ARCHIVE_FILE` 识别 `.zip`、`.tar.gz`、`.tgz`、`.tar.bz2`、`.tbz2`；其余视为裸可执行文件（`bare`）。

`listingEntries` 会把列表裁剪为只含 `id`、`version`、`distribution` 的形态，落盘供离线启动使用。[registry.ts:14-60](file://src/agent-host/registry.ts#L14-L60) [registry.ts:60-190](file://src/agent-host/registry.ts#L60-L190)

### 兼容清单的签名与规则校验

`harness-manifest.ts` 的清单是「服务签名」的信封：`payload`（base64url 的 JSON）与 `signature`（Ed25519 签名）。校验流程：

1. 信封结构与长度上限（`MAX_PAYLOAD`）合法；
2. 在 `MANIFEST_KEYS`（当前与下一把公钥，允许轮换）之一下验签通过；
3. JSON 文档解析成功；
4. `sequence` 为安全正整数且不低于调用方要求的最小序列；
5. 每条规则字段类型合法，未知字段被丢弃。

规则字段包括 `supported`、`recommended`、`broken`、`fallback`、`preferred` 与 `sha256`。若某 Harness 的任一规则解析失败，该 Harness 整体被丢弃，避免半可靠的规则生效。[harness-manifest.ts:1-200](file://src/agent-host/harness-manifest.ts#L1-L200)

### 安装路径与可执行文件路径校验

- `programPath` 保证归档内定位的程序位于解压目录内，拒绝绝对路径、空相对路径或 `..` 逃逸；`binEntry` 对 npm 包的入口也做同样的「必须在包目录内」校验。
- Windows 上，`startable` 与 `shimTarget` 只展开常规 shim（限制大小 `SHIM_LIMIT`，最多 3 层，防止环）；含自定义 `SET` 赋值的包装脚本不会被误拆解。
- 检测阶段会识别桌面 GUI 应用二进制并拒绝直接启动；某些厂商提供内置 CLI 时再从桌面安装目录推导入口。

[archive-install.ts:80-105](file://src/agent-host/archive-install.ts#L80-L105) [installed-cli.ts:150-360](file://src/agent-host/installed-cli.ts#L150-L360) [adapter-install.ts:65-110](file://src/agent-host/adapter-install.ts#L65-L110)

### Key 脱敏与日志 redact

- API Key 表单只接受「单个、非空、无空白」的令牌（上限 4096 字符），并拒绝在同一表单里同时填写 `baseUrl` / `model`；服务商地址与模型应通过服务商配置管理。
- 服务商库把密钥保存在内部，`getSecretKey` 明确标注「仅 Host 内部使用、绝不通过 RPC 暴露」，因此界面侧只看到「是否已设置」，看不到明文。
- 子进程输出经由 `TextRing` 环形缓冲区留存，配合 Host 事件回传，避免把完整密钥或大段输出直接暴露在界面。
- 额度请求与错误信息通过 `createRedactor` 对密钥做 redact，再截断到有限长度。

[api-key.ts:1-30](file://src/agent-host/api-key.ts#L1-L30) [providers/index.ts:24-49](file://src/agent-host/providers/index.ts#L24-L49) [providers/balance.ts:160-198](file://src/agent-host/providers/balance.ts#L160-L198)

### 网络与代理

Registry 与归档下载都通过代理感知的 fetch（`proxyFetch`）发起，沿用 Agent 环境的代理变量，与 npm 行为一致。`agent-updates.ts` 通过用户的 npm 查询最新版本，因此 `.npmrc`、镜像源与代理设置同样生效；离线类错误码（`ENOTFOUND`、`EAI_AGAIN`、`ECONNREFUSED` 等）会被识别为「离线」并给出可读提示。[agent-updates.ts:25-110](file://src/agent-host/agent-updates.ts#L25-L110) [registry.ts:225-269](file://src/agent-host/registry.ts#L225-L269)

### 失败与恢复

- 安装失败不会留下半成品：partial 目录与「整份或不存在」的记录写入保证可重试。
- 启动时若首选协议在某版本上失败过，`preferredProtocol` 不会再次选择它，而是回退到定义协议；清单拦回的版本也不会被选中。
- 旧版本会保留一份作为回退（`removeStaleInstalls` 保留「上一个」）。
- 已停用的 Harness 不会被重新检测为可启动 Agent；其历史记录仍然可读。

[drivers.ts:30-58](file://src/agent-host/drivers.ts#L30-L58) [archive-install.ts:60-140](file://src/agent-host/archive-install.ts#L60-L140) [shared/agents.ts:100-130](file://src/shared/agents.ts#L100-L130)

**Section sources**
- [registry.ts:14-190](file://src/agent-host/registry.ts#L14-L190)
- [harness-manifest.ts:1-200](file://src/agent-host/harness-manifest.ts#L1-L200)
- [installed-cli.ts:150-360](file://src/agent-host/installed-cli.ts#L150-L360)
- [api-key.ts:1-30](file://src/agent-host/api-key.ts#L1-L30)
- [agent-updates.ts:25-110](file://src/agent-host/agent-updates.ts#L25-L110)
- [drivers.ts:30-58](file://src/agent-host/drivers.ts#L30-L58)

---

## 账号、模型与许可策略

### API Key、登录、模型列表、订阅与额度

账号能力分为两条主线，二者最终都汇入 `shared/agent-providers.ts` 与服务商库：

1. **Harness 官方账号登录**：在设置页或安装窗口发起，登录成功后 Host 上报账号状态（`reportsAccount`），并读取订阅窗口与账号身份。Claude Code、Codex、Google Antigravity 都会上报账号；Antigravity 还支持 Google 与 Gemini Enterprise 的终端登录，以及 `gemini-api-key` 方式的 Key 登录。
2. **静态模型服务商**：用户可以在服务商库创建、导入或从本机配置发现服务商，设置 API Key、协议端点与默认模型；Host 通过 `providers.syncModels` 拉取模型列表，通过 `providers.test` 测试连接，通过 `providers.refreshBalance` 读取支持余额接口的服务商额度。

服务商绑定按 Agent 保存在 `AgentProvidersConfig.bindings`，新建会话默认来源保存在 `defaultSelection`。渲染进程只调用 `providers.setKey` / `providers.clearKey` 等方法，明文密钥不会通过 RPC 返回；`AgentStatus.apiKey` 只表示「是否已设置」，供界面展示与判断。[shared/agent-providers.ts:24-110](file://src/shared/agent-providers.ts#L24-L110) [providers/index.ts:24-49](file://src/agent-host/providers/index.ts#L24-L49) [providers/agent-validate.ts:1-200](file://src/agent-host/providers/agent-validate.ts#L1-L200)

### 订阅与额度状态

订阅窗口来自 Harness 自己上报的账号状态，而不是静态服务商：

- `AgentStatus.limits` 是订阅窗口列表，包含窗口类型、已用比例、重置时间与状态；
- `AgentStatus.limitsReason` 说明为何没有窗口，例如 `vendor-disallows`、`model-provider-managed`、`not-yet-supported`；
- `AgentAccount.tier` 与 `signInEnds` 描述套餐等级与登录有效期；
- `AgentStatus.resets` 与 `resetsError` 描述 Codex 的重置额度。

服务商库的余额读取只对配置了 `balanceSpec` 的静态服务商生效，且 `isLocal` 或没有 API Key 时直接返回 `null`；它不是 Harness 官方账号额度的替代来源。[shared/agent-host.ts:281-362](file://src/shared/agent-host.ts#L281-L362) [providers/balance.ts:1-198](file://src/agent-host/providers/balance.ts#L1-L198)

### Harness 与模型协议

每个 Harness 能直连哪些静态服务商协议由 `HARNESS_SUPPORTED_PROTOCOLS` 决定。当前有效映射是：

| Harness | 原生协议 |
| --- | --- |
| `claude-code` | `anthropic` |
| `codex` | `responses` |
| `pi` | `anthropic`、`chat`、`responses` |

没有声明的 Harness 仍可使用官方账号，但不能绑定静态模型服务商。选择服务商时，`checkHarnessProviderCompatibility` 会给出兼容协议；不兼容时可由 `PROTOCOL_CONVERSION_PREFERENCE` 选择可转换的替代协议，或在已开始会话中按 `in-place`、`same-protocol`、`handoff` 衔接。[shared/agent-providers.ts:110-190](file://src/shared/agent-providers.ts#L110-L190)

### 「用户本机 CLI」与「运行时安装」两种策略

同一个 Harness 可能有两种来源，二者在许可与分发上策略不同：

| 维度 | 用户本机 CLI | 运行时安装（Kettu 自己的副本） |
| --- | --- | --- |
| 来源 | 用户在系统上自行安装的 CLI / 官方脚本安装 | Kettu 从 npm、uvx 或发布归档安装到数据目录 |
| 检测 | `installed-cli.ts` 在 PATH 与厂商安装位置查找、解析、读版本 | 读取 `installed.json` / `uvx.json` 记录 |
| 版本判断 | 与最老可用版本、`updates` 范围及清单规则比对 | 由 `harness-versions.ts` 选择目标版本并按清单校验 |
| 许可与分发 | 遵循用户与厂商之间的许可；Kettu 不重新分发 | Kettu 按 Registry/清单分发并按官方来源安装 |
| 回退 | 版本不满足时提示安装或升级 | 保留上一版本作为回退 |

当前六个 Harness 的具体策略并不相同：

- Claude Code 的 SDK 由 Kettu 安装到数据目录，但只运行用户自己的 `claude` CLI；
- Codex、Pi、OMP 只运行用户自己的程序，Kettu 提供安装路线但不保留运行副本；
- Gemini CLI 由 Kettu 以 npm 包安装并运行，要求本机 Node.js；
- Antigravity 只运行用户自己的 `agy`，Kettu 提供官方脚本或清单更新路线。

定义中的 `launch.command`、`installedAt`、`cli` 等字段正是「优先使用用户本机 CLI、条件满足时替代 Kettu 自带副本」的判定依据：只有当用户 CLI 版本落在 `updates` 范围内、不低于 `minimum`，且兼容清单未拦回时，才以其运行。[catalog.ts:40-130](file://src/agent-host/catalog.ts#L40-L130) [harness-versions.ts:115-170](file://src/agent-host/harness-versions.ts#L115-L170) [installed-cli.ts:280-360](file://src/agent-host/installed-cli.ts#L280-L360)

**Section sources**
- [shared/agent-providers.ts:24-200](file://src/shared/agent-providers.ts#L24-L200)
- [shared/agent-host.ts:264-362](file://src/shared/agent-host.ts#L264-L362)
- [providers/index.ts:24-49](file://src/agent-host/providers/index.ts#L24-L49)
- [providers/balance.ts:1-198](file://src/agent-host/providers/balance.ts#L1-L198)
- [catalog.ts:40-130](file://src/agent-host/catalog.ts#L40-L130)
- [harness-versions.ts:115-170](file://src/agent-host/harness-versions.ts#L115-L170)

---

## 测试与排障

### 常见问题与排查要点

| 现象 | 可能原因 | 排查与恢复 |
| --- | --- | --- |
| 检测不到 CLI | 未安装、PATH 未包含厂商安装目录、Windows shim 无法展开、命中的是桌面 GUI 二进制而被拦截 | 在 Harnesses 页重新检测；确认 `~/.local/bin`、`~/.claude/local`、`~/.gemini/bin` 等目录；查看检测日志中的解析路径；必要时在设置中手动选择程序 |
| Harness 版本不满足 | 版本低于 `minimum`，或命中清单 `broken`，或不在 `supported` 范围 | 在安装窗口升级到推荐版本；查看清单规则；必要时回退上一版本 |
| 下载 403 / 校验失败 | Registry 拒绝、代理拦截、归档 SHA-256 不匹配、下载地址非 HTTPS | 检查代理与网络；确认 Registry 地址可达；校验失败时不要绕过哈希；重试安装 |
| 登录过期 | 官方账号令牌过期、账号迁移到另一 Harness | 重新登录；若提示账号已迁移（例如 Gemini CLI 个人账号迁移到 Antigravity），按引导到新 Harness 登录 |
| 代理导致网络失败 | 代理变量缺失/错误，npm 与 fetch 走不同代理配置 | 统一 Agent 环境的代理变量；确认 npm 镜像与 `.npmrc`；离线错误会显示为「离线」 |
| 首选协议不生效 | 版本超出 `checked`、被清单 `fallback`/`broken` 拦回、或该版本启动曾失败 | 查看协议选择日志；升级版本；回退到定义协议仍可正常打开会话 |
| 新增 Agent 不可用 | Harness 不属于 `claude-code`、`codex`、`antigravity`，或 Agent id 不是 `<harness>~<slug>` | 只在支持多实例的 Harness 上新增；检查设置中的 `addedAgents` 与配置目录是否冲突 |
| 历史记录中的 Agent 无法新建会话 | 该 Harness 已停用，标识只用于历史读取 | 不要用历史标识新建会话；如需继续使用，选择当前受支持的 Harness 或迁移到其替代 Harness |

### 测试覆盖

仓库为 Agent 接入提供了针对目录、驱动、安装与兼容清单的单元测试。关键测试文件包括：

- `agents.test.ts`：覆盖 Agent 目录、定义行为、检测与启动选择；
- `harness-manifest.test.ts`：覆盖清单验签、规则解析、可用性与首选协议回退；
- `providers/agent-validate.test.ts` 与 `providers/manager.test.ts`：覆盖 Agent 服务商绑定、默认来源与服务商管理；
- `providers/providers.test.ts`、`providers/adapters.test.ts`、`providers/balance.test.ts`：覆盖服务商库、协议适配与额度读取。

测试通过 `DriverOverrides` 替换协议或驱动，并使用假 Agent（`fakeAgent`）在隔离环境中验证会话打开、协议回退与安装记录，从而避免依赖真实网络与真实 CLI。[agents.test.ts](file://src/agent-host/agents.test.ts) [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts) [drivers.ts:22-34](file://src/agent-host/drivers.ts#L22-L34) [catalog.ts:240-250](file://src/agent-host/catalog.ts#L240-L250)

**Section sources**
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [drivers.ts:22-34](file://src/agent-host/drivers.ts#L22-L34)
- [catalog.ts:240-250](file://src/agent-host/catalog.ts#L240-L250)

---

## 契约文件、实现文件与关键测试文件

下表汇总本章涉及的三类文件，便于在阅读与维护时快速定位：

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [shared/agents.ts](file://src/shared/agents.ts) | [catalog.ts](file://src/agent-host/catalog.ts) | [agents.test.ts](file://src/agent-host/agents.test.ts) |
| [shared/agent-providers.ts](file://src/shared/agent-providers.ts) | [drivers.ts](file://src/agent-host/drivers.ts) | [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts) |
| [shared/providers.ts](file://src/shared/providers.ts) | [registry.ts](file://src/agent-host/registry.ts) | [providers/agent-validate.test.ts](file://src/agent-host/providers/agent-validate.test.ts) |
| [shared/agent-host.ts](file://src/shared/agent-host.ts) | [harness-manifest.ts](file://src/agent-host/harness-manifest.ts) | [providers/manager.test.ts](file://src/agent-host/providers/manager.test.ts) |
| [harness-versions.json](file://src/agent-host/harness-versions.json) | [harness-versions.ts](file://src/agent-host/harness-versions.ts) | [providers/providers.test.ts](file://src/agent-host/providers/providers.test.ts) |
| — | [installed-cli.ts](file://src/agent-host/installed-cli.ts) | — |
| — | [agent-updates.ts](file://src/agent-host/agent-updates.ts) | — |
| — | [binary-install.ts](file://src/agent-host/binary-install.ts) | — |
| — | [archive-install.ts](file://src/agent-host/archive-install.ts) | — |
| — | [adapter-install.ts](file://src/agent-host/adapter-install.ts) | — |
| — | [uvx-install.ts](file://src/agent-host/uvx-install.ts) | — |
| — | [providers/index.ts](file://src/agent-host/providers/index.ts) | — |
| — | [providers/balance.ts](file://src/agent-host/providers/balance.ts) | — |
| — | [agents/ 六个定义模块](file://src/agent-host/agents) | — |

> 说明：Agent 档案、交易预案、研究论点与研究摘要等均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务；涉及研究输出不构成投资建议。

**Section sources**
- [shared/agents.ts:1-160](file://src/shared/agents.ts#L1-L160)
- [shared/agent-providers.ts:1-200](file://src/shared/agent-providers.ts#L1-L200)
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [harness-versions.json](file://src/agent-host/harness-versions.json)