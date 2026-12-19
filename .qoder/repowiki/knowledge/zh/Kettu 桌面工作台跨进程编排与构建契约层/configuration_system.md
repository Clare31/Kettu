## 总体方案

仓库没有引入集中式配置框架（如 dotenv / convict），配置由三条相互独立的通道组成：

1. **应用级设置 `settings.json`**：由主进程 `SettingsStore` 拥有，是整个桌面应用唯一的应用设置来源。
2. **被代理工具（harness）的原生配置文件**：Claude Code、Codex 等各自目录下的 JSON/JSONC/YAML/TOML 文件，Kettu 只做“原地读取并仅修改目标键”的操作。
3. **进程环境变量**：`KETTU_*` 前缀的可选开关/调试变量，以及代理、路径等标准操作系统变量的读取；向子进程派生时采用最小净化环境。

## 1. 应用级设置：settings.json

- **位置与生命周期**：`src/main/settings.ts` 的 `SettingsStore.load(userDataPath)` 在启动时（`src/main/index.ts:164` 与其他启动项并行加载）读取 `userData/settings.json` 一次。类注释明确："Owns settings.json: read once at startup, validated on every change, written atomically"。
- **Schema 与默认值（单一来源）**：`src/shared/settings.ts` 导出 `SettingsFile`（`version: 1`，按 `general` / `thread` / `browser` / `appearance` / `notifications` / `agents` / `privacy` / `marketplace` / `mcp` 等分段）、`DEFAULT_SETTINGS`、`SettingsPatch` 以及类型联合常量（主题、工具栏、快捷键、语言、代理端口范围等）。纯校验/合并逻辑集中在 `src/main/settings-schema.ts`：`parseSettingsFile`、`validateSettingsPatch`、`mergeSettings`、`changedSections`、`SETTINGS_VERSION`，并配有 `settings.test.ts`。校验函数逐字段返回错误信息，越界值被拒绝而不是截断。
- **写入路径**：渲染进程通过 `window.kettu.settings.update(patch)`（zustand `useSettingsStore`，`src/renderer/src/stores/settings-store.ts`）→ IPC（`src/main/ipc.ts:660`）→ `SettingsStore.update` 校验合并 → `JsonFileWriter` 防抖聚合（默认 500ms）→ `writeFileAtomic`（`<file>.tmp` + fsync + rename，Windows 下对 EPERM/EACCES/EBUSY 重试 5 次）。写入失败的值被保留并按倍增退避重试（上限 60s）。主进程菜单/快捷键、`settings-call.ts`（Agent 侧补丁，`plugins` 选项受控）与 `mcp-install.ts` 也走同一 `update` 入口，因此所有变更均经过 schema 校验。
- **损坏与版本防护**：`src/main/json-file.ts` 的 `readJsonFile` 区分 missing / ok / unreadable。无效的 `settings.json` 被 `quarantineFile` 重命名为 `<name>.corrupt-<timestamp>.json` 后以默认值重建；来自更新版本的设置文件进入 `readOnly` 模式（变更不落盘），来源注释："An unreadable file still has history to go on; one from a newer build is never rewritten"。
- **启动期迁移**：`load` 内执行带版本标记（`agentRegistrationVersion`）的迁移：依据 `state/` 下索引（sessions.json、routines.json、agent-options.json）补全 agent 注册；若索引不可读则保守地保留全部 harness；另有清理 `privacy.hideAccount`、将 Figma 远程 MCP 迁移到本地端点等一次性修补。迁移失败不阻断启动。
- **监听与分区通知**：`SettingsStore.onChange` 回调携带 `changedSections` 集合，消费方按变更分区响应，而非全量重载。

## 2. 被代理工具的原生配置文件

