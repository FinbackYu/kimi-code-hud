# Kimi Code 2.9.0 upstream review

Reviewed: 2026-12-05 against released source and synthetic fixtures. This
advances the HUD source/fixture baseline from 2.7.0 to 2.9.0, including the
2.8.0 and 2.8.1 releases. It does not establish a real 2.9.0 TUI,
remote-environment or managed-provider acceptance.

## Release identity and range

| | Previous | Target |
|---|---|---|
| Release | `@moonshot-ai/kimi-code@2.7.0` | `@moonshot-ai/kimi-code@2.9.0` |
| Annotated tag object | `dc94b1adec6d5aa10b0fc5cd7872d450eb16eeff` | `f85aaa96590cb85ab027ee976154df6b95fbe9c2` |
| Peeled commit | `a5e355e2718a2ebf70d8229fa5a05fe35d5f98a1` | `914549ff404ade6c8ff5d55ad23c8d9c4fbf3e58` |

The target is a non-draft, non-prerelease published at 2026-12-03 12:15:41 UTC.
The release line is non-linear: merge-base
`08997afe2b49b67f790cecb7c2c6a8fab86c40af`, 396 target-side commits and 7
previous-only commits. The target is the range's topo first. The endpoint diff
has 3,328 changed files (+322,824/−86,027). Complete commit and `--no-renames`
path lists were materialized before absence claims; no conclusion depends on
rename inference. Official 2.8.0, 2.8.1 and 2.9.0 release notes were checked
against this range rather than treating the latest Desktop release as the CLI.

## Contract and presentation decisions

| Upstream evidence | HUD entry point | Result |
|---|---|---|
| `status-line-command.ts` is byte-identical (blob `01c4efcafca0`) | payload parser, render runtime | **covered**. The 10 fields, first-stdout-line rule, 65,536-byte capture cap, cached-last-good behavior and 300ms runner are unchanged. The HUD keeps its 220ms internal deadline and silent fallback. |
| `footer.ts` adds worktree labels and renders `detached`; its payload builder maps an empty branch to `null` | cwd/Git presentation | **degraded intentionally**. The payload still has no worktree/environment marker. The HUD keeps basename cwd and no detached branch rather than inferring metadata. Custom line 1 and host line 2 ownership remain intact. KI-2 stays open. |
| Unset `tui_mode` now means stable fullscreen; `/reload-tui` switches in place; `wheel_scroll_lines = "auto"` arrives | TOML editing, install/uninstall, SessionStart repair | **covered at source/fixture level**. New 2.9.0 cases preserve the comment, wheel key, follow-up, transcript and status-line items byte-for-byte; the 2.7.0 compatibility case remains. Live fullscreen/fallback/resize/reload acceptance remains open in KI-8. |
| The persisted manifest grows 67 → 68 with durable `tools.settled` | exact-type reducers and bounded wire readers | **covered**. Tool descriptions/parameters are host restore data, not HUD inputs. The fixture proves no activity, model, badge, state or render change. |
| `environment.set_binding` adds `originCwd` / `pendingBaseline`; `full_compaction.cancel` adds an optional error | environment and compaction reducers | **covered**. The new path/error payloads are stripped in the semantic baseline and produce identical output. Compaction still closes only on the record type and timestamp. |
| `turn.ended` adds `replyModel`, `modelSteps` and `continuation` | turn timing and session metadata | **covered**. Only the turn timestamp settles generation. The new model list does not replace the primary model or become a request counter. `modelSteps.role = step / subagent` remains readable-but-unrendered. |
| `generate.ts` and the request policy are refactored; `journal.ts` preserves `llmFirstTokenLatencyMs` / `llmStreamDurationMs` and timing fallback order | TTFT/TPS reducers | **covered**. No compensation is added. The 2.7.0 generate-entry/decoder-end semantics and the existing 250ms / 1000 t/s thresholds remain unchanged. |
| Gemini cancellation closes the connection and preserves usage; `thoughtsTokenCount` joins output | `usage.record` ledger and local cost estimate | **covered**. The reported four-counter usage is consumed once; no separate reasoning component is invented and `step.end` is not added again. A synthetic 150-output case locks the caliber; no live Gemini call was made. |
| Project/worktree support renames persistence to `fileProjectPersistence.ts` and groups checkouts | session locator and current/legacy wire discovery | **covered**. `projects.json` remains schema v2, `encodeWorkDirKey` is unchanged, and sessions remain under `sessions/<projectId>/<sessionId>/agents/<agentId>/wire.jsonl`. Moving a session between checkouts of one project does not duplicate its directory; the existing scan-by-id remains valid. |
| `/usages` keeps its ratio windows and adds only error metadata; `/workspace` switches billing-scoped tokens | direct quota parser, cache context and refresh lock | **covered**. The endpoint and known windows are unchanged. Workspace switching rewrites credentials, so the existing content-digest `contextKey` invalidates the previous scope's cache and backoff context until refresh. No token is logged or cached. |
| Plugin manifests, managed policy and structured hook outputs expand | `kimi.plugin.json`, SessionStart hook | **covered / host-owned**. Ordinary plugin parsing still reads `interface.displayName` and the existing SessionStart command. `additionalContext` and managed instructions do not enter the HUD. Managed-policy directories and credentials are not read. |
| Provider display names survive refreshes; experimental Agent `fork` is removed | model/provider config reader | **covered**. Adapter selection still uses `base_url` host and exact model tables, never display name or provider name. Current HUD reducers never consumed the removed experimental `subagent_fork` input; `/fork` session records are unrelated and unchanged. |

