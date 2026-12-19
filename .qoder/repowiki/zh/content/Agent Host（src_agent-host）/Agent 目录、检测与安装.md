# Agent 目录、检测与安装

<cite>
**本文引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [agents/claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [agents/codex.ts](file://src/agent-host/agents/codex.ts)
- [agents/pi.ts](file://src/agent-host/agents/pi.ts)
- [agents/antigravity.ts](file://src/agent-host/agents/antigravity.ts)
- [agents/gemini.ts](file://src/agent-host/agents/gemini.ts)
- [agents/omp.ts](file://src/agent-host/agents/omp.ts)
- [agents/fake-agent.ts](file://src/agent-host/agents/fake-agent.ts)
- [find-command.ts](file://src/agent-host/find-command.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [registry.ts](file://src/agent-host/registry.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [desktop-app-binary.ts](file://src/agent-host/desktop-app-binary.ts)
- [codex-binary.ts](file://src/agent-host/codex-binary.ts)
- [shell-env.ts](file://src/agent-host/shell-env.ts)
- [versions.ts](file://src/agent-host/versions.ts)
- [i18n.ts](file://src/agent-host/i18n.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [agent-details.ts](file://src/agent-host/agent-details.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [agents.ts（shared）](file://src/shared/agents.ts)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [package.json（harnesses 工具）](file://tools/harnesses/package.json)
</cite>

## 目录

1. [引言](#引言)
2. [模块边界与总体结构](#模块边界与总体结构)
3. [Agent 目录：定义与启动规格](#agent-目录定义与启动规格)
4. [catalog.ts：聚合、启动与可用性](#catalogts聚合启动与可用性)
5. [命令探测：findCommand 与 findCommands](#命令探测findcommand-与-findcommands)
6. [已安装 CLI：installed-cli.ts](#已安装-cliinstalled-clits)
7. [Harness 兼容规则：harness-manifest.ts](#harness-兼容规则harness-manifestts)
8. [版本数据与选择策略：harness-versions.ts](#版本数据与选择策略harness-versionsts)
9. [安装通道](#安装通道)
10. [排障指南](#排障指南)
11. [结论](#结论)
12. [附录：字段与状态速查](#附录字段与状态速查)

## 引言

Kettu 把每一个可接入的编码 Agent 描述成一份**目录定义**（`AgentDefinition`），再由统一的**检测流程**判断这台电脑上该 Agent 能不能运行、应当运行哪个程序、哪个版本，以及缺什么条件。目录定义只描述“它是什么、怎么启动、需要什么”，检测则把这套描述与当前平台、环境变量、用户设置、Node.js 版本、已安装适配器、已安装归档、Harness 兼容规则组合起来，产出一个可执行的 `LaunchSpec` 或一条可读的不可用原因。

本页覆盖两件事：

- **目录**：`agents/` 下一个 Agent 一个模块，`catalog.ts` 把它们聚合成完整清单，并给出启动种类、协议、环境变量、检测与安装提示等字段的含义。
- **检测与安装**：`find-command.ts` 如何像 shell 一样在 PATH 上找程序；`installed-cli.ts` 如何找到用户已有的 CLI 并读取版本；`harness-manifest.ts` 如何按规则放行或拦截某个版本；`harness-versions.ts` 如何从离线版本数据、ACP Registry 与兼容清单中选出要安装的版本；以及二进制、归档、uvx、适配器四条安装通道的约束与校验。

当前目录只保留六个内置 Harness：Claude Code、Codex、Pi、Google Antigravity、Gemini CLI 与 OMP；`fake-agent` 仍按 `fakeAgentPath` 条件注入，用于测试与开发。较早版本中出现过、现在已移除的 Harness 标识不再产生新的定义，也不能被选为新建会话或新增 Agent；相关标识只为读取既有设置、会话与工具日志而保留。

这里的“安装”全部发生在本机。适配器安装在用户数据目录下的安装根目录，版本数据 `harness-versions.json` 随应用离线携带，兼容清单与 Registry 只是版本元数据来源，不涉及远端账户服务。文中涉及研究类输出时，均不构成投资建议。

## 模块边界与总体结构

Agent 目录、检测与安装集中在 `src/agent-host/`，彼此关系可以概括为四层：定义层、元数据层、探测层、安装层。

```mermaid
graph TB
    subgraph 定义层
        DEFS["agents/*.ts<br/>六个内置定义 + fakeAgent 工厂"]
        CAT["catalog.ts<br/>聚合、启动规格、检测"]
    end

    subgraph 元数据层
        JSON["harness-versions.json<br/>离线版本数据"]
        HV["harness-versions.ts<br/>版本选择"]
        HM["harness-manifest.ts<br/>兼容规则与签名"]
        REG["registry.ts<br/>ACP Registry 读取"]
    end

    subgraph 探测层
        FC["find-command.ts<br/>PATH 与可执行文件"]
        IC["installed-cli.ts<br/>用户 CLI 发现与版本"]
        DAB["desktop-app-binary.ts<br/>桌面应用识别"]
        SE["shell-env.ts<br/>Node 与配置目录"]
    end

    subgraph 安装层
        AD["adapter-install.ts<br/>包式适配器"]
        AR["archive-install.ts<br/>归档安装"]
        UI["uvx-install.ts<br/>uvx 版本记录"]
        BI["binary-install.ts<br/>二进制/归档下载与校验"]
    end

    DEFS --> CAT
    JSON --> HV
    REG --> HV
    REG --> HM
    HV --> CAT
    HM --> CAT
    FC --> IC
    FC --> CAT
    IC --> CAT
    DAB --> IC
    DAB --> CAT
    SE --> CAT
    CAT --> AD
    CAT --> AR
    CAT --> UI
    CAT --> BI
```

**图表来源**
- [catalog.ts:1-380](file://src/agent-host/catalog.ts#L1-L380)
- [harness-versions.ts:1-140](file://src/agent-host/harness-versions.ts#L1-L140)
- [installed-cli.ts:1-350](file://src/agent-host/installed-cli.ts#L1-L350)

**章节来源**
- [catalog.ts:1-380](file://src/agent-host/catalog.ts#L1-L380)
- [harness-versions.ts:1-140](file://src/agent-host/harness-versions.ts#L1-L140)

## Agent 目录：定义与启动规格

### 目录组织

`src/agent-host/agents/` 下每个文件导出一个常量定义：

| 文件 | 导出 | Harness 标识 |
|---|---|---|
| `agents/claude-code.ts` | `CLAUDE_CODE` | `claude-code` |
| `agents/codex.ts` | `CODEX` | `codex` |
| `agents/pi.ts` | `PI` | `pi` |
| `agents/antigravity.ts` | `ANTIGRAVITY` | `antigravity` |
| `agents/gemini.ts` | `GEMINI` | `gemini` |
| `agents/omp.ts` | `OMP` | `omp` |
| `agents/fake-agent.ts` | `fakeAgent(script)` 工厂 | `fake-agent` |

`catalog.ts` 在文件顶部逐个导入这些常量，并在 `buildCatalog(fakeAgentPath)` 中按固定顺序组成数组：

```text
[CLAUDE_CODE, CODEX, PI, ANTIGRAVITY, GEMINI, OMP]
```

这个数组的顺序就是界面上的默认顺序。`fakeAgent` 是唯一的条件项：只有主进程传入伪造 Agent 的脚本路径时才追加到数组末尾，用于测试与开发，不会出现在正常构建的清单里。

目录并不只包含“Kettu 能替用户安装的 Agent”。一个定义可以完全没有 Kettu 自有的安装通道，只依赖用户自己安装的 CLI；也可以是随 Electron 自带 Node.js 运行的脚本。定义负责声明，具体能否运行由检测决定。

当前六个定义的启动形态如下：

| Harness | 启动声明 | 协议 | 用户 CLI 规则 |
|---|---|---|---|
| Claude Code | `package`：`@anthropic-ai/claude-agent-sdk`，`library: true`，`fromVendor: true`，`updates: '~0.3.314'` | `claude-sdk` | `CLAUDE_CLI`（`claude`） |
| Codex | `binary`：`codex app-server` | `codex-app-server` | `CODEX_CLI`（`codex`） |
| Pi | `binary`：`pi --mode rpc` | `pi-rpc` | `PI_CLI`（`pi`） |
| Google Antigravity | `binary`：`agy acp`，`perSession: true` | 默认 `acp` | `AGY_CLI`（`agy`） |
| Gemini CLI | `package`：`@google/gemini-cli --acp`，`requiresNode: '>=22'` | `acp-folders` | 通过 `packageCli('gemini')` 查找用户自有命令 |
| OMP | `binary`：`omp acp` | 默认 `acp` | 无 `cli` 规则，直接在 PATH 上找 `omp` |
| Fake agent | `node-script`：传入的脚本 | 默认 `acp` | 无 |

**章节来源**
- [catalog.ts:1-380](file://src/agent-host/catalog.ts#L1-L380)
- [agents/claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [agents/codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56)
- [agents/pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [agents/antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58)
- [agents/gemini.ts:1-29](file://src/agent-host/agents/gemini.ts#L1-L29)
- [agents/omp.ts:1-36](file://src/agent-host/agents/omp.ts#L1-L36)
- [agents/fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)

### AgentDefinition 字段

`AgentDefinition` 是目录的核心结构，字段可以分成五组。

| 字段组 | 字段 | 作用 |
|---|---|---|
| 身份 | `id`、`name`、`registryId` | `id` 是 Harness 标识，用于设置、安装目录与规则匹配；`name` 是展示名；`registryId` 是它在 ACP Registry 中的条目名 |
| 协议 | `protocol`、`preferred`、`folderConfigOff` | 默认协议与首选协议；`folderConfigOff` 关闭某个文件夹自身的配置，或在每次启动前写入指定配置文件 |
| 启动 | `launch`、`requiresNode`、`requiresUv`、`env`、`addedEnv` | 启动种类与参数、Node/uv 最低版本、每次启动追加的环境变量、附加 Agent 的隔离变量 |
| 安装与 CLI | `installs`、`cli`、`configVariable`、`configFlag`、`mcpConfig` | 厂商安装通道、用户自有 CLI 的发现规则、配置目录的迁移方式、MCP 配置文件位置 |
| 能力与提示 | `install`、`reportsAccount`、`movedAccounts`、`limitsReason`、`pageSignIns`、`mcpServersByName`、`toolGateway`、`defersMcpTools`、`modelNotes`、`sharesSignIn`、`keySignIn`、`terminalSignIn`、`readsContext`、`contextEstimates` | 安装提示、账号上报、迁移账号、限额原因、登录方式、MCP 工具策略、模型说明、上下文能力标记 |

几个容易被误解的字段需要单独解释：

- **`registryId` 不是安装地址**。它只用于在 Registry 列表中定位条目；某个 Harness 是否“跟随 Registry”由 `followsRegistry()` 判断，而不是看这个字段是否为空。
- **`install` 同时承担“提示”和“跳转”**。`hint` 是 i18n 键，缺程序或缺 Node.js 时会拼进错误说明；`url` 是未安装或缺 Node.js 时让用户打开的地址；`guide` 是厂商安装页，无论当前状态如何都可以打开；`notice` 是额外提示。
- **`configVariable` 与 `configFlag` 决定“一个 Harness 是否承载多个 Agent”**。二者只要有一个存在，`carriesAgents()` 就为真；每个附加 Agent 通过变量或启动参数拿到自己的配置目录。`configFolders()` 按 `configVariable` 建立独立目录；带 `configFlag` 的 Harness（例如 Antigravity 的 `--gemini-dir`）在启动附加 Agent 时以参数指定目录。
- **`requiresNode` 与 `requiresUv` 是下限，不是精确版本**。前者用 `satisfiesNode()` 判断，后者用 `compareVersions()` 与 uv 自己报告的版本比较。
- **`installs` 描述厂商的安装路线**，类型是 `BinaryInstalls`；它和 `launch` 是两件事：`launch` 决定“怎么运行”，`installs` 决定“Kettu 依据哪条厂商路线给出安装与更新信息”。Kettu 是否真正替用户安装自有版本，由 `installsOwn()` 另外判断。

目录里**没有** `desktop-app` 这一启动种类。桌面 GUI 应用不是一种启动方式，而是检测时需要识别并排除的对象：`desktop-app-binary.ts` 负责静态识别 GUI 可执行文件，`CliVersions` 明确不会启动桌面 GUI 去询问 `--version`，检测层遇到桌面应用会给出“这是桌面应用，请改用命令行版”的说明。

### 启动种类

`LaunchKind` 是一个联合类型，当前有四种“种类”，但通过可选字段组合出多种实际形态。

| 启动种类 | 关键字段 | 实际运行方式 | 适用场景 |
|---|---|---|---|
| `package` | `package`、`args`、`env`、`minimum`、`fromVendor`、`updates`、`command`、`installedAt` | 把 npm 包安装到安装目录，再以 `node <入口>` 启动 | 以 npm 包发布的 ACP/Agent |
| `package` + `library` | 同上，另加 `library: true` | 不启动子进程，由驱动把入口模块加载进 Agent Host | SDK 型 Agent，例如 Claude Code |
| `package` + `perSession` | 同上，另加 `perSession: true` | 经会话路由器启动，每个会话一个适配器进程 | 需要会话级隔离的 npm 包 Agent |
| `binary` | `command`、`args`、`perSession`、`sessionFlag`、`sessionArgs` | 直接运行 PATH 上的程序；带 `perSession` 时经路由器 | 独立命令行程序，例如 Codex、Pi、Antigravity、OMP |
| `binary` + 归档 | 另加 `installs.archive` | 用户没有自己的副本时，运行 Kettu 安装的归档 | 厂商只发布压缩包的 Agent |
| `uvx` | `package`、`args`、`minimum` | 以 `uvx <包>==<版本> <参数>` 运行，首次使用时由 uv 拉取 | Python 生态 Agent |
| `node-script` | `script` | 用 Electron 自带的 Node.js 运行脚本，不需要机器上装 Node.js | 内置脚本型 Agent，例如 `fakeAgent` |

`package` 的 `fromVendor` 表示“Kettu 安装的版本不是 Registry 里的最新版”：随应用携带的版本是仍能运行的最旧版本，npm 上更新的版本作为更新候选，`updates` 给出可升级的 npm 范围，`minimum` 给出可接受的最低版本。`command` 是该包向用户发布的命令名，`installedAt` 是厂商安装器在非 Windows 平台上放置命令的位置（相对用户主目录），用于 PATH 还没刷新的场景。

`binary` 的 `sessionFlag` 与 `sessionArgs` 只在程序的帮助里确实列出这些参数时才通过路由器追加；路由器参数 `--folder-per-session`、`--session-flag=`、`--session-arg=` 由 `catalog.ts` 顶部的常量定义。Antigravity 的 `sessionFlag` 是 `--dangerously-skip-permissions`，`sessionArgs` 是 `--app-data-dir`。

### LaunchSpec 字段

`LaunchSpec` 是“已经可以执行”的结果，和 `LaunchKind` 的区别在于：`LaunchKind` 是声明，`LaunchSpec` 是检测后解析出的绝对命令。

| 字段 | 含义 |
|---|---|
| `command` | 程序的绝对路径 |
| `args` | 传给程序的参数，包含脚本入口、路由器前缀、Agent 自身参数 |
| `env` | 只为这个 Agent 追加的变量，已经合并定义变量、启动变量与 CLI 变量 |
| `shell` | 是否必须经 shell 启动；只有 Windows 上解析到 `.cmd` / `.bat` 时为真 |
| `display` | 给用户看的命令、参数与环境，不一定是真正执行的路径 |
| `program` | 当 `command` 是承载会话路由器的运行时，这里放真正被路由的程序 |
| `cli` | 这次启动要交给 SDK 或直接运行的用户 CLI 路径 |
| `version` | Kettu 自己安装的版本：包、归档或 uvx 包 |

`displayCommand()` 负责“检测前”的展示：包式 Agent 会显示 `node <入口>`，带版本时入口落在 `<安装根>/<id>/<版本>/node_modules/<包>`；库式 Agent 只显示入口模块；uvx 显示 `uvx <包>==<版本>`；`node-script` 显示 Electron 运行时加脚本。

真正的启动规格由 `packageSpec()`、`librarySpec()`、`installedSpec()`、`binaryDetection()`、`routedDetection()` 构造。`packageSpec()` 负责 Windows 上的 `shell` 标记；`librarySpec()` 不产生进程；`installedSpec()` 合并 `def.env`、`launch.env` 与额外变量，库式 Agent 不要求 Node.js；`routedDetection()` 把程序包进会话路由器，并附带 `--folder-per-session`、`--session-flag`、`--session-arg`。

### 协议与首选协议

`AgentProtocol` 当前包含五个取值：

| 取值 | 含义 |
|---|---|
| `acp` | 标准 Agent Client Protocol |
| `acp-folders` | ACP 的文件夹模式；文件夹自身配置由 `folderConfigOff` 控制 |
| `claude-sdk` | 通过 Claude Agent SDK 在 Agent Host 内运行 |
| `codex-app-server` | Codex 的 app-server 协议 |
| `pi-rpc` | Pi 的 RPC 模式 |

未声明协议时 `protocolOf()` 返回 `acp`。当前定义中，Claude Code 使用 `claude-sdk`，Codex 使用 `codex-app-server`，Pi 使用 `pi-rpc`，Gemini CLI 使用 `acp-folders`；Antigravity、OMP 与 `fakeAgent` 使用默认的 `acp`。

`PreferredProtocol` 描述“Harness 自己的另一种接口”：当程序版本落在 `checked`（被验证过的 npm 范围）内，且兼容清单没有把它拦下时，优先使用这个接口；版本超出范围、被清单拦下，或首选接口启动失败后重试时，退回定义的基础协议。两种情况下会话打开方式一致，因此用户不需要感知切换。当前六个内置定义都没有声明 `preferred`，它们直接使用各自的基础协议；字段与选择逻辑仍然保留，供后续定义使用。

### Harness 标识与安装提示

`HarnessId` 是稳定标识，既用于设置中的 Agent 键，也用于安装目录、兼容清单与版本数据。`harnessOf()` 从“实例 ID”得到所属 Harness，因此附加 Agent 与默认 Agent 共享同一份定义和同一套安装。

当前目录的 `HarnessId` 集合就是六个内置定义加上条件注入的 `fake-agent`。此前目录中存在、现已移除的 Harness 标识（例如 OpenCode、ZCode 等）不再有对应定义：它们不能再被选为新建会话或新增 Agent，只为读取既有设置、会话与工具日志而保留，避免旧数据因标识消失而无法解析。

安装提示不是硬编码字符串，而是 `HostKey`，由 `i18n.ts` 的 `t()` 翻译。检测在以下位置会把提示拼进说明：找不到命令、缺 npm、缺 Node.js、需要安装 Node.js 才能安装、没有可用版本、缺少会话路由器、自定义程序不可执行、CLI 缺失或过旧、uv 过旧、uvx 版本未安装、脚本缺失。

**章节来源**
- [catalog.ts:1-380](file://src/agent-host/catalog.ts#L1-L380)
- [catalog.ts:780-1303](file://src/agent-host/catalog.ts#L780-L1303)
- [i18n.ts](file://src/agent-host/i18n.ts)

## catalog.ts：聚合、启动与可用性

### 聚合

`buildCatalog(fakeAgentPath)` 是唯一的聚合入口。它做了三件事：

1. 按固定顺序把六个内置定义放进数组：`CLAUDE_CODE`、`CODEX`、`PI`、`ANTIGRAVITY`、`GEMINI`、`OMP`；
2. 仅在 `fakeAgentPath` 非空时追加 `fakeAgent(fakeAgentPath)`；
3. 返回新数组，避免调用方修改共享常量。

重新导出列表与导入列表一一对应，因此调用方既可以从 `catalog.ts` 读取某个定义，也可以直接从 `agents/<name>.ts` 读取，不会出现两份不同来源。

`configFolders()` 把“定义里的 `configVariable`”与“设置里的配置目录”合成一张表：默认 Agent 只有在设置中显式给了 `configDir` 且定义声明了 `configVariable` 时才拥有独立目录；每个附加 Agent 则一定按其 Harness 的 `configVariable` 建立独立目录。使用 `configFlag` 的 Harness（例如 Antigravity）不在变量表中出现，而是在启动附加 Agent 时由启动参数指定目录。这就是“同一 Harness 下多个 Agent 互不污染配置”的实现方式。

### 启动命令展示

`displayCommand()` 是检测前的“预览命令”，它需要处理四种情况：

- 设置了自定义可执行文件，且定义没有自己的 CLI，启动种类是包或 uvx：直接显示自定义程序；
- 包式：库式显示入口；非库式显示 `node <入口>`，带会话路由器时显示 `node <路由器> node <入口>`；
- 二进制：显示覆盖值或定义里的命令；
- uvx：显示 `uvx <包>` 或 `uvx <包>==<版本>`；
- `node-script`：显示 Electron 运行时命令与脚本。

### 检测上下文

`DetectContext` 是检测的全部输入，可以按来源分成四类：

| 来源 | 字段 | 说明 |
|---|---|---|
| 平台与环境 | `platform`、`env`、`nodeRuntime`、`node` | 当前平台、环境变量、Electron 自带运行时、Node 探测结果 |
| 设置 | `binaryOverride`、`versions`、`manifestRule` | 用户在设置里选定的程序、本次要运行的版本、当前 Harness 的兼容规则 |
| 安装位置 | `adaptersDir`、`sessionRouterPath` | 包式与归档的安装根目录、会话路由器路径 |
| 文件与探测 | `isExecutable`、`isDesktopApp`、`isFile`、`realpath`、`installed`、`installedArchives`、`uvxVersion`、`probeCli`、`cliFiles` | 可注入的文件系统与探测函数，便于测试与按需读取 |

`adaptersDir` 是包式 Agent 与发布归档的安装根目录，也就是 `<userData>/agents`。宿主的安装根目录配置项称为 `harnessesDir`；检测时以 `adaptersDir` 的形式传入，因此开发运行与安装版只要用户数据目录不同，安装物就互不可见。

### 检测流程

`detectAgent()` 是检测总入口，顺序非常重要，因为它决定“用户自己的程序”是否优先于“Kettu 安装的程序”。

```mermaid
flowchart TD
    Start(["detectAgent"]) --> Chosen{"设置里选了自定义程序<br/>且启动种类为包或 uvx？"}
    Chosen -->|是| Exec{"文件可执行且不是桌面应用？"}
    Exec -->|否| Unusable["不可用<br/>cannot-run"]
    Exec -->|是| Own["按用户程序启动"]
    Chosen -->|否| PkgCmd{"包式、声明了 command<br/>且没有自己的 CLI？"}
    PkgCmd -->|是| UserPkg{"用户自己的命令<br/>版本与规则都通过？"}
    UserPkg -->|是| Own
    UserPkg -->|否| Install["进入 Kettu 安装检测"]
    PkgCmd -->|否| Install
    Install --> Kind{"启动种类"}
    Kind -->|package| PkgFlow["CLI → Node → npm → 路由器 → 版本"]
    Kind -->|binary| BinFlow["CLI → 自定义程序 → PATH → 归档"]
    Kind -->|uvx| UvFlow["uvx 存在 → uv 版本 → 已记录版本"]
    Kind -->|node-script| ScriptFlow["脚本存在即可用"]
    PkgFlow --> Result["返回 Detection"]
    BinFlow --> Result
    UvFlow --> Result
    ScriptFlow --> Result
    Own --> Result
    Unusable --> Result
```

**图表来源**
- [catalog.ts:780-1179](file://src/agent-host/catalog.ts#L780-L1179)
- [catalog.ts:1180-1303](file://src/agent-host/catalog.ts#L1180-L1303)

具体分支的含义如下。

**第一层：设置中的自定义程序。** 对包式与 uvx，用户选定的程序优先。检测先确认它是可执行文件，再确认它不是桌面 GUI；通过后，如果没有定义自己的 CLI，就用 `--version` 读出版本，并直接按用户程序构造启动规格。这里不检查 Harness 兼容规则，因为“用户明确选定的程序”被视为用户的选择。

**第二层：包式 Agent 的自有命令。** 如果定义声明了 `command` 且没有 `cli`（当前只有 Gemini CLI 属于这一类），检测会尝试用户自己安装的这个命令。判定条件依次是：CLI 本身没有解析问题、能读到版本、版本落在 `updates`/`minimum` 组成的范围内、并且 `usable(manifestRule, version)` 通过。任一条件不满足，就产生一个 `unused` 记录，说明“找到了但不用”的原因，然后继续走 Kettu 安装检测。这就是“用户的副本在版本合适时优先，版本不合适时不让它顶替”的机制。

**第三层：`detectInstall()` 按启动种类分流。**

- `package`：
  - 没有版本选择（`ctx.versions` 为空）时直接判定“没有可用版本”；
  - 读取已安装适配器，并用 `orderInstalls()` 排出可运行顺序；
  - 如果定义声明了 `cli`（Claude Code 即如此），先找用户 CLI，再用 `installForCli()` 选择“用户 CLI 能配合的最新安装”；
  - 库式 Agent 不要求 Node.js 运行，但安装仍需要 npm，因此 Node/npm 缺失时给出对应说明；
  - 非库式 Agent 在 Node.js 缺失、Node.js 低于 `requiresNode`、npm 缺失时分别返回 `node-missing`、`node-outdated`、`not-installed`（原因 `needs-npm`）；
  - `perSession` 且没有会话路由器时返回“缺少路由器”；
  - 最终构造 `AdapterPlan`，记录想要的版本、当前安装、Node 与 npm、以及“低于下限时的回退安装”。
- `binary`：
  - 如果定义声明了 `cli` 且用户没有设置自定义程序（Codex、Pi、Antigravity），先按 SDK 的方式找用户 CLI；找到后直接运行它，带 `perSession` 时经路由器。OMP 没有 `cli`，直接走 PATH；
  - 如果用户设置了自定义程序，先校验可执行性，再排除桌面应用；若自定义程序是脚本且定义有 `cli`，交给 `AdapterCli.resolve()` 解析 runner；
  - 否则用 `findCommands()` 按 PATH 顺序找程序，遇到桌面应用先记下并继续，找到第一个非桌面应用即用；
  - PATH 上没有时，如果定义带 `installs.archive`，按版本顺序尝试归档安装，命令必须可执行，且记录不能指向安装目录之外；
  - 全都没有时返回 `not-installed`，并附带安装提示。
- `uvx`：
  - 先找 `uvx`；找不到时原因带 `needs-uv`；
  - 没有版本选择时返回“没有可用版本”；
  - 定义声明 `requiresUv` 时先问 uv 的版本，低于下限直接说明“uv 过旧”；
  - 只有“Kettu 安装过或此前运行过”的版本才算已安装，仅 PATH 上存在 uvx 不会让 uvx Agent 自动变成已安装；
  - 已安装时以 `uvx <包>==<版本> <参数>` 启动。
- `node-script`：
  - 脚本文件存在即可用，命令是 Electron 自带的运行时；不存在时返回 `cannot-run`。`fakeAgent` 走这一支。

当前六个 Harness 中，Claude Code 与 Gemini CLI 走 `package` 分支，Codex、Pi、Antigravity 与 OMP 走 `binary` 分支；`uvx` 与带归档的 `binary` 仍是受支持的通用路径，供目录后续扩展使用。

### 可用性状态与原因

`Detection` 只有两种形态：`available` 与三种不可用状态。不可用状态的 `reason` 是 `HarnessReason`，前端据此决定“去安装”“去装 Node.js”“去升级”“换程序”等动作。

```mermaid
stateDiagram-v2
    [*] --> Available
    [*] --> NotInstalled
    [*] --> NodeMissing
    [*] --> NodeOutdated
    Available --> NotInstalled : "程序或安装被移除"
    NotInstalled --> Available : "完成安装或选择可用程序"
    NodeMissing --> Available : "安装 Node.js 或改用自带运行时"
    NodeOutdated --> Available : "升级 Node.js"
    NotInstalled --> Available : "归档安装完成"
    NodeOutdated --> NotInstalled : "版本被规则拒绝"
```

**图表来源**
- [catalog.ts:380-779](file://src/agent-host/catalog.ts#L380-L779)
- [catalog.ts:780-1303](file://src/agent-host/catalog.ts#L780-L1303)

| 状态 | 含义 | 常见原因 |
|---|---|---|
| `available` | 可以启动 | `spec` 非空；包式在目标版本未安装时 `spec` 可能为空，但安装计划存在 |
| `not-installed` | 缺程序、缺安装、缺 npm/uv、版本被拒、程序不可执行 | `HarnessReason` 的 `not-installed`、`needs-npm`、`needs-uv`、`too-old`、`cannot-run`、`no-version` |
| `node-missing` | 找不到 Node.js，或 Node.js 不回答 `--version` | `needs-node`，可能带 `unreadable: true` |
| `node-outdated` | Node.js 低于 `requiresNode` | `needs-node`，同时带最低版本与已安装版本 |

`available` 里还有几个补充字段：

- `cli`：这次真正要使用的用户 CLI；
- `release`：Kettu 自己的发布安装，归档带目录，uvx 只有版本；
- `unused`：找到了用户程序但不用，原因是 `unusable`、`range` 或 `manifest`；
- `adapter`：包式 Agent 的 `AdapterPlan`。

`AdapterPlan` 是“安装计划”，不是“已安装结果”。它包含包名、想要的版本、是否已安装、当前要运行的安装、Node/npm 路径，以及一个 `fallback`：当厂商包的下限版本装不上时，运行低于下限的最新安装。

### 用户自有程序优先

`userProgramFound()` 用 `kettuDir`（Kettu 保存自身安装的目录）判断“找到的程序是不是 Kettu 自己装的”。如果路径在安装根目录之外，就是用户自己的程序；如果用户 CLI 存在，或存在“找到但不用”的记录，也算用户程序已找到。这个判断用于设置界面展示“你已经有自己的副本”，也用于避免把 Kettu 安装物误报成用户环境。

**章节来源**
- [catalog.ts:380-779](file://src/agent-host/catalog.ts#L380-L779)
- [catalog.ts:780-1179](file://src/agent-host/catalog.ts#L780-L1179)
- [catalog.ts:1180-1303](file://src/agent-host/catalog.ts#L1180-L1303)

## 命令探测：findCommand 与 findCommands

`find-command.ts` 的目标是“像平台的 shell 一样找可执行文件，但不启动 shell”。这带来两个关键性质：探测是同步可控的、不会执行用户脚本；同时它也必须自己处理 PATH、PATHEXT、引号、大小写与去重。

### 环境读取

`getEnv()` 在 Windows 上做大小写不敏感查找，因为环境变量名在 Windows 上不区分大小写；`deleteEnv()` 在 Windows 上删除所有大小写变体。`pathEntries()` 按平台选择分隔符（Windows 是 `;`，其他平台是 `:`），并去掉 Windows 上被引号包住的目录。

### 候选名

`candidateNames()` 决定“一个命令可能对应哪些文件”：

- 非 Windows：命令名原样；
- Windows：读取 `PATHEXT`，默认 `.COM;.EXE;.BAT;.CMD`；如果命令本身已带已知扩展名，只试原样；否则为每个扩展名生成一个候选。

### 查找顺序

`findCommands()` 是一个异步生成器，按 shell 会尝试的顺序产出结果：

1. 命令是绝对路径：按候选名逐个检查可执行性，命中即产出并结束；
2. 命令包含 `/`（Windows 还包含 `\`）但不是绝对路径：不查找，直接结束，避免把相对路径当命令；
3. 否则遍历 PATH 的每一项，只接受绝对目录；对每个目录按候选名查找，命中第一个就产出；Windows 上对路径做小写去重，因此同一个文件只出现一次。

`findCommand()` 只是取 `findCommands()` 的第一个结果。**当前目录永远不会被搜索**，这一点与 `cmd.exe` 不同，目的是防止项目目录里的同名文件顶替 `npx` 之类的命令。

### 可执行判定与 shell 需求

`isExecutableFile()` 要求文件是普通文件；非 Windows 上还要求 `X_OK`，Windows 上只看扩展名，因此任何存在的文件都可以被视为可执行。

`needsShell()` 只在 Windows 上对 `.cmd` / `.bat` 返回真，原因是 Node.js 出于 CVE-2024-27980 的考虑拒绝不加 shell 直接启动这两类文件。这个标记会一路传到 `LaunchSpec.shell`，从而让上层正确处理。

### 在检测中的用法

- 包式 Agent 的入口落在安装目录里，通常不需要 PATH 查找；
- 二进制 Agent 用 `findCommands()` 遍历候选，跳过桌面应用后取第一个可用程序；
- uvx Agent 用 `findCommand('uvx')` 判断 uv 是否在 PATH；
- 用户 CLI 的发现同样以 `findCommands()` 为基础，再追加 `installedAt` 给出的厂商安装位置。

**章节来源**
- [find-command.ts](file://src/agent-host/find-command.ts)
- [catalog.ts:780-1303](file://src/agent-host/catalog.ts#L780-L1303)

## 已安装 CLI：installed-cli.ts

`installed-cli.ts` 解决的是“用户机器上已经有一个 CLI，Kettu 能不能用它、它是什么版本、该怎么启动”。它不是简单地跑 `which`，而是要把 Windows shim、脚本 runner、桌面应用误判、版本过旧等情况全部处理掉。

### CLI_FILES

`CLI_FILES` 是默认的文件访问实现，提供三个能力：

- `isFile()`：普通文件判断；
- `realpath()`：解析符号链接；
- `readText(file, limit)`：读取全文，或只读开头若干字节。

限定读取开头字节是为了解析 Windows shim 时不必读入整个文件；`SHIM_LIMIT` 设为 64 KB，注释说明 npm 与 pnpm 的 shim 都小于 1 KB。

### AdapterCli

`AdapterCli` 描述“某个 Harness 的用户 CLI 规则”：

| 字段 | 作用 |
|---|---|
| `command` | PATH 上应答的命令名 |
| `manifestId` | 当 Harness 目录 ID 旁还有单独版本化的包时，用于兼容清单匹配的键 |
| `variable` | 环境变量名；用户设置它时，这个变量就是唯一选择，版本不再拦截 |
| `installedAt(env, platform)` | 厂商安装器放置命令的位置，在 PATH 之后追加查找 |
| `pinsVersion` | SDK 是否精确固定 CLI 版本 |
| `resolve(found, platform, files, node, env)` | 把找到的文件解析成“可启动文件 + 环境变量 + 可选 runner” |
| `bundledFromDesktop(desktopFile, platform, files)` | 可选钩子：从被拦截的桌面应用二进制推导自带 CLI |
| `minimum(dir, adapterPackage, files)` | SDK 安装目录所要求的最旧 CLI，或 `null` |
| `oldest` | Harness 自己运行 CLI 时的最低版本 |

当前 `installed-cli.ts` 内置的规则只有三条，另有一个工厂函数：

| 规则 | 命令 | 关键特征 |
|---|---|---|
| `CLAUDE_CLI` | `claude` | `variable: 'CLAUDE_CODE_EXECUTABLE'`；`manifestId: 'claude-cli'`；`pinsVersion: false`；最低版本 `2.1.50`；在 `~/.local/bin/claude`、`~/.claude/local/claude` 兜底查找，Windows 上看 `%USERPROFILE%\.local\bin\claude`；SDK 以“程序”方式启动它，因此 Windows 上必须是真正的 Windows 程序 |
| `CODEX_CLI` | `codex` | `variable: 'CODEX_PATH'`；`pinsVersion: false`；最低版本 `0.166.0`；在 `~/.local/bin/codex` 与 Windows 的 `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex` 兜底查找；识别 npm 的 `codex.js` 包装，把它替换成平台二进制，并附带 npm 环境变量 |
| `AGY_CLI` | `agy` | `pinsVersion: false`；最低版本 `1.5.9`；在 `~/.local/bin/agy`、`~/.gemini/bin/agy` 兜底查找，Windows 上看 `%LOCALAPPDATA%\agy\bin\agy` 与 `%USERPROFILE%\.gemini\bin\agy`；厂商安装器会把目录写进 shell 配置文件，因此“新开的 shell 有、当前进程没有”是常见现象 |
| `packageCli(command, installedAt)` | 任意 npm 包命令 | 为“npm 包发布的命令”生成规则；当前用于 Gemini CLI 的 `gemini` 命令 |

`packageCli` 的行为是：

- 非 Windows：按找到的路径原样运行，依赖 shebang；
- Windows：接受 `.exe`；如果是 `.cmd`/`.bat` shim，展开到目标脚本，然后用 shim 旁边的 `node.exe` 运行，找不到旁边的 Node 时用用户的 Node；
- `installedAt` 如果给出，会以 `HOME` 或 `USERPROFILE` 为根拼接，避免 PATH 未刷新时漏检。

`bundledFromDesktop` 仍是 `AdapterCli` 的可选钩子，`findInstalledCli()` 会在所有独立 CLI 候选都未命中时，用被拦截的桌面应用路径尝试调用它。当前六个内置 Harness 的 CLI 规则都没有定义这个钩子，因此检测不会再把桌面应用目录当作 CLI 来源。

### findInstalledCli

`findInstalledCli()` 按优先级尝试三类来源：

```mermaid
sequenceDiagram
    participant C as "catalog.ts"
    participant I as "installed-cli.ts"
    participant F as "find-command.ts"
    participant P as "CliProbe"

    C->>I: findInstalledCli(cli, ctx, usable)
    alt 环境变量已命名程序
        I->>I: 桌面应用检查
        I->>I: 脚本则 resolve()
        I->>P: 询问版本
    else 设置了自定义程序
        I->>F: 校验文件
        I->>P: 询问版本
    else 常规探测
        loop PATH 与 installedAt 候选
            I->>F: 查找可执行文件
            I->>I: resolve() 处理 shim 或脚本
            I->>I: 桌面应用检查
            I->>P: 询问版本
            I->>I: usable() 判定
        end
    end
    I-->>C: FoundCli 或 null
```

**图表来源**
- [installed-cli.ts:351-595](file://src/agent-host/installed-cli.ts#L351-L595)
- [find-command.ts](file://src/agent-host/find-command.ts)

细节规则：

1. **环境变量优先**。如果 `cli.variable` 存在且环境里确实有值，这个程序就是唯一候选。若它是桌面应用，直接给出“桌面应用”问题；若它是脚本，走 `resolve()`；若是 `.cmd`，因为询问版本需要 shell，所以不探测，直接保留为“版本未知”。变量命名的程序**不受版本下限约束**，因为它被视为用户的选择。
2. **自定义程序次之**。设置中选定的程序经过 `findCandidateFile()` 校验后直接询问版本。
3. **常规候选**。先 `findCommands()` 按 PATH 顺序产出，再追加 `installedAt` 给出的固定位置。Windows 上按小写去重。每个候选先 `resolve()`，再排除桌面应用，再询问版本；第一个满足 `usable` 的返回。如果都不满足，返回第一个找到的候选，让上层说明它为什么不能用；第一个之后的程序不会再被询问。
4. **桌面应用兜底**。被排除的桌面应用会被收集起来；如果 CLI 提供 `bundledFromDesktop`，再尝试从这些桌面目录推导 CLI，推导结果同样要询问版本并通过 `usable`。当前内置规则没有使用这条兜底。

`askCli()` 负责“解析 + 询问”：`resolve()` 返回 `null` 时记为 `unsupported`；没有 runner 时先排除桌面应用；有 runner 时以 `runner <script> --version` 询问，否则以 `<program> --version` 询问。

`parseCliVersion()` 用正则取输出里的第一个 `x.y.z`，允许 `v`/`V` 前缀与预发布、构建元数据。`findCandidateFile()` 对 `.cjs`、`.mjs`、`.js` 这类脚本额外允许普通文件命中，便于经 runner 启动的脚本。

### checkCli

`checkCli(found, minimum)` 只做一件事：如果已经有问题、没有版本、或没有下限，就原样返回；否则比较版本，低于下限时把问题标成 `too-old`，并带上最低版本。它不负责再次探测，因此调用方可以在“已经知道版本”的情况下快速判定。

### Windows shim 解析

`startable()` 是 Windows 的“可启动化”过程：

- `.exe` / `.com`：直接返回；
- `.cmd` / `.bat`：读取开头内容，用 `shimTarget()` 找目标，最多展开 3 层，检测循环；
- 其他扩展名：第一层返回 `null`，展开后返回当前文件。

`shimTarget()` 的优先级是：

1. 识别 `%dp0%\...` 与 `%~dp0\...` 的引号相对路径，取最后一个不是 `node`/`bun` 的目标；
2. 如果脚本没有自定义 `SET` 赋值，再识别 Yarn Classic、Scoop 这类用绝对路径透传 `%*` 的转发脚本；
3. 不满足时返回 `null`，避免误拆带环境变量逻辑的自定义包装脚本。

`hasCustomSet()` 明确放行 `DP0`、`_PROG`、`PATHEXT` 这三个 shim 常规变量，其他 `SET` 都视为“自定义逻辑”，不再继续拆解。

### CliVersions

`CliVersions` 是版本询问的缓存层：

- 缓存键由“程序 + 脚本词 + 文件大小 + 修改时间”组成，因此 CLI 自更新后会自动重新询问；
- 首次超时、启动失败或收到信号时，会立即再问一次，因为新二进制第一次运行可能被杀毒扫描拖慢；
- 连续两次以同样方式失败，就把这个答案缓存下来，避免每次检测都等一次超时；
- 失败方式不同则不缓存；
- 不启动桌面 GUI 去问版本，直接返回“这是桌面应用”；
- `clear()` 会在显式检查、更新检查、重新加载环境时调用，这样 shim 或包装脚本内容变化即使 `stat` 不变也会重新询问。

**章节来源**
- [installed-cli.ts:1-350](file://src/agent-host/installed-cli.ts#L1-L350)
- [installed-cli.ts:351-595](file://src/agent-host/installed-cli.ts#L351-L595)
- [codex-binary.ts](file://src/agent-host/codex-binary.ts)
- [agents/claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [agents/codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56)
- [agents/pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [agents/antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58)

## Harness 兼容规则：harness-manifest.ts

兼容清单回答的是“某个 Harness 的某个版本，在某个 Kettu 版本下是否可用”。它只包含版本、范围与哈希，不包含“Harness 是什么、从哪里来”，后者留在目录定义里。

### 数据来源与签名

- 地址：`https://download.kettu.sh/harnesses.json`；
- 载荷是 base64url 的 JSON，签名是 base64url 的 Ed25519 签名；
- 同时接受 `current` 与 `next` 两把公钥，便于轮换；
- 校验还会检查 `sequence` 不低于本地已知的最小序号，防止回滚；
- 载荷上限 128 KB，响应体上限为其两倍；
- 拉取时禁止重定向、带超时、可带 User-Agent；响应体通过 `registry.ts` 的 `readLimited()` 限长读取。

`verifyManifest()` 负责签名与结构校验，`parseManifest()` 负责解析响应体并复用同一套校验。结构不合法时，返回中文诊断所需的英文原因字符串。

### HarnessRule 字段

| 字段 | 类型 | 含义 |
|---|---|---|
| `kettu` | npm 范围 | 这条规则适用于哪些 Kettu 版本 |
| `supported` | npm 范围（可选） | 可工作的版本范围；缺省表示不限制 |
| `recommended` | 精确版本（可选） | 推荐升级到的版本 |
| `broken` | 版本或范围数组 | 明确不可工作的版本 |
| `fallback` | npm 范围（可选） | 这些版本的首选接口不可用，改用基础协议 |
| `preferred` | npm 范围（可选） | 超出目录验证范围但仍可使用首选接口的版本 |
| `sha256` | `<platform>-<arch>` → 64 位十六进制 | 归档校验和 |

`ruleFor(manifest, harnessId, kettuVersion)` 返回第一条 `kettu` 范围命中的规则。规则的字段校验很严格：版本必须能被 semver 解析且原样有效，范围必须合法，`sha256` 的键必须形如 `platform-arch`，值必须是 64 位十六进制；未知字段会被忽略，因此后续版本清单新增字段不会让旧客户端丢掉整条规则。一个 Harness 只要有一条规则解析失败，整个 Harness 会被丢弃，避免半套规则造成误判。

### 判定函数

| 函数 | 判定 |
|---|---|
| `isBroken(rule, version)` | 版本命中 `broken` 中任意版本或范围 |
| `usable(rule, version)` | 没有规则时为真；命中 `broken` 为假；有 `supported` 时必须落在范围内 |
| `heldBack(rule, version)` | 有 `fallback` 且版本命中，表示不能用首选接口 |
| `letThrough(rule, version)` | 有 `preferred` 且版本命中，表示可以超出验证范围使用首选接口 |
| `inNpmRange(version, range)` | 按 npm 语义判断范围，**包含预发布版本** |

这些函数在检测中的分工：

- `usable()` 决定“这个版本能不能作为候选”，用于用户自有命令、推荐版本、Registry 候选与离线候选；
- `heldBack()` 与 `letThrough()` 决定“首选协议能不能用”，影响协议选择而不是安装；
- `inNpmRange()` 用于厂商包的 `updates` 范围，判断用户自己安装的命令是否在可接受的升级区间内。

**章节来源**
- [harness-manifest.ts:1-200](file://src/agent-host/harness-manifest.ts#L1-L200)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)

## 版本数据与选择策略：harness-versions.ts

### 离线版本数据

`harness-versions.json` 是随应用携带的离线版本数据，`harness-versions.ts` 在模块加载时直接导入它，并解析为 `BUNDLED`。它包含三部分：

- `registry`：发布时读到的 ACP Registry 列表；
- `kettu`：Kettu 自己维护的版本，按 Harness 标识索引，每项包含版本与可选的各平台归档；
- `manifest`：发布时读到的兼容清单签名信封，仍需校验（当前快照可以没有这一项）。

当前快照只保留仍然启用的条目：

| 部分 | 当前条目 |
|---|---|
| `registry.agents` | `antigravity-acp`、`claude-acp`、`codex-acp`、`gemini`、`pi-acp` |
| `kettu` | `claude-code`（`0.3.314`） |
| `manifest` | 未携带 |

已停用 Harness 的 Registry 条目与 Kettu 版本条目已从快照中移除，因此版本选择不会再把它们列为候选。`kettu` 中的 `claude-code` 只有版本、没有归档，因为 Claude Code 是包式库；`archiveOf()` 会把归档条目约束成：地址必须以 `https://` 开头，`cmd` 必须是非空字符串，`sha256` 如果存在必须是 64 位十六进制，`args` 必须是字符串数组，`bare` 只能是布尔。解析失败的项目会被丢弃，而不是让整个文件失效。

这份文件由 `tools/harnesses/update-versions.mjs` 更新；`tools/harnesses/package.json` 提供该工具的脚本入口。也就是说，版本的“离线快照”是构建期产物，运行期不依赖网络也能给出候选版本。

```mermaid
erDiagram
    BUNDLED_VERSIONS {
        number registry_entries
        number kettu_entries
        boolean has_manifest
    }
    KETTU_RELEASE {
        string id
        string version
    }
    ARCHIVE_ENTRY {
        string url
        string sha256
        string cmd
        string args
        boolean bare
    }
    REGISTRY_AGENTS {
        string harness_id
    }

    BUNDLED_VERSIONS ||--o{ KETTU_RELEASE : "kettu"
    KETTU_RELEASE ||--o{ ARCHIVE_ENTRY : "platform-arch"
    BUNDLED_VERSIONS ||--o{ REGISTRY_AGENTS : "registry"
```

**图表来源**
- [harness-versions.ts:1-140](file://src/agent-host/harness-versions.ts#L1-L140)
- [harness-versions.json:1-129](file://src/agent-host/harness-versions.json#L1-L129)

### 版本接受范围

是否接受某个版本由三层判断组成：

1. **`minimumOf()`**：包式与 uvx 取 `launch.minimum`；二进制取 `installs.archive.minimum`。
2. **`inRange()`**：没有下限时接受；有下限时版本必须不低于下限。
3. **`acceptsVersion()`**：厂商包且声明了 `updates` 时，必须落在 npm 更新范围内；否则取“下限”或“非 Registry 跟随者的离线版本”，版本不得低于它。

`installsOwn()` 判断“Kettu 是否会自己安装版本”：`node-script` 不安装；`binary` 只有声明了归档安装时才安装；`package` 与 `uvx` 会安装。这也解释了当前目录的分工：Claude Code 与 Gemini CLI 由 Kettu 安装包版本，Codex、Pi、Antigravity、OMP 只运行用户自己的程序，Kettu 不替它们安装自有二进制。

### 目标版本选择

`targetRelease()` 的优先级是：**兼容清单推荐 → Registry 列表 → 离线数据**。

```mermaid
flowchart TD
    Rule["ruleFor：按 Kettu 版本取规则"] --> Rec{"有 recommended<br/>且 usable<br/>且 acceptsVersion？"}
    Rec -->|是| M["manifest 推荐发布"]
    Rec -->|否| Follows{"followsRegistry？"}
    Follows -->|是| Listed["Registry 列表发布"]
    Listed --> LUsable{"候选 usable？"}
    LUsable -->|是| R["registry 发布"]
    LUsable -->|否| B["bundled 发布"]
    Follows -->|否| B
    M --> Pick["返回 TargetRelease"]
    R --> Pick
    B --> Pick
    Pick --> Skip["跳过 broken 版本<br/>只要还有别的候选"]
```

**图表来源**
- [harness-versions.ts:140-260](file://src/agent-host/harness-versions.ts#L140-L260)

几个细节：

- **推荐版本不一定能装**。`recommendedRelease()` 会检查 `usable()` 与 `acceptsVersion()`；对二进制还要确认能构造出安装：跟随 Registry 时从 Registry 或离线 Registry 列表里找同版本归档，并优先使用清单给的 `sha256`；非跟随者则用离线归档的地址，若版本不同则要求地址里包含离线版本号，以便替换成推荐版本。
- **Registry 列表可能被拒绝**。`listedRelease()` 在条目被检查拒绝或版本低于下限时返回原因，而不是发布。
- **离线候选也要在范围内**。`bundledRelease()` 先看 `kettu` 里的条目，没有则看 Registry 列表；构造出的发布还必须通过 `inRange()`。
- **跳过坏版本**。候选数组按优先级排列后，优先返回第一个 `usable()` 的；只有全部不可用时才退回第一个候选，让检测给出原因。
- **普通 Harness 不会被强行升级**。既不在 Registry、清单也没有推荐版本的 Harness，`targetRelease()` 返回 `null`，继续使用离线版本与厂商自己的更新路径。当前快照没有 `manifest`，所以目标版本主要来自 Registry 或 `kettu` 条目。

### VersionChoice 与安装排序

`VersionChoice` 描述“这次启动想运行哪个版本，以及哪些版本不能运行”：

| 字段 | 含义 |
|---|---|
| `wanted` | 目标版本；首次安装就装它 |
| `floor` | 厂商自有版本模式：`wanted` 是仍能运行的最旧版本，从它往上取最新安装 |
| `minimum` | 目录接受的最旧版本 |
| `failed` | 上次启动失败的新版本，不再运行 |
| `ran` | 上次成功运行的版本，在目标版本未安装时使用 |
| `refused(version)` | 清单声明不可用的版本；只有等于 `wanted` 时才允许运行 |

`orderInstalls()` 返回两个结果：

- `runs`：本次可以依次尝试的安装，第一个就是首选；
- `below`：厂商模式下低于 `floor` 的最新安装，仅当 `floor` 的安装启动失败时作为回退。

排序规则：

1. 先过滤掉 `failed`、低于 `minimum`、以及被 `refused` 且不等于 `wanted` 的安装；
2. 普通模式按“目标版本 → 上次运行版本 → 其他”排名，同组内按版本降序、安装时间降序；
3. 厂商模式先把可运行安装按版本降序排列，再以 `wanted` 为界分成“不低于 floor”的 `runs` 与“低于 floor 的最新一个” `below`。

`staleInstalls()` 负责清理：只删除“安装时间不晚于当前安装”的旧安装，并保留其中“另一个版本的最新一个”，作为后续版本启动失败时的回退；晚于当前安装的安装（例如并行的更新）不删除。

**章节来源**
- [harness-versions.ts:1-140](file://src/agent-host/harness-versions.ts#L1-L140)
- [harness-versions.ts:140-260](file://src/agent-host/harness-versions.ts#L140-L260)
- [harness-versions.ts:260-344](file://src/agent-host/harness-versions.ts#L260-L344)
- [harness-versions.json:1-129](file://src/agent-host/harness-versions.json#L1-L129)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [package.json（harnesses 工具）](file://tools/harnesses/package.json)

## 安装通道

Kettu 有四条安装路线，分别对应四种发布形态。它们共享同一个安装根目录 `adaptersDir`，但记录方式与校验方式不同。

| 通道 | 入口 | 适用启动种类 | 记录与校验 |
|---|---|---|---|
| 适配器安装 | `adapter-install.ts` | `package` | 按 `<安装根>/<id>/<版本>/node_modules/<包>` 布局；`listInstalled()` 列出 `InstalledAdapter`（目录、入口、版本、安装时间）；`runProgram()` / `programFailure()` 供版本探测使用 |
| 二进制安装 | `binary-install.ts` | 厂商二进制与归档 | `BinaryInstalls` 描述厂商安装路线；`archiveKey(platform, arch)` 生成 `platform-arch` 键；下载内容必须通过 SHA-256 校验后才落盘 |
| 归档安装 | `archive-install.ts` | 带 `installs.archive` 的 `binary` | `listArchiveInstalls()` 读取已安装归档；`InstalledArchive` 包含版本、目录、命令与参数；`programPath()` 解析出平台可执行路径；记录不能指向安装目录之外 |
| uvx 安装 | `uvx-install.ts` | `uvx` | `readUvxVersion()` 读取“Kettu 安装过或运行过”的版本；uv 自己保留下载缓存，但仅 PATH 上有 uvx 不算已安装 |

### 适配器安装

包式 Agent 的安装结果由 `listInstalled(adaptersDir, id, package)` 读取，返回 `InstalledAdapter` 列表。`packageDir()` 给出目标版本的安装目录，`installedSpec()` 用安装记录的入口构造 `node <入口>` 启动规格。库式 Agent 的特殊之处是：它仍然需要 npm 来安装，但运行时不需要用户机器上的 Node.js，因为入口模块被加载进 Agent Host。Claude Code 就属于这种形态。

检测不会假设“安装目录存在就等于安装成功”：它要求记录里有可执行的入口，并按 `VersionChoice` 过滤失败版本、低于下限的版本与被清单拒绝的版本。

### 二进制安装与 SHA-256

`binary-install.ts` 的 `BinaryInstalls` 挂在 `AgentDefinition.installs` 上，表示“厂商允许 Kettu 用哪些方式安装二进制”。归档条目通过 `archiveKey(platform, arch)` 定位，键的形状与兼容清单、Registry 的 `sha256` 键一致，都是 `<platform>-<arch>`。

下载与安装的关键约束是：**内容必须与预期的 SHA-256 一致**。兼容清单可以按平台-架构给出哈希；Registry 条目也可以给出哈希；厂商归档条目自身的 `sha256` 字段同样会被解析。缺少哈希或哈希不匹配时，安装不能继续，检测会把它报告为安装失败，而不是运行一个未经验证的文件。

### 归档安装

归档安装的记录由 `InstalledArchive` 表示，包含版本、目录、命令与参数。检测在 PATH 上找不到用户程序时，才会按版本顺序尝试归档：

1. 用 `programPath(installed.dir, installed.cmd, platform)` 解析出平台路径；
2. 确认它是可执行文件；
3. 用 `binaryDetection()` 构造启动规格，并附带 `release: { version, dir }`。

如果记录里的命令解析到安装目录之外，`programPath()` 会抛错，检测捕获后跳过这条记录。这是为了防止被篡改的安装记录把执行指向任意位置。

### uvx 安装

uvx Agent 不在安装阶段复制文件，而是以 `uvx <包>==<版本>` 运行，由 uv 在首次使用时拉取。检测的判定很保守：

- `uvx` 必须在 PATH 上；
- 目标版本必须由 `readUvxVersion()` 记录过，或由 `VersionChoice.ran` 表示运行过；
- 只有“Kettu 安装过或运行过”的版本才算已安装，避免用户机器上恰好有 uv 就让所有 uvx Agent 显示为已安装；
- 定义声明 `requiresUv` 时，先询问 uv 的版本，低于下限直接给出说明，而不是等到第一次运行失败。

当前六个内置 Harness 没有使用 `uvx`，但版本选择、Registry 与检测都保留了对 uvx 发布的完整支持。

### ACP Registry 条目约束

`registry.ts` 是 Registry 的读取层，提供 `parseRegistry()`、`registryRelease()`、`followsRegistry()`、`listingEntries()`，并被 `harness-versions.ts` 与 `harness-manifest.ts` 复用。它对条目的处理遵循三条约束：

1. **字段白名单**：只读取它认识的字段——`id`、`version`、`distribution.npx.package`、`distribution.uvx.package`、`distribution.binary[<platform>-<arch>]` 中的 `archive`、`cmd`、`args`、`sha256`；未知字段被忽略。`listingEntries()` 进一步把列表裁剪成这些字段，供离线快照保存。这样后续 Registry 扩展字段不会让旧客户端解析失败。
2. **HTTPS**：归档地址必须以 `https://` 开头；不符合的条目不会成为候选。
3. **校验和**：归档的 `sha256` 必须是 64 位十六进制。列举与推荐阶段调用方可以传入 `unhashed: true`，允许暂时缺省哈希；真正安装时仍以校验和为准，缺失或不匹配都会失败。

此外，Registry 的版本必须是纯 `x.y.z`（`STABLE_VERSION`），因为它要进入安装目录名与 uvx 命令行；uvx 包名按 PyPI 规范归一化比较，npm 包名必须与定义中的包名完全一致。不在名称表中出现的归档文件扩展名（`.zip`、`.tar.gz`、`.tgz`、`.tar.bz2`、`.tbz2` 之外）会被标记为 `bare`，表示下载内容就是程序本身。

`followsRegistry()` 的判定是：`uvx` 一律跟随；`package` 仅在不是 `fromVendor` 时跟随；`binary` 仅在带归档且归档不是 `fromVendor` 时跟随。因此 Claude Code（`fromVendor`）不跟随 Registry 的版本列表，而 Gemini CLI 跟随。

`registryRelease()` 在条目不合规时返回带 `reason` 的对象，而不是抛异常；调用方据此决定“换下一个候选”还是“报告没有可用版本”。`parseRegistry()` 解析失败时返回 `null`，调用方用空映射兜底，因此 Registry 数据损坏不会让整个版本选择崩溃。

**章节来源**
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [registry.ts:1-269](file://src/agent-host/registry.ts#L1-L269)
- [harness-versions.ts:1-140](file://src/agent-host/harness-versions.ts#L1-L140)
- [catalog.ts:1180-1303](file://src/agent-host/catalog.ts#L1180-L1303)

## 排障指南

下面的问题覆盖了检测与安装中最常见的失败形态。每条都给出“现象 → 根因 → 处理”，并对应到具体的检测分支。

### 找不到 CLI

**现象**：Agent 显示未安装，说明里出现“找不到命令”或“找不到 CLI”，但用户确认自己装过。

**根因**：

- 命令不在 PATH 上；
- 厂商安装器把命令放在固定目录，但没有刷新当前进程的 PATH；
- 用户在设置里选定的程序不可执行或是桌面应用；
- 用户 CLI 存在但版本无法读取，或低于 Harness 下限。

**处理**：

- 用 `installedAt` 覆盖的固定目录检查：Claude 在 `~/.local/bin/claude` 与 `~/.claude/local/claude`；Codex 在 `~/.local/bin/codex` 或 Windows 的 `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex`；`agy` 在 `~/.local/bin/agy`、`~/.gemini/bin/agy`，Windows 上还有 `%LOCALAPPDATA%\agy\bin\agy` 与 `%USERPROFILE%\.gemini\bin\agy`；
- Gemini CLI、Pi 与 OMP 没有 `installedAt` 兜底，依赖 PATH 上的 `gemini`、`pi`、`omp`；
- 设置对应环境变量（`CLAUDE_CODE_EXECUTABLE`、`CODEX_PATH`），变量命名的程序会被视为唯一候选；
- 在设置中直接选择可执行文件，走 `binaryOverride` 分支；
- 如果是 Windows shim，确认它指向的目标仍存在；`startable()` 最多展开 3 层，超过会被判为不可启动。

### PATH 与 shell 环境缺失

**现象**：在终端里能运行，Kettu 里检测不到；或者重启应用后仍然检测不到。

**根因**：`findCommand()` 只读取传入检测的环境变量，不启动登录 shell，因此 shell 配置文件里新加的 PATH 不会自动出现在已运行的进程里。`AGY_CLI` 的注释就明确说明厂商安装器会把目录写进 shell 配置文件，并只在“新 shell”中生效。

**处理**：

- 在应用内执行“重新加载环境”，让宿主重新采集环境变量，并清空 `CliVersions` 的缓存；
- 重新启动应用，让新的 PATH 生效；
- 检查 `PATHEXT`（Windows）是否包含目标扩展名；默认是 `.COM;.EXE;.BAT;.CMD`；
- 注意 `findCommand()` 不搜索当前目录，因此不要依赖“在项目目录里放一个同名文件”；
- Windows 上环境变量名大小写不敏感，排查时不要只按精确大小写搜索。

### Node 版本不满足

**现象**：包式 Agent 显示缺 Node.js 或 Node.js 过旧；库式 Agent 却可以安装。

**根因**：`requiresNode` 是运行下限；非库式 Agent 必须有可用的 Node.js 与版本号。库式 Agent 只在安装阶段需要 npm，运行时由 Agent Host 加载，因此放宽了运行要求。Gemini CLI 声明了 `requiresNode: '>=22'`，Claude Code 是库式，只要求 npm 能运行安装。

**处理**：

- 安装或升级 Node.js 到 `requiresNode` 以上；
- 如果 `node` 存在但不回答 `--version`，检测会给出“无法读取版本”的 `node-missing`，并带上路径与错误原因；
- 如果只是缺 npm，而已有安装可用，检测不会阻止启动；只有“没有可用安装且没有 npm”时才报缺 npm；
- 检查 Node.js 是否来自版本管理器，且当前 shell 与图形界面进程看到的是不同版本。

### 版本被 Harness 规则拦下

**现象**：用户自己的命令明明能运行，但 Kettu 不使用它；或者推荐版本没有生效。

**根因**：`usable()` 判定失败，通常因为版本命中 `broken`，或不在 `supported` 范围内；也可能是用户程序不在 `updates` 范围内。另一种情况是首选协议被 `heldBack()` 拦下，于是退回基础协议，看起来像“没有用新接口”。

**处理**：

- 查看检测给出的 `unused` 原因：`unusable` 表示程序本身有问题；`range` 表示版本不在可接受范围；`manifest` 表示兼容清单拒绝；
- 升级或降级到清单推荐版本；
- 如果只是协议回退，确认版本是否在 `fallback` 范围内；在 `preferred` 范围内的版本即使超出目录验证范围也可以使用首选接口；
- 兼容清单有签名与序号保护，不能通过本地修改绕过；需要等待清单更新或切换版本。

### 校验和不匹配

**现象**：归档或二进制安装失败，提示校验和不匹配或缺少校验和。

**根因**：下载内容与清单/Registry 记录的 SHA-256 不一致；条目没有哈希；或者平台-架构键不匹配。

**处理**：

- 确认当前平台与架构对应的键是 `<platform>-<arch>`；
- 检查兼容清单是否已更新到包含该版本哈希的序号；
- 不要通过跳过校验来“修复”，检测与安装都以校验和为准；
- 如果条目本身不允许无哈希安装，换一个带哈希的版本或等待清单补齐。

### 开发环境与安装版目录隔离

**现象**：在开发运行里装好的 Agent，安装版里显示未安装；反过来也一样。

**根因**：包式适配器与归档都装在用户数据目录下的安装根目录（`adaptersDir`，即 `<userData>/agents`）。开发运行与安装版使用不同的用户数据目录，因此两边的安装物互不可见；配置项 `harnessesDir` 指向的根不同，检测自然得到不同结果。

**处理**：

- 确认当前运行的是开发版还是安装版，二者需要各自安装；
- 不要手动把一边的安装目录复制到另一边来“共享”，版本记录与清理逻辑按安装时间工作，复制可能造成重复或误删；
- 排查路径问题时，先看检测上下文里的 `adaptersDir` 实际指向哪里。

### 其他常见问题

| 现象 | 根因 | 处理 |
|---|---|---|
| 提示“这是桌面应用” | PATH 上命中的是 GUI 可执行文件 | 安装命令行版；当前内置 CLI 规则不再从桌面应用目录推导 CLI |
| 提示“缺少会话路由器” | `perSession` Agent（如 Antigravity）在没有路由器的环境中运行 | 使用完整打包版本；测试环境显式提供路由器路径 |
| 提示“uv 过旧” | `requiresUv` 不满足 | 升级 uv，或改用不依赖 uv 的版本 |
| uvx Agent 显示未安装 | 只有 uvx 在 PATH，但没有记录过版本 | 先运行一次，让版本被记录 |
| 用户 CLI 版本读不出 | 询问超时、启动失败或输出无版本 | 手动运行 `--version` 确认；检查包装脚本；重新加载环境后重试 |
| 自定义程序不可执行 | 文件不存在、无执行权限，或 Windows 上是无法展开的 shim | 换一个可执行文件；检查 shim 目标 |
| 旧 Harness 不再出现在列表 | 其定义已从目录移除，标识只用于读取旧数据 | 改用当前六个 Harness 之一新建会话或新增 Agent |

**章节来源**
- [installed-cli.ts:1-595](file://src/agent-host/installed-cli.ts#L1-L595)
- [find-command.ts](file://src/agent-host/find-command.ts)
- [catalog.ts:780-1303](file://src/agent-host/catalog.ts#L780-L1303)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)
- [harness-versions.ts:260-344](file://src/agent-host/harness-versions.ts#L260-L344)
- [desktop-app-binary.ts](file://src/agent-host/desktop-app-binary.ts)
- [shell-env.ts](file://src/agent-host/shell-env.ts)

## 结论

Agent 目录、检测与安装是一条从“声明”到“可执行”的链路：

- `agents/` 用 `AgentDefinition` 声明身份、协议、启动种类、环境变量、CLI 规则、安装通道与提示；当前只有六个内置 Harness，`fake-agent` 按路径条件注入；
- `catalog.ts` 聚合定义，并把平台、环境、设置、Node.js、已安装适配器、归档、uvx 版本与兼容规则组合成 `Detection`；
- `find-command.ts` 以不启动 shell 的方式复刻 PATH 查找，处理 PATHEXT、引号、去重与当前目录安全；
- `installed-cli.ts` 负责找到用户已有 CLI、展开 Windows shim、识别桌面应用、询问版本并判断下限；内置规则是 Claude Code、Codex、Antigravity 三条加 `packageCli` 工厂；
- `harness-manifest.ts` 用签名清单与 npm 范围表达“哪些版本可用、哪些版本不能用首选接口”；
- `harness-versions.ts` 以“清单推荐 → Registry → 离线数据”的顺序选出目标版本，并按 `VersionChoice` 排出实际运行的安装；
- 四条安装通道分别处理包式适配器、二进制、归档与 uvx，其中二进制与归档依赖 SHA-256 校验，Registry 条目受字段白名单、HTTPS 与校验和约束。

对使用者而言，最重要的三条心智模型是：**用户自己的程序优先，但必须通过版本与兼容规则**；**安装物按用户数据目录隔离，开发版与安装版互不可见**；**版本选择有离线兜底，但不绕过签名与校验**。已停用的 Harness 标识只用于读取旧数据，不再参与新建会话或新增 Agent，这一点也解释了为什么旧会话仍可打开、但列表中不再出现对应 Agent。

## 附录：字段与状态速查

### 当前内置 Harness 速查

| Harness | 启动种类 | 协议 | 自有安装 | 用户 CLI |
|---|---|---|---|---|
| `claude-code` | `package` + `library` + `fromVendor` | `claude-sdk` | 是（npm 适配器） | `CLAUDE_CLI` |
| `codex` | `binary` | `codex-app-server` | 否 | `CODEX_CLI` |
| `pi` | `binary` | `pi-rpc` | 否 | `PI_CLI`（定义内） |
| `antigravity` | `binary` + `perSession` | `acp` | 否 | `AGY_CLI` |
| `gemini` | `package` | `acp-folders` | 是（npm 适配器） | `packageCli('gemini')` |
| `omp` | `binary` | `acp` | 否 | 无，PATH 查找 |
| `fake-agent` | `node-script` | `acp` | 否 | 无 |

### 启动种类速查

| 启动种类 | 是否需要 Node.js | 是否产生子进程 | 是否可由 Kettu 安装 |
|---|---|---|---|
| `package` | 是 | 是 | 是（适配器安装） |
| `package` + `library` | 仅安装时需要 | 否 | 是（适配器安装） |
| `package` + `perSession` | 是 | 是（经路由器） | 是（适配器安装） |
| `binary` | 否 | 是 | 仅在声明归档时 |
| `uvx` | 否 | 是 | 由 uv 首次运行拉取 |
| `node-script` | 否（用 Electron 运行时） | 是 | 否 |

### 不可用原因速查

| 原因 | 含义 | 典型处理 |
|---|---|---|
| `not-installed` | 没找到程序或没有可运行安装 | 安装或选择程序 |
| `needs-node` | 缺 Node.js 或版本不足 | 安装/升级 Node.js |
| `needs-npm` | 没有可用安装且缺 npm | 安装 npm |
| `needs-uv` | 缺 uvx 或 uv 过旧 | 安装/升级 uv |
| `too-old` | CLI 低于下限 | 升级 CLI |
| `cannot-run` | 程序不可执行、是桌面应用、缺路由器等 | 按 `why` 处理 |
| `no-version` | 没有满足条件的版本 | 更新清单或换版本 |

### 关键文件职责速查

| 文件 | 职责 |
|---|---|
| `catalog.ts` | 聚合六个内置定义与条件注入的 `fakeAgent`、构造启动规格、执行检测 |
| `agents/*.ts` | 每个 Harness 的定义 |
| `find-command.ts` | PATH 与可执行文件探测 |
| `installed-cli.ts` | 用户 CLI 发现、shim 解析、版本询问与下限判断 |
| `harness-manifest.ts` | 兼容清单签名校验与规则判定 |
| `harness-versions.ts` | 离线版本解析、目标版本选择、安装排序与清理 |
| `harness-versions.json` | 随应用携带的离线版本快照 |
| `registry.ts` | ACP Registry 条目读取、字段白名单与发布解析 |
| `binary-install.ts` | 二进制/归档安装与 SHA-256 校验 |
| `archive-install.ts` | 归档安装记录与程序路径解析 |
| `uvx-install.ts` | uvx 版本记录读取 |
| `adapter-install.ts` | 包式适配器安装、列出与运行 |
| `desktop-app-binary.ts` | 桌面 GUI 应用识别 |
| `codex-binary.ts` | 从 npm 的 `codex.js` 包装找到平台二进制 |
| `shell-env.ts` | Node 版本与配置目录支持 |
| `versions.ts` | 版本比较与合法性判断 |
| `tools/harnesses/update-versions.mjs` | 更新离线版本快照的工具 |