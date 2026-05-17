# Phase F Playable Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a playable Player-vs-CPU Godot slice with input, HUD, pause/debug overlays, result flow, restarts, and CPU-vs-CPU debug mode.

**Architecture:** Keep simulation in existing Core/Combat/Rules/AI services. Add an Input layer that emits high-level commands, a small player command executor that calls the same combat/referee APIs as AI, and Presentation nodes that read match/debug/result data without owning gameplay rules.

**Tech Stack:** Godot 4.7 GDScript for runtime; Node `node:test` harness mirrors non-rendering input/controller/data-adapter behavior because Godot is not on shell PATH.

---

### Task 1: Non-Rendering Phase F Harness Tests

**Files:**
- Create: `tests/playable_slice.test.mjs`
- Create: `tools/validation/playable_harness.mjs`

- [x] **Step 1: Write failing Node tests** for input mapping, input buffer, player command execution, restart behavior, HUD/result/debug adapters, pause behavior, fixed-step determinism, mode switching, and CPU-vs-CPU digest preservation.
- [x] **Step 2: Run red check**

```powershell
npm.cmd test -- tests/playable_slice.test.mjs
```

Expected: fail because `tools/validation/playable_harness.mjs` does not exist.

- [x] **Step 3: Implement `playable_harness.mjs`** with exported helpers:

```js
mapRawInput(raw)
createInputBuffer(options)
createPlayableState(content, options)
executePlayerCommand(state, playerId, opponentId, command)
stepPlayableState(state, command, frames)
restartSameSeed(content, state)
restartNewSeed(content, state)
buildHudData(state)
buildDebugOverlayData(state)
buildResultSummary(state)
switchMode(state, mode)
```

- [x] **Step 4: Run green check**

```powershell
npm.cmd test -- tests/playable_slice.test.mjs
```

Expected: all Phase F tests pass.

### Task 2: Godot Input Layer

**Files:**
- Create: `src/Input/PlayerCommand.gd`
- Create: `src/Input/InputBuffer.gd`
- Create: `src/Input/ControlScheme.gd`
- Create: `src/Input/PlayerInputMapper.gd`
- Create: `src/Input/PlayerCommandExecutor.gd`

- [x] **Step 1: Add command constants and constructors** for movement, strike, grapple, pin, submission, taunt, reversal, pause, restarts, debug toggles, mode switch, and frame step.
- [x] **Step 2: Add runtime InputMap registration** for WASD/arrows, J/K/L/U/I/O/Space, Esc, Tab, R, T, P, F1-F4.
- [x] **Step 3: Add an input buffer** with frame windows and consume-once semantics for button commands.
- [x] **Step 4: Add player command execution** that moves within `RingGeometry`, strikes through `StrikeResolver`, grapples through `GrappleResolver` plus `MoveResolver`, and pins/submits through `RefereeService`.
- [x] **Step 5: Godot smoke check** via MCP `run_project`.

### Task 3: Presentation Controllers

**Files:**
- Modify: `src/Presentation/Bootstrap.gd`
- Create: `src/Presentation/MatchSceneController.gd`
- Create: `src/Presentation/RingView.gd`
- Create: `src/Presentation/WrestlerView.gd`
- Create: `src/Presentation/CameraController.gd`
- Create: `src/Presentation/HudController.gd`
- Create: `src/Presentation/DebugOverlay.gd`
- Create: `src/Presentation/PauseMenu.gd`
- Create: `src/Presentation/ResultScreen.gd`

- [x] **Step 1: Make Bootstrap delegate** to `MatchSceneController`.
- [x] **Step 2: Build match initialization** with Player-vs-CPU default and CPU-vs-CPU debug mode.
- [x] **Step 3: Build fixed-step processing** that samples input, executes player commands, ticks CPU AI, updates referee state, supports pause/frame-step, and stops action after match end.
- [x] **Step 4: Add placeholder ring/wrestler drawing** through dedicated view nodes.
- [x] **Step 5: Add HUD/debug/pause/result CanvasLayer controllers** that read from match state and event logs.

### Task 4: Documentation and Verification

**Files:**
- Modify: `README.md`
- Modify: `DEVELOPMENT.md`
- Modify: `TESTING.md`
- Modify: `BALANCING.md`
- Modify: `DATA_SCHEMA.md`

- [x] **Step 1: Document run instructions and controls.**
- [x] **Step 2: Document playable architecture and limitations.**
- [x] **Step 3: Run final verification.**

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run sim:batch
```

Expected: all tests pass, data validation passes, batch simulation runs. Godot MCP smoke run starts with no new parser/runtime errors.
