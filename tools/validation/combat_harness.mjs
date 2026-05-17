import { RingGeometry, SeededRng } from './simulation_harness.mjs';

const LOCKED_STATES = new Set([
  'striking_startup',
  'striking_active',
  'striking_recovery',
  'grapple_start',
  'grapple_contest',
  'move_startup',
  'move_execution',
  'move_impact',
  'move_recovery',
  'pinning',
  'pinned',
  'submitting',
  'submitted',
  'stunned'
]);

const WEIGHT_RANK = {
  light: 1,
  middle: 2,
  heavy: 3,
  super_heavy: 4
};

const GRAPPLE = {
  TIMING_WEIGHT: 55,
  GRAPPLE_POWER_WEIGHT: 0.34,
  CHAIN_WEIGHT: 0.22,
  COUNTER_WEIGHT: 0.3,
  REVERSAL_WEIGHT: 0.24,
  BALANCE_WEIGHT: 0.18,
  MOMENTUM_WEIGHT: 0.1,
  STAMINA_WEIGHT: 18,
  STYLE_AFFINITY_BONUS: 4,
  WEIGHT_CLASS_STEP: 1.2,
  RANDOM_NOISE: 3
};

export function createCombatState(content, { seed, wrestlerA, wrestlerB, rulesId = 'standard_singles' }) {
  const definitionA = content.wrestlers.find((wrestler) => wrestler.id === wrestlerA);
  const definitionB = content.wrestlers.find((wrestler) => wrestler.id === wrestlerB);
  if (!definitionA || !definitionB) {
    throw new Error(`Unknown wrestler ids for combat state: ${wrestlerA}, ${wrestlerB}`);
  }

  const ring = new RingGeometry(content.arenas[0]?.ring ?? {});
  const movesById = new Map(content.moves.map((move) => [move.id, move]));
  const state = {
    seed,
    rulesId,
    frame: 0,
    elapsedSeconds: 0,
    fixedDelta: 1 / 60,
    matchStage: 'early',
    matchActive: true,
    rng: new SeededRng(seed),
    ring,
    movesById,
    eventLog: [],
    crowdHeat: 0,
    wrestlers: [
      createRuntimeWrestler(definitionA, { x: 48, y: 35 }, 0),
      createRuntimeWrestler(definitionB, { x: 52, y: 35 }, 1)
    ]
  };
  pushEvent(state, {
    type: 'match_start',
    actorId: null,
    targetId: null,
    message: `${definitionA.name} vs ${definitionB.name}`
  });
  return state;
}

