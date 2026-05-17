extends RefCounted
class_name MoveResolver


static func start_move(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move_id: String, debug_override: bool = false) -> MoveRuntime:
	if not match_state.match_active:
		var inactive_requirement := {
			"allowed": false,
			"reason": "match_inactive",
			"failed_requirements": ["match_active"],
			"failedRequirements": ["match_active"],
			"computed_context": { "moveId": move_id, "attackerState": attacker.current_state, "defenderState": defender.current_state },
			"computedContext": { "moveId": move_id, "attackerState": attacker.current_state, "defenderState": defender.current_state }
		}
		match_state.record_combat_event({
			"type": "move_start",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": move_id,
			"result": "match_inactive",
			"message": "Move blocked: match is inactive",
			"debugPayload": inactive_requirement
		})
		return MoveRuntime.blocked(inactive_requirement)
	var requirement := MoveRequirementChecker.check(match_state, attacker, defender, move_id, debug_override)
	if not bool(requirement.get("allowed", false)):
		match_state.record_combat_event({
			"type": "move_start",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": move_id,
			"result": "move_blocked_invalid_requirement",
			"message": "Move blocked: %s" % requirement.get("reason", ""),
			"debugPayload": requirement
		})
		return MoveRuntime.blocked(requirement)

	var move_definition := match_state.find_move(move_id)
	var combat: Dictionary = move_definition.get("combat", {})
	var timing := {
		"startupFrames": int(move_definition.get("timing", {}).get("startupFrames", 1)),
		"activeFrames": int(move_definition.get("timing", {}).get("activeFrames", 1)),
		"impactFrame": int(move_definition.get("timing", {}).get("impactFrame", 1)),
		"recoveryFrames": int(move_definition.get("timing", {}).get("recoveryFrames", 1))
	}
	var stamina_before := attacker.stamina
	var momentum_before := attacker.momentum
	attacker.stamina = StaminaModel.spend(attacker.stamina, float(combat.get("staminaCost", 0.0)))
	attacker.current_state = CombatTypes.STATE_MOVE_STARTUP
	attacker.current_move_id = move_id
	attacker.current_target_id = defender.id
	attacker.state_timer_frames = 0
	attacker.action_lock_frames = int(timing["impactFrame"]) + int(timing["recoveryFrames"])
	defender.current_state = CombatTypes.STATE_MOVE_EXECUTION
	match_state.record_combat_event({
		"type": "move_start",
		"actorId": attacker.id,
		"targetId": defender.id,
		"moveId": move_id,
		"staminaBefore": stamina_before,
		"staminaAfter": attacker.stamina,
		"momentumBefore": momentum_before,
		"momentumAfter": attacker.momentum,
		"result": "move_started",
		"stateBefore": requirement.get("computedContext", {}).get("attackerState", ""),
		"stateAfter": attacker.current_state,
		"message": "%s starts %s" % [attacker.definition.get("name", attacker.id), move_definition.get("displayName", move_id)],
		"debugPayload": { "requirement": requirement, "timing": timing }
	})
	return MoveRuntime.started(move_definition, attacker, defender, timing, requirement)


