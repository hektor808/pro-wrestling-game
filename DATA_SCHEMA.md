# Data Schema

Schema version: `1`

The authoritative machine-readable schema notes live at `data/schema/content_schema.json`.

## Wrestlers

Required fields:

- `id`, `name`, `nickname`, `heightCm`, `weightClass`, `alignment`, `style`
- `stats`: 0-100 values for physical, technical, and psychology ratings
- `aiPersonality`: tactical tuning metadata
- `moveset`: arrays of move IDs
- `signature`, `finisher`: move IDs
- `bio`: short fictional identity text

Runtime values such as stamina, momentum, spirit, and body damage are not stored in wrestler definitions.

## Moves

Each move defines:

- Identity and tags.
- Required and target positioning.
- Combat effects.
- Timing frames.
- Animation binding and fallback animation.
- Requirements.
- AI utility metadata.

Damage is split into `baseDamage` and `bodyPartDamage` so balance tools can reason about both match flow and limb strategy.

## Combat Runtime Fields

Runtime wrestler state now includes:

- `current_state`
- `current_move_id`
- `current_target_id`
- `state_timer_frames`
- `action_lock_frames`
- `invulnerability_frames`
- `reversal_window_frames`
- `last_action_frame`
- `is_grounded`
- `is_in_rope_break_zone`
- `pin_setup_score`
- `submission_setup_score`

These are runtime-only and should not be authored in roster JSON.

## AI Runtime Fields

`MatchState` owns runtime-only AI fields:

- `enable_ai_simulation`: enables fixed-step CPU-vs-CPU decisions.
- `ai_memory`: per-wrestler memory for last action, last move, repeat count, last action frame, and recent decisions.
- `ai_debug` and `debug_last_ai`: latest decision payloads used by debug overlays and batch reports.

AI debug payloads include chosen action, utility, reason, top alternatives, match stage, execution result, and a context snapshot. These payloads are not save data; future replay support should persist event-log decisions instead.

## Playable Runtime Adapters

Phase F/G adds runtime-only presentation/input adapters. These are not content files and should not be authored in JSON:

- Player commands: `move_vector`, `strike_light`, `grapple`, `strong_modifier`, `pin_context`, `submission_context`, `taunt`, `reversal_timing`, pause/debug toggles, restarts, and mode switching.
- Playable modes: `player_vs_cpu` and `cpu_vs_cpu_debug`.
- HUD data: wrestler names, stamina, momentum, spirit, body damage, current state, match timer, seed, mode, status, near-fall count, and result summary.
- Debug overlay data: event-log tail, AI decision payloads, referee debug state, wrestler positions/zones, frame, seed, and last player command.
- Result data: derived from `match_result` plus event counts and important event tail.
- Match setup data: selected mode, player wrestler ID, opponent wrestler ID, seed, and current setup cursor.
- Animation pose data: pose key, phase, animation key, impact cue, facing, grounded flag, pose offset, scale, and tint.
- Feedback data: prioritized event feed entries, floating text, impact cue, and screen-shake intensity.

These adapters read from simulation state and event logs; they are deliberately kept separate from serialized roster, move, rule, and arena data.

## Move Presentation Binding

Move `animation` fields remain optional, but Phase H adds authored presentation binding data under `data/presentation/move_presentation_bindings.json`.

Binding fields:

- `moveId`: authored move ID, or `*` for the fallback binding.
- `attackerAnimationKey`, `defenderAnimationKey`: future sprite/animation keys.
- `startupPose`, `executionPose`, `impactPose`, `recoveryPose`, `defenderSellPose`: pose preset IDs.
- `impactCueId`: data-driven feedback cue.
- `cameraCue`, `screenShakeIntensity`, `floatingTextPriority`, `soundCueId`: presentation hooks.
- `fallbackBindingId`: fallback binding to use when a specific move binding is missing.

Every base move currently has a binding, and the fallback binding covers future moves while validation reports missing specific coverage.

Legacy move `animation` fields are still accepted:

- `attackerAnimation`
- `defenderAnimation`
- `fallbackAnimation`
- `impactEffect`
- `soundCue`

Missing optional presentation fields must fall back to generic strike, grapple, or submission keys. Missing art/audio should never invalidate a move or crash the simulation.

## Pose Presets

`data/presentation/pose_presets.json` contains placeholder pose authoring data:

- `id`
- `scale`
- `offset`: `{ "x": number, "y": number }`
- `rotationDegrees`
- `tintHint`
- `label`
- `durationFrames`
- `priority`
- `fallbackPoseId`

`AnimationStateBridge` maps combat state and move phase into these presets so current silhouettes read better and future sprite assets can bind to the same keys.

## Impact Cues

`data/presentation/impact_cues.json` describes event feedback:

