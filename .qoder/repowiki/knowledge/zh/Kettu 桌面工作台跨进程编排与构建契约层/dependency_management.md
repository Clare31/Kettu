# 依赖管理：pnpm 工作区 + 补丁依赖 + 运行期动态装载

## 1. 体系与方式

仓库是 Electron 桌面应用（electron-vite / electron-builder），依赖管理单一采用 **pnpm 10**：根 `package.json` 以 `"packageManager": "pnpm@10.11.1"` 声明包管理器，`engines.node` 为 `>=22.13`，并提交 `pnpm-lock.yaml` 锁定解析结果（CI 以 `--frozen-lockfile` 安装）。根包 `name: kettu`、`private: true`。

工作区由 `pnpm-workspace.yaml` 定义，仅包含 `src/shared`（`@kettu/shared`，`private`，自带 `dependencies`/`devDependencies` 与独立 `typecheck` 脚本）。`packages/plugin-api`（`kettu-plugin-api`，仅 `index.d.ts` 类型定义，`license: MIT`）是仓库内的独立私有包，未列入 `pnpm-workspace.yaml`。

未发现 `go.mod`/`go.sum` 或 Go 依赖，也未发现 `.npmrc`、私有 registry 配置或 `GOPRIVATE` 类私有源配置；仓库内 `.pnpm-store/v10` 为本地 pnpm 存储目录，`.gitignore` 只忽略 `node_modules` 与 `resources/cua-driver/`。

## 2. 关键文件

- `package.json`：全部前端/主进程依赖声明、`scripts`、`pnpm.patchedDependencies`、`onlyBuiltDependencies`/`ignoredBuiltDependencies`、`postinstall`。
- `pnpm-workspace.yaml`、`pnpm-lock.yaml`：工作区定义与锁文件。
- `src/shared/package.json`：共享工作区包的依赖。
- `packages/plugin-api/package.json`：插件 API 类型包。
- `patches/`：4 个补丁文件（`@electron__notarize@2.5.0.patch`、`@shadcn__react@0.3.1.patch`、`pdfjs-dist@6.5.438.patch`、`streamdown@2.7.1.patch`）。
- `eslint.config.mjs`：对特定依赖的 `no-restricted-imports` 约束。
- `tools/install/app-deps.mjs`（当前为 `export {}` 占位）、`tools/install/cua-driver.mjs`（由 AGENTS.md 描述的外部二进制安装脚本）。
- `.github/workflows/ci.yml`：依赖安装与缓存方式。
- `AGENTS.md`、`CONTRIBUTING.md`：依赖放置与禁用规则说明。

## 3. 架构与约定

**版本固定策略**：`devDependencies` 中大量库采用精确版本（如 `pdfjs-dist: 6.5.438`、`streamdown: 2.7.1`、`@tiptap/*: 3.35.1`、`rxjs: 7.8.2`、`@modelcontextprotocol/sdk: 1.32.1`），部分工具链库使用 `^` 或 `~`（如 `electron: ^44.9.2`、`typescript: ~6.0.3`、`eslint: ^10.13.0`）。`xlsx` 直接声明为 SheetJS 自有分发的 tarball URL（`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`），AGENTS.md 说明原因是 npm 上的副本较旧。

**依赖放置约定**：根 `dependencies` 只有两项（`@electron-toolkit/utils`、`decompress`），其余几乎都在 `devDependencies`。AGENTS.md 与 CONTRIBUTING.md 的“Dependencies”条款一致表述：仅渲染层使用的库放 `devDependencies`（Vite 会打包）；只有进程在运行期从 bundle 之外加载的模块（文档举例 `node-pty`、`electron-updater`）才放 `dependencies`，因为 electron-builder 会把 `dependencies` 复制进打包产物；`pnpm shadcn add` 会写入 `dependencies`，需要手动搬移。

**pnpm 补丁依赖**：`package.json` 的 `pnpm.patchedDependencies` 将 4 个上游包映射到 `patches/` 下的 `.patch` 文件（补丁头部保留上游 issue 引用，如 `pdfjs-dist` 针对 `mozilla/pdf.js#22466` 的文本层修复），由 pnpm 在安装时应用。

**构建脚本与安装钩子**：`pnpm.onlyBuiltDependencies` 为空数组，`ignoredBuiltDependencies` 忽略 `electron-winstaller`；`postinstall` 执行 `install-electron && node tools/install/app-deps.mjs`。

**外部二进制与运行期装载（非 npm 依赖）**：AGENTS.md 记录了若干有意不入 package.json 的依赖：
- `cua-driver`：由 `tools/install/cua-driver.mjs` 按目标平台拉取固定版本到 `resources/cua-driver/`，以 SHA-256 校验，随应用资源分发。
- `@anthropic-ai/claude-agent-sdk`：不声明为依赖，首次使用时安装到用户数据目录并在运行期加载（文档给出的原因是该 SDK 许可不允许再分发）；仓库只保留自有类型。
- `@openai/codex`：不声明为依赖，运行用户自己的 `codex`。
- `@cline/sdk`：不直接声明，随运行期安装的 `cline` 包提供并由 `src/agent-host/cline/cline-host.ts` 加载。

## 4. 约束与执行方式

- **禁止值导入特定 SDK**：`eslint.config.mjs` 对所有 `**/*.{ts,tsx,mts,mjs}` 配置 `no-restricted-imports: error`，禁止 `@anthropic-ai/claude-agent-sdk` 及其子路径，提示改用 `loadClaudeSdk from src/agent-host/claude/sdk.ts`。这是仓库中对特定依赖可由 lint 直接拒绝的硬约束。
- **Host 进程不得直接导入 Electron**：同一 ESLint 配置对 `src/agent-host`、`src/terminal-host`、`src/plugin-host`、`src/remote-host`、`src/daemon`（除各自 `index.ts`）禁止导入 `electron`，提示由宿主 `index.ts` 适配——属于跨进程依赖边界约束。
- **新增依赖需询问维护者**：AGENTS.md 的“Dependencies”条目写明添加任何依赖前应先询问维护者（文档规则，无自动检查）。
- **锁文件一致性**：CI 在 check 流程中以 `pnpm/action-setup@v6` + `actions/setup-node@v7`（`cache: pnpm`）后执行 `pnpm install --frozen-lockfile --ignore-scripts --prefer-offline`，锁文件与 `package.json` 不一致会使安装失败。
- **shadcn 组件的安装路径**：AGENTS.md 说明 affectUI 条目通过 `pnpm shadcn add @affectui/<item> -p src/renderer/src/components/affect` 安装，Pro 项需 `AFFECTUI_TOKEN`。
".trim()