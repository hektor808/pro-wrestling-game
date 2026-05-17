import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveStrike } from '../tools/validation/combat_harness.mjs';
import {
  checkCountOut,
  checkTimeLimit,
  createRefereeState,
  endMatch,
  getRefereeDebugInfo,
  startPin,
  startSubmission,
  updatePin,
  updateSubmission
} from '../tools/validation/referee_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';

test('pin attempt rejects if defender is not grounded or eligible', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 201, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });

  const result = startPin(state, 'mara_vale', 'kade_summit', 'snap_hip_toss');

  assert.equal(result.started, false);
  assert.equal(result.reason, 'defender_not_pin_eligible');
  assert.equal(state.activePin, null);
});

test('pin attempt starts if defender is grounded and rules allow pinfall', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 202, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';

  const result = startPin(state, 'mara_vale', 'kade_summit', 'front_float_cradle');

  assert.equal(result.started, true);
  assert.equal(state.matchStatus, 'pin_attempt');
  assert.equal(state.activePin.currentCount, 0);
  assert.equal(state.eventLog.at(-1).type, 'pin_start');
});

test('pin count advances deterministically', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 203, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  startPin(state, 'mara_vale', 'kade_summit', 'front_float_cradle');

  updatePin(state, 60);

  assert.equal(state.activePin.currentCount, 1);
  assert.equal(state.eventLog.some((event) => event.type === 'pin_count' && event.result === 1), true);
});

test('early match pin usually escapes before three with a healthy defender', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 204, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  startPin(state, 'mara_vale', 'kade_summit', 'snap_hip_toss');

  updatePin(state, 240);

  assert.equal(state.matchStatus, 'active');
  assert.equal(state.activePin, null);
  assert.equal(state.eventLog.some((event) => event.type === 'pin_escape'), true);
  assert.equal(state.matchResult, null);
});

test('damaged exhausted defender has higher pinfall risk', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const healthy = createRefereeState(content, { seed: 205, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });
  const damaged = createRefereeState(content, { seed: 205, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });
  healthy.wrestlers[1].isGrounded = true;
  damaged.wrestlers[1].isGrounded = true;
  damaged.wrestlers[1].stamina = 4;
  damaged.wrestlers[1].spirit = 8;
  damaged.wrestlers[1].bodyDamage.head = 80;
  damaged.wrestlers[1].bodyDamage.torso = 85;
  damaged.wrestlers[0].momentum = 90;
  damaged.wrestlers[0].pinSetupScore = 70;
  damaged.matchStage = 'late';
  damaged.elapsedSeconds = 900;

  const healthyPin = startPin(healthy, 'orion_mercer', 'kade_summit', 'northstar_driver');
  const damagedPin = startPin(damaged, 'orion_mercer', 'kade_summit', 'northstar_driver');

  assert.equal(damagedPin.debug.pinScore > healthyPin.debug.pinScore, true);
  assert.equal(damagedPin.debug.kickoutScore < healthyPin.debug.kickoutScore, true);
});

test('near fall logs when escape happens after the two-count', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 207, wrestlerA: 'tavi_rowan', wrestlerB: 'mara_vale' });
  state.matchStage = 'late';
  state.elapsedSeconds = 780;
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[1].stamina = 42;
  state.wrestlers[1].spirit = 92;
  state.wrestlers[1].bodyDamage.head = 45;
  state.wrestlers[1].bodyDamage.torso = 50;
  state.wrestlers[0].momentum = 78;
  state.wrestlers[0].pinSetupScore = 48;
  startPin(state, 'tavi_rowan', 'mara_vale', 'horizon_breaker');

  updatePin(state, 240);

  assert.equal(state.eventLog.some((event) => event.type === 'near_fall'), true);
  assert.equal(state.lastNearFallCount >= 2, true);
  assert.equal(state.matchResult, null);
});

test('rope break cancels pin when defender is near rope', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 208, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[1].position = { x: 50, y: 67 };

  const result = startPin(state, 'mara_vale', 'kade_summit', 'front_float_cradle');

  assert.equal(result.started, false);
  assert.equal(result.reason, 'rope_break');
  assert.equal(state.eventLog.at(-1).type, 'rope_break');
});

test('submission attempt starts when requirements are met', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 209, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[0].submissionSetupScore = 45;

  const result = startSubmission(state, 'soren_pike', 'kade_summit', 'lantern_lock');

  assert.equal(result.started, true);
  assert.equal(state.matchStatus, 'submission_attempt');
  assert.equal(state.activeSubmission.pressure > 0, true);
  assert.equal(state.eventLog.at(-1).type, 'submission_start');
});

test('submission pressure increases over time', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 210, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[0].submissionSetupScore = 45;
  startSubmission(state, 'soren_pike', 'kade_summit', 'lantern_lock');
  const before = state.activeSubmission.pressure;

  updateSubmission(state, 90);

  assert.equal(state.activeSubmission.pressure > before, true);
  assert.equal(state.eventLog.some((event) => event.type === 'submission_pressure'), true);
});

