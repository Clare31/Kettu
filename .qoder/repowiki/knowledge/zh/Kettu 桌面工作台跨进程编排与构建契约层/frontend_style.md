## 整体方案

渲染进程的视觉样式建立在 **Tailwind CSS v4**（CSS-first，无 `tailwind.config.*`）之上，搭配 **shadcn/ui `base-nova` 风格（基于 `@base-ui/react`，非 Radix）**、Hugeicons 图标、`tw-animate-css` 动画工具以及 `streamdown` 的 Tailwind 样式。字体通过 `@fontsource-variable/*`（Inter、Source Serif 4、JetBrains Mono、Manrope）本地引入。组件注册表与别名在根级 `components.json` 中声明，Tailwind 入口指向 `src/renderer/src/styles/globals.css`，并启用了 `cssVariables: true`。

`AGENTS.md` 的 UI 约定表将职责划分写为：组件与视觉风格用 shadcn/ui `base-nova`，AI/Agent/团队视图用 `components/affect` 内的 affectUI，图标用 Hugeicons 免费图标（1.9 描边）。

## 核心文件

- `src/renderer/src/styles/tokens.css`：全仓库所有颜色、线条与阴影颜色的唯一来源。按 `:root / [data-theme='light']`、`@media (prefers-color-scheme: dark)` 下的 `:root:not([data-theme='light'])`、`[data-theme='dark']` 分组；并在 `:root[data-installed-theme]` 块中把 `--thread-*`、`--shell-*`、`--composer-*`、`--segment-*` 等派生角色重新指向主题的基础令牌。文件末尾的 `:root, [data-theme]` 块将 shadcn/ui 变量名（`--background`、`--foreground`、`--card` 等）映射到 Kettu 自身调色板。
- `src/renderer/src/styles/theme.css`：`@theme inline` 把令牌映射为 Tailwind 工具类名（如 `--font-sans: var(--ui-face)`、`--background-color-app: var(--bg-app)`、`--color-danger: var(--danger)`、`--color-sidebar-*`、`--color-chart-1..5` 等）；同时定义 `@custom-variant dark`、`phone`、`no-hover`、`motion-reduce`、`motion-safe`，并用 `@font-face` 为中文内嵌 `Platform Chinese` 字体族（按 300–449 / 450–549 / 550–700 分档取 PingFang SC / Microsoft YaHei / Noto Sans CJK）。
- `src/renderer/src/styles/globals.css`：Tailwind v4 入口，`@import` 各共享样式表（tokens、affect、session、control、composer-tray、providers、genui、decision、sync-settings、theme 及 `features/ashare/ashare.css`），声明 `@source` 扫描 `streamdown` 与 `@streamdown/code`，并以 `@source not` 排除 `features/tray`（菜单栏面板拥有独立样式表）。`@layer base` 中设置桌面应用基础行为：仅内容可选择文本（`body` 为 `user-select: none`，输入框/`[data-selectable]`/`[contenteditable]` 例外）、键盘焦点环 `:focus-visible`、`::selection`/`::highlight(...)` 匹配语义令牌、自定义 `textarea` 缩放柄、滚动条主题色等；并定义 `app-region-drag` / `app-region-no-drag` 工具类与 `checkerboard` 等自定义 `@utility`。
- `src/renderer/src/styles/affect.css`：把 affectUI 组件根类上的颜色变量（`--ui-btnc-solid` 等）重定向到主题令牌，并用双类选择器压过组件自注入样式；在 `data-reduce-motion='always'` 下显式关闭其动画/过渡。
- `src/renderer/src/styles/phone.css`：仅在 web 构建加载的手机布局表（`max-width: 719px`），用 `:root` 前缀规则压过第三方样式表。
- `src/shared/themes.ts`、`src/renderer/src/lib/theme-style.ts`、`src/renderer/src/features/settings/theme-colors.ts`：已安装主题系统。主题只能持有 `THEME_TOKENS` 白名单内的令牌；`themeCss()` 为每个模式生成 `html:root[data-theme='<mode>']` 规则并校验颜色可解析，字体角色以 `data-font-*` 属性写入 `<html>`，`data-installed-theme` 属性触发 `tokens.css`/`affect.css` 的令牌接管。
- `src/renderer/src/lib/utils.ts`：`cn` 由 `cn/engine` 的 `createCn` 与由 `@theme` 编译出的表 `cn-tables` 组成。
- `tools/lint/color-literals.mjs`、`css-colors.mjs`、`css-vars.mjs`、`contrast.mjs`、`eslint-plugin.mjs`：样式硬约束的执行工具。

