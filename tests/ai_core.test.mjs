import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBlackboard,
  createAiMatchState,
  evaluateActions,
  runBatchRows,
  runCpuMatch,
  selectMoveForAction,
  tickAiController
} from '../tools/validation/ai_harness.mjs';
import { endMatch } from '../tools/validation/referee_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';

test('AI approaches when opponent is far', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 501, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[0].position = { x: 12, y: 35 };
  state.wrestlers[1].position = { x: 88, y: 35 };

  const decision = tickAiController(state, 'mara_vale', 'kade_summit');

  assert.equal(decision.chosenAction.id, 'approach');
  assert.equal(state.wrestlers[0].position.x > 12, true);
});

test('AI chooses a close-range attack when opponent is close', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 502, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  state.wrestlers[0].position = { x: 48, y: 35 };
  state.wrestlers[1].position = { x: 52, y: 35 };

  const decision = tickAiController(state, 'veda_flint', 'mara_vale');

  assert.equal(['light_strike', 'heavy_strike', 'initiate_grapple', 'weak_grapple_move'].includes(decision.chosenAction.id), true);
  assert.equal(state.eventLog.some((event) => event.type === 'ai_decision'), true);
});

test('AI reduces strong move utility when stamina is low', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const fresh = createAiMatchState(content, { seed: 503, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  const tired = createAiMatchState(content, { seed: 503, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  fresh.matchStage = 'mid';
  tired.matchStage = 'mid';
  tired.wrestlers[0].stamina = 12;

  const freshScore = actionById(evaluateActions(fresh, buildBlackboard(fresh, 'kade_summit', 'mara_vale')).actions, 'strong_grapple_move').utility;
  const tiredScore = actionById(evaluateActions(tired, buildBlackboard(tired, 'kade_summit', 'mara_vale')).actions, 'strong_grapple_move').utility;

  assert.equal(tiredScore < freshScore, true);
});

test('AI increases recovery and spacing utility when stamina is low', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const fresh = createAiMatchState(content, { seed: 504, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  const tired = createAiMatchState(content, { seed: 504, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  tired.wrestlers[0].stamina = 10;

  const freshRecovery = actionById(evaluateActions(fresh, buildBlackboard(fresh, 'kade_summit', 'mara_vale')).actions, 'recover_space').utility;
  const tiredRecovery = actionById(evaluateActions(tired, buildBlackboard(tired, 'kade_summit', 'mara_vale')).actions, 'recover_space').utility;

  assert.equal(tiredRecovery > freshRecovery, true);
});

test('AI increases pin utility when opponent is grounded and damaged', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const neutral = createAiMatchState(content, { seed: 505, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });
  const vulnerable = createAiMatchState(content, { seed: 505, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });
  vulnerable.wrestlers[1].isGrounded = true;
  vulnerable.wrestlers[1].currentState = 'grounded';
  vulnerable.wrestlers[1].bodyDamage.head = 70;
  vulnerable.wrestlers[1].bodyDamage.torso = 70;
  vulnerable.wrestlers[1].stamina = 18;
  vulnerable.wrestlers[0].pinSetupScore = 60;

  const neutralPin = actionById(evaluateActions(neutral, buildBlackboard(neutral, 'orion_mercer', 'kade_summit')).actions, 'attempt_pin').utility;
  const vulnerablePin = actionById(evaluateActions(vulnerable, buildBlackboard(vulnerable, 'orion_mercer', 'kade_summit')).actions, 'attempt_pin').utility;

  assert.equal(vulnerablePin > neutralPin + 20, true);
});

test('AI increases submission utility when target body part is damaged', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const fresh = createAiMatchState(content, { seed: 506, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  const damaged = createAiMatchState(content, { seed: 506, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  for (const state of [fresh, damaged]) {
    state.wrestlers[1].isGrounded = true;
    state.wrestlers[1].currentState = 'grounded';
    state.wrestlers[0].submissionSetupScore = 35;
  }
  damaged.wrestlers[1].bodyDamage.leftLeg = 80;
  damaged.wrestlers[1].bodyDamage.rightLeg = 76;

  const freshSub = actionById(evaluateActions(fresh, buildBlackboard(fresh, 'soren_pike', 'kade_summit')).actions, 'attempt_submission').utility;
  const damagedSub = actionById(evaluateActions(damaged, buildBlackboard(damaged, 'soren_pike', 'kade_summit')).actions, 'attempt_submission').utility;

  assert.equal(damagedSub > freshSub, true);
});

test('AI prefers finisher or signature in finish window', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 507, wrestlerA: 'tavi_rowan', wrestlerB: 'mara_vale' });
  state.matchStage = 'late';
  state.elapsedSeconds = 720;
  state.wrestlers[0].momentum = 92;
  state.wrestlers[0].stamina = 88;
  state.wrestlers[1].stamina = 12;
  state.wrestlers[1].spirit = 18;
  state.wrestlers[1].bodyDamage.head = 80;
  state.wrestlers[1].bodyDamage.torso = 75;

  const decision = evaluateActions(state, buildBlackboard(state, 'tavi_rowan', 'mara_vale'));

  assert.equal(['finisher_move', 'signature_move', 'attempt_pin'].includes(decision.chosenAction.id), true);
});

test('AI avoids actions after match end', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 508, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  endMatch(state, 'veda_flint', 'mara_vale', 'pinfall', 'spinning_elbow_cut', 'test finish');

  const decision = tickAiController(state, 'veda_flint', 'mara_vale');

  assert.equal(decision.chosenAction.id, 'no_op');
  assert.equal(decision.reason.includes('match is ended'), true);
});

test('AI move selector rejects invalid and unknown moves', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const invalid = createAiMatchState(content, { seed: 509, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  invalid.wrestlers[0].stamina = 3;
  const invalidPick = selectMoveForAction(invalid, buildBlackboard(invalid, 'mara_vale', 'kade_summit'), 'weak_grapple_move');

  const unknown = createAiMatchState(content, { seed: 510, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  unknown.wrestlers[0].definition.moveset.weak = ['not_a_move'];
  const unknownPick = selectMoveForAction(unknown, buildBlackboard(unknown, 'mara_vale', 'kade_summit'), 'weak_grapple_move');

  assert.equal(invalidPick.selectedMoveId, null);
  assert.equal(invalidPick.rejected.some((item) => item.reason.includes('min_stamina')), true);
  assert.equal(unknownPick.selectedMoveId, null);
  assert.equal(unknownPick.rejected.some((item) => item.reason.includes('unknown')), true);
});

test('AI debug output includes chosen action and reason', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 511, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });

  const decision = tickAiController(state, 'mara_vale', 'kade_summit');

  assert.equal(typeof decision.chosenAction.id, 'string');
  assert.equal(typeof decision.reason, 'string');
  assert.equal(decision.reason.length > 12, true);
  assert.equal(Array.isArray(decision.topAlternatives), true);
});

test('CPU-vs-CPU match with same seed produces same digest', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));

  const first = runCpuMatch(content, { seed: 512, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit', maxFrames: 2400 });
  const second = runCpuMatch(content, { seed: 512, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit', maxFrames: 2400 });

  assert.deepEqual(first.digest, second.digest);
});

test('CPU-vs-CPU match ends by pin submission or draw within max frames', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));

  const result = runCpuMatch(content, {
    seed: 513,
    wrestlerA: 'orion_mercer',
    wrestlerB: 'kade_summit',
    maxFrames: 3600,
    rulesOverride: { timeLimitSeconds: 45 }
  });

  assert.equal(['pinfall', 'submission', 'time_limit_draw'].includes(result.finishType), true);
  assert.equal(result.durationFrames <= 3600, true);
});

test('AI batch sim returns deterministic rows', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));

  const first = runBatchRows(content, { matches: 4, seed: 600, frames: 1800 });
  const second = runBatchRows(content, { matches: 4, seed: 600, frames: 1800 });

  assert.deepEqual(first, second);
  assert.equal(first.length, 4);
  assert.equal(first.every((row) => row.finishType), true);
});

