# Kimi Code 2.11.0 upstream review

Reviewed: 2026-12-23 against released source and synthetic fixtures. This
advances the HUD source/fixture baseline from 2.10.2 to 2.11.0. It does not
establish a real 2.11.0 TUI, fullscreen/Beta-renderer, remote-environment or
managed-provider acceptance.

## Release identity and range

| | Previous | Target |
|---|---|---|
| Release | `@moonshot-ai/kimi-code@2.10.2` | `@moonshot-ai/kimi-code@2.11.0` |
| Tag kind | annotated tag object | lightweight tag (ref points directly at commit) |
| Tag object | `97bc59ba9cf9a793316cfe63083df98bc2758b2f` | none (`git cat-file -t` on ref is `commit`) |
| Peeled / target commit | `817e5b32b960ccadee1bf0bbd5aea499bd9f4fed` | `5ee2c92e37516b7cb4dbc3315d1e6de9959caee2` |

The target is a non-draft, non-prerelease published at `2026-12-23T10:10:57Z`
per official GitHub Release metadata; npm `latest` is also `2.11.0`. The tag
ref matched `git ls-remote origin` `5ee2c92e37516b7cb4dbc3315d1e6de9959caee2`
and the commit carries a GitHub GPG signature; `apps/kimi-code/package.json`
at the commit reports `2.11.0`. Release `publishedAt` is used for the release
time because the lightweight tag has no tagger date. Newer canary tags
(`2.11.0-canary.*`) are not treated as stable inputs. The 2.11.0 release notes
were checked against the source range.

The release line is non-linear: merge-base
`7746f84066c5d6bf53b9c0115d4ff1bb1dc916ec`, 250 target-side commits and 18
previous-only commits; previous is not a target ancestor. The endpoint diff
has 2,508 changed files (+222,067/−95,538) with `--no-renames`. Complete commit
and path lists were materialized before absence claims. Verification commands:

```bash
PREV=817e5b32b960ccadee1bf0bbd5aea499bd9f4fed
TGT=5ee2c92e37516b7cb4dbc3315d1e6de9959caee2
git rev-list --count "$PREV..$TGT"          # 250
git rev-list --count "$TGT..$PREV"          # 18
git rev-list --topo-order "$PREV..$TGT" | head -1  # 5ee2c92e...
git merge-base "$PREV" "$TGT"               # 7746f84066c5d6bf53b9c0115d4ff1bb1dc916ec
git diff --name-only --no-renames "$PREV" "$TGT" > paths.txt  # 2,508 lines
git diff --shortstat --no-renames "$PREV" "$TGT"
grep -qx '<path>' paths.txt                 # machine membership check
```

## HUD impact matrix

