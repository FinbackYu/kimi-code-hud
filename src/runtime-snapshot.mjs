import fs from 'node:fs';

import { readQuotaCache } from './quota.mjs';

function canRead(deadline, clock) {
  return !Number.isFinite(deadline) || clock() < deadline;
}

function readText(filePath, deadline, clock) {
  if (!canRead(deadline, clock)) return null;
  try { return fs.readFileSync(filePath, 'utf8'); } catch { return null; }
}

function parseHudConfig(text) {
  if (typeof text !== 'string') return {};
  try {
    const config = JSON.parse(text);
    return config && typeof config === 'object' && !Array.isArray(config) ? config : {};
  } catch {
    return {};
  }
}

/** Read each render-time config/cache source at most once for this frame. */
export function captureRuntimeSnapshot({
  paths,
  deadline = Infinity,
  clock = Date.now,
} = {}) {
  const hudConfigText = readText(paths.configPath, deadline, clock);
  const configTomlText = readText(paths.configTomlPath, deadline, clock);
  const tuiTomlText = readText(paths.tuiTomlPath, deadline, clock);
  const quota = canRead(deadline, clock) ? readQuotaCache(paths.quotaCachePath) : null;
  return {
    hudConfig: parseHudConfig(hudConfigText),
    configTomlText: configTomlText ?? '',
    tuiTomlText: tuiTomlText ?? '',
    quota,
  };
}

export function layoutFromSnapshot(snapshot, env = process.env) {
  const override = env.KIMI_HUD_LAYOUT;
  if (override === 'compact' || override === 'normal') return override;
  const layout = snapshot?.hudConfig?.layout;
  return layout === 'compact' || layout === 'normal'
    ? layout
    : 'normal';
}

export const QUOTA_WINDOW_MODES = Object.freeze(['5h/mo', '5h/7d', '5h/7d/mo']);

const isQuotaWindowMode = (value) => QUOTA_WINDOW_MODES.includes(value);

/** Companion quota windows on plans reporting both weekly and monthly limits.
 * Env KIMI_HUD_QUOTA_WINDOWS beats config.json quotaWindows; unknown values fall
 * through to config. Legacy showMonthlyQuota / KIMI_HUD_SHOW_MONTHLY_QUOTA map
 * to 5h/mo (true / 1) or 5h/7d (false / 0). Default is 5h/mo; render.mjs falls
 * back when a plan lacks one of the selected windows. */
export function quotaWindowsFromSnapshot(snapshot, env = process.env) {
  if (isQuotaWindowMode(env.KIMI_HUD_QUOTA_WINDOWS)) return env.KIMI_HUD_QUOTA_WINDOWS;
  const configured = snapshot?.hudConfig?.quotaWindows;
  if (isQuotaWindowMode(configured)) return configured;
  const legacyEnv = env.KIMI_HUD_SHOW_MONTHLY_QUOTA;
  if (legacyEnv === '1') return '5h/mo';
  if (legacyEnv === '0') return '5h/7d';
  const legacy = snapshot?.hudConfig?.showMonthlyQuota;
  if (legacy === true) return '5h/mo';
  if (legacy === false) return '5h/7d';
  return '5h/mo';
}

/** Permission badge wording: 'official' mirrors the host's 0.40.0+
 * permission-mode display names (Always Ask / Ask When Needed / Never Ask)
 * and is the default; 'short' keeps the historical compact badges. Env
 * beats config.json; unknown values fall through to the next source. */
export function permissionNamesFromSnapshot(snapshot, env = process.env) {
  const override = env.KIMI_HUD_PERMISSION_NAMES;
  if (override === 'official' || override === 'short') return override;
  const configured = snapshot?.hudConfig?.permissionNames;
  if (configured === 'official' || configured === 'short') return configured;
  return 'official';
}

export function colorFromEnv(env = process.env) {
  return !env.KIMI_HUD_NO_COLOR && !env.NO_COLOR;
}
