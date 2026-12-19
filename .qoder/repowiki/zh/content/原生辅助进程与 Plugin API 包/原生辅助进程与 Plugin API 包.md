# 原生辅助进程与 Plugin API 包

<cite>
**本文引用的文件**
- [native/browser-host/README.md](file://native/browser-host/README.md)
- [native/browser-host/src/main.rs](file://native/browser-host/src/main.rs)
- [native/browser-host/build.mjs](file://native/browser-host/build.mjs)
- [native/ios-device/README.md](file://native/ios-device/README.md)
- [native/ios-device/src/main.rs](file://native/ios-device/src/main.rs)
- [native/ios-device/build.mjs](file://native/ios-device/build.mjs)
- [native/ios-usb-capture/README.md](file://native/ios-usb-capture/README.md)
- [native/ios-usb-capture/Sources/main.swift](file://native/ios-usb-capture/Sources/main.swift)
- [native/ios-usb-capture/build.mjs](file://native/ios-usb-capture/build.mjs)
- [native/island/README.md](file://native/island/README.md)
- [native/island/Sources/main.swift](file://native/island/Sources/main.swift)
- [native/island/build.mjs](file://native/island/build.mjs)
- [native/island/generate.mjs](file://native/island/generate.mjs)
- [native/mcp-bridge/README.md](file://native/mcp-bridge/README.md)
- [native/mcp-bridge/src/main.rs](file://native/mcp-bridge/src/main.rs)
- [native/mcp-bridge/build.mjs](file://native/mcp-bridge/build.mjs)
- [src/main/browser/native-messaging.ts](file://src/main/browser/native-messaging.ts)
- [src/main/island/helper.ts](file://src/main/island/helper.ts)
- [src/main/island/protocol.ts](file://src/main/island/protocol.ts)
- [src/main/native-plugins/host.ts](file://src/main/native-plugins/host.ts)
- [src/main/native-plugins/manifest.ts](file://src/main/native-plugins/manifest.ts)
- [src/main/native-plugins/ipc.ts](file://src/main/native-plugins/ipc.ts)
- [electron-builder.yml](file://electron-builder.yml)
- [electron-builder.mac-signed.yml](file://electron-builder.mac-signed.yml)
- [packages/plugin-api/index.d.ts](file://packages/plugin-api/index.d.ts)
- [packages/plugin-api/README.md](file://packages/plugin-api/README.md)
- [packages/plugin-api/package.json](file://packages/plugin-api/package.json)
- [packages/plugin-api/tsconfig.json](file://packages/plugin-api/tsconfig.json)
- [packages/plugin-api/sample/plugin.json](file://packages/plugin-api/sample/plugin.json)
- [packages/plugin-api/sample/sh.kettu/main.js](file://packages/plugin-api/sample/sh.kettu/main.js)
- [package.json](file://package.json)
</cite>

## 目录

1. [引言](#引言)
2. [总体架构](#总体架构)
3. [native 目录：内置浏览器宿主、iOS 桥、USB 采集、灵动岛与 MCP 桥](#native-目录内置浏览器宿主ios-桥usb-采集灵动岛与-mcp-桥)
4. [native-plugins：原生插件宿主](#native-plugins原生插件宿主)
5. [packages/plugin-api：版本 1 的全局 kettu 契约](#packagesplugin-api版本-1-的全局-kettu-契约)
6. [依赖分析](#依赖分析)
7. [性能与资源约束](#性能与资源约束)
8. [常见问题](#常见问题)
9. [结论](#结论)

## 引言

Kettu 桌面应用并非只由 Electron 的 JavaScript 代码构成。它把与操作系统紧密相关的部分交给一组**原生辅助进程**（helper）：一个 Rust 编写的浏览器原生消息桥、两个分别覆盖 iOS 27 及以上与旧版 iOS 的屏幕采集进程、一个 Swift 编写的灵动岛/菜单栏面板，以及一个把只支持 stdio 的 MCP 客户端接到本机回环服务的桥。这些进程都不实现产品界面，也不保存业务数据，而是通过标准输入输出、Unix 域套接字或本机回环端口与主进程交换一段段有明确长度上限的消息。

在此之上，Kettu 还提供两层插件能力：**客户端原生插件（Tier 3）** 由主进程的原生插件宿主负责验签、安装、启动、崩溃守护与回滚，首个试点就是灵动岛；**脚本插件（API 版本 1）** 则在 QuickJS 沙箱里运行，只看见一个全局对象 `kettu`，通过 `kettu.call` 调用宿主能力、通过 `kettu.on` 订阅事件。

本章按源码现状说明这两部分：每个 helper 的职责、与主进程的通信方式、打包与签名要求；原生插件的清单、权限、加载与调用约束，以及它与灵动岛的协作关系；最后逐项文档化 `packages/plugin-api` 的版本 1 契约、类型、示例与类型校验流程。

## 总体架构

下图展示五个 helper、主进程中的对应宿主模块，以及它们之间的传输方式。原生插件宿主是另一条启动与守护路径，负责把签名的原生二进制安装到用户数据目录并在受限环境中运行。

```mermaid
graph TB
    subgraph Helpers["原生辅助进程"]
        BrowserHost["kettu-browser-host<br/>Rust 原生消息桥"]
        IosDevice["kettu-ios-device<br/>Rust iOS 27+ 设备桥"]
        UsbCapture["kettu-ios-usb-capture<br/>Swift CoreMediaIO 采集"]
        Island["kettu-island<br/>Swift 灵动岛面板"]
        McpBridge["kettu-mcp-bridge<br/>Rust stdio 转本机 MCP"]
    end

    subgraph Main["Electron 主进程"]
        NativeMessaging["browser/native-messaging.ts"]
        DeviceHost["iOS 设备宿主"]
        IslandHelper["island/helper.ts"]
        IslandProtocol["island/protocol.ts"]
        NativeHost["native-plugins/host.ts"]
        NativeManifest["native-plugins/manifest.ts"]
    end

    BrowserHost -->|"Unix 域套接字 / 认证回环套接字"| NativeMessaging
    IosDevice -->|"stdio 二进制帧"| DeviceHost
    UsbCapture -->|"stdio 二进制帧"| DeviceHost
    Island -->|"stdin/stdout JSON 行"| IslandHelper
    IslandHelper --> IslandProtocol
    NativeHost -->|"签名清单、安装、守护"| NativeManifest
    NativeHost -->|"托管原生插件子进程"| Island
    McpBridge -->|"HTTP 101 升级为 kettu-mcp"| McpService["本机回环 MCP 服务"]
```

**图表来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/ios-device/README.md:1-12](file://native/ios-device/README.md#L1-L12)
- [native/ios-usb-capture/README.md:1-15](file://native/ios-usb-capture/README.md#L1-L15)
- [native/island/README.md:1-8](file://native/island/README.md#L1-L8)
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)
- [src/main/native-plugins/host.ts:1-8](file://src/main/native-plugins/host.ts#L1-L8)

## native 目录：内置浏览器宿主、iOS 桥、USB 采集、灵动岛与 MCP 桥

### 五个 helper 的定位

| 进程 | 实现语言 | 主要职责 | 与主进程的传输 | 平台 | 产物位置 |
| --- | --- | --- | --- | --- | --- |
| `kettu-browser-host` | Rust（仅标准库） | 在 Chromium 浏览器的 Native Messaging 与 Kettu 本机 IPC 套接字之间做全双工转发 | 4 字节小端长度前缀 + UTF-8 JSON，单帧上限 1 MiB；本机套接字 | macOS、Linux、Windows | `build.mjs <目录>` 复制二进制 |
| `kettu-ios-device` | Rust（stable，edition 2024） | 串流 iOS 27 及以上设备的屏幕，并注入触摸、键盘与硬件按键 | stdio 上 4 字节大端长度 + 标签 + 负载 | 仅 macOS | `cargo build --release --locked` 后复制 |
| `kettu-ios-usb-capture` | Swift | 以 QuickTime 的方式采集 USB 连接 iOS 设备的屏幕，覆盖 iOS 27 之前的版本 | stdio 上同样的“长度 + 标签 + 负载”帧 | 仅 macOS 13+ | `swiftc -O` 编译后复制 |
| `kettu-island` | Swift / AppKit | 绘制 macOS 灵动岛（无刘海时为菜单栏面板），把用户操作回报主进程 | stdin/stdout 每行一条 UTF-8 JSON，单行上限 1 MiB | 仅 macOS 13+ | `build.mjs` 编译并复制 |
| `kettu-mcp-bridge` | Rust | 把只支持 stdio 的 MCP 客户端接到 Kettu 自己运行的本机 MCP 服务 | 客户端侧 stdio 的 JSON-RPC；宿主侧 HTTP 升级为 `kettu-mcp` | 随 Cargo 目标平台 | `build.mjs <目录>` 构建并复制 |

**章节来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/ios-device/README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [native/ios-usb-capture/README.md:1-63](file://native/ios-usb-capture/README.md#L1-L63)
- [native/island/README.md:1-101](file://native/island/README.md#L1-L101)
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)

### browser-host：内置浏览器宿主

Chromium 浏览器启动 Native Messaging 宿主时，会用宿主清单里登记的可执行文件拉起进程，并只通过 stdin/stdout 传消息。`kettu-browser-host` 的职责就是把这条通道与 Kettu 桌面端的**本机 IPC 套接字**对接起来：

- Chrome 一侧的每条消息是“4 字节小端长度前缀 + UTF-8 JSON 负载”，上限 1 MiB；宿主原样转发，不解释业务语义。
- Kettu 一侧在 macOS 与 Linux 上是 Unix 域套接字，在 Windows 上是经过认证的回环套接字。
- 两个方向都是全双工的；任一端的断开都会让桥结束，不会尝试自行重连。
- 该程序刻意只使用 Rust 标准库，不引入异步运行时或第三方协议库，以降低攻击面与部署依赖。

主进程侧的对应模块是 `src/main/browser/native-messaging.ts`，它负责建立套接字、与浏览器扩展握手并在消息上做归属与来源校验。构建与测试命令分别是 `cargo test` 与 `node native/browser-host/build.mjs out/helpers`。

```mermaid
sequenceDiagram
    participant Browser as "Chromium 浏览器"
    participant Host as "kettu-browser-host"
    participant Socket as "本机 IPC 套接字"
    participant Main as "主进程 native-messaging"

    Browser->>Host: "4 字节小端长度 + JSON 帧"
    Host->>Socket: "原样转发同一帧"
    Socket->>Main: "读取帧并校验来源"
    Main->>Socket: "写回响应帧"
    Socket->>Host: "读取响应帧"
    Host->>Browser: "4 字节小端长度 + JSON 帧"
    Note over Browser,Host: "任一方向超过 1 MiB 即拒绝"
```

**图表来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [src/main/browser/native-messaging.ts](file://src/main/browser/native-messaging.ts)
- [native/browser-host/src/main.rs](file://native/browser-host/src/main.rs)

**章节来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/browser-host/build.mjs](file://native/browser-host/build.mjs)
- [src/main/browser/native-messaging.ts](file://src/main/browser/native-messaging.ts)

### ios-device：iOS 设备桥

`kettu-ios-device` 是一个 macOS 命令行程序，用于串流运行 **iOS 27 或更高版本**的实体 iPhone/iPad 屏幕，并向设备注入触摸、键盘和硬件按键。它不使用私有 root 权限，而是通过 usbmuxd 之上的用户态隧道访问设备的 CoreDevice 显示服务（`com.apple.coredevice.displayservice`）与 HID 服务；代码基于 MIT 许可的 `idevice` 库。Kettu 的设备宿主拉起它，并通过 stdio 与之对话。

使用前提有三项：设备已与 Mac 配对、已打开“开发者模式”、已挂载开发者磁盘映像。最后一项可用系统命令查询并挂载。

它有两个子命令：

| 子命令 | 行为 |
| --- | --- |
| `list` | 输出 usbmuxd 能看到的设备 JSON 数组，每项含 `udid`、`name`、`productVersion`、`connection`（`usb` 或 `network`）。设备不提供名称或版本时字段为 `null`；没有设备时输出空数组。 |
| `stream --udid <UDID>` | 开始串流并持续讲下述帧协议，直到 stdin 关闭；随后停止串流并以状态 0 退出。日志全部写 stderr。 |

#### 帧格式

每个方向的消息都是“4 字节大端长度 `L`，随后 `L` 字节：一个标签字节加负载”。辅助进程写到 stdout 的标签如下：

| 标签 | 负载与含义 |
| --- | --- |
| `0x01` | 解码器配置记录：H.264 的 `avcC` 或 HEVC 的 `hvcC`；在首个关键帧之前发送，配置变化时再次发送。 |
| `0x02` | 关键帧：一个访问单元，每个 NAL 单元前缀 4 字节大端长度，参数集不重复放入。 |
| `0x03` | 差量帧，布局与关键帧相同。 |
| `0x10` | 屏幕元数据 JSON：`type` 为 `screen`，并带 `width`、`height`、`codec`、`orientation`；尺寸、编码或方向变化时发送。`codec` 是 WebCodecs 字符串，`orientation` 为 `portrait`、`portrait_upside_down`、`landscape_left` 或 `landscape_right`。 |
| `0x11` | 状态 JSON：`{"type":"ready"}`、`{"type":"input","available":...}` 或 `{"type":"error","code","message"}`；发送 error 后辅助进程以非零状态退出。 |

错误码固定为：`no-device`、`unsupported-ios`、`developer-mode-off`、`ddi-not-mounted`、`not-paired`、`camera-in-use`、`tunnel`、`stream`、`internal`。

宿主写到 stdin 的标签如下：

| 标签 | 负载与含义 |
| --- | --- |
| `0x03` | 触摸：`type` 为 `begin`/`move`/`end`，`x`、`y` 为帧内 0 到 1 的归一化坐标，`id` 为 0 到 4，最多五指。 |
| `0x04` | 按键：`button` 为 `home`、`lock`、`volumeUp`、`volumeDown` 或 `siri`，表示一次按下与释放。 |
| `0x06` | 键盘：`type` 为 `down`/`up`，`usage` 为 HID 键盘用量（第 7 页）。 |
| `0x08` | 请求新关键帧：`{"type":"keyframe"}`；在关键帧到达前差量帧被暂缓发送。 |

访问单元不会无限缓冲：除“正在等待写入”的那一帧外不保留队列，读取方落后时直接丢帧，并从下一个关键帧恢复。这保证延迟不会因内存排队而持续增长。

#### 构建

需要 stable Rust 与 edition 2024。`node native/ios-device/build.mjs <目录>` 会为本机架构执行 `cargo build --release --locked` 并把二进制复制到目标目录；在非 macOS 平台上它不执行任何操作。`cargo test` 运行单元测试。

```mermaid
flowchart TD
    Start(["设备宿主启动 helper"]) --> ListOrStream{"list 还是 stream"}
    ListOrStream -->|list| Enumerate["usbmuxd 枚举设备"]
    Enumerate --> PrintJson["打印 JSON 数组后退出"]
    ListOrStream -->|stream| Check["检查配对、开发者模式、DDI"]
    Check --> CheckOk{"前置条件满足"}
    CheckOk -->|否| ErrorFrame["发送 error 帧并退出"]
    CheckOk -->|是| Ready["发送 ready 与屏幕元数据"]
    Ready --> Loop["持续发送关键帧/差量帧"]
    Loop --> Input{"收到输入帧"}
    Input -->|触摸/按键/键盘| Inject["注入设备"]
    Input -->|keyframe| Keyframe["下一帧编码为关键帧"]
    Input -->|stdin 关闭| Stop(["停止串流并退出 0"])
    Inject --> Loop
    Keyframe --> Loop
```

**图表来源**
- [native/ios-device/README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [native/ios-device/src/main.rs](file://native/ios-device/src/main.rs)

**章节来源**
- [native/ios-device/README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [native/ios-device/build.mjs](file://native/ios-device/build.mjs)

### ios-usb-capture：USB 屏幕采集

`kettu-ios-usb-capture` 是另一个 macOS 命令行程序，用类似 QuickTime 的方式显示通过 USB 连接的 iPhone/iPad 屏幕。与 `ios-device` 的分工很清楚：它**覆盖所有 iOS 版本**，因此承担 iOS 27 之前的设备；它**只发送画面，不注入输入**，旧系统的输入由 XCTest runner 负责。

工作流程如下：

1. 设置 CoreMediaIO 属性 `kCMIOHardwarePropertyAllowScreenCaptureDevices`，让系统把 iOS 屏幕采集设备暴露出来。该步骤本身可能阻塞约 5 秒，因为 macOS 要加载对应的采集插件。
2. 设备随后以 muxed `AVCaptureDevice` 出现，其 `uniqueID` 就是 UDID；比较时忽略大小写和连字符。
3. 用 VideoToolbox 实时编码 H.264：不使用 B 帧、至少每 2 秒一个关键帧、码率约 6 Mbps、优先 High profile，不支持时退回 Main。
4. 把帧写到 stdout，并持续读取 stdin 以接收关键帧请求。

两个子命令的行为：

| 子命令 | 行为 |
| --- | --- |
| `list` | 在 2 秒内列出可见的屏幕采集设备，输出 `[{"udid","name"}]`，没有时输出空数组。 |
| `stream --udid <UDID>` | 最多等待设备 5 秒，随后持续串流直到 stdin 到达 EOF，然后以 0 退出；宿主必须把 stdin 保持为打开的管道。日志写 stderr。 |

#### 帧格式

每个方向都是“4 字节大端长度 + 标签 + 负载”，stdout 不输出其他内容。

| 标签 | 方向 | 负载 |
| --- | --- | --- |
| `0x01` | helper 到宿主 | `avcC`（AVCDecoderConfigurationRecord），首个关键帧前发送，配置变化时再次发送。 |
| `0x02` | helper 到宿主 | 关键帧：一个访问单元，NAL 单元带 4 字节长度前缀。 |
| `0x03` | helper 到宿主 | 差量帧，格式相同。 |
| `0x10` | helper 到宿主 | 屏幕元数据：`type`、`width`、`height`、`codec`（如 `avc1.PPCCLL`）、`orientation`（`portrait` 或 `landscape_left`）。 |
| `0x11` | helper 到宿主 | `{"type":"ready"}`、`{"type":"input","available":false}` 或 `{"type":"error","code","message"}`。 |
| `0x08` | 宿主到 helper | `{"type":"keyframe"}`，要求下一帧是关键帧；其他标签被忽略。 |

屏幕元数据会在它所描述的配置和关键帧之前发送，尺寸或编码变化（例如旋转）时重复发送。错误码为 `no-device`、`capture`、`encoder`、`permission`、`internal`；error 是最后一条消息，之后 helper 以 1 退出。

延迟策略与 `ios-device` 类似：编码器里已经有两帧时丢帧；stdout 已经有两帧等待时，丢弃差量帧直到下一个关键帧，并在读取方追上后请求它；在静止画面上请求关键帧时，会把最后一帧重新编码一次，因此可能没有新帧可发。

#### 构建与权限

`node native/ios-usb-capture/build.mjs <目标目录>` 用 `swiftc -O` 为本机架构、面向 macOS 13 及以上编译 `Sources/*.swift`，并复制 `kettu-ios-usb-capture`；需要 Xcode 或命令行工具，其他平台什么都不做。

macOS 把 helper 的采集权限记在**启动它的 App** 名下：开发时是终端，打包后是 Kettu。因此：

- App 的 `Info.plist` 必须带 `NSCameraUsageDescription` 与 `NSMicrophoneUsageDescription`。
- 在 hardened runtime 下，App 还需要 `com.apple.security.device.camera` 与 `com.apple.security.device.audio-input` 授权，helper 应使用同一组授权签名。
- helper 自己没有 `Info.plist` 或 entitlements，也不主动请求权限；它只记录当前的摄像头/麦克风授权状态，并在 AVFoundation 拒绝设备时报告 `permission`。

**章节来源**
- [native/ios-usb-capture/README.md:1-63](file://native/ios-usb-capture/README.md#L1-L63)
- [native/ios-usb-capture/Sources/main.swift](file://native/ios-usb-capture/Sources/main.swift)
- [native/ios-usb-capture/build.mjs](file://native/ios-usb-capture/build.mjs)
- [electron-builder.yml:33-46](file://electron-builder.yml#L33-L46)

### island：灵动岛 / 菜单栏面板

`kettu-island` 是灵动岛背后的 macOS helper。主进程在**第一个窗口显示之后**启动它，前提是“设置 › 通知 › 灵动岛”处于开启状态，并通过标准输入输出与它通信。它的设计原则很明确：**主进程构建整个视图，包括每一个字**；helper 只保存视图、绘制、并把用户操作回报。它不读文件、不开套接字、不访问网络、不申请任何系统权限；stdin 结束（例如 Kettu 退出或崩溃）时它就退出。

#### 显示位置与三种状态

它画在“正在使用的菜单栏”所在屏幕的顶部中间：有刘海时嵌在刘海里；没有刘海时位于菜单栏中央，并从顶部像从刘海一样向下生长。

| 状态 | 触发与内容 |
| --- | --- |
| 折叠（Collapsed） | 有事情需要标记时显示：左边是最紧急一组的 agent 标记（等待、失败、运行中、完成或被计划限额拦住），右边是该组的信号（等待圆点、错误警示、按阶段变化的九点、所有运行调用都卡住时的时钟、未读圆点、限额环）以及大于 1 的计数、运行会话的计划、卡住分钟数或重置日。没有刘海时，同样轮廓的中部显示所属会话标题。失败与完成的标记会一直保留，直到在 Kettu 中读过或打开灵动岛；用尽的限额则每次打开灵动岛后清除一次。 |
| 静止（At rest） | 没有可标记内容时缩回刘海并不绘制。指针停在刘海上或点击仍可打开；没有刘海时不留任何东西，改由菜单栏图标展示会话。 |
| 成长（Grown） | 主进程逐个发送 pop，默认显示 6 秒（完成一轮为 2 秒），除非前台 Kettu 窗口正显示该会话。左侧是标记、右侧是状态，下方是会话与发生的事。权限请求不是 pop：会直接在对应卡片打开灵动岛且不弹键盘，直到最后一个请求被回答或点击别处关闭。 |
| 展开（Expanded） | 指针停留 120 毫秒且移动速度低于 1.2 pt/ms，或发生点击时展开；指针离开 400 毫秒后关闭。等待中的请求只显示该卡片，权限按钮固定为“拒绝”“允许一次”“始终允许”，工具名沿用线程中的叫法；回答后显示 1.2 秒结果，再显示下一张卡片或列表。列表最多四个会话，每行有标题、项目和末尾的一个状态；超过四个时每行只保留进度或时间，六个之后折叠为一行。列表下方是至多三条通知：Kettu 更新、agents 更新和最紧的计划限额，每条一行，带就地操作的按钮或进入 Kettu 的链接。最后是“新建会话”和“打开 Kettu”。面板先以不可见方式完成布局，再用临界阻尼弹簧长到目标高度。点击行会打开它，点击裸露的顶部会打开 Kettu；由点击打开的灵动岛接管键盘，支持 Esc、方向键、Return 和数字键。 |

该窗口是一个位于菜单栏之上的非激活面板，在灵动岛之外的区域让点击穿透；隐藏时从窗口列表消失。它运行期间，主进程不再发送这类通知；只有关闭灵动岛，或它在反复崩溃后停止运行时，通知才恢复。

#### 消息协议

每条消息是一行 UTF-8 JSON，最多 1 MiB。主进程会丢弃 helper 发来的超长或格式错误行，并在连续多条之后重新启动它。协议的两端定义在 `src/main/island/protocol.ts`。

| 方向 | `type` | 携带内容 |
| --- | --- | --- |
| 主进程到 helper | `hello` | `protocol`、Kettu 的 `version`、`locale`、`strings`、`colorMode`、`stuckAfterMs`。 |
| 主进程到 helper | `view` | `seq`、按显示顺序排列的 `rows`、从旧到新的 `requests`、`notices`、`summary`、`focus`。 |
| 主进程到 helper | `change` | `seq`、变化的行与请求、被移除的行与请求、变化后的顺序、通知与摘要、焦点。 |
| 主进程到 helper | `pop` | 行或 null、`kind`、`title`、`body`；没有行时带 `mark`、限额 `percent` 和点击后回传的 `action`。 |
| 主进程到 helper | `answered` | 回答的 `id`，以及 `result`（`answered`、`elsewhere` 或 `failed`）和失败 `message`。 |
| 主进程到 helper | `strings` | `locale` 与 `strings`，随后跟一个完整的 `view`。 |
| 主进程到 helper | `appearance` | `colorMode`。 |
| 主进程到 helper | `quit` | 无内容；一秒后仍在则强制结束。 |
| helper 到主进程 | `ready` | `protocol` 与 helper 的 `version`。 |
| helper 到主进程 | `answer` | 自己的 `id`、`request` 键，以及主进程给出的 `option` id。 |
| helper 到主进程 | `open` | 某行的键，或 null 表示 Kettu 自身。 |
| helper 到主进程 | `openRequest` | 某个 `request` 键，表示在 Kettu 中打开其会话或任务。 |
| helper 到主进程 | `notice` | 通知的键，或 pop 的 `action`；主进程据此行动。 |
| helper 到主进程 | `newSession` | 无内容；Kettu 打开新建会话。 |
| helper 到主进程 | `expanded` | 无内容；主进程让 agents 读取计划限额，最多每分钟一次。 |
| helper 到主进程 | `resync` | 无内容；主进程发送完整 `view`。 |

`change` 的 `seq` 不连续就表示丢了一条消息，helper 会发 `resync` 请求全量视图。这个“序号 + 重同步”机制让面板在长时间运行后仍能自愈，而不需要 helper 自己保存业务状态。

```mermaid
sequenceDiagram
    participant Main as "主进程 island/helper.ts"
    participant Helper as "kettu-island"
    participant User as "用户"

    Main->>Helper: "hello（版本、语言、字符串、颜色模式）"
    Helper-->>Main: "ready（协议版本）"
    Main->>Helper: "view（rows、requests、notices、summary）"
    Helper->>Helper: "布局并绘制面板"
    Main->>Helper: "change（增量行、请求、顺序）"
    Helper-->>Main: "resync（seq 不连续时）"
    Main->>Helper: "view（完整重发）"
    User->>Helper: "点击行 / 权限按钮 / Esc / 数字键"
    Helper-->>Main: "open / answer / newSession"
    Main->>Helper: "answered（结果与状态）"
    Main->>Helper: "quit"
    Helper->>Helper: "结束进程"
```

**图表来源**
- [native/island/README.md:30-79](file://native/island/README.md#L30-L79)
- [src/main/island/helper.ts](file://src/main/island/helper.ts)
- [src/main/island/protocol.ts](file://src/main/island/protocol.ts)

#### 构建、图形资源与调试

`build.mjs` 用 `swiftc -O` 为本机架构、面向 macOS 13 及以上编译 `Sources/*.swift`，其中包含 `generate.mjs` 在构建时生成的 Swift 源码，并复制 `kettu-island` 到目标目录。构建需要 Xcode 或命令行工具，以及仓库依赖（包括 Electron），在非 macOS 平台不执行。

AppKit 的 agent 标记来自 SVG：`generate.mjs` 在构建时用暗色主题和信号使用的设计令牌，从渲染进程的标记组件渲染出 SVG。带有滤镜或遮罩的标记 CoreSVG 画不出来，图标里的狐狸用 CoreSVG 约需 140 毫秒，这两类改由 `rasterize.mjs` 借助仓库内 Electron 的 Chromium 画成 PNG。启动时有一个标记在主线程之外预先绘制，因为 CoreSVG 首次绘制约需 45 毫秒。

开发运行会向 helper 传入 `KETTU_ISLAND_DEBUG`，它是逗号分隔的调试开关：`log` 在每条消息后记录所有行与请求；`answer=allow_once` 对每个新请求按该风格的第一项回答一次，走的正是点击会发送的消息；`expand` 在第一个视图后发送一次 `expanded`；`notch` 让灵动岛始终留在有刘海的屏幕上；`floating` 按无刘海屏幕的样子绘制；`drive` 允许测试脚本在 helper 的 stdin 上发送 `debug` 消息来触发 `expand`、`click`、`collapse` 或 `answer`。打包后的 Kettu 不传任何调试开关。

**章节来源**
- [native/island/README.md:1-101](file://native/island/README.md#L1-L101)
- [native/island/build.mjs](file://native/island/build.mjs)
- [native/island/generate.mjs](file://native/island/generate.mjs)
- [native/island/Sources/main.swift](file://native/island/Sources/main.swift)

### mcp-bridge：MCP 桥

有些 MCP 客户端只会说 stdio，例如 ACP agent；而 Kettu 自己运行的是一个本机回环 MCP 服务。`kettu-mcp-bridge` 就是这两者之间的一次性桥接器，Kettu 为**每个服务各给客户端一个桥**：

- 启动形式为 `kettu-mcp-bridge mcp connect <server> --agent <agent>`。
- 环境里带 `KETTU_MCP_URL`（Kettu 的回环 MCP 服务地址，形如 `http://127.0.0.1:<port>`）和 `KETTU_MCP_TOKEN`（调用方自己的令牌）。
- 桥向 `/bridge/<server>` 发一条 HTTP 请求，要求升级为 `kettu-mcp`，并携带令牌、启动目录和 agent 标识。
- Kettu 回答 `101 Switching Protocols` 后，连接双向承载客户端以换行分隔的 JSON-RPC，内容不做改动。

它只连接回环地址。Kettu 没运行或拒绝连接时，它只向 stderr 写一行并以状态 1 退出；它**从不自行启动 Kettu**。`node native/mcp-bridge/build.mjs <目录>` 用 Cargo 为本机构建并复制到目录。

**章节来源**
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)
- [native/mcp-bridge/src/main.rs](file://native/mcp-bridge/src/main.rs)
- [native/mcp-bridge/build.mjs](file://native/mcp-bridge/build.mjs)

### 通信、打包与签名要求

#### 通信方式总览

| helper | 传输 | 帧/消息边界 | 上限 | 断线语义 |
| --- | --- | --- | --- | --- |
| browser-host | 本机套接字 ⇄ stdin/stdout | 4 字节小端长度前缀 | 1 MiB/帧 | 任一端断开即结束 |
| ios-device | stdio | 4 字节大端长度 + 标签 + 负载 | 协议未另设固定上限，按帧读取 | stdin 关闭即停止串流并退出 0 |
| ios-usb-capture | stdio | 4 字节大端长度 + 标签 + 负载 | 同上 | stdin EOF 后退出 0 |
| island | stdio | 每行一条 JSON | 1 MiB/行 | stdin 结束即退出；连续坏行后重启 |
| mcp-bridge | stdio ⇄ 回环 HTTP 升级连接 | 换行分隔 JSON-RPC | 由 MCP 服务约束 | 连接被拒时写 stderr 并退出 1 |

这些设计反映了一个共同取舍：helper 不保存业务状态、不做重试与重连、不持有凭据；状态归主进程，helper 只做“翻译”和“绘制”。因此主进程崩溃时 helper 会随之退出，而不是变成孤儿进程。

#### 打包

原生二进制**不能放在 `app.asar` 内**：Electron 的 asar 是打包归档，`child_process.spawn` 无法把其中的文件当可执行文件运行。仓库的打包配置用两种方式处理：

- `extraResources` 把 `out/helpers` 复制到应用资源目录的 `helpers/`，当前过滤规则只包含 `kettu-island`。这意味着新增一个需要随包分发的 helper 时，必须同步扩展这条过滤规则，否则运行时会找不到可执行文件。
- `asarUnpack` 解包 `out/main/chunks/router-*.js`，因为会话路由器运行在用户自己的 Node.js 上，而该 Node.js 读不了 `app.asar`。

`extraResources` 里还有托盘图片、可选应用图标和第三方声明，它们都需要以真实文件形式存在。开发运行时，helper 由各自的 `build.mjs` 直接输出到 `out/helpers`，主进程从该目录拉起。

#### 签名

macOS 有两套构建配置：

| 配置 | 签名身份 | hardened runtime | 公证 | 用途 |
| --- | --- | --- | --- | --- |
| `electron-builder.yml` | `-`（ad-hoc） | `false` | `false` | 本地构建与没有签名密钥的发布；ad-hoc 签名让下载的包至少能被 Gatekeeper 提供“仍要打开”。 |
| `electron-builder.mac-signed.yml` | 空（由 `CSC_LINK` 导入 Developer ID Application） | `true` | `true` | 正式发布；`forceCodeSigning` 让没有证书的构建直接失败，而不是发布未签名 App。 |

正式配置继承 `build/entitlements.mac.plist`，并在 App 的 `extendInfo` 中声明 Apple Events、摄像头、麦克风以及桌面、文稿、下载、可移除卷、网络卷的用途说明。对 `kettu-ios-usb-capture` 来说，这些说明和 `com.apple.security.device.camera`、`com.apple.security.device.audio-input` 授权尤其重要：helper 自己不带 `Info.plist` 与 entitlements，系统把采集权限记在启动它的 App 上，因此 helper 必须用与 App 一致的授权签名，否则会在 hardened runtime 下被拒绝。

原生插件走另一套签名：发版清单用 Ed25519 签名，二进制安装前做 SHA-256 校验；详见下一节。

**章节来源**
- [electron-builder.yml:1-30](file://electron-builder.yml#L1-L30)
- [electron-builder.yml:33-70](file://electron-builder.yml#L33-L70)
- [electron-builder.mac-signed.yml:1-24](file://electron-builder.mac-signed.yml#L1-L24)
- [native/ios-usb-capture/README.md:45-63](file://native/ios-usb-capture/README.md#L45-L63)

## native-plugins：原生插件宿主

`src/main/native-plugins` 实现的是“客户端原生插件（Tier 3）”的通用生命周期宿主 `ClientNativePluginHost`。它不负责脚本沙箱，而是负责**把签名的原生二进制安全地装上、启动、守护、更新和回滚**。文件头注释把职责概括为：按操作系统过滤原生插件目录、持久化受管状态 `registry.json`、统一的安装/卸载/启停/回滚、最小净化环境变量与受限 stdio JSON 行帧守护（1 分钟内崩溃 3 次自动停用），以及灵动岛首个试点插件的目录注册与老用户迁移。

### 清单与验签

原生插件不使用脚本插件的 `plugin.json` 扩展命名空间，而是使用**独立签名的发版清单**：

| 项目 | 约束 |
| --- | --- |
| 主清单文件 | 随 Kettu 发版上传的 `native-plugins-manifest.json`。 |
| 独立频道清单 | schema v2 的频道清单，签名域与主程序版本解耦，便于插件单独发版。 |
| 签名算法 | Ed25519。主清单与频道清单各有独立的签名域分隔前缀，防止把一种用途的签名重放到另一种用途。 |
| 规范化 | 递归按字典序序列化 JSON，去掉 `undefined`，确保签名字节在不同运行环境一致。 |
| 签名编码 | 64 字节签名，兼容标准 base64 与 base64url；公钥为原始 32 字节的 base64。 |
| 清单体积 | 最多 512 KiB，最多 64 个插件条目。 |
| 二进制体积 | 单个二进制最多 256 MiB。 |
| 版本号 | 只允许字母、数字、`.`、`_`、`+`、`-`，以字母或数字开头，长度 1 到 64，且不得包含 `..`，防止路径穿越。 |
| 平台与架构 | 平台只接受 `darwin`、`win32`、`linux`，架构只接受 `arm64`、`x64`。 |
| 下载地址 | 必须是 HTTPS，不含用户名、密码、空白、反斜杠或控制字符，长度不超过 2048。 |
| 完整性 | 二进制下载后计算 SHA-256，与清单比对；验签或哈希不通过时严格拒绝写盘与执行。 |
| 安装布局 | 按版本隔离目录，原子落盘；失败的下载可被隔离（quarantine），不会留下半成品。 |
| 下载线路 | 按设置选择镜像优先再回退 GitHub，或只走 GitHub；关闭云服务时禁止触达 Kettu 下载服务。 |
| 兼容性 | 可要求清单与当前 Kettu 版本匹配，否则返回 `version_mismatch`；另有语义化版本比较用于选择兼容频道版本。 |

宿主还维护一个受管状态文件 `registry.json`，记录安装状态、运行状态、已安装版本与上一可用版本；回滚时保留上一版本，清理旧版时绝不删除它。

```mermaid
flowchart TD
    Start(["请求安装/更新"]) --> Fetch["获取签名清单"]
    Fetch --> Verify{"Ed25519 验签通过"}
    Verify -->|否| Reject["untrusted：拒绝写盘"]
    Verify -->|是| Compat{"平台/架构/版本兼容"}
    Compat -->|否| Mismatch["version_mismatch 或跳过"]
    Compat -->|是| Download["镜像或 GitHub 下载二进制"]
    Download --> Hash{"SHA-256 与清单一致"}
    Hash -->|否| Integrity["integrity：拒绝写盘"]
    Hash -->|是| Atomic["按版本目录原子落盘"]
    Atomic --> Register["写入 registry.json"]
    Register --> Spawn["净化环境后 spawn"]
    Spawn --> Guard["stdio 行帧守护与崩溃计数"]
```

**图表来源**
- [src/main/native-plugins/manifest.ts:1-200](file://src/main/native-plugins/manifest.ts#L1-L200)
- [src/main/native-plugins/host.ts:1-8](file://src/main/native-plugins/host.ts#L1-L8)

**章节来源**
- [src/main/native-plugins/manifest.ts:1-200](file://src/main/native-plugins/manifest.ts#L1-L200)
- [src/main/native-plugins/host.ts:1-100](file://src/main/native-plugins/host.ts#L1-L100)

### 权限声明

原生插件清单里的权限以 `NativePluginPermissionInfo` 描述，并由共享层的 `isPluginPermission` 校验。也就是说，原生插件不能自造权限名，只能使用脚本插件同一套白名单（例如 `sessions.summary`、`sessions.content`、`sessions.start`、`tools`、`prompt.attach`、`requests.check`、`requests.answer`、`bots.bridge`、`network.custom`、`kettu.connector` 以及 `network:<domain>` 形式）。宿主在解析清单时即拒绝未知权限，避免原生代码拿到一个“看起来被声明、实际无人执行”的权限。

清单还带有：

- `NativePluginSettingDescriptor`：插件暴露给用户的设置项描述，供设置界面绘制。
- `NativePluginWhereDescriptor`：描述插件适用范围（例如平台与环境），宿主据此过滤目录。
- `NativePluginInstallState`、`NativePluginRunState`：安装状态与运行状态，供渲染进程展示。
- `NativePluginHandshakeFrame`：子进程启动后的握手帧类型；协议版本与行长度上限复用灵动岛协议常量。
- `nativePluginUsesStreamBus`：判断插件是否使用流式总线；使用总线时按 `PLUGIN_STREAM_BUS_PROTOCOL_VERSION` 与随机令牌建立通道，避免把大块数据塞进 JSON 行。

需要强调：原生插件是**用户明确安装的本地可执行程序**，不是沙箱脚本。权限声明约束的是它通过宿主 IPC 能调用的能力，而不是操作系统层面的文件、网络或进程权限；这些仍由操作系统与用户授权决定。签名与哈希校验是防止供应链替换的主要防线。

**章节来源**
- [src/main/native-plugins/host.ts:9-65](file://src/main/native-plugins/host.ts#L9-L65)
- [src/main/native-plugins/manifest.ts:20-45](file://src/main/native-plugins/manifest.ts#L20-L45)

### 加载、调用与守护约束

原生插件子进程的启动被刻意限制到最小：

| 约束 | 具体行为 |
| --- | --- |
| 环境变量 | 不继承用户 shell、Agent 密钥、API Token 或云端凭据。macOS/Linux 只保留 `PATH=/usr/bin:/bin:/usr/sbin:/sbin`、`HOME`、`TMPDIR`；Windows 只保留系统目录与 `PATH`，以及 `SystemRoot`、`COMSPEC`、`USERPROFILE`、`TEMP`、`TMP`。只有显式允许的调试变量（如开发期的灵动岛调试开关）才会透传。 |
| 标准输入输出 | 三条管道：stdin、stdout、stderr；stderr 按 UTF-8 文本读取并写日志。 |
| 行帧 | 一条消息是一行 JSON，最大 1 MiB；根节点必须是对象；`type` 必须是长度 1 到 64 的非空字符串。 |
| 类型白名单 | 宿主可为每个插件传入允许的消息类型集合，白名单之外的类型直接拒绝。 |
| 坏行容忍 | 连续坏行达到 5 条即视为不可信，重启或停用进程。 |
| 崩溃守护 | 60 秒滑动窗口内崩溃 3 次即自动停用，不影响 Kettu 主体。 |
| 重启节奏 | 崩溃后延迟 1 秒重启；退出时最多等待 1 秒，随后强制结束。 |
| 握手 | 子进程启动后需按 `NATIVE_PLUGIN_HANDSHAKE_TYPE` 完成握手，宿主才认为它已就绪。 |
| 调用 | 宿主向 stdin 写一行 JSON；结果从 stdout 的一行 JSON 读回。任何超出上述边界的内容都不会被当作合法调用。 |
| 生命周期 | 安装、卸载、启用、停用、重启、检查更新、更新、回滚都由宿主统一编排；卸载会删除受管目录与状态。 |

这些约束的共同目标是：即使原生插件本身有缺陷或恶意，它也只能在“受限环境 + 受限消息”的笼子里运行，不能借 Kettu 的进程环境拿到用户密钥，也不能用超大消息拖垮主进程。

```mermaid
stateDiagram-v2
    [*] --> NotInstalled
    state "未安装" as NotInstalled
    state "安装中" as Installing
    state "已安装未运行" as Installed
    state "运行中" as Running
    state "已停用" as Disabled
    state "已卸载" as Removed

    NotInstalled --> Installing : "用户安装"
    Installing --> Installed : "验签与哈希通过"
    Installing --> NotInstalled : "untrusted / integrity / network"
    Installed --> Running : "启用或首次使用"
    Running --> Installed : "正常退出或用户停用"
    Running --> Disabled : "60 秒内崩溃 3 次"
    Disabled --> Running : "用户重新启用"
    Installed --> Installing : "更新或回滚"
    Installed --> Removed : "卸载"
    Disabled --> Removed : "卸载"
```

**图表来源**
- [src/main/native-plugins/host.ts:30-198](file://src/main/native-plugins/host.ts#L30-L198)
- [src/main/native-plugins/manifest.ts:1-80](file://src/main/native-plugins/manifest.ts#L1-L80)

**章节来源**
- [src/main/native-plugins/host.ts:76-198](file://src/main/native-plugins/host.ts#L76-L198)
- [src/main/native-plugins/manifest.ts:1-100](file://src/main/native-plugins/manifest.ts#L1-L100)

### IPC 通道

渲染进程通过 8 个标准通道管理原生插件。所有通道都走主进程统一的安全门禁（受信任页面、权限检查、窗口就绪），并拒绝来自不可信页面、浮层或 DevTools 的调用。参数在进入宿主前做严格类型校验：

| 通道 | 参数个数 | 参数校验 | 作用 |
| --- | --- | --- | --- |
| `native-plugins:list` | 0 | 无 | 列出原生插件及状态快照。 |
| `native-plugins:install` | 1 | 插件 ID 必须合法 | 安装指定插件。 |
| `native-plugins:uninstall` | 1 | 插件 ID 必须合法 | 卸载。 |
| `native-plugins:set-enabled` | 2 | 插件 ID 合法、启用值为布尔 | 启用或停用。 |
| `native-plugins:restart` | 1 | 插件 ID 必须合法 | 重启。 |
| `native-plugins:check-updates` | 1 | 缺省或合法插件 ID | 检查插件更新。 |
| `native-plugins:update` | 1 | 插件 ID 必须合法 | 更新到兼容版本。 |
| `native-plugins:rollback` | 1 | 插件 ID 必须合法 | 回滚到上一可用版本。 |

插件 ID 由共享层的 `isNativePluginId` 校验，防止路径穿越或类型注入。IPC 层只依赖宿主能力的子集（列表、安装、卸载、启停、重启、检查更新、更新、回滚），便于单测替换与最小暴露。

**章节来源**
- [src/main/native-plugins/ipc.ts:1-62](file://src/main/native-plugins/ipc.ts#L1-L62)
- [src/main/native-plugins/host.ts:9-30](file://src/main/native-plugins/host.ts#L9-L30)

### 与灵动岛的协作关系

灵动岛是原生插件机制的第一个试点，二者关系体现在四个层面：

1. **身份**：宿主用常量 `DYNAMIC_ISLAND_PLUGIN_ID` 识别官方灵动岛插件；安装后使用磁盘上的真实体积更新默认预估体积（默认值约为 1.36 MB）。
2. **协议复用**：原生插件的 stdio 守护复用 `src/main/island/protocol.ts` 的 `ISLAND_PROTOCOL` 与 `MAX_LINE_BYTES`，因此灵动岛既可由主进程直接拉起，也可作为受管原生插件运行，消息边界一致。
3. **目录与迁移**：宿主负责灵动岛的目录注册与老用户平滑迁移。对于本地开发或随包产物，安装时可以从 `out/helpers/kettu-island` 或 `resources/helpers/kettu-island` 取文件；只有在“受信任的随包目录、且清单没有远端签名哈希”时，才允许用本地实测 SHA-256 与体积装入，网络下载永远不会启用这条捷径。
4. **安装与更新策略**：可优先使用随包文件（离线或本地模式），也可优先走网络下载、失败再回退随包；更新与回滚会切换版本目录，但协议与视图结构不变，主进程无需区分“内置”与“插件化”的灵动岛。

换句话说，灵动岛的产品能力仍由主进程构建视图、helper 绘制并回报；原生插件机制只是在**分发、签名、安装、守护与回滚**上接管它，不改变它与主进程的 JSON 行协议。

**章节来源**
- [src/main/native-plugins/host.ts:1-70](file://src/main/native-plugins/host.ts#L1-L70)
- [src/main/native-plugins/manifest.ts:1-130](file://src/main/native-plugins/manifest.ts#L1-L130)
- [native/island/README.md:1-15](file://native/island/README.md#L1-L15)

## packages/plugin-api：版本 1 的全局 kettu 契约

`packages/plugin-api` 不是运行时代码，而是**插件脚本的类型契约**：`index.d.ts` 定义脚本能看到的全局 `kettu`、全部调用与事件；`README.md` 解释权限、生命周期与各处限制；`sample/` 是一个完整可校验的插件；`tsconfig.json` 把示例脚本按严格模式检查。包是私有的、不发布，版本 1.0.0，`types` 指向 `index.d.ts`，采用 MIT 许可，因此插件作者可以把类型复制到自己的仓库。

### 全局对象与版本规则

插件脚本在自己的 QuickJS 沙箱中运行，只暴露一个全局 `kettu`：

| 成员 | 类型签名 | 语义 |
| --- | --- | --- |
| `kettu.call` | 泛型 `call<N extends keyof KettuCalls>(name: N, ...args: KettuCalls[N]['args']): Promise<KettuCalls[N]['result']>` | 按名称调用宿主能力，参数与返回值由 `KettuCalls` 精确推导。调用未声明的权限时失败，错误中会指出权限名。 |
| `kettu.on` | 泛型 `on<N extends keyof KettuEvents>(name: N, listener: (payload: KettuEvents[N]) => ...): () => void` | 订阅事件；返回一个移除监听器的函数。钩子监听器可以返回值或 Promise，普通事件忽略返回值。 |

除此之外，脚本还拥有 `console`（每个方法的输出进入 Kettu 日志并带插件名）、CommonJS 的 `module` / `exports`（用于导出工具函数）、`setTimeout` / `clearTimeout`。Kettu 的其他部分不可达：脚本不能运行命令、读项目文件、申请系统权限、读 Agent 或 GitHub 凭据、访问其他插件的数据，也不能操作 Kettu 窗口。

版本规则是**只增不改**：插件在清单里用 `api` 声明所写的 API 主版本（当前为 1）。同一版本内只添加调用与事件，不修改或删除；任何破坏性变化都必须开新版本，旧版本在 Kettu 仍列出期间继续可用。

```mermaid
classDiagram
    class Kettu {
        +call(name, args) Promise
        +on(name, listener) Function
    }
    class KettuCalls {
        +api.version
        +app.locale
        +app.colorMode
        +settings.get
        +settings.secret
        +storage.get
        +storage.set
        +storage.delete
        +storage.keys
        +network.fetch
        +network.download
        +sessions.list
        +sessions.read
        +sessions.start
        +sessions.send
        +requests.answer
    }
    class KettuEvents {
        +app.locale
        +app.colorMode
        +settings.changed
        +session.beforeSend
        +session.permissionRequested
        +view.data
        +view.action
        +action.run
        +mention.search
        +mention.content
        +link.card
        +channel.notice
    }
    class KettuHookResults {
        +session.beforeSend
        +session.permissionRequested
        +view.data
        +view.action
        +action.run
        +mention.search
        +mention.content
        +link.card
    }
    Kettu --> KettuCalls : "按名称调用"
    Kettu --> KettuEvents : "订阅"
    KettuEvents --> KettuHookResults : "钩子的返回值"
```

**图表来源**
- [packages/plugin-api/index.d.ts:1-6](file://packages/plugin-api/index.d.ts#L1-L6)
- [packages/plugin-api/index.d.ts:201-611](file://packages/plugin-api/index.d.ts#L201-L611)
- [packages/plugin-api/index.d.ts:1062-1437](file://packages/plugin-api/index.d.ts#L1062-L1437)

**章节来源**
- [packages/plugin-api/README.md:1-14](file://packages/plugin-api/README.md#L1-L14)
- [packages/plugin-api/index.d.ts:1-6](file://packages/plugin-api/index.d.ts#L1-L6)
- [packages/plugin-api/index.d.ts:1290-1310](file://packages/plugin-api/index.d.ts#L1290-L1310)

### 权限

清单在 `extensions["sh.kettu"].permissions` 中申请权限；脚本只能使用用户为已安装版本同意的权限所对应的调用。缺少权限时调用失败，错误会指出权限名。

| 权限 | 风险 | 覆盖的调用与能力 |
| --- | --- | --- |
| 无 | — | `api.version`、`app.locale`、`app.colorMode`、`settings.get`、`settings.secret`、`storage.*`、`random.bytes`、`status.set`；视图与 Search actions 的钩子也不需要权限。 |
| `network:<domain>`、`network:*.<d>` | 普通 | 对该主机或 `<d>` 下任意主机的 `network.fetch`、`network.download`；默认端口 HTTPS、不跟随重定向、禁止本机与私网地址。 |
| `network.custom` | 普通 | 放行用户在插件 URL 设置项或 Bot 渠道连接 URL 字段中显式配置的来源，可支持 `http://`、自定义端口与本机/私网地址，仍不跟随重定向。 |
| `sessions.summary` | 普通 | `sessions.list` 以及只带会话摘要的事件。 |
| `sessions.content` | 高 | `sessions.read`，以及事件里的正文、工具标题、通知内容。 |
| `sessions.start` | 高 | `sessions.start`、`sessions.send`。 |
| `tools` | 普通 | 清单 `tools` 声明的工具，供各 Agent 调用。 |
| `requests.answer` | 高 | `requests.answer`，以及渠道通知中转给插件的权限请求的命令与路径。 |
| `prompt.attach`、`requests.check` | 谨慎 | `session.beforeSend` 与 `session.permissionRequested` 两个钩子；`prompt.attach` 还覆盖 `@` 提及来源。 |
| `bots.bridge` | 普通 | Bot 渠道的 `bots.*` 调用与 `botChannel.*` 事件。 |
| `kettu.connector` | 普通 | `connector.session`，取得 Kettu Cloud Connector 的端点、主机与账户令牌。 |

权限是**逐版本同意**的：安装或更新时用户看到的是该版本申请的权限集合。脚本无法在运行时“临时申请”权限；缺少声明只能通过更新清单并让用户重新同意来解决。

**章节来源**
- [packages/plugin-api/README.md:12-30](file://packages/plugin-api/README.md#L12-L30)
- [packages/plugin-api/index.d.ts:1390-1410](file://packages/plugin-api/index.d.ts#L1390-L1410)

### 调用清单

下表按用途列出 `KettuCalls` 的主要调用。所有参数与返回值都以 `index.d.ts` 为准；这里说明语义与限制。

| 调用 | 权限 | 参数 | 返回值与说明 |
| --- | --- | --- | --- |
| `api.version` | 无 | 无 | 当前 Kettu 支持的最新插件 API 版本号。 |
| `app.locale` | 无 | 无 | 界面语言标签 `PluginLocale`，内建英文与简体中文，随语言包扩展。 |
| `app.colorMode` | 无 | 无 | 窗口颜色模式 `light` 或 `dark`；无窗口时为 `null`。 |
| `settings.get` | 无 | `key` | 清单声明的某项设置的当前值（字符串或布尔），未设置时为默认值；对未声明的键或 secret 调用会失败。 |
| `settings.secret` | 无 | `key` | 清单声明的 secret 值；未设置时为 `null`。 |
| `random.bytes` | 无 | `length`（1 到 256 的整数） | 系统加密随机源的字节，以小写十六进制表示，长度为 `2 * length`。沙箱没有其他随机源，`Math.random` 不适合生成密钥。 |
| `status.set` | 无 | `text` 或 `null` | 在插件名下方显示一行状态，最多 120 字符；换行与连续空格折叠为一个空格；null 或空串清除。它不会改变 Kettu 判定的插件状态（就绪、需要设置、已关闭、崩溃停止）。 |
| `storage.get` | 无 | `key` | 任意 JSON 值；未设置时为 `null`。 |
| `storage.set` | 无 | `key`、`value` | 写入一个 JSON 值；总存储不超过 256 KB、1000 个键、键名不超过 128 字符。 |
| `storage.delete` | 无 | `key` | 删除一个键。 |
| `storage.keys` | 无 | 无 | 所有键，已排序。 |
| `network.fetch` | `network:<domain>` 或 `network.custom` | `url`、可选 `init` | 发起 HTTP 请求，返回 `status`、小写头名（重复头以 `, ` 连接）和最多 256 KB 的 UTF-8 文本。支持 GET、HEAD、POST、PUT、PATCH、DELETE、MKCOL、PROPFIND，默认 GET；`body` 最多 256 KB，不能用于 GET/HEAD；超时 1,000 到 60,000 毫秒，默认 20,000。Kettu 自己设置 Host、Content-Length 等连接头。 |
| `network.download` | 同上 | `url`、可选 `init` | 发起 GET 并把响应体暂存在宿主，单文件最多 10 MB。`2xx` 返回 `{ handle, size }`，非 `2xx` 返回最多 4 KB 的文本作为 `body`。超时默认 60,000 毫秒。 |
| `sessions.list` | `sessions.summary` | 可选 `project`、`includeArchived`、`limit` | 侧边栏列出的会话，最新在前；每项是 `SessionInfo`（不含会话正文）。 |
| `sessions.read` | `sessions.content` | `id`、可选 `before`、`limit` | 会话的轮次，最新在前，默认 5 条、最多 20 条；返回总数、轮次与更早内容的分页游标。轮次含用户消息与 Agent 回答，过长时从开头截断。 |
| `sessions.start` | `sessions.start` | `prompt`、可选 `project`、`agent`、`mode`、`title` | 在用户的项目中启动会话；省略 `project` 时使用临时草稿目录。模式不会宽于 Auto；同时最多 3 个、每天最多启动 10 个。 |
| `sessions.send` | `sessions.start` | `id`、`text` | 只向本插件启动的会话发送消息；返回投递状态 `sent`、`queued`、`steered` 或 `interrupted`。 |
| `requests.answer` | `requests.answer` | `request`、`decision`（`allow_once` 或 `deny`）、可选 `from` | 把用户在别处给出的回答转达给一个等待中的权限请求。只能回答 `channel.notice` 告知过的普通权限请求，且不能“始终允许”；问题、计划和多步命令不能这样回答。`from` 最多 60 字符，线程会显示该来源与插件名。 |
| `network.ws.open` | `network:<domain>` 或 `network.custom` | `url`、可选 `headers`、`protocols` | 打开由宿主托管的 WebSocket，每个插件最多 4 个。 |
| `network.ws.send` | 同上 | `id`、`data`、可选 `encoding`（`text` 或 `base64`） | 发送文本或二进制帧。 |
| `network.ws.close` | 同上 | `id`、可选 `code`、`reason` | 关闭连接。 |
| `bots.list` / `bots.inbound` / `bots.channelStatus` / `bots.credentials` | `bots.bridge` | 见类型定义 | 双向 Bot 渠道的列表、入站归一化、连接状态与凭据读取；由 Kettu 的 Bot 路由处理配对、去重、`@handle` 路由与护栏。 |
| `connector.session` | `kettu.connector` | 无 | Kettu Cloud Connector 的当前端点、`hostId` 与账户令牌。 |

```mermaid
sequenceDiagram
    participant Script as "插件脚本"
    participant Sandbox as "QuickJS 沙箱"
    participant Host as "插件宿主"
    participant Main as "Kettu 主进程"

    Script->>Sandbox: "kettu.call('network.fetch', url)"
    Sandbox->>Host: "名称、参数（JSON）"
    Host->>Host: "校验 API 版本、权限声明、参数"
    alt 未声明权限
        Host-->>Sandbox: "错误，指出缺少的权限名"
    else 已授权
        Host->>Main: "执行宿主能力"
        Main-->>Host: "结果或错误"
        Host-->>Sandbox: "可序列化结果"
    end
    Sandbox-->>Script: "Promise 完成"
```

**图表来源**
- [packages/plugin-api/index.d.ts:201-611](file://packages/plugin-api/index.d.ts#L201-L611)
- [packages/plugin-api/README.md:12-30](file://packages/plugin-api/README.md#L12-L30)

**章节来源**
- [packages/plugin-api/index.d.ts:201-611](file://packages/plugin-api/index.d.ts#L201-L611)
- [packages/plugin-api/README.md:1-50](file://packages/plugin-api/README.md#L1-L50)

### 工具

有 `tools` 权限的插件在清单的 `tools` 里声明工具：名称、描述与参数结构。参数以 JSON Schema 的子集表达，属性类型只能是 `string`、`number`、`integer`、`boolean`，可带 `description`、`enum`、`minimum`、`maximum`，`inputSchema` 必须是对象、可声明必填项，并禁止额外属性。

脚本以**同名导出函数**实现工具，参数作为一个对象传入，已按声明的结构校验；返回值是 Agent 读到的文本：字符串原样使用，其他值序列化为 JSON。脚本抛错、崩溃或超过时间上限都会变成 Agent 读到的错误，Agent 不会无限等待。

Kettu 把每个工具以 `<plugin>__<tool>` 的名字列在自己的 MCP 服务上，供所有 Agent 使用；调用前像普通工具一样询问用户。插件关闭或卸载时工具随之消失。

**章节来源**
- [packages/plugin-api/README.md:30-42](file://packages/plugin-api/README.md#L30-L42)
- [packages/plugin-api/index.d.ts:1310-1350](file://packages/plugin-api/index.d.ts#L1310-L1350)
- [packages/plugin-api/index.d.ts:1150-1185](file://packages/plugin-api/index.d.ts#L1150-L1185)

### 设置与存储

清单的 `settings` 声明插件设置项，Kettu 在 Marketplace 的插件页绘制，并把它们列给 Agent；Agent 可以修改除 secret 之外的所有设置。类型包括：

| 类型 | 说明 |
| --- | --- |
| `boolean` | 开关。 |
| `string` | 短文本。 |
| `select` | 选项列表，每项有值与该语言的标题。 |
| `secret` | 密钥，保存在系统钥匙串，界面只显示“已设置/未设置”，不能有默认值。 |
| `url` | URL 文本，可用于 `network.custom` 的来源白名单。 |

`required: true` 只允许用于 `string`、`url`、`secret`；为空时 Kettu 把插件标为“需要设置”，并在插件页提示。脚本用 `settings.get` 读普通值、用 `settings.secret` 读密钥；设置变化时收到 `settings.changed` 事件，其中 secret 的 `value` 永远为 `null`，脚本需自行再读一次。

每个插件还有自己的小型存储：`storage.get`、`storage.set`、`storage.delete`、`storage.keys`。上限是 256 KB JSON 与 1000 个键，随插件卸载而删除。它适合保存游标、上次运行时间、短期缓存等；不适合保存大文件或密钥。

**章节来源**
- [packages/plugin-api/README.md:30-52](file://packages/plugin-api/README.md#L30-L52)
- [packages/plugin-api/index.d.ts:1345-1389](file://packages/plugin-api/index.d.ts#L1345-L1389)

### 下载与网络

`network.fetch` 最多返回 256 KB 文本，适合 API 调用。需要文件（例如聊天消息里的照片）时使用 `network.download`：

- 只发 GET，目标必须是 `network.fetch` 能到达的地址。
- 响应体最多 10 MB，保存在宿主；脚本拿到 `{ status, headers, file }`，`2xx` 时 `file` 为 `{ handle, size }`。
- 句柄只能使用一次，只属于下载它的插件，有效期 5 分钟，或到脚本卸载为止。
- 一个插件最多同时持有 10 个下载文件，总计 64 MB；可以把它以 `{ name, handle }` 的形式放进 `bots.inbound` 的 `files`，由 Bot 渠道消费后释放。
- 小文件仍可以 `{ name, base64 }` 直接发送，但会计入单次调用 1 MB 的 JSON 总量。
- 下载与请求都不跟随重定向；默认只允许默认端口的 HTTPS，且禁止本机/私网地址；`network.custom` 只放行用户在设置项或 Bot 渠道 URL 字段中明确配置的来源。

**章节来源**
- [packages/plugin-api/README.md:54-63](file://packages/plugin-api/README.md#L54-L63)
- [packages/plugin-api/index.d.ts:47-96](file://packages/plugin-api/index.d.ts#L47-L96)
- [packages/plugin-api/index.d.ts:500-540](file://packages/plugin-api/index.d.ts#L500-L540)

### 事件与钩子

Kettu 只把事件发给在清单 `extensions["sh.kettu"].events` 中**点名**它、且拥有对应权限的插件；插件脚本只因某个声明的事件发生而被唤醒。事件按发生顺序送达，除钩子外不等待监听器。事件只来自用户实际工作的会话，不包含 routine 运行、工作流步骤会话或子代理会话。

| 事件 | 权限 | 负载与行为 |
| --- | --- | --- |
| `app.locale` | 无 | `locale`：界面语言变化。 |
| `app.colorMode` | 无 | `colorMode`：颜色模式变化。 |
| `settings.changed` | 无 | `key`、`secret`、`value`；secret 的值永远为 null。 |
| `session.started` | `sessions.summary` | 会话进入侧边栏，负载为 `SessionInfo`。 |
| `session.beforeSend` | `prompt.attach` | **钩子**：用户消息即将发给 Agent（Kettu 命令已展开，Agent 自己的命令不触发）。监听器可返回 `attach` 附件数组追加到消息，不能修改用户原文；500 毫秒内未完成（含插件加载）即跳过。进入运行中回合的消息不提供。 |
| `session.permissionRequested` | `requests.check` | **钩子**：Agent 在使用工具前、询问用户前触发。监听器只能返回 `deny` 及理由，其他返回、错误或迟到都交回用户。Full access 模式不发送，问题、计划与 MCP 服务器请求也不发送。同样 500 毫秒期限。 |
| `session.toolFinished` | `sessions.summary` | 工具调用完成或失败；`title` 需要 `sessions.content`。 |
| `session.turnEnded` | `sessions.summary` | 回合结束，`outcome` 为停止原因或 `error`，并带 `durationMs`。 |
| `session.needsUser` | `sessions.summary` | 有请求或错误等待用户。 |
| `session.pullRequestChanged` | `sessions.summary` | 会话的 PR 被打开，或状态/检查变化；`previous` 在刚打开时为 null。 |
| `task.stepStarted` / `task.stepEnded` | `sessions.summary` | 工作流任务步骤开始/结束，只含任务与步骤元数据，不含正文、笔记或报告。 |
| `autofix.changed` | `sessions.summary` | AutoFix 观察的阶段或状态变化。 |
| `channel.notice` | 无（内容受 `sessions.content` 限制） | Kettu 通知被用户送到插件声明的渠道；Kettu 自己的通知先完成，监听器 2 秒内未完成即停止，渠道不会拖慢通知。未在插件页选择通知类型前不会发送。 |
| `view.data` | 无 | **钩子**：清单声明的视图被打开或刷新。第一个返回数据的监听器生效，按视图类型返回数据；可花 30 秒。 |
| `view.action` | 无 | **钩子**：视图的某个动作执行。第一个返回结果的监听器决定界面；返回空表示成功；除非另开视图，否则重新读取当前视图。 |
| `action.run` | 无 | **钩子**：Search 动作执行，返回规则与 `view.action` 相同；`open` 只能指向标记为 pane 的视图。 |
| `mention.search` | `prompt.attach` | **钩子**：用户在输入框键入 `@`。第一个返回条目的监听器生效，最多 20 条；3 秒未完成即跳过，菜单不等待。 |
| `mention.content` | `prompt.attach` | **钩子**：含提及项的消息即将发送。第一个返回文本的监听器把内容作为插件附件加入消息；5 秒未完成则消息带一行“该项未能加入”。 |
| `link.card` | `network:<host>` | **钩子**：回复中出现清单声明的链接。第一个返回卡片的监听器生效，3 秒未完成或抛错则保持普通链接；卡片图片可来自 base64 或已授权 HTTPS，失败时静默省略。 |
| `botChannel.start` / `stop` / `reply` / `test` | `bots.bridge` | Bot 渠道连接生命周期与回复投递；`test` 在草稿凭据阶段用来校验并返回身份。 |
| `network.ws.open` / `message` / `close` / `error` | `network` 权限 | 宿主托管 WebSocket 的生命周期。 |

钩子的返回值类型由 `KettuHookResults` 约束：`session.beforeSend` 返回 `{ attach?: Attachment[] }`；`session.permissionRequested` 返回 `{ deny: string }`；`view.*` 与 `action.run` 返回对应的数据或结果；`mention.*` 返回条目或内容；`link.card` 返回卡片。

**章节来源**
- [packages/plugin-api/README.md:85-131](file://packages/plugin-api/README.md#L85-L131)
- [packages/plugin-api/index.d.ts:918-1100](file://packages/plugin-api/index.d.ts#L918-L1100)
- [packages/plugin-api/index.d.ts:1150-1185](file://packages/plugin-api/index.d.ts#L1150-L1185)

### 视图与面板

清单在 `views` 中声明视图，每项有 `id`、`kind`（`list`、`detail`、`form`、`actions`）、按语言给出的 `title`，以及可选的 `description` 与 `icon`。声明视图的插件必须带脚本。打开视图会唤醒脚本，脚本在 `view.data` 钩子里按类型返回数据；用户执行动作时进入 `view.action` 钩子。两者都不需要权限。

Kettu 校验返回值并用**自己的组件**绘制，桌面端与 Web 客户端一致；脚本只提供数据，永远不直接画界面。返回值不合规、脚本抛错或 30 秒内未完成，只会在该视图内显示错误。抛出的 `Error` 会以纯文本显示其消息（截断到 300 字符），所以错误消息应当说明用户能做什么。

| `kind` | 数据 |
| --- | --- |
| `list` | `rows`，每行有标题、副标题、图标、徽章、末尾数字与动作；可带 `empty` 空状态。 |
| `detail` | 标题、副标题、图标、徽章、最多 50 个字段（值最多 500 字符，保留换行），以及最多 20,000 字符的 Markdown `body`；不绘制 HTML。 |
| `form` | 开关、选项、文本字段，最多 30 个；外加一个 `submit` 动作。文本最大长度默认 500、最多 2,000；必填项为空时不能提交。 |
| `actions` | 一行文本（保留换行，最多 500 字符）与 1 到 12 个按钮，每行一个。 |

通用限制与行为：

- 每种视图都可带 `scope`（最多 4 段、每段 80 字符）和底部最多 12 个动作。
- 动作有 `label`（最多 60 字符）、可选图标、描述、`primary`、`destructive`、确认文案、禁用状态，以及 `open`（跳到同插件另一个视图，可带参数）。
- 同一个列表中动作 `id` 唯一，最多一个 `primary`；`destructive` 动作执行前会确认。
- 列表最多 200 行，超出丢弃；其他列表超出各自上限则整体拒绝。文本按各自上限截断；未知图标被忽略；未来版本新增的字段被忽略。
- 视图参数最多 8 项、每项 200 字符；行的 `id` 最多 128 字符且列表内唯一。

**面板（pane）**：带 `"pane": true` 的视图同时是一个面板，侧边栏按标题与插件图标列出它，并在会话侧边面板中以标签页打开，绘制方式与普通视图相同。打开时同样走 `view.data`；插件被关闭或卸载后，该面板显示对应视图的错误。

**插件页（page）**：带 `"page": true` 的视图只出现在 Marketplace 的插件主页，用于展示插件状态、测试或连接情况，从不出现在会话中。一个视图不能同时是 pane 与 page。插件主页还会把 Search 动作列为这些视图旁边的按钮。

**章节来源**
- [packages/plugin-api/README.md:133-155](file://packages/plugin-api/README.md#L133-L155)
- [packages/plugin-api/index.d.ts:630-770](file://packages/plugin-api/index.d.ts#L630-L770)
- [packages/plugin-api/index.d.ts:1350-1375](file://packages/plugin-api/index.d.ts#L1350-L1375)

### Search actions

清单的 `actions` 声明搜索/命令面板动作：`id`、按语言的 `title`（最多 60 字符），可选 `description` 与 `icon`。Search 会把它们放在以插件命名的一组里。执行动作会唤醒脚本并调用 `action.run` 监听器，不需要权限；返回规则与 `view.action` 相同：

- 返回空表示执行成功。
- `notice` 显示一条提示。
- `error` 拒绝执行并显示原因。
- `open` 指向插件的某个 pane，在当前会话的侧边面板中打开。

声明动作的插件必须带脚本。示例清单同时声明了按语言覆盖标题的动作与固定标题的动作，可作为写法参考。

**章节来源**
- [packages/plugin-api/README.md:155-170](file://packages/plugin-api/README.md#L155-L170)
- [packages/plugin-api/sample/plugin.json:64-75](file://packages/plugin-api/sample/plugin.json#L64-L75)

### 提及、链接与通知渠道

这三类能力都由清单声明、由脚本的钩子应答，适合把外部系统的数据带进输入框、回复或通知。

**提及（mentions）**：清单声明 `@` 菜单来源，每项有 `id`、按语言的标题与可选图标；需要 `prompt.attach` 与脚本。用户键入 `@` 时脚本回答 `mention.search`，最多 20 项；菜单把它们放在项目文件旁边、以插件命名的一组里，且从不等待。选中项写成 `@word` 并以 chip 显示。消息发送时脚本回答 `mention.content`，给出 Agent 读到的文本，线程在消息下方显示为插件附件；未及时回答的项会被告知“已省略”。一条消息最多 10 项、合计 48,000 字符；单项内容最多 16,000 字符。

**链接（links）**：清单声明链接种类，每项有 `id`、`patterns` 与可选图标。模式形如 `https://host/path`：路径段可以是字面量、`*`（任意一段）、`{name}`（脚本会收到匹配值）、最后 `**`（其余部分）；主机可以是名字或 `*.name`。模式只能指向插件持有 `network:` 权限的主机，因此插件只会收到它被允许连接的主机地址。回复中的链接由 `link.card` 钩子返回卡片；在此之前或未返回时保持普通链接。卡片支持 `summary`、`grid`、`media-row`、`media-banner`、`reference` 五种模板，默认 `summary`；图片可以是 base64 PNG/JPEG/WebP `data:` URL（最多 512 KB），或已授权主机上的 `https://` 图片，由 Kettu 在宿主下载、校验魔数并转码，失败的图片静默省略而不使卡片失败。3 秒未完成或抛错则链接保持普通，抛错消息在悬停时以纯文本显示（截断 300 字符）。

**通知渠道（channels）**：声明了脚本的插件可在 `channels` 中声明单向通知渠道，每项有 `id`、标题与可选描述。用户在插件页选择哪些 Kettu 通知进入该渠道，默认全不选。通知以 `channel.notice` 事件到达脚本，带渠道、类型与标题；正文与所属会话只有 `sessions.content` 权限才提供，否则标题只是该类型的通用标题。投递在插件的队列中等待，并受调用时间上限约束，所以慢渠道不会拖慢 Kettu 自己的通知。

**章节来源**
- [packages/plugin-api/README.md:163-200](file://packages/plugin-api/README.md#L163-L200)
- [packages/plugin-api/index.d.ts:770-900](file://packages/plugin-api/index.d.ts#L770-L900)
- [packages/plugin-api/index.d.ts:1390-1410](file://packages/plugin-api/index.d.ts#L1390-L1410)

### 脚本生命周期与限制

**唤醒与加载**：第一个唤醒插件的东西会把脚本加载进沙箱——清单声明的某个事件、视图、Search 动作、提及来源、链接种类、工具或通知渠道。加载会从脚本顶部执行，因此监听器之外的代码每次加载都会重新运行。加载后沙箱在调用之间保持存活，变量与待触发的定时器都在，直到发生以下情况之一：

- 插件被关闭、卸载、更新、回滚或从目录重新加载；
- 脚本超过限制：一次调用、监听器或定时器回调运行过久不让出（2 秒；两个必须在 500 毫秒内回答的钩子为 500 毫秒），或内存超过 64 MB。一分钟内出现三次这样的停止，插件会被关闭，直到用户再次开启；
- Kettu 的插件宿主或 Agent 宿主重启（App 退出、更新或崩溃）。

空闲不会卸载脚本；定时器既不会让脚本保持加载，也不会让它被卸载：只有没有任何脚本加载时 Kettu 才停止插件宿主。因此用 `setTimeout` 轮询的脚本可以依赖“在上述情况发生前保持加载”，但不能依赖更多。沙箱被丢弃时定时器与内存一起消失，监听器无法预知；被丢弃的脚本只有在其声明的某个触发再次发生时才会重新运行。需要长期工作的脚本应从声明的触发器里启动定时器，把恢复所需状态放进 `storage`，并在加载时读回。一个脚本最多有 256 个待触发定时器与 256 个未回答调用。

与调度相关的关键限制汇总：

| 项目 | 上限 |
| --- | --- |
| 普通调用/监听器/定时器单次不让出 | 2 秒 |
| `session.beforeSend`、`session.permissionRequested` 回答 | 500 毫秒 |
| 视图数据/动作、Search 动作 | 30 秒 |
| `mention.search` | 3 秒 |
| `mention.content` | 5 秒 |
| `link.card` | 3 秒 |
| `channel.notice` 监听器 | 2 秒 |
| 内存 | 64 MB |
| 一分钟内停止次数 | 3 次即关闭插件 |
| 待触发定时器 | 256 |
| 未回答调用 | 256 |
| JSON 行/单次调用载荷 | 1 MB |
| 下载文件 | 10 MB/个，10 个，合计 64 MB，句柄 5 分钟 |
| `network.fetch` 文本 | 256 KB |
| 存储 | 256 KB，1000 键，键名 128 字符 |
| 状态行 | 120 字符 |
| 随机字节 | 1 到 256 |

**章节来源**
- [packages/plugin-api/README.md:63-84](file://packages/plugin-api/README.md#L63-L84)
- [packages/plugin-api/README.md:201-216](file://packages/plugin-api/README.md#L201-L216)

### 清单类型

`KettuPluginExtension` 描述 `plugin.json` 中 `extensions["sh.kettu"]` 的完整结构。顶层 `PluginManifest` 还包含 `$schema`、`name`、`displayName`、`version`、`description`、作者、主页、仓库、许可证、关键词等字段。

| 字段 | 说明 |
| --- | --- |
| `format` | 扩展格式版本，固定为 1。 |
| `kettu` | 可选的 Kettu 版本 semver 范围。 |
| `category` | 可选分类（bots、notifications、devtools、productivity、integration、desktop 等）。 |
| `title` / `description` | 按语言覆盖插件标题与简介。 |
| `script` | 打包后的 QuickJS 沙箱脚本相对路径，必须以 `./` 开头。 |
| `api` | 脚本请求的插件 API 主版本；声明脚本时必填，当前为 1。 |
| `permissions` | 细粒度白名单权限列表。 |
| `events` | 需要唤醒脚本的事件与钩子名列表。 |
| `settings` | 插件主页展示的设置项。 |
| `tools` | 暴露给 Agent 的工具定义（需 `tools` 权限）。 |
| `views` | 声明式视图（pane 或 page）。 |
| `actions` | Search/命令面板动作。 |
| `mentions` | 输入框 `@` 来源（需 `prompt.attach`）。 |
| `links` | 回复内链识别与悬停卡片（域名需在 `network:` 权限内）。 |
| `channels` | 单向通知渠道。 |
| `botChannels` | 双向 Bot 渠道（需 `bots.bridge`）。 |
| `syncBackend` | 可插拔 E2EE 云同步存储后端声明（需脚本）。 |

**章节来源**
- [packages/plugin-api/index.d.ts:1350-1437](file://packages/plugin-api/index.d.ts#L1350-L1437)
- [packages/plugin-api/sample/plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)

### 示例、构建与类型校验

`sample/` 是一个完整插件：`plugin.json` 与脚本一起演示了权限、事件、提及、链接、四种视图与 Search 动作的组合。示例清单声明了 `sessions.summary`、`prompt.attach`、`requests.check`、`network:hooks.example.com`，事件为两个钩子，并声明一个提及来源、一个链接模式、四个视图（其中两个是 pane）与两个 Search 动作。脚本 `sample/sh.kettu/main.js` 实现这些钩子：统计工作中的会话、把数量发到 webhook、把数量告诉 Agent、拒绝递归删除，并在视图中展示数量。

类型校验流程如下：

1. 根 `package.json` 的 `typecheck` 依次运行 node、web、tools、shared 与 plugin-api 五个检查；其中 `typecheck:plugin-api` 执行 `tsc -p packages/plugin-api/tsconfig.json`。
2. `packages/plugin-api/tsconfig.json` 以 `ES2022` 为目标与库，`module` 为 CommonJS，开启 `strict`、`allowJs`、`checkJs`、`noEmit`，并保持 `skipLibCheck: false`；`files` 只含 `index.d.ts`，`include` 为 `sample/**/*.js`。因此示例脚本会按 API 类型逐项检查，拼错调用名、参数或返回值都会失败。
3. 快速检查用 `typecheck:fast:plugin-api`，以 `tsgo` 执行同一配置；它适合本地迭代，正式构建仍走 `tsc`。
4. 插件作者可以把 `index.d.ts` 复制到自己的仓库（该目录为 MIT 许可，Kettu 本体为 AGPL-3.0），在自己的 `tsconfig` 中以相同的 `strict` 与 `checkJs` 设置检查脚本；清单中必须写 `api: 1`，并用 `kettu` 字段声明兼容的 Kettu 版本范围。

发布/打包时不包含这个包（`private: true`），它只在仓库内与源码一起演进；这样 API 类型与实现不会版本漂移。

**章节来源**
- [packages/plugin-api/README.md:216-224](file://packages/plugin-api/README.md#L216-L224)
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)
- [packages/plugin-api/package.json:1-8](file://packages/plugin-api/package.json#L1-L8)
- [package.json:20-45](file://package.json#L20-L45)
- [packages/plugin-api/sample/plugin.json:1-75](file://packages/plugin-api/sample/plugin.json#L1-L75)

## 依赖分析

原生侧与脚本侧刻意保持低耦合：

- **helper 不依赖 Node.js 运行时**。两个 Rust 程序只依赖标准库与（`ios-device` 的）`idevice`；两个 Swift 程序依赖 AppKit、AVFoundation、CoreMediaIO、VideoToolbox 等系统框架。它们通过 stdio/套接字与主进程耦合，因此可以独立测试、独立签名、独立崩溃而不拖垮主进程。
- **主进程的宿主模块是适配层**：`browser/native-messaging.ts` 管套接字与浏览器扩展来源，`island/helper.ts` 与 `island/protocol.ts` 管 JSON 行协议，`native-plugins/host.ts` 管生命周期与守护，`native-plugins/manifest.ts` 管验签、下载与落盘，`native-plugins/ipc.ts` 只管参数校验与通道注册。安全边界集中在 IPC 门禁与宿主约束，而不是散落在各业务模块。
- **共享层提供契约**：原生插件宿主从 `@shared/native-plugins` 取类型与常量（ID、握手类型、运行/安装状态、流式总线判断），从 `@shared/plugin-stream-bus` 取流式总线协议版本与令牌长度，从 `@shared/plugins` 取权限白名单校验。这样主进程、渲染进程与工具脚本对同一份清单结构有单一事实来源。
- **插件 API 包零运行时依赖**：`index.d.ts` 只声明类型，`package.json` 没有依赖；示例脚本只使用 API 与标准定时器。沙箱由 `quickjs-emscripten` 系依赖提供（根 `devDependencies` 可见），但类型包本身不引入运行时。
- **构建依赖是单向的**：`native/*/build.mjs` 产出二进制到 `out/helpers`；`electron-builder.yml` 再把需要的 helper 复制到资源目录；原生插件宿主在运行时把签名二进制安装到用户数据目录。构建工具不会反向依赖运行中的 App。

```mermaid
graph LR
    subgraph Shared["共享契约"]
        SN["@shared/native-plugins"]
        SP["@shared/plugins 权限白名单"]
        SB["@shared/plugin-stream-bus"]
        TS["packages/plugin-api/index.d.ts"]
    end

    subgraph Main["主进程"]
        NM["browser/native-messaging.ts"]
        IH["island/helper.ts + protocol.ts"]
        NH["native-plugins/host.ts"]
        NMf["native-plugins/manifest.ts"]
        IPC["native-plugins/ipc.ts"]
    end

    subgraph Native["原生进程"]
        BH["browser-host"]
        IS["island"]
        ID["ios-device"]
        UC["ios-usb-capture"]
        MB["mcp-bridge"]
    end

    SN --> NH
    SN --> NMf
    SP --> NMf
    SB --> NH
    TS --> Sample["sample/sh.kettu/main.js"]
    NH --> NMf
    IPC --> NH
    IH --> IS
    NM --> BH
    NH --> IS
```

**图表来源**
- [src/main/native-plugins/host.ts:9-48](file://src/main/native-plugins/host.ts#L9-L48)
- [src/main/native-plugins/manifest.ts:10-35](file://src/main/native-plugins/manifest.ts#L10-L35)
- [src/main/native-plugins/ipc.ts:1-15](file://src/main/native-plugins/ipc.ts#L1-L15)
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)

**章节来源**
- [src/main/native-plugins/host.ts:9-48](file://src/main/native-plugins/host.ts#L9-L48)
- [src/main/native-plugins/manifest.ts:1-45](file://src/main/native-plugins/manifest.ts#L1-L45)
- [src/main/native-plugins/ipc.ts:1-15](file://src/main/native-plugins/ipc.ts#L1-L15)

## 性能与资源约束

**原生 helper 的性能策略**

- `ios-device`：访问单元不排队，除正在写入的一帧外不保留；读取方落后时丢帧并从下一关键帧恢复。这用画质换取稳定延迟，避免内存随网络或宿主卡顿无限增长。
- `ios-usb-capture`：编码器已持有两帧时丢帧；stdout 已有两帧等待时丢弃差量帧直到下一个关键帧，并在读取方追上后请求关键帧。静止画面请求关键帧时重编码最后一帧。编码参数为实时、无 B 帧、至少每 2 秒一个关键帧、约 6 Mbps，兼顾延迟与带宽。
- `browser-host`：单帧 1 MiB 的硬上限防止浏览器侧用超长消息耗尽内存；纯标准库实现减少常驻内存与依赖攻击面。
- `island`：每行 1 MiB 上限；主进程丢弃超长或坏行，连续多条后重启 helper；视图由主进程构建，helper 只保存与绘制，避免在 helper 中重复业务计算。标记的首次 CoreSVG 绘制约 45 毫秒，仓库在启动时把它放到主线程之外预先绘制；重滤镜图标改用 Chromium 预渲染 PNG，避免每次绘制都付出约 140 毫秒。
- `mcp-bridge`：只做字节转发，不解析 JSON-RPC，因此不会在长会话中引入额外缓冲或解析开销。

**原生插件宿主的资源控制**

- 子进程环境被净化，避免继承大量无关变量与密钥。
- 行帧 1 MiB、类型白名单、连续 5 条坏行即重启，防止异常输出拖垮日志与内存。
- 60 秒内崩溃 3 次自动停用，避免“崩溃—重启”风暴持续占用 CPU。
- 崩溃后延迟 1 秒重启，退出最多等 1 秒，保证用户关闭 App 时不被 helper 拖住。
- 原生二进制最大 256 MiB、清单最大 512 KiB、最多 64 个条目，下载流式写入并计算哈希，避免一次性把大文件读进内存。

**插件沙箱的资源控制**

- 脚本内存 64 MB、单次不让出 2 秒（钩子 500 毫秒）、一分钟 3 次停止即关闭插件，防止单插件影响整个宿主。
- 待触发定时器与未回答调用各 256，避免脚本无限堆积异步任务。
- 视图最多 200 行、详情正文 20,000 字符、表单 30 字段，避免渲染进程被超大视图拖慢。
- 存储 256 KB/1000 键、下载 10 MB/10 个/64 MB、fetch 256 KB，给每类资源明确的成本上限。

这些限制共同构成“可预测的失败”：超出边界时得到明确错误或局部降级，而不是整个应用卡死。

**章节来源**
- [native/ios-device/README.md:30-41](file://native/ios-device/README.md#L30-L41)
- [native/ios-usb-capture/README.md:28-43](file://native/ios-usb-capture/README.md#L28-L43)
- [native/island/README.md:88-101](file://native/island/README.md#L88-L101)
- [src/main/native-plugins/host.ts:30-65](file://src/main/native-plugins/host.ts#L30-L65)
- [packages/plugin-api/README.md:63-84](file://packages/plugin-api/README.md#L63-L84)

## 常见问题

### Helper 未启动

**现象**：功能不可用，日志中没有 helper 的输出，或原生插件显示“已停止/未安装”。

**排查顺序**：

1. **确认二进制存在**：开发运行需要先执行对应的 `build.mjs`，产物在 `out/helpers`；打包运行需要 `extraResources` 把 `out/helpers` 复制到资源目录的 `helpers/`。当前配置的过滤规则只包含 `kettu-island`，新增 helper 时必须扩展过滤规则，否则它不会随包分发。
2. **确认平台**：`ios-device`、`ios-usb-capture`、`island` 只在 macOS 上构建与运行；`ios-device` 还要求 iOS 27+，`ios-usb-capture` 要求 macOS 13+ 与 Xcode/命令行工具。非 macOS 平台上的 `build.mjs` 会直接不做事。
3. **确认前置条件**：iOS 设备必须已配对、开发者模式已打开、开发者磁盘映像已挂载；`ios-usb-capture` 的 `stream` 需要宿主保持 stdin 为打开管道，否则 helper 会立即以 0 退出。
4. **查看 stderr**：所有 helper 的日志都写 stderr，stdout 只承载协议帧/行。stdout 出现日志通常意味着协议被污染。
5. **检查崩溃循环**：原生插件在 60 秒内崩溃 3 次会被自动停用；此时需要修复原因后由用户重新启用。连续 5 条坏行也会触发重启。
6. **检查 stdin 生命周期**：`island` 在 stdin 结束时退出；主进程退出或崩溃会让它正常结束，这不是故障。
7. **MCP 桥**：Kettu 没运行或拒绝连接时桥只写一行 stderr 并以 1 退出，且不会自行启动 Kettu；先确认本机 MCP 服务与令牌。

**章节来源**
- [electron-builder.yml:1-15](file://electron-builder.yml#L1-L15)
- [native/ios-device/README.md:1-12](file://native/ios-device/README.md#L1-L12)
- [native/ios-usb-capture/README.md:8-20](file://native/ios-usb-capture/README.md#L8-L20)
- [native/island/README.md:1-8](file://native/island/README.md#L1-L8)
- [native/mcp-bridge/README.md:10-20](file://native/mcp-bridge/README.md#L10-L20)
- [src/main/native-plugins/host.ts:45-65](file://src/main/native-plugins/host.ts#L45-L65)

### 签名失败

**现象**：macOS 提示应用“已损坏”或无法打开；正式构建在签名阶段失败；原生插件安装报 `untrusted` 或 `integrity`。

**macOS App 与 helper**：

- 没有 Developer ID 时，配置使用 ad-hoc 身份 `-`、关闭 hardened runtime 与公证。ad-hoc 签名至少让包结构有效，Gatekeeper 会提供“仍要打开”，而不是直接判定损坏。
- 有签名密钥时，`electron-builder.mac-signed.yml` 使用 `CSC_LINK` 导入的 Developer ID Application 身份，`forceCodeSigning` 让“证书什么都没签”的构建直接失败，并开启 hardened runtime 与公证。
- 公证要求 hardened runtime；两者必须同时开启。
- `kettu-ios-usb-capture` 自己没有 `Info.plist` 与 entitlements，系统把摄像头/麦克风权限记在启动它的 App 上。helper 必须用与 App 一致的 `com.apple.security.device.camera`、`com.apple.security.device.audio-input` 授权签名，否则在 hardened runtime 下会被拒绝；App 还需在 `Info.plist` 中带对应的用途说明。

**原生插件**：

- 清单签名是 Ed25519，且主清单与频道清单使用不同的签名域前缀；用错用途的签名会被拒绝（`untrusted`）。
- 验签前会做规范化 JSON 序列化；如果发布端在签名后改动了字段顺序或加入了 `undefined` 之外的差异，签名会不匹配。
- 二进制 SHA-256 与清单不一致会报 `integrity`，并且严格拒绝写盘与执行。
- 下载地址必须是 HTTPS、不含凭据与控制字符；版本号不得包含路径穿越片段。不符合时在清单校验阶段即失败。
- 本地随包安装只有在“受信任的随包目录、清单没有远端哈希”时才允许用实测哈希，网络下载永远不会走这条路径。

**章节来源**
- [electron-builder.yml:47-70](file://electron-builder.yml#L47-L70)
- [electron-builder.mac-signed.yml:1-24](file://electron-builder.mac-signed.yml#L1-L24)
- [native/ios-usb-capture/README.md:51-63](file://native/ios-usb-capture/README.md#L51-L63)
- [src/main/native-plugins/manifest.ts:38-200](file://src/main/native-plugins/manifest.ts#L38-L200)

### 权限未声明导致调用被拒

**现象**：`kettu.call` 返回错误，错误消息里出现权限名；钩子根本不触发；原生插件安装时被拒绝。

**脚本插件**：

- 清单的 `extensions["sh.kettu"].permissions` 必须声明调用所需的权限。调用缺少权限时会失败，并指出权限名。
- `network.fetch`、`network.download`、`network.ws.*` 需要匹配目标主机的 `network:<domain>`（或 `network:*.<d>`）；`network.custom` 只放行用户在设置项或 Bot 渠道 URL 字段中显式配置的来源，不能借此访问任意地址。
- `session.beforeSend` 需要 `prompt.attach`，`session.permissionRequested` 需要 `requests.check`；`@` 提及来源也需要 `prompt.attach`。没有权限时事件不会送达。
- `sessions.list` 需要 `sessions.summary`，`sessions.read` 需要 `sessions.content`，`sessions.start`/`sessions.send` 需要 `sessions.start`，`requests.answer` 需要 `requests.answer`。
- `requests.answer` 只能回答 `channel.notice` 告知过、仍在等待的普通权限请求，且只能 `allow_once` 或 `deny`；问题、计划、多步命令以及“始终允许”都不能通过它完成。
- 权限是按安装版本同意的；更新清单新增权限后，用户需要重新同意，旧版本不会自动获得。
- 视图与 Search actions 不需要权限，但如果清单声明了视图/动作却没有脚本，则不会工作。

**原生插件**：

- 权限名必须是共享白名单中的已知权限，`isPluginPermission` 会拒绝未知项；不能自造权限。
- 权限声明只约束宿主 IPC 能力；操作系统层面的文件、网络、摄像头权限仍由系统与用户授权决定。

**章节来源**
- [packages/plugin-api/README.md:12-30](file://packages/plugin-api/README.md#L12-L30)
- [packages/plugin-api/README.md:201-216](file://packages/plugin-api/README.md#L201-L216)
- [packages/plugin-api/index.d.ts:1-6](file://packages/plugin-api/index.d.ts#L1-L6)
- [src/main/native-plugins/manifest.ts:20-40](file://src/main/native-plugins/manifest.ts#L20-L40)

### 类型版本不匹配

**现象**：`pnpm typecheck` 失败；插件在运行时调用不存在；原生插件清单报 `version_mismatch`。

**排查**：

1. **清单 `api` 必须是 1**：声明 `script` 时该项必填；类型包只描述版本 1。版本 1 内只增不改，因此升级 Kettu 不应导致旧脚本失效；如果脚本使用了尚不存在的调用，类型检查会先失败。
2. **运行 `pnpm typecheck:plugin-api`**：它用 `packages/plugin-api/tsconfig.json` 检查 `index.d.ts` 与 `sample/**/*.js`。该配置目标是 ES2022、模块 CommonJS、`strict`、`allowJs`、`checkJs`、`noEmit`、`skipLibCheck: false`；如果脚本用了 ES2022 之外的库或 Node 类型，会因 `types: []` 与 `lib: ["ES2022"]` 而报错。
3. **检查 `kettu` 版本范围**：清单可用 semver 范围声明兼容的 Kettu 版本；范围不满足时插件不应被加载。原生插件的频道清单还会把清单与当前 Kettu 版本比对，不匹配返回 `version_mismatch`。
4. **检查原生插件平台/架构**：只接受 `darwin`、`win32`、`linux` 与 `arm64`、`x64`；不匹配的条目会被过滤或拒绝安装。
5. **不要依赖运行时类型**：`index.d.ts` 是编译期契约，沙箱里没有 TypeScript 运行时；所有校验以宿主收到的 JSON 为准。

**章节来源**
- [packages/plugin-api/README.md:216-224](file://packages/plugin-api/README.md#L216-L224)
- [packages/plugin-api/tsconfig.json:1-16](file://packages/plugin-api/tsconfig.json#L1-L16)
- [packages/plugin-api/index.d.ts:1360-1390](file://packages/plugin-api/index.d.ts#L1360-L1390)
- [src/main/native-plugins/manifest.ts:60-100](file://src/main/native-plugins/manifest.ts#L60-L100)

## 结论

Kettu 的原生集成遵循一条清晰的分界线：**与操作系统打交道的工作交给最小化、可独立签名、通过有界消息通信的 helper；产品状态、权限判断与视图构建留在主进程。** `browser-host`、`ios-device`、`ios-usb-capture`、`island`、`mcp-bridge` 各自只解决一个平台问题，用 stdio、Unix 域套接字或回环 HTTP 把结果送回；它们不持有凭据、不保存业务数据、不在失败时自行重连，因此可以被独立测试、独立打包、独立替换。

原生插件机制在这条分界线上再加一层“供应链安全”：签名清单、Ed25519 验签、SHA-256 校验、按版本原子落盘、回滚、最小环境变量、受限行帧与崩溃守护。灵动岛作为首个试点，复用了既有的 JSON 行协议，同时获得安装、更新与回滚能力；这也说明“内置 helper”与“原生插件”并非两套互斥的实现，而是同一协议在不同分发方式下的两种形态。

脚本插件则走向另一个极端：只暴露一个全局 `kettu`，用 `call` 与 `on` 构成全部能力面，权限在清单中声明、在安装时同意，资源使用有明确上限。`packages/plugin-api` 把这份契约写成可检查的 `index.d.ts`，并用 `pnpm typecheck:plugin-api` 与示例插件保证类型与实现同步演进。对插件作者而言，开发流程可以归结为：声明清单与权限、按类型实现钩子与工具、用严格模式做类型校验、在示例基础上逐步扩展；对使用者而言，任何越界都会得到明确的错误，而不是不可预期的行为。