| Upstream evidence | HUD consumer and failure boundary | Result |
|---|---|---|
| `status-line-command.ts` has zero diff (`git diff --name-only` empty; byte-identical file) | `src/payload.mjs`, `src/render-runtime.mjs`, command runner | **covered**. The 10 payload fields, 300ms host timeout, first-stdout-line rule, 65,536-byte cap, silent fallback and cached-last-good runner are byte-identical to 2.10.2. |
| `footer.ts` and `tui/config.ts` have zero diff; `git-status.ts` has zero diff | project/footer ownership, Git branch/dirty probe, `tui_mode` default and `wheel_scroll_lines` | **covered / degraded intentionally**. Custom line 1 and host line 2 ownership remain; `tui_mode` default stays `fullscreen` and `wheel_scroll_lines` stays optional. Payload still lacks worktree/environment/thinking-effort markers (KI-2, KI-5 unchanged). |
| Persisted `wire-manifest.d.ts` grows 64 → 66: adds `auto_review.ancestry_recorded` and `auto_review.decision`, removes nothing | exact-type HUD reducers and bounded wire readers | **covered**. Both come from opt-in experimental tool approval review (`[experimental.cli] auto_review` / `KIMI_CODE_EXPERIMENTAL_AUTO_REVIEW=1`, off by default). HUD has no `auto_review` reducer; new `wire-events-2.11.0.jsonl` scenario proves no-op folding and baseline parity, including forbidden-marker render checks. |
| `prompt.steered.activePromptId` changes from `string` to `string?` | HUD prompt/steer handling | **covered**. HUD has zero `prompt.steered` or `activePromptId` references in `src/`. The fixture's `prompt.steered` row omits `activePromptId` and folds as a no-op. |
| `turn.ended` adds optional `promptIds?: string[]`; `LoopJournal` skips `writeTurnPrompt()` for starting-blocked turns and writes `error` when `reason` is `blocked` (`journal.ts`, `turnOps.ts`) | `src/metrics-turn.mjs` (`applyTurnRow`), `src/cache-hit.mjs` message anchor, `turnStartedAt` elapsed clock | **covered, timing presentation variant**. HUD sets `lastTurnEndAt` on any `turn.ended` regardless of `reason`, so blocked endings close the turn clock. `turn.prompt` now lands at first `step.started` (or appended message) instead of `turn.started`, moving `lastUserPromptAt`/`lastTurnPromptAt` (and thus the footer `gen` elapsed anchor on 2.11.0 wires) to first step start. TTFT is unaffected (`llmFirstTokenLatencyMs` on `step.end`). `trigger: continue` prompts get a default `{ kind: 'user' }` origin in upstream `writeTurnPrompt`, but HUD already requires `trigger === 'normal'` (or absent) for `userInitiated`, so continue turns still do not re-anchor the user clock. |
| Task owner files move 100% (`src/agent/task/taskOps.ts` → `src/features/task/agent/taskOps.ts`); `types.ts` adds optional `ProcessTaskInfo.outputMayGrow`; `persist.ts` only swaps type imports and still writes `output.log` bodies, not `tasks/<taskId>.json` sidecars | `src/metrics-tasks.mjs` (`task.started`/`task.terminated` + sidecar reconcile) | **covered**. `taskOps.ts` is a 100% rename: `taskStartedSchema`/`taskTerminatedSchema`, `AgentTaskInfo` kind/status values and `agentId` linkage are unchanged; `outputTail` stays absent. `outputMayGrow` is ignored by `normalizeTaskInfo`. Sidecar reader stays a legacy fallback. |
| Subagent files move (`mirrorAgentRun.ts` → `src/features/subagent/session/`, `agentTool.ts` → `src/features/subagent/tools/agent/`); `SubagentSpawnedPayload` fields and `SubagentCompletedPayload` usage/contextTokens shapes unchanged | `subagent.*` awareness and agent wire reducers | **covered**. HUD does not import upstream files. `parentToolCallId: toolCallId` linkage count in `agentTool.ts` stays 4. `subagent.completed` usage still never enters the session ledger (locked by existing test). |
| Plugin `app/plugin/manifest.ts` moves to `src/features/plugin/app/manifest.ts` (blob diff empty); `HookDefSchema` (`event`/`matcher`/`command`/`timeout` 1..600, `.strict()`) unchanged; SessionStart `inputData` keys unchanged; #6580 adds `agent_id` only to agent-triggered hooks such as `PreToolUse`/`Stop` | `kimi.plugin.json`, `src/hooks.mjs` managed `[[hooks]]` block, `hooks/sync-status-line.mjs` | **covered / host-owned**. Manifest `hooks` entry and `tui.toml`/`config.toml` hook blocks use only `event = "SessionStart"`, `command` and `timeout = 5` (all valid). Hook script ignores stdin and exits 0 observably; extra `agent_id` or hook payload fields would not affect it. Git plugin install from monorepo subdirectories changes upstream install resolution, not HUD manifest or SessionStart repair. |
| Managed usage stays at `packages/account/src/managed-usage.ts` (zero range diff): `https://api.kimi.com/coding/v1`, `limit_5h`/`limit_7d`/`limit_month_total`/`limit_month_code` and `used_ratio` intact; `managed:kimi-code` still `KIMI_CODE_PROVIDER_NAME`. New quota reset cards live in separate account modules | `src/quota.mjs`, `src/model-config.mjs`, quota cache context tagging | **covered**. HUD does not consume quota reset cards and keeps its existing direct `/usages` ratio contract and credential-context cache tags. No token is logged or cached. |
| OpenAI Chat Completions `parseUsage` now maps `prompt_tokens_details.cache_write_tokens` into `inputCacheCreation` and subtracts it from `inputOther` (`packages/core/src/llm/builtin/protocol/openai/decode.ts`, #6706); `addUsage` preserves missing `inputCacheRead` instead of coercing partial sums to 0 | HUD `cache-hit.mjs` (`step.end` usage), `session-usage.mjs` / `provider-cost.mjs` (`usage.record`) | **covered / unchanged fail-closed boundary**. `inputOther + inputCacheRead + inputCacheCreation` total input is preserved by the subtraction, so cache-hit denominator does not double-count. `cache-hit.mjs`, `session-usage.mjs` and `provider-cost.mjs` require all four counters as finite non-negative integers and skip rows missing `inputCacheRead` (no NaN). `usage.record` emission (`usageOps.ts`, `usageAgentModel.ts`) is unchanged from 2.10.2; `addUsage` affects in-memory aggregates, not wire row shape. Direct OpenAI cost pricing gains correct cache-write attribution when upstream reports it. |
| Slash registry `registry.ts` diff is only `/goal` availability allowing `resume` alongside `status`/`pause`/`cancel` | CAPABILITIES command table, HUD display labels | **covered**. No command `name` or `aliases` added/removed/renamed. `/status` and `/login` remain registered; `clear` remains an alias. `/goal resume` was already documented in CAPABILITIES. |
| Permission display table (`apps/kimi-code/src/tui/utils/permission-mode.ts`) has zero diff (`manual` → `Always Ask`, `auto`/`yolo` unchanged) | HUD permission badges | **covered**. Official labels and `short` opt-out unchanged. `auto_review` is a reviewer toggle inside Ask When Needed / Never Ask, not a new `permissionMode` id. |
| Multi-candidate `[secondary_model]` (`secondaryModelSchema.ts`, `configSection.ts`), removed `declaredDefaultEffortForModel` helper in `packages/core/src/llm/thinking.ts`, Gemini `xhigh` support | HUD `src/thinking.mjs` and model badge | **covered / host-owned**. HUD renders the main model from payload/wire/config and already accepts config effort strings without a fixed enum gate. Removed helper was only called by upstream subagent default-effort resolution, not main-model effort persistence (KI-5 rationale unaffected). |
| Beta `New fullscreen renderer` (`tui_dom`) dialog/mouse/image features (#6574, #6589, #6611, #6668, #6674, #6380) and `theme = auto` switching | KI-8 live verification boundary | **degraded verification only**. Beta items are opt-in and do not change stable status-line execution. `tui/config.ts` is unchanged. |

The 300ms host / 220ms HUD internal deadline, silent rendering fallback,
terminal-control sanitization, bounded reads and atomic cache discipline are
untouched. No new network call or credential surface is added to the HUD.

## Display parity search

Searches covered both READMEs, CAPABILITIES, KNOWN_ISSUES, CHANGELOG, `src/`,
`hooks/`, `test/` and fixtures, and showcase files (historical reviews and
closed-issue records retain release-time wording intentionally).

| Old word / moved token | Hits and decision |
|---|---|
| `Always Ask` / `Ask When Needed` / `Never Ask` | Official `permission-mode.ts` has zero range diff. HUD official and short labels remain unchanged. |
| Slash names and aliases (`/status`, `/login`, `/clear`, `/secondary-model`, `/goal`) | `registry.ts` diff touches only `/goal` argument availability (`resume`). No command name or alias changed; CAPABILITIES `/goal` row already lists `resume`. Zero follow-up needed. |
| `WaitFor` / `wait_for` | 0 hits in HUD current docs, `src/`, `hooks/`, `test/`, showcase. Retirement and `deprecated_tool_called` (telemetry-only `track2`, absent from wire manifest) require no HUD action; historical `WaitFor` results render host-side. |
| `/status`, `/login` removal (from desktop/changelog noise) | TUI `registry.ts` still registers `status` and `login`; only Beta dialog presentation changed. Zero HUD-owned stale text. |
| `declaredDefaultEffortForModel` | 0 hits in HUD files. Upstream internal subagent-effort helper removal only. |
| `activePromptId` / `prompt.steered` | 0 `activePromptId` hits in HUD files; `prompt.steered` is ignored by HUD. Fixture covers the optional-field shape. |
| `packages/oauth/src/managed-usage.ts` / moved `taskOps.ts`/`mirrorAgentRun.ts` source paths | 0 HUD doc/source hits on old oauth path; CAPABILITIES source links pin footer, status-line command, git-status, wire-manifest and registry — all five still exist at the target commit. |
| `2.10.2` as the current baseline | Both READMEs (table, current paragraphs and capability link), CAPABILITIES, KNOWN_ISSUES, showcase `CLI_VERSION` constants, remote payload fixture and `contract.test.mjs` advance to 2.11.0. Historical 2.10.2 paragraphs, review docs and token-counting removal fixtures stay as history. |

## Findings

**P0: none. P1: none new from 2.11.0.** No HUD runtime code change is needed.

**P2 corrected here:** pinned baseline commit/links, manifest count (64 → 66),
current-version notes, showcase `CLI_VERSION`, remote payload fixture and
2.11.0 additive-row regression fixtures were stale relative to 2.11.0 and are
updated in this change.

**Existing boundaries retained:** KI-2 (Git/worktree fidelity and remote cwd
ambiguity), KI-5 (lazy-start effort config vs frozen session runtime), KI-8
(live fullscreen/default/fallback matrix), KI-20 (real-host clean-filter
acceptance) and real managed-account / provider smoke checks remain open.
The 2.11.0 `turn.prompt` deferral shifts HUD's elapsed turn timer anchor on new
wires from turn start to first step start; this is recorded above as a
presentation timing note rather than a silent contract guarantee.

**Unable to judge:** real 2.11.0 TUI frames, stable-default/Beta fullscreen,
resize/reload/failure fallback, remote/worktree movement, workspace switching,
managed quota reset-card side effects on live accounts, and real provider
timing under non-streaming or cache-write reporting modes.

## Watch carry-over

- `gh issue list -R FinbackYu/kimi-code-hud --label upstream-watch --state open`
  returns 0 issues; `--state all` shows historical monitor issues all closed.
- Repo-Overwatch reports (`~/Repo-Overwatch/reports/kimi-code/`) have no entries
  after `2026/11/2026-11-16-0212.md`; that latest report records
  `WATCH/INFO 条目: 0` and predates the 2.10.2 baseline. There is no unclassified
  WATCH carry-over into the next round.

## Verification and limits

- `test/fixtures/wire-events-2.11.0.jsonl` is wholly synthetic and passes
  `SENSITIVE_PATTERN` checks (its `auto_review.ancestry_recorded` row omits the
  secret-pattern-colliding `authorization` key). It pairs positive 2.11.0
  shapes with a stripped baseline, strict no-op fold checks for review/steer
  rows, and a positive `turn.ended` `reason: "blocked"` clock-closing check.
- The current remote payload fixture advances to 2.11.0; the 0.36.1 base
  fixture stays as compatibility control.
- Focused suites (`test/wire-row-classes.test.mjs`, `test/contract.test.mjs`)
  passed 56/56. Full `npm test`, changed-JS `node --check`, CLI help and
  empty-input smoke and `git diff --check` results are recorded in the handoff.
- Upstream checkout: fetched only exact tag
  `refs/tags/@moonshot-ai/kimi-code@2.11.0:refs/tags/@moonshot-ai/kimi-code@2.11.0`
  from canonical official `origin` (one-off HTTPS `insteadOf` via local proxy
  after SSH transport stalled; remote config unchanged). Tag ref and objects
  were added to local Git metadata; HEAD stayed
  `6954d2c8bf94a5c7fc29cc6ae35b15d042cc4dcb` and the pre-existing user deletion
  `D apps/kimi-code/dist-web/assets/index-HU0LCM-X.js` was preserved. No
  upstream source, doc, branch or config file was modified.
