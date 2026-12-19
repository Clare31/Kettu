# tools 工程工具链

<cite>
**本文引用的文件**
- [main.ts](file://tools/fake-agent/main.ts)
- [agent.ts](file://tools/fake-agent/agent.ts)
- [v2.ts](file://tools/fake-agent/v2.ts)
- [scenarios.ts](file://tools/fake-agent/scenarios.ts)
- [content.ts](file://tools/fake-agent/content.ts)
- [artifacts.ts](file://tools/fake-agent/artifacts.ts)
- [browser.ts](file://tools/fake-agent/browser.ts)
- [side-question.ts](file://tools/fake-agent/side-question.ts)
- [titles.ts](file://tools/fake-agent/titles.ts)
- [turn.ts](file://tools/fake-agent/turn.ts)
- [options.ts](file://tools/fake-agent/options.ts)
- [package.json（fake-agent）](file://tools/fake-agent/package.json)
- [README.md（harness-checks）](file://tools/harness-checks/README.md)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [report.mjs](file://tools/harness-checks/report.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [hosted.mjs](file://tools/harness-checks/hosted.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [codex.mjs](file://tools/harness-checks/codex.mjs)
- [deepseek.mjs](file://tools/harness-checks/deepseek.mjs)
- [qoder-cn.mjs](file://tools/harness-checks/qoder-cn.mjs)
- [autohand.mjs](file://tools/harness-checks/autohand.mjs)
- [muse.mjs](file://tools/harness-checks/muse.mjs)
- [opencode-server.mjs](file://tools/harness-checks/opencode-server.mjs)
- [cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)
- [package.json（harness-checks）](file://tools/harness-checks/package.json)
- [eslint-plugin.mjs](file://tools/lint/eslint-plugin.mjs)
- [color-literals.mjs](file://tools/lint/color-literals.mjs)
- [css-colors.mjs](file://tools/lint/css-colors.mjs)
- [css-vars.mjs](file://tools/lint/css-vars.mjs)
- [contrast.mjs](file://tools/lint/contrast.mjs)
- [test-hygiene.mjs](file://tools/lint/test-hygiene.mjs)
- [package.json（lint）](file://tools/lint/package.json)
- [projects.mjs](file://tools/testing/projects.mjs)
- [integrity.ts](file://tools/build/integrity.ts)
- [page-runtime.ts](file://tools/build/page-runtime.ts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [pdfjs-data.ts](file://tools/build/pdfjs-data.ts)
- [third-party-notices.ts](file://tools/build/third-party-notices.ts)
- [package.json（build）](file://tools/build/package.json)
- [build.mjs（brand）](file://tools/brand/build.mjs)
- [dmg-layout.mjs](file://tools/brand/dmg-layout.mjs)
- [fox.mjs](file://tools/brand/fox.mjs)
- [core.mjs（contributors）](file://tools/contributors/core.mjs)
- [update-readme.mjs](file://tools/contributors/update-readme.mjs)
- [release-notes.mjs](file://tools/contributors/release-notes.mjs)
- [package.json（contributors）](file://tools/contributors/package.json)
- [update-prices.mjs](file://tools/usage/update-prices.mjs)
- [package.json（usage）](file://tools/usage/package.json)
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [package.json（harnesses）](file://tools/harnesses/package.json)
- [mac-signing.mjs](file://tools/workflow/mac-signing.mjs)
- [mac-stapler.mjs](file://tools/workflow/mac-stapler.mjs)
- [build-native-plugins-manifest.mjs](file://tools/workflow/build-native-plugins-manifest.mjs)
- [sign-native-plugin-mac.mjs](file://tools/workflow/sign-native-plugin-mac.mjs)
- [sign-update-files.mjs](file://tools/workflow/sign-update-files.mjs)
- [sync-cnb-release.mjs](file://tools/workflow/sync-cnb-release.mjs)
- [package.json（workflow）](file://tools/workflow/package.json)
- [package.json（install）](file://tools/install/package.json)
- [brand.ts](file://src/shared/brand.ts)
- [prices.json](file://src/agent-host/usage/prices.json)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [app-server.schema.json](file://src/agent-host/codex/app-server.schema.json)
- [tokens.css](file://src/renderer/src/styles/tokens.css)
- [electron.vite.config.ts](file://electron.vite.config.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [vitest.config.mts](file://vitest.config.mts)
- [ci.yml](file://.github/workflows/ci.yml)
- [harness-checks.yml](file://.github/workflows/harness-checks.yml)
- [release.yml](file://.github/workflows/release.yml)
- [contributors.yml](file://.github/workflows/contributors.yml)
- [cnb-mirror.yml](file://.github/workflows/cnb-mirror.yml)
</cite>

## 目录
1. [概述与阅读方式](#一概述与阅读方式)
2. [fake-agent：脚本化测试 Agent](#二fake-agent脚本化测试-agent)
3. [harness-checks：协议与版本兼容检查](#三harness-checks协议与版本兼容检查)
4. [lint 与测试卫生](#四lint-与测试卫生)
5. [build 构建插件](#五build-构建插件)
6. [brand / contributors / usage / harnesses / workflow / install](#六brand--contributors--usage--harnesses--workflow--install)
7. [工程化串联：脚本、触发方式与产物](#七工程化串联脚本触发方式与产物)
8. [排障清单](#八排障清单)
9. [结语](#九结语)

## 一、概述与阅读方式

`tools/` 是 Kettu 仓库里**不参与应用运行时、只服务于开发、测试、检查与发布**的一层工程代码。它不打包进最终应用，也不向用户暴露界面；它的消费者是开发者本机命令、Vitest 测试、ESLint、Vite 构建以及 GitHub Actions 工作流。

按职责可分成六组：

| 分组 | 目录 | 解决的问题 | 主要使用者 |
| --- | --- | --- | --- |
| 测试替身 | `tools/fake-agent/` | 在没有真实模型、没有真实账号的前提下，稳定复现 ACP 会话、审批、Artifacts、浏览器等交互 | 集成测试、手工联调 |
| 兼容性巡检 | `tools/harness-checks/` | 在 CI 中提前发现新版 Agent harness 的协议破坏 | `harness-checks.yml` |
| 代码卫生 | `tools/lint/`、`tools/testing/` | 颜色 token 纪律、Zustand selector 稳定性、测试分层纪律 | ESLint、CI、Vitest |
| 构建期插件 | `tools/build/` | SRI 完整性、Artifacts 页面运行时、Shiki 资源裁剪、PDF.js 资源、第三方许可证清单 | Vite / electron-builder 构建 |
| 内容与元数据生成 | `tools/brand/`、`tools/contributors/`、`tools/usage/`、`tools/harnesses/` | 图标与 DMG 版式、贡献者名单、模型价格快照、harness 版本清单 | 发布与文档维护 |
| 发布流水线 | `tools/workflow/` | macOS 签名与公证、原生插件清单与签名、更新文件签名、CNB 镜像同步 | `release.yml`、`cnb-mirror.yml` |

**范围声明（重要）**：本章只描述仓库当前实际保留的能力。仓库中已不存在终端、旧文件树、远端/远程 Host、Daemon、应用自动更新等功能，因此本章不描述它们；`tools/daemon/` 是**空目录**，不承载任何功能，也不设功能小节。本章也不会把这些工具说成线上服务——`tools/` 下所有脚本都在本机或 CI runner 上执行。

阅读建议：

- 只想知道“某条 CI 检查红了怎么修”，直接看[第八节排障清单](#八排障清单)。
- 想给界面补一个可复现的会话场景，从[第二节](#二fake-agent脚本化测试-agent)的“场景速查”入手。
- 想升级 Codex 或某个 harness，先读[第三节](#三harness-checks协议与版本兼容检查)的版本选取规则与 `codex-schema.mjs`。
- 想改构建产物（许可证、图标、价格表），读[第五、六节](#五build-构建插件)。

**小节源码**
- [README.md（harness-checks）:1-10](file://tools/harness-checks/README.md#L1-L10)
- [package.json（install）](file://tools/install/package.json)

## 二、fake-agent：脚本化测试 Agent

### 2.1 它是什么、为什么需要它

`tools/fake-agent/` 是一个**完全脚本化、从不调用模型**的 ACP Agent。它通过 stdio 说 ACP（Agent Client Protocol），因此 Kettu 的 Agent Host 会把它当成真实 Agent：同样的 `initialize`、`session/new`、`session/prompt`、权限请求、工具调用、`session/update` 流。区别只在于——回答不是模型生成的，而是由代码按场景“演”出来的。

这带来三个直接收益：

1. **确定性**：同一条 prompt 每次都产生同一串更新，适合断言。
2. **可离线**：不需要 API Key、不需要网络。
3. **可构造极端情况**：崩溃、超时、取消、忽略 SIGTERM、权限被拒、上下文用尽、超长 Markdown、Artifacts 写入失败等，都能稳定复现。

### 2.2 启动方式

入口是 `tools/fake-agent/main.ts`，有三种等价或近似的启动路径：

```sh
# 1) 直接用 Node 运行（仓库已安装依赖后）
node tools/fake-agent/main.ts

# 2) 用 Electron 内置的 Node 运行，验证“应用内 Node 版本”下的行为
ELECTRON_RUN_AS_NODE=1 node tools/fake-agent/main.ts

# 3) 只执行“登录”动作：写入登录标记后退出，不进入协议循环
node tools/fake-agent/main.ts --login

# 4) 单会话模式：模拟 pi-acp 0.0.34 的行为
node tools/fake-agent/main.ts --one-session
```

`main.ts` 的行为顺序是固定的：

1. 若 `argv` 含 `--login`：把 ISO 时间戳写入登录标记文件并打印 `Signed in to the fake agent. You can go back to Kettu.`，随后 `exit(0)`。
2. 若 `FAKE_AGENT_IGNORE_SIGTERM=1`：注册 SIGTERM 处理器，只往 stderr 打印“ignoring SIGTERM”，进程不退出。
3. 若 `FAKE_AGENT_SPAWN_CHILD` 为 `1` / `detached` / `nested`：派生测试用子进程（见 2.3）。
4. 依据 `FAKE_AGENT_PROTOCOL`（默认 `v1`）选择 v1、v2 或双栈路由。
5. 用 NDJSON 把 `process.stdout` / `process.stdin` 包装成流，交给 ACP endpoint 的 `connect`。
6. 连接关闭时：若 `FAKE_AGENT_IGNORE_EOF=1`，保持存活（用于测试“stdin 关闭但进程不该被误判为结束”）；否则正常退出。

stderr 上会先出现 `fake-agent: ready, pid <pid>`，这是判断“Agent 是否真的起来了”的第一手线索。

**小节源码**
- [main.ts:1-89](file://tools/fake-agent/main.ts#L1-L89)

### 2.3 进程树与 SIGTERM：三个环境变量到底在测什么

Kettu 需要保证“Agent 结束时，它派生的整棵进程树都被清理”，而真实 Agent（例如 Claude Code 的 CLI）会用到独立进程组、后台命令、孙进程等形态。fake-agent 用三个环境变量把这些问题变成可断言的对象：

| 环境变量 | 取值 | 行为 | 被验证的能力 |
| --- | --- | --- | --- |
| `FAKE_AGENT_IGNORE_SIGTERM` | `1` | Agent 自身忽略 SIGTERM，并让派生脚本也忽略 SIGTERM | 应用必须升级到更强的手段（进程组信号或强制结束），而不是“发一次 SIGTERM 就当成功” |
| `FAKE_AGENT_SPAWN_CHILD` | `1` | 在**同一进程组**里派生一个 `setInterval` 子进程，`stdio: 'ignore'`，并带 `ELECTRON_RUN_AS_NODE=1` | 普通子进程清理 |
| `FAKE_AGENT_SPAWN_CHILD` | `detached` | 子进程放进**自己的进程组**并 `unref()` | 模拟 Claude Code “每条命令一个进程组”的形态，验证按进程组清理 |
| `FAKE_AGENT_SPAWN_CHILD` | `nested` | 子进程（在 Agent 组内）再派生一个 `detached` 孙进程并 `unref()` | 验证“孙进程已脱离父进程组、且不持有 stdin”时仍能被清理 |
| `FAKE_AGENT_IGNORE_EOF` | `1` | stdin 关闭后进程继续存活 | 验证客户端不会把 EOF 当成唯一终止条件 |

注意 `nested` 的注释点明了一个关键事实：子进程和孙进程都**不持有 Agent 的 stdin**，所以它们不会因为 stdin 关闭而自动结束——这正是“只靠关管道清理”会漏进程的原因。

```mermaid
flowchart TD
    Main["main.ts 启动"] --> Login{"包含 --login"}
    Login -->|"是"| Marker["写登录标记并退出"]
    Login -->|"否"| Term{"FAKE_AGENT_IGNORE_SIGTERM=1"}
    Term -->|"是"| Ignore["注册空 SIGTERM 处理器"]
    Term -->|"否"| Spawn
    Ignore --> Spawn{"FAKE_AGENT_SPAWN_CHILD"}
    Spawn -->|"1"| Child["同组子进程"]
    Spawn -->|"detached"| Detached["独立进程组并 unref"]
    Spawn -->|"nested"| Nested["孙进程再独立成组"]
    Spawn -->|"未设置"| Proto
    Child --> Proto{"FAKE_AGENT_PROTOCOL"}
    Detached --> Proto
    Nested --> Proto
    Proto -->|"v1 默认"| V1["createFakeAgent"]
    Proto -->|"v2"| V2["createFakeV2Agent"]
    Proto -->|"dual"| Dual["agentProtocolRouter 同时挂载 v1 与 v2"]
```

**图表源码**
- [main.ts:1-89](file://tools/fake-agent/main.ts#L1-L89)
- [agent.ts:60-120](file://tools/fake-agent/agent.ts#L60-L120)
- [v2.ts:1-40](file://tools/fake-agent/v2.ts#L1-L40)

### 2.4 模块职责划分

fake-agent 不是一个巨型文件，而是按“协议外壳 / 场景 / 文本 / 子系统”拆开的：

| 文件 | 职责 | 关键点 |
| --- | --- | --- |
| `main.ts` | 进程入口、stdio 传输、登录模式、进程树实验、v1/v2/dual 选择 | 只做装配，不实现场景 |
| `agent.ts` | ACP v1 Agent 主体：`initialize`、会话生命周期、prompt 路由、登录状态、历史记录、模式与配置项 | `FAKE_AGENT_VERSION = '0.1.0'`；历史上限 `HISTORY_LIMIT = 50_000`；`--one-session` 的会话互斥；`.fake-agent.json` 项目默认值 |
| `v2.ts` | ACP **experimental v2** 路由：prompt 先 ack、随后异步 `state_update`、`replay_complete`、结构化 diff、Agent 自有 display 终端、可取消后台工作、计划、子 Agent、v2 权限 subject | 与 v1 的“同步流式回答”语义不同，用于验证客户端双栈兼容 |
| `scenarios.ts` | 脚本化回合实现，每个场景返回 `StopReason` | 文本分片、工具调用、审批、计划推进、用量更新等都在这里组合 |
| `content.ts` | 固定文本与素材：短回答、长 Markdown、中文长文、思考文本、Shell 片段、token 分片工具 | 让界面有“真实内容”可渲染 |
| `artifacts.ts` | Artifacts 场景：通过会话携带的 MCP server 调用 Kettu 的 artifacts 服务，再在会话里报告调用 | document / slides / sheet；可读、可写、可从目录批量生成、可流式写入 |
| `browser.ts` | 浏览器场景：连接 `kettu*` 的 HTTP MCP server，调用 `browser_*` 工具 | `open-site` 会等用户回答“是否允许打开新站点” |
| `side-question.ts` | 识别并回答 Kettu 的侧边问答 / 下一条消息建议 | 不回显 Kettu 自己的指令文本 |
| `titles.ts` | 回答“消息标题 / 分支名”请求 | 可注入 `/permission`、`/slow`、`/garbage` 行为 |
| `turn.ts` | 单个回合的能力契约：`send`、`sendRaw`、`sleep`、`requestPermission`、`registerChild`、`signOut`、`exit`、`messageId` | 场景与协议层之间的稳定接口 |
| `options.ts` | 场景名清单、场景选择、命令行标志解析、环境变量解析 | `/scenario <name>` 或 `/<name>`；标志优先于环境变量 |

**小节源码**
- [agent.ts:1-200](file://tools/fake-agent/agent.ts#L1-L200)
- [v2.ts:1-200](file://tools/fake-agent/v2.ts#L1-L200)
- [turn.ts:1-73](file://tools/fake-agent/turn.ts#L1-L73)
- [options.ts:1-330](file://tools/fake-agent/options.ts#L1-L330)

```mermaid
graph TB
    subgraph "进程与协议外壳"
        M["main.ts"]
        A["agent.ts v1"]
        V["v2.ts v2"]
    end
    subgraph "回合编排"
        O["options.ts 选择与参数"]
        S["scenarios.ts 场景实现"]
        T["turn.ts 回合能力"]
    end
    subgraph "内容与子系统"
        C["content.ts 文本与分片"]
        AR["artifacts.ts"]
        BR["browser.ts"]
        SQ["side-question.ts"]
        TI["titles.ts"]
    end
    M --> A
    M --> V
    A --> O
    A --> S
    A --> SQ
    A --> TI
    V --> SQ
    S --> T
    S --> C
    S --> AR
    S --> BR
    AR --> T
    BR --> T
```

**图表源码**
- [main.ts:60-89](file://tools/fake-agent/main.ts#L60-L89)
- [agent.ts:1-40](file://tools/fake-agent/agent.ts#L1-L40)
- [scenarios.ts:1-40](file://tools/fake-agent/scenarios.ts#L1-L40)

### 2.5 `agent.ts`：协议路由与登录标记

`agent.ts` 是 v1 的核心，读它时抓住五条主线即可：

1. **登录标记**：`loginMarkerPath(env)` 返回 `FAKE_AGENT_LOGIN_MARKER`，否则落在系统临时目录下的 `kettu-fake-agent-login`。`main.ts --login` 写这个文件；`agent.ts` 用它把“登出状态”的 Agent 重新变成已登录。默认 `signedIn = env.FAKE_AGENT_AUTH !== 'required'`。
2. **会话表**：`sessions` 是 `Map<string, FakeSession>`，每个会话记录 `cwd`、标题、轮次数、已用 token、模式/模型/思考档位/fast/ultracode、MCP servers、系统提示追加、以及用于 `session/load` 回放的 `history`。
3. **历史回放**：每次 `turn.send` 都会记录一条 `SessionUpdate`；`session/load` 时按需重放。`HISTORY_LIMIT` 限制记录规模，避免测试进程内存无限增长。`large-history` 场景可以合成大量条目，专门压“重新打开会话”的路径。
4. **项目级默认值**：新会话会读工作区根目录（会话 `cwd`）下的 `.fake-agent.json`，取 `mode`、`model`、`thought` 作为默认值，取 `models` 作为额外模型列表——模拟真实 Agent 读取项目设置的行为。文件改动只影响**之后新建**的会话，已在跑的会话保持启动时的模型列表。
5. **prompt 路由**：一条 prompt 进来后先判断是不是 Kettu 的“侧边问题”（`isSideQuestionPrompt`），再判断是不是“标题请求”（`isTitlesPrompt`），否则交给 `chooseScenario` 得到场景与参数，最后由 `SCENARIO_RUNNERS` 执行并返回 `StopReason`（如 `end_turn`、`cancelled`、`max_tokens` 等）。

`agent.ts` 还实现了若干“真实 Agent 会有的怪癖”，用于回归测试：

- `FAKE_AGENT_LEGACY_MODES=1`：用旧式模式状态而不是新的 config option。
- `FAKE_AGENT_FORK_CONFIG` / `FAKE_AGENT_RESUME_CONFIG`：fork / resume 时会话配置是保留还是重置。
- `FAKE_AGENT_SYSTEM_PROMPT=1`：`session/new` 会把追加内容写进系统提示，`instructions` 场景可回读。
- `FAKE_AGENT_SET_CONFIG_MS`：让“设置配置项”慢 N 毫秒才生效，模拟“慢吞吞接受设置”的 Agent；这个延迟**不参与** `FAKE_AGENT_DELAY_SCALE` 缩放。
- `--one-session`：`session/new` 与 `session/load` 会结束其它会话，且被结束会话正在跑的回合**永远不回答**——这正是某些真实适配器的行为，客户端必须能处理“请求悬空”。

**小节源码**
- [agent.ts:40-200](file://tools/fake-agent/agent.ts#L40-L200)
- [options.ts:200-330](file://tools/fake-agent/options.ts#L200-L330)

### 2.6 `scenarios.ts`：脚本化回合与 `StopReason`

`scenarios.ts` 的每个场景都是一个 `(turn) => Promise<StopReason>`。文件开头就定义了通用能力：

- `stream(turn, text, options)`：把文本按 token 分组后逐块发送 `agent_message_chunk` 或 `agent_thought_chunk`；可选择 `delayMs`、`messageId`、`sessionId`（用于子会话）。返回 `false` 表示回合已被取消。
- `groupTokens`：把小片合并成更自然的块，避免界面被逐字符刷屏。
- `filePath(turn, relative)`：把相对路径解析到会话 `cwd`，保证工具调用里的路径是真实的绝对路径。
- `sendUsage(turn, extraTokens)`：发送上下文用量（上限 200,000）和两个计划窗口（`five_hour`、`seven_day`），并把窗口信息放进 `_meta['_claude/rateLimit']`；利用率 ≥ 0.8 时状态是 `allowed_warning`。这是为了逼真模拟 Claude Code 的 `/usage` 面板。

`options.ts` 里列出的场景共 41 个，覆盖：

| 类别 | 场景（节选） | 用途 |
| --- | --- | --- |
| 基础渲染 | `basic-turn`、`content`、`tables`、`media`、`svg`、`shell`、`chinese` | Markdown、表格、图片/视频、SVG、Shell 代码块、中文长文 |
| 流式与规模 | `long-stream`、`tool-storm`、`large-history`、`long-turn` | 大文本、500 次工具调用、1000 条历史回放、长回合 |
| 审批与权限 | `permission`、`parallel-permissions`、`approvals` | 四种权限选项、并发审批、两步命令 + 带 diff 的编辑 |
| 生命周期 | `cancel`、`crash`、`error`、`slow-start`、`background`、`agy-daemon` | 取消、非零退出、内部错误、慢启动、后台命令、游走后仍运行的服务 |
| 认证与额度 | `auth-required`、`out-of-credit`、`limit-stop`、`usage`、`extra-usage`、`status` | 登出/登录、额度耗尽、5 小时窗口用尽、计划限制 |
| 结构能力 | `subagent`、`plan`、`thinking`、`reasoning`、`all-updates` | 子会话、计划推进、思考、原始推理与摘要、全部更新变体 + 一个未知变体 |
| 外部子系统 | `artifacts`、`open-site`、`browser`、`screenshots` | Artifacts 服务、浏览器工具、截图缩略图 |
| 文本还原 | `recall`、`instructions`、`attachments`、`report` | 记忆上一条消息、系统提示、附件清单、中文短记 + 报告 |

`basic-turn` 是一个很好的“阅读样板”：先流式输出一段带表格的 Markdown，再发三次 `read` 工具调用，然后是一次 `edit`（`pending → in_progress → completed`，完成时带 `diff`），接着写一个测试文件、跑一条命令，最后 `sendUsage` 并返回 `end_turn`。它把界面里“折叠行、diff、命令输出、用量条”全都串了一遍。

**小节源码**
- [scenarios.ts:1-200](file://tools/fake-agent/scenarios.ts#L1-L200)
- [options.ts:1-200](file://tools/fake-agent/options.ts#L1-L200)

### 2.7 `content.ts`：固定文本、长 Markdown、token 分片

`content.ts` 是“素材库”，不含协议逻辑：

- **固定回答**：`BASIC_REPLY`（含标题、编号列表、代码块、表格、外链）、`BASIC_NOTE`、`BASIC_DONE`。
- **思考文本**：`THOUGHT_TEXT`、`THINKING_ANSWER`。
- **推理与摘要**：`REASONING` 是 `{ raw, summary }[]`，其中一段是中文原文，用来验证“原始推理 / 摘要”两种展示模式；`SHORT_THOUGHTS` 与 `REASONING_MESSAGES` 提供穿插在工作之间的短句。
- **Shell 回复**：`SHELL_REPLY` 包含单行命令、多行命令、持续运行的命令、密码提示、以及“输出行不应被当成命令”的转录文本。
- **工具函数**：`longMarkdown`（长文档）、`tokenChunks`（按 token 切片）、`chunkText`、`commandOutput`、`fakeFile`。
- **媒体**：`MEDIA_REPLY`、`TABLES_REPLY`、`SVG_REPLY`、`CONTENT_*` 系列覆盖各种内容块；`PIXEL_PNG` 在 `scenarios.ts` 中提供一张合法可解码的 1×1 透明图。

修改文本时的注意事项：

- 不要删除表格、代码块、链接等“结构样本”，否则对应 UI 回归会失去覆盖。
- 中文样本不要机翻成英文，`chinese` 场景依赖它验证中文排版与断行。
- 文本长度变化会影响 `long-stream` 的默认分片节奏；若确实要改，请同时检查 `FAKE_AGENT_SIZE` / `--size` 的默认值是否仍合适。

**小节源码**
- [content.ts:1-80](file://tools/fake-agent/content.ts#L1-L80)
- [scenarios.ts:20-70](file://tools/fake-agent/scenarios.ts#L20-L70)

### 2.8 `artifacts.ts` 与 `browser.ts`：把外部子系统也脚本化

**Artifacts 场景**（`artifacts.ts`）不直接改磁盘上的产物，而是**像真实 Agent 一样**通过会话携带的 MCP server 调用 Kettu 的 artifacts 服务：

- 会话必须带一个 `http` 类型的 `kettu*` MCP server；没有就回答“这个会话没有 artifacts 服务”。
- 内置一份文档样例（标题、段落、列表、任务列表、表格、引用、代码块）和一份两工作表的工作簿样例（公式、样式、合并、筛选、图表），第二次运行会把某个数字调高，用于验证“内容变化能被感知”。
- 参数决定行为：`--read <id>` 读已有产物、`--site <图片>` 生成多文件站点、`--type document|slides|sheet` 生成指定类型、`--from <目录>` 逐目录生成、`--until-cancel` 让回合一直跑到被取消、`--child <id>` 让调用来自子会话、`--meta <session id|none>` 指定调用里写的会话 id、`--execute` 把多次调用塞进一个工具调用（模拟 Code Mode）、`--write <id>` 用流式参数改一个产物、`--every <ms>` 控制流式片段的间隔。

**浏览器场景**（`browser.ts`）：

- `kettu(servers)` 只在 `type === 'http'` 且名字以 `kettu` 开头的 server 里找目标，找不到就明确说“没有浏览器”，不会静默失败。
- `openSite` 用 `@modelcontextprotocol/sdk` 的 `StreamableHTTPClientTransport` 连接，带上 server 的 headers；先发一条 `tool_call`（标题形如 `mcp__<server>__browser_navigate`），再等用户对“是否允许打开新站点”的回答，最后把“打开了哪个页面”或“用户拒绝导致没打开”如实报告。
- `browser` 场景按顺序调用 `browser_*` 工具，参数以 JSON 传入，可用 `; wait <ms> ;` 插入等待；当用户正在看页面时它会再次调用，用于验证“用户接管浏览器”的状态机。

**小节源码**
- [artifacts.ts:1-60](file://tools/fake-agent/artifacts.ts#L1-L60)
- [browser.ts:1-60](file://tools/fake-agent/browser.ts#L1-L60)

### 2.9 `side-question.ts` 与 `titles.ts`：不跑场景的“杂项请求”

这两类请求如果被当成普通 prompt 跑场景，会污染会话、也会让断言变得脆弱，所以单独处理：

- `side-question.ts` 只认两种前缀：`You are in a side conversation, not the main thread.` 和 `Kettu asks you a side question about one of the user's sessions with a coding agent.`，并从最后一个 `Side question:` 标记后取问题。回答规则：建议类问题固定回 `Run the tests to verify the fix`；其它问题回 `Side answer: <第一行非引用内容>`。它**不会**把 Kettu 的指令原文回显进回答。
- `titles.ts` 识别两种请求：`Write a title of at most six words for each message below` 与 `Name a Git branch for the work each message below asks for`。解析出 JSON 数组后：
  - 文本含 `/permission` 的消息会先发权限请求，标题写成 `Permission <结果>`；
  - 全部消息含 `/slow` 时先等 500 ms；
  - 全部消息含 `/garbage` 时用散文回答（不是 JSON），用于测试“模型不听话”；
  - 分支名请求会在答案前加 `fake `；若设置了 `FAKE_AGENT_BRANCH_NAME_GATE`，会每 10 ms 轮询该文件是否存在，直到出现或被取消——用于测试“慢分支命名”与取消。

**小节源码**
- [side-question.ts:1-42](file://tools/fake-agent/side-question.ts#L1-L42)
- [titles.ts:1-46](file://tools/fake-agent/titles.ts#L1-L46)

### 2.10 环境变量与命令行速查

**环境变量（进程级）**

| 变量 | 取值 | 作用 |
| --- | --- | --- |
| `FAKE_AGENT_PROTOCOL` | `v1`（默认）/ `v2` / `dual` | 选择协议栈；`dual` 用 `agentProtocolRouter()` 同时挂载 v1 与 v2 |
| `FAKE_AGENT_IGNORE_SIGTERM` | `1` | 忽略 SIGTERM |
| `FAKE_AGENT_SPAWN_CHILD` | `1` / `detached` / `nested` | 进程树实验 |
| `FAKE_AGENT_IGNORE_EOF` | `1` | stdin 关闭后继续存活 |
| `FAKE_AGENT_LOGIN_MARKER` | 路径 | 自定义登录标记文件位置 |
| `FAKE_AGENT_AUTH` | `required` | 初始为登出状态 |
| `FAKE_AGENT_SCENARIO` | 场景名 | 未在 prompt 里指定场景时的默认场景 |
| `FAKE_AGENT_DELAY_SCALE` | 数字，`0` 表示全速 | 统一缩放所有延迟，测试里常用 `0` |
| `FAKE_AGENT_RATE` / `FAKE_AGENT_SIZE` | 数字 / `200k` 等 | `long-stream` 的速率与体积 |
| `FAKE_AGENT_COUNT` | 数字 | `tool-storm` 的工具调用数 |
| `FAKE_AGENT_HISTORY_ENTRIES` | 数字 | `large-history` 回放条目数 |
| `FAKE_AGENT_IGNORE_CANCEL` | `1` | 场景忽略取消 |
| `FAKE_AGENT_USAGE` | `unreadable` | `/usage` 返回“没有计划限制”的形态 |
| `FAKE_AGENT_LEGACY_MODES` | `1` | 旧式模式状态 |
| `FAKE_AGENT_FORK_CONFIG` / `FAKE_AGENT_RESUME_CONFIG` | 配置策略 | fork / resume 时会话配置保留或重置 |
| `FAKE_AGENT_SYSTEM_PROMPT` | `1` | `session/new` 追加系统提示 |
| `FAKE_AGENT_SET_CONFIG_MS` | 毫秒 | 配置项慢生效（不缩放） |
| `FAKE_AGENT_BRANCH_NAME_GATE` | 路径 | 分支名要等该文件出现才回答 |

**prompt 内的命令行**

```text
/scenario <name> [text] [--flags]
/<name> [text] [--flags]
```

标志优先于环境变量；可复现的标志包括：`--rate`、`--size`、`--count`、`--pace`、`--withdraw`、`--ignore-cancel`、`--code`、`--entries`、`--plain`、`--unreadable`、`--step`、`--hold`、`--then`、`--at-end`、`--read`、`--site`、`--type`、`--from`、`--until-cancel`、`--child`、`--meta`、`--execute`、`--write`、`--every`、`--silent`、`--summaries`。

**`.fake-agent.json`（放在会话的工作区目录）**

```json
{
  "mode": "code",
  "model": "fast",
  "thought": "high",
  "models": ["fast", "balanced", "extra"]
}
```

它模拟“真实 Agent 读取项目设置”：只影响之后新建/附加的会话。

**小节源码**
- [main.ts:20-89](file://tools/fake-agent/main.ts#L20-L89)
- [options.ts:200-330](file://tools/fake-agent/options.ts#L200-L330)
- [agent.ts:60-140](file://tools/fake-agent/agent.ts#L60-L140)

### 2.11 在集成测试与手工联调中的使用路径

**在应用里选中 fake-agent**

1. 打开 Kettu 的 Agent 目录（Agent 目录是应用内管理 Agent 安装与选择的位置），把 fake-agent 作为一个本地 Agent 加入；启动命令用 `node tools/fake-agent/main.ts`，需要时加上 `--one-session`。
2. 工作目录指向临时项目目录；如需项目级默认值，在该目录放 `.fake-agent.json`。
3. 观察 stderr 是否出现 `fake-agent: ready, pid <pid>`。

**验证审批与工具调用**

```text
/scenario permission
/scenario approvals single
/scenario parallel-permissions
```

- `permission`：一次需要审批的命令，四种选项（允许一次、总是允许、拒绝一次、总是拒绝）齐全，可用 `--withdraw 1500` 测“请求被撤回”。
- `approvals`：两步命令 + 带 diff 的编辑，每步都先问。
- `parallel-permissions`：三个审批同时到达，验证队列与焦点。

**验证 Artifacts**

```text
/artifacts
/artifacts --type document
/artifacts --from docs
/artifacts --read <artifact id>
/artifacts --write <artifact id> --every 90
```

先确认会话携带了 `kettu*` 的 HTTP MCP server，否则会得到“这个会话没有 artifacts 服务”的明确回答。

**验证浏览器事件**

```text
/open-site https://example.com/
/browser browser_navigate {"url":"https://example.com/"}
/browser browser_navigate {"url":"https://example.com/"} ; wait 2000
```

第一次打开未授权站点时，应看到“询问用户是否允许”的流程；用户拒绝时，回答里会说明“因为拒绝所以没打开”。

**验证流式与取消**

```text
/cancel --ignore-cancel      # 场景不响应取消
/cancel                      # 场景响应取消，返回 cancelled
/long-stream --rate 200 --size 200k
/tool-storm --count 500 --pace 2
```

**小节源码**
- [options.ts:1-200](file://tools/fake-agent/options.ts#L1-L200)
- [scenarios.ts:20-120](file://tools/fake-agent/scenarios.ts#L20-L120)
- [artifacts.ts:1-60](file://tools/fake-agent/artifacts.ts#L1-L60)
- [browser.ts:1-60](file://tools/fake-agent/browser.ts#L1-L60)

## 三、harness-checks：协议与版本兼容检查

### 3.1 检查目标与运行位置

`tools/harness-checks/` 解决一个具体问题：**ACP Registry 不检查的 harness 版本，需要 Kettu 自己在 CI 里提前验证**。`harness-checks.yml` 每 6 小时跑一次，也可手动触发，与 PR CI 分开。

检查对象分两类：

| 类别 | harness | 检查什么 |
| --- | --- | --- |
| ACP Registry 不检查的 | Claude Agent SDK、Codex、DeepSeek Harness、Qoder CN、Autohand Code、Muse Code | 新版本能否完成“未登录状态下的最大能力集合” |
| 有首选接口的 | OpenCode（首选 `opencode-server`）、Cline（首选 `cline-sdk`） | 在**首选接口**上做同样的事 |

运行时**不持有任何账号凭据**，所以每个检查都止步于“没有登录就走不下去”的那一步；能走到哪一步，本身就是兼容性结论。

关键设计：检查通过 **Vite module runner** 加载 Kettu 自己的源码模块（catalog、安装器、版本比较、首选接口连接），因此“安装方式、版本范围、接口驱动”与应用真实行为一致，而不是在工具里另写一套。

**小节源码**
- [README.md（harness-checks）:1-10](file://tools/harness-checks/README.md#L1-L10)
- [kettu.mjs:1-45](file://tools/harness-checks/kettu.mjs#L1-L45)

### 3.2 版本选取规则

一次运行要决定“检查哪些版本”，规则全部在 `check.mjs` 里，常量清晰：

- `WAIT_MS = 6 * 60 * 60_000`：发布满 **6 小时**才检查，给 npm 留出同步所有平台包的时间。Muse Code 的渠道不给发布时间，因此用“首次被某次运行看到的时间”代替（写入 `seen`）。
- `NEW_PER_RUN = 3`：单个 harness 一次最多检查 **3 个新版本**，从新到旧。首次检查的 harness 只取**最新一个**版本。
- `KEPT_PER_HARNESS = 20`：每个 harness 结果最多保留 20 条（最新版本）。
- **范围**：
  - 有更新范围（`launch.updates`）的用该范围；否则从“catalog 命名的最旧版本”起；再不然是 `*`。
  - Codex 从“映射所针对的最旧版本”起。
  - Qoder CN、Autohand Code、Muse Code 从 Kettu 自带版本起。
  - 首选接口用 catalog 的 `checked` 范围（应用默认采用），并额外允许“下一个大版本”，但只有兼容清单放行才会真正采用：OpenCode `2.3.2` 到 `< 4.0.0`，Cline `3.0.74` 到 `< 5.0.0`。匹配交给 npm，与应用更新一致。
- **重试**：某版本只失败过一次（`failures === 1`）会在下一次运行重试；通过则清零，连续第二次失败（`failures >= 2`）标记为 broken，不再检查。
- **结果沿用**：上一次成功运行的 artifact 作为 `--previous` 输入；没有 artifact，或它已超过 **90 天**，则从头开始。

```mermaid
flowchart TD
    Start["读取 previous artifact"] --> Expired{"存在且未超 90 天"}
    Expired -->|"否"| Fresh["从头开始"]
    Expired -->|"是"| List["读取各 harness 版本列表"]
    Fresh --> List
    List --> Readable{"版本可读"}
    Readable -->|"否"| Keep["保留该 harness 旧结果并告警"]
    Readable -->|"是"| Range["按 catalog 范围过滤"]
    Range --> Wait["发布满 6 小时"]
    Wait --> Newer["比已检查过的最新版本更新"]
    Newer --> Limit["最多 3 个 首次只取最新 1 个"]
    Limit --> Retry["并入 failures=1 的重试版本"]
    Retry --> Run["逐个执行检查"]
    Run --> Result["写入 results 与 interfaces"]
    Result --> Seen["更新 seen"]
```

**图表源码**
- [check.mjs:20-60](file://tools/harness-checks/check.mjs#L20-L60)
- [check.mjs:120-200](file://tools/harness-checks/check.mjs#L120-L200)
- [kettu.mjs:70-97](file://tools/harness-checks/kettu.mjs#L70-L97)
- [hosted.mjs:1-30](file://tools/harness-checks/hosted.mjs#L1-L30)

### 3.3 artifact `harness-checks.json`

artifact 名为 `harness-checks`，里面只有一个文件 `harness-checks.json`。字段只增不改不删。

| 字段 | 含义 |
| --- | --- |
| `generatedAt` | 本次运行开始时间（ISO 8601） |
| `commit` | 本次检出的代码提交（`GITHUB_SHA`，本地则 `git rev-parse HEAD`） |
| `results` | harness 自身版本的检查结果，每 harness 最多 20 条，按 harness、再按版本从新到旧排序 |
| `interfaces` | 首选接口的结果，字段与 `results` 相同，另加 `protocol`、`beyondCatalog` |
| `seen` | 对“不提供发布时间”的 harness，记录每个版本首次被看到的时间 |

单条结果的字段：

- `harness`：catalog id，取值 `claude-code`（版本即 Claude Agent SDK 版本）、`codex`、`deepseek`、`qoder-cn`、`autohand`（版本即其 ACP 适配器版本）、`muse`；接口为 `opencode`、`cline`。
- `version`、`publishedAt`、`checkedAt`（检查它的那次运行的 `generatedAt`）。
- `status`：`pass` / `fail`。
- `step`：失败发生在哪一步，通过时为 `null`。
- `log`：日志末尾，最多 4 KB UTF-8。
- `failures`：连续失败次数，通过后为 `0`；`>= 2` 表示连续两次失败、不再检查。
- 接口额外字段：`protocol`（`opencode-server` / `cline-sdk`）、`beyondCatalog`（是否超出 catalog 的 `checked` 范围）。

artifact 里 `results` 与 `interfaces` 分开保存，**接口失败不会把 harness 自身版本标记为 broken**。

**小节源码**
- [README.md（harness-checks）:60-100](file://tools/harness-checks/README.md#L60-L100)
- [check.mjs:60-120](file://tools/harness-checks/check.mjs#L60-L120)
- [check.mjs:200-240](file://tools/harness-checks/check.mjs#L200-L240)

### 3.4 每个 harness 的步骤与“未登录时停在哪”

| Harness | 步骤 | 未登录时停在哪 |
| --- | --- | --- |
| Claude Agent SDK | `install`、`cli`、`initialize`、`types` | `initialize` 之后：发起回合需要登录 |
| Codex | `install`、`schema`、`initialize`、`models`、`thread` | 一次临时 `thread/start` 之后：发起回合需要登录 |
| DeepSeek Harness | `install`、`models`、`initialize`、`session` | 会话里跑完一条本地命令之后：发 prompt 需要登录 |
| Qoder CN | `install`、`initialize`、`session` | `session/new` 直接回答需要登录 |
| Autohand Code | `install`、`initialize`、`session` | `session/new` 直接回答需要登录 |
| Muse Code | `download`、`initialize`、`session` | `session/new` 直接回答需要登录 |
| OpenCode server | `install`、`initialize`、`options`、`session` | 建好并删掉一个会话之后：发 prompt 需要登录 |
| Cline SDK | `install`、`initialize`、`session` | 请求会话时，SDK 回答需要登录 |

各步骤的判定要点：

- **Claude Agent SDK**
  - `install`：按应用的方式安装 SDK，**不安装它自带的 CLI**。
  - `cli`：从 npm 安装 SDK 在 `claudeCodeVersion` 里点名的 Claude Code 版本，模拟用户自己的 `claude`。
  - `initialize`：通过 SDK 启动它，期望版本、模型、命令都符合。
  - `types`：拿 Kettu 自己的 SDK 类型（`src/agent-host/claude/sdk.ts`）与新 SDK 的声明比对：Kettu 用到的字段必须在新声明里存在。少数 Kettu 字段从未公开声明，所以规则是“范围内最旧 SDK 声明过、而新 SDK 不再声明的字段”才算失败。
- **Codex**
  - `install`：从 npm 安装 `@openai/codex`，并期望 `codex --version` 报出该版本。
  - `schema`：运行 `codex app-server generate-json-schema --experimental`，与仓库内的裁剪版 `app-server.schema.json` 比较（见 3.5）。
  - `initialize`：启动 `codex app-server`，从 user agent 里读版本。
  - `models`：`model/list` 必须列出模型。
  - `thread`：一次临时 `thread/start` 必须返回 thread。
- **DeepSeek Harness**：`install` 用应用的方式安装；`models` 用应用自己的列模型逻辑读取 dsh 的模型（未登录时列表为空，于是改用 dsh 启动会话时用的模型）；`initialize` 用 `dsh --profile sdk` 在该模型上启动；`session` 在会话里跑 `/plan`，不需要模型请求。
- **OpenCode server**：`install` 安装 `@opencode/cli` 但**不跑安装脚本**，改为直接运行“安装脚本本该复制到位”的平台包二进制，并核对版本一致；`initialize` 用 Kettu 自己的连接启动 `opencode serve --stdio`；`options` 读取目录的 agents（必须包含 `build`）与 models（未登录时为空）；`session` 建会话后删除。
- **Cline SDK**：`install` 按应用方式安装 `cline`（带来 `@cline/sdk`）；`initialize` 用 Kettu 自己的进程构建（`src/agent-host/cline/cline-host.ts`）和连接启动它，核对包版本与 providers；`session` 请求会话——成功打开，或 SDK 明确回答“需要登录”，都算通过。
- **Qoder CN / Autohand Code / Muse Code**：`install` 从 npm 安装（Autohand Code 是 `@autohandai/autohand-acp`），Muse Code 则是 `download` 厂商发布清单里对应平台的文件并用 SHA-256 校验；随后 ACP 模式必须对 `initialize` 回答协议版本 1 与自身版本，对 `session/new` 要么开会话、要么以 ACP 的 `auth_required` 拒绝。其它回答一律失败。

所有 harness 都运行在“只有 `PATH`、独立 HOME、`NO_COLOR=1`”的隔离环境里（`harnessEnv`），runner 的凭据和设置不会泄漏进去。

**小节源码**
- [README.md（harness-checks）:25-55](file://tools/harness-checks/README.md#L25-L55)
- [common.mjs:1-120](file://tools/harness-checks/common.mjs#L1-L120)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [codex.mjs](file://tools/harness-checks/codex.mjs)
- [deepseek.mjs](file://tools/harness-checks/deepseek.mjs)
- [qoder-cn.mjs](file://tools/harness-checks/qoder-cn.mjs)
- [autohand.mjs](file://tools/harness-checks/autohand.mjs)
- [muse.mjs](file://tools/harness-checks/muse.mjs)
- [opencode-server.mjs](file://tools/harness-checks/opencode-server.mjs)
- [cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)

```mermaid
sequenceDiagram
    participant WF as "harness-checks.yml"
    participant Check as "check.mjs"
    participant K as "kettu.mjs"
    participant H as "单个 harness 模块"
    participant NPM as "npm 与厂商下载"
    participant Out as "harness-checks.json"
    WF->>Check: "--previous 上一次 artifact --out harness-checks.json"
    Check->>K: "loadKettu() 经 Vite module runner"
    K-->>Check: "buildCatalog / installAdapter / compareVersions / 连接"
    Check->>H: "versions(def, kettu)"
    H-->>Check: "版本与发布时间"
    Check->>Check: "pick() 选版本"
    Check->>H: "check(def, version, ctx)"
    H->>NPM: "安装或下载（隔离 HOME）"
    H-->>Check: "通过或 CheckFailure(step)"
    Check->>Out: "写 results / interfaces / seen"
    Check-->>WF: "GITHUB_STEP_SUMMARY 表格"
```

**图表源码**
- [check.mjs:30-120](file://tools/harness-checks/check.mjs#L30-L120)
- [kettu.mjs:1-40](file://tools/harness-checks/kettu.mjs#L1-L40)
- [common.mjs:60-120](file://tools/harness-checks/common.mjs#L60-L120)

### 3.5 `codex-schema.mjs`：write 与 compare

Codex 的 app-server 协议是 JSON Schema bundle。Kettu 不整份照抄，而是**裁剪成“映射实际读到的部分”**并提交到 `src/agent-host/codex/app-server.schema.json`。这样做的目的：新 Codex **新增** 内容不报警，**删掉/改名** 映射依赖的方法、字段、标签变体或枚举值才报警。

核心常量与规则：

- `BUNDLE_FILE = 'codex_app_server_protocol.schemas.json'`：`generate-json-schema --out <dir>` 写出的文件名。
- `UNIONS = ['ClientRequest', 'ClientNotification', 'ServerRequest', 'ServerNotification']`：四个按 `method` 打标签的联合类型。
- `SOURCES = ['src/agent-host/codex', 'src/agent-host/marketplace/codex-plugins.ts']`：决定“保留什么”的映射源码；注释不参与，`.test.ts` 不参与。
- `TAG_ORDER = ['method', 'type', 'mode', 'kind']`：识别标签字段的优先顺序。
- `linkAnswers(bundle)`：bundle 只按约定命名回答，脚本给每个请求变体补一个 `result` 引用，指向 `<Name>Params` 对应的 `<Name>Response`。
- 裁剪规则（`cutBundle`）：
  - 只保留“方法名出现在映射源码里”的联合变体；
  - 结构体只保留“字段名出现在映射源码里”的属性，`required` 同步收缩；
  - 带标签的变体，只有“标签值出现在映射源码字符串里”才保留；
  - 枚举只保留映射源码里出现过的值（单值枚举原样保留）；
  - 递归引用按 `$ref` 去重，避免无限展开。
- 比较规则（`compareBundle`）：把裁剪版与“新生成的 bundle”都展开成“标签 / 字段 / 值 / 元素 / 额外属性”的形状，逐项比对；缺失项以路径形式输出，例如 `ServerNotification<method=x>.params.y`；有缺失则 `exit 1`。

**write** 会：读取 catalog 里 Codex 的最旧版本（或你指定的版本）→ 用应用的方式 npm 安装 → 生成 schema → 裁剪 → 用 Prettier 按仓库格式写回 → 自检“裁剪版与自己的 bundle 是否一致”，不一致直接报错。

**compare** 只做比对，不写文件，适合在 CI 或本地验证“新版 Codex 有没有破坏映射”。

```mermaid
flowchart LR
    V["指定 Codex 版本 默认最旧"] --> I["npm 安装"]
    I --> G["generate-json-schema --experimental --out"]
    G --> B["读取 bundle"]
    B --> L["linkAnswers 补 result 引用"]
    L --> C["cutBundle 按映射源码裁剪"]
    C --> P["Prettier 格式化"]
    P --> W["写 app-server.schema.json"]
    W --> S["compareBundle 自检"]
    S -->|"有缺失"| E["报错 不提交"]
    S -->|"无缺失"| OK["完成"]
```

**图表源码**
- [codex-schema.mjs:1-120](file://tools/harness-checks/codex-schema.mjs#L1-L120)
- [codex-schema.mjs:120-260](file://tools/harness-checks/codex-schema.mjs#L120-L260)
- [codex-schema.mjs:300-380](file://tools/harness-checks/codex-schema.mjs#L300-L380)
- [app-server.schema.json](file://src/agent-host/codex/app-server.schema.json)

### 3.6 运行示例

```sh
# 全量：与工作流一致；--previous 传入上一次的 artifact
node tools/harness-checks/check.mjs --previous harness-checks.json --out harness-checks.json

# 只检查一个 harness 的一个版本（不管它当前是什么状态）
node tools/harness-checks/check.mjs --only codex --version 0.169.0 --out codex.json

# 只检查首选接口（用 harness 的 id 指定）
node tools/harness-checks/check.mjs --only opencode --version 2.4.1 --out opencode.json

# 多个 harness 一次跑
node tools/harness-checks/check.mjs --only codex,deepseek --out subset.json

# 看一次运行“会开哪些 Issue”，不真正开
GH_REPO=KettuAI/Kettu node tools/harness-checks/report.mjs harness-checks.json --dry-run

# 重新生成 Codex 协议裁剪版
node tools/harness-checks/codex-schema.mjs write

# 用指定版本重写裁剪版
node tools/harness-checks/codex-schema.mjs write 0.169.0

# 比较一个新生成的 bundle 目录
node tools/harness-checks/codex-schema.mjs compare /tmp/codex-schema-out
```

参数约束：

- `--version` 必须与 `--only` 搭配，且 `--only` 只能有一个 harness，否则直接报错。
- `--only` 里出现未知 id 会报错。
- 被 `--only` 排除的 harness，会**沿用**上一次 artifact 中它自己的结果。

**小节源码**
- [README.md（harness-checks）:100-120](file://tools/harness-checks/README.md#L100-L120)
- [check.mjs:60-80](file://tools/harness-checks/check.mjs#L60-L80)

### 3.7 “失败仍成功”“工具故障才算失败”“连续两次开 Issue”的区别

这三件事经常被混淆，必须分清：

| 现象 | 结果 | 原因 |
| --- | --- | --- |
| 某个版本检查失败 | **运行仍成功**，artifact 照常产出 | 检查失败是“结论”，不是“工具故障”；artifact 必须是最新结果 |
| 某 harness 当天读不到版本（npm 或厂商故障） | 运行仍成功，该 harness **保留旧结果**并打 `::warning::` | 不能用外部故障把版本误判为 broken |
| 脚本自身出错（`TypeError` / `ReferenceError`） | **运行失败**，不写入失败结论 | 这是工具 bug，与 harness 无关；`runCheck` 会重新抛出 |
| 某版本连续两次失败 | `report.mjs` 自动开 **一个** Issue | 标题 `Harness check fails: <harness> <version>`，带 `step` 与日志末尾；同标题（无论开/关）已存在就不再开 |
| 分支不是 `main` | 只打印“会开什么”，不真正开 Issue | 避免在特性分支制造噪音 |
| 开 Issue 失败 | 本次 `exitCode = 1`，下一次运行重试 | 保证最终能报出来 |

**小节源码**
- [README.md（harness-checks）:100-112](file://tools/harness-checks/README.md#L100-L112)
- [check.mjs:160-215](file://tools/harness-checks/check.mjs#L160-L215)
- [report.mjs:1-126](file://tools/harness-checks/report.mjs#L1-L126)

## 四、lint 与测试卫生

### 4.1 `eslint-plugin.mjs`：两条本地规则

这是一个**本地 ESLint 插件**（不发布），导出两条规则：

| 规则 | 目标 | 触发条件 |
| --- | --- | --- |
| `no-color-literals` | 渲染层字符串 / 模板字面量里不得硬编码颜色 | 扫描 `Literal` 与 `TemplateElement`，命中 hex、颜色函数、Tailwind 调色板工具类 |
| `no-unstable-store-selector` | Zustand selector 不得在每次快照时返回新引用 | 选择器返回对象/数组字面量、`new Set/Map/Array/Date`、`map/filter/flatMap/toSorted/toReversed/flat/split`、`Object.keys/values/entries/fromEntries`、`Array.from` 等 |

**`no-color-literals` 的边界**：

- 只在渲染层启用；唯一例外是 token 文件 `src/renderer/src/styles/tokens.css`（由访问 `color-literals.mjs` 的 `TOKEN_FILE` 常量得出）。
- 规则本身只检查 JS/TS 的字符串；CSS、HTML、SVG 由 `css-colors.mjs` 补位。
- 源码里若字符串含转义，位置可能无法精确映射，此时退化为报在节点位置。

**`no-unstable-store-selector` 的判定细节**：

- 只认名字匹配 `^use\w*Store$` 的 hook（例如 `useStocksStore` 这种形态）。
- 选择器第一个参数若已经是 `useShallow(...)` 调用，直接放行。
- 会剥离 `TSAsExpression`、`TSTypeAssertion`、`TSNonNullExpression`、`TSSatisfiesExpression`、`ChainExpression`，避免类型断言掩盖真实表达式。
- 会检查条件表达式与逻辑表达式的两个分支。
- 收集 `return` 时**不进入嵌套函数/类**，避免把内部闭包误判成 selector 返回值。
- 报错文案直接给出修复方向：把稳定的空常量提升到模块级，或用 `useShallow()` 包裹。

真实后果是 React 19 的 **error #185**（`getSnapshot` 应缓存 / 无限更新循环）：selector 每次返回新数组/新对象，`useSyncExternalStore` 认为快照一直在变，从而反复渲染。

**修复方式**：

```ts
// 反例：每次返回新数组
const items = useItemsStore((s) => s.items.filter((x) => x.active))

// 修复一：useShallow
const items = useItemsStore(useShallow((s) => s.items.filter((x) => x.active)))

// 修复二：模块级稳定常量（空列表场景）
const EMPTY: Item[] = []
const items = useItemsStore((s) => s.items ?? EMPTY)
```

**小节源码**
- [eslint-plugin.mjs:1-237](file://tools/lint/eslint-plugin.mjs#L1-L237)

### 4.2 颜色相关：`color-literals.mjs` / `css-colors.mjs` / `css-vars.mjs` / `contrast.mjs`

这四个脚本共享一个信念：**颜色只有一套来源——token 文件**。

#### `color-literals.mjs`：识别“什么算颜色”

零依赖，`findColorLiterals(text, options)` 支持 `css` / `markup` 两种模式，识别四类：

| 类别 | 形态 | 说明 |
| --- | --- | --- |
| `hex` | `#rgb`、`#rgba`、`#rrggbb`、`#rrggbbaa` | 需要前置分隔符，避免把 `#root`、`a#b`、`#${id}` 当颜色；`PR #123` 这类 3 位文本可能误报，用 ESLint 禁用注释说明 |
| `function` | `rgb()`/`rgba()`/`hsl()`/`hsla()`/`hwb()`/`lab()`/`lch()`/`oklab()`/`oklch()`、`color(from|srgb|display-p3|...)` | `_rgb(` 也算（Tailwind 任意值里下划线代表空格）；裸 `color(` 只有在跟颜色空间时才算 |
| `palette` | `bg-red-500`、`text-zinc-900/50`、`border-black` 等 | 覆盖常用工具前缀 + 色相 + 50–950 档位，支持 `/透明度` 与 `[...]` |
| `named` | CSS 具名颜色（`red`、`steelblue`…） | 只在颜色属性值、自定义属性纯色值、SVG 颜色属性里检查，且先屏蔽 `url()` 与引号内容 |

上下文处理很细：

- CSS 里 `#add {` 是选择器不是颜色，脚本会看语句里是否出现冒号或 `@`。
- HTML/SVG 里 `href="#..."` 不算颜色。
- 注释会被替换成空白，行号列号仍保持准确。
- `transparent` 与 `currentcolor`、`inherit` 等关键字不在具名颜色表里。

#### `css-colors.mjs`：扫描 CSS / HTML / SVG

ESLint 不读样式与标记文件，这个脚本补上：

```sh
node tools/lint/css-colors.mjs
```

- 扫描 `src/renderer/` 下所有 `.css`、`.html`、`.svg`（跳过 `node_modules`），输出 `path:line:col` 与提示“颜色应放在 token 文件”。
- 例外：`TOKEN_FILE` 与 `BRAND_FILES`（应用图标、狐狸图形、亮/暗字形等由 `tools/brand/build.mjs` 生成的 SVG，它们的颜色只用于遮罩，属于品牌资产）。
- 额外检查 `<meta name="theme-color">`：它必须是 `--bg-app` 在对应 `prefers-color-scheme` 下的值；没有 `light`/`dark` 媒体条件也报错。原因是浏览器把这个 meta 当纯色读，不能写 `var(...)`。

#### `css-vars.mjs`：未定义且无回退的 CSS 变量

```sh
node tools/lint/css-vars.mjs
```

- 先收集全仓库（`.css`/`.ts`/`.tsx`）里**定义**的自定义属性：普通声明、`@property`、计算属性名（含 `['--foo' as string]`）、`style.setProperty('--foo', ...)`。
- 再找**引用**：无回退值的 `var(--foo)`，以及 Tailwind v4 的 `bg-(--foo)` 简写；带 `,` 回退值的不报，模板拼接 `var(--prefix-${x})` 不报。
- 外部变量白名单：精确名 `--spacing`、`--anchor-width`、`--available-height`、`--available-width`、`--transform-origin`、`--collapsible-panel-height`；前缀 `--tw-`、`--font-`、`--xy-`、`--rf-`、`--diffs-`、`--radix-`、`--shiki-`、`--katex-`、`--cm-`。这些由 Tailwind v4、Base UI、Radix、Shiki、KaTeX、CodeMirror 等运行时注入。
- 注释会被剥离但保留换行，因此报出的行列号对得上原文件。

修复方式：要么在 token 文件里定义该变量，要么给 `var(--foo, <回退值>)` 加回退，要么确认它属于外部运行时并加入白名单（加白名单要谨慎）。

#### `contrast.mjs`：对比度检查

`contrast.mjs` 负责解析 token 文件里的亮/暗色块（`parseTokens` 返回 `{ light, dark }` 两个 `Map`），供 `css-colors.mjs` 读取 `--bg-app`；它同时提供对比度计算的检查入口。修复原则是：**改 token 值，不要在组件里临时覆盖**，否则会绕开整套 token 纪律。

**小节源码**
- [color-literals.mjs:1-161](file://tools/lint/color-literals.mjs#L1-L161)
- [css-colors.mjs:1-139](file://tools/lint/css-colors.mjs#L1-L139)
- [css-vars.mjs:1-228](file://tools/lint/css-vars.mjs#L1-L228)
- [contrast.mjs](file://tools/lint/contrast.mjs)
- [tokens.css](file://src/renderer/src/styles/tokens.css)

```mermaid
flowchart TD
    Src["渲染层源码"] --> JS{"JS/TS 字符串"}
    Src --> CSS{"CSS/HTML/SVG"}
    JS --> R1["eslint no-color-literals"]
    CSS --> R2["css-colors.mjs"]
    R2 --> Tok["tokens.css 与品牌 SVG 例外"]
    CSS --> R3["css-vars.mjs 未定义变量"]
    JS --> R3
    R3 --> Ext["外部运行时白名单"]
    Tok --> R4["contrast.mjs 对比度"]
```

**图表源码**
- [eslint-plugin.mjs:1-45](file://tools/lint/eslint-plugin.mjs#L1-L45)
- [css-colors.mjs:1-70](file://tools/lint/css-colors.mjs#L1-L70)
- [css-vars.mjs:1-60](file://tools/lint/css-vars.mjs#L1-L60)

### 4.3 `test-hygiene.mjs`：测试分层纪律

这是一个独立脚本，扫描 `src/` 与 `tools/` 下的 `*.test.*` / `*.spec.*`，发现违规就以 **退出码 1** 结束：

```sh
node tools/lint/test-hygiene.mjs
```

规则按编号执行：

| # | 规则 | 违规示例 | 修复 |
| --- | --- | --- | --- |
| 1 | `INTEGRATION_TESTS` 里的通配符只能是 `src/agent-host/integration/**/*.test.ts`；显式列出的文件必须存在 | 在 `INTEGRATION_TESTS` 写 `src/main/**/*.test.ts` | 改成显式文件列表，或放进允许的通配目录 |
| 2 | `FORBIDDEN_TEST_PREFIXES` 下的测试一律禁止 | 在 `src/renderer/src/features/`、`components/`、`app/`、`viewers/`、`lib/`、`stores/`、`src/main/island/`、`src/agent-host/vendor-usage/`、`harnesses/`、`model-requests/`、`tools/` 下新增测试 | 改测核心边界（安全、存储、协议），或删除；确属边界测试则加入 `ALLOWED_CORE_EXCEPTIONS` |
| 3 | `src/agent-host/` 根目录的测试必须与同名源文件 1:1 配对 | `src/agent-host/orphan.test.ts` 没有 `orphan.ts` | 移到领域子目录或 `src/agent-host/integration/` |
| 4 | 禁止 React DOM 渲染测试；渲染层测试禁止断言 locale 文案；禁止读 `.tsx`/`.css` 源文本做断言 | `import ... from 'react-dom/client'`；`from '@shared/locales/...'`；`readFileSync('X.tsx')` | 改为组件外逻辑测试；文案交给人工/视觉检查 |
| 5 | 调用 `startTestHost()` 的测试必须在 `INTEGRATION_TESTS`；在非隔离 unit 池里不得做全局变更 | `vi.mock` / `vi.doMock` / `vi.resetModules` / `vi.stubGlobal` / `vi.stubEnv` / 写 `process.env` | 加到 `ISOLATED_UNIT_TESTS`；需要冷启动 fork 的加到 `INTEGRATION_TESTS` |

白名单 `ALLOWED_CORE_EXCEPTIONS` 目前只有 5 条，都是审计过的安全 / 隔离 / 隐私 / 登录边界测试（例如 artifacts 隔离、媒体授权、网页预览、登录刷新、已存登录态）。脚本还会校验这些白名单文件**真实存在**，防止名单腐化。

**小节源码**
- [test-hygiene.mjs:1-175](file://tools/lint/test-hygiene.mjs#L1-L175)

### 4.4 `testing/projects.mjs`：三个 Vitest project 的分工

`INTEGRATION_TESTS` 与 `ISOLATED_UNIT_TESTS` 采用**显式列出而非目录通配**，原因很直接：

- 通配会把未来新增的纯单元测试“顺带”拉进冷启动 fork，测试会悄悄变慢且难定位。
- 显式清单让“这个测试为什么在这层”成为可审查的代码变更，而不是隐式约定。
- 唯一的通配例外是 `src/agent-host/integration/**/*.test.ts`，因为这个目录的语义本身就是“集成测试”。

三个 Vitest project 的分工：

| Project | 运行方式 | 适合什么 | 不适合什么 |
| --- | --- | --- | --- |
| `unit` | `isolate: false`，共享线程池，快 | 纯函数、解析器、状态机的轻量断言 | 任何全局 mock、`process.env` 改写、模块重置 |
| `isolated` | 独立 worker | 需要 `vi.mock`、`vi.stubGlobal`、改环境变量的测试 | 需要真实子进程/端口的整机集成 |
| `integration` | 冷启动 fork | `startTestHost()`、真实进程与协议交互、fake-agent 联调 | 高频小断言（成本太高） |

判断归属的口诀：**“会不会污染别人” → 会，就 isolated；“要不要真进程” → 要，就 integration；都不是 → unit。**

**小节源码**
- [projects.mjs](file://tools/testing/projects.mjs)
- [test-hygiene.mjs:13-55](file://tools/lint/test-hygiene.mjs#L13-L55)
- [vitest.config.mts](file://vitest.config.mts)

## 五、build 构建插件

`tools/build/` 里的代码**不进入运行时**，它们作为 Vite 插件或构建期脚本，决定“产物长什么样”。

| 文件 | 阶段 | 产物 / 效果 | 为什么必须在这里做 |
| --- | --- | --- | --- |
| `integrity.ts` | `writeBundle` | 给构建产物注入 SRI（`sha384`） | 文件名与内容只有打包完成后才最终确定，哈希必须在最终文件上计算，否则会与实际字节不一致 |
| `page-runtime.ts` | 构建期 | 把 Artifacts 页面运行时打成 IIFE，通过 `virtual:kettu-page-runtime` 暴露，挂到全局 `__kettuRuntime` | 页面运行在受限环境里，需要一段自包含、无模块加载器的脚本；同时要拒绝 `</script`，防止内联注入时提前闭合标签 |
| `viewer-parts.ts` | 构建期 | 生成 `parts.json`，按语言拆分 Shiki 资源，排除未使用的主题/引擎 | 全量 Shiki 体积过大；按需拆分才能控制首屏与查看器加载成本 |
| `pdfjs-data.ts` | 构建期 | 复制 PDF.js 运行时资源（字体、worker 等） | PDF.js 依赖静态资源路径，必须与打包后的目录结构对齐 |
| `third-party-notices.ts` | 构建期 | 生成 `third-party-notices.txt` | 许可证合规必须在发布产物里可查，且要覆盖所有实际打包的依赖 |

### 5.1 `integrity.ts`：SRI 注入

为什么是 `writeBundle` 而不是 `transform` / `generateBundle`：

- `transform` 阶段拿到的是单个模块源码，还没有最终文件名与压缩结果。
- `generateBundle` 时资源内容基本确定，但仍可能有后续写入。
- `writeBundle` 是“文件已经落盘”的时点，此时计算 `sha384` 并回写引用它的 HTML/入口，才能保证哈希与用户实际下载的字节一致。

修改注意：如果新增了需要完整性校验的入口（例如新的页面或 worker），要确保它被插件覆盖；哈希算法变更会同时影响 CSP 与加载逻辑，不能只改一处。

### 5.2 `page-runtime.ts`：Artifacts 页面运行时

- 产物是 **IIFE**，不是 ESM：页面环境没有可靠的模块加载器，IIFE 可以直接执行。
- 通过虚拟模块 `virtual:kettu-page-runtime` 提供给构建图，避免在源码树里放一份“生成物”。
- 运行时挂到全局 `__kettuRuntime`，页面侧通过它调用能力。
- 生成时会检查脚本内容里是否出现 `</script`，出现即失败：这段脚本最终会被内联进 HTML，若内容里含有该序列，浏览器会提前结束脚本标签，造成截断甚至注入风险。

修改注意：任何新增的内联字符串常量都要过一遍这个检查；不要把用户可控内容拼进运行时。

### 5.3 `viewer-parts.ts`：Shiki 资源裁剪

- 输出 `parts.json`，描述“哪些语言/主题/引擎对应哪些资源”。
- 只打包实际用到的语言，排除未使用的主题与引擎，避免把整个 Shiki 语法库塞进产物。
- 修改注意：新增语言支持时，除了加语言包，还要确认 `parts.json` 的映射被重新生成；否则运行时会出现“代码块没有高亮”而不是构建失败。

### 5.4 `pdfjs-data.ts` 与 `third-party-notices.ts`

**`pdfjs-data.ts`**：把 PDF.js 需要的静态资源复制到产物对应位置。这类资源不会被 bundler 自动追踪（它们通过运行时路径加载），所以必须显式复制；路径结构变化时要同步修改。

**`third-party-notices.ts`** 的包来源有四类，缺一不可：

1. `main`、`preload`、`renderer` 三个包的依赖；
2. 通过 `?modulePath` 形式引入、因而不在常规依赖图里的包；
3. electron-builder 实际打包进应用的运行时依赖（可能包含被提升/去重的传递依赖）；
4. Electron 自身。

许可证判定使用 `KNOWN_LICENSES` **精确匹配 `name@version`**，而不是“按包名放行”或“未知就跳过”。原因：同一包不同版本可能换许可证；宽泛放行会让合规清单失真。遇到未知许可证时，正确做法是补充精确条目并记录依据，而不是扩大白名单。

**小节源码**
- [integrity.ts](file://tools/build/integrity.ts)
- [page-runtime.ts](file://tools/build/page-runtime.ts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [pdfjs-data.ts](file://tools/build/pdfjs-data.ts)
- [third-party-notices.ts](file://tools/build/third-party-notices.ts)
- [electron.vite.config.ts](file://electron.vite.config.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)

```mermaid
graph LR
    Src["源码与依赖"] --> Vite["Vite 构建"]
    Vite --> P1["integrity.ts 注入 SRI"]
    Vite --> P2["page-runtime.ts 生成 IIFE"]
    Vite --> P3["viewer-parts.ts 生成 parts.json"]
    Vite --> P4["pdfjs-data.ts 复制资源"]
    P1 --> Out["应用产物"]
    P2 --> Out
    P3 --> Out
    P4 --> Out
    Deps["main / preload / renderer / modulePath / 打包依赖 / Electron"] --> P5["third-party-notices.ts"]
    P5 --> Notice["third-party-notices.txt"]
```

**图表源码**
- [integrity.ts](file://tools/build/integrity.ts)
- [page-runtime.ts](file://tools/build/page-runtime.ts)
- [viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [pdfjs-data.ts](file://tools/build/pdfjs-data.ts)
- [third-party-notices.ts](file://tools/build/third-party-notices.ts)

## 六、brand / contributors / usage / harnesses / workflow / install

### 6.1 `brand/`：图标、托盘图、README lockup、DMG 背景

`tools/brand/build.mjs` 是品牌资产的唯一生成入口：

- 图形来自 `fox.mjs`（狐狸图形的几何描述），字标来自 `src/shared/brand.ts`。
- 产出包括：应用图标（多尺寸）、托盘图、README 用的 lockup（图形 + 字标组合）、DMG 背景图。
- `dmg-layout.mjs` 存放 DMG 版式常量（窗口尺寸、图标位置等），与 `electron-builder` 的 DMG 配置配合。

修改注意：

- 不要手工改 `resources/app-icons/`、`resources/tray/` 或 `src/renderer/src/assets/` 下的生成文件，改源再重新生成。
- 品牌 SVG 在颜色检查里是白名单（`BRAND_FILES`），因为它们用颜色定义遮罩；新增品牌图形时要同步加入该清单，否则 `css-colors.mjs` 会报错。
- 改版式常量会影响发布产物的 DMG 观感，需要在 macOS 上实际打开验证。

**小节源码**
- [build.mjs（brand）](file://tools/brand/build.mjs)
- [dmg-layout.mjs](file://tools/brand/dmg-layout.mjs)
- [fox.mjs](file://tools/brand/fox.mjs)
- [brand.ts](file://src/shared/brand.ts)

### 6.2 `contributors/`：贡献者名单与发布说明

`tools/contributors/` 负责把“谁贡献了什么”写回 README，并生成发布说明：

- `core.mjs`：定义生态仓库清单、`DEFAULT_ORG` / `DEFAULT_REPO`、需要排除的账号与标签（机器人、依赖更新等），以及 README 的标记区间 `contributors:start` / `contributors:end`。
- `update-readme.mjs`：抓取贡献数据，只替换标记区间内的内容，区间外的人类撰写内容不动。
- `release-notes.mjs`：按发布范围产出发布说明。

修改注意：

- 只改标记区间内的文本会在下次运行被覆盖；要改结构就改脚本。
- 排除名单只影响展示，不影响数据源；新增机器人账号时要同时确认标签过滤。
- 生成内容涉及外部 API 时，token 由工作流注入，不要在脚本里硬编码。

**小节源码**
- [core.mjs（contributors）](file://tools/contributors/core.mjs)
- [update-readme.mjs](file://tools/contributors/update-readme.mjs)
- [release-notes.mjs](file://tools/contributors/release-notes.mjs)

### 6.3 `usage/update-prices.mjs`：模型价格快照

`tools/usage/update-prices.mjs` 把 LiteLLM 的价格快照裁剪成 Kettu 需要的形态，输出 `src/agent-host/usage/prices.json`：

- 只保留 **chat 模型**，并映射到 Kettu 的计价字段。
- `normalizeModel` 负责规范化模型名：去掉厂商前缀、去掉日期后缀、去掉 `effort` 之类的修饰，保证同一模型在不同来源下能对齐。
- `--if-changed`：只有内容真的变化时才写文件，避免无意义 diff 触发下游构建/发布。
- 抓取失败时**保留旧快照**，不让一次网络抖动把价格表清空。

```sh
node tools/usage/update-prices.mjs
node tools/usage/update-prices.mjs --if-changed
```

修改注意：价格字段名是运行时读取的契约，改名要同步 `src/agent-host/usage/` 的消费方；`normalizeModel` 的规则变化会影响历史匹配，改完要核对生成文件的 diff 是否只包含预期模型。

**小节源码**
- [update-prices.mjs](file://tools/usage/update-prices.mjs)
- [prices.json](file://src/agent-host/usage/prices.json)

### 6.4 `harnesses/update-versions.mjs`：harness 版本清单

`tools/harnesses/update-versions.mjs` 从 ACP Registry 裁剪出 `src/agent-host/harness-versions.json`，并做两件增量合并：

1. 合并 Kettu 自带（bundled）的版本；
2. 合并“签名兼容清单”。

验证方式是用应用自己的 `update-keys.json` 验签；验签失败或抓取失败时**保留既有内容**，不写半成品。

```sh
node tools/harnesses/update-versions.mjs
```

修改注意：清单字段是应用更新逻辑的输入；手动编辑会被下一次运行覆盖。更换签名密钥时必须先更新 `update-keys.json`，否则所有签名数据都会被判为无效。

**小节源码**
- [update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [harness-versions.json](file://src/agent-host/harness-versions.json)

### 6.5 `workflow/`：发布流水线脚本

| 脚本 | 输入 | 输出 / 行为 |
| --- | --- | --- |
| `mac-signing.mjs` | 只接收 `HAS_*` 布尔（是否具备某类密钥），不直接读密钥内容 | 把 `signed` / `notarize` 写到 `$GITHUB_OUTPUT`，供后续步骤决定是否签名/公证 |
| `mac-stapler.mjs` | 已公证的产物 | 执行公证装订（staple），让离线环境也能验证 |
| `build-native-plugins-manifest.mjs` | 原生插件构建结果 | 生成原生插件清单 |
| `sign-native-plugin-mac.mjs` | 原生插件产物 | 对 macOS 原生插件签名 |
| `sign-update-files.mjs` | 更新文件 | 生成/校验签名文件 |
| `sync-cnb-release.mjs` | 发布产物 | 同步到 CNB 镜像 |

**`mac-signing.mjs` 的关键设计**：它只回答“有没有”，不接触密钥本身。三种密钥集合分别是：

- `certificate`：签名证书；
- `api-key`：App Store Connect API Key（用于公证）；
- `apple-id`：Apple ID 方式（用于公证）。

脚本会判断哪些密钥集合**未被使用**（例如只配了 `api-key` 时，`apple-id` 相关输入应被判为 unused），并把结论写进 `$GITHUB_OUTPUT`，避免工作流在缺密钥时静默产出未签名包。

修改注意：

- 不要在这个脚本里打印密钥；它只应处理布尔与路径。
- 新增密钥类型时，要同时更新 `HAS_*` 的判定与 unused 逻辑，否则会出现“配了但没提示”的隐形失败。
- `mac-stapler.mjs` 只在公证成功后才有意义，顺序不能颠倒。

**小节源码**
- [mac-signing.mjs](file://tools/workflow/mac-signing.mjs)
- [mac-stapler.mjs](file://tools/workflow/mac-stapler.mjs)
- [build-native-plugins-manifest.mjs](file://tools/workflow/build-native-plugins-manifest.mjs)
- [sign-native-plugin-mac.mjs](file://tools/workflow/sign-native-plugin-mac.mjs)
- [sign-update-files.mjs](file://tools/workflow/sign-update-files.mjs)
- [sync-cnb-release.mjs](file://tools/workflow/sync-cnb-release.mjs)
- [package.json（workflow）](file://tools/workflow/package.json)

### 6.6 `install/package.json`：只是模块边界声明

`tools/install/package.json` 的内容只有 `{"type": "module", "private": true}`。它的作用是把该目录标记为 ESM 且不发布，**不承载任何运行逻辑**。看到它时不要去找“安装器实现”——安装相关逻辑在应用侧（`src/agent-host/`）与 harness-checks 的安装上下文里。

**小节源码**
- [package.json（install）](file://tools/install/package.json)
- [package.json（fake-agent）](file://tools/fake-agent/package.json)
- [package.json（harness-checks）](file://tools/harness-checks/package.json)
- [package.json（lint）](file://tools/lint/package.json)
- [package.json（build）](file://tools/build/package.json)
- [package.json（contributors）](file://tools/contributors/package.json)
- [package.json（usage）](file://tools/usage/package.json)
- [package.json（harnesses）](file://tools/harnesses/package.json)

## 七、工程化串联：脚本、触发方式与产物

| 脚本 / 模块 | 触发方式 | 产物 | 失败时的影响 |
| --- | --- | --- | --- |
| `tools/lint/test-hygiene.mjs` | `ci.yml`（测试卫生步骤） | 无文件，退出码 1 即失败 | 阻断 PR |
| `tools/lint/css-colors.mjs` | `ci.yml`（渲染层颜色检查） | 无文件，`path:line:col` 列表 | 阻断 PR |
| `tools/lint/css-vars.mjs` | `ci.yml`（CSS 变量检查） | 无文件，未定义变量列表 | 阻断 PR |
| `tools/lint/contrast.mjs` | `ci.yml`（对比度检查） | 无文件 | 阻断 PR |
| Vitest `unit` / `isolated` / `integration` | `ci.yml`，配置见 `vitest.config.mts` 与 `tools/testing/projects.mjs` | 测试报告 | 阻断 PR |
| `tools/harness-checks/check.mjs` | `harness-checks.yml`（每 6 小时 + 手动） | artifact `harness-checks` → `harness-checks.json`；`GITHUB_STEP_SUMMARY` 表格 | 检查失败**不**让运行失败；工具故障才失败 |
| `tools/harness-checks/report.mjs` | `harness-checks.yml`（`main` 分支） | 每个连续失败版本一个 Issue | 开 Issue 失败则本次 `exitCode=1` |
| `tools/harness-checks/codex-schema.mjs` | 本地手动，或升级 Codex 时 | 更新 `src/agent-host/codex/app-server.schema.json` | `compare` 有缺失时退出码 1 |
| `tools/build/third-party-notices.ts` | `release.yml` / 构建 | `third-party-notices.txt` | 未知许可证导致构建失败 |
| `tools/build/integrity.ts` | 构建（`electron.vite.config.ts` / `vite.viewers.config.mts`） | 带 SRI 的产物 | 哈希不一致/缺入口时失败 |
| `tools/build/page-runtime.ts` | 构建 | `virtual:kettu-page-runtime` 的 IIFE 与 `__kettuRuntime` | 出现 `</script` 时失败 |
| `tools/build/viewer-parts.ts` | 构建 | `parts.json` | 映射缺失导致运行时不回退报错（需自测） |
| `tools/build/pdfjs-data.ts` | 构建 | PDF.js 资源 | 资源缺失导致 PDF 打开失败 |
| `tools/brand/build.mjs` | 本地手动（资产更新时） | 应用图标、托盘图、README lockup、DMG 背景 | 资产与源不一致 |
| `tools/contributors/update-readme.mjs` | `contributors.yml` | README 标记区间更新 | 外部 API 失败则本次不更新 |
| `tools/contributors/release-notes.mjs` | `release.yml` | 发布说明 | 阻断发布说明生成 |
| `tools/usage/update-prices.mjs` | 定时/手动（价格快照更新） | `src/agent-host/usage/prices.json` | 抓取失败保留旧快照 |
| `tools/harnesses/update-versions.mjs` | 定时/手动 | `src/agent-host/harness-versions.json` | 验签/抓取失败保留既有内容 |
| `tools/workflow/mac-signing.mjs` | `release.yml` | `$GITHUB_OUTPUT` 的 `signed` / `notarize` | 缺密钥时产出未签名结论 |
| `tools/workflow/mac-stapler.mjs` | `release.yml`（公证后） | 装订后的产物 | 装订失败则离线验证失败 |
| `tools/workflow/build-native-plugins-manifest.mjs` | `release.yml` | 原生插件清单 | 插件加载失败 |
| `tools/workflow/sign-native-plugin-mac.mjs` | `release.yml` | 签名后的原生插件 | Gatekeeper 拒绝 |
| `tools/workflow/sign-update-files.mjs` | `release.yml` | 更新文件签名 | 更新校验失败 |
| `tools/workflow/sync-cnb-release.mjs` | `cnb-mirror.yml` | CNB 镜像发布 | 镜像与主发布不一致 |

```mermaid
graph TB
    Dev["开发者本机"] --> Lint["tools/lint 与 Vitest"]
    Dev --> Fake["tools/fake-agent"]
    PR["PR"] --> CI["ci.yml"]
    CI --> Lint
    CI --> Tests["unit / isolated / integration"]
    Cron["每 6 小时"] --> HC["harness-checks.yml"]
    HC --> Check["check.mjs"]
    Check --> Art["harness-checks.json"]
    HC --> Report["report.mjs"]
    Report --> Issue["GitHub Issue"]
    Tag["发布标签"] --> Rel["release.yml"]
    Rel --> Sign["mac-signing / mac-stapler"]
    Rel --> Native["原生插件清单与签名"]
    Rel --> Notice["third-party-notices"]
    Rel --> Upd["sign-update-files"]
    Rel --> Notes["release-notes.mjs"]
    Mirror["cnb-mirror.yml"] --> CNB["sync-cnb-release.mjs"]
    Contrib["contributors.yml"] --> Readme["update-readme.mjs"]
```

**图表源码**
- [check.mjs:1-30](file://tools/harness-checks/check.mjs#L1-L30)
- [report.mjs:1-30](file://tools/harness-checks/report.mjs#L1-L30)
- [test-hygiene.mjs:1-30](file://tools/lint/test-hygiene.mjs#L1-L30)
- [ci.yml](file://.github/workflows/ci.yml)
- [harness-checks.yml](file://.github/workflows/harness-checks.yml)
- [release.yml](file://.github/workflows/release.yml)
- [contributors.yml](file://.github/workflows/contributors.yml)
- [cnb-mirror.yml](file://.github/workflows/cnb-mirror.yml)

## 八、排障清单

### 8.1 harness 检查为什么跳过了某个版本

按顺序排查：

1. **不在范围**：不在 catalog 的更新范围 / 早于最旧版本 / 首选接口超出 `checked` 与“下一大版本”。看日志里 `N versions in range`。
2. **发布不满 6 小时**：`published over 6 h ago` 的数字会告诉你实际有多少个满足。Muse Code 看 `seen` 里的首次看到时间。
3. **不是“新”版本**：只有比“已检查过的最新版本”更新才会被选；首次检查的 harness 只取最新 1 个。
4. **超过每次 3 个**：`NEW_PER_RUN = 3`，其余等下一轮。
5. **已连续失败两次**：`failures >= 2` 不再检查，需要人工确认后清理结果或修复。
6. **版本列表读取失败**：日志有 `::warning::<harness>: its versions could not be read`，本次沿用旧结果。
7. **被 `--only` 排除**：被排除的 harness 保留上一次结果，不会更新。

### 8.2 `codex schema compare` 失败怎么重写裁剪

现象：`compare` 输出若干 `ServerNotification<method=...>.params...` 缺失路径，退出码 1。

处理步骤：

1. 确认失败是“新 Codex 删了/改名了映射依赖的东西”，还是“映射读了新东西”。
2. 用失败的那个 Codex 版本重写裁剪版：

```sh
node tools/harness-checks/codex-schema.mjs write <codex version>
```

3. 查看 `src/agent-host/codex/app-server.schema.json` 的 diff：
   - 若只是**新增**了字段/方法，说明新版本兼容，提交即可；
   - 若是**减少**，说明映射代码需要改，改完再 `write`，并跑相关单测。
4. 如果映射整体迁移到更新的 Codex，应从“映射所针对的最旧版本”重写，而不是从最新版本，否则会丢失对旧版本的支持。
5. 本地复验：

```sh
node tools/harness-checks/codex-schema.mjs compare <generate-json-schema 的输出目录>
```

注意：`write` 会自检“裁剪版与自己的 bundle 是否一致”，自检失败说明裁剪规则本身有问题，不要强行提交。

### 8.3 lint 颜色规则误报怎么加 token

| 场景 | 正确处理 |
| --- | --- |
| 组件里写了 `#1f2937` 或 `rgb(...)` | 在 `src/renderer/src/styles/tokens.css` 定义 token，改用 `var(--token)`；不要在组件里留字面量 |
| `PR #123` 这类 3 位十六进制文本 | 用 ESLint 禁用注释说明“这不是颜色”，不要为了它放宽规则 |
| Tailwind 调色板类（如 `bg-red-500`） | 改为引用 token 的语义类或 `var(--...)`；品牌色也应走 token |
| 品牌 SVG 被 `css-colors.mjs` 报错 | 确认它属于 `BRAND_FILES` 清单；新增品牌图形时要同步加入 |
| `theme-color` meta 报错 | 必须等于对应 `prefers-color-scheme` 下的 `--bg-app`；不要写 `var(...)` |
| CSS 变量“未定义且无回退” | 在 token 文件定义，或加 `var(--x, fallback)`；确认是框架注入变量再加白名单 |
| 对比度不足 | 改 token 值，不要在组件里覆盖颜色 |

### 8.4 `test-hygiene` 报错如何归类到 isolated / integration

| 报错关键词 | 归类 | 动作 |
| --- | --- | --- |
| `mutates module mocks, globals, or process.env` | `isolated` | 加入 `ISOLATED_UNIT_TESTS`（显式文件路径） |
| `calls startTestHost()` | `integration` | 加入 `INTEGRATION_TESTS`；若在 `src/agent-host/integration/` 下则已被通配覆盖 |
| `tests under ... are disallowed` | 删除或迁移 | 改测核心边界；确属安全/隔离/隐私边界才进 `ALLOWED_CORE_EXCEPTIONS` |
| `orphan test file in src/agent-host/ root` | 迁移 | 移到领域子目录或 `src/agent-host/integration/` |
| `React DOM rendering tests are disallowed` | 删除 | 改为非渲染逻辑测试 |
| `locale copy assertions` | 删除 | 文案不做断言 |
| `source-text assertions on .tsx/.css` | 删除 | 不做源文本断言 |
| `wildcard globs in INTEGRATION_TESTS` | 改显式列表 | 只有 `src/agent-host/integration/**/*.test.ts` 允许通配 |
| `listed ... but file does not exist` | 清理清单 | 删掉过期条目 |

### 8.5 `third-party-notices` 因未知许可证失败

不要“放行整个包”，也不要“未知就跳过”。正确做法：

1. 从报错里拿到**精确的 `name@version`**。
2. 核对该版本的实际许可证文本（包内 `LICENSE` 或上游仓库）。
3. 在 `KNOWN_LICENSES` 里新增精确条目，记录许可证类型与判断依据。
4. 重新生成 `third-party-notices.txt`，确认 diff 只新增了该条目。

原因：同一包不同版本可能换许可证；按包名放行会让清单在未来版本上失真，也会让合规审计无法追溯。

### 8.6 其它常见问题

| 现象 | 排查点 |
| --- | --- |
| fake-agent 没起来 | stderr 是否有 `fake-agent: ready, pid ...`；`node` 是否可用；`ELECTRON_RUN_AS_NODE=1` 是否与运行环境匹配 |
| 进程杀不干净 | 是否设置了 `FAKE_AGENT_IGNORE_SIGTERM` / `FAKE_AGENT_SPAWN_CHILD=detached|nested`；这正是测试目标，不是 bug |
| stdin 关闭后进程还在 | `FAKE_AGENT_IGNORE_EOF=1` |
| 场景没生效 | prompt 是否用了 `/scenario <name>` 或 `/<name>`；标志是否被写在文本之后；环境变量是否被标志覆盖 |
| 项目默认值没生效 | `.fake-agent.json` 是否在会话 `cwd`；是否只影响新建会话 |
| 标题/分支名卡住 | `FAKE_AGENT_BRANCH_NAME_GATE` 指向的文件是否被创建 |
| 审批一直不结束 | `permission --withdraw <ms>` 是否被设置；四个选项是否都被客户端渲染 |
| Artifacts 无响应 | 会话是否携带 `kettu*` HTTP MCP server |
| 浏览器场景失败 | server 名是否以 `kettu` 开头；headers 是否传入；用户是否拒绝了新站点 |

**小节源码**
- [check.mjs:120-215](file://tools/harness-checks/check.mjs#L120-L215)
- [report.mjs:30-80](file://tools/harness-checks/report.mjs#L30-L80)
- [codex-schema.mjs:300-380](file://tools/harness-checks/codex-schema.mjs#L300-L380)
- [test-hygiene.mjs:80-175](file://tools/lint/test-hygiene.mjs#L80-L175)
- [css-colors.mjs:60-139](file://tools/lint/css-colors.mjs#L60-L139)
- [css-vars.mjs:150-228](file://tools/lint/css-vars.mjs#L150-L228)
- [options.ts:240-330](file://tools/fake-agent/options.ts#L240-L330)

## 九、结语

`tools/` 不是“杂项脚本堆”，而是三条纪律的载体：

1. **可复现**：fake-agent 把真实 Agent 的不确定性变成脚本化场景，让审批、Artifacts、浏览器、进程树这些难测路径可以在 CI 里稳定断言。
2. **可预警**：harness-checks 在用户遇到问题之前，提前发现新版 harness 的协议破坏；它把“检查失败”与“工具故障”严格区分，避免误伤版本。
3. **可维护**：lint、测试分层、构建插件、发布脚本各自守住一个边界——颜色只从 token 来、测试只测该测的层、产物哈希与许可证在最终字节上计算、密钥只以布尔形式参与决策。

修改这些工具时，最值得坚持的习惯是：**先读对应脚本的头部注释**（每个文件都写明了“它解决什么问题”和命令行用法），再动代码；新增行为优先加环境变量或命令行标志，而不是改默认值——默认值一变，所有既有测试与工作流的语义都会跟着变。

**小节源码**
- [main.ts:1-10](file://tools/fake-agent/main.ts#L1-L10)
- [check.mjs:1-10](file://tools/harness-checks/check.mjs#L1-L10)
- [README.md（harness-checks）:1-10](file://tools/harness-checks/README.md#L1-L10)