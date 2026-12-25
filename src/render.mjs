import path from 'node:path';

import { formatGoalBadge } from './goal.mjs';
import { QUOTA_AGE, quotaAge } from './quota.mjs';

const ESC = '\x1b[';
const RESET = `${ESC}0m`;

/** 24-bit truecolor foreground. */
function rgb(r, g, b) {
  return `${ESC}38;2;${r};${g};${b}m`;
}

/** 24-bit truecolor background. */
function bgRgb(r, g, b) {
  return `${ESC}48;2;${r};${g};${b}m`;
}

const ANSI = {
  muted: `${ESC}90m`, // bright black / gray — light inferred/provisional values
};

// Catppuccin Mocha, fixed in truecolor so terminal palette remapping cannot
// change the HUD's hues. The track uses a truecolor background for the same
// reason; keeping ░ for empty cells would dither into dots in common fonts.
const DARK = {
  warning: rgb(250, 179, 135), // #FAB387 — yolo/goal blocked
  primary: rgb(137, 180, 250), // #89B4FA — plan/model/active goal
  accent: rgb(148, 226, 213), //  #94E2D5 — orchestration badges
  dim: rgb(108, 112, 134), //     #6C7086 — manual badge
  brightRed: rgb(243, 139, 168), // #F38BA8 — auto badge
  muted: rgb(147, 153, 178), //   #9399B2 — inferred/provisional values
  barRed: rgb(243, 139, 168), //  #F38BA8
  barYellow: rgb(249, 226, 175), // #F9E2AF
  barGreen: rgb(166, 227, 161), // #A6E3A1
  barRedLight: rgb(255, 208, 214), // #FFD0D6 — pace bar: light red
  barRedMid: rgb(248, 113, 113), //   #F87171 — pace bar: medium red
  barRedDeep: rgb(220, 38, 38), //    #DC2626 — pace bar: deep red
  barTrack: bgRgb(69, 71, 90), //  #45475A
};

// Light theme: badges go bold — short labels need the extra weight on a
// white background. Amber/teal use brighter hues than the host's (its
// #92660A / #00838F read muddy); the bar red/green take the host's calmer
// light error/success instead of the terminal's glaring ANSI red.
const LIGHT = {
  ...ANSI,
  brightRed: `${ESC}1;91m`, //                bold — auto badge
  warning: `${ESC}1m${rgb(217, 119, 6)}`, //  bold #D97706 — yolo/goal blocked
  primary: `${ESC}1m${rgb(21, 101, 192)}`, // bold #1565C0 — plan/model
  accent: `${ESC}1m${rgb(20, 184, 166)}`, //  bold #14B8A6 — orchestration
  dim: rgb(125, 146, 184), //                 #7D92B8 — manual badge (faded
  //                                           primary; stays non-bold — the
  //                                           quiet slot)
  barRed: rgb(185, 28, 28), //                #B91C1C — host light error
  barYellow: rgb(217, 119, 6), //             #D97706 — matches the badge amber
  barGreen: rgb(14, 122, 56), //              #0E7A38 — host light success
  barRedLight: rgb(248, 113, 113), //         #F87171 — pace bar: light red
  barRedMid: rgb(220, 38, 38), //             #DC2626 — pace bar: medium red
  barRedDeep: rgb(153, 27, 27), //            #991B1B — pace bar: deep red
  barTrack: `${ESC}48;5;251m`, //             256-gray empty track
};

const BAR_WIDTH = 10;
const MAX_WIDTH = 200;
const LAYOUT_ORDER = ['normal', 'compact'];

// Permission badge labels. 'official' mirrors the host's 0.40.0+
// permission-mode.ts display table (manual -> Always Ask, yolo -> Ask When
// Needed, auto -> Never Ask) and is the default; 'short' keeps the
// historical compact badges (KIMI_HUD_PERMISSION_NAMES / config.json
// "permissionNames"). Bracket typography stays HUD's own.
const PERMISSION_BADGE_LABELS = {
  official: { manual: '[Always Ask]', yolo: '[Ask When Needed]', auto: '[Never Ask]' },
  short: { manual: '[manual]', yolo: '[yolo]', auto: '[auto]' },
};

function skipCsi(input, start) {
  for (let i = start; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0x40 && code <= 0x7e) return i + 1;
  }
  return input.length;
}

function skipStringControl(input, start, bellTerminates) {
  for (let i = start; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (bellTerminates && code === 0x07) return i + 1;
    if (code === 0x9c) return i + 1;
    if (code === 0x1b && input.charCodeAt(i + 1) === 0x5c) return i + 2;
  }
  return input.length;
}

/**
 * Remove terminal controls from untrusted display text before HUD styling is
 * applied. OSC/DCS-style strings are removed with their payload; CSI/ESC
 * commands and every C0, DEL, and C1 control byte are removed as controls.
 */
