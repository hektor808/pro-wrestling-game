const UINT32_MAX_PLUS_ONE = 0x100000000;

export class SeededRng {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  nextUint32() {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
    return this.state;
  }

  nextFloat() {
    return this.nextUint32() / UINT32_MAX_PLUS_ONE;
  }

  range(min, max) {
    return min + (max - min) * this.nextFloat();
  }

  pick(items) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('SeededRng.pick requires a non-empty array');
    }
    return items[Math.floor(this.nextFloat() * items.length)];
  }
}

export class RingGeometry {
  constructor({ width = 100, depth = 70, ropeBreakMargin = 8, cornerMargin = 12 } = {}) {
    this.width = width;
    this.depth = depth;
    this.ropeBreakMargin = ropeBreakMargin;
    this.cornerMargin = cornerMargin;
  }

  clampPosition(position) {
    return {
      x: clamp(position.x, 0, this.width),
      y: clamp(position.y, 0, this.depth)
    };
  }

  zoneFor(position) {
    const { x, y } = this.clampPosition(position);
    const west = x <= this.cornerMargin;
    const east = x >= this.width - this.cornerMargin;
    const north = y <= this.cornerMargin;
    const south = y >= this.depth - this.cornerMargin;

    if (north && west) return 'corner_nw';
    if (north && east) return 'corner_ne';
    if (south && west) return 'corner_sw';
    if (south && east) return 'corner_se';
    if (y <= this.ropeBreakMargin) return 'ropes_north';
    if (y >= this.depth - this.ropeBreakMargin) return 'ropes_south';
    if (x <= this.ropeBreakMargin) return 'ropes_west';
    if (x >= this.width - this.ropeBreakMargin) return 'ropes_east';
    return 'center';
  }

  isRopeBreakAvailable(position) {
    return this.zoneFor(position).startsWith('ropes_') || this.zoneFor(position).startsWith('corner_');
  }
}

export function createInitialMatchState({ seed, wrestlerA, wrestlerB, rulesId = 'standard_singles' }) {
  if (!wrestlerA || !wrestlerB) {
    throw new Error('createInitialMatchState requires two wrestler definitions');
  }

  const ring = new RingGeometry();
  return {
    seed,
    rulesId,
    frame: 0,
    elapsedSeconds: 0,
    fixedDelta: 1 / 60,
    rng: new SeededRng(seed),
    ring,
    matchStage: 'early',
    crowdHeat: 0,
    eventLog: [],
    wrestlers: [
      createRuntimeWrestler(wrestlerA, { x: 36, y: 35 }, 0),
      createRuntimeWrestler(wrestlerB, { x: 64, y: 35 }, 1)
    ]
  };
}

export function applyBodyDamage(wrestler, deltas) {
  for (const [part, delta] of Object.entries(deltas)) {
    if (wrestler.bodyDamage[part] === undefined) {
      throw new Error(`Unknown body damage part: ${part}`);
    }
    wrestler.bodyDamage[part] = clamp(wrestler.bodyDamage[part] + delta, 0, 100);
  }
}

export function evaluateActionModifiers(wrestler) {
  const stats = wrestler.definition.stats;
  const legDamage = (wrestler.bodyDamage.leftLeg + wrestler.bodyDamage.rightLeg) / 2;
  const armDamage = (wrestler.bodyDamage.leftArm + wrestler.bodyDamage.rightArm) / 2;
  const torsoDamage = wrestler.bodyDamage.torso;
  const headDamage = wrestler.bodyDamage.head;
  const staminaRatio = clamp(wrestler.stamina / 100, 0, 1);

  return {
    movementSpeed: round3(clamp((0.7 + stats.speed / 180) * (0.55 + staminaRatio * 0.45) - legDamage * 0.004, 0.2, 1.5)),
    strikePower: round3(clamp(stats.strikingPower * (0.62 + staminaRatio * 0.38) - armDamage * 0.22, 5, 130)),
    grapplePower: round3(clamp(stats.grapplePower * (0.55 + staminaRatio * 0.45) + wrestler.momentum * 0.08 - torsoDamage * 0.28, 5, 140)),
    reversalTiming: round3(clamp(stats.counterTiming * (0.65 + staminaRatio * 0.35) - headDamage * 0.12, 5, 130)),
    kickoutResilience: round3(clamp(wrestler.spirit * 0.75 + wrestler.stamina * 0.15 + stats.resilience * 0.25 - (headDamage + torsoDamage) * 0.08, 0, 140))
  };
}