- **目录定位**：每个 harness 的配置目录由 `CONFIG_VARIABLES`（`src/shared/settings.ts:521`）给出的环境变量名决定（如 `claude-code → CLAUDE_CONFIG_DIR`、`codex → CODEX_HOME`、`deepseek → DSH_HOME`、`codebuddy → CODEBUDDY_CONFIG_DIR`、`zcode → ZCODE_DATA_BASE_DIR`），用户可指向自定义目录（`settings.agents[id].configDir`，`withMovedAgent` 更新）。
- **保留格式的原地修改**：`src/agent-host/auto-compact/config-files.ts` 对 JSON/JSONC 用 `jsonc-parser`、YAML 用 `yaml` 文档 API、TOML 用 `toml-patch`，按 `KeyPath` 数组定位键，"every other key, comment and line stays as the user wrote it"。无法解析的文件抛出本地化错误而不重写（"Rewriting a file Kettu cannot read would lose what the user wrote in it"）。`src/agent-host/settings-file.ts` 对 JSON 配置同样整体读入、仅改动调用方触及的键，并通过 `writeTextAtomic` 写回。
- **修改前备份**：`src/agent-host/config-backup.ts` 在 Kettu 修改代理配置前生成 AES-256-GCM 密封备份（每个 agent 最多保留 `MAX_CONFIG_BACKUPS = 20` 份增量备份），注释说明目的是使备份中的密钥不以明文与原文并列存放。
- **变更检测与告警**：`claude/config-fingerprint.ts`、`opencode/config-fingerprint.ts` 计算配置指纹；`codex/config-warning.ts` 与 `config-notice.ts` 向会话呈现“无法保留选项值”的通知；`config-notice.ts` 对丢失值按 `mode > model > …` 分级排序。
- **会话选项解析**：`src/agent-host/claude/config.ts` 等文件从代理自身配置解析默认值（如 `defaultModeFromSettings` 依据 `permissions.defaultMode`，并受 `allowsBypassPermissions` 约束：root 仅当 `IS_SANDBOX=1` 时允许 bypass）。

## 3. 环境变量与子进程隔离

- 仓库中观察到的 `KETTU_*` 运行时变量作为可选调试/覆盖开关，例如 `KETTU_FAKE_AGENT`（`src/main/agent-host.ts`）、`KETTU_ACP_LOG`、`KETTU_ACP_PROTOCOL`、`KETTU_CONNECTORS_URL`、`KETTU_MCP_SERVERS` / `KETTU_MODEL_SCOPE`（pi 扩展）、`KETTU_HOME_FOLDER`、`KETTU_SOUND_PATH`、`KETTU_SERVER` 等，多在一处读取并带默认回退。
- 标准操作系统变量也被使用：`src/main/proxy.ts` 读取 `HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`/`NO_PROXY`（POSIX 优先大写并回退小写）解析代理配置，并与设置中的代理模式协同；`src/main/browser/*` 与 `src/main/index.ts` 读取 `APPDATA`/`LOCALAPPDATA`/`XDG_CONFIG_HOME` 等定位浏览器用户数据；`src/agent-host/shell-env.ts` 解析 shell 环境（含 Windows 注册表展开）。
- **派生进程的环境净化是一个反复出现的约定**：`src/main/native-plugins/host.ts` 注释明确“构造原生插件子进程的最小净化环境变量”“绝不透传用户的 shell 环境变量、Agent 密钥、API Token 或云端凭据”，并且一次性会话令牌只经 stdio 初始握手帧下发、不经环境变量或命令行；`src/main/island/helper.ts` 同样注释“进程环境变量经过最小净化，不泄漏任何用户或 Agent 凭据”；`src/main/editors.ts` 在拉起其他 Electron 应用前清理自身环境变量。
- **代理凭据匹配**：`src/main/proxy.ts` 的环境变量代理仅作用于主进程自身会话，注释标明“绝不向页面下发凭据”。

## 4. 特性开关与诊断开关

- 功能开关主要以 `settings.json` 中的布尔/枚举分段表示（如 `notifications.island`/`sound`、`browser.engine`、`idleRelease` 模式等），由 schema 的 `oneOf`/范围检查约束。
- 详细诊断日志采用时间窗开关：`settings-schema.ts` 中 `VERBOSE_FOR_MS = 24h`，`verboseUntil` 被校验为 `null` 或不超一天的未来时间戳，`src/main/index.ts` 的菜单动作将 `diagnostics.verboseUntil` 置为 `null` 关闭。

## 关键约定（描述性）

- 应用设置有单一的 `SettingsFile` 类型与 `DEFAULT_SETTINGS` 来源，主进程与渲染进程共享同一份 `@shared/settings` 校验/默认值。
- 所有对 `settings.json` 的修改都经过 `validateSettingsPatch` + `mergeSettings`，然后经 `JsonFileWriter` 原子落盘；直接写文件不在该路径上。
- 代理原生配置文件采用“读整文件 → 仅改目标键 → 原子写回”的模式，解析失败时拒绝改写；修改前生成加密备份。
- 配置目录路径由 `CONFIG_VARIABLES` 约定的各代理环境变量名解析，支持用户自定义目录并可在设置中迁移。
- 向子进程派生时使用最小净化环境，密钥/令牌不通过环境变量或命令行参数传递，而是通过受限 stdio 握手。