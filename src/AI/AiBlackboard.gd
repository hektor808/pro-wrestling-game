extends RefCounted
class_name AiBlackboard

const AiMatchStageEvaluatorScript := preload("res://src/AI/AiMatchStageEvaluator.gd")


static func build(match_state, self_id: String, opponent_id: String) -> Dictionary:
	var self_wrestler = match_state.find_wrestler(self_id)
	var opponent = match_state.find_wrestler(opponent_id)
	if self_wrestler == null or opponent == null:
		return {}
	var distance: float = self_wrestler.position.distance_to(opponent.position)
	var memory: Dictionary = match_state.ai_memory.get(self_id, {})
	var opponent_damage: Dictionary = opponent.body_damage.to_dictionary()
	var self_damage: Dictionary = self_wrestler.body_damage.to_dictionary()
	return {
		"selfId": self_id,
		"opponentId": opponent_id,
		"selfState": self_wrestler.current_state,
		"opponentState": opponent.current_state,
		"distance": snappedf(distance, 0.001),
		"facingAlignment": _is_facing(self_wrestler, opponent),
		"nearestRopeDistance": snappedf(_distance_to_nearest_rope(match_state, self_wrestler.position), 0.001),
		"opponentNearestRopeDistance": snappedf(_distance_to_nearest_rope(match_state, opponent.position), 0.001),
		"selfStaminaPercent": snappedf(self_wrestler.stamina / 100.0, 0.001),
		"opponentStaminaPercent": snappedf(opponent.stamina / 100.0, 0.001),
		"selfMomentum": self_wrestler.momentum,
		"opponentMomentum": opponent.momentum,
		"selfSpirit": self_wrestler.spirit,
		"opponentSpirit": opponent.spirit,
		"selfBodyDamage": self_damage,
		"opponentBodyDamage": opponent_damage,
		"selfPinDanger": snappedf(_pin_vulnerability(self_wrestler), 0.001),
		"opponentPinVulnerability": snappedf(_pin_vulnerability(opponent) + self_wrestler.pin_setup_score * 0.7 + (18.0 if opponent.is_grounded else 0.0), 0.001),
		"selfSubmissionDanger": snappedf(_submission_vulnerability(self_wrestler), 0.001),
		"opponentSubmissionVulnerability": snappedf(_submission_vulnerability(opponent) + self_wrestler.submission_setup_score * 0.75 + (12.0 if opponent.is_grounded else 0.0), 0.001),
		"matchStage": AiMatchStageEvaluatorScript.get_match_stage(match_state, self_wrestler, opponent),
		"refereeState": match_state.match_status,
		"availableMoves": _all_move_ids_for(self_wrestler.definition),
		"lastAction": memory.get("lastAction", ""),
		"lastActionFrame": int(memory.get("lastActionFrame", -9999)),
		"repeatedActionPenalty": minf(28.0, maxf(0.0, float(memory.get("repeatCount", 0)) * 7.0)),
		"debugContext": {
			"frame": match_state.clock.frame,
			"ringZone": match_state.ring.zone_for(self_wrestler.position),
			"opponentRingZone": match_state.ring.zone_for(opponent.position),
			"isActionLocked": self_wrestler.is_action_locked()
		}
	}


static func _pin_vulnerability(wrestler) -> float:
	return (100.0 - wrestler.stamina) * 0.18 + (100.0 - wrestler.spirit) * 0.12 + (wrestler.body_damage.get_part("head") + wrestler.body_damage.get_part("torso")) * 0.23 + (100.0 - wrestler.health) * 0.12


static func _submission_vulnerability(wrestler) -> float:
	var limb_damage: float = (wrestler.body_damage.get_part("leftArm") + wrestler.body_damage.get_part("rightArm") + wrestler.body_damage.get_part("leftLeg") + wrestler.body_damage.get_part("rightLeg")) / 4.0
	return (100.0 - wrestler.stamina) * 0.15 + (100.0 - wrestler.spirit) * 0.08 + limb_damage * 0.34


static func _distance_to_nearest_rope(match_state, position: Vector2) -> float:
	return minf(minf(position.x, match_state.ring.width - position.x), minf(position.y, match_state.ring.depth - position.y))


static func _is_facing(self_wrestler, opponent) -> bool:
	return opponent.position.x >= self_wrestler.position.x - 0.2 if self_wrestler.facing >= 0 else opponent.position.x <= self_wrestler.position.x + 0.2


static func _all_move_ids_for(definition: Dictionary) -> Array[String]:
	var ids: Array[String] = []
	var moveset: Dictionary = definition.get("moveset", {})
	for group in moveset.values():
		if typeof(group) == TYPE_ARRAY:
			for move_id in group:
				ids.append(str(move_id))
	if definition.has("signature"):
		ids.append(str(definition["signature"]))
	if definition.has("finisher"):
		ids.append(str(definition["finisher"]))
	return ids
