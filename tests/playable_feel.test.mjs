import assert from 'node:assert/strict';
import test from 'node:test';
import { runBatchRows, runCpuMatch } from '../tools/validation/ai_harness.mjs';
import { endMatch } from '../tools/validation/referee_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';
import {
  buildAnimationPose,
  buildEventFeedback,
  buildHudData,
  buildMovePresentationBinding,
  buildResultSummary,
  createInputBuffer,
  createMatchSetup,
  createPlayableState,
  cycleSetupSelection,
  executePlayerCommand,
  feedbackReasonForPlayerResult,
  grappleTimingQuality,
  mapMenuInput,
  prioritizeFeedbackEvents,
  restartFromSetup,
  stepPlayableState,
  swapSetupMode
} from '../tools/validation/playable_harness.mjs';

test('input buffer consumes buffered action once and expires after configured frames', () => {
  const buffer = createInputBuffer({ windowFrames: 4 });

  buffer.push('strike_light', 10);
  assert.equal(buffer.consume('strike_light', 12), true);
  assert.equal(buffer.consume('strike_light', 12), false);

  buffer.push('grapple', 20);
  assert.equal(buffer.consume('grapple', 25), false);
});

test('input buffer can retain invalid actions briefly for soon-valid contexts', () => {
  const buffer = createInputBuffer({ windowFrames: 6, retainInvalidFrames: 3 });
  buffer.push('pin_context', 100);

  assert.equal(buffer.consumeOrRetain('pin_context', 101, { valid: false, mayBecomeValid: true }), false);
  assert.equal(buffer.consumeOrRetain('pin_context', 103, { valid: true }), true);
});

test('strong modifier affects the next grapple or move command', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 801, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.wrestlers[0].position = { x: 48, y: 35 };
  state.wrestlers[1].position = { x: 52, y: 35 };
  state.wrestlers[0].momentum = 35;
  state.wrestlers[0].stamina = 95;
  state.elapsedSeconds = 260;
  state.matchStage = 'mid';

  const result = executePlayerCommand(state, 'mara_vale', 'kade_summit', {
    actions: ['grapple'],
    strongModifier: true,
    moveVector: { x: 0, y: 0 }
  });

  assert.equal(['strong_grapple_move', 'signature_move', 'finisher_move'].includes(result.actionId), true);
});

test('invalid player action produces a readable feedback reason', () => {
  assert.equal(feedbackReasonForPlayerResult('too_far'), 'Too far away');
  assert.equal(feedbackReasonForPlayerResult('defender_not_pin_eligible'), 'Opponent is not grounded');
  assert.equal(feedbackReasonForPlayerResult('match_inactive'), 'Match is already over');
});

test('grapple timing input maps frame offset to clamped timing quality', () => {
  const perfect = grappleTimingQuality({ windowStartFrame: 100, perfectFrame: 108, windowEndFrame: 116, inputFrame: 108 });
  const early = grappleTimingQuality({ windowStartFrame: 100, perfectFrame: 108, windowEndFrame: 116, inputFrame: 101 });
  const missed = grappleTimingQuality({ windowStartFrame: 100, perfectFrame: 108, windowEndFrame: 116, inputFrame: 140 });

  assert.equal(perfect, 1);
  assert.equal(early > 0 && early < perfect, true);
  assert.equal(missed, 0);
});

test('grapple timing quality clamps malformed windows safely', () => {
  assert.equal(grappleTimingQuality({ windowStartFrame: 10, perfectFrame: 10, windowEndFrame: 10, inputFrame: 10 }), 1);
  assert.equal(grappleTimingQuality({ windowStartFrame: 20, perfectFrame: 25, windowEndFrame: 30, inputFrame: -200 }), 0);
});

test('animation bridge maps neutral and movement states', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 802, playerId: 'mara_vale', cpuId: 'kade_summit' });

  assert.equal(buildAnimationPose(state, 'mara_vale').poseKey, 'idle');
  state.wrestlers[0].currentState = 'moving';
  assert.equal(buildAnimationPose(state, 'mara_vale').poseKey, 'walk');
});

test('animation bridge maps move startup impact and recovery states', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 803, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.wrestlers[0].currentMoveId = 'snap_hip_toss';

  state.wrestlers[0].currentState = 'move_startup';
  assert.equal(buildAnimationPose(state, 'mara_vale').phase, 'startup');
  state.wrestlers[0].currentState = 'move_impact';
  assert.equal(buildAnimationPose(state, 'mara_vale').impactCue, 'impact_light_slam');
  state.wrestlers[0].currentState = 'move_recovery';
  assert.equal(buildAnimationPose(state, 'mara_vale').phase, 'recovery');
});

