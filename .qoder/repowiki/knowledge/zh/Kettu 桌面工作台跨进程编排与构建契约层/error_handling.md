## 系统与总体思路

仓库采用 TypeScript 编写的 Electron 多进程桌面应用，错误处理没有单一全局框架，而是按“边界”分层设计：跨进程 RPC 边界使用带 `code` 的结构化错误信封；进程内逻辑使用可辨识联合（discriminated union）表达预期失败；Agent 工具调用使用 `isError` 结果；渲染层用 React ErrorBoundary 捕获未预期渲染异常。未预期异常则通过进程级监听记录而不终止常驻宿主。

## 关键文件与包

- `src/shared/port-rpc.ts`：跨进程端口错误契约的核心。
- `src/agent-host/errors.ts`：宿主侧 `HostError` 及工厂函数。
- `src/preload/port-client.ts`：渲染进程侧端口客户端，负责把错误信封还原为带码的拒绝对象。
- `src/plugin-host/start.ts`、`src/plugin-host/plugins.ts`：插件宿主的 `PluginRequestError` 与错误转换。
- `src/renderer/src/components/ui/error-boundary.tsx`：React 错误边界组件与回退 UI。
- `src/shared/log/process-log.ts`：进程级未捕获异常/未处理拒绝日志。
- `src/agent-host/start.ts`：宿主进程启动时注册 `unhandledRejection` 监听。

## 架构与约定

### 1. 跨端口结构化错误信封（`port-rpc.ts`）

所有 MessagePort（渲染进程与 utility 进程的 agent host/终端宿主，以及设备通道）上的请求-响应信封定义为 `request/notify/response/error/event`，错误分支携带 `PortError { code, message, log?, data? }`。

`PortErrorCode` 是一个封闭的字符串联合，包含 `invalid_params`、`unknown_method`、`not_found`、`busy`、`restricted`、`forbidden`、`terminal_not_allowed`、`agent_unavailable`、`auth_required`、`agent_error`、`git_error`、`conflict`、`host_restarted`、`window_revoked`、`unavailable`、`host_offline`、`timeout`、`internal`。注释对部分码说明了语义和来源（例如 `timeout` 注明“由窗口停止等待产生，宿主从不发送”；`forbidden` 表示设备与窗口之间的权限方向错误）。`PortError.log` 字段用于在 `message` 为本地化语言时提供英文日志版本。

辅助类型与函数：
- `PortConnectionState` 表达连接生命周期状态（`connected`/`reconnecting`/`resuming`/`failed`/`revoked`），并附注释解释各态含义。
- `PortRequestError extends Error` 在渲染侧保留 `code` 与 `data`。
- `isPortError` 做结构守卫，`portErrorCode` 从任意错误对象读取字符串 `code`。

### 2. 宿主侧 `HostError`（`agent-host/errors.ts`）

文件头注释说明其用途：“带渲染进程可据此处理的码穿越端口”。`HostError` 持有 `code: PortErrorCode`、`message`、可选 `data`，提供 `toPortError()` 转为线上信封；导出 `invalidParams`、`notFound` 工厂与 `isHostError` 守卫。

### 3. 预加载端口客户端（`preload/port-client.ts`）

客户端将收到的 `error` 消息经 `toError` 校验：若 `code`/`message` 不是字符串，则归一化为 `portError('internal', 'The host sent a malformed error')`。构造请求参数失败时转成 `invalid_params`。事件监听器与连接监听器抛出异常时被捕获并 `console.error` 记录，避免监听器异常破坏端口处理循环。拒绝对象保持 `name: 'PortRequestError'`、`code`、`message`、`data` 形状。

### 4. 插件宿主（`plugin-host`）

`PluginRequestError` 携带 `code`（如 `invalid`、`failed`）与 `message`。`start.ts` 中 `asError` 将任意错误归一化为 `PluginError { code, message }`，非 `PluginRequestError` 一律映射为 `failed`。调用应答为 `{ result } | { error }` 形式。脚本停止/执行异常经 `log` 记录并标记插件被停止。

