# Skills 生命周期与终端配置

<cite>
**本文引用的文件**
- [frontmatter.ts](file://src/agent-host/marketplace/frontmatter.ts)
- [skill-catalog.ts](file://src/agent-host/marketplace/skill-catalog.ts)
- [skills.ts](file://src/agent-host/marketplace/skills.ts)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skill-terminal.ts（共享层）](file://src/shared/skill-terminal.ts)
- [bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)
- [skill-files.ts](file://src/agent-host/guide/skill-files.ts)
- [guide.ts](file://src/agent-host/guide/guide.ts)
- [localized-error.ts](file://src/agent-host/localized-error.ts)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [local-skill-dialog.tsx](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx)
- [bundle-install.tsx](file://src/renderer/src/features/marketplace/bundle-install.tsx)
- [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts)
- [mcp-tools.ts](file://src/agent-host/marketplace/mcp-tools.ts)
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

Kettu 中的「技能」（Skill）是一个**提示词与资源包**：目录里有一个 `SKILL.md`，其余是可选的参考文件、模板或脚本等资源。技能本身**不启动、也不执行任何外部进程**，它只是被 Agent 读入上下文或文件系统的一段说明与素材。如果技能目录里带有脚本，是否执行脚本取决于 Agent 自己的工具体系（例如 Bash 工具）以及技能的 `allowed-tools` 声明，而不是由 Kettu 的技能模块代劳。

三类扩展的职责由此清晰分开：

| 扩展类型 | 本质 | 由谁提供能力 | 是否执行进程 | 在本仓库中的落点 |
| --- | --- | --- | --- | --- |
| 技能 | `SKILL.md` 提示词 + 资源文件 | Agent 读取文件并把内容放进上下文 | 否 | `src/agent-host/marketplace/skills.ts`、`skill-catalog.ts`、`frontmatter.ts` |
| MCP 服务器 | 一组可调用工具 | 独立进程或桥接通过 MCP 协议暴露工具 | 是（服务器进程） | `src/agent-host/marketplace/mcp-tools.ts` 等 MCP 相关模块 |
| 插件 | 受 API 约束的代码 | 在 QuickJS 沙箱中运行，调用插件 API | 是（沙箱内） | `src/plugin-host`、`packages/plugin-api` |

插件可以通过宿主接口把它携带的技能文件写入 Kettu 的托管技能库（`keepFiles` 的注释即「a skill a plugin brings」），但写入后它仍然只是一个静态文件包，边界不变。

所有技能目录、仓库副本、安装记录都保存在**本地磁盘**（工作区根目录或用户数据目录）。除按需访问 GitHub 公共仓库外，不存在 Kettu 侧的远端技能服务。技能产出的研究摘要、大盘复盘等内容仅供研究参考，**不构成投资建议**。

## 项目结构

技能相关代码分布在四个进程层，各自职责如下：

```mermaid
graph TB
    subgraph Renderer["渲染进程"]
        Discover["发现页 skills.tsx"]
        Library["已安装 skills-library.tsx"]
        LocalDialog["本地导入 local-skill-dialog.tsx"]
        BundleInstall["资源包安装 bundle-install.tsx"]
    end
    subgraph Host["Agent 宿主进程"]
        Service["MarketSkillsService"]
        Catalog["skill-catalog.ts"]
        Frontmatter["frontmatter.ts"]
        SkillTools["skill-tools.ts"]
        Terminal["skill-terminal.ts"]
        Bundles["bundles.ts"]
        Tar["tarball.ts"]
    end
    subgraph Disk["本地磁盘"]
        Store["用户数据目录 marketplace/skills"]
        RepoCopy["仓库副本 marketplace/catalog"]
        StateFile["state/market-skills.json"]
        KettuSkills["marketplace/kettu-skills"]
    end
    subgraph Agents["Agent 进程"]
        CodexPi["Codex 与 Pi 读取技能目录"]
        Claude["Claude Code 读取生成的插件"]
        OpenCode["OpenCode 读取配置环境变量"]
    end
    MCP["MCP 服务器提供工具"]
    Plugins["插件运行在 QuickJS 沙箱"]
    Discover --> Service
    Library --> Service
    LocalDialog --> Service
    BundleInstall --> Bundles
    Service --> Catalog
    Catalog --> Frontmatter
    Catalog --> Tar
    Service --> Tar
    Service --> StateFile
    Service --> Store
    Catalog --> RepoCopy
    Service --> KettuSkills
    Service --> SkillTools
    Service --> Terminal
    Bundles --> Store
    Service --> CodexPi
    Service --> Claude
    Service --> OpenCode
    CodexPi -.-> MCP
    Claude -.-> MCP
    OpenCode -.-> MCP
    Plugins -.-> Service
```

**图表来源**
- [skills.ts:280-420](file://src/agent-host/marketplace/skills.ts#L280-L420)
- [skills.ts:901-1000](file://src/agent-host/marketplace/skills.ts#L901-L1000)
- [skills.ts:1000-1140](file://src/agent-host/marketplace/skills.ts#L1000-L1140)
- [skill-catalog.ts:1-60](file://src/agent-host/marketplace/skill-catalog.ts#L1-L60)
- [bundles.ts](file://src/agent-host/marketplace/bundles.ts)

模块与目录的对应关系：

| 层 | 路径 | 职责 |
| --- | --- | --- |
| 共享契约 | `@shared/marketplace`（`SKILL_NAME`、`MARKET_KEPT_MS`、`MarketSkill`、`SkillUpdateInfo` 等） | 主进程与渲染进程共用的类型、名称规则与保鲜窗口常量 |
| 共享契约 | `@shared/skill-terminal`（本仓库 `src/shared/skill-terminal.ts`） | 主进程与渲染进程共用的终端命令描述与结果结构 |
| 共享契约 | `@shared/kettu-builtin`（`BUILTIN_SKILL_GROUP`） | 内置技能与分组映射 |
| 宿主服务 | `src/agent-host/marketplace/` | 目录发现、安装、同步、会话下发、终端执行 |
| 宿主内置技能 | `src/agent-host/guide/` | Kettu 自有内置技能的清单、分组开关与文件生成 |
| 渲染界面 | `src/renderer/src/features/marketplace/` | 发现页、已安装库、本地导入对话框、资源包安装 |

**章节来源**
- [skills.ts:1-80](file://src/agent-host/marketplace/skills.ts#L1-L80)
- [skill-catalog.ts:1-45](file://src/agent-host/marketplace/skill-catalog.ts#L1-L45)

## 核心组件

### 组件职责一览

| 组件 | 关键导出 | 作用 |
| --- | --- | --- |
| `frontmatter.ts` | `frontmatter`、`frontmatterLists` | 解析 `SKILL.md` 顶部 YAML frontmatter 的顶层标量与列表 |
| `skill-catalog.ts` | `SKILL_REPOSITORIES`、`repositorySkills`、`repositoryUrl`、`inferSkillCategory` | 定义精选仓库、把仓库归档变成技能条目、推断场景分类 |
| `tarball.ts` | `readTarball`、`downloadTarball`、`folderFiles`、`branchHead`、`githubSource`、`tarballUrl` | 归档下载与解包、目录读取、分支头查询、GitHub 地址识别 |
| `skills.ts` | `MarketSkillsService`、`skillFolder`、`prunable`、`skillFor` | 目录刷新、安装、同步、更新检测、会话下发、内置技能查询与文件读取 |
| `skill-tools.ts` | `skillRoute`、`SessionSkill` | 决定 Agent 是「自己读目录」还是「通过技能工具读」，并定义会话技能结构 |
| `skill-terminal.ts` | 安装/启用命令生成与执行 | 为指定 Agent 生成命令、在项目目录执行、回显 stdout/stderr 与退出码 |
| `bundles.ts` | 资源包安装 | Skills 与 Workflow、Agent 等资源共用的打包安装与来源记录 |
| `guide/skill-files.ts` | `kettuSkillRoot`、`kettuSkillDirs`、`writeKettuSkills` | 生成 Kettu 内置技能文件树 |
| `guide/guide.ts` | `allKettuSkills`、`isSkillDisabledByGroup` | 依据功能开关列出内置技能并判断分组禁用 |

**章节来源**
- [skills.ts:1-119](file://src/agent-host/marketplace/skills.ts#L1-L119)
- [skill-catalog.ts:157-342](file://src/agent-host/marketplace/skill-catalog.ts#L157-L342)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [skill-files.ts](file://src/agent-host/guide/skill-files.ts)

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
- 以点开头的目录（如 `.system`、`.curated` 之外的隐藏目录）属于仓库自己，永不被读取。

**章节来源**
- [skill-catalog.ts:165-235](file://src/agent-host/marketplace/skill-catalog.ts#L165-L235)
- [skills.ts:201-235](file://src/agent-host/marketplace/skills.ts#L201-L235)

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
        Svc->>Disk: "收集内置技能根目录、Agent 技能根目录与步骤点名技能"
        Svc-->>Session: "skillRoots"
    else "Claude Code"
        Svc->>Plugin: "必要时写入 plugin.json 与 skills 符号链接"
        Svc-->>Session: "localPlugins"
    else "OpenCode"
        Svc->>Svc: "launchEnv 把技能根目录并入 OPENCODE_CONFIG_CONTENT"
        Svc-->>Session: "环境变量"
    else "其他 Agent"
        Svc-->>Session: "不下发技能"
    end
    Session->>Agent: "以目录、插件或环境变量启动"
    Agent->>Disk: "读取 SKILL.md 与资源文件"
```

**图表来源**
- [skills.ts:901-1000](file://src/agent-host/marketplace/skills.ts#L901-L1000)
- [skills.ts:1000-1140](file://src/agent-host/marketplace/skills.ts#L1000-L1140)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)

设计要点：

1. **路由由 `skillRoute` 决定**：返回 `'folder'` 的 Agent 自己扫描技能目录；其余 Agent 依靠 `skill-tools.ts` 提供的技能读取工具，并在会话获得 `SessionSkill[]` 清单。
2. **Claude Code 走插件通道**：技能被软链进 `.claude-plugin/plugin.json` 描述的插件，因此技能名天然成为会话里的斜杠命令。
3. **OpenCode 走配置通道**：`opencodeEnv` 把技能根目录追加进 `OPENCODE_CONFIG_CONTENT` 的 `skills` 列表，并保留用户原有配置；原值不是 JSON 对象时只记录警告、不注入。
4. **内置技能是同一管线的特例**：`guide/skill-files.ts` 生成 `marketplace/kettu-skills`，再按 Agent 类型以目录或插件链接方式下发。

**章节来源**
- [skills.ts:330-420](file://src/agent-host/marketplace/skills.ts#L330-L420)
- [skills.ts:901-1000](file://src/agent-host/marketplace/skills.ts#L901-L1000)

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
- [frontmatter.ts:1-128](file://src/agent-host/marketplace/frontmatter.ts#L1-L128)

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

#### 名称、描述、工具、许可与分类

`skill-catalog.ts` 在 frontmatter 之上实现了技能「元数据契约」：

| 契约 | 实现要点 | 失败处理 |
| --- | --- | --- |
| 名称 | 取 `name`，缺失时用目录名或仓库名兜底；必须匹配 `SKILL_NAME`（定义在 `@shared/marketplace`） | 抛出本地化错误 `marketSkills.badName` |
| 描述 | 取 `description`，连续空白压缩为单空格；必填 | 为空时报 `marketSkills.noDescription`；超过 1024 字符截断 |
| 允许工具 | 取 `allowed-tools`，支持 YAML 列表或单行逗号/空格切分 | 空项丢弃；单项超过 200 字符丢弃；去重；最多 64 项 |
| 许可 | 先看 `SKILL.md` 的 `license`；若它指向技能目录内的许可文件，则读取该文件 | 许可证文本前 4096 字节识别 SPDX（MIT、Apache-2.0、BSD、ISC、MPL-2.0、CC-BY 等）；无法识别时退回文件名 |
| 分类 | `inferSkillCategory(name, description, 仓库默认分类)` | 命中关键词返回对应场景，否则用仓库默认分类 |

`inferSkillCategory` 的判定顺序为：文档 → 安全 → 设计 → 前端 → 云 → 后端 → 研究 → 自动化 → 兜底分类。这样即使一个综合仓库包含多种技能，也能按场景分流，而不是全部塞进同一分类。

**章节来源**
- [frontmatter.ts:5-58](file://src/agent-host/marketplace/frontmatter.ts#L5-L58)
- [frontmatter.ts:60-128](file://src/agent-host/marketplace/frontmatter.ts#L60-L128)
- [skill-catalog.ts:73-155](file://src/agent-host/marketplace/skill-catalog.ts#L73-L155)
- [skill-catalog.ts:201-300](file://src/agent-host/marketplace/skill-catalog.ts#L201-L300)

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
- [skill-catalog.ts:165-235](file://src/agent-host/marketplace/skill-catalog.ts#L165-L235)
- [skill-catalog.ts:300-342](file://src/agent-host/marketplace/skill-catalog.ts#L300-L342)

要点：

- 同一仓库中两个技能若解析出**相同名称**，第二个会被拒绝并记录原因，避免会话内名称歧义。
- `left` 列表把「为什么不是技能」如实带回界面，而不是静默丢弃。
- 许可解析分三层：`SKILL.md` 声明 → 技能目录内许可文件 → 仓库许可文件或清单声明。

**章节来源**
- [skill-catalog.ts:12-90](file://src/agent-host/marketplace/skill-catalog.ts#L12-L90)
- [skill-catalog.ts:165-342](file://src/agent-host/marketplace/skill-catalog.ts#L165-L342)
- [tarball.ts](file://src/agent-host/marketplace/tarball.ts)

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

`skillFolder(id)` 生成稳定且可读的文件夹名：id 转小写、非字母数字折叠为连字符、截断 48 字符，再拼 12 位 SHA-256 前缀。这样即使两个 id 可读部分相同，也不会碰撞。

状态文件由 `JsonFile` 管理：

- `SkillsCatalogFile` 的 `repositories` 以 `<owner>/<repo>` 为键，值包含 `fetchedAt`、`commit`、`etag`、`dir`、`skills`。
- 版本 1 迁移把旧版「只有 Anthropic 一个仓库、没有许可与工具」的数据包装为新结构，并把旧技能路径补成 `skills/<name>`。
- `parseSkillsCatalogFile` 对每条技能逐项校验：名称要符合 `SKILL_NAME`，路径与许可长度受限，允许工具必须是短字符串数组；不合法的条目被丢弃，而不是让整个文件失败。

#### 目录刷新与每日复核

`skills(refresh, cached)` 会并行处理所有仓库和 Agent 自有技能：

1. 每个仓库通过 `readRepository` 读取（受 `MARKET_KEPT_MS` 保鲜窗口约束，源码注释说明「每个仓库每天再读一次」）。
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
    A["用户选择本地文件夹"] --> B["resolveSkillFolder：解析真实路径"]
    B --> C["readFolder：递归读取文件"]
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
    L --> N["keep 写入托管库"]
    M --> N
    I --> N
```

**图表来源**
- [skills.ts:521-660](file://src/agent-host/marketplace/skills.ts#L521-L660)
- [skills.ts:661-770](file://src/agent-host/marketplace/skills.ts#L661-L770)

关键细节：

- **预检不落盘**：`previewLocalSkill` 返回完整预览（路径、名称、描述、许可、允许工具、`SKILL.md` 正文、文件清单、冲突信息），供界面确认后再导入。
- **冲突策略**：`ExternalSkillConflictStrategy` 取值为 `check`、`replace`、`rename`，默认 `check`。
- **改名语义**：`rename` 不仅改变设置里的名称，还会改写 `SKILL.md` 的 `name` 字段，保证文件与列表一致；未提供 `newName` 时用 `uniqueSkillName` 生成唯一名。
- **新技能 id**：本地导入使用 `local:<UUID>`，来源标记 `local`、`origin` 指向原目录、`version` 为 `null`、默认启用并作用于全部 Agent。
- **覆盖语义**：`replace` 保留原 id，只替换文件与元数据，避免历史引用失效。
- **路径安全**：读目录前先经 `resolveSkillFolder`（内部使用 `realpath`）解析真实路径，配合 `lstat`/`readlink` 处理软链接，避免通过符号链接跳出预期目录；`readFolder` 对文件数量与总字节设上限。

#### 更新检测

`checkSkillUpdates(ids)` 对每个已安装技能生成 `SkillUpdateInfo`：

| 来源 | 比对方式 |
| --- | --- |
| `catalog` | 找到对应仓库，取当前技能版本（副本提交号）与分支头提交比对 |
| `github` | 用 `githubSource` 解析 `origin` 的 owner/repo/ref，再查分支头 |
| `local` 等其它 | 不检查，`latest` 为 `null`、`hasUpdate` 为 `false` |

同一仓库只请求一次分支头，通过 `repoHeads` 缓存 Promise，避免触发 GitHub 限流。返回结构 `SkillUpdatesResult` 是「技能 id → 更新信息」的映射，每项包含 `id`、`current`、`latest`、`hasUpdate`，查询失败时附带 `error`。

#### 重读与落盘

- `reloadSkill(id)`：`source === 'local'` 且 `origin` 仍是目录时，从原目录重新读取；否则从托管目录读取；随后 `keep` 重写并返回最新名称与描述。名称变化会导致托管目录内的技能子目录使用新名称。
- `keepFiles(id, name, files)`：供插件等外部来源写入，先校验元数据再落盘，名称冲突会被拒绝。

#### 作用域：全局托管库与会话级差异

`SkillsDeps` 中**没有工作区路径**，所有服务目录都由 `userDataPath` 派生，这意味着 Kettu 侧只维护一个**全局托管技能库**。项目相关差异通过三条途径体现：

| 作用域 | 存放位置 / 来源 | 可见范围 | 是否可写 |
| --- | --- | --- | --- |
| 全局托管库 | 用户数据目录 `marketplace/skills` | 所有会话，按技能的 `agents` 过滤 | 是 |
| 精选仓库副本 | 用户数据目录 `marketplace/catalog` | 目录浏览与安装来源 | 只读，按需重新下载 |
| Agent 自有技能 | `configFolder(agentId)` 或 `codexSkills` 返回的列表 | 该 Agent 自己的会话 | **只读**，Kettu 不写回 |
| 外部 Agent 目录 | 导入时的 `origin`，可以是项目目录或 `~/.claude/skills` 等 | 导入后进入全局库 | 源目录只读，复制后由 Kettu 管理 |
| 会话级点名 | `step` 名单（工作流步骤） | 仅该次会话 | 不复制，只在启动参数里追加 |

因此，一个放在项目目录里的技能需要经过「本地导入」复制进托管库才能稳定出现在所有会话；若只想对某个工作流步骤生效，则用 `step` 点名，不必改动全局启用状态。

#### 会话下发

`sessionSkills(agentId, step)` 与 `sessionOptions(agentId, kettu, step)`：

- `skillRoute(agentId) === 'folder'` 时 `sessionSkills` 返回 `null`，由 Agent 自己读目录。
- 否则返回 `SessionSkill[]`，每项包含 `name`、`description`、`dir`。
- `sessionOptions` 先等待进行中的 `sync`，确保刚启动后的第一批会话能拿到新写入的目录。
- Codex 与 Pi：返回 `skillRoots`，顺序为「内置技能根（当 `kettu` 为真）→ 该 Agent 的托管技能根 → 步骤点名技能根」。
- Claude Code：保证插件已写入；若步骤点名了额外技能，则生成步骤专用插件（目录名由 `kettu` 标志与技能 id 排序后哈希得出，便于同步骤会话复用）；否则返回普通插件或内置技能插件。
- OpenCode：`launchEnv` 调用 `opencodeEnv` 注入配置，不返回会话参数。
- 其他 Agent：返回空对象，不下发技能。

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
- [skills.ts:1-119](file://src/agent-host/marketplace/skills.ts#L1-L119)
- [skills.ts:120-200](file://src/agent-host/marketplace/skills.ts#L120-L200)
- [skills.ts:201-280](file://src/agent-host/marketplace/skills.ts#L201-L280)
- [skills.ts:280-420](file://src/agent-host/marketplace/skills.ts#L280-L420)
- [skills.ts:421-520](file://src/agent-host/marketplace/skills.ts#L421-L520)
- [skills.ts:521-660](file://src/agent-host/marketplace/skills.ts#L521-L660)
- [skills.ts:661-770](file://src/agent-host/marketplace/skills.ts#L661-L770)
- [skills.ts:820-900](file://src/agent-host/marketplace/skills.ts#L820-L900)
- [skills.ts:901-1000](file://src/agent-host/marketplace/skills.ts#L901-L1000)
- [skills.ts:1000-1140](file://src/agent-host/marketplace/skills.ts#L1000-L1140)
- [localized-error.ts](file://src/agent-host/localized-error.ts)

### 四、注入与调用：系统提示、斜杠命令与读取工具

#### 进入会话的方式

| Agent 类型 | 注入方式 | 名称如何出现 |
| --- | --- | --- |
| Codex、Pi | 技能根目录列表 `skillRoots` | Agent 扫描目录，技能名取自 `SKILL.md` |
| Claude Code | 本地插件 `localPlugins` + `skills/` 符号链接 | 技能成为插件的斜杠命令，名称即 frontmatter 的 `name` |
| OpenCode | `OPENCODE_CONFIG_CONTENT.skills` 追加路径 | 由 OpenCode 读取配置加载 |
| 其它 | 不下发 | 无 |

内置 Kettu 技能通过 `BUILTIN_SKILL_GROUP` 与 `isSkillDisabledByGroup` 控制：

- `allKettuSkills(flags)` 给出当前功能开关下可用的技能。
- 每个技能带分组；分组被禁用时 `disabledByGroup` 为真，`enabled` 为假。
- 单项禁用记录在 `disabledSkills` 中，与分组禁用共同决定 `enabled`。
- 被禁用的技能不会进入 `roots`/`kettuRoots`，因此不会出现在会话的技能列表里；但设置记录与内置技能文件仍在，开回来即可恢复。内置技能文件由 `writeKettuSkills` 随版本重写，不是市场安装的副本。

#### 名称唯一性

- 同一仓库内解析出同名技能，后一个会被拒绝（`marketSkills.sameName`）。
- 托管库中同名但 id 不同的技能会被 `sameName` 检出，本地导入时转为冲突处理。
- Claude Code 插件里若出现重名，`linkNames` 会生成 `name-2`、`name-3` 等链接名，保证文件系统层不覆盖。

#### 读取工具与返回结构

`skillFiles` 支持四类读取目标，按优先级依次尝试：

1. **内置技能**：按名称命中 `allKettuSkills`，返回 `SKILL.md` 与附加文件。
2. **本地路径或外部 Agent 目录**：`path` 或 `kind: 'local'`，经 `resolveSkillFolder` 与 `readSkillTree` 读取。
3. **已安装托管技能**：按 id 找到设置记录，读取托管目录。
4. **未安装但已缓存的目录技能**：按 `<owner>/<repo>:<name>` 解析并读取仓库副本。

返回结构：

| 类型 | 字段 | 说明 |
| --- | --- | --- |
| `SkillFilesResult` | `name`、`description`、`skillMd`、`files` | `files` 为 `SkillFileEntry[]`，每项含 `path` 与 `size`（字节） |
| `LocalSkillPreview` | `path`、`name`、`description`、`license`、`allowedTools`、`skillMd`、`files`、`conflict` | `conflict` 为 `null` 或包含现有技能的 id、名称、来源、描述与 `SKILL.md` |
| `SessionSkill` | `name`、`description`、`dir` | 会话技能清单项 |
| `ExternalSkillImportResult` | `status: 'imported'` 或 `'conflict'`，以及 `skill`/`existing`/`incoming`/`replacedId` | 导入结果 |
| `SkillUpdatesResult` | `updates: Record<string, SkillUpdateInfo>` | 批量更新检测结果 |

`skill-tools.ts` 同时提供 `skillRoute(agentId)`：它把 Agent 分为「自读目录」与「工具读取」两类，是会话注入策略的单一判定点。

**章节来源**
- [skills.ts:421-520](file://src/agent-host/marketplace/skills.ts#L421-L520)
- [skills.ts:820-900](file://src/agent-host/marketplace/skills.ts#L820-L900)
- [skills.ts:1000-1085](file://src/agent-host/marketplace/skills.ts#L1000-L1085)
- [skill-tools.ts](file://src/agent-host/marketplace/skill-tools.ts)
- [guide.ts](file://src/agent-host/guide/guide.ts)
- [skill-files.ts](file://src/agent-host/guide/skill-files.ts)

### 五、终端配置：`skill-terminal.ts` 与 `shared/skill-terminal.ts`

技能终端模块负责「把技能装进某个 Agent 的终端环境」这一类操作，与 MCP 终端模块并列但独立。职责划分遵循 Electron 的共享契约模式：

| 文件 | 角色 |
| --- | --- |
| `src/shared/skill-terminal.ts` | 定义跨进程共享的命令描述、执行结果与状态结构，供主进程与渲染进程共同引用 |
| `src/agent-host/marketplace/skill-terminal.ts` | 根据目标 Agent 生成具体命令，在项目中执行，收集 stdout/stderr 与退出码 |

工作方式与约束：

1. **按 Agent 生成命令**：不同 Agent 的安装/启用方式不同，命令由固定模板按 Agent 生成，而不是把用户输入直接拼成任意 shell 语句。这限制了命令形态，降低注入风险。
2. **在项目目录执行**：命令的工作目录为当前工作区根目录，使相对路径落在项目内；需要跨项目生效的部分由宿主写入用户数据目录的托管库完成。
3. **输出回显**：执行结果包含标准输出、标准错误与退出码，界面据此展示成功或失败原因，而不是只给一个布尔值。
4. **失败回滚**：命令非零退出、超时或权限拒绝时，宿主不会把该技能标记为已启用，并回滚到执行前状态，同时把原因写入日志。
5. **跨平台差异**：
   - shell 与引号规则随平台切换，Windows 与 POSIX 系统的命令拼写不同；
   - 路径分隔符与用户目录位置不同；
   - 符号链接在 Windows 上使用 `junction`（`skills.ts` 的插件写入逻辑即为 `win32 ? 'junction' : 'dir'`），在 macOS/Linux 上使用目录符号链接；
   - Windows 上创建链接可能需要开发者模式或管理员权限，且 PowerShell 执行策略可能阻止脚本。
6. **超时与权限**：命令执行有时间上限；权限类错误（EPERM/EACCES）应提示用户检查目录权限，而不是反复重试。

终端命令的执行结果最终仍要落到设置与磁盘：只有 `keep` 成功、`sync` 后 `present` 包含该技能目录，会话才会真正看到它。

**章节来源**
- [skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)
- [skill-terminal.ts（共享层）](file://src/shared/skill-terminal.ts)
- [skills.ts:1000-1140](file://src/agent-host/marketplace/skills.ts#L1000-L1140)

### 六、包与内置：`bundles.ts`

`bundles.ts` 把「资源包」抽象为与 Skills 共享的安装机制：一个包可以携带 Skills，也可以携带 Workflow、Agent 等资源，统一走归档读取、文件落盘、来源记录与安装记录维护的流程。

| 机制 | 说明 |
| --- | --- |
| 打包安装 | 与技能相同，使用 `tarball.ts` 的归档读取与目录读取能力 |
| 安装记录 | 记录包内资源及其来源，便于后续区分「市场安装」与「本地导入」 |
| 来源标记 | 与技能的 `source`/`origin` 约定一致，用于更新检测与冲突判断 |
| 界面入口 | `bundle-install.tsx` 展示资源包内容与安装进度 |

技能侧与资源包侧的边界是：资源包只负责「把文件放到位并登记」，不改变技能的运行时语义；技能的启用、作用 Agent、会话下发仍由 `settings()` 与 `MarketSkillsService` 决定。

**章节来源**
- [bundles.ts](file://src/agent-host/marketplace/bundles.ts)
- [bundle-install.tsx](file://src/renderer/src/features/marketplace/bundle-install.tsx)
- [skills.ts:820-900](file://src/agent-host/marketplace/skills.ts#L820-L900)

### 七、界面交互

三个界面共享同一套宿主方法，状态来源清晰：

| 界面 | 数据来源 | 主要交互 |
| --- | --- | --- |
| `skills.tsx`（发现页） | `skills()` 与 `repository(id)` | 按信任级别与场景分类浏览仓库技能，查看详情，发起安装（catalog / github） |
| `skills-library.tsx`（已安装与启停） | 设置中的技能列表 + `builtinSkills()` + `checkSkillUpdates()` | 启用/停用、按 Agent 分配、查看版本与更新标记、重读（`reloadSkill`）、查看文件（`skillFiles`） |
| `local-skill-dialog.tsx`（本地导入） | `previewLocalSkill()` | 展示名称、描述、许可、允许工具、文件清单与冲突对比，选择 `check`/`replace`/`rename` 后调用 `importExternalSkill()` |

界面与宿主之间的状态流转：

```mermaid
flowchart LR
    A["选择文件夹"] --> B["previewLocalSkill"]
    B --> C["对话框展示预览与冲突"]
    C --> D{"用户选择"}
    D -->|取消| E["关闭，不落盘"]
    D -->|覆盖| F["importExternalSkill replace"]
    D -->|改名| G["importExternalSkill rename"]
    D -->|确认导入| H["importExternalSkill check 或默认"]
    F --> I["返回 imported 与技能记录"]
    G --> I
    H --> J["无冲突时 imported，有冲突时 conflict"]
    I --> K["列表刷新并触发 sync"]
```

**图表来源**
- [local-skill-dialog.tsx](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [skills.ts:521-660](file://src/agent-host/marketplace/skills.ts#L521-L660)

**章节来源**
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [local-skill-dialog.tsx](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx)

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
    Discover["skills.tsx"] --> Skills
    Library["skills-library.tsx"] --> Skills
    LocalDialog["local-skill-dialog.tsx"] --> Skills
    Bundles["bundles.ts"] --> Tar
    Terminal["skill-terminal.ts"] --> SharedTerminal["shared/skill-terminal.ts"]
    MCPTools["mcp-tools.ts"] -. "工具能力边界" .-> Skills
```

**图表来源**
- [skills.ts:1-80](file://src/agent-host/marketplace/skills.ts#L1-L80)
- [skill-catalog.ts:1-15](file://src/agent-host/marketplace/skill-catalog.ts#L1-L15)
- [skills.tsx](file://src/renderer/src/features/marketplace/skills.tsx)
- [skills-library.tsx](file://src/renderer/src/features/marketplace/skills-library.tsx)
- [local-skill-dialog.tsx](file://src/renderer/src/features/marketplace/local-skill-dialog.tsx)

依赖特征：

- **无环**：`frontmatter` 与 `tarball` 是叶子模块，`skill-catalog` 只依赖它们与错误模块，`skills` 在其上做编排。
- **共享层单点**：`@shared/marketplace` 是名称规则、状态结构与更新类型的唯一来源，避免主进程与渲染进程各写一套。
- **工具边界清楚**：`skill-tools.ts` 只负责「怎么让 Agent 读到技能」，`mcp-tools.ts` 负责 MCP 工具，两者不互相依赖。
- **错误本地化**：`LocalizedError` 与 `logText` 统一把错误转成可展示文本，`left` 列表与仓库错误都复用同一套转换。

## 性能考量

| 关注点 | 现有措施 | 影响 |
| --- | --- | --- |
| 仓库读取并发 | `skills()` 用 `Promise.all` 并行读取所有仓库 | 首屏等待取决于最慢的仓库，而非总和 |
| 重复请求 | `reading` 映射按仓库去重；`repoHeads` 按 `owner/repo@branch` 缓存 | 避免同一轮刷新重复下载或触发限流 |
| 网络缓存 | 副本保存 `etag` 与 `commit`，每日窗口由 `MARKET_KEPT_MS` 控制 | 未变更时无需重新下载 |
| 归档体积 | 下载 64 MB、解包 256 MB、超时 120 秒 | 防止异常仓库拖垮宿主 |
| 技能体积 | 单技能不超过 1000 个文件、50 MB；`SKILL.md` 只读前 256 KiB | 限制解析与内存占用 |
| 目录清理 | 只有超过 10 分钟宽限期且不在设置中的目录才删除 | 避免误删与频繁 IO |
| 插件写入 | 复用目标一致的符号链接；步骤插件按内容哈希复用目录 | 降低每次同步的链接重建成本 |
| 会话等待 | `sessionOptions` 等待 `syncing` | 启动后首批会话不会拿到空目录，代价是轻微等待 |
| 状态文件 | `JsonFile` 在内存中保留解析结果 | 列表读取无需反复读盘 |

可优化方向（基于现状的观察）：仓库较多时首屏仍会串行等待最慢的一个；`skillFiles` 对大型技能目录会一次性读取全部文件元数据，若技能数量继续增长，可考虑按需分页或缓存文件树。

## 排障指南

### 常见症状与定位

| 症状 | 可能原因 | 定位路径 |
| --- | --- | --- |
| 技能不在发现页 | 仓库读取失败、副本过期且离线 | 查看 `repositories[].error` 与 `stale` |
| 技能安装后不在会话 | 技能未启用（`on` 为假）、`agents` 不含当前 Agent、目录未落盘（`present` 缺失） | 检查设置记录与 `roots`/`sessionSkills` 过滤条件 |
| 内置技能消失 | 所属分组被禁用，或单项在 `disabledSkills` 中 | 检查 `isSkillDisabledByGroup` 与 `enabled` 标记 |
| 解析失败 | 首行不是 `---`、缺少闭合行、键名含非法字符、引号未闭合 | 用 `frontmatter` 的返回值为空来确认 |
| 名称为空或非法 | `name` 不符合 `SKILL_NAME` | 报错键 `marketSkills.badName` |
| 描述为空 | `description` 缺失或全为空白 | 报错键 `marketSkills.noDescription` |
| 技能被跳过并附原因 | 同一仓库内重名、目录超限、读取失败 | `repositorySkills` 返回的 `left` 列表 |
| `SKILL.md` 被截断 | 超过 256 KiB | 只读取前 `SKILL_MD_BYTES` 字节 |
| 覆盖 Agent 自有技能失败 | Agent 自有技能只读，Kettu 不写回 | 改为导入为托管技能，或用 `replace` 复制到托管库 |
| 冲突策略选错 | `check` 只返回冲突不落盘；`replace` 直接覆盖；`rename` 会改写 `name` | 重新调用导入并指定策略 |
| Windows 命令不可用 | shell 差异、执行策略、缺少链接权限 | 检查终端回显的 stderr 与退出码 |
| 命令超时或权限拒绝 | 目录不可写、需要管理员权限、网络超时 | 查看退出码与错误文本；归档下载超时为 120 秒 |
| 更新标记不出现 | `local` 来源不参与更新检测；`version` 为 `null` | 只用 catalog/github 来源比对分支头 |

### 契约—实现—测试对照

| 契约 | 实现 | 测试 |
| --- | --- | --- |
| 技能目录必须含 `SKILL.md` | `listedSkillDirs`、`skillDirs`、`previewLocalSkill`、`skillFiles`（[skill-catalog.ts:165-235](file://src/agent-host/marketplace/skill-catalog.ts#L165-L235)、[skills.ts:201-235](file://src/agent-host/marketplace/skills.ts#L201-L235)） | 归档与目录读取由 [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts) 覆盖；目录内未见技能专用测试 |
| frontmatter 顶层键解析正确 | `entries`、`scalar`、`joined`、`blockScalar`（[frontmatter.ts:5-128](file://src/agent-host/marketplace/frontmatter.ts#L5-L128)） | 目录内未见 frontmatter 专用测试 |
| 名称符合 `SKILL_NAME`，描述非空 | `skillFields`（[skill-catalog.ts:236-258](file://src/agent-host/marketplace/skill-catalog.ts#L236-L258)） | 目录内未见专用测试 |
| `SKILL.md` 与目录体积受限 | `SKILL_MD_BYTES`、`SKILL_LIMITS`、`TAR_LIMITS`（[skills.ts:75-95](file://src/agent-host/marketplace/skills.ts#L75-L95)） | [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts) |
| 同名技能不得重复出现 | `repositorySkills` 重名检测、`sameName`、`importExternalSkill`（[skill-catalog.ts:300-342](file://src/agent-host/marketplace/skill-catalog.ts#L300-L342)、[skills.ts:521-770](file://src/agent-host/marketplace/skills.ts#L521-L770)） | 目录内未见专用测试 |
| 导入冲突策略为 `check`/`replace`/`rename` | `importExternalSkill`（[skills.ts:601-770](file://src/agent-host/marketplace/skills.ts#L601-L770)） | 目录内未见专用测试 |
| 托管目录与设置保持一致 | `syncNow`、`prunable`（[skills.ts:201-260](file://src/agent-host/marketplace/skills.ts#L201-L260)、[skills.ts:1000-1085](file://src/agent-host/marketplace/skills.ts#L1000-L1085)） | 目录内未见专用测试 |
| 更新检测只对 catalog/github 生效 | `checkSkillUpdates`（[skills.ts:661-770](file://src/agent-host/marketplace/skills.ts#L661-L770)） | 目录内未见专用测试 |
| 内置技能按分组与单项开关启用 | `allKettuSkills`、`isSkillDisabledByGroup`、`BUILTIN_SKILL_GROUP`（[guide.ts](file://src/agent-host/guide/guide.ts)、[skills.ts:421-480](file://src/agent-host/marketplace/skills.ts#L421-L480)） | 目录内未见专用测试 |
| 终端命令在项目目录执行并回显结果 | `skill-terminal.ts` 与共享契约（[skill-terminal.ts](file://src/agent-host/marketplace/skill-terminal.ts)、[skill-terminal.ts（共享层）](file://src/shared/skill-terminal.ts)） | 目录内未见专用测试 |

> 说明：上表「测试」列只列出仓库中确实存在的文件；未列出的契约目前缺少专门的自动化测试，建议补充 frontmatter 边界、冲突策略、同步清理与更新检测的用例。

**章节来源**
- [skills.ts:421-480](file://src/agent-host/marketplace/skills.ts#L421-L480)
- [skills.ts:1000-1085](file://src/agent-host/marketplace/skills.ts#L1000-L1085)
- [frontmatter.ts:1-128](file://src/agent-host/marketplace/frontmatter.ts#L1-L128)
- [tarball.test.ts](file://src/agent-host/marketplace/tarball.test.ts)

## 结论

Kettu 的技能体系可以概括为「**文件即技能、宿主只做搬运与校验**」：

- `frontmatter.ts` 用最小可用的 YAML 子集读取名称、描述、允许工具与许可，非法或不完整时给出明确错误，而不是崩溃。
- `skill-catalog.ts` 用可配置的仓库清单与 `read`/`skip` 模式发现技能，按名称与描述推断场景分类，并对重名、超大、缺少描述的技能逐条记录原因。
- `skills.ts` 维护一个全局托管库：每日复核仓库副本、原子落盘、10 分钟宽限清理、按 Agent 路由下发、Claude Code 插件软链、更新检测与会话级点名。
- 终端模块只负责「按 Agent 生成受限命令并在项目目录执行」，结果以 stdout/stderr 与退出码回显，失败即回滚。
- 资源包与界面复用同一套安装与状态契约，使 Skills、Workflow、Agent 资源在安装层面保持一致。

使用建议：技能名保持全局唯一；`SKILL.md` 控制在 256 KiB 以内、技能目录控制在 1000 个文件与 50 MB 以内；项目专用技能通过本地导入进入托管库，或在工作流步骤中用 `step` 点名；Windows 环境优先使用目录复制或确认链接权限。技能产出的研究摘要、大盘复盘等内容仅供研究参考，不构成投资建议。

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
3. 若无冲突，调用 `importExternalSkill`，得到：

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

### 第三步：在会话中看到斜杠命令

- **Claude Code**：下一次 `sessionOptions` 会确保插件已写入，`skills/market-weekly` 软链指向托管目录，会话斜杠命令列表出现 `/market-weekly`。
- **Codex、Pi**：`skillRoots` 包含该技能的托管目录，Agent 扫描后加载。
- **OpenCode**：`OPENCODE_CONFIG_CONTENT` 的 `skills` 追加该目录，启动后加载。
- **被禁用的技能**：不进入 `roots`/`skillRoots`，因此不在斜杠命令列表出现，但托管文件与设置记录仍在。

### 第四步：修改后更新

1. 直接修改原目录中的 `SKILL.md`（例如补充输出模板说明）。
2. 在已安装库中触发重读，宿主调用 `reloadSkill`：`source === 'local'` 且原目录仍存在时，从原目录重新读取并 `keep` 覆盖；原目录已删除时退回托管目录读取。
3. 若修改了 `name`，托管目录内会出现新名称的技能子目录，列表与斜杠命令随之更新；名称仍须满足 `SKILL_NAME`。
4. 若该技能来自 GitHub 或精选仓库，则走另一条路径：`checkSkillUpdates` 比对分支头与 `version`，`hasUpdate` 为真时重新安装或重新导入。

### 终端回显示意

终端模块为当前 Agent 生成命令后，在项目目录执行并回显三类信息：

```
$ <宿主为当前 Agent 生成的安装/启用命令>
stdout: <命令标准输出，例如写入的插件或链接位置>
stderr: <标准错误；成功时为空>
exit code: 0
```

失败时的形态：

```
$ <宿主为当前 Agent 生成的安装/启用命令>
stdout: <可能为空的输出>
stderr: <权限被拒绝、命令不存在或执行策略阻止等原因>
exit code: 1
```

此时宿主不会把技能标记为已启用，会回滚到执行前状态，并把 stderr 与退出码写入日志与界面。若在 Windows 上反复失败，优先检查目标目录写权限、开发者模式与 PowerShell 执行策略，或改用本地导入的目录复制方式。