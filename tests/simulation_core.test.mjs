import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RingGeometry,
  SeededRng,
  applyBodyDamage,
  createInitialMatchState,
  evaluateActionModifiers,
  runDeterministicSkeleton
} from '../tools/validation/simulation_harness.mjs';
import { loadBaseContent } from '../tools/validation/content_validator.mjs';

test('seeded rng produces a stable normalized sequence', () => {
  const rng = new SeededRng(12345);

  assert.deepEqual(
    [rng.nextFloat(), rng.nextFloat(), rng.nextFloat()].map((value) => Number(value.toFixed(8))),
    [0.02040269, 0.01654785, 0.54315579]
  );
});

test('ring geometry detects normalized zones and rope-break proximity', () => {
  const ring = new RingGeometry({ width: 100, depth: 70, ropeBreakMargin: 8, cornerMargin: 12 });

  assert.equal(ring.zoneFor({ x: 50, y: 35 }), 'center');
  assert.equal(ring.zoneFor({ x: 4, y: 35 }), 'ropes_west');
  assert.equal(ring.zoneFor({ x: 96, y: 5 }), 'corner_ne');
  assert.equal(ring.isRopeBreakAvailable({ x: 50, y: 67 }), true);
  assert.equal(ring.clampPosition({ x: -5, y: 90 }).x, 0);
});

test('initial match state is deterministic for the same seed and wrestlers', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const a = content.wrestlers.find((wrestler) => wrestler.id === 'mara_vale');
  const b = content.wrestlers.find((wrestler) => wrestler.id === 'kade_summit');

  const first = runDeterministicSkeleton(createInitialMatchState({ seed: 12345, wrestlerA: a, wrestlerB: b }), 180);
  const second = runDeterministicSkeleton(createInitialMatchState({ seed: 12345, wrestlerA: a, wrestlerB: b }), 180);

  assert.deepEqual(first.eventTypes, second.eventTypes);
  assert.deepEqual(first.digest, second.digest);
  assert.equal(first.eventTypes[0], 'match_start');
});

test('stamina, momentum, spirit, and body damage affect action modifiers', async () => {
  const content = await loadBaseContent(new URL('../', import.meta.url));
  const wrestler = content.wrestlers.find((item) => item.id === 'mara_vale');
  const state = createInitialMatchState({ seed: 7, wrestlerA: wrestler, wrestlerB: content.wrestlers[1] });
  const actor = state.wrestlers[0];

  const fresh = evaluateActionModifiers(actor);
  actor.stamina = 18;
  actor.momentum = 12;
  actor.spirit = 88;
  applyBodyDamage(actor, { torso: 32, leftLeg: 20, rightLeg: 12 });
  const worn = evaluateActionModifiers(actor);

  assert.equal(worn.movementSpeed < fresh.movementSpeed, true);
  assert.equal(worn.grapplePower < fresh.grapplePower, true);
  assert.equal(worn.kickoutResilience > fresh.kickoutResilience, true);
});
