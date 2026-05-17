# Phase G Game Feel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tighten Ringcraft Legends' playable vertical slice with clearer input buffering, grapple timing UX, animation-state hooks, event feedback, match setup, menu navigation, and a first pacing pass.

**Architecture:** Keep Core/Combat/Rules/AI deterministic and presentation-free. Add small Input, Presentation/Animation, Presentation/Feedback, and Presentation/Menu adapters that read simulation state and event logs, then expose pose keys, feedback messages, setup selections, and controller-ready menu commands.

**Tech Stack:** Godot 4.7 GDScript for runtime presentation/input; Node `node:test` harness for non-rendering adapter tests because Godot CLI is not available on shell PATH.

---

### Task 1: Phase G Harness Tests

**Files:**
- Create: `tests/playable_feel.test.mjs`
- Modify: `tools/validation/playable_harness.mjs`

- [x] **Step 1: Add failing tests** for buffered action expiry/consume-once, strong modifier carry, invalid action feedback, timing quality, animation pose mapping, event priority, HUD modes, setup cycling, mode swap, result summary, pause stepping, restart from setup, controller/menu input, deterministic batch rows, CPU digest, and Player-vs-CPU startup.
- [x] **Step 2: Run red check**

```powershell
npm.cmd test -- tests/playable_feel.test.mjs
```

Expected: fail because the new Phase G harness exports do not exist.

- [x] **Step 3: Implement harness helpers** in `tools/validation/playable_harness.mjs`:

```js
createInputBuffer({ windowFrames, retainInvalidFrames })
grappleTimingQuality({ windowStartFrame, perfectFrame, windowEndFrame, inputFrame })
buildAnimationPose(state, wrestlerId)
buildMovePresentationBinding(move)
prioritizeFeedbackEvents(events)
createMatchSetup(content, options)
cycleSetupSelection(setup, field, direction)
swapSetupMode(setup)
restartFromSetup(content, state, setup)
mapMenuInput(raw)
buildHudData(state, { debug })
```

- [x] **Step 4: Run green check**

```powershell
npm.cmd test -- tests/playable_feel.test.mjs
```

Expected: Phase G tests pass.

### Task 2: Godot Input Feel

**Files:**
- Modify: `src/Input/InputBuffer.gd`
- Modify: `src/Input/PlayerInputMapper.gd`
- Modify: `src/Input/PlayerCommandExecutor.gd`
- Modify: `src/Input/ControlScheme.gd`
- Create: `src/Input/GrappleTimingInput.gd`

- [x] **Step 1: Add retained invalid buffering** with `peek`, `consume`, `consume_or_retain`, and expiry cleanup.
- [x] **Step 2: Add menu/controller actions** for confirm/cancel/up/down/left/right and gamepad movement/buttons.
- [x] **Step 3: Add grapple timing quality helper** that maps frame offset to a clamped `0.0..1.0` score.
- [x] **Step 4: Improve command execution feedback** by logging readable invalid reasons with cooldown and carrying strong modifier into the next grapple command.

### Task 3: Animation and Feedback Presentation

**Files:**
- Create: `src/Presentation/Animation/PoseState.gd`
- Create: `src/Presentation/Animation/MovePresentationBinding.gd`
- Create: `src/Presentation/Animation/AnimationStateBridge.gd`
- Create: `src/Presentation/Animation/ImpactEventPresenter.gd`
- Create: `src/Presentation/Animation/AnimationDebugAdapter.gd`
- Create: `src/Presentation/Feedback/FloatingTextPresenter.gd`
- Create: `src/Presentation/Feedback/ImpactFeedbackPresenter.gd`
- Create: `src/Presentation/Feedback/ScreenShakeController.gd`
- Create: `src/Presentation/Feedback/EventFeedPresenter.gd`
- Modify: `src/Presentation/WrestlerView.gd`
- Modify: `src/Presentation/HudController.gd`
- Modify: `src/Presentation/DebugOverlay.gd`
- Modify: `src/Presentation/ResultScreen.gd`
- Modify: `src/Presentation/PauseMenu.gd`
- Modify: `src/Presentation/MatchSceneController.gd`

- [x] **Step 1: Map simulation states to pose keys** using `AnimationStateBridge.gd`.
- [x] **Step 2: Bind move animation fields** through `MovePresentationBinding.gd` with safe fallbacks.
- [x] **Step 3: Draw placeholder pose changes** in `WrestlerView.gd` with scale, offset, tint, facing, and labels.
- [x] **Step 4: Add event feed, floating text, impact rings, and screen shake hooks** from structured event logs.
- [x] **Step 5: Polish HUD, pause, and result screens** to show mode, stage, referee state, last major event, real result stats, and clearer restart/setup options.

### Task 4: Match Setup and Menu Navigation

**Files:**
- Create: `src/Presentation/Menu/RosterSelectAdapter.gd`
- Create: `src/Presentation/Menu/MenuNavigationController.gd`
- Create: `src/Presentation/Menu/MatchSetupController.gd`
- Modify: `src/Presentation/MatchSceneController.gd`

- [x] **Step 1: Add setup state** for mode, player wrestler, opponent wrestler, seed, and selection cursor.
- [x] **Step 2: Add keyboard/controller menu navigation** with confirm/cancel/up/down/left/right.
- [x] **Step 3: Start/restart matches from setup selections** while preserving same-seed and new-seed rematch flows.
- [x] **Step 4: Keep CPU-vs-CPU debug and Player-vs-CPU ownership valid** after mode changes.

### Task 5: Pacing Tuning, Docs, Verification

**Files:**
- Modify: `src/AI/AiActionLibrary.gd`
- Modify: `src/AI/AiUtilityEvaluator.gd`
- Modify: `tools/validation/ai_harness.mjs`
- Modify: `README.md`
- Modify: `DEVELOPMENT.md`
- Modify: `TESTING.md`
- Modify: `BALANCING.md`
- Modify: `DATA_SCHEMA.md`

- [x] **Step 1: Tune AI cadence and utility weights** to reduce reversal loops and increase finish urgency without forcing every match short.
- [x] **Step 2: Document controls, gamepad status, setup, input timing, animation bridge, event feedback, and tuning notes.**
- [x] **Step 3: Run final verification**

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run sim:batch
```

Expected: all tests pass, data validation passes, batch simulation runs. Godot MCP smoke run of `res://scenes/Main.tscn` starts with no new parser/runtime errors.
