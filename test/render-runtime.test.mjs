import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';

import { renderStatusLine, RUNTIME_BUDGET_MS } from '../src/render-runtime.mjs';
import { resolveQuotaContextKey } from '../src/quota.mjs';
import {
  resolveProviderUsageTarget,
  writeProviderUsageCache,
} from '../src/provider-usage.mjs';
import {
  captureRuntimeSnapshot,
  quotaWindowsFromSnapshot,
} from '../src/runtime-snapshot.mjs';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

function makePaths() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kimi-hud-runtime-'));
  const kimiHome = path.join(root, 'kimi');
  const hudDir = path.join(root, 'hud');
  fs.mkdirSync(kimiHome, { recursive: true });
  fs.mkdirSync(hudDir, { recursive: true });
  return {
    kimiHome,
    hudDir,
    sessionsRoot: path.join(kimiHome, 'sessions'),
    configPath: path.join(hudDir, 'config.json'),
    quotaCachePath: path.join(hudDir, 'quota.json'),
    gitStatusCachePath: path.join(hudDir, 'git-status-cache.json'),
    quotaLockPath: path.join(hudDir, 'refresh.lock'),
    providerUsageDir: path.join(hudDir, 'provider-usage'),
    sessionStateDir: path.join(hudDir, 'sessions'),
    tuiTomlPath: path.join(kimiHome, 'tui.toml'),
    configTomlPath: path.join(kimiHome, 'config.toml'),
    credentialsPath: path.join(kimiHome, 'credentials.json'),
  };
}

function payload() {
  return {
    model: 'K3',
    cwd: '/tmp/project',
    gitBranch: 'main',
    permissionMode: 'manual',
    planMode: false,
    contextUsage: 0.1,
    sessionId: 'runtime-session',
    version: '0.33.0',
  };
}

function metrics() {
  return {
    tps: null,
    tpsStale: false,
    ttftMs: null,
    thinkingLevel: 'high',
    goal: null,
    modelAlias: null,
    swarmMode: false,
    cache: null,
    modelUsage: null,
    tpsTotal: null,
    tpsAgents: 0,
    activeAgents: 0,
    turnStartedAt: null,
    compactingSince: null,
    compactionMs: null,
  };
}

test('runtime snapshot reads and parses the four per-frame sources', () => {
  const paths = makePaths();
  fs.writeFileSync(paths.configPath, '{"layout":"full"}');
  fs.writeFileSync(paths.configTomlPath, '[models."K3"]\nprovider = "anthropic"\n');
  fs.writeFileSync(paths.tuiTomlPath, 'theme = "light"\n');
  fs.writeFileSync(paths.quotaCachePath, JSON.stringify({
    version: 3,
    contextKey: '0123456789abcdef',
    fetchedAt: 1,
    weekly: null,
    windows: [],
  }));
  const snapshot = captureRuntimeSnapshot({ paths, clock: () => 0 });
  assert.equal(snapshot.hudConfig.layout, 'full');
  assert.match(snapshot.configTomlText, /anthropic/);
  assert.match(snapshot.tuiTomlText, /light/);
  assert.equal(snapshot.quota.fetchedAt, 1);
});

test('quotaWindows preference defaults to 5h/mo with env, config and legacy switch precedence', () => {
  assert.equal(quotaWindowsFromSnapshot(null, {}), '5h/mo');
  assert.equal(quotaWindowsFromSnapshot({ hudConfig: {} }, {}), '5h/mo');
  assert.equal(quotaWindowsFromSnapshot({ hudConfig: { quotaWindows: '5h/7d' } }, {}), '5h/7d');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { quotaWindows: '5h/7d' } },
    { KIMI_HUD_QUOTA_WINDOWS: '5h/7d/mo' },
  ), '5h/7d/mo');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { quotaWindows: '5h/7d' } },
    { KIMI_HUD_QUOTA_WINDOWS: 'bogus' },
  ), '5h/7d');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { quotaWindows: '5h/7d' } },
    { KIMI_HUD_SHOW_MONTHLY_QUOTA: '0' },
  ), '5h/7d');
  // Legacy monthly switch mappings.
  assert.equal(quotaWindowsFromSnapshot({ hudConfig: { showMonthlyQuota: true } }, {}), '5h/mo');
  assert.equal(quotaWindowsFromSnapshot({ hudConfig: { showMonthlyQuota: false } }, {}), '5h/7d');
  assert.equal(quotaWindowsFromSnapshot({ hudConfig: { showMonthlyQuota: 'true' } }, {}), '5h/mo');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { showMonthlyQuota: false } },
    { KIMI_HUD_SHOW_MONTHLY_QUOTA: '1' },
  ), '5h/mo');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { showMonthlyQuota: true } },
    { KIMI_HUD_SHOW_MONTHLY_QUOTA: '0' },
  ), '5h/7d');
  assert.equal(quotaWindowsFromSnapshot(
    { hudConfig: { showMonthlyQuota: true } },
    { KIMI_HUD_SHOW_MONTHLY_QUOTA: 'bogus' },
  ), '5h/mo');
});