- `id`, `displayName`
- `screenShakeIntensity`, `screenShakeFrames`
- `impactRingScale`
- `floatingText`, `floatingTextPriority`
- `hitStopFrames` placeholder
- `audioCueId` placeholder

Event feed, floating text, impact rings, and screen shake can use cue data without changing combat logic.

## Content Manifest

`data/base_manifest.json` declares the base content pack:

- `id`, `displayName`, `version`, `schemaVersion`, `author`, `description`
- `contentType`: `base`, `expansion`, `mod`, or `local_custom`
- `dependencies`, `loadOrder`
- `files`: arrays for wrestlers, moves, arenas, rules, presentation bindings, pose presets, and impact cues

The manifest is validation metadata first. Existing base folders remain the runtime source for this slice, while the manifest creates the path toward future content-pack loading.

## Import/Export Foundation

Wrestler export produces a schema-versioned JSON object for an existing wrestler ID. Import validation parses a wrestler object without adding it to base data. It rejects missing identity fields, duplicate IDs, invalid stat ranges, and unknown move references. Override/overwrite behavior is deliberately not enabled yet.

## Creator Drafts And Local Custom Pack

Creator drafts are editable working copies, not runtime wrestler state. Drafts track source (`new_custom`, `imported_json`, `editing_custom`, or `cloned_base`), dirty state, validation errors/warnings, and a wrestler object that maps to the normal roster schema.

Custom wrestler IDs must use the `custom_` prefix. Saves are written to the Godot user data path:

```text
user://content_packs/local_custom/
  manifest.json
  wrestlers/custom_wrestlers.json
```

The local manifest uses `contentType: "local_custom"` and depends on the base pack. The wrestler file stores `{ "schemaVersion": 1, "wrestlers": [] }`.

Optional appearance placeholder fields may appear on custom wrestlers:

- `primaryColor`
- `secondaryColor`
- `silhouetteType`
- `initials`

These are presentation hints only. Missing fields fall back to safe placeholder values and do not affect combat simulation.

Creator validation has hard errors and warnings. Hard errors block save: missing identity fields, invalid stat ranges, unknown move IDs, duplicate base IDs, invalid signature/finisher IDs, and blocked originality terms. Warnings do not block save: over-budget stats, style/stat mismatches, and signature/finisher moves not assigned in a slot when auto-add is disabled.

## Match Lifecycle Runtime Fields

`MatchState` now exposes runtime-only referee/endgame fields:

- `match_status`: `active`, `pin_attempt`, `submission_attempt`, `rope_break`, `count_out_check`, `ended`, or `draw`.
- `winner_id`, `loser_id`, `finish_type`, `finish_move_id`, `finish_time_seconds`, `finish_frame`.
- `result_summary`, `last_near_fall_count`.
- `active_pin`: pin attempt dictionary with count, scores, rolls, source move, and timing frames.
- `active_submission`: submission dictionary with pressure, target body part, resistance, rope crawl progress, and timing frames.
- `match_result`: version-friendly result object used by future result screens and replay/export tools.

## Move Lifecycle

The Phase C lifecycle is:

1. `move_start`: requirement check passes and stamina is spent.
2. `move_execution`: startup has elapsed.
3. `move_impact`: damage, momentum, spirit, crowd heat, pin setup, and submission setup apply.
4. `move_recovery`: attacker transitions into recovery after impact plus recovery frames.

Damage must not apply before the configured `impactFrame`.

## Rules

Rulesets define supported win conditions, rope breaks, count-outs, disqualifications, time limits, referee strictness, and future match-type hooks.

## Match Result

The result schema includes:

- `winnerId`, `loserId`, `isDraw`.
- `finishType`: `pinfall`, `submission`, `time_limit_draw`, `count_out_placeholder`, `referee_stoppage_placeholder`, or `debug_force`.
- `finishMoveId`, `finishFrame`, `finishTimeSeconds`, `finishMessage`.
- `eventLogDigest`: compact tail of structured events.
- `statsSnapshot`: final stamina, spirit, momentum, health, and body damage by wrestler.

## CPU Match Digest

Batch simulation returns a compact digest:

- `seed`, `wrestler_a`, `wrestler_b`, `winner`, `loser`, `is_draw`.
- `finish_type`, `finish_move_id`, `duration_frames`, `duration_seconds`.
- `total_events`, `pin_attempts`, `submissions`, `rope_breaks`, `near_falls`, `reversals`.
- `top_moves`, `match_rating_proxy`, and `event_digest`.

The digest is a balancing artifact and should remain deterministic for a given seed and content set.

## Arenas

Arena data contains original venue metadata and normalized ring geometry. Ring coordinates are currently modeled as `width` by `depth`, with rope and corner margins used by `RingGeometry`.
