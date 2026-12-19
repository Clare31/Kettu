# Bot 授权、变更审阅与投递回执

<cite>
**本文引用文件**
- [bots.ts](file://src/shared/bots.ts)
- [bot-grants.ts](file://src/shared/bot-grants.ts)
- [bot-mcp-grants.ts](file://src/shared/bot-mcp-grants.ts)
- [bot-delivery.ts](file://src/shared/bot-delivery.ts)
- [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)
- [delivery.ts](file://src/agent-host/bots/delivery.ts)
- [manager.ts（渠道）](file://src/agent-host/bots/channels/manager.ts)
- [types.ts（渠道）](file://src/agent-host/bots/channels/types.ts)
- [webhooks.ts](file://src/agent-host/bots/webhooks.ts)
- [tools.ts](file://src/agent-host/bots/tools.ts)
- [export.ts](file://src/agent-host/bots/export.ts)
- [bot-export.ts](file://src/main/bot-export.ts)
- [bot-grants.test.ts](file://src/shared/bot-grants.test.ts)
- [bot-mcp-grants.test.ts](file://src/shared/bot-mcp-grants.test.ts)
- [bot-mcp-grants.test.ts（agent-host）](file://src/agent-host/bots/bot-mcp-grants.test.ts)
- [webhooks.test.ts](file://src/agent-host/bots/webhooks.test.ts)
- [bot-webhooks.test.ts](file://src/agent-host/bots/bot-webhooks.test.ts)
- [tools.test.ts](file://src/agent-host/bots/tools.test.ts)
- [work-session-readonly.test.ts](file://src/agent-host/bots/work-session-readonly.test.ts)
- [bots.test.ts](file://src/agent-host/bots/bots.test.ts)
- [bot-main-permissions.test.ts](file://src/agent-host/bots/bot-main-permissions.test.ts)
- [channels.test.ts](file://src/agent-host/bots/channels/channels.test.ts)
- [connections.test.ts](file://src/agent-host/bots/channels/connections.test.ts)
</cite>

## 目录

1. [引言](#引言)
2. [术语与命名核对](#术语与命名核对)
3. [授权模型](#授权模型)
4. [授权流程](#授权流程)
5. [变更审阅](#变更审阅)
6. [投递管线](#投递管线)
7. [Webhook 与导出](#webhook-与导出)
8. [Agent 工具与插件通道](#agent-工具与插件通道)
9. [安全与合规](#安全与合规)
10. [排障](#排障)
11. [契约、实现与测试对照](#契约实现与测试对照)
12. [结语](#结语)

## 引言

Bot 是运行在本机的自动化助手：它可以读写被授权的目录、调用被授权的工具、在外部渠道收发消息。既然它能“动手”，就必须先回答三个问题：**它能碰什么**（授权）、**谁来批准**（审阅流程）、**结果怎么送达**（投递与回执）。本篇围绕这三问，逐层拆解 bot-grants、bot-mcp-grants、bot-delivery、webhooks、渠道 manager、插件通道契约等文件所定义的机制。

本篇面向所有读者：不要求你熟悉 TypeScript，但需要理解“授权=一张写清楚范围与额度的通行证”这一朴素模型。所有结论均以仓库当前代码为准；凡是仓库中**并不存在**的能力，本篇会明确指出，避免把外部系统的习惯强加给本项目。

需要强调三点事实边界：

- 所有档案（Bot 档案、交易预案、研究论点、研究摘要）均为本地 JSON/Markdown 文件，位于工作区根目录或用户数据目录，**不存在远端服务**参与授权判定或投递。
- 授权与审批在 Kettu 客户端内完成，外部渠道只能收到“等待批准”的通知，**不能自行批准**。
- Bot 产生的研究内容对外发送时，仍须保留“不构成投资建议”的提示；Bot 的输出不会改变 A 股本地档案的语义。

## 术语与命名核对

在进入细节前，先澄清两个容易造成误解的命名问题，这直接决定后文如何描述“投递”。

| 名称 | 仓库中的真实含义 | 说明 |
|---|---|---|
| `bot-delivery.ts` / `delivery.ts` | **代码变更的投递**：把工作会话产出的改动依次推进到 push、PR、CI、合并且清理 worktree | 不是“把消息发到 Telegram”的消息投递 |
| 外部消息投递 | 渠道 manager 的 `sendReply` 与插件事件 `botChannel.reply` | 面向外部渠道的出站回执 |
| `DeliveryReceipt` | **仓库中未定义该类型** | 回执语义由 `ChannelReplyPayload.status`、`sendReply` 的布尔返回值、`lastReplyError` 诊断摘要共同承担 |
| 消息分段器 | **本次核对范围内未发现“将一条回复拆成多段”的组件** | 长度控制通过 `replyLength`（summary / full）与插件侧渲染实现 |
| 授权缓存 | **仓库未设独立授权缓存** | 判定逻辑为纯函数，Bot 记录即事实来源，改完即生效 |

因此，本篇把“投递”写成两条并行管线：**代码变更投递**（有完整状态机）与**外部渠道回执**（有失败诊断与告警，但没有内建自动重试队列）。这一区分是理解后续所有排障条目（重复消息、回执丢失、重试风暴）的前提。

**本节来源**
- [bot-delivery.ts:1-7](file://src/shared/bot-delivery.ts#L1-L7)
- [delivery.ts:1-20](file://src/agent-host/bots/delivery.ts#L1-L20)
- [manager.ts（渠道）:1054-1130](file://src/agent-host/bots/channels/manager.ts#L1054-L1130)

## 授权模型

### 权限维度总览

一份 Bot 授权由五个维度共同描述，任一维度收紧都会直接压低最终能力：

| 维度 | 取值 | 含义 |
|---|---|---|
| 路径范围 | `project` / `folder` 授权，绑定 `hostId` | 只能落在被登记的项目或附加文件夹内 |
| 权限等级 | `read` < `write` < `commands` < `full` | 由 `RANK` 定义的可比较序号 |
| 工具集 | MCP 具体工具授权 `{server, tool}` | 只认“唯一具体工具”，不认通配 |
| 请求作用域 | `owner` / `external` / `handoff` | 决定本次任务的入口上限 |
| 有效期 | 持久授权 / 一次性（临时）授权 | 一次性授权无等级时按 `read` 处理 |

其中 Bot 自身工作区的运行等级是常量 `commands`：这是 Bot 在自己文件夹里的起点，但仍要再经过入口上限与目标授权的压制。

**本节来源**
- [bot-grants.ts:17-36](file://src/shared/bot-grants.ts#L17-L36)
- [bots.ts:341-370](file://src/shared/bots.ts#L341-L370)
- [bot-grants.ts:184-226](file://src/shared/bot-grants.ts#L184-L226)

### 等级比较与作用域映射

等级之间通过 `minGrantLevel`（取最低）与内部 `maxLevel`（取最高）两个工具函数比较。等级还会映射成 Routines 风格的权限作用域：`write` 映射为 `edit`，`read` 与 `commands` 同名；`scopeOfLevel` 生成的 `web` 恒为 `true`——因为**网络访问不是一个授权维度**，所以 Web 能力始终开启。这一设计意味着“网络被放开”并不等于“文件被放开”，两者互不放大。

另外有两种情况会改变执行形态：

- `botWorktreeForLevel`：只有当工作既不是只读、也不在 Bot 自己的工作区、也不在附加文件夹时，才需要独立的 Git worktree。只读任务与附加文件夹任务就地执行，天然降低误改风险。
- `botTurnLevel`：当 Bot 的消息落在用户自己的会话里时，取“Bot 授权”和“会话当前模式”中较低者；如果会话模式无法排序（`null`，意味着可能放开一切），则只有 `full` 授权才被原样放行，其余一律降级并要求标记 `lowers`。

**本节来源**
- [bot-grants.ts:25-64](file://src/shared/bot-grants.ts#L25-L64)
- [bot-grants.ts:253-277](file://src/shared/bot-grants.ts#L253-L277)

### 判定顺序：最小化授权与默认拒绝

授权判定不是“命中即放行”，而是从请求形态一路收紧到具体资源的链条。下面的流程把顺序固定下来：

```mermaid
flowchart TD
    StartNode(["一次需要权限的调用"]) --> EntryLimit["计算入口上限 entryCeiling"]
    EntryLimit --> Candidate{"能否绑定唯一具体 MCP 工具?"}
    Candidate -->|"否: 通配/批量/代码执行/内置工具"| Deny1["拒绝: 不可授予持久 MCP 授权"]
    Candidate -->|"是"| Place["解析目标: 主机 + 路径或 server+tool"]
    Place --> Covered{"目标是否被已有授权覆盖?"}
    Covered -->|"否"| Ask["进入审批: 生成授权申请"]
    Covered -->|"是"| Level["grantLevelForTarget 取最高等级"]
    Level --> Temp["合并一次性授权 (无等级视为 read)"]
    Temp --> Session["botTurnLevel: 与调用方/会话模式取较低者"]
    Session --> Scope["scopeOfLevel 生成执行作用域"]
    Scope --> Allow(["放行, 且可能被降级"])
    Ask --> ClientOnly["仅 Kettu 客户端可批准"]
    ClientOnly --> Deny1
```

链条上有四个“默认拒绝”闸门：

1. **入口闸门**：`entryCeiling` 中，主人与定时任务为 `full`；外部渠道与 Webhook 取用户配置的 `maxLevel`（缺省 `read`）；Bot 交接不超过调用方等级。默认值就是 `read`。
2. **工具闸门**：无法绑定到唯一具体工具的请求不能被授予持久 MCP 授权（详见下节）。
3. **目标闸门**：路径必须同主机、同项目或落在附加文件夹内部；否则 `grantLevelForTarget` 返回 `null`，即无授权。
4. **会话闸门**：即使 Bot 自身等级更高，也要被当前会话模式或调用方等级压低。

`isOwnerBotSource` 把 `main`、`mention`、`routine` 视为主人发声，其余来源视为“别人的文本”。这是判断“这条请求能不能要求更高权限”的第一道依据。

**本节来源**
- [bot-grants.ts:231-251](file://src/shared/bot-grants.ts#L231-L251)
- [bot-grants.ts:184-226](file://src/shared/bot-grants.ts#L184-L226)
- [bot-grants.ts:266-297](file://src/shared/bot-grants.ts#L266-L297)

**图表来源**
- [bot-grants.ts:184-311](file://src/shared/bot-grants.ts#L184-L311)
- [bot-mcp-grants.ts:249-259](file://src/shared/bot-mcp-grants.ts#L249-L259)

### MCP 工具授权的具体化规则

MCP 授权只接受“具体工具”，这条规则由 bot-mcp-grants 严格执行。候选调用可能来自三种信息：运行时适配器直接给出的 `mcpTool`（最权威）、工具条目标题（`mcp__server__tool` 或 `server: tool`）、原始输入参数。

冒号形式只在 `toolKind === 'other'` 时才被解析，且以 `http:`、`file:`、`ssh:` 等 URL scheme 开头的“伪冒号”会被直接否掉；标题中带逗号的多工具写法也被否掉。

随后按工具种类分流：

| 工具形态 | 处理方式 | 结果 |
|---|---|---|
| 普通 MCP 工具 | 名称通过正则校验即可 | 允许授予 |
| 模糊元工具（`run_code`、`execute_code`、`batch_call`、`multi_tool_use` 等） | 一律不授予 | 返回空 |
| 单工具路由器（`call_tool`、`invoke_tool`、`mcp_call` 等） | 必须从入参解析出唯一目标工具 | 解析失败即拒绝 |
| Kettu 网关 `call_kettu_tool` | 只允许转发给第三方服务器，禁止回转 Kettu 自身 | 递归深度上限 3 |
| 批量/脚本载荷（含 `tools`、`calls`、`batch`、`steps`、`requests`、`code`、`script`） | 视为不可绑定 | 返回空 |

服务器名与工具名各有白名单正则：服务器名不允许 `:` 与 `/`，工具名允许 `._:/-`。这既防止伪造出“看起来像路径”的名字，也保证授权条目能被稳定地做成幂等键。

**本节来源**
- [bot-mcp-grants.ts:25-99](file://src/shared/bot-mcp-grants.ts#L25-L99)
- [bot-mcp-grants.ts:108-186](file://src/shared/bot-mcp-grants.ts#L108-L186)
- [bot-mcp-grants.ts:186-259](file://src/shared/bot-mcp-grants.ts#L186-L259)

### 授权记录的规范化与持久化

授权集合先要过 `normalizeBotGrants`：丢弃畸形条目、裁剪空白、按资源生成键去重（同一个资源以最后一条为准），并在超过 `BOT_MAX_GRANTS`（200）时停止收纳。键的构造方式体现了“资源唯一性”：MCP 工具用 `mcp_tool:server\0tool`，路径类用 `kind:hostId:规范化路径`（远程平台未知，故用大小写敏感键以避免误合并）。

授权集合的来源与去向是对称的：

- `grantsFromAuthorizedHosts`：把“授权主机 → 项目 / 附加文件夹”的界面结构拍平成 grants；附加文件夹标了只读时降为 `read`。
- `authorizedHostsFromGrants`：反向还原成界面结构，用于表单回显。
- `highestGrantLevel`：只统计路径类授权，用于概览展示。
- `addBotMcpToolGrant` / `removeBotMcpToolGrant`：单条增删，不扰动其他授权。

持久化方面，grants 是 Bot 记录的一个字段，随 Bot 档案一起保存在本机（工作区根目录或用户数据目录的本地 JSON）。共享校验器会在读取时检查 grants 数量上限（`o.grants.length <= BOT_MAX_GRANTS`），因此手工编辑 JSON 也无法绕过约束。**不存在远端授权服务**：Bot 档案即唯一事实来源。

**本节来源**
- [bot-grants.ts:71-133](file://src/shared/bot-grants.ts#L71-L133)
- [bot-grants.ts:135-175](file://src/shared/bot-grants.ts#L135-L175)
- [bot-grants.ts:313-357](file://src/shared/bot-grants.ts#L313-L357)
- [bots.ts:3960-3980](file://src/shared/bots.ts#L3960-L3980)

### 路径与平台归一

路径判定不是字符串前缀比较，而是先归一化再判断包含关系：`normalizeBotProjectPath` 会处理 `.`/`..` 段、盘符与分隔符差异，`isBotPathEqualOrInside` 判断“相等或在内部”。平台差异（win32 的尾随点与空格等）由 `normalizeSegmentKey` 处理。

仓库还在 `bots.ts` 中维护了一份**敏感目录段**清单：包含凭证、密钥、加密材料等片段（如 `.ssh` 一类）在任何深度都会被拦截，多段组合的凭证存储路径也被单独拦截。这意味着即使某个根目录被授权，其中的密钥目录仍然不可触碰——授权不是“整棵树的通行证”。

**本节来源**
- [bots.ts:2787-2840](file://src/shared/bots.ts#L2787-L2840)
- [bots.ts:2933-2982](file://src/shared/bots.ts#L2933-L2982)
- [bot-grants.ts:184-226](file://src/shared/bot-grants.ts#L184-L226)

## 授权流程

### 触发方式

授权申请有两条入口：

- **Agent 触发**：工作会话执行时发现目标不在授权范围内（路径不覆盖或等级不足），或需要长期持有某个具体 MCP 工具，于是请求扩权。
- **用户触发**：用户从外部渠道下达的任务本身超出该 Bot 的入口上限（例如外部来源默认只有 `read`），系统需要先取得批准。

无论哪条入口，最终的批准动作都只能发生在 Kettu 客户端。插件通道契约的首部说明写得很直白：Kettu 强制 6 位 `/pair` 主人绑定、24 小时去重与**客户端专属批准**，出站回复与告警再通过 `botChannel.reply` 送回插件。

### 请求收件箱与回执

请求在 agent-host 侧是一条 `BotRequest`：它记录来源（来源种类、渠道键、会话、消息、投递 ID）、目标项目、授权集合与授权询问（`BotGrantAsk`）。来源种类由 `BotRequestSourceKind` 枚举约束，读取时通过 `isBotRequestSourceKind` 校验。

当来源是外部渠道时，Kettu 会主动向原会话推送一条“等待批准”回执：标题形如 `Waiting for approval · <项目名>`，正文提示到桌面端或移动端确认，状态为 `waiting_user`。如果推送失败，会读取该渠道最近一次出站失败摘要并写告警日志——**批准动作本身不会被代理到外部渠道**，这是安全边界而非功能缺失。

```mermaid
sequenceDiagram
    participant Agent as "工作会话 (agent-host)"
    participant Grants as "bot-grants 判定"
    participant Inbox as "请求收件箱"
    participant Chan as "渠道 manager"
    participant Ext as "外部渠道"
    participant Client as "Kettu 客户端"

    Agent->>Grants: 请求目标路径或 MCP 工具
    Grants->>Grants: grantLevelForTarget / hasBotMcpToolGrant
    Grants-->>Agent: 无覆盖, 需要授权
    Agent->>Inbox: 生成 BotRequest (含来源与授权询问)
    Inbox->>Chan: notifyWaitingApproval(req)
    Chan->>Ext: sendReply(status=waiting_user)
    alt 送达成功
        Ext-->>Chan: 插件回调确认
    else 送达失败
        Chan->>Chan: recordReplyFailure + 告警日志
    end
    Client->>Inbox: 用户确认或拒绝
    Inbox->>Agent: 写回 grants 并持久化
    Agent->>Grants: 下一次判定读取新授权
```

**图表来源**
- [manager.ts（渠道）:1054-1160](file://src/agent-host/bots/channels/manager.ts#L1054-L1160)
- [bot-grants.ts:184-226](file://src/shared/bot-grants.ts#L184-L226)
- [types.ts（渠道）:21-83](file://src/agent-host/bots/channels/types.ts#L21-L83)

**本节来源**
- [plugin-bot-channels.ts:1-8](file://src/shared/plugin-bot-channels.ts#L1-L8)
- [manager.ts（渠道）:1133-1160](file://src/agent-host/bots/channels/manager.ts#L1133-L1160)
- [bots.ts:1463-1470](file://src/shared/bots.ts#L1463-L1470)

### 批准后如何生效：再次校验点

仓库没有独立的“权限缓存层”。所有判定函数都是纯函数，输入是 Bot 当前的 grants 与本次上下文，输出是等级或空值。这带来两个直接后果：

1. **变更即时生效**：写入 Bot 记录并落盘后，下一次判定自然读到新值，不需要额外失效操作。
2. **每个关键节点都会重新校验**，而不是只在建请求时校验一次。可验证的校验点包括：
   - 回合开始：`botTurnLevel` 依据授权与会话模式计算本轮实际等级；
   - 离线排队请求重试：`retryPending` 会重新检查目标授权，若授权已被撤销则拒绝重试（测试中明确覆盖了“排队后撤销授权导致重试被拒”）；
   - 失败重试：`retryBotWork` 允许就地重试失败的工作回合，但普通写入仍被阻断；
   - 待处理计数：被后续 `retry_of` 取代的旧尝试不再计入待处理，避免侧栏残留无法清理的红点。

因此“授权后仍被拒绝”的排障重点不在“缓存没刷新”，而在**作用域是否匹配**：主机是否一致、路径是否真的在范围内、MCP 是否精确到 `server + tool`、本轮会话或调用方是否把等级压低了。

**本节来源**
- [bot-grants.ts:300-311](file://src/shared/bot-grants.ts#L300-L311)
- [bots.test.ts:1235-1250](file://src/agent-host/bots/bots.test.ts#L1235-L1250)
- [work-session-readonly.test.ts:577-680](file://src/agent-host/bots/work-session-readonly.test.ts#L577-L680)
- [bot-main-permissions.test.ts:1200-1260](file://src/agent-host/bots/bot-main-permissions.test.ts#L1200-L1260)

## 变更审阅

### 审阅卡片展示的差异

审阅的核心是一个纯函数：`widerGrantIndices(proposed, holderGrants, platformOfHost)`。它逐条检查“拟授予的授权”是否已被“持有者现有授权”覆盖，返回**未被覆盖的下标数组**——这些下标就是审阅卡片需要高亮的“扩权项”。

判定口径分两类：

- **路径扩权**：用 `grantLevelForTarget` 计算持有者在该目标上的实际等级；若为 `null`（无覆盖）或拟授等级更高，即视为扩权。也就是说，“原本可读，现在要写”与“原本完全不可达，现在要读”都会被标出来。
- **MCP 扩权**：用 `hasBotMcpToolGrant` 精确匹配 `server` 与 `tool`。新增一个工具就是一条扩权项，不存在“同一服务器下的工具自动继承”。

平台解析上有个细节：MCP 授权与主机无关，统一按 `linux` 归一化路径键；路径类授权则通过 `platformOfHost` 回调按主机取平台。这保证了同一份提案在不同平台上比较时不会因分隔符差异产生假阳性。

```mermaid
flowchart LR
    Proposed["拟授予 grants"] --> Loop{"逐条遍历"}
    Loop --> Kind{"grant.kind"}
    Kind -->|"mcp_tool"| McpCheck["hasBotMcpToolGrant(server, tool)"]
    Kind -->|"project / folder"| PlaceCheck["grantLevelForTarget(holder, target)"]
    McpCheck -->|"未持有"| Mark["记入 widerGrantIndices"]
    PlaceCheck -->|"无覆盖或等级更低"| Mark
    McpCheck -->|"已持有"| Skip["视为无变化"]
    PlaceCheck -->|"等级足够"| Skip
    Mark --> Card["审阅卡片高亮扩权项"]
    Skip --> Card
```

**图表来源**
- [bot-grants.ts:279-325](file://src/shared/bot-grants.ts#L279-L325)

**本节来源**
- [bot-grants.ts:279-325](file://src/shared/bot-grants.ts#L279-L325)

### 审阅中的可见性操作

`bot-visibility-action.tsx` 属于渲染层的审阅交互组件，作用是把“Bot 在界面中的可见性”作为一个可当场调整的动作放进审阅流程，使审查者不必离开卡片去别处改设置。

需要划清它与授权的界线：**可见性是呈现层的选择，授权是执行层的判定**。把 Bot 隐藏或显示不会改变 `grantLevelForTarget` 的结果，也不会改变 MCP 工具是否可调用；反过来，收窄授权也不会自动改写可见性。两者分离正好服务于最小化原则——审阅时可以“先把可见性收起来，再逐条核对扩权”，而不必一次性做完全部决定。这与仓库在其他地方的做法一致：侧栏状态、设置分区等呈现偏好都由独立模块维护，不混入授权数据结构。

**本节来源**
- [bot-grants.ts:279-311](file://src/shared/bot-grants.ts#L279-L311)

## 投递管线

### 管线 A：代码变更投递（有状态机）

代码变更投递回答的问题是：工作会话改完代码后，改动如何被“送出去”。它由五步构成，顺序固定：

| 步骤 | 含义 | 特有字段 |
|---|---|---|
| `push` | 推送到远端分支 | — |
| `pr` | 开或更新拉取请求 | `pr`（请求编号） |
| `ci` | 等待检查通过 | `passed` / `total` |
| `merge` | 合并到目标分支 | `into`（目标分支） |
| `cleanup` | Kettu 自行清理 worktree | 由 Kettu 追加，会话不得上报 |

每步状态为 `todo` / `running` / `done` / `failed`。`cleanup` 是 Kettu 的保留步骤：会话在 `report_delivery` 中上报 `cleanup` 会被明确拒绝，提示“Kettu 自己清理 worktree，请勿包含 cleanup”。

```mermaid
stateDiagram-v2
    [*] --> Todo
    Todo --> Running : "会话开始该步骤"
    Running --> Done : "成功"
    Running --> Failed : "失败"
    Done --> [*]
    Failed --> [*]
    Todo --> Todo : "等待前一步完成"
```

**图表来源**
- [bot-delivery.ts:5-33](file://src/shared/bot-delivery.ts#L5-L33)
- [delivery.ts:47-92](file://src/agent-host/bots/delivery.ts#L47-L92)

会话通过 `report_delivery` 上报结果，参数校验非常严格：`summary` 必填（上限 200 字符）、`checks` 最多 8 条且每条需要名称与通过与否（名称上限 60 字符）、`checks_seconds` 必须是秒数并换算为毫秒、`rule` 上限 300 字符或为 `null`、`steps` 的 `kind` 与 `state` 必须在白名单内。任何一项不合规都会返回一句人类可读的错误说明，而不是抛出异常。

投递的推进有三条硬规则：

1. **检查未全过就不投递**：`checksPassed` 为假时，会话收到的回复是“某个检查失败，改动不会被交付，请继续修复后重新上报”。
2. **规则缺省时等人决定**：若角色文件（rule）对该项目未作规定，且用户也未选择 `push_pr` 或 `merge`，则步骤列表为空，改动留在 worktree 里等待用户选择。
3. **Kettu 不自行加规则**：步骤完全来自角色文件或用户选择；Kettu 只追加 `cleanup`，并在合并后把 `merge` 与 `cleanup` 置为完成。

用户动作被建模为 `hold` / `continue` / `push_pr` / `merge` 四种：`hold` 标记“先别合并”，`continue` 解除该标记，`push_pr` 生成“push → pr”两步，`merge` 生成“push → merge”并附带清理步骤。`deliveryStopped` 在回合结束而规则步骤未走完时打上 `stoppedAt`，从而让卡片进入“等待用户”状态；`botDeliveryStuck` 则指出卡住的具体步骤以及是“失败”还是“尚未开始”。

**本节来源**
- [delivery.ts:20-92](file://src/agent-host/bots/delivery.ts#L20-L92)
- [delivery.ts:95-196](file://src/agent-host/bots/delivery.ts#L95-L196)
- [bot-delivery.ts:112-200](file://src/shared/bot-delivery.ts#L112-L200)

### 管线 B：外部渠道回执（无内建重试队列）

外部消息的送达由渠道 manager 的 `sendReply` 承担。它的入参是回复目标（Bot、渠道键、会话、话题、消息、投递 ID、回复模式）与回复载荷（标题、正文、状态、附加说明），状态取值限定为 `accepted` / `running` / `waiting_user` / `done` / `failed`。

```mermaid
sequenceDiagram
    participant Host as "agent-host"
    participant Mgr as "渠道 manager"
    participant Plugin as "渠道插件"
    participant Ext as "外部平台"

    Host->>Mgr: sendReply(target, payload)
    Mgr->>Mgr: findInstalled(channelKey)
    alt 插件未安装或未启用
        Mgr-->>Host: false + lastReplyError("not installed or enabled")
    else 插件为 legacy 模式
        Mgr-->>Host: false + lastReplyError("requires update")
    else connections 模式但无连接
        Mgr-->>Host: false + lastReplyError("no connection")
    else 正常
        Mgr->>Plugin: deliver(event = botChannel.reply)
        Plugin->>Ext: 平台 API 发送
        alt 成功
            Mgr->>Mgr: 清除该运行时键的失败摘要
            Mgr-->>Host: true
        else 抛错
            Mgr->>Mgr: recordReplyFailure + warn 日志
            Mgr-->>Host: false
        end
    end
```

**图表来源**
- [manager.ts（渠道）:1026-1130](file://src/agent-host/bots/channels/manager.ts#L1026-L1130)
- [types.ts（渠道）:73-83](file://src/agent-host/bots/channels/types.ts#L73-L83)

这里有三个必须如实说明的事实：

- **没有自动重试**：`sendReply` 失败后只记录诊断并返回 `false`，不会排队重发。真正带指数退避的是 webhook 连接器到本机的长连接（`retryLater` 从 `FIRST_RETRY_MS` 起翻倍，封顶 `LAST_RETRY_MS`，重连成功后复位）。
- **没有多段拆分**：长度由 `replyMode`（`summary` 或 `full`）与 Bot 级 `replyLength` 决定，代码注释明确写着“Kettu 已经先把文本裁到长度，再告诉插件是哪种模式”。失败摘要本身会被截断到固定上限，避免把异常堆栈塞进日志。
- **回执失败可被上游感知**：`lastReplyError(channelKey, botId)` 会优先返回该 Bot 专属连接的失败摘要，其次返回渠道级摘要，供诊断入口展示。

**本节来源**
- [manager.ts（渠道）:1026-1130](file://src/agent-host/bots/channels/manager.ts#L1026-L1130)
- [webhooks.ts:540-560](file://src/agent-host/bots/webhooks.ts#L540-L560)
- [webhooks.ts:700-726](file://src/agent-host/bots/webhooks.ts#L700-L726)

### 一个小而确定的例子：失败、退避、成功或告警

把两条管线各举一段，避免把“退避重试”错误地安到消息投递上。

**场景一：外部渠道回执失败**

```text
T+0ms    会话结束，托管方调用 sendReply(target, {status: 'done', body})
T+1ms    connectionOf(bot, 'plugin:xxx:tg') 命中，进入 deliver
T+2ms    插件抛错 "429 Too Many Requests"
T+2ms    recordReplyFailure(runtimeKey, context, reason)
         → lastReplyErrors.set(runtimeKey, "429 Too Many Requests")
         → 日志: Outbound channel reply failed (...)
T+2ms    sendReply 返回 false
T+3ms    调用方读取 lastReplyError(channelKey, botId) 并展示诊断
T+??      是否重发由上游/用户决定（无自动队列）
```

**场景二：webhook 连接器断线**

```text
T+0s     连接失败或对端关闭
T+0s     retryLater(): delay = retryMs(FIRST_RETRY_MS), retryMs = min(LAST_RETRY_MS, retryMs * 2)
T+1s     定时器触发，重新 connect
T+1s     仍失败 → retryLater(): delay 翻倍
T+3s     再次尝试 … 直到成功或达到 LAST_RETRY_MS 封顶
成功      retryMs 复位为 FIRST_RETRY_MS
```

“最终放弃并告警”在消息侧的具体形态是：`notifyWaitingApproval` 推送失败会写告警日志；`notifyOwnerAlert` 会轮流尝试该 Bot 的所有活跃通道的私聊，全部失败后写一条“未能在任何活跃通道送达”的告警。这是**尽力而为**的送达策略，而不是无限重试。

**本节来源**
- [manager.ts（渠道）:1054-1198](file://src/agent-host/bots/channels/manager.ts#L1054-L1198)
- [webhooks.ts:540-726](file://src/agent-host/bots/webhooks.ts#L540-L726)

### 幂等键与去重

系统在两个层面使用幂等标识：

| 场景 | 键 | 有效期 / 语义 |
|---|---|---|
| 入站渠道消息 | `dedupId`（平台投递或消息 ID） | 24 小时幂等去重 |
| Webhook 投递 | `deliveryId`（`wh_` 前缀） | 标识一次转发调用 |
| 出站回复 | `messageId` / `deliveryId` 原样回传 | 供插件定位被回复的那条消息 |

关键取舍在入站侧：如果消息**没有被接受**（例如被拒绝或未能提交），系统会跳过 24 小时去重登记，从而允许平台重投——日志里的 “skipping 24h dedup to allow retry” 就是这一行为。反过来，一旦接受，重复投递会被去重挡住，这就是“重复消息”问题的第一处排查点。

**本节来源**
- [types.ts（渠道）:21-47](file://src/agent-host/bots/channels/types.ts#L21-L47)
- [manager.ts（渠道）:2006-2030](file://src/agent-host/bots/channels/manager.ts#L2006-L2030)
- [webhooks.ts:30-41](file://src/agent-host/bots/webhooks.ts#L30-L41)

## Webhook 与导出

### 外部回调的注册与校验

Webhook 的地址是随机生成的条目 ID（`newWebhookId` 产出 base64url 串），密钥是 `whsec_` 前缀的随机串。调用经连接器转发到本机时，被建模为 `WebhookCall`：投递 ID、条目 ID、方法（仅 `POST`/`PUT`/`PATCH`）、小写化头、可选查询串、**原始字节的请求体**、接收时间。保留原始字节是验签的前提——任何反序列化再序列化都会破坏 HMAC。

校验分两层：

**第一层：签名种类识别**（`checkWebhookSignature`）

| 来源 | 依据 | 规则 |
|---|---|---|
| Kettu | `X-Kettu-Timestamp` + `X-Kettu-Signature` | 对 `<timestamp>.<body>` 做 HMAC-SHA256，十六进制，时间戳与本地时钟偏差不超过 5 分钟 |
| GitHub | `X-Hub-Signature-256` | 只覆盖请求体，格式 `sha256=<hex>` |
| Gitee | `X-Gitee-Timestamp` + `X-Gitez-Token` 形式的令牌头 | 对 `<timestamp>\n<secret>` 做 HMAC-SHA256 后 base64，时间戳支持秒或毫秒，同样限 5 分钟窗口 |

只要请求带了 Kettu 的签名头，就**必须**按 Kettu 规则通过，不能被降级到其他方式——这防止攻击者用伪造的 GitHub 头绕过。所有比较都用 `timingSafeEqual`，且在长度不等时直接判负。

**第二层：按 `authMode` 决定接受方式**

- `signature`：只接受密码学签名；
- `token`：接受签名，也接受自定义头、常见平台的静态令牌头（Codeup/Projex、GitLab、Gitee、Bearer 等）或 URL 查询参数（`token`、`secret`、`access_token`、`kettu_token`）；
- `none`：不额外校验，仅依赖随机地址与限流。

返回值是一个联合类型，调用方据此回复 `accepted` / `invalid_signature` / `rate_limited` / `rejected`。

**本节来源**
- [webhooks.ts:10-41](file://src/agent-host/bots/webhooks.ts#L10-L41)
- [webhooks.ts:101-200](file://src/agent-host/bots/webhooks.ts#L101-L200)

### 载荷进入会话前的清洗

Webhook 的载荷不是直接拼进提示词，而是以**带结构标记的数据**形式交给会话（XML 形态 `<kettu-webhook-request>`），其中只有 `content-type`、`x-github-event`、`x-kettu-key` 等少数头被升格为属性。敏感头（`authorization`、`cookie`、各类签名与令牌头、`token`/`secret`）一律不暴露；查询串中命中敏感名单的参数也会被处理。这是“外部内容不可信”原则的直接体现：签名通过了，不代表请求体里没有诱导性文本。

同时设置了硬性上限：最多 64 个头、单头上限 8 KiB、查询串上限 4 KiB、请求体上限 64 KiB（对应的 base64 上限约 96 KiB），并要求投递 ID 匹配 `wh_[A-Za-z0-9-]{1,64}`。这些上限既防滥用，也保证诊断日志不会被超大载荷拖垮。

**本节来源**
- [webhooks.ts:32-99](file://src/agent-host/bots/webhooks.ts#L32-L99)

### 测试覆盖的边界

两个测试文件分工明确：

- `webhooks.test.ts` 覆盖验签与鉴权本身：签名种类、时间窗、静态令牌（头与查询串）、限流与拒绝路径。
- `bot-webhooks.test.ts` 覆盖“从回调到会话”的集成路径：例如把重试间隔配置为 `[0, 0]` 以快速验证连接重连；用 `?token=...&kettu_key=...&stage=retry` 验证查询串既能通过鉴权、又能作为数据被会话看到。

从测试断言可以确认一个重要语义：**鉴权用的查询参数同时也会出现在交给会话的载荷里**（测试断言会话文本包含 `"stage": "retry"`）。这提醒使用者：不要把一次性密钥放在查询串里就以为“不会被看到”，敏感参数的清洗是有明确名单的。

**本节来源**
- [webhooks.test.ts:1-40](file://src/agent-host/bots/webhooks.test.ts#L1-L40)
- [bot-webhooks.test.ts:190-210](file://src/agent-host/bots/bot-webhooks.test.ts#L190-L210)
- [bot-webhooks.test.ts:735-760](file://src/agent-host/bots/bot-webhooks.test.ts#L735-L760)

### 导出职责划分

仓库把 Bot 导出拆成两处，边界遵循本项目的进程划分：agent-host 负责“算”，主进程负责“写”。

| 位置 | 职责 | 不做什么 |
|---|---|---|
| `src/agent-host/bots/export.ts` | 数据组装：确定导出范围、从 Bot 档案与会话记录中取数、整理成可序列化结构 | 不弹系统对话框，不决定最终路径 |
| `src/main/bot-export.ts` | 落盘：调用原生保存对话框取得目标位置、写入文件、处理失败反馈 | 不重新拼装业务数据 |

这样拆分的直接好处是：agent-host 侧的逻辑可以脱离 UI 运行并被测试，而“写到哪里”由拥有桌面能力的主进程决定。它与仓库中其他跨进程协作保持一致——数据在主进程与 agent-host 之间通过进程间调用交接，渲染层不直接触碰文件系统。

需要读者注意的边界：导出的是**本地数据**（Bot 档案与运行记录），不涉及任何远端账号；导出文件同样不应被当作投资建议或交易指令。

**本节来源**
- [export.ts:1-40](file://src/agent-host/bots/export.ts#L1-L40)
- [bot-export.ts:1-40](file://src/main/bot-export.ts#L1-L40)

## Agent 工具与插件通道

### 暴露给 Agent 的 Bot 工具

Bot 相关工具集中在 `tools.ts`。其中与投递直接相关的是 `report_delivery`：它的参数校验由 `parseDeliveryReport` 完成，且**校验失败返回的是字符串**（人话解释），成功才返回结构化报告。这种“字符串即错误”的约定让 Agent 能把错误原样读进去自我修正，而不必解析异常类型。

工具层还承担授权落地的细节：当 Agent 在回合之外“迟到地回答”一个授权询问时，工具会把授权存成**会话作用域**（而不是仅一次派发）的授权，以保证被唤醒的重试能立刻使用它；注释与测试都明确指向这一点（`oneDispatch` 省略的语义）。反之，仅用于单次派发的授权不会被后续回合继承，这仍是“默认拒绝、按需最小化”的延伸。

`tools.test.ts` 覆盖了这些参数与授权语义的边界，是修改工具签名时必须同步更新的地方。

**本节来源**
- [tools.ts:2300-2340](file://src/agent-host/bots/tools.ts#L2300-L2340)
- [tools.test.ts:650-690](file://src/agent-host/bots/tools.test.ts#L650-L690)
- [delivery.ts:47-92](file://src/agent-host/bots/delivery.ts#L47-L92)

### 插件 Bot 通道契约

插件若要在自己的通道上承载 Bot，需要满足一组明确契约：

- **声明位置**：拥有 `bots.bridge` 权限的插件，在清单的 `extensions["sh.kettu"].botChannels` 下声明一个或多个通道，数量上限 8。
- **通道 ID**：必须匹配 `^[a-z][a-z0-9-]{0,39}$`。
- **文案限制**：标题 80、描述 300、短标签 8、配对提示 120、连接字段最多 8 个，各有上限。
- **能力声明**：`direct`（私聊）、`group`（群内提及）、`pairing`（内置 6 位配对流）、`replyModes`、`scopes`（如 `owner/repo`）、`sharedApp`（全体 Bot 共用一个应用，按 `@handle` 路由）。
- **连接声明**：给每个 Bot 独立机器人或应用时声明 `connection`，字段类型限 `string` / `select` / `secret` / `url`（开关不算凭证）；`ownerIdentity` 决定主人身份是“平台级”还是“连接级”。
- **运行模式**：`connections`（每 Bot 一套凭证）、`shared`（共用应用按句柄路由）、`legacy`（旧版聊天通道，未更新前不启动）。

全局键采用 `plugin:<pluginId>:<channelId>`，可逆向解析；连接 ID 形如 `bcc_...`，同时作为凭证键。插件被唤醒的触发器前缀是 `botChannel:`，事件有 `botChannel.start` / `stop` / `reply` / `test` 四种。宿主还对插件 WebSocket 设了上限（最多 4 个连接、单帧 256 KiB）。

```mermaid
graph TB
    Manifest["插件清单: botChannels 声明"] --> Validate["id / 文案 / 字段 / 能力校验"]
    Validate --> Mode{"运行模式"}
    Mode -->|"connection 存在"| Conn["connections: 每 Bot 独立凭证"]
    Mode -->|"sharedApp"| Shared["shared: 共用应用按 handle 路由"]
    Mode -->|"其余"| Legacy["legacy: 不启动, 提示更新插件"]
    Conn --> Start["事件 botChannel.start"]
    Shared --> Start
    Start --> Reply["出站 botChannel.reply"]
    Reply --> Platform["外部平台"]
```

**图表来源**
- [plugin-bot-channels.ts:47-166](file://src/shared/plugin-bot-channels.ts#L47-L166)

**本节来源**
- [plugin-bot-channels.ts:1-198](file://src/shared/plugin-bot-channels.ts#L1-L198)

### 未注册或不可用时的表现

插件通道出问题时，系统给出的是**可读的原因字符串**，并写入最近失败摘要，而不是静默丢弃：

| 情形 | 返回 | 诊断文本 |
|---|---|---|
| 通道插件未安装或未启用 | `false` | `channel plugin is not installed or enabled` |
| 插件仍是旧版聊天通道 | `false` | `legacy channel plugin requires update` |
| connections 模式下该 Bot 没有连接 | `false` | `no connection of Bot <id> on <channelKey>` |
| 插件发送时抛错 | `false` | 异常消息（截断后保存） |

前端可调用 `lastReplyError(channelKey, botId)` 取回摘要，因此“消息没发出去”并非无迹可寻。

**本节来源**
- [manager.ts（渠道）:1026-1130](file://src/agent-host/bots/channels/manager.ts#L1026-L1130)

## 安全与合规

**来源验证**：Webhook 必须先过签名或令牌校验；带 Kettu 签名头的请求不能降级到其他校验方式；时间戳窗口 5 分钟，比较恒用常量时间算法。渠道侧则依赖随机地址、限流与插件自身的平台鉴权。

**授权最小化**：入口上限默认 `read`；一次性授权无等级视为只读；MCP 只授予唯一具体工具，模糊执行器与批量调用永不被持久化；路径授权不会越过敏感目录段；需要写项目时若在会话中运行还会被压低等级。

**工作会话只读**：工作会话默认按只读语义运行，普通写入被阻断；失败的工作回合允许就地重试，但重试本身不等同于放开写入——`work-session-readonly.test.ts` 专门守住了这条线。

**敏感内容过滤与外泄控制**：Webhook 头与查询串有显式敏感名单；敏感头不会进入提示词；出站回复长度受模式约束；等待批准的提示只包含“请去客户端确认”，不包含任何授权细节或密钥。

**档案语义不被改写**：Bot 的输出不会改变 A 股本地档案（股票档案、板块、概念、交易预案、研究论点、研究摘要）的语义；这些档案仍是工作区根目录或用户数据目录中的本地 JSON/Markdown 文件。

**投资建议提示**：Bot 生成的研究内容（研究摘要、研究论点、大盘复盘等）在对**外部渠道**发送时，仍须保留“不构成投资建议”的提示。这是一条强制性的合规要求，不应因投递渠道变化或长度裁剪而被省略。

**本节来源**
- [webhooks.ts:101-200](file://src/agent-host/bots/webhooks.ts#L101-L200)
- [bot-grants.ts:231-251](file://src/shared/bot-grants.ts#L231-L251)
- [bot-mcp-grants.ts:36-70](file://src/shared/bot-mcp-grants.ts#L36-L70)
- [work-session-readonly.test.ts:577-680](file://src/agent-host/bots/work-session-readonly.test.ts#L577-L680)

## 排障

先看一个总原则：**授权问题的答案在 grants 数据里，投递问题的答案在 `lastReplyError` 里，重复消息的答案在 `dedupId` 里。** 三条线索互不重叠，按此定位可避免盲目重启。

### 重复消息

- **症状**：同一句话触发两次任务，或同一条 webhook 被处理两遍。
- **定位**：查入站日志中该 `dedupId` 是否出现过两次；确认上一次是否“未被接受”（此时按设计跳过了去重，允许平台重投）；webhook 侧核对 `deliveryId` 是否不同（平台重发通常换 ID）。
- **修复**：若上游确实重发，保持现状（这是刻意允许重试）；若平台重复投递同一 ID 仍被处理，检查去重提交是否在业务成功后才执行。

### 回执丢失

- **症状**：外部会话里没有看到回复，但 Kettu 内部显示任务完成。
- **定位**：调用 `lastReplyError(channelKey, botId)`；区分三类原因文本——插件未安装/未启用、legacy 需更新、该 Bot 无连接。若摘要是空，说明 `sendReply` 曾成功，问题在插件到平台的最后一跳。
- **修复**：安装或更新插件、为该 Bot 建立连接、检查平台侧限流；确认回复模式不是把内容留在 Kettu（`kettu_only` 只保存在本地）。

### 重试风暴

- **症状**：日志中连接尝试或请求密集重复。
- **定位**：webhook 侧看 `retryLater` 的间隔是否已从 `FIRST_RETRY_MS` 翻倍到 `LAST_RETRY_MS` 封顶；若对端持续拒绝，间隔不会超过上限，但会持续尝试。消息侧若观察到重复发送，通常是上游在反复调用 `sendReply`（无内建队列，说明重试来自外部驱动）。
- **修复**：先修复对端鉴权或网络，让重连成功（成功后间隔自动复位）；上游侧为自发重试加自己的退避与幂等键。

### 插件通道未注册

- **症状**：所有出站都返回 `false`，诊断为 “not installed or enabled”。
- **定位**：检查插件是否安装并启用、是否具备 `bots.bridge` 权限、清单中的 `botChannels` 是否通过 ID 与文案上限校验；确认渠道键是否为 `plugin:<pluginId>:<channelId>` 形式。
- **修复**：重新安装/启用插件；修正清单字段；旧版聊天通道必须更新插件后才会启动。

### 授权后仍被拒绝

- **症状**：刚批准了授权，下一次调用依旧被拒。
- **定位**（按判定顺序逐项排除）：
  1. **主机是否一致**：`grantLevelForTarget` 要求 `hostId` 完全匹配；
  2. **路径是否真的覆盖**：项目授权要求路径相等，附加文件夹要求“在其内部”；
  3. **MCP 是否精确**：必须是同一个 `server` 与同一个 `tool`，同服务器的其他工具不会继承；
  4. **入口上限是否压住了**：外部来源默认 `read`，即使 Bot 有 `write` 授权，本次入口仍可能是只读；
  5. **会话模式是否压低**：`botTurnLevel` 取较低者，且无法排序的模式只允许 `full` 通过；
  6. **一次性授权是否已用掉**：排队请求重试时会重新校验，若中途撤销目标授权，重试会被明确拒绝。
- **修复**：按上述六点补足授权或调整入口配置；不要期待“刷新缓存”，因为判定每次都会重新计算。

**本节来源**
- [bot-grants.ts:184-226](file://src/shared/bot-grants.ts#L184-L226)
- [bot-grants.ts:266-297](file://src/shared/bot-grants.ts#L266-L297)
- [bot-mcp-grants.ts:313-325](file://src/shared/bot-mcp-grants.ts#L313-L325)
- [manager.ts（渠道）:1026-1130](file://src/agent-host/bots/channels/manager.ts#L1026-L1130)
- [manager.ts（渠道）:2006-2030](file://src/agent-host/bots/channels/manager.ts#L2006-L2030)
- [bots.test.ts:1235-1250](file://src/agent-host/bots/bots.test.ts#L1235-L1250)

## 契约、实现与测试对照

| 契约文件 | 实现文件 | 测试文件 |
|---|---|---|
| [bot-grants.ts](file://src/shared/bot-grants.ts)（等级、入口上限、目标覆盖、扩权比较） | [manager.ts（渠道）](file://src/agent-host/bots/channels/manager.ts)、[tools.ts](file://src/agent-host/bots/tools.ts) | [bot-grants.test.ts](file://src/shared/bot-grants.test.ts)、[bots.test.ts](file://src/agent-host/bots/bots.test.ts) |
| [bot-mcp-grants.ts](file://src/shared/bot-mcp-grants.ts)（具体工具解析） | [tools.ts](file://src/agent-host/bots/tools.ts) | [bot-mcp-grants.test.ts](file://src/shared/bot-mcp-grants.test.ts)、[bot-mcp-grants.test.ts（agent-host）](file://src/agent-host/bots/bot-mcp-grants.test.ts) |
| [bots.ts](file://src/shared/bots.ts)（Grant / TemporaryGrant / 请求来源类型与校验） | [bot-grants.ts](file://src/shared/bot-grants.ts) | [bot-grants.test.ts](file://src/shared/bot-grants.test.ts) |
| [bot-delivery.ts](file://src/shared/bot-delivery.ts)（投递步骤、解析、卡住判定） | [delivery.ts](file://src/agent-host/bots/delivery.ts) | [bots.test.ts](file://src/agent-host/bots/bots.test.ts) |
| [plugin-bot-channels.ts](file://src/shared/plugin-bot-channels.ts)（通道声明与事件） | [manager.ts（渠道）](file://src/agent-host/bots/channels/manager.ts)、[types.ts（渠道）](file://src/agent-host/bots/channels/types.ts) | [channels.test.ts](file://src/agent-host/bots/channels/channels.test.ts)、[connections.test.ts](file://src/agent-host/bots/channels/connections.test.ts) |
| [webhooks.ts](file://src/agent-host/bots/webhooks.ts)（签名、鉴权、上限） | [webhooks.ts](file://src/agent-host/bots/webhooks.ts) | [webhooks.test.ts](file://src/agent-host/bots/webhooks.test.ts)、[bot-webhooks.test.ts](file://src/agent-host/bots/bot-webhooks.test.ts) |
| [export.ts](file://src/agent-host/bots/export.ts)（数据组装） | [bot-export.ts](file://src/main/bot-export.ts)（落盘与保存对话框） | 由导出相关用例覆盖 |
| [tools.ts](file://src/agent-host/bots/tools.ts)（`report_delivery` 等工具） | [delivery.ts](file://src/agent-host/bots/delivery.ts)（参数校验） | [tools.test.ts](file://src/agent-host/bots/tools.test.ts) |
| 工作会话只读约束 | [manager.ts（渠道）](file://src/agent-host/bots/channels/manager.ts) | [work-session-readonly.test.ts](file://src/agent-host/bots/work-session-readonly.test.ts)、[bot-main-permissions.test.ts](file://src/agent-host/bots/bot-main-permissions.test.ts) |

交叉阅读：会话生命周期、渠道绑定、配对与请求路由等同级主题，请参见同级子篇[《Bot 会话、渠道绑定与请求处理》](./bot-session-channel-requests.md)。本篇只负责“能碰什么、谁来批准、结果如何送达”，不重复描述会话创建与渠道配对流程。

## 结语

把三条线索串起来看，这个子系统的设计取向非常一致：

- **授权是数据，不是状态机**。`grantLevelForTarget`、`hasBotMcpToolGrant`、`widerGrantIndices` 都是纯函数，Bot 记录是唯一来源，因此“改了没生效”几乎总是作用域不匹配，而不是缓存问题。
- **默认可拒绝，扩大需具体**。入口默认只读、MCP 只认唯一具体工具、批量与代码执行永不持久化——每一步都在把“模糊授权”变成“具体授权”。
- **两条投递管线，别混为一谈**。代码变更投递有精确到步骤的状态机与人工决策点；外部渠道回执有明确诊断与尽力送达，但没有内建自动重试。排障时先确认你面对的是哪一条。

最后重申合规底线：Bot 的所有产出都停留在本地档案层面，不构成投资建议；对外发送研究内容时，这条提示必须保留。