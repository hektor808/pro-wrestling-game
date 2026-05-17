# Phase E Utility AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build deterministic utility AI and CPU-vs-CPU match flow for Ringcraft Legends.

**Architecture:** AI is a separate simulation layer that reads `MatchState`, builds a blackboard, scores high-level actions, chooses moves through a selector, and executes through existing combat/referee services. The Node harness mirrors Godot behavior for shell verification because Godot is not available on PATH.

**Tech Stack:** Godot 4.7 GDScript, Node `node:test`, JSON content packs.

---

### Task 1: Test-First AI Harness Contract

**Files:**
- Create: `tests/ai_core.test.mjs`
- Create: `tools/validation/ai_harness.mjs`

- [ ] **Step 1: Write failing tests**

Create tests that import `createAiMatchState`, `buildBlackboard`, `evaluateActions`, `selectMoveForAction`, `tickAiController`, and `runCpuMatch`, then assert approach, close attack, stamina recovery, pin/submission/finisher utility, debug output, deterministic digest, ring bounds, repetition penalty, and style preference.

- [ ] **Step 2: Verify red**

Run:

```powershell
npm.cmd test -- tests/ai_core.test.mjs
```

Expected: fail with missing `tools/validation/ai_harness.mjs`.

### Task 2: Node AI Mirror

**Files:**
- Create: `tools/validation/ai_harness.mjs`
- Modify: `tools/validation/batch_sim.mjs`

- [ ] **Step 1: Implement AI mirror**

Export deterministic helpers:

```js
export function createAiMatchState(content, options) {}
export function buildBlackboard(state, selfId, opponentId) {}
export function evaluateActions(state, blackboard) {}
export function selectMoveForAction(state, blackboard, actionId) {}
export function tickAiController(state, selfId, opponentId) {}
export function runCpuMatch(content, options) {}
```

- [ ] **Step 2: Run tests**

Run:

```powershell
npm.cmd test -- tests/ai_core.test.mjs
```

Expected: AI tests pass.

### Task 3: Godot AI Modules

**Files:**
- Create: `src/AI/AiAction.gd`
- Create: `src/AI/AiActionLibrary.gd`
- Create: `src/AI/AiBlackboard.gd`
- Create: `src/AI/AiMatchStageEvaluator.gd`
- Create: `src/AI/AiPersonalityModel.gd`
- Create: `src/AI/AiMoveSelector.gd`
- Create: `src/AI/AiUtilityEvaluator.gd`
- Create: `src/AI/AiTacticalPlanner.gd`
- Create: `src/AI/AiDebugInfo.gd`
- Create: `src/AI/AiController.gd`
- Modify: `src/Core/MatchState.gd`

- [ ] **Step 1: Implement GDScript AI**

Mirror the Node API with static services and preloads, returning dictionaries with `chosenAction`, `utility`, `reason`, `topAlternatives`, `matchStage`, and context.

- [ ] **Step 2: Integrate match stepping**

Add `enable_ai_simulation`, `ai_controllers`, `debug_last_ai`, and `step_ai_match` to `MatchState`.

### Task 4: Presentation and Docs

**Files:**
- Modify: `src/Presentation/Bootstrap.gd`
- Modify: `README.md`
- Modify: `DEVELOPMENT.md`
- Modify: `BALANCING.md`
- Modify: `TESTING.md`
- Modify: `DATA_SCHEMA.md`

- [ ] **Step 1: Bootstrap debug**

Show current AI actions, reason strings, referee state, result, and event tail.

- [ ] **Step 2: Documentation**

Document AI architecture, utility scoring, match stage model, move selector, CPU match runner, batch digest, limitations, and next phase.

### Task 5: Verification

**Files:**
- All files above.

- [ ] **Step 1: Run full checks**

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run sim:batch
```

- [ ] **Step 2: Godot smoke**

Run `res://scenes/Main.tscn` with the Godot MCP runner and confirm no parser errors.