function sanitizeTerminalText(value) {
  const input = String(value ?? '');
  let output = '';
  for (let i = 0; i < input.length;) {
    const code = input.charCodeAt(i);
    if (code === 0x1b) {
      const next = input.charCodeAt(i + 1);
      if (next === 0x5b) {
        i = skipCsi(input, i + 2);
      } else if (next === 0x5d) {
        i = skipStringControl(input, i + 2, true);
      } else if (next === 0x50 || next === 0x58 || next === 0x5e || next === 0x5f) {
        i = skipStringControl(input, i + 2, false);
      } else {
        // A two-byte ESC command, or an incomplete trailing ESC.
        i += next >= 0x20 && next <= 0x7e ? 2 : 1;
      }
      continue;
    }
    if (code === 0x9b) {
      i = skipCsi(input, i + 1);
      continue;
    }
    if (code === 0x9d) {
      i = skipStringControl(input, i + 1, true);
      continue;
    }
    if (code === 0x90 || code === 0x98 || code === 0x9e || code === 0x9f) {
      i = skipStringControl(input, i + 1, false);
      continue;
    }
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      i += 1;
      continue;
    }
    output += input[i];
    i += 1;
  }
  return output;
}

function colorize(enabled, color, str) {
  return enabled ? `${color}${str}${RESET}` : str;
}

/** Usage-graded bar color: <60% green, <85% yellow, >=85% red. Both themes
 * use fixed truecolor hues for the fill. */
function levelColor(frac, C = DARK) {
  if (frac >= 0.85) return C.barRed;
  if (frac >= 0.6) return C.barYellow;
  return C.barGreen;
}

/** Compact-mode percentage color: same 60/85% thresholds as the bar, but the
 * comfortable green level stays default-colored — a bare percentage only
 * paints when usage is actually worth attention. */
function numberLevelColor(frac, C) {
  if (frac >= 0.85) return C.barRed;
  if (frac >= 0.6) return C.barYellow;
  return null;
}

/**
 * Render a 10-cell progress bar for a 0..1 fraction. Filled cells are solid
 * blocks in the usage-graded color; the empty track is spaces under a dim
 * gray background, so the bar reads as one continuous gauge. (The empty
 * cells used to be ░ light shade, which common fonts — Cascadia Mono among
 * them — draw as sparse halftone dots.) opts.dim is the aged/stale variant:
 * muted fill over the same track, so the gauge keeps its shape when the
 * segment is toned down — before the track went backgrounded, the ░ glyphs
 * carried that shape even uncolored. NO_COLOR output stays plain.
 * @param {number} frac
 * @param {boolean} color
 * @param {object} [C] palette (default DARK)
 * @param {{dim?: boolean, fillColor?: string}} [opts] fillColor overrides the usage-graded fill
 * @returns {string}
 */
export function bar(frac, color, C = DARK, opts = {}) {
  const clamped = Number.isFinite(frac) ? Math.max(0, Math.min(1, frac)) : 0;
  const filled = Math.floor(clamped * BAR_WIDTH);
  const solid = '█'.repeat(filled);
  const track = ' '.repeat(BAR_WIDTH - filled);
  if (!color) return solid + track;
  if (opts.dim) {
    if (track.length === 0) return colorize(color, C.muted, solid);
    const fill = filled > 0 ? `${C.muted}${solid}${RESET}` : '';
    return `${fill}${C.barTrack}${track}${RESET}`;
  }
  const fillColor = opts.fillColor || levelColor(clamped, C);
  if (track.length === 0) return colorize(color, fillColor, solid + track);
  return `${fillColor}${solid}${RESET}${C.barTrack}${track}${RESET}`;
}

/**
 * Format a reset countdown from an ISO timestamp: "~2h18m" / "~3d2h",
 * "~reset" when already past, null when unknown. The marker is plain ASCII:
 * ↻ (U+21BB) is East-Asian Ambiguous width and overlaps the digits in
 * terminals/fonts that draw it wider than one cell.
 * @param {string|null} resetAt
 * @param {number} [now]
 * @returns {string|null}
 */
