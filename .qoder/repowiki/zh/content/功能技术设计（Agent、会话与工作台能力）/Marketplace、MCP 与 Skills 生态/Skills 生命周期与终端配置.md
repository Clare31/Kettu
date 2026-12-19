# Skills 生命周期与终端配置

<cite>
**本文引用的文件**
- [frontmatter.ts](file://src/agent-host/marketplace/frontmatter.ts)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skills.ts](file://src/agent-host/marketplace/skills.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skill-terminal.ts（共享层）](file://src/shared/skill-terminal.ts)
- [marketplace.ts（共享契约）](file://src/shared/marketplace.ts)
- [bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [guide.ts](file://src/agent-host/guide/guide.ts)
- [skill-files.ts](file://src/agent-host/guide/skill-files.ts)
- [localized-error.ts](file://src/agent-host/localized-error.ts)
- [host.ts](file://src/agent-host/host.ts)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [local-skill-dialog.tsx](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx)
- [marketplace.ts（渲染状态）](file://src/renderer/src/stores/marketplace.ts)
- [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts)
</cite>

## 目录
1. [引言：Skills、MCP 与插件的边界](#引言skillsmcp-与插件的边界)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排障指南](#排障指南)
9. [结论](#结论)
10. [附录：安装、会话可见与更新示例](#附录安装会话可见与更新示例)

## 引言：Skills、MCP 与插件的边界

Kettu 中的「技能」是一个**提示词与资源包**：目录里有一个 `SKILL.md`，其余是可选的参考资料、模板或脚本等资源。技能本身**不启动、也不执行任何外部进程**，它只是被 Agent 读入上下文或文件系统的一段说明与素材。如果技能目录里带有脚本，是否执行脚本取决于 Agent 自己的工具体系与技能的 `allowed-tools` 声明，而不是由 Kettu 的技能模块代劳。

三类扩展的职责由此清晰分开：

| 扩展类型 | 本质 | 由谁提供能力 | 是否执行进程 | 在本仓库中的落点 |
| --- | --- | --- | --- | --- |
| 技能 | `SKILL.md` 提示词 + 资源文件 | Agent 读取文件并把内容放进上下文 | 否 | `src/agent-host/marketplace/skills.ts`、`skill-catalog.ts`、`frontmatter.ts` |
| MCP 服务器 | 一组可调用工具 | 独立进程或桥接通过 MCP 协议暴露工具 | 是（服务器进程） | `src/agent-host/marketplace/mcp-tools.ts` 等 MCP 相关模块 |
| 插件 | 受 API 约束的代码 | 在 QuickJS 沙箱中运行，调用插件 API | 是（沙箱内） | `src/plugin-host`、`packages/plugin-api` |

插件可以通过宿主接口把它携带的技能文件写入 Kettu 的托管技能库（`keepFiles` 的注释即「a skill a plugin brings」），但写入后它仍然只是一个静态文件包，边界不变。

所有技能目录、仓库副本、安装记录与终端同步账本都保存在**本地磁盘**（工作区根目录或用户数据目录）。除按需访问 GitHub 公共仓库外，不存在 Kettu 侧的远端技能服务。技能产出的研究摘要、大盘复盘等内容仅供研究参考，**不构成投资建议**。

> 终端配置的边界：`skill-terminal.ts` 不生成或执行 shell 安装命令，也不回显 stdout/stderr/退出码。它把托管库中已启用的技能以**受管目录软链**同步到受支持的终端 CLI 技能目录，并用账本记录归属；关闭开关时只移除 Kettu 创建的链接。

## 项目结构

技能相关代码分布在四个进程层，各自职责如下：

```mermaid
graph TB
    subgraph Renderer["渲染进程"]
        Discover["发现页 skills.tsx"]
        Library["已安装与终端同步 skills-library.tsx"]
        LocalDialog["本地导入 local-skill-dialog.tsx"]
        Store["状态 marketplace.ts"]
    end
    subgraph Host["Agent 宿主进程"]
        Service["MarketSkillsService"]
        Catalog["skill-catalog.ts"]
        Frontmatter["frontmatter.ts"]
        SkillTools["skill-tools.ts"]
        Terminal["SkillTerminalService"]
        Tar["tarball.ts"]
        Guide["guide/guide.ts 与 skill-files.ts"]
    end
    subgraph Disk["本地磁盘"]
        StoreDir["marketplace/skills"]
        RepoCopy["marketplace/catalog"]
        CatalogState["state/market-skills.json"]
        TerminalState["state/skill-terminal.json"]
        KettuSkills["marketplace/kettu-skills"]
        ClaudePlugins["marketplace/claude"]
    end
    subgraph Agents["Agent 进程"]
        Claude["Claude Code 读取插件"]
        CodexPi["Codex 与 Pi 读取技能目录"]
        Other["其余 Harness 通过 Kettu 技能工具读取"]
    end
    subgraph ExternalDirs["终端 CLI 技能目录"]
        ClaudeDir["Claude Code skills 目录"]
        CodexDir["~/.agents/skills"]
        PiDir["Pi skills 目录"]
    end
    Discover --> Store
    Library --> Store
    LocalDialog --> Store
    Store --> Service
    Service --> Catalog
    Catalog --> Frontmatter
    Catalog --> Tar
    Service --> Tar
    Service --> CatalogState
    Service --> StoreDir
    Catalog --> RepoCopy
    Service --> KettuSkills
    Service --> ClaudePlugins
    Service --> SkillTools
    Service --> Guide
    Terminal --> Service
    Terminal --> TerminalState
    Terminal --> ClaudeDir
    Terminal --> CodexDir
    Terminal --> PiDir
    Service --> Claude
    Service --> CodexPi
    Other -.-> SkillTools
    Claude -.-> MCP["MCP 服务器提供工具"]
    Other -.-> MCP
    Plugins["插件运行在 QuickJS 沙箱"] -.-> Service
```

**图表来源**
- [skills.ts:376-435](file://src/agent-host/marketplace/skills.ts#L376-L435)
- [skills.ts:819-909](file://src/agent-host/marketplace/skills.ts#L819-L909)
- [skills.ts:963-1086](file://src/agent-host/marketplace/skills.ts#L963-L1086)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [host.ts:1476-1504](file://src/agent-host/host.ts#L1476-L1504)

模块与目录的对应关系：

| 层 | 路径 | 职责 |
| --- | --- | --- |
| 共享契约 | `@shared/marketplace`（`SKILL_NAME`、`MARKET_KEPT_MS`、`MarketSkill`、`SkillUpdateInfo` 等） | 主进程与渲染进程共用的类型、名称规则与保鲜窗口常量 |
| 共享契约 | `@shared/skill-terminal`（本仓库 `src/shared/skill-terminal.ts`） | 终端技能目录同步状态行 `SkillTerminalRow` |
| 共享契约 | `@shared/kettu-builtin`（`BUILTIN_SKILL_GROUP`） | 内置技能与分组映射 |
| 宿主服务 | `src/agent-host/marketplace/` | 目录发现、安装、同步、会话下发、技能工具、终端目录同步 |
| 宿主内置技能 | `src/agent-host/guide/` | Kettu 自有内置技能的清单、分组开关与文件生成 |
| 渲染界面 | `src/renderer/src/features/marketplace/` | 发现页、已安装库、终端同步行、本地导入对话框 |
| 渲染状态 | `src/renderer/src/stores/marketplace.ts` | 技能列表、更新状态、终端同步状态与 IPC 调用 |

**章节来源**
- [skills.ts:1-119](file://src/agent-host/marketplace/skills.ts#L1-L119)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skill-terminal.ts（共享层）:4-17](file://src/shared/skill-terminal.ts#L4-L17)

## 核心组件

### 组件职责一览

| 组件 | 关键导出 | 作用 |
| --- | --- | --- |
| `frontmatter.ts` | `frontmatter`、`frontmatterLists` | 解析 `SKILL.md` 顶部 YAML frontmatter 的顶层标量与列表 |
| `skill-catalog.ts` | `SKILL_REPOSITORIES`、`repositorySkills`、`repositoryUrl`、`inferSkillCategory` | 定义精选仓库、把仓库归档变成技能条目、推断场景分类 |
| `tarball.ts` | `readTarball`、`downloadTarball`、`folderFiles`、`branchHead`、`githubSource`、`tarballUrl` | 归档下载与解包、目录读取、分支头查询、GitHub 地址识别 |
| `skills.ts` | `MarketSkillsService`、`skillFolder`、`prunable`、`skillFor` | 目录刷新、安装、同步、更新检测、会话下发、内置技能查询与文件读取 |
| `skill-tools.ts` | `skillRoute`、`takesSkills`、`SessionSkill`、`SkillTools` | 决定 Agent 是「自己读目录」还是「通过 Kettu 技能工具读」，并提供 `list_skills`、`read_skill` |
| `skill-terminal.ts` | `SkillTerminalService`、`skillTerminalDirFor`、`skillTerminalLedgerFile` | 把已启用技能以受管软链同步到终端 CLI 技能目录，并维护账本 |
| `shared/skill-terminal.ts` | `SkillTerminalRow` | 单个 Agent 的终端技能目录同步状态 |
| `guide/skill-files.ts` | `kettuSkillRoot`、`kettuSkillDirs`、`writeKettuSkills` | 生成 Kettu 内置技能文件树 |
| `guide/guide.ts` | `allKettuSkills`、`isSkillDisabledByGroup` | 依据功能开关列出内置技能并判断分组禁用 |

**章节来源**
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skills.ts:193-260](file://src/agent-host/marketplace/skills.ts#L193-L260)

### 技能目录结构

一个技能对应一个目录，最低要求是其中的 `SKILL.md`：

```
my-skill/
├── SKILL.md            # 必需：frontmatter + 提示词正文
├── references/         # 可选：参考资料
├── templates/          # 可选：模板
└── scripts/            # 可选：资源文件（由 Agent 工具决定是否运行）
```

约束来自 `skill-catalog.ts` 与 `skills.ts`：

- `SKILL_FILE = 'SKILL.md'`，所有发现逻辑都以这个文件名为锚点。
- 技能目录可以是归档里的任意层级：`listedSkillDirs` 会收集「列出的根目录之下任意深度」的 `SKILL.md`，并把「技能目录里再出现的 `SKILL.md`」视为外层技能的普通文件，而不是新技能。
- 以点开头的目录属于仓库自己，永不被读取；`read` 模式中的 `*` 表示单个目录名内的任意片段，空字符串表示仓库根。
- 本地目录读取时，`readFolder` 遇到符号链接会直接报错，避免通过链接把目录外文件带进托管库。

**章节来源**
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skills.ts:222-235](file://src/agent-host/marketplace/skills.ts#L222-L235)
- [skills.ts:1503-1538](file://src/agent-host/marketplace/skills.ts#L1503-L1538)

## 架构概览

下面的时序图展示一次会话启动时技能如何从磁盘到达 Agent，是理解「安装之后为什么能看到」的关键路径。

```mermaid
sequenceDiagram
    participant Session as "会话启动"
    participant Svc as "MarketSkillsService"
    participant Disk as "托管技能目录"
    participant Plugin as "Claude Code 插件目录"
    participant Agent as "Agent 进程"

    Session->>Svc: "sessionOptions(agentId, kettu, step)"
    Svc->>Svc: "等待进行中的 sync 完成"
    alt "Codex 或 Pi"
        Svc->>Disk: "收集 Kettu 技能根、已启用技能根与步骤点名技能"
        Svc-->>Session: "skillRoots"
    else "Claude Code"
        Svc->>Plugin: "必要时写入 plugin.json 与 skills 符号链接"
        Svc-->>Session: "localPlugins"
    else "其余 Harness"
        Svc-->>Session: "空对象，不下发技能目录"
        Note over Session,Agent: "若 Kettu 服务开启，Agent 用 Kettu 的 list_skills / read_skill"
    end
    Session->>Agent: "以目录或插件启动"
    Agent->>Disk: "读取 SKILL.md 与资源文件"
```

**图表来源**
- [skills.ts:880-909](file://src/agent-host/marketplace/skills.ts#L880-L909)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [host.ts:2362-2374](file://src/agent-host/host.ts#L2362-L2374)

设计要点：

1. **路由由 `skillRoute` 决定**：`FOLDER_HARNESSES` 只包含 `claude-code`、`codex`、`pi`，它们自己扫描或加载技能目录；其余 Harness 返回 `'tools'`，依靠 Kettu MCP 服务提供的 `list_skills`/`read_skill` 读取技能。
2. **Claude Code 走插件通道**：技能被软链进 `.claude-plugin/plugin.json` 描述的插件，因此技能名天然成为会话里的斜杠命令。
3. **其余 Harness 不再注入配置环境变量**：OpenCode 等 Harness 没有 `OPENCODE_CONFIG_CONTENT` 技能注入，也没有技能目录分支；它们只在 Kettu 服务开启时通过技能工具获得技能。
4. **内置技能是同一管线的特例**：`guide/skill-files.ts` 生成 `marketplace/kettu-skills`，再按 Harness 类型以目录或插件链接方式下发；内置技能随版本重写，不经过市场安装。

**章节来源**
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skills.ts:819-909](file://src/agent-host/marketplace/skills.ts#L819-L909)
- [host.ts:2343-2374](file://src/agent-host/host.ts#L2343-L2374)

## 详细组件分析

### 一、格式与解析：`frontmatter.ts`

`SKILL.md` 的顶部 frontmatter 由 `frontmatter.ts` 以**手写的轻量 YAML 子集**解析，只关心「列表页需要什么」，因此刻意不实现完整 YAML。

#### 解析流程

```mermaid
flowchart TD
    Start["输入 SKILL.md 文本"] --> Bom["去除 BOM 并按行切分"]
    Bom --> First{"首行是否为 ---"}
    First -->|否| Empty["返回空记录"]
    First -->|是| Close["查找闭合行 --- 或 ..."]
    Close -->|未找到| Empty
    Close -->|找到| Body["截取 frontmatter 主体"]
    Body --> Key["逐行匹配顶层键"]
    Key --> More["收集缩进行、空行与列表项"]
    More --> Kind{"值的形态"}
    Kind -->|块标量 | 或 >| Block["按字面或折叠规则拼接"]
    Kind -->|引号| Quote["解析单引号或双引号转义"]
    Kind -->|嵌套映射或列表| Skip["跳过该键"]
    Kind -->|普通标量| Join["按 YAML 折叠规则拼接"]
    Block --> Out["输出键值"]
    Quote --> Out
    Join --> Out
    Skip --> Out
    Out --> End["返回顶层标量与顶层列表"]
```

**图表来源**
- [frontmatter.ts:5-128](file://src/agent-host/marketplace/frontmatter.ts#L5-L128)

#### 支持的字段形态

| 形态 | 示例写法 | 解析结果 |
| --- | --- | --- |
| 普通标量 | `name: my-skill` | 原样字符串，行内 ` #` 之后视为注释 |
| 单引号 | `name: 'my skill'` | 去引号，`''` 还原为单引号 |
| 双引号 | `description: "a\nb"` | 支持 `\n`、`\t` 转义 |
| 多行普通标量 | 值后继续缩进书写 | 行间断行折叠为空格 |
| 折叠块 `>` | `description: >` 后缩进文本 | 换行折叠，空行保留为换行 |
| 字面块 `|` | `description: |` 后缩进文本 | 保留每个换行 |
| 块列表 | `allowed-tools:` 后接 `- item` | 返回字符串数组 |
| 流列表 | `allowed-tools: [a, b]` | 逗号切分并去引号 |
| 嵌套映射 | `metadata:` 下再缩进键值 | 该键被忽略，不参与列表展示 |

解析器的健壮性约定：

- **无 frontmatter / 未闭合**：`entries` 返回空数组，所有字段为空，后续 `skillFields` 会用目录名兜底并对「名称为空或非法」报错。
- **键名限制**：只识别 `[A-Za-z0-9_-]+:` 形式的顶层键，带引号或特殊字符的键不会命中。
- **未知字段**：被自然忽略，不会报错，便于不同 Agent 的扩展字段共存。
- **未闭合引号**：`quoted` 返回 `null`，该字段被视为缺失，而不是抛出异常。
- **嵌套映射/列表作为标量值**：返回 `null`，避免把结构误当成名称或描述。

#### 名称、描述、工具、许可与分类

`skill-catalog.ts` 在 frontmatter 之上实现了技能「元数据契约」：

| 契约 | 实现要点 | 失败处理 |
| --- | --- | --- |
| 名称 | 取 `name`，缺失时用目录名或仓库名兜底；必须匹配 `SKILL_NAME`（定义在 `@shared/marketplace`） | 抛出本地化错误 `marketSkills.badName` |
| 描述 | 取 `description`，连续空白压缩为单空格；必填 | 为空时报 `marketSkills.noDescription`；超过 1024 字符截断 |
| 允许工具 | 取 `allowed-tools`，支持 YAML 列表或单行逗号/空格切分；括号内空格不切分 | 空项丢弃；单项超过 200 字符丢弃；去重；最多 64 项 |
| 许可 | 先看 `SKILL.md` 的 `license`；若它指向技能目录内的许可文件，则读取该文件 | 许可证文本前 4096 字节识别 SPDX（MIT、Apache-2.0、BSD、ISC、MPL-2.0、CC-BY 等）；无法识别时退回文件名 |
| 分类 | `inferSkillCategory(name, description, 仓库默认分类)` | 命中关键词返回对应场景，否则用仓库默认分类 |

`inferSkillCategory` 的判定顺序为：文档 → 安全 → 设计 → 前端 → 云 → 后端 → 研究 → 自动化 → 兜底分类。这样即使一个综合仓库包含多种技能，也能按场景分流，而不是全部塞进同一分类。

`SKILL_MD_BYTES = 256 * 1024`：仓库发现、读取与技能工具都只读取 `SKILL.md` 的前 256 KiB，避免超大文件拖垮解析与传输。

**章节来源**
- [frontmatter.ts:5-128](file://src/agent-host/marketplace/frontmatter.ts#L5-L128)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [marketplace.ts（共享契约）:265-310](file://src/shared/marketplace.ts#L265-L310)

### 二、精选仓库目录：`skill-catalog.ts`

#### 仓库描述与常量

`SKILL_REPOSITORIES` 是应用内置的精选仓库清单。每个仓库用 `SkillRepositorySpec` 描述：

| 字段 | 含义 |
| --- | --- |
| `owner` / `repo` / `branch` | GitHub 仓库坐标，内置清单统一使用 `main` 分支 |
| `publisher` | 展示用发布者名称 |
| `trust` | `official`、`verified`、`community` 三档信任级别 |
| `category` | 该仓库技能的默认场景分类 |
| `read` | 需要扫描的文件夹模式，`*` 表示单个目录名内的任意片段，空字符串表示仓库根 |
| `skip` | 在这些目录下要排除的文件夹模式 |
| `license` | 仓库没有许可文件时的声明值 |

内置清单覆盖文档、开发、前端、安全、设计、云、后端等场景，并按仓库特性配置了排除项，例如排除进行中的草稿目录、排除受第三方条款约束的子目录。清单中的注释也说明了信任标记的统一策略：官方品牌统一为 `official`。

配套导出：

- `repositoryId(spec)`：`<owner>/<repo>`。
- `repositoryUrl(spec)`：`https://github.com/<owner>/<repo>`。
- `SKILL_FILE = 'SKILL.md'`、`SKILL_MD_BYTES = 256 * 1024`（256 KiB）。

#### `repositorySkills` 的发现逻辑

```mermaid
flowchart TD
    T["仓库归档 Tarball"] --> Dirs["listedSkillDirs：收集声明目录下的 SKILL.md 所在目录"]
    Dirs --> Glob["按 read 与 skip 模式过滤"]
    Glob --> Dot["排除声明目录之下的点开头目录"]
    Dot --> Outer["剔除嵌套在其它技能目录内的 SKILL.md"]
    Outer --> Loop["逐个目录处理"]
    Loop --> Files["folderFiles：按文件数与字节上限读取目录"]
    Files --> Md["SKILL.md 只取前 256 KiB"]
    Md --> Fields["skillFields：解析名称与描述"]
    Fields --> Dup{"名称重复"}
    Dup -->|是| Left["记入 left 列表，附原因"]
    Dup -->|否| Entry["生成 CatalogEntry：名称 描述 路径 许可 允许工具"]
    Entry --> Out["repositorySkills 返回 skills 与 left"]
    Left --> Out
```

**图表来源**
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)

要点：

- 同一仓库中两个技能若解析出**相同名称**，第二个会被拒绝并记录原因，避免会话内名称歧义。
- `left` 列表把「为什么不是技能」如实带回界面，而不是静默丢弃。
- 许可解析分三层：`SKILL.md` 声明 → 技能目录内许可文件 → 仓库许可文件或清单声明。

**章节来源**
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skills.ts:755-798](file://src/agent-host/marketplace/skills.ts#L755-L798)

### 三、安装与作用域：`skills.ts`

`skills.ts` 是技能生命周期的核心，围绕一个内存状态 + 磁盘布局的 `MarketSkillsService` 展开。

#### 磁盘布局与状态文件

| 路径 | 内容 | 说明 |
| --- | --- | --- |
| `<用户数据目录>/marketplace/skills/<slug-hash>/<技能名>/` | 托管技能文件 | 一个 id 对应一个上层文件夹，内部再放技能目录 |
| `<用户数据目录>/marketplace/catalog/<owner>-<repo>/<dir>/` | 仓库归档解包副本 | 用于目录浏览与安装来源 |
| `<用户数据目录>/marketplace/kettu-skills/` | Kettu 内置技能 | 由 `guide/skill-files.ts` 生成 |
| `<用户数据目录>/marketplace/claude/` | Claude Code 插件 | 每个 Agent 一份，另有 `-kettu` 与步骤插件 |
| `<用户数据目录>/state/market-skills.json` | 目录状态 | `version: 2`，记录每个仓库的副本信息 |
| `<用户数据目录>/state/skill-terminal.json` | 终端同步账本 | `version: 1`，记录每个 Agent 的开关、目录、受管链接与开启时间 |

`skillFolder(id)` 生成稳定且可读的文件夹名：id 转小写、非字母数字折叠为连字符、截断 48 字符，再拼 12 位 SHA-256 前缀。这样即使两个 id 可读部分相同，也不会碰撞。

状态文件由 `JsonFile` 管理：

- `SkillsCatalogFile` 的 `repositories` 以 `<owner>/<repo>` 为键，值包含 `fetchedAt`、`commit`、`etag`、`dir`、`skills`。
- 版本 1 迁移把旧版「只有 Anthropic 一个仓库、没有许可与工具」的数据包装为新结构，并把旧技能路径补成 `skills/<name>`。
- `parseSkillsCatalogFile` 对每条技能逐项校验：名称要符合 `SKILL_NAME`，路径与许可长度受限，允许工具必须是短字符串数组；不合法的条目被丢弃，而不是让整个文件失败。

#### 目录刷新与每日复核

`skills(refresh, cached)` 会并行处理所有仓库和 Agent 自有技能：

1. 每个仓库通过 `readRepository` 读取；`MARKET_KEPT_MS.skills` 为 24 小时，源码注释说明「每个仓库每天再读一次」。
2. 副本的 `etag`/`commit` 用于避免重复下载；失败原因记录在 `failures` 映射中，并以 `repository.error` 返回。
3. `cached` 模式不发起网络请求，直接使用现有副本，并在结果里标注 `stale`。
4. 同时汇总内置技能 `builtIn`，每项带 `enabled`、可选 `group` 与 `disabledByGroup`。

`repositoryOf` 组装仓库展示信息（`id`、`publisher`、`trust`、`category`、`url`、`read`、`error`、`stale`）；`catalogOf` 把副本中的条目转成目录项，id 形如 `<owner>/<repo>:<技能名>`，`version` 取副本提交号，分类走 `inferSkillCategory`。

#### 安装来源与冲突处理

`add(source)` 按来源分派：

| 来源 | 行为 |
| --- | --- |
| `catalog` | 确认仓库与技能在目录中，然后复制该技能文件 |
| `github` | 从 GitHub 文件夹地址下载并读取 |
| `folder` | 从本地目录读取 |
| `kettu` | 直接拒绝，内置技能不走市场安装 |

本地导入的完整链路：

```mermaid
flowchart TD
    A["用户选择本地文件夹"] --> B["resolveSkillFolder：校验目录或 SKILL.md 文件"]
    B --> C["readFolder：递归读取文件并拒绝符号链接"]
    C --> D{"存在 SKILL.md"}
    D -->|否| E["报错 folderNoSkillFile"]
    D -->|是| F["解析名称 描述 许可 允许工具"]
    F --> G["previewLocalSkill：与已安装技能按名称比对"]
    G --> H{"同名冲突"}
    H -->|否| I["importExternalSkill 直接导入"]
    H -->|是| J{"冲突策略"}
    J -->|check| K["返回 conflict，附双方 SKILL.md，不落盘"]
    J -->|replace| L["复用现有 id 覆盖文件，来源改为 local"]
    J -->|rename| M["使用新名或自动唯一名，并改写 SKILL.md 的 name"]
    L --> N["keep 原子写入托管库"]
    M --> N
    I --> N
```

**图表来源**
- [skills.ts:502-583](file://src/agent-host/marketplace/skills.ts#L502-L583)
- [skills.ts:585-670](file://src/agent-host/marketplace/skills.ts#L585-L670)
- [skills.ts:1185-1202](file://src/agent-host/marketplace/skills.ts#L1185-L1202)

关键细节：

- **预检不落盘**：`previewLocalSkill` 返回完整预览（路径、名称、描述、许可、允许工具、`SKILL.md` 正文、文件清单、冲突信息），供界面确认后再导入。
- **冲突策略**：`ExternalSkillConflictStrategy` 取值为 `check`、`replace`、`rename`，默认 `check`。
- **改名语义**：`rename` 不仅改变设置里的名称，还会改写 `SKILL.md` 的 `name` 字段，保证文件与列表一致；未提供 `newName` 时用 `uniqueSkillName` 生成唯一名。
- **新技能 id**：本地导入使用 `local:<UUID>`，来源标记 `local`、`origin` 指向原目录、`version` 为 `null`、默认启用并作用于全部 Agent。
- **覆盖语义**：`replace` 保留原 id，只替换文件与元数据，避免历史引用失效。
- **路径安全**：`resolveSkillFolder` 用 `stat` 校验路径，接受目录或直接指向 `SKILL.md` 的文件；`readFolder` 遇到符号链接直接拒绝，并对文件数量（1000）与总字节（50 MB）设上限；`readSkillTree` 跳过符号链接并限制最多 500 个文件。
- **原子写入**：`keep` 先写入 `.partial-` 临时目录，再删除旧目录并 `rename` 到目标目录；失败时清理临时目录。若同名技能属于另一个 id，则抛出 `marketSkills.nameTaken`，不覆盖。

#### 更新检测

`checkSkillUpdates(ids)` 对每个已安装技能生成 `SkillUpdateInfo`：

| 来源 | 比对方式 |
| --- | --- |
| `catalog` | 找到对应仓库，取当前技能版本（副本提交号）与分支头提交比对 |
| `github` | 用 `githubSource` 解析 `origin` 的 owner/repo/ref，再查分支头 |
| `local`、`kettu`、`plugin` 等其它 | 不检查，`latest` 为 `null`、`hasUpdate` 为 `false` |

同一仓库只请求一次分支头，通过 `repoHeads` 缓存 Promise，避免触发 GitHub 限流。返回结构 `SkillUpdatesResult` 是「技能 id → 更新信息」的映射，每项包含 `id`、`current`、`latest`、`hasUpdate`，查询失败时附带 `error`。

#### 重读与落盘

- `reloadSkill(id)`：`source === 'local'` 且 `origin` 仍是目录时，从原目录重新读取；否则从托管目录读取；随后 `keep` 重写并返回最新名称与描述。名称变化会导致托管目录内的技能子目录使用新名称。
- `keepFiles(id, name, files)`：供插件等外部来源写入，先校验元数据再落盘，名称冲突会被拒绝。

#### 作用域：全局托管库与会话级差异

`SkillsDeps` 中**没有工作区路径**，所有服务目录都由 `userDataPath` 派生，这意味着 Kettu 侧只维护一个**全局托管技能库**。项目相关差异通过以下途径体现：

| 作用域 | 存放位置 / 来源 | 可见范围 | 是否可写 |
| --- | --- | --- | --- |
| 全局托管库 | 用户数据目录 `marketplace/skills` | 所有会话，按技能的 `agents` 过滤 | 是 |
| 精选仓库副本 | 用户数据目录 `marketplace/catalog` | 目录浏览与安装来源 | 只读，按需重新下载 |
| Agent 自有技能 | `configFolder(agentId)` 或 `codexSkills` 返回的列表 | 该 Agent 自己的会话 | **只读**，Kettu 不写回 |
| 外部 Agent 目录 | 导入时的 `origin`，可以是项目目录或 `~/.claude/skills` 等 | 导入后进入全局库 | 源目录只读，复制后由 Kettu 管理 |
| 会话级点名 | `step` 名单（工作流步骤） | 仅该次会话 | 不复制，只在启动参数里追加 |
| 终端 CLI 技能目录 | `skillTerminalDirFor`（Claude Code、Codex、Pi） | 该终端 CLI 自己的会话 | 只写 Kettu 创建的软链 |

因此，一个放在项目目录里的技能需要经过「本地导入」复制进托管库才能稳定出现在所有会话；若只想对某个工作流步骤生效，则用 `step` 点名，不必改动全局启用状态。

#### 会话下发

`sessionSkills(agentId, step)` 与 `sessionOptions(agentId, kettu, step)`：

- `skillRoute(agentId) === 'folder'` 时 `sessionSkills` 返回 `null`，由 Agent 自己读目录。
- 否则返回 `SessionSkill[]`，每项包含 `name`、`description`、`dir`。
- `sessionOptions` 先等待进行中的 `sync`，确保刚启动后的第一批会话能拿到新写入的目录。
- Codex 与 Pi：返回 `skillRoots`，顺序为「内置技能根（当 `kettu` 为真）→ 该 Agent 的托管技能根 → 步骤点名技能根」。
- Claude Code：保证插件已写入；若步骤点名了额外技能，则生成步骤专用插件（目录名由 `kettu` 标志与技能 id 排序后哈希得出，便于同步骤会话复用）；否则返回普通插件或内置技能插件。
- 其他 Harness：返回空对象，不下发技能目录；若 Kettu 服务开启，会话通过技能工具读取技能。
- `takesSkills(agentId, kettuOn)` 明确表达：文件夹路由的 Agent 总能拿到技能；工具路由的 Agent 只有在 Kettu 服务开启时才拿得到。

`stepSkills` 只挑选「已启用、名称或 id 命中、当前 Agent 本来拿不到、且已落盘」的技能，因此步骤点名不会重复下发。

#### 同步与清理

`sync()` 串行执行（`queued` 保证同一时间只有一个同步）：

1. 写入内置技能（失败只记警告）。
2. 读取托管目录，按 `prunable` 清理「设置里已无对应技能且修改时间超过 `PRUNE_GRACE_MS`（10 分钟）」的文件夹。宽限期是为了避免「文件已复制、设置尚未写入」的窗口误删。
3. 重算 `present`：只保留设置中仍存在且不是 `.partial-` 前缀的目录。
4. 为每个 Claude Code Agent 重写插件。

Claude Code 插件写入细节：

- 清单固定为 `{ name: 'kettu', description: "Kettu's skills", version: '1.0.0' }`。
- `skills/` 下每个技能一个符号链接，Windows 使用 `junction`，其它平台使用目录符号链接。
- 已存在且目标一致的链接会被复用，避免每次同步都删除重建；名称冲突时 `linkNames` 从 2 开始编号。
- 没有任何技能时删除插件目录并清空内存映射。

**章节来源**
- [skills.ts:193-260](file://src/agent-host/marketplace/skills.ts#L193-L260)
- [skills.ts:376-435](file://src/agent-host/marketplace/skills.ts#L376-L435)
- [skills.ts:502-798](file://src/agent-host/marketplace/skills.ts#L502-L798)
- [skills.ts:819-1086](file://src/agent-host/marketplace/skills.ts#L819-L1086)
- [skills.ts:1185-1250](file://src/agent-host/marketplace/skills.ts#L1185-L1250)
- [skills.ts:1503-1578](file://src/agent-host/marketplace/skills.ts#L1503-L1578)

### 四、注入与调用：系统提示、斜杠命令与读取工具

#### 进入会话的方式

目标版本只有三种 Harness 通过文件夹加载技能：

| Harness | 路由 | 会话下发 | 名称如何出现 | 终端目录 |
| --- | --- | --- | --- | --- |
| Claude Code | `folder` | `localPlugins`，插件内 `skills/` 软链 | 技能成为插件的斜杠命令，名称即 frontmatter 的 `name` | `<configFolder>/skills` |
| Codex | `folder` | `skillRoots` | Agent 扫描目录，技能名取自 `SKILL.md` | `~/.agents/skills` |
| Pi | `folder` | `skillRoots` | Agent 扫描目录，技能名取自 `SKILL.md` | `<configFolder 或 ~/.pi/agent>/skills` |
| 其余 Harness（含 OpenCode） | `tools` | 空对象，不下发目录 | 没有技能文件夹路由，也没有斜杠命令；Kettu 服务开启时通过 `list_skills`/`read_skill` 读取 | 无 |

`skillRoute` 的判定点是 `FOLDER_HARNESSES = { 'claude-code', 'codex', 'pi' }`；`skillTerminalDirFor` 同样只对这三个 Harness 返回目录，其余返回 `null`。因此界面或配置说明不应再承诺 OpenCode 等 Harness 会读取技能目录。

`loadsSkills(agentId)` 直接返回 `skillRoute(agentId) === 'folder'`，宿主把它传给引导提示与 MCP 服务器构造逻辑（`guidePrompt`、`folderServers`、`servers`），使系统提示清楚区分「Agent 自己读目录」与「使用 Kettu 技能工具」。

内置 Kettu 技能通过 `BUILTIN_SKILL_GROUP` 与 `isSkillDisabledByGroup` 控制：

- `allKettuSkills(flags)` 给出当前功能开关下的技能清单。
- 每个技能带分组；分组被禁用时 `disabledByGroup` 为真，`enabled` 为假。
- 单项禁用记录在 `disabledSkills` 中，与分组禁用共同决定 `enabled`。
- 被禁用的技能不会出现在列表的启用项中；但设置记录与内置技能文件仍在，开回来即可恢复。内置技能文件由 `writeKettuSkills` 随版本重写，不是市场安装的副本。

#### Kettu 技能工具

`skill-tools.ts` 为「不加载技能文件夹」的会话提供两个 MCP 工具：

| 工具 | 作用 | 关键约束 |
| --- | --- | --- |
| `list_skills` | 列出会话获得的技能名称与描述 | 无参数；空会话返回「没有安装技能」 |
| `read_skill` | 返回指定技能的 `SKILL.md` 与技能文件夹绝对路径 | 名称必须来自会话清单；文件夹来自会话清单而不是 Agent 传入；用 `lstat` 确认为文件；超过 256 KiB 时拒绝返回 |

`SkillTools.call` 的安全点：

- `skills === null` 表示该会话自己加载技能，工具直接拒绝。
- `read_skill` 校验 `SKILL_NAME.test(skill.name)` 且 `path.basename(skill.dir) === skill.name`，避免名称与目录不一致。
- `lstat` 防止链接指向技能目录之外的文件。
- 返回 `structuredContent`：`list_skills` 为 `{ skills: [{ name, description }] }`，`read_skill` 为 `{ name, folder, text }`。

`takesSkills(agentId, kettuOn)` 决定工具路由 Agent 是否能拿到技能：Kettu 服务关闭时，即使工具定义存在，会话也不会获得技能；宿主侧 `toolSkills` 在 `settings.mcp.kettu.off` 包含该 Agent 时返回 `null`。

#### 名称唯一性

- 同一仓库内解析出同名技能，后一个会被拒绝（`marketSkills.sameName`）。
- 托管库中同名但 id 不同的技能会被 `sameName` 检出；`keep` 抛出 `marketSkills.nameTaken`，本地导入时转为冲突处理。
- Claude Code 插件里若出现重名，`linkNames` 会生成 `name-2`、`name-3` 等链接名，保证文件系统层不覆盖。
- 终端目录同步按技能名建立链接；同一 Agent 的 `wanted` 映射遇到重名只保留第一个，避免链接互相覆盖。

#### 读取工具与返回结构

`skillFiles` 支持四类读取目标，按优先级依次尝试：

1. **内置技能**：按名称命中 `allKettuSkills`，返回 `SKILL.md` 与附加文件。
2. **本地路径或外部 Agent 目录**：`path` 或 `kind: 'local'`，经 `resolveSkillFolder` 与 `readSkillTree` 读取。
3. **已安装托管技能**：按 id 找到设置记录，读取托管目录。
4. **未安装但已缓存的目录技能**：按 `<owner>/<repo>:<name>` 解析并读取仓库副本。

返回结构：

| 类型 | 字段 | 说明 |
| --- | --- | --- |
| `SkillFilesResult` | `name`、`description`、`skillMd`、`files`、`truncated?` | `files` 为 `SkillFileEntry[]`，每项含 `path` 与 `size`（字节）；达到 500 个文件上限时 `truncated` 为真 |
| `LocalSkillPreview` | `path`、`name`、`description`、`license`、`allowedTools`、`skillMd`、`files`、`conflict` | `conflict` 为 `null` 或包含现有技能的 id、名称、来源、描述与 `SKILL.md` |
| `SessionSkill` | `name`、`description`、`dir` | 会话技能清单项，供技能工具使用 |
| `ExternalSkillImportResult` | `status: 'imported'` 或 `'conflict'`，以及 `skill`/`existing`/`incoming`/`replacedId` | 导入结果 |
| `SkillUpdatesResult` | `updates: Record<string, SkillUpdateInfo>` | 批量更新检测结果 |

**章节来源**
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skills.ts:437-500](file://src/agent-host/marketplace/skills.ts#L437-L500)
- [skills.ts:842-878](file://src/agent-host/marketplace/skills.ts#L842-L878)
- [host.ts:1769-1782](file://src/agent-host/host.ts#L1769-L1782)
- [host.ts:2209-2214](file://src/agent-host/host.ts#L2209-L2214)
- [host.ts:2362-2374](file://src/agent-host/host.ts#L2362-L2374)
- [marketplace.ts（共享契约）:382-455](file://src/shared/marketplace.ts#L382-L455)

### 五、终端配置：受管软链同步

技能终端模块负责把托管库中已启用的技能同步到终端 CLI 自己的技能目录，与 MCP 终端模块并列但独立。它**不生成安装命令，也不在项目目录执行命令**；所谓「终端配置」是本机目录级同步。

| 文件 | 角色 |
| --- | --- |
| `src/shared/skill-terminal.ts` | 定义跨进程共享的 `SkillTerminalRow`：Agent、目标目录、开关、已同步数量、冲突名、错误原因 |
| `src/agent-host/marketplace/skill-terminal.ts` | 按 Harness 推导终端技能目录、维护账本、创建/移除受管软链、保护用户原有目录 |

#### 目录推导与支持范围

`skillTerminalDirFor(agentId, home, configFolder)` 只处理三种 Harness：

| Harness | 目录 |
| --- | --- |
| `claude-code` | `configFolder ?? ~/.claude` 下的 `skills` |
| `codex` | `~/.agents/skills` |
| `pi` | `configFolder ?? ~/.pi/agent` 下的 `skills` |
| 其它 | `null`，`setEnabled` 记录错误「This agent does not use a local skills directory.」 |

这与 `FOLDER_HARNESSES` 完全一致：只有能读取技能文件夹的 Agent 才有终端技能目录可同步。OpenCode 等 Harness 没有目录分支，也不参与终端同步。

#### 账本

`skillTerminalLedgerFile` 把账本保存在 `<用户数据目录>/state/skill-terminal.json`，结构为：

```text
{
  version: 1,
  agents: {
    <agentId>: {
      on: boolean,
      dir: string,
      links: { <skillName>: <targetDir> },
      since: number
    }
  }
}
```

`parseLedger` 只接受合法布尔开关、字符串目录与非空且不含路径分隔符的链接名；`links` 只保留目标为字符串的项。账本读取失败时记录警告并使用空账本，不让整个服务启动失败。

#### 同步算法

`sync()`、`setEnabled()` 与 `rows()` 都经过 `serialize` 串行化，避免并发改写同一目录。核心协调逻辑 `reconcileAll` 分两步：

1. **预检技能目录**：只考虑 `on` 为真、名称安全、且托管目录真实存在的技能，建立 `skill.id → targetDir` 映射。
2. **收集需求**：对每个开启的 Agent，用 `skillFor(skill, agentId)` 过滤后得到 `name → targetDir`；同时按目录汇总 `wantedByDir`，以支持多个 Agent 共用同一目录（例如 Codex 与 Pi 都可能指向 `~/.agents/skills`）。
3. **清理**：遍历账本中的旧链接；若当前 Agent 仍需要且目标一致则保留；若同目录还有其他开启 Agent 需要同名链接，则只从当前 Agent 账本移除而不删除物理链接；否则经 `isOwnedSymlink` 确认归属后删除。
4. **补齐与更新**：为每个开启 Agent 创建父目录；逐项检查目标路径：
   - 不存在：创建软链；
   - 已存在且是 Kettu 拥有的软链、目标一致：复用并登记；
   - 已存在且是 Kettu 拥有的软链、目标不同：删除后重建；
   - 已存在但不是 Kettu 拥有的目录/文件/外部链接：**严格保护，不覆盖**，把技能名加入 `conflicts` 并跳过。
5. **记录结果**：每个 Agent 的 `links` 只保留本轮成功建立的链接；冲突与错误分别写入内存映射，`rows()` 转为 `SkillTerminalRow.conflicts` 与 `SkillTerminalRow.error`。

```mermaid
flowchart TD
    A["rows / setEnabled / sync"] --> B["serialize 串行执行"]
    B --> C["读取账本"]
    C --> D["预检已启用且目录存在的技能"]
    D --> E["按 Agent 与目录收集 wanted"]
    E --> F["清理不再需要的 Kettu 软链"]
    F --> G{"目标已存在"}
    G -->|否| H["创建软链：Windows junction，其它 dir"]
    G -->|是且属于 Kettu 且目标一致| I["复用并登记"]
    G -->|是且属于 Kettu 但目标不同| J["删除后重建"]
    G -->|是且不属于 Kettu| K["加入 conflicts，绝不覆盖"]
    H --> L["写入账本并广播状态"]
    I --> L
    J --> L
    K --> L
```

**图表来源**
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skill-terminal.ts（共享层）:4-17](file://src/shared/skill-terminal.ts#L4-L17)

#### 归属校验与安全边界

`isOwnedSymlink(linkPath, expectedTarget, storeRoot)` 的判定顺序：

1. `lstat` 必须是符号链接；
2. `readlink` 解析出的目标等于期望目标；
3. 目标位于托管库根目录之下；
4. 或用 `realpath` 解析后仍位于托管库根目录之下。

只有满足以上条件才允许删除或重建。这保证关闭开关、切换目标、清理旧链接时不会误删用户自己的技能目录。

同时，`ownSkillsOf` 会把托管库 `marketplace/skills` 与 `marketplace/kettu-skills` 下的路径视为受管目标，跳过这些软链，避免它们被「Found elsewhere」重复发现。`SkillTerminalService.isManagedPath` 也复用同一判定，供技能扫描排除受管链接。

#### 跨平台差异与失败处理

| 关注点 | 行为 |
| --- | --- |
| 链接类型 | Windows 使用 `junction`，macOS/Linux 使用目录符号链接 |
| 路径 | 目标目录由 `home` 与 `configFolder` 推导，使用平台路径拼接；账本保存解析后的绝对目录 |
| 权限 | 创建链接或写入目录可能因 EPERM/EACCES 失败；错误写入 `row.error`，界面显示原因 |
| 用户已有目录 | 一律视为冲突，不覆盖、不删除；用户可自行改名或移走后再次同步 |
| 共享目录 | 多个 Agent 指向同一目录时按目录汇总需求，关闭一个 Agent 不会删除另一个仍需要的链接 |
| 失败恢复 | 没有全局事务回滚；每个 Agent 只记录本轮成功建立的链接，失败项不登记，下一次 `sync` 会重试 |
| 超时 | 终端同步本身没有命令超时；仓库归档下载仍受 120 秒超时约束 |

终端模块与 MCP 终端模块的分工：

- 技能终端同步只处理 `marketplace/skills` 中的**已安装技能**，并按 `skillFor` 的启用与 Agent 分配过滤。
- MCP 终端模块处理 MCP 服务器的终端接管，不读取技能目录。
- 二者都通过设置与本地文件工作，不启动技能相关外部进程。

**章节来源**
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skill-terminal.ts（共享层）:4-17](file://src/shared/skill-terminal.ts#L4-L17)
- [skills.ts:1331-1385](file://src/agent-host/marketplace/skills.ts#L1331-L1385)
- [host.ts:1493-1504](file://src/agent-host/host.ts#L1493-L1504)

### 六、包与内置：`bundles.ts` 与技能安装的边界

在目标版本中，`bundles.ts` **不承载 Skills 的打包安装**，也不负责 Workflow/Agent 资源的共享打包。它实现的是 MCP 服务器资源包（`.mcpb`）的两阶段安装：

| 机制 | 说明 |
| --- | --- |
| `prepare` | 下载或读取压缩包，校验并解包到暂存目录，返回将运行的命令与需要填写的参数；不启动任何进程 |
| `commit` | 把暂存目录移动到按 listing 与版本命名的独立目录，并把 spec 交给设置保存 |
| 安装记录 | `<用户数据目录>/state/market-bundles.json` 记录每个服务器对应的 listing、版本、目录与参数值 |
| 清理 | 按设置中仍存在的服务器保留目录；已无服务器引用的记录与目录在宽限期后删除 |
| 来源标记 | 记录 `listingId` 与版本，供更新时填入同一组参数 |

技能侧的「包」是另一条更简单的路径：仓库归档、GitHub 文件夹或本地目录经 `tarball.ts`/`readFolder` 读取后，由 `keep` 直接写入托管库。技能的来源标记保存在 `MarketSkill` 的 `source`、`origin`、`version` 字段中：

| 字段 | 取值 |
| --- | --- |
| `source` | `catalog`、`github`、`local`、`kettu`、`plugin` |
| `origin` | 仓库 URL、GitHub 文件夹、原目录、listing 标识或插件名 |
| `version` | catalog/github 的提交号或 listing 版本；本地目录为 `null` |

因此，资源包只负责「把 MCP 服务器文件放到位并登记」，技能不经过该管线；技能的启用、作用 Agent、会话下发与终端同步仍由 `settings()`、`MarketSkillsService` 与 `SkillTerminalService` 决定。

**章节来源**
- [bundles.ts:1-120](file://src/agent-host/marketplace/bundles.ts#L1-L120)
- [bundles.ts:227-360](file://src/agent-host/marketplace/bundles.ts#L227-L360)
- [marketplace.ts（共享契约）:236-270](file://src/shared/marketplace.ts#L236-L270)
- [skills.ts:801-817](file://src/agent-host/marketplace/skills.ts#L801-L817)

### 七、界面交互

三个界面共享同一套宿主方法与渲染状态，状态来源清晰：

| 界面 | 数据来源 | 主要交互 |
| --- | --- | --- |
| `skills.tsx`（发现页） | `skills()` 与 `repository(id)` | 按信任级别与场景分类浏览仓库技能，查看名称冲突、允许工具与详情，发起安装（catalog / github） |
| `skills-library.tsx`（已安装与启停） | 设置中的技能列表 + `skills()` 的 `builtIn`/`own` + `skillUpdates` + `skillTerminal` | 启用/停用、按 Agent 分配、查看版本与更新标记、重读本地技能、查看文件、从「Found elsewhere」导入、开启/关闭终端目录同步 |
| `local-skill-dialog.tsx`（本地导入） | `previewLocalSkill()` | 展示名称、描述、许可、允许工具、文件清单与冲突对比，选择 `replace`/`rename` 后调用 `importExternalSkill()`；无冲突时走本地安装 |

界面与宿主之间的状态流转：

```mermaid
flowchart LR
    A["选择文件夹"] --> B["previewLocalSkill"]
    B --> C["对话框展示预览与冲突"]
    C --> D{"用户选择"}
    D -->|取消| E["关闭，不落盘"]
    D -->|覆盖| F["importExternalSkill replace"]
    D -->|改名| G["importExternalSkill rename"]
    D -->|确认导入| H["本地安装或默认导入"]
    F --> I["返回 imported 与技能记录"]
    G --> I
    H --> J["无冲突时 imported，有冲突时 conflict"]
    I --> K["列表刷新并触发 sync 与终端同步"]
```

终端同步状态在已安装库中以每个 Agent 一行展示：

- `row.on` 控制开关；
- `syncedCount` 显示已同步技能数量；
- `conflicts` 显示因用户已有同名目录而跳过的技能名；
- `error` 显示读写或创建链接失败的原因；
- 切换开关调用 `market.setSkillTerminal`，成功后重新读取技能列表与终端行。

渲染状态集中在 `useMarketplaceStore`：

- `loadSkills(refresh, cached)` 读取目录与内置技能；
- `checkSkillUpdates(ids)` 合并 `skillUpdates`；
- `loadSkillTerminal()` 读取 `SkillTerminalRow[]`；
- `setSkillTerminal(agentId, on)` 立即用返回的 rows 更新界面。

**图表来源**
- [skills.tsx:68-200](file://src/renderer/src/features/marketplace/skills.tsx#L68-L200)
- [skills-library.tsx:326-588](file://src/renderer/src/features/marketplace/skills-library.tsx#L326-L588)
- [local-skill-dialog.tsx:30-305](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx#L30-L305)
- [marketplace.ts（渲染状态）:289-310](file://src/renderer/src/stores/marketplace.ts#L289-L310)
- [marketplace.ts（渲染状态）:525-578](file://src/renderer/src/stores/marketplace.ts#L525-L578)

## 依赖分析

```mermaid
graph LR
    Skills["skills.ts"] --> Catalog["skill-catalog.ts"]
    Skills --> Frontmatter["frontmatter.ts"]
    Skills --> Tar["tarball.ts"]
    Skills --> Tools["skill-tools.ts"]
    Skills --> SkillFiles["guide/skill-files.ts"]
    Skills --> Guide["guide/guide.ts"]
    Skills --> Errors["localized-error.ts"]
    Catalog --> Frontmatter
    Catalog --> Tar
    Catalog --> Errors
    Terminal["skill-terminal.ts"] --> Skills
    Terminal --> SharedTerminal["shared/skill-terminal.ts"]
    Discover["skills.tsx"] --> Store["stores/marketplace.ts"]
    Library["skills-library.tsx"] --> Store
    LocalDialog["local-skill-dialog.tsx"] --> Store
    Store --> Skills
    Store --> Terminal
    Host["host.ts"] --> Skills
    Host --> Terminal
    Host --> Tools
    Bundles["bundles.ts"] --> Mcpb["mcpb.ts"]
    Bundles --> SharedMeta["@shared/local-metadata"]
```

**图表来源**
- [skills.ts:1-80](file://src/agent-host/marketplace/skills.ts#L1-L80)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [host.ts:1476-1504](file://src/agent-host/host.ts#L1476-L1504)
- [bundles.ts:1-30](file://src/agent-host/marketplace/bundles.ts#L1-L30)

依赖特征：

- **无环**：`frontmatter` 与 `tarball` 是叶子模块，`skill-catalog` 只依赖它们与错误模块，`skills` 在其上做编排。
- **共享层单点**：`@shared/marketplace` 是名称规则、状态结构与更新类型的唯一来源；`@shared/skill-terminal` 是终端同步状态行的唯一来源。
- **工具边界清楚**：`skill-tools.ts` 只负责「怎么让 Agent 读到技能」，MCP 工具本身由 Kettu 的 MCP 服务装配；两者不互相依赖。
- **终端同步依赖托管库**：`SkillTerminalService` 通过 `skillDir` 与 `storeRoot` 依赖 `MarketSkillsService`，但不反向修改技能设置。
- **错误本地化**：`LocalizedError` 与 `logText` 统一把错误转成可展示文本，`left` 列表与仓库错误都复用同一套转换。

## 性能考量

| 关注点 | 现有措施 | 影响 |
| --- | --- | --- |
| 仓库读取并发 | `skills()` 用 `Promise.all` 并行读取所有仓库 | 首屏等待取决于最慢的仓库，而非总和 |
| 重复请求 | `reading` 映射按仓库去重；`repoHeads` 按 `owner/repo@branch` 缓存 | 避免同一轮刷新重复下载或触发限流 |
| 网络缓存 | 副本保存 `etag` 与 `commit`，每日窗口由 `MARKET_KEPT_MS.skills` 控制 | 未变更时无需重新下载 |
| 归档体积 | 下载 64 MB、解包 256 MB、超时 120 秒 | 防止异常仓库拖垮宿主 |
| 技能体积 | 单技能不超过 1000 个文件、50 MB；`SKILL.md` 只读前 256 KiB；文件清单最多 500 项 | 限制解析与内存占用 |
| 目录清理 | 只有超过 10 分钟宽限期且不在设置中的目录才删除 | 避免误删与频繁 IO |
| 插件写入 | 复用目标一致的符号链接；步骤插件按内容哈希复用目录 | 降低每次同步的链接重建成本 |
| 终端同步 | 操作串行；只处理已启用且真实存在的技能；按目录汇总需求 | 避免并发冲突与重复链接 |
| 会话等待 | `sessionOptions` 等待 `syncing` | 启动后首批会话不会拿到空目录，代价是轻微等待 |
| 状态文件 | `JsonFile` 在内存中保留解析结果 | 列表读取无需反复读盘 |

可优化方向（基于现状的观察）：仓库较多时首屏仍会串行等待最慢的一个；`skillFiles` 对大型技能目录会一次性读取全部文件元数据，若技能数量继续增长，可考虑按需分页或缓存文件清单。

## 排障指南

### 常见症状与定位

| 症状 | 可能原因 | 定位路径 |
| --- | --- | --- |
| 技能不在发现页 | 仓库读取失败、副本过期且离线 | 查看 `repositories[].error` 与 `stale` |
| 技能安装后不在会话 | 技能未启用（`on` 为假）、`agents` 不含当前 Agent、目录未落盘（`present` 缺失） | 检查设置记录与 `roots`/`sessionSkills` 过滤条件 |
| 技能不在斜杠命令列表 | 当前 Harness 不是 Claude Code/Codex/Pi；其余 Harness 没有技能文件夹路由 | 检查 `skillRoute` 与 `FOLDER_HARNESSES`；工具路由需 Kettu 服务开启 |
| 其余 Harness 拿不到技能 | Kettu 服务对该 Agent 关闭，`toolSkills` 返回 `null` | 检查 `settings.mcp.kettu.off` 与 `takesSkills` |
| 内置技能消失 | 所属分组被禁用，或单项在 `disabledSkills` 中 | 检查 `isSkillDisabledByGroup` 与 `enabled` 标记 |
| 解析失败 | 首行不是 `---`、缺少闭合行、键名含非法字符、引号未闭合 | 用 `frontmatter` 的返回值为空来确认 |
| 名称为空或非法 | `name` 不符合 `SKILL_NAME` | 报错键 `marketSkills.badName` |
| 描述为空 | `description` 缺失或全为空白 | 报错键 `marketSkills.noDescription` |
| 技能被跳过并附原因 | 同一仓库内重名、目录超限、读取失败 | `repositorySkills` 返回的 `left` 列表 |
| `SKILL.md` 被截断 | 超过 256 KiB | 只读取前 `SKILL_MD_BYTES` 字节 |
| 本地导入提示符号链接 | 目录内含任意符号链接，`readFolder` 拒绝 | 移除链接或改用真实文件 |
| 覆盖 Agent 自有技能失败 | Agent 自有技能只读，Kettu 不写回 | 改为导入为托管技能，或用 `replace` 复制到托管库 |
| 冲突策略选错 | `check` 只返回冲突不落盘；`replace` 直接覆盖；`rename` 会改写 `name` | 重新调用导入并指定策略 |
| 终端同步开关报错 | Harness 不在 `skill-claude-code`/`codex`/`pi` 之列，`skillTerminalDirFor` 返回 `null` | 查看 `row.error`；该 Agent 不使用本地技能目录 |
| Windows 链接失败 | 创建 junction 失败、目录不可写、权限被拒绝 | 查看 `row.error`；检查目标目录权限后重试 |
| 终端同步提示冲突 | 目标目录已有用户自有同名目录或外部链接 | 查看 `row.conflicts`；移走用户目录后再次同步 |
| 终端同步部分成功 | 某个技能链接创建失败，错误写入 `row.error` | 下一次 `sync` 重试；已成功项保留在账本 |
| 更新标记不出现 | `local`/`kettu`/`plugin` 来源不参与更新检测；`version` 为 `null` | 只用 catalog/github 来源比对分支头 |
| 命令超时或权限拒绝 | 归档下载超时 120 秒；目录/链接权限不足 | 查看宿主日志与 IPC 错误文本 |

### 契约—实现—测试对照

| 契约 | 实现 | 测试 |
| --- | --- | --- |
| 技能目录必须含 `SKILL.md` | `listedSkillDirs`、`skillDirs`、`previewLocalSkill`、`skillFiles`（[skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)、[skills.ts:222-235](file://src/agent-host/marketplace/skills.ts#L222-L235)、[skills.ts:437-500](file://src/agent-host/marketplace/skills.ts#L437-L500)） | 归档与目录读取由 [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts) 覆盖；目录内未见技能专用测试 |
| frontmatter 顶层键解析正确 | `entries`、`scalar`、`joined`、`blockScalar`、`quoted`（[frontmatter.ts:5-128](file://src/agent-host/marketplace/frontmatter.ts#L5-L128)） | 目录内未见 frontmatter 专用测试 |
| 名称符合 `SKILL_NAME`，描述非空 | `skillFields`、`skillInfo`（[skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)、[skills.ts:236-244](file://src/agent-host/marketplace/skills.ts#L236-L244)） | 目录内未见专用测试 |
| `SKILL.md` 与目录体积受限 | `SKILL_MD_BYTES`、`SKILL_LIMITS`、`TAR_LIMITS`、`MAX_TREE_FILES`（[skills.ts:75-95](file://src/agent-host/marketplace/skills.ts#L75-L95)、[skills.ts:1407-1411](file://src/agent-host/marketplace/skills.ts#L1407-L1411)） | [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts) |
| 同名技能不得重复出现 | `repositorySkills` 重名检测、`sameName`、`keep`（[skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)、[skills.ts:246-260](file://src/agent-host/marketplace/skills.ts#L246-L260)、[skills.ts:1185-1202](file://src/agent-host/marketplace/skills.ts#L1185-L1202)） | 目录内未见专用测试 |
| 导入冲突策略为 `check`/`replace`/`rename` | `importExternalSkill`（[skills.ts:585-670](file://src/agent-host/marketplace/skills.ts#L585-L670)） | 目录内未见专用测试 |
| 托管目录与设置保持一致 | `syncNow`、`prunable`（[skills.ts:211-220](file://src/agent-host/marketplace/skills.ts#L211-L220)、[skills.ts:963-1015](file://src/agent-host/marketplace/skills.ts#L963-L1015)） | 目录内未见专用测试 |
| 更新检测只对 catalog/github 生效 | `checkSkillUpdates`（[skills.ts:672-753](file://src/agent-host/marketplace/skills.ts#L672-L753)） | 目录内未见专用测试 |
| 只有三种 Harness 加载技能文件夹 | `FOLDER_HARNESSES`、`skillRoute`（[skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)、[skills.ts:880-909](file://src/agent-host/marketplace/skills.ts#L880-L909)） | 目录内未见专用测试 |
| 非文件夹 Harness 使用技能工具 | `SkillTools`、`takesSkills`、`list_skills`、`read_skill`（[skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)） | 目录内未见专用测试 |
| 内置技能按分组与单项开关启用 | `allKettuSkills`、`isSkillDisabledByGroup`、`BUILTIN_SKILL_GROUP`（[skills.ts:376-435](file://src/agent-host/marketplace/skills.ts#L376-L435)） | 目录内未见专用测试 |
| 终端同步绝不覆盖用户目录 | `isOwnedSymlink`、`reconcileAll`（[skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)） | 目录内未见专用测试 |
| 终端同步只支持 Claude Code/Codex/Pi | `skillTerminalDirFor`（[skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)） | 目录内未见专用测试 |

> 说明：上表「测试」列只列出仓库中确实存在的文件；未列出的契约目前缺少专门的自动化测试，建议补充 frontmatter 边界、冲突策略、同步清理、更新检测、技能工具与终端软链保护的用例。

**章节来源**
- [skills.ts:211-220](file://src/agent-host/marketplace/skills.ts#L211-L220)
- [skills.ts:672-753](file://src/agent-host/marketplace/skills.ts#L672-L753)
- [skills.ts:963-1015](file://src/agent-host/marketplace/skills.ts#L963-L1015)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [frontmatter.ts:5-128](file://src/agent-host/marketplace/frontmatter.ts#L5-L128)

## 结论

Kettu 的技能体系可以概括为「**文件即技能、宿主只做搬运与校验**」：

- `frontmatter.ts` 用最小可用的 YAML 子集读取名称、描述、允许工具与许可，非法或不完整时给出明确错误，而不是崩溃。
- `skill-catalog.ts` 用可配置的仓库清单与 `read`/`skip` 模式发现技能，按名称与描述推断场景分类，并对重名、超大、缺少描述的技能逐条记录原因。
- `skills.ts` 维护一个全局托管库：每日复核仓库副本、原子落盘、10 分钟宽限清理、按 Harness 路由下发、Claude Code 插件软链、更新检测与会话级点名。
- 只有 Claude Code、Codex、Pi 通过文件夹加载技能；其余 Harness 没有技能文件夹路由，Kettu 服务开启时使用 `list_skills`/`read_skill` 技能工具。
- 终端模块只把已启用技能以受管软链同步到三种 Harness 的 CLI 技能目录，严格保护用户原有目录，不执行安装命令，也不回显 stdout/stderr/退出码。
- `bundles.ts` 是 MCP 资源包的安装机制，技能不经过该管线；技能的来源与更新由 `source`、`origin`、`version` 自行表达。

使用建议：技能名保持全局唯一；`SKILL.md` 控制在 256 KiB 以内、技能目录控制在 1000 个文件与 50 MB 以内；项目专用技能通过本地导入进入托管库，或在工作流步骤中用 `step` 点名；Windows 环境优先确认目标目录权限，或改用本地导入的目录复制方式。技能产出的研究摘要、大盘复盘等内容仅供研究参考，不构成投资建议。

## 附录：安装、会话可见与更新示例

下面以一个自建的「自选股周报」技能为例，串起完整生命周期。示例仅用于说明格式与流程，**不构成投资建议**。

### 第一步：准备目录与 frontmatter

```
market-weekly/
├── SKILL.md
└── references/
    └── watchlist-template.md
```

`SKILL.md` 的 frontmatter 片段（字段含义见前文「名称、描述、工具、许可与分类」）：

```yaml
---
name: market-weekly
description: 汇总自选股一周行情与大盘复盘要点，生成结构化研究摘要；仅供研究参考，不构成投资建议。
license: MIT
allowed-tools:
  - "Read"
  - "Bash(ls *)"
---
```

正文写清楚「输入、步骤、输出格式、免责声明」。`allowed-tools` 只是声明「允许 Agent 无需询问即可使用的工具」，并不代表 Kettu 会执行任何进程。

### 第二步：导入为托管技能

1. 打开本地导入对话框，选择 `market-weekly` 目录。
2. 宿主调用 `previewLocalSkill` 返回预览：名称 `market-weekly`、描述、许可 `MIT`、允许工具列表、文件清单（`SKILL.md`、`references/watchlist-template.md` 及字节数），并检查是否已存在同名技能。
3. 若无冲突，调用导入，得到：

| 返回字段 | 示例值 |
| --- | --- |
| `status` | `imported` |
| `skill.id` | `local:<UUID>` |
| `skill.source` | `local` |
| `skill.origin` | 用户选择的原目录 |
| `skill.version` | `null` |
| `skill.agents` | `all` |
| `skill.on` | `true` |

4. 宿主把文件写入 `marketplace/skills/<market-weekly-哈希>/market-weekly/`，随后 `sync` 将目录计入 `present`。

若同名技能已存在，则 `status` 为 `conflict`，返回现有技能的 id、名称、来源、描述与 `SKILL.md`，以及待导入方的名称、描述、路径与 `SKILL.md`；用户此时选择覆盖（`replace`，复用原 id）或改名（`rename`，可指定 `newName`，否则自动生成唯一名并改写 `name` 字段）。

### 第三步：在会话中看到技能

- **Claude Code**：下一次 `sessionOptions` 会确保插件已写入，`skills/market-weekly` 软链指向托管目录，会话斜杠命令列表出现 `/market-weekly`。
- **Codex、Pi**：`skillRoots` 包含该技能的托管目录，Agent 扫描后加载。
- **其余 Harness（含 OpenCode）**：没有技能文件夹路由，不会出现斜杠命令；若 Kettu 服务开启，Agent 通过 `list_skills` 看到 `market-weekly`，再用 `read_skill` 读取 `SKILL.md` 与文件夹路径。
- **被禁用的技能**：不进入 `roots`/`skillRoots`，也不在技能工具清单中出现；但托管文件与设置记录仍在。

### 第四步：同步到终端 CLI 目录（可选）

在已安装库的终端同步区域，为 Claude Code、Codex 或 Pi 打开开关后：

1. 宿主调用 `setSkillTerminal(agentId, true)`。
2. 服务按 Harness 推导目录：Claude Code 为 `<configFolder>/skills`，Codex 为 `~/.agents/skills`，Pi 为 `<configFolder 或 ~/.pi/agent>/skills`。
3. 只为该 Agent 已启用且目录真实存在的技能建立软链；Windows 使用 junction。
4. 若目录里已有用户自己的同名目录，该技能进入 `conflicts`，不会被覆盖。
5. 界面显示同步状态（示意）：

| 字段 | 示例 |
| --- | --- |
| `agentId` | `claude-code` |
| `dir` | `~/.claude/skills` |
| `on` | `true` |
| `syncedCount` | `1` |
| `conflicts` | `[]` |
| `error` | `null` |

关闭开关后，服务只删除账本中记录为 Kettu 创建的软链，用户原有目录保持不变。整个过程中没有 shell 命令执行，也没有 stdout/stderr/退出码可回显。

### 第五步：修改后更新

1. 直接修改原目录中的 `SKILL.md`（例如补充输出模板说明）。
2. 在已安装库中触发重读，宿主调用 `reloadSkill`：`source === 'local'` 且原目录仍存在时，从原目录重新读取并 `keep` 覆盖；原目录已删除时退回托管目录读取。
3. 若修改了 `name`，托管目录内会出现新名称的技能子目录，列表、插件斜杠命令与终端软链随之更新；名称仍须满足 `SKILL_NAME`。
4. 若该技能来自 GitHub 或精选仓库，则走另一条路径：`checkSkillUpdates` 比对分支头与 `version`，`hasUpdate` 为真时重新安装或重新导入。

更新后，下一次会话启动会等待 `sync` 完成，再按 Harness 重新下发插件或技能目录，确保修改立即对后续会话可见。

### 失败形态

- **frontmatter 非法**：导入或安装时报 `badName`/`noDescription`，不会落盘。
- **同名冲突且选择 `check`**：只返回冲突双方内容，托管库不变。
- **终端目录已有用户同名目录**：该技能进入 `conflicts`，其他技能继续同步。
- **创建链接权限不足**：`row.error` 记录错误，已成功项保留，下一次同步重试。
- **技能目录含符号链接**：本地导入在读取阶段拒绝，避免路径穿越。