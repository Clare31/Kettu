# Kettu 日志系统

## 1. 总体方案

Kettu 自建一套轻量、零第三方依赖的进程内日志系统，核心实现在 `src/shared/log/`，被主进程、`agent-host`、`plugin-host` 与工具脚本共享。它同时取代裸 `console` 输出：`console.log/info/warn/error/debug` 被重定向到同一日志管线（`captureConsole()`）。

- **格式**：每行一条 JSON 记录（JSONL），字段为 `time`、`level`、`process`、`source`、`message`，可选 `op`（AsyncLocalStorage 关联的操作 ID）与 `data`（结构化字段）。
- **级别**：`debug | info | warn | error`，通过 `RANK` 比较过滤；默认 `info`。
- **落盘**：每个进程一个按大小轮转的文件（`<name>.log` 等），并有独立的“旁路文件”用于单个 Agent 的 stderr（`agent-<id>.log`）与 verbose 流量（`verbose-agent-<id>.log`）。
- **输出回显**：`echo` 打开时把每条记录以 `[time] [level] [source] message` 打印到 stdout（开发态/未打包运行时启用），代码注释说明始终走 stdout，因为父进程把宿主 stderr 当作失败输出。

## 2. 关键文件

- `src/shared/log/process-log.ts`：核心。`openProcessLog`、`writeLog`、`openProcessLogFromEnv`、`logEnvironment`、`startHostLog`、`sideLog`、`addLogSecret`/`removeLogSecret`、`withOperation`、`captureConsole`、`logProcessFailures`、`LOG_LIMITS`、`setLogLevel`/`setVerboseRecords`。
- `src/shared/log/rotating-file.ts`：`RotatingFile`（缓冲异步写、按字节轮转 `name.1.log`…、失败重试与暂存）和 `pruneLogFolder`（按年龄与总容量清理）。
- `src/shared/log/redact.ts`：`createRedactor`，在每行序列化时脱敏。
- `src/shared/log/requests.ts`：把 RPC 请求参数压缩为可记录摘要，读方法与写方法分级。
- `src/shared/log/debug-inspector.ts`：debug 运行时的 Node inspector 端口登记与日志。
- `src/main/log.ts`：主进程/daemon 的 `createLogger(source)` 门面与 `describeError`。
- `src/main/app-log.ts`：主进程日志初始化（`openAppLog`）、运行标记/异常退出检测、崩溃转储清理、渲染页 console 采集（`watchConsole`）、verbose 开关（`applyVerbose`）、删除详细记录（`clearVerboseRecords`）。
- `src/main/debug-mode.ts`、`src/main/ipc.ts`：debug 模式与 `settings.update` 等动作日志、日志目录路径暴露。
- `src/agent-host/diagnostics.ts`：按 Agent 的内存环形缓冲 + `sideLog('agent'|'verbose', …)` 落盘。

## 3. 架构与约定

### 3.1 进程日志生命周期与跨进程继承

- 主进程 `openAppLog(ownUserData, debug)`（`src/main/app-log.ts`）先于其他逻辑运行：设置 `app.setAppLogsPath`（自带数据目录或 `--user-data-dir` 时落在其下的 `logs`），以 `name: 'main'` 打开日志，级别在 `--verbose` 或 debug 运行时为 `debug`，否则 `info`；启用 `prune: true`（注释说明同目录只由一个进程执行清理）；启动 `crashReporter.start({ uploadToServer: false })`（注释：转储留在本机，Kettu 不自行上传）。
- 宿主进程（`src/agent-host/index.ts`、`src/plugin-host/index.ts`）入口第一行调用 `startHostLog(name)`：从环境变量 `KETTU_LOG_DIR/LEVEL/VERBOSE/ECHO` 打开日志，然后读取并 `delete` 这些变量（注释：Agent 与 shell 会继承本进程环境，这些不属于它们），并接管 console 与失败记录。
- 父进程通过 `logEnvironment()` 把当前日志目录/级别/verbose/echo 传入子进程环境（例如 `src/main/utility-host.ts` 的 fork env）。`openProcessLog` 打开前写入的记录会缓存在 `beforeOpen`（上限 1000 条），打开后补写，因此模块加载早期的日志不丢。
- 主进程通过 `watchConsole(webContents, 'renderer')` 把渲染页的 `warning`/`error` 级 console 消息转写进主日志（带来源文件与行号）；`console-message` 的 info/debug 不采集。

### 3.2 级别与 verbose 双层控制

- 日志级别与“详细记录（verbose）”是两个独立开关：`--verbose` 或 debug 运行将级别升为 `debug`（`setLogLevel`），而 verbose 记录由 `setVerboseRecords` 单独开关；代码注释明确 `debug` 级别本身不会开启 verbose。
- verbose 记录包含 Agent 的提示词、代码与工具输出，写入带 `VERBOSE_PREFIX`（`verbose-`）文件名的旁路文件；关闭时 `closeVerboseLogs()` 关闭这些文件。详细记录默认有更短保留期与更小配额（`verboseAgeMs` 3 天、`verboseBytes` 5/10 MB，对比普通日志 14 天、10 MB）。
- `applyVerbose(until, …)` 支持限时开启（设置里的有效期），过期自动回收；`clearVerboseRecords()` 只在 verbose 关闭时删除 `verbose-*` 文件（注释：避免删除仍打开的文件）。
- 宿主收到主进程消息可调整级别：`src/agent-host/start.ts` 中 `if (message.level === 'debug' || message.level === 'info') setLogLevel(message.level)`，并处理 `message.verbose`。

