import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getMetrics, processWireChunk } from '../src/metrics.mjs';
import { renderHud } from '../src/render.mjs';
import { applySessionUsageRow } from '../src/session-usage.mjs';
import { makeMetricsState, makeSession } from './.helpers.mjs';

/**
 * Neutral-row-class regressions. Upstream keeps adding wire record classes
 * and fields (persisted staleGuard rows, llm.request projection values,
 * token_counting rows, terminal error/interrupted step.end, the required
 * top-level agentId of MoonshotAI/kimi-code#3103). None of them may change
 * any HUD projection, so each scenario below proves its rows are ignored by
 * folding a fixture and its stripped baseline through the same pipeline and
 * comparing metrics, persisted state and rendered lines.
 *
 * Every scenario adds exactly one axis on top of the shared reference wire
 * fixture `wire-events.jsonl`, so each baseline differs from its fixture on
 * that axis alone.
 */

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const NOW = 1785456060000;
const REFERENCE = fs.readFileSync(path.join(FIXTURES, 'wire-events.jsonl'), 'utf8');
const SENSITIVE_PATTERN =
  /\/Users\/\S+|\/home\/\S+|[A-Z]:\\Users\\\S+|access_token|authorization|bearer\s+\S+|cookie\s*[:=]/i;

/** Run one fixture text through the full getMetrics pipeline. */
function makeSessionMetrics(wireText, now = NOW) {
  const { sessionsRoot, stateDir, id, sessionDir } = makeSession({
    tmpPrefix: 'kimi-hud-row-class-',
    wd: 'workspace-redacted',
    stateDir: true,
  });
  fs.writeFileSync(path.join(sessionDir, 'agents', 'main', 'wire.jsonl'), wireText);
  const metrics = getMetrics(id, { sessionsRoot, stateDir, now });
  const state = JSON.parse(fs.readFileSync(path.join(stateDir, `metrics-${id}.json`), 'utf8'));
  return { metrics, state };
}

/**
 * Drop the per-file read cursors so two independently created sessions can
 * be compared field by field: offsets, inode-based fileIds and tail
 * checksums legitimately differ between the fixture and its baseline copy.
 */
function stripCursors(state) {
  const clone = structuredClone(state);
  delete clone.sessionDir;
  for (const bucket of Object.values(clone.agents || {})) {
    delete bucket.fileId;
    delete bucket.offset;
    delete bucket.tailDigest;
  }
  for (const agentUsage of Object.values(clone.sessionUsage?.agents || {})) {
    delete agentUsage.reader?.fileId;
    delete agentUsage.reader?.offset;
    delete agentUsage.reader?.tailDigest;
  }
  return clone;
}

const freshState = () => makeMetricsState();

