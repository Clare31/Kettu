## 一、总体方案

Kettu 是 Electron 桌面应用，构建与发布链路由四层组成：

1. **编译层**：`electron-vite` 6（Vite 8）统一构建 `main`/`preload`/`renderer` 三个目标，另有独立的 `vite.viewers.config.mts` 构建产物查看器页面。
2. **类型与质量门禁**：TypeScript 6 按项目类型拆分为 5 个独立 `tsconfig`（node / web / tools / shared / plugin-api），通过 `pnpm typecheck` 串联；`pnpm lint` 在 ESLint 之外追加 4 个自定义 Node 检查脚本。
3. **打包层**：`electron-builder`（配置 `electron-builder.yml`，签名变体 `electron-builder.mac-signed.yml`），产物输出到 `dist/`，覆盖 mac（dmg/zip）、win（nsis）、linux（AppImage）6 个运行器矩阵。
4. **CI / 发布层**：`.github/workflows/` 下的 `ci.yml`（PR 与 dev 推送）、`release.yml`（手工触发的版本发布）、`docker.yml`（daemon 镜像）、`cnb-mirror.yml`（腾讯云 CNB 镜像）、`harness-checks.yml`（定时巡检）。

## 二、构建编排（`package.json` + `electron.vite.config.ts`）

- 包管理器固定 `packageManager: pnpm@10.11.1`，`engines.node >=22.13`；CI 统一使用 Node 24。`pnpm-workspace.yaml` 仅声明 `src/shared` 为工作区包；`packages/plugin-api` 为带独立 `tsconfig.json` 的插件 API 契约包。
- `pdv build` = `pnpm typecheck && pnpm build:only`；`build:only` = `electron-vite build && vite build -c vite.viewers.config.mts`。`pnpm dev` 先构建 viewers 再启动 `electron-vite dev`。
- 入口与插件集中在 `electron.vite.config.ts`：
  - 三目标共用别名 `@shared -> src/shared`；renderer 额外有 `@renderer` 与 `cn -> src/renderer/src/lib/utils.ts`。
  - 自定义插件来自 `tools/build/`：`thirdPartyNotices()` 生成 `out/third-party-notices.txt`、`pageRuntime()` 注入 artifact 运行时、`pdfjsData()` 处理 PDF 资源、`cn({ full: true, out: 'src/lib/cn-tables.ts' })` 输出主题感知的 `cn` 表。
  - preload 使用 `isolatedEntries: true` 与三个入口 `index`/`tray`/`overlay`，注释说明原因是沙箱化 preload 不能 require 自己的 chunk；renderer 对应三个 HTML 入口 `index.html`/`tray.html`/`overlay.html`，开启 `minify: true`。
- `vite.viewers.config.mts`：root 为 `src/renderer/src/viewers`，`base: './'`，输出到 `out/viewers`，三个入口 `document`/`slides`/`sheet`，`cssCodeSplit: true`，入口文件名固定为 `[name].js`（供页面按相对路径加载）。
- 其他构建期脚本：`tools/build/integrity.ts` 为宿主 Web 客户端写入 SRI `integrity`；`postinstall` 执行 `install-electron` 与 `node tools/install/app-deps.mjs`；`pnpm.patchedDependencies` 以 `patches/` 下的 4 个补丁覆盖 `@electron/notarize`、`@shadcn/react`、`streamdown`、`pdfjs-dist`。
- 原生辅助进程：macOS Dynamic Island 由 `node native/island/build.mjs` 构建（`--universal` 生成通用二进制），daemon 由 `tools/daemon/package.mjs` 打包。

## 三、类型检查与测试

- `pnpm typecheck` 依次运行 node / web / tools / shared / plugin-api 五个 `tsc -p` 项目，node 与 web 使用 `--noEmit --composite false --incremental` 并写入 `node_modules/.cache/tsbuildinfo/*.tsbuildinfo`。`typecheck:fast` 用 `tsgo`（`@typescript/native-preview`）执行同一组项目。
- `tsconfig.json` 仅做引用聚合（`references` 指向 `tsconfig.node.json` 与 `tsconfig.web.json`）；`tsconfig.tools.json`、`src/shared/tsconfig.json`、`packages/plugin-api/tsconfig.json` 为独立配置。
- `vitest.config.mts` 定义三个 project：`unit`（`src/**/*.test.ts`，`pool: 'threads'`，`isolate: false`）、`isolated`（`ISOLATED_UNIT_TESTS`，`isolate: true`）、`integration`（`INTEGRATION_TESTS`，`pool: 'forks'`），路径清单来自 `tools/testing/projects.mjs`；本地 `maxWorkers` 限制为 `50%`，CI 中不限制。配置内置 `hugeiconsStub()` 插件，把测试中的 `@hugeicons/core-free-icons` 导入替换为轻量桩。

