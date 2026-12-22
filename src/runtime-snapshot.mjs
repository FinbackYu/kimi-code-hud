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

/** Monthly quota beside a weekly window is opt-in. Env 1/0 beats config.json;
 * unknown values fall through to config, whose default keeps triple plans at
 * 5h/7d. Plans without a weekly window keep their monthly window regardless. */
export function showMonthlyQuotaFromSnapshot(snapshot, env = process.env) {
  const override = env.KIMI_HUD_SHOW_MONTHLY_QUOTA;
  if (override === '1') return true;
  if (override === '0') return false;
  return snapshot?.hudConfig?.showMonthlyQuota === true;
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