const SCENARIOS = [
  {
    label: 'staleGuard rows',
    fixture: 'wire-events-stale-guard.jsonl',
    fixtureTitle:
      'fixture interleaves staleGuard.recorded and staleGuard.cleared into a normal session',
    fold: 'noop',
    foldTitle: 'processWireChunk folds staleGuard rows without touching the state',
    baselineTitle: 'persisted staleGuard rows leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && /"type":"staleGuard\./.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"staleGuard\./.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      // Both 0.38.0 staleGuard rows appear, and recorded carries the persisted
      // path/mtimeMs payload from upstream staleGuardOps.ts.
      assert.ok(wireText.includes('"type":"staleGuard.recorded"'));
      assert.ok(wireText.includes('"type":"staleGuard.cleared"'));
      for (const line of this.rowsUnder(wireText)) {
        const row = JSON.parse(line);
        if (row.type === 'staleGuard.recorded') {
          assert.equal(typeof row.path, 'string');
          assert.ok(Number.isFinite(row.mtimeMs));
        }
      }
      // Fixture rows are sanitized: no real user paths or credentials.
      assert.doesNotMatch(wireText, /\/Users\/|\/home\/|[A-Z]:\\/);
      assert.equal(baselineText, REFERENCE);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
      assert.deepEqual(metrics.cache, { hitRate: 0.6, readTokens: 900, inputTokens: 1500, stale: false });
    },
  },
  {
    label: 'strict-media projection',
    fixture: 'wire-events-llm-request-projection.jsonl',
    fixtureTitle: 'fixture samples both new strict-media projection values on llm.request rows',
    fold: 'equivalence',
    foldRows: 'under',
    foldTitle: 'processWireChunk folds llm.request rows identically with and without projection',
    baselineTitle: 'strict-media projection leaves metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && line.includes('"llm.request"'));
    },
    baseline(wireText) {
      return wireText.replace(/,"projection":"strict-media-(?:degraded|stripped)"/g, '');
    },
    fixtureChecks(wireText, baselineText) {
      assert.ok(wireText.includes('"projection":"strict-media-degraded"'));
      assert.ok(wireText.includes('"projection":"strict-media-stripped"'));
      // Stripping the projection field must reproduce the reference wire
      // fixture byte-identically, so the comparison differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    // 2.10.2 removes all four token_counting Ops from the persisted manifest.
    // Keep this legacy input as the no-op counterexample for older journals;
    // its stripped baseline is the current semantic wire shape, so a duplicate
    // fixture without those rows would add no released-schema coverage.
    label: 'legacy token_counting rows (removed from the 2.10.2 manifest)',
    fixture: 'wire-events-token-counting.jsonl',
    fixtureTitle: 'legacy token_counting rows stay no-op input after their 2.10.2 manifest removal',
    fold: 'noop',
    foldTitle: 'processWireChunk folds token_counting rows without touching the state',
    baselineTitle:
      'persisted token_counting rows leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && /"type":"token_counting\./.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"token_counting\./.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      for (const type of ['measured', 'truncated', 'rebased']) {
        assert.ok(wireText.includes(`"type":"token_counting.${type}"`));
      }
      // The non-token-counting rows must stay byte-identical to the reference
      // wire fixture, so the ignore baseline differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
      assert.deepEqual(metrics.cache, { hitRate: 0.6, readTokens: 900, inputTokens: 1500, stale: false });
    },
    renderChecks(rendered) {
      // The rows must not leak into badge state either: no [swarm] badge.
      assert.ok(rendered.every((line) => !line.includes('[swarm]')));
    },
  },
  {
    label: 'terminal step.end rows',
    fixture: 'wire-events-step-end-terminal.jsonl',
    fixtureTitle: 'fixture adds exactly one error and one interrupted step.end to the reference wire',
    baselineTitle:
      'terminal step.end rows leave metrics, state and render identical to the reference sequence',
    /**
     * The fixture's error/interrupted step.end rows only: the rows under test.
     * Upstream PR #3095 (MoonshotAI/kimi-code) makes failed or interrupted steps
     * append a step.end with finishReason 'error' | 'interrupted'. Its catch
     * branch carries no usage or timing fields at all; the fixture deliberately
     * gives the rows complete-but-zero usage fields, so the regression locks the
     * stronger guarantee: even when such a row does carry usage, no HUD
     * projection may change (a non-zero step.end usage would legitimately feed
     * the TPS and cache counters, so zero is the only shape that keeps the
     * ignore baseline comparison on exactly one axis).
     */
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && /"finishReason":"(?:error|interrupted)"/.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => !/"finishReason":"(?:error|interrupted)"/.test(line))
        .join('\n');
    },
    fixtureChecks(wireText, baselineText) {
      const terminal = this.rowsUnder(wireText);
      assert.equal(terminal.length, 2);
      assert.ok(terminal.some((line) => line.includes('"finishReason":"error"')));
      assert.ok(terminal.some((line) => line.includes('"finishReason":"interrupted"')));
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      assert.doesNotMatch(wireText, /"input"\s*:/);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Regression fixture for the upstream wire manifest's `agentId` field
     * (MoonshotAI/kimi-code#3103): every durable payload now carries a required
     * top-level `agentId: string`. The HUD must keep folding rows identically —
     * unknown fields are ignored and none of the reducers may key off agentId.
     * The fixture is the reference wire fixture plus the remaining consumed
     * record classes, each row stamped with the field exactly where the manifest
     * places it (right after `_name`/type, before `time`).
     */
    label: 'top-level agentId',
    fixture: 'wire-events-agent-id.jsonl',
    fixtureTitle:
      'fixture stamps every row with a top-level agentId and covers all consumed record classes',
    fold: 'equivalence',
    foldRows: 'all',
    foldTitle: 'processWireChunk folds every row identically with and without agentId',
    baselineTitle: 'top-level agentId leaves metrics, state and render identical to baseline',
    agentIdField: ',"agentId":"redacted"',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line);
    },
    baseline(wireText) {
      return wireText.split(this.agentIdField).join('');
    },
    fixtureChecks(wireText, baselineText) {
      // Every row carries the top-level agentId right after its type, mirroring
      // the manifest payload order (_name, agentId, …, time).
      for (const line of this.rowsUnder(wireText)) {
        assert.match(line, /"type":"[a-z_.]+","agentId":"redacted"/);
      }

      // Stripping agentId must reproduce the reference wire fixture exactly,
      // with the extra record classes appended, so the comparison in the other
      // tests differs on exactly one axis.
      assert.ok(baselineText.startsWith(REFERENCE));

      // All record classes the HUD reducers consume (Issue #17 scope).
      const rowTypes = new Set(baselineText.split('\n').filter(Boolean).map((line) => JSON.parse(line).type));
      assert.deepEqual(
        [...rowTypes].sort(),
        [
          'config.update',
          'context.append_loop_event',
          'full_compaction.begin',
          'full_compaction.cancel',
          'full_compaction.complete',
          'goal.clear',
          'goal.create',
          'goal.update',
          'llm.request',
          'swarm_mode.enter',
          'swarm_mode.exit',
          'task.started',
          'task.terminated',
          'turn.cancel',
          'turn.ended',
          'turn.prompt',
        ],
      );
    },
    baselineReadings(metrics) {
      // The baseline itself still yields the full live readings — including the
      // appended record classes — so the comparison covers a session where every
      // reducer contributed.
      assert.equal(metrics.tps, 30);
      assert.deepEqual(metrics.cache, { hitRate: 0.6, readTokens: 900, inputTokens: 1500, stale: false });
      assert.equal(metrics.modelAlias, 'kimi-code/k3');
      assert.equal(metrics.thinkingLevel, 'high');
      assert.equal(metrics.compactionMs, 400);
      assert.deepEqual(metrics.tasks, { bash: 1, agents: 0 });
    },
  },
  {
    /**
     * Regression fixture for upstream PR #3737 (MoonshotAI/kimi-code, merge
     * 7d7e8de, unreleased at prep time): undo becomes a branch switch that
     * appends three records — the new `agent.switched` edge, the legacy
     * `context.undo` (persisted since 0.41.0, never consumed by the HUD), and
     * `context.undone`, which only becomes a persisted wire row with this PR.
     * The physical on-disk schema is unchanged, and the HUD's raw sequential
     * fold must ignore the whole triple. The raw-journal versus active-chain information boundary is tracked
     * as KI-18; neutrality alone does not prove live undo parity.
     */
    label: 'undo switch triple',
    fixture: 'wire-events-undo-switch.jsonl',
    fixtureTitle:
      'fixture appends the agent.switched / context.undo / context.undone triple to the reference wire',
    fold: 'noop',
    foldTitle: 'processWireChunk folds the undo switch triple without touching the state',
    baselineTitle: 'undo switch records leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && /"type":"(?:agent\.switched|context\.undo|context\.undone)"/.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"(?:agent\.switched|context\.undo|context\.undone)"/.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const rows = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(
        rows.map((row) => row.type),
        ['agent.switched', 'context.undo', 'context.undone'],
      );
      const referenceLines = REFERENCE.split('\n').filter((line) => line).length;
      // The triple lands contiguously right after the reference wire; wire
      // line numbers are 1-based and derived from the reference length here,
      // never hardcoded.
      assert.equal(wireText.split('\n').filter((line) => line).length, referenceLines + 3);
      const [switched, undo, undone] = rows;
      assert.equal(switched.branch, 'b1');
      assert.equal(switched.reason, 'undo');
      assert.equal(switched.base.branch, 'main');
      assert.ok(Number.isInteger(switched.base.line));
      // base.line references a real physical line of the pre-undo history.
      assert.ok(switched.base.line >= 1 && switched.base.line <= referenceLines);
      assert.ok(Number.isInteger(switched.turns));
      // legacyUndoLine must point at the context.undo row's physical line.
      assert.equal(switched.legacyUndoLine, referenceLines + 2);
      assert.equal(undo.count, switched.turns);
      assert.equal(undone.turns, switched.turns);
      // Stripping the triple must reproduce the reference wire fixture
      // byte-identically, so the comparison differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      for (const row of rows) {
        assert.ok(row.time >= 1785456000000 && row.time <= 1785456060000);
      }
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Regression fixture for the remaining record classes of upstream PR
     * #3737 outside the wire manifest's Event2 list: the `agent.turn.started`
     * / `agent.turn.ended` / `agent.message.appended` projections and one
     * `human.*` mirror record (isHumanRecordType also claims the whole
     * `human.` prefix). All of them must fold as no-ops and leave no badge
     * state behind.
     */
    label: 'human mirror records',
    fixture: 'wire-events-turn-records.jsonl',
    fixtureTitle:
      'fixture appends agent turn/message projections and a human.* mirror to the reference wire',
    fold: 'noop',
    foldTitle: 'processWireChunk folds human mirror records without touching the state',
    baselineTitle: 'human mirror records leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && /"type":"(?:agent\.turn\.started|agent\.turn\.ended|agent\.message\.appended|human\.)/.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter(
          (line) =>
            line &&
            !/"type":"(?:agent\.turn\.started|agent\.turn\.ended|agent\.message\.appended|human\.)/.test(line),
        )
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      assert.deepEqual(
        this.rowsUnder(wireText).map((line) => JSON.parse(line).type),
        [
          'agent.turn.started',
          'agent.turn.ended',
          'agent.message.appended',
          'human.agent.turn.started',
        ],
      );
      const referenceLines = REFERENCE.split('\n').filter((line) => line).length;
      assert.equal(wireText.split('\n').filter((line) => line).length, referenceLines + 4);
      // Stripping the mirror rows must reproduce the reference wire fixture
      // byte-identically, so the comparison differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      for (const line of this.rowsUnder(wireText)) {
        const row = JSON.parse(line);
        assert.ok(row.time >= 1785456000000 && row.time <= 1785456060000);
      }
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
    renderChecks(rendered) {
      // The mirror rows must not leak into badge state either: no goal badge.
      assert.ok(rendered.every((line) => !line.includes('[goal')));
    },
  },
  {
    /**
     * Upstream 2.0.0 (#3778) added the observable Event2 mirror
     * `subagent.cancelled` (mirrorAgentRun `SubagentCancelled`); upstream PR
     * #3970 promotes all five subagent.*
     * mirror records — spawned / started / completed / failed / cancelled —
     * to durable, manifest-registered records (59 → 64 entries), so they now
     * survive session resume. The PR first shipped in the 2.1.0 release tag
     * (peeled `52437299ff78`); the count held at the 2.2.0 baseline (peeled
     * `472192c34c`) and reached 65 at the 2.3.1 baseline (peeled
     * `684bae9ea6`) with `changeNotifier.snapshot` (see that scenario). Like
     * every non-reduced record class they must
     * fold as no-ops: the HUD has no subagent-lifecycle projection, and the
     * usage block `subagent.completed` now carries durably must never enter
     * the session usage ledger (only `usage.record` feeds it).
     */
    label: 'subagent lifecycle records',
    fixture: 'wire-events-subagent-cancelled.jsonl',
    fixtureTitle:
      'fixture appends the five durable subagent.* record classes to the reference wire',
    fold: 'noop',
    foldTitle: 'processWireChunk folds durable subagent.* records without touching the state',
    baselineTitle:
      'durable subagent.* records leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && /"type":"subagent\./.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"subagent\./.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      assert.deepEqual(
        this.rowsUnder(wireText).map((line) => JSON.parse(line).type),
        [
          'subagent.spawned',
          'subagent.started',
          'subagent.completed',
          'subagent.spawned',
          'subagent.failed',
          'subagent.spawned',
          'subagent.cancelled',
          'subagent.spawned',
          'subagent.cancelled',
        ],
      );
      const referenceLines = REFERENCE.split('\n').filter((line) => line).length;
      assert.equal(wireText.split('\n').filter((line) => line).length, referenceLines + 9);
      // Stripping the subagent rows must reproduce the reference wire fixture
      // byte-identically, so the comparison differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      for (const line of this.rowsUnder(wireText)) {
        const row = JSON.parse(line);
        assert.equal(typeof row.subagentId, 'string');
        assert.ok(row.time >= 1785456000000 && row.time <= 1785456060000);
      }
      // The spawned/completed/failed payload shapes mirror the PR #3970
      // manifest entries: optional linkages on spawned, the four-counter
      // usage block plus contextTokens on completed, error on failed.
      const rows = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      const spawned = rows.find((row) => row.type === 'subagent.spawned');
      assert.equal(spawned.runInBackground, false);
      assert.equal(typeof spawned.parentToolCallId, 'string');
      assert.equal(typeof spawned.model, 'string');
      const completed = rows.find((row) => row.type === 'subagent.completed');
      assert.equal(typeof completed.resultSummary, 'string');
      assert.ok(Number.isFinite(completed.usage?.inputOther));
      assert.ok(Number.isFinite(completed.contextTokens));
      assert.equal(typeof rows.find((row) => row.type === 'subagent.failed').error, 'string');
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Kimi Code 2.3.1 grows the Event2 persisted manifest 64 → 65 with
     * `changeNotifier.snapshot` (peeled `684bae9ea6`): `agentId`,
     * `agentsMdHash`, `agentsMdFiles`, `skillsHash`, `subagentNames` and an
     * optional `modelPool`, declared as the `changeNotifier.snapshot` blob
     * state that `context.*` rows also write into. The HUD has no change
     * notifier projection, so the record must fold as a no-op and must not
     * reach metrics, persisted state or the rendered line.
     */
    label: 'changeNotifier.snapshot records',
    fixture: 'wire-events-change-notifier-snapshot.jsonl',
    fixtureTitle:
      'fixture interleaves both changeNotifier.snapshot shapes into a normal session',
    fold: 'noop',
    foldTitle: 'processWireChunk folds changeNotifier.snapshot rows without touching the state',
    baselineTitle:
      'changeNotifier.snapshot rows leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && line.includes('"changeNotifier.snapshot"'));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !line.includes('"changeNotifier.snapshot"'))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const rows = this.rowsUnder(wireText).map((line) => JSON.parse(line).type);
      assert.deepEqual(rows, ['changeNotifier.snapshot', 'changeNotifier.snapshot']);
      // Stripping the two rows must reproduce the reference wire fixture
      // byte-identically, so the comparison differs on exactly one axis.
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      // Populated form: file map keys are workspace-relative names, never
      // absolute paths, and the model pool maps subagent names to aliases.
      assert.deepEqual(parsed[0].agentsMdFiles, { 'AGENTS.md': parsed[0].agentsMdHash });
      assert.deepEqual(parsed[0].subagentNames, ['reviewer']);
      assert.deepEqual(parsed[0].modelPool, { reviewer: 'kimi-code/k3' });
      // Nullable form: every content-bearing field can be null.
      assert.equal(parsed[1].agentsMdHash, null);
      assert.equal(parsed[1].skillsHash, null);
      assert.equal(parsed[1].subagentNames, null);
      assert.equal(parsed[1].modelPool, undefined);
      for (const row of parsed) assert.equal(row.agentId, 'main');
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Kimi Code 2.4.0 grows the Event2 persisted manifest 65 → 67 with
     * mcp.server_failed and mcp.server_failure_resolved. Server names,
     * transports, errors and resolutions are host diagnostics, not HUD facts.
     */
    label: 'MCP failure records',
    fixture: 'wire-events-mcp-failures.jsonl',
    fixtureTitle: 'fixture interleaves MCP failure and recovery records into a normal session',
    fold: 'noop',
    foldTitle: 'processWireChunk folds MCP failure records without touching the state',
    baselineTitle: 'MCP failure records leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && /"type":"mcp\.server_/.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"mcp\.server_/.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(parsed.map((row) => row.type), [
        'mcp.server_failed',
        'mcp.server_failure_resolved',
        'mcp.server_failed',
      ]);
      assert.equal(parsed[0].transport, 'stdio');
      assert.equal(parsed[0].error, 'synthetic connection failure');
      assert.equal(parsed[1].resolution, 'recovered');
      assert.equal(parsed[2].transport, 'http');
      assert.equal(parsed[2].error, undefined);
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Kimi Code 2.5.3 renames runtime.set_binding to environment.set_binding
     * and adds the two durable tool_select records. Their cwd, descriptions and
     * tool schemas are host data, not HUD projections.
     */
    label: 'environment and tool-select records',
    fixture: 'wire-events-2.5.3.jsonl',
    fixtureTitle: 'fixture interleaves environment and tool-select records into a normal session',
    fold: 'noop',
    foldTitle: 'processWireChunk folds environment and tool-select records without touching the state',
    baselineTitle: 'environment and tool-select records leave metrics, state and render identical to baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter(
        (line) => line && /"type":"(?:environment\.set_binding|tool_select\.)/.test(line),
      );
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"(?:environment\.set_binding|tool_select\.)/.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(parsed.map((row) => row.type), [
        'environment.set_binding',
        'tool_select.initialized',
        'tool_select.tools_changed',
      ]);
      assert.equal(parsed[0].cwd, '/remote/example');
      assert.equal(parsed[1].tools[0].description, 'MUST_NOT_RENDER_TOOL_DESCRIPTION');
      assert.equal(
        parsed[1].tools[0].parameters.properties.query.default,
        'MUST_NOT_RENDER_TOOL_SCHEMA',
      );
      assert.equal(parsed[2].added[0].description, 'MUST_NOT_RENDER_CHANGED_TOOL');
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
    renderChecks(rendered) {
      for (const line of rendered) {
        assert.doesNotMatch(line, /MUST_NOT_RENDER|example-remote|remote\/example/);
      }
    },
  },
  {
    /**
     * Kimi Code 2.6.1 persists 67 manifest types and adds an explicit prompt
     * trigger. Removed record classes and metadata remain no-ops; notify and
     * continue prompts with a user origin must match their legacy non-user
     * equivalents instead of re-anchoring the generation clock.
     */
    label: '2.6.1 manifest and prompt triggers',
    fixture: 'wire-events-2.6.1.jsonl',
    fixtureTitle: 'fixture covers the 2.6.1 manifest delta, journal metadata and prompt triggers',
    fold: 'equivalence',
    foldRows: 'all',
    foldTitle: 'processWireChunk folds 2.6.1 rows like their legacy semantic equivalents',
    baselineTitle: '2.6.1 records and prompt triggers preserve metrics, state and render parity',
    rowsUnder(wireText) {
      return wireText.split('\n').filter(
        (line) => line && /"type":"(?:metadata|task\.waitDelivered|turn\.step\.(?:interrupted|retrying)|interruptionReminder\.requested)"|"trigger":/.test(line),
      );
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"(?:metadata|task\.waitDelivered|turn\.step\.(?:interrupted|retrying)|interruptionReminder\.requested)"/.test(line))
        .map((line) => line
          .replace(',"trigger":"normal"', '')
          .replace('"origin":{"kind":"user"},"trigger":"notify"', '"origin":{"kind":"task"}')
          .replace('"origin":{"kind":"user"},"trigger":"continue"', '"origin":{"kind":"system_trigger"}'))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(parsed.map((row) => row.type), [
        'metadata',
        'turn.prompt',
        'task.waitDelivered',
        'turn.step.interrupted',
        'turn.step.retrying',
        'interruptionReminder.requested',
        'turn.prompt',
        'turn.prompt',
      ]);
      assert.deepEqual(parsed.filter((row) => row.type === 'turn.prompt').map((row) => row.trigger), [
        'normal', 'notify', 'continue',
      ]);
      assert.equal(parsed[0].min_protocol_version, '1.5');
      assert.equal(parsed[5].ownerPromptId, 'prompt-example');
      assert.ok(baselineText.startsWith(REFERENCE));
      assert.doesNotMatch(baselineText, /"trigger":|interruptionReminder\.requested|task\.waitDelivered|turn\.step\./);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
      assert.equal(metrics.turnStartedAt, null);
      assert.equal(metrics.genSettledMs, 11_000);
    },
  },
  {
    label: 'prompt prediction requests and usage',
    fixture: 'wire-events-prompt-prediction.jsonl',
    fixtureTitle: 'fixture places a prediction request and prediction usage after a completed turn',
    fold: 'equivalence',
    foldRows: 'all',
    foldTitle: 'processWireChunk ignores prediction activity and metadata but retains its usage',
    baselineTitle: 'prediction rows leave activity, model, cost ledger, state and render at baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter(
        (line) => line && /"type":"turn\.ended"|"kind":"prediction"|"usageScope":"prediction"/.test(line),
      );
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"llm\.request","kind":"prediction"/.test(line))
        .map((line) => line.replace('"usageScope":"prediction"', '"usageScope":"turn"'))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(parsed.map((row) => row.type), ['turn.ended', 'llm.request', 'usage.record']);
      assert.equal(parsed[1].kind, 'prediction');
      assert.equal(parsed[2].usageScope, 'prediction');
      assert.ok(baselineText.startsWith(REFERENCE));
      assert.ok(baselineText.includes('"type":"turn.ended"'));
      assert.ok(baselineText.includes('"usageScope":"turn"'));
      assert.doesNotMatch(baselineText, /prediction/);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
  },
  {
    /**
     * Since Kimi Code 2.3.2, replay ignores legacy tool-triggered swarm enters
     * while retaining the record shape for old journals. The HUD must make the
     * same distinction so an unfinished historical run cannot revive [swarm].
     */
    label: 'legacy tool-triggered swarm',
    fixture: 'wire-events-legacy-tool-swarm.jsonl',
    fixtureTitle: 'fixture appends a legacy tool-triggered swarm enter to the reference wire',
    fold: 'noop',
    foldTitle: 'processWireChunk folds a tool-triggered swarm enter without touching the state',
    baselineTitle: 'a legacy tool-triggered swarm enter leaves metrics, state and render at baseline',
    rowsUnder(wireText) {
      return wireText.split('\n').filter((line) => line && /"trigger":"tool"/.test(line));
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"trigger":"tool"/.test(line))
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const parsed = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.equal(parsed.length, 1);
      assert.equal(parsed[0].type, 'swarm_mode.enter');
      assert.equal(parsed[0].agentId, 'main');
      assert.equal(baselineText, REFERENCE);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
    renderChecks(rendered) {
      assert.ok(rendered.every((line) => !line.includes('[swarm]')));
    },
  },
  {
    label: '2.9.0 tool settlement and turn attribution',
    fixture: 'wire-events-2.9.0.jsonl',
    fixtureTitle: 'fixture covers the 2.9.0 manifest delta and additive turn/compaction fields',
    fold: 'equivalence',
    foldRows: 'all',
    foldTitle: 'processWireChunk ignores 2.9.0 tool content and additive attribution fields',
    baselineTitle: '2.9.0 additions preserve metrics, persisted state and render parity',
    rowsUnder(wireText) {
      return wireText.split('\n').filter(
        (line) => line && /"type":"(?:tools\.settled|environment\.set_binding|full_compaction\.cancel|turn\.ended)"/.test(line),
      );
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter((line) => line && !/"type":"tools\.settled"/.test(line))
        .map((line) => {
          if (!line) return line;
          const row = JSON.parse(line);
          if (row.type === 'environment.set_binding') {
            const { originCwd, pendingBaseline, ...rest } = row;
            return JSON.stringify(rest);
          }
          if (row.type === 'full_compaction.cancel') {
            const { error, ...rest } = row;
            return JSON.stringify(rest);
          }
          if (row.type === 'turn.ended') {
            const { replyModel, modelSteps, continuation, ...rest } = row;
            return JSON.stringify(rest);
          }
          return line;
        })
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const rows = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(rows.map((row) => row.type), [
        'tools.settled',
        'environment.set_binding',
        'full_compaction.cancel',
        'turn.ended',
      ]);
      assert.equal(rows[0].tools[0].description, 'MUST_NOT_RENDER_290_TOOL');
      assert.equal(rows[1].originCwd, '/workspace/origin-example');
      assert.equal(rows[2].error.message, 'MUST_NOT_RENDER_290_COMPACTION');
      assert.equal(rows[3].continuation, 'background');
      assert.equal(rows[3].modelSteps[0].role, 'step');
      assert.ok(baselineText.startsWith(REFERENCE));
      assert.doesNotMatch(baselineText, /tools\.settled|originCwd|pendingBaseline|replyModel|modelSteps|continuation|"error"/);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
    },
    renderChecks(rendered) {
      assert.doesNotMatch(rendered.join('\n'), /MUST_NOT_RENDER_290_/);
    },
  },
  {
    /**
     * Kimi Code 2.11.0 grows the persisted manifest 64 → 66 with the opt-in
     * experimental auto_review records, makes prompt.steered.activePromptId
     * optional, and adds turn.ended.promptIds plus error text on blocked
     * turn endings (journal skips turn.prompt before a turn starts stepping).
     * The HUD has no auto-review or steer projection; promptIds and the block
     * error text must stay out of every projection while turn.ended itself
     * still settles the main turn clock in both fixture and baseline.
     */
    label: '2.11.0 auto-review and additive prompt/turn fields',
    fixture: 'wire-events-2.11.0.jsonl',
    fixtureTitle: 'fixture covers the 2.11.0 manifest delta and additive steer/turn fields',
    fold: 'equivalence',
    foldRows: 'all',
    foldTitle: 'processWireChunk ignores 2.11.0 review/steer payloads and turn promptIds',
    baselineTitle: '2.11.0 additions preserve metrics, persisted state and render parity',
    rowsUnder(wireText) {
      return wireText.split('\n').filter(
        (line) => line && /"type":"(?:auto_review\.[^"]+|prompt\.steered|turn\.ended)"/.test(line),
      );
    },
    baseline(wireText) {
      return wireText
        .split('\n')
        .filter(
          (line) => line && !/"type":"(?:auto_review\.[^"]+|prompt\.steered)"/.test(line),
        )
        .map((line) => {
          const row = JSON.parse(line);
          if (row.type === 'turn.ended') {
            const { error, promptIds, ...rest } = row;
            return JSON.stringify(rest);
          }
          return line;
        })
        .join('\n') + '\n';
    },
    fixtureChecks(wireText, baselineText) {
      const rows = this.rowsUnder(wireText).map((line) => JSON.parse(line));
      assert.deepEqual(rows.map((row) => row.type), [
        'auto_review.ancestry_recorded',
        'auto_review.decision',
        'prompt.steered',
        'turn.ended',
      ]);
      assert.equal(rows[1].decision, 'deny');
      assert.equal(rows[1].reason, 'MUST_NOT_RENDER_211_REASON');
      assert.equal(rows[2].activePromptId, undefined);
      assert.equal(rows[3].reason, 'blocked');
      assert.deepEqual(rows[3].promptIds, ['prompt-211']);
      assert.equal(rows[3].error.message, 'MUST_NOT_RENDER_211_BLOCK');
      assert.ok(baselineText.startsWith(REFERENCE));
      assert.doesNotMatch(baselineText, /auto_review|prompt\.steered|promptIds|MUST_NOT_RENDER_211_/);
      assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
      assert.doesNotMatch(wireText, /"input"\s*:/);
    },
    baselineReadings(metrics) {
      assert.equal(metrics.tps, 30);
      assert.equal(metrics.turnStartedAt, null);
    },
    renderChecks(rendered) {
      assert.doesNotMatch(rendered.join('\n'), /MUST_NOT_RENDER_211_/);
    },
  },
];

