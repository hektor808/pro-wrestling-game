import { createCombatState } from './combat_harness.mjs';

const PIN_COUNT_INTERVAL_FRAMES = 60;
const PIN_DISTANCE = 7.5;
const SUBMISSION_DISTANCE = 8;
const SUBMISSION_TICK_FRAMES = 30;

const DEFAULT_RULES = {
  id: 'standard_singles',
  winByPinfall: true,
  winBySubmission: true,
  winByCountOut: true,
  ropeBreaks: true,
  timeLimitSeconds: 1200,
  ringOutCount: 20,
  refereeStrictness: 65,
  matchType: 'standard_singles'
};

const PIN_ELIGIBLE_STATES = new Set(['grounded', 'selling', 'stunned', 'move_recovery', 'reversed']);
const SUBMISSION_ELIGIBLE_STATES = new Set(['grounded', 'selling', 'stunned', 'move_recovery', 'reversed']);

export function createRefereeState(content, { seed, wrestlerA, wrestlerB, rulesId = 'standard_singles', rulesOverride = {} }) {
  const state = createCombatState(content, { seed, wrestlerA, wrestlerB, rulesId });
  const rules = content.rules.find((item) => item.id === rulesId) ?? {};
  state.rules = {
    ...DEFAULT_RULES,
    ...structuredClone(rules),
    ...structuredClone(rulesOverride)
  };
  state.matchStatus = 'active';
  state.winnerId = null;
  state.loserId = null;
  state.finishType = null;
  state.finishMoveId = null;
  state.finishTimeSeconds = null;
  state.finishFrame = null;
  state.resultSummary = '';
  state.lastNearFallCount = 0;
  state.activePin = null;
  state.activeSubmission = null;
  state.matchResult = null;
  state.outsideRingState = null;
  return state;
}

export function startPin(state, attackerId, defenderId, sourceMoveId = '') {
  if (!isMatchActive(state)) {
    return { started: false, reason: 'match_not_active' };
  }
  if (!state.rules.winByPinfall) {
    return { started: false, reason: 'pinfall_disabled' };
  }
  if (state.activePin || state.activeSubmission) {
    return { started: false, reason: 'referee_sequence_active' };
  }

  const attacker = wrestlerById(state, attackerId);
  const defender = wrestlerById(state, defenderId);
  if (!isPinEligible(defender)) {
    return { started: false, reason: 'defender_not_pin_eligible' };
  }
  const ropeBreak = checkRopeBreak(state, defenderId, { sequence: 'pin', attackerId });
  if (ropeBreak.result === 'break_triggered') {
    return { started: false, reason: 'rope_break', debug: ropeBreak.debug };
  }
  const proximity = distanceBetween(attacker.position, defender.position);
  if (proximity > PIN_DISTANCE) {
    return { started: false, reason: 'out_of_pin_range', debug: { proximity, range: PIN_DISTANCE } };
  }

  const debug = calculatePinDebug(state, attacker, defender, sourceMoveId);
  state.matchStatus = 'pin_attempt';
  attacker.currentState = 'pinning';
  defender.currentState = 'pinned';
  defender.isGrounded = true;
  state.activePin = {
    attackerId,
    defenderId,
    sourceMoveId,
    startedFrame: state.frame,
    currentCount: 0,
    nextCountFrame: state.frame + PIN_COUNT_INTERVAL_FRAMES,
    pinScore: debug.pinScore,
    kickoutScore: debug.kickoutScore,
    kickoutChances: debug.kickoutChances,
    escapeRolls: [],
    ropeBreakChecked: true,
    isFinished: false,
    debug
  };

  pushRefereeEvent(state, {
    type: 'pin_start',
    actorId: attackerId,
    targetId: defenderId,
    moveId: sourceMoveId,
    result: 'pin_started',
    stateBefore: 'active',
    stateAfter: 'pin_attempt',
    message: `${attacker.definition.name} covers ${defender.definition.name}`,
    debugPayload: debug
  });
  return { started: true, debug };
}

