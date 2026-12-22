import { performance } from 'node:perf_hooks';

import { readGitStatus } from './git.mjs';
import { readHeadBranch } from './git-safe-probe.mjs';
import { removeManagedStatusLine } from './management-service.mjs';
import { getMetrics } from './metrics.mjs';
import { resolveModelProvider, MANAGED_KIMI_PROVIDER } from './model-config.mjs';
import { readPayload } from './payload.mjs';
import { managedPluginDisabled } from './plugin-state.mjs';
import {
  estimateProviderSessionCost,
  resolveProviderCostTarget,
} from './provider-cost.mjs';
import {
  ensureFreshProviderUsage,
  isProviderUsageStale,
  readProviderUsageCache,
  resolveProviderUsageTarget,
} from './provider-usage.mjs';
import {
  ensureFreshQuota,
  quotaCacheMatchesContext,
  resolveQuotaContextKey,
} from './quota.mjs';
import { renderHud } from './render.mjs';
import { resolveRuntimePaths } from './paths.mjs';
import {
  captureRuntimeSnapshot,
  colorFromEnv,
  layoutFromSnapshot,
  permissionNamesFromSnapshot,
  showMonthlyQuotaFromSnapshot,
} from './runtime-snapshot.mjs';
import { resolveTheme } from './theme.mjs';
import { resolveThinkingLevel } from './thinking.mjs';

export const RUNTIME_BUDGET_MS = 220;
const GIT_MIN_REMAINING_MS = 12;
const REFRESH_MIN_REMAINING_MS = 8;
// One small file read (the credential content fingerprint behind the quota
// context) — cheap, but never attempted on a frame that is already spent.
const CONTEXT_MIN_REMAINING_MS = 2;

function remainingMs(deadline, clock) {
  return Math.max(0, deadline - clock());
}

/**
 * Data-plane entry point. It owns one render frame and returns one line;
 * command routing and process exit semantics stay in the executable.
 */
