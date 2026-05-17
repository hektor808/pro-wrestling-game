import assert from 'node:assert/strict';
import test from 'node:test';
import { tickAiController } from '../tools/validation/ai_harness.mjs';
import { endMatch } from '../tools/validation/referee_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';
import {
  buildDebugOverlayData,
  buildHudData,
  buildResultSummary,
  createInputBuffer,
  createPlayableState,
  executePlayerCommand,
  mapRawInput,
  restartNewSeed,
  restartSameSeed,
  stepPlayableState,
  switchMode
} from '../tools/validation/playable_harness.mjs';

test('player command maps raw input to high-level command', () => {
  const command = mapRawInput({
    pressed: ['move_right', 'move_up', 'strike_light', 'strong_modifier', 'toggle_debug'],
    justPressed: ['strike_light', 'toggle_debug']
  });

  assert.deepEqual(command.moveVector, { x: 1, y: -1 });
  assert.equal(command.actions.includes('strike_light'), true);
  assert.equal(command.strongModifier, true);
  assert.equal(command.debugToggles.debugOverlay, true);
});

test('input buffer stores and consumes button presses within a frame window', () => {
  const buffer = createInputBuffer({ windowFrames: 5 });
  buffer.push('grapple', 10);

  assert.equal(buffer.consume('grapple', 12), true);
  assert.equal(buffer.consume('grapple', 12), false);
  buffer.push('pin_context', 20);
  assert.equal(buffer.consume('pin_context', 27), false);
});

test('player command executor rejects actions after match end', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 701, playerId: 'mara_vale', cpuId: 'kade_summit' });
  endMatch(state, 'mara_vale', 'kade_summit', 'pinfall', 'snap_hip_toss', 'test finish');

  const result = executePlayerCommand(state, 'mara_vale', 'kade_summit', { actions: ['strike_light'], moveVector: { x: 0, y: 0 } });

  assert.equal(result.result, 'match_inactive');
  assert.equal(state.eventLog.at(-1).type, 'player_command');
});

test('player strike command uses the same strike combat pathway', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 702, playerId: 'veda_flint', cpuId: 'mara_vale' });
  state.wrestlers[0].position = { x: 48, y: 35 };
  state.wrestlers[1].position = { x: 52, y: 35 };

  const result = executePlayerCommand(state, 'veda_flint', 'mara_vale', { actions: ['strike_light'], moveVector: { x: 0, y: 0 } });

  assert.equal(['hit', 'glancing_hit', 'miss'].includes(result.result), true);
  assert.equal(state.eventLog.some((event) => event.type === 'strike_hit' || event.type === 'strike_miss'), true);
});

test('player pin command requires pin eligibility', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 703, playerId: 'orion_mercer', cpuId: 'kade_summit' });

  const rejected = executePlayerCommand(state, 'orion_mercer', 'kade_summit', { actions: ['pin_context'], moveVector: { x: 0, y: 0 } });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[0].position = { ...state.wrestlers[1].position };
  const started = executePlayerCommand(state, 'orion_mercer', 'kade_summit', { actions: ['pin_context'], moveVector: { x: 0, y: 0 } });

  assert.equal(rejected.result, 'defender_not_pin_eligible');
  assert.equal(started.result, 'pin_started');
});

test('restart same seed produces the same initial digest', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 704, playerId: 'mara_vale', cpuId: 'kade_summit' });

  const restarted = restartSameSeed(content, state);

  assert.deepEqual(restarted.initialDigest, state.initialDigest);
  assert.equal(restarted.seed, 704);
});

test('restart new seed changes seed and resets match state', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 705, playerId: 'mara_vale', cpuId: 'kade_summit' });

  const restarted = restartNewSeed(content, state);

  assert.equal(restarted.seed !== state.seed, true);
  assert.equal(restarted.frame, 0);
  assert.equal(restarted.matchActive, true);
});

test('result summary reads MatchResult fields', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 706, playerId: 'mara_vale', cpuId: 'kade_summit' });
  endMatch(state, 'mara_vale', 'kade_summit', 'pinfall', 'snap_hip_toss', 'test finish');

  const summary = buildResultSummary(state);

  assert.equal(summary.winnerId, 'mara_vale');
  assert.equal(summary.finishType, 'pinfall');
  assert.equal(summary.seed, 706);
  assert.equal(Array.isArray(summary.eventDigest), true);
});