test('runtime snapshot skips the remaining sources once the deadline is spent', () => {
  const paths = makePaths();
  fs.writeFileSync(paths.configPath, '{"layout":"full"}');
  fs.writeFileSync(paths.configTomlPath, '[models."K3"]\nprovider = "anthropic"\n');
  fs.writeFileSync(paths.tuiTomlPath, 'theme = "light"\n');
  fs.writeFileSync(paths.quotaCachePath, JSON.stringify({
    version: 3,
    contextKey: '0123456789abcdef',
    fetchedAt: 1,
    weekly: null,
    windows: [],
  }));
  const times = [50, 150, 200, 250];
  const snapshot = captureRuntimeSnapshot({
    paths,
    deadline: 100,
    clock: () => times.shift() ?? 250,
  });
  assert.equal(snapshot.hudConfig.layout, 'full');
  assert.equal(snapshot.configTomlText, '');
  assert.equal(snapshot.tuiTomlText, '');
  assert.equal(snapshot.quota, null);
});

test('runtime clamps the stdin timeout to the remaining budget', async () => {
  const paths = makePaths();
  const times = [0, 120];
  let payloadOptions = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => times.shift() ?? 120,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async (options) => { payloadOptions = options; return null; },
    },
  });
  assert.equal(payloadOptions.timeoutMs, 100);
  assert.equal(result.exitCode, 0);
  assert.equal(result.line, 'kimi-code-hud');
});

test('runtime shares one deadline and skips refresh and Git when budget is gone', async () => {
  const paths = makePaths();
  const times = [0, 219, 221, 222];
  let refreshes = 0;
  let gitChecks = 0;
  let metricsDeadline = null;
  let metricsHostVersion = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => times.shift() ?? 222,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => payload(),
      captureRuntimeSnapshot: () => ({
        hudConfig: { layout: 'normal' },
        configTomlText: '',
        tuiTomlText: '',
        quota: { fetchedAt: 1, weekly: null, windows: [] },
      }),
      getMetrics: (_sessionId, options) => {
        metricsDeadline = options.deadline;
        metricsHostVersion = options.hostVersion;
        return metrics();
      },
      ensureFreshQuota: () => { refreshes += 1; },
      readGitStatus: () => { gitChecks += 1; return { branch: 'main', dirty: true }; },
    },
  });
  assert.equal(metricsDeadline, RUNTIME_BUDGET_MS);
  assert.equal(metricsHostVersion, '0.33.0');
  assert.equal(refreshes, 0);
  assert.equal(gitChecks, 0);
  assert.equal(result.exitCode, 0);
  assert.ok(result.line.includes('git:(main)'));
});

test('runtime passes context-matching quota and monthly preference to render and refresh', async () => {
  const paths = makePaths();
  const now = 1_000_000;
  const env = { NO_COLOR: '1' };
  const configText = '[models."K3"]\nprovider = "managed:kimi-code"\n';
  const contextKey = resolveQuotaContextKey({ env, configText, kimiHome: paths.kimiHome });
  const cachedQuota = {
    version: 3,
    contextKey,
    fetchedAt: now - 1_000,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
    monthly: { total: { usedRatio: 0.6 }, code: { usedRatio: 0.2 } },
  };
  let refreshOptions = null;
  let gitTimeout = null;
  let gitCachePath = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now,
    env,
    clock: () => 0,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => payload(),
      captureRuntimeSnapshot: () => ({
        hudConfig: { quotaWindows: '5h/7d/mo' },
        configTomlText: configText,
        tuiTomlText: '',
        quota: cachedQuota,
      }),
      getMetrics: () => metrics(),
      ensureFreshQuota: (options) => { refreshOptions = options; },
      readHeadBranch: () => 'main',
      readGitStatus: (_cwd, options) => {
        gitTimeout = options.timeoutMs;
        gitCachePath = options.cachePath;
        return { branch: 'main', dirty: true };
      },
    },
  });
  assert.equal(refreshOptions.cachedQuota, cachedQuota);
  assert.equal(refreshOptions.contextKey, contextKey);
  assert.equal(refreshOptions.cachePath, paths.quotaCachePath);
  assert.equal(gitTimeout, 218);
  assert.equal(gitCachePath, paths.gitStatusCachePath);
  assert.ok(result.line.includes('git:(main*)'));
  // The matching cache is shown as current quota.
  assert.ok(result.line.includes('5h ███        31%'));
  assert.ok(result.line.includes('7d ██         25%'));
  assert.match(result.line, /mo █+ +60\.0%/);
  assert.doesNotMatch(result.line, /\(kimi|code 20%/);
});

