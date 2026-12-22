# Kimi Code 2.10.2 upstream review

Reviewed: 2026-12-22 against released source and synthetic fixtures. This
advances the HUD source/fixture baseline from 2.9.0 to 2.10.2, including the
2.10.0 and 2.10.1 releases. It does not establish a real 2.10.2 TUI,
remote-environment or managed-provider acceptance.

## Release identity and range

| | Previous | Target |
|---|---|---|
| Release | `@moonshot-ai/kimi-code@2.9.0` | `@moonshot-ai/kimi-code@2.10.2` |
| Annotated tag object | `f85aaa96590cb85ab027ee976154df6b95fbe9c2` | `97bc59ba9cf9a793316cfe63083df98bc2758b2f` |
| Peeled commit | `914549ff404ade6c8ff5d55ad23c8d9c4fbf3e58` | `817e5b32b960ccadee1bf0bbd5aea499bd9f4fed` |

The target is a non-draft, non-prerelease published at 2026-12-21 13:53:11 UTC;
npm `latest` is also 2.10.2. The newer 2.11.0 builds present during review are
canaries and are not treated as stable inputs. Official 2.10.0, 2.10.1 and
2.10.2 release notes were checked against the source range.

The release line is non-linear: merge-base
`262d0ce45f485fe0ecdb3c1a92f4e5bdbbf3e864`, 402 target-side commits and 9
previous-only commits; previous is not a target ancestor. The endpoint diff has
4,096 changed files (+267,141/−196,656). Complete commit and `--no-renames`
path lists were materialized before absence claims. Verification commands:

```bash
git rev-list --count "$previous..$target"  # 402
git rev-list --count "$target..$previous"  # 9
git diff --name-only --no-renames "$previous" "$target" > paths.txt  # 4,096
git diff --shortstat --no-renames "$previous" "$target"
```

## HUD impact matrix

| Upstream evidence | HUD consumer and failure boundary | Result |
|---|---|---|
| `status-line-command.ts` changes only Windows spawn arguments: the whole command is quoted for `cmd /d /s /c`, with `windowsVerbatimArguments` | `src/payload.mjs`, `src/render-runtime.mjs`, command generation | **covered / host fix**. The 10 payload fields, 300ms timeout, first-stdout-line rule, 65,536-byte cap and cached-last-good runner remain. POSIX argv is unchanged. Existing HUD quoted-command fixtures remain valid; no HUD runtime patch is required. |
| `footer.ts` changes only an SDK-lite import and uses platform `sep` for worktree subfolders | project/Git presentation | **degraded intentionally**. Custom line 1 and host line 2 ownership remain. The payload still has no worktree/environment marker, so KI-2 and the basename/no-detached presentation stay unchanged. |
| Persisted `wire-manifest.d.ts` drops 68 → 64: `token_counting.measured`, `rebased`, `truncated`, `turn_recorded` disappear; several owner paths move | exact-type reducers and bounded wire readers | **covered**. No HUD source consumes those four types. The existing token-counting fixture remains a legacy no-op counterexample, while its stripped reference baseline represents the current semantic shape. No duplicate fixture pretends that removal adds a row shape. |
| `usage.record`, task Ops and consumed turn fields keep their payload shapes; `turn.ended` is no longer observable but remains durable | throughput, cache, cost, task and turn reducers | **covered**. HUD reads the persisted journal, not the removed observable mirror. Owner moves do not alter wire values or sidecar fallback rules. |
| Session indexing moves to `node:sqlite`; direct session-file reading remains the fallback | `session-locator.mjs`, `wire-reader.mjs` | **covered**. `wire.jsonl` remains the append-only per-agent file under the existing project/session/agent hierarchy. The index backend is not a HUD dependency. |
| `node-sdk/config/toml.ts` refactors permission/hook/loop conversion; `[skills.config]` and other host settings arrive | model-table parser and lifecycle TOML editing | **covered / host-owned**. HUD install/uninstall/SessionStart still edit only `[status_line]` in `tui.toml`; model/provider keys keep their names. Unrelated config sections do not become HUD rendering inputs. |
| Managed usage moves `packages/oauth` → `packages/account` with 95% rename similarity | `src/quota.mjs`, `src/model-config.mjs`, cache/refresh context | **covered**. Both region URLs and `limit_5h` / `limit_7d` / `limit_month_total` / `limit_month_code` ratio parsing remain. `managed:kimi-code` remains the provider identity. Credential files and tokens stay outside logs and caches. |
| 2.10.1 changes default-effort persistence: subscription picks at/above the delivered default save that default; other providers persist the picked effort | `src/thinking.mjs`, KI-5 | **covered with documentation correction**. The former blanket top-tier omission is gone. Config-derived values still render provisionally because global defaults cannot identify an active session's frozen start-time effort; wire confirmation remains authoritative. |
| Tower consolidation introduces `TowerExec`; tower record names and the status payload do not change | swarm/tower badges, fleet metrics and task registry | **covered / host-owned**. No new `tower_mode.*` or task payload enters the persisted manifest. HUD does not infer orchestration state from tool names. |
| Plugin membership and install wording change; manifest parsing only moves a hook-schema import | `kimi.plugin.json`, SessionStart hook | **covered / host-owned**. `sessionStart` parsing and the HUD's hook entry remain. Paid-plugin membership prompts and quota wording do not enter HUD output. |
| Beta `tui_dom` / `KIMI_CODE_EXPERIMENTAL_TUI_DOM` adds an opt-in fullscreen renderer | KI-8 live verification boundary | **degraded verification only**. Stable status-line behavior is unchanged. The Beta renderer requires opt-in and restart; no live frame is claimed. |

