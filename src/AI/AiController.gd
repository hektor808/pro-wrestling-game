extends RefCounted
class_name AiController

const AiBlackboardScript := preload("res://src/AI/AiBlackboard.gd")
const AiTacticalPlannerScript := preload("res://src/AI/AiTacticalPlanner.gd")
const AiMoveSelectorScript := preload("res://src/AI/AiMoveSelector.gd")
const AiDebugInfoScript := preload("res://src/AI/AiDebugInfo.gd")
const RefereeServiceScript := preload("res://src/Rules/RefereeService.gd")

const CLOSE_RANGE: float = 6.5


static func tick(match_state, self_id: String, opponent_id: String) -> Dictionary:
	var blackboard: Dictionary = AiBlackboardScript.build(match_state, self_id, opponent_id)
	var decision: Dictionary = AiTacticalPlannerScript.plan(match_state, self_id, opponent_id)
	var chosen: Dictionary = decision.get("chosenAction", { "id": "no_op" })
	var execution: Dictionary = _execute_action(match_state, blackboard, chosen)
	var memory: Dictionary = _ensure_memory(match_state, self_id)
	if memory.get("lastAction", "") == chosen.get("id", ""):
		memory["repeatCount"] = int(memory.get("repeatCount", 0)) + 1
	else:
		memory["repeatCount"] = 1
	memory["lastAction"] = chosen.get("id", "")
	memory["lastMoveId"] = execution.get("moveId", chosen.get("selectedMoveId", memory.get("lastMoveId", "")))
	memory["lastActionFrame"] = match_state.clock.frame
	var debug: Dictionary = AiDebugInfoScript.build(decision, execution, blackboard)
	var decisions: Array = memory.get("decisions", [])
	decisions.append(debug)
	while decisions.size() > 12:
		decisions.pop_front()
	memory["decisions"] = decisions
	match_state.ai_memory[self_id] = memory
	match_state.ai_debug[self_id] = debug
	_log_ai_decision(match_state, self_id, opponent_id, debug)
	return debug


static func _execute_action(match_state, blackboard: Dictionary, chosen: Dictionary) -> Dictionary:
	var self_wrestler = match_state.find_wrestler(str(blackboard.get("selfId", "")))
	var opponent = match_state.find_wrestler(str(blackboard.get("opponentId", "")))
	if self_wrestler == null or opponent == null:
		return { "result": "missing_wrestler" }
	var action_id: String = str(chosen.get("id", "no_op"))
	if action_id == "no_op":
		return { "result": "no_op" }
	if ["approach", "back_away", "circle", "reposition_center", "move_toward_rope", "recover_space"].has(action_id):
		return _execute_movement(match_state, self_wrestler, opponent, action_id)
	if action_id == "recover_stamina" or action_id == "guard":
		self_wrestler.stamina = clampf(self_wrestler.stamina + 2.5 + self_wrestler.stat("recovery") * 0.025, 0.0, 100.0)
		_face_opponent(self_wrestler, opponent)
		return { "result": action_id, "stamina": snappedf(self_wrestler.stamina, 0.001) }
	if action_id == "taunt":
		self_wrestler.momentum = MomentumModel.gain(self_wrestler.momentum, 3.0 + self_wrestler.stat("showmanship") * 0.025)
		self_wrestler.spirit = SpiritModel.adjust(self_wrestler.spirit, 0.8)
		match_state.crowd_heat = clampf(match_state.crowd_heat + 1.4, 0.0, 100.0)
		match_state.record_combat_event({ "type": "taunt", "actorId": self_wrestler.id, "targetId": opponent.id, "result": "taunt", "message": "%s plays to the crowd" % self_wrestler.definition.get("name", self_wrestler.id), "debugPayload": { "momentum": self_wrestler.momentum } })
		return { "result": "taunt" }
	if action_id == "attempt_pin":
		var pin_result: Dictionary = RefereeServiceScript.start_pin(match_state, self_wrestler.id, opponent.id, str(chosen.get("selectedMoveId", match_state.ai_memory.get(self_wrestler.id, {}).get("lastMoveId", ""))))
		return { "result": "pin_started" if bool(pin_result.get("started", false)) else pin_result.get("reason", ""), "moveId": chosen.get("selectedMoveId", "") }
	if action_id == "attempt_submission":
		var sub_pick: Dictionary = AiMoveSelectorScript.select_move_for_action(match_state, blackboard, "submission_move")
		var submission_move_id: String = str(sub_pick.get("selectedMoveId", ""))
		if submission_move_id.is_empty():
			submission_move_id = _first_known_submission(match_state, self_wrestler)
		var sub_result: Dictionary = RefereeServiceScript.start_submission(match_state, self_wrestler.id, opponent.id, submission_move_id)
		return { "result": "submission_started" if bool(sub_result.get("started", false)) else sub_result.get("reason", ""), "moveId": submission_move_id }
	if action_id == "light_strike" or action_id == "heavy_strike":
		var strike_move_id: String = str(chosen.get("selectedMoveId", ""))
		if strike_move_id.is_empty():
			strike_move_id = _first_known_strike(match_state, self_wrestler)
		var strike_result: Dictionary = StrikeResolver.resolve(match_state, self_wrestler, opponent, match_state.find_move(strike_move_id))
		return { "result": strike_result.get("result", ""), "moveId": strike_move_id }
	if action_id == "initiate_grapple":
		var timing: Dictionary = _timing_for(match_state, self_wrestler, opponent)
		var grapple_result: Dictionary = GrappleResolver.resolve_contest(match_state, self_wrestler, opponent, float(timing.get("attacker", 0.5)), float(timing.get("defender", 0.5)))
		if not str(grapple_result.get("resultType", "")).begins_with("attacker_advantage"):
			_apply_grapple_cooldown(self_wrestler, opponent, str(grapple_result.get("resultType", "")))
		return { "result": grapple_result.get("resultType", "") }
	if ["weak_grapple_move", "medium_grapple_move", "strong_grapple_move", "signature_move", "finisher_move", "submission_move"].has(action_id):
		return _execute_move_action(match_state, blackboard, self_wrestler, opponent, chosen, action_id)
	return { "result": "unhandled_action" }


