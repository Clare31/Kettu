# iOS 设备桥、USB 采集、浏览器宿主与 MCP 桥

<cite>
**本文引用的文件**
- [native/ios-device/README.md](file://native/ios-device/README.md)
- [native/ios-device/src/main.rs](file://native/ios-device/src/main.rs)
- [native/ios-device/src/error.rs](file://native/ios-device/src/error.rs)
- [native/ios-device/src/framing.rs](file://native/ios-device/src/framing.rs)
- [native/ios-device/src/list.rs](file://native/ios-device/src/list.rs)
- [native/ios-device/src/stream.rs](file://native/ios-device/src/stream.rs)
- [native/ios-device/src/session.rs](file://native/ios-device/src/session.rs)
- [native/ios-device/src/input.rs](file://native/ios-device/src/input.rs)
- [native/ios-device/src/video.rs](file://native/ios-device/src/video.rs)
- [native/ios-device/src/depacketize.rs](file://native/ios-device/src/depacketize.rs)
- [native/ios-device/src/params.rs](file://native/ios-device/src/params.rs)
- [native/ios-usb-capture/README.md](file://native/ios-usb-capture/README.md)
- [native/ios-usb-capture/Sources/main.swift](file://native/ios-usb-capture/Sources/main.swift)
- [native/ios-usb-capture/Sources/Capture.swift](file://native/ios-usb-capture/Sources/Capture.swift)
- [native/ios-usb-capture/Sources/Encoder.swift](file://native/ios-usb-capture/Sources/Encoder.swift)
- [native/ios-usb-capture/Sources/Framing.swift](file://native/ios-usb-capture/Sources/Framing.swift)
- [native/browser-host/README.md](file://native/browser-host/README.md)
- [native/mcp-bridge/README.md](file://native/mcp-bridge/README.md)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
   - [kettu-ios-device](#kettu-ios-device)
   - [kettu-ios-usb-capture](#kettu-ios-usb-capture)
   - [kettu-browser-host](#kettu-browser-host)
   - [kettu-mcp-bridge](#kettu-mcp-bridge)
6. [依赖分析](#依赖分析)
7. [性能考量](#性能考量)
8. [故障排查](#故障排查)
9. [结论](#结论)

## 引言

本章记录 `native/` 目录下四个与 island 无关的原生辅助进程：`kettu-ios-device`、`kettu-ios-usb-capture`、`kettu-browser-host` 与 `kettu-mcp-bridge`。它们都由 Kettu 桌面主进程按需启动，通过标准输入/输出上的私有帧协议、本地 IPC 套接字或回环 HTTP 与主进程通信，本身不包含界面，也不承担业务状态管理。

四个进程的分工如下：

| 辅助进程 | 语言与形态 | 作用 | 适用场景 |
| --- | --- | --- | --- |
| `kettu-ios-device` | Rust 命令行程序 | 通过 usbmuxd 用户态隧道访问 CoreDevice 显示服务与 HID 服务，串流 iOS 27 及以上设备的屏幕，并注入触摸、键盘与硬件按键 | iOS 27 及以上 |
| `kettu-ios-usb-capture` | Swift 命令行程序 | 借助 CoreMediaIO 把 USB 连接的设备当作采集设备，用 VideoToolbox 实时编码 H.264 | 覆盖所有 iOS 版本，主要用于 iOS 27 之前的设备 |
| `kettu-browser-host` | 仅标准库的 Rust 程序 | 在 Chromium Native Messaging 的 stdin/stdout 与 Kettu 本地 IPC 之间双向中继 | 浏览器扩展与桌面应用通信 |
| `kettu-mcp-bridge` | Rust 命令行程序 | 把只支持 stdio 的 MCP 客户端接到 Kettu 自身运行的 MCP 服务 | 智能体进程接入 |

需要强调：这些辅助进程只负责设备接入、画面采集与通道转发，不产生任何投资建议；本章涉及的研究类输出均不构成投资建议。

## 项目结构

四个辅助进程共用 `native/` 目录布局：每个子目录都包含 `README.md`、构建脚本 `build.mjs`，以及各自的源码目录。`ios-device`、`browser-host`、`mcp-bridge` 为 Rust 工程（含 `Cargo.toml` 与 `Cargo.lock`），`ios-usb-capture` 为 Swift 工程（源码位于 `Sources/`）。

```mermaid
graph TB
    subgraph Native["native/ 原生辅助进程"]
        ID["ios-device<br/>Rust 工程"]
        UC["ios-usb-capture<br/>Swift 工程"]
        BH["browser-host<br/>Rust 工程"]
        MB["mcp-bridge<br/>Rust 工程"]
    end
    subgraph Shared["每个子目录的公共构成"]
        RM["README.md 协议与命令说明"]
        BM["build.mjs 构建与拷贝脚本"]
        SRC["src 或 Sources 源码"]
        LOCK["Cargo.toml / Cargo.lock（Rust）"]
    end
    ID --> SRC
    UC --> SRC
    BH --> SRC
    MB --> SRC
    ID --> RM
    UC --> RM
    BH --> RM
    MB --> RM
    ID --> BM
    UC --> BM
    BH --> BM
    MB --> BM
    ID --> LOCK
    BH --> LOCK
    MB --> LOCK
```

**图表来源**
- [native/ios-device/README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [native/ios-usb-capture/README.md:1-63](file://native/ios-usb-capture/README.md#L1-L63)
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)

**章节来源**
- [native/ios-device/README.md:1-41](file://native/ios-device/README.md#L1-L41)
- [native/ios-usb-capture/README.md:1-63](file://native/ios-usb-capture/README.md#L1-L63)
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)

## 核心组件

四个进程的共同设计取向是“能力单一、协议显式、失败可诊断”：

- 所有设备侧通信都走标准输入/输出上的定长前缀帧，日志一律写标准错误，避免污染帧数据流；iOS USB 采集的源码甚至直接约定“stdout 只承载帧消息”。
- 每个进程都定义了一组稳定的错误码，主进程据此给出可操作的提示，而不是解析自由文本。
- 进程不自行拉起其他服务：MCP 桥在 Kettu 未运行时直接退出 1；浏览器宿主只做中继；两个设备辅助进程只访问本机 usbmuxd 或 CoreMediaIO。
- 背压策略统一为“宁可丢帧，不可积压”，以保证实时性。

| 组件 | 入口 | 通信对象 | 退出语义 |
| --- | --- | --- | --- |
| `kettu-ios-device` | `list`、`stream --udid` | usbmuxd、lockdownd、CoreDevice 隧道、HID 服务 | 正常运行退出 0；错误帧后非 0；参数错误退出 2 |
| `kettu-ios-usb-capture` | `list`、`stream --udid` | CoreMediaIO、AVFoundation、VideoToolbox | stdin 结束退出 0；错误后退出 1；参数错误退出 2 |
| `kettu-browser-host` | 由浏览器按宿主名启动 | Chromium 的 stdin/stdout、Kettu 本地 IPC | 通道关闭即结束 |
| `kettu-mcp-bridge` | `mcp connect <server> --agent <agent>` | 回环 HTTP 服务 | 连接失败或 Kettu 未运行退出 1 |

**章节来源**
- [native/ios-device/src/main.rs:1-69](file://native/ios-device/src/main.rs#L1-L69)
- [native/ios-device/src/error.rs:1-61](file://native/ios-device/src/error.rs#L1-L61)
- [native/ios-usb-capture/Sources/main.swift:1-134](file://native/ios-usb-capture/Sources/main.swift#L1-L134)
- [native/ios-usb-capture/Sources/Framing.swift:1-60](file://native/ios-usb-capture/Sources/Framing.swift#L1-L60)
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/mcp-bridge/README.md:1-20](file://native/mcp-bridge/README.md#L1-L20)

## 架构总览

Kettu 主进程是四条通道的发起方：设备宿主交替使用两种屏幕通道（iOS 27 及以上走 `kettu-ios-device`，更早版本走 `kettu-ios-usb-capture`）；浏览器扩展经 Native Messaging 宿主接入本地 IPC；智能体进程则经 MCP 桥接入回环 MCP 服务。

```mermaid
graph TB
    subgraph Kettu["Kettu 桌面主进程"]
        DH["设备宿主"]
        NMS["Native Messaging 注册与本地 IPC 监听"]
        MCPS["回环 MCP 服务"]
    end
    subgraph Helpers["原生辅助进程"]
        ID["kettu-ios-device"]
        UC["kettu-ios-usb-capture"]
        BH["kettu-browser-host"]
        MB["kettu-mcp-bridge"]
    end
    DEV["iPhone / iPad"]
    EXT["Chromium 浏览器扩展"]
    AGT["仅支持 stdio 的 MCP 客户端 / ACP 智能体"]

    DH -->|"stdio 帧"| ID
    DH -->|"stdio 帧"| UC
    ID -->|"usbmuxd 用户态隧道<br/>CoreDevice 显示与 HID 服务"| DEV
    UC -->|"CoreMediaIO 采集<br/>USB 视频"| DEV
    EXT -->|"Native Messaging stdio"| BH
    BH -->|"Unix domain socket 或认证回环套接字"| NMS
    AGT -->|"stdio 换行分隔 JSON-RPC"| MB
    MB -->|"HTTP Upgrade 后透传"| MCPS
```

**图表来源**
- [native/ios-device/README.md:1-12](file://native/ios-device/README.md#L1-L12)
- [native/ios-usb-capture/README.md:1-12](file://native/ios-usb-capture/README.md#L1-L12)
- [native/browser-host/README.md:1-6](file://native/browser-host/README.md#L1-L6)
- [native/mcp-bridge/README.md:1-14](file://native/mcp-bridge/README.md#L1-L14)

## 详细组件分析

### kettu-ios-device

#### 定位与运行前提

`kettu-ios-device` 是 macOS 命令行辅助进程，用于串流运行 iOS 27 及以上系统的实体 iPhone 或 iPad 的屏幕，并注入触摸、键盘与硬件按键。它通过 usbmuxd 上的用户态隧道访问设备的 CoreDevice 显示服务（`com.apple.coredevice.displayservice`）与 HID 服务，因此不需要 root。实现基于 `idevice` 库（MIT 许可）。

无需 root 并不等于无需准备。设备必须同时满足三个条件：

1. 已与该 Mac 完成配对（存在配对记录，设备信任此电脑）；
2. 已打开开发者模式；
3. 已挂载开发者磁盘映像。README 给出的做法是执行 `xcrun devicectl device info ddiServices --device <UDID>` 完成挂载。

这三个条件在代码中由预检阶段逐一核对，任何一项缺失都会以专属错误码报告，而不是表现为隧道连接失败。

**章节来源**
- [native/ios-device/README.md:1-9](file://native/ios-device/README.md#L1-L9)
- [native/ios-device/src/session.rs:100-164](file://native/ios-device/src/session.rs#L100-L164)

#### `list` 子命令

`list` 向标准输出打印一个 JSON 数组，内容为 usbmuxd 能看到的设备：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `udid` | 字符串 | 设备唯一标识 |
| `name` | 字符串或 `null` | 设备名称；设备不提供时为 `null` |
| `productVersion` | 字符串或 `null` | iOS 版本；设备不提供时为 `null` |
| `connection` | `usb` 或 `network` | 连接方式 |

没有设备时输出空数组 `[]`。实现细节：

- 连接 usbmuxd 与列举设备各设 3 秒超时；单台设备的信息读取设 5 秒超时，超时则名称与版本回退为 `null`。
- 名称与版本先直接向 lockdownd 查询；若缺项，才建立配对会话后重查，避免不必要的会话开销。
- 同一台设备同时经 USB 与 Wi-Fi 出现时会被列出两次，代码按“USB 优先”排序后按 UDID 去重，只保留 USB 条目。
- 若 usbmuxd 地址环境变量非法或连接失败，同样输出 `[]`，由主进程判断“没有可用设备”。

**章节来源**
- [native/ios-device/src/list.rs:16-80](file://native/ios-device/src/list.rs#L16-L80)

#### `stream --udid` 与帧格式

`stream --udid <UDID>` 启动串流，按下述帧格式持续工作，直到标准输入关闭；随后停止串流并退出 0。日志全部写入标准错误。

每一帧的格式为：4 字节大端长度 `L`，随后 `L` 字节，其中第 1 字节为标签，其余为负载。即长度字段统计“标签 + 负载”。

辅助进程发往宿主（标准输出）的标签：

| 标签 | 名称 | 负载说明 |
| --- | --- | --- |
| `0x01` | 解码器配置记录 | H.264 的 `avcC` 或 HEVC 的 `hvcC`，在首个关键帧之前发送，并在配置变化时重发 |
| `0x02` | 关键帧 | 一个访问单元，每个 NAL 单元前置 4 字节大端长度，参数集不包含在内 |
| `0x03` | 差值帧 | 与关键帧相同的排布 |
| `0x10` | 屏幕元数据 | `{"type":"screen","width","height","codec","orientation"}`，在尺寸、编码或方向变化时发送 |
| `0x11` | 状态 | `{"type":"ready"}`、`{"type":"input","available"}`，或 `{"type":"error","code","message"}` |

`0x10` 中的 `codec` 为 WebCodecs 使用的编码字符串，`orientation` 取 `portrait`、`portrait_upside_down`、`landscape_left`、`landscape_right` 之一。

宿主发往辅助进程（标准输入）的标签：

| 标签 | 名称 | 负载说明 |
| --- | --- | --- |
| `0x03` | 触摸 | `{"type":"begin"|"move"|"end","x","y","id"}`，`x`、`y` 为 0 到 1 的归一化坐标，`id` 0 到 4，最多五指 |
| `0x04` | 硬件按键 | `{"button":"home"|"lock"|"volumeUp"|"volumeDown"|"siri"}`，按下与抬起成对处理 |
| `0x06` | HID 键盘 | `{"type":"down"|"up","usage"}`，`usage` 为 HID 键盘用法页（第 7 页）中的用法号 |
| `0x08` | 请求关键帧 | `{"type":"keyframe"}`，请求后差值帧会被暂缓，直到关键帧到达 |

宿主帧有 64 KiB 上限；超长帧或读取失败会终止会话并以 `internal` 报错。未知标签会被忽略并记录到标准错误；格式错误的 JSON 同样被忽略，不影响后续输入。

**章节来源**
- [native/ios-device/README.md:11-32](file://native/ios-device/README.md#L11-L32)
- [native/ios-device/src/framing.rs:9-42](file://native/ios-device/src/framing.rs#L9-L42)
- [native/ios-device/src/framing.rs:200-257](file://native/ios-device/src/framing.rs#L200-L257)

#### 错误码

`0x11` 状态帧中的 `code` 取以下值之一；错误帧是最后一条消息，随后进程以非零状态退出。

| 错误码 | 触发条件 | 处置建议 |
| --- | --- | --- |
| `no-device` | usbmuxd 不可达、列举失败，或指定 UDID 未连接 | 检查数据线、解锁设备、确认 UDID |
| `unsupported-ios` | 主版本低于 27，或设备未提供显示服务 | 改用 USB 采集通道 |
| `developer-mode-off` | 设备开发者模式未开启 | 在设备“隐私与安全性/开发者模式”中开启后重启 |
| `ddi-not-mounted` | 未挂载开发者磁盘映像 | 执行 `xcrun devicectl device info ddiServices --device <UDID>` |
| `not-paired` | 缺少配对记录，或设备未信任此电脑 | 重新配对并在设备上点“信任” |
| `camera-in-use` | 设备上有前台应用占用摄像头或麦克风（CoreDevice 错误 9022） | 关闭占用应用后重试 |
| `tunnel` | 无法建立 CoreDevice 隧道、RSD 不可达、隧道中断 | 重新插拔设备或重启 usbmuxd 相关服务 |
| `stream` | 启动音视频流失败、首帧超时、参数集不可解析 | 解锁设备；确认屏幕未被休眠 |
| `internal` | 宿主协议错误、内部构造失败 | 检查宿主发送的帧是否合规 |

**章节来源**
- [native/ios-device/src/error.rs:1-61](file://native/ios-device/src/error.rs#L1-L61)
- [native/ios-device/src/session.rs:133-147](file://native/ios-device/src/session.rs#L133-L147)
- [native/ios-device/src/main.rs:24-42](file://native/ios-device/src/main.rs#L24-L42)

#### 背压策略

媒体数据只允许“一帧等待写入”，绝不排队堆积：

- 输出线程独立于采集线程，控制消息（`0x01`、`0x10`、`0x11`）永远入队，不会被丢弃。
- 视频访问单元的在队数量上限为 2，其中包含正在写给标准输出的那一帧；再次提交即被丢弃。
- 一旦关键帧被丢弃，其后的差值帧都无法解码，因此立即标记“需要关键帧”，并向设备请求新的关键帧，串流从下一个关键帧恢复。
- 读取方追上后（队列中不再有视频帧）会再次请求关键帧；设备端请求有最小间隔限制，避免请求风暴拖垮编码器。
- 标准输入读取线程独立运行；标准输入关闭触发停止流程，先停媒体流，再有界等待输出线程收尾。

```mermaid
stateDiagram-v2
    [*] --> Empty
    Empty --> Writing : "收到访问单元"
    Writing --> Empty : "写出完成"
    Empty --> OnePending : "已有 1 帧等待"
    OnePending --> TwoPending : "已有 2 帧等待（含在写）"
    TwoPending --> Dropping : "新访问单元到达"
    Dropping --> WaitingKeyframe : "丢弃并标记需要关键帧"
    WaitingKeyframe --> Writing : "关键帧到达并出队"
    Writing --> WaitingKeyframe : "关键帧写入失败"
    WaitingKeyframe --> TwoPending : "宿主请求关键帧"
```

**图表来源**
- [native/ios-device/src/framing.rs:21-29](file://native/ios-device/src/framing.rs#L21-L29)
- [native/ios-device/src/framing.rs:96-113](file://native/ios-device/src/framing.rs#L96-L113)
- [native/ios-device/src/video.rs:246-275](file://native/ios-device/src/video.rs#L246-L275)

#### 内部流程

```mermaid
sequenceDiagram
    participant Host as "Kettu 设备宿主"
    participant Helper as "kettu-ios-device"
    participant Mux as "usbmuxd"
    participant Lock as "lockdownd"
    participant IMG as "镜像挂载服务"
    participant RSD as "CoreDevice 隧道与 RSD"
    participant Disp as "显示服务"
    participant HID as "HID 服务"
    participant Dev as "iOS 设备"

    Host->>Helper: "stream --udid <UDID>"
    Helper->>Mux: "连接并列举设备"
    Mux-->>Helper: "设备列表（USB 优先）"
    Helper->>Lock: "读取 ProductVersion 与配对记录"
    Lock-->>Helper: "版本与配对状态"
    Helper->>IMG: "查询开发者模式与磁盘映像"
    IMG-->>Helper: "状态"
    Helper->>RSD: "建立用户态隧道并完成 RSD 握手"
    RSD-->>Helper: "服务列表（含显示服务）"
    Helper->>Disp: "先启动音频流"
    Disp-->>Helper: "音频会话与 RTCP 配置"
    Helper->>Disp: "再启动视频流"
    Disp-->>Helper: "视频会话与 RTCP 配置"
    Helper-->>Host: "0x11 ready"
    Note over Helper,HID: "等待约 300 毫秒让 HID 面重新匹配"
    Helper->>HID: "连接触摸与按键服务"
    Helper-->>Host: "0x11 input available"
    Dev->>Helper: "RTP 音视频数据"
    Helper-->>Host: "0x01 配置记录 / 0x10 屏幕 / 0x02 与 0x03 帧"
    Host->>Helper: "0x03 触摸 / 0x04 按键 / 0x06 键盘 / 0x08 关键帧"
    Host->>Helper: "关闭 stdin"
    Helper->>Disp: "停止媒体流"
    Helper-->>Host: "退出 0"
```

**图表来源**
- [native/ios-device/src/stream.rs:76-142](file://native/ios-device/src/stream.rs#L76-L142)
- [native/ios-device/src/session.rs:202-330](file://native/ios-device/src/session.rs#L202-L330)

补充要点：

- 预检顺序为“配对记录 → lockdownd → 版本 → 配对会话 → 开发者模式与磁盘映像”，每一步 15 秒超时，确保缺失项被准确命名。
- 隧道建立后必须能在 RSD 服务表中看到显示服务，否则报 `unsupported-ios`。
- 音频流必须先于视频流启动：设备端协商器在没有音频时会找不到屏幕视频规则，导致视频启动失败；音频数据被读取并丢弃，但持续回送接收者报告，以维持会话存活。
- 首个视频包 20 秒内未到达会报 `stream`，提示解锁设备后重试。
- 方向来自 SpringBoard 的每秒轮询；若无法查询，则以画面宽高判断方向，画面形状优先于上报值。
- 触摸坐标从 0 到 1 映射到 16 位整数；硬件按键按固定时长按下再抬起（主屏幕约 80 毫秒、锁屏约 500 毫秒、音量约 80 毫秒、Siri 约 1200 毫秒）；虚拟键盘在首次按键时才创建，避免硬件键盘存在时遮挡设备屏幕键盘。
- 退出前会抬起剩余手指、释放按住的按键并移除虚拟键盘，避免设备端残留按住状态。

**章节来源**
- [native/ios-device/src/session.rs:202-330](file://native/ios-device/src/session.rs#L202-L330)
- [native/ios-device/src/video.rs:399-470](file://native/ios-device/src/video.rs#L399-L470)
- [native/ios-device/src/input.rs:15-50](file://native/ios-device/src/input.rs#L15-L50)
- [native/ios-device/src/input.rs:150-230](file://native/ios-device/src/input.rs#L150-L230)
- [native/ios-device/src/input.rs:250-289](file://native/ios-device/src/input.rs#L250-L289)

#### 解码侧数据整形

设备送来的 RTP 需要先还原为访问单元才能交给 WebCodecs：

- H.264 按 RFC 6184 处理单 NAL、STAP-A 聚合与 FU-A 分片；HEVC 按 RFC 7798 处理单 NAL、AP 聚合与 FU 分片。
- 访问单元以 RTP 标记位结束；标记丢失时以时间戳变化作为边界。
- 隧道按序交付数据报，因此序列号出现空洞即代表丢包，受影响访问单元整体丢弃，避免解码器渲染残缺画面。
- HEVC 编码切片末尾有一段显示服务附加的固定尾随数据，还原时会被剥离。
- 参数集（H.264 的 SPS/PPS、HEVC 的 VPS/SPS/PPS）从访问单元中提取，用于生成 `avcC`/`hvcC` 配置记录并解析宽高与编码字符串；参数集变化时重新生成配置记录并请求关键帧。

**章节来源**
- [native/ios-device/src/depacketize.rs:1-100](file://native/ios-device/src/depacketize.rs#L1-L100)
- [native/ios-device/src/params.rs:1-200](file://native/ios-device/src/params.rs#L1-L200)
- [native/ios-device/src/video.rs:200-300](file://native/ios-device/src/video.rs#L200-L300)

### kettu-ios-usb-capture

#### 定位与采集原理

`kettu-ios-usb-capture` 是 macOS 命令行辅助进程，以 QuickTime 相同的方式显示 USB 连接的 iPhone 或 iPad 屏幕。核心步骤是设置 CoreMediaIO 属性 `kCMIOHardwarePropertyAllowScreenCaptureDevices`；设置后，设备会以一个复用（muxed）`AVCaptureDevice` 的形式出现，其 `uniqueID` 就是设备 UDID。

- UDID 比较时忽略大小写与连字符，只保留字母和数字，因此格式差异不会导致匹配失败。
- 该通道不依赖开发者模式与磁盘映像，可覆盖所有 iOS 版本，因此在 Kettu 中承担 iOS 27 之前版本的屏幕采集。
- 它不发送任何输入；输入由 XCTest runner 负责。

注意：开启该属性本身可能阻塞约 5 秒，因为 macOS 需要加载 iOS 屏幕采集插件；这段阻塞发生在 `list` 的 2 秒等待和 `stream` 的 5 秒等待之前。

**章节来源**
- [native/ios-usb-capture/README.md:1-14](file://native/ios-usb-capture/README.md#L1-L14)
- [native/ios-usb-capture/Sources/Capture.swift:1-57](file://native/ios-usb-capture/Sources/Capture.swift#L1-L57)

#### 命令与等待语义

| 命令 | 行为 |
| --- | --- |
| `kettu-ios-usb-capture list` | 在 2 秒内观察屏幕采集设备，输出 `[{"udid":"...","name":"..."}]`，没有设备时输出 `[]` |
| `kettu-ios-usb-capture stream --udid <UDID>` | 最多等待 5 秒寻找该 UDID 的设备，随后持续串流直到标准输入到达 EOF，然后退出 0 |

关键约定：

- 宿主必须把标准输入保持为打开的管道。辅助进程以标准输入 EOF 作为停止信号；若宿主关闭管道，串流立即结束。
- 所有日志写标准错误，标准输出只承载帧消息。
- 进程忽略 `SIGPIPE`，写标准输出失败会被当作宿主已离开并通过回调触发收尾。
- 设备断开连接会以 `no-device` 结束。
- 退出码：正常运行 0，错误 1，参数错误 2。

**章节来源**
- [native/ios-usb-capture/README.md:9-20](file://native/ios-usb-capture/README.md#L9-L20)
- [native/ios-usb-capture/Sources/main.swift:1-134](file://native/ios-usb-capture/Sources/main.swift#L1-L134)
- [native/ios-usb-capture/Sources/Framing.swift:180-229](file://native/ios-usb-capture/Sources/Framing.swift#L180-L229)

#### H.264 实时编码参数

采集到的画面使用 VideoToolbox 实时编码为 H.264，参数选择以低延迟为先：

| 参数 | 取值 | 目的 |
| --- | --- | --- |
| 实时模式 | 开启 | 优先保证时延而非画质 |
| B 帧 | 禁止（关闭帧重排） | 消除重排带来的额外延迟 |
| 关键帧间隔 | 至少每 2 秒一次（按最大间隔时长设置） | 限制丢帧后的恢复时间 |
| 平均码率 | 约 6 Mbps | 兼顾清晰度与带宽 |
| 码率硬上限 | 约 1.5 倍平均码率、时间窗 1 秒 | 限制剧烈运动场景的瞬时峰值 |
| 档次 | 优先 High，失败回退 Main | 兼容硬件编码能力 |
| 期望帧率 | 60 帧/秒 | 作为编码器调度提示 |
| 像素格式 | 双平面 420YpCbCr 视频范围 | 原生采集格式 |

当画面尺寸变化（例如设备旋转）时会重建编码会话：先完成旧会话的在途帧再作废，保证帧顺序与新配置记录一致。关键帧会触发发送一次 `avcC` 配置记录；配置或尺寸变化时才重发。

**章节来源**
- [native/ios-usb-capture/Sources/Encoder.swift:1-200](file://native/ios-usb-capture/Sources/Encoder.swift#L1-L200)
- [native/ios-usb-capture/Sources/Encoder.swift:200-350](file://native/ios-usb-capture/Sources/Encoder.swift#L200-L350)
- [native/ios-usb-capture/Sources/Capture.swift:80-130](file://native/ios-usb-capture/Sources/Capture.swift#L80-L130)

#### 帧格式与标签表

帧结构同样是 4 字节大端长度 `L` 加 `L` 字节的“标签 + 负载”。

| 标签 | 方向 | 负载说明 |
| --- | --- | --- |
| `0x01` | 辅助进程 → 宿主 | `avcC`（AVCDecoderConfigurationRecord），在首个关键帧前与配置变化时发送 |
| `0x02` | 辅助进程 → 宿主 | 关键帧，一个访问单元，NAL 单元前置 4 字节长度 |
| `0x03` | 辅助进程 → 宿主 | 差值帧，排布同上 |
| `0x10` | 辅助进程 → 宿主 | `{"type":"screen","width","height","codec":"avc1.PPCCLL","orientation":"portrait"|"landscape_left"}` |
| `0x11` | 辅助进程 → 宿主 | `{"type":"ready"}`、`{"type":"input","available":false}`，或 `{"type":"error","code","message"}` |
| `0x08` | 宿主 → 辅助进程 | `{"type":"keyframe"}`，要求下一帧为关键帧 |

约定：

- 屏幕消息先于它所对应的配置记录与关键帧发送，尺寸或编码变化（如旋转）时都会重发。
- 宿主发来的其他标签一律忽略；过大的宿主消息被跳过而不是读取，保证管道不阻塞。
- 错误帧是最后一条消息，随后进程退出 1。

**章节来源**
- [native/ios-usb-capture/README.md:22-38](file://native/ios-usb-capture/README.md#L22-L38)
- [native/ios-usb-capture/Sources/Framing.swift:1-60](file://native/ios-usb-capture/Sources/Framing.swift#L1-L60)
- [native/ios-usb-capture/Sources/Framing.swift:180-200](file://native/ios-usb-capture/Sources/Framing.swift#L180-L200)

#### 错误码

| 错误码 | 含义 | 常见原因 |
| --- | --- | --- |
| `no-device` | 5 秒内未出现对应设备，或设备被断开 | 未用 USB 连接、设备未解锁、未信任此 Mac |
| `capture` | 采集会话无法建立或运行时出错 | 会话不接受该设备或视频输出、运行时错误通知 |
| `encoder` | 编码器创建或编码失败 | VideoToolbox 拒绝参数、关键帧缺少格式描述 |
| `permission` | 系统拒绝访问设备 | 摄像头/麦克风授权被拒 |
| `internal` | 启用屏幕采集属性失败等内部错误 | CoreMediaIO 返回错误 |

**章节来源**
- [native/ios-usb-capture/Sources/main.swift:30-75](file://native/ios-usb-capture/Sources/main.swift#L30-L75)
- [native/ios-usb-capture/Sources/Capture.swift:42-140](file://native/ios-usb-capture/Sources/Capture.swift#L42-L140)
- [native/ios-usb-capture/Sources/Encoder.swift:120-180](file://native/ios-usb-capture/Sources/Encoder.swift#L120-L180)

#### 丢帧与关键帧补偿

采集与编码两端都设置了“在途上限”，保证不会因读端变慢而累积延迟：

```mermaid
flowchart TD
    A["采集回调收到一帧"] --> B{"编码器在途帧已达到 2 帧?"}
    B -->|是| C["丢弃该帧"]
    B -->|否| D["提交 VideoToolbox 编码"]
    D --> E{"标准输出队列已有 2 个视频帧?"}
    E -->|否| F["入队并写出"]
    E -->|是且为关键帧| G["清空待写视频后放入关键帧"]
    E -->|是且为差值帧| H["丢弃差值帧并进入等待关键帧"]
    H --> I["读端追上后请求关键帧"]
    I --> J["画面静止无新帧时重编码最后一帧"]
    J --> F
```

要点：

- 编码器在途帧超过 2 帧时，新采集帧直接丢弃，采集端同时启用“丢弃迟到视频帧”。
- 待写视频达到 2 帧后，差值帧被丢弃并进入“等待关键帧”状态；由于每个差值帧都依赖前序帧，此时画面在下一个关键帧前无法解码。
- 关键帧到达时会替换仍在排队的视频，因为它不需要前序帧。
- 关键帧请求不会在读端仍落后时发出，因为关键帧体积远大于差值帧，过早请求只会加重拥塞；读端追上后才请求。
- 画面静止时设备可能不再产生新帧，此时会把最后一帧重新编码为关键帧，并用主机时钟补齐递增时间戳，满足编码器对时间戳单调递增的要求。

**章节来源**
- [native/ios-usb-capture/Sources/Framing.swift:49-180](file://native/ios-usb-capture/Sources/Framing.swift#L49-L180)
- [native/ios-usb-capture/Sources/Encoder.swift:10-110](file://native/ios-usb-capture/Sources/Encoder.swift#L10-L110)

#### macOS 权限归属

macOS 将辅助进程的采集行为记在启动它的应用名下：

- 开发时是终端，正式运行时是 Kettu。
- 该应用的 `Info.plist` 需要 `NSCameraUsageDescription` 与 `NSMicrophoneUsageDescription`。
- 在强化运行时（Hardened Runtime）下，还需要 `com.apple.security.device.camera` 与 `com.apple.security.device.audio-input` 两项授权，并且辅助进程应带着这些授权签名。
- 辅助进程自身没有 `Info.plist` 或授权文件，也不主动申请权限；它会记录摄像头与麦克风的授权状态，当 AVFoundation 拒绝设备时上报 `permission`。

**章节来源**
- [native/ios-usb-capture/README.md:50-63](file://native/ios-usb-capture/README.md#L50-L63)
- [native/ios-usb-capture/Sources/Capture.swift:60-90](file://native/ios-usb-capture/Sources/Capture.swift#L60-L90)

### kettu-browser-host

#### 定位与帧格式

`kettu-browser-host` 是一个仅依赖标准库的 Rust 程序，由 Chromium 系浏览器作为 Native Messaging 宿主启动，宿主名为 `sh.kettu.browser`。它把浏览器侧的 Native Messaging 帧与 Kettu 桌面应用的本地 IPC 套接字做全双工中继。

Native Messaging 帧格式：

| 部分 | 长度 | 说明 |
| --- | --- | --- |
| 长度前缀 | 4 字节小端 | 表示后续 JSON 负载的字节数，不含前缀本身 |
| 负载 | 可变 | UTF-8 编码的 JSON 文本 |
| 单帧上限 | 1 MiB | 超过上限的帧不属于合法宿主协议 |

注意与两个设备辅助进程的区别：浏览器宿主使用**小端**长度且长度不包含标签；设备辅助进程使用**大端**长度且长度包含 1 字节标签。三者不可混用同一套解析器。

本地 IPC 侧按平台区分：

| 平台 | 本地 IPC 形式 |
| --- | --- |
| macOS / Linux | Unix domain socket |
| Windows | 认证回环套接字 |

**章节来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)

#### 双向中继流程

```mermaid
sequenceDiagram
    participant Ext as "Chromium 扩展"
    participant Browser as "浏览器 Native Messaging 层"
    participant Host as "kettu-browser-host"
    participant Kettu as "Kettu 本地 IPC 服务"

    Ext->>Browser: "runtime 消息"
    Browser->>Host: "stdin：4 字节小端长度 + UTF-8 JSON"
    Host->>Kettu: "本地 IPC 套接字转发"
    Kettu-->>Host: "本地 IPC 响应"
    Host-->>Browser: "stdout：4 字节小端长度 + UTF-8 JSON"
    Browser-->>Ext: "runtime 消息"
    Note over Host,Kettu: "任一方向断开即结束中继"
```

中继进程不解析业务语义，只负责帧边界与连接生命周期；因此 Kettu 侧的协议演进无需重新编译宿主。

**图表来源**
- [native/browser-host/README.md:3-5](file://native/browser-host/README.md#L3-L5)

#### 宿主清单注册（native-messaging.ts）

Chromium 通过宿主清单文件定位可执行文件，清单由 Kettu 主进程侧的 `native-messaging.ts` 负责生成与安装。清单字段遵循 Chromium Native Messaging 规范：

| 清单字段 | 取值要求 |
| --- | --- |
| `name` | `sh.kettu.browser`，必须与扩展端调用时使用的宿主名一致 |
| `description` | 描述文本 |
| `path` | `kettu-browser-host` 可执行文件的绝对路径 |
| `type` | `stdio` |
| `allowed_origins` | 允许连接该宿主的扩展来源列表，形如 `chrome-extension://<扩展 ID>/` |

安装位置随平台而异：macOS 与 Linux 位于当前用户的 `NativeMessagingHosts` 目录，Windows 则写入注册表。浏览器只在启动宿主时读取清单，因此安装或修改清单后需要重新加载扩展或重启浏览器。

**章节来源**
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)

#### 构建与调试

- 构建：`cargo test` 运行单元与集成测试（含断开连接场景），`node native/browser-host/build.mjs out/helpers` 生成并拷贝可执行文件。
- 手工调试：直接运行宿主可执行文件，向标准输入写入一帧（4 字节小端长度 + JSON），观察标准输出是否回传对应帧；标准错误可安全用于附加日志。
- 浏览器侧排查：在扩展管理页查看后台错误与宿主退出原因，确认宿主名、清单路径、`allowed_origins` 中的扩展 ID 三者一致。
- 本地 IPC 排查：确认 Kettu 正在运行且本地套接字存在；Kettu 未运行时宿主的连接会失败并结束。
- 帧解析排查：先确认长度字节序为小端、长度值等于 JSON 字节数、JSON 为 UTF-8，再检查是否超过 1 MiB。

**章节来源**
- [native/browser-host/README.md:8-12](file://native/browser-host/README.md#L1-L12)

### kettu-mcp-bridge

#### 命令与环境变量

Kettu 为每个 MCP 服务器向客户端提供一个桥：

```text
kettu-mcp-bridge mcp connect <server> --agent <agent>
```

进程依赖两个环境变量：

| 变量 | 含义 |
| --- | --- |
| `KETTU_MCP_URL` | Kettu 的回环 MCP 服务地址，形如 `http://127.0.0.1:<port>` |
| `KETTU_MCP_TOKEN` | 调用方自己的令牌 |

**章节来源**
- [native/mcp-bridge/README.md:1-14](file://native/mcp-bridge/README.md#L1-L14)

#### 连接流程

```mermaid
sequenceDiagram
    participant Agent as "MCP 客户端 / ACP 智能体"
    participant Bridge as "kettu-mcp-bridge"
    participant Kettu as "Kettu 回环 MCP 服务"

    Agent->>Bridge: "启动命令并注入 URL 与令牌"
    Bridge->>Kettu: "HTTP 请求 /bridge/<server><br/>Upgrade: kettu-mcp<br/>携带令牌、启动目录、agent"
    alt "Kettu 接受升级"
        Kettu-->>Bridge: "101 Switching Protocols"
        Agent->>Bridge: "换行分隔 JSON-RPC"
        Bridge->>Kettu: "原样透传"
        Kettu-->>Bridge: "换行分隔 JSON-RPC"
        Bridge-->>Agent: "原样透传"
    else "Kettu 未运行或拒绝连接"
        Bridge-->>Agent: "标准错误输出一行说明"
        Bridge-->>Agent: "退出码 1"
    end
```

关键约束：

- 请求路径为 `/bridge/<server>`，升级协议标识为 `kettu-mcp`，并携带令牌、桥启动时所在目录与 `agent` 名称。
- 收到 `101` 后，连接双向承载客户端的换行分隔 JSON-RPC，内容不做改写。
- 只连接回环地址，避免把令牌暴露到网络。
- Kettu 未运行或拒绝连接时，只向标准错误写一行并以状态 1 退出；它从不自行启动 Kettu，因此失败是确定性的、可被客户端立即感知的。

**图表来源**
- [native/mcp-bridge/README.md:5-16](file://native/mcp-bridge/README.md#L5-L16)

#### 构建与分发

`node native/mcp-bridge/build.mjs <folder>` 使用 Cargo 为本机架构构建并拷入目标目录；`tools/install/device-helpers.mjs` 会把它放入应用的辅助程序集合中。

**章节来源**
- [native/mcp-bridge/README.md:18-20](file://native/mcp-bridge/README.md#L18-L20)

## 依赖分析

四个进程的外部依赖刻意保持最小：

- `kettu-ios-device` 依赖 `idevice` 提供的 usbmuxd、lockdownd、镜像挂载、CoreDevice 代理、RSD 与 HID 客户端；通过 `tokio` 提供异步运行时，`serde_json` 处理 JSON 负载，`plist` 解析设备应答，`uuid` 生成会话与 SSRC 标识。它不依赖任何图形框架。
- `kettu-ios-usb-capture` 依赖 AVFoundation 与 CoreMediaIO 完成设备发现与采集，依赖 VideoToolbox 完成编码，全部由系统框架提供，构建只需 Xcode 或命令行工具。
- `kettu-browser-host` 只使用 Rust 标准库，无第三方 crate，因此构建产物小、受供应链影响面低。
- `kettu-mcp-bridge` 也只做协议转发，不引入业务依赖。

```mermaid
graph LR
    ID["kettu-ios-device"] --> IDV["idevice：usbmuxd / lockdownd / CoreDevice / HID"]
    ID --> TOKIO["tokio 运行时"]
    ID --> SERDE["serde_json 与 plist"]
    UC["kettu-ios-usb-capture"] --> AVF["AVFoundation 与 CoreMediaIO"]
    UC --> VT["VideoToolbox"]
    BH["kettu-browser-host"] --> STD["Rust 标准库"]
    MB["kettu-mcp-bridge"] --> NET["回环 HTTP 与 stdio"]
```

**图表来源**
- [native/ios-device/src/session.rs:1-20](file://native/ios-device/src/session.rs#L1-L20)
- [native/ios-device/src/input.rs:1-15](file://native/ios-device/src/input.rs#L1-L15)
- [native/ios-usb-capture/Sources/Capture.swift:1-3](file://native/ios-usb-capture/Sources/Capture.swift#L1-L3)
- [native/ios-usb-capture/Sources/Encoder.swift:1-5](file://native/ios-usb-capture/Sources/Encoder.swift#L1-L5)
- [native/browser-host/README.md:3-5](file://native/browser-host/README.md#L3-L5)
- [native/mcp-bridge/README.md:5-16](file://native/mcp-bridge/README.md#L5-L16)

## 性能考量

- **时延优先于完整性**：三个视频通道都采用“满即丢”的策略。`kettu-ios-device` 以 2 个在队访问单元为上限，`kettu-ios-usb-capture` 以编码器 2 个在途帧与输出队列 2 个视频帧为上限。丢帧后统一以关键帧恢复，避免解码器长时间显示花屏或静止画面。
- **控制消息不丢**：配置记录、屏幕元数据与状态消息必须可靠送达，否则宿主无法重建解码器，因此它们不参与丢帧。
- **关键帧请求节流**：设备端请求最小间隔约 700 毫秒、重试间隔约 1500 毫秒，避免频繁请求拖慢设备编码器；USB 采集侧在读端追上后才请求关键帧，防止大帧进一步加剧拥塞。
- **会话保活**：`kettu-ios-device` 每约 1 秒回送接收者报告；设备在约 20 秒收不到报告时会停止串流，因此音频通道即使不消费数据也必须持续回送报告。
- **停滞检测**：首个视频包 20 秒未到达即报错退出，避免宿主无限等待。
- **写端隔离**：两个设备辅助进程都用独立线程写标准输出，慢速读端不会阻塞采集、编码或输入处理；收尾时有界等待（约 2 秒），防止宿主停止读取导致进程悬挂。
- **采集侧硬件友好**：USB 采集直接使用系统硬件编码，平均码率 6 Mbps 并设置 1 秒时间窗硬上限，避免剧烈运动时突发流量压垮本地 IPC 与解码端。

**章节来源**
- [native/ios-device/src/framing.rs:21-29](file://native/ios-device/src/framing.rs#L21-L29)
- [native/ios-device/src/framing.rs:96-135](file://native/ios-device/src/framing.rs#L96-L135)
- [native/ios-device/src/video.rs:16-23](file://native/ios-device/src/video.rs#L16-L23)
- [native/ios-device/src/video.rs:399-470](file://native/ios-device/src/video.rs#L399-L470)
- [native/ios-usb-capture/Sources/Encoder.swift:10-20](file://native/ios-usb-capture/Sources/Encoder.swift#L10-L20)
- [native/ios-usb-capture/Sources/Framing.swift:90-160](file://native/ios-usb-capture/Sources/Framing.swift#L90-L160)

## 故障排查

| 现象 | 可能原因 | 排查与处置 |
| --- | --- | --- |
| 设备未出现在 `list` 输出中 | 数据线仅供电、设备未解锁、未信任此 Mac、开发者模式关闭；或 usbmuxd 不可达。USB 采集侧还要求设备在 2 秒内出现，首次加载采集插件可能更慢 | 解锁并重新插拔设备；确认信任提示已确认；用 `xcrun devicectl` 检查设备可见性；对 USB 采集可重试 `list`，必要时先执行一次 `stream` 以触发插件加载 |
| 报 `ddi-not-mounted` | 开发者磁盘映像未挂载，CoreDevice 显示服务不可用 | 执行 `xcrun devicectl device info ddiServices --device <UDID>` 完成挂载后重试 |
| 屏幕旋转后尺寸不同步 | 宿主未按 `0x10` 屏幕消息重建解码器，或忽略了新版 `0x01` 配置记录；USB 采集旋转时会重建编码会话并重发配置 | 收到 `0x10` 或 `0x01` 时重置解码器尺寸；确认方向取画面宽高判断（USB 采集）或 SpringBoard 上报与画面形状的综合结果（iOS 设备桥） |
| macOS 屏幕录制/摄像头授权被拒 | 授权记在启动辅助进程的应用名下：开发时是终端，正式运行时是 Kettu；`Info.plist` 缺描述键或强化运行时缺授权 | 在“系统设置 → 隐私与安全性”中为对应应用开启摄像头与麦克风；确认 `Info.plist` 含 `NSCameraUsageDescription`、`NSMicrophoneUsageDescription`，签名含 `com.apple.security.device.camera` 与 `com.apple.security.device.audio-input`；重启应用后重试 |
| Native Messaging 宿主清单未安装 | 清单缺失、`path` 不是绝对路径、`name` 不是 `sh.kettu.browser`、`allowed_origins` 与扩展 ID 不匹配 | 重新执行注册流程生成清单；核对清单三项关键字段；重新加载扩展或重启浏览器 |
| MCP bridge 令牌过期或端口变化 | `KETTU_MCP_TOKEN` 已失效，或 `KETTU_MCP_URL` 指向旧的回环端口 | 由 Kettu 重新注入新的 URL 与令牌并重启桥进程；桥不会自行拉起 Kettu，连接失败即以退出码 1 结束，可据此重建 |
| 报 `camera-in-use` | 设备上有前台应用占用摄像头或麦克风 | 关闭占用应用后重新开始串流 |
| 串流长时间无画面并报 `stream` | 设备已锁屏或屏幕休眠，首个视频包 20 秒未到达 | 解锁设备并保持屏幕点亮后重试 |
| 报 `not-paired` | 配对记录缺失或设备撤销了信任 | 删除旧配对记录后重新配对，并在设备上确认信任 |
| USB 采集报 `no-device` 且设备确实在线 | 5 秒等待内未匹配到 UDID；UDID 大小写或连字符差异虽已归一化，但仍可能是另一台设备 | 用 `list` 确认实际 UDID；重新插拔；确认设备处于已解锁且已信任状态 |

**章节来源**
- [native/ios-device/README.md:5-32](file://native/ios-device/README.md#L5-L32)
- [native/ios-device/src/session.rs:87-164](file://native/ios-device/src/session.rs#L87-L164)
- [native/ios-device/src/list.rs:16-80](file://native/ios-device/src/list.rs#L16-L80)
- [native/ios-usb-capture/README.md:9-63](file://native/ios-usb-capture/README.md#L9-L63)
- [native/ios-usb-capture/Sources/main.swift:30-75](file://native/ios-usb-capture/Sources/main.swift#L30-L75)
- [native/ios-usb-capture/Sources/Capture.swift:1-57](file://native/ios-usb-capture/Sources/Capture.swift#L1-L57)
- [native/browser-host/README.md:1-12](file://native/browser-host/README.md#L1-L12)
- [native/mcp-bridge/README.md:5-16](file://native/mcp-bridge/README.md#L5-L16)

## 结论

四个原生辅助进程以极小的依赖面承担了 Kettu 与外部世界之间的四类通道：

- `kettu-ios-device` 用 usbmuxd 用户态隧道取代 root 权限，换取 iOS 27 及以上设备的高质量屏幕与完整输入注入能力；其前提条件、错误码与背压策略都被显式建模，便于主进程精确定位问题。
- `kettu-ios-usb-capture` 复用系统与 QuickTime 相同的采集通道，覆盖 iOS 27 之前的版本；VideoToolbox 参数以实时性为先，丢帧与关键帧补偿逻辑保证画面在拥塞后快速恢复。
- `kettu-browser-host` 用最小实现完成 Chromium Native Messaging 与本地 IPC 的双向中继，把浏览器与桌面应用之间的协议差异隔离在一处。
- `kettu-mcp-bridge` 用一次带令牌的回环 HTTP 升级，把仅支持 stdio 的 MCP 客户端接入 Kettu 自身的服务，并在 Kettu 缺席时确定性失败。

它们的共同原则是：协议显式、错误可诊断、绝不积压、不擅自扩权或拉起其他服务。这些原则也是排查本章所有问题时最可靠的出发点。