test('a [models."x".upgrade] subtable keeps provider attribution and the quota gate', async () => {
  const paths = makePaths();
  const now = 1_000_000;
  const env = { NO_COLOR: '1' };
  // Kimi Code 2.3.1 persists registry migration metadata as a nested subtable
  // beside the model's scalar keys, the same table shape the older
  // `[models."x".overrides]` subtable already uses. The model-table scan stops
  // a body at the next `[`, so the scalar keys in front must stay visible and
  // the managed provider must still open the quota gate.
  const configText = [
    '[models."K3"]',
    'provider = "managed:kimi-code"',
    'model = "k3"',
    'display_name = "K3"',
    'capabilities = [ "thinking" ]',
    '',
    '[models."K3".upgrade]',
    'model = "k3-latest"',
    'migration_markdown = "K3 retires soon; switch alias to k3-latest."',
    'retirement_at = "2026-12-01"',
    '',
    '[models."claude-opus-4-7"]',
    'provider = "anthropic"',
    'model = "claude-opus-4-7"',
    '',
    '[models."claude-opus-4-7".upgrade]',
    'model = "claude-opus-5"',
    'migration_markdown = "Move this alias to opus 5."',
    '',
  ].join('\n');
  const contextKey = resolveQuotaContextKey({ env, configText, kimiHome: paths.kimiHome });
  const cachedQuota = {
    version: 3,
    contextKey,
    fetchedAt: now - 1_000,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
  };
  let refreshOptions = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now,
    env,
    clock: () => 0,
    dependencies: {
      managedPluginDisabled: () => false,
      // No wire alias: attribution goes through the payload display string,
      // which matches the managed table's display_name.
      readPayload: async () => payload(),
      captureRuntimeSnapshot: () => ({
        hudConfig: {},
        configTomlText: configText,
        tuiTomlText: '',
        quota: cachedQuota,
      }),
      getMetrics: () => metrics(),
      ensureFreshQuota: (options) => { refreshOptions = options; },
      readGitStatus: () => ({ branch: 'main', dirty: true }),
    },
  });
  assert.equal(refreshOptions.cachedQuota, cachedQuota);
  assert.ok(result.line.includes('5h ███        31%'));
  assert.ok(result.line.includes('7d ██         25%'));
  // The sibling subtable must not leak its migration text into the footer.
  assert.equal(result.line.includes('k3-latest'), false);
  assert.equal(result.line.includes('opus 5'), false);
});

// The host reads `gitBranch` from its own Git status cache. Upstream PR #4201
// made that read asynchronous in 2.3.0, so a first frame inside a repository
// legitimately carries `null`; the HUD resolves HEAD itself for a null payload
// branch, and a payload branch still wins whenever the host supplies one.

function gitRepository(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'kimi-hud-runtime-git-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  git(['init', '--quiet', '-b', 'main']);
  git(['config', 'user.name', 'Test']);
  git(['config', 'user.email', 'test@example.org']);
  fs.writeFileSync(path.join(cwd, 'tracked.txt'), 'first\n');
  git(['add', 'tracked.txt']);
  git(['commit', '--quiet', '-m', 'initial']);
  return { cwd, git };
}

async function renderColdGitFrame(payloadOverrides, dependencies = {}) {
  const paths = makePaths();
  return renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    env: { NO_COLOR: '1' },
    clock: () => 0,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), ...payloadOverrides }),
      captureRuntimeSnapshot: () => ({
        hudConfig: { layout: 'normal' },
        configTomlText: '',
        tuiTomlText: '',
        quota: { fetchedAt: 1, weekly: null, windows: [] },
      }),
      getMetrics: () => metrics(),
      ensureFreshQuota: () => {},
      ...dependencies,
    },
  });
}

