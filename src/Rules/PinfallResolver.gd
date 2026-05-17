extends RefCounted
class_name PinfallResolver

const RopeBreakResolverScript := preload("res://src/Rules/RopeBreakResolver.gd")
const MatchEndResolverScript := preload("res://src/Rules/MatchEndResolver.gd")

const PIN_COUNT_INTERVAL_FRAMES: int = 60
const PIN_DISTANCE: float = 7.5
const PIN_ELIGIBLE_STATES: Array[String] = [
	"grounded",
	"selling",
	"stunned",
	"move_recovery",
	"reversed"
]


static func can_start_pin(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, context: Dictionary = {}) -> Dictionary:
	if not _is_match_active(match_state):
		return { "allowed": false, "reason": "match_not_active" }
	if not match_state.rules.win_by_pinfall:
		return { "allowed": false, "reason": "pinfall_disabled" }
	if not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return { "allowed": false, "reason": "referee_sequence_active" }
	if not _is_pin_eligible(defender):
		return { "allowed": false, "reason": "defender_not_pin_eligible" }
	var proximity := attacker.position.distance_to(defender.position)
	if proximity > PIN_DISTANCE:
		return { "allowed": false, "reason": "out_of_pin_range", "debug": { "proximity": snappedf(proximity, 0.001), "range": PIN_DISTANCE } }
	return { "allowed": true, "reason": "allowed", "debug": context }


static func start_pin(match_state: MatchState, attacker_id: String, defender_id: String, source_move_id: String = "") -> Dictionary:
	if not _is_match_active(match_state):
		return { "started": false, "reason": "match_not_active" }
	if not match_state.rules.win_by_pinfall:
		return { "started": false, "reason": "pinfall_disabled" }
	if not match_state.active_pin.is_empty() or not match_state.active_submission.is_empty():
		return { "started": false, "reason": "referee_sequence_active" }

	var attacker := match_state.find_wrestler(attacker_id)
	var defender := match_state.find_wrestler(defender_id)
	if attacker == null or defender == null:
		return { "started": false, "reason": "unknown_wrestler" }
	if not _is_pin_eligible(defender):
		return { "started": false, "reason": "defender_not_pin_eligible" }

	var rope_break := RopeBreakResolverScript.check(match_state, defender_id, { "sequence": "pin", "attackerId": attacker_id })
	if rope_break.get("result", "") == "break_triggered":
		return { "started": false, "reason": "rope_break", "debug": rope_break.get("debug", {}) }

	var proximity := attacker.position.distance_to(defender.position)
	if proximity > PIN_DISTANCE:
		return { "started": false, "reason": "out_of_pin_range", "debug": { "proximity": snappedf(proximity, 0.001), "range": PIN_DISTANCE } }

	var debug := _calculate_pin_debug(match_state, attacker, defender, source_move_id)
	match_state.match_status = "pin_attempt"
	attacker.current_state = CombatTypes.STATE_PINNING
	defender.current_state = CombatTypes.STATE_PINNED
	defender.is_grounded = true
	match_state.active_pin = {
		"attackerId": attacker_id,
		"defenderId": defender_id,
		"sourceMoveId": source_move_id,
		"startedFrame": match_state.clock.frame,
		"currentCount": 0,
		"nextCountFrame": match_state.clock.frame + PIN_COUNT_INTERVAL_FRAMES,
		"pinScore": debug.get("pinScore", 0.0),
		"kickoutScore": debug.get("kickoutScore", 0.0),
		"kickoutChances": debug.get("kickoutChances", {}),
		"escapeRolls": [],
		"ropeBreakChecked": true,
		"isFinished": false,
		"debug": debug
	}
	match_state.record_combat_event({
		"type": "pin_start",
		"actorId": attacker_id,
		"targetId": defender_id,
		"moveId": source_move_id,
		"result": "pin_started",
		"stateBefore": "active",
		"stateAfter": "pin_attempt",
		"message": "%s covers %s" % [attacker.definition.get("name", attacker.id), defender.definition.get("name", defender.id)],
		"debugPayload": debug
	})
	return { "started": true, "debug": debug }


