extends Node2D
class_name FloatingTextPresenter

var match_state = null
var ring_view = null
var seen_keys: Dictionary = {}
var items: Array[Dictionary] = []


func configure(state, view) -> void:
	match_state = state
	ring_view = view
	seen_keys.clear()
	items.clear()


func update_from(state) -> void:
	match_state = state
	if match_state == null:
		return
	for event: Dictionary in match_state.event_log.latest(8):
		var key: String = "%s:%s:%s" % [event.get("frame", 0), event.get("type", ""), event.get("actorId", "")]
		if seen_keys.has(key):
			continue
		if not _should_float(str(event.get("type", ""))):
			continue
		seen_keys[key] = true
		items.append({ "event": event.duplicate(true), "life": 54 })
	for index in range(items.size() - 1, -1, -1):
		items[index]["life"] = int(items[index]["life"]) - 1
		if int(items[index]["life"]) <= 0:
			items.remove_at(index)
	queue_redraw()


func _draw() -> void:
	if match_state == null or ring_view == null:
		return
	for item: Dictionary in items:
		var event: Dictionary = item.get("event", {})
		var wrestler = match_state.find_wrestler(str(event.get("targetId", event.get("actorId", ""))))
		if wrestler == null:
			wrestler = match_state.find_wrestler(str(event.get("actorId", "")))
		var draw_position: Vector2 = ring_view.ring_to_screen(wrestler.position) if wrestler != null else ring_view.ring_rect.get_center()
		var life: int = int(item.get("life", 0))
		var alpha: float = clampf(float(life) / 54.0, 0.0, 1.0)
		draw_string(ThemeDB.fallback_font, draw_position + Vector2(-42.0, -42.0 - (54 - life) * 0.32), _text_for(event, match_state), HORIZONTAL_ALIGNMENT_LEFT, 180.0, 15, Color(1.0, 1.0, 1.0, alpha))


static func _should_float(type: String) -> bool:
	return ["strike_hit", "strike_miss", "move_impact", "pin_count", "near_fall", "rope_break", "submission_tap", "match_end", "player_command", "grapple_win", "grapple_reversal"].has(type)


static func _text_for(event: Dictionary, state = null) -> String:
	var cue_text: String = _cue_text_for(event, state)
	if not cue_text.is_empty():
		return cue_text.left(28)
	var message: String = str(event.get("message", ""))
	if not message.is_empty():
		return message.left(28)
	return str(event.get("type", "")).replace("_", " ").capitalize()


static func _cue_text_for(event: Dictionary, state) -> String:
	if state == null or state.presentation_binding_repository == null:
		return ""
	var type: String = str(event.get("type", ""))
	if type == "match_end":
		return str(state.presentation_binding_repository.get_impact_cue("match_finish").get("floatingText", ""))
	if type == "rope_break":
		return str(state.presentation_binding_repository.get_impact_cue("rope_break").get("floatingText", ""))
	if type == "near_fall":
		return str(state.presentation_binding_repository.get_impact_cue("near_fall").get("floatingText", ""))
	if not ["strike_hit", "move_impact", "submission_tap"].has(type):
		return ""
	var move_id: String = str(event.get("moveId", ""))
	var binding: Dictionary = state.presentation_binding_repository.get_presentation_binding(move_id)
	var cue_id: String = str(binding.get("impactCueId", "medium_hit"))
	return str(state.presentation_binding_repository.get_impact_cue(cue_id).get("floatingText", ""))