const readFixture = (scenario) => fs.readFileSync(path.join(FIXTURES, scenario.fixture), 'utf8');

for (const scenario of SCENARIOS) {
  test(scenario.fixtureTitle, () => {
    const wireText = readFixture(scenario);
    scenario.fixtureChecks(wireText, scenario.baseline(wireText));
  });

  if (scenario.fold === 'noop') {
    test(scenario.foldTitle, () => {
      const wireText = readFixture(scenario);
      const state = freshState();
      // Establish the normalized main bucket first, so the before/after
      // comparison is limited to what the rows under test could change.
      processWireChunk(state, '{"type":"other"}\n');
      const before = structuredClone(state);
      const rows = scenario.rowsUnder(wireText).join('\n') + '\n';
      assert.doesNotThrow(() => processWireChunk(state, rows));
      assert.deepEqual(state, before);
    });
  }

  if (scenario.fold === 'equivalence') {
    test(scenario.foldTitle, () => {
      const wireText = readFixture(scenario);
      const textWithRows =
        scenario.foldRows === 'under' ? scenario.rowsUnder(wireText).join('\n') + '\n' : wireText;
      const baselineText = scenario.baseline(wireText);
      const textWithoutRows =
        scenario.foldRows === 'under'
          ? scenario.rowsUnder(baselineText).join('\n') + '\n'
          : baselineText;
      const withRows = freshState();
      const withoutRows = freshState();
      processWireChunk(withRows, textWithRows);
      processWireChunk(withoutRows, textWithoutRows);
      assert.deepEqual(withRows, withoutRows);
    });
  }

  test(scenario.baselineTitle, () => {
    const wireText = readFixture(scenario);
    const withRows = makeSessionMetrics(wireText);
    const withoutRows = makeSessionMetrics(scenario.baseline(wireText));

    // The baseline itself still yields the reference readings, so the
    // comparison covers a live, non-empty session.
    scenario.baselineReadings(withoutRows.metrics);

    assert.deepEqual(withRows.metrics, withoutRows.metrics);
    assert.deepEqual(stripCursors(withRows.state), stripCursors(withoutRows.state));

    const payload = {
      model: 'K3',
      cwd: '/workspace/hud',
      gitBranch: 'main',
      permissionMode: 'manual',
      planMode: false,
      sessionId: 'abc123',
    };
    const base = { payload, quota: null, gitDirty: false, color: false, now: NOW };
    const rendered = renderHud({ ...base, metrics: withRows.metrics });
    assert.deepEqual(renderHud({ ...base, metrics: withoutRows.metrics }), rendered);
    scenario.renderChecks?.(rendered);
  });
}

