# HUD capabilities

- Last verified: 2026-12-24
- HUD behavior baseline: `v0.9.9` (`27bf3ff`)
- Kimi Code baseline: `2.11.0` (`5ee2c92e37516b7cb4dbc3315d1e6de9959caee2`)
- Release status (2026-12-23): 2.11.0 is the audited source/fixture baseline.
  The 2.10.2 → 2.11.0 range is non-linear: 250 target-side commits / 2,508
  changed files (+222,067/−95,538), with 18 previous-only commits around
  merge-base `7746f840`. The 10-field status-line payload, 300ms runner and
  footer ownership are byte-identical. The persisted manifest grows 64 → 66
  with the opt-in experimental `auto_review.*` pair that HUD reducers ignore.
  `turn.prompt` now lands when the first step starts rather than at turn start,
  and starting-blocked turns emit `turn.ended` (`reason: "blocked"` or
  `"failed"`) without a preceding `turn.prompt`. Managed quota fields and
  `managed:kimi-code` attribution remain unchanged. See
  [docs/upstream-2.11.0-review.md](docs/upstream-2.11.0-review.md). On
  2026-12-24, real 2.11.0 fullscreen sessions on macOS arm64 were exercised in
  an isolated PTY with both default and Beta `tui_dom` renderers (line-1
  refresh, line-2 `context:` ownership, truecolor, 60/100-column idle resize
  and `/model` dialog overlay; scope and open rows in KI-8). KI-20's real host
  acceptance, KI-8's remaining live fullscreen matrix rows, a real remote
  environment, and a real managed-account / DeepSeek smoke remain unverified.

This is the canonical inventory of footer coverage, readable data, and
information that the HUD can already derive but does not currently render.
Open parity gaps and their acceptance criteria live in
[KNOWN_ISSUES.md](KNOWN_ISSUES.md).

Upstream references are pinned to the audited commit so a later `main` change
cannot silently change the baseline:

