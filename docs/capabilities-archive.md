# HUD capabilities archive — per-release baseline history

- Archived: 2026-09-06
- Coverage: per-release Kimi Code baseline audits from 0.32.0 → 0.33.0
  through 0.40.1 → 0.41.0

The current contract and boundaries live in
[CAPABILITIES.md](../CAPABILITIES.md); this file is frozen reference
material, and newer release audits are appended here rather than growing
CAPABILITIES.md.

Blocks are kept verbatim as written at audit time. Where a block says
"below" or "this table", it refers to a section that has since moved to
CAPABILITIES.md. Verification annotations are preserved as written:
"covered" means covered by tests at the time of that audit, live-session
notes name the host version they ran against, and anything not dynamically
tested is labeled as such.

---

Baseline delta (0.32.0 → 0.33.0):

- The `status_line.command` payload/runner contract, footer slot order, and the
  Git status model are unchanged.
- The persisted wire manifest only adds optional fields
  (`environmentDisclosure`, `renderGeneration` on `config.update` /
  `profile.bind`); HUD reducers read known fields and ignore extras.
- The built-in registry adds `/bug` as a `/feedback` alias and rewords
  `/fork`; neither affects the HUD line.
- The v2 engine is the default and still fires `SessionStart` external hooks
  and persists the main-agent `wire.jsonl` journal.

Baseline delta (0.33.0 → 0.34.0):

- The `status_line.command` payload/runner contract, footer slot order, and the
  Git status model are unchanged (`footer.ts` and `status-line-command.ts` are
  untouched in the release range).
- Wire additions are all optional: `subagent.spawned` and agent task info carry
  optional `model` / `thinkingEffort`, `mcp.server.status` gains a `removed`
  state, and `image_source` gains an optional `id`. The records HUD reduces
  (`turn.*`, `step.end`, `llm.request`, `config.update`, `goal.*`,
  `swarm_mode.*`, `full_compaction.*`, `task.started` / `task.terminated`) are
  unchanged, so HUD parsers stay wire-compatible.
- Session metadata gains an optional `lastTurnReason`, and REST session status
  makes `max_context_tokens` optional; neither is consumed by the HUD.
- The v2 engine stays the default; `SessionStart` external hooks and
  main-agent `wire.jsonl` journal persistence are unchanged.

Baseline delta (0.34.0 → 0.35.0):

- The status-line payload, first-stdout-line contract, 300ms timeout, footer
  line ownership, and HUD-reduced wire records are unchanged.
