# Phase D Referee Endgame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add deterministic referee, pinfall, submission, rope-break, time-limit draw, count-out placeholder, and match-result systems.

**Architecture:** Rules/endgame logic lives in a new `src/Rules` layer, separate from combat and presentation. `MatchState` exposes match lifecycle/result fields and delegates pin/submission/time-limit/count-out decisions to `RefereeService`. Node mirrors referee math in `tools/validation/referee_harness.mjs` because Godot is not on shell PATH.

**Tech Stack:** Godot 4.7 GDScript, JSON rules data, Node `node:test`.

---

## File Map

- Create `tests/referee_core.test.mjs`: deterministic Phase D referee/endgame tests.
- Create `tools/validation/referee_harness.mjs`: Node mirror of referee systems.
- Create `src/Rules/MatchResult.gd`: result object/dictionary construction.
- Create `src/Rules/MatchEndResolver.gd`: single-shot match end and draw handling.
- Create `src/Rules/RopeBreakResolver.gd`: pin/submission rope break decisions.
- Create `src/Rules/PinfallResolver.gd`: pin eligibility, count, kick-out, near fall, finish.
- Create `src/Rules/SubmissionResolver.gd`: submission eligibility, pressure, escape, tap, rope break.
- Create `src/Rules/CountOutResolver.gd`: inactive placeholder architecture.
- Create `src/Rules/RefereeService.gd`: facade API and debug output.
- Modify `src/Core/MatchState.gd`: lifecycle fields, active pin/submission, result, no-op after end.
- Modify `src/Combat/StrikeResolver.gd`, `src/Combat/GrappleResolver.gd`, `src/Combat/MoveResolver.gd`: reject/no-op after match end.
- Modify `src/Presentation/Bootstrap.gd`: display referee debug and result.
- Update docs: `README.md`, `DEVELOPMENT.md`, `DATA_SCHEMA.md`, `BALANCING.md`, `TESTING.md`.

## Tasks

- [ ] Write failing tests for pin eligibility/count/escape/near-fall/rope-break/finish risk, submissions, time-limit draw, match-end idempotence, post-end rejection, and count-out no-op.
- [ ] Implement `referee_harness.mjs` until the Phase D tests pass.
- [ ] Add Godot `src/Rules` modules matching the tested formulas and state transitions.
- [ ] Extend `MatchState` lifecycle/result/debug state and post-end combat guards.
- [ ] Add a deterministic bootstrap referee demo without presentation coupling.
- [ ] Update docs with formulas, match result schema, placeholders, and test commands.
- [ ] Run `npm.cmd test`, `npm.cmd run validate:data`, and `npm.cmd run sim:batch`.