test('runtime fills a null payload branch from its own HEAD probe', async (t) => {
  const { cwd } = gitRepository(t);
  fs.writeFileSync(path.join(cwd, 'tracked.txt'), 'second\n');
  const fixture = JSON.parse(fs.readFileSync(
    path.join(FIXTURES, 'status-line-payload-cold-git.json'),
    'utf8',
  ));
  assert.equal(fixture.gitBranch, null);
  // The fixture supplies the payload shape; only cwd is replaced so the real
  // probe runs against the temporary repository. Without the fallback this
  // frame renders no Git segment at all, because a null payload branch used
  // to suppress both the branch and the dirty marker.
  const cold = await renderColdGitFrame({ ...fixture, cwd });
  assert.ok(cold.line.includes('git:(main*)'));
});

test('runtime keeps the payload branch authoritative over the probe', async (t) => {
  const { cwd } = gitRepository(t);
  fs.writeFileSync(path.join(cwd, 'tracked.txt'), 'second\n');
  let probes = 0;
  const result = await renderColdGitFrame({ gitBranch: 'main', cwd }, {
    readGitStatus: () => {
      probes += 1;
      return { branch: 'probe-branch', dirty: true };
    },
  });
  assert.equal(probes, 1);
  assert.ok(result.line.includes('git:(main*)'));
  assert.ok(!result.line.includes('probe-branch'));
});

test('runtime renders a remote-only payload branch without probing local Git', async () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(FIXTURES, 'status-line-payload-remote.json'),
    'utf8',
  ));
  let headReads = 0;
  let probes = 0;
  const result = await renderColdGitFrame(fixture, {
    readHeadBranch: (cwd) => {
      headReads += 1;
      assert.equal(cwd, fixture.cwd);
      return null;
    },
    readGitStatus: () => {
      probes += 1;
      return { branch: 'local-branch', dirty: true };
    },
  });
  assert.equal(headReads, 1);
  assert.equal(probes, 0);
  assert.ok(result.line.includes('git:(feature/remote)'));
  assert.ok(!result.line.includes('feature/remote*'));
  assert.ok(!result.line.includes('local-branch'));
});

test('runtime skips the Git probe when there is no symbolic HEAD to show', async (t) => {
  const { cwd, git } = gitRepository(t);
  git(['checkout', '--quiet', '--detach']);
  let probes = 0;
  const probe = () => { probes += 1; return { branch: 'main', dirty: true }; };
  const detached = await renderColdGitFrame({ gitBranch: null, cwd }, { readGitStatus: probe });
  assert.ok(!detached.line.includes('git:('));
  // A payload without a usable cwd cannot resolve a worktree either.
  const cwdless = await renderColdGitFrame({ gitBranch: null, cwd: '' }, { readGitStatus: probe });
  assert.ok(!cwdless.line.includes('git:('));
  assert.equal(probes, 0);
});

test('runtime hides a cache tagged for another context and refreshes with null', async () => {
  const paths = makePaths();
  const now = 1_000_000;
  const env = { NO_COLOR: '1' };
  const configText = '[models."K3"]\nprovider = "managed:kimi-code"\n';
  const expectedKey = resolveQuotaContextKey({ env, configText, kimiHome: paths.kimiHome });
  // A different (e.g. other-region / other-slot) tag: fresh-looking figures
  // that do not belong to the current context must not render as current.
  const foreignQuota = {
    version: 3,
    contextKey: expectedKey === '0123456789abcdef' ? 'fedcba9876543210' : '0123456789abcdef',
    fetchedAt: now - 1_000,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
  };
  let refreshOptions = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now,
    env,
    clock: () => 0,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => payload(),
      captureRuntimeSnapshot: () => ({
        hudConfig: {},
        configTomlText: configText,
        tuiTomlText: '',
        quota: foreignQuota,
      }),
      getMetrics: () => metrics(),
      ensureFreshQuota: (options) => { refreshOptions = options; },
    },
  });
  assert.equal(refreshOptions.cachedQuota, null); // treated as refresh-needing
  // The expected context is resolved even without a usable cache, so the
  // scheduler's ownership comparison is in force from the first frame.
  assert.equal(refreshOptions.contextKey, expectedKey);
  assert.doesNotMatch(result.line, /5h|7d/);
});

