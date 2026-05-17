# Testing

## Commands

Use `npm.cmd` in PowerShell:

```powershell
npm.cmd test
npm.cmd run validate:data
npm.cmd run validate:custom
npm.cmd run content:export-sample
npm.cmd run sim:batch
npm.cmd run balance:report
```

## Current Coverage

- Base content validates.
- Duplicate IDs and missing move references are reported.
- Protected-name tripwires fire.
- Seeded RNG sequence is stable.
- Ring-zone and rope-break detection work.
- Deterministic skeleton event digests match for repeated seeds.
- Stamina, momentum, spirit, and body damage affect action modifiers.
- Grapple contests are deterministic for repeated seeds.
- Grapple timing, stamina, and momentum trend correctly.
- Strike range/facing and deterministic hit behavior are covered.
- Move requirements reject unknown moves, insufficient stamina, and invalid ring zones.
- Move damage applies only at impact.
- Move body-part damage clamps at 100.
- Move impact changes stamina, momentum, spirit, and setup hooks.
- Reversal chance trends with reversal/counter stats.
- Pin attempts reject invalid defenders and start for grounded defenders.
- Pin counts advance deterministically.
- Healthy early-match defenders escape before three.
- Damaged exhausted defenders produce higher pinfall risk.
- Near falls and pin rope breaks are logged.
- Submissions start from valid setup, build pressure, and respect target body-part damage.
- Submission rope breaks and spirit/resilience resistance are covered.
- Match end is idempotent.
- Time-limit draw works under a short test ruleset.
- Count-out placeholder no-ops safely.
- Combat/referee actions reject safely after match end.
- AI approaches when far and chooses close-range offense when close.
- AI stamina, pin, submission, finisher, and recovery utilities trend correctly.
- AI move selector rejects unknown or invalid moves.
- AI debug output includes chosen action, utility, reason, alternatives, and context.
- CPU-vs-CPU matches produce deterministic digests for repeated seeds.
- CPU-vs-CPU matches end by pinfall, submission, or draw within the frame cap.
- AI-driven batch simulation rows are deterministic.
- AI movement keeps wrestlers inside the ring.
- Repetition penalties reduce same-action spam.
- Style data affects preferences for brawlers, technicians, and powerhouses.
- Player input maps raw keyboard/action state into high-level commands.
- Input buffering stores and consumes button presses deterministically.
- Player command execution rejects actions safely after match end.
- Player strikes, pins, and submission attempts use the same combat/referee pathways as AI.
- Restarting with the same seed preserves deterministic setup; restarting with a new seed changes it.
- HUD, debug overlay, and result adapters handle active and ended matches.
- Mode switching preserves valid controller ownership for Player-vs-CPU and CPU-vs-CPU debug.
- Fixed-step stepping advances frames deterministically, and pause stops advancement.
- CPU-vs-CPU debug mode still produces deterministic digests.
- Retained input buffering consumes once, expires correctly, and can hold briefly invalid context actions.
- Strong modifier affects the next grapple/move command.
- Invalid player actions produce readable feedback reasons.
- Grapple timing quality maps and clamps frame offsets.
- Animation pose adapters map neutral, movement, startup, impact, and recovery states.
- Move presentation bindings use authored animation keys with fallbacks.
- Event feedback prioritizes match end and major events above movement noise.
- HUD adapters expose normal and debug mode data.
- Match setup cycles wrestler selection, swaps mode, restarts from selected setup, and preserves valid sides.
- Controller/menu abstraction maps confirm/cancel/navigation.
- Phase G batch and CPU digest checks remain deterministic after the pacing pass.
- Content manifests validate required fields and reject duplicate content pack IDs.
- Roster, move, rules, arena, and presentation repositories expose base content through safe lookups.
- Presentation bindings cover every base move or fall back safely.
- Unknown move bindings, pose preset IDs, and impact cue IDs report validation errors.
- Exhibition setup cycles wrestler, arena, and rules selections from repository data.
- Wrestler detail and rules summary adapters expose authored menu data.
- Wrestler export returns valid schema-versioned JSON.
- Import validation rejects missing fields, invalid stat ranges, and unknown move IDs.
- Balance reports are deterministic and include finish distribution, average duration, move frequency, and warning thresholds.
- Creator drafts generate valid fictional templates, normalize IDs, validate hard errors separately from warnings, and reject invalid stat ranges.
- Moveset assignment rejects unknown move IDs and enforces minimum strike/grapple/finish coverage.
- Draft export includes `schemaVersion` and excludes runtime/debug/event fields; import parses into a draft without saving automatically.
- Local custom packs can be created, save valid wrestlers, reject base/custom ID collisions, and skip invalid custom entries on load.
- Repository merge includes valid Local Custom wrestlers in Exhibition and excludes invalid ones.
- Creator preview and validation-panel adapters expose stat, move, appearance, and validation state for the UI.

## Planned Coverage

- Golden deterministic event-log snapshots for longer CPU-vs-CPU simulations.
- Statistical balance tests across larger seed sets.
- Broader player-vs-CPU scenario tests for multi-command sequences.
- Broader in-editor Creator Mode interaction checks once the Godot binary is available on PATH.

## Godot Limitation

The Phase C/D/E/F/G/H/I test mirrors run in Node because `godot`/`godot4` is not available on shell PATH. The Codex Godot MCP smoke run is used for parser/runtime checks when available.
