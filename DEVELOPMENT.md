# Development

## Architecture

The project separates simulation from presentation:

- `src/Core`: deterministic-friendly match state, models, geometry, rules, event log, and content loading.
- `src/Combat`: strike, grapple, move, damage, reversal, pin setup, and submission setup systems.
- `src/Moves`: move runtime and requirement checking.
- `src/Rules`: referee-owned pinfall, submission, rope-break, count-out, and match-end services.
- `src/Input`: runtime input action registration, command mapping, buffering, and player command execution.
- `src/AI`: deterministic utility AI, blackboard context, match-stage evaluation, move selection, execution, and debug payloads.
- `src/Simulation`: CPU-vs-CPU runner and fixed-step AI orchestration helpers.
- `src/Presentation`: Godot scene controllers, placeholder views, HUD/result/debug surfaces, animation bridge, feedback presenters, and setup/menu controllers.
- `src/Content`: repository and content-pack scaffolding for roster, move, rules, arena, and presentation lookups.
- `src/Creator`: custom wrestler draft, validation, stat budget, moveset assignment, preview, and local content-pack persistence services.
- `src/Presentation/Creator`: lightweight Creator Mode menu and editor panels.
- `src/Tools`: Godot-side import/export and balance-report adapters.
- `data`: human-editable content packs.
- `tools/validation`: command-line validation and deterministic harness utilities.
- `tests`: Node tests for content and model contracts.

Hot gameplay logic should stay in `src/Core` unless it directly draws, plays audio, or reads player devices.

## Phase C Combat Flow

Strikes and moves are resolved through combat services, not presentation scripts. `StrikeResolver` handles range/facing/stamina checks and logs `strike_hit` or `strike_miss`. `GrappleResolver` resolves simulated timing input into attacker advantage, reversal, break, or stalemate.

`MoveResolver` uses startup, execution/active, impact, and recovery phases. Stamina is spent at startup. Damage, momentum, spirit, crowd heat, and pin/submission setup hooks apply only at impact.

The Node file `tools/validation/combat_harness.mjs` mirrors combat formulas for shell tests because Godot is not on PATH. When formulas change in Godot, update the mirror and tests together.

## Phase D Referee Flow

Referee/endgame logic lives in `src/Rules` so combat systems can create setup without directly deciding match outcomes. `RefereeService` coordinates pin attempts, submission holds, rope-break checks, time-limit draws, count-out placeholders, and idempotent match ending.

Pinfalls use frame-based counts at stable intervals. The pin score considers attacker pinning, momentum, pin setup, source move damage, finisher context, match stage, defender fatigue, and head/torso damage. The kick-out score considers defender spirit, stamina, resilience, toughness, recovery, and the attacker's control. Near falls are logged when the escape happens after the two-count.

Submissions track pressure over time. Pressure weighs attacker submission skill, stamina, momentum, setup score, move metadata, and target body-part damage. Resistance weighs defender spirit, stamina, toughness, resilience, and rope awareness. Rope breaks are resolved through ring geometry and rules.

`tools/validation/referee_harness.mjs` mirrors this math for deterministic shell tests. Keep the Godot and Node versions in sync when tuning formulas.

## Phase E AI Flow

AI decisions are built in layers. `AiBlackboard` derives deterministic context from `MatchState`; `AiMatchStageEvaluator` labels the current arc as opening, early, mid, late, finish window, desperate, survival, or ended; `AiUtilityEvaluator` scores actions from distance, stamina, momentum, damage, referee state, wrestler style, and personality; `AiMoveSelector` filters and ranks authored moves through the existing move requirement checker.

`AiController` executes the chosen intent through existing combat and referee services. It can approach, back away, circle, recover, taunt, strike, initiate grapples, resolve selected grapple moves, attempt pins, and start submissions. Every tick stores structured AI debug data and logs an `ai_decision` event with the chosen action, score, reason, alternatives, and context.

`src/Simulation/CpuMatchRunner.gd` and `tools/validation/ai_harness.mjs` provide deterministic CPU-vs-CPU match flow. The Node mirror exists because Godot is not on shell PATH; keep formulas and thresholds synchronized when tuning.

## Phase F Playable Flow

`Bootstrap.gd` now delegates to `MatchSceneController`. The controller owns the Godot scene slice: content loading, match creation, fixed-step stepping, player input sampling, CPU AI ticks, HUD/debug/pause/result refresh, restarts, and Player-vs-CPU versus CPU-vs-CPU mode switching.

`PlayerInputMapper` converts Godot input actions into high-level commands. `InputBuffer` keeps button presses alive for a small frame window. `PlayerCommandExecutor` is the bridge into simulation: it moves the player through ring geometry, strikes through `StrikeResolver`, resolves grapple move attempts through `GrappleResolver` and `MoveResolver`, and starts pins/submissions through `RefereeService`. Player and CPU therefore share the same combat/referee rules.

