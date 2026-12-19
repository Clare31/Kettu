# 构建、TypeScript 工程与依赖

<cite>
**本文引用文件**
- [package.json](file://package.json)
- [pnpm-workspace.yaml](file://pnpm-workspace.yaml)
- [electron.vite.config.ts](file://electron.vite.config.ts)
- [vite.viewers.config.mts](file://vite.viewers.config.mts)
- [vitest.config.mts](file://vitest.config.mts)
- [tsconfig.json](file://tsconfig.json)
- [tsconfig.node.json](file://tsconfig.node.json)
- [tsconfig.web.json](file://tsconfig.web.json)
- [tsconfig.tools.json](file://tsconfig.tools.json)
- [src/shared/tsconfig.json](file://src/shared/tsconfig.json)
- [src/shared/package.json](file://src/shared/package.json)
- [packages/plugin-api/tsconfig.json](file://packages/plugin-api/tsconfig.json)
- [packages/plugin-api/package.json](file://packages/plugin-api/package.json)
- [electron-builder.yml](file://electron-builder.yml)
- [tools/build/page-runtime.ts](file://tools/build/page-runtime.ts)
- [tools/build/pdfjs-data.ts](file://tools/build/pdfjs-data.ts)
- [tools/build/third-party-notices.ts](file://tools/build/third-party-notices.ts)
- [tools/build/viewer-parts.ts](file://tools/build/viewer-parts.ts)
- [tools/install/app-deps.mjs](file://tools/install/app-deps.mjs)
- [patches/@electron__notarize@2.5.0.patch](file://patches/@electron__notarize@2.5.0.patch)
- [patches/@shadcn__react@0.3.1.patch](file://patches/@shadcn__react@0.3.1.patch)
- [patches/pdfjs-dist@6.5.438.patch](file://patches/pdfjs-dist@6.5.438.patch)
- [patches/streamdown@2.7.1.patch](file://patches/streamdown@2.7.1.patch)
- [src/main/artifacts/viewers.ts](file://src/main/artifacts/viewers.ts)
- [src/main/index.ts](file://src/main/index.ts)
- [src/main/agent-host.ts](file://src/main/agent-host.ts)
- [src/plugin-host/engine.ts](file://src/plugin-host/engine.ts)
- [src/agent-host/sqlite.ts](file://src/agent-host/sqlite.ts)
- [src/agent-host/threads/db.ts](file://src/agent-host/threads/db.ts)
- [src/agent-host/usage/db.ts](file://src/agent-host/usage/db.ts)
- [src/agent-host/claude/sdk.ts](file://src/agent-host/claude/sdk.ts)
- [src/agent-host/codex/connection.ts](file://src/agent-host/codex/connection.ts)
- [src/agent-host/cline/host-sessions.ts](file://src/agent-host/cline/host-sessions.ts)
- [AGENTS.md](file://AGENTS.md)
</cite>

## 目录
1. [引言](#引言)
2. [构建总览](#构建总览)
3. [electron-vite 三目标构建](#electron-vite-三目标构建)
4. [Artifacts 类型查看器的独立构建](#artifacts-类型查看器的独立构建)
5. [五个 TypeScript 工程与 typecheck 拆分](#五个-typescript-工程与-typecheck-拆分)
6. [依赖分层与 workspace 约束](#依赖分层与-workspace-约束)
7. [关键运行时依赖的用途](#关键运行时依赖的用途)
8. [补丁目录的四个补丁](#补丁目录的四个补丁)
9. [许可事实与不可再分发的智能体依赖](#许可事实与不可再分发的智能体依赖)
10. [依赖关系图](#依赖关系图)
11. [构建流水线、打包与测试校验](#构建流水线打包与测试校验)
12. [性能考量](#性能考量)
13. [故障排查](#故障排查)
14. [结论](#结论)

## 引言

Kettu 是一个基于 Electron 的本地桌面应用。它的构建体系可以概括为“两套打包器 + 五套类型检查工程 + 极简的运行期依赖清单”：`electron-vite` 负责主进程、Preload 与 React 渲染器，独立的 `vite.viewers.config.mts` 负责 Artifacts 的类型查看器；TypeScript 不是一个大工程，而是按运行环境拆成五个互不混用全局类型的工程；`package.json` 的 `dependencies` 只保留两个必须随应用安装的包，其余全部作为 `devDependencies` 由打包器内联。

本章只覆盖仓库当前保留的模块：`main`、`preload`、`agent-host`、`plugin-host`、`renderer`、`shared` 以及 `tools`。理解这一层，能解释两个容易困惑的现象：为什么项目装了上百个前端依赖却在安装包里几乎没有 `node_modules`；为什么一个 TypeScript 报错只在某一个 `typecheck:*` 脚本里出现。

## 构建总览

构建入口集中在根 `package.json` 的 `scripts` 中，可以分成三条路径：

| 脚本 | 作用 |
| --- | --- |
| `dev` | 先构建 Artifacts 查看器，再启动 `electron-vite dev` |
| `build` | 先执行完整的 `pnpm typecheck`，再执行 `build:only` |
| `build:only` | `electron-vite build` 加 `vite build -c vite.viewers.config.mts` |
| `preview` | 用 `electron-vite preview` 预览已构建产物 |
| `package` / `dist:mac` / `dist:win` / `dist:linux` | 先 `pnpm build`，再调用 `electron-builder` |
| `postinstall` | `install-electron` 与 `node tools/install/app-deps.mjs` |

`dev` 之所以先单独构建查看器，是因为主进程会在运行时从磁盘读取 `out/viewers` 并向 Artifacts 页面提供这些文件；开发模式下没有这一步，类型查看器页面就会缺失资源。`tools/install/app-deps.mjs` 当前只有一行空导出，是为安装阶段保留的挂载点，本身不安装任何东西。

```mermaid
flowchart TD
    DEV["pnpm dev"] --> VDEV["vite build -c vite.viewers.config.mts"]
    VDEV --> EDEV["electron-vite dev"]
    BUILD["pnpm build"] --> TC["pnpm typecheck<br/>五个工程依次执行 tsc"]
    TC --> BO["pnpm build:only"]
    BO --> EVB["electron-vite build"]
    BO --> VVB["vite build -c vite.viewers.config.mts"]
    EVB --> OUT1["out/main、out/preload、out/renderer"]
    VVB --> OUT2["out/viewers 与 parts.json"]
    OUT1 --> PKG["pnpm package 或 dist:mac、dist:win、dist:linux"]
    OUT2 --> PKG
    PKG --> DEST["electron-builder 输出到 dist/"]
```

**图表源文件**
- [package.json:20-50](file://package.json#L20-L50)
- [electron.vite.config.ts:16-63](file://electron.vite.config.ts#L16-L63)
- [vite.viewers.config.mts:12-45](file://vite.viewers.config.mts#L12-L45)

**本节源文件**
- [package.json:20-50](file://package.json#L20-L50)
- [tools/install/app-deps.mjs:1](file://tools/install/app-deps.mjs#L1)
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)

## electron-vite 三目标构建

`electron.vite.config.ts` 用一次 `defineConfig` 同时描述 `main`、`preload`、`renderer` 三个构建目标。三者共享 `@shared` 别名，但插件与输入各不相同。

### 主进程目标

主进程目标只做两件事：把 `@shared` 指向共享包源码，并挂载两个构建期插件——第三方许可清单生成器 `thirdPartyNotices` 和 Artifacts 页面运行时打包器 `pageRuntime`。

主进程源码中有一类特殊导入：以 `?modulePath` 结尾的模块会由主进程的构建一并产出独立入口，例如智能体宿主、Cline 宿主、会话路由与后台工作线程。因此主进程构建不仅生成 `out/main/index.js`，还负责把这些“随主进程分发、但独立运行的宿主脚本”打成可被主进程按路径启动的文件。

`pageRuntime` 插件把 `src/shared/artifact-runtime/runtime.ts` 单独打成一个 IIFE 脚本，并通过虚拟模块导出其文本。主进程拿到这段文本后，可以在提供给 Artifacts 页面的 HTML 顶部注入运行时脚本。该插件还会拒绝包含 `</script` 的产物，避免注入时破坏 HTML。

```mermaid
flowchart LR
    MAIN["src/main 源码"] --> EVMAIN["electron-vite main 构建"]
    ALIAS["@shared 别名"] --> EVMAIN
    NOTICE["thirdPartyNotices 插件"] --> EVMAIN
    RUNTIME["pageRuntime 插件"] --> EVMAIN
    AH["src/agent-host 入口"] --> MODPATH["?modulePath 独立入口"]
    MODPATH --> EVMAIN
    EVMAIN --> OUTMAIN["out/main"]
    EVMAIN --> NOTICES["out/third-party-notices.txt"]
```

**图表源文件**
- [electron.vite.config.ts:16-20](file://electron.vite.config.ts#L16-L20)
- [src/main/agent-host.ts:50-58](file://src/main/agent-host.ts#L50-L58)
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)

**本节源文件**
- [electron.vite.config.ts:1-20](file://electron.vite.config.ts#L1-L20)
- [src/main/agent-host.ts:1-60](file://src/main/agent-host.ts#L1-L60)
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)

### Preload 的多个独立入口

Preload 目标显式覆盖默认输入，声明三个入口：

| 入口 | 对应页面 |
| --- | --- |
| `src/preload/index.ts` | 主窗口 |
| `src/preload/tray.ts` | 托盘/菜单栏面板 |
| `src/preload/overlay.ts` | 覆盖层页面 |

这里的关键配置是 `isolatedEntries: true`。沙箱化的 Preload 只能 `require('electron')`，不能再去加载同目录下的其他代码块，因此每个页面的 Preload 必须被打成自包含的单文件；共享逻辑只能以源码形式内联，或作为仅类型导入使用。构建配置中的注释也明确说明了这一点。

Preload 目标同样只挂载许可清单插件，不挂载页面运行时插件，因为它不承载 Artifacts 页面。

```mermaid
graph LR
    P1["src/preload/index.ts"] --> B["electron-vite preload 构建"]
    P2["src/preload/tray.ts"] --> B
    P3["src/preload/overlay.ts"] --> B
    SH["src/shared 源码"] --> B
    B --> O1["out/preload/index"]
    B --> O2["out/preload/tray"]
    B --> O3["out/preload/overlay"]
```

**图表源文件**
- [electron.vite.config.ts:21-38](file://electron.vite.config.ts#L21-L38)

**本节源文件**
- [electron.vite.config.ts:21-38](file://electron.vite.config.ts#L21-L38)
- [AGENTS.md:100-147](file://AGENTS.md#L100-L147)

### Renderer 的多个页面入口

Renderer 目标有三个 HTML 输入：`src/renderer/index.html`（主窗口）、`src/renderer/tray.html`（面板）、`src/renderer/overlay.html`（覆盖层）。这三者与 Preload 的三个入口一一对应。

Renderer 的别名比另外两个目标多一条：`@renderer` 指向 `src/renderer/src`，同时把裸包名 `cn` 重定向到主题感知的 `src/renderer/src/lib/utils.ts`，以便 shadcn CLI 生成的组件与项目内的类名合并逻辑保持一致。

插件链承担了大部分“构建期能力”：

| 插件 | 作用 |
| --- | --- |
| `react()` | React 19 的 JSX 转换与 Fast Refresh |
| `tailwindcss()` | Tailwind CSS 4 的 Vite 集成 |
| `cn({ full: true, out: 'src/lib/cn-tables.ts' })` | 生成完整的类名合并表，供测试直接使用已提交文件 |
| `thirdPartyNotices()` | 汇总随应用分发的第三方许可 |
| `pageRuntime()` | 生成 Artifacts 页面运行时脚本 |
| `pdfjsData()` | 把 PDF.js 运行时需要按固定路径请求的资源复制进构建产物 |

`pdfjsData` 单独存在的理由很具体：PDF.js 会按固定文件名请求字符映射表、标准字体，以及 JPEG 2000、JBIG2 的解码回退脚本。如果交给普通打包流程，文件名会被加哈希，请求就失效了。该插件因此把它们原样输出到 `assets/pdfjs/`，并在开发服务器上以中间件响应同一路径。

Renderer 构建开启压缩（`minify: true`），输入为上述三个 HTML 文件，因此输出是三个页面及其按需拆分的资源。

**本节源文件**
- [electron.vite.config.ts:39-63](file://electron.vite.config.ts#L39-L63)
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)
- [tools/build/page-runtime.ts:1-40](file://tools/build/page-runtime.ts#L1-L40)
- [tools/build/third-party-notices.ts:1-45](file://tools/build/third-party-notices.ts#L1-L45)

### 第三方许可清单

`thirdPartyNotices` 是一个只在构建期运行的 Vite 插件。它把三类包合并成一份去重清单：

1. 在主进程、Preload、Renderer 的产物中真正有代码被渲染的包；
2. 通过 `?modulePath` 随主进程一起构建的包；
3. `electron-builder` 实际会打包的 `dependencies` 及其传递依赖，外加 Electron 本身。

它读取每个包的 `package.json` 许可证字段和许可证/声明文件文本；如果某个包既没有许可证文件也没有声明许可证，构建会直接失败，而不是悄悄产出不完整清单。唯一的例外表以“包名@版本”精确匹配，当前只有 `buffers@0.1.1` 这一条历史遗留条目，目的是让新出现的无许可包仍然能被拦住。最终结果写入 `out/third-party-notices.txt`，由 `electron-builder` 作为额外资源放到应用包旁边，而不是塞进 `app.asar`。

**本节源文件**
- [tools/build/third-party-notices.ts:1-60](file://tools/build/third-party-notices.ts#L1-L60)
- [tools/build/third-party-notices.ts:150-200](file://tools/build/third-party-notices.ts#L150-L200)
- [electron-builder.yml:1-20](file://electron-builder.yml#L1-L20)

## Artifacts 类型查看器的独立构建

Artifacts 的文档、幻灯片与表格查看器不属于 Renderer 主页面。它们运行在 Artifacts 自己的页面环境中，由主进程按类型提供，因此需要一份独立构建。

`vite.viewers.config.mts` 的要点如下：

| 配置 | 值 | 意义 |
| --- | --- | --- |
| `root` | `src/renderer/src/viewers` | 以查看器目录为项目根 |
| `base` | `'./'` | 产物内引用全部相对化，页面可按相对路径加载脚本与样式 |
| 入口 | `document`、`slides`、`sheet` 的 `main.tsx` | 每个查看器一个入口 |
| `outDir` | `out/viewers` | 主进程从这里读取查看器文件 |
| `emptyOutDir` | `true` | 每次构建清空旧产物 |
| `cssCodeSplit` | `true` | 每个查看器有独立样式表 |
| 入口文件名 | `[name].js` | 与查看器同名，便于按名字定位 |
| 分块文件名 | `chunks/[name]-[hash].js` | 共享代码分块 |
| 资源文件名 | CSS 保留原名，其余加哈希 | 样式可被相对引用 |

构建还挂载 `viewerParts` 插件，生成 `parts.json`。这个文件记录两个维度的信息：每个查看器“页面始终加载的文件”，以及“每种代码语言额外加载的文件”。插件在打包结果中识别 Shiki 的语法分块，把按语言动态导入的块单独归类；同时排除查看器不会使用的主题包与 Oniguruma 引擎。结果是发布出去的查看器只携带内容真正用到的语言，而不是 Shiki 支持的全部语言。

主进程侧的 `ViewerFiles` 读取 `out/viewers` 与 `parts.json`，在类型化 Artifacts 的保留前缀下提供这些文件；如果 `parts.json` 缺失或某个查看器不在清单中，会记录警告而不是直接崩溃。主进程在组装 Artifacts 服务时把 `viewersDir` 指向 `__dirname/../viewers`，即 `out/viewers`。

```mermaid
graph TB
    ROOT["src/renderer/src/viewers"] --> DOC["document/main.tsx"]
    ROOT --> SLD["slides/main.tsx"]
    ROOT --> SHT["sheet/main.tsx"]
    DOC --> VB["vite.viewers.config.mts"]
    SLD --> VB
    SHT --> VB
    VP["viewerParts 插件"] --> VB
    VB --> OV["out/viewers<br/>document.js、slides.js、sheet.js"]
    VB --> PJ["parts.json"]
    OV --> VF["src/main/artifacts/viewers.ts"]
    PJ --> VF
    VF --> SERVED["按类型提供给 Artifacts 页面"]
```

**图表源文件**
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)
- [tools/build/viewer-parts.ts:1-86](file://tools/build/viewer-parts.ts#L1-L86)
- [src/main/artifacts/viewers.ts:1-80](file://src/main/artifacts/viewers.ts#L1-L80)
- [src/main/index.ts:765-775](file://src/main/index.ts#L765-L775)

**本节源文件**
- [vite.viewers.config.mts:1-45](file://vite.viewers.config.mts#L1-L45)
- [tools/build/viewer-parts.ts:1-86](file://tools/build/viewer-parts.ts#L1-L86)
- [src/main/artifacts/viewers.ts:1-80](file://src/main/artifacts/viewers.ts#L1-L80)
- [src/main/index.ts:765-775](file://src/main/index.ts#L765-L775)

## 五个 TypeScript 工程与 typecheck 拆分

仓库没有把所有源码塞进一个 `tsconfig`，而是按“代码运行在哪种环境”拆成五个工程。根 `tsconfig.json` 本身不包含任何文件，只作为解决方案入口引用 `tsconfig.node.json` 与 `tsconfig.web.json`，并声明两个路径别名。

| 工程 | 覆盖范围 | 全局类型 | 模块体系 | 关键约束 |
| --- | --- | --- | --- | --- |
| `tsconfig.node.json` | 主进程、Preload、智能体宿主、插件宿主、共享包、构建配置与部分 `tools/build` | `node`、`electron-vite/node`，`ES2025` | `ESNext` + `bundler` | 排除 Artifacts 页面运行时、`runtime.d.ts` 与共享包的 `node_modules` |
| `tsconfig.web.json` | Renderer 源码、Preload 类型声明、共享包 | `vite/client`，`ES2025` + `DOM` + `DOM.Iterable` | `ESNext` + `bundler`，`react-jsx` | 排除共享包中仅 Node 可用的文件、`runtime.d.ts` |
| `tsconfig.tools.json` | `tools` 下的 TS 与 MJS 脚本 | `node`，`ES2024` | `NodeNext` | 允许 JS、`erasableSyntaxOnly`，排除 `tools/brand` |
| `src/shared/tsconfig.json` | 共享包自身 | 空 `types`，仅 `ES2025` | `ESNext` + `bundler` | 仅使用 `runtime.d.ts` 声明的全局，排除测试、Node 专用文件与页面运行时 |
| `packages/plugin-api/tsconfig.json` | 插件 API 类型与示例插件脚本 | 空 `types`，`ES2022` | `CommonJS` | 对示例 JS 开启 `checkJs`，`skipLibCheck` 关闭 |

这套拆分不是为了“分层好看”，而是为了让越界行为在编译期暴露：

- **共享包必须能在浏览器式页面、Electron 沙箱 Preload、Node 宿主进程中都运行**。因此它自己的工程把 `types` 设为空，不允许悄悄使用 `process`、`Buffer`、`document` 之类的环境全局；需要跨环境的东西由 `runtime.d.ts` 显式声明。
- **Node 工程与 Web 工程会重复包含共享包源码**，但通过各自的 `exclude` 排除不属于自己的文件。例如 Artifacts 页面运行时在 Node 工程中被排除，在 Web 工程中按 DOM 类型检查；仅 Node 可用的日志、套接字端口、Node 运行时解析文件则在 Web 工程中被排除。
- **工具脚本使用 `NodeNext`**，与构建配置和应用源码的 `bundler` 解析不同，因此单独校验；`tools/brand` 被排除，是因为它引用的共享文件在 `NodeNext` 下会被当作 CommonJS 读取。
- **插件 API 使用 `CommonJS` 与更低的 `ES2022`**，因为插件脚本可能由第三方以普通脚本方式运行；示例脚本被纳入类型检查，确保公开类型真的可被外部使用。

`typecheck` 的拆分与工程一一对应：

| 脚本 | 内容 |
| --- | --- |
| `typecheck` | 依次执行下面五个脚本 |
| `typecheck:node` | `tsc --noEmit` 检查 Node 工程，关闭 `composite`、开启增量并写入独立缓存 |
| `typecheck:web` | `tsc --noEmit` 检查 Web 工程，独立增量缓存 |
| `typecheck:tools` | 检查 `tools` 工程 |
| `typecheck:shared` | 检查共享包自身 |
| `typecheck:plugin-api` | 检查插件 API 与示例 |

拆开的意义有三点。第一，错误归属清晰：同一份共享代码在“只允许最小全局”的工程里报错，说明它越界了；在 Web 工程里报错，说明它用错了 DOM 类型。第二，增量缓存互不干扰，五个工程的 `tsBuildInfoFile` 各自独立，修改 Renderer 不会让 Node 工程整体重算。第三，检查成本可控：主进程和渲染器这两块最大的代码可以并行心智负担更低地分别验证，工具与插件 API 这类小工程几乎瞬间完成。

### tsgo 快速校验

`typecheck:fast` 系列脚本与 `typecheck` 一一镜像，但把 `tsc` 换成 `tsgo`。`tsgo` 来自开发依赖 `@typescript/native-preview`，是 TypeScript 原生编译器的预览版；它同样按五个工程运行，并使用带 `tsgo-` 前缀的独立增量缓存文件，避免与 `tsc` 的缓存互相污染。

项目把这条路径定位为“本地快速反馈”，而不是发布门禁：CI 与最终判定仍以 `tsc` 为准。TypeScript 版本保持在 6.0 系列，也是在等 `typescript-eslint` 支持更新的主版本，而不是盲目追新。

```mermaid
flowchart TB
    ROOT["tsconfig.json<br/>解决方案入口"] --> NODE["tsconfig.node.json<br/>Node 全局"]
    ROOT --> WEB["tsconfig.web.json<br/>DOM 全局"]
    NODE -. "包含共享源码，排除页面运行时" .-> SHARED["src/shared/tsconfig.json<br/>无环境全局"]
    WEB -. "包含共享源码，排除 Node 专用文件" .-> SHARED
    TOOLS["tsconfig.tools.json<br/>NodeNext 脚本"] --> SHARED
    PLUGIN["packages/plugin-api/tsconfig.json<br/>CommonJS 插件类型"]
    TSC["pnpm typecheck<br/>发布门禁"] --> ROOT
    TSC --> TOOLS
    TSC --> PLUGIN
    TSGO["pnpm typecheck:fast<br/>本地快速反馈"] -. "同一组工程" .-> TSC
```

**图表源文件**
- [tsconfig.json:1-10](file://tsconfig.json#L1-L10)
- [tsconfig.node.json:1-47](file://tsconfig.node.json#L1-L47)
- [tsconfig.web.json:1-34](file://tsconfig.web.json#L1-L34)
- [tsconfig.tools.json:1-22](file://tsconfig.tools.json#L1-L22)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)

**本节源文件**
- [tsconfig.json:1-10](file://tsconfig.json#L1-L10)
- [tsconfig.node.json:1-47](file://tsconfig.node.json#L1-L47)
- [tsconfig.web.json:1-34](file://tsconfig.web.json#L1-L34)
- [tsconfig.tools.json:1-22](file://tsconfig.tools.json#L1-L22)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)
- [package.json:25-36](file://package.json#L25-L36)

## 依赖分层与 workspace 约束

### 根清单：两个运行期依赖

根 `package.json` 的 `dependencies` 只有两项：`@electron-toolkit/utils` 与 `decompress`。这是一个刻意维持的极简清单。

原因是打包模型决定的：`electron-builder` 会把根 `dependencies` 及其传递依赖装进 `app.asar`；而 Vite、Rolldown 会把 `devDependencies` 中的前端与协议库直接内联进主进程、Preload、Renderer 的产物。若把一个已被打包器内联的库同时放进 `dependencies`，就会出现“产物里有一份、`node_modules` 里又有一份”的重复；若把主进程运行时才去 `require` 的模块放进 `devDependencies`，打包后的应用就会在运行时找不到它。

因此仓库遵循一条明确规则：渲染器专用库放 `devDependencies`，只有进程在运行时从包管理器安装位置加载、而不是从产物中加载的模块才放 `dependencies`。Electron 本身也放在 `devDependencies`，由打包工具负责准备运行时；应用的入口则指向 `./out/main/index.js`。

### 共享包：一个受限的 workspace 包

`pnpm-workspace.yaml` 只声明了一个 workspace 包：`src/shared`。它以 `@kettu/shared` 为名、`private: true`，包描述明确其定位是“本地桌面进程之间的共享契约与线程模型”。

它的依赖清单同样体现了约束：

- `dependencies` 只有三个纯 JavaScript 库：`@lezer/markdown`（Markdown 语法解析）、`@noble/hashes`（哈希，不依赖 Node 加密模块）、`perfect-freehand`（笔迹几何）。
- `devDependencies` 只有 `i18next` 与 `typescript`，用于类型与目录测试，而不是引入运行时框架。
- 它自己的 `tsconfig` 把 `types` 设为空，禁止使用 Node 与 DOM 的全局类型；所有运行环境差异都被压缩到 `runtime.d.ts` 的全局声明中。
- 仅 Node 可用的文件（日志、套接字端口、Node 运行时解析等）与仅在 Artifacts 页面运行的文件，都在自己的工程中被排除，并由对应的 Node 或 Web 工程接管检查。

换句话说，`src/shared` 是“运行环境最窄”的包：它既不能假设自己有浏览器 API，也不能假设自己有 Node API。React 组件、Zustand store、Electron 调用都不属于它，那些应放在 `renderer` 或 `main`。

```mermaid
graph TB
    subgraph APP["应用源码"]
        MAIN["main"]
        PRE["preload"]
        AGH["agent-host"]
        PLH["plugin-host"]
        REN["renderer"]
    end
    subgraph SHARED["@kettu/shared 受限环境"]
        SC["契约、线程模型、纯计算"]
        LEZER["@lezer/markdown"]
        NOBLE["@noble/hashes"]
        FREE["perfect-freehand"]
    end
    MAIN --> SHARED
    PRE --> SHARED
    AGH --> SHARED
    PLH --> SHARED
    REN --> SHARED
    LEZER --> SC
    NOBLE --> SC
    FREE --> SC
```

**图表源文件**
- [pnpm-workspace.yaml:1-2](file://pnpm-workspace.yaml#L1-L2)
- [src/shared/package.json:1-19](file://src/shared/package.json#L1-L19)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)

**本节源文件**
- [package.json:1-20](file://package.json#L1-L20)
- [package.json:51-54](file://package.json#L51-L54)
- [package.json:55-156](file://package.json#L55-L156)
- [pnpm-workspace.yaml:1-2](file://pnpm-workspace.yaml#L1-L2)
- [src/shared/package.json:1-19](file://src/shared/package.json#L1-L19)
- [src/shared/tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [AGENTS.md:148-163](file://AGENTS.md#L148-L163)

### 内置能力与外部二进制

有些能力不需要 npm 依赖：

- **`node:sqlite`**：线程库与用量统计使用 Node 内置的 SQLite 接口，相关代码位于 `src/agent-host/sqlite.ts`、`src/agent-host/threads/db.ts`、`src/agent-host/usage/db.ts`。它随 Electron 44 内置的 Node 运行时提供，因此不需要原生模块、也不需要 `electron-rebuild`。这与 `electron-builder.yml` 中关闭 `npmRebuild`、以及包管理器只构建空列表的策略一致。
- **QuickJS**：插件脚本运行在 WebAssembly 编译的 QuickJS 中。`src/plugin-host/engine.ts` 从 `@jitl/quickjs-wasmfile-release-sync` 取得变体，用 `quickjs-emscripten-core` 在进程内编译一次、每个插件实例化一份，因此每个插件有独立线性内存。
- **外部二进制**：例如计算机使用所需的驱动不是 npm 依赖，而是由安装脚本按目标平台下载固定版本、用 SHA-256 校验后放进 `resources`。

**本节源文件**
- [src/agent-host/sqlite.ts](file://src/agent-host/sqlite.ts)
- [src/agent-host/threads/db.ts](file://src/agent-host/threads/db.ts)
- [src/agent-host/usage/db.ts](file://src/agent-host/usage/db.ts)
- [src/plugin-host/engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [electron-builder.yml:20-30](file://electron-builder.yml#L20-L30)
- [package.json:157-171](file://package.json#L157-L171)

## 关键运行时依赖的用途

虽然绝大多数包都在 `devDependencies`，它们依然是“运行时会被打包进产物的依赖”。按用途分组如下：

| 领域 | 依赖 | 用途与说明 |
| --- | --- | --- |
| 桌面与构建 | Electron `^44.9.2` | 桌面运行时；入口指向 `out/main/index.js` |
| 桌面与构建 | electron-vite `^6.0.0`、Vite `^8.3.4` | 三目标构建与开发服务器 |
| 桌面与构建 | electron-builder `^26.18.0` | `dist/` 打包、平台安装器与签名配置 |
| 类型系统 | TypeScript `~6.0.3`、`@typescript/native-preview` | 正式校验与 `tsgo` 快速校验 |
| 界面 | React `^19.3.1`、React DOM `^19.3.1` | 渲染器框架 |
| 状态 | Zustand `^5.0.15` | 每个领域一个 store，按选择器订阅 |
| 样式 | Tailwind CSS `^4.3.3`、`@tailwindcss/vite` | 原子化样式与主题令牌 |
| 组件 | `@base-ui/react`、shadcn CLI、`class-variance-authority`、`cn` | 组件基座与类名合并 |
| 智能体协议 | `@agentclientprotocol/sdk` `2.12.0` | ACP 协议 v1；通过 SDK 的 `unstable` 入口获得携带子智能体更新的 schema |
| 智能体协议 | `@modelcontextprotocol/sdk` `1.32.1` | Artifacts 服务的 MCP 服务器 |
| 插件沙箱 | `quickjs-emscripten-core`、`@jitl/quickjs-wasmfile-release-sync` | 每个插件一份 QuickJS 实例，值以 JSON 跨边界传递 |
| 本地数据 | `node:sqlite`（内置） | 线程库、用量库，无第三方 SQLite 包 |
| 文档编辑 | Tiptap `3.35.1` 系列 | 文档查看器与富文本编辑能力 |
| 表格 | `exceljs` `4.4.0`、`xlsx`（SheetJS 官方分发）、`@univerjs/presets` `1.6.2` | Excel 读写与表格查看器；`xlsx` 从 SheetJS 自己的分发安装，因为 npm 上的版本过旧 |
| PDF | `pdfjs-dist` `6.5.438` | PDF 预览；构建期复制字符映射、标准字体与解码回退脚本 |
| Word | `docx` `9.15.2`、`docx-preview` `0.4.1`、`mammoth` `1.13.0` | Word 生成与预览 |
| 幻灯片 | `pptxgenjs` `4.0.1`、`pptxtojson` `3.0.2` | 幻灯片生成与解析 |
| 文本渲染 | Shiki `4.5.0`、Streamdown `2.7.1` 及其 CJK/代码/Mermaid 插件、KaTeX、remark 系列、`@lezer/markdown` | 代码高亮、Markdown 流式渲染、数学公式 |
| 代码编辑 | CodeMirror 6 系列（`codemirror` `6.0.2` 及各 `@codemirror/*`） | 代码编辑与语言支持 |
| 交互 | Motion、`@xyflow/react`、`@dnd-kit/react`、`react-resizable-panels` | 动效、节点图、拖拽、可调整面板 |
| 本地化 | `i18next` `26.5.4`、`react-i18next` `17.1.0` | 界面文案，目录位于共享包 |
| 细节工具 | `semver`、`tldts`、`country-flag-icons`、`jsonc-parser`、`@decimalturn/toml-patch`、`jszip`、`yaml` | 版本范围匹配、可注册域名判断、语言旗帜、保留注释的配置修改、归档与配置解析 |
| 测试 | Vitest `5.0.5` | 单元、隔离单元与集成三组测试工程 |

**本节源文件**
- [package.json:55-156](file://package.json#L55-L156)
- [AGENTS.md:35-100](file://AGENTS.md#L35-L100)
- [src/plugin-host/engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)

## 补丁目录的四个补丁

`package.json` 的 `pnpm.patchedDependencies` 以“包名@精确版本”登记了四个补丁，对应的文件都在 `patches/`。这类补丁直接改写依赖的发布产物，因此版本一升级就会失配，包管理器会立刻报错——这既是维护成本，也是安全阀。

| 补丁 | 作用对象 | 原因与效果 |
| --- | --- | --- |
| `@electron__notarize@2.5.0.patch` | 公证库的 `lib/index.js` | 修正 macOS 公证后的装订（staple）重试。原实现把回调写成无参函数且未接住失败，重试机制拿不到拒绝信号；补丁改为接收重试回调并在装订失败时把错误交给它，使三次重试真正生效 |
| `@shadcn__react@0.3.1.patch` | `dist/message-scroller/index.js` | 对消息滚动容器的发布产物做最小改写。由于文件是压缩后的产物，补丁以整行替换的方式记录，升级组件库版本时需要重新生成 |
| `pdfjs-dist@6.5.438.patch` | `web/pdf_viewer.mjs` 的文本层构建器 | 修复文本选择在全局 `keyup` 与 `selectionchange` 事件上的性能与正确性问题：只有在文本层确实处于“选择中/脏”状态时才改动 DOM，并且只在选区确实触及已渲染文本层时才处理，避免在无关的全局事件里克隆 Range 或重置样式；补丁注释直接指向 mozilla/pdf.js#22466 |
| `streamdown@2.7.1.patch` | `dist/chunk-7TTQLYRW.js` | 对 Markdown 渲染主分块的压缩产物做最小改写。该分块包含 remark/rehype 处理链与流式渲染逻辑，因此补丁同样以整行替换记录 |

两个前端补丁（shadcn 与 Streamdown）都属于“发布产物级”修改：它们不改变上游源码结构，只把打包文件中特定的一行替换为应用需要的实现。这种做法的优点是改动面极小、可审查；缺点是必须与精确版本绑定，且压缩后的差异可读性差。仓库通过 `patchedDependencies` 的精确版本键把这一约束固化为安装期检查。

```mermaid
flowchart LR
    PD["pnpm.patchedDependencies"] --> P1["@electron/notarize 2.5.0"]
    PD --> P2["@shadcn/react 0.3.1"]
    PD --> P3["pdfjs-dist 6.5.438"]
    PD --> P4["streamdown 2.7.1"]
    P1 --> F1["lib/index.js<br/>装订重试"]
    P2 --> F2["dist/message-scroller/index.js<br/>产物级改写"]
    P3 --> F3["web/pdf_viewer.mjs<br/>文本层选择修复"]
    P4 --> F4["dist/chunk-7TTQLYRW.js<br/>产物级改写"]
```

**图表源文件**
- [package.json:157-171](file://package.json#L157-L171)
- [patches/@electron__notarize@2.5.0.patch:1-13](file://patches/@electron__notarize@2.5.0.patch#L1-L13)
- [patches/@shadcn__react@0.3.1.patch:1-9](file://patches/@shadcn__react@0.3.1.patch#L1-L9)
- [patches/pdfjs-dist@6.5.438.patch:1-122](file://patches/pdfjs-dist@6.5.438.patch#L1-L122)
- [patches/streamdown@2.7.1.patch:1-33](file://patches/streamdown@2.7.1.patch#L1-L33)

**本节源文件**
- [package.json:157-171](file://package.json#L157-L171)
- [patches/@electron__notarize@2.5.0.patch:1-13](file://patches/@electron__notarize@2.5.0.patch#L1-L13)
- [patches/@shadcn__react@0.3.1.patch:1-9](file://patches/@shadcn__react@0.3.1.patch#L1-L9)
- [patches/pdfjs-dist@6.5.438.patch:1-122](file://patches/pdfjs-dist@6.5.438.patch#L1-L122)
- [patches/streamdown@2.7.1.patch:1-33](file://patches/streamdown@2.7.1.patch#L1-L33)

## 许可事实与不可再分发的智能体依赖

应用本身以 AGPL-3.0-only 发布；插件 API 包与示例单独以 MIT 发布。这一点在根清单与 `packages/plugin-api` 的清单中分别声明。

更重要的是三个“看似是依赖、实际不是依赖”的智能体组件：

- **Claude Agent SDK**：`@anthropic-ai/claude-agent-sdk` 不在 `dependencies` 也不在 `devDependencies` 中。它的许可证不授予再分发权，因此应用在首次使用时装到自己的数据目录，并在运行时加载。仓库只为所用到的部分保留自有类型声明（见 `src/agent-host/claude/sdk.ts`），并用 lint 规则禁止对包的值导入，避免构建产物意外把它打进去。
- **Codex**：`@openai/codex` 同样不是依赖。应用运行用户自己安装的 `codex`，通过其 app-server 协议交互（连接逻辑见 `src/agent-host/codex/connection.ts`）。
- **Cline SDK**：`@cline/sdk` 不是应用的依赖。应用安装的是 `cline` 包到数据目录，该包自带 SDK；由应用自己的宿主进程从那里加载（见 `src/agent-host/cline/host-sessions.ts`），从而保证 SDK 与用户 CLI 版本一致。当版本不被目录接受、被兼容性清单拦下或启动失败时，回退到 `cline --acp`。

这带来三个工程后果。第一，安装包内不含这些智能体二进制或 SDK，第三方许可清单自然也不包含它们。第二，首次使用某些智能体可能需要网络下载或依赖用户已有环境，而不是“装完即用”。第三，版本兼容性不能只靠 npm 语义化版本猜测，因此应用使用 `semver` 匹配签名下发的兼容性清单，必要时回退到 ACP 路径。

同样属于“外部获取、不随 npm 分发”的还有计算机使用驱动：它以固定版本下载并经 SHA-256 校验后放进 `resources`，安装脚本负责获取，应用只消费产物。

**本节源文件**
- [package.json:1-20](file://package.json#L1-L20)
- [packages/plugin-api/package.json:1-8](file://packages/plugin-api/package.json#L1-L8)
- [AGENTS.md:35-100](file://AGENTS.md#L35-L100)
- [src/agent-host/claude/sdk.ts](file://src/agent-host/claude/sdk.ts)
- [src/agent-host/codex/connection.ts](file://src/agent-host/codex/connection.ts)
- [src/agent-host/cline/host-sessions.ts](file://src/agent-host/cline/host-sessions.ts)

## 依赖关系图

下图把“源码包 → 打包器 → 产物 → 安装包”与“依赖层级”放在同一视野中，可以看出三条边界：源码包依赖共享包、构建器内联开发依赖、只有极少数运行期模块真正进入安装包。

```mermaid
graph TB
    subgraph SRC["源码包"]
        SH["src/shared"]
        MAIN["src/main"]
        PRE["src/preload"]
        AGH["src/agent-host"]
        PLH["src/plugin-host"]
        REN["src/renderer"]
        VW["renderer/src/viewers"]
        TOOLS["tools"]
    end

    subgraph DEPS["dependencies 随安装包分发"]
        TOOLKIT["@electron-toolkit/utils"]
        DECOMP["decompress"]
    end

    subgraph DEV["devDependencies 由打包器内联"]
        REACT["React 19 与 Zustand"]
        TAIL["Tailwind CSS 4 与 shadcn 体系"]
        ACP["ACP SDK 与 MCP SDK"]
        QJS["QuickJS 与 WASM 变体"]
        DOCS["Tiptap、exceljs、pdfjs-dist、Univer"]
        TEXT["Shiki、Streamdown、CodeMirror"]
        I18N["i18next 与 react-i18next"]
        TEST["Vitest 与 TypeScript 工具链"]
    end

    subgraph SHAREDDEPS["共享包运行期依赖"]
        LEZER["@lezer/markdown"]
        NOBLE["@noble/hashes"]
        FREE["perfect-hand"]
    end

    subgraph EXTERNAL["运行时获取或用户自带"]
        CLAUDE["Claude Agent SDK<br/>首次使用安装到数据目录"]
        CODEX["用户自己的 codex"]
        CLINE["cline 包携带 @cline/sdk"]
        CUA["带校验的外部驱动"]
    end

    SH --> LEZER
    SH --> NOBLE
    SH --> FREE
    MAIN --> SH
    PRE --> SH
    AGH --> SH
    PLH --> SH
    REN --> SH
    MAIN --> TOOLKIT
    MAIN --> DECOMP
    MAIN --> AGH
    MAIN --> PLH
    AGH --> CLAUDE
    AGH --> CODEX
    AGH --> CLINE
    AGH --> CUA
    REN --> REACT
    REN --> TAIL
    REN --> DOCS
    REN --> TEXT
    REN --> I18N
    AGH --> ACP
    PLH --> QJS
    VW --> TEXT
    TOOLS --> TEST
```

**图表源文件**
- [package.json:51-156](file://package.json#L51-L156)
- [pnpm-workspace.yaml:1-2](file://pnpm-workspace.yaml#L1-L2)
- [src/shared/package.json:1-19](file://src/shared/package.json#L1-L19)
- [src/main/agent-host.ts:1-60](file://src/main/agent-host.ts#L1-L60)
- [src/plugin-host/engine.ts:1-24](file://src/plugin-host/engine.ts#L1-L24)
- [AGENTS.md:35-100](file://AGENTS.md#L35-L100)

## 构建流水线、打包与测试校验

### electron-builder 的产物组织

`electron-builder.yml` 定义了 macOS、Windows、Linux 三个平台的打包方式，并明确了几处与构建产物强相关的安排：

| 配置 | 作用 |
| --- | --- |
| `extraResources` | 把 `out/third-party-notices.txt`、托盘图片、应用图标目录以及本地辅助程序放到 `app.asar` 之外，供系统或主进程按文件路径读取 |
| `asarUnpack` | 解包主进程的会话路由分块，使需要以普通 Node 进程运行的脚本不必从 `asar` 内读取 |
| `electronFuses` | 关闭通过命令行参数启用 Node 检查器的能力，改由应用自身的调试流程控制 |
| `files` | 各平台只收集 `out/**/*` 与 `package.json`，并排除已被作为额外资源输出的许可清单 |
| `npmRebuild` | 关闭原生模块重建，与“无原生 npm 依赖”的策略一致 |
| macOS | 默认采用 ad-hoc 签名、关闭强化运行时与公证，便于本地与无签名密钥的发布；`build/entitlements.mac.plist` 作为继承权限文件 |
| Windows | NSIS 安装器，允许选择安装目录，使用自定义安装脚本 |
| Linux | AppImage，图标使用标准 hicolor 尺寸目录，并设置与 `desktopName` 匹配的窗口类 |

应用标识为 `sh.kettu.app`，产品名为 `Kettu`，安装包输出到 `dist/`。

**本节源文件**
- [electron-builder.yml:1-30](file://electron-builder.yml#L1-L30)
- [electron-builder.yml:45-65](file://electron-builder.yml#L45-L65)
- [electron-builder.yml:95-123](file://electron-builder.yml#L95-L123)

### 测试工程

`vitest.config.mts` 把测试分成三个项目：

| 项目 | 范围 | 运行方式 |
| --- | --- | --- |
| `unit` | `src/**/*.test.ts` 中不属于集成或隔离清单的测试 | 线程池、关闭隔离，追求速度 |
| `isolated` | `tools/testing/projects.mjs` 中列出的隔离单元测试 | 线程池、开启隔离，适合会改动 mock、全局或环境变量的测试 |
| `integration` | 集成测试清单 | 进程池、开启隔离，承载较重的宿主级验证 |

配置还挂载了两个插件：页面运行时插件让涉及 Artifacts 运行时的测试拿到与生产一致的脚本；Hugeicons 桩插件把对约 42 MB 图标库的桶导入替换为轻量常量，避免每个测试都付出约 900 ms、约 100 MB 的导入代价。本地并发默认限制为机器核心数的一半，CI 环境则交给运行器决定。

**本节源文件**
- [vitest.config.mts:1-81](file://vitest.config.mts#L1-L81)
- [package.json:20-50](file://package.json#L20-L50)

## 性能考量

构建与类型检查层面的性能设计主要集中在“少做无用功”：

- **查看器按语言拆分**：`viewerParts` 只保留内容真正使用的 Shiki 语言分块，并剔除主题与 Oniguruma 引擎等查看器不会加载的资源，发布体积随内容而定，而不是随 Shiki 支持的语言总数而定。
- **PDF.js 资源不参与哈希打包**：固定文件名让浏览器可缓存、PDF.js 可直接按约定路径请求，避免运行期解析映射表。
- **类型检查分工程增量**：五个工程各自维护 `tsBuildInfoFile`，`tsc` 与 `tsgo` 的缓存再分开，避免互相失效；`tsgo` 提供本地快速反馈，但门禁仍由 `tsc` 把关。
- **测试层面的图标桩**：把大体积图标桶导入替换为常量，直接消除测试启动时的最大固定开销。
- **渲染器与主进程的加载策略**：重模块（高亮、文档渲染等）通过动态导入延后加载；这一点与“不要在渲染器里为小改动重渲染全局”的 store 订阅策略配合，构成运行期性能基础。
- **打包层面关闭原生重建**：依赖以纯 JavaScript 与 WebAssembly 为主，`node:sqlite` 由运行时内置，避免安装期的编译开销与跨平台工具链依赖。

**本节源文件**
- [tools/build/viewer-parts.ts:1-86](file://tools/build/viewer-parts.ts#L1-L86)
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)
- [vitest.config.mts:1-35](file://vitest.config.mts#L1-L35)
- [package.json:25-36](file://package.json#L25-L36)
- [electron-builder.yml:20-30](file://electron-builder.yml#L20-L30)

## 故障排查

### 某个 `typecheck:*` 失败，但代码看起来没错

先确认报错文件属于哪个运行环境：

- 如果报“找不到 `document`/`window`”，说明代码在共享包或 Node 工程中使用了浏览器全局。共享包应改为使用 `runtime.d.ts` 声明的能力，或把文件移到 Renderer；仅页面使用的文件应确认已在 Node 工程与共享包工程中被排除。
- 如果报“找不到 `process`/`Buffer`/`node:*`”，说明代码在 Web 工程或共享包中使用了 Node 能力。仅 Node 使用的文件应加入 Web 工程的排除列表。
- 如果 `typecheck:tools` 报模块格式问题，检查是否在 `tools/brand` 下：该目录因 `NodeNext` 会把共享文件读作 CommonJS 而被整体排除。

**本节源文件**
- [tsconfig.node.json:33-46](file://tsconfig.node.json#L33-L46)
- [tsconfig.web.json:29-33](file://tsconfig.web.json#L29-L33)
- [tsconfig.tools.json:17-21](file://tsconfig.tools.json#L17-L21)
- [src/shared/tsconfig.json:26-34](file://src/shared/tsconfig.json#L26-L34)

### `tsgo` 与 `tsc` 结果不一致

`typecheck:fast` 只是本地加速手段。若两者结论不同，以 `tsc` 为准；同时清理对应工程的增量缓存，避免旧缓存掩盖新错误。CI 与合并门禁只认 `tsc`。

**本节源文件**
- [package.json:25-36](file://package.json#L25-L36)
- [AGENTS.md:148-163](file://AGENTS.md#L148-L163)

### Preload 运行时报“无法加载模块”

沙箱化 Preload 只能 `require('electron')`。若 Preload 引入了 npm 包或 Node 内置模块，构建可能成功，但运行时会失败。应改为仅类型导入、内联共享源码，或把逻辑移到主进程；同时确认 Preload 构建保持 `isolatedEntries`，不要人为制造需要运行时加载的分块。

**本节源文件**
- [electron.vite.config.ts:21-38](file://electron.vite.config.ts#L21-L38)
- [AGENTS.md:100-147](file://AGENTS.md#L100-L147)

### Artifacts 查看器页面空白或资源 404

检查 `out/viewers` 是否存在、是否包含 `document.js`、`slides.js`、`sheet.js` 与 `parts.json`。开发模式下 `pnpm dev` 会先构建查看器；若单独启动开发服务器，需要手动先执行查看器构建。主进程在读取 `parts.json` 失败或查看器未登记时会记录警告，可据此定位是“产物缺失”还是“清单缺失”。

**本节源文件**
- [package.json:20-24](file://package.json#L20-L24)
- [src/main/artifacts/viewers.ts:1-80](file://src/main/artifacts/viewers.ts#L1-L80)

### PDF 的字符映射或字体加载失败

确认构建产物中存在 `assets/pdfjs/`，且其中包含 `cmaps`、`standard_fonts` 与解码回退脚本。若新增了需要按固定路径请求的文件类型，需要在 `pdfjsData` 的目录保留规则中显式加入，否则它不会被复制，也不会被开发服务器响应。

**本节源文件**
- [tools/build/pdfjs-data.ts:1-61](file://tools/build/pdfjs-data.ts#L1-L61)

### 升级依赖后补丁无法应用

四个补丁都以精确版本登记。升级对应包后，包管理器的“补丁不匹配”报错是预期行为：需要基于新版本重新生成补丁，或确认上游已修复从而移除补丁。不要通过放宽版本键来掩盖失配，否则补丁会静默失效。

**本节源文件**
- [package.json:157-171](file://package.json#L157-L171)
- [patches/pdfjs-dist@6.5.438.patch:1-122](file://patches/pdfjs-dist@6.5.438.patch#L1-L122)

### 构建因“第三方包没有许可证”而失败

这是许可清单插件的保护机制。优先检查该包是否真的进入了产物；若确实需要分发且其许可证可从发布信息核实，只能以“包名@精确版本”的形式加入白名单，不要使用通配或目录级放行，否则新的无许可包将被漏检。

**本节源文件**
- [tools/build/third-party-notices.ts:1-60](file://tools/build/third-party-notices.ts#L1-L60)

### 打包后主进程找不到模块

区分两种情况：如果模块是主进程运行时从安装位置加载的，它必须在 `dependencies` 中，由打包工具复制；如果模块已被打包器内联，它应在 `devDependencies` 中，否则会重复。shadcn CLI 默认把组件依赖装进 `dependencies`，添加后需要按项目约定移动。

**本节源文件**
- [package.json:51-54](file://package.json#L51-L54)
- [AGENTS.md:148-163](file://AGENTS.md#L148-L163)

## 结论

Kettu 的构建体系围绕三个事实组织：

第一，**运行环境决定工程边界**。五个 TypeScript 工程不是重复配置，而是把 Node、DOM、无环境全局与 CommonJS 插件脚本分开，使共享包不能偷偷依赖任何一端；`typecheck` 的拆分则让每条边界都能被独立验证。

第二，**打包器决定依赖位置**。`electron-vite` 与 `vite` 内联前端与协议库，`electron-builder` 只复制真正需要在运行时从磁盘加载的模块，因此根清单只保留两个运行期依赖；共享包更是被压缩到三个纯 JavaScript 依赖与一组显式声明的全局。

第三，**许可决定分发方式**。Claude Agent SDK、Codex 与 Cline SDK 都不在可再分发的依赖集合内，应用改为运行时安装或复用用户自己的 CLI，并只保留自有类型声明。这一选择直接塑造了安装包体积、首次使用流程与兼容性校验机制，也解释了为什么第三方许可清单里不会出现这些名字。

在此之上，独立的查看器构建、构建期许可清单、PDF.js 固定路径资源与四个精确版本补丁，构成了发布产物的最后一道质量控制：任何越界、缺件或许可缺口都会在构建阶段暴露，而不是留到用户机器上。