extends RefCounted
class_name SubmissionResolver

const RopeBreakResolverScript := preload("res://src/Rules/RopeBreakResolver.gd")
const MatchEndResolverScript := preload("res://src/Rules/MatchEndResolver.gd")

const SUBMISSION_DISTANCE: float = 8.0
const SUBMISSION_TICK_FRAMES: int = 30
const SUBMISSION_ELIGIBLE_STATES: Array[String] = [
	"grounded",
	"selling",
	"stunned",
	"move_recovery",
	"reversed"
]


static func can_start_submission(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move_id: String = "", context: Dictionary = {}) -> Dictionary:
	if not _is_match_active(match_state):
		return { "allowed": false, "reason": "match_not_active" }
	if not match_state.rules.win_by_submission:
		return { "allowed": false, "reason": "submission_disabled" }
	if not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return { "allowed": false, "reason": "referee_sequence_active" }
	var move := match_state.find_move(move_id)
	if not _has_submission_setup(attacker, move):
		return { "allowed": false, "reason": "no_submission_setup" }
	if not _is_submission_eligible(defender):
		return { "allowed": false, "reason": "defender_not_submission_eligible" }
	var proximity := attacker.position.distance_to(defender.position)
	if proximity > SUBMISSION_DISTANCE:
		return { "allowed": false, "reason": "out_of_submission_range", "debug": { "proximity": snappedf(proximity, 0.001), "range": SUBMISSION_DISTANCE } }
	return { "allowed": true, "reason": "allowed", "debug": context }


static func start_submission(match_state: MatchState, attacker_id: String, defender_id: String, move_id: String = "") -> Dictionary:
	if not _is_match_active(match_state):
		return { "started": false, "reason": "match_not_active" }
	if not match_state.rules.win_by_submission:
		return { "started": false, "reason": "submission_disabled" }
	if not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return { "started": false, "reason": "referee_sequence_active" }

	var attacker := match_state.find_wrestler(attacker_id)
	var defender := match_state.find_wrestler(defender_id)
	if attacker == null or defender == null:
		return { "started": false, "reason": "unknown_wrestler" }
	var move := match_state.find_move(move_id)
	if not _has_submission_setup(attacker, move):
		return { "started": false, "reason": "no_submission_setup" }
	if not _is_submission_eligible(defender):
		return { "started": false, "reason": "defender_not_submission_eligible" }

	var stamina_cost := float(move.get("combat", {}).get("staminaCost", 10.0)) * 0.35
	if attacker.stamina < maxf(4.0, stamina_cost):
		return { "started": false, "reason": "insufficient_stamina" }

	var rope_break := RopeBreakResolverScript.check(match_state, defender_id, { "sequence": "submission", "attackerId": attacker_id })
	if rope_break.get("result", "") == "break_triggered":
		return { "started": false, "reason": "rope_break", "debug": rope_break.get("debug", {}) }

	var proximity := attacker.position.distance_to(defender.position)
	if proximity > SUBMISSION_DISTANCE:
		return { "started": false, "reason": "out_of_submission_range", "debug": { "proximity": snappedf(proximity, 0.001), "range": SUBMISSION_DISTANCE } }

	var debug := _calculate_submission_debug(match_state, attacker, defender, move)
	attacker.stamina = StaminaModel.spend(attacker.stamina, stamina_cost)
	match_state.match_status = "submission_attempt"
	attacker.current_state = CombatTypes.STATE_SUBMITTING
	defender.current_state = CombatTypes.STATE_SUBMITTED
	defender.is_grounded = true
	match_state.active_submission = {
		"attackerId": attacker_id,
		"defenderId": defender_id,
		"moveId": move_id,
		"targetBodyPart": debug.get("targetBodyPart", "torso"),
		"startedFrame": match_state.clock.frame,
		"pressure": debug.get("initialPressure", 0.0),
		"defenderResistance": debug.get("defenderResistance", 0.0),
		"ropeCrawlProgress": 0.0,
		"lastPressureTickFrame": match_state.clock.frame,
		"isFinished": false,
		"debug": debug
	}
	match_state.record_combat_event({
		"type": "submission_start",
		"actorId": attacker_id,
		"targetId": defender_id,
		"moveId": move_id,
		"result": "submission_started",
		"stateBefore": "active",
		"stateAfter": "submission_attempt",
		"message": "%s traps %s in %s" % [attacker.definition.get("name", attacker.id), defender.definition.get("name", defender.id), move.get("displayName", "a hold")],
		"debugPayload": debug
	})
	return { "started": true, "debug": debug }


