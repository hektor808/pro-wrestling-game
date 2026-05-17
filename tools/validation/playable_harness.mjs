import {
  buildBlackboard,
  createAiMatchState,
  selectMoveForAction,
  tickAiController
} from './ai_harness.mjs';
import {
  resolveGrappleContest,
  resolveStrike,
  startMove,
  stepMove
} from './combat_harness.mjs';
import {
  checkTimeLimit,
  startPin,
  startSubmission,
  updatePin,
  updateSubmission
} from './referee_harness.mjs';

const PLAYER_MODES = new Set(['player_vs_cpu', 'cpu_vs_cpu_debug']);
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

export function mapRawInput(raw = {}) {
  const pressed = new Set(raw.pressed ?? []);
  const justPressed = new Set(raw.justPressed ?? []);
  const x = (pressed.has('move_right') ? 1 : 0) - (pressed.has('move_left') ? 1 : 0);
  const y = (pressed.has('move_down') ? 1 : 0) - (pressed.has('move_up') ? 1 : 0);
  const actions = [];
  for (const action of ['strike_light', 'grapple', 'pin_context', 'submission_context', 'taunt', 'reversal_timing']) {
    if (justPressed.has(action) || pressed.has(action)) actions.push(action);
  }
  return {
    moveVector: { x, y },
    actions,
    strongModifier: pressed.has('strong_modifier'),
    runModifier: pressed.has('run_modifier'),
    system: {
      pause: justPressed.has('pause'),
      restartSameSeed: justPressed.has('restart_same_seed'),
      restartNewSeed: justPressed.has('restart_new_seed'),
      toggleCpuDebug: justPressed.has('toggle_cpu_debug'),
      debugPause: justPressed.has('debug_pause'),
      frameStep: justPressed.has('frame_step')
    },
    debugToggles: {
      debugOverlay: justPressed.has('toggle_debug'),
      eventLog: justPressed.has('toggle_event_log'),
      aiDebug: justPressed.has('toggle_ai_debug')
    }
  };
}

export function mapMenuInput(raw = {}) {
  const pressed = new Set(raw.pressed ?? []);
  const justPressed = new Set(raw.justPressed ?? []);
  return {
    navigate: {
      x: (pressed.has('menu_right') ? 1 : 0) - (pressed.has('menu_left') ? 1 : 0),
      y: (pressed.has('menu_down') ? 1 : 0) - (pressed.has('menu_up') ? 1 : 0)
    },
    confirm: justPressed.has('menu_confirm'),
    cancel: justPressed.has('menu_cancel'),
    setup: justPressed.has('match_setup')
  };
}

export function createInputBuffer({ windowFrames = 8, retainInvalidFrames = 3 } = {}) {
  const entries = new Map();
  return {
    push(actionId, frame) {
      entries.set(actionId, { pushedFrame: frame, retainedUntil: frame + windowFrames });
    },
    consume(actionId, frame) {
      if (!entries.has(actionId)) return false;
      const { pushedFrame } = entries.get(actionId);
      if (frame - pushedFrame > windowFrames) {
        entries.delete(actionId);
        return false;
      }
      entries.delete(actionId);
      return true;
    },
    consumeOrRetain(actionId, frame, { valid = true, mayBecomeValid = false } = {}) {
      if (!entries.has(actionId)) return false;
      const entry = entries.get(actionId);
      if (frame - entry.pushedFrame > windowFrames || frame > entry.retainedUntil) {
        entries.delete(actionId);
        return false;
      }
      if (valid) {
        entries.delete(actionId);
        return true;
      }
      if (mayBecomeValid) {
        entry.retainedUntil = Math.min(entry.pushedFrame + windowFrames, frame + retainInvalidFrames);
        entries.set(actionId, entry);
      } else {
        entries.delete(actionId);
      }
      return false;
    },
    peek(actionId, frame) {
      if (!entries.has(actionId)) return false;
      const entry = entries.get(actionId);
      if (frame - entry.pushedFrame > windowFrames || frame > entry.retainedUntil) {
        entries.delete(actionId);
        return false;
      }
      return true;
    },
    clearExpired(frame) {
      for (const [actionId, entry] of entries.entries()) {
        if (frame - entry.pushedFrame > windowFrames || frame > entry.retainedUntil) {
          entries.delete(actionId);
        }
      }
    },
    snapshot() {
      return Object.fromEntries([...entries.entries()].map(([actionId, entry]) => [actionId, entry.pushedFrame]));
    }
  };
}

