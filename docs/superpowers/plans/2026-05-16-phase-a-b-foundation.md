# Ringcraft Legends Phase A/B Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first runnable, legally original Godot foundation for Ringcraft Legends with data, validation, pure simulation primitives, and repeatable tests.

**Architecture:** Godot/GDScript owns the in-engine simulation modules, while Node scripts provide immediate command-line data validation and deterministic harness checks because the shell does not expose a Godot CLI. Content is JSON-first so editor tools, mod packs, and future Godot importers can share one schema.

**Tech Stack:** Godot 4.7 beta project, GDScript, JSON content packs, Node `node:test` harness.

---

## Stack Decision

The repository already contains a minimal Godot project (`project.godot`, `icon.svg`, `.godot` metadata). The selected stack is Godot 4.x with GDScript because it matches the user's preferred engine, gives strong 2D/2.5D iteration, and keeps simulation code readable for a small game team.

## File Map

- Create `data/schema/content_schema.json`: versioned schema notes for wrestlers, moves, rules, arenas, and save/mod compatibility.
- Create `data/wrestlers/base_roster.json`: eight fictional wrestlers with stats, personality, move references, and bios.
- Create `data/moves/base_moves.json`: twenty-four original move definitions with combat, timing, animation binding, requirements, and AI metadata.
- Create `data/rules/standard_singles.json`: first match-rules object with future hooks.
- Create `data/arenas/base_arenas.json`: original arena and normalized ring geometry.
- Create `src/Core/*.gd`: deterministic-friendly core models for RNG, events, clock, ring geometry, damage, stamina, momentum, spirit, wrestler state, and match state.
- Create `src/Presentation/Bootstrap.gd` and `scenes/Main.tscn`: minimal runnable Godot bootstrap that loads data and steps a foundation match.
- Create `tools/validation/*.mjs`: data validator, deterministic mirror harness, CLI runner, and batch simulation utility.
- Create `tests/*.test.mjs`: test-first validation and model contracts.
- Update `project.godot`: set the project name, main scene, viewport baseline, and debug-friendly defaults.
- Create docs: `README.md`, `DEVELOPMENT.md`, `ROADMAP.md`, `LEGAL_ORIGINALITY.md`, `MODDING.md`, `DATA_SCHEMA.md`, `BALANCING.md`, and `TESTING.md`.

## Tasks

### Task 1: Test Harness Contracts

**Files:**
- Create: `package.json`
- Create: `tests/data_validation.test.mjs`
- Create: `tests/simulation_core.test.mjs`

- [x] **Step 1: Write failing tests**

Run:

```powershell
npm test
```

Expected before implementation: failure because `tools/validation/content_validator.mjs` and `tools/validation/simulation_harness.mjs` do not exist yet.

### Task 2: Base Data and Validator

**Files:**
- Create: `data/schema/content_schema.json`
- Create: `data/wrestlers/base_roster.json`
- Create: `data/moves/base_moves.json`
- Create: `data/rules/standard_singles.json`
- Create: `data/arenas/base_arenas.json`
- Create: `tools/validation/content_validator.mjs`
- Create: `tools/validation/validate_data.mjs`

- [ ] **Step 1: Implement JSON content and validation functions.**
- [ ] **Step 2: Run `npm run validate:data` and confirm no validation errors.**
- [ ] **Step 3: Run `npm test` and confirm data-validation tests pass.**

### Task 3: Pure Simulation Core

**Files:**
- Create: `src/Core/SeededRng.gd`
- Create: `src/Core/EventLog.gd`
- Create: `src/Core/MatchClock.gd`
- Create: `src/Core/MatchRules.gd`
- Create: `src/Core/RingGeometry.gd`
- Create: `src/Core/BodyDamage.gd`
- Create: `src/Core/StaminaModel.gd`
- Create: `src/Core/MomentumModel.gd`
- Create: `src/Core/SpiritModel.gd`
- Create: `src/Core/WrestlerState.gd`
- Create: `src/Core/MatchState.gd`
- Create: `tools/validation/simulation_harness.mjs`

- [ ] **Step 1: Implement deterministic RNG and event log primitives.**
- [ ] **Step 2: Implement ring-zone and rope-break geometry.**
- [ ] **Step 3: Implement runtime wrestler state and basic model modifiers.**
- [ ] **Step 4: Implement a deterministic skeleton match stepper for tests and debugging.**
- [ ] **Step 5: Run `npm test` and confirm simulation-core tests pass.**

### Task 4: Runnable Godot Bootstrap

**Files:**
- Create: `src/Presentation/Bootstrap.gd`
- Create: `scenes/Main.tscn`
- Modify: `project.godot`

- [ ] **Step 1: Load JSON content with Godot file APIs and instantiate `MatchState`.**
- [ ] **Step 2: Add a simple first-screen status display for seed, wrestlers, timer, and event count.**
- [ ] **Step 3: Configure `run/main_scene` so the project opens into the foundation scene.**

### Task 5: Documentation

**Files:**
- Create: `README.md`
- Create: `DEVELOPMENT.md`
- Create: `ROADMAP.md`
- Create: `LEGAL_ORIGINALITY.md`
- Create: `MODDING.md`
- Create: `DATA_SCHEMA.md`
- Create: `BALANCING.md`
- Create: `TESTING.md`

- [ ] **Step 1: Document originality constraints and default content policy.**
- [ ] **Step 2: Document run/test commands and current feature status.**
- [ ] **Step 3: Document modding layout, schema versioning, validation, and future roadmap.**

### Task 6: Verification

**Files:**
- Read: all created files

- [ ] **Step 1: Run `npm test`.**
- [ ] **Step 2: Run `npm run validate:data`.**
- [ ] **Step 3: Run `npm run sim:batch`.**
- [ ] **Step 4: Report the missing Godot CLI limitation if shell execution is unavailable.**
