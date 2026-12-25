# kimi-code-hud

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![GitHub release](https://img.shields.io/github/v/release/FinbackYu/kimi-code-hud)](https://github.com/FinbackYu/kimi-code-hud/releases)

[English](README.en.md) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/FinbackYu/kimi-code-hud/issues)

![HUD 状态示例（堆叠展示，实际使用只渲染第一行）](docs/media/hud-states.png)

Kimi Code CLI 的自定义底部状态栏（HUD）——零依赖 Node.js 脚本，在终端 TUI 底部显示模型与思考强度、Git 分支、生成速度（TPS / TTFT）、压缩计时、缓存命中率、Kimi 托管订阅额度，以及受支持第三方 provider 的余额、订阅用量窗口或会话成本估算。渲染受宿主的 300ms 截止时间约束，HUD 自身再以 220ms 的内部每帧预算自律（边界见[工作原理](#工作原理)）；所有错误静默降级，即使单帧超时也由宿主兜底回退，不会卡住 TUI。

## 安装

要求 Node.js ≥ 18（用到全局 `fetch`），无 npm 依赖；运行时、操作系统与宿主的支持范围见下方[支持环境](#支持环境)。

在 Kimi Code TUI 中运行：

```
/plugins install https://github.com/FinbackYu/kimi-code-hud
```

- 安装后**重启或开新会话**生效：`SessionStart` hook 会把 `tui.toml` 的 `[status_line]` 指向插件托管副本，并在每次会话启动时自动修复；
- 开关：`/plugins` 面板选中按 `Space`，或 `/plugins disable kimi-code-hud` / `/plugins enable kimi-code-hud`；
- 如果你已在 `[status_line]` 配置了自己的命令，hook 不会覆盖它；
- **更新**：重跑一遍安装命令即原地更新，约 1 秒自动生效。

## 配额窗口与柱体色阶
Kimi 订阅已取消 7d 周额度限制，托管配额固定同时显示 `5h` 和 `mo`（仅当接口未返回月度窗口、只剩周窗口时兜底显示 `7d`）。`5h` 保留百分比 + 重置倒计时（如 `5h 25% ~2h18m`）；`mo` 月额度用「1 位小数用量 + 进度差值」代替长倒计时。两者的**柱体颜色**统一表达「按当前平均烧速用下去，预计会提前多少耗尽（还是能否撑到重置）」，不再重复表达绝对用量高低（用量多少由柱体长度和百分比本身展示）：

![mo 月度配额柱体色阶](docs/media/mo-pace-levels.png)

（图中是 `mo` 的五档配色示例，`5h` 用的是同一套五色色板，只是按分钟而不是按天分档。）

**`mo` 文字怎么读**（形如 `mo ▓ 37.0% (-2.5%)`）：

- `37.0%` 是已用配额比例，保留 1 位小数（未达到 100% 时最高显示 `99.9%`）。
- `(-2.5%)` 是**进度差值** = `已用配额% − 本计费周期已流逝时间%`，统一用暗灰色后缀。负数/0 表示用量落后于时间进度（额度相对时间有富余），正数表示超前消耗。例如已用 37.0%、时间进度约 39.5% 时差值为 `-2.5%`。
- 计费周期起点由接口返回的 `resetAt` 往前推一个自然月精确得出（月末日期钳制到目标月最后一天，如 3 月 31 日对应 2 月 28/29 日），不按固定 30 天估算。时间进度按当前毫秒连续计算，配额用量按 60 秒缓存 TTL 刷新；`resetAt` 缺失、无效或已到点时，回落为原倒计时（如 `~reset`）或纯百分比。

**`mo` 柱体颜色怎么分档**（颜色只走下面这套规则，不看绝对用量高低）：

用本计费周期起点到当前的平均烧速匀速外推见底时间：

```text
预计耗尽所需天数 = 已流逝天数 ÷ 已用配额比例
预计提前耗尽天数 = 周期总天数 − 预计耗尽所需天数
```

`预计提前耗尽天数 ≤ 0` 表示按当前平均速度能把额度撑到重置之后；正值越大说明见底越早。已用达 100% 时按距重置的剩余天数直接判为深红，用量为 0 时判绿。时间计算精确到毫秒，不按整天截断。分档如下（整点边界归入下一档）：

| 柱体颜色 | `mo` 预计提前耗尽 | `5h` 预计提前耗尽 | Dark 色值 | Light 色值 |
|---|---|---|---|---|
| 绿色 | `≤ 0` 天（能撑到重置） | `≤ 0` 分钟（能撑到重置） | `#A6E3A1` | `#0E7A38` |
| 琥珀黄 | `> 0` 且 `< 1` 天 | `> 0` 且 `< 10` 分钟 | `#F9E2AF` | `#D97706` |
| 淡红 | `≥ 1` 且 `< 2` 天 | `≥ 10` 且 `< 20` 分钟 | `#FFD0D6` | `#F87171` |
| 中红 | `≥ 2` 且 `< 3` 天 | `≥ 20` 且 `< 30` 分钟 | `#F87171` | `#DC2626` |
| 深红 | `≥ 3` 天 | `≥ 30` 分钟 | `#DC2626` | `#991B1B` |

**`5h` 柱体颜色怎么分档**：公式与 `mo` 完全相同，只是周期固定为 **5 小时**（周期起点 = `resetAt − 5h`）：

```text
预计耗尽所需分钟数 = 已流逝分钟数 ÷ 已用配额比例
预计提前耗尽分钟数 = 300 − 预计耗尽所需分钟数
```

5 小时窗口总共只有 5 小时，「提前几天」没有区分度，所以档位用分钟。10 / 20 / 30 分钟恰好分别是 5 小时周期的 `1/30`、`2/30`、`3/30`，与 `mo` 在 30 天周期里的 1 / 2 / 3 天比例一致。`5h` 的倒计时后缀（如 `~2h18m`）和整数百分比保持原样不变。

边界与适用范围：

- **只有柱体按预测上色**：普通布局百分比保持默认前景色、`mo` 的 `(±N.N%)` 后缀保持暗灰；紧凑布局没有柱体，`5h` 和 `mo` 百分比都回到原绝对用量规则（<60% 默认色 / 60%~<85% 黄 / ≥85% 红）。托管窗口和第三方 provider 中同名标签（`mo`、`mo code`、`5h`）的窗口遵循同一套柱体规则。
- **其他窗口与回落**：兜底 `7d` 及 `1d`/`4h` 等其他标签的柱体仍按绝对用量着色（<60% 绿 / <85% 黄 / ≥85% 红）；`5h` 和 `mo` 在 `resetAt` 缺失、无效或已过期时也回落到绝对用量色。数据过期（stale）时整段变暗。
- **外推节奏**：平均烧速在周期刚开始的短时间里对集中消耗较敏感（例如 5h 重置后刚用几分钟就消耗了较多比例，或月周期第 1 小时用掉 1% 月额度，外推都可能得出提前见底的结论而暂判红）；随着已流逝时间拉长，短期波动被平均，颜色会趋于稳定。

## 支持环境

| 层级 | 范围 | 验证程度 |
|---|---|---|
| 推荐运行时 | 处于上游维护窗口内的 Node.js LTS（撰写本文时为 22 / 24） | 日常开发与发布验证以此为准 |
| 尽力兼容运行时 | 满足最低要求 **Node.js ≥ 18** 的所有版本（最低要求不变） | 已结束上游官方维护（EOL）的版本（如 18 / 20）不做主动测试；相关问题按尽力兼容处理 |
| 操作系统 | macOS / Linux / Windows | macOS 是维护者的主要开发与动态验证环境；Linux 由 CI 自动化测试覆盖（实际矩阵以 [`.github/workflows/test.yml`](.github/workflows/test.yml) 为准）；Windows 为尽力兼容——Git 探针已按 Windows 约定做可信可执行解析（含 `PATHEXT`，见 [KI-7](KNOWN_ISSUES.md#ki-7-the-git-dirty-probe-used-a-bare-executable-name-before-trust)），**2026-09-18 已在 Windows 11 + Windows Terminal 真实环境完成 HUD 动态验证**（真实 PTY 下全屏模式的逐帧渲染、行 1 刷新、行 2 归属、额度刷新与冷启动耗时，当时用的是 2.0.0 与上线前的 `KIMI_CODE_TUI_FULL_SCREEN=1` 开关；当前可设置 `tui.toml` 的 `tui_mode = "fullscreen"`，也可用 `KIMI_CODE_TUI_FULL_SCREEN=1/0` 按进程覆盖（2.9.0 起未显式配置时稳定默认全屏），证据见 [KI-8](KNOWN_ISSUES.md#ki-8-fullscreen-mode-lacks-current-version-live-hud-verification)）；窗口 resize、`/reload-tui` 热重载与失败回退仍未实测 |
| Kimi Code 宿主 | 源码与合成 fixture 基线 **2.11.0**；真实 2.11.0 TUI/远端验收待完成 | 逐版本契约审计与固定的上游提交见 [CAPABILITIES.md](CAPABILITIES.md) |

CI 矩阵的增删是测试覆盖的变化，不构成支持契约的扩张或收缩；支持范围以本节为准。跨操作系统的交互式宿主矩阵（真实 TUI、终端模拟器、插件生命周期）已补齐 Windows 一行（Windows 11 + Windows Terminal，见 [KI-8](KNOWN_ISSUES.md#ki-8-fullscreen-mode-lacks-current-version-live-hud-verification)），macOS Terminal 与 Linux PTY 组合仍在补齐。

## 配置

HUD 自有设置保存在 `~/.kimi-code-hud/config.json`（JSON；容忍未知键，文件缺失或损坏时整体回退默认值）。同名设置的环境变量优先于配置文件。

### config.json

| 键 | 取值 | 默认 | 说明 |
|---|---|---|---|
| `layout` | `"normal"` / `"compact"` | `normal` | 布局档位；可见宽度超过 200 字符时自动 normal→compact 降级 |
| `permissionNames` | `"official"` / `"short"` | `official` | 权限徽标措辞。`official` 跟随宿主 0.40+ 官方称呼（`[Always Ask]` / `[Ask When Needed]` / `[Never Ask]`）；`short` 保留旧短徽标（`[manual]` / `[yolo]` / `[auto]`）。非法值回落默认 |
| `disabled` | `true` | （缺省即启用） | 禁用旗标；一般无需手改 |

```json
{ "layout": "normal", "permissionNames": "official" }
```

### 环境变量

| 变量 | 取值 | 说明 |
|---|---|---|
| `KIMI_HUD_LAYOUT` | `normal` / `compact` | 布局覆盖，优先于配置文件 |
| `KIMI_HUD_PERMISSION_NAMES` | `official` / `short` | 权限徽标措辞覆盖，优先于配置文件 |
| `KIMI_HUD_THEME` | `dark` / `light` / `auto` | 手动固定配色主题；缺省跟随 `tui.toml` 顶层的 `theme` |
| `NO_COLOR` / `KIMI_HUD_NO_COLOR` | 设置即生效 | 禁用全部 ANSI 颜色 |
| `KIMI_HUD_HOME` | 目录路径 | 覆盖 HUD 自有配置与缓存根（默认 `~/.kimi-code-hud`） |
| `KIMI_CODE_HOME` | 目录路径 | 覆盖 Kimi Code 数据根（默认 `~/.kimi-code`，本文出现的 `~/.kimi-code` 均指未设置时的默认路径） |

`KIMI_HUD_THEME` 为 `auto`（或未设置且宿主无 `theme`）时经 `COLORFGBG` 判定深浅、回退 dark——状态行无法在 300ms 热路径上执行宿主的 OSC 11 查询；自定义主题名回退 dark。dark 使用固定的 Catppuccin Mocha 真彩色（绿/黄/红柱体 `#A6E3A1`/`#F9E2AF`/`#F38BA8`），徽章、暗显与柱体空槽也全部固定，不受终端 ANSI palette 重映射影响。light 下徽标（模型名、`[plan]`、`[Ask When Needed]`、`[swarm]`、`[tower]`、`[Never Ask]`）加粗显示，琥珀/青色比宿主默认更亮（`#D97706`/`#14B8A6`），额度柱体从刺眼的 ANSI 红改为柔和真彩色（`#B91C1C`/`#D97706`/`#0E7A38`）。

### 权限徽标

- 默认（official 措辞）：`[Always Ask]`（manual 档，灰蓝 dark `#6C7086` / light `#7D92B8`——比默认前景安静，常驻以保持行首对齐）、`[Ask When Needed]`（yolo 档，dark 桃色 / light 琥珀黄）、`[Never Ask]`（auto 档，dark 粉红 / light 亮红，便于与 yolo 区分）；
- `short` 措辞下为 `[manual]` / `[yolo]` / `[auto]`，配色规则不变。

## 临时关闭 / 卸载

调试时临时退回内置状态栏：`/plugins disable kimi-code-hud`，恢复用 `/plugins enable kimi-code-hud`。

卸载：`/plugins remove kimi-code-hud`，托管副本下次运行时自动清除 `tui.toml` 条目。改完后 **`/reload-tui` 或新会话生效**（宿主会缓存最后一帧自定义状态栏）。

## 状态栏明细

每段的精确口径（样本接纳规则、wire 推导路径、失败关闭边界、持久化文件）见 [CAPABILITIES.md](CAPABILITIES.md)。要点：

- 速度样本只接纳流式 ≥250ms、≤1000 t/s 的 `step.end`，取最近 10 分钟内最多 5 个样本的 **token 加权速率**（`Σ输出 token ÷ Σ流式秒数`，长回复按贡献占比自然占更大权重，新样本按比例平滑拉动数值而非中位数式阶梯跳变）；相邻有效样本间隔超过 2 分钟重置窗口，预热（样本不足 3 个）以暗灰显示临时读数，模型切换重新预热；任务结束后保留的最后一次加权速率与 `gen` / `compacted` 结算时长保持正常亮度，不再随空闲变灰；
- 速度槽与 Cache 槽常驻不省略：速度槽内 tps 与 gen 计时用 ` · ` 连接、各自占位互不顶替——前半无 tps 时始终显示暗灰 `⚡ -- t/s` 占位（不再被 `gen` / `compacting` 计时顶掉），后半按 `gen` / `compacting` / `compacted` / 结算 `gen` → `TTFT` 顺序显示，连 TTFT 也没有时显示暗灰 `gen --s` 占位（例如刚开会话显示暗灰 `⚡ -- t/s · gen --s`）。Cache 槽无数据时显示暗灰 `Cache --%` 占位，并严格恒宽 9 个字符（一位数补前导空格，如 `Cache  5%` / `Cache 90%`），自身位数变化绝不推动右侧配额；速度槽文本长度随读数自然变化（不补齐空格）；
- 模型/thinking 优先取 wire（`profile.bind`、会话内切换的 `config.update` 与每次请求的 `llm.request`），只有 wire 记录会让 effort 以默认色显示；wire 未到达的懒启动阶段解析全局 `config.toml`，config 来源（含显式 `[thinking].effort` 键）一律灰显——config 描述全局默认值，不是当前会话启动时的权威运行态；解析结果按会话快照 `~/.kimi-code-hud/sessions/thinking-<sessionId>.json` 固定并记录 config 依据，依据变化即重解析，wire 确认过的会话不受其他会话 `/effort` 改写全局配置的影响。2.10.1 起托管模型会把 effort 随模型默认值保存，旧的“顶档不落盘”机制已移除，但懒启动信息缺口仍在（[KI-5](KNOWN_ISSUES.md#ki-5-lazy-start-effort-follows-configtoml-before-the-first-wire-row)）；
- gen 计时以用户 prompt 为锚；2.6.0+ 的 `turn.prompt.trigger = "notify" / "continue"` 不会在回放 origin 看似 user 时重置该锚点，旧记录仍按 `origin.kind` 判定；
- goal / swarm / tower 状态从主 agent wire 的 `goal.*` / `swarm_mode.*` / `tower_mode.*` 事件折叠；与宿主 2.3.2+ 的回放语义一致，旧会话里 `trigger: "tool"` 的 `swarm_mode.enter` 不再点亮 `[swarm]`；后台任务徽章从 `task.started` / `task.terminated` 与 `tasks/<taskId>.json` 旁车双源合并（取较新记录），只计 `running`（被标 `lost` 后仍有新写入的续跑子代理除外，上游 issue MoonshotAI/kimi-code#3350）；
- Git 分支优先使用宿主 payload；Kimi Code 2.5+ 的远程会话可因此显示远端分支。dirty `*` 仍来自本机探针，但仅在本机能验证符号 HEAD 时执行；本地不可验证路径保持 branch-only。远端路径恰好命中本机仓库时仍可能误标，因为 payload 没有环境标记（[KI-2](KNOWN_ISSUES.md#ki-2-git-is-lower-fidelity-than-the-built-in-footer)）；
- 配额仅对可归因到 `managed:kimi-code` 的模型显示与刷新；provider 余额/成本/用量窗口在币种未知、自建代理、未知模型、混合 provider ledger 或显示名跨 provider 歧义时失败关闭；
- 会话成本本地计算，价格表以 **2026-08-09** 官方定价核对，不含服务端工具费等修正所以始终带 `≈`；DeepSeek 缓存命中字段在宿主补齐映射前按未命中价保守估算，数值可能偏高；
- 柱体颜色以「预测提前耗尽」为主：`5h` 与 `mo` 柱体按预计提前耗尽时间分档（`5h` 按分钟、`mo` 按天，见 [配额窗口与柱体色阶](#配额窗口与柱体色阶)），其他窗口柱体与紧凑百分比仍按绝对用量分级（<60% 绿 / <85% 黄 / ≥85% 红）；可见宽度超过 200 字符自动 normal→compact 降级。

在 2.7.0 中，`kind = "prediction"` 的旁路请求不推进主回合活动态，也不覆盖正式回合的模型/thinking；其真实 `usageScope = "prediction"` 用量仍计入 Session Cost。TTFT 跟随宿主从 `generate` 入口（含 request-build）计时，TPS 的流式终点跟随 `decoder.end()`；真实 2.7.0 三轮样本已复核，250ms / 1000 t/s 门槛保持不变。详见 [2.7.0 审查](docs/upstream-2.7.0-review.md)。

2.9.0 新增持久化 `tools.settled` 与 turn 模型归因字段，但不会把工具正文、路径或模型列表带入 HUD；Gemini 的 thoughts tokens 按宿主上报计入 output。fullscreen 成为稳定默认，worktree 与 `detached` 的内置展示仍按 HUD 的既有降级边界处理。详见 [2.9.0 审查](docs/upstream-2.9.0-review.md)。

2.10.2 保留 10 字段状态行 payload、300ms 截止时间与 footer 行所有权，并修复 Windows 含双引号命令的宿主执行。wire manifest 68 → 64，移除 HUD 本就不消费的四个 `token_counting.*` 项；托管额度字段与 `managed:kimi-code` 归属保持。详见 [2.10.2 审查](docs/upstream-2.10.2-review.md)。

2.11.0 保持状态行 payload、300ms 截止时间、footer 行所有权与托管额度契约不变。持久化 manifest 64 → 66 新增默认关闭的实验性 `auto_review.*` 记录，HUD 按未知类型静默忽略；`turn.prompt` 推迟到首个 `step.started` 落盘、启动即被拦截的回合只落 `turn.ended`，HUD 轮次计时锚点随之移到首个 step 起点且能正常在 `turn.ended` 收口。详见 [2.11.0 审查](docs/upstream-2.11.0-review.md)。

## 工作原理

宿主每秒通过 stdin 传一个 JSON 快照（读取上限 1 MiB、150ms 超时），命令 stdout 的**第一行**接管 footer line 1（line 2 固定由宿主绘制，插件无法接管）。**300ms** 是宿主截止时间（host deadline）：它约束包括 Node 进程启动在内的整个子进程生命周期，超时后进程树由宿主终止。HUD 自身在此之下把每帧工作限制在 **220ms** 的内部预算内（从脚本逻辑入口计时，不含 Node 启动），给宿主的调度与兜底留出余量。预算是协作式的：HUD 在步骤之间检查剩余时间、提前收手，但已在进行中的同步 I/O 无法被中途打断——单次慢读取最坏会越过内部预算，由宿主 300ms 截止兜底。失败/超时/空输出时宿主渲染内置行或重播上一帧，所以超时后旧帧可能继续显示一段时间（见 [KI-4](KNOWN_ISSUES.md#ki-4-a-failed-command-can-leave-a-stale-frame)）——脚本对所有错误静默降级、绝不打印日志（唯一的非零退出是"已禁用/已移除插件的托管副本"自我清除 `tui.toml` 条目，插件开关由此实现）。

数据来自四路：stdin 快照与跨进程缓存的 Git 探针（cwd 只存 SHA-256，TTL 15s）；会话 `wire.jsonl` 增量解析（main + 全部 subagent，无正文，cursor 与计数持久化在 `~/.kimi-code-hud/sessions/`，旧版根目录文件在会话恢复时自动迁移；超过 30 天未活跃的会话状态与进程被杀残留的 `*.tmp-*` 临时文件由 SessionStart hook 每日清理一次）；官方 `/usages` 配额接口（60s 缓存 + 后台刷新，双区域按 oauth host 判定）；provider 官方余额/用量接口与本地定价的成本估算（按 provider + key 指纹隔离缓存）。

## Provider 余额与用量

provider 余额 / 用量窗口按**该 provider 的 `base_url` 官方 host** 选择适配器，不按 provider 名。只要 `base_url` 指向下表的官方 host（https、默认端口、无 userinfo，部分适配器还要求特定路径），HUD 就用该 provider 自己的凭证请求固定的官方接口，显示为 `Label Balance $N.NN`（余额）或 `Label 5h ▓ N%`（用量窗口，与托管配额同样的柱体、百分比和重置倒计时；`mo` 窗口同样显示进度差值）。provider 名只决定本地缓存分桶与诊断标签，改名不影响适配。代理、自建网关和官方域名的仿冒后缀一律不命中，整段静默隐藏，API Key 不会被转发出去。

| 适配器 | 官方 host（`base_url`） | 形态 | 备注 |
|---|---|---|---|
| `deepseek` | `api.deepseek.com` | `balance` | 同一份余额响应还为本地 Session Cost 提供币种 |
| `opencode-go` | `opencode.ai` | `windows` | 5h / 7d / mo 订阅窗口；订阅额度不做成本估算 |
| `zhipuai-coding-plan` | `open.bigmodel.cn`、`api.z.ai` | `windows`（CN 可退化为 `balance`） | 套餐不可用时中国区显示 `Zhipu Balance`，国际区没有余额接口 |
| `moonshot` | `api.moonshot.ai`（USD）、`api.moonshot.cn`（CNY） | `balance` | 币种由 host 决定；欠费时显示 0，契约不承载负余额 |
| `minimax` | `api.minimax.io`、`api.minimax.cn`、`api.minimaxi.com` | `windows` 或 `balance` | `sk-api-*` 按量 key 读余额，其余订阅 key 读 token plan 窗口 |
| `synthetic` | `api.synthetic.new` | `windows` | 5h / 7d 用量加 1h 搜索额度 |
| `chutes` | `llm.chutes.ai`、`api.chutes.ai`，以及任意 `<label>.chutes.ai` 单层子域 | `windows` | 4h / 1d / mo；接口没有公开 schema，读不出干净窗口时隐藏而不是猜 |
| `openrouter` | `openrouter.ai`（路径 `/api/v1`） | `windows` | 显示 key 的消费上限，不是预付余额；`/credits` 只认 management key，本工具不做 |
| `deepinfra` | `api.deepinfra.com` | `balance` | 预付余额与欠费折算为单条 USD；欠费账户按不可用标记 |
| `venice` | `api.venice.ai` | `balance` 或 `windows` | 该路由要求 ADMIN key，推理 key 收到 401 后静默隐藏；DIEM 账户显示 `1d` 额度窗口 |
| `ollama` | `ollama.com`、`www.ollama.com`、`api.ollama.com` | `windows` 或 `balance` | Ollama Cloud 账户；本地 `ollama serve` 没有余额概念 |
| `command-code` | `api.commandcode.ai` | `windows` 或 `balance` | 5h / 7d 额度加 mo 订阅周期，异常时退化为剩余 USD 余额 |
| `clinepass` | `api.cline.bot` | `windows` | 5h / 7d / mo；没有 ClinePass 订阅时隐藏 |
| `kilo` | `ai-gateway.kilo.ai`、`api.kilo.ai` | `balance` | 控制台 tRPC 预付额度，接口未公开，异常结构一律隐藏 |
| `vercel-ai-gateway` | `ai-gateway.vercel.sh` | `balance` | `/v1/credits`；团队预算需要额外的 Vercel access token，本工具不做 |

凭证按 Kimi Code 的规则解析：provider 表里要么写 `api_key`，要么用 Kimi Code 2.0.1+ 的 `api_key_env` 指向环境变量（二者互斥），HUD 每次解析现读，密钥值不落盘、不进日志。首次后台刷新完成前不显示占位；401/403 直接隐藏并清掉旧缓存，传输失败按退避重试。余额和本地 `Session Cost ≈` 是两个独立事实：余额来自官方接口，成本来自本地价目表，互不替代。多个 provider 的模型共用同一 `display_name` 时，wire 别名缺失的帧无法判断归属，整段按安全设计隐藏。

手动排查：`node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-provider-usage <provider 名>`，然后检查 `~/.kimi-code-hud/provider-usage/`。

## 能力与已知问题

- [能力清单](CAPABILITIES.md)：Kimi Code 2.11.0 第一行 slots 的覆盖情况、数据来源，以及已经可读但尚未展示的 Cache/token/goal/task/Git 等信息；
- [已知问题](KNOWN_ISSUES.md)：Git、终端宽度、失败帧与全屏动态验证缺口及验收条件。

## 隐私与安全

- Kimi access token 仅从 `~/.kimi-code/credentials/` 本地读取（CLI 自己负责续期，本工具只读不写），仅用于官方 `api.kimi.com` / `api.kimi.ai` 配额接口；provider 的 API Key 仅在该 provider 的 `base_url` 命中其官方 host 时读取（见 [Provider 余额与用量](#provider-余额与用量)），且只发给该 provider 固定的官方接口，智谱在套餐不可用时（仅中国区）额外请求固定的 `www.bigmodel.cn` 余额接口；
- 两类凭证都不写入日志、缓存或输出；provider usage 缓存只保存 API Key 的单向 SHA-256 指纹和规范化的余额或用量窗口；
- 所有动态显示文本在 HUD 加 ANSI 样式前剥离 OSC、CSI 及 C0/DEL/C1 控制字符；HUD 自身颜色序列不经过该清洗器；
- Session Cost 完全在本地计算，不额外发送 API Key；持久化 ledger 只有模型别名与四类 Token 计数，无会话正文。

## FAQ

**状态栏没变化？** 确认 `/reload-tui` 或重启过；确认 `echo '{}' | node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs` 有输出。

**速度槽什么时候显示 `⚡ -- t/s` 和 `gen --s`？** 速度槽拆成 ` · ` 前后两半各自判断：前半只要还没有有效 TPS 读数就一直显示暗灰 `⚡ -- t/s` 占位，不再被首个 prompt 后的 `gen` 计时或压缩计时顶替；后半显示 `gen`（实时/结算）/ `compacting` / `compacted` 计时，无计时但有 TTFT 时显示 `TTFT`，两者都没有时显示暗灰 `gen --s` 占位。因此刚开会话是暗灰 `⚡ -- t/s · gen --s │ Cache --%`，首个 prompt 后尚未出 TPS 时是 `⚡ -- t/s · gen 3s │ Cache --%`，出 TPS 后变为 `⚡ 47 t/s · gen 5s`（槽内文本长度随读数自然变化，不补齐空格）。预热期（不足 3 个样本）与刚切换模型的新窗口以暗灰显示临时 TPS 读数，攒够 3 个有效样本后转为正常亮度；任务落定后保留的最后一次窗口加权速率以及 `gen`/`compacted` 结算时长一直保持正常亮度驻留，不随空闲变灰。

**Cache 显示与颜色规则？** `Cache` 槽固定占 9 个字符并常驻在速度槽之后、配额段之前，不会插入、消失或改变宽度：还没有有效 `step.end` 样本时显示暗灰 `Cache --%` 占位；有数据后显示 token 加权命中率 `Cache N%`（按最近 5 次主 agent 模型 `step.end` 的输入 token 加权，首个有效用量即可显示，无需攒满 5 次；一位数补前导空格如 `Cache  5%`，两位数如 `Cache 90%`，最高封顶 `99%`）。颜色只有两档，以最近一个样本的时间为准：未满 30 分钟用正常亮色，满 30 分钟起整段变暗灰。发送新 prompt 本身不会点亮它，等下一个 `step.end` 完成后即恢复亮色、重新计时并更新比例。升级后旧状态会从 wire 尾巴（最多 1 MiB）一次性重建近期窗口。

**没有配额段？** 先确认当前模型不是第三方 provider（`/provider` 接入的模型本就不显示配额，接口只覆盖托管订阅），并且其模型配置能明确解析到 `managed:kimi-code`；provider 未知时按安全边界失败关闭。managed 模型下，缓存首次生成前整段省略。0.43.1 的新响应使用 `usages` 中的比例字段；Kimi 订阅已取消 7d 周限额，配额固定同时显示 `5h` 和 `mo`（仅在无月度窗口时兜底显示 `7d`）。普通布局显示柱体，紧凑布局保留所选窗口并去掉柱体；mo 不展示 kimi/code 拆分。`mo` 窗口显示 1 位小数百分比与暗灰色进度差值后缀（如 `mo 37.0% (-2.5%)`）；`5h` 与 `mo` 柱体颜色都按预计提前耗尽分档（`5h` 按分钟、`mo` 按天），完整口径见 [配额窗口与柱体色阶](#配额窗口与柱体色阶)。stale 时整段一起变暗。升级会使旧配额缓存失效，首次成功刷新后恢复。可手动 `node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-quota` 后重试。

**没有 provider 余额或用量窗口？** HUD 按该 provider 的 `base_url` 官方 host 选择适配器，不看 provider 名：先对照 [Provider 余额与用量](#provider-余额与用量)的支持矩阵，确认 `base_url` 指向官方 host（代理、自建网关和仿冒域名不会命中），再确认凭证有效——`api_key`，或 Kimi Code 2.0.1+ 的 `api_key_env` 指向的非空环境变量（二者互斥；HUD 每次解析按变量名现读，密钥值不落盘、不进日志；变量未设置或为空时按安全设计隐藏，不回退到其他凭证）。首次后台刷新完成前不显示占位；401/403 会清掉旧缓存并静默隐藏，传输失败按退避重试。余额与本地 `Session Cost ≈` 是两条独立路径：完整用量 ledger 就绪后，即使余额不可用也可按已知币种单独显示成本。可静默运行 `node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-provider-usage <provider 名>` 后检查 `~/.kimi-code-hud/provider-usage/`。

**没有 DeepSeek / OpenAI / Anthropic Session Cost？** 当前模型必须使用对应官方直连服务，且模型 ID 位于内置价格表。所有日志追平前不显示不完整数字；同一会话只要存在其他 provider 或无法解析模型的非零用量，整项隐藏。该值是本次会话的本地估算，不是 API 余额，也与 ChatGPT / Claude 订阅额度无关。

**Context 段去哪了？** 插件不再自绘 Context 段，直接看宿主第二行的 `context: N% (tokens/max)`（该行永远由宿主绘制，插件无法接管）。

## 本地开发

```bash
npm test        # node --test
```

## 许可证

基于 [MIT](LICENSE) 协议发布。© 2026 FinbackYu