export function createPlayableState(content, {
  seed,
  playerId,
  cpuId,
  mode = 'player_vs_cpu',
  rulesOverride = {}
}) {
  const state = createAiMatchState(content, {
    seed,
    wrestlerA: playerId,
    wrestlerB: cpuId,
    rulesOverride
  });
  state.mode = PLAYER_MODES.has(mode) ? mode : 'player_vs_cpu';
  state.playerId = playerId;
  state.cpuId = cpuId;
  state.paused = false;
  state.debugPaused = false;
  state.lastPlayerCommand = null;
  state.controllerOwnership = ownershipForMode(state.mode, playerId, cpuId);
  state.initialDigest = initialDigest(state);
  return state;
}

export function executePlayerCommand(state, playerId, opponentId, command = {}) {
  const player = wrestlerById(state, playerId);
  const opponent = wrestlerById(state, opponentId);
  if (!state.matchActive || state.matchStatus === 'ended' || state.matchStatus === 'draw') {
    const result = { result: 'match_inactive' };
    pushPlayableEvent(state, 'player_command', playerId, opponentId, null, result.result, 'Player command ignored after match end', { command });
    return result;
  }

  state.lastPlayerCommand = structuredClone(command);
  faceOpponent(player, opponent);
  if (command.moveVector && (command.moveVector.x !== 0 || command.moveVector.y !== 0)) {
    movePlayer(state, player, opponent, command.moveVector, Boolean(command.runModifier));
  }

  const actions = command.actions ?? [];
  if (actions.includes('pin_context')) {
    const result = startPin(state, playerId, opponentId, state.aiMemory?.[playerId]?.lastMoveId ?? '');
    pushPlayableEvent(state, 'player_command', playerId, opponentId, result.debug?.sourceMoveId ?? null, result.started ? 'pin_started' : result.reason, 'Player pin context', { command, result });
    return { result: result.started ? 'pin_started' : result.reason };
  }
  if (actions.includes('submission_context')) {
    const moveId = firstKnownSubmission(state, player);
    const result = startSubmission(state, playerId, opponentId, moveId);
    pushPlayableEvent(state, 'player_command', playerId, opponentId, moveId, result.started ? 'submission_started' : result.reason, 'Player submission context', { command, result });
    return { result: result.started ? 'submission_started' : result.reason, moveId };
  }
  if (actions.includes('strike_light')) {
    const moveId = firstKnownStrike(state, player);
    const result = resolveStrike(state, { attackerId: playerId, defenderId: opponentId, moveId });
    pushPlayableEvent(state, 'player_command', playerId, opponentId, moveId, result.result, 'Player strike command', { command, result });
    return { result: result.result, moveId };
  }
  if (actions.includes('grapple')) {
    return executePlayerGrapple(state, player, opponent, command);
  }
  if (actions.includes('taunt')) {
    player.momentum = clamp(player.momentum + 3 + stat(player, 'showmanship') * 0.025, 0, 100);
    player.spirit = clamp(player.spirit + 0.8, 0, 100);
    state.crowdHeat = clamp(state.crowdHeat + 1.2, 0, 100);
    pushPlayableEvent(state, 'taunt', playerId, opponentId, null, 'taunt', `${player.definition.name} plays to the crowd`, { command });
    return { result: 'taunt' };
  }

  return { result: command.moveVector ? 'movement' : 'no_op' };
}