The 300ms host / 220ms HUD deadline, silent rendering fallback, terminal-control
sanitization, bounded reads and atomic cache discipline are unchanged. No new
network call or credential surface was added to the HUD.

## Display parity search

Searches covered both READMEs, CAPABILITIES, KNOWN_ISSUES, CHANGELOG, `src/`,
`hooks/`, tests, fixtures and current release docs. Historical reviews and
closed-issue records retain old wording intentionally.

| Old word / moved token | Hits and decision |
|---|---|
| `Always Ask` / `Ask When Needed` / `Never Ask` | The official `permission-mode.ts` display table has no range diff. HUD's official and short configurable labels remain unchanged. |
| Slash registry names and aliases | The registry diff contains Windows path completion only; no command id, display name or alias changes require HUD parity work. |
| `Note: This plugin consumes your quota.` | Upstream replaces it with membership-credit wording. Zero HUD-owned hits; host-owned install text is not copied. |
| `TowerSpawn` → `tower.spawn` (`TowerExec`) | Zero HUD-owned hits. No tool-name inference is introduced. |
| `/api/v1/search`, `global_search`, `KIMI_CODE_GLOBAL_SEARCH`, `nested-skill` | Removed upstream surfaces have zero HUD-owned hits. Session-file discovery remains direct and bounded. |
| `top effort tier is never persisted` / `顶档 effort 宿主不落盘` | Current source comments, tests, both READMEs, CAPABILITIES and KI-5 are corrected. Historical reviews keep their release-time statements. |
| `2.9.0` as the current baseline | Both READMEs, CAPABILITIES, KNOWN_ISSUES, showcase `CLI_VERSION` constants and the current remote payload fixture advance to 2.10.2. Historical 2.9.0 fixtures and review sections remain. |
| `currentWorkingTip`, worktree `/` separator | The removed helper and native-separator rendering are host implementation details. No HUD-owned old wording needs migration. |

## Findings

**P0: none. P1: no new HUD regression required by 2.10.2.** No consumer runtime
change is needed. The quota presentation preference merged separately in PR #83
covers the newly observed server-side plan combinations without changing the
released payload parser.

**P2 corrected here:** KI-5's persistence rationale, current-version evidence,
pinned source links and manifest counts were stale for the new release. They
are updated in both canonical documents and both READMEs.

**Existing boundaries:** KI-2's Git/cwd fidelity, KI-5's lazy-start field gap,
KI-8's live fullscreen matrix and KI-20's real-host acceptance remain open.
The pre-existing usage-repo request-count concern is outside this HUD review.

**Unable to judge:** real 2.10.2 fullscreen/default/regular and Beta-renderer
frames, resize/reload/failure behavior, remote/worktree movement,
personal/business workspace switching, managed-account/DeepSeek responses and
real provider timing. Source/fixture coverage is not promoted to live acceptance.

## Watch carry-over

- `gh issue list -R FinbackYu/kimi-code-hud --label upstream-watch --state all`
  finds no open issue; historical monitor issues are already closed.
- Repo-Overwatch's latest report is still 2026-11-16, predating the previous
  audit. It contains no WATCH item to carry into this review. There is no new
  unclassified monitoring input.

## Verification and limits

- The current remote payload fixture advances to 2.10.2; the old 0.36.1 base
  payload remains an intentional compatibility control.
- Existing synthetic token-counting rows prove no-op folding for old journals;
  their stripped baseline proves current sessions need no replacement parser.
- Focused HUD suites passed 110/110. The complete
  `npm test -- --test-reporter=dot` suite passed; changed JavaScript modules
  passed `node --check`, CLI help and empty-input smoke passed, and
  `git diff --check` reported no errors.
- The official checkout received only annotated tag
  `97bc59ba9cf9a793316cfe63083df98bc2758b2f` and its required objects through
  exact release-tag fetches. Two stalled network attempts were stopped before a
  tag landed; the successful fetch used the same official GitHub repository via
  the diagnosed local HTTPS proxy. HEAD remains
  `6954d2c8bf94a5c7fc29cc6ae35b15d042cc4dcb`. A pre-existing tracked deletion
  was preserved. No upstream source, documentation, branch, config or test was
  modified.
