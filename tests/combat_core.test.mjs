import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateReversalChance,
  checkMoveRequirements,
  createCombatState,
  resolveGrappleContest,
  resolveStrike,
  startMove,
  stepMove
} from '../tools/validation/combat_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';

test('grapple contest is deterministic for the same seed and timing input', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const first = createCombatState(content, { seed: 410, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  const second = createCombatState(content, { seed: 410, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });

  const firstResult = resolveGrappleContest(first, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    attackerTimingQuality: 0.72,
    defenderTimingQuality: 0.58
  });
  const secondResult = resolveGrappleContest(second, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    attackerTimingQuality: 0.72,
    defenderTimingQuality: 0.58
  });

  assert.deepEqual(firstResult.debug, secondResult.debug);
  assert.equal(firstResult.resultType, secondResult.resultType);
  assert.equal(first.eventLog.at(-1).type, second.eventLog.at(-1).type);
});

test('better timing improves grapple outcome score', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const poor = createCombatState(content, { seed: 77, wrestlerA: 'tavi_rowan', wrestlerB: 'kade_summit' });
  const sharp = createCombatState(content, { seed: 77, wrestlerA: 'tavi_rowan', wrestlerB: 'kade_summit' });

  const poorResult = resolveGrappleContest(poor, {
    attackerId: 'tavi_rowan',
    defenderId: 'kade_summit',
    attackerTimingQuality: 0.2,
    defenderTimingQuality: 0.55
  });
  const sharpResult = resolveGrappleContest(sharp, {
    attackerId: 'tavi_rowan',
    defenderId: 'kade_summit',
    attackerTimingQuality: 0.95,
    defenderTimingQuality: 0.55
  });

  assert.equal(sharpResult.debug.attackerScore > poorResult.debug.attackerScore, true);
  assert.equal(sharpResult.debug.margin > poorResult.debug.margin, true);
});

test('low stamina reduces grapple score', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const fresh = createCombatState(content, { seed: 98, wrestlerA: 'orion_mercer', wrestlerB: 'soren_pike' });
  const tired = createCombatState(content, { seed: 98, wrestlerA: 'orion_mercer', wrestlerB: 'soren_pike' });
  tired.wrestlers[0].stamina = 14;

  const freshResult = resolveGrappleContest(fresh, {
    attackerId: 'orion_mercer',
    defenderId: 'soren_pike',
    attackerTimingQuality: 0.65,
    defenderTimingQuality: 0.65
  });
  const tiredResult = resolveGrappleContest(tired, {
    attackerId: 'orion_mercer',
    defenderId: 'soren_pike',
    attackerTimingQuality: 0.65,
    defenderTimingQuality: 0.65
  });

  assert.equal(tiredResult.debug.attackerStaminaModifier < freshResult.debug.attackerStaminaModifier, true);
  assert.equal(tiredResult.debug.attackerScore < freshResult.debug.attackerScore, true);
});

test('high momentum improves grapple score but does not guarantee advantage', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 915, wrestlerA: 'rio_zephyr', wrestlerB: 'mara_vale' });
  state.wrestlers[0].momentum = 100;
  state.wrestlers[1].momentum = 0;

  const result = resolveGrappleContest(state, {
    attackerId: 'rio_zephyr',
    defenderId: 'mara_vale',
    attackerTimingQuality: 0.1,
    defenderTimingQuality: 1.0
  });

  assert.equal(result.debug.attackerMomentumModifier > 0, true);
  assert.notEqual(result.resultType, 'attacker_advantage_clear');
});

test('strike out of range logs a deterministic miss', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 123, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  state.wrestlers[0].position = { x: 10, y: 35 };
  state.wrestlers[1].position = { x: 90, y: 35 };

  const result = resolveStrike(state, {
    attackerId: 'veda_flint',
    defenderId: 'mara_vale',
    moveId: 'spinning_elbow_cut'
  });

  assert.equal(result.result, 'miss');
  assert.equal(result.debug.rangeCheck, false);
  assert.equal(state.eventLog.at(-1).type, 'strike_miss');
});

test('strike in range can hit deterministically and applies combat effects', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 12345, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  state.wrestlers[0].position = { x: 48, y: 35 };
  state.wrestlers[1].position = { x: 52, y: 35 };

  const result = resolveStrike(state, {
    attackerId: 'veda_flint',
    defenderId: 'mara_vale',
    moveId: 'spinning_elbow_cut'
  });

  assert.equal(result.result, 'hit');
  assert.equal(result.debug.rangeCheck, true);
  assert.equal(state.wrestlers[1].bodyDamage.head > 0, true);
  assert.equal(state.wrestlers[0].momentum > 0, true);
  assert.equal(state.eventLog.at(-1).type, 'strike_hit');
});

