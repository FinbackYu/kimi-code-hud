# kimi-code-hud

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![GitHub release](https://img.shields.io/github/v/release/FinbackYu/kimi-code-hud)](https://github.com/FinbackYu/kimi-code-hud/releases)

[中文](README.md) · [Changelog](CHANGELOG.md) · [Issues](https://github.com/FinbackYu/kimi-code-hud/issues)

![HUD state gallery (stacked for showcase; only the first line renders in real use)](docs/media/hud-states.png)

A custom status line (HUD) for the [Kimi Code CLI](https://www.kimi.com/) — a zero-dependency Node.js script that shows model & thinking effort, git branch, generation speed (TPS / TTFT), compaction timers, recent-request cache hit rate, Kimi managed-subscription usage, and supported third-party provider balances, subscription usage windows, or session-cost estimates in the TUI footer. Rendering is bounded by the host's 300ms deadline, with the HUD holding itself to a tighter 220ms internal per-frame budget (boundaries in [How it works](#how-it-works)); all errors degrade silently, and even a timed-out frame falls back host-side, so the TUI is never blocked.

## Install

Requires Node.js ≥ 18 (global `fetch`). Zero npm dependencies. See [Supported environments](#supported-environments) below for the runtime, OS, and host support policy.

In the Kimi Code TUI, run:

```
/plugins install https://github.com/FinbackYu/kimi-code-hud
```

- **Restart or start a new session** to activate: the plugin's `SessionStart` hook points `tui.toml`'s `[status_line]` at the plugin's managed copy and repairs that entry on every session start;
- Toggle: select it in the `/plugins` panel and press `Space`, or run `/plugins disable kimi-code-hud` / `/plugins enable kimi-code-hud`;
- If you already configured your own `[status_line]` command, the hook leaves it untouched;
- **Update**: run the install command again — the managed copy is replaced in place and the status line picks up the new version within ~1 second.

## Quota windows and bar colors
Kimi subscriptions have retired the weekly `7d` limit, so managed quota always shows `5h` and `mo` together (`7d` is only a fallback when a response reports a weekly window with no monthly window). `5h` keeps its percentage and reset countdown (e.g. `5h 25% ~2h18m`); `mo` replaces the long day countdown with a one-decimal percentage plus a pace delta. Both bars use **bar color** to show how far ahead of schedule your current average burn rate will exhaust the window — or whether it lasts until reset — instead of repeating the absolute usage amount already shown by bar length and percentage:

![mo monthly bar pace color tiers](docs/media/mo-pace-levels.png)

(The image illustrates the five `mo` tiers; `5h` uses the exact same five palette colors, graded in minutes rather than days.)

**How to read the `mo` text** (for example `mo ▓ 37.0% (-2.5%)`):

- `37.0%` is the used quota share to one decimal place (capped at `99.9%` while below 100%).
- `(-2.5%)` is the **pace delta** = `used% − elapsed cycle time%`, rendered in muted gray. Negative or zero means usage trails time progress (headroom); positive means burning ahead of time. For instance, 37.0% used against ~39.5% of time elapsed gives `-2.5%`.
- Cycle start is derived by subtracting one calendar month from the API's `resetAt` (clamping the day to the target month's last day, e.g. Mar 31 → Feb 28/29), never a fixed 30-day guess. Elapsed time is computed continuously in milliseconds; usage figures refresh on the 60s cache TTL. If `resetAt` is missing, invalid or already past, `mo` falls back to the countdown (`~reset`) or bare percentage.

**How `mo` bar colors are graded** (bars only — independent of absolute usage level):

Quota run-out is extrapolated at a constant burn rate equal to the average from cycle start to now:

```text
Days until exhaustion = elapsed days ÷ used quota ratio
Estimated days early = cycle length in days − days until exhaustion
```

`Estimated days early ≤ 0` means usage lasts until after reset at the current average rate; larger positive values exhaust sooner. Reaching 100% used grades as deep red by the days remaining to reset; 0% used is green. Time math uses exact milliseconds rather than whole-day truncation. Tiers (exact boundaries enter the next tier):

| Bar color | `mo` estimated time early | `5h` estimated time early | Dark hex | Light hex |
|---|---|---|---|---|
| Green | `≤ 0` days (lasts to reset) | `≤ 0` minutes (lasts to reset) | `#A6E3A1` | `#0E7A38` |
| Amber / yellow | `> 0` and `< 1` day | `> 0` and `< 10` minutes | `#F9E2AF` | `#D97706` |
| Light red | `≥ 1` and `< 2` days | `≥ 10` and `< 20` minutes | `#FFD0D6` | `#F87171` |
| Medium red | `≥ 2` and `< 3` days | `≥ 20` and `< 30` minutes | `#F87171` | `#DC2626` |
| Deep red | `≥ 3` days | `≥ 30` minutes | `#DC2626` | `#991B1B` |

**How `5h` bar colors are graded**: the formula is identical to `mo` on a fixed **5-hour** cycle (cycle start = `resetAt − 5h`):

```text
Minutes until exhaustion = elapsed minutes ÷ used quota ratio
Estimated minutes early = 300 − minutes until exhaustion
```

A 5-hour window is far too short for day-scale tiers, so it grades in minutes. Thresholds 10 / 20 / 30 minutes are exactly `1/30`, `2/30` and `3/30` of the 5-hour cycle — the same cycle fractions as 1 / 2 / 3 days on a 30-day month. The `5h` countdown suffix (e.g. `~2h18m`) and integer percentage are unchanged.

Scope and fallbacks:

- **Bars only are pace-tinted**: in normal layout percentages keep the default foreground and the `mo` `(±N.N%)` suffix stays muted gray. Compact layout has no bar, so `5h` and `mo` percentages revert to absolute-usage coloring (<60% default / 60% to <85% yellow / ≥85% red). Managed windows and provider windows with matching labels (`mo`, `mo code`, `5h`) share the same bar rules.
- **Other windows and fallbacks**: fallback `7d` and other labels such as `1d` / `4h` keep absolute-usage bar coloring (<60% green / <85% yellow / ≥85% red); `5h` and `mo` also fall back to absolute usage colors when `resetAt` is missing, invalid or already past. Stale data dims the whole window.
- **Extrapolation behavior**: early in a cycle, average-rate extrapolation is sensitive to short bursts (e.g. burning a noticeable share right after a 5h reset, or spending 1% of a month's quota in the first hour can briefly grade red for early exhaustion). As more time elapses, bursts average out and the estimate stabilizes.

## Supported environments

| Tier | Scope | Verification |
|---|---|---|
| Recommended runtimes | Node.js LTS lines inside their upstream maintenance window (at the time of writing, 22 / 24) | The target of day-to-day development and release verification |
| Best-effort runtimes | Every version meeting the **Node.js ≥ 18** minimum (the minimum is unchanged) | Releases past their upstream End-of-Life (e.g. 18 / 20) are not proactively tested; issues there are handled on a best-effort basis |
| Operating systems | macOS / Linux / Windows | macOS is the maintainer's primary development and dynamic-verification environment; Linux is covered by the automated CI suite (actual matrix: [`.github/workflows/test.yml`](.github/workflows/test.yml)); Windows is best-effort — the Git probe already resolves a trusted executable the Windows way (including `PATHEXT`, see [KI-7](KNOWN_ISSUES.md#ki-7-the-git-dirty-probe-used-a-bare-executable-name-before-trust)), and **the HUD was dynamically verified on a real Windows 11 + Windows Terminal host on 2026-09-18** (per-frame rendering, line 1 refresh, footer line 2 ownership, quota refresh, and cold-start latency under fullscreen mode in a real PTY — recorded on 2.0.0 with the pre-2.1.0 `KIMI_CODE_TUI_FULL_SCREEN=1` switch; current builds accept `tui_mode = "fullscreen"` in `tui.toml` or a per-process `KIMI_CODE_TUI_FULL_SCREEN=1/0` override (fullscreen is the stable default when no mode is configured starting with 2.9.0); evidence in [KI-8](KNOWN_ISSUES.md#ki-8-fullscreen-mode-lacks-current-version-live-hud-verification)); window resize, `/reload-tui`, and failure-frame fallback are still unverified |
| Kimi Code host | Source/fixture baseline **2.11.0**; live 2.11.0 TUI/remote acceptance pending | Per-release contract audits with pinned upstream commits live in [CAPABILITIES.md](CAPABILITIES.md) |

Changes to the CI matrix are changes in test coverage, not in the support contract: adding or removing matrix entries never widens or shrinks the support statements above — this section is the contract. The interactive cross-OS host matrix (real TUI, terminal emulators, plugin lifecycle) now has its Windows row (Windows 11 + Windows Terminal, see [KI-8](KNOWN_ISSUES.md#ki-8-fullscreen-mode-lacks-current-version-live-hud-verification)); macOS Terminal and Linux PTY rows are still being filled in.

## Configuration

The HUD keeps its own settings in `~/.kimi-code-hud/config.json` (JSON; unknown keys are tolerated, and a missing or malformed file falls back to the defaults wholesale). The environment variable of the same setting wins over the config file.

### config.json

| Key | Values | Default | Meaning |
|---|---|---|---|
| `layout` | `"normal"` / `"compact"` | `normal` | Layout tier; lines wider than 200 visible characters degrade normal→compact automatically |
| `permissionNames` | `"official"` / `"short"` | `official` | Permission badge wording. `official` mirrors the host's 0.40+ display names (`[Always Ask]` / `[Ask When Needed]` / `[Never Ask]`); `short` keeps the compact badges (`[manual]` / `[yolo]` / `[auto]`). Unknown values fall back to the default |
| `disabled` | `true` | (absent = enabled) | The disable flag. No need to edit it by hand |

```json
{ "layout": "normal", "permissionNames": "official" }
```

### Environment variables

| Variable | Values | Meaning |
|---|---|---|
| `KIMI_HUD_LAYOUT` | `normal` / `compact` | Layout override; wins over the config file |
| `KIMI_HUD_PERMISSION_NAMES` | `official` / `short` | Permission badge wording override; wins over the config file |
| `KIMI_HUD_THEME` | `dark` / `light` / `auto` | Pin the color theme; by default follows the top-level `theme` in `tui.toml` |
| `NO_COLOR` / `KIMI_HUD_NO_COLOR` | presence | Disable all ANSI colors |
| `KIMI_HUD_HOME` | directory | Override the HUD's own config and cache root (default `~/.kimi-code-hud`) |
| `KIMI_CODE_HOME` | directory | Override the Kimi Code data root (default `~/.kimi-code`; every `~/.kimi-code` path in this README means this default) |

With `KIMI_HUD_THEME=auto` (or unset with no host `theme`) the palette is resolved from `COLORFGBG` with a dark fallback — a status line can't run the host's OSC 11 query on the 300ms hot path; custom theme names fall back to dark. Dark uses a fixed Catppuccin Mocha truecolor palette (`#A6E3A1`/`#F9E2AF`/`#F38BA8` for the green/yellow/red bars), including badges, muted values and the bar track, so terminal ANSI palette remapping cannot change its hues. On light, badges (model name, `[plan]`, `[Ask When Needed]`, `[swarm]`, `[tower]`, `[Never Ask]`) render bold, the amber/teal are brighter than the host defaults (`#D97706`/`#14B8A6`), and the quota bars use calmer truecolor hues (`#B91C1C`/`#D97706`/`#0E7A38`) instead of glaring ANSI red.

### Permission badges

- Official wording (default): `[Always Ask]` (manual — gray-blue, dark `#6C7086` / light `#7D92B8`, quieter than the default foreground and always present so the left edge stays put), `[Ask When Needed]` (yolo — peach on dark, amber on light), `[Never Ask]` (auto — pink on dark, bright red on light, for contrast with yolo);
- `short` wording renders `[manual]` / `[yolo]` / `[auto]` with the same color rules.

## Temporary off / uninstall

To fall back to the built-in status line temporarily: `/plugins disable kimi-code-hud`, and `/plugins enable kimi-code-hud` to restore it.

Uninstall: `/plugins remove kimi-code-hud` — the managed copy clears its own `tui.toml` entry on its next run. **`/reload-tui` or a new session applies the change** (the host replays the last custom frame meanwhile).

## Segment details

The precise rules per segment (sample acceptance, wire derivation paths, fail-closed boundaries, persisted files) live in [CAPABILITIES.md](CAPABILITIES.md). Highlights:

- Speed samples only accept `step.end` rows with ≥250ms of streaming and ≤1000 t/s; the rate is the **token-weighted throughput** of at most the freshest 5 samples within 10 minutes (`Σ output tokens / Σ stream seconds`, so long generations count proportionally and new samples pull the figure smoothly instead of jumping from one median step to another). A gap over 2 minutes between valid samples resets the window — warmup (fewer than 3 samples) renders dimmed and a model change restarts the warmup, while the last window rate kept after a task settles and the settled `gen` / `compacted` durations keep their normal brightness and never dim with idle time;
- Speed and Cache slots are always rendered instead of appearing out of nowhere: inside the speed slot, TPS and gen time are joined by ` · ` and hold their own placeholders without replacing each other — the TPS half keeps a muted `⚡ -- t/s` placeholder until a TPS reading exists (no longer displaced by `gen` / `compacting` timers), while the half after `·` shows `gen` / `compacting` / `compacted` / settled `gen` timers, then `TTFT` when no timer applies, and a muted `gen --s` placeholder when neither is available (a fresh session renders muted `⚡ -- t/s · gen --s`). `Cache` likewise shows a muted `Cache --%` placeholder and holds a strict 9-character width (one-digit percentages pad a leading space, e.g. `Cache  5%` / `Cache 90%`), so its own digit count never pushes the quota segments to its right; the speed text itself varies naturally with its reading (no space padding);
- Model/thinking prefers the wire (`profile.bind`, in-session switches' `config.update`, and every request's `llm.request`), and only wire records render the effort in the default color; in the lazy-start window before wire rows arrive it resolves the global `config.toml`, and every config-derived value — an explicit `[thinking].effort` key included — stays muted, because config describes global defaults rather than the active session's authoritative start-time runtime state; the resolution is pinned by the per-session snapshot `~/.kimi-code-hud/sessions/thinking-<sessionId>.json` together with the config basis it was derived from, so config edits re-resolve, and wire-confirmed sessions are immune to another session's `/effort` rewriting the global config. Starting in 2.10.1, subscription-model effort is saved with the model default; the old top-tier omission is gone, while the lazy-start information gap remains ([KI-5](KNOWN_ISSUES.md#ki-5-lazy-start-effort-follows-configtoml-before-the-first-wire-row));
- The gen timer stays anchored at the user prompt; on 2.6.0+, `turn.prompt.trigger = "notify" / "continue"` cannot reset it when a replayed origin looks like user input, while older records still use `origin.kind`;
- goal / swarm / tower states are folded from the main agent wire's `goal.*` / `swarm_mode.*` / `tower_mode.*` events; matching the host's 2.3.2+ replay semantics, a legacy `swarm_mode.enter` with `trigger: "tool"` no longer lights `[swarm]`; background-task badges merge `task.started` / `task.terminated` ops with the `tasks/<taskId>.json` sidecars (fresher record wins) and count `running` only (with the resumed-subagent exception for a `lost` mark followed by fresh writes — upstream issue MoonshotAI/kimi-code#3350);
- Git prefers the host payload's branch. On Kimi Code 2.5+ this can show a remote session's branch. The dirty `*` still comes from a local probe, which now runs only after a local symbolic HEAD is verified; a locally unverifiable path stays branch-only. A remote path that also names a local repository can still borrow its dirty state because the payload has no environment marker ([KI-2](KNOWN_ISSUES.md#ki-2-git-is-lower-fidelity-than-the-built-in-footer));
- Quota renders and refreshes only for models attributable to `managed:kimi-code`; provider balances/costs/usage windows fail closed on unknown currency, custom proxies, unknown models, mixed-provider ledgers, or a display name shared across providers;
- Session cost is computed locally against the official price tables checked on **2026-08-09**, always `≈` (no server-side tool fees, taxes, or discounts); DeepSeek cache-hit tokens are conservatively priced as misses until the host maps that field, so its estimate can run high;
- Bar colors lead with early-exhaustion prediction: `5h` and `mo` bars grade by estimated time of early exhaustion (minutes for `5h`, days for `mo` — see [Quota windows and bar colors](#quota-windows-and-bar-colors)); other window bars and compact percentages still grade by absolute usage (<60% green / <85% yellow / ≥85% red). Lines wider than 200 visible characters degrade normal→compact automatically.

In 2.7.0, a side-channel `kind = "prediction"` request neither advances the main turn's activity nor replaces its model/thinking, while its real `usageScope = "prediction"` tokens remain in Session Cost. TTFT follows the host from `generate` entry (including request-build), and TPS uses the stream ending at `decoder.end()`. Three real 2.7.0 turns have been sampled, leaving the 250ms / 1000 t/s thresholds unchanged. See the [2.7.0 review](docs/upstream-2.7.0-review.md).

Kimi Code 2.9.0 adds durable `tools.settled` and turn-level model attribution without bringing tool content, paths or model lists into the HUD. Gemini thoughts tokens are counted as reported output. Fullscreen is now the stable default; built-in worktree and `detached` labels retain the HUD's documented degradation. See the [2.9.0 review](docs/upstream-2.9.0-review.md).

Kimi Code 2.10.2 retains the 10-field status-line payload, 300ms deadline and footer ownership, while fixing host execution of Windows commands containing double quotes. The wire manifest drops 68 → 64 by removing four `token_counting.*` entries the HUD never consumed; managed quota fields and `managed:kimi-code` attribution stay intact. See the [2.10.2 review](docs/upstream-2.10.2-review.md).

Kimi Code 2.11.0 keeps the status-line payload, 300ms deadline, footer ownership and managed-quota contract unchanged. The persisted manifest grows 64 → 66 with opt-in experimental `auto_review.*` records that HUD reducers ignore. `turn.prompt` is now journaled at the first `step.started` and omitted for turns blocked before starting; HUD turn timers therefore anchor at first step start for 2.11.0 sessions and still close on `turn.ended`. See the [2.11.0 review](docs/upstream-2.11.0-review.md).

## How it works

Once per second the host pipes a JSON snapshot to stdin (capped at 1 MiB with a 150ms timeout) and the **first line** of the command's stdout takes over footer line 1 (line 2 is always drawn by the host and cannot be taken over). **300ms** is the host deadline: it bounds the whole child-process lifetime, Node.js startup included, and the host kills the process tree on timeout. Under that ceiling the HUD holds every frame's work to a **220ms** internal budget (timed from the script's logic entry, excluding Node startup), leaving headroom for the host's scheduling and fallback handling. The budget is cooperative: the HUD checks remaining time between steps and stops early, but synchronous I/O already in flight cannot be interrupted — a single slow read can at worst overrun the internal budget, caught by the host's 300ms deadline. On failure/timeout/empty output the host renders the built-in line or replays the last good frame, so a stale frame may stay visible for a while after a timeout (see [KI-4](KNOWN_ISSUES.md#ki-4-a-failed-command-can-leave-a-stale-frame)) — the script degrades silently on every error path and never logs anything (the single deliberate non-zero exit is the managed copy of a disabled/removed plugin stripping its own `tui.toml` entry, which is how the on/off switch works).

Four data sources: the stdin snapshot and a cross-process cached Git probe (cwd stored only as a SHA-256, 15s TTL); incremental parsing of the session's `wire.jsonl` files (main + every subagent, content-free, cursors and counters persisted under `~/.kimi-code-hud/sessions/`, where files written by earlier versions migrate automatically the next time their session is touched; session state idle for over 30 days and orphaned `*.tmp-*` temporaries from killed processes are swept once a day by the SessionStart hook); the official `/usages` quota API (60s cache plus detached background refresh, dual-region via the oauth host); and provider official balance/usage APIs with locally priced cost estimates (cached isolated by provider + key fingerprint).

## Provider balance & usage

Provider balances and usage windows are selected by the **official host of the provider's `base_url`**, never by the provider name. When `base_url` points at an official host from the matrix below (https, default port, no userinfo; some adapters also pin a path), the HUD calls that provider's fixed official endpoint with the provider's own credential and renders `Label Balance $N.NN` (balance) or `Label 5h ▓ N%` (usage window, with the managed quota's gauge bar, percentage and reset countdown; `mo` windows show the same pace delta). The provider name only picks the local cache bucket and the diagnostic label, so renaming a provider changes nothing. Proxies, custom gateways and look-alike suffixes never match: the segment hides silently and the API key is never forwarded.

| Adapter | Official host (`base_url`) | Shape | Notes |
|---|---|---|---|
| `deepseek` | `api.deepseek.com` | `balance` | the same balance response supplies the currency for the local Session Cost |
| `opencode-go` | `opencode.ai` | `windows` | 5h / 7d / mo subscription windows; subscription usage is not a cost estimate |
| `zhipuai-coding-plan` | `open.bigmodel.cn`, `api.z.ai` | `windows` (CN can fall back to `balance`) | an unusable plan renders `Zhipu Balance` in the CN region; the international region has no balance endpoint |
| `moonshot` | `api.moonshot.ai` (USD), `api.moonshot.cn` (CNY) | `balance` | the host decides the currency; an account in arrears shows 0 because the contract carries no negative balance |
| `minimax` | `api.minimax.io`, `api.minimax.cn`, `api.minimaxi.com` | `windows` or `balance` | an `sk-api-*` pay-as-you-go key reads the balance; every other subscription key reads the token-plan windows |
| `synthetic` | `api.synthetic.new` | `windows` | 5h / 7d usage plus a 1h search allowance |
| `chutes` | `llm.chutes.ai`, `api.chutes.ai`, plus any single `<label>.chutes.ai` subdomain | `windows` | 4h / 1d / mo; the route publishes no schema, so an unreadable payload hides instead of guessing |
| `openrouter` | `openrouter.ai` (path `/api/v1`) | `windows` | reports the key's spending cap, not a prepaid balance; `/credits` requires a management key, which this tool does not use |
| `deepinfra` | `api.deepinfra.com` | `balance` | prepaid credit and debt fold into one USD balance; an account that cannot spend is marked unavailable |
| `venice` | `api.venice.ai` | `balance` or `windows` | the route requires an ADMIN key, so an inference key answers 401 and hides silently; DIEM accounts render a `1d` allowance window |
| `ollama` | `ollama.com`, `www.ollama.com`, `api.ollama.com` | `windows` or `balance` | Ollama Cloud accounts only; a local `ollama serve` has no balance concept |
| `command-code` | `api.commandcode.ai` | `windows` or `balance` | 5h / 7d allowances plus the mo subscription cycle, degrading to the remaining USD credit |
| `clinepass` | `api.cline.bot` | `windows` | 5h / 7d / mo; hides when the account has no ClinePass subscription |
| `kilo` | `ai-gateway.kilo.ai`, `api.kilo.ai` | `balance` | console tRPC prepaid credit; the route is undocumented, so an unexpected shape hides |
| `vercel-ai-gateway` | `ai-gateway.vercel.sh` | `balance` | `/v1/credits`; team budgets need a separate Vercel access token, which this tool does not use |

Credentials follow the host's own rules: a provider table declares either `api_key` or — on Kimi Code 2.0.1+ — an `api_key_env` naming an environment variable (mutually exclusive). The HUD re-reads the variable by name on every resolution and never stores or logs its value. Nothing renders before the first detached refresh lands; a 401/403 clears the old cache and hides, while transport failures back off. A balance and the local `Session Cost ≈` are independent facts — the balance comes from the official endpoint, the cost from the local price table — and never substitute for each other. When models under several providers share one `display_name`, a frame without the wire alias cannot attribute the provider and the segment hides by design.

Manual troubleshooting: `node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-provider-usage <provider name>`, then inspect `~/.kimi-code-hud/provider-usage/`.

## Capabilities & known issues

- [Capabilities](CAPABILITIES.md): coverage of Kimi Code 2.11.0's line-1 slots, data sources, and readable-but-unrendered Cache/token/goal/task/Git information;
- [Known issues](KNOWN_ISSUES.md): open Git, terminal-width, stale-frame, and fullscreen verification gaps with acceptance criteria.

## Privacy & security

- The Kimi access token is read locally from `~/.kimi-code/credentials/` (the CLI renews it; this tool never writes it) and is only used for the official `api.kimi.com` / `api.kimi.ai` quota endpoints; a provider's API key is read only when that provider's `base_url` selects its official host (see [Provider balance & usage](#provider-balance--usage)) and is only sent to that provider's fixed official endpoint, with the CN GLM plan-unavailable fallback calling the fixed `www.bigmodel.cn` balance endpoint;
- Neither credential is written to logs, caches, or output; provider-usage caches contain only a one-way SHA-256 fingerprint and normalized balance or usage-window facts;
- All dynamic display text is stripped of OSC, CSI, and C0/DEL/C1 control characters before the HUD adds its own ANSI styling; HUD-generated sequences bypass that sanitizer;
- Session cost is computed entirely locally without an extra API-key request; the persisted ledger contains only model aliases and four token counters, never session content.

## FAQ

**Nothing changed?** Make sure you ran `/reload-tui` or restarted; check `echo '{}' | node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs` prints a line.

**When does the speed slot show `⚡ -- t/s` and `gen --s`?** The speed slot is decided in two halves around ` · `: the TPS half keeps a muted `⚡ -- t/s` placeholder whenever no TPS reading exists, so the `gen` timer or compaction timer after the first prompt never displaces it; the half after `·` shows `gen` (live/settled), `compacting` or `compacted` timers, then `TTFT` when no timer applies, and a muted `gen --s` placeholder when neither timer nor TTFT is available. A fresh session therefore starts as muted `⚡ -- t/s · gen --s │ Cache --%`, moves to `⚡ -- t/s · gen 3s │ Cache --%` after the first prompt while TPS is still missing, and becomes `⚡ 47 t/s · gen 5s` once TPS arrives (text length still varies naturally with the reading, with no space padding). Warmup with fewer than 3 samples and a fresh window after a model change render a muted provisional TPS reading; normal brightness resumes at 3 valid samples. Once a task settles, the last window-weighted rate and the `gen`/`compacted` durations stay in their normal brightness until the next live reading replaces them — they never fade to gray from idling.

**Cache display and color rules?** The `Cache` slot always occupies 9 characters right after the speed slot and before quota — it never inserts, disappears, or changes width. Before any valid `step.end` sample it shows a muted `Cache --%` placeholder; afterwards it shows the token-weighted `Cache N%` over the newest five main-agent model `step.end` rows (the first valid step is enough; one-digit percentages pad a leading space such as `Cache  5%`, two-digit ones render as `Cache 90%`, capped at `99%`). Color has two tiers measured from the newest sample's timestamp: normal bright color under 30 minutes, muted gray from 30 minutes onward. A new prompt alone does not brighten it; the next completed `step.end` restores the bright color, restarts the 30-minute clock, and folds itself into the five-request ratio. After upgrades, a bounded restoration (at most 1 MiB of the wire tail) rebuilds the recent window once.

**No quota segment?** First check whether the active model comes from a third-party provider (models added via `/provider` never show quota — the API covers the managed subscription only) and whether its model config resolves explicitly to `managed:kimi-code`; an unknown provider fails closed. For managed models, the section is omitted until a valid cache exists. The 0.43.1 response serves ratios under `usages`: the weekly `7d` limit has been retired for Kimi subscriptions, so quota always shows `5h` and `mo` together (falling back to `7d` only when no monthly window is reported). Normal layout uses bars and compact layout retains the selected windows without bars; the monthly kimi/code split is omitted. `mo` shows a one-decimal percentage plus a muted-gray pace delta (e.g. `mo 37.0% (-2.5%)`), and both `5h` and `mo` bar colors grade by estimated time of early exhaustion (minutes for `5h`, days for `mo`) — full rules in [Quota windows and bar colors](#quota-windows-and-bar-colors). Stale windows dim as a whole. Upgrading invalidates old quota caches; the next successful refresh restores the display. Run `node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-quota` (silent) and check `~/.kimi-code-hud/quota.json`.

**No provider balance or usage windows?** The HUD selects an adapter by the **official host of the provider's `base_url`**, not by the provider name: check the [support matrix](#provider-balance--usage) first, then confirm the credential — an `api_key`, or — on Kimi Code 2.0.1+ — an `api_key_env` naming a non-empty environment variable (mutually exclusive; the HUD re-reads the variable by name on every resolution and never stores or logs its value; an unset or empty variable stays hidden by design, with no fallback to another credential). Nothing renders before the first detached refresh lands; a 401/403 clears the old cache and hides, while transport failures back off. A balance and the local `Session Cost ≈` are independent: once the complete usage ledger is ready, cost can appear alone with a known currency even when the balance is unavailable. Run `node ~/.kimi-code/plugins/managed/kimi-code-hud/bin/kimi-hud.mjs --refresh-provider-usage <provider name>` silently and then inspect `~/.kimi-code-hud/provider-usage/`.

**No DeepSeek / OpenAI / Anthropic Session Cost?** The active model must use the corresponding official direct service and a model ID in the built-in price table. No partial number is shown before all wires catch up; if the same session contains nonzero usage from another provider or an unresolved model, the whole estimate hides. This is a local estimate for the current session, not an API balance and not a ChatGPT / Claude subscription allowance.

**Where did the Context segment go?** The plugin no longer draws its own Context segment — read the host-drawn line 2 (`context: N% (tokens/max)`), which can never be taken over by a plugin.

## Development

```bash
npm test        # node --test
```

## License

Released under the [MIT License](LICENSE). © 2026 FinbackYu