export function resolveGrappleContest(state, input) {
  const attacker = wrestlerById(state, input.attackerId);
  const defender = wrestlerById(state, input.defenderId);
  const startDebug = actionGeometry(state, attacker, defender, 7.5);

  pushEvent(state, {
    type: 'grapple_start',
    actorId: attacker.id,
    targetId: defender.id,
    stateBefore: attacker.currentState,
    stateAfter: 'grapple_contest',
    message: `${attacker.definition.name} initiates a lockup`,
    debugPayload: startDebug
  });

  attacker.currentState = 'grapple_contest';
  defender.currentState = 'grapple_contest';
  const attackerRandom = state.rng.range(-GRAPPLE.RANDOM_NOISE, GRAPPLE.RANDOM_NOISE);
  const defenderRandom = state.rng.range(-GRAPPLE.RANDOM_NOISE, GRAPPLE.RANDOM_NOISE);
  const attackerStaminaModifier = clamp(attacker.stamina / 100, 0, 1) * GRAPPLE.STAMINA_WEIGHT;
  const defenderStaminaModifier = clamp(defender.stamina / 100, 0, 1) * GRAPPLE.STAMINA_WEIGHT;
  const attackerMomentumModifier = attacker.momentum * GRAPPLE.MOMENTUM_WEIGHT;
  const defenderMomentumModifier = defender.momentum * GRAPPLE.MOMENTUM_WEIGHT;
  const styleAffinityBonus = styleAffinity(attacker, input.moveId ? state.movesById.get(input.moveId) : null);
  const weightClassModifier = weightClassModifierFor(attacker.definition.weightClass, defender.definition.weightClass);
  const attackerTimingScore = clamp(input.attackerTimingQuality ?? 0, 0, 1) * GRAPPLE.TIMING_WEIGHT;
  const defenderTimingScore = clamp(input.defenderTimingQuality ?? 0, 0, 1) * GRAPPLE.TIMING_WEIGHT;
  const attackerScore = round3(
    attackerTimingScore +
      stat(attacker, 'grapplePower') * GRAPPLE.GRAPPLE_POWER_WEIGHT +
      stat(attacker, 'chainWrestling') * GRAPPLE.CHAIN_WEIGHT +
      attackerMomentumModifier +
      attackerStaminaModifier +
      styleAffinityBonus +
      weightClassModifier +
      attackerRandom
  );
  const defenderScore = round3(
    defenderTimingScore +
      stat(defender, 'counterTiming') * GRAPPLE.COUNTER_WEIGHT +
      stat(defender, 'reversals') * GRAPPLE.REVERSAL_WEIGHT +
      stat(defender, 'balance') * GRAPPLE.BALANCE_WEIGHT +
      defenderMomentumModifier +
      defenderStaminaModifier +
      defenderRandom
  );
  const margin = round3(attackerScore - defenderScore);
  let resultType = 'stalemate';
  let eventType = 'grapple_stalemate';
  if (margin >= 12) {
    resultType = 'attacker_advantage_clear';
    eventType = 'grapple_win';
  } else if (margin >= 3) {
    resultType = 'attacker_advantage_narrow';
    eventType = 'grapple_win';
  } else if (margin <= -10) {
    resultType = 'defender_reversal';
    eventType = 'grapple_reversal';
  } else if (Math.abs(margin) <= 2) {
    resultType = 'neutral_break';
    eventType = 'grapple_break';
  }

  if (eventType === 'grapple_win') {
    attacker.currentState = 'grapple_advantage';
    defender.currentState = 'move_selection_window';
  } else if (eventType === 'grapple_reversal') {
    attacker.currentState = 'reversed';
    defender.currentState = 'grapple_advantage';
  } else {
    attacker.currentState = 'neutral';
    defender.currentState = 'neutral';
  }

  const debug = {
    rangeCheck: startDebug.rangeCheck,
    facingCheck: startDebug.facingCheck,
    attackerTimingScore: round3(attackerTimingScore),
    defenderTimingScore: round3(defenderTimingScore),
    attackerStaminaModifier: round3(attackerStaminaModifier),
    defenderStaminaModifier: round3(defenderStaminaModifier),
    attackerMomentumModifier: round3(attackerMomentumModifier),
    defenderMomentumModifier: round3(defenderMomentumModifier),
    styleAffinityBonus: round3(styleAffinityBonus),
    weightClassModifier: round3(weightClassModifier),
    attackerRandom: round3(attackerRandom),
    defenderRandom: round3(defenderRandom),
    attackerScore,
    defenderScore,
    margin
  };
  pushEvent(state, {
    type: eventType,
    actorId: attacker.id,
    targetId: defender.id,
    result: resultType,
    stateBefore: 'grapple_contest',
    stateAfter: attacker.currentState,
    message: `${attacker.definition.name} grapple result: ${resultType}`,
    debugPayload: debug
  });

  return {
    resultType,
    debug
  };
}

