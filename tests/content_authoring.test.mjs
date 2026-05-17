import assert from 'node:assert/strict';
import test from 'node:test';
import { runBatchRows } from '../tools/validation/ai_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';
import {
  buildArenaRepository,
  buildBalanceReport,
  balanceReportCsv,
  buildContentToolsSummary,
  buildExhibitionSetup,
  buildMoveRepository,
  buildPresentationBindingRepository,
  buildRosterRepository,
  buildRulesRepository,
  buildRulesSummary,
  buildWrestlerDetail,
  cycleExhibitionSelection,
  exportWrestlerJson,
  importWrestlerJson,
  loadAuthoringContent,
  resolveImpactCue,
  resolvePosePreset,
  validateContentManifests,
  validatePresentationData
} from '../tools/validation/content_authoring.mjs';

test('content manifest validates required fields', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const result = validateContentManifests([authoring.manifest]);

  assert.equal(result.valid, true);
  assert.equal(authoring.manifest.id, 'ringcraft_base');
  assert.equal(authoring.manifest.files.wrestlers.includes('data/wrestlers/base_roster.json'), true);
});

test('content loader rejects duplicate content pack ids', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const result = validateContentManifests([authoring.manifest, { ...authoring.manifest }]);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Duplicate content pack id: ringcraft_base/);
});

test('content manifest reports unsupported schema and dependency warnings', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const dependencyManifest = {
    ...authoring.manifest,
    id: 'dependent_pack',
    schemaVersion: 2,
    dependencies: ['missing_pack']
  };
  const result = validateContentManifests([dependencyManifest]);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /unsupported schemaVersion: 2/);
  assert.match(result.warnings.join('\n'), /depends on missing_pack/);
});

test('roster and move repositories list base content', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const roster = buildRosterRepository(content.wrestlers);
  const moves = buildMoveRepository(content.moves);

  assert.equal(roster.list().length, 8);
  assert.equal(moves.list().length, 24);
  assert.equal(roster.get('mara_vale').name, 'Mara Vale');
  assert.equal(moves.has('snap_hip_toss'), true);
});

test('rules and arena repositories expose default selections and fallbacks', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const arenas = buildArenaRepository(content.arenas);
  const rules = buildRulesRepository(content.rules);

  assert.equal(arenas.list()[0].id, 'foundry_hall');
  assert.equal(rules.get('standard_singles').id, 'standard_singles');
  assert.equal(arenas.get('unknown_arena').id, arenas.getFallback().id);
  assert.equal(rules.get('unknown_ruleset').id, rules.getFallback().id);
});

test('presentation binding exists or falls back for every base move', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const repository = buildPresentationBindingRepository(authoring.presentation);

  for (const move of content.moves) {
    const binding = repository.get(move.id);
    assert.equal(binding.moveId === move.id || binding.id === 'fallback_grapple', true);
    assert.equal(Boolean(binding.impactCueId), true);
  }
});

test('presentation binding repository lists specific bindings without fallback row', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const repository = buildPresentationBindingRepository(authoring.presentation);
  const listed = repository.list();

  assert.equal(listed.length, 24);
  assert.equal(listed.some((binding) => binding.moveId === '*'), false);
  assert.equal(repository.getFallback().id, 'fallback_grapple');
});

test('presentation validator reports unknown move, pose, and impact cue ids', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const invalid = structuredClone(authoring.presentation);
  invalid.movePresentationBindings.push({
    moveId: 'unknown_move',
    attackerAnimationKey: 'x',
    defenderAnimationKey: 'x',
    startupPose: 'missing_pose',
    executionPose: 'move_execution',
    impactPose: 'move_impact',
    recoveryPose: 'move_recovery',
    defenderSellPose: 'sell_light',
    impactCueId: 'missing_cue',
    fallbackBindingId: 'fallback_grapple'
  });

  const result = validatePresentationData(invalid, content.moves);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /unknown move id: unknown_move/);
  assert.match(result.errors.join('\n'), /unknown pose preset id: missing_pose/);
  assert.match(result.errors.join('\n'), /unknown impact cue id: missing_cue/);
});

