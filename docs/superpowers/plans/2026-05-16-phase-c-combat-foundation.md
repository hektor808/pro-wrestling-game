# Phase C Combat Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add deterministic, data-driven strike, grapple, move-resolution, reversal, pin setup, and submission setup foundations for Ringcraft Legends.

**Architecture:** Godot remains the game implementation source with focused `src/Combat` and `src/Moves` services. Node mirrors the combat math in `tools/validation/combat_harness.mjs` only because the Godot binary is not available on shell PATH; tests document the mirrored contract and keep formulas deterministic.

**Tech Stack:** Godot 4.7 GDScript, JSON content packs, Node `node:test`.

---

## File Map

- Create `tests/combat_core.test.mjs`: deterministic Phase C combat tests.
- Create `tools/validation/combat_harness.mjs`: Node mirror for combat math and phase stepping.
- Create `src/Combat/CombatTypes.gd`: state/result constants and helpers.
- Create `src/Combat/StrikeResolver.gd`: strike validation and hit/miss/glancing resolution.
- Create `src/Combat/GrappleResolver.gd`: timing-based grapple scoring and result typing.
- Create `src/Combat/MoveResolver.gd`: startup/impact/recovery lifecycle.
- Create `src/Combat/DamageResolver.gd`: impact-only damage application.
- Create `src/Combat/ReversalResolver.gd`: reversal API and chance calculation.
- Create `src/Combat/PinSetupResolver.gd`: pin setup scoring hooks.
- Create `src/Combat/SubmissionSetupResolver.gd`: submission setup scoring hooks.
- Create `src/Moves/MoveRequirementChecker.gd`: structured move requirement checks.
- Create `src/Moves/MoveRuntime.gd`: active move phase data.
- Modify `src/Core/WrestlerState.gd`: add combat state/runtime fields.
- Modify `src/Core/MatchState.gd`: move lookup, combat event logging, and debug demo actions.
- Modify `src/Core/ContentDatabase.gd`: lookup move by ID.
- Modify `src/Presentation/Bootstrap.gd`: display combat state/debug tail.
- Update docs: `README.md`, `DATA_SCHEMA.md`, `DEVELOPMENT.md`, `BALANCING.md`, `TESTING.md`.

## Tasks

- [ ] Write failing Node tests for grapple determinism, timing, stamina, momentum, strikes, requirements, move impact, reversals, and ring zones.
- [ ] Implement `combat_harness.mjs` until the Phase C tests pass.
- [ ] Add Godot combat and move modules with formulas matching the Node mirror.
- [ ] Extend wrestler runtime state and match debug output without coupling to rendering.
- [ ] Add a safe bootstrap combat demonstration and event-log display.
- [ ] Update docs with formulas, lifecycle, debug data, limitations, and commands.
- [ ] Run `npm.cmd test`, `npm.cmd run validate:data`, and `npm.cmd run sim:batch`.
