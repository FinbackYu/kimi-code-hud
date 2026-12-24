# Known issues

- Last verified: 2026-12-24
- HUD behavior baseline: `v0.9.9` (`27bf3ff`)
- Kimi Code baseline: `2.11.0` (`5ee2c92e37516b7cb4dbc3315d1e6de9959caee2`)

This file tracks open footer parity problems, information boundaries, and
resolved compatibility or security constraints worth keeping as regression
records. Current coverage and readable-but-unrendered data are documented separately in
[CAPABILITIES.md](CAPABILITIES.md).

## KI-1: Background task badges were absent

Status: closed (fixed in HUD `v0.6.4`)

Affected upstream slot: `tasks`

The built-in footer separately renders running Shell processes and background
agents, but the HUD previously rendered neither count. The main wire has durable
`task.started` and `task.terminated` records; older session layouts may also
require reconciliation with `tasks/<taskId>.json`.

The implementation should keep a `taskId -> { kind, status }` reducer, count
only `status === "running"`, and group `kind === "process"` separately from
`kind === "agent"`. It must not reuse `metrics.activeAgents`: that metric
includes the main agent and describes recent LLM generation, not durable
background-task state.

Resolution:

- `src/metrics-tasks.mjs` keeps a bounded `taskId -> { kind, status,
  updatedAt }` reducer over the main-wire `task.started` / `task.terminated`
  Ops and reconciles `agents/main/tasks/<taskId>.json` sidecars once per
  frame (64 files / 16 KiB caps, deadline-aware); hosts that predate the
  journaled Ops (e.g. 0.31.x binaries) are covered entirely by the sidecar
  projection. The fresher record wins per task id, so a lagging incremental
  reader cannot resurrect a finished task.
- `summarizeMetrics` reports `tasks: { bash, agents }` — running counts only,
  `agent` kind split from every other kind, handled for completed, failed,
  timed-out, killed, and lost terminal states, and fully separate from
  `activeAgents` / `tpsAgents`.
- `src/render.mjs` renders `[N task(s) running]` / `[N agent(s) running]`
  between the model and project segments (the upstream `model → tasks → cwd`
  slot order), counts only — never command text, descriptions, or output
  tails — and the wire read keeps the shared 220ms frame deadline.

Acceptance criteria:

- recover both counts from a real payload that contains no task fields;
- handle completed, failed, timed-out, killed, and lost terminal states;
- keep task counts separate from throughput `activeAgents` / `tpsAgents`;
- render counts only, never command text, descriptions, or output tails;
- retain bounded incremental reads and the shared 220ms frame deadline.

## KI-2: Git is lower fidelity than the built-in footer

Status: open

Affected upstream slot: `git`

The HUD renders a branch plus a dirty `*`. It does not render upstream
diff counts, ahead/behind, or linked PR information.

Branch provenance is a documented variant: the payload value wins whenever
the host supplies one. Through 2.2.0 the host read `gitBranch` synchronously
from its own 5s/15s status cache. Starting with 2.3.1, upstream PR #4201 makes
that path asynchronous: `getStatus()` only reads a cache, and the first read,
a TTL expiry, a HEAD change or an explicit refresh schedule a background
`git status` (30 s status TTL, 2 s HEAD poll, 2 s spawn timeout). The first
frame after startup therefore carries `null` even inside a repository, so the
HUD's own HEAD read is a regular display path rather than a fallback for a
failed host read. It runs whenever the payload carries no branch, but only
after a filesystem-only check proves a symbolic branch exists — a detached
HEAD or a non-repository still renders nothing, matching the host. It never
overrides a host-supplied branch.