static func _execute_move_action(match_state, blackboard: Dictionary, self_wrestler, opponent, chosen: Dictionary, action_id: String) -> Dictionary:
	var move_id: String = str(chosen.get("selectedMoveId", ""))
	if move_id.is_empty():
		move_id = str(AiMoveSelectorScript.select_move_for_action(match_state, blackboard, action_id).get("selectedMoveId", ""))
	if move_id.is_empty():
		return { "result": "no_valid_move" }
	var timing: Dictionary = _timing_for(match_state, self_wrestler, opponent)
	var attacker_timing: float = clampf(float(timing.get("attacker", 0.5)) + 0.28, 0.05, 0.99)
	var defender_timing: float = clampf(float(timing.get("defender", 0.5)) - 0.18, 0.05, 0.95)
	var grapple: Dictionary = GrappleResolver.resolve_contest(match_state, self_wrestler, opponent, attacker_timing, defender_timing, match_state.find_move(move_id))
	if not str(grapple.get("resultType", "")).begins_with("attacker_advantage"):
		_apply_grapple_cooldown(self_wrestler, opponent, str(grapple.get("resultType", "")))
		return { "result": grapple.get("resultType", ""), "moveId": move_id }
	self_wrestler.current_state = CombatTypes.STATE_GRAPPLE_ADVANTAGE
	if not opponent.is_grounded:
		opponent.current_state = CombatTypes.STATE_GRAPPLE_CONTEST
	var runtime = MoveResolver.start_move(match_state, self_wrestler, opponent, move_id)
	if runtime == null or runtime.result != "move_started":
		return { "result": "move_blocked", "moveId": move_id }
	MoveResolver.step_move(match_state, runtime, int(runtime.timing.get("impactFrame", 1)) + int(runtime.timing.get("recoveryFrames", 1)))
	self_wrestler.current_state = CombatTypes.STATE_NEUTRAL
	self_wrestler.action_lock_frames = 0
	opponent.action_lock_frames = 0
	return { "result": "move_executed", "moveId": move_id }


static func _execute_movement(match_state, self_wrestler, opponent, action_id: String) -> Dictionary:
	var before: Vector2 = self_wrestler.position
	var to_opponent: Vector2 = (opponent.position - self_wrestler.position).normalized()
	var desired: Vector2 = Vector2.ZERO
	if action_id == "approach":
		desired = to_opponent
	elif action_id == "back_away" or action_id == "recover_space":
		desired = -to_opponent
	elif action_id == "circle":
		desired = Vector2(-to_opponent.y, to_opponent.x)
	elif action_id == "reposition_center":
		desired = (Vector2(match_state.ring.width * 0.5, match_state.ring.depth * 0.5) - self_wrestler.position).normalized()
	elif action_id == "move_toward_rope":
		desired = _nearest_rope_vector(match_state, self_wrestler.position)
	var speed: float = _movement_speed(self_wrestler, action_id)
	self_wrestler.position = match_state.ring.clamp_position(self_wrestler.position + desired * speed)
	self_wrestler.stamina = clampf(self_wrestler.stamina + 1.8, 0.0, 100.0) if action_id == "recover_space" else StaminaModel.spend(self_wrestler.stamina, 0.55)
	self_wrestler.current_state = CombatTypes.STATE_MOVING
	_face_opponent(self_wrestler, opponent)
	match_state.record_combat_event({
		"type": "movement",
		"actorId": self_wrestler.id,
		"targetId": opponent.id,
		"result": action_id,
		"message": "%s %s" % [self_wrestler.definition.get("name", self_wrestler.id), action_id.replace("_", " ")],
		"debugPayload": { "before": { "x": before.x, "y": before.y }, "after": { "x": self_wrestler.position.x, "y": self_wrestler.position.y }, "speed": speed }
	})
	return { "result": action_id, "before": before, "after": self_wrestler.position }