static func update_pin(match_state: MatchState, _delta_frames: int = 1) -> Dictionary:
	if match_state.active_pin.is_empty() or not _is_match_active(match_state):
		return { "updated": false, "reason": "no_active_pin" }

	var pin: Dictionary = match_state.active_pin
	var attacker := match_state.find_wrestler(str(pin.get("attackerId", "")))
	var defender := match_state.find_wrestler(str(pin.get("defenderId", "")))
	if attacker == null or defender == null:
		match_state.active_pin = {}
		match_state.match_status = "active"
		return { "updated": false, "reason": "unknown_wrestler" }

	var rope_break := RopeBreakResolverScript.check(match_state, defender.id, { "sequence": "pin", "attackerId": attacker.id, "suppressLogWhenNoBreak": true })
	if rope_break.get("result", "") == "break_triggered":
		_release_pin(match_state, "rope_break", "Rope break cancels the pin", false)
		return { "updated": true, "result": "rope_break", "debug": rope_break.get("debug", {}) }

	while not match_state.active_pin.is_empty() and match_state.clock.frame >= int(pin.get("nextCountFrame", 0)) and int(pin.get("currentCount", 0)) < 3:
		var count := int(pin.get("currentCount", 0)) + 1
		pin["currentCount"] = count
		pin["nextCountFrame"] = int(pin.get("nextCountFrame", 0)) + PIN_COUNT_INTERVAL_FRAMES
		match_state.record_combat_event({
			"type": "pin_count",
			"actorId": attacker.id,
			"targetId": defender.id,
			"moveId": pin.get("sourceMoveId", ""),
			"result": count,
			"message": "Referee count %d" % count,
			"debugPayload": {
				"currentCount": count,
				"pinScore": pin.get("pinScore", 0.0),
				"kickoutScore": pin.get("kickoutScore", 0.0),
				"kickoutChance": _kickout_chance(pin, count)
			}
		})

		if count < 3 and _should_kick_out(match_state, pin, defender):
			if count >= 2:
				match_state.last_near_fall_count = count
				match_state.record_combat_event({
					"type": "near_fall",
					"actorId": defender.id,
					"targetId": attacker.id,
					"moveId": pin.get("sourceMoveId", ""),
					"result": count,
					"message": "%s survives at %d" % [defender.definition.get("name", defender.id), count],
					"debugPayload": {
						"count": count,
						"pinScore": pin.get("pinScore", 0.0),
						"kickoutScore": pin.get("kickoutScore", 0.0)
					}
				})
			_release_pin(match_state, "pin_escape", "%s kicks out" % defender.definition.get("name", defender.id), true)
			return { "updated": true, "result": "pin_escape", "count": count }

		if count >= 3:
			return MatchEndResolverScript.end_match(match_state, attacker.id, defender.id, "pinfall", str(pin.get("sourceMoveId", "")), "%s wins by pinfall" % attacker.definition.get("name", attacker.id))

	return { "updated": true, "result": "pin_continues", "debug": pin.get("debug", {}) }


