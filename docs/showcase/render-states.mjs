#!/usr/bin/env node
/**
 * HUD 状态墙生成器
 * ────────────────
 * 把一组定义好的 HUD 状态（payload/metrics/quota/layout/theme）直接喂给真实的
 * src/render.mjs renderHud()，ANSI 转 HTML 后写入 docs/showcase/hud-states.js。
 * states-gallery.html 与 startup-page.html（轮播）都从这个文件取 HUD 行，
 * 因此 HUD 样式更新后只需重跑一次本脚本即可同步，永不漂移：
 *
 *   node docs/showcase/render-states.mjs
 *
 * 新增/调整状态：改下方 STATES 数组（每个状态一个 ctx，字段见 renderHud 的 JSDoc）。
 * 输出末尾会打印每行可见宽度；normal 超过 200 字符会自动降级为
 * compact，并让脚本以非零退出码报警。
 */
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderHud } from '../../src/render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/* --out <path> 把产物写到指定位置（新鲜度门禁用它生成到临时目录做逐字节比对），
 * 缺省写回本目录的 hud-states.js（受跟踪，重跑后需一并提交）。 */
const outFlag = process.argv.indexOf('--out');
const OUT = outFlag === -1 ? join(HERE, 'hud-states.js') : resolve(process.argv[outFlag + 1]);

