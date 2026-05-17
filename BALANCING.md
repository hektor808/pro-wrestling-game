# Balancing

## Philosophy

Matches should produce readable arcs:

- Early: weak moves, movement, safe control, and low pin danger.
- Mid: medium moves, stamina pressure, limb targeting, and rising crowd heat.
- Late: signatures, finishers, near falls, exhaustion, and comeback logic.

Styles should remain distinct. A powerhouse should not solve the match the same way as a technician or high-flyer.

## Current Tunables

- Wrestler stats and AI personality in `data/wrestlers/base_roster.json`.
- Move damage, stamina cost, timing, risk, and AI metadata in `data/moves/base_moves.json`.
- Ring geometry in `data/arenas/base_arenas.json`.
- Runtime model constants in `src/Core/StaminaModel.gd`, `src/Core/MomentumModel.gd`, `src/Core/SpiritModel.gd`, and `src/Core/WrestlerState.gd`.
- Grapple constants in `src/Combat/GrappleResolver.gd`.
- Strike hit chance in `src/Combat/StrikeResolver.gd`.
- Reversal chance in `src/Combat/ReversalResolver.gd`.
- Pinfall scoring in `src/Rules/PinfallResolver.gd`.
- Submission pressure and tap chance in `src/Rules/SubmissionResolver.gd`.
- Rope-break thresholds from ring geometry and `src/Rules/RopeBreakResolver.gd`.
- AI action weights in `src/AI/AiActionLibrary.gd`.
- AI utility scoring in `src/AI/AiUtilityEvaluator.gd`.
- AI move scoring in `src/AI/AiMoveSelector.gd`.
- Player command execution tuning in `src/Input/PlayerCommandExecutor.gd`.
- HUD/debug readability and status surfacing in `src/Presentation/HudController.gd` and `src/Presentation/DebugOverlay.gd`.
- CPU-vs-CPU digest and rating proxy in `tools/validation/ai_harness.mjs`.
- Batch balance report thresholds in `tools/validation/content_authoring.mjs`.
- Custom wrestler stat budgets and warnings in `src/Creator/StatBudgetModel.gd`, `src/Creator/WrestlerDraftValidator.gd`, and `tools/validation/creator_workflow.mjs`.

## Grapple Formula

The timing contest weighs timing first, then grapple/chain/counter stats, stamina percent, momentum, style affinity, weight class, and bounded seeded noise. Momentum helps but does not guarantee advantage; excellent defender timing and counter stats can still reverse or break a lockup.

## Combat Event Debugging

Combat events include structured fields for actor, target, move ID, state before/after, stamina before/after, momentum before/after, damage delta, result, and debug payload. These payloads are intended for HUD overlays and batch balance reports.

## Referee Tuning

Pin danger is intentionally state-driven. Early healthy covers should reach one or two at most, while late-match finishers, exhausted defenders, and accumulated head/torso damage can push the pin score toward a three-count. High spirit and resilience can still create near falls, especially after the two-count.

Submission danger rises over repeated pressure ticks. Limb damage matters most when the hold targets that limb, while spirit, stamina, toughness, resilience, and rope awareness keep fresh defenders alive. Rope proximity currently triggers immediate breaks when rules allow it; future tuning can add crawl speed and attacker-control contests.

## Utility AI Tuning

The Phase E AI scores high-level intents rather than picking randomly. Distance drives approach, strikes, and grapples; low stamina pushes recovery and spacing; momentum and finish-window state raise strong move, signature, finisher, pin, and submission utility. Wrestler style and personality data bias decisions so brawlers favor strikes, technicians and shooters favor control/submissions, powerhouses favor strong grapples when stamina allows, and tricksters gain more value from spacing and taunts.

Move selection is separately scored from action selection. Candidates are filtered by authored movesets and move requirements, then ranked by damage, stamina cost, momentum gain, setup metadata, target body damage, AI metadata, style affinity, match stage, and last-move repetition.

The current match rating proxy is debug-only. It rewards duration, near falls, reversals, submission drama, move variety, momentum/crowd heat, and a clean finish. It is useful for batch comparison, not final presentation scoring.

## Playable Slice Tuning

Phase F routes player commands through the same combat, move, and referee services as AI. That means player balance is mostly governed by the existing combat tunables rather than a separate presentation shortcut. `PlayerCommandExecutor.gd` only chooses practical defaults: light strikes use authored strike moves when possible, grapple commands select weak/medium/strong candidates based on modifier and move availability, and context commands ask the referee to validate pins/submissions.

HUD and debug overlays are intentionally direct. They expose stamina, momentum, spirit, body damage, current state, AI reasons, referee state, seed, and event-log tail so tuning sessions can quickly connect player feel to simulation state.

## Phase G Pacing Pass

The first game-feel tuning pass nudges CPU matches away from reversal loops without flattening style identity. Heavy strikes and medium/strong grapple move utilities were raised slightly, standalone grapple initiation was reduced, and pin/submission attempts gained a small base increase. AI defender timing in grapple contests was softened so cleanly selected moves resolve more often, while timing and counter stats still matter.

This is intentionally conservative. Draws remain possible, and the batch runner still produces a mix of time-limit draws, pinfalls, and submissions across seeds. Larger balance reports should tune reversal frequency, finish urgency, and near-fall rates before finalizing match lengths.

## Batch Simulation

Run:

```powershell
npm.cmd run sim:batch
npm.cmd run balance:report
```

The current batch runner is AI-driven and deterministic. It runs CPU-vs-CPU matches through the utility AI, combat, and referee mirrors, then reports seed, winner, finish type, duration, event counts, top moves, and rating proxy values. Use it to compare tuning changes before touching presentation.

`balance:report` expands that into JSON and CSV under `reports/`. The report includes matchup rows, win rate by wrestler, finish distribution, average and median duration, near falls, rope breaks, submission and pin attempt rates, move frequency, reversal frequency, draw rate, style-vs-style outcomes, rating proxy averages, and outlier flags.

Current warning thresholds are intentionally conservative:

- Too short: under 90 seconds.
- Too long: over 12 minutes.
- Excessive reversals: more than 18.
- Low action rate: fewer than 0.08 meaningful actions per second.
- High draw rate: configurable, default 35 percent.
- Move spam: one move above 35 percent of tracked move events.
- Excessive pin attempts: more than 8 per match.
- Excessive submission attempts: more than 6 per match.

Warnings are reporting signals only. They do not automatically change content or balance constants.

## Custom Wrestler Balance

Creator Mode uses a recommended stat budget window rather than hard-capping every draft. Invalid stat ranges still block saving, but over-budget fictional wrestlers produce warnings so local creators can intentionally build bosses, tournament hazards, or test cases without altering base roster files.

Balance reports include any valid custom wrestlers once they are merged into the roster source used by the report harness. Treat custom-heavy reports as separate tuning runs from base-roster reports, because extreme local stats can skew win rates, finish distribution, and move frequency.
