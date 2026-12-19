# Marketplace、MCP 与 Skills 生态

<cite>
**本文参考文件**
- [marketplace.ts](file://src/shared/marketplace.ts)
- [mcp-fingerprint.ts](file://src/shared/mcp-fingerprint.ts)
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [mcp-call.ts](file://src/shared/mcp-call.ts)
- [thread.ts](file://src/shared/thread.ts)
- [skill-terminal.ts](file://src/shared/skill-terminal.ts)
- [plugins.ts](file://src/shared/plugins.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)
- [catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [registry.ts](file://src/agent-host/marketplace/registry.ts)
- [servers.ts](file://src/agent-host/marketplace/servers.ts)
- [connections.ts](file://src/agent-host/marketplace/connections.ts)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [mcp-config.ts](file://src/agent-host/marketplace/mcp-config.ts)
- [mcp-config-paths.ts](file://src/agent-host/marketplace/mcp-config-paths.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts)
- [mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [router.ts](file://src/agent-host/mcp-router/router.ts)
- [skills.ts](file://src/agent-host/marketplace/skills.ts)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [own-plugins.ts](file://src/agent-host/marketplace/own-plugins.ts)
- [mcp-install.ts](file://src/main/mcp-install.ts)
- [market-keys.ts](file://src/main/market-keys.ts)
- [theme-catalog.ts](file://src/main/theme-catalog.ts)
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [market-shell.tsx](file://src/renderer/src/features/marketplace/market-shell.tsx)
- [listing.tsx](file://src/renderer/src/features/marketplace/listing.tsx)
- [item-page-model.ts](file://src/renderer/src/features/marketplace/item-page-model.ts)
- [install-dialogs.tsx](file://src/renderer/src/features/marketplace/install-dialogs.tsx)
- [add-dialogs.tsx](file://src/renderer/src/features/marketplace/add-dialogs.tsx)
- [connect.tsx](file://src/renderer/src/features/marketplace/connect.tsx)
- [mcp-library.tsx](file://src/renderer/src/features/marketplace/mcp-library.tsx)
- [mcp-server-page.tsx](file://src/renderer/src/features/marketplace/mcp-server-page.tsx)
- [mcp-tool-changes.tsx](file://src/renderer/src/features/marketplace/mcp-tool-changes.tsx)
- [mcp-review.tsx](file://src/renderer/src/features/marketplace/mcp-review.tsx)
- [mcp-terminal.tsx](file://src/renderer/src/features/marketplace/mcp-terminal.tsx)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [plugin-install.tsx](file://src/renderer/src/features/marketplace/plugin-install.tsx)
- [plugin-home.tsx](file://src/renderer/src/features/marketplace/plugin-home.tsx)
- [hooks.ts](file://src/renderer/src/features/marketplace/hooks.ts)
- [actions.ts](file://src/renderer/src/features/marketplace/actions.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构与本主题范围](#项目结构与本主题范围)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [数据模型](#数据模型)
7. [通信接口](#通信接口)
8. [安全模型](#安全模型)
9. [排障指南](#排障指南)
10. [三张总览表与子篇索引](#三张总览表与子篇索引)
11. [结论](#结论)

## 引言

Marketplace 是 Kettu 中安装与治理外部能力的统一入口。它面向三类可安装对象：**MCP 服务器**、**Skills（技能）**、**插件与主题**。其中 MCP 服务器负责把外部工具接入智能体会话；Skills 以 `SKILL.md` 为入口，把提示词、说明与配套资源打包交给智能体；插件与主题扩展界面与外观，其完整机制另篇展开。

本篇是 Marketplace 生态的总章，重点说明三件事：

- **入口与界面**：用户如何在 Marketplace 中搜索条目、查看详情、一键安装、完成授权，如何查看已安装服务器的连接状态、工具清单与工具变更，如何安装技能并写入终端配置。
- **进程与模块**：目录聚合、服务器装配、连接与 OAuth、配置读写、健康检查、运行时工具路由分别由哪些模块承担，彼此如何协作。
- **边界与安全**：条目来源如何判定可信度、命令如何被执行、凭据存放在哪里、哪些工具变更必须经过人工确认，以及常见故障如何定位。

需要特别说明的是：Marketplace 本身不依赖远端账号服务。目录来自官方 MCP Registry 与预先配置的 GitHub 技能仓库；安装记录、连接状态、密钥与令牌都落在本机——宿主设置、宿主状态文件、主进程密钥库中。技能与目录内容的读取结果会缓存一天，离线时仍可展示上一次的副本。

## 项目结构与本主题范围

与本主题直接相关的代码按进程与职责分为以下几组：

- **共享模型层（`src/shared`）**：`marketplace.ts` 定义条目、版本、来源、安装记录、连接、规格与输入项等核心类型；`mcp-fingerprint.ts` 定义端点指纹；`mcp-discovery.ts` 定义配置来源、发现文件错误与检查结果；`mcp-switch.ts` 定义服务器/工具开关与撤销；`mcp-insight.ts` 定义工具调用记录、服务器洞察与项目范围；`mcp-call.ts` 负责从工具调用标题中识别 MCP 调用；`skill-terminal.ts` 定义技能终端配置形状；`plugins.ts` 与 `plugin-themes.ts` 定义插件与主题模型。
- **Agent Host 宿主层（`src/agent-host/marketplace` 与 `src/agent-host/mcp-router`）**：`catalog.ts` 与 `registry.ts` 做目录聚合与注册表转换；`servers.ts` 把库内服务器装配给会话；`connections.ts` 与 `oauth.ts` 管理 OAuth 连接；`mcp-config.ts` 与 `mcp-config-paths.ts` 做配置读取、规范化与路径定位；`mcp-check.ts` 做健康检查；`mcp-tools.ts` 暴露五个 MCP 工具；`skills.ts`、`skill-catalog.ts`、`skill-tools.ts`、`skill-terminal.ts`、`tarball.ts` 组成技能库；`mcp-paste.ts` 解析粘贴输入；`mcp-terminal.ts` 与 `own-plugins.ts` 处理终端接管与外部插件读取；`mcp-router/router.ts` 是运行时路由。
- **主进程层（`src/main`）**：`mcp-install.ts` 是安装请求的落地入口；`market-keys.ts` 保存密钥库；`theme-catalog.ts` 汇总主题目录。
- **预加载桥与渲染层（`src/preload` 与 `src/renderer/src/features/marketplace`）**：渲染层提供市场外壳、列表与详情、安装对话框、连接流程、MCP 库与服务器页、工具变更审阅、技能库、终端配置、插件首页等界面；预加载桥把界面操作送入宿主与主进程。

**本节来源**
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [mcp-config-paths.ts:1-200](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L200)
- [skills.ts:1-180](file://src/agent-host/marketplace/skills.ts#L1-L180)

## 核心组件

**目录聚合（catalog 与 registry）** 负责回答“市场里有什么”。它把应用自带的精选清单与官方 MCP Registry 的条目合并为五个分区，并在用户输入时向注册表搜索。转换器只保留 Kettu 能运行的条目：优先远端地址，其次 npm、PyPI、OCI 包。

**服务器装配（servers）** 负责回答“某个会话能用哪些服务器、怎么给”。它按 `on`、`agents`、`projects` 过滤，把密钥库中已填写的输入注入请求头或环境，把远程服务器交给运行时路由，把仅支持 stdio 的 agent 交给桥接命令，并在输出与 stderr 中遮蔽密钥。

**连接与授权（connections 与 oauth）** 负责 OAuth 服务器的登录、令牌续期与状态呈现。连接状态分为已连接、未连接、需重新连接与错误；令牌由主进程加密保存，除发往对应服务器外不离开该模块。

**配置读写（mcp-config 与 mcp-config-paths）** 负责把 Claude Code、Codex、OpenCode、VS Code、Zed 等不同布局的配置文件解析成统一规格，并计算每个 agent、桌面应用与项目应当读取哪些文件。

**健康检查（mcp-check）** 以智能体的方式启动或连接服务器，依次完成 `start`、`initialize`、`tools/list`，返回连接成功、需要登录或失败原因。

**运行时工具路由（mcp-router）** 在会话运行期间持有服务器进程或远端连接，按会话令牌放行工具调用，并转发 JSON-RPC。

**MCP 工具（mcp-tools）** 让智能体自己列出、读取、检查、添加服务器并切换服务器或工具，但新增与切换必须走人工确认。

**技能库（skills 系列）** 负责技能目录仓库的读取与解包、技能安装、来源与信任标记、内置技能、外部目录导入、更新检查以及终端目录写入。

**插件与主题** 由 `plugins.ts`、`plugin-themes.ts`、`own-plugins.ts` 与主进程 `theme-catalog.ts` 支撑，读取 Claude Code 与 Codex 自身插件并汇总主题目录；完整机制另篇说明。

**本节来源**
- [registry.ts:1-150](file://src/agent-host/marketplace/registry.ts#L1-L150)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [skill-catalog.ts:1-160](file://src/agent-host/marketplace/skill-catalog.ts#L1-L160)

## 架构总览

下图展示 Marketplace 在渲染进程、预加载桥、宿主进程与主进程之间的分工，以及它与外部注册表、GitHub、远端与本地 MCP 服务器的关系。

```mermaid
graph TB
    subgraph R["渲染进程"]
        UI["Marketplace 页面与对话框"]
        Store["本地模型与动作"]
    end
    subgraph B["预加载桥"]
        Bridge["preload 通道"]
    end
    subgraph H["宿主进程"]
        Catalog["目录聚合 catalog / registry"]
        Servers["服务器装配 servers"]
        Conn["连接与授权 connections / oauth"]
        Conf["配置读写 mcp-config / mcp-config-paths"]
        Check["健康检查 mcp-check"]
        McpTools["MCP 工具 mcp-tools"]
        Router["运行时路由 mcp-router"]
        Skills["技能库 skills / skill-catalog"]
        Plugins["插件与主题模型"]
    end
    subgraph M["主进程"]
        Install["安装落地 mcp-install"]
        Keys["密钥库 market-keys"]
        Theme["主题目录 theme-catalog"]
    end
    Registry[("MCP Registry")]
    GitHub[("GitHub 技能仓库")]
    Remote[("远端 MCP 服务器")]
    Local[("本地 MCP 进程")]
    UI --> Store
    Store --> Bridge
    Bridge --> Catalog
    Bridge --> Conn
    Bridge --> Check
    Bridge --> Skills
    Bridge --> Plugins
    Catalog --> Registry
    Skills --> GitHub
    Servers --> Router
    Router --> Remote
    Router --> Local
    Conn --> Remote
    Check --> Remote
    Check --> Local
    Install --> Conf
    Keys --> Servers
    McpTools --> Check
    McpTools --> Conf
    Plugins --> Theme
```

**图表来源**
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)
- [registry.ts:1-150](file://src/agent-host/marketplace/registry.ts#L1-L150)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [skills.ts:1-180](file://src/agent-host/marketplace/skills.ts#L1-L180)
- [mcp-install.ts](file://src/main/mcp-install.ts)
- [market-keys.ts](file://src/main/market-keys.ts)
- [theme-catalog.ts](file://src/main/theme-catalog.ts)
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [market-shell.tsx](file://src/renderer/src/features/marketplace/market-shell.tsx)

## 详细组件分析

### 目录聚合：catalog 与 registry

**精选清单与分区。** 应用自带一份精选清单，为常用服务器补充展示用信息：是否由服务方官方发布、品牌标记、标题、描述，以及少数服务器的特殊规格或请求头前缀。分区固定为精选、开发、数据、效率、设计五组，每组的标题由应用文案按分区 id 提供。精选清单还承担一个安全职责：只有 id 与 URL 都精确匹配的本地 HTTP 条目（例如 Figma Desktop 的本地 MCP 服务）才被信任为“精选本地服务器”，其他注册表条目仍受公网 HTTPS 限制。

**注册表读取。** 目录服务以并发方式读取每个精选条目的最新版本，单条目响应上限 1 MiB、搜索响应上限 4 MiB、并发 6、超时 15 秒；返回 404 视为该条目已不存在并跳过。任意条目读取失败时，该条目沿用上一次保存的副本，且整个文件不会被重写；成功的读取会写入宿主状态中的 `state/market-catalog.json`，并记录抓取时间。目录默认保留 24 小时；超过时限后才重新读取，`cached` 模式允许返回过期副本并标记 `stale`。

**搜索。** 搜索先在本日副本的精选条目中按 id 或标题匹配，再向注册表请求最多 30 条结果；两者按 id 去重，精选条目排在前面，其余结果仍以精选条目优先排序。无网络时返回已匹配的精选条目并附带错误原因。搜索结果缓存 5 分钟，最多保留 50 个查询。

**条目转换。** 注册表条目只有在能形成可运行规格时才进入目录：先尝试远端 `streamable-http`，其次 `sse`，URL 必须是 HTTPS 且不含变量占位；否则尝试包，npm 走 `npx -y`、PyPI 走 `uvx`、OCI 走 `docker run -i --rm`，并只接受官方包注册表地址。带密钥且必须由用户在命令行输入的值会被排除，因为同机其他用户可能读到命令行；Docker 的 `-e NAME={var}` 会转成环境输入，避免值出现在命令行。已撤回、格式不合法或无法运行的条目直接不展示。

**登录方式推断。** 没有密钥输入的远端条目会被推断为 OAuth：GitHub 等已知设备码主机使用设备码流程，并移除 Authorization 输入；其他远端在没有密钥头时使用浏览器流程。Figma 的托管 MCP 因动态客户端注册受限，精选条目改为连接 Figma Desktop 的本地地址。

**本节来源**
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)
- [catalog.ts:201-413](file://src/agent-host/marketplace/catalog.ts#L201-L413)
- [registry.ts:1-150](file://src/agent-host/marketplace/registry.ts#L1-L150)
- [registry.ts:151-326](file://src/agent-host/marketplace/registry.ts#L151-L326)
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)

### 安装与配置：mcp-config 与 mcp-config-paths

**安装落点。** 安装完成后，服务器以 `MarketServer` 的形式保存在宿主设置的 `marketplace.mcp` 中，包含 id、agent 调用名、标题、来源、版本、规格、适用 agent、是否启用、运行方式、关闭的工具、项目范围与终端接管标记。来源区分注册表、手动添加、Kettu 精选与插件自带；手动添加使用 `manual:<uuid>` 形式的 id，插件服务器以 `plugin:<plugin>:<name>` 命名并随插件移除。渲染层的安装对话框负责发起安装，主进程 `mcp-install.ts` 负责安装请求的落地。

**多布局解析。** `mcp-config.ts` 支持标准 JSON/JSONC、Claude、Codex TOML、OpenCode、VS Code、Zed 与 YAML 等布局。YAML 会把 `process.env.NAME` 自定义标签转换为 `${NAME}` 引用。解析结果统一为 `ConfiguredMcp`：名称、规格、需要用户填写的密钥集合与来源。

**条目规范化。** 远端条目从 `url`、`httpUrl` 或 `serverUrl` 读取地址，只接受 HTTP/HTTPS 且不允许地址内嵌用户名与密码；`env_http_headers` 会转成 `${VAR}` 引用，`bearer_token_env_var` 会生成 `Authorization: Bearer ${VAR}`；`headers` 与 `http_headers` 合并并按大小写不敏感去重。传输类型根据 `type` 或 `transport` 是否为 `sse` 决定，否则为 `streamable-http`。命令条目支持命令对象、命令数组或字符串，并读取参数与环境。显式写死的密钥值会转成“需要用户填写”的输入并放入密钥集合；`${VAR}` 形式保持为引用；空字符串在“发现的配置”中按字面空值处理，在“粘贴草稿”中按待填密钥处理。被禁用或被标记为扩展但无命令无地址的条目会被跳过。JSON 解析失败会带行号，TOML 与 YAML 分别报告对应错误。

**路径定位。** `mcp-config-paths.ts` 为每个 agent 按其 harness 计算候选文件：会话或项目目录优先，其次环境变量指定的路径，最后回落到 home 下的默认路径。环境变量覆盖包括 `CLAUDE_CONFIG_DIR`、`CODEX_HOME`、`OPENCODE_CONFIG_DIR`、`OPENCODE_CONFIG`、`XDG_CONFIG_HOME`、`GEMINI_CLI_HOME`、`COPILOT_HOME`、`CODEBUDDY_CONFIG_DIR`、`CLINE_MCP_SETTINGS_PATH`、`ZCODE_DATA_BASE_DIR` 等。OpenCode 在显式指定单文件时只读该文件，否则读目录下的 `opencode.json` 与 `opencode.jsonc`；CodeBuddy 依次尝试三个候选文件并用 `firstOf` 标记首选；DeepSeek 在根目录与 `profiles/sdk|acp|cli` 下读取 YAML。桌面应用另有一组路径：Claude Desktop、Cursor、VS Code、VS Code Insiders、GitHub Copilot、Windsurf、Devin Desktop、Zed，各自使用对应布局。项目目录还会追加 `.mcp.json`、`.codex/config.toml`、`.vscode/mcp.json`、`.zed/settings.json` 等文件；Claude Code 的项目 `.mcp.json` 从最远祖先排到当前目录，读取时近处声明覆盖远处声明。`agentOnly` 为真时只返回 agent 自己的文件，不再追加应用与项目路径。

**导入与粘贴。** 用户可以把 URL、命令或 `{"mcpServers": {...}}` 粘贴进来，由 `mcp-paste.ts` 解析；配置导入则由 `mcp-config.ts` 的 `importedServer` 对接，安装记录会保留 `importedFrom` 与 `importedWith`，便于说明条目来自哪个 agent 或应用。

```mermaid
flowchart TD
    Agent["遍历每个 agent 的 harness"] --> AgentOnly{"仅 agent 文件"}
    AgentOnly -->|"是"| Return["直接返回列表"]
    AgentOnly -->|"否"| Folder{"会话或项目目录已给定"}
    Folder -->|"是"| UseFolder["使用目录下的文件"]
    Folder -->|"否"| Env{"环境变量指定路径"}
    Env -->|"是"| UseEnv["以 home 解析变量值"]
    Env -->|"否"| Default["使用 home 下的默认路径"]
    UseFolder --> Parse["按 layout 解析并规范化"]
    UseEnv --> Parse
    Default --> Parse
    Parse --> Apps["追加桌面应用配置"]
    Apps --> Projects["追加项目内配置"]
    Projects --> Return
```

**图表来源**
- [mcp-config-paths.ts:1-200](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L200)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)

**本节来源**
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)
- [mcp-config-paths.ts:1-200](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L200)
- [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts)
- [install-dialogs.tsx](file://src/renderer/src/features/marketplace/install-dialogs.tsx)
- [add-dialogs.tsx](file://src/renderer/src/features/marketplace/add-dialogs.tsx)
- [mcp-install.ts](file://src/main/mcp-install.ts)

### 连接与授权：servers 与 connections

**服务器装配。** 会话启动时，宿主把库内服务器按 `on` 与 `agents` 过滤后交给 agent。远程服务器由 Kettu 运行并转发，agent 只会拿到 Kettu 环回服务上的服务器路径与会话令牌，或在不支持 HTTP/SSE 时拿到桥接命令；密钥从不出现在交给 agent 的配置中。仅支持 stdio 的 agent 通过 `KETTU_MCP_URL` 与 `KETTU_MCP_TOKEN` 两个环境变量连接桥接；当 agent 对工具数量有预算时，小工具服务器可以直接声明，其余服务器改走工具网关。实现上以 6,000 字节与 12,000 字节作为网关与声明库的阈值。

**输入与密钥。** 主进程把密钥库以服务器 id 到输入名的形式送入宿主内存。宿主先做边界校验（最多 1,000 个服务器、每服务器最多 64 个输入、名称最多 256 字符、值最多 16,384 字符），空值不进入内存。`keyState` 只返回“哪些输入已有值”，从不返回值本身。装配时必填输入缺失会使该服务器无法交给会话；可选输入缺失则跳过。固定值中的 `${ENV}` 引用在运行时解析，解析不到会使服务器跳过。请求头与环境的组装支持前缀（例如 `Bearer `），任一密钥参与时会标记为敏感。Windows 上 `npx` 是 `.cmd` 脚本，会通过 `cmd /c` 启动。命令服务器的启动会合并登录 shell 环境、可能的 Node 运行时环境与已填写的环境，缺少必填值时返回可读的失败原因。

**密钥遮蔽。** 每个服务器的进程输出会经过遮蔽器：已填写的输入值、固定的请求头或环境值、以及这些值解析后的结果都会被替换，按长度从长到短处理，避免一个密钥是另一个密钥的子串时遮蔽不完整。

**OAuth 连接。** `connections.ts` 只处理同时具备 HTTP 规格与 `oauth` 字段的服务器。访问方式有三种：无需登录时直接放行；需要令牌时通过代理放行；未连接时不允许。连接状态包括已连接、未连接、需重新连接与错误。主进程负责加密保存登录状态，宿主通过 `keep` 回调提交；加载时以 `savedAt` 较新的副本为准，宿主已清除的状态不会被旧副本复活，无法解析的记录会记录告警。

**连接流程。** `connect(serverId)` 会结束该服务器上尚未完成的旧登录，然后按 OAuth 流程分支：设备码流程返回用户码、验证地址与过期时间；浏览器流程先探测服务器是否已可直接访问，已可访问则直接标记为开放连接，否则生成浏览器登录地址；`openOnHost` 为真时尝试在宿主本机浏览器打开。仅允许通过活跃的浏览器登录 id 重新打开授权页，且只接受 HTTP/HTTPS 地址，绝不接受客户端传入的任意 URL。任何一步失败都会记录错误并广播连接变更。令牌在到期前 5 分钟续期，续期失败后 30 秒内不再重试；续期被拒绝时状态转为需重新连接。`detect(url, headers)` 用于“添加服务器”时根据用户填写的请求头判断登录方式。

```mermaid
sequenceDiagram
    participant UI as "Marketplace 界面"
    participant Conn as "connections"
    participant OAuth as "oauth"
    participant Remote as "远端 MCP 服务器"
    participant Main as "主进程"
    participant Router as "mcp-router"
    UI->>Conn: "connect(serverId, openOnHost)"
    Conn->>Remote: "probe(url, headers)"
    alt 无需登录
        Conn-->>UI: "ConnectStart kind=open"
    else 设备码流程
        Conn->>Remote: "申请设备码"
        Conn-->>UI: "userCode / verificationUri / expiresAt"
    else 浏览器流程
        Conn->>OAuth: "browserLogin"
        Conn-->>UI: "url / openedOnHost"
    end
    OAuth->>Remote: "换取或轮询令牌"
    Conn->>Main: "keep(serverId, 加密状态)"
    Conn-->>UI: "changed(serverId, connection)"
    Router->>Remote: "带令牌转发 JSON-RPC"
```

**图表来源**
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)

**本节来源**
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)
- [connect.tsx](file://src/renderer/src/features/marketplace/connect.tsx)

### 健康检查：mcp-check

健康检查以智能体的方式复现一次真实连接，用于安装后的自检与排障。它先解析输入：必填输入缺失直接返回 `missing-variable`；`${ENV}` 引用解析失败同样视为缺失。

对于命令服务器，检查会确定工作目录（项目目录或 home）、判断命令是否为相对路径并在没有项目目录时返回 `project-only`、查找可执行文件并在找不到时返回 `command-not-found`；`runtime: node` 的服务器使用宿主解析到的 Node 命令。stderr 会被保留最后 8 KiB，作为失败细节。对于远端服务器，检查会锁定地址的 origin，禁止跨 origin 跳转，并以手动方式处理重定向；手动添加或精选本地服务器允许访问本地地址，其他条目必须使用公网 HTTPS 且不得内嵌凭据。SSE 与 Streamable HTTP 分别使用对应传输，SSE 的请求头会与已填写的值合并；传入 bearer 时会附加 `Authorization`。

检查按 `start`、`initialize`、`tools/list` 三步执行，每一步都受运行设置的 `startSeconds` 限制（远端默认 60 秒，命令默认 30 秒）；超时会同时中止当前步骤与整个连接。成功后返回已连接状态与完整工具列表，列出工具时会读取全部分页；失败时返回错误原因、HTTP 状态（若适用）与 stderr 尾部。

```mermaid
flowchart TD
    Start(["开始检查"]) --> Inputs["解析环境变量与请求头输入"]
    Inputs --> Missing{"必填输入是否缺失"}
    Missing -->|"是"| MissingError["missing-variable"]
    Missing -->|"否"| Kind{"规格类型"}
    Kind -->|"stdio"| FindCmd["查找可执行命令"]
    FindCmd --> CmdFound{"命令存在"}
    CmdFound -->|"否"| CmdError["command-not-found 或 project-only"]
    CmdFound -->|"是"| StartTransport["启动 stdio 传输"]
    Kind -->|"http 或 sse"| UrlCheck{"公网 HTTPS 或受信任本地地址"}
    UrlCheck -->|"否"| UrlError["拒绝连接"]
    UrlCheck -->|"是"| HttpTransport["建立 HTTP 或 SSE 传输"]
    StartTransport --> Connect["initialize 握手"]
    HttpTransport --> Connect
    Connect --> ListTools["tools/list 读取全部页"]
    ListTools --> Ok(["返回 connected 与工具清单"])
    Connect -->|"超时或错误"| Fail["返回 error 与原因、HTTP 状态、stderr 尾部"]
```

**图表来源**
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)

**本节来源**
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)

### 运行时路由：mcp-router

运行时路由是服务器与会话之间的中间层。`servers.ts` 从 `mcp-router/router` 引入服务器路径与命令类型：远程服务器在路由上获得一个按服务器区分的路径，会话令牌决定它能访问哪些服务器；仅支持 stdio 的 agent 获得桥接命令；命令服务器的进程由路由启动并在会话、文件夹、全局或交给 agent 自己运行这几种模式间选择。路由负责把工具调用以 JSON-RPC 转发给对应的远端连接或本地进程，并在响应中维持工具名与服务器归属。

会话与路由的约定由 `RouterAccess` 描述：路由来源、令牌、允许访问的服务器集合，以及对“工具网关”模式额外登记的服务器集合。路由启动命令服务器时接收程序、参数与环境；环境由登录 shell、Node 运行时与已填写的输入叠加而成。`idleMinutes` 控制空闲进程存活时间，`startSeconds` 控制启动等待上限。

**本节来源**
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [router.ts](file://src/agent-host/mcp-router/router.ts)
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)

### MCP 工具与工具变更

宿主向智能体暴露五个 MCP 工具：列出服务器、读取服务器、检查服务器、添加服务器、切换服务器或工具。列出与读取只读；检查会真正连接一次但不改变配置；添加与切换属于“会询问”的工具。

**添加服务器** 接受四种输入：目录服务器的注册表 id、URL、命令，或只含一个服务器的 `{"mcpServers": {...}}` 配置。环境变量与请求头只能以 `${ENV}` 引用或空字符串的形式传入，后者表示由用户在服务器页面填写；任何一次调用自带密钥都会被拒绝。添加完成后 Kettu 会立即检查一次。该工具在任何模式下都必须等待用户在卡片中确认，因为新服务器会以用户权限对所有 agent 生效。

**切换服务器** 可以按整个服务器、某个 agent、某个项目或某个工具开关，一次调用要么全部生效要么全部不生效，用户可在会话中撤销。交互式用户会话且不在只读或计划模式时，切换直接生效并显示行内撤销；其他情形（只读/计划、委派/后台/外部会话）会等待用户确认卡片，最多等待 10 分钟。单次调用最多切换 20 项。

**等待与重试** 工具调用会在一分钟内返回；若用户尚未作答，调用返回“尚未回答”，再次以相同参数调用不会弹出第二张卡片，而是返回同一次请求的最新结果。

**工具变更** 包括服务器集合变化、工具开关变化与工具清单变化。宿主会把连接变化通过 `changed(serverId, connection, loginId?, error?)` 广播给界面；添加与切换的结果使用共享层的变更条目与变更结果类型；`mcp-switch.ts` 定义开关目标、撤销记录与恢复条件。渲染层的工具变更审阅界面与服务器页消费这些结果，向用户展示新增、移除与被关闭的工具。端点指纹 `mcpFingerprint` 负责把库内规格与会话端点归一化后比较，判断二者是否仍指向同一服务器；由于结果可能包含 URL 或参数，它不得进入日志或客户端响应。

**本节来源**
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [mcp-insight.ts](file://src/shared/mcp-insight.ts)
- [thread.ts](file://src/shared/thread.ts)
- [mcp-call.ts:1-150](file://src/shared/mcp-call.ts#L1-L150)
- [mcp-tool-changes.tsx](file://src/renderer/src/features/marketplace/mcp-tool-changes.tsx)
- [mcp-review.tsx](file://src/renderer/src/features/marketplace/mcp-review.tsx)

### Skills：目录、安装与终端配置

**技能目录。** 技能目录由应用预先列出的 GitHub 仓库组成，每个仓库标注发布者、信任级别与默认场景分类，并声明从哪些目录读取 `SKILL.md`。信任级别分为官方、已验证与社区；场景分类覆盖文档、前端、后端、开发、安全、设计、研究、自动化与云。读取时会把仓库 tarball 解包，逐个读取技能目录下的 `SKILL.md`，从 frontmatter 取得名称、描述、许可证与允许直接使用的工具，并根据名称与描述细化场景分类。

**缓存与版本。** 目录文件版本为 2，按 `<owner>/<repo>` 保存每个仓库的副本：抓取时间、提交号、GitHub ETag、解包目录与技能条目。旧版本只保存 Anthropic 仓库时会迁移到新结构，并在下一次读取时重新下载。技能仓库默认保留 24 小时；读取失败时沿用上一次副本。下载与解包有明确上限：压缩包 64 MiB、解包后 256 MiB、超时 120 秒；单个技能最多 1,000 个文件、50 MiB；`SKILL.md` 最多 256 KiB。

**安装与来源。** 已安装技能保存在宿主设置的 `marketplace.skills`，来源分为目录、GitHub、本地、Kettu 精选与插件；每条记录包含名称、描述、来源、原始地址、版本、适用 agent 与启用状态。目录安装按 `<owner>/<repo>:<name>` 定位；GitHub 安装可指向仓库或仓库中的一个目录；本地安装要求目录内存在 `SKILL.md`，且会先做预检，不提前落盘；Kettu 精选按当前版本安装；插件技能随插件移除。本地导入遇到同名技能时提供检查、替换或重命名三种冲突策略。更新检查会把已安装版本与上游最新提交或版本比较。

**内置技能与智能体自有技能。** Kettu 自带一组内置技能，交给所有能访问 Kettu 自身服务器的 agent，用户不能删除；内置技能可以单独关闭，也可能因所属内置能力组关闭而联动停用。各 agent 自带的技能以只读方式列出，不会修改其目录。技能读取结果包含 `SKILL.md` 正文与文件树，并在数量或体积达到上限时标记截断。

**交付与终端配置。** 会话启动时，宿主把适用技能按 `skillRoute` 交给对应 agent；终端与应用接管场景由 `skill-terminal.ts` 把技能写入对应目录约定，渲染层的终端配置界面负责让用户选择把技能交给哪些终端。命令与角色等额外条目通过 `market.commandsAndRoles` 返回，包含名称、描述、输入提示、来源与文件路径。

```mermaid
flowchart TD
    Repo["目录仓库清单"] --> Fetch["下载仓库 tarball"]
    Fetch --> Unpack["解包并限制体积"]
    Unpack --> ReadMd["读取每个 SKILL.md 与 frontmatter"]
    ReadMd --> Catalog["生成目录条目与场景分类"]
    Catalog --> Install{"安装来源"}
    Install -->|"目录"| CopyCatalog["复制到托管技能目录"]
    Install -->|"GitHub"| CopyGithub["复制仓库或目录"]
    Install -->|"本地"| Preview["预检后复制"]
    Install -->|"Kettu 精选"| CopyKettu["按精选版本安装"]
    Install -->|"插件"| PluginSkill["随插件提供"]
    CopyCatalog --> Store["写入 marketplace.skills"]
    CopyGithub --> Store
    Preview --> Store
    CopyKettu --> Store
    PluginSkill --> Store
    Store --> Deliver["会话启动时按 agent 交付"]
```

**图表来源**
- [skills.ts:1-180](file://src/agent-host/marketplace/skills.ts#L1-L180)
- [skill-catalog.ts:1-160](file://src/agent-host/marketplace/skill-catalog.ts#L1-L160)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)

**本节来源**
- [skills.ts:1-180](file://src/agent-host/marketplace/skills.ts#L1-L180)
- [skill-catalog.ts:1-160](file://src/agent-host/marketplace/skill-catalog.ts#L1-L160)
- [marketplace.ts:261-555](file://src/shared/marketplace.ts#L261-L555)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [skill-terminal.ts](file://src/shared/skill-terminal.ts)

### 插件与主题（概览）

Marketplace 同时展示插件与主题类条目。`plugins.ts` 定义插件来源、作用域与插件清单；`plugin-themes.ts` 定义插件提供的主题；`own-plugins.ts` 以只读方式列出 Claude Code 与 Codex 自身配置中的插件，包含 `name@marketplace` 形式的 id、harness、agent、版本、作用域（用户、项目、本地）、启用状态与项目路径，并收集读取错误。主进程的 `theme-catalog.ts` 汇总主题目录；渲染层由插件首页与插件安装界面呈现入口。

插件与主题的完整机制——包括包格式、视图注册、主题应用与设置项——不在本篇展开，详见子篇。

**本节来源**
- [plugins.ts](file://src/shared/plugins.ts)
- [plugin-themes.ts](file://src/shared/plugin-themes.ts)
- [own-plugins.ts](file://src/agent-host/marketplace/own-plugins.ts)
- [theme-catalog.ts](file://src/main/theme-catalog.ts)
- [plugin-home.tsx](file://src/renderer/src/features/marketplace/plugin-home.tsx)
- [plugin-install.tsx](file://src/renderer/src/features/marketplace/plugin-install.tsx)

### 渲染层界面入口

渲染层的 Marketplace 功能目录按职责拆分：

- **外壳与页面**：`marketplace-page.tsx` 承载市场主页面，`market-shell.tsx` 提供统一外壳与导航，`listing.tsx` 负责条目列表呈现。
- **详情**：`item-page-model.ts` 把条目、版本、来源与规格整理为详情页模型；`mcp-server-page.tsx` 与 `mcp-library.tsx` 分别呈现服务器详情与已安装库。
- **安装与添加**：`install-dialogs.tsx` 负责一键安装确认与输入项，`add-dialogs.tsx` 负责按目录、URL、命令或配置手动添加。
- **授权**：`connect.tsx` 展示设备码或浏览器登录，提供“在宿主浏览器打开”和重新打开授权页的操作。
- **工具审阅**：`mcp-tool-changes.tsx` 与 `mcp-review.tsx` 展示工具清单变化、来源与指纹比对结果，供用户确认。
- **技能**：`skills.tsx` 与 `skills-library.tsx` 负责目录浏览、安装、来源与信任展示、更新检查与文件预览。
- **终端配置**：`mcp-terminal.tsx` 让用户选择把服务器或技能写入哪些终端与应用的配置。
- **插件**：`plugin-home.tsx` 与 `plugin-install.tsx` 提供插件首页与安装入口。
- **数据与动作**：`hooks.ts` 订阅宿主数据与连接变化，`actions.ts` 封装安装、连接、开关与撤销等动作。

**本节来源**
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [market-shell.tsx](file://src/renderer/src/features/marketplace/market-shell.tsx)
- [listing.tsx](file://src/renderer/src/features/marketplace/listing.tsx)
- [item-page-model.ts](file://src/renderer/src/features/marketplace/item-page-model.ts)
- [install-dialogs.tsx](file://src/renderer/src/features/marketplace/install-dialogs.tsx)
- [add-dialogs.tsx](file://src/renderer/src/features/marketplace/add-dialogs.tsx)
- [connect.tsx](file://src/renderer/src/features/marketplace/connect.tsx)
- [mcp-library.tsx](file://src/renderer/src/features/marketplace/mcp-library.tsx)
- [mcp-server-page.tsx](file://src/renderer/src/features/marketplace/mcp-server-page.tsx)
- [mcp-tool-changes.tsx](file://src/renderer/src/features/marketplace/mcp-tool-changes.tsx)
- [mcp-review.tsx](file://src/renderer/src/features/marketplace/mcp-review.tsx)
- [mcp-terminal.tsx](file://src/renderer/src/features/marketplace/mcp-terminal.tsx)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [plugin-home.tsx](file://src/renderer/src/features/marketplace/plugin-home.tsx)
- [plugin-install.tsx](file://src/renderer/src/features/marketplace/plugin-install.tsx)
- [hooks.ts](file://src/renderer/src/features/marketplace/hooks.ts)
- [actions.ts](file://src/renderer/src/features/marketplace/actions.ts)

## 数据模型

下图把目录条目、安装记录、规格、输入项、连接、技能与指纹放在同一视图中，便于理解它们之间的转换关系。

```mermaid
erDiagram
    CATALOG_SERVER {
        string id
        string title
        string publisher
        boolean official
        string version
        string updated
        string brand
        string spec
    }
    MARKET_SERVER {
        string id
        string name
        string source
        string version
        boolean on
        string agents
        string run
        string toolsOff
        string projects
    }
    MCP_SPEC {
        string type
        string transport
        string url
        string command
    }
    MCP_VALUE {
        string name
        string value
        boolean input
        boolean secret
        boolean required
    }
    MARKET_CONNECTION {
        string state
        string account
        string reason
        string message
    }
    CATALOG_SKILL {
        string id
        string name
        string trust
        string category
        string repository
        string path
        string version
    }
    MARKET_SKILL {
        string id
        string name
        string source
        string origin
        string version
        boolean on
    }
    SKILL_REPOSITORY {
        string id
        string publisher
        string trust
        string url
        boolean read
        string error
    }
    TOOL_FINGERPRINT {
        string endpoint_type
        string normalized
    }
    CATALOG_SERVER ||--|| MCP_SPEC : "转换为安装规格"
    MARKET_SERVER ||--|| MCP_SPEC : "持有"
    MCP_SPEC ||--o{ MCP_VALUE : "请求头或环境项"
    MARKET_SERVER ||--o| MARKET_CONNECTION : "OAuth 状态"
    SKILL_REPOSITORY ||--o{ CATALOG_SKILL : "提供"
    MARKET_SKILL ||--|| CATALOG_SKILL : "复制自"
    MCP_SPEC ||--|| TOOL_FINGERPRINT : "归一化比较"
```

**图表来源**
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)
- [marketplace.ts:261-555](file://src/shared/marketplace.ts#L261-L555)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)

**条目。** 目录服务器条目包含注册表 id、标题、发布者、是否官方、描述、版本、更新时间、仓库、网站、品牌标记与可安装规格。目录技能条目包含 `<owner>/<repo>:<name>` 形式的 id、名称、描述、发布者、官方标记、信任级别、场景分类、仓库地址、目录路径、版本、许可证与允许工具。

**版本。** MCP 目录条目取自注册表的 `latest` 版本；手动添加的服务器版本为空。技能目录记录仓库提交号，安装记录保存复制时的提交或精选版本，本地目录安装没有版本。目录整体另有抓取时间，用于判断 24 小时缓存是否过期。

**来源。** MCP 服务器区分注册表、手动、Kettu 精选与插件；技能区分目录、GitHub、本地、Kettu 精选与插件。来源决定 id 形态、移除策略与展示方式，也决定是否允许本地地址或特殊连接方式。

**安装记录。** MCP 记录保存在宿主设置的 `marketplace.mcp`，包含运行方式、关闭的工具、项目范围、终端接管标记与导入来源；技能记录保存在 `marketplace.skills`，包含原始地址、版本、适用 agent 与启用状态。目录缓存保存在宿主状态的 `market-catalog.json`；技能目录使用版本 2 的独立文件。

**连接。** 每个 OAuth 服务器的连接状态是四选一：已连接（可带账号）、未连接、需重新连接（带原因）、错误（带消息）。连接状态按服务器 id 索引，只有具备 OAuth 配置的 HTTP 服务器才会出现。

**工具指纹。** 指纹接受远端或命令端点：远端会去掉片段与末尾斜杠后归一化；命令会识别 `npx -y <包>` 形式并去掉版本，其余按程序与参数原样记录。指纹结果是 JSON 字符串，用于比较库内规格与会话端点是否一致。

**本节来源**
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)
- [marketplace.ts:261-555](file://src/shared/marketplace.ts#L261-L555)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)
- [skills.ts:1-180](file://src/agent-host/marketplace/skills.ts#L1-L180)

## 通信接口

**目录与搜索。**

- `catalog(refresh = false, cached = false)`：`refresh` 强制重读注册表，`cached` 允许返回过期副本；返回 `MarketCatalog`，包含分区、抓取时间、错误与可选的 `stale` 标记。
- `search(query)`：返回 `MarketSearch`，包含查询词、条目列表与错误；搜索会合并本日精选匹配与注册表结果。
- `flush()`：等待目录文件写入完成。

**配置与发现。**

- `parseMcpConfig(text, file)`：输入配置文本与文件描述（路径、agent、应用、项目、布局），返回统一服务器列表与可选的发现错误；错误包含 `invalid-json`（带行号）、`invalid-toml`、`invalid-yaml` 与 `invalid-server`。
- `mcpConfigPaths(platform, home, agents, projects, getEnv, agentOnly)`：返回 `McpConfigFile` 列表，包含路径、布局、项目、应用与首选文件标记。
- 宿主 `mcp-discovery.ts` 把各文件的解析结果与检查结果汇总为发现视图。

**安装与密钥。**

- 安装：渲染层安装对话框提交条目、适用 agent、名称与输入项；宿主写入 `MarketServer`，主进程 `mcp-install.ts` 完成落地；配置导入使用 `importedServer` 并记录 `importedFrom` 与 `importedWith`。
- 密钥补丁：`MarketKeysPatch` 以 `{ serverId, values }` 提交，值为字符串表示设置，`null` 表示清除。
- 密钥状态：`keyState(servers, keys)` 返回 `MarketKeyState`，只说明每个服务器哪些输入已有值；`host:market-keys` 的值经 `parseMarketKeys` 校验后进入宿主内存。

**连接与授权。**

- `detect(url, headers)`：根据地址与用户填写的请求头返回 OAuth 方式或 `null`。
- `connect(serverId, { openOnHost? })`：返回 `ConnectStart`，可能是浏览器地址（含 `openedOnHost`）、设备码（含用户码、验证地址、过期时间）或“无需登录”。
- `openConnect(loginId)`：仅对活跃的浏览器登录有效；返回 `{ opened }`，未知或已结束的登录返回未找到。
- `view()`：返回所有 OAuth 服务器的 `MarketConnections`；`access(server)` 返回 `open`、`proxy` 或 `null`。
- 变更回调：`changed(serverId, connection, loginId?, error?)`，用于关闭一次登录或更新连接状态。

**调用。**

- 五个 MCP 工具：`list_mcp_servers`（无参数）、`read_mcp_server`（`server`）、`check_mcp_server`（`server`）、`add_mcp_server`（`catalog`、`config`、`name`、`agents`）、`switch_mcp_servers`（开关目标与撤销标识）。
- 返回值使用共享层的检查摘要、添加结果、切换项与变更结果类型；工具调用本身通过标准 MCP 调用结果返回。
- 会话运行时的工具调用由运行时路由转发为 JSON-RPC；桥接模式通过 `KETTU_MCP_URL` 与 `KETTU_MCP_TOKEN` 连接。

**工具变更事件。**

- 连接变化通过 `changed` 广播；工具开关与撤销由 `mcp-switch.ts` 的开关目标、恢复记录与恢复条件描述。
- 变更审阅界面消费工具清单与指纹比对结果；`McpChangeEntry` 与 `McpChangeOutcome` 描述变更条目与最终结果。

**本节来源**
- [catalog.ts:201-413](file://src/agent-host/marketplace/catalog.ts#L201-L413)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)
- [mcp-config-paths.ts:1-200](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L200)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [mcp-switch.ts](file://src/shared/mcp-switch.ts)
- [thread.ts](file://src/shared/thread.ts)

## 安全模型

**来源可信度。** MCP 目录的“官方”标记来自应用自带的精选清单，而不是注册表自述；发布者按仓库所有者或名称反写域名推断。精选本地服务器只有在 id 与 URL 都精确匹配时才放行本地地址；其他注册表条目必须使用公网 HTTPS，且不能内嵌凭据。技能目录只读取预先列出的 GitHub 仓库，仓库名与所有者按 GitHub 规则校验，技能名按 Agent Skills 规范校验；信任级别区分官方、已验证与社区，读取时还会保留许可证与仓库声明的许可证。

**命令执行。** 目录转换只接受 npm、PyPI 与 OCI 三类包，并限制为官方注册表地址；命令形式分别是 `npx -y`、`uvx` 与 `docker run -i --rm`。需要在命令行输入密钥的条目会被排除；Docker 的环境变量按名称传递，避免值出现在命令行。命令执行前会查找可执行文件；相对路径命令必须给定项目目录；Windows 上 `npx` 通过 `cmd /c` 运行；需要 Node 运行时的服务器使用宿主解析到的 Node。健康检查与运行时启动都会限制超时时间。

**凭据存储。** 密钥不进入交给 agent 的规格，也不出现在搜索、详情或读取接口中；客户端只能知道某个输入是否已设置。密钥库由主进程保存，并在会话启动时以内存形式送入宿主；OAuth 令牌由主进程加密保存，宿主只在发往对应服务器时使用。服务器进程输出、stderr、检查错误与日志都会经过遮蔽，固定请求头与环境值也会被遮蔽；指纹结果可能包含地址或参数，因此被明确要求不得写入日志或客户端响应。

**工具变更需人工确认。** 添加服务器在任何模式下都必须等待确认卡片，因为新服务器会以用户权限对所有 agent 生效；切换服务器在交互式用户会话且不在只读或计划模式时可直接生效并提供行内撤销，其他会话形态必须等待确认。一次切换调用要么全部生效要么全部不生效，单次最多 20 项。智能体不能通过添加工具传入真实密钥，只能传引用或留空由用户填写；工具开关也可以通过 `toolsOff` 对每个 agent 生效。

**本节来源**
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)
- [registry.ts:1-150](file://src/agent-host/marketplace/registry.ts#L1-L150)
- [registry.ts:151-326](file://src/agent-host/marketplace/registry.ts#L151-L326)
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [skill-catalog.ts:1-160](file://src/agent-host/marketplace/skill-catalog.ts#L1-L160)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)

## 排障指南

### 安装后不出现工具

按以下顺序排查：

1. **服务器是否启用并分配给当前 agent。** 只有 `on` 为真且 `agents` 为 `all` 或包含当前 agent 时才会交付；项目范围与终端接管标记也会影响可见性。
2. **会话是否在安装后重新启动。** 服务器是在会话启动时装配给 agent 的；已运行的会话不会自动获得新服务器。
3. **必填输入是否已填写。** 必填输入缺失会使服务器无法装配，命令服务器会返回“缺少必填值”；用密钥状态确认哪些输入已有值，再在服务器页补全。
4. **该 agent 是否支持对应传输。** 不支持 HTTP/SSE 的 agent 会拿到桥接命令；若桥接未生效，工具不会出现。
5. **是否被工具预算挡在网关后面。** 工具体积超过阈值时，服务器可能只通过工具网关暴露，而不直接出现在工具列表中。
6. **工具是否被关闭。** 检查 `toolsOff` 与工具级开关，确认没有把所有工具都关掉。
7. **端点指纹是否一致。** 库内规格与会话端点不一致时，工具归属可能无法匹配，需要重新安装或修正配置。
8. **目录条目本身是否可运行。** 无法运行、已撤回或格式不合法的条目不会出现在目录里，也不会被安装。

**本节来源**
- [servers.ts:1-220](file://src/agent-host/marketplace/servers.ts#L1-L220)
- [mcp-tools.ts:1-200](file://src/agent-host/marketplace/mcp-tools.ts#L1-L200)
- [mcp-fingerprint.ts:1-30](file://src/shared/mcp-fingerprint.ts#L1-L30)
- [registry.ts:151-326](file://src/agent-host/marketplace/registry.ts#L151-L326)

### 握手失败

健康检查把失败分为可定位的阶段：

- **`missing-variable`**：必填输入缺失，或 `${ENV}` 引用解析不到；补全输入或环境变量后重试。
- **`command-not-found`**：命令不在 PATH 中，或相对路径命令在查找时失败；确认命令可执行。
- **`project-only`**：命令是相对路径但没有项目目录；从项目会话中检查，或改用绝对路径。
- **地址被拒绝**：非手动、非精选本地条目必须使用公网 HTTPS，不能内嵌用户名密码；本地 HTTP 仅限手动添加或精选本地服务器。
- **`origin` 变化**：检查过程中地址跳转到其他 origin 会被拒绝；确认服务器没有异常重定向。
- **超时**：`start`、`initialize`、`tools/list` 任一步超过 `startSeconds` 都会失败；远端默认 60 秒，命令默认 30 秒，可在运行设置中调整。
- **HTTP 状态或 stderr**：失败结果会带 HTTP 状态与进程 stderr 尾部；结合服务器日志判断是鉴权、路径还是启动参数问题。

**本节来源**
- [mcp-check.ts:1-200](file://src/agent-host/marketplace/mcp-check.ts#L1-L200)
- [marketplace.ts:1-260](file://src/shared/marketplace.ts#L1-L260)

### OAuth 过期

- **状态为需重新连接**：说明令牌过期且续期被拒绝；重新执行连接即可。
- **续期时机**：令牌在到期前 5 分钟续期；续期失败后 30 秒内不重试，避免频繁失败。
- **旧状态复活**：加载时会比较 `savedAt`，宿主已清除的登录不会被旧副本覆盖；若界面仍显示旧状态，检查主进程是否尚未确认清除。
- **设备码流程**：确认用户码未过期；过期后重新发起连接。
- **浏览器流程**：只能通过活跃登录 id 重新打开授权页，且只允许 HTTP/HTTPS；未知或已结束的登录会返回未找到。
- **Figma 等特殊服务**：精选条目可能改为本地地址或设备码流程；若使用远端地址失败，优先按精选规格连接。

**本节来源**
- [connections.ts:1-220](file://src/agent-host/marketplace/connections.ts#L1-L220)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [catalog.ts:1-200](file://src/agent-host/marketplace/catalog.ts#L1-L200)

### 配置路径冲突

- **优先级**：会话或项目目录优先于环境变量，环境变量优先于 home 默认路径；环境变量值会相对 home 解析。
- **OpenCode**：显式 `OPENCODE_CONFIG` 只读单文件；否则读目录下的 `opencode.json` 与 `opencode.jsonc`，两个文件都可能被读取。
- **CodeBuddy**：依次尝试 `.mcp.json`、`mcp.json`、`.codebuddy.json`，`firstOf` 标记首选文件。
- **Claude Code**：项目 `.mcp.json` 从最远祖先读到当前目录，近处声明覆盖远处声明；`respectProjectDisabled` 为真时会跳过项目 `disabledMcpServers` 中列出的服务器。
- **桌面应用与 agent 同名文件**：Cursor、VS Code、Zed 等应用路径与 agent 路径可能指向同一目录；确认修改的是界面展示的那一份。
- **JSON 错误**：解析失败会带行号，优先修复语法；TOML 与 YAML 分别报告对应格式错误。
- **布局不匹配**：VS Code 与 Zed 使用专用布局；把标准 `mcpServers` 写进错误布局会被跳过或报错。

**本节来源**
- [mcp-config-paths.ts:1-200](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L200)
- [mcp-config.ts:1-240](file://src/agent-host/marketplace/mcp-config.ts#L1-L240)
- [mcp-discovery.ts](file://src/shared/mcp-discovery.ts)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)

## 三张总览表与子篇索引

### 表 1：三类可安装对象

| 对象 | 载体与格式 | 来源 | 传输或运行方式 | 记录位置 | 本篇范围 |
|---|---|---|---|---|---|
| MCP 服务器 | `McpSpec`：HTTP（`streamable-http` 或 `sse`）或 stdio 命令 | 注册表、手动、Kettu 精选、插件 | 远端由 Kettu 代理并转发；命令由路由启动；仅 stdio 的 agent 使用桥接命令 | 宿主设置 `marketplace.mcp`；密钥在主进程密钥库 | 本篇重点 |
| Skills | 以 `SKILL.md` 为入口的提示词与资源包 | 目录、GitHub、本地、Kettu 精选、插件 | 解包后复制到托管目录，会话启动时按 agent 交付，并可写入终端配置 | 宿主设置 `marketplace.skills`；技能文件在宿主数据目录 | 子篇展开 |
| 插件与主题 | 插件清单与主题资源 | 插件、Kettu 精选 | 由各 harness 的插件目录提供；主题由主题目录汇总 | 插件自身目录与宿主设置 | 子篇展开 |

### 表 2：通信接口

| 操作 | 实现位置 | 主要参数 | 返回或结果 |
|---|---|---|---|
| 目录读取 | `MarketCatalogService.catalog` | `refresh`、`cached` | 分区、抓取时间、错误、`stale` |
| 搜索 | `MarketCatalogService.search` | 查询词 | 条目列表、错误；精选匹配优先 |
| 配置解析 | `parseMcpConfig` | 配置文本、文件描述 | 统一服务器列表、发现错误 |
| 路径计算 | `mcpConfigPaths` | 平台、home、agent、项目、环境读取器、`agentOnly` | 配置文件列表 |
| 健康检查 | `checkMcp` | 服务器、密钥、环境、项目、平台、Node、bearer、工具回调 | 已连接与工具清单，或错误原因 |
| 连接 | `connect`、`openConnect`、`detect` | 服务器 id、`openOnHost`、登录 id、URL 与请求头 | `ConnectStart`、`{ opened }`、OAuth 方式 |
| 密钥 | `MarketKeysPatch`、`keyState` | 服务器 id 与值、`null` 清除 | 已设置输入名列表 |
| 智能体工具 | `mcp-tools` | 服务器名、目录 id、配置、名称、agent 列表、开关目标 | 检查摘要、添加结果、切换项、变更结果 |
| 工具变更事件 | `changed` 等 | 服务器 id、连接、登录 id、错误 | 连接状态更新与审阅数据 |

### 表 3：数据模型与安装记录

| 模型 | 关键字段 | 说明 |
|---|---|---|
| 目录条目 | id、标题、发布者、官方、版本、更新时间、品牌、规格 | 来自注册表并经过可运行性筛选 |
| 安装记录 | id、调用名、来源、版本、规格、agent、启用、运行方式、关闭工具、项目、终端 | 保存在宿主设置；插件条目随插件移除 |
| 规格与输入 | 类型、传输、地址或命令、参数、请求头或环境项 | 输入项区分固定值、待填写、密钥、必填、前缀 |
| 连接 | 状态、账号、原因、消息 | 仅 OAuth 服务器拥有；四选一状态 |
| 技能条目 | id、名称、信任、分类、仓库、路径、版本、许可证、允许工具 | 目录与安装记录共用来源语义 |
| 技能副本 | 抓取时间、提交、ETag、目录、技能列表 | 每个仓库一份，保留 24 小时 |
| 工具指纹 | 端点类型、归一化结果 | 比较库内规格与会话端点；不得写入日志 |

### 子篇索引

1. **《MCP 服务器：目录、安装、连接与工具》**——展开注册表转换、OAuth 细节、运行时路由、工具开关与健康检查。
2. **《Skills：目录、来源、安装与终端配置》**——展开技能仓库、信任分级、冲突处理、更新检查、内置技能与终端目录。
3. **《插件与主题：扩展与外观》**——展开插件包、视图注册、插件设置、主题目录与应用。

## 结论

Marketplace 把三类外部能力收敛到同一套安装与治理流程：目录负责“发现”，安装与配置负责“落地”，连接与路由负责“运行”，检查与工具审阅负责“验证与纠偏”。MCP 服务器的安全边界最复杂：来源可信度由精选清单与公网 HTTPS 约束共同决定，命令只在受限的包管理器与超时内执行，密钥由主进程保管并在宿主内存中按需注入，新增与切换必须经过人工确认，工具归属用端点指纹比较。Skills 以文件包的形式复制到本地并随会话交付，信任级别、许可证与允许工具随目录一起保留。插件与主题复用同一入口，但机制独立成篇。

排查问题时，优先沿着“是否启用与分配 → 会话是否重启 → 输入是否齐全 → 传输是否匹配 → 检查在哪一步失败 → 连接是否需要重新授权 → 配置路径是否被其他文件覆盖”的顺序定位，可以覆盖绝大多数安装后不可见、握手失败、OAuth 过期与配置冲突问题。