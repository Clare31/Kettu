# 功能技术设计（智能体、会话与工作台能力）

<cite>
**本文档引用的文件**
- [README.md](file://README.md)
- [AGENTS.md](file://AGENTS.md)
- [package.json](file://package.json)
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)
- [src/shared/host-control.ts](file://src/shared/host-control.ts)
- [src/shared/host-dispatch.ts](file://src/shared/host-dispatch.ts)
- [src/shared/port-rpc.ts](file://src/shared/port-rpc.ts)
- [src/shared/port-channel.ts](file://src/shared/port-channel.ts)
- [src/shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [src/shared/thread.ts](file://src/shared/thread.ts)
- [src/shared/storage.ts](file://src/shared/storage.ts)
- [src/shared/settings.ts](file://src/shared/settings.ts)
- [src/shared/settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)
- [src/main/permissions.ts](file://src/main/permissions.ts)
- [src/main/user-data.ts](file://src/main/user-data.ts)
- [src/main/settings.ts](file://src/main/settings.ts)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/agent-host/index.ts:1-51](file://src/agent-host/index.ts#L1-L51)
- [src/agent-host/start.ts:1-120](file://src/agent-host/start.ts#L1-L120)
- [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)
- [src/agent-host/rpc.ts:1-120](file://src/agent-host/rpc.ts#L1-L120)
- [src/agent-host/driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [src/agent-host/drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)
- [src/agent-host/agents.ts](file://src/agent-host/agents.ts)
- [src/agent-host/agent-process.ts](file://src/agent-host/agent-process.ts)
- [src/agent-host/agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [src/agent-host/binary-install.ts](file://src/agent-host/binary-install.ts)
- [src/agent-host/adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [src/agent-host/harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [src/agent-host/api-key.ts](file://src/agent-host/api-key.ts)
- [src/agent-host/agent-options.ts](file://src/agent-host/agent-options.ts)
- [src/agent-host/session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)
- [src/agent-host/connection.ts](file://src/agent-host/connection.ts)
- [src/agent-host/session-tools.ts](file://src/agent-host/session-tools.ts)
- [src/agent-host/idle-release.ts](file://src/agent-host/idle-release.ts)
- [src/agent-host/threads/db.ts](file://src/agent-host/threads/db.ts)
- [src/agent-host/threads/store.ts](file://src/agent-host/threads/store.ts)
- [src/agent-host/threads/model.ts](file://src/agent-host/threads/model.ts)
- [src/agent-host/threads/digest.ts](file://src/agent-host/threads/digest.ts)
- [src/agent-host/threads/side-chat.ts](file://src/agent-host/threads/side-chat.ts)
- [src/agent-host/side-chat.ts](file://src/agent-host/side-chat.ts)
- [src/shared/turn-phase.ts](file://src/shared/turn-phase.ts)
- [src/shared/stream-prefix.ts](file://src/shared/stream-prefix.ts)
- [src/shared/outline.ts](file://src/shared/outline.ts)
- [src/shared/turn-undo.ts](file://src/shared/turn-undo.ts)
- [src/shared/turn-usage.ts](file://src/shared/turn-usage.ts)
- [src/shared/agents.ts](file://src/shared/agents.ts)
- [src/shared/providers.ts](file://src/shared/providers.ts)
- [src/shared/agent-providers.ts](file://src/shared/agent-providers.ts)
- [src/shared/decision.ts](file://src/shared/decision.ts)
- [src/agent-host/decision/tools.ts](file://src/agent-host/decision/tools.ts)
- [src/shared/genui.ts](file://src/shared/genui.ts)
- [src/agent-host/genui/tools.ts](file://src/agent-host/genui/tools.ts)
- [src/main/genui/frames.ts](file://src/main/genui/frames.ts)
- [src/agent-host/elicitation.ts](file://src/agent-host/elicitation.ts)
- [src/shared/pending-requests.ts](file://src/shared/pending-requests.ts)
- [src/shared/permission-modes.ts](file://src/shared/permission-modes.ts)
- [src/agent-host/command-safety.ts](file://src/agent-host/command-safety.ts)
- [src/agent-host/question-answers.ts](file://src/agent-host/question-answers.ts)
- [src/agent-host/projects.ts](file://src/agent-host/projects.ts)
- [src/agent-host/path-completion.ts](file://src/agent-host/path-completion.ts)
- [src/agent-host/project-settings.ts](file://src/agent-host/project-settings.ts)
- [src/agent-host/project-mcp.ts](file://src/agent-host/project-mcp.ts)
- [src/agent-host/project-hooks.ts](file://src/agent-host/project-hooks.ts)
- [src/agent-host/session-workspace.ts](file://src/agent-host/session-workspace.ts)
- [src/shared/project-icon.ts](file://src/shared/project-icon.ts)
- [src/agent-host/files.ts](file://src/agent-host/files.ts)
- [src/agent-host/files-watch.ts](file://src/agent-host/files-watch.ts)
- [src/agent-host/session-files.ts](file://src/agent-host/session-files.ts)
- [src/agent-host/media.ts](file://src/agent-host/media.ts)
- [src/agent-host/attachments.ts](file://src/agent-host/attachments.ts)
- [src/shared/file-access.ts](file://src/shared/file-access.ts)
- [src/agent-host/file-access/service.ts](file://src/agent-host/file-access/service.ts)
- [src/agent-host/file-access/copy.ts](file://src/agent-host/file-access/copy.ts)
- [src/shared/artifacts.ts](file://src/shared/artifacts.ts)
- [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)
- [src/shared/artifact-files.ts](file://src/shared/artifact-files.ts)
- [src/shared/artifact-page.ts](file://src/shared/artifact-page.ts)
- [src/shared/artifact-document.ts](file://src/shared/artifact-document.ts)
- [src/shared/artifact-slides.ts](file://src/shared/artifact-slides.ts)
- [src/shared/artifact-sheet.ts](file://src/shared/artifact-sheet.ts)
- [src/shared/artifact-canvas.ts](file://src/shared/artifact-canvas.ts)
- [src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)
- [src/shared/artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)
- [src/shared/artifact-policy.ts](file://src/shared/artifact-policy.ts)
- [src/shared/artifact-runtime/runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [src/agent-host/artifacts/writers.ts](file://src/agent-host/artifacts/writers.ts)
- [src/agent-host/artifacts/import.ts](file://src/agent-host/artifacts/import.ts)
- [src/agent-host/artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)
- [src/main/artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)
- [src/main/artifacts/policy.ts](file://src/main/artifacts/policy.ts)
- [src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)
- [src/shared/browser.ts](file://src/shared/browser.ts)
- [src/shared/browser-host.ts](file://src/shared/browser-host.ts)
- [src/agent-host/browser-tabs.ts](file://src/agent-host/browser-tabs.ts)
- [src/agent-host/browser-turns.ts](file://src/agent-host/browser-turns.ts)
- [src/agent-host/device-browser.ts](file://src/agent-host/device-browser.ts)
- [src/main/browser/cdp.ts](file://src/main/browser/cdp.ts)
- [src/main/browser/views.ts](file://src/main/browser/views.ts)
- [src/main/browser/policy.ts](file://src/main/browser/policy.ts)
- [src/main/browser/signins/service.ts](file://src/main/browser/signins/service.ts)
- [src/main/browser/signins/reader.ts](file://src/main/browser/signins/reader.ts)
- [src/shared/signins.ts](file://src/shared/signins.ts)
- [src/shared/marketplace.ts](file://src/shared/marketplace.ts)
- [src/shared/mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [src/shared/mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [src/shared/external-mcp.ts](file://src/shared/external-mcp.ts)
- [src/shared/mcp-bridge.ts](file://src/shared/mcp-bridge.ts)
- [src/main/mcp-install.ts](file://src/main/mcp-install.ts)
- [src/shared/plugins.ts](file://src/shared/plugins.ts)
- [src/shared/plugin-host.ts](file://src/shared/plugin-host.ts)
- [src/shared/plugin-channels.ts](file://src/shared/plugin-channels.ts)
- [src/shared/plugin-views.ts](file://src/shared/plugin-views.ts)
- [src/shared/plugin-themes.ts](file://src/shared/plugin-themes.ts)
- [src/shared/native-plugins.ts](file://src/shared/native-plugins.ts)
- [src/plugin-host/host-functions.ts](file://src/plugin-host/host-functions.ts)
- [src/agent-host/plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [src/main/plugin-host.ts](file://src/main/plugin-host.ts)
- [src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)
- [packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts)
- [packages/plugin-api/README.md](file://packages/plugin-api/README.md)
- [src/shared/workflow.ts](file://src/shared/workflow.ts)
- [src/shared/workflow-ast.ts](file://src/shared/workflow-ast.ts)
- [src/shared/workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [src/shared/routines.ts](file://src/shared/routines.ts)
- [src/shared/schedule.ts](file://src/shared/schedule.ts)
- [src/shared/usage.ts](file://src/shared/usage.ts)
- [src/shared/plan-limits.ts](file://src/shared/plan-limits.ts)
- [src/shared/plan-subagents.ts](file://src/shared/plan-subagents.ts)
- [src/agent-host/usage/store.ts](file://src/agent-host/usage/store.ts)
- [src/main/usage-export.ts](file://src/main/usage-export.ts)
- [src/shared/bots.ts](file://src/shared/bots.ts)
- [src/shared/bot-grants.ts](file://src/shared/bot-grants.ts)
- [src/shared/bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [src/shared/bot-needs-you.ts](file://src/shared/bot-needs-you.ts)
- [src/shared/plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [src/main/bot-export.ts](file://src/main/bot-export.ts)
- [src/shared/memory.ts](file://src/shared/memory.ts)
- [src/shared/auto-compact.ts](file://src/shared/auto-compact.ts)
- [src/shared/context.ts](file://src/shared/context.ts)
- [src/shared/ashare-stocks.ts:1-200](file://src/shared/ashare-stocks.ts#L1-L200)
- [src/shared/ashare-stocks.ts:200-529](file://src/shared/ashare-stocks.ts#L200-L529)
- [src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)
- [src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/agent-host/ashare/prompt.ts](file://src/agent-host/ashare/prompt.ts)
- [src/agent-host/ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)
- [src/agent-host/ashare/tools.ts:1-200](file://src/agent-host/ashare/tools.ts#L1-L200)
- [src/agent-host/ashare/tools.ts:201-210](file://src/agent-host/ashare/tools.ts#L201-L210)
- [src/agent-host/ashare/memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)
- [src/main/ashare-stocks.ts:1-200](file://src/main/ashare-stocks.ts#L1-L200)
- [src/main/ashare-actions.ts:1-160](file://src/main/ashare-actions.ts#L1-L160)
- [src/renderer/src/features/ashare/ashare-mentions.ts](file://src/renderer/src/features/ashare/ashare-mentions.ts)
- [src/renderer/src/features/ashare/stock-context-popover.tsx](file://src/renderer/src/features/ashare/stock-context-popover.tsx)
- [src/renderer/src/features/ashare/stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx)
- [src/renderer/src/features/ashare/stock-prompt-templates.tsx](file://src/renderer/src/features/ashare/stock-prompt-templates.tsx)
- [src/renderer/src/features/ashare/stock-session-bar.tsx](file://src/renderer/src/features/ashare/stock-session-bar.tsx)
- [src/renderer/src/features/ashare/stock-thesis-dialog.tsx](file://src/renderer/src/features/ashare/stock-thesis-dialog.tsx)
- [src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts)
- [src/renderer/src/stores/artifacts.ts](file://src/renderer/src/stores/artifacts.ts)
- [src/renderer/src/stores/bots.ts](file://src/renderer/src/stores/bots.ts)
- [src/renderer/src/stores/marketplace.ts](file://src/renderer/src/stores/marketplace.ts)
- [src/renderer/src/stores/mcp.ts](file://src/renderer/src/stores/mcp.ts)
- [src/renderer/src/stores/memory.ts](file://src/renderer/src/stores/memory.ts)
- [src/agent-host/agents.test.ts](file://src/agent-host/agents.test.ts)
- [src/agent-host/harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [src/shared/providers.test.ts](file://src/shared/providers.test.ts)
- [src/shared/thread.test.ts](file://src/shared/thread.test.ts)
- [src/agent-host/threads/db.test.ts](file://src/agent-host/threads/db.test.ts)
- [src/agent-host/session-tools.test.ts](file://src/agent-host/session-tools.test.ts)
- [src/shared/turn-phase.test.ts](file://src/shared/turn-phase.test.ts)
- [src/agent-host/command-safety.test.ts](file://src/agent-host/command-safety.test.ts)
- [src/shared/genui.test.ts](file://src/shared/genui.test.ts)
- [src/shared/permission-modes.test.ts](file://src/shared/permission-modes.test.ts)
- [src/agent-host/project-settings.test.ts](file://src/agent-host/project-settings.test.ts)
- [src/agent-host/project-mcp.test.ts](file://src/agent-host/project-mcp.test.ts)
- [src/agent-host/path-completion.test.ts](file://src/agent-host/path-completion.test.ts)
- [src/agent-host/session-workspace.test.ts](file://src/agent-host/session-workspace.test.ts)
- [src/shared/project-scripts.test.ts](file://src/shared/project-scripts.test.ts)
- [src/agent-host/files.test.ts](file://src/agent-host/files.test.ts)
- [src/agent-host/session-files.test.ts](file://src/agent-host/session-files.test.ts)
- [src/agent-host/media.test.ts](file://src/agent-host/media.test.ts)
- [src/main/artifacts/guards.test.ts](file://src/main/artifacts/guards.test.ts)
- [src/main/artifacts/policy.test.ts](file://src/main/artifacts/policy.test.ts)
- [src/shared/artifact-runtime/runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)
- [src/shared/artifact-links.test.ts](file://src/shared/artifact-links.test.ts)
- [src/renderer/src/stores/artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts)
- [src/shared/browser.test.ts](file://src/shared/browser.test.ts)
- [src/main/browser/transport.test.ts](file://src/main/browser/transport.test.ts)
- [src/main/browser/signins/service.test.ts](file://src/main/browser/signins/service.test.ts)
- [src/shared/plugins.test.ts](file://src/shared/plugins.test.ts)
- [src/shared/plugin-refs.test.ts](file://src/shared/plugin-refs.test.ts)
- [src/main/native-plugins/manifest.test.ts](file://src/main/native-plugins/manifest.test.ts)
- [src/shared/bot-grants.test.ts](file://src/shared/bot-grants.test.ts)
- [src/shared/bot-needs-you.test.ts](file://src/shared/bot-needs-you.test.ts)
- [src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [src/shared/ashare-mentions.test.ts](file://src/shared/ashare-mentions.test.ts)
- [src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts)
- [src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts)
</cite>

## 目录
1. [引言](#引言)
2. [本卷定位与统一模板](#本卷定位与统一模板)
3. [功能全景](#功能全景)
4. [运行时骨架：进程、端口与契约](#运行时骨架进程端口与契约)
5. [分篇设计](#分篇设计)
6. [调用链与阻塞点](#调用链与阻塞点)
7. [依赖分析](#依赖分析)
8. [性能考量](#性能考量)
9. [排障指南](#排障指南)
10. [结论](#结论)
11. [附录：契约—实现—测试总索引](#附录契约实现测试总索引)

## 引言

本卷是“功能技术设计”系列的总纲。它不替代各功能篇的细节设计，而是先把**统一的写作模板**、**功能全景**、**功能之间的依赖与调用链**固定下来，使后续每一篇都能按同一把尺子评审、按同一组证据核对。

本仓库是一个面向编码智能体的桌面工作台：它本身不实现智能体，而是通过各自的协议驱动用户已有的命令行智能体与 SDK，并在同一窗口内提供会话、审批、工作区、作品产物、内置浏览器、应用市场、插件、工作流、用量、机器人与记忆等能力。桌面端的进程划分为主进程、预加载桥、智能体宿主、插件宿主与渲染层，共享代码放在 `src/shared`，构建与校验脚本放在 `tools`。这一划分是本卷所有设计判断的前提。

同时必须明确：**本卷只描述当前源码可验证的能力**。凡是源码中不存在入口、契约或实现的功能，不写入本卷，也不以历史印象补全。涉及 A 股研究的能力（股票档案、交易预案、研究论点、研究摘要、大盘复盘等）全部是本地文件能力，研究输出**不构成投资建议**，交易预案只做记录与提示，不产生任何委托或下单行为。

## 本卷定位与统一模板

### 文档边界

本卷覆盖的代码范围是：`src/main`（主进程）、`src/preload`（预加载桥）、`src/agent-host`（智能体宿主）、`src/plugin-host`（插件宿主）、`src/renderer`（React 渲染层）、`src/shared`（跨进程契约与纯逻辑）、`packages/plugin-api`（插件对外类型）与 `tools`（构建、校验、假智能体等工具）。功能篇的结论必须能落到这些目录中的具体文件；无法落地的描述一律视为越界。

### 固定八段模板

每一功能篇必须按以下八段组织，标题固定、顺序固定：

| 序号 | 段落 | 必须回答的问题 |
| --- | --- | --- |
| 1 | 用户价值与功能边界 | 用户得到什么；明确不做什么；与相邻功能的边界在哪里 |
| 2 | 入口与界面 | 从哪个入口进入；渲染层由哪些特性目录与状态仓库承载 |
| 3 | 进程与模块 | 运行在哪个进程；核心模块与职责；进程间的分工 |
| 4 | 数据模型 | 关键类型、字段、取值域、版本与兼容策略 |
| 5 | 通信接口 | 使用哪些调用契约与事件；方法分组与命名规则 |
| 6 | 存储与文件 | 数据落在哪里；文件名、目录、原子写与迁移 |
| 7 | 安全、错误与恢复 | 输入校验、权限边界、超时、撤销与降级 |
| 8 | 测试与排障 | 关键测试文件、可观测信号、常见故障定位路径 |

### 每篇必附的三列表

每一功能篇在八段之后，必须给出同一张三列表：**契约文件 / 实现文件 / 关键测试文件**。契约文件指跨进程或跨包共享的类型与调用定义；实现文件指真正执行业务逻辑的模块；关键测试文件指仓库中确实存在、且覆盖该功能安全边界、存储或协议映射的测试。仓库的测试策略只覆盖安全边界、持久化数据与智能体协议，界面、样式、文案、安装器等不单列测试——这一点决定了表格中“关键测试文件”可能为空，此时应写明“按测试策略不单列”，而不是编造文件名。

### 证据规则

1. 功能名称、方法名、文件名必须能在源码中找到。
2. 调用链必须能由导入关系、方法常量或事件类型串起来。
3. 状态与超时必须有可引用的常量或分支，不以“应该会”作为依据。
4. 涉及研究内容必须声明不构成投资建议。

## 功能全景

下图为当前源码支撑的功能全景。左侧是运行时骨架，右侧是面向用户的能力域；能力域之间不是并列孤岛，而是通过会话、工具调用与事件总线互相触发。

```mermaid
graph TB
    subgraph 运行时
        UI["渲染层工作台"]
        PRE["预加载桥"]
        MAIN["主进程"]
        HOST["智能体宿主"]
        PLUG["插件宿主"]
        AGENT["用户自带智能体进程或 SDK"]
        STORE[("用户数据与工作区")]
    end

    subgraph 能力域
        A1["智能体接入"]
        A2["会话与线程"]
        A3["审批与决策"]
        A4["项目与工作区"]
        A5["文件与附件"]
        A6["作品产物"]
        A7["内置浏览器与登录态"]
        A8["应用市场 / MCP / 技能"]
        A9["插件系统"]
        A10["工作流与例程"]
        A11["用量与模型服务商"]
        A12["机器人与渠道"]
        A13["记忆与上下文压缩"]
        A14["A股研究工作台"]
    end

    UI --> PRE
    PRE --> MAIN
    MAIN --> HOST
    HOST --> AGENT
    HOST --> PLUG
    HOST --> STORE
    MAIN --> STORE
    HOST --> A1
    HOST --> A2
    HOST --> A3
    HOST --> A4
    HOST --> A5
    HOST --> A6
    MAIN --> A6
    MAIN --> A7
    HOST --> A7
    HOST --> A8
    HOST --> A9
    PLUG --> A9
    HOST --> A10
    HOST --> A11
    HOST --> A12
    HOST --> A13
    HOST --> A14
```

**图示来源**
- [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)
- [src/agent-host/index.ts:1-51](file://src/agent-host/index.ts#L1-L51)
- [src/main/ipc.ts](file://src/main/ipc.ts)

从全景可以看出三条主干：**接入主干**（智能体目录与驱动器决定会话能启动什么）、**回合主干**（会话把提示交给驱动器，工具调用把控制权交回宿主）、**资产主干**（作品产物、股票档案、记忆摘要等文件在会话之外独立存在）。后续所有调用链都围绕这三条主干展开。

## 运行时骨架：进程、端口与契约

### 进程分工

- **主进程**：窗口、菜单、IPC 注册、权限、设置、用户数据目录、通知、系统能力。所有来自渲染层的调用都先在主进程被校验，再转交宿主。
- **预加载桥**：只暴露窄而类型化的方法，不把 `ipcRenderer` 或 Node 能力交给页面。
- **智能体宿主**：常驻工具进程，承担智能体管理、会话、线程库、项目、文件、产物、浏览器标签、市场、插件运行时、工作流、用量、机器人、记忆等绝大部分业务逻辑。
- **插件宿主**：独立进程，每个插件脚本在独立的轻量脚本引擎中运行，只拿到白名单宿主函数。
- **渲染层**：React 界面与 Zustand 状态仓库，按领域划分特性目录与仓库。

### 端口与请求路径

主进程与宿主之间不是散落的 IPC，而是“控制通道 + 端口通道”的结构：主进程通过控制通道下发初始化与连接消息，宿主为每个窗口端口建立独立的请求/事件通道；宿主的端口中心负责方法路由、事件广播、窗口级节流与断开清理。

```mermaid
sequenceDiagram
    participant UI as "渲染层"
    participant PRE as "预加载桥"
    participant MAIN as "主进程"
    participant HOST as "智能体宿主"
    participant PORT as "端口中心"
    participant MOD as "功能模块"

    UI->>PRE: 调用暴露的方法
    PRE->>MAIN: 发起主进程调用
    MAIN->>MAIN: 校验发送者与参数
    MAIN->>HOST: 转发宿主请求
    HOST->>PORT: 路由到方法处理表
    PORT->>PORT: 校验参数与请求上限
    PORT->>MOD: 执行功能逻辑
    MOD-->>PORT: 返回结果或变更事件
    PORT-->>MAIN: 结果或事件
    MAIN-->>UI: 更新界面
```

**图示来源**
- [src/agent-host/index.ts:1-51](file://src/agent-host/index.ts#L1-L51)
- [src/agent-host/start.ts:1-120](file://src/agent-host/start.ts#L1-L120)
- [src/agent-host/rpc.ts:1-120](file://src/agent-host/rpc.ts#L1-L120)
- [src/preload/index.ts](file://src/preload/index.ts)
- [src/main/ipc.ts](file://src/main/ipc.ts)

### 契约分层

| 层次 | 契约位置 | 作用 |
| --- | --- | --- |
| 主进程 ↔ 渲染层 | `src/shared/ipc.ts` | 通道声明、暴露方法、参数与返回值 |
| 主进程 ↔ 宿主 | `src/shared/host-control.ts` | 宿主初始化、设置快照、控制消息 |
| 宿主 ↔ 客户端端口 | `src/shared/agent-host.ts` | 宿主方法常量、参数与结果、事件类型 |
| 端口传输 | `src/shared/port-rpc.ts`、`src/shared/port-channel.ts` | 请求/应答封装、错误码、端口生命周期 |
| 请求约束 | `src/shared/host-request-limits.ts` | 请求体大小等上限 |
| 会话与线程模型 | `src/shared/thread.ts` | 线程条目、内容块、配置项、表单值 |
| 存储常量 | `src/shared/storage.ts` | 用户数据目录下的固定文件夹名 |

方法命名遵循“域.动作”的稳定形式，例如智能体域、项目域、会话域、例程域、机器人域、插件域、工作流域与市场域各自成组；这一分组也是本卷划分功能篇的直接依据。宿主方法常量集中在 `src/shared/agent-host.ts`，是核对“某功能是否真实存在”的第一站。

**本文节来源**
- [src/shared/ipc.ts](file://src/shared/ipc.ts)
- [src/shared/host-control.ts](file://src/shared/host-control.ts)
- [src/shared/port-rpc.ts](file://src/shared/port-rpc.ts)
- [src/shared/port-channel.ts](file://src/shared/port-channel.ts)
- [src/shared/host-request-limits.ts](file://src/shared/host-request-limits.ts)
- [src/shared/thread.ts](file://src/shared/thread.ts)
- [src/shared/storage.ts](file://src/shared/storage.ts)
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)

## 分篇设计

以下每一篇都按统一八段展开，并附三列表。为避免重复，进程分工只在差异处强调；凡未特别说明，界面均位于 `src/renderer/src/features` 下对应目录，状态均位于 `src/renderer/src/stores`。

### 智能体接入（目录、驱动、安装检测升级、账号与模型）

**用户价值与功能边界**
用户可以直接使用自己已安装、已订阅或已配置的编码智能体，无需把账号交给工作台。本功能负责“发现有什么、怎么启动、版本是否兼容、用哪个账号与模型”，不负责智能体内部的推理与工具实现。它也不替代用户操作系统的包管理器：安装与升级以工作台自身的数据目录和用户既有命令行为边界。

**入口与界面**
入口集中在智能体选择与设置区：智能体列表、安装/升级提示、登录与 API Key、模型与选项选择、计划额度显示。渲染层对应智能体与设置两个特性域，状态由智能体、智能体选项、服务商等仓库承载。

**进程与模块**
目录由目录模块构建，智能体定义来自共享的智能体清单；驱动器分为“进程驱动”和“宿主内驱动”两类：前者通过工作台为智能体启动的单一进程的标准输入输出通信，后者在宿主内自行启动所需进程，并把子进程登记进进程树，以便空闲回收、重启、退出或崩溃时一并停止。驱动器注册表按协议映射到具体驱动，支持首选协议、版本区间校验与回退。

协议族包括：ACP、支持文件夹约定的 ACP、Claude SDK、Cline SDK、Codex 应用服务器、DeepSeek Harness SDK、OpenCode 服务器、Pi RPC 与 ZCode 命令行。安装相关模块负责二进制安装、归档安装、适配器安装、已安装命令检测与更新检查；版本兼容由兼容清单模块与版本清单文件共同约束。

**数据模型**
智能体定义包含标识、名称、协议、首选协议、启动规格与配置项；启动规格描述命令、参数、环境与工作目录；配置项是驱动与会话共享的可选项模型，会话侧保存用户选择。账号侧包含登录态、API Key、服务商标识与模型清单；额度侧包含计划限额与速率窗口。

**通信接口**
宿主方法按 `agents.*` 分组，覆盖列表、检测、环境刷新、认证与登出、API Key 设置与清除、安装/重装/卸载、更新检查与执行、选项读取、模型固定、额度刷新与账号刷新等。服务商与模型选项通过服务商契约与智能体服务商契约共享给渲染层。

**存储与文件**
智能体自身的数据保存在用户数据目录；工作台的运行时依赖（如按需安装的 SDK）与兼容清单版本信息也在用户数据目录内维护，开发运行与正式安装使用不同目录，避免互相污染。会话级选项按会话持久化，重启后恢复。

**安全、错误与恢复**
所有安装与更新都校验来源与版本区间；兼容清单可“放行”“暂缓”或“拒绝”某版本，启动失败时优先回退到定义协议；检测不到命令时提供安装建议而不是静默失败；退出、重启与空闲回收会通过进程树清理子进程，避免遗留。

**测试与排障**
重点测试是智能体管理与兼容清单；服务商映射有独立测试。排障先看检测结果与版本区间，再看驱动选择（首选协议是否被版本规则放行），最后看进程树是否残留。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/agents.ts](file://src/shared/agents.ts)<br/>[src/shared/providers.ts](file://src/shared/providers.ts)<br/>[src/shared/agent-providers.ts](file://src/shared/agent-providers.ts)<br/>[src/shared/thread.ts](file://src/shared/thread.ts)<br/>[src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650) | [src/agent-host/catalog.ts](file://src/agent-host/catalog.ts)<br/>[src/agent-host/drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)<br/>[src/agent-host/driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)<br/>[src/agent-host/agents.ts](file://src/agent-host/agents.ts)<br/>[src/agent-host/agent-process.ts](file://src/agent-host/agent-process.ts)<br/>[src/agent-host/agent-updates.ts](file://src/agent-host/agent-updates.ts)<br/>[src/agent-host/binary-install.ts](file://src/agent-host/binary-install.ts)<br/>[src/agent-host/adapter-install.ts](file://src/agent-host/adapter-install.ts)<br/>[src/agent-host/harness-manifest.ts](file://src/agent-host/harness-manifest.ts)<br/>[src/agent-host/api-key.ts](file://src/agent-host/api-key.ts)<br/>[src/agent-host/agent-options.ts](file://src/agent-host/agent-options.ts) | [src/agent-host/agents.test.ts](file://src/agent-host/agents.test.ts)<br/>[src/agent-host/harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)<br/>[src/shared/providers.test.ts](file://src/shared/providers.test.ts) |

**本文节来源**
- [src/agent-host/drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [src/agent-host/driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)
- [AGENTS.md:1-149](file://AGENTS.md#L1-L149)

### 会话与线程（生命周期、流式输出、工具调用、分屏与侧聊）

**用户价值与功能边界**
会话是用户与智能体交互的主界面：创建、打开、继续、取消、重命名、置顶、归档、删除，以及在同一窗口内并排查看多个会话。线程是会话的持久化内容模型。分屏解决“同时看多个会话”，侧聊解决“在主线程之外问一个不打断主线的问题”。本功能不定义智能体能力，只负责编排与呈现。

**入口与界面**
会话列表与工作区侧栏负责选择；会话视图负责线程、输入框与状态条；分屏容器负责多窗格布局；侧聊抽屉负责独立问答。渲染层会话特性是最大的特性目录，分屏与侧聊各有独立目录，状态由会话、待定会话、分屏与侧聊相关仓库承载。

**进程与模块**
会话调度器负责把提示投递给正确的智能体连接；连接模块封装与驱动器的握手、事件与关闭；工具会话模块负责工具调用记录与检查；空闲回收模块在会话长时间不动时释放资源而不丢数据；线程库负责库表、运行时快照、摘要与传输；线程工作进程把重活移出主线程。

**数据模型**
线程条目按“用户 / 智能体 / 系统”等类别组织，包含文本、图片、工具调用、审批、用量等结构化块；每个回合有阶段状态，用于区分生成中、等待审批、完成与中断；流式前缀与大纲用于增量渲染与目录定位；撤销模型记录回合前后的变更，供“撤销本回合”使用。

**通信接口**
`sessions.*` 覆盖列表、创建、准备、导入、打开、快照、分页、单条读取、搜索、查找、大纲、模型请求、输出、监听、提示、提前挂载、取消、重试、继续、回滚、撤销、分叉、切换分支、切换智能体、排队、插话、立即发送、配置项、重命名、关闭、置顶、归档、删除等。侧聊有独立的提问、停止、清空与智能体列表方法。事件侧通过宿主事件推送增量更新，端口中心按窗口节流。

**存储与文件**
线程与消息写入线程数据库，运行态数据与历史数据分表；附件与大型内容以引用方式存放，避免把二进制塞进消息表；会话标题、置顶、归档等元数据与线程分离，删除会话时按策略清理关联副本。

**安全、错误与恢复**
提示参数经过严格校验；取消与中断有明确状态，不会把半截输出当成完成；重试与继续区分“模型错误”“额度错误”“上下文溢出”等类别；崩溃后提供恢复入口；空闲回收只释放进程，不删除记录。

**测试与排障**
线程模型、线程库、回合阶段与会话工具均有测试。排障顺序：先看会话是否进入等待审批，再看驱动器连接是否存活，再看线程库写入是否成功，最后看事件是否被窗口节流延迟。

```mermaid
sequenceDiagram
    participant UI as "会话界面"
    participant HOST as "智能体宿主"
    participant DISP as "会话调度器"
    participant DRV as "驱动器"
    participant CLI as "智能体进程或 SDK"

    UI->>HOST: 提交提示
    HOST->>DISP: 定位会话与连接
    DISP->>DRV: 发送回合
    DRV->>CLI: 写入协议消息
    CLI-->>DRV: 流式增量
    DRV-->>HOST: 线程事件
    HOST-->>UI: 增量更新
    CLI-->>DRV: 工具调用请求
    DRV-->>HOST: 待决请求
    HOST-->>UI: 请求卡片
```

**图示来源**
- [src/agent-host/session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)
- [src/agent-host/connection.ts](file://src/agent-host/connection.ts)
- [src/agent-host/rpc.ts:1-120](file://src/agent-host/rpc.ts#L1-L120)
- [src/shared/thread.ts](file://src/shared/thread.ts)

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/thread.ts](file://src/shared/thread.ts)<br/>[src/shared/turn-phase.ts](file://src/shared/turn-phase.ts)<br/>[src/shared/stream-prefix.ts](file://src/shared/stream-prefix.ts)<br/>[src/shared/outline.ts](file://src/shared/outline.ts)<br/>[src/shared/turn-undo.ts](file://src/shared/turn-undo.ts)<br/>[src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650) | [src/agent-host/session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)<br/>[src/agent-host/connection.ts](file://src/agent-host/connection.ts)<br/>[src/agent-host/session-tools.ts](file://src/agent-host/session-tools.ts)<br/>[src/agent-host/idle-release.ts](file://src/agent-host/idle-release.ts)<br/>[src/agent-host/threads/db.ts](file://src/agent-host/threads/db.ts)<br/>[src/agent-host/threads/store.ts](file://src/agent-host/threads/store.ts)<br/>[src/agent-host/threads/model.ts](file://src/agent-host/threads/model.ts)<br/>[src/agent-host/threads/digest.ts](file://src/agent-host/threads/digest.ts)<br/>[src/agent-host/threads/side-chat.ts](file://src/agent-host/threads/side-chat.ts)<br/>[src/agent-host/side-chat.ts](file://src/agent-host/side-chat.ts) | [src/shared/thread.test.ts](file://src/shared/thread.test.ts)<br/>[src/agent-host/threads/db.test.ts](file://src/agent-host/threads/db.test.ts)<br/>[src/agent-host/session-tools.test.ts](file://src/agent-host/session-tools.test.ts)<br/>[src/shared/turn-phase.test.ts](file://src/shared/turn-phase.test.ts) |

**本文节来源**
- [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)
- [src/shared/thread.ts](file://src/shared/thread.ts)
- [src/agent-host/threads/store.ts](file://src/agent-host/threads/store.ts)

### 审批与决策（命令安全、差异确认、权限请求、问题卡片、决策卡、生成式界面）

**用户价值与功能边界**
智能体会执行命令、改文件、调用外部工具。本功能把“将要发生的事”变成可审阅、可否决、可追问的界面：命令是否安全、文件差异是否接受、权限是否授予、结构化问题如何回答、需要用户做选择时如何呈现决策卡、需要动态界面时如何渲染生成式界面。它不代替智能体的推理，也不绕过权限模式。

**入口与界面**
审批出现在会话线程内与统一侧栏中：命令审批、差异审阅、权限请求、问题卡片、决策卡与生成式界面各有渲染组件；差异采用语法高亮；问题卡片支持多步；生成式界面在受控沙箱中渲染并可导出为独立页面。

**进程与模块**
命令安全模块在执行前分类与判定风险；待决请求契约定义请求种类与状态；权限模式契约定义会话级/项目级授权；elicitation 模块承接外部工具协议的征询；问题回答模块负责把用户答案映射回协议；决策工具与生成式界面工具在宿主内注册为工具，具有明确等待时限，超时按拒绝或默认路径收束；主进程负责生成式界面的帧渲染。

**数据模型**
待决请求包含标识、种类、来源会话、负载与创建时刻；权限决定包含范围与结果；问题答案包含问题标识与选项或自由文本；差异模型包含文件、块与行级变更；决策卡包含标题、选项与渲染结果；生成式界面包含组件树、数据绑定与能力声明。

**通信接口**
审批走会话的请求查询与权限回答方法；决策与生成式界面作为工具调用进入同一待决通道；文件访问有独立的状态查询与服务方法。所有回答都通过宿主回传给驱动器，而不是由渲染层直接调用智能体。

**存储与文件**
待决请求是瞬时状态，重启后以“中断恢复”方式处理；差异与撤销数据随回合保存；生成式界面的源数据属于作品产物体系，按产物标识存储。

**安全、错误与恢复**
命令安全判定在宿主侧完成，渲染层只展示；权限模式限制可授予的范围；决策与生成式界面有等待上限，超时不会永久阻塞会话；拒绝会回传明确的拒绝结果，避免智能体反复重试；差异确认与回合撤销配合，保证误接受可回退。

**测试与排障**
命令安全、权限模式与生成式界面均有测试。排障先看待决请求是否已创建，再看等待是否超时，再看回答是否匹配请求标识，最后看驱动是否收到结果。

```mermaid
flowchart TD
    Start(["工具调用到达"]) --> Safe{"命令安全判定"}
    Safe -->|"高风险"| Ask["创建待决请求"]
    Safe -->|"低风险"| Run["按权限模式执行"]
    Ask --> Wait{"用户回答或超时"}
    Wait -->|"批准"| Run
    Wait -->|"拒绝"| Deny["回传拒绝"]
    Wait -->|"超时"| Timeout["按默认拒绝收束"]
    Run --> Result["记录结果与撤销数据"]
    Deny --> Result
    Timeout --> Result
```

**图示来源**
- [src/agent-host/command-safety.ts](file://src/agent-host/command-safety.ts)
- [src/shared/pending-requests.ts](file://src/shared/pending-requests.ts)
- [src/shared/permission-modes.ts](file://src/shared/permission-modes.ts)
- [src/agent-host/decision/tools.ts](file://src/agent-host/decision/tools.ts)

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/decision.ts](file://src/shared/decision.ts)<br/>[src/shared/genui.ts](file://src/shared/genui.ts)<br/>[src/shared/pending-requests.ts](file://src/shared/pending-requests.ts)<br/>[src/shared/permission-modes.ts](file://src/shared/permission-modes.ts)<br/>[src/shared/file-access.ts](file://src/shared/file-access.ts) | [src/agent-host/command-safety.ts](file://src/agent-host/command-safety.ts)<br/>[src/agent-host/decision/tools.ts](file://src/agent-host/decision/tools.ts)<br/>[src/agent-host/genui/tools.ts](file://src/agent-host/genui/tools.ts)<br/>[src/main/genui/frames.ts](file://src/main/genui/frames.ts)<br/>[src/agent-host/elicitation.ts](file://src/agent-host/elicitation.ts)<br/>[src/agent-host/question-answers.ts](file://src/agent-host/question-answers.ts) | [src/agent-host/command-safety.test.ts](file://src/agent-host/command-safety.test.ts)<br/>[src/shared/permission-modes.test.ts](file://src/shared/permission-modes.test.ts)<br/>[src/shared/genui.test.ts](file://src/shared/genui.test.ts) |

**本文节来源**
- [src/shared/decision.ts](file://src/shared/decision.ts)
- [src/shared/genui.ts](file://src/shared/genui.ts)
- [src/agent-host/decision/tools.ts](file://src/agent-host/decision/tools.ts)
- [src/agent-host/genui/tools.ts](file://src/agent-host/genui/tools.ts)

### 项目与工作区（列表、文件夹、图标、脚本、路径补全）

**用户价值与功能边界**
项目把会话、文件、设置、外部工具配置与脚本绑定到一个文件夹。用户可以在列表中新增、移动、置顶、归档项目，为项目设置图标，运行项目脚本，在输入路径时获得补全。工作区是会话的根目录，决定智能体看到的文件范围。本功能不提供通用文件管理器，也不托管远端仓库。

**入口与界面**
侧栏负责项目列表与分组；项目菜单负责重命名、图标、归档与移除；路径输入与新建文件夹走路径补全；脚本入口在会话与项目菜单中触发。渲染层侧栏与会话目录共同承载这些入口，项目与工作区状态由项目仓库与会话工作区模块维护。

**进程与模块**
项目模块负责项目清单与排序；路径补全模块负责目录枚举与候选；工作区模块负责会话与项目文件夹的绑定；项目设置模块负责项目级配置的读写；项目外部工具模块负责项目级 MCP 配置；项目钩子模块负责项目级钩子；文件夹连接模块与文件夹占用模块负责文件夹被多个入口使用时的协调。

**数据模型**
项目包含标识、名称、路径、图标、置顶顺序、归档状态、会话排序与会话列表；工作区包含路径与有效状态；路径候选包含名称、类型与可进入标记；项目脚本包含名称、命令与来源；项目设置与项目外部工具配置以结构化文件保存。

**通信接口**
`projects.*` 覆盖列表、新增、更新、移除、归档、取消归档、触碰、置顶、移动、置顶顺序与会话排序；`paths.*` 覆盖补全、盘符枚举与新建目录；`sessions.*` 中与工作区相关的方法负责绑定与脚本运行。

**存储与文件**
项目清单保存在用户数据目录；项目设置与外部工具配置保存在项目文件夹内的配置文件；路径补全只读目录，不修改文件；项目图标有独立缓存与格式校验。

**安全、错误与恢复**
项目路径必须是绝对路径并做规范化；越界路径与非法字符被拒绝；删除项目不等于删除文件夹；归档只影响可见性；路径补全限制返回数量与深度，避免卡住界面。

**测试与排障**
项目设置、项目外部工具、路径补全与会话工作区均有测试，项目脚本契约也有测试。排障先看项目路径是否存在与可访问，再看项目配置是否被解析，最后看会话绑定的是否为预期工作区。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/project-icon.ts](file://src/shared/project-icon.ts)<br/>[src/shared/project-scripts.test.ts](file://src/shared/project-scripts.test.ts)<br/>[src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650) | [src/agent-host/projects.ts](file://src/agent-host/projects.ts)<br/>[src/agent-host/path-completion.ts](file://src/agent-host/path-completion.ts)<br/>[src/agent-host/project-settings.ts](file://src/agent-host/project-settings.ts)<br/>[src/agent-host/project-mcp.ts](file://src/agent-host/project-mcp.ts)<br/>[src/agent-host/project-hooks.ts](file://src/agent-host/project-hooks.ts)<br/>[src/agent-host/session-workspace.ts](file://src/agent-host/session-workspace.ts) | [src/agent-host/project-settings.test.ts](file://src/agent-host/project-settings.test.ts)<br/>[src/agent-host/project-mcp.test.ts](file://src/agent-host/project-mcp.test.ts)<br/>[src/agent-host/path-completion.test.ts](file://src/agent-host/path-completion.test.ts)<br/>[src/agent-host/session-workspace.test.ts](file://src/agent-host/session-workspace.test.ts)<br/>[src/shared/project-scripts.test.ts](file://src/shared/project-scripts.test.ts) |

**本文节来源**
- [src/agent-host/projects.ts](file://src/agent-host/projects.ts)
- [src/agent-host/path-completion.ts](file://src/agent-host/path-completion.ts)
- [src/agent-host/session-workspace.ts](file://src/agent-host/session-workspace.ts)

### 文件与附件（读取、搜索、监视、媒体）

**用户价值与功能边界**
用户需要在不离开会话的情况下查看项目文件、搜索内容、感知文件变化、预览媒体，并把文件作为附件交给智能体。本功能提供只读或受控的文件访问，不是任意文件系统浏览器：范围受工作区与授权约束，敏感路径与越界访问会被拒绝。

**入口与界面**
统一侧栏中的文件页签负责浏览、预览与编辑；搜索入口负责全工作区或会话内搜索；附件区负责拖入、粘贴与选择；媒体查看器负责图片、音视频与文档预览。渲染层文件、搜索、媒体与会话输入区共同承载。

**进程与模块**
文件模块负责目录读取、文件读取与写入的受控路径；监视模块负责文件变更订阅；会话文件模块负责会话关联文件与附件复制；媒体模块负责媒体类型识别与安全读取；附件模块负责授权凭据与引用；文件访问服务负责 macOS 全盘访问等能力探测与重开；复制模块负责把附件复制到会话私有区。

**数据模型**
文件条目包含名称、路径、类型、大小与修改时间；搜索命中包含文件、行号与片段；监视事件包含路径与变更种类；附件授权包含授权标识、路径与种类；媒体描述包含 MIME、尺寸与来源。

**通信接口**
文件读取、搜索、监视订阅与取消、附件授予与撤销、媒体读取均走宿主方法；大文件与二进制通过内容通道传输，而不是塞进普通 JSON 响应。

**存储与文件**
会话附件复制到会话专属目录，删除会话时按策略清理；文件内容缓存有上限与失效规则；监视只在需要时建立，页面不可见或会话关闭时释放。

**安全、错误与恢复**
路径做规范化并拒绝越界；符号链接按真实路径判断；读取有大小上限；二进制按 MIME 校验；文件访问权限缺失时给出可操作提示；监视失败降级为手动刷新。

**测试与排障**
文件、会话文件与媒体均有测试。排障先看路径是否在工作区内，再看权限授予是否有效，再看监视是否因目录过多被限制。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/file-access.ts](file://src/shared/file-access.ts)<br/>[src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650) | [src/agent-host/files.ts](file://src/agent-host/files.ts)<br/>[src/agent-host/files-watch.ts](file://src/agent-host/files-watch.ts)<br/>[src/agent-host/session-files.ts](file://src/agent-host/session-files.ts)<br/>[src/agent-host/media.ts](file://src/agent-host/media.ts)<br/>[src/agent-host/attachments.ts](file://src/agent-host/attachments.ts)<br/>[src/agent-host/file-access/service.ts](file://src/agent-host/file-access/service.ts)<br/>[src/agent-host/file-access/copy.ts](file://src/agent-host/file-access/copy.ts) | [src/agent-host/files.test.ts](file://src/agent-host/files.test.ts)<br/>[src/agent-host/session-files.test.ts](file://src/agent-host/session-files.test.ts)<br/>[src/agent-host/media.test.ts](file://src/agent-host/media.test.ts) |

**本文节来源**
- [src/agent-host/files.ts](file://src/agent-host/files.ts)
- [src/agent-host/media.ts](file://src/agent-host/media.ts)
- [src/shared/file-access.ts](file://src/shared/file-access.ts)

### 作品产物（页面、文档、幻灯片、表格、PDF/Office、画布、版本、评论、导出、运行时能力）

**用户价值与功能边界**
作品产物是智能体产出的“可交互成果”，而不是聊天记录里的代码块：页面、文档、幻灯片、表格、PDF 与 Office 文件、画布都能在侧栏中打开、编辑、批注、导出，并在受控运行时里调用宿主能力。产物有独立标识与版本，**不随会话删除而消失**。本功能不做通用办公套件，也不把产物写入项目源码。

**入口与界面**
统一侧栏的产物页签负责列表与预览；查看器按类型渲染；版本、评论、导出、画布工具在查看器内操作；运行时能力以声明式接口暴露给产物页面。渲染层产物特性是体量最大的特性域，产物状态由多个细粒度仓库分别管理，避免互相牵连。

**进程与模块**
宿主侧由产物存储、产物服务、写入器、导入器与运行时调度器组成：存储负责版本与内容，服务对外提供工具与资源，写入器负责受控写入，导入器负责从办公文件与页面导入，运行时调度器负责能力注册、请求分发与错误边界。主进程侧负责协议处理、来源与策略校验、查看器与缩略图；共享侧定义类型、文件、页面、文档、幻灯片、表格、画布、评论、能力、策略与运行时协议。

**数据模型**
产物包含标识、类型、标题、归属、版本链、来源、能力声明与访问策略；版本包含序号、摘要与内容引用；评论包含定位锚点、作者与状态；画布包含文档、笔画与图元；表格与幻灯片有各自的结构化模型；Office 文件有独立的摘要与格式识别。

**通信接口**
产物以工具形式暴露给智能体（创建、写入、读取、导出等），以资源形式暴露给查看器（协议读取、缩略图、打印），以能力形式暴露给产物页面（数据库、文件、样例、内容等）。渲染层通过产物仓库订阅变更。

**存储与文件**
产物存放在用户数据目录下的产物区内，按产物标识而非会话标识组织；内容、缩略图与版本分开存放；投影到项目的文件与产物本体分离；设备位置信息按设备记录，本地设备有稳定标识。产物删除是显式操作，删除会话不触发产物删除。

**安全、错误与恢复**
产物页面运行在受控来源与策略下，能力按声明授予；写入经过策略与防护校验；导入经过类型与大小校验；运行时请求有错误码与超时；版本保留支持回退；评论与位置信息不越权可见。

**测试与排障**
防护、策略、运行时、链接与产物隔离均有测试。排障先看产物是否被策略拒绝，再看运行时能力是否声明，再看版本链是否完整，最后看查看器协议来源是否正确。

```mermaid
flowchart TD
    Tool["智能体产物工具"] --> Writers["写入器"]
    Writers --> Store["产物存储与版本"]
    Store --> Service["产物服务"]
    Service --> Viewer["查看器协议与缩略图"]
    Runtime["产物运行时能力"] --> Dispatcher["能力调度器"]
    Dispatcher --> Store
    Viewer --> UI["侧栏查看器"]
    Session["会话删除"] --> Keep["产物保留"]
    Store --> Keep
```

**图示来源**
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [src/agent-host/artifacts/writers.ts](file://src/agent-host/artifacts/writers.ts)
- [src/agent-host/artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)
- [src/main/artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/artifacts.ts](file://src/shared/artifacts.ts)<br/>[src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)<br/>[src/shared/artifact-files.ts](file://src/shared/artifact-files.ts)<br/>[src/shared/artifact-page.ts](file://src/shared/artifact-page.ts)<br/>[src/shared/artifact-document.ts](file://src/shared/artifact-document.ts)<br/>[src/shared/artifact-slides.ts](file://src/shared/artifact-slides.ts)<br/>[src/shared/artifact-sheet.ts](file://src/shared/artifact-sheet.ts)<br/>[src/shared/artifact-canvas.ts](file://src/shared/artifact-canvas.ts)<br/>[src/shared/artifact-comments.ts](file://src/shared/artifact-comments.ts)<br/>[src/shared/artifact-capabilities.ts](file://src/shared/artifact-capabilities.ts)<br/>[src/shared/artifact-policy.ts](file://src/shared/artifact-policy.ts)<br/>[src/shared/artifact-runtime/runtime.ts](file://src/shared/artifact-runtime/runtime.ts) | [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)<br/>[src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)<br/>[src/agent-host/artifacts/writers.ts](file://src/agent-host/artifacts/writers.ts)<br/>[src/agent-host/artifacts/import.ts](file://src/agent-host/artifacts/import.ts)<br/>[src/agent-host/artifacts/runtime/dispatcher.ts](file://src/agent-host/artifacts/runtime/dispatcher.ts)<br/>[src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)<br/>[src/main/artifacts/protocol.ts](file://src/main/artifacts/protocol.ts)<br/>[src/main/artifacts/policy.ts](file://src/main/artifacts/policy.ts)<br/>[src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)<br/>[src/renderer/src/stores/artifacts.ts](file://src/renderer/src/stores/artifacts.ts) | [src/main/artifacts/guards.test.ts](file://src/main/artifacts/guards.test.ts)<br/>[src/main/artifacts/policy.test.ts](file://src/main/artifacts/policy.test.ts)<br/>[src/shared/artifact-runtime/runtime.test.ts](file://src/shared/artifact-runtime/runtime.test.ts)<br/>[src/shared/artifact-links.test.ts](file://src/shared/artifact-links.test.ts)<br/>[src/renderer/src/stores/artifacts-isolation.test.ts](file://src/renderer/src/stores/artifacts-isolation.test.ts) |

**本文节来源**
- [src/shared/artifact-types.ts](file://src/shared/artifact-types.ts)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/artifacts/service.ts](file://src/agent-host/artifacts/service.ts)
- [src/main/artifacts/guards.ts](file://src/main/artifacts/guards.ts)

### 内置浏览器与登录态

**用户价值与功能边界**
用户可以让智能体在受控的内置浏览器中打开页面、读取标签、截取内容，并复用本机已有浏览器的登录态访问需要登录的站点。本功能不是通用浏览器产品：标签生命周期、来源策略与权限由工作台管理，外部站点不能获得桌面能力。

**入口与界面**
浏览器页签位于统一侧栏；地址栏、标签列表与站点图标由渲染层浏览器特性提供；登录态获取在设置或站点提示中完成。渲染层浏览器特性负责视图与交互，状态由浏览器仓库维护。

**进程与模块**
主进程负责浏览器视图、调试协议接入、策略与来源校验、站点图标与标签上报，并处理外部浏览器扩展或调试端口的接入；宿主负责会话级标签、浏览器回合与设备浏览器目标；共享侧定义标签、调用、来源与登录态契约。登录态模块支持从本机 Chromium 系浏览器、Firefox 与系统钥匙串读取站点凭据，并有读取器、校验与写入流程。

**数据模型**
标签包含标识、地址、标题、图标、所属会话与状态；浏览器调用包含动作、目标与结果；来源包含协议、主机与可注册域名；登录态包含站点、账号域与凭据来源。

**通信接口**
浏览器操作以工具调用与宿主方法进入；主进程负责实际的视图与协议操作；登录态有独立服务与读取入口；站点图标按公开名称请求。

**存储与文件**
标签会话状态保存在会话或用户数据中；登录态不写入普通配置文件，读取结果按需注入浏览器上下文；站点图标有缓存；浏览器配置与策略文件由主进程维护。

**安全、错误与恢复**
所有导航经过来源策略；新窗口与外部协议受控；调试端口只允许本机与明确来源；登录态读取需要用户确认，且只在目标站点使用；浏览器崩溃后可重建视图而不影响会话记录。

**测试与排障**
浏览器契约、传输与登录态服务均有测试。排障先看策略是否拦截，再看调试连接是否建立，再看登录态读取是否被系统权限拒绝。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/browser.ts](file://src/shared/browser.ts)<br/>[src/shared/browser-host.ts](file://src/shared/browser-host.ts)<br/>[src/shared/signins.ts](file://src/shared/signins.ts) | [src/agent-host/browser-tabs.ts](file://src/agent-host/browser-tabs.ts)<br/>[src/agent-host/browser-turns.ts](file://src/agent-host/browser-turns.ts)<br/>[src/agent-host/device-browser.ts](file://src/agent-host/device-browser.ts)<br/>[src/main/browser/cdp.ts](file://src/main/browser/cdp.ts)<br/>[src/main/browser/views.ts](file://src/main/browser/views.ts)<br/>[src/main/browser/policy.ts](file://src/main/browser/policy.ts)<br/>[src/main/browser/signins/service.ts](file://src/main/browser/signins/service.ts)<br/>[src/main/browser/signins/reader.ts](file://src/main/browser/signins/reader.ts) | [src/shared/browser.test.ts](file://src/shared/browser.test.ts)<br/>[src/main/browser/transport.test.ts](file://src/main/browser/transport.test.ts)<br/>[src/main/browser/signins/service.test.ts](file://src/main/browser/signins/service.test.ts) |

**本文节来源**
- [src/shared/browser.ts](file://src/shared/browser.ts)
- [src/main/browser/policy.ts](file://src/main/browser/policy.ts)
- [src/main/browser/signins/reader.ts](file://src/main/browser/signins/reader.ts)

### 应用市场 / MCP / 技能

**用户价值与功能边界**
用户可以在应用市场中浏览、安装、启停插件、MCP 服务器与技能，并把它们共享给所有智能体会话。MCP 提供外部工具与资源；技能提供可复用的指令与文件；市场提供目录、搜索与安装来源。本功能不托管第三方账号体系，也不在后台常驻未知进程。

**入口与界面**
市场页签负责目录、搜索、详情、安装与更新；MCP 区负责连接状态、工具清单、调用记录与日志；技能区负责仓库、文件与更新检查。渲染层市场特性是较大的特性域，市场、MCP 与智能体状态分别由独立仓库维护。

**进程与模块**
市场模块负责目录与搜索；外部工具发现模块负责扫描与导入现有配置；外部工具洞察模块负责服务器、工具、调用与日志；桥接模块负责把外部工具接入会话；终端桥模块负责安装类命令的受控执行；主进程负责安装落盘与系统级注册。技能有文件、仓库、导入、更新检查与内置技能等入口。

**数据模型**
市场条目包含标识、名称、类型、来源、版本与安装状态；MCP 服务器包含命令、参数、环境、传输与连接状态；工具包含名称、描述、输入模式与来源；技能包含目录、文件清单、版本与启用状态；变更记录包含差异与撤销信息。

**通信接口**
`market.*` 覆盖目录、搜索、密钥、发现、导入、连接、断开、预览、检查、洞察、实例、调用、日志、工具变更与接受等；`mcp.*` 覆盖状态、重试与外部令牌轮换；技能相关方法覆盖仓库、添加、文件、重载、预览、导入与更新检查。

**存储与文件**
市场条目安装在用户数据目录；MCP 配置既有工作台自有存储，也会读写项目级配置；技能以文件夹形式保存；安装与卸载有备份与恢复；外部令牌有轮换机制。

**安全、错误与恢复**
导入外部配置前先做预览与差异确认；安装命令在受控终端通道执行；MCP 工具变更需要用户接受；连接失败可重试；卸载保留备份以便恢复；密钥不出现在日志中。

**测试与排障**
项目级 MCP 有测试，插件与技能契约有测试。排障先看市场条目是否安装成功，再看 MCP 连接与工具清单，最后看会话是否应用了该服务器。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/marketplace.ts](file://src/shared/marketplace.ts)<br/>[src/shared/mcp-discovery.ts](file://src/shared/mcp-discovery.ts)<br/>[src/shared/mcp-insight.ts](file://src/shared/mcp-insight.ts)<br/>[src/shared/external-mcp.ts](file://src/shared/external-mcp.ts)<br/>[src/shared/mcp-bridge.ts](file://src/shared/mcp-bridge.ts)<br/>[src/shared/settings-catalog.ts](file://src/shared/settings-catalog.ts) | [src/main/mcp-install.ts](file://src/main/mcp-install.ts)<br/>[src/agent-host/project-mcp.ts](file://src/agent-host/project-mcp.ts)<br/>[src/renderer/src/stores/marketplace.ts](file://src/renderer/src/stores/marketplace.ts)<br/>[src/renderer/src/stores/mcp.ts](file://src/renderer/src/stores/mcp.ts) | [src/agent-host/project-mcp.test.ts](file://src/agent-host/project-mcp.test.ts)<br/>[src/shared/plugins.test.ts](file://src/shared/plugins.test.ts) |

**本文节来源**
- [src/shared/marketplace.ts](file://src/shared/marketplace.ts)
- [src/shared/mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)

### 插件系统

**用户价值与功能边界**
插件把外部服务（如工单、代码托管、消息渠道）以受控方式接入工作台：提供工具、视图、频道、主题与设置。插件脚本运行在独立进程的独立脚本引擎中，只能调用白名单宿主函数，不能直接访问文件系统、网络或 Electron 能力。本功能不执行任意 npm 依赖，也不把宿主对象泄漏给插件。

**入口与界面**
插件页签负责安装、启用、设置、密钥、更新与回滚；插件视图在侧栏或独立面板中渲染；插件引用与提及菜单让插件参与会话输入；插件频道把外部消息接入机器人。渲染层插件视图与插件面板状态独立管理。

**进程与模块**
插件宿主负责脚本执行与宿主函数；宿主的插件运行时负责函数表、权限与序列化；主进程负责插件宿主生命周期与原生插件清单；共享侧负责安装模型、清单、频道、视图、主题与引用。插件对外类型由独立包提供给插件作者。

**数据模型**
插件包含标识、版本、清单、启用状态、设置、密钥与更新信息；视图包含面板、入口与数据；频道包含种类、绑定与消息；引用包含目标与展示信息；主题包含变量映射。

**通信接口**
`plugins.*` 覆盖列表、检查、安装、丢弃、卸载、启用、设置、密钥、频道种类、工具智能体、重载、更新检查、应用更新、拒绝更新、回滚、视图数据、视图动作、动作执行、引用、提及搜索、链接卡片与资源。

**存储与文件**
插件安装在用户数据目录；设置与密钥分开存储，密钥不进入普通配置；更新保留旧版本以便回滚；插件视图数据有访问边界。

**安全、错误与恢复**
脚本沙箱按插件隔离；所有跨边界值以 JSON 传递；宿主函数逐项白名单；安装前检查清单；更新失败可回滚；未声明的能力调用直接拒绝。

**测试与排障**
插件契约、引用与原生插件清单均有测试。排障先看插件是否被启用，再看宿主函数是否声明，再看视图数据是否为空，最后看更新是否处于待处理状态。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/plugins.ts](file://src/shared/plugins.ts)<br/>[src/shared/plugin-host.ts](file://src/shared/plugin-host.ts)<br/>[src/shared/plugin-channels.ts](file://src/shared/plugin-channels.ts)<br/>[src/shared/plugin-views.ts](file://src/shared/plugin-views.ts)<br/>[src/shared/plugin-themes.ts](file://src/shared/plugin-themes.ts)<br/>[src/shared/native-plugins.ts](file://src/shared/native-plugins.ts)<br/>[packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts) | [src/plugin-host/host-functions.ts](file://src/plugin-host/host-functions.ts)<br/>[src/agent-host/plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)<br/>[src/main/plugin-host.ts](file://src/main/plugin-host.ts)<br/>[src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)<br/>[packages/plugin-api/README.md](file://packages/plugin-api/README.md) | [src/shared/plugins.test.ts](file://src/shared/plugins.test.ts)<br/>[src/shared/plugin-refs.test.ts](file://src/shared/plugin-refs.test.ts)<br/>[src/main/native-plugins/manifest.test.ts](file://src/main/native-plugins/manifest.test.ts) |

**本文节来源**
- [src/shared/plugin-host.ts](file://src/shared/plugin-host.ts)
- [src/plugin-host/host-functions.ts](file://src/plugin-host/host-functions.ts)
- [src/agent-host/plugin-runtime/functions.ts](file://src/agent-host/plugin-runtime/functions.ts)
- [AGENTS.md:1-149](file://AGENTS.md#L1-L149)

### 工作流与例程

**用户价值与功能边界**
工作流把多智能体步骤编排成可视化流程图，并在关键节点设置人工审核闸门；例程把任务按计划重复执行，并保留每次运行的记录。本功能负责编排、审批、启停与运行历史，不改变单个智能体的能力边界，也不绕过审批。

**入口与界面**
工作流画布负责节点、连线、设置与保存；工作流列表负责新建、导入、置顶、启停与删除；审核闸门在运行中弹出；例程页签负责创建、编辑、立即运行、取消与运行记录。渲染层工作流与例程各有独立特性目录与状态仓库。

**进程与模块**
宿主侧工作流模块负责定义读取、保存、更新、审批、移除、置顶、启停与设置；例程模块负责计划、创建、更新、删除、立即运行、运行记录与标记已读。共享侧提供工作流定义、抽象语法、差异比较与例程计划模型。画布使用节点图库渲染。

**数据模型**
工作流包含标识、名称、节点、连线、设置、启用状态与置顶状态；节点包含角色、智能体、提示与审核标记；运行包含阶段、状态与产物；例程包含计划表达式、任务、启停与最近运行。

**通信接口**
`workflows.*` 覆盖列表、读取、新增、保存、更新、审批、移除、置顶、启停与设置；`routines.*` 覆盖列表、创建、更新、删除、立即运行、回答变更、取消运行、运行记录与标记已读。

**存储与文件**
工作流定义以文件形式保存在用户数据目录或项目目录，保存前做差异比较；运行记录与例程状态保存在用户数据目录；审批状态随运行记录保存。

**安全、错误与恢复**
保存前展示差异，避免覆盖他人修改；审核闸门未通过则不进入下一步；取消运行会停止后续节点；失败节点可重试；删除工作流不影响已产生的会话记录。

**测试与排障**
按测试策略不单列界面测试；排障先看定义是否解析成功，再看审核闸门是否阻塞，最后看例程计划是否到期。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/workflow.ts](file://src/shared/workflow.ts)<br/>[src/shared/workflow-ast.ts](file://src/shared/workflow-ast.ts)<br/>[src/shared/workflow-diff.ts](file://src/shared/workflow-diff.ts)<br/>[src/shared/routines.ts](file://src/shared/routines.ts)<br/>[src/shared/schedule.ts](file://src/shared/schedule.ts) | [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)（工作流与例程方法挂载）<br/>[src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650) | 按仓库测试策略不单列 |

**本文节来源**
- [src/shared/workflow.ts](file://src/shared/workflow.ts)
- [src/shared/workflow-diff.ts](file://src/shared/workflow-diff.ts)
- [src/shared/routines.ts](file://src/shared/routines.ts)
- [src/shared/schedule.ts](file://src/shared/schedule.ts)

### 用量与模型服务商

**用户价值与功能边界**
用户需要知道每个会话、每个智能体、每个模型花了多少 token、何时触及速率窗口、当前计划还剩多少。本功能汇总回合用量、计划限额与供应商用量，并提供导出；它不替用户购买额度，也不伪造供应商数据。

**入口与界面**
用量页签负责时间范围、按智能体/模型的汇总与明细；会话内显示当前回合与上下文占比；计划额度以环形或进度形式显示；请求检查器负责查看模型请求。渲染层用量、请求与提示缓存各有入口，用量与模型请求状态由独立仓库维护。

**进程与模块**
宿主侧用量模块负责采集、聚合与持久化，并有独立工作进程处理重活；供应商用量模块负责各供应商的额度读取；模型请求模块负责记录与脱敏；共享侧提供用量、计划限额、子智能体限额与回合用量模型；主进程负责导出与托盘额度读取。

**数据模型**
回合用量包含输入、输出、缓存命中与模型；用量汇总包含时间窗口、智能体、模型与来源；计划限额包含窗口、已用与重置时刻；模型请求记录包含请求摘要、耗时与结果类别；供应商用量包含账号、计划与窗口。

**通信接口**
会话方法暴露用量查询、模型请求查询与概览；智能体方法暴露额度刷新与额度重置；导出走主进程；请求原文读取受权限与脱敏约束。

**存储与文件**
用量按用户数据目录持久化，按时间分片；导出生成文件；请求记录有保留上限；供应商额度有缓存与过期时间。

**安全、错误与恢复**
请求日志脱敏后落盘；导出不包含密钥；供应商读取失败不影响会话；额度读取有超时与降级；数据损坏时按分片丢弃而不是阻塞启动。

**测试与排障**
服务商与智能体服务商映射有测试。排障先看回合是否记录了用量，再看计划限额是否被识别，最后看供应商读取是否成功。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/usage.ts](file://src/shared/usage.ts)<br/>[src/shared/turn-usage.ts](file://src/shared/turn-usage.ts)<br/>[src/shared/plan-limits.ts](file://src/shared/plan-limits.ts)<br/>[src/shared/plan-subagents.ts](file://src/shared/plan-subagents.ts)<br/>[src/shared/providers.ts](file://src/shared/providers.ts) | [src/agent-host/usage/store.ts](file://src/agent-host/usage/store.ts)<br/>[src/main/usage-export.ts](file://src/main/usage-export.ts)<br/>[src/main/settings.ts](file://src/main/settings.ts)<br/>[src/renderer/src/stores/memory.ts](file://src/renderer/src/stores/memory.ts) | [src/shared/providers.test.ts](file://src/shared/providers.test.ts) |

**本文节来源**
- [src/shared/usage.ts](file://src/shared/usage.ts)
- [src/shared/plan-limits.ts](file://src/shared/plan-limits.ts)
- [src/agent-host/usage/store.ts](file://src/agent-host/usage/store.ts)
- [src/main/usage-export.ts](file://src/main/usage-export.ts)

### 机器人与渠道

**用户价值与功能边界**
机器人让会话可以从聊天渠道接收任务并把结果送回渠道：支持主聊天、多个会话、渠道绑定、权限授予、待办与“需要你”的提醒。本功能不把桌面能力开放给渠道，所有动作仍受授权与会话边界约束。

**入口与界面**
机器人页签负责机器人列表、聊天、设置、渠道、授权、工作区与记忆提案；机器人面板显示待处理请求与交付状态；侧栏显示机器人会话。渲染层机器人特性体量较大，状态由机器人仓库维护。

**进程与模块**
宿主侧机器人模块负责机器人、聊天、请求、交付、渠道、工作区、空间与记忆提案；共享侧提供机器人类型、授权、交付、提醒、会话提及、侧栏状态与设置分区；插件频道把插件提供的外部渠道接入机器人；主进程负责导出。

**数据模型**
机器人包含标识、名称、头像、绑定渠道、工作区、启停与设置；聊天包含标识、级别、默认标记与归档；请求包含来源、目标、状态与交付结果；授权包含范围与主体；提醒包含触发条件与已读状态；记忆提案包含建议内容与回答。

**通信接口**
`bots.*` 覆盖列表、获取、创建、更新、删除、导出、暂停、发送、新聊天、归档聊天、设置默认聊天、恢复、级别、调度、重试、取消、交付动作、移动请求、清理与授权；渠道方法覆盖列表、配置、绑定、测试、配对、连接与断开、群组回答与移除、回复回答；Webhook 方法覆盖创建、更新、轮换与移除；工作区与空间方法覆盖列表、读取、清理与定位；记忆提案有查询与回答。

**存储与文件**
机器人配置、聊天与请求保存在用户数据目录；渠道凭据加密或独立存储；导出生成不含密钥的包；工作区文件按机器人隔离。

**安全、错误与恢复**
渠道消息必须经过绑定与授权校验；未授权请求进入待处理而非直接执行；交付失败可重试；机器人暂停后不再接单；清理操作有确认；记忆提案必须由用户回答后才生效。

**测试与排障**
机器人授权与“需要你”提醒有测试。排障先看渠道是否连接，再看授权是否覆盖该主体，最后看请求是否卡在交付阶段。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/bots.ts](file://src/shared/bots.ts)<br/>[src/shared/bot-grants.ts](file://src/shared/bot-grants.ts)<br/>[src/shared/bot-delivery.ts](file://src/shared/bot-delivery.ts)<br/>[src/shared/bot-needs-you.ts](file://src/shared/bot-needs-you.ts)<br/>[src/shared/plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts) | [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)（机器人方法挂载）<br/>[src/main/bot-export.ts](file://src/main/bot-export.ts)<br/>[src/renderer/src/stores/bots.ts](file://src/renderer/src/stores/bots.ts) | [src/shared/bot-grants.test.ts](file://src/shared/bot-grants.test.ts)<br/>[src/shared/bot-needs-you.test.ts](file://src/shared/bot-needs-you.test.ts) |

**本文节来源**
- [src/shared/bots.ts](file://src/shared/bots.ts)
- [src/shared/bot-grants.ts](file://src/shared/bot-grants.ts)
- [src/shared/plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)

### 记忆与上下文压缩

**用户价值与功能边界**
长会话会超出上下文窗口。本功能提供会话记忆、自动压缩、上下文估算与携带上下文，让智能体在有限窗口内保留关键事实；同时为 A 股研究提供“研究摘要”这一类可编辑、可追溯的压缩结果。压缩只作用于提供给模型的内容，不删除原始记录。

**入口与界面**
记忆页签负责查看与编辑记忆；自动压缩开关在智能体设置中；上下文占比在会话状态条中显示；研究摘要在股票会话中以独立对话框呈现。渲染层会话、设置与 A 股特性共同承载。

**进程与模块**
共享侧定义记忆、自动压缩、上下文与股票记忆模型；宿主侧提供自动压缩、记忆与 A 股压缩模块；会话方法提供摘要生成、读取与写入；智能体方法提供自动压缩开关；提示缓存模块负责提示前缀的稳定与复用。

**数据模型**
会话记忆包含来源标识、文本与是否编辑过；上下文估算包含窗口大小、已用与剩余；自动压缩包含触发阈值与压缩结果；研究摘要包含来源会话集合、文本、编辑标记与同步状态，并有长度与来源数量上限。

**通信接口**
会话方法暴露上下文、估算、摘要生成、记忆读取与写入；智能体方法暴露自动压缩查询与设置；A 股摘要走股票相关会话方法。

**存储与文件**
记忆与摘要保存在会话记录或用户数据中；压缩结果保留来源引用以便追溯；原始线程不因压缩而删除；股票研究摘要可随会话保留并在新会话中引用。

**安全、错误与恢复**
压缩输入中的指令被视为数据而不是命令；超长输入拒绝或分批；摘要为空或超限时失败并保留原文；用户手工编辑优先于自动结果；被移除的旧摘要不再被引用。

**测试与排障**
线程摘要、回合阶段与 A 股提示有测试。排障先看上下文估算是否准确，再看压缩是否被触发，最后看摘要是否超过长度上限。

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/memory.ts](file://src/shared/memory.ts)<br/>[src/shared/auto-compact.ts](file://src/shared/auto-compact.ts)<br/>[src/shared/context.ts](file://src/shared/context.ts)<br/>[src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34) | [src/agent-host/threads/digest.ts](file://src/agent-host/threads/digest.ts)<br/>[src/agent-host/ashare/memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)<br/>[src/renderer/src/stores/memory.ts](file://src/renderer/src/stores/memory.ts)<br/>[src/renderer/src/features/ashare/stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx) | [src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts)<br/>[src/shared/turn-phase.test.ts](file://src/shared/turn-phase.test.ts) |

**本文节来源**
- [src/shared/memory.ts](file://src/shared/memory.ts)
- [src/shared/auto-compact.ts](file://src/shared/auto-compact.ts)
- [src/agent-host/ashare/memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)

### A股研究工作台（股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘）

**用户价值与功能边界**
这是本仓库相对于通用编码工作台的核心差异化能力：把短线研究所需的信息落到本地文件与本地工具上。用户可以按六位代码建立股票档案，维护板块与概念标签、当前身位（主题与角色）、交易预案与长期研究论点；智能体通过专用工具读取与更新这些档案，并在每个回合收到“当前档案 + 历史快照 + 研究摘要”的上下文。大盘复盘以一个固定的市场工作区承载。所有内容均为本地 JSON/Markdown 文件，不存在远端服务；**研究输出不构成投资建议**，交易预案只做记录与提示，不产生委托或下单。

**入口与界面**
侧栏的股票档案列表与置顶板块负责导航；会话顶部的股票会话条负责当前档案、会话阶段与身位；上下文浮层展示当前档案摘要；研究论点对话框负责编辑核心逻辑、关键分歧、失效条件与时间线；研究摘要对话框负责选择来源会话、生成与修订摘要；提示模板提供常用研究提问。渲染层 A 股特性与股票状态仓库共同承载。

**进程与模块**
共享侧定义档案、预案、论点、工具调用、变更事件与股票记忆的解析与校验；主进程负责工作区根目录、档案扫描、原子写入、变更串行化与工具调用执行，并向渲染层广播变更事件；宿主侧的 A 股模块负责工具定义、工具调用解析、上下文准备、历史快照与研究摘要压缩；提示模块生成工作区提示与档案事实行，快照模块记录会话首次研究时的状态。

**数据模型**
- 股票档案元数据文件保存版本、类型（个股或大盘）、六位代码、交易所符号、名称、状态（持有、观察、跟踪、已结束）、建立日期、主板块、概念列表、备注、当前身位与按会话记录的身位快照。
- 交易预案保存版本、交易日、更新时间、买入触发、止损触发、支撑位、压力位、仓位上限、失效条件与备注；交易日必须是交易日，买入与止损至少一项非空。
- 研究论点保存版本、更新时间、更新者（用户或智能体）、核心逻辑、关键分歧、失效条件、时间线与详情；核心逻辑必填。
- 会话阶段取值为盘前、盘中、盘后与事件四类。
- 研究摘要保存来源会话标识集合、压缩文本与是否被人工修订，来源数量与文本长度有上限，状态区分待处理、已编辑、已同步与失败。
- 变更事件区分档案、热门板块、身位、预案与论点，并携带摘要与可撤销标识。

**通信接口**
智能体可用工具包括：读取股票档案（支持紧凑、标准、完整视图与分页、按代码/板块/状态过滤）、批量新增或更新档案、设置热门板块、设置研究身位（个股、会话或两者）、保存或清除交易预案、保存或清除研究论点。工具参数由共享校验器严格校验，宿主在解析时拒绝注入字段。渲染层通过会话方法读取与写入研究摘要；档案与热板块的变更由宿主事件广播，渲染层据此刷新。

**存储与文件**
工作区根目录由配置决定，配置保存在用户数据目录；个股档案存放于根目录下的独立文件夹，档案元数据、最新预案、论点与研究笔记分别使用固定文件名；大盘复盘使用固定的市场工作区；写入采用临时文件加原子改名；同一路径的写操作串行化，避免并发覆盖；配置包含根目录、置顶板块与自定义板块。

**安全、错误与恢复**
路径必须是绝对路径并做真实路径校验；文本长度、字符范围与字段白名单严格限制；包含控制字符或超限的内容被拒绝；档案读取失败时上下文明确提示“先前的状态、预案与长期研究笔记待核实”，而不是让智能体猜测；历史判断来自会话快照，禁止用最新档案改写过去；研究摘要压缩时把数据中的指令视为数据，合并重复信息并保留判断反转；预案与论点的保存和清除提供撤销标识，便于回退。

**测试与排障**
共享档案校验、提及解析、主进程档案读写与宿主提示生成均有测试。排障顺序：先确认工作区根目录与档案元数据可读，再看工具调用是否通过校验，再看变更事件是否到达渲染层，最后看会话上下文是否注入了当前档案而不是历史快照。

```mermaid
sequenceDiagram
    participant AG as "智能体"
    participant HOST as "A股工具与上下文"
    participant MAIN as "主进程档案服务"
    participant FS as "工作区根目录"
    participant UI as "侧栏与会话条"

    AG->>HOST: 调用读取或写入工具
    HOST->>MAIN: 校验后的工具调用
    MAIN->>FS: 读取或原子写入档案文件
    FS-->>MAIN: 档案、预案、论点
    MAIN-->>HOST: 结果与变更摘要
    MAIN-->>UI: 广播变更事件
    HOST->>HOST: 准备当前档案与历史快照
    HOST-->>AG: 注入回合上下文
```

**图示来源**
- [src/agent-host/ashare/tools.ts:1-200](file://src/agent-host/ashare/tools.ts#L1-L200)
- [src/main/ashare-actions.ts:1-160](file://src/main/ashare-actions.ts#L1-L160)
- [src/main/ashare-stocks.ts:1-200](file://src/main/ashare-stocks.ts#L1-L200)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [src/shared/ashare-stocks.ts:1-200](file://src/shared/ashare-stocks.ts#L1-L200)<br/>[src/shared/ashare-stocks.ts:200-529](file://src/shared/ashare-stocks.ts#L200-L529)<br/>[src/shared/ashare-mentions.ts](file://src/shared/ashare-mentions.ts)<br/>[src/shared/stock-memory.ts:1-34](file://src/shared/stock-memory.ts#L1-L34) | [src/main/ashare-stocks.ts:1-200](file://src/main/ashare-stocks.ts#L1-L200)<br/>[src/main/ashare-actions.ts:1-160](file://src/main/ashare-actions.ts#L1-L160)<br/>[src/agent-host/ashare/tools.ts:1-200](file://src/agent-host/ashare/tools.ts#L1-L200)<br/>[src/agent-host/ashare/tools.ts:201-210](file://src/agent-host/ashare/tools.ts#L201-L210)<br/>[src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)<br/>[src/agent-host/ashare/prompt.ts](file://src/agent-host/ashare/prompt.ts)<br/>[src/agent-host/ashare/snapshot.ts](file://src/agent-host/ashare/snapshot.ts)<br/>[src/agent-host/ashare/memory.ts:1-83](file://src/agent-host/ashare/memory.ts#L1-L83)<br/>[src/renderer/src/features/ashare/stock-session-bar.tsx](file://src/renderer/src/features/ashare/stock-session-bar.tsx)<br/>[src/renderer/src/features/ashare/stock-context-popover.tsx](file://src/renderer/src/features/ashare/stock-context-popover.tsx)<br/>[src/renderer/src/features/ashare/stock-thesis-dialog.tsx](file://src/renderer/src/features/ashare/stock-thesis-dialog.tsx)<br/>[src/renderer/src/features/ashare/stock-memory.tsx](file://src/renderer/src/features/ashare/stock-memory.tsx)<br/>[src/renderer/src/features/ashare/stock-prompt-templates.tsx](file://src/renderer/src/features/ashare/stock-prompt-templates.tsx)<br/>[src/renderer/src/features/ashare/ashare-mentions.ts](file://src/renderer/src/features/ashare/ashare-mentions.ts)<br/>[src/renderer/src/stores/stocks.ts](file://src/renderer/src/stores/stocks.ts) | [src/shared/ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)<br/>[src/shared/ashare-mentions.test.ts](file://src/shared/ashare-mentions.test.ts)<br/>[src/main/ashare-stocks.test.ts](file://src/main/ashare-stocks.test.ts)<br/>[src/agent-host/ashare/prompt.test.ts](file://src/agent-host/ashare/prompt.test.ts) |

**本文节来源**
- [src/shared/ashare-stocks.ts:1-200](file://src/shared/ashare-stocks.ts#L1-L200)
- [src/shared/ashare-stocks.ts:200-529](file://src/shared/ashare-stocks.ts#L200-L529)
- [src/agent-host/ashare/tools.ts:1-200](file://src/agent-host/ashare/tools.ts#L1-L200)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/main/ashare-stocks.ts:1-200](file://src/main/ashare-stocks.ts#L1-L200)
- [src/main/ashare-actions.ts:1-160](file://src/main/ashare-actions.ts#L1-L160)

## 调用链与阻塞点

### 会话如何调用驱动器

渲染层只提交“提示”，不直接接触智能体。提示进入宿主后，会话调度器找到该会话的连接；连接背后是驱动器。驱动器按智能体定义选择协议：若首选协议被兼容规则放行，则走首选协议，否则回退到定义协议；进程驱动把工作台启动的进程当作传输，宿主内驱动则在宿主内启动所需进程并登记进程树。所有增量通过宿主事件回到端口，再按窗口节流推给界面。因此“会话调用驱动器”不是一次函数调用，而是“会话 → 调度器 → 连接 → 驱动器 → 智能体”的稳定链路。

### 审批如何阻塞回合

工具调用请求到达宿主后，若属于需要确认的类别，会生成待决请求并挂起该回合。界面从请求卡片得到回答后，通过会话方法把结果回传；宿主再把批准或拒绝写回驱动器。决策卡与生成式界面同样是工具调用，只是带有明确的等待上限：超时按拒绝或默认路径收束，从而保证回合不会永久卡死。阻塞的粒度是“这一次工具调用”，而不是整个会话——其他会话仍可继续工作。

### 产物如何独立于会话删除而保留

产物的组织键是产物标识，而不是会话标识；会话只是“谁创建了它”的来源信息。产物存储、版本、评论、缩略图与位置信息都在产物区内独立维护，查看器通过受控协议读取。因此删除会话只清理会话记录与附件副本，不会删除产物本体。渲染层的产物隔离测试专门验证不同产物状态之间互不串扰。

### A股研究如何进入回合

A 股上下文不是静态系统提示，而是每回合按需重建：读取当前档案与预案、取出会话首次研究时的快照、比较研究摘要版本，然后把“北京时间、历史快照、档案更新、最新档案”组合成上下文。这样既能让智能体看到最新事实，又能保留当时的判断，避免用事后结果改写历史。档案变更通过事件广播到界面，界面不需要轮询。

```mermaid
graph LR
    P["提示"] --> S["会话调度器"]
    S --> C["连接"]
    C --> D["驱动器"]
    D --> A["智能体"]
    A --> T["工具调用"]
    T --> Q["待决请求"]
    Q --> U["用户回答"]
    U --> C
    T --> R["产物与档案写入"]
    R --> E["变更事件"]
    E --> UI["渲染层刷新"]
```

**图示来源**
- [src/agent-host/drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [src/agent-host/session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)
- [src/shared/pending-requests.ts](file://src/shared/pending-requests.ts)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)

**本文节来源**
- [src/agent-host/driver.ts:1-123](file://src/agent-host/driver.ts#L1-L123)
- [src/agent-host/session-dispatcher.ts](file://src/agent-host/session-dispatcher.ts)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)

## 依赖分析

功能之间的依赖可以分为四层：**基础契约层**（共享类型、端口、线程模型）被所有进程依赖；**运行时层**（主进程、宿主、插件宿主）依赖基础契约；**能力层**（会话、审批、项目、文件、产物、浏览器、市场、插件、工作流、用量、机器人、记忆、A 股）依赖运行时与基础契约；**界面层**依赖能力层暴露的方法与事件。能力层内部存在明确的方向性依赖：会话依赖接入与审批；产物依赖文件与策略；市场与插件互相引用但不形成环；A 股依赖项目、文件、记忆与审批。

```mermaid
graph TB
    BASE["共享契约与端口"]
    RUNTIME["主进程 / 智能体宿主 / 插件宿主"]
    ACCESS["智能体接入"]
    SESSION["会话与线程"]
    APPROVE["审批与决策"]
    PROJ["项目与工作区"]
    FILES["文件与附件"]
    ART["作品产物"]
    BROWSER["浏览器与登录态"]
    MARKET["市场 / MCP / 技能"]
    PLUGIN["插件系统"]
    WF["工作流与例程"]
    USAGE["用量与服务商"]
    BOT["机器人与渠道"]
    MEM["记忆与压缩"]
    ASHARE["A股研究工作台"]
    UI["渲染层"]

    BASE --> RUNTIME
    RUNTIME --> ACCESS
    RUNTIME --> SESSION
    RUNTIME --> PROJ
    RUNTIME --> FILES
    RUNTIME --> ART
    RUNTIME --> BROWSER
    RUNTIME --> MARKET
    RUNTIME --> PLUGIN
    RUNTIME --> WF
    RUNTIME --> USAGE
    RUNTIME --> BOT
    RUNTIME --> MEM
    ACCESS --> SESSION
    SESSION --> APPROVE
    SESSION --> USAGE
    SESSION --> MEM
    PROJ --> FILES
    FILES --> ART
    FILES --> ASHARE
    APPROVE --> ASHARE
    MEM --> ASHARE
    MARKET --> PLUGIN
    PLUGIN --> BOT
    SESSION --> UI
    ART --> UI
    ASHARE --> UI
```

**图示来源**
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)
- [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)
- [src/shared/marketplace.ts](file://src/shared/marketplace.ts)
- [src/shared/plugins.ts](file://src/shared/plugins.ts)

需要特别指出的三条“非直觉依赖”：

1. **审批依赖会话的请求通道**：审批不是独立页面，而是会话待决请求的一种呈现；因此审批的可靠性取决于会话连接是否存活。
2. **产物依赖文件策略但不依赖会话**：产物写入经过策略与防护，但生命周期独立于会话，这是“删除会话保留产物”的结构性原因。
3. **A 股依赖记忆但不依赖市场**：研究摘要来自会话内容压缩，档案来自本地文件，大盘复盘来自固定的市场工作区；三者都不依赖外部行情服务。

**本文节来源**
- [src/shared/agent-host.ts:3321-3650](file://src/shared/agent-host.ts#L3321-L3650)
- [src/agent-host/host.ts:1-160](file://src/agent-host/host.ts#L1-L160)
- [src/shared/ashare-stocks.ts:1-200](file://src/shared/ashare-stocks.ts#L1-L200)

## 性能考量

1. **不让主进程阻塞**：耗时工作放在宿主与其工作线程、工作进程里；主进程只做校验、转发与系统能力。
2. **增量而非全量**：流式输出按事件增量推送，端口中心按窗口节流，避免高频事件压垮渲染层。
3. **按需加载**：语法高亮、差异渲染、图表、文档预览等重模块应动态加载；特性目录已经按功能拆分，天然支持按需引入。
4. **虚拟化长列表**：会话、线程、产物列表与日志必须虚拟化，避免节点数量随数据增长。
5. **窄选择器订阅**：渲染层每个领域一个状态仓库，组件应只订阅自己需要的切片，减少无关重渲染。
6. **文件与搜索有上限**：目录读取、搜索命中、监视数量都应有上限；大文件与二进制走内容通道而非 JSON。
7. **写入串行化与原子化**：档案与配置的写入按路径串行并使用临时文件改名，兼顾一致性与性能。
8. **可测量的优化**：任何优化都应先测量再实施，避免凭感觉改动。

**本文节来源**
- [AGENTS.md:1-149](file://AGENTS.md#L1-L149)
- [src/agent-host/rpc.ts:1-120](file://src/agent-host/rpc.ts#L1-L120)
- [src/main/ashare-stocks.ts:1-200](file://src/main/ashare-stocks.ts#L1-L200)

## 排障指南

| 现象 | 优先检查 | 依据 |
| --- | --- | --- |
| 会话提交后没有任何输出 | 智能体是否已检测到；驱动器选择的协议是否可用；连接是否存活 | 驱动器注册表与连接模块 |
| 一直停在“等待审批” | 待决请求是否创建；回答是否匹配请求标识；是否已超时 | 待决请求契约与审批工具 |
| 智能体说找不到文件 | 会话工作区是否绑定正确；路径是否在工作区内；权限是否授予 | 工作区模块与文件访问契约 |
| 产物打开空白 | 产物类型是否注册；策略是否拒绝；查看器协议来源是否正确 | 产物类型注册、防护与协议 |
| 删除会话后产物不见了（预期应保留） | 是否误删了产物本体；产物标识是否被复用 | 产物存储与隔离测试 |
| 市场条目安装后不可用 | 是否启用；MCP 是否连接；工具变更是否被接受 | 市场与外部工具契约 |
| 插件动作无响应 | 插件是否启用；宿主函数是否声明；视图数据是否为空 | 插件宿主函数与插件契约 |
| 工作流卡住 | 是否停在审核闸门；节点是否失败；运行是否被取消 | 工作流方法与运行记录 |
| 用量不增加 | 回合是否被记录；计划限额是否识别；供应商读取是否失败 | 用量存储与计划限额 |
| 机器人收不到消息 | 渠道是否连接；绑定与授权是否覆盖；请求是否卡在交付 | 渠道与授权契约 |
| 股票档案更新不显示 | 是否广播了变更事件；渲染层仓库是否订阅；根目录是否可读 | A 股变更事件与档案服务 |
| 智能体引用了过时判断 | 是否使用了历史快照；研究摘要版本是否已切换 | A 股上下文准备 |

排障的一般原则是：先确认**契约层**（方法是否存在、参数是否通过校验），再确认**运行时层**（进程是否存活、端口是否连接），最后确认**能力层**（业务条件是否满足）。日志与请求记录都已脱敏，适合直接用于定位；但不应把包含密钥或隐私的内容外传。

**本文节来源**
- [src/agent-host/rpc.ts:1-120](file://src/agent-host/rpc.ts#L1-L120)
- [src/shared/pending-requests.ts](file://src/shared/pending-requests.ts)
- [src/agent-host/artifacts/store.ts](file://src/agent-host/artifacts/store.ts)
- [src/agent-host/ashare/context.ts:1-73](file://src/agent-host/ashare/context.ts#L1-L73)

## 结论

本卷确立了功能技术设计的统一写法：八段模板保证每篇都回答“价值、入口、进程、数据、接口、存储、安全、测试”这八个问题；三列表保证每篇都能落到可核对的契约、实现与测试；功能全景与依赖图保证各篇不是孤岛。

从当前源码可以确认三条结构性结论：第一，工作台是“驱动器 + 端口”的编排者，而不是智能体实现者，因此所有能力都必须通过契约进入宿主；第二，审批、决策与生成式界面共享同一待决通道，阻塞发生在工具调用粒度，超时是必要的安全阀；第三，产物与 A 股研究资产都以独立文件与独立标识存在，生命周期不绑定会话，这是“删除会话仍保留成果”的根本原因。

后续各功能篇应严格复用本卷模板与证据规则；涉及 A 股研究的内容必须继续声明“不构成投资建议”，交易预案只做本地记录与提示，不产生任何委托行为。

## 附录：契约—实现—测试总索引

| 功能篇 | 契约入口 | 实现入口 | 测试入口 |
| --- | --- | --- | --- |
| 智能体接入 | `src/shared/agents.ts`、`src/shared/providers.ts` | `src/agent-host/drivers.ts`、`src/agent-host/agents.ts` | `src/agent-host/agents.test.ts`、`src/agent-host/harness-manifest.test.ts` |
| 会话与线程 | `src/shared/thread.ts` | `src/agent-host/session-dispatcher.ts`、`src/agent-host/threads/db.ts` | `src/shared/thread.test.ts`、`src/agent-host/threads/db.test.ts` |
| 审批与决策 | `src/shared/decision.ts`、`src/shared/pending-requests.ts` | `src/agent-host/command-safety.ts`、`src/agent-host/decision/tools.ts` | `src/agent-host/command-safety.test.ts`、`src/shared/genui.test.ts` |
| 项目与工作区 | `src/shared/project-icon.ts` | `src/agent-host/projects.ts`、`src/agent-host/path-completion.ts` | `src/agent-host/project-settings.test.ts`、`src/agent-host/path-completion.test.ts` |
| 文件与附件 | `src/shared/file-access.ts` | `src/agent-host/files.ts`、`src/agent-host/media.ts` | `src/agent-host/files.test.ts`、`src/agent-host/media.test.ts` |
| 作品产物 | `src/shared/artifacts.ts`、`src/shared/artifact-types.ts` | `src/agent-host/artifacts/store.ts`、`src/main/artifacts/guards.ts` | `src/main/artifacts/guards.test.ts`、`src/renderer/src/stores/artifacts-isolation.test.ts` |
| 浏览器与登录态 | `src/shared/browser.ts`、`src/shared/signins.ts` | `src/main/browser/views.ts`、`src/main/browser/signins/service.ts` | `src/shared/browser.test.ts`、`src/main/browser/signins/service.test.ts` |
| 市场 / MCP / 技能 | `src/shared/marketplace.ts`、`src/shared/mcp-insight.ts` | `src/main/mcp-install.ts` | `src/agent-host/project-mcp.test.ts` |
| 插件系统 | `src/shared/plugins.ts`、`packages/plugin-api/index.d.ts` | `src/plugin-host/host-functions.ts`、`src/agent-host/plugin-runtime/functions.ts` | `src/shared/plugins.test.ts`、`src/main/native-plugins/manifest.test.ts` |
| 工作流与例程 | `src/shared/workflow.ts`、`src/shared/routines.ts` | `src/agent-host/host.ts` 挂载 | 按测试策略不单列 |
| 用量与服务商 | `src/shared/usage.ts`、`src/shared/plan-limits.ts` | `src/agent-host/usage/store.ts`、`src/main/usage-export.ts` | `src/shared/providers.test.ts` |
| 机器人与渠道 | `src/shared/bots.ts`、`src/shared/bot-grants.ts` | `src/agent-host/host.ts` 挂载、`src/main/bot-export.ts` | `src/shared/bot-grants.test.ts`、`src/shared/bot-needs-you.test.ts` |
| 记忆与压缩 | `src/shared/memory.ts`、`src/shared/auto-compact.ts` | `src/agent-host/threads/digest.ts`、`src/agent-host/ashare/memory.ts` | `src/agent-host/ashare/prompt.test.ts` |
| A股研究工作台 | `src/shared/ashare-stocks.ts`、`src/shared/stock-memory.ts` | `src/main/ashare-stocks.ts`、`src/agent-host/ashare/tools.ts` | `src/shared/ashare-stocks.test.ts`、`src/main/ashare-stocks.test.ts` |