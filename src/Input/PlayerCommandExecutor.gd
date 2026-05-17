extends RefCounted
class_name PlayerCommandExecutor

const PlayerCommandScript := preload("res://src/Input/PlayerCommand.gd")
const RefereeServiceScript := preload("res://src/Rules/RefereeService.gd")
const StrikeResolverScript := preload("res://src/Combat/StrikeResolver.gd")
const GrappleResolverScript := preload("res://src/Combat/GrappleResolver.gd")
const MoveResolverScript := preload("res://src/Combat/MoveResolver.gd")
const CombatTypesScript := preload("res://src/Combat/CombatTypes.gd")
const AiBlackboardScript := preload("res://src/AI/AiBlackboard.gd")
const AiMoveSelectorScript := preload("res://src/AI/AiMoveSelector.gd")
const MomentumModelScript := preload("res://src/Core/MomentumModel.gd")
const SpiritModelScript := preload("res://src/Core/SpiritModel.gd")
const StaminaModelScript := preload("res://src/Core/StaminaModel.gd")

const FAILED_ACTION_FEEDBACK_COOLDOWN: int = 24


static func execute(match_state, player_id: String, opponent_id: String, command: Dictionary) -> Dictionary:
	var player = match_state.find_wrestler(player_id)
	var opponent = match_state.find_wrestler(opponent_id)
	if player == null or opponent == null:
		return { "result": "missing_wrestler" }
	if not match_state.match_active or match_state.match_status == "ended" or match_state.match_status == "draw":
		var inactive_result: Dictionary = { "result": "match_inactive" }
		_log_player_command(match_state, player_id, opponent_id, "", "match_inactive", _feedback_reason("match_inactive"), { "command": command })
		return inactive_result

	_face_opponent(player, opponent)
	var move_vector: Vector2 = command.get("moveVector", Vector2.ZERO)
	if move_vector.length() > 0.0:
		_move_player(match_state, player, opponent, move_vector, bool(command.get("runModifier", false)))

	var actions: Array = command.get("actions", [])
	if actions.has(PlayerCommandScript.ACTION_PIN_CONTEXT):
		var pin_result: Dictionary = RefereeServiceScript.start_pin(match_state, player_id, opponent_id, str(match_state.ai_memory.get(player_id, {}).get("lastMoveId", "")))
		var pin_status: String = "pin_started" if bool(pin_result.get("started", false)) else str(pin_result.get("reason", "pin_rejected"))
		_log_player_command(match_state, player_id, opponent_id, "", pin_status, _feedback_reason(pin_status), { "command": command, "result": pin_result })
		return { "result": pin_status }

	if actions.has(PlayerCommandScript.ACTION_SUBMISSION_CONTEXT):
		var submission_move_id: String = _first_known_submission(match_state, player)
		var submission_result: Dictionary = RefereeServiceScript.start_submission(match_state, player_id, opponent_id, submission_move_id)
		var submission_status: String = "submission_started" if bool(submission_result.get("started", false)) else str(submission_result.get("reason", "submission_rejected"))
		_log_player_command(match_state, player_id, opponent_id, submission_move_id, submission_status, _feedback_reason(submission_status), { "command": command, "result": submission_result })
		return { "result": submission_status, "moveId": submission_move_id }

	if actions.has(PlayerCommandScript.ACTION_STRIKE_LIGHT):
		var strike_move_id: String = _first_known_strike(match_state, player)
		var strike_result: Dictionary = StrikeResolverScript.resolve(match_state, player, opponent, match_state.find_move(strike_move_id))
		_log_player_command(match_state, player_id, opponent_id, strike_move_id, str(strike_result.get("result", "")), _feedback_reason(str(strike_result.get("result", ""))), { "command": command, "result": strike_result })
		return { "result": strike_result.get("result", ""), "moveId": strike_move_id }

	if actions.has(PlayerCommandScript.ACTION_GRAPPLE):
		return _execute_grapple(match_state, player, opponent, command)

	if actions.has(PlayerCommandScript.ACTION_TAUNT):
		player.momentum = MomentumModelScript.gain(player.momentum, 3.0 + player.stat("showmanship") * 0.025)
		player.spirit = SpiritModelScript.adjust(player.spirit, 0.8)
		match_state.crowd_heat = clampf(match_state.crowd_heat + 1.2, 0.0, 100.0)
		match_state.record_combat_event({ "type": "taunt", "actorId": player_id, "targetId": opponent_id, "result": "taunt", "message": "%s plays to the crowd" % player.definition.get("name", player_id), "debugPayload": { "command": command } })
		return { "result": "taunt" }

	if actions.has(PlayerCommandScript.ACTION_REVERSAL_TIMING):
		player.reversal_window_frames = max(player.reversal_window_frames, 12)
		_log_player_command(match_state, player_id, opponent_id, "", "defense_timing", "Defense timing queued", { "command": command, "quality": command.get("defenseTimingQuality", 0.0) })
		return { "result": "defense_timing" }

	return { "result": "movement" if move_vector.length() > 0.0 else "no_op" }