static func _calculate_pin_debug(match_state: MatchState, attacker: WrestlerState, defender: WrestlerState, source_move_id: String) -> Dictionary:
	var move := match_state.find_move(source_move_id)
	var combat: Dictionary = move.get("combat", {})
	var head_damage := defender.body_damage.get_part("head")
	var torso_damage := defender.body_damage.get_part("torso")
	var stage_bonus := 0.0
	if match_state.match_stage == "late":
		stage_bonus = 16.0
	elif match_state.match_stage == "mid":
		stage_bonus = 8.0
	var duration_bonus := clampf(match_state.clock.elapsed_seconds / 90.0, 0.0, 12.0)
	var tags: Array = move.get("tags", [])
	var finisher_bonus := 0.0
	if str(move.get("category", "")) == "finisher" or tags.has("finisher"):
		finisher_bonus = 18.0
	elif tags.has("signature"):
		finisher_bonus = 10.0
	var pin_score := snappedf(clampf(
		attacker.stat("pinning") * 0.16
		+ attacker.momentum * 0.22
		+ attacker.pin_setup_score * 0.45
		+ float(combat.get("baseDamage", 0.0)) * 0.8
		+ float(combat.get("pinSetupChance", 0.0)) * 52.0
		+ head_damage * 0.22
		+ torso_damage * 0.24
		+ (100.0 - defender.stamina) * 0.18
		+ (100.0 - defender.spirit) * 0.1
		+ stage_bonus
		+ duration_bonus
		+ finisher_bonus,
		0.0,
		150.0
	), 0.001)
	var kickout_score := snappedf(clampf(
		defender.spirit * 0.46
		+ defender.stamina * 0.25
		+ defender.stat("resilience") * 0.26
		+ defender.stat("toughness") * 0.14
		+ defender.stat("recovery") * 0.1
		- (head_damage + torso_damage) * 0.16
		- attacker.stat("pinning") * 0.06
		- attacker.momentum * 0.04
		- attacker.pin_setup_score * 0.05,
		0.0,
		150.0
	), 0.001)
	var pinfall_risk := clampf((pin_score - kickout_score + 70.0) / 140.0, 0.03, 0.97)
	var kickout_chances := {
		"1": snappedf(clampf(0.96 - pinfall_risk * 0.55, 0.18, 0.96), 0.001),
		"2": snappedf(clampf(0.78 - pinfall_risk * 0.48 + (0.12 if defender.spirit >= 80.0 else 0.0), 0.08, 0.92), 0.001),
		"3": snappedf(clampf(0.44 - pinfall_risk * 0.48 + (0.12 if defender.spirit >= 90.0 else 0.0), 0.02, 0.86), 0.001)
	}
	return {
		"pinScore": pin_score,
		"kickoutScore": kickout_score,
		"pinfallRisk": snappedf(pinfall_risk, 0.001),
		"kickoutChances": kickout_chances,
		"stageBonus": stage_bonus,
		"durationBonus": snappedf(duration_bonus, 0.001),
		"finisherBonus": finisher_bonus,
		"headDamage": head_damage,
		"torsoDamage": torso_damage
	}


static func _should_kick_out(match_state: MatchState, pin: Dictionary, defender: WrestlerState) -> bool:
	var count := int(pin.get("currentCount", 0))
	if count <= 1:
		return false
	var rolls: Array = pin.get("escapeRolls", [])
	if count == 2 and defender.spirit >= 85.0 and float(pin.get("kickoutScore", 0.0)) >= 45.0:
		rolls.append({ "count": count, "roll": 0.0, "chance": 1.0, "dramaticSpiritEscape": true })
		pin["escapeRolls"] = rolls
		return true
	var chance := _kickout_chance(pin, count)
	var roll := match_state.rng.next_float()
	rolls.append({ "count": count, "roll": snappedf(roll, 0.00001), "chance": chance })
	pin["escapeRolls"] = rolls
	return roll <= chance


static func _kickout_chance(pin: Dictionary, count: int) -> float:
	var chances: Dictionary = pin.get("kickoutChances", {})
	return float(chances.get(str(count), 0.0))


static func _release_pin(match_state: MatchState, event_type: String, message: String, log_event: bool) -> void:
	var pin: Dictionary = match_state.active_pin
	if pin.is_empty():
		return
	var attacker := match_state.find_wrestler(str(pin.get("attackerId", "")))
	var defender := match_state.find_wrestler(str(pin.get("defenderId", "")))
	if attacker != null:
		attacker.current_state = CombatTypes.STATE_NEUTRAL
	if defender != null:
		defender.current_state = CombatTypes.STATE_GROUNDED
	match_state.match_status = "active"
	match_state.active_pin = {}
	if log_event and defender != null and attacker != null:
		match_state.record_combat_event({
			"type": event_type,
			"actorId": defender.id,
			"targetId": attacker.id,
			"moveId": pin.get("sourceMoveId", ""),
			"result": event_type,
			"message": message,
			"debugPayload": {
				"count": pin.get("currentCount", 0),
				"escapeRolls": pin.get("escapeRolls", []),
				"pinScore": pin.get("pinScore", 0.0),
				"kickoutScore": pin.get("kickoutScore", 0.0)
			}
		})


static func _is_pin_eligible(defender: WrestlerState) -> bool:
	return defender.is_grounded or PIN_ELIGIBLE_STATES.has(defender.current_state)


static func _is_match_active(match_state: MatchState) -> bool:
	return match_state.match_active and match_state.match_result == null and match_state.match_status != "ended" and match_state.match_status != "draw"