export async function renderStatusLine({
  scriptPath,
  paths = resolveRuntimePaths(),
  env = process.env,
  stdin = process.stdin,
  now = Date.now(),
  clock = () => performance.now(),
  dependencies = {},
} = {}) {
  const start = clock();
  const deadline = start + RUNTIME_BUDGET_MS;
  const pluginDisabled = dependencies.managedPluginDisabled || managedPluginDisabled;
  if (pluginDisabled(scriptPath, paths.kimiHome)) {
    removeManagedStatusLine({ scriptPath, tuiTomlPath: paths.tuiTomlPath });
    return { exitCode: 1, line: null };
  }

  const readPayloadImpl = dependencies.readPayload || readPayload;
  const payload = await readPayloadImpl({
    stdin,
    timeoutMs: Math.min(150, Math.floor(remainingMs(deadline, clock))),
  });
  if (!payload) return { exitCode: 0, line: 'kimi-code-hud' };

  const captureSnapshot = dependencies.captureRuntimeSnapshot || captureRuntimeSnapshot;
  const snapshot = captureSnapshot({ paths, deadline, clock });
  const getMetricsImpl = dependencies.getMetrics || getMetrics;
  const metrics = getMetricsImpl(payload.sessionId, {
    sessionsRoot: paths.sessionsRoot,
    stateDir: paths.sessionStateDir,
    legacyStateDir: paths.hudDir,
    deadline,
    hostVersion: payload.version || null,
  });
  const provider = resolveModelProvider({
    modelAlias: metrics.modelAlias,
    modelDisplay: payload.model,
    configText: snapshot.configTomlText,
  });

  let quota = null;
  let providerUsage = null;
  if (provider === MANAGED_KIMI_PROVIDER) {
    // The cache is only current quota when its context tag still matches the
    // credential slot + region + credential content the config points at
    // right now. Everything else — a legacy untagged cache, a cache fetched
    // for another region or slot, or for credentials since rotated or
    // replaced — renders nothing and is treated as refresh-needing, so a
    // refresh for the current context is scheduled promptly. The expected
    // context is derived from the config text this frame already read plus
    // one small fingerprint read of the credential file; when the frame
    // cannot afford that read, quota stays hidden (never shown without a
    // verifiable attribution) and scheduling waits for a less loaded frame.
    // The same key is passed to the scheduler — with or without a
    // displayable cache — so a backoff window recorded by another credential
    // context never blocks the spawn. The detached refresh resolves the same
    // way.
    let contextKey = null;
    if (remainingMs(deadline, clock) >= CONTEXT_MIN_REMAINING_MS) {
      contextKey = resolveQuotaContextKey({
        env,
        configText: snapshot.configTomlText,
        kimiHome: paths.kimiHome,
      });
    }
    let cached = null;
    if (contextKey !== null && quotaCacheMatchesContext(snapshot.quota, contextKey)) {
      cached = snapshot.quota;
    }
    quota = cached;
    if (contextKey !== null && remainingMs(deadline, clock) >= REFRESH_MIN_REMAINING_MS) {
      const ensureQuota = dependencies.ensureFreshQuota || ensureFreshQuota;
      ensureQuota({
        scriptPath,
        cachePath: paths.quotaCachePath,
        lockPath: paths.quotaLockPath,
        statePath: paths.quotaRefreshStatePath,
        contextKey,
        cachedQuota: cached,
        now,
      });
    }
  } else if (typeof provider === 'string' && provider.length > 0) {
    const providerUsageFacts = [];
    let providerCurrency = null;
    const resolveUsageTarget = dependencies.resolveProviderUsageTarget || resolveProviderUsageTarget;
    const target = resolveUsageTarget({
      provider,
      configText: snapshot.configTomlText,
      providerUsageDir: paths.providerUsageDir,
    });
    if (target) {
      const readUsageCache = dependencies.readProviderUsageCache || readProviderUsageCache;
      const cachedUsage = readUsageCache(target);
      if (cachedUsage) {
        const balances = Array.isArray(cachedUsage.balances) ? cachedUsage.balances : [];
        const displayedBalance = balances.find((item) => item.currency === 'CNY')
          || balances.find((item) => item.currency === 'USD')
          || balances[0];
        providerCurrency = displayedBalance?.currency || null;
        providerUsageFacts.push({
          ...cachedUsage,
          stale: isProviderUsageStale(cachedUsage, now),
        });
      }
      if (remainingMs(deadline, clock) >= REFRESH_MIN_REMAINING_MS) {
        const ensureUsage = dependencies.ensureFreshProviderUsage || ensureFreshProviderUsage;
        ensureUsage({ scriptPath, target, cachedUsage, now });
      }
    }
    const resolveCostTarget = dependencies.resolveProviderCostTarget || resolveProviderCostTarget;
    const costTarget = resolveCostTarget({
      provider,
      configText: snapshot.configTomlText,
      env,
    });
    if (costTarget) {
      const estimateCost = dependencies.estimateProviderSessionCost
        || estimateProviderSessionCost;
      const cost = estimateCost({
        target: costTarget,
        modelUsage: metrics.modelUsage,
        configText: snapshot.configTomlText,
        env,
        currency: providerCurrency,
        now,
      });
      if (cost) providerUsageFacts.push(cost);
    }
    if (providerUsageFacts.length === 1) [providerUsage] = providerUsageFacts;
    else if (providerUsageFacts.length > 1) providerUsage = providerUsageFacts;
  }

  const thinking = resolveThinkingLevel({
    sessionLevel: metrics.thinkingLevel,
    model: payload.model,
    sessionId: payload.sessionId,
    configPath: paths.configTomlPath,
    configText: snapshot.configTomlText,
    snapshotDir: paths.sessionStateDir,
    legacySnapshotDir: paths.hudDir,
    deadline,
    clock,
  });
  metrics.thinkingLevel = thinking.level;
  // kimi-code lazy-starts: until the first turn's wire rows confirm the
  // effort, the level is only inferred from config.toml and renders muted.
  metrics.thinkingProvisional = thinking.confirmed === false;

  let gitDirty = false;
  let fallbackGitBranch = null;
  const gitBudget = remainingMs(deadline, clock);
  const payloadBranch = Boolean(payload.gitBranch);
  if (gitBudget >= GIT_MIN_REMAINING_MS) {
    const readStatus = dependencies.readGitStatus || readGitStatus;
    const readHead = dependencies.readHeadBranch || readHeadBranch;
    const gitOptions = { timeoutMs: gitBudget - 2, cachePath: paths.gitStatusCachePath };
    if (payloadBranch) {
      // A 2.5+ remote session can supply a branch for a cwd that does not exist
      // locally. Keep the host branch, but only probe dirty state after a
      // filesystem-only check proves that a local symbolic HEAD exists.
      if (readHead(payload.cwd, env)) {
        gitDirty = readStatus(payload.cwd, gitOptions).dirty;
      }
    } else if (typeof payload.cwd === 'string' && payload.cwd !== '') {
      // Since upstream PR #4201 shipped in 2.3.0, the host's Git status cache
      // is asynchronous: a first frame in a repository legitimately carries a
      // null branch. A null payload branch therefore means either "no branch
      // to show" or "not known yet": the HUD reads HEAD itself, but only after
      // the filesystem-only check proves a symbolic branch exists. A payload
      // branch always wins over this read.
      if (readHead(payload.cwd, env)) {
        const status = readStatus(payload.cwd, gitOptions);
        if (status.branch) {
          fallbackGitBranch = status.branch;
          gitDirty = status.dirty;
        }
      }
    }
  }
  const lines = renderHud({
    payload,
    quota,
    providerUsage,
    metrics,
    gitDirty,
    fallbackGitBranch,
    layout: layoutFromSnapshot(snapshot, env),
    permissionNames: permissionNamesFromSnapshot(snapshot, env),
    showMonthlyQuota: showMonthlyQuotaFromSnapshot(snapshot, env),
    color: colorFromEnv(env),
    theme: resolveTheme({ env, tuiTomlText: snapshot.tuiTomlText }),
    now,
  });
  return { exitCode: 0, line: lines[0] };
}