static func feedback_reason(result: String) -> String:
	return _feedback_reason(result)


static func _feedback_reason(result: String) -> String:
	match result:
		"too_far", "out_of_range":
			return "Too far away"
		"wrong_facing":
			return "Turn toward the opponent"
		"insufficient_stamina":
			return "Not enough stamina"
		"defender_not_pin_eligible", "defender_not_submission_eligible":
			return "Opponent is not grounded"
		"no_valid_move":
			return "Move unavailable"
		"match_inactive":
			return "Match is already over"
		"action_locked":
			return "Still recovering"
		"rope_break_active":
			return "Rope break prevents action"
		"pin_started":
			return "Pin attempt"
		"submission_started":
			return "Submission started"
		"hit", "glancing_hit":
			return "Strike connects"
		"miss":
			return "Strike missed"
		"move_blocked":
			return "Move blocked"
		"attacker_advantage_clear":
			return "Clean advantage"
		"attacker_advantage_narrow":
			return "Narrow advantage"
		"defender_reversal":
			return "Reversal"
		"neutral_break":
			return "Grapple break"
		"stalemate":
			return "Stalemate"
	return result.replace("_", " ")


static func _should_emit_feedback(match_state, player_id: String, result: String) -> bool:
	var memory: Dictionary = match_state.ai_memory.get(player_id, {})
	var feedback_key: String = "lastFeedback:%s" % result
	var last_frame: int = int(memory.get(feedback_key, -9999))
	if match_state.clock.frame - last_frame < FAILED_ACTION_FEEDBACK_COOLDOWN:
		return false
	memory[feedback_key] = match_state.clock.frame
	match_state.ai_memory[player_id] = memory
	return true


static func _execute_grapple(match_state, player, opponent, command: Dictionary) -> Dictionary:
	var action_id: String = _grapple_action_for(match_state, player, opponent, bool(command.get("strongModifier", false)))
	var blackboard: Dictionary = AiBlackboardScript.build(match_state, player.id, opponent.id)
	var move_pick: Dictionary = AiMoveSelectorScript.select_move_for_action(match_state, blackboard, action_id)
	var move_id: String = str(move_pick.get("selectedMoveId", ""))
	if move_id.is_empty():
		_log_player_command(match_state, player.id, opponent.id, "", "no_valid_move", _feedback_reason("no_valid_move"), { "command": command, "movePick": move_pick })
		return { "result": "no_valid_move", "actionId": action_id }

	var timing_quality: float = clampf(float(command.get("grappleTimingQuality", 0.72)), 0.0, 1.0)
	match_state.record_combat_event({
		"type": "grapple_timing",
		"actorId": player.id,
		"targetId": opponent.id,
		"moveId": move_id,
		"result": "timing_quality",
		"message": "Timing %.0f%%" % (timing_quality * 100.0),
		"debugPayload": { "quality": timing_quality, "command": command }
	})
	var grapple: Dictionary = GrappleResolverScript.resolve_contest(match_state, player, opponent, timing_quality, 0.52, match_state.find_move(move_id))
	if not str(grapple.get("resultType", "")).begins_with("attacker_advantage"):
		_apply_grapple_cooldown(player, opponent, str(grapple.get("resultType", "")))
		_log_player_command(match_state, player.id, opponent.id, move_id, str(grapple.get("resultType", "")), _feedback_reason(str(grapple.get("resultType", ""))), { "command": command, "grapple": grapple })
		return { "result": grapple.get("resultType", ""), "moveId": move_id, "actionId": action_id }

	player.current_state = CombatTypesScript.STATE_GRAPPLE_ADVANTAGE
	if not opponent.is_grounded:
		opponent.current_state = CombatTypesScript.STATE_GRAPPLE_CONTEST
	var runtime = MoveResolverScript.start_move(match_state, player, opponent, move_id)
	if runtime == null or runtime.result != "move_started":
		_log_player_command(match_state, player.id, opponent.id, move_id, "move_blocked", _feedback_reason("move_blocked"), { "command": command, "movePick": move_pick })
		return { "result": "move_blocked", "moveId": move_id, "actionId": action_id }
	MoveResolverScript.step_move(match_state, runtime, int(runtime.timing.get("impactFrame", 1)) + int(runtime.timing.get("recoveryFrames", 1)))
	player.current_state = CombatTypesScript.STATE_NEUTRAL
	player.action_lock_frames = 0
	opponent.action_lock_frames = 0
	if not match_state.ai_memory.has(player.id):
		match_state.ai_memory[player.id] = {}
	match_state.ai_memory[player.id]["lastMoveId"] = move_id
	_log_player_command(match_state, player.id, opponent.id, move_id, "move_executed", "Move executed", { "command": command, "movePick": move_pick, "timingQuality": timing_quality })
	return { "result": "move_executed", "moveId": move_id, "actionId": action_id }