static func step_move(match_state: MatchState, runtime: MoveRuntime, frames: int = 1) -> MoveRuntime:
	if runtime == null or runtime.finished:
		return runtime
	if not match_state.match_active:
		runtime.finished = true
		return runtime
	var attacker := match_state.find_wrestler(runtime.attacker_id)
	var defender := match_state.find_wrestler(runtime.defender_id)
	if attacker == null or defender == null:
		runtime.finished = true
		return runtime

	for i in range(frames):
		if runtime.finished:
			break
		runtime.frame += 1
		match_state.clock.step()
		match_state.match_stage = match_state.clock.match_stage()
		attacker.state_timer_frames = runtime.frame
		if not runtime.impact_applied and runtime.frame >= int(runtime.timing.get("impactFrame", 1)):
			runtime.phase = "impact"
			attacker.current_state = CombatTypes.STATE_MOVE_IMPACT
			_apply_move_impact(match_state, runtime.move_definition, attacker, defender)
			runtime.impact_applied = true
		elif runtime.frame >= int(runtime.timing.get("impactFrame", 1)) + int(runtime.timing.get("recoveryFrames", 1)):
			runtime.phase = "recovery"
			runtime.finished = true
			attacker.current_state = CombatTypes.STATE_MOVE_RECOVERY
			defender.current_state = CombatTypes.STATE_GROUNDED if defender.is_grounded else CombatTypes.STATE_SELLING
			match_state.record_combat_event({
				"type": "move_recovery",
				"actorId": attacker.id,
				"targetId": defender.id,
				"moveId": runtime.move_definition.get("id", ""),
				"result": "move_finished",
				"stateBefore": CombatTypes.STATE_MOVE_IMPACT,
				"stateAfter": attacker.current_state,
				"message": "%s recovers after %s" % [attacker.definition.get("name", attacker.id), runtime.move_definition.get("displayName", "")],
				"debugPayload": { "frame": runtime.frame, "phase": runtime.phase }
			})
		elif runtime.frame >= int(runtime.timing.get("startupFrames", 1)):
			runtime.phase = "execution"
			attacker.current_state = CombatTypes.STATE_MOVE_EXECUTION
	return runtime


static func _apply_move_impact(match_state: MatchState, move_definition: Dictionary, attacker: WrestlerState, defender: WrestlerState) -> void:
	var combat: Dictionary = move_definition.get("combat", {})
	var momentum_before := attacker.momentum
	var stamina_before := attacker.stamina
	var damage_delta: Dictionary = combat.get("bodyPartDamage", {})
	DamageResolver.apply_impact_damage(defender, float(combat.get("baseDamage", 0.0)), damage_delta)
	attacker.momentum = MomentumModel.gain(attacker.momentum, float(combat.get("momentumGain", 0.0)))
	attacker.spirit = SpiritModel.adjust(attacker.spirit, float(combat.get("spiritEffect", 0.0)))
	match_state.crowd_heat = clampf(match_state.crowd_heat + float(combat.get("crowdHeatGain", 0.0)), 0.0, 100.0)
	var pin_setup := PinSetupResolver.calculate(move_definition, attacker, defender)
	var submission_setup := SubmissionSetupResolver.calculate(move_definition, attacker, defender)
	attacker.pin_setup_score = clampf(attacker.pin_setup_score + float(pin_setup.get("score", 0.0)), 0.0, 100.0)
	attacker.submission_setup_score = clampf(attacker.submission_setup_score + float(submission_setup.get("score", 0.0)), 0.0, 100.0)
	if float(combat.get("knockdownTime", 0.0)) > 0.0:
		defender.is_grounded = true
		defender.current_state = CombatTypes.STATE_GROUNDED
	else:
		defender.current_state = CombatTypes.STATE_SELLING
	if attacker.momentum >= float(attacker.definition.get("finisherThreshold", 72.0)):
		match_state.record_combat_event({
			"type": "finisher_ready",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": move_definition.get("id", ""),
			"result": "threshold_crossed",
			"message": "%s is finisher-ready" % attacker.definition.get("name", attacker.id),
			"debugPayload": {
				"momentum": attacker.momentum,
				"threshold": attacker.definition.get("finisherThreshold", 72.0)
			}
		})
	match_state.record_combat_event({
		"type": "move_impact",
		"actorId": attacker.id,
		"targetId": defender.id,
		"moveId": move_definition.get("id", ""),
		"staminaBefore": stamina_before,
		"staminaAfter": attacker.stamina,
		"momentumBefore": momentum_before,
		"momentumAfter": attacker.momentum,
		"damageDelta": damage_delta,
		"result": "move_impact_applied",
		"stateBefore": CombatTypes.STATE_MOVE_EXECUTION,
		"stateAfter": attacker.current_state,
		"message": "%s impacts with %s" % [attacker.definition.get("name", attacker.id), move_definition.get("displayName", "")],
		"debugPayload": {
			"bodyDamage": defender.body_damage.to_dictionary(),
			"pinSetup": pin_setup,
			"submissionSetup": submission_setup,
			"crowdHeat": match_state.crowd_heat
		}
	})
	if attacker.stamina <= 20.0:
		match_state.log_stamina_low(attacker)
