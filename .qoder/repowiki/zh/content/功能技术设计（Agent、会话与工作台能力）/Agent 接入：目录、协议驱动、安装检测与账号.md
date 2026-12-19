# Agent 接入：目录、协议驱动、安装检测与账号

<cite>
**本文档引用的文件**
- [catalog.ts](file://src/agent-host/catalog.ts)
- [drivers.ts](file://src/agent-host/drivers.ts)
- [driver.ts](file://src/agent-host/driver.ts)
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [agent-updates.ts](file://src/agent-host/agent-updates.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [api-key.ts](file://src/agent-host/api-key.ts)
- [agent-providers.ts](file://src/shared/agent-providers.ts)
- [providers/index.ts](file://src/agent-host/providers/index.ts)
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
</cite>

## 目录

1. [用户价值与功能边界](#用户价值与功能边界)
2. [入口与界面](#入口与界面)
3. [进程与模块](#进程与模块)
4. [数据模型](#数据模型)
5. [通信接口](#通信接口)
6. [存储与文件](#存储与文件)
7. [安全、错误与恢复](#安全错误与恢复)
8. [测试与排障](#测试与排障)
9. [契约文件、实现文件与关键测试文件](#契约文件实现文件与关键测试文件)

---

## 用户价值与功能边界

### 概念辨析：Agent、Harness、Driver

理解「Agent 接入」的第一步，是分清三个经常被混用的名词。它们在本仓库中各有明确定义，对应代码中不同的层次：

| 概念 | 含义 | 在产品中的位置 | 代码中的落点 |
| --- | --- | --- | --- |
| Agent | 产品层可选的智能体条目，如 Cline、Codex、OpenCode、Pi、Claude Code、ZCode，以及 ACP 通用代理。用户看到的是「选择哪个 Agent 来干活」。 | 新建会话/设置页的选项 | 每个 Agent 一个定义模块，汇总在目录里 |
| Harness | Agent 背后的实际运行入口与版本。它是真实被启动、被检测、被安装、被升级的那个可执行程序或包。 | 检测进度、安装窗口、版本兼容判断 | 定义中的 `launch`、`installs`、`cli`、`registryId` 等字段 |
| Driver | 把不同协议适配成统一会话模型的适配器。它负责把 Agent 所说的协议（ACP、SDK、RPC、app-server 等）翻译成 Kettu 统一的会话交互。 | 对用户基本透明，决定会话如何打开 | `drivers.ts` 中的驱动注册表与各协议目录下的 `driver` |

可以用一句话概括三者关系：**Agent 是用户的选择，Harness 是被执行的真实程序与版本，Driver 是连接两者的协议翻译层**。同一个 Harness 可以通过不同 Driver 暴露为不同协议；同一个 Driver 也可以服务多个 Agent 定义。

### 用户价值

- **可插拔的智能体生态**：约 50 个内置 Agent 定义，用户可挑选最合适的一个；新增 Agent 只需补齐定义、注册与驱动三处。
- **可管理的版本与安装**：Kettu 既可以使用用户本机已安装的 CLI，也可以在「运行时安装」自己的副本；安装与升级都受版本兼容清单约束，避免装到已知损坏的版本。
- **统一的账号与模型来源**：既支持官方账号登录，也支持绑定纯静态模型服务商（含用户自用的本地反向代理），并把 Key、模型列表、订阅/额度状态统一进服务商库。

### 功能边界

本章只描述仓库当前保留的 Agent 接入能力。以下能力**不属于**本章范围，也不应据此推断产品行为：

- 已移除的远端 Host、Daemon 与自动更新功能不在描述范围内；档案、预案、研究论点、研究摘要等均为本地文件，不存在远端服务。
- 涉及研究输出时须声明：**相关内容不构成投资建议**。

**Section sources**
- [catalog.ts:1-10](file://src/agent-host/catalog.ts#L1-L10)
- [drivers.ts:1-20](file://src/agent-host/drivers.ts#L1-L20)

---

## 入口与界面

Agent 接入在界面层有三处主要入口。它们都通过 Host 方法触发底层检测、安装、登录与模型刷新，界面本身不直接执行命令。

### 设置页的 Agent 区块

设置页按 Agent 列出条目，展示其名称、当前状态（是否安装、是否能找到 CLI、版本是否兼容）、当前账号与服务商绑定情况。用户可以在此：

- 触发「检测」以重新扫描本机 CLI 与运行时安装；
- 触发「安装/升级」进入安装窗口；
- 进行「登录/退出登录」，或填写 API Key；
- 配置该 Agent 的默认模型服务商来源（官方账号或某个已绑定服务商）；
- 查看订阅与额度状态。

### 新建会话时的 Agent 选择

新建会话时，用户选择一个 Agent。该选择决定：

- 使用哪个定义（进而决定 `protocol` 与 `launch`）；
- 是否需要先完成安装或登录；
- 会话默认采用的模型来源（来自 `AgentProvidersConfig.defaultSelection`）。

若某 Agent 尚未安装或检测不到 Harness，界面会引导进入安装/检测流程，而不是直接开始会话。

### 安装/检测进度窗口

安装与检测都是耗时操作，界面以进度窗口展示：

- 下载/安装的命令行预览（例如归档下载地址、Homebrew 或脚本安装命令）；
- 逐行输出与进度（下载字节数、解压、校验）；
- 失败原因与可操作的修复提示（例如网络失败、校验失败、版本不满足）。

进度与错误由 Host 以事件形式回传，界面只做渲染。

**Section sources**
- [catalog.ts:200-260](file://src/agent-host/catalog.ts#L200-L260)
- [agent-providers.ts:30-60](file://src/shared/agent-providers.ts#L30-L60)

---

## 进程与模块

### 总体结构

Agent 接入的实现集中在 `src/agent-host`，并向上依赖 `src/shared` 的共享契约，向下由主进程与渲染进程通过 Host 方法/事件协作。

```mermaid
graph TB
    subgraph "渲染进程 Renderer"
        SettingsUI["设置页 Agent 区块"]
        NewSession["新建会话 Agent 选择"]
        InstallWin["安装/检测进度窗口"]
    end

    subgraph "主进程与 Host 通道"
        HostMethods["Host 方法: 检测/安装/登录/模型刷新"]
        HostEvents["Host 事件: 进度/错误回传"]
    end

    subgraph "agent-host 核心"
        Catalog["目录 catalog.ts"]
        Agents["定义模块 agents/"]
        Drivers["驱动注册 drivers.ts"]
        DriverImpl["各协议驱动: acp/claude/codex/opencode/pi/cline/dsh/zcode"]
        Registry["ACP Registry registry.ts"]
        Manifest["兼容清单 harness-manifest.ts"]
        Versions["版本选择 harness-versions.ts"]
        Installers["安装器: binary/archive/uvx/adapter"]
        Detected["CLI 检测 installed-cli.ts"]
        Updates["升级检查 agent-updates.ts"]
        Providers["服务商库 providers/"]
    end

    subgraph "shared 契约"
        SharedProviders["agent-providers.ts"]
        SharedThread["thread: AgentId/HarnessId"]
    end

    SettingsUI --> HostMethods
    NewSession --> HostMethods
    InstallWin --> HostEvents
    HostMethods --> Catalog
    HostMethods --> Installers
    HostMethods --> Detected
    HostMethods --> Providers
    Catalog --> Agents
    Catalog --> Registry
    Catalog --> Manifest
    Catalog --> Versions
    Catalog --> Drivers
    Drivers --> DriverImpl
    Installers --> Registry
    Installers --> Versions
    Updates --> Registry
    Providers --> SharedProviders
    Catalog --> SharedThread
```

**图的来源**
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [drivers.ts:1-20](file://src/agent-host/drivers.ts#L1-L20)
- [registry.ts:1-20](file://src/agent-host/registry.ts#L1-L20)
- [harness-manifest.ts:1-20](file://src/agent-host/harness-manifest.ts#L1-L20)

### 注册机制：目录如何汇总约 50 个定义

`catalog.ts` 是 Agent 接入的「总目录」。它从 `agents/` 目录逐一导入每个 Agent 定义（每个文件导出一个常量，如 `CLAUDE_CODE`、`CODEX`、`OPENCODE`、`PI`、`CLINE`、`ZCODE` 等），再在 `buildCatalog()` 中按固定顺序组装成一个数组。该数组就是运行时可见的 Agent 列表；仅当主进程传入假 Agent 路径时，才追加一个测试用的 `fakeAgent`。

目录同时定义了每条定义共享的类型与辅助函数，包括：

- `LaunchKind`：启动方式（`package`、`binary`、`uvx`、`node-script`）；
- `AgentProtocol`：协议枚举（`acp`、`acp-folders`、`claude-sdk`、`cline-sdk`、`codex-app-server`、`dsh-sdk`、`opencode-server`、`pi-rpc`、`zcode-cli`）；
- `AgentDefinition`：单条 Agent 定义的完整字段（`registryId`、`protocol`、`launch`、`installs`、`cli`、`requiresNode`、`requiresUv`、`configVariable`、`mcpConfig`、`modelNotes` 等）；
- 辅助函数：`protocolOf`（默认协议为 `acp`）、`carriesAgents`（是否支持多 Agent 各自独立配置目录）、`configFolders`（计算每个 Agent 的配置目录）、`packageDir`、`displayCommand` 等。

值得注意的是，`catalog.ts` 在末尾对全部定义常量做了再导出，因此「定义仍从列出它的目录读取」，调用方无需直接深入 `agents/` 目录。

### 驱动注册：协议到适配器的映射

`drivers.ts` 维护一个 `DRIVERS` 表，把每个 `AgentProtocol` 映射到对应的驱动实现：

- `acp` → `ACP_DRIVER`
- `acp-folders` → `ACP_FOLDERS_DRIVER`
- `claude-sdk` → `CLAUDE_SDK_DRIVER`
- `cline-sdk` → `CLINE_SDK_DRIVER`
- `codex-app-server` → `CODEX_DRIVER`
- `dsh-sdk` → `DSH_DRIVER`
- `opencode-server` → `OPENCODE_SERVER_DRIVER`
- `pi-rpc` → `PI_DRIVER`
- `zcode-cli` → `ZCODE_DRIVER`

除固定映射外，`drivers.ts` 还提供两层选择逻辑：

1. `preferredProtocol`：当某 Agent 声明了「首选协议」（`preferred.protocol` 与其 `checked` 版本范围）时，若当前 Harness 版本落在已验证范围内或清单放行、且未被清单拦回、且此前未在该版本上启动失败，则改用首选协议；否则回退到定义声明的协议。
2. `protocolFor` / `driverOf`：在首选协议、覆盖项（测试用）、定义默认协议之间做出最终选择，并返回对应驱动。

`DriverOverrides` 允许测试替换某 Agent 的协议或某协议的驱动，而不改动生产注册表。

### 新增一个 Agent 需要同时改动的三处

根据上述结构，新增 Agent 必须同时完成三件事，缺一不可：

1. **定义**：在 `agents/` 下新增一个定义模块，导出一个 `AgentDefinition`（含 `id`、`name`、`registryId`、`launch`、`install` 等）。
2. **目录注册**：在 `catalog.ts` 中导入该定义，加入 `buildCatalog()` 的数组，并在末尾的再导出列表中登记。
3. **驱动或复用**：若该 Agent 使用已有协议，只需在定义中声明 `protocol`，`drivers.ts` 注册表已覆盖；若引入全新协议，则必须在 `AgentProtocol` 枚举中新增取值，在 `drivers.ts` 的 `DRIVERS` 表中注册新驱动，并实现对应驱动模块。

**Section sources**
- [catalog.ts:380-520](file://src/agent-host/catalog.ts#L380-L520)
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)

---

## 数据模型

### Agent 定义与启动方式

`AgentDefinition` 是整章的中心数据结构。下表列出关键字段及其作用：

| 字段 | 类型 | 作用 |
| --- | --- | --- |
| `id` | `HarnessId` | Agent 的唯一标识，同时决定其配置目录与文件夹名 |
| `name` | `string` | 展示名称 |
| `registryId` | `string` | 在 ACP Registry 中的条目 id |
| `protocol` | `AgentProtocol?` | 协议，缺省为 `acp` |
| `preferred` | `PreferredProtocol?` | 首选协议与其已验证版本范围 |
| `launch` | `LaunchKind` | 启动方式（见下） |
| `requiresNode` / `requiresUv` | `string?` | 所需 Node.js / uv 的最低版本 |
| `installs` | `BinaryInstalls?` | 厂商安装路径（Homebrew、脚本、WinGet、npm、归档） |
| `cli` | `AdapterCli?` | 用户本机 CLI 的适配描述 |
| `configVariable` / `configFlag` | 见定义 | 配置目录的迁移方式（变量或命令行标志） |
| `mcpConfig` | `{ project, listCommand? }?` | MCP 配置文件位置 |
| `modelNotes` | `ModelNote[]?` | 已知模型的价格与适用场景备注 |
| `reportsAccount` | `boolean?` | 启动时是否上报账号状态 |
| `readsContext` / `contextEstimates` | `boolean?` | 上下文构成读取与 token 估算能力 |

`LaunchKind` 有四种形态：

- `package`：从 npm 安装到数据目录，用用户 Node.js 运行；可带 `perSession`（每会话经会话路由单独进程）、`library`（不运行，由驱动加载入口模块）、`fromVendor`、`minimum`、`updates`、`command`、`installedAt`。
- `binary`：直接运行某命令，可带 `perSession`、`sessionFlag`、`sessionArgs`。
- `uvx`：以 `uvx <package>==<version> <args>` 运行，首次使用时安装。
- `node-script`：用 Electron 自带 Node.js 运行脚本，无需机器上有 Node.js。

### 安装路径的四种形态

`BinaryInstalls` 描述厂商安装路径，覆盖四条主要路线：

| 路径 | 关键字段 | 说明 |
| --- | --- | --- |
| 归档安装 `archive` | `fromVendor?`、`minimum?` | 从 ACP Registry 或厂商发布列表下载发布归档，由 Kettu 自行解压 |
| binary-install（厂商路线） | `brew`、`brewCask`、`script`、`winget`、`npm`、`npmTag`、`ignoreScripts`、`order` | 走 Homebrew、安装脚本、WinGet 或 npm 全局安装在用户机器上 |
| uvx-install | `uvx.json` 记录、`uvxFetchArgs` | 由 uv 缓存，Kettu 记录已获取的版本 |
| adapter-install | npm 安装到 `<userData>/agents`，`installed.json` | Kettu 自己的适配器副本，按版本目录隔离 |

`order` 字段可指定路由优先级，默认在归档存在时归档优先，随后是 macOS/Linux 的 Homebrew 与脚本，最后是 npm。

### 版本选择与兼容判断

`harness-versions.ts` 把三处版本信息合并成「应该安装哪个版本」：

- **兼容清单建议**（manifest）优先；
- 否则采用 ACP Registry 的版本（对跟随 Registry 的 Harness），且必须落在目录接受范围内；
- 再否则使用随应用打包的版本（`harness-versions.json`）。

`TargetRelease` 用 `source: 'manifest' | 'registry' | 'bundled'` 标注来源。`acceptsVersion` 判断某版本是否被目录接受：对厂商包使用 `updates` 范围；否则以 `minimum` 或（不跟随 Registry 时的）打包版本为下限。

**Section sources**
- [catalog.ts:95-230](file://src/agent-host/catalog.ts#L95-L230)
- [binary-install.ts:55-125](file://src/agent-host/binary-install.ts#L55-L125)
- [harness-versions.ts:30-170](file://src/agent-host/harness-versions.ts#L30-L170)

---

## 通信接口

Renderer 不直接运行命令；它通过 Host 方法触发操作，Host 再通过事件回传进度与错误。整体是一条「请求—进程—事件」的链路。

```mermaid
sequenceDiagram
    participant UI as "渲染进程界面"
    participant Host as "Host 方法"
    participant Cat as "目录 catalog"
    participant Inst as "安装器"
    participant Reg as "ACP Registry"
    participant Det as "CLI 检测"
    participant Prov as "服务商库"

    UI->>Host: 检测 Agent
    Host->>Cat: 读取定义与 launch
    Host->>Det: 查找本机 CLI / 运行时安装
    Det-->>Host: 找到的路径与版本
    Host-->>UI: 回传检测结果与错误

    UI->>Host: 安装 / 升级
    Host->>Reg: 拉取 Registry 列表
    Host->>Cat: 选择匹配的发布
    Host->>Inst: 执行安装（下载+校验/解压 或 调厂商路线）
    Inst-->>Host: 进度输出
    Host-->>UI: 进度事件
    Inst-->>Host: 完成或失败
    Host-->>UI: 结果事件

    UI->>Host: 登录 / 刷新模型
    Host->>Prov: 登录、拉取模型列表、读取额度
    Prov-->>Host: 账号与模型状态
    Host-->>UI: 回传状态
```

**图的来源**
- [registry.ts:225-269](file://src/agent-host/registry.ts#L225-L269)
- [archive-install.ts:105-140](file://src/agent-host/archive-install.ts#L105-L140)
- [installed-cli.ts:1-30](file://src/agent-host/installed-cli.ts#L1-L30)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)

### 检测

检测由 `installed-cli.ts` 承担。它在本机 PATH 上查找用户 CLI（如 Claude Code 的 `claude`、Codex 的程序、Antigravity 的 `agy`，或某 npm 包的命令），解析为可无 shell 直接启动的文件，运行 `--version` 解析出版本号，再与「最老可用版本」比较。检测还处理平台差异：

- Windows 下展开最多 3 层 `.cmd` / `.bat` shim，得到可直接启动的 `.exe` / `.com` 或目标文件；
- 非 Windows 下会额外查找 `~/.local/bin/<command>` 等厂商安装位置；
- 某些桌面 GUI 应用二进制会被拦截，此时尝试从桌面应用目录推导内置 CLI 入口（如 ZCode Desktop）。

### 安装

安装请求进入 `binary-install.ts` 生成安装计划（`InstallPlan`），再按计划执行：

- 归档路线：由 `archive-install.ts` 下载到临时目录、校验 SHA-256、解压、定位程序、最后记录 `installed.json`；
- 厂商路线：通过 brew、脚本、WinGet 或 npm 执行；
- uvx 路线：通过 `uvx` 获取并记录版本；
- 适配器路线：`adapter-install.ts` 用 npm 安装到数据目录。

### 登录与模型刷新

登录与模型刷新走服务商库 `providers/`。`ProviderLibraryService` 暴露 `list/get/presets/create/update/setKey/clearKey/remove/test/refreshBalance/syncModels/applyModelSync` 等方法；其中 `getSecretKey` 标注为「仅 Host 内部使用、绝不通过 RPC 暴露」。模型列表同步与连接测试由 `probe.ts` 提供（含 `testProviderConnection`、`modelsEndpointUrl`、`buildProviderAuthHeaders`），额度读取由 `balance.ts` 提供。

**Section sources**
- [installed-cli.ts:1-230](file://src/agent-host/installed-cli.ts#L1-L230)
- [binary-install.ts:125-230](file://src/agent-host/binary-install.ts#L125-L230)
- [archive-install.ts:1-140](file://src/agent-host/archive-install.ts#L1-L140)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)

---

## 存储与文件

Agent 接入涉及多类本地文件，全部存放在用户数据目录或工作区根目录，没有远端存储。

```mermaid
graph LR
    UserData["<userData>"]
    AgentsDir["agents/"]
    AdapterVer["<agentId>/<version>/installed.json"]
    ArchiveVer["<agentId>/<version>/installed.json (归档)"]
    Partial["<agentId>/.partial-*"]
    HarnessRoot["~/.kettu/harnesses/<agentId>/uvx.json"]
    Bundled["打包版本 harness-versions.json"]
    Settings["主机设置（agents/addedAgents）"]

    UserData --> AgentsDir
    AgentsDir --> AdapterVer
    AgentsDir --> ArchiveVer
    AgentsDir --> Partial
    HarnessRoot --> Bundled
    Settings --> AgentsDir
```

**图的来源**
- [adapter-install.ts:1-30](file://src/agent-host/adapter-install.ts#L1-L30)
- [archive-install.ts:30-60](file://src/agent-host/archive-install.ts#L30-L60)
- [uvx-install.ts:1-40](file://src/agent-host/uvx-install.ts#L1-L40)

### 版本安装目录与 `installed.json`

- 适配器（npm）与归档安装都把每个版本放在 `<userData>/agents/<agentId>/<version>/` 下。
- 一个版本是否「完整」由该目录中的 `installed.json` 决定，而不是目录本身；因此同一版本可以存在两份安装（例如带/不带 CLI）。
- 安装过程先写入带 `.partial-` 前缀的临时目录，成功后重命名；失败时临时目录可被清理，从而保证「版本目录要么完整，要么不存在」。
- `listInstalled` 按版本、再按安装时间排序（新版本优先），`compareInstalls` 定义该排序。

### 归档安装的原子性

`archive-install.ts` 的设计目标是原子：下载到 partial 目录、边写盘边计算 SHA-256、解压、按 Registry 指定的 `cmd` 定位程序（`programPath` 会拒绝绝对路径或逃逸出目录的路径）、最后才写记录。Registry 归档可能是 `.zip`、`.tar.gz`、`.tar.bz2`，也可能是裸可执行文件；因此使用运行时加载的 `decompress`，而不依赖系统 `tar`。

### uvx 版本记录

uvx 路线不复制包，而是让 uv 缓存；Kettu 只在 `~/.kettu/harnesses/<agentId>/uvx.json` 记录「已获取的版本」。记录写入同样是「先写临时文件再 rename」，保证整份或不存在。`uvxFetchArgs` 用 `--from <pkg>==<version> python --version` 先让 uv 拉取，从而避免记录一个 uv 无法获取的版本。

### 配置目录与设置

`configFolders` 依据主机设置中的 `agents[id].configDir` 与 `addedAgents`，为每个 Agent 计算独立配置目录（通过 `configVariable` 或 `configFlag` 迁移）。这样多个 Agent 可共用同一 Harness 而互不干扰。

### 打包版本清单

`harness-versions.json` 随应用打包，包含三部分：Registry 列表快照（`registry`）、Kettu 自持版本（`kettu`，按 Harness id）、以及兼容清单的签名信封（`manifest`）。`parseBundled` 会校验并只保留合法条目，`BUNDLED` 即本构建打包的版本。

**Section sources**
- [adapter-install.ts:1-150](file://src/agent-host/adapter-install.ts#L1-L150)
- [archive-install.ts:60-140](file://src/agent-host/archive-install.ts#L60-L140)
- [uvx-install.ts:1-53](file://src/agent-host/uvx-install.ts#L1-L53)
- [harness-versions.ts:30-115](file://src/agent-host/harness-versions.ts#L30-L115)
- [catalog.ts:430-460](file://src/agent-host/catalog.ts#L430-L460)

---

## 安全、错误与恢复

### ACP Registry 的字段白名单与稳定版本约束

`registry.ts` 只读取 Registry 允许的字段，且对关键值做严格校验：

- **列表大小上限**：列表应在 100 KB 量级，超过 `MAX_BYTES`（4 MB）直接判定不是列表；`readLimited` 边读边计数，超限即取消。
- **稳定版本号**：`STABLE_VERSION` 要求 `x.y.z` 的纯数字三段版本；因为该版本会进入安装目录名并触及 uvx 命令行，其他形式一律拒绝。
- **包名格式**：uvx 用 `UVX_PACKAGE`（支持 `==` 或 `@`），npm 用 `NPM_PACKAGE`（支持 scope 与 `@version`）；包名不匹配定义中的包名即拒绝。
- **HTTPS 强制**：归档下载地址必须是 `https:`。
- **SHA-256 校验**：`SHA256` 要求 64 位十六进制；缺少哈希时，除非显式允许 `unhashed`，否则拒绝。归档安装会在下载过程中计算哈希并与期望值比对。
- **归档类型识别**：`ARCHIVE_FILE` 识别 `.zip`、`.tar.gz`、`.tgz`、`.tar.bz2`、`.tbz2`；其余视为裸可执行文件（`bare`）。

`listingEntries` 会把列表裁剪为只含 `id`、`version`、`distribution` 的形态，落盘供离线启动使用。

### 兼容清单的签名与规则校验

`harness-manifest.ts` 的清单是「服务签名」的信封：`payload`（base64url 的 JSON）与 `signature`（Ed25519 签名）。校验流程：

1. 信封结构与长度上限（`MAX_PAYLOAD`）合法；
2. 在 `MANIFEST_KEYS`（当前与下一把公钥，允许轮换）之一下验签通过；
3. JSON 文档解析成功；
4. `sequence` 为安全正整数且不低于调用方要求的最小序列；
5. 每条规则字段类型合法，未知字段被丢弃。

规则字段包括 `supported`（可用范围）、`recommended`（推荐版本）、`broken`（不可用版本/范围）、`fallback`（首选协议不可用的版本）、`preferred`（超出已验证范围仍可采用首选协议的版本）、`sha256`（按 `<platform>-<arch>` 的归档哈希）。若某 Harness 的任一规则解析失败，该 Harness 整体被丢弃，避免半可靠的规则生效。

`ruleFor` 取第一条匹配当前 Kettu 版本的规则；`usable` 判定版本是否可用（未在 `broken` 且落在 `supported` 或未声明范围）；`isBroken` 单独判定是否被标记损坏。

### 安装路径与可执行文件路径校验

- `programPath` 保证归档内定位的程序位于解压目录内，拒绝绝对路径、空相对路径或 `..` 逃逸；`binEntry` 对 npm 包的入口也做同样的「必须在包目录内」校验。
- Windows 上，`startable` 与 `shimTarget` 只展开常规 shim（限制大小 `SHIM_LIMIT`，最多 3 层，防止环）；含自定义 `SET` 赋值的包装脚本不会被误拆解。

### Key 脱敏与日志 redact

- `api-key.ts` 的 `checkApiKey` 要求密钥是「单个、非空、无空白」的令牌（上限 4096 字符），并拒绝在 Key 表单里同时填写 `baseUrl` / `model`（这些应通过服务商配置）。
- 服务商库把密钥保存在内部，`getSecretKey` 明确标注「仅 Host 内部使用、绝不通过 RPC 暴露」，从而实现界面侧脱敏。
- 子进程输出经由 `TextRing` 环形缓冲区留存，配合 Host 事件回传，避免把完整密钥或大段输出直接暴露在界面。

### 网络与代理

Registry 与归档下载都通过代理感知的 fetch（`proxyFetch`）发起，沿用 Agent 环境的代理变量，与 npm 行为一致。`agent-updates.ts` 通过用户的 npm 查询最新版本，因此 `.npmrc`、镜像源与代理设置同样生效；离线类错误码（`ENOTFOUND`、`EAI_AGAIN`、`ECONNREFUSED` 等）会被识别为「离线」并给出可读提示。

### 失败与恢复

- 安装失败不会留下半成品：partial 目录与「整份或不存在」的记录写入保证可重试。
- 启动时若首选协议在某版本上失败过，`preferredProtocol` 不会再次选择它，而是回退到定义协议；清单拦回的版本也不会被选中。
- 旧版本会保留一份作为回退（`removeStaleInstalls` 保留「上一个」）。

**Section sources**
- [registry.ts:1-225](file://src/agent-host/registry.ts#L1-L225)
- [harness-manifest.ts:20-200](file://src/agent-host/harness-manifest.ts#L20-L200)
- [archive-install.ts:80-105](file://src/agent-host/archive-install.ts#L80-L105)
- [adapter-install.ts:65-110](file://src/agent-host/adapter-install.ts#L65-L110)
- [installed-cli.ts:140-230](file://src/agent-host/installed-cli.ts#L140-L230)
- [api-key.ts:1-54](file://src/agent-host/api-key.ts#L1-L54)
- [agent-updates.ts:25-110](file://src/agent-host/agent-updates.ts#L25-L110)
- [drivers.ts:36-58](file://src/agent-host/drivers.ts#L36-L58)

---

## 账号、模型与许可策略

### API Key、登录、模型列表、订阅与额度

账号能力分为两条主线：

1. **Agent 官方账号登录**：在设置页或安装窗口中发起，登录成功后 Host 上报账号状态（`reportsAccount`），订阅与额度通过服务商库的余额读取（`readProviderBalance` / `hasBalanceReader`）获取。
2. **API Key 与静态模型服务商**：厂商专属 Agent（如 Codebuddy Code）的 Key 通过 `api-key.ts` 写入其 `settings.json` 的 `env` 字段（如 `CODEBUDDY_API_KEY`），并在清理时只删除对应变量、必要时移除空 `env`。

模型列表与连接测试由 `providers/probe.ts` 负责；模型同步结果经 `applyModelSync` 写回服务商配置。`AgentProvidersConfig` 记录每个 Agent 的绑定（`bindings`，含 `mainModel`、`fastModel`、`subagentModel`、`contextWindow`、`terminal`）与新建会话默认来源（`defaultSelection`）。

`agent-providers.ts` 还定义了每个 Harness 原生支持的协议映射（`HARNESS_SUPPORTED_PROTOCOLS`，如 `claude-code` 仅 `anthropic`、`codex` 仅 `responses`、`opencode`/`pi` 支持 `anthropic`/`chat`/`responses`），并提供 `checkHarnessProviderCompatibility` 与协议转换偏好（`PROTOCOL_CONVERSION_PREFERENCE`），用于在会话进行中选择最合适的路由或衔接方式（`in-place`、`same-protocol`、`handoff`）。

### 「用户本机 CLI」与「运行时安装」两种策略

同一个 Agent 可能有两种来源，二者在许可与分发上策略不同：

| 维度 | 用户本机 CLI | 运行时安装（Kettu 自己的副本） |
| --- | --- | --- |
| 来源 | 用户在系统上自行安装的 CLI / 桌面应用内置 CLI | Kettu 从 npm、uvx 或发布归档安装到数据目录 |
| 检测 | `installed-cli.ts` 在 PATH 与厂商安装位置查找、解析、读版本 | 读取 `installed.json` / `uvx.json` 记录 |
| 版本判断 | 与「最老可用版本」及清单规则比对 | 由 `harness-versions.ts` 选择目标版本并按清单校验 |
| 许可与分发 | 遵循用户与厂商之间的许可；Kettu 不重新分发 | Kettu 按 Registry/清单分发并按官方来源安装 |
| 回退 | 版本不满足时提示安装/升级 | 保留上一版本作为回退 |

定义中的 `launch.command`、`installedAt`、`cli` 等字段正是「优先使用用户本机 CLI、条件满足时替代 Kettu 自带副本」的判定依据：只有当用户 CLI 版本落在 `updates` 范围内、不低于 `minimum`，且兼容清单未拦回时，才以其运行。

**Section sources**
- [api-key.ts:1-54](file://src/agent-host/api-key.ts#L1-L54)
- [agent-providers.ts:1-160](file://src/shared/agent-providers.ts#L1-L160)
- [providers/index.ts:1-49](file://src/agent-host/providers/index.ts#L1-L49)
- [installed-cli.ts:1-120](file://src/agent-host/installed-cli.ts#L1-L120)
- [harness-versions.ts:115-170](file://src/agent-host/harness-versions.ts#L115-L170)
- [catalog.ts:120-170](file://src/agent-host/catalog.ts#L120-L170)

---

## 测试与排障

### 常见问题与排查要点

| 现象 | 可能原因 | 排查与恢复 |
| --- | --- | --- |
| 检测不到 CLI | 未安装、PATH 未包含厂商安装目录、Windows shim 无法展开、命中的是桌面 GUI 二进制而被拦截 | 在设置页重新检测；确认 `~/.local/bin` 等目录；查看检测日志中的解析路径；对 ZCode 等尝试桌面内置 CLI 推导 |
| Harness 版本不满足 | 版本低于 `minimum`，或命中清单 `broken`，或不在 `supported` 范围 | 在安装窗口升级到推荐版本；查看清单规则；必要时回退上一版本 |
| 下载 403 / 校验失败 | Registry 拒绝、代理拦截、归档 SHA-256 不匹配、下载地址非 HTTPS | 检查代理与网络；确认 Registry 地址可达；校验失败时不要绕过哈希；重试安装 |
| 登录过期 | 官方账号令牌过期、厂商迁移账号（`movedAccounts`） | 重新登录；若提示账号已迁移，按引导到新 Harness 登录 |
| 代理导致网络失败 | 代理变量缺失/错误，npm 与 fetch 走不同代理配置 | 统一 Agent 环境的代理变量；确认 npm 镜像与 .npmrc；离线错误会显示为「离线」 |
| 首选协议不生效 | 版本超出 `checked`、被清单 `fallback`/`broken` 拦回、或该版本启动曾失败 | 查看协议选择日志；升级版本；回退到定义协议仍可正常打开会话 |

### 测试覆盖

仓库为 Agent 接入提供了较完整的单元测试。关键测试文件包括：

- `agents.test.ts`：覆盖 Agent 目录与定义行为；
- `harness-manifest.test.ts`：覆盖清单验签、规则解析与可用性判断；
- 与各子系统配套的测试（如安装、检测、服务商相关的 `.test.ts`）在对应目录内。

测试通过 `DriverOverrides` 替换协议或驱动，并使用假 Agent（`fakeAgent`）在隔离环境中验证会话打开、协议回退与安装记录，从而避免依赖真实网络与真实 CLI。

**Section sources**
- [agents.test.ts](file://src/agent-host/agents.test.ts)
- [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts)
- [drivers.ts:22-34](file://src/agent-host/drivers.ts#L22-L34)
- [catalog.ts:475-495](file://src/agent-host/catalog.ts#L475-L495)

---

## 契约文件、实现文件与关键测试文件

下表汇总本章涉及的三类文件，便于在阅读与维护时快速定位：

| 契约文件 | 实现文件 | 关键测试文件 |
| --- | --- | --- |
| [agent-providers.ts](file://src/shared/agent-providers.ts) | [catalog.ts](file://src/agent-host/catalog.ts) | [agents.test.ts](file://src/agent-host/agents.test.ts) |
| [harness-versions.json](file://src/agent-host/harness-versions.json) | [drivers.ts](file://src/agent-host/drivers.ts) | [harness-manifest.test.ts](file://src/agent-host/harness-manifest.test.ts) |
| [providers/index.ts](file://src/agent-host/providers/index.ts) | [driver.ts](file://src/agent-host/driver.ts) | [agent-providers.ts 相关测试](file://src/shared/agent-providers.test.ts) |
| — | [registry.ts](file://src/agent-host/registry.ts) | — |
| — | [harness-manifest.ts](file://src/agent-host/harness-manifest.ts) | — |
| — | [harness-versions.ts](file://src/agent-host/harness-versions.ts) | — |
| — | [installed-cli.ts](file://src/agent-host/installed-cli.ts) | — |
| — | [agent-updates.ts](file://src/agent-host/agent-updates.ts) | — |
| — | [binary-install.ts](file://src/agent-host/binary-install.ts) | — |
| — | [archive-install.ts](file://src/agent-host/archive-install.ts) | — |
| — | [adapter-install.ts](file://src/agent-host/adapter-install.ts) | — |
| — | [uvx-install.ts](file://src/agent-host/uvx-install.ts) | — |
| — | [api-key.ts](file://src/agent-host/api-key.ts) | — |

> 说明：Agent 档案、交易预案、研究论点与研究摘要等均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，不存在远端服务；涉及研究输出不构成投资建议。

**Section sources**
- [agent-providers.ts:1-30](file://src/shared/agent-providers.ts#L1-L30)
- [catalog.ts:1-60](file://src/agent-host/catalog.ts#L1-L60)
- [drivers.ts:1-70](file://src/agent-host/drivers.ts#L1-L70)
- [harness-versions.json](file://src/agent-host/harness-versions.json)