test('damaged target body part increases submission danger', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const fresh = createRefereeState(content, { seed: 211, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  const damaged = createRefereeState(content, { seed: 211, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  for (const state of [fresh, damaged]) {
    state.wrestlers[1].isGrounded = true;
    state.wrestlers[1].currentState = 'grounded';
    state.wrestlers[0].submissionSetupScore = 40;
  }
  damaged.wrestlers[1].bodyDamage.leftLeg = 85;
  damaged.wrestlers[1].bodyDamage.rightLeg = 80;

  const freshResult = startSubmission(fresh, 'soren_pike', 'kade_summit', 'lantern_lock');
  const damagedResult = startSubmission(damaged, 'soren_pike', 'kade_summit', 'lantern_lock');

  assert.equal(damagedResult.debug.targetDamageModifier > freshResult.debug.targetDamageModifier, true);
  assert.equal(damagedResult.debug.tapDanger > freshResult.debug.tapDanger, true);
});

test('rope break cancels submission near ropes', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 212, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[1].position = { x: 50, y: 67 };
  state.wrestlers[0].submissionSetupScore = 45;

  const result = startSubmission(state, 'soren_pike', 'kade_summit', 'lantern_lock');

  assert.equal(result.started, false);
  assert.equal(result.reason, 'rope_break');
  assert.equal(state.eventLog.at(-1).type, 'rope_break');
});

test('high spirit and resilience reduce tap chance', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const low = createRefereeState(content, { seed: 213, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  const high = createRefereeState(content, { seed: 213, wrestlerA: 'soren_pike', wrestlerB: 'kade_summit' });
  for (const state of [low, high]) {
    state.wrestlers[1].isGrounded = true;
    state.wrestlers[1].currentState = 'grounded';
    state.wrestlers[1].bodyDamage.leftLeg = 70;
    state.wrestlers[0].submissionSetupScore = 50;
  }
  low.wrestlers[1].spirit = 10;
  low.wrestlers[1].definition.stats.resilience = 20;
  high.wrestlers[1].spirit = 95;
  high.wrestlers[1].definition.stats.resilience = 95;

  const lowResult = startSubmission(low, 'soren_pike', 'kade_summit', 'lantern_lock');
  const highResult = startSubmission(high, 'soren_pike', 'kade_summit', 'lantern_lock');

  assert.equal(highResult.debug.defenderResistance > lowResult.debug.defenderResistance, true);
  assert.equal(highResult.debug.tapChance < lowResult.debug.tapChance, true);
});

test('match ends exactly once', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 214, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });

  const first = endMatch(state, 'orion_mercer', 'kade_summit', 'pinfall', 'northstar_driver', 'test finish');
  const second = endMatch(state, 'orion_mercer', 'kade_summit', 'submission', 'lantern_lock', 'duplicate');

  assert.equal(first.ended, true);
  assert.equal(second.ended, false);
  assert.equal(state.eventLog.filter((event) => event.type === 'match_end').length, 1);
  assert.equal(state.matchResult.finishType, 'pinfall');
});

test('time-limit draw ends match under short test ruleset', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, {
    seed: 215,
    wrestlerA: 'orion_mercer',
    wrestlerB: 'kade_summit',
    rulesOverride: { timeLimitSeconds: 1 }
  });
  state.elapsedSeconds = 1.01;
  state.frame = 61;

  const result = checkTimeLimit(state);

  assert.equal(result.ended, true);
  assert.equal(state.matchStatus, 'draw');
  assert.equal(state.matchResult.isDraw, true);
  assert.equal(state.matchResult.finishType, 'time_limit_draw');
});

test('after match end combat and referee actions are rejected safely', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 216, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  endMatch(state, 'veda_flint', 'mara_vale', 'pinfall', 'spinning_elbow_cut', 'test finish');
  const strike = resolveStrike(state, { attackerId: 'veda_flint', defenderId: 'mara_vale', moveId: 'spinning_elbow_cut' });
  const pin = startPin(state, 'veda_flint', 'mara_vale', 'spinning_elbow_cut');

  assert.equal(strike.result, 'match_inactive');
  assert.equal(pin.started, false);
  assert.equal(pin.reason, 'match_not_active');
});

test('count-out placeholder is inactive when wrestlers cannot be outside', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createRefereeState(content, { seed: 217, wrestlerA: 'orion_mercer', wrestlerB: 'kade_summit' });

  const result = checkCountOut(state);

  assert.equal(result.active, false);
  assert.equal(result.reason, 'no_outside_ring_state');
  assert.equal(state.matchStatus, 'active');
});

test('referee debug exposes active pin and submission state', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const pinState = createRefereeState(content, { seed: 218, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  pinState.wrestlers[1].isGrounded = true;
  pinState.wrestlers[1].currentState = 'grounded';
  startPin(pinState, 'mara_vale', 'kade_summit', 'front_float_cradle');
  const debug = getRefereeDebugInfo(pinState);

  assert.equal(debug.matchStatus, 'pin_attempt');
  assert.equal(debug.activePin.currentCount, 0);
  assert.equal(debug.activeSubmission, null);
});