test('move requirement checker rejects insufficient stamina and unknown moves', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 5, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[0].stamina = 4;

  const tired = checkMoveRequirements(state, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    moveId: 'snap_hip_toss'
  });
  const unknown = checkMoveRequirements(state, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    moveId: 'not_a_move'
  });

  assert.equal(tired.allowed, false);
  assert.equal(tired.failedRequirements.includes('min_stamina'), true);
  assert.equal(unknown.allowed, false);
  assert.equal(unknown.failedRequirements.includes('move_exists'), true);
});

test('move impact applies body damage only at impact frame', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 9, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[0].currentState = 'grapple_advantage';
  state.wrestlers[1].currentState = 'grapple_contest';
  state.wrestlers[0].stamina = 80;

  const runtime = startMove(state, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    moveId: 'snap_hip_toss'
  });
  assert.equal(runtime.result, 'move_started');
  stepMove(state, runtime, runtime.timing.impactFrame - 1);
  assert.equal(state.wrestlers[1].bodyDamage.torso, 0);
  stepMove(state, runtime, 1);
  assert.equal(state.wrestlers[1].bodyDamage.torso, 3);
  assert.equal(state.eventLog.some((event) => event.type === 'move_impact'), true);
});

test('move impact clamps body-part damage at 100', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 10, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[0].currentState = 'grapple_advantage';
  state.wrestlers[1].currentState = 'grapple_contest';
  state.wrestlers[1].bodyDamage.torso = 99;

  const runtime = startMove(state, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    moveId: 'snap_hip_toss'
  });
  stepMove(state, runtime, runtime.timing.impactFrame);

  assert.equal(state.wrestlers[1].bodyDamage.torso, 100);
});

test('move impact changes stamina momentum spirit and setup hooks', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 12, wrestlerA: 'mara_vale', wrestlerB: 'kade_summit' });
  state.wrestlers[0].currentState = 'grapple_advantage';
  state.wrestlers[1].currentState = 'grapple_contest';
  state.wrestlers[0].stamina = 80;
  const staminaBefore = state.wrestlers[0].stamina;

  const runtime = startMove(state, {
    attackerId: 'mara_vale',
    defenderId: 'kade_summit',
    moveId: 'front_float_cradle'
  });
  stepMove(state, runtime, runtime.timing.impactFrame);

  assert.equal(state.wrestlers[0].stamina < staminaBefore, true);
  assert.equal(state.wrestlers[0].momentum > 0, true);
  assert.equal(state.wrestlers[0].spirit > 60, true);
  assert.equal(state.wrestlers[0].pinSetupScore > 0, true);
});

test('reversal chance trends upward with reversal and counter stats', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const low = createCombatState(content, { seed: 33, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  const high = createCombatState(content, { seed: 33, wrestlerA: 'kade_summit', wrestlerB: 'mara_vale' });
  low.wrestlers[1].definition.stats.reversals = 20;
  low.wrestlers[1].definition.stats.counterTiming = 20;
  high.wrestlers[1].definition.stats.reversals = 95;
  high.wrestlers[1].definition.stats.counterTiming = 95;

  const lowChance = calculateReversalChance(low.wrestlers[1], low.movesById.get('northstar_driver'), low);
  const highChance = calculateReversalChance(high.wrestlers[1], high.movesById.get('northstar_driver'), high);

  assert.equal(highChance.chance > lowChance.chance, true);
});

test('ring zone requirements are respected', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createCombatState(content, { seed: 44, wrestlerA: 'veda_flint', wrestlerB: 'mara_vale' });
  state.matchStage = 'mid';
  state.wrestlers[0].momentum = 40;
  state.wrestlers[0].position = { x: 50, y: 35 };

  const center = checkMoveRequirements(state, {
    attackerId: 'veda_flint',
    defenderId: 'mara_vale',
    moveId: 'corner_rush_lariat'
  });
  state.wrestlers[0].position = { x: 4, y: 4 };
  state.wrestlers[1].position = { x: 8, y: 8 };
  const corner = checkMoveRequirements(state, {
    attackerId: 'veda_flint',
    defenderId: 'mara_vale',
    moveId: 'corner_rush_lariat'
  });

  assert.equal(center.allowed, false);
  assert.equal(center.failedRequirements.includes('ring_zone'), true);
  assert.equal(corner.allowed, true);
});