## 四、打包与分发

- `electron-builder.yml`：`appId: sh.kettu.app`，输出目录 `dist`，构建资源目录 `build`。
  - `extraResources` 包含第三方声明、`resources/tray`、`resources/app-icons` 与 `out/helpers`（仅 `kettu-island`）；`asarUnpack: out/main/chunks/router-*.js`（注释说明 session router 运行在用户 Node.js 上，无法读取 asar 内文件）。
  - `npmRebuild: false`；`electronFuses.enableNodeCliInspectArguments: false`；`publish` 配置为 GitHub 草稿（`releaseType: draft`）。
  - mac 默认 `target: dmg`、`identity: '-'`（ad-hoc 签名）、`hardenedRuntime: false`、`notarize: false`；win 为 `nsis`（`oneClick: false`、`allowToChangeInstallationDirectory: true`、`include: build/installer.nsh`）；linux 为 `AppImage`。
  - mac / win / linux 各自重复声明 `files`（`out/**/*`、`package.json`、`!out/third-party-notices.txt`）；注释记录了为什么不写在顶层——electron-builder 对平台 `files` 集合单独处理，顶层缺少包含式 `**/*`，会让排除规则把整个项目拷入 `app.asar`。
  - 产物名模式：dmg `${productName}-${version}-${arch}.${ext}`，nsis `...-${arch}-setup.${ext}`，AppImage 不含版本（便于更新替换）。
- `electron-builder.mac-signed.yml` 继承主配置，追加 `zip` 目标（Squirrel.Mac 用）、`identity: ''`、`forceCodeSigning: true`、`hardenedRuntime: true`、`notarize: true` 与签名版 dmg 背景。

## 五、CI（`.github/workflows/ci.yml`）

- 触发条件：`pull_request`（opened / synchronize / reopened / ready_for_review）与 `push` 到 `dev`；`concurrency` 分组 `ci-${{ github.ref }}` 且 `cancel-in-progress: true`。
- **prepare**：核对 PR 是否为 draft（`gh api` 重新查询）；按改动文件后缀分流——`ts/tsx/mts/cts/js/mjs/cjs/json/yaml/yml` 置 `code=true, lint=true`，`css/html/svg/md` 置 `code=false, lint=true`，其余两者皆 false。
- **typecheck**、**lint**、**test** 三个 job 依赖 prepare 输出做条件跳过；test 仅在 `pull_request` 运行。三者均用 `pnpm install --frozen-lockfile --ignore-scripts --prefer-offline`。
- typecheck job 内并发运行 web（`NODE_OPTIONS=--max-old-space-size=8192`）、node（4096）与其余三个项目，日志按项目缓冲；注释说明 renderer 类型检查约需 4.4 GB。
- lint job 运行 `eslint --cache --cache-strategy content --concurrency=auto .`，随后执行 `tools/lint/css-colors.mjs`、`css-vars.mjs`、`contrast.mjs`、`test-hygiene.mjs`，并单独运行 `pnpm format:check --cache --cache-strategy content`。
- 最终 **check** job 的 `name` 在 draft 时为 `CI (draft)`、否则为 `CI`；注释说明该名称是 main 分支 ruleset 要求的检查项，草稿期必须避免以 `CI` 名义通过。
- runner 选择：受信任分支（dev 推送或非 fork PR）可用 `vars.CI_LINUX_RUNNER || vars.LINUX_RUNNER`，fork PR 固定在 `ubuntu-24.04`。

## 六、发布流程（`.github/workflows/release.yml`）

- 手工 `workflow_dispatch`，输入 `version`（如 `0.0.4`，留空仅校验）与 `notes`。**version** job 校验：必须在 `refs/heads/main`、`version` 匹配 `^[0-9]+\.[0-9]+\.[0-9]+$`、`notes` 非空、远端不存在 `v<version>` 标签。
- **mac-signing** job 调用 `node tools/workflow/mac-signing.mjs`，仅传入各密钥是否存在（不传值），输出 `signed` 与 `notarize`（`api-key` 或 `apple-id`）；注释说明「全有才签名、全无则 ad-hoc、半配置在此失败」。
- **build** matrix 6 项：mac arm64 / x64、win x64 / arm64、linux x64 / arm64，每架构在独立 runner 上构建（注释：node-pty 按测试机编译或选取）。步骤顺序：
  1. `npm pkg set "version=$VERSION"`（main 上保持 `0.0.0`，发布不产生版本提交）；
  2. 刷新价格快照 `tools/usage/update-prices.mjs --if-changed` 与 harness 版本 `tools/harnesses/update-versions.mjs`（失败保留已提交快照并告警）；
  3. `pnpm build`，注入 `MAIN_VITE_UPDATE_MODE`（`install` 或 `link`，签名 macOS 构建为 `install`）；
  4. linux x64 上打包 Web 客户端 `pnpm build:web:hosted` / `build:web:relay` 并生成 sha256；
  5. macOS 选择 Xcode 26+（Icon Composer 图标需 actool），构建 Dynamic Island helper，部分平台打包 daemon；
  6. 未签名路径执行 `electron-builder <target> --publish never`（`CSC_IDENTITY_AUTO_DISCOVERY: 'false'`）；签名路径改用 `--config electron-builder.mac-signed.yml` 并写入 App Store Connect API key；
  7. 签名构建用 `codesign --verify --deep --strict`、`spctl --assess`（检查 `source=Notarized Developer ID`）与 `tools/workflow/mac-stapler.mjs` 校验 dmg 与 zip 内的 app；
  8. 构建并签名 Tier 3 原生插件 `kettu-island-darwin-universal`（`tools/workflow/sign-native-plugin-mac.mjs`）。