export function updatePin(state, deltaFrames = 1) {
  if (!state.activePin || !isMatchActive(state)) {
    return { updated: false, reason: 'no_active_pin' };
  }

  advanceClock(state, deltaFrames);
  const pin = state.activePin;
  const attacker = wrestlerById(state, pin.attackerId);
  const defender = wrestlerById(state, pin.defenderId);

  const ropeBreak = checkRopeBreak(state, pin.defenderId, { sequence: 'pin', attackerId: pin.attackerId, suppressLogWhenNoBreak: true });
  if (ropeBreak.result === 'break_triggered') {
    finishPinWithoutMatchEnd(state, 'rope_break', 'Rope break cancels the pin');
    return { updated: true, result: 'rope_break', debug: ropeBreak.debug };
  }

  while (state.activePin && state.frame >= pin.nextCountFrame && pin.currentCount < 3) {
    pin.currentCount += 1;
    pin.nextCountFrame += PIN_COUNT_INTERVAL_FRAMES;
    pushRefereeEvent(state, {
      type: 'pin_count',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: pin.sourceMoveId,
      result: pin.currentCount,
      message: `Referee count ${pin.currentCount}`,
      debugPayload: {
        currentCount: pin.currentCount,
        pinScore: pin.pinScore,
        kickoutScore: pin.kickoutScore,
        kickoutChance: pin.kickoutChances[String(pin.currentCount)] ?? 0
      }
    });

    if (pin.currentCount < 3 && shouldKickOut(state, pin, defender)) {
      const count = pin.currentCount;
      if (count >= 2) {
        state.lastNearFallCount = count;
        pushRefereeEvent(state, {
          type: 'near_fall',
          actorId: defender.id,
          targetId: attacker.id,
          moveId: pin.sourceMoveId,
          result: count,
          message: `${defender.definition.name} survives at ${count}`,
          debugPayload: { count, pinScore: pin.pinScore, kickoutScore: pin.kickoutScore }
        });
      }
      finishPinWithoutMatchEnd(state, 'pin_escape', `${defender.definition.name} kicks out`);
      return { updated: true, result: 'pin_escape', count };
    }

    if (pin.currentCount >= 3) {
      return endMatch(state, attacker.id, defender.id, 'pinfall', pin.sourceMoveId, `${attacker.definition.name} wins by pinfall`);
    }
  }

  return { updated: true, result: 'pin_continues', debug: pin.debug };
}

export function startSubmission(state, attackerId, defenderId, moveId = '') {
  if (!isMatchActive(state)) {
    return { started: false, reason: 'match_not_active' };
  }
  if (!state.rules.winBySubmission) {
    return { started: false, reason: 'submission_disabled' };
  }
  if (state.activePin || state.activeSubmission) {
    return { started: false, reason: 'referee_sequence_active' };
  }

  const attacker = wrestlerById(state, attackerId);
  const defender = wrestlerById(state, defenderId);
  const move = state.movesById.get(moveId) ?? null;
  const hasSetup = attacker.submissionSetupScore > 0 || move?.category === 'submission' || move?.tags?.includes('submission');
  if (!hasSetup) {
    return { started: false, reason: 'no_submission_setup' };
  }
  if (!isSubmissionEligible(defender)) {
    return { started: false, reason: 'defender_not_submission_eligible' };
  }
  const staminaCost = Number(move?.combat?.staminaCost ?? 10) * 0.35;
  if (attacker.stamina < Math.max(4, staminaCost)) {
    return { started: false, reason: 'insufficient_stamina' };
  }

  const ropeBreak = checkRopeBreak(state, defenderId, { sequence: 'submission', attackerId });
  if (ropeBreak.result === 'break_triggered') {
    return { started: false, reason: 'rope_break', debug: ropeBreak.debug };
  }
  if (distanceBetween(attacker.position, defender.position) > SUBMISSION_DISTANCE) {
    return { started: false, reason: 'out_of_submission_range' };
  }

  const debug = calculateSubmissionDebug(state, attacker, defender, move);
  attacker.stamina = clamp(attacker.stamina - staminaCost, 0, 100);
  state.matchStatus = 'submission_attempt';
  attacker.currentState = 'submitting';
  defender.currentState = 'submitted';
  defender.isGrounded = true;
  state.activeSubmission = {
    attackerId,
    defenderId,
    moveId,
    targetBodyPart: debug.targetBodyPart,
    startedFrame: state.frame,
    pressure: debug.initialPressure,
    defenderResistance: debug.defenderResistance,
    ropeCrawlProgress: 0,
    lastPressureTickFrame: state.frame,
    isFinished: false,
    debug
  };

  pushRefereeEvent(state, {
    type: 'submission_start',
    actorId: attackerId,
    targetId: defenderId,
    moveId,
    result: 'submission_started',
    stateBefore: 'active',
    stateAfter: 'submission_attempt',
    message: `${attacker.definition.name} traps ${defender.definition.name} in ${move?.displayName ?? 'a hold'}`,
    debugPayload: debug
  });
  return { started: true, debug };
}

