# 语言包、日志脱敏与 shared 运行时约束

<cite>
**本文引用的文件**
- [locale.ts](file://src/shared/locale.ts)
- [i18next.d.ts](file://src/shared/i18next.d.ts)
- [en/settings.json](file://src/shared/locales/en/settings.json)
- [zh-CN/settings.json](file://src/shared/locales/zh-CN/settings.json)
- [en/session.json](file://src/shared/locales/en/session.json)
- [zh-CN/session.json](file://src/shared/locales/zh-CN/session.json)
- [en/composer.json](file://src/shared/locales/en/composer.json)
- [zh-CN/composer.json](file://src/shared/locales/zh-CN/composer.json)
- [browser.test.ts](file://src/shared/browser.test.ts)
- [i18n.ts（渲染层）](file://src/renderer/src/lib/i18n.ts)
- [i18n.ts（主进程）](file://src/main/i18n.ts)
- [i18n.ts（代理宿主）](file://src/agent-host/i18n.ts)
- [hosts-text.ts](file://src/shared/hosts-text.ts)
- [boot.ts](file://src/renderer/src/viewers/common/boot.ts)
- [i18n.ts（菜单栏面板）](file://src/renderer/src/features/tray/i18n.ts)
- [settings-catalog.ts](file://src/shared/settings-catalog.ts)
- [sections.tsx](file://src/renderer/src/features/settings/sections.tsx)
- [redact.ts](file://src/shared/log/redact.ts)
- [redact.test.ts](file://src/shared/log/redact.test.ts)
- [process-log.ts](file://src/shared/log/process-log.ts)
- [requests.ts](file://src/shared/log/requests.ts)
- [requests.test.ts](file://src/shared/log/requests.test.ts)
- [rotating-file.ts](file://src/shared/log/rotating-file.ts)
- [debug-inspector.ts](file://src/shared/log/debug-inspector.ts)
- [storage.ts](file://src/shared/storage.ts)
- [platform.ts](file://src/shared/platform.ts)
- [brand.ts](file://src/shared/brand.ts)
- [package.json](file://src/shared/package.json)
- [tsconfig.json](file://src/shared/tsconfig.json)
- [runtime.d.ts](file://src/shared/runtime.d.ts)
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [thread.ts](file://src/shared/thread.ts)
- [thread.test.ts](file://src/shared/thread.test.ts)
- [CONTRIBUTING.md](file://CONTRIBUTING.md)
- [AGENTS.md](file://AGENTS.md)
- [test-hygiene.mjs](file://tools/lint/test-hygiene.mjs)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构与定位](#项目结构与定位)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [国际化：语言选择与语言包](#国际化语言选择与语言包)
   - [日志脱敏](#日志脱敏)
   - [日志与请求记录](#日志与请求记录)
   - [共享常量](#共享常量)
   - [运行时约束](#运行时约束)
   - [质量规则](#质量规则)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [常见问题排查](#常见问题排查)
9. [结论](#结论)
10. [附录](#附录)

## 引言

`src/shared` 是 Kettu 桌面应用的"公共底座"：主进程（main）、桥接层（preload）、代理宿主（agent-host）、插件宿主（plugin-host）、渲染层（renderer）以及 `tools` 下的命令行工具，都从这里导入类型、常量与纯函数。它同时也是**唯一必须同时满足"浏览器式运行时"和"Node.js 运行时"双重约束**的代码区域。

本页聚焦 shared 包中三条容易被忽视、却直接影响可维护性与安全性的主线：

- **语言包**：界面语言如何被选择、32 个命名空间如何按页面拆分、如何做到 `t()` 调用的类型安全，以及新增一条文案的完整流程。
- **日志脱敏与记录**：进程日志、请求行为记录、日志文件轮转、调试检查器；以及"只记 id、计数与开关，不记用户文本"的原则。
- **运行时约束**：为什么 shared 里禁止出现 `node:fs`、`document` 之类的专属依赖，新增导出时如何避免把大依赖拖进别的进程。

需要说明的是，本项目中与 A 股相关的功能（股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘）全部以本地 JSON / Markdown 文件形式存放于工作区根目录或用户数据目录，不存在远端服务。涉及研究输出（研究摘要、交易预案、研究论点、大盘复盘）的内容均由本地文件驱动，**不构成投资建议**。这些功能的文案同样走本文描述的语言包机制。

## 项目结构与定位

shared 目录内的文件可以按"可移植核心"与"Node 专用模块"两类来理解，这一分野由 [tsconfig.json](file://src/shared/tsconfig.json) 的 `exclude` 列表以及 [runtime.d.ts](file://src/shared/runtime.d.ts) 声明的全局对象共同定义。下面的结构图为示意：

```mermaid
graph TB
    subgraph "可移植核心（纯类型、常量、纯函数）"
        LOCALE["locale.ts 语言选择"]
        TYPES["i18next.d.ts 文案类型"]
        CATALOGS["locales/en 与 locales/zh-CN 各 32 个命名空间"]
        STORAGE["storage.ts 目录名常量"]
        PLATFORM["platform.ts 平台名与 git 长路径"]
        BRAND["brand.ts 字标轮廓与组合几何"]
        RUNTIME["runtime.d.ts 可移植全局声明"]
    end
    subgraph "Node 专用模块（shared 目录内，但不参与 shared 独立类型检查）"
        REDACT["log/redact.ts 脱敏"]
        PLOG["log/process-log.ts 进程日志"]
        REQ["log/requests.ts 请求行为记录"]
        ROT["log/rotating-file.ts 轮转与清理"]
        DBG["log/debug-inspector.ts 调试检查器"]
    end
    subgraph "消费方"
        MAIN["main 主进程"]
        PRELOAD["preload 桥接层"]
        AH["agent-host 代理宿主"]
        PH["plugin-host 插件宿主"]
        RENDERER["renderer 渲染层"]
        TOOLS["tools 命令行工具"]
    end
    MAIN --> LOCALE
    MAIN --> PLOG
    MAIN --> DBG
    AH --> PLOG
    AH --> LOCALE
    PH --> STORAGE
    PRELOAD --> STORAGE
    RENDERER --> LOCALE
    RENDERER --> CATALOGS
    RENDERER --> BRAND
    TOOLS --> PLATFORM
    PLOG --> REDACT
    PLOG --> ROT
    REQ --> PLOG
    DBG --> PLOG
```

**图表来源**
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [runtime.d.ts:1-20](file://src/shared/runtime.d.ts#L1-L20)
- [locale.ts:1-59](file://src/shared/locale.ts#L1-L59)
- [process-log.ts:1-40](file://src/shared/log/process-log.ts#L1-L40)
- [storage.ts:1-6](file://src/shared/storage.ts#L1-L6)
- [brand.ts:1-10](file://src/shared/brand.ts#L1-L10)

`tsconfig.json` 明确把自己的编译范围限定为"shared 代码独立检查"，使用 `ES2025` 标准库、`types: []`，既没有 DOM 类型也没有 Node 类型；它把 `log/**`、`socket-port.ts`、`node-runtime.ts`、`antigravity-config-link.ts`、`artifact-runtime/runtime.ts` 排除在外。被排除的文件仍然位于 shared 目录，但它们的类型检查交给真正运行它们的进程——因为它们依赖 Node.js 的文件系统、网络套接字，或者运行在产物页面内部。

**章节来源**
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [runtime.d.ts:1-8](file://src/shared/runtime.d.ts#L1-L8)
- [package.json:1-19](file://src/shared/package.json#L1-L19)

## 核心组件

shared 包的身份由 [package.json](file://src/shared/package.json) 界定：包名为 `@kettu/shared`、私有、许可证 AGPL-3.0-only，描述为"Kettu 本地桌面进程的共享契约与线程模型"。它的运行时依赖只有三个纯 JavaScript 库（Markdown 语法树、哈希、手绘笔迹），`i18next` 与 `typescript` 只出现在开发依赖中，且提供独立的 `typecheck` 脚本。这一点是运行时约束的物质基础：**shared 被所有进程共享，因此它的依赖必须能在任何进程里安全加载**。

本页涉及的五个核心组件如下：

| 组件 | 职责 | 关键约束 |
| --- | --- | --- |
| 语言选择与语言包 | 决定界面语言、提供 32 个命名空间的文案、给 `t()` 提供类型 | 两种语言必须键一致；English 是类型与回退来源 |
| 日志脱敏 | 在写入日志或导出诊断文本前遮蔽密钥与主目录 | 单一序列化入口，先脱敏后落盘 |
| 进程日志与请求记录 | 进程级 JSON 行日志、文件轮转、请求行为摘要 | 不记录用户原文；限流；轮转 |
| 共享常量 | 目录名、平台名、品牌几何 | 纯常量与纯函数，无副作用 |
| 质量规则 | 与源码 1:1 的测试、纯函数优先、契约同步 | 契约变更必须同步实现、类型与测试 |

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [storage.ts:1-6](file://src/shared/storage.ts#L1-L6)
- [locale.ts:1-59](file://src/shared/locale.ts#L1-L59)

## 架构总览

下面的架构图展示语言包、日志三件套与常量模块之间的关系：渲染层只接触可移植核心（语言包与常量），日志链路由具体进程持有；脱敏器位于日志链路的最前端，所有记录都必须经过它。

```mermaid
graph LR
    subgraph "文案链路"
        L["locale.ts<br/>LOCALES / matchLocale / resolveLocale / i18nOptions"]
        J["locales/en 与 locales/zh-CN<br/>32 个命名空间"]
        T["i18next.d.ts<br/>CustomTypeOptions"]
        R1["renderer/src/lib/i18n.ts"]
        M1["main/i18n.ts"]
        A1["agent-host/i18n.ts"]
        H1["hosts-text.ts"]
        V1["viewers/common/boot.ts"]
        TR["tray/i18n.ts"]
    end
    subgraph "日志链路"
        W["writeLog"]
        AD["按来源限流 600 行/分钟"]
        S["serialize：JSON 序列化"]
        RD["createRedactor：密钥与主目录遮蔽"]
        RF["RotatingFile：按大小轮转"]
        PR["pruneLogFolder：按年龄与目录总量清理"]
        DI["debug-inspector：调试端口文件"]
    end
    L --> J
    L --> T
    L --> R1
    L --> M1
    L --> A1
    L --> H1
    L --> V1
    L --> TR
    W --> AD
    AD --> S
    S --> RD
    RD --> RF
    RF --> PR
    DI --> W
```

**图表来源**
- [locale.ts:1-59](file://src/shared/locale.ts#L1-L59)
- [i18next.d.ts:1-76](file://src/shared/i18next.d.ts#L1-L76)
- [i18n.ts（渲染层）:1-40](file://src/renderer/src/lib/i18n.ts#L1-L40)
- [process-log.ts:190-240](file://src/shared/log/process-log.ts#L190-L240)
- [redact.ts:45-69](file://src/shared/log/redact.ts#L45-L69)
- [rotating-file.ts:1-30](file://src/shared/log/rotating-file.ts#L1-L30)
- [debug-inspector.ts:1-20](file://src/shared/log/debug-inspector.ts#L1-L20)

## 详细组件分析

### 国际化：语言选择与语言包

#### 语言清单与设置取值

[locale.ts](file://src/shared/locale.ts) 是整个应用语言行为的唯一事实来源：

- `LOCALES` 是只读元组 `['en', 'zh-CN']`，`Locale` 类型由它推导。英文既是源语言，也是回退语言。
- `LanguageSetting` 的取值为 `'system'` 或某一个具体 `Locale`；`LANGUAGE_SETTINGS` 就是 `['system', ...LOCALES]`，设置页据此生成下拉项。
- `LOCALE_NAMES` 让每种语言以自己的文字展示自己：英文显示 `English`，中文显示 `简体中文`。这样无论当前界面语言是什么，语言选择器都能被对应母语的用户认出来。设置目录 [settings-catalog.ts](file://src/shared/settings-catalog.ts) 与设置页 [sections.tsx](file://src/renderer/src/features/settings/sections.tsx) 都直接消费它。
- `isLocale` 是一个类型守卫，用于把来自设置文件、IPC 或 URL 的未知值安全收窄为 `Locale`，viewers 的启动代码即用它校验传入的语言配置。

#### 系统语言如何匹配

`matchLocale` 接收系统偏好语言列表，逐个尝试，返回第一个 Kettu 支持的语言，否则回退英文。它的判定逻辑值得逐条说明：

1. 对每个语言标签调用 `new Intl.Locale(tag).maximize()`，把 `zh` 这类简短标签补全为带书写系统的完整标签（例如补成 `zh-Hans-CN`）。标签非法时 `Intl.Locale` 会抛错，函数捕获后继续尝试下一个，不会让整个匹配失败。
2. 若 `language === 'en'`，返回 `en`。
3. 只有 `language === 'zh'` **且** `script === 'Hans'` 才返回 `zh-CN`。
4. 繁体中文（`Hant`）不会命中 `zh-CN`，函数会继续往下看列表，最终可能回退英文——这是刻意的取舍：宁可用英文，也不把简体文案硬塞给繁体用户。
5. 全部不匹配时返回 `en`。

`resolveLocale` 则把"设置值 + 系统语言"合成为最终语言：设为 `system` 时采用系统匹配结果，否则采用用户显式选择。

```mermaid
flowchart TD
    Start(["系统偏好语言列表"]) --> Loop{"还有下一个标签?"}
    Loop -->|否| Fallback["返回 en"]
    Loop -->|是| Parse["new Intl.Locale(tag).maximize()"]
    Parse -->|抛错| Loop
    Parse -->|成功| Lang{"language 是 en?"}
    Lang -->|是| EN["返回 en"]
    Lang -->|否| ZH{"language 是 zh 且 script 是 Hans?"}
    ZH -->|是| ZHC["返回 zh-CN"]
    ZH -->|否| Loop
    Fallback --> End(["结束"])
    EN --> End
    ZHC --> End
```

**图表来源**
- [locale.ts:21-38](file://src/shared/locale.ts#L21-L38)

#### i18nextOptions：每个进程共享的初始化参数

`i18nOptions(locale, resources, defaultNS)` 返回一份所有进程共用的 i18next 初始化配置，关键项含义如下：

| 配置项 | 取值 | 含义 |
| --- | --- | --- |
| `lng` | 传入的 `locale` | 当前界面语言 |
| `fallbackLng` | `'en'` | 任何缺失的键回退到英文，界面不会出现空白 |
| `supportedLngs` | `LOCALES` | 只接受 `en` 与 `zh-CN`，其他语言标签不会生效 |
| `resources` | 调用方传入 | 已打包好的语言包，而非运行时按需请求 |
| `defaultNS` | 调用方传入 | 该进程或页面的默认命名空间 |
| `ns` | `Object.keys(resources.en ?? {})` | 命名空间集合以英文资源为准 |
| `initAsync` | `false` | 资源已打包，初始化与切换语言同步完成 |
| `interpolation.escapeValue` | `false` | React 会转义渲染文本，主进程与宿主不写 HTML，无需二次转义 |
| `returnNull` | `false` | 缺键时返回空字符串而不是 `null`，避免渲染崩溃 |

这里有两个容易被忽略的设计点：`ns` 以英文资源为基准，意味着"英文语言包决定了应用拥有哪些命名空间"；`fallbackLng` 为 `en` 意味着**只改中文语言包不会报错，只会静默显示英文**，这也是后文"常见问题"的第一条。

各进程按自己的页面传入不同命名空间：
- 渲染层 [i18n.ts](file://src/renderer/src/lib/i18n.ts) 以 `common` 为默认命名空间，用 `import.meta.glob` 一次性打包除 `main`、`host`、`hosts`、`island`、`viewers`、`tray` 之外的所有命名空间——这两个语言包合并后体积很小，按需加载反而会拖慢首屏。
- 主进程 [i18n.ts](file://src/main/i18n.ts) 与代理宿主 [i18n.ts](file://src/agent-host/i18n.ts) 各自调用 `i18nOptions`，只加载自己需要的命名空间。
- [hosts-text.ts](file://src/shared/hosts-text.ts) 只加载 `hosts` 命名空间，以 `hosts` 为默认命名空间。
- 文件查看器启动代码 [boot.ts](file://src/renderer/src/viewers/common/boot.ts) 只加载 `viewers`。
- 菜单栏面板 [i18n.ts](file://src/renderer/src/features/tray/i18n.ts) 只加载 `tray`，并额外把 `fallbackLng` 关掉，避免面板在缺键时拉入其它命名空间。

#### 32 个命名空间的按页拆分

`src/shared/locales/en` 与 `src/shared/locales/zh-CN` 各有 32 个同名 JSON 文件，一个文件即一个命名空间。按界面职责可归为以下几组：

| 分组 | 命名空间 | 主要承载 |
| --- | --- | --- |
| 通用与外壳 | `common` | 跨界面通用词、按钮、状态、提示；渲染层默认命名空间 |
| 通用与外壳 | `app` | 应用级通用文案 |
| 通用与外壳 | `main` | 主进程窗口与菜单相关文案 |
| 通用与外壳 | `shell` | 应用外壳框架 |
| 通用与外壳 | `sidebar` | 侧栏导航 |
| 通用与外壳 | `control` | 控制面板 |
| 通用与外壳 | `tray` | 菜单栏面板 |
| 通用与外壳 | `island` | 状态岛区域 |
| 会话与输入 | `session` | 会话、回合、会话阶段等 |
| 会话与输入 | `composer` | 输入框、附件、发送区 |
| 会话与输入 | `agents` | 代理与 Harness 的界面文案 |
| 会话与输入 | `bots` | 机器人相关界面 |
| 会话与输入 | `tasks` | 任务列表与任务详情 |
| 会话与输入 | `routines` | 例程 |
| 会话与输入 | `board` | 看板视图 |
| 设置与治理 | `settings` | 设置页各分区 |
| 设置与治理 | `updates` | 更新提示 |
| 设置与治理 | `usage` | 用量展示 |
| 设置与治理 | `marketplace` | 市场页 |
| 设置与治理 | `plugin-views` | 插件视图 |
| 内容与浏览 | `artifacts` | 产物、画布与文档 |
| 内容与浏览 | `files` | 文件列表与文件操作 |
| 内容与浏览 | `git` | 版本控制界面 |
| 内容与浏览 | `devices` | 设备列表与配对 |
| 内容与浏览 | `browser` | 浏览器视图 |
| 内容与浏览 | `host` | 单个主机详情 |
| 内容与浏览 | `hosts` | 主机列表 |
| 内容与浏览 | `viewers` | 各类文件查看器 |
| 内容与浏览 | `web` | 网页相关内容 |
| 内容与浏览 | `overview` | 总览页 |
| 内容与浏览 | `star` | 收藏／星标 |
| 内容与浏览 | `requests` | 请求与审批界面 |

关于 A 股功能：仓库中**没有独立的 `ashare` 命名空间**。检索结果显示，`ashare` 相关的文案键分布在 `composer` 与 `session` 两个命名空间中（两个语言各一份），例如股票档案、板块、概念、交易预案、研究论点、身位、会话阶段、研究摘要、大盘复盘等术语，都作为会话与输入区文案存在。因此新增 A 股文案时应**复用既有命名空间**，而不是另起一套并行命名空间，否则会出现同一术语在不同命名空间中译法不一致的问题。

**章节来源**
- [locale.ts:1-59](file://src/shared/locale.ts#L1-L59)
- [i18n.ts（渲染层）:1-40](file://src/renderer/src/lib/i18n.ts#L1-L40)
- [i18n.ts（主进程）:1-30](file://src/main/i18n.ts#L1-L30)
- [i18n.ts（代理宿主）:1-25](file://src/agent-host/i18n.ts#L1-L25)
- [hosts-text.ts:1-20](file://src/shared/hosts-text.ts#L1-L20)
- [boot.ts:40-50](file://src/renderer/src/viewers/common/boot.ts#L40-L50)
- [i18n.ts（菜单栏面板）:1-20](file://src/renderer/src/features/tray/i18n.ts#L1-L20)
- [settings-catalog.ts:440-455](file://src/shared/settings-catalog.ts#L440-L455)
- [sections.tsx:125-140](file://src/renderer/src/features/settings/sections.tsx#L125-L140)
- [en/session.json](file://src/shared/locales/en/session.json)
- [zh-CN/session.json](file://src/shared/locales/zh-CN/session.json)
- [en/composer.json](file://src/shared/locales/en/composer.json)
- [zh-CN/composer.json](file://src/shared/locales/zh-CN/composer.json)

#### i18next.d.ts 的类型安全

[i18next.d.ts](file://src/shared/i18next.d.ts) 通过模块增强把英文语言包"注入"到 i18next 的类型系统中：

- 文件顶部以 `import type` 引入 32 个英文 JSON 文件，每个文件对应一个命名空间（`plugin-views` 因为文件名带连字符，导入后以 `pluginViews` 变量名映射到带引号的键）。
- 随后 `declare module 'i18next'` 扩展 `CustomTypeOptions`，声明 `defaultNS: 'common'`、`returnNull: false`，以及 `resources` 中每个命名空间的类型。
- 结果是：**所有 `t()` 调用的键都按英文目录做类型检查**。拼错键名、使用不存在的命名空间、传错插值参数，都会在类型检查阶段报错，而不是等到运行时显示原始键名。
- 反过来，新增一个命名空间时，必须同时在该文件里增加 import 与 `resources` 条目，否则新命名空间里的键在 `t()` 中不可见。

需要注意它的边界：类型来自**英文**语言包，所以中文缺键在类型层面完全合法，运行时会静默回退英文。中文完整性因此必须依赖测试来保证，不能依赖类型检查。

**章节来源**
- [i18next.d.ts:1-76](file://src/shared/i18next.d.ts#L1-L76)
- [locale.ts:45-59](file://src/shared/locale.ts#L45-L59)

#### 新增一条文案键的完整流程

结合上述机制，新增任何用户可见文案都应遵循以下步骤：

1. **选定既有命名空间**：先判断该文案属于哪个页面，优先复用已有的 32 个命名空间。A 股相关文案进入 `composer` 或 `session`，设置项进入 `settings`，通用按钮进入 `common`。只有确实属于全新功能面时，才考虑新增命名空间。
2. **在两个语言包中同时添加同一个键**：先在 `src/shared/locales/en/<命名空间>.json` 添加英文键，再在 `src/shared/locales/zh-CN/<命名空间>.json` 添加同一路径的中文键。两者必须使用完全相同的嵌套路径与完全相同的插值占位符名称，写成完整句子而不是拼接片段。
3. **若新增命名空间**：除两份 JSON 文件外，还要在 `i18next.d.ts` 中补 import 与 `resources` 条目，并把该命名空间登记到负责显示的进程或页面的加载列表中（例如渲染层 glob 的排除清单、主进程的命名空间参数），否则文件存在但不会被加载。
4. **在组件内通过翻译函数取值**：使用 `useTranslation()` 与 `t()`，禁止在组件里硬编码用户可见文案。[CONTRIBUTING.md](file://CONTRIBUTING.md) 明确规定界面上的每个词都要经过 i18next，两种语言键一致，并在显示文本的每个组件里调用 `useTranslation()`。
5. **运行类型检查**：shared 包自带 `typecheck` 脚本；英文键的类型来自 `i18next.d.ts`，拼写错误会在此暴露。
6. **运行测试校验键一致**：仓库已有先例——[browser.test.ts](file://src/shared/browser.test.ts) 同时导入英文与中文的 `browser`、`settings` 语言包，用排序后的 `Object.keys` 逐层比较键集合，并用占位符提取函数确认两种语言的插值参数相同。新增命名空间或改动较多时，应补同类断言。
7. **避免渲染层直接导入语言包 JSON**：[test-hygiene.mjs](file://tools/lint/test-hygiene.mjs) 中定义了对 `@shared/locales/` 直接导入的检查规则，语言包应通过 i18n 初始化统一加载，而不是在各处零散 import。

**章节来源**
- [CONTRIBUTING.md:98](file://CONTRIBUTING.md#L98)
- [browser.test.ts:650-680](file://src/shared/browser.test.ts#L650-L680)
- [test-hygiene.mjs:44](file://tools/lint/test-hygiene.mjs#L44)
- [i18next.d.ts:1-76](file://src/shared/i18next.d.ts#L1-L76)
- [en/settings.json](file://src/shared/locales/en/settings.json)
- [zh-CN/settings.json](file://src/shared/locales/zh-CN/settings.json)

### 日志脱敏

#### 目标与位置

[redact.ts](file://src/shared/log/redact.ts) 的职责只有一句话：**把准备写入日志文件的文本中的秘密遮蔽掉**，包括 Kettu 自己知道的秘密、常见秘密形状，以及用户主目录，使得一份日志可以被安全地分享出去，而不泄露密钥或用户名。

模块导出两个核心符号：常量 `REDACTED`（遮蔽后的替换文本）与工厂函数 `createRedactor`。另有一个内部常量 `MIN_SECRET_LENGTH = 8`：按"字面值"遮蔽时，只有长度达到 8 的值才会被替换——短值（例如 `short`）会误伤普通单词，因此宁可放过。

#### 内置的秘密形状

`createRedactor` 内部按固定顺序应用一组正则：

| 规则 | 匹配对象 | 处理方式 |
| --- | --- | --- |
| 私有密钥块 | `-----BEGIN ... PRIVATE KEY-----` 到对应的 `-----END ...`，或直到文本结尾（被截断的密钥） | 整体替换为 `REDACTED` |
| Bearer / Basic | `Bearer` 或 `Basic` 后跟至少 8 位的令牌 | 保留方案名，仅遮蔽令牌 |
| Authorization 头 | `authorization` 或 `proxy-authorization` 后接 `:` 或 `=` 的值；通过负向断言跳过已由 Bearer/Basic 处理的值 | 保留头名，遮蔽值 |
| `sk-` 密钥 | `sk-` 开头、长度 16 以上的字母数字串 | 整体遮蔽 |
| GitHub 令牌 | `ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_` 前缀或 `github_pat_` 前缀 | 整体遮蔽 |
| AWS 密钥 | `AKIA` 或 `ASIA` 加 16 位大写字母数字 | 整体遮蔽 |
| JWT | `eyJ...` `.eyJ...` `. ...` 三段式 | 整体遮蔽 |
| URL 密码 | `scheme://user:password@` 中的密码段 | 保留用户名与 `@`，只遮蔽密码 |
| 命名密钥 | 名称中含 `api_key`、`secret`、`token`、`password`、`pwd`、`credential`、`private_key`、`access_key` 等词的键，后接 `=` 或 `:` 的值；JSON 中被引号包裹的键名连同闭引号一起匹配 | 保留键名，遮蔽值 |
| 非秘密值白名单 | 纯数字、`true`/`false`/`null`/`undefined`/`none`、全星号、已是 `<redacted>` | 原样保留 |

命名密钥规则有两个精巧之处：其一，值不允许以 `{` 或 `[` 开头，因此 `apiKey: {...}` 这类对象不会被整体吞掉，而是交给对象内部逐个键继续检查，遮蔽后的 JSON 仍然可以解析；其二，白名单让 `inputTokens: 1234` 这类计数不会被误判为秘密——这对日志分析很重要。

#### createRedactor 的选项

`RedactorOptions` 提供三个可选项：

- `home`：用户主目录。命中后写成 `~`。
- `platform`：平台标识，默认取 `process.platform`，用于决定是否处理反斜杠与大小写变体。
- `secrets`：返回可迭代字符串的函数，用于按"字面值"遮蔽进程当前持有的秘密（如配对码、临时令牌）。每次调用红actor 时重新求值，因此秘密变化能及时生效；仅长度不小于 8 的值参与替换，且使用普通的字符串切分替换，不涉及正则转义问题。

`home` 的处理比想象中复杂。`homePatterns` 会生成三类模式：

1. **原样路径**：如 `/Users/ann`。
2. **JSON 转义形态**：反斜杠加倍后的路径，用于 JSON 字符串内部。
3. **百分号编码形态**：`encodeURIComponent` 与 `encodeURI` 的结果，用于 URL 或由路径拼出的 id；十六进制部分大小写不敏感（`%2f` 与 `%2F` 都匹配）。

此外，匹配要求"完整路径段边界"：`/Users/ann` 不会匹配 `/Users/anna`。在 Windows 上还会额外接受正斜杠形态并使用大小写不敏感匹配。

**把主目录写成 `~` 的意义**：日志中大量出现路径，完整路径会泄露用户名（通常也是真实姓名）和目录结构。替换为 `~` 既保留了"这是用户主目录下的文件"这一排障信息，又让日志可以贴到 issue 里而不必先手工删改。相对地，路径中位于主目录之外的部分保持原样，以免丢失诊断价值。

#### 脱敏发生的时机

脱敏不是调用方自觉执行的，而是**内嵌在唯一的序列化入口**里：[process-log.ts](file://src/shared/log/process-log.ts) 的 `serialize` 会先 `JSON.stringify` 记录，再把结果交给当前进程的红actor 处理，最后加上换行。因此：

- 写入日志文件的每一行，都是先脱敏再落盘。
- 旁路日志（`sideLog` 写出的代理输出、详细记录）也走同一个 `serialize`。
- 模块另外导出 `redactLogText`，用同一套脱敏器处理任意文本，供需要导出日志文本的路径（例如诊断包）复用。
- 进程还可以通过 `addLogSecret` / `removeLogSecret` 动态增减"按字面值遮蔽"的秘密；集合上限为 256 条，超出时淘汰最旧的一条——旧令牌通常已失效，而每条秘密都会让每次写日志多一次扫描。

换言之，**脱敏发生在写入文件与生成诊断包之前**，而不是之后；不存在"先写明文再补救"的窗口。

```mermaid
sequenceDiagram
    participant Caller as "调用方"
    participant Log as "writeLog"
    participant Limiter as "按来源限流"
    participant Ser as "serialize"
    participant Red as "createRedactor"
    participant File as "RotatingFile"
    Caller->>Log: "记录级别、来源、消息、数据"
    Log->>Log: "级别过滤"
    Log->>Limiter: "该来源本分钟是否还有配额"
    Limiter-->>Log: "允许或拒绝"
    Log->>Ser: "组装 JSON 记录"
    Ser->>Red: "对序列化文本脱敏"
    Red-->>Ser: "密钥与主目录已遮蔽"
    Ser->>File: "写入脱敏后的整行"
    File-->>Caller: "异步落盘"
```

**图表来源**
- [process-log.ts:190-240](file://src/shared/log/process-log.ts#L190-L240)
- [redact.ts:45-69](file://src/shared/log/redact.ts#L45-L69)
- [rotating-file.ts:1-60](file://src/shared/log/rotating-file.ts#L1-L60)

**章节来源**
- [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103)
- [redact.test.ts:1-95](file://src/shared/log/redact.test.ts#L1-L95)
- [process-log.ts:140-175](file://src/shared/log/process-log.ts#L140-L175)
- [process-log.ts:190-240](file://src/shared/log/process-log.ts#L190-L240)

### 日志与请求记录

#### 进程日志：一行一条 JSON

[process-log.ts](file://src/shared/log/process-log.ts) 为每个进程维护一份自己的日志文件，格式为"一行一条 JSON 记录"，且每行都先脱敏。主进程与每个宿主各开一个；在打开之前写入的记录会先进入内存缓冲（上限 1000 条，错误记录标记为紧急），打开后按序补写。

主要能力与行为：

| 能力 | 说明 |
| --- | --- |
| 级别 | `debug` < `info` < `warn` < `error`，低于当前级别的记录直接丢弃；可运行时调整 |
| 记录字段 | 时间、级别、进程名、来源、消息；若处于某个操作上下文则带 `op`；有数据则带 `data` |
| 消息长度 | 超过 64K 字符时截断并附注原长度 |
| 来源限流 | 每个来源每分钟 600 行，超出部分丢弃，并在下一分钟写一条"丢弃了 N 行"的告警 |
| 操作上下文 | 基于 `AsyncLocalStorage`，配合 `withOperation` 让一段异步流程里的所有记录都带上同一个操作 id |
| 环境变量传递 | 父进程通过 `KETTU_LOG_DIR`、`KETTU_LOG_LEVEL`、`KETTU_LOG_VERBOSE`、`KETTU_LOG_ECHO` 让被 fork 的宿主从第一行就开始记录；读取后立即从环境变量中删除，避免被代理或 shell 继承 |
| 回显 | 可选地把记录同时打印到控制台，且始终走标准输出——父进程会把子进程的标准错误当作失败输出再记一遍 |
| 旁路日志 | `sideLog('agent', ...)` 记录代理的标准错误，`sideLog('verbose', ...)` 记录详细协议流量；详细记录有独立前缀与独立轮转参数，关闭详细记录时其文件会被关闭 |
| 控制台接管 | `captureConsole` 把 `console.log/info/warn/error/debug` 全部导入日志，库输出也能落到文件 |
| 进程失败 | `logProcessFailures` 用 `uncaughtExceptionMonitor` 记录未捕获异常并同步刷盘，不改变进程原有崩溃行为；可选记录未处理的 Promise 拒绝 |
| 宿主启动 | `startHostLog` = 读取环境变量 + 接管控制台 + 记录进程失败，一步到位 |

日志限额集中在 `LOG_LIMITS` 中：

| 限额 | 值 |
| --- | --- |
| 主日志单文件 | 10 MB，保留 5 个 |
| 代理旁路日志 | 5 MB，保留 2 个 |
| 详细记录 | 10 MB，保留 3 个 |
| 主日志保留时长 | 14 天 |
| 详细记录保留时长 | 3 天 |
| 日志目录总量 | 500 MB |
| 每来源每分钟行数 | 600 |
| 单条消息长度 | 64K 字符 |

#### 请求记录：ActionReport 原则

[requests.ts](file://src/shared/log/requests.ts) 把"一次客户端请求"压缩成一条行为记录。它的核心原则是：**只记录 id、选项、数字与开关，绝不记录用户写的文本**。提示词、路径、搜索词只会以"长度"的形式出现。

摘要规则如下：

- `CHOICE_KEYS` 是一组"短字符串即选项"的键名（如 `agentId`、`decision`、`direction`、`format`、`harnessId`、`kind`、`level`、`method`、`mode`、`optionId`、`reason`、`scope`、`sort`、`state`、`status`、`type`），它们的值可以原样记录。
- 以 `id` 开头或以 `Id` 结尾的键被视为 id，长度不超过 128 字符时原样记录；以 `Ids` 结尾且元素全为字符串的数组，最多列出 20 个，其余折叠为"还有 N 个"。
- 名称匹配 `key`/`token`/`secret`/`passw`/`credential` 的键，只要不是 id 键，值一律记为 `<omitted>`。
- 其他字符串记为 `<N chars>`；数组记为 `<N items>`；对象记为 `<object>`；`null`、布尔与数字保持原值。

这样做的直接收益是：日志与诊断包可以安全地长期保存与分享，并且体积可控——一次请求不会因为附带了长提示词而膨胀。

请求记录的级别与去重也有讲究：

- 只读类方法（窗口轮询的 `get`、`list`、`status`、`watch`、`outline` 等，由方法名最后一段判定）记为 `debug`；其余动作记为 `info`。
- 终端输入与确认（`terminals.input`、`terminals.ack`）**永不记录**：按键太多，且终端输入永远不应进入日志。
- 客户端重复发送同一条请求时，不逐条写日志，而是按客户端（设备 id，窗口用空串）计数；键由排序后的参数生成，因此参数顺序不影响去重。计数在该客户端发来不同请求时，或首次重复后 10 秒（`REQUEST_REPEAT_MS`）写出为"重复了 N 次"。

除请求本身外，模块还提供设备侧计时记录：`logDeviceAnswer` 只在回答耗时不低于 250 ms 或字节数不低于 64 KB 时记录（字段含设备、总耗时、排队耗时、字节数、是否共享了在途的相同读请求、错误码）；`logDeviceDelivery`、`logDeviceLiveUpdate`、`logDevicePush` 分别记录送达耗时、实时更新写出耗时与推送耗时，显著项写 `info`，其余写 `debug`。这些记录都以 `request` 作为来源，统一进入请求日志与诊断包。

```mermaid
flowchart TD
    Start(["logRequest(method, params, device)"]) --> Blocked{"终端输入或确认?"}
    Blocked -->|是| Drop(["不记录"])
    Blocked -->|否| Summarize["summarizeParams 逐键摘要"]
    Summarize --> Kind{"值类型"}
    Kind -->|"null / 布尔 / 数字"| Keep["保留原值"]
    Kind -->|字符串| Secret{"键名像秘密且不是 id?"}
    Secret -->|是| Omit["记为 omitted"]
    Secret -->|否| IdOrChoice{"是 id 或选项键且不超 128 字符?"}
    IdOrChoice -->|是| KeepStr["保留字符串"]
    IdOrChoice -->|否| Len["记为 N chars"]
    Kind -->|数组| Ids{"是 Ids 结尾的字符串数组?"}
    Ids -->|是| List["最多列 20 个并折叠余量"]
    Ids -->|否| Count["记为 N items"]
    Kind -->|对象| Obj["记为 object"]
    Keep --> Repeat{"与该客户端上一条相同?"}
    KeepStr --> Repeat
    Len --> Repeat
    Omit --> Repeat
    List --> Repeat
    Count --> Repeat
    Obj --> Repeat
    Repeat -->|是| Count2["累加重复次数，10 秒后写出"]
    Repeat -->|否| Write["写出上一条的重复次数并记录本条"]
    Drop --> End(["结束"])
    Count2 --> End
    Write --> End
```

**图表来源**
- [requests.ts:1-335](file://src/shared/log/requests.ts#L1-L335)

**章节来源**
- [process-log.ts:1-397](file://src/shared/log/process-log.ts#L1-L397)
- [requests.ts:1-335](file://src/shared/log/requests.ts#L1-L335)
- [requests.test.ts](file://src/shared/log/requests.test.ts)

#### 轮转文件与目录清理

[rotating-file.ts](file://src/shared/log/rotating-file.ts) 实现了按大小轮转的日志文件：当前文件为 `name.log`，历史文件为 `name.1.log` 直到 `name.<files-1>.log`，最旧的先被删除。

其行为要点：

- **缓冲写入**：写入先进入内存队列，空闲 500 ms 或累计 64 KB 时批量落盘，避免高频小写入。
- **顺序保证**：内部用 Promise 链串行化写入，调用方不必等待，文件内顺序仍然正确。
- **退出刷盘**：`flushSync` 专供进程退出或致命错误使用，同步写出剩余缓冲。
- **失败重试**：磁盘满、目录不可写等情况下，文件进入"暂停"状态，缓冲保留、30 秒后重试；保留上限 1 MB，超出后的新记录被丢弃，应用继续运行而不受影响。
- **轮转流程**：关闭句柄、删除最旧文件、逐个改名、重新打开、触发 `onRotate` 回调（用于顺带触发目录清理）。

`pruneLogFolder` 负责目录级清理：先按年龄删除过期文件（详细记录使用更短的保留期），再按修改时间从旧到新删除，直到目录总量低于上限。它容忍单个文件被其他进程占用（Windows 上可能删除失败），下次清理再试。

#### 调试检查器

[debug-inspector.ts](file://src/shared/log/debug-inspector.ts) 是调试模式在 Node.js 侧的实现，不属于普通日志，但同属排障工具：

- 父进程通过设置环境变量 `KETTU_INSPECT=1` 要求被 fork 的宿主打开检查器；`startHostInspector` 读取后立即删除该变量，避免泄露给代理与 shell。
- `openInspector` 在 `127.0.0.1` 上以系统分配的端口打开 Node.js 检查器，返回 `ws://` 地址；它不依赖 Electron 的 `--inspect` 开关。
- 打开失败只写一条 `error` 日志，不影响宿主继续运行；成功后通过 `parentPort` 或 `process.send` 发送 `{ type: 'debug:inspector', url }` 消息。
- `DebugPortsFile` 把当前调试端口写入一个 JSON 文件（权限 `0o600`），仅包含 CDP 端口与各进程检查器地址；端口变化时重写，进程退出时删除，下次运行也会清理残留文件，保证文件里不会出现已经失效的端口。

**章节来源**
- [rotating-file.ts:1-185](file://src/shared/log/rotating-file.ts#L1-L185)
- [debug-inspector.ts:1-125](file://src/shared/log/debug-inspector.ts#L1-L125)

### 共享常量

#### storage.ts：用户主目录下的三个文件夹名

[storage.ts](file://src/shared/storage.ts) 只有三个导出：

- `KETTU_HOME_FOLDER`，值为 `.kettu`。它是**文件夹名片段**，与用户主目录拼接后即 `~/.kettu`。
- `AGENTS_FOLDER`，值为 `agents`。
- `HARNESSES_FOLDER`，值为 `harnesses`。

这些目录刻意位于应用自身的数据目录之外：卸载应用不会删除它们，而代理与 Harness 各自拥有的内容（配置、技能、扩展）也应当在那里长期存活。把它们定义为常量而不是各处硬编码字符串，是为了让所有进程对目录名保持一致。

#### platform.ts：平台名、平台家族与 git 长路径

[platform.ts](file://src/shared/platform.ts) 在"没有 Node 类型"的环境里也能使用，因此自己定义了 `Platform` 联合类型，并提供三个纯函数：

- `platformName`：把主机或设备上报的平台值转成人类可读名称，既支持规范值（`macOS 27.0.1`、`iOS 26.1`、`Android 15`、`Windows 11 (26300)`、`Web`），也支持原始 `process.platform` 值与早期客户端发来的硬件标签（仅在标签单独出现时转换，`Mac OS X`、`iPhone 17` 这类值保持原样）。Windows 版本号会按构建号判断：构建号不小于 22000 视为 Windows 11，否则为 Windows 10。
- `platformFamily`：把平台归为 `apple`、`windows`、`linux`、`android` 四个图标家族，用于选择系统图标；无法识别时返回 `null`。它还能识别大量 Linux 发行版名称。
- `withLongPaths`：在 Windows 上通过 git 的 `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_n` / `GIT_CONFIG_VALUE_n` 环境变量为进程启动的每个 git 打开 `core.longpaths`，**不修改任何仓库的配置**；非 Windows 原样返回。

#### brand.ts：字标轮廓与组合几何

[brand.ts](file://src/shared/brand.ts) 描述 Kettu 字标本身：

- `WORDMARK` 保存 "Kettu" 在 Manrope SemiBold、字号 100、字距 -1% 下的**轮廓路径**，因此渲染与出图都不需要字体文件；同时给出推进宽度、排版上下沿，用于把基线放进行盒。
- `LockupGeometry` / `lockupGeometry` 计算图标与字标的组合布局：横版中图标为 1.6 倍字号的正方形，与字标间隔 0.4 倍字号，二者垂直居中；竖版中图标为 3 倍字号，位于字标上方 0.5 倍字号处，水平居中。
- 注释说明了两处消费方：渲染层通过品牌组件绘制组合标识，`tools/brand` 借助图标绘制脚本生成图片素材。常量集中在这里，保证界面、托盘、商店图片用的是同一套几何。

**章节来源**
- [storage.ts:1-6](file://src/shared/storage.ts#L1-L6)
- [platform.ts:1-165](file://src/shared/platform.ts#L1-L165)
- [brand.ts:1-60](file://src/shared/brand.ts#L1-L60)

### 运行时约束

#### 谁在依赖 shared

[package.json](file://src/shared/package.json) 以 `@kettu/shared` 的名义被主进程、桥接层、代理宿主、插件宿主、渲染层与 `tools` 共同引用（仓库中的路径别名 `@shared/*` 指向该目录）。这意味着**同一个模块可能被三种完全不同的运行时加载**：Electron 主进程（Node + 有限 Web API）、宿主进程（Node）、渲染层（浏览器环境 + React）。

#### tsconfig 如何强制约束

[tsconfig.json](file://src/shared/tsconfig.json) 用四个设置把约束落到实处：

1. `lib: ["ES2025"]`、`types: []`：既不引入 DOM 类型，也不引入 Node 类型。
2. 依赖 [runtime.d.ts](file://src/shared/runtime.d.ts)：该文件手工声明了"浏览器、Node.js 与 React Native（Expo 运行时）都提供"的那部分全局对象——定时器、控制台、`TextEncoder`/`TextDecoder`、`URL`、`URLSearchParams`、`fetch`、`WebSocket`、`Blob`、`FormData`、`AbortController`、`structuredClone`、`atob`/`btoa` 等。只有 shared 自己的类型检查读它；各进程的类型检查使用各自环境（DOM 或 Node）的声明。
3. `verbatimModuleSyntax` 与 `isolatedModules`：强迫类型导入写成 `import type`，避免"只想用类型却把整个模块打进产物"。
4. `exclude` 列表：`log/**`、`socket-port.ts`、`node-runtime.ts`、`antigravity-config-link.ts`、`artifact-runtime/runtime.ts` 不参与独立类型检查——它们是 Node 专用或页面专用的例外，只应由具备相应运行时的代码导入。

由此得到一条硬性规则：**shared 的可移植核心只能包含纯类型、常量与纯函数，禁止引入 Node 专属（`node:fs`、`node:path`、`node:os`、`node:child_process` 等）或浏览器专属（`document`、`window`、DOM 元素）依赖**。若确实需要文件系统能力（例如日志），应放在已被 `exclude` 的 Node 专用模块里，并只从拥有 Node 运行时的进程导入。

#### 新增导出时如何避免把大依赖带进其他进程

- **优先导出类型**：跨进程的契约用 `export type` / `export interface` 表达，这类导出在编译后完全消失，不会把任何代码带进渲染层产物。
- **常量与纯函数次之**：如 [storage.ts](file://src/shared/storage.ts)、[platform.ts](file://src/shared/platform.ts)、[brand.ts](file://src/shared/brand.ts)、[locale.ts](file://src/shared/locale.ts) 中的函数，无副作用、无 IO、不持有状态。
- **禁止顶层副作用**：模块被导入时不启动定时器、不读环境变量、不写文件、不注册全局监听器；[process-log.ts](file://src/shared/log/process-log.ts) 这类需要持有进程状态与定时器的模块，正因为如此被隔离在 Node 专用目录中。
- **小心传递依赖**：渲染层打包的是"它实际导入的图"。若在可移植核心的文件里 `import` 一个重量级库（哪怕只用一个函数），该库就会进入渲染层首屏；shared 的运行时依赖目前只有三个纯 JS 库，正是为了守住这条线。
- **按需拆文件**：新增能力若只有部分进程使用，就单独成文件或放入对应子目录，而不是塞进被广泛导入的"大杂烩"模块。
- **Node 能力要显式降级**：确需 Node 能力时，把实现放进 Node 专用模块，再由该模块导出一个纯接口供进程使用；不要让可移植核心直接引用它，否则渲染层构建会因为无法解析 Node 内置模块而失败。

下面的依赖图概括了这一约束：

```mermaid
graph TB
    subgraph "检查边界"
        TS["shared/tsconfig.json<br/>lib ES2025，types 为空"]
        RT["runtime.d.ts<br/>可移植全局声明"]
    end
    subgraph "允许的核心代码"
        PURE["纯类型 / 常量 / 纯函数<br/>locale、storage、platform、brand"]
    end
    subgraph "被排除的 Node 专用模块"
        NODE["log 目录、socket-port、node-runtime、antigravity-config-link"]
    end
    subgraph "各进程各自的类型环境"
        DOMENV["渲染层：DOM 类型"]
        NODEENV["主进程与宿主：Node 类型"]
    end
    TS --> RT
    TS --> PURE
    TS -. "exclude" .-> NODE
    DOMENV --> PURE
    NODEENV --> PURE
    NODEENV --> NODE
```

**图表来源**
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [runtime.d.ts:1-20](file://src/shared/runtime.d.ts#L1-L20)
- [package.json:1-19](file://src/shared/package.json#L1-L19)

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [runtime.d.ts:1-20](file://src/shared/runtime.d.ts#L1-L20)

### 质量规则

#### 与源码 1:1 的测试文件

shared 目录采用"一个源码文件对应一个同名测试文件"的组织方式，例如：

- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts) 与 [ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)（A 股股票档案相关的纯逻辑与校验）。
- [thread.ts](file://src/shared/thread.ts) 与 [thread.test.ts](file://src/shared/thread.test.ts)（会话线程模型）。
- [redact.ts](file://src/shared/log/redact.ts) 与 [redact.test.ts](file://src/shared/log/redact.test.ts)（逐条覆盖各类秘密形状与主目录边界）。
- [requests.ts](file://src/shared/log/requests.ts) 与 [requests.test.ts](file://src/shared/log/requests.test.ts)（请求摘要规则）。

这种一一对应让"改了实现却没改测试"和"测试覆盖不到新分支"都很容易被发现。测试文件被 `tsconfig.json` 排除在独立类型检查之外（`**/*.test.ts`），由仓库根目录的 vitest 配置统一运行。

#### 纯函数优先，避免副作用

shared 中大量模块是"输入 → 输出"的纯函数：语言匹配、摘要生成、平台名格式化、字标几何、脱敏器构造等，都可以在没有文件系统、没有网络、没有全局状态的前提下测试。需要进程级状态的模块（日志、检查器）被单独隔离，并且把状态收敛在模块内部，同时暴露 `setLogRedactorForTests` 这类测试钩子，让测试可以固定主目录而不触碰真实环境。编写新代码时，应优先把可计算部分抽成纯函数，把 IO 留给调用方。

#### 契约变更必须同步三处

shared 是"契约包"，任何对导出类型、常量取值、函数签名的改动都属于契约变更。变更时必须同时更新：

1. **实现**：对应的 `.ts` 源文件。
2. **类型声明**：影响文案的改动要同步 [i18next.d.ts](file://src/shared/i18next.d.ts)；影响可移植全局对象的使用要同步 [runtime.d.ts](file://src/shared/runtime.d.ts)；新增命名空间还要同步各进程的加载列表。
3. **测试**：与源码 1:1 的测试文件，以及跨语言键一致性断言（参考 [browser.test.ts](file://src/shared/browser.test.ts) 的做法）。

忽略任何一处，都会导致"类型通过但运行时缺键""实现正确但其他进程拿到旧契约"这类难以定位的问题。

**章节来源**
- [ashare-stocks.ts](file://src/shared/ashare-stocks.ts)
- [ashare-stocks.test.ts](file://src/shared/ashare-stocks.test.ts)
- [thread.ts](file://src/shared/thread.ts)
- [thread.test.ts](file://src/shared/thread.test.ts)
- [redact.test.ts:1-95](file://src/shared/log/redact.test.ts#L1-L95)
- [requests.test.ts](file://src/shared/log/requests.test.ts)
- [browser.test.ts:650-680](file://src/shared/browser.test.ts#L650-L680)
- [tsconfig.json:26-35](file://src/shared/tsconfig.json#L26-L35)

## 依赖分析

shared 的依赖关系可以分成三层：语言与常量层、日志层、进程消费层。语言层内部只有 `locale.ts → i18next.d.ts → 两份语言包` 这条单向链；日志层内部是 `requests.ts → process-log.ts → redact.ts / rotating-file.ts`；`debug-inspector.ts` 依赖 `process-log.ts` 与调试状态类型。消费层中，渲染层只依赖语言层与常量层，宿主与主进程才依赖日志层。

```mermaid
graph LR
    REQ["requests.ts"] --> PLOG["process-log.ts"]
    PLOG --> RED["redact.ts"]
    PLOG --> ROT["rotating-file.ts"]
    DBG["debug-inspector.ts"] --> PLOG
    PLOG --> I18N["locale.ts（仅类型与常量）"]
    HOSTS["hosts-text.ts"] --> I18N
    HOSTS --> CAT["locales/hosts.json"]
    RENDER["renderer i18n"] --> I18N
    RENDER --> CATS["渲染层打包的语言包"]
    MAIN["main i18n"] --> I18N
    AH["agent-host i18n"] --> I18N
    CATALOG["settings-catalog.ts"] --> I18N
```

**图表来源**
- [requests.ts:1-10](file://src/shared/log/requests.ts#L1-L10)
- [process-log.ts:1-10](file://src/shared/log/process-log.ts#L1-L10)
- [debug-inspector.ts:1-10](file://src/shared/log/debug-inspector.ts#L1-L10)
- [hosts-text.ts:1-20](file://src/shared/hosts-text.ts#L1-L20)
- [settings-catalog.ts:1-15](file://src/shared/settings-catalog.ts#L1-L15)

这种形状带来两个值得注意的性质：

- **无环**：语言层不反过来依赖日志层或任何进程代码，日志层不依赖渲染层，因此不会出现循环依赖。
- **耦合有界**：日志层只在 Node 环境中被加载，渲染层即使通过 `@shared/*` 导入同一目录下的其他文件，也不会把 `node:fs`、`node:path` 带进浏览器产物——前提是遵守上一节的导入纪律。

**章节来源**
- [package.json:1-19](file://src/shared/package.json#L1-L19)
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [README.md](file://README.md)

## 性能考量

本页涉及的模块在性能上主要有以下权衡，均属于通用工程判断：

- **语言包全量打包**：两种语言合并后体积很小，按需加载反而会推迟首屏渲染，因此渲染层选择一次性打包。代价是语言包增大时会直接进入首屏体积，新增命名空间时应控制其大小。
- **日志缓冲与批量写**：500 ms / 64 KB 的缓冲显著减少了系统调用次数，代价是崩溃时最多丢失一个缓冲窗口的日志；退出与未捕获异常路径使用同步刷盘来弥补。
- **限流保护**：每来源每分钟 600 行，防止某个异常循环把一个进程的日志写爆；被丢弃的行数会在下一分钟汇总，信息不会完全丢失。
- **脱敏成本与秘密数量成正比**：每条"字面值"秘密都会让每行日志多一次全文字符串扫描，因此集合上限为 256 条并淘汰最旧项。正则规则数量固定，成本与文本长度线性相关。
- **目录清理按需触发**：清理只在轮转后或启动时执行，且只遍历日志文件，不扫描整个用户目录。

## 常见问题排查

### 只改了一个语言包的键，界面出现了英文

**现象**：中文界面中某处显示英文文案，或新增文案在中文下完全不出现。

**原因**：`i18nOptions` 把 `fallbackLng` 设为 `en`，而 `i18next.d.ts` 的类型来源也是英文语言包。因此中文缺键时既不会报类型错误，也不会在运行时抛错，只会静默回退英文。若只新增了中文键而英文缺失，则该键在 `t()` 的类型层面根本不存在。

**处理**：
1. 对照英文与中文语言包，确认嵌套路径与占位符名称完全一致。
2. 按 [browser.test.ts](file://src/shared/browser.test.ts) 的方式补一条键集合比较测试（对 `Object.keys` 排序后比较，并比较插值占位符）。
3. 若新键属于新命名空间，检查 [i18next.d.ts](file://src/shared/i18next.d.ts) 与各进程的命名空间加载列表是否都已登记。

**章节来源**
- [locale.ts:45-59](file://src/shared/locale.ts#L45-L59)
- [i18next.d.ts:1-76](file://src/shared/i18next.d.ts#L1-L76)
- [browser.test.ts:650-680](file://src/shared/browser.test.ts#L650-L680)

### 日志里出现了密钥或用户名

**现象**：分享出去的日志或诊断包中仍能看到令牌、密码或完整的主目录路径。

**可能原因与处理**：
1. **秘密形状未被覆盖**：例如某个服务使用了新的令牌前缀。应在 [redact.ts](file://src/shared/log/redact.ts) 增加对应规则，并在 [redact.test.ts](file://src/shared/log/redact.test.ts) 补用例，确认遮蔽后文本仍可解析。
2. **秘密太短**：按字面值遮蔽只处理长度不小于 8 的值，过短的值会保留原样。应确认该值是否真的需要按字面值处理，或改为由命名密钥规则覆盖。
3. **秘密未登记**：进程自己持有的令牌需要通过 `addLogSecret` 登记，才会被按字面值遮蔽；移除后应调用 `removeLogSecret`。
4. **主目录变体未覆盖**：路径可能以 JSON 转义或百分号编码形式出现，`homePatterns` 已覆盖三种形态并做整段边界匹配；若仍泄露，检查传入 `createRedactor` 的 `home` 是否正确（`process-log.ts` 用系统主目录初始化）。
5. **绕过了统一入口**：只有经过 `serialize` / `redactLogText` 的文本才会被脱敏；任何自行写文件的路径都不在保护范围内。

**章节来源**
- [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103)
- [redact.test.ts:1-95](file://src/shared/log/redact.test.ts#L1-L95)
- [process-log.ts:140-240](file://src/shared/log/process-log.ts#L140-L240)

### 在 shared 引入 `node:fs` 导致渲染层构建失败

**现象**：主进程与宿主一切正常，但渲染层构建或类型检查报错，提示无法解析 Node 内置模块，或提示 `document`/`window` 不存在。

**原因**：渲染层通过 `@shared/*` 别名导入 shared 文件，打包器会把被导入文件及其依赖图一起打进浏览器产物。一旦可移植核心中出现 `node:fs`、`node:path`、`node:os` 或 DOM 专属全局，就会破坏其中一侧的运行环境。shared 自身的独立类型检查使用 `lib: ["ES2025"]`、`types: []`，只认可 [runtime.d.ts](file://src/shared/runtime.d.ts) 中声明的可移植全局，因此 `document` 这类符号在 shared 内部也无法通过检查。

**处理**：
1. 把 Node 相关实现移动到已被 `tsconfig.json` 排除的 Node 专用模块（如 `log/**`），只在拥有 Node 运行时的进程中导入。
2. 在可移植核心中只保留纯类型与纯函数，通过类型声明把能力"借"给其他进程。
3. 检查新增导出是否把重量级依赖带进了共享入口文件；必要时拆分文件，让渲染层只导入它真正需要的部分。
4. 若 DOM 相关能力确有必要，应放在渲染层自己的模块中，而不是放进 shared。

**章节来源**
- [tsconfig.json:1-35](file://src/shared/tsconfig.json#L1-L35)
- [runtime.d.ts:1-8](file://src/shared/runtime.d.ts#L1-L8)
- [package.json:1-19](file://src/shared/package.json#L1-L19)

## 结论

shared 包的三个主题其实指向同一条设计原则：**共享代码必须对每个消费方都安全**。

- 语言包以英文为类型与回退基准，以 32 个命名空间按页面拆分，通过 `i18next.d.ts` 获得编译期键检查；中文完整性由"两个语言包同时修改 + 键一致性测试"来保证，而不是靠类型系统。
- 日志链路把脱敏放在唯一的序列化入口，密钥形状、命名密钥、URL 密码、主目录三类风险在同一处收口；请求记录只保留 id、计数与开关，用户文本永远不落盘；轮转与清理保证日志不会无限增长。
- 运行时约束由 `tsconfig.json` 的 `lib`/`types`/`exclude` 与 `runtime.d.ts` 共同强制：可移植核心不碰 Node 与 DOM，Node 能力被隔离在专用子目录中，新增导出优先选择类型与纯函数。

遵守这些约束，shared 才能继续作为主进程、桥接层、代理宿主、插件宿主、渲染层与 `tools` 之间的稳定契约，而不是一个随时可能把某个进程拖垮的依赖黑洞。

## 附录

### 附录一：关键常量速查

| 常量 | 位置 | 值 | 说明 |
| --- | --- | --- | --- |
| `REDACTED` | [redact.ts](file://src/shared/log/redact.ts) | `<redacted>` | 遮蔽替换文本 |
| `MIN_SECRET_LENGTH` | [redact.ts](file://src/shared/log/redact.ts) | 8 | 按字面值遮蔽的最短长度 |
| `MAX_SECRETS` | [process-log.ts](file://src/shared/log/process-log.ts) | 256 | 登记秘密的上限 |
| `SLOW_ANSWER_MS` | [requests.ts](file://src/shared/log/requests.ts) | 250 | 慢回答阈值（毫秒） |
| `LARGE_ANSWER_BYTES` | [requests.ts](file://src/shared/log/requests.ts) | 64 KB | 大回答阈值 |
| `MAX_ID_CHARS` | [requests.ts](file://src/shared/log/requests.ts) | 128 | 可原样记录的 id 长度上限 |
| `MAX_LISTED_IDS` | [requests.ts](file://src/shared/log/requests.ts) | 20 | id 数组最多列出数量 |
| `REQUEST_REPEAT_MS` | [requests.ts](file://src/shared/log/requests.ts) | 10 秒 | 重复请求计数写出间隔 |
| `FLUSH_DELAY_MS` | [rotating-file.ts](file://src/shared/log/rotating-file.ts) | 500 | 缓冲落盘延迟（毫秒） |
| `FLUSH_BYTES` | [rotating-file.ts](file://src/shared/log/rotating-file.ts) | 64 KB | 立即落盘的缓冲阈值 |
| `RETRY_MS` | [rotating-file.ts](file://src/shared/log/rotating-file.ts) | 30 秒 | 写入失败后的重试间隔 |
| `MAX_HELD_BYTES` | [rotating-file.ts](file://src/shared/log/rotating-file.ts) | 1 MB | 失败期间最多保留的缓冲 |
| `INSPECT_ENV` | [debug-inspector.ts](file://src/shared/log/debug-inspector.ts) | `KETTU_INSPECT` | 要求宿主打开检查器的环境变量 |
| `KETTU_HOME_FOLDER` | [storage.ts](file://src/shared/storage.ts) | `.kettu` | 与主目录组合为 `~/.kettu` |
| `AGENTS_FOLDER` | [storage.ts](file://src/shared/storage.ts) | `agents` | 代理内容目录名 |
| `HARNESSES_FOLDER` | [storage.ts](file://src/shared/storage.ts) | `harnesses` | Harness 内容目录名 |

### 附录二：新增文案键自检清单

- [ ] 已选定既有命名空间（A 股文案进入 `composer` 或 `session`）。
- [ ] 英文与中文语言包已同时添加同一个键，路径一致。
- [ ] 插值占位符名称在两种语言中一致，文案为完整句子。
- [ ] 若为新命名空间，已更新 `i18next.d.ts` 并登记到对应进程的加载列表。
- [ ] 组件通过 `useTranslation()` 与 `t()` 取值，没有硬编码用户可见文案。
- [ ] shared 的 `typecheck` 通过。
- [ ] 键一致性测试通过（参考 `browser.test.ts` 的比较方式）。
- [ ] 没有在渲染层直接导入 `@shared/locales/` 下的 JSON。

**章节来源**
- [redact.ts:1-103](file://src/shared/log/redact.ts#L1-L103)
- [process-log.ts:1-40](file://src/shared/log/process-log.ts#L1-L40)
- [requests.ts:1-40](file://src/shared/log/requests.ts#L1-L40)
- [rotating-file.ts:1-20](file://src/shared/log/rotating-file.ts#L1-L20)
- [debug-inspector.ts:1-20](file://src/shared/log/debug-inspector.ts#L1-L20)
- [storage.ts:1-6](file://src/shared/storage.ts#L1-L6)