static func update_submission(match_state: MatchState, _delta_frames: int = 1) -> Dictionary:
	if match_state.active_submission.is_empty() or not _is_match_active(match_state):
		return { "updated": false, "reason": "no_active_submission" }

	var submission: Dictionary = match_state.active_submission
	var attacker := match_state.find_wrestler(str(submission.get("attackerId", "")))
	var defender := match_state.find_wrestler(str(submission.get("defenderId", "")))
	if attacker == null or defender == null:
		match_state.active_submission = {}
		match_state.match_status = "active"
		return { "updated": false, "reason": "unknown_wrestler" }

	var rope_break := RopeBreakResolverScript.check(match_state, defender.id, { "sequence": "submission", "attackerId": attacker.id, "suppressLogWhenNoBreak": true })
	if rope_break.get("result", "") == "break_triggered":
		_release_submission(match_state, "rope_break", "Rope break forces the hold to be released", false)
		return { "updated": true, "result": "rope_break", "debug": rope_break.get("debug", {}) }

	while not match_state.active_submission.is_empty() and match_state.clock.frame - int(submission.get("lastPressureTickFrame", 0)) >= SUBMISSION_TICK_FRAMES:
		submission["lastPressureTickFrame"] = int(submission.get("lastPressureTickFrame", 0)) + SUBMISSION_TICK_FRAMES
		var pressure_gain := _calculate_pressure_gain(attacker, defender, submission)
		submission["pressure"] = snappedf(clampf(float(submission.get("pressure", 0.0)) + pressure_gain, 0.0, 150.0), 0.001)
		attacker.stamina = StaminaModel.spend(attacker.stamina, 1.4)
		submission["ropeCrawlProgress"] = snappedf(clampf(float(submission.get("ropeCrawlProgress", 0.0)) + defender.stat("ropeAwareness") * 0.006, 0.0, 100.0), 0.001)
		var tap_chance := _calculate_tap_chance(float(submission.get("pressure", 0.0)), float(submission.get("defenderResistance", 0.0)), defender)
		match_state.record_combat_event({
			"type": "submission_pressure",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": submission.get("moveId", ""),
			"result": snappedf(float(submission.get("pressure", 0.0)), 0.001),
			"message": "%s increases the pressure" % attacker.definition.get("name", attacker.id),
			"debugPayload": {
				"pressure": submission.get("pressure", 0.0),
				"pressureGain": snappedf(pressure_gain, 0.001),
				"defenderResistance": submission.get("defenderResistance", 0.0),
				"tapChance": tap_chance,
				"ropeCrawlProgress": submission.get("ropeCrawlProgress", 0.0)
			}
		})

		if match_state.clock.frame - int(submission.get("startedFrame", 0)) >= 120 and tap_chance >= 0.08 and match_state.rng.next_float() <= tap_chance:
			match_state.record_combat_event({
				"type": "submission_tap",
				"actorId": defender.id,
				"targetId": attacker.id,
				"moveId": submission.get("moveId", ""),
				"result": "tap_out",
				"message": "%s submits" % defender.definition.get("name", defender.id),
				"debugPayload": { "pressure": submission.get("pressure", 0.0), "tapChance": tap_chance }
			})
			return MatchEndResolverScript.end_match(match_state, attacker.id, defender.id, "submission", str(submission.get("moveId", "")), "%s wins by submission" % attacker.definition.get("name", attacker.id))

		if attacker.stamina <= 1.0:
			_release_submission(match_state, "submission_escape", "%s cannot keep the hold applied" % attacker.definition.get("name", attacker.id), true)
			return { "updated": true, "result": "submission_escape" }

	return { "updated": true, "result": "submission_continues", "debug": submission.get("debug", {}) }