test('a same-slot credential swap hides the cache and reschedules under the new context', async () => {
  const paths = makePaths();
  const now = 1_000_000;
  const env = { NO_COLOR: '1' };
  const configText = '[models."K3"]\nprovider = "managed:kimi-code"\n';
  const credDir = path.join(paths.kimiHome, 'credentials');
  const credPath = path.join(credDir, 'kimi-code.json');
  fs.mkdirSync(credDir, { recursive: true });
  fs.writeFileSync(credPath, JSON.stringify({ access_token: 'account-a-access' }));
  const keyA = resolveQuotaContextKey({ env, configText, kimiHome: paths.kimiHome });
  const cacheA = {
    version: 3,
    contextKey: keyA,
    fetchedAt: now - 1_000,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
  };
  const runFrame = async () => {
    let refreshOptions = null;
    const result = await renderStatusLine({
      scriptPath: '/tmp/kimi-hud.mjs',
      paths,
      now,
      env,
      clock: () => 0,
      dependencies: {
        managedPluginDisabled: () => false,
        readPayload: async () => payload(),
        captureRuntimeSnapshot: () => ({
          hudConfig: {},
          configTomlText: configText,
          tuiTomlText: '',
          quota: cacheA,
        }),
        getMetrics: () => metrics(),
        ensureFreshQuota: (options) => { refreshOptions = options; },
      },
    });
    return { result, refreshOptions };
  };
  const before = await runFrame();
  assert.ok(before.result.line.includes('5h ███        31%'));
  assert.equal(before.refreshOptions.contextKey, keyA);
  assert.equal(before.refreshOptions.cachedQuota, cacheA);

  // Account B signs in over the same slot: same path, same endpoint, new
  // content. The old figures must not render and the refresh must be
  // scheduled under B's context, not A's.
  fs.writeFileSync(credPath, JSON.stringify({ access_token: 'account-b-access' }));
  const keyB = resolveQuotaContextKey({ env, configText, kimiHome: paths.kimiHome });
  assert.notEqual(keyB, keyA);
  const after = await runFrame();
  assert.doesNotMatch(after.result.line, /5h|7d/);
  assert.equal(after.refreshOptions.contextKey, keyB);
  assert.equal(after.refreshOptions.cachedQuota, null);
});

test('runtime treats a legacy untagged quota cache as absent and refreshes with null', async () => {
  const paths = makePaths();
  const now = 1_000_000;
  const env = { NO_COLOR: '1' };
  const configText = '[models."K3"]\nprovider = "managed:kimi-code"\n';
  fs.writeFileSync(paths.configTomlPath, configText);
  // Pre-H02 on-disk schema: no version, no contextKey.
  fs.writeFileSync(paths.quotaCachePath, JSON.stringify({
    fetchedAt: now - 1_000,
    weekly: { used: 25, limit: 100 },
    windows: [{ label: '5h', used: 31, limit: 100 }],
  }));
  let refreshOptions = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now,
    env,
    clock: () => 0,
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => payload(),
      getMetrics: () => metrics(),
      ensureFreshQuota: (options) => { refreshOptions = options; },
    },
  });
  assert.equal(refreshOptions.cachedQuota, null);
  assert.doesNotMatch(result.line, /5h|7d/);
});

test('runtime fails closed for a null provider without quota or provider refresh', async () => {
  const paths = makePaths();
  const cachedQuota = {
    fetchedAt: 1,
    weekly: { used: 99, limit: 100 },
    windows: [{ label: '5h', used: 99, limit: 100 }],
  };
  let quotaRefreshes = 0;
  let usageTargetResolutions = 0;
  let costTargetResolutions = 0;
  let usageRefreshes = 0;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), gitBranch: null }),
      captureRuntimeSnapshot: () => ({
        hudConfig: {}, configTomlText: '', tuiTomlText: '', quota: cachedQuota,
      }),
      getMetrics: () => metrics(),
      ensureFreshQuota: () => { quotaRefreshes += 1; },
      resolveProviderUsageTarget: () => { usageTargetResolutions += 1; return {}; },
      resolveProviderCostTarget: () => { costTargetResolutions += 1; return {}; },
      ensureFreshProviderUsage: () => { usageRefreshes += 1; },
    },
  });
  assert.equal(quotaRefreshes, 0);
  assert.equal(usageTargetResolutions, 0);
  assert.equal(costTargetResolutions, 0);
  assert.equal(usageRefreshes, 0);
  assert.doesNotMatch(result.line, /5h|7d|Balance|Session Cost/);
});

