# Agent 目录与定义模型

<cite>
**本文档引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [codex.ts](file://src/agent-host/agents/codex.ts)
- [pi.ts](file://src/agent-host/agents/pi.ts)
- [antigravity.ts](file://src/agent-host/agents/antigravity.ts)
- [gemini.ts](file://src/agent-host/agents/gemini.ts)
- [omp.ts](file://src/agent-host/agents/omp.ts)
- [fake-agent.ts](file://src/agent-host/agents/fake-agent.ts)
- [agents.ts](file://src/shared/agents.ts)
- [thread.ts](file://src/shared/thread.ts)
- [harness-capabilities.ts](file://src/shared/harness-capabilities.ts)
- [settings.ts](file://src/shared/settings.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [host.ts](file://src/agent-host/host.ts)
- [start.ts](file://src/agent-host/start.ts)
- [agent-host.ts](file://src/main/agent-host.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [host-basics.test.ts](file://src/agent-host/integration/host-basics.test.ts)
- [storage.test.ts](file://src/agent-host/storage.test.ts)
- [settings.test.ts](file://src/main/settings.test.ts)
- [settings-schema.ts](file://src/main/settings-schema.ts)
- [agent-folders.ts](file://src/main/agent-folders.ts)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
</cite>

## 目录
1. [引言](#引言)
2. [三者定位：Agent、Harness、Driver](#三者定位agentharnessdriver)
3. [目录装配：七个模块与一个注册表](#目录装配七个模块与一个注册表)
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
2. 用 `src/agent-host/agents/*.ts` 下每个模块导出一个 `AgentDefinition`，再由 `catalog.ts` 统一 import、re-export，并通过 `buildCatalog(fakeAgentPath)` 组装成一个有序数组；
3. 提供一组纯函数，把定义翻译成「怎么启动、配置目录在哪、如何显示命令、模型注记怎么匹配」等可供检测与启动复用的信息。

当前内置目录只有六个受支持的 Harness——`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`——外加仅在开发与测试中注入的 `fake-agent`。`buildCatalog(null)` 返回六项，传入脚本路径时返回七项。历史上的 OpenCode、Cline、DeepSeek、ZCode 等已不再有定义模块，也不再是可选择或可新增的目录条目；它们的 id 仅作为持久化记录的历史标识保留在 `shared/agents.ts` 中。

需要先建立的关键认识是：**catalog 只做声明与检测规划，不执行安装**。安装产物与下载由 `adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts` 等模块负责，这些内容属于兄弟章节。本章聚焦「定义长什么样、目录怎么组织、字段各自表达什么」。

本章所有涉及研究输出的内容仅为软件行为说明，不构成投资建议。

## 三者定位：Agent、Harness、Driver

对初学者来说，最容易混淆的是三个词。可以用一句话区分：

- **Harness**：厂商提供的那个程序或 SDK，例如 Claude Code、Codex、Gemini CLI、Google Antigravity、Pi、OMP。它有自己的版本、安装方式和账号体系。
- **Agent**：Kettu 目录里的一个条目，即一份 `AgentDefinition`。它描述「用哪个 Harness、以什么协议、怎么启动、如何安装提示」。目录中的定义对应 Harness 的默认 Agent；通过 `addedAgents` 还可以在同一 Harness 下增加带独立配置目录的 Agent 实例，其实例 id 形如 `<harness>~<slug>`，但实例本身不再单独写一份定义。
- **Driver**：真正负责「说话」的协议适配层。`AgentDefinition.protocol` 决定用哪个 Driver，例如 `claude-sdk`、`codex-app-server`、`acp`。Driver 的实现与选择逻辑在 `drivers.ts`，本章只说明接口关系。

```mermaid
flowchart LR
    subgraph Vendor["厂商侧"]
        H["Harness<br/>Claude Code、Codex、Pi、<br/>Antigravity、Gemini CLI、OMP"]
    end
    subgraph Kettu["Kettu 侧"]
        D["AgentDefinition<br/>catalog.ts 中的声明"]
        A["Agent 实例<br/>默认 Agent 或 addedAgents"]
        R["Driver<br/>按 AgentProtocol 选择"]
    end
    H -->|"被描述"| D
    D -->|"实例化"| A
    A -->|"protocol 字段"| R
    R -->|"ACP / SDK / App Server / RPC"| H
```

**图表来源**
- [catalog.ts:53-117](file://src/agent-host/catalog.ts#L53-L117)
- [catalog.ts:119-217](file://src/agent-host/catalog.ts#L119-L217)
- [drivers.ts:12-18](file://src/agent-host/drivers.ts#L12-L18)
- [agents.ts:142](file://src/shared/agents.ts#L142)

`AgentDefinition.id` 的类型是 `HarnessId`，因此目录里只出现默认 Agent。附加 Agent 的 id 由设置层生成，`harnessOf()` 负责把 `<harness>~<slug>` 折回所属 Harness，再复用该 Harness 的定义。`MULTI_AGENT_HARNESSES` 是「允许挂附加 Agent」的白名单，目前只有 `claude-code`、`codex`、`antigravity` 三项。

## 目录装配：七个模块与一个注册表

### 三个阶段

`catalog.ts` 的装配可以拆成三个阶段。

**阶段一：逐个 import。** 文件头部从 `./agents/*` 导入七个符号：六个固定常量 `ANTIGRAVITY`、`CLAUDE_CODE`、`CODEX`、`GEMINI`、`OMP`、`PI`，以及工厂函数 `fakeAgent`。

**阶段二：统一 re-export。** `catalog.ts` 把这七个符号再次导出，注释说明目的是「让定义仍然从列出它的目录中被读取」。因此调用方既可以 `from './agents/claude-code'` 直接取，也可以 `from './catalog'` 取，后者让「目录就是唯一入口」这一语义更清晰。

**阶段三：`buildCatalog` 组装。** `buildCatalog(fakeAgentPath)` 显式列出六项数组，顺序即界面呈现顺序：`CLAUDE_CODE`、`CODEX`、`PI`、`ANTIGRAVITY`、`GEMINI`、`OMP`。最后，仅当 `fakeAgentPath` 非空时，才把 `fakeAgent(fakeAgentPath)` 追加到数组末尾。

```mermaid
flowchart TD
    subgraph M["agents/*.ts 七个模块"]
        CC["claude-code.ts<br/>CLAUDE_CODE"]
        CX["codex.ts<br/>CODEX"]
        PI["pi.ts<br/>PI"]
        AG["antigravity.ts<br/>ANTIGRAVITY"]
        GM["gemini.ts<br/>GEMINI"]
        OM["omp.ts<br/>OMP"]
        FA["fake-agent.ts<br/>fakeAgent(script)"]
    end
    M --> I["catalog.ts 顶部 import"]
    I --> E["统一 re-export 块"]
    I --> B["buildCatalog(fakeAgentPath)"]
    B --> O["有序数组：claude-code, codex, pi,<br/>antigravity, gemini, omp"]
    O --> F{"fakeAgentPath 非空?"}
    F -->|"是"| P["push fakeAgent(path)"]
    F -->|"否"| N["返回六项"]
    P --> R["返回七项"]
    N --> H["host.ts 构造 AgentManager"]
    R --> H
```

**图表来源**
- [catalog.ts:18-42](file://src/agent-host/catalog.ts#L18-L42)
- [catalog.ts:256-265](file://src/agent-host/catalog.ts#L256-L265)
- [host.ts:988-990](file://src/agent-host/host.ts#L988-L990)
- [host-basics.test.ts:66-83](file://src/agent-host/integration/host-basics.test.ts#L66-L83)

### 模块与条目的对应关系

| 顺序 | 常量 | 模块 | `protocol` | `launch.kind` | 备注 |
|---|---|---|---|---|---|
| 1 | `CLAUDE_CODE` | `agents/claude-code` | `claude-sdk` | `package`（`library: true`） | 首位；SDK 在 agent host 内加载 |
| 2 | `CODEX` | `agents/codex` | `codex-app-server` | `binary` | 运行 `codex app-server` |
| 3 | `PI` | `agents/pi` | `pi-rpc` | `binary` | 运行 `pi --mode rpc` |
| 4 | `ANTIGRAVITY` | `agents/antigravity` | 未声明（`acp`） | `binary` | `perSession`、`configFlag`、`toolGateway` |
| 5 | `GEMINI` | `agents/gemini` | `acp-folders` | `package` | `folderConfigOff`、`requiresNode: '>=22'` |
| 6 | `OMP` | `agents/omp` | 未声明（`acp`） | `binary` | 运行 `omp acp` |
| 7（条件） | `fakeAgent` | `agents/fake-agent` | 未声明（`acp`） | `node-script` | 仅传入脚本路径时注入 |

`shared/agents.ts` 的 `HARNESS_IDS` 同样列出七个 id：六个生产 Harness 加 `fake-agent`。测试会断言其长度为 7。

**章节来源**
- [catalog.ts:256-265](file://src/agent-host/catalog.ts#L256-L265)
- [agents.ts](file://src/shared/agents.ts)
- [settings.test.ts:149](file://src/main/settings.test.ts#L149)
- [host-basics.test.ts:66-83](file://src/agent-host/integration/host-basics.test.ts#L66-L83)

### fakeAgent 的注入条件

`fakeAgent` 与其它条目有本质区别：它不是常量，而是一个接收脚本路径、返回 `AgentDefinition` 的函数。这样它才能指向运行时的真实脚本文件。

注入条件取决于 `main` 进程传给 agent-host 的 `fakeAgentPath`：

- `src/main/agent-host.ts` 在初始化消息中构造该字段：打包态读取环境变量 `KETTU_FAKE_AGENT`，开发态默认指向仓库中的 `tools/fake-agent/main.ts`；
- `src/agent-host/start.ts` 把初始化消息里的 `fakeAgentPath` 转交给 Host；
- `host.ts` 调用 `buildCatalog(options.fakeAgentPath)` 并保存结果；
- 集成测试 `host-basics.test.ts` 直接验证「传 `null` 只有六项，传路径则末尾多出 `fake-agent`」。

因此，正式发布且未设置环境变量时，catalog 中没有 Fake agent；开发与端到端测试时，最后一个条目是 Fake agent。`tools/fake-agent/` 下的脚本就是它模拟 ACP 行为的实现。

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
    Manager->>Manager: "按需 detect / check"
```

**图表来源**
- [agent-host.ts:460-462](file://src/main/agent-host.ts#L460-L462)
- [start.ts:59](file://src/agent-host/start.ts#L59)
- [host.ts:988-990](file://src/agent-host/host.ts#L988-L990)
- [host-basics.test.ts:78-83](file://src/agent-host/integration/host-basics.test.ts#L78-L83)

## AgentDefinition 字段逐项参考

### 类型总览

`AgentDefinition` 是一个扁平接口，只有 `id`、`name`、`registryId`、`launch`、`install` 为必填，其余均按 Harness 特性选填。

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
- [catalog.ts:119-250](file://src/agent-host/catalog.ts#L119-L250)

### 标识三件套：id、name、registryId

| 字段 | 类型 | 含义 | 示例 |
|---|---|---|---|
| `id` | `HarnessId` | Kettu 内部稳定标识，用于设置、状态、缓存、配置目录与 addedAgents 关联 | `claude-code`、`antigravity`、`fake-agent` |
| `name` | `string` | 界面展示名称，通常与厂商产品名一致 | `Claude Code`、`Google Antigravity`、`Fake agent` |
| `registryId` | `string` | 在 Agent Registry 中的条目名，用于解析版本与安装方式 | Claude Code 为 `claude-acp`，Codex 为 `codex-acp` |

当前六个定义的 `registryId` 分别是：`claude-acp`、`codex-acp`、`pi-acp`、`antigravity-acp`、`gemini`、`omp`。`id` 与 `registryId` 分离的原因在注释中有直接说明：Registry 把 Claude Code 登记为其 ACP 适配器 `claude-acp`，而 Kettu 的 Harness id 是 `claude-code`，两者不是同一个命名空间。Registry 查不到时的原因文案是「the registry does not list …」，版本低于下限时提示「the registry lists … at …」。

**章节来源**
- [catalog.ts:119-125](file://src/agent-host/catalog.ts#L119-L125)
- [claude-code.ts:11-14](file://src/agent-host/agents/claude-code.ts#L11-L14)
- [codex.ts:5-9](file://src/agent-host/agents/codex.ts#L5-L9)
- [pi.ts:20-24](file://src/agent-host/agents/pi.ts#L20-L24)
- [antigravity.ts:11-14](file://src/agent-host/agents/antigravity.ts#L11-L14)
- [gemini.ts:4-8](file://src/agent-host/agents/gemini.ts#L4-L8)
- [omp.ts:4-8](file://src/agent-host/agents/omp.ts#L4-L8)

### 协议字段：protocol 与 preferred

| 字段 | 说明 |
|---|---|
| `protocol` | 选填。未声明时由 `protocolOf()` 返回 `acp`。它决定默认 Driver。 |
| `preferred` | 选填的「首选接口」：当 Harness 程序版本落在 `checked` 范围内且未被兼容清单拦下时，优先走该协议；否则回退到 `protocol`。 |

当前六个内置定义都**没有**声明 `preferred`。Claude Code、Codex、Pi、Gemini 直接声明各自的 `protocol`，Antigravity 与 OMP 省略该字段而落到默认 `acp`。`PreferredProtocol` 接口仍然保留，供未来需要「版本相关协议」的 Harness 使用；其判定逻辑在 `drivers.ts` 的 `preferredProtocol()` 中，细节放在驱动章节展开。

**章节来源**
- [catalog.ts:102-117](file://src/agent-host/catalog.ts#L102-L117)
- [catalog.ts:252-254](file://src/agent-host/catalog.ts#L252-L254)
- [drivers.ts:31-51](file://src/agent-host/drivers.ts#L31-L51)

### 启动字段：launch

`launch` 是必填字段，其联合类型 `LaunchKind` 有四种形态，详细语义见下一节。这里先记住：**`launch` 只描述「怎么跑」，不描述「跑哪个版本」**。package 的版本来自 Registry 或内置版本表，而不是定义文件。

### 运行环境字段：requiresNode、requiresUv、env、addedEnv

| 字段 | 作用 | 示例 |
|---|---|---|
| `requiresNode` | 该 Agent 所需的最低用户 Node.js 版本；不满足时检测结果为 `node-outdated` | Gemini 声明 `>=22` |
| `requiresUv` | uvx 形态所需的最低 uv 版本 | 当前六个定义均未使用 |
| `env` | 每次启动都会追加的环境变量 | 由各 Harness 按需声明 |
| `addedEnv` | 仅「added agent」（带独立配置目录的附加实例）启动时追加，用于与默认 Agent 区分 | Antigravity 设 `AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1'` |

`env` 与 `launch.env` 在 `displayCommand()`、`installedSpec()` 中会合并：后者优先级更高，外层 `env` 作为所有启动方式的公共基线。`node-script` 形态则使用 Electron 自带运行时的 `env`。

**章节来源**
- [catalog.ts:131-143](file://src/agent-host/catalog.ts#L131-L143)
- [catalog.ts:332-377](file://src/agent-host/catalog.ts#L332-L377)
- [catalog.ts:490-518](file://src/agent-host/catalog.ts#L490-L518)
- [gemini.ts:13](file://src/agent-host/agents/gemini.ts#L13)
- [antigravity.ts:44-46](file://src/agent-host/agents/antigravity.ts#L44-L46)

### 安装提示字段：install 与 installs

`install` 是必填的「给人看的安装指引」，不是安装执行器：

| 成员 | 含义 |
|---|---|
| `hint` | i18n 键，用于提示「未安装」或「缺少 Node.js」时展示。 |
| `url` | 未安装或缺少 Node.js 时把用户送去的地址。 |
| `guide` | 厂商安装页，安装窗口在任何状态下都可链接。 |
| `notice` | 可选的附加提示 i18n 键，Antigravity 用它提醒安装注意事项。 |

`installs` 是「机器可执行的安装路线」，类型为 `BinaryInstalls`。Claude Code 的例子最完整：脚本 `install.sh`、脚本安装位置、`selfUpdate` 参数、版本检查端点、Homebrew Cask、winget 包名、npm 包名，以及尝试顺序 `order`。Codex 提供脚本、brew、npm 三条路线；OMP 提供脚本与 brew；Pi 只有 npm 且带 `ignoreScripts`；Gemini 只有 npm。这些字段被安装章节消费，catalog 自身不执行任何下载或写入。

`cli` 字段则描述「用户自己的 CLI」：Claude Code 用 `CLAUDE_CLI`，Codex 用 `CODEX_CLI`，Pi 用内置的 `PI_CLI`，Antigravity 用 `AGY_CLI`。它让 Kettu 能优先运行用户已安装的程序，而不是自己再装一份。

**章节来源**
- [catalog.ts:144-151](file://src/agent-host/catalog.ts#L144-L151)
- [catalog.ts:176-179](file://src/agent-host/catalog.ts#L176-L179)
- [claude-code.ts:20-48](file://src/agent-host/agents/claude-code.ts#L20-L48)
- [codex.ts:12-22](file://src/agent-host/agents/codex.ts#L12-L22)
- [pi.ts:13-31](file://src/agent-host/agents/pi.ts#L13-L31)
- [omp.ts:11-32](file://src/agent-host/agents/omp.ts#L11-L32)
- [gemini.ts:19](file://src/agent-host/agents/gemini.ts#L19)

### 目录与 MCP 字段

| 字段 | 说明 | 当前使用者 |
|---|---|---|
| `configVariable` | 移动配置目录的环境变量名，使每个 Agent 有独立配置文件夹 | Claude Code（`CLAUDE_CONFIG_DIR`）、Codex（`CODEX_HOME`） |
| `configFlag` | 用启动参数而非环境变量移动配置目录：`flag` 加 `under`（相对 Agent 文件夹的子路径） | Antigravity（`--gemini-dir` 与 `.gemini`） |
| `mcpConfig` | 除设置文件外，自己保存 MCP 服务器的文件；`project` 是相对项目文件夹的路径，`listCommand` 可在会话中列出 | Claude Code（`.mcp.json`）、Codex（`.codex/config.toml`，`/mcp`） |
| `mcpServersByName` | 按「文件夹」而不是「会话」保存 MCP 服务器，并在工具调用中带上会话名 | 当前六个定义均未使用 |

`configVariable` 与 `configFlag` 也是 `carriesAgents()` 的判定依据：只要定义了其中一个，就说明该 Harness 能承载多个带独立文件夹的 Agent。`shared/settings.ts` 的 `CONFIG_VARIABLES` 是 `Partial<Record<HarnessId, string>>`，除在用的 `claude-code`、`codex` 外仍保留若干历史键；只有定义文件实际引用时才会生效。

`configFolders()` 只处理**变量式**目录：它遍历目录中带 `configVariable` 的定义，并读取 `settings.addedAgents` 的 `configDir`。Antigravity 属于 `configFlag` 式，不在该映射中，它的附加 Agent 由启动参数 `--gemini-dir <agent folder>/.gemini` 指定。

**章节来源**
- [catalog.ts:156-170](file://src/agent-host/catalog.ts#L156-L170)
- [catalog.ts:267-292](file://src/agent-host/catalog.ts#L267-L292)
- [claude-code.ts:46-49](file://src/agent-host/agents/claude-code.ts#L46-L49)
- [codex.ts:20-22](file://src/agent-host/agents/codex.ts#L20-L22)
- [antigravity.ts:41-44](file://src/agent-host/agents/antigravity.ts#L41-L44)
- [settings.ts:521-527](file://src/shared/settings.ts#L521-L527)

### 工具暴露字段：toolGateway 与 defersMcpTools

这两个字段决定 Kettu 的 MCP 服务器向该 Agent 列多少工具：

| 字段 | 语义 | 结果 |
|---|---|---|
| `defersMcpTools` | Agent 自己会「按需」声明 MCP 工具（如 Claude Code 的工具搜索、Codex 的延迟命名空间、Pi 的 `tool_search`），因此 Kettu 可以一次列出全部工具。 | 工具列表为 `all` |
| `toolGateway` | Agent 有自身预算并会丢弃超出的工具，无法调用被丢弃者，于是只列核心工具加 `call_kettu_tool` 网关。 | 工具列表为 `core`，优先于 `defersMcpTools` |
| 两者皆无 | Agent 会声明拿到的每个工具，所以只列核心工具并提供网关。 | 工具列表为 `core` |

`AgentManager.toolListing()` 的实现就是先看 `toolGateway`、再看 `defersMcpTools`。`agents.test.ts` 中有专门用例验证：Claude Code、Codex、Pi 得到 `all`，Antigravity、Gemini 得到 `core`。

**章节来源**
- [catalog.ts:158-167](file://src/agent-host/catalog.ts#L158-L167)
- [claude-code.ts:50-51](file://src/agent-host/agents/claude-code.ts#L50-L51)
- [codex.ts:23-24](file://src/agent-host/agents/codex.ts#L23-L24)
- [pi.ts:30-31](file://src/agent-host/agents/pi.ts#L30-L31)
- [antigravity.ts:53-54](file://src/agent-host/agents/antigravity.ts#L53-L54)
- [agents.ts:1191-1195](file://src/agent-host/agents.ts#L1191-L1195)
- [agents.test.ts:362-378](file://src/agent-host/agents.test.ts#L362-L378)

### 账号、登录与迁移字段

| 字段 | 说明 | 当前使用者 |
|---|---|---|
| `reportsAccount` | 启动时推送 `_auth/status_update` 并报告账号。 | Claude Code、Codex、fake agent |
| `movedAccounts` | 厂商把账号迁到另一个 Harness 并拒绝旧入口时的完整处理：`refusal` 正则、迁移目标 `to`、受众 `audience`、被拒文案 `refused`。 | Gemini → Antigravity |
| `pageSignIns` | 以 URL elicitation 形式下发登录页的登录方式名；页面在发起请求的客户端打开，配对设备也能完成。 | fake agent 的 `fake-page-login` |
| `sharesSignIn` | 与厂商自家应用共享登录态与会话历史，因此退出登录、删除会话需要提示会影响哪些端。 | Antigravity |
| `keySignIn` | 一种「读取 Kettu 保存的密钥」的登录方式：展示为 key，设置后立即执行，因为 Agent 只会通过 `authenticate` 切换到该 key。 | Antigravity（`gemini-api-key` / `GEMINI_API_KEY`） |
| `terminalSignIn` | 登录改为在终端中运行程序本身，替代声明的 `replaces` 列表。 | Antigravity（替代 `oauth-personal`、`oauth-business`） |

Gemini 的迁移条目说明：自 2026-06-18 起 Google 在 Antigravity 中服务个人账号，Gemini CLI 会透传 Code Assist 服务器对个人账号的拒绝，因此 Kettu 不再建议「重新登录」，而是引导用户迁移。

**章节来源**
- [catalog.ts:152-155](file://src/agent-host/catalog.ts#L152-L155)
- [catalog.ts:183-205](file://src/agent-host/catalog.ts#L183-L205)
- [catalog.ts:245-250](file://src/agent-host/catalog.ts#L245-L250)
- [gemini.ts:20-27](file://src/agent-host/agents/gemini.ts#L20-L27)
- [antigravity.ts:46-51](file://src/agent-host/agents/antigravity.ts#L46-L51)
- [fake-agent.ts:12-13](file://src/agent-host/agents/fake-agent.ts#L12-L13)

### 限额与上下文能力字段

| 字段 | 说明 | 当前使用者 |
|---|---|---|
| `limitsReason` | 限额来源的说明类型，供界面解释「限额从哪来」。取值包括 `vendor-disallows`、`harness-does-not-offer`、`administrator-managed`、`model-provider-managed`、`not-yet-supported`、`console-managed`。 | Pi（`model-provider-managed`）、Gemini（`vendor-disallows`）、OMP（`not-yet-supported`） |
| `readsContext` | 是否支持从本地会话存储直接读取精确的上下文分类构成，无需中断当前回合。 | Antigravity |
| `contextEstimates` | 是否在上下文弹窗中展示可加载 Skills 与 MCP 工具定义的 token 估算。 | Antigravity |

这两个上下文开关默认不开启，避免对不支持的 Harness 展示不可靠数据。

**章节来源**
- [catalog.ts:152, 210-216](file://src/agent-host/catalog.ts#L152-L216)
- [agent-host.ts:316-323](file://src/shared/agent-host.ts#L316-L323)
- [pi.ts:21](file://src/agent-host/agents/pi.ts#L21)
- [gemini.ts:5](file://src/agent-host/agents/gemini.ts#L5)
- [omp.ts:5](file://src/agent-host/agents/omp.ts#L5)
- [antigravity.ts:55-57](file://src/agent-host/agents/antigravity.ts#L55-L57)

### 模型注记字段：modelNotes

`modelNotes` 是 Kettu 对某 Agent 可选模型的已知信息，用于工作流步骤挑选执行者。每条 `ModelNote` 包含：

| 成员 | 说明 |
|---|---|
| `match` | 小写的模型 id 或菜单值列表，例如 `claude-opus-5-5`、`opus`。 |
| `name` | 展示名。 |
| `rank` | 在同一 Harness 内的排序，1 为最小。 |
| `price` | 可选，单位「美元 / 百万 token」，含输入、输出。 |
| `note` | 一句话说明适用场景。 |

Claude Code 定义了四档：Haiku 5.5（rank 1）、Sonnet 5.5（rank 2）、Opus 5.5（rank 3）、Fable 5.2（rank 4），并各自带有价格与适用场景。Codex 也定义了四档（Luna/mini、Terra、Sol、Astra），但因尚无确认价格而只给出排序与说明。

**章节来源**
- [catalog.ts:219-228](file://src/agent-host/catalog.ts#L219-L228)
- [claude-code.ts:52-80](file://src/agent-host/agents/claude-code.ts#L52-L80)
- [codex.ts:25-54](file://src/agent-host/agents/codex.ts#L25-L54)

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
| 配置目录 | `configVariable: CLAUDE_CONFIG_DIR` | 无 |
| MCP | `mcpConfig: { project: '.mcp.json' }`，`defersMcpTools: true` | 无 |
| 账号 | `reportsAccount: true` | `reportsAccount: true`，`pageSignIns: ['fake-page-login']` |
| 模型注记 | 4 条 `ModelNote` | 无 |
| 安装提示 | `detect.hint.claudeCode` + 官方 setup 文档 | `detect.hint.fakeAgent` + ACP 官网 |

这个对照说明：**最小定义只需要 5 个字段，复杂特性全部选填**。fake agent 只补了账号与页面登录能力，就能作为协议测试替身。

**章节来源**
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)
- [catalog.ts:252-254](file://src/agent-host/catalog.ts#L252-L254)

## LaunchKind 的四种形态

### 语义差异

| 形态 | 字段 | 运行方式 | 当前目录中的使用者 |
|---|---|---|---|
| `package` | `package`、`perSession?`、`library?`、`fromVendor?`、`minimum?`、`updates?`、`args?`、`env?`、`command?`、`installedAt?` | 从 npm 安装到数据目录，用用户 Node.js 运行；`library` 不运行进程，由 Driver 把入口模块加载进 agent host | Claude Code、Gemini |
| `binary` | `command`、`args`、`perSession?`、`sessionFlag?`、`sessionArgs?` | 直接运行厂商可执行文件；`perSession` 时经会话路由启动，使每个会话在自己的文件夹中运行 | Codex、Pi、Antigravity、OMP |
| `uvx` | `package`、`args`、`minimum?` | 以 `uvx <package>==<version> <args>` 运行，首次使用才安装 | 当前无内置定义使用 |
| `node-script` | `script` | 用 Electron 自带 Node.js 运行脚本，机器上无需 Node.js | fake agent |

`uvx` 形态与 `requiresUv` 字段仍保留在类型中，但当前六个受支持 Harness 都不属于这一形态。

### package 的版本从哪里来

这是最容易误解的一点：**定义文件从不写死版本号，除非它本身就是「内置版本」的兜底策略**。package 的版本来源是：

1. Agent Registry：按 `registryId` 查到的条目及其版本列表；
2. 内置版本表 `harness-versions.json`：当 Harness 不在 Registry 以 Kettu 的方式提供时使用；
3. 兼容性清单 `harness-manifest`：决定用户自己的程序版本是否可运行。

`catalog.ts` 中 package 形态的注释明确写到：「Its version comes from the Registry or the bundled versions, never from here.」`harness-versions.ts` 的 `VersionDef` 只从定义中取 `id`、`registryId`、`launch`、`installs` 四项用于选版本。

安装后的实际位置由 `packageDir()` 计算：`<adaptersDir>/<id>/<version>/node_modules/<package>`。

### package 的修饰字段

| 字段 | 用途 |
|---|---|
| `perSession` | 经会话路由启动，为每个会话单开适配器进程。`displayCommand()` 显示为 `node [sessionRouterPath, 'node', entry, ...args]`。 |
| `library` | 不启动进程，Driver 把入口模块加载进 agent host。Claude Code 属于此列。 |
| `fromVendor` | 表示「Kettu 安装的那个包并不在 Registry 中」：内置版本是可运行的最老版本，npm 上更新的版本作为更新候选。 |
| `minimum` | 可接受的最老版本；Registry 中更老的版本不会被采用。 |
| `updates` | 与 `fromVendor` 搭配时，表示更新可移动到的 npm 版本范围。Claude Code 为 `~0.3.314`，即只在小版本内更新。 |
| `command` | 该包为终端用户安装的命令名；用户自己安装的版本若落在 `updates` 与 `minimum` 之间、且未被兼容清单拦下，就会替代 Kettu 的安装并以相同 `args` 运行。Gemini 声明 `command: 'gemini'`。 |
| `installedAt` | 厂商安装器在非 Windows 上把命令放到用户主目录下的路径片段。 |
| `args` | 传给入口的参数；对 ACP 适配器而言，通常用于打开 ACP 模式。Gemini 使用 `['--acp']`。 |
| `env` | 仅对该 Agent 启动生效的变量。 |

`programRange(launch)` 会把 `updates` 与 `>=minimum` 拼成一个 npm 范围，用来判断用户自己的程序版本是否进入「可替代 Kettu 安装」的区间。

### binary 的会话标志

`binary` 形态的 `perSession` 让会话路由在每个会话自己的文件夹中启动程序。Antigravity 是最完整的例子：

- `perSession: true`：每个会话一个进程；
- `sessionFlag: '--dangerously-skip-permissions'`：Kettu 请求全权限时追加的单个布尔标志；
- `sessionArgs: ['--app-data-dir']`：Kettu 请求时追加的带值参数。

路由参数名由 `catalog.ts` 顶部的常量定义：`FOLDER_PER_SESSION = '--folder-per-session'`、`--session-flag=`、`--session-arg=`。注释补充了一个重要细节——只有在程序的帮助输出确实列出这些标志后才会追加，避免对不支持的版本强加参数。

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
- [catalog.ts:53-100](file://src/agent-host/catalog.ts#L53-L100)
- [catalog.ts:332-377](file://src/agent-host/catalog.ts#L332-L377)
- [catalog.ts:487-518](file://src/agent-host/catalog.ts#L487-L518)
- [catalog.ts:825-828](file://src/agent-host/catalog.ts#L825-L828)
- [antigravity.ts:14-21](file://src/agent-host/agents/antigravity.ts#L14-L21)

**章节来源**
- [catalog.ts:53-100](file://src/agent-host/catalog.ts#L53-L100)
- [catalog.ts:321-329](file://src/agent-host/catalog.ts#L321-L329)
- [catalog.ts:825-828](file://src/agent-host/catalog.ts#L825-L828)

## AgentProtocol 与 preferredProtocol

### 协议枚举

`AgentProtocol` 是封闭的字符串联合，共 5 个值：

| 协议 | 含义 | 目录中的例子 | Driver |
|---|---|---|---|
| `acp` | Agent Client Protocol，默认协议 | Antigravity、OMP、fake agent | `ACP_DRIVER` |
| `acp-folders` | 带文件夹隔离的 ACP | Gemini | `ACP_FOLDERS_DRIVER` |
| `claude-sdk` | Claude Agent SDK | Claude Code | `CLAUDE_SDK_DRIVER` |
| `codex-app-server` | Codex App Server | Codex | `CODEX_DRIVER` |
| `pi-rpc` | Pi RPC | Pi | `PI_DRIVER` |

`protocolOf(def)` 的语义只有一行：**未声明 `protocol` 就返回 `acp`**。因此 Antigravity、OMP 与 fake agent 都不写 `protocol`，只在偏离 ACP 时才显式标注。

历史上的 `cline-sdk`、`dsh-sdk`、`opencode-server`、`zcode-cli` 已从枚举与 `DRIVERS` 映射中删除；Cline、DeepSeek、OpenCode、ZCode 的定义模块也已不存在。

**章节来源**
- [catalog.ts:102](file://src/agent-host/catalog.ts#L102)
- [catalog.ts:252-254](file://src/agent-host/catalog.ts#L252-L254)
- [drivers.ts:12-18](file://src/agent-host/drivers.ts#L12-L18)
- [claude-code.ts:12-14](file://src/agent-host/agents/claude-code.ts#L12-L14)
- [codex.ts:7-10](file://src/agent-host/agents/codex.ts#L7-L10)
- [pi.ts:23-26](file://src/agent-host/agents/pi.ts#L23-L26)
- [gemini.ts:9-11](file://src/agent-host/agents/gemini.ts#L9-L11)

### PreferredProtocol 与驱动章节的关系

`PreferredProtocol` 描述「Harness 自带的接口，只要能用就优先用」：

- `protocol`：首选协议；
- `checked`：默认采用该协议的版本范围（npm 范围），从「被检查过的版本」到「下一个大版本」，因为 Harness 的检查会持续观察该区间。

接口契约（本章只说明到此，不展开实现）：

1. 版本在 `checked` 内或兼容清单放行，且未被清单拦下 → 使用首选协议；
2. 版本为 `null`、恰好是上次启动失败的版本、超出 `checked` 且未被清单放行、或被清单拦下 → 回退到定义声明的 `protocol`（未声明则为 `acp`）；
3. 无论走哪条路径，会话对用户呈现一致。

`drivers.ts` 的选择顺序为：显式选择 → 覆盖表中的 `protocols[id]` → `protocolOf(def)`；`preferredProtocol()` 只负责计算「这次是否改用首选接口」。当前六个定义都没有声明 `preferred`，因此这条路径暂时不会被内置目录触发，但接口与测试替身仍然可用。

**章节来源**
- [catalog.ts:110-117](file://src/agent-host/catalog.ts#L110-L117)
- [drivers.ts:31-62](file://src/agent-host/drivers.ts#L31-L62)

## catalog 的辅助能力

`catalog.ts` 不只是类型与数组，还导出若干纯函数，把定义翻译成运行期需要的信息。

### carriesAgents()

判断一个定义是否具备「承载附加 Agent」的目录机制：判据是 `configVariable` 或 `configFlag` 任一存在。当前为真的只有 Claude Code、Codex（变量式）与 Antigravity（标志式）。

需要注意区分两个概念：

- `carriesAgents()` 描述「定义是否提供了搬移配置目录的手段」；
- `MULTI_AGENT_HARNESSES = ['claude-code', 'codex', 'antigravity']` 才是「允许创建 `<harness>~<slug>` 附加 Agent」的白名单，设置校验（`settings-schema.ts`、`agent-folders.ts`）直接使用它。

**章节来源**
- [catalog.ts:267-269](file://src/agent-host/catalog.ts#L267-L269)
- [agents.ts:142](file://src/shared/agents.ts#L142)
- [settings-schema.ts:1872](file://src/main/settings-schema.ts#L1872)
- [agent-folders.ts:104](file://src/main/agent-folders.ts#L104)

### configFolders()

把「设置中的配置目录」与「定义中的变量名」拼成 `ConfigFolder` 映射：

1. 遍历 catalog：若定义有 `configVariable` 且 `settings.agents[id].configDir` 存在，生成 `{ variable, path }`；
2. 遍历 `settings.addedAgents`：用 `harnessOf(agent.id)` 找到所属 Harness 定义，若其有 `configVariable`，则以 added agent 自己的 `configDir` 生成条目。

返回值被 `host.ts` 在初始化时交给 `EnvironmentService.setConfigFolders()`，在构造环境时按 Agent 注入对应的配置目录变量。由于只检查 `configVariable`，Antigravity 的附加 Agent 不会出现在该映射中；它的目录由 `configFlag` 在命令行上指定。

**章节来源**
- [catalog.ts:271-292](file://src/agent-host/catalog.ts#L271-L292)
- [host.ts:988-991](file://src/agent-host/host.ts#L988-L991)
- [antigravity.ts:41-44](file://src/agent-host/agents/antigravity.ts#L41-L44)

### packageDir()

只对 `package` 形态有效，返回安装后的包目录：

`<adaptersDir>/<id>/<version>/node_modules/<launch.package>`

非 package 形态返回 `null`。它把「定义」与「磁盘布局」解耦：定义只说包名，路径由函数统一推导，供显示命令与检测使用。

**章节来源**
- [catalog.ts:321-329](file://src/agent-host/catalog.ts#L321-L329)

### EXTENSIONS_FOLDER

常量 `.extensions`，表示 Driver 为某个 Agent 写入的 Kettu 自有文件所在目录，例如 Pi 的扩展。它与安装目录同级，但用途不同：安装目录是厂商产物，扩展目录是 Kettu 的补充件。

**章节来源**
- [catalog.ts:318](file://src/agent-host/catalog.ts#L318)

### displayCommand()

把定义渲染为用户可读的命令行，同时可用于构造终端登录命令。行为要点：

| 情形 | 输出 |
|---|---|
| 有 `binaryOverride`、无 `cli`、且为 package/uvx | 直接使用覆盖的可执行文件，参数取 `launch.args` |
| package 且 `library` | 命令为入口模块路径，无参数 |
| package 且 `perSession` 且有路由路径 | 参数前缀为 `[sessionRouterPath, 'node']`，命令仍为 `node` |
| package 普通 | `node <entry> <args>` |
| binary | `binaryOverride ?? launch.command` |
| uvx | `uvx <package>==<version> <args>` |
| node-script | `<nodeRuntime.command> <script>` |

当传入 `version` 时，package 的 entry 会替换为 `packageDir()` 推导的真实路径；未安装时退化为包名。环境变量按形态合并：package 合并 `def.env` 与 `launch.env`，binary/uvx 取 `def.env`，node-script 取运行时的 `env`。

**章节来源**
- [catalog.ts:332-377](file://src/agent-host/catalog.ts#L332-L377)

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
- [catalog.ts:230-243](file://src/agent-host/catalog.ts#L230-L243)

**章节来源**
- [catalog.ts:230-243](file://src/agent-host/catalog.ts#L230-L243)

## 最小模板与 fake-agent 全貌

### 最小 AgentDefinition 模板

新增 Agent 时，可以从下面这份「字段骨架」开始，只保留必填项与一个最简 launch：

```ts
import type { AgentDefinition } from '../catalog'
import { MY_CLI } from '../installed-cli'

export const MY_AGENT: AgentDefinition = {
  id: 'my-agent', // 需先把 my-agent 加入 HarnessId 联合与 HARNESS_IDS
  name: 'My Agent',
  registryId: 'my-agent-acp',
  launch: { kind: 'binary', command: 'my-agent', args: ['acp'] },
  install: { hint: 'detect.hint.myAgent', url: 'https://example.com/setup' },
  cli: MY_CLI,
}
```

要点：

- `id` 的类型是 `HarnessId`，新增值必须同时进入 `shared/agents.ts` 的联合类型与 `HARNESS_IDS`；
- `id` 必须唯一，并与设置、状态缓存中的键一致；
- `registryId` 必须能在 Registry 中找到，或通过 `fromVendor` / 内置版本表提供兜底；
- `install.hint` 是 i18n 键，需要同步补充语言资源；
- `protocol` 不写即为 `acp`；
- 其余字段按需增加，不要为了「完整」而填无意义的值。

### fake-agent 定义全貌

`fake-agent.ts` 只有 16 行，核心是一个接收脚本路径并返回定义的函数：

```ts
import type { AgentDefinition } from '../catalog'

export function fakeAgent(script: string): AgentDefinition {
  return {
    id: 'fake-agent',
    name: 'Fake agent',
    registryId: 'fake-agent',
    launch: { kind: 'node-script', script },
    install: {
      hint: 'detect.hint.fakeAgent',
      url: 'https://agentclientprotocol.com',
    },
    reportsAccount: true,
    pageSignIns: ['fake-page-login'],
  }
}
```

逐字段如下：

| 字段 | 值 | 说明 |
|---|---|---|
| `id` | `fake-agent` | 测试专用 id，同时在 `HARNESS_IDS` 中 |
| `name` | `Fake agent` | 展示名 |
| `registryId` | `fake-agent` | 不参与真实 Registry 安装 |
| `protocol` | 未声明 | 因此默认 `acp` |
| `launch.kind` | `node-script` | 用 Electron 自带 Node 运行 |
| `launch.script` | 参数 `script` | 由 `main` 传入 `tools/fake-agent/main.ts` |
| `install.hint` | `detect.hint.fakeAgent` | 提示文案键 |
| `install.url` | `https://agentclientprotocol.com` | ACP 官网 |
| `reportsAccount` | `true` | 启动时报告账号 |
| `pageSignIns` | `['fake-page-login']` | 用于测试 URL elicitation 登录 |

它没有 `configVariable`、`configFlag`、`mcpConfig`、`modelNotes`、`installs`，因此是最小可用定义的现实范例。`tools/fake-agent/` 下的脚本共同实现了一个可控的 ACP 对端，用于端到端测试。

**章节来源**
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)

## 测试、排障与新增 Agent 清单

### 测试实际覆盖了什么

目录结构本身没有独立的 `catalog.test.ts`，相关不变量分散在以下测试中：

| 测试 | 断言要点 |
|---|---|
| `host-basics.test.ts` 的 `drivers` 用例 | `buildCatalog(null)` 恰好返回六项，且顺序与协议为 `claude-code/claude-sdk`、`codex/codex-app-server`、`pi/pi-rpc`、`antigravity/acp`、`gemini/acp-folders`、`omp/acp`；传入 `'/fake-agent.ts'` 时末尾追加 `fake-agent` |
| `settings.test.ts` | `HARNESS_IDS` 长度为 7（六个生产 Harness 加 `fake-agent`） |
| `agents.test.ts` | `AgentManager` 的能力缓存防闪烁、跨目录会话列表降级持久化，以及工具暴露映射：Claude Code/Codex/Pi 为 `all`，Antigravity/Gemini 为 `core` |
| `storage.test.ts` | `isAgentId` 拒绝历史记录中的旧 Agent id，允许合法的新 id |

也就是说，`agents.test.ts` **并不是**对 catalog 做静态校验的文件。`id` 唯一、`registryId` 正确、名称与 `launch` 合法这些结构性约束，主要由 TypeScript 类型系统与运行期消费方兜底：

- `id` 的类型是 `HarnessId`，非法值无法通过编译；
- `registryId` 在版本解析时被检查，缺失会给出明确原因；
- `harness-checks/check.mjs` 通过 `buildCatalog(null)` 建立 id 到定义的映射，找不到某个 Harness 时直接抛错；
- `harness-checks/codex-schema.mjs` 也直接按 `id === 'codex'` 从目录中取定义；
- `host.ts` 构造 `AgentManager` 时传入 catalog，状态与设置均以 `id` 为键，重复 id 会导致不可预期的覆盖。

如果你希望新增一条「目录静态不变量」测试，最合适的位置是新增 `catalog.test.ts`，而不是塞进现有的 AgentManager 测试。

**章节来源**
- [host-basics.test.ts:66-83](file://src/agent-host/integration/host-basics.test.ts#L66-L83)
- [settings.test.ts:149](file://src/main/settings.test.ts#L149)
- [agents.test.ts:362-378](file://src/agent-host/agents.test.ts#L362-L378)
- [storage.test.ts:442-444](file://src/agent-host/storage.test.ts#L442-L444)
- [check.mjs:40](file://tools/harness-checks/check.mjs#L40)
- [codex-schema.mjs:332](file://tools/harness-checks/codex-schema.mjs#L332)
- [host.ts:988-990](file://src/agent-host/host.ts#L988-L990)

### 新增 Agent 的最小改动清单

当前目录只维护六个受支持 Harness，因此「新增 Agent」实际上意味着「新增一个受支持 Harness」。最小改动如下：

1. **扩展 Harness 身份**：在 `src/shared/agents.ts` 的 `HarnessId` 联合与 `HARNESS_IDS` 中加入新 id。若该 Harness 需要承载附加 Agent，再加入 `MULTI_AGENT_HARNESSES`。
2. **新建定义文件**：在 `src/agent-host/agents/` 下新增 `xxx.ts`，导出 `XXX: AgentDefinition`。至少提供 `id`、`name`、`registryId`、`launch`、`install`。
3. **在 `catalog.ts` 中 import**：按字母顺序加入 import 区。
4. **加入 `buildCatalog` 数组**：位置决定界面顺序；当前顺序为 claude-code、codex、pi、antigravity、gemini、omp。
5. **加入 re-export 块**：保持「从 catalog 读取定义」的约定。
6. **补能力矩阵**：`HARNESS_CAPABILITIES` 是 `Partial<Record<HarnessId, HarnessCapabilityMap>>`；未收录的 Harness 在 `resolveHarnessCapabilities()` 中全部按 `UNAVAILABLE` 处理。新增 Harness 必须补一份矩阵，否则设置页会把所有能力显示为不可用。
7. **确认版本来源**：
   - 若包在 Registry 中，确认 `registryId` 正确；
   - 若不在 Registry 而以 Kettu 自带版本为准，设置 `fromVendor` 并在 `harness-versions.json` 中补充内置版本；
   - 若是自带版本且需要限制更新范围，补充 `updates` 与 `minimum`。
8. **按需补充配套**：
   - 配置目录隔离：`configVariable`（并在 `CONFIG_VARIABLES` 中登记）或 `configFlag`；
   - 用户自带 CLI：在 `installed-cli.ts` 增加对应 `AdapterCli`；
   - 模型注记：补充 `modelNotes`；
   - 工具暴露：确认 `defersMcpTools` / `toolGateway` 是否符合该 Harness 的行为。
9. **检查脚本与夹具**：若该 Harness 要进入 `tools/harness-checks` 的检查矩阵，确认 `check.mjs` 能通过 id 找到它；必要时更新检查清单、`harness-versions.json`，以及 `settings.test.ts` 中 `HARNESS_IDS` 的长度断言。
10. **测试**：至少验证目录顺序与协议（`host-basics.test.ts`）、检测结果、工具列表映射与（若适用）配置目录注入。

**章节来源**
- [agents.ts:142](file://src/shared/agents.ts#L142)
- [catalog.ts:256-265](file://src/agent-host/catalog.ts#L256-L265)
- [harness-capabilities.ts](file://src/shared/harness-capabilities.ts)
- [host-basics.test.ts:66-83](file://src/agent-host/integration/host-basics.test.ts#L66-L83)
- [settings.test.ts:149](file://src/main/settings.test.ts#L149)

### 排障速查

| 现象 | 可能原因 | 排查方向 |
|---|---|---|
| 列表中没有某 Agent | 未加入 `buildCatalog` 数组或未 import | 检查 `catalog.ts` 三处：import、数组、re-export |
| 历史记录里的 `deepseek`、`codebuddy`、`zcode` 无法重新启用 | 这些 Harness 已停用，只保留在 `RETIRED_HARNESS_IDS` 中 | `isStoredAgentId` 可识别旧记录，`isAgentId` 拒绝，因此只能展示旧数据，不能新建 |
| 新增的 `harness~slug` 被设置校验拒绝 | Harness 不在 `MULTI_AGENT_HARNESSES` | 目前只有 `claude-code`、`codex`、`antigravity` 允许附加 Agent |
| 设置页能力清单全部显示不可用 | `HARNESS_CAPABILITIES` 中缺少该 Harness | 它是 `Partial Record`，缺失项在 `resolveHarnessCapabilities()` 中落到 `UNAVAILABLE` |
| 版本解析失败，提示 registry 不含该条目 | `registryId` 写错或该 Harness 需要 `fromVendor` | 对照版本解析的原因文案 |
| 打包后缺少 Fake agent | 未设置 `KETTU_FAKE_AGENT` | 检查 `main` 的初始化消息 |
| package Agent 报缺 Node.js | `requiresNode` 不满足或用户 Node 过旧 | 查看检测状态 `node-missing` / `node-outdated` |
| 配置没有按 Agent 隔离 | 缺少 `configVariable` / `configFlag`，或该 Harness 本就不在 `MULTI_AGENT_HARNESSES` | 检查 `carriesAgents()` 与 `configFolders()` 输出 |
| 全部工具被一次性列出或只列核心 | `defersMcpTools` / `toolGateway` 配置与预期不符 | 参考 `agents.test.ts` 的工具列表用例 |
| 模型注记匹配不上 | 模型值带 `[...]` 或 `-YYYYMMDD` 后缀未归一化，或 `match` 未用小写 | 按 `modelNoteOf()` 的四步规则核对 |
| Fake agent 走了错误协议 | 误加了 `protocol` 字段 | 删除该字段即回到 `acp` |

**章节来源**
- [catalog.ts:256-292](file://src/agent-host/catalog.ts#L256-L292)
- [agents.ts:160-195](file://src/shared/agents.ts#L160-L195)
- [harness-capabilities.ts:313-330](file://src/shared/harness-capabilities.ts#L313-L330)
- [agents.test.ts:362-378](file://src/agent-host/agents.test.ts#L362-L378)
- [agent-host.ts:460-462](file://src/main/agent-host.ts#L460-L462)

## 边界说明：本章不含安装逻辑

catalog 与 `agents/*.ts` 是**声明层**。它们描述「这个 Agent 需要什么、怎么启动、装在哪、如何提示用户」，但不执行下载、解压、npm 安装或写入磁盘（`folderConfigOff` 这种准备配置文件的声明式回调除外，它由启动流程调用）。

`catalog.ts` 中确实有 `detectAgent()` 与 `detectInstall()`，但它们只做**检测规划**：把定义加上环境、版本选择与兼容清单，计算出一个 `Detection`（可用、未安装、缺 Node、Node 过旧），供 `AgentManager` 广播状态与决定是否启动。它们不会自行安装；真正执行安装的模块在兄弟章节：

- `agents.ts`：检测编排、懒启动、每 Agent 单进程、空闲停止、崩溃计数、登录状态、`AgentStatus` 广播；
- `adapter-install.ts`：npm 包的安装、移除与列表；
- `binary-install.ts`：厂商二进制安装路线；
- `archive-install.ts`：发布归档的安装与路径；
- `uvx-install.ts`：uv 包版本读取与安装；
- `agent-updates.ts`：版本检查与更新决策；
- `harness-manifest.ts`：兼容性清单规则。

`catalog.ts` 中虽然还包含 `displayCommand()`、`packageSpec()`、`librarySpec()`、`installedSpec()`、`binaryProgramOf()`、`userProgramFound()` 等「启动描述构造」辅助，但它们的作用是把定义翻译成 `LaunchSpec`，供检测与启动模块使用，而不是自行启动进程。理解这条边界，就不会在错误的层里寻找安装实现。

**章节来源**
- [catalog.ts:1-4](file://src/agent-host/catalog.ts#L1-L4)
- [catalog.ts:300-518](file://src/agent-host/catalog.ts#L300-L518)
- [catalog.ts:944-1303](file://src/agent-host/catalog.ts#L944-L1303)
- [agents.ts:1191-1201](file://src/agent-host/agents.ts#L1191-L1201)

## 结论

`catalog.ts` 用一份 `AgentDefinition` 契约，把六个受支持的 Harness（`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`）与一个条件注入的 fake agent 组织成有序、可枚举、可检测、可启动的注册表：

- **可枚举**：`buildCatalog()` 返回数组，顺序即展示顺序；`fake-agent` 只在开发与测试中追加；
- **可检测**：`LaunchKind` 与 `displayCommand()`、`packageDir()` 把定义翻译成磁盘路径与命令行；
- **可启动**：`protocol` 决定 Driver（当前只有五种协议、五个 Driver），`launch` 决定进程或模块；
- **可扩展**：新增受支持 Harness 需要「共享身份 + 定义文件 + catalog 三处登记 + 能力矩阵」；附加 Agent 只能挂在 `claude-code`、`codex`、`antigravity` 下，历史 Agent 记录只通过 `isStoredAgentId` 保留可读性。

最重要的心智模型是：**定义文件只声明，不执行；版本来自 Registry 或内置表，不来自定义；安装与检测属于兄弟章节。** 掌握这一点后，阅读 `agents/*.ts` 与排障都会变得直接。