export function resolveStrike(state, input) {
  const attacker = wrestlerById(state, input.attackerId);
  const defender = wrestlerById(state, input.defenderId);
  const move = state.movesById.get(input.moveId) ?? defaultStrikeMove(input.moveId);
  const combat = move.combat ?? {};
  const staminaBefore = attacker.stamina;
  const momentumBefore = attacker.momentum;
  const geometry = actionGeometry(state, attacker, defender, strikeRange(move));
  const staminaCost = Number(combat.staminaCost ?? 5);
  const debugBase = {
    moveId: move.id,
    distance: geometry.distance,
    range: geometry.range,
    rangeCheck: geometry.rangeCheck,
    facingCheck: geometry.facingCheck
  };

  if (!state.matchActive) {
    pushEvent(state, {
      type: 'strike_miss',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: move.id,
      result: 'match_inactive',
      stateBefore: attacker.currentState,
      stateAfter: attacker.currentState,
      message: `${attacker.definition.name} cannot strike after the match has ended`,
      debugPayload: { ...debugBase, hitChance: 0, rngRoll: null, rejected: true }
    });
    return { result: 'match_inactive', debug: { ...debugBase, hitChance: 0, rngRoll: null, rejected: true } };
  }

  if (isActionLocked(attacker) || attacker.stamina < Math.max(2, staminaCost * 0.35) || !geometry.rangeCheck || !geometry.facingCheck || defender.invulnerabilityFrames > 0) {
    attacker.stamina = clamp(attacker.stamina - staminaCost * 0.35, 0, 100);
    attacker.currentState = 'striking_recovery';
    pushEvent(state, {
      type: 'strike_miss',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: move.id,
      staminaBefore,
      staminaAfter: attacker.stamina,
      momentumBefore,
      momentumAfter: attacker.momentum,
      result: 'miss',
      stateBefore: 'neutral',
      stateAfter: attacker.currentState,
      message: `${attacker.definition.name} misses ${move.displayName ?? 'strike'}`,
      debugPayload: { ...debugBase, hitChance: 0, rngRoll: null }
    });
    return { result: 'miss', debug: { ...debugBase, hitChance: 0, rngRoll: null } };
  }

  const hitChance = clamp(
    0.48 +
      stat(attacker, 'strikingPower') * 0.0032 +
      attacker.momentum * 0.0012 -
      stat(defender, 'balance') * 0.0012 -
      stat(defender, 'toughness') * 0.0008 -
      stat(defender, 'counterTiming') * 0.0008 +
      clamp(attacker.stamina / 100, 0, 1) * 0.08,
    0.12,
    0.92
  );
  const rngRoll = state.rng.nextFloat();
  let result = 'miss';
  if (rngRoll <= hitChance * 0.72) {
    result = 'hit';
  } else if (rngRoll <= hitChance) {
    result = 'glancing_hit';
  }

  attacker.stamina = clamp(attacker.stamina - staminaCost, 0, 100);
  attacker.currentState = 'striking_recovery';
  if (result === 'miss') {
    pushEvent(state, {
      type: 'strike_miss',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: move.id,
      staminaBefore,
      staminaAfter: attacker.stamina,
      momentumBefore,
      momentumAfter: attacker.momentum,
      result,
      stateBefore: 'striking_startup',
      stateAfter: attacker.currentState,
      message: `${attacker.definition.name} misses ${move.displayName ?? 'strike'}`,
      debugPayload: { ...debugBase, hitChance: round3(hitChance), rngRoll: round5(rngRoll) }
    });
    return { result, debug: { ...debugBase, hitChance: round3(hitChance), rngRoll: round5(rngRoll) } };
  }

  const damageScale = result === 'glancing_hit' ? 0.45 : 1;
  const damageDelta = scaledDamage(combat.bodyPartDamage ?? { head: 1 }, damageScale);
  applyImpactDamage(defender, Number(combat.baseDamage ?? 2) * damageScale, damageDelta);
  attacker.momentum = clamp(attacker.momentum + Number(combat.momentumGain ?? 2) * damageScale, 0, 100);
  attacker.spirit = clamp(attacker.spirit + Number(combat.spiritEffect ?? 0) * Math.max(0, damageScale), 0, 100);
  defender.currentState = result === 'hit' ? 'selling' : 'stunned';
  state.crowdHeat = clamp(state.crowdHeat + Number(combat.crowdHeatGain ?? 0) * damageScale, 0, 100);
  const eventType = result === 'hit' || result === 'glancing_hit' ? 'strike_hit' : 'strike_miss';
  const debug = {
    ...debugBase,
    hitChance: round3(hitChance),
    rngRoll: round5(rngRoll),
    damageApplied: damageDelta,
    staminaBefore,
    staminaAfter: attacker.stamina,
    momentumBefore,
    momentumAfter: attacker.momentum
  };
  pushEvent(state, {
    type: eventType,
    actorId: attacker.id,
    targetId: defender.id,
    moveId: move.id,
    staminaBefore,
    staminaAfter: attacker.stamina,
    momentumBefore,
    momentumAfter: attacker.momentum,
    damageDelta,
    result,
    stateBefore: 'striking_active',
    stateAfter: attacker.currentState,
    message: `${attacker.definition.name} lands ${move.displayName ?? 'strike'}`,
    debugPayload: debug
  });
  if (attacker.stamina <= 20) {
    logStaminaLow(state, attacker);
  }
  return { result, debug };
}

