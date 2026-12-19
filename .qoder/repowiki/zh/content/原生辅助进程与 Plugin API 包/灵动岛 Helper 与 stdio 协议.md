# 灵动岛 Helper 与 stdio 协议

<cite>
**本文引用的文件**
- [bridge.ts](file://src/main/island/bridge.ts)
- [helper.ts](file://src/main/island/helper.ts)
- [protocol.ts](file://src/main/island/protocol.ts)
- [view.ts](file://src/main/island/view.ts)
- [host-feed.ts](file://src/main/island/host-feed.ts)
- [notices.ts](file://src/main/island/notices.ts)
- [windows.ts](file://src/main/island/windows.ts)
- [README.md](file://native/island/README.md)
- [generate.mjs](file://native/island/generate.mjs)
- [rasterize.mjs](file://native/island/rasterize.mjs)
- [main.swift](file://native/island/Sources/main.swift)
- [Protocol.swift](file://native/island/Sources/Protocol.swift)
- [Channel.swift](file://native/island/Sources/Channel.swift)
- [Store.swift](file://native/island/Sources/Store.swift)
- [Model.swift](file://native/island/Sources/Model.swift)
- [Panel.swift](file://native/island/Sources/Panel.swift)
- [Views.swift](file://native/island/Sources/Views.swift)
- [Theme.swift](file://native/island/Sources/Theme.swift)
- [Signals.swift](file://native/island/Sources/Signals.swift)
</cite>

## 目录

1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [排查指南](#排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言

灵动岛（Notch Island）是 Kettu 在 macOS 刘海区域与菜单栏附近呈现会话状态的原生界面。它由两部分组成：TypeScript 侧的主进程桥接器 `IslandBridge`，以及一个极简的 Swift 原生 helper 进程。二者只通过标准输入与标准输出上的 JSON Lines 通信。

这一设计把全部“内容生产”留在主进程：每一行文字、每一枚图标、每一个按钮、每一份本地化文案，都由主进程根据各宿主上报的会话、审批、额度与任务状态构建后下发。Swift helper 只保存收到的视图、绘制面板、接收键盘与鼠标动作，并把用户的选择原样回传。helper 不读文件、不开套接字、不联网、不请求系统权限；它的输入流结束时进程即退出。主进程对 helper 回传的每一条动作都要与“自己曾发送过的内容”核对，核对通过才会触达宿主。

灵动岛只呈现会话、审批与套餐额度等运行时状态，不读取工作区根目录中的股票档案、交易预案、研究论点或研究摘要等本地文件。应用内任何研究输出均不构成投资建议。

**章节来源**
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [bridge.ts:1-8](file://src/main/island/bridge.ts#L1-L8)
- [view.ts:1-6](file://src/main/island/view.ts#L1-L6)
- [helper.ts:1-7](file://src/main/island/helper.ts#L1-L7)

## 项目结构

本主题涉及两组源码：主进程的 `src/main/island/` 与原生侧的 `native/island/`。

```mermaid
graph TB
    subgraph MainSide["src/main/island"]
        Bridge["bridge.ts<br/>IslandBridge 生命周期与动作核对"]
        HelperLauncher["helper.ts<br/>spawnIslandHelper 启动器"]
        Protocol["protocol.ts<br/>协议类型、解析、行读取"]
        View["view.ts<br/>buildView / diffView"]
        Feed["host-feed.ts<br/>HostFeed 与允许的宿主方法"]
        Notices["notices.ts<br/>更新与额度提示"]
        Windows["windows.ts<br/>套餐额度窗口文案"]
    end
    subgraph NativeSide["native/island"]
        Gen["generate.mjs<br/>从渲染层组件生成 Swift 源码"]
        Raster["rasterize.mjs<br/>Chromium 渲染 PNG"]
        Readme["README.md<br/>构建与调试说明"]
        Sources["Sources/<br/>main / Protocol / Channel / Store / Model / Panel / Views / Theme / Signals"]
    end
    Protocol --> Bridge
    View --> Bridge
    Feed --> View
    Notices --> View
    Windows --> View
    HelperLauncher --> Bridge
    Gen --> Sources
    Raster --> Readme
```

**图表来源**
- [bridge.ts:1-8](file://src/main/island/bridge.ts#L1-L8)
- [helper.ts:1-25](file://src/main/island/helper.ts#L1-L25)
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [view.ts:1-30](file://src/main/island/view.ts#L1-L30)
- [host-feed.ts:1-45](file://src/main/island/host-feed.ts#L1-L45)
- [notices.ts:1-20](file://src/main/island/notices.ts#L1-L20)
- [windows.ts:1-10](file://src/main/island/windows.ts#L1-L10)

**章节来源**
- [bridge.ts:1-55](file://src/main/island/bridge.ts#L1-L55)
- [helper.ts:1-79](file://src/main/island/helper.ts#L1-L79)
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [view.ts:30-60](file://src/main/island/view.ts#L30-L60)
- [host-feed.ts:1-45](file://src/main/island/host-feed.ts#L1-L45)
- [notices.ts:1-20](file://src/main/island/notices.ts#L1-L20)
- [windows.ts:1-38](file://src/main/island/windows.ts#L1-L38)
- [README.md](file://native/island/README.md)

## 核心组件

### IslandBridge

`IslandBridge` 是灵动岛的主进程控制器，承担六类职责：

1. **启用判定**：只有“设置中的灵动岛开关已开启”且“首个窗口已显示”两个条件同时成立时才启动 helper。
2. **进程生命周期**：启动、握手、崩溃重启、失败降级、退出与强杀。
3. **视图生产**：把各宿主的 `HostState` 交给 `buildView`，再用 `diffView` 计算增量。
4. **消息收发**：写 `hello` / `view` / `change` / `pop` / `answered` / `strings` / `appearance` / `style` / `quit`，读 `ready` / `answer` / `open` / `openRequest` / `notice` / `newSession` / `expanded` / `resync`。
5. **动作核对**：每个 `open`、`openRequest`、`notice`、`answer` 都必须对应到曾经下发的行、请求或提示，否则只记日志并拒绝。
6. **通知抑制**：灵动岛处于运行态时，它已经展示过的通知类型不再走系统通知，避免重复打扰。

**章节来源**
- [bridge.ts:1-150](file://src/main/island/bridge.ts#L1-L150)
- [bridge.ts:150-250](file://src/main/island/bridge.ts#L150-L250)
- [bridge.ts:800-846](file://src/main/island/bridge.ts#L800-L846)

### 启动器 spawnIslandHelper

启动器遵循“受管二进制优先”的原则：

- 非 macOS 平台直接返回 `null`。
- 若调用方注入 `resolveBinary`（由 Tier 3 客户端原生插件宿主 `ClientNativePluginHost` 提供），则严格以其返回值为准；插件已卸载或未安装时返回 `null`，绝不回退到随包旧文件。
- 未注入解析器时，才使用随包或本地开发产物路径：打包态为 `resources/helpers/kettu-island`，开发态为 `out/helpers/kettu-island`。
- 启动前检查可执行权限（`X_OK`）。
- 以三个管道启动：`stdin`、`stdout`、`stderr`；环境变量经过最小净化，只允许在非打包构建中透传 `KETTU_ISLAND_DEBUG`。
- helper 退出后其标准输入会关闭，主进程对写入错误只做忽略，避免未捕获异常。

**章节来源**
- [helper.ts:1-79](file://src/main/island/helper.ts#L1-L79)

### 协议层 protocol.ts

协议层定义消息类型、字段约束、解析器与行读取器：

- `ISLAND_PROTOCOL = 4`：任一侧消息结构变化时必须同步提升。
- `MAX_LINE_BYTES = 1 MiB`：单行 UTF-8 字节上限，不含换行符。
- `MAX_ID_CHARS = 2_048`、`MAX_VERSION_CHARS = 64`：标识与版本号的长度上限。
- `parseIslandLineResult`：解析并校验 helper 发来的消息，返回可供人阅读的拒绝原因；畸形 `answer` 若携带可用 `id`，会一并返回该 `id`，以便主进程释放 helper 端被锁住的按钮。
- `islandLine`：把主进程消息序列化为一行；超限时返回 `null`，由调用方记录错误并跳过。
- `LineReader`：按换行切分、限制单行大小、校验 UTF-8，并在遇到超长行时整行丢弃。

**章节来源**
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [protocol.ts:216-305](file://src/main/island/protocol.ts#L216-L305)
- [protocol.ts:307-391](file://src/main/island/protocol.ts#L307-L391)

### 视图层 view.ts、notices.ts、windows.ts

- `buildView` 把多个 `HostState` 汇总成 `IslandView`，并额外产出四张映射表：行键到会话、请求键到宿主调用、请求键到所属目标、提示键到点击动作。
- `diffView` 比较前后两个视图，生成 `change` 消息所需的增量与顺序字段；完全相同则返回 `null`。
- `notices.ts` 生成“Kettu 更新、Agent 更新、套餐额度”三类提示。
- `windows.ts` 负责把套餐额度窗口（如五小时窗口、周窗口、模型分组窗口）翻译为当前界面语言的文案。

**章节来源**
- [view.ts:1-30](file://src/main/island/view.ts#L1-L30)
- [view.ts:700-840](file://src/main/island/view.ts#L700-L840)
- [notices.ts:1-120](file://src/main/island/notices.ts#L1-L120)
- [windows.ts:1-38](file://src/main/island/windows.ts#L1-L38)

### HostFeed

`HostFeed` 是主进程对单个宿主的只读订阅面。它只调用白名单中的宿主方法，不读取线程分页，也从不声明某个会话位于前台，因此它的读取行为不会把会话标记为已读。

**章节来源**
- [host-feed.ts:1-45](file://src/main/island/host-feed.ts#L1-L45)
- [host-feed.ts:120-297](file://src/main/island/host-feed.ts#L120-L297)

## 架构概览

```mermaid
graph TB
    subgraph MainProcess["主进程"]
        Settings["设置：通知 › 灵动岛"]
        Bridge["IslandBridge"]
        Feed["HostFeed（每个宿主一个）"]
        View["buildView / diffView"]
        Notices["buildNotices / limitLabel"]
        Sent["sent：最近一次下发的完整视图"]
    end
    subgraph AgentHosts["Agent Host"]
        LocalHost["本机会话、审批、任务、Bot"]
        OtherHost["其他宿主"]
    end
    subgraph SwiftHelper["Swift Helper（Tier 3 原生插件）"]
        Channel["Channel：stdio JSON Lines"]
        Store["Store：保存视图"]
        Panel["Panel / Views：绘制与交互"]
        Signals["Signals：键盘与鼠标动作"]
    end
    Settings --> Bridge
    LocalHost --> Feed
    OtherHost --> Feed
    Feed --> View
    Notices --> View
    View --> Bridge
    Bridge --> Sent
    Bridge -->|"hello / view / change / pop / answered / strings / appearance / style / quit"| Channel
    Channel -->|"ready / answer / open / openRequest / notice / newSession / expanded / resync"| Bridge
    Channel --> Store
    Store --> Panel
    Signals --> Channel
```

**图表来源**
- [bridge.ts:1-150](file://src/main/island/bridge.ts#L1-L150)
- [view.ts:1-30](file://src/main/island/view.ts#L1-L30)
- [host-feed.ts:1-45](file://src/main/island/host-feed.ts#L1-L45)
- [protocol.ts:155-215](file://src/main/island/protocol.ts#L155-L215)
- [helper.ts:30-79](file://src/main/island/helper.ts#L30-L79)

架构的关键是“单向内容、单向动作、双向核对”：

- **内容单向**：主进程写，helper 读；helper 永远不自行拼装业务文案。
- **动作单向**：helper 只回传用户做了什么，不回传任何业务数据。
- **双向核对**：主进程用 `sent` 快照核验 helper 的动作是否对应真实下发过的行、请求、选项与提示。

## 详细组件分析

### 运行时职责划分

#### 主进程负责“完整视图”

主进程构建 `IslandView` 的全部内容：

| 视图部分 | 生产者 | 内容 |
|---|---|---|
| `rows` | `buildRow` | 会话标题、项目名、Agent 标记、模型、分组、状态、当前行为一行文字、计划进度、子代理数量、额度限制、阶段、缓存信息 |
| `requests` | `buildRequest` | 请求类型、标题、若干行详情、是否为代码、可回答选项及其样式 |
| `notices` | `buildNotices` | Kettu 更新、Agent 更新、套餐额度提示，以及点击动作 |
| `summary` | `buildSummary` | 运行中、等待中、失败、今日会话数 |

连“拒绝”“仅允许一次”“始终允许”这类按钮文字也由主进程通过本地化字符串下发，helper 不做任何排序、计数或措辞。协议文件开头的注释直接说明了这一分工：主进程发送它构建的视图以及 helper 展示的每一个词；helper 只回传用户做了什么，主进程在行动前会与已发送内容核对。

**章节来源**
- [protocol.ts:1-3](file://src/main/island/protocol.ts#L1-L3)
- [view.ts:1-6](file://src/main/island/view.ts#L1-L6)
- [view.ts:540-700](file://src/main/island/view.ts#L540-L700)
- [notices.ts:1-8](file://src/main/island/notices.ts#L1-L8)

#### Helper 负责“保存、绘制、回传”

Swift 侧按职责分文件：

| 文件 | 职责 |
|---|---|
| `main.swift` | 进程入口，建立标准输入输出通道并进入事件循环 |
| `Protocol.swift` | 解析主进程下发的 JSON 行，序列化回传动作 |
| `Channel.swift` | 标准输入输出通道与逐行读写 |
| `Store.swift` | 保存当前视图（行、请求、提示、摘要）与上次序号 |
| `Model.swift` | 与协议对应的数据结构 |
| `Panel.swift` | 刘海/浮动面板的创建、定位、展开与收起 |
| `Views.swift` | 折叠态、静置态、生长态、展开态的绘制 |
| `Theme.swift` | 明暗外观与颜色 |
| `Signals.swift` | 键盘（Esc、方向键、Return、数字键）与鼠标动作 |

helper 的能力边界是刻意收紧的：

- 不读取任何文件，不打开套接字，不访问网络。
- 不请求系统权限（通知、辅助功能、屏幕录制等），因此不会触发任何授权弹窗。
- 只从标准输入读取、只向标准输出写动作、只向标准错误写日志。
- 标准输入结束时进程退出，主进程无需再发送终止信号即可回收。

**章节来源**
- [protocol.ts:1-3](file://src/main/island/protocol.ts#L1-L3)
- [helper.ts:42-79](file://src/main/island/helper.ts#L42-L79)
- [main.swift](file://native/island/Sources/main.swift)
- [Protocol.swift](file://native/island/Sources/Protocol.swift)
- [Channel.swift](file://native/island/Sources/Channel.swift)
- [Store.swift](file://native/island/Sources/Store.swift)
- [Model.swift](file://native/island/Sources/Model.swift)
- [Panel.swift](file://native/island/Sources/Panel.swift)
- [Views.swift](file://native/island/Sources/Views.swift)
- [Theme.swift](file://native/island/Sources/Theme.swift)
- [Signals.swift](file://native/island/Sources/Signals.swift)

#### 信任边界

主进程不信任 helper 的任何动作：

- `open` 的行键必须存在于 `sent.rows`，否则记录“打开了未发送的行”并拒绝。
- `openRequest` 的请求键必须存在于 `sent.owners`，否则拒绝。
- `notice` 的键必须存在于 `sent.notices` 或近期的 `popActions`，否则拒绝。
- `answer` 的请求键与选项键必须同时存在于 `sent.requests`，并且对应的宿主调用必须早已由主进程生成；helper 无法构造任意宿主方法或参数。
- 同一个请求正在回答时不会重复提交；同时在途的回答最多 16 个。

这意味着即使 helper 被替换或行为异常，它也只能在“主进程曾经允许的动作集合”内选择，无法越权调用宿主接口。

**章节来源**
- [bridge.ts:610-800](file://src/main/island/bridge.ts#L610-L800)
- [view.ts:90-140](file://src/main/island/view.ts#L90-L140)

### 生命周期

#### 状态机

```mermaid
stateDiagram-v2
    [*] --> Off
    Off --> Starting : "开关开启且首个窗口已显示"
    Starting --> Handshake : "spawn 成功"
    Starting --> Failed : "spawn 返回 null（missing）"
    Handshake --> Running : "ready 且协议版本一致"
    Handshake --> Failed : "协议版本不一致（protocol）"
    Handshake --> Starting : "崩溃后延迟 1 秒重启"
    Running --> Starting : "崩溃后延迟 1 秒重启"
    Running --> Off : "开关关闭或应用退出"
    Failed --> Off : "关闭开关后重新开启"
    Failed --> Starting : "重试"
```

**图表来源**
- [bridge.ts:150-250](file://src/main/island/bridge.ts#L150-L250)
- [bridge.ts:350-540](file://src/main/island/bridge.ts#L350-L540)

#### 启动条件

`apply()` 计算 `wanted = windowShown && deps.enabled()`：

- `windowShown` 只能由 `firstWindowShown()` 置为真，因此灵动岛不会拖慢应用启动。
- `deps.enabled()` 对应“设置 › 通知 › 灵动岛”开关。
- 条件不满足时调用 `stop()`；条件满足且当前为 `off` 时调用 `start()`。
- 若因连续崩溃处于 `failed`，用户把开关关掉再打开会清空崩溃记录并重新开始。

**章节来源**
- [bridge.ts:200-250](file://src/main/island/bridge.ts#L200-L250)
- [bridge.ts:350-390](file://src/main/island/bridge.ts#L350-L390)

#### 握手

1. 进入 `handshake` 阶段。
2. 启动 10 秒握手计时器（`READY_WAIT_MS`）。
3. 发送 `hello`：协议版本、应用版本、语言、字符串表、明暗模式、形态、卡住阈值。
4. helper 必须首先回复 `ready`。握手阶段收到其他消息只会被记录并忽略。
5. `ready.protocol` 与 `ISLAND_PROTOCOL` 不一致时，记录错误并以 `protocol` 原因进入 `failed`，helper 被杀死。
6. 一致则进入 `running`，连接本机宿主、加载会话，并发送第一份全量 `view`。
7. 10 秒内没有 `ready`，记录警告并杀死 helper；随后按崩溃路径处理。

**章节来源**
- [bridge.ts:389-445](file://src/main/island/bridge.ts#L389-L445)
- [bridge.ts:565-600](file://src/main/island/bridge.ts#L565-L600)
- [protocol.ts:155-175](file://src/main/island/protocol.ts#L155-L175)

#### 崩溃与重启

- 每次异常退出记录时间戳，只保留最近 60 秒内的记录。
- 60 秒内达到 3 次（`MAX_CRASHES`）则以 `crashed` 原因进入 `failed`，不再自动重启。
- 未达到上限时回到 `off`，延迟 1 秒（`RESTART_DELAY_MS`）重新执行 `apply()`。
- `spawn` 抛错、返回 `null`、二进制缺失、不可执行都走失败路径；其中二进制缺失记为 `missing`。
- 主进程主动停止时会把 helper 放入 `stopping`，其退出不算崩溃，并唤醒等待者。

失败原因会暴露在 `IslandState` 的 `failed.reason` 中（`crashed` / `protocol` / `missing`），设置页据此显示状态与“重试”。

**章节来源**
- [bridge.ts:36-45](file://src/main/island/bridge.ts#L36-L45)
- [bridge.ts:470-540](file://src/main/island/bridge.ts#L470-L540)
- [bridge.ts:230-270](file://src/main/island/bridge.ts#L230-L270)

#### 退出与强杀

- 应用退出时 `quit()` 清空 `windowShown` 并调用 `stop()`。
- `stop()` 先清理计时器、断开宿主连接，再向 helper 写 `quit`。
- 若 helper 在 1 秒（`QUIT_WAIT_MS`）内没有退出，主进程发送 `SIGKILL`。
- `stopAndWait()` 供 Tier 3 原生插件卸载或重启前调用，确保二进制文件不再被占用；它会等待受控停止流程结束。
- `waitUntilReady()` 供插件宿主验证“新二进制是否真的会说本版本协议”，超时同样为 10 秒。

**章节来源**
- [bridge.ts:280-330](file://src/main/island/bridge.ts#L280-L330)
- [bridge.ts:445-480](file://src/main/island/bridge.ts#L445-L480)
- [bridge.ts:340-365](file://src/main/island/bridge.ts#L340-L365)

#### 通知抑制

灵动岛运行时，它已经展示过的通知不再走系统通知：

- `showing()` 仅在 `running` 阶段为真。
- `shows(message)` 在运行态为真，但带 `taskId` 的工作流任务消息除外。
- 灵动岛关闭、启动失败或连续崩溃后，系统通知自动恢复兜底。
- 是否弹出还取决于该类型的通知开关（`deps.allowed`）、窗口是否聚焦，以及消息是否声明“前台已有该会话”。
- 计划额度类提醒单独处理：若能在已发送行中找到对应会话则挂在行上，否则以无行弹窗呈现，并附带额度百分比与点击动作。

**章节来源**
- [bridge.ts:190-215](file://src/main/island/bridge.ts#L190-L215)
- [bridge.ts:250-310](file://src/main/island/bridge.ts#L250-L310)

### stdio 协议规范

#### 传输格式

- 每个方向都是“一行一条消息”的 JSON Lines，编码为 UTF-8，换行符为分隔符。
- 单行最大 1 MiB（`MAX_LINE_BYTES`，不含换行）。
- 允许以 `\r\n` 结尾，读取时会去掉尾部 `\r`；空行被忽略。
- 非 UTF-8、非 JSON、非对象、未知类型、字段类型或长度不合法的行都被丢弃。

**章节来源**
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [protocol.ts:307-391](file://src/main/island/protocol.ts#L307-L391)

#### main → helper 消息

| 消息 | 发送时机 | 关键字段 | 说明 |
|---|---|---|---|
| `hello` | 进程启动后第一条 | `protocol`、`version`、`locale`、`strings`、`colorMode`、`style?`、`stuckAfterMs` | 握手与首屏语言、外观、形态、卡住阈值 |
| `view` | 握手完成、收到 `resync`、语言变化、宿主重连 | `seq` 以及完整 `rows`、`requests`、`notices`、`summary` | 全量替换 helper 保存的视图 |
| `change` | 视图有差异且 50 ms 合并窗口到期 | `seq`、`rows`、`removedRows`、`order?`、`requests`、`removedRequests`、`requestOrder?`、`notices?`、`summary?` | 增量更新 |
| `pop` | 会话结束、出错、需要审批、额度临近/触顶/重置、更新可用 | `row`、`kind`、`title`、`body`、`mark?`、`percent?`、`action?` | 驱动生长态弹出卡片 |
| `answered` | 回答成功、已在别处回答、回答失败 | `id`、`result`（`answered` / `elsewhere` / `failed`）、失败时 `message` | 解锁 helper 上等待中的按钮 |
| `strings` | 界面语言切换 | `locale`、`strings` | 只更新文案表 |
| `appearance` | 明暗模式切换 | `colorMode` | 只更新外观 |
| `style` | 灵动岛形态切换 | `style` | 协议 4 中的补充消息 |
| `quit` | 主进程主动停止 | 无 | 1 秒后仍存活则强杀 |

`pop.kind` 的取值包括：`permission`、`turn-ended`、`error`、`routine-ended`、`routine-paused`、`limit-near`、`limit-reached`、`limit-reset`、`update`、`update-manual`。计划额度的三个级别通过固定映射生成对应的 `limit-*` 类型。

示例：

```json
{"type":"hello","protocol":4,"version":"x.y.z","locale":"zh-CN","strings":{"request.answer.deny":"拒绝","request.answer.allowOnce":"仅允许一次","request.answer.allowAlways":"始终允许"},"colorMode":"dark","style":"auto","stuckAfterMs":300000}
```

```json
{"type":"view","seq":1,"rows":[],"requests":[],"notices":[],"summary":{"running":0,"waiting":0,"failed":0,"today":0}}
```

```json
{"type":"change","seq":2,"rows":[],"removedRows":["session-1"],"requests":[],"removedRequests":["session-1#entry-1"],"requestOrder":[],"summary":{"running":0,"waiting":0,"failed":0,"today":0}}
```

```json
{"type":"pop","row":"session-2","kind":"permission","title":"需要权限","body":"运行 pnpm test","mark":null,"percent":null,"action":null}
```

```json
{"type":"answered","id":"a1","result":"answered"}
```

```json
{"type":"answered","id":"a1","result":"failed","message":"该请求已不再等待"}
```

**章节来源**
- [protocol.ts:155-200](file://src/main/island/protocol.ts#L155-L200)
- [protocol.ts:20-155](file://src/main/island/protocol.ts#L20-L155)
- [bridge.ts:250-310](file://src/main/island/bridge.ts#L250-L310)
- [bridge.ts:389-415](file://src/main/island/bridge.ts#L389-L415)

#### helper → main 消息

| 消息 | 字段 | 语义 | 主进程核对 |
|---|---|---|---|
| `ready` | `protocol`、`version` | 握手应答 | 必须是握手阶段第一条；协议版本必须为 4 |
| `answer` | `id`、`request`、`option` | 用户点了某个请求的某个选项 | 请求键与选项键都必须在已发送请求的答案表中 |
| `open` | `row`（可为 `null`） | 点击某行；`null` 表示回到 Kettu 主界面 | 行键必须在已发送行中 |
| `openRequest` | `request` | 在 Kettu 中打开该请求所属会话、任务或审批概览 | 请求键必须在所属目标表中 |
| `notice` | `notice` | 点击提示按钮或弹窗动作 | 键必须在已发送提示或近期弹窗动作中 |
| `newSession` | 无 | 新建会话 | 直接打开新会话界面 |
| `expanded` | 无 | 展开态出现 | 触发一次套餐额度刷新（带节流） |
| `resync` | 无 | helper 检测到序号断裂，请求全量 | 立即发送新的 `view` |

示例：

```json
{"type":"ready","protocol":4,"version":"x.y.z"}
```

```json
{"type":"answer","id":"a7","request":"session-2#entry-3","option":"p1"}
```

```json
{"type":"open","row":"session-2"}
```

```json
{"type":"openRequest","request":"session-2#entry-3"}
```

```json
{"type":"notice","notice":"pop:4"}
```

**章节来源**
- [protocol.ts:200-305](file://src/main/island/protocol.ts#L200-L305)
- [bridge.ts:600-660](file://src/main/island/bridge.ts#L600-L660)

#### 字段校验与拒绝语义

- `ready.protocol` 必须是安全整数；`ready.version` 必须是不超过 64 字符的字符串。
- `answer.id`、`answer.request`、`answer.option` 必须是非空且不超过 2 048 字符的字符串。
- `open.row` 允许 `null` 或省略；其余消息的标识字段不允许为空。
- 未知类型会被拒绝，日志中只截断显示前 32 个字符，避免日志被异常输入撑大。
- 若一条畸形 `answer` 仍带有可用的 `id`，主进程会回一条 `answered` 且 `result` 为 `failed`，提示“该请求已不再等待”，从而释放 helper 上被锁住的按钮，避免界面卡死。
- 解析失败与超长行都计入“坏行”计数。

**章节来源**
- [protocol.ts:216-305](file://src/main/island/protocol.ts#L216-L305)
- [bridge.ts:535-570](file://src/main/island/bridge.ts#L535-L570)

#### 行读取与坏行策略

```mermaid
flowchart TD
    Start(["收到 stdout 数据块"]) --> Split["按 0x0A 切分"]
    Split --> HasNewline{"找到换行?"}
    HasNewline -->|"否"| Buffer["缓存剩余字节"]
    HasNewline -->|"是"| CheckSize{"累计超过 1 MiB?"}
    CheckSize -->|"是"| Drop["丢弃整行直到换行<br/>上报 too_long"]
    CheckSize -->|"否"| Decode["按 UTF-8 解码"]
    Decode --> Valid{"解码成功?"}
    Valid -->|"否"| BadUtf8["上报 not_utf8"]
    Valid -->|"是"| Blank{"去除空白后为空?"}
    Blank -->|"是"| Ignore["忽略"]
    Blank -->|"否"| Emit["交给消息解析"]
    Emit --> Parse{"解析通过?"}
    Parse -->|"否"| BadLine["坏行计数 +1"]
    Parse -->|"是"| Reset["坏行计数归零并处理"]
    BadLine --> Limit{"连续达到 5 条?"}
    Limit -->|"是"| Kill["杀死 helper 并重启"]
    Limit -->|"否"| Buffer
    Drop --> Buffer
    BadUtf8 --> BadLine
```

**图表来源**
- [protocol.ts:307-391](file://src/main/island/protocol.ts#L307-L391)
- [bridge.ts:521-565](file://src/main/island/bridge.ts#L521-L565)

坏行策略的要点：

- 单条超长行不会导致进程立即重启，而是整行丢弃；这防止一个永不换行的 helper 把主进程内存撑爆。
- 连续 5 条（`MAX_BAD_LINES`）无法接受的消息才判定 helper “坏了”并杀死。
- 任何一条合法消息都会把计数清零，因此偶发错误不会累积到重启。
- 主进程写入方向也有保护：单条消息超过 1 MiB 时记录错误并跳过；helper 未读字节超过 8 MiB（`MAX_UNREAD_BYTES`）时判定其卡死并杀死。

**章节来源**
- [bridge.ts:36-55](file://src/main/island/bridge.ts#L36-L55)
- [bridge.ts:521-565](file://src/main/island/bridge.ts#L521-L565)
- [bridge.ts:800-846](file://src/main/island/bridge.ts#L800-L846)

#### 序号、丢失检测与 resync

- 主进程维护单调递增的 `seq`，每发送一条 `view` 或 `change` 都自增一次。
- helper 保存最后收到的序号；若发现序号跳跃、倒退或缺失，就发送 `resync`。
- 主进程收到 `resync` 后调用 `sendView()`：重新构建完整视图、清除待发送的合并计时器，并以新的 `seq` 发送全量 `view`。
- 全量 `view` 同时用于握手完成、语言切换、宿主重连和宿主重启后的重新加载。
- 协议没有逐条确认机制；`resync` 就是唯一的恢复手段。这样既减少往返，又保证最终一致。

**章节来源**
- [bridge.ts:600-620](file://src/main/island/bridge.ts#L600-L620)
- [bridge.ts:810-835](file://src/main/island/bridge.ts#L810-L835)
- [protocol.ts:155-200](file://src/main/island/protocol.ts#L155-L200)

#### change 的增量语义

| 字段 | 含义 |
|---|---|
| `rows` | 新增或发生变化的行；未变化且未删除的行不需要出现 |
| `removedRows` | 需要删除的行键 |
| `order` | 仅在行顺序变化时出现，给出完整顺序 |
| `requests` | 新增或发生变化的请求（包含其可回答选项） |
| `removedRequests` | 需要删除的请求键 |
| `requestOrder` | 仅在请求顺序变化时出现 |
| `notices` | 任意一条提示变化时给出完整提示列表 |
| `summary` | 摘要变化时给出完整摘要 |

`diffView` 比较前后视图，完全一致时返回 `null`，主进程不发送任何消息。提示采用“任一变化即整体重发”的策略，因为提示数量很少，整体替换比逐条 diff 更简单可靠。

**章节来源**
- [protocol.ts:178-200](file://src/main/island/protocol.ts#L178-L200)
- [view.ts:809-840](file://src/main/island/view.ts#L809-L840)
- [bridge.ts:815-830](file://src/main/island/bridge.ts#L815-L830)

#### 关于“焦点”

协议中没有独立的“焦点”字段。会话是否位于前台由主进程用 `windowFocused()` 与消息中的 `front.any` 判断，用来决定是否还需要弹出 `pop`；helper 不参与该判断，也不会收到焦点状态。因此：

- 行与请求的更新依靠 `rows`、`removedRows`、`order`。
- 是否需要打扰用户依靠 `pop`。
- 通知是否重复由主进程的运行态抑制逻辑保证。

**章节来源**
- [bridge.ts:250-310](file://src/main/island/bridge.ts#L250-L310)
- [protocol.ts:178-200](file://src/main/island/protocol.ts#L178-L200)

### 视图模型

#### buildView 的产出

`buildView(hosts, now)` 返回 `BuiltView`，包含：

- `view`：供 helper 绘制的纯数据视图。
- `rows`：行键到 `hostKey + sessionId` 的映射，用于 `open` 核对与会话定位。
- `requests`：请求键到“所属宿主、会话、条目、每个选项对应的宿主调用”的映射。
- `owners`：请求键到“所属会话、任务或审批概览”的映射，用于 `openRequest`。
- `notices`：提示键到点击动作（`updates` 或 `usage`）的映射。

主进程在 `build()` 中捕获构建异常；一旦视图构建失败，只记录错误，不发送半成品。

**章节来源**
- [view.ts:700-808](file://src/main/island/view.ts#L700-L808)
- [view.ts:90-140](file://src/main/island/view.ts#L90-L140)
- [bridge.ts:780-805](file://src/main/island/bridge.ts#L780-L805)

#### 行的生成

- 行键：本机会话直接用会话 ID，其他宿主用 `宿主键/会话ID`，避免跨宿主冲突。
- 分组：`needs_you`、`running`、`finished`、`idle`。
- 已完成的会话最多列 5 行（`FINISHED_ROWS`）。
- 最近一天内的其他空闲会话最多列 6 行（`IDLE_ROWS`，时间窗 24 小时）。
- 状态优先级：等待 > 运行中 > 启动中 > 需要登录 > 失败/错误 > 额度受限 > 未读 > 空闲。
- 单行文字最多 300 字符（`MAX_LINE_CHARS`），空白折叠并以省略号截断。
- 请求详情最多 6 行（`MAX_REQUEST_LINES`）。
- 计划进度给出已完成数、总数、当前步骤序号与当前步骤文字。
- 子代理只在宿主在线时计数，避免展示过期数据。
- 缓存信息只在回合结束后给出：过期时间、提前标记时长、是否为估算值。

**章节来源**
- [view.ts:46-60](file://src/main/island/view.ts#L46-L60)
- [view.ts:510-700](file://src/main/island/view.ts#L510-L700)

#### 卡住判定与时间

- 协议中 `rows[].status` 的注释说明：运行中的回合若 `toolSince` 早于 `hello.stuckAfterMs`，helper 会把它呈现为卡住。
- 主进程把 `STUCK_AFTER_MS = 5 分钟` 写入 `hello.stuckAfterMs`。
- 也就是说，判断与绘制都在 helper 侧完成，主进程只提供阈值和工具调用开始时间，不额外发送“已卡住”消息。

**章节来源**
- [protocol.ts:40-70](file://src/main/island/protocol.ts#L40-L70)
- [bridge.ts:46-49](file://src/main/island/bridge.ts#L46-L49)
- [bridge.ts:405-415](file://src/main/island/bridge.ts#L405-L415)

#### 合并窗口

- 任一宿主事件触发 `changed()`，主进程启动 50 ms 的合并计时器（`COALESCE_MS`）。
- 窗口内连续变化只构建与发送一次 `change`。
- 若期间已有计时器，则不重复启动。
- 某些“通知先于摘要几毫秒到达”的场景，主进程会主动清掉计时器并立即 flush，再重新查找行键，避免弹出卡片丢失所属行。

**章节来源**
- [bridge.ts:36-37](file://src/main/island/bridge.ts#L36-L37)
- [bridge.ts:775-830](file://src/main/island/bridge.ts#L775-L830)
- [bridge.ts:265-285](file://src/main/island/bridge.ts#L265-L285)

#### 四种呈现状态

主进程提供的是数据，helper 据此决定四种呈现：

| 呈现 | 驱动数据 | 说明 |
|---|---|---|
| 折叠态 | `summary` 与行状态计数 | 刘海旁的紧凑摘要，等待与失败数量最优先 |
| 静置态 | `rows`、`requests`、`notices` | 列出需要处理的行与提示，不做打扰 |
| 生长态 | `pop` | 针对单个事件短暂生长的卡片，可带进度环与点击动作 |
| 展开态 | 用户展开动作 | 完整列表与请求卡片，允许就地回答 |

生长态并不是一个持久视图，而是由 `pop` 消息触发、由 helper 计时收起的临时状态；展开态则由用户手势进入，进入后 helper 回传 `expanded`。

**章节来源**
- [protocol.ts:155-200](file://src/main/island/protocol.ts#L155-L200)
- [view.ts:1-6](file://src/main/island/view.ts#L1-L6)
- [Store.swift](file://native/island/Sources/Store.swift)
- [Panel.swift](file://native/island/Sources/Panel.swift)
- [Views.swift](file://native/island/Sources/Views.swift)

#### 摘要

`buildSummary` 统计：

- `running`：状态为运行中的行数。
- `waiting`：等待中的行数 + 需要登录的行数 + 任务型请求数。
- `failed`：失败行数。
- `today`：当天午夜以来、已列出且没有父会话的根会话数。

**章节来源**
- [view.ts:655-680](file://src/main/island/view.ts#L655-L680)

#### 套餐额度文案

`windows.ts` 不直接使用 Agent 上报的英文标签，而是：

1. 用 `windowParts` 把窗口拆成类型、计数、范围与提供方。
2. 从 `planWindow` 或 `planWindowInText` 文案表取当前语言的名称。
3. 有范围时拼接为“窗口 · 范围”。
4. 有提供方时再加前缀，例如“Weekly · Fable”。
5. 若 Kettu 不认识该窗口类型，则回退到原始标签。

`limitLabel` 用于行与提示的独立名称，`limitPhrase` 用于句子中的名称，后者的语序由本地化表控制，避免出现“两个窗口”的误读。

**章节来源**
- [windows.ts:1-38](file://src/main/island/windows.ts#L1-L38)

#### 提示生成

`buildNotices` 生成两类提示：

**Agent 更新提示**

- 只看本机宿主。
- 条件：默认 harness、用户未跳过该更新、当前没有正在运行的更新任务、存在可用的更新提议。
- 标题按一个、两个、多个 Agent 分别取不同文案。
- 最多显示 3 个 Agent 标记（`MAX_MARKS`）。
- 末尾链接文字由主进程提供，点击动作为 `updates`。

**套餐额度提示**

- 扫描所有宿主的所有 Agent 额度窗口。
- 跳过重置时间已过的窗口。
- 只取级别为“紧张或触顶”的窗口。
- 已触顶视为无穷使用量，优先展示；否则取使用百分比最高者。
- 进度环给出百分比、是否触顶与文字；触顶时文字为“已用尽”。
- 有重置时间时在末尾显示本地化的重置时间。
- 点击动作为 `usage`。

两类提示都可能不存在；存在几条就发送几条，数量天然很小。

**章节来源**
- [notices.ts:1-120](file://src/main/island/notices.ts#L1-L120)

#### HostFeed 的读取面

`ISLAND_HOST_METHODS` 是灵动岛允许调用的宿主方法白名单：

| 方法 | 用途 |
|---|---|
| `agents.list` | Agent 列表与状态 |
| `agents.options` | 模型选项与显示名 |
| `agents.refreshLimits` | 展开时刷新套餐额度 |
| `sessions.list` | 会话摘要 |
| `sessions.requests` | 某个会话的待处理请求 |
| `tasks.list` | 任务标题与步骤 |
| `bots.list` | Bot 最新名称 |
| `permissions.respond` | 回答权限请求 |
| `browser.answerOrigin` | 回答浏览器来源请求 |

读取策略：

- `load()` 并行读取会话、Agent、选项、任务与 Bot 列表；任务与 Bot 对旧宿主做了容错，失败时退化为空。
- 只接受字段可读的会话摘要，并跳过“准备中”的会话。
- 事件 `session.summary`、`session.removed`、`agent.status`、`agent.removed`、`agent.options`、`task.changed`、`task.removed`、`bot.changed`、`bot.removed` 增量更新内存表。
- 只有在“等待数量发生变化”时才重新读取某个会话的请求，避免高频轮询。
- Bot 工作会话只在 `bot_main` 上报呈现，因此 `bot_work` 会话会过滤掉工具类请求，只保留站点、应用、控制等直接审批项。
- 读取失败时记录该会话的当前等待数量，只有数量再次变化才重试，避免失败循环。
- 从不读取线程分页，也从不声明前台，因此不会把会话标记为已读。

**章节来源**
- [host-feed.ts:20-45](file://src/main/island/host-feed.ts#L20-L45)
- [host-feed.ts:120-200](file://src/main/island/host-feed.ts#L120-L200)
- [host-feed.ts:200-297](file://src/main/island/host-feed.ts#L200-L297)

### 交互

#### 请求卡片的三段式回答

权限类请求在灵动岛上固定为最多三个按钮：

1. **拒绝**：优先取“仅拒绝一次”，没有则取“始终拒绝”。
2. **仅允许一次**：取 `allow_once`。
3. **始终允许**：取 `allow_always`。

按钮顺序固定为：其他普通/推荐选项 → 拒绝 → 仅允许一次 → 始终允许。三者的文字统一由主进程本地化，避免 Agent 自带的长名称挤满一行；非权限类请求若保留自有名称，则使用截断后的纯文本（去掉反引号）。

若 Agent 提供的选项不止这些，灵动岛不展示，用户需要在 Kettu 主窗口中回答，因此岛屿不会出现无法解释的第四、第五个按钮。

**章节来源**
- [view.ts:145-210](file://src/main/island/view.ts#L145-L210)
- [view.ts:330-450](file://src/main/island/view.ts#L330-L450)

#### 选项键与长标识隔离

- 权限选项在跨进程前被重命名为 `p0`、`p1`……，主进程内部保存“短键 → 原始 `optionId` + `permissions.respond` 调用”的映射。
- 问题选项使用 `q0`、`q1`……，对应“第 0 个问题选择第 i 项”。
- 浏览器来源请求使用 `session`、`project`、`deny` 三个决策键。
- 因此提供方再长的选项 ID 也不会跨过 helper 边界，helper 也无法伪造任意宿主参数。
- 计划类请求会排除带备注的选项，因为带备注的回答需要在主窗口书写。
- 多问题、多选、密文问题、表单/页面类诱导、文件访问、步骤、决策卡片都不在岛屿就地回答，只作为提醒呈现。

**章节来源**
- [view.ts:330-450](file://src/main/island/view.ts#L330-L450)
- [view.ts:90-130](file://src/main/island/view.ts#L90-L130)

#### 展开时刷新套餐额度

- helper 在进入展开态时发送 `expanded`。
- 主进程调用 `readLimits()`，对所有在线宿主的每个需要读取额度的 Agent 发出 `agents.refreshLimits`。
- 节流窗口为 60 秒（`LIMITS_EVERY_MS`），无论展开多少次，每分钟最多读取一次。
- 离线宿主被跳过；单个 Agent 读取失败只记录警告，不影响其他 Agent。

**章节来源**
- [bridge.ts:668-700](file://src/main/island/bridge.ts#L668-L700)
- [bridge.ts:46-47](file://src/main/island/bridge.ts#L46-L47)

#### 键盘与展开/收起

键盘交互全部在 helper 侧完成：`Esc` 收起或关闭、方向键在行与选项间移动、`Return` 确认、数字键快速选择。主进程不接收按键事件，只接收最终动作（`answer`、`open`、`openRequest`、`notice`、`newSession`）。

因此“展开多久后自动收起”“生长态停留多久”这类时间阈值由 helper 的 `Panel.swift` 与 `Signals.swift` 决定，主进程没有对应常量。主进程侧与交互相关的时序只有三个：

- 50 ms 的视图合并窗口。
- 60 秒的额度读取节流。
- 5 分钟的卡住判定阈值（下发给 helper）。

这种划分保证 helper 可以独立处理动画与手感，主进程只关心状态是否最终一致。

**章节来源**
- [bridge.ts:36-55](file://src/main/island/bridge.ts#L36-L55)
- [bridge.ts:600-620](file://src/main/island/bridge.ts#L600-L620)
- [Signals.swift](file://native/island/Sources/Signals.swift)
- [Panel.swift](file://native/island/Sources/Panel.swift)

#### 回答的回执

主进程回答请求后会回一条 `answered`：

- `answered`：宿主调用成功，helper 可以清除该按钮的等待状态。
- `elsewhere`：请求已不在等待（例如在 Kettu 主窗口已回答），主进程会重新读取该会话的请求。
- `failed`：附带错误文字，helper 解锁按钮并提示。

若同一请求正在回答，或同时在途的回答达到 16 个（`MAX_ANSWERS`），会立即返回失败并提示“正在回答”。这防止重复点击造成重复提交。

**章节来源**
- [bridge.ts:700-770](file://src/main/island/bridge.ts#L700-L770)
- [protocol.ts:145-155](file://src/main/island/protocol.ts#L145-L155)

### 开发与调试

#### KETTU_ISLAND_DEBUG

该环境变量只允许在非打包构建中透传；打包应用的环境会被净化，不会携带任何用户或 Agent 凭据。它支持的选项包括：

| 选项 | 作用 |
|---|---|
| `log` | 输出 helper 调试日志到标准错误；主进程按 `helper: …` 前缀写入 info 日志 |
| `answer=allow_once` | 自动以“仅允许一次”回答权限请求，便于演示与自测 |
| `expand` | 启动后直接进入展开态 |
| `notch` | 强制按刘海形态布局 |
| `floating` | 强制按浮动窗口形态布局 |
| `drive` | 运行内置的脚本化驱动流程，用于演示与回归 |

标准错误的每一行都会被主进程读取并记录；正常构建中 helper 的日志不会进入用户可见界面。

**章节来源**
- [helper.ts:23-32](file://src/main/island/helper.ts#L23-L32)
- [bridge.ts:425-435](file://src/main/island/bridge.ts#L425-L435)
- [README.md](file://native/island/README.md)

#### 视图源码生成

`generate.mjs` 从渲染层中带标记的组件生成 Swift 源码，使原生面板的视觉与 TypeScript 组件保持同一来源，减少两套实现漂移。生成结果位于 `native/island/Sources/`，与手写的通道、协议、存储逻辑分开维护。

**章节来源**
- [generate.mjs](file://native/island/generate.mjs)
- [Views.swift](file://native/island/Sources/Views.swift)
- [Theme.swift](file://native/island/Sources/Theme.swift)
- [Model.swift](file://native/island/Sources/Model.swift)

#### PNG 光栅化

`rasterize.mjs` 使用 Chromium 把组件渲染为 PNG，而不是直接依赖系统 SVG 渲染。原因是 macOS 的 CoreSVG 对滤镜与遮罩支持有限，复杂视觉效果会失真；用 Chromium 预渲染可以获得与界面一致的像素结果。生成的图片用于原生侧的静态资源与视觉校验。

**章节来源**
- [rasterize.mjs](file://native/island/rasterize.mjs)
- [README.md](file://native/island/README.md)

## 依赖分析

```mermaid
classDiagram
    class IslandBridge {
        -Phase phase
        -HelperProcess helper
        -BuiltView sent
        -Map hosts
        -number seq
        +firstWindowShown()
        +settingsChanged()
        +attention(message, hostKey)
        +quit()
        +stopAndWait()
        +waitUntilReady()
        +showing() bool
        +shows(message) bool
        +state() IslandState
    }
    class HelperProcess {
        +write(line)
        +unread() number
        +onStdout(listener)
        +onStderr(listener)
        +onExit(listener)
        +kill()
    }
    class HostFeed {
        +Map sessions
        +Map agents
        +Map options
        +Map tasks
        +Map botNames
        +Map requests
        +load()
        +clear()
        +event(event)
        +reread(sessionId)
    }
    class BuiltView {
        +IslandView view
        +Map rows
        +Map requests
        +Map owners
        +Map notices
    }
    class LineReader {
        -Uint8Array parts
        -number size
        +push(chunk)
    }
    IslandBridge --> HelperProcess : "启动并持有"
    IslandBridge --> HostFeed : "每个宿主一个"
    IslandBridge --> BuiltView : "构建并保存已发送"
    IslandBridge --> LineReader : "切分 stdout"
    HostFeed --> BuiltView : "提供 HostState"
```

**图表来源**
- [bridge.ts:57-150](file://src/main/island/bridge.ts#L57-L150)
- [host-feed.ts:120-160](file://src/main/island/host-feed.ts#L120-L160)
- [view.ts:90-140](file://src/main/island/view.ts#L90-L140)
- [protocol.ts:307-340](file://src/main/island/protocol.ts#L307-L340)

依赖方向是清晰的单向分层：

- `bridge.ts` 依赖 `protocol.ts`、`view.ts`、`host-feed.ts`、`notices.ts` 与共享模块（注意力文本、会话分组、提示缓存、国际化）。
- `view.ts` 依赖 `windows.ts`、`notices.ts` 与共享的会话、审批、计划、提示缓存模块。
- `host-feed.ts` 只依赖共享的宿主类型与请求模型，不反向依赖桥接器。
- Swift 侧只依赖协议文本，不依赖任何 Node 或 Electron 模块。

没有循环依赖：协议层不引用桥接器，视图层不引用桥接器，宿主订阅层不引用视图层。

**章节来源**
- [bridge.ts:1-35](file://src/main/island/bridge.ts#L1-L35)
- [view.ts:1-30](file://src/main/island/view.ts#L1-L30)
- [host-feed.ts:1-25](file://src/main/island/host-feed.ts#L1-L25)
- [notices.ts:1-12](file://src/main/island/notices.ts#L1-L12)

## 性能考量

| 机制 | 作用 |
|---|---|
| 50 ms 合并 | 高频宿主事件只产生一次构建与一次消息 |
| 增量 `change` | 仅发送变化行、删除键、变化请求与必要顺序 |
| 全量 `view` 仅四种场景 | 握手、`resync`、语言切换、宿主重连 |
| 行级截断 | 单行 300 字符、请求最多 6 行 |
| 1 MiB 行上限 | 防止异常视图或字符串表撑爆管道 |
| 8 MiB 未读上限 | 防止 helper 卡死时无限堆积 |
| 请求按需读取 | 只有等待数量变化才读取 `sessions.requests` |
| 失败退避 | 读取失败后只在数量再次变化时重试 |
| 额度读取节流 | 展开时每分钟最多一次 |
| 提示整体重发 | 提示数量少，避免复杂 diff |
| 不读线程分页 | 避免拉取大量正文，也不误标已读 |

主进程在构建视图时捕获异常，避免一次坏数据导致消息循环中断；写入失败只记录警告，不抛出到事件循环。

**章节来源**
- [bridge.ts:36-55](file://src/main/island/bridge.ts#L36-L55)
- [bridge.ts:775-846](file://src/main/island/bridge.ts#L775-L846)
- [host-feed.ts:250-297](file://src/main/island/host-feed.ts#L250-L297)
- [view.ts:46-52](file://src/main/island/view.ts#L46-L52)

## 排查指南

| 现象 | 可能原因 | 检查与处理 |
|---|---|---|
| helper 完全没有启动 | 非 macOS；Tier 3 原生插件未安装或被卸载；二进制无可执行权限；设置开关关闭；首个窗口尚未显示 | 查看 `IslandState` 是否为 `failed/missing`；确认插件已安装；确认开关与窗口状态；开发态检查 `out/helpers/kettu-island` 是否存在且可执行 |
| 启动后立刻失败 | `ready` 超时（10 秒）；首次消息不是 `ready`；`spawn` 抛错 | 日志中查找“没有回答 hello”；确认 helper 版本与架构匹配；检查标准错误输出 |
| 日志显示协议版本不匹配 | helper 与新主进程版本不一致 | 日志会出现“helper 说协议 X，Kettu 为 4”；重新安装匹配版本的原生插件，主进程不会降级兼容 |
| 反复重启 | 60 秒内崩溃 3 次；连续 5 条坏行；未读字节超过 8 MiB | 查看崩溃日志与坏行原因；检查视图或字符串表是否过大；检查 helper 是否停止读取输入 |
| 单行被丢弃 | 消息超过 1 MiB；非法 UTF-8；非法 JSON；未知类型；字段超长 | 日志出现“丢弃了一条消息”及原因；检查字符串表、行详情与选项名称；标识上限 2 048 字符 |
| 反复出现 `resync` | 序号跳跃或缺失；某条 `change` 因超长被跳过；helper 侧序号记录异常 | 确认主进程没有“消息过长无法发送”的错误；确认 helper 只保存最后序号；必要时重启 helper |
| 通知重复 | 灵动岛未处于运行态导致抑制失效；设置中该类型通知仍开启；同一事件既弹窗又走系统通知 | 检查 `IslandState`；检查 `shows()` 的 `taskId` 例外；检查阶段是否已降级为 `failed` |
| 通知缺失 | 该类型通知开关关闭；窗口聚焦且该会话已在前台；行尚未进入已发送视图 | 检查 `allowed(kind)` 与前台判断；查看是否触发了“立即 flush 再查找行”的兜底；确认会话摘要事件是否到达 |
| 点击弹窗无反应 | 弹窗动作键已被淘汰（最多保留 16 个）；提示键不在已发送列表 | 日志出现“请求了未发送的提示”；缩短弹窗停留时间或重新触发事件 |
| 回答按钮一直转圈 | `answer` 的请求键或选项键不被识别；请求已失效；回答失败但回执未送达 | 日志出现“回答了未发送的请求/选项”；检查请求键是否为 `行键#条目`、选项键是否为 `p0` 形式；失败时主进程会回 `answered failed` 解锁 |
| 回答提示“正在回答” | 同一请求重复提交；在途回答达到 16 个 | 等待上一次回执；检查是否有自动化脚本连续点击 |
| 回答提示“已在别处回答” | 请求已在 Kettu 主窗口处理 | 属正常结果；主进程会重新读取该会话请求 |
| 展开后额度不刷新 | 距离上次刷新不足 60 秒；宿主离线 | 等待节流窗口结束；检查宿主在线状态 |
| 行一直显示运行中 | 工具调用开始时间早于卡住阈值，helper 应显示卡住 | 检查 `hello.stuckAfterMs` 是否为 5 分钟；检查 `toolSince` 是否随工具变化更新 |

**章节来源**
- [bridge.ts:36-55](file://src/main/island/bridge.ts#L36-L55)
- [bridge.ts:389-540](file://src/main/island/bridge.ts#L389-L540)
- [bridge.ts:600-770](file://src/main/island/bridge.ts#L600-L770)
- [protocol.ts:216-391](file://src/main/island/protocol.ts#L216-L391)
- [view.ts:330-450](file://src/main/island/view.ts#L330-L450)
- [host-feed.ts:250-297](file://src/main/island/host-feed.ts#L250-L297)

## 结论

灵动岛的实现遵循一条非常克制的分工线：

- 主进程是唯一的内容生产者与唯一的动作裁决者，掌握完整视图、字符串、顺序、额度与请求选项。
- Swift helper 是纯粹的展示与输入层，不读取文件、不联网、不使用套接字、不请求系统权限，标准输入结束即退出。
- 协议以 JSON Lines 承载，版本号为 4，单行上限 1 MiB；坏行丢弃、连续坏行重启、序号断裂触发全量重同步。
- 增量消息只传变化，50 毫秒合并保证高频事件不会淹没管道；卡住判定与交互时序留在 helper 侧，主进程只提供阈值与节流。
- 每一次用户动作都要与已发送快照核对，helper 无法越权调用宿主方法。

这套设计让灵动岛在保持原生手感的同时，把业务逻辑、信任边界与故障恢复都集中在可测试的 TypeScript 侧。

## 附录

### 常量与上限汇总

| 常量 | 值 | 位置 |
|---|---|---|
| `ISLAND_PROTOCOL` | 4 | 协议版本 |
| `MAX_LINE_BYTES` | 1 MiB | 单行 UTF-8 上限 |
| `MAX_ID_CHARS` | 2 048 | 标识字段上限 |
| `MAX_VERSION_CHARS` | 64 | 版本字符串上限 |
| `COALESCE_MS` | 50 | 视图合并窗口 |
| `MAX_CRASHES` | 3 | 60 秒内崩溃上限 |
| `CRASH_WINDOW_MS` | 60 000 | 崩溃统计窗口 |
| `RESTART_DELAY_MS` | 1 000 | 重启延迟 |
| `READY_WAIT_MS` | 10 000 | 握手超时 |
| `QUIT_WAIT_MS` | 1 000 | 退出后强杀等待 |
| `MAX_BAD_LINES` | 5 | 连续坏行上限 |
| `LIMITS_EVERY_MS` | 60 000 | 额度读取节流 |
| `STUCK_AFTER_MS` | 300 000 | 卡住判定阈值 |
| `MAX_UNREAD_BYTES` | 8 MiB | helper 未读上限 |
| `MAX_ANSWERS` | 16 | 在途回答上限 |
| `MAX_POP_ACTIONS` | 16 | 弹窗动作保留数 |
| `FINISHED_ROWS` | 5 | 已完成行上限 |
| `IDLE_ROWS` | 6 | 空闲行上限 |
| `IDLE_WITHIN_MS` | 24 小时 | 空闲行时间窗 |
| `MAX_REQUEST_LINES` | 6 | 请求详情行数 |
| `MAX_LINE_CHARS` | 300 | 单行字符上限 |
| `MAX_MARKS` | 3 | 提示中的 Agent 标记数 |

**章节来源**
- [protocol.ts:9-12](file://src/main/island/protocol.ts#L9-L12)
- [protocol.ts:214-216](file://src/main/island/protocol.ts#L214-L216)
- [bridge.ts:36-55](file://src/main/island/bridge.ts#L36-L55)
- [view.ts:46-52](file://src/main/island/view.ts#L46-L52)
- [notices.ts:22-25](file://src/main/island/notices.ts#L22-L25)

### 协议升级检查清单

新增或修改消息时，至少同步以下位置：

1. 提升 `ISLAND_PROTOCOL`，让旧 helper 在握手阶段明确失败，而不是带病运行。
2. 更新主进程与 helper 两侧的消息类型与字段校验。
3. 确认新字段不会让单条消息突破 1 MiB；必要时拆分或压缩。
4. 若新增可回答选项，同时更新主进程的答案映射，确保短键能解析回原始宿主调用。
5. 若新增提示或弹窗动作，确认保留上限与淘汰策略不会让点击失效。
6. 更新原生侧生成源码与构建产物，验证握手、全量视图、增量视图与重同步四条路径。

**章节来源**
- [protocol.ts:1-12](file://src/main/island/protocol.ts#L1-L12)
- [protocol.ts:216-305](file://src/main/island/protocol.ts#L216-L305)
- [bridge.ts:389-445](file://src/main/island/bridge.ts#L389-L445)
- [view.ts:90-140](file://src/main/island/view.ts#L90-L140)