- The host hardens its pre-trust Git and GitHub CLI probes by resolving bare
  commands through PATH to absolute paths and refusing workspace-local hits.
  HUD now applies the same boundary to its synchronous `git status` probe.
  When the host later extended this boundary (upstream PR #3964, first released in 2.1.0), HUD added `core.fsmonitor=false` and a null `core.hooksPath`. These
  suppress those two mechanisms, but do not block a clean filter selected by
  `.gitattributes`: the 2026-09-23 synthetic probe reproduced that command
  running through HUD's former `git status` call. The later 2.1.0 review
  replaces that call with index inspection; see [KI-20](../KNOWN_ISSUES.md#ki-20-git-status-probe-still-runs-repository-configured-clean-filters).
  The old status call rejected `--no-ext-diff --no-textconv`; the replacement
  uses these options on its cached diff call.

Baseline delta (0.35.0 → 0.36.0):

- The status-line payload and runner contract remain the same 10 fields, first
  stdout line, and 300ms ceiling; footer line 2 remains host-owned.
- The persisted manifest adds `plugin.session_start { content: string | null }`.
  HUD treats it as an unknown row, does not retain `content`, and locks that
  boundary with an adversarial-content regression test.
- Experimental subagent model pools can put nonzero usage from different
  providers in one all-agent ledger. A provider Session Cost now fails closed
  for mixed or unresolved ledgers instead of silently pricing only the active
  provider's subset.
- The experimental fullscreen TUI does not alter the static status-line
  contract. Interactive fullscreen rendering remains a manual verification
  gap tracked as KI-8; it is not claimed as dynamically tested here.

Baseline delta (0.36.0 → 0.36.1):

- The status-line payload, first-line stdout contract, 300ms host ceiling,
  footer ownership, persisted wire manifest, provider/usage/goal structures,
  and plugin manifest remain unchanged.
- Nested subagent task metadata is additive: task information gains optional
  `agentId`, `subagentType`, and `parentToolCallId`, while KAP `/tasks` exposes
  `agent_id`, `subagent_type`, and `parent_tool_call_id`. HUD task badges still
  consume only `taskId`, `kind`, and `status`, so the counts remain compatible.
- New `event.plugin.changed` / `event.capability.changed` event variants and
  independent approval/question IDs are ignored by the HUD's known-event
  reducers. Background task previews are sanitized upstream before display.
- Experimental automatic session titles were default-off at 0.36.1 and outside
  the HUD contract; the HUD does not consume or persist session titles.
  (Superseded in 2.3.0: `auto_session_title` now defaults to `true` and the TUI
  writes it into `tui.toml`; it stays host-owned and the HUD still neither reads
  nor persists session titles — see the 2.2.0 → 2.3.1 delta below.)

Baseline delta (0.36.1 → 0.37.2):

- The status-line payload, first-line stdout contract, 300ms host ceiling,
  and footer line ownership are unchanged. Footer line 2 gains a longer-lived
  `warningHint` shown only when no transient hint is active; line 2 remains
  host-owned.
- The persisted wire manifest drops five transient record types (`cron.*`,
  `permission.rules.add`, `skill.activate`) and adds durable `prompt.accepted`,
  `runtime.set_binding`, and `tower_mode.enter` / `tower_mode.exit`. HUD
  reducers gate on known types; this 0.39.0 prep branch now folds the Tower
  pair and renders `[tower]`, while every other addition remains ignored.
- Durable wire records now always carry a `time` stamp; HUD reducers already
  read `time` defensively, so the change is additive.
- agent-core-v2 rewired its journal internals from op-based Models to
  Event2/defineState. The on-disk wire format, session layout, quota endpoint,
  plugin manifest, and hook payloads are unchanged.

Baseline delta (0.37.2 → 0.38.0):

- The `status_line.command` payload/runner contract, the first-stdout-line
  contract, the 300ms host ceiling, footer line ownership, and the Git status
  model are unchanged; `footer.ts`, `status-line-command.ts`, and
  `git-status.ts` are byte-identical across the release range.
- The persisted wire manifest grows from 48 to 55 record types: `cron.add`,
  `cron.cursor`, `cron.delete`, `staleGuard.recorded`, `staleGuard.cleared`,
  `task.waitDelivered`, and `token_counting.turn_recorded` are new, and every
  durable record now carries a required `agentId` (the host backfills it when
  replaying older journals; `WIRE_PROTOCOL_VERSION` stays 1.5). HUD reducers
  read known fields and ignore the additions, so wire parsing stays
  compatible.
- Failed or interrupted steps now also persist a `step.end` record, but
  without `usage`, `llmFirstTokenLatencyMs`, or `llmStreamDurationMs`. The
  HUD gates — TPS requires nonzero `output` and a valid stream duration,
  cache-hit requires all four usage fields, turn requires `finishReason ===
  'end_turn'` — filter these rows, so no statistic is polluted; only
  `lastStepEndAt` updates early for a failed step, which makes the last-step
  presentation more accurate and is recorded as a variant.
- Quota: the managed usages endpoint for mainland-cn is unchanged
  (`https://api.kimi.com/coding/v1/usages`), and 0.38.0 adds a global region
  (`https://api.kimi.ai/coding/v1/usages`, with credentials persisted in a
  scoped slot `credentials/kimi-code-env-<16 hex>.json` via
  `packages/oauth/src/region.ts` / `managed-kimi-code.ts`). Shipped in HUD
  v0.7.3, the detached `--refresh-quota` path now
  resolves the region (env `KIMI_CODE_OAUTH_HOST` / `KIMI_OAUTH_HOST`, then
  the `[providers."managed:kimi-code"]` `oauth` sub-table and `base_url` in
  config.toml, then the mainland default), derives the credential file from
  the persisted `oauth.key`, and sends the token only to the two official
  hosts, failing closed on any custom or mismatched configuration. The
  render hot path is unchanged, and `quota.json` carries no account,
  credential-slot, or endpoint tag. After an account or region switch, the
  previous cache may continue to render; the 60s TTL marks it stale and
  schedules refresh but does not evict it. A successful refresh replaces the
  value, while repeated 401/403 responses with a remaining `refresh_token`
  may preserve the stale value beyond one TTL.
- The `SessionStart` hook, plugin manifest, `KIMI_CODE_HOME` resolution, and
  credentials directory layout are unchanged; upstream only moved internal
  modules between packages.

Baseline delta (0.38.0 → 0.39.0):

- The `status_line.command` payload/runner contract is unchanged: the 300ms
  host ceiling, 1s rerun interval, and 64KB capture budget are the same, and
  the payload still carries no `towerMode` field. The wire event set stays at
  55 record types with no renames, so HUD reducers need no rework for the
  events.
- Tower became a first-class orchestration mode (`/tower`, PR #3099) behind
  the experimental `KIMI_CODE_EXPERIMENTAL_TOWER` flag (off by default). The
  durable `tower_mode.enter` / `tower_mode.exit` records carry a required
  `agentId`, and `enter` gains an optional `sessionId`, which the HUD ignores
  while keeping the boolean last-enter/exit-wins fold over both Tower records
  and the upstream `tower` / `tower.owner` state keys (`tower.owner` is not
  itself a wire record); it renders the `[tower]` accent badge (covered, verified
  end to end against a live 0.39.0 `/tower` session). The
  host `AppState` exposes `towerMode`, but the status-line payload does not
  carry it, so it stays host-owned and is not drawn by the command. A one-time
  bounded projection upgrade re-scans existing main-wire history so a resumed
  Tower session is not stuck off because an older HUD cursor passed the enter
  row; sessions with no Tower records keep the prior badge (`towerMode`
  defaults false).
- Concurrent `subagent_fork` (PR #3007, `KIMI_CODE_EXPERIMENTAL_SUBAGENT_FORK`,
  off by default) forks subagents that keep the ordinary session layout
  (`agents/<id>/wire.jsonl`) and report task `kind` as `agent`; session
  discovery and usage enumeration are unaffected (covered).
- The shared protocol `taskSchema` adds optional `parent_tool_call_id` and
  `run_in_background`, and KAP REST adds `POST /tasks/{id}:detach`; both are
  host-owned and not consumed by the HUD.
- `--allow-remote-terminals` was removed; it is a host security surface with no
  HUD dependency.

Baseline delta (0.39.0 → 0.39.1):

- The `status_line.command` payload/runner contract, first-stdout-line
  contract, 300ms host ceiling, footer line ownership, Git status model, and
  persisted wire manifest are unchanged; `status-line-command.ts`, the footer,
  and `wire-manifest.d.ts` are untouched in the release range, so HUD reducers
  need no rework.
- Additive upstream changes are all outside HUD consumption: `turn.started`
  prompt attachments gain an optional `file` variant, a global
  `event.config.warning` push and kap-server `event.config.changed` fan-out
  were added on the WebSocket side, and the shared REST `GET /v1/auth` summary
  renames `ready` to `models_ready` and drops `default_model`. The HUD parses
  no `promptAttachments`, consumes no WebSocket events, and does not call
  kap-server REST, so these are ignored rather than consumed.

Baseline delta (0.39.1 → 0.40.0):

- The `status_line.command` payload/runner contract is unchanged:
  `status-line-command.ts` is untouched in the release range and the payload
  keeps the same fields, so HUD parsing needs no rework.
- The persisted wire manifest grows from 55 to 60 record types: new
  `prompt.aborted` / `prompt.completed` / `prompt.steered` and
  `turn.step.interrupted` / `turn.step.retrying` records. HUD reducers gate on
  known types and ignore the new records; `usage.record`, `task.started`, and
  `task.terminated` payloads are unchanged (covered).
- `config.update` / `profile.bind` drop the optional
  `environmentDisclosure.date` subfield, and `turn.prompt` gains an optional
  `promptId`; the HUD folds read fixed field sets — it never read
  `environmentDisclosure` — so removals cannot surface and additions are
  ignored (covered).
- `plan.revision` renames `path` to `key`; the HUD folds no `plan.revision`
  rows (host-owned).
- `tower_mode.enter` gains an optional `base` field, tower mode becomes
  mutually exclusive with plan/swarm mode, and upstream tower workers now
  start from the base checkout's uncommitted changes. The HUD's
  last-enter/exit-wins boolean fold ignores the new field and keeps working
  (covered; the worker-checkout change is an upstream workflow fix with no
  HUD surface).
- The footer line-1 permission badge wording is now sourced from a new
  `permission-mode.ts` display table (`manual` → "Always Ask", `yolo` →
  "Ask When Needed", `auto` → "Never Ask"). The payload `permissionMode`
  values are unchanged; the HUD mirrors the official labels by default
  (`[Always Ask]` / `[Ask When Needed]` / `[Never Ask]`), with the historical
  short badges available via `KIMI_HUD_PERMISSION_NAMES=short` (covered;
  `short` is a HUD presentation variant, and the always-present manual badge
  renders in a faded primary blue (`#54658A` dark / `#7D92B8` light) so muted
  gray keeps its reserved inferred/degraded meaning).
- The shared protocol `sessionAgentConfigSchema` gains optional `tower_base`,
  kap-server REST adds workspace/skill/prompt routes, `kimi acp` no longer
  honors `KIMI_CODE_LEGACY_FLAG`, and the `[secondary_model]` subagent pool
  is enabled by default; none of these touch the status-line payload or the
  wire records the HUD folds (host-owned / not consumed).
- Upstream now parses `git status --porcelain` with `-z` for non-ASCII paths
  (PR #3415). The HUD's own dirty probe reads non-`-z` porcelain output but
  only derives a boolean from any non-`##` line, so quoted non-ASCII paths
  cannot flip it (verified, no HUD impact).

Baseline delta (0.40.0 → 0.40.1):

- The `status_line.command` payload/runner contract, the footer, the shared
  protocol, KAP WebSocket event schemas, and the task/subagent record shapes
  are all untouched in the release range, so HUD parsing needs no rework.
- The persisted wire manifest grows from 60 to 62 record types: new
  `file_history.checkpoint` / `file_history.tracked` records behind the
  experimental turn-level file history flag. HUD reducers gate on known types
  and ignore both records; their payloads carry only path/hash/size metadata,
  not file contents (covered).
- The agent state manifest drops the internal `agentsMdReminder.pending` key
  and adds a `fileHistory` key; no consumer reads agent state directly
  (host-owned).
- kap-server REST registers experimental file-history routes; the HUD calls
  no kap-server REST (host-owned).
- Other upstream fixes (AGENTS.md re-reminder after context loss, kimi-cli
  migration re-prompt, vscode engine-backed @ suggestions) sit outside HUD
  consumption (not consumed).

Baseline delta (0.40.1 → 0.41.0):

- The `status_line.command` payload/runner contract is unchanged:
  `status-line-command.ts` does not appear in the release range, so HUD
  parsing needs no rework. `footer.ts` changes only a header comment
  (`[ask-when-needed]` → `[Ask When Needed]`), kap-server and the shared
  protocol are untouched, and `paths.ts` only adds the survey-state file
  (covered / host-owned).
- The persisted wire manifest shrinks from 62 to 60 record types:
  `staleGuard.recorded` / `staleGuard.cleared` are removed (upstream PR
  #3517, not listed in the changelog), and the agent state manifest drops
  the `staleGuard` key. The HUD never consumed these records at runtime;
  its fixture still locks correct folding for pre-0.41.0 sessions that
  contain them (covered).
- `turn.ended` gains an optional `stopReason`, and the state manifest adds
  `fullCompaction.wireRanges`, `toolDedupe.handoffPhase`, and an optional
  `stopCode` on task entries. HUD folds read fixed field sets, so the
  additions are ignored (covered; `stopReason` is readable-but-unrendered).
- #3515 shipped without a changeset entry: `/ask-when-needed` and
  `/never-ask` are removed, and `/yolo` (alias `/yes`) / `/auto` now open
  the permission selector with the corresponding mode preselected instead
  of switching immediately. `PERMISSION_MODE_DISPLAY_NAMES` is unchanged
  ("Always Ask" / "Ask When Needed" / "Never Ask") and the payload values
  are unchanged, so the badge mapping stays valid (covered; the trigger
  column below is updated).
- #3522 lets background question tasks stay running across turns, so a
  pending question can now appear in the HUD's task badge where questions
  previously vanished at turn end — this matches the built-in footer's
  every-non-agent-kind-is-a-task bucket rule and is locked by wire and
  sidecar fixture tests (covered, presentation-layer change).
- Other changes sit outside HUD consumption: turn-level file history
  becomes always-on (#3525), an occasional session rating prompt (#3516),
  tower-mode fixes under the experimental flag (#3461, plus the #3549 web
  tower UI), and print-mode session records no longer being lost on error
  exits (#3531) (host-owned / not consumed).


Baseline delta (0.41.0 → 0.43.1), reviewed 2026-09-17:

- Target: annotated `@moonshot-ai/kimi-code@0.43.1`, tag object
  `a3c66ba1b019c37e4069c5611266669d0438eb62`, commit
  `75ac010bcb2050338444455de8328492d152c919`; 107 commits from the HUD
  baseline, including 52 after 0.42.0.
- #3787 changes managed quota to ratios. The consumer fix uses schema v3,
  preserves the old API parser as a fallback, and renders Monthly totals
  with a correctly derived kimi/code split (#31).
- #3737 adds wire-layer branch and human records outside Event2's generated
  manifest. #29 fixtures are retained. The historical 0.38.0 observation
  above that an unchanged manifest accompanied unchanged consumed semantics
  must not be used as a general rule: wire-layer writers also define the
  persisted contract. KI-18 describes the source-verified raw-journal boundary.
- The Event2 manifest contains 59 entries (was 60): `prompt.accepted` is
  removed and `turn.prompt.turnId` is optional. Existing consumed step/usage
  fields remain supported; human mirrors are not counted a second time.
- The status-line runner is unchanged. The new `ctrl+o expand/collapse`
  hint moves to host-owned line 2 with a custom command. Permission display
  names and plugin manifest/SessionStart contracts remain unchanged.
- This is source and synthetic-fixture verification on an unmerged candidate,
  not live TUI acceptance or a HUD release. See
  [the full review](upstream-0.43.1-review.md) for decisions and remaining gates.

Baseline delta (0.43.1 → 2.0.0), reviewed 2026-09-17:

- Target: annotated `@moonshot-ai/kimi-code@2.0.0`, tag object
  `834bdd50b10b53b90d2ce5d72f5864a8a2309492`, commit
  `1b89e4b039f052d10f258464413b2047acca12ba`; 29 commits from the HUD
  baseline, 370 files (+12928/−4380). The upstream marketing major jumped
  with no breaking or behavioral change on any HUD-consumed surface.
- `subagent.cancelled` (#3778) is a new observable Event2 mirror outside the
  Event2 manifest: evicted, interrupted or timed-out subagents report
  cancelled instead of failed/aborted. Locked as a neutral row class in
  `test/wire-row-classes.test.mjs`. (Range-scoped: PR #3970 later registers all five `subagent.*` mirrors
  as durable manifest entries; it first shipped in 2.1.0 — see the prep delta
  below.)
- The Event2 manifest, `StatusLinePayload` (10 fields), the quota endpoint
  (ratio model of #3787), permission labels and the locked kap
  subagent/task schemas are unchanged; events-zod only gains
  `subagentCancelledEventSchema`.
- #3784 uploads images as file references and drops over-budget media with
  a warning (`media.budgetDropped` state key): request composition only, no
  consumed wire or payload surface changes.
- Additive: `/desktop` (alias `/install-desktop`) with `kimi install-app`,
  terminal Mermaid rendering (`[markdown] mermaid = "off"`), diff code
  block highlighting, skill scopes, and the "Kimi Browser Extension"
  display rename (#3803, host-owned panels). None touch HUD line 1.
- Source and synthetic-fixture verification on an unmerged branch; the
  0.43.1 live TUI/managed-account acceptance carries over and remains
  pending. See [the full review](upstream-2.0.0-review.md).



Baseline delta (2.0.0 → 2.0.2), reviewed 2026-09-23:

- Target: annotated `@moonshot-ai/kimi-code@2.0.2`, tag object
  `c98339a1867e0843d192b8f7454d7ae3dcd5d8d8`, peeled commit
  `9d07f634be94ebeb1deba2f55d247807cf729315`; 33 commits after 2.0.0.
  The official release was published 2026-09-19.
- 2.0.1 adds `api_key_env` provider credentials (upstream #3762); 2.0.2 fixes
  resumed-message ordering, compaction after switching to a smaller context
  window, project-root assumptions, duplicate in-flight messages and web UI
  interactions. These do not change the HUD status-line payload.
- `StatusLinePayload` remains the same 10 fields; `footer.ts`,
  `status-line-command.ts` and `git-status.ts` are unchanged in the range.
  The wire manifest remains 59 record types with no additions or removals;
  additive optional fields include `prompt.steered.messageId`,
  `turn.ended.traceId`, and `turn.steer.messageId` / `promptIds` / `turnId`.
  State snapshots add optional `reasoningKey` and `origin.inTurn`; KAP adds
  optional `turn.ended.traceId`. Neither consumer derives behavior from them.
- DeepSeek `api_key_env` was a HUD P2 gap on both branches at review time.
  PR #46 merged the fix into `main` on 2026-09-23; the later 2.1.0
  review branch integrates it. See [KI-21](../KNOWN_ISSUES.md#ki-21-provider-balance-does-not-resolve-api_key_env).
- The #44 Git-probe prep was re-audited: `core.fsmonitor=false` and the null
  hooks path do not prevent `.gitattributes`-selected clean filters from
  running. A temporary synthetic repository reproduced execution through the
  exact HUD probe. This remains an open P1 in [KI-20](../KNOWN_ISSUES.md#ki-20-git-status-probe-still-runs-repository-configured-clean-filters).
- Upstream PR #3970's five durable `subagent.*` records are outside
  2.0.2 and first shipped in 2.1.0. The HUD prep fixture covers all five;
  both HUD and usage token ledgers continue to count `usage.record` only.
  At this 2.0.2 review point, the 2.1.0 release contract had not yet been
  audited by the HUD; the 2.1.0 delta below supersedes that status.
- The full evidence and verification limits are in
  [the 2.0.2 review](upstream-2.0.2-review.md).

PR #3970 prep (branch retains the `upstream/2.0.3-prep` name; upstream first shipped it in 2.1.0):

- Target: upstream PR #3970 (merge
  `895e9d9b868cf9899e444784130fa1946c6cef6c`), carried on the
  `upstream/2.0.3-prep` branch. Upstream 2.1.0 shipped with #3970 on
  2026-09-23. At prep time, exact tag/range evidence was pending; the 2.1.0
  delta below records its later audit. The branch name remains historical.
- PR #3970 promotes the five `subagent.*` mirror records — `spawned`,
  `started`, `completed`, `failed`, `cancelled` — from observable-only to
  durable, manifest-registered records: the Event2 manifest grows 59 → 64
  entries, reversing the 2.0.0 observation that these records live outside
  the manifest. Persistence makes them a stable post-resume input; the HUD
  keeps folding them as no-ops.
- `subagent.completed` now persists a four-counter `usage` block and
  `contextTokens`. The session usage ledger stays keyed on `usage.record`
  only; the boundary is locked by the renamed `subagent lifecycle records`
  scenario plus a dedicated ledger regression in
  `test/wire-row-classes.test.mjs`, with
  `test/fixtures/wire-events-subagent-cancelled.jsonl` covering all five
  classes.
- Replacing the KI-15 lost-then-resumed heuristic with the durable
  `subagent.*` lifecycle was deferred to the 2.1.0 baseline review below;
  that review leaves the optional runtime change open and validates the fixture
  against the released tag.
- Documentation and fixture prep only; no HUD runtime behavior change. The
  branch remained unmerged pending the released-range audit and issue #45
  checklist. The subsequent integration brought main onto this branch and
  addressed KI-20; release-day acceptance remains separate.

Baseline delta (2.0.2 → 2.1.0), reviewed 2026-09-23:

- Target: annotated `@moonshot-ai/kimi-code@2.1.0`, tag object
  `93a83aafacf91cc595a7b66f0ecb637f23859f77`, peeled commit
  `52437299ff78de3d0aff7f38f054e5eb20c512e5`; exact range contains
  24 commits and 319 changed paths. [Full review](upstream-2.1.0-review.md).
- PR #3970 first ships five durable `subagent.*` lifecycle records; the
  Event2 manifest grows 59 → 64. The prep fixture covers all five and
  explicitly excludes `subagent.completed.usage`/`contextTokens` from the
  session usage ledger. The manifest link in `CAPABILITIES.md` now targets
  the release commit.
- PR #3964 delays the built-in footer Git probe until `getStatus()` and
  injects background Git config/diff safeguards. The HUD's existing prep
  probe initially covered `core.fsmonitor` and hooks but still executed a
  clean filter. This review branch replaces status with index metadata and
  cached diff inspection; isolated clean/process-filter regressions pass.
  KI-20 and issue #44 remain open for real 2.1.0 host acceptance.
- `status_line.command` payload and 300 ms host timeout, the managed usage
  endpoint, and `usage.record` remain contract-compatible. Fullscreen's new
  `tui_mode` setting and interactive controls are host-owned; 2.1.0 live
  HUD acceptance is still unverified.

Baseline delta (2.1.0 → 2.2.0), reviewed 2026-10-15:

- Target: annotated `@moonshot-ai/kimi-code@2.2.0`, tag object
  `f9c6b3cfa0c232e651136b801c616df7e710a66b`, peeled commit
  `472192c34c1efad89a369870eff0da0b708ce9bb` (published 2026-10-14 15:31 UTC).
  The exact range from `52437299ff78de3d0aff7f38f054e5eb20c512e5` contains 40
  commits, 522 changed paths and +27,728/−18,273 lines, and includes the 2.1.1
  patch release. [Full review](upstream-2.2.0-review.md).
- The Event2 persisted manifest stays at 64 record types with no additions,
  removals or renames. The only payload change is `TowerModeEnterPayload`
  losing its optional `base` field, which also drops the `tower.base` state
  from `tower_mode.enter` / `tower_mode.exit`; the HUD reduces those records by
  type and never read `base`, so the tower badge is unaffected.
- `status-line-command.ts`, `footer.ts`, the slash-command registry (43
  entries at both endpoints) and `tui/config.ts` are byte-identical across the
  range: the 10-field payload, the 300 ms ceiling, the first-stdout-line
  contract and the `[status_line]` config contract carry over unchanged. The
  display-side change is `USER_MESSAGE_BULLET` `✨ ` → `❯ ` in
  `apps/kimi-code/src/tui/constant/symbols.ts`; the showcase pages and their
  exported PNGs were regenerated with the new marker.
- 2.1.1 reverts the 2.1.0 workspace-trust hardening: PR #4013 rolls back
  #3964, `apps/kimi-code/src/utils/git/git-args.ts` is deleted and
  `git-status.ts` returns to plain synchronous Git calls. The HUD's probe
  hardening is self-held and stays; KI-7 and KI-20 now record the revert
  instead of an upstream dependency.
- Prep pins superseded: PR #3970's merge commit `895e9d9b` and the
  "v2.0.3 candidate" wording no longer describe the released line. The
  manifest link in `CAPABILITIES.md` targets the 2.2.0 commit, and the
  row-class fixture comment cites the released 2.1.0/2.2.0 tags.
- Fullscreen semantics: what was an env-gated experiment through 0.38.0 is a
  persistent `tui_mode` preference from 2.1.0 on, entered through
  `[status_line]`-preserving `tui.toml` writes or `/settings`. The static
  status-line contract still does not depend on it — `status-line-command.ts`
  and `footer.ts` are byte-identical across the 2.1.0 → 2.2.0 range, and the
  `[status_line]` round-trip is upstream behavior, verified by
  `test/sync-status-line.test.mjs`'s "preserves other sections and status_line
  keys". The interactive fullscreen frame itself remains a manual gap (KI-8):
  the recorded Windows row used 2.0.0 and the pre-2.1.0 switch.
- Out of range: PR #4201 (asynchronous footer Git cache, `gitBranch` may be
  `null` on the first frame) merged upstream on 2026-10-14 but is absent from
  the 2.2.0 tag, so its behaviour is not part of this baseline. The HUD's
  null-branch HEAD fallback is prep for it; on 2.2.0 it stays off the normal
  rendering path and only fires when the host's git read fails or times out.

Baseline delta (2.2.0 → 2.3.1), reviewed 2026-10-23:

- Target: annotated `@moonshot-ai/kimi-code@2.3.1`, tag object
  `71a07ca316d31cea0db4adbf6a032e8bda8143f9`, peeled commit
  `684bae9ea6a437f3bae98bba1dcb797a917d500b`. The range is not linear: the
  merge-base `c69bd6c5a0` is behind both endpoints, and the 37 commits / 481
  changed paths (+27,446/−8,387) include the 2.3.0 release.
  [Full review](upstream-2.3.1-review.md).
- PR #4201 (asynchronous footer Git cache) ships in this range. `git-status.ts`
  now exposes a cache whose `getStatus()` only reads state: the first read, a
  30 s status TTL expiry, a HEAD change (2 s poll) or an explicit `refresh()`
  schedules a background `git status`, with a 2 s spawn timeout replacing the
  former 500 ms one. A first-frame `gitBranch: null` is therefore the normal
  state in a repository, so the HUD's HEAD fallback (issue #54) is on the
  regular rendering path; a payload branch still wins, and a detached HEAD or
  non-repository still renders no branch. `footer.ts` changes only in Git-cache
  lifecycle (`dispose()` on workDir change and `dispose()`, plus a
  `refreshGitStatus()` entry point): no label, slot order or line-2 change.
  `status-line-command.ts` is byte-identical (`6482a4ac7c`).
- The Event2 persisted manifest grows 64 → 65 with
  `changeNotifier.snapshot` (`agentId`, `agentsMdHash`, `agentsMdFiles`,
  `skillsHash`, `subagentNames`, optional `modelPool`); the record also joins
  the change-notifier state of `context.*` rows. Every HUD reducer gates on
  exact known types, so it folds as a no-op; the row-class fixture suite gained
  a positive fixture and a counterexample for it.
- `tui.toml` key movement: `auto_session_title` is a new top-level key whose
  default is `true` (the TUI always writes it), while `disable_feedback_survey`
  is kept only as a readable legacy key and is no longer written unless it was
  already present (`removeLegacySurveySetting` clears it on migration). Both
  changes are host-owned; the HUD only adds or removes `[status_line]`'s
  `command`, and install/uninstall round-trips a 2.3.x `tui.toml` unchanged.
- `config.toml` gains `[models."<alias>".upgrade]` (`model`,
  `migration_markdown`, optional `retirement_at`) as a nested subtable next to
  the existing `[models."<alias>".overrides]`, a top-level
  `disable_feedback_survey` mirror of the TUI legacy key, and
  `[mcp].default_deferred` for on-demand MCP tools. Persisted model keys
  (`support_efforts`, `default_effort`, `capabilities`, `max_context_size`,
  `display_name`) and the `managed:kimi-code` provider constant are unchanged,
  so provider attribution and the quota gate keep working; the HUD reads none
  of the new keys.
- The managed `/models` ingestion switches to the unified schema
  (`limit.context`, `modalities.input`, `reasoning.{type,effort}`), but the
  aliases written into `config.toml` and the `capabilitiesForModel` value set
  are unchanged, so this is an ingestion-layer change only.
- Workspace trust reads/writes move into `workspaceTrustStore.ts` (same
  `KIMI_CODE_TRUST_WORKSPACE` surface), and a cross-process session-lock
  directory appears at `<KIMI_CODE_HOME>/locks/sessions/`; wire rewrite/repair
  now takes that lock. The HUD reads neither file, and its cursor already
  detects a rewritten journal through size/inode/tail-digest fingerprints.
- Unchanged seams, verified by blob identity or by absence from the 481-path
  list: `status-line-command.ts`, the slash-command registry (43 entries),
  `permission-mode.ts`, `thinking-config.ts`, `working-tips.ts`, the plugin
  manifest/manager files, `managed-usage.ts`, `region.ts`, the usage/task/goal/
  swarm/tower/compaction op files, and the `wire.jsonl` path plus `tasks/`
  sidecar layout.

Baseline delta (2.3.1 → 2.4.0), reviewed 2026-10-30:

- Target: annotated `@moonshot-ai/kimi-code@2.4.0`, tag object
  `b8f43387e0b4af152fbdcb3c6f78c432f15fb649`, peeled commit
  `f26e4d91ef8d5d233f6c20b42a150f96924d4f5e`. The range is not linear: the
  merge-base `ce0834a8f301b89cc4523499a3e074c36851de8f` is behind both
  endpoints, and the 49 commits / 705 changed paths (+36,823/−11,475) carry
  2.3.2 and 2.3.3 through release-sync merges.
  [Full review](upstream-2.4.0-review.md).
- `status-line-command.ts` (blob `6482a4ac7c`), `footer.ts` (`d9fd3868f3`),
  `git-status.ts` (`380015fecb`), `tui/config.ts`, `thinking-config.ts`, the
  plugin manifest/manager and `managed-usage.ts` are byte-identical at both
  endpoints. The 10-field payload, 300 ms host ceiling, first-line contract,
  footer slots, Git cache and managed-quota response parser therefore carry
  over without a consumer change.
- Upstream 2.3.2 changed replay of legacy `swarm_mode.enter` rows whose
  `trigger` is `tool`: both `swarmOps` and transcript `foldFacts` now ignore
  them. The HUD previously lit `[swarm]` for every enter row; issue #62 fixes
  `src/metrics-session-meta.mjs` to use the same predicate, with reducer,
  persisted-state and render counterexamples plus manual/exit/legacy-missing-
  trigger controls.
- The Event2 persisted manifest grows 65 → 67 with `mcp.server_failed` and
  `mcp.server_failure_resolved` (`agentId`, `serverName`, `transport`, optional
  `error`, and `resolution` on recovery). The HUD has no MCP-failure projection;
  `wire-events-mcp-failures.jsonl` proves both record classes and the optional-
  error shape fold as no-ops without leaking diagnostics into the footer.
- Presentation parity: the three permission display names are unchanged, but
  Never Ask descriptions and the `/auto` tip now disclose that Plan-mode plans
  still wait for review. Plan entry becomes user-only, `/import-sessions` joins
  the slash registry (43 → 44), `/provider refresh [providerId]` is added, and
  the old input-area todo panel / `Ctrl-T` shortcut is removed. None of those
  descriptive texts or shortcuts is reproduced by the HUD; the `planMode`
  boolean and permission stable ids are unchanged.
- `config.toml` adds only `[mcp].reconnect_initial_delay_ms` and
  `reconnect_max_delay_ms` in the SDK schema, both unread by the HUD. Managed
  `/usages` and credential-file handling are unchanged. PR #4311 adds logged-out
  region inference (`region.json`, marker/cache/local signals); it does not add
  a credential or change the HUD's authenticated env → oauth-ref → official-
  endpoint whitelist, so the HUD does not consume it.
- Idle web/desktop sessions can unload after 30 minutes and later resume as
  `reclaimed`; this suppresses duplicate SessionStart/SessionEnd hooks but does
  not change the session directory or wire layout. Normal startup/resume hook
  semantics are unchanged. Claude/Codex imports write the standard layout via
  `migration-legacy`; subagent partial-output work changes task output text,
  not `task.started` / `task.terminated` or sidecar schemas.


Baseline delta (2.4.0 → 2.5.3), reviewed 2026-11-11:

- Target: annotated `@moonshot-ai/kimi-code@2.5.3`, tag object
  `cf71981af39152921167175b46124c6c7e82b132`, peeled commit
  `5af9942e9fb789b6a1530830575b3768499932e9` (published 2026-11-10 13:06 UTC).
  The range is not linear: merge-base `78b72fe456ac730a1970ded9bb0d28f8b584ab95`
  is behind both endpoints, and the 82 commits / 1,513 changed files
  (+77,274/−92,878) include 2.4.1 and 2.5.0–2.5.3.
  [Full review](upstream-2.5.3-review.md).
- `status-line-command.ts` remains blob `6482a4ac7c`: the 10-field payload,
  first-line rule, capture cap, 300 ms host deadline and cached-frame behavior
  are unchanged. The footer gains an environment slot and #4649 routes remote
  cwd/Git through core, but no environment/remote field reaches the payload.
- Issue #69 remains a P1 consumer follow-up: the HUD can show the remote branch,
  while its dirty marker still comes from a local probe. Missing local paths
  degrade to branch-only; an identical local repository path can misattribute
  dirty state. The null-branch HEAD fallback has the same ambiguity. A local
  symbolic-HEAD guard is only a partial fix and must not claim to resolve that
  collision without an authoritative environment signal.
- The Event2 manifest grows 67 → 69: `runtime.set_binding` becomes
  `environment.set_binding`, and `tool_select.initialized` /
  `tool_select.tools_changed` arrive. `wire-events-2.5.3.jsonl` proves their
  cwd/descriptions/schemas leave metrics, persisted state and rendering
  unchanged. Unread payload deltas also include changeNotifier workspace fields,
  goal.update objective, turn.ended requestId replacing traceId, and
  task.terminated dropping outputTail.
- Plugin locale/marketplace additions, the environment allowlist item, host
  config additions/removals and model-refresh comparison changes do not alter
  HUD installation or its consumed model/quota fields. Managed usage and managed
  model ingestion are byte-identical; permission names and the 44 slash-command
  names are unchanged.
- KI-8's current stable entry procedure remains valid: PR #4771 is outside the
  2.5.3 tag. Its commented tui_mode default, per-process boolean override,
  experimental fullscreen default and terminal fallback are #70 prep only.
  Live 2.5.3 TUI/remote/fork, managed-account/DeepSeek and KI-20 real-host
  acceptance remain unverified.

Baseline delta (2.5.3 → 2.6.1), reviewed 2026-11-13:

- Target: annotated `@moonshot-ai/kimi-code@2.6.1`, tag object
  `be40a45d36d3a856bfcb5b4366073a88f52f9033`, peeled commit
  `30e3ce442ae850a7461b80f2ce209cd73a301d02` (published 2026-11-13 07:11 UTC).
  The range is not linear: merge-base `244819a526026f8b26177b9780a64889c18fa18c`
  is behind both endpoints, and the 102 commits / 1,205 changed files
  (+74,207/−75,893) include 2.6.0 and 2.6.1. [Full review](upstream-2.6.1-review.md).
- `status-line-command.ts` remains blob `6482a4ac7c`: 10 fields, first-line
  output, 65,536-byte capture and the 300 ms host deadline are unchanged. The
  payload's cwd now comes from `sessionWorkDir`, selecting the remote binding or
  current local primary; the HUD already consumes that value directly. KI-2's
  identical-local-path ambiguity remains because no environment field was added.
- The Event2 persisted manifest drops 69 → 67: `task.waitDelivered`,
  `turn.step.interrupted` and `turn.step.retrying` are removed,
  `interruptionReminder.requested` is added, and journal metadata gains
  `min_protocol_version: "1.5"`. None of those rows feeds a HUD projection.
  `wire-events-2.6.1.jsonl` proves no-op folding and sanitized rendering.
- `turn.prompt.trigger` (`normal` / `notify` / `continue`) is now consumed ahead
  of a user-looking replay origin. The fixture's old implementation advanced the
  user anchor to continue and shortened settled gen from 11,000 ms to 1,000 ms;
  `src/metrics-turn.mjs` now preserves the original anchor, with normal as the
  positive control and pre-trigger records unchanged.
- Current hosts no longer write `tasks/<taskId>.json` lifecycle sidecars, but
  `task.started` / `task.terminated` retain `info.taskId/kind/status`. The HUD's
  wire path therefore covers 2.6.1; its bounded sidecar projection remains only
  for legacy journals and resumed-agent reconciliation.
- #4771 is released: an unset `tui_mode` renders as a commented regular guide,
  `KIMI_CODE_TUI_FULL_SCREEN` is a per-process boolean override, the master
  experimental flag can default to fullscreen, and tmux -CC / Termux / TERM=dumb
  fall back to regular. KI-8 and both READMEs are updated; management and
  SessionStart fixtures preserve the new comment, `[transcript]` and other keys.
  Real 2.6.1 fullscreen/default/fallback acceptance remains open.
- Fullscreen transcript grouping adds a conditional tip and suppresses the
  host-owned `ctrl+o` footer hint. Permission labels, slash registry, thinking
  rules, managed quota endpoints and managed credential storage remain unchanged;
  SessionStart now receives the effective cwd, which the HUD hook does not read.
- #4754 (prediction) and #4820 (step.end timing boundaries) are both diverged
  from the 2.6.1 target, not released in it. They remain separate 2.7.0 prep
  items; no prediction filter, timing fixture rewrite or threshold change is
  presented as current-stable parity.

Baseline delta (2.6.1 → 2.6.3), reviewed 2026-11-18:

- Target: annotated `@moonshot-ai/kimi-code@2.6.3`, tag object
  `a9df46689649824abfdfff1528d7708a23fd3cf3`, peeled commit
  `b0de2fbd2de04d87689225aafd3912e5d193b62d` (published 2026-11-17 15:15 UTC).
  The range is linear: 25 commits / 232 changed files (+5,047/−2,232), covering
  2.6.2 and 2.6.3. [Full review](upstream-2.6.3-review.md).
- `status-line-command.ts`, `footer.ts`, `git-status.ts`, slash registry,
  `tui/config.ts` and the 67-type wire manifest are byte-identical to 2.6.1.
  The existing `wire-events-2.6.1.jsonl` therefore remains the current wire
  fixture; no duplicated 2.6.3 fixture pretends to cover a schema delta.
- Restored background-task notifications are prompt-only and non-user Tower
  wakeups no longer cancel one another. The 2.6.1 explicit-trigger reducer
  continues to protect the HUD's user-generation anchor. Subagent completion
  now waits for loop idle, detached-task quiescence and wire flush; the HUD
  keeps counting the agent until its durable `task.terminated` arrives.
- External Stop-hook timing and invalid-user-config fallback change without
  altering SessionStart, `[status_line]`, provider-table or quota contracts.
  Custom-registry `search_url` / `feedback_url` and `/feedback` wording do not
  reach HUD rendering. Choice-level OpenAI usage improves the host's persisted
  usage values without changing the four-counter schema consumed by the HUD.
- #4754 prediction and #4820 timing boundaries remain absent from stable
  2.6.3. Their consumer work stays on `upstream/2.7.0-prep`; historical timing
  fixtures and the 250 ms / 1000 t/s thresholds are not rewritten as if the
  future timing semantics were already released.
- Real 2.6.3 fullscreen/default/fallback, remote-environment, KI-20 and
  managed-account/DeepSeek acceptance remain open.


Baseline delta (2.6.3 → 2.7.0), reviewed 2026-11-20:

- Target: annotated `@moonshot-ai/kimi-code@2.7.0`, tag object
  `dc94b1adec6d5aa10b0fc5cd7872d450eb16eeff`, peeled commit
  `a5e355e2718a2ebf70d8229fa5a05fe35d5f98a1` (published 2026-11-19 11:16 UTC).
  The range is non-linear: merge-base `aa839f05fbc639e6d2fbb02cc8b3b5884011b4b5`,
  72 target-side commits and 44 previous-only commits. The endpoint diff has
  4,582 changed files (+433,863/−68,160). [Full review](upstream-2.7.0-review.md).
- `status-line-command.ts`, `footer.ts` and `git-status.ts` change comments only;
  the 10-field payload, 300ms runner, slot ownership and Git trust boundaries
  carry over. `tui/config.ts` adds `follow_up_behavior`, which install, uninstall
  and SessionStart preserve alongside the existing commented/mode/transcript keys.
- The manifest stays at 67 record types while adding prediction to the existing
  request-kind and usage-scope unions. Prediction requests cannot advance
  activity or replace primary model/thinking; real prediction usage remains in
  Session Cost. `wire-events-prompt-prediction.jsonl` covers the declared request
  kind; `wire-events-2.7.0.jsonl` covers the actual released row shape and usage.
- #4820 moves TTFT to `generate` entry and stream duration to `decoder.end()`.
  Three real 2.7.0 normal steps measured TTFT 3238/1905/1986ms and streams
  8313/6612/6786ms. The 250ms / 1000 t/s thresholds remain unchanged, and the
  timing fixture normalizes only timestamps and model identifiers.
- A real 2.7.0 TUI session produced and accepted ghost suggestions and persisted
  two prediction usage records. Its complete Session Cost ledger includes them;
  activity expires normally and the primary model/effort remains intact. Actual
  normal and prediction wires did not emit `llm.request`, so the declared request
  kind is intentionally covered by a separate synthetic counterexample.
- Bedrock is listed in KI-24 instead of receiving a guessed usage adapter.
  `/tasks` foreground-agent presentation, follow-up behavior and KAP/SSH changes
  do not create a new HUD rendering contract. #4840 remains covered by the
  explicit-off profile-binding counterexample.
- Real 2.7.0 fullscreen/default/fallback, remote-environment, KI-20 and
  managed-account/DeepSeek acceptance remain open. A usage-repo request-count
  gap caused by relying on absent `llm.request` rows is a pre-existing separate
  follow-up, not a 2.7.0 regression.


Baseline delta (2.7.0 → 2.9.0), reviewed 2026-12-05:

- Target: annotated `@moonshot-ai/kimi-code@2.9.0`, tag object
  `f85aaa96590cb85ab027ee976154df6b95fbe9c2`, peeled commit
  `914549ff404ade6c8ff5d55ad23c8d9c4fbf3e58` (published 2026-12-03 12:15 UTC).
  The range is non-linear: merge-base `08997afe2b49b67f790cecb7c2c6a8fab86c40af`,
  396 target-side commits and 7 previous-only commits. The endpoint diff has
  3,328 changed files (+322,824/−86,027), covering 2.8.0, 2.8.1 and 2.9.0.
  [Full review](upstream-2.9.0-review.md).
- `status-line-command.ts` remains blob `01c4efcafca0`: the 10-field payload,
  first-line rule, capture cap and 300ms runner are unchanged. The footer adds
  worktree and detached-HEAD presentation without adding environment or
  worktree fields to the payload, so the HUD retains its documented degradation.
- The manifest grows 67 → 68 with `tools.settled`. Additive environment,
  compaction-error and turn attribution fields are covered by
  `wire-events-2.9.0.jsonl`; tool content, paths and model attribution cannot
  change HUD metrics, persisted state or rendering.
- Fullscreen becomes the stable default, `/reload-tui` switches modes in place,
  and `wheel_scroll_lines` is preserved by install/uninstall and SessionStart.
  `/lab` is primary while `/experiments` and `/experimental` remain aliases;
  `[experimental.cli]` replaces the legacy flat shape through upstream's
  migration-compatible parser.
- Gemini cancellation preserves usage and output includes thoughts tokens.
  `/workspace` switches billing-scoped tokens, which the existing
  credential-content context tag turns into a conservative quota-cache miss.
- The projects registry remains schema-v2 `projects.json`, moved to
  `fileProjectPersistence.ts`; session directories remain project-bucketed.
  The usage request-count P1 and projects.json label/parent P2 remain open.
  No real 2.9.0 TUI, remote, managed-account/DeepSeek or KI-20 acceptance is
  claimed by this source/fixture baseline.


Baseline delta (2.9.0 → 2.10.2), reviewed 2026-12-22:

- Target: annotated `@moonshot-ai/kimi-code@2.10.2`, tag object
  `97bc59ba9cf9a793316cfe63083df98bc2758b2f`, peeled commit
  `817e5b32b960ccadee1bf0bbd5aea499bd9f4fed` (published 2026-12-21 13:53 UTC).
  The range is non-linear: merge-base `262d0ce45f485fe0ecdb3c1a92f4e5bdbbf3e864`,
  402 target-side commits and 9 previous-only commits. The endpoint diff has
  4,096 changed files (+267,141/−196,656), covering 2.10.0, 2.10.1 and 2.10.2.
  [Full review](upstream-2.10.2-review.md).
- The 10-field status-line payload, 300ms runner, capture cap and footer
  ownership remain. Windows custom commands receive host-side whole-command
  quoting and `windowsVerbatimArguments`; POSIX behavior is unchanged.
- The manifest drops 68 → 64 by removing four `token_counting.*` Ops that the
  HUD never consumed. Existing legacy no-op input and its stripped reference
  baseline cover the change without duplicating a fixture with no new row shape.
- Managed quota moves from oauth to account with URLs, ratio fields and
  `managed:kimi-code` attribution intact. Session indexing changes to SQLite,
  while direct per-agent wire files remain the HUD's source.
- 2.10.1 removes the blanket top-tier effort omission. KI-5 now records the
  remaining lazy-start runtime-field gap rather than the old persistence rule.
  The Beta `tui_dom` renderer remains opt-in and without live HUD acceptance.
- No real 2.10.2 TUI, remote, managed-account/DeepSeek or KI-20 acceptance is
  claimed by this source/fixture baseline.

Baseline delta (2.10.2 → 2.11.0), reviewed 2026-12-23:

- Target: lightweight `@moonshot-ai/kimi-code@2.11.0` pointing directly at
  commit `5ee2c92e37516b7cb4dbc3315d1e6de9959caee2` (GPG-signed GitHub commit;
  published 2026-12-23 10:10:57 UTC; npm `latest` 2.11.0). Previous is annotated
  `@moonshot-ai/kimi-code@2.10.2` (tag object
  `97bc59ba9cf9a793316cfe63083df98bc2758b2f`, peeled `817e5b32...`).
  The range is non-linear: merge-base `7746f84066c5d6bf53b9c0115d4ff1bb1dc916ec`,
  250 target-side commits and 18 previous-only commits. The endpoint diff has
  2,508 changed files (+222,067/−95,538). [Full review](upstream-2.11.0-review.md).
- `status-line-command.ts`, `footer.ts`, `tui/config.ts`, `git-status.ts` and
  managed usage have zero range diff. The 10-field payload, 300ms runner,
  first-line / 64 KiB capture and footer line ownership stay byte-identical.
- The persisted manifest grows 64 → 66 with `auto_review.ancestry_recorded`
  and `auto_review.decision`; `prompt.steered.activePromptId` becomes optional
  and `turn.ended` gains optional `promptIds`. New fixture
  `wire-events-2.11.0.jsonl` proves no-op folding for `auto_review.*` and steer
  rows, parity after stripping additive `turn.ended` fields, and normal turn
  settlement on blocked `turn.ended`.
- `LoopJournal` defers `turn.prompt` to the first `step.started` (or appended
  message) and skips it for turns blocked before starting. HUD `turnStartedAt`
  consequently anchors at first step start on 2.11.0 wires; TTFT is unaffected.
- Task/subagent/plugin owner files move under `src/features/...` without wire
  payload changes; `ProcessTaskInfo.outputMayGrow` is additive. Task metadata
  sidecars remain absent. Managed usage remains under `packages/account` with
  unchanged URLs, ratio windows and `managed:kimi-code` provider identity.
- No real 2.11.0 TUI, fullscreen/Beta renderer, remote, managed-account/DeepSeek
  or KI-20 acceptance is claimed by this source/fixture baseline.