Kimi Code 2.5.0 (#4649, included in the 2.5.3 baseline) routes the host's Git
read through core and supplies a remote session's `cwd` and `gitBranch`. The
10-field payload still has no environment/remote marker. Before issue #69 was
fixed, a payload-supplied branch sent every cwd straight to the local dirty
probe; a remote-only path never gained a trustworthy `*`, and a path shared with
a local repository could borrow its state.

The #69 fix applies the filesystem-only symbolic-HEAD precondition to every
dirty probe, including frames with a payload branch. A locally unverifiable cwd
now keeps the host branch as branch-only and never invokes Git; a verified local
repository retains the existing dirty result and payload-branch priority. The
null-branch fallback already used the same precondition. This guard first shipped
in HUD `v0.9.4`. The fixture is `status-line-payload-remote.json`, with runtime
proof that the old implementation probed while the fixed one does not, plus a
real local-repository control.

Residual boundary: if a remote cwd also names a local symbolic-branch repository,
the payload still cannot distinguish the two, so that repository's dirty state
can be borrowed. Neither the null-branch fallback nor the new guard is a remote
detector. Removing that ambiguity requires an authoritative host signal; it is
not claimed fixed here.

In 2.6.1 the payload builder uses `sessionWorkDir(state)`: a remote binding's cwd,
or the current local primary directory after a primary swap. The HUD already uses
that payload cwd for its project name and Git cache key, so it follows the same
selection without another local inference layer. The payload still has only 10
fields and no environment marker; this source refinement does not remove the
identical-local-path collision above.

In 2.9.0 the built-in footer adds a worktree label and displays `detached` for an
empty branch, while `statusLinePayload()` converts that empty branch to `null`.
The payload still exposes no worktree or environment marker. The HUD therefore
keeps its shortened basename and shows no branch for a detached HEAD instead of
inventing metadata. Project/worktree grouping does not change this ambiguity. In 2.10.2 the host
only changes the displayed worktree subfolder separator to the platform-native
`sep`; no worktree or environment field enters the status-line payload.

The dirty probe itself is now bounded by a cross-process 15-second, 64-cwd
cache and runs with `GIT_OPTIONAL_LOCKS=0`; this closes the per-frame scan/lock-contention
risk tracked separately in KI-11, but does not add the missing fidelity here.

Adding these directly to the synchronous hot path would be unsafe: upstream
uses TTL caches and performs `gh pr view` asynchronously. Parity work needs an
equally bounded persistent cache/detached-refresh design and silent fallbacks.

Acceptance criteria:

- show diff `+N/-N` or `±` and ahead/behind without exceeding the frame budget;
- never block rendering on PR or network lookup;
- handle a missing `gh` binary, detached HEAD, no upstream, and non-repositories;
- expire or invalidate cached data when cwd or branch changes;
- keep a payload-supplied branch authoritative over the HUD's own HEAD read,
  and keep a null payload branch from producing a branch the host would not
  show (detached HEAD, non-repository);
- ✅ cover a 2.5+ remote payload fixture and prove that a locally unverifiable
  cwd never invokes the dirty probe, while a verified local repository keeps
  `*`; an isolated real-CLI render also stays branch-only and creates no Git
  status cache;
- ✅ document the identical-local-path collision without claiming that the
  payload exposes a remote marker; resolving it needs a future host signal;
- preserve the current silent render fallback.

## KI-3: Layout downgrade is not terminal-width aware

Status: open information boundary

Affected area: cross-cutting layout

The status-line payload does not include terminal width. The HUD downgrades
`normal -> compact` only when its own line exceeds 200 visible characters; on a
narrower terminal the host may truncate the custom line before that heuristic
fires.

Exact width-aware composition requires an upstream payload field or another
reliable width contract. A fix must not assume `process.stdout.columns` is
available because the command writes to a pipe.

Acceptance criteria:

- obtain a reliable per-frame terminal width without blocking the hot path;
- choose normal/compact against that width using ANSI-aware visible length;
- retain the 200-character ceiling as a defensive maximum, not the primary
  terminal-width signal.

## KI-4: A failed command can leave a stale frame

Status: open upstream behavior / documented limitation

Affected area: command lifecycle

Before the first successful custom frame, command failure lets the built-in
line 1 render. After a successful frame, the upstream runner keeps that cached
line when a later run fails. A non-zero exit is therefore not a dynamic way to
fall back.

The current disable/remove workflow mitigates this by removing the managed
`[status_line]` command, after which `/reload-tui` or a new session restores the
built-in footer.

Acceptance criteria for closing as a HUD problem:

- upstream exposes a way to clear the cached custom frame, or the HUD gains an
  equivalent supported handoff mechanism;
- disable, remove, failure, and recovery behavior is covered by an end-to-end
  contract test;
- README instructions remain consistent with the observed runner behavior.

## KI-5: Lazy-start effort follows config.toml before the first wire row

Status: open upstream API gap (narrowed 2026-09-14: the in-session-switch half
recorded here against 0.34.0 is obsolete — 0.41.0 journals those switches)

Affected upstream slot: `model` / status-line payload

The built-in footer renders the host's in-memory session state
(`state.thinkingEffort`), so it always shows the current runtime effort. The
custom status line has no such field: `StatusLinePayload` (10 fields,
unchanged through 2.11.0) carries no thinking-effort entry.

In-session switches: the original finding, verified against 0.34.0 wires, was
that a switch emits no local event the HUD could read. That is no longer true:
0.41.0 journals a `config.update` wire row carrying the resolved
`thinkingEffort` on every in-session switch (`packages/agent-core/src/agent/config/index.ts`
`applyUpdate` → `records.logRecord`, mirrored by the agent-core-v2
`profileOps` `config.update` Op). The HUD folds `config.update` /
`profile.bind` / `llm.request` rows, so switches now surface immediately; the
per-request `llm.request` fallback keeps covering older hosts that only
journal effort per request.

Remaining gap — the lazy-start window: kimi-code lazy-starts sessions, so
before the first turn's wire rows land the HUD has no per-session source and
resolves the global `config.toml` (`src/thinking.mjs`). Everything derived
that way — an explicit `[thinking].effort` key, the model `default_effort`,
the boolean `"on"` fallback, a capability-derived off — renders muted until
the first wire row confirms the level. Config describes global defaults, not
an authoritative session-start runtime field: the active session freezes its
effort at start, and another session can rewrite the global file. Only wire
records (`config.update` / `profile.bind` / `llm.request`) promote the level
to the default color.

2.10.1 update — the old top-tier persistence mechanism is gone:
`thinkingEffortToConfig` now saves subscription-model picks at or above the
delivered default as that model's default effort; other providers persist the
picked value directly. A top tier can therefore persist when it is the model
default, while a higher session pick can intentionally differ from the saved
default. This does not close the lazy-start API gap. HUD config-derived
snapshots still re-resolve when their config basis changes, and wire-pinned
snapshots remain immune to later global edits.

Before 2.10.1, selecting the highest declared effort could omit the `effort`
key entirely. That historical mechanism explains older fixtures and reviews;
it is no longer the current reason for provisional rendering.

Acceptance criteria:

- the host exposes the current thinking effort in the status-line payload
  (e.g. `thinkingEffort` alongside `model`), or journals the session-start
  effort before the first turn so the lazy-start window has an authoritative
  source;
- the HUD prefers the payload field when present, keeping the wire-derived
  and config-derived fallbacks;
- the next-request fallback keeps working unchanged on hosts without
  `config.update` rows;
- config-derived defaults, including persisted top tiers, remain provisional
  until a wire row confirms the active session's actual effort.

## KI-6: Mixed-provider sessions could show a partial cost

Status: closed (fixed in HUD `v0.7.1`)

Affected area: provider Session Cost

Kimi Code 0.36.0 can assign subagents from an experimental model pool. If a
session used OpenAI and Anthropic models together, the previous estimator
silently skipped the non-active provider and still labeled the remainder as
the whole `Session Cost`.

Resolution:

- every valid nonzero model-usage row must resolve to the active provider;
- a cross-provider or unresolved row returns no cost fact, so the whole
  Session Cost segment hides instead of understating spend;
- zero-token rows remain ignorable because they cannot change the total;
- regression coverage includes both a known second provider and an
  unconfigured subagent model.

The 0.39.0 Tower mode can also produce a session whose workers use a
different provider from main. The same all-agent rule applies: any nonzero
cross-provider row hides the whole Session Cost estimate; this fail-closed
behavior was exercised in the live 0.39.0 `/tower` smoke. A missing cost in
that case is the intended fail-closed signal, not a partial-total regression.

## KI-7: The Git dirty probe used a bare executable name before trust

Status: closed (fixed in HUD `v0.7.1`)

Affected area: Git probe / Windows command resolution

On Windows, `cmd.exe` / `CreateProcess` can search the current directory before
PATH. Calling bare `git` while the HUD runs inside an untrusted workspace could
therefore execute a planted `git.exe`.

Resolution:

- resolve `git` from PATH to an absolute executable before running it;
- honor PATHEXT on Windows, canonicalize the candidate, and refuse any first
  hit inside the workspace (including a symlink that resolves there);
- preserve the existing silent `false` fallback when no trusted executable is
  available or the bounded status command fails.

Extension (HUD-owned since 2.1.1): the status probe also passes
`-c core.fsmonitor=false` and redirects `core.hooksPath` to the null device
(`NUL` on Windows, `/dev/null` elsewhere). The first version of this extension
followed upstream PR #3964, which hardened the host's own Git calls; upstream
reverted #3964 in 2.1.1 (`revert: roll back workspace trust-boundary
hardening`, PR #4013) and removed its `GIT_CONFIG_ARGS`/`GIT_DIFF_ARGS`
(`apps/kimi-code/src/utils/git/git-args.ts` is gone from the tree at 2.2.0).
The HUD keeps its own controls regardless: it runs inside the user's workspace
before any trust decision, so the suppression stays a self-held defense rather
than an upstream parity claim. Those two controls still leave a clean filter
reachable, and a 2026-09-23 isolated repository showed that a clean filter ran
through `git status`. The review branch now reads index metadata and uses safe
Git plumbing without worktree conversion; clean/process-filter regressions
leave no marker. See [KI-20](#ki-20-git-status-probe-still-runs-repository-configured-clean-filters).
The replacement uses `--no-ext-diff` / `--no-textconv` only with its cached
diff call; `git status` itself rejects those options.

## KI-8: Fullscreen mode lacks current-version live HUD verification

Status: partially verified (Windows row recorded 2026-09-18)

Affected area: Kimi Code fullscreen TUI (first reviewed at 0.36.0–0.38.0; 2.1.0 promoted it to the persistent `tui_mode` preference; 2.9.0 made it the stable default)

Entry procedure at the 2.9.0 baseline: with no explicit `tui_mode`, Kimi Code
starts fullscreen; choose Regular in `/settings` or set `tui_mode = "regular"`
to keep terminal scrollback. `/settings`, `/reload` and `/reload-tui` can switch
modes without restarting. `KIMI_CODE_TUI_FULL_SCREEN` remains a per-process,
highest-priority boolean override (`1/true/yes/on` and `0/false/no/off`). The
master experimental flag no longer selects fullscreen. Fullscreen falls back to
regular for tmux control mode, Termux and `TERM=dumb`; an explicit environment
override wins over that fallback.

An unset mode is rendered as the commented `# tui_mode = "fullscreen"` guide,
with `wheel_scroll_lines = "auto"` as the new fullscreen scrolling default. The
HUD's install and SessionStart paths change only `[status_line]`; 2.9.0 fixtures
prove the new comment/key plus `[transcript]`, `copy_on_select`,
`follow_up_behavior` and existing `items` survive install/uninstall and hook
repair byte-for-byte, alongside the older 2.7.0 fixture.

Static release review through 0.38.0 confirms that fullscreen mode does not
change the 10-field status-line payload, the first-stdout-line contract, the 300ms host
ceiling, or the host ownership of footer line 2. The HUD test suite covers that
contract but has not driven a real interactive fullscreen terminal frame. An
isolated launch against the installed 0.36.0 binary on 2026-08-14 exited before
the first frame with the host error `EMFILE: too many open files, watch`, even
with isolated `HOME` and `KIMI_CODE_HOME`; this is recorded as unavailable
evidence, not a HUD pass or failure.

2026-09-18 update — live verification on a real Windows host (criteria 1 and
the line-refresh/ownership half of criteria 2 are now met):

- Matrix row: Windows 11 (build 26200) · Windows Terminal 1.24 (conpty) ·
  installed Kimi Code 2.0.0 (`kimi.exe`) · fullscreen mode via the then-current
  switch (`KIMI_CODE_TUI_FULL_SCREEN=1`, the only entry point before 2.1.0) — a
  real PTY, newer than the 0.38.0 the criteria named.
- Line 1 refresh: observed — the custom line repaints on the host's 1-second
  cadence with live quota figures and reset countdowns (window captures at
  several timestamps).
- Footer line 2 ownership: observed — `context: 0% (0/1M)` renders unchanged
  below the custom line.
- Budget: cold spawn of the status command measured at ~240ms inside the
  host's 300ms ceiling, via a byte-faithful replica of the host's
  `cmd.exe /d /s /c` + stdin-JSON spawn on this machine.
- Plugin lifecycle exercised end to end: managed install, `--doctor`, quota
  cache refresh, and the tui.toml session-start binding semantics (a session
  started before `[status_line]` existed keeps the built-in footer until
  restart or `/reload-tui` — host behavior, not a HUD defect).
- Full suite on this host (Node 25): 585 pass; CI `windows-latest` green.
  Side finding: `git dirty detection executes the resolved absolute binary`
  is flaky under parallel load on this machine (fails in the full run,
  passes in isolation, passes in CI) — environment-specific, not a HUD
  regression.

2.1.0 review: upstream added a persistent `tui_mode` selector and clickable
fullscreen controls. The status-line payload is unchanged, but no live HUD
frame has been exercised on the 2.1.0 build; the earlier Windows 2.0.0 row
does not establish 2.1.0 fullscreen behavior.

2.2.0 review: fullscreen gains clickable sticky user-message summaries
(transcript-only; `status-line-command.ts` and `footer.ts` are byte-identical
across the 2.1.0 → 2.2.0 range, see
[docs/upstream-2.2.0-review.md](docs/upstream-2.2.0-review.md)). The entry
procedure is superseded by the 2.9.0 semantics above. No live fullscreen frame
is recorded for 2.1.0, 2.1.1 or 2.2.0, so the Windows row still describes 2.0.0 only.

2.3.1 review: `status-line-command.ts` is byte-identical at both endpoints
(blob `6482a4ac7c`), and `footer.ts` changed only in Git-cache lifecycle —
`gitCache.dispose()` plus a `refreshGitStatus()` entry point — so fullscreen
still cannot change the status-line payload, the first-line contract or line-2
ownership. The 2.3.x line also makes the host's Git read asynchronous (see
KI-2), which is invisible to fullscreen layout. No live 2.3.x fullscreen frame
is recorded either, so the Windows row still describes 2.0.0 only.