export function stepPlayableState(state, command = {}, frames = 1) {
  if (state.paused || state.debugPaused) {
    return { advanced: false, reason: 'paused' };
  }
  if (!state.matchActive) {
    return { advanced: false, reason: 'match_inactive' };
  }
  if (state.activePin) {
    updatePin(state, frames);
    recoverAndUnlock(state, frames);
    return { advanced: true, reason: 'pin_update' };
  }
  if (state.activeSubmission) {
    updateSubmission(state, frames);
    recoverAndUnlock(state, frames);
    return { advanced: true, reason: 'submission_update' };
  }

  if (state.mode === 'cpu_vs_cpu_debug') {
    tickAiController(state, state.wrestlers[0].id, state.wrestlers[1].id);
    if (state.matchActive && !state.activePin && !state.activeSubmission) {
      tickAiController(state, state.wrestlers[1].id, state.wrestlers[0].id);
    }
  } else {
    executePlayerCommand(state, state.playerId, state.cpuId, command);
    if (state.matchActive && !state.activePin && !state.activeSubmission) {
      tickAiController(state, state.cpuId, state.playerId);
    }
  }

  advanceClock(state, frames);
  recoverAndUnlock(state, frames);
  checkTimeLimit(state);
  return { advanced: true, reason: 'active_step' };
}

export function restartSameSeed(content, state) {
  return createPlayableState(content, {
    seed: state.seed,
    playerId: state.playerId,
    cpuId: state.cpuId,
    mode: state.mode,
    rulesOverride: state.rules ?? {}
  });
}

export function restartNewSeed(content, state) {
  return createPlayableState(content, {
    seed: Number(state.seed) + 1,
    playerId: state.playerId,
    cpuId: state.cpuId,
    mode: state.mode,
    rulesOverride: state.rules ?? {}
  });
}

export function switchMode(state, mode) {
  state.mode = PLAYER_MODES.has(mode) ? mode : 'player_vs_cpu';
  state.controllerOwnership = ownershipForMode(state.mode, state.playerId, state.cpuId);
  return state.controllerOwnership;
}

export function buildHudData(state) {
  const options = arguments[1] ?? {};
  const lastMajorEvent = prioritizeFeedbackEvents(state.eventLog).at(0) ?? null;
  return {
    seed: state.seed,
    frame: state.frame,
    elapsedSeconds: round3(state.elapsedSeconds),
    status: state.matchStatus ?? 'active',
    mode: state.mode,
    matchStage: state.matchStage,
    refereeState: state.matchStatus ?? 'active',
    nearFalls: state.lastNearFallCount ?? 0,
    lastMajorEvent,
    wrestlers: state.wrestlers.map((wrestler) => ({
      id: wrestler.id,
      name: wrestler.definition.name,
      style: wrestler.definition.style,
      alignment: wrestler.definition.alignment,
      stamina: round3(wrestler.stamina),
      momentum: round3(wrestler.momentum),
      spirit: round3(wrestler.spirit),
      state: wrestler.currentState,
      bodyDamage: { ...wrestler.bodyDamage },
      pinSetupScore: round3(wrestler.pinSetupScore ?? 0),
      submissionSetupScore: round3(wrestler.submissionSetupScore ?? 0),
      danger: {
        exhausted: wrestler.stamina <= 20,
        pin: round3(pinDangerForHud(wrestler)),
        submission: round3(submissionDangerForHud(wrestler))
      }
    })),
    result: state.matchResult ? buildResultSummary(state) : null,
    debug: options.debug ? buildDebugOverlayData(state) : null
  };
}

