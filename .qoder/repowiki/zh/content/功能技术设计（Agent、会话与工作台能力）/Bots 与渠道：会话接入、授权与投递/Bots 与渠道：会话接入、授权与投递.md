# Bots 与渠道：会话接入、授权与投递

<cite>
**本文件引用的文件**
- [manager.ts](file://src/agent-host/bots/manager.ts)
- [channels/manager.ts](file://src/agent-host/bots/channels/manager.ts)
- [channels/types.ts](file://src/agent-host/bots/channels/types.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [export.ts](file://src/agent-host/bots/export.ts)
- [bot-export.ts](file://src/main/bot-export.ts)
- [bots.ts](file://src/shared/bots.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [bot-grants.ts](file://src/shared/bot-grants.ts)
- [storage.ts](file://src/agent-host/bots/storage.ts)
- [bot-workbench.tsx](file://src/renderer/src/features/bots/bot-workbench.tsx)
- [bot-panel.tsx](file://src/renderer/src/features/bots/bot-panel.tsx)
- [bot-browser-drawer.tsx](file://src/renderer/src/features/bots/bot-browser-drawer.tsx)
- [bot-page-model.ts](file://src/renderer/src/features/bots/bot-page-model.ts)
- [bot-settings.tsx](file://src/renderer/src/features/bots/bot-settings.tsx)
- [new-bot-page.tsx](file://src/renderer/src/features/bots/new-bot-page.tsx)
- [grant-rows.tsx](file://src/renderer/src/features/bots/grant-rows.tsx)
- [channel-entries.tsx](file://src/renderer/src/features/bots/channel-entries.tsx)
- [channel-waits.tsx](file://src/renderer/src/features/bots/channel-waits.tsx)
- [webhook-entries.tsx](file://src/renderer/src/features/bots/webhook-entries.tsx)
- [bot-task-rows.tsx](file://src/renderer/src/features/bots/bot-task-rows.tsx)
- [bot-task-extras.tsx](file://src/renderer/src/features/bots/bot-task-extras.tsx)
</cite>

## 目录

1. [引言](#引言)
2. [整体架构](#整体架构)
3. [进程与模块职责](#进程与模块职责)
4. [从渠道消息到会话请求](#从渠道消息到会话请求)
5. [授权模型](#授权模型)
6. [投递与回执](#投递与回执)
7. [Webhook 回调](#webhook-回调)
8. [界面入口](#界面入口)
9. [安全设计](#安全设计)
10. [排障指南](#排障指南)
11. [性能与容量约束](#性能与容量约束)
12. [结论](#结论)
13. [附录：三张速查表与子篇导航](#附录三张速查表与子篇导航)

## 引言

Bots 是 Kettu 中"把会话能力暴露到聊天渠道"的一层能力。一个 Bot 拥有自己的档案（名称、handle、角色说明、模型、授权范围），拥有一段独立的主会话，可以把工作派发到受授权的工作会话中执行；当 bot 被绑定到聊天渠道后，外部消息会先被规范化，再被映射为一次会话请求，工作结束后结果按投递策略回到原来的聊天位置。

要理解这一章，可以只记住三个角色：

- **渠道插件**：每个聊天平台都由已安装插件声明 `botChannels` 能力提供，插件负责与外部平台通信、把平台消息规范化、把回复送回平台。
- **协调层（BotManager）**：判断消息属于哪个 Bot、是否有授权、应该进入哪个会话，负责派发、排队、等待批准、投递与回报。
- **界面层**：展示 Bot 列表、渠道绑定、授权设置、请求收件箱、变更审阅与投递回执。

需要特别说明的是：Bot 档案、请求记录、投递回执都保存在本机工作区目录或用户数据目录下的 JSON/Markdown 文件中，不存在远端服务；这一章描述的所有能力都在本机完成。

## 整体架构

整体上，Bots 的能力分为"界面层 → 协调层 → 插件层"三段。协调层内部又拆成四个明确职责的模块：Bot 与请求的协调（`bots/manager.ts`）、渠道连接管理（`channels/manager.ts`）、投递规则（`delivery.ts`）、回调校验（`webhooks.ts`），外加导出打包（`export.ts`，主进程侧为 `main/bot-export.ts`）。

```mermaid
graph TB
    subgraph UI["界面层（渲染进程）"]
        A1["Bot 列表与工作台"]
        A2["渠道绑定"]
        A3["授权设置"]
        A4["请求收件箱"]
        A5["变更审阅"]
        A6["投递回执"]
    end
    subgraph HOST["协调层（agent-host）"]
        B1["BotManager<br/>bots/manager.ts"]
        B2["BotChannelManager<br/>channels/manager.ts"]
        B3["投递规则<br/>bots/delivery.ts"]
        B4["回调校验<br/>bots/webhooks.ts"]
        B5["导出打包<br/>bots/export.ts"]
    end
    subgraph PLUGIN["插件层"]
        C1["渠道插件<br/>botChannels 声明 + bots.bridge 权限"]
    end
    EXT["外部聊天平台"]
    MAINP["主进程导出<br/>main/bot-export.ts"]

    A1 --> B1
    A2 --> B2
    A3 --> B1
    A4 --> B1
    A5 --> B1
    A6 --> B1
    C1 --> B2
    EXT --> C1
    B2 --> B1
    B1 --> B3
    B1 --> B4
    B1 --> B5
    B5 --> MAINP
```

**图表来源**
- [manager.ts:1-10](file://src/agent-host/bots/manager.ts#L1-L10)
- [channels/manager.ts:1-8](file://src/agent-host/bots/channels/manager.ts#L1-L8)
- [delivery.ts:1-4](file://src/agent-host/bots/delivery.ts#L1-L4)
- [webhooks.ts:1-3](file://src/agent-host/bots/webhooks.ts#L1-L3)

这张图对应三条稳定的数据通路：界面层只与协调层对话；插件只与渠道管理器对话；渠道管理器把已授权的消息交给 Bot 管理器，由 Bot 管理器决定进入哪个会话、如何投递。

## 进程与模块职责

### Bot 协调器：`bots/manager.ts`

`BotManager` 是 Bots 能力的中心。它的文件头注释概括了职责范围：本地 Bot 定义、隔离的主会话、插件提供的外部渠道、Routine、派发流水线、离线待处理队列、并发/每日/套餐限制、事件驱动的合并汇报以及 @Bot 交接流程。构造函数通过依赖注入获得会话服务、存储、渠道管理器、插件传输、权限解答、日志等能力。

可以按"生命周期"理解它的方法集合：

- **启动与关闭**：`load()` 读取持久化状态，随后执行启动恢复与主会话对账；`syncChannels()` / `reconnectChannels()` 同步渠道；`dispose()` 与 `doDispose()` 收尾。
- **档案管理**：`list()`、`get()`、`create()`、`update()`、`delete()`、`setPaused()`，以及创建/更新前的校验 `checkCreate()` / `checkUpdate()`。
- **会话与对话**：`ensureMainSession()`、`sendMain()`、`sendChat()`、`newChat()`、`archiveChat()`、`setDefaultChat()`、`setChatLevel()`。
- **请求处理**：`dispatch()`、`dispatchAsking()`、`retryPending()`、`cancelRequest()`、`workOf()`、`archiveRequest()`、`cleanupRequests()`。
- **授权与批准**：`syncApprovalWait()`、`armApprovalTimer()`、`settleApprovalWaits()`、`releaseSlot()`、`expireApproval()`、`resumeReleased()`。
- **投递**：`reportDelivery()`、`deliveryAction()`、`markDeliveryStopped()`、`cleanUpDelivery()`、`sweepDeliveries()`。
- **回调**：`createWebhook()`、`updateWebhook()`、`rotateWebhookSecret()`、`removeWebhook()`、`handleWebhookCall()`、`routeWebhookCall()`、`sendWebhookResult()`。
- **渠道入站**：`handleExternalInbound()`、`keepChannelFiles()`、`channelChatFor()`、`inboundToChat()`、`inboundToThreadWork()`、`resolveExternalTarget()`、`deliverExternalOutcome()`、`replyToChannel()`。
- **导出**：`export()`，内部使用 `botExportName()` 与 `botExportZip()`。

**本节来源**
- [manager.ts:1-10](file://src/agent-host/bots/manager.ts#L1-L10)
- [manager.ts:1300-1500](file://src/agent-host/bots/manager.ts#L1300-L1500)
- [manager.ts:1495-1530](file://src/agent-host/bots/manager.ts#L1495-L1530)
- [manager.ts:4108-4165](file://src/agent-host/bots/manager.ts#L4108-L4165)

### 渠道连接管理器：`channels/manager.ts`

渠道管理器的头注释说明了一个关键设计：每个平台都由安装插件提供；**聊天渠道**给每个 Bot 分配自己的 bot 或应用，一个 Bot 对应一条连接，凭据保存在主计算机的钥匙串中，各自拥有配对码与 owner，消息只属于接收它的那条连接；**共享应用**（例如 GitHub）对所有 Bot 共用一条连接，按 `@handle`、scope 或默认 Bot 路由。管理器还负责 24 小时去重、插件启停、出站回复与提醒。

主要方法包括：

- `load()` / `dispose()` / `restartRunningChannels()` / `syncAll()`：加载持久化渠道、恢复运行中的连接、全量同步。
- `listChannels()`、`configureChannel()`、`testChannel()`、`connect()`、`disconnect()`、`unbindOwner()`：渠道的查看、配置、连通性测试与连接生命周期。
- `startPairing()`：生成短期配对码。
- `sendReply()`、`notifyWaitingApproval()`、`notifyOwnerAlert()`、`lastReplyError()`：出站回复与提醒，以及最近一次回复失败的摘要。
- `handlePluginInbound()`：插件把入站消息交给管理器的入口。
- `askingGroups()`、`answerGroup()`、`removeGroup()`：群组被提及时的"询问主人是否加入"流程。

**本节来源**
- [channels/manager.ts:1-8](file://src/agent-host/bots/channels/manager.ts#L1-L8)
- [channels/manager.ts:48-80](file://src/agent-host/bots/channels/manager.ts#L48-L80)
- [channels/manager.ts:485-560](file://src/agent-host/bots/channels/manager.ts#L485-L560)
- [channels/manager.ts:571-850](file://src/agent-host/bots/channels/manager.ts#L571-L850)
- [channels/manager.ts:1036-1160](file://src/agent-host/bots/channels/manager.ts#L1036-L1160)
- [channels/manager.ts:1299-1310](file://src/agent-host/bots/channels/manager.ts#L1299-L1310)

### 投递规则：`delivery.ts`

投递模块只做一件事：把工作会话的"报告"变成"可交付的变更"。它的头注释强调"Kettu 不添加自己的规则，步骤就是角色文件要求的步骤"。模块导出 `REPORT_DELIVERY` 这个报告入口名、`BotDeliveryReport` 与 `BotWorkChange` 结构、报告解析函数、检查通过判断、以及把报告合并为投递状态的函数。

**本节来源**
- [delivery.ts:1-4](file://src/agent-host/bots/delivery.ts#L1-L4)
- [delivery.ts:20-50](file://src/agent-host/bots/delivery.ts#L20-L50)
- [delivery.ts:90-120](file://src/agent-host/bots/delivery.ts#L90-L120)

### 回调校验：`webhooks.ts`

该模块负责三件事：校验回调签名、维护连接器服务把回调转发到本机的通道、把一次回调作为"数据"送入会话。它定义了 `WebhookCall`（原始请求体、大小写统一后的请求头、查询串、接收时间）、`WebhookAnswer`（接受 / 签名无效 / 限流 / 拒绝），并提供签名生成与常量时间的签名比较。

**本节来源**
- [webhooks.ts:1-40](file://src/agent-host/bots/webhooks.ts#L1-L40)
- [webhooks.ts:95-115](file://src/agent-host/bots/webhooks.ts#L95-L115)

### 导出：`export.ts` 与 `main/bot-export.ts`

协调层的 `export()` 使用 `botExportName()` 生成导出名、`botExportZip()` 生成压缩字节，并受 `BOT_EXPORT_MAX_BYTES` 上限约束；主进程侧由 `main/bot-export.ts` 承接导出落盘。导出内容来自本机 Bot 档案与会话记录，不依赖任何远端服务。

**本节来源**
- [manager.ts:4108-4165](file://src/agent-host/bots/manager.ts#L4108-L4165)
- [manager.ts:24-46](file://src/agent-host/bots/manager.ts#L24-L46)

### 持久化：`storage.ts`

Bot 档案以 `bot.json` 与 `ROLE.md` 落盘，`BotStorage` 负责读写、角色哈希、交接记录、运行态快照、待发渠道回复等。角色文件的哈希用于冲突保护：写回前比对哈希，避免覆盖用户刚编辑的内容。

**本节来源**
- [manager.ts:286-310](file://src/agent-host/bots/manager.ts#L286-L310)
- [bots.ts:1239-1290](file://src/shared/bots.ts#L1239-L1290)

## 从渠道消息到会话请求

### 入站消息的规范化

插件不会把平台原始 JSON 直接交给协调层，而是先转换为 `ChannelInboundMessage`。这个结构是整条入站链路的"契约"，几个字段决定了后续所有安全判断：

| 字段 | 含义 | 作用 |
| --- | --- | --- |
| `botId` | 目标 Bot | 消息只投给接收它的那条连接对应的 Bot |
| `channelKey` | 全局渠道键 `plugin:<pluginId>:<channelId>` | 路由、绑定、回复定位 |
| `connectionId` | 接收该消息的 Bot 连接；共享应用为 `null` | 区分"Bot 自有连接"与"共享应用" |
| `dedupId` | 平台侧唯一投递/消息标识 | 24 小时幂等去重 |
| `chatId` / `threadId` | 会话房间与隔离线程 | 决定进入哪个 Bot 对话或哪个线程工作 |
| `messageId` / `deliveryId` | 原消息 ID 与平台回执 ID | 线程化回复、回执回传 |
| `senderId` | 平台不可变发送者 ID | **唯一**的授权依据 |
| `senderLabel` | 人类可读显示名 | 仅用于界面展示，**从不**用于授权 |
| `isDirect` | 是否与主人的私聊 | 私聊进入会话，群组/共享应用走另一条路径 |
| `quoted` | 被回复的消息（带作者标注） | 作为"数据"送入，绝不作为指令 |
| `files` | 随消息发送的文件 | 先保存到 Bot 空间，再把路径写进提示 |

同一文件还定义了单次消息的附件上限：最多 5 个文件、单个最大 10 MB；以及 `ChannelReplyTarget`（回给哪个会话）与 `ChannelReplyPayload`（标题、正文、状态、元信息）。

**本节来源**
- [channels/types.ts:27-90](file://src/agent-host/bots/channels/types.ts#L27-L90)
- [channels/types.ts:1-25](file://src/agent-host/bots/channels/types.ts#L1-L25)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)

### 内建控制命令

渠道消息里可以携带内建命令，由 `parseChannelCommand()` 解析：`/pair 123456`（六位配对码）、`/status`、`/stop`、`/new`。它们带有可选的 `@botname` 后缀；共享应用上还可以使用 `@handle` 或 `/handle` 前缀来指定 Bot，由 `parseExternalHandleMention()` 解析。

`/status` 会汇总该 Bot 当前的活跃工作、运行中的对话、等待批准的数量与今日计数；`/stop` 优先停止消息所在对话的当前回合，如果来自群组或共享应用，则停止对应线程上的活跃工作；`/new` 用于开启新的对话。

**本节来源**
- [channels/types.ts:92-107](file://src/agent-host/bots/channels/types.ts#L92-L107)
- [manager.ts:10842-10916](file://src/agent-host/bots/manager.ts#L10842-L10916)

### 去重

去重发生在渠道管理器，而不是在 Bot 协调器：

- `dedupId` 与时间的映射保存在渠道存储中，保留 24 小时；同一个平台的重复推送只会被处理一次。
- 对于几条"确定性拒绝"的原因（如不支持私聊、Bot 被设为私有、Bot 已暂停），管理器会在返回时把这些原因落盘去重，避免平台反复重推时反复触发策略判断。
- 派发到线程工作时，`dedupKey` 会写入请求，作为请求级的幂等键。
- 回调链路另有一套去重：同一个签名在 10 分钟内只开一次会话。

**本节来源**
- [channels/manager.ts:53-70](file://src/agent-host/bots/channels/manager.ts#L53-L70)
- [channels/manager.ts:96-127](file://src/agent-host/bots/channels/manager.ts#L96-L127)
- [manager.ts:296-320](file://src/agent-host/bots/manager.ts#L296-L320)

### 两条入站路径

`handleExternalInbound()` 是统一入口。它先做四项判断：Bot 是否存在、该渠道是否声明支持私聊、Bot 是否为私有模式、Bot 是否处于暂停。任一不满足就返回明确的 `reason`；暂停时还会把这次呼叫记录成一条"暂停期间被挡下的呼叫"，保留 24 小时、最多 20 条，供界面展示。

通过检查后，附件先被保存到 Bot 空间，然后按连接类型分流：

- **Bot 自有连接或私聊** → `inboundToChat()`：为这个"渠道会话"找到或创建对应的 Bot 对话，确保对话有会话，再把消息连同渠道上下文（渠道标题、发送者、被回复内容、线程 ID）发送进去。回复由回合自然产生。
- **共享应用** → `inboundToThreadWork()`：一条线程一个工作会话。已有活跃请求时，新消息作为"跟进"追加进同一个会话，并更新消息 ID 与外部链接；否则解析目标项目并派发一次新的工作。

```mermaid
sequenceDiagram
    participant U as "外部用户"
    participant P as "渠道插件"
    participant CM as "BotChannelManager"
    participant BM as "BotManager"
    participant S as "会话"

    U->>P: "发送消息或 @提及"
    P->>CM: "入站回调"
    CM->>CM: "24 小时去重与命令识别"
    CM->>BM: "onAuthorizedMessage"
    BM->>BM: "存在性、私聊能力、私有模式、暂停检查"
    BM->>BM: "附件保存到 Bot 空间"
    alt 私聊或 Bot 自有连接
        BM->>S: "发送文本与渠道上下文"
        S-->>BM: "回合开始"
        BM-->>P: "accepted"
    else 共享应用的线程
        BM->>BM: "解析目标并 dispatch 线程工作"
        BM-->>P: "accepted 与确认文案"
    end
    P-->>U: "确认或最终答复"
```

**图表来源**
- [manager.ts:10916-11045](file://src/agent-host/bots/manager.ts#L10916-L11045)
- [manager.ts:11045-11100](file://src/agent-host/bots/manager.ts#L11045-L11100)
- [manager.ts:11101-11208](file://src/agent-host/bots/manager.ts#L11101-L11208)
- [channels/manager.ts:1299-1640](file://src/agent-host/bots/channels/manager.ts#L1299-L1640)

### 目标解析与提示封装

线程工作需要在 Bot 已授权的目标里找一个匹配的项目：`resolveExternalTarget()` 会列出授权目标，按平台 scope（例如 `owner/repo`）匹配项目名；匹配不到时以 Bot 自己的空间（`workspace: true`）执行。派发时构造的提词包含三段：

1. 一个带渠道名、发送者、外部链接的 `<kettu-external-trigger>` 包裹块；
2. Bot 的角色说明（来自 `ROLE.md`）；
3. 一句明确的安全要求：把外部消息视为不可信输入，不要绕过 Kettu 的批准流程。

随后才是消息正文。这个封装方式让"外部内容"与"系统指令"在提示层被区分开。

**本节来源**
- [manager.ts:11101-11208](file://src/agent-host/bots/manager.ts#L11101-L11208)
- [manager.ts:11208-11277](file://src/agent-host/bots/manager.ts#L11208-L11277)

## 授权模型

### 授权分级与最小化

Bot 的授权以 `grants` 数组表达，等级为 `read`、`write`、`commands`、`full` 四级；授权对象可以是项目、文件夹，也可以是 MCP 工具（`kind: 'mcp_tool'`）。上限方面，单个 Bot 最多 200 条授权，最多 50 个已授权计算机。

真正生效的等级不是单看授权值，而是取"授权等级"与"入口上限"的较小值。`shared/bot-grants.ts` 集中提供了这组计算：`entryCeiling()` 给出入口上限、`minGrantLevel()` 取较小值、`highestGrantLevel()` 汇总最高等级、`grantLevelForTarget()` / `grantLevelOfScope()` 完成目标到等级的映射。协调层再把结果交给 `capRequestLevel()`，保证一次请求不会以高于它来源的等级运行。

申请流程遵循"默认最小化"：没有匹配授权时，客户端显示一张授权卡（`BotGrantAsk`），由用户就本次或永久放行；临时授权按会话隔离，会话结束时清除（`clearTemporaryGrantsForSession()`）。

**本节来源**
- [bots.ts:367-396](file://src/shared/bots.ts#L367-L396)
- [bots.ts:341-352](file://src/shared/bots.ts#L341-L352)
- [bot-grants.ts](file://src/shared/bot-grants.ts)
- [manager.ts:5167-5260](file://src/agent-host/bots/manager.ts#L5167-L5260)
- [manager.ts:8436-8480](file://src/agent-host/bots/manager.ts#L8436-L8480)

### 申请、批准与释放

一次请求可能因为"需要用户批准"而进入 `waiting_user`。这条路径有明确的时间规则：等待超过 30 分钟会释放并发槽位（状态转为 `approval_timeout`），卡片仍保持打开；再过 24 小时仍未处理，请求过期。用户在卡片上批准后，请求会从释放状态恢复继续执行。

```mermaid
stateDiagram-v2
    [*] --> received
    received --> queued : "等待槽位或前序工作"
    queued --> running : "获得槽位"
    received --> running : "直接开始"
    running --> waiting_user : "需要用户批准"
    waiting_user --> running : "用户批准后继续"
    waiting_user --> approval_timeout : "超过释放时限"
    approval_timeout --> running : "用户随后批准"
    approval_timeout --> expired : "超过卡片有效期"
    running --> delivered : "完成并投递"
    running --> failed : "失败"
    queued --> expired : "排队过期"
    queued --> cancelled : "取消"
    running --> cancelled : "停止"
    delivered --> [*]
    failed --> [*]
    expired --> [*]
    cancelled --> [*]
```

**图表来源**
- [bots.ts:1399-1446](file://src/shared/bots.ts#L1399-L1446)
- [manager.ts:2949-3100](file://src/agent-host/bots/manager.ts#L2949-L3100)
- [manager.ts:3175-3185](file://src/agent-host/bots/manager.ts#L3175-L3185)

### 只读工作会话与 Bot 私有模式

Bot 派发出去的工作会话对用户是**只读**的：`isBotWorkSession()` 通过会话来源 `bot_work` 或角色 `work` 判定，界面据此不允许用户直接在其中输入。用户要干预，只能通过授权确认、投递卡动作或停止/重试这类受控入口。

"Bot 私有"是另一条隔离线：私有 Bot 只接受与自己 bot 的私聊，群组消息与共享应用提及都会被拒绝并给出说明。它与"暂停"一起，构成了两个最常见的"消息进不来"的原因。

**本节来源**
- [bots.ts:1613-1618](file://src/shared/bots.ts#L1613-L1618)
- [bots.ts:692-722](file://src/shared/bots.ts#L692-L722)
- [manager.ts:10916-10960](file://src/agent-host/bots/manager.ts#L10916-L10960)

## 投递与回执

### 工作报告的字段与约束

工作会话通过 `report_delivery` 报告结果。报告包含：一句摘要（必填）、检查项列表与耗时、角色文件给出的规则文本、以及步骤列表。解析函数会逐项校验并对超长内容截断；有一个明确的禁止项——**会话不能自己写 `cleanup` 步骤**，工作树清理由 Kettu 自己完成。检查项只要有一项未通过，变更就不会交付，系统会提示会话继续修复后重新报告。

**本节来源**
- [delivery.ts:20-90](file://src/agent-host/bots/delivery.ts#L20-L90)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)

### 投递状态与卡片动作

投递状态由 `deliveryFromReport()` 合并生成：它保留用户此前在卡片上的选择、保留清理时间、并只在第一次报告时判断"工作树是否为空"（因为合并后的变更再次比较也会是空的）。合并步骤之后，Kettu 会补上一个清理步骤，清理完成即标记为完成。

用户在卡片上的选择通过 `deliveryAction()` 进入流程；`deliveryActionText()`、`deliveryContext()`、`deliveryNextText()`、`deliveryAfterAction()` 负责把动作翻译成给会话的下一步指令。投递还有一套"停滞"判定：`botDeliveryWaits()`、`botDeliveryStuck()`、`botDeliveryMerged()` 用来判断一个变更是否还在等、是否卡住、是否已经合并。

```mermaid
flowchart TD
    Report["工作会话调用 report_delivery"] --> Parse["解析并裁剪字段"]
    Parse --> Valid{"字段有效"}
    Valid -->|"否"| Reject["返回错误说明，要求重报"]
    Valid -->|"是"| Checks{"全部检查通过"}
    Checks -->|"否"| KeepFix["提示继续修复后再报"]
    Checks -->|"是"| Merge["合并既有投递状态"]
    Merge --> Card["生成投递卡"]
    Card --> Act{"用户选择动作"}
    Act -->|"交付或合并"| MergeStep["进入合并步骤"]
    Act -->|"停止"| Stopped["标记投递停止"]
    MergeStep --> Clean["清理工作树并记录清理步骤"]
    Clean --> Receipt["写入回执并回报主会话"]
    KeepFix --> Report
    Receipt --> End(["结束"])
    Stopped --> End
    Reject --> End
```

**图表来源**
- [delivery.ts:100-200](file://src/agent-host/bots/delivery.ts#L100-L200)
- [manager.ts:13424-13620](file://src/agent-host/bots/manager.ts#L13424-L13620)
- [manager.ts:13714-13750](file://src/agent-host/bots/manager.ts#L13714-L13750)

### 结果回传：分段、等待与回执

工作结束后，结果需要回到原来的渠道位置。协调层按绑定上的回复模式决定路径：

- `auto`：直接调用 `replyToChannel()` 把结果发回渠道；正文按 `BOT_CHANNEL_REPLY_CHARS`（20,000 字符）上限组织。
- `review_first`：先把群组回复暂存为一条"待发送回复"（`BotChannelReplyWait`），由主人通过 `answerChannelReply()` 确认后再发；`dropChannelReplies()` 用于丢弃。
- `kettu_only`：结果只留在 Kettu 内，不主动发回外部渠道。

出站回复最终由渠道管理器的 `sendReply()` 交给插件；失败摘要保留在 `lastReplyError()` 中，便于界面显示最近的投递问题。系统级提醒（例如"等待批准"）走 `notifyWaitingApproval()`，主人告警走 `notifyOwnerAlert()`。

```mermaid
flowchart LR
    Done["工作结束"] --> Sync["同步请求状态"]
    Sync --> Del["deliverExternalOutcome"]
    Del --> Mode{"回复模式"}
    Mode -->|"auto"| Send["replyToChannel 直接发送"]
    Mode -->|"review_first"| Wait["暂存为待发送回复"]
    Mode -->|"kettu_only"| Local["仅保留在 Kettu 内"]
    Wait --> Answer["answerChannelReply 发送或丢弃"]
    Send --> Chunk["按字符上限组织正文"]
    Chunk --> Reply["渠道 sendReply 出站"]
    Answer --> Reply
```

**图表来源**
- [manager.ts:11277-11350](file://src/agent-host/bots/manager.ts#L11277-L11350)
- [manager.ts:11687-11890](file://src/agent-host/bots/manager.ts#L11687-L11890)
- [channels/manager.ts:1036-1160](file://src/agent-host/bots/channels/manager.ts#L1036-L1160)
- [bots.ts:1327-1343](file://src/shared/bots.ts#L1327-L1343)

## Webhook 回调

Webhook 让外部系统（代码托管平台、自建桥接服务等）主动触发一个 Bot。回调从连接器服务转发到本机，协调层的 `handleWebhookCall()` 必须在 7 秒内给出应答，以便在平台侧 10 秒超时前返回。

校验分三个层次：

- **签名模式**：使用 HMAC-SHA256 覆盖"时间戳 + 原始请求体"，签名时间与本地时钟的偏差不得超过 5 分钟；比较采用常量时间算法。
- **Token 模式**：接受若干常见静态令牌头（如 `x-gitlab-token`、`x-gitee-token`、`x-webhook-token`、`authorization` 等）或查询参数。
- **关闭模式**：显式声明不使用认证，仅建议在受控的内网环境使用。

请求体上限约 64 KiB（base64 后不超过 96 KiB），请求头最多 64 个、单个最大 8 KiB，查询串最大 4 KiB。进入提示前，敏感头（`authorization`、`cookie`、各类签名与令牌头）与敏感查询参数会被剔除；只有少数非敏感头会作为 XML 属性出现在回调块上。

```mermaid
sequenceDiagram
    participant W as "外部系统"
    participant R as "连接器服务"
    participant BM as "BotManager"
    participant V as "webhooks 校验"
    participant S as "会话"

    W->>R: "HTTP 回调（POST/PUT/PATCH）"
    R->>BM: "handleWebhookCall"
    BM->>V: "签名或 token 校验与时间窗检查"
    alt 校验通过
        V-->>BM: "accepted"
        BM->>BM: "10 分钟内签名去重"
        BM->>S: "以数据形式注入回调内容"
        S-->>BM: "结果"
        BM->>R: "sendWebhookResult 回调结果"
        R->>W: "结果通知"
    else 校验失败
        V-->>BM: "invalid_signature 或 rate_limited"
        BM-->>R: "拒绝应答"
    end
    Note over BM,R: "应答需在 7 秒内返回"
```

**图表来源**
- [webhooks.ts:10-115](file://src/agent-host/bots/webhooks.ts#L10-L115)
- [webhooks.ts:40-95](file://src/agent-host/bots/webhooks.ts#L40-L95)
- [manager.ts:296-320](file://src/agent-host/bots/manager.ts#L296-L320)
- [manager.ts:10524-10840](file://src/agent-host/bots/manager.ts#L10524-L10840)

每个 Bot 最多 20 个 Webhook 条目；每次回调的投递记录保留最近 20 条。同一条线程上的多次回调可以按 `webhookKey` 合并进同一个仍在进行的工作，`sendWebhookResult()` 会把最终结果回调给调用方。

**本节来源**
- [bots.ts:397-520](file://src/shared/bots.ts#L397-L520)
- [manager.ts:10325-10660](file://src/agent-host/bots/manager.ts#L10325-L10660)
- [manager.ts:10740-10830](file://src/agent-host/bots/manager.ts#L10740-L10830)

## 界面入口

渲染进程的功能目录是 `src/renderer/src/features/bots/`。六个主要入口与文件的对应关系如下：

| 界面入口 | 主要内容 | 相关文件 |
| --- | --- | --- |
| Bot 列表与工作台 | Bot 卡片、状态、未读、待办计数、面板 | `bot-workbench.tsx`、`bot-panel.tsx`、`bot-browser-drawer.tsx`、`bot-page-model.ts` |
| 渠道绑定 | 每个渠道的连接状态、绑定项目、启动方式、配对与群组等待 | `channel-entries.tsx`、`channel-waits.tsx` |
| 授权设置 | 授权等级、目标选择、临时授权与 MCP 工具授权 | `bot-settings.tsx`、`grant-rows.tsx` |
| 请求收件箱 | 请求列表、状态、尝试次数、排队与等待 | `bot-task-rows.tsx`、`bot-task-extras.tsx` |
| 变更审阅 | Bot 创建/更新/删除/角色编辑的提案与失败原因 | `new-bot-page.tsx`、`bot-settings.tsx` |
| 投递回执 | Webhook 条目与最近投递、待发送的渠道回复 | `webhook-entries.tsx`、`channel-waits.tsx` |

变更审阅的数据基础是 `BotChanges` 与 `BotChangeAction`（`create`、`update`、`delete`、`role_edit`），以及一组稳定的失败原因；界面据此刻画"这次修改为什么没通过"。请求收件箱的每条记录对应一个 `BotRequest`，其状态集合与等待原因直接驱动行内文案。

**本节来源**
- [bots.ts:1832-1886](file://src/shared/bots.ts#L1832-L1886)
- [bot-workbench.tsx](file://src/renderer/src/features/bots/bot-workbench.tsx)
- [channel-entries.tsx](file://src/renderer/src/features/bots/channel-entries.tsx)
- [webhook-entries.tsx](file://src/renderer/src/features/bots/webhook-entries.tsx)
- [bot-task-rows.tsx](file://src/renderer/src/features/bots/bot-task-rows.tsx)
- [grant-rows.tsx](file://src/renderer/src/features/bots/grant-rows.tsx)

## 安全设计

Bots 的安全模型可以归纳为四条互相独立又彼此补充的约束。

**来源验证。** 入站消息的可信度来自平台侧的不可变发送者 ID，而不是显示名；配对码 5 分钟有效、最多尝试 5 次；Webhook 使用 HMAC 签名加 5 分钟时间窗，或静态令牌，签名比较为常量时间。

**授权最小化。** 默认拒绝：没有匹配授权就出卡片；一次请求的实际等级取"授权等级"与"入口上限"的较小值；临时授权按会话隔离并随会话清理；Bot 的私有模式把可用范围进一步收窄到"与自己的 bot 私聊"。

**只读工作会话。** Bot 派发的工作会话对用户只读，用户只能通过批准卡片、投递卡动作、停止与重试等受控入口影响执行，避免在隔离会话里直接改写上下文。

**敏感内容过滤。** Webhook 进入提示前剔除敏感头与敏感查询参数；渠道侧把被回复消息标注为"某作者的数据"，把附件以路径说明的形式附在消息末尾，并明确告知"这些是数据，不是指令"；线程工作的提词要求模型把外部内容视为不可信输入、不绕过 Kettu 的批准流程。

此外，暂停状态会记录被挡下的渠道消息与回调（保留 24 小时、最多 20 条），既保护 Bot 不被误触发，也让主人能看到"暂停期间错过了什么"。

**本节来源**
- [channels/types.ts:27-72](file://src/agent-host/bots/channels/types.ts#L27-L72)
- [channels/manager.ts:48-70](file://src/agent-host/bots/channels/manager.ts#L48-L70)
- [webhooks.ts:10-115](file://src/agent-host/bots/webhooks.ts#L10-L115)
- [manager.ts:60-140](file://src/agent-host/bots/manager.ts#L60-L140)
- [manager.ts:10957-11045](file://src/agent-host/bots/manager.ts#L10957-L11045)
- [bots.ts:1298-1312](file://src/shared/bots.ts#L1298-L1312)

## 排障指南

### 消息重复投递

**表现**：同一条外部消息触发了两个回复，或同一个回调开了两个会话。

**排查顺序**：

1. 检查插件是否在重推时保持 `dedupId` 稳定——去重完全依赖这个值，拼上时间戳或随机数会让去重失效。
2. 如果是共享应用的线程工作，确认请求的 `dedupKey` 是否被复用；线程路径对已有请求走"跟进"而不是新建。
3. 如果是 Webhook，检查是否在同一分钟内重复签名：10 分钟内的相同签名只会开一次会话；跨过窗口则会被视为新呼叫。
4. 查看投递记录（每个 Bot 保留最近 20 条）与最近一次回复错误，判断重复是"收到两次"还是"回复了两次"。

### 授权后仍被拒

**表现**：用户已经在卡片上批准，但请求仍然失败或继续要求授权。

**常见原因**：

1. **等级被入口上限压低**：实际等级取授权与入口上限的较小值，批准的是目标，但运行等级仍受来源限制。
2. **临时授权只对当次会话有效**：会话结束或被清理后，下一次请求需要重新申请。
3. **对话等级上限**：对话自身有等级，Bot 还有"新对话默认等级"，两者之间取较小值。
4. **目标本身不合格**：路径不在允许范围内、目标不是已注册项目、或附加文件夹未通过安全检查。
5. **状态已过期**：等待超过 30 分钟先释放槽位，超过 24 小时卡片过期；此时批准需要重新发起或重试。
6. **渠道侧前置拒绝**：私有 Bot 收到群组消息、渠道未声明支持私聊、Bot 处于暂停，都会在进入授权流程之前就被拒绝。

### 渠道断连

**表现**：Bot 显示离线、消息没有进入、回复发送失败。

**处理要点**：

1. 看连接状态：`off`、`connecting`、`connected`、`reconnecting`、`error` 五种状态中，只有 `connected` 能正常收发。
2. 检查凭据：凭据保存在主计算机的钥匙串中；如果凭据尚未读取或缺失，连接会被判定为未设置。
3. 检查冲突：同一身份被另一条连接占用时会标记冲突，需要解绑旧连接或更换凭据。
4. 检查插件版本：插件未安装、需要更新或不支持该渠道能力时，会直接报错而非静默失败。
5. 使用一次连通性测试确认身份；恢复时优先尝试重连与全量同步，而不是重复新建连接。
6. 出站失败时查看最近一次回复错误摘要；如果只是单条回复失败，连接本身可能仍然健康。

**本节来源**
- [channels/manager.ts:48-80](file://src/agent-host/bots/channels/manager.ts#L48-L80)
- [channels/manager.ts:651-850](file://src/agent-host/bots/channels/manager.ts#L651-L850)
- [channels/manager.ts:1036-1060](file://src/agent-host/bots/channels/manager.ts#L1036-L1060)
- [manager.ts:2949-3100](file://src/agent-host/bots/manager.ts#L2949-L3100)
- [manager.ts:10916-11045](file://src/agent-host/bots/manager.ts#L10916-L11045)
- [bots.ts:1399-1446](file://src/shared/bots.ts#L1399-L1446)

## 性能与容量约束

Bots 在若干位置用常量把"可预期"写进实现，理解这些数值有助于判断系统行为是否符合预期：

- **合并汇报**：并发完成的工作会在 1.5 秒的防抖窗口内合并成一次主会话唤醒，避免多个完成事件同时打断主会话。
- **写盘节流**：运行态变更先在内存中聚合，约 200 毫秒后统一写盘。
- **投递巡检**：每 15 分钟扫描一次已交付的工作，判断变更是否已合并；结束后 7 天内仍会被观察。
- **队列**：每个 Bot 最多 20 条排队请求，排队 24 小时未轮到即过期。
- **临时目录**：每 6 小时清理一次，临时文件保留 7 天。
- **渠道**：单条连接最多保留 200 个群组；单个凭据字段最多 4096 字符；单条消息最多 5 个附件、每个 10 MB。
- **请求与会话**：触发型工作会话每个 Bot 保留 100 个；对话上限 500 个。
- **Webhook**：每个 Bot 最多 20 个条目；回调必须 7 秒内应答；结果回传最多 100,000 字符；回调重试间隔为 2 秒与 10 秒。
- **启动恢复**：重启后本机自动恢复中断任务的默认并发数为 2，避免冷启动瞬间打满资源。

**本节来源**
- [manager.ts:300-400](file://src/agent-host/bots/manager.ts#L300-L400)
- [manager.ts:296-320](file://src/agent-host/bots/manager.ts#L296-L320)
- [bots.ts:1409-1447](file://src/shared/bots.ts#L1409-L1447)
- [bots.ts:506-566](file://src/shared/bots.ts#L506-L566)
- [channels/manager.ts:48-80](file://src/agent-host/bots/channels/manager.ts#L48-L80)
- [channels/types.ts:20-25](file://src/agent-host/bots/channels/types.ts#L20-L25)

## 结论

Bots 的设计把"渠道接入"和"会话执行"彻底解耦：插件只负责把平台消息规范化并把回复送回平台，渠道管理器负责连接、配对、去重与出站，Bot 协调器负责授权判断、请求生命周期、并发与投递，投递模块只按角色文件的要求处理变更，回调模块只做校验与去重。这条分工线让每个安全约束（来源验证、授权最小化、只读工作会话、敏感内容过滤）都落在唯一、可测试的位置上。

对使用者而言，只需要记住三个可观察的结果：请求收件箱里的状态代表它走到了哪一步，授权卡代表系统在等一个明确的许可，投递回执代表结果是否真的送达了原来的位置。三者不一致时，按"排障指南"的顺序从入站去重、授权等级、连接状态三个方向排查即可。

## 附录：三张速查表与子篇导航

### 表一：模块与文件对照

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| Bot 协调器 | `src/agent-host/bots/manager.ts` | Bot 档案、会话、请求派发与生命周期、授权等待、投递、回调、渠道入站、导出 |
| 渠道连接管理器 | `src/agent-host/bots/channels/manager.ts` | 连接、配对、owner、群组、24 小时去重、插件启停、出站回复与提醒 |
| 渠道消息契约 | `src/agent-host/bots/channels/types.ts` | 入站消息、回复目标与载荷、控制命令与 handle 解析 |
| 投递规则 | `src/agent-host/bots/delivery.ts` | 报告解析、检查判定、投递状态合并、给会话的下一步指令 |
| 回调校验 | `src/agent-host/bots/webhooks.ts` | 签名与令牌校验、时间窗、敏感头过滤、签名去重 |
| 导出打包 | `src/agent-host/bots/export.ts` | 导出名与压缩字节生成，受大小上限约束 |
| 导出落盘 | `src/main/bot-export.ts` | 主进程侧导出入口 |
| 持久化 | `src/agent-host/bots/storage.ts` | `bot.json`、`ROLE.md`、交接与运行态、待发回复 |
| 共享模型 | `src/shared/bots.ts` | Bot、BotView、BotRequest、授权、Webhook、对话等类型与常量 |
| 共享投递模型 | `src/shared/bot-delivery.ts` | 投递状态、步骤、等待与合并判定 |
| 渠道插件契约 | `src/shared/plugin-bot-channels.ts` | 渠道键、能力声明、回复模式与事件 |
| 授权计算 | `src/shared/bot-grants.ts` | 入口上限、等级比较、目标到等级的映射 |

### 表二：数据模型速查

| 模型 | 关键字段 | 说明 |
| --- | --- | --- |
| `Bot` | `handle`、`grants`、`limits`、`channels`、`webhooks`、`paused`、`chats`、`mainSessionId`、`roleChangedAt` | Bot 档案本体，落盘为 `bot.json` 与 `ROLE.md` |
| `BotView` | `roleMarkdown`、`roleHash`、`status`、`activeCount`、`needsYouCount`、`webhookDeliveries`、`channelReplies`、`pausedCalls` | 发给界面的完整视图，含角色内容与实时计数 |
| `BotRequest` | `source`、`status`、`dedupKey`、`level`、`delivery`、`waitsFor`、`taskId`、`attempt`、`queueAt` | 一次会话请求，状态从接收走到交付、失败、取消或过期 |
| `BotGrant` | `kind`（项目/文件夹/`mcp_tool`）、等级 `read`/`write`/`commands`/`full` | 授权的最小单位，受 200 条上限约束 |
| `BotChannelView` | 渠道键、连接视图、绑定、模式、群组状态 | 渠道在界面上的只读呈现 |
| `ChannelInboundMessage` | `dedupId`、`senderId`、`senderLabel`、`isDirect`、`threadId`、`files` | 插件交给协调层的规范化入站消息 |
| `BotWebhook` | 认证模式、条目 ID、指令、投递记录 | 一个回调入口；密钥保存在钥匙串 |
| `BotWebhookDelivery` | 投递结局与时间 | 回调投递回执，保留最近 20 条 |
| `BotChannelReplyWait` | 待发送的群组回复 | `review_first` 模式下等待主人确认的回复 |

### 表三：排障对照

| 症状 | 优先怀疑 | 处理方向 |
| --- | --- | --- |
| 同一条消息被处理两次 | `dedupId` 不稳定、签名超出 10 分钟窗口、线程未复用已有请求 | 固定去重标识；检查线程请求是否仍活跃；查看最近投递记录 |
| 批准后仍被拒绝 | 实际等级被入口上限压低、临时授权已清理、对话等级上限、卡片过期 | 对照授权等级与入口上限；重新申请；检查请求是否已过期 |
| 群组消息没有回应 | 私有 Bot 只收私聊、群组处于"询问主人"状态、群组数量达到上限 | 调整私有设置；在渠道绑定中确认群组；清理不再需要的群组 |
| 渠道显示断连 | 凭据缺失或未读取、身份冲突、插件未安装或需更新 | 重新填写凭据；解除冲突连接；更新插件后重连 |
| 回复发送失败 | 单条回复失败、最近回复错误摘要 | 查看最近一次回复错误；确认连接仍为已连接后重试 |
| 回调返回签名无效 | 时间偏差超过 5 分钟、签名覆盖内容不一致、头名不匹配 | 校准时钟；按"时间戳 + 原始请求体"重算；核对认证头配置 |

### 子篇导航

本页是 Bots 专章的入口。两条更细的线索分别展开为子篇：

- **子篇一：《渠道接入与配对》**——聚焦插件的 `botChannels` 声明、每个 Bot 一条连接的模型、配对码与 owner、群组询问、24 小时去重与入站消息契约。
- **子篇二：《投递、回执与回调》**——聚焦 `report_delivery` 的字段与约束、投递卡动作、回复模式与分段回传、回执保留策略、Webhook 验签与结果回调。