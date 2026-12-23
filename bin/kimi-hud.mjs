#!/usr/bin/env node
// Thin command router. Rendering is the data plane (render-runtime.mjs);
// config mutation is the control plane (management-service.mjs).

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  collectDoctorReport,
  doctorExitCode,
  formatDoctorReport,
} from '../src/doctor.mjs';
import {
  disableHud,
  enableHud,
  installHud,
  uninstallHud,
} from '../src/management-service.mjs';
import { scrubLegacySessionCaches } from '../src/housekeeping.mjs';
import { resolveRuntimePaths } from '../src/paths.mjs';
import { refreshProviderUsage } from '../src/provider-usage.mjs';
import { refreshQuota, resolveQuotaEndpoints } from '../src/quota.mjs';
import { renderStatusLine } from '../src/render-runtime.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const HOOK_SCRIPT_PATH = path.join(
  path.dirname(SCRIPT_PATH),
  '..',
  'hooks',
  'sync-status-line.mjs',
);
const RUNTIME_PATHS = resolveRuntimePaths();
const COMMAND_CONTEXT = {
  scriptPath: SCRIPT_PATH,
  hookScriptPath: HOOK_SCRIPT_PATH,
  paths: RUNTIME_PATHS,
  stdout: process.stdout,
};

const HELP = `kimi-code-hud — custom status line for Kimi Code CLI

Usage:
  kimi-code-hud                  render the status line (reads JSON from stdin)
  kimi-code-hud --install        register in ~/.kimi-code/tui.toml (+ self-heal hook)
  kimi-code-hud --uninstall      remove from ~/.kimi-code/tui.toml (+ the hook)
  kimi-code-hud --on             re-enable: write the command back (+ ensure the hook)
  kimi-code-hud --off            switch off (reversible): strip the command, hook stays dormant
  kimi-code-hud --refresh-quota  refresh the quota cache (internal, silent)
  kimi-code-hud --refresh-provider-usage <provider> [fingerprint]
                                refresh provider usage (internal, silent)
  kimi-code-hud --doctor        read-only diagnostics: paths, install state,
                                caches, refresh backoff (no network, no fixes)
  kimi-code-hud --doctor --share
                                same report with personal paths replaced by
                                logical labels and unknown absolute paths
                                hidden — safe to paste into issues
  kimi-code-hud --clean-legacy-caches
                                rewrite legacy session caches that may still
                                hold wire content into the content-free
                                format (HUD caches only, bounded)
  kimi-code-hud --help          show this help

Config: ~/.kimi-code-hud/config.json  {"layout":"compact|normal","quotaWindows":"5h/mo"}
Env:    KIMI_CODE_HOME overrides ~/.kimi-code; KIMI_HUD_HOME overrides ~/.kimi-code-hud.
        KIMI_HUD_LAYOUT overrides config; NO_COLOR / KIMI_HUD_NO_COLOR disable colors.
        KIMI_HUD_QUOTA_WINDOWS=5h/mo|5h/7d|5h/7d/mo picks companion windows (default 5h/mo;
        legacy KIMI_HUD_SHOW_MONTHLY_QUOTA 1/0 maps to 5h/mo or 5h/7d).
        KIMI_HUD_THEME=dark|light pins the badge palette (default: tui.toml's
        theme, with auto resolved via COLORFGBG, falling back to dark).
`;

function adminFailure(action, err) {
  const detail = err instanceof Error && err.message ? `: ${err.message}` : '';
  try { process.stderr.write(`kimi-code-hud: ${action} failed${detail}\n`); } catch { /* ignore */ }
  return 1;
}

async function renderMain() {
  try {
    const result = await renderStatusLine({
      scriptPath: SCRIPT_PATH,
      paths: RUNTIME_PATHS,
    });
    if (result.line !== null) process.stdout.write(`${result.line}\n`);
    return result.exitCode;
  } catch {
    // Rendering is fail-open: diagnostics never leak into the status line.
    try { process.stdout.write('kimi-code-hud\n'); } catch { /* ignore */ }
    return 0;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(HELP);
    return 0;
  }
  if (args.includes('--doctor')) {
    // Read-only by contract: collects facts, prints the report, never fixes,
    // refreshes or touches the network. Exit 0 = healthy, 1 = attention.
    const report = collectDoctorReport({
      paths: RUNTIME_PATHS,
      env: process.env,
      scriptPath: SCRIPT_PATH,
    });
    process.stdout.write(formatDoctorReport(report, { shareable: args.includes('--share') }));
    return doctorExitCode(report);
  }
  if (args.includes('--clean-legacy-caches')) {
    // Explicit cleanup entry, separate from the read-only doctor: migrates
    // every recognized session cache to the content-free shape without
    // waiting for its session to reopen or for the retention window.
    // Touches HUD-owned caches only; never reads or writes host files.
    try {
      const counts = scrubLegacySessionCaches({
        hudDir: RUNTIME_PATHS.hudDir,
        sessionStateDir: RUNTIME_PATHS.sessionStateDir,
      });
      process.stdout.write(
        `kimi-code-hud: legacy cache cleanup: ${counts.scanned} scanned, `
        + `${counts.cleaned} migrated, ${counts.removed} corrupt removed\n`,
      );
    } catch (err) {
      return adminFailure('legacy cache cleanup', err);
    }
    return 0;
  }
  if (args.includes('--refresh-quota')) {
    try {
      // Region resolution reads config.toml here only — the detached refresh
      // is off the render hot path, so this is the one place it may happen.
      const endpoints = resolveQuotaEndpoints({
        env: process.env,
        configPath: RUNTIME_PATHS.configTomlPath,
        kimiHome: RUNTIME_PATHS.kimiHome,
      });
      await refreshQuota({
        credentialsPath: endpoints.credentialsPath,
        url: endpoints.url,
        cachePath: RUNTIME_PATHS.quotaCachePath,
        lockPath: RUNTIME_PATHS.quotaLockPath,
        statePath: RUNTIME_PATHS.quotaRefreshStatePath,
        lockToken: process.env.KIMI_HUD_QUOTA_LOCK_TOKEN,
      });
    } catch {
      // Detached refresh is silent by contract.
    }
    return 0;
  }
  const providerUsageIndex = args.indexOf('--refresh-provider-usage');
  if (providerUsageIndex !== -1) {
    try {
      await refreshProviderUsage({
        provider: args[providerUsageIndex + 1],
        expectedFingerprint: args[providerUsageIndex + 2] || null,
        configPath: RUNTIME_PATHS.configTomlPath,
        providerUsageDir: RUNTIME_PATHS.providerUsageDir,
        lockToken: process.env.KIMI_HUD_PROVIDER_USAGE_LOCK_TOKEN || null,
      });
    } catch {
      // Detached refresh is silent by contract.
    }
    return 0;
  }
  const actions = [
    ['--install', 'install', installHud],
    ['--uninstall', 'uninstall', uninstallHud],
    ['--on', 'enable', enableHud],
    ['--off', 'disable', disableHud],
  ];
  for (const [flag, name, action] of actions) {
    if (!args.includes(flag)) continue;
    try {
      action(COMMAND_CONTEXT);
      return 0;
    } catch (err) {
      return adminFailure(name, err);
    }
  }
  return renderMain();
}

main()
  .then((code) => process.exit(code))
  .catch((err) => process.exit(adminFailure('command', err)));
