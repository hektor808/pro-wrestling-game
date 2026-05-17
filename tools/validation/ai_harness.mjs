import {
  checkMoveRequirements,
  resolveGrappleContest,
  resolveStrike,
  startMove,
  stepMove
} from './combat_harness.mjs';
import {
  checkTimeLimit,
  createRefereeState,
  startPin,
  startSubmission,
  updatePin,
  updateSubmission
} from './referee_harness.mjs';

const CLOSE_RANGE = 6.5;
const GRAPPLE_RANGE = 7.5;
const AI_TICK_FRAMES = 18;
const ACTION_LOCKED_STATES = new Set([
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

const ACTIONS = [
  { id: 'no_op', category: 'system', base: -999, risk: 0, staminaBudget: 0 },
  { id: 'approach', category: 'movement', base: 14, risk: 2, staminaBudget: 1.2 },
  { id: 'back_away', category: 'movement', base: 10, risk: 2, staminaBudget: 1 },
  { id: 'circle', category: 'movement', base: 8, risk: 3, staminaBudget: 1.2 },
  { id: 'reposition_center', category: 'movement', base: 9, risk: 2, staminaBudget: 1 },
  { id: 'move_toward_rope', category: 'movement', base: 6, risk: 2, staminaBudget: 1 },
  { id: 'recover_space', category: 'psychology', base: 8, risk: 1, staminaBudget: -3 },
  { id: 'light_strike', category: 'combat', base: 28, risk: 10, staminaBudget: 7 },
  { id: 'heavy_strike', category: 'combat', base: 28, risk: 18, staminaBudget: 13 },
  { id: 'initiate_grapple', category: 'combat', base: 9, risk: 12, staminaBudget: 8 },
  { id: 'weak_grapple_move', category: 'combat', base: 29, risk: 12, staminaBudget: 10 },
  { id: 'medium_grapple_move', category: 'combat', base: 30, risk: 20, staminaBudget: 18 },
  { id: 'strong_grapple_move', category: 'combat', base: 21, risk: 32, staminaBudget: 28 },
  { id: 'signature_move', category: 'combat', base: 18, risk: 28, staminaBudget: 26 },
  { id: 'finisher_move', category: 'combat', base: 10, risk: 38, staminaBudget: 34 },
  { id: 'submission_move', category: 'combat', base: 18, risk: 24, staminaBudget: 20 },
  { id: 'attempt_pin', category: 'referee', base: 6, risk: 4, staminaBudget: 2 },
  { id: 'attempt_submission', category: 'referee', base: 10, risk: 18, staminaBudget: 16 },
  { id: 'taunt', category: 'psychology', base: 6, risk: 18, staminaBudget: 1 },
  { id: 'recover_stamina', category: 'psychology', base: 8, risk: 1, staminaBudget: -4 },
  { id: 'guard', category: 'defensive', base: 7, risk: 1, staminaBudget: -1 }
];

export function createAiMatchState(content, options) {
  const state = createRefereeState(content, options);
  state.aiMemory = Object.fromEntries(
    state.wrestlers.map((wrestler) => [
      wrestler.id,
      {
        lastAction: null,
        lastMoveId: null,
        lastActionFrame: -9999,
        repeatCount: 0,
        decisions: []
      }
    ])
  );
  state.aiDebug = {};
  return state;
}

export function buildBlackboard(state, selfId, opponentId) {
  const self = wrestlerById(state, selfId);
  const opponent = wrestlerById(state, opponentId);
  const distance = distanceBetween(self.position, opponent.position);
  const nearestRopeDistance = distanceToNearestRope(state, self.position);
  const opponentNearestRopeDistance = distanceToNearestRope(state, opponent.position);
  const selfDamage = totalDamage(self.bodyDamage);
  const opponentDamage = totalDamage(opponent.bodyDamage);
  const memory = state.aiMemory?.[selfId] ?? {};
  const matchStage = getMatchStage(state, self, opponent);
  const availableMoves = allMoveIdsFor(self.definition).filter((moveId) => state.movesById.has(moveId));
  const selfPinDanger = pinVulnerability(self);
  const opponentPinVulnerability = pinVulnerability(opponent) + self.pinSetupScore * 0.7 + (opponent.isGrounded ? 18 : 0);
  const selfSubmissionDanger = submissionVulnerability(self);
  const opponentSubmissionVulnerability = submissionVulnerability(opponent) + self.submissionSetupScore * 0.75 + (opponent.isGrounded ? 12 : 0);
  return {
    selfId,
    opponentId,
    selfState: self.currentState,
    opponentState: opponent.currentState,
    distance: round3(distance),
    facingAlignment: isFacing(self, opponent),
    nearestRopeDistance: round3(nearestRopeDistance),
    opponentNearestRopeDistance: round3(opponentNearestRopeDistance),
    selfStaminaPercent: round3(self.stamina / 100),
    opponentStaminaPercent: round3(opponent.stamina / 100),
    selfMomentum: self.momentum,
    opponentMomentum: opponent.momentum,
    selfSpirit: self.spirit,
    opponentSpirit: opponent.spirit,
    selfBodyDamage: { ...self.bodyDamage },
    opponentBodyDamage: { ...opponent.bodyDamage },
    selfPinDanger: round3(selfPinDanger),
    opponentPinVulnerability: round3(opponentPinVulnerability),
    selfSubmissionDanger: round3(selfSubmissionDanger),
    opponentSubmissionVulnerability: round3(opponentSubmissionVulnerability),
    matchStage,
    refereeState: state.matchStatus ?? 'active',
    availableMoves,
    validActions: ACTIONS.map((action) => action.id),
    lastAction: memory.lastAction ?? null,
    lastActionFrame: memory.lastActionFrame ?? -9999,
    repeatedActionPenalty: repetitionPenalty(memory),
    debugContext: {
      elapsedSeconds: state.elapsedSeconds,
      frame: state.frame,
      ringZone: state.ring.zoneFor(self.position),
      opponentRingZone: state.ring.zoneFor(opponent.position),
      isActionLocked: isActionLocked(self)
    }
  };
}

export function evaluateActions(state, blackboard) {
  if (!state.matchActive || state.matchStatus === 'ended' || state.matchStatus === 'draw') {
    return {
      chosenAction: { id: 'no_op', utility: 1000, category: 'system' },
      actions: [{ id: 'no_op', utility: 1000, category: 'system', reason: 'No action because match is ended.' }],
      topAlternatives: [],
      reason: 'No action because match is ended.',
      context: blackboard
    };
  }

  const self = wrestlerById(state, blackboard.selfId);
  const actions = ACTIONS.map((action) => scoreAction(state, blackboard, self, action))
    .map((action) => ({
      ...action,
      utility: round3(clamp(
        action.utility
          - (blackboard.lastAction === action.id ? blackboard.repeatedActionPenalty : 0)
          + deterministicJitter(state, blackboard.selfId, action.id),
        -999,
        150
      ))
    }))
    .sort((a, b) => b.utility - a.utility);
  const chosenAction = actions[0] ?? { id: 'no_op', utility: 0, category: 'system', reason: 'No valid AI actions available.' };
  const topAlternatives = actions.slice(1, 6).map(({ id, utility, reason, selectedMoveId }) => ({ id, utility, reason, selectedMoveId }));
  return {
    chosenAction,
    actions,
    topAlternatives,
    reason: chosenAction.reason,
    context: blackboard
  };
}

export function selectMoveForAction(state, blackboard, actionId) {
  const self = wrestlerById(state, blackboard.selfId);
  const opponent = wrestlerById(state, blackboard.opponentId);
  const ids = moveIdsForAction(self.definition, actionId);
  const candidates = [];
  const rejected = [];

  for (const moveId of ids) {
    const move = state.movesById.get(moveId);
    if (!move) {
      rejected.push({ moveId, reason: 'unknown move id' });
      continue;
    }
    const requirement = checkMoveForPlannedAction(state, self, opponent, moveId, actionId);
    if (!requirement.allowed) {
      rejected.push({ moveId, reason: requirement.failedRequirements.join(',') || requirement.reason });
      continue;
    }
    candidates.push(scoreMoveCandidate(state, blackboard, self, opponent, move, actionId));
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    selectedMoveId: candidates[0]?.moveId ?? null,
    score: candidates[0]?.score ?? 0,
    reason: candidates[0]?.reason ?? 'No valid move candidate.',
    topCandidates: candidates.slice(0, 5),
    rejected
  };
}

export function tickAiController(state, selfId, opponentId) {
  const blackboard = buildBlackboard(state, selfId, opponentId);
  const decision = evaluateActions(state, blackboard);
  const execution = executeAction(state, blackboard, decision.chosenAction);
  const memory = ensureMemory(state, selfId);
  if (memory.lastAction === decision.chosenAction.id) {
    memory.repeatCount = (memory.repeatCount ?? 0) + 1;
  } else {
    memory.repeatCount = 1;
  }
  memory.lastAction = decision.chosenAction.id;
  memory.lastMoveId = execution.moveId ?? decision.chosenAction.selectedMoveId ?? memory.lastMoveId ?? null;
  memory.lastActionFrame = state.frame;
  const debug = {
    chosenAction: decision.chosenAction,
    utility: decision.chosenAction.utility,
    reason: decision.reason,
    topAlternatives: decision.topAlternatives,
    matchStage: blackboard.matchStage,
    context: {
      stamina: blackboard.selfStaminaPercent,
      momentum: blackboard.selfMomentum,
      distance: blackboard.distance,
      refereeState: blackboard.refereeState
    },
    execution
  };
  memory.decisions.push(debug);
  memory.decisions = memory.decisions.slice(-12);
  state.aiDebug[selfId] = debug;
  pushAiEvent(state, selfId, opponentId, debug);
  return debug;
}

export function runCpuMatch(content, { seed, wrestlerA, wrestlerB, maxFrames = 3600, rulesOverride = {} }) {
  const state = createAiMatchState(content, { seed, wrestlerA, wrestlerB, rulesOverride });
  state.wrestlers[0].position = { x: 35, y: 35 };
  state.wrestlers[1].position = { x: 65, y: 35 };
  let safety = 0;

  while (state.frame < maxFrames && state.matchActive && safety < maxFrames * 2) {
    safety += 1;
    if (state.activePin) {
      updatePin(state, AI_TICK_FRAMES);
      recoverAndUnlock(state, 1.2);
      continue;
    }
    if (state.activeSubmission) {
      updateSubmission(state, AI_TICK_FRAMES);
      recoverAndUnlock(state, 0.75);
      continue;
    }

    tickAiController(state, state.wrestlers[0].id, state.wrestlers[1].id);
    if (!state.matchActive || state.activePin || state.activeSubmission) {
      continue;
    }
    tickAiController(state, state.wrestlers[1].id, state.wrestlers[0].id);
    if (!state.matchActive) {
      break;
    }
    advanceSimulation(state, AI_TICK_FRAMES);
    checkTimeLimit(state);
  }

  if (state.matchActive && !state.matchResult) {
    state.elapsedSeconds = round3(state.frame * state.fixedDelta);
    checkTimeLimit(state);
  }
  if (state.matchActive && !state.matchResult) {
    const leader = state.wrestlers.toSorted((a, b) => finishScore(b) - finishScore(a))[0];
    const other = state.wrestlers.find((wrestler) => wrestler.id !== leader.id);
    state.matchActive = false;
    state.matchStatus = 'draw';
    state.matchResult = {
      winnerId: null,
      loserId: null,
      isDraw: true,
      finishType: 'time_limit_draw',
      finishMoveId: null,
      finishFrame: state.frame,
      finishTimeSeconds: round3(state.elapsedSeconds),
      finishMessage: `${leader.definition.name} and ${other.definition.name} reach the debug time horizon`,
      eventLogDigest: state.eventLog.slice(-8).map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}`),
      statsSnapshot: state.wrestlers.map((wrestler) => ({ id: wrestler.id, stamina: round3(wrestler.stamina), momentum: round3(wrestler.momentum), spirit: round3(wrestler.spirit) }))
    };
  }

  return digestFor(state, seed, wrestlerA, wrestlerB);
}

export function runBatchRows(content, { matches = 8, seed = 12345, frames = 1800 } = {}) {
  const rows = [];
  for (let index = 0; index < matches; index += 1) {
    const wrestlerA = content.wrestlers[index % content.wrestlers.length].id;
    const wrestlerB = content.wrestlers[(index + 3) % content.wrestlers.length].id;
    rows.push(runCpuMatch(content, {
      seed: seed + index,
      wrestlerA,
      wrestlerB,
      maxFrames: frames,
      rulesOverride: { timeLimitSeconds: Math.max(20, Math.ceil(frames / 60)) }
    }));
  }
  return rows;
}

function scoreAction(state, blackboard, self, action) {
  if (isActionLocked(self) && !['no_op', 'recover_stamina', 'guard'].includes(action.id)) {
    return scored(action, -50, 'Action locked by current combat state.');
  }

  let utility = action.base;
  const reasons = [];
  const style = self.definition.style;
  const stats = self.definition.stats ?? {};
  const personality = self.definition.aiPersonality ?? {};
  const close = blackboard.distance <= CLOSE_RANGE;
  const grappleClose = blackboard.distance <= GRAPPLE_RANGE;
  const lowStamina = self.stamina <= 24;
  const finishWindow = blackboard.matchStage === 'finish_window';
  const opponentDamaged = totalDamage(blackboard.opponentBodyDamage);

  utility += styleModifier(action.id, style);
  utility += (Number(stats.aggression ?? 50) - 50) * (action.category === 'combat' ? 0.08 : -0.02);
  utility += (Number(personality.riskTolerance ?? 50) - 50) * (action.risk >= 24 ? 0.08 : 0.015);
  utility -= (Number(stats.discipline ?? 50) - 50) * (action.risk >= 30 && lowStamina ? 0.08 : 0);
  utility -= action.risk * (1 - blackboard.selfStaminaPercent) * 0.85;

  if (action.id === 'approach') {
    utility += blackboard.distance > GRAPPLE_RANGE ? blackboard.distance * 1.25 : -18;
    reasons.push('opponent is outside useful combat range');
  }
  if (action.id === 'back_away' || action.id === 'recover_space') {
    utility += (100 - self.stamina) * 0.55 + blackboard.selfPinDanger * 0.12;
    utility += blackboard.distance < 10 ? 10 : -8;
    reasons.push('stamina and danger make space valuable');
  }
  if (action.id === 'move_toward_rope') {
    utility += blackboard.selfPinDanger > 45 || blackboard.selfSubmissionDanger > 45 ? 24 : -10;
    utility += blackboard.nearestRopeDistance > state.ring.ropeBreakMargin ? 8 : -8;
    reasons.push('rope awareness helps defensive survival');
  }
  if (action.id === 'reposition_center') {
    utility += blackboard.nearestRopeDistance < 10 ? 18 : -5;
    reasons.push('center ring improves control and reduces rope breaks');
  }
  if (action.id === 'light_strike' || action.id === 'heavy_strike') {
    utility += close ? 22 : -24;
    utility += Number(stats.strikingPower ?? 50) * (action.id === 'heavy_strike' ? 0.15 : 0.12);
    utility += blackboard.selfMomentum * 0.06;
    utility -= lowStamina && action.id === 'heavy_strike' ? 24 : 0;
    reasons.push('close range and striking profile support a strike');
    const pick = selectMoveForAction(state, blackboard, action.id);
    utility += pick.score * 0.12;
    return scored(action, utility, reasons.join(', '), pick);
  }
  if (action.id === 'initiate_grapple') {
    utility += grappleClose ? 24 : -70;
    utility += Number(stats.grapplePower ?? 50) * 0.12 + Number(stats.chainWrestling ?? 50) * 0.08;
    utility += ['technician', 'powerhouse', 'shooter', 'allRounder'].includes(style) ? 10 : 0;
    reasons.push('distance and grappling stats favor a lockup');
  }
  if (['weak_grapple_move', 'medium_grapple_move', 'strong_grapple_move', 'signature_move', 'finisher_move', 'submission_move'].includes(action.id)) {
    utility += grappleClose || blackboard.opponentState === 'grounded' ? 18 : -80;
    utility += stageModifierForMove(action.id, blackboard.matchStage);
    utility += blackboard.selfMomentum * (action.id === 'finisher_move' ? 0.3 : 0.12);
    utility -= staminaPenaltyForAction(self.stamina, action.id);
    const pick = selectMoveForAction(state, blackboard, action.id);
    utility += pick.score * 0.18;
    reasons.push(`${blackboard.matchStage} stage and move candidate ${pick.selectedMoveId ?? 'none'} shape utility`);
    return scored(action, utility, reasons.join(', '), pick);
  }
  if (action.id === 'attempt_pin') {
    utility += blackboard.opponentState === 'grounded' || wrestlerById(state, blackboard.opponentId).isGrounded ? 34 : -30;
    utility += blackboard.opponentPinVulnerability * 0.45;
    utility += finishWindow ? 18 : 0;
    utility += state.lastNearFallCount >= 2 ? 10 : 0;
    reasons.push('grounded opponent and accumulated pin vulnerability invite a cover');
  }
  if (action.id === 'attempt_submission') {
    const pick = selectMoveForAction(state, blackboard, 'submission_move');
    utility += blackboard.opponentState === 'grounded' || wrestlerById(state, blackboard.opponentId).isGrounded ? 25 : -20;
    utility += blackboard.opponentSubmissionVulnerability * 0.38;
    utility += Number(stats.submissions ?? 50) * 0.12;
    utility += pick.score * 0.16;
    utility -= lowStamina ? 12 : 0;
    reasons.push('submission setup and target damage make a hold useful');
    return scored(action, utility, reasons.join(', '), pick);
  }
  if (action.id === 'taunt') {
    utility += blackboard.distance > 14 ? Number(stats.showmanship ?? 50) * 0.16 : -18;
    utility += blackboard.selfMomentum < 45 ? 8 : -5;
    utility -= lowStamina ? 20 : 0;
    reasons.push('taunt is only useful when spacing is safe');
  }
  if (action.id === 'recover_stamina' || action.id === 'guard') {
    utility += (100 - self.stamina) * 0.42;
    utility += blackboard.selfPinDanger * 0.1;
    reasons.push('defensive pacing protects stamina');
  }

  return scored(action, utility, reasons.join(', ') || 'baseline utility from context');
}

function executeAction(state, blackboard, action) {
  const self = wrestlerById(state, blackboard.selfId);
  const opponent = wrestlerById(state, blackboard.opponentId);
  if (action.id === 'no_op') {
    return { result: 'no_op' };
  }
  if (['approach', 'back_away', 'circle', 'reposition_center', 'move_toward_rope', 'recover_space'].includes(action.id)) {
    return executeMovement(state, self, opponent, action.id);
  }
  if (action.id === 'recover_stamina' || action.id === 'guard') {
    self.stamina = clamp(self.stamina + 2.5 + stat(self, 'recovery') * 0.025, 0, 100);
    faceOpponent(self, opponent);
    return { result: action.id, stamina: round3(self.stamina) };
  }
  if (action.id === 'taunt') {
    self.momentum = clamp(self.momentum + 3 + stat(self, 'showmanship') * 0.025, 0, 100);
    self.spirit = clamp(self.spirit + 0.8, 0, 100);
    state.crowdHeat = clamp(state.crowdHeat + 1.4, 0, 100);
    pushSimpleEvent(state, 'taunt', self.id, opponent.id, null, 'taunt', `${self.definition.name} plays to the crowd`, { momentum: self.momentum });
    return { result: 'taunt' };
  }
  if (action.id === 'attempt_pin') {
    const result = startPin(state, self.id, opponent.id, action.selectedMoveId ?? state.aiMemory?.[self.id]?.lastMoveId ?? '');
    return { result: result.started ? 'pin_started' : result.reason, moveId: action.selectedMoveId ?? null };
  }
  if (action.id === 'attempt_submission') {
    const pick = action.selectedMoveId ? action : selectMoveForAction(state, blackboard, 'submission_move');
    const moveId = pick.selectedMoveId || firstKnownSubmission(state, self);
    const result = startSubmission(state, self.id, opponent.id, moveId);
    return { result: result.started ? 'submission_started' : result.reason, moveId };
  }
  if (action.id === 'light_strike' || action.id === 'heavy_strike') {
    const result = resolveStrike(state, { attackerId: self.id, defenderId: opponent.id, moveId: action.selectedMoveId ?? firstKnownStrike(state, self) });
    return { result: result.result, moveId: action.selectedMoveId ?? null };
  }
  if (action.id === 'initiate_grapple') {
    const timing = timingFor(self, opponent, state);
    const result = resolveGrappleContest(state, {
      attackerId: self.id,
      defenderId: opponent.id,
      attackerTimingQuality: timing.attacker,
      defenderTimingQuality: timing.defender
    });
    if (!result.resultType.startsWith('attacker_advantage')) {
      applyGrappleCooldown(self, opponent, result.resultType);
    }
    return { result: result.resultType };
  }
  if (['weak_grapple_move', 'medium_grapple_move', 'strong_grapple_move', 'signature_move', 'finisher_move', 'submission_move'].includes(action.id)) {
    const moveId = action.selectedMoveId ?? selectMoveForAction(state, blackboard, action.id).selectedMoveId;
    if (!moveId) {
      return { result: 'no_valid_move' };
    }
    const timing = timingFor(self, opponent, state);
    timing.attacker = clamp(timing.attacker + 0.28, 0.05, 0.99);
    timing.defender = clamp(timing.defender - 0.18, 0.05, 0.95);
    const grapple = resolveGrappleContest(state, {
      attackerId: self.id,
      defenderId: opponent.id,
      attackerTimingQuality: timing.attacker,
      defenderTimingQuality: timing.defender,
      moveId
    });
    if (!grapple.resultType.startsWith('attacker_advantage')) {
      applyGrappleCooldown(self, opponent, grapple.resultType);
      return { result: grapple.resultType, moveId };
    }
    self.currentState = 'grapple_advantage';
    opponent.currentState = opponent.isGrounded ? 'grounded' : 'grapple_contest';
    const runtime = startMove(state, { attackerId: self.id, defenderId: opponent.id, moveId });
    if (runtime.result !== 'move_started') {
      return { result: runtime.result, moveId };
    }
    stepMove(state, runtime, runtime.timing.impactFrame + runtime.timing.recoveryFrames);
    self.currentState = 'neutral';
    self.actionLockFrames = 0;
    opponent.actionLockFrames = 0;
    return { result: 'move_executed', moveId };
  }
  return { result: 'unhandled_action' };
}

function executeMovement(state, self, opponent, actionId) {
  const before = { ...self.position };
  const speed = movementSpeed(self, actionId);
  let desired = { x: 0, y: 0 };
  const toOpponent = normalize({ x: opponent.position.x - self.position.x, y: opponent.position.y - self.position.y });
  if (actionId === 'approach') desired = toOpponent;
  if (actionId === 'back_away' || actionId === 'recover_space') desired = { x: -toOpponent.x, y: -toOpponent.y };
  if (actionId === 'circle') desired = { x: -toOpponent.y, y: toOpponent.x };
  if (actionId === 'reposition_center') desired = normalize({ x: state.ring.width / 2 - self.position.x, y: state.ring.depth / 2 - self.position.y });
  if (actionId === 'move_toward_rope') {
    desired = nearestRopeVector(state, self.position);
  }
  self.position = state.ring.clampPosition({
    x: self.position.x + desired.x * speed,
    y: self.position.y + desired.y * speed
  });
  self.stamina = actionId === 'recover_space' ? clamp(self.stamina + 1.8, 0, 100) : clamp(self.stamina - 0.55, 0, 100);
  faceOpponent(self, opponent);
  self.currentState = 'moving';
  pushSimpleEvent(state, 'movement', self.id, opponent.id, null, actionId, `${self.definition.name} ${actionId.replaceAll('_', ' ')}`, {
    before,
    after: { ...self.position },
    speed: round3(speed)
  });
  return { result: actionId, before, after: { ...self.position } };
}

function scored(action, utility, reason, pick = null) {
  const selectedMoveId = pick?.selectedMoveId ?? null;
  const pickReason = pick?.reason ? `; move: ${pick.reason}` : '';
  return {
    id: action.id,
    category: action.category,
    utility: round3(utility),
    risk: action.risk,
    staminaBudget: action.staminaBudget,
    selectedMoveId,
    reason: `${reason}${pickReason}`
  };
}

function scoreMoveCandidate(state, blackboard, self, opponent, move, actionId) {
  const combat = move.combat ?? {};
  const ai = move.ai ?? {};
  const targetDamage = targetedDamage(opponent, move);
  let score = Number(ai.aiUtilityBase ?? 35);
  score += Number(combat.baseDamage ?? 0) * 1.8;
  score += Number(combat.momentumGain ?? 0) * 0.9;
  score += Number(combat.pinSetupChance ?? 0) * 42;
  score += Number(combat.submissionSetupChance ?? 0) * 45;
  score += targetDamage * (move.category === 'submission' || actionId.includes('submission') ? 0.22 : 0.08);
  score += Array.isArray(move.styleAffinity) && move.styleAffinity.includes(self.definition.style) ? 12 : 0;
  score += Array.isArray(ai.aiPreferredByStyles) && ai.aiPreferredByStyles.includes(self.definition.style) ? 10 : 0;
  score += blackboard.matchStage === 'opening' && move.category.includes('weak') ? 10 : 0;
  score += blackboard.matchStage === 'mid' && move.category.includes('medium') ? 10 : 0;
  score += ['late', 'finish_window'].includes(blackboard.matchStage) && (move.category.includes('strong') || move.category === 'finisher') ? 14 : 0;
  score -= Number(combat.staminaCost ?? 0) * (self.stamina < 35 ? 1.2 : 0.28);
  score -= Number(ai.aiRiskLevel ?? 0) * (1 - self.stamina / 100) * 0.7;
  if (state.aiMemory?.[self.id]?.lastMoveId === move.id) score -= 18;
  return {
    moveId: move.id,
    score: round3(score),
    reason: `${move.displayName} scored from damage ${combat.baseDamage ?? 0}, stamina cost ${combat.staminaCost ?? 0}, target damage ${round3(targetDamage)}`
  };
}

function checkMoveForPlannedAction(state, self, opponent, moveId, actionId) {
  const oldSelfState = self.currentState;
  const oldOpponentState = opponent.currentState;
  if (['weak_grapple_move', 'medium_grapple_move', 'strong_grapple_move', 'signature_move', 'finisher_move', 'submission_move'].includes(actionId)) {
    self.currentState = 'grapple_advantage';
    if (!opponent.isGrounded) opponent.currentState = 'grapple_contest';
  }
  if (actionId === 'submission_move' || actionId === 'attempt_submission') {
    self.currentState = 'grapple_advantage';
    if (opponent.isGrounded) opponent.currentState = 'grounded';
  }
  const requirement = checkMoveRequirements(state, {
    attackerId: self.id,
    defenderId: opponent.id,
    moveId,
    debugOverride: false
  });
  self.currentState = oldSelfState;
  opponent.currentState = oldOpponentState;
  return requirement;
}

function moveIdsForAction(definition, actionId) {
  const moveset = definition.moveset ?? {};
  if (actionId === 'light_strike') return moveset.strikes ?? [];
  if (actionId === 'heavy_strike') return moveset.strikes ?? [];
  if (actionId === 'weak_grapple_move') return moveset.weak ?? [];
  if (actionId === 'medium_grapple_move') return moveset.medium ?? [];
  if (actionId === 'strong_grapple_move') return moveset.strong ?? [];
  if (actionId === 'submission_move' || actionId === 'attempt_submission') return moveset.submissions ?? [];
  if (actionId === 'signature_move') return [definition.signature].filter(Boolean);
  if (actionId === 'finisher_move') return [definition.finisher].filter(Boolean);
  return [];
}

function getMatchStage(state, self, opponent) {
  if (!state.matchActive || state.matchResult) return 'ended';
  const selfDamage = totalDamage(self.bodyDamage);
  const opponentDamage = totalDamage(opponent.bodyDamage);
  const finishReady = self.momentum >= Number(self.definition.finisherThreshold ?? 72) || self.pinSetupScore >= 65 || self.submissionSetupScore >= 65;
  const opponentVulnerable = opponent.stamina <= 25 || opponent.spirit <= 25 || opponentDamage >= 120 || opponent.health <= 45;
  if (state.activePin?.defenderId === self.id || state.activeSubmission?.defenderId === self.id || selfDamage >= 170 || self.stamina <= 12) return 'survival';
  if (self.stamina <= 20 || self.health <= 35 || self.spirit <= 18) return 'desperate';
  if (finishReady && opponentVulnerable) return 'finish_window';
  if (state.elapsedSeconds < 45 && selfDamage < 25 && opponentDamage < 25) return 'opening';
  if (state.elapsedSeconds >= 600 || state.matchStage === 'late') return 'late';
  if (state.elapsedSeconds >= 240 || state.matchStage === 'mid' || opponentDamage > 55 || selfDamage > 55) return 'mid';
  return 'early';
}

function stageModifierForMove(actionId, matchStage) {
  if (actionId === 'weak_grapple_move') return ['opening', 'early'].includes(matchStage) ? 16 : 2;
  if (actionId === 'medium_grapple_move') return ['mid', 'late'].includes(matchStage) ? 15 : -3;
  if (actionId === 'strong_grapple_move') return ['mid', 'late', 'finish_window'].includes(matchStage) ? 20 : -18;
  if (actionId === 'signature_move') return ['late', 'finish_window'].includes(matchStage) ? 22 : -15;
  if (actionId === 'finisher_move') return matchStage === 'finish_window' ? 45 : matchStage === 'late' ? 18 : -30;
  if (actionId === 'submission_move') return ['mid', 'late', 'finish_window'].includes(matchStage) ? 15 : -5;
  return 0;
}

function styleModifier(actionId, style) {
  const table = {
    brawler: { light_strike: 22, heavy_strike: 18, weak_grapple_move: -8 },
    technician: { initiate_grapple: 14, weak_grapple_move: 14, medium_grapple_move: 16, attempt_submission: 12, submission_move: 16, heavy_strike: -8 },
    powerhouse: { strong_grapple_move: 26, medium_grapple_move: 12, initiate_grapple: 10, light_strike: -3 },
    highFlyer: { approach: 4, circle: 12, light_strike: 8, strong_grapple_move: -8 },
    shooter: { initiate_grapple: 12, attempt_submission: 22, submission_move: 24, weak_grapple_move: 10 },
    trickster: { taunt: 12, circle: 10, light_strike: 8, recover_space: 7 },
    underdog: { recover_space: 10, guard: 8, light_strike: 8, attempt_pin: 10 },
    allRounder: { medium_grapple_move: 10, signature_move: 8, initiate_grapple: 8 }
  };
  return table[style]?.[actionId] ?? 0;
}

function staminaPenaltyForAction(stamina, actionId) {
  const severity = actionId === 'finisher_move' ? 1.25 : actionId === 'strong_grapple_move' ? 1.05 : actionId === 'medium_grapple_move' ? 0.45 : 0.2;
  return stamina < 35 ? (35 - stamina) * severity : 0;
}

function timingFor(self, opponent, state) {
  const selfQuality = clamp(0.45 + stat(self, 'counterTiming') / 260 + self.stamina / 300 + self.momentum / 400 + state.rng.range(-0.05, 0.05), 0.05, 0.98);
  const opponentQuality = clamp(0.34 + stat(opponent, 'counterTiming') / 340 + opponent.stamina / 400 + opponent.momentum / 600 + state.rng.range(-0.05, 0.05), 0.05, 0.92);
  return { attacker: round3(selfQuality), defender: round3(opponentQuality) };
}

function recoverAndUnlock(state, staminaMultiplier = 1) {
  for (const wrestler of state.wrestlers) {
    wrestler.stamina = clamp(wrestler.stamina + stat(wrestler, 'recovery') * 0.015 * staminaMultiplier, 0, 100);
    wrestler.actionLockFrames = Math.max(0, wrestler.actionLockFrames - AI_TICK_FRAMES);
    if (wrestler.actionLockFrames === 0 && ['striking_recovery', 'move_recovery', 'reversed', 'stunned', 'moving'].includes(wrestler.currentState)) {
      wrestler.currentState = wrestler.isGrounded ? 'grounded' : 'neutral';
    }
  }
}

function advanceSimulation(state, frames) {
  state.frame += frames;
  state.elapsedSeconds = round3(state.frame * state.fixedDelta);
  state.matchStage = state.elapsedSeconds >= 600 ? 'late' : state.elapsedSeconds >= 240 ? 'mid' : 'early';
  recoverAndUnlock(state, 1);
}

function digestFor(state, seed, wrestlerA, wrestlerB) {
  const events = state.eventLog;
  const eventTypes = events.map((event) => event.type);
  const moveCounts = new Map();
  for (const event of events) {
    if (event.type === 'move_impact' && event.moveId) {
      moveCounts.set(event.moveId, (moveCounts.get(event.moveId) ?? 0) + 1);
    }
  }
  const topMoves = [...moveCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([moveId, count]) => ({ moveId, count }));
  const rating = matchRatingProxy(state, eventTypes, topMoves);
  return {
    seed,
    wrestlerA,
    wrestlerB,
    winner: state.matchResult?.winnerId ?? null,
    loser: state.matchResult?.loserId ?? null,
    isDraw: Boolean(state.matchResult?.isDraw),
    finishType: state.matchResult?.finishType ?? 'time_limit_draw',
    finishMoveId: state.matchResult?.finishMoveId ?? null,
    durationFrames: state.matchResult?.finishFrame ?? state.frame,
    durationSeconds: round3(state.matchResult?.finishTimeSeconds ?? state.elapsedSeconds),
    totalEvents: events.length,
    pinAttempts: eventTypes.filter((type) => type === 'pin_start').length,
    submissions: eventTypes.filter((type) => type === 'submission_start').length,
    ropeBreaks: eventTypes.filter((type) => type === 'rope_break').length,
    nearFalls: eventTypes.filter((type) => type === 'near_fall').length,
    reversals: eventTypes.filter((type) => type === 'grapple_reversal' || type === 'reversal').length,
    topMoves,
    matchRatingProxy: rating.score,
    matchRatingDebug: rating.debug,
    eventDigest: events.slice(-12).map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}:${event.moveId ?? 'none'}`),
    digest: {
      finishType: state.matchResult?.finishType ?? 'time_limit_draw',
      finishMoveId: state.matchResult?.finishMoveId ?? null,
      eventDigest: events.slice(-12).map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}:${event.moveId ?? 'none'}`)
    }
  };
}

function matchRatingProxy(state, eventTypes, topMoves) {
  const duration = clamp(state.elapsedSeconds / 12, 0, 25);
  const nearFalls = eventTypes.filter((type) => type === 'near_fall').length * 9;
  const reversals = eventTypes.filter((type) => type === 'grapple_reversal' || type === 'reversal').length * 5;
  const bigMoves = state.eventLog.filter((event) => event.type === 'move_impact' && Number(event.debugPayload?.bodyDamage?.head ?? 0) > 35).length * 3;
  const variety = topMoves.length * 3;
  const finish = state.matchResult && !state.matchResult.isDraw ? 12 : 4;
  const crowd = state.crowdHeat * 0.35;
  const score = round3(clamp(duration + nearFalls + reversals + bigMoves + variety + finish + crowd, 0, 100));
  return { score, debug: { duration, nearFalls, reversals, bigMoves, variety, finish, crowd: round3(crowd) } };
}

function pushAiEvent(state, actorId, targetId, debug) {
  pushSimpleEvent(state, 'ai_decision', actorId, targetId, null, debug.chosenAction.id, debug.reason, {
    chosenAction: debug.chosenAction.id,
    utility: debug.utility,
    reason: debug.reason,
    topAlternatives: debug.topAlternatives,
    matchStage: debug.matchStage,
    context: debug.context
  });
}

function pushSimpleEvent(state, type, actorId, targetId, moveId, result, message, debugPayload = {}) {
  const actor = state.wrestlers.find((wrestler) => wrestler.id === actorId);
  const position = actor?.position ?? { x: state.ring.width / 2, y: state.ring.depth / 2 };
  state.eventLog.push({
    timestamp: state.elapsedSeconds,
    frame: state.frame,
    type,
    actorId,
    targetId,
    moveId,
    ringZone: state.ring.zoneFor(position),
    stateBefore: null,
    stateAfter: actor?.currentState ?? null,
    staminaBefore: null,
    staminaAfter: actor?.stamina ?? null,
    momentumBefore: null,
    momentumAfter: actor?.momentum ?? null,
    damageDelta: null,
    result,
    message,
    debugPayload
  });
}

function allMoveIdsFor(definition) {
  return [
    ...Object.values(definition.moveset ?? {}).flat(),
    definition.signature,
    definition.finisher
  ].filter(Boolean);
}

function firstKnownStrike(state, wrestler) {
  return (wrestler.definition.moveset?.strikes ?? []).find((moveId) => state.movesById.has(moveId)) ?? 'jab_feint_palm';
}

function firstKnownSubmission(state, wrestler) {
  return (wrestler.definition.moveset?.submissions ?? []).find((moveId) => state.movesById.has(moveId)) ?? '';
}

function isActionLocked(wrestler) {
  return ACTION_LOCKED_STATES.has(wrestler.currentState) || wrestler.actionLockFrames > 0;
}

function repetitionPenalty(memory = {}) {
  return Math.min(28, Math.max(0, Number(memory.repeatCount ?? 0) * 7));
}

function pinVulnerability(wrestler) {
  return (100 - wrestler.stamina) * 0.18 + (100 - wrestler.spirit) * 0.12 + (wrestler.bodyDamage.head + wrestler.bodyDamage.torso) * 0.23 + (100 - wrestler.health) * 0.12;
}

function submissionVulnerability(wrestler) {
  const limbDamage = (wrestler.bodyDamage.leftArm + wrestler.bodyDamage.rightArm + wrestler.bodyDamage.leftLeg + wrestler.bodyDamage.rightLeg) / 4;
  return (100 - wrestler.stamina) * 0.15 + (100 - wrestler.spirit) * 0.08 + limbDamage * 0.34;
}

function targetedDamage(wrestler, move) {
  const bodyDamage = move.combat?.bodyPartDamage ?? {};
  if (bodyDamage.leftLeg || bodyDamage.rightLeg || move.tags?.includes('leg')) return (wrestler.bodyDamage.leftLeg + wrestler.bodyDamage.rightLeg) / 2;
  if (bodyDamage.leftArm || bodyDamage.rightArm || move.tags?.includes('arm')) return (wrestler.bodyDamage.leftArm + wrestler.bodyDamage.rightArm) / 2;
  if (bodyDamage.head || move.tags?.includes('head')) return wrestler.bodyDamage.head;
  return wrestler.bodyDamage.torso;
}

function totalDamage(bodyDamage) {
  return Object.values(bodyDamage).reduce((total, value) => total + Number(value ?? 0), 0);
}

function finishScore(wrestler) {
  return wrestler.momentum * 1.4 + wrestler.spirit * 0.6 + wrestler.stamina * 0.3 + wrestler.health * 0.4 - totalDamage(wrestler.bodyDamage) * 0.2;
}

function movementSpeed(wrestler, actionId) {
  const base = 1.4 + stat(wrestler, 'speed') / 65;
  const staminaScale = 0.55 + clamp(wrestler.stamina / 100, 0, 1) * 0.45;
  const actionScale = actionId === 'circle' ? 0.75 : actionId === 'recover_space' ? 0.65 : 1;
  return round3(base * staminaScale * actionScale);
}

function faceOpponent(self, opponent) {
  self.facing = opponent.position.x >= self.position.x ? 1 : -1;
}

function applyGrappleCooldown(self, opponent, resultType) {
  if (resultType === 'defender_reversal') {
    self.actionLockFrames = Math.max(self.actionLockFrames ?? 0, 36);
    opponent.actionLockFrames = Math.max(opponent.actionLockFrames ?? 0, 18);
    return;
  }
  if (resultType === 'neutral_break' || resultType === 'stalemate') {
    self.actionLockFrames = Math.max(self.actionLockFrames ?? 0, 24);
    opponent.actionLockFrames = Math.max(opponent.actionLockFrames ?? 0, 24);
    return;
  }
  self.actionLockFrames = Math.max(self.actionLockFrames ?? 0, 18);
}

function isFacing(self, opponent) {
  return self.facing >= 0 ? opponent.position.x >= self.position.x - 0.2 : opponent.position.x <= self.position.x + 0.2;
}

function nearestRopeVector(state, position) {
  const distances = [
    { vector: { x: -1, y: 0 }, value: position.x },
    { vector: { x: 1, y: 0 }, value: state.ring.width - position.x },
    { vector: { x: 0, y: -1 }, value: position.y },
    { vector: { x: 0, y: 1 }, value: state.ring.depth - position.y }
  ];
  return distances.sort((a, b) => a.value - b.value)[0].vector;
}

function distanceToNearestRope(state, position) {
  return Math.min(position.x, state.ring.width - position.x, position.y, state.ring.depth - position.y);
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y);
  if (length <= 0.00001) return { x: 0, y: 0 };
  return { x: vector.x / length, y: vector.y / length };
}

function wrestlerById(state, wrestlerId) {
  const wrestler = state.wrestlers.find((item) => item.id === wrestlerId);
  if (!wrestler) throw new Error(`Unknown wrestler id: ${wrestlerId}`);
  return wrestler;
}

function ensureMemory(state, wrestlerId) {
  state.aiMemory ??= {};
  state.aiMemory[wrestlerId] ??= { lastAction: null, lastMoveId: null, lastActionFrame: -9999, repeatCount: 0, decisions: [] };
  return state.aiMemory[wrestlerId];
}

function stat(wrestler, name, fallback = 50) {
  return Number(wrestler.definition.stats?.[name] ?? fallback);
}

function deterministicJitter(state, selfId, actionId) {
  const text = `${state.seed}:${state.frame}:${selfId}:${actionId}`;
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) / 0xffffffff - 0.5) * 1.5;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round3(value) {
  return Number(value.toFixed(3));
}