Presentation nodes are deliberately thin. `RingView` and `WrestlerView` draw placeholder shapes from `MatchState`; `HudController`, `DebugOverlay`, `PauseMenu`, and `ResultScreen` read state and event logs without deciding gameplay outcomes.

## Phase G Game Feel Flow

Phase G adds a feel/presentation layer without moving rules out of simulation. `InputBuffer` can retain invalid actions briefly when a context may become valid, `PlayerInputMapper` carries a strong-modifier latch, and `GrappleTimingInput` converts frame offsets into a clamped timing quality. `PlayerCommandExecutor` logs readable feedback reasons for failed actions with a short cooldown.

Animation authoring hooks live under `src/Presentation/Animation`. `AnimationStateBridge` maps wrestler runtime state, move ID, phase, grounded state, and facing into pose keys and animation keys. `MovePresentationBinding` reads the existing move `animation` fields and supplies safe fallbacks, so future sprite or animation assets can plug into authored keys without rewriting combat.

Feedback presenters live under `src/Presentation/Feedback`. The event feed, floating text, impact rings, and screen-shake hook all read structured event logs. They do not decide whether an action hit, caused damage, ended a match, or triggered a referee state.

Setup/menu code lives under `src/Presentation/Menu`. `MatchSetupController` owns the lightweight setup screen for mode, player wrestler, opponent wrestler, and seed. `MenuNavigationController` maps confirm/cancel/navigation commands, and `RosterSelectAdapter` keeps roster selection readable and prevents duplicate sides where possible.

## Phase H Content Authoring Flow

Phase H adds a content pipeline without moving existing base data. `data/base_manifest.json` declares the base pack and the authoritative file paths for wrestlers, moves, arenas, rules, and presentation data. `ContentDatabase` still loads the same base JSON folders, then builds repository services for safe ID lookups and sorted menu lists.

Godot repositories live under `src/Content`: `RosterRepository`, `MoveRepository`, `RulesRepository`, `ArenaRepository`, and `PresentationBindingRepository`. Presentation lookups are now data-driven from `data/presentation/move_presentation_bindings.json`, `pose_presets.json`, and `impact_cues.json`. Missing optional presentation data falls back through repository defaults rather than crashing a match.

The Exhibition menu now has a small main shell, wrestler detail panels, arena and rules selection, and a Content Tools summary screen. The in-game Content Tools page is intentionally read-only; import/export authoring is exposed through Node validation and Godot adapters until a safe creator UI exists.

Balance reporting lives in `tools/validation/balance_report.mjs`. It runs deterministic CPU-vs-CPU rows, emits JSON/CSV under `reports/`, and flags pacing outliers through configurable thresholds.

## Phase I Creator Flow

Creator Mode lives on top of the Phase H content layer. `CreatorModeController` owns an editable `WrestlerDraft`; factory, validator, stat budget, move assignment, and preview services keep the draft separate from saved roster data. The presentation panels only mutate draft intent and ask the controller to validate, export, or save.

Valid saves go to `user://content_packs/local_custom/manifest.json` and `user://content_packs/local_custom/wrestlers/custom_wrestlers.json`. `ContentDatabase` loads base content first, then asks `CustomContentPackLoader` for valid local wrestlers. Invalid custom entries are skipped with warnings, duplicate base IDs are rejected, and base JSON files are never mutated.

Node mirrors for this workflow live in `tools/validation/creator_workflow.mjs`. `validate:custom` reports local pack state separately from base validation, and `content:export-sample` writes a safe sample custom wrestler JSON under `reports/` for designers to inspect.

## Determinism Rules

- Use `SeededRng` for match randomness.
- Log meaningful decisions through `EventLog`.
- Keep fixed simulation work on frame-based steps.
- Store content IDs in events instead of display names.
- Avoid random calls in presentation scripts.
- Include structured debug payloads for combat decisions.
- Once `match_status` is `ended` or `draw`, normal combat actions must reject or no-op safely.

## Godot CLI Note

The MCP server reports Godot `4.7.beta2`, but `godot`/`godot4` is not on the shell PATH. Until that is fixed, command-line verification uses Node. Godot syntax/runtime verification should be done by opening the project in the editor.

## Profiling Notes

Expected future hot loops:

- AI action evaluation.
- AI move selection and repeated action penalties.
- Player command execution, input buffering, and HUD/result/setup data adapters.
- Content repository lookup during menu refresh.
- Grapple contest resolution.
- Collision and ring-zone checks.
- Batch simulation without rendering.

Keep allocation-heavy debug payloads behind toggles once real-time combat arrives.