- [footer slots and rendering](https://github.com/MoonshotAI/kimi-code/blob/5ee2c92e37516b7cb4dbc3315d1e6de9959caee2/apps/kimi-code/src/tui/components/chrome/footer.ts)
- [`status_line.command` payload](https://github.com/MoonshotAI/kimi-code/blob/5ee2c92e37516b7cb4dbc3315d1e6de9959caee2/apps/kimi-code/src/tui/utils/status-line-command.ts)
- [Git status model](https://github.com/MoonshotAI/kimi-code/blob/5ee2c92e37516b7cb4dbc3315d1e6de9959caee2/apps/kimi-code/src/utils/git/git-status.ts)
- [Event2 persisted record manifest (not the complete wire journal)](https://github.com/MoonshotAI/kimi-code/blob/5ee2c92e37516b7cb4dbc3315d1e6de9959caee2/packages/agent-core-v2/docs/wire-manifest.d.ts) — 66 types in the released 2.11.0 manifest
- [built-in slash-command registry](https://github.com/MoonshotAI/kimi-code/blob/5ee2c92e37516b7cb4dbc3315d1e6de9959caee2/apps/kimi-code/src/tui/commands/registry.ts)

Per-release baseline audit history (0.32.0 → 2.11.0, including the #3970
prep) lives in
[docs/capabilities-archive.md](docs/capabilities-archive.md). The sections
below describe the current contract against the pinned 2.11.0 baseline; new
release audits are appended to the archive instead of growing this file.

## Footer coverage

Legend: **covered** means the state is reconstructed end to end; **variant** is
an intentional presentation choice; **degraded** loses useful upstream detail;
**missing** is an open parity gap; **host-owned** remains on footer line 2 and
does not need to be redrawn by the command.

| Official line-1 slot or state | Upstream 2.11.0 | HUD reviewed branch | Status |
|---|---|---|---|
| permission mode | `manual` has no badge; official naming "Always Ask" / "Ask When Needed" / "Never Ask"; `auto` / `yolo` use the warning color; Never Ask still waits for Plan-mode plan review | Reads `permissionMode`; always shows a badge with the official labels by default (`short` opt-out), paints `[Never Ask]` red and `[Always Ask]` faded blue | covered, presentation variant |
| plan mode | `plan` in the mode slot; only the user can enter Plan mode, and every plan waits for review | Reads `planMode` | covered, presentation variant |
| swarm mode | `swarm` in the mode slot; replay ignores legacy `swarm_mode.enter` rows with `trigger: "tool"` | Rebuilds state from main-wire `swarm_mode.enter` / `swarm_mode.exit` with the same legacy-tool exclusion; a future `payload.swarmMode` also works | covered since HUD 0.2.7; legacy replay fixed in HUD v0.9.3 (issue #62) |
| tower mode | separate orchestration state | Rebuilds state from main-wire `tower_mode.enter` / `tower_mode.exit`; optional enter `sessionId` is metadata only; a future `payload.towerMode` also works; 2.2.0 dropped the optional `base` field and the `tower.base` state, which the HUD never consumed | covered |
| goal | status, elapsed time, turns, optional turn budget | Rebuilds `goal.create` / `goal.update` / `goal.clear` / `forked`; renders a shortened badge — status lives on the goal word's color (active blue, blocked amber, paused muted), turns and optional turn budget kept, elapsed clock dropped | covered, presentation variant |
| model and thinking | display name plus `thinking` or `thinking: <effort>` | Uses payload model plus wire/config snapshot; renders bare effort (`K3 high`). Every config-derived value — an explicit `[thinking].effort` key included — stays muted until the first wire row confirms it, because config describes global defaults rather than an authoritative session-start runtime field. Since 2.10.1, subscription-model effort is saved with the model default; the former top-tier omission no longer drives this boundary ([KI-5](KNOWN_ISSUES.md#ki-5-lazy-start-effort-follows-configtoml-before-the-first-wire-row)) | covered, presentation variant |
| background Shell | `[N task(s) running]` for running `process` / `bash-*` tasks | Reduces main-wire `task.started` / `task.terminated` and reconciles `tasks/<taskId>.json` sidecars; renders the same badge between model and cwd | covered — [KI-1](KNOWN_ISSUES.md#ki-1-background-task-badges-are-absent) closed |
| background Agent | `[N agent(s) running]` for running `agent` tasks | Same reducer; `agent` kind is counted and badged separately; a lost-then-resumed agent counts while its own wire stays fresh — [KI-15](KNOWN_ISSUES.md#ki-15-a-resumed-background-agent-was-invisible-to-the-task-badges) | covered — [KI-1](KNOWN_ISSUES.md#ki-1-background-task-badges-are-absent) closed |
| environment | remote environment id, connection state and first error line; local renders nothing | No status-line field exposes it; the HUD does not currently reduce `environment.set_binding` or draw an environment badge | missing / readable-but-unrendered |
| cwd | home-aware path shortened to at most three segments, or a `worktree <name>[/subdir]` label; `sessionWorkDir` selects a remote binding's cwd or the current local primary directory | Normal shows only `basename(cwd)`; compact omits cwd; no worktree name is inferred because the payload has no worktree marker | intentional degradation |
| Git | branch, diff `+N/-N` or `±`, ahead/behind, and linked PR number from core's asynchronous Git service; detached HEAD displays `detached`; remote sessions report the remote repository | Payload branch when the host has one, else the HUD's own cached symbolic HEAD read; an empty/detached payload branch renders no branch; dirty state is probed only when a local symbolic HEAD is verifiable — rendered as `git:(branch*)` | degraded — [KI-2](KNOWN_ISSUES.md#ki-2-git-is-lower-fidelity-than-the-built-in-footer); issue #69's guard keeps a locally unverifiable remote cwd branch-only without invoking Git, while an identical local repository path can still be misattributed because the payload has no environment marker; HUD probe avoids filter-capable worktree conversion ([KI-20](KNOWN_ISSUES.md#ki-20-git-status-probe-still-runs-repository-configured-clean-filters)) |
| rotating tips | width-aware, weighted 10-second rotation; fullscreen transcript grouping adds a group-summary tip | omitted | intentional omission |
| tool-output shortcut | `ctrl+o expand` / `ctrl+o collapse` moves to line 2 when a custom command owns line 1; fullscreen transcript grouping suppresses the hint | host draws it subject to grouping, width and higher-priority hints | host-owned, preserved |
| Context and transient hint | context percentage and exact current/max tokens; transient hint at left | still rendered by the host on line 2 | host-owned, preserved; the reported value follows `[token_counting]` strategy |

The two task rows share one implementation area (`src/metrics-tasks.mjs`).
Kimi Code 2.9.0 through 2.11.0 no longer writes the `tasks/<taskId>.json` lifecycle sidecars;
the durable `task.started` / `task.terminated` Ops retain their schema and cover
current hosts, while the bounded sidecar reader remains a legacy fallback.
They are not inferred from `metrics.activeAgents`: that value includes the
main agent and means "recently generating or holding an LLM request", not
"background agent task still running".

## How to use the displayed capabilities

The HUD is observational: once installed and enabled, it reacts to Kimi Code
state and does not define its own slash commands. The slash commands below are
built into Kimi Code 2.11.0. HUD installation, configuration, and lifecycle
commands are documented in [README.md](README.md#安装) and
[README.en.md](README.en.md#install).

| Capability | How to trigger or configure it | What the HUD shows | Availability |
|---|---|---|---|
| HUD lifecycle | install as described in the README; plugin installs use `/plugins disable kimi-code-hud` / `/plugins enable kimi-code-hud`, while manual installs use `node <checkout>/bin/kimi-hud.mjs --off` / `--on` | the complete HUD line when enabled | available |
| permission mode | use `/permission`, `/yolo` (alias `/yes`), or `/auto` — each opens the permission mode selector, with `/yolo` / `/auto` preselecting a mode (Enter confirms) | `[Always Ask]`, `[Ask When Needed]`, or `[Never Ask]` by default (`short` wording: `[manual]`, `[auto]`, `[yolo]`) | available |
| plan mode | use `/plan`, `/plan on`, or `/plan off` | `[plan]` while plan mode is active | available |
| swarm mode | use `/swarm`, `/swarm on`, `/swarm off`, or `/swarm <task>` | `[swarm]`; fleet speed appears when multiple agent wires contribute | available |
| tower mode | start the Tower workflow with `/tower`; manage the flag under `/lab` or `[experimental.cli]` | `[tower]`; a parked main is excluded and live workers retain fleet-style speed | available behind the upstream experimental flag; no longer enabled merely by the master Beta flag |
| goal lifecycle | start with `/goal <objective>`; inspect or manage with `/goal status`, `/goal pause`, `/goal resume`, `/goal cancel`, or `/goal replace <objective>` | goal status as the badge word's color, turns, and optional turn budget | available |
| model and thinking | use `/model`; set thinking effort with `/effort` or its `/thinking` alias | model display name and thinking-effort suffix | available |
| TPS, TTFT, and generation time | run normal prompts; no separate command is required | always-rendered slot `<tps> · <gen>` (unpadded natural text width, same ` · ` join in normal and compact) whose halves hold separate placeholders: muted `⚡ -- t/s` before any TPS reading exists (never replaced by live timers) and muted `gen --s` after `·` when no timer or TTFT applies; timer precedence after `·` is live `gen` → `compacting` → `compacted` → settled `gen` → `TTFT`; live `gen` anchored at the latest user prompt; tower notification and goal-continuation turns never reset it, and 2.6.0+ `trigger: notify/continue` wins over a user-looking replay origin; settled `gen` total, `compacted` duration, and the idle last window TPS stay in the normal color afterwards (never dim from idling); TPS is the token-weighted rate `Σ output / Σ llmStreamDurationMs` over the newest ≤5 valid `step.end` samples within 10 minutes (2-minute gap resets the window; muted provisional below 3 samples; model change resets) and TTFT stays median (2.7.0 TTFT measured from `generate` entry, stream duration ending at `decoder.end()`) | available, automatic |
| compaction | use `/compact [instruction]`, or allow automatic compaction | live and most recent compaction duration in the `·` tail of the speed slot (never displacing the `⚡ -- t/s` placeholder when TPS is absent) | available, automatic |
| prompt-cache ratio | continue using the session normally; the first complete model-step usage record initializes it | always-present fixed 9-char slot: muted `Cache --%` placeholder before any sample, otherwise rounded token-weighted `Cache N%` over the newest five main-agent model `step.end` rows capped at 99% with a 2-char right-aligned number field (`Cache  5%`, `Cache 90%`); normal color while the newest sample is under 30 minutes old, muted gray from 30 minutes onward | available, automatic |
| background tasks | start a background shell task or a detached subagent; no HUD action is required | `[N task(s) running]` and `[N agent(s) running]` between model and cwd | available, automatic |
| Git and cwd | run Kimi Code inside a Git worktree; branch/dirty state changes as the worktree changes; `/worktree` or `kimi -w` can select an isolated checkout | shortened cwd, branch, and dirty `*`; the payload's branch wins when the host supplies one, while a detached HEAD or a non-repository shows no branch; the official worktree name and `detached` label remain host-only | partial — [KI-2](KNOWN_ISSUES.md#ki-2-git-is-lower-fidelity-than-the-built-in-footer) |
| Context | no HUD action; Kimi Code owns footer line 2 | context percentage and exact current/max tokens remain on line 2 | available, host-owned; the value follows `[token_counting]` strategy |
| Kimi subscription quota | use a managed Kimi model with a valid Kimi Code login; `/workspace` may switch personal/business billing scopes; refresh is automatic | 5h and mo shown together after upstream retired the weekly 7d limit (verified live 2026-12-23; 7d rendered only as fallback when no monthly window is reported); both `5h` and `mo` bars are pace-colored by estimated early exhaustion at average burn rate (`runOut = elapsed / usedRatio`): green ≤0 early (lasts to reset), yellow <1/30 of cycle early, light red <2/30, medium red <3/30, deep red ≥3/30 — in days (`1/2/3`d) for `mo` and in minutes (`10/20/30`min) for `5h` (fixed 5h cycle from `resetAt − 5h`); `mo` replaces the long countdown with one-decimal percentage and a muted `(±N.N%)` usage-minus-time delta while `5h` keeps integer percentage and countdown; bars fall back to absolute usage colors when `resetAt` is unavailable; compact percentages keep absolute-level colors; monthly kimi/code breakdown is omitted | available, automatic; fresh figures render normally, figures past the 60s TTL dim (gaining an explicit `[stale]` marker once they are more than an hour old), and anything older than one week (or fetched for a different region/credential slot/content, including a workspace-switch token rewrite) renders nothing until a refresh of the current context succeeds |
| Provider API balance | configure a provider whose `base_url` points at that provider's official host with an API key: `api.deepseek.com`, `api.moonshot.ai` / `api.moonshot.cn`, `api.deepinfra.com`, `ai-gateway.kilo.ai` / `api.kilo.ai`, or `ai-gateway.vercel.sh` | `Label Balance $N.NN` (or the balance's own currency); DeepSeek pairs it with the independent local `Session Cost ≈¥N.NN`; stale text dims | available, automatic; each adapter reports the account's prepaid credit from its own fixed endpoint — Moonshot in arrears clamps to 0 because the contract carries no negative balance; the full host-and-path list is the README support matrix |
| Subscription usage windows | configure a provider whose `base_url` points at that provider's official host with an API key: `opencode.ai`, `api.synthetic.new`, `llm.chutes.ai` / `api.chutes.ai` (or any single `<label>.chutes.ai` subdomain), `openrouter.ai` (`/api/v1`), or `api.cline.bot` | `Label 5h ▓ N% ~XhYm · 7d ▓ N% ~XdYh · mo N%` with the managed quota's gauge bars, used percentages and reset countdowns; labels come from each provider's real window lengths (1h / 4h / 5h / 1d / 7d / mo, plus OpenRouter's `life` cap label); windows labeled `5h` or `mo` share the managed pace-colored bars and fallback rules, other labels use absolute-usage colors | available, automatic; OpenRouter reports the key's spending cap rather than prepaid credit and its `/credits` route is a management-key-only surface this tool does not use; Chutes and ClinePass hide when no clean window resolves |
| Hybrid provider usage | same host rule; the shape depends on the account or key: `zhipuai-coding-plan` (`open.bigmodel.cn`, `api.z.ai`), `minimax` (`api.minimax.io`, `api.minimax.cn`, `api.minimaxi.com`), `venice` (`api.venice.ai`), `ollama` (`ollama.com`, `www.ollama.com`, `api.ollama.com`), `command-code` (`api.commandcode.ai`) | usage windows when the account reports them, otherwise a currency balance; Zhipu's CN region falls back to `Zhipu Balance ¥N.NN` when the plan itself is unusable | available, automatic; the GLM quota service reports every error as HTTP 200 plus a body `code`, MiniMax's key prefix selects the surface (`sk-api-*` balance vs token-plan windows), Venice's DIEM accounts render a `1d` allowance window, and Ollama / Command Code prefer windows over their fallback balance |
| OpenAI / Anthropic API cost | use a supported model through the official direct API; no admin credential is required | `OpenAI Session Cost ≈$N.NN` / `Anthropic Session Cost ≈$N.NN`, including main and all subagents when every nonzero ledger row belongs to that provider | available, automatic; mixed-provider or unresolved ledgers hide the whole estimate rather than undercounting; local standard-price estimate, not balance or server bill |
| layout | set `{"layout":"normal"}` or `{"layout":"compact"}` in `~/.kimi-code-hud/config.json`, or set `KIMI_HUD_LAYOUT` | normal or compact field set | available |
| color and theme | set `NO_COLOR=1` or `KIMI_HUD_NO_COLOR=1`; optionally set `KIMI_HUD_THEME=dark\|light` | plain text, fixed Catppuccin Mocha truecolor on dark, or the selected light palette | available |

`--refresh-quota` and `--refresh-provider-usage` are troubleshooting/internal
commands; normal quota and provider-usage refreshes do not require invoking
them manually.

Provider-usage labels use the full official brand and an unabridged metric
name. `Balance` means the provider-reported amount currently available. A
cost field must name its scope: `Session Cost ≈` for a local estimate,
or `Today Spent` / `Month Spent` / `Total Spent` when the provider reports that
exact server-side window. Bare `Cost`, `Bal`, `Sub`, and a generic `API` tag are
not display contracts. Subscription sources instead use the product name plus
their real quota window, such as `Kimi Code 5h 31%`.

## Readable but not rendered

The entries below are implementation inputs or future capabilities, not
supported user-facing interfaces. There is currently no stable CLI or API for
querying them. Persisted metrics files and Kimi wire records may be inspected
for development and debugging, but their on-disk shape must not be treated as a
public contract.

Since Kimi Code 0.43.0 (PR #3737, verified in 0.43.1), `wire.jsonl` may
also carry persisted wire-layer records outside the persisted record manifest:
`agent.switched` branch-switch edges, `agent.turn.started` /
`agent.turn.ended` / `agent.message.appended` projections, `human.*` mirror
records, and `context.undone` (persisted from 0.43.0; memory-only before).
Since 2.0.0 (#3778), evicted, interrupted or timed-out subagents also emit
the observable `subagent.cancelled` mirror, and in PR
#3970 (first released in upstream 2.1.0) all five `subagent.spawned` / `subagent.started` / `subagent.completed`
/ `subagent.failed` / `subagent.cancelled` mirror records become durable,
manifest-registered entries (59 → 64), so they survive session resume;
`subagent.completed` thereby persists a `usage` block and `contextTokens`,
which must never enter the session usage ledger (only `usage.record` feeds
it). In 2.3.1 the manifest grows again, 64 → 65, with
`changeNotifier.snapshot` (`agentId`, `agentsMdHash`, `agentsMdFiles`,
`skillsHash`, `subagentNames`, optional `modelPool`) as a change-notifier
blob state. In 2.4.0 it grows 65 → 67 with `mcp.server_failed` and
`mcp.server_failure_resolved`, carrying server name, transport, optional error
and recovery resolution; the HUD has no projection for any of these records.
In 2.5.3 the manifest is 65 → 69 relative to 2.3.1 (67 → 69 relative to 2.4.0):
`runtime.set_binding` is renamed to `environment.set_binding` with
`environmentId` and optional `cwd`, and `tool_select.initialized` /
`tool_select.tools_changed` carry tool definitions. The HUD renders none of
these payloads. `goal.update` adds optional `objective`, `turn.ended` replaces
optional `traceId` with `requestId`, and `task.terminated` drops `outputTail`;
the corresponding HUD reducers never consumed those fields.
In 2.6.1 the manifest drops 69 → 67: `task.waitDelivered`,
`turn.step.interrupted` and `turn.step.retrying` leave the persisted protocol,
while `interruptionReminder.requested` arrives with `agentId`, `turnId` and an
optional `ownerPromptId`. Journal metadata adds `min_protocol_version: "1.5"`.
None of those record classes feeds a HUD reducer. `turn.prompt` adds optional
`trigger: normal | notify | continue`; the HUD consumes that field so a replayed
user-looking origin cannot re-anchor generation for notify/continue turns.
`wire-events-2.6.1.jsonl` covers all five deltas, the positive normal control,
and a legacy-equivalent counterexample for the user clock. In 2.7.0 the manifest
stays at 67 record types but adds `llm.request.kind = "prediction"` and
`usageScope = "prediction"` to its unions. `wire-events-2.7.0.jsonl` covers the
released row shape, real timing samples and prediction usage; the separate
`wire-events-prompt-prediction.jsonl` proves that a declared prediction request
cannot change activity or primary model metadata. In 2.9.0 the manifest grows
67 → 68 with durable `tools.settled`; `environment.set_binding` adds
`originCwd`/`pendingBaseline`, `full_compaction.cancel` adds an optional error,
and `turn.ended` adds `replyModel`, `modelSteps` and `continuation`. None feeds
a new HUD projection. `wire-events-2.9.0.jsonl` proves those tool descriptions,
schemas, paths, errors and model attribution payloads leave metrics, persisted
state and rendering unchanged. The physical schema stays append-only
`{type, …payload, time}` lines, and every HUD reducer gates on exact known
types, so unrelated records fold as no-ops; the raw-journal versus
active-chain boundary is tracked in
[KI-18](KNOWN_ISSUES.md#ki-18-undo-branch-records-stay-in-the-wire-journal-hud-folds-the-raw-stream).

| Source | Available information | Current use | Unexposed capability / constraint |
|---|---|---|---|
| status-line payload | full cwd, context ratio, current/max context tokens, session ID, host version, and a nullable branch | model/mode/cwd/branch display; session ID locates wire data; Context stays on host line 2; host version persists into metrics state for compatibility gating | host version is available for diagnostics; full cwd is deliberately shortened; context values follow `[token_counting]` strategy; the host fills `gitBranch` asynchronously since 2.3.1 and from the remote repository since 2.5.0, and `cwd` follows `sessionWorkDir` since 2.6.0, but no environment/remote field exists; the HUD's local HEAD/dirty reads retain the boundary in [KI-2](KNOWN_ISSUES.md#ki-2-git-is-lower-fidelity-than-the-built-in-footer) |
| `step.end.usage` | `inputOther`, `inputCacheRead`, `inputCacheCreation`, `output` per model step | output + stream duration derive TPS; the three input fields derive Cache | not added to the cost ledger because `usage.record` duplicates the same request usage with a model identity |
| Cache reducer state | exact `readTokens`, `inputTokens`, and step timestamp for the newest five main-agent model steps, the last message timestamp, and their combined ratio | renders only the fixed 9-char slot: `Cache --%` (muted) when empty, else rounded `Cache N%` with a 2-char right-aligned number field over all stored newest-five samples regardless of age; `stale` (newest sample ≥30 minutes old) dims the text to muted gray without hiding it | exact `Cache N% (read/input)` is available without new wire parsing; token counts were removed with the full layout in HUD 0.6.0 |
| `usage.record` | the same four usage counters, model, and optional session/turn/prediction scope | a dedicated all-agent cursor accumulates model-scoped session totals for supported DeepSeek / OpenAI / Anthropic local cost estimates, including real prediction calls | cursor and content-free counters persist; the estimate remains hidden until every visible wire is caught up and every nonzero row belongs to the active provider, and must never also add duplicate `step.end` usage |
| per-agent wires | per-agent TPS samples, TTFT, request/turn timestamps, and agent directory identity | aggregates fleet total, contributing-agent count, average, and median TTFT | an expanded/debug view could expose per-agent rows; the one-line footer should stay aggregated |
| goal records | objective, criterion, status/reason, turns, tokens, elapsed time, and turn/token/time budgets | status (the goal word's color), turns, and turn budget | numeric token/time budget progress is readable with a reducer extension; elapsed time is no longer rendered, since the badge carries no clock; objective, criterion, and reasons are content and should not enter the footer by default |
| task records | task ID, kind, status, timestamps, timeout, plus kind-specific process/agent details | the two running counts (`tasks.bash` / `tasks.agents`) | command, PID, description, subagent type, stop reason, and output tail stay out of the footer; they belong in task/debug views |
| `subagent.spawned` model fields | display-normalized model alias and effective thinking effort per subagent (optional, added upstream 0.34.0) | not rendered | deliberately not shown: the footer stays aggregated, consistent with the fleet-speed presentation; a task/debug view could expose per-subagent model and effort |
| compaction records | begin/end timing; compaction records also carry message counts and summaries | live and last compaction duration | compaction count/message count could support diagnostics; summaries are content and should remain hidden |
| Git commands | diff stats, upstream divergence, PR number and URL | dirty boolean only, collected with a bounded cross-process 15-second per-cwd cache and `GIT_OPTIONAL_LOCKS=0` | full diff/upstream/PR parity still requires richer persistent facts and async PR lookup; the host's own `git-status.ts` became asynchronous in 2.3.1 (30 s status TTL, 2 s HEAD poll, 2 s spawn timeout), which is why a first-frame payload branch can be absent |
| quota cache | schema-v3 cache tagged with a non-reversible `contextKey` (credential slot + endpoint + credential-content digest), plus reported `usedRatio`, `resetAt`, and `fetchedAt` for known 5h, weekly, and monthly windows; legacy payloads retain exact `used`/`limit` | percentage, bar, and reset countdown; stale-usable figures dim, gaining a `[stale]` marker past the 1h mark | ratio entries carry no absolute units; v1/v2 caches are invalidated and refreshed; unknown quota windows and booster-wallet facts are not rendered; do not relabel subscription quota as token billing or API balance; only a cache matching the config's current context is shown, and any credential-file change invalidates conservatively (see [KI-17](KNOWN_ISSUES.md#ki-17-same-slot-credential-changes-invalidate-quota-conservatively)) |
| provider-usage cache | provider, one-way SHA-256 credential fingerprint, `fetchedAt`, plus normalized currency balances (balance kind) or labeled usage windows with `usedRatio`/`resetAt` (windows kind) | the active adapter's fact — a `Label Balance` amount or `Label <window>` usage bars — composing with the independent local Session Cost fact; stale fact text is dimmed | only the active credential's cache is read; API keys never enter cache, filenames, logs, or output; a payload that yields no clean fact is `invalid` and never overwrites the last good cache; the GLM CN balance fallback carries no granted/topped-up split because the report's recharge and give amounts are lifetime totals |
| model/profile config | model alias, provider, provider base URL/API key, thinking effort; potentially profile/tool metadata | an exact `managed:kimi-code` provider gates Kimi quota; provider-usage adapters are selected by the provider's official `base_url` host, never by its name, and the provider name only names the cache bucket; unknown attribution hides all quota/provider usage; official direct OpenAI/Anthropic base plus model ID selects a local pricing contract; thinking suffix | provider attribution falls back from the wire alias to the payload display string, and a display name or model id shared across providers fails closed (nothing shown) instead of guessing; each provider's credential is read only inside its own adapter; local cost estimation sends no credential; provider/profile remain available for non-secret diagnostics |
| `[models."<alias>".upgrade]` | per-alias registry migration metadata added in 2.3.1: `model`, `migration_markdown`, optional `retirement_at` (the config table is a nested subtable like `[models."<alias>".overrides]`) | not rendered | migration copy and retirement dates are host-registry content, not footer material; the HUD keeps reading only `provider`/`model`/`display_name`/capability/effort keys from the same table, and a sibling `.upgrade` subtable does not truncate them |
| upstream tip table | tip text, priority, solo/pair behavior | unused | it can be copied only with an explicit sync/drift strategy; it is not present in payload or wire data |

## 2.10.2 status-line execution, manifest and account move

- Windows custom commands now run through `cmd /d /s /c` with the whole command
  quoted and `windowsVerbatimArguments`; POSIX execution is unchanged. The
  status-line payload remains the same 10 fields, with the 300ms timeout,
  first-line/65,536-byte capture rules and cached-last-good behavior intact.
- The persisted manifest drops 68 → 64 by removing `token_counting.measured`,
  `rebased`, `truncated` and `turn_recorded`. HUD reducers never consumed them.
  The existing token-counting fixture remains a legacy no-op counterexample;
  its stripped reference baseline covers the current shape without a duplicate
  fixture. `usage.record`, task Ops and turn payloads retain their consumed
  shapes; owner moves and `turn.ended.observable = false` do not move the wire
  file boundary.
- Managed usage moves from `packages/oauth` to `packages/account`. The two
  region URLs, `limit_5h` / `limit_7d` / `limit_month_total` /
  `limit_month_code`, ratio parsing and credential boundaries remain unchanged;
  `managed:kimi-code` still gates HUD quota.
- Session indexing moves to `node:sqlite` with a direct-file fallback. The HUD
  still locates append-only `sessions/<project>/<session>/agents/<agent>/wire.jsonl`
  files directly, so the index backend is not a new HUD dependency.
- Since 2.10.1, saving a subscription model also persists its effort default;
  the old top-tier omission is gone. HUD config-derived values remain
  provisional until wire confirmation because global defaults cannot identify
  an active session's frozen start-time effort. The Beta `tui_dom` renderer is
  experimental and does not alter the stable status-line contract.

The released-source comparison, parity searches and remaining boundaries live
in [docs/upstream-2.10.2-review.md](docs/upstream-2.10.2-review.md).

## 2.11.0 manifest, wire timing and source layout

- `status-line-command.ts`, `footer.ts`, `tui/config.ts` and `git-status.ts`
  have zero range diff from 2.10.2. The 10-field payload, 300ms host runner,
  first-line / 65,536-byte capture and line-1/line-2 ownership are unchanged.
- The persisted manifest grows 64 → 66 with `auto_review.ancestry_recorded` and
  `auto_review.decision` (experimental `auto_review` tool approval review, off
  by default). HUD folds both as no-ops; `test/fixtures/wire-events-2.11.0.jsonl`
  and its stripped baseline lock that contract.
- `LoopJournal` now writes `turn.prompt` lazily at the first `step.started`
  (or appended message) instead of `turn.started`, and omits it for turns
  blocked before starting. Those blocked turns still emit `turn.ended` with
  additive `promptIds` and an `error` payload (`reason: "blocked"`, or
  `"failed"` when the block cause is not a plain block). HUD turn timers anchor
  at `turn.prompt` and close on `turn.ended`, so the user clock starts at first
  step start for 2.11.0 sessions and still closes cleanly on blocked endings.
- `taskOps.ts`, task `types.ts`/`persist.ts`, `mirrorAgentRun.ts`, `agentTool.ts`
  and plugin `manifest.ts` move under `src/features/...` (taskOps and plugin
  manifest are content-identical renames). HUD reads `wire.jsonl` and
  `task.started`/`task.terminated` payloads rather than upstream source paths;
  `ProcessTaskInfo.outputMayGrow` is additive and ignored. Task metadata
  sidecars `tasks/<taskId>.json` remain unwritten (only `output.log` bodies).
- Managed usage stays in `packages/account/src/managed-usage.ts` with the same
  region URLs, ratio fields and `managed:kimi-code` identity. Quota reset cards
  and multi-candidate `[secondary_model]` are host features outside HUD output.

Full range evidence, parity searches and live-verification gaps are in
[docs/upstream-2.11.0-review.md](docs/upstream-2.11.0-review.md).

## Token meanings

"Token statistics" is not one number. Any future component must name its layer:

| Layer | Meaning | Current visibility |
|---|---|---|
| context occupancy | tokens currently occupying the model context window | exact current/max values on host line 2; the reported value follows `[token_counting]` strategy (`measured+estimated` default / `measured` / `estimated`, overridable via `KIMI_TOKEN_COUNTING_STRATEGY`) |
| cache ratio counts | cached input tokens divided by all input tokens in the newest five main-agent model `step.end` rows | fixed 9-char slot always rendered: muted `Cache --%` placeholder when zero steps are recorded, ratio from the first recorded step even below five samples, and muted gray rather than hidden once age ≥30 minutes; exact numerator/denominator retained but hidden |
| model usage | cumulative input split and output tokens across model requests | accumulated by model across main and all subagents; rendered only as supported DeepSeek / OpenAI / Anthropic `Session Cost ≈` when the complete nonzero ledger belongs to one provider |
| goal usage | tokens charged while a goal is live, optionally against a goal token budget | persisted in goal updates; not reduced by the HUD |
| subscription quota | provider-defined subscription usage windows | Kimi Code 5h/7d/mo plus every provider-usage adapter's reported windows (OpenCode Go 5h/7d/mo, GLM Coding Plan 5h/7d/mcp, Synthetic 5h/7d/1h, Chutes 4h/1d/mo, ClinePass 5h/7d/mo, OpenRouter 1d/7d/mo/life, MiniMax/Ollama/Command Code/Venice windows) with reset displayed when the provider reports one; not token billing and not API spend |
| API balance | provider-reported prepaid monetary balance for the active API credential | DeepSeek, Moonshot, DeepInfra, Kilo, and Vercel AI Gateway balances (plus the MiniMax / Venice / Ollama / Command Code balance shapes) displayed as currency, never as a quota percentage; the GLM Coding Plan CN balance fallback appears only when the plan itself is unavailable |
| API cost estimate | local standard-price calculation over all-agent session model usage | DeepSeek / OpenAI / Anthropic `Session Cost ≈`; mixed-provider or unresolved ledgers fail closed, may compose with an independent balance fact, excludes provider-side adjustments, and never claims to be balance or final billing |

Before exposing a token value, decide whether it is per step, turn, session,
goal, model, main agent, or all agents. Do not combine those scopes under an
unqualified `Tokens` label.
