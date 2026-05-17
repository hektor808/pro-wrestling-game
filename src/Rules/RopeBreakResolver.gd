extends RefCounted
class_name RopeBreakResolver


static func check(match_state: MatchState, defender_id: String, context: Dictionary = {}) -> Dictionary:
	if not match_state.rules.rope_breaks:
		return { "result": "no_break", "debug": { "reason": "rope_breaks_disabled" } }

	var defender := match_state.find_wrestler(defender_id)
	if defender == null:
		return { "result": "no_break", "debug": { "reason": "unknown_defender", "defenderId": defender_id } }

	var distance := _distance_to_nearest_rope(match_state, defender.position)
	var threshold := match_state.ring.rope_break_margin
	var available := distance <= threshold or match_state.ring.is_rope_break_available(defender.position)
	var debug := {
		"sequence": context.get("sequence", ""),
		"defenderId": defender_id,
		"attackerId": context.get("attackerId", ""),
		"distanceToRope": snappedf(distance, 0.001),
		"threshold": threshold,
		"ropeAwareness": defender.stat("ropeAwareness"),
		"ringZone": match_state.ring.zone_for(defender.position)
	}

	if not available:
		return { "result": "no_break", "debug": debug }

	match_state.record_combat_event({
		"type": "rope_break",
		"actorId": defender_id,
		"targetId": context.get("attackerId", null),
		"result": "break_triggered",
		"message": "%s reaches the ropes" % defender.definition.get("name", defender.id),
		"debugPayload": debug
	})
	return { "result": "break_triggered", "debug": debug }


static func _distance_to_nearest_rope(match_state: MatchState, position: Vector2) -> float:
	return minf(minf(position.x, match_state.ring.width - position.x), minf(position.y, match_state.ring.depth - position.y))