// --- terminal step.end specifics, beyond the shared baseline comparison ---

const TERMINAL = SCENARIOS.find((scenario) => scenario.label === 'terminal step.end rows');
const terminalWireText = readFixture(TERMINAL);
const terminalRows = (wireText) => TERMINAL.rowsUnder(wireText);
const baselineWithoutTerminal = (wireText) => TERMINAL.baseline(wireText);

test('terminal step.end rows never fold into the session usage ledger', () => {
  const agentUsage = { reader: {}, byModel: {} };
  for (const line of terminalRows(terminalWireText)) {
    assert.equal(applySessionUsageRow(agentUsage, JSON.parse(line)), false);
  }
  assert.deepEqual(agentUsage.byModel, {});
});

// --- durable subagent usage, beyond the shared baseline comparison ---------

const SUBAGENT = SCENARIOS.find((scenario) => scenario.label === 'subagent lifecycle records');
const subagentWireText = readFixture(SUBAGENT);
const subagentRows = (wireText) => SUBAGENT.rowsUnder(wireText);

test('durable subagent.completed usage never folds into the session usage ledger', () => {
  // PR #3970 makes subagent.completed persist a four-counter usage block and
  // contextTokens. The ledger's only key is `usage.record`; the subagent
  // mirror must stay outside it even though the shapes now overlap.
  const agentUsage = { reader: {}, byModel: {} };
  for (const line of subagentRows(subagentWireText)) {
    assert.equal(applySessionUsageRow(agentUsage, JSON.parse(line)), false);
  }
  assert.deepEqual(agentUsage.byModel, {});
});