test('HUD data adapter handles active and ended match states', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const active = createPlayableState(content, { seed: 707, playerId: 'mara_vale', cpuId: 'kade_summit' });
  const ended = createPlayableState(content, { seed: 708, playerId: 'mara_vale', cpuId: 'kade_summit' });
  endMatch(ended, 'mara_vale', 'kade_summit', 'submission', 'lantern_lock', 'test finish');

  assert.equal(buildHudData(active).status, 'active');
  assert.equal(buildHudData(active).wrestlers.length, 2);
  assert.equal(buildHudData(ended).result.finishType, 'submission');
});

test('debug overlay data handles missing AI debug safely', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 709, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.aiDebug = null;

  const debug = buildDebugOverlayData(state);

  assert.deepEqual(debug.ai, []);
  assert.equal(Array.isArray(debug.events), true);
});

test('mode switch preserves valid controller ownership', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 710, playerId: 'mara_vale', cpuId: 'kade_summit' });

  switchMode(state, 'cpu_vs_cpu_debug');
  assert.deepEqual(state.controllerOwnership, { mara_vale: 'cpu', kade_summit: 'cpu' });
  switchMode(state, 'player_vs_cpu');
  assert.deepEqual(state.controllerOwnership, { mara_vale: 'player', kade_summit: 'cpu' });
});

test('fixed-step runner advances frame deterministically', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const first = createPlayableState(content, { seed: 711, playerId: 'mara_vale', cpuId: 'kade_summit' });
  const second = createPlayableState(content, { seed: 711, playerId: 'mara_vale', cpuId: 'kade_summit' });

  stepPlayableState(first, { actions: [], moveVector: { x: 1, y: 0 } }, 18);
  stepPlayableState(second, { actions: [], moveVector: { x: 1, y: 0 } }, 18);

  assert.equal(first.frame, 18);
  assert.deepEqual(first.wrestlers.map((wrestler) => wrestler.position), second.wrestlers.map((wrestler) => wrestler.position));
});

test('pause stops simulation advancement', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 712, playerId: 'mara_vale', cpuId: 'kade_summit' });
  state.paused = true;

  stepPlayableState(state, { actions: ['strike_light'], moveVector: { x: 1, y: 0 } }, 18);

  assert.equal(state.frame, 0);
  assert.equal(state.eventLog.some((event) => event.type === 'strike_hit' || event.type === 'strike_miss'), false);
});

test('CPU-vs-CPU mode still produces deterministic digest', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const first = createPlayableState(content, { seed: 713, playerId: 'mara_vale', cpuId: 'kade_summit', mode: 'cpu_vs_cpu_debug' });
  const second = createPlayableState(content, { seed: 713, playerId: 'mara_vale', cpuId: 'kade_summit', mode: 'cpu_vs_cpu_debug' });

  for (let index = 0; index < 20; index += 1) {
    stepPlayableState(first, { actions: [], moveVector: { x: 0, y: 0 } }, 18);
    stepPlayableState(second, { actions: [], moveVector: { x: 0, y: 0 } }, 18);
  }

  assert.deepEqual(buildDebugOverlayData(first).eventDigest, buildDebugOverlayData(second).eventDigest);
  assert.equal(Object.values(first.controllerOwnership).every((owner) => owner === 'cpu'), true);
});

test('player submission command starts only when eligible', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const state = createPlayableState(content, { seed: 714, playerId: 'soren_pike', cpuId: 'orion_mercer' });
  const rejected = executePlayerCommand(state, 'soren_pike', 'orion_mercer', { actions: ['submission_context'], moveVector: { x: 0, y: 0 } });
  state.wrestlers[1].isGrounded = true;
  state.wrestlers[1].currentState = 'grounded';
  state.wrestlers[0].position = { ...state.wrestlers[1].position };
  state.wrestlers[0].submissionSetupScore = 65;
  const started = executePlayerCommand(state, 'soren_pike', 'orion_mercer', { actions: ['submission_context'], moveVector: { x: 0, y: 0 } });

  assert.equal(rejected.result, 'defender_not_submission_eligible');
  assert.equal(started.result, 'submission_started');
});
