extends Node
class_name ScreenShakeController

var trauma: float = 0.0
var last_seen_frame: int = -1


func update_from(match_state) -> Vector2:
	if match_state == null:
		return Vector2.ZERO
	for event: Dictionary in match_state.event_log.latest(5):
		var frame: int = int(event.get("frame", 0))
		if frame <= last_seen_frame:
			continue
		last_seen_frame = frame
		trauma = maxf(trauma, _trauma_for(event, match_state))
	trauma = maxf(0.0, trauma - 0.025)
	if trauma <= 0.0:
		return Vector2.ZERO
	var amount: float = trauma * trauma * 6.0
	return Vector2(sin(float(last_seen_frame) * 1.7), cos(float(last_seen_frame) * 1.3)) * amount


static func _trauma_for(event: Dictionary, match_state) -> float:
	var type: String = str(event.get("type", ""))
	var move_id: String = str(event.get("moveId", ""))
	if match_state != null and match_state.presentation_binding_repository != null:
		var cue_id: String = "medium_hit"
		if type == "match_end":
			cue_id = "match_finish"
		elif type == "submission_tap":
			cue_id = "submission_lock"
		else:
			var binding: Dictionary = match_state.presentation_binding_repository.get_presentation_binding(move_id)
			cue_id = str(binding.get("impactCueId", cue_id))
		var cue: Dictionary = match_state.presentation_binding_repository.get_impact_cue(cue_id)
		if not cue.is_empty():
			return float(cue.get("screenShakeIntensity", 0.0))
	if type == "match_end":
		return 0.55
	if type == "move_impact":
		return 0.42 if move_id.contains("driver") or move_id.contains("drop") else 0.28
	if type == "strike_hit":
		return 0.18
	if type == "submission_tap":
		return 0.25
	return 0.0