2.4.0 review: fullscreen docks and transcript cards changed, but
`status-line-command.ts` and `footer.ts` remain byte-identical (blobs
`6482a4ac7c` and `d9fd3868f3`). The static payload, first-line, timeout and
line-ownership contract therefore carries over. No live 2.4.0 fullscreen frame
was exercised, so the Windows row still describes 2.0.0 only.

2.5.3 review: `status-line-command.ts` remains byte-identical
(`6482a4ac7c`); `tui/config.ts` only adds the built-in `environment` item, and
the payload builder still emits the same 10 fields. The entry procedure above
therefore remains current. Upstream PR #4771 (per-process boolean fullscreen
override and fullscreen-by-experimental-default) is not in the 2.5.3 tag, so it
does not supersede this stable-baseline wording; its fixture and documentation
changes remain prep for the release that actually contains it. No live 2.5.3
fullscreen frame was exercised.

2.6.1 review: #4771 shipped in 2.6.0 and supersedes the old entry semantics as
documented above. `status-line-command.ts` is still blob `6482a4ac7c`; the new
transcript grouping and conditional `ctrl+o` hint remain host-owned. Source and
synthetic config regressions do not establish a real 2.6.1 fullscreen frame, an
experimental-default launch, terminal fallback or an explicit env=0 override.

2.7.0 review: `status-line-command.ts` and `footer.ts` change comments only;
`tui/config.ts` adds `follow_up_behavior` and changes compact transcript
presentation without altering the fullscreen entry procedure or footer
ownership boundary. No real 2.7.0 fullscreen/default/fallback frame was exercised.