- **test** job 在同一流水线运行 `pnpm test`。
- **publish** job：合并各架构的 update feed（`latest.yml` 期望 2 个文件、`latest-mac.yml` 2 或 4、`latest-linux.yml`/`latest-linux-arm64.yml` 各 1，数量不符即失败），`yq` 写入 `releaseNotes`，校验 daemon checksum 行为 3；随后由 `tools/workflow/sign-update-files.mjs` 以 `UPDATE_SIGNING_KEY` 签名 update 文件、`install.sh` 与 checksum，并由 `tools/workflow/build-native-plugins-manifest.mjs` 生成原生插件清单；有 `version` 时以 `gh release create --draft` 创建草稿，已存在且为草稿则移动 target 并 `--clobber` 重传，已发布则失败并提示「release the fix as a new version」。发布草稿会打上 `v<version>` 标签并触发 `docker.yml`。

## 七、容器镜像与镜像站

- `docker.yml`：由 `release: published` 或手工输入 `version` 触发；使用 `tools/daemon/Dockerfile`，构建 `linux/amd64` 镜像并运行检查（`--version` 等于版本、`kettu direct` 输出 `listen on port 4567.`、`kettu status`、以及通过 `/opt/kettu/daemon/plugin-host.cjs` 加载 `quickjs.wasm` 执行脚本返回 42），检查通过后推送 `linux/amd64,linux/arm64` 到 `ghcr.io/kettuai/kettu`，标签为 `version`、`minor`，仅在当前为 latest release 时附加 `latest`。
- `cnb-mirror.yml`：在 `release: published`、每小时 cron 与手工触发时，将桌面端 release 资产与多架构 Docker 镜像镜像到腾讯云 CNB（由 `vars.CNB_REPO` 与 `secrets.CNB_TOKEN` 控制启用），并另行巡检 `KettuAI/android` 最新正式版，以 `android-v<ver>` 标签同步。
- `harness-checks.yml`：每 6 小时 cron 与手工触发，检查 Kettu 安装或驱动的 harness 新版本，作为独立 artifact 留存，并对连续两次失败的版本开 issue；不参与 PR CI。

## 八、已记录/强制的约束

- `AGENTS.md` 记录：仅运行期由进程加载（而非打包）的模块放 `dependencies`（如 `node-pty`、`electron-updater`），仅 renderer 使用的库放 `devDependencies`（由 Vite 打包）；`pnpm shadcn add` 会装入 `dependencies`，需手动移动。`CONTRIBUTING.md` 有相同说明。
- `AGENTS.md` 记录：`pnpm typecheck:fast`（tsgo）仅用于本地，CI 门禁使用 `tsc`；`pnpm lint` 会拒绝令牌之外的颜色字面量（由 `tools/lint/css-colors.mjs` 等脚本实现）。
- `AGENTS.md` 记录：PR 上的 CI 仅在 Linux 执行类型检查、lint、格式检查与测试；全平台构建与打包是发布流水线的门禁。
- 代码层面的显式约束：preload 采用 `isolatedEntries`（沙箱 preload 不能 require chunk）；`asarUnpack` 的 router chunk 需在 asar 外；`electron-builder.yml` 中平台级 `files` 的写法有注释解释其必要性；`electronFuses.enableNodeCliInspectArguments: false` 防止 `--inspect` 打开无人查看的主进程 inspector。
- 版本号策略：`package.json` 在 main 分支保持 `0.0.0`，发布版本仅在 release 工作流构建时通过 `npm pkg set` 注入，标签 `vX.Y.Z` 在发布草稿时由 GitHub 创建；镜像与 update feed 均按该版本号组织。