static func _move_player(match_state, player, opponent, move_vector: Vector2, run_modifier: bool) -> void:
	if player.is_action_locked():
		_log_player_command(match_state, player.id, opponent.id, "", "action_locked", _feedback_reason("action_locked"), { "moveVector": { "x": move_vector.x, "y": move_vector.y } })
		return
	var direction: Vector2 = move_vector.normalized()
	var speed: float = _movement_speed(player) * (1.35 if run_modifier else 1.0)
	player.position = match_state.ring.clamp_position(player.position + direction * speed)
	player.stamina = StaminaModelScript.spend(player.stamina, 1.1 if run_modifier else 0.45)
	player.current_state = CombatTypesScript.STATE_MOVING
	_face_opponent(player, opponent)
	match_state.record_combat_event({
		"type": "movement",
		"actorId": player.id,
		"targetId": opponent.id,
		"result": "player_move",
		"message": "%s moves" % player.definition.get("name", player.id),
		"debugPayload": { "moveVector": { "x": move_vector.x, "y": move_vector.y }, "speed": snappedf(speed, 0.001) }
	})


static func _grapple_action_for(match_state, player, opponent, strong_modifier: bool) -> String:
	if strong_modifier:
		if player.momentum >= float(player.definition.get("finisherThreshold", 72.0)) and opponent.stamina <= 35.0:
			return "finisher_move"
		if player.momentum >= float(player.definition.get("signatureThreshold", 55.0)):
			return "signature_move"
		return "strong_grapple_move"
	if match_state.match_stage == "mid" or match_state.clock.elapsed_seconds >= 90.0:
		return "medium_grapple_move"
	return "weak_grapple_move"


static func _movement_speed(wrestler) -> float:
	var base: float = 1.35 + wrestler.stat("speed") / 70.0
	var stamina_scale: float = 0.55 + clampf(wrestler.stamina / 100.0, 0.0, 1.0) * 0.45
	return snappedf(base * stamina_scale, 0.001)


static func _face_opponent(player, opponent) -> void:
	player.facing = 1 if opponent.position.x >= player.position.x else -1
	player.facing_direction = player.facing


static func _apply_grapple_cooldown(player, opponent, result_type: String) -> void:
	if result_type == CombatTypesScript.GRAPPLE_DEFENDER_REVERSAL:
		player.action_lock_frames = max(player.action_lock_frames, 36)
		opponent.action_lock_frames = max(opponent.action_lock_frames, 18)
	elif result_type == CombatTypesScript.GRAPPLE_NEUTRAL_BREAK or result_type == CombatTypesScript.GRAPPLE_STALEMATE:
		player.action_lock_frames = max(player.action_lock_frames, 24)
		opponent.action_lock_frames = max(opponent.action_lock_frames, 24)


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


static func _log_player_command(match_state, player_id: String, opponent_id: String, move_id: String, result: String, message: String, debug: Dictionary) -> void:
	if not _should_emit_feedback(match_state, player_id, result):
		return
	match_state.record_combat_event({
		"type": "player_command",
		"actorId": player_id,
		"targetId": opponent_id,
		"moveId": move_id,
		"result": result,
		"message": message,
		"debugPayload": debug
	})