2.9.0 review: fullscreen is stable and the default, with in-place mode reloads
and `wheel_scroll_lines`; the payload builder remains byte-identical. The
official footer adds transient-spinner and worktree rendering while custom
line 1 and host line 2 retain their ownership. No real 2.9.0 default, fallback,
resize, reload or failure frame was exercised.

2.10.2 review: the payload and footer ownership are unchanged; Windows custom
commands receive host-side quoting and `windowsVerbatimArguments`. The 2.10.1
Beta `tui_dom` / `KIMI_CODE_EXPERIMENTAL_TUI_DOM` renderer remains opt-in and
restart-scoped. No real 2.10.2 default, fallback, resize, reload, failure or
Beta-renderer HUD frame was exercised.

2.11.0 review: `status-line-command.ts`, `footer.ts` and `tui/config.ts` are
byte-identical to 2.10.2. The 2.11.0 fullscreen items (dialog panels for
`/status` / `/usage` / `/mcp` and `/model` / `/secondary-model`, pointer and
image affordances) stay inside the opt-in Beta `New fullscreen renderer`.
`theme = auto` switching only changes host palette selection. At that review,
no real 2.11.0 default, fallback, resize, reload, failure or Beta-renderer HUD
frame had been exercised (partially closed by the 2026-12-24 update below).

2026-12-24 update — partial 2.11.0 live verification including the Beta
renderer: official `kimi` 2.11.0 binary on macOS arm64, fullscreen `tui_mode`
driven through a Python `pty` harness with isolated `HOME` and `KIMI_CODE_HOME`
and a dummy local model provider (no real model streaming), comparing
`tui_dom` off and on (`[experimental.cli] tui_dom` in the isolated config):

- Line 1 refresh and capture: observed — a test command emitting a counter on
  line 1 plus an extra second line advanced at roughly the host's 1-second
  cadence on both renderers, with the second line discarded; its RGB
  foreground (`38;2;40;200;120`) survived cell rendering on both.
- Real HUD line 1, line 2 context ownership and idle resize: observed — with
  `bin/kimi-hud.mjs` as `status_line.command`, both renderers produced the
  same HUD line 1 and right-aligned host `context: 0% (0/195k)` line 2.
  Resizing 100 → 60 → 100 columns truncated line 1 to `...` and restored it
  without crowding out `context:`.
- `/model` overlay: observed — legacy fullscreen opens `/model` as a docked
  panel above the editor while `tui_dom` opens it as a centered modal dialog;
  footer lines 1 and 2 stay visible at the bottom and keep refreshing in both.
- Footer drag-selection boundary: in `tui_dom`, TUI mouse drag-selection
  excludes the footer because upstream wraps it in `UserSelectGutter` with
  `userSelect: 'none'` (locked by upstream footer-element and
  selection-boundary tests). This is host chrome design, not a HUD defect;
  terminal-level forced selection or tmux copy-mode reads screen cells
  directly and bypasses it. Note `tui_dom` changes only apply after restart.