static func _log_ai_decision(match_state, self_id: String, opponent_id: String, debug: Dictionary) -> void:
	match_state.record_combat_event({
		"type": "ai_decision",
		"actorId": self_id,
		"targetId": opponent_id,
		"result": debug.get("chosenAction", {}).get("id", ""),
		"message": debug.get("reason", ""),
		"debugPayload": {
			"chosenAction": debug.get("chosenAction", {}).get("id", ""),
			"utility": debug.get("utility", 0.0),
			"reason": debug.get("reason", ""),
			"topAlternatives": debug.get("topAlternatives", []),
			"matchStage": debug.get("matchStage", ""),
			"context": debug.get("context", {})
		}
	})


static func _timing_for(match_state, self_wrestler, opponent) -> Dictionary:
	return {
		"attacker": snappedf(clampf(0.45 + self_wrestler.stat("counterTiming") / 260.0 + self_wrestler.stamina / 300.0 + self_wrestler.momentum / 400.0 + match_state.rng.range_float(-0.05, 0.05), 0.05, 0.98), 0.001),
		"defender": snappedf(clampf(0.34 + opponent.stat("counterTiming") / 340.0 + opponent.stamina / 400.0 + opponent.momentum / 600.0 + match_state.rng.range_float(-0.05, 0.05), 0.05, 0.92), 0.001)
	}


static func _movement_speed(wrestler, action_id: String) -> float:
	var base: float = 1.4 + wrestler.stat("speed") / 65.0
	var stamina_scale: float = 0.55 + clampf(wrestler.stamina / 100.0, 0.0, 1.0) * 0.45
	var action_scale: float = 0.75 if action_id == "circle" else (0.65 if action_id == "recover_space" else 1.0)
	return snappedf(base * stamina_scale * action_scale, 0.001)


static func _nearest_rope_vector(match_state, position: Vector2) -> Vector2:
	var west: float = position.x
	var east: float = match_state.ring.width - position.x
	var north: float = position.y
	var south: float = match_state.ring.depth - position.y
	var best: float = minf(minf(west, east), minf(north, south))
	if best == west:
		return Vector2.LEFT
	if best == east:
		return Vector2.RIGHT
	if best == north:
		return Vector2.UP
	return Vector2.DOWN


static func _face_opponent(self_wrestler, opponent) -> void:
	self_wrestler.facing = 1 if opponent.position.x >= self_wrestler.position.x else -1
	self_wrestler.facing_direction = self_wrestler.facing


static func _apply_grapple_cooldown(self_wrestler, opponent, result_type: String) -> void:
	if result_type == CombatTypes.GRAPPLE_DEFENDER_REVERSAL:
		self_wrestler.action_lock_frames = max(self_wrestler.action_lock_frames, 36)
		opponent.action_lock_frames = max(opponent.action_lock_frames, 18)
	elif result_type == CombatTypes.GRAPPLE_NEUTRAL_BREAK or result_type == CombatTypes.GRAPPLE_STALEMATE:
		self_wrestler.action_lock_frames = max(self_wrestler.action_lock_frames, 24)
		opponent.action_lock_frames = max(opponent.action_lock_frames, 24)
	else:
		self_wrestler.action_lock_frames = max(self_wrestler.action_lock_frames, 18)


static func _first_known_strike(match_state, wrestler) -> String:
	var strikes: Array = wrestler.definition.get("moveset", {}).get("strikes", [])
	for move_id in strikes:
		if not match_state.find_move(str(move_id)).is_empty():
			return str(move_id)
	return "jab_feint_palm"


static func _first_known_submission(match_state, wrestler) -> String:
	var submissions: Array = wrestler.definition.get("moveset", {}).get("submissions", [])
	for move_id in submissions:
		if not match_state.find_move(str(move_id)).is_empty():
			return str(move_id)
	return ""


static func _ensure_memory(match_state, wrestler_id: String) -> Dictionary:
	if not match_state.ai_memory.has(wrestler_id):
		match_state.ai_memory[wrestler_id] = { "lastAction": "", "lastMoveId": "", "lastActionFrame": -9999, "repeatCount": 0, "decisions": [] }
	return match_state.ai_memory[wrestler_id]