### 3.3 记录内容约束（脱敏与摘要）

- 每行在写出前都会经过 `redact(json)`（`serialize()` 内固定调用）：屏蔽私钥块、`Bearer`/`Basic`、Authorization 头、`sk-` 密钥、GitHub token、AWS key、JWT、URL 密码、名称含 `api_key/secret/token/password/credential/private_key/access_key` 的赋值（排除数字/布尔等非秘密值），并把用户主目录替换为 `~`（含转义与百分号编码形式，按整路径段匹配）。
- 进程可注册运行时秘密 `addLogSecret(value)`（如各 provider API key、OAuth token、MCP key、媒体 token、artifact token 等调用点），长度至少 8 才参与匹配，最多保留 256 个（按注释：最新保留，旧的失效）。
- RPC 请求日志（`requests.ts` / `src/agent-host/rpc.ts` 的 `logRequest`）对参数做摘要：数字/布尔原样，秘密类键输出 `<omitted>`，普通字符串只记录 `<N chars>`，列表只记录长度或前 20 个 id，对象记 `<object>`；`terminals.input` 与 `terminals.ack` 在 `UNLOGGED` 中不记录。读方法记 `debug`，其余记 `info`；同一客户端连续重复请求被合并计数（`repeats`）延后写出。
- `withOperation(id, run)` 用 AsyncLocalStorage 让操作内（含 await 之后）的记录携带 `op` 字段；`rpc.ts` 以 `${portId}.${id}` 标注请求。
- 长消息在 `LOG_LIMITS.messageChars`（64K）处截断并附原长度；不可序列化的 `data` 写成 `'<unserializable>'`。

### 3.4 轮转、速率与失败处理

- `RotatingFile` 在调用线程外缓冲写入：500ms 或 64KB 触发 flush，`error` 级记录 `urgent` 立即写；写出失败时保留数据并在 30 秒后重试，重试期间最多暂存 1MB，超过则丢弃后续行；`flushSync()` 仅用于退出与致命错误。
- 容量与清理常量集中在 `LOG_LIMITS`：单文件 10MB × 5 个；Agent 旁路 5MB × 2；verbose 10MB × 3；文件夹上限 500MB，超过按 mtime 从旧到新删除；仅由 `prune: true` 的进程在启动与每次轮转后执行 `pruneLogFolder`。
- 按 `source` 限速：每来源每分钟 600 条（`linesPerMinute`），超限后丢弃其余记录，下一分钟开始时写入一条 `Dropped N lines in the last minute` 的 warn 记录。
- 失败日志：`logProcessFailures` 监听 `uncaughtExceptionMonitor` 并同步 flush；`rejections: true`（仅对能保持存活的进程启用，如主进程）另记录 `unhandledRejection`。宿主以 `rejections: false` 启动。
- 退出可靠性：主进程通过 `flushLogSync()` 在 `markCleanExit`、`session-end` 等点落盘；`process.once('exit', flushLogSync)` 在 `openProcessLog` 注册；崩溃转储目录按最多 10 个、14 天清理（`pruneDumps`）。

### 3.5 使用约定（观察到的模式）

- `src/main/` 下的模块通过 `const log = createLogger('<source>')` 获取具名 logger（约 35 个文件），以 `log.info(msg, data)`、`log.warn`、`log.error(msg, error)` 调用；`createLogger` 的 `error` 会把传入的错误对象经 `describeError` 转成 `message: stack`。
- `agent-host` 与 `plugin-host` 内代码直接导入 `@shared/log/process-log` 的 `writeLog(level, source, message, data)`。
- 主进程保留两类语义化 source：`action` 记录用户操作（如 `settings.update` 附 `patch`），`ipc`、`app`、`debug`、`renderer` 等各司其职。

## 4. 约束与可验证的强制点

- `serialize()` 对每条主日志与旁路记录都调用 `redact`，脱敏在实现上是唯一写出路径。
- 级别过滤基于 `RANK`，低于当前级别的记录在 `writeLog` 入口直接返回；`setLogLevel` 只接受 `LogLevel` 类型（`isLevel` 校验来自环境变量的值，非法回退 `info`）。
- `openProcessLog` 若已打开则直接返回，保证单进程单日志文件；`logEnvironment()` 在日志未打开时返回空对象。
- 宿主启动时环境变量被删除，避免泄漏到子进程环境；该行为在 `openProcessLogFromEnv` 与 `debug-inspector.startHostInspector` 中显式执行。
- `terminal` 输入的 `terminals.input`/`terminals.ack` 不进入请求日志（`UNLOGGED`），秘密字段按正则输出 `<omitted>`。