Still unverified on 2.11.0: HUD frames during real model streaming, unset-mode
default launch, tmux `-CC` / Termux / `TERM=dumb` fallback,
`KIMI_CODE_TUI_FULL_SCREEN=0`, `/reload-tui`, failure-frame fallback, and
Windows/Linux Beta-renderer rows. Upstream `main` after 2.11.0 (#6728) adds a
native DOM branch to `footer.ts`; that unreleased change is not part of the
2.11.0 baseline and needs review when released.

Still open: live resize during model streaming, `/reload-tui`, and
failure-frame fallback are not yet exercised. The classic conhost window
could not be produced on this host (every console delegates to Windows
Terminal, including elevated launches), so the Windows row covers Windows
Terminal only. macOS Terminal/iTerm2 streaming/default-matrix and Linux rows
remain unrecorded.

Acceptance criteria:

- launch Kimi Code with fullscreen `tui_mode` in a real PTY (the 0.38.0
  env-gated wording is obsolete); ✅ 2026-09-18 via the then-current switch (host 2.0.0, WT 1.24, Win11)
- on 2.11.0, exercise stable-default fullscreen, tmux -CC / Termux /
  `TERM=dumb` fallback, and `KIMI_CODE_TUI_FULL_SCREEN=0`; source-reviewed, live acceptance open
- verify line 1 refresh, line 2 context ownership, resize, reload, and fallback; — line 1 refresh ✅, line 2 ownership ✅, idle resize on macOS Beta renderer ✅ (2026-12-24); streaming resize/reload/fallback still open
- record the terminal/OS matrix without weakening the 220ms HUD budget. — Windows row recorded ✅; partial macOS 2.11.0 Beta PTY row recorded 2026-12-24; Linux and remaining macOS rows pending

## KI-9: Unknown providers could be shown as managed Kimi quota

Status: closed (fixed in HUD `v0.7.1`)

Affected area: quota/provider attribution

When model configuration was absent, unreadable, or could not resolve the
active model, the provider resolver returned `null`. The runtime previously
treated that unknown state as `managed:kimi-code`, so it could render and
refresh Kimi subscription quota for a third-party or otherwise unresolved
model.

Resolution:

- only the exact `managed:kimi-code` provider enters the quota branch;
- a known non-managed provider may enter its own provider-usage branch;
- null, empty, and unresolved providers render and refresh neither source;
- regression coverage locks the no-quota/no-refresh unknown state.

## KI-10: Dynamic HUD text could inject terminal controls

Status: closed (fixed in HUD `v0.7.1`)

Affected area: terminal rendering

Model names, thinking effort, cwd basename, Git branch, and other dynamic
labels previously entered the rendered line without a terminal-control
boundary. An OSC, CSI, BEL, or related control in one of those sources could
alter terminal display behavior instead of remaining ordinary text.

Resolution:

- strip OSC/CSI and other ESC string controls before HUD styling;
- remove C0, DEL, and C1 control characters from all dynamic display fields;
- cover model, thinking, cwd, branch, goal, quota, provider label/currency,
  and the fallback model line;
- preserve only the ANSI SGR sequences generated by the HUD itself.

## KI-11: Git dirty detection ran on every footer frame

Status: closed (fixed in HUD `v0.7.1`)

Affected area: Git probe / render budget

The host invokes the status-line command at most once per second, and the HUD
previously ran a synchronous `git status --porcelain` on every eligible frame.
Large or network-backed worktrees could repeatedly consume most of the 220ms
HUD budget and contend with other Git operations.

Resolution:

- persist branch/dirty status across command processes for 15 seconds in a
  64-entry, SHA-256-cwd-keyed cache;
- obtain both fields in one `git status --porcelain=v1 --branch` call;
- set `GIT_OPTIONAL_LOCKS=0` without mutating the caller environment;
- preserve trusted absolute executable resolution, the 150ms probe ceiling,
  and the silent clean fallback, including cached failures.

## KI-12: Global-region quota is unavailable

Status: closed (fixed in HUD `v0.7.3`)

Affected area: quota region resolution

Through Kimi Code 0.37.2 there is a single managed region, so the HUD
hardcoded the mainland usages URL (`https://api.kimi.com/coding/v1/usages`)
and read credentials from the default `credentials/kimi-code.json` slot.
Kimi Code 0.38.0 adds a global region: a login against `https://auth.kimi.ai`
persists its own base URL and an `oauth` ref whose `key` is
`oauth/kimi-code-env-<16 hex>` (see `packages/oauth/src/region.ts` and
`managed-kimi-code.ts`). Before the fix, a global-region user saw no quota at
all: the refresh called the mainland URL with the default-slot credential
file instead of the scoped one.

Resolution:

- `resolveQuotaEndpoints` (`src/quota.mjs`) resolves the region on the
  detached `--refresh-quota` path only, in upstream order: env
  `KIMI_CODE_OAUTH_HOST` / `KIMI_OAUTH_HOST`, then the
  `[providers."managed:kimi-code"]` `oauth` sub-table (`oauth_host`,
  `base_url`, `key`) from config.toml, then the mainland default;
- the credential file is derived from the persisted `oauth.key` via
  `credentialsPathForKey`, honoring only the two upstream key shapes
  (`oauth/kimi-code` and `oauth/kimi-code-env-<16 hex>`) and falling back to
  the default slot otherwise;
- the token leaves the process only toward the two official hosts
  (`api.kimi.com` / `api.kimi.ai`, https, no port, exact `/coding/v1/usages`
  path): any custom or mismatched host/base pair fails closed to the
  mainland default, and `requestQuota` re-checks the same whitelist before
  sending;
- the render hot path never parses config.toml and `quota.json` carries no
  account, credential-slot, or endpoint tag. After an account or region
  switch, the previous figures may continue to render; the 60s TTL marks the
  cache stale and schedules refresh but does not evict it. A successful
  refresh replaces the value, while repeated 401/403 responses with a
  remaining `refresh_token` may preserve the stale value beyond one TTL.

Acceptance criteria:

- a global-region config resolves to `https://api.kimi.ai/coding/v1/usages`
  and the scoped credential file `credentials/kimi-code-env-<16 hex>.json`;
- a non-official URL, or a host/base pair pinned to different regions, never
  receives the token (fail closed to the mainland default);
- a mainland config with no env override and no `oauth_host` keeps the
  unchanged `api.kimi.com` URL and the default `credentials/kimi-code.json`
  slot;
- after an account or region switch, refresh targets the newly resolved
  endpoint and a successful response replaces the cache; until then the
  previous value may remain and is marked stale after the 60s TTL;
- regression tests cover all of the above (`test/quota.test.mjs`).

Update: the render data plane now compares the cache's schema-v3
`contextKey` — covering the credential slot, the region endpoint, and the
credential file's content fingerprint — with the config's current context
before showing anything, so region switches, credential-slot switches, and
same-slot credential changes (account switches and token rotations alike)
hide the other context's figures immediately; the remaining conservative
trade-offs are tracked in
[KI-17](#ki-17-same-slot-credential-changes-invalidate-quota-conservatively).

Update: the stale state also tiers for display now — figures past the 60s
TTL dim immediately, but the literal `[stale]` marker only joins once the
cache is more than an hour old, so the first frame after a short
away-from-keyboard gap no longer reads as a staleness warning. The
scheduler-side meaning of the 60s TTL (refresh-worthy) is unchanged.

## KI-13: Tracked showcase PNGs had drifted from current rendering behavior

Status: closed (fixed in HUD `v0.7.7`)

Affected area: documentation showcase assets

The tracked `docs/media/hud-states.png` and `docs/media/hud-demo.png` had
drifted from the current startup rendering behavior. An unconfirmed thinking
effort is dim, and provisional throughput dims the whole speed segment
including TTFT; the images still showed the older brighter startup state.
Runtime behavior and tests were unaffected, but the README images were
visually stale.

Resolution:

- regenerated both images from the tracked showcase sources with
  `node docs/showcase/render-states.mjs && python3 docs/showcase/export-assets.py`;
- read both PNGs back and verified dim effort plus dim TPS/TTFT in the startup
  row;
- verified both PNGs carry the expected `Author=FinbackYu` metadata;
- ran strict release metadata and the full HUD test suite before staging the
  two generated assets.

## KI-14: A parked main in a single-Agent call was counted into the fleet

Status: closed (fixed in HUD `v0.8.0`)

Affected area: throughput / fleet summary

A foreground main calling a single `Agent` tool (the wire `tool.call` with
`name` "Agent", the host's non-swarm subagent-invoke path) kept its
`llm.request` looking in flight for the whole wait, because a `tool_use`
step's `step.end` is journaled only when the tool returns (observed at 911
seconds). The parked-main gate required `state.swarmMode === true`, so a
single-Agent direct call (`swarmMode === false`) never matched: main's median
speed stayed in the fleet total and head count, showing `main+1 @ (main +
agent)` for the entire wait. The swarm-mode variant of this defect was fixed
in HUD `v0.7.8` (`8c78d2a`); the generalization to the non-swarm single-Agent
path is in `v0.8.0`.

Resolution:

- the gate now treats main as waiting when it is parked on an unanswered
  `tool.call` — a `tool.call` that follows its last request and is never
  closed by a later `step.end` — or when it is simply not generating with no
  request in flight; the discriminator is now `swarmMode` or an unfinished
  turn, so a non-swarm single-Agent call is covered while the just-finished
  speed of a settled turn keeps surviving to the stale TTL as before;
- hosts that predate the `tool.call` journal keep the previous request-based
  reading.

## KI-15: A resumed background agent was invisible to the task badges

Status: mitigated in HUD (heuristic); open upstream — MoonshotAI/kimi-code#3350

Affected upstream slot: `tasks`

When the host process restarts, in-flight background tasks are journaled as
`task.terminated` with status `lost`. Resuming such an agent (the host's own
`task.lost` notification recommends `Agent(resume=...)`) journals no fresh
`task.started`, so from the lost mark until the final `task.terminated` the
journal's latest state for the task id is `lost` — a terminal state the badge
reducer must not count. The built-in footer reads the live in-memory task
registry and keeps showing the agent, so the HUD badge silently disagreed for
the whole resumed run (observed on 0.39.0 with tower reviewers: lost at the
restart, completed 19 minutes later, badge at zero throughout).

The task sidecar cannot close the gap: mid-run it carries no `endedAt`, so an
external reader can only take `startedAt` as its update time — older than the
lost Op, losing the fresher-wins merge.

Mitigation:

- `src/metrics-tasks.mjs` keeps a third `resumed` projection: a merged `lost`
  record of kind `agent` whose own `agents/<agentId>/wire.jsonl` (resolved via
  the sidecar's `agentId`) shows a write newer than the lost mark is counted
  as running while that write stays within `LOST_AGENT_WIRE_FRESH_MS` (120s);
- the agent wire is the liveness signal because it streams every LLM event
  mid-run, unlike `tasks/<taskId>/output.log`, which for agents is typically
  written only at completion;
- agent ids are whitelist-checked before becoming path components, unreadable
  or stale wires degrade silently, and a terminal record newer than the lost
  mark always wins;
- the heuristic admits one bounded false-positive shape: an agent lost and
  never resumed still counts for up to one fresh window after its last write.

2.2.0 review (baseline decision on the optional prep item from HUD issue #45):
the five durable `subagent.*` lifecycle records first shipped in 2.1.0 could
in principle replace this heuristic, and `subagent.spawned` even carries an
optional `taskId`. They do not close the gap: upstream emits them only from
the run-spawning paths (`agent/tools/agent/agentTool.ts`,
`features/tower/tools/spawn/spawnTool.ts`,
`features/swarm/session/sessionSwarmService.ts`) and, at session init, for the
host's own internal init run — none of which runs when a lost background agent
is resumed. A resumed agent therefore still journals no lifecycle record, so
the wire-freshness heuristic stays the only HUD-side signal. Revisit if a
resume path ever emits `subagent.started` or `task.started`; the fixture
`test/fixtures/wire-events-subagent-cancelled.jsonl` already carries all five
classes for that future reduction.

2.4.0 review: the subagent changes return partial output after a stopped run;
they do not add a task-resume record or change the `task.started` /
`task.terminated` and sidecar schemas. The observed lost-then-resumed gap is
therefore not closed by this release, and the bounded heuristic stays.

Acceptance criteria for closing as a HUD problem:

- upstream journals `task.started` (or an equivalent `task.resumed`) on the
  resume path, making the heuristic a no-op;
- until then the heuristic keeps the badge within one fresh window of the
  built-in footer, with `test/metrics-tasks.test.mjs` covering the post-lost,
  stale-wire, missing-wire, wrong-kind, and completed-after-lost paths.

## KI-16: Tower notification turns kept resetting the gen timer

Status: closed (fixed in HUD `v0.8.1`)

Affected HUD segment: speed (`gen`)

In tower mode the main agent's turn ends as soon as the workers are
dispatched; every worker completion is then delivered as its own main turn
whose `turn.prompt` carries `origin.kind: "task"`. The gen timer anchored at
the latest `turn.prompt` regardless of origin, so each notification reset the
clock and the parked gaps in between read as no turn at all — an 83-minute
tower run displayed barely the last notification's processing span. Goal-mode
continuations (`origin.kind: "system_trigger"`) could reset it too.

Fix (HUD-side; the upstream notification records are by design):

- `src/metrics-turn.mjs` folds a separate `lastUserPromptAt`: only
  user-initiated origins (`user`, `skill_activation`, `plugin_command`, and
  pre-origin legacy records) move it;
- `src/metrics-summary.mjs` anchors the live timer at that user prompt while
  the cascade is active — the main turn open or any subagent still generating
  (parked-dispatch gaps included) — and, once everything has wound down,
  freezes the total span into `genSettledMs`, which holds the slot dimmed
  until the next user prompt (a between-turns compaction closed later is the
  fresher terminal event and takes the slot instead);
- state predating the anchor keeps the pre-fix reading until the next
  user-initiated prompt lands.

Regression coverage: `test/metrics.test.mjs` replays the tower turn anatomy
(parked gap, notification turn, settle) and the origin filter;
`test/render.test.mjs` covers the settled display and its precedence against
the live timer and `compacted`.

## KI-17: Same-slot credential changes invalidate quota conservatively

Status: open (conservative invalidation shipped; this entry tracks the
deliberate trade-offs that remain)

Affected area: quota context attribution

Upstream Kimi Code keeps one credential slot per region/environment
(`credentials/kimi-code.json` for mainland, a scoped
`credentials/kimi-code-env-<16 hex>.json` for other host/base pairs —
`packages/oauth/src/managed-kimi-code.ts`) and persists no account identity
beside the OAuth tokens. A fresh login in the same region therefore rewrites
the same file, and a read-only HUD cannot tell "different account, same slot"
from "same account, rotated token" — hashing or comparing tokens to tell them
apart is exactly what the HUD must not do.

The HUD therefore attributes quota by the credential file's content itself:
the schema-version-3 `contextKey` that tags the cache and keys the refresh
backoff is a non-reversible digest of the credential slot path, the endpoint,
and the credential file's content fingerprint. Any content change — another
account signing into the same slot, a routine token rotation, a logout, even
a corrupting partial write — produces a different tag; a rewrite with
identical content does not.

What this guarantees:

- a cache whose tag no longer matches the current credential content is never
  shown: the figures render as absent until a refresh for the current content
  succeeds (normally within one 60s TTL);
- a refresh that started before the change discards its result: the write-path
  guard re-reads the live credential file and refuses to write, delete, or
  record backoff once the content fingerprint differs from the one the
  request was made with, so a mid-flight account swap cannot land the old
  account's figures in the cache;
- backoff is scoped to the same tag, so an auth lockout recorded for a
  rotated-away token does not delay the fresh token's first attempt;
- the fingerprint is one-way and never persisted or printed on its own — no
  token, and no standalone credential digest, is ever stored; only the
  combined 16-hex context tag exists on disk, the same class of digest the
  cache already carried;
- legacy quota caches (no version, no `contextKey`) are not treated as
  current quota at all: they render nothing until a refresh re-tags them, so
  the first successful refresh after an upgrade is required before quota bars
  return. Offline at upgrade time means no quota until back online.

Residual limits (deliberate trade-offs, kept honest):

- token rotation is treated exactly like an account switch: both change the
  credential content, so both hide the previous figures until the next
  successful refresh — longer while offline or inside a backoff window. The
  HUD chooses over-invalidation over rendering attribution-uncertain data;
- the content check needs one small read of the credential file per managed-
  provider frame. It is budget-guarded; a frame that cannot afford the read
  hides quota for that frame instead of showing unverified figures;
- byte-identical credential files are by construction the same credential —
  there is nothing to detect, and none is needed.

Acceptance criteria:

- region/credential-slot switch hides the other context's figures on the next
  render and spawns a refresh for the current context;
- a same-slot account swap mid-refresh drops the in-flight result and never
  writes the old account's figures;
- a same-slot token rotation hides the previous figures and schedules a
  refresh that is not blocked by the rotated-away token's backoff;
- a frame without budget for the credential read shows no quota rather than
  unverified quota;
- no cache, backoff-state, or diagnostics field ever stores a token.

## KI-18: Undo branch records stay in the wire journal; HUD folds the raw stream

Status: documented information boundary; source/fixture review complete, live undo acceptance pending

Affected area: wire reconstruction / undo

Kimi Code 0.43.0 (PR #3737, verified against 0.43.1) rebuilds the session wire
journal into a single-file logical branch tree. An undo no longer truncates
anything on disk: `switchBranch` appends a three-record marker —

- `agent.switched` — the branch-switch edge, payload `{ branch, reason,
  base: { branch, line }, turns, legacyUndoLine }`, where `base` points at the
  fork line and `legacyUndoLine` at the physical line of the next record;
- `context.undo` — the legacy marker (persisted since 0.41.0; the HUD has
  never consumed it);
- `context.undone` — memory-only before this PR, a persisted wire row from
  0.43.0 on.

The physical on-disk schema is unchanged — still append-only
`{type, …payload, time}` lines — so `src/wire-reader.mjs` byte-offset reading
is unaffected, and every HUD reducer gates on exact known types, so the triple
folds as a no-op. That neutrality is locked by the `undo switch triple`
scenario in `test/wire-row-classes.test.mjs`; the same scenario family covers
the PR's other manifest-external record classes (`agent.turn.started` /
`agent.turn.ended` / `agent.message.appended`, `human.*` mirrors — see
[CAPABILITIES.md](CAPABILITIES.md#readable-but-not-rendered)).

The distinction is about rebuild semantics, not parsing. Upstream rebuilds
undoable state from the restorable chain — `eventDispatcherService` folds
`wire.readRestorable()` (branch-aware) for `undoable` participants and
`wire.readJournal()` (the raw sequential stream) for everyone else. The HUD
folds the raw stream sequentially for every projection, so rows of the
abandoned branch remain visible to it after an undo, exactly as they are to
upstream's own non-undoable participants.

The initial prep note overestimated the badge deviation. The 0.43.1 source
uses non-undoable state for `profileKey`, `swarmKey`, `towerKey`, and `taskKey`,
and explicitly sets `goal` to `undoable: false`. Retaining their raw history
is therefore not, by itself, a mismatch with the host. The task notification
delivery state is undoable, but it is separate from the registry the HUD reads.
See [the pinned review](docs/upstream-0.43.1-review.md) for source locations.

Consequences, by projection:

| Projection | After undo | Self-heals |
|---|---|---|
| model/effort, swarm/tower, goal | retains raw-history state, as upstream non-undoable participants do | no branch rollback required by these source contracts |
| usage / cost accumulation (`step.end` / `usage.record`) | keeps the abandoned branch's contribution — correct: those tokens were really spent, undo grants no refund | not applicable (by design) |
| task registry (`task.started` / `task.terminated`) | matches upstream's own raw-fold reading | source-aligned; real task lifecycle still needs manual acceptance |
| generation timing / TPS | describes the latest attempted work and spent steps, not a rebuilt active conversation | no claim of active-chain parity after undo |

Conditions for reconsidering active-chain support:

- upstream exposes the active branch, or an active-chain snapshot, through a
  status-line payload field or another explicit interface; or
- the HUD decides the deviation is worth a branch-aware re-fold and implements
  `agent.switched` edge handling under the same bounded-read guarantees.


## KI-19: Managed quota payload switched to ratios

Status: fixed in v0.8.3 (PR #32); live account acceptance pending

Upstream #3787 changed `/usages` to `usages.limit_5h`, `limit_7d`,
`limit_month_total`, and `limit_month_code` entries with `used_ratio` and
`reset_time`. The old HUD parser returned `null`, leaving stale cached values
and eventually hiding the quota segment (GitHub #31).

The parser now preserves ratios without fabricating absolute counts. Cache
v3 retains credential-context attribution; old caches are ignored until a
successful detached refresh. An empty valid map clears obsolete windows.
Legacy `usage`/`limits` parsing remains available only when `usages` is absent.

Monthly displays total usage and, when both entries exist, `kimi = total -
code` with the upstream breakdown clamp. A missing component stays unknown;
weekly-only and code-only responses remain visible even in compact layout.
The existing HUD rounding and overflow percentage display are retained; this
is a presentation variant from the host's ceiled, 100%-capped percentage.
Unknown windows, goods-version labels and booster-wallet monetary facts are
not rendered. Subscription ratios are not API balances or token costs.

Synthetic regressions cover the HTTP parser, context-tagged cache migration,
empty-map refresh, normal/compact output, malformed and zero values, reset
countdowns, freshness and expiry. No real credentials or user data were used.


## KI-20: Git status probe still runs repository-configured clean filters

Status: fixed in v0.8.5 (PR #50); real host acceptance pending (2.2.0–2.11.0)

Affected area: Git dirty probe / untrusted workspace execution

Before the fix, the prep probe passed `-c core.fsmonitor=false` and redirected
`core.hooksPath`, but a local `filter.<driver>.clean` command selected by a
tracked `.gitattributes` entry was executable during `git status`.

Upstream premise (updated 2026-10-15): the prep work mirrored upstream PR
#3964, which upstream reverted in 2.1.1 (PR #4013) and whose
`GIT_CONFIG_ARGS`/`GIT_DIFF_ARGS` helpers no longer exist at the 2.2.0 tag.
The reference to that PR's automated review comment — and the whole upstream
hardening this issue originally tracked — is therefore historical. The HUD
keeps the mitigation as its own pre-trust defense, because it probes the
workspace before any trust decision and cannot rely on the host's current
stance. The 2.2.0 range re-introduced a trust surface in the opposite
direction (`KIMI_CODE_TRUST_WORKSPACE`, `#4059`), which the HUD does not read
or set.

2.3.x note: the host moved its workspace-trust reads and writes into
`packages/agent-core-v2/src/workspace/workspaceTrust/workspaceTrustStore.ts`
(same `KIMI_CODE_TRUST_WORKSPACE` surface, no new HUD input), and 2.3.1 adds a
cross-process session-lock directory under `<KIMI_CODE_HOME>/locks/sessions/`.
The HUD reads neither the trust store nor the lock directory, so both remain
outside its probe boundary and its pre-trust stance is unchanged.

Evidence (2026-09-23): in an isolated temporary repository, a modified tracked
file matched `*.txt filter=probe`; `.git/config` mapped `filter.probe.clean`
to a marker-writing script. The exact probe argv and `GIT_OPTIONAL_LOCKS=0`
executed that script. Calling the HUD's `readGitStatus` with its 150ms timeout
also returned `{ branch: 'main', dirty: true }` and left the marker. No user
repository or configuration was used. Upstream PR #3964 has an automated review
comment describing the same clean/process-filter path.

Branch resolution: the production probe no longer calls `git status`,
`diff-index`, `diff-files` or `ls-files --modified`, all of which can inspect
working-tree content and launch filters. It reads untracked paths, index
metadata and cached diffs through bounded Git commands; it compares tracked
file size, mode and timestamps with `lstat`. On an unfamiliar index format or
timeout, it may conservatively show a dirty marker. Nested submodule dirtiness
is not fully inspected. Isolated clean and process filter regressions both
verify that no marker command runs, while preserving branch and dirty output.

Acceptance criteria:

- [x] pre-trust probe cannot invoke repository clean/process filters;
- [x] isolated regression fails if either filter runs;
- [x] bounded, silent fallback and a shared 150ms probe budget;
- [x] keep branch/dirty output while the probe uses index metadata only;
- [ ] trigger the relevant paths in a real current-host session (2.10.2 remains unrecorded) and record the result.

## KI-21: Provider balance does not resolve `api_key_env`

Status: fixed in v0.8.5 (PR #46); live DeepSeek smoke pending

Affected area: DeepSeek provider balance and doctor diagnostics

Kimi Code 2.0.1 added provider credentials through `api_key_env`. At the
2.0.2 baseline review, HUD resolved only literal `api_key`, so an env-only
provider configuration hid the DeepSeek balance. PR #46 merged the fix into
`main` at `fc2d519`: it resolves the named variable on every request,
rejects simultaneous `api_key` and `api_key_env`, and fails closed for an
unset or empty variable. Its doctor messages distinguish those cases; secret
values do not enter cache files, targets, logs or output. The reviewed 2.1.0
and 2.2.0 integrations include the same fix and synthetic regressions.

A real Kimi Code 2.2.0 DeepSeek account smoke remains unverified. Seeing a
balance in one configuration validates that path only; the other failure
branches remain covered by synthetic tests.

## KI-22: A shared display name misattributed the active provider

Status: fixed in HUD `v0.9.0` (PR #59)

Affected area: quota/provider attribution

The status-line payload's `model` field is the host's display name
(`displayName ?? model ?? alias`), not the config alias. When two providers
declare models with the same `display_name` — e.g. official DeepSeek and a
subscription gateway both naming a model "DeepSeek V4.1 Flash" — the HUD's
fallback provider resolution matched the first table in config file order.
On a frame without the wire `modelAlias` (before `profile.bind` /
`config.update` / `llm.request` rows arrive), an OpenCode Go model could
therefore resolve as `deepseek` and show the DeepSeek account balance
against OpenCode Go traffic.

The fix keeps the exact alias match authoritative and makes the loose
display-name / model-id fallback attribution-safe: it collects every
matching table and resolves only when all candidates agree on one provider;
a match spread across providers fails closed and renders no quota, balance,
or usage windows at all. Regression coverage pins the cross-provider
collision, the same-provider consensus, and the exact-alias precedence.

## KI-23: An unavailable GLM Coding Plan degrades to the CN balance

Status: open (by design)

Affected area: GLM Coding Plan provider usage

The GLM Coding Plan quota service reports every failure as HTTP 200 with
`success: false` and a body `code` — an expired plan answers
`{"code":500,"msg":"当前用户不存在coding plan","success":false}`, and team
accounts without the organization header can answer `success: true` with no
usable limits. The HUD therefore inspects the raw body before normalizing:
body `code` 401 is treated as an authorization failure, and any other
unusable quota body falls back to the CN account report
(`www.bigmodel.cn/api/biz/account/query-customer-account-report`), rendering
`Zhipu Balance ¥N.NN` in place of the subscription windows. The report's
`rechargeAmount` / `giveAmount` are lifetime totals, so only
`availableBalance` (or `balance`) feeds the displayed amount and the
granted/topped-up components stay unknown.

The international region (`api.z.ai`) has no account-report endpoint, so an
unusable plan there renders nothing instead of a balance. Quota HTTP-level
transient failures (5xx, timeouts) never trigger the balance request; they
record normal refresh backoff. A live GLM Coding Plan account with an active
plan remains unverified — the expired-account path is the one exercised on a
real key.

## KI-24: Five providers have no supported usage source

Status: open (by design)

Affected area: provider usage adapters

A provider-usage adapter reads an official JSON endpoint with the same
inference credential the provider already uses and renders only what that
payload states. Five providers cannot meet that bar, so they have no adapter,
and their segment hides instead of showing a guessed number:

- **mimo / xiaomi** — the usage figures exist only behind a browser cookie
  session; there is no endpoint the inference key can call. Explicitly out of
  scope for this cycle.
- **Alibaba coding plan** — quota lives behind a console RPC authenticated by a
  console cookie, not by the inference key.
- **doubao (Volcengine Ark)** — the console exposes no quota JSON endpoint for
  an inference key; the only probe that answers is a synthetic inference
  request, which spends tokens and still never returns a balance.
- **zenmux** — its quota endpoint accepts only a management key, which is a
  different credential from the inference key and cannot serve inference.
- **Amazon Bedrock** — 2.9.0 uses an AWS bearer token or the ambient AWS
  credential chain, not a provider inference key with a documented usage/balance
  JSON endpoint. No compatible adapter is added by association; the segment
  stays hidden until an endpoint satisfies the same credential and host rules.

Admission criteria for a new adapter (enforced by review, not by code):

1. The provider's own inference credential (literal `api_key`, or `api_key_env`
   pointing at one environment variable) can `GET` an official JSON endpoint
   directly — no browser cookie, OAuth handshake, password login, separate
   management key, or extra account identifier.
2. The endpoint sits on the provider's official host, so host-based selection
   keeps the key away from compatible proxies.
3. Authorization failures and unreadable payloads both degrade to "hidden" —
   never to a guessed amount and never to an invented zeroed window.

A provider that fails any criterion stays listed here instead of shipping a
best-effort probe.

## KI-25: Legacy tool-triggered swarm replay revived the badge

Status: closed (fixed in HUD `v0.9.3`, issue #62)

Affected upstream slot: `swarm`

Kimi Code 2.3.2 changed replay semantics for old sessions: both the engine's
`swarmOps` state and the transcript's `foldFacts` ignore a `swarm_mode.enter`
whose `trigger` is `tool`. The record shape remains valid so older journals stay
readable, but an interrupted tool-triggered run no longer means that swarm mode
is active. The HUD previously treated every enter record as active, so the same
unfinished journal could restore a false `[swarm]` badge and alter fleet-speed
composition.

Resolution:

- `src/metrics-session-meta.mjs` uses the upstream predicate: `tool` enters are
  ignored, other and legacy missing triggers still enable the badge, and every
  `swarm_mode.exit` disables it;
- `test/metrics-wire-folding.test.mjs` covers a tool-only row, tool followed by
  manual, tool followed by exit, and the missing-trigger compatibility case;
- `test/fixtures/wire-events-legacy-tool-swarm.jsonl` fails the old reducer in
  the direct fold, persisted-state and rendered-line comparisons, while the
  fixed implementation matches the stripped baseline and emits no badge;
- an isolated real `bin/kimi-hud.mjs` check renders no `[swarm]` for the legacy
  tool fixture and renders it normally for a manual enter.