export function formatCountdown(resetAt, now = Date.now()) {
  if (!resetAt) return null;
  const t = Date.parse(resetAt);
  if (Number.isNaN(t)) return null;
  const diff = t - now;
  if (diff <= 0) return '~reset';
  const mins = Math.floor(diff / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `~${d}d${h}h`;
  if (h > 0) return `~${h}h${m}m`;
  return `~${m}m`;
}

function formatTtft(ms) {
  if (typeof ms !== 'number' || ms < 0) return null;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/** Elapsed wall-clock for the live generation ticker: "45s" / "4m5s" / "1h12m" / "2d3h". */
function formatElapsed(ms) {
  if (typeof ms !== 'number' || ms < 0) return '0s';
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const mins = Math.floor(s / 60);
  // Keep the seconds past the one-minute mark: a bare "4m" changes only once
  // a minute and reads as a static number while the turn is still working.
  if (mins < 60) return `${mins}m${s % 60}s`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h${mins % 60}m`;
  return `${Math.floor(h / 24)}d${h % 24}h`;
}

function quotaFraction(entry) {
  if (!entry || typeof entry !== 'object') return null;
  let fraction;
  if (Object.hasOwn(entry, 'usedRatio')) {
    fraction = entry.usedRatio;
  } else {
    if (!Number.isFinite(entry.used) || !Number.isFinite(entry.limit) || entry.limit <= 0) return null;
    fraction = entry.used / entry.limit;
  }
  return typeof fraction === 'number' && Number.isFinite(fraction)
    && fraction >= 0 && Number.isFinite(fraction * 100) ? fraction : null;
}

function stripAnsi(s) {
  // eslint-disable-next-line no-control-regex
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

function badges(payload, color, swarmOn, towerOn, C, permissionNames = 'official') {
  const out = [];
  // Host renders auto/yolo in warning amber with its own display names;
  // auto stays red/pink here to remain distinct from yolo's warning color.
  // The always-present manual badge renders in gray-blue — quieter than the
  // default foreground, hue-separated from the muted gray reserved for
  // inferred/degraded values.
  const labels = PERMISSION_BADGE_LABELS[permissionNames === 'short' ? 'short' : 'official'];
  if (payload.permissionMode === 'yolo') out.push(colorize(color, C.warning, labels.yolo));
  else if (payload.permissionMode === 'auto') out.push(colorize(color, C.brightRed, labels.auto));
  else out.push(colorize(color, C.dim, labels.manual));
  if (payload.planMode) out.push(colorize(color, C.primary, '[plan]'));
  // Swarm mode comes from the wire journal's swarm_mode.enter/exit lines,
  // folded into metrics (same derivation path as the goal badge); a future
  // payload.swarmMode field also turns it on (accent cyan, same as the
  // built-in footer).
  if (swarmOn || payload.swarmMode) out.push(colorize(color, C.accent, '[swarm]'));
  // Tower is another multi-agent orchestration mode, so it shares the accent
  // slot. Its durable wire rows are authoritative; a future payload field is
  // accepted as the same additive shortcut used for swarm.
  if (towerOn || payload.towerMode) out.push(colorize(color, C.accent, '[tower]'));
  return out;
}

/**
 * Goal badge in the built-in footer's goal slot (`mode → goal → model`):
 * `[goal 7 turns]` (`3/10 turns` with a turn budget). All three states
 * share the same shape and differ only in color: the word "goal" carries
 * the status color — active = primary blue, blocked = warning color —
 * with the brackets and turn count in the default foreground; paused
 * renders the whole badge muted. The status-line payload carries no goal
 * field; the state comes from the wire journal's goal ops. Shown in every
 * layout tier — a live goal is too important to drop.
 */
function goalBadge(goal, color, C) {
  const badge = formatGoalBadge(goal);
  if (!badge) return null;
  const text = sanitizeTerminalText(badge.text);
  if (!color) return text;
  if (badge.status === 'paused') return `${C.muted}${text}${RESET}`;
  const statusColor = badge.status === 'active' ? C.primary : C.warning;
  return `[${statusColor}goal${RESET}${text.slice('[goal'.length)}`;
}

const LAYOUT_LEVEL = { compact: 0, normal: 1 };

function modelSegment({ layout, payload, metrics, color, C }) {
  const level = metrics && typeof metrics.thinkingLevel === 'string'
    ? sanitizeTerminalText(metrics.thinkingLevel)
    : null;
  let segment = colorize(color, C.primary, sanitizeTerminalText(payload.model));
  if (level && level !== 'off') {
    // Effort-capable models show the bare level ("K3 max"); only boolean
    // thinking keeps the " thinking" label (compact: " on"). A level still
    // waiting for wire confirmation renders muted, like provisional TPS.
    const suffix = level === 'on' && layout !== 'compact' ? ' thinking' : ` ${level}`;
    segment += metrics && metrics.thinkingProvisional === true
      ? colorize(color, C.muted, suffix)
      : suffix;
  }
  return segment;
}

function projectSegment({ layout, payload, gitDirty, fallbackGitBranch }) {
  const cwd = typeof payload.cwd === 'string' ? sanitizeTerminalText(payload.cwd) : '';
  const project = layout !== 'compact' && cwd
    ? path.basename(cwd) || cwd
    : null;
  // The payload branch stays authoritative; the runtime-supplied fallback
  // covers a host that has no value yet but whose worktree has one.
  const gitBranch = sanitizeTerminalText(payload.gitBranch)
    || sanitizeTerminalText(fallbackGitBranch);
  if (gitBranch) {
    const git = `git:(${gitBranch}${gitDirty ? '*' : ''})`;
    return project ? `${project} ${git}` : git;
  }
  return project;
}

/**
 * Background-task badges, mirroring the built-in footer's `tasks` slot
 * (`model → tasks → cwd`): `[N task(s) running]` for shell processes and
 * `[N agent(s) running]` for background subagents, primary blue, each hidden
 * at zero. Counts come from the durable task registry (wire journal +
 * sidecar reconcile), never from the throughput head counts.
 */
function taskSegment({ metrics, color, C }) {
  const tasks = metrics?.tasks;
  if (!tasks || typeof tasks !== 'object') return null;
  const bash = Number.isInteger(tasks.bash) && tasks.bash > 0 ? tasks.bash : 0;
  const agents = Number.isInteger(tasks.agents) && tasks.agents > 0 ? tasks.agents : 0;
  if (bash === 0 && agents === 0) return null;
  const badges = [];
  if (bash > 0) badges.push(`[${bash} ${bash === 1 ? 'task' : 'tasks'} running]`);
  if (agents > 0) badges.push(`[${agents} ${agents === 1 ? 'agent' : 'agents'} running]`);
  return colorize(color, C.primary, badges.join(' '));
}

/**
 * Timer precedence after ` · ` in the speed slot: live `gen` > live
 * `compacting` > finished `compacted` > settled `gen` total.
 */
function timerState(metrics, now) {
  const turnStart = metrics && typeof metrics.turnStartedAt === 'number'
    ? metrics.turnStartedAt
    : null;
  const generatedFor =
    turnStart !== null ? formatElapsed(now - turnStart) : null;
  const compacting =
    !generatedFor && metrics && typeof metrics.compactingSince === 'number'
      ? formatElapsed(now - metrics.compactingSince)
      : null;
  const compacted =
    !generatedFor && !compacting && metrics && typeof metrics.compactionMs === 'number'
      ? formatElapsed(metrics.compactionMs)
      : null;
  const genSettled =
    !generatedFor && !compacting && metrics && typeof metrics.genSettledMs === 'number'
      ? formatElapsed(metrics.genSettledMs)
      : null;
  return { generatedFor, compacting, compacted, genSettled };
}

/**
 * Always-rendered speed slot (`<tps> · <gen>` in every layout, unpadded
 * natural text width). Both halves keep their own placeholder and never
 * replace each other: the tps half shows a muted `⚡ -- t/s` until a TPS
 * reading exists (live timers no longer displace it), and the `·` half shows
 * `gen` / `compacting` / `compacted` / settled `gen` (normal color, never dim
 * from idling), then `TTFT` when no timer applies, and a muted `gen --s`
 * placeholder when neither timer nor TTFT is available. Idle last window TPS
 * stays in the normal color; only provisional readings (`tpsStale`) dim.
 */
function speedSegment({ layout, metrics, color, now, C }) {
  const hasTps = Boolean(metrics) && typeof metrics.tps === 'number';
  // Live subagents: every active agent except main. An orchestration run that
  // has wound down to its last worker is still a fleet, so fleet style holds
  // while at least one subagent lives; once only main remains it falls back
  // to solo.
  const liveSubagents =
    metrics && typeof metrics.activeAgents === 'number'
      ? metrics.activeAgents - (metrics.mainActive === true ? 1 : 0)
      : 0;
  const orchestrated = metrics?.swarmMode === true || metrics?.towerMode === true;
  // The parenthetical head count must match the agents actually feeding the
  // total/average: an agent still waiting on its first step counts as active
  // (gen ticker) but has no speed reading yet (tpsAgents).
  const multi =
    hasTps &&
    typeof metrics.tpsAgents === 'number' &&
    (metrics.tpsAgents > 1 || (orchestrated && liveSubagents >= 1 && metrics.tpsAgents >= 1));
  let headText;
  if (hasTps) {
    const average = Math.round(metrics.tps);
    if (layout === 'compact') {
      const count = multi && metrics.mainSpeed === true
        ? `main+${metrics.tpsAgents - 1}`
        : metrics.tpsAgents;
      headText = multi
        ? `⚡ ${Math.round(metrics.tpsTotal)} (${count}@${average})`
        : `⚡ ${average}`;
    } else {
      headText = multi
        ? `⚡ ${Math.round(metrics.tpsTotal)} t/s (${fleetLabel(metrics.tpsAgents, metrics.mainSpeed)} @${average})`
        : `⚡ ${average} t/s`;
    }
  } else {
    headText = '⚡ -- t/s';
  }
  const paintTps = (text) => (
    !hasTps || metrics.tpsStale === true ? colorize(color, C.muted, text) : text
  );
  const { generatedFor, compacting, compacted, genSettled } = timerState(metrics, now);
  if (generatedFor) {
    const agents = !hasTps &&
      (metrics.activeAgents > 1 || (orchestrated && liveSubagents >= 1))
      ? ` (${fleetLabel(metrics.activeAgents, metrics.mainActive)})`
      : '';
    return `${paintTps(headText)} · gen ${generatedFor}${agents}`;
  }
  if (compacting) return `${paintTps(headText)} · compacting ${compacting}`;
  if (compacted) return `${paintTps(headText)} · compacted ${compacted}`;
  if (genSettled) return `${paintTps(headText)} · gen ${genSettled}`;
  const ttft = metrics ? formatTtft(metrics.ttftMs) : null;
  if (ttft) {
    return hasTps
      ? paintTps(`${headText} · TTFT ${ttft}`)
      : `${paintTps(headText)} · TTFT ${ttft}`;
  }
  return `${paintTps(headText)} · ${colorize(color, C.muted, 'gen --s')}`;
}

/**
 * Fleet head-count label. The main agent is named explicitly whenever it is
 * part of the figure, so "main+4 agents" can't be misread as a pure subagent
 * count while orchestration (swarm or tower) is running — or while a main
 * blocked in a single Agent tool call (non-orchestrated turn still open) is
 * still counted. A lone member is singular ("1 agent").
 * @param {number} count agents feeding the figure
 * @param {boolean} [includesMain]
 * @returns {string}
 */
function fleetLabel(count, includesMain) {
  if (includesMain === true) return `main+${count - 1} agents`;
  return `${count} ${count === 1 ? 'agent' : 'agents'}`;
}

/**
 * Fixed-width 9-char cache slot: the placeholder `Cache --%`, two-column
 * right-aligned percentages (`Cache  5%`) and two-digit values (`Cache 90%`)
 * all measure 9 visible characters, so the segment never inserts, drops or
 * changes width once rendered. Placeholder is muted to read as "no data yet".
 */
function cacheSegment({ metrics, color, C }) {
  const cache = metrics?.cache;
  if (
    !cache ||
    typeof cache.hitRate !== 'number' ||
    !Number.isFinite(cache.hitRate) ||
    cache.hitRate < 0 ||
    cache.hitRate > 1
  ) {
    return colorize(color, C.muted, 'Cache --%');
  }
  const pct = String(Math.min(99, Math.round(cache.hitRate * 100))).padStart(2, ' ');
  const text = `Cache ${pct}%`;
  return cache.stale === true ? colorize(color, C.muted, text) : text;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const FIVE_HOUR_MS = 5 * 60 * MINUTE_MS;

/** Early-exhaustion bar palette shared by `mo` and `5h` (thresholds in the caller's unit). */
function paceLevelColor(early, thresholds, C) {
  return early <= 0
    ? C.barGreen
    : early < thresholds[0] ? C.barYellow : early < thresholds[1] ? C.barRedLight : early < thresholds[2] ? C.barRedMid : C.barRedDeep;
}

/**
 * 5h bar pace color: same linear burn-rate extrapolation as `mo` on a fixed
 * 5-hour cycle (`start = resetAt - 5h`), graded by estimated minutes of early
 * exhaustion. Thresholds 10/20/30 minutes are exactly 1/30, 2/30 and 3/30 of a
 * 5-hour cycle — the same cycle fractions as 1/2/3 days on a 30-day month.
 * Returns null when resetAt is missing, invalid or past so the bar falls back
 * to absolute usage-level color. Countdown and percentage text are unchanged.
 */
function fiveHourPaceLevel(entry, fraction, now, C) {
  if (!entry || typeof entry.resetAt !== 'string') return null;
  const endMs = Date.parse(entry.resetAt);
  if (!Number.isFinite(endMs) || endMs <= now) return null;
  const startMs = endMs - FIVE_HOUR_MS;
  const elapsedMs = Math.max(0, Math.min(FIVE_HOUR_MS, now - startMs));
  const earlyMinutes = fraction > 0 && elapsedMs > 0
    ? (FIVE_HOUR_MS - elapsedMs / fraction) / MINUTE_MS
    : 0;
  if (!Number.isFinite(earlyMinutes)) return null;
  return paceLevelColor(earlyMinutes, [10, 20, 30], C);
}

/**
 * Monthly pacing info for the bar color and `(±N.N%)` suffix. Cycle length
 * comes from subtracting one calendar month from resetAt (day clamped to the
 * target month's last day), not a fixed 30-day guess. The suffix text is
 * used% minus elapsed-time%; the bar color grades by estimated days of early
 * exhaustion at the cycle's average burn rate (runOut = elapsed / usedRatio):
 * <=0d green (lasts to reset), <1d yellow, <2d light red, <3d medium red,
 * >=3d deep red. Returns null when resetAt is missing, invalid or already past
 * so the caller falls back to the plain countdown and usage-level bar color.
 */
function monthlyPace(entry, fraction, now, C) {
  if (!entry || typeof entry.resetAt !== 'string') return null;
  const endMs = Date.parse(entry.resetAt);
  if (!Number.isFinite(endMs) || endMs <= now) return null;
  const end = new Date(endMs);
  const monthIndex = end.getUTCMonth() - 1;
  const year = end.getUTCFullYear() + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const startMs = Date.UTC(
    year,
    month,
    Math.min(end.getUTCDate(), lastDay),
    end.getUTCHours(),
    end.getUTCMinutes(),
    end.getUTCSeconds(),
    end.getUTCMilliseconds(),
  );
  const durationMs = endMs - startMs;
  if (durationMs <= 0) return null;
  const elapsedMs = Math.max(0, Math.min(durationMs, now - startMs));
  const elapsed = elapsedMs / durationMs;
  const rounded = Math.round((fraction - elapsed) * 1000) / 10;
  const delta = rounded === 0 ? 0 : rounded;
  const text = `(${delta > 0 ? '+' : ''}${delta.toFixed(1)}%)`;
  const daysEarly = fraction > 0 && elapsedMs > 0
    ? durationMs / DAY_MS - elapsedMs / fraction / DAY_MS
    : 0;
  if (!Number.isFinite(daysEarly)) return null;
  const level = paceLevelColor(daysEarly, [1, 2, 3], C);
  return { text, level };
}

/**
 * One ratio window as `5h ▓▓░░ 31% ~2h18m` (or `mo ▓▓░░ 31.0% (-4.0%)` for monthly
 * windows with a computable cycle): the gauge bar (dropped in compact layout),
 * the used percentage (one decimal place on mo), and the reset countdown or
 * monthly pace delta. `mo` and `5h` bars are colored by estimated early
 * exhaustion (days for mo, minutes for 5h); other bars use absolute usage.
 * The monthly delta suffix uses muted gray and percentages keep their
 * standard colors. Stale windows dim as a whole. Shared by the managed-quota
 * segment and provider usage windows so every ratio window renders
 * identically regardless of its source.
 */
function formatUsageWindow({ label, entry, stale, layout, color, useLevelColor, now, C }) {
  const fraction = quotaFraction(entry);
  if (fraction === null) return null;
  const isMonthly = label === 'mo' || label === 'mo code';
  const pct = isMonthly
    ? `${fraction < 1 ? Math.min(99.9, Math.round(fraction * 1000) / 10).toFixed(1) : (fraction * 100).toFixed(1)}%`
    : `${fraction < 1 ? Math.min(99, Math.round(fraction * 100)) : Math.round(fraction * 100)}%`;
  const pace = isMonthly ? monthlyPace(entry, fraction, now, C) : null;
  const countdown = pace ? null : formatCountdown(entry.resetAt, now);
  const plainSuffix = pace ? ` ${pace.text}` : countdown ? ` ${countdown}` : '';
  const suffix = pace && useLevelColor ? ` ${colorize(color, C.muted, pace.text)}` : plainSuffix;
  const dim = (text) => colorize(color, C.muted, text);
  if (layout === 'compact') {
    const level = numberLevelColor(fraction, C);
    const text = `${label} ${level && useLevelColor ? colorize(color, level, pct) : pct}${suffix}`;
    return stale ? dim(text) : text;
  }
  if (stale) {
    // The dim gauge is self-styled, so its resets cut a whole-segment wrap
    // short — label and trailing figures dim around it instead.
    return `${dim(`${label} `)}${bar(fraction, color, C, { dim: true })}${dim(` ${pct}${suffix}`)}`;
  }
  const barLevel = pace ? pace.level : label === '5h' ? fiveHourPaceLevel(entry, fraction, now, C) : null;
  const barOpts = barLevel ? { fillColor: barLevel } : {};
  return `${label} ${bar(fraction, useLevelColor, C, barOpts)} ${pct}${suffix}`;
}

function quotaSegment({ layout, quota, color, now, C }) {
  if (!quota) return null;
  // The age contract lives in quota.mjs so rendering and the refresh
  // scheduler share one boundary: fresh figures render normally, stale ones
  // stay visible but dimmed, and anything past the maximum stale age (or
  // stamped impossibly far in the future) is dropped — seven-day-old numbers
  // must never be presented the same as fresh ones. The stale state itself
  // tiers: within QUOTA_STALE_MARK_MS ("aging" — the first hour, which is
  // also the background refresh cadence, so returning after a few minutes
  // lands here) the dim alone signals age because window figures that young
  // are almost certainly still valid; past it the literal `[stale]` marker
  // joins the dim for figures old enough to be genuinely doubted.
  const age = quotaAge(quota, now);
  if (age.state === QUOTA_AGE.EXPIRED) return null;
  const stale = age.state === QUOTA_AGE.STALE;
  const markStale = stale && age.markStale === true;
  // Usage-level colors (bar / percentage) only apply to fresh figures; an
  // aging or stale segment is toned down as a whole so it reads as old, not
  // current.
  const useLevelColor = color && !stale;
  const dim = (text) => colorize(color, C.muted, text);
  const parts = [];
  const formatWindow = (label, entry) =>
    formatUsageWindow({ label, entry, stale, layout, color, useLevelColor, now, C });
  for (const window of Array.isArray(quota.windows) ? quota.windows : []) {
    const text = formatWindow(sanitizeTerminalText(window?.label), window);
    if (text) parts.push(text);
  }
  const weekly = formatWindow('7d', quota.weekly);
  const total = quotaFraction(quota.monthly?.total) !== null ? formatWindow('mo', quota.monthly.total) : null;
  const code = total === null && quotaFraction(quota.monthly?.code) !== null
    ? formatWindow('mo code', quota.monthly.code)
    : null;
  const monthly = total || code;
  // Upstream retired weekly (7d) limits in favor of 5h + monthly; show weekly
  // only as a fallback when a response carries no monthly window.
  if (monthly) parts.push(monthly);
  else if (weekly) parts.push(weekly);
  if (parts.length === 0) return null;
  const text = parts.join(stale ? dim(' · ') : ' · ');
  if (!stale) return text;
  // Dimmed in color either way. The literal marker only joins past the mark
  // age, and keeps the genuinely-stale state readable when colors are
  // disabled (NO_COLOR / KIMI_HUD_NO_COLOR); the aging tier deliberately
  // carries no text marker — the dim alone reads as "old, not current".
  return markStale ? `${text}${dim(' [stale]')}` : text;
}

function providerBalanceText(balance) {
  if (!balance || typeof balance.total !== 'number' || !Number.isFinite(balance.total)) return null;
  const amount = balance.total.toFixed(2);
  if (balance.currency === 'CNY') return `¥${amount}`;
  if (balance.currency === 'USD') return `$${amount}`;
  return `${sanitizeTerminalText(balance.currency)} ${amount}`;
}

function providerCostText(amount, currency) {
  let digits = 2;
  // CNY amounts at or above one fen read like ordinary money. Keep extra
  // precision only below that boundary so a real cost never collapses to ¥0.00.
  if (currency !== 'CNY' || amount < 0.01) {
    if (amount < 0.001) digits = 6;
    else if (amount < 0.1) digits = 4;
    else if (amount < 1) digits = 3;
  }
  let text = amount.toFixed(digits);
  while (text.endsWith('0') && text.includes('.') && text.split('.')[1].length > 2) {
    text = text.slice(0, -1);
  }
  if (currency === 'USD') return `$${text}`;
  if (currency === 'CNY') return `¥${text}`;
  return `${currency} ${text}`;
}

function providerUsageFact(usage) {
  if (!usage || typeof usage.label !== 'string') return null;
  const label = sanitizeTerminalText(usage.label);
  if (usage.kind === 'cost') {
    if (
      usage.scope !== 'session'
      || !['USD', 'CNY'].includes(usage.currency)
      || typeof usage.amount !== 'number'
      || !Number.isFinite(usage.amount)
      || usage.amount <= 0
      || usage.estimated !== true
    ) {
      return null;
    }
    return {
      kind: 'cost', label,
      suffix: `Session Cost ≈${providerCostText(usage.amount, usage.currency)}`,
      stale: false,
    };
  }
  if (usage.kind === 'windows') {
    if (!Array.isArray(usage.windows)) return null;
    const windows = [];
    for (const window of usage.windows) {
      const ratio = Number(window?.usedRatio);
      if (typeof window?.label !== 'string' || !Number.isFinite(ratio) || ratio < 0) continue;
      windows.push({
        label: sanitizeTerminalText(window.label),
        usedRatio: ratio,
        resetAt: typeof window.resetAt === 'string' ? window.resetAt : null,
      });
    }
    if (windows.length === 0) return null;
    return {
      kind: 'windows', label,
      windows,
      stale: usage.stale === true,
    };
  }
  if (usage.kind !== 'balance' || !Array.isArray(usage.balances)) return null;
  let suffix;
  if (usage.available === false) {
    suffix = 'Balance unavailable';
  } else {
    const balance = usage.balances.find((item) => item.currency === 'CNY')
      || usage.balances.find((item) => item.currency === 'USD')
      || usage.balances[0];
    const amount = providerBalanceText(balance);
    if (!amount) return null;
    suffix = `Balance ${amount}`;
  }
  return {
    kind: 'balance', label, suffix,
    available: usage.available,
    stale: usage.stale === true,
  };
}

function providerUsageSegment({ providerUsage, color, C, now, layout }) {
  const values = Array.isArray(providerUsage) ? providerUsage : [providerUsage];
  let facts = values.map(providerUsageFact).filter(Boolean);
  const costLabels = new Set(facts.filter((fact) => fact.kind === 'cost').map((fact) => fact.label));
  facts = facts.filter((fact) => !(
    fact.kind === 'balance'
    && fact.available === false
    && costLabels.has(fact.label)
  ));
  if (facts.length === 0) return null;

  let previousLabel = null;
  const rendered = [];
  for (const fact of facts) {
    if (fact.kind === 'windows') {
      // Ratio windows share the quota segment's gauge presentation: the brand
      // leads once, then the windows join exactly like managed quota windows.
      const parts = fact.windows.map((window) => formatUsageWindow({
        label: window.label,
        entry: window,
        stale: fact.stale,
        layout,
        color,
        useLevelColor: color && !fact.stale,
        now,
        C,
      })).filter(Boolean);
      if (parts.length === 0) continue;
      const brand = fact.stale ? colorize(color, C.muted, fact.label) : fact.label;
      rendered.push(fact.label === previousLabel ? parts.join(' · ') : `${brand} ${parts.join(' · ')}`);
      previousLabel = fact.label;
      continue;
    }
    const text = fact.label === previousLabel ? fact.suffix : `${fact.label} ${fact.suffix}`;
    previousLabel = fact.label;
    rendered.push(fact.stale ? colorize(color, C.muted, text) : text);
  }
  return rendered.length === 0 ? null : rendered.join(' · ');
}

// Each pure builder declares the minimum information tier at which it may
// appear. Builders still receive the actual tier for compact representations.
const SEGMENT_BUILDERS = [
  { minLayout: 'compact', build: modelSegment },
  { minLayout: 'compact', build: taskSegment },
  { minLayout: 'compact', build: projectSegment },
  { minLayout: 'compact', build: speedSegment },
  { minLayout: 'compact', build: cacheSegment },
  { minLayout: 'compact', build: providerUsageSegment },
  { minLayout: 'compact', build: quotaSegment },
];

function buildSegments(layout, ctx) {
  return SEGMENT_BUILDERS
    .filter(({ minLayout }) => LAYOUT_LEVEL[layout] >= LAYOUT_LEVEL[minLayout])
    .map(({ build }) => build({ ...ctx, layout }))
    .filter(Boolean);
}

/**
 * Render the HUD. Returns an array of lines (currently a single line; the
 * array shape leaves room for a future second line). Downgrades the layout
 * normal -> compact when the line exceeds MAX_WIDTH visible chars.
 * @param {object} ctx
 * @param {object} ctx.payload stdin snapshot from the host
 * @param {object|null} ctx.quota context-verified schema-v3 quota cache
 *   (weekly/windows plus the fetchedAt the age contract is checked against)
 * @param {object|object[]|null} ctx.providerUsage normalized provider facts
 * @param {object|null} ctx.metrics {tps, tpsStale, ttftMs, thinkingLevel, thinkingProvisional, goal, swarmMode, towerMode, cache, tpsTotal, tpsAgents, activeAgents, mainSpeed, mainActive, turnStartedAt, genSettledMs, genSettledAt, compactingSince, compactionMs, compactedAt, tasks}
 * @param {boolean} ctx.gitDirty
 * @param {string|null} [ctx.fallbackGitBranch] branch resolved by the caller
 *   when the payload carries none (the host omits it until its own Git cache
 *   is warm); the payload value always wins when present
 * @param {string} [ctx.layout] normal|compact
 * @param {string} [ctx.permissionNames] official|short — permission badge
 *   wording (default official)
 * @param {boolean} [ctx.color]
 * @param {string} [ctx.theme] dark|light — badge palette (default dark)
 * @param {number} [ctx.now]
 * @returns {string[]}
 */
export function renderHud(ctx) {
  const color = ctx.color !== false;
  const C = ctx.theme === 'light' ? LIGHT : DARK;
  const now = ctx.now ?? Date.now();
  const payload = ctx.payload || {};
  const startIdx = Math.max(0, LAYOUT_ORDER.indexOf(ctx.layout || 'normal'));
  for (let i = startIdx; i < LAYOUT_ORDER.length; i++) {
    const layout = LAYOUT_ORDER[i];
    const prefix = badges(
      payload,
      color,
      ctx.metrics?.swarmMode === true,
      ctx.metrics?.towerMode === true,
      C,
      ctx.permissionNames,
    );
    const goal = goalBadge(ctx.metrics?.goal, color, C);
    if (goal) prefix.push(goal);
    const segs = buildSegments(layout, { ...ctx, payload, color, now, C });
    const line = [...prefix, segs.join(' │ ')].filter(Boolean).join(' ');
    if (stripAnsi(line).length <= MAX_WIDTH || layout === 'compact') return [line];
  }
  return [sanitizeTerminalText(payload.model || 'kimi')];
}
