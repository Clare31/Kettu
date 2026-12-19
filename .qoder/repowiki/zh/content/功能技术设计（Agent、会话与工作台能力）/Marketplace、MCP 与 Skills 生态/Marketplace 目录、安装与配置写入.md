# Marketplace 目录、安装与配置写入

<cite>
**本文引用的文件**
- [catalog.ts](file://src/agent-host/marketplace/catalog.ts)
- [registry.ts](file://src/agent-host/marketplace/registry.ts)
- [servers.ts](file://src/agent-host/marketplace/servers.ts)
- [connections.ts](file://src/agent-host/marketplace/connections.ts)
- [mcpb.ts](file://src/agent-host/marketplace/mcpb.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [mcp-config.ts](file://src/agent-host/marketplace/mcp-config.ts)
- [mcp-config-paths.ts](file://src/agent-host/marketplace/mcp-config-paths.ts)
- [mcp-terminal.ts](file://src/agent-host/marketplace/mcp-terminal.ts)
- [mcp-terminal-files.ts](file://src/agent-host/marketplace/mcp-terminal-files.ts)
- [mcp-terminal-apps.ts](file://src/agent-host/marketplace/mcp-terminal-apps.ts)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [mcp-paste.ts](file://src/agent-host/marketplace/mcp-paste.ts)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [host.ts](file://src/agent-host/host.ts)
- [market-keys.ts](file://src/main/market-keys.ts)
- [marketplace.ts](file://src/shared/marketplace.ts)
- [mcp-discovery.ts（共享契约）](file://src/shared/mcp-discovery.ts)
- [mcp-terminal.ts（共享契约）](file://src/shared/mcp-terminal.ts)
- [external-mcp.ts（共享契约）](file://src/shared/external-mcp.ts)
- [agents.ts（共享契约）](file://src/shared/agents.ts)
- [router.ts](file://src/agent-host/mcp-router/router.ts)
- [mcpb.test.ts](file://src/agent-host/marketplace/mcpb.test.ts)
- [oauth.test.ts](file://src/agent-host/marketplace/oauth.test.ts)
- [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts)
- [mcp-tools.test.ts](file://src/agent-host/marketplace/mcp-tools.test.ts)
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [directory.tsx](file://src/renderer/src/features/marketplace/directory.tsx)
- [install.tsx](file://src/renderer/src/features/marketplace/install.tsx)
- [installed.tsx](file://src/renderer/src/features/marketplace/installed.tsx)
- [mcp-server-page.tsx](file://src/renderer/src/features/marketplace/mcp-server-page.tsx)
- [import-dialog.tsx](file://src/renderer/src/features/marketplace/import-dialog.tsx)
- [connect.tsx](file://src/renderer/src/features/marketplace/connect.tsx)
- [mcp-terminal.tsx](file://src/renderer/src/features/marketplace/mcp-terminal.tsx)
- [external-mcp.tsx](file://src/renderer/src/features/marketplace/external-mcp.tsx)
- [marketplace.ts（渲染层状态）](file://src/renderer/src/stores/marketplace.ts)
- [mcp.ts（渲染层状态）](file://src/renderer/src/stores/mcp.ts)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排障指南](#排障指南)
9. [结论](#结论)

## 引言

Marketplace 负责把「一个 MCP 服务器条目」变成「会话里可调用的工具」。这条链路包含五个相对独立的阶段：

1. **发现**：从官方 MCP Registry 读取条目，并把它们组织成可搜索、可分组的目录；
2. **安装**：把条目转换成本机可执行的规格，保存为一条服务器记录；
3. **填写密钥**：把用户输入的令牌或环境变量写入 key store，而不是写入客户端配置文件；
4. **连接**：对需要 OAuth 的服务器完成授权，或直接确认服务器可用；
5. **列工具**：连接后执行 `tools/list`，让工具出现在该会话的代理与工具页中。

本章同时解释每一步的持久化位置、返回结构和失败点。需要强调：目录来自公共 Registry，但服务器记录、密钥、连接状态与配置写入全部发生在本机；Kettu 会代运行并转发服务器，代理拿到的是带会话令牌的本地回环地址或桥接命令，而**不是密钥本身**。

配置侧需要特别区分「读取」和「写入」：

- `mcp-config.ts` 负责按布局读取配置文本、提取服务器、识别项目级禁用项，并生成导入记录；
- `mcp-terminal-files.ts` 负责真正把条目写回 JSONC/TOML 文本，并且只改目标节点；
- `mcp-terminal.ts` 负责终端/应用接管的账本、备份、漂移判定与写入编排。

当前 Harness 用户级配置只按六个 Harness 探测：`claude-code`、`codex`、`gemini`、`antigravity`、`pi`、`omp`。其中只有 `claude-code` 与 `codex` 持有项目级 MCP 配置；其他 Harness 的文件夹声明由 Kettu 统一关闭，避免同一批服务器被启动两次。

**章节来源**
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [host.ts:2097-2170](file://src/agent-host/host.ts#L2097-L2170)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

## 项目结构

Marketplace 的实现按「目录、安装、配置、发现、凭据、界面」分层，主要文件如下：

| 层 | 位置 | 职责 |
|---|---|---|
| 目录与来源 | `src/agent-host/marketplace/catalog.ts`、`registry.ts` | 读取 Registry、精选清单、目录分组、搜索、缓存与离线回退、条目校验 |
| 安装与运行 | `servers.ts`、`connections.ts`、`mcpb.ts`、`tarball.ts`、`mcp-check.ts`、`mcp-tools.ts` | 服务器记录、连接状态、Bundle/压缩包、健康检查、工具列表与过滤 |
| 配置读取 | `mcp-config.ts` | 识别 `standard`/`claude`/`codex`/`opencode`/`vscode`/`zed` 布局，解析服务器条目、项目级禁用项与导入记录 |
| 配置路径 | `mcp-config-paths.ts` | 按 Harness 探测用户级与项目级文件；按平台探测应用级配置文件 |
| 配置写入 | `mcp-terminal-files.ts`、`mcp-terminal.ts` | JSONC/TOML 位置保留编辑；接管账本、备份、漂移判定与写回 |
| 发现与导入 | `mcp-discovery.ts`、`mcp-paste.ts`、`mcp-terminal.ts`、`mcp-terminal-apps.ts`、`src/shared/external-mcp.ts` | 扫描本机配置、粘贴草稿、终端/应用接管、外部客户端接入契约 |
| 凭据 | `oauth.ts`、`src/main/market-keys.ts` | 授权码流程、回调、续期、key store |
| 共享契约 | `src/shared/marketplace.ts`、`mcp-discovery.ts`、`mcp-terminal.ts`、`external-mcp.ts`、`agents.ts` | `McpSpec`、`MarketServer`、`MarketConnection`、`CatalogServer`、接管目标与外部接入类型 |
| 渲染层 | `src/renderer/src/features/marketplace/*`、`src/renderer/src/stores/marketplace.ts`、`stores/mcp.ts` | 发现页、已安装页、详情与工具页、导入/连接对话框、终端配置面板、状态切分 |
| 测试 | `mcpb.test.ts`、`oauth.test.ts`、`tarball.test.ts`、`mcp-tools.test.ts` | 覆盖 Bundle、OAuth、下载校验与工具处理 |

```mermaid
graph TB
  subgraph Renderer["渲染层"]
    MP["marketplace-page.tsx"]
    DIR["directory.tsx"]
    INS["installed.tsx"]
    SRV["mcp-server-page.tsx"]
    DLG["import-dialog.tsx / connect.tsx"]
    TRM["mcp-terminal.tsx"]
    STM["stores/marketplace.ts"]
    STC["stores/mcp.ts"]
  end

  subgraph Host["宿主层 agent-host/marketplace"]
    CAT["catalog.ts"]
    REG["registry.ts"]
    SVC["servers.ts"]
    CON["connections.ts"]
    CFG["mcp-config.ts"]
    PTH["mcp-config-paths.ts"]
    FIL["mcp-terminal-files.ts"]
    TER["mcp-terminal.ts"]
    DSC["mcp-discovery.ts"]
    PST["mcp-paste.ts"]
    OAU["oauth.ts"]
    CHK["mcp-check.ts"]
    TLS["mcp-tools.ts"]
    BUN["mcpb.ts / tarball.ts"]
    TAP["mcp-terminal-apps.ts"]
  end

  subgraph Main["主进程"]
    KEY["market-keys.ts"]
  end

  subgraph External["外部"]
    RGY["官方 MCP Registry"]
    CLI["本机客户端与 MCP 配置文件"]
    MCPS["MCP 服务器"]
    APPS["已安装的桌面应用"]
  end

  MP --> DIR
  MP --> INS
  MP --> SRV
  DIR --> STM
  INS --> STC
  SRV --> STC
  DLG --> STC
  TRM --> STC
  STM --> CAT
  STC --> SVC
  STC --> CON
  CAT --> REG
  CAT --> RGY
  REG --> RGY
  SVC --> CHK
  SVC --> TLS
  SVC --> OAU
  CFG --> PTH
  DSC --> PTH
  DSC --> CFG
  PST --> CFG
  BUN --> CFG
  TER --> FIL
  TER --> CFG
  TER --> PTH
  TAP --> TER
  FIL --> CLI
  OAU --> KEY
  CHK --> MCPS
  TAP --> APPS
```

**图表来源**
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [catalog.ts:1-91](file://src/agent-host/marketplace/catalog.ts#L1-L91)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)
- [servers.ts:159-170](file://src/agent-host/marketplace/servers.ts#L159-L170)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal.ts:1-200](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L200)
- [mcp-terminal-files.ts:1-80](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L80)
- [mcp-terminal-apps.ts:1-86](file://src/agent-host/marketplace/mcp-terminal-apps.ts#L1-L86)

**章节来源**
- [catalog.ts:1-91](file://src/agent-host/marketplace/catalog.ts#L1-L91)
- [servers.ts:1-300](file://src/agent-host/marketplace/servers.ts#L1-L300)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

## 核心组件

| 组件 | 核心职责 | 关键输入/输出 |
|---|---|---|
| `catalog.ts` | 读取精选清单与 Registry、构建分组、搜索、24 小时缓存、失败回退 | 输出 `MarketCatalog`、`MarketSearch` |
| `registry.ts` | 把 Registry 原始条目校验并转换为可安装的 `McpSpec` | 输入原始 JSON，输出 `CatalogServer` 或拒绝 |
| `servers.ts` | 把服务器记录交给会话；填充输入、解析 `${VAR}`、生成头部、遮蔽日志、桥接 | 输出 `McpServer`/`ServerCommand`、`McpServer` 的访问方式 |
| `connections.ts` | 维护每个服务器的连接状态与重连策略 | 输出 `MarketConnection`、`Access` |
| `mcpb.ts` | 处理打包的 MCP Bundle，读取清单并形成安装输入 | 输出可安装的规格与输入定义 |
| `tarball.ts` | 下载、大小上限与校验 | 输出通过校验的包内容 |
| `mcp-check.ts` | 安装后健康检查：能否完成初始化并列出工具 | 输出 `McpCheck` 健康结论 |
| `mcp-tools.ts` | 工具列表合并、过滤与变更处理 | 输出会话可见工具 |
| `mcp-config.ts` | 按布局读取配置，提取 `ConfiguredMcp`、识别项目级禁用项、生成导入记录 | 输出 `ConfiguredMcp[]` 与 `McpDiscoveryFileError` |
| `mcp-config-paths.ts` | 按 Harness、平台、home 与环境变量探测配置路径 | 输出 `McpConfigFile[]` |
| `mcp-terminal-files.ts` | 用 `jsonc-parser` 与 `@decimalturn/toml-patch` 做位置保留编辑 | 输出改动后的文本 |
| `mcp-terminal.ts` | 终端/应用接管的账本、备份、漂移与写入编排 | 输出接管行、计划与改动 |
| `mcp-terminal-apps.ts` | 判断哪些桌面应用已安装，可按其文件接管 | 输出 `McpTerminalApp[]` |
| `mcp-discovery.ts` | 只读扫描本机已有配置并分类错误 | 输出可展示的配置项与 `reason`、行号 |
| `oauth.ts` | 授权码流程、回调监听、续期、`refused` 重授权 | 输出连接结果与 token |

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [registry.ts:1-326](file://src/agent-host/marketplace/registry.ts#L1-L326)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal.ts:44-400](file://src/agent-host/marketplace/mcp-terminal.ts#L44-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

### 每个环节的持久化与失败点

| 环节 | 持久化位置 | 主要失败点 | 读者可见表现 |
|---|---|---|---|
| 目录 | 用户数据目录下的 `state/market-catalog.json`，版本 1，保存原始 Registry 条目 | Registry 不可达、15 秒超时、HTTP 非成功状态、响应非 JSON、单条或搜索响应超限 | 返回上一次保留的目录，并附带 `error` 原因；必要时标记 `stale` |
| 已安装服务器 | 宿主设置的 `marketplace.mcp`（`MarketServer` 记录） | 名称重复、规格无法运行、输入缺失 | 已安装列表出现条目，但可能处于未连接/错误状态 |
| 密钥 | 主进程 key store，经宿主在内存中读取 | 写入失败、必填输入为空 | 服务器无法交给代理；界面显示哪些输入尚未填写 |
| 连接 | 宿主按服务器 id 保存的连接状态 | token 过期且续期失败、授权被拒绝、初始化失败 | `needs-reconnect`、`error` 或重新授权 |
| 客户端配置 | 已接管的 Harness/应用配置文件；只改动 Kettu 写入的条目与工具设置 | 文件不可写、语法无法定位、条目被外部改动 | 写入失败报错；外部改动的条目保留不覆盖 |
| 发现 | 不持久化，只读展示 | 文件不可读、解析失败、权限不足 | 带 `reason` 与行号的错误提示 |
| 工具 | 会话内工具列表 | `tools/list` 失败、服务器被禁用、代理容量门控 | 工具页为空或仅显示部分工具 |

**章节来源**
- [catalog.ts:180-413](file://src/agent-host/marketplace/catalog.ts#L180-L413)
- [mcp-config.ts:171-302](file://src/agent-host/marketplace/mcp-config.ts#L171-L302)
- [mcp-terminal.ts:330-400](file://src/agent-host/marketplace/mcp-terminal.ts#L330-L400)
- [mcp-discovery.ts:1-77](file://src/shared/mcp-discovery.ts#L1-L77)

## 架构概览

Marketplace 的调用关系是「渲染层 → 宿主 Marketplace 服务 → 外部 Registry 或本机文件」。渲染层不直接访问 Registry，也不直接读写客户端配置；所有网络请求、校验、写入和密钥处理都在宿主/主进程完成。

```mermaid
graph LR
  UI["Marketplace 页面与对话框"] --> MSTORE["stores/marketplace.ts"]
  UI --> CSTORE["stores/mcp.ts"]
  MSTORE --> CAT["catalog.ts"]
  CSTORE --> SVC["servers.ts"]
  CSTORE --> CON["connections.ts"]
  CAT --> REG["registry.ts"]
  CAT --> REGISTRY["https://registry.modelcontextprotocol.io/v0.1"]
  REG --> OAU["oauth.ts（DEVICE_HOSTS 判定）"]
  SVC --> ROUTER["mcp-router/router.ts（回环路径）"]
  SVC --> CHK["mcp-check.ts"]
  SVC --> TLS["mcp-tools.ts"]
  CON --> OAU
  OAU --> KEY["market-keys.ts（key store）"]
  UI --> CFG["mcp-config.ts（读取布局）"]
  CFG --> PTH["mcp-config-paths.ts（路径探测）"]
  DSC["mcp-discovery.ts"] --> PTH
  DSC --> CFG
  UI --> PST["mcp-paste.ts"]
  PST --> CFG
  UI --> TERM["mcp-terminal.ts（接管编排）"]
  TERM --> FILES["mcp-terminal-files.ts（JSONC/TOML 编辑）"]
  TERM --> APPS["mcp-terminal-apps.ts（应用安装检测）"]
  FILES --> CONF["本机 Harness/应用配置文件"]
  CHK --> SERVERS["MCP 服务器进程或远端"]
```

**图表来源**
- [catalog.ts:180-413](file://src/agent-host/marketplace/catalog.ts#L180-L413)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)
- [servers.ts:159-300](file://src/agent-host/marketplace/servers.ts#L159-L300)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal.ts:1-400](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcp-terminal-apps.ts:1-86](file://src/agent-host/marketplace/mcp-terminal-apps.ts#L1-L86)

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [registry.ts:1-326](file://src/agent-host/marketplace/registry.ts#L1-L326)
- [servers.ts:1-300](file://src/agent-host/marketplace/servers.ts#L1-L300)

## 详细组件分析

### 目录与来源

#### 精选清单 `LISTINGS`

`LISTINGS` 是应用自带的精选条目表，以 Registry 的服务器名为键。它为 Registry 条目补充或覆盖以下信息：

| 字段 | 含义 |
|---|---|
| `official` | 是否为服务方自己发布的条目，依据应用自带清单而非 Registry 自述 |
| `brand` | 应用内置的品牌标记名，用于卡片与详情页 |
| `title` | 当 Registry 没有标题时使用的展示名 |
| `description` | 当精选规格需要额外安装说明时覆盖 Registry 描述 |
| `spec` | 当精选服务器连接方式不同（例如本地 HTTP）时覆盖 Registry 规格 |
| `prefixes` | 按输入名给值加前缀，例如 `Bearer ` |

精选条目的典型例子：

| 条目 | 附加信息 |
|---|---|
| `io.github.github/github-mcp-server` | 官方、品牌 `github` |
| `io.github.microsoft/playwright-mcp` | 官方、品牌 `playwright`、标题 `Playwright` |
| `io.github.upstash/context7` | 官方、输入值前加 `Bearer ` |
| `com.notion/mcp` | 官方、品牌与标题 |
| `com.figma.mcp/mcp` | 官方、固定本地 HTTP 端点 `http://127.0.0.1:3845/mcp` |
| `io.github.timescale/pg-aiguide` | 非官方精选、品牌 `postgresql` |
| `com.neon/mcp`、`io.prisma/mcp`、`io.github.PostHog/mcp` | 官方、令牌输入加 `Bearer ` 前缀 |

Figma 是一个特殊案例：Figma 托管的 MCP 对 OAuth 动态客户端注册有服务端白名单限制，因此精选条目改为连接 Figma Desktop 的本地 MCP 服务器。`isCuratedLocalServer` 只信任「来源为 `registry`、规格为 `http`、id 在 `LISTINGS` 中且 URL 与精选规格完全一致」的组合；其他 Registry 条目即使声称是本地地址，也不会获得该信任。

#### 目录分组 `SECTIONS`

目录按五个分组展示，每个分组只包含自己顺序中的 id：

| 分组 id | 主题 | 示例条目 |
|---|---|---|
| `featured` | 精选 | GitHub、Notion、Linear、Figma、Playwright、Context7、Sentry、Stripe |
| `development` | 开发 | GitHub、Playwright、Context7、Sentry、Chrome DevTools、Vercel、Cloudflare、GitLab、Stripe |
| `data` | 数据 | Supabase、Neon、Timescale、Prisma、ClickHouse、PostHog |
| `productivity` | 效率 | Notion、Linear、Atlassian、Airtable、Todoist、Zapier |
| `design` | 设计 | Figma、Canva、Miro、Webflow |

同一个服务器可以出现在多个分组中；`catalogSections` 会按 id 缓存解析结果，避免重复转换。若某个 id 在 Registry 中已被撤回、格式不合法或无法运行，则该条目从所在分组中消失，而不是显示为坏卡片。

#### 目录文件与一天缓存

目录保存在宿主的用户数据目录下：

- 文件：`state/market-catalog.json`
- 结构版本：1
- 字段：`fetchedAt`（上次成功读取的时间或 `null`）、`entries`（按服务器 id 保存的 Registry 原始条目）
- 解析校验：`fetchedAt` 必须是有限数字或 `null`；`entries` 必须是普通对象

`MARKET_KEPT_MS.catalog` 为 24 小时。目录服务的行为是：

| 调用方式 | 行为 |
|---|---|
| `catalog()` | 若已有未过期副本，直接返回；否则重新读取 Registry |
| `catalog(true)` | 强制重新读取 |
| `catalog(false, true)` | 接受任意年龄的副本；若已超过 24 小时，返回结果带 `stale: true` |
| 读取失败 | 返回保留条目构建的分组，附带 `error` 原因；不把失败结果写回文件 |

重新读取时，服务会以 6 个并发任务请求每个分组中的唯一 id。某个 id 返回 404 时视为已下架并从结果中省略；其他失败则保留该 id 的旧条目。只要有任何失败，就**不重写目录文件**，并保留旧的 `fetchedAt`，这样下次打开或刷新时仍会再次尝试。

#### 搜索与限流

搜索由输入即时触发，但宿主有短时缓存与明确的边界：

| 常量 | 值 | 作用 |
|---|---|---|
| `SEARCH_MS` | 5 分钟 | 同一查询的缓存有效期 |
| `SEARCHES` | 50 | 最多保留的查询缓存条数；超出后删除最早插入的键 |
| `SEARCH_LIMIT` | 30 | 单次 Registry 搜索返回上限 |
| `TIMEOUT_MS` | 15 秒 | 目录与搜索请求的超时 |
| `ENTRY_BYTES` | 1 MiB | 单条目响应上限 |
| `SEARCH_BYTES` | 4 MiB | 搜索响应上限 |
| `PARALLEL` | 6 | 目录刷新并发数 |

搜索顺序是：

1. 先在当日目录的精选条目中按 id 或标题做不区分大小写的匹配；
2. 再请求 Registry 的 `/servers?search=…&version=latest&limit=30`；
3. 把精选匹配放在前面，其余结果去重后按「是否属于精选清单」排序；
4. 成功结果写入 5 分钟缓存；失败时不写缓存，并返回「精选匹配 + 错误原因」。

因此，即使 Registry 搜索不可用，用户仍能看到本地已保存的精选条目，但会看到明确的错误说明。

#### Registry 条目的信任边界

`registry.ts` 不是简单透传，而是逐字段重建可安装规格：

- 服务器名必须符合 `^[A-Za-z0-9.-]+/[A-Za-z0-9._-]+$`，长度不超过 200；版本必须存在且不超过 100 字符；
- 条目状态取自 `_meta["io.modelcontextprotocol.registry/official"].status`；存在且不是 `active` 时视为撤回；
- 远端地址必须是 HTTPS、长度不超过 2048、不能包含未替换的 `{`；
- 头部名必须符合 HTTP token 规则，环境变量名必须符合标识符规则；
- npm 包只接受 `registry.npmjs.org`，PyPI 包只接受 `pypi.org`；版本必须存在且不含空白；
- 远端传输优先 `streamable-http`，其次 `sse`；
- 包传输只接受 `stdio`，并分别生成 `npx`、`uvx` 或 `docker` 命令；
- 若某个参数需要用户在命令行上输入（其他本机用户可能读到），该包被判定为不可运行并跳过，而不是把秘密放进命令行；
- Docker 的 `-e NAME={var}` 会被改写为环境变量输入，使值不经过命令行。

被拒绝的条目不会显示在目录中，常见原因包括：名称/版本不合法、非 HTTPS 远端、非官方包源、缺少版本、无法形成可运行规格、包含必须在命令行输入的秘密。

`publisher` 依次从 `io.github.<owner>`、仓库地址的 owner、反向域名中推导；`title` 依次取 Registry 标题、精选标题、名称最后一段；`official` 只来自精选清单。

#### 目录数据流

```mermaid
flowchart TD
  A["用户输入搜索词"] --> B{"宿主搜索缓存命中？"}
  B -->|"是，5 分钟内"| C["返回缓存的 MarketSearch"]
  B -->|"否"| D["在当日目录的精选条目中按 id 或标题匹配"]
  D --> E["请求 Registry /servers?search=..."]
  E --> F{"请求成功？"}
  F -->|"否"| G["返回精选匹配，并附带 error 原因"]
  F -->|"是"| H["registry.ts 逐条校验并转换为 CatalogServer"]
  H --> I["精选匹配置前，其余去重排序"]
  I --> J["写入 5 分钟缓存，最多 50 条"]
  J --> K["返回 MarketSearch"]
```

**图表来源**
- [catalog.ts:180-413](file://src/agent-host/marketplace/catalog.ts#L180-L413)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)

**章节来源**
- [catalog.ts:1-91](file://src/agent-host/marketplace/catalog.ts#L1-L91)
- [catalog.ts:180-413](file://src/agent-host/marketplace/catalog.ts#L180-L413)
- [registry.ts:1-326](file://src/agent-host/marketplace/registry.ts#L1-L326)
- [marketplace.ts:1-196](file://src/shared/marketplace.ts#L1-L196)

### 安装与状态机

#### 服务器记录

安装结果保存为一条 `MarketServer`，其关键字段如下：

| 字段 | 含义 |
|---|---|
| `id` | Registry 名称（如 `io.github.github/github-mcp-server`）或手工条目的 `manual:<uuid>` |
| `name` | 代理实际使用的名字：小写字母、数字、`-`、`_`，在 Kettu 内唯一 |
| `title` | 展示标题 |
| `source` | `registry`、`manual`、`kettu` 或 `plugin`；插件来源会随插件移除 |
| `version` | Registry 或精选条目的版本；手工添加时为 `null` |
| `spec` | `http`（URL + 传输 + 头部 + 可选 OAuth）或 `stdio`（命令 + 参数 + 环境变量 + 可选 Node 运行时） |
| `agents` | `all` 或代理 id 列表；`all` 也会覆盖以后新增的代理 |
| `importedFrom`、`importedWith` | 从哪些客户端配置导入、以哪个来源为主 |
| `on` | 启用开关 |
| `run` | 运行模式、空闲存活时间、启动等待时间 |
| `toolsOff` | 对全部代理隐藏并拒绝的工具名 |
| `projects` | 只在这些项目中交给会话；缺省表示全部项目 |
| `terminal` | 终端/应用接管时是否也暴露该服务器 |

运行设置 `McpRun` 的默认值为：`mode` 为 `session`，空闲 10 分钟，启动等待 30 秒；HTTP 服务器默认等待 60 秒。`mode` 可取 `session`、`folder`、`all`、`agent`，分别表示每个会话一份、每文件夹一份、全局一份，或交给代理自行运行。

服务器记录中**不包含密钥值**。密钥由独立的 key store 保存，宿主只读取「哪些输入已经填写」的摘要。

#### 连接状态

持久化的连接状态有四种：

| 状态 | 载荷 | 含义 |
|---|---|---|
| `connected` | `account` | 已连接；需要登录的服务可带账户展示名 |
| `disconnected` | 无 | 从未连接，或用户主动断开 |
| `needs-reconnect` | `reason` | token 过期且无法续期，需要重新授权 |
| `error` | `message` | 连接或初始化失败的具体原因 |

渲染层在发起动作时还会显示瞬时状态（连接中、等待授权），但它们不是最终持久化状态。`connections.ts` 负责把授权结果、健康检查结果和 token 续期结果归纳为上述状态，并决定是重试还是要求重新授权；`servers.ts` 通过 `OAuthAccess.access(server)` 查询某个服务器当前是否可访问。

#### Bundle、下载与健康检查

- `mcpb.ts` 处理打包的 MCP Bundle：读取清单，把输入定义（标题、类型、默认值、范围）转换为 `McpValue` 的输入字段，并形成安装所需的规格。
- `tarball.ts` 负责下载压缩包，执行大小上限与校验；校验不通过时不会进入安装阶段。
- `mcp-check.ts` 在安装后做健康检查，返回 `McpCheck`：
  - `checking`：检查中；
  - `connected`：携带工具数量、启动耗时、初始化耗时与列工具耗时；
  - `needs-sign-in`：需要先登录；
  - `project-only`：只能在项目范围内使用；
  - `error`：`command-not-found`、`exited`、`timeout`、`http`、`cannot-connect`、`missing-variable`，并标注失败步骤与详情。
- `mcp-tools.ts` 负责工具列表的合并、过滤与变更处理；`MarketServer.toolsOff` 中的工具名会被排除并拒绝调用。
- `mcp-router/router.ts` 为会话提供回环服务路径；`servers.ts` 通过 `serverPath` 与 `ServerCommand` 把服务器交给代理。

#### 状态迁移图

```mermaid
stateDiagram-v2
  state "目录条目" as Catalog
  state "已安装未连接" as Installed
  state "已填密钥" as Keyed
  state "连接中" as Connecting
  state "需授权" as Authorizing
  state "已连接" as Connected
  state "需重连" as NeedsReconnect
  state "失败" as Failed
  state "工具可见" as ToolsVisible

  [*] --> Catalog
  Catalog --> Installed : 安装并写入服务器记录
  Installed --> Keyed : 填写必填输入
  Installed --> Connecting : 发起连接
  Keyed --> Connecting : 发起连接
  Connecting --> Authorizing : 远端要求 OAuth
  Authorizing --> Connected : 授权完成
  Connecting --> Connected : 服务器无需登录或直接可用
  Connecting --> Failed : 初始化或列工具失败
  Failed --> Connecting : 重试
  Connected --> NeedsReconnect : token 过期且续期失败
  NeedsReconnect --> Authorizing : refused 触发重新授权
  Connected --> ToolsVisible : tools/list 成功
  ToolsVisible --> Connected : 刷新工具
  ToolsVisible --> [*] : 会话结束
```

**图表来源**
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)
- [servers.ts:159-300](file://src/agent-host/marketplace/servers.ts#L159-L300)
- [connections.ts](file://src/agent-host/marketplace/connections.ts)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [mcp-discovery.ts:53-77](file://src/shared/mcp-discovery.ts#L53-L77)

#### 每一步的返回结构

| 步骤 | 返回类型 | 关键字段 |
|---|---|---|
| 目录 | `MarketCatalog` | `sections`、`fetchedAt`、`error`、可选 `stale` |
| 搜索 | `MarketSearch` | `query`、`items`（`CatalogServer[]`）、`error` |
| 安装 | `MarketServer` | `id`、`name`、`source`、`version`、`spec`、`agents`、`on`、`run` |
| 填写密钥 | `MarketKeyState` / `MarketKeysPatch` | 前者只说明哪些输入已有值；后者提交 `serverId` 与 `values`，`null` 表示清除 |
| 开始连接 | `ConnectStart` | 浏览器：`loginId`、`kind: browser`、`url`、可选 `openedOnHost`；设备码：`userCode`、`verificationUri`、`expiresAt`；无需登录：`kind: open` |
| 连接状态 | `MarketConnection` | `connected`/`disconnected`/`needs-reconnect`/`error` |
| 健康检查 | `McpCheck` | `checking`、`connected`（工具数与各阶段耗时）、`needs-sign-in`、`project-only`、`error`（原因、步骤、详情） |
| 列工具 | `tools/list` 结果 | 工具名、描述、输入结构；数量由服务器决定 |

**章节来源**
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)
- [mcp-discovery.ts:53-77](file://src/shared/mcp-discovery.ts#L53-L77)
- [mcpb.ts](file://src/agent-host/marketplace/mcpb.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
- [router.ts](file://src/agent-host/mcp-router/router.ts)

### 配置写入

#### 配置的读取与布局识别

`mcp-config.ts` 是**读取与转换层**：它不直接重写文件，而是接收配置文本和 `McpConfigFile`，返回 `ConfiguredMcp[]` 或带 `reason`/行号的错误。当前支持的布局是：

| 布局 | 服务器容器 | 适用场景 |
|---|---|---|
| `standard` | `mcpServers`，或已有的 `servers` | 通用项目/客户端配置 |
| `claude` | `mcpServers`；项目内还有 `projects.<path>.mcpServers` 与 `projects.<path>.disabledMcpServers` | Claude Code |
| `codex` | `mcp_servers`（TOML；数组形式只读） | Codex |
| `opencode` | `mcp.servers`，或 `mcp` 本身 | 项目级 OpenCode 风格配置的发现与导入 |
| `vscode` | `servers`，或已有的 `mcpServers` | VS Code |
| `zed` | `context_servers` | Zed |

布局集合中没有 `yaml`，也没有针对特定客户端补丁文件的特殊解析；配置按 JSONC 或 TOML 读取。`readDocument` 对 `codex` 使用 TOML 解析，其余布局使用 `jsonc-parser`，并允许尾随逗号。

每个条目在 `configuredMcp` 中被转换为 `McpSpec`：

- 有 URL 的条目只接受 `http:`/`https:`，且不能带用户名或密码；
- `env_http_headers` 的每个环境变量会写成 `${VAR}` 引用；
- `bearer_token_env_var` 会写成 `Authorization: Bearer ${VAR}`；
- `http_headers` 与 `headers` 会合并，避免 Codex 风格的配置丢键；
- 命令条目支持字符串命令、`command` 数组，或带 `path`/`args`/`env` 的对象；
- `enabled: false` 或 `disabled: true` 的条目会被跳过；
- 空字符串默认按字面量处理，只有粘贴草稿场景才把空字符串当作「未设置的密钥占位」。

`parseConfiguredMcpNames` 会列出文本中声明的所有服务器名，包括被禁用或未通过校验的条目。原因是 Codex 等代理会按名称深合并 `mcp_servers`，即使 Kettu 注入同名服务器，原条目仍可能被拒绝或合并。

#### Harness 配置落点

`mcpConfigPaths` 按 Harness 探测用户级文件，并允许环境变量覆盖：

| Harness | 用户级文件 | 环境变量/覆盖 | 项目级持有 |
|---|---|---|---|
| `claude-code` | `~/.claude.json` | `CLAUDE_CONFIG_DIR`；`folder` 可覆盖根目录 | 从 `cwd` 向上到根目录的每个 `.mcp.json` |
| `codex` | `~/.codex/config.toml` | `CODEX_HOME`；`folder` 可覆盖 | `cwd` 的 `.codex/config.toml`；宿主还会按项目根读取 |
| `gemini` | `~/.gemini/settings.json` | `GEMINI_CLI_HOME`；`folder` 可覆盖 | 无；由 Gemini 自己的文件夹信任决定 |
| `antigravity` | `~/.gemini/config/mcp_config.json`，有 `folder` 时为其 `.gemini/config/mcp_config.json` | 无专用环境变量 | 无 |
| `pi` | `~/.pi/agent/mcp.json` | `PI_CODING_AGENT_DIR`；`folder` 可覆盖 | 无 |
| `omp` | 无用户级 MCP 文件 | 无 | 无 |

六个可会话 Harness 之外，`fake-agent` 仅用于测试。`mcpConfigPaths` 的 Harness 分支只覆盖上表中的五项；`omp` 没有对应分支，因此不会从 `mcpConfigPaths` 得到用户级 MCP 文件。

用户级文件之外，`mcpConfigPaths` 还探测桌面应用的文件（用于发现与接管）：

| 应用 | 路径 | 布局 |
|---|---|---|
| Claude Desktop | macOS 的 `Application Support/Claude/claude_desktop_config.json`；Windows 的 `%APPDATA%`；Linux 的 XDG 配置目录 | `standard` |
| Cursor | `~/.cursor/mcp.json` | `standard` |
| VS Code / VS Code Insiders | 应用数据目录下的 `Code/User/mcp.json` 或 `Code - Insiders/User/mcp.json` | `vscode` |
| GitHub Copilot | `COPILOT_HOME` 或 `~/.copilot` 下的 `mcp-config.json` | `standard` |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` | `standard` |
| Devin Desktop | Windows 应用数据目录或 XDG 配置目录下的 `devin/mcp_config.json` | `standard` |
| Zed | Windows 应用数据目录或 XDG 配置目录下的 `zed/settings.json` | `zed` |

这些是**应用级**配置探测，不等同于 Harness 的用户级配置落点；已退役 Harness 不再有用户级路径。应用条目的来源只用于发现与导入，不会因为出现在探测列表中就获得 Harness 的项目持有权。

`projects` 参数会为每个项目补充项目级候选文件。`projectMcpConfigPaths` 覆盖的候选范围比「Harness 自己会加载的文件」更广，例如 `.mcp.json`、`.codex/config.toml`、OpenCode/Kilo 的 JSON、`.gemini/settings.json`、`.agents/mcp_config.json`、`.pi/mcp.json`、`.cursor/mcp.json`、`.vscode/mcp.json`、`.zed/settings.json` 等，用于发现和导入。其中带 `firstOf` 的候选会标记该文件在发现页归并时的首要客户端（例如同一 `.vscode/mcp.json` 归给 VS Code），避免同一文件被重复展示。

#### 项目级持有的边界

项目级持有由 `harnessProjectMcpPaths` 与 `FOLDER_HELD_HARNESSES` 共同决定：

- `harnessProjectMcpPaths` 只处理 `claude-code` 与 `codex`：
  - `claude-code` 返回从 `cwd` 到祖先目录的 `.mcp.json`，顺序由远到近，近处声明优先；
  - `codex` 返回 `cwd` 的 `.codex/config.toml`；宿主在实际读取时会用 `codexProjectMcpPaths` 从项目根向下展开；
  - 其他 Harness 返回空数组。
- `FOLDER_HELD_HARNESSES` 只包含 `claude-code` 与 `codex`。
- `host.ts` 的 `folderDeclared` 对所有分支都返回 `turnsOff: true`：
  - `gemini` 走自己的文件夹信任逻辑，读取 `trustedFolders.json` 或 `GEMINI_CLI_TRUSTED_FOLDERS_PATH`，返回 `ownTrust`，不把项目服务器交给 Kettu；
  - 未被持有的 Harness 返回空的 `servers`/`settings`，并附带 `folderNotice` 提示；
  - 被持有的 `claude-code`/`codex` 读取自己的项目文件，结合 `folderServers`、`folderSettings`、`readOwnMcpServers` 与 Codex 的未信任目录判断，仍然 `turnsOff: true`。

因此，Kettu 不会让同一份项目声明被 Harness 和 Kettu 各启动一次；项目级持有只发生在两个 Harness 上，其他 Harness 的项目声明由 Kettu 关闭。

#### 位置保留写法

真正的写回发生在 `mcp-terminal-files.ts`，目标不是「解析成对象再整体序列化」，而是**只改目标节点**：

| 语法 | 编辑方式 | 保留的内容 |
|---|---|---|
| JSON/JSONC | 用 `jsonc-parser` 的 `modify`/`applyEdits` 定位并修改目标键 | 注释、键顺序、用户自定义字段、尾随逗号风格 |
| TOML | 已有表的改动与删除用 `@decimalturn/toml-patch` 原位修改；新增表以普通表追加到文件末尾 | 现有行、注释与表顺序；未触及的键 |

`terminalFormat` 决定布局能否写入：`claude`、`standard`、`opencode`、`vscode`、`zed` 按 JSON 处理；`codex` 按 TOML 处理；其他布局只读。`serversKey` 决定条目所在的容器；Codex 的 `mcp_servers` 是数组时无法原位写入，返回 `null`。

每次编辑后都会重新解析结果并比对「期望的服务器集合」，避免编辑器写出看似成功但语义错误的配置。整体重写会丢失注释、打乱顺序，甚至改变用户自定义字段的语义；位置保留写法避免了这些问题，也让 diff 只包含新增、更新或删除的目标条目。

#### 输入、密钥与变量引用

配置读取与写入需要理解三类「值」：

1. **`inputs`**：声明安装时需要用户填写的输入；
2. **`secrets`**：标记输入为秘密，界面以密码方式显示，写入后不再回显；
3. **`${VAR}` shell 引用**：配置文件里保留变量引用本身，不在写入时展开。

`SHELL_REFERENCE` 只匹配「可选的 `Bearer`/`Basic` 前缀 + 一个 `${VAR}`」的整值；这类值会被保留为引用，而不是写入 key store。`servers.ts` 在会话启动时用 `resolveMcpReference` 解析 `${VAR}`：

- 变量存在时替换为值；
- 变量缺失且该输入是必填项时，服务器不会被交给代理；
- 解析后的值会参与日志遮蔽，避免真实令牌出现在输出中。

因此 `SHELL_REFERENCE` 场景下，配置文件里看到的是变量名而不是秘密；真正的值来自用户 shell 环境。项目级配置还会识别 `disabledMcpServers`，用于判断项目内哪些服务器被显式禁用，避免把被禁用的条目当作可用配置。

#### 写入流程

```mermaid
flowchart TD
  A["选择目标 Harness 或应用"] --> B["mcp-config-paths.ts 解析用户级/应用级候选"]
  B --> C{"找到可读文件？"}
  C -->|"否"| D["返回路径错误或权限错误"]
  C -->|"是"| E["mcp-config.ts 识别布局与服务器容器"]
  E --> F{"布局可写？"}
  F -->|"否"| G["只读展示，不写入"]
  F -->|"是"| H{"Codex TOML？"}
  H -->|"是"| I["toml-patch 原位修改；新增表追加"]
  H -->|"否"| J["jsonc-parser 定位并修改目标键"]
  I --> K["重新解析并核对期望集合"]
  J --> K
  K --> L["只改 Kettu 写入的条目与工具设置"]
  L --> M["写入前备份并记录摘要"]
  M --> N{"写入成功？"}
  N -->|"否"| O["返回权限或格式错误"]
  N -->|"是"| P["刷新发现页与接管状态"]
```

**图表来源**
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcp-terminal.ts:330-400](file://src/agent-host/marketplace/mcp-terminal.ts#L330-L400)

**章节来源**
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [host.ts:429-431](file://src/agent-host/host.ts#L429-L431)
- [host.ts:2097-2170](file://src/agent-host/host.ts#L2097-L2170)
- [agents.ts:56-64](file://src/shared/agents.ts#L56-L64)
- [servers.ts:83-110](file://src/agent-host/marketplace/servers.ts#L83-L110)

### 发现与导入

#### 扫描本机已有配置

`mcp-discovery.ts` 扫描本机已有客户端配置，目的是让用户看到「我已经在别处配置了哪些服务器」，并决定是否导入。它的原则是只读：

- 不修改被扫描的文件；
- 解析失败时返回 `McpDiscoveryFileError`，其中 `reason` 表示错误分类（如 `permission`、`not-file`、`too-large`、`invalid-json`、`invalid-toml`、`invalid-server`、`unreadable`），`line` 指向出错位置；
- 界面按文件分组展示条目，并标注来源客户端；
- 错误不会阻止其他文件继续展示。

发现结果使用 `McpDiscovery` 契约：`servers` 是按名称合并后的条目，`errors` 是文件级错误，`notice` 是附加提示。每个条目保留 `sources`，因此用户可以看到同一个服务器来自哪些文件。

#### 粘贴 JSON 片段

`mcp-paste.ts` 支持用户直接粘贴一段 JSON 草稿，也支持 URL 和 `claude mcp add`/`codex mcp add` 形式的命令：

- 先解析并校验结构，再转换为可导入的服务器草稿；
- 粘贴的 `mcpServers` 最多 100 条；
- 空字符串被当作「未设置的密钥占位」，通过 `emptyAsLiteral: false` 转成必填秘密输入，而不是写入一个空密码；
- 导入后仍需在服务器详情中补齐必填输入，才能连接；
- 草稿不会绕过 `configuredMcp` 的规格约束，URL 仍然只接受 `http`/`https`。

#### 外部客户端接入

`src/shared/external-mcp.ts` 描述的是「让本机外部代理使用 Kettu 内置 MCP」的契约，而不是在应用内提供一个通用终端：

- 保留服务器名为 `kettu`，外部客户端通过 stdio 桥接命令 `kettu mcp connect kettu` 连接；
- 也可以开启本地 Streamable HTTP 端点，默认端口 `0` 表示自动分配，固定端口限制在 1024–65535；
- 设置保存在 `mcp.kettu.external`，默认总开关关闭、HTTP 端点开启；
- 独立的 Bearer Token 保存在 0600 私有文件中，不写入 `settings.json`；
- 可选的 `x-kettu-project` 与 `x-kettu-client` 请求头用于指定默认项目与显示客户端名称；
- 状态返回 `httpUrl`、`httpPort`、`toolCount`、`activeConnections` 与桥接命令等信息。

#### 终端与应用接管

终端/应用接管由 `mcp-terminal.ts` 编排，`mcp-terminal-files.ts` 执行文本修改，`mcp-terminal-apps.ts` 判断应用是否安装：

- 可接管的应用由 `MCP_TERMINAL_APPS` 定义：Claude Desktop、Cursor、VS Code、Windsurf、Devin Desktop、Zed；按 macOS 应用包、Windows 安装目录或 Linux 命令判断是否安装，而不是只看残留的配置目录。
- `terminalGets` 决定某个服务器是否进入目标文件：
  - `server.terminal === false` 时不进入；
  - 应用只获得 `on` 且 `agents === 'all'` 的服务器；
  - Harness 按 `serverFor(server, agentId)` 判断。
- 接管前会备份目标文件；备份内容与被替换的原条目用 key store 中的密钥封存，因为文件里可能含有明文密钥。
- 账本保存在 `state/mcp-terminal.json`，版本 1，按 Harness id 或 `app:<id>` 记录每个目标的条目摘要、保留项、工具项、原条目封存引用与备份列表。
- Kettu 只改动自己写入的条目键和工具设置；如果条目在 Kettu 之外被修改或删除，会被视为漂移并保留用户版本，不擅自写回。
- 工具关闭目前只写入 Claude Code 的 `permissions.deny`，条目名为 `mcp__<entry>__<tool>`。应用和其他 Harness 没有 Kettu 写入的工具开关，由路由器过滤。
- 桥接条目使用 `MCP_BRIDGE_NAME`，并带有服务器名、目标 id 与数据目录参数；代理通过 `KETTU_MCP_URL`、`KETTU_MCP_TOKEN` 连接本次会话的 Kettu 服务。

#### 导入后的来源标记

导入的服务器会在 `MarketServer` 中保留 `importedFrom` 与 `importedWith`：

- `importedFrom` 记录来自哪些客户端配置；
- `importedWith` 记录以哪个来源为主。

这让用户在已安装列表中能追溯条目的来路，也便于排障时判断「这条记录是扫描导入的，还是从目录安装的」。

**章节来源**
- [mcp-discovery.ts（共享契约）:1-77](file://src/shared/mcp-discovery.ts#L1-L77)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)
- [mcp-paste.ts:80-131](file://src/agent-host/marketplace/mcp-paste.ts#L80-L131)
- [external-mcp.ts（共享契约）:1-56](file://src/shared/external-mcp.ts#L1-L56)
- [mcp-terminal.ts:44-400](file://src/agent-host/marketplace/mcp-terminal.ts#L44-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcp-terminal-apps.ts:1-86](file://src/agent-host/marketplace/mcp-terminal-apps.ts#L1-L86)
- [mcp-terminal.ts（共享契约）:8-16](file://src/shared/mcp-terminal.ts#L8-L16)

### OAuth 与凭据

#### 授权码流程与回调

`oauth.ts` 实现两条登录路径：

| 流程 | 使用场景 | 用户体验 |
|---|---|---|
| 浏览器授权码 | 大多数远端服务器；使用动态客户端注册 | 应用打开授权页，用户在浏览器确认，回调回到本地监听端口 |
| 设备码 | GitHub 等 `DEVICE_HOSTS` 中的主机 | 应用展示 `userCode` 与 `verificationUri`，用户在服务页面输入代码 |

Registry 转换阶段已经决定登录方式：若远端主机属于设备码集合，则移除 `Authorization` 输入头并标记 `oauth.flow = 'device'`；否则若没有任何秘密输入，则标记为浏览器 OAuth。带有用户自填密钥头的远端不会被强制走 OAuth。

`ConnectStart` 的三种返回形状对应三种情况：

- 浏览器：返回 `url`，若宿主成功唤起浏览器还会返回 `openedOnHost`；
- 设备码：返回 `userCode`、`verificationUri`、`expiresAt`；
- 无需登录：返回 `kind: open`，表示服务器已经可以直接访问。

回调监听失败、端口被占用或浏览器没有回到应用时，授权不会完成；此时应改用设备码（若服务器支持）或重新发起连接。

#### 续期与 `refused`

token 过期时，`oauth.ts` 先尝试续期。续期失败会把连接状态置为 `needs-reconnect`，并携带原因；若服务端明确拒绝（`refused`），则触发重新授权，而不是无限重试。重新授权仍从 `ConnectStart` 开始，用户可能看到浏览器或设备码界面。

#### 密钥写入 key store，而非配置文件明文

密钥的落点有三条明确规则：

1. 用户填写的输入值写入主进程的 key store（`market-keys.ts`），宿主在内存中读取；
2. `MarketServer` 只保存「规格」和「哪些输入已填写」的摘要，不保存值；
3. 写入客户端配置时，若值是 `${VAR}` 引用，则保留引用而不是把真实值写成明文。

`servers.ts` 还负责遮蔽：把服务器的输入值与固定的头部/环境变量值收集起来，按长度从长到短替换，避免一个值包含另一个值时遮蔽不完整。解析 `${VAR}` 后的真实值也会被加入遮蔽集合。

#### 代理永远拿不到密钥

Kettu 的运行方式是「代运行并转发」：

- HTTP 服务器：代理拿到的是 Kettu 回环服务上的路径与本次会话的令牌；
- 仅支持 stdio 的代理：拿到的是桥接命令，配合 `KETTU_MCP_URL`、`KETTU_MCP_TOKEN`；
- 代理不会收到服务器密钥；密钥只在 Kettu 进程内用于填充头部或环境变量。

```mermaid
sequenceDiagram
  participant R as "渲染层 connect.tsx"
  participant H as "宿主 connections.ts"
  participant O as "oauth.ts"
  participant B as "系统浏览器"
  participant K as "key store"
  participant S as "MCP 服务器"

  R->>H: 发起连接
  H->>O: 读取登录方式
  alt 设备码
    O-->>H: ConnectStart device
    H-->>R: userCode / verificationUri / expiresAt
    R->>B: 用户打开验证页并输入代码
  else 浏览器授权码
    O->>B: 打开授权页
    B-->>O: 回调 code
  end
  O->>O: 交换 token
  O->>K: 写入 token
  O-->>H: 授权结果
  H->>S: 初始化并 tools/list
  S-->>H: 工具列表
  H-->>R: MarketConnection connected
  Note over H,S: 若服务端 refused，则回到需重连并重新授权
```

**图表来源**
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [connections.ts](file://src/agent-host/marketplace/connections.ts)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)
- [servers.ts:83-110](file://src/agent-host/marketplace/servers.ts#L83-L110)
- [market-keys.ts](file://src/main/market-keys.ts)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

**章节来源**
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [connections.ts](file://src/agent-host/marketplace/connections.ts)
- [servers.ts:83-110](file://src/agent-host/marketplace/servers.ts#L83-L110)
- [market-keys.ts](file://src/main/market-keys.ts)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

### 界面与交互

| 界面 | 职责 |
|---|---|
| `marketplace-page.tsx` | Marketplace 页面外壳，组织发现、已安装、详情等视图 |
| `directory.tsx` | 发现页：分组卡片、搜索输入、错误与离线提示、安装入口 |
| `install.tsx` | 安装流程：输入填写、安装确认与结果展示 |
| `installed.tsx` | 已安装列表：启用开关、连接状态、输入缺失提示、详情入口 |
| `mcp-server-page.tsx` | 服务器详情与工具页：规格、输入、代理/项目范围、运行设置、工具列表 |
| `import-dialog.tsx` | 导入对话框：扫描本机配置、粘贴 JSON 草稿、错误行号展示 |
| `connect.tsx` | 连接对话框：浏览器授权、设备码展示、`openedOnHost` 提示、失败重试 |
| `mcp-terminal.tsx` | 终端与应用配置面板：选择目标、查看计划、开启/关闭接管、备份与漂移提示 |
| `external-mcp.tsx` | 外部客户端接入入口与说明 |

#### 状态切分与刷新时机

渲染层把状态分成两个 store：

| store | 负责 | 刷新时机 |
|---|---|---|
| `stores/marketplace.ts` | 目录分组、搜索结果、安装动作、目录错误与 `stale` | 打开发现页、手动刷新、搜索输入；搜索结果遵循宿主 5 分钟缓存 |
| `stores/mcp.ts` | 已安装服务器、连接状态、密钥填写摘要、工具列表、终端/应用接管状态 | 安装完成、填写/清除密钥、连接或重连、打开详情页、健康检查完成、接管开关变化 |

这种切分避免「搜索一个词就重绘已安装列表」，也避免「连接状态变化导致目录重新请求」。目录的 24 小时缓存和搜索的 5 分钟缓存都在宿主侧，渲染层只负责发起请求和展示结果。

**章节来源**
- [marketplace-page.tsx](file://src/renderer/src/features/marketplace/marketplace-page.tsx)
- [directory.tsx](file://src/renderer/src/features/marketplace/directory.tsx)
- [install.tsx](file://src/renderer/src/features/marketplace/install.tsx)
- [installed.tsx](file://src/renderer/src/features/marketplace/installed.tsx)
- [mcp-server-page.tsx](file://src/renderer/src/features/marketplace/mcp-server-page.tsx)
- [import-dialog.tsx](file://src/renderer/src/features/marketplace/import-dialog.tsx)
- [connect.tsx](file://src/renderer/src/features/marketplace/connect.tsx)
- [mcp-terminal.tsx](file://src/renderer/src/features/marketplace/mcp-terminal.tsx)
- [external-mcp.tsx](file://src/renderer/src/features/marketplace/external-mcp.tsx)
- [marketplace.ts（渲染层状态）](file://src/renderer/src/stores/marketplace.ts)
- [mcp.ts（渲染层状态）](file://src/renderer/src/stores/mcp.ts)

### 端到端示例：安装 GitHub 与 Playwright 类条目

#### 第一步：搜索

渲染层提交查询后，宿主按以下参数请求 Registry：

| 请求参数 | 值 |
|---|---|
| `search` | 用户输入，例如 `github` |
| `version` | `latest` |
| `limit` | `30` |
| 超时 | 15 秒 |
| 响应上限 | 4 MiB |

宿主返回 `MarketSearch`：`query` 为原始查询，`items` 为 `CatalogServer[]`，`error` 为 `null` 或失败原因。精选条目会排在 Registry 结果之前；若 Registry 请求失败，仍返回本地精选匹配并附带错误。

#### 第二步：把条目变成规格

以 `io.github.github/github-mcp-server` 为例：

1. `registry.ts` 校验名称、版本与状态；
2. 优先读取远端规格；若远端是 HTTPS 且传输为 `streamable-http` 或 `sse`，则生成 `http` 规格；
3. 若远端主机属于设备码集合（GitHub 属于该集合），移除 `Authorization` 输入头并标记 `oauth.flow = 'device'`；
4. 若没有可用远端，则尝试包：npm 使用 `npx -y`，PyPI 使用 `uvx`，OCI 使用 `docker run`；
5. 输出 `CatalogServer`，其中 `official` 来自精选清单。

Playwright 的精选条目标记为官方、标题 `Playwright`、品牌 `playwright`，但它的规格同样遵循「远端优先，包次之」；示例不应假设 Registry 当前一定提供远端或一定提供 npm 包，宿主会按当时条目的实际形状选择。

#### 第三步：安装并写入服务器记录

安装完成后，`MarketServer` 至少包含：

| 字段 | 示例值/说明 |
|---|---|
| `id` | `io.github.github/github-mcp-server` |
| `name` | 由 id 推导的合法且唯一的代理名 |
| `source` | `registry` |
| `version` | Registry 返回的具体版本 |
| `spec` | `http` + 传输 + URL，或 `stdio` + 命令 + 参数 |
| `agents` | `all` |
| `on` | `true` |
| `run` | 使用默认值，除非用户修改 |

此时若规格中存在必填输入，状态仍是「已安装未连接」，界面会提示缺失项。

#### 第四步：填写密钥

用户提交 `MarketKeysPatch`：`serverId` 加上输入名到值的映射，`null` 表示清除。宿主写入 key store，并以 `MarketKeyState` 告诉渲染层哪些输入已填写；值本身不会回传给界面。

#### 第五步：连接

- GitHub：返回 `ConnectStart` 的设备码形状，包含 `loginId`、`userCode`、`verificationUri`、`expiresAt`；用户完成验证后，连接状态变为 `connected`，若服务提供账户信息则填入 `account`。
- Playwright：若远端没有秘密输入，会自动使用浏览器 OAuth 或直接返回 `kind: open`；若条目带有用户需要填写的 API 密钥，则先补齐输入再连接。

#### 第六步：可选写入客户端配置

目录安装本身只写入 Kettu 的服务器记录。只有当用户同时开启对某个 Harness 或应用的接管时，才会把条目写回该目标的配置文件。

以 Claude Code 的 JSONC 文件为例，写入前后的关键变化是：

| 元素 | 写入前 | 写入后 |
|---|---|---|
| 文件头注释 | 存在 | 原样保留 |
| 其他服务器条目 | 存在 | 原样保留，顺序不变 |
| 新增条目 | 无 | 在 `mcpServers` 中新增该服务器的桥接条目 |
| 用户自定义字段 | 存在 | 原样保留 |
| 密钥 | 无 | 只保留 `${VAR}` 引用或由桥接环境提供；真实值在 key store |
| 项目级 `disabledMcpServers` | 可能列出该服务器 | 原样保留，并影响项目内是否导入为可用配置 |

写入后的形状可以概括为：

```jsonc
{
  // 用户原有的注释与其他字段保持不变
  "mcpServers": {
    "existing-server": {
      "command": "existing-command"
    },
    "github": {
      "command": "<Kettu 桥接命令>",
      "args": ["<目标与服务器参数>"],
      "env": {
        "KETTU_MCP_URL": "<本次会话的回环地址>",
        "KETTU_MCP_TOKEN": "<本次会话的令牌>"
      }
    }
  }
}
```

JSONC 文件只改目标节点；TOML 文件对已有表用原位补丁，新增表以普通表追加：

```toml
# 用户原有的注释保持不变
[mcp_servers.existing-server]
command = "existing-command"

[mcp_servers.github]
command = "<Kettu 桥接命令>"
args = ["<目标与服务器参数>"]
```

若文件不可写、语法导致无法定位节点，或目标条目已在 Kettu 之外被修改，写入会返回错误或保留用户版本，而不是生成一个覆盖原文件的新版本。

#### 第七步：工具出现

健康检查成功后，宿主执行 `tools/list`，结果大致包含：

| 字段 | 含义 |
|---|---|
| 工具名 | 用于调用，也用于与 `toolsOff` 匹配 |
| 描述 | 详情页与工具选择器展示 |
| 输入结构 | 调用参数的结构定义 |
| 数量 | 完全由服务器决定，示例不应虚构具体工具名 |

工具进入会话前还会经过三层处理：

1. 服务器必须启用，且 `agents` 覆盖当前代理；
2. 项目范围 `projects` 必须允许当前项目；
3. `toolsOff` 中的工具会被移除并拒绝调用。

对于有工具预算的代理，`servers.ts` 还会把已知较小的服务器声明为工具库（`GATED_SERVER_BYTES = 6_000` 与 `DECLARED_LIBRARY_BYTES = 12_000`），其余服务器通过 Kettu 的工具网关暴露，避免一次性注入过多工具。

```mermaid
sequenceDiagram
  participant R as "渲染层"
  participant C as "catalog.ts"
  participant G as "registry.ts"
  participant S as "servers.ts"
  participant K as "key store"
  participant O as "oauth.ts"
  participant T as "mcp-terminal.ts"
  participant M as "MCP 服务器"

  R->>C: search("github")
  C->>G: 校验并转换 Registry 条目
  G-->>C: CatalogServer
  C-->>R: MarketSearch
  R->>S: 安装选中的条目
  S-->>R: MarketServer
  R->>K: 写入密钥
  K-->>R: MarketKeyState
  R->>O: 发起连接
  O-->>R: ConnectStart
  O->>K: 保存 token
  O-->>R: MarketConnection connected
  opt 用户开启接管
    R->>T: 写入目标配置
    T-->>R: 仅新增目标条目，注释保留
  end
  S->>M: 初始化并 tools/list
  M-->>S: 工具列表
  S-->>R: 过滤后的工具
```

**图表来源**
- [catalog.ts:180-413](file://src/agent-host/marketplace/catalog.ts#L180-L413)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)
- [servers.ts:159-300](file://src/agent-host/marketplace/servers.ts#L159-L300)
- [oauth.ts](file://src/agent-host/marketplace/oauth.ts)
- [mcp-terminal.ts:330-400](file://src/agent-host/marketplace/mcp-terminal.ts#L330-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcp-check.ts](file://src/agent-host/marketplace/mcp-check.ts)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [registry.ts:1-326](file://src/agent-host/marketplace/registry.ts#L1-L326)
- [servers.ts:159-300](file://src/agent-host/marketplace/servers.ts#L159-L300)
- [marketplace.ts:57-196](file://src/shared/marketplace.ts#L57-L196)

## 依赖分析

```mermaid
graph LR
  CAT["catalog.ts"] --> REG["registry.ts"]
  REG --> OAU["oauth.ts"]
  REG --> TLD["tldts（发布者域名）"]
  CAT --> STORE["storage.JsonFile"]
  CAT --> SHR["shared/marketplace.ts"]
  REG --> SHR
  SVC["servers.ts"] --> SHR
  SVC --> RTR["mcp-router/router.ts"]
  SVC --> FP["shared/mcp-fingerprint.ts"]
  CON["connections.ts"] --> OAU
  CON --> SVC
  CFG["mcp-config.ts"] --> JSONC["jsonc-parser（parse）"]
  CFG --> TOML["@decimalturn/toml-patch（parse）"]
  CFG --> SHR
  PTH["mcp-config-paths.ts"] --> AGT["shared/agents.ts"]
  FIL["mcp-terminal-files.ts"] --> JSONC2["jsonc-parser（modify/applyEdits）"]
  FIL --> TOML2["@decimalturn/toml-patch（patch）"]
  FIL --> CFG
  TER["mcp-terminal.ts"] --> FIL
  TER --> CFG
  TER --> PTH
  TER --> BAK["config-backup（备份与封存）"]
  TER --> MT["shared/mcp-terminal.ts"]
  DSC["mcp-discovery.ts"] --> PTH
  DSC --> CFG
  PST["mcp-paste.ts"] --> CFG
  SVC --> CHK["mcp-check.ts"]
  CHK --> MTYPES["shared/mcp-discovery.ts"]
  UI["features/marketplace/*"] --> STM["stores/marketplace.ts"]
  UI --> STC["stores/mcp.ts"]
  STM --> CAT
  STC --> SVC
  STC --> CON
```

依赖方向总体是单向的：目录只依赖 Registry 校验与共享类型；服务器层依赖路由与共享类型；配置读取依赖语法解析器；配置写入依赖读取层与备份模块；渲染层依赖 store，不直接依赖 Registry 或文件系统。`registry.ts` 依赖 `oauth.ts` 的 `DEVICE_HOSTS` 只是为了决定登录方式，不会在目录读取阶段发起授权，因此不会形成「目录刷新触发登录」的副作用。

**图表来源**
- [catalog.ts:1-91](file://src/agent-host/marketplace/catalog.ts#L1-L91)
- [registry.ts:1-140](file://src/agent-host/marketplace/registry.ts#L1-L140)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal.ts:1-400](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcp-discovery.ts](file://src/agent-host/marketplace/mcp-discovery.ts)

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [registry.ts:1-326](file://src/agent-host/marketplace/registry.ts#L1-L326)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-terminal.ts:1-400](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L400)

## 性能考量

| 参数 | 值 | 效果 |
|---|---|---|
| 目录缓存 | 24 小时 | 正常打开不访问 Registry，减少延迟与限流风险 |
| 搜索缓存 | 5 分钟 | 连续输入时的相同查询复用结果 |
| 搜索缓存条数 | 50 | 限制内存占用，超出后淘汰最早插入项 |
| 搜索结果上限 | 30 | 控制响应体与渲染成本 |
| 请求超时 | 15 秒 | 避免网络挂起拖住页面 |
| 单条目响应上限 | 1 MiB | 防止异常大条目 |
| 搜索响应上限 | 4 MiB | 防止异常大搜索响应 |
| 目录并发 | 6 | 在速度与 Registry 压力之间取平衡 |
| 工具库阈值 | 6 KB / 12 KB | 控制注入代理的工具数量 |
| 接管备份 | `MAX_CONFIG_BACKUPS` 限制保留数量 | 避免备份无限增长 |
| 下载与 Bundle | `tarball.ts` 的大小上限与校验 | 在安装前拒绝异常包与损坏包 |

优化建议：

- 目录刷新采用「部分失败保留旧条目、整体失败不重写」的策略，避免网络抖动导致目录被清空；
- 搜索成功才写缓存，失败结果不缓存，避免把一次瞬时故障固定 5 分钟；
- 配置写入只改目标节点，JSONC 用 `jsonc-parser` 定位、TOML 用原位补丁，减少大文件重写带来的 I/O 与格式风险；
- 接管账本记录每个条目的摘要，避免每次开启都重新比对整个文件；
- 对于只支持 stdio 的代理，桥接命令避免把大参数或密钥放入命令行，减少泄漏面；
- 工具较多时优先启用 `toolsOff` 或让代理走工具网关，避免上下文被工具描述占满。

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [servers.ts:159-170](file://src/agent-host/marketplace/servers.ts#L159-L170)
- [mcp-terminal.ts:1-200](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L200)
- [mcp-terminal-files.ts:244-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L244-L270)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [mcpb.ts](file://src/agent-host/marketplace/mcpb.ts)

## 排障指南

| 现象 | 可能原因 | 检查点 | 处理建议 |
|---|---|---|---|
| 配置文件被覆盖或格式报错 | 目标文件被其他工具整体重写、编辑器无法定位节点、并发写入 | 查看 `mcp-config.ts` 的布局识别；对比写入前后的注释与兄弟条目；查看接管账本的漂移提示 | 让其他工具停止重写该文件；确认语法；避免多个进程同时写同一文件 |
| 接管后条目消失 | 条目在 Kettu 之外被修改或删除，Kettu 将其视为漂移并保留用户版本 | `state/mcp-terminal.json` 中的 `entries`、`kept`、`changed` | 在界面中确认保留项；重新开启接管或手动恢复备份 |
| OAuth 回调端口被占用 | 上次授权未结束、端口冲突 | 查看 `ConnectStart` 的 `loginId` 与回调状态 | 重新发起连接；优先使用设备码流程；关闭残留授权页 |
| 浏览器没有回到应用 | 用户关闭页面、默认浏览器未唤起、回调未到达 | `openedOnHost` 是否为真；是否显示设备码 | 手动打开返回的 `url`；改用设备码；重新连接 |
| 权限不足无法写入系统路径 | 目标文件位于受保护目录 | `mcp-config-paths.ts` 实际命中的路径；文件是否可写 | 改用用户级路径；调整文件权限；在项目级配置中写入 |
| 下载校验失败 | 包被截断、摘要不匹配、超过大小上限 | `tarball.ts` 的大小与校验结果 | 重新下载；确认来源；不要绕过校验直接安装 |
| 安装后工具不出现 | 服务器未启用、代理不在 `agents`、项目不在 `projects`、必填输入缺失、`toolsOff` 排除、代理不支持该传输、工具预算门控 | 已安装列表的 `on`；详情页输入状态；`agents`/`projects`；工具页；`McpCheck` 结果 | 逐项修正；重新健康检查；检查代理能力 `mcpHttp`/`mcpSse`/`mcpStdio` |
| 健康检查停在需登录或项目范围 | `McpCheck` 返回 `needs-sign-in` 或 `project-only` | 连接状态；当前项目是否被允许 | 完成登录；在允许的项目中打开会话；调整 `projects` |
| 健康检查失败 | 命令不存在、进程退出、超时、HTTP 错误、无法连接、缺少变量 | `McpCheck.error` 的 `reason`、`step`、`status`、`detail` | 修正命令或 URL；补齐输入；检查网络与变量 |
| 重复安装导致条目冲突 | 同名 `name` 已存在、同一 id 被手工再次导入 | 已安装列表中是否已有相同 id 或 name；项目配置中是否已有同名键 | 更新现有条目而不是新建；必要时改名 |
| 配置路径探测到错误文件 | 命中了应用级文件而不是目标 Harness 文件，或环境变量指向旧目录 | 发现页显示的实际路径；`agentId`、`app`、`project` 来源；`CLAUDE_CONFIG_DIR`/`CODEX_HOME` 等变量 | 修正环境变量；清理旧文件；用 `projects` 限定项目级配置 |
| 项目服务器未按预期生效 | 该 Harness 不持有项目配置，或项目声明被 `turnsOff` 关闭 | `FOLDER_HELD_HARNESSES` 是否包含该 Harness；`harnessProjectMcpPaths` 是否返回文件；`disabledMcpServers` | 对 `claude-code`/`codex` 使用其项目文件；其他 Harness 通过 Kettu 的服务器记录提供服务器 |
| 目录显示旧数据并带错误 | Registry 不可达、超时、响应异常 | 页面上的 `error` 与 `stale` 标记 | 网络恢复后手动刷新；`stale` 表示当前是超过 24 小时的保留副本 |
| 搜索没有结果或报错 | 查询过快触发限流、15 秒超时、响应过大 | `MarketSearch.error`；是否为精选匹配 | 等待 5 分钟缓存过期后重试；缩短查询；检查网络 |
| 条目在目录中消失 | Registry 已撤回、名称/版本不合法、非 HTTPS、非官方包源、无法运行 | 该 id 是否仍返回 `active`；规格是否满足约束 | 使用其他条目或手工配置；不要期待不受信地址被接受 |

### 契约—实现—测试对照

| 契约 | 实现 | 测试 |
|---|---|---|
| Bundle 清单解析、输入定义与安装形状 | `mcpb.ts` | `mcpb.test.ts` |
| OAuth 授权码、设备码、续期与 `refused` 重新授权 | `oauth.ts` | `oauth.test.ts` |
| 压缩包下载、大小上限与校验 | `tarball.ts` | `tarball.test.ts` |
| 工具列表合并、过滤与 `toolsOff` 行为 | `mcp-tools.ts` | `mcp-tools.test.ts` |
| 目录读取、一天缓存、离线回退与搜索限流 | `catalog.ts` | 当前目录未提供专用测试文件 |
| 六种布局的解析、项目级禁用项与导入记录 | `mcp-config.ts` | 当前目录未提供专用测试文件 |
| Harness 用户级/项目级路径与持有边界 | `mcp-config-paths.ts`、`host.ts` | 当前目录未提供专用测试文件 |
| JSONC/TOML 位置保留写入与重新解析校验 | `mcp-terminal-files.ts` | 当前目录未提供专用测试文件 |
| 终端/应用接管账本、备份、漂移与工具关闭 | `mcp-terminal.ts`、`mcp-terminal-apps.ts` | 当前目录未提供专用测试文件 |
| 本机配置只读扫描与错误分类 | `mcp-discovery.ts` | 当前目录未提供专用测试文件 |
| 粘贴草稿与空字符串密钥占位 | `mcp-paste.ts` | 当前目录未提供专用测试文件 |

**章节来源**
- [catalog.ts:1-413](file://src/agent-host/marketplace/catalog.ts#L1-L413)
- [mcp-config.ts:1-302](file://src/agent-host/marketplace/mcp-config.ts#L1-L302)
- [mcp-config-paths.ts:1-179](file://src/agent-host/marketplace/mcp-config-paths.ts#L1-L179)
- [mcp-terminal.ts:1-400](file://src/agent-host/marketplace/mcp-terminal.ts#L1-L400)
- [mcp-terminal-files.ts:1-270](file://src/agent-host/marketplace/mcp-terminal-files.ts#L1-L270)
- [mcpb.test.ts](file://src/agent-host/marketplace/mcpb.test.ts)
- [oauth.test.ts](file://src/agent-host/marketplace/oauth.test.ts)
- [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts)
- [mcp-tools.test.ts](file://src/agent-host/marketplace/mcp-tools.test.ts)

## 结论

Marketplace 的可靠性来自三个设计选择：

1. **目录与安装分离**：目录只负责「发现和校验」，安装结果才是本机可运行的记录；Registry 不可用时仍能用保留副本工作，并明确标注原因。
2. **信任边界明确**：只有精选条目可以指向固定的本地 HTTP 端点；其他条目必须是 HTTPS 远端或来自 npm/PyPI 的带版本包，且不接受需要用户在命令行输入的秘密。
3. **配置与密钥分离**：配置只保留必要的规格与变量引用，密钥进入 key store；写入时用 JSONC/TOML 的位置保留编辑，避免破坏注释、顺序和用户自定义字段。当前配置布局不包含 YAML，Harness 落点也只按六个 Harness 探测。

项目级配置的边界同样明确：只有 `claude-code` 与 `codex` 持有项目 MCP 配置，`harnessProjectMcpPaths` 只返回这两类文件；其他 Harness 的文件夹声明统一 `turnsOff: true`，不会与 Kettu 重复启动同一批服务器。

理解「安装 → 填密钥 → 连接 → 列工具」这条状态链，以及每一步的返回结构与失败点，就能快速定位大多数问题：是目录没有拿到条目、规格被拒绝、输入缺失、授权未完成，还是工具被范围或过滤规则挡在会话之外。