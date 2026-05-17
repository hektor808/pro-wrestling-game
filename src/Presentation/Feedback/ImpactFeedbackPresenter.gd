extends Node2D
class_name ImpactFeedbackPresenter

var match_state = null
var ring_view = null
var seen_keys: Dictionary = {}
var rings: Array[Dictionary] = []


func configure(state, view) -> void:
	match_state = state
	ring_view = view
	seen_keys.clear()
	rings.clear()


func update_from(state) -> void:
	match_state = state
	if match_state == null:
		return
	for event: Dictionary in match_state.event_log.latest(8):
		var type: String = str(event.get("type", ""))
		if not ["strike_hit", "move_impact", "submission_tap", "match_end"].has(type):
			continue
		var key: String = "%s:%s:%s" % [event.get("frame", 0), type, event.get("targetId", "")]
		if seen_keys.has(key):
			continue
		seen_keys[key] = true
		var wrestler = match_state.find_wrestler(str(event.get("targetId", event.get("actorId", ""))))
		var cue: Dictionary = _cue_for(event)
		var max_life: int = int(cue.get("screenShakeFrames", 24)) + 10
		rings.append({
			"position": wrestler.position if wrestler != null else Vector2(match_state.ring.width * 0.5, match_state.ring.depth * 0.5),
			"life": max_life,
			"maxLife": max_life,
			"type": type,
			"scale": float(cue.get("impactRingScale", 1.0)),
			"priority": int(cue.get("floatingTextPriority", 40))
		})
	for index in range(rings.size() - 1, -1, -1):
		rings[index]["life"] = int(rings[index]["life"]) - 1
		if int(rings[index]["life"]) <= 0:
			rings.remove_at(index)
	queue_redraw()


func _draw() -> void:
	if ring_view == null:
		return
	for ring: Dictionary in rings:
		var life: int = int(ring.get("life", 0))
		var max_life: int = int(ring.get("maxLife", 24))
		var alpha: float = clampf(float(life) / float(maxi(max_life, 1)), 0.0, 1.0)
		var radius: float = (12.0 + float(max_life - life) * 1.8) * float(ring.get("scale", 1.0))
		var color: Color = Color(1.0, 0.85, 0.3, alpha)
		if str(ring.get("type", "")) == "match_end":
			color = Color(0.4, 0.95, 1.0, alpha)
		draw_arc(ring_view.ring_to_screen(ring.get("position", Vector2.ZERO)), radius, 0.0, TAU, 42, color, 3.0)


func _cue_for(event: Dictionary) -> Dictionary:
	if match_state == null or match_state.presentation_binding_repository == null:
		return {}
	var type: String = str(event.get("type", ""))
	if type == "match_end":
		return match_state.presentation_binding_repository.get_impact_cue("match_finish")
	if type == "submission_tap":
		return match_state.presentation_binding_repository.get_impact_cue("submission_lock")
	var move_id: String = str(event.get("moveId", ""))
	var binding: Dictionary = match_state.presentation_binding_repository.get_presentation_binding(move_id)
	return match_state.presentation_binding_repository.get_impact_cue(str(binding.get("impactCueId", "medium_hit")))