test('AI movement keeps wrestlers inside ring bounds', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createAiMatchState(content, { seed: 514, wrestlerA: 'rio_zephyr', wrestlerB: 'niko_vex' });
  state.wrestlers[0].position = { x: 1, y: 1 };
  state.wrestlers[1].position = { x: 99, y: 69 };

  for (let index = 0; index < 80; index += 1) {
    tickAiController(state, 'rio_zephyr', 'niko_vex');
  }

  assert.equal(state.wrestlers[0].position.x >= 0 && state.wrestlers[0].position.x <= state.ring.width, true);
  assert.equal(state.wrestlers[0].position.y >= 0 && state.wrestlers[0].position.y <= state.ring.depth, true);
});

test('repetition penalty reduces same-action spam', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const clean = createAiMatchState(content, { seed: 515, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  const repeated = createAiMatchState(content, { seed: 515, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  repeated.aiMemory.veda_flint = { lastAction: 'light_strike', lastActionFrame: 0, repeatCount: 3 };

  const cleanScore = actionById(evaluateActions(clean, buildBlackboard(clean, 'veda_flint', 'mara_vale')).actions, 'light_strike').utility;
  const repeatedScore = actionById(evaluateActions(repeated, buildBlackboard(repeated, 'veda_flint', 'mara_vale')).actions, 'light_strike').utility;

  assert.equal(repeatedScore < cleanScore, true);
});

test('style affects action preference', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const brawler = createAiMatchState(content, { seed: 516, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  const technician = createAiMatchState(content, { seed: 516, wrestlerA: 'mara_vale', wrestlerB: 'veda_flint' });
  const powerhouse = createAiMatchState(content, { seed: 516, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  for (const state of [brawler, technician, powerhouse]) {
    state.matchStage = 'mid';
    state.wrestlers[0].stamina = 85;
    state.wrestlers[0].momentum = 55;
  }

  const brawlerActions = evaluateActions(brawler, buildBlackboard(brawler, 'veda_flint', 'mara_vale')).actions;
  const technicianActions = evaluateActions(technician, buildBlackboard(technician, 'mara_vale', 'veda_flint')).actions;
  const powerhouseActions = evaluateActions(powerhouse, buildBlackboard(powerhouse, 'kade_summit', 'mara_vale')).actions;

  assert.equal(actionById(brawlerActions, 'light_strike').utility > actionById(brawlerActions, 'weak_grapple_move').utility, true);
  assert.equal(actionById(technicianActions, 'attempt_submission').utility + actionById(technicianActions, 'medium_grapple_move').utility > actionById(technicianActions, 'heavy_strike').utility * 1.5, true);
  assert.equal(actionById(powerhouseActions, 'strong_grapple_move').utility > actionById(powerhouseActions, 'light_strike').utility, true);
});

function actionById(actions, id) {
  const action = actions.find((item) => item.id === id);
  assert.notEqual(action, undefined, `missing AI action ${id}`);
  return action;
}