/** 固定时钟，保证每次生成的文案（~2h30m、gen 45s 等）完全一致。 */
const NOW = Date.parse('2026-08-01T09:30:00.000Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms) => new Date(ms).toISOString();

/* ── 基础数据：各状态在此之上做最小覆盖 ── */

const basePayload = {
  model: 'K3.1 Pro',
  cwd: '/workspace/kimi-code-hud',
  gitBranch: 'main',
  contextTokens: 31457, // 3% of 1M
  maxContextTokens: 1048576,
  version: '0.5.0',
  permissionMode: 'manual',
};

const baseMetrics = {
  tps: 52,
  ttftMs: 10200,
  thinkingLevel: 'max',
  cache: { hitRate: 0.98, readTokens: 25088, inputTokens: 25600 },
};

const baseQuota = {
  // v0.8.3 起渲染端执行新鲜度契约：fetchedAt 缺失/非法按 EXPIRED 处理、整段
  // 隐藏（src/quota.mjs quotaAge）。fixture 必须带新鲜时间戳，否则状态墙所有
  // 行静默丢失配额段（v0.8.3–v0.8.4 的 README 图正是这样丢的）。
  fetchedAt: NOW - 30_000,
  windows: [{ label: '5h', used: 47, limit: 100, resetAt: iso(NOW + 2 * HOUR + 30 * MIN) }],
  weekly: { used: 41, limit: 100, resetAt: iso(NOW + 2 * DAY + 12 * HOUR) },
  monthly: { total: { used: 41, limit: 100, resetAt: iso(NOW + 13 * DAY) } },
};

const ctx = (over = {}) => ({
  payload: { ...basePayload, ...(over.payload || {}) },
  metrics: over.metrics === null ? null : { ...baseMetrics, ...(over.metrics || {}) },
  quota: over.quota === null ? null : { ...baseQuota, ...(over.quota || {}) },
  gitDirty: over.gitDirty ?? false,
  layout: over.layout || 'normal',
  theme: over.theme || 'dark',
  color: true,
  now: NOW,
});

/* ── 状态清单：每行展示一个（或一组顺路的）维度，组内不重复 ── */

const STATES = [
  {
    id: 'startup',
    group: '基线',
    label: '启动页复刻行（states-gallery 的 line 1）',
    note: '首轮预热（不足 3 个有效样本）：provisional TPS 暗显 + TTFT；未确认 effort high 暗显；配额 47% / 41%',
    ctx: ctx({ metrics: { tps: 52, tpsStale: true, thinkingLevel: 'high', thinkingProvisional: true, cache: { hitRate: 0.98 } } }),
  },

  /* 权限与模式徽标 */
  {
    id: 'auto',
    group: '权限与模式徽标',
    label: '[Never Ask] 自动审批',
    note: '粉红徽标，permissionMode = auto',
    ctx: ctx({ payload: { permissionMode: 'auto' } }),
  },
  {
    id: 'yolo',
    group: '权限与模式徽标',
    label: '[Ask When Needed] 跳过全部确认',
    note: '桃色徽标，permissionMode = yolo',
    ctx: ctx({ payload: { permissionMode: 'yolo' } }),
  },
  {
    id: 'plan',
    group: '权限与模式徽标',
    label: '[plan] 计划模式',
    note: '蓝色徽标，可与权限徽标叠加',
    ctx: ctx({ payload: { planMode: true } }),
  },
  {
    id: 'swarm',
    group: '权限与模式徽标',
    label: '[swarm] 子智能体聚合',
    note: '青色徽标；速度段聚合为 总t/s (N agents @均值)',
    ctx: ctx({ metrics: { swarmMode: true, tps: 52, tpsTotal: 156, tpsAgents: 3, activeAgents: 3, ttftMs: undefined } }),
  },
  {
    id: 'tower',
    group: '权限与模式徽标',
    label: '[tower] 多智能体编排',
    note: '青色徽标，与 [swarm] 同槽位；wire tower_mode.enter/exit 驱动（v0.8.4），速度槽不做舰队聚合时维持原样',
    ctx: ctx({ metrics: { towerMode: true } }),
  },
  {
    id: 'goal-active',
    group: '权限与模式徽标',
    label: '[goal] 目标进行中',
    note: 'goal 一词蓝色；轮次预算 3/10 turns（已用/上限）；回合进行中速度槽 `·` 后显示 gen 计时（分钟格式）',
    ctx: ctx({
      metrics: {
        goal: { status: 'active', turnsUsed: 3, turnBudget: 10 },
        turnStartedAt: NOW - 75_000,
      },
    }),
  },
  {
    id: 'goal-blocked',
    group: '权限与模式徽标',
    label: '[goal] 目标受阻',
    note: 'goal 一词桃色；无预算时显示累计轮次',
    ctx: ctx({
      metrics: {
        goal: { status: 'blocked', turnsUsed: 7 },
      },
    }),
  },
  {
    id: 'goal-paused',
    group: '权限与模式徽标',
    label: '[goal] 目标暂停',
    note: '整串暗灰；单数轮次显示 1 turn',
    ctx: ctx({
      metrics: {
        goal: { status: 'paused', turnsUsed: 1 },
      },
    }),
  },

  /* 速度槽位（互斥状态机：gen > compacting > compacted > TTFT） */
  {
    id: 'slot-placeholder',
    group: '速度槽位',
    label: '会话未开始 · 双占位显示',
    note: '无数据时速度槽内显示暗灰 ⚡ -- t/s · gen --s（不锁槽宽），Cache 恒 9 字符暗灰 Cache --% 占位',
    ctx: ctx({ metrics: null }),
  },
  {
    id: 'gen',
    group: '速度槽位',
    label: '生成中 · gen 45s',
    note: '回合进行时的实时计时（tps · gen 同槽）；本行顺路展示脏工作区标记 git:(main*)',
    ctx: ctx({ metrics: { turnStartedAt: NOW - 45_000 }, gitDirty: true }),
  },
  {
    id: 'gen-cold',
    group: '速度槽位',
    label: '回合刚启动 · 尚无 tps',
    note: '尚未有 tps 时前半保持暗灰 ⚡ -- t/s 占位，`·` 后照常走 gen 计时；模型无 thinking 等级时只显示模型名',
    ctx: ctx({ metrics: { tps: undefined, ttftMs: undefined, thinkingLevel: undefined, turnStartedAt: NOW - 8_000 } }),
  },
  {
    id: 'stale',
    group: '速度槽位',
    label: '数据过期 · 整段变灰',
    note: 'tps/TTFT 是上一回合的遗留值，变灰提示已过期',
    ctx: ctx({ metrics: { tpsStale: true } }),
  },
  {
    id: 'compacting',
    group: '速度槽位',
    label: '压缩中 · compacting 12s',
    note: '手动 /compact 占用速度槽 `·` 后计时位，实时计时（v0.5.0）',
    ctx: ctx({ metrics: { ttftMs: undefined, compactingSince: NOW - 12_000 } }),
  },
  {
    id: 'compacted',
    group: '速度槽位',
    label: '压缩完成 · compacted 8s',
    note: '正常亮度驻留在 `·` 后，直到下一条 prompt 的 gen 计时取代',
    ctx: ctx({ metrics: { ttftMs: undefined, compactionMs: 8_000 } }),
  },

  /* 配额水位（5h/mo 柱体按预计提前耗尽分色：mo 按天、5h 按分钟；7d 兜底与其他窗口按绝对用量 <60% 绿 / <85% 黄 / ≥85% 红） */
  {
    id: 'mo-pace-ok',
    group: '配额水位',
    label: 'mo 预计不提前耗尽 · 绿条',
    note: '预计提前 ≤0 天（能撑到重置）为绿；此例提前 -5 天（时间进度 58.1%、用量 50.0%）',
    ctx: ctx({ payload: { model: 'K3.1 Pro', cwd: '', gitBranch: null }, quota: { windows: [], monthly: { total: { usedRatio: 18 / 36, resetAt: iso(NOW + 13 * DAY) } } } }),
  },
  {
    id: 'mo-pace-warn',
    group: '配额水位',
    label: 'mo 预计提前 <1 天耗尽 · 黄条',
    note: 'mo 柱体按本周期平均烧速外推的预计提前耗尽天数着色（此例约提前 0.5 天），差值后缀统一暗灰',
    ctx: ctx({ payload: { model: 'K3.1 Pro', cwd: '', gitBranch: null }, quota: { windows: [], monthly: { total: { usedRatio: 18 / 30.5, resetAt: iso(NOW + 13 * DAY) } } } }),
  },
  {
    id: 'mo-pace-light',
    group: '配额水位',
    label: 'mo 提前 1~2 天耗尽 · 淡红',
    note: '预计提前 1~2 天耗尽为淡红（此例约提前 1.5 天）',
    ctx: ctx({ payload: { model: 'K3.1 Pro', cwd: '', gitBranch: null }, quota: { windows: [], monthly: { total: { usedRatio: 18 / 29.5, resetAt: iso(NOW + 13 * DAY) } } } }),
  },
  {
    id: 'mo-pace-mid',
    group: '配额水位',
    label: 'mo 提前 2~3 天耗尽 · 中红',
    note: '预计提前 2~3 天耗尽为中红（此例约提前 2.5 天）',
    ctx: ctx({ payload: { model: 'K3.1 Pro', cwd: '', gitBranch: null }, quota: { windows: [], monthly: { total: { usedRatio: 18 / 28.5, resetAt: iso(NOW + 13 * DAY) } } } }),
  },
  {
    id: 'mo-pace-deep',
    group: '配额水位',
    label: 'mo 提前 ≥3 天耗尽 · 深红',
    note: '预计提前 3 天及以上耗尽为深红（此例约提前 4 天）',
    ctx: ctx({ payload: { model: 'K3.1 Pro', cwd: '', gitBranch: null }, quota: { windows: [], monthly: { total: { usedRatio: 18 / 27, resetAt: iso(NOW + 13 * DAY) } } } }),
  },
  {
    id: 'quota-warn',
    group: '配额水位',
    label: '5h 用量 72% 落后时间 · 绿条',
    note: '时间已过约 80.7%、用量 72%，预计能撑到重置（提前 ≤0 分钟绿）；柱体不再按绝对用量变黄',
    ctx: ctx({ quota: { windows: [{ label: '5h', used: 72, limit: 100, resetAt: iso(NOW + 58 * MIN) }] } }),
  },
  {
    id: 'quota-5h-pace-warn',
    group: '配额水位',
    label: '5h 预计提前 <10 分钟 · 琥珀黄',
    note: '5h 按提前耗尽分钟数分档（≤0 绿 / <10 分钟黄 / <20 淡红 / <30 中红 / ≥30 深红）；此例约提前 4.6 分钟',
    ctx: ctx({ quota: { windows: [{ label: '5h', used: 65, limit: 100, resetAt: iso(NOW + 108 * MIN) }] } }),
  },
  {
    id: 'quota-crit',
    group: '配额水位',
    label: '5h 预计提前 ~74 分钟 · 深红',
    note: '时间已过 70%（210/300 分钟）、用量 93%，外推提前约 74 分钟见底（≥30 分钟深红）；速度槽为落定 gen 时长（正常亮度驻留）',
    ctx: ctx({
      metrics: { genSettledMs: 332_000, genSettledAt: NOW - 3 * MIN },
      quota: { windows: [{ label: '5h', used: 93, limit: 100, resetAt: iso(NOW + 90 * MIN) }] },
    }),
  },
  {
    id: 'quota-reset',
    group: '配额水位',
    label: '配额窗口已过期 · ~reset',
    note: 'resetAt 已过当前时间，倒计时显示 ~reset',
    ctx: ctx({ quota: { windows: [{ label: '5h', used: 3, limit: 100, resetAt: iso(NOW - MIN) }] } }),
  },

  /* 布局与主题 */
  {
    id: 'layout-normal',
    group: '布局与主题',
    label: 'normal 布局（默认）',
    note: '对比基线：去掉 Context 条、Cache token 明细与版本号；thinking 无等级时只显示 thinking',
    ctx: ctx({ metrics: { thinkingLevel: 'on' } }),
  },
  {
    id: 'layout-compact',
    group: '布局与主题',
    label: 'compact 布局 · 窄终端兜底',
    note: '行宽超 200 字符自动降级至此：5h/mo 配额保留但无柱体、Cache 无明细、模型只带等级词、项目段只剩 git 分支',
    ctx: ctx({ layout: 'compact' }),
  },
  {
    id: 'light-theme',
    group: '布局与主题',
    label: 'light 主题',
    note: '浅色终端整套配色切换：徽标加粗，琥珀 yolo / 蓝 plan / 黄条',
    ctx: ctx({
      theme: 'light',
      payload: { permissionMode: 'yolo', planMode: true },
      quota: { windows: [{ label: '5h', used: 72, limit: 100, resetAt: iso(NOW + 58 * MIN) }] },
    }),
  },
];

/* ── ANSI → HTML：本页即“终端”，ANSI 槽位映射到页面同款 Catppuccin 色 ── */

const ANSI_COLORS = {
  31: '#f38ba8', // red
  32: '#a6e3a1', // green
  33: '#f9e2af', // yellow
  90: '#888888', // bright black / muted
  91: '#ff7a85', // bright red
  93: '#ffe3ae', // bright yellow
};

/* 浏览器会把连续空格折叠成一个：额度柱体的空槽是「背景色 + 6 个空格」，
 * 不转 &nbsp; 柱体就被压缩（10 格只剩 5 格宽），这里把所有空格固化 */
const escapeHtml = (s) => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/ /g, '&nbsp;');