export function checkMoveRequirements(state, input) {
  const attacker = wrestlerById(state, input.attackerId);
  const defender = wrestlerById(state, input.defenderId);
  const move = state.movesById.get(input.moveId);
  const failedRequirements = [];
  const context = {
    moveId: input.moveId,
    attackerState: attacker?.currentState,
    defenderState: defender?.currentState,
    ringZone: attacker ? state.ring.zoneFor(attacker.position) : 'unknown',
    positionContext: attacker && defender ? positionContextFor(state, attacker, defender) : 'unknown',
    matchStage: state.matchStage,
    attackerWeightClass: attacker?.definition?.weightClass,
    attackerMoves: attacker ? allMoveIdsFor(attacker.definition) : []
  };

  if (!move) {
    failedRequirements.push('move_exists');
    return resultForRequirements(false, 'Unknown move id', failedRequirements, context);
  }
  context.category = move.category;
  context.requiredPosition = move.requiredPosition;

  if (!input.debugOverride && !allMoveIdsFor(attacker.definition).includes(move.id)) {
    failedRequirements.push('moveset_contains_move');
  }
  if (!stateAllowsMove(attacker, move)) {
    failedRequirements.push('attacker_state');
  }
  if (!defenderAllowsMove(defender, move)) {
    failedRequirements.push('defender_state');
  }
  if (!positionMatches(move.requiredPosition, context.positionContext)) {
    failedRequirements.push('required_position');
  }
  const requirements = move.requirements ?? {};
  if (attacker.stamina < Number(requirements.minStamina ?? 0)) {
    failedRequirements.push('min_stamina');
  }
  if (attacker.momentum < Number(requirements.minMomentum ?? 0)) {
    failedRequirements.push('min_momentum');
  }
  if (defender.health < Number(requirements.minHealthTarget ?? 0)) {
    failedRequirements.push('min_health_target');
  }
  if (Array.isArray(requirements.allowedRingZones) && !requirements.allowedRingZones.includes(context.ringZone)) {
    failedRequirements.push('ring_zone');
  }
  if (Array.isArray(requirements.allowedMatchStage) && !requirements.allowedMatchStage.includes(state.matchStage)) {
    failedRequirements.push('match_stage');
  }
  if (Array.isArray(move.weightClassCompatibility) && !move.weightClassCompatibility.includes(attacker.definition.weightClass)) {
    failedRequirements.push('weight_class');
  }
  if (Array.isArray(requirements.requiredSkillTags) && requirements.requiredSkillTags.length > 0 && Array.isArray(attacker.definition.skillTags)) {
    for (const tag of requirements.requiredSkillTags) {
      if (!attacker.definition.skillTags.includes(tag)) {
        failedRequirements.push(`skill_tag:${tag}`);
      }
    }
  }

  const allowed = failedRequirements.length === 0;
  return resultForRequirements(allowed, allowed ? 'allowed' : `Failed requirements: ${failedRequirements.join(', ')}`, failedRequirements, context);
}

