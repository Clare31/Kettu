# Tools 工程工具与扩展开发

<cite>
**本文引用文件**
- [package.json](file://package.json)
- [vitest.config.mts](file://vitest.config.mts)
- [eslint.config.mjs](file://eslint.config.mjs)
- [tools/fake-agent/main.ts](file://tools/fake-agent/main.ts)
- [tools/fake-agent/agent.ts](file://tools/fake-agent/agent.ts)
- [tools/fake-agent/options.ts](file://tools/fake-agent/options.ts)
- [tools/fake-agent/scenarios.ts](file://tools/fake-agent/scenarios.ts)
- [tools/fake-agent/turn.ts](file://tools/fake-agent/turn.ts)
- [tools/fake-agent/v2.ts](file://tools/fake-agent/v2.ts)
- [tools/fake-agent/content.ts](file://tools/fake-agent/content.ts)
- [tools/fake-agent/artifacts.ts](file://tools/fake-agent/artifacts.ts)
- [tools/fake-agent/browser.ts](file://tools/fake-agent/browser.ts)
- [tools/fake-agent/side-question.ts](file://tools/fake-agent/side-question.ts)
- [tools/fake-agent/titles.ts](file://tools/fake-agent/titles.ts)
- [tools/harness-checks/README.md](file://tools/harness-checks/README.md)
- [tools/harness-checks/check.mjs](file://tools/harness-checks/check.mjs)
- [tools/harness-checks/common.mjs](file://tools/harness-checks/common.mjs)
- [tools/harness-checks/report.mjs](file://tools/harness-checks/report.mjs)
- [tools/harness-checks/claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [tools/harness-checks/claude-fields.mjs](file://tools/harness-checks/claude-fields.mjs)
- [tools/harness-checks/codex.mjs](file://tools/harness-checks/codex.mjs)
- [tools/harness-checks/codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
- [tools/harness-checks/hosted.mjs](file://tools/harness-checks/hosted.mjs)
- [tools/harness-checks/kettu.mjs](file://tools/harness-checks/kettu.mjs)
- [tools/harness-checks/package.json](file://tools/harness-checks/package.json)
- [tools/lint/eslint-plugin.mjs](file://tools/lint/eslint-plugin.mjs)
- [tools/lint/color-literals.mjs](file://tools/lint/color-literals.mjs)
- [tools/lint/css-colors.mjs](file://tools/lint/css-colors.mjs)
- [tools/lint/css-vars.mjs](file://tools/lint/css-vars.mjs)
- [tools/lint/contrast.mjs](file://tools/lint/contrast.mjs)
- [tools/lint/test-hygiene.mjs](file://tools/lint/test-hygiene.mjs)
- [tools/testing/projects.mjs](file://tools/testing/projects.mjs)
- [tools/testing/projects.d.mts](file://tools/testing/projects.d.mts)
- [tools/build/integrity.ts](file://tools/build/integrity.ts)
- [tools/build/page-runtime.ts](file://tools/build/page-runtime.ts)
- [tools/build/pdfjs-data.ts](file://tools/build/pdfjs-data.ts)
- [tools/build/third-party-notices.ts](file://tools/build/third-party-notices.ts)
- [tools/build/viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [tools/brand/build.mjs](file://tools/brand/build.mjs)
- [tools/brand/dmg-layout.mjs](file://tools/brand/dmg-layout.mjs)
- [tools/brand/fox.mjs](file://tools/brand/fox.mjs)
- [tools/contributors/core.mjs](file://tools/contributors/core.mjs)
- [tools/contributors/update-readme.mjs](file://tools/contributors/update-readme.mjs)
- [tools/contributors/release-notes.mjs](file://tools/contributors/release-notes.mjs)
- [tools/install/package.json](file://tools/install/package.json)
- [tools/usage/update-prices.mjs](file://tools/usage/update-prices.mjs)
- [tools/harnesses/update-versions.mjs](file://tools/harnesses/update-versions.mjs)
- [tools/workflow/mac-signing.mjs](file://tools/workflow/mac-signing.mjs)
- [tools/workflow/mac-stapler.mjs](file://tools/workflow/mac-stapler.mjs)
- [tools/workflow/sign-native-plugin-mac.mjs](file://tools/workflow/sign-native-plugin-mac.mjs)
- [tools/workflow/build-native-plugins-manifest.mjs](file://tools/workflow/build-native-plugins-manifest.mjs)
- [tools/workflow/sign-update-files.mjs](file://tools/workflow/sign-update-files.mjs)
- [tools/workflow/sync-cnb-release.mjs](file://tools/workflow/sync-cnb-release.mjs)
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/drivers.ts](file://src/agent-host/drivers.ts)
- [src/agent-host/agents/claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [src/agent-host/agents/opencode.ts](file://src/agent-host/agents/opencode.ts)
- [src/agent-host/harness-versions.json](file://src/agent-host/harness-versions.json)
- [src/agent-host/usage/prices.json](file://src/agent-host/usage/prices.json)
- [src/agent-host/claude/sdk.ts](file://src/agent-host/claude/sdk.ts)
- [src/agent-host/codex/app-server.schema.json](file://src/agent-host/codex/app-server.schema.json)
- [src/agent-host/mcp-router/router.test.ts](file://src/agent-host/mcp-router/router.test.ts)
- [src/agent-host/plugin-runtime/client.test.ts](file://src/agent-host/plugin-runtime/client.test.ts)
- [src/agent-host/plugin-runtime/files.test.ts](file://src/agent-host/plugin-runtime/files.test.ts)
- [src/agent-host/plugin-runtime/hooks.test.ts](file://src/agent-host/plugin-runtime/hooks.test.ts)
- [src/agent-host/plugin-runtime/network.test.ts](file://src/agent-host/plugin-runtime/network.test.ts)
- [src/plugin-host/plugins.test.ts](file://src/plugin-host/plugins.test.ts)
- [src/shared/artifact-runtime/runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)
- [src/main/island/protocol.ts](file://src/main/island/protocol.ts)
- [src/main/update-keys.json](file://src/main/update-keys.json)
- [src/main/update-sources.ts](file://src/main/update-sources.ts)
- [src/shared/brand.ts](file://src/shared/brand.ts)
- [src/shared/contrast-pairs.json](file://src/shared/contrast-pairs.json)
- [src/renderer/src/styles/tokens.css](file://src/renderer/src/styles/tokens.css)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts)
- [packages/plugin-api/README.md](file://packages/plugin-api/README.md)
- [AGENTS.md](file://AGENTS.md)
</cite>

## 目录

1. [概述](#概述)
2. [tools 目录全景](#tools-目录全景)
3. [fake-agent：脚本化测试智能体](#fake-agent脚本化测试智能体)
4. [harness-checks：Claude Agent SDK 与 Codex 版本巡检](#harness-checksclaude-agent-sdk-与-codex-版本巡检)
5. [lint：静态校验工具链](#lint静态校验工具链)
6. [testing：Vitest 项目划分](#testingvitest-项目划分)
7. [build：构建期插件](#build构建期插件)
8. [brand：品牌与安装包视觉资产](#brand品牌与安装包视觉资产)
9. [contributors：贡献者与发布说明](#contributors贡献者与发布说明)
10. [install：安装目录现状](#install安装目录现状)
11. [usage：价格快照更新](#usage价格快照更新)
12. [harnesses：版本清单更新](#harnesses版本清单更新)
13. [workflow：发版签名与镜像](#workflow发版签名与镜像)
14. [tools/daemon 说明](#toolsdaemon-说明)
15. [扩展开发总览](#扩展开发总览)
16. [扩展：新增 Agent](#扩展新增-agent)
17. [扩展：新增协议驱动](#扩展新增协议驱动)
18. [扩展：新增 MCP 服务器与 Skills](#扩展新增-mcp-服务器与-skills)
19. [扩展：新增插件与 Plugin API 能力](#扩展新增插件与-plugin-api-能力)
20. [扩展：新增 Artifacts 运行时能力](#扩展新增-artifacts-运行时能力)
21. [扩展：新增原生插件](#扩展新增原生插件)
22. [扩展：新增 A 股工具或字段](#扩展新增-a-股工具或字段)
23. [扩展：主题、命令、角色与 Workflow 节点](#扩展主题命令角色与-workflow-节点)
24. [工程质量与验收](#工程质量与验收)
25. [结论](#结论)

## 概述

`tools/` 是一组**独立的 Node.js 工程脚本**，不参与应用运行时打包，但贯穿开发、测试、构建、发版与合规的全过程。它们与 `src/` 的关系可以概括为三类：

1. **测试替身**：`fake-agent` 用脚本化 ACP 智能体替代真实模型，驱动开发与自动化测试。
2. **质量闸门**：`lint`、`testing`、`build` 在 `pnpm lint`、`pnpm test`、`pnpm build` 中强制执行规则；`harness-checks` 在 CI 中独立巡检 Claude Agent SDK 与 Codex 的版本兼容性。
3. **发版供应链**：`workflow`、`harnesses`、`usage`、`contributors`、`brand` 负责签名、公证、版本清单、价格快照、贡献者墙与安装包视觉资产。

所有工具目录都以私有 ESM 包形式存在（`"type": "module"`、`"private": true`），可直接用 Node.js 运行，且多数保持零第三方依赖。仓库要求 Node.js `>=22.13`，并通过 `pnpm` 脚本入口统一调用。

需要特别说明：`tools/daemon/` 在当前仓库中是**空目录**，本页不为其设置功能章节，也不描述任何守护进程功能。

**章节来源**
- [package.json:15-50](file://package.json#L15-L50)
- [tools/fake-agent/package.json:1-4](file://tools/fake-agent/package.json#L1-L4)
- [tools/lint/package.json:1-4](file://tools/lint/package.json#L1-L4)
- [tools/install/package.json:1-4](file://tools/install/package.json#L1-L4)

## tools 目录全景

```mermaid
graph TB
    subgraph Tools["tools 目录"]
        FA["fake-agent<br/>脚本化 ACP 智能体"]
        HC["harness-checks<br/>Claude 与 Codex 版本巡检"]
        LT["lint<br/>ESLint 插件与静态检查"]
        TS["testing<br/>Vitest 项目成员"]
        BD["build<br/>Vite 构建插件"]
        BR["brand<br/>图标与 DMG 资产"]
        CT["contributors<br/>贡献者与发布说明"]
        IN["install<br/>安装元数据"]
        US["usage<br/>模型价格快照"]
        HV["harnesses<br/>版本与兼容清单"]
        WF["workflow<br/>签名、公证、镜像"]
    end
    PNPM["pnpm scripts"] --> LT
    PNPM --> TS
    PNPM --> BD
    GH["GitHub Actions"] --> HC
    GH --> WF
    GH --> CT
    GH --> US
    GH --> HV
    VITE["electron-vite / Vite"] --> BD
    VITEST["Vitest"] --> TS
    HOST["agent-host / main / renderer"] --> FA
    FA --> HOST
```

**图表来源**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/harness-checks/README.md:1-12](file://tools/harness-checks/README.md#L1-L12)
- [tools/build/integrity.ts:1-10](file://tools/build/integrity.ts#L1-L10)
- [tools/testing/projects.mjs:1-8](file://tools/testing/projects.mjs#L1-L8)

下表给出每个子目录的定位与主要入口：

| 目录 | 定位 | 主要入口/文件 | 被谁调用 |
| --- | --- | --- | --- |
| `tools/fake-agent/` | 脚本化 ACP v1/v2 智能体，永不调用模型 | `main.ts`、`agent.ts`、`v2.ts`、`scenarios.ts` | 开发调试、`agent-host` 集成测试 |
| `tools/harness-checks/` | Claude Agent SDK 与 Codex 的版本兼容巡检 | `check.mjs`、`report.mjs`、`claude-code.mjs`、`codex.mjs` 等 11 个文件 | `.github/workflows/harness-checks.yml`、手动运行 |
| `tools/lint/` | ESLint 自定义插件、CSS/颜色/对比度/测试卫生检查 | `eslint-plugin.mjs` 等 6 个脚本 | `pnpm lint` |
| `tools/testing/` | Vitest 项目成员清单 | `projects.mjs`、`projects.d.mts` | `vitest.config.mts`、`test-hygiene.mjs` |
| `tools/build/` | 构建期 Vite 插件 | `integrity.ts`、`page-runtime.ts`、`pdfjs-data.ts`、`third-party-notices.ts`、`viewer-parts.ts` | `electron.vite.config.ts`、`vite.viewers.config.mts` |
| `tools/brand/` | 图标、托盘、README 组合标、DMG 背景 | `build.mjs`、`fox.mjs`、`dmg-layout.mjs` | 手动执行、发版准备 |
| `tools/contributors/` | 贡献者墙与双语发布说明 | `core.mjs`、`update-readme.mjs`、`release-notes.mjs` | GitHub Actions、维护者手动运行 |
| `tools/install/` | 安装期元数据目录 | 仅 `package.json` | 根 `postinstall` 声明 |
| `tools/usage/` | LiteLLM 价格快照裁剪 | `update-prices.mjs` | Release 工作流 |
| `tools/harnesses/` | ACP Registry 版本与兼容清单打包 | `update-versions.mjs` | Release 工作流 |
| `tools/workflow/` | macOS 签名/公证、原生插件清单、更新文件签名、CNB 镜像 | 6 个 `.mjs` 脚本 | Release 工作流 |

**章节来源**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/harness-checks/README.md:1-12](file://tools/harness-checks/README.md#L1-L12)
- [tools/lint/eslint-plugin.mjs:1-8](file://tools/lint/eslint-plugin.mjs#L1-L8)
- [tools/build/third-party-notices.ts:1-12](file://tools/build/third-party-notices.ts#L1-L12)

## fake-agent：脚本化测试智能体

`fake-agent` 是一个**永不调用模型**的 ACP 智能体，用确定性的脚本复现真实智能体的行为：流式文本、工具调用、权限请求、计划、子智能体、失败与鉴权、Artifacts 与浏览器工具等。它的价值在于让 `agent-host` 的会话、线程、渲染与错误路径可以在没有网络、没有账号的情况下被稳定测试。

### 启动与协议选择

`main.ts` 是一切的入口：

- 通过 stdio 运行：`node tools/fake-agent/main.ts`，也可以在 Electron 的 Node.js 下以 `ELECTRON_RUN_AS_NODE=1` 运行。
- `--login` 不启动智能体，而是写入登录标记文件后退出；标记路径由 `FAKE_AGENT_LOGIN_MARKER` 指定，默认位于系统临时目录的 `kettu-fake-agent-login`。
- `--one-session` 模拟 pi-acp 0.0.34 的“每进程只保留一个活跃会话”行为。
- 协议由 `FAKE_AGENT_PROTOCOL` 决定：`v1`（默认）、`v2`、`dual`。`dual` 使用 `agentProtocolRouter().withV1(...).withV2(...)` 同时挂载两代协议。
- 连接通过 `ndJsonStream` 把 `process.stdout` 与 `process.stdin` 包装成 ACP 传输流；连接关闭后默认退出，若设置 `FAKE_AGENT_IGNORE_EOF=1` 则保持存活。

```mermaid
sequenceDiagram
    participant Dev as "开发者或测试"
    participant Main as "fake-agent/main.ts"
    participant V1 as "agent.ts 的 ACP v1"
    participant V2 as "v2.ts 的 ACP v2"
    participant Router as "agentProtocolRouter"
    participant Host as "Kettu agent-host"
    Dev->>Main: node main.ts 与环境变量/参数
    Main->>Main: --login 写入登录标记并退出
    Main->>V1: createFakeAgent(env, log, oneSession)
    Main->>V2: createFakeV2Agent(env, log)
    Main->>Router: dual 时 withV1 与 withV2
    Main->>Host: ndJsonStream(stdout, stdin)
    Host->>V1: initialize 与 session/new
    V1-->>Host: 能力、配置项、可用命令
    Host->>V1: session/prompt
    V1-->>Host: session/update 流（文本、工具、计划、用量）
    V1-->>Host: stopReason
    Host->>V1: session/cancel
    V1-->>Host: cancelled
```

**图表来源**
- [tools/fake-agent/main.ts:1-89](file://tools/fake-agent/main.ts#L1-L89)
- [tools/fake-agent/agent.ts:130-200](file://tools/fake-agent/agent.ts#L130-L200)
- [tools/fake-agent/v2.ts:1-80](file://tools/fake-agent/v2.ts#L1-L80)

### 进程与信号测试开关

`main.ts` 还刻意制造“难清理的进程树”，用于验证 Kettu 的进程回收逻辑：

| 环境变量 | 取值 | 行为 |
| --- | --- | --- |
| `FAKE_AGENT_IGNORE_SIGTERM` | `1` | 注册空的 SIGTERM 处理，模拟拒绝退出的子进程 |
| `FAKE_AGENT_SPAWN_CHILD` | `1` / `detached` / `nested` | 派生常驻子进程；`detached` 让子进程进入独立进程组；`nested` 再派生一个脱离的孙进程 |
| `FAKE_AGENT_IGNORE_EOF` | `1` | stdin 关闭后不退出，验证客户端强制终止 |
| `FAKE_AGENT_AUTH` | `required` | 初始为未登录状态，请求返回鉴权错误 |
| `FAKE_AGENT_LEGACY_MODES` | `1` | 使用旧式会话模式字段 |
| `FAKE_AGENT_FORK_CONFIG` / `FAKE_AGENT_RESUME_CONFIG` | `keep` 等 | 控制分叉/恢复时会话配置的继承策略 |
| `FAKE_AGENT_SYSTEM_PROMPT` | `1` | `session/new` 时向系统提示追加文本 |
| `FAKE_AGENT_SET_CONFIG_MS` | 毫秒 | 设置配置项的固定延迟，模拟“慢吞吞接受设置”的智能体 |
| `FAKE_AGENT_LOGIN_MARKER` | 路径 | `--login` 写入的标记文件位置 |
| `FAKE_AGENT_USAGE` | `unreadable` | 让 `/usage` 报告不可读，覆盖无套餐账号路径 |

**章节来源**
- [tools/fake-agent/main.ts:1-89](file://tools/fake-agent/main.ts#L1-L89)
- [tools/fake-agent/agent.ts:130-200](file://tools/fake-agent/agent.ts#L130-L200)

### ACP v1 智能体（agent.ts）

`agent.ts` 实现 ACP v1 的会话生命周期与更新流，关键设计点包括：

- **会话状态**：`FakeSession` 在 `FakeSessionState` 之上记录已发送更新历史、每次提示的起点、取消控制器、是否被 `--one-session` 结束等；历史上限为 50,000 条，保证 `session/load` 回放可控。
- **项目级默认值**：每个新会话读取工作目录下的 `.fake-agent.json`，可覆盖 `mode`、`model`、`thought`，并可追加模型列表。这模拟真实智能体读取项目配置的行为，修改文件后下一次会话即可生效。
- **模式与默认配置**：内置 `ask`、`code`、`plan` 三种模式；默认模型 `balanced`、思考强度 `medium`、`fast` 与 `ultracode` 关闭。
- **场景标题**：如 `basic-turn`、`permission`、`subagent` 等场景带有固定标题，用于会话列表与标题生成测试。
- **鉴权与登录**：未设置 `FAKE_AGENT_AUTH=required` 时默认已登录；`--login` 写入标记文件后，签出状态可恢复。

**章节来源**
- [tools/fake-agent/agent.ts:1-200](file://tools/fake-agent/agent.ts#L1-L200)

### 场景库与选项

`options.ts` 定义了 41 个场景名称与说明，覆盖了客户端几乎所有可见路径。按用途分组如下：

| 分组 | 场景 |
| --- | --- |
| 流与性能 | `basic-turn`、`long-stream`（200 KB Markdown）、`tool-storm`（500 次工具调用）、`long-turn`、`slow-start` |
| 权限与交互 | `permission`（四种权限选项）、`parallel-permissions`（三请求并发）、`approvals`、`cancel` |
| 失败与鉴权 | `crash`、`error`、`auth-required`、`out-of-credit`、`limit-stop` |
| 历史与上下文 | `large-history`（回放 1000 条）、`recall`、`instructions`、`attachments`、`context`、`usage`、`extra-usage`、`status` |
| 计划与后台 | `plan`、`subagent`、`background`、`agy-daemon`、`requests` |
| 内容渲染 | `all-updates`、`thinking`、`reasoning`、`svg`、`shell`、`chinese`、`report`、`tables`、`content`、`media`、`screenshots` |
| Artifacts 与浏览器 | `artifacts`、`open-site`、`browser` |

每个场景可通过命令行参数微调。`ScenarioOptions` 覆盖了速率、大小、工具调用数量、权限撤回时间、退出码、回放条数、计划步长、请求挂起时间、Artifacts 目标、子会话、流式写入间隔与静默失败等维度：

| 选项 | 用途 |
| --- | --- |
| `rate` / `size` | `long-stream` 的更新速率与字节数 |
| `count` / `paceMs` | `tool-storm` 的调用次数与节奏 |
| `withdrawMs` | `permission` 在指定时间后撤回请求 |
| `exitCode` / `silent` | `crash` 与 `error` 的退出码与静默行为 |
| `entries` | `large-history` 合成的回放条目数 |
| `plain` / `unreadable` | `usage` 的纯文本与不可读报告 |
| `stepMs` | `plan` 每步工具调用时长 |
| `holdMs` / `thenMs` / `atEnd` | `requests`、`error`、`subagent`、`agy-daemon` 的时序控制 |
| `read` / `site` / `type` / `from` | `artifacts` 读取、页面、产物类型与目录来源 |
| `untilCancel` / `child` / `meta` / `execute` | Artifacts 调用来源、元数据与 Code Mode 执行 |
| `write` / `everyMs` | 流式写入 Artifacts 的参数与间隔 |
| `ignoreCancel` | `cancel` 场景是否忽略取消 |

**章节来源**
- [tools/fake-agent/options.ts:1-200](file://tools/fake-agent/options.ts#L1-L200)

### 单轮执行上下文（turn.ts）

`Turn` 是场景脚本唯一可见的执行上下文，负责把场景与客户端隔离开：

- `session`：当前 `FakeSessionState`，含工作目录、标题、轮次、已用 token、模式、模型、MCP 服务器与系统提示追加内容。
- `id`、`options`、`text`、`prompt`、`previousPrompt`：轮次编号、选项、去掉场景命令后的提示文本、原始内容块与上一轮提示。
- `send` / `sendRaw`：发送标准 ACP 更新或“未知更新”，用于验证客户端忽略未知字段。
- `sleep`：带缩放且可被取消提前结束的等待。
- `requestPermission`：支持指定会话（子会话）与撤回超时。
- `registerChild`：把子会话注册到取消链路。
- `signOut`、`exit`、`log`、`messageId`：鉴权、进程退出、日志与消息标识。

`Scenario` 类型统一返回 `StopReason`，因此每个场景的结束语义（`end_turn`、`cancelled`、失败等）与真实协议一致。

**章节来源**
- [tools/fake-agent/turn.ts:1-73](file://tools/fake-agent/turn.ts#L1-L73)

### 场景实现（scenarios.ts）

`scenarios.ts` 是最大的行为库。以 `basic-turn` 为例，它按真实工作节奏依次发送：Markdown 回复、三次读取工具调用、一次编辑（含 diff）、一段说明、一个新测试文件、一次测试命令及输出、结束语，最后上报用量与计划窗口。`sendUsage` 还会附带 `_claude/rateLimit` 元数据，模拟 Claude 适配器的限流窗口。

其他关键实现：

- **权限选项**：`ALL_PERMISSION_OPTIONS` 覆盖 `allow_once`、`allow_always`、`reject_once`、`reject_always` 四种语义。
- **流式分块**：`stream` 以 token 分块发送，支持 `agent` 与 `thought` 两类更新，并在取消时立即返回。
- **用量与计划窗口**：`sendUsage` 把已用 token 限制在 200,000 内，并生成 5 小时/7 天窗口。
- **内容与媒体**：内容常量集中在 `content.ts`，场景只负责编排。

**章节来源**
- [tools/fake-agent/scenarios.ts:1-200](file://tools/fake-agent/scenarios.ts#L1-L200)

### ACP v2 智能体（v2.ts）

`v2.ts` 实现 ACP v2 的“提示确认 → 异步 `state_update`”生命周期，并覆盖 v2 特有概念：

- **配置项**：`mode`、`model`、`fast` 三类 `SessionConfigOption`，含选择与布尔类型。
- **可用命令**：内置 `compact` 命令与 `review` 技能（`type: 'skill'`），用于验证命令/技能展示与调用。
- **状态机**：`running` → `requires_action` → `idle`，并在 `state_update` 中携带后台任务列表（终端与工具调用）。
- **权限主体**：v2 权限请求带 `subject`（例如命令、工作目录、工具调用 ID），而不是仅靠工具调用负载。
- **幂等键**：`idempotencyKey` 映射到已插入的用户消息 ID，验证重复提交处理。
- **回放与错误**：`[v2:error]` 可制造“插入后失败”的异步错误；`replay_complete` 支持历史回放。
- **后台任务**：`bgTerminals` 与 `bgTools` 记录超出前台轮次的后台工作，并支持取消。

**章节来源**
- [tools/fake-agent/v2.ts:1-200](file://tools/fake-agent/v2.ts#L1-L200)

### 专用侧车模块

| 文件 | 作用 |
| --- | --- |
| `content.ts` | 内容常量、token 分块、长 Markdown、命令输出、假文件、CLOCK/SHELL/SVG 等素材 |
| `artifacts.ts` | 通过 Kettu 的 Artifacts 服务创建、修改、读取画布 |
| `browser.ts` | 调用 Kettu 的浏览器工具与打开站点流程 |
| `side-question.ts` | 识别“侧问”提示并给出固定回复，使侧问不打断主轮次 |
| `titles.ts` | 识别标题生成提示并返回脚本化标题 |
| `v2.ts` | ACP v2 智能体与后台任务、权限主体 |

**章节来源**
- [tools/fake-agent/scenarios.ts:1-46](file://tools/fake-agent/scenarios.ts#L1-L46)
- [tools/fake-agent/v2.ts:1-20](file://tools/fake-agent/v2.ts#L1-L20)

## harness-checks：Claude Agent SDK 与 Codex 版本巡检

`harness-checks` 解决一个现实问题：Claude Agent SDK 携带的 Claude Code CLI 与 Codex 的 app-server 协议更新速度远超 Kettu 的发版节奏，而 ACP Registry 并不覆盖这些版本。该工具在独立工作流中**每 6 小时**运行一次，也可手动触发，且**不持有任何厂商凭据**——每项检查都停在“需要登录”的边界之前。

### 设计原则

- 通过 Vite 的模块运行器加载 Kettu 自己的 catalog、安装器、版本比较与内置版本表，确保**安装方式、版本范围与版本顺序与应用完全一致**。
- npm 安装不带安装脚本，装入独立目录；检查进程使用独立 HOME，只继承 `PATH`（Windows 另加系统变量），避免运行器的凭据与设置泄漏进检查。
- 检查结果写入 `harness-checks` 工件，作为已发布兼容清单的输入。
- 检查失败不会让工作流失败；只有工具自身出错（例如 `TypeError`、`ReferenceError`）才失败，避免把脚本故障误判为版本损坏。

**章节来源**
- [tools/harness-checks/README.md:1-6](file://tools/harness-checks/README.md#L1-L6)
- [tools/harness-checks/check.mjs:20-26](file://tools/harness-checks/check.mjs#L20-L26)
- [tools/harness-checks/check.mjs:180-200](file://tools/harness-checks/check.mjs#L180-L200)
- [tools/harness-checks/common.mjs:52-79](file://tools/harness-checks/common.mjs#L52-L79)

### 检查范围

当前 `HARNESSES` 只登记两项：

```js
export const HARNESSES = [claudeCode, codex]
```

因此工件只产出 `claude-code` 与 `codex` 两类结果，不执行任何“首选接口”检查。`interfaces` 字段仍保留在工件结构中，但只为兼容历史报告，当前恒为空。

**章节来源**
- [tools/harness-checks/check.mjs:19-20](file://tools/harness-checks/check.mjs#L19-L20)
- [tools/harness-checks/README.md:3-5](file://tools/harness-checks/README.md#L3-L5)

### 版本挑选规则

| 规则 | 含义 |
| --- | --- |
| 范围内 | Claude Agent SDK 使用 catalog 的更新范围；Codex 使用 catalog 支持的版本范围 |
| 发布满 6 小时 | npm 已有全平台包后再检查 |
| 新版本 | 比历史检查过的都新，每次最多 3 个，最新优先；首次检查只取最新版本 |
| 重试 | 上一次失败且仅失败一次的版本，下次再查；连续两次失败即标记为损坏 |

历史结果来自同分支上一次成功运行的工件；没有工件或工件超过 90 天则重新开始。

**章节来源**
- [tools/harness-checks/README.md:7-14](file://tools/harness-checks/README.md#L7-L14)
- [tools/harness-checks/check.mjs:22-27](file://tools/harness-checks/check.mjs#L22-L27)
- [tools/harness-checks/check.mjs:134-168](file://tools/harness-checks/check.mjs#L134-L168)

### 检查目标与停止点

| Harness | 步骤 | 未登录时的停止点 |
| --- | --- | --- |
| Claude Agent SDK | `install`、`cli`、`initialize`、`types` | `initialize` 之后：继续一轮需要登录 |
| Codex | `install`、`schema`、`initialize`、`models`、`thread` | 临时 `thread/start` 之后：继续一轮需要登录 |

具体检查内容：

- **Claude Agent SDK**：`install` 按应用方式安装 SDK 但不带其自带 CLI；`cli` 按 SDK 声明的 `claudeCodeVersion` 从 npm 安装对应 Claude Code，并定位平台原生程序；`initialize` 通过 SDK 启动该程序，核对版本、模型与命令；`types` 用 `src/agent-host/claude/sdk.ts` 对照新 SDK 声明，检查 Kettu 引用的字段是否仍被声明。字段检查以范围内最老 SDK 为基线，只把“基线声明过、新版本不再声明”的字段视为失败。
- **Codex**：`install` 安装 `@openai/codex` 并核对 `codex --version`；`schema` 用 `codex app-server generate-json-schema --experimental` 生成 schema，与 `src/agent-host/codex/app-server.schema.json` 的“裁剪版”比较——新增内容通过，缺失的方法/字段/变体/值失败；`initialize` 启动 `codex app-server` 并核对 user agent 中的版本；`models` 验证 `model/list` 返回模型；`thread` 验证临时 `thread/start` 返回线程。

**章节来源**
- [tools/harness-checks/README.md:16-24](file://tools/harness-checks/README.md#L16-L24)
- [tools/harness-checks/claude-code.mjs:24-100](file://tools/harness-checks/claude-code.mjs#L24-L100)
- [tools/harness-checks/claude-fields.mjs:1-8](file://tools/harness-checks/claude-fields.mjs#L1-L8)
- [tools/harness-checks/codex.mjs:19-91](file://tools/harness-checks/codex.mjs#L19-L91)
- [tools/harness-checks/codex-schema.mjs:18-21](file://tools/harness-checks/codex-schema.mjs#L18-L21)

### 结果工件

`harness-checks.json` 的字段只增不改：

| 字段 | 含义 |
| --- | --- |
| `generatedAt` | 本次运行开始时间（ISO 8601） |
| `commit` | 检出的代码提交 |
| `results` | 每个 harness 各版本的最新结果，最多 20 条，按 harness 与版本倒序 |
| `interfaces` | 兼容旧报告的字段，当前无首选接口检查，恒为空 |
| `seen` | 无发布时间的厂商版本首次被看到的时间 |

每条结果包含 `harness`、`version`、`publishedAt`、`status`、`step`、`log`（最多 4 KB）、`checkedAt`、`failures`。`failures >= 2` 表示连续失败两次，不再检查。

`check.mjs` 用 `tracked` 集合只保留当前 `HARNESSES` 中的 `claude-code` 与 `codex`：

- 上一轮工件里其他 harness 的 `results`、`interfaces` 与 `seen` 会在合并时被丢弃；
- 用 `--only` 跳过某个 harness 时，保留它上一轮的 `results`；
- 版本超出当前范围的结果会被过滤，每个 harness 最多保留最新 20 条。

**章节来源**
- [tools/harness-checks/README.md:26-67](file://tools/harness-checks/README.md#L26-L67)
- [tools/harness-checks/check.mjs:48-62](file://tools/harness-checks/check.mjs#L48-L62)
- [tools/harness-checks/check.mjs:108-131](file://tools/harness-checks/check.mjs#L108-L131)

### 连续失败与运行方式

```mermaid
flowchart TD
    Start(["工作流启动"]) --> Prev["读取同分支上次成功工件"]
    Prev --> Track["tracked 过滤: 只保留 claude-code 与 codex"]
    Track --> Select["挑选版本: 范围内, 满 6 小时, 新版本, 失败重试"]
    Select --> Install["npm 安装（不带安装脚本）"]
    Install --> Steps["按目标执行检查步骤"]
    Steps --> Pass{"全部通过?"}
    Pass -->|是| Record["记录 pass, failures 归零"]
    Pass -->|否| Fail["记录 fail, failures 加一"]
    Record --> Artifact["写 harness-checks.json"]
    Fail --> Artifact
    Artifact --> Twice{"连续失败至少两次?"}
    Twice -->|是| Issue["report.mjs 开 issue, 仅 main 分支"]
    Twice -->|否| End(["结束"])
    Issue --> End
```

**图表来源**
- [tools/harness-checks/README.md:69-73](file://tools/harness-checks/README.md#L69-L73)
- [tools/harness-checks/README.md:77-91](file://tools/harness-checks/README.md#L77-L91)
- [tools/harness-checks/check.mjs:48-62](file://tools/harness-checks/check.mjs#L48-L62)
- [tools/harness-checks/report.mjs:14-45](file://tools/harness-checks/report.mjs#L14-L45)

当某版本连续失败两次，`report.mjs` 会开一个标题为 `Harness check fails: <harness> <version>` 的 Bug issue，附失败步骤与日志尾部；同一标题的 issue 只会存在一个。`report.mjs` 只处理 `results` 中 `claude-code` 与 `codex` 的条目，不再读取 `interfaces`。只有 `main` 分支会真正开 issue，其他分支只打印将要创建的内容。

常用命令：

| 目的 | 命令形态 |
| --- | --- |
| 全量检查 | `node tools/harness-checks/check.mjs --out harness-checks.json` |
| 单目标单版本 | `node tools/harness-checks/check.mjs --only codex --version <v> --out codex.json` |
| 预演 issue | `GH_REPO=KettuAI/Kettu node tools/harness-checks/report.mjs harness-checks.json --dry-run` |
| 重写/比较 Codex schema | `node tools/harness-checks/codex-schema.mjs write/compare ...` |

**章节来源**
- [tools/harness-checks/README.md:69-91](file://tools/harness-checks/README.md#L69-L91)
- [tools/harness-checks/report.mjs:38-46](file://tools/harness-checks/report.mjs#L38-L46)

### 脚本分工

`tools/harness-checks/` 当前共 11 个文件：

| 文件 | 职责 |
| --- | --- |
| `README.md` | 检查范围、版本规则、工件字段与运行命令 |
| `check.mjs` | 运行入口、版本挑选、步骤编排、`tracked` 过滤与工件写出 |
| `common.mjs` | 日志、进程运行、npm 查询、JSON-RPC 客户端与检查环境 |
| `report.mjs` | 连续失败时创建/复用 issue，只处理 `claude-code` 与 `codex` |
| `kettu.mjs` | 通过 Vite 模块运行器加载 catalog、安装器、版本比较与 `BUNDLED` 版本表 |
| `hosted.mjs` | 首选接口检查的共享上下文与 `beyondCatalog` 辅助；当前 `HARNESSES` 未启用此类检查 |
| `claude-code.mjs` | Claude Agent SDK 的安装、CLI、初始化与类型检查编排 |
| `claude-fields.mjs` | Kettu 引用的 SDK 字段与声明对照 |
| `codex.mjs` | Codex 安装、schema、初始化、模型与线程检查 |
| `codex-schema.mjs` | schema 裁剪的写入与比较 |
| `package.json` | 私有 ESM 包声明 |

`kettu.mjs` 加载的模块固定为 catalog、安装器、命令查找、Node 版本判断、版本比较与 `BUNDLED`；它不再加载任何厂商连接代码，检查所需的“应用侧行为”只来自这些模块。

**章节来源**
- [tools/harness-checks/kettu.mjs:1-45](file://tools/harness-checks/kettu.mjs#L1-L45)
- [tools/harness-checks/check.mjs:8-20](file://tools/harness-checks/check.mjs#L8-L20)
- [tools/harness-checks/README.md:73-91](file://tools/harness-checks/README.md#L73-L91)
- [tools/harness-checks/package.json:1-4](file://tools/harness-checks/package.json#L1-L4)

## lint：静态校验工具链

`pnpm lint` 不是一条 ESLint 命令，而是一条**由六个检查器串联的质量管线**：一个 ESLint 插件加五个独立脚本。任一检查失败即退出码 1。

```mermaid
flowchart LR
    L["pnpm lint"] --> E["eslint --cache ."]
    E --> R1["no-color-literals"]
    E --> R2["no-unstable-store-selector"]
    L --> CC["css-colors.mjs"]
    L --> CV["css-vars.mjs"]
    L --> CT["contrast.mjs"]
    L --> TH["test-hygiene.mjs"]
    CC --> TK["tokens.css 与 theme-color"]
    CV --> DF["已定义变量集合"]
    CT --> PR["contrast-pairs.json"]
    TH --> PJ["testing/projects.mjs"]
    R1 --> X["任一失败: 退出码 1"]
    R2 --> X
    TK --> X
    DF --> X
    PR --> X
    PJ --> X
```

**图表来源**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/lint/eslint-plugin.mjs:1-8](file://tools/lint/eslint-plugin.mjs#L1-L8)
- [tools/lint/css-colors.mjs:1-12](file://tools/lint/css-colors.mjs#L1-L12)
- [tools/lint/contrast.mjs:1-25](file://tools/lint/contrast.mjs#L1-L25)
- [tools/lint/test-hygiene.mjs:1-10](file://tools/lint/test-hygiene.mjs#L1-L10)

### ESLint 自定义插件（eslint-plugin.mjs）

插件包含两条规则：

| 规则 | 目标 | 关键行为 |
| --- | --- | --- |
| `no-color-literals` | 禁止渲染层字符串/模板字面量里的硬编码颜色 | 检查字符串字面量与模板元素，命中十六进制、颜色函数、Tailwind 调色板工具类等即报告 |
| `no-unstable-store-selector` | 禁止 Zustand 选择器返回每次新分配的引用 | 识别 `useXxxStore` 调用，剥离 TS 断言与可选链，检测对象/数组字面量、`new Set/Map/Array/Date`、`map/filter/flatMap/toSorted/toReversed/flat/split`、`Object.keys/values/entries/fromEntries`、`Array.from`；若已用 `useShallow` 包裹则放行 |

第二条规则的目标是避免 React 19 下因快照不稳定触发 **#185 无限更新循环**。报告信息会建议“提升为模块级稳定常量”或“用 `useShallow()` 包裹”。

**章节来源**
- [tools/lint/eslint-plugin.mjs:1-200](file://tools/lint/eslint-plugin.mjs#L1-L200)

### 颜色字面量识别（color-literals.mjs）

这是所有颜色规则的共同内核，导出令牌文件路径 `TOKEN_FILE = 'src/renderer/src/styles/tokens.css'` 与统一报错文案。识别范围包括：

- **十六进制**：3/4/6/8 位，并通过“前置分隔符”判断避免把 `#root`、`#1234` 误判为颜色；在 CSS 中 `#add {` 视为选择器。
- **颜色函数**：`rgb/rgba/hsl/hsla/hwb/lab/lch/oklab/oklch`，以及带色彩空间参数的 `color(...)`。
- **Tailwind 调色板工具类**：如 `bg-blue-500`、`text-rose-600/50`，覆盖常用颜色前缀与 50–950 色阶。
- **CSS 命名色**：仅在颜色属性、仅含颜色的自定义属性、SVG 颜色属性中识别，避免误判普通文本。

**章节来源**
- [tools/lint/color-literals.mjs:1-161](file://tools/lint/color-literals.mjs#L1-L161)

### CSS/HTML/SVG 扫描（css-colors.mjs）

ESLint 不读样式表与标记文件，因此该脚本独立扫描 `src/renderer/**` 下的 `.css`、`.html`、`.svg`：

- 跳过令牌文件本身与品牌绘制文件（应用图标各变体、狐狸、字形等 18 个 SVG）。
- 对 HTML 的 `<meta name="theme-color">` 做额外校验：其值必须等于对应配色方案的 `--bg-app`；未声明 `prefers-color-scheme` 的按浅色处理。
- 输出 `path:line:col message`，发现任何问题即退出码 1。

**章节来源**
- [tools/lint/css-colors.mjs:1-139](file://tools/lint/css-colors.mjs#L1-L139)

### 未定义 CSS 变量（css-vars.mjs）

该脚本扫描 `.css`、`.ts`、`.tsx`，收集“已定义变量”后反向查找**无回退值的未定义引用**：

- 定义来源：CSS 声明、`@property` 注册、TS 计算属性键、运行时 `style.setProperty`。
- 允许外部变量：精确名 `--spacing`、`--anchor-width`、`--available-height`、`--available-width`、`--transform-origin`、`--collapsible-panel-height`；前缀 `--tw-`、`--font-`、`--xy-`、`--rf-`、`--diffs-`、`--radix-`、`--shiki-`、`--katex-`、`--cm-`。
- 只报告 `var(--x)`（无逗号回退）与 Tailwind v4 的 `bg-(--x)` 简写；带 fallback 的引用视为安全。
- 注释与字符串会被剥离但保留换行，保证行列号准确。

**章节来源**
- [tools/lint/css-vars.mjs:1-200](file://tools/lint/css-vars.mjs#L1-L200)

### 对比度（contrast.mjs）

对比度检查把“主题令牌”当作可验证契约：

1. 解析 `tokens.css` 的三个块：`:root, [data-theme='light']`、`@media (prefers-color-scheme: dark)` 下的 `:root:not([data-theme='light'])`、以及 `[data-theme='dark']`。
2. 两个深色块必须**逐项一致**，缺失或不同都会报告。
3. 前景/背景配对来自 `src/shared/contrast-pairs.json` 的 `groups`、`minRatio` 与 `exempt`；默认阈值 4.5:1，控件填充 3:1。
4. 半透明填充会与 `--bg-app`、`--bg-sidebar`、`--bg-surface` 三个不透明底层合成，取最差结果。
5. 禁用态按 WCAG 豁免，但设计上仍保持克制。
6. 应用在安装主题时复用同一份配对数据，确保第三方主题与内置主题同一标准。

**章节来源**
- [tools/lint/contrast.mjs:1-200](file://tools/lint/contrast.mjs#L1-L200)
- [src/shared/contrast-pairs.json](file://src/shared/contrast-pairs.json)

### 测试卫生（test-hygiene.mjs）

该脚本把 `AGENTS.md` 的测试约定变成可执行规则：

| 规则 | 说明 |
| --- | --- |
| 禁止目录 | `renderer/features`、`components`、`app`、`viewers`、`lib`、`stores`、`main/island`、`agent-host/vendor-usage`、`harnesses`、`model-requests`、`tools/` 下不允许测试，除非在允许例外清单中 |
| 例外须存在 | 安全/隔离/隐私/登录边界例外文件必须真实存在 |
| 禁止通配 | `INTEGRATION_TESTS` 只允许 `src/agent-host/integration/**/*.test.ts` 使用通配，其余必须逐条列出 |
| 根目录配对 | `src/agent-host/*.test.ts` 必须与同名源文件 1:1 配对，否则视为孤儿测试 |
| 禁止 React DOM 渲染测试 | 命中 `react-dom` 导入即报错 |
| 禁止渲染层文案断言 | 渲染层测试不得从 `@shared/locales/` 导入文案 |
| 禁止源码文本断言 | 不得读取 `.tsx`/`.css` 内容做断言 |
| `startTestHost` 归属 | 调用 `startTestHost()` 的测试必须列入 `INTEGRATION_TESTS` |
| 全局变更归属 | 使用 `vi.mock/resetModules/stubGlobal/stubEnv` 或修改 `process.env` 的测试必须列入 `ISOLATED_UNIT_TESTS` |

**章节来源**
- [tools/lint/test-hygiene.mjs:1-175](file://tools/lint/test-hygiene.mjs#L1-L175)
- [AGENTS.md](file://AGENTS.md)

## testing：Vitest 项目划分

`tools/testing/projects.mjs` 是 `vitest.config.mts` 与 `test-hygiene.mjs` 的**唯一事实来源**，只导出两个显式清单，不使用粗粒度目录通配；`projects.d.mts` 提供对应的类型声明。

- `INTEGRATION_TESTS`：会启动完整 AgentHost、真实 git/子进程、QuickJS 引擎或多套接字加密网络服务器的重测试。
- `ISOLATED_UNIT_TESTS`：会修改模块 mock、全局对象或 `process.env` 的单元测试，必须在隔离子线程中运行。

`pnpm test:unit` 运行 `unit` 与 `isolated` 两个项目；`pnpm test:integration` 只运行 `integration`。这样快速 `unit` 池可以保持 `isolate: false`，而不会被跨文件状态污染。

| 项目 | 成员来源 | 运行特征 | 典型成员 |
| --- | --- | --- | --- |
| `unit` | 未被列入两个清单的普通单元测试 | 非隔离、追求速度 | 共享纯函数、解析器、校验器 |
| `isolated` | `ISOLATED_UNIT_TESTS` | 隔离工作线程 | `bots/*`、`main/ipc`、`sqlite`、`process-tree`、`stores/*-isolation`、`artifact-runtime` |
| `integration` | `INTEGRATION_TESTS` | 冷启动 fork、真实进程 | `agent-host/integration/**`、`sessions`、`claude/connection`、`pi/connection`、`acp/antigravity`、`session-router`、`plugin-runtime/*`、`plugin-host/plugins` |

当前 `INTEGRATION_TESTS` 的连接测试只包含 `src/agent-host/claude/connection.test.ts`、`src/agent-host/pi/connection.test.ts` 与 `src/agent-host/acp/antigravity.test.ts`，不再包含 OpenCode 连接测试。

**章节来源**
- [tools/testing/projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)
- [tools/testing/projects.d.mts:1-2](file://tools/testing/projects.d.mts#L1-L2)
- [package.json:20-50](file://package.json#L20-L50)
- [vitest.config.mts](file://vitest.config.mts)
- [tools/lint/test-hygiene.mjs:10-40](file://tools/lint/test-hygiene.mjs#L10-L40)

## build：构建期插件

`tools/build/` 提供五个 Vite 插件，分别解决“完整性校验、页面运行时、PDF.js 数据、第三方声明、语言按需加载”五类构建问题。

```mermaid
graph LR
    EV["electron-vite 构建"] --> INT["integrity<br/>写入 SRI sha384"]
    EV --> PR["page-runtime<br/>virtual:kettu-page-runtime"]
    EV --> PDF["pdfjs-data<br/>assets/pdfjs/"]
    EV --> TPN["third-party-notices<br/>第三方声明"]
    VV["viewers 构建"] --> VP["viewer-parts<br/>parts.json"]
    INT --> OUT["out/"]
    PR --> OUT
    PDF --> OUT
    TPN --> OUT
    VP --> OUT
```

**图表来源**
- [tools/build/integrity.ts:1-35](file://tools/build/integrity.ts#L1-L35)
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)
- [tools/build/third-party-notices.ts:1-20](file://tools/build/third-party-notices.ts#L1-L20)
- [tools/build/viewer-parts.ts:1-20](file://tools/build/viewer-parts.ts#L1-L20)

| 插件 | 输入 | 输出 | 关键约束 |
| --- | --- | --- | --- |
| `integrity.ts` | 构建后的 `index.html` 与其引用的脚本/样式 | 带 `integrity="sha384-..."` 的 HTML | 只在 `apply: 'build'` 生效；哈希按文件实际字节计算；已有 `integrity` 的标签不重复写入 |
| `page-runtime.ts` | Artifacts 运行时入口模块（导出 `start(config)`） | 虚拟模块 `virtual:kettu-page-runtime` 的 IIFE 文本 | 目标 `es2022`、压缩、`write: false`；把入口依赖加入监听；文本含 `</script` 直接抛错 |
| `pdfjs-data.ts` | `pdfjs-dist` 包的 `cmaps`、`standard_fonts`、`wasm` | `assets/pdfjs/` 下保持原文件名 | cmaps 保留 `.bcmap` 与 LICENSE；标准字体保留 `.pfb/.ttf` 与 LICENSE；wasm 保留 `*_nowasm_fallback.js` 与 JBIG2/OPENJPEG LICENSE；开发服务器同路径响应 |
| `third-party-notices.ts` | 主/预加载/渲染包中有代码的包、`?modulePath` 引入的包、electron-builder 打包的运行时依赖、Electron | `out/third-party-notices.txt` | 每个包只出现一次，含版本、许可证与许可证/声明文件；无许可证且无已知映射的包会让构建失败 |
| `viewer-parts.ts` | viewers 构建产物中的 chunk、CSS、动态导入 | `parts.json` | 为每个 viewer 记录“始终加载的文件”和“每种语言额外加载的文件”；排除主题、WASM 引擎等未使用 chunk |

`third-party-notices.ts` 还有两处合规细节：`KNOWN_LICENSES` 只对精确的 `name@version` 生效，避免新包被静默放过；渲染层适配的智能体图标单独登记为 `Harness artwork`（Apache-2.0 AND MIT），并在 Electron 声明中附加 Chromium 许可证位置说明。

**章节来源**
- [tools/build/integrity.ts:1-35](file://tools/build/integrity.ts#L1-L35)
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)
- [tools/build/third-party-notices.ts:1-200](file://tools/build/third-party-notices.ts#L1-L200)
- [tools/build/viewer-parts.ts:1-86](file://tools/build/viewer-parts.ts#L1-L86)

## brand：品牌与安装包视觉资产

`tools/brand/build.mjs` 以 Electron 的离屏渲染为“绘图引擎”，从一个 SVG 狐狸图形生成全平台品牌资产。它的输入只有三样：`fox.mjs` 的几何绘制、`snowfield-day.jpg` 的日间雪原插画、`src/shared/brand.ts` 的文字标路径与组合标几何。

| 输出类别 | 说明 |
| --- | --- |
| 应用图标 | 多套配色变体（ink、paper、orange-flat、origami 系列等）；macOS 采用 Icon Composer 文档，由系统绘制 Liquid Glass 圆角 |
| Linux 图标 | 1024 画布上 824 px 圆角方块，带柔和投影，兼容旧版网格 |
| Windows 图标 | 方块铺满画布，自带圆角 |
| 托盘图标 | 品牌字形与单色字形 |
| 渲染层资产 | 图标、狐狸、深浅色字形 |
| README 组合标 | 图标 + 文字标，可指定字号与颜色 |
| DMG 背景 | 雪原插画 + 图标行后方暖光/白纱 + 五枚狐狸爪印（由灰蓝渐变到狐狸橙） |
| 首次启动引导卡 | 双语“系统设置 → 隐私与安全性 → 仍要打开”步骤，带盾牌图标 |

DMG 的 Finder 窗口布局由 `dmg-layout.mjs` 统一定义：640×420 点、图标 128 点、文字 13 点，应用图标中心 `(180, 188)`、Applications 中心 `(460, 188)`；`electron-builder.yml` 的 dmg 配置必须与之一致。

`fox.mjs` 的绘制以 974 px 方块为基准，缩放到 1024 px 画布并留 32 px 内边距；使用连续圆角、多组线性/径向渐变、模糊与合成滤镜来表现狐狸头部与纸张折叠的光影。该文件被 `css-colors.mjs` 列为品牌白名单，因此可以保留自身颜色而不触发颜色字面量规则。

**章节来源**
- [tools/brand/build.mjs:1-200](file://tools/brand/build.mjs#L1-L200)
- [tools/brand/dmg-layout.mjs:1-11](file://tools/brand/dmg-layout.mjs#L1-L11)
- [tools/brand/fox.mjs:1-148](file://tools/brand/fox.mjs#L1-L148)
- [src/shared/brand.ts](file://src/shared/brand.ts)
- [tools/lint/css-colors.mjs:15-40](file://tools/lint/css-colors.mjs#L15-L40)

## contributors：贡献者与发布说明

`tools/contributors/` 把“开源生态贡献”量化并写回 README，同时生成双语发布说明。核心逻辑集中在 `core.mjs` 的纯函数中，便于测试与复用。

### 生态仓库与统计口径

默认生态仓库包括主仓库、iOS、Android、鸿蒙、中继、插件、工作流、主题共 8 个；主仓库始终置顶。系统会从组织公开仓库列表中发现新增业务仓库并追加，但排除私有、归档、禁用、Fork、关闭 Issues 与 `.github` 简介仓库。

贡献值权重：

| 贡献类型 | 权重 |
| --- | --- |
| 代码提交 | 1 |
| 已合并 PR | 5 |
| 已解决关闭的公开 Issue | 2 |
| 已采纳的开启中公开 Issue | 1 |

`EXCLUDED_LOGINS` 排除官方自动化账号、机器人与系统保留账号；带 `needs-info`、`invalid`、`duplicate`、`wontfix` 标签的开启中 Issue 暂不计入。头像只允许来自 `https://avatars.githubusercontent.com`，避免第三方追踪。

### README 更新（update-readme.mjs）

- 令牌解析顺序：`CONTRIBUTORS_TOKEN` → `GITHUB_TOKEN` → `GH_TOKEN` → 本地 `gh auth token`。
- 分页读取 GitHub REST，支持解析 `Link` 头的 `rel="next"`；遇到单仓库 Actions Token 跨仓 403/404 时降级为匿名只读访问。
- 支持 `--primary`、`--repos`、`--repo`、`--no-discover`、`--check`、`--dry-run`、`--json`、`--allow-shrink`。
- 并发上限 4，降低突发请求触发二级限流的概率。
- 幂等更新 `README.md` 与 `README.zh-CN.md` 中 `<!-- contributors:start -->` 与 `<!-- contributors:end -->` 之间的头像墙；`assertSafeContributorUpdate` 防止异常缩水。

### 发布说明（release-notes.mjs）

- 支持按 git 区间（`--from`/`--to`）或指定 PR/Issue 编号（`--numbers`）提取。
- 从提交主题中识别 PR 编号，通过 GraphQL 的 `closingIssuesReferences` 解析关联 Issue。
- 输出每条 PR/Issue 的外部 `@login` 致谢，以及英文 `## What changed` + 中文 `## 中文` 的平铺双语草稿。
- 维护者可在单版本致谢中排除维护者账号，贡献者墙则保留维护者。

**章节来源**
- [tools/contributors/core.mjs:1-200](file://tools/contributors/core.mjs#L1-L200)
- [tools/contributors/update-readme.mjs:1-200](file://tools/contributors/update-readme.mjs#L1-L200)
- [tools/contributors/release-notes.mjs:1-200](file://tools/contributors/release-notes.mjs#L1-L200)

## install：安装目录现状

`tools/install/` 在当前快照中**仅有一个 `package.json`**（ESM、私有、无脚本）。根 `package.json` 的 `postinstall` 仍声明了 `install-electron && node tools/install/app-deps.mjs`，但快照中未包含 `app-deps.mjs`。

这意味着：

- 文档不为该目录虚构功能；
- 在干净检出上执行 `pnpm install` 时，应确认安装脚本是否随仓库提供；
- 若需要恢复安装期依赖处理，应按根 `postinstall` 的声明补齐入口，并确保其幂等、可离线失败可诊断。

**章节来源**
- [tools/install/package.json:1-4](file://tools/install/package.json#L1-L4)
- [package.json:20-50](file://package.json#L20-L50)

## usage：价格快照更新

`update-prices.mjs` 在 Release 构建前抓取 LiteLLM 的模型价格表，裁剪成 Kettu 计费所需的极小快照，写入 `src/agent-host/usage/prices.json`。应用**从不联网取价**，因此每个发行版都携带发布当天的价格。

| 环节 | 行为 |
| --- | --- |
| 数据源 | LiteLLM 的 `model_prices_and_context_window.json` |
| 过滤 | 仅 `mode === 'chat'` 且同时有输入/输出价格的模型 |
| 归一化 | 去方括号后缀、去提供方前缀、去 effort 后缀、去日期后缀；与应用的 `normalizeModel` 保持一致 |
| 去重 | 无前缀名优先；同类中按名称字典序取第一个，保证同一列表裁剪结果稳定 |
| 价格字段 | `input`、`output`、`cacheRead`、`cacheWrite`，可选 `cacheWrite1h` |
| 输出 | `{ asOf, models }`，按模型名排序 |
| `--if-changed` | 模型价格完全一致时不改文件 |
| 失败策略 | 抓取失败保留已提交快照，并以 `::warning::` 提示，不阻断发版 |

**章节来源**
- [tools/usage/update-prices.mjs:1-103](file://tools/usage/update-prices.mjs#L1-L103)
- [src/agent-host/usage/prices.json](file://src/agent-host/usage/prices.json)

## harnesses：版本清单更新

`update-versions.mjs` 在发版前刷新 `src/agent-host/harness-versions.json`，内容由三部分组成：

1. **ACP Registry 裁剪版**：`bundle()` 只接受 `claude-acp`、`codex-acp`、`pi-acp`、`gemini`、`antigravity-acp`、`omp` 六个条目。每个条目只保留 `id`、`version` 与 `distribution`；`distribution` 仅保留 `npx.package`、`uvx.package` 与按平台排序的 `binary`（`archive`、`cmd`、`args`、`sha256`）。Registry 当日清单缺少其中某个 id 时，该条目不会写入。
2. **`kettu` 自有版本**：只保留 `claude-code`，即 Registry 未列出、由 Kettu 自行安装的 harness 版本；该工具原样保留已提交的版本。
3. **`manifest` 签名兼容清单**：从下载服务取回，用应用内置的 `harnesses.current` 与 `harnesses.next` 公钥验证 Ed25519 签名；`sequence` 必须为正整数且不得低于已提交版本，否则保留旧清单。

当前文件中的 Registry 条目为 `antigravity-acp`、`claude-acp`、`codex-acp`、`gemini`、`pi-acp`，`kettu` 中只有 `claude-code`；这正是“按当日 Registry 清单裁剪 + 只保留 claude-code 自有版本”的结果。

其他约束：

- Registry 拉取失败时保留已提交的 Registry 版本并告警。
- 输出前用仓库 Prettier 配置格式化，保证通过 `format:check`。
- 清单签名使用 base64url 校验格式，签名长度必须为 64 字节。

**章节来源**
- [tools/harnesses/update-versions.mjs:62-80](file://tools/harnesses/update-versions.mjs#L62-L80)
- [tools/harnesses/update-versions.mjs:82-150](file://tools/harnesses/update-versions.mjs#L82-L150)
- [tools/harnesses/update-versions.mjs:160-189](file://tools/harnesses/update-versions.mjs#L160-L189)
- [src/agent-host/harness-versions.json](file://src/agent-host/harness-versions.json)
- [src/main/update-keys.json](file://src/main/update-keys.json)

## workflow：发版签名与镜像

`tools/workflow/` 是发版流水线中最敏感的部分：它决定 macOS 是否用 Developer ID 签名、如何公证、如何签名更新文件与原生插件清单，以及如何把 Release 镜像到 CNB。

| 脚本 | 职责 |
| --- | --- |
| `mac-signing.mjs` | 根据“哪些密钥已设置”决定是否签名与用哪种公证方式，写入 `$GITHUB_OUTPUT` |
| `mac-stapler.mjs` | 公证后校验票据；对 Apple 票据服务的 68 号错误做有限重试 |
| `sign-native-plugin-mac.mjs` | 对独立分发的 Tier 3 原生插件二进制做 Developer ID 签名与公证 |
| `build-native-plugins-manifest.mjs` | 生成并签名 `native-plugins-manifest.json`，与客户端字节级一致 |
| `sign-update-files.mjs` | 为更新清单、安装脚本与校验和文件生成 `.sig` |
| `sync-cnb-release.mjs` | 将 GitHub 正式 Release 原子镜像到 CNB |

### macOS 签名决策（mac-signing.mjs）

密钥被分为三组，每组必须**全有或全无**：

| 组 | 密钥 | 用途 |
| --- | --- | --- |
| 证书 | `CSC_LINK`、`CSC_KEY_PASSWORD` | Developer ID 签名 |
| API Key | `APPLE_API_KEY`、`APPLE_API_KEY_ID`、`APPLE_API_ISSUER` | `notarytool` API Key 公证（优先） |
| Apple ID | `APPLE_ID`、`APPLE_APP_SPECIFIC_PASSWORD`、`APPLE_TEAM_ID` | Apple ID 公证 |

决策逻辑：

- 三组全无 → 不签名，构建走 ad-hoc 签名，更新以 Link 模式下载磁盘映像。
- 有证书且有 API Key → `signed=true`、`notarize=api-key`；若 Apple ID 也存在则提示未使用。
- 有证书且有 Apple ID → `notarize=apple-id`。
- 只有证书没有公证凭据、只有公证凭据没有证书、或某组只设置了一部分 → 直接失败，避免“半配置”产出不可信构建。
- 工作流只传 `HAS_<NAME>=true|false`，从不传密钥值；非 `true/false` 视为工作流错误。

### 票据校验（mac-stapler.mjs）

`validateTicket` 调用 `xcrun stapler validate`，超时 60 秒。退出码 **68** 表示票据暂不可取，最多重试 3 次，等待 10 秒、20 秒；其他错误立即失败，避免对畸形应用做无意义重试。

### 原生插件签名（sign-native-plugin-mac.mjs）

- 仅当 `MAC_SIGNED=true` 时执行 Developer ID 签名与公证；否则保持 ad-hoc 并写出 `notarized: false`。
- 从 `CSC_LINK` 读取 `.p12`（支持 base64、`file://`、本地路径），创建临时 keychain，导入证书并设置分区列表，授权 `codesign` 与 `security` 使用。
- 解析 `Developer ID Application: Name (TEAMID)` 身份；`codesign` 使用 hardened runtime 与安全时间戳；随后 `notarytool` 公证。
- 可通过 `--meta` 写出 `{ notarized, signingIdentity }`，供发布阶段组装清单。
- 结束时恢复用户 keychain 列表并清理临时目录。

### 原生插件清单（build-native-plugins-manifest.mjs）

该脚本必须与客户端 `src/main/native-plugins/manifest.ts` 的规范化 JSON 与签名规则**字节级一致**：

| 项 | 规则 |
| --- | --- |
| 规范化 JSON | 递归按键字典序、剔除 `undefined`、数组保序 |
| 条目二进制签名 | `sign("kettu-island\n" + binaryBytes, UPDATE_SIGNING_KEY)` |
| 清单签名 | `sign("kettu-native-plugins-manifest-v1\n" + canonicalJson(unsigned), UPDATE_SIGNING_KEY)` |
| 公钥 | `src/main/update-keys.json` 的 `release.current` |
| 协议版本 | 从 `src/main/island/protocol.ts` 解析 `ISLAND_PROTOCOL`，避免脚本与客户端漂移 |
| 下载地址 | 镜像 `https://download.kettu.sh` 与 GitHub Releases，路径与 `releaseFileUrl` 一致 |
| 校验 | 产出前用公钥反向验签，私钥不匹配直接失败 |
| 元数据 | 版本号白名单校验、二进制非空、SHA-256、大小、平台/架构、许可证、公证状态、双语描述 |

### 更新文件签名（sign-update-files.mjs）

- 只接受文件名匹配 `latest*.yml`、`install.sh`、`kettu-daemon-sha256sums.txt` 的文件，防止任意文件被冒充。
- 签名消息为“文件名 + 换行 + 文件字节”，因此文件不能被改名复用。
- `UPDATE_SIGNING_KEY` 必须是 Ed25519 PKCS#8 PEM；缺失、类型错误或当前公钥不接受签名都会直接失败。
- 每个文件旁写出 `<file>.sig`，内容为签名 base64 加换行。

### CNB 镜像（sync-cnb-release.mjs）

把 GitHub 正式 Release 原子镜像到 `cnb.cool`，步骤为：

1. 下载全部资产并校验字节数与 SHA-256；
2. 以草稿创建（或幂等复用）对应标签的 Release；
3. 按 CNB OpenAPI 三步预签名并发上传，先大文件、最后清单与签名文件；
4. 校验 CNB 侧资产数量与字节数完全匹配后再转正，并按真值更新 `make_latest`；
5. 用匿名请求验收公网直链与 HTTP 206 Range；
6. 滚动清理超出保留窗口（默认 30 个版本）的旧附件。

脚本内置退避重试（3 次，间隔 3/6 秒）与并发池（默认 3），并区分标签前缀（如 `v` 与 `android-v`），清理时保护草稿、预发布、当前版本与 `latest`。

**章节来源**
- [tools/workflow/mac-signing.mjs:1-145](file://tools/workflow/mac-signing.mjs#L1-L145)
- [tools/workflow/mac-stapler.mjs:1-47](file://tools/workflow/mac-stapler.mjs#L1-L47)
- [tools/workflow/sign-native-plugin-mac.mjs:1-200](file://tools/workflow/sign-native-plugin-mac.mjs#L1-L200)
- [tools/workflow/build-native-plugins-manifest.mjs:1-200](file://tools/workflow/build-native-plugins-manifest.mjs#L1-L200)
- [tools/workflow/sign-update-files.mjs:1-64](file://tools/workflow/sign-update-files.mjs#L1-L64)
- [tools/workflow/sync-cnb-release.mjs:1-200](file://tools/workflow/sync-cnb-release.mjs#L1-L200)
- [src/main/island/protocol.ts](file://src/main/island/protocol.ts)
- [src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)
- [src/main/update-keys.json](file://src/main/update-keys.json)
- [src/main/update-sources.ts](file://src/main/update-sources.ts)

## tools/daemon 说明

`tools/daemon/` 在当前仓库中为**空目录**。本页不为其设置功能章节，也不描述任何守护进程、后台服务或常驻进程能力。若未来该目录出现实现，应以实际文件为准另行成章。

**章节来源**
- [package.json:20-50](file://package.json#L20-L50)

## 扩展开发总览

Kettu 的扩展面可以分成七层：智能体目录、协议驱动、MCP 与 Skills、插件与 Plugin API、Artifacts 运行时、原生插件、A 股研究与界面扩展。每一层都遵循同一套方法：

1. **先定义契约**：类型、能力声明、错误语义、版本字段。
2. **再落实现**：在唯一的注册点挂载，避免多处硬编码。
3. **最后补测试**：优先复用 `fake-agent` 与 `harness-checks`，把外部不确定性挡在 CI 外。

```mermaid
flowchart TD
    A["确定扩展面"] --> B["修改共享契约与类型"]
    B --> C["在主进程或 agent-host 注册"]
    C --> D["渲染层接入 UI 与状态"]
    D --> E["补 fake-agent 场景或单元测试"]
    E --> F["跑 pnpm lint 与 pnpm test"]
    F --> G["发版工具与签名清单同步"]
```

**图表来源**
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/drivers.ts](file://src/agent-host/drivers.ts)
- [tools/testing/projects.mjs:1-47](file://tools/testing/projects.mjs#L1-L47)

## 扩展：新增 Agent

新增一个智能体不是“加一个图标”，而是同时打通**定义、目录、驱动、安装、版本与检查**五件事。

### 落地步骤

1. **定义**：在 `src/agent-host/agents/` 新增 `<id>.ts`。该文件描述智能体的身份、安装渠道、启动命令、协议类型、能力范围、登录方式与版本来源。现有的 50 余个定义均在此目录，可作为模板。
2. **登记目录**：在 `src/agent-host/catalog.ts` 注册。catalog 是安装器与版本顺序的唯一来源，`harness-checks` 也直接加载它，因此任何“只在渲染层写死”的智能体都不会被巡检覆盖。
3. **接入驱动**：若智能体使用 ACP，复用现有 ACP 驱动；若使用厂商私有协议，按下一节新增 `AgentDriver` 并在 `src/agent-host/drivers.ts` 注册。
4. **版本与安装**：确保 `src/agent-host/harness-versions.json` 能表达其安装方式（Registry 的 `npx`/`uvx`/`binary`，或 `kettu` 自有版本）。若需要兼容清单放行新版本，同步签名清单流程。
5. **巡检**：在 `tools/harness-checks/` 为新 Agent 增加检查模块（参考 `claude-code.mjs` 与 `codex.mjs`），并在 `check.mjs` 的 `HARNESSES` 中登记；同时更新 README 的检查表、工件字段与 `report.mjs` 的显示名映射。若该 Agent 无法在未登录前验证或不需要 npm 安装，应明确写入“不在当前巡检范围”，不能只在渲染层补图标。
6. **端到端验证**：用 `fake-agent` 的对应场景验证会话、权限、取消、历史与错误路径。

```mermaid
flowchart TD
    A["agents/<id>.ts 定义"] --> B["catalog.ts 登记"]
    B --> C{"协议是否已有驱动?"}
    C -->|是| D["复用 drivers.ts 中的驱动"]
    C -->|否| E["实现 AgentDriver 并在 drivers.ts 注册"]
    D --> F["harness-checks 增加或复用检查"]
    E --> F
    F --> G["harness-versions.json 与签名清单"]
    G --> H["fake-agent 端到端验证"]
```

**图表来源**
- [src/agent-host/agents/claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [src/agent-host/agents/opencode.ts](file://src/agent-host/agents/opencode.ts)
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/drivers.ts](file://src/agent-host/drivers.ts)
- [src/agent-host/harness-versions.json](file://src/agent-host/harness-versions.json)

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 智能体有稳定 `id`、显示名、图标、安装方式与版本来源 | `src/agent-host/agents/<id>.ts` | catalog 单元测试；渲染层智能体选择器快照由 `pnpm typecheck` 覆盖 |
| catalog 能列出该智能体、其安装器与版本顺序 | `src/agent-host/catalog.ts` | `harness-checks` 通过 Vite 模块运行器加载 catalog 验证 |
| 会话能初始化、提示、取消、恢复/分叉 | `src/agent-host/drivers.ts` 或现有驱动 | `src/agent-host/integration/**` 集成测试；`fake-agent` 场景 |
| 版本范围可被巡检 | `tools/harness-checks/check.mjs` 与目标检查模块 | 单版本 `--only` 运行；工件字段完整 |
| 发版时版本清单包含该智能体 | `src/agent-host/harness-versions.json`、`tools/harnesses/update-versions.mjs` | 运行 `update-versions.mjs` 后 diff 仅含预期变化 |

### 验收清单

- [ ] `pnpm typecheck` 与 `pnpm lint` 通过。
- [ ] `fake-agent` 能完成一次该智能体协议下的完整轮次。
- [ ] 若纳入巡检，`harness-checks --only claude-code|codex --version <v>` 能跑到“需要登录”边界；若未纳入，README 明确说明原因。
- [ ] `harness-versions.json` 中该智能体的安装方式与 catalog 一致。
- [ ] 渲染层图标、名称、登录状态与错误文案可正确展示。
- [ ] 不在渲染层硬编码版本号或安装命令。

**章节来源**
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/drivers.ts](file://src/agent-host/drivers.ts)
- [src/agent-host/agents/claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [src/agent-host/agents/opencode.ts](file://src/agent-host/agents/opencode.ts)
- [tools/harness-checks/README.md:1-24](file://tools/harness-checks/README.md#L1-L24)

## 扩展：新增协议驱动

当智能体不使用 ACP，或需要对 ACP 做厂商级适配时，需要新增 `AgentDriver`。驱动的本质是**把 Kettu 的会话模型映射到对方的线程模型**，并把对方的错误、权限与流式更新翻译回统一事件。

### 落地步骤

1. **确定线程模型**：一问一答、每会话一进程、单进程多线程、还是多路复用连接。映射关系必须显式写清：Kettu 会话 ↔ 对方会话/线程/进程。
2. **实现契约**：初始化与能力协商、会话创建/加载/恢复/分叉、提示与流式更新、取消、权限请求与应答、配置项、MCP 服务器、可用命令与技能、鉴权、用量、关闭与进程回收。
3. **注册**：在 `src/agent-host/drivers.ts` 挂载，确保 catalog 中的智能体可以按协议解析到该驱动。
4. **错误语义**：把对方的错误码映射为统一的“鉴权需要登录、额度不足、限流、内部错误、取消”等类别；`fake-agent` 的 `error`、`auth-required`、`out-of-credit`、`limit-stop` 场景可作为对照。
5. **测试**：优先用 `fake-agent` 的 v1/v2/dual 三种协议模式覆盖；若驱动对应纳入巡检的 Claude Agent SDK 或 Codex 版本，再用 `harness-checks` 做版本级验证。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 会话创建返回稳定的会话句柄与能力 | 新驱动模块 + `src/agent-host/drivers.ts` | `fake-agent` 初始化与会话测试 |
| 流式更新按顺序、可取消、可结束 | 驱动事件映射层 | `fake-agent` 的 `cancel`、`long-stream`、`tool-storm` |
| 权限请求带选项并支持撤回 | 驱动权限适配 | `fake-agent` 的 `permission`、`parallel-permissions` |
| 恢复/分叉遵守配置继承策略 | 驱动会话持久化 | `fake-agent` 的 fork/resume 环境开关 |
| 错误可分类且可重试 | 驱动错误映射 | `fake-agent` 的鉴权/额度/限流场景 |
| 进程树可被完整回收 | 驱动关闭与进程组处理 | `FAKE_AGENT_SPAWN_CHILD` 与 `IGNORE_SIGTERM` 场景 |

### 验收清单

- [ ] 线程模型映射有明确文档，且并发会话不会串流。
- [ ] 取消后不再发送更新，进程在超时内退出。
- [ ] 权限撤回、拒绝、始终允许三类结果均被正确处理。
- [ ] 鉴权失败能触发登录流程并在登录后重试成功。
- [ ] 集成测试列入 `INTEGRATION_TESTS`，不污染快速 `unit` 池。
- [ ] 若属于当前巡检范围，`harness-checks` 能在真实版本上跑到“需要登录”边界。

**章节来源**
- [src/agent-host/drivers.ts](file://src/agent-host/drivers.ts)
- [tools/fake-agent/turn.ts:30-73](file://tools/fake-agent/turn.ts#L30-L73)
- [tools/fake-agent/options.ts:1-46](file://tools/fake-agent/options.ts#L1-L46)
- [tools/testing/projects.mjs:10-22](file://tools/testing/projects.mjs#L10-L22)

## 扩展：新增 MCP 服务器与 Skills

MCP 服务器与 Skills 都是“让智能体获得额外能力”的入口，但方向相反：MCP 是 Kettu 把工具暴露给智能体，Skills 是智能体向 Kettu 通告可调用的技能/命令。

### MCP 服务器

1. **定义服务器**：确定传输方式（stdio/HTTP）、启动命令、环境变量、工具清单与权限要求。
2. **注入会话**：在 `session/new`（及 `load`/`resume`/`fork`）时把服务器列表传给智能体；`fake-agent` 的会话状态已能记录 `mcpServers`，可用于验证注入。
3. **路由工具调用**：由 `src/agent-host/mcp-router/` 统一路由与鉴权，避免每个驱动各自实现。
4. **权限与安全**：高危工具必须走权限请求；网络访问与文件访问遵循插件运行时的网络/文件边界。
5. **测试**：`src/agent-host/mcp-router/router.test.ts` 覆盖路由；`fake-agent` 验证会话注入与工具调用展示。

### Skills

1. **通告**：在 ACP v2 中通过可用命令列表通告，`type: 'skill'`；`fake-agent` 已内置 `review` 技能示例。
2. **调用**：技能可能以命令形式输入，也可能由智能体自行选择；渲染层需要展示名称、描述与输入提示。
3. **权限**：技能触发的工具调用仍走统一权限链路。
4. **测试**：用 `fake-agent` 的 v2 命令/技能列表验证展示与调用。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| MCP 服务器在会话创建时完整注入 | 驱动 `session/new` 参数构造 | `fake-agent` 会话状态中的 `mcpServers` |
| 工具调用经统一路由与权限 | `src/agent-host/mcp-router/` | `mcp-router/router.test.ts` |
| 技能/命令可被列出并调用 | 驱动可用命令通告 + 渲染层命令入口 | `fake-agent` v2 的 `compact` 与 `review` |
| 网络/文件访问受边界约束 | 插件运行时网络与文件模块 | `plugin-runtime/network.test.ts`、`files.test.ts` |
| 未知工具/未知命令有明确错误 | 路由与命令分发层 | 单元测试与 `fake-agent` 的 `all-updates` |

### 验收清单

- [ ] MCP 服务器在新建、恢复、分叉会话中均被注入。
- [ ] 高危工具必须弹出权限请求，拒绝后不执行。
- [ ] 技能在命令面板可见，描述与输入提示正确。
- [ ] 未安装/启动失败的 MCP 服务器有可诊断错误，不拖垮会话。
- [ ] 路由测试位于 `isolated` 项目，避免全局 mock 泄漏。

**章节来源**
- [src/agent-host/mcp-router/router.test.ts](file://src/agent-host/mcp-router/router.test.ts)
- [src/agent-host/plugin-runtime/network.test.ts](file://src/agent-host/plugin-runtime/network.test.ts)
- [src/agent-host/plugin-runtime/files.test.ts](file://src/agent-host/plugin-runtime/files.test.ts)
- [tools/fake-agent/v2.ts:70-110](file://tools/fake-agent/v2.ts#L70-L110)
- [tools/fake-agent/turn.ts:10-30](file://tools/fake-agent/turn.ts#L10-L30)

## 扩展：新增插件与 Plugin API 能力

插件体系由三部分组成：`packages/plugin-api` 的类型契约、`src/agent-host/plugin-runtime` 的运行时能力、`src/plugin-host` 的宿主加载与生命周期。

### 落地步骤

1. **扩展契约**：在 `packages/plugin-api/index.d.ts` 增加新能力、类型与权限声明；同步 `packages/plugin-api/README.md`，说明版本兼容与迁移。
2. **实现运行时**：在 `src/agent-host/plugin-runtime/` 增加对应模块（客户端、文件、钩子、网络等），确保每项能力都有明确边界与超时。
3. **宿主接入**：由 `src/plugin-host/` 负责加载、隔离与卸载；新能力必须能在插件卸载后彻底释放。
4. **示例插件**：更新 `packages/plugin-api/sample/`，保证示例可运行且覆盖新能力。
5. **版本与声明**：若能力涉及权限，必须在插件清单中声明；破坏性变更需要提升 API 版本并保留兼容层。
6. **测试**：`plugin-runtime/*.test.ts` 覆盖运行时；`src/plugin-host/plugins.test.ts` 覆盖加载与生命周期。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 新能力有类型、权限与错误语义 | `packages/plugin-api/index.d.ts`、`README.md` | 类型检查 `pnpm typecheck:plugin-api` |
| 能力在运行时可用且有边界 | `src/agent-host/plugin-runtime/` | `client.test.ts`、`hooks.test.ts`、`network.test.ts`、`files.test.ts` |
| 插件加载/卸载不泄漏资源 | `src/plugin-host/` | `plugins.test.ts` |
| 示例插件可运行 | `packages/plugin-api/sample/` | 手动运行示例 + 类型检查 |
| 权限最小化且可审计 | 插件清单与宿主权限校验 | 拒绝未声明权限的调用 |

### 验收清单

- [ ] 新 API 在示例插件中可编译、可运行。
- [ ] 未声明权限的调用被拒绝并给出明确错误。
- [ ] 插件卸载后定时器、监听器、子进程全部释放。
- [ ] 破坏性变更提升版本并有迁移说明。
- [ ] `pnpm typecheck` 与插件相关测试全部通过。

**章节来源**
- [packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts)
- [packages/plugin-api/README.md](file://packages/plugin-api/README.md)
- [src/plugin-host/plugins.test.ts](file://src/plugin-host/plugins.test.ts)
- [src/agent-host/plugin-runtime/client.test.ts](file://src/agent-host/plugin-runtime/client.test.ts)
- [src/agent-host/plugin-runtime/hooks.test.ts](file://src/agent-host/plugin-runtime/hooks.test.ts)
- [src/agent-host/plugin-runtime/network.test.ts](file://src/agent-host/plugin-runtime/network.test.ts)
- [src/agent-host/plugin-runtime/files.test.ts](file://src/agent-host/plugin-runtime/files.test.ts)

## 扩展：新增 Artifacts 运行时能力

Artifacts 是“在受控页面里运行可视化产物”的机制。运行时被打包成一个独立的 IIFE 脚本，由服务端放在每个 Artifacts HTML 的最前面；页面通过全局 `__kettuRuntime` 暴露 `start(config)`。

### 落地步骤

1. **扩展运行时 API**：在共享的 Artifacts 运行时模块中增加能力，保持 `start(config)` 入口稳定。
2. **构建接入**：`tools/build/page-runtime.ts` 以该入口为 `lib.entry` 打包为 IIFE，目标 `es2022`、压缩、不写盘；任何包含 `</script` 的产物会直接失败。
3. **服务端注入**：服务端把脚本放到 Artifacts 页面最前，确保运行时先于页面脚本执行。
4. **安全边界**：运行时不得直接访问 Node API；所有能力通过受控消息通道暴露；对消息来源、参数与生命周期做校验。
5. **假数据验证**：用 `fake-agent` 的 `artifacts` 场景创建/修改/读取产物，覆盖 `document`、`slides`、`sheet` 与流式写入。
6. **测试**：`src/shared/artifact-runtime/runtime.test.ts` 覆盖运行时；`artifacts-isolation.test.ts` 覆盖隔离；构建侧由 `pnpm build` 验证注入。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 运行时以 `start(config)` 启动且无 Node 依赖 | 共享 Artifacts 运行时模块 | `artifact-runtime/runtime.test.ts` |
| 构建产出单个 IIFE，且不含 `</script` | `tools/build/page-runtime.ts` | `pnpm build` 失败即拦截 |
| 服务端在页面最前注入运行时 | 处理 Artifacts 页面的服务端逻辑 | 打开产物页面检查执行顺序 |
| 产物之间相互隔离 | 运行时消息通道与沙箱 | `artifacts-isolation.test.ts` |
| 创建/读取/写入/流式写入可用 | `fake-agent` 的 `artifacts` 场景 | `--write`、`--every`、`--execute` 参数组合 |

### 验收清单

- [ ] 新能力不引入 Node/Electron API。
- [ ] 运行时脚本可被 CSP 与完整性策略接受。
- [ ] 流式写入在大产物下不阻塞主线程。
- [ ] 产物异常不会影响主窗口。
- [ ] `pnpm lint` 的 `css-vars` 与 `contrast` 对新 UI 仍通过。

**章节来源**
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)
- [src/shared/artifact-runtime/runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)
- [tools/fake-agent/options.ts:100-200](file://tools/fake-agent/options.ts#L100-L200)
- [tools/fake-agent/scenarios.ts:1-46](file://tools/fake-agent/scenarios.ts#L1-L46)

## 扩展：新增原生插件

原生插件（Tier 3）是独立分发的平台二进制，当前 `native/` 下包含 `browser-host`、`ios-device`、`ios-usb-capture`、`island` 与 `mcp-bridge` 五个方向。它们不随主应用打包，而是通过签名清单下载、校验并启动。

### 落地步骤

1. **建立原生目录**：在 `native/<name>/` 实现二进制，明确协议版本、能力与平台/架构。
2. **协议版本**：若涉及 Dynamic Island，必须同步 `src/main/island/protocol.ts` 的 `ISLAND_PROTOCOL`，因为发版脚本会从该文件解析并写入清单。
3. **清单条目**：在 `tools/workflow/build-native-plugins-manifest.mjs` 的条目结构中表达 id、名称、版本、平台、架构、二进制名、大小、SHA-256、镜像/GitHub 地址、协议范围、签名、许可证与双语描述。
4. **签名与公证**：macOS 使用 `tools/workflow/sign-native-plugin-mac.mjs`；未启用 `MAC_SIGNED` 时保持 ad-hoc 并标记未公证。
5. **客户端校验**：`src/main/native-plugins/manifest.ts` 必须能验证清单签名与二进制签名，并在下载后校验 SHA-256。
6. **测试**：验证清单规范化 JSON 字节级一致、签名验签、版本比较、下载地址与协议版本。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 二进制签名覆盖“名称 + 字节” | `build-native-plugins-manifest.mjs`、`manifest.ts` | 反向验签自检 |
| 清单签名覆盖规范化 JSON | 同上 | 公钥验签与序列号单调性 |
| 下载地址与客户端一致 | `build-native-plugins-manifest.mjs`、`src/main/update-sources.ts` | 单元测试/手工比对 |
| 协议版本不漂移 | `src/main/island/protocol.ts` | 发版脚本解析并在清单中比对 |
| 公证状态真实 | `sign-native-plugin-mac.mjs` 的元数据 | 无签名演练构建 `notarized: false` |
| Windows/其他平台降级明确 | 清单平台/架构字段 | 平台矩阵检查 |

### 验收清单

- [ ] 清单与二进制签名均能用内置公钥验证。
- [ ] 篡改任一字节都会导致校验失败。
- [ ] 旧协议版本客户端会拒绝新插件，并给出可读错误。
- [ ] 未公证构建在 macOS 上有明确提示。
- [ ] 下载失败可重试，且不会执行未校验文件。

**章节来源**
- [tools/workflow/build-native-plugins-manifest.mjs:1-200](file://tools/workflow/build-native-plugins-manifest.mjs#L1-L200)
- [tools/workflow/sign-native-plugin-mac.mjs:1-200](file://tools/workflow/sign-native-plugin-mac.mjs#L1-L200)
- [src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)
- [src/main/island/protocol.ts](file://src/main/island/protocol.ts)
- [src/main/update-sources.ts](file://src/main/update-sources.ts)

## 扩展：新增 A 股工具或字段

A 股能力是本地研究工具，不是交易通道。所有股票档案、交易预案、研究论点与研究摘要都以**本地 JSON/Markdown 文件**保存在工作区根目录或用户数据目录，不存在远端服务；研究输出必须在界面与导出物中声明“不构成投资建议”。

### 术语约定

| 术语 | 含义 |
| --- | --- |
| 股票档案 | 个股的基础身份与长期资料，保存在本地文件 |
| 板块 / 概念 | 个股所属的行业板块与主题概念 |
| 交易预案 | 面向未来操作的本地计划文件 |
| 研究论点 | 支持或反对某标的的论据集合 |
| 身位 | 板块/概念语境下的相对位置描述，具体取值由共享类型约束 |
| 会话阶段 | 研究会话在流程中的阶段标记 |
| 研究摘要 | 对一次研究的结构化总结 |
| 大盘复盘 | 对整体市场的回顾记录 |
| 工作区根目录 | 当前项目的工作区顶层目录，本地文件默认落点 |

### 工具调用链

新增 A 股工具的调用链必须完整经过以下环节，任何一步都不能在渲染层“抄近路”：

```mermaid
flowchart LR
    Def["ASHARE_TOOLS 工具定义"] --> Val["validateAshareToolCall 参数校验"]
    Val --> Run["runAshareToolCall 执行"]
    Run --> Store["工作区根目录或用户数据目录<br/>本地 JSON / Markdown"]
    Run --> Shared["src/shared 共享类型与提及解析"]
    Shared --> UI["renderer features/ashare 与 sidebar/stock-*"]
    UI --> State["stores/stocks.ts 状态"]
    State --> Def
```

**图表来源**
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)

### 落地步骤（新增工具）

1. **定义工具**：在 `ASHARE_TOOLS` 中增加工具名、描述、参数 schema 与返回结构；工具名是模型与 UI 的共同契约。
2. **参数校验**：在 `validateAshareToolCall` 中校验必填字段、枚举、路径与大小限制，拒绝越界路径与非法代码。
3. **执行**：在 `runAshareToolCall` 中实现读写与业务逻辑；所有文件操作限定在工作区根目录或用户数据目录内。
4. **共享类型**：在 `src/shared/ashare-stocks.ts` 等共享模块中定义类型，确保主进程、agent-host 与渲染层使用同一结构。
5. **提及与记忆**：若工具涉及股票提及，更新 `src/shared/ashare-mentions.ts`；若涉及上下文记忆，更新 `src/shared/stock-memory.ts`。
6. **渲染层**：在 `src/renderer/src/features/ashare/` 增加展示与操作入口；侧边栏相关入口位于 `src/renderer/src/features/sidebar/stock-*`；状态集中在 `src/renderer/src/stores/stocks.ts`。
7. **测试**：共享解析与校验放在 `src/shared` 或 `src/agent-host` 的允许测试目录；渲染层不写文案断言与 DOM 渲染测试。

### 落地步骤（新增字段）

1. **共享类型先行**：在共享类型中增加字段，明确可选性、默认值与迁移策略。
2. **本地文件兼容**：旧文件缺字段时必须可读；写入时保留未知字段，避免破坏用户数据。
3. **工具与 UI 同步**：`ASHARE_TOOLS` 的返回结构、`runAshareToolCall` 的读写、渲染层展示三处同时更新。
4. **提及解析**：若字段参与 `@股票` 提及或研究上下文，必须同步 `ashare-mentions.ts` 与 `stock-memory.ts`。
5. **测试**：覆盖“旧文件读取、字段缺省、字段迁移、非法值拒绝”。

### 契约—实现—测试

| 契约（必须成立） | 实现落点（必改文件） | 测试与验证 |
| --- | --- | --- |
| 工具有唯一名称、schema 与返回结构 | `src/shared/ashare-stocks.ts` 的 `ASHARE_TOOLS` | 工具定义单元测试；类型检查 |
| 非法参数在写入前被拒绝 | `validateAshareToolCall` | 校验单元测试（缺字段、越界路径、非法代码） |
| 执行只访问允许目录 | `runAshareToolCall`、`src/main/ashare-actions.ts`、`src/main/ashare-stocks.ts` | 路径越界测试；工作区根目录/用户数据目录用例 |
| 共享类型与文件格式一致 | `src/shared/ashare-stocks.ts` | 旧文件兼容测试；字段迁移测试 |
| 提及与记忆能识别新字段 | `src/shared/ashare-mentions.ts`、`src/shared/stock-memory.ts` | 提及解析测试；上下文注入测试 |
| UI 能展示并编辑，且不绕过校验 | `src/renderer/src/features/ashare/`、`sidebar/stock-*`、`stores/stocks.ts` | 状态测试；手工验收；不得使用渲染层文案断言 |
| 研究输出声明不构成投资建议 | 研究摘要、交易预案、导出的 Markdown | 文案检查与导出物验收 |

### 验收清单

- [ ] 新工具在 `ASHARE_TOOLS`、校验、执行、共享类型、UI 五处一致。
- [ ] 越界路径、非法股票代码、超大文件被拒绝且有可读错误。
- [ ] 旧版本本地文件可读，新字段有默认值。
- [ ] `@` 提及与研究会话能正确带入新字段。
- [ ] 所有研究输出含“不构成投资建议”声明。
- [ ] 不引入任何远端行情或交易服务。

**章节来源**
- [src/shared/ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts](file://src/shared/stock-memory.ts)
- [src/main/ashare-stocks.ts](file://src/main/ashare-stocks.ts)
- [src/main/ashare-actions.ts](file://src/main/ashare-actions.ts)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)

## 扩展：主题、命令、角色与 Workflow 节点

这四类扩展共享一个原则：**契约在共享层，展示在渲染层，校验在工具链**。

### 主题

主题由令牌文件 `src/renderer/src/styles/tokens.css` 定义，必须包含三个块：浅色 `:root, [data-theme='light']`、媒体查询深色、`[data-theme='dark']`。两个深色块必须逐项一致；前景/背景配对必须满足 `src/shared/contrast-pairs.json` 的阈值。

落地步骤：

1. 在令牌文件中新增/修改变量，保持三块同步。
2. 若新增前景/背景组合，更新 `contrast-pairs.json` 的 `groups`、`minRatio` 或 `exempt`。
3. 运行 `node tools/lint/contrast.mjs` 与 `node tools/lint/css-colors.mjs`。
4. 若主题对外分发，确保安装主题复用同一配对数据（应用会以同一标准校验）。
5. 品牌绘制文件若要保留自身颜色，只能加入 `css-colors.mjs` 的品牌白名单，不得放宽全局规则。

| 契约 | 实现落点 | 测试 |
| --- | --- | --- |
| 三块令牌一致 | `src/renderer/src/styles/tokens.css` | `contrast.mjs` 深色块比较 |
| 对比度达标 | `src/shared/contrast-pairs.json` | `contrast.mjs` 合成与比值计算 |
| 无硬编码颜色 | 渲染层 CSS/HTML/SVG | `eslint-plugin.mjs` 与 `css-colors.mjs` |
| 变量有定义或回退 | 样式与组件 | `css-vars.mjs` |

验收清单：

- [ ] `pnpm lint` 全绿。
- [ ] 深浅色切换无闪烁、无遗漏变量。
- [ ] 第三方主题与内置主题使用同一对比度标准。
- [ ] `theme-color` 与 `--bg-app` 一致。

### 命令

命令通过 ACP 会话通告给客户端，ACP v2 中区分 `command` 与 `skill` 两类；`fake-agent` 已内置 `compact` 与 `review` 作为参照。

落地步骤：

1. 在驱动的可用命令通告中加入命令名、描述与输入提示。
2. 在渲染层命令入口展示并分发；未知命令必须有明确错误。
3. 命令触发的工具调用走统一权限与审计。
4. 用 `fake-agent` v2 验证列表与调用。

| 契约 | 实现落点 | 测试 |
| --- | --- | --- |
| 命令名稳定、描述可读 | 驱动可用命令通告 | `fake-agent` v2 命令列表 |
| 输入提示可选、类型明确 | 驱动命令定义 | 类型检查 |
| 未知命令不崩溃 | 渲染层分发 | 单元测试 |

验收清单：

- [ ] 命令在会话中可见且可执行。
- [ ] 输入参数缺失时给出提示而非静默失败。
- [ ] 命令执行受权限与审计约束。

### 角色

“角色”指智能体在会话中承担的身份/人格元数据。它应定义在智能体定义与 catalog 元数据中，由渲染层展示，驱动层不感知具体角色语义。

落地步骤：

1. 在智能体定义中增加角色标识、显示名与描述。
2. 在 catalog 中保持唯一性与可检索。
3. 渲染层在会话创建/切换时展示；不得在渲染层硬编码角色列表。
4. 用类型检查与 catalog 单元测试保证不重复、不缺失。

| 契约 | 实现落点 | 测试 |
| --- | --- | --- |
| 角色有稳定标识与显示名 | `src/agent-host/agents/<id>.ts` | 类型检查 |
| catalog 可枚举且唯一 | `src/agent-host/catalog.ts` | catalog 单元测试 |
| 渲染层只读展示 | 渲染层会话/智能体选择器 | 手工验收 |

验收清单：

- [ ] 角色切换不改变底层协议行为。
- [ ] 角色标识不重复。
- [ ] 未识别角色有降级展示。

### Workflow 节点

工作流画布使用 `@xyflow/react` 渲染。节点扩展应遵循“共享定义 → 渲染注册 → 执行/校验”的三段式：

1. **共享定义**：节点类型、端口、配置 schema、序列化格式在共享层定义，保证保存/加载稳定。
2. **渲染注册**：在渲染层节点注册表中登记组件与图标；未知节点类型必须能降级显示。
3. **执行与校验**：节点执行前校验配置；失败时定位到具体节点与字段，不破坏整张图。
4. **持久化**：新增字段必须可选，旧图可读；删除字段需迁移。
5. **测试**：共享 schema 单元测试、执行器边界测试、保存/加载往返测试。

| 契约 | 实现落点 | 测试 |
| --- | --- | --- |
| 节点 schema 可序列化、可迁移 | 共享工作流类型模块 | schema 单元测试、往返测试 |
| 渲染层可注册新节点 | 渲染层节点注册表与画布 | 手工验收、未知类型降级 |
| 执行前校验配置 | 节点执行/校验层 | 非法配置测试 |
| 失败可定位 | 执行错误结构 | 错误信息包含节点 ID 与字段 |

验收清单：

- [ ] 旧工作流文件可打开并保存。
- [ ] 未知节点类型不导致画布崩溃。
- [ ] 节点配置错误有可读提示。
- [ ] 新增节点不绕过 `pnpm typecheck` 与 `pnpm lint`。

**章节来源**
- [src/renderer/src/styles/tokens.css](file://src/renderer/src/styles/tokens.css)
- [src/shared/contrast-pairs.json](file://src/shared/contrast-pairs.json)
- [tools/lint/contrast.mjs:1-120](file://tools/lint/contrast.mjs#L1-L120)
- [tools/lint/css-colors.mjs:1-60](file://tools/lint/css-colors.mjs#L1-L60)
- [tools/lint/color-literals.mjs:1-20](file://tools/lint/color-literals.mjs#L1-L20)
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/agents/claude-code.ts](file://src/agent-host/agents/claude-code.ts)
- [tools/fake-agent/v2.ts:70-110](file://tools/fake-agent/v2.ts#L70-L110)
- [package.json:90-170](file://package.json#L90-L170)

## 工程质量与验收

扩展完成后，建议按以下顺序自检，避免“功能可用但质量闸门失败”：

1. **类型**：`pnpm typecheck`（含 node、web、tools、shared、plugin-api 五个子项）。
2. **格式**：`pnpm format:check`。
3. **静态检查**：`pnpm lint`（ESLint + 颜色 + 变量 + 对比度 + 测试卫生）。
4. **测试**：`pnpm test:unit` 快速回归，`pnpm test:integration` 覆盖进程/网络/宿主边界。
5. **构建**：`pnpm build` 验证 SRI、页面运行时、PDF.js 数据、第三方声明与 viewers 分片。
6. **外部兼容**：`node tools/harness-checks/check.mjs --only claude-code|codex --version <v>`。
7. **发版工具**：在预演环境运行 `update-versions.mjs`、`update-prices.mjs` 与签名脚本，确认无意外 diff。

常见失败与定位：

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| `contrast.mjs` 报深色块不一致 | 只改了一个深色块 | 同步媒体查询块与 `[data-theme='dark']` |
| `css-colors.mjs` 报 `theme-color` | meta 未等于 `--bg-app` | 改为对应方案的 `--bg-app`，并声明 `prefers-color-scheme` |
| `css-vars.mjs` 报未定义变量 | 拼写错误或变量只在运行时注入 | 修正拼写，或加入外部前缀白名单（谨慎） |
| `test-hygiene` 报禁止目录 | 在 UI/工具目录新增测试 | 迁移到核心边界目录，或加入允许例外（需真实边界） |
| `unit` 池偶发串状态 | 测试修改了全局 mock/env | 加入 `ISOLATED_UNIT_TESTS` |
| 构建报“某包无许可证” | 新依赖未声明 license | 补充声明或加入精确的 `KNOWN_LICENSES` |
| macOS 公证失败 68 | 票据服务暂不可用 | `mac-stapler.mjs` 自动重试；仍失败则重跑 |
| 清单验签失败 | 私钥与内置公钥不匹配 | 检查 `UPDATE_SIGNING_KEY` 与 `update-keys.json` |
| `harness-checks` 工件出现旧 harness | 上一轮工件含已停用条目 | `check.mjs` 的 `tracked` 会丢弃非当前 `HARNESSES` 的 `results` 与 `seen`，无需手工清理 |
| `pnpm install` 报缺少 `app-deps.mjs` | `tools/install` 仅有 `package.json` | 确认安装脚本是否随仓库提供 |

**章节来源**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/lint/contrast.mjs:60-160](file://tools/lint/contrast.mjs#L60-L160)
- [tools/lint/css-colors.mjs:60-139](file://tools/lint/css-colors.mjs#L60-L139)
- [tools/lint/css-vars.mjs:1-60](file://tools/lint/css-vars.mjs#L1-L60)
- [tools/lint/test-hygiene.mjs:10-60](file://tools/lint/test-hygiene.mjs#L10-L60)
- [tools/build/third-party-notices.ts:140-200](file://tools/build/third-party-notices.ts#L140-L200)
- [tools/workflow/mac-stapler.mjs:1-47](file://tools/workflow/mac-stapler.mjs#L1-L47)
- [tools/workflow/sign-update-files.mjs:1-64](file://tools/workflow/sign-update-files.mjs#L1-L64)
- [tools/harness-checks/check.mjs:48-62](file://tools/harness-checks/check.mjs#L48-L62)

## 结论

`tools/` 不是附属脚本集合，而是 Kettu 的**工程契约执行层**：

- `fake-agent` 把不确定的外部智能体变成可重复的测试输入；
- `harness-checks` 把 Claude Agent SDK 与 Codex 的版本兼容从“发版后才发现”提前到“每 6 小时巡检”，并且只保留这两类结果；
- `lint` 与 `testing` 把设计规范、可访问性与测试卫生变成不可绕过的闸门；
- `build` 把完整性、运行时、字体/字符映射与合规声明固化进产物；
- `workflow`、`harnesses`、`usage`、`contributors`、`brand` 把发版、签名、价格、致谢与视觉资产纳入同一条可审计链路。

扩展开发的关键不是“加文件”，而是**在正确的注册点落契约，并让工具链能够验证它**。只要遵循本页每一项的“契约—实现—测试”与验收清单，新增 Agent、驱动、MCP/Skills、插件、Artifacts 能力、原生插件、A 股工具与界面扩展都能在不破坏现有质量闸门的前提下落地。再次强调：A 股相关研究输出仅为本地研究资料，不构成投资建议。