export function updateSubmission(state, deltaFrames = 1) {
  if (!state.activeSubmission || !isMatchActive(state)) {
    return { updated: false, reason: 'no_active_submission' };
  }

  advanceClock(state, deltaFrames);
  const submission = state.activeSubmission;
  const attacker = wrestlerById(state, submission.attackerId);
  const defender = wrestlerById(state, submission.defenderId);

  const ropeBreak = checkRopeBreak(state, submission.defenderId, {
    sequence: 'submission',
    attackerId: submission.attackerId,
    suppressLogWhenNoBreak: true
  });
  if (ropeBreak.result === 'break_triggered') {
    finishSubmissionWithoutMatchEnd(state, 'rope_break', 'Rope break forces the hold to be released');
    return { updated: true, result: 'rope_break', debug: ropeBreak.debug };
  }

  while (state.activeSubmission && state.frame - submission.lastPressureTickFrame >= SUBMISSION_TICK_FRAMES) {
    submission.lastPressureTickFrame += SUBMISSION_TICK_FRAMES;
    const pressureGain = calculateSubmissionPressureGain(attacker, defender, submission);
    submission.pressure = round3(clamp(submission.pressure + pressureGain, 0, 150));
    attacker.stamina = clamp(attacker.stamina - 1.4, 0, 100);
    submission.ropeCrawlProgress = round3(clamp(submission.ropeCrawlProgress + stat(defender, 'ropeAwareness') * 0.006, 0, 100));
    const tapChance = calculateTapChance(submission.pressure, submission.defenderResistance, defender);
    pushRefereeEvent(state, {
      type: 'submission_pressure',
      actorId: attacker.id,
      targetId: defender.id,
      moveId: submission.moveId,
      result: round3(submission.pressure),
      message: `${attacker.definition.name} increases the pressure`,
      debugPayload: {
        pressure: submission.pressure,
        pressureGain: round3(pressureGain),
        defenderResistance: submission.defenderResistance,
        tapChance,
        ropeCrawlProgress: submission.ropeCrawlProgress
      }
    });

    if (state.frame - submission.startedFrame >= 120 && tapChance >= 0.08 && state.rng.nextFloat() <= tapChance) {
      pushRefereeEvent(state, {
        type: 'submission_tap',
        actorId: defender.id,
        targetId: attacker.id,
        moveId: submission.moveId,
        result: 'tap_out',
        message: `${defender.definition.name} submits`,
        debugPayload: { pressure: submission.pressure, tapChance }
      });
      return endMatch(state, attacker.id, defender.id, 'submission', submission.moveId, `${attacker.definition.name} wins by submission`);
    }

    if (attacker.stamina <= 1) {
      finishSubmissionWithoutMatchEnd(state, 'submission_escape', `${attacker.definition.name} cannot keep the hold applied`);
      return { updated: true, result: 'submission_escape' };
    }
  }

  return { updated: true, result: 'submission_continues', debug: submission.debug };
}

export function checkTimeLimit(state) {
  if (!isMatchActive(state)) {
    return { ended: false, reason: 'match_not_active' };
  }
  const limit = Number(state.rules.timeLimitSeconds ?? 0);
  if (limit <= 0 || state.elapsedSeconds < limit) {
    return { ended: false, reason: 'time_remaining' };
  }
  return endMatch(state, null, null, 'time_limit_draw', null, 'Time limit draw', { isDraw: true });
}

export function checkCountOut(state) {
  if (!isMatchActive(state)) {
    return { active: false, reason: 'match_not_active' };
  }
  if (!state.rules.winByCountOut) {
    return { active: false, reason: 'count_out_disabled' };
  }
  if (!state.outsideRingState) {
    return { active: false, reason: 'no_outside_ring_state' };
  }
  return { active: false, reason: 'outside_ring_not_implemented' };
}

