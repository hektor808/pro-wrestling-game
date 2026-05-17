# Ringcraft Legends

Ringcraft Legends is an original 2D/2.5D professional wrestling simulation foundation built in Godot 4.x. The first slice focuses on clean simulation boundaries, deterministic-friendly data flow, fictional content, validation, and tooling that can grow into a moddable CPU-vs-CPU and local-play wrestling sandbox.

## Stack

- Engine: Godot 4.x, currently matching the existing Godot 4.7 project metadata.
- Gameplay code: GDScript under `src/Core`, `src/Combat`, `src/Moves`, `src/Rules`, `src/AI`, `src/Simulation`, and `src/Presentation`.
- Content: JSON packs under `data/`.
- Command-line checks: Node `node:test` under `tests/` and `tools/validation/`.

## Run

Open the project folder in Godot and run the main scene:

```text
res://scenes/Main.tscn
```

The current scene opens a lightweight match setup screen with deterministic defaults. Press `Enter` or `K` to start the selected Player-vs-CPU standard singles match, or switch to CPU-vs-CPU debug mode from setup.

Creator Mode is reachable from the main menu or Content Tools. It edits a local custom wrestler draft, validates it, previews stats/moves/appearance placeholders, exports JSON text, and saves only valid custom wrestlers to the Godot user data folder.

## Controls

- Move: `WASD` or arrow keys
- Run modifier: `Shift`
- Light strike: `J`
- Grapple/move attempt: `K`
- Pin/context: `L`
- Taunt: `U`
- Strong/signature/finisher modifier: `I`
- Submission/context hold: `O`
- Reversal timing placeholder: `Space`
- Pause: `Esc` or `P`
- Toggle debug overlay: `Tab`
- Restart same seed: `R`
- Restart new seed: `T`
- Toggle CPU-vs-CPU debug: `F1`
- Frame step while paused: `F2`
- Toggle event log section: `F3`
- Toggle AI debug section: `F4`
- Match setup: `M`
- Menu navigation: `WASD` or arrows
- Menu confirm/cancel: `Enter` or `K` / `Esc`
- Creator editor: select rows with menu navigation, use left/right to cycle/edit identity, stats, moves, AI/personality, and appearance; choose `Validate`, `Export`, or `Save` to run those actions.

Controller mapping is partial but wired through Godot input actions: left stick/d-pad for movement/menus, face buttons for strike/grapple/context/taunt, right shoulder for strong modifier, left shoulder for run, Start for pause, and Back for debug.

## Test

PowerShell execution policy may block `npm.ps1`, so use `npm.cmd` on this machine:

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run validate:custom
npm.cmd run content:export-sample
npm.cmd run sim:batch
npm.cmd run balance:report
```

## Originality

All default wrestlers, arenas, move names, data, UI language, and placeholder presentation are fictional and original to this project. See `LEGAL_ORIGINALITY.md` before adding content.

## Current Feature Status

- Godot project structure and main scene: implemented.
- Data schema, base roster, move pack, rules, arena: implemented.
- Pure simulation primitives: implemented for RNG, clock, event log, ring zones, runtime wrestler state, lifecycle status, and stamina/momentum/spirit/body-damage modifiers.
- Phase C combat foundation: implemented for strikes, grapple contests, move requirements, move phases, impact damage, reversal hooks, and pin/submission setup hooks.
- Phase D referee/endgame foundation: implemented for pin attempts, pin counts, kick-outs, near falls, rope breaks, submissions, tap-outs, time-limit draws, match results, and count-out placeholder architecture.
- Phase E utility AI foundation: implemented for blackboards, match-stage evaluation, action scoring, style/personality weighting, move selection, AI execution through combat/referee services, and deterministic CPU-vs-CPU batch simulation.
- Phase F playable vertical slice: implemented for Player-vs-CPU input, player command execution, fixed-step scene stepping, HUD, debug overlay, pause overlay, result screen, restarts, and CPU-vs-CPU debug mode.
- Phase G game-feel layer: implemented for retained input buffering, grapple timing quality hooks, animation-state bridge, placeholder pose feedback, event feed, floating text, impact rings, match setup, controller-ready menu actions, and a first CPU pacing pass.
- Phase H content authoring pipeline: implemented for a base content manifest, Godot repository lookups, authored move presentation bindings, pose presets, impact cues, expanded validation, wrestler import/export validation, a clearer Exhibition menu, Content Tools summary, and deterministic balance reports.
- Phase I Creator Mode foundation: implemented for safe custom wrestler drafts, draft validation, stat/moveset/personality/appearance editing hooks, JSON export/import validation helpers, `user://content_packs/local_custom` persistence, and Exhibition roster integration with Base/Local Custom source tags.
- Validation harness and deterministic model tests: implemented.
- Final animation assets, full-text in-game JSON import UI, mod enable/disable UI, and full controller rebinding: planned next.

## Next Milestones

1. Add editable creator slot navigation for every moveset category and text-entry backed identity import.
2. Add authored placeholder sprite strips driven by the animation bridge.
3. Add content-pack enable/disable loading for local custom packs.
4. Run larger balance batches for pacing and finish variety.
5. Add full controller rebinding and accessibility options.