function ansiToHtml(line) {
  let out = '';
  let color = null;
  let bg = null;
  let bold = false;
  let open = false;
  const closeSpan = () => {
    if (open) { out += '</span>'; open = false; }
  };
  const openSpan = () => {
    const style = [color ? `color:${color}` : '', bg ? `background:${bg}` : '', bold ? 'font-weight:700' : '']
      .filter(Boolean).join(';');
    if (style) { out += `<span style="${style}">`; open = true; }
  };
  for (const part of line.split(/(\x1b\[[0-9;]*m)/)) {
    const m = part.match(/^\x1b\[([0-9;]*)m$/);
    if (!m) { out += escapeHtml(part); continue; }
    closeSpan();
    const codes = (m[1] === '' ? '0' : m[1]).split(';');
    if (codes[0] === '38' && codes[1] === '2' && codes.length === 5) {
      color = `rgb(${codes[2]},${codes[3]},${codes[4]})`;
    } else if (codes[0] === '48' && codes[1] === '2' && codes.length === 5) {
      bg = `rgb(${codes[2]},${codes[3]},${codes[4]})`;
    } else if (codes[0] === '48' && codes[1] === '5' && codes.length === 3) {
      // 256 色灰阶轨道（232–255 梯度：8 + 10·(n−232)），即额度柱体的空槽
      const n = Number.parseInt(codes[2], 10);
      const g = 8 + (n - 232) * 10;
      bg = `rgb(${g},${g},${g})`;
    } else {
      for (const c of codes) {
        if (c === '0') { color = null; bg = null; bold = false; }
        else if (c === '1') bold = true;
        else if (ANSI_COLORS[c]) color = ANSI_COLORS[c];
      }
    }
    openSpan();
  }
  closeSpan();
  return out;
}

// eslint-disable-next-line no-control-regex
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');


/* 终端把 ⚡ 渲染成彩色 emoji 图标，浏览器对裸 U+26A1 用文本呈现（字符样）；
 * 补 VS16（U+FE0F）强制 emoji 呈现，与 CLI 中 HUD 的彩色闪电图标一致 */
const emojiIcon = (html) => html.replace(/⚡/g, '⚡\uFE0F');

/* ── 生成 ── */

const toRow = ({ id, group, label, note, ctx: stateCtx }) => {
  const [line] = renderHud(stateCtx);
  const width = stripAnsi(line).length;
  const compactLine = stateCtx.layout === 'normal'
    ? renderHud({ ...stateCtx, layout: 'compact' })[0]
    : null;
  const downgraded = compactLine !== null && line === compactLine;
  return { id, group, label, note, width, downgraded, html: emojiIcon(ansiToHtml(line)) };
};

const rows = STATES.map(toRow);

/* states-gallery 状态示例堆叠专用徽标变体：共 6 行——yolo / auto 组各有一行
 * 用新官方称呼（[Ask When Needed] / [Never Ask]），其余四行经 permissionNames:
 * 'short' 覆盖保留旧短徽标（[yolo] / [auto]），两种措辞同图对照。配额条颜色
 * 与行序同步递进（5h 柱体按预计提前耗尽分钟数着色）：yolo 组四行全部绿条，
 * auto 组两行顺次琥珀黄条（5h 82% · 提前约 5.5 分钟）、深红条（5h 98% · 提前约 40 分钟）。
 * 以 原id@模式 为 id 追加生成，startup-page 轮播引用的原始状态不受影响；
 * 条目可写成 { id, ctx } 在徽标之外做额外覆盖 */
const GALLERY_BADGES = {
  yolo: [
    // 短徽标行：冻结 gen 总时长 5m32s；额度覆盖回绿条（5h 47%，时间进度 50%）
    { id: 'quota-crit', ctx: { permissionNames: 'short', quota: { windows: [{ label: '5h', used: 47, limit: 100, resetAt: iso(NOW + 2 * HOUR + 30 * MIN) }] } } },
    // 短徽标行：compacted 8s（与上行同宽，前两段边界完全对齐）
    { id: 'compacted', ctx: { permissionNames: 'short' } },
    // 短徽标行 + [tower] 徽标：徽标槽亮出 tower，速度槽维持单人 TTFT
    { id: 'tower', ctx: { permissionNames: 'short' } },
    // 官方称呼行：gen 45s + 脏工作区，yolo 组收尾
    'gen',
  ],
  auto: [
    // 官方称呼行：[swarm] 徽标 + 舰队总速；顺路展示琥珀黄条（5h 82%，预计提前约 5.5 分钟）
    { id: 'swarm', ctx: { quota: { windows: [{ label: '5h', used: 82, limit: 100, resetAt: iso(NOW + 58 * MIN + 30 * 1000) }] } } },
    // 短徽标行：[goal] 长徽标 + 全图深红条（5h 98%，预计提前约 40 分钟）收尾
    { id: 'goal-active', ctx: { permissionNames: 'short', quota: { windows: [{ label: '5h', used: 98, limit: 100, resetAt: iso(NOW + 45 * MIN + 30 * 1000) }] } } },
  ],
};
for (const [mode, items] of Object.entries(GALLERY_BADGES)) {
  for (const item of items) {
    const { id: baseId, ctx: extra = {} } = typeof item === 'string' ? { id: item } : item;
    const base = STATES.find((s) => s.id === baseId);
    rows.push(toRow({
      ...base,
      id: `${baseId}@${mode}`,
      ctx: {
        ...base.ctx,
        ...extra,
        payload: { ...base.ctx.payload, ...(extra.payload || {}), permissionMode: mode },
        quota: extra.quota ? { ...base.ctx.quota, ...extra.quota } : base.ctx.quota,
      },
    }));
  }
}

const banner = `/* 由 docs/showcase/render-states.mjs 生成 —— 请勿手改。
 * HUD 样式或状态变更后运行：node docs/showcase/render-states.mjs */`;
const body = `window.HUD_STATES = ${JSON.stringify(rows.map(({ width, downgraded, ...r }) => r), null, 2)};\n`;
writeFileSync(OUT, `${banner}\n${body}`);

console.log(`已生成 ${OUT}`);
let bad = 0;
for (const r of rows) {
  const flag = r.downgraded ? '  ⚠ normal 布局超 200 字符，已降级为 compact' : '';
  if (r.downgraded) bad += 1;
  console.log(`  ${r.id.padEnd(14)} ${String(r.width).padStart(3)} 字符${flag}`);
}
if (bad) process.exitCode = 1;