test('move presentation binding uses authored animation fields with fallbacks', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const move = content.moves.find((item) => item.id === 'snap_hip_toss');
  const binding = buildMovePresentationBinding(move);

  assert.equal(binding.attackerAnimation, 'grapple/snap_hip_toss_attacker');
  assert.equal(binding.fallbackAnimation, 'grapple/basic_throw');
  assert.equal(binding.impactCue, 'impact_light_slam');
});

test('event feedback prioritizes match end over minor events', () => {
  const events = [
    { frame: 10, type: 'movement', message: 'move' },
    { frame: 11, type: 'strike_miss', message: 'miss' },
    { frame: 12, type: 'match_end', message: 'winner' }
  ];

  assert.equal(prioritizeFeedbackEvents(events)[0].type, 'match_end');
  assert.equal(buildEventFeedback(events).feed[0].text, 'winner');
});

test('HUD adapter exposes normal and debug mode data', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 804, playerId: 'mara_vale', cpuId: 'kade_summit' });

  const normal = buildHudData(state);
  const debug = buildHudData(state, { debug: true });

  assert.equal(normal.wrestlers[0].style, 'technician');
  assert.equal(normal.lastMajorEvent.type, 'match_start');
  assert.equal(Boolean(debug.debug.referee), true);
});

test('match setup cycles wrestler selection and preserves unique sides', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const setup = createMatchSetup(content, { playerId: 'mara_vale', opponentId: 'kade_summit' });

  cycleSetupSelection(setup, 'player', 1);
  assert.notEqual(setup.playerId, 'mara_vale');
  assert.notEqual(setup.playerId, setup.opponentId);
});

test('match setup can swap mode', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const setup = createMatchSetup(content, {});

  swapSetupMode(setup);
  assert.equal(setup.mode, 'cpu_vs_cpu_debug');
  swapSetupMode(setup);
  assert.equal(setup.mode, 'player_vs_cpu');
});

test('result adapter reads real MatchResult data and important event counts', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 805, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.eventLog.push({ frame: 1, type: 'pin_start', actorId: 'mara_vale', targetId: 'kade_summit', moveId: null, message: 'cover' });
  endMatch(state, 'mara_vale', 'kade_summit', 'pinfall', 'snap_hip_toss', 'test finish');

  const summary = buildResultSummary(state);

  assert.equal(summary.finishType, 'pinfall');
  assert.equal(summary.pins, 1);
  assert.equal(summary.winnerId, 'mara_vale');
});

test('pause state prevents simulation step', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 806, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.paused = true;

  const result = stepPlayableState(state, { actions: ['strike_light'], moveVector: { x: 0, y: 0 } }, 18);

  assert.equal(result.advanced, false);
  assert.equal(state.frame, 0);
});

test('restart from setup preserves selected wrestlers and seed', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const setup = createMatchSetup(content, { playerId: 'soren_pike', opponentId: 'orion_mercer', seed: 902, mode: 'cpu_vs_cpu_debug' });
  const state = createPlayableState(content, { seed: 1, playerId: 'mara_vale', cpuId: 'kade_summit' });

  const restarted = restartFromSetup(content, state, setup);

  assert.equal(restarted.seed, 902);
  assert.equal(restarted.playerId, 'soren_pike');
  assert.equal(restarted.cpuId, 'orion_mercer');
  assert.equal(restarted.mode, 'cpu_vs_cpu_debug');
});

test('controller and menu action abstraction maps confirm and cancel', () => {
  const mapped = mapMenuInput({ pressed: ['menu_down'], justPressed: ['menu_confirm', 'menu_cancel'] });

  assert.equal(mapped.navigate.y, 1);
  assert.equal(mapped.confirm, true);
  assert.equal(mapped.cancel, true);
});

test('batch sim after pacing tuning remains deterministic', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const first = runBatchRows(content, { matches: 3, seed: 930, frames: 900 });
  const second = runBatchRows(content, { matches: 3, seed: 930, frames: 900 });

  assert.deepEqual(first.map((row) => row.digest), second.map((row) => row.digest));
});

test('CPU-vs-CPU mode still produces a valid digest', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const digest = runCpuMatch(content, { seed: 931, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit', maxFrames: 1200, rulesOverride: { timeLimitSeconds: 20 } });

  assert.equal(Boolean(digest.finishType), true);
  assert.equal(digest.totalEvents > 0, true);
});

test('Player-vs-CPU startup remains valid', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 932, playerId: 'mara_vale', cpuId: 'kade_summit' });

  assert.equal(state.mode, 'player_vs_cpu');
  assert.equal(state.controllerOwnership.mara_vale, 'player');
  assert.equal(state.matchActive, true);
});