test('runtime combines cached DeepSeek balance with all-agent session cost', async () => {
  const paths = makePaths();
  const configText = `
[providers.deepseek]
type = "openai"
base_url = "https://api.deepseek.com/v1"
api_key = "redacted-runtime-credential"

[models."deepseek-chat"]
provider = "deepseek"
model = "deepseek-chat"
display_name = "DeepSeek Chat"
`;
  fs.writeFileSync(paths.configTomlPath, configText);
  fs.writeFileSync(paths.quotaCachePath, JSON.stringify({
    fetchedAt: 1,
    weekly: { used: 99, limit: 100 },
    windows: [{ label: '5h', used: 99, limit: 100 }],
  }));
  const target = resolveProviderUsageTarget({
    provider: 'deepseek', configText, providerUsageDir: paths.providerUsageDir,
  });
  writeProviderUsageCache({
    kind: 'balance',
    label: 'DeepSeek',
    available: true,
    balances: [{ currency: 'CNY', total: 110, granted: 10, toppedUp: 100 }],
  }, target, { now: 1_000 });
  let quotaRefreshes = 0;
  let usageRefresh = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now: 1_000,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), model: 'DeepSeek Chat', gitBranch: null }),
      getMetrics: () => ({
        ...metrics(),
        modelAlias: 'deepseek-chat',
        modelUsage: {
          scope: 'session', agents: 'all',
          byModel: {
            'deepseek-chat': {
              // Current Kimi Code folds DeepSeek's cache-hit field into inputOther.
              inputOther: 3_000,
              inputCacheRead: 0,
              inputCacheCreation: 0,
              output: 500,
            },
          },
        },
      }),
      ensureFreshQuota: () => { quotaRefreshes += 1; },
      ensureFreshProviderUsage: (options) => { usageRefresh = options; },
    },
  });
  assert.equal(quotaRefreshes, 0);
  assert.equal(usageRefresh.target.credentialFingerprint, target.credentialFingerprint);
  assert.equal(usageRefresh.cachedUsage.balances[0].total, 110);
  assert.match(result.line, /DeepSeek Balance ¥110\.00 · Session Cost ≈¥0\.004/);
  assert.doesNotMatch(result.line, /5h|7d/);
});

test('runtime renders only CNY DeepSeek session cost when balance is unavailable', async () => {
  const paths = makePaths();
  const configText = `
[providers.deepseek]
type = "openai"
base_url = "https://api.deepseek.com/v1"
api_key = "redacted-runtime-credential"

[models."deepseek/flash"]
provider = "deepseek"
model = "deepseek-v4-flash"
display_name = "DeepSeek V4 Flash"
`;
  fs.writeFileSync(paths.configTomlPath, configText);
  const target = resolveProviderUsageTarget({
    provider: 'deepseek', configText, providerUsageDir: paths.providerUsageDir,
  });
  writeProviderUsageCache({
    kind: 'balance', label: 'DeepSeek', available: false,
    balances: [{ currency: 'CNY', total: 0, granted: 0, toppedUp: 0 }],
  }, target, { now: 1_000 });
  let usageRefreshes = 0;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now: 1_000,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), model: 'DeepSeek V4 Flash', gitBranch: null }),
      getMetrics: () => ({
        ...metrics(),
        modelAlias: 'deepseek/flash',
        modelUsage: {
          scope: 'session', agents: 'all',
          byModel: {
            'deepseek/flash': {
              inputOther: 3_000,
              inputCacheRead: 0,
              inputCacheCreation: 0,
              output: 500,
            },
          },
        },
      }),
      ensureFreshProviderUsage: () => { usageRefreshes += 1; },
    },
  });
  assert.equal(usageRefreshes, 1);
  assert.match(result.line, /DeepSeek Session Cost ≈¥0\.004/);
  assert.doesNotMatch(result.line, /Balance|5h|7d/);
});

test('runtime refuses provider usage for a DeepSeek-compatible custom proxy', async () => {
  const paths = makePaths();
  fs.writeFileSync(paths.configTomlPath, `
[providers.deepseek]
type = "openai"
base_url = "https://proxy.example/v1"
api_key = "redacted-custom-proxy"

[models."deepseek-chat"]
provider = "deepseek"
`);
  let usageRefreshes = 0;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), gitBranch: null }),
      getMetrics: () => ({ ...metrics(), modelAlias: 'deepseek-chat' }),
      ensureFreshProviderUsage: () => { usageRefreshes += 1; },
    },
  });
  assert.equal(usageRefreshes, 0);
  assert.doesNotMatch(result.line, /DeepSeek Balance|5h|7d/);
});