export function startMove(state, input) {
  const requirement = checkMoveRequirements(state, input);
  if (!requirement.allowed) {
    pushEvent(state, {
      type: 'move_start',
      actorId: input.attackerId,
      targetId: input.defenderId,
      moveId: input.moveId,
      result: 'move_blocked_invalid_requirement',
      message: `Move blocked: ${requirement.reason}`,
      debugPayload: requirement
    });
    return { result: 'move_blocked_invalid_requirement', requirement };
  }

  const attacker = wrestlerById(state, input.attackerId);
  const defender = wrestlerById(state, input.defenderId);
  const move = state.movesById.get(input.moveId);
  const combat = move.combat ?? {};
  const timing = {
    startupFrames: Number(move.timing?.startupFrames ?? 1),
    activeFrames: Number(move.timing?.activeFrames ?? 1),
    impactFrame: Number(move.timing?.impactFrame ?? 1),
    recoveryFrames: Number(move.timing?.recoveryFrames ?? 1)
  };
  const staminaBefore = attacker.stamina;
  const momentumBefore = attacker.momentum;
  attacker.stamina = clamp(attacker.stamina - Number(combat.staminaCost ?? 0), 0, 100);
  attacker.currentState = 'move_startup';
  attacker.currentMoveId = move.id;
  attacker.currentTargetId = defender.id;
  attacker.stateTimerFrames = 0;
  attacker.actionLockFrames = timing.impactFrame + timing.recoveryFrames;
  defender.currentState = 'move_execution';
  pushEvent(state, {
    type: 'move_start',
    actorId: attacker.id,
    targetId: defender.id,
    moveId: move.id,
    staminaBefore,
    staminaAfter: attacker.stamina,
    momentumBefore,
    momentumAfter: attacker.momentum,
    result: 'move_started',
    stateBefore: requirement.computedContext.attackerState,
    stateAfter: attacker.currentState,
    message: `${attacker.definition.name} starts ${move.displayName}`,
    debugPayload: { requirement, timing }
  });

  return {
    result: 'move_started',
    move,
    attackerId: attacker.id,
    defenderId: defender.id,
    frame: 0,
    timing,
    phase: 'startup',
    impactApplied: false,
    finished: false
  };
}

export function stepMove(state, runtime, frames = 1) {
  const attacker = wrestlerById(state, runtime.attackerId);
  const defender = wrestlerById(state, runtime.defenderId);
  for (let i = 0; i < frames; i += 1) {
    if (runtime.finished) break;
    runtime.frame += 1;
    state.frame += 1;
    state.elapsedSeconds = Number((state.frame * state.fixedDelta).toFixed(4));
    attacker.stateTimerFrames = runtime.frame;

    if (!runtime.impactApplied && runtime.frame >= runtime.timing.impactFrame) {
      runtime.phase = 'impact';
      attacker.currentState = 'move_impact';
      applyMoveImpact(state, runtime.move, attacker, defender);
      runtime.impactApplied = true;
    } else if (runtime.frame >= runtime.timing.impactFrame + runtime.timing.recoveryFrames) {
      runtime.phase = 'recovery';
      runtime.finished = true;
      attacker.currentState = 'move_recovery';
      defender.currentState = defender.isGrounded ? 'grounded' : 'selling';
      pushEvent(state, {
        type: 'move_recovery',
        actorId: attacker.id,
        targetId: defender.id,
        moveId: runtime.move.id,
        result: 'move_finished',
        stateBefore: 'move_impact',
        stateAfter: attacker.currentState,
        message: `${attacker.definition.name} recovers after ${runtime.move.displayName}`,
        debugPayload: { frame: runtime.frame, phase: runtime.phase }
      });
    } else if (runtime.frame >= runtime.timing.startupFrames) {
      runtime.phase = 'execution';
      attacker.currentState = 'move_execution';
    }
  }
  return runtime;
}