test('terminal step.end rows do not close a subagent turn; end_turn still does', () => {
  // A subagent's wire never carries turn.ended, so its closing end_turn
  // step.end is the only turn-end marker (metrics-turn). An error or
  // interrupted step.end must leave the bucket untouched.
  const withRows = freshState();
  const withoutRows = freshState();
  processWireChunk(withRows, terminalWireText, 'sub');
  processWireChunk(withoutRows, baselineWithoutTerminal(terminalWireText), 'sub');
  assert.deepEqual(withRows, withoutRows);
  assert.equal(withRows.agents.sub.lastTurnEndAt, null);

  // Positive control: the same terminal rows followed by a real closing
  // end_turn step.end still settle the turn at the end_turn row only.
  const endTurnLine = JSON.stringify({
    type: 'context.append_loop_event',
    event: {
      type: 'step.end',
      turnId: 'redacted',
      usage: { inputOther: 100, output: 40, inputCacheRead: 300, inputCacheCreation: 100 },
      finishReason: 'end_turn',
      llmFirstTokenLatencyMs: 700,
      llmStreamDurationMs: 1000,
    },
    time: 1785456007500,
  });
  const withEndTurn = freshState();
  const withoutEndTurn = freshState();
  processWireChunk(
    withEndTurn,
    terminalRows(terminalWireText).join('\n') + '\n' + endTurnLine + '\n',
    'sub',
  );
  processWireChunk(withoutEndTurn, endTurnLine + '\n', 'sub');
  assert.deepEqual(withEndTurn, withoutEndTurn);
  assert.equal(withEndTurn.agents.sub.lastTurnEndAt, 1785456007500);
});