test('runtime renders OpenAI all-agent session cost without a network refresh', async () => {
  const paths = makePaths();
  fs.writeFileSync(paths.configTomlPath, `
[providers.openai]
type = "openai_responses"
base_url = "https://api.openai.com/v1"
api_key = "redacted-runtime-openai"

[models."openai/gpt-5.6"]
provider = "openai"
model = "gpt-5.6"
display_name = "GPT-5.6"
`);
  let usageRefreshes = 0;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), model: 'GPT-5.6', gitBranch: null }),
      getMetrics: () => ({
        ...metrics(),
        modelAlias: 'openai/gpt-5.6',
        modelUsage: {
          scope: 'session',
          agents: 'all',
          byModel: {
            'openai/gpt-5.6': {
              inputOther: 1_000,
              inputCacheRead: 2_000,
              inputCacheCreation: 0,
              output: 500,
            },
          },
        },
      }),
      ensureFreshProviderUsage: () => { usageRefreshes += 1; },
    },
  });
  assert.equal(usageRefreshes, 0);
  assert.match(result.line, /OpenAI Session Cost ≈\$0\.021/);
  assert.doesNotMatch(result.line, /Balance|5h|7d/);
});

test('runtime renders Anthropic session cost only for the official direct API', async () => {
  const paths = makePaths();
  const config = (baseUrl = '') => `
[providers.anthropic]
type = "anthropic"
${baseUrl ? `base_url = "${baseUrl}"` : ''}
api_key = "redacted-runtime-anthropic"

[models."anthropic/sonnet-5"]
provider = "anthropic"
model = "claude-sonnet-5"
display_name = "Claude Sonnet 5"
`;
  const run = async (configText) => {
    fs.writeFileSync(paths.configTomlPath, configText);
    return renderStatusLine({
      scriptPath: '/tmp/kimi-hud.mjs',
      paths,
      now: Date.UTC(2026, 7, 9),
      clock: () => 0,
      env: { NO_COLOR: '1' },
      dependencies: {
        managedPluginDisabled: () => false,
        readPayload: async () => ({ ...payload(), model: 'Claude Sonnet 5', gitBranch: null }),
        getMetrics: () => ({
          ...metrics(),
          modelAlias: 'anthropic/sonnet-5',
          modelUsage: {
            scope: 'session', agents: 'all',
            byModel: {
              'anthropic/sonnet-5': {
                inputOther: 1_000,
                inputCacheRead: 1_000,
                inputCacheCreation: 1_000,
                output: 1_000,
              },
            },
          },
        }),
      },
    });
  };

  const official = await run(config());
  assert.match(official.line, /Anthropic Session Cost ≈\$0\.0147/);
  const proxy = await run(config('https://proxy.example'));
  assert.doesNotMatch(proxy.line, /Anthropic Session Cost|Balance|5h|7d/);
});

test('a normal local render frame completes inside the 220ms internal budget', async () => {
  const paths = makePaths();
  fs.mkdirSync(paths.sessionsRoot, { recursive: true });
  fs.writeFileSync(paths.configTomlPath, '[models."K3"]\nprovider = "anthropic"\n');
  fs.writeFileSync(paths.tuiTomlPath, 'theme = "dark"\n');
  const stdin = new PassThrough();
  stdin.end(JSON.stringify({ ...payload(), gitBranch: null }));
  const started = performance.now();
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    stdin,
    env: { NO_COLOR: '1' },
  });
  const elapsed = performance.now() - started;
  assert.equal(result.exitCode, 0);
  assert.ok(result.line.startsWith('[Always Ask]'));
  assert.ok(elapsed < RUNTIME_BUDGET_MS, `render took ${elapsed.toFixed(1)}ms`);
});

test('runtime renders config-derived effort muted until a wire row confirms', async () => {
  const paths = makePaths();
  const explicitConfig = [
    '[thinking]',
    'enabled = true',
    'effort = "high"',
    '',
    '[models."K3"]',
    'model = "k3"',
    'display_name = "K3"',
    'support_efforts = [ "low", "high" ]',
    'default_effort = "low"',
    '',
  ].join('\n');
  const run = async (configTomlText) => renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    clock: () => 0,
    env: {}, // colors on
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), gitBranch: null }),
      captureRuntimeSnapshot: () => ({
        hudConfig: {},
        configTomlText,
        tuiTomlText: '',
        quota: null,
      }),
      getMetrics: () => ({ ...metrics(), thinkingLevel: null }),
    },
  });

  // Even an explicit [thinking] effort is a global default rather than an
  // authoritative session-start runtime field, so config-derived values render muted.
  const explicit = await run(explicitConfig);
  assert.ok(explicit.line.includes('\x1b[38;2;147;153;178m high\x1b[0m'), explicit.line);

  // Dropping the key leaves only the model default, still muted — the
  // config-basis change re-resolves the same session's snapshot.
  const provisional = await run(explicitConfig.replace('effort = "high"\n', ''));
  assert.ok(provisional.line.includes('\x1b[38;2;147;153;178m low\x1b[0m'), provisional.line);
  assert.ok(!provisional.line.includes('\x1b[38;2;147;153;178m high'), provisional.line);
});

