# Phase H Content Authoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a professional content-authoring foundation for manifests, repositories, presentation bindings, import/export validation, exhibition menu details, and deterministic balance reports.

**Architecture:** Preserve the current `data/wrestlers`, `data/moves`, `data/rules`, and `data/arenas` layout for compatibility. Add a base manifest plus `data/presentation` files, then expose lookup/validation through focused Node harness modules and lightweight Godot repository classes.

**Tech Stack:** Godot 4.7 GDScript for runtime repositories/menu integration; Node `node:test` and validation scripts for authoring, reports, and deterministic shell verification.

---

### Task 1: Content Data and Harness Tests

**Files:**
- Create: `tests/content_authoring.test.mjs`
- Create: `tools/validation/content_authoring.mjs`
- Create: `data/base_manifest.json`
- Create: `data/presentation/move_presentation_bindings.json`
- Create: `data/presentation/pose_presets.json`
- Create: `data/presentation/impact_cues.json`

- [x] **Step 1: Add failing tests** for manifest validation, duplicate pack IDs, repository counts, presentation binding fallbacks/errors, pose and impact fallback resolution, exhibition setup adapters, import/export validation, and balance-report shape.
- [x] **Step 2: Run red check**

```powershell
npm.cmd test -- tests/content_authoring.test.mjs
```

Expected: fail because `tools/validation/content_authoring.mjs` does not exist.

- [x] **Step 3: Add data files** for the base manifest, all 24 move presentation bindings, pose presets, and impact cues.
- [x] **Step 4: Implement `content_authoring.mjs`** with repository builders, validators, setup detail adapters, import/export helpers, and presentation fallback resolvers.
- [x] **Step 5: Run green check**

```powershell
npm.cmd test -- tests/content_authoring.test.mjs
```

Expected: Phase H authoring tests pass.

### Task 2: Validation and Balance Reports

**Files:**
- Modify: `tools/validation/content_validator.mjs`
- Modify: `tools/validation/validate_data.mjs`
- Create: `tools/validation/balance_report.mjs`
- Modify: `package.json`
- Modify: `.gitignore`

- [x] **Step 1: Expand content loading** to include manifest and presentation data.
- [x] **Step 2: Validate manifest, presentation bindings, pose presets, impact cues, and fallback coverage.**
- [x] **Step 3: Add `balance:report` command** that writes deterministic JSON and CSV reports under `reports/`.
- [x] **Step 4: Ensure `validate:data`, `sim:batch`, and `balance:report` all run successfully.**

### Task 3: Godot Repositories and Presentation Data

**Files:**
- Create: `src/Content/ContentManifest.gd`
- Create: `src/Content/ContentValidationReport.gd`
- Create: `src/Content/ContentPackLoader.gd`
- Create: `src/Content/RosterRepository.gd`
- Create: `src/Content/MoveRepository.gd`
- Create: `src/Content/RulesRepository.gd`
- Create: `src/Content/ArenaRepository.gd`
- Create: `src/Content/PresentationBindingRepository.gd`
- Modify: `src/Core/ContentDatabase.gd`
- Modify: `src/Presentation/Animation/MovePresentationBinding.gd`
- Modify: `src/Presentation/Animation/AnimationStateBridge.gd`
- Modify: `src/Presentation/Feedback/EventFeedPresenter.gd`

- [x] **Step 1: Load manifest and presentation JSON** without moving existing base content.
- [x] **Step 2: Add repository lookup classes** with sorted lists and safe fallbacks.
- [x] **Step 3: Update presentation binding lookup** so authored binding data can override move-local animation fields.
- [x] **Step 4: Let event feedback use impact cue text and priority when available.**

### Task 4: Exhibition Menu and Content Tools

**Files:**
- Modify: `src/Presentation/Menu/MatchSetupController.gd`
- Modify: `src/Presentation/Menu/RosterSelectAdapter.gd`
- Modify: `src/Presentation/MatchSceneController.gd`

- [x] **Step 1: Upgrade setup into an Exhibition menu** with main shell entries: Exhibition, CPU Simulation, Content Tools, Options placeholder, and Quit placeholder.
- [x] **Step 2: Add arena and ruleset selection** alongside mode, wrestlers, and seed.
- [x] **Step 3: Add wrestler detail and rules summary panels** using repository/loaded content data.
- [x] **Step 4: Add Content Tools placeholder** showing content pack, content counts, presentation binding count, and validation status.
- [x] **Step 5: Ensure selected arena/rules flow into match creation.**

### Task 5: Warning Cleanup, Docs, Final Verification

**Files:**
- Modify: `src/Core/SeededRng.gd`
- Modify: `src/Core/MatchState.gd`
- Modify: `src/Combat/GrappleResolver.gd`
- Modify: `README.md`
- Modify: `DEVELOPMENT.md`
- Modify: `TESTING.md`
- Modify: `BALANCING.md`
- Modify: `DATA_SCHEMA.md`
- Modify: `MODDING.md`

- [x] **Step 1: Rename low-risk local `seed` fields/parameters** to reduce Godot warnings.
- [x] **Step 2: Prefix unused grapple geometry parameter** if safe.
- [x] **Step 3: Document manifest, repositories, presentation data schemas, content tools, import/export safety, and balance reports.**
- [x] **Step 4: Run final verification**

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run sim:batch
npm.cmd run balance:report
```

Expected: all tests pass, data validation passes, batch simulation runs, balance report writes deterministic report files, and Godot MCP smoke run has no new parser/runtime errors.