test('presentation validator reports unknown fallback binding id', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const invalid = structuredClone(authoring.presentation);
  invalid.movePresentationBindings[1].fallbackBindingId = 'missing_fallback_binding';

  const result = validatePresentationData(invalid, content.moves);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /unknown fallback binding id: missing_fallback_binding/);
});

test('presentation validator reports unknown pose fallback id', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const invalid = structuredClone(authoring.presentation);
  invalid.posePresets[1].fallbackPoseId = 'missing_pose_fallback';

  const result = validatePresentationData(invalid, content.moves);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /unknown fallback pose id: missing_pose_fallback/);
});

test('pose preset and impact cue fallbacks resolve safely', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));

  assert.equal(resolvePosePreset(authoring.presentation, 'missing_pose').id, 'idle');
  assert.equal(resolveImpactCue(authoring.presentation, 'missing_cue').id, 'light_hit');
});

test('impact cue fallback preserves authored cue fields', async () => {
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const cue = resolveImpactCue(authoring.presentation, 'finisher_impact');

  assert.equal(cue.floatingText, 'Finish!');
  assert.equal(cue.screenShakeIntensity > 0.5, true);
});

test('exhibition menu cycles wrestler arena and rules selections', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const setup = buildExhibitionSetup(content);

  cycleExhibitionSelection(setup, 'player', 1);
  cycleExhibitionSelection(setup, 'arena', 1);
  cycleExhibitionSelection(setup, 'rules', 1);

  assert.notEqual(setup.playerId, setup.opponentId);
  assert.equal(Boolean(setup.arenaId), true);
  assert.equal(Boolean(setup.rulesetId), true);
});

test('exhibition menu cycles mode and seed deterministically', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const setup = buildExhibitionSetup(content, { seed: 44, mode: 'player_vs_cpu' });

  cycleExhibitionSelection(setup, 'mode', 1);
  cycleExhibitionSelection(setup, 'seed', -1);

  assert.equal(setup.mode, 'cpu_vs_cpu_debug');
  assert.equal(setup.seed, 43);
});

test('wrestler detail and rules summary adapters expose authored data', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const detail = buildWrestlerDetail(content, 'mara_vale');
  const summary = buildRulesSummary(content, 'standard_singles');

  assert.equal(detail.style, 'technician');
  assert.equal(Boolean(detail.bio), true);
  assert.equal(Boolean(detail.signatureName), true);
  assert.equal(summary.winByPinfall, true);
  assert.equal(summary.ropeBreaks, true);
});

test('export wrestler by id returns valid JSON', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const exported = exportWrestlerJson(content, 'mara_vale');
  const parsed = JSON.parse(exported);

  assert.equal(parsed.id, 'mara_vale');
  assert.equal(parsed.schemaVersion, 1);
});

test('import validator rejects missing required wrestler fields', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const result = importWrestlerJson(content, JSON.stringify({ id: 'new_wrestler' }));

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /missing required field: name/);
});

test('import validator rejects invalid stat range and unknown move ids', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const sample = structuredClone(content.wrestlers[0]);
  sample.id = 'custom_bad';
  sample.stats.strength = 140;
  sample.moveset.weak = ['missing_move'];

  const result = importWrestlerJson(content, JSON.stringify(sample));

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /stats.strength must be between 0 and 100/);
  assert.match(result.errors.join('\n'), /unknown move id: missing_move/);
});

test('import validator rejects duplicate id unless override flag is explicit', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const exported = exportWrestlerJson(content, 'mara_vale');
  const duplicate = importWrestlerJson(content, exported);
  const allowed = importWrestlerJson(content, exported, { allowDuplicate: true });

  assert.equal(duplicate.valid, false);
  assert.match(duplicate.errors.join('\n'), /id already exists: mara_vale/);
  assert.equal(allowed.valid, true);
});

test('content tools summary reports packs counts and validation status', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const summary = buildContentToolsSummary(content, authoring);

  assert.equal(summary.contentPacks.length, 1);
  assert.equal(summary.counts.wrestlers, 8);
  assert.equal(summary.counts.presentationBindings, 24);
  assert.equal(summary.validation.valid, true);
});