export function buildDebugOverlayData(state) {
  const events = state.eventLog.slice(-10);
  const aiEntries = state.aiDebug && typeof state.aiDebug === 'object'
    ? Object.entries(state.aiDebug).map(([id, debug]) => ({ id, action: debug.chosenAction?.id ?? 'none', utility: debug.utility ?? 0, reason: debug.reason ?? '' }))
    : [];
  return {
    seed: state.seed,
    frame: state.frame,
    matchStage: state.matchStage,
    referee: {
      activePin: state.activePin ?? null,
      activeSubmission: state.activeSubmission ?? null,
      status: state.matchStatus
    },
    ai: aiEntries,
    events,
    eventDigest: events.map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}:${event.moveId ?? 'none'}`),
    lastPlayerCommand: state.lastPlayerCommand ?? null
  };
}

export function buildResultSummary(state) {
  const result = state.matchResult ?? {};
  const eventTypes = state.eventLog.map((event) => event.type);
  const topMoves = topMoveCounts(state.eventLog);
  return {
    seed: state.seed,
    winnerId: result.winnerId ?? null,
    loserId: result.loserId ?? null,
    isDraw: Boolean(result.isDraw),
    finishType: result.finishType ?? state.finishType ?? null,
    finishMoveId: result.finishMoveId ?? state.finishMoveId ?? null,
    finishFrame: result.finishFrame ?? state.finishFrame ?? state.frame,
    finishTimeSeconds: round3(result.finishTimeSeconds ?? state.finishTimeSeconds ?? state.elapsedSeconds),
    finishMessage: result.finishMessage ?? state.resultSummary ?? '',
    nearFalls: eventTypes.filter((type) => type === 'near_fall').length,
    pins: eventTypes.filter((type) => type === 'pin_start').length,
    submissions: eventTypes.filter((type) => type === 'submission_start').length,
    ropeBreaks: eventTypes.filter((type) => type === 'rope_break').length,
    topMoves,
    matchRatingProxy: matchRatingProxy(state, topMoves),
    eventDigest: state.eventLog.slice(-10).map((event) => `${event.frame}:${event.type}:${event.actorId ?? 'none'}:${event.targetId ?? 'none'}:${event.moveId ?? 'none'}`)
  };
}

export function grappleTimingQuality({
  windowStartFrame,
  perfectFrame,
  windowEndFrame,
  inputFrame
}) {
  const start = Number(windowStartFrame);
  const perfect = Number(perfectFrame);
  const end = Number(windowEndFrame);
  const input = Number(inputFrame);
  if (!Number.isFinite(start) || !Number.isFinite(perfect) || !Number.isFinite(end) || !Number.isFinite(input)) return 0;
  if (start === perfect && perfect === end) return input === perfect ? 1 : 0;
  if (input < Math.min(start, end) || input > Math.max(start, end)) return 0;
  const earlySpan = Math.max(1, perfect - start);
  const lateSpan = Math.max(1, end - perfect);
  const distance = input <= perfect ? Math.abs(perfect - input) / earlySpan : Math.abs(input - perfect) / lateSpan;
  return round3(clamp(1 - distance, 0, 1));
}

export function feedbackReasonForPlayerResult(result) {
  const reasons = {
    too_far: 'Too far away',
    out_of_range: 'Too far away',
    wrong_facing: 'Turn toward the opponent',
    insufficient_stamina: 'Not enough stamina',
    defender_not_pin_eligible: 'Opponent is not grounded',
    defender_not_submission_eligible: 'Opponent is not grounded',
    no_valid_move: 'Move unavailable',
    match_inactive: 'Match is already over',
    action_locked: 'Still recovering',
    rope_break_active: 'Rope break prevents action',
    pin_active: 'Referee is counting',
    submission_active: 'Submission already active'
  };
  return reasons[result] ?? String(result ?? 'Action failed').replaceAll('_', ' ');
}

export function buildMovePresentationBinding(move = {}) {
  const animation = move.animation ?? {};
  const category = move.category ?? 'neutral';
  const fallback = category.startsWith('strike') ? 'strike/basic' : category === 'submission' ? 'submission/basic' : 'grapple/basic';
  return {
    moveId: move.id ?? '',
    displayName: move.displayName ?? move.id ?? '',
    attackerAnimation: animation.attackerAnimation ?? `${fallback}_attacker`,
    defenderAnimation: animation.defenderAnimation ?? `${fallback}_defender`,
    fallbackAnimation: animation.fallbackAnimation ?? fallback,
    startupCue: animation.startupCue ?? `${category}/startup`,
    impactCue: animation.impactEffect ?? 'impact_default',
    recoveryCue: animation.recoveryCue ?? `${category}/recovery`,
    soundCue: animation.soundCue ?? ''
  };
}

export function buildAnimationPose(state, wrestlerId) {
  const wrestler = wrestlerById(state, wrestlerId);
  const move = wrestler.currentMoveId ? state.movesById?.get(wrestler.currentMoveId) : null;
  const binding = buildMovePresentationBinding(move ?? {});
  const currentState = wrestler.currentState ?? 'neutral';
  const phase = phaseForState(currentState);
  return {
    wrestlerId,
    state: currentState,
    phase,
    poseKey: poseKeyForState(currentState, wrestler),
    animationKey: animationKeyForPhase(binding, phase),
    moveId: wrestler.currentMoveId ?? '',
    impactCue: phase === 'impact' ? binding.impactCue : '',
    facing: wrestler.facing ?? 1,
    grounded: Boolean(wrestler.isGrounded),
    offset: poseOffsetForState(currentState, wrestler.facing ?? 1),
    scale: poseScaleForState(currentState),
    tint: poseTintForState(currentState)
  };
}

export function prioritizeFeedbackEvents(events = []) {
  const weights = {
    match_end: 100,
    submission_tap: 94,
    near_fall: 90,
    rope_break: 84,
    pin_count: 76,
    move_impact: 72,
    grapple_reversal: 68,
    reversal: 68,
    grapple_win: 60,
    strike_hit: 56,
    submission_pressure: 48,
    player_command: 42,
    strike_miss: 32,
    taunt: 28,
    movement: 5
  };
  return [...events].sort((a, b) => (weights[b.type] ?? 20) - (weights[a.type] ?? 20) || (b.frame ?? 0) - (a.frame ?? 0));
}

export function buildEventFeedback(events = [], { limit = 5 } = {}) {
  const prioritized = prioritizeFeedbackEvents(events).slice(0, limit);
  return {
    feed: prioritized.map((event) => ({
      type: event.type,
      text: event.message || feedbackTextForEvent(event),
      frame: event.frame ?? 0,
      actorId: event.actorId ?? null,
      targetId: event.targetId ?? null,
      priority: feedbackPriority(event.type)
    })),
    floatingText: prioritized
      .filter((event) => ['strike_hit', 'move_impact', 'pin_count', 'near_fall', 'rope_break', 'submission_tap', 'match_end', 'player_command'].includes(event.type))
      .map((event) => ({ wrestlerId: event.targetId ?? event.actorId ?? null, text: event.message || feedbackTextForEvent(event), type: event.type })),
    impact: prioritized.find((event) => ['strike_hit', 'move_impact', 'submission_tap', 'match_end'].includes(event.type)) ?? null
  };
}

export function createMatchSetup(content, {
  mode = 'player_vs_cpu',
  playerId,
  opponentId,
  seed = 12345
} = {}) {
  const roster = content.wrestlers.map((wrestler) => ({
    id: wrestler.id,
    name: wrestler.name,
    nickname: wrestler.nickname,
    style: wrestler.style,
    alignment: wrestler.alignment,
    stats: { ...wrestler.stats }
  }));
  const first = playerId ?? roster[0]?.id ?? '';
  let second = opponentId ?? roster[1]?.id ?? first;
  if (second === first && roster.length > 1) second = roster.find((wrestler) => wrestler.id !== first)?.id ?? second;
  return {
    mode: PLAYER_MODES.has(mode) ? mode : 'player_vs_cpu',
    playerId: first,
    opponentId: second,
    seed,
    cursor: 'player',
    roster,
    fields: ['mode', 'player', 'opponent', 'seed', 'start'],
    selectedFieldIndex: 1
  };
}

export function cycleSetupSelection(setup, field, direction) {
  const delta = direction >= 0 ? 1 : -1;
  if (field === 'mode') return swapSetupMode(setup);
  if (field === 'seed') {
    setup.seed = Math.max(1, Number(setup.seed ?? 12345) + delta);
    return setup;
  }
  if (field !== 'player' && field !== 'opponent') return setup;
  const key = field === 'player' ? 'playerId' : 'opponentId';
  const otherKey = field === 'player' ? 'opponentId' : 'playerId';
  const ids = setup.roster.map((wrestler) => wrestler.id);
  let index = ids.indexOf(setup[key]);
  for (let attempts = 0; attempts < ids.length; attempts += 1) {
    index = (index + delta + ids.length) % ids.length;
    if (ids[index] !== setup[otherKey]) {
      setup[key] = ids[index];
      break;
    }
  }
  return setup;
}

export function swapSetupMode(setup) {
  setup.mode = setup.mode === 'player_vs_cpu' ? 'cpu_vs_cpu_debug' : 'player_vs_cpu';
  return setup;
}

export function restartFromSetup(content, state, setup) {
  return createPlayableState(content, {
    seed: Number(setup.seed ?? state.seed),
    playerId: setup.playerId,
    cpuId: setup.opponentId,
    mode: setup.mode,
    rulesOverride: state.rules ?? {}
  });
}

function executePlayerGrapple(state, player, opponent, command) {
  const actionId = command.strongModifier ? strongMoveActionFor(state, player, opponent) : defaultGrappleActionFor(state);
  const blackboard = buildBlackboard(state, player.id, opponent.id);
  const movePick = selectMoveForAction(state, blackboard, actionId);
  const moveId = movePick.selectedMoveId;
  if (!moveId) {
    const result = { result: 'no_valid_move', actionId };
    pushPlayableEvent(state, 'player_command', player.id, opponent.id, null, result.result, 'Player grapple found no valid move', { command, movePick });
    return result;
  }
  const grapple = resolveGrappleContest(state, {
    attackerId: player.id,
    defenderId: opponent.id,
    attackerTimingQuality: 0.82,
    defenderTimingQuality: 0.52,
    moveId
  });
  if (!grapple.resultType.startsWith('attacker_advantage')) {
    applyGrappleCooldown(player, opponent, grapple.resultType);
    pushPlayableEvent(state, 'player_command', player.id, opponent.id, moveId, grapple.resultType, 'Player grapple contest resolved', { command, grapple });
    return { result: grapple.resultType, moveId, actionId };
  }

  player.currentState = 'grapple_advantage';
  opponent.currentState = opponent.isGrounded ? 'grounded' : 'grapple_contest';
  const runtime = startMove(state, { attackerId: player.id, defenderId: opponent.id, moveId });
  if (runtime.result !== 'move_started') {
    return { result: runtime.result, moveId, actionId };
  }
  stepMove(state, runtime, runtime.timing.impactFrame + runtime.timing.recoveryFrames);
  player.currentState = 'neutral';
  player.actionLockFrames = 0;
  opponent.actionLockFrames = 0;
  state.aiMemory[player.id] ??= {};
  state.aiMemory[player.id].lastMoveId = moveId;
  pushPlayableEvent(state, 'player_command', player.id, opponent.id, moveId, 'move_executed', 'Player grapple move executed', { command, movePick });
  return { result: 'move_executed', moveId, actionId };
}

function phaseForState(state) {
  if (state === 'move_startup' || state === 'striking_startup' || state === 'grapple_start') return 'startup';
  if (state === 'move_execution' || state === 'striking_active' || state === 'grapple_contest') return 'execution';
  if (state === 'move_impact') return 'impact';
  if (state === 'move_recovery' || state === 'striking_recovery') return 'recovery';
  if (state === 'pinning' || state === 'pinned') return 'pin';
  if (state === 'submitting' || state === 'submitted') return 'submission';
  if (state === 'selling' || state === 'grounded' || state === 'stunned') return 'sell';
  return 'neutral';
}

function poseKeyForState(state, wrestler) {
  if (state === 'moving') return 'walk';
  if (state === 'striking_startup' || state === 'striking_active' || state === 'striking_recovery') return 'strike';
  if (state === 'grapple_start' || state === 'grapple_contest' || state === 'grapple_advantage') return 'lockup';
  if (state === 'move_startup') return 'windup';
  if (state === 'move_execution') return 'engaged';
  if (state === 'move_impact') return 'impact';
  if (state === 'move_recovery') return 'recover';
  if (state === 'reversed' || state === 'selling') return 'sell';
  if (state === 'grounded' || wrestler.isGrounded) return 'grounded';
  if (state === 'pinning' || state === 'pinned') return 'pin';
  if (state === 'submitting' || state === 'submitted') return 'submission';
  if (state === 'stunned') return 'stunned';
  return 'idle';
}

function animationKeyForPhase(binding, phase) {
  if (phase === 'startup') return binding.attackerAnimation;
  if (phase === 'execution') return binding.attackerAnimation;
  if (phase === 'impact') return binding.attackerAnimation;
  if (phase === 'recovery') return binding.recoveryCue;
  return binding.fallbackAnimation || 'idle';
}

function poseOffsetForState(state, facing) {
  if (state === 'move_startup' || state === 'striking_startup') return { x: -2 * facing, y: 0 };
  if (state === 'move_impact' || state === 'striking_active') return { x: 4 * facing, y: -2 };
  if (state === 'selling' || state === 'stunned') return { x: -3 * facing, y: 3 };
  if (state === 'grounded') return { x: 0, y: 8 };
  return { x: 0, y: 0 };
}

function poseScaleForState(state) {
  if (state === 'move_impact' || state === 'striking_active') return 1.12;
  if (state === 'grounded' || state === 'pinned' || state === 'submitted') return 0.78;
  if (state === 'move_startup' || state === 'grapple_advantage') return 1.06;
  return 1;
}

function poseTintForState(state) {
  if (state === 'move_impact') return 'impact';
  if (state === 'selling' || state === 'stunned') return 'hurt';
  if (state === 'pinning' || state === 'pinned') return 'pin';
  if (state === 'submitting' || state === 'submitted') return 'submission';
  return 'normal';
}

function feedbackPriority(type) {
  return {
    match_end: 100,
    submission_tap: 94,
    near_fall: 90,
    rope_break: 84,
    pin_count: 76,
    move_impact: 72,
    grapple_reversal: 68,
    reversal: 68,
    grapple_win: 60,
    strike_hit: 56,
    submission_pressure: 48,
    player_command: 42,
    strike_miss: 32,
    taunt: 28,
    movement: 5
  }[type] ?? 20;
}

function feedbackTextForEvent(event) {
  const map = {
    strike_hit: 'Strike hit',
    strike_miss: 'Strike missed',
    grapple_win: 'Grapple won',
    grapple_reversal: 'Reversal',
    move_impact: 'Impact',
    pin_start: 'Cover',
    pin_count: `Count ${event.debugPayload?.count ?? event.result ?? ''}`.trim(),
    pin_escape: 'Kickout',
    near_fall: 'Near fall',
    rope_break: 'Rope break',
    submission_pressure: 'Pressure rising',
    submission_tap: 'Tap out',
    match_end: 'Match over',
    player_command: feedbackReasonForPlayerResult(event.result)
  };
  return map[event.type] ?? String(event.type ?? 'event').replaceAll('_', ' ');
}

function pinDangerForHud(wrestler) {
  return (100 - wrestler.stamina) * 0.18 + (100 - wrestler.spirit) * 0.12 + (wrestler.bodyDamage.head + wrestler.bodyDamage.torso) * 0.23;
}

function submissionDangerForHud(wrestler) {
  const limbDamage = (wrestler.bodyDamage.leftArm + wrestler.bodyDamage.rightArm + wrestler.bodyDamage.leftLeg + wrestler.bodyDamage.rightLeg) / 4;
  return (100 - wrestler.stamina) * 0.15 + (100 - wrestler.spirit) * 0.08 + limbDamage * 0.34;
}

function movePlayer(state, player, opponent, moveVector, runModifier) {
  if (isActionLocked(player)) return;
  const normalized = normalize(moveVector);
  const speed = movementSpeed(player) * (runModifier ? 1.35 : 1);
  player.position = state.ring.clampPosition({
    x: player.position.x + normalized.x * speed,
    y: player.position.y + normalized.y * speed
  });
  player.stamina = clamp(player.stamina - (runModifier ? 1.1 : 0.45), 0, 100);
  player.currentState = 'moving';
  faceOpponent(player, opponent);
  pushPlayableEvent(state, 'movement', player.id, opponent.id, null, 'player_move', `${player.definition.name} moves`, { moveVector, speed: round3(speed) });
}

function advanceClock(state, frames) {
  state.frame += frames;
  state.elapsedSeconds = round3(state.frame * state.fixedDelta);
  state.matchStage = state.elapsedSeconds >= 600 ? 'late' : state.elapsedSeconds >= 240 ? 'mid' : 'early';
}

function recoverAndUnlock(state, frames) {
  for (const wrestler of state.wrestlers) {
    wrestler.stamina = clamp(wrestler.stamina + stat(wrestler, 'recovery') * 0.015 * (frames / 18), 0, 100);
    wrestler.actionLockFrames = Math.max(0, (wrestler.actionLockFrames ?? 0) - frames);
    if (wrestler.actionLockFrames === 0 && ['striking_recovery', 'move_recovery', 'reversed', 'stunned', 'moving'].includes(wrestler.currentState)) {
      wrestler.currentState = wrestler.isGrounded ? 'grounded' : 'neutral';
    }
  }
}

function pushPlayableEvent(state, type, actorId, targetId, moveId, result, message, debugPayload = {}) {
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

function ownershipForMode(mode, playerId, cpuId) {
  if (mode === 'cpu_vs_cpu_debug') {
    return { [playerId]: 'cpu', [cpuId]: 'cpu' };
  }
  return { [playerId]: 'player', [cpuId]: 'cpu' };
}

function initialDigest(state) {
  return {
    seed: state.seed,
    mode: state.mode,
    wrestlers: state.wrestlers.map((wrestler) => ({
      id: wrestler.id,
      x: round3(wrestler.position.x),
      y: round3(wrestler.position.y),
      facing: wrestler.facing
    }))
  };
}

function defaultGrappleActionFor(state) {
  if (state.matchStage === 'mid' || state.elapsedSeconds >= 90) return 'medium_grapple_move';
  return 'weak_grapple_move';
}

function strongMoveActionFor(state, player, opponent) {
  if (player.momentum >= Number(player.definition.finisherThreshold ?? 72) && opponent.stamina <= 35) return 'finisher_move';
  if (player.momentum >= Number(player.definition.signatureThreshold ?? 55)) return 'signature_move';
  return 'strong_grapple_move';
}

function topMoveCounts(events) {
  const counts = new Map();
  for (const event of events) {
    if (event.type === 'move_impact' && event.moveId) counts.set(event.moveId, (counts.get(event.moveId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([moveId, count]) => ({ moveId, count }));
}

function matchRatingProxy(state, topMoves) {
  const eventTypes = state.eventLog.map((event) => event.type);
  return round3(clamp(
    state.elapsedSeconds / 12 +
      eventTypes.filter((type) => type === 'near_fall').length * 9 +
      eventTypes.filter((type) => type === 'grapple_reversal' || type === 'reversal').length * 5 +
      topMoves.length * 3 +
      (state.matchResult && !state.matchResult.isDraw ? 12 : 4) +
      state.crowdHeat * 0.35,
    0,
    100
  ));
}

function firstKnownStrike(state, wrestler) {
  return (wrestler.definition.moveset?.strikes ?? []).find((moveId) => state.movesById.has(moveId)) ?? 'jab_feint_palm';
}

function firstKnownSubmission(state, wrestler) {
  return (wrestler.definition.moveset?.submissions ?? []).find((moveId) => state.movesById.has(moveId)) ?? '';
}

function movementSpeed(wrestler) {
  return round3((1.35 + stat(wrestler, 'speed') / 70) * (0.55 + clamp(wrestler.stamina / 100, 0, 1) * 0.45));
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
  }
}

function isActionLocked(wrestler) {
  return ACTION_LOCKED_STATES.has(wrestler.currentState) || wrestler.actionLockFrames > 0;
}

function wrestlerById(state, wrestlerId) {
  const wrestler = state.wrestlers.find((item) => item.id === wrestlerId);
  if (!wrestler) throw new Error(`Unknown wrestler id: ${wrestlerId}`);
  return wrestler;
}

function stat(wrestler, name, fallback = 50) {
  return Number(wrestler.definition.stats?.[name] ?? fallback);
}

function normalize(vector) {
  const length = Math.hypot(vector.x, vector.y);
  if (length <= 0.00001) return { x: 0, y: 0 };
  return { x: vector.x / length, y: vector.y / length };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round3(value) {
  return Number(Number(value ?? 0).toFixed(3));
}
