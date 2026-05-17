extends RefCounted
class_name AiMatchStageEvaluator


static func get_match_stage(match_state, self_wrestler, opponent) -> String:
	if not match_state.match_active or match_state.match_result != null:
		return "ended"
	var self_damage: float = _total_damage(self_wrestler.body_damage.to_dictionary())
	var opponent_damage: float = _total_damage(opponent.body_damage.to_dictionary())
	var finish_ready: bool = self_wrestler.momentum >= float(self_wrestler.definition.get("finisherThreshold", 72.0)) or self_wrestler.pin_setup_score >= 65.0 or self_wrestler.submission_setup_score >= 65.0
	var opponent_vulnerable: bool = opponent.stamina <= 25.0 or opponent.spirit <= 25.0 or opponent_damage >= 120.0 or opponent.health <= 45.0
	if (not match_state.active_pin.is_empty() and match_state.active_pin.get("defenderId", "") == self_wrestler.id) or (not match_state.active_submission.is_empty() and match_state.active_submission.get("defenderId", "") == self_wrestler.id) or self_damage >= 170.0 or self_wrestler.stamina <= 12.0:
		return "survival"
	if self_wrestler.stamina <= 20.0 or self_wrestler.health <= 35.0 or self_wrestler.spirit <= 18.0:
		return "desperate"
	if finish_ready and opponent_vulnerable:
		return "finish_window"
	if match_state.clock.elapsed_seconds < 45.0 and self_damage < 25.0 and opponent_damage < 25.0:
		return "opening"
	if match_state.clock.elapsed_seconds >= 600.0 or match_state.match_stage == "late":
		return "late"
	if match_state.clock.elapsed_seconds >= 240.0 or match_state.match_stage == "mid" or opponent_damage > 55.0 or self_damage > 55.0:
		return "mid"
	return "early"


static func get_stage_debug_info(match_state, self_wrestler, opponent) -> Dictionary:
	return {
		"stage": get_match_stage(match_state, self_wrestler, opponent),
		"elapsedSeconds": match_state.clock.elapsed_seconds,
		"selfDamage": _total_damage(self_wrestler.body_damage.to_dictionary()),
		"opponentDamage": _total_damage(opponent.body_damage.to_dictionary()),
		"nearFalls": match_state.last_near_fall_count
	}


static func _total_damage(body_damage: Dictionary) -> float:
	var total: float = 0.0
	for value in body_damage.values():
		total += float(value)
	return total