export function runDeterministicSkeleton(state, frames) {
  if (state.eventLog.length === 0) {
    pushEvent(state, {
      type: 'match_start',
      actorId: null,
      targetId: null,
      message: `${state.wrestlers[0].definition.name} vs ${state.wrestlers[1].definition.name}`
    });
  }

  for (let i = 0; i < frames; i += 1) {
    state.frame += 1;
    state.elapsedSeconds = Number((state.frame * state.fixedDelta).toFixed(4));
    updateMatchStage(state);
    tickStamina(state);

    if (state.frame % 45 === 0) {
      stepSkeletonBeat(state);
    }
  }

  const digest = state.eventLog.map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}:${event.ringZone}`);

  return {
    eventTypes: state.eventLog.map((event) => event.type),
    digest,
    events: state.eventLog
  };
}

function createRuntimeWrestler(definition, position, index) {
  return {
    id: definition.id,
    slot: index,
    definition,
    position,
    facing: index === 0 ? 1 : -1,
    health: 100,
    stamina: 100,
    spirit: 60,
    momentum: 0,
    crowdHeat: 0,
    consciousness: 100,
    balanceState: 'stable',
    currentPose: 'idle',
    currentIntent: 'neutral',
    statusEffects: [],
    temporaryBuffs: [],
    temporaryDebuffs: [],
    bodyDamage: {
      head: 0,
      torso: 0,
      leftArm: 0,
      rightArm: 0,
      leftLeg: 0,
      rightLeg: 0
    }
  };
}

function stepSkeletonBeat(state) {
  const actorIndex = state.rng.nextFloat() < 0.5 ? 0 : 1;
  const actor = state.wrestlers[actorIndex];
  const target = state.wrestlers[actorIndex === 0 ? 1 : 0];
  const actorMods = evaluateActionModifiers(actor);
  const choices = ['movement', 'taunt', 'stamina_low', 'comeback_trigger'];
  const roll = state.rng.nextFloat();
  const type = roll < 0.45 ? choices[0] : roll < 0.68 ? choices[1] : actor.stamina < 25 ? choices[2] : choices[3];

  if (type === 'movement') {
    const dx = state.rng.range(-4, 4);
    const dy = state.rng.range(-2, 2);
    actor.position = state.ring.clampPosition({ x: actor.position.x + dx, y: actor.position.y + dy });
    actor.stamina = clamp(actor.stamina - 1.5, 0, 100);
    actor.momentum = clamp(actor.momentum + 0.8, 0, 100);
  }

  if (type === 'taunt') {
    actor.momentum = clamp(actor.momentum + 2.5 + actor.definition.stats.showmanship / 80, 0, 100);
    actor.spirit = clamp(actor.spirit + 0.6, 0, 100);
    state.crowdHeat = clamp(state.crowdHeat + 0.8, 0, 100);
  }

  if (type === 'comeback_trigger') {
    const comeback = actor.definition.stats.comebackFactor / 100;
    actor.spirit = clamp(actor.spirit + 0.7 + comeback, 0, 100);
    actor.momentum = clamp(actor.momentum + comeback, 0, 100);
  }

  pushEvent(state, {
    type,
    actorId: actor.id,
    targetId: target.id,
    message: `${actor.definition.name} ${type.replaceAll('_', ' ')}`,
    debugPayload: {
      movementSpeed: actorMods.movementSpeed,
      grapplePower: actorMods.grapplePower,
      rngRoll: Number(roll.toFixed(5))
    }
  });
}

function tickStamina(state) {
  for (const wrestler of state.wrestlers) {
    const recovery = wrestler.definition.stats.recovery / 900;
    wrestler.stamina = clamp(wrestler.stamina + recovery, 0, 100);
  }
}

function updateMatchStage(state) {
  if (state.elapsedSeconds >= 600) {
    state.matchStage = 'late';
  } else if (state.elapsedSeconds >= 240) {
    state.matchStage = 'mid';
  }
}

function pushEvent(state, partial) {
  const actor = state.wrestlers.find((wrestler) => wrestler.id === partial.actorId);
  const position = actor?.position ?? { x: 50, y: 35 };
  state.eventLog.push({
    timestamp: state.elapsedSeconds,
    frame: state.frame,
    type: partial.type,
    actorId: partial.actorId,
    targetId: partial.targetId,
    moveId: partial.moveId ?? null,
    ringZone: state.ring.zoneFor(position),
    staminaBefore: partial.staminaBefore,
    staminaAfter: partial.staminaAfter,
    momentumBefore: partial.momentumBefore,
    momentumAfter: partial.momentumAfter,
    damageDelta: partial.damageDelta ?? null,
    message: partial.message,
    debugPayload: partial.debugPayload ?? {}
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round3(value) {
  return Number(value.toFixed(3));
}
