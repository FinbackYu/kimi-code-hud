import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHud, bar, formatCountdown } from '../src/render.mjs';
import {
  QUOTA_TTL_MS,
  QUOTA_STALE_MARK_MS,
  QUOTA_STALE_MAX_MS,
  QUOTA_CLOCK_SKEW_MS,
  parseQuotaPayload,
} from '../src/quota.mjs';
import { baseCtx as sharedCtx, basePayload as sharedPayload } from './.helpers.mjs';

const NOW = Date.parse('2026-07-30T10:00:00Z');
const CACHE_METRIC = { hitRate: 88064 / 95744, readTokens: 88064, inputTokens: 95744 };

function basePayload(overrides = {}) {
  return sharedPayload({ cwd: '/Users/test/kimi-code-hud', sessionId: 'x', ...overrides });
}

function baseCtx(overrides = {}) {
  return sharedCtx({
    payload: basePayload(),
    quota: {
      // Fresh: fetched a minute's TTL ago at most.
      fetchedAt: NOW - 30_000,
      weekly: { used: 25, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
      windows: [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
    },
    gitDirty: true,
    now: NOW,
    ...overrides,
  });
}

/** Fresh quota shaped like the base default but with the caller's windows. */
function quotaAt(weekly = null, windows = [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }]) {
  return { fetchedAt: NOW - 30_000, weekly, windows };
}

test('managed plans render 5h and monthly together, suppressing weekly when monthly exists', () => {
  const parsed = parseQuotaPayload({ usages: {
    limit_5h: { used_ratio: 0.25 },
    limit_7d: { used_ratio: 0.5 },
    limit_month_total: { used_ratio: 0.6 },
    limit_month_code: { used_ratio: 0.2 },
  } });
  for (const layout of ['normal', 'compact']) {
    const quota = { fetchedAt: NOW, ...parsed };
    const [line] = renderHud(baseCtx({ layout, quota }));
    assert.match(line, /5h (?:█+ +)?25%/);
    assert.match(line, /mo (?:█+ +)?60\.0%/);
    assert.doesNotMatch(line, /7d|\(kimi|code 20%/);
  }
});

test('5h + monthly plan renders both without a weekly placeholder', () => {
  const parsed = parseQuotaPayload({ usages: {
    limit_5h: { used_ratio: 0.25 },
    limit_month_total: { used_ratio: 0.6 },
    limit_month_code: { used_ratio: 0.2 },
  } });
  for (const layout of ['normal', 'compact']) {
    const [line] = renderHud(baseCtx({
      layout, quota: { fetchedAt: NOW, ...parsed },
    }));
    assert.match(line, /5h (?:█+ +)?25% · mo (?:█+ +)?60\.0%/);
    assert.doesNotMatch(line, /7d|\(kimi|code 20%/);
  }
});

test('monthly windows render pace delta against calendar-cycle time progress', () => {
  // Reset 2027-01-10 -> start 2026-12-10 (31-day cycle); Dec 25 12:00 is 15.5/31 = 50% elapsed.
  const now = Date.parse('2026-12-25T12:00:00Z');
  const reset_time = '2027-01-10T00:00:00Z';
  const renderMo = (used_ratio, extra = {}) => {
    const parsed = parseQuotaPayload({ usages: {
      limit_5h: { used_ratio: 0.25 },
      limit_month_total: { used_ratio, reset_time },
    } });
    return renderHud(baseCtx({
      now,
      layout: 'compact',
      color: false,
      quota: { fetchedAt: now, ...parsed },
      ...extra,
    }))[0];
  };
  assert.match(renderMo(0.37), /5h 25% · mo 37\.0% \(-13\.0%\)$/);
  assert.match(renderMo(0.3692), /mo 36\.9% \(-13\.1%\)$/);
  assert.match(renderMo(0.5), /mo 50\.0% \(0\.0%\)$/);
  assert.match(renderMo(0.55), /mo 55\.0% \(\+5\.0%\)$/);
  assert.match(renderMo(0.56), /mo 56\.0% \(\+6\.0%\)$/);
  assert.match(renderMo(0.66), /mo 66\.0% \(\+16\.0%\)$/);
  assert.match(renderMo(0.999), /mo 99\.9% \(/); // never 100.0% before the bar is full
  assert.match(renderMo(1.2), /mo 120\.0% \(/);

  // Normal layout keeps the bar and swaps the long countdown for the delta.
  const [normal] = renderHud(baseCtx({
    now,
    color: false,
    quota: {
      fetchedAt: now,
      windows: [{ label: '5h', usedRatio: 0.25, resetAt: '2026-12-25T14:18:00Z' }],
      monthly: { total: { usedRatio: 0.37, resetAt: reset_time } },
    },
  }));
  assert.ok(normal.endsWith(' │ 5h ██         25% ~2h18m · mo ███        37.0% (-13.0%)'));

  // Bar-only pace colors by estimated days of early exhaustion (31-day cycle):
  // <=0d green, <1d yellow, <2d light red, <3d medium red, >=3d deep red.
  const GREEN = '\x1b[38;2;166;227;161m';
  const YELLOW = '\x1b[38;2;249;226;175m';
  const RED_LIGHT = '\x1b[38;2;255;208;214m';
  const RED_MID = '\x1b[38;2;248;113;113m';
  const RED_DEEP = '\x1b[38;2;220;38;38m';
  const DAY_MS = 24 * 60 * 60 * 1000;
  const startMs = Date.parse('2026-12-10T00:00:00Z'); // reset 2027-01-10 minus one month
  const atForPace = (used_ratio, daysEarly) => startMs + used_ratio * (31 - daysEarly) * DAY_MS;
  const ansiBar = (used_ratio, daysEarly, extra = {}) => {
    const at = atForPace(used_ratio, daysEarly);
    return renderHud(baseCtx({
      now: at,
      color: true,
      quota: {
        fetchedAt: at,
        monthly: { total: { usedRatio: used_ratio, resetAt: reset_time } },
      },
      ...extra,
    }))[0];
  };
  assert.ok(ansiBar(0.5, 0).includes(`${GREEN}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 0.5).includes(`${YELLOW}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 0.99).includes(`${YELLOW}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 1).includes(`${RED_LIGHT}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 1.99).includes(`${RED_LIGHT}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 2).includes(`${RED_MID}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 2.99).includes(`${RED_MID}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 3).includes(`${RED_DEEP}█████\x1b[0m`));
  assert.ok(ansiBar(0.5, 8).includes(`${RED_DEEP}█████\x1b[0m`));
  assert.ok(ansiBar(1, 5).includes(`${RED_DEEP}██████████\x1b[0m`)); // 100% used early -> deep red
  assert.ok(ansiBar(0.5, 3, { theme: 'light' }).includes('\x1b[38;2;153;27;27m'));

  // Only the bar carries pace color: suffix is muted gray and compact pct keeps standard styling.
  const lightRedLine = ansiBar(0.5, 1.5);
  assert.ok(lightRedLine.endsWith('50.0% \x1b[38;2;147;153;178m(+2.4%)\x1b[0m'));
  const [compactLine] = renderHud(baseCtx({
    now: atForPace(0.65, -2), // trailing time -> green pace, but absolute 65% >= 60%
    layout: 'compact',
    color: true,
    quota: {
      fetchedAt: atForPace(0.65, -2),
      monthly: { total: { usedRatio: 0.65, resetAt: reset_time } },
    },
  }));
  assert.ok(compactLine.includes(`${YELLOW}65.0%\x1b[0m`)); // compact pct keeps numberLevelColor
  assert.match(compactLine, /65\.0%\x1b\[0m \x1b\[38;2;147;153;178m\([+-][0-9.]+%\)\x1b\[0m$/);
  assert.doesNotMatch(compactLine, /38;2;166;227;161m/); // no green bar color in compact

  // High absolute usage still paints green when lasting past reset (85% used at 90% elapsed).
  const lateNow = Date.parse('2027-01-06T21:36:00Z');
  const [lateLine] = renderHud(baseCtx({
    now: lateNow,
    color: true,
    quota: { fetchedAt: lateNow, monthly: { total: { usedRatio: 0.85, resetAt: reset_time } } },
  }));
  assert.ok(lateLine.includes(`${GREEN}████████\x1b[0m`));

  // Fallback without resetAt keeps absolute-usage bar colors (>=60% yellow).
  const [noReset] = renderHud(baseCtx({
    now,
    color: true,
    quota: { fetchedAt: now, monthly: { total: { usedRatio: 0.65, resetAt: null } } },
  }));
  assert.ok(noReset.includes(`${YELLOW}██████\x1b[0m`));

  const staleAt = atForPace(0.5, 4);
  const [stale] = renderHud(baseCtx({
    now: staleAt,
    color: true,
    quota: { fetchedAt: staleAt - QUOTA_STALE_MARK_MS - 1, monthly: { total: { usedRatio: 0.5, resetAt: reset_time } } },
  }));
  assert.match(stale.replace(/\x1b\[[0-9;]*m/g, ''), /50\.0% \([+-][0-9.]+%\) \[stale\]$/);
  assert.doesNotMatch(stale, /38;2;(220;38;38|248;113;113|255;208;214|166;227;161|249;226;175)m/);

  // Calendar month-end clamping: Feb 28 / Feb 29 / Dec 31 start (all 31-day cycles,
  // 3/31 = 9.68% elapsed at day 3), never Date month-rollover into the wrong month.
  for (const [resetAt, at] of [
    ['2027-03-31T00:00:00Z', '2027-03-03T00:00:00Z'],
    ['2028-03-31T00:00:00Z', '2028-03-03T00:00:00Z'],
    ['2027-01-31T00:00:00Z', '2027-01-03T00:00:00Z'],
  ]) {
    const t = Date.parse(at);
    const [line] = renderHud(baseCtx({
      now: t,
      layout: 'compact',
      color: false,
      quota: { fetchedAt: t, monthly: { total: { usedRatio: 0.01, resetAt } } },
    }));
    assert.match(line, /mo 1\.0% \(-8\.7%\)$/);
  }

  // Fallbacks: missing/invalid resetAt -> plain pct; past resetAt -> ~reset; mo code also paced.
  const fallback = (entry) => renderHud(baseCtx({
    now,
    layout: 'compact',
    color: false,
    quota: { fetchedAt: now, monthly: { total: entry } },
  }))[0];
  assert.match(fallback({ usedRatio: 0.6, resetAt: null }), /mo 60\.0%$/);
  assert.match(fallback({ usedRatio: 0.6, resetAt: 'garbage' }), /mo 60\.0%$/);
  assert.match(fallback({ usedRatio: 0.6, resetAt: '2026-12-01T00:00:00Z' }), /mo 60\.0% ~reset$/);
  const [codeOnly] = renderHud(baseCtx({
    now,
    layout: 'compact',
    color: false,
    quota: { fetchedAt: now, monthly: { total: null, code: { usedRatio: 0.37, resetAt: reset_time } } },
  }));
  assert.match(codeOnly, /mo code 37\.0% \(-13\.0%\)$/);

  // Provider windows labeled mo share the same pace presentation.
  const [provider] = renderHud(baseCtx({
    now,
    layout: 'compact',
    color: false,
    quota: null,
    providerUsage: {
      kind: 'windows',
      label: 'Demo',
      windows: [{ label: 'mo', usedRatio: 0.37, resetAt: reset_time }],
    },
  }));
  assert.match(provider, /Demo mo 37\.0% \(-13\.0%\)$/);
});

test('weekly-only and monthly-only plans remain visible in compact layout', () => {
  for (const [usages, expected] of [
    [{ limit_7d: { used_ratio: 0 } }, /7d 0%/],
    [{ limit_month_total: { used_ratio: 0.6 } }, /mo 60\.0%/],
    [{ limit_month_code: { used_ratio: 0.2 } }, /mo code 20\.0%/],
  ]) {
    const [line] = renderHud(baseCtx({ layout: 'compact', quota: {
      fetchedAt: NOW, ...parseQuotaPayload({ usages }),
    } }));
    assert.match(line, expected);
    assert.doesNotMatch(line, /kimi 0%|5h/);
  }
});

test('ratio quota keeps freshness, reset countdown and finite display boundaries', () => {
  const parsed = parseQuotaPayload({ usages: {
    limit_5h: { used_ratio: 1.2, reset_time: '2026-07-30T12:18:00Z' },
    limit_month_total: { used_ratio: 0.1 }, limit_month_code: { used_ratio: 0.2 },
  } });
  const quota = { ...parsed, fetchedAt: NOW - QUOTA_STALE_MARK_MS - 1 };
  const [stale] = renderHud(baseCtx({ layout: 'compact', quota }));
  assert.match(stale, /5h 120% ~2h18m/);
  assert.match(stale, /mo 10\.0%/);
  assert.doesNotMatch(stale, /\(kimi|code 20%/);
  assert.match(stale, /\[stale\]/);
  const [expired] = renderHud(baseCtx({ quota: { ...quota, fetchedAt: NOW - QUOTA_STALE_MAX_MS - 1 } }));
  assert.doesNotMatch(expired, /mo 10\.0%|120%/);
  const [invalid] = renderHud(baseCtx({ quota: {
    fetchedAt: NOW, windows: [{ label: '5h', usedRatio: NaN }], weekly: { usedRatio: null },
  } }));
  assert.doesNotMatch(invalid, /5h|7d|NaN/);
});

test('ratio quota only displays 100% when usage reaches the full allowance', () => {
  for (const layout of ['normal', 'compact']) {
    for (const [usedRatio, expected] of [[0.994, '99%'], [0.995, '99%'], [0.999, '99%'], [1, '100%'], [1.2, '120%']]) {
      const [line] = renderHud(baseCtx({
        layout,
        quota: quotaAt(null, [{ label: '5h', usedRatio }]),
      }));
      assert.match(line, new RegExp(`5h (?:█+ +)?${expected.replace('%', '\\%')}`));
      if (usedRatio < 1) assert.doesNotMatch(line, /5h (?:█+ +)?100%/);
    }
  }
});

test('bar renders 10 cells graded by usage', () => {
  assert.equal(bar(0, false), ' '.repeat(10));
  assert.equal(bar(0.31, false), `███${' '.repeat(7)}`);
  assert.equal(bar(0.62, false), `██████${' '.repeat(4)}`);
  assert.equal(bar(1, false), '██████████');
  assert.equal(bar(2, false), '██████████'); // clamped
  assert.ok(bar(0.9, true).includes('\x1b[38;2;243;139;168m')); // >=85% red
  assert.ok(bar(0.7, true).includes('\x1b[38;2;249;226;175m')); // >=60% yellow
  assert.ok(bar(0.1, true).includes('\x1b[38;2;166;227;161m')); // <60% green
  assert.ok(bar(0.1, true).includes('\x1b[48;2;69;71;90m')); // dark empty track
  assert.ok(!bar(1, true).includes('\x1b[48;2;69;71;90m'));  // full bar: no track cells
  assert.ok(!bar(0.1, false).includes('\x1b['));        // plain stays uncolored
});

test('dim bar keeps a muted fill over the visible track for stale gauges', () => {
  assert.equal(
    bar(0.31, true, undefined, { dim: true }),
    `\x1b[38;2;147;153;178m███\x1b[0m\x1b[48;2;69;71;90m${' '.repeat(7)}\x1b[0m`,
  );
  // A 0% stale gauge still shows the track strip — with the track gone the
  // bar used to vanish entirely once the empty cells stopped being ░ glyphs.
  assert.equal(bar(0, true, undefined, { dim: true }), `\x1b[48;2;69;71;90m${' '.repeat(10)}\x1b[0m`);
  assert.equal(bar(1, true, undefined, { dim: true }), `\x1b[38;2;147;153;178m${'█'.repeat(10)}\x1b[0m`);
  assert.equal(bar(0.31, false, undefined, { dim: true }), `███${' '.repeat(7)}`); // NO_COLOR plain
});

test('formatCountdown formats d/h/m and reset states', () => {
  assert.equal(formatCountdown('2026-07-30T12:18:00Z', NOW), '~2h18m');
  assert.equal(formatCountdown('2026-08-02T12:00:00Z', NOW), '~3d2h');
  assert.equal(formatCountdown('2026-07-30T10:45:00Z', NOW), '~45m');
  assert.equal(formatCountdown('2026-07-30T09:00:00Z', NOW), '~reset');
  assert.equal(formatCountdown(null, NOW), null);
  assert.equal(formatCountdown('garbage', NOW), null);
});

test('5h bars grade by estimated minutes of early exhaustion on a fixed 5-hour cycle', () => {
  const GREEN = '\x1b[38;2;166;227;161m';
  const YELLOW = '\x1b[38;2;249;226;175m';
  const RED_LIGHT = '\x1b[38;2;255;208;214m';
  const RED_MID = '\x1b[38;2;248;113;113m';
  const RED_DEEP = '\x1b[38;2;220;38;38m';
  // Fixed 5-hour cycle 05:00 -> 10:00; at fraction f and minutesEarly m,
  // elapsed minutes = f * (300 - m).
  const startMs = Date.parse('2026-07-30T05:00:00Z');
  const resetAt = '2026-07-30T10:00:00Z';
  const atFor = (usedRatio, minutesEarly) =>
    startMs + usedRatio * (300 - minutesEarly) * 60_000;
  const ansi5h = (usedRatio, minutesEarly, extra = {}) => {
    const at = atFor(usedRatio, minutesEarly);
    return renderHud(baseCtx({
      now: at,
      color: true,
      quota: {
        fetchedAt: at,
        windows: [{ label: '5h', usedRatio, resetAt }],
      },
      ...extra,
    }))[0];
  };

  assert.ok(ansi5h(0.5, 0).includes(`${GREEN}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, -10).includes(`${GREEN}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 0.5).includes(`${YELLOW}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 9.99).includes(`${YELLOW}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 10).includes(`${RED_LIGHT}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 19.99).includes(`${RED_LIGHT}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 20).includes(`${RED_MID}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 29.99).includes(`${RED_MID}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 30).includes(`${RED_DEEP}█████\x1b[0m`));
  assert.ok(ansi5h(0.5, 30, { theme: 'light' }).includes('\x1b[38;2;153;27;27m'));

  // Absolute usage level no longer drives the bar color: 85% used can be green
  // when time is nearly spent, and 5% used turns deep red on a fast burst.
  const highUsedGreen = ansi5h(0.85, -12); // used 85% (>85% absolute red is not even here, but well above 60% yellow)
  assert.ok(highUsedGreen.includes(`${GREEN}████████\x1b[0m`));
  assert.ok(ansi5h(0.05, 200).includes(RED_DEEP)); // tiny bar fraction still grades deep red on a fast burst
  assert.ok(!highUsedGreen.includes('(-'));

  // Suffix stays countdown and pct stays integer default-foreground in normal layout.
  const [normal] = renderHud(baseCtx({
    now: NOW,
    color: true,
    quota: {
      fetchedAt: NOW,
      windows: [{ label: '5h', used: 65, limit: 100, resetAt: '2026-07-30T11:48:00Z' }], // 192 min elapsed -> early ~4.6m -> yellow
    },
  }));
  assert.ok(normal.includes(`${YELLOW}██████\x1b[0m`));
  assert.ok(normal.includes(' 65% ~1h48m'));
  assert.doesNotMatch(normal, /\(\+?-?\d/);

  // Compact has no bar and keeps absolute-level percentage coloring.
  const [compact] = renderHud(baseCtx({
    now: atFor(0.72, -20),
    layout: 'compact',
    color: true,
    quota: { fetchedAt: atFor(0.72, -20), windows: [{ label: '5h', usedRatio: 0.72, resetAt }] },
  }));
  assert.ok(compact.includes(`5h ${YELLOW}72%\x1b[0m`));
  assert.doesNotMatch(compact, /38;2;166;227;161m/); // no green bar color in compact

  // Missing or past resetAt falls back to absolute-usage bar colors.
  for (const resetAtValue of [null, '2026-07-30T09:00:00Z', 'not-a-date']) {
    const [fallback] = renderHud(baseCtx({
      color: true,
      quota: { fetchedAt: NOW, windows: [{ label: '5h', used: 72, limit: 100, resetAt: resetAtValue }] },
    }));
    assert.ok(fallback.includes(`${YELLOW}███████\x1b[0m`), `${resetAtValue}: ${fallback}`);
  }

  // Stale windows dim the whole bar regardless of pace level.
  const staleAt = atFor(0.5, 60);
  const [stale] = renderHud(baseCtx({
    now: staleAt,
    color: true,
    quota: {
      fetchedAt: staleAt - QUOTA_STALE_MARK_MS - 1,
      windows: [{ label: '5h', usedRatio: 0.5, resetAt }],
    },
  }));
  assert.doesNotMatch(stale, /38;2;(220;38;38|248;113;113|255;208;214|166;227;161|249;226;175)m/);
});

test('compact layout keeps every quota window and drops the bars', () => {
  const [line] = renderHud(baseCtx({ layout: 'compact' }));
  const parts = line.split(' │ ');
  assert.equal(parts[0], '[Always Ask] K3');
  assert.equal(parts[1], 'git:(main*)');
  assert.equal(parts[2], '⚡ 47 · TTFT 1.3s');
  assert.equal(parts[3], 'Cache --%');
  assert.equal(parts[4], '5h 31% ~2h18m · 7d 25% ~3d2h');
  assert.equal(parts.length, 5); // no project or bar; speed placeholder + fixed Cache
});

test('normal layout adds project, t/s+TTFT, countdown and weekly', () => {
  const [line] = renderHud(baseCtx({ layout: 'normal' }));
  assert.equal(
    line,
    '[Always Ask] K3 │ kimi-code-hud git:(main*) │ ⚡ 47 t/s · TTFT 1.3s │ Cache --% │ 5h ███        31% ~2h18m · 7d ██         25% ~3d2h',
  );
});

test('normal layout shows zero quota usage with its reset countdown', () => {
  const [line] = renderHud(baseCtx({
    layout: 'normal',
    quota: quotaAt(
      { used: 0, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
      [{ label: '5h', used: 0, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
    ),
  }));
  assert.ok(line.includes(`5h ${' '.repeat(10)} 0% ~2h18m`));
  assert.ok(line.includes(`7d ${' '.repeat(10)} 0% ~3d2h`));
});

test('provider balance uses currency-aware compact text instead of a quota bar', () => {
  const [cny] = renderHud(baseCtx({
    quota: null,
    providerUsage: {
      kind: 'balance', label: 'DeepSeek', available: true,
      balances: [{ currency: 'USD', total: 20 }, { currency: 'CNY', total: 110 }],
    },
  }));
  assert.ok(cny.endsWith(' │ DeepSeek Balance ¥110.00'));

  const [usd] = renderHud(baseCtx({
    quota: null,
    providerUsage: {
      kind: 'balance', label: 'DeepSeek', available: true,
      balances: [{ currency: 'USD', total: 20.5 }],
    },
  }));
  assert.ok(usd.endsWith(' │ DeepSeek Balance $20.50'));
});

test('provider balance renders without granted/topped-up components, and mcp windows share the gauge', () => {
  const [balance] = renderHud(baseCtx({
    quota: null,
    providerUsage: {
      kind: 'balance', label: 'Zhipu', available: true,
      balances: [{ currency: 'CNY', total: 15.39077652, granted: null, toppedUp: null }],
    },
  }));
  assert.ok(balance.endsWith(' │ Zhipu Balance ¥15.39'));

  const [windows] = renderHud(baseCtx({
    quota: null,
    providerUsage: {
      kind: 'windows',
      label: 'Zhipu Pro',
      windows: [
        { label: '5h', usedRatio: 0.25, resetAt: '2026-07-30T12:18:00Z' },
        { label: '7d', usedRatio: 0.09, resetAt: null },
        { label: 'mcp', usedRatio: 0.224, resetAt: null },
      ],
    },
  }));
  assert.match(windows, /Zhipu Pro 5h [█ ]*25% ~2h18m · 7d [█ ]*9% · mcp [█ ]*22%/);
});

test('provider balance reports unavailable and dims stale cache', () => {
  const [unavailable] = renderHud(baseCtx({
    quota: null,
    providerUsage: {
      kind: 'balance', label: 'DeepSeek', available: false,
      balances: [{ currency: 'CNY', total: 0 }],
    },
  }));
  assert.ok(unavailable.endsWith(' │ DeepSeek Balance unavailable'));

  const [stale] = renderHud(baseCtx({
    color: true,
    quota: null,
    providerUsage: {
      kind: 'balance', label: 'DeepSeek', available: true, stale: true,
      balances: [{ currency: 'CNY', total: 1 }],
    },
  }));
  assert.match(stale, /\x1b\[38;2;147;153;178mDeepSeek Balance ¥1\.00\x1b\[0m/);
});

test('provider cost names the session scope and marks the local estimate', () => {
  const openAI = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: {
      kind: 'cost', label: 'OpenAI', scope: 'session', currency: 'USD',
      amount: 0.4219, estimated: true,
    },
    layout: 'normal', color: false,
  })[0];
  assert.ok(openAI.endsWith(' │ OpenAI Session Cost ≈$0.422'));

  const anthropic = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: {
      kind: 'cost', label: 'Anthropic', scope: 'session', currency: 'USD',
      amount: 0.0042, estimated: true,
    },
    layout: 'normal', color: false,
  })[0];
  assert.ok(anthropic.endsWith(' │ Anthropic Session Cost ≈$0.0042'));
});

test('provider cost formats CNY as money above one fen without hiding smaller costs', () => {
  const ordinary = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: {
      kind: 'cost', label: 'DeepSeek', scope: 'session', currency: 'CNY',
      amount: 0.0321, estimated: true,
    },
    layout: 'normal', color: false,
  })[0];
  const subFen = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: {
      kind: 'cost', label: 'DeepSeek', scope: 'session', currency: 'CNY',
      amount: 0.00422, estimated: true,
    },
    layout: 'normal', color: false,
  })[0];

  assert.ok(ordinary.endsWith(' │ DeepSeek Session Cost ≈¥0.03'));
  assert.ok(subFen.endsWith(' │ DeepSeek Session Cost ≈¥0.0042'));
});

test('provider balance and session cost combine under one official brand name', () => {
  const combined = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: [
      {
        kind: 'balance', label: 'DeepSeek', available: true,
        balances: [{ currency: 'CNY', total: 110 }],
      },
      {
        kind: 'cost', label: 'DeepSeek', scope: 'session', currency: 'CNY',
        amount: 0.00422, estimated: true,
      },
    ],
    layout: 'normal', color: false,
  })[0];
  assert.ok(combined.endsWith(' │ DeepSeek Balance ¥110.00 · Session Cost ≈¥0.0042'));

  const staleCombined = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: [
      {
        kind: 'balance', label: 'DeepSeek', available: true, stale: true,
        balances: [{ currency: 'CNY', total: 110 }],
      },
      {
        kind: 'cost', label: 'DeepSeek', scope: 'session', currency: 'CNY',
        amount: 0.00422, estimated: true,
      },
    ],
    layout: 'normal', color: true,
  })[0];
  assert.match(staleCombined, /\x1b\[38;2;147;153;178mDeepSeek Balance ¥110\.00\x1b\[0m · Session Cost ≈¥0\.0042/);

  const costOnly = renderHud({
    payload: basePayload(), metrics: null, quota: null, gitDirty: false,
    providerUsage: [
      {
        kind: 'balance', label: 'DeepSeek', available: false,
        balances: [{ currency: 'CNY', total: 0 }],
      },
      {
        kind: 'cost', label: 'DeepSeek', scope: 'session', currency: 'CNY',
        amount: 0.00422, estimated: true,
      },
    ],
    layout: 'normal', color: false,
  })[0];
  assert.ok(costOnly.endsWith(' │ DeepSeek Session Cost ≈¥0.0042'));
  assert.doesNotMatch(costOnly, /Balance unavailable/);
});

test('provider cost refuses ambiguous or provider-reported spend shapes', () => {
  for (const providerUsage of [
    { kind: 'cost', label: 'OpenAI', scope: 'month', currency: 'USD', amount: 1, estimated: true },
    { kind: 'cost', label: 'OpenAI', scope: 'session', currency: 'USD', amount: 1, estimated: false },
  ]) {
    const line = renderHud({
      payload: basePayload(), metrics: null, quota: null, gitDirty: false,
      providerUsage, layout: 'normal', color: false,
    })[0];
    assert.doesNotMatch(line, /Cost|Spent|Balance/);
  }
});

test('model thinking suffix from session thinkingLevel (normal and compact)', () => {
  const withLevel = (thinkingLevel, layout) =>
    renderHud(baseCtx({ layout, metrics: { tps: 47, ttftMs: 1300, thinkingLevel } }))[0];
  assert.ok(withLevel('on', 'normal').startsWith('[Always Ask] K3 thinking │'));
  // effort-capable models show the bare level without the "thinking" label
  assert.ok(withLevel('high', 'normal').startsWith('[Always Ask] K3 high │'));
  assert.ok(withLevel('max', 'normal').startsWith('[Always Ask] K3 max │'));
  assert.ok(withLevel('off', 'normal').startsWith('[Always Ask] K3 │'));
  assert.ok(withLevel(null, 'normal').startsWith('[Always Ask] K3 │'));
  assert.ok(withLevel('high', 'compact').startsWith('[Always Ask] K3 high │'));
  assert.ok(withLevel('on', 'compact').startsWith('[Always Ask] K3 on │'));
  assert.ok(withLevel('off', 'compact').startsWith('[Always Ask] K3 │'));
});

test('provisional thinking suffix renders muted until wire-confirmed', () => {
  const withLevel = (metrics, layout = 'normal') =>
    renderHud(baseCtx({ layout, color: true, metrics }))[0];
  const MUTED = '\x1b[38;2;147;153;178m';
  const RESET = '\x1b[0m';

  // Config-inferred effort (lazy start, no wire row yet): muted suffix.
  const provisional = withLevel({ tps: 47, ttftMs: 1300, thinkingLevel: 'high', thinkingProvisional: true });
  assert.ok(provisional.includes(`${MUTED} high${RESET}`));
  // Wire-confirmed effort keeps the default foreground.
  const confirmed = withLevel({ tps: 47, ttftMs: 1300, thinkingLevel: 'high', thinkingProvisional: false });
  assert.ok(confirmed.includes(`${RESET} high`));
  assert.ok(!confirmed.includes(`${MUTED} high`));
  // The boolean "on" label follows the same rule, in both layouts.
  assert.ok(
    withLevel({ tps: 47, ttftMs: 1300, thinkingLevel: 'on', thinkingProvisional: true })
      .includes(`${MUTED} thinking${RESET}`),
  );
  assert.ok(
    withLevel({ tps: 47, ttftMs: 1300, thinkingLevel: 'on', thinkingProvisional: true }, 'compact')
      .includes(`${MUTED} on${RESET}`),
  );
  // 'off' renders no suffix in either state; the model name stays primary
  // and is immediately followed by the segment separator.
  const offProvisional = withLevel({ tps: 47, ttftMs: 1300, thinkingLevel: 'off', thinkingProvisional: true });
  assert.ok(offProvisional.includes('\x1b[38;2;137;180;250mK3\x1b[0m │'));
  assert.ok(!offProvisional.includes(' off'));
  // color=false emits no color codes, so both states render identically.
  const plain = renderHud(baseCtx({
    metrics: { tps: 47, ttftMs: 1300, thinkingLevel: 'high', thinkingProvisional: true },
  }))[0];
  assert.ok(plain.startsWith('[Always Ask] K3 high │'));
  assert.doesNotMatch(plain, /\x1b\[/);
});

test('dynamic terminal text drops OSC, CSI, ESC, BEL, C0, DEL, and C1 controls', () => {
  const osc = '\x1b]0;model-title\x07';
  const csi = '\x1b[31m';
  const c1Csi = '\x9b32m';
  const c1Osc = '\x9d0;branch-title\x9c';
  const esc = '\x1b7';
  const controls = '\x00\x01\x08\x7f\x85';
  const ctx = baseCtx({
    color: true,
    payload: basePayload({
      model: `K3${osc}${csi}red\x1b[0m${controls}`,
      cwd: `/tmp/project${esc}${controls}`,
      gitBranch: `main${c1Osc}${c1Csi}green\x9b0m`,
    }),
    metrics: { thinkingLevel: `h${controls}igh`, tps: null, ttftMs: null },
    providerUsage: {
      kind: 'balance', label: `Deep${osc}Seek`, available: true,
      balances: [{ currency: `EU${c1Csi}R`, total: 1 }],
    },
    quota: {
      fetchedAt: NOW - 30_000,
      weekly: null,
      windows: [{ label: `5${osc}h`, used: 31, limit: 100 }],
    },
  });
  const [line] = renderHud(ctx);
  assert.ok(line.includes('\x1b[38;2;137;180;250mK3red\x1b[0m high'));
  assert.ok(line.includes('project git:(maingreen*)'));
  assert.ok(line.includes('DeepSeek Balance EUR 1.00'));
  assert.ok(line.includes('5h '));
  assert.doesNotMatch(line, /model-title|branch-title/);

  // HUD-owned SGR remains; removing only those sequences leaves no terminal
  // controls from dynamic inputs behind.
  // eslint-disable-next-line no-control-regex
  const withoutHudSgr = line.replace(/\x1b\[[0-9;]*m/g, '');
  // eslint-disable-next-line no-control-regex
  assert.doesNotMatch(withoutHudSgr, /[\x00-\x1f\x7f-\x9f]/);
});

test('badges for yolo/auto permission modes', () => {
  const [yolo] = renderHud(baseCtx({ payload: basePayload({ permissionMode: 'yolo' }) }));
  assert.ok(yolo.startsWith('[Ask When Needed] '));
  const [auto] = renderHud(baseCtx({ payload: basePayload({ permissionMode: 'auto' }) }));
  assert.ok(auto.startsWith('[Never Ask] '));
  const [manual] = renderHud(baseCtx());
  assert.ok(manual.startsWith('[Always Ask] '));
});

test('optional git and quota segments drop cleanly beside speed, gen and Cache placeholders', () => {
  const [line] = renderHud(baseCtx({
    payload: basePayload({ gitBranch: null }),
    quota: null,
    metrics: { tps: null, ttftMs: null },
    gitDirty: false,
  }));
  assert.equal(line, '[Always Ask] K3 │ kimi-code-hud │ ⚡ -- t/s · gen --s │ Cache --%');
});

test('a caller-resolved branch fills a payload that has none', () => {
  const [line] = renderHud(baseCtx({
    payload: basePayload({ gitBranch: null }),
    quota: null,
    metrics: { tps: null, ttftMs: null },
    gitDirty: true,
    fallbackGitBranch: 'feature/hud',
  }));
  assert.equal(line, '[Always Ask] K3 │ kimi-code-hud git:(feature/hud*) │ ⚡ -- t/s · gen --s │ Cache --%');
  // The payload value stays authoritative, and the fallback is sanitized like
  // every other dynamic field.
  const [payloadWins] = renderHud(baseCtx({
    payload: basePayload({ gitBranch: 'main' }),
    quota: null,
    metrics: { tps: null, ttftMs: null },
    gitDirty: true,
    fallbackGitBranch: `other\x1b]0;title\x07`,
  }));
  assert.equal(payloadWins, '[Always Ask] K3 │ kimi-code-hud git:(main*) │ ⚡ -- t/s · gen --s │ Cache --%');
  const [sanitized] = renderHud(baseCtx({
    payload: basePayload({ gitBranch: null }),
    quota: null,
    metrics: { tps: null, ttftMs: null },
    gitDirty: false,
    fallbackGitBranch: 'main\x9b32m',
  }));
  assert.equal(sanitized, '[Always Ask] K3 │ kimi-code-hud git:(main) │ ⚡ -- t/s · gen --s │ Cache --%');
  const [empty] = renderHud(baseCtx({
    payload: basePayload({ gitBranch: null }),
    quota: null,
    metrics: { tps: null, ttftMs: null },
    gitDirty: false,
    fallbackGitBranch: null,
  }));
  assert.equal(empty, '[Always Ask] K3 │ kimi-code-hud │ ⚡ -- t/s · gen --s │ Cache --%');
});

test('speed and gen placeholders render muted together until their own readings exist', () => {
  const [ansi] = renderHud(baseCtx({
    layout: 'normal',
    color: true,
    metrics: { tps: null, ttftMs: null },
  }));
  assert.ok(ansi.includes('\x1b[38;2;147;153;178m⚡ -- t/s\x1b[0m · \x1b[38;2;147;153;178mgen --s\x1b[0m │ \x1b[38;2;147;153;178mCache --%\x1b[0m'));

  const [compact] = renderHud(baseCtx({
    layout: 'compact',
    metrics: { tps: null, ttftMs: null },
  }));
  assert.ok(compact.includes('⚡ -- t/s · gen --s │ Cache --%'));

  // With TPS present but no timer or TTFT, only the gen half shows its placeholder.
  const [tpsOnly] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: 47, ttftMs: null },
  }));
  assert.ok(tpsOnly.includes('⚡ 47 t/s · gen --s │ Cache '));
});

test('TTFT stays visible beside the speed placeholder while TPS warms up', () => {
  const [normal] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: null, ttftMs: 1300 },
  }));
  assert.ok(normal.includes('⚡ -- t/s · TTFT 1.3s │'));

  const [compact] = renderHud(baseCtx({
    layout: 'compact',
    metrics: { tps: null, ttftMs: 1300 },
  }));
  assert.ok(compact.includes('⚡ -- t/s · TTFT 1.3s │'));
});

test('gen timer ticks after · while the tps half keeps its placeholder until TPS exists', () => {
  for (const layout of ['normal', 'compact']) {
    const [line] = renderHud(baseCtx({
      layout,
      metrics: { tps: null, ttftMs: null, turnStartedAt: NOW - 3000 },
    }));
    assert.ok(line.includes('⚡ -- t/s · gen 3s │ Cache '), `${layout}: ${line}`);
    assert.ok(!line.includes('⚡ gen'), `${layout}: ${line}`);
  }
  // Once TPS arrives, the tps half switches to the figure and gen keeps ticking.
  const [withTps] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: 47, tpsTotal: 47, tpsAgents: 1, ttftMs: 1300, turnStartedAt: NOW - 5000 },
  }));
  assert.ok(withTps.includes('⚡ 47 t/s · gen 5s │ Cache '));
});

test('cache hit rate appears after speed and before quota in every layout', () => {
  for (const layout of ['compact', 'normal']) {
    const [line] = renderHud(baseCtx({
      layout,
      metrics: { tps: 47, ttftMs: 1300, cache: CACHE_METRIC },
    }));
    assert.ok(line.includes('Cache 92%'), `${layout}: ${line}`);
    assert.ok(line.indexOf('⚡') < line.indexOf('Cache 92%'), `${layout}: ${line}`);
    assert.ok(line.indexOf('Cache 92%') < line.indexOf('5h'), `${layout}: ${line}`);
    // token counts are never shown — only the percentage
    assert.ok(!line.includes('(86K/94K)'), `${layout}: ${line}`);
  }
});

test('cache percentage caps rounded values at 99 in every layout', () => {
  for (const layout of ['compact', 'normal']) {
    for (const hitRate of [0.995, 0.999, 1]) {
      const [line] = renderHud(baseCtx({ layout, metrics: { cache: { hitRate } } }));
      assert.ok(line.includes('Cache 99%'), `${layout} ${hitRate}: ${line}`);
      assert.ok(!line.includes('Cache 100%'), `${layout} ${hitRate}: ${line}`);
    }
  }
});

test('cache zero rate is padded to two columns and invalid rates show muted Cache --%', () => {
  const [zero] = renderHud(baseCtx({
    metrics: {
      tps: 47,
      ttftMs: 1300,
      cache: { hitRate: 0, readTokens: 0, inputTokens: 100 },
    },
  }));
  assert.ok(zero.includes('Cache  0%'));
  assert.ok(!zero.includes('Cache 0%'));

  for (const cache of [null, { hitRate: Number.NaN }, { hitRate: -0.1 }, { hitRate: 1.1 }]) {
    const [line] = renderHud(baseCtx({
      color: true,
      metrics: { tps: 47, ttftMs: 1300, cache },
    }));
    assert.ok(line.includes('\x1b[38;2;147;153;178mCache --%\x1b[0m'), `${line}`);
  }
});

test('cache slot always measures 9 visible chars immediately before quota', () => {
  const states = [
    {},
    { turnStartedAt: NOW - 3000 },
    { tps: 5, ttftMs: 900, turnStartedAt: NOW - 3000 },
    { tps: 128, ttftMs: 1200, genSettledMs: 83 * 60_000, genSettledAt: NOW - 3_600_000 },
    { tps: 47, ttftMs: 1300, cache: { hitRate: 0.05 } },
    { tps: 47, ttftMs: 1300, cache: { hitRate: 0.95, stale: true } },
  ];
  for (const layout of ['normal', 'compact']) {
    for (const metrics of states) {
      const [line] = renderHud(baseCtx({ layout, color: true, metrics }));
      const stripped = line.replace(/\x1b\[[0-9;]*m/g, '');
      const cacheAt = stripped.indexOf('Cache ');
      const quotaAt = stripped.indexOf('5h ');
      assert.notEqual(cacheAt, -1);
      assert.equal(stripped[cacheAt + 9], ' ');
      assert.equal(quotaAt - cacheAt, 12); // 9-char Cache + ' │ '
    }
  }
});

test('cache segment has no semantic threshold color', () => {
  const [line] = renderHud(baseCtx({
    layout: 'normal',
    color: true,
    metrics: { tps: null, ttftMs: null, cache: CACHE_METRIC },
  }));
  assert.ok(line.includes(' │ Cache 92% │ '));
  assert.ok(!line.includes('\x1b[32mCache'));
  assert.ok(!line.includes('\x1b[33mCache'));
  assert.ok(!line.includes('\x1b[31mCache'));
  assert.ok(!line.includes('\x1b[38;2;147;153;178mCache'));
});

test('stale cache stays visible in muted gray in every layout', () => {
  const cache = { ...CACHE_METRIC, stale: true };
  for (const layout of ['compact', 'normal']) {
    const [line] = renderHud(baseCtx({ layout, color: true, metrics: { cache } }));
    assert.ok(line.includes('\x1b[38;2;147;153;178mCache 92%\x1b[0m'), `${layout}: ${line}`);
  }

  const [plain] = renderHud(baseCtx({ color: false, metrics: { cache } }));
  assert.ok(plain.includes('Cache 92%'));
  assert.ok(!plain.includes('\x1b['));
});

test('stale TPS stays visible in muted gray', () => {
  const metrics = { tps: 47, tpsStale: true, ttftMs: 1300 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', color: true, metrics }));
  assert.ok(normal.includes('\x1b[38;2;147;153;178m⚡ 47 t/s · TTFT 1.3s\x1b[0m'));

  const [compact] = renderHud(baseCtx({ layout: 'compact', color: true, metrics }));
  assert.ok(compact.includes('\x1b[38;2;147;153;178m⚡ 47 · TTFT 1.3s\x1b[0m'));

  // Same text without color when colors are disabled.
  const [plain] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(plain.includes('⚡ 47 t/s · TTFT 1.3s'));
  assert.ok(!plain.includes('\x1b['));

  // A fresh window is not muted.
  const [fresh] = renderHud(baseCtx({ layout: 'normal', color: true, metrics: { tps: 47, tpsStale: false, ttftMs: 1300 } }));
  assert.ok(fresh.includes('⚡ 47 t/s'));
  assert.ok(!fresh.includes('\x1b[38;2;147;153;178m⚡'));
});

test('live gen timer stays bright when the stale speed dims', () => {
  const metrics = { tps: 47, tpsStale: true, ttftMs: 1300, turnStartedAt: NOW - 3000 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', color: true, metrics }));
  assert.ok(normal.includes('\x1b[38;2;147;153;178m⚡ 47 t/s\x1b[0m · gen 3s'));
  assert.ok(!normal.includes('\x1b[38;2;147;153;178mgen 3s'));

  const [compact] = renderHud(baseCtx({ layout: 'compact', color: true, metrics }));
  assert.ok(compact.includes('\x1b[38;2;147;153;178m⚡ 47\x1b[0m · gen 3s'));
});

test('width defense downgrades normal -> compact', () => {
  const longName = 'x'.repeat(180);
  const parsed = parseQuotaPayload({ usages: {
    limit_5h: { used_ratio: 0.25 },
    limit_7d: { used_ratio: 0.5 },
    limit_month_total: { used_ratio: 0.6 },
    limit_month_code: { used_ratio: 0.2 },
  } });
  const [line] = renderHud(baseCtx({
    layout: 'normal',
    payload: basePayload({ cwd: `/tmp/${longName}` }),
    metrics: { tps: 47, ttftMs: 1300, cache: CACHE_METRIC },
    quota: { fetchedAt: NOW, ...parsed },
  }));
  assert.ok(line.length <= 220); // compact tier guaranteed <= MAX_WIDTH
  assert.ok(!line.includes('kimi-code-hud')); // downgraded away from normal
  assert.ok(line.includes('Cache 92%')); // compact retains the percentage
  assert.ok(line.endsWith(' │ 5h 25% · mo 60.0%'));
  assert.doesNotMatch(line, /\(kimi|code 20%/);
});

test('color badges use the fixed dark truecolor slots', () => {
  const [line] = renderHud(baseCtx({
    color: true,
    payload: basePayload({ permissionMode: 'yolo', planMode: true }),
  }));
  assert.ok(line.includes('\x1b[38;2;250;179;135m[Ask When Needed]\x1b[0m'));
  assert.ok(line.includes('\x1b[38;2;137;180;250m[plan]\x1b[0m'));
  const [auto] = renderHud(baseCtx({
    color: true,
    payload: basePayload({ permissionMode: 'auto' }),
  }));
  assert.ok(auto.includes('\x1b[38;2;243;139;168m[Never Ask]\x1b[0m'));
  const [man] = renderHud(baseCtx({ color: true }));
  assert.ok(man.includes('\x1b[38;2;108;112;134m[Always Ask]\x1b[0m'));
  assert.ok(!man.includes('\x1b[38;2;147;153;178m[Always Ask]'));
});

test('light theme swaps badges to bold brighter truecolor', () => {
  // Default (no theme) stays on the dark palette.
  const [def] = renderHud(baseCtx({ color: true, payload: basePayload({ planMode: true }) }));
  assert.ok(def.includes('\x1b[38;2;137;180;250mK3\x1b[0m'));
  assert.ok(def.includes('\x1b[38;2;137;180;250m[plan]\x1b[0m'));

  const [light] = renderHud(baseCtx({
    color: true,
    theme: 'light',
    payload: basePayload({ permissionMode: 'yolo', planMode: true, swarmMode: true }),
  }));
  assert.ok(light.includes('\x1b[1m\x1b[38;2;21;101;192mK3\x1b[0m'));    // bold primary #1565C0
  assert.ok(light.includes('\x1b[1m\x1b[38;2;21;101;192m[plan]\x1b[0m'));
  assert.ok(light.includes('\x1b[1m\x1b[38;2;217;119;6m[Ask When Needed]\x1b[0m'));  // bold amber #D97706
  assert.ok(light.includes('\x1b[1m\x1b[38;2;20;184;166m[swarm]\x1b[0m')); // bold teal #14B8A6
  assert.ok(!light.includes('\x1b[38;2;137;180;250m'));                    // no dark leftovers

  // The auto badge keeps its ANSI bright red but goes bold in light.
  const [lightAuto] = renderHud(baseCtx({
    color: true,
    theme: 'light',
    payload: basePayload({ permissionMode: 'auto' }),
  }));
  assert.ok(lightAuto.includes('\x1b[1;91m[Never Ask]\x1b[0m'));

  // Explicit dark matches the default: fixed truecolor without bold.
  const [dark] = renderHud(baseCtx({
    color: true,
    theme: 'dark',
    payload: basePayload({ permissionMode: 'yolo', planMode: true, swarmMode: true }),
  }));
  assert.ok(dark.includes('\x1b[38;2;137;180;250m[plan]\x1b[0m'));
  assert.ok(dark.includes('\x1b[38;2;250;179;135m[Ask When Needed]\x1b[0m'));
  assert.ok(dark.includes('\x1b[38;2;148;226;213m[swarm]\x1b[0m'));
});

test('light theme tones the quota bar down to calmer truecolor hues', () => {
  // NOW = 10:00, resetAt = 12:18 -> 162/300 min elapsed with 90% used: pace
  // extrapolates run-out at 180 min (120 min early -> deep red, not absolute red).
  const hotQuota = quotaAt(
    { used: 25, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
    [{ label: '5h', used: 90, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  );
  const [dark] = renderHud(baseCtx({ color: true, theme: 'dark', quota: hotQuota }));
  assert.ok(dark.includes('\x1b[38;2;220;38;38m█████████\x1b[0m\x1b[48;2;69;71;90m \x1b[0m')); // #DC2626 pace deep red
  const [light] = renderHud(baseCtx({ color: true, theme: 'light', quota: hotQuota }));
  assert.ok(light.includes('\x1b[38;2;153;27;27m█████████\x1b[0m\x1b[48;5;251m \x1b[0m')); // #991B1B pace deep red
  assert.ok(!light.includes('\x1b[31m'));
});

test('compact layout colors the quota percentage by level, green stays default', () => {
  const quotaAtLevel = (used) => quotaAt(
    null,
    [{ label: '5h', used, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  );
  // Green level (<60%): no color — comfortable usage shouldn't stand out.
  const [green] = renderHud(baseCtx({ layout: 'compact', color: true, quota: quotaAtLevel(31) }));
  assert.ok(green.includes('5h 31% ~2h18m'));
  // Yellow (>=60%) and red (>=85%) paint the bare percentage, taking over
  // the level signal the compact layout's missing bar would carry.
  const [yellow] = renderHud(baseCtx({ layout: 'compact', color: true, quota: quotaAtLevel(70) }));
  assert.ok(yellow.includes('5h \x1b[38;2;249;226;175m70%\x1b[0m ~2h18m'));
  const [red] = renderHud(baseCtx({ layout: 'compact', color: true, quota: quotaAtLevel(90) }));
  assert.ok(red.includes('5h \x1b[38;2;243;139;168m90%\x1b[0m ~2h18m'));
  // Light theme uses its calmer truecolor hues; colors off stays plain.
  const [light] = renderHud(baseCtx({
    layout: 'compact', color: true, theme: 'light', quota: quotaAtLevel(90),
  }));
  assert.ok(light.includes('5h \x1b[38;2;185;28;28m90%\x1b[0m ~2h18m'));
  const [plain] = renderHud(baseCtx({ layout: 'compact', quota: quotaAtLevel(90) }));
  assert.ok(plain.includes('5h 90% ~2h18m'));
  assert.ok(!plain.includes('\x1b['));
});

test('swarm badge renders in accent cyan when payload exposes swarmMode', () => {
  const [line] = renderHud(baseCtx({
    color: true,
    payload: basePayload({ swarmMode: true }),
  }));
  assert.ok(line.includes('\x1b[38;2;148;226;213m[swarm]\x1b[0m'));
  const [plain] = renderHud(baseCtx({ payload: basePayload({ swarmMode: true }) }));
  assert.ok(plain.startsWith('[Always Ask] [swarm] '));
});

test('swarm badge renders from wire-derived metrics.swarmMode (payload has no field)', () => {
  const [line] = renderHud(baseCtx({
    color: true,
    metrics: { tps: 47, ttftMs: 1300, swarmMode: true },
  }));
  assert.ok(line.includes('\x1b[38;2;148;226;213m[swarm]\x1b[0m'));
  const [plain] = renderHud(baseCtx({ metrics: { tps: 47, ttftMs: 1300, swarmMode: true } }));
  assert.ok(plain.startsWith('[Always Ask] [swarm] '));
  const [off] = renderHud(baseCtx({ metrics: { tps: 47, ttftMs: 1300, swarmMode: false } }));
  assert.ok(!off.includes('[swarm]'));
});

test('goal badge sits between mode badges and model, in every tier', () => {
  const goal = { status: 'active', turnsUsed: 7 };
  for (const layout of ['compact', 'normal']) {
    const [line] = renderHud(baseCtx({
      layout,
      metrics: { tps: 47, ttftMs: 1300, goal },
    }));
    assert.ok(
      line.startsWith('[Always Ask] [goal 7 turns] K3'),
      `${layout}: ${line}`,
    );
  }
  // No goal -> no badge.
  const [plain] = renderHud(baseCtx({ layout: 'normal' }));
  assert.ok(plain.startsWith('[Always Ask] K3'));
});

test('goal badge leaves the full speed segment in place', () => {
  const goal = { status: 'active', turnsUsed: 3 };
  // Idle turn: TTFT tails the speed, goal or not.
  const [idle] = renderHud(baseCtx({ metrics: { tps: 47, ttftMs: 1300, goal } }));
  assert.ok(idle.includes('⚡ 47 t/s'));
  assert.ok(idle.includes('TTFT'));
  // Running turn: the badge renders no clock, so the gen ticker shows.
  const [running] = renderHud(baseCtx({
    metrics: { tps: 47, ttftMs: 1300, goal, turnStartedAt: NOW - 3000 },
  }));
  assert.ok(running.includes('⚡ 47 t/s · gen 3s'));
  // Compact tier keeps the ticker too.
  const [compact] = renderHud(baseCtx({
    layout: 'compact',
    metrics: { tps: 47, ttftMs: 1300, goal, turnStartedAt: NOW - 3000 },
  }));
  assert.ok(compact.split(' │ ').includes('⚡ 47 · gen 3s'));
  // Compaction states show as well.
  const [compacted] = renderHud(baseCtx({
    metrics: { tps: 47, ttftMs: 1300, goal, compactionMs: 12_000 },
  }));
  assert.ok(compacted.includes('compacted 12s'));
  const [compacting] = renderHud(baseCtx({
    metrics: { tps: 47, ttftMs: 1300, goal, compactingSince: NOW - 5000 },
  }));
  assert.ok(compacting.includes('compacting 5s'));
  // No goal: same behavior.
  const [cleared] = renderHud(baseCtx({
    metrics: { tps: 47, ttftMs: 1300, turnStartedAt: NOW - 3000 },
  }));
  assert.ok(cleared.includes('⚡ 47 t/s · gen 3s'));
});

test('goal badge colors: the three states differ only in color', () => {
  const goal = { status: 'active', turnsUsed: 1 };
  const [line] = renderHud(baseCtx({ color: true, metrics: { goal } }));
  // active: primary-blue word, brackets/turns in the default foreground
  assert.ok(line.includes('[\x1b[38;2;137;180;250mgoal\x1b[0m 1 turn]'), line);
  const [blocked] = renderHud(baseCtx({
    color: true,
    metrics: { goal: { ...goal, status: 'blocked' } },
  }));
  // blocked: same shape as active, warning-colored word
  assert.ok(blocked.includes('[\x1b[38;2;250;179;135mgoal\x1b[0m 1 turn]'), blocked);
  const [paused] = renderHud(baseCtx({
    color: true,
    metrics: { goal: { ...goal, status: 'paused' } },
  }));
  // paused: the whole badge goes muted
  assert.ok(paused.includes('\x1b[38;2;147;153;178m[goal 1 turn]\x1b[0m'), paused);
});

test('fleet speed shows total, head count and per-agent average', () => {
  const metrics = { tps: 25, tpsTotal: 305, tpsAgents: 12, activeAgents: 12, ttftMs: 1300 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 305 t/s (12 agents @25) · TTFT 1.3s'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 305 (12@25)'));
  // A fleet is never painted as stale.
  const [colored] = renderHud(baseCtx({ layout: 'normal', color: true, metrics }));
  assert.ok(!colored.includes('\x1b[38;2;147;153;178m⚡'));
});

test('fleet head count names the main agent when it feeds the figures', () => {
  // While the main agent also has fresh samples (it just launched the swarm,
  // or is streaming alongside it), a bare "12 agents" would read as
  // "12 subagents" — label it "main+11" instead.
  const metrics = {
    tps: 25, tpsTotal: 305, tpsAgents: 12, activeAgents: 12,
    mainSpeed: true, mainActive: true, ttftMs: 1300,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 305 t/s (main+11 agents @25) · TTFT 1.3s'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 305 (main+11@25)'));
  // The gen ticker head count follows the same labeling.
  const ticking = { tps: null, ttftMs: null, turnStartedAt: NOW - 3000, activeAgents: 106, mainActive: true };
  const [line] = renderHud(baseCtx({ layout: 'normal', metrics: ticking }));
  assert.ok(line.includes('⚡ -- t/s · gen 3s (main+105 agents)'));
});

test('fleet speed head count matches the agents feeding the total', () => {
  // An agent with a request in flight but no speed sample yet stays in
  // activeAgents but not in the parenthetical count.
  const metrics = { tps: 62, tpsTotal: 124, tpsAgents: 2, activeAgents: 3 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 124 t/s (2 agents @62)'));
  // A single reading renders as a solo speed, not a one-agent "fleet".
  const solo = { tps: 68, tpsTotal: 68, tpsAgents: 1, activeAgents: 2 };
  const [line] = renderHud(baseCtx({ layout: 'normal', metrics: solo }));
  assert.ok(line.includes('⚡ 68 t/s'));
  assert.ok(!line.includes('agents'));
});

test('live gen ticker replaces TTFT while the turn runs', () => {
  const metrics = { tps: 47, ttftMs: 1300, turnStartedAt: NOW - 3000 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 47 t/s · gen 3s'));
  assert.ok(!normal.includes('TTFT'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 47 · gen 3s'));
  // Past the one-minute mark the seconds keep ticking, so the timer never
  // looks static: exactly 60s renders "1m0s", and minutes carry the remainder.
  const [minute] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { ...metrics, turnStartedAt: NOW - 60_000 },
  }));
  assert.ok(minute.includes('gen 1m0s'));
  const [long] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { ...metrics, turnStartedAt: NOW - (4 * 60_000 + 5_000) },
  }));
  assert.ok(long.includes('gen 4m5s'));
});

test('gen ticker carries the head count for fleets without speed samples', () => {
  const [line] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: null, ttftMs: null, turnStartedAt: NOW - 3000, activeAgents: 106 },
  }));
  assert.ok(line.includes('⚡ -- t/s · gen 3s (106 agents)'));
  const [solo] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: null, ttftMs: null, turnStartedAt: NOW - 3000, activeAgents: 1 },
  }));
  assert.ok(solo.includes('⚡ -- t/s · gen 3s │'));
  assert.ok(!solo.includes('agents'));
});

test('settled gen total holds the gen tail until the next live timer', () => {
  // After the cascade settles, the total span since the user's prompt stays
  // on display (the tower-run answer to "how long did that take") in the
  // normal color.
  const metrics = { tps: 47, ttftMs: 1300, genSettledMs: 83 * 60_000 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 47 t/s · gen 1h23m'));
  assert.ok(!normal.includes('TTFT'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 47 · gen 1h23m'));

  // Without a speed reading the settled total sits in the gen slot while the
  // speed slot keeps its placeholder.
  const [solo] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: null, ttftMs: 1300, genSettledMs: 5000 },
  }));
  assert.ok(solo.includes('⚡ -- t/s · gen 5s │'));
  assert.ok(!solo.includes('TTFT'));

  // The frozen value never competes with a live timer or a fresh compaction.
  const [live] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: 47, ttftMs: 1300, turnStartedAt: NOW - 3000, genSettledMs: 83 * 60_000 },
  }));
  assert.ok(live.includes('⚡ 47 t/s · gen 3s'));
  assert.ok(!live.includes('1h23m'));
  const [compacted] = renderHud(baseCtx({
    layout: 'normal',
    metrics: { tps: 47, ttftMs: 1300, compactionMs: 30_000, genSettledMs: 83 * 60_000 },
  }));
  assert.ok(compacted.includes('⚡ 47 t/s · compacted 30s'));
  assert.ok(!compacted.includes('1h23m'));
});

test('settled gen figures stay bright long after the settle instant', () => {
  const cache = { hitRate: 0.9 };
  const [hot] = renderHud(baseCtx({
    layout: 'normal', color: true,
    metrics: { tps: 47, tpsStale: false, ttftMs: 1300, cache, genSettledMs: 83 * 60_000, genSettledAt: NOW - 60_000 },
  }));
  assert.ok(hot.includes('⚡ 47 t/s · gen 1h23m'));
  assert.ok(!hot.includes('\x1b[38;2;147;153;178m'));

  const [hoursLater] = renderHud(baseCtx({
    layout: 'normal', color: true,
    metrics: { tps: 47, tpsStale: false, ttftMs: 1300, cache, genSettledMs: 83 * 60_000, genSettledAt: NOW - 3_600_000 },
  }));
  assert.ok(hoursLater.includes('⚡ 47 t/s · gen 1h23m'));
  assert.ok(!hoursLater.includes('\x1b[38;2;147;153;178m'));

  const [compact] = renderHud(baseCtx({
    layout: 'compact', color: true,
    metrics: { tps: 47, tpsStale: false, cache, genSettledMs: 5000, genSettledAt: NOW - 3_600_000 },
  }));
  assert.ok(compact.includes('⚡ 47 · gen 5s'));
  assert.ok(!compact.includes('\x1b[38;2;147;153;178m'));

  // The speed placeholder dims on its own; the settled gen figure beside it stays bright.
  const [solo] = renderHud(baseCtx({
    layout: 'normal', color: true,
    metrics: { tps: null, ttftMs: 1300, cache, genSettledMs: 5000, genSettledAt: NOW - 3_600_000 },
  }));
  assert.ok(solo.includes('\x1b[38;2;147;153;178m⚡ -- t/s\x1b[0m · gen 5s │'));
});

test('finished compaction duration stays bright long after it closed', () => {
  const cache = { hitRate: 0.9 };
  const [hoursLater] = renderHud(baseCtx({
    layout: 'normal', color: true,
    metrics: { tps: 47, tpsStale: false, ttftMs: 1300, cache, compactionMs: 30_000, compactedAt: NOW - 3_600_000 },
  }));
  assert.ok(hoursLater.includes('⚡ 47 t/s · compacted 30s'));
  assert.ok(!hoursLater.includes('\x1b[38;2;147;153;178m'));

  const [solo] = renderHud(baseCtx({
    layout: 'normal', color: true,
    metrics: { tps: null, ttftMs: null, cache, compactionMs: 30_000, compactedAt: NOW - 3_600_000 },
  }));
  assert.ok(solo.includes('\x1b[0m · compacted 30s'));
});

test('fleet gen ticker appends after · to the fleet speed format', () => {
  const metrics = {
    tps: 25, tpsTotal: 305, tpsAgents: 12, activeAgents: 12, ttftMs: 1300, turnStartedAt: NOW - 3000,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 305 t/s (12 agents @25) · gen 3s'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 305 (12@25) · gen 3s'));
});

test('swarm with a single live subagent keeps the fleet style', () => {
  // The swarm has run down to its last member: main is idle and only one
  // subagent feeds the speed. A bare "45 t/s" would read like the swarm
  // never happened — keep the fleet parenthetical with a singular head.
  const metrics = {
    tps: 45, tpsTotal: 45, tpsAgents: 1, activeAgents: 1,
    swarmMode: true, mainActive: false, mainSpeed: false,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 45 t/s (1 agent @45) · gen --s'));
  assert.ok(!normal.includes('TTFT'));
});

test('swarm over: only main active falls back to the single-agent style', () => {
  // swarm_mode is still latched true, but the last subagent ended: the sole
  // live agent is main itself, so the fleet parenthetical goes away.
  const metrics = {
    tps: 45, tpsTotal: 45, tpsAgents: 1, activeAgents: 1,
    swarmMode: true, mainActive: true, mainSpeed: true, ttftMs: 1300,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 45 t/s · TTFT 1.3s'));
  assert.ok(!normal.includes('agents'));
});

test('non-swarm single subagent keeps the single-agent style', () => {
  const metrics = {
    tps: 45, tpsTotal: 45, tpsAgents: 1, activeAgents: 1,
    swarmMode: false, ttftMs: 1300,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 45 t/s · TTFT 1.3s'));
  assert.ok(!normal.includes('agents'));
});

test('swarm with two subagents renders the fleet style verbatim', () => {
  const metrics = {
    tps: 45, tpsTotal: 90, tpsAgents: 2, activeAgents: 2,
    swarmMode: true, mainActive: false, mainSpeed: false, ttftMs: 1300,
  };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.equal(
    normal,
    '[Always Ask] [swarm] K3 │ kimi-code-hud git:(main*) │ ⚡ 90 t/s (2 agents @45) · TTFT 1.3s │ Cache --% │ 5h ███        31% ~2h18m · 7d ██         25% ~3d2h',
  );
});

test('gen ticker keeps the head count for a swarm down to one subagent', () => {
  const [lone] = renderHud(baseCtx({
    layout: 'normal',
    metrics: {
      tps: null, ttftMs: null, turnStartedAt: NOW - 3000,
      activeAgents: 1, swarmMode: true, mainActive: false,
    },
  }));
  assert.ok(lone.includes('⚡ -- t/s · gen 3s (1 agent)'));
  // Two live subagents still label the fleet.
  const [pair] = renderHud(baseCtx({
    layout: 'normal',
    metrics: {
      tps: null, ttftMs: null, turnStartedAt: NOW - 3000,
      activeAgents: 2, swarmMode: true, mainActive: false,
    },
  }));
  assert.ok(pair.includes('⚡ -- t/s · gen 3s (2 agents)'));
  // Main-only after the swarm: the ticker goes solo again.
  const [mainOnly] = renderHud(baseCtx({
    layout: 'normal',
    metrics: {
      tps: null, ttftMs: null, turnStartedAt: NOW - 3000,
      activeAgents: 1, swarmMode: true, mainActive: true,
    },
  }));
  assert.ok(mainOnly.includes('⚡ -- t/s · gen 3s │'));
  assert.ok(!mainOnly.includes('agents'));
});

test('compact layout keeps the fleet head count for a lone swarm subagent', () => {
  const [line] = renderHud(baseCtx({
    layout: 'compact',
    metrics: {
      tps: 45, tpsTotal: 45, tpsAgents: 1, activeAgents: 1,
      swarmMode: true, mainActive: false, mainSpeed: false,
    },
  }));
  assert.ok(line.includes('⚡ 45 (1@45)'));
});

test('live compaction takes the tail after · and hides TTFT', () => {
  const metrics = { tps: 47, ttftMs: 1300, compactingSince: NOW - 14_000 };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(normal.includes('⚡ 47 t/s · compacting 14s'));
  assert.ok(!normal.includes('TTFT'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 47 · compacting 14s'));
});

test('finished compaction holds the tail bright in every layout', () => {
  const metrics = { tps: 47, ttftMs: 1300, compactionMs: 30_000, cache: { hitRate: 0.9 } };
  const [normal] = renderHud(baseCtx({ layout: 'normal', metrics, color: true }));
  assert.ok(normal.includes('⚡ 47 t/s · compacted 30s'));
  assert.ok(!normal.includes('\x1b[38;2;147;153;178m'));
  assert.ok(!normal.includes('TTFT'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('⚡ 47 · compacted 30s'));
  // Without TPS the speed placeholder still holds beside compacted.
  const [noTps] = renderHud(baseCtx({ layout: 'compact', metrics: { ...metrics, tps: null } }));
  assert.ok(noTps.includes('⚡ -- t/s · compacted 30s'));
});

test('gen timer takes the tail back from a finished compaction', () => {
  const metrics = {
    tps: 47, ttftMs: 1300,
    turnStartedAt: NOW - 60_000, compactionMs: 30_000,
  };
  const [line] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(line.includes('⚡ 47 t/s · gen 1m0s'));
  assert.ok(!line.includes('compacted'));
});

test('task badges render between model and project in the upstream slot order', () => {
  const metrics = { tps: 47, tasks: { bash: 1, agents: 2 } };
  const [line] = renderHud(baseCtx({ layout: 'normal', metrics }));
  assert.ok(line.includes('[1 task running] [2 agents running]'));
  // Upstream slot order is model → tasks → cwd/git.
  assert.ok(line.indexOf('K3') < line.indexOf('[1 task running]'));
  assert.ok(line.indexOf('[1 task running]') < line.indexOf('kimi-code-hud git:(main*)'));
  const [compact] = renderHud(baseCtx({ layout: 'compact', metrics }));
  assert.ok(compact.includes('[1 task running] [2 agents running]'));
});

test('task badges pluralize, hide at zero and paint primary blue', () => {
  const [both] = renderHud(baseCtx({ metrics: { tasks: { bash: 2, agents: 1 } } }));
  assert.ok(both.includes('[2 tasks running] [1 agent running]'));

  const [none] = renderHud(baseCtx({ metrics: { tasks: { bash: 0, agents: 0 } } }));
  assert.ok(!none.includes('running]'));

  const [missing] = renderHud(baseCtx({ metrics: { tps: 47 } }));
  assert.ok(!missing.includes('running]'));

  const [colored] = renderHud(baseCtx({
    color: true,
    metrics: { tasks: { bash: 1, agents: 0 } },
  }));
  assert.ok(colored.includes('\x1b[38;2;137;180;250m[1 task running]\x1b[0m'));
});

// --- H02: quota age contract ------------------------------------------------

test('quota one tick past the TTL dims without the [stale] marker (aging tier)', () => {
  const aging = {
    fetchedAt: NOW - QUOTA_TTL_MS - 1,
    weekly: { used: 25, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
    windows: [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  };
  // Monochrome: the text reads unchanged — the aging tier deliberately has
  // no text marker, because the first frame after a few minutes away would
  // otherwise always cry wolf.
  const [plain] = renderHud(baseCtx({ layout: 'normal', color: false, quota: aging }));
  assert.ok(plain.includes('5h ███        31% ~2h18m · 7d ██         25% ~3d2h'));
  assert.ok(!plain.includes('[stale]'));
  // Color: the segment dims piecewise — muted label and figures around a
  // self-styled dim gauge whose track strip stays visible.
  const [ansi] = renderHud(baseCtx({ layout: 'normal', color: true, quota: aging }));
  assert.match(
    ansi,
    /\x1b\[38;2;147;153;178m5h \x1b\[0m\x1b\[38;2;147;153;178m███\x1b\[0m\x1b\[48;2;69;71;90m {7}\x1b\[0m\x1b\[38;2;147;153;178m 31% ~2h18m\x1b\[0m/,
  );
  assert.ok(!ansi.includes('[stale]'));
});

test('quota past the one-hour mark gains the plain [stale] marker', () => {
  const marked = {
    fetchedAt: NOW - QUOTA_STALE_MARK_MS - 1,
    weekly: { used: 25, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
    windows: [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  };
  // Monochrome: the marker alone tells the reader the figures are old.
  const [plain] = renderHud(baseCtx({ layout: 'normal', color: false, quota: marked }));
  assert.ok(plain.includes('5h ███        31% ~2h18m · 7d ██         25% ~3d2h [stale]'));
  // Color: same piecewise dim; the marker joins as its own muted tail.
  const [ansi] = renderHud(baseCtx({ layout: 'normal', color: true, quota: marked }));
  assert.match(
    ansi,
    /\x1b\[38;2;147;153;178m7d \x1b\[0m\x1b\[38;2;147;153;178m██\x1b\[0m\x1b\[48;2;69;71;90m {8}\x1b\[0m\x1b\[38;2;147;153;178m 25% ~3d2h\x1b\[0m\x1b\[38;2;147;153;178m \[stale\]\x1b\[0m/,
  );
});

test('quota age tiers hold at the exact boundaries', () => {
  const windows = [{ label: '5h', used: 31, limit: 100 }];
  const at = (age) => renderHud(baseCtx({
    layout: 'compact',
    quota: { fetchedAt: NOW - age, weekly: null, windows },
  }))[0];
  // =TTL: fresh — normal brightness, no marker, no dim.
  const fresh = at(QUOTA_TTL_MS);
  assert.ok(fresh.includes('5h 31%'));
  assert.ok(!fresh.includes('[stale]'));
  assert.ok(!fresh.includes('\x1b[38;2;147;153;178m5h'));
  // TTL+1 and =1h: aging — dimmed without the marker.
  assert.ok(!at(QUOTA_TTL_MS + 1).includes('[stale]'));
  const hourOld = at(QUOTA_STALE_MARK_MS);
  assert.ok(hourOld.includes('5h 31%'));
  assert.ok(!hourOld.includes('[stale]'));
  // 1h+1: marked stale.
  assert.ok(at(QUOTA_STALE_MARK_MS + 1).includes('5h 31% [stale]'));
  // =7d: still usable, with the marker (detailed in the tests below).
  assert.ok(at(QUOTA_STALE_MAX_MS).includes('5h 31% [stale]'));
  // 7d+1: hidden entirely (detailed in the tests below).
  assert.ok(!at(QUOTA_STALE_MAX_MS + 1).includes('5h'));
});

test('seven-day-old quota no longer renders identically to fresh quota', () => {
  // The review repro: identical numbers, fetchedAt moved back seven days.
  const weekOld = {
    fetchedAt: NOW - 7 * 24 * 60 * 60 * 1000,
    weekly: { used: 25, limit: 100, resetAt: '2026-08-02T12:00:00Z' },
    windows: [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  };
  const [fresh] = renderHud(baseCtx({ layout: 'compact' }));
  const [old] = renderHud(baseCtx({ layout: 'compact', quota: weekOld }));
  assert.notEqual(fresh, old);
  assert.ok(old.includes('[stale]'));
  assert.ok(!fresh.includes('[stale]'));
});

test('quota past the one-week ceiling is hidden entirely', () => {
  const hardExpired = {
    fetchedAt: NOW - QUOTA_STALE_MAX_MS - 1,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
  };
  const [line] = renderHud(baseCtx({ layout: 'normal', quota: hardExpired }));
  assert.doesNotMatch(line, /5h|7d|█|░/);
  assert.ok(line.includes('[Always Ask] K3'));
});

test('quota at exactly the stale ceiling is still usable with the marker', () => {
  const boundary = {
    fetchedAt: NOW - QUOTA_STALE_MAX_MS,
    weekly: null,
    windows: [{ label: '5h', used: 31, limit: 100, resetAt: '2026-07-30T12:18:00Z' }],
  };
  const [line] = renderHud(baseCtx({ layout: 'compact', quota: boundary }));
  assert.ok(line.includes('5h 31% ~2h18m [stale]'));
});

test('future-stamped quota: small clock skew stays fresh, big rollback hides', () => {
  const windows = [{ label: '5h', used: 31, limit: 100 }];
  const nearFuture = { fetchedAt: NOW + 60_000, weekly: null, windows };
  const [fresh] = renderHud(baseCtx({ layout: 'compact', quota: nearFuture }));
  assert.ok(fresh.includes('5h 31%'));
  assert.ok(!fresh.includes('[stale]'));

  const rolledBack = { fetchedAt: NOW + QUOTA_CLOCK_SKEW_MS + 60_000, weekly: null, windows };
  const [hidden] = renderHud(baseCtx({ layout: 'compact', quota: rolledBack }));
  assert.doesNotMatch(hidden, /5h/);
});

test('quota without a usable fetchedAt renders nothing', () => {
  const [line] = renderHud(baseCtx({
    layout: 'normal',
    quota: { weekly: { used: 1, limit: 2 }, windows: [] },
  }));
  assert.doesNotMatch(line, /5h|7d/);
});

test('provider usage windows share the quota gauge presentation', () => {
  const windows = [
    { label: '5h', usedRatio: 0.24, resetAt: '2026-07-30T12:18:00Z' },
    { label: '7d', usedRatio: 0.10, resetAt: '2026-08-02T12:00:00Z' },
    { label: 'mo', usedRatio: 0.02, resetAt: null },
  ];
  const [line] = renderHud(baseCtx({
    quota: null,
    providerUsage: { kind: 'windows', label: 'OpenCode Go', windows },
  }));
  // Same gauge bar as the managed quota segment: width-10 track, one block
  // per 10% used.
  assert.ok(line.endsWith(
    ' │ OpenCode Go 5h ██         24% ~2h18m · 7d █          10% ~3d2h · mo            2.0%',
  ));

  const [compact] = renderHud(baseCtx({
    layout: 'compact',
    quota: null,
    providerUsage: { kind: 'windows', label: 'OpenCode Go', windows },
  }));
  // Compact drops the bar, like quota windows.
  assert.ok(compact.endsWith(' │ OpenCode Go 5h 24% ~2h18m · 7d 10% ~3d2h · mo 2.0%'));
  assert.doesNotMatch(compact, /█/);

  const [stale] = renderHud(baseCtx({
    color: true,
    quota: null,
    providerUsage: {
      kind: 'windows', label: 'OpenCode Go', stale: true,
      windows: [{ label: '5h', usedRatio: 0.5, resetAt: null }],
    },
  }));
  // Stale dims brand, label, bar and figures separately, like stale quota.
  assert.match(stale, /\x1b\[38;2;147;153;178mOpenCode Go\x1b\[0m/);
  assert.match(stale, /\x1b\[38;2;147;153;178m5h \x1b\[0m/);
  assert.match(stale, /\x1b\[38;2;147;153;178m 50%\x1b\[0m/);

  const [invalid] = renderHud(baseCtx({
    quota: null,
    providerUsage: { kind: 'windows', label: 'OpenCode Go', windows: [{ label: '5h' }] },
  }));
  assert.doesNotMatch(invalid, /OpenCode Go/);
});
