# Agent 目录与定义模型

<cite>
**本文档引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [fake-agent.ts](file://src/agent-host/agents/fake-agent.ts)
- [antigravity.ts](file://src/agent-host/agents/antigravity.ts)
- [codex.ts](file://src/agent-host/agents/codex.ts)
- [opencode.ts](file://src/agent-host/agents/opencode.ts)
- [cline.ts](file://src/agent-host/agents/cline.ts)
- [deepseek.ts](file://src/agent-host/agents/deepseek.ts)
- [pi.ts](file://src/agent-host/agents/pi.ts)
- [zcode.ts](file://src/agent-host/agents/zcode.ts)
- [gemini.ts](file://src/agent-host/agents/gemini.ts)
- [qwen.ts](file://src/agent-host/agents/qwen.ts)
- [kilo.ts](file://src/agent-host/agents/kilo.ts)
- [minion.ts](file://src/agent-host/agents/minion.ts)
- [fast-agent.ts](file://src/agent-host/agents/fast-agent.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [host.ts](file://src/agent-host/host.ts)
- [start.ts](file://src/agent-host/start.ts)
- [agent-host.ts](file://src/main/agent-host.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [agents.ts](file://src/agent-host/agents.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness.ts](file://src/agent-host/testing/harness.ts)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [main.ts](file://tools/fake-agent/main.ts)
- [settings.ts](file://src/shared/settings.ts)
- [thread.ts](file://src/shared/thread.ts)
- [host-control.ts](file://src/shared/host-control.ts)
- [shell-env.ts](file://src/agent-host/shell-env.ts)
</cite>

## 目录
1. [引言](#引言)
2. [三者定位：Agent、Harness、Driver](#三者定位agentharnessdriver)
3. [目录装配：从 50 个模块到一个注册表](#目录装配从-50-个模块到一个注册表)
4. [AgentDefinition 字段逐项参考](#agentdefinition-字段逐项参考)
5. [LaunchKind 的四种形态](#launchkind-的四种形态)
6. [AgentProtocol 与 preferredProtocol](#agentprotocol-与-preferredprotocol)
7. [catalog 的辅助能力](#catalog-的辅助能力)
8. [最小模板与 fake-agent 全貌](#最小模板与-fake-agent-全貌)
9. [测试、排障与新增 Agent 清单](#测试排障与新增-agent-清单)
10. [边界说明：本章不含安装逻辑](#边界说明本章不含安装逻辑)
11. [结论](#结论)

## 引言

`src/agent-host/catalog.ts` 是 Kettu 内置 Agent 的「户籍册」。它做三件事：

1. 定义每个内置 Agent 共同遵守的类型：`AgentDefinition`、`LaunchKind`、`AgentProtocol`、`PreferredProtocol`、`ModelNote`；
2. 用大约 50 个 `src/agent-host/agents/*.ts` 模块，每个模块导出一个 `AgentDefinition` 常量，再由 `catalog.ts` 统一 import、re-export，并通过 `buildCatalog(fakeAgentPath)` 组装成一个有序数组；
3. 提供一组纯函数，把定义翻译成「怎么启动、配置目录在哪、如何显示命令、模型注记怎么匹配」等可供检测与启动复用的信息。

需要先建立的关键认识是：**catalog 只做声明与描述，不执行安装**。安装产物、进程、检测状态由 `agents.ts`、`adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts` 等模块负责，这些内容属于兄弟章节。本章聚焦「定义长什么样、目录怎么组织、字段各自表达什么」。

本章所有涉及研究输出的内容仅为软件行为说明，不构成投资建议。

## 三者定位：Agent、Harness、Driver

对初学者来说，最容易混淆的是三个词。可以用一句话区分：

- **Harness**：厂商提供的那个程序或 SDK，例如 Claude Code、Codex、Gemini CLI。它有自己的版本、安装方式和账号体系。
- **Agent**：Kettu 目录里的一个条目，即一份 `AgentDefinition`。它描述「用哪个 Harness、以什么协议、怎么启动、如何安装提示」。一个 Harness 通常对应一个默认 Agent；通过 `addedAgents` 还可以在同一 Harness 下增加多个带独立配置目录的 Agent 实例。
- **Driver**：真正负责「说话」的协议适配层。`AgentDefinition.protocol` 决定用哪个 Driver，例如 `claude-sdk`、`codex-app-server`、`acp`。Driver 的实现与选择逻辑在 `drivers.ts`，本章只说明接口关系。

```mermaid
flowchart LR
    subgraph Vendor["厂商侧"]
        H["Harness<br/>例如 Claude Code、Codex、Gemini CLI"]
    end
    subgraph Kettu["Kettu 侧"]
        D["AgentDefinition<br/>catalog.ts 中的声明"]
        A["Agent 实例<br/>默认 Agent 或 addedAgents"]
        R["Driver<br/>按 AgentProtocol 选择"]
    end
    H -->|"被描述"| D
    D -->|"实例化"| A
    A -->|"protocol 字段"| R
    R -->|"ACP / SDK / Server / RPC"| H
```

**图表来源**
- [catalog.ts:144-171](file://src/agent-host/catalog.ts#L144-L171)
- [catalog.ts:172-270](file://src/agent-host/catalog.ts#L172-L270)
- [drivers.ts:1-60](file://src/agent-host/drivers.ts#L1-L60)
- [agents.ts:1-4](file://src/agent-host/agents.ts#L1-L4)
- [thread.ts](file://src/shared/thread.ts)

`agents.ts` 开头明确写到：一个 Harness 的检测、安装与更新由其默认 Agent 和「带独立文件夹的 added Agents」共享。这正是理解 `AgentDefinition.id` 与 `AgentDefinition.registryId` 为何分开的前提。

## 目录装配：从 50 个模块到一个注册表

### 三个阶段

`catalog.ts` 的装配可以拆成三个阶段。

**阶段一：逐个 import。** 文件头部从 `./agents/*` 导入 50 个符号，包括 49 个内置 Agent 常量和 1 个 `fakeAgent` 工厂函数。导入顺序按字母排列，便于查找，但**这个顺序不是最终展示顺序**。

**阶段二：统一 re-export。** `catalog.ts` 把上述符号再次导出，注释说明目的是「让定义仍然从列出它的目录中被读取」。因此调用方既可以 `from './agents/claude-code'` 直接取，也可以 `from './catalog'` 取，后者让「目录就是唯一入口」这一语义更清晰。

**阶段三：`buildCatalog` 组装。** `buildCatalog(fakeAgentPath)` 显式列出一个 49 项的数组，顺序即界面呈现顺序：先放最常用的默认 Agent（Claude Code、Codex、OpenCode、Pi、DeepSeek……），再依次排列其余 Agent。最后，仅当 `fakeAgentPath` 非空时，才把 `fakeAgent(fakeAgentPath)` 追加到数组末尾。

```mermaid
flowchart TD
    M["agents/*.ts<br/>49 个内置常量 + 1 个 fakeAgent 工厂"] --> I["catalog.ts 顶部 import"]
    I --> E["统一 re-export 块"]
    I --> B["buildCatalog(fakeAgentPath)"]
    B --> O["有序数组<br/>默认 Agent 在前"]
    F{"fakeAgentPath 非空?"} -->|"是"| P["push fakeAgent(path)"]
    F -->|"否"| N["仅 49 个内置 Agent"]
    O --> F
    P --> R["返回 AgentDefinition[]"]
    N --> R
    R --> H["host.ts 构造 AgentManager"]
```

**图表来源**
- [catalog.ts:20-70](file://src/agent-host/catalog.ts#L20-L70)
- [catalog.ts:306-418](file://src/agent-host/catalog.ts#L306-L418)
- [host.ts:1000-1003](file://src/agent-host/host.ts#L1000-L1003)

### 50 个模块与 49 个内置条目的对应关系

下表按 `buildCatalog` 中的实际顺序列出。`agents/` 目录共有 50 个文件，其中 `fake-agent.ts` 导出的是工厂函数而非固定常量，因此默认注册表是 49 项。

| 序号 | 常量 | 模块 | 备注 |
|---|---|---|---|
| 1 | `CLAUDE_CODE` | `agents/claude-code` | 默认列表首位，`claude-sdk` |
| 2 | `CODEX` | `agents/codex` | `codex-app-server` |
| 3 | `OPENCODE` | `agents/opencode` | 首选 `opencode-server` |
| 4 | `PI` | `agents/pi` | `pi-rpc` |
| 5 | `DEEPSEEK` | `agents/deepseek` | `dsh-sdk` |
| 6 | `AUGGIE` | `agents/auggie` | ACP |
| 7 | `CODEBUDDY` | `agents/codebuddy` | ACP |
| 8 | `DEEPAGENTS` | `agents/deepagents` | ACP |
| 9 | `DIMCODE` | `agents/dimcode` | ACP |
| 10 | `DIRAC` | `agents/dirac` | ACP |
| 11 | `GLM` | `agents/glm` | ACP |
| 12 | `NOVA` | `agents/nova` | ACP |
| 13 | `QODER` | `agents/qoder` | ACP |
| 14 | `QODER_CN` | `agents/qoder-cn` | 国内版 |
| 15 | `SIGIT` | `agents/sigit` | ACP |
| 16 | `AGORAGENTIC` | `agents/agoragentic` | ACP |
| 17 | `AUTOHAND` | `agents/autohand` | ACP |
| 18 | `ANTIGRAVITY` | `agents/antigravity` | 含 `configFlag` |
| 19 | `GEMINI` | `agents/gemini` | `acp-folders` |
| 20 | `COPILOT` | `agents/copilot` | ACP |
| 21 | `QWEN` | `agents/qwen` | `acp-folders` |
| 22 | `GROK` | `agents/grok` | ACP |
| 23 | `CLINE` | `agents/cline` | 首选 `cline-sdk` |
| 24 | `DROID` | `agents/droid` | ACP |
| 25 | `BOB` | `agents/bob` | ACP |
| 26 | `MINIMAX` | `agents/minimax` | ACP |
| 27 | `CURSOR` | `agents/cursor` | ACP |
| 28 | `KIMI` | `agents/kimi` | ACP |
| 29 | `AMP` | `agents/amp` | ACP |
| 30 | `GOOSE` | `agents/goose` | ACP |
| 31 | `KILO` | `agents/kilo` | `acp-folders` |
| 32 | `OMP` | `agents/omp` | ACP |
| 33 | `HERMES` | `agents/hermes` | ACP |
| 34 | `MUSE` | `agents/muse` | ACP |
| 35 | `CODEWHALE` | `agents/codewhale` | ACP |
| 36 | `HARN` | `agents/harn` | ACP |
| 37 | `KIMCHI` | `agents/kimchi` | ACP |
| 38 | `DEVIN` | `agents/devin` | ACP |
| 39 | `CORTEX_CODE` | `agents/cortex-code` | ACP |
| 40 | `CORUST_AGENT` | `agents/corust-agent` | ACP |
| 41 | `CROW_CLI` | `agents/crow-cli` | ACP |
| 42 | `JUNIE` | `agents/junie` | ACP |
| 43 | `MISTRAL_VIBE` | `agents/mistral-vibe` | ACP |
| 44 | `POOLSIDE` | `agents/poolside` | ACP |
| 45 | `STAKPAK` | `agents/stakpak` | ACP |
| 46 | `VTCODE` | `agents/vtcode` | ACP |
| 47 | `FAST_AGENT` | `agents/fast-agent` | `uvx`，需 uv |
| 48 | `MINION` | `agents/minion` | `uvx` |
| 49 | `ZCODE` | `agents/zcode` | `zcode-cli` |
| 50（条件） | `fakeAgent` | `agents/fake-agent` | 仅传入脚本路径时注入 |

**章节来源**
- [catalog.ts:20-70](file://src/agent-host/catalog.ts#L20-L70)
- [catalog.ts:306-418](file://src/agent-host/catalog.ts#L306-L418)

### fakeAgent 的注入条件

`fakeAgent` 与其它条目有本质区别：它不是常量，而是一个接收脚本路径、返回 `AgentDefinition` 的函数。这样它才能指向运行时的真实脚本文件。

注入条件取决于 `main` 进程传给 agent-host 的 `fakeAgentPath`：

- `src/main/agent-host.ts` 在初始化消息中构造该字段：打包态读取环境变量 `KETTU_FAKE_AGENT`，开发态默认指向仓库中的 `tools/fake-agent/main.ts`；
- `src/agent-host/start.ts` 把初始化消息里的 `fakeAgentPath` 转交给 Host；
- `host.ts` 调用 `buildCatalog(options.fakeAgentPath)`；
- 测试夹具 `testing/harness.ts` 也使用 `FAKE_AGENT_MAIN` 作为该路径。

因此，正式发布且未设置环境变量时，catalog 中没有 fake agent；开发与端到端测试时，最后一个条目是 Fake agent。`tools/fake-agent/` 下的一组脚本（`main.ts`、`agent.ts`、`turn.ts`、`scenarios.ts` 等）就是它模拟 ACP 行为的实现。

```mermaid
sequenceDiagram
    participant Main as "main 进程"
    participant Host as "agent-host host.ts"
    participant Catalog as "catalog.ts"
    participant Manager as "AgentManager agents.ts"
    Main->>Host: "host:init 携带 fakeAgentPath"
    Host->>Catalog: "buildCatalog(fakeAgentPath)"
    Catalog-->>Host: "AgentDefinition[]"
    Host->>Host: "configFolders(catalog, settings)"
    Host->>Manager: "构造时传入 catalog"
    Manager->>Manager: "按需 detectAll / check"
```

**图表来源**
- [agent-host.ts:455-462](file://src/main/agent-host.ts#L455-L462)
- [start.ts:55-62](file://src/agent-host/start.ts#L55-L62)
- [host.ts:995-1010](file://src/agent-host/host.ts#L995-L1010)
- [harness.ts:365-372](file://src/agent-host/testing/harness.ts#L365-L372)
- [host-control.ts:55-66](file://src/shared/host-control.ts#L55-L66)

**章节来源**
- [agent-host.ts:455-462](file://src/main/agent-host.ts#L455-L462)
- [start.ts:55-62](file://src/agent-host/start.ts#L55-L62)
- [host.ts:995-1010](file://src/agent-host/host.ts#L995-L1010)
- [harness.ts:365-372](file://src/agent-host/testing/harness.ts#L365-L372)

## AgentDefinition 字段逐项参考

### 类型总览

`AgentDefinition` 是一个扁平接口，只有 `id`、`name`、`registryId`、`launch`、`install` 为必填，其余均按 Harness 特性选填。它的结构可以概括为下图。

```mermaid
classDiagram
    class AgentDefinition {
        +HarnessId id
        +string name
        +string registryId
        +AgentProtocol protocol
        +PreferredProtocol preferred
        +FolderConfigOff folderConfigOff
        +LaunchKind launch
        +string requiresNode
        +string requiresUv
        +Record env
        +Record addedEnv
        +InstallHint install
        +boolean reportsAccount
        +MovedAccounts movedAccounts
        +LimitsReason limitsReason
        +string[] pageSignIns
        +boolean mcpServersByName
        +boolean toolGateway
        +boolean defersMcpTools
        +BinaryInstalls installs
        +AdapterCli cli
        +string configVariable
        +ConfigFlag configFlag
        +McpConfig mcpConfig
        +ModelNote[] modelNotes
        +true sharesSignIn
        +KeySignIn keySignIn
        +TerminalSignIn terminalSignIn
        +boolean readsContext
        +boolean contextEstimates
    }
    class LaunchKind {
        <<union>>
        PackageLaunch
        BinaryLaunch
        UvxLaunch
        NodeScriptLaunch
    }
    class PreferredProtocol {
        +AgentProtocol protocol
        +string checked
    }
    class ModelNote {
        +string[] match
        +string name
        +number rank
        +Price price
        +string note
    }
    class MovedAccounts {
        +RegExp refusal
        +HarnessId to
        +HostKey audience
        +HostKey refused
    }
    AgentDefinition --> LaunchKind : "launch"
    AgentDefinition --> PreferredProtocol : "preferred"
    AgentDefinition --> ModelNote : "modelNotes"
    AgentDefinition --> MovedAccounts : "movedAccounts"
```

**图表来源**
- [catalog.ts:90-302](file://src/agent-host/catalog.ts#L90-L302)

### 标识三件套：id、name、registryId

| 字段 | 类型 | 含义 | 示例 |
|---|---|---|---|
| `id` | `HarnessId` | Kettu 内部稳定标识，用于设置、状态、缓存、配置目录、addedAgents 关联 | `claude-code`、`fake-agent` |
| `name` | `string` | 界面展示名称，通常与厂商产品名一致 | `Claude Code`、`Fake agent` |
| `registryId` | `string` | 在 Agent Registry 中的条目名，用于解析版本与安装方式 | Claude Code 的 `registryId` 是 `claude-acp`，而不是 `claude-code` |

`id` 与 `registryId` 分离的原因在注释中有直接说明：Registry 把 Claude Code 登记为其 ACP 适配器 `claude-acp`，而 Kettu 的 Harness id 是 `claude-code`，两者不是同一个命名空间。`registry.ts` 会用 `def.registryId` 去查 Registry；查不到时的原因文案是「the registry does not list …」，版本低于下限时提示「the registry lists … at …」。因此，新增 Agent 时写错 `registryId` 会直接表现为版本解析失败。

**章节来源**
- [catalog.ts:172-176](file://src/agent-host/catalog.ts#L172-L176)
- [claude-code.ts:12-16](file://src/agent-host/agents/claude-code.ts#L12-L16)
- [registry.ts:42-44](file://src/agent-host/registry.ts#L42-L44)
- [registry.ts:100-120](file://src/agent-host/registry.ts#L100-L120)

### 协议字段：protocol 与 preferred

| 字段 | 说明 |
|---|---|
| `protocol` | 选填。未声明时由 `protocolOf()` 返回 `acp`。它决定默认 Driver。 |
| `preferred` | 选填的「首选接口」：当 Harness 程序版本落在 `checked` 范围内且未被兼容清单拦下时，优先走该协议；否则回退到 `protocol`。 |

`preferred` 的类型是 `PreferredProtocol`，包含 `protocol` 与 `checked`（npm 语义的版本范围）。例如 OpenCode 的首选是 `opencode-server`、范围 `>=2.3.2 <3.0.0`；Cline 的首选是 `cline-sdk`、范围 `>=3.0.74 <4.0.0`。`drivers.ts` 的选择表达式体现为「显式选择 → 覆盖表 → `protocolOf(def)`」的优先级，`preferred` 的判定与回退细节放在驱动章节展开。

**章节来源**
- [catalog.ts:144-171](file://src/agent-host/catalog.ts#L144-L171)
- [catalog.ts:304-306](file://src/agent-host/catalog.ts#L304-L306)
- [opencode.ts:8-14](file://src/agent-host/agents/opencode.ts#L8-L14)
- [cline.ts:6-13](file://src/agent-host/agents/cline.ts#L6-L13)
- [drivers.ts:55-62](file://src/agent-host/drivers.ts#L55-L62)

### 启动字段：launch

`launch` 是必填字段，其联合类型 `LaunchKind` 有四种形态，详细语义见下一节。这里先记住：**`launch` 只描述「怎么跑」，不描述「跑哪个版本」**。package 的版本来自 Registry 或内置版本表，而不是定义文件。

### 运行环境字段：requiresNode、requiresUv、env、addedEnv

| 字段 | 作用 |
|---|---|
| `requiresNode` | 该 Agent 所需的最低用户 Node.js 版本；不满足时检测结果为 `node-missing` 或 `node-outdated`。 |
| `requiresUv` | uvx 形态所需的最低 uv 版本，例如 Fast Agent 声明 `0.12.0`。 |
| `env` | 每次启动都会追加的环境变量。 |
| `addedEnv` | 仅「added agent」（带独立配置目录的附加实例）启动时追加，用于与默认 Agent 区分。 |

`env` 与 `launch.env` 在 `displayCommand()`、`installedSpec()` 中会合并：后者优先级更高，外层 `env` 作为所有启动方式的公共基线。

**章节来源**
- [catalog.ts:190-200](file://src/agent-host/catalog.ts#L190-L200)
- [catalog.ts:519-590](file://src/agent-host/catalog.ts#L519-L590)
- [fast-agent.ts:7-11](file://src/agent-host/agents/fast-agent.ts#L7-L11)
- [catalog.ts:620-668](file://src/agent-host/catalog.ts#L620-L668)

### 安装提示字段：install 与 installs

`install` 是必填的「给人看的安装指引」，不是安装执行器：

| 成员 | 含义 |
|---|---|
| `hint` | i18n 键，用于提示「未安装」或「缺少 Node.js」时展示。 |
| `url` | 未安装或缺少 Node.js 时把用户送去的地址。 |
| `guide` | 厂商安装页，安装窗口在任何状态下都可链接。 |
| `notice` | 可选的附加提示 i18n 键。 |

`installs` 是「机器可执行的安装路线」，类型为 `BinaryInstalls`。Claude Code 的例子最完整：脚本 `install.sh`、脚本安装位置、`selfUpdate` 参数、版本检查端点、Homebrew Cask、winget 包名、npm 包名，以及尝试顺序 `order`。这些字段被安装章节消费，catalog 自身不执行任何下载或写入。

`cli` 字段则描述「用户自己的 CLI」：Claude Code 用 `CLAUDE_CLI`（来自 `installed-cli.ts`），Codex 用程序本身。它让 Kettu 能优先运行用户已安装的程序，而不是自己再装一份。

**章节来源**
- [catalog.ts:202-231](file://src/agent-host/catalog.ts#L202-L231)
- [claude-code.ts:20-48](file://src/agent-host/agents/claude-code.ts#L20-L48)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)

### 目录与 MCP 字段

| 字段 | 说明 |
|---|---|
| `configVariable` | 移动配置目录的环境变量名，使每个 Agent 有独立配置文件夹。 |
| `configFlag` | 用启动参数而非环境变量移动配置目录：`flag` 加 `under`（相对 Agent 文件夹的子路径）。Antigravity 使用 `--gemini-dir` 与 `.gemini`。 |
| `mcpConfig` | 除设置文件外，自己保存 MCP 服务器的文件；`project` 是相对项目文件夹的路径，`listCommand` 可在会话中列出。Claude Code 使用 `.mcp.json`。 |
| `mcpServersByName` | 按「文件夹」而不是「会话」保存 MCP 服务器，并在工具调用中带上会话名，使产物服务每个文件夹只发一个 token。 |

`configVariable` 与 `configFlag` 也是 `carriesAgents()` 的判定依据：只要定义了其中一个，就说明该 Harness 能承载多个带独立文件夹的 Agent。

**章节来源**
- [catalog.ts:232-250](file://src/agent-host/catalog.ts#L232-L250)
- [catalog.ts:420-422](file://src/agent-host/catalog.ts#L420-L422)
- [claude-code.ts:48-50](file://src/agent-host/agents/claude-code.ts#L48-L50)
- [antigravity.ts:40-44](file://src/agent-host/agents/antigravity.ts#L40-L44)

### 工具暴露字段：toolGateway 与 defersMcpTools

这两个字段决定 Kettu 的 MCP 服务器向该 Agent 列多少工具：

| 字段 | 语义 | 结果 |
|---|---|---|
| `defersMcpTools` | Agent 自己会「按需」声明 MCP 工具（如 Claude Code 的工具搜索），因此 Kettu 可以一次列出全部工具。 | 工具列表为 `all` |
| 未声明且 `toolGateway` 为假 | Agent 会声明拿到的每个工具，所以只列核心工具，并提供 `call_kettu_tool` 网关按需访问其余工具。 | 工具列表为 `core` |
| `toolGateway` | Agent 有自身预算并会丢弃超出的工具，无法调用被丢弃者，于是只列核心工具加网关。 | 工具列表为 `core` |

`agents.test.ts` 中有一条专门的用例验证该映射：Claude Code、Codex、Pi 得到 `all`，Antigravity、OpenCode、Cline、Kimi 得到 `core`。

**章节来源**
- [catalog.ts:251-266](file://src/agent-host/catalog.ts#L251-L266)
- [claude-code.ts:50-52](file://src/agent-host/agents/claude-code.ts#L50-L52)
- [agents.test.ts:340-382](file://src/agent-host/agents.test.ts#L340-L382)
- [agents.ts:9100-9140](file://src/agent-host/agents.ts#L9100-L9140)

### 账号、登录与迁移字段

| 字段 | 说明 |
|---|---|
| `reportsAccount` | 启动时推送 `_auth/status_update` 并报告账号。Claude Code 与 fake agent 都开启。 |
| `movedAccounts` | 厂商把账号迁到另一个 Harness 并拒绝旧入口时的完整处理：`refusal` 正则、迁移目标 `to`、受众 `audience`、被拒文案 `refused`。之所以要专门描述，是因为「重新登录」永远无效。 |
| `pageSignIns` | 以 URL elicitation 形式下发登录页的登录方式名；由于页面在发起请求的客户端打开，配对设备也能完成。fake agent 的 `fake-page-login` 即用于测试。 |
| `sharesSignIn` | 与厂商自家应用共享登录态与会话历史，因此退出登录、删除会话需要提示会影响哪些端。 |
| `keySignIn` | 一种「读取 Kettu 保存的密钥」的登录方式：展示为 key，设置后立即执行，因为 Agent 只会通过 `authenticate` 切换到该 key。 |
| `terminalSignIn` | 登录改为在终端中运行程序本身，替代声明的 `replaces` 列表。 |

**章节来源**
- [catalog.ts:203-254](file://src/agent-host/catalog.ts#L203-L254)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)
- [claude-code.ts:46-48](file://src/agent-host/agents/claude-code.ts#L46-L48)

### 限额与上下文能力字段

| 字段 | 说明 |
|---|---|
| `limitsReason` | 限额来源的说明类型，供界面解释「限额从哪来」。 |
| `readsContext` | 是否支持从本地会话存储直接读取精确的上下文分类构成，无需中断当前回合。 |
| `contextEstimates` | 是否在上下文弹窗中展示可加载 Skills 与 MCP 工具定义的 token 估算。 |

这两个中文注释字段是近期为上下文可视化增加的开关，默认不开启，避免对不支持的 Harness 展示不可靠数据。

**章节来源**
- [catalog.ts:254-268](file://src/agent-host/catalog.ts#L254-L268)

### 模型注记字段：modelNotes

`modelNotes` 是 Kettu 对某 Agent 可选模型的已知信息，用于工作流步骤挑选执行者。每条 `ModelNote` 包含：

| 成员 | 说明 |
|---|---|
| `match` | 小写的模型 id 或菜单值列表，例如 `claude-opus-5-5`、`opus`。 |
| `name` | 展示名。 |
| `rank` | 在同一 Harness 内的排序，1 为最小。 |
| `price` | 可选，单位「美元 / 百万 token」，含输入、输出。 |
| `note` | 一句话说明适用场景。 |

Claude Code 定义了四档：Haiku 5.5（rank 1）、Sonnet 5.5（rank 2）、Opus 5.5（rank 3）、Fable 5.2（rank 4），并各自带有价格与适用场景。

**章节来源**
- [catalog.ts:270-302](file://src/agent-host/catalog.ts#L270-L302)
- [claude-code.ts:52-78](file://src/agent-host/agents/claude-code.ts#L52-L78)

### 对照示例：claude-code 与 fake-agent

| 维度 | Claude Code | Fake agent |
|---|---|---|
| 定义方式 | 固定常量 `CLAUDE_CODE` | 工厂函数 `fakeAgent(script)` |
| `id` / `name` / `registryId` | `claude-code` / `Claude Code` / `claude-acp` | `fake-agent` / `Fake agent` / `fake-agent` |
| `protocol` | 显式 `claude-sdk` | 未声明，`protocolOf()` 得 `acp` |
| `launch` | `package`，包 `@anthropic-ai/claude-agent-sdk`，`library: true`，`fromVendor: true`，`updates: '~0.3.314'` | `node-script`，脚本路径由调用方传入 |
| Node.js 依赖 | 用户 Node.js 只需运行 npm 安装；SDK 在 agent host 内加载 | 使用 Electron 自带 Node.js，无需系统 Node |
| 版本来源 | Registry 的 `claude-acp` 或内置版本 + `fromVendor` 规则 | 不适用 |
| 用户 CLI | `cli: CLAUDE_CLI` | 无 |
| 配置目录 | `configVariable: CONFIG_VARIABLES['claude-code']` | 无 |
| MCP | `mcpConfig: { project: '.mcp.json' }`，`defersMcpTools: true` | 无 |
| 账号 | `reportsAccount: true` | `reportsAccount: true`，`pageSignIns: ['fake-page-login']` |
| 模型注记 | 4 条 `ModelNote` | 无 |
| 安装提示 | `detect.hint.claudeCode` + 官方 setup 文档 | `detect.hint.fakeAgent` + ACP 官网 |

这个对照说明：**最小定义只需要 5 个字段，复杂特性全部选填**。fake agent 只补了账号与页面登录能力，就能作为协议测试替身。

**章节来源**
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)
- [catalog.ts:304-306](file://src/agent-host/catalog.ts#L304-L306)

## LaunchKind 的四种形态

### 语义差异

| 形态 | 字段 | 运行方式 | 典型用途 |
|---|---|---|---|
| `package` | `package`、`perSession?`、`library?`、`fromVendor?`、`minimum?`、`updates?`、`args?`、`env?`、`command?`、`installedAt?` | 从 npm 安装到数据目录，用用户 Node.js 运行；`library` 不运行进程，由 Driver 把入口模块加载进 agent host | Claude Code SDK、各类 ACP npm 适配器 |
| `binary` | `command`、`args`、`perSession?`、`sessionFlag?`、`sessionArgs?` | 直接运行厂商可执行文件；`perSession` 时经会话路由启动，使每个会话在自己的文件夹中运行 | 原生 CLI |
| `uvx` | `package`、`args`、`minimum?` | 以 `uvx <package>==<version> <args>` 运行，首次使用才安装 | Fast Agent、Minion |
| `node-script` | `script` | 用 Electron 自带 Node.js 运行脚本，机器上无需 Node.js | fake agent |

### package 的版本从哪里来

这是最容易误解的一点：**定义文件从不写死版本号，除非它本身就是「内置版本」的兜底策略**。package 的版本来源是：

1. Agent Registry：按 `registryId` 查到的条目及其版本列表；
2. 内置版本表 `harness-versions.json`：当 Harness 不在 Registry 以 Kettu 的方式提供时使用；
3. 兼容性清单 `harness-manifest`：决定用户自己的程序版本是否可运行。

`harness-versions.ts` 的 `VersionDef` 只从定义中取 `id`、`registryId`、`launch`、`installs` 四项用于选版本。`catalog.ts` 中 package 形态的注释也明确写到：「Its version comes from the Registry or the bundled versions, never from here.」

`harness-versions.json` 是随包内置的版本表，`orderInstalls` 等函数基于它决定「本次启动想装哪个版本」。安装后的实际位置由 `packageDir()` 计算：`<adaptersDir>/<id>/<version>/node_modules/<package>`。

### package 的修饰字段

| 字段 | 用途 |
|---|---|
| `perSession` | 经会话路由启动，为每个会话单开适配器进程。`displayCommand()` 显示为 `[sessionRouterPath, 'node', entry, ...args]`。 |
| `library` | 不启动进程，Driver 把入口模块加载进 agent host。Claude Code 属于此列。 |
| `fromVendor` | 表示「Kettu 安装的那个包并不在 Registry 中」：内置版本是可运行的最老版本，npm 上更新的版本作为更新候选。 |
| `minimum` | 可接受的最老版本；Registry 中更老的版本不会被采用。 |
| `updates` | 与 `fromVendor` 搭配时，表示更新可移动到的 npm 版本范围。Claude Code 为 `~0.3.314`，即只在小版本内更新。 |
| `command` | 该包为终端用户安装的命令名；用户自己安装的版本若落在 `updates` 与 `minimum` 之间、且未被兼容清单拦下，就会替代 Kettu 的安装并以相同 `args` 运行。 |
| `installedAt` | 厂商安装器在非 Windows 上把命令放到用户主目录下的路径片段。 |
| `args` | 传给入口的参数；对 ACP 适配器而言，通常用于打开 ACP 模式。 |
| `env` | 仅对该 Agent 启动生效的变量。 |

### binary 的会话标志

`binary` 形态的 `perSession` 让会话路由在每个会话自己的文件夹中启动程序。`sessionFlag` 与 `sessionArgs` 是「当 Kettu 请求时，给该会话进程追加的标志」：前者是单个布尔标志，后者是一组带值参数。注释补充了一个重要细节——只有在程序的帮助输出确实列出这些标志后才会追加，避免对不支持的版本强加参数。

### 四种形态的决策关系

```mermaid
flowchart TD
    L["读取 def.launch"] --> K{"kind"}
    K -->|"package"| P1{"library?"}
    P1 -->|"是"| P2["返回入口模块路径<br/>由 Driver 加载"]
    P1 -->|"否"| P3["node + 入口<br/>perSession 时加路由前缀"]
    K -->|"binary"| B1["command + args<br/>可用 binaryOverride 替换"]
    K -->|"uvx"| U1["uvx package==version args"]
    K -->|"node-script"| N1["Electron Node + script"]
    P3 --> D["LaunchSpec / CommandWords"]
    P2 --> D
    B1 --> D
    U1 --> D
    N1 --> D
```

**图表来源**
- [catalog.ts:90-142](file://src/agent-host/catalog.ts#L90-L142)
- [catalog.ts:519-590](file://src/agent-host/catalog.ts#L519-L590)
- [catalog.ts:600-668](file://src/agent-host/catalog.ts#L600-L668)
- [minion.ts:7-11](file://src/agent-host/agents/minion.ts#L7-L11)
- [fast-agent.ts:7-11](file://src/agent-host/agents/fast-agent.ts#L7-L11)

**章节来源**
- [catalog.ts:90-142](file://src/agent-host/catalog.ts#L90-L142)
- [catalog.ts:519-590](file://src/agent-host/catalog.ts#L519-L590)
- [harness-versions.ts:40-50](file://src/agent-host/harness-versions.ts#L40-L50)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [registry.ts:100-120](file://src/agent-host/registry.ts#L100-L120)

## AgentProtocol 与 preferredProtocol

### 协议枚举

`AgentProtocol` 是封闭的字符串联合，共 9 个值：

| 协议 | 含义 | 目录中的例子 |
|---|---|---|
| `acp` | Agent Client Protocol，默认协议 | 大多数 Agent，以及 fake agent |
| `acp-folders` | 带文件夹隔离的 ACP | Gemini、Qwen、Kilo |
| `claude-sdk` | Claude Agent SDK | Claude Code |
| `cline-sdk` | Cline SDK | Cline 的首选接口 |
| `codex-app-server` | Codex App Server | Codex |
| `dsh-sdk` | DSH SDK | DeepSeek |
| `opencode-server` | OpenCode Server | OpenCode 的首选接口 |
| `pi-rpc` | Pi RPC | Pi |
| `zcode-cli` | ZCode CLI | ZCode |

`protocolOf(def)` 的实现只有一行语义：**未声明 `protocol` 就返回 `acp`**。因此目录里绝大多数定义不写 `protocol`，只在偏离 ACP 时才显式标注。

**章节来源**
- [catalog.ts:144-154](file://src/agent-host/catalog.ts#L144-L154)
- [catalog.ts:304-306](file://src/agent-host/catalog.ts#L304-L306)
- [codex.ts:7-12](file://src/agent-host/agents/codex.ts#L7-L12)
- [deepseek.ts:9-14](file://src/agent-host/agents/deepseek.ts#L9-L14)
- [pi.ts:20-24](file://src/agent-host/agents/pi.ts#L20-L24)
- [zcode.ts:11-16](file://src/agent-host/agents/zcode.ts#L11-L16)
- [gemini.ts:7-13](file://src/agent-host/agents/gemini.ts#L7-L13)
- [qwen.ts:8-14](file://src/agent-host/agents/qwen.ts#L8-L14)
- [kilo.ts:6-12](file://src/agent-host/agents/kilo.ts#L6-L12)

### PreferredProtocol 与驱动章节的关系

`PreferredProtocol` 描述「Harness 自带的接口，只要能用就优先用」：

- `protocol`：首选协议；
- `checked`：默认采用该协议的版本范围（npm 范围），从「被检查过的版本」到「下一个大版本」，因为 Harness 的检查会持续观察该区间。

接口契约（本章只说明到此，不展开实现）：

1. 版本在 `checked` 内且兼容清单放行 → 使用首选协议；
2. 版本超出 `checked`、被清单拦下、或上次启动失败 → 回退到定义声明的 `protocol`（未声明则为 `acp`）；
3. 无论走哪条路径，会话对用户呈现一致。

`drivers.ts` 的选择顺序为：显式选择 → 覆盖表中的 `protocols[id]` → `protocolOf(def)`。驱动章节会在此之上加入 `preferred` 的判定。

**章节来源**
- [catalog.ts:155-171](file://src/agent-host/catalog.ts#L155-L171)
- [drivers.ts:55-62](file://src/agent-host/drivers.ts#L55-L62)
- [opencode.ts:8-14](file://src/agent-host/agents/opencode.ts#L8-L14)
- [cline.ts:6-13](file://src/agent-host/agents/cline.ts#L6-L13)

## catalog 的辅助能力

`catalog.ts` 不只是类型与数组，还导出若干纯函数，把定义翻译成运行期需要的信息。

### carriesAgents()

判断一个 Harness 是否能承载「默认之外的 Agent」。判据是 `configVariable` 或 `configFlag` 任一存在。`agents.ts` 在两处用它决定是否为 added agent 建立独立槽位。

**章节来源**
- [catalog.ts:420-422](file://src/agent-host/catalog.ts#L420-L422)
- [agents.ts:1340-1355](file://src/agent-host/agents.ts#L1340-L1355)
- [agents.ts:9110-9135](file://src/agent-host/agents.ts#L9110-L9135)

### configFolders()

把「设置中的配置目录」与「定义中的变量名」拼成 `ConfigFolder` 映射：

1. 遍历 catalog：若定义有 `configVariable` 且 `settings.agents[id].configDir` 存在，生成 `{ variable, path }`；
2. 遍历 `settings.addedAgents`：用 `harnessOf(agent.id)` 找到所属 Harness 定义，若其有 `configVariable`，则以 added agent 自己的 `configDir` 生成条目。

返回值被 `host.ts` 交给 `EnvironmentService.setConfigFolders()`，在构造环境时按 Agent 注入对应的配置目录变量。`host.ts` 在初始化与设置变更时都会重新计算。

**章节来源**
- [catalog.ts:424-444](file://src/agent-host/catalog.ts#L424-L444)
- [host.ts:1000-1005](file://src/agent-host/host.ts#L1000-L1005)
- [host.ts:3760-3772](file://src/agent-host/host.ts#L3760-L3772)
- [shell-env.ts:620-645](file://src/agent-host/shell-env.ts#L620-L645)
- [thread.ts](file://src/shared/thread.ts)
- [settings.ts](file://src/shared/settings.ts)

### packageDir()

只对 `package` 形态有效，返回安装后的包目录：

`<adaptersDir>/<id>/<version>/node_modules/<launch.package>`

非 package 形态返回 `null`。它把「定义」与「磁盘布局」解耦：定义只说包名，路径由函数统一推导，供显示命令与检测使用。

**章节来源**
- [catalog.ts:472-482](file://src/agent-host/catalog.ts#L472-L482)

### EXTENSIONS_FOLDER

常量 `.extensions`，表示 Driver 为某个 Agent 写入的 Kettu 自有文件所在目录，例如 Pi 的扩展。它与安装目录同级，但用途不同：安装目录是厂商产物，扩展目录是 Kettu 的补充件。

**章节来源**
- [catalog.ts:468-470](file://src/agent-host/catalog.ts#L468-L470)

### displayCommand()

把定义渲染为用户可读的命令行，同时可用于构造终端登录命令。行为要点：

| 情形 | 输出 |
|---|---|
| 有 `binaryOverride`、无 `cli`、且为 package/uvx | 直接使用覆盖的可执行文件，参数取 `launch.args` |
| package 且 `library` | 命令为入口模块路径，无参数 |
| package 且 `perSession` 且有路由路径 | `node` 前缀替换为 `[sessionRouterPath, 'node']` |
| package 普通 | `node <entry> <args>` |
| binary | `binaryOverride ?? launch.command` |
| uvx | `uvx <package>==<version> <args>` |
| node-script | `nodeRuntime.command <script>` |

当传入 `version` 时，package 的 entry 会替换为 `packageDir()` 推导的真实路径；未安装时退化为包名。环境变量按 `def.env` 与 `launch.env` 合并。

**章节来源**
- [catalog.ts:484-558](file://src/agent-host/catalog.ts#L484-L558)

### modelNoteOf()

按菜单值或解析后的模型 id 查注记，返回 `ModelNote` 或 `null`。匹配键的归一化规则是：

1. 取 `model.value` 与 `model.modelId`，过滤掉非字符串；
2. 转小写；
3. 去掉末尾的方括号段，例如 `[1m]`；
4. 去掉末尾的 8 位日期后缀 `-YYYYMMDD`；
5. 任一归一化键命中 `note.match` 即返回该条。

```mermaid
flowchart TD
    S["输入 value / modelId"] --> F["过滤非字符串"]
    F --> L["转小写"]
    L --> B["去掉尾部 [..] 段"]
    B --> D["去掉尾部 -YYYYMMDD"]
    D --> M{"match 包含任一键?"}
    M -->|"是"| R["返回 ModelNote"]
    M -->|"否"| N["返回 null"]
```

**图表来源**
- [catalog.ts:270-302](file://src/agent-host/catalog.ts#L270-L302)

**章节来源**
- [catalog.ts:270-302](file://src/agent-host/catalog.ts#L270-L302)

## 最小模板与 fake-agent 全貌

### 最小 AgentDefinition 模板

新增 Agent 时，可以从下面这份「字段骨架」开始，只保留必填项与一个最简 launch：

```ts
export const MY_AGENT: AgentDefinition = {
  id: 'my-agent',
  name: 'My Agent',
  registryId: 'my-agent',
  launch: { kind: 'binary', command: 'my-agent', args: ['acp'] },
  install: { hint: 'detect.hint.myAgent', url: 'https://example.com/setup' },
}
```

要点：

- `id` 必须唯一，并与 `addedAgents`、设置、状态缓存中的键一致；
- `registryId` 必须能在 Registry 中找到，或通过 `fromVendor` / 内置版本表提供兜底；
- `install.hint` 是 i18n 键，需要同步补充语言资源；
- `protocol` 不写即为 `acp`；
- 其余字段按需增加，不要为了「完整」而填无意义的值。

### fake-agent 定义全貌

`fake-agent.ts` 只有 16 行，核心是一个接收脚本路径并返回定义的函数。逐字段如下：

| 字段 | 值 | 说明 |
|---|---|---|
| `id` | `fake-agent` | 测试专用 id |
| `name` | `Fake agent` | 展示名 |
| `registryId` | `fake-agent` | 不参与真实 Registry 安装 |
| `protocol` | 未声明 | 因此默认 `acp` |
| `launch.kind` | `node-script` | 用 Electron 自带 Node 运行 |
| `launch.script` | 参数 `script` | 由 `main` 传入 `tools/fake-agent/main.ts` |
| `install.hint` | `detect.hint.fakeAgent` | 提示文案键 |
| `install.url` | `https://agentclientprotocol.com` | ACP 官网 |
| `reportsAccount` | `true` | 启动时报告账号 |
| `pageSignIns` | `['fake-page-login']` | 用于测试 URL elicitation 登录 |

它没有 `configVariable`、`configFlag`、`mcpConfig`、`modelNotes`、`installs`，因此是最小可用定义的现实范例。`tools/fake-agent/` 下的 `main.ts`、`agent.ts`、`turn.ts`、`scenarios.ts`、`v2.ts` 等共同实现了一个可控的 ACP 对端，用于端到端测试。

**章节来源**
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)
- [main.ts](file://tools/fake-agent/main.ts)

## 测试、排障与新增 Agent 清单

### agents.test.ts 实际覆盖了什么

需要澄清一个常见误解：在当前仓库中，`agents.test.ts` **并不是**对 catalog 结构做静态校验的文件，它的主体是 `AgentManager` 的行为测试。实际覆盖的不变量包括：

| 用例主题 | 断言要点 |
|---|---|
| 能力缓存防闪烁 | 重启恢复、探测挂起、探测超时期间沿用历史 `initRecord` 能力，`listSessions` 不被覆写为 false |
| 缓存失效 | 探测到不同版本、未安装、Node 缺失/过旧、被禁用或卸载时，旧缓存失效 |
| 协议差异 | ACP 旧缓存可推导 `listAllSessions`；非 ACP 首选协议不误推导；运行时降级标记会持久化 |
| 工具暴露映射 | `defersMcpTools` 的三类 Agent 得到 `all`，其余得到 `core` |

也就是说，catalog 的结构性不变量（`id` 唯一、`registryId` 是否存在、名称是否一致、`launch` 是否合法）由 TypeScript 类型系统与运行期消费方共同兜底：

- `registry.ts` 在解析版本时检查 `registryId`，缺失会给出明确原因；
- `harness-checks/check.mjs` 通过 `buildCatalog(null)` 建立 id 到定义的映射，找不到某个 Harness 时直接抛错；
- `harness-checks/kettu.mjs` 显式声明从 `src/agent-host/catalog.ts` 取 `buildCatalog`，确保检查脚本与应用读同一份目录；
- `host.ts` 构造 `AgentManager` 时传入 catalog，状态与设置均以 `id` 为键，重复 id 会导致不可预期的覆盖。

如果你希望新增一条「目录静态不变量」测试，最合适的位置是新增 `catalog.test.ts`，而不是塞进现有的 AgentManager 测试。

**章节来源**
- [agents.test.ts:100-383](file://src/agent-host/agents.test.ts#L100-L383)
- [registry.ts:100-120](file://src/agent-host/registry.ts#L100-L120)
- [check.mjs:50-105](file://tools/harness-checks/check.mjs#L50-L105)
- [kettu.mjs:1-20](file://tools/harness-checks/kettu.mjs#L1-L20)
- [host.ts:995-1010](file://src/agent-host/host.ts#L995-L1010)

### 新增 Agent 的最小改动清单

1. **新建定义文件**：在 `src/agent-host/agents/` 下新增 `xxx.ts`，导出 `XXX: AgentDefinition`。至少提供 `id`、`name`、`registryId`、`launch`、`install`。
2. **在 `catalog.ts` 中 import**：按字母顺序加入 import 区。
3. **加入 `buildCatalog` 数组**：位置决定界面顺序；若属于常用默认 Agent，放在前部。
4. **加入 re-export 块**：保持「从 catalog 读取定义」的约定。
5. **确认版本来源**：
   - 若包在 Registry 中，确认 `registryId` 正确；
   - 若不在 Registry 而以 Kettu 自带版本为准，设置 `fromVendor` 并在 `harness-versions.json` 中补充内置版本；
   - 若是自带版本且需要限制更新范围，补充 `updates` 与 `minimum`。
6. **按需补充配套**：
   - 配置目录隔离：`configVariable`（并在 `CONFIG_VARIABLES` 中登记）或 `configFlag`；
   - 用户自带 CLI：在 `installed-cli.ts` 增加对应 `AdapterCli`；
   - 模型注记：补充 `modelNotes`；
   - 工具暴露：确认 `defersMcpTools` / `toolGateway` 是否符合该 Harness 的行为。
7. **检查脚本与夹具**：若该 Harness 要进入 `tools/harness-checks` 的检查矩阵，确认 `check.mjs` 能通过 id 找到它；必要时更新检查清单与 `harness-versions.json`。
8. **测试**：至少验证检测结果、工具列表映射与（若适用）配置目录注入。

### 排障速查

| 现象 | 可能原因 | 排查方向 |
|---|---|---|
| 列表中没有某 Agent | 未加入 `buildCatalog` 数组或未 import | 检查 `catalog.ts` 三处：import、数组、re-export |
| 版本解析失败，提示 registry 不含该条目 | `registryId` 写错或该 Harness 需要 `fromVendor` | 对照 `registry.ts` 的原因文案 |
| 打包后缺少 Fake agent | 未设置 `KETTU_FAKE_AGENT` | 检查 `main` 的初始化消息 |
| package Agent 报缺 Node.js | `requiresNode` 不满足或用户 Node 过旧 | 查看检测状态 `node-missing` / `node-outdated` |
| 配置没有按 Agent 隔离 | 缺少 `configVariable` / `configFlag` | 检查 `carriesAgents()` 与 `configFolders()` 输出 |
| 全部工具被一次性列出或只列核心 | `defersMcpTools` / `toolGateway` 配置与预期不符 | 参考 `agents.test.ts` 的工具列表用例 |
| 模型注记匹配不上 | 模型值带 `[...]` 或 `-YYYYMMDD` 后缀未归一化，或 `match` 未用小写 | 按 `modelNoteOf()` 的四步规则核对 |
| Fake agent 走了错误协议 | 误加了 `protocol` 字段 | 删除该字段即回到 `acp` |

**章节来源**
- [catalog.ts:304-418](file://src/agent-host/catalog.ts#L304-L418)
- [catalog.ts:420-444](file://src/agent-host/catalog.ts#L420-L444)
- [registry.ts:100-120](file://src/agent-host/registry.ts#L100-L120)
- [agents.test.ts:340-382](file://src/agent-host/agents.test.ts#L340-L382)
- [agent-host.ts:455-462](file://src/main/agent-host.ts#L455-L462)

## 边界说明：本章不含安装逻辑

catalog 与 `agents/*.ts` 是**声明层**。它们描述「这个 Agent 需要什么、怎么启动、装在哪、如何提示用户」，但不执行下载、解压、npm 安装或写入磁盘（除非是 `folderConfigOff` 这种「准备配置文件」的声明式回调，且由启动流程调用）。

安装与检测的实际执行分布在兄弟章节：

- `agents.ts`：检测编排、懒启动、每 Agent 单进程、空闲停止、崩溃计数、登录状态、`AgentStatus` 广播；
- `adapter-install.ts`：npm 包的安装、移除与列表；
- `binary-install.ts`：厂商二进制安装路线；
- `archive-install.ts`：发布归档的安装与路径；
- `uvx-install.ts`：uv 包版本读取与安装；
- `agent-updates.ts`：版本检查与更新决策；
- `harness-manifest.ts`：兼容性清单规则。

`catalog.ts` 中虽然包含 `displayCommand()`、`packageSpec()`、`librarySpec()`、`installedSpec()`、`binaryProgramOf()`、`userProgramFound()` 等「启动描述构造」辅助，但它们的作用是把定义翻译成 `LaunchSpec`，供检测与启动模块使用，而不是自行启动进程。理解这条边界，就不会在错误的层里寻找安装实现。

**章节来源**
- [catalog.ts:1-4](file://src/agent-host/catalog.ts#L1-L4)
- [catalog.ts:460-700](file://src/agent-host/catalog.ts#L460-L700)
- [agents.ts:1-4](file://src/agent-host/agents.ts#L1-L4)

## 结论

`catalog.ts` 用一份 `AgentDefinition` 契约，把 49 个内置 Agent 与 1 个条件注入的 fake agent 组织成有序、可枚举、可检测、可启动的注册表：

- **可枚举**：`buildCatalog()` 返回数组，顺序即展示顺序；
- **可检测**：`LaunchKind` 与 `displayCommand()`、`packageDir()` 把定义翻译成磁盘路径与命令行；
- **可启动**：`protocol` / `preferred` 决定 Driver，`launch` 决定进程或模块；
- **可扩展**：新增 Agent 只需一个定义文件加三处登记，版本由 Registry 或内置版本表统一管理。

最重要的心智模型是：**定义文件只声明，不执行；版本来自 Registry 或内置表，不来自定义；安装与检测属于兄弟章节。** 掌握这一点后，阅读 `agents/*.ts` 与排障都会变得直接。