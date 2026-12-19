# Harness 安装、检测与版本协商

<cite>
**本文件引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [desktop-app-binary.ts](file://src/agent-host/desktop-app-binary.ts)
- [codex-binary.ts](file://src/agent-host/codex-binary.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [agents.ts](file://src/agent-host/agents.ts)
- [find-command.ts](file://src/agent-host/find-command.ts)
- [versions.ts](file://src/agent-host/versions.ts)
- [shell-env.ts](file://src/agent-host/shell-env.ts)
- [README.md](file://tools/harness-checks/README.md)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [report.mjs](file://tools/harness-checks/report.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [claude-fields.mjs](file://tools/harness-checks/claude-fields.mjs)
- [codex.mjs](file://tools/harness-checks/codex.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [hosted.mjs](file://tools/harness-checks/hosted.mjs)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [update-prices.mjs](file://tools/usage/update-prices.mjs)
</cite>

## 目录
1. [引言：本章解决什么问题](#引言本章解决什么问题)
2. [链路总览：检测到 LaunchSpec](#链路总览检测到-launchspec)
3. [检测：detectAgent 与 DetectContext](#检测detectagent-与-detectcontext)
4. [用户自带 CLI：installed-cli.ts](#用户自带-cliinstalled-clits)
5. [ACP Registry：registry.ts](#acp-registryregistryts)
6. [兼容性清单：harness-manifest.ts](#兼容性清单harness-manifestts)
7. [版本选择：harness-versions.ts 与 harness-versions.json](#版本选择harness-versionsts-与-harness-versionsjson)
8. [安装通道](#安装通道)
9. [更新与检查](#更新与检查)
10. [常见问题与排障](#常见问题与排障)
11. [安全性与性能](#安全性与性能)
12. [结论](#结论)

## 引言：本章解决什么问题

在 Kettu 中，一个 Harness 是一份内建的 Agent 定义（`AgentDefinition`），它声明如何启动、需要哪些运行时、是否能由 Kettu 代装，以及如何与 Agent 协议对接。检测的目标不是“启动 Agent”，而是在启动之前回答三个问题：

1. 用户机器上是否已经有可运行的程序？
2. 如果没有，Kettu 是否能安装一份，安装到哪里，如何验证？
3. 如果存在多个候选版本，哪一个符合兼容性约束？

这三个问题最终被压缩成一个 `LaunchSpec`，交给会话监督器启动。整条链路只涉及本机进程发现、本地目录安装和只读版本元数据，**不涉及任何用户交易、下单、账户资金、行情或研究输出**。Kettu 不运营远端安装服务，也不存在后台自动更新服务；版本检查是按需触发的探测，安装动作发生在本地。

为避免歧义，先约定几个术语：

| 术语 | 含义 |
| --- | --- |
| Harness | 内建 Agent 定义，通常对应一个厂商的 Agent 程序 |
| 用户自带 CLI | 用户通过厂商安装器或 npm 自行安装的命令行程序 |
| Kettu 安装 | Kettu 在 `adaptersDir` 下自行落盘的 npm 包、发布归档或 uvx 包 |
| Registry | ACP Agent 的只读发布元数据，用于获得可安装版本与归档地址 |
| 清单 | 带签名的兼容性数据，声明支持、推荐、损坏和回退版本 |
| bundled | 随应用发布的内置版本表，作为 Registry 不可用时的最后回退 |

> 本章不涉及任何股票相关逻辑，也不涉及研究输出；若读者查阅研究相关章节，相关输出不构成投资建议。

## 链路总览：检测到 LaunchSpec

下图给出从“会话请求启动”到“得到 `LaunchSpec` 并启动”的完整路径。检测阶段只读不写；安装是惰性的，只有准备启动且本地没有可运行安装时才发生；版本选择按“清单 recommended → Registry → 内置 bundled”的顺序进行。

```mermaid
flowchart TD
    Start(["会话请求启动 Agent"]) --> Detect["detectAgent(def, ctx)"]
    Detect --> Kind{"launch.kind"}
    Kind -->|"package"| Pkg["packageInstalls / installForCli"]
    Kind -->|"binary"| Bin["findCommands → 桌面应用排除 → 归档回退"]
    Kind -->|"uvx"| Uvx["uvx 探测 + 版本记录"]
    Kind -->|"node-script"| Script["脚本文件存在性"]
    Pkg --> Choice["ctx.versions / VersionChoice"]
    Bin --> Choice
    Uvx --> Choice
    Choice -->|"清单 recommended"| Manifest["harness-manifest 规则"]
    Choice -->|"Registry"| Registry["registryRelease"]
    Choice -->|"内置 bundled"| Bundled["harness-versions.json"]
    Manifest --> Have{"本机已有可运行安装?"}
    Registry --> Have
    Bundled --> Have
    Have -->|"是"| Spec["LaunchSpec"]
    Have -->|"否"| Lazy["首次启动安装到 adaptersDir"]
    Lazy --> Spec
    Script --> Spec
    Spec --> Run["启动：node / 二进制 / uvx / 会话路由"]
    Detect --> State["Detection：available / not-installed / node-missing / node-outdated"]
    State -->|"不可用"| Reason["HarnessReason → 安装引导"]
```

这条链路有几个必须保持的不变量：

- **检测不启动 Agent**：`detectAgent` 只读取文件、探测版本、读取安装记录，不会为了判断而运行 Agent 本体。
- **用户程序优先**：PATH 上可用的用户程序优先于 Kettu 安装；只有用户程序缺失、版本不合格或被清单扣住时，才回退到 Kettu 的安装。
- **安装惰性**：`Detection.available` 可以在 `spec` 为 `null`、`installed` 为 `false` 的情况下返回，表示“计划安装哪个版本”，真正的安装发生在首次启动。
- **版本不猜测**：没有可用版本时返回明确的 `no-version`，而不是任意挑一个版本运行。

**图表来源**
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)

## 检测：detectAgent 与 DetectContext

### DetectContext：把环境注入进来

`DetectContext` 是 `catalog.ts` 中定义的注入上下文。它把平台、环境变量、Node 运行时、安装目录以及所有“需要读文件或启动子进程”的能力都作为依赖传入，因此检测逻辑可以被测试替身完全控制。

| 字段 | 类型或含义 | 在检测中的作用 |
| --- | --- | --- |
| `platform` | `Platform` | 决定 Windows shim、路径分隔符、桌面应用识别等平台差异 |
| `env` | `Env` | 查找 PATH、读取 `HOME`、`USERPROFILE`、`LOCALAPPDATA` 等变量 |
| `nodeRuntime` | `NodeRuntime` | Kettu 自带的 Node/Electron 运行时，用于 `node-script` 与会话路由 |
| `binaryOverride` | `string \| null` | 用户在设置中手动选择的程序；优先于 PATH 查找 |
| `node` | `NodeProbe` | 用户机器上的 Node/npm 探测结果，包括 `nodePath`、`nodeVersion`、`npmPath`、`nodeError` |
| `adaptersDir` | `string` | Kettu 的安装根目录，注释明确为 `<userData>/agents` |
| `versions` | `VersionChoice \| null` | Kettu 自己安装时要运行的版本选择；`null` 表示该 Harness 不由 Kettu 安装 |
| `manifestRule` | `HarnessRule \| null` | 兼容性清单对用户自带程序施加的规则 |
| `sessionRouterPath` | `string \| null` | 每个会话独立进程所使用的会话路由入口；测试中可以为 `null` |
| `isExecutable` | `(file) => Promise<boolean>` | 判断候选文件是否可执行 |
| `isDesktopApp` | `(file) => Promise<boolean>` | 可选；识别桌面 GUI 应用二进制，默认使用静态文件检查 |
| `isFile` | `(file) => Promise<boolean>` | 可选；判断普通文件是否存在 |
| `realpath` | `(file) => Promise<string>` | 可选；解析符号链接，供适配器入口查找使用 |
| `installed` | `(agentId, packageName) => Promise<InstalledAdapter[]>` | 可选；列出 npm 包安装，缺省时从磁盘读取 |
| `installedArchives` | `(agentId) => Promise<InstalledArchive[]>` | 可选；列出发布归档安装，缺省时从磁盘读取 |
| `uvxVersion` | `(agentId) => Promise<string \| null>` | 可选；读取 uvx 安装记录的版本，缺省时从磁盘读取 |
| `probeCli` | `CliProbe` | 询问 CLI 版本；没有它时不会查找用户自带 CLI |
| `cliFiles` | `CliFiles` | 可选；替换文件访问实现，缺省为 `CLI_FILES` |

这里有两个容易混淆的“Node”：

- `ctx.node` 是**用户机器上的 Node/npm**，用于 npm 安装、包安装运行以及 `requiresNode` 校验。
- `ctx.nodeRuntime` 是**Kettu 自带的运行时**，用于 `node-script` 以及与会话路由一起启动每个会话的进程。

`nodeRuntime` 的 `command` 与 `env` 会被写入 `LaunchSpec`，因此 `node-script` 不需要用户安装 Node；而包安装是否可用，仍然取决于 `ctx.node`。

**本节来源**
- [catalog.ts:521](file://src/agent-host/catalog.ts#L521)
- [agent-host.ts:529](file://src/shared/agent-host.ts#L529)
- [shell-env.ts](file://src/agent-host/shell-env.ts)

### Detection：四种状态与原因

`Detection` 是检测的最终结果，定义在 `catalog.ts` 中。它只有四种状态：

| 状态 | 含义 | 关键字段 |
| --- | --- | --- |
| `available` | 找到了可运行的程序或已有安装计划 | `spec`（可能为 `null`）、`adapter`、`cli?`、`release?`、`unused?` |
| `not-installed` | 没有找到程序，或找到了但不能运行 | `detail`、`reason`、`cli?`、`unused?` |
| `node-missing` | 没有 Node，或 Node 存在但读不出版本 | `detail`、`reason`（`needs-node`） |
| `node-outdated` | Node 版本低于 `requiresNode` | `detail`、`reason`（`needs-node`） |

`available` 中的 `spec` 允许为 `null`：对于 npm 包安装，如果目标版本尚未安装，检测会返回安装计划，但不会伪造一个启动命令。此时 `adapter.installed` 为 `false`，启动路径会在首次启动时安装。

`HarnessReason` 是面向 UI 的结构化原因，定义在 `shared/agent-host.ts` 中。检测代码实际使用的 `kind` 包括：

| `kind` | 附带信息 | 含义 |
| --- | --- | --- |
| `cannot-run` | `why` | 找到了程序但不能运行，例如需要 shell、桌面应用、缺少路由、路径不可执行 |
| `too-old` | `minimum`、`installed` | 用户 CLI 低于 SDK 或 Harness 要求的最低版本 |
| `not-installed` | 无 | 命令或包不存在 |
| `no-version` | 无 | 没有任何可用版本（例如 `ctx.versions` 为 `null`） |
| `needs-node` | `minimum`、`installed`、`unreadable?` | 需要 Node，但缺失、不可读或版本过低 |
| `needs-npm` | 无 | 需要 npm 才能安装包 |
| `needs-uv` | `minimum`、`installed` | 需要 uv/uvx，但缺失或版本过低 |

`UnusedProgram` 表示“找到了用户自己的程序，但决定不用它”，其 `why` 是 `UnusedProgramReason`：

| `UnusedProgramReason.kind` | 附带信息 | 含义 |
| --- | --- | --- |
| `unusable` | `detail` | 程序存在但不可用，例如无法读取版本、需要 shell、是桌面应用 |
| `range` | `range` | 版本不在 Harness 允许的 npm 范围内 |
| `manifest` | 无 | 兼容性清单扣住了该版本 |

当用户自带程序存在但被拒绝时，检测会继续走 Kettu 自身的安装路径，并把 `unused` 挂在结果上，让 UI 能解释“为什么忽略了你的程序”。

**本节来源**
- [catalog.ts:407](file://src/agent-host/catalog.ts#L407)
- [agent-host.ts:529](file://src/shared/agent-host.ts#L529)
- [agent-host.ts:543](file://src/shared/agent-host.ts#L543)
- [agent-host.ts:709](file://src/shared/agent-host.ts#L709)

### 按 `launch.kind` 分支的行为差异

`AgentDefinition.launch` 是一个判别联合，共有 `package`、`binary`、`uvx`、`node-script` 四种。`detectAgent` 会把 `binaryOverride` 和“用户自己的包命令”作为前置分支，然后进入 `detectInstall` 按 `launch.kind` 分派。

#### package：npm 包安装与 SDK 钉版本

`package` 分支对应“Kettu 从 npm 安装一个包到数据目录，并用用户的 Node.js 运行”。其检测顺序如下：

1. 如果 `ctx.versions` 为 `null`，直接返回 `no-version`。
2. 通过 `packageInstalls` 读取已安装的包安装。缺省实现是 `listInstalled(ctx.adaptersDir, id, package)`；随后用 `orderInstalls(installed, choice)` 排序，得到 `atPin`（目标版本可运行的安装）和 `other`（低于下限的安装）。
3. 如果定义带 `def.cli`，先用 `installForCli` 计算“这次启动实际运行哪个安装”以及“该安装要求的最低 CLI 版本”，再用 `findUserCli` 寻找满足条件的用户 CLI。找不到时返回 `not-installed`；找到但版本过低时返回带 `cli` 的 `not-installed`。
4. 对于 `library: true` 的 Harness，不在外部进程中运行，而是把入口模块加载进 Agent Host；因此它不要求用户的 Node 运行时版本来运行，但 npm 安装仍然需要 Node/npm。
5. 非 library 的 Harness 会检查 `ctx.node`：
   - 没有 `nodePath` 或 `nodeVersion`：返回 `node-missing`。
   - `nodeVersion` 低于 `requiresNode`：返回 `node-outdated`。
6. 如果既没有当前安装也没有可回退安装，并且没有 Node，返回 `node-missing`（`nodeToInstall` 场景）；如果没有 npm，返回 `needs-npm`。
7. 对于 `perSession` 的包 Harness，必须有 `sessionRouterPath`，否则返回 `cannot-run`（`noRouter`）。
8. 生成 `LaunchSpec`：
   - 有用户 CLI 且不是由环境变量指定时，把 CLI 路径通过变量传给适配器，或直接把 CLI 交给 SDK；
   - 没有用户 CLI 时，用 `installedSpec` 生成 `node <entry>`；
   - `perSession` 时加上 `[sessionRouterPath, node]` 前缀；
   - library 用 `librarySpec`，命令是入口模块本身。

`AdapterPlan` 是 `package` 分支返回的安装计划：

| 字段 | 含义 |
| --- | --- |
| `package` | npm 包名 |
| `version` | 这次启动想要的版本（来自 `VersionChoice`） |
| `installed` | 目标版本是否已有可运行的安装 |
| `current` | 这次启动实际运行的安装；可能为 `null` |
| `node` | 用户 Node 的路径 |
| `nodeVersion` | 用户 Node 的版本 |
| `npm` | npm 的路径 |
| `fallback` | 厂商包的低于下限回退安装，含版本、目录和 `LaunchSpec` |

`packageSpec` 生成 `node <entry> [args]`；`librarySpec` 生成“由驱动加载入口模块”的启动规格；`installedSpec` 在两者之间选择，并在缺少 Node 时抛出明确错误。`programRange(launch)` 会把 `launch.updates` 与 `>=${launch.minimum}` 合并成用户程序的 npm 范围。

**本节来源**
- [catalog.ts:379](file://src/agent-host/catalog.ts#L379)
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [versions.ts](file://src/agent-host/versions.ts)
- [shell-env.ts](file://src/agent-host/shell-env.ts)

#### binary：PATH 查找、桌面应用排除与归档回退

`binary` 分支面对的是厂商提供的原生可执行文件。检测按以下优先级进行：

1. **Harness 自己运行用户的 CLI**：如果 `def.cli` 存在且没有 `binaryOverride`，先用 `userCli` 按 `oldest` 下限查找用户 CLI。找不到返回 `not-installed`；找到后，`perSession` 且有路由时生成 `routedDetection`，否则生成 `binaryDetection`，并把 `cli` 附在结果上。
2. **用户手动选择的程序**：如果有 `binaryOverride`，先判断它是否可执行；对于 `.cjs`、`.mjs`、`.js` 脚本，如果定义带 `def.cli` 且文件存在，也允许作为覆盖。不可执行时返回 `chosenUnusable`；是桌面应用时返回 `chosenDesktopApp`；脚本可以经 `def.cli.resolve` 解析出 runner（例如 Node.js），然后探测版本并生成启动规格。
3. **PATH 查找**：用 `findCommands(launch.command, ctx)` 逐个候选检查。每个候选先经过 `isDesktopApp`（默认 `isDesktopAppBinary`）。桌面 GUI 应用不会作为 CLI 运行；如果遇到桌面应用，会记录第一个 `desktopMatch` 并继续找下一个候选。
4. 找到第一个非桌面可执行文件后，`perSession` 且有路由时走 `routedDetection`，否则走 `binaryDetection`。
5. 如果只找到桌面应用，返回 `chosenDesktopApp`，提示用户安装 CLI，而不是静默启动 GUI。
6. 如果 PATH 上完全没有程序，且定义声明了 `def.installs.archive` 并且有 `ctx.versions`，则读取 `installedArchives`（缺省 `listArchiveInstalls(ctx.adaptersDir, id)`），用 `orderInstalls` 取出可运行顺序，再用 `programPath(installed.dir, installed.cmd, platform)` 解析命令并检查可执行性。成功时返回带 `version` 和 `release` 的 `binaryDetection`；`programPath` 发现命令逃逸安装目录时，该记录被当作无效安装忽略。
7. 仍无结果时返回 `not-installed`，并附带安装提示。

这条分支体现了一个明确原则：**用户自己的副本优先**，因为它保留了用户的登录和配置；只有在用户没有可用副本时，才使用 Kettu 的归档安装。

```mermaid
flowchart TD
    B(["binary 分支"]) --> Cli{"def.cli 且未指定 override?"}
    Cli -->|"是"| UserCli["userCli：oldest 下限 + 版本探测"]
    Cli -->|"否"| Override{"binaryOverride 存在?"}
    Override -->|"是"| Chosen["可执行/脚本校验 → 桌面应用排除 → 探测版本"]
    Override -->|"否"| Path["findCommands 遍历 PATH"]
    Path --> Desktop{"isDesktopAppBinary?"}
    Desktop -->|"是"| SaveDesktop["记录 desktopMatch，继续"]
    Desktop -->|"否"| Found["找到程序"]
    SaveDesktop --> More{"还有候选?"}
    More -->|"是"| Path
    More -->|"否"| DesktopErr["chosenDesktopApp：提示这是桌面应用"]
    Found --> Spec["binaryDetection / routedDetection"]
    Path -->|"未找到"| Archive{"def.installs.archive 且有版本选择?"}
    Archive -->|"是"| Installed["orderInstalls(archives) → programPath → isExecutable"]
    Installed --> Spec
    Archive -->|"否"| Missing["not-installed"]
    Chosen --> Spec
    UserCli --> Spec
```

**图表来源**
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)
- [catalog.ts:1026](file://src/agent-host/catalog.ts#L1026)
- [catalog.ts:1097](file://src/agent-host/catalog.ts#L1097)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [desktop-app-binary.ts](file://src/agent-host/desktop-app-binary.ts)

#### uvx：需要 uv 且只认记录过的版本

`uvx` 分支运行形式是 `uvx <package>==<version> <args>`。检测顺序如下：

1. 用 `findCommand('uvx', ctx)` 查找 `uvx`。找不到时返回 `not-installed`，原因 `needs-uv`，`installed` 为 `null`。
2. 如果 `ctx.versions` 为 `null`，返回 `no-version`。
3. 如果定义带 `requiresUv` 且有 `ctx.probeCli`，询问 `uvx --version`。低于要求时返回 `needs-uv`，并带上实际版本；读不出版本时不做判断，留给启动阶段处理。
4. 读取 uvx 安装记录：`ctx.uvxVersion` 或 `readUvxVersion(ctx.adaptersDir, id)`。把“记录过的版本”和 `choice.ran`（之前跑过的版本）一起交给 `orderInstalls`，取第一个可运行版本。
5. 没有任何记录版本时返回 `not-installed`（`uvxNotInstalled`）。注意：**仅仅 PATH 上有 uv 不会把 uvx Harness 标记为已安装**，因为 uv 会缓存包，但 Kettu 只承认自己安装过或明确运行过的版本。
6. 有版本时生成 `LaunchSpec`：命令是 `uvx`，参数是 `package==version` 加 `launch.args`，`release` 为 `{ version, dir: null }`。

**本节来源**
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [versions.ts](file://src/agent-host/versions.ts)

#### node-script：只需要脚本文件

`node-script` 最简单：用 `ctx.isFile`（缺省为 `stat().isFile()`）检查 `launch.script` 是否存在。不存在时返回 `not-installed`，原因 `cannot-run`，`why` 直接说明脚本缺失。存在时用 `ctx.nodeRuntime.command` 运行脚本，`shell` 为 `false`，因此不依赖用户机器上的 Node。

**本节来源**
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)

### 用户程序的优先级

`detectAgent` 在进入 `detectInstall` 之前有两个前置分支：

1. **手动选择的程序**：当 `binaryOverride` 存在，且 `launch.kind` 是 `package` 或 `uvx`，并且定义没有 `def.cli` 时，先校验可执行性、排除桌面应用、探测版本，然后直接用 `ownProgramDetection` 生成“运行用户自己的程序”的检测结果。
2. **包 Harness 的用户命令**：当 `launch.kind` 是 `package`、`launch.command` 存在且定义没有 `def.cli` 时，`userPackageProgram` 会查找用户自己安装的命令，并检查：
   - CLI 本身是否可运行（`cliDetail`）；
   - 版本是否在 `programRange` 内；
   - 兼容性清单是否 `usable`。

   如果找到且通过检查，直接返回运行用户程序的检测；如果找到但被拒绝，则继续 `detectInstall`，并把 `unused` 附在结果上。

这条优先级是“用户程序 → Kettu 安装”的具体实现，也是 `UnusedProgram` 存在的原因：UI 需要知道用户程序为什么没有被采用。

**本节来源**
- [catalog.ts:944](file://src/agent-host/catalog.ts#L944)
- [catalog.ts:779](file://src/agent-host/catalog.ts#L779)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)

## 用户自带 CLI：installed-cli.ts

### CLI_FILES 与 SHIM_LIMIT

`CLI_FILES` 是 `CliFiles` 的默认实现，提供三个能力：

- `isFile`：用 `stat` 判断普通文件；
- `realpath`：解析符号链接；
- `readText(file, limit)`：读取全文或只读前 `limit` 字节；读取头部由 `readHead` 完成，避免把大文件整个读入内存。

`SHIM_LIMIT` 是 64 KB。代码注释说明 npm 和 pnpm 的 shim 通常小于 1 KB，因此超过该限制的 `.cmd` 不会被当作它们的 shim 来展开。

**本节来源**
- [installed-cli.ts:22](file://src/agent-host/installed-cli.ts#L22)
- [installed-cli.ts:43](file://src/agent-host/installed-cli.ts#L43)

### AdapterCli 契约

`AdapterCli` 描述“如何找到并运行用户自带的 CLI”：

| 字段 | 含义 |
| --- | --- |
| `command` | 在 PATH 上回答的命令名 |
| `manifestId` | 当 Harness 的 catalog id 旁边还有一个单独版本化的包时，用于清单的键（例如 `claude-cli`） |
| `variable` | 用户环境变量，设置后它是指定程序的唯一来源；没有则为空 |
| `installedAt` | 厂商安装器放置命令的位置；在 PATH 之后查找，解决“新 shell 才刷新 PATH”的问题 |
| `pinsVersion` | SDK 是否精确钉住一个 CLI 版本 |
| `resolve` | 把找到的路径解析成可直接启动的文件，可能带 runner 与环境变量 |
| `bundledFromDesktop` | 当 PATH 命中桌面 GUI 应用且没有独立 CLI 时，尝试从桌面应用目录推导内置 CLI 入口 |
| `minimum` | 某个已安装 SDK 所要求的最低 CLI 版本 |
| `oldest` | Harness 自己运行 CLI 时的最旧可运行版本 |

**本节来源**
- [installed-cli.ts:45](file://src/agent-host/installed-cli.ts#L45)

### 查找：findInstalledCli 与 findCommands

`findInstalledCli(cli, ctx, usable)` 的查找顺序是：

1. 如果 `cli.variable` 指定了环境变量且有值，该程序是唯一候选：
   - 先排除桌面 GUI 应用；
   - 如果是脚本，调用 `cli.resolve` 得到可启动文件和 runner，再探测版本；
   - 否则把候选交给后续检查。
2. 否则，`candidates` 依次产生：
   - `findCommands(cli.command, ctx)` 在 PATH 上的所有命中的程序；
   - `cli.installedAt(env, platform)` 给出的安装位置；对于 `.cjs`、`.mjs`、`.js` 脚本，允许普通文件命中。
3. 每个候选都会被解析、探测版本，并由 `usable` 判断是否可用。默认 `usable` 是 `!found.installed.problem`，即“能读出版本且没有已知问题”。
4. 返回第一个可用的候选；第一个可用候选之后的程序不会再被询问，这是性能上的重要约束。
5. 如果一个都不可用，返回 `null`，调用方据此给出 `not-installed` 或具体原因。

`findCommands` 与 `needsShell` 来自 `find-command.ts`。前者负责按 PATH 顺序产出候选，后者判断在 Windows 上是否需要通过 shell 启动 `.cmd`/`.bat`。

**本节来源**
- [installed-cli.ts:458](file://src/agent-host/installed-cli.ts#L458)
- [find-command.ts](file://src/agent-host/find-command.ts)

### Windows shim 与 needsShell

Windows 上的命令经常是 `.cmd` 或 `.bat` shim。`startable` 负责把 shim 展开成真正可启动的文件：

- 非 Windows 原样返回；
- `.exe`、`.com` 直接返回；
- `.cmd`、`.bat` 最多展开 `MAX_SHIM_DEPTH`（3）层，并用 `visited` 防止循环；
- 读取 shim 内容时受 `SHIM_LIMIT` 限制；
- `shimTarget` 优先识别 `%~dp0\...` 与 `%dp0%\...` 相对路径，并跳过 `node`/`bun` 这类运行时；
- 如果没有自定义 `SET` 赋值，再识别以绝对路径转发 `%*` 的 Yarn Classic、Scoop 等脚本；
- 如果发现自定义环境变量逻辑，宁可不展开，避免误拆解 wrapper。

`needsShell` 决定启动时是否需要 shell。`LaunchSpec.shell` 的注释明确说明：只有解析后的 `.cmd` 或 `.bat` 在 Windows 上才为 `true`。因此：

- 普通 `.exe`、原生二进制、Node 脚本都不需要 shell；
- 未展开的 `.cmd`/`.bat` 需要 shell；
- `packageCli` 在 Windows 上会优先寻找 shim 旁边的 `node.exe`，找不到才使用用户的 Node，以避免不必要的 shell。

**本节来源**
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [find-command.ts](file://src/agent-host/find-command.ts)

### 版本探测：CliVersions 与 parseCliVersion

`parseCliVersion` 从 `--version` 输出中提取第一个 `x.y.z`，允许带前导 `v`/`V`，也允许预发布和构建后缀。

`CliVersions` 是带缓存的版本探测器：

- 缓存键由程序、附加参数、文件大小和修改时间组成；CLI 自更新后大小或时间变化，缓存自然失效。
- 脚本变化时，缓存键使用脚本自身，而不是运行它的 runner。
- 在真正启动进程之前，先做桌面应用检查；桌面 GUI 可执行文件不会被 `spawn` 去问 `--version`。
- 超时、启动失败或信号属于“瞬态失败”，会立刻再问一次；如果第二次以同样方式失败，则保留该结果，避免每次检测都等待一个会挂起的程序；如果失败方式不同，则不保留。
- `clear()` 用于显式检查、更新检查和“重新加载环境”，会清空所有缓存，包括 wrapper/shim 这种 `stat` 不变的脚本。

**本节来源**
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)

### 最旧可运行版本：checkCli、oldest、minimum 与 compareVersions

`checkCli(installed, minimum)` 把探测到的 CLI 版本与最低要求比较，产出 `InstalledCli.problem`：

- `unsupported`：该文件不能以所需方式运行，例如 Windows 上不是原生程序；
- `failed`：版本读取失败；
- `too-old`：版本低于最低要求；
- `null`：可用。

`oldest` 是 Harness 自己运行 CLI 时的固定下限，例如 Claude Code 的 `2.1.50`、Codex 的 `0.166.0`、Antigravity 的 `1.5.9`、OpenCode 的 `2.0.32`。`minimum(dir, adapterPackage, files)` 则用于 SDK 钉版本的场景：某个已安装的 SDK 包要求的最低 CLI 版本可能随 SDK 版本变化。

`installForCli` 在 `package` 分支中把两者结合起来：

- 如果 SDK 不钉版本、没有探测到版本，或程序由环境变量指定，直接使用最新安装，最低版本取该安装的 `minimum` 或 `oldest`；
- 如果 SDK 钉版本，则遍历目标版本的安装，找第一个 CLI 版本满足其 `minimum` 的安装；
- 如果没有任何安装满足，说明用户 CLI 对目标 SDK 太旧；如果目标版本的安装存在但 CLI 仍不满足，则报告 `too-old`；
- 如果目标版本尚未安装，则返回 `current: null`，由首次启动安装，并用可回退安装或 `oldest` 计算最低版本。

版本比较统一使用 `compareVersions`，它负责处理版本字符串之间的先后关系，避免各处自行解析。

**本节来源**
- [installed-cli.ts:589](file://src/agent-host/installed-cli.ts#L589)
- [catalog.ts:642](file://src/agent-host/catalog.ts#L642)
- [versions.ts](file://src/agent-host/versions.ts)

### 内建 CLI 定义

`installed-cli.ts` 导出了若干 `AdapterCli` 常量，覆盖常见 Harness 的 CLI 查找与解析：

| 导出 | `command` | 变量或清单键 | 最旧版本 | 说明 |
| --- | --- | --- | --- | --- |
| `CLAUDE_CLI` | `claude` | `CLAUDE_CODE_EXECUTABLE`、`manifestId: claude-cli` | `2.1.50` | 非 Windows 查 `~/.local/bin/claude` 与 `~/.claude/local/claude`；Windows 要求原生程序 |
| `CODEX_CLI` | `codex` | `CODEX_PATH` | `0.166.0` | 识别 npm 的 `@openai/codex/bin/codex.js`，解析到真正的平台二进制并设置 npm 环境 |
| `AGY_CLI` | `agy` | 无 | `1.5.9` | 查 `~/.local/bin/agy`、`~/.gemini/bin/agy` 以及 Windows 的 `%LOCALAPPDATA%\agy\bin` |
| `OPENCODE_CLI` | `opencode` | 无 | `2.0.32` | 按找到的原样运行，Windows 上可由 shell 启动 shim |
| `ZCODE_CLI` | `zcode` | `ZCODE_EXECUTABLE` | 无固定 `oldest` | 优先独立安装，兜底从桌面应用目录推导内置 CLI；JS 入口可用 runner 运行 |
| `packageCli(command, installedAt)` | 参数指定 | 无 | 无 | 通用包命令解析：Windows 展开 shim、寻找旁边的 `node.exe`，否则用用户 Node |

`CLAUDE_CLI` 的注释说明了为什么 `pinsVersion` 为 `false`：它只强制 stream-json / apply_flag_settings 协议的固定下限，而不把用户 CLI 锁死到 SDK 包滚动的 `claudeCodeVersion` 上。

**本节来源**
- [installed-cli.ts:194](file://src/agent-host/installed-cli.ts#L194)
- [installed-cli.ts:220](file://src/agent-host/installed-cli.ts#L220)
- [installed-cli.ts:251](file://src/agent-host/installed-cli.ts#L251)
- [installed-cli.ts:281](file://src/agent-host/installed-cli.ts#L281)
- [codex-binary.ts](file://src/agent-host/codex-binary.ts)

## ACP Registry：registry.ts

ACP Registry 是 Agent 发布元数据的只读来源，`registry.ts` 负责获取、解析和严格校验它。它不是 Kettu 自营的安装服务；Kettu 只消费其中的公开元数据，并在本机完成安装。

| 导出或常量 | 作用 |
| --- | --- |
| `REGISTRY_URL` | Registry 的唯一入口地址；必须使用 HTTPS |
| `parseRegistry` | 解析 Registry 响应，并按 schema 校验 |
| `followsRegistry` | 判断给定来源或引用是否符合 Registry 约定，从而决定能否作为 Registry 来源采用 |
| `registryRelease` | 从解析后的 Registry 中取出某个 Harness 的发布条目 |
| `readLimited` | 限长读取响应体，配合 `MAX_BYTES` 防止超大响应 |
| `RegistryRelease` | 发布条目的联合类型，覆盖 `archive`、`uvx`、`package` 三种形态 |

`RegistryRelease` 的三种形态对应三种安装通道：

- `archive`：平台/架构对应的发布归档；
- `uvx`：Python 包，通过 `uvx` 运行；
- `package`：npm 包。

Registry 的校验是严格白名单式的，只接受明确允许的字段和格式：

| 校验项 | 规则 | 目的 |
| --- | --- | --- |
| `STABLE_VERSION` | 只接受稳定版本号格式 | 拒绝任意字符串作为版本 |
| `SHA256` | 接受 64 位十六进制摘要格式 | 保证归档摘要可被校验 |
| HTTPS | `REGISTRY_URL` 与发布地址必须为 HTTPS | 防止明文传输与降级 |
| `MAX_BYTES` | `readLimited` 的读取上限 | 防止响应体耗尽内存 |
| schema | 只取 `RegistryRelease` 声明的字段 | 未知字段不进入运行时，避免元数据注入 |

`parseRegistry` 在解析失败、字段缺失或格式不符时拒绝整份数据；不存在“部分信任”的降级路径。这样版本选择只能看到结构明确、格式合法的 release。

**本节来源**
- [registry.ts:12](file://src/agent-host/registry.ts#L12)
- [registry.ts:44](file://src/agent-host/registry.ts#L44)
- [registry.ts:58](file://src/agent-host/registry.ts#L58)
- [registry.ts:98](file://src/agent-host/registry.ts#L98)
- [registry.ts:211](file://src/agent-host/registry.ts#L211)

## 兼容性清单：harness-manifest.ts

兼容性清单是一份带签名的 JSON，用来告诉 Kettu“哪些版本可以运行、哪些版本有问题、推荐哪个版本”。它位于 `MANIFEST_URL`，通过 HTTPS 获取。

| 导出或类型 | 作用 |
| --- | --- |
| `MANIFEST_URL` | 清单地址；必须使用 HTTPS |
| `MANIFEST_KEYS` | 清单允许声明的 Harness 键集合，防止注入任意 id |
| `SignedManifest` | 清单的外层结构：`payload` 加 `signature` |
| `HarnessRule` | 单个 Harness 的兼容性规则 |
| `verifySignature` | 使用 Ed25519 校验 `payload` 与 `signature` |
| `inNpmRange` | 判断版本是否落在 npm 范围内，支持 `includePrerelease` |
| `usable` | 判断某个版本是否被规则允许运行 |
| `heldBack` | 判断版本是否被清单扣住 |
| `letThrough` | 判断版本是否被清单明确放行 |

`HarnessRule` 的字段及语义如下：

| 字段 | 含义 |
| --- | --- |
| `kettu` | 该规则适用的 Kettu 版本范围 |
| `supported` | 支持的 Harness 版本范围 |
| `recommended` | 推荐版本或推荐范围 |
| `broken` | 已知有问题的版本范围 |
| `fallback` | 推荐不可用时的回退版本 |
| `preferred` | 首选版本，供选择逻辑优先采用 |
| `sha256` | 允许的安装包摘要，用于固定归档内容 |

签名校验使用 Ed25519。`update-keys.json` 保存受信公钥；`verifySignature` 用这些公钥验证 `payload`。如果签名缺失、格式错误或验证失败，清单不得参与版本选择。这样即使传输过程被替换，也无法让 Kettu 接受攻击者构造的“推荐版本”。

几个判定函数的语义需要区分：

- `inNpmRange(version, range, includePrerelease)`：使用 npm 语义判断版本是否在范围内。`includePrerelease` 决定预发布版本是否参与匹配；默认不把预发布版本当作稳定范围的一部分。
- `usable(rule, version)`：综合规则判断该版本是否可以运行；它会考虑 `supported`、`broken` 以及显式放行。
- `heldBack(rule, version)`：返回该版本被扣住的原因；被扣住的版本不会成为用户程序的首选。
- `letThrough(rule, version)`：表示清单明确允许某个版本越过默认限制，属于白名单式例外。

在检测链路中，`ctx.manifestRule` 会被传给 `userPackageProgram`，用于判断用户自己的包命令版本是否 `usable`。如果不通过，检测会继续安装 Kettu 自己的版本，并返回 `UnusedProgram`，其 `why.kind` 为 `manifest` 或 `range`。

**本节来源**
- [harness-manifest.ts:12](file://src/agent-host/harness-manifest.ts#L12)
- [harness-manifest.ts:15](file://src/agent-host/harness-manifest.ts#L15)
- [harness-manifest.ts:24](file://src/agent-host/harness-manifest.ts#L24)
- [harness-manifest.ts:139](file://src/agent-host/harness-manifest.ts#L139)
- [harness-manifest.ts:194](file://src/agent-host/harness-manifest.ts#L194)
- [harness-manifest.ts:203](file://src/agent-host/harness-manifest.ts#L203)
- [catalog.ts:779](file://src/agent-host/catalog.ts#L779)

## 版本选择：harness-versions.ts 与 harness-versions.json

版本选择的目标是产生一个 `TargetRelease`，告诉检测“这次启动想运行哪个版本”。优先级固定为：

1. 清单中的 `recommended`（如果存在且可用）；
2. ACP Registry 中的 release；
3. 随应用发布的内置 `harness-versions.json`。

`TargetRelease.source` 标记最终来源，便于 UI 和日志解释版本从哪里来。下图给出选择顺序：

```mermaid
flowchart TD
    V(["需要选择版本"]) --> M{"清单有 recommended 且可用?"}
    M -->|"是"| MS["TargetRelease.source = 清单"]
    M -->|"否"| R{"Registry 有可用 release?"}
    R -->|"是"| RS["TargetRelease.source = Registry"]
    R -->|"否"| B{"内置 bundled 有 release?"}
    B -->|"是"| BS["TargetRelease.source = 内置"]
    B -->|"否"| N["no-version"]
```

对于不由 Registry 列出的 Harness，`targetRelease` 只接受清单推荐；没有推荐时返回 `null`，由该 Harness 保留内置版本并跟随厂商自己的更新。

`KettuRelease.archives` 描述平台/架构到归档的映射，键的格式是 `<platform>-<arch>`，例如 `darwin-arm64`、`win32-x64`、`linux-x64`。`binary-install.ts` 的 `archiveKey` 负责构造同样的键，确保版本表、Registry 与本地安装记录使用同一套平台标识。

`VersionChoice` 表达“这次启动想要什么版本、之前跑过什么、哪些失败过”：

| 字段 | 含义 |
| --- | --- |
| `wanted` | 本次启动优先尝试的版本（在 `catalog.ts` 中读取为 `choice.wanted`） |
| `ran` | 之前成功运行过的版本 |
| `failed` | 失败过的版本集合，应避免再次选择 |

`orderInstalls(installs, choice)` 把候选安装排序，返回 `{ runs, below }`：

- `runs` 是这次启动可以依次尝试的安装；
- `below` 是低于厂商包下限的安装，用于“下限版本装不上时”的回退。

排序规则可以概括为：

1. 想要版本优先；
2. 之前成功运行过的版本次之；
3. 失败过的版本跳过；
4. 对于厂商包，低于下限的安装不会进入 `runs`，而是作为 `below` 回退候选，按新到旧排列。

这三条规则在三种安装通道中都被复用：

- **package**：`packageInstalls` 调 `listInstalled`，再用 `orderInstalls` 得到 `atPin` 与 `other`；
- **binary 归档**：`orderInstalls(installs, choice).runs` 依次尝试 `programPath`；
- **uvx**：把磁盘记录版本与 `choice.ran` 合并成带 `installedAt` 的列表，再交给 `orderInstalls`，取第一个版本。

当 `ctx.versions` 为 `null` 时，`package` 与 `uvx` 分支会直接返回 `no-version`，因为该 Harness 不由 Kettu 安装，也就没有“Kettu 的版本选择”。

`harness-versions.json` 是构建期写入的内置版本表。其 `registry.agents` 只保留版本脚本白名单中的六个 Registry id（`claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp`）中实际出现在 listing 的条目；`kettu` 只保留 `claude-code`。因此运行时的 `BUNDLED.kettu` 表只含 `claude-code`，其它 Harness 不会从这里获得内置版本。文件里的 `manifest` 字段仍是未经校验的签名信封，只有通过 `verifyManifest` 后才可使用。

**本节来源**
- [harness-versions.ts:40](file://src/agent-host/harness-versions.ts#L40)
- [harness-versions.ts:253](file://src/agent-host/harness-versions.ts#L253)
- [harness-versions.ts:277](file://src/agent-host/harness-versions.ts#L277)
- [harness-versions.ts:296](file://src/agent-host/harness-versions.ts#L296)
- [harness-versions.json:125](file://src/agent-host/harness-versions.json#L125)
- [binary-install.ts:109](file://src/agent-host/binary-install.ts#L109)

## 安装通道

### 目录布局

Kettu 的安装根由 `DetectContext.adaptersDir` 给出，注释明确为 `<userData>/agents`。各通道的落盘方式不同：

| 内容 | 路径或记录 | 说明 |
| --- | --- | --- |
| npm 包安装 | `<adaptersDir>/<id>/<version>/node_modules/<package>` | `packageDir` 生成；入口由 `InstalledAdapter.entry` 给出 |
| Kettu 扩展文件 | `.extensions` | `EXTENSIONS_FOLDER` 常量；驱动会在安装旁边写入 Pi 扩展等文件 |
| 发布归档 | `InstalledArchive.dir` | `listArchiveInstalls` 读取；命令由 `programPath(dir, cmd, platform)` 解析 |
| uvx | `<adaptersDir>/<id>` 下的版本记录 | `readUvxVersion` 读取；包本体由 uv 缓存 |
| 旧版本清理 | 安装目录内部 | `removeStaleInstalls`、`removeStaleArchives` 清理过期版本 |

```mermaid
graph TD
    UserData["用户数据目录/agents（adaptersDir）"] --> H1["harness-id"]
    H1 --> P1["version/node_modules/package"]
    H1 --> Ext[".extensions"]
    H1 --> Rec["归档安装记录 / uvx 版本记录"]
    P1 --> Entry["LaunchSpec：node entry"]
    Rec --> Archive["ArchiveEntry → programPath(dir, cmd, platform)"]
```

**图表来源**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)

### adapter-install：npm 包安装与运行

`adapter-install.ts` 负责 npm 包的安装、运行和清理，主要导出包括：

- `installAdapter`：把指定版本的包安装到数据目录；
- `NPM_INSTALL_ARGS`、`OMIT_CLI_ARG`：固定 npm 安装参数，保证安装结果可预测；
- `listInstalled`：列出某个 Harness 的包安装；
- `runNpm`：运行 npm；
- `runProgram`：启动子进程；
- `programFailure`：把退出码、超时、信号等转换为可读的失败原因；
- `readInstallFiles`、`removeInstall`、`removeStaleInstalls`、`removeTree`：读取安装文件、移除单个安装、清理过期安装和目录树；
- `InstalledAdapter`、`InstallOptions`、`ProgramOptions`、`ProgramRun`：安装与运行的输入输出类型。

安装发生在 `adaptersDir/<id>/<version>`，并通过 `node_modules/<package>` 形成可运行的入口。`Detection.spec` 允许为 `null`，正是因为检测只产生安装计划；首次启动时，启动路径才会调用安装能力。

**本节来源**
- [adapter-install.ts:17](file://src/agent-host/adapter-install.ts#L17)
- [adapter-install.ts:133](file://src/agent-host/adapter-install.ts#L133)
- [adapter-install.ts:254](file://src/agent-host/adapter-install.ts#L254)
- [adapter-install.ts:339](file://src/agent-host/adapter-install.ts#L339)
- [adapter-install.ts:416](file://src/agent-host/adapter-install.ts#L416)

### archive-install：发布归档

`archive-install.ts` 负责原生发布归档：

- `installArchive`：安装归档，并记录版本、目录、命令和参数；
- `listArchiveInstalls(adaptersDir, id)`：列出某 Harness 的归档安装；
- `programPath(dir, cmd, platform)`：在安装目录中解析命令路径；如果命令逃逸目录，会被拒绝；
- `removeStaleArchives`：清理过期归档；
- `InstalledArchive`、`ArchiveInstallOptions`：安装记录与选项类型。

归档安装的命令来自 `InstalledArchive.cmd`，参数来自 `InstalledArchive.args`。检测在 PATH 找不到程序时，才会使用这些安装。

**本节来源**
- [archive-install.ts:56](file://src/agent-host/archive-install.ts#L56)
- [archive-install.ts:84](file://src/agent-host/archive-install.ts#L84)
- [archive-install.ts:243](file://src/agent-host/archive-install.ts#L243)
- [archive-install.ts:275](file://src/agent-host/archive-install.ts#L275)

### binary-install：归档入口的描述

`binary-install.ts` 提供归档安装的元数据描述：

- `BinaryInstalls`：`AgentDefinition.installs` 的类型，声明是否支持归档安装；
- `archiveKey(platform, arch)`：构造 `<platform>-<arch>` 键；
- `ArchiveEntry`：单个平台/架构的归档条目，包含下载地址、摘要、命令和参数。

`KettuRelease.archives` 与 `archiveKey` 使用同一套键格式，因此版本表、Registry 与本地安装记录可以互相对齐。

**本节来源**
- [binary-install.ts:16](file://src/agent-host/binary-install.ts#L16)
- [binary-install.ts:52](file://src/agent-host/binary-install.ts#L52)
- [binary-install.ts:109](file://src/agent-host/binary-install.ts#L109)

### uvx-install：记录版本而不是扫描缓存

`uvx-install.ts` 的 `readUvxVersion(adaptersDir, id)` 读取 Kettu 记录的 uvx 版本。检测只承认“Kettu 安装过”或“之前明确运行过”的版本，而不会因为 `uvx` 在 PATH 上或 uv 缓存里存在某个包，就把该 Harness 标记为已安装。这避免了“用户碰巧用过一次 uvx”导致 Kettu 误判安装状态。

**本节来源**
- [uvx-install.ts:16](file://src/agent-host/uvx-install.ts#L16)

### desktop-app-binary：不启动 GUI 也能识别

`desktop-app-binary.ts` 导出 `isDesktopAppBinary(file, platform)`。它通过静态文件检查识别桌面 GUI 应用二进制，而不是启动程序。检测代码和 `CliVersions` 都会在探测版本之前调用它，因此 Antigravity 这类 GUI 可执行文件不会被误当成 CLI，也不会被 `spawn` 去询问版本。

**本节来源**
- [desktop-app-binary.ts:1024](file://src/agent-host/desktop-app-binary.ts#L1024)
- [catalog.ts:1026](file://src/agent-host/catalog.ts#L1026)

### codex-binary：穿透 npm 包装

`codex-binary.ts` 导出 `codexBinary`、`npmCodexEnv` 和类型 `AdapterLookup`。当用户安装的是 npm 版 Codex 时，`CODEX_CLI.resolve` 会识别 `@openai/codex/bin/codex.js` 这层包装，然后：

- 用 `codexBinary(root, platform, ...)` 找到真正的平台二进制；
- 用 `npmCodexEnv(root)` 构造该安装需要的环境变量；
- 在 Windows 上避免直接运行不能独立启动的 JS 包装。

这样既保留了用户自己的安装，又不会把包装脚本误当作最终程序。

**本节来源**
- [codex-binary.ts:29](file://src/agent-host/codex-binary.ts#L29)
- [codex-binary.ts:59](file://src/agent-host/codex-binary.ts#L59)
- [codex-binary.ts:77](file://src/agent-host/codex-binary.ts#L77)

### 惰性安装策略

整条链路遵循“检测只计划、启动才安装”：

- `Detection.available` 可以在没有当前安装时返回，`AdapterPlan.installed` 为 `false`，`current` 为 `null`；
- `AdapterPlan.version` 的注释明确说明“首次启动会安装它”；
- 安装目录按版本隔离，更新后由 `removeStaleInstalls` / `removeStaleArchives` 清理旧版本；
- 安装失败不会伪造 `LaunchSpec`，而是把失败原因沿启动路径上报。

**本节来源**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)

## 更新与检查

### agent-updates.ts：按需版本探测

`agent-updates.ts` 负责“某个程序是否有更新”的探测，主要导出包括：

- `parsePlainVersion`：从厂商输出中提取纯版本号；
- `fetchLatest`：获取 npm 包的最新版本；
- `fetchProgramLatest`：探测程序自身报告的最新版本；
- `fetchBrewLatest`：读取 Homebrew 侧的最新版本；
- `decideUpdate`：根据当前版本与探测结果决定是否提示更新；
- `LatestFound`、`LatestOptions`、`ProgramLatestOptions`：探测结果与选项类型。

这些能力被 `agents.ts` 的监督器用于版本检查。它们是**按需触发的探测**，不会在后台自动安装新版本，也不存在常驻 Daemon 或自动更新服务。检测链路本身不会调用更新探测；更新检查是独立动作。

**本节来源**
- [agent-updates.ts:221](file://src/agent-host/agent-updates.ts#L221)
- [agent-updates.ts:120](file://src/agent-host/agent-updates.ts#L120)
- [agent-updates.ts:246](file://src/agent-host/agent-updates.ts#L246)
- [agent-updates.ts:321](file://src/agent-host/agent-updates.ts#L321)
- [agents.ts:1432](file://src/agent-host/agents.ts#L1432)

### tools/harness-checks：端到端协议检查

`tools/harness-checks` 是开发与 CI 使用的端到端检查工具，不属于桌面应用运行时。它使用与桌面应用相同的 catalog、安装器和版本比较，因此检查看到的就是应用看到的行为。README 说明当前检查范围只有两个 Harness：**Claude Agent SDK（`claude-code`）与 Codex（`codex`）**，且无需登录即可运行；检查结果用于兼容性清单。

`check.mjs` 的 `HARNESSES` 只包含 `claudeCode` 与 `codex`：

```ts
export const HARNESSES = [claudeCode, codex]
```

检查模块按职责划分：

| 模块 | 作用 |
| --- | --- |
| `check.mjs` | 入口：读取上次工件、挑选版本、运行检查、写出 `harness-checks.json` |
| `report.mjs` | 为连续失败的版本开 Issue |
| `common.mjs` | 共享的日志、程序运行、npm 查询与逐行 JSON-RPC 客户端 |
| `kettu.mjs` | 通过 Vite 模块运行器加载应用的 catalog、安装器、版本比较与 `BUNDLED` |
| `hosted.mjs` | 带 preferred interface 的 Harness 所用的候选版本范围与托管上下文辅助函数 |
| `claude-code.mjs`、`claude-fields.mjs` | Claude Agent SDK 的检查流程与 Kettu SDK 字段比对 |
| `codex.mjs`、`codex-schema.mjs` | Codex 的检查流程与 app-server schema 裁剪/比对 |

`kettu.mjs` 通过 `runnerImport` 从源码加载 `buildCatalog`、`installAdapter`、`installArchive`、`programPath`、`findCommand`、`isExecutableFile`、`satisfiesNode`、`compareVersions`、`versionAtLeast` 与 `BUNDLED`，因此检查不会另造一套安装或版本逻辑。

#### 版本挑选

- **范围内的版本**：Claude Agent SDK 的更新范围，以及 catalog 支持的 Codex 版本。
- **发布满 6 小时**：版本发布至少 6 小时后才检查，给 npm 留出上传全部平台包的时间（`WAIT_MS`）。
- **新版本**：只检查比此前所有版本都新的版本；一次运行每个 Harness 最多检查 3 个（`NEW_PER_RUN`），从最新开始。第一次检查的 Harness 只取最新版本。
- **再次检查**：此前失败过一次的版本会在下一轮重试；重试通过就清除失败，连续第二次失败才会被标记为损坏。

每个 Harness 最多保留 20 条结果（`KEPT_PER_HARNESS`），只保留最新版本。

#### 工件与 tracked 集合

产出工件时，`check.mjs` 以当前 `HARNESSES` 构造 `tracked` 集合：

- `seen` 只保留 `tracked` 中 Harness 的记录；
- 上一轮 `results` 中不属于当前 Harness 的条目会被丢弃；
- 用 `--only` 排除的 Harness 会保留上一轮同一列表中的结果，但前提仍是它属于 `tracked`。

因此，已删除 Harness 的旧结果不会继续留在新工件中。当前两个 Harness 都不声明 `protocol`，新的运行不会写入 `interfaces`；该字段仅为兼容旧工件保留，当前为空。`results` 与 `interfaces` 都按 Harness 顺序、再按版本从新到旧排序。

工件写入采用 `${out}.partial` 再 `rename` 的方式，避免留下半个文件。工件包含 `generatedAt`、`commit`、`results`、`interfaces`、`seen`；每条结果记录 `harness`、`version`、`publishedAt`、`status`、`step`、`log`（末尾最多 4 KB）、`checkedAt` 与连续失败次数 `failures`。

#### 检查内容

| Harness | 步骤 | 无从登录时的停止点 |
| --- | --- | --- |
| Claude Agent SDK | `install`、`cli`、`initialize`、`types` | `initialize` 之后：继续一轮需要登录 |
| Codex | `install`、`schema`、`initialize`、`models`、`thread` | 临时 `thread/start` 之后：继续一轮需要登录 |

- **Claude Agent SDK**：`install` 像应用一样安装 SDK 但不带它附带的 CLI；`cli` 从 npm 安装 SDK 在 `claudeCodeVersion` 中指定的 Claude Code 版本，模拟用户自己的 `claude`；`initialize` 通过 SDK 运行它，并期望版本、模型和命令一致；`types` 把 Kettu 自己的 SDK 类型（`src/agent-host/claude/sdk.ts`）与新 SDK 声明比对，只有“范围内最旧 SDK 声明、而新 SDK 不再声明”的字段才会导致失败。
- **Codex**：`install` 从 npm 安装 `@openai/codex`，并期望 `codex --version` 指向它；`schema` 运行 `codex app-server generate-json-schema --experimental`，与 `src/agent-host/codex/app-server.schema.json` 的裁剪版比较——新 schema 增加内容通过，缺失裁剪版中的方法、字段、标记变体或值则失败；`initialize` 启动 `codex app-server` 并检查 user agent 中的版本；`models` 期望 `model/list` 返回模型；`thread` 期望临时 `thread/start` 返回线程。

检查失败会记录失败步骤与日志尾部，但整轮运行仍然成功，使工件成为最新结果；某个 Harness 当天无法读取版本（npm 或厂商侧失败）时保留此前结果；只有工具自身出错（例如脚本中的 `TypeError`、`ReferenceError`）才会让运行失败，避免工具缺陷把某个版本误标为损坏。

#### report.mjs：只为当前两个 Harness 开 Issue

`report.mjs` 的 `NAMES` 只映射 `claude-code` 与 `codex`：

```ts
const NAMES = {
  'claude-code': 'Claude Agent SDK',
  codex: 'Codex',
}
```

它只遍历工件中的 `results`，并先用 `Object.hasOwn(NAMES, result.harness)` 过滤，因此不会处理已删除 Harness 的旧条目。对连续失败 `failures >= 2` 的版本，最多开一个 Issue：

- 标题为 `Harness check fails: <Harness 名称> <version>`；
- 正文包含失败步骤、发布时间、最后检查时间、可用的运行链接与日志尾部；
- 若同标题的 Issue 已存在（无论打开还是关闭），不再新建；
- 需要 `GH_TOKEN` 与 `GH_REPO`；`--dry-run` 只打印将开的内容；
- 只有 `main` 分支的运行会真正开 Issue，其它分支只打印。

`report.mjs` 不再处理 `protocol` 或 `interfaces`：它只读取 `results`，当前检查也不产生 interface 结果。

**本节来源**
- [README.md:3](file://tools/harness-checks/README.md#L3)
- [check.mjs:19](file://tools/harness-checks/check.mjs#L19)
- [check.mjs:49](file://tools/harness-checks/check.mjs#L49)
- [check.mjs:60](file://tools/harness-checks/check.mjs#L60)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [hosted.mjs](file://tools/harness-checks/hosted.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [claude-fields.mjs](file://tools/harness-checks/claude-fields.mjs)
- [codex.mjs](file://tools/harness-checks/codex.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
- [report.mjs:16](file://tools/harness-checks/report.mjs#L16)
- [report.mjs:36](file://tools/harness-checks/report.mjs#L36)

### harness-manifest.test.ts：解析与签名失败场景

`harness-manifest.test.ts` 覆盖清单的失败路径，重点包括：

- 解析失败：结构不符合 `SignedManifest`；
- 字段不允许：超出 `MANIFEST_KEYS` 或 schema 的键；
- 签名缺失或格式错误；
- 使用错误公钥或不匹配的 `payload` 导致 Ed25519 验证失败；
- 已验证的清单才能产生 `HarnessRule`。

测试还覆盖规则匹配：第一个 Kettu 版本范围命中的规则生效；`broken` 与 `supported` 决定版本是否可用；`fallback` 把版本从 preferred interface 扣回；`preferred` 让版本越过 catalog 的检查范围；`claude-cli` 与 `claude-code` 的规则相互独立。

这些测试保证：清单解析器不会因为一个畸形响应而接受未经验证的版本建议，也不会把未知字段带入运行时。

**本节来源**
- [harness-manifest.test.ts:34](file://src/agent-host/harness-manifest.test.ts#L34)
- [harness-manifest.test.ts:93](file://src/agent-host/harness-manifest.test.ts#L93)
- [harness-manifest.test.ts:152](file://src/agent-host/harness-manifest.test.ts#L152)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)

### 版本与价格维护脚本

`tools/harnesses/update-versions.mjs` 是**构建期**维护脚本，由 Release workflow 在构建前运行，用来写入 `src/agent-host/harness-versions.json`；它不参与运行时检测、安装或版本协商。脚本的主要行为：

- `SOURCE` 指向 ACP Registry 的 listing，`MANIFEST` 指向 `https://download.kettu.sh/harnesses.json`，`TARGET` 是 `src/agent-host/harness-versions.json`，签名公钥读取自 `src/main/update-keys.json`。
- `cutAgent(agent)` 只保留 Registry agent 的 `id`、`version` 与 `distribution`；`distribution` 只保留 `npx.package`、`uvx.package`，以及 `binary` 中每个平台条目的 `archive`、`cmd`、`args`、`sha256`。Registry 自己的参数与环境变量被丢弃，因为每个 Harness 的 launch 另有定义。
- `bundle(listing, kettu, manifest)` 用固定白名单只保留六个 Registry id：`claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp`；并把 `kettu` 过滤为只保留 `claude-code`。因此生成的 `harness-versions.json` 不再包含其它 Harness 的内置条目。
- `manifestSequence` 与 `readManifest` 用应用同一套密钥校验清单：`payload`/`signature` 必须是 base64url，Ed25519 签名必须成立，文档的 `sequence` 必须是正整数；服务返回的 `sequence` 不能旧于已提交的清单。Registry 或清单获取失败时，脚本保留已提交的部分并打印 warning。
- 写出前用 Prettier 的仓库配置格式化，确保通过格式检查。

因此，`harness-versions.json` 中 `registry.agents` 的内容来自上述六个 id 的白名单交集，`kettu` 只含 `claude-code`（当前文件中的 `kettu.claude-code.version` 即由该路径维护）。这些数据只在应用启动时被 `parseBundled` 读取为 `BUNDLED`，脚本本身不会在运行时执行。

`tools/usage/update-prices.mjs` 维护的是 LiteLLM 的模型价格快照，写入 `src/agent-host/usage/prices.json`，供用量页面使用；它与 Harness 的安装、检测和版本协商无关，不应被误认为版本来源。它同样由 Release workflow 在构建前运行，应用运行时不发起价格请求。

**本节来源**
- [update-versions.mjs:63](file://tools/harnesses/update-versions.mjs#L63)
- [update-versions.mjs:91](file://tools/harnesses/update-versions.mjs#L91)
- [update-versions.mjs:167](file://tools/harnesses/update-versions.mjs#L167)
- [harness-versions.json:125](file://src/agent-host/harness-versions.json#L125)
- [update-prices.mjs:1](file://tools/usage/update-prices.mjs#L1)

## 常见问题与排障

| 现象 | 可能原因 | 代码中的判定 | 处理建议 |
| --- | --- | --- | --- |
| 命令在 PATH 上但无法启动 | `.cmd`/`.bat` 需要 shell；shim 无法展开；文件没有执行权限 | `needsShell`、`startable`、`shimTarget`、`SHIM_LIMIT`、`chosenUnusable` | 在 Windows 上确认命令是原生 `.exe`，或让 Kettu 通过 shell 启动；检查 shim 是否包含自定义 `SET` 或超过 64 KB |
| 安装器把命令放在新 shell 才有的 PATH 上 | 当前进程的环境没有刷新 | `installedAt` 查找 | 使用 `Reload environment`，或让 Kettu 从 `installedAt` 的固定位置找到程序 |
| Node 版本不足 | `requiresNode` 高于本机版本 | `node-outdated`、`satisfiesNode` | 升级 Node；library 型 Harness 不要求 Node 运行，但 npm 安装仍需要 Node |
| Node 缺失或不可读 | 没有 `nodePath`，或 `node --version` 失败 | `node-missing`、`node.unreadable` | 安装 Node，或修复 PATH；查看 `detail` 中给出的路径与原因 |
| uv 版本不足 | `requiresUv` 高于本机 `uvx --version` | `needs-uv`、`compareVersions` | 升级 uv；如果版本读不出来，Kettu 不会提前拦截，而是留给首次运行 |
| 用户装的是桌面应用而不是 CLI | PATH 命中了 GUI 二进制 | `isDesktopAppBinary`、`desktopMatch`、`chosenDesktopApp` | 安装厂商的命令行版本；不要把手动选择指向 `.app` 或 GUI 可执行文件 |
| 用户自己的程序被忽略 | 版本超出允许范围，或被清单扣住 | `UnusedProgram`、`why.kind` 为 `range` 或 `manifest` | 升级/降级到支持范围；查看清单的 `supported`/`broken` 说明 |
| 版本被清单 heldBack | `broken` 命中或不在 `supported` 内 | `usable`、`heldBack` | 换用推荐版本；清单明确放行的版本才会通过 `letThrough` |
| Registry 不可达 | 网络失败、HTTPS 校验失败或 schema 不符 | `parseRegistry`、`readLimited`、版本选择回退 | Kettu 会回退到内置 bundled；如果仍然没有可用版本，会返回 `no-version` |
| 下载哈希不匹配 | 归档内容与 `SHA256` 或清单 `sha256` 不一致 | Registry 校验、`HarnessRule.sha256`、`installArchive` | 删除不完整安装并重试；不要绕过摘要校验 |
| 安装目录损坏 | 记录存在但入口缺失、`programPath` 拒绝逃逸路径 | `listInstalled`、`programPath`、`isExecutable` | 清理该 Harness 的过期安装，让首次启动重新安装 |
| 缺少 npm | 需要安装包但没有 npm | `needs-npm` | 安装 npm，或改用用户自带程序 |
| 没有会话路由 | `perSession` 包 Harness 需要 router，但 `sessionRouterPath` 为 `null` | `cannot-run`、`noRouter` | 使用完整打包构建；测试环境需注入路由 |
| CLI 版本读不出来 | 程序启动失败、超时或输出不含版本 | `InstalledCli.problem` 的 `failed` | 手动运行 `--version` 检查；修复程序或 wrapper |

**本节来源**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [desktop-app-binary.ts](file://src/agent-host/desktop-app-binary.ts)

## 安全性与性能

**安全边界**

- 所有远端元数据都通过 HTTPS 获取；Registry 与清单的地址、版本格式、摘要格式都有严格校验。
- `readLimited` 与 `MAX_BYTES` 限制响应体大小，避免恶意响应耗尽内存。
- `parseRegistry` 只取 schema 允许的字段，未知字段不会进入运行时。
- 清单使用 Ed25519 签名，`verifySignature` 配合 `update-keys.json` 的受信公钥；签名失败时清单不参与选择。
- 归档安装会校验摘要；`programPath` 拒绝逃逸安装目录的命令。
- 桌面 GUI 应用通过静态文件检查识别，检测阶段不会启动 GUI 程序。
- 只有 Windows 上解析后的 `.cmd`/`.bat` 才需要 shell；其他情况尽量直接启动，减少 shell 注入面。
- Kettu 不运营远端安装服务；安装动作在本机 `adaptersDir` 完成。整个链路不接触交易、资金、行情或研究数据。

**性能特征**

- 检测是只读的：读取安装记录、检查文件、探测版本，不启动 Agent。
- `CliVersions` 以“程序 + 参数 + 大小 + 修改时间”为键缓存版本，避免重复探测；瞬态失败只重试一次，防止挂起程序拖慢每次检测。
- `findInstalledCli` 找到第一个可用候选就停止，不继续询问后续程序。
- 安装是惰性的：首次启动才落盘，减少不必要的下载和磁盘占用。
- 旧版本由 `removeStaleInstalls` 与 `removeStaleArchives` 清理，避免安装目录无限增长。
- 版本选择先读本地数据，Registry 不可达时直接回退 bundled，不在启动路径上做无界网络等待。
- `tools/harness-checks` 是独立 CI 工具，不进入桌面应用运行路径；它每个版本最多检查一次，并对失败版本只重试一次，控制 CI 时间与 npm 压力。

## 结论

Kettu 的 Harness 安装、检测与版本协商可以概括为一条清晰的责任链：

- `detectAgent` 只做发现与判断，不启动、不安装；
- `DetectContext` 把平台、环境、Node、安装目录和探测能力全部注入，使行为可测试、可替换；
- `installed-cli.ts` 负责用户自带 CLI 的查找、shim 展开、版本探测与最旧版本判定；
- `registry.ts` 与 `harness-manifest.ts` 负责只读元数据的严格校验与签名验证；
- `harness-versions.ts` 负责“清单 → Registry → 内置”的版本优先级，并用 `orderInstalls` 落实“想要版本优先、之前跑过次之、失败版本跳过”的规则；
- `adapter-install.ts`、`archive-install.ts`、`uvx-install.ts` 分别把 npm 包、发布归档和 uvx 包装到本地目录；
- `desktop-app-binary.ts` 与 `codex-binary.ts` 处理两类容易被误判的程序：桌面 GUI 应用和 npm 包装脚本；
- `agent-updates.ts` 覆盖按需版本探测，`tools/harness-checks` 只对 Claude Agent SDK 与 Codex 做端到端协议检查，`tools/harnesses/update-versions.mjs` 在构建期维护内置版本表。

这条链路不涉及任何用户交易或行情服务，也不存在远端安装服务或后台自动更新服务。它只回答一个问题：在兼容性约束下，用户机器上哪一个程序或哪一个本地安装可以被安全地启动。