// --- 2.11.0 additive records and blocked turn endings -------------------------

test('2.11.0 review/steer rows fold as no-ops and blocked turn.ended closes the main turn', () => {
  const scenario = SCENARIOS.find(
    (entry) => entry.label === '2.11.0 auto-review and additive prompt/turn fields',
  );
  const rows = scenario.rowsUnder(readFixture(scenario)).map((line) => JSON.parse(line));
  const noopRows = rows.filter((row) => row.type !== 'turn.ended');

  const state = freshState();
  processWireChunk(state, '{"type":"other"}\n');
  const before = structuredClone(state);
  assert.doesNotThrow(() => processWireChunk(state, noopRows.map((row) => JSON.stringify(row)).join('\n') + '\n'));
  assert.deepEqual(state, before);

  const turnEnd = rows.find((row) => row.type === 'turn.ended');
  processWireChunk(state, JSON.stringify(turnEnd) + '\n');
  assert.equal(state.agents.main.lastTurnEndAt, turnEnd.time);
});

// --- agentId fixture sanitization ---

test('fixture stays sanitized: no paths, credentials or user content', () => {
  const wireText = readFixture(SCENARIOS.find((scenario) => scenario.label === 'top-level agentId'));
  assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
  assert.doesNotMatch(wireText, /"input"\s*:/);
  // Synthetic timestamps only: every row sits on the reference fixture's
  // synthetic axis (1785456000000…1785456060000), never a real-world time.
  for (const line of wireText.split('\n').filter((line) => line)) {
    const time = JSON.parse(line).time;
    assert.ok(Number.isInteger(time));
    assert.ok(time >= 1785456000000 && time <= 1785456060000);
  }
});