test('runtime renders cached OpenCode Go usage windows for the aliased model', async () => {
  const paths = makePaths();
  const now = Date.parse('2026-10-23T10:00:00Z');
  const configText = `
[providers.opencode-go]
type = "openai"
base_url = "https://opencode.ai/inference/go/openai/v1"
api_key = "redacted-opencode-credential"

[models."opencode-go/deepseek-v4.1-flash"]
provider = "opencode-go"
model = "deepseek-v4.1-flash"
display_name = "DeepSeek V4.1 Flash"
`;
  fs.writeFileSync(paths.configTomlPath, configText);
  const target = resolveProviderUsageTarget({
    provider: 'opencode-go', configText, providerUsageDir: paths.providerUsageDir,
  });
  writeProviderUsageCache({
    kind: 'windows',
    label: 'OpenCode Go',
    windows: [
      { label: '5h', usedRatio: 0.01, resetAt: '2026-10-23T12:30:21.000Z' },
      { label: '7d', usedRatio: 0.04, resetAt: '2026-10-26T00:00:00.000Z' },
      { label: 'mo', usedRatio: 0.02, resetAt: null },
    ],
  }, target, { now });
  let usageRefresh = null;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      readPayload: async () => ({ ...payload(), model: 'DeepSeek V4.1 Flash', gitBranch: null }),
      getMetrics: () => ({ ...metrics(), modelAlias: 'opencode-go/deepseek-v4.1-flash' }),
      ensureFreshQuota: () => {},
      ensureFreshProviderUsage: (options) => { usageRefresh = options; },
    },
  });
  assert.equal(usageRefresh.target.credentialFingerprint, target.credentialFingerprint);
  assert.match(result.line, /OpenCode Go 5h [█ ]+1% ~2h30m · 7d [█ ]+4% ~2d14h · mo [█ ]+2\.0%/);
  assert.doesNotMatch(result.line, /Balance|quota/i);
});

test('runtime shows no provider usage when a shared display name is ambiguous', async () => {
  const paths = makePaths();
  const configText = `
[providers.deepseek]
type = "openai"
base_url = "https://api.deepseek.com/v1"
api_key = "redacted-deepseek-credential"

[providers.opencode-go]
type = "openai"
base_url = "https://opencode.ai/inference/go/openai/v1"
api_key = "redacted-opencode-credential"

[models."deepseek/deepseek-v4.1-flash"]
provider = "deepseek"
model = "deepseek-flash"
display_name = "DeepSeek V4.1 Flash"

[models."opencode-go/deepseek-v4.1-flash"]
provider = "opencode-go"
model = "deepseek-v4.1-flash"
display_name = "DeepSeek V4.1 Flash"
`;
  fs.writeFileSync(paths.configTomlPath, configText);
  const deepseekTarget = resolveProviderUsageTarget({
    provider: 'deepseek', configText, providerUsageDir: paths.providerUsageDir,
  });
  writeProviderUsageCache({
    kind: 'balance',
    label: 'DeepSeek',
    available: true,
    balances: [{ currency: 'CNY', total: 110, granted: 10, toppedUp: 100 }],
  }, deepseekTarget, { now: 1_000 });
  let usageResolutions = 0;
  const result = await renderStatusLine({
    scriptPath: '/tmp/kimi-hud.mjs',
    paths,
    now: 1_000,
    clock: () => 0,
    env: { NO_COLOR: '1' },
    dependencies: {
      managedPluginDisabled: () => false,
      // No wire alias this frame: the payload display string is the only
      // signal, and it matches both providers' tables.
      readPayload: async () => ({ ...payload(), model: 'DeepSeek V4.1 Flash', gitBranch: null }),
      getMetrics: () => ({ ...metrics(), modelAlias: null }),
      ensureFreshQuota: () => {},
      resolveProviderUsageTarget: () => { usageResolutions += 1; return null; },
    },
  });
  assert.equal(usageResolutions, 0);
  assert.doesNotMatch(result.line, /Balance|OpenCode Go/);
});