export function calculateReversalChance(defender, move, state) {
  if (!move) {
    return { chance: 0, result: 'no_window', debug: { reason: 'missing_move' } };
  }
  const difficulty = Number(move.combat?.reversalDifficulty ?? 35);
  const damagePenalty = (defender.bodyDamage.head + defender.bodyDamage.torso + defender.bodyDamage.leftArm + defender.bodyDamage.rightArm) * 0.0008;
  const stageBonus = state.matchStage === 'late' ? 0.035 : state.matchStage === 'mid' ? 0.015 : 0;
  const chance = clamp(
    0.05 +
      stat(defender, 'reversals') * 0.003 +
      stat(defender, 'counterTiming') * 0.0022 +
      defender.stamina * 0.001 +
      defender.momentum * 0.0008 +
      stageBonus -
      difficulty * 0.0032 -
      damagePenalty,
    0.02,
    0.75
  );
  return {
    chance: round3(chance),
    result: 'window_available',
    debug: {
      difficulty,
      damagePenalty: round3(damagePenalty),
      stageBonus: round3(stageBonus),
      reversals: stat(defender, 'reversals'),
      counterTiming: stat(defender, 'counterTiming')
    }
  };
}

export function tryReversal(state, defenderId, moveId) {
  const defender = wrestlerById(state, defenderId);
  const move = state.movesById.get(moveId);
  const chanceResult = calculateReversalChance(defender, move, state);
  if (chanceResult.result === 'no_window') {
    return { result: 'no_window', debug: chanceResult.debug };
  }
  const rngRoll = state.rng.nextFloat();
  const result = rngRoll <= chanceResult.chance ? 'success' : 'failed';
  if (result === 'success') {
    defender.currentState = 'reversed';
  }
  return {
    result,
    debug: {
      ...chanceResult.debug,
      chance: chanceResult.chance,
      rngRoll: round5(rngRoll)
    }
  };
}

function applyMoveImpact(state, move, attacker, defender) {
  const combat = move.combat ?? {};
  const momentumBefore = attacker.momentum;
  const staminaBefore = attacker.stamina;
  const damageDelta = combat.bodyPartDamage ?? {};
  applyImpactDamage(defender, Number(combat.baseDamage ?? 0), damageDelta);
  attacker.momentum = clamp(attacker.momentum + Number(combat.momentumGain ?? 0), 0, 100);
  attacker.spirit = clamp(attacker.spirit + Number(combat.spiritEffect ?? 0), 0, 100);
  state.crowdHeat = clamp(state.crowdHeat + Number(combat.crowdHeatGain ?? 0), 0, 100);
  const pinSetup = calculatePinSetup(move, attacker, defender);
  const submissionSetup = calculateSubmissionSetup(move, attacker, defender);
  attacker.pinSetupScore = clamp(attacker.pinSetupScore + pinSetup.score, 0, 100);
  attacker.submissionSetupScore = clamp(attacker.submissionSetupScore + submissionSetup.score, 0, 100);
  if (Number(combat.knockdownTime ?? 0) > 0) {
    defender.isGrounded = true;
    defender.currentState = 'grounded';
  } else {
    defender.currentState = 'selling';
  }
  if (attacker.momentum >= Number(attacker.definition.finisherThreshold ?? 72)) {
    pushEvent(state, {
      type: 'finisher_ready',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: move.id,
      result: 'threshold_crossed',
      message: `${attacker.definition.name} is finisher-ready`,
      debugPayload: {
        momentum: attacker.momentum,
        threshold: attacker.definition.finisherThreshold
      }
    });
  }
  pushEvent(state, {
    type: 'move_impact',
    actorId: attacker.id,
    targetId: defender.id,
    moveId: move.id,
    staminaBefore,
    staminaAfter: attacker.stamina,
    momentumBefore,
    momentumAfter: attacker.momentum,
    damageDelta,
    result: 'move_impact_applied',
    stateBefore: 'move_execution',
    stateAfter: attacker.currentState,
    message: `${attacker.definition.name} impacts with ${move.displayName}`,
    debugPayload: {
      bodyDamage: { ...defender.bodyDamage },
      pinSetup,
      submissionSetup,
      crowdHeat: state.crowdHeat
    }
  });
  if (attacker.stamina <= 20) {
    logStaminaLow(state, attacker);
  }
}