// --- released 2.7.0 timing and prediction usage ---

test('2.7.0 fixture preserves the released row shape and real timing samples', () => {
  const wireText = fs.readFileSync(path.join(FIXTURES, 'wire-events-2.7.0.jsonl'), 'utf8');
  const rows = wireText.trimEnd().split('\n').map((line) => JSON.parse(line));
  assert.equal(rows.filter((row) => row.type === 'llm.request').length, 0);
  assert.equal(rows.filter((row) => row.usageScope === 'prediction').length, 2);
  const steps = rows.filter((row) => row.event?.type === 'step.end');
  assert.deepEqual(
    steps.map((row) => [row.event.llmFirstTokenLatencyMs, row.event.llmStreamDurationMs]),
    [[3238, 8313], [1905, 6612], [1986, 6786]],
  );
  assert.deepEqual(steps.map((row) => row.event.usage.output), [416, 388, 394]);
  assert.doesNotMatch(wireText, SENSITIVE_PATTERN);
  assert.doesNotMatch(wireText, /"input"\s*:/);
});

test('2.7.0 timing fields and prediction usage settle without changing the primary model', () => {
  const wireText = fs.readFileSync(path.join(FIXTURES, 'wire-events-2.7.0.jsonl'), 'utf8');
  const weightedTps = (416 + 388 + 394) / ((8313 + 6612 + 6786) / 1000);
  const live = makeSessionMetrics(wireText);
  assert.ok(Math.abs(live.metrics.tps - weightedTps) < 1e-9);
  assert.equal(live.metrics.ttftMs, 1986);

  const settled = makeSessionMetrics(wireText, NOW + 120001);
  assert.equal(settled.metrics.activeAgents, 0);
  assert.ok(Math.abs(settled.metrics.tps - weightedTps) < 1e-9);
  assert.equal(settled.metrics.tpsStale, false);
  assert.equal(settled.metrics.mainActive, false);
  assert.equal(settled.metrics.modelAlias, 'example/primary');
  assert.equal(settled.metrics.thinkingLevel, 'high');
  assert.deepEqual(settled.metrics.modelUsage.byModel['example-model'], {
    inputOther: 32638,
    inputCacheRead: 109312,
    inputCacheCreation: 0,
    output: 1456,
  });
  assert.deepEqual(
    settled.state.agents.main.samples.map((sample) => sample.v),
    [416 / 8.313, 388 / 6.612, 394 / 6.786],
  );
});
