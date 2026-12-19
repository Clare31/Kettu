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
- [versions.ts](file://src/agent-host/versions.ts)
- [i18n.ts](file://src/agent-host/i18n.ts)
- [connection.ts](file://src/agent-host/connection.ts)
- [start.ts](file://src/agent-host/start.ts)
- [agent-process.ts](file://src/agent-host/agent-process.ts)
- [process-tree.ts](file://src/agent-host/process-tree.ts)
- [process-tree.test.ts](file://src/agent-host/process-tree.test.ts)
- [errors.ts](file://src/agent-host/errors.ts)
- [exit-reason.ts](file://src/agent-host/exit-reason.ts)
- [agent-details.ts](file://src/agent-host/agent-details.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [api-key.ts](file://src/agent-host/api-key.ts)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [tool-gateway.ts](file://src/agent-host/tool-gateway.ts)
- [session-updates.ts](file://src/agent-host/session-updates.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [codex.ts](file://src/agent-host/agents/codex.ts)
- [opencode.ts](file://src/agent-host/agents/opencode.ts)
- [pi.ts](file://src/agent-host/agents/pi.ts)
- [cline.ts](file://src/agent-host/agents/cline.ts)
- [deepseek.ts](file://src/agent-host/agents/deepseek.ts)
- [zcode.ts](file://src/agent-host/agents/zcode.ts)
- [agents.ts](file://src/shared/agents.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts](file://src/shared/thread.ts)
- [agent-update-offer.ts](file://src/shared/agent-update-offer.ts)
- [settings.ts](file://src/shared/settings.ts)
- [update-keys.json](file://src/main/update-keys.json)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [README.md](file://tools/harness-checks/README.md)
- [acp.mjs](file://tools/harness-checks/acp.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [opencode-server.mjs](file://tools/harness-checks/opencode-server.mjs)
- [cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)
- [deepseek.mjs](file://tools/harness-checks/deepseek.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [report.mjs](file://tools/harness-checks/report.mjs)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
</cite>

## 目录
1. [引言与范围](#引言与范围)
2. [概念区分：Agent、Harness、驱动](#概念区分agentharness驱动)
3. [项目结构](#项目结构)
4. [核心组件：注册表与策略](#核心组件注册表与策略)
5. [架构总览](#架构总览)
6. [详细组件分析](#详细组件分析)
7. [契约—实现—测试对照表](#契约实现测试对照表)
8. [依赖分析](#依赖分析)
9. [性能考量](#性能考量)
10. [故障排查](#故障排查)
11. [验收清单](#验收清单)
12. [结论](#结论)
13. [附录](#附录)

## 引言与范围

本页面向两类开发者：一是要在 Kettu 的 Agent 目录里新增一个**产品定义**（新 Agent），二是要为 Kettu 接入一种**新的会话协议**（新增 `AgentDriver`）。前者多数情况下只改定义与清单，后者必须实现统一会话模型并把协议事件完整映射到渲染层可见的数据结构。

阅读本页前，建议先建立三个概念的分工，它们是整个 `src/agent-host` 目录的组织原则：

- **Agent**：目录中的一个产品定义，一个 `src/agent-host/agents/*.ts` 模块；它声明 id、启动方式、检测方式、安装方式、版本边界与能力开关。
- **Harness**：该 Agent 背后的运行时/CLI 入口与版本。Kettu 关心“用户机器上的哪个程序、哪个版本会真的跑起来”，并由兼容性清单与版本策略决定可以装哪个版本。
- **Driver**：把某一种协议（ACP、Claude Agent SDK、Codex app-server、OpenCode server 等）适配成 Kettu 统一会话模型的实现，分“进程驱动”和“宿主内驱动”两类。

范围声明：本页只讨论当前仓库保留的本地 `agent-host` 架构。Kettu 的会话、Agent 进程、MCP 连接都在本机运行，**不涉及已移除的远端/远程 Host、Daemon 或终端/文件树类能力**；文中出现的“更新”均指 harness 版本策略，不是应用自动更新。档案、预案、研究论点等 A 股相关文件均为本地 JSON/Markdown，与本文的 Agent 扩展无关。

**本节来源**
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [driver.ts:1-20](file://src/agent-host/driver.ts#L1-L20)
- [drivers.ts:1-25](file://src/agent-host/drivers.ts#L1-L25)

## 概念区分：Agent、Harness、驱动

### 三者的职责边界

| 概念 | 在代码中的落点 | 回答的问题 | 是否感知具体协议 |
| --- | --- | --- | --- |
| Agent（产品定义） | `src/agent-host/agents/*.ts`，类型 `AgentDefinition` | 它叫什么、怎么启动、怎么检测、装哪个包、版本边界在哪、有哪些能力 | 只声明 `protocol` / `preferred`，不实现协议 |
| Harness（运行时与版本） | `harness-versions.ts`、`harness-manifest.ts`、`registry.ts`、`harness-versions.json` | 这台机器上的哪个程序、哪个版本可以装、可以升级、可以跑 | 不感知协议细节，只认版本与哈希 |
| 驱动（`AgentDriver`） | `driver.ts` 契约，`drivers.ts` 注册表，各协议目录 | 如何握手、开回合、流式回传、处理工具与审批 | 完全感知协议，只认统一契约 |

`catalog.ts` 文件头注释直接说明了它的定位：它承载“每个内置 Agent 共享的东西——类型、启动与检测辅助函数，以及 `agents/` 中每个 Agent 一个模块的清单”。而 `driver.ts` 的注释说明：进程驱动通过 Kettu 为 Agent 启动的**那一个进程**的标准输入输出通信；宿主内驱动则运行在 agent-host 内部，并通过 `spawn` 启动它需要的东西，每个进程都会登记进该 Agent 的进程树，以便空闲停止、重启、退出或崩溃时一起收掉。

### “注册表 + 策略”如何解耦定义与协议

Kettu 把“是什么”和“怎么说话”分开成两层注册表：

1. **定义注册表**：`buildCatalog(fakeAgentPath)` 返回一个 `AgentDefinition[]`，数组顺序就是目录展示顺序；`fakeAgent` 只在 main 传入路径时追加到末尾。每个定义模块通过 `src/agent-host/agents/<id>.ts` 独立存在，`catalog.ts` 只负责导入、再导出与排序。
2. **驱动注册表**：`DRIVERS` 的类型是 `Readonly<Record<AgentProtocol, AgentDriver>>`，这意味着 `AgentProtocol` 联合类型与 `DRIVERS` 的键必须**完全一一对应**；漏一个协议，TypeScript 立刻报错。这是新增协议时最强的编译期护栏。

策略不在定义模块里硬编码，而是由三处外部输入共同决定：

- **兼容性清单**（`harness-manifest.ts`）：按 Kettu 版本命中的规则，给出推荐版本、可用范围、明确损坏的版本、首选接口的回退与放行范围、归档哈希。
- **版本选择**（`harness-versions.ts`）：在清单推荐、注册表列表、内置版本之间挑一个可安装的目标，并决定一次启动实际运行哪个已安装版本。
- **安装与探测**（`adapter-install.ts` 等）：负责真的把程序放到磁盘上，或复用用户本机已有的 CLI。

因此，**新增一个同协议 Agent 不需要碰驱动，新增一个协议不需要碰任何既有 Agent 定义**。两者的唯一交点是一个字符串枚举 `AgentProtocol`，以及可选的 `preferred` 字段。

**本节来源**
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [catalog.ts:200-599](file://src/agent-host/catalog.ts#L200-L599)
- [driver.ts:1-20](file://src/agent-host/driver.ts#L1-L20)
- [drivers.ts:20-40](file://src/agent-host/drivers.ts#L20-L40)
- [harness-versions.ts:1-20](file://src/agent-host/harness-versions.ts#L1-L20)

## 项目结构

与本文直接相关的目录如下（只列出扩展时需要触碰的部分）：

```text
src/
├── agent-host/
│   ├── agents/                 # 50 个 Agent 定义模块，每个 Agent 一个文件
│   ├── acp/                    # ACP 协议实现（含 v2、fixtures）
│   ├── claude/                 # Claude Agent SDK 驱动
│   ├── cline/                  # Cline SDK 驱动
│   ├── codex/                  # Codex app-server 驱动
│   ├── dsh/                    # DeepSeek Harness SDK 驱动
│   ├── opencode/               # OpenCode server 驱动
│   ├── pi/                     # Pi RPC 驱动
│   ├── zcode/                  # ZCode CLI 驱动
│   ├── marketplace/            # MCP 市场：发现、安装、连接（29 个文件）
│   ├── mcp-router/             # MCP 工具路由与会话装配（15 个文件）
│   ├── catalog.ts              # 定义注册表 + 启动/检测辅助
│   ├── driver.ts               # AgentDriver 契约
│   ├── drivers.ts              # 协议到驱动的注册表与首选接口策略
│   ├── registry.ts             # ACP Registry 读取与安全校验
│   ├── harness-manifest.ts     # 签名兼容性清单
│   ├── harness-versions.ts     # 版本选择与安装排序
│   ├── harness-versions.json   # 打包进应用的内置版本数据
│   ├── adapter-install.ts      # npm 包安装（不带 install script）
│   ├── binary-install.ts       # 厂商安装路线（brew/script/winget/npm）
│   ├── archive-install.ts      # 厂商/注册表归档下载与解压
│   ├── uvx-install.ts          # uvx 版本记录
│   └── installed-cli.ts        # 用户本机 CLI 探测与复用
├── shared/                     # 渲染层与宿主共享的契约与类型
├── main/                       # Electron 主进程，UtilityHost 监管
├── renderer/                   # 界面，只依赖 shared 契约
├── preload/                    # 桥接
└── plugin-host/                # 插件宿主

tools/
├── harness-checks/             # 18 个文件：各协议的实际行为检查
├── harnesses/update-versions.mjs # 生成内置版本数据
├── fake-agent/                 # 可控的假 Agent，用于进程与超时场景
└── lint, build, testing ...    # 工具链
```

**本节来源**
- [catalog.ts:1-90](file://src/agent-host/catalog.ts#L1-L90)
- [drivers.ts:1-25](file://src/agent-host/drivers.ts#L1-L25)
- [harness-versions.ts:1-20](file://src/agent-host/harness-versions.ts#L1-L20)

## 核心组件：注册表与策略

### 定义模块与目录清单（catalog.ts）

`catalog.ts` 中的 `AgentDefinition` 是新增 Agent 时唯一需要实现的类型。其字段可归为六组：

| 分组 | 字段 | 说明 |
| --- | --- | --- |
| 标识 | `id`、`name`、`registryId` | `id` 是 `HarnessId`；`registryId` 是 ACP Registry 中的条目名，用于版本跟随与诊断 |
| 协议 | `protocol`、`preferred`、`folderConfigOff` | 缺省协议是 ACP（`protocolOf` 在未声明时返回 `'acp'`）；`preferred` 声明旁路接口及其 `checked` 版本范围 |
| 启动 | `launch`、`env`、`addedEnv`、`requiresNode`、`requiresUv` | 四种启动方式，见下文 |
| 检测与安装 | `install`、`installs`、`cli`、`configVariable`、`configFlag` | 安装提示、厂商安装路线、用户 CLI、配置目录隔离 |
| 能力 | `reportsAccount`、`mcpConfig`、`mcpServersByName`、`toolGateway`、`defersMcpTools`、`readsContext`、`contextEstimates`、`pageSignIns`、`keySignIn`、`terminalSignIn`、`sharesSignIn`、`limitsReason`、`movedAccounts`、`modelNotes` | 决定界面、MCP 装配、上下文估算与登录流程 |
| 版本边界 | `launch.minimum`、`launch.updates`、`installs.archive.minimum`、`preferred.checked` | 只写“边界”，不写具体可选版本清单 |

`LaunchKind` 有四种形态，对应完全不同的安装与运行路径：

| `launch.kind` | 关键字段 | 运行方式 | 典型例子 |
| --- | --- | --- | --- |
| `package` | `package`、`perSession`、`library`、`fromVendor`、`minimum`、`updates`、`args`、`env`、`command`、`installedAt` | 安装到数据目录后 `node <entry>`；`library` 则由驱动直接加载入口模块，不另起进程 | Claude Code（library）、Cline、DeepSeek Harness |
| `binary` | `command`、`args`、`perSession`、`sessionFlag`、`sessionArgs` | 直接运行用户程序，或经会话路由按会话隔离 | Codex、OpenCode、Pi、ZCode |
| `uvx` | `package`、`args`、`minimum` | `uvx <package>==<version> <args>`，首次使用安装 | Python 系 Agent |
| `node-script` | `script` | 用 Electron 自带 Node.js 运行，不需要机器上装 Node | Kettu 自带脚本 |

检测结果 `Detection` 只有四种状态：`available`、`not-installed`、`node-missing`、`node-outdated`。`available` 时携带 `spec`（真正要执行的命令行）、`adapter`（npm 安装计划）、`cli`（采用的用户 CLI）、`release`（版本跟随安装的归档或 uvx 版本）与 `unused`（找到了但不能用的用户程序及原因）。这套结构让界面可以同时解释“为什么没跑起来”和“跑起来的是谁”。

启动规格 `LaunchSpec` 是检测的产物，包含 `command`、`args`、`env`、`shell`、`display`（给人看的命令行）、可选的 `program`（会话路由背后的真实程序）、`cli` 与 `version`。`displayCommand` 负责展示，`packageSpec` / `librarySpec` / `installedSpec` 负责构造，三者都不启动进程。

**本节来源**
- [catalog.ts:80-200](file://src/agent-host/catalog.ts#L80-L200)
- [catalog.ts:200-420](file://src/agent-host/catalog.ts#L200-L420)
- [catalog.ts:420-599](file://src/agent-host/catalog.ts#L420-L599)

### 驱动契约（driver.ts）

`AgentDriver` 是 `ProcessDriver | HostedDriver` 的联合：

| 成员 | 进程驱动 | 宿主内驱动 |
| --- | --- | --- |
| `kind` | `'process'` | `'hosted'` |
| 连接入口 | `connect(transport, context)`，`transport` 为 `StdioTransport` 或测试用的 `MessageTransport` | `connect(context)`，上下文含 `spawn`、`currentCli`、`kettuDir`、`nodeRuntime`、`clineHostPath`、`claudeSettingsDir` 等 |
| 进程来源 | Kettu 为 Agent 启动的那一个进程 | 驱动自己在宿主内 `spawn`，每个会话一个进程也可以 |
| 进程收尾 | 由启动器与进程树负责 | `spawn` 会把子进程登记进该 Agent 的进程树 |
| 共同能力 | `reads`（`DirectReads`：`limits`、`context`、`contextEstimates`）、`restoreConfig`（升级已存选项而不启动 Agent） | 同左 |

`DirectReads` 的意义是：某些能力不必启动 Agent 就能回答。声明之后，宿主在 Agent 尚未启动时就能提供限额、上下文等读取，避免为了读一个数字而拉起整个进程。

`HostedSpawn` 的注释明确：调用它启动的进程，stdin/stdout/stderr 都被接管，stderr 同时进入 Agent 诊断；停止方式与 Agent 主进程一致——先 EOF，再收整个进程树；Agent 正在停止时调用会抛错。这是实现新宿主内驱动时必须遵守的生命周期契约。

**本节来源**
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)

### 协议到驱动的注册表（drivers.ts）

`DRIVERS` 把九种协议映射到九个驱动实例：

| `AgentProtocol` | 驱动常量 | 实现位置 |
| --- | --- | --- |
| `acp` | `ACP_DRIVER` | `src/agent-host/acp/driver.ts` |
| `acp-folders` | `ACP_FOLDERS_DRIVER` | `src/agent-host/acp/driver.ts` |
| `claude-sdk` | `CLAUDE_SDK_DRIVER` | `src/agent-host/claude/driver.ts` |
| `cline-sdk` | `CLINE_SDK_DRIVER` | `src/agent-host/cline/driver.ts` |
| `codex-app-server` | `CODEX_DRIVER` | `src/agent-host/codex/driver.ts` |
| `dsh-sdk` | `DSH_DRIVER` | `src/agent-host/dsh/driver.ts` |
| `opencode-server` | `OPENCODE_SERVER_DRIVER` | `src/agent-host/opencode/driver.ts` |
| `pi-rpc` | `PI_DRIVER` | `src/agent-host/pi/driver.ts` |
| `zcode-cli` | `ZCODE_DRIVER` | `src/agent-host/zcode/driver.ts` |

`drivers.ts` 还提供三个纯函数，把“用哪个协议”这件事集中到一处：

- `preferredProtocol(def, version, rule, failed)`：判断首选接口这次能不能用。
- `protocolFor(def, overrides, chosen)`：优先级为“显式选择 → 测试覆盖 → 定义声明 → 缺省 ACP”。
- `driverOf(def, overrides, chosen)`：按协议取驱动，支持测试替换。

`DriverOverrides` 让测试可以把某个 Agent 的协议临时换成假 ACP Agent，或替换某个协议驱动，而不改动生产代码。

**本节来源**
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [catalog.ts:200-260](file://src/agent-host/catalog.ts#L200-L260)

### 注册表读取与安全约束（registry.ts）

`registry.ts` 从 ACP Registry 的公开地址读取清单，并把“清单里写什么”收缩成“Kettu 愿意接受什么”：

| 约束 | 实现方式 | 目的 |
| --- | --- | --- |
| 只接受允许字段 | `listingEntries` 只保留每个 Agent 的 `id`、`version` 与 `distribution` 的 `npx`/`uvx`/`binary` 允许子字段 | 落盘缓存不含未知数据，减少攻击面 |
| 体积上限 | 常量上限 4 MB，清单本体不足 100 KB | 防止异常响应 |
| 稳定版本号 | 版本必须是纯 `x.y.z`（`STABLE_VERSION`） | 版本会进入目录名与命令行，不允许范围、标签或预发布 |
| HTTPS | 归档地址必须是 `https:` | 下载通道不可降级 |
| SHA-256 | 提供哈希时必须是 64 位十六进制；安装时校验 | 归档完整性 |
| 包名归一 | uvx 包名按 PyPI 规则归一（`minion_code` 与 `minion-code` 等价） | 避免注册表写法差异导致误判 |
| 归档键 | `archiveKey(platform, arch)` 生成诸如 `darwin-aarch64` 的键 | 与注册表的分平台条目对齐 |

`followsRegistry(def)` 决定一个 Agent 的版本是否跟随注册表：`uvx` 总是跟随；`package` 只要不是“厂商自有包”就跟随；`binary` 只有在声明了非厂商归档时才跟随。这解释了为什么同样声明了 `registryId`，Codex 并不会被 Kettu 按注册表版本安装——它没有归档路线。

`registryRelease` 在拒绝时返回英文原因字符串（例如注册表未列出该 id、没有纯版本号、包名不符、没有该平台归档、归档不是 HTTPS、缺少 SHA-256、归档中没有指定程序）。这些字符串是诊断面板与排查时的第一手线索。

哈希策略需要精确理解：**提供哈希时必须合法并校验；未提供哈希时，只有显式的非严格读取（`unhashed`）才放行**，而归档安装会把实测哈希记录下来并给出告警。

**本节来源**
- [registry.ts:1-200](file://src/agent-host/registry.ts#L1-L200)
- [binary-install.ts:100-120](file://src/agent-host/binary-install.ts#L100-L120)
- [archive-install.ts:1-60](file://src/agent-host/archive-install.ts#L1-L60)

### 兼容性清单（harness-manifest.ts）

清单由下载服务的 Ed25519 签名，接受 `current` 与 `next` 两把公钥（来自 `update-keys.json`），因此换钥不会让旧客户端立刻失效。清单结构是“每个 harness 一组规则，按 Kettu 版本命中第一条”：

| 规则字段 | 语义 | 对启动的影响 |
| --- | --- | --- |
| `kettu` | 该规则适用的 Kettu 版本范围 | `ruleFor` 取第一条满足者 |
| `supported` | 可工作的 harness 版本范围 | `usable` 为假时不会被优先选中 |
| `recommended` | 推荐版本 | 目标版本的第一优先级 |
| `broken` | 明确损坏的版本或范围 | 选中时跳过；已安装版本也只有在“就是目标版本”时才跑 |
| `fallback` | 首选接口不可用的版本范围 | `heldBack` 为真时禁用旁路接口，回退到定义协议 |
| `preferred` | 超出目录 `checked` 范围但仍可用旁路接口的版本 | `letThrough` 为真时放行 |
| `sha256` | 按 `<platform>-<arch>` 的归档哈希 | 厂商归档需要它才能安全下载 |

解析是严格的：字段类型不对、范围不合法、哈希不是 64 位十六进制，都会让**整条规则**作废；而某个 harness 只要有任意一条规则读不出来，这个 harness 会被整体丢弃，避免“部分生效”的半可信状态。清单只包含版本、范围与哈希，**它不知道一个 harness 从哪里来、叫什么名字**——这些仍然在目录里。

获取清单时使用超时、禁止重定向、可带 `User-Agent`，并有响应体上限。

**本节来源**
- [harness-manifest.ts:1-200](file://src/agent-host/harness-manifest.ts#L1-L200)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)
- [update-keys.json](file://src/main/update-keys.json)

### 版本选择与内置版本（harness-versions.ts 与 harness-versions.json）

`harness-versions.json` 由发布流程生成，`parseBundled` 从中读出三块：注册表清单快照、Kettu 自己维护的版本（`kettu`）、以及签名的兼容性清单信封。`BUNDLED` 在模块加载时计算一次，作为离线与首次启动的兜底。

版本目标的优先级由 `targetRelease` 决定，顺序是：**清单推荐 → 注册表列表 → 内置版本**。每一步都有约束：

- 清单推荐只在“`usable` 为真、且目录接受该版本”时成立；
- 注册表列表必须通过 `registryRelease` 的安全校验，并落在目录范围内；
- 厂商包（`fromVendor`）的接受范围是 `updates` 指定的 npm 范围；
- 不跟随注册表的 harness，最早版本取目录声明的最小版本，否则取内置版本；
- 候选里如果某个版本被标为损坏，会先跳过它，只有在没有别的候选时才退回。

`VersionChoice` 表达了“一次启动实际会跑哪个已安装版本”：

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

**本节来源**
- [harness-versions.ts:1-200](file://src/agent-host/harness-versions.ts#L1-L200)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [harness-versions.json](file://src/agent-host/harness-versions.json)

### 安装器分工

五个安装相关模块各管一段，边界清晰：

| 模块 | 负责什么 | 关键约束 |
| --- | --- | --- |
| `adapter-install.ts` | 把 npm 包安装到 `<userData>/agents/<agentId>/<version>/node_modules/<package>`，一次版本一次安装 | 使用固定的 npm 参数表：`install --omit=dev --ignore-scripts --no-audit --no-fund --no-update-notifier --loglevel=http`，**不执行包的 install script**；`--omit=optional` 用于不要自带 CLI 的安装 |
| `binary-install.ts` | 按厂商路线安装程序：Homebrew、安装脚本、WinGet、npm 全局，或注册表归档 | 命令行中每个词都来自目录，用户输入不进入命令；脚本路线用 `curl -fsSL ... \| bash`，bash 带 `pipefail`，sh 先下载成功再执行 |
| `archive-install.ts` | 下载注册表/厂商归档，校验 SHA-256，解压出指定程序，最后才写安装记录 | 先写临时目录再改名，版本目录要么完整要么不存在；支持 zip、tar.gz、tar.bz2 与裸可执行文件；程序路径不得逃逸出安装目录 |
| `uvx-install.ts` | 记录用户更新到的 uvx 版本 | 只接受纯 `x.y.z`；先写临时文件再原子改名；`uvxFetchArgs` 用 `--from <pkg>==<version> python --version` 预取版本，取不到就不记录 |
| `installed-cli.ts` | 探测用户本机已有的 CLI，解析成可直接启动的文件，读取版本并与最低版本比较 | Windows `.cmd`/`.bat` shim 最多展开 3 层；带自定义 `set` 赋值的 wrapper 不拆解；解析结果必须无需 shell 即可启动 |

`adapter-install.ts` 的安装身份来自 `installed.json` 而不是目录名，因此**同一个版本可以有两份安装**（例如是否带 CLI）；`listInstalled` 会读完全部目录、过滤临时目录后按版本与安装时间排序。删除使用带重试的递归删除，以应对 Windows 上杀毒软件或 npm 子进程短暂占用文件。

`installed-cli.ts` 的 `AdapterCli` 描述了“用户自己的 CLI 如何被复用”：命令名、可选的环境变量、厂商安装位置、是否精确锁定版本、如何解析成可运行文件、最低版本。`pinsVersion` 为真时（SDK 型），SDK 安装的版本会钉住 CLI 的最低版本；为假时（程序自身），只按 `oldest` 判断。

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
        Thread["thread.ts<br/>AgentId / HarnessId / ThreadEntry"]
        HostMethods["agent-host.ts<br/>HOST_METHODS / HostEvent"]
        ProviderTypes["agents.ts / agent-providers.ts"]
        SettingsTypes["settings.ts<br/>CONFIG_VARIABLES"]
    end
    subgraph Renderer["渲染层 src/renderer"]
        UI["会话与设置界面"]
    end
    subgraph Main["主进程 src/main"]
        UtilityHost["UtilityHost 监管"]
    end
    subgraph AgentHost["Agent 宿主 src/agent-host"]
        Catalog["catalog.ts<br/>定义注册表"]
        AgentModules["agents/*.ts<br/>每个 Agent 一个模块"]
        DriverRegistry["drivers.ts<br/>协议到驱动"]
        DriverContract["driver.ts<br/>AgentDriver 契约"]
        DriverImpls["acp / claude / cline / codex / dsh / opencode / pi / zcode"]
        VersionPolicy["registry.ts / harness-manifest.ts / harness-versions.ts"]
        Installers["adapter-install / binary-install / archive-install / uvx-install / installed-cli"]
    end
    UI --> HostMethods
    UI --> Thread
    UtilityHost --> AgentHost
    AgentModules --> Catalog
    Catalog --> Installers
    Catalog --> VersionPolicy
    DriverRegistry --> Catalog
    DriverImpls --> DriverRegistry
    DriverContract --> DriverImpls
```

**图表来源**
- [catalog.ts:1-90](file://src/agent-host/catalog.ts#L1-L90)
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [agent-host.ts](file://src/shared/agent-host.ts)
- [thread.ts](file://src/shared/thread.ts)

架构的关键在于一条单向依赖：渲染层只认识 `src/shared` 的契约（`HOST_METHODS`/`HostEvent` 与 `ThreadEntry`/`SessionView`），永远不认识某个具体协议；宿主内部可以任意拆分协议实现，只要它们最终产出同一套事件与线程条目。

## 详细组件分析

### 新增一个 Agent（可执行步骤）

#### 步骤 1：在 `src/agent-host/agents/` 新增定义模块

选择与你的 Agent 最接近的既有模块作为模板，而不是从零写：

| 模板 | 适用情形 | 关键点 |
| --- | --- | --- |
| [claude-code.ts](file://src/agent-host/agents/claude-code.ts) | 厂商以 SDK 形式提供、由宿主直接加载 | `launch.library`、`fromVendor`、`updates` 的 `~0.x` 范围、`installs` 的脚本/brew/winget/npm 路线、`configVariable`、`mcpConfig` |
| [codex.ts](file://src/agent-host/agents/codex.ts) | 只运行用户自己的二进制 | `launch.kind: 'binary'`、`protocol: 'codex-app-server'`、`installs` 只负责帮用户安装、`configVariable` |
| [opencode.ts](file://src/agent-host/agents/opencode.ts) | 二进制 + 旁路 server 接口 | `preferred.checked`、`mcpServersByName`、`mcpConfig` |
| [pi.ts](file://src/agent-host/agents/pi.ts) | 二进制 + RPC 模式 + npm 安装路线 | `AdapterCli.oldest`、`ignoreScripts`、`defersMcpTools` |
| [cline.ts](file://src/agent-host/agents/cline.ts) | npm 包 + 旁路 SDK 接口 | `perSession` 需求、`requiresNode`、`env` 关闭自更新 |
| [deepseek.ts](file://src/agent-host/agents/deepseek.ts) | 厂商自有包、无注册表版本 | `fromVendor`、`updates`、`requiresNode`、`configVariable` |
| [zcode.ts](file://src/agent-host/agents/zcode.ts) | 二进制 + 宿主驱动 + 页面登录 | `pageSignIns`、`sharesSignIn`、`limitsReason` |

填写要点：

1. **`id` 使用小写短横线形式**。兼容性清单的 harness 键有正则约束（小写字母数字开头，仅含小写字母、数字与 `-`，最长 64），不符合的 id 即使出现在清单里也会被忽略。
2. **`registryId` 是注册表条目名，不是包名**。只有当 `followsRegistry(def)` 为真时它才影响版本；纯用户 CLI 型 Agent 仍然应该填一个对齐的 `registryId` 以便诊断与未来扩展。
3. **版本边界只写边界**：`package.updates` 写 npm 范围，`minimum` 写最早可运行版本，`archive.minimum` 写归档最早版本，`preferred.checked` 写旁路接口已验证的范围。不要在定义里枚举具体版本。
4. **`install.hint` 是 `HostKey`**，类型来自 [i18n.ts](file://src/agent-host/i18n.ts)；新 key 必须加入词典，否则类型检查失败。`install.url` 是安装窗口的落点，`guide` 是厂商文档页。
5. **`cli` 描述用户本机程序**：`pinsVersion: false` 用于“程序本身”型（Pi、Codex），`true` 用于“SDK 钉 CLI”型。`oldest` 或 `minimum` 至少给一个可判定的下限。
6. **配置隔离**：`configVariable` 用于通过环境变量移动配置目录（Claude Code、Codex、DeepSeek、ZCode）；`configFlag` 用于只能用命令行参数移动目录的 harness。`carriesAgents(def)` 只要二者有其一就为真，意味着该 harness 可以承载多个实例，每个实例有自己的配置目录。
7. **MCP 相关能力**按协议实际情况声明：`mcpConfig.project` 指向项目级配置文件；`mcpServersByName` 表示按目录保留服务器；`toolGateway` 表示工具数量有预算、需要网关；`defersMcpTools` 表示工具按需声明。
8. **`reportsAccount` / `pageSignIns` / `keySignIn` / `limitsReason`** 决定登录与账号界面；不确定时宁可不声明，避免误导。

#### 步骤 2：在 `catalog.ts` 注册

需要做三件事：导入模块、加入再导出列表、加入 `buildCatalog` 的数组。数组顺序就是目录顺序，通常把新 Agent 放在同协议、同类型 Agent 附近；`fakeAgent` 永远最后追加。

同时核对公共类型：

- `id` 必须是 [thread.ts](file://src/shared/thread.ts) 中 `HarnessId`/`AgentId` 认可的值。代码用 `harnessOf(agent.id)` 把“新增实例”映射回其 harness 定义，`configFolders` 正是靠这一步为每个实例分配配置目录。
- 若该 Agent 走 API Key 登录，需要在 [agents.ts](file://src/shared/agents.ts) 与 [agent-providers.ts](file://src/shared/agent-providers.ts) 中补上对应的公共类型与 provider 描述；这两处是渲染层与宿主共同遵守的契约，不能只改宿主。
- 若需要新的配置目录变量，在 [settings.ts](file://src/shared/settings.ts) 的 `CONFIG_VARIABLES` 中登记，再在定义里引用。

#### 步骤 3：选择或新增驱动

| 情况 | 动作 |
| --- | --- |
| 复用现有协议（绝大多数） | 只设置 `protocol`（或依赖缺省 ACP），必要时设置 `preferred`，不碰驱动代码 |
| 需要协议变体（如按目录关闭配置） | 使用 `acp-folders` 与 `folderConfigOff`，仍不需要新驱动 |
| 协议不同 | 进入本页“新增协议驱动”一节 |

#### 步骤 4：在 `tools/harness-checks/` 增加检查脚本

`tools/harness-checks` 目前有 18 个文件，既有按 Agent 的检查（`acp.mjs`、`claude-code.mjs`、`deepseek.mjs`、`kettu.mjs`），也有按协议字段/schema 的检查（`claude-fields.mjs`、`codex-schema.mjs`），以及按旁路接口的检查（`opencode-server.mjs`、`cline-sdk.mjs`）。新增时：

1. 新建 `<id>.mjs`，复用 [common.mjs](file://tools/harness-checks/common.mjs) 的公共步骤与超时处理，结果交给 [report.mjs](file://tools/harness-checks/report.mjs) 汇总。
2. 在 [check.mjs](file://tools/harness-checks/check.mjs) 中接入新检查，使其进入统一入口。
3. 在 `.github/workflows/harness-checks.yml` 中加入执行任务，保证 CI 覆盖。
4. 按 [README.md](file://tools/harness-checks/README.md) 的步骤表定义每一步编号与断言，并**显式声明“未登录时停在哪一步”**。建议把步骤固定为：启动与版本握手 → 初始化 → 认证可用性 → 新建会话 → 发送一次最小回合 → 流式结束 → 取消/中断 → 退出。这样“未登录”会稳定停在认证步骤，而不是随机失败在后续步骤，便于区分环境问题与协议问题。
5. 检查脚本必须使用与目录/清单相同的版本边界，**只检查范围内的版本**；越界版本应由清单的放行/回退规则决定，而不是脚本自行放宽。

#### 步骤 5：更新版本兼容策略

- 目录中只维护边界（`minimum`、`updates`、`checked`）。
- 具体可选版本与推荐版本由签名清单决定；清单不能手改 JSON 后直接使用，必须走签名发布流程，公钥集合见 [update-keys.json](file://src/main/update-keys.json)。
- 内置兜底数据由 [update-versions.mjs](file://tools/harnesses/update-versions.mjs) 生成到 [harness-versions.json](file://src/agent-host/harness-versions.json)，它同时读取注册表与清单；新 Agent 接入后要重新生成，确保离线首启也有可用版本。
- 若提供归档路线，清单中的 `sha256` 必须按 `archiveKey` 的平台键填写；厂商归档在版本变化时需要清单给出新哈希，否则只能停留在已验证版本。

#### 步骤 6：同步设置页、详情页与登录/升级入口

| 界面位置 | 文件 | 需要确认的内容 |
| --- | --- | --- |
| Agent 详情 | [agent-details.ts](file://src/agent-host/agent-details.ts) | 名称、协议、启动命令、检测状态、安装路线、能力标签是否完整显示 |
| API Key / 登录 | [api-key.ts](file://src/agent-host/api-key.ts) | 若声明了 `keySignIn`，需要能展示并保存对应变量；若声明 `pageSignIns`，需要能打开对应页面 |
| 升级提示 | [agent-updates.ts](file://src/agent-host/agent-updates.ts) | 版本检查、可升级范围与自更新命令 |
| 升级提示（共享类型） | [agent-update-offer.ts](file://src/shared/agent-update-offer.ts) | 渲染层与宿主对“是否提供升级、升级到哪”的理解一致 |

#### 步骤 7：补测试

当前仓库的测试放在源码旁（例如 [agents.test.ts](file://src/agent-host/agents.test.ts) 做目录快照、[harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts) 做清单解析、[process-tree.test.ts](file://src/agent-host/process-tree.test.ts) 做进程树）。**`tools/` 目录禁止新增测试**，测试必须放在允许的 core 边界目录。至少补：

- 目录快照：新 Agent 出现在 `buildCatalog` 的期望位置，字段符合预期。
- 安装参数构造：npm 路线仍使用固定参数表，归档路线的程序路径不可逃逸。
- 版本比较与排序：`orderInstalls` 在“目标未装、上次运行可用、失败版本被排除”等组合下的顺序。
- 失败重试：安装目录清理、归档下载失败、临时目录残留的处理。

**本节来源**
- [catalog.ts:60-200](file://src/agent-host/catalog.ts#L60-L200)
- [catalog.ts:200-599](file://src/agent-host/catalog.ts#L200-L599)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [codex.ts:1-56](file://src/agent-host/agents/codex.ts#L1-L56)
- [opencode.ts:1-38](file://src/agent-host/agents/opencode.ts#L1-L38)
- [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)
- [cline.ts:1-21](file://src/agent-host/agents/cline.ts#L1-L21)
- [deepseek.ts:1-28](file://src/agent-host/agents/deepseek.ts#L1-L28)
- [zcode.ts:1-28](file://src/agent-host/agents/zcode.ts#L1-L28)
- [README.md](file://tools/harness-checks/README.md)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)

### 新增协议驱动（AgentDriver）

#### 需要实现的统一能力

一个完整驱动必须覆盖下列行为，且每一项都要落到 `AgentConnection` 与其回调上，而不是散落在 UI：

| 能力 | 驱动侧职责 | 宿主侧消费点 |
| --- | --- | --- |
| 初始化/握手 | 建立传输、交换版本与能力、上报账号 | `DriverContext.hooks` |
| 开始回合 | 把用户输入与上下文转成协议请求 | 会话状态与线程条目 |
| 流式更新 | 增量文本、思考、计划、工具参数 | [session-updates.ts](file://src/agent-host/session-updates.ts) 汇总后进入线程 |
| 工具调用与结果 | 调用开始、参数、结果、失败 | 工具状态与条目 |
| 权限请求与回答 | 请求审批、接收允许/拒绝/总是允许 | 审批条目 |
| 问题卡片 | 结构化提问与回答关联 | 问题条目与回答 |
| 取消/中断 | 中断当前回合并收敛未完成条目 | 会话状态 |
| 退出原因 | 正常退出、崩溃、被停止、协议错误 | [exit-reason.ts](file://src/agent-host/exit-reason.ts) |
| 错误映射 | 把协议错误归一为 Kettu 错误码与可读文案 | [errors.ts](file://src/agent-host/errors.ts) |

现有实现可以在添加新驱动时作为参照：ACPI 的权限与问题处理（`elicitation.ts`、`question-answers.ts`）、可中断等待（`interruptible-wait.ts`）、会话更新汇总（`session-updates.ts`）、退出原因（`exit-reason.ts`）。这些模块存在且已用于既有驱动，新驱动应复用而不是另起一套。

#### 实现与注册顺序

1. 新建 `src/agent-host/<protocol>/driver.ts`，导出 `const X_DRIVER: ProcessDriver | HostedDriver`。选择依据：协议是“一个进程的标准输入输出”就用进程驱动；协议需要每会话单独起 CLI、或本身就是 SDK，就用宿主驱动并只通过上下文里的 `spawn` 起进程。
2. 在 `catalog.ts` 的 `AgentProtocol` 联合类型中加入新协议名。
3. 在 `drivers.ts` 的 `DRIVERS` 中登记。由于类型是 `Record<AgentProtocol, AgentDriver>`，漏登记会直接编译失败。
4. 若新协议需要新的渲染层可见事件，**先改共享契约**：在 [agent-host.ts](file://src/shared/agent-host.ts) 的 `HOST_METHODS`/`HostEvent` 与 [thread.ts](file://src/shared/thread.ts) 的 `ThreadEntry`/`SessionView` 中定义，再在驱动中产出，最后在渲染层消费。顺序反过来会造成“驱动能发、界面不认识”的静默丢弃。
5. 渲染层不得出现任何协议分支。判断标准很简单：在 `src/renderer` 中搜索协议名或驱动名，应当没有命中；渲染层只允许依赖共享契约。
6. 为协议写 harness 检查（同上一节），并在 `tools/fake-agent` 的假 Agent 场景里验证启动、流式、取消、退出。

#### 线程模型映射表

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

#### 进程与生命周期

- **监管**：agent-host 由主进程的 UtilityHost 托管，渲染层通过 `HOST_METHODS` 发起调用、通过 `HostEvent` 接收状态。驱动不直接与渲染层通信。
- **就绪超时**：就绪等待有 20 秒上限。超时按启动失败处理，应记录该版本为失败版本，使下一次启动不再选择它，并按策略回退到定义协议或上一个可用版本。
- **崩溃退避**：连续崩溃需要退避重启，避免“崩溃—立刻重启—再崩溃”的忙循环；退避期间界面应保留可诊断的退出原因。
- **停止与清理**：停止顺序是先让进程正常退出，再清理整个进程树；宿主内驱动的 `spawn` 也必须把子进程登记进进程树，否则空闲停止、重启、退出时会出现孤儿进程。相关实现集中在 [process-tree.ts](file://src/agent-host/process-tree.ts)、[agent-process.ts](file://src/agent-host/agent-process.ts) 与 [start.ts](file://src/agent-host/start.ts)。
- **用假 Agent 验证**：`tools/fake-agent` 提供可控场景。`FAKE_AGENT_SPAWN_CHILD` 用来验证“子进程是否被一并清理”；`FAKE_AGENT_IGNORE_SIGTERM` 用来验证“忽略 SIGTERM 时是否升级终止并清理进程树”。新驱动至少要在这两个场景下通过，再补一个“正常退出”的场景。

#### 首选接口（旁路接口）的启用规则

首选接口指 harness 自带的、比通用协议更直接的接口，例如 OpenCode 的 server 与 Cline 的 SDK。启用条件在 `preferredProtocol` 中写得很明确：

```mermaid
sequenceDiagram
    participant Start as "启动流程 start.ts"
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
- [drivers.ts:45-70](file://src/agent-host/drivers.ts#L45-L70)
- [harness-manifest.ts:201-216](file://src/agent-host/harness-manifest.ts#L201-L216)
- [harness-versions.ts:1-20](file://src/agent-host/harness-versions.ts#L1-L20)

具体判定有四道闸门：

1. 定义里必须声明 `preferred`，否则永远用定义协议。
2. 版本必须已知；**探测不到版本时不会启用首选接口**，因为无法判断接口是否兼容。
3. 版本必须落在 `preferred.checked` 范围内，**或被签名清单的 `preferred` 范围放行**。
4. 版本不得被清单的 `fallback` 回退，也不得是“上次在此版本上启动失败的版本”。

这解释了为什么“超出 `checked` 范围只能由签名清单放行”：`checked` 是编译进应用的信任边界，代表“我们在这个范围上验证过”；要让更新版本也能走旁路接口，必须由服务端用私钥签名的清单显式声明，客户端只验签、不自行放宽。若某个新版本确实坏了，清单用 `fallback` 把它赶回通用协议，而不是要求用户降级。

以两个现成例子说明落地方式：

- OpenCode：定义协议是 `acp`（启动参数 `acp`），`preferred` 指向 `opencode-server`，`checked` 为 `>=2.3.2 <3.0.0`。范围外、被回退或失败时，自动落回 ACP。
- Cline：启动参数固定带 `--acp`，`preferred` 指向 `cline-sdk`，`checked` 为 `>=3.0.74 <4.0.0`。它以 npm 包的 `perSession` 方式运行，并通过环境变量关闭 CLI 自更新，保证 Kettu 管理的版本不被外部改写。

新增旁路接口时的最小清单：实现驱动 → 在目录声明 `preferred`（`checked` 填你实际验证过的范围）→ 为通用协议与旁路接口各写一个 harness 检查 → 通过发布流程在签名清单中补 `preferred`/`fallback` → 确认失败路径确实回退。

**本节来源**
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [opencode.ts:1-38](file://src/agent-host/agents/opencode.ts#L1-L38)
- [cline.ts:1-21](file://src/agent-host/agents/cline.ts#L1-L21)
- [harness-manifest.ts:201-216](file://src/agent-host/harness-manifest.ts#L201-L216)
- [start.ts](file://src/agent-host/start.ts)
- [exit-reason.ts](file://src/agent-host/exit-reason.ts)
- [errors.ts](file://src/agent-host/errors.ts)
- [process-tree.ts](file://src/agent-host/process-tree.ts)
- [agent-process.ts](file://src/agent-host/agent-process.ts)
- [connection.ts](file://src/agent-host/connection.ts)

### MCP 与 Skills 扩展

#### MCP 服务器的发现、安装与连接

MCP（工具协议）与 ACP（Agent 客户端协议）是两件事：ACP 决定“会话怎么说话”，MCP 决定“Agent 能用哪些工具”。Kettu 中 MCP 的实现集中在 `src/agent-host/marketplace/`（发现、安装、连接，29 个文件）与 `src/agent-host/mcp-router/`（把服务器工具装配进会话，15 个文件），项目级配置与令牌、工具网关另有 [project-mcp.ts](file://src/agent-host/project-mcp.ts)、[external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)、[tool-gateway.ts](file://src/agent-host/tool-gateway.ts)。

配置分两级：

| 级别 | 落点 | 说明 |
| --- | --- | --- |
| 项目级 | 目录的 `mcpConfig.project` | Claude Code 是 `.mcp.json`；Codex 是 `.codex/config.toml`（并可用 `listCommand` 在会话内列出）；OpenCode 是 `opencode.json`；ZCode 是 `.zcode/config.json` |
| 全局/实例级 | `configVariable` / `configFlag` 指定的配置目录 | 由 `configFolders` 按 Agent 实例分配，新增实例天然与默认实例隔离 |

工具变更的审阅原则：服务器新增、删除或改变工具签名时，应当作为一次工具集变更被审阅后再进入会话，而不是在会话中途静默替换。对于工具数量有预算的 Agent（`toolGateway`），Kettu 只向它列出核心工具，其余通过网关按需调用；对于按需声明工具的 Agent（`defersMcpTools`），Kettu 可以列出全部工具，由 Agent 自己决定何时加载。实现新 Agent 时，这两个开关必须按协议真实能力设置，否则会出现“工具被截断但无法按需取回”或“工具重复声明”的问题。

#### Skills 的安装、检查与呈现

Skills 属于能力清单范畴，扩展点在插件/能力目录与呈现层，**不是**在 `AgentDefinition` 里新增一个“技能列表”字段。与本文相关的只有一个呈现开关：`contextEstimates`——声明后，上下文弹窗会展示可加载 Skills 与 MCP 工具定义的 token 估算。因此：

- 安装与检查沿用能力目录的既有流程，不通过 Agent 定义注入。
- 呈现由 `contextEstimates` 控制；不声明就不展示估算，避免给出不可靠的数字。
- Skills 通过工具暴露给模型时，其工具可见性仍受上文 `toolGateway` / `defersMcpTools` 约束。

不要把三者混用：ACP 是会话协议，MCP 是工具协议，Skills 是能力描述与呈现；三者分别对应“驱动”“MCP 路由”“能力目录”，扩展时改的是不同文件。

**本节来源**
- [catalog.ts:200-320](file://src/agent-host/catalog.ts#L200-L320)
- [claude-code.ts:1-40](file://src/agent-host/agents/claude-code.ts#L1-L40)
- [codex.ts:1-35](file://src/agent-host/agents/codex.ts#L1-L35)
- [opencode.ts:1-38](file://src/agent-host/agents/opencode.ts#L1-L38)
- [zcode.ts:1-28](file://src/agent-host/agents/zcode.ts#L1-L28)
- [project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [external-mcp-token.ts](file://src/agent-host/external-mcp-token.ts)
- [tool-gateway.ts](file://src/agent-host/tool-gateway.ts)

## 契约—实现—测试对照表

下表逐行给出扩展项的契约文件、实现文件与验证手段。表格中的“测试/校验”既包括单测与集成测试，也包括 `tools/fake-agent` 场景与 `tools/harness-checks` 的实际行为检查。

| 扩展项 | 契约文件（src/shared/*） | 实现文件（src/agent-host/*） | 测试/校验手段 |
| --- | --- | --- | --- |
| 新增 Agent | [thread.ts](file://src/shared/thread.ts)（`HarnessId`/`AgentId`）、[agents.ts](file://src/shared/agents.ts)、[agent-providers.ts](file://src/shared/agent-providers.ts)、[settings.ts](file://src/shared/settings.ts)（`CONFIG_VARIABLES`） | `agents/<id>.ts`、`catalog.ts`、`i18n.ts`、`agent-details.ts`、`api-key.ts` | [agents.test.ts](file://src/agent-host/agents.test.ts) 目录快照；`tools/harness-checks/<id>.mjs`；`fake-agent` 启动/退出场景；typecheck |
| 新增驱动 | [agent-host.ts](file://src/shared/agent-host.ts)（`HOST_METHODS`/`HostEvent`）、[thread.ts](file://src/shared/thread.ts)（`SessionView`/`ThreadEntry`） | `driver.ts`、`drivers.ts`、`<protocol>/driver.ts`、`connection.ts`、`errors.ts`、`exit-reason.ts` | 事件映射单测；`fake-agent` 的 `FAKE_AGENT_SPAWN_CHILD` / `FAKE_AGENT_IGNORE_SIGTERM` 场景；[kettu.mjs](file://tools/harness-checks/kettu.mjs) |
| 协议字段扩展 | [thread.ts](file://src/shared/thread.ts)、[agent-host.ts](file://src/shared/agent-host.ts) | 对应协议驱动、`session-updates.ts`、`replayed-content.ts` | 映射表逐行覆盖（含降级分支）；重放/恢复场景；渲染层无协议分支检查 |
| 安装与版本策略 | [agent-host.ts](file://src/shared/agent-host.ts)（安装方法类型） | `registry.ts`、`harness-manifest.ts`、`harness-versions.ts`、`harness-versions.json`、`adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts`、`installed-cli.ts`、`versions.ts` | [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)；安装参数构造单测；[update-versions.mjs](file://tools/harnesses/update-versions.mjs) 生成校验；harness-checks 版本边界检查 |
| 首选接口启用 | [thread.ts](file://src/shared/thread.ts)（两种接口产出同一线程模型） | `catalog.ts` 的 `preferred`、`drivers.ts` 的 `preferredProtocol`、`<protocol>/driver.ts` | [opencode-server.mjs](file://tools/harness-checks/opencode-server.mjs)、[cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)、[acp.mjs](file://tools/harness-checks/acp.mjs)；清单 `fallback`/`preferred` 单测；启动失败回退场景 |
| MCP 服务器接入 | [agent-host.ts](file://src/shared/agent-host.ts)（MCP 方法与事件） | `marketplace/`、`mcp-router/`、`project-mcp.ts`、`external-mcp-token.ts`、`tool-gateway.ts`、目录的 `mcpConfig`/`mcpServersByName` | 项目级配置读写测试；工具集变更审阅场景；工具预算（`toolGateway`）与会话装配验证 |
| 进程与生命周期 | [agent-host.ts](file://src/shared/agent-host.ts)（退出与错误事件） | `start.ts`、`agent-process.ts`、`process-tree.ts`、`errors.ts`、`exit-reason.ts` | [process-tree.test.ts](file://src/agent-host/process-tree.test.ts)；`fake-agent` 子进程清理与忽略 SIGTERM 场景；20 秒就绪超时与退避验证 |

**本节来源**
- [driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [harness-versions.ts:1-200](file://src/agent-host/harness-versions.ts#L1-L200)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [process-tree.test.ts](file://src/agent-host/process-tree.test.ts)

## 依赖分析

```mermaid
graph LR
    Shared["src/shared 契约"]
    Catalog["catalog.ts"]
    Agents["agents/*.ts"]
    Drivers["drivers.ts"]
    DriverContract["driver.ts"]
    Impl["协议实现目录"]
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
- [catalog.ts:1-90](file://src/agent-host/catalog.ts#L1-L90)
- [drivers.ts:1-25](file://src/agent-host/drivers.ts#L1-L25)
- [harness-versions.ts:1-20](file://src/agent-host/harness-versions.ts#L1-L20)
- [registry.ts:1-30](file://src/agent-host/registry.ts#L1-L30)
- [archive-install.ts:1-30](file://src/agent-host/archive-install.ts#L1-L30)

依赖方向上有三个值得注意的点：

1. **`catalog.ts` 依赖安装与版本实现，但不依赖任何协议驱动**。`drivers.ts` 反向依赖 `catalog.ts` 的 `protocolOf` 与类型。这条单向边是“定义与协议解耦”的物理保证；如果某天 `catalog.ts` 开始导入驱动，说明分层已经被破坏。
2. **`harness-versions.ts` 只以类型方式引用 `AgentDefinition`**（`VersionDef` 是 `Pick<...>`），运行时不依赖目录，因此可以独立测试。
3. **`archive-install.ts` 复用 `adapter-install.ts` 的安装记录与临时目录约定**，两者共享 `installed.json` 与 `.partial-` 前缀；改动其中之一时必须同时检查另一处，避免版本目录被误判为不完整。

**本节来源**
- [catalog.ts:1-90](file://src/agent-host/catalog.ts#L1-L90)
- [harness-versions.ts:1-60](file://src/agent-host/harness-versions.ts#L1-L60)
- [archive-install.ts:1-40](file://src/agent-host/archive-install.ts#L1-L40)
- [adapter-install.ts:1-40](file://src/agent-host/adapter-install.ts#L1-L40)

## 性能考量

- **一次版本一次安装**：npm 包按版本目录安装，`installed.json` 作为完成标记，启动时直接 `node <entry>`，不访问网络。避免在每次启动时做版本解析或安装判断。
- **不执行 install script**：固定的 npm 参数表包含 `--ignore-scripts`，既缩短安装时间，也避免第三方脚本在用户机器上执行；需要“不要自带 CLI”的安装时再加 `--omit=optional`。
- **库形态少一个进程**：`launch.library` 让 SDK 直接加载进宿主，省掉进程启动与 IPC 开销；代价是它与宿主同生共死，必须正确处理异常。
- **直读能力**：`reads`/`DirectReads` 让限额、上下文等读取不必等 Agent 启动完成，显著缩短界面首屏等待；`readsContext` 的注释也说明它支持“无需中断当前回合”读取上下文构成。
- **首选接口不查网络**：是否启用旁路接口只依赖已探测的版本与已加载的清单规则，不需要额外请求。
- **探测避免启动 GUI 程序**：桌面应用的二进制通过静态文件特征识别，不做试探性启动，避免误启动应用窗口。
- **归档解压器延迟加载**：解压模块在运行时动态导入，避免把多格式解压实现打进主包。
- **磁盘不无限增长**：`staleInstalls` 保留当前版本与一个可回退版本，其余删除；归档与 npm 安装都使用临时目录 + 原子改名，异常中断不会留下“半个版本”。
- **探测成本**：CLI 版本探测会真实执行 `--version`，属于启动期成本，应避免在高频路径重复调用；检测结果应在一次启动流程内复用。

**本节来源**
- [adapter-install.ts:1-60](file://src/agent-host/adapter-install.ts#L1-L60)
- [archive-install.ts:1-120](file://src/agent-host/archive-install.ts#L1-L120)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [catalog.ts:200-320](file://src/agent-host/catalog.ts#L200-L320)
- [installed-cli.ts:1-60](file://src/agent-host/installed-cli.ts#L1-L60)

## 故障排查

| 现象 | 可能原因 | 定位与处理 |
| --- | --- | --- |
| 新 Agent 不出现在目录 | 未加入 `buildCatalog` 数组；模块未导入；`fakeAgent` 只在测试注入 | 检查 `catalog.ts` 的导入、再导出与数组；确认不是只写了文件 |
| 设置页没有新增项，或类型报错 | `install.hint` 不是合法的 `HostKey`；`id` 不在 `HarnessId` 中 | 在 `i18n.ts` 补词条；核对 `thread.ts` 的 id 类型 |
| 一直显示未安装 | `installs` 路线为空；`cli.command` 与真实命令不符；`minimum` 过高 | 用详情页查看检测原因；对照 `installed-cli.ts` 的探测逻辑 |
| 用户已装 CLI 却不被复用 | 版本低于 `oldest`/`minimum`；包型 harness 的版本超出 `updates` 范围；被清单标为损坏 | 查看 `unused` 的原因；必要时调整目录边界或等清单更正 |
| 首选接口不生效 | 版本探测为 `null`；超出 `checked` 且清单未放行；被 `fallback` 回退；该版本上次启动失败 | 先确认版本探测结果，再核对清单规则与失败记录；不要靠放宽 `checked` 绕过 |
| 归档下载失败 | 地址不是 HTTPS；缺少该平台归档；提供的哈希不是 64 位十六进制 | 对照 `registryRelease` 的英文拒绝原因逐条排查 |
| 安装目录残留，版本被判为不存在 | 上次安装在临时目录中断；`installed.json` 缺失 | 清理 `.partial-` 目录；确认最终改名成功；Windows 上注意文件占用导致的删除重试 |
| 归档解压后找不到程序 | `cmd` 指向归档外，或平台路径大小写不符 | 检查 `programPath` 的逃逸防护与归档内容结构 |
| uvx 更新后仍跑旧版本 | 记录的版本不是纯 `x.y.z`；预取失败未写入 | 检查 `uvx.json` 与 `uvxFetchArgs` 的预取结果 |
| Windows 下 CLI 解析失败 | `.cmd` shim 超过 3 层；wrapper 含自定义 `set` 赋值 | 这是有意保守：改用真实入口或让厂商安装器写入标准 shim |
| 清单被拒绝 | 签名不通过；序列号低于本地；内容过长或不是 JSON；规则字段类型错误 | 以诊断中的原因为准；规则严格解析，任何一条坏了整组会被丢弃 |
| 会话卡在启动 | 20 秒就绪超时；子进程未清理导致端口/锁占用 | 查看退出原因；用 `FAKE_AGENT_IGNORE_SIGTERM` 场景回归进程树清理 |
| 界面出现“未知条目” | 协议事件未映射，或映射后字段超出契约 | 回到映射表逐行核对；先在 `thread.ts` 扩展字段，再改驱动 |
| harness 检查与目录结论矛盾 | 检查脚本使用的版本范围与目录/清单不一致 | 统一从目录边界与清单规则取值，避免脚本各写一套 |

**本节来源**
- [registry.ts:100-200](file://src/agent-host/registry.ts#L100-L200)
- [harness-manifest.ts:80-200](file://src/agent-host/harness-manifest.ts#L80-L200)
- [harness-versions.ts:201-344](file://src/agent-host/harness-versions.ts#L201-L344)
- [archive-install.ts:60-120](file://src/agent-host/archive-install.ts#L60-L120)
- [uvx-install.ts:1-53](file://src/agent-host/uvx-install.ts#L1-L53)
- [installed-cli.ts:100-160](file://src/agent-host/installed-cli.ts#L100-L160)
- [catalog.ts:420-599](file://src/agent-host/catalog.ts#L420-L599)

## 验收清单

- [ ] typecheck 通过，`AgentProtocol` 与 `DRIVERS` 一一对应，无遗漏协议。
- [ ] 新增 Agent 出现在目录中，顺序符合预期，详情页字段完整。
- [ ] 检测可区分四态（可用、未安装、缺 Node、Node 过旧），并对“找到了但不能用”的用户程序给出原因。
- [ ] 安装路线可用：npm 路线不带 install script；归档路线有哈希校验；uvx 版本可记录；用户已有 CLI 可被复用。
- [ ] 版本边界与签名清单一致：目录只写边界，推荐版本来自清单，内置版本由 `update-versions.mjs` 重新生成。
- [ ] harness-check 只检查范围内版本，且未登录路径停在与 README 步骤表一致的固定步骤。
- [ ] 首选接口在 `checked` 范围内启用；范围外仅由清单 `preferred` 放行；`fallback` 能回退；失败版本不再尝试。
- [ ] 崩溃与超时能恢复：20 秒就绪超时被记录为失败版本，崩溃有退避，进程树被完整清理。
- [ ] 线程模型无未映射字段：映射表逐行有对应实现，缺失字段按降级规则呈现而非丢弃整条记录。
- [ ] 渲染层无协议分支泄漏：`src/renderer` 不出现具体协议或驱动名，只依赖 `src/shared` 契约。
- [ ] `tools/fake-agent` 的 `FAKE_AGENT_SPAWN_CHILD` 与 `FAKE_AGENT_IGNORE_SIGTERM` 场景通过。
- [ ] 测试放在允许的 core 边界目录，`tools/` 下没有新增测试。
- [ ] 文档与 `AGENTS.md` 同步；说明中不出现已移除的远端 Host、Daemon 或终端/文件树能力。

**本节来源**
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [harness-manifest.ts:201-253](file://src/agent-host/harness-manifest.ts#L201-L253)
- [adapter-install.ts:20-45](file://src/agent-host/adapter-install.ts#L20-L45)
- [README.md](file://tools/harness-checks/README.md)

## 结论

在 Kettu 中扩展 Agent 与协议，本质上是在三层注册表上做“最小改动”：

- **定义层**：一个 `agents/<id>.ts` 加一次 `catalog.ts` 注册，同协议时不需要碰任何驱动代码。定义只声明边界（`minimum`、`updates`、`checked`）与能力，不枚举版本、不实现协议。
- **驱动层**：九种协议由 `DRIVERS` 一一对应，`Record<AgentProtocol, AgentDriver>` 提供编译期完整性检查。新增协议的核心工作不是“接上进程”，而是把协议事件完整映射到 `SessionView`、`ThreadEntry`、`TurnUsage`、审批与错误码，并在字段缺失时降级而不是丢弃。
- **策略层**：可安装版本由签名清单、注册表列表与内置版本共同决定；首选接口能否启用由 `checked` 范围与清单的 `preferred`/`fallback` 共同决定。超出编译期信任范围的能力只能由签名清单放行，这是该设计的安全底线。

把扩展工作按“契约 → 实现 → 测试”三段推进，并用 harness 检查与假 Agent 场景做行为回归，就能在不破坏既有 Agent 的前提下稳定接入新产品与新协议。

## 附录

### 附录 A：`AgentDefinition` 关键字段速查

| 字段 | 类型/取值 | 新增 Agent 时的建议 |
| --- | --- | --- |
| `id` | `HarnessId`，小写短横线 | 与清单 harness 键规则保持一致 |
| `name` | 展示名 | 与厂商产品名一致，避免带版本 |
| `registryId` | 注册表条目名 | 即使不跟随注册表也填对齐值 |
| `protocol` | `AgentProtocol` 之一 | 缺省为 `acp` |
| `preferred` | `{ protocol, checked }` | 只在真实验证过的范围上启用 |
| `launch` | `package` / `binary` / `uvx` / `node-script` | 按“谁真正执行”选择，不按“谁安装” |
| `requiresNode` / `requiresUv` | 版本范围 | 只在确有必要时声明，避免无谓阻断 |
| `env` / `addedEnv` | 环境变量 | `addedEnv` 用于新增实例与默认实例隔离 |
| `install` | `{ hint, url, notice?, guide? }` | `hint` 必须是已有 `HostKey` |
| `installs` | `BinaryInstalls` | 路线顺序遵循厂商推荐 |
| `cli` | `AdapterCli` | SDK 型用 `pinsVersion: true` |
| `configVariable` / `configFlag` | 配置目录迁移方式 | 决定能否承载多个实例 |
| `mcpConfig` | 项目级 MCP 配置文件 | 与协议真实读取的文件一致 |
| `mcpServersByName` / `toolGateway` / `defersMcpTools` | 布尔 | 与工具装配策略一致 |
| `readsContext` / `contextEstimates` | 布尔 | 影响上下文弹窗的展示 |
| `reportsAccount` / `pageSignIns` / `keySignIn` | 登录相关 | 不确定就不声明 |
| `limitsReason` / `movedAccounts` | 限额与账号迁移说明 | 只在有明确业务含义时使用 |
| `modelNotes` | 模型备注数组 | 用于工作流选型的排序与价格提示 |

**本节来源**
- [catalog.ts:80-320](file://src/agent-host/catalog.ts#L80-L320)
- [claude-code.ts:1-81](file://src/agent-host/agents/claude-code.ts#L1-L81)
- [pi.ts:1-34](file://src/agent-host/agents/pi.ts#L1-L34)

### 附录 B：扩展时的文件地图

| 任务 | 必改文件 | 选改/参考文件 |
| --- | --- | --- |
| 新增 Agent | `src/agent-host/agents/<id>.ts`、`src/agent-host/catalog.ts` | `src/agent-host/i18n.ts`、`src/shared/agents.ts`、`src/shared/agent-providers.ts`、`src/shared/settings.ts` |
| 新增驱动 | `src/agent-host/<protocol>/driver.ts`、`src/agent-host/drivers.ts`、`src/agent-host/catalog.ts`（协议枚举） | `src/agent-host/driver.ts`、`src/agent-host/connection.ts`、`src/shared/agent-host.ts`、`src/shared/thread.ts` |
| 协议字段扩展 | `src/shared/thread.ts`、`src/shared/agent-host.ts` | 对应驱动、`src/agent-host/session-updates.ts` |
| 版本与安装策略 | `src/agent-host/harness-versions.ts`、`src/agent-host/harness-manifest.ts`、`src/agent-host/registry.ts` | `tools/harnesses/update-versions.mjs`、`src/agent-host/harness-versions.json` |
| 安装实现 | `src/agent-host/adapter-install.ts`、`binary-install.ts`、`archive-install.ts`、`uvx-install.ts`、`installed-cli.ts` | `src/agent-host/versions.ts` |
| 界面同步 | `src/agent-host/agent-details.ts`、`api-key.ts`、`agent-updates.ts` | `src/shared/agent-update-offer.ts` |
| 行为校验 | `tools/harness-checks/<id>.mjs`、`tools/harness-checks/check.mjs` | `common.mjs`、`report.mjs`、`.github/workflows/harness-checks.yml` |

**本节来源**
- [catalog.ts:1-90](file://src/agent-host/catalog.ts#L1-L90)
- [drivers.ts:1-25](file://src/agent-host/drivers.ts#L1-L25)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [report.mjs](file://tools/harness-checks/report.mjs)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)