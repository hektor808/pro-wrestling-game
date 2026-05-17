extends CanvasLayer
class_name ResultScreen

var label: Label = null


func _ready() -> void:
	var panel: ColorRect = ColorRect.new()
	panel.color = Color(0.93, 0.95, 0.97, 0.94)
	panel.position = Vector2(152.0, 138.0)
	panel.size = Vector2(656.0, 390.0)
	add_child(panel)
	label = Label.new()
	label.position = Vector2(176.0, 160.0)
	label.size = Vector2(608.0, 344.0)
	label.add_theme_color_override("font_color", Color("#101820"))
	label.add_theme_font_size_override("font_size", 16)
	add_child(label)
	visible = false


func update_from(match_state) -> void:
	if label == null or match_state == null:
		return
	var result: Dictionary = match_state.match_result.to_dictionary() if match_state.match_result != null else {}
	var event_types: Array = match_state.event_types()
	var lines: Array = [
		"Match Result",
		"",
		"Winner: %s" % _name_for(match_state, str(result.get("winnerId", ""))),
		"Loser: %s" % _name_for(match_state, str(result.get("loserId", ""))),
		"Draw: %s" % str(result.get("isDraw", false)),
		"Finish: %s" % result.get("finishType", match_state.finish_type),
		"Finish move: %s" % result.get("finishMoveId", match_state.finish_move_id),
		"Time: %s | Seed %s" % [_time_text(float(result.get("finishTimeSeconds", match_state.clock.elapsed_seconds))), match_state.seed],
		"Near falls %s | Pins %s | Submissions %s | Rope breaks %s" % [
			event_types.count("near_fall"),
			event_types.count("pin_start"),
			event_types.count("submission_start"),
			event_types.count("rope_break")
		],
		"Rating proxy: %.1f" % _rating_proxy(match_state),
		"Top moves: %s" % _top_moves_text(match_state),
		"",
		"Recent important events:"
	]
	for event: Dictionary in match_state.event_log.latest(8):
		lines.append("%05d %-18s %s" % [int(event.get("frame", 0)), event.get("type", ""), event.get("moveId", "")])
	lines.append("")
	lines.append("R: Rematch    T: New seed rematch    M/Enter: Match setup    F1: CPU debug")
	label.text = "\n".join(lines)


func _name_for(match_state, wrestler_id: String) -> String:
	if wrestler_id.is_empty():
		return "None"
	var wrestler = match_state.find_wrestler(wrestler_id)
	if wrestler == null:
		return wrestler_id
	return str(wrestler.definition.get("name", wrestler.id))


func _rating_proxy(match_state) -> float:
	var event_types: Array = match_state.event_types()
	return snappedf(clampf(match_state.clock.elapsed_seconds / 12.0 + float(event_types.count("near_fall")) * 9.0 + float(event_types.count("grapple_reversal")) * 5.0 + match_state.crowd_heat * 0.35 + (12.0 if not match_state.winner_id.is_empty() else 4.0), 0.0, 100.0), 0.001)


func _top_moves_text(match_state) -> String:
	var counts: Dictionary = {}
	for event: Dictionary in match_state.event_log.events:
		if str(event.get("type", "")) == "move_impact" and event.get("moveId", null) != null:
			var move_id: String = str(event.get("moveId", ""))
			counts[move_id] = int(counts.get(move_id, 0)) + 1
	var parts: Array[String] = []
	for move_id: String in counts.keys():
		parts.append("%s x%s" % [move_id, counts[move_id]])
		if parts.size() >= 4:
			break
	return ", ".join(parts) if not parts.is_empty() else "none"


func _time_text(seconds: float) -> String:
	var minutes: int = floori(seconds / 60.0)
	var remainder: int = int(seconds) % 60
	return "%02d:%02d" % [minutes, remainder]
