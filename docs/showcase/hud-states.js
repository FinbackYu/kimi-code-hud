/* 由 docs/showcase/render-states.mjs 生成 —— 请勿手改。
 * HUD 样式或状态变更后运行：node docs/showcase/render-states.mjs */
window.HUD_STATES = [
  {
    "id": "startup",
    "group": "基线",
    "label": "启动页复刻行（states-gallery 的 line 1）",
    "note": "首轮预热（不足 3 个有效样本）：provisional TPS 暗显 + TTFT；未确认 effort high 暗显；配额 47% / 41%",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span><span style=\"color:rgb(147,153,178)\">&nbsp;high</span>&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;<span style=\"color:rgb(147,153,178)\">⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s</span>&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "auto",
    "group": "权限与模式徽标",
    "label": "[Never Ask] 自动审批",
    "note": "粉红徽标，permissionMode = auto",
    "html": "<span style=\"color:rgb(243,139,168)\">[Never&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "yolo",
    "group": "权限与模式徽标",
    "label": "[Ask When Needed] 跳过全部确认",
    "note": "桃色徽标，permissionMode = yolo",
    "html": "<span style=\"color:rgb(250,179,135)\">[Ask&nbsp;When&nbsp;Needed]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "plan",
    "group": "权限与模式徽标",
    "label": "[plan] 计划模式",
    "note": "蓝色徽标，可与权限徽标叠加",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">[plan]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "swarm",
    "group": "权限与模式徽标",
    "label": "[swarm] 子智能体聚合",
    "note": "青色徽标；速度段聚合为 总t/s (N agents @均值)",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(148,226,213)\">[swarm]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;156&nbsp;t/s&nbsp;(3&nbsp;agents&nbsp;@52)&nbsp;·&nbsp;<span style=\"color:rgb(147,153,178)\">gen&nbsp;--s</span>&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "tower",
    "group": "权限与模式徽标",
    "label": "[tower] 多智能体编排",
    "note": "青色徽标，与 [swarm] 同槽位；wire tower_mode.enter/exit 驱动（v0.8.4），速度槽不做舰队聚合时维持原样",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(148,226,213)\">[tower]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "goal-active",
    "group": "权限与模式徽标",
    "label": "[goal] 目标进行中",
    "note": "goal 一词蓝色；轮次预算 3/10 turns（已用/上限）；回合进行中速度槽 `·` 后显示 gen 计时（分钟格式）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;[<span style=\"color:rgb(137,180,250)\">goal</span>&nbsp;3/10&nbsp;turns]&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;1m15s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "goal-blocked",
    "group": "权限与模式徽标",
    "label": "[goal] 目标受阻",
    "note": "goal 一词桃色；无预算时显示累计轮次",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;[<span style=\"color:rgb(250,179,135)\">goal</span>&nbsp;7&nbsp;turns]&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "goal-paused",
    "group": "权限与模式徽标",
    "label": "[goal] 目标暂停",
    "note": "整串暗灰；单数轮次显示 1 turn",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(147,153,178)\">[goal&nbsp;1&nbsp;turn]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "slot-placeholder",
    "group": "速度槽位",
    "label": "会话未开始 · 双占位显示",
    "note": "无数据时速度槽内显示暗灰 ⚡ -- t/s · gen --s（不锁槽宽），Cache 恒 9 字符暗灰 Cache --% 占位",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;<span style=\"color:rgb(147,153,178)\">⚡️&nbsp;--&nbsp;t/s</span>&nbsp;·&nbsp;<span style=\"color:rgb(147,153,178)\">gen&nbsp;--s</span>&nbsp;│&nbsp;<span style=\"color:rgb(147,153,178)\">Cache&nbsp;--%</span>&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "gen",
    "group": "速度槽位",
    "label": "生成中 · gen 45s",
    "note": "回合进行时的实时计时（tps · gen 同槽）；本行顺路展示脏工作区标记 git:(main*)",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main*)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;45s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "gen-cold",
    "group": "速度槽位",
    "label": "回合刚启动 · 尚无 tps",
    "note": "尚未有 tps 时前半保持暗灰 ⚡ -- t/s 占位，`·` 后照常走 gen 计时；模型无 thinking 等级时只显示模型名",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;<span style=\"color:rgb(147,153,178)\">⚡️&nbsp;--&nbsp;t/s</span>&nbsp;·&nbsp;gen&nbsp;8s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "stale",
    "group": "速度槽位",
    "label": "数据过期 · 整段变灰",
    "note": "tps/TTFT 是上一回合的遗留值，变灰提示已过期",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;<span style=\"color:rgb(147,153,178)\">⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s</span>&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "compacting",
    "group": "速度槽位",
    "label": "压缩中 · compacting 12s",
    "note": "手动 /compact 占用速度槽 `·` 后计时位，实时计时（v0.5.0）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;compacting&nbsp;12s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "compacted",
    "group": "速度槽位",
    "label": "压缩完成 · compacted 8s",
    "note": "正常亮度驻留在 `·` 后，直到下一条 prompt 的 gen 计时取代",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;compacted&nbsp;8s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "mo-pace-ok",
    "group": "配额水位",
    "label": "mo 预计不提前耗尽 · 绿条",
    "note": "预计提前 ≤0 天（能撑到重置）为绿；此例提前 -5 天（时间进度 58.1%、用量 50.0%）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">█████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;50.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-8.1%)</span>"
  },
  {
    "id": "mo-pace-warn",
    "group": "配额水位",
    "label": "mo 预计提前 <1 天耗尽 · 黄条",
    "note": "mo 柱体按本周期平均烧速外推的预计提前耗尽天数着色（此例约提前 0.5 天），差值后缀统一暗灰",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;mo&nbsp;<span style=\"color:rgb(249,226,175)\">█████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;59.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(+1.0%)</span>"
  },
  {
    "id": "mo-pace-light",
    "group": "配额水位",
    "label": "mo 提前 1~2 天耗尽 · 淡红",
    "note": "预计提前 1~2 天耗尽为淡红（此例约提前 1.5 天）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;mo&nbsp;<span style=\"color:rgb(255,208,214)\">██████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;61.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(+3.0%)</span>"
  },
  {
    "id": "mo-pace-mid",
    "group": "配额水位",
    "label": "mo 提前 2~3 天耗尽 · 中红",
    "note": "预计提前 2~3 天耗尽为中红（此例约提前 2.5 天）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;mo&nbsp;<span style=\"color:rgb(248,113,113)\">██████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;63.2%&nbsp;<span style=\"color:rgb(147,153,178)\">(+5.1%)</span>"
  },
  {
    "id": "mo-pace-deep",
    "group": "配额水位",
    "label": "mo 提前 ≥3 天耗尽 · 深红",
    "note": "预计提前 3 天及以上耗尽为深红（此例约提前 4 天）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;mo&nbsp;<span style=\"color:rgb(220,38,38)\">██████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;66.7%&nbsp;<span style=\"color:rgb(147,153,178)\">(+8.6%)</span>"
  },
  {
    "id": "quota-warn",
    "group": "配额水位",
    "label": "5h 用量 72% 落后时间 · 绿条",
    "note": "时间已过约 80.7%、用量 72%，预计能撑到重置（提前 ≤0 分钟绿）；柱体不再按绝对用量变黄",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">███████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;</span>&nbsp;72%&nbsp;~58m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "quota-5h-pace-warn",
    "group": "配额水位",
    "label": "5h 预计提前 <10 分钟 · 琥珀黄",
    "note": "5h 按提前耗尽分钟数分档（≤0 绿 / <10 分钟黄 / <20 淡红 / <30 中红 / ≥30 深红）；此例约提前 4.6 分钟",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(249,226,175)\">██████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;65%&nbsp;~1h48m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "quota-crit",
    "group": "配额水位",
    "label": "5h 预计提前 ~74 分钟 · 深红",
    "note": "时间已过 70%（210/300 分钟）、用量 93%，外推提前约 74 分钟见底（≥30 分钟深红）；速度槽为落定 gen 时长（正常亮度驻留）",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;5m32s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(220,38,38)\">█████████</span><span style=\"background:rgb(69,71,90)\">&nbsp;</span>&nbsp;93%&nbsp;~1h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "quota-reset",
    "group": "配额水位",
    "label": "配额窗口已过期 · ~reset",
    "note": "resetAt 已过当前时间，倒计时显示 ~reset",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\"></span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;3%&nbsp;~reset&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "layout-normal",
    "group": "布局与主题",
    "label": "normal 布局（默认）",
    "note": "对比基线：去掉 Context 条、Cache token 明细与版本号；thinking 无等级时只显示 thinking",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;thinking&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "layout-compact",
    "group": "布局与主题",
    "label": "compact 布局 · 窄终端兜底",
    "note": "行宽超 200 字符自动降级至此：5h/mo 配额保留但无柱体、Cache 无明细、模型只带等级词、项目段只剩 git 分支",
    "html": "<span style=\"color:rgb(108,112,134)\">[Always&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "light-theme",
    "group": "布局与主题",
    "label": "light 主题",
    "note": "浅色终端整套配色切换：徽标加粗，琥珀 yolo / 蓝 plan / 黄条",
    "html": "<span style=\"font-weight:700\"></span><span style=\"color:rgb(217,119,6);font-weight:700\">[Ask&nbsp;When&nbsp;Needed]</span>&nbsp;<span style=\"font-weight:700\"></span><span style=\"color:rgb(21,101,192);font-weight:700\">[plan]</span>&nbsp;<span style=\"font-weight:700\"></span><span style=\"color:rgb(21,101,192);font-weight:700\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(14,122,56)\">███████</span><span style=\"background:rgb(198,198,198)\">&nbsp;&nbsp;&nbsp;</span>&nbsp;72%&nbsp;~58m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(14,122,56)\">████</span><span style=\"background:rgb(198,198,198)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:#888888\">(-17.1%)</span>"
  },
  {
    "id": "quota-crit@yolo",
    "group": "配额水位",
    "label": "5h 预计提前 ~74 分钟 · 深红",
    "note": "时间已过 70%（210/300 分钟）、用量 93%，外推提前约 74 分钟见底（≥30 分钟深红）；速度槽为落定 gen 时长（正常亮度驻留）",
    "html": "<span style=\"color:rgb(250,179,135)\">[yolo]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;5m32s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "compacted@yolo",
    "group": "速度槽位",
    "label": "压缩完成 · compacted 8s",
    "note": "正常亮度驻留在 `·` 后，直到下一条 prompt 的 gen 计时取代",
    "html": "<span style=\"color:rgb(250,179,135)\">[yolo]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;compacted&nbsp;8s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "tower@yolo",
    "group": "权限与模式徽标",
    "label": "[tower] 多智能体编排",
    "note": "青色徽标，与 [swarm] 同槽位；wire tower_mode.enter/exit 驱动（v0.8.4），速度槽不做舰队聚合时维持原样",
    "html": "<span style=\"color:rgb(250,179,135)\">[yolo]</span>&nbsp;<span style=\"color:rgb(148,226,213)\">[tower]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;TTFT&nbsp;10.2s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "gen@yolo",
    "group": "速度槽位",
    "label": "生成中 · gen 45s",
    "note": "回合进行时的实时计时（tps · gen 同槽）；本行顺路展示脏工作区标记 git:(main*)",
    "html": "<span style=\"color:rgb(250,179,135)\">[Ask&nbsp;When&nbsp;Needed]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main*)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;45s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;47%&nbsp;~2h30m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "swarm@auto",
    "group": "权限与模式徽标",
    "label": "[swarm] 子智能体聚合",
    "note": "青色徽标；速度段聚合为 总t/s (N agents @均值)",
    "html": "<span style=\"color:rgb(243,139,168)\">[Never&nbsp;Ask]</span>&nbsp;<span style=\"color:rgb(148,226,213)\">[swarm]</span>&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;156&nbsp;t/s&nbsp;(3&nbsp;agents&nbsp;@52)&nbsp;·&nbsp;<span style=\"color:rgb(147,153,178)\">gen&nbsp;--s</span>&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(249,226,175)\">████████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;</span>&nbsp;82%&nbsp;~58m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  },
  {
    "id": "goal-active@auto",
    "group": "权限与模式徽标",
    "label": "[goal] 目标进行中",
    "note": "goal 一词蓝色；轮次预算 3/10 turns（已用/上限）；回合进行中速度槽 `·` 后显示 gen 计时（分钟格式）",
    "html": "<span style=\"color:rgb(243,139,168)\">[auto]</span>&nbsp;[<span style=\"color:rgb(137,180,250)\">goal</span>&nbsp;3/10&nbsp;turns]&nbsp;<span style=\"color:rgb(137,180,250)\">K3.1&nbsp;Pro</span>&nbsp;max&nbsp;│&nbsp;kimi-code-hud&nbsp;git:(main)&nbsp;│&nbsp;⚡️&nbsp;52&nbsp;t/s&nbsp;·&nbsp;gen&nbsp;1m15s&nbsp;│&nbsp;Cache&nbsp;98%&nbsp;│&nbsp;5h&nbsp;<span style=\"color:rgb(220,38,38)\">█████████</span><span style=\"background:rgb(69,71,90)\">&nbsp;</span>&nbsp;98%&nbsp;~45m&nbsp;·&nbsp;mo&nbsp;<span style=\"color:rgb(166,227,161)\">████</span><span style=\"background:rgb(69,71,90)\">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>&nbsp;41.0%&nbsp;<span style=\"color:rgb(147,153,178)\">(-17.1%)</span>"
  }
];
