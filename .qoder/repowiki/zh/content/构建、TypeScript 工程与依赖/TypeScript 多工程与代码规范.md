# TypeScript 多工程与代码规范

<cite>
**本文引用的文件**
- [tsconfig.json](file://tsconfig.json)
- [tsconfig.node.json](file://tsconfig.node.json)
- [tsconfig.web.json](file://tsconfig.web.json)
- [tsconfig.tools.json](file://tsconfig.tools.json)
- [src/shared/tsconfig.json](file://src/shared/tsconfig.json)
- [packages/plugin-api/tsconfig.json](file://packages/plugin-api/tsconfig.json)
- [package.json](file://package.json)
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml)
- [eslint.config.mjs](file://eslint.config.mjs)
- [.prettierrc.yaml](file://.prettierrc.yaml)
- [.prettierignore](file://.prettierignore)
- [tools/lint/eslint-plugin.mjs](file://tools/lint/eslint-plugin.mjs)
- [tools/lint/color-literals.mjs](file://tools/lint/color-literals.mjs)
- [tools/lint/css-colors.mjs](file://tools/lint/css-colors.mjs)
- [tools/lint/css-vars.mjs](file://tools/lint/css-vars.mjs)
- [tools/lint/contrast.mjs](file://tools/lint/contrast.mjs)
- [tools/lint/test-hygiene.mjs](file://tools/lint/test-hygiene.mjs)
- [tools/testing/projects.mjs](file://tools/testing/projects.mjs)
- [src/preload/index.d.ts](file://src/preload/index.d.ts)
- [src/shared/runtime.d.ts](file://src/shared/runtime.d.ts)
- [src/shared/socket-port.ts](file://src/shared/socket-port.ts)
- [src/shared/node-runtime.ts](file://src/shared/node-runtime.ts)
- [src/shared/artifact-runtime/runtime.ts](file://src/shared/artifact-runtime/runtime.ts)
- [packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts)
- [packages/plugin-api/package.json](file://packages/plugin-api/package.json)
- [packages/plugin-api/README.md](file://packages/plugin-api/README.md)
- [src/agent-host/claude/driver.ts](file://src/agent-host/claude/driver.ts)
- [.github/workflows/ci.yml](file://.github/workflows/ci.yml)
- [AGENTS.md](file://AGENTS.md)
</cite>

## 目录

1. [引言：为什么需要五个 TypeScript 工程](#引言为什么需要五个-typescript-工程)
2. [工程拓扑](#工程拓扑)
3. [职责矩阵与契约归属判定](#职责矩阵与契约归属判定)
4. [typecheck 的拆分与增量缓存](#typecheck-的拆分与增量缓存)
5. [tsgo 快速校验及其边界](#tsgo-快速校验及其边界)
6. [编译选项的纪律](#编译选项的纪律)
7. [ESLint 的分层配置](#eslint-的分层配置)
8. [lint 流水线逐项解析](#lint-流水线逐项解析)
9. [Prettier 与格式化约定](#prettier-与格式化约定)
10. [性能与维护要点](#性能与维护要点)
11. [常见问题排查](#常见问题排查)
12. [结论](#结论)
13. [附录：命令速查](#附录命令速查)

## 引言：为什么需要五个 TypeScript 工程

Kettu 是一个多进程的桌面应用：主进程负责窗口与生命周期，预加载脚本把窄接口挂到 `window.kettu`，智能体宿主与插件宿主作为独立进程运行，渲染层是 React 页面，而 `src/shared` 同时被上述所有进程、被独立打包的页面运行时、以及仓库外的插件作者所引用。同一个 `src/shared` 目录，在不同运行时里看到的全局环境并不相同：宿主进程看到 Node 与 Electron，渲染层看到 DOM，页面运行时只能看到浏览器的 DOM 子集，而插件脚本运行在 QuickJS 沙箱里。

如果只用一个 TypeScript 工程：

- 为了让渲染层通过，工程必须引入 `DOM` 库；为了让宿主通过，又必须引入 Node 类型。两套全局同时在场时，在宿主代码里写 `document`、在渲染层写 `process` 都能编译通过，跨进程契约的边界就消失了。
- 模块解析只能选一种。渲染层走 Vite 的打包器解析（无扩展名、路径别名），工具脚本要能被 Node 直接执行（NodeNext、显式扩展名、可擦除语法），插件 API 要按 CommonJS 被第三方消费，三者无法共用一个 `moduleResolution`。
- 检查严格度只能取最松的那一档。插件 API 的声明文件需要 `skipLibCheck: false` 被完整检查，而全仓依赖的第三方声明需要 `skipLibCheck: true` 才不至于被噪声淹没。

因此 Kettu 选择“按运行时拆工程”：**一个工程对应一套全局环境、一套模块格式和一套检查严格度**，五个工程共同构成“同一份契约在多端都成立”的证明体系。`src/shared` 是这套体系的枢纽，也是唯一被三个工程共同覆盖的目录。

**小节来源**
- [tsconfig.node.json:1-47](file://tsconfig.node.json#L1-L47)
- [tsconfig.web.json:1-34](file://tsconfig.web.json#L1-L34)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [src/shared/runtime.d.ts:1-3](file://src/shared/runtime.d.ts#L1-L3)

## 工程拓扑

### 根 solution 文件

仓库根 `tsconfig.json` 只承担两件事：把自己声明成 solution 入口，以及提供编辑器可见的路径别名。`files` 为空数组，`references` 指向 `tsconfig.node.json` 与 `tsconfig.web.json`；`compilerOptions.paths` 声明 `@renderer/*` 与 `@shared/*` 两个别名。它自己不编译任何文件，目的是让编辑器在“打开根目录”时同时装载 node 与 web 两个子工程，而不把两套全局混进同一个程序。

需要强调两点：

- 根 solution 的 `references` 只有两个工程。`tools`、`shared` 自检与 `plugin-api` 并不通过 solution 加载，而是由 `package.json` 的脚本单独驱动。它们的检查范围与主程序的检查范围在职责上分离。
- 根 solution 中的 `paths` 是给编辑器和 IDE 的“裸路径”提示；真正参与类型解析的 `paths` 在各自子工程里重新声明（node 工程只声明 `@shared/*`，web 工程声明 `@renderer/*` 与 `@shared/*`）。这是有意的：宿主代码不应解析 `@renderer/*`。

```mermaid
graph TB
    Root["根 tsconfig.json<br/>files 为空，仅 solution 与路径别名"]
    NodeP["tsconfig.node.json<br/>主进程 / 预加载 / 共享 / 智能体宿主 / 插件宿主"]
    WebP["tsconfig.web.json<br/>渲染层 / 页面运行时 / window.kettu"]
    ToolsP["tsconfig.tools.json<br/>NodeNext 工具脚本"]
    SharedP["src/shared/tsconfig.json<br/>跨运行时契约自检"]
    PluginP["packages/plugin-api/tsconfig.json<br/>插件作者视角的 API 类型"]
    Scripts["package.json 中的 typecheck 系列脚本"]
    SharedSrc["src/shared 源码"]

    Root --> NodeP
    Root --> WebP
    Scripts --> NodeP
    Scripts --> WebP
    Scripts --> ToolsP
    Scripts --> SharedP
    Scripts --> PluginP
    SharedSrc --> NodeP
    SharedSrc --> WebP
    SharedSrc --> SharedP
```

**图表来源**
- [tsconfig.json:1-10](file://tsconfig.json#L1-L10)
- [tsconfig.node.json:1-47](file://tsconfig.node.json#L1-L47)
- [tsconfig.web.json:1-34](file://tsconfig.web.json#L1-L34)
- [package.json:20-50](file://package.json#L20-L50)

### 1. `tsconfig.node.json`：服务端与宿主进程

这个工程覆盖除渲染层以外的全部源码，以及构建、测试配置文件。

| 维度 | 取值 |
| --- | --- |
| `target` / `lib` | `ES2025` / `["ES2025"]`（刻意不含 DOM） |
| `types` | `["node", "electron-vite/node"]` |
| `module` / `moduleResolution` | `ESNext` / `bundler` |
| 关键开关 | `strict`、`verbatimModuleSyntax`、`allowImportingTsExtensions`、`isolatedModules`、`noEmit`、`composite: true` |
| 额外严格项 | `noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`、`skipLibCheck` |
| `paths` | 仅 `@shared/*` |
| `include` | `electron.vite.config.ts`、`tools/build/third-party-notices.ts`、`vitest.config.mts`、`vite.viewers.config.mts` 等构建与测试配置，以及 `src/main`、`src/preload`、`src/shared`、`src/agent-host`、`src/plugin-host` 等源码根 |
| `exclude` | `src/shared/artifact-runtime/runtime.ts`、`runtime.test.ts`、`src/shared/runtime.d.ts`、`src/shared/node_modules` |

`exclude` 中的两项是本工程最关键的设计：

- `src/shared/artifact-runtime/runtime.ts` 是注入到每个 HTML 页面的运行时脚本，它的执行环境是浏览器页面，必须使用 DOM 类型。Node 工程没有 DOM 库，因此把它排除，交给 web 工程用 DOM 校验。文件头注释也明确它“在 artifact 的页面里运行，对 Kettu 没有别的可达面”。
- `src/shared/runtime.d.ts` 是 `src/shared` 自检专用的“最小 Web 平台全局声明”。在 node 工程里它必须被排除，否则 Node 原生声明与这份手写声明会重复定义 `setTimeout`、`URL`、`Blob` 等符号并产生冲突。配置注释直接说明了这一点：shared 包自己的全局只服务于它自己的检查，在宿主里由 Node 的类型取代。
- `runtime.test.ts` 与 `runtime.ts` 成对排除，避免测试文件在 Node 全局下被校验。

**小节来源**
- [tsconfig.node.json:2-24](file://tsconfig.node.json#L2-L24)
- [tsconfig.node.json:25-46](file://tsconfig.node.json#L25-L46)
- [src/shared/artifact-runtime/runtime.ts:1-8](file://src/shared/artifact-runtime/runtime.ts#L1-L8)

### 2. `tsconfig.web.json`：渲染层与页面运行时

| 维度 | 取值 |
| --- | --- |
| `target` / `lib` | `ES2025` / `["ES2025", "DOM", "DOM.Iterable"]` |
| `jsx` | `react-jsx` |
| `types` | `["vite/client"]` |
| `module` / `moduleResolution` | `ESNext` / `bundler` |
| 关键开关 | `strict`、`verbatimModuleSyntax`、`isolatedModules`、`composite: true`、`skipLibCheck` |
| 额外严格项 | `noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch` |
| `paths` | `@renderer/*`、`@shared/*` |
| `include` | `src/renderer/src/**/*`、`src/preload/*.d.ts`、`src/shared/**/*` |
| `exclude` | `src/shared/socket-port.ts`、`src/shared/node-runtime.ts`、`node-runtime.test.ts`、`src/shared/log/**`、`src/shared/runtime.d.ts`、`src/shared/node_modules` |

与 node 工程互为镜像：web 工程没有 Node 类型，因此把依赖 Node 内置模块的共享文件排除。

- `src/shared/socket-port.ts` 依赖 `node:crypto`、`node:fs/promises`、`node:net`、`node:os`、`node:path`，只属于“在 Node 下运行的宿主”。
- `src/shared/node-runtime.ts` 依赖 `node:fs`、`node:path` 与 `NodeJS.Platform`，用于在 Electron 下定位可用的 Node 可执行文件。
- `src/shared/log/**` 是宿主进程写日志的实现，只存在于 Node 侧。
- `src/shared/runtime.d.ts` 同样被排除：web 工程用真实的 DOM 声明，不需要手写最小声明。

`include` 中的 `src/preload/*.d.ts` 是**渲染层能看见 `window.kettu` 的唯一通道**。`src/preload/index.d.ts` 只做一件事：从 `@shared/ipc` 引入 `KettuApi` 类型，并用 `declare global` 扩展 `Window`。它不包含任何运行时代码，只作为类型声明被 web 工程吸收。

**小节来源**
- [tsconfig.web.json:2-23](file://tsconfig.web.json#L2-L23)
- [tsconfig.web.json:24-33](file://tsconfig.web.json#L24-L33)
- [src/preload/index.d.ts:1-7](file://src/preload/index.d.ts#L1-L7)
- [src/shared/socket-port.ts:1-12](file://src/shared/socket-port.ts#L1-L12)
- [src/shared/node-runtime.ts:1-28](file://src/shared/node-runtime.ts#L1-L28)

### 3. `tsconfig.tools.json`：可被 Node 直接执行的脚本

| 维度 | 取值 |
| --- | --- |
| `target` / `lib` | `ES2024` / `["ES2024"]` |
| `module` / `moduleResolution` | `NodeNext` / `NodeNext` |
| `types` | `["node"]` |
| 关键开关 | `strict`、`allowJs`、`verbatimModuleSyntax`、`erasableSyntaxOnly`、`allowImportingTsExtensions`、`noEmit`、`skipLibCheck` |
| 额外严格项 | `noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch` |
| `include` | `tools/**/*.ts`、`tools/**/*.mjs` |
| `exclude` | `tools/brand` |

三处与其它工程不同：

1. **`NodeNext` 而不是 `bundler`。** 工具脚本不经过打包器，由 `node` 直接运行（例如 `pnpm lint` 中的四个 `node tools/lint/*.mjs`）。NodeNext 会按 `package.json` 的 `type` 字段判定每个文件是 ESM 还是 CommonJS，这与真实执行环境一致。根 `package.json` 没有声明 `"type": "module"`，因此该工程把 `.ts` 视为 CommonJS。
2. **`erasableSyntaxOnly`。** 它拒绝所有“需要代码生成才能运行”的语法（运行时 `enum`、带运行时代码的 `namespace`、构造函数参数属性、`import = require` 等），保证脚本可以被 Node 的“类型擦除”方式直接执行，不需要先编译。这条规则只在这个工程开启，因为它只约束“要被 Node 直接跑”的代码。
3. **`exclude: ["tools/brand"]`。** 品牌资源生成器 `tools/brand/build.mjs` 以 ESM 方式 `import` 了 `src/shared/brand.ts`；在 NodeNext 下，那个 `.ts` 会被判为 CommonJS，导入形式因此不成立。配置注释给出了原因。该目录通过 `pnpm exec electron tools/brand/build.mjs` 手动运行，不属于常规校验面。

`allowJs` 让 `.mjs` 被纳入作用域，而每个脚本首行的 `// @ts-check` 负责打开该文件的类型检查——`tools/lint` 下的检查脚本正是这种形态。

**小节来源**
- [tsconfig.tools.json:1-22](file://tsconfig.tools.json#L1-L22)
- [package.json:37-39](file://package.json#L37-L39)
- [tools/lint/eslint-plugin.mjs:1-3](file://tools/lint/eslint-plugin.mjs#L1-L3)

### 4. `src/shared/tsconfig.json`：workspace 包的自校验

`pnpm-workspace.yaml` 只声明了一个 workspace 包：`src/shared`。因此 `src/shared` 既能在源码树里被别名引用，也能在自检时以“包”的身份独立编译。

| 维度 | 取值 |
| --- | --- |
| `target` / `lib` | `ES2025` / `["ES2025"]` |
| `types` | `[]`（刻意不含 `node`，也不含 DOM） |
| `module` / `moduleResolution` | `ESNext` / `bundler` |
| 关键开关 | `strict`、`verbatimModuleSyntax`、`isolatedModules`、`noEmit`、`skipLibCheck` |
| `paths` | `@shared/*` → `./*` |
| `include` | `**/*` |
| `exclude` | `node_modules`、`**/*.test.ts`、`log/**`、`socket-port.ts`、`node-runtime.ts`、`antigravity-config-link.ts`、`artifact-runtime/runtime.ts` |

这个工程的“运行环境”是刻意受限的：`types: []` 意味着没有任何环境包，`include: ["**/*"]` 会把根目录的 `runtime.d.ts` 一并纳入，于是 `src/shared` 里能用的全局恰好只有 `runtime.d.ts` 声明的那一部分——定时器、`console`、`TextEncoder`/`TextDecoder`、`URL`/`URLSearchParams`、`AbortSignal`/`AbortController`、`Blob`/`File`/`FormData`、`fetch`/`RequestInit`/`Response`、`WebSocket` 等浏览器、Node 与 React Native 运行时共同提供的子集。

排除表体现了三类“不属于共同子集”的文件：

- 仅 Node：`log/**`、`socket-port.ts`、`node-runtime.ts`；
- 仅页面：`artifact-runtime/runtime.ts`；
- 其它平台特例：`antigravity-config-link.ts`。它不在 shared 自检范围内，但仍会被 node 与 web 两个工程检查，因为两者的 `include` 都覆盖 `src/shared/**/*` 且未排除它——也就是说，它的类型正确性仍有两道保障，只是不被计入“跨运行时子集”的约束。

`runtime.d.ts` 的注释明确了它的角色：shared 代码只允许使用“浏览器、Node.js 与带 Expo 运行时的 React Native 都提供的那部分 Web 平台”，并且这份声明只被这个包自己的检查读取，进程的检查改用 DOM 或 Node 的声明。

**小节来源**
- [pnpm-workspace.yaml:1-2](file://pnpm-workspace.yaml#L1-L2)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [src/shared/runtime.d.ts:1-3](file://src/shared/runtime.d.ts#L1-L3)

### 5. `packages/plugin-api/tsconfig.json`：插件作者视角

| 维度 | 取值 |
| --- | --- |
| `target` / `lib` | `ES2022` / `["ES2022"]` |
| `types` | `[]` |
| `module` | `CommonJS` |
| 关键开关 | `strict`、`allowJs`、`checkJs`、`noEmit`、`skipLibCheck: false` |
| `files` | `index.d.ts` |
| `include` | `sample/**/*.js` |

这个工程不是在检查 Kettu 自己的实现，而是在检查**外部插件作者会看到的 API 表面**：

- `packages/plugin-api/index.d.ts` 用 `declare global` 暴露沙箱里的两个全局——`console` 与 `kettu`，其中 `kettu` 的类型是 `Kettu` 接口，调用签名由 `KettuCalls`、`KettuEvents`、钩子结果等映射类型共同约束。
- `files: ["index.d.ts"]` 把声明文件本身当作程序入口；`include: ["sample/**/*.js"]` 加上 `checkJs`，把示例插件脚本（`packages/plugin-api/sample`）也纳入检查，从而验证“作者照文档写出来的脚本确实能通过类型校验”。
- `skipLibCheck: false` 与其它工程相反：其它工程跳过依赖声明以换取速度，这里必须完整检查自己的 `.d.ts`，因为它是被分发出去的产品。
- `module: CommonJS` 对应沙箱脚本的模块形态；`types: []` 保证示例脚本不会意外用上 Node 或 DOM 的全局。
- 该包在 `package.json` 中标记为 `private`，`types` 指向 `index.d.ts`，README 也说明它不发布，放在仓库里是为了让 API 与类型同步演进。

**小节来源**
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)
- [packages/plugin-api/package.json:1-8](file://packages/plugin-api/package.json#L1-L8)
- [packages/plugin-api/index.d.ts:1430-1436](file://packages/plugin-api/index.d.ts#L1430-L1436)
- [packages/plugin-api/README.md:1-10](file://packages/plugin-api/README.md#L1-L10)

### 排除表的同步关系

五个工程里有三张“排除表”（node、web、shared 自检）共同决定了一个共享文件被谁校验。把它们并排看，契约归属就一目了然：

| 文件 / 目录 | node | web | shared 自检 | 说明 |
| --- | --- | --- | --- | --- |
| `artifact-runtime/runtime.ts` | 排除 | **校验** | 排除 | 页面运行时，需要 DOM |
| `artifact-runtime/runtime.test.ts` | 排除 | 校验 | 排除（测试统一排除） | 与运行时成对 |
| `runtime.d.ts` | 排除 | 排除 | **校验** | shared 专用的最小全局声明 |
| `socket-port.ts` | 校验 | 排除 | 排除 | 依赖 `node:net`、`node:crypto` 等 |
| `node-runtime.ts` | 校验 | 排除 | 排除 | 依赖 `node:fs`、`node:path`、`NodeJS` 类型 |
| `log/**` | 校验 | 排除 | 排除 | 宿主日志文件 |
| `antigravity-config-link.ts` | 校验 | 校验 | 排除 | 仅从 shared 自检中剔除 |
| 其它 `src/shared/**` | 校验 | 校验 | **校验** | 跨运行时共同子集，三方同时约束 |
| `src/preload/*.d.ts` | 校验 | **校验** | 不适用 | 渲染层获得 `window.kettu` 的通道 |

由此得到一条维护规则：**新增一个共享文件时，必须同时回答“它在哪个运行时里合法”**。答案若是“只在 Node”，就同时加进 web 与 shared 两张排除表；若是“只在页面”，就加进 node 与 shared 两张排除表；若两边都合法，则什么都不加，让它接受三方校验。漏改任何一张表，都会出现“一个工程过、另一个工程挂”或更糟的“两个工程都过、但运行时崩”的情况。

**小节来源**
- [tsconfig.node.json:39-46](file://tsconfig.node.json#L39-L46)
- [tsconfig.web.json:26-33](file://tsconfig.web.json#L26-L33)
- [src/shared/tsconfig.json:24-34](file://src/shared/tsconfig.json#L24-L34)

## 职责矩阵与契约归属判定

### 五个工程的职责矩阵

| 工程 | 定义文件 | 运行时与全局 | 模块格式 | 覆盖范围 | 它唯一能抓住的错误 |
| --- | --- | --- | --- | --- | --- |
| node | `tsconfig.node.json` | Node + Electron，无 DOM | `ESNext` + `bundler` | 主进程、预加载、共享、智能体宿主、插件宿主、构建/测试配置 | 宿主代码误用 DOM API；共享文件偷偷依赖 Node 之外的东西 |
| web | `tsconfig.web.json` | DOM + JSX，无 Node | `ESNext` + `bundler` | 渲染层、`src/preload/*.d.ts`、共享（除 Node 专属） | 渲染层误用 Node API；`window.kettu` 类型缺失或与契约不符 |
| tools | `tsconfig.tools.json` | Node，无 DOM | `NodeNext` | `tools/**/*.ts`、`tools/**/*.mjs` | 脚本用了 Node 无法直接执行的语法；ESM/CJS 判定错误 |
| shared 自检 | `src/shared/tsconfig.json` | 无任何环境包，仅 `runtime.d.ts` | `ESNext` + `bundler` | `src/shared/**`（除 Node/页面专属） | 共享代码用了“某一端才有”的全局，破坏跨运行时契约 |
| plugin-api | `packages/plugin-api/tsconfig.json` | 无环境包 | `CommonJS` | `index.d.ts` + 示例脚本 | API 声明本身不合法；示例脚本与 API 不匹配 |

矩阵体现的分工可以概括为：**node 与 web 是两个“真实世界”的检查器，shared 自检是“最小公约数”的检查器，tools 与 plugin-api 是两个“特殊消费方”的检查器。**

### 契约文件应归哪个工程校验：判定清单

对任意一个文件，按顺序回答下面五个问题，第一个“是”即决定归属：

1. **它在 `tools/` 下吗？** 是 → `tools` 工程。例外：`tools/brand` 被排除，它由人工以 Electron 运行。
2. **它在 `packages/plugin-api/` 下吗？** 是 → `plugin-api` 工程。声明文件与示例脚本是一个整体。
3. **它在 `src/renderer/` 下吗？** 是 → `web` 工程。
4. **它只在浏览器页面里运行吗？**（典型判据：需要 `document`、`window`、DOM 事件、或 `artifact-runtime` 的页面上下文）是 → `web` 工程，并从 node 与 shared 自检中排除。
5. **它只在 Node 进程里运行吗？**（典型判据：`import` 了 `node:*` 内置模块、使用 `process`、`Buffer`、`NodeJS.*`）是 → `node` 工程，并从 web 与 shared 自检中排除。
6. **以上都不是** → 它属于“跨运行时共同子集”，必须同时通过 `shared` 自检、`node`、`web` 三方校验。

按文件类型归纳的常见结论：

| 契约 / 文件 | 归属 | 判定依据 |
| --- | --- | --- |
| `src/shared/ipc.ts`（IPC 通道与 `KettuApi`） | shared + node + web | 纯类型与常量，三端都要用；preload 实现与渲染层调用都必须对得上 |
| `src/preload/index.d.ts`（`Window.kettu`） | web（必过）+ node | web 的 `include` 含 `src/preload/*.d.ts`；node 的 `include` 含 `src/preload/**/*` |
| `src/preload/index.ts`（桥接实现） | node | 属于预加载运行时代码 |
| `src/shared/artifact-runtime/runtime.ts` | web | 页面运行时的 DOM 依赖 |
| `src/shared/socket-port.ts`、`node-runtime.ts`、`log/**` | node | Node 内置模块 |
| `src/shared` 下的其它纯逻辑 | 三方共同 | 只用 `runtime.d.ts` 的全局 |
| `tools/**/*.{ts,mjs}` | tools | NodeNext + 可擦除语法 |
| `packages/plugin-api/index.d.ts` 与示例 | plugin-api | 外部作者视角 |
| `eslint.config.mjs`、`tools/lint/*.mjs` | tools（ESLint 通过 `allowJs` 与 `// @ts-check` 检查） | 工具脚本 |

```mermaid
flowchart TD
    Q1{"文件在 tools/ 下吗"} -- 是 --> A1["归 tools 工程"]
    Q1 -- 否 --> Q2{"文件在 packages/plugin-api/ 下吗"}
    Q2 -- 是 --> A2["归 plugin-api 工程"]
    Q2 -- 否 --> Q3{"文件在 src/renderer/ 下吗"}
    Q3 -- 是 --> A3["归 web 工程"]
    Q3 -- 否 --> Q4{"只在浏览器页面运行吗"}
    Q4 -- 是 --> A4["归 web 工程<br/>同时从 node 与 shared 自检排除"]
    Q4 -- 否 --> Q5{"只在 Node 进程运行吗"}
    Q5 -- 是 --> A5["归 node 工程<br/>同时从 web 与 shared 自检排除"]
    Q5 -- 否 --> A6["三方共同校验<br/>shared 自检 + node + web"]
```

**图表来源**
- [tsconfig.node.json:25-46](file://tsconfig.node.json#L25-L46)
- [tsconfig.web.json:23-33](file://tsconfig.web.json#L23-L33)
- [src/shared/tsconfig.json:24-34](file://src/shared/tsconfig.json#L24-L34)
- [tsconfig.tools.json:20-22](file://tsconfig.tools.json#L20-L22)
- [packages/plugin-api/tsconfig.json:13-15](file://packages/plugin-api/tsconfig.json#L13-L15)

### 契约如何被三方同时约束

`src/shared` 的价值不在于“代码复用”，而在于它让同一个文件同时接受三套互不相同的全局环境检查。一个只在 node 与 web 都通过的共享文件，才真正具备跨进程可移植性。

```mermaid
graph LR
    Contract["src/shared 中的契约文件"]
    S["shared 自检<br/>只有 runtime.d.ts 的全局"]
    N["node 工程<br/>Node 与 Electron 全局"]
    W["web 工程<br/>DOM 全局"]
    Contract --> S
    Contract --> N
    Contract --> W
```

**图表来源**
- [src/shared/tsconfig.json:4-20](file://src/shared/tsconfig.json#L4-L20)
- [tsconfig.node.json:2-18](file://tsconfig.node.json#L2-L18)
- [tsconfig.web.json:2-18](file://tsconfig.web.json#L2-L18)

举例说明三者的互补性：某共享模块里写了 `localStorage`，web 工程会通过（DOM 提供），node 工程会失败（无 DOM）；写成 `process.env`，node 会通过，web 会失败；而写成 `runtime.d.ts` 未声明的任何一端专属全局，shared 自检会失败。三道闸门叠加，才等价于“这个文件在所有运行时都成立”。

## typecheck 的拆分与增量缓存

### 串行入口

`pnpm typecheck` 按固定顺序串行执行五个子命令，使用 `&&` 连接，任何一步失败即中断：

| 顺序 | 命令 | 实际参数 |
| --- | --- | --- |
| 1 | `pnpm typecheck:node` | `tsc --noEmit -p tsconfig.node.json --composite false --incremental --tsBuildInfoFile node_modules/.cache/tsbuildinfo/node.tsbuildinfo` |
| 2 | `pnpm typecheck:web` | `tsc --noEmit -p tsconfig.web.json --composite false --incremental --tsBuildInfoFile node_modules/.cache/tsbuildinfo/web.tsbuildinfo` |
| 3 | `pnpm typecheck:tools` | `tsc -p tsconfig.tools.json` |
| 4 | `pnpm typecheck:shared` | `tsc -p src/shared/tsconfig.json` |
| 5 | `pnpm typecheck:plugin-api` | `tsc -p packages/plugin-api/tsconfig.json` |

后三个不需要额外参数：它们的配置里已经写了 `noEmit`，且没有开启 `composite`，所以直接用 `-p` 即可。

### `--composite false --incremental` 的含义

两个大工程在配置文件里保留了 `composite: true`，这是为了让根 solution 的 `references` 与编辑器能识别它们。但脚本执行时用 `--composite false` 覆盖它，再用 `--incremental` 打开增量：

- `composite` 会强制要求声明文件输出与固定位置的构建信息，且与 `noEmit` 组合时限制更多；关掉它后，`--noEmit` 与自定义 `--tsBuildInfoFile` 可以自由搭配。
- `--incremental` 让上一次的类型检查结果落盘到 `node_modules/.cache/tsbuildinfo/node.tsbuildinfo`、`web.tsbuildinfo`。第二次运行时只重新检查受影响的文件。把构建信息放在 `node_modules/.cache` 而不是仓库根，既避免污染工作区，也让各工程的缓存互不干扰。
- 缓存文件与配置内容、依赖版本相关；改动 `tsconfig.*.json` 或升级依赖后，缓存会自动失效重算，无需手工清理。

```mermaid
flowchart LR
    Start["pnpm typecheck"] --> N["typecheck:node<br/>tsc --noEmit -p tsconfig.node.json"]
    N --> W["typecheck:web<br/>tsc --noEmit -p tsconfig.web.json"]
    W --> T["typecheck:tools<br/>tsc -p tsconfig.tools.json"]
    T --> S["typecheck:shared<br/>tsc -p src/shared/tsconfig.json"]
    S --> P["typecheck:plugin-api<br/>tsc -p packages/plugin-api/tsconfig.json"]
    P --> Done["全部通过"]
    N -- "非零退出" --> Fail["立即中断，后续工程不执行"]
    W -- "非零退出" --> Fail
```

**图表来源**
- [package.json:25-36](file://package.json#L25-L36)
- [tsconfig.node.json:3-4](file://tsconfig.node.json#L3-L4)
- [tsconfig.web.json:3](file://tsconfig.web.json#L3)

### CI 中的执行形态

CI 不直接调用 `pnpm typecheck`，而是把两个大工程并行跑、三个小工程串行跑，并为渲染层单独放宽内存：

- web 检查以 `NODE_OPTIONS=--max-old-space-size=8192` 运行（注释说明渲染层类型检查约需 4.4 GB），node 以 `4096` 运行；
- 三个小工程以 `pnpm typecheck:tools && pnpm typecheck:shared && pnpm typecheck:plugin-api` 串成一组；
- 三组各自把日志写入临时文件，结束后统一回放，保证并行时错误信息仍然可读；
- 构建信息缓存目录在 CI 中是 `.tsbuildinfo`，缓存键包含锁文件与四份 `tsconfig` 的内容哈希，因此配置改动会自动让旧缓存失效。

`pnpm build` 等于 `pnpm typecheck && pnpm build:only`，也就是说类型检查是构建的硬门槛，而不是可选的额外步骤。

**小节来源**
- [.github/workflows/ci.yml:74-122](file://.github/workflows/ci.yml#L74-L122)
- [package.json:23-24](file://package.json#L23-L24)

## tsgo 快速校验及其边界

### 命令一一对应

`pnpm typecheck:fast` 使用 `@typescript/native-preview` 提供的 `tsgo`，对**同样五个工程**做一次无 emit 的检查，五个子命令与 `tsc` 版本一一对应：

| 快速命令 | 对应工程 | 增量文件 |
| --- | --- | --- |
| `pnpm typecheck:fast:node` | `tsconfig.node.json` | `tsgo-node.tsbuildinfo` |
| `pnpm typecheck:fast:web` | `tsconfig.web.json` | `tsgo-web.tsbuildinfo` |
| `pnpm typecheck:fast:tools` | `tsconfig.tools.json` | 无额外参数 |
| `pnpm typecheck:fast:shared` | `src/shared/tsconfig.json` | 无额外参数 |
| `pnpm typecheck:fast:plugin-api` | `packages/plugin-api/tsconfig.json` | 无额外参数 |

node 与 web 两条同样传 `--composite false --incremental --tsBuildInfoFile ...`，只是文件名前缀换成 `tsgo-`，与 `tsc` 的缓存物理隔离——两套工具链的构建信息格式不同，混用会互相破坏。

### 使用场景

| 场景 | 推荐命令 | 理由 |
| --- | --- | --- |
| 编辑过程中、保存后想立刻知道有没有类型错误 | `pnpm typecheck:fast` | 原生实现的启动与全量检查显著更快，适合高频反馈 |
| 提交前 | `pnpm typecheck` 或至少 `pnpm typecheck:shared` | 以权威编译器为准，避免“本地过、CI 不过” |
| CI | `tsc`（见 `ci.yml`） | 权威判定，且缓存与并行策略已按 `tsc` 调优 |
| 怀疑缓存不一致 | 删除 `node_modules/.cache/tsbuildinfo` 后重跑 | 两套缓存各自独立失效 |

`AGENTS.md` 的命令表把这一分工写得很直白：`pnpm typecheck` 是“增量 `tsc`”，`pnpm typecheck:fast` 是“本地快速检查，CI 以 `tsc` 为准”。

### 差异带来的“本地过、CI 不过”

`tsgo` 是原生预览实现，与 `tsc` 在少数检查项、边缘语法、声明合并与诊断输出上并不完全等价；再加上它只是一层更快的前端，不能替代权威判定。常见成因与规避方式：

1. **依赖预览实现的覆盖范围。** 某些诊断只在 `tsc` 中存在。规避：推送前跑一次 `pnpm typecheck`；把 `typecheck:fast` 定位为“写代码时的雷达”，不是“提交门禁”。
2. **两套缓存各自过期。** 快速链路通过、权威链路失败，可能只是 `tsc` 的缓存与当前源码不一致（例如在工作区外改动、切换分支、`git stash`）。规避：删除 `node_modules/.cache/tsbuildinfo` 后重跑 `pnpm typecheck`。
3. **编辑器使用了另一份 TypeScript。** 仓库锁定 `typescript: ~6.0.3`，而原生预览是 `7.0.0-dev` 系列，两者是独立工具链。规避：在编辑器中选用工作区版本，不要依赖全局安装的 `tsc`。
4. **子命令被跳过。** `typecheck:fast` 与 `typecheck` 都是五段串行，任何一段失败就中断；如果只看最后一段的输出，容易误以为全部通过。规避：看整体退出码，而不是最后几行日志。

**小节来源**
- [package.json:31-36](file://package.json#L31-L36)
- [package.json:120-128](file://package.json#L120-L128)
- [AGENTS.md:120-128](file://AGENTS.md#L120-L128)
- [.github/workflows/ci.yml:98-122](file://.github/workflows/ci.yml#L98-L122)

## 编译选项的纪律

五个工程共享同一套“严格基底”，再按运行时添加差异项。

### 共同开启的严格项

| 选项 | 作用 | 为什么必须开 |
| --- | --- | --- |
| `strict` | 打开全部严格检查（严格空值、严格函数类型、严格属性初始化等） | 契约文件要在多端一致，`null`/`undefined` 的模糊处理会直接变成运行时崩溃 |
| `noUnusedLocals` | 禁止未使用的局部变量 | 删除代码后残留的变量往往意味着契约已改而调用方未改 |
| `noUnusedParameters` | 禁止未使用的参数 | 防止“占位参数”掩盖接口变更 |
| `noFallthroughCasesInSwitch` | 禁止 `switch` 分支穿透 | 协议与状态机的分支必须显式，穿透通常是漏写 `break` 或漏处理状态 |
| `verbatimModuleSyntax` | 按书写原样保留 import/export，不做类型导入的自动删除 | 见下节 |
| `isolatedModules` | 保证每个文件可被单独转译 | 渲染层与宿主都经打包器逐文件转译；`const enum`、跨文件类型再导出等在此模式下不安全 |
| `skipLibCheck` | 跳过 `node_modules` 中声明文件的检查 | 除 `plugin-api` 外全部开启，避免第三方声明的噪声拖慢检查 |

### `verbatimModuleSyntax` 如何强制 `import type`

这个选项禁止编译器“猜测”一个导入是否只用于类型然后悄悄删掉它。后果是：

- 仅用于类型的导入必须显式写成 `import type { X } from '...'`（或使用 `import { type X }` 的内联写法），否则该导入会被原样保留到运行时，从而在真实执行时去加载一个可能不存在的模块。
- 对预加载脚本尤其重要：它运行在受限沙箱里，只能 `require('electron')`，源码与来自 `@shared` 的纯类型导入是允许的，Node 内置模块与 npm 包不允许。若类型导入没有写成 `import type`，编译产物会带上真实的模块加载，直接违反这条约束。
- 它同时约束 `export type`：类型再导出必须显式标注，避免“导出了一个实际不存在的运行时值”。

### `allowImportingTsExtensions` 与打包器

`allowImportingTsExtensions` 允许在导入路径中显式写 `.ts`/`.tsx`。它需要 `noEmit`（或仅声明输出）配合，因为编译产物不会重写这些扩展名。在 Kettu 中它服务于两类场景：

- `tools` 工程：脚本要被 Node 直接执行，导入时写出 `.ts` 才能让 Node 的解析器找到源文件（`tools/brand/build.mjs` 导入 `src/shared/brand.ts` 就是这种形态）。
- 共享与打包场景：打包器（Vite / electron-vite）能正确处理显式扩展名，而 `moduleResolution: bundler` 允许这类写法。

### `erasableSyntaxOnly` 对工具脚本的约束

该选项只出现在 `tsconfig.tools.json`。它要求所有语法都能靠“擦除类型标注”得到合法 JavaScript，因此禁止：运行时 `enum`（应改用 `as const` 对象或联合类型）、带运行时代码的 `namespace`、构造函数参数属性、`import x = require()` 等。结果是 `tools/` 下的脚本既享受静态类型检查，又保持“Node 可以直接运行”的能力，不需要额外的编译步骤，也不需要维护构建产物。

### 各工程的差异项

| 选项 | node | web | tools | shared 自检 | plugin-api |
| --- | --- | --- | --- | --- | --- |
| `target` / `lib` | ES2025 | ES2025 + DOM + DOM.Iterable | ES2024 | ES2025 | ES2022 |
| `jsx` | — | `react-jsx` | — | — | — |
| `types` | node、electron-vite/node | vite/client | node | 空 | 空 |
| `module` / `moduleResolution` | ESNext / bundler | ESNext / bundler | NodeNext / NodeNext | ESNext / bundler | CommonJS / — |
| `allowImportingTsExtensions` | 开 | 未开 | 开 | 未开 | 未开 |
| `erasableSyntaxOnly` | — | — | 开 | — | — |
| `allowJs` / `checkJs` | — | — | `allowJs` | — | 两者都开 |
| `skipLibCheck` | 开 | 开 | 开 | 开 | 关 |
| `composite` | 开（脚本覆盖为 false） | 开（脚本覆盖为 false） | — | — | — |
| `noEmit` | 配置内 | 由命令行传入 | 配置内 | 配置内 | 配置内 |

这张表解释了“为什么同一份 `src/shared` 需要用两套类型库分别校验”：差异项不是风格偏好，而是运行时能力的直接映射。

**小节来源**
- [tsconfig.node.json:2-24](file://tsconfig.node.json#L2-L24)
- [tsconfig.web.json:2-21](file://tsconfig.web.json#L2-L21)
- [tsconfig.tools.json:2-19](file://tsconfig.tools.json#L2-L19)
- [src/shared/tsconfig.json:4-23](file://src/shared/tsconfig.json#L4-L23)
- [packages/plugin-api/tsconfig.json:2-15](file://packages/plugin-api/tsconfig.json#L2-L15)
- [AGENTS.md:145-149](file://AGENTS.md#L145-L149)

## ESLint 的分层配置

`eslint.config.mjs` 采用扁平配置数组，按顺序叠加；后面的对象对同一规则会覆盖前面的设置。整体分为九层。

| 层 | 作用域 | 内容与目的 |
| --- | --- | --- |
| 1 | 全局忽略 | `out`、`dist`、`.worktrees`（并行工作树）、`src/renderer/src/lib/cn-tables.ts`（生成的查表文件）、`src/renderer/src/components/affect`（affectUI 按注册表原样保留的文件） |
| 2 | 全部 `**/*.{ts,tsx,mts,mjs}` | `js.configs.recommended` + `tseslint.configs.recommended` |
| 3 | Node 侧文件 | 构建与测试配置（`electron.vite.config.ts`、`vitest.config.mts`、`vite.viewers.config.mts` 等）、`src/main`、`src/preload`、`src/agent-host`、`src/plugin-host`、`tools` 等，赋 `globals.node` |
| 4 | 全部文件 | `no-restricted-imports` 禁止直接导入 `@anthropic-ai/claude-agent-sdk` 及其子路径 |
| 5 | 宿主目录（排除各宿主 `index.ts`） | 在 SDK 禁令之上追加禁止 `electron` 与 `electron/*` |
| 6 | `src/renderer/**/*.{ts,tsx}` | 继承 `react-hooks` 扁平推荐配置与 `react-refresh` 的 Vite 配置，赋 `globals.browser` |
| 7 | 渲染层非测试文件 | 挂载本地插件 `kettu`，开启 `kettu/no-color-literals` 与 `kettu/no-unstable-store-selector` |
| 8 | `src/renderer/src/components/ui/**/*.tsx` | 关闭 `react-refresh/only-export-components` |
| 9 | 末尾 | `eslintConfigPrettier`，关闭与 Prettier 冲突的格式类规则 |

```mermaid
flowchart TD
    L1["第 1 层：globalIgnores<br/>out / dist / .worktrees / 生成文件 / affectUI 原样文件"]
    L2["第 2 层：基础推荐<br/>js recommended + typescript-eslint recommended"]
    L3["第 3 层：Node globals<br/>主进程、预加载、宿主、tools、构建配置"]
    L4["第 4 层：SDK 禁令<br/>禁止直接 import claude-agent-sdk"]
    L5["第 5 层：Host 禁令<br/>宿主目录禁止 electron，仅 index.ts 例外"]
    L6["第 6 层：渲染层<br/>react-hooks + react-refresh + browser globals"]
    L7["第 7 层：kettu 自定义规则<br/>颜色字面量 / 不稳定 selector"]
    L8["第 8 层：components/ui 放宽<br/>关闭 only-export-components"]
    L9["第 9 层：eslintConfigPrettier<br/>关闭与 Prettier 冲突的规则"]
    L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7 --> L8 --> L9
```

**图表来源**
- [eslint.config.mjs:16-46](file://eslint.config.mjs#L16-L46)
- [eslint.config.mjs:47-81](file://eslint.config.mjs#L47-L81)
- [eslint.config.mjs:82-103](file://eslint.config.mjs#L82-L103)

### SDK 禁令：为什么不能直接 `import`

Claude Agent SDK 的许可不允许随应用分发，所以 Kettu 在首次使用时把它安装到用户数据目录，运行时再用自己的加载器载入。若代码里出现 `import '@anthropic-ai/claude-agent-sdk'`，打包器会把它打进产物，或者在未安装时让构建失败——两种结果都不可接受。规则给出的提示是“用 `loadClaudeSdk` 从 `src/agent-host/claude/sdk.ts` 加载”，而加载器本身实现在 `src/agent-host/claude/driver.ts`，由它按传入的入口路径动态 `import` 并返回类型化对象。因此凡涉及该 SDK 的代码，都必须经由这个加载器，而不能直接引用包名。

### Host 禁令：只有入口可以适配 Electron

宿主进程运行在 Node 下（Electron 的 utility process），它们不该直接依赖 Electron 的 API；把 Electron 能力适配给宿主的职责被收敛到各宿主目录的 `index.ts`，其余文件只能通过共享契约通信。配置为此单独构造了一条规则，并把 `src/agent-host/index.ts`、`src/plugin-host/index.ts` 等入口文件放进 `ignores`。

有一个容易踩的细节：后面的配置对象会**整体替换**同名规则的选项，而不是合并，所以第 5 层必须把第 4 层的 SDK 路径重新写一遍，再追加 `electron` 条目，否则宿主目录会意外失去 SDK 禁令。配置注释已明确说明这一点。

### 渲染层的三条本地规则

1. **`react-hooks`**：检查 Hook 调用顺序与依赖数组，避免条件调用 Hook。
2. **`react-refresh`**：要求组件文件只导出组件，保证热更新能正确替换模块；`components/ui/**` 例外，因为 shadcn/ui 的组件会在同一文件里导出 `cva` 变体助手。
3. **`kettu/no-color-literals`**：扫描字符串字面量与模板字面量中的颜色值（十六进制、`rgb()`/`oklch()` 等颜色函数、Tailwind 调色板工具类、CSS 命名颜色），报错信息统一指向 `src/renderer/src/styles/tokens.css`。它只覆盖 TS/TSX；CSS/HTML/SVG 由 `tools/lint/css-colors.mjs` 覆盖。
4. **`kettu/no-unstable-store-selector`**：识别 `use*Store` 形式的 Hook 调用，检查其 selector 是否在每次快照时返回新引用（对象/数组字面量、`new Set/Map/Array/Date`、`Object.keys/values/entries/fromEntries`、`Array.from`、`map/filter/flatMap/toSorted/toReversed/flat/split`，并递归检查三元与逻辑表达式）。若 selector 已被 `useShallow(...)` 包裹则放行。规则的目的写在消息里：这类 selector 会触发 React #185（无限更新循环），应上提一个稳定的模块级空常量，或用 `useShallow` 包装。

这两条本地规则实现在 `tools/lint/eslint-plugin.mjs` 中，以插件对象 `{ name: 'kettu', rules }` 的形式导出，无需发布到 npm。

**小节来源**
- [eslint.config.mjs:10-14](file://eslint.config.mjs#L10-L14)
- [eslint.config.mjs:47-81](file://eslint.config.mjs#L47-L81)
- [tools/lint/eslint-plugin.mjs:1-12](file://tools/lint/eslint-plugin.mjs#L1-L12)
- [src/agent-host/claude/driver.ts:24-38](file://src/agent-host/claude/driver.ts#L24-L38)
- [AGENTS.md:145-149](file://AGENTS.md#L145-L149)

## lint 流水线逐项解析

`pnpm lint` 是四段式命令，全部通过才算成功：

| 步骤 | 命令 | 覆盖对象 | 失败表现 |
| --- | --- | --- | --- |
| 1 | `eslint --cache .` | TS/TSX/MTS/MJS 的语法、规则、自定义规则 | 非零退出，后续脚本不执行 |
| 2 | `node tools/lint/css-colors.mjs` | 渲染层 `.css`、`.html`、`.svg` 中的颜色字面量 | 逐条打印 `路径:行:列`，退出码 1 |
| 3 | `node tools/lint/css-vars.mjs` | 渲染层样式与组件中的 CSS 自定义属性引用 | 打印未定义且无回退的变量 |
| 4 | `node tools/lint/contrast.mjs` | 令牌文件的深浅色块一致性与对比度 | 打印缺失/不一致/低于阈值的配对 |
| 5 | `node tools/lint/test-hygiene.mjs` | 测试文件的位置、配对与副作用 | 汇总列出全部违规 |

```mermaid
flowchart LR
    LintCmd["pnpm lint"] --> E["eslint --cache ."]
    E --> C1["css-colors.mjs"]
    C1 --> C2["css-vars.mjs"]
    C2 --> C3["contrast.mjs"]
    C3 --> C4["test-hygiene.mjs"]
    C4 --> Pass["全部通过"]
    E -- "非零退出" --> Stop["流水线中断"]
```

**图表来源**
- [package.json:37](file://package.json#L37)
- [.github/workflows/ci.yml:159-175](file://.github/workflows/ci.yml#L159-L175)

### `css-colors.mjs`：CSS / HTML / SVG 的颜色字面量

- 扫描范围是 `src/renderer` 下所有 `.css`、`.html`、`.svg`，递归遍历并跳过 `node_modules`。
- **两个豁免面**：令牌文件本身 `src/renderer/src/styles/tokens.css`，以及 18 个品牌图形（应用图标、狐狸、字形等）。后者由 `tools/brand/build.mjs` 生成，必须保留品牌自身的颜色，其中字形的颜色只用于设置遮罩。
- **特殊检查 `theme-color`**：浏览器把 `<meta name="theme-color">` 当作纯颜色读取，不能写令牌名。因此脚本要求每个这类标签必须带 `prefers-color-scheme: light` 或 `dark` 的 `media`，且 `content` 必须等于令牌文件中对应主题的 `--bg-app`。这属于“HTML 无法使用 CSS 变量”的唯一破例，且破例值被钉死在单一令牌上。
- 颜色识别逻辑与 ESLint 规则共用 `color-literals.mjs` 的 `findColorLiterals`，只把模式切换到“CSS + 标记”形态；`parseTokens` 从 `contrast.mjs` 复用，用于取两种主题的页面背景色。

### `css-vars.mjs`：CSS 变量声明一致性

这个脚本解决的是“拼错变量名导致样式静默失效”的问题——CSS 对未定义的自定义属性不会报错，只会让 `color` 变成无效值。

- 扫描 `src/renderer/src` 下的 `.css`、`.ts`、`.tsx`，跳过测试文件与 `node_modules`。
- 先汇集“已定义变量”：CSS 声明 `--foo:`、`@property --foo`、TS 计算属性键 `['--foo']:`、以及运行时 `style.setProperty('--foo', ...)`。注释会被替换为空白但保留换行，保证后续报出的行列号精确。
- 再检查“被引用但未定义且没有回退值”的写法：`var(--foo)`（带 `,` 回退的放行）、以及 Tailwind v4 的 `bg-(--foo)` 缩写。
- 白名单区分两类：精确名单（`--spacing`、`--anchor-width`、`--available-height`、`--available-width`、`--transform-origin`、`--collapsible-panel-height`）与前缀（`--tw-`、`--font-`、`--xy-`、`--rf-`、`--diffs-`、`--radix-`、`--shiki-`、`--katex-`、`--cm-`），这些由 Tailwind、Base UI、React Flow、Shiki、KaTeX、CodeMirror 等在运行时注入，静态分析不可见。
- 零外部依赖，仅用 `node:fs` / `node:path` / `node:url`。

### `contrast.mjs`：暗色块一致性与对比度阈值

- 读取令牌文件的三个块：`:root, [data-theme='light']`、`@media (prefers-color-scheme: dark)` 下的 `:root:not([data-theme='light'])`、以及 `[data-theme='dark']`。
- **一致性检查**：媒体查询暗色块与显式暗色块必须逐项相同，任何缺失或取值不同都会报错。这避免了“系统暗色”和“手动切暗色”出现两套视觉。
- **对比度检查**：配对表来自 `src/shared/contrast-pairs.json`（应用内检查已安装主题也用同一份），每组声明前景令牌、它可能绘制的背景令牌集合、以及可选的最低比值。默认阈值为 WCAG 2.x AA 的 4.5:1，控件填充为 3:1；最后几组是反向前景（发送按钮图标、工具提示、注意色上的计数、主按钮文字、轻提示）。
- **半透明填充的处理**：若背景是半透明色，会把 `--bg-app`、`--bg-sidebar`、`--bg-surface` 三个不透明基底分别垫在下面，取最弱的一次比值，避免“看起来够、实际不够”。
- **豁免**：禁用态控件不计入对比度（WCAG 明确豁免），由配对文件的 `exempt` 列出。
- **展示细节**：比值向下取整到两位小数，保证显示 4.50 的确实达标；ASCII 表格中的跳过项标记为 `skip`。命令行默认检查 `tokens.css`，可传路径与 `--table` 参数；结尾输出“配对数、问题数、跳过数、豁免项”的摘要。

### `test-hygiene.mjs`：测试卫生与 1:1 配对

它把 `AGENTS.md` 里“测试只覆盖核心边界”的约定变成可执行的检查：

1. **禁止目录**：`src/renderer/src/features|components|app|viewers|lib|stores`、`src/main/island`、`src/agent-host/vendor-usage|harnesses|model-requests`、`tools/` 下不允许出现测试文件。
2. **白名单例外**：5 个经过审计的安全/隔离/隐私/登录边界测试（如产物隔离、媒体授权、Web 预览、登录刷新等）允许留在上述目录，且这些文件必须真实存在。
3. **1:1 配对**：位于 `src/agent-host/` 根目录的 `*.test.ts` 必须有一个同名源模块，否则报“孤儿测试”，要求移到领域子目录或 `src/agent-host/integration/`。
4. **禁止的断言形态**：不得在测试中 `import` `react-dom`（禁止渲染测试）；渲染层测试不得断言 `@shared/locales` 的文案；不得 `readFile` 读取 `.tsx`/`.css` 做源码文本断言。
5. **Vitest 项目边界**：调用 `startTestHost()` 的测试必须被 `INTEGRATION_TESTS` 匹配；在非隔离的 `unit` 池中，使用 `vi.mock`/`doMock`/`resetModules`/`stubGlobal`/`stubEnv` 或改写 `process.env` 的测试必须登记到 `ISOLATED_UNIT_TESTS`；`INTEGRATION_TESTS` 中只允许 `src/agent-host/integration/**/*.test.ts` 使用通配，其余必须逐条列出，防止把纯单元测试拖进冷启动进程。
6. **清单有效性**：`INTEGRATION_TESTS`、`ISOLATED_UNIT_TESTS`、`ALLOWED_CORE_EXCEPTIONS` 中列出的文件都必须存在。

这两份清单集中维护在 `tools/testing/projects.mjs`，同时被 `vitest.config.mts` 与 `test-hygiene.mjs` 读取——也就是说“测试归属”只有一处真相源，测试配置与 lint 检查不会漂移。

**小节来源**
- [tools/lint/css-colors.mjs:1-30](file://tools/lint/css-colors.mjs#L1-L30)
- [tools/lint/css-colors.mjs:60-139](file://tools/lint/css-colors.mjs#L60-L139)
- [tools/lint/css-vars.mjs:1-60](file://tools/lint/css-vars.mjs#L1-L60)
- [tools/lint/css-vars.mjs:60-160](file://tools/lint/css-vars.mjs#L60-L160)
- [tools/lint/contrast.mjs:1-40](file://tools/lint/contrast.mjs#L1-L40)
- [tools/lint/contrast.mjs:60-160](file://tools/lint/contrast.mjs#L60-L160)
- [tools/lint/contrast.mjs:200-316](file://tools/lint/contrast.mjs#L200-L316)
- [tools/lint/test-hygiene.mjs:1-60](file://tools/lint/test-hygiene.mjs#L1-L60)
- [tools/lint/test-hygiene.mjs:60-175](file://tools/lint/test-hygiene.mjs#L60-L175)
- [tools/testing/projects.mjs:1-48](file://tools/testing/projects.mjs#L1-L48)
- [tools/lint/color-literals.mjs:1-20](file://tools/lint/color-literals.mjs#L1-L20)

## Prettier 与格式化约定

Prettier 只负责“版面”，ESLint 负责“规则”，两者分工明确，且顺序固定。

| 项 | 取值 / 命令 |
| --- | --- |
| 配置文件 | `.prettierrc.yaml`：`singleQuote: true`、`semi: false`、`printWidth: 100` |
| 修复 | `pnpm format` → `prettier --write .` |
| 检查 | `pnpm format:check` → `prettier --check .` |
| 忽略文件 | `out`、`dist`、`.code-review-graph/`、`pnpm-lock.yaml`、`.worktrees`、`src/renderer/src/lib/cn-tables.ts`、`native/ios-device/target`、`native/mcp-bridge/target`、`src/renderer/src/components/affect` |

`eslint.config.mjs` 的最后一个元素是 `eslintConfigPrettier`，它来自 `eslint-config-prettier/flat`。作用是把所有与 Prettier 冲突的格式类规则关闭（例如缩进、引号、分号、换行位置），从而避免“ESLint 自动修复”和“Prettier 格式化”互相打架——同一份文件保存两次却在两种风格之间来回跳动。**这个配置项必须放在最后**，因为扁平配置是顺序覆盖的，放在前面会被后续规则重新打开。

忽略清单在两个地方保持一致：`.prettierignore` 与 ESLint 的 `globalIgnores` 都排除了构建产物、并行工作树、生成的 `cn-tables.ts` 与 affectUI 原样文件。区别是 Prettier 额外忽略锁文件与原生构建目录（它们不参与代码风格），ESLint 额外忽略 `out`/`dist` 之外的 `.worktrees`。

在 CI 中，格式检查在 lint 步骤之后**独立执行且不受其失败影响**（`if: ${{ !cancelled() }}`），并使用内容哈希缓存与 `--cache-strategy content`，这样一次运行能同时报告 lint 与格式两类问题。`AGENTS.md` 把 `pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test:unit` 并列为“完成的定义”。

**小节来源**
- [.prettierrc.yaml:1-3](file://.prettierrc.yaml#L1-L3)
- [.prettierignore:1-9](file://.prettierignore#L1-L9)
- [eslint.config.mjs:16-24](file://eslint.config.mjs#L16-L24)
- [eslint.config.mjs:103](file://eslint.config.mjs#L103)
- [.github/workflows/ci.yml:159-175](file://.github/workflows/ci.yml#L159-L175)
- [AGENTS.md:136-149](file://AGENTS.md#L136-L149)

## 性能与维护要点

- **增量缓存是 typecheck 可用性的前提。** 两个大工程各自维护 `.tsbuildinfo`，`tsc` 与 `tsgo` 的缓存文件前缀不同、互不覆盖；CI 缓存键绑定锁文件与四份 `tsconfig` 的内容哈希，配置一改就自动换缓存。
- **CI 用并行换速度，用内存上限换稳定。** web 检查单独给到 8 GB 堆，node 给 4 GB，三个小工程串行；日志先写临时文件再回放，避免并发输出交错。
- **lint 的分段顺序有依赖。** `css-colors.mjs` 复用 `contrast.mjs` 的令牌解析，`test-hygiene.mjs` 读取 `tools/testing/projects.mjs` 的清单；把最慢的测试卫生检查放在最后，可以尽早用便宜的检查拦住明显问题。
- **新增共享文件时优先考虑“是否该在 shared”。** 只有同时满足“只用 `runtime.d.ts` 的全局”这一条，才值得放进 `src/shared`；一旦需要 Node 内置模块或 DOM，就应当把它挪到对应宿主目录，而不是往排除表里加条目。排除表越长，跨运行时契约的覆盖面就越小。
- **本地反馈用 `tsgo`，门禁用 `tsc`。** 两套工具链并存是刻意的：快速反馈降低编辑成本，权威判定保证 CI 结果可信。不要用快速链路的结果作为“可以合并”的依据。

## 常见问题排查

### 忘记跑 `typecheck:shared`，破坏了共享契约

**症状**：本地 `pnpm typecheck:node` 与 `pnpm typecheck:web` 都通过，CI 却失败；或者两边都通过，但应用在另一个运行时崩溃。

**原因**：`src/shared` 的文件同时被 node 与 web 两个工程包含。Node 专属全局（`process`、`Buffer`）能让 node 那侧通过，DOM 全局（`localStorage`、`document`）能让 web 那侧通过，二者各自“看起来没问题”，但都违反了“共享代码只能使用 `runtime.d.ts` 声明的全局”这一契约。只有 `typecheck:shared` 会在 `types: []` 的环境下把它们抓出来。

**处理**：
1. 直接跑 `pnpm typecheck:shared`，或完整跑 `pnpm typecheck`。
2. 若报错指向某个新文件，先判断它是否真的属于“共同子集”；不属于就移到对应宿主目录，而不是加排除项。
3. 提交前把 `pnpm typecheck` 作为固定动作——`AGENTS.md` 已把它列进“完成的定义”。

**小节来源**
- [src/shared/tsconfig.json:4-24](file://src/shared/tsconfig.json#L4-L24)
- [AGENTS.md:136-149](file://AGENTS.md#L136-L149)

### preload 的 `index.d.ts` 未被 web 工程包含，`window.kettu` 无类型

**症状**：渲染层出现 “Property 'kettu' does not exist on type 'Window & typeof globalThis'”。

**原因**：`Window.kettu` 的类型来自 `src/preload/index.d.ts` 中的 `declare global`，而 web 工程的 `include` 精确写成了 `src/preload/*.d.ts`——只匹配 `src/preload` 顶层的 `.d.ts`。如果新增了另一个预加载入口，而全局声明被放进子目录或改成了其它扩展名，web 工程就看不见它。另一个常见原因是该声明文件误从 `include` 之外的位置导入类型，导致模块解析失败而被静默跳过。

**处理**：
1. 确认全局声明文件位于 `src/preload` 顶层且以 `.d.ts` 结尾。
2. 若必须放到子目录，同步把 `tsconfig.web.json` 的 `include` 改成对应的通配（`src/preload/**/*.d.ts`）。
3. 确认声明里的 `KettuApi` 来自 `@shared/ipc`，并且该别名在 web 工程的 `paths` 中已声明。

**小节来源**
- [tsconfig.web.json:23](file://tsconfig.web.json#L23)
- [src/preload/index.d.ts:1-7](file://src/preload/index.d.ts#L1-L7)

### 新增颜色字面量被 lint 拒绝

**症状**：ESLint 报 “Color literal ... colors live in src/renderer/src/styles/tokens.css”，或 `css-colors.mjs` 打印 `路径:行:列` 后以 1 退出。

**处理路径**：

```mermaid
flowchart TD
    S["组件里出现颜色字面量"] --> R["被 kettu/no-color-literals 或 css-colors.mjs 拒绝"]
    R --> T["在 tokens.css 新增或复用 token"]
    T --> D["同时写入 light 块与两个 dark 块"]
    D --> U["组件改用 var(--token) 或 Tailwind 的 (--token) 写法"]
    U --> V["css-vars.mjs 确认变量已定义或有回退"]
    V --> C["contrast.mjs 确认对比度达标"]
    C --> OK["通过 lint"]
```

**要点**：
1. 颜色只能放在 `src/renderer/src/styles/tokens.css`；TS/TSX 里的字符串与模板字面量、CSS/HTML/SVG 里的颜色都会被拦。
2. 新增令牌必须同时出现在亮色块、媒体查询暗色块与 `[data-theme='dark']` 块。`contrast.mjs` 会逐项比较两个暗色块，任何不一致都会失败。
3. 引用时用 `var(--token)`；若允许回退，可写 `var(--token, 默认值)`，`css-vars.mjs` 对带回退的写法放行。Tailwind v4 的 `bg-(--token)` 缩写同样会被检查。
4. 前景/背景的新组合要加入 `src/shared/contrast-pairs.json` 的配对，否则不会被对比度检查覆盖；加入后必须达到 4.5:1（控件填充 3:1）。
5. 只有 18 个品牌图形与令牌文件本身豁免。不要为了让某个颜色通过而把新文件塞进豁免名单。
6. 若颜色出现在 `<meta name="theme-color">` 中，它只能取对应主题的 `--bg-app`，且必须写明 `media` 的亮/暗方案。

**小节来源**
- [tools/lint/color-literals.mjs:1-12](file://tools/lint/color-literals.mjs#L1-L12)
- [tools/lint/css-colors.mjs:11-40](file://tools/lint/css-colors.mjs#L11-L40)
- [tools/lint/css-vars.mjs:15-40](file://tools/lint/css-vars.mjs#L15-L40)
- [tools/lint/contrast.mjs:1-30](file://tools/lint/contrast.mjs#L1-L30)
- [tools/lint/contrast.mjs:66-90](file://tools/lint/contrast.mjs#L66-L90)
- [eslint.config.mjs:87-97](file://eslint.config.mjs#L87-L97)

### 新增宿主代码误用 `electron` API 被规则拦截

**症状**：在 `src/agent-host/**` 或 `src/plugin-host/**`（入口 `index.ts` 之外）里 `import { app } from 'electron'`，ESLint 报 “The hosts and the daemon run under Node.js; only the hosts' index.ts adapts Electron to them.”

**原因**：宿主被设计为可在纯 Node 下运行，Electron 只是其中一种宿主外壳。把 Electron 依赖限制在入口，才能让宿主逻辑被单测、被其它入口复用，也才能与 `tsconfig.node.json` 的 `types: ["node", "electron-vite/node"]` 保持一致的边界。

**处理**：
1. 把 Electron 调用上移到宿主入口 `index.ts`。
2. 入口与宿主内部之间通过共享契约传递数据——例如 `src/shared/node-runtime.ts` 就是从 `./host-control` 引入 `NodeRuntime` 类型来接收宿主控制信息的。
3. 若确实需要新的能力，在共享契约里定义消息，再由入口翻译成 Electron 调用；不要在宿主内部直接引用 `electron`。
4. 注意该规则的对象会**覆盖**同名的 SDK 禁令选项，因此修改宿主规则时必须把 SDK 路径一起保留，否则会意外放行 SDK 的直接导入。

**小节来源**
- [eslint.config.mjs:55-81](file://eslint.config.mjs#L55-L81)
- [src/shared/node-runtime.ts:12](file://src/shared/node-runtime.ts#L12)

### `tsgo` 通过但 CI 的 `tsc` 不通过

**症状**：`pnpm typecheck:fast` 全部通过，推送后 CI 的 Typecheck 失败。

**原因**：`tsgo` 是原生预览实现，覆盖范围与 `tsc` 不完全等价；也可能只是 `tsc` 的增量缓存在切换分支后与源码不一致。CI 只运行 `tsc`，并把缓存键绑定到锁文件与配置文件，本地缓存则可能更“旧”。

**处理**：
1. 复现：`pnpm typecheck`，看具体哪个工程哪一行。
2. 清理：删除 `node_modules/.cache/tsbuildinfo` 后重跑，排除缓存污染。
3. 习惯：推送前跑一次 `pnpm typecheck`，把 `typecheck:fast` 当作编辑期反馈工具。
4. 版本：保持编辑器使用工作区的 `typescript: ~6.0.3`，不要用全局安装的编译器做判断。

**小节来源**
- [package.json:25-36](file://package.json#L25-L36)
- [.github/workflows/ci.yml:98-122](file://.github/workflows/ci.yml#L98-L122)
- [AGENTS.md:124-125](file://AGENTS.md#L124-L125)

### 修改主题令牌后 `contrast.mjs` 报“dark blocks differ”

**症状**：`dark blocks: --xxx differs: media dark '...', dark '...'`，或 `--xxx is missing from the [data-theme='dark'] block`。

**原因**：令牌文件有三个块，`@media (prefers-color-scheme: dark)` 下的 `:root:not([data-theme='light'])` 与 `[data-theme='dark']` 必须完全一致。只改一处就会出现“跟随系统”和“手动切暗色”两套外观，检查会直接拒绝。

**处理**：改动时成对编辑两个暗色块；合并前用 `node tools/lint/contrast.mjs --table` 查看每个配对的比值与通过状态，并运行完整的 `pnpm lint` 确认 `css-vars.mjs` 的引用也仍然成立。

**小节来源**
- [tools/lint/contrast.mjs:66-96](file://tools/lint/contrast.mjs#L66-L96)
- [tools/lint/contrast.mjs:271-316](file://tools/lint/contrast.mjs#L271-L316)

## 结论

Kettu 的五个 TypeScript 工程不是“配置碎片”，而是一套分层证明体系：

- **node 与 web** 是两个真实运行时的检查器，用各自的环境库把“不该出现的 API”变成编译错误；
- **shared 自检** 是最小公约数的检查器，用 `types: []` 与手写的 `runtime.d.ts` 保证共享代码在任何一端都成立；
- **tools** 用 NodeNext 与 `erasableSyntaxOnly` 保证脚本无需构建即可被 Node 执行；
- **plugin-api** 以 CommonJS 与 `skipLibCheck: false` 站在外部作者的位置，逐字检查要分发出去的声明。

`package.json` 的 `typecheck` 串行五段、`typecheck:fast` 用 `tsgo` 做本地加速、CI 用 `tsc` 做权威判定，形成“快反馈、慢门禁”的双轨。ESLint 的九层配置与四个独立的 lint 脚本，则把“颜色只能来自令牌、CSS 变量必须存在、对比度必须达标、测试只能长在该长的位置”这些团队约定变成可执行的检查。维护这套体系的关键只有一条：新增文件时先回答“它在哪个运行时里合法”，再决定它归哪个工程校验——排除表越短，跨进程契约就越可靠。

## 附录：命令速查

| 命令 | 用途 |
| --- | --- |
| `pnpm typecheck` | 串行检查五个工程（`tsc`，权威） |
| `pnpm typecheck:node` | 仅检查宿主侧，带增量缓存 |
| `pnpm typecheck:web` | 仅检查渲染层，带增量缓存 |
| `pnpm typecheck:tools` | 仅检查 `tools/`（NodeNext） |
| `pnpm typecheck:shared` | 仅检查 `src/shared` 的最小全局契约 |
| `pnpm typecheck:plugin-api` | 仅检查插件 API 声明与示例 |
| `pnpm typecheck:fast` | 用 `tsgo` 串行快速检查五个工程 |
| `pnpm lint` | ESLint + 四个自研检查脚本 |
| `pnpm format` / `pnpm format:check` | Prettier 修复 / 检查 |
| `node tools/lint/contrast.mjs --table` | 打印对比度配对表与判定 |
| `pnpm build` | 先 `pnpm typecheck`，再构建 |

**小节来源**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/lint/contrast.mjs:300-316](file://tools/lint/contrast.mjs#L300-L316)