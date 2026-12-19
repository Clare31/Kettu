# Agent 注册表与命令安全

<cite>
**本文档引用的文件**
- [registry.ts](file://src/agent-host/registry.ts)
- [harness-manifest.ts](file://src/agent-host/harness-manifest.ts)
- [binary-install.ts](file://src/agent-host/binary-install.ts)
- [archive-install.ts](file://src/agent-host/archive-install.ts)
- [uvx-install.ts](file://src/agent-host/uvx-install.ts)
- [command-safety.ts](file://src/agent-host/command-safety.ts)
- [command-safety.test.ts](file://src/agent-host/command-safety.test.ts)
- [host-fs.ts](file://src/agent-host/host-fs.ts)
- [path-completion.ts](file://src/agent-host/path-completion.ts)
- [tool-gateway.ts](file://src/agent-host/tool-gateway.ts)
- [service-name.ts](file://src/agent-host/service-name.ts)
- [connection.ts](file://src/agent-host/claude/connection.ts)
- [permissions.ts](file://src/agent-host/claude/permissions.ts)
- [host-sessions.ts](file://src/agent-host/cline/host-sessions.ts)
- [service.ts](file://src/agent-host/artifacts/service.ts)
- [catalog.ts](file://src/agent-host/catalog.ts)
- [approvals.ts](file://src/agent-host/codex/approvals.ts)
- [sessions.ts](file://src/agent-host/sessions.ts)
- [agy-tools.ts](file://src/agent-host/acp/agy-tools.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)
- [find-command.ts](file://src/agent-host/find-command.ts)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [i18n.ts](file://src/agent-host/i18n.ts)
- [release-signature.ts](file://src/main/release-signature.ts)
- [update-keys.json](file://src/main/update-keys.json)
- [folder-name.ts](file://src/shared/folder-name.ts)
- [README.md](file://tools/harness-checks/README.md)
- [check.mjs](file://tools/harness-checks/check.mjs)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)
</cite>

## 目录

1. [引言：本章要回答的两个问题](#引言本章要回答的两个问题)
2. [ACP Registry 信任模型](#acp-registry-信任模型)
3. [安装通道安全](#安装通道安全)
4. [Harness 版本兼容](#harness-版本兼容)
5. [命令安全](#命令安全)
6. [路径安全](#路径安全)
7. [扩展指引：新增一个 Agent 的清单](#扩展指引新增一个-agent-的清单)
8. [排障指南](#排障指南)
9. [风险清单与加固检查表](#风险清单与加固检查表)
10. [结语](#结语)

## 引言：本章要回答的两个问题

Kettu 的 Agent 能力建立在一个朴素前提上：**Agent 不是随安装包一起编译进客户端的，而是从外部获取的**。这带来两条必须被约束的链路。

第一条是「外部代码如何被引入」。Agent 的程序可能来自 ACP Registry 列出的 npm 包、uvx 包或发布归档，也可能来自用户本机早已安装好的 CLI。引入过程涉及远端清单解析、下载、哈希校验、解压、落盘、版本选择等一系列步骤，每一步都可能被篡改或误导。

第二条是「Agent 请求的命令如何被拦截」。Agent 会请求执行 shell 命令、删除文件、修改权限。Kettu 并不自己执行决定，而是把请求交给用户审批；`command-safety.ts` 的职责是判断「这次允许能否被记忆成一条长期规则」，从而不让人在一次疏忽中永久放行 `rm -rf`。

两条链路的共同设计取向是**失败方向的不对称**：引入环节宁可不装，也不装来路不明的东西；命令判定宁可多问一次，也不留下一条能静默执行危险命令的常驻规则。

```mermaid
flowchart TD
    R["ACP Registry 清单<br/>registry.json"] --> P["parseRegistry<br/>条目白名单"]
    P --> RR["registryRelease<br/>平台键 · 稳定版本 · SHA-256"]
    RR -->|"归档"| AI["archive-install<br/>下载 → 校验 → 解压 → 原子落盘"]
    RR -->|"npm / uvx 包"| LAUNCH["catalog 启动计划"]
    M["harnesses.json<br/>Ed25519 签名信封"] --> VM["verifyManifest<br/>序列号防回滚"]
    VM --> VER["usable / isBroken / heldBack<br/>版本裁决"]
    VER --> LAUNCH
    AI --> RUN["启动 harness"]
    LAUNCH --> RUN
    RUN --> CS["command-safety<br/>命令文本判定"]
    CS --> GATE["审批阻断点<br/>权限请求"]
    GATE -->|"允许"| EXEC["执行工具"]
    GATE -->|"拒绝"| STOP["不执行"]
```

**图表源码**
- [registry.ts:99-190](file://src/agent-host/registry.ts#L99-L190)
- [harness-manifest.ts:135-169](file://src/agent-host/harness-manifest.ts#L135-L169)
- [archive-install.ts:248-344](file://src/agent-host/archive-install.ts#L248-L344)
- [command-safety.ts:90-101](file://src/agent-host/command-safety.ts#L90-L101)

## ACP Registry 信任模型

ACP Registry 是一份 HTTPS 上的 JSON 清单，列出各 harness 的 id、版本与分发方式。Kettu 把它当作**不可信的输入**处理：只读取 schema 允许的字段，其余一律丢弃；格式稍有偏差就整条拒绝，而不是「尽力而为地修补」。

### 清单来源与读取上限

清单地址固定在 `REGISTRY_URL`，指向 `https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json`。读取函数 `fetchRegistry` 做了四件事：

| 环节 | 行为 | 目的 |
| --- | --- | --- |
| 超时 | `AbortSignal.timeout(timeoutMs)`，并与调用方信号合并 | 防止卡死启动流程 |
| 重定向 | 注册表读取允许 `redirect: 'follow'` | CDN 常见跳转 |
| 状态码 | 非 2xx 立即报错，取消响应体 | 不解析错误页 |
| 体积 | `readLimited` 流式累计，超过 `MAX_BYTES` 立刻取消 | 防止内存被撑爆 |

`MAX_BYTES` 为 4 MiB。代码注释指出：正常清单不足 100 KB，一个远大于此的响应「不是清单」，因此直接丢弃。体积上限不是性能优化，而是**内容真实性的一道弱校验**——错误页、被替换的大文件、无限流都会被挡在解析之前。

超时、取消、离线三种失败被映射成三条可读文案（对应 `agent.update.registryTimeout`、`agent.update.stopped`、`agent.update.registryOffline`），HTTP 失败复用 `agent.binaryInstall.downloadFailed` 并带上状态码，解析失败则给出 `agent.update.registryUnreadable`。文案经 `i18n.ts` 的 `t()` 本地化，用户看到的是原因而不是堆栈。

**章节源码**
- [registry.ts:13-16](file://src/agent-host/registry.ts#L13-L16)
- [registry.ts:201-269](file://src/agent-host/registry.ts#L201-L269)
- [i18n.ts](file://src/agent-host/i18n.ts)

### 条目字段白名单

`parseRegistry` 只接受「对象且带字符串 id」的 `agents` 数组元素，产出 `id → 原始对象` 的映射。真正决定「读什么」的是 `registryRelease` 与 `listingEntries`：

| 接受的位置 | 接受的字段 | 校验 |
| --- | --- | --- |
| 顶层 | `id`、`version`、`distribution` | `id` 必须匹配 catalog 的 `registryId`；`version` 必须匹配稳定版本正则 |
| `distribution.npx` | `package` | 必须匹配 npm 包名正则，且包名与 catalog 完全一致 |
| `distribution.uvx` | `package` | 必须匹配 uvx 包名正则，包名按 PyPI 规范归一化后一致 |
| `distribution.binary["<platform>-<arch>"]` | `archive`、`cmd`、`args`、`sha256` | `archive` 必须 HTTPS；`sha256` 必须 64 位十六进制；`cmd` 非空；`args` 必须是字符串数组 |

`listingEntries` 是白名单的另一种表达：它把清单裁剪成「id + version + 只含 `npx.package` / `uvx.package` / `binary` 四字段」的结构，**未知字段在这里被丢弃而不是透传**。这段裁剪后的清单会被写到磁盘上，供没有网络时启动使用——也就是说，落盘的内容从构造上就不可能夹带客户端不认识的指令。

字段长度同样受限：版本号每段最多 9 位数字；`cmd` 不可为空；包名受正则约束。超长或越界的值不会「截断后使用」，而是让整个条目失败。原因很直接——版本号会进入安装目录名与 uvx 的命令行，包名会进入 npm 命令行，任何多余字符都可能改变命令语义。

**章节源码**
- [registry.ts:21-31](file://src/agent-host/registry.ts#L21-L31)
- [registry.ts:67-74](file://src/agent-host/registry.ts#L67-L74)
- [registry.ts:99-190](file://src/agent-host/registry.ts#L99-L190)
- [registry.ts:192-220](file://src/agent-host/registry.ts#L192-L220)

### 仅接受 HTTPS

`isHttps` 只判断 `new URL(url).protocol === 'https:'`，`http:`、`file:`、`data:` 一律不通过。归档的下载 URL 如果不满足，条目直接返回「不是通过 https 下载」。这一条拒绝掉两类攻击：明文传输被中间人替换，以及 `file://` 指向本机已有文件来伪装成「下载」。

manifest 的读取更严格：`fetchManifest` 使用 `redirect: 'error'`，拒绝任何重定向，并附带 `User-Agent` 让服务端区分应用与其它调用方。注册表允许跟随跳转而清单不允许，是因为清单携带签名，跳转只会增加攻击面而没有任何收益。

**章节源码**
- [registry.ts:86-92](file://src/agent-host/registry.ts#L86-L92)
- [harness-manifest.ts:234-253](file://src/agent-host/harness-manifest.ts#L234-L253)

### SHA-256 与稳定版本号

两个正则承担了大部分「格式即安全」的工作：

- `STABLE_VERSION = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/`：只接受 `1.2.3` 这种三段纯数字。
- `SHA256 = /^[0-9a-f]{64}$/i`：只接受 64 位十六进制。

稳定版本正则拒绝的东西比它接受的更多：`1.2.3-beta.1`（预发布）、`latest`（浮动标签）、`^1.2.0`（范围）、`1.2`（缺段）、`v1.2.3`（前缀）全部不通过。原因写在注释里——版本号会成为安装目录名并进入 uvx 命令行。如果允许 `latest`，安装目录就无法区分版本，回退和清理也就失去依据；如果允许 `^1.2.0`，同一台机器在不同时间会装到不同代码，却共用同一个目录。

归档哈希的缺失被区别对待：`sha256` 字段不存在时，只有调用方显式传入 `{ unhashed: true }`（首次安装场景）才放行，后续更新一律要求哈希。字段存在但格式不对（例如 `sha1:...`）则无论何时都拒绝，因为那是「清单说它有哈希，但它不是哈希」。

**章节源码**
- [registry.ts:21-24](file://src/agent-host/registry.ts#L21-L24)
- [registry.ts:160-190](file://src/agent-host/registry.ts#L160-L190)

### 名称一致性与包管理器归一化

仅校验格式还不够，还要校验「清单说的是不是同一件东西」。

- npm 包名必须与 catalog 的 `launch.package` **逐字相等**，允许 `@scope/name` 形式，版本写在 `@` 之后。
- uvx 包名经 `pypiName()` 归一化后再比较：小写化、把 `-_.` 连续段压成 `-`。因此清单写 `minion_code`、catalog 写 `minion-code` 会被认为是同一个包，而 `minion-core` 不会。
- 版本可以从包名里取（`==1.2.3` 或 `@1.2.3`），但取到后仍要再过一次稳定版本正则；没有写版本时退回条目顶层的 `version`。

这条约束挡住的是「同名替换」与「拼写近似」：清单不能把一个功能相似但实为第三方的包塞进 `registryId` 的位置。

`followsRegistry` 决定一个 Agent 的版本是否「听注册表的」：uvx 一律跟随；npm 包在非 `fromVendor` 时跟随；二进制在存在归档路由且非 `fromVendor` 时跟随。厂商自建分发（`fromVendor`）的条目由厂商发布列表驱动，注册表不参与版本决策。

**章节源码**
- [registry.ts:46-60](file://src/agent-host/registry.ts#L46-L60)
- [registry.ts:77-79](file://src/agent-host/registry.ts#L77-L79)
- [registry.ts:118-152](file://src/agent-host/registry.ts#L118-L152)

### 解析失败时的降级策略

降级的原则是：**降级到「不使用这份数据」，而不是「部分使用这份数据」**。

| 失败点 | 结果 | 用户可见后果 |
| --- | --- | --- |
| 网络不可达 / 超时 / 取消 | 抛出本地化错误 | 更新检查失败；已安装的 harness 仍可启动 |
| HTTP 非 2xx | 抛出带状态码错误 | 同上 |
| 响应超过上限 | `readLimited` 返回 null，进而报「不可读」 | 同上 |
| JSON 语法错误 | `agent.update.registryUnreadable` | 同上 |
| 顶层结构不对（非对象 / `agents` 非数组） | `parseRegistry` 返回 null | 同上 |
| 单个条目字段不合规 | 只让该条目失败，其余条目可用 | 该 Agent 无法从注册表获得版本，但仍可能用随包版本或本机 CLI |

「已安装的 harness 仍可启动」依赖两条本地数据：一是随包固定版本表 `harness-versions.json`（配合 `harness-versions.ts` 的版本排序与陈旧安装清理），二是上一次成功读取后落盘的裁剪清单。catalog 的启动类型注释明确写着：版本来自 Registry 或随包版本，二者都在本地可用，因此注册表离线不会让整个产品停摆。

**章节源码**
- [registry.ts:222-269](file://src/agent-host/registry.ts#L222-L269)
- [registry.ts:192-220](file://src/agent-host/registry.ts#L192-L220)
- [catalog.ts:88-101](file://src/agent-host/catalog.ts#L88-L101)
- [harness-versions.json](file://src/agent-host/harness-versions.json)

## 安装通道安全

安装分三条通道：自己下载归档并解压、交给厂商的官方路由（Homebrew、安装脚本、WinGet、npm），以及 uvx 的版本记录。三者共享同一条纪律：**命令行的每一个词都来自 catalog，用户输入与网络内容都不进入命令行**。

### 归档安装：下载、校验、解压、原子落盘

`archive-install.ts` 的整体流程是一个「要么完整、要么不存在」的事务。

```mermaid
sequenceDiagram
    participant Cat as "catalog / registryRelease"
    participant Arch as "archive-install"
    participant Net as "proxy-fetch"
    participant Disk as "本地磁盘"
    Cat->>Arch: "version, url, sha256, cmd, args"
    Arch->>Disk: "在 <root>/<agentId> 下建随机 partial 目录"
    Arch->>Arch: "programPath 预校验 cmd 是否落在目录内"
    Arch->>Net: "GET 归档（继承代理环境变量）"
    Net-->>Arch: "响应流"
    Arch->>Disk: "写 .download（权限 0600），边写边算 SHA-256"
    Arch->>Arch: "与清单哈希比对，不匹配即失败"
    Arch->>Disk: "decompress 解压到 partial"
    Arch->>Arch: "确认程序确实是一个文件"
    Arch->>Disk: "最后写入 installed.json"
    Arch->>Disk: "partial 重命名为 <version>"
    Arch-->>Cat: "返回 InstalledArchive"
```

**图表源码**
- [archive-install.ts:248-344](file://src/agent-host/archive-install.ts#L248-L344)
- [archive-install.ts:89-97](file://src/agent-host/archive-install.ts#L89-L97)
- [archive-install.ts:132-175](file://src/agent-host/archive-install.ts#L132-L175)

关键设计点逐条说明：

1. **落盘位置**：`<userData>/agents/<agentId>/<version>/`。`binary-install.ts` 中归档计划把程序所在目录算作 `join(root, agentId, version, dirname(cmd))`，其中 `root` 即 `<userData>/agents`。安装物不进入系统目录，也不进入项目目录，卸载即删目录。
2. **下载权限与哈希同步**：下载流先写入 `<partial>.download`，`createWriteStream` 的 `mode: 0o600` 保证下载过程中文件不可被同机其他用户读取。哈希在同一个 `data` 事件里累加，避免「先写盘再读一遍算哈希」造成的二次 IO 与时间窗口。
3. **哈希不匹配即失败**：错误文案 `agent.binaryInstall.hashMismatch` 同时给出期望值与实测值，便于排障。
4. **程序路径约束（防 Zip Slip 的核心）**：`programPath(dir, cmd)` 先用 `resolve` 求出绝对路径，再用 `relative(dir, program)` 判断结果是否以 `..` 开头或本身为绝对路径；`cmd` 自身是绝对路径、或解析后为空（即指向目录本身），同样抛错 `agent.binaryInstall.programOutside`。这个检查在**下载之前**就执行一次，因此清单里一个越界的 `cmd` 连网络请求都不会发出；解压之后再用 `isFile` 确认程序存在。
5. **解压器选择**：`loadDecompress` 通过动态 `import('decompress')` 在运行时加载。原因写在注释里——该库按名字在运行时选择格式处理器，打包器无法静态跟随。注册表可能给出 `.zip`、`.tar.gz`、`.tar.bz2`，而系统 `tar` 既不能读 `.zip`，在 Linux 上也可能缺少 bzip2 支持，所以不能复用系统命令。
6. **裸可执行文件**：当 URL 不以归档扩展名结尾时（`registryRelease` 会打上 `bare` 标记，例如某些条目的 Linux/Windows 直发二进制），不经过解压，直接把下载文件重命名为程序路径，并在非 Windows 平台 `chmod 0o755`。
7. **原子性与幂等**：`installed.json` 最后写入，重命名使用 `renameWithRetry`。因此一个版本目录「有记录」等价于「安装完成」。若目标版本目录已存在且记录完整，直接复用并删掉 partial；记录不完整则删掉旧目录重装。失败或取消时清理 partial 与下载文件。
8. **旧版本保留**：`removeStaleArchives` 依据 `harness-versions.ts` 的 `staleInstalls` 清理，保留前一版作为回退目标；任何没有安装记录的目录不会被误删。

需要如实说明的边界：上述路径约束保证的是**最终可执行程序**位于安装目录内。归档内部各条目是否包含越界路径，取决于 `decompress` 的解压实现，Kettu 并未逐条校验归档条目。这一点已列入本章末尾的风险清单。

**章节源码**
- [archive-install.ts:1-27](file://src/agent-host/archive-install.ts#L1-L27)
- [archive-install.ts:89-97](file://src/agent-host/archive-install.ts#L89-L97)
- [archive-install.ts:132-195](file://src/agent-host/archive-install.ts#L132-L195)
- [archive-install.ts:197-246](file://src/agent-host/archive-install.ts#L197-L246)
- [archive-install.ts:248-344](file://src/agent-host/archive-install.ts#L248-L344)
- [binary-install.ts:205-232](file://src/agent-host/binary-install.ts#L205-L232)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [harness-versions.ts](file://src/agent-host/harness-versions.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)

### 厂商路由：脚本、Homebrew、WinGet、npm

`binary-install.ts` 把安装抽象成「计划」：每个计划有 id、展示用命令行、是否可用、真正要运行的 `{ program, args }`，以及所用工具。

**下载源校验**：非归档路由不直接下载，而是调用厂商自己的安装器：`brew install [--cask] <formula>`、`curl -fsSL <script> | bash`、`winget install --id <pkg> -e`、`npm install -g <pkg>@<tag>`。这些 URL、包 id、formula 名全部来自 catalog 常量，**没有任何用户输入被拼接进命令行**。

**脚本路由的失败语义**：`scriptPlan` 生成 `set -o pipefail; curl -fsSL <url> | bash`。之所以关心 pipefail，是因为 `curl` 失败时不能让 `bash` 拿着空输入「成功」退出——否则一次网络故障会被当成安装成功。当 `scriptShell` 是 `sh`（如某些系统上较老的 dash 不保证 pipefail）时，改为先取到变量、再喂给 shell，保证「只有下载成功才执行」。

**权限与交互**：WinGet 计划在真正运行时追加 `--disable-interactivity`，因为安装过程没有终端可供停下来提问；npm 计划在可用时追加 `NPM_GLOBAL_FLAGS`（`--no-fund`、`--no-audit`、`--no-update-notifier`、`--loglevel=http`），使输出可控且不因网络检查而阻塞。

**是否跳过安装脚本**：catalog 可以声明 `ignoreScripts`，此时 npm 路由加上 `--ignore-scripts`，与厂商自己的安装命令保持一致。这减少了一次「安装期任意代码执行」的机会，但也意味着某些依赖需要自行探测。

**落盘位置**：`routeFolder` 说明各路由把程序放到哪里——Homebrew 放在 `brew` 同级的 `bin`；脚本路由放在从 home 起算的 `scriptBin`（Windows 用 `scriptHomeWin`）；npm 放在 `npm prefix -g`（Windows 在 prefix 本身，其它平台在 `prefix/bin`）；WinGet 未知（返回 null）；归档路由就是前面算出的版本目录。

**来源识别**：`installMethodOf` 通过路径特征反推程序是怎么装上的——`/Cellar/<formula>/` 判为 brew，`/Caskroom/` 判为 brew cask，`/winget/` 判为 winget，`node_modules/<pkg>/` 之上若是 `install/global` 判为 bun、`global` 判为 yarn、`lib/node_modules` 判为 npm、`global/5` 或 `global/v11` 判为 pnpm，脚本目录（含 `XDG_DATA_HOME` 变体与 `scriptExtraHomes`）判为 script。识别结果决定「更新走哪条路」，避免用 npm 去更新一个 Homebrew 管理的程序。

**依赖工具探测**：`installPlans` 通过 `find-command.ts` 的 `findCommand` 依次查找 `brew`、`bash`/`sh`、`curl`、`winget`、`npm`，找不到就把计划标为不可用，而不是让用户点下去才失败。

**路由排序**：注册表提供归档时归档优先；否则 macOS/Linux 依次是 Homebrew、脚本；Windows 是 manifest 更新或 WinGet；npm 兜底。catalog 可用 `order` 覆盖排序，未列出的计划排到最后。

**章节源码**
- [binary-install.ts:1-14](file://src/agent-host/binary-install.ts#L1-L14)
- [binary-install.ts:57-118](file://src/agent-host/binary-install.ts#L57-L118)
- [binary-install.ts:120-170](file://src/agent-host/binary-install.ts#L120-L170)
- [binary-install.ts:175-290](file://src/agent-host/binary-install.ts#L175-L290)
- [binary-install.ts:291-330](file://src/agent-host/binary-install.ts#L291-L330)
- [binary-install.ts:332-430](file://src/agent-host/binary-install.ts#L332-L430)
- [find-command.ts](file://src/agent-host/find-command.ts)

### uvx 版本记录：把浮动挡在命令行之外

uvx 的版本由 uv 自己管理，Kettu 不接管缓存，只记录「用户更新到哪个版本」。

- 记录文件为 `<harnesses root>/<agentId>/uvx.json`，注释指明该根目录是 `~/.kettu/harnesses`。
- 写入前用 `PLAIN_VERSION = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/` 校验，不匹配直接抛错。原因与注册表一致：这个字符串会进入 `uvx --from <pkg>==<version>` 命令行。
- 读取时同样校验；文件损坏、字段类型不对、版本不合法，一律返回 null，于是启动回退到 catalog 的固定版本，而不是拿一个可疑字符串去拼命令行。
- 写入是原子的：先写 `.uvx.json-<随机hex>`，再 `rename` 覆盖；失败删除临时文件。
- `uvxFetchArgs(package, version)` 生成 `['--from', '<pkg>==<version>', 'python', '--version']`：用环境自带的 Python 触发 uv 把包取进缓存，但**不启动 Agent**。这样「记录版本」与「版本确实可取」绑定在一起，避免记录一个 uv 根本取不到的版本。

**章节源码**
- [uvx-install.ts:10-53](file://src/agent-host/uvx-install.ts#L10-L53)
- [registry.ts:118-134](file://src/agent-host/registry.ts#L118-L134)

### 为什么 Claude Agent SDK / Codex / Cline 走运行时安装或本机 CLI

从 catalog 的类型设计与安装代码可以还原出这条边界的成因。

| 观察到的机制 | 代码依据 | 含义 |
| --- | --- | --- |
| 包可以标记为 `library`，由 driver 把入口模块加载进 agent host | `LaunchKind` 的 `package` 分支注释 | SDK 不作为独立可执行程序分发，而是在运行时从 npm 取到用户数据目录后被加载 |
| 包可以标记 `fromVendor`，版本不跟随注册表 | `LaunchKind` 注释、`followsRegistry` | 厂商自建发布节奏，Kettu 不替它决定版本 |
| 用户自己的 CLI 可以顶替 Kettu 的安装 | `command`、`installedAt`、`updates`、`minimum` 字段注释；`installed-cli.ts` 的 `checkCli` / `findInstalledCli` / `CLI_FILES` | 只要版本落在许可区间且 manifest 未拦，就直接使用本机程序 |
| 归档路由可分 `fromVendor`，且「不跟随更新」 | `ArchiveRoute` 注释 | 厂商自有发布列表与注册表条目可以是两套来源 |
| 安装路由只搬厂商产物，不做二次打包 | `binary-install.ts` 头部注释 | 安装的是 Homebrew formula、脚本、WinGet 包、npm 包或官方归档 |
| 协议有专门的兼容性检查脚本 | `tools/harness-checks/` 下的 `claude-code.mjs`、`cline-sdk.mjs`、`codex-schema.mjs` | 检查的是协议字段与事件形状，而不是重新实现客户端 |

由此可以说明这类组件为何采取「运行时安装」或「使用本机 CLI」，而不是被塞进 Electron 安装包：

1. **许可与再分发边界**。Claude Agent SDK、Codex、Cline SDK 这类组件由各自厂商发布并维护，其许可条款约束的是「谁能把它的代码放进自己的分发包」。Kettu 选择在安装期从 npm、PyPI 或厂商官方渠道取包，或直接使用用户已经合法安装的 CLI，就把再分发的责任留在厂商侧，自己不承担「把第三方运行时打进客户端」的义务。代码层面体现为：catalog 只承载「怎么启动」，不承载第三方代码本体；`fromVendor` 明确表示版本与发布节奏归厂商。
2. **更新与安全补丁的时效**。SDK 与 CLI 更新频繁，若随客户端打包，用户拿到的补丁要等下一次客户端发版。运行时安装让「Kettu 版本」与「harness 版本」解耦，manifest 只需声明兼容区间。
3. **体积与平台矩阵**。同一 SDK 需要在多个平台与架构上分发，运行时取包可以由包管理器负责平台选择（`archiveKey` 只在自己下载归档时才需要）。
4. **协议兼容性的可控性**。不打包不等于放任：catalog 的 `preferred.checked` 声明「在哪段版本上验证过首选接口」，manifest 再用 `supported` / `broken` / `fallback` / `preferred` 细化，`tools/harness-checks/` 的脚本负责在 CI 或本地验证协议形状。安全性由「版本裁决 + 协议检查」承担，而不是由「内置一份拷贝」承担。

因此当用户看到 Kettu「下载了一个 SDK」，实际发生的事情是：Kettu 把 npm/PyPI 客户端指向厂商的包，或者干脆调用 `~/.local/bin/claude` 这类已存在的程序。前者受注册表与哈希约束，后者受本机版本区间与 manifest 约束。

**章节源码**
- [catalog.ts:88-150](file://src/agent-host/catalog.ts#L88-L150)
- [catalog.ts:150-180](file://src/agent-host/catalog.ts#L150-L180)
- [binary-install.ts:29-55](file://src/agent-host/binary-install.ts#L29-L55)
- [installed-cli.ts](file://src/agent-host/installed-cli.ts)
- [README.md](file://tools/harness-checks/README.md)

## Harness 版本兼容

注册表回答「有哪些版本」，manifest 回答「哪个版本能用」。后者是 Kettu 自己维护、自己签名的文档，因此可以表达比注册表更细的规则。

### 清单结构与签名

`harnesses.json` 由下载服务签名，地址为 `https://download.kettu.sh/harnesses.json`。文档本体是 `{ sequence, updatedAt, harnesses }`，但传输与落盘使用「信封」形式：

- `payload`：文档 JSON 的 base64url。
- `signature`：对 payload 字节的 Ed25519 签名（base64url）。

`MANIFEST_KEYS` 同时接受 `current` 与 `next` 两把公钥（来自 `src/main/update-keys.json`），因此轮换密钥不会让旧客户端立刻失效。验签由 `src/main/release-signature.ts` 的 `verifySignature` 完成，与发布签名共用同一套实现。

`verifyManifest` 的顺序是：结构检查 → 长度与 base64url 字符检查 → 验签 → JSON 解析 → 文档结构检查 → 序列号检查。**验签在解析之前**，因此不可信字节永远不会进入 JSON 解析器；`sequence` 必须不小于调用方给的 `minSequence`，用于防回滚——攻击者即使拿到一份旧的合法签名文档，也无法让客户端退回已知有问题的规则集。

**章节源码**
- [harness-manifest.ts:14-57](file://src/agent-host/harness-manifest.ts#L14-L57)
- [harness-manifest.ts:135-186](file://src/agent-host/harness-manifest.ts#L135-L186)
- [release-signature.ts](file://src/main/release-signature.ts)
- [update-keys.json](file://src/main/update-keys.json)

### 规则如何声明可用版本区间

每条规则以 **Kettu 版本** 为键（`kettu` 字段是一个 npm range），规则内部再约束 **harness 版本**：

| 字段 | 类型 | 语义 |
| --- | --- | --- |
| `kettu` | 范围 | 这条规则适用于哪些 Kettu 版本；按规则在数组中的顺序取第一条命中的 |
| `supported` | 范围 | 哪些 harness 版本可用；缺省表示不限 |
| `recommended` | 精确版本 | 建议升级/降级到的版本 |
| `broken` | 版本或范围数组 | 明确不可用的版本 |
| `fallback` | 范围 | 这些版本不能使用首选接口，退回 harness 的另一套接口 |
| `preferred` | 范围 | 超出 catalog 验证区间、但允许继续使用首选接口的版本 |
| `sha256` | `<平台>-<架构>` → 哈希 | 归档哈希，键形如 `darwin-aarch64`，与注册表一致 |

版本与范围的合法性用 node-semver 校验：`valid(v) === v` 且长度不超过 128；范围用 `validRange(range, { includePrerelease: true })`。预发布被显式包含，因为 harness 经常以预发布形式发布修补。

裁决函数只有三个：

- `ruleFor(manifest, harnessId, kettuVersion)`：取第一条 Kettu 版本命中的规则；无规则返回 null。
- `isBroken(rule, version)`：版本是否落在 `broken` 里。
- `usable(rule, version)`：不 broken，且满足 `supported`（若声明）。无规则视为可用。

另外两个函数服务于「接口选择」而不是「能否启动」：`heldBack` 判断版本是否落在 `fallback`（改用备用接口），`letThrough` 判断版本是否落在 `preferred`（允许超出 catalog 验证区间继续用首选接口）。

**章节源码**
- [harness-manifest.ts:27-47](file://src/agent-host/harness-manifest.ts#L27-L47)
- [harness-manifest.ts:59-111](file://src/agent-host/harness-manifest.ts#L59-L111)
- [harness-manifest.ts:188-217](file://src/agent-host/harness-manifest.ts#L188-L217)

### 未知字段与前向兼容

`readRule` 的注释点明了取舍：**不认识的字段被忽略，而不是让整条规则作废**。这样服务端可以先上线新字段，旧客户端仍能读取旧字段并正常工作。

但「字段认识但值不合法」是另一回事：`kettu` 不是合法范围、`supported` 不是范围、`recommended` 不是精确版本、`broken` 含非版本值、`sha256` 的键不符合 `<平台>-<架构>` 形状或哈希不是 64 位十六进制——任一情况返回 null。`readDocument` 进一步规定：某个 harness 的规则数组中只要有一条解析失败，**整个 harness 被丢弃**。宁可这条 harness 没有规则（也就没有限制），也不使用半套规则——半套规则可能恰好漏掉 `broken`，让已知有问题的版本继续被选中。

`readDocument` 还对 id 施加 `^[a-z0-9][a-z0-9-]{0,63}$`，对归档键施加长度受限的 `^[a-z0-9]{1,16}-[a-z0-9_]{1,16}$`。这与注册表的做法一致：键会参与路径与命令构造，形状必须先被钉死。

**章节源码**
- [harness-manifest.ts:69-133](file://src/agent-host/harness-manifest.ts#L69-L133)

### 检测本机版本、拒绝不兼容与升级路径

检测本机 harness 版本的工作由 catalog 承担：二进制程序在启动前探测版本，归档安装从 `installed.json` 里读到确切的 registry 版本，uvx 从 `uvx.json` 读记录版本（不合法则回退固定版本），npm 包读取已安装包版本。得到版本后进入裁决：

1. `ruleFor` 找到适用规则；
2. `usable` 为 false（broken 或不满足 supported）→ 不启动该版本；
3. `recommended` 给出应该换到的版本，安装通道（注册表/厂商路由）负责实际获取；
4. `isBroken` 为真但 `supported` 未声明时，同样按「不可用」处理；
5. 版本在 `supported` 内但落在 `fallback` → 仍可启动，但改用该 harness 的备用接口；
6. 无命中规则 → 不做限制，使用 catalog 的 `preferred.checked` 区间作为默认判断。

升级路径因此有两条：**换版本**（按 `recommended` 或 `supported` 重装/更新 harness）与**换接口**（按 `fallback` 降级协议）。对用户来说，前者表现为「更新/重装」，后者表现为「同一版本换一种连接方式」，两者都不需要修改 Kettu 本身。

**章节源码**
- [harness-manifest.ts:188-211](file://src/agent-host/harness-manifest.ts#L188-L211)
- [catalog.ts:150-180](file://src/agent-host/catalog.ts#L150-L180)
- [uvx-install.ts:16-28](file://src/agent-host/uvx-install.ts#L16-L28)
- [archive-install.ts:197-236](file://src/agent-host/archive-install.ts#L197-L236)

## 命令安全

`command-safety.ts` 不执行命令，也不决定是否执行。它只回答一个问题：**这条命令行，如果被记住成一条长期允许规则，会不会让人在不被询问的情况下跑掉危险的东西？**

这个定位决定了它全部的设计取舍，文件头注释写得很直白：判错成「安全」会持久化一条允许规则，从此静默执行；判错成「不安全」只是让用户多点一次允许。因此不确定性一律倒向不安全。

### 解析先行：commandSteps

判定之前先把命令行拆成「步骤 → 词」。`commandSteps` 的规则是：

| 输入 | 结果 |
| --- | --- |
| `&&`、`\|\|`、`;`、`\|` | 分隔步骤 |
| 单引号 | 原样取到下一个单引号；未闭合则整条失败 |
| 双引号 | 支持有限转义；遇到 `$`、反引号、`!` 或控制字符则整条失败 |
| 反斜杠（POSIX） | 转义下一个字符；在 PowerShell 中是普通字符 |
| `&` 单独出现、`;;`、`\|&` | 整条失败（后台作业、空步骤） |
| 未加引号的 `$`、反引号、`(`、`)`、`{`、`}`、`<`、`>`、`!`、`*`、`?`、`[`、`]` | 整条失败（展开、子 shell、分组、重定向、通配） |
| 行首 `#` | 整条失败（注释可能截断真实命令） |
| 控制字符 / 换行 / DEL | 整条失败 |
| 空命令、只有分隔符 | 失败 |

返回 null 表示「读不懂」，读不懂按不安全处理。这一层挡住的是「用语法把真实命令藏起来」：`echo $(rm -rf x)` 在 POSIX 下不是「echo 一段文本」，而是子 shell 执行，解析器拒绝为它背书。

**章节源码**
- [command-safety.ts:10-81](file://src/agent-host/command-safety.ts#L10-L81)

### 规则分类

判定主体是 `unsafeArgs`：先取命令名（去掉路径、`exe/cmd/bat/com/ps1` 后缀、转小写），再按名字分派。

| 类别 | 代表成员 | 判定要点 |
| --- | --- | --- |
| 破坏性删除与磁盘操作 | `rm`、`rmdir`、`unlink`、`shred`、`srm`、`dd`、`mkfs`、`newfs`、`format`、`truncate`、`wipefs`、`fdisk`、`sfdisk`、`parted`、`diskutil`、`diskpart`、`rimraf`、`trash`；PowerShell 的 `del`、`erase`、`rd`、`Remove-Item`、`ri`、`Clear-Content`、`Clear-Item`、`Format-Volume`、`Clear-Disk`、`Remove-Partition` | 一律不安全，不管参数 |
| 提权 | `sudo`、`su`、`doas`、`gsudo`、`run0`、`pkexec`、`runas` | 一律不安全 |
| 权限与所有权 | `chmod`、`chown`、`chgrp`、`chattr`、`chflags`、`setfacl`、`icacls`、`takeown` | 一律不安全 |
| 进程与电源 | `kill`、`killall`、`pkill`、`taskkill`、`Stop-Process`、`shutdown`、`reboot`、`halt`、`poweroff`、`Stop-Computer`、`Restart-Computer` | 一律不安全 |
| 间接执行 / 语义不透明 | `eval`、`exec`、`source`、`.`、`busybox`、`toybox`、`watch`、`ssh`、`chroot`、`nsenter`、`unshare`、`setsid`、`stdbuf`、`ionice`、`chrt`、`taskset`、`caffeinate`、`arch`、`script`、`flock`、`cpio`、`parallel`、`strace`、`ltrace`、`dtruss`、`gdb`、`lldb`、`valgrind`、`firejail`、`systemd-run`、`trap`、`alias`、`unalias`、`hash`、`enable`、`export`、`declare`、`typeset`、`readonly`、`local`、`set`、`shopt`、`setopt`、`unsetopt`、`autoload`、`zmodload`、`emulate`；`cmd`、`call`、`start`、`Start-Process`、`Invoke-Expression`、`iex`、`Invoke-Command`、`icm`、`Invoke-Item`、`ii`；以及 `if/then/else/for/while/case/function` 等 shell 关键字 | 一律不安全 |
| 解释器 | `sh`、`bash`、`zsh`、`fish`、`dash`、`ksh`、`mksh`、`csh`、`tcsh`、`ash`、`yash`、`nu`、`xonsh`、`elvish`、`pwsh`、`powershell`；`node`、`nodejs`、`py`、`perl`、`ruby`、`php`、`lua`、`luajit`、`osascript`、`rscript`、`tclsh`、`julia`；以及任意 `python*` / `pypy*` | 只有「第一个参数就是脚本文件」才安全 |
| 包装器 | `env`、`command`、`builtin`、`nohup`、`nice`、`time`、`timeout`、`xargs`、`noglob`、`nocorrect` | 剥掉已知选项后对内层命令再判一次 |
| 包管理器 | `npm`（`exec`/`x`/`explore`）、`pnpm`/`yarn`（`exec`/`dlx`，且可执行二进制）、`uv`（`run`/`tool run`）、`pipx run`、`poetry run` | 只允许运行「本身安全」的目标 |
| 包运行器 | `npx`、`pnpx`、`bunx`、`uvx`；`bun`、`deno` 的相关子命令 | 剥掉 `--`、`-y`、`--yes`、`-q`、`--silent` 后判目标 |
| 版本控制 | `git` | 仅读/新增类子命令安全 |
| 查找、同步、归档、文本 | `find`、`rsync`、`tar`、`awk`/`gawk`/`mawk`/`nawk` | 出现执行/删除类选项即不安全 |

几个细节点值得展开：

- **解释器**：`bash script.sh` 安全，`bash -c "..."` 不安全（选项在脚本之前，可能从参数或标准输入取代码），`python -m pytest` 安全（`-m` 后跟模块名），`node`（无参数）不安全；`python http://...`、`python /dev/stdin`、`python /proc/...` 不安全，因为这些位置不是「用户明确指定的本地脚本文件」。
- **`git`**：`-c` 直接被拒（它能让 git 以别名、pager、fsmonitor 的形式执行别的命令）；`status/diff/log/show/blame/ls-files/.../add/commit` 等只在「不开放后缀」（即规则不是前缀规则）时安全；`branch`/`tag` 只允许列举类参数；`stash` 只允许 `list`/`show`；`remote` 只允许无参、`-v` 或 `show/get-url`；`fetch` 带 `--upload-pack`、`ls-remote` 带 `-u` 都算远端执行。
- **`tar`/`rsync`/`find`/`awk`**：`tar` 的 `-I`/`-F`/`--use-compress-program`/`--to-command`/`--remove-files`、`rsync` 的 `--rsh`/`-e`/`--del`、`find` 的 `-exec`/`-delete`/`-ok`、`awk` 的 `system`/`getline`/管道/重定向，都构成「命令文本里看不到的额外执行」。
- **网络外发与远端执行**：`ssh` 属于不透明集合；`git fetch --upload-pack`、`git ls-remote -u`、`rsync --rsh`/`-e`、`tar --rsh-command`/`--rmt-command` 会让对端决定执行什么；PowerShell 的 `Invoke-Command` 同理。这些不是「联网」本身危险，而是「执行内容由远端提供」。
- **隐式加载**：赋值语句只允许一个白名单（`CI`、`NODE_ENV`、`PORT`、`TZ`、`LANG`、`LC_*`、日志与颜色开关、`VITE_*`/`NEXT_PUBLIC_*`/`REACT_APP_*` 等）。`PATH`、`HOME`、`LD_PRELOAD`、`GIT_*`、`NODE_OPTIONS` 之类能改变「实际加载什么」的变量不在白名单内，出现即判不安全。
- **未知程序名**：`unsafeArgs` 的默认分支返回「安全」。这与「读不懂就判危」并不矛盾——解析失败（语法层）判危，是因为文本本身可能藏着别的命令；而程序名无法穷举，把所有未知工具判危会让 `touch`、`mkdir` 这类日常命令也变成 Risky，反而促使人们盲目点「始终允许」。风险由审批阻断点承担，而不是由名单承担。

关于「工作区外写入」：这个模块**没有**这一类规则，因为它只读命令文本，不看目标路径，也无从判断路径归属。系统级写入（`dd`、`mkfs`、`diskutil`、`truncate` 等）落在破坏性集合中；「是否写到了工作区之外」由文件访问与路径层负责，而不是由命令文本猜测。

**章节源码**
- [command-safety.ts:148-350](file://src/agent-host/command-safety.ts#L148-L350)
- [command-safety.ts:350-448](file://src/agent-host/command-safety.ts#L350-L448)
- [command-safety.ts:528-588](file://src/agent-host/command-safety.ts#L528-L588)
- [command-safety.ts:590-693](file://src/agent-host/command-safety.ts#L590-L693)
- [command-safety.test.ts:67-380](file://src/agent-host/command-safety.test.ts#L67-L380)

```mermaid
flowchart TD
    Start([命令文本]) --> Parse{"commandSteps 能否解析"}
    Parse -->|"否"| Unsafe["不安全"]
    Parse -->|"是"| EachStep["逐步骤判定"]
    EachStep --> Assign{"前置赋值是否在白名单"}
    Assign -->|"否"| Unsafe
    Assign -->|"是"| Head{"命令名分类"}
    Head -->|"破坏性 / 提权 / 不透明"| Unsafe
    Head -->|"解释器"| Interp{"首个参数是脚本文件"}
    Interp -->|"否"| Unsafe
    Interp -->|"是"| Safe["安全"]
    Head -->|"包装器 / 运行器"| Recurse["剥离已知选项后递归判定"]
    Recurse --> EachStep
    Head -->|"git / tar / rsync / find / awk"| Opt{"出现执行或删除类选项"}
    Opt -->|"是"| Unsafe
    Opt -->|"否"| Safe
    Head -->|"其它"| Safe
```

**图表源码**
- [command-safety.ts:383-448](file://src/agent-host/command-safety.ts#L383-L448)
- [command-safety.ts:590-693](file://src/agent-host/command-safety.ts#L590-L693)

### 风险等级与提示文案

对外只有两个等级，由 `riskyRequest` 给出：

| 等级 | 判定条件 | 含义 |
| --- | --- | --- |
| 普通 | `execute` 且命令可解析且判定安全 | 这是可以被「始终允许」记住的请求 |
| 危险（Risky） | 工具类型是 `delete`；或 `execute` 但命令缺失/为空；或 `execute` 且判定不安全 | 允许一次可以，但不该形成长期规则 |

函数注释明确说：删除一律算 Risky，编辑类（`edit`）不算。测试用例覆盖了边界：`git diff --stat`、`pnpm test && git status` 普通；`rm -rf build`、`git diff && rm -rf build`、`echo $(rm -rf build)`、PowerShell 的 `Remove-Item -Recurse build` 都是 Risky；命令为 `undefined` 或空串也是 Risky；`move`、`fetch` 不论参数都不算。

提示文案全部走 `i18n.ts` 的本地化键，与判定相关的包括 `agent.binaryInstall.hashMismatch`、`agent.binaryInstall.programOutside`、`agent.update.registryOffline`、`agent.update.registryUnreadable` 等。审批侧的选项文案来自 harness 各自的适配层，例如 Claude 的 `allow-once` / `allow-with-updates` / `reject`，以及「始终允许」会写入的位置（用户设置、项目共享设置、项目本地设置、本会话）。

**章节源码**
- [command-safety.ts:90-101](file://src/agent-host/command-safety.ts#L90-L101)
- [command-safety.test.ts:497-520](file://src/agent-host/command-safety.test.ts#L497-L520)
- [permissions.ts:1-120](file://src/agent-host/claude/permissions.ts#L1-L120)
- [i18n.ts](file://src/agent-host/i18n.ts)

### 与审批流程联动：阻断点而不是提示点

这里必须把机制说清楚，因为它决定了整个安全模型的性质。

**审批是阻断点**。harness 请求使用工具时，Kettu 先发出权限请求，工具调用停在等待答复的状态；只有用户选择「允许」，执行才会发生；选择「拒绝」、超时或取消，工具调用不会发生。命令安全模块**不参与**这个决定：它不会自动允许，也不会自动拒绝，更不存在「先执行、事后提示」的路径。

**命令安全决定的是「这次允许能不能被记住」**。这是阻断点上的一层守门：

```mermaid
stateDiagram-v2
    state "收到工具请求" as Received
    state "计算 Risky 标记" as Scored
    state "过滤可持久化的建议" as Filtered
    state "等待用户答复（执行被阻断）" as Waiting
    state "已记忆规则" as Remembered
    state "实际执行" as Executing
    state "未执行" as Denied
    [*] --> Received
    Received --> Scored : "riskyRequest"
    Scored --> Filtered : "safeSuggestions / unsafeArgvPrefix"
    Filtered --> Waiting : "权限请求已发出"
    Waiting --> Executing : "允许一次"
    Waiting --> Remembered : "始终允许（仅安全规则可写入）"
    Remembered --> Executing : "后续同类请求直接放行"
    Waiting --> Denied : "拒绝 / 超时 / 取消"
    Denied --> [*]
    Executing --> [*]
```

**图表源码**
- [command-safety.ts:90-101](file://src/agent-host/command-safety.ts#L90-L101)
- [permissions.ts:52-90](file://src/agent-host/claude/permissions.ts#L52-L90)
- [sessions.ts:25395-25415](file://src/agent-host/sessions.ts#L25395-L25415)

具体联动点有三处：

1. **会话层标记**。`sessions.ts` 在权限请求路径上调用 `riskyRequest`（约 25406 行），把请求标记为 Risky；同一文件在自动策略与已答复请求的判断中复用该函数（约 25743、25922 行）。这意味着风险标记贯穿「是否可自动放行」「答复是否改变了风险等级」等场景，而不是只出现在一个界面文案里。
2. **Claude 的「始终允许」被裁剪**。`safeSuggestions` 遍历建议的规则更新，凡是 `addRules`/`replaceRules` 且行为为允许的，逐条交给 `unsafeRule` 过滤。`unsafeRule` 只关注 shell 类工具（`Bash`、`PowerShell`），规则内容含 `*` 直接判危，前缀规则（`pnpm dev:*`、`pnpm dev *`）用 `unsafeCommandPrefix` 判定「前缀之后还可能选择执行什么」。结果就是：一个 `rm -rf x && pnpm dev` 的请求，只可能被记住 `pnpm dev`，`rm` 那一段永远不会进入常驻规则。
3. **Codex 的 argv 前缀规则**。`codex/approvals.ts` 用 `commandSteps` 拆解脚本，用 `unsafeArgvPrefix` 判断一组 argv 是否适合作为执行策略的前缀规则；`unsafeArgvPrefix` 还额外要求每个词都是「不含 shell 元字符的普通词」，否则拒绝生成规则。

第四处是自动策略：`acp/agy-tools.ts` 在决定一条命令能否被自动策略接受时，同样以 `unsafeCommand` 为前提；判定不安全就不会被自动接受，回到常规审批。

因此「危险」并不会让命令无法执行——用户仍然可以选择「允许一次」。它保证的是：**没有任何一次点击能把一条危险命令变成永久免问**。这正是「阻断点而非提示点」的含义：拦截发生在审批，而判定只负责不让审批被绕过。

**章节源码**
- [sessions.ts:25395-25415](file://src/agent-host/sessions.ts#L25395-L25415)
- [sessions.ts:25735-25750](file://src/agent-host/sessions.ts#L25735-L25750)
- [sessions.ts:25915-25930](file://src/agent-host/sessions.ts#L25915-L25930)
- [permissions.ts:52-90](file://src/agent-host/claude/permissions.ts#L52-L90)
- [permissions.ts:120-180](file://src/agent-host/claude/permissions.ts#L120-L180)
- [approvals.ts:90-145](file://src/agent-host/codex/approvals.ts#L90-L145)
- [agy-tools.ts:375-382](file://src/agent-host/acp/agy-tools.ts#L375-L382)

### Kettu 网关工具的解包放行

当 harness 无法列出 Kettu 的全部工具时，Kettu 会把一部分工具收进一个**网关工具**后面。权限层必须识别这种包装，否则「只读查询」会被多弹一次审批，而「始终允许」可能被误记成对整个网关的放行——那等于把所有被收起的工具都免问了。因此 Claude 与 Cline 两条驱动都对网关调用做**解包**：按被包装的真实工具判定权限，而不是按网关这个壳。

#### 网关与核心工具清单：`tool-gateway.ts`

`tool-gateway.ts` 定义了包装的结构与哪些工具留在清单外：

| 名称 | 含义 |
| --- | --- |
| `GATEWAY_TOOL = 'call_kettu_tool'` | 网关工具名；`GATEWAY` 的入参是 `{ tool, server?, arguments? }`，省略 `arguments` 表示只读取该工具的描述与参数 schema |
| `CORE_TOOLS` | 仍需直接声明给「超出预算会丢弃工具」的 agent 的核心工具集合（如股票档案读取 `read_stock_archives`、计划、会话、记忆、工作流等） |
| `STEP_CORE_TOOLS` | 工作流步骤会话中直接声明的核心工具集合，为满足声明体积预算而另列 |
| `gatewayList` / `tieredList` | 根据 agent 的工具清单构造「核心工具 + 网关」或「除收起工具外全部 + 网关」的列表 |

`CORE_TOOLS` 与网关的分工决定了权限层的输入：直接声明的核心工具走各自原有的权限判定，不经过网关；网关只承载未直接列出的工具（或被 `tieredList` 收起、只在用户要求时才行动的工具）。因此「解包」只对 `GATEWAY_TOOL` 的调用生效，普通工具名不受影响。

网关的参数解析也直接支撑了「查询型调用可自动放行」：`gatewayInput` 在缺少 `arguments`（或为 `null`）时返回不含 `arguments` 的 `{ tool, server? }`；MCP 服务端的 `callGateway` 收到这种调用时不执行目标工具，而是返回 `described(tool)`——工具描述加 JSON Schema。也就是说，**没有 `arguments` 的网关调用是只读的元数据查询**，没有副作用，可以安全地自动放行。

#### Claude 驱动：`canUseTool` 中的 `kettu__call_kettu_tool`

Claude 一侧的工具名是 `mcp__kettu__call_kettu_tool`（`SERVICE_NAME = 'kettu'` 与 `GATEWAY_TOOL` 拼接）：

- **自动放行集合来源**：会话创建时，`connection.ts` 从 `servers` 中找到 `SERVICE_NAME` 对应的非 stdio server，把它的 `autoAllow` 列表写入 `session.kettuAutoAllow`（[connection.ts:1374-1379](file://src/agent-host/claude/connection.ts#L1374-L1379)）。这份列表来自 Kettu MCP 服务端声明，包含内置只读与自带内部确认卡的工具。
- **放行条件**：`canUseTool` 计算 `gatewayAutoAllow`，同时满足以下四项才自动放行：工具名是 `mcp__kettu__call_kettu_tool`；`input.server == null`（未指定外部 server）；`input.tool` 是非空字符串；且 `input.arguments == null`（纯 schema 查询）或 `session.kettuAutoAllow.has(input.tool)`（目标工具在自动放行集合中）（[connection.ts:2739-2744](file://src/agent-host/claude/connection.ts#L2739-L2744)）。
- **放行后的处理**：满足 `gatewayAutoAllow` 时，同样会走 `permissionOptions`、`checkPermissionPlugin`（若目标支持权限插件）并记录工具状态，然后返回 `allow`，不会弹出普通审批卡（[connection.ts:2745-2775](file://src/agent-host/claude/connection.ts#L2745-L2775)）。
- **不被解包的情况**：指定了 `server`（外部 MCP server）或目标工具不在 `kettuAutoAllow` 中时，不会自动放行，进入常规的 `ask` 流程，由用户审批（[connection.ts:2776-2790](file://src/agent-host/claude/connection.ts#L2776-L2790)）。
- 这与 `bypassPermissions` 模式的自动放行是两条独立分支：`AskUserQuestion` 与 `ExitPlanMode` 在完全访问模式下仍保留给用户确认，而网关解包放行不依赖模式。

#### Cline 驱动：`kettuGatewayTarget` 与审批映射

Cline 一侧使用 `mcpToolName(SERVICE_NAME, GATEWAY_TOOL)` 生成 `KETTU_GATEWAY_TOOL`（即 `kettu__call_kettu_tool`；过长或含特殊字符时按 Cline 的规则截断并附 SHA-1 短哈希）。

`kettuGatewayTarget(session, toolName, input)` 决定一次调用能否解包及解包成什么（[host-sessions.ts:218-235](file://src/agent-host/cline/host-sessions.ts#L218-L235)）：

1. `toolName` 必须是 `KETTU_GATEWAY_TOOL`，否则返回 null；
2. 会话的 `mcpServers` 中必须存在名为 `kettu`（`SERVICE_NAME`）的 server；
3. `input` 必须是普通对象，且不能带 `server` 字段（外部 server 不解包）；
4. `input.tool` 必须是非空字符串；
5. 返回 `{ scopedName: mcpToolName('kettu', input.tool), lookupOnly: input.arguments === undefined }`。

`approve` 中的放行与记忆规则（[host-sessions.ts:990-1028](file://src/agent-host/cline/host-sessions.ts#L990-L1028)）：

| 情况 | 行为 |
| --- | --- |
| 会话开启 `autoApprove`，或 `session.allowed` / `session.autoAllowed` 已包含网关工具名本身 | 直接放行 |
| 解包成功且 `lookupOnly` 为真（没有 `arguments` 的 schema 查询） | 自动放行，不弹审批 |
| 解包成功且 `scopedName` 已在 `session.allowed` 或 `session.autoAllowed` 中 | 自动放行（按目标工具而非网关判定） |
| 用户在审批中选择「始终允许」且解包成功 | 只把解包后的 `scopedName` 写入 `session.allowed`，**不记录整个网关** |
| 用户在审批中选择「始终允许」但未解包成功（例如指定了外部 `server`） | 不写入任何规则（因为 `toolName === KETTU_GATEWAY_TOOL` 被显式排除），下次仍会询问 |

`session.autoAllowed` 来自每个 MCP server 的 `autoAllow` 列表，按 `mcpToolName(server, tool)` 转换后存入；因此 Kettu 服务端声明的自动放行工具（如 `list_memories`）即使被收进网关，`scopedName` 也能命中 `autoAllowed`。

#### 两条驱动的共同约束

- **只解包 Kettu 自己的工具**：两者都要求 `server` 未指定，且 Cline 还要求会话确实挂着 `kettu` server；外部 MCP server 的工具永远不会因网关解包而被自动放行或被「始终允许」记住。
- **查询型调用只读**：`arguments` 缺失等价于 `described(tool)`，返回描述与 schema 而不执行，所以可以安全地自动放行；带 `arguments` 时仍需按目标工具判断。
- **权限粒度落在真实工具**：无论是 Claude 的 `kettuAutoAllow` 判定，还是 Cline 的 `always` 记录，都以解包后的工具名作为单位，而不是以 `call_kettu_tool` 为单位；这样 `CORE_TOOLS` 之外的任何被收起工具都不会因为一次点击而获得网关级豁免。
- **网关自身的自动放行仅限服务端显式声明**：在 `tiered` 列表下，Kettu 服务端会把 `GATEWAY_TOOL` 放进 `autoAllow` 以符合其「网关只运行被收起工具」的语义；除此之外，网关不会成为用户级「始终允许」的目标。

**章节源码**
- [tool-gateway.ts:16-47](file://src/agent-host/tool-gateway.ts#L16-L47)
- [tool-gateway.ts:54-79](file://src/agent-host/tool-gateway.ts#L54-L79)
- [tool-gateway.ts:117-121](file://src/agent-host/tool-gateway.ts#L117-L121)
- [tool-gateway.ts:151-177](file://src/agent-host/tool-gateway.ts#L151-L177)
- [tool-gateway.ts:219-226](file://src/agent-host/tool-gateway.ts#L219-L226)
- [service-name.ts:1-2](file://src/agent-host/service-name.ts#L1-L2)
- [connection.ts:1374-1379](file://src/agent-host/claude/connection.ts#L1374-L1379)
- [connection.ts:2726-2790](file://src/agent-host/claude/connection.ts#L2726-L2790)
- [host-sessions.ts:205-235](file://src/agent-host/cline/host-sessions.ts#L205-L235)
- [host-sessions.ts:990-1028](file://src/agent-host/cline/host-sessions.ts#L990-L1028)
- [service.ts:563-592](file://src/agent-host/artifacts/service.ts#L563-L592)
- [service.ts:2249-2252](file://src/agent-host/artifacts/service.ts#L2249-L2252)

## 路径安全

命令安全看「命令文本」，路径安全看「路径字符串会落到哪里」。两者职责不重叠。

### host-fs：主机范围的服务与其边界

`host-fs.ts` 的定位在文件头写得很清楚：它是**主机范围**的文件系统服务，用于配对设备与本地窗口，可以浏览、读取、编辑、创建、重命名、删除「项目根之外」的文件。因此它**不是一个被根目录约束的沙箱**——`roots()` 返回的主目录、桌面、下载、文档（Windows 上还有可用盘符）只是浏览入口，不是访问边界。

在这个前提下，实际存在的约束有：

| 约束 | 实现 |
| --- | --- |
| 路径非空、不含 NUL | `resolveTarget` 拒绝空串与 `\0` |
| 必须是绝对路径 | `isAbsolutePath` 检查，相对路径直接 `invalid_params` |
| `~` 展开 | 仅 `~` 或 `~/`（Windows 还有 `~\`）前缀展开为 home |
| 规范化 | `paths.normalize` 折叠 `.` 与 `..`，统一分隔符 |
| 操作系统权限 | 每个条目探测 `R_OK`/`W_OK` 并如实报告 `readable`/`writable` |
| 列目录上限 | 默认 2000 条，最大 5000 条，超出标记 `truncated` |
| 读文件上限 | 由 `fileReadLimit` 给出，超限返回 `too-large` 而不是截断 |
| 写文件上限 | 超过同一上限直接拒绝 |
| 文本写入并发 | `expectedVersion` 为 SHA-256，文件已变则返回 `conflict` |
| 删除默认进回收站 | 只有 `permanently` 为真才 `rm -r` |

`..` 的处理是**词法规范化**：`normalize` 会把 `a/../../b` 折成 `b`，因此不会出现「字符串看似在子目录、实际跳到上级」的情况。但也正因为是词法处理，符号链接可以指向任何位置——这与该服务的设计意图一致（它本来就要访问任意位置），而不是缺陷。

**符号链接的处理**分读路径与列目录两条：

- 列目录与 `stat` 用 `lstat` 识别链接本身，返回 `kind: 'symlink'`，并通过 `stat` 判断目标类型，写入 `targetKind`：目标是目录为 `dir`，是文件为 `file`，目标不存在为 `broken`。链接的 `size` 与 `mtimeMs` 取目标的值，便于界面正确显示。
- 读取与写入走 `stat`/`open`，即**跟随链接**到真实文件。因此一个指向 `/etc/passwd` 的链接，读取时读的是 `/etc/passwd`；是否允许，由操作系统权限和配对设备的信任模型决定。

权限错误被映射成固定错误码：`ENOENT`/`ENOTDIR` → `not_found`，`EACCES`/`EPERM` → `forbidden`，`EEXIST` → `conflict`，`EISDIR` → `invalid_params` 且带 `reason: 'is_directory'`。这让上层 UI 能区分「没找到」「没权限」「冲突」，而不是笼统报错。

**章节源码**
- [host-fs.ts:1-30](file://src/agent-host/host-fs.ts#L1-L30)
- [host-fs.ts:79-134](file://src/agent-host/host-fs.ts#L79-L134)
- [host-fs.ts:136-176](file://src/agent-host/host-fs.ts#L136-L176)
- [host-fs.ts:178-280](file://src/agent-host/host-fs.ts#L178-L280)
- [host-fs.ts:282-409](file://src/agent-host/host-fs.ts#L282-L409)

### path-completion：只读的补全，及其收紧的输入

`path-completion.ts` 服务于「设备端在主机上输入路径时给出补全」。它的约束比 host-fs 更紧，因为它只做一件事：列出某个目录下与已输入前缀匹配的条目。

| 约束 | 实现 |
| --- | --- |
| 输入必须是绝对路径或以 `~` 开头 | `isCompletablePath` 同时接受 `isAbsolutePath` 与 `isHomePath` |
| 只列一层 | 以最后一个分隔符切出 `folder` 与 `start`，只 `readdir(folder)` |
| 不递归、不跟随目录内部 | 仅对条目本身做 `stat` |
| 隐藏文件需显式输入 `.` | `start.startsWith('.')` 为假时过滤以 `.` 开头的条目 |
| 条目上限 | `MAX_COMPLETIONS = 200`，目录优先、同类按名称排序 |
| 符号链接 | 链接不是目录也不是文件时，按目标类型归类；目标不存在则不列出 |
| 目录不可读 | `readdir` 失败返回空列表，不抛错 |
| Windows 盘符 | 26 个盘符并发探测，`DRIVE_WAIT_MS = 2000` 内无响应视为不可用（掉线的网络盘不会卡住界面） |

`..` 在这里同样是 `path.resolve` 折叠；因为输入被限定为绝对路径或 `~`，不存在「相对当前工作目录」的逃逸路径。补全结果还附带 `executable` 与 `repo` 两个提示（后者检查 `<name>/.git` 是否存在，兼容 worktree/submodule 中 `.git` 是文件的情况），供界面区分可执行文件与仓库目录。

创建目录走 `createDirectory`，它比补全更严格：

1. `parent` 不得含 NUL，且必须是绝对路径或 `~` 开头；
2. 文件夹名交给 `@shared/folder-name` 的 `validateFolderName` 校验，错误文案由 `folderNameErrorMessage` 生成；
3. `parent` 必须存在且确实是目录（`ENOENT`/`ENOTDIR` → `not_found`，`EACCES`/`EPERM`/`EROFS` → `restricted`）；
4. 只创建一层，不递归；
5. 目标路径由 `join(resolvedParent, name)` 生成，名称中的分隔符已被文件夹名校验排除。

**章节源码**
- [path-completion.ts:1-51](file://src/agent-host/path-completion.ts#L1-L51)
- [path-completion.ts:54-115](file://src/agent-host/path-completion.ts#L54-L115)
- [path-completion.ts:117-160](file://src/agent-host/path-completion.ts#L117-L160)
- [path-completion.ts:162-225](file://src/agent-host/path-completion.ts#L162-L225)
- [folder-name.ts](file://src/shared/folder-name.ts)

### 安装场景中的路径穿越防护

安装与文件浏览是两种不同的威胁模型，因此防护也不同：

| 场景 | 威胁 | 防护 |
| --- | --- | --- |
| 归档安装 | 清单里的 `cmd` 指向目录外（Zip Slip 的变体） | `programPath` 用 `relative` 检查 `..` 与绝对路径，下载前预校验 |
| 归档安装 | 解压产物混入半成品 | 随机 partial 目录 + 最后写 `installed.json` + 重命名入位 |
| uvx | 版本字符串注入命令行 | `PLAIN_VERSION` 三段数字正则，写入与读取双向校验 |
| 注册表 | 版本号成为目录名 | `STABLE_VERSION` 正则，拒绝预发布、浮动标签与范围 |
| manifest | 归档键成为路径片段 | `ARCHIVE_KEY` 形状与长度限制 |
| 文件服务 | NUL 截断、相对路径 | `resolveTarget` 的 NUL 检查与绝对路径要求 |
| 命令 | 目标路径是否越界 | 不做判断（见命令安全一节的说明），由审批与文件层承担 |

## 扩展指引：新增一个 Agent 的清单

新增一个 Agent 不是「写一个驱动」这么简单：它同时要在目录（catalog）、协议驱动、harness 检查脚本、版本兼容与安装策略五处留下痕迹。任何一处遗漏，都会表现为「装了但连不上」「能连但更新错版本」「更新了但被 manifest 判为不可用」。

```mermaid
graph TB
    A["agents/<id>.ts<br/>AgentDefinition"] --> B["catalog.ts<br/>导入与注册"]
    B --> C["drivers.ts<br/>协议驱动"]
    B --> D["registryId 与安装策略"]
    D --> E["harness-versions.json<br/>随包固定版本"]
    C --> F["tools/harness-checks/<id>.mjs"]
    F --> G["check.mjs / common.mjs<br/>统一入口与工具"]
    E --> H["harness-manifest.ts<br/>supported / broken 规则"]
    F --> H
```

**图表源码**
- [catalog.ts:1-101](file://src/agent-host/catalog.ts#L1-L101)
- [catalog.ts:88-180](file://src/agent-host/catalog.ts#L88-L180)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [check.mjs](file://tools/harness-checks/check.mjs)

### 清单

| 序号 | 要做的事 | 具体位置 | 为什么必须做 |
| --- | --- | --- | --- |
| 1 | 定义 `AgentDefinition`：`id`、`name`、`registryId`、`protocol`、`launch`、`installs` | `src/agent-host/agents/<id>.ts` | 没有定义就没有可启动的东西 |
| 2 | 在 catalog 中导入并加入列表 | `catalog.ts` 顶部的逐个 `import` 与注册表 | 未注册的定义不会被任何路径使用 |
| 3 | 选择 `protocol` 并在 `drivers.ts` 落实驱动 | `catalog.ts` 的 `AgentProtocol` 联合 + `drivers.ts` | 新协议必须同时出现在联合类型与驱动分派里 |
| 4 | 确定 `registryId` 与注册表是否真的列出它 | catalog 定义 + `registryRelease` 的返回值 | 名字不一致会被判为「注册表列的是另一个包」 |
| 5 | 选择安装策略：归档 / npm / uvx / 厂商脚本 / 本机 CLI | `LaunchKind` 与 `BinaryInstalls` 的字段 | 决定落盘位置、更新路径与来源识别 |
| 6 | 若用归档，确认各平台都有对应键 | `binary-install.ts` 的 `archiveKey` 命名 | 缺键的平台会得到「没有该平台的归档」 |
| 7 | 若允许无哈希首次安装，明确记录实测哈希 | `registryRelease` 的 `unhashed` 与 `archive-install` 的记录 | 否则更新阶段会因缺哈希被拒 |
| 8 | 决定是否 `fromVendor` | `launch.fromVendor` / `installs.archive.fromVendor` | 影响 `followsRegistry` 与更新来源 |
| 9 | 若依赖本机 CLI，声明 `command`、`installedAt`、`updates`、`minimum` | `LaunchKind` 的 `package` 分支 | 否则无法识别并接管用户已装的程序 |
| 10 | 声明 `preferred.checked` 版本区间 | `PreferredProtocol` | 超出区间且 manifest 未 `letThrough` 时会退回定义协议 |
| 11 | 在 `harness-versions.json` 增加随包固定版本 | 该 JSON 与该 harness 的目录结构 | 离线或注册表不可用时仍能启动 |
| 12 | 新增 harness 检查脚本 | `tools/harness-checks/<id>.mjs`，复用 `common.mjs`，由 `check.mjs` 统一调度 | 协议形状变化要在发布前被发现 |
| 13 | 与厂商协议形状相关的字段检查单独成文件 | 参照 `claude-code.mjs`、`cline-sdk.mjs`、`codex-schema.mjs` | 复杂协议需要比「能不能连上」更细的断言 |
| 14 | 补齐命令安全的覆盖 | `command-safety.test.ts` 增加该 Agent 常用命令的用例 | 新 Agent 常引入新 CLI，需要确认不会误判或漏判 |
| 15 | 若驱动支持 Kettu 网关，确认解包放行与「始终允许」只落到目标工具 | `canUseTool` / `kettuGatewayTarget` / `approve` | 未解包会把整座网关放行，或让只读查询重复弹出审批 |
| 16 | 验证 manifest 规则 | 本地构造 `supported` / `broken` / `fallback` 规则 | 确认「拒绝不兼容」与「升级路径」真的生效 |
| 17 | 检查卸载与回退 | `listArchiveInstalls` / `removeStaleArchives` / `installMethodOf` | 版本目录必须可识别、可清理、可回退 |

检查脚本的组织方式是一个 harness 一个脚本，`common.mjs` 放共用工具，`check.mjs` 作为统一入口，`README.md` 说明运行方式。这样新增 Agent 时只需增加一个文件并接入入口，不需要复制整套脚手架。

**章节源码**
- [catalog.ts:1-101](file://src/agent-host/catalog.ts#L1-L101)
- [catalog.ts:103-180](file://src/agent-host/catalog.ts#L103-L180)
- [binary-install.ts:120-125](file://src/agent-host/binary-install.ts#L120-L125)
- [binary-install.ts:291-330](file://src/agent-host/binary-install.ts#L291-L330)
- [registry.ts:99-190](file://src/agent-host/registry.ts#L99-L190)
- [harness-versions.json](file://src/agent-host/harness-versions.json)
- [tool-gateway.ts:16-47](file://src/agent-host/tool-gateway.ts#L16-L47)
- [connection.ts:2726-2790](file://src/agent-host/claude/connection.ts#L2726-L2790)
- [host-sessions.ts:218-235](file://src/agent-host/cline/host-sessions.ts#L218-L235)
- [common.mjs](file://tools/harness-checks/common.mjs)
- [claude-code.mjs](file://tools/harness-checks/claude-code.mjs)
- [cline-sdk.mjs](file://tools/harness-checks/cline-sdk.mjs)
- [codex-schema.mjs](file://tools/harness-checks/codex-schema.mjs)

## 排障指南

### 注册表条目被拒

`registryRelease` 的失败返回值是一句英文原因，这是刻意的：它面向诊断，而不是面向终端用户。对照原因即可定位：

| 原因文本的关键词 | 含义 | 处理 |
| --- | --- | --- |
| `does not list <id>` | 清单里没有这个 `registryId` | 核对 catalog 的 `registryId` 拼写；确认清单是 latest |
| `at no plain version` | 条目版本或包内版本不是 `x.y.z` | 注册表侧修正；不要在前端放宽正则 |
| `as no uvx package` / `as no npm package` | `distribution` 缺对应分支或包名字符不合法 | 检查清单的分发结构 |
| `as <name>` | 清单包名与 catalog 不一致 | 对齐包名（PyPI 需按归一化规则比较） |
| `no <platform>-<arch> archive` | 该平台没有归档 | 确认 `archiveKey` 映射（`win32→windows`、`arm64→aarch64`、`x64→x86_64`） |
| `is not downloaded over https` | URL 协议不是 https | 清单侧修正；不要放宽 `isHttps` |
| `gives no SHA-256` | 归档缺哈希且不是首次安装 | 见下一小节 |
| `names no program` | `cmd` 为空或 `args` 不是字符串数组 | 检查清单字段类型 |

排查顺序建议是：先确认 `followsRegistry` 对该 Agent 是否返回真（uvx 恒真；npm 与二进制需非 `fromVendor`），再确认 `def.launch.kind` 与清单的 `distribution` 分支匹配。一个常见误判是 npm 包在清单里被列在 `uvx` 分支下，此时会得到「不是 npm 包」而不是「包名不对」。

**章节源码**
- [registry.ts:99-190](file://src/agent-host/registry.ts#L99-L190)
- [registry.ts:46-60](file://src/agent-host/registry.ts#L46-L60)
- [binary-install.ts:120-125](file://src/agent-host/binary-install.ts#L120-L125)

### 校验和不匹配

报错文案是 `agent.binaryInstall.hashMismatch`，同时给出期望值与实测值。诊断路径：

1. **是否首次安装**：首次安装允许清单不给哈希，此时记录的是实测值；后续更新会要求清单哈希与实测值一致。若清单后来补了哈希但内容未变，通常应立即通过；若内容变了（重新打包了同名版本），就会不匹配。
2. **是否代理或镜像改写了内容**：下载走 `proxy-fetch`，会继承代理环境变量。企业代理返回的登录页、压缩包或错误页都会导致哈希变化，且体积通常明显异常。
3. **是否 CDN 缓存了旧文件**：注册表的版本号是稳定的 `x.y.z`，若厂商重发同版本产物，哈希必然变化。这种情况下正确做法是发布新版本号，而不是改哈希。
4. **是否清单与归档来自不同平台**：归档键必须与当前平台/架构一致，取错了平台的包通常会解压失败或程序无法执行，哈希也会不同。
5. **临时文件是否被复用**：正常情况下失败会清理 partial 与 `.download`；若进程被强杀，`removeStalePartials` 会在下次安装时清理超时的 partial。检查 `<userData>/agents/<id>/` 下是否残留 `.partial-*`。

**章节源码**
- [archive-install.ts:132-175](file://src/agent-host/archive-install.ts#L132-L175)
- [archive-install.ts:248-300](file://src/agent-host/archive-install.ts#L248-L300)
- [adapter-install.ts](file://src/agent-host/adapter-install.ts)
- [proxy-fetch.ts](file://src/agent-host/proxy-fetch.ts)

### 命令被误判为危险

先判断是「解析失败」还是「规则命中」：

1. 用 `commandSteps(command, shell)` 看返回值。返回 null 说明命中了语法层拒绝——找出 `$`、反引号、括号、重定向、通配、换行、未闭合引号中的哪一个。注意 PowerShell 下反斜杠是普通字符，POSIX 下是转义符，shell 参数传错会得到不同结果。
2. 返回数组则逐步骤看：`unsafeArgs` 是否命中了某个集合。常见误判来源是包装器——`timeout 30 npm test` 会先 `unwrap` 再判内层；`xargs` 会把读取到的内容追加到命令后，因此它总是按「开放后缀」处理。
3. 前缀规则要单独看：`unsafeCommandPrefix` 把最后一个步骤视为「后面还可能接东西」，所以 `git status` 作为普通命令安全，作为前缀规则却不安全。这是有意的——前缀规则一旦写入，后续任何参数都被自动允许。
4. 赋值语句：如果命令形如 `FOO=1 cmd`，而 `FOO` 不在白名单内，会直接判危。这不是误判，而是因为该变量可能改变加载行为。
5. 若确认是合理场景但被误判，正确的修法是在 `command-safety.test.ts` 增加用例并调整规则，而不是在调用点绕过判定。绕过判定等于让「始终允许」重新变得不可控。

需要强调的是：判危不等于不能执行。用户仍可「允许一次」；如果连一次都不该允许，那属于工作流设计问题，而不是命令安全模块的问题。

**章节源码**
- [command-safety.ts:26-81](file://src/agent-host/command-safety.ts#L26-L81)
- [command-safety.ts:90-124](file://src/agent-host/command-safety.ts#L90-L124)
- [command-safety.ts:449-522](file://src/agent-host/command-safety.ts#L449-L522)
- [command-safety.test.ts:406-495](file://src/agent-host/command-safety.test.ts#L406-L495)

### 网关调用仍然弹出审批，或「始终允许」范围异常

按目标工具与调用形态排查：

| 现象 | 检查点 | 说明 |
| --- | --- | --- |
| 纯 schema 查询仍被询问 | 调用是否为 `mcp__kettu__call_kettu_tool`（Claude）或 `kettu__call_kettu_tool`（Cline）；`input.arguments` 是否真的省略（`null` 在 Cline 中不算 `undefined`） | 解包与 `lookupOnly` 判定依赖确切的工具名与参数形态 |
| 调用只读工具仍被询问 | 目标工具是否在 Kettu MCP server 的 `autoAllow` 列表里；会话是否挂载了 `kettu` server | Claude 从 `session.kettuAutoAllow` 判定，Cline 从 `session.autoAllowed` 判定，二者都来自 server 的 `autoAllow` |
| 指定外部 server 时仍被询问 | `input.server` 是否存在 | 带 `server` 的网关调用按设计不解包，始终走审批 |
| 「始终允许」后换一个被收起工具又弹卡 | 这是预期行为 | 「始终允许」只记录解包后的 `scopedName`（Claude 侧由 `safeSuggestions` 处理，Cline 侧在 `approve` 中写入），不对整个网关生效 |
| 同一网关调用被反复询问 | 是否带 `server`（外部 server 不记录规则），或目标工具名是否被 `mcpToolName` 转换后与 `allowed`/`autoAllowed` 中的不一致 | Cline 的规则以 `mcpToolName('kettu', target)` 的 `scopedName` 为键 |
| 网关调用未被 Kettu MCP server 处理 | 该会话的 `Grant` 是否启用了 `gateway` 或 `tiered` | `service.ts` 只在 `grant.gateway || grant.tiered` 时分派网关调用 |

**章节源码**
- [connection.ts:1374-1379](file://src/agent-host/claude/connection.ts#L1374-L1379)
- [connection.ts:2739-2744](file://src/agent-host/claude/connection.ts#L2739-L2744)
- [host-sessions.ts:218-235](file://src/agent-host/cline/host-sessions.ts#L218-L235)
- [host-sessions.ts:990-1028](file://src/agent-host/cline/host-sessions.ts#L990-L1028)
- [service.ts:2249-2252](file://src/agent-host/artifacts/service.ts#L2249-L2252)

### 版本区间不满足

按以下顺序排查：

| 步骤 | 检查 | 现象 |
| --- | --- | --- |
| 1 | manifest 是否验签通过（`verifyManifest` 的 `reason`） | 签名不成立 / 文档不是 JSON / 结构不对 |
| 2 | `sequence` 是否低于 `minSequence` | 报「比 X 旧」，说明拿到的是回滚文档或缓存 |
| 3 | `ruleFor` 是否返回 null | 返回 null 表示当前 Kettu 版本没有命中任何规则，此时不做限制 |
| 4 | `isBroken` 为真 | 版本明确在 `broken` 列表内，应换到 `recommended` |
| 5 | `supported` 存在且不满足 | 版本超出声明区间，应升级或降级 |
| 6 | `heldBack` 为真 | 版本可用，但应改用备用接口 |
| 7 | `letThrough` 为真 | 版本超出 catalog 的 `checked` 区间，但仍允许用首选接口 |
| 8 | 本机版本读错 | 归档看 `installed.json`，uvx 看 `uvx.json`（不合法会回退固定版本），npm 看包版本 |

一个容易忽略的点：规则以 **Kettu 版本** 为键。如果客户端刚升级而清单尚未加入新 Kettu 版本对应的规则，`ruleFor` 会返回 null，表现为「升级 Kettu 之后约束消失了」。这不是漏洞，而是规则尚未覆盖；此时应以 `preferred.checked` 作为兜底判断，并尽快补清单。

**章节源码**
- [harness-manifest.ts:135-211](file://src/agent-host/harness-manifest.ts#L135-L211)
- [harness-manifest.ts:234-253](file://src/agent-host/harness-manifest.ts#L234-L253)
- [catalog.ts:150-180](file://src/agent-host/catalog.ts#L150-L180)
- [uvx-install.ts:16-28](file://src/agent-host/uvx-install.ts#L16-L28)

## 风险清单与加固检查表

### 「引入外部代码」风险清单

| 编号 | 风险 | 现状与依据 | 影响 | 建议 |
| --- | --- | --- | --- | --- |
| R1 | 归档内部条目未逐条做路径校验 | `programPath` 只约束最终程序路径；条目路径由 `decompress` 处理 | 恶意归档可能向安装目录之外写文件 | 在解压后扫描安装目录之外是否出现新增文件；或换用可逐条校验的解压实现 |
| R2 | 首次安装允许清单不给哈希 | `registryRelease` 的 `unhashed` 选项；实测哈希被记录并告警 | 首次安装缺少来源完整性保证 | 尽快在清单补齐哈希；把「无哈希安装」计入审计 |
| R3 | 脚本路由是 `curl \| bash` | `scriptPlan` 生成管道；`pipefail` 只保证失败传播，不保证内容可信 | 信任完全落在厂商域名与 TLS 上 | 优先归档或 Homebrew；对脚本路由做域名白名单与日志留痕 |
| R4 | host-fs 没有根沙箱 | 文件头明确为「主机范围」服务 | 配对设备一旦被攻破，可读写任意有权限的路径 | 依赖设备配对信任模型；对高敏目录做拒绝列表；默认删除进回收站 |
| R5 | 符号链接可指向任意位置 | `lstat` 只报告目标类型，读取时跟随 | 目录内的链接可以把访问引到别处 | 对链接目标做展示与告警；按需对链接解析后的路径二次判定 |
| R6 | 命令安全是启发式文本分析 | 规则集合覆盖已知危险程序；未知程序名默认安全 | 新工具或新选项可能绕过 | 未知语法判危已缓解大部分；定期补充集合与用例；依赖审批阻断点兜底 |
| R7 | manifest 无规则即不限制 | `ruleFor` 返回 null，`usable` 返回 true | 规则未覆盖时约束消失 | 把 `preferred.checked` 作为兜底；监控「无规则命中」的比例 |
| R8 | 签名密钥轮换依赖双密钥 | `MANIFEST_KEYS` 同时接受 `current` 与 `next` | 若客户端版本早于 `next`，轮换后可能全部验签失败 | 保留窗口期内同时发布两个密钥；只更新 `next` 不替换 `current` |
| R9 | 注册表清单允许跟随重定向 | `fetchRegistry` 使用 `redirect: 'follow'` | 跳转链增加中间人面 | 依赖 HTTPS 与 CDN；可收紧为有限跳转 |
| R10 | uvx 版本记录是本地文件 | `uvx.json` 可被同机进程改写 | 记录被篡改会改变启动版本 | 读取时校验格式（已做）；把目录权限限制为用户可写 |
| R11 | 网关工具被当成一个整体放行 | Claude 与 Cline 均解包到目标工具；外部 server 调用不解包、不记忆 | 若解包失败，一次「始终允许」可能让被收起的所有工具免问 | 保持「始终允许」只写目标工具；新增驱动时复用同等解包逻辑并补测试 |

### 加固检查表

| 检查项 | 期望 | 依据 |
| --- | --- | --- |
| 注册表地址为 HTTPS 且不可配置为明文 | `REGISTRY_URL` 为 https | [registry.ts:13](file://src/agent-host/registry.ts#L13) |
| 归档 URL 必须 HTTPS | `isHttps` 拒绝其它协议 | [registry.ts:86-92](file://src/agent-host/registry.ts#L86-L92) |
| 版本号不接受预发布与浮动标签 | `STABLE_VERSION` 三段数字 | [registry.ts:21-23](file://src/agent-host/registry.ts#L21-L23) |
| 更新阶段必须提供 SHA-256 | 非首次安装无哈希即拒 | [registry.ts:160-171](file://src/agent-host/registry.ts#L160-L171) |
| 下载边写边算哈希，不二次读盘 | 单次流式计算 | [archive-install.ts:132-160](file://src/agent-host/archive-install.ts#L132-L160) |
| 下载文件权限为 0600 | `createWriteStream` 的 `mode` | [archive-install.ts:155-160](file://src/agent-host/archive-install.ts#L155-L160) |
| 程序路径必须在安装目录内 | `programPath` 的 `relative` 检查 | [archive-install.ts:89-97](file://src/agent-host/archive-install.ts#L89-L97) |
| 安装目录原子可见 | 最后写 `installed.json` 再重命名 | [archive-install.ts:300-340](file://src/agent-host/archive-install.ts#L300-L340) |
| 保留上一版以便回退 | `removeStaleArchives` | [archive-install.ts:238-246](file://src/agent-host/archive-install.ts#L238-L246) |
| 清单验签在 JSON 解析之前 | `verifyManifest` 顺序 | [harness-manifest.ts:135-169](file://src/agent-host/harness-manifest.ts#L135-L169) |
| 序列号防回滚 | `minSequence` 检查 | [harness-manifest.ts:160-168](file://src/agent-host/harness-manifest.ts#L160-L168) |
| 清单读取拒绝重定向 | `redirect: 'error'` | [harness-manifest.ts:242-252](file://src/agent-host/harness-manifest.ts#L242-L252) |
| 危险请求不进入常驻规则 | `safeSuggestions` 过滤 | [permissions.ts:65-90](file://src/agent-host/claude/permissions.ts#L65-L90) |
| 前缀规则要求字面词 | `unsafeArgvPrefix` 的 `PLAIN_WORD` | [command-safety.ts:108-116](file://src/agent-host/command-safety.ts#L108-L116) |
| 语法不可解析即判危 | `commandSteps` 返回 null | [command-safety.ts:16-81](file://src/agent-host/command-safety.ts#L16-L81) |
| 网关调用按目标工具解包判定 | Claude `gatewayAutoAllow`、Cline `kettuGatewayTarget` | [connection.ts:2739-2744](file://src/agent-host/claude/connection.ts#L2739-L2744) · [host-sessions.ts:218-235](file://src/agent-host/cline/host-sessions.ts#L218-L235) |
| 网关 schema 查询只读并自动放行 | 无 `arguments` 时返回 `described`，不解包外部 server | [tool-gateway.ts:151-177](file://src/agent-host/tool-gateway.ts#L151-L177) · [tool-gateway.ts:219-226](file://src/agent-host/tool-gateway.ts#L219-L226) |
| 「始终允许」只记录解包后的目标工具 | Cline `approve` 写入 `scopedName`，不写网关名 | [host-sessions.ts:1015-1028](file://src/agent-host/cline/host-sessions.ts#L1015-L1028) |
| 文件服务拒绝 NUL 与相对路径 | `resolveTarget` | [host-fs.ts:95-109](file://src/agent-host/host-fs.ts#L95-L109) |
| 删除默认进回收站 | `permanently` 默认假 | [host-fs.ts:392-409](file://src/agent-host/host-fs.ts#L392-L409) |
| 补全只读、限条数、隐藏文件需显式 | `MAX_COMPLETIONS` 与过滤 | [path-completion.ts:19-115](file://src/agent-host/path-completion.ts#L19-L115) |
| 新建目录名经过统一校验 | `validateFolderName` | [path-completion.ts:190-225](file://src/agent-host/path-completion.ts#L190-L225) |
| 命令判定有回归用例 | `command-safety.test.ts` | [command-safety.test.ts:67-520](file://src/agent-host/command-safety.test.ts#L67-L520) |
| 每个 harness 有协议检查脚本 | `tools/harness-checks/` | [check.mjs](file://tools/harness-checks/check.mjs) |

## 结语

这两条链路的安全性来自同一个更朴素的原则：**不要相信外部数据，也不要让一次点击变成永久授权**。

引入侧，ACP Registry 被当作不可信输入：只读白名单字段、只接受 HTTPS、只接受稳定版本与合法哈希，解析失败整份丢弃而不是部分采信；manifest 用签名与序列号保证「规则集没被换掉、也没被退回旧版」；归档安装用「随机 partial + 哈希 + 程序路径约束 + 最后写记录」把一次安装做成事务；厂商路由只搬厂商产物，不在本地重新拼装命令行。

执行侧，命令安全模块承认自己读不懂一切：语法读不懂就判危，语义不透明就判危，能改变加载行为的变量就判危；但它也清楚自己的位置——它不做「是否执行」的决定，只决定「这次允许能否被记住」。阻断发生在审批，判定只负责守住「始终允许」这道后门。网关工具的解包放行同样遵循这一点：只读的 schema 查询与已声明自动放行的内置工具按真实工具名放行，外部 server 调用保持审批，且「始终允许」只落在解包后的目标工具上，而不是整座网关。

最后的加固检查表不是一次性工作，而是新增 Agent 时的对照清单：catalog、driver、harness 检查脚本、版本规则与安装策略必须同步推进，任何一处遗漏都会在「装了但连不上」「更新到了有问题的版本」或「一条规则悄悄放行了危险命令」中显现出来。