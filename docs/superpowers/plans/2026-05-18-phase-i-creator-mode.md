# Phase I Creator Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a safe first Creator Mode workflow for custom fictional wrestlers, local custom content packs, validation, import/export, and Exhibition integration.

**Architecture:** Keep base content immutable. Add pure creator workflow functions for Node tests and mirrored GDScript services for runtime UI and `user://content_packs/local_custom` persistence. Creator UI remains a thin menu/panel layer that edits a draft model and only merges saved, valid custom wrestlers through `ContentDatabase`.

**Tech Stack:** Godot 4.7 GDScript, JSON content files, Node `node:test` harnesses, deterministic existing simulation tools.

---

### Task 1: Creator Workflow Harness

**Files:**
- Create: `tests/creator_mode.test.mjs`
- Create: `tools/validation/creator_workflow.mjs`

- [x] **Step 1: Add failing tests** covering draft creation, ID normalization, validation errors/warnings, moveset assignment, AI clamping, appearance defaults, import/export, local pack save/load, repository merge, and base file immutability.
- [x] **Step 2: Run red check:** `npm.cmd test -- tests/creator_mode.test.mjs`; expected failure is missing `creator_workflow.mjs`.
- [x] **Step 3: Implement workflow functions** for draft factory/validator, stat budget, move assignment, preview adapter, local pack writer/loader, import/export, and repository merge.
- [x] **Step 4: Run green check:** `npm.cmd test -- tests/creator_mode.test.mjs`; expected all creator tests pass.

### Task 2: Validation and Commands

**Files:**
- Modify: `tools/validation/content_validator.mjs`
- Create: `tools/validation/validate_custom.mjs`
- Create: `tools/validation/export_sample_custom.mjs`
- Modify: `package.json`

- [x] **Step 1: Add optional custom-pack validation** separate from base validation.
- [x] **Step 2: Add `validate:custom` command** that reports local custom validation without breaking base checks when no custom pack exists.
- [x] **Step 3: Add `content:export-sample` command** that writes or prints a sample valid custom wrestler JSON.
- [x] **Step 4: Verify existing commands still pass.**

### Task 3: Godot Creator Runtime

**Files:**
- Create: `src/Creator/CreatorModeController.gd`
- Create: `src/Creator/WrestlerDraft.gd`
- Create: `src/Creator/WrestlerDraftFactory.gd`
- Create: `src/Creator/WrestlerDraftValidator.gd`
- Create: `src/Creator/WrestlerEditState.gd`
- Create: `src/Creator/MoveAssignmentModel.gd`
- Create: `src/Creator/StatBudgetModel.gd`
- Create: `src/Creator/CreatorPreviewAdapter.gd`
- Create: `src/Creator/CustomContentPackWriter.gd`
- Create: `src/Creator/CustomContentPackLoader.gd`
- Modify: `src/Core/ContentDatabase.gd`
- Modify: `src/Content/RosterRepository.gd`

- [x] **Step 1: Add draft model/factory/validator** matching current wrestler schema.
- [x] **Step 2: Add safe custom pack writer/loader** using `user://content_packs/local_custom`.
- [x] **Step 3: Merge valid custom wrestlers after base load** and tag source metadata.
- [x] **Step 4: Skip invalid custom wrestlers with warnings.**

### Task 4: Creator Presentation

**Files:**
- Create: `src/Presentation/Creator/CreatorMenuController.gd`
- Create: `src/Presentation/Creator/WrestlerEditorScreen.gd`
- Create: `src/Presentation/Creator/StatsEditorPanel.gd`
- Create: `src/Presentation/Creator/MovesetEditorPanel.gd`
- Create: `src/Presentation/Creator/AppearancePlaceholderPanel.gd`
- Create: `src/Presentation/Creator/AiPersonalityPanel.gd`
- Create: `src/Presentation/Creator/ValidationReportPanel.gd`
- Create: `src/Presentation/Creator/ImportExportPanel.gd`
- Create: `src/Presentation/Creator/CreatorPreviewPanel.gd`
- Modify: `src/Presentation/Menu/MatchSetupController.gd`
- Modify: `src/Presentation/Menu/RosterSelectAdapter.gd`
- Modify: `src/Presentation/MatchSceneController.gd`

- [x] **Step 1: Add Creator route** from main menu and Content Tools.
- [x] **Step 2: Add keyboard/controller navigable editor screen** for identity, stats, moves, AI/personality, appearance, validation, export, save, and back.
- [x] **Step 3: Refresh content database after a valid save** so Exhibition can select the custom wrestler.
- [x] **Step 4: Display custom source tags in roster summaries/details.**

### Task 5: Docs and Final Verification

**Files:**
- Modify: `README.md`
- Modify: `DEVELOPMENT.md`
- Modify: `DATA_SCHEMA.md`
- Modify: `MODDING.md`
- Modify: `TESTING.md`
- Modify: `BALANCING.md`

- [x] **Step 1: Document Creator Mode, drafts, user custom pack path, import/export safety, and validation behavior.**
- [x] **Step 2: Run final verification:** `npm.cmd test`, `npm.cmd run validate:data`, `npm.cmd run validate:custom`, `npm.cmd run sim:batch`, `npm.cmd run balance:report`.
- [x] **Step 3: Run Godot MCP smoke:** `res://scenes/Main.tscn`; expected no parser/runtime errors or warnings.