test('content tools summary keeps import and export actions disabled for future UI', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const authoring = await loadAuthoringContent(new URL('../', import.meta.url));
  const summary = buildContentToolsSummary(content, authoring);

  assert.equal(summary.actions.every((action) => action.enabled === false), true);
  assert.equal(summary.actions.some((action) => action.id === 'export_wrestler'), true);
  assert.equal(summary.actions.some((action) => action.id === 'import_wrestler'), true);
});

test('balance report is deterministic and includes distributions', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const rows = runBatchRows(content, { matches: 4, seed: 950, frames: 1200 });
  const first = buildBalanceReport(rows, { seed: 950 });
  const second = buildBalanceReport(rows, { seed: 950 });

  assert.deepEqual(first, second);
  assert.equal(Boolean(first.finishDistribution.time_limit_draw >= 0), true);
  assert.equal(first.averageDurationSeconds > 0, true);
  assert.equal(Array.isArray(first.moveFrequency), true);
});

test('balance report includes style outcomes and pacing outlier buckets', () => {
  const rows = [
    { seed: 1, wrestlerA: 'a', wrestlerB: 'b', winner: 'a', isDraw: false, finishType: 'pinfall', durationSeconds: 20, reversals: 2, totalEvents: 5, topMoves: [{ moveId: 'snap_hip_toss', count: 10 }], matchRatingProxy: 50, nearFalls: 1, ropeBreaks: 0, submissions: 0, pinAttempts: 1 },
    { seed: 2, wrestlerA: 'c', wrestlerB: 'd', winner: 'd', isDraw: false, finishType: 'submission', durationSeconds: 900, reversals: 90, totalEvents: 10, topMoves: [], matchRatingProxy: 60, nearFalls: 0, ropeBreaks: 1, submissions: 2, pinAttempts: 0 }
  ];
  const report = buildBalanceReport(rows, { excessiveReversals: 20, moveSpamThreshold: 4, lowActionRate: 1, tooShortSeconds: 30, tooLongSeconds: 800 });

  assert.equal(report.styleVsStyleOutcomes.a_vs_b, 1);
  assert.equal(report.outliers.tooShort[0].seed, 1);
  assert.equal(report.outliers.tooLong[0].seed, 2);
  assert.equal(report.outliers.excessiveReversals[0].seed, 2);
  assert.equal(report.outliers.repeatedMoveUse[0].moveId, 'snap_hip_toss');
});

test('balance report CSV includes headline metrics and finish rows', () => {
  const report = buildBalanceReport([
    { wrestlerA: 'a', wrestlerB: 'b', winner: 'a', isDraw: false, finishType: 'pinfall', durationSeconds: 60, reversals: 0, totalEvents: 20, topMoves: [], matchRatingProxy: 42 }
  ]);
  const csv = balanceReportCsv(report);

  assert.match(csv, /averageDurationSeconds,60/);
  assert.match(csv, /finish:pinfall,1/);
});

test('balance report flags excessive draw rate when threshold exceeded', () => {
  const rows = [
    { wrestlerA: 'a', wrestlerB: 'b', isDraw: true, finishType: 'time_limit_draw', durationSeconds: 60, reversals: 1, totalEvents: 10, topMoves: [], matchRatingProxy: 10 },
    { wrestlerA: 'c', wrestlerB: 'd', isDraw: true, finishType: 'time_limit_draw', durationSeconds: 60, reversals: 1, totalEvents: 10, topMoves: [], matchRatingProxy: 10 }
  ];
  const report = buildBalanceReport(rows, { drawRateWarning: 0.25 });

  assert.equal(report.warnings.some((warning) => warning.includes('Draw rate')), true);
});

test('existing playable batch startup remains valid through repositories', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const roster = buildRosterRepository(content.wrestlers);
  const moves = buildMoveRepository(content.moves);
  const arenas = buildArenaRepository(content.arenas);
  const rules = buildRulesRepository(content.rules);

  assert.equal(Boolean(roster.get('mara_vale').id), true);
  assert.equal(Boolean(moves.getFallback().id), true);
  assert.equal(Boolean(arenas.getFallback().id), true);
  assert.equal(Boolean(rules.getFallback().id), true);
});