static func _calculate_submission_debug(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, move: Dictionary) -> Dictionary:
	var target_body_part := _target_body_part_for(move)
	var target_damage := _damage_for_target(defender, target_body_part)
	var combat: Dictionary = move.get("combat", {})
	var target_damage_modifier := snappedf(target_damage * 0.2, 0.001)
	var initial_pressure := snappedf(clampf(
		8.0
		+ attacker.stat("submissions") * 0.12
		+ attacker.stamina * 0.04
		+ attacker.momentum * 0.05
		+ attacker.submission_setup_score * 0.18
		+ target_damage_modifier
		+ float(combat.get("submissionSetupChance", 0.0)) * 30.0,
		0.0,
		100.0
	), 0.001)
	var defender_resistance := snappedf(clampf(
		defender.spirit * 0.34
		+ defender.stamina * 0.22
		+ defender.stat("toughness") * 0.16
		+ defender.stat("resilience") * 0.2
		+ defender.stat("ropeAwareness") * 0.08
		- target_damage * 0.08,
		0.0,
		140.0
	), 0.001)
	var tap_danger := snappedf(initial_pressure + target_damage_modifier - defender_resistance * 0.42, 0.001)
	var tap_chance := _calculate_tap_chance(initial_pressure, defender_resistance, defender)
	return {
		"targetBodyPart": target_body_part,
		"targetDamage": target_damage,
		"targetDamageModifier": target_damage_modifier,
		"initialPressure": initial_pressure,
		"defenderResistance": defender_resistance,
		"tapDanger": tap_danger,
		"tapChance": tap_chance,
		"distanceToRope": snappedf(_distance_to_nearest_rope(match_state, defender.position), 0.001)
	}


static func _calculate_pressure_gain(attacker: WrestlerState, defender: WrestlerState, submission: Dictionary) -> float:
	var stamina_factor := clampf(attacker.stamina / 100.0, 0.2, 1.0)
	var target_damage := _damage_for_target(defender, str(submission.get("targetBodyPart", "torso")))
	return 1.8 + attacker.stat("submissions") * 0.018 + attacker.momentum * 0.012 + target_damage * 0.018 + stamina_factor * 0.8


static func _calculate_tap_chance(pressure: float, resistance: float, defender: WrestlerState) -> float:
	var fatigue_penalty := (100.0 - defender.stamina) * 0.0025
	var spirit_shield := 0.08 if defender.spirit >= 80.0 else 0.0
	return snappedf(clampf((pressure - resistance * 0.62) / 95.0 + fatigue_penalty - spirit_shield, 0.01, 0.86), 0.001)


static func _target_body_part_for(move: Dictionary) -> String:
	var tags: Array = move.get("tags", [])
	var body_damage: Dictionary = move.get("combat", {}).get("bodyPartDamage", {})
	if tags.has("leg") or body_damage.has("leftLeg") or body_damage.has("rightLeg"):
		return "legs"
	if tags.has("arm") or body_damage.has("leftArm") or body_damage.has("rightArm"):
		return "arms"
	if tags.has("head") or body_damage.has("head"):
		return "head"
	if body_damage.has("torso"):
		return "torso"
	return "torso"


static func _damage_for_target(defender: WrestlerState, target_body_part: String) -> float:
	if target_body_part == "legs":
		return defender.body_damage.leg_average()
	if target_body_part == "arms":
		return defender.body_damage.arm_average()
	return defender.body_damage.get_part(target_body_part)


static func _has_submission_setup(attacker: WrestlerState, move: Dictionary) -> bool:
	var tags: Array = move.get("tags", [])
	return attacker.submission_setup_score > 0.0 or str(move.get("category", "")) == "submission" or tags.has("submission")


static func _is_submission_eligible(defender: WrestlerState) -> bool:
	return defender.is_grounded or SUBMISSION_ELIGIBLE_STATES.has(defender.current_state)


static func _distance_to_nearest_rope(match_state: MatchState, position: Vector2) -> float:
	return minf(minf(position.x, match_state.ring.width - position.x), minf(position.y, match_state.ring.depth - position.y))


static func _release_submission(match_state: MatchState, event_type: String, message: String, log_event: bool) -> void:
	var submission: Dictionary = match_state.active_submission
	if submission.is_empty():
		return
	var attacker := match_state.find_wrestler(str(submission.get("attackerId", "")))
	var defender := match_state.find_wrestler(str(submission.get("defenderId", "")))
	if attacker != null:
		attacker.current_state = CombatTypes.STATE_NEUTRAL
	if defender != null:
		defender.current_state = CombatTypes.STATE_GROUNDED
	match_state.match_status = "active"
	match_state.active_submission = {}
	if log_event and defender != null and attacker != null:
		match_state.record_combat_event({
			"type": event_type,
			"actorId": defender.id,
			"targetId": attacker.id,
			"moveId": submission.get("moveId", ""),
			"result": event_type,
			"message": message,
			"debugPayload": {
				"pressure": submission.get("pressure", 0.0),
				"defenderResistance": submission.get("defenderResistance", 0.0),
				"ropeCrawlProgress": submission.get("ropeCrawlProgress", 0.0)
			}
		})


static func _is_match_active(match_state: MatchState) -> bool:
	return match_state.match_active and match_state.match_result == null and match_state.match_status != "ended" and match_state.match_status != "draw"