export function endMatch(state, winnerId, loserId, finishType, finishMoveId = null, reason = '', options = {}) {
  if (state.matchResult || state.matchStatus === 'ended' || state.matchStatus === 'draw') {
    return { ended: false, reason: 'already_ended', matchResult: state.matchResult };
  }

  const isDraw = Boolean(options.isDraw);
  state.matchActive = false;
  state.matchStatus = isDraw ? 'draw' : 'ended';
  state.winnerId = winnerId;
  state.loserId = loserId;
  state.finishType = finishType;
  state.finishMoveId = finishMoveId;
  state.finishTimeSeconds = state.elapsedSeconds;
  state.finishFrame = state.frame;
  state.resultSummary = reason;
  state.activePin = null;
  state.activeSubmission = null;
  state.matchResult = {
    winnerId,
    loserId,
    isDraw,
    finishType,
    finishMoveId,
    finishFrame: state.frame,
    finishTimeSeconds: round3(state.elapsedSeconds),
    finishMessage: reason,
    eventLogDigest: state.eventLog.slice(-8).map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}`),
    statsSnapshot: state.wrestlers.map((wrestler) => ({
      id: wrestler.id,
      stamina: round3(wrestler.stamina),
      spirit: round3(wrestler.spirit),
      momentum: round3(wrestler.momentum),
      health: round3(wrestler.health),
      bodyDamage: { ...wrestler.bodyDamage }
    }))
  };

  if (finishType === 'time_limit_draw') {
    pushRefereeEvent(state, {
      type: 'time_limit_draw',
      actorId: null,
      targetId: null,
      result: 'draw',
      message: reason,
      debugPayload: { timeLimitSeconds: state.rules.timeLimitSeconds, elapsedSeconds: state.elapsedSeconds }
    });
  }
  pushRefereeEvent(state, {
    type: 'match_end',
    actorId: winnerId,
    targetId: loserId,
    moveId: finishMoveId,
    result: finishType,
    message: reason,
    debugPayload: state.matchResult
  });
  return { ended: true, matchResult: state.matchResult };
}

export function getRefereeDebugInfo(state) {
  return {
    matchStatus: state.matchStatus,
    winnerId: state.winnerId,
    loserId: state.loserId,
    finishType: state.finishType,
    lastNearFallCount: state.lastNearFallCount,
    activePin: state.activePin
      ? {
          attackerId: state.activePin.attackerId,
          defenderId: state.activePin.defenderId,
          currentCount: state.activePin.currentCount,
          nextCountFrame: state.activePin.nextCountFrame,
          pinScore: state.activePin.pinScore,
          kickoutScore: state.activePin.kickoutScore,
          kickoutChances: state.activePin.kickoutChances
        }
      : null,
    activeSubmission: state.activeSubmission
      ? {
          attackerId: state.activeSubmission.attackerId,
          defenderId: state.activeSubmission.defenderId,
          moveId: state.activeSubmission.moveId,
          pressure: state.activeSubmission.pressure,
          defenderResistance: state.activeSubmission.defenderResistance,
          targetBodyPart: state.activeSubmission.targetBodyPart,
          ropeCrawlProgress: state.activeSubmission.ropeCrawlProgress
        }
      : null,
    ropeBreakStatus: state.wrestlers.map((wrestler) => ({
      id: wrestler.id,
      distanceToRope: round3(distanceToNearestRope(state, wrestler.position)),
      available: state.ring.isRopeBreakAvailable(wrestler.position)
    })),
    matchResult: state.matchResult
  };
}

function calculatePinDebug(state, attacker, defender, sourceMoveId) {
  const move = state.movesById.get(sourceMoveId) ?? {};
  const combat = move.combat ?? {};
  const headDamage = defender.bodyDamage.head ?? 0;
  const torsoDamage = defender.bodyDamage.torso ?? 0;
  const stageBonus = state.matchStage === 'late' ? 16 : state.matchStage === 'mid' ? 8 : 0;
  const durationBonus = clamp(state.elapsedSeconds / 90, 0, 12);
  const finisherBonus = move.category === 'finisher' || move.tags?.includes('finisher') ? 18 : move.tags?.includes('signature') ? 10 : 0;
  const pinScore = round3(
    clamp(
      stat(attacker, 'pinning') * 0.16 +
        attacker.momentum * 0.22 +
        attacker.pinSetupScore * 0.45 +
        Number(combat.baseDamage ?? 0) * 0.8 +
        Number(combat.pinSetupChance ?? 0) * 52 +
        headDamage * 0.22 +
        torsoDamage * 0.24 +
        (100 - defender.stamina) * 0.18 +
        (100 - defender.spirit) * 0.1 +
        stageBonus +
        durationBonus +
        finisherBonus,
      0,
      150
    )
  );
  const kickoutScore = round3(
    clamp(
      defender.spirit * 0.46 +
        defender.stamina * 0.25 +
        stat(defender, 'resilience') * 0.26 +
        stat(defender, 'toughness') * 0.14 +
        stat(defender, 'recovery') * 0.1 -
        (headDamage + torsoDamage) * 0.16 -
        stat(attacker, 'pinning') * 0.06 -
        attacker.momentum * 0.04 -
        attacker.pinSetupScore * 0.05,
      0,
      150
    )
  );
  const pinfallRisk = clamp((pinScore - kickoutScore + 70) / 140, 0.03, 0.97);
  const kickoutChances = {
    1: round3(clamp(0.96 - pinfallRisk * 0.55, 0.18, 0.96)),
    2: round3(clamp(0.78 - pinfallRisk * 0.48 + (defender.spirit >= 80 ? 0.12 : 0), 0.08, 0.92)),
    3: round3(clamp(0.44 - pinfallRisk * 0.48 + (defender.spirit >= 90 ? 0.12 : 0), 0.02, 0.86))
  };
  return {
    pinScore,
    kickoutScore,
    pinfallRisk: round3(pinfallRisk),
    kickoutChances,
    stageBonus,
    durationBonus: round3(durationBonus),
    finisherBonus,
    headDamage,
    torsoDamage
  };
}

function shouldKickOut(state, pin, defender) {
  const count = pin.currentCount;
  if (count <= 1) {
    return false;
  }
  if (count === 2 && defender.spirit >= 85 && pin.kickoutScore >= 45) {
    pin.escapeRolls.push({ count, roll: 0, chance: 1, dramaticSpiritEscape: true });
    return true;
  }
  const chance = pin.kickoutChances[String(count)] ?? 0;
  const roll = state.rng.nextFloat();
  pin.escapeRolls.push({ count, roll: round5(roll), chance });
  return roll <= chance;
}

function calculateSubmissionDebug(state, attacker, defender, move) {
  const targetBodyPart = targetBodyPartFor(move);
  const targetDamage = damageForTarget(defender, targetBodyPart);
  const combat = move?.combat ?? {};
  const targetDamageModifier = round3(targetDamage * 0.2);
  const initialPressure = round3(
    clamp(
      8 +
        stat(attacker, 'submissions') * 0.12 +
        attacker.stamina * 0.04 +
        attacker.momentum * 0.05 +
        attacker.submissionSetupScore * 0.18 +
        targetDamageModifier +
        Number(combat.submissionSetupChance ?? 0) * 30,
      0,
      100
    )
  );
  const defenderResistance = round3(
    clamp(
      defender.spirit * 0.34 +
        defender.stamina * 0.22 +
        stat(defender, 'toughness') * 0.16 +
        stat(defender, 'resilience') * 0.2 +
        stat(defender, 'ropeAwareness') * 0.08 -
        targetDamage * 0.08,
      0,
      140
    )
  );
  const tapDanger = round3(initialPressure + targetDamageModifier - defenderResistance * 0.42);
  const tapChance = calculateTapChance(initialPressure, defenderResistance, defender);
  return {
    targetBodyPart,
    targetDamage,
    targetDamageModifier,
    initialPressure,
    defenderResistance,
    tapDanger,
    tapChance,
    distanceToRope: round3(distanceToNearestRope(state, defender.position))
  };
}

function calculateSubmissionPressureGain(attacker, defender, submission) {
  const staminaFactor = clamp(attacker.stamina / 100, 0.2, 1);
  const targetDamage = damageForTarget(defender, submission.targetBodyPart);
  return 1.8 + stat(attacker, 'submissions') * 0.018 + attacker.momentum * 0.012 + targetDamage * 0.018 + staminaFactor * 0.8;
}

function calculateTapChance(pressure, resistance, defender) {
  const fatiguePenalty = (100 - defender.stamina) * 0.0025;
  const spiritShield = defender.spirit >= 80 ? 0.08 : 0;
  return round3(clamp((pressure - resistance * 0.62) / 95 + fatiguePenalty - spiritShield, 0.01, 0.86));
}

function checkRopeBreak(state, defenderId, { sequence, attackerId, suppressLogWhenNoBreak = false } = {}) {
  if (!state.rules.ropeBreaks) {
    return { result: 'no_break', debug: { reason: 'rope_breaks_disabled' } };
  }
  const defender = wrestlerById(state, defenderId);
  const distance = distanceToNearestRope(state, defender.position);
  const threshold = state.ring.ropeBreakMargin;
  const available = distance <= threshold || state.ring.isRopeBreakAvailable(defender.position);
  const debug = {
    sequence,
    defenderId,
    attackerId,
    distanceToRope: round3(distance),
    threshold,
    ropeAwareness: stat(defender, 'ropeAwareness'),
    ringZone: state.ring.zoneFor(defender.position)
  };
  if (!available) {
    if (!suppressLogWhenNoBreak) {
      debug.reason = 'outside_threshold';
    }
    return { result: 'no_break', debug };
  }
  pushRefereeEvent(state, {
    type: 'rope_break',
    actorId: defenderId,
    targetId: attackerId ?? null,
    result: 'break_triggered',
    message: `${defender.definition.name} reaches the ropes`,
    debugPayload: debug
  });
  return { result: 'break_triggered', debug };
}

function finishPinWithoutMatchEnd(state, eventType, message) {
  const pin = state.activePin;
  if (!pin) return;
  const attacker = wrestlerById(state, pin.attackerId);
  const defender = wrestlerById(state, pin.defenderId);
  attacker.currentState = 'neutral';
  defender.currentState = 'grounded';
  state.matchStatus = 'active';
  state.activePin = null;
  pushRefereeEvent(state, {
    type: eventType,
    actorId: defender.id,
    targetId: attacker.id,
    moveId: pin.sourceMoveId,
    result: eventType,
    message,
    debugPayload: {
      count: pin.currentCount,
      escapeRolls: pin.escapeRolls,
      pinScore: pin.pinScore,
      kickoutScore: pin.kickoutScore
    }
  });
}

function finishSubmissionWithoutMatchEnd(state, eventType, message) {
  const submission = state.activeSubmission;
  if (!submission) return;
  const attacker = wrestlerById(state, submission.attackerId);
  const defender = wrestlerById(state, submission.defenderId);
  attacker.currentState = 'neutral';
  defender.currentState = 'grounded';
  state.matchStatus = 'active';
  state.activeSubmission = null;
  pushRefereeEvent(state, {
    type: eventType,
    actorId: defender.id,
    targetId: attacker.id,
    moveId: submission.moveId,
    result: eventType,
    message,
    debugPayload: {
      pressure: submission.pressure,
      defenderResistance: submission.defenderResistance,
      ropeCrawlProgress: submission.ropeCrawlProgress
    }
  });
}

function isMatchActive(state) {
  return state.matchActive && !state.matchResult && state.matchStatus !== 'ended' && state.matchStatus !== 'draw';
}

function isPinEligible(defender) {
  return defender.isGrounded || PIN_ELIGIBLE_STATES.has(defender.currentState);
}

function isSubmissionEligible(defender) {
  return defender.isGrounded || SUBMISSION_ELIGIBLE_STATES.has(defender.currentState);
}

function advanceClock(state, deltaFrames) {
  state.frame += deltaFrames;
  state.elapsedSeconds = round3(state.frame * state.fixedDelta);
  state.matchStage = state.elapsedSeconds >= 600 ? 'late' : state.elapsedSeconds >= 240 ? 'mid' : 'early';
}

function targetBodyPartFor(move) {
  const tags = move?.tags ?? [];
  const bodyDamage = move?.combat?.bodyPartDamage ?? {};
  if (tags.includes('leg') || bodyDamage.leftLeg || bodyDamage.rightLeg) return 'legs';
  if (tags.includes('arm') || bodyDamage.leftArm || bodyDamage.rightArm) return 'arms';
  if (tags.includes('head') || bodyDamage.head) return 'head';
  if (bodyDamage.torso) return 'torso';
  return 'torso';
}

function damageForTarget(defender, targetBodyPart) {
  if (targetBodyPart === 'legs') return ((defender.bodyDamage.leftLeg ?? 0) + (defender.bodyDamage.rightLeg ?? 0)) / 2;
  if (targetBodyPart === 'arms') return ((defender.bodyDamage.leftArm ?? 0) + (defender.bodyDamage.rightArm ?? 0)) / 2;
  return defender.bodyDamage[targetBodyPart] ?? 0;
}

function distanceToNearestRope(state, position) {
  return Math.min(position.x, state.ring.width - position.x, position.y, state.ring.depth - position.y);
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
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

function pushRefereeEvent(state, partial) {
  const actor = state.wrestlers.find((wrestler) => wrestler.id === partial.actorId);
  const position = actor?.position ?? { x: state.ring.width / 2, y: state.ring.depth / 2 };
  state.eventLog.push({
    timestamp: state.elapsedSeconds,
    frame: state.frame,
    type: partial.type,
    actorId: partial.actorId ?? null,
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