## Display parity search

Searches covered both READMEs, CAPABILITIES, KNOWN_ISSUES, CHANGELOG, `src/`,
`hooks/`, tests, fixtures and current release docs. Historical reviews and
release notes retain old wording intentionally.

| Old word / moved token | Hits and decision |
|---|---|
| `KIMI_CODE_EXPERIMENTAL_FLAG` fullscreen default, `# tui_mode = "regular"`, `("fullscreen" is experimental)` | Current README/KI-8 wording is replaced by stable fullscreen default and the new commented guide. The 2.7.0 lifecycle fixture remains as legacy evidence; a new 2.9.0 fixture covers fullscreen and wheel scrolling. |
| `/experiments`, `/experimental`, `Manage experimental features` | No current owned invocation requires renaming. `/lab` is documented as primary; both old names remain valid aliases rather than deleted ids. |
| `subagent_fork`, experimental Agent `fork` | Only historical documents hit. No current consumer dependency was removed. Session `/fork` and the durable `forked` record are different contracts and stay unchanged. |
| `fileWorkspacePersistence.ts` | Historical links stay historical. The root gate now pins `fileProjectPersistence.ts`; schema-v2 `projects.json` is unchanged. |
| `default_model`, `default_permission`, `default_plan_mode` | No current HUD source consumes these removed Desktop defaults. Model/provider resolution continues through payload, wire and model tables; `default_plan_mode` is not inferred by the HUD. |
| `swarmReminderDelivered` | Zero owned hits. Its removal from upstream state annotations does not alter the HUD's manual/task/tool swarm replay rules. |
| `worktree`, `/workspace`, `/worktree`, `wheel_scroll_lines` | Added to the current capability and known-boundary documentation. No worktree or account-workspace id is inferred from stable payload fields. |
| `2.7.0` as the current baseline | Advanced in both READMEs, CAPABILITIES, KNOWN_ISSUES, both showcase `CLI_VERSION` constants and cold/remote payload fixtures. Historical reviews and release-specific tests remain unchanged. |

## Findings

**P0: none. P1: no new HUD regression required by 2.9.0.** Additive record and
field shapes are covered by old-implementation-equivalent baselines and
counterexample markers. No consumer runtime change was needed.

**P2 / existing boundaries:** KI-2 retains its identical-local-path collision
and now explicitly records host-only worktree/`detached` presentation; KI-8's
current-version fullscreen matrix and KI-20 real-host acceptance remain open.
Real remote, managed-account/DeepSeek and live Gemini responses remain
unverified.

**Separate pre-existing consumer follow-up:** kimi-code-usage still derives
`totals.requests` from `llm.request`, for which the 2.9.0 source has no direct
`new LlmRequest(...)` / `type: 'llm.request'` emission site. Its new
`modelSteps` metadata is not a safe drop-in request counter. That P1 is not a
new HUD regression and is not hidden by this baseline.

**Unable to judge:** real 2.9.0 default/regular fullscreen frames, resize,
reload and failure frames, remote/worktree movement, personal/business account
switching, managed-account/DeepSeek responses and Gemini cancellation.

## Watch carry-over

- The open `upstream-watch` issue list is empty. Earlier monitor issues through
  #75 were already closed and are not reclassified as new work.
- Repo-Overwatch reports end at 2026-11-16, before the previous 2026-11-20
  baseline. There are no new reports or WATCH entries after that baseline, so
  no monitoring item is carried forward as an unclassified “next review”.

## Verification and limits

- Focused HUD suites: 72/72, covering the new wire fixture and both TOML
  lifecycle paths. The full suite, changed-file syntax checks, CLI help,
  empty-input smoke and `git diff --check` are required before baseline handoff.
- The new fixture is wholly synthetic. It includes positive released shapes
  and a stripped semantic baseline that would expose any old projection that
  consumed the new content. Sensitive markers never enter rendering or state.
- The official checkout received only annotated tag
  `f85aaa96590cb85ab027ee976154df6b95fbe9c2` and required objects through the
  exact baseline-review fetch. HEAD remains
  `6954d2c8bf94a5c7fc29cc6ae35b15d042cc4dcb`, worktree clean; no upstream
  source, documentation, branch, config or test was patched.
