# 新增 Agent 与协议驱动

<cite>
**本文引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [agent-details.ts](file://src/agent-host/agent-details.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [api-key.ts](file://src/agent-host/api-key.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [codex.ts](file://src/agent-host/agents/codex.ts)
- [pi.ts](file://src/agent-host/agents/pi.ts)
- [antigravity.ts](file://src/agent-host/agents/antigravity.ts)
- [gemini.ts](file://src/agent-host/agents/gemini.ts)
- [omp.ts](file://src/agent-host/agents/omp.ts)
- [fake-agent.ts](file://src/agent-host/agents/fake-agent.ts)
- [agents.ts](file://src/shared/agents.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-update-offer.ts](file://src/shared/agent-update-offer.ts)
- [harness-capabilities.ts](file://src/shared/harness-capabilities.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts](file://src/shared/thread.ts)
- [settings.ts](file://src/shared/settings.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [validate.test.ts](file://src/agent-host/validate.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [process-tree.test.ts](file://src/agent-host/process-tree.test.ts)
- [README.md](file://tools/harness-checks/README.md)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [report.mjs](file://tools/harness-checks/report.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [hosted.mjs](file://tools/harness-checks/hosted.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [claude-fields.mjs](file://tools/harness-checks/claude-fields.mjs)
- [codex.mjs](file://tools/harness-checks/codex.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [projects.mjs](file://tools/testing/projects.mjs)
- [AGENTS.md](file://AGENTS.md)
</cite>

## 目录
1. [引言与范围](#引言与范围)
2. [概念区分：Agent、Harness、驱动](#概念区分agentharness驱动)
3. [当前支持矩阵](#当前支持矩阵)
4. [项目结构](#项目结构)
5. [核心组件：注册表与策略](#核心组件注册表与策略)
6. [架构总览](#架构总览)
7. [新增一个 Agent](#新增一个-agent)
8. [新增协议驱动](#新增协议驱动)
9. [MCP 与 Skills 扩展](#mcp-与-skills-扩展)
10. [契约—实现—测试对照表](#契约实现测试对照表)
11. [依赖分析](#依赖分析)
12. [性能考量](#性能考量)
13. [故障排查](#故障排查)
14. [验收清单](#验收清单)
15. [结论](#结论)
16. [附录](#附录)

## 引言与范围

本页面向两类开发者：一是要在 Kettu 的 Agent 目录中新增一个**产品定义**，二是要为 Kettu 接入一种**新的会话协议**（新增 `AgentDriver`）。前者多数情况下只改定义、公共类型与清单；后者必须实现统一会话模型，并把协议事件完整映射到渲染层可见的数据结构。

当前仓库只保留六个内置 Harness：`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`。`fake-agent` 仅在开发或测试传入脚本路径时追加，用于注入可控的进程与协议条件。`AgentProtocol` 与 `DRIVERS` 只有 `acp`、`acp-folders`、`claude-sdk`、`codex-app-server`、`pi-rpc` 五种。

范围声明：本页只讨论当前保留的本地 `agent-host` 架构。会话、Agent 进程与 MCP 连接都在本机运行，**不涉及远端/远程 Host、Daemon、终端或文件树类能力**；文中的“更新”均指 Harness 版本策略，不是应用自动更新。档案、预案、研究论点、研究摘要等 A 股文件均为本地 JSON/Markdown，与本文的 Agent 扩展无关。

新增 Agent 与实例必须区分：

- **新增内置产品定义**：新增一个 `src/agent-host/agents/*.ts` 模块，通常意味着新增一个 `HarnessId`，需要同步目录、公共类型、能力矩阵与版本策略。
- **新增 Agent 实例**：不新增目录模块。当前只有 `claude-code`、`codex`、`antigravity` 支持多实例，实例 id 形如 `<harness>~<slug>`；其他 Harness 只能使用默认 Agent。
- **已停用 Harness 的 ID**：只能通过 `isStoredHarnessId` / `isStoredAgentId` 读取旧数据，不能用于新设置或新会话；新输入校验使用 `isHarnessId` / `isAgentId`。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [agents.ts:1-200](file://src/shared/agents.ts#L1-L200)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)

## 概念区分：Agent、Harness、驱动

### 三者的职责边界

| 概念 | 在代码中的落点 | 回答的问题 | 是否感知具体协议 |
| --- | --- | --- | --- |
| Agent（产品定义） | `src/agent-host/agents/*.ts`，类型 `AgentDefinition` | 它叫什么、怎么启动、怎么检测、装哪个包、版本边界在哪、有哪些能力 | 只声明 `protocol` / `preferred`，不实现协议 |
| Harness（运行时与版本） | `harness-versions.ts`、`harness-manifest.ts`、`registry.ts`、`harness-versions.json` | 这台机器上的哪个程序、哪个版本可以装、可以升级、可以跑 | 不感知协议细节，只认版本与哈希 |
| 驱动（`AgentDriver`） | `driver.ts` 契约，`drivers.ts` 注册表，各协议目录 | 如何握手、开回合、流式回传、处理工具与审批 | 完全感知协议，只认统一契约 |

`catalog.ts` 文件头注释直接说明了它的定位：承载“每个内置 Agent 共享的东西——类型、启动与检测辅助函数，以及 `agents/` 中每个 Agent 一个模块的清单”。`driver.ts` 则说明：进程驱动通过 Kettu 为 Agent 启动的**那一个进程**的标准输入输出通信；宿主内驱动运行在 agent-host 内部，并通过 `spawn` 启动它需要的东西，每个进程都会登记进该 Agent 的进程树，以便空闲停止、重启、退出或崩溃时一起收掉。

### “注册表 + 策略”如何解耦定义与协议

Kettu 把“是什么”和“怎么说话”分开成两层注册表：

1. **定义注册表**：`buildCatalog(fakeAgentPath)` 返回一个 `AgentDefinition[]`，顺序就是目录展示顺序；`fakeAgent` 只在 main 传入路径时追加到末尾。
2. **驱动注册表**：`DRIVERS` 的类型是 `Readonly<Record<AgentProtocol, AgentDriver>>`，这意味着 `AgentProtocol` 联合类型与 `DRIVERS` 的键必须**完全一一对应**；漏一个协议，TypeScript 立刻报错。

策略不在定义模块里硬编码，而由三处外部输入共同决定：

- **兼容性清单**（`harness-manifest.ts`）：按 Kettu 版本命中的规则，给出推荐版本、可用范围、明确损坏的版本、首选接口的回退与放行范围、归档哈希。
- **版本选择**（`harness-versions.ts`）：在清单推荐、注册表列表、内置版本之间挑一个可安装的目标，并决定一次启动实际运行哪个已安装版本。
- **安装与探测**（`adapter-install.ts` 等）：真的把程序放到磁盘上，或复用用户本机已有的 CLI。

因此，**新增一个同协议 Agent 不需要碰驱动，新增一个协议不需要碰任何既有 Agent 定义**。两者的唯一交点是字符串枚举 `AgentProtocol`，以及可选的 `preferred` 字段。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [driver.ts:1-121](file://src/agent-host/driver.ts#L1-L121)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)

## 当前支持矩阵

### 六个内置 Harness

| Harness id | 产品名 | 协议 | 运行时入口 | 安装/复用方式 |
| --- | --- | --- | --- | --- |
| `claude-code` | Claude Code | `claude-sdk` | Claude Agent SDK 在宿主内加载，用户自己的 `claude` 作为 CLI | `fromVendor` 的 npm 包；安装与升级范围由 `updates` 约束 |
| `codex` | Codex | `codex-app-server` | 用户自己的 `codex app-server` | 只运行用户程序；Kettu 可按厂商路线帮助安装 |
| `pi` | Pi | `pi-rpc` | 用户自己的 `pi --mode rpc` | npm 包路线，`ignoreScripts` |
| `antigravity` | Google Antigravity | `acp`（缺省） | 用户自己的 `agy acp`，每会话一个进程 | 厂商脚本；`configFlag` 隔离实例目录 |
| `gemini` | Gemini CLI | `acp-folders` | npm 包 `@google/gemini-cli --acp` | npm 包；要求 Node.js `>=22` |
| `omp` | OMP | `acp`（缺省） | 用户自己的 `omp acp` | 厂商脚本与 brew |

`fake-agent` 使用 `node-script`，仅在 `buildCatalog` 收到脚本路径时出现，不属于正式产品目录。

### 新增 Agent 的两条路径

| 目标 | 是否需要新目录模块 | 关键约束 |
| --- | --- | --- |
| 新增一个内置产品/Harness | 需要 `agents/<id>.ts` | 新增 `HarnessId`、能力矩阵条目、驱动或协议、版本数据；属于较大的产品变更 |
| 为现有 Harness 新增实例 | 不需要 | 只允许 `claude-code`、`codex`、`antigravity`；id 由 `addedAgentId` 生成 `<harness>~<slug>` |
| 使用已停用 id | 不允许 | 只通过 `isStoredHarnessId` / `isStoredAgentId` 读取旧记录；新设置/新会话不得接受 |

**本节来源**
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56)
- [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58)
- [gemini.ts:1-29](file://src/agent-host/agents/gemini.ts#L1-L29)
- [omp.ts:1-36](file://src/agent-host/agents/omp.ts#L1-L36)
- [agents.ts:1-200](file://src/shared/agents.ts#L1-L200)

## 项目结构

与本文直接相关的目录如下：

```text
src/
├── agent-host/
│   ├── agents/                 # 7 个定义模块：6 个内置 Harness + fake-agent
│   │   ├── antigravity.ts
│   │   ├── claude-code.ts
│   │   ├── codex.ts
│   │   ├── fake-agent.ts
│   │   ├── gemini.ts
│   │   ├── omp.ts
│   │   └── pi.ts
│   ├── acp/                    # ACP 协议实现（含 v2、fixtures）
│   ├── claude/                 # Claude Agent SDK 驱动
│   ├── codex/                  # Codex app-server 驱动
│   ├── pi/                     # Pi RPC 驱动
│   ├── marketplace/            # MCP 市场：发现、安装、连接
│   ├── mcp-router/             # MCP 工具路由与会话装配
│   ├── catalog.ts              # 定义注册表 + 启动/检测辅助
│   ├── driver.ts               # AgentDriver 契约
│   ├── drivers.ts              # 协议到驱动的注册表
│   ├── registry.ts             # ACP Registry 读取与安全校验
│   ├── harness-manifest.ts     # 签名兼容性清单
│   ├── harness-versions.ts     # 版本选择与安装排序
│   ├── harness-versions.json   # 打包进应用的内置版本数据
│   ├── adapter-install.ts      # npm 包安装（不带 install script）
│   ├── binary-install.ts       # 厂商安装路线
│   ├── archive-install.ts      # 归档下载、校验与解压
│   ├── uvx-install.ts          # uvx 版本记录
│   └── installed-cli.ts        # 用户本机 CLI 探测与复用
├── shared/                     # 渲染层与宿主共享的契约与类型
├── main/                       # Electron 主进程，UtilityHost 监管
├── renderer/                   # 界面，只依赖 shared 契约
├── preload/                    # 桥接
└── plugin-host/                # 插件宿主

tools/
├── harness-checks/             # 11 个文件，见下
├── harnesses/update-versions.mjs
├── fake-agent/                 # 可控的假 Agent，用于进程与超时场景
├── testing/projects.mjs        # 测试项目清单
└── lint, build ...             # 工具链
```

`tools/harness-checks/` 当前只有 11 个文件：

```text
README.md
check.mjs
common.mjs
report.mjs
kettu.mjs
hosted.mjs
claude-code.mjs
claude-fields.mjs
codex.mjs
codex-schema.mjs
package.json
```

`acp.mjs`、`autohand.mjs`、`cline-sdk.mjs`、`deepseek.mjs`、`muse.mjs`、`opencode-server.mjs`、`qoder-cn.mjs` 已删除，不要按旧结构新增同类文件。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [README.md](file://tools/harness-checks/README.md)
- [projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)

## 核心组件：注册表与策略

### 定义模块与目录清单（catalog.ts）

`catalog.ts` 中的 `AgentDefinition` 是新增 Agent 时唯一需要实现的类型。其字段可归为六组：

| 分组 | 字段 | 说明 |
| --- | --- | --- |
| 标识 | `id`、`name`、`registryId` | `id` 是 `HarnessId`；`registryId` 是 ACP Registry 中的条目名 |
| 协议 | `protocol`、`preferred`、`folderConfigOff` | 缺省协议是 ACP（`protocolOf` 未声明时返回 `'acp'`）；`preferred` 声明旁路接口及其 `checked` 范围 |
| 启动 | `launch`、`env`、`addedEnv`、`requiresNode`、`requiresUv` | 四种启动方式，见下文 |
| 检测与安装 | `install`、`installs`、`cli`、`configVariable`、`configFlag` | 安装提示、厂商安装路线、用户 CLI、配置目录隔离 |
| 能力 | `reportsAccount`、`mcpConfig`、`mcpServersByName`、`toolGateway`、`defersMcpTools`、`readsContext`、`contextEstimates`、`pageSignIns`、`keySignIn`、`terminalSignIn`、`sharesSignIn`、`limitsReason`、`movedAccounts`、`modelNotes` | 决定界面、MCP 装配、上下文估算与登录流程 |
| 版本边界 | `launch.minimum`、`launch.updates`、`installs.archive.minimum`、`preferred.checked` | 只写边界，不枚举具体可选版本清单 |

`LaunchKind` 有四种形态：

| `launch.kind` | 关键字段 | 运行方式 | 当前例子 |
| --- | --- | --- | --- |
| `package` | `package`、`perSession`、`library`、`fromVendor`、`minimum`、`updates`、`args`、`env`、`command`、`installedAt` | 安装到数据目录后 `node <entry>`；`library` 由驱动直接加载入口模块 | Claude Code（library）、Gemini CLI |
| `binary` | `command`、`args`、`perSession`、`sessionFlag`、`sessionArgs` | 直接运行用户程序，或经会话路由按会话隔离 | Codex、Pi、Antigravity、OMP |
| `uvx` | `package`、`args`、`minimum` | `uvx <package>==<version> <args>` | 当前六个内置 Harness 未使用 |
| `node-script` | `script` | 用 Electron 自带 Node.js 运行 | `fake-agent` |

检测结果 `Detection` 有四种状态：`available`、`not-installed`、`node-missing`、`node-outdated`。`available` 时携带 `spec`（真正执行的命令行）、`adapter`（npm 安装计划）、`cli`（采用的用户 CLI）、`release`（版本跟随安装的归档或 uvx 版本）与 `unused`（找到了但不能用的用户程序及原因）。

`buildCatalog` 的当前定义是：

```ts
const catalog = [CLAUDE_CODE, CODEX, PI, ANTIGRAVITY, GEMINI, OMP]
if (fakeAgentPath) catalog.push(fakeAgent(fakeAgentPath))
return catalog
```

因此：

- 正式目录固定只有六个内置条目。
- `fake-agent` 只在 main 传入路径时出现，不能当作第七个产品定义销售或配置。
- 数组顺序就是界面顺序；新增内置 Agent 时应放在语义相近的 Harness 附近。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [fake-agent.ts:1-16](file://src/agent-host/agents/fake-agent.ts#L1-L16)

### Agent 实例与已停用 ID 的兼容边界

`src/shared/agents.ts` 把“目录中的 Harness”与“用户可选的 Agent”分成两个层次：

| 成员 | 作用 |
| --- | --- |
| `HARNESS_IDS` | 当前可用的 Harness：`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`、`fake-agent` |
| `RETIRED_HARNESS_IDS` | 已停用但旧数据中可能出现的 id |
| `MULTI_AGENT_HARNESSES` | 只有 `claude-code`、`codex`、`antigravity` 支持新增实例 |
| `AUTO_AGENT_HARNESSES` | 只有 `fake-agent` 在开发构建中自动注册默认 Agent |
| `isHarnessId` / `isAgentId` | 新输入校验：只接受当前 Harness 与支持多实例的 `<harness>~<slug>` |
| `isStoredHarnessId` / `isStoredAgentId` | 持久化旧记录兼容：额外接受已停用 Harness 及其历史实例 id |

约束必须同时成立：

1. 新设置页、新会话、新实例创建只使用 `isHarnessId` / `isAgentId`。
2. `isStoredHarnessId` / `isStoredAgentId` 只用于读取旧记录，读完若需要重新保存或继续会话，仍要经过当前目录与能力检查。
3. 已停用 Harness 即使能从旧数据中读出，也不会出现在 `buildCatalog` 中，因此不能启动新会话。
4. `addedAgentId` 只对 `MULTI_AGENT_HARNESSES` 生效；不能为 `pi`、`gemini`、`omp` 新增实例。
5. `harnessOf` 从实例 id 中取 `~` 前的 Harness，所有配置目录、能力与版本策略都按该 Harness 解释。

**本节来源**
- [agents.ts:1-333](file://src/shared/agents.ts#L1-L333)
- [catalog.ts:255-285](file://src/agent-host/catalog.ts#L255-L285)

### 驱动契约（driver.ts）

`AgentDriver` 是 `ProcessDriver | HostedDriver` 的联合：

| 成员 | 进程驱动 | 宿主内驱动 |
| --- | --- | --- |
| `kind` | `'process'` | `'hosted'` |
| 连接入口 | `connect(transport, context)`，`transport` 为 `StdioTransport` 或测试用的 `MessageTransport` | `connect(context)`，上下文含 `spawn`、`currentCli`、`cliVersion`、`kettuDir`、`nodeRuntime`、`claudeSettingsDir`、`folderConfigOff` |
| 进程来源 | Kettu 为 Agent 启动的那一个进程 | 驱动自己在宿主内 `spawn`，每个会话一个进程也可以 |
| 进程收尾 | 由启动器与进程树负责 | `spawn` 会把子进程登记进该 Agent 的进程树 |
| 共同能力 | `reads`（`DirectReads`：`limits`、`context`、`contextEstimates`）、`restoreConfig` | 同左 |

`DirectReads` 的意义是：某些能力不必启动 Agent 就能回答。声明之后，宿主在 Agent 尚未启动时就能提供限额、上下文等读取，避免为了读一个数字而拉起整个进程。

`HostedSpawn` 的注释明确：调用它启动的进程，stdin/stdout/stderr 都被接管，stderr 同时进入 Agent 诊断；停止方式与 Agent 主进程一致——先 EOF，再收整个进程树；Agent 正在停止时调用会抛错。这是实现新宿主内驱动时必须遵守的生命周期契约。

**本节来源**
- [driver.ts:1-121](file://src/agent-host/driver.ts#L1-L121)

### 协议到驱动的注册表（drivers.ts）

`DRIVERS` 把五种协议映射到四个实现目录中的五个驱动实例：

| `AgentProtocol` | 驱动常量 | 实现位置 | 当前使用者 |
| --- | --- | --- | --- |
| `acp` | `ACP_DRIVER` | `src/agent-host/acp/driver.ts` | `antigravity`、`omp`（默认协议） |
| `acp-folders` | `ACP_FOLDERS_DRIVER` | `src/agent-host/acp/driver.ts` | `gemini` |
| `claude-sdk` | `CLAUDE_SDK_DRIVER` | `src/agent-host/claude/driver.ts` | `claude-code` |
| `codex-app-server` | `CODEX_DRIVER` | `src/agent-host/codex/driver.ts` | `codex` |
| `pi-rpc` | `PI_DRIVER` | `src/agent-host/pi/driver.ts` | `pi` |

`drivers.ts` 还提供三个纯函数，把“用哪个协议”集中到一处：

- `preferredProtocol(def, version, rule, failed)`：判断首选接口这次能不能用。
- `protocolFor(def, overrides, chosen)`：优先级为“显式选择 → 测试覆盖 → 定义声明 → 缺省 ACP”。
- `driverOf(def, overrides, chosen)`：按协议取驱动，支持测试替换。

`DriverOverrides` 让测试可以把某个 Agent 的协议临时换成假 ACP Agent，或替换某个协议驱动，而不改动生产代码。

**本节来源**
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [catalog.ts:90-115](file://src/agent-host/catalog.ts#L90-L115)

### 注册表读取与安全约束（registry.ts）

`registry.ts` 从 ACP Registry 的公开地址读取清单，并把“清单里写什么”收缩成“Kettu 愿意接受什么”：

| 约束 | 实现方式 | 目的 |
| --- | --- | --- |
| 只接受允许字段 | 每个 Agent 只保留 `id`、`version` 与 `distribution` 的 `npx`/`uvx`/`binary` 允许子字段 | 落盘缓存不含未知数据 |
| 稳定版本号 | 版本必须是纯 `x.y.z` | 版本会进入目录名与命令行，不允许范围、标签或预发布 |
| HTTPS | 归档地址必须是 `https:` | 下载通道不可降级 |
| SHA-256 | 提供哈希时必须是 64 位十六进制；安装时校验 | 归档完整性 |
| 包名归一 | uvx 包名按 PyPI 规则归一 | 避免注册表写法差异导致误判 |
| 归档键 | `archiveKey(platform, arch)` 生成诸如 `darwin-aarch64` 的键 | 与注册表的分平台条目对齐 |

`followsRegistry(def)` 决定一个 Agent 的版本是否跟随注册表：`uvx` 总是跟随；`package` 只要不是“厂商自有包”就跟随；`binary` 只有在声明了非厂商归档时才跟随。这解释了为什么同样声明了 `registryId`，Codex 并不会被 Kettu 按注册表版本安装——它没有归档路线。

`registryRelease` 在拒绝时返回英文原因字符串（例如注册表未列出该 id、没有纯版本号、包名不符、没有该平台归档、归档不是 HTTPS、缺少 SHA-256、归档中没有指定程序）。这些字符串是诊断面板与排查时的第一手线索。

哈希策略：**提供哈希时必须合法并校验；未提供哈希时，只有显式的非严格读取（`unhashed`）才放行**，而归档安装会把实测哈希记录下来并给出告警。

**本节来源**
- [registry.ts](file://src/agent-host/registry.ts)
- [binary-install.ts:90-125](file://src/agent-host/binary-install.ts#L90-L125)
- [archive-install.ts:1-70](file://src/agent-host/archive-install.ts#L1-L70)

### 兼容性清单（harness-manifest.ts）

清单由下载服务使用 Ed25519 签名，接受 `current` 与 `next` 两把公钥（来自 `update-keys.json`），因此换钥不会让旧客户端立刻失效。清单结构是“每个 Harness 一组规则，按 Kettu 版本命中第一条”：

| 规则字段 | 语义 | 对启动的影响 |
| --- | --- | --- |
| `kettu` | 该规则适用的 Kettu 版本范围 | `ruleFor` 取第一条满足者 |
| `supported` | 可工作的 Harness 版本范围 | `usable` 为假时不会被优先选中 |
| `recommended` | 推荐版本 | 目标版本的第一优先级 |
| `broken` | 明确损坏的版本或范围 | 选中时跳过；已安装版本也只有在“就是目标版本”时才跑 |
| `fallback` | 首选接口不可用的版本范围 | `heldBack` 为真时禁用旁路接口，回退到定义协议 |
| `preferred` | 超出目录 `checked` 范围但仍可用旁路接口的版本 | `letThrough` 为真时放行 |
| `sha256` | 按 `<platform>-<arch>` 的归档哈希 | 厂商归档需要它才能安全下载 |

解析是严格的：字段类型不对、范围不合法、哈希不是 64 位十六进制，都会让**整条规则**作废；某个 Harness 只要有任意一条规则读不出来，这个 Harness 会被整体丢弃，避免“部分生效”的半可信状态。清单只包含版本、范围与哈希，**它不知道一个 Harness 从哪里来、叫什么名字**——这些仍然在目录里。

获取清单时使用超时、禁止重定向、可带 `User-Agent`，并有响应体上限。

**本节来源**
- [harness-manifest.ts:1-200](file://src/agent-host/harness-manifest.ts#L1-L200)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)

### 版本选择与内置版本（harness-versions.ts 与 harness-versions.json）

`harness-versions.json` 由发布流程生成，`parseBundled` 从中读出三块：注册表清单快照、Kettu 自己维护的版本（`kettu`）、以及签名的兼容性清单信封。`BUNDLED` 在模块加载时计算一次，作为离线与首次启动的兜底。

版本目标的优先级由 `targetRelease` 决定：**清单推荐 → 注册表列表 → 内置版本**。每一步都有约束：

- 清单推荐只在“`usable` 为真、且目录接受该版本”时成立；
- 注册表列表必须通过 `registryRelease` 的安全校验，并落在目录范围内；
- 厂商包（`fromVendor`）的接受范围是 `updates` 指定的 npm 范围；
- 不跟随注册表的 Harness，最早版本取目录声明的最小版本，否则取内置版本；
- 候选里如果某个版本被标为损坏，会先跳过它，只有在没有别的候选时才退回。

`VersionChoice` 表达“一次启动实际会跑哪个已安装版本”：

| 字段 | 含义 |
| --- | --- |
| `wanted` | 目标版本；首次安装就装它 |
| `floor` | 版本来自厂商自身，`wanted` 是最旧可运行版本，从它往上的最新安装都可跑 |
| `minimum` | 目录接受的最旧版本 |
| `failed` | 曾替换上一版本启动失败的版本，不再运行 |
| `ran` | 上次成功启动的版本，在 `wanted` 未安装时顶上 |
| `refused(version)` | 清单判定不工作的版本，只有作为 `wanted` 时才跑 |

`orderInstalls` 负责排序：过滤掉失败版本、低于最小版本的版本、被拒绝且非目标的版本；`floor` 模式下按版本从新到旧排序并在 `wanted` 处切开，低于 `wanted` 的最新一个作为兜底；普通模式下按“目标 → 上次运行 → 其他”排序，同级再按版本与安装时间从新到旧。

`staleInstalls` 决定清理范围：只删除比当前运行版本更早的安装，但保留“另一个版本中最新的一次”，供后续版本启动失败时回退；当前版本之后安装的（例如并发完成的更新）一律保留。

**内置数据的当前组成**：`tools/harnesses/update-versions.mjs` 的 `bundle()` 只保留六个 Registry 条目——`claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp`；`kettu` 自维护版本只保留 `claude-code`。`harness-versions.json` 就是这一生成结果，因此六个内置 Harness 之外的 id 不会自动获得内置版本。

**本节来源**
- [harness-versions.ts:1-200](file://src/agent-host/harness-versions.ts#L1-L200)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [update-versions.mjs:55-105](file://tools/harnesses/update-versions.mjs#L55-L105)

### 安装器分工

五个安装相关模块各管一段：

| 模块 | 负责什么 | 关键约束 |
| --- | --- | --- |
| `adapter-install.ts` | 把 npm 包安装到 `<userData>/agents/<agentId>/<version>/node_modules/<package>`，一次版本一次安装 | 使用固定的 npm 参数表，包含 `--ignore-scripts`，**不执行包的 install script**；`withoutCli` 用于不要自带 CLI 的安装 |
| `binary-install.ts` | 按厂商路线安装程序：Homebrew、安装脚本、WinGet、npm 全局，或注册表归档 | 命令行中每个词都来自目录，用户输入不进入命令；脚本路线用带 `pipefail` 的 shell |
| `archive-install.ts` | 下载注册表/厂商归档，校验 SHA-256，解压出指定程序，最后才写安装记录 | 先写临时目录再改名，版本目录要么完整要么不存在；程序路径不得逃逸出安装目录 |
| `uvx-install.ts` | 记录用户更新到的 uvx 版本 | 只接受纯 `x.y.z`；先写临时文件再原子改名 |
| `installed-cli.ts` | 探测用户本机已有的 CLI，解析成可直接启动的文件，读取版本并与最低版本比较 | Windows `.cmd`/`.bat` shim 最多展开 3 层；带自定义 `set` 赋值的 wrapper 不拆解 |

`adapter-install.ts` 的安装身份来自 `installed.json` 而不是目录名，因此同一个版本可以有两份安装（例如是否带 CLI）；`listInstalled` 会读完全部目录、过滤临时目录后按版本与安装时间排序。删除使用带重试的递归删除，以应对 Windows 上文件短暂占用。

`installed-cli.ts` 的 `AdapterCli` 描述“用户自己的 CLI 如何被复用”：命令名、可选环境变量、厂商安装位置、是否精确锁定版本、如何解析成可运行文件、最低版本。`pinsVersion` 为真时（SDK 型，如 `CLAUDE_CLI`），SDK 安装的版本会钉住 CLI 的最低版本；为假时（程序自身，如 `PI_CLI`、`CODEX_CLI`），只按 `oldest` 判断。

**本节来源**
- [adapter-install.ts:1-200](file://src/agent-host/adapter-install.ts#L1-L200)
- [binary-install.ts:1-200](file://src/agent-host/binary-install.ts#L1-L200)
- [archive-install.ts:1-120](file://src/agent-host/archive-install.ts#L1-L120)
- [uvx-install.ts:1-53](file://src/agent-host/uvx-install.ts#L1-L53)
- [installed-cli.ts:1-160](file://src/agent-host/installed-cli.ts#L1-L160)

## 架构总览

```mermaid
graph TB
    subgraph Contracts["契约层 src/shared"]
        AgentsTypes["agents.ts<br/>HarnessId / AgentId / 已停用 id 只读"]
        HostMethods["agent-host.ts<br/>HOST_METHODS / HostEvent"]
        ThreadTypes["thread.ts<br/>SessionView / ThreadEntry / TurnUsage"]
        CapabilityTypes["harness-capabilities.ts<br/>集成能力清单"]
    end
    subgraph Renderer["渲染层 src/renderer"]
        UI["会话与设置界面"]
    end
    subgraph Main["主进程 src/main"]
        UtilityHost["UtilityHost 监管"]
    end
    subgraph AgentHost["Agent 宿主 src/agent-host"]
        Catalog["catalog.ts<br/>六个内置定义 + fake 条件注入"]
        AgentModules["agents/*.ts<br/>每个 Harness 一个模块"]
        DriverRegistry["drivers.ts<br/>五种协议到驱动"]
        DriverContract["driver.ts<br/>AgentDriver 契约"]
        DriverImpls["acp / claude / codex / pi"]
        VersionPolicy["registry.ts / harness-manifest.ts / harness-versions.ts"]
        Installers["adapter-install / binary-install / archive-install / uvx-install / installed-cli"]
    end
    UI --> HostMethods
    UI --> ThreadTypes
    UtilityHost --> AgentHost
    AgentModules --> Catalog
    Catalog --> Installers
    Catalog --> VersionPolicy
    DriverRegistry --> Catalog
    DriverImpls --> DriverRegistry
    DriverContract --> DriverImpls
    CapabilityTypes --> UI
    AgentsTypes --> Catalog
```

**图表来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [driver.ts:1-121](file://src/agent-host/driver.ts#L1-L121)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts:147-239](file://src/shared/thread.ts#L147-L239)
- [harness-capabilities.ts:1-200](file://src/shared/harness-capabilities.ts#L1-L200)

架构的关键在于一条单向依赖：渲染层只认识 `src/shared` 的契约（`HOST_METHODS`/`HostEvent` 与 `ThreadEntry`/`SessionView`），永远不认识某个具体协议；宿主内部可以任意拆分协议实现，只要它们最终产出同一套事件与线程条目。

## 新增一个 Agent

### 步骤 1：在 `src/agent-host/agents/` 新增定义模块

只能参照当前仍保留的模块作为模板：

| 模板 | 适用情形 | 关键点 |
| --- | --- | --- |
| [claude-code.ts](file://src/agent-host/agents/claude-code.ts) | 厂商以 SDK 形式提供、由宿主直接加载 | `launch.library`、`fromVendor`、`updates` 的 `~0.3.314`、脚本/brew/winget/npm 路线、`configVariable`、`mcpConfig`、`defersMcpTools` |
| [codex.ts](file://src/agent-host/agents/codex.ts) | 只运行用户自己的二进制 | `launch.kind: 'binary'`、`protocol: 'codex-app-server'`、`installs` 只负责帮用户安装、`configVariable`、`.codex/config.toml` |
| [pi.ts](file://src/agent-host/agents/pi.ts) | 二进制 + RPC 模式 + npm 安装路线 | `PI_CLI.oldest`、`ignoreScripts`、`defersMcpTools` |
| [antigravity.ts](file://src/agent-host/agents/antigravity.ts) | 二进制 + 每会话进程 + 配置目录参数 | `perSession`、`sessionFlag`、`sessionArgs`、`configFlag`、`toolGateway`、`readsContext`、`contextEstimates` |
| [gemini.ts](file://src/agent-host/agents/gemini.ts) | npm 包 + `acp-folders` | `folderConfigOff`、`requiresNode`、`movedAccounts` |
| [omp.ts](file://src/agent-host/agents/omp.ts) | 二进制 + 缺省 ACP | `installs` 的脚本/brew 路线、`limitsReason` |

填写要点：

1. **`id` 使用小写短横线形式**。兼容性清单的 Harness 键有正则约束（小写字母数字开头，仅含小写字母、数字与 `-`，最长 64），不符合的 id 即使出现在清单里也会被忽略。
2. **`registryId` 是注册表条目名，不是包名**。只有当 `followsRegistry(def)` 为真时它才影响版本。
3. **版本边界只写边界**：`package.updates` 写 npm 范围，`minimum` 写最早可运行版本，`archive.minimum` 写归档最早版本，`preferred.checked` 写旁路接口已验证的范围。不要在定义里枚举具体版本。
4. **`install.hint` 是 `HostKey`**，类型来自 `i18n.ts`；新 key 必须加入词典，否则类型检查失败。`install.url` 是安装窗口的落点，`guide` 是厂商文档页。
5. **`cli` 描述用户本机程序**：`pinsVersion: true` 用于“SDK 钉 CLI”型（Claude Code），`false` 用于“程序本身”型（Codex、Pi、Antigravity）。
6. **配置隔离**：`configVariable` 用于通过环境变量移动配置目录（Claude Code、Codex）；`configFlag` 用于只能用命令行参数移动目录的 Harness（Antigravity）。`carriesAgents(def)` 只要二者有其一就为真，意味着该 Harness 可以承载多个实例。
7. **MCP 相关能力**按协议实际情况声明：`mcpConfig.project` 指向项目级配置文件；`toolGateway` 表示工具数量有预算、需要网关；`defersMcpTools` 表示工具按需声明。
8. **`reportsAccount` / `pageSignIns` / `keySignIn` / `limitsReason`** 决定登录与账号界面；不确定时宁可不声明，避免误导。

### 步骤 2：在 `catalog.ts` 注册并同步公共类型

需要做三件事：导入模块、加入再导出列表、加入 `buildCatalog` 的数组。数组顺序就是目录顺序；`fakeAgent` 永远最后追加。

同时核对公共类型：

- **真正新增一个 Harness**：在 [agents.ts](file://src/shared/agents.ts) 的 `HarnessId` 与 `HARNESS_IDS` 中加入新 id，并在 [harness-capabilities.ts](file://src/shared/harness-capabilities.ts) 的 `HARNESS_CAPABILITIES` 中补齐全部能力项；该矩阵要求每个内置 Harness 有对应条目。
- **只是为现有 Harness 增加实例**：不要新增目录模块，也不要改 `HARNESS_IDS`。实例 id 由 `addedAgentId` 生成，且仅 `MULTI_AGENT_HARNESSES`（`claude-code`、`codex`、`antigravity`）允许。
- 若该 Agent 走静态模型服务商，需要在 [agent-providers.ts](file://src/shared/agent-providers.ts) 的 `HARNESS_SUPPORTED_PROTOCOLS` 中补上实际支持的原生协议；不支持就不要添加空条目。
- 若需要新的配置目录变量，在 [settings.ts](file://src/shared/settings.ts) 的 `CONFIG_VARIABLES` 中登记，再在定义里引用。

### 步骤 3：选择或新增驱动

| 情况 | 动作 |
| --- | --- |
| 复用现有五种协议之一 | 只设置 `protocol`（或依赖缺省 ACP），不碰驱动代码 |
| 需要 `acp-folders` 变体 | 使用 `acp-folders` 与 `folderConfigOff`，仍不需要新驱动 |
| 协议不同 | 进入“新增协议驱动”一节 |

### 步骤 4：理解 `tools/harness-checks/` 的两类检查

当前 `check.mjs` 的 `HARNESSES` 只有 `claudeCode` 与 `codex` 两个检查：

```ts
export const HARNESSES = [claudeCode, codex]
```

`tools/harness-checks/` 当前共 11 个文件，检查只覆盖 Claude Agent SDK 与 Codex：

| 检查 | 文件 | 步骤 | 未登录时停在哪一步 |
| --- | --- | --- | --- |
| Claude Agent SDK | `claude-code.mjs`、`claude-fields.mjs` | `install`、`cli`、`initialize`、`types` | `initialize` 之后；继续发回合需要登录 |
| Codex | `codex.mjs`、`codex-schema.mjs` | `install`、`schema`、`initialize`、`models`、`thread` | 临时 `thread/start` 之后；发回合需要登录 |

需要了解的执行细节：

1. `check.mjs` 用 `tracked = new Set(HARNESSES.map((harness) => harness.id))` 过滤上一轮的 `results` 与 `seen`，所以已删除 Harness 的旧检查结果不会继续进入新工件。
2. `check.mjs` 仍会生成 `interfaces` 字段，但它只为兼容旧读者保留；当前两个检查都没有 `protocol`，因此不会产生首选接口检查结果。
3. `kettu.mjs` 只加载目录、安装器、版本比较与 `BUNDLED`，包括 `buildCatalog`、`installAdapter`、`installArchive`、`programPath`、`findCommand`、`isExecutableFile`、`satisfiesNode`、`compareVersions`、`versionAtLeast` 与 `BUNDLED`；旧的 `bundle()` 已删除。
4. `hosted.mjs` 保留宿主驱动的检查上下文与 `beyondCatalog` 辅助函数，但当前没有首选接口检查使用它。
5. `report.mjs` 只为 `claude-code` 与 `codex` 连续两次失败的版本开 Issue；标题为 `Harness check fails: <harness> <version>`，已有同标题 Issue 时不重复开。
6. 新增检查时，先复用 `common.mjs` 的日志、超时与 npm 命令辅助，再决定是否把新检查加入 `HARNESSES`。README 的步骤表必须写明“未登录时停在哪一步”；当前约定是 Claude Agent SDK 停在 `initialize` 之后，Codex 停在临时 `thread/start` 之后。
7. 检查必须使用与目录/清单相同的版本边界，**只检查范围内版本**；越界版本应由清单的放行/回退规则决定，而不是脚本自行放宽。
8. 不再新增首选接口检查。若未来确有旁路接口，才需要重新评估 `interfaces` 的写入方式；当前工件中的 `interfaces` 为空数组。

### 步骤 5：更新版本兼容策略

- 目录中只维护边界（`minimum`、`updates`、`checked`）。
- 具体可选版本与推荐版本由签名清单决定；清单不能手改 JSON 后直接使用，必须走签名发布流程，公钥集合见 `src/main/update-keys.json`。
- 内置兜底数据由 [update-versions.mjs](file://tools/harnesses/update-versions.mjs) 生成到 [harness-versions.json](file://src/agent-host/harness-versions.json)，它同时读取注册表与清单。
- `bundle()` 当前只保留六个 Registry 条目：`claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp`；`kettu` 自维护版本只保留 `claude-code`。新增 Harness 若不属于这六个条目，**必须显式扩展 `bundle()` 的 `supported` 集合**，并重新生成内置数据；否则离线首启不会有它的版本。
- 若提供归档路线，清单中的 `sha256` 必须按 `archiveKey` 的平台键填写；厂商归档在版本变化时需要清单给出新哈希，否则只能停留在已验证版本。
- 每次新增 Harness 或发布前，重新运行 `node tools/harnesses/update-versions.mjs`，并确认 `harness-versions.json` 只包含预期的六个 Registry 条目与 `claude-code` 的 Kettu 版本。

### 步骤 6：同步设置页、详情页与登录/升级入口

| 界面位置 | 文件 | 需要确认的内容 |
| --- | --- | --- |
| Agent 详情 | [agent-details.ts](file://src/agent-host/agent-details.ts) | 名称、协议、启动命令、检测状态、安装路线、能力标签是否完整显示 |
| API Key / 登录 | [api-key.ts](file://src/agent-host/api-key.ts) | 若声明了 `keySignIn`，需要能展示并保存对应变量；若声明 `pageSignIns`，需要能打开对应页面 |
| 升级提示 | [agent-updates.ts](file://src/agent-host/agent-updates.ts) | 版本检查、可升级范围与自更新命令 |
| 升级提示（共享类型） | [agent-update-offer.ts](file://src/shared/agent-update-offer.ts) | 渲染层与宿主对“是否提供升级、升级到哪”的理解一致 |
| 集成能力清单 | [harness-capabilities.ts](file://src/shared/harness-capabilities.ts) | 新 Harness 的 12 项能力状态与原因完整，避免设置页出现空白 |

### 步骤 7：补测试

当前仓库的测试放在源码旁。**`tools/` 目录禁止新增测试**，测试项目清单由 [projects.mjs](file://tools/testing/projects.mjs) 维护；测试必须放在允许的 core 边界目录。至少补：

- **目录快照**：`buildCatalog(null)` 只有六个内置条目，顺序为 `claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`；传入路径时才追加 `fake-agent`。
- **安装参数构造**：npm 路线仍不执行 install script，归档路线的程序路径不可逃逸。
- **版本比较与排序**：`orderInstalls` 在“目标未装、上次运行可用、失败版本被排除”等组合下的顺序。
- **失败重试**：安装目录清理、归档下载失败、临时目录残留的处理。
- **已停用 id 只读兼容**：`isStoredHarnessId` / `isStoredAgentId` 能读取旧记录，`isHarnessId` / `isAgentId` 拒绝它们；旧记录不得进入新会话。
- **测试项目清单同步**：`tools/testing/projects.mjs` 已移除 `src/agent-host/opencode/connection.test.ts`；新增或删除集成测试时应同步该清单，而不是在 `tools/` 下新建测试文件。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56)
- [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58)
- [gemini.ts:1-29](file://src/agent-host/agents/gemini.ts#L1-L29)
- [omp.ts:1-36](file://src/agent-host/agents/omp.ts#L1-L36)
- [README.md](file://tools/harness-checks/README.md)
- [check.mjs:1-63](file://tools/harness-checks/check.mjs#L1-L63)
- [kettu.mjs:1-70](file://tools/harness-checks/kettu.mjs#L1-L70)
- [report.mjs:1-40](file://tools/harness-checks/report.mjs#L1-L40)
- [update-versions.mjs:55-105](file://tools/harnesses/update-versions.mjs#L55-L105)
- [projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [validate.test.ts](file://src/agent-host/validate.test.ts)

## 新增协议驱动

### 需要实现的统一能力

一个完整驱动必须覆盖下列行为，且每一项都要落到 `AgentConnection` 与其回调上，而不是散落在 UI：

| 能力 | 驱动侧职责 | 宿主侧消费点 |
| --- | --- | --- |
| 初始化/握手 | 建立传输、交换版本与能力、上报账号 | `DriverContext.hooks` |
| 开始回合 | 把用户输入与上下文转成协议请求 | 会话状态与线程条目 |
| 流式更新 | 增量文本、思考、计划、工具参数 | `session-updates.ts` 汇总后进入线程 |
| 工具调用与结果 | 调用开始、参数、结果、失败 | 工具状态与条目 |
| 权限请求与回答 | 请求审批、接收允许/拒绝/总是允许 | 审批条目 |
| 问题卡片 | 结构化提问与回答关联 | 问题条目与回答 |
| 取消/中断 | 中断当前回合并收敛未完成条目 | 会话状态 |
| 退出原因 | 正常退出、崩溃、被停止、协议错误 | `exit-reason.ts` |
| 错误映射 | 把协议错误归一为 Kettu 错误码与可读文案 | `errors.ts` |

现有实现可以在添加新驱动时作为参照：ACP 的权限与问题处理、可中断等待、会话更新汇总、退出原因。这些模块已用于既有驱动，新驱动应复用而不是另起一套。

### 实现与注册顺序

1. 新建 `src/agent-host/<protocol>/driver.ts`，导出 `const X_DRIVER: ProcessDriver | HostedDriver`。选择依据：协议是“一个进程的标准输入输出”就用进程驱动；协议需要每会话单独起 CLI、或本身就是 SDK，就用宿主驱动并只通过上下文里的 `spawn` 起进程。
2. 在 `catalog.ts` 的 `AgentProtocol` 联合类型中加入新协议名。
3. 在 `drivers.ts` 的 `DRIVERS` 中登记。由于类型是 `Record<AgentProtocol, AgentDriver>`，漏登记会直接编译失败。
4. 若新协议需要新的渲染层可见事件，**先改共享契约**：在 [agent-host.ts](file://src/shared/agent-host.ts) 的 `HOST_METHODS`/`HostEvent` 与 [thread.ts](file://src/shared/thread.ts) 的 `ThreadEntry`/`SessionView` 中定义，再在驱动中产出，最后在渲染层消费。顺序反过来会造成“驱动能发、界面不认识”的静默丢弃。
5. 渲染层不得出现任何协议分支。判断标准很简单：在 `src/renderer` 中搜索协议名或驱动名，应当没有命中；渲染层只允许依赖共享契约。
6. 为协议补测试，并在 `tools/fake-agent` 的假 Agent 场景里验证启动、流式、取消、退出；不要新增 `tools/harness-checks` 的首选接口检查，除非该接口确实需要被持续验证并同步改造 `interfaces` 语义。

当前 `AgentProtocol` 只有五个值，新增协议就是第六个值；如果只是为一个新 Harness 复用 ACP，把定义中的 `protocol` 省略或写 `'acp'` 即可，不要新增枚举值。

### 线程模型映射表

下表给出“协议事件 → 统一模型”的映射与**降级规则**。核心原则是：**缺字段时降级呈现，绝不整条丢弃**。

| 协议侧事件 | 映射目标 | 必填内容 | 缺失时的降级 |
| --- | --- | --- | --- |
| 握手完成 | `SessionView` | 会话标识、可用能力 | 无会话标识时用本地临时标识并标记“未就绪” |
| 回合开始 | `SessionView` 当前回合 + 用户条目 | 回合顺序、输入内容 | 无回合 id 时按到达顺序生成序号 |
| 文本增量 | `ThreadEntry` 助手条目 | 增量文本 | 协议只给整段时，回合结束一次性落盘 |
| 思考/推理 | `ThreadEntry` 推理条目 | 文本 | 无此能力则省略条目，不伪造内容 |
| 工具调用 | `ThreadEntry` 工具条目 | 工具名、调用标识 | 无参数时保留空参数并标记“参数不完整” |
| 工具结果 | 工具状态（完成/失败） | 调用标识 | 无结果时按“无输出”完成，保留调用记录 |
| 权限请求 | 审批条目 | 请求标识、可选项 | 无审批通道时按驱动既有策略记录并给出决定，不得静默挂起 |
| 问题卡片 | 问题条目 + 回答 | 问题标识、选项 | 无结构化回答时记录自由文本并保留关联 |
| 用量 | `TurnUsage` | 回合标识 | 缺 token/费用字段时省略用量，回合照常完成 |
| 取消/中断 | 会话状态 + 未完成条目收敛 | 受影响回合 | 无原因码时使用通用的“已取消” |
| 错误 | 错误码 + 可读消息 | 至少一条消息 | 未知码映射为通用错误并保留原始消息 |
| 退出 | 会话结束 + 退出原因 | 退出方式 | 无退出码时标记“未知”，仍触发重启策略 |

`SessionView`、`ThreadEntry`、`TurnUsage` 的字段定义以 [thread.ts](file://src/shared/thread.ts) 为准；宿主侧事件名以 [agent-host.ts](file://src/shared/agent-host.ts) 的 `HOST_METHODS`/`HostEvent` 为准。任何“协议里有、契约里没有”的字段，第一步是评估是否需要扩展契约；不需要的字段就不要塞进线程条目，避免渲染层出现无法解释的数据。

### 进程与生命周期

- **监管**：agent-host 由主进程的 UtilityHost 托管，渲染层通过 `HOST_METHODS` 发起调用、通过 `HostEvent` 接收状态。驱动不直接与渲染层通信。
- **就绪超时**：就绪等待有 20 秒上限。超时按启动失败处理，应记录该版本为失败版本，使下一次启动不再选择它，并按策略回退到定义协议或上一个可用版本。
- **崩溃退避**：连续崩溃需要退避重启，避免“崩溃—立刻重启—再崩溃”的忙循环；退避期间界面应保留可诊断的退出原因。
- **停止与清理**：停止顺序是先让进程正常退出，再清理整个进程树；宿主内驱动的 `spawn` 也必须把子进程登记进进程树，否则空闲停止、重启、退出时会出现孤儿进程。相关实现集中在 `process-tree.ts`、`agent-process.ts` 与 `start.ts`。
- **用假 Agent 验证**：`tools/fake-agent` 提供可控场景。`FAKE_AGENT_SPAWN_CHILD` 用来验证“子进程是否被一并清理”；`FAKE_AGENT_IGNORE_SIGTERM` 用来验证“忽略 SIGTERM 时是否升级终止并清理进程树”。新驱动至少要在这两个场景下通过，再补一个“正常退出”的场景。

### 首选接口（旁路接口）的启用规则

首选接口指 Harness 自带的、比通用协议更直接的接口。当前六个内置 Agent **没有任何一个声明 `preferred`**，因此正式启动都走定义协议；能力仍然保留，供未来确有旁路接口的 Harness 使用。

启用条件在 `preferredProtocol` 中写得很明确：

```mermaid
sequenceDiagram
    participant Start as "启动流程"
    participant Catalog as "catalog.ts 探测"
    participant Versions as "harness-versions.ts"
    participant Drivers as "drivers.ts"
    participant Manifest as "harness-manifest.ts"
    participant Driver as "协议驱动"
    Start->>Catalog: 探测 launch 与版本
    Catalog->>Versions: targetRelease 与 orderInstalls
    Versions-->>Catalog: 目标版本与可运行安装
    Start->>Drivers: preferredProtocol(def, version, rule, failed)
    Drivers->>Manifest: inNpmRange / letThrough / heldBack
    Manifest-->>Drivers: 是否在 checked 范围或被清单放行
    alt 首选接口可用
        Drivers-->>Start: preferred.protocol
    else 版本未知、超出范围、被回退或曾失败
        Drivers-->>Start: null，使用定义协议
    end
    Start->>Driver: driverOf(def) 后连接
    Driver-->>Start: AgentConnection
```

**图表来源**
- [drivers.ts:32-52](file://src/agent-host/drivers.ts#L32-L52)
- [harness-manifest.ts:201-216](file://src/agent-host/harness-manifest.ts#L201-L216)
- [harness-versions.ts:255-290](file://src/agent-host/harness-versions.ts#L255-L290)

具体判定有四道闸门：

1. 定义里必须声明 `preferred`，否则永远用定义协议。
2. 版本必须已知；**探测不到版本时不会启用首选接口**，因为无法判断接口是否兼容。
3. 版本必须落在 `preferred.checked` 范围内，**或被签名清单的 `preferred` 范围放行**。
4. 版本不得被清单的 `fallback` 回退，也不得是“上次在此版本上启动失败的版本”。

这解释了为什么“超出 `checked` 范围只能由签名清单放行”：`checked` 是编译进应用的信任边界，代表“我们在这个范围上验证过”；要让更新版本也能走旁路接口，必须由服务端用私钥签名的清单显式声明，客户端只验签、不自行放宽。

新增旁路接口时的最小清单：实现驱动 → 在目录声明 `preferred`（`checked` 填你实际验证过的范围）→ 通过发布流程在签名清单中补 `preferred`/`fallback` → 确认失败路径确实回退。**不要**为此重新引入已删除的首选接口检查脚本；当前 `harness-checks` 的 `HARNESSES` 只包含 Claude Agent SDK 与 Codex，`interfaces` 字段仅为兼容保留。

**本节来源**
- [driver.ts:1-121](file://src/agent-host/driver.ts#L1-L121)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [catalog.ts:90-115](file://src/agent-host/catalog.ts#L90-L115)
- [harness-manifest.ts:201-216](file://src/agent-host/harness-manifest.ts#L201-L216)
- [check.mjs:1-63](file://tools/harness-checks/check.mjs#L1-L63)
- [hosted.mjs:1-40](file://tools/harness-checks/hosted.mjs#L1-L40)
- [README.md](file://tools/harness-checks/README.md)

## MCP 与 Skills 扩展

### MCP 服务器的发现、安装与连接

MCP（工具协议）与 ACP（Agent 客户端协议）是两件事：ACP 决定“会话怎么说话”，MCP 决定“Agent 能用哪些工具”。Kettu 中 MCP 的实现集中在 `src/agent-host/marketplace/`（发现、安装、连接）与 `src/agent-host/mcp-router/`（把服务器工具装配进会话）；项目级配置与令牌、工具网关另有 `project-mcp.ts`、`external-mcp-token.ts`、`tool-gateway.ts`。

配置分两级：

| 级别 | 落点 | 当前例子 |
| --- | --- | --- |
| 项目级 | 目录的 `mcpConfig.project` | Claude Code 是 `.mcp.json`；Codex 是 `.codex/config.toml`（并可用 `listCommand` 在会话内列出） |
| 全局/实例级 | `configVariable` / `configFlag` 指定的配置目录 | 由 `configFolders` 按 Agent 实例分配，新增实例天然与默认实例隔离 |

工具变更的审阅原则：服务器新增、删除或改变工具签名时，应当作为一次工具集变更被审阅后再进入会话，而不是在会话中途静默替换。对于工具数量有预算的 Harness（`toolGateway`，当前为 Antigravity），Kettu 只向它列出核心工具，其余通过网关按需调用；对于按需声明工具的 Harness（`defersMcpTools`，当前为 Claude Code、Codex、Pi），Kettu 可以列出全部工具，由 Agent 自己决定何时加载。实现新 Agent 时，这两个开关必须按协议真实能力设置，否则会出现“工具被截断但无法按需取回”或“工具重复声明”的问题。

### Skills 的安装、检查与呈现

Skills 属于能力清单范畴，扩展点在插件/能力目录与呈现层，**不是**在 `AgentDefinition` 里新增一个“技能列表”字段。与本文相关的只有一个呈现开关：`contextEstimates`——声明后，上下文弹窗会展示可加载 Skills 与 MCP 工具定义的 token 估算。因此：

- 安装与检查沿用能力目录的既有流程，不通过 Agent 定义注入。
- 呈现由 `contextEstimates` 控制；不声明就不展示估算，避免给出不可靠的数字。当前 Antigravity 声明了该开关。
- Skills 通过工具暴露给模型时，其工具可见性仍受上文 `toolGateway` / `defersMcpTools` 约束。

不要把三者混用：ACP 是会话协议，MCP 是工具协议，Skills 是能力描述与呈现；三者分别对应“驱动”“MCP 路由”“能力目录”，扩展时改的是不同文件。

**本节来源**
- [claude-code.ts:30-45](file://src/agent-host/agents/claude-code.ts#L30-L45)
- [codex.ts:20-32](file://src/agent-host/agents/codex.ts#L20-L32)
- [pi.ts:20-34](file://src/agent-host/agents/pi.ts#L20-L34)
- [antigravity.ts:40-58](file://src/agent-host/agents/antigravity.ts#L40-L58)
- [gemini.ts:1-29](file://src/agent-host/agents/gemini.ts#L1-L29)
- [catalog.ts:150-230](file://src/agent-host/catalog.ts#L150-L230)

## 契约—实现—测试对照表

下表逐行给出扩展项的契约文件、实现文件与验证手段。

| 扩展项 | 契约文件（src/shared/*） | 实现文件（src/agent-host/*） | 测试/校验手段 |
| --- | --- | --- | --- |
| 新增 Harness | [agents.ts](file://src/shared/agents.ts)（`HarnessId`/`HARNESS_IDS`）、[harness-capabilities.ts](file://src/shared/harness-capabilities.ts)、[agent-providers.ts](file://src/shared/agent-providers.ts)、[settings.ts](file://src/shared/settings.ts) | `agents/<id>.ts`、`catalog.ts`、`i18n.ts`、`agent-details.ts`、`api-key.ts` | [agents.test.ts](file://src/agent-host/agents.test.ts) 目录快照；typecheck；六项能力矩阵完整性；[validate.test.ts](file://src/agent-host/validate.test.ts) 的新 id 校验 |
| 新增 Agent 实例 | [agents.ts](file://src/shared/agents.ts)（`MULTI_AGENT_HARNESSES`、`addedAgentId`、`isAgentId`） | 不新增 `agents/<id>.ts`；使用 `configVariable` / `configFlag` 与 `configFolders` | 实例 id 快照；非多实例 Harness 被拒绝；`isStoredAgentId` 只读旧 id |
| 新增驱动 | [agent-host.ts](file://src/shared/agent-host.ts)（`HOST_METHODS`/`HostEvent`）、[thread.ts](file://src/shared/thread.ts)（`SessionView`/`ThreadEntry`） | `driver.ts`、`drivers.ts`、`<protocol>/driver.ts`、`connection.ts`、`errors.ts`、`exit-reason.ts` | 事件映射单测；`fake-agent` 的 `FAKE_AGENT_SPAWN_CHILD` / `FAKE_AGENT_IGNORE_SIGTERM` 场景；渲染层无协议分支检查 |
| 协议字段扩展 | [thread.ts](file://src/shared/thread.ts)、[agent-host.ts](file://src/shared/agent-host.ts) | 对应协议驱动、`session-updates.ts`、`replayed-content.ts` | 映射表逐行覆盖（含降级分支）；重放/恢复场景；渲染层无协议分支检查 |
| 安装与版本策略 | [agent-host.ts](file://src/shared/agent-host.ts)（安装方法类型） | `registry.ts`、`harness-manifest.ts`、`harness-versions.ts`、`harness-versions.json`、`adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts`、`installed-cli.ts` | [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)；安装参数构造单测；`update-versions.mjs` 生成校验；`harness-checks` 版本边界检查 |
| 首选接口启用 | [thread.ts](file://src/shared/thread.ts)（两种接口产出同一线程模型） | `catalog.ts` 的 `preferred`、`drivers.ts` 的 `preferredProtocol`、`<protocol>/driver.ts` | 当前无内置 Agent 声明 `preferred`；清单 `fallback`/`preferred` 单测；启动失败回退场景。不再有针对 `opencode-server`、`cline-sdk`、`acp` 的首选接口检查 |
| Harness 行为检查 | 无渲染层契约；读取目录与 `BUNDLED` | [check.mjs](file://tools/harness-checks/check.mjs)、[claude-code.mjs](file://tools/harness-checks/claude-code.mjs)、[claude-fields.mjs](file://tools/harness-checks/claude-fields.mjs)、[codex.mjs](file://tools/harness-checks/codex.mjs)、[codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)、[kettu.mjs](file://tools/harness-checks/kettu.mjs) | Claude Agent SDK 与 Codex 的实际安装/初始化/schema 检查；`tracked` 过滤旧 Harness；`interfaces` 为空；README 步骤表 |
| 失败汇总与告警 | 无 | [report.mjs](file://tools/harness-checks/report.mjs) | 只为 `claude-code` / `codex` 连续两次失败开 Issue；`--dry-run` 校验 |
| MCP 服务器接入 | [agent-host.ts](file://src/shared/agent-host.ts)（MCP 方法与事件） | `marketplace/`、`mcp-router/`、`project-mcp.ts`、`external-mcp-token.ts`、`tool-gateway.ts`、目录的 `mcpConfig`/`toolGateway`/`defersMcpTools` | 项目级配置读写测试；工具集变更审阅场景；工具预算与会话装配验证 |
| 进程与生命周期 | [agent-host.ts](file://src/shared/agent-host.ts)（退出与错误事件） | `start.ts`、`agent-process.ts`、`process-tree.ts`、`errors.ts`、`exit-reason.ts` | [process-tree.test.ts](file://src/agent-host/process-tree.test.ts)；`fake-agent` 子进程清理与忽略 SIGTERM 场景；20 秒就绪超时与退避验证 |
| 测试项目清单 | 无 | [projects.mjs](file://tools/testing/projects.mjs) | 集成/隔离测试成员；已移除 `src/agent-host/opencode/connection.test.ts` |

**本节来源**
- [driver.ts:1-121](file://src/agent-host/driver.ts#L1-L121)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [harness-versions.ts:1-344](file://src/agent-host/harness-versions.ts#L1-L344)
- [check.mjs:1-274](file://tools/harness-checks/check.mjs#L1-L274)
- [report.mjs:1-40](file://tools/harness-checks/report.mjs#L1-L40)
- [projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)

## 依赖分析

```mermaid
graph LR
    Shared["src/shared 契约"]
    Catalog["catalog.ts"]
    Agents["agents/*.ts"]
    Drivers["drivers.ts"]
    DriverContract["driver.ts"]
    Impl["acp / claude / codex / pi"]
    Versions["harness-versions.ts"]
    Manifest["harness-manifest.ts"]
    Registry["registry.ts"]
    Adapter["adapter-install.ts"]
    Binary["binary-install.ts"]
    Archive["archive-install.ts"]
    Uvx["uvx-install.ts"]
    Cli["installed-cli.ts"]
    Renderer["src/renderer"]
    Shared --> Catalog
    Shared --> Renderer
    Agents --> Catalog
    Drivers --> Catalog
    Impl --> Drivers
    DriverContract --> Impl
    Catalog --> Versions
    Catalog --> Adapter
    Catalog --> Archive
    Catalog --> Uvx
    Catalog --> Cli
    Versions --> Manifest
    Versions --> Registry
    Registry --> Binary
    Archive --> Adapter
    Versions --> Archive
    Binary --> Cli
```

**图表来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [harness-versions.ts:1-60](file://src/agent-host/harness-versions.ts#L1-L60)
- [registry.ts](file://src/agent-host/registry.ts)
- [archive-install.ts:1-40](file://src/agent-host/archive-install.ts#L1-L40)

依赖方向上有三个值得注意的点：

1. **`catalog.ts` 依赖安装与版本实现，但不依赖任何协议驱动**。`drivers.ts` 反向依赖 `catalog.ts` 的 `protocolOf` 与类型。这条单向边是“定义与协议解耦”的物理保证；如果某天 `catalog.ts` 开始导入驱动，说明分层已经被破坏。
2. **`harness-versions.ts` 只以类型方式引用 `AgentDefinition`**（`VersionDef` 是 `Pick<...>`），运行时不依赖目录，因此可以独立测试。
3. **`archive-install.ts` 复用 `adapter-install.ts` 的安装记录与临时目录约定**，两者共享 `installed.json` 与 `.partial-` 前缀；改动其中之一时必须同时检查另一处，避免版本目录被误判为不完整。

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [harness-versions.ts:1-60](file://src/agent-host/harness-versions.ts#L1-L60)
- [archive-install.ts:1-40](file://src/agent-host/archive-install.ts#L1-L40)
- [adapter-install.ts:1-40](file://src/agent-host/adapter-install.ts#L1-L40)

## 性能考量

- **一次版本一次安装**：npm 包按版本目录安装，`installed.json` 作为完成标记，启动时直接 `node <entry>`，不访问网络。避免在每次启动时做版本解析或安装判断。
- **不执行 install script**：固定的 npm 参数表包含 `--ignore-scripts`，既缩短安装时间，也避免第三方脚本在用户机器上执行；需要“不要自带 CLI”的安装时再加 `withoutCli`。
- **库形态少一个进程**：`launch.library` 让 Claude Agent SDK 直接加载进宿主，省掉进程启动与 IPC 开销；代价是它与宿主同生共死，必须正确处理异常。
- **直读能力**：`reads`/`DirectReads` 让限额、上下文等读取不必等 Agent 启动完成，显著缩短界面首屏等待；Antigravity 的 `readsContext` 也支持“无需中断当前回合”读取上下文构成。
- **首选接口不查网络**：是否启用旁路接口只依赖已探测的版本与已加载的清单规则，不需要额外请求。
- **探测避免启动 GUI 程序**：桌面应用的二进制通过静态文件特征识别，不做试探性启动，避免误启动应用窗口。
- **归档解压器延迟加载**：解压模块在运行时动态导入，避免把多格式解压实现打进主包。
- **磁盘不无限增长**：`staleInstalls` 保留当前版本与一个可回退版本，其余删除；归档与 npm 安装都使用临时目录 + 原子改名，异常中断不会留下“半个版本”。
- **探测成本**：CLI 版本探测会真实执行 `--version`，属于启动期成本，应避免在高频路径重复调用；检测结果应在一次启动流程内复用。

**本节来源**
- [adapter-install.ts:1-60](file://src/agent-host/adapter-install.ts#L1-L60)
- [archive-install.ts:1-120](file://src/agent-host/archive-install.ts#L1-L120)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [catalog.ts:200-330](file://src/agent-host/catalog.ts#L200-L330)
- [installed-cli.ts:1-60](file://src/agent-host/installed-cli.ts#L1-L60)

## 故障排查

| 现象 | 可能原因 | 定位与处理 |
| --- | --- | --- |
| 新 Agent 不出现在目录 | 未加入 `buildCatalog` 数组；模块未导入；误以为 `fake-agent` 是正式条目 | 检查 `catalog.ts` 的导入、再导出与数组；正式目录固定只有六个内置条目，`fake-agent` 只在传入路径时出现 |
| 旧 Harness 仍出现在下拉框 | 使用 `isStoredHarnessId` / `isStoredAgentId` 做了新输入校验 | 新设置/新会话必须使用 `isHarnessId` / `isAgentId`；旧 id 只允许读取历史记录 |
| 为 `pi`、`gemini`、`omp` 新增实例失败 | `MULTI_AGENT_HARNESSES` 只包含 `claude-code`、`codex`、`antigravity` | 使用默认 Agent，或改用支持多实例的 Harness |
| 设置页没有新增项，或类型报错 | `install.hint` 不是合法的 `HostKey`；`id` 不在 `HarnessId` 中；能力矩阵缺项 | 在 `i18n.ts` 补词条；核对 `agents.ts`；补 `HARNESS_CAPABILITIES` |
| 一直显示未安装 | `installs` 路线为空；`cli.command` 与真实命令不符；`minimum` 过高 | 用详情页查看检测原因；对照 `installed-cli.ts` 的探测逻辑 |
| 用户已装 CLI 却不被复用 | 版本低于 `oldest`/`minimum`；包型 Harness 的版本超出 `updates` 范围；被清单标为损坏 | 查看 `unused` 的原因；必要时调整目录边界或等清单更正 |
| 首选接口不生效 | 当前内置 Agent 没有声明 `preferred`；版本探测为 `null`；超出 `checked` 且清单未放行；被 `fallback` 回退；该版本上次启动失败 | 先确认定义是否声明；再确认版本探测结果与清单规则；不要靠放宽 `checked` 绕过 |
| 归档下载失败 | 地址不是 HTTPS；缺少该平台归档；提供的哈希不是 64 位十六进制 | 对照 `registryRelease` 的英文拒绝原因逐条排查 |
| 安装目录残留，版本被判为不存在 | 上次安装在临时目录中断；`installed.json` 缺失 | 清理 `.partial-` 目录；确认最终改名成功；Windows 上注意文件占用导致的删除重试 |
| 归档解压后找不到程序 | `cmd` 指向归档外，或平台路径大小写不符 | 检查 `programPath` 的逃逸防护与归档内容结构 |
| uvx 更新后仍跑旧版本 | 记录的版本不是纯 `x.y.z`；预取失败未写入 | 检查 `uvx.json` 与 `uvxFetchArgs` 的预取结果；当前内置 Harness 不使用 uvx |
| Windows 下 CLI 解析失败 | `.cmd` shim 超过 3 层；wrapper 含自定义 `set` 赋值 | 这是有意保守：改用真实入口或让厂商安装器写入标准 shim |
| 清单被拒绝 | 签名不通过；序列号低于本地；内容过长或不是 JSON；规则字段类型错误 | 以诊断中的原因为准；规则严格解析，任何一条坏了整组会被丢弃 |
| 会话卡在启动 | 20 秒就绪超时；子进程未清理导致端口/锁占用 | 查看退出原因；用 `FAKE_AGENT_IGNORE_SIGTERM` 场景回归进程树清理 |
| 界面出现“未知条目” | 协议事件未映射，或映射后字段超出契约 | 回到映射表逐行核对；先在 `thread.ts` 扩展字段，再改驱动 |
| Harness 检查与目录结论矛盾 | 检查脚本使用的版本范围与目录/清单不一致；旧 Harness 结果未过滤 | 统一从目录边界与清单规则取值；确认 `check.mjs` 的 `tracked` 已过滤非当前 Harness |
| 新增 Harness 没有内置版本 | `update-versions.mjs` 的 `bundle()` 只支持六个 Registry 条目，`kettu` 只保留 `claude-code` | 显式扩展 `supported` 集合和 `kettu` 过滤条件，再重新生成 `harness-versions.json` |
| Issue 没有按时开出 | 只检查 `claude-code` 与 `codex`；失败次数未达到两次；同标题 Issue 已存在 | 查看 `report.mjs` 的 `NAMES` 与 `failures` 字段；这是有意的限流 |

**本节来源**
- [agents.ts:1-200](file://src/shared/agents.ts#L1-L200)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts:80-200](file://src/agent-host/harness-manifest.ts#L80-L200)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [archive-install.ts:60-120](file://src/agent-host/archive-install.ts#L60-L120)
- [installed-cli.ts:100-160](file://src/agent-host/installed-cli.ts#L100-L160)
- [check.mjs:1-63](file://tools/harness-checks/check.mjs#L1-L63)
- [report.mjs:1-40](file://tools/harness-checks/report.mjs#L1-L40)
- [update-versions.mjs:55-105](file://tools/harnesses/update-versions.mjs#L55-L105)

## 验收清单

- [ ] typecheck 通过，`AgentProtocol` 与 `DRIVERS` 一一对应，当前只有五种协议。
- [ ] `buildCatalog(null)` 只有六个内置条目：`claude-code`、`codex`、`pi`、`antigravity`、`gemini`、`omp`。
- [ ] `fake-agent` 只在传入脚本路径时追加，未进入正式产品目录。
- [ ] 新 Harness 已同步 `HarnessId`、`HARNESS_IDS`、`HARNESS_CAPABILITIES` 与需要的 `HARNESS_SUPPORTED_PROTOCOLS`。
- [ ] 新实例只出现在 `claude-code`、`codex`、`antigravity` 下；其他 Harness 无新增实例入口。
- [ ] 已停用 Harness 的 id 只经 `isStoredHarnessId` / `isStoredAgentId` 读取旧记录，新设置与新会话被 `isHarnessId` / `isAgentId` 拒绝。
- [ ] 检测可区分四态（可用、未安装、缺 Node、Node 过旧），并对“找到了但不能用”的用户程序给出原因。
- [ ] 安装路线可用：npm 路线不带 install script；归档路线有哈希校验；用户已有 CLI 可被复用。
- [ ] 版本边界与签名清单一致：目录只写边界，推荐版本来自清单，内置版本由 `update-versions.mjs` 重新生成。
- [ ] `harness-versions.json` 的 Registry 条目只有 `claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp`，`kettu` 只保留 `claude-code`。
- [ ] `tools/harness-checks` 只有 11 个文件；`check.mjs` 的 `HARNESSES` 只有 `claudeCode` 与 `codex`；`interfaces` 为空且仅兼容保留。
- [ ] `check.mjs` 用 `tracked` 过滤上一轮非当前 Harness 的 `results` 与 `seen`；`kettu.mjs` 不再包含 `bundle()`。
- [ ] harness-check 只检查范围内版本；Claude Agent SDK 在 `initialize` 后停下，Codex 在临时 `thread/start` 后停下，未登录路径有明确定义。
- [ ] 首选接口在 `checked` 范围内启用；范围外仅由清单 `preferred` 放行；`fallback` 能回退；失败版本不再尝试。当前没有内置 Agent 声明 `preferred`。
- [ ] 崩溃与超时能恢复：20 秒就绪超时被记录为失败版本，崩溃有退避，进程树被完整清理。
- [ ] 线程模型无未映射字段：映射表逐行有对应实现，缺失字段按降级规则呈现而非丢弃整条记录。
- [ ] 渲染层无协议分支泄漏：`src/renderer` 不出现具体协议或驱动名，只依赖 `src/shared` 契约。
- [ ] `tools/fake-agent` 的 `FAKE_AGENT_SPAWN_CHILD` 与 `FAKE_AGENT_IGNORE_SIGTERM` 场景通过。
- [ ] 测试放在允许的 core 边界目录，`tools/` 下没有新增测试；`projects.mjs` 不再包含 `src/agent-host/opencode/connection.test.ts`。
- [ ] 文档与 `AGENTS.md` 同步；说明中不出现已移除的远端 Host、Daemon、终端/文件树能力或已删除的 Harness 模块。

**本节来源**
- [agents.ts:1-333](file://src/shared/agents.ts#L1-L333)
- [catalog.ts:255-285](file://src/agent-host/catalog.ts#L255-L285)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)
- [update-versions.mjs:55-105](file://tools/harnesses/update-versions.mjs#L55-L105)
- [README.md](file://tools/harness-checks/README.md)
- [projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)

## 结论

在 Kettu 中扩展 Agent 与协议，本质上是在三层注册表上做“最小改动”：

- **定义层**：一个 `agents/<id>.ts` 加一次 `catalog.ts` 注册，同协议时不需要碰任何驱动代码。定义只声明边界（`minimum`、`updates`、`checked`）与能力，不枚举版本、不实现协议。正式目录固定六个内置 Harness，`fake-agent` 只做条件注入。
- **驱动层**：五种协议由 `DRIVERS` 一一对应，`Record<AgentProtocol, AgentDriver>` 提供编译期完整性检查。新增协议的核心工作不是“接上进程”，而是把协议事件完整映射到 `SessionView`、`ThreadEntry`、`TurnUsage`、审批与错误码，并在字段缺失时降级而不是丢弃。
- **策略层**：可安装版本由签名清单、注册表列表与内置版本共同决定；首选接口能否启用由 `checked` 范围与清单的 `preferred`/`fallback` 共同决定。当前没有内置 Agent 使用首选接口，`harness-checks` 也只保留 Claude Agent SDK 与 Codex 两类检查。
- **兼容层**：已停用 Harness 的 id 只能通过 `isStoredHarnessId` / `isStoredAgentId` 读取旧记录，不能用于新设置或新会话；新增实例只允许 `claude-code`、`codex`、`antigravity`。

把扩展工作按“契约 → 实现 → 测试”三段推进，并用假 Agent 场景做行为回归，就能在不破坏既有六个 Harness 的前提下稳定接入新产品与新协议。

## 附录

### 附录 A：`AgentDefinition` 关键字段速查

| 字段 | 类型/取值 | 新增 Harness 时的建议 |
| --- | --- | --- |
| `id` | `HarnessId`，小写短横线 | 同步 `HARNESS_IDS` 与清单 Harness 键规则 |
| `name` | 展示名 | 与厂商产品名一致，避免带版本 |
| `registryId` | 注册表条目名 | 即使不跟随注册表也填对齐值 |
| `protocol` | `AgentProtocol` 之一 | 缺省为 `acp` |
| `preferred` | `{ protocol, checked }` | 只在真实验证过的范围上启用；当前六个内置 Agent 均未声明 |
| `launch` | `package` / `binary` / `uvx` / `node-script` | 按“谁真正执行”选择，不按“谁安装” |
| `requiresNode` / `requiresUv` | 版本范围 | 只在确有必要时声明；当前 Gemini 需要 Node.js `>=22` |
| `env` / `addedEnv` | 环境变量 | `addedEnv` 用于新增实例与默认实例隔离（Antigravity） |
| `install` | `{ hint, url, notice?, guide? }` | `hint` 必须是已有 `HostKey` |
| `installs` | `BinaryInstalls` | 路线顺序遵循厂商推荐 |
| `cli` | `AdapterCli` | SDK 型用 `pinsVersion: true`；程序本身型用 `false` |
| `configVariable` / `configFlag` | 配置目录迁移方式 | 决定能否承载多个实例；仅 `claude-code`、`codex`、`antigravity` 当前支持 |
| `mcpConfig` | 项目级 MCP 配置文件 | 与协议真实读取的文件一致 |
| `toolGateway` / `defersMcpTools` | 布尔 | 与工具装配策略一致 |
| `readsContext` / `contextEstimates` | 布尔 | 影响上下文弹窗的展示 |
| `reportsAccount` / `pageSignIns` / `keySignIn` | 登录相关 | 不确定就不声明 |
| `limitsReason` / `movedAccounts` | 限额与账号迁移说明 | 只在有明确业务含义时使用 |
| `modelNotes` | 模型备注数组 | 用于工作流选型的排序与价格提示 |

**本节来源**
- [catalog.ts:90-280](file://src/agent-host/catalog.ts#L90-L280)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [antigravity.ts:1-58](file://src/agent-host/agents/antigravity.ts#L1-L58)

### 附录 B：扩展时的文件地图

| 任务 | 必改文件 | 选改/参考文件 |
| --- | --- | --- |
| 新增 Harness | `src/agent-host/agents/<id>.ts`、`src/agent-host/catalog.ts`、`src/shared/agents.ts`（`HarnessId`/`HARNESS_IDS`）、`src/shared/harness-capabilities.ts` | `src/agent-host/i18n.ts`、`src/shared/agent-providers.ts`、`src/shared/settings.ts`、`src/agent-host/harness-versions.json` |
| 新增 Agent 实例 | 无需新增目录模块；使用 `addedAgentId` 与 `MULTI_AGENT_HARNESSES` 的既有路径 | `src/shared/agents.ts`、`src/agent-host/catalog.ts` 的 `configFolders` |
| 新增驱动 | `src/agent-host/<protocol>/driver.ts`、`src/agent-host/drivers.ts`、`src/agent-host/catalog.ts`（协议枚举） | `src/agent-host/driver.ts`、`src/agent-host/connection.ts`、`src/shared/agent-host.ts`、`src/shared/thread.ts` |
| 协议字段扩展 | `src/shared/thread.ts`、`src/shared/agent-host.ts` | 对应驱动、`src/agent-host/session-updates.ts` |
| 版本与安装策略 | `src/agent-host/harness-versions.ts`、`src/agent-host/harness-manifest.ts`、`src/agent-host/registry.ts` | `tools/harnesses/update-versions.mjs`、`src/agent-host/harness-versions.json` |
| 安装实现 | `src/agent-host/adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts`、`installed-cli.ts` | `src/agent-host/versions.ts` |
| 界面同步 | `src/agent-host/agent-details.ts`、`api-key.ts`、`agent-updates.ts` | `src/shared/agent-update-offer.ts`、`src/shared/harness-capabilities.ts` |
| Harness 行为校验 | `tools/harness-checks/check.mjs`、`claude-code.mjs`、`claude-fields.mjs`、`codex.mjs`、`codex-schema.mjs` | `common.mjs`、`kettu.mjs`、`hosted.mjs`、`report.mjs`、`.github/workflows/harness-checks.yml` |
| 测试项目清单 | `tools/testing/projects.mjs` | `vitest.config.mts`、`tools/lint/test-hygiene.mjs` |

**本节来源**
- [catalog.ts:1-280](file://src/agent-host/catalog.ts#L1-L280)
- [drivers.ts:1-62](file://src/agent-host/drivers.ts#L1-L62)
- [check.mjs:1-63](file://tools/harness-checks/check.mjs#L1-L63)
- [kettu.mjs:1-70](file://tools/harness-checks/kettu.mjs#L1-L70)
- [report.mjs:1-40](file://tools/harness-checks/report.mjs#L1-L40)
- [update-versions.mjs:55-105](file://tools/harnesses/update-versions.mjs#L55-L105)
- [projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)