function calculatePinSetup(move, attacker, defender) {
  const base = Number(move.combat?.pinSetupChance ?? 0) * 100;
  const groundedBonus = defender.isGrounded ? 6 : 0;
  const pinningBonus = stat(attacker, 'pinning') * 0.04;
  return {
    score: round3(clamp(base + groundedBonus + pinningBonus, 0, 100)),
    base: round3(base),
    groundedBonus,
    pinningBonus: round3(pinningBonus)
  };
}

function calculateSubmissionSetup(move, attacker, defender) {
  const base = Number(move.combat?.submissionSetupChance ?? 0) * 100;
  const bodyDamageBonus = Math.max(...Object.values(defender.bodyDamage)) * 0.06;
  const submissionBonus = stat(attacker, 'submissions') * 0.035;
  return {
    score: round3(clamp(base + bodyDamageBonus + submissionBonus, 0, 100)),
    base: round3(base),
    bodyDamageBonus: round3(bodyDamageBonus),
    submissionBonus: round3(submissionBonus)
  };
}

function createRuntimeWrestler(definition, position, index) {
  return {
    id: definition.id,
    slot: index,
    definition: structuredClone(definition),
    position,
    facing: index === 0 ? 1 : -1,
    health: 100,
    stamina: 100,
    spirit: 60,
    momentum: 0,
    crowdHeat: 0,
    consciousness: 100,
    currentState: 'neutral',
    currentMoveId: null,
    currentTargetId: null,
    stateTimerFrames: 0,
    actionLockFrames: 0,
    invulnerabilityFrames: 0,
    reversalWindowFrames: 0,
    lastActionFrame: -1,
    comboOrSequenceContext: null,
    isGrounded: false,
    temporaryModifiers: [],
    pinSetupScore: 0,
    submissionSetupScore: 0,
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

function applyImpactDamage(target, baseDamage, bodyPartDamage) {
  target.health = clamp(target.health - baseDamage, 0, 100);
  target.consciousness = clamp(target.consciousness - baseDamage * 0.35 - (bodyPartDamage.head ?? 0) * 0.05, 0, 100);
  for (const [part, value] of Object.entries(bodyPartDamage)) {
    if (target.bodyDamage[part] !== undefined) {
      target.bodyDamage[part] = clamp(target.bodyDamage[part] + value, 0, 100);
    }
  }
}

function scaledDamage(bodyPartDamage, scale) {
  return Object.fromEntries(Object.entries(bodyPartDamage).map(([part, value]) => [part, round3(value * scale)]));
}

function resultForRequirements(allowed, reason, failedRequirements, context) {
  return {
    allowed,
    reason,
    failedRequirements,
    computedContext: context
  };
}

function stateAllowsMove(attacker, move) {
  if (move.category?.startsWith('strike')) {
    return !isActionLocked(attacker) || attacker.currentState === 'approach';
  }
  if (move.category === 'submission') {
    return ['submission_attempt', 'grapple_advantage', 'move_selection_window'].includes(attacker.currentState);
  }
  if (move.category === 'finisher') {
    return ['finisher_ready', 'grapple_advantage', 'move_selection_window'].includes(attacker.currentState);
  }
  return ['grapple_advantage', 'move_selection_window', 'neutral'].includes(attacker.currentState);
}

function defenderAllowsMove(defender, move) {
  if (move.requiredPosition?.startsWith('ground')) {
    return defender.isGrounded || ['grounded', 'selling', 'grapple_contest'].includes(defender.currentState);
  }
  return !['submitted', 'pinned'].includes(defender.currentState);
}

function positionContextFor(state, attacker, defender) {
  const zone = state.ring.zoneFor(attacker.position);
  if (attacker.isGrounded || defender.isGrounded || defender.currentState === 'grounded') {
    return 'ground_front';
  }
  if (zone.startsWith('corner_')) {
    return 'corner_front';
  }
  return 'standing_front';
}

function positionMatches(requiredPosition, computedPosition) {
  if (!requiredPosition) return true;
  if (requiredPosition === computedPosition) return true;
  if (requiredPosition === 'standing_front' && computedPosition === 'corner_front') return true;
  return false;
}

function actionGeometry(state, attacker, defender, range) {
  const distance = distanceBetween(attacker.position, defender.position);
  return {
    distance: round3(distance),
    range,
    rangeCheck: distance <= range,
    facingCheck: isFacing(attacker, defender)
  };
}

function isFacing(attacker, defender) {
  if (attacker.facing >= 0) {
    return defender.position.x >= attacker.position.x - 0.2;
  }
  return defender.position.x <= attacker.position.x + 0.2;
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function strikeRange(move) {
  if (move.category === 'strike_heavy') return 6.5;
  if (move.requiredPosition === 'corner_front') return 10;
  return 5.5;
}

function styleAffinity(attacker, move) {
  if (!move || !Array.isArray(move.styleAffinity)) {
    return 0;
  }
  return move.styleAffinity.includes(attacker.definition.style) ? GRAPPLE.STYLE_AFFINITY_BONUS : 0;
}

function weightClassModifierFor(attackerClass, defenderClass) {
  return ((WEIGHT_RANK[attackerClass] ?? 2) - (WEIGHT_RANK[defenderClass] ?? 2)) * GRAPPLE.WEIGHT_CLASS_STEP;
}

function allMoveIdsFor(definition) {
  return [
    ...Object.values(definition.moveset ?? {}).flat(),
    definition.signature,
    definition.finisher
  ].filter(Boolean);
}

function isActionLocked(wrestler) {
  return LOCKED_STATES.has(wrestler.currentState) || wrestler.actionLockFrames > 0;
}

function wrestlerById(state, wrestlerId) {
  const wrestler = state.wrestlers.find((item) => item.id === wrestlerId);
  if (!wrestler) {
    throw new Error(`Unknown wrestler id: ${wrestlerId}`);
  }
  return wrestler;
}

function stat(wrestler, name, fallback = 50) {
  return Number(wrestler.definition.stats?.[name] ?? fallback);
}

function defaultStrikeMove(moveId) {
  return {
    id: moveId ?? 'default_strike',
    displayName: 'Default Strike',
    category: 'strike_light',
    combat: {
      baseDamage: 2,
      bodyPartDamage: { head: 1 },
      staminaCost: 5,
      momentumGain: 2,
      spiritEffect: 0,
      crowdHeatGain: 1
    }
  };
}

function logStaminaLow(state, wrestler) {
  pushEvent(state, {
    type: 'stamina_low',
    actorId: wrestler.id,
    targetId: null,
    result: 'low_stamina',
    message: `${wrestler.definition.name} is running low on stamina`,
    debugPayload: {
      stamina: wrestler.stamina
    }
  });
}

function pushEvent(state, partial) {
  const actor = state.wrestlers.find((wrestler) => wrestler.id === partial.actorId);
  const position = actor?.position ?? { x: state.ring.width / 2, y: state.ring.depth / 2 };
  state.eventLog.push({
    timestamp: state.elapsedSeconds,
    frame: state.frame,
    type: partial.type,
    actorId: partial.actorId,
    targetId: partial.targetId ?? null,
    moveId: partial.moveId ?? null,
    ringZone: state.ring.zoneFor(position),
    stateBefore: partial.stateBefore ?? null,
    stateAfter: partial.stateAfter ?? null,
    staminaBefore: partial.staminaBefore ?? null,
    staminaAfter: partial.staminaAfter ?? null,
    momentumBefore: partial.momentumBefore ?? null,
    momentumAfter: partial.momentumAfter ?? null,
    damageDelta: partial.damageDelta ?? null,
    result: partial.result ?? null,
    message: partial.message ?? '',
    debugPayload: partial.debugPayload ?? {}
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round3(value) {
  return Number(value.toFixed(3));
}

function round5(value) {
  return Number(value.toFixed(5));
}