## 架构与约定

**令牌分层**：基础调色板令牌（`--bg-*`、`--text-*`、`--border-*`、`--control-*`、`--tray-*`、`--thread-*` 等）定义在 `tokens.css` 的亮/暗块中；派生角色通过 `color-mix(in srgb, …)` 和 `light-dark(…)` 引用基础令牌；`theme.css` 的 `@theme inline` 再把它们挂到 Tailwind 工具类前缀下。安装主题只需覆盖白名单内的基础令牌，派生角色自动跟随。

**组件与样式组织**：shadcn/ui 组件位于 `src/renderer/src/components/ui`（由 shadcn CLI 管理），affectUI 组件位于 `src/renderer/src/components/affect`；各功能域在自身目录内放置同名 CSS（如 `features/artifacts/*.css`、`features/bots/bot-*.css`、`features/marketplace/*.css`），由 `globals.css` 或对应入口引入。

**模式与变体**：主题模式通过 `data-theme='light'|'dark'` 属性驱动（可作用于任意子树，如设置页的主题预览），`prefers-color-scheme: dark` 仅在未设置 `data-theme=light` 时生效；`motion-reduce`/`motion-safe` 同时响应操作系统 `prefers-reduced-motion` 与应用内 `data-reduce-motion='always'`；`phone` 变体限定在 `:root[data-client='web']` 且 `max-width: 719px`，以保留窄桌面窗口的桌面布局。

**响应式与桌面平台特性**：桌面窗口隐藏 macOS 标题栏，顶部标题区使用 `app-region-drag`，交互元素使用 `app-region-no-drag`；打开浮层时 `:root[data-overlay-open]` 会挂起拖拽区域。`--bg-desk`（同 `--bg-sidebar`）作为不透明窗口底色，其上叠加面板卡片。

## 已强制或文档化的规则

- **颜色只能写在令牌文件**：`AGENTS.md` 明确写出“色彩、圆角、尺寸与时长取自 `tokens.css` 和 `globals.css` 的主题令牌；不允许原始颜色或魔法数，`pnpm lint` 会拒绝令牌文件之外的颜色字面量”。执行来源：`eslint.config.mjs` 为 `src/renderer/**/*.{ts,tsx}`（排除测试）启用 `kettu/no-color-literals: 'error'`；`pnpm lint` 依次运行 `eslint --cache .`、`tools/lint/css-colors.mjs`（扫描 CSS/HTML/SVG，品牌 SVG 在显式白名单中豁免）、`tools/lint/css-vars.mjs`、`tools/lint/contrast.mjs`。`tokens.css` 文件头注释也声明它是唯一可持有颜色字面量的文件。
- **暗色块必须一致并满足对比度**：`tokens.css` 注释与 `tools/lint/contrast.mjs` 规定 `@media (prefers-color-scheme: dark)` 块与 `[data-theme='dark']` 块必须保持相同，且前景/背景令牌对须达到 WCAG 2.x AA 对比度（文本 4.5:1，控件填充 3:1，禁用控件豁免），检查对定义在 `src/shared/contrast-pairs.json`，应用在检查已安装主题时复用同一对组。
- **CSS 自定义属性引用不得指向未定义且无回退值的变量**：`tools/lint/css-vars.mjs` 扫描渲染器 `.css/.ts/.tsx` 中的 `var(--x)` 与 Tailwind v4 简写 `bg-(--x)`，排除运行时注入的框架变量（`--tw-`、`--radix-`、`--anchor-width` 等白名单），违规以退出码 1 结束。
- **窗口底色与令牌同步**：`AGENTS.md` 记载主进程 `BACKGROUND_COLOR`（`src/main/window.ts`）必须与 `tokens.css` 的 `--bg-sidebar` 在各平台保持一致，以免加载或切换主题时闪烁。
- **组件与 UI 文档约定**：`AGENTS.md` 要求为每个状态设计样式（加载 `Skeleton`、空态 `Empty`、错误及 hover/focus/active/disabled），并在亮/暗主题及不同窗口尺寸下检查界面；微交互用 CSS，Motion 负责弹簧、布局、退出与手势；动效须尊重 reduce-motion；shadcn/ui 基于 Base UI，使用 `render` 属性而非 `asChild`（例如用 `buttonVariants()` 而非 `render={<a />}`）；主题 CSS 由 `theme-style.ts` 仅写入通过颜色校验的白名单令牌，防止注入额外声明。