### 5. 共享纯逻辑的 Result 联合类型

`src/shared` 下的纯函数与校验器普遍用 `{ ok: true, ... } | { ok: false, reason|error }` 表达预期失败而非抛异常：如 `themes.ts` 的 `ThemeFileResult`、`project-icon.ts` 的 `ProjectIconValidation`、`diff-hunks.ts` 的应用结果（`reason: 'content_mismatch' | 'ambiguous_match'`）、`html-preview.ts` 的 `HtmlPreviewBlockReason`（`invalid-path`/`outside`/`git`/`sensitive`）、`plugin-refs.ts`、`ashare-stocks.ts` 等。失败原因通常为字面量联合而非自由文本。

### 6. Agent 工具错误返回

多个工具模块（`artifacts/service.ts`、`settings/tools.ts`、`routines/tools.ts`、`memory/tools.ts`、`genui/tools.ts`、`decision/tools.ts`、`bots/tools.ts`、`plugin-runtime/tools.ts` 等）以 `{ content: [{ type: 'text', text }], isError: true }` 形式返回工具级失败；`artifacts/service.ts` 在捕获异常后同样返回 `isError: true` 并附带 `(error as Error).message`。

### 7. 主进程 IPC 参数校验

`src/main` 各服务（`editors.ts`、`usage-export.ts`、`themes.ts`、`media.ts` 等）在进入逻辑前用 `throw new Error(...)` 拒绝非法参数，部分消息通过 `t(...)` 本地化（如 `t('editors.notApp', ...)`、`t('media.goneHere')`）。

### 8. 渲染层 ErrorBoundary

`error-boundary.tsx` 实现 React 类组件 `ErrorBoundary`：`getDerivedStateFromError` 归一化未知错误为 `Error`；`componentDidCatch` 带标签（`[ErrorBoundary:label]`）输出 `console.error`；支持 `resetKey` 变化自动重置、`fallback` 自定义渲染、`onRecover` 恢复导航、`reload` 重新加载窗口。默认回退 UI 带 `role="alert"` 与 `data-error-boundary` 标记，展示错误详情、重试/新会话/重载按钮。文件头注释说明其目的是“意外渲染错误不会让窗口变成不可恢复的白屏”。被 `app/root.tsx`、`features/shell/main-area.tsx`、`features/bots/bot-workbench.tsx` 使用（`threads/runtime-db.ts` 提到 error boundary 仅为文本匹配）。

### 9. 进程级兜底日志

`shared/log/process-log.ts` 的 `logProcessFailures({ rejections })` 注册 `uncaughtExceptionMonitor`（写日志并 `flushLogSync()`），可选注册 `unhandledRejection` 监听；注释说明此监听“让未处理拒绝不再终止进程，仅用于本就长期存活的进程”。`agent-host/start.ts` 注册 `unhandledRejection` 监听并写错误日志，注释指出“一次拒绝不能终止服务所有会话的宿主”。测试 `agent-host/acp/antigravity.test.ts` 显式检测不产生 `unhandledRejection`（关联议题 #4722）。

## 约束与可观察规则

- 跨端口错误在协议层用封闭 `PortErrorCode` 类型约束；宿主侧用 `HostError`，并经 `toPortError()` 序列化；接收侧用 `toError` 校验形状，畸形错误降级为 `internal`。这是类型与实现共同强制的。
- 预期失败在 `src/shared` 纯逻辑中通常以 `ok` 联合类型表达（多处一致沿用，属约定模式）。
- 常驻宿主进程通过 `unhandledRejection` 监听避免退出，仅记录日志（注释陈述了此意图）。
- 渲染入口用 ErrorBoundary 包裹并提供恢复/重载入口，相关模块存在对应测试文件（如多个 `*.test.ts`）。

未发现仓库级 lint 或 CI 对错误处理的额外强制规则（未在已检视范围